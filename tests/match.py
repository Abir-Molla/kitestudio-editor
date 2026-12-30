"""Every kind of edit in one video, rendered by the real HyperFrames (about a minute, 2 GB free) and compared with the preview, picture
by picture, and by ear. Everything happens on a throw-away copy of tests/vertical. Usage: python3 tests/match.py [pictures folder]"""
import json, math, os, re, shutil, struct, subprocess, sys, tempfile, time
from pathlib import Path
# 26 dB: the hard colour bars of the sample lose that much in any mp4 (27 to 28 at the worst, it differs by computer and FFmpeg);
# a zoom, text or caption in the wrong place gave 17 to 25
T = Path(tempfile.mkdtemp(prefix="kitestudio-match-"))
(T / "root").mkdir()
os.environ.update(KITESTUDIO_HOME=str(T), KITESTUDIO_FOLDERS=str(T / "root"))
A = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(A))
import project, server
P = T / "root/vertical"
shutil.copytree(A / "tests/vertical", P)
out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
was = {str(f): f.read_bytes() for f in P.rglob("*") if f.is_file()}
bad = 0


def ok(name, c, more=""):
    global bad
    print("ok  " if c else "FAIL", name, more, flush=True)
    bad += not c
# the sample is 8 seconds of 540x960, so it needs far less than a real one
server.MIN_FREE = 2e9
project.prepare(P.name, lambda *a: None)
M = json.loads((T / "cache" / P.name / "model.json").read_text())
L = M["xlines"]
CUT = (3.4, 3.9)
x = lambda i, t, a, b, **k: {"id": i, "type": t, "src": "user", "a": a, "b": b, **k}
cap = next((i for i in server.scene_items(M) if i.get("text") == "Two"))
title = next((i for i in server.scene_items(M) if i.get("text") == "A sample video"))
# the element of that title, as the app numbers it
short = project.split((P / "compositions/short.html").read_text())[1]
head = next(
    (
        n
        for n, t in enumerate((t for t in project.mt.TAGS.split(short)[1::2] if project.mt.OPEN.match(t) and not re.match(r"<(style|script)\b", t)))
        if 'id="title"' in t
    )
)
items = [
    x("e-1", "zoom", .6, 2.6, rect=[60, 300, 250, 140.5]), x("e-2", "zoom", 6.6, 7.6, rect=[80, 300, 270, 480]),
    x("e-3", "box", .4, 1.6, rect=[60, 700, 200, 70], look="box", dim=False),
    x("e-10", "box", 5.9, 6.5, rect=[60, 700, 200, 70], look="box"),
    x("e-11", "box", 5.9, 6.5, rect=[300, 560, 160, 90], look="circle"),
    x("e-12", "box", 5.9, 6.5, rect=[60, 640, 260, 8], look="line"),
    x("e-4", "arrow", 1.8, 2.9, pts=[80, 800, 260, 700]),
    x("e-5", "blur", 2, 4.3, rect=[60, 60, 240, 60], strength=12),
    x("e-6", "cover", 4.2, 5.6, rect=[200, 320, 160, 70], color="#0E8F54"),
    x("e-7", "text", 4.4, 5.8, x=120, y=800, text="Added here", look="label", size=1.4, under=True), x("e-8", "cut", *CUT),
    x("e-9", "sound", 5, 5.2, snd="pop", vol=1),
    {"id": L[1]["id"], "type": "say", "a": L[1]["a"] + .2, "b": L[1]["b"] + .2, "by": .2},
    {"id": L[3]["v"], "type": "loud", "a": L[3]["a"], "b": L[3]["b"], "vol": 0},
    {"id": f"pos/short/{head}", "type": "pos", "a": 0, "b": 6, "dx": 0, "dy": 0, "size": 56, "under": "#6FA8FF"},
    *(
        {**i, "text": "Second" if i["id"] == cap["id"] else "My video" if i["id"] == title["id"] else i["text"]}
        for i in server.scene_items(M)
    )
]
r = server.write_edits(P, {"items": items, "key": M["key"][0], "rev": "none"})
ok("every edit is saved", not r["problems"], json.dumps(r["problems"]) if r["problems"] else "")
st = server.state(P)
ok(
    "and nothing waits", not st["stale"] and len([i for i in st["items"] if i["src"] == "user"]) == 12,
    str(st["stale"])[:300]
)
t0 = time.time()
j = server.Job(P, "render")
j.go()
ok("rendered", j.st == "done", f"{time.time() - t0:.0f} s {j.st} {j.text} {j.err or ''}"[:900])
F = project.made(P)
ok("the project itself is as it was", all((Path(k).read_bytes() == v for k, v in was.items())))
n = CUT[1] - CUT[0]
if F.exists():
    ok("shorter by the cut", abs(project.duration(F) - (M["total"] - n)) < .07, f"{project.duration(F):.3f} s")
    D = T / "m"
    (D / "p").mkdir(parents=True)
    C = T / "cache" / P.name
    (C / "stills").mkdir(exist_ok=True)
    (C / "stills/page.html").write_text(project.page(P.name, json.dumps(M)))
    (D / "items.json").write_text(json.dumps(st["items"]))
    # frames of the project; the file has fewer after the cut
    at = [.5, .8, 1.2, 1.9, 2.5, 2.8, 3.2, 4.0, 4.5, 5.3, 5.7, 6.3, 6.9, 7.4, 7.8]
    fr = [round(t * 30) for t in at]
    subprocess.run(
        [
            "node", str(A / "stills.cjs"), str(C), str(P), str(C / "model.json"),
            json.dumps([[k, k / 30 + .001] for k in fr]), str(D / "p"), str(D / "items.json")
        ],
        check=True
    )
    q = []
    for k in fr:
        o = k / 30 - (n if k / 30 > CUT[0] else 0)
        e = subprocess.run(
            [
                "ffmpeg", "-v", "info", "-y", "-ss", f"{max(0, o - .004):.4f}", "-i", str(F), "-i",
                str(D / f"p/{k}.png"), "-filter_complex",
                "[0:v]trim=end_frame=1,setpts=0,format=rgb24[a];[1:v]setpts=0,format=rgb24,split[b][c];[a]split[d][e];[d][b]psnr[x];[e][c]hstack[y]",
                "-map", "[x]", "-f", "null", "-", "-map", "[y]", "-frames:v", "1", str(D / f"{k:03d}.jpg")
            ],
            capture_output=True, text=True
        ).stderr
        m = re.search(r"average:([\d.]+|inf)", e)
        q.append(float(m[1]) if m else 0)
    ok("the pictures are the same", min(q) >= 26, " ".join((f"{t}={v:.1f}" for t, v in zip(at, q))))
    if out:
        out.mkdir(parents=True, exist_ok=True)
        [shutil.copy(f, out) for f in D.glob("*.jpg")]
        shutil.copy(F, out)
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(F), "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True
    ).stdout
    w = struct.unpack(f"<{len(raw) // 2}h", raw)
    loud = lambda a, b: math.sqrt(
        sum((v * v for v in w[int(a * 8000):int(b * 8000)])) / max(1, int(b * 8000) - int(a * 8000))
    )
    ok(
        "the phrase that was moved starts later",
        loud(1.5, 1.64) < 60 < 800 < loud(1.75, 1.95) and loud(2.62, 2.7) > 800,
        f"{loud(1.5, 1.64):.0f} {loud(1.75, 1.95):.0f} {loud(2.62, 2.7):.0f}"
    )
    ok("the one that is off is silent", loud(4.05, 4.45) < 60, f"{loud(4.05, 4.45):.0f}")
    ok("the added sound is there", loud(4.5, 4.6) > 150, f"{loud(4.5, 4.6):.0f}")
    ok(
        "the rest is as it was", loud(.1, .9) > 800 and loud(3.45, 3.52) > 800,
        f"{loud(.1, .9):.0f} {loud(3.45, 3.52):.0f}"
    )
    print(project.subtitles(P, json.loads((P / "edits.json").read_text())))
shutil.rmtree(T) if not bad else print("the files are still in", T)
sys.exit(bool(bad))
