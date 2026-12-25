"""Where things are: the folders with projects, the app's own files, and the programs it needs.
Everything of the app itself is in ~/.kitestudio (KITESTUDIO_HOME names another place): settings.json and the previews it made."""
import json, os, shutil, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get("KITESTUDIO_HOME") or Path.home() / ".kitestudio").expanduser()
CACHE = HOME / "cache"
SETTINGS = HOME / "settings.json"
# an app that is opened with a double click does not get the PATH of the terminal
os.environ["PATH"] = os.pathsep.join(
    dict.fromkeys(
        [*os.environ.get("PATH", "").split(os.pathsep), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"]
    )
)


class No(RuntimeError):
    """why something cannot be done, in words for the person who uses the app"""


def folders():
    """the folders the projects are in. KITESTUDIO_FOLDERS (a list like PATH) goes before the ones chosen in the app"""
    own = os.environ.get("KITESTUDIO_FOLDERS")
    if own is not None:
        return [Path(p).expanduser() for p in own.split(os.pathsep) if p]
    try:
        return [Path(p) for p in json.loads(SETTINGS.read_text())["folders"]]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def keep(l):
    if os.environ.get("KITESTUDIO_FOLDERS") is not None:
        raise No("The folders were chosen with KITESTUDIO_FOLDERS. Change them there.")
    HOME.mkdir(parents=True, exist_ok=True)
    tmp = SETTINGS.with_suffix(".tmp")
    tmp.write_text(json.dumps({"folders": [str(p) for p in l]}, indent=1))
    tmp.replace(SETTINGS)


def add(text):
    p = Path(str(text).strip().strip("'\"")).expanduser()
    if not p.is_absolute():
        raise No("Write the whole path of the folder, for example ~/Videos/my-projects")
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
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        out.append(
            {
                "name": "FFmpeg", "why": "It reads the sound and finishes the video.",
                "how": "Install it with: brew install ffmpeg" if mac else "Install it with the package manager of your system."
            }
        )
    if not (shutil.which("node") and shutil.which("npx")):
        out.append(
            {
                "name": "Node.js", "why": "HyperFrames renders with it.",
                "how": "Get it from nodejs.org, version 22 or newer."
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
