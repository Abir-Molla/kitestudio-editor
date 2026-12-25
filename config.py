"""Where things are: the folders with projects, the app's own files, and the programs it needs.
Everything of the app itself is in ~/.kitestudio (KITESTUDIO_HOME names another place): settings.json and the previews it made."""
import json, os, platform, shutil, subprocess, sys
from pathlib import Path
import system
HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get("KITESTUDIO_HOME") or Path.home() / ".kitestudio").expanduser()
CACHE = HOME / "cache"
SETTINGS = HOME / "settings.json"
# an app that is opened with a double click does not get the PATH of the terminal
if not system.WIN:
    os.environ["PATH"] = os.pathsep.join(
        dict.fromkeys([*os.environ.get("PATH", "").split(os.pathsep), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"])
    )

TOOLS = ("node", "npx", "ffmpeg", "ffprobe")


def shell_path():
    """people who use nvm, Volta, MacPorts and the like have their programs in places only their shell knows. Asked only when something is missing"""
    if system.WIN:
        return system.find_new()
    sh = os.environ.get("SHELL") or "/bin/zsh"
    try:
        out = subprocess.run(
            [sh, "-l", "-i", "-c", "/usr/bin/env"], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL, timeout=8, start_new_session=True
        ).stdout.decode(errors="ignore")
    except (OSError, subprocess.SubprocessError):
        return
    found = [l[5:] for l in out.splitlines() if l.startswith("PATH=")]
    if found:
        os.environ["PATH"] = os.pathsep.join(
            dict.fromkeys([*os.environ["PATH"].split(os.pathsep), *found[-1].split(os.pathsep)])
        )


class No(RuntimeError):
    """why something cannot be done, in words for the person who uses the app"""


def folders():
    """the folders the projects are in. KITESTUDIO_FOLDERS (a list like PATH) goes before the ones chosen in the app"""
    own = os.environ.get("KITESTUDIO_FOLDERS")
    if own is not None:
        return [Path(p).expanduser() for p in own.split(os.pathsep) if p]
    try:
        return [Path(p) for p in json.loads(system.text(SETTINGS))["folders"]]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def keep(l):
    if os.environ.get("KITESTUDIO_FOLDERS") is not None:
        raise No("The folders were chosen with KITESTUDIO_FOLDERS. Change them there.")
    HOME.mkdir(parents=True, exist_ok=True)
    tmp = SETTINGS.with_suffix(".tmp")
    tmp.write_text(json.dumps({"folders": [str(p) for p in l]}, indent=1))
    system.over(tmp, SETTINGS)


def add(text):
    p = Path(str(text).strip().strip("'\"")).expanduser()
    if not p.is_absolute():
        raise No("Write the whole path of the folder, for example " + (r"C:\Videos\my-projects" if system.WIN else "~/Videos/my-projects"))
    if not p.is_dir():
        raise No("There is no folder at that place")
    if p in (Path.home(), Path(p.anchor)):
        raise No("That folder is too big. Choose the folder your projects are in.")
    try:
        next(p.iterdir(), None)
    except OSError:
        raise No("The app may not read that folder. Allow it in the settings of your system, or choose another one.")
    if p not in folders():
        keep([*folders(), p])


def remove(text):
    keep([p for p in folders() if str(p) != str(text)])


def needs():
    """the programs that are missing, with what they are for"""
    mac = sys.platform == "darwin"
    out = []
    # also when the person just installed one and asks again
    if system.WIN and not all(map(shutil.which, TOOLS)):
        system.find_new()
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        out.append(
            {
                "name": "FFmpeg", "why": "It reads the sound and finishes the video.",
                "how": ("Open Terminal, paste this line and press Return:" if platform.machine() == "arm64" else "Open Terminal, paste this line and press Return. On a Mac with Intel it can take an hour, because it is built on your Mac:") if mac else "Right-click the Start button and choose Terminal or PowerShell. Paste this line, press Enter, and answer Y if it asks:" if system.WIN else "Install it with the package manager of your system.",
                **({"copy": "brew install ffmpeg", "link": "https://brew.sh", "label": "Terminal says brew is not found? Get Homebrew first"} if mac else {"copy": "winget install --id Gyan.FFmpeg -e", "link": "https://ffmpeg.org/download.html#build-windows", "label": "It says winget is not found? Get FFmpeg by hand"} if system.WIN else {})
            }
        )
    if not (shutil.which("node") and shutil.which("npx")):
        out.append(
            {
                "name": "Node.js", "why": "HyperFrames renders with it.",
                "how": "Download version 22 or newer, open the file and follow its steps.",
                "link": "https://nodejs.org/en/download", "label": "Get Node.js"
            }
        )
    elif not (HERE / "node_modules/gsap/dist/gsap.min.js").is_file():
        out.append(
            {
                "name": "A part of the app", "why": "The preview plays with GSAP.",
                "how": "Run npm install in the folder of the app, then open it again."
            }
        )
    return out


# Codex shows its model only the names of the instructions, not what they are for. So the name says it
SKILL = HERE / "skills/open-hyperframes-in-kitestudio/SKILL.md"


def agents():
    """Claude Code and Codex (also the one in the ChatGPT app) read instructions from a folder in the home folder. With this
    app's own one they open a project here when they are asked to. on: it is there, old: another version of it"""
    out = []
    for name, home, to in (("Claude Code", ".claude", ".claude"), ("ChatGPT and Codex", ".codex", ".agents")):
        f = Path.home() / to / "skills" / SKILL.parent.name / SKILL.name
        out.append(
            {
                "name": name, "here": (Path.home() / home).is_dir(), "on": f.is_file(),
                "old": f.is_file() and f.read_bytes() != SKILL.read_bytes(), "file": f
            }
        )
    return out


def teach(on):
    """put the instruction there, or take it away again. Only this one file is ever touched"""
    try:
        for a in agents():
            f = a["file"]
            if on and a["here"]:
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_bytes(SKILL.read_bytes())
            elif not on and a["on"]:
                f.unlink()
                if not any(f.parent.iterdir()):
                    f.parent.rmdir()
    except OSError as e:
        raise No(f"The instruction could not be changed: {e.strerror}")


def example():
    """a copy of the example projects in a place of their own, so they can be changed and rendered. Gives back that folder"""
    if os.environ.get("KITESTUDIO_FOLDERS") is not None:
        raise No("The folders were chosen with KITESTUDIO_FOLDERS. Add the examples folder there.")
    to = Path.home() / ("Movies" if sys.platform == "darwin" else "Videos") / "KiteStudio examples"
    try:
        for d in sorted((HERE / "examples").iterdir()):
            if (d / "index.html").is_file() and not (to / d.name).exists():
                shutil.copytree(d, to / d.name)
    except OSError as e:
        raise No(f"The example could not be copied to {to}: {e.strerror}")
    if to not in folders():
        keep([*folders(), to])
    return to
