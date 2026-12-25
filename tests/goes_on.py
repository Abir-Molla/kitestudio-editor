"""The app may be closed while a video renders: "It goes on in the background". Here a program starts the server like the app does, and ends
in the middle of a render (about a minute, 2 GB free). HyperFrames stops by itself when a program over it ends, unless it is told not to.
And when the server itself is gone, the next one ends what is left of the render.
Usage: python3 tests/goes_on.py"""
import json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
A = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(A))
import system
T = Path(tempfile.mkdtemp(prefix="kitestudio-goes-on-"))
shutil.copytree(A / "tests/sample", T / "root/sample")
PORT = os.environ.get("PORT", "4506")
env = {**os.environ, "KITESTUDIO_HOME": str(T), "KITESTUDIO_FOLDERS": str(T / "root")}


def ask(path, post=False):
    r = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", b"{}" if post else None, {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=20))


def until(n, f):
    for _ in range(n * 2):
        try:
            if (v := f()):
                return v
        except OSError:
            pass
        time.sleep(.5)


job = lambda *st: (j := ask("/api/p/sample/job")["job"]) and j["st"] in st and j
# server.py with less room asked for, because the sample is six seconds
serve = f"import sys; sys.argv = ['server.py', '{PORT}']; sys.path.insert(0, {str(A)!r}); import server; server.MIN_FREE = 2e9; server.main()"
over = "import subprocess, sys, time; print(subprocess.Popen(sys.argv[1:], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).pid, flush=True); time.sleep(999)"
log = T / "cache/sample/render.log"


def app():
    """a program like the app, and the number of the server it started"""
    p = subprocess.Popen([sys.executable, "-c", over, sys.executable, "-X", "utf8", "-c", serve], env=env, stdout=subprocess.PIPE, text=True)
    pid = int(p.stdout.readline())
    assert until(30, lambda: ask("/api/projects")), "the server does not start"
    return p, pid


def end(pid):
    """the server only, without what it started"""
    if system.WIN:
        subprocess.run(["taskkill", "/F", "/PID", str(pid)], capture_output=True)
    else:
        os.kill(pid, 9)


def going():
    """the programs that work on this render"""
    if system.WIN:
        q = "Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID } | ForEach-Object CommandLine"
        l = subprocess.run(["powershell", "-NoProfile", "-Command", q], capture_output=True, text=True).stdout
    else:
        l = subprocess.run(["ps", "-axwwo", "command="], capture_output=True, text=True).stdout
    return [x for x in l.splitlines() if ".sample-new" in x and T.name in x]


def render():
    log.unlink(missing_ok=True)
    ask("/api/p/sample/render", True)
    assert until(90, lambda: log.exists() and "%" in log.read_text(errors="ignore")), "the render does not start"
    assert job("run"), "the render was over too soon to try this"


p, pid = app()
try:
    ask("/api/p/sample/prepare", True)
    assert until(90, lambda: job("done")), "the preview is not made"
    render()
    p.kill()
    p.wait()
    j = until(240, lambda: job("done", "error", "stopped"))
    assert j and j["st"] == "done", f"the render ended with the app: {j}"
    assert not (T / "cache/sample/running.json").exists(), "the note about a running render stays"
    print("ok   a render goes on after the app is closed", flush=True)
    render()
    assert going(), "the render cannot be seen"
    end(pid)
    p, pid = app()
    assert until(20, lambda: not going()), f"the old render goes on beside the new server: {going()}"
    print("ok   a render without its server is ended by the next one", flush=True)
finally:
    p.kill()
    end(pid)
