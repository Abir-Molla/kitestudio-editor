"""The app: watch a HyperFrames project, change it by hand, render it. It listens on this computer only.
Files stay the truth: <project>/edits.json (the edits), <project>/edits-history/ (versions), <project>/review.json (notes).
Usage: python3 server.py [port]"""
import json, mimetypes, os, re, shutil, subprocess, sys, threading, time, traceback, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse
import config, edits, project, system
from config import CACHE, HERE, No
PORT = 4370
LOCK = threading.RLock()
# project -> its latest job
JOBS = {}
# one heavy job at a time
QUEUE = threading.Semaphore(1)
# free bytes a render needs
MIN_FREE = 6e9
GSAP = HERE / "node_modules/gsap/dist/gsap.min.js"
mimetypes.add_type("font/woff2", ".woff2")
# Windows takes these from the registry, where another program may have changed them
for k, v in {".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".mp4": "video/mp4"}.items():
    mimetypes.add_type(v, k)


class Bad(Exception):

    def __init__(self, code, text, **more):
        self.code, self.body = (code, {"error": text, **more})


def J(f, default=None):
    return json.loads(system.text(f)) if f.exists() else default


def save(f, data):
    f.parent.mkdir(exist_ok=True)
    t = f.with_name(f".{f.name}.{threading.get_ident()}.tmp")
    t.write_text(json.dumps(data, indent=1, ensure_ascii=False))
    system.over(t, f)


def model(P):
    return J(CACHE / P.name / "model.json")


def proj(name):
    P = project.find(name)
    if not P:
        raise Bad(404, "This project is not in one of your folders")
    return P


def projects():
    out = []
    l, no = project.all_()
    for d in l:
        f = project.finished(d)
        C = CACHE / d.name
        job = JOBS.get(d.name)
        try:
            r = J(d / "review.json", {}) or {}
        except ValueError:
            r = {}
        out.append(
            {
                "name": d.name, "title": project.title(d), "gaps": project.gaps(d), "final": bool(r.get("final")),
                "changed": (d / "edits.json").exists(), "finished": f.stat().st_mtime if f else None,
                "at": (d / "index.html").stat().st_mtime,
                "thumb": (C / "strip.jpg").exists() and (C / "model.json").exists(), "job": job and job.view()
            }
        )
    fs = config.folders()
    return {
        "projects": out, "home": str(Path.home()), "folders": list(map(str, fs)), "skipped": no, "needs": config.needs(),
        "maybe": [] if fs else maybe(), "agents": [{k: v for k, v in a.items() if k != "file"} for a in config.agents()]
    }


def maybe():
    """places where projects are often kept, when nothing was chosen yet. Never Desktop, Documents or Downloads: macOS asks before an app may look there"""
    h = Path.home()
    out = []
    for d in (h / "HyperFrames", h / "hyperframes", h / "Projects", h / "projects", h / "Videos", h / "Movies"):
        try:
            if d.is_dir() and (not any((d.samefile(q) for q in out))) and any(
                (project.is_project(x) for x in d.iterdir())
            ):
                out.append(d)
        except OSError:
            pass
    return list(map(str, out))
# ---- edits


def review(P):
    try:
        return J(P / "review.json", {}) or {}
    except ValueError:
        raise Bad(409, "review.json is damaged. Nothing was written over it.")


def rev(P):
    f = P / "edits.json"
    return edits.code(system.text(f)) if f.exists() else "none"


def scene_items(M):
    """the words of the scenes, in seconds of the video like everything else"""
    for s in M["scenes"]:
        for n, t, *at in s["texts"]:
            yield {
                "id": f"stext/{s['id']}/{n}", "type": "stext", "text": t, "a": at[0] if at else s["a"],
                "b": at[1] if at else s["b"]
            }


def builds(M):
    return {x["id"]: x for x in scene_items(M)}


def parts_(M):
    """the things in the scenes, the sounds and the phrases of the voice: only changed ones are on the list"""
    out = {}
    for s in M["scenes"]:
        for n, c in enumerate(s["els"]):
            out[f"pos/{s['id']}/{n}"] = {"type": "pos", "sig": c, "a": s["a"], "b": s["b"]}
    for src, a, d, vol, i, sig, *_ in M["xsound"]:
        out[i] = {"type": "loud", "sig": sig, "a": a, "b": round(a + d, 3)}
    for l in M["xlines"]:
        out[l["id"]] = {"type": "say", "sig": l["sig"], "a": l["a"], "b": l["b"]}
        out[l["v"]] = {"type": "loud", "sig": l["sig"], "a": l["a"], "b": l["b"]}
    return out


def to_items(M, E):
    """the timeline: what the project has with its changes, plus what was added"""
    out = [
        {**x, **{k: v for k, v in E.change.get(i, {}).items() if k in edits.PROPS["stext"]}, "src": "build"}
        for i, x in builds(M).items()
    ]
    own = parts_(M)
    for i, c in E.change.items():
        if i in own:
            q = own[i]
            by = c.get("by", 0)
            out.append(
                {
                    "id": i, "type": q["type"], "a": round(q["a"] + by, 3), "b": round(q["b"] + by, 3),
                    **{k: c[k] for k in edits.PROPS[q["type"]] if k in c}, "src": "build"
                }
            )
    return out + [{**x, "src": "user"} for x in E.items]


def placed(P, data, M):
    E, _ = project.placed(P, data, M)
    have = {*builds(M), *parts_(M)}
    # no edit goes away without a word
    for i in [i for i in E.change if i not in have]:
        E.lost(i, "This was taken out of the project")
    return E


def same_build(P, M, b):
    """the edits are placed on the project as the window shows it, and that must be what the project is now"""
    if not M or b.get("key") != M["key"][0] or M["key"][0] != project.key(P):
        raise Bad(409, "This project was changed. Load the new version to go on.", rebuilt=True)


def state(P):
    M = model(P)
    broken = None
    foreign = False
    try:
        E = placed(P, edits.read(P) or {}, M)
    except Exception as e:
        broken = str(e)[:200]
        foreign = isinstance(e, edits.Foreign)
        E = edits.Edits(P, {}, M["total"])
    for x in E.stale:
        x.setdefault("type", x["id"].split("/")[0])
    return {
        "rev": rev(P), "items": to_items(M, E),
        "stale": [{k: v for k, v in x.items() if k != "raw"} for x in E.stale], "broken": broken,
        "foreign": foreign
    }


def write_edits(P, body):
    items, M = (body.get("items"), model(P))
    same_build(P, M, body)
    check_items(items, M, P)
    with LOCK:
        old = placed(P, edits.read(P) or {}, M)
        gone = set(body.get("dropStale") or [])
        here = {x["id"] for x in items}
        # a "needs a check" item leaves only when it was removed by hand, or placed again (an added one keeps its id)
        F = edits.to_file(
            P.name, items, {**builds(M), **parts_(M)},
            [s for s in old.stale if s["id"] not in gone and (s.get("of") or s["id"] not in here)]
        )
        # the same: its own save, sent again because the answer never came
        if body.get("rev") != rev(P) and F != edits.read(P):
            raise Bad(
                409, "These edits were changed in another window. Open the project again to see them.", rev=rev(P)
            )
        E = placed(P, F, M)
        if any((F[k] for k in ("add", "change", "remove"))) or (P / "edits.json").exists():
            save(P / "edits.json", F)
        return {"rev": rev(P), "problems": {s["id"]: s["check"] for s in E.stale if not s.get("of")}}
NUM = lambda v: isinstance(v, (int, float)) and (not isinstance(v, bool)) and (-1e5 < v < 1e5)
COLOUR = lambda v: isinstance(v, str) and bool(re.fullmatch(r"#[0-9A-Fa-f]{6}", v))


def look_ok(x):
    return (
        x.get("s") is None or (NUM(x["s"]) and .05 <= x["s"] <= 10)
    ) and (
        x.get("size") is None or (NUM(x["size"]) and 1 <= x["size"] <= 3000)
    ) and all(
        (x.get(k) is None or COLOUR(x[k]) for k in ("fill", "ink"))
    ) and all((x.get(k) in (None, True, False) for k in ("hide", "grad"))) and (
        x.get("under") in (None, True, False) or COLOUR(x["under"])
    )


def copy_ok(c):
    by = lambda k, f: isinstance(c.get(k) or {}, dict) and len(c.get(k) or {}) < 200 and all(
        (q.isdigit() and f(v) for q, v in (c.get(k) or {}).items())
    )
    return set(c) <= {
        "dx", "dy", "s", "fill", "ink", "grad", "size", "under", "at", "words", "inks"
    } and all((NUM(c.get(k)) and abs(c[k]) < 3000 for k in ("dx", "dy"))) and look_ok(c) and (
        c.get("at") is None or (isinstance(c["at"], list) and len(c["at"]) == 4 and all(map(NUM, c["at"])))
    ) and by("words", lambda v: isinstance(v, str) and len(v) < 400) and by("inks", COLOUR)


def scene_ok(x):
    t = x["type"]
    pair = lambda l, f: isinstance(l, list) and len(l) < 60 and all((isinstance(q, list) and f(q) for q in l))
    if t == "stext":
        return isinstance(x.get("text"), str) and bool(x["text"].strip()) and (len(x["text"]) < 400)
    if t == "pos":
        return all(
            (NUM(x.get(k)) and abs(x[k]) < 3000 for k in ("dx", "dy"))
        ) and isinstance(x.get("with") or [], list) and (len(x.get("with") or []) < 20) and all(
            (isinstance(q, str) and len(q) < 40 for q in x.get("with") or [])
        ) and pair(
            x.get("ends") or [],
            lambda q: len(q) in (2, 4) and isinstance(q[0], str) and (q[1] in (0, 1)) and all(map(NUM, q[2:]))
        ) and pair(
            x.get("dots") or [],
            lambda q: len(q) in (3, 5) and isinstance(q[0], str) and (len(q[0]) < 80) and all(map(NUM, q[1:]))
        ) and look_ok(x) and isinstance(x.get("copies") or [], list) and (len(x.get("copies") or []) <= 20) and all(
            (isinstance(c, dict) and copy_ok(c) for c in x.get("copies") or [])
        )
    if t == "loud":
        return NUM(x.get("vol")) and 0 <= x["vol"] <= 3
    return NUM(x.get("by")) and abs(x["by"]) < 600


def sounds(P):
    """the sounds of the project that can be added on the timeline (assets/sfx/*.wav), with their length"""
    out = {}
    for f in sorted((P / "assets/sfx").glob("*.wav")):
        try:
            with wave.open(str(f)) as w:
                out[f.stem] = round(w.getnframes() / w.getframerate(), 3)
        except (wave.Error, EOFError, OSError, ZeroDivisionError):
            pass
    return out


def check_items(items, M, P):
    has = sounds(P) if isinstance(items, list) and any(
        (isinstance(x, dict) and x.get("type") == "sound" for x in items)
    ) else {}
    if not isinstance(items, list) or len(items) > 5000:
        raise Bad(400, "The edits could not be read")
    for x in items:
        ok = isinstance(x, dict) and isinstance(x.get("id"), str) and re.match(
            r"^[\w/~-]{1,120}$", x["id"]
        ) and (x.get("type") in edits.PROPS) and NUM(x.get("a")) and NUM(x.get("b"))
        if ok and x["type"] in edits.SCENE:
            ok = x["id"].startswith(x["type"] + "/") and x["id"].count("/") == 2 and scene_ok(x)
        else:
            ok = ok and 0 <= x["a"] <= x["b"] <= M["total"] + 1
        ok = ok and all(
            (
                isinstance(x[k], list) and len(x[k]) == 4 and all(map(NUM, x[k]))
                for k in ("rect", "pts") if x.get(k) is not None
            )
        )
        need = {
            "zoom": ("rect",), "box": ("rect",), "blur": ("rect",), "cover": ("rect",), "arrow": ("pts",),
            "text": ("x", "y", "text")
        }.get(x.get("type") if ok else "", ())
        ok = ok and all((x.get(k) is not None for k in need)) and all(
            (NUM(x[k]) for k in ("x", "y", "strength") if x.get(k) is not None)
        ) and all(
            (isinstance(x[k], str) and len(x[k]) < 400 for k in ("text", "look", "color") if x.get(k) is not None)
        )
        ok = ok and (x["type"] != "zoom" or x["rect"][2] > 100) and re.match(
            r"^#[0-9A-Fa-f]{6}$", x.get("color") or "#FFFFFF"
        ) and re.match(r"^[a-z]{0,10}$", x.get("look") or "")
        ok = ok and (x["type"] != "text" or x.get("size") is None or (NUM(x["size"]) and .2 <= x["size"] <= 5))
        ok = ok and (x["type"] != "text" or x.get("under") in (None, True, False))
        ok = ok and (
            x["type"] != "sound"
            or (
                isinstance(x.get("snd"), str) and x["snd"] in has and NUM(x.get("vol")) and (0 <= x["vol"] <= 1)
                and (.02 < x["b"] - x["a"] <= has[x["snd"]] + .03)
            )
        )
        if not ok:
            raise Bad(400, "One of the edits could not be read", id=x.get("id") if isinstance(x, dict) else None)
# ---- versions


def versions(P):
    out = []
    for f in sorted((P / "edits-history").glob("*.json"), reverse=True):
        try:
            d = json.loads(f.read_text())
            out.append(
                {
                    "id": f.stem, "name": d["name"], "at": d["at"],
                    "count": sum((len(d["edits"].get(k, [])) for k in ("add", "change", "remove")))
                }
            )
        except (ValueError, KeyError):
            pass
    return sorted(out, key=lambda v: -v["at"])


def add_version(P, name):
    with LOCK:
        i = time.strftime("%Y%m%d-%H%M%S")
        n = 0
        while (P / f"edits-history/{i}{'-' + str(n) if n else ''}.json").exists():
            n += 1
        save(
            P / f"edits-history/{i}{'-' + str(n) if n else ''}.json",
            {"name": str(name or "Saved version")[:80], "at": time.time(), "edits": edits.read(P) or edits.none(P)}
        )
        return versions(P)


def restore(P, i, b):
    if not re.match(r"^[\d-]+$", str(i)) or not (P / f"edits-history/{i}.json").exists():
        raise Bad(404, "This version does not exist")
    with LOCK:
        same_build(P, model(P), b)
        if b.get("rev") != rev(P):
            raise Bad(
                409, "These edits were changed in another window. Open the project again to see them.", rev=rev(P)
            )
        add_version(P, "Before going back")
        save(P / "edits.json", J(P / f"edits-history/{i}.json")["edits"])
        return state(P)
# ---- jobs: prepare a preview, or render. One at a time, each in its own process group so Stop stops all of it.


class Job:

    def __init__(self, P, kind):
        self.P, self.kind, self.p, self.text, self.st, self.err, self.t0, self.t1, self.proc, self.stopped = (
            P, kind, 0.0, "Waiting for the other job", "wait", None, time.time(), 0, None, False
        )

    def view(self):
        return {
            "kind": self.kind, "p": round(self.p, 3), "text": self.text, "st": self.st, "error": self.err,
            "secs": round((self.t1 if self.st in ("done", "error", "stopped") else time.time()) - self.t0)
        }

    def go(self):
        try:
            with QUEUE:
                if self.stopped:
                    raise InterruptedError
                self.st = "run"
                self.t0 = time.time()
                system.awake(True)
                getattr(self, self.kind)()
                self.st = "done"
                self.p = 1.0
        except InterruptedError:
            self.st = "stopped"
            self.text = "Stopped"
        except Exception as e:
            self.st = "error"
            self.err = str(e)[-400:] or type(e).__name__
            if not isinstance(e, No):
                traceback.print_exc()
        finally:
            system.awake(False)
            self.t1 = time.time()

    def say(self, p, t):
        self.p, self.text = (p, t)

    def prepare(self):
        project.prepare(self.P.name, self.say)

    def program(self, cmd, log, cwd):
        """one program of a render, in its own group so Stop ends all of it"""
        with open(log, "w") as w:
            self.proc = system.start(cmd, cwd=cwd, stdin=subprocess.DEVNULL, stdout=w, stderr=subprocess.STDOUT)
            p0 = self.p
            save(self.left, {"pid": self.proc.pid, "mark": f".{self.P.name}-new"})
            while self.proc.poll() is None:
                if self.stopped:
                    self.kill()
                m = re.findall(
                    r"(\d{1,3})%", log.read_text(errors="ignore")[-3000:]
                ) if log.name == "render.log" else None
                if m:
                    self.p = max(self.p, p0 + (.95 - p0) * min(100, int(m[-1])) / 100)
                time.sleep(.3)
            system.patient(lambda: self.left.unlink(missing_ok=True))
        self.go_on()
        if self.proc.returncode:
            raise RuntimeError((log.read_text(errors="ignore").strip() or "The render stopped")[-400:])

    def go_on(self):
        """Stop also counts between two programs"""
        if self.stopped:
            raise InterruptedError

    @property
    def left(self):
        """what recover() needs when this server is gone before the program is"""
        return CACHE / self.P.name / "running.json"

    def kill(self):
        if self.proc:
            system.end(self.proc)

    def stop(self):
        self.stopped = True
        self.text = "Stopping"
        # still in the queue: nothing to end
        if self.st == "wait":
            self.st = "stopped"
            self.t1 = time.time()
        elif self.proc and self.proc.poll() is None:
            self.kill()

    def render(self):
        """the edits go into a copy, and the project's own HyperFrames version renders that to a new file"""
        P, C = (self.P, CACHE / self.P.name)
        self.say(.0, "Putting your edits in")
        F = project.made(P)
        F.parent.mkdir(exist_ok=True)
        for d in (F.parent, C):
            if shutil.disk_usage(d).free < MIN_FREE:
                raise RuntimeError(
                    f"A render needs {MIN_FREE / 1e9:.0f} GB free. Free some space, then render again."
                )
        with LOCK:
            data = edits.read(P) or edits.none(P)
            add_version(P, "Before render")
            rv = rev(P)
        W = C / "render"
        new = F.with_name(f".{P.name}-new.mp4")
        E = project.bake(P, data, W)
        v, fps = project.renderer(P)
        # the length of the project as it is in this copy: it can have changed while the job was waiting
        total = E.total
        srt = F.with_suffix(".srt")
        try:
            self.p = .02
            self.text = "Rendering the video"
            self.program(
                ["npx", "--yes", f"hyperframes@{v}", "render", "-o", new, "--fps", fps, "--crf", 10],
                C / "render.log", W
            )
            self.say(.97, "Checking the file")
            if E.cuts:
                cut, line = project.shorter(new, E.cuts, total, fps)
                self.program(line, C / "cut.log", W)
                system.over(cut, new, 20)
            self.go_on()
            q = project.level(P, new)
            if q:
                self.program(q[1], C / "level.log", W)
                system.over(q[0], new, 20)
            if abs(length(new) - E.warp(total)) > 1:
                raise RuntimeError("The new file is broken or too short. The one before is still there.")
            self.go_on()
            try:
                system.over(new, F, 20)
            except PermissionError:
                raise No(f"{F.name} is open in another program, so the new one could not take its place. Close it there and render again.")
            # the captions as a file too, when the first video has them
            if any((f != srt for f in (P / "out").glob("*.srt"))):
                srt.write_text(project.subtitles(P, data))
        finally:
            for k in (".mp4", "-cut.mp4", "-level.mp4"):
                system.patient(lambda: new.with_name(new.stem + k).unlink(missing_ok=True))
            shutil.rmtree(W, ignore_errors=True)
        save(C / "rendered.json", {"at": time.time(), "rev": rv})
        # nobody has watched this one yet
        try:
            with LOCK:
                r = review(P)
                if r.pop("final", None):
                    save(P / "review.json", r)
        except Bad:
            pass
        self.text = "Ready to watch"


def length(f):
    """seconds of a video file, 0 when it is missing or cannot be read"""
    try:
        return project.duration(f) if f and f.exists() else 0
    except (subprocess.CalledProcessError, ValueError, OSError):
        return 0


def recover():
    """the server was gone in the middle of a render: end what is left of it, so a new render does not meet the old one"""
    for f in CACHE.glob("*/running.json"):
        d = J(f)
        f.unlink()
        if system.left(d["pid"], d["mark"]):
            print("ended what was left of a render:", f.parent.name, flush=True)


def start(P, kind):
    with LOCK:
        j = JOBS.get(P.name)
        if j and j.st in ("wait", "run"):
            if j.kind == kind:
                return j.view()
            raise Bad(
                409, "Wait until the render is done" if j.kind == "render" else "Wait until the preview is ready"
            )
        JOBS[P.name] = j = Job(P, kind)
        threading.Thread(target=j.go, daemon=True).start()
        return j.view()


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json"):
        b = json.dumps(
            body, ensure_ascii=False
        ).encode() if isinstance(body, (dict, list)) else body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header(
            "Content-Type", ctype + ("; charset=utf-8" if ctype.startswith("text/") or "javascript" in ctype else "")
        )
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(b)

    def file(self, root, rel, linked=False):
        """a file below root, with seeking (Range). linked: also what is in a folder that is linked into root, as the render has it"""
        root = root.resolve()
        rel = Path(unquote(rel))
        f = (root / rel).resolve()
        inside = root in f.parents
        if linked and not inside:
            inside = not rel.anchor and not any(x.startswith(".") for x in rel.parts) and f.suffix.lower() in project.LINKED
        if not inside or not f.is_file():
            raise Bad(404, "Not found")
        n = f.stat().st_size
        a, b, code = (0, n - 1, 200)
        m = re.match(r"^bytes=(\d*)-(\d*)$", self.headers.get("Range") or "")
        if m and (m[1] or m[2]):
            a, b, code = (
                int(m[1]), min(int(m[2]), n - 1) if m[2] else n - 1, 206
            ) if m[1] else (max(0, n - int(m[2])), n - 1, 206)
            if a > b:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{n}")
                self.send_header("Content-Length", "0")
                return self.end_headers()
        self.send_response(code)
        ct = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        self.send_header("Content-Type", ct + ("; charset=utf-8" if ct.startswith("text/") else ""))
        self.send_header("Content-Length", str(max(0, b - a + 1)))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        if code == 206:
            self.send_header("Content-Range", f"bytes {a}-{b}/{n}")
        self.end_headers()
        if self.command == "HEAD":
            return
        left = b - a + 1
        for q in system.pieces(f, a, left):
            self.wfile.write(q)
            left -= len(q)
        # less than was said: only a new connection makes that clear to the browser
        if left:
            self.close_connection = True

    def guard(self, post=False):
        """only pages opened on this computer may talk to the app (a website in another tab may not)"""
        h = (self.headers.get("Host") or "").rsplit(":", 1)[0]
        o = self.headers.get("Origin")
        if h not in ("localhost", "127.0.0.1") or (o and urlparse(o).netloc != self.headers.get("Host")) or (
            post and self.headers.get("Content-Type", "").split(";")[0] != "application/json"
        ):
            raise Bad(403, "Open the app on this computer")

    def handle_one(self, fn):
        try:
            fn()
        except Bad as e:
            self.send(e.code, e.body)
        except No as e:
            self.send(400, {"error": str(e)})
        except ConnectionError:
            self.close_connection = True
        except Exception as e:
            traceback.print_exc()
            try:
                self.send(500, {"error": "Something went wrong in the app: " + str(e)[:200]})
            except OSError:
                self.close_connection = True

    def do_GET(self):
        self.handle_one(self.get)

    def do_HEAD(self):
        self.handle_one(self.get)

    def do_POST(self):
        self.handle_one(self.post)

    def get(self):
        self.guard()
        u = unquote(urlparse(self.path).path)
        q = u.strip("/").split("/")
        if u == "/":
            return self.file(HERE / "web", "index.html")
        if u == "/web/gsap.min.js":
            return self.file(GSAP.parent, GSAP.name)
        if q[0] == "web":
            return self.file(HERE / "web", "/".join(q[1:]))
        if u == "/api/projects":
            return self.send(200, projects())
        # what the window asks before it closes: quick, and no project is read for it
        if u == "/api/jobs":
            return self.send(200, {"jobs": [j.view() for j in list(JOBS.values())]})
        if q[:2] == ["api", "p"] and len(q) in (3, 4):
            P = proj(q[2])
            j = JOBS.get(P.name)
            j = j and j.view()
            if q[3:] == ["job"]:
                return self.send(200, {"job": j, "key": [project.key(P)], "rev": rev(P)})
            if q[3:] == ["versions"]:
                return self.send(200, {"versions": versions(P)})
            if len(q) == 3:
                f = project.finished(P)
                secs = length(f)
                try:
                    r = review(P)
                except Bad:
                    r = {}
                d = {
                    "name": P.name, "job": j, "notes": r.get("notes", []), "final": r.get("final", False),
                    "rendered": J(CACHE / P.name / "rendered.json"),
                    "finished": {
                        "at": f.stat().st_mtime, "mb": round(f.stat().st_size / 1e6), "secs": secs, "path": str(f)
                    } if secs else None
                }
                if not project.ready(P.name):
                    return self.send(200, {**d, "ready": False})
                return self.send(200, {**d, "ready": True, "sounds": sounds(P), "model": model(P), **state(P)})
        if q[0] == "preview" and len(q) == 3:
            P = proj(q[1])
            if q[2] == "strip.jpg":
                return self.file(CACHE / P.name, q[2])
            if q[2] == "player.html" and (CACHE / P.name / "model.json").exists():
                return self.send(200, project.player(P.name), "text/html")
        if q[0] == "file" and len(q) > 3 and (q[2] == "assets"):
            return self.file(proj(q[1]) / "assets", "/".join(q[3:]))
        # a file a scene asks for: the marked pages, and pictures, sounds, fonts and the like from the project
        if q[0] == "hf" and len(q) > 2:
            P = proj(q[1])
            r = "/".join(q[2:])
            if re.fullmatch(r"~[\w~-]+\.html", r):
                return self.file(CACHE / P.name / "pages", r[1:])
            if any((x.startswith(".") for x in q[2:])) or Path(r).suffix.lower() not in project.KINDS:
                raise Bad(404, "Not found")
            return self.file(P, r, linked=True)
        if q[0] == "finished" and len(q) == 2:
            f = project.finished(proj(q[1]))
            if not f:
                raise Bad(404, "No finished video yet")
            return self.file(f.parent, f.name)
        raise Bad(404, "Not found")

    def post(self):
        n = int(self.headers.get("Content-Length") or 0)
        q = urlparse(self.path).path.strip("/").split("/")
        if n > 8e6:
            self.close_connection = True
            raise Bad(413, "Too large")
        raw = self.rfile.read(n)
        self.guard(True)
        try:
            b = json.loads(raw or b"{}")
            assert isinstance(b, dict)
        except (ValueError, AssertionError):
            raise Bad(400, "The request could not be read")
        if q == ["api", "folders"]:
            if b.get("add"):
                config.add(b["add"])
            if b.get("remove"):
                config.remove(b["remove"])
            return self.send(200, projects())
        if q == ["api", "open"]:
            return self.send(200, {"open": project.open_(b.get("path") or ""), **projects()})
        if q == ["api", "agents"]:
            config.teach(b.get("on") is True)
            return self.send(200, projects())
        if q == ["api", "example"]:
            config.example()
            return self.send(200, projects())
        if len(q) != 4 or q[:2] != ["api", "p"]:
            raise Bad(404, "Not found")
        P = proj(q[2])
        a = q[3]
        if a == "prepare":
            return self.send(200, start(P, "prepare"))
        if a == "stop":
            j = JOBS.get(P.name)
            if j and j.st in ("wait", "run") and (j.kind == "render"):
                j.stop()
            return self.send(200, {"job": j and j.view()})
        if a in ("edits", "versions", "restore", "render") and (not model(P)):
            raise Bad(409, "Prepare the preview first")
        if a in ("edits", "restore", "render", "versions"):
            try:
                edits.read(P)
            except edits.Foreign:
                raise Bad(409, "This project has edits from another app. Nothing was written over them.", broken=True)
            except Exception:
                raise Bad(409, "edits.json is damaged. Nothing was written over it.", broken=True)
        if a == "edits":
            return self.send(200, write_edits(P, b))
        if a == "versions":
            return self.send(200, {"versions": add_version(P, b.get("name"))})
        if a == "restore":
            return self.send(200, restore(P, b.get("id"), b))
        if a == "render":
            if not project.ready(P.name):
                raise Bad(409, "This project was changed. Load the new version, then render again.", rebuilt=True)
            gone = project.missing(P)
            if gone:
                raise Bad(
                    409,
                    "Some files of this project are not on this computer any more, so a render would have empty places: " + ", ".join(gone[:3])
                )
            return self.send(200, start(P, "render"))
        if a == "notes":
            ns = b.get("notes")
            if not isinstance(ns, list) or len(ns) > 500 or (
                not all(
                    (
                        isinstance(x, dict) and NUM(x.get("g")) and isinstance(x.get("text"), str) and (0 < len(x["text"]) <= 2000) and re.match(
                            r"^\w{1,40}$", str(x.get("id"))
                        ) and (x.get("st") in ("new", "sent"))
                        for x in ns
                    )
                )
            ):
                raise Bad(400, "The notes could not be read")
            with LOCK:
                r = review(P)
                if "was" in b and b["was"] != r.get("notes", []):
                    raise Bad(409, "The notes were changed in another window", notes=r.get("notes", []))
                r["notes"] = [{k: x[k] for k in ("id", "g", "text", "st", "line", "part") if k in x} for x in ns]
                save(P / "review.json", r)
            return self.send(200, {"notes": r["notes"]})
        if a == "final":
            with LOCK:
                r = review(P)
                r["final"] = bool(b.get("final"))
                save(P / "review.json", r)
            return self.send(200, {"final": r["final"]})
        raise Bad(404, "Not found")


class Srv(ThreadingHTTPServer):
    daemon_threads = True
    # a page with many scenes asks for many files at once; the default of 5 dropped some of them
    request_queue_size = 256
    # on Windows this would let a second server take the same port
    allow_reuse_address = not system.WIN

    def handle_error(self, request, address):
        """a browser that closes a connection early is nothing to write about"""
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, address)


def main():
    if system.WIN and not sys.flags.utf8_mode:
        # Windows would read every file in the letters of its own country
        sys.exit(subprocess.call([sys.executable, "-X", "utf8", *sys.argv]))
    if os.environ.get("KITESTUDIO_LOG"):
        # the Windows app has no other way to keep what is printed
        sys.stdout = sys.stderr = open(os.environ["KITESTUDIO_LOG"], "w", buffering=1)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    CACHE.mkdir(parents=True, exist_ok=True)
    if config.needs():
        config.shell_path()
    srv = Srv(("127.0.0.1", port), H)
    recover()
    print(f"Open http://localhost:{port}", flush=True)
    for n in config.needs():
        print(f"{n['name']} is missing. {n['why']} {n['how']}", flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
if __name__ == "__main__":
    main()
