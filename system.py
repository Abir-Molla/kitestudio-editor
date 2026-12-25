"""What Windows does in another way than a Mac or Linux: starting and ending programs, finding new ones, copying a project, and writing over a file that is open."""
import os, shutil, signal, subprocess, sys, time
from pathlib import Path
WIN = os.name == "nt"


def find_new():
    """Windows only: an app that is running does not see a program that was installed after it started. The places are in the registry"""
    import winreg
    l = []
    for root, k in (
        (winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
        (winreg.HKEY_CURRENT_USER, "Environment")
    ):
        try:
            with winreg.OpenKey(root, k) as h:
                l += os.path.expandvars(winreg.QueryValueEx(h, "Path")[0]).split(os.pathsep)
        except OSError:
            pass
    os.environ["PATH"] = os.pathsep.join(dict.fromkeys(p for p in [*os.environ.get("PATH", "").split(os.pathsep), *l] if p))


def gently(cmd, n=10):
    """what subprocess needs to run a program that leaves the computer usable"""
    cmd = list(map(str, cmd))
    if not WIN:
        return {"args": ["nice", "-n", str(n), *cmd]}
    if cmd[0] == "npx":
        # npx is a file for the command line there, which reads some letters of a path in its own way. Node runs what is behind it
        f = shutil.which("npx") or "npx.cmd"
        js = Path(f).parent / "node_modules/npm/bin/npx-cli.js"
        cmd[:1] = ["node", str(js)] if js.is_file() else [f]
    return {"args": cmd, "creationflags": subprocess.BELOW_NORMAL_PRIORITY_CLASS}


def start(cmd, **more):
    """a long job in a group of its own, so end() ends all of it. A Mac stays awake for it"""
    x = gently(cmd, 5)
    if WIN:
        x["creationflags"] |= subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        x["start_new_session"] = True
        if shutil.which("caffeinate"):
            x["args"] = ["caffeinate", "-i", *x["args"]]
    # HyperFrames stops a render when a program over it ends, and the window over the server may be closed
    return subprocess.Popen(**x, env={**os.environ, "HYPERFRAMES_RENDER_DETACHED": "1"}, **more)


def awake(on):
    """Windows only: no sleep while a job runs. It counts for the thread that asks"""
    if WIN:
        import ctypes
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if on else 0x80000000)


def end(p):
    if WIN:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        return
    try:
        os.killpg(p.pid, signal.SIGTERM)
    except ProcessLookupError:
        pass


def left(pid, mark):
    """end a program that a server before this one started and did not see the end of. The mark is a part of its command, because the number may belong to another program by now"""
    if WIN:
        cmd = f"(Get-CimInstance Win32_Process -Filter 'ProcessId={int(pid)}').CommandLine"
        there = mark in subprocess.run(["powershell", "-NoProfile", "-Command", cmd], capture_output=True, text=True, creationflags=subprocess.CREATE_NO_WINDOW).stdout
        if there:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(int(pid))], capture_output=True)
    else:
        ps = subprocess.run(["ps", "-axwwo", "pgid=,command="], capture_output=True, text=True).stdout.splitlines()
        there = any(l.split(None, 1)[0] == str(pid) and mark in l for l in ps)
        if there:
            try:
                os.killpg(pid, signal.SIGTERM)
            except (ProcessLookupError, PermissionError):
                pass
    return there


def copy(f, to):
    """a file or folder with all in it. On a Mac it takes no room: the disk shares the big files. On Windows what a link points to is copied, because making links needs a right most people do not have"""
    if not WIN:
        subprocess.run(["cp", "-cRp" if sys.platform == "darwin" else "-Rp", str(f), str(to)], check=True)
    elif f.is_dir():
        shutil.copytree(f, to, ignore_dangling_symlinks=True)
    elif f.exists():
        shutil.copy2(f, to)


def patient(fn, secs=3):
    """Windows says no while another program has the file open, a virus scanner for example. Mostly that is over in a moment"""
    till = time.time() + secs
    while True:
        try:
            return fn()
        except PermissionError:
            if not WIN or time.time() > till:
                raise
            time.sleep(.05)


def text(f):
    return patient(f.read_text)


def over(new, f, secs=3):
    """new takes the place of f, in one step"""
    patient(lambda: new.replace(f), secs)


def clear(d):
    """a folder of the app's own, away with all in it"""
    if d.exists():
        patient(lambda: shutil.rmtree(d))


def pieces(f, a, n, size=1 << 18):
    """n bytes of a file from byte a on. On Windows a file that is open cannot be replaced, and a player may stop in the middle of a video for minutes. So there it is opened for every piece, and it ends when the file is another one"""
    if not WIN:
        with open(f, "rb") as r:
            r.seek(a)
            while n > 0 and (q := r.read(min(size, n))):
                yield q
                n -= len(q)
        return
    was = f.stat().st_mtime_ns
    while n > 0:
        def one():
            with open(f, "rb") as r:
                r.seek(a)
                return r.read(min(size, n)) if f.stat().st_mtime_ns == was else b""
        try:
            q = patient(one)
        except OSError:
            return
        if not q:
            return
        yield q
        a += len(q)
        n -= len(q)
