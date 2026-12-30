"""One HyperFrames project: its own pages, made ready for the preview, and written again with the edits for a render.
The project itself is only read. The edits are in <project>/edits.json (edits.py), and a render works on a copy in the app's cache,
so index.html and compositions/ stay as they were made."""
import array, hashlib, html as H, json, math, os, re, shutil, subprocess, sys, time
from pathlib import Path
import config, edits, markup as mt, system
from config import CACHE, HERE, No
# seconds between two small pictures; points a second in the drawing of a sound
STEP, WPS = (2.0, 40)
NAME = re.compile(r"^[A-Za-z0-9][\w.-]{0,90}$")
# raise when the files below change shape
VERSION = 2
# what a motion may ask for
KINDS = {
    ".css", ".js", ".mjs", ".json", ".woff2", ".woff", ".ttf", ".otf", ".png", ".jpg", ".jpeg", ".webp", ".gif",
    ".svg", ".avif", ".mp4", ".webm", ".mov", ".wav", ".mp3", ".m4a", ".ogg"
}
attrs = lambda t: {k: H.unescape(a or b) for k, a, b in re.findall(r"""([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""", t)}
num = lambda v, d=0.0: float(v) if re.fullmatch(r"\s*-?\d*\.?\d+\s*", str(v)) else d
COMP = re.compile(r"<[a-zA-Z][^<>]*\bdata-composition-id\s*=[^<>]*>")
HOST = re.compile(r"<([a-zA-Z][\w-]*)\b([^<>]*\bdata-composition-src\s*=[^<>]*)>\s*</\1>")
AUDIO = re.compile(r"<audio\b([^<>]*)>(?:\s*</audio>)?", re.I)
COMMENT = re.compile(r"(<style\b.*?</style>|<script\b.*?</script>)|<!--.*?-->", re.S | re.I)
# a page without what is commented out in it. An empty comment stays, so the texts beside it keep their numbers
quiet = lambda h: COMMENT.sub(lambda m: m[1] or "<!---->", h)
# the same from a folder that is linked into the project. Not .json: outside the project that can be somebody's keys
LINKED = KINDS - {".json"}
# a sound file (or its id) that is somebody talking
SPOKEN = re.compile(r"(^|[-_])(end)?-?(vo|voice|voiceover|narration|narrator|speech)[-_]?\d*([-_.]|$)", re.I)
CAP = re.compile(r"(^|[\s_-])(cap|captions?|subtitles?)($|[\s_-])", re.I)
VOID = set("area base br col embed hr img input link meta source track wbr".split())
GSAP = re.compile(r"^(https?:)?//.*/gsap(@[^/]*)?/(dist/)?gsap(\.min)?\.js$")
SCRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.S | re.I)


def duration(f):
    return float(
        subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)],
            capture_output=True, text=True, check=True
        ).stdout
    )


def sound_wave(f):
    """how loud a sound is, 0 to 99, WPS times a second"""
    raw = array.array("h")
    q = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(f), "-vn", "-ac", "1", "-ar", "4000", "-f", "s16le", "-"],
        capture_output=True, check=True
    ).stdout
    raw.frombytes(q[:len(q) // 2 * 2])
    n = 4000 // WPS
    if sys.byteorder == "big":
        raw.byteswap()
    return [min(99, max(map(abs, raw[i:i + n])) * 100 // 32768) for i in range(0, len(raw), n)]
# ---- where the projects are
FAR = "/Volumes/"


def far(p):
    """a link to another drive. macOS holds the app there until it is allowed to look, so nothing the app does by itself may touch such a place: the whole list would wait too"""
    return p.is_symlink() and os.readlink(p).startswith(FAR)


def is_project(d):
    """a folder with an index.html that has a composition in it"""
    f = d / "index.html"
    if far(d) or not f.is_file():
        return False
    try:
        with open(f, errors="ignore") as r:
            return "data-composition-id" in r.read(200000)
    except OSError:
        return False


def around():
    """every folder that may be a project: the ones in a chosen folder, or that folder itself"""
    for r in config.folders():
        try:
            l = [r] if is_project(r) else sorted(r.iterdir()) if r.is_dir() else []
        except OSError:
            # a drive that is not there, or a folder the app may not read
            l = []
        yield from l


def find(name):
    return next((d for d in around() if d.name == name and is_project(d)), None) if NAME.match(name or "") else None


def open_(text):
    """a folder (or a file in it) that something outside the app asks to open -> the name of the project, None for a folder with projects in it"""
    p = Path(str(text)).expanduser()
    if not p.is_absolute() or not p.exists():
        raise config.No(f"There is nothing at {p}")
    if p.is_file():
        p = p.parent
    if not is_project(p):
        try:
            some = any((is_project(d) for d in p.iterdir()))
        except OSError:
            raise config.No(f"The app may not read {p}")
        if not some:
            raise config.No(f"There is no HyperFrames project in {p}. A project is a folder with an index.html that has a composition in it.")
        config.add(p)
        return None
    if not NAME.match(p.name):
        raise config.No(f"The folder name “{p.name}” has a space or a special letter in it. Rename it with letters, numbers, dots and dashes only, then open it again.")
    there = find(p.name)
    if there and not there.samefile(p):
        raise config.No(f"Another project with the name {p.name} is already here, in {there.parent}. Give one of the two folders another name.")
    if not there:
        config.add(p)
    return p.name


def all_():
    """(every project there is, the newest first; the names the app cannot use: a space or a special letter, or the same name twice)"""
    out, no = ({}, [])
    for d in around():
        if d.name.startswith(".") or not is_project(d):
            continue
        if NAME.match(d.name) and d.name not in out:
            out[d.name] = d
        elif out.get(d.name) != d:
            no.append(d.name)
    return (
        sorted(
            out.values(),
            key=lambda d: -max(
                (
                    f.stat().st_mtime
                    for f in (d / "index.html", *([d / "edits.json"] if (d / "edits.json").exists() else []))
                )
            )
        ),
        no
    )


def title(d):
    return d.name.replace("-", " ").replace("_", " ").capitalize()
# never to another drive


def made(P):
    return P / ("edited" if far(P / "out") else "out") / f"{P.name}-edited.mp4"


def finished(P):
    """the file with the edits, or else the newest finished one"""
    if made(P).exists():
        return made(P)
    if far(P / "out"):
        return None
    l = [f for f in (P / "out").glob("*.mp4") if not f.name.startswith(".")] if (P / "out").is_dir() else []
    return max(l, key=lambda f: f.stat().st_mtime, default=None)
# ---- reading it


def comps(P):
    """the files of its scenes, one for every time a scene is used"""
    return re.findall(r"""data-composition-src\s*=\s*["']([^"']+)["']""", quiet((P / "index.html").read_text()))


def key(P):
    """changes when one of its pages changes"""
    h = hashlib.sha1(f"kitestudio{VERSION}".encode())
    c = comps(P)
    # before 0.3.6 these projects were read in another way, so their preview is made again
    old = len(c) > len(set(c))
    for f in [P / "index.html", *(P / x for x in sorted(set(c))), *sorted(P.glob("*.css"))]:
        if f.is_file():
            b = f.read_bytes()
            h.update(f.name.encode() + b)
            old = old or f.suffix != ".css" and re.search(rb"<!--(?:(?!-->).)*(<audio\b|\bdata-composition-src|\bsrc\s*=)", b, re.S | re.I)
    if old:
        h.update(b"0.3.6")
    return h.hexdigest()[:16]


def split(h):
    """a page -> (head, body): a composition file is a <template>, or a page of its own"""
    t = re.search(r"<template\b[^>]*>(.*)</template>", h, re.S | re.I)
    if t:
        return ("", t[1])
    b = re.search(r"<body\b[^>]*>(.*)</body>", h, re.S | re.I)
    d = re.search(r"<head\b[^>]*>(.*?)</head>", h, re.S | re.I)
    if not b:
        raise No("One of its pages has no content the app can read")
    return (d[1] if d else "", b[1])


def scripts(h):
    """(the page without its scripts, addresses of the scripts it loads, its own scripts)"""
    src, own = ([], [])
    for a, t in SCRIPT.findall(h):
        a = attrs(a)
        if a.get("type", "text/javascript") == "module":
            raise No("It loads its script as a module, and the app cannot play that yet")
        if a.get("type", "text/javascript") not in ("text/javascript", "application/javascript", ""):
            continue
        if a.get("src"):
            src.append(a["src"])
        elif t.strip():
            own.append(t)
    return (SCRIPT.sub("", h), src, own)
# HyperFrames never renders with a font of the computer: it takes one of its own in its place (its FONT_ALIAS_MAP). The two it takes most are here too.
OWN = {
    "inter": (
        "Inter",
        "arial avenir avenir-next calibri candara corbel dejavu-sans geneva helvetica helvetica-bold helvetica-neue inter liberation-sans lucida-grande lucida-sans lucida-sans-unicode noto-sans optima sf-pro sf-pro-display sf-pro-rounded sf-pro-text tahoma trebuchet-ms verdana",
        ((400, "100 500"), (700, "600 700"), (900, "800 900"))
    ),
    "mono": (
        "JetBrainsMono",
        "andale-mono consolas courier courier-new dejavu-sans-mono jetbrains-mono liberation-mono lucida-console lucida-sans-typewriter menlo monaco sf-mono",
        ((400, "100 500"), (700, "600 900"))
    )
}
# where the letters of the added texts are in the copy that is rendered
FONTS = "assets/kitestudio-fonts"
SWAP = {n.replace("-", " "): v for v in OWN.values() for n in v[1].split()}
PLAIN = set(
    "serif sans-serif monospace cursive fantasy system-ui ui-sans-serif ui-serif ui-monospace ui-rounded math emoji inherit initial unset revert -apple-system blinkmacsystemfont".split()
)


def fonts(h):
    """(the rules for the fonts this page names but does not bring, the names the app has nothing for)"""
    t = re.sub(r"""(style\s*=\s*)"([^"]*)\"""", lambda m: m[1] + "~" + H.unescape(m[2]) + ";~", h)
    have = {x.lower() for x in re.findall(r"""@font-face\s*\{[^}]*?font-family\s*:\s*["']?([^"';}]+)""", t)}
    names = []
    for l in re.findall(r"""font-family\s*:\s*([^;}<]+)""", re.sub(r"@font-face\s*\{[^}]*\}", "", t)) + re.findall(r"""\bfont\s*:[^;}<]*?\d(?:px|em|rem|%|vw|vh|pt)(?:\s*/\s*[\w.%]+)?\s+([^;}<]+)""", t):
        names += [re.sub(r"\s*!important", "", x).strip(" \"'\n\t") for x in l.split(",")]
    names = [
        x
        for x in dict.fromkeys(names) if re.fullmatch(r"[A-Za-z][\w -]*", x) and x.lower() not in have and (x.lower() not in PLAIN)
    ]
    css = "".join(
        (
            f"@font-face{{font-family:'{x}';src:url('/web/fonts/{SWAP[x.lower()][0]}-{f}.woff2') format('woff2');font-weight:{w};font-display:block}}"
            for x in names if x.lower() in SWAP for f, w in SWAP[x.lower()][2]
        )
    )
    return (
        f"<style>{css}</style>" if css else "",
        [] if "fonts.googleapis.com" in t else [x for x in names if x.lower() not in SWAP]
    )
# the pages are shown from the project's own folder


def up(h):
    return re.sub(r"""(["'(])(?:\.\./)+(assets|fonts|images|media|compositions)/""", r"\1\2/", h)


def not_in(css, i):
    """the style of index.html without its rules for #i inside a scene. HyperFrames takes the id away from the root of a scene, so a
    background there would else hide the scene below while two of them change over"""
    return re.sub(rf"#{re.escape(i)}(?![\w-])(?=[^{{}}]*\{{)", lambda m: m[0] + ":not([data-hc-root] *)", css) if i else css


def with_(tag, css):
    return mt.styled(tag, css)
PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Scene</title>%s
<style>html,body{margin:0;padding:0;width:%dpx;height:%dpx;overflow:hidden;%s}iframe.sc{position:absolute;left:0;top:0;width:%dpx;height:%dpx;border:0;visibility:hidden;pointer-events:none;color-scheme:normal}</style></head><body>%s
%s<script>window.__timelines={};window.__make=function(){
%s
};</script></body></html>"""


def read(P):
    """everything about the project: size, length, its pages (ready to show) and sounds"""
    head, body = split(quiet((P / "index.html").read_text()))
    m = COMP.search(body)
    if not m:
        raise No("Its index.html has no composition in it")
    root = attrs(m[0])
    W, Hh = (round(num(root.get("data-width"))), round(num(root.get("data-height"))))
    if not (W and Hh):
        raise No("Its size is not written in index.html")
    hosts = [{**attrs(a), "tag": f"<{t}{a}>"} for t, a in HOST.findall(body)]
    if len(re.findall(r"\bdata-composition-src\s*=", SCRIPT.sub("", body))) != len(hosts):
        raise No("One of its scenes is written in a way the app cannot read yet")
    sounds = [{**attrs(a), "~at": ("index.html", k, 0.0)} for k, a in enumerate(AUDIO.findall(body))]
    end = lambda x: num(x.get("data-start")) + num(x.get("data-duration"))
    total = num(root.get("data-duration")) or max([end(x) for x in [*hosts, *sounds]] or [0])
    if total <= 0:
        raise No("Its length is not written in index.html")
    if "getVariables" in body or any((h.get("data-variable-values") for h in hosts)):
        raise No("It uses variables, and the app cannot play those yet")
    if re.search(r"""\bdata-start\s*=\s*["'](?!\s*-?[\d.]+\s*["'])""", SCRIPT.sub("", body)):
        raise No("One of its scenes starts after another one by name, and the app cannot read that yet")
    _, src, own = scripts(head + body)
    css = "".join(re.findall(r"<style\b.*?</style>|<link\b[^>]*stylesheet[^>]*>", head, re.S | re.I))
    # gsap itself also without the internet
    load = lambda l: "".join(
        ('<script src="' + ("/web/gsap.min.js" if GSAP.search(s) else H.escape(s)) + '"></script>' for s in l)
    )
    see = lambda h, js, l, bg, css=css: up(
        PAGE % (
            css, W, Hh, bg, W, Hh, h, load(l),
            "\n".join(js) if len(js) < 2 else "\n".join(("{" + x + "\n}" for x in js))
        )
    )
    pages, S, used = ({}, [], {})
    marks = SCRIPT.sub("", mt.marked(body))
    marks = AUDIO.sub("", marks)
    ids = []
    for h in hosts:
        f = (P / h["data-composition-src"]).resolve()
        if P.resolve() not in f.parents or not f.is_file():
            raise No(f"One of its scenes is missing: {h['data-composition-src']}")
        th, inner = split(quiet(f.read_text()))
        r = COMP.search(inner)
        cid = attrs(r[0])["data-composition-id"] if r else h.get("data-composition-id", "")
        if re.search(r"\bdata-composition-src\s*=", SCRIPT.sub("", inner)):
            raise No("It has a motion inside a motion, and the app cannot open that yet")
        if "getVariables" in inner:
            raise No("It uses variables, and the app cannot play those yet")
        i = re.sub(r"[^\w-]", "-", h.get("data-composition-id") or cid)
        k = i
        while k in ids or k == "main~":
            k += "-2"
        ids.append(k)
        rest, l, js = scripts(mt.marked(inner))
        a, d = (num(h.get("data-start")), num(h.get("data-duration")) or total)
        for q, x in enumerate(AUDIO.findall(rest)):
            x = attrs(x)
            sounds.append(
                {**x, "data-start": str(a + num(x.get("data-start"))), "~at": (h["data-composition-src"], q, a)}
            )
        w, hh = (h.get("data-width", W), h.get("data-height", Hh))
        own_tag = with_(
            re.sub(r"\s(data-start|data-duration)\s*=\s*(\"[^\"]*\"|'[^']*')", "", h["tag"]),
            f"position:absolute;width:{num(w, W):g}px;height:{num(hh, Hh):g}px"
        )
        own_tag = re.sub(r"^<[\w-]+", lambda q: q[0] + " data-hc-root", own_tag)
        name = re.match(r"<([\w-]+)", own_tag)[1]
        rt = re.match(r"<([\w-]+)", m[0])[1]
        frame = re.sub(
            r"\s(data-start|data-duration)\s*=\s*(\"[^\"]*\"|'[^']*')", "",
            with_(m[0], "position:relative;background:none")
        )
        tcss = "".join(re.findall(r"<style\b.*?</style>|<link\b[^>]*stylesheet[^>]*>", th, re.S | re.I))
        pages[k] = see(
            f"{frame}{tcss}{AUDIO.sub('', rest)}".replace(frame, frame + own_tag, 1) + f"</{name}></{rt}>", js,
            [*src, *[s for s in l if s not in src]], "background:none!important", not_in(css, attrs(r[0]).get("id") if r else "")
        )
        S.append(
            {
                "id": k, "tid": cid, "file": h["data-composition-src"], "a": round(a, 3),
                "b": round(min(total, a + d), 3), "texts": words(inner), "els": mt.els(inner),
                "caps": captions(inner, a, total), **({"ro": 1} if h["data-composition-src"] in used else {})
            }
        )
        used[h["data-composition-src"]] = 1
    # the project's own page around them: every scene in its place, in a small frame
    more = []
    it = iter(ids)
    marks = HOST.sub(
        lambda q: (
            lambda k: f'<iframe class="sc" id="sc-{k}" src="~{k}.html" title="Scene" tabindex="-1"></iframe>'
        )(next(it)),
        marks
    )
    pages["main~"] = see(marks, own, src, "").replace("<body>", "<body data-hc-root>", 1)
    S.insert(
        0,
        {
            "id": "main~", "tid": root["data-composition-id"], "file": "index.html", "a": 0, "b": round(total, 3),
            "texts": words(body), "els": mt.els(body), "caps": captions(body, 0, total)
        }
    )
    for k, h in pages.items():
        css, no = fonts(h)
        more += no
        pages[k] = h.replace("<title>Scene</title>", "<title>Scene</title>" + css, 1)
    need = {H.unescape(u) for h in pages.values() for u in re.findall(r"""\bsrc\s*=\s*["']([^"'~]+)["']""", h)} | {x["src"] for x in sounds if x.get("src")}
    missing = sorted(
        (
            u
            for u in need if not re.match(r"(https?:|data:|//|/web/)", u) and (
                not (P / re.sub(r"[?#].*", "", u)).is_file()
            )
        )
    )
    # the words of a caption have the caption's own times
    for s in S:
        at = {n: [c["a"], c["b"]] for c in s["caps"] for n in c["t"]}
        s["texts"] = [[n, x, *at.get(n, [])] for n, x in s["texts"]]
    return {
        "missing": missing, "fonts": list(dict.fromkeys(more)), "size": [W, Hh], "total": round(total, 3),
        "scenes": S, "pages": pages, "sounds": [x for x in sounds if x.get("src")]
    }


def captions(page, off, total):
    """its captions: things with a start and an end of their own, words in them, and a class that says what they are.
    n: number of the thing, t: numbers of its texts, ids: its own and everything in it (words that light up)"""
    out, n, t, now = ([], 0, 0, None)
    for i, x in enumerate(mt.TAGS.split(page)):
        if i % 2 == 0:
            if x.strip(mt.WS):
                if now:
                    now["t"].append(t)
                    now["w"].append(H.unescape(x).strip())
                t += 1
            continue
        if re.match(r"<(style|script)\b|<!", x, re.I):
            continue
        if mt.OPEN.match(x):
            a = attrs(x)
            if now is None and "data-start" in a and ("data-duration" in a) and CAP.search(a.get("class", "")):
                now = {
                    "n": n, "a": round(off + num(a["data-start"]), 3),
                    "b": round(min(total, off + num(a["data-start"]) + num(a["data-duration"])), 3), "t": [], "w": [],
                    "ids": [], "in": 0
                }
            if now and a.get("id"):
                now["ids"].append(a["id"])
            if now and re.match(r"<([\w:-]+)", x)[1].lower() not in VOID and (not x.endswith("/>")):
                now["in"] += 1
            n += 1
        elif now:
            now["in"] -= 1
            if not now["in"]:
                out += [now] if now["t"] else []
                now = None
    return [
        {"n": c["n"], "a": c["a"], "b": c["b"], "t": c["t"], "ids": c["ids"], "text": " ".join(c["w"])} for c in out
    ]


def missing(P):
    return read(P)["missing"]
GAPS = {}


def gaps(P):
    """for the list: 1 = files are missing, 2 = the app cannot open it. Read again only when the project changed"""
    A = P / "assets"
    try:
        k = (key(P), A.stat().st_mtime if A.is_dir() else 0)
    except (OSError, ValueError):
        # its index.html is not UTF-8, or cannot be read at all
        return 2
    if GAPS.get(P, (0,))[0] != k:
        try:
            g = 1 if missing(P) else 0
        except (No, OSError, ValueError, KeyError):
            g = 2
        GAPS[P] = (k, g)
    return GAPS[P][1]


def words(page):
    return [
        [n, t]
        for n, t in enumerate(mt.texts(page)) if re.search(r"[^\W\d_]", t) or (len(t) > 1 and re.search(r"\d", t))
    ]
WAVES = {}


def wave(f):
    k = (str(f), f.stat().st_mtime)
    if k not in WAVES:
        WAVES[k] = sound_wave(f)
    return WAVES[k]


def phrases(w, s, d):
    """a stretch of a voice file -> its phrases [(from, to, heard from, heard to)] in seconds of that stretch. They touch in the middle of a pause, so nothing is lost"""
    q = w[round(s * WPS):round((s + d) * WPS)]
    low = min(20, max(4, sorted(w)[len(w) // 10] * 1.5 + 1)) if w else 4
    runs = []
    for i, v in enumerate(q):
        if v <= low:
            continue
        if runs and i - runs[-1][1] < .28 * WPS:
            runs[-1][1] = i + 1
        else:
            runs.append([i, i + 1])
    runs = [r for r in runs if r[1] - r[0] > .08 * WPS]
    if not runs:
        return [(0.0, d, 0.0, d)]
    cut = [0.0, *[round((p[1] + r[0]) / 2 / WPS, 3) for p, r in zip(runs, runs[1:])], d]
    return [
        (cut[k], cut[k + 1], round(max(cut[k], a / WPS - .03), 3), round(min(cut[k + 1], b / WPS + .03), 3))
        for k, (a, b) in enumerate(runs)
    ]


def spoken(P, R, caps):
    """the voice, one piece for every phrase, so each can be moved. a, b: where it is heard; p: where the piece plays from and to"""
    out, left, seen = ([], [], {})
    twice = {s["file"] for s in R["scenes"] if s.get("ro")}
    for x in R["sounds"]:
        f = P / x["src"]
        at, d, s = (num(x.get("data-start")), num(x.get("data-duration")), num(x.get("data-media-start")))
        if x["~at"][0] in twice or not (
            SPOKEN.search(Path(x["src"]).stem) or SPOKEN.search(x.get("id", ""))
        ) or (not f.is_file()):
            left.append(x)
            continue
        try:
            w = wave(f)
            d = d or duration(f) - s
        except (subprocess.CalledProcessError, ValueError, OSError):
            left.append(x)
            continue
        for k, (u, v, a, b) in enumerate(phrases(w, s, d)):
            out.append(
                {
                    "file": x["src"], "s": round(s + u, 3), "p": [round(at + u, 3), round(at + v, 3)],
                    "a": round(at + a, 3), "b": round(at + b, 3), "vol": num(x.get("data-volume"), 1.0),
                    "wave": w[round((s + a) * WPS):round((s + b) * WPS)], "at": list(x["~at"]),
                    "sig": edits.code(f"{x['src']}|{s:g}|{d:g}|{k}")
                }
            )
    out.sort(key=lambda l: l["a"])
    for n, l in enumerate(out):
        l.update(
            {
                "id": f"say/voice/{n}", "v": f"loud/voice--/{n}", "in": "voice",
                "text": " ".join((c["text"] for c in caps if l["p"][0] <= (c["a"] + c["b"]) / 2 < l["p"][1]))
            }
        )
    return (out, left)


def caps_at(caps, lines, by):
    """captions go with the phrase they belong to. by: {number of the phrase: seconds} -> {number of the caption: (start, end)}, only those that change. web/engine.js captionTimes does the same"""
    if not any(by.values()) or not lines:
        return {}
    q = []
    for i, c in enumerate(caps):
        m = (c["a"] + c["b"]) / 2
        k = min(range(len(lines)), key=lambda k: max(lines[k]["p"][0] - m, m - lines[k]["p"][1], 0))
        q.append([c["a"] + by.get(k, 0), c["b"] + by.get(k, 0), i])
    q.sort(key=lambda x: (x[0], x[2]))
    for p, r in zip(q, q[1:]):
        if p[1] > r[0]:
            p[1] = r[0]
    return {
        i: (round(max(0, a), 3), round(max(b, a + .05), 3))
        for a, b, i in q if abs(a - caps[i]["a"]) > 5e-4 or abs(b - caps[i]["b"]) > 5e-4
    }


def model(P, R):
    """what the app gets to know about a project"""
    snd, n, first = ([], {}, {})
    caps = sorted(
        [{**c, "s": s["id"]} for s in R["scenes"] if not s.get("ro") for c in s["caps"]], key=lambda c: c["a"]
    )
    say, others = spoken(P, R, caps)
    scenes = [{k: v for k, v in s.items() if k != "caps"} for s in R["scenes"]]
    for x in others:
        a, src = (num(x.get("data-start")), x["src"])
        g = re.sub(r"[^\w-]", "-", Path(src).stem)[:40] or "sound"
        at = num(x.get("data-media-start"))
        n[g] = n.get(g, -1) + 1
        d = num(x.get("data-duration"))
        if not d:
            try:
                d = duration(P / src) - at
            except (subprocess.CalledProcessError, ValueError):
                continue
        snd.append(
            [
                src, round(a, 3), round(d, 3), num(x.get("data-volume"), 1.0), f"loud/{g}/{n[g]}",
                mt.code(f"{src}|{at:g}|{d:g}"), at
            ]
        )
        # a scene that is used again plays the sounds of the same file, so how loud they are is set at its first use
        k = first.setdefault(tuple(x["~at"][:2]), snd[-1][4])
        if k != snd[-1][4]:
            snd[-1].append(k)
    T = R["total"]
    big = [s for s in R["scenes"][1:] if s["id"] != "captions"]
    big = [s for s in big if s["b"] - s["a"] < T - .05] or big
    cuts = sorted({round(s["a"], 3): s for s in reversed(big)}.items())
    cuts = cuts or [(0, R["scenes"][0])]
    parts = [
        {
            "name": s["id"],
            "title": "Whole motion" if s["id"] == "main~" else s["id"].replace("-", " ").replace("_", " ").capitalize(),
            "a": 0 if not k else a, "b": cuts[k + 1][0] if k + 1 < len(cuts) else T
        }
        for k, (a, s) in enumerate(cuts)
    ]
    return {
        "key": [key(P)], "v": VERSION, "name": P.name, "size": R["size"], "total": T, "step": STEP, "wps": WPS,
        "missing": R["missing"], "fonts": R["fonts"], "scenes": scenes, "parts": parts, "xsound": snd, "xlines": say,
        "hfcaps": caps
    }


def ready(name):
    P, f = (find(name), CACHE / name / "model.json")
    if not P or not f.exists():
        return False
    m = json.loads(system.text(f))
    return m.get("v") == VERSION and m["key"][0] == key(P)


def prepare(name, say=lambda p, t: None):
    P, C, t0 = (find(name), CACHE / name, time.time())
    say(0, "Reading the project")
    R = read(P)
    (C / "pages").mkdir(parents=True, exist_ok=True)
    for f in (C / "pages").glob("*.html"):
        system.patient(f.unlink)
    for k, h in R["pages"].items():
        (C / f"pages/{k}.html").write_text(h)
    M = model(P, R)
    tmp = C / "model.part.json"
    tmp.write_text(json.dumps(M))
    say(.3, "Making the small pictures")
    strip(P, C, M)
    system.over(tmp, C / "model.json")
    say(1, "Ready")
    return round(time.time() - t0, 1)


def strip(P, C, M):
    """strip.jpg: one small picture every STEP seconds, 20 in a row. Without Chrome they stay plain."""
    n = math.ceil(M["total"] / STEP)
    d = C / "stills"
    d.mkdir(exist_ok=True)
    [f.unlink() for f in d.glob("*.jpg")]
    at = C / "stills/page.html"
    at.write_text(page(P.name, json.dumps(M)))
    try:
        subprocess.run(
            **system.gently([
                "node", HERE / "stills.cjs", C, P, C / "model.part.json",
                json.dumps([[k, min(M["total"] - .05, k * STEP)] for k in range(n)])
            ]),
            check=True, capture_output=True, timeout=240
        )
    except (OSError, subprocess.SubprocessError) as e:
        print(
            "no small pictures:", (getattr(e, "stderr", b"") or b"")[-300:].decode(errors="ignore") or e, flush=True
        )
    none = d / "none.jpg"
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=0x111827:s=192x108", "-vf", "format=yuvj420p",
            "-frames:v", "1", str(none)
        ],
        check=True
    )
    for k in range(n):
        if not (d / f"all-{k:05d}.jpg").exists():
            shutil.copy(none, d / f"all-{k:05d}.jpg")
    subprocess.run(
        **system.gently([
            "ffmpeg", "-y", "-v", "error", "-i", str(d / "all-%05d.jpg"), "-vf",
            f"scale=192:108:force_original_aspect_ratio=decrease:flags=area,pad=192:108:(ow-iw)/2:(oh-ih)/2:0x111827,format=yuvj420p,tile=20x{math.ceil(n / 20) + 1}",
            "-frames:v", "1", "-q:v", "4", str(C / "strip.jpg")
        ]),
        check=True
    )
    for f in [at, *d.glob("*.jpg")]:
        system.patient(f.unlink)


def layer_css(W, Hh, at="/web/fonts"):
    """the layer the added boxes, arrows, blurs and texts are in, over everything else (edits.CSS), kept away from the rules of the project. Its letters are the app's own: a project may bring only one weight of the same font, or another one under that name"""
    face = "".join(
        (
            f"@font-face{{font-family:'HC Inter';src:url('{at}/Inter-{f}.woff2') format('woff2');font-weight:{w};font-display:block}}"
            for f, w in SWAP["inter"][2]
        )
    )
    return face + f"#edl{{position:absolute;left:0;top:0;width:{W}px;height:{Hh}px;overflow:hidden;pointer-events:none;z-index:2147483000;text-align:left;letter-spacing:normal;text-transform:none;font-style:normal}}#edl *{{box-sizing:border-box;margin:0}}" + "".join(
        (
            f"#edl {s.strip()}{{{b}}}"
            for r in re.findall(
                r"([^{}]+)\{([^{}]*)\}",
                re.sub(r"(font-family\s*:\s*)[\"']?Inter\b[\"']?", r"\1'HC Inter'", edits.CSS)
            )
            for s, b in [r]
        )
    )


def player(name):
    return page(name, (CACHE / name / "model.json").read_text())


def page(name, m):
    """the preview's own page. The small pictures of the timeline and tests/match.py take theirs from the same one (stills.cjs)"""
    m = m.replace("</", "<\\/")
    W, Hh = json.loads(m)["size"]
    return f"""<!doctype html><html lang="en"><head><link rel="icon" href="data:,"><meta charset="utf-8"><title>Preview</title><style>*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:{W}px;height:{Hh}px;overflow:hidden;background:#000}}.sc{{position:absolute;left:0;top:0;width:{W}px;height:{Hh}px;display:block;border:0;pointer-events:none;visibility:hidden}}{layer_css(W, Hh)}</style>{fonts("<style>a{font-family:Inter}</style>")[0]}</head><body>
<iframe class="sc" id="sc-main~" src="/hf/{name}/~main~.html" title="Scene" tabindex="-1"></iframe><div id="edl"></div><script src="/web/gsap.min.js"></script><script src="/web/engine.js"></script><script src="/web/zoom.js"></script><script src="/web/sound.js"></script><script src="/web/scenes.js"></script><script>window.__FILES="/hf/{name}/";window.__MODEL={m};</script><script src="/web/player.js"></script></body></html>"""
# ---- the edits


def placed(P, data, M):
    """the edits on the pages of now -> (them, {scene: (words, things)})"""
    E = edits.Edits(P, data, M["total"])
    L = M["xlines"]
    did = {}
    for s in M["scenes"]:
        ts = [None] * (1 + max([t[0] for t in s["texts"]] or [0]))
        for t in s["texts"]:
            ts[t[0]] = t[1]
        did[s["id"]] = E.scene(s["id"], ts, s["els"])
    for g in sorted(
        {i.split("/")[1] for i in E.scenes if i.startswith("loud/") and (not i.startswith("loud/voice--/"))}
    ):
        E.loud(g, [x[5] for x in M["xsound"] if x[4].split("/")[1] == g])
    E.loud("voice--", [l["sig"] for l in L])
    E.say([l["sig"] for l in L], [(l["a"], l["b"]) for l in L])
    E.known({"voice", *did})
    return (E, did)


def bake(P, data, out):
    """a copy of the project with the edits written into its pages. On a Mac the copy takes no room: the big files are shared by the disk."""
    R = read(P)
    M = model(P, R)
    E, did = placed(P, data, M)
    system.clear(out)
    out.mkdir(parents=True)
    for f in P.iterdir():
        if f.name not in (
            "out", "edited", "renders", "work", "node_modules", ".git", "edits.json", "edits-history", "review.json"
        ):
            system.copy(f, out / f.name)
    home = P.resolve()
    # a link in the project: inside it, the copy has its own; anything else is only read
    for l in [x for x in out.rglob("*") if x.is_symlink()]:
        to = (P / l.relative_to(out)).resolve()
        l.unlink()
        l.symlink_to(out.resolve() / to.relative_to(home) if home in to.parents else to)
    # the pages that get written: never the project's own, through any link
    for f in {s["file"] for s in M["scenes"]} | {"index.html"}:
        if out.resolve() not in (out / f).resolve().parents:
            raise No("One of its pages is a link to another folder, and the app does not change files there")
        # counted as read() counts: without what is commented out
        t = (out / f).read_text()
        if quiet(t) != t:
            (out / f).write_text(quiet(t))
    by = {}
    L = M["xlines"]
    moved = {n: float(E.change[l["id"]]["by"]) for n, l in enumerate(L) if l["id"] in E.change}
    at = caps_at(M["hfcaps"], L, moved)
    for s in M["scenes"]:
        mine = {
            c["n"]: (at[i][0] - s["a"], at[i][1] - at[i][0], at[i][0] - c["a"], c["ids"])
            for i, c in enumerate(M["hfcaps"]) if i in at and c["s"] == s["id"]
        }
        if not s.get("ro") and (any(did[s["id"]]) or mine):
            by[s["file"]] = (*did[s["id"]], mine)
    vol = {x[4]: E.change[x[4]]["vol"] for x in M["xsound"] if x[4] in E.change}
    for f, (texts, things, mine) in by.items():
        g = out / f
        g.write_text(baked(g.read_text(), texts, things, mine))
    voices(E, L, moved, out)
    if vol:
        seen = {}

        def one(m):
            a = attrs(m[1])
            if not a.get("src"):
                return m[0]
            k = re.sub(r"[^\w-]", "-", Path(a["src"]).stem)[:40] or "sound"
            seen[k] = seen.get(k, -1) + 1
            v = vol.get(f"loud/{k}/{seen[k]}")
            if v is None:
                return m[0]
            new = f"{num(a.get('data-volume'), 1.0) * v:.4g}"
            t = m[0]
            return re.sub(r"""(\bdata-volume\s*=\s*)(["']).*?\2""", lambda q: f'{q[1]}"{new}"', t, count=1) if "data-volume" in a else re.sub(r"^<audio", f'<audio data-volume="{new}"', t, flags=re.I)
        done = set()
        # a file that is used twice is counted twice, as model() does, but written once
        for f in ["index.html", *[s["file"] for s in M["scenes"][1:]]]:
            g = out / f
            new = AUDIO.sub(one, g.read_text())
            if f not in done:
                g.write_text(new)
            done.add(f)
    added(E, M, P, out)
    return E


def voices(E, L, moved, out):
    """the voice as it was put: a file that was changed is written as one <audio> for every phrase"""
    vol = {n: float(E.change[l["v"]]["vol"]) for n, l in enumerate(L) if l["v"] in E.change}
    of = {}
    for n, l in enumerate(L):
        of.setdefault((l["at"][0], l["at"][1]), []).append((n, l))
    for f in {l["at"][0] for l in L}:
        k = iter(range(10 ** 6))
        g = out / f

        def one(m):
            q = of.get((f, next(k)))
            if not q or not any((n in moved or n in vol for n, _ in q)):
                return m[0]
            a = attrs(m[1])
            tags = []
            for i, (n, l) in enumerate(sorted(q, key=lambda x: x[1]["p"][0])):
                go = l["p"][0] + moved.get(n, 0) - l["at"][2]
                cut = max(0, -go)
                x = {
                    **a, **({"id": f"{a['id']}{f'-{i + 1}' if i else ''}"} if a.get("id") else {}),
                    "data-start": f"{go + cut:.3f}", "data-duration": f"{l['p'][1] - l['p'][0] - cut:.3f}",
                    "data-media-start": f"{l['s'] + cut:.3f}", "data-volume": f"{l['vol'] * vol.get(n, 1):.4g}",
                    "data-track-index": str(300 + n)
                }
                tags.append("<audio " + " ".join((f'{u}="{H.escape(v)}"' for u, v in x.items())) + "></audio>")
            return "\n".join(tags)
        t = g.read_text()
        new = AUDIO.sub(one, t)
        if new != t:
            g.write_text(new)


def added(E, M, P, out):
    """the added boxes, arrows, blurs, covers and texts as one layer on top of index.html, the zooms, and the added sounds"""
    T, (W, Hh) = (M["total"], M["size"])
    draws = [
        edits.draw(x, n)
        for n, x in enumerate(
            sorted(
                (x for x in E.items if x["type"] in ("box", "arrow", "blur", "cover", "text")), key=lambda x: x["a"]
            )
        )
    ]
    zooms = [{k: x[k] for k in ("a", "b", "rect")} for x in E.items if x["type"] == "zoom"]
    snd = []
    # one that starts inside a cut is silent, as in web/engine.js soundsOf
    for n, x in enumerate(
        (x for x in E.items if x["type"] == "sound" and not any(a <= x["a"] < b for a, b in E.cuts))
    ):
        r = f"assets/sfx/{x['snd']}.wav"
        b = min([x["b"]] + [c for c, _ in E.cuts if c > x["a"]])
        snd.append(
            f'<audio id="eds{n}" class="clip" src="{r}" data-start="{x["a"]:.3f}" data-duration="{b - x["a"]:.3f}" data-media-start="0" data-track-index="{600 + n}" data-volume="{float(x.get("vol", .25)):.4g}"></audio>\n'
        )
    if not (draws or zooms or snd):
        return
    g = out / "index.html"
    h = g.read_text()
    b = re.search(r"<body\b[^>]*>", h, re.I)
    m = COMP.search(h, b.end() if b else 0)
    cid = json.dumps(attrs(m[0])["data-composition-id"])
    js = [x for _, l in draws for x in l]
    if draws:
        (out / FONTS).mkdir(parents=True, exist_ok=True)
        [shutil.copy(f, out / FONTS) for f in (HERE / "web/fonts").glob("Inter-*.woff2")]
    if zooms:
        js.append(
            "var Z=HCZoom(function(){return[document]},function(){return document.querySelector(" + json.dumps("[data-composition-id=" + cid + "]") + f")}},{W},{Hh},{json.dumps(sorted({e for s in M['scenes'] for e in (s['a'], s['b'])}))}),C={{t:0}},go=function(){{Z.at(C.t)}};Z.set({json.dumps(zooms)});tl_screen.to(C,{{t:{T:g},duration:{T:g},ease:\"none\",onUpdate:function(){{Promise.resolve().then(go)}}}},0);"
        )
    top = (
        f"<style>{layer_css(W, Hh, FONTS)}</style><div id=\"edl\">{''.join(d for d, _ in draws)}</div>\n" if draws
        else ""
    ) + "".join(snd)
    end = (
        f"<script>{(HERE / 'web/zoom.js').read_text()}</script>\n" if zooms else ""
    ) + "<script>(function(){var A=window.__timelines=window.__timelines||{},tl_screen=A[" + cid + "]||(A[" + cid + "]=gsap.timeline({paused:true}));\n" + "\n".join(js).replace("</", "<\\/") + "\n})();</script>\n" if js else ""
    h = h[:m.end()] + "\n" + top + h[m.end():]
    z = [x.start() for x in re.finditer(r"</body\s*>", h, re.I)]
    z = z[-1] if z else len(h)
    g.write_text(h[:z] + end + h[z:])


def later(js, ids):
    """the steps of moved captions (words that light up) go with them. ids: {id: seconds}. web/scenes.js later() does the same for the preview"""

    def row(r):
        t = re.search(r"""\(\s*\[?["']([^"']+)["']""", r)
        by = t and {ids.get((re.match(r"\s*#([\w-]+)", x) or ["", ""])[1]) for x in t[1].split(",")}
        if not by or None in by or len(by) > 1 or (r.count(";") > 1):
            return r
        return re.sub(
            r"(,\s*)(\d+(?:\.\d+)?)(\s*\)\s*;?\s*)$", lambda m: f"{m[1]}{max(0, float(m[2]) + min(by)):.3f}{m[3]}", r
        )
    return "\n".join(map(row, js.split("\n")))


def baked(h, texts, things, mine={}):
    """one page with the changed words and things. mine: captions that moved {number of the thing: (start, length, seconds moved, ids)}"""
    t = re.search(
        r"(<template\b[^>]*>)(.*)(</template>)", h, re.S | re.I
    ) or re.search(r"(<body\b[^>]*>)(.*)(</body>)", h, re.S | re.I)
    inner = mt.put_texts(t[2], texts)
    if mine:
        q, n = (mt.TAGS.split(inner), 0)
        for i in range(1, len(q), 2):
            if not mt.OPEN.match(q[i]) or re.match(r"<(style|script)\b", q[i], re.I):
                continue
            if n in mine:
                a, d, *_ = mine[n]
                q[i] = re.sub(r"""(\sdata-start\s*=\s*)("[^"]*"|'[^']*')""", rf'\g<1>"{a:.3f}"', re.sub(r"""(\sdata-duration\s*=\s*)("[^"]*"|'[^']*')""", rf'\g<1>"{d:.3f}"', q[i]))
            n += 1
        ids = {i: by for _, _, by, l in mine.values() for i in l}
        inner = SCRIPT.sub(
            lambda m: m[0] if attrs(m[1]).get("src") else m[0].replace(m[2], later(m[2], ids), 1), "".join(q)
        )
    if things:
        js = [m for m in SCRIPT.finditer(inner) if m[2].strip() and (not attrs(m[1]).get("src"))]
        hold = []

        def out_(m):
            hold.append(m[0])
            return f"<script>~{len(hold) - 1}~</script>"
        page, big = mt.put_moves(SCRIPT.sub(out_, inner), "\n\x00\n".join((m[2] for m in js)), things)
        part = big.split("\n\x00\n")
        it = iter(part)
        new = []
        for m in SCRIPT.finditer(inner):
            new.append(m[0].replace(m[2], next(it), 1) if m[2].strip() and (not attrs(m[1]).get("src")) else m[0])
        page = re.sub(r"<script>~(\d+)~</script>", lambda m: new[int(m[1])], page)
        if len(js) == 0 and re.search("data-hc-(size|keep)=", page):
            page += f"<script>{mt.KEEP}</script>"
        inner = page
    return h[:t.start(2)] + inner + h[t.end(2):]


def frame_cuts(cuts, fps):
    """Use the same whole frames for trimming, duration checks and subtitle timing."""
    at = lambda t: round(t * fps) / fps
    return [(at(a), at(b)) for a, b in cuts]


def shorter(f, cuts, total, fps):
    """the rendered file without the parts that were cut out, picture and sound. The picture is made again only here, so without a cut the file is what HyperFrames made"""
    keep, p = ([], 0.0)
    for a, b in cuts:
        if a - p > .5 / fps:
            keep.append((p, a))
        p = max(p, b)
    if total - p > .5 / fps:
        keep.append((p, total + 1))
    has = bool(
        subprocess.run(
            [
                "ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0",
                str(f)
            ],
            capture_output=True, text=True
        ).stdout.strip()
    )
    if not keep:
        raise RuntimeError("Your cuts take out the whole video, so there is nothing left to render")
    g = "".join(
        (
            f"[0:v]trim=start={a:.5f}:end={b:.5f},setpts=PTS-STARTPTS[v{k}];" + (
                f"[0:a]atrim=start={a:.5f}:end={b:.5f},asetpts=PTS-STARTPTS" + (
                    ",afade=t=in:d=0.008" if k else ""
                ) + (
                    f",afade=t=out:st={b - a - .008:.5f}:d=0.008" if k < len(keep) - 1 else ""
                ) + f"[a{k}];"
                if has else ""
            )
            for k, (a, b) in enumerate(keep)
        )
    )
    g += "".join(
        (f"[v{k}]" + (f"[a{k}]" if has else "") for k in range(len(keep)))
    ) + f"concat=n={len(keep)}:v=1:a={int(has)}[v]" + ("[a]" if has else "")
    new = f.with_name(f.stem + "-cut.mp4")
    return (
        new,
        [
            "ffmpeg", "-y", "-v", "error", "-i", f, "-filter_complex", g, "-map", "[v]",
            *(["-map", "[a]", "-c:a", "aac", "-b:a", "256k"] if has else []), "-r", str(fps), "-c:v", "libx264",
            "-preset", "medium", "-crf", "12", "-pix_fmt", "yuv420p", "-movflags", "+faststart", new
        ]
    )


def loudness(f):
    m = re.findall(
        r"I:\s+(-?[\d.]+) LUFS",
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-nostats", "-i", str(f), "-vn", "-af", "ebur128", "-f", "null", "-"],
            capture_output=True, text=True
        ).stderr
    )
    return float(m[-1]) if m else None


def level(P, f):
    """HyperFrames only mixes. A first video in out/ may have been made louder afterwards, and the edited one then gets that same loudness: (new path, ffmpeg command), or None when it is right already or there is no first video"""
    l = [
        x for x in (P / "out").glob("*.mp4") if x != made(P) and (not x.name.startswith((".", "raw")))
    ] if not far(P / "out") and (P / "out").is_dir() else []
    want = loudness(max(l, key=lambda x: x.stat().st_mtime)) if l else None
    now = loudness(f) if want else None
    if not now or not -24 <= want <= -9 or (not .5 < abs(want - now) < 15):
        return None
    r = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-nostats", "-i", str(f), "-vn", "-af",
            f"loudnorm=I={want}:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"
        ],
        capture_output=True, text=True
    ).stderr
    m = json.loads(r[r.rindex("{"):r.rindex("}") + 1])
    new = f.with_name(f.stem + "-level.mp4")
    af = f"loudnorm=I={want}:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000"
    return (
        new,
        [
            "ffmpeg", "-y", "-v", "error", "-i", f, "-map", "0", "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a",
            "256k", "-movflags", "+faststart", new
        ]
    )


def subtitles(P, data, cuts=None):
    """the captions as an .srt, on the clock of the finished file"""
    R = read(P)
    M = model(P, R)
    E, did = placed(P, data, M)
    if cuts is not None:
        E.cuts = cuts
    elif E.cuts:
        E.cuts = frame_cuts(E.cuts, renderer(P)[1])
    at = caps_at(
        M["hfcaps"], M["xlines"],
        {n: float(E.change[l["id"]]["by"]) for n, l in enumerate(M["xlines"]) if l["id"] in E.change}
    )
    out = []
    ts = lambda t: f"{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{int(t) % 60:02d},{round(t % 1 * 1000) % 1000:03d}"
    pages = {s["id"]: dict(((x[0], x[1]) for x in s["texts"])) for s in M["scenes"]}
    for i, c in enumerate(M["hfcaps"]):
        a, b = (E.warp(t) for t in at.get(i, (c["a"], c["b"])))
        w = did[c["s"]][0]
        l = c["text"] if not any((n in w for n in c["t"])) else " ".join(
            (w.get(n, pages[c["s"]].get(n, "")) for n in c["t"])
        ).strip()
        if b - a > .08 and l:
            out.append((a, b, l))
    return "".join((f"{n}\n{ts(a)} --> {ts(b)}\n{l}\n\n" for n, (a, b, l) in enumerate(sorted(out), 1)))


def renderer(P):
    """the HyperFrames version this project was made with, and the pictures a second of its last file"""
    s = (P / "package.json").read_text(errors="ignore") if (P / "package.json").exists() else ""
    v = re.search(r"hyperframes@(\d[\w.-]*)", s) or re.search(r'"hyperframes"\s*:\s*"[^\d"]*(\d[\w.-]*)"', s)
    fps = 30
    f = finished(P)
    if f:
        r = subprocess.run(
            [
                "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of",
                "csv=p=0", str(f)
            ],
            capture_output=True, text=True
        ).stdout.strip().split("/")
        try:
            fps = round(float(r[0]) / float(r[1] if len(r) > 1 else 1)) or 30
        except ValueError:
            pass
    return (v[1] if v else "0.10.31", fps if fps in (24, 25, 30, 50, 60) else 30)
if __name__ == "__main__":
    # which projects can be opened, and why not
    for d in all_()[0]:
        try:
            R = read(d)
            print(f"ok   {d.name}: {R['size'][0]}x{R['size'][1]}, {R['total']:.0f} s, {len(R['scenes']) - 1} scenes")
        except No as e:
            print(f"NO   {d.name}: {e}")
