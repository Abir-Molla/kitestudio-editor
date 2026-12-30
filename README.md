<div align="center">

<img src="web/logo.svg" width="84" alt="">

# KiteStudio

**Edit your HyperFrames videos by hand.**<br>
Click the words and type. Drag a box. Cut, zoom, move the voice. Then render a new file.

[![Download for Mac](https://img.shields.io/badge/Download_for_Mac-1E6BFF?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/Abir-Molla/kitestudio-editor/releases/latest/download/KiteStudio.dmg)
[![Download for Windows (beta)](https://img.shields.io/badge/Download_for_Windows-beta-1E6BFF?style=for-the-badge&labelColor=1E6BFF&color=0B1B33)](https://github.com/Abir-Molla/kitestudio-editor/releases/latest/download/KiteStudio-Setup.exe)

[![Latest version](https://img.shields.io/github/v/release/Abir-Molla/kitestudio-editor?label=version&color=1E6BFF)](https://github.com/Abir-Molla/kitestudio-editor/releases/latest)
[![Tests](https://github.com/Abir-Molla/kitestudio-editor/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Abir-Molla/kitestudio-editor/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0B7345)](LICENSE)

Free, for macOS 14 or newer (Apple silicon and Intel), and Windows 10 and 11 (beta)

[Install on a Mac](docs/INSTALL.md) · [Install on Windows](docs/INSTALL-WINDOWS.md) · [How to use it](docs/GUIDE.md) · [Report a problem](https://github.com/Abir-Molla/kitestudio-editor/issues)

<img src="docs/images/demo.gif" width="900" alt="A title is changed by typing, a label is dragged to a new place, an arrow is added, a phrase of the voice is moved, and the video plays">

</div>

[HyperFrames](https://github.com/heygen-com/hyperframes) makes videos from HTML. KiteStudio opens a finished one on a timeline, so you can change the last details yourself, without touching code. It works beside HyperFrames' own Studio, runs on your computer, needs no account and has no AI in it.

## Install

**On a Mac**

1. **[Download KiteStudio.dmg](https://github.com/Abir-Molla/kitestudio-editor/releases/latest/download/KiteStudio.dmg)**, open it and drag KiteStudio onto Applications.
2. Open it. **The first time, your Mac shows a warning.** That is normal: the app is free and has no paid Apple account, so Apple has not checked it. Click **Done**, then go to **System Settings > Privacy & Security**, scroll down and click **Open Anyway**.
3. Click **Try the example**.

**On Windows (beta)**

1. **[Download KiteStudio-Setup.exe](https://github.com/Abir-Molla/kitestudio-editor/releases/latest/download/KiteStudio-Setup.exe)** and open it.
2. **Windows may show a blue warning.** That is normal too: the app is free and has no paid certificate. Click **More info**, then **Run anyway**, and follow the installer.
3. Click **Try the example**.

Rendering also needs [Node.js](https://nodejs.org/en/download) 22 or newer and FFmpeg, and the small pictures in the timeline need Google Chrome (or Edge on Windows). The app tells you when Node.js or FFmpeg is missing.

**New to this? The install guides for [Mac](docs/INSTALL.md) and [Windows](docs/INSTALL-WINDOWS.md) show every step with pictures**, why the warning comes, and what to do when something does not work.

## What you can do

<table>
<tr>
<td width="50%" valign="top">

**Change what is in the picture**

Click any box, card or logo. Drag it, resize it, give it another colour, copy it or hide it. Its animation stays. Drag a frame over several things to move them all together.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/editor-dark.webp"><img src="docs/images/editor-light.webp" alt="A card is moved and made bigger"></picture>

</td>
<td width="50%" valign="top">

**Change the words**

Click a title or a caption and type. You see it at once, in the right font and at the right moment.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/words-dark.webp"><img src="docs/images/words-light.webp" alt="A title is changed"></picture>

</td>
</tr>
<tr>
<td valign="top">

**Show where to look**

Add a zoom, box, arrow, underline, blur, cover or text, and drag it into place. The rest can get a little darker.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/box-dark.webp"><img src="docs/images/box-light.webp" alt="A box and an arrow on the picture"></picture>

</td>
<td valign="top">

**Shorts too**

Tall videos open in the same editor with the same tools.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/tall-dark.webp"><img src="docs/images/tall-light.webp" alt="A tall video in the editor"></picture>

</td>
</tr>
</table>

Also:

- **Cut** a piece out of the whole video, picture and sound together
- **Voice:** every phrase is a clip. Move it, turn it down or off, and its caption goes along
- **Sounds** from your own project's `assets/sfx` folder (WAV)
- **Notes** at any second
- **Open from Claude Code or ChatGPT:** say “Open this video in KiteStudio”. [How to turn it on](docs/GUIDE.md#open-it-from-claude-or-chatgpt)
- **Undo**, redo and named versions
- **Render** with the HyperFrames version your project was made with
- Light and dark

## Your project stays safe

KiteStudio only reads your project. Your edits go into `edits.json`, notes into `review.json`, versions into `edits-history/`, and the finished video into `out/<project>-edited.mp4`, all in the project's folder. Delete those and the project is as it was before.

KiteStudio sends nothing anywhere and answers only on your own computer. The internet is used to download HyperFrames for a render, and for what a project itself loads from the web.

> **Open only projects you trust.** A HyperFrames project is a web page with scripts, and those scripts run to play the preview. Treat a project from a stranger like a program from a stranger.

## Questions

<details><summary><b>Do I need HyperFrames?</b></summary><br>

You need a project made with it, for example by an AI agent or by hand. KiteStudio does not make new videos, it changes finished ones. The app gets HyperFrames by itself for the first render. To look around without a project, click **Try the example**.
</details>

<details><summary><b>I make my videos with Claude Code or ChatGPT. How do I open them here?</b></summary><br>

Go on making them the same way, with HyperFrames. In KiteStudio click **Claude and ChatGPT**, then **Add the instruction**, once. From then on you can say “Open this video in KiteStudio”. More in the [guide](docs/GUIDE.md#open-it-from-claude-or-chatgpt).
</details>

<details><summary><b>Is the warning when I first open it dangerous?</b></summary><br>

The warning says that Apple or Microsoft does not know who made the app. It does not say that something bad was found. You can read all of the code here, and GitHub builds the download from it. More for [Mac](docs/INSTALL.md#why-does-this-come) and [Windows](docs/INSTALL-WINDOWS.md#why-does-this-warning-come).
</details>

<details><summary><b>Can it open a normal MP4?</b></summary><br>

No. It needs the HyperFrames project (the folder with `index.html`), because it changes the real words and boxes in it, not pixels.
</details>

<details><summary><b>Which projects can it not open?</b></summary><br>

It tells you when a project uses one of these:

- a script loaded as a module (`<script type="module">`)
- HyperFrames variables
- a composition inside a composition inside the main one
- a scene that starts after another one by name (`data-start="other-scene"`)

It also cannot move a video or picture clip of the project in time, or make a new animation. The name of a project folder may have letters, numbers, dots and dashes only.
</details>

<details><summary><b>Windows or Linux?</b></summary><br>

Windows works, as a beta: it is tested on clean Windows computers with every version, but few people use it every day yet. [Tell us](https://github.com/Abir-Molla/kitestudio-editor/issues) what is wrong. On Linux you can run it from the source, see below. The tests pass there, but nobody uses it there every day yet.
</details>

## Run it from the source

For Linux, or to change the app itself. You need Python 3.9 or newer, Node.js 22 or newer, FFmpeg and Google Chrome.

```sh
git clone https://github.com/Abir-Molla/kitestudio-editor.git
cd kitestudio-editor
./start.sh
```

It opens http://localhost:4370 in your browser.

On a Mac, `mac/build.sh` makes a KiteStudio.app that runs the files in this folder. `mac/release.sh` makes the download with everything in it, and `windows/build.ps1` does that on Windows.

<details><summary><b>How it is built</b></summary><br>

A small Python server without any packages, and plain JavaScript in the page.

| File | What it does |
| --- | --- |
| `server.py` | the local server, jobs and saving |
| `project.py` | reads a project, makes its preview pages, writes the edits into a copy for the render |
| `edits.py` | the format of `edits.json` and what is drawn on top |
| `markup.py` | changes words and elements in a page |
| `config.py` | folders, settings, missing programs |
| `system.py` | what Windows does in another way |
| `stills.cjs` | the small pictures in the timeline |
| `web/scenes.js` | plays the project's own pages and changes them live |
| `web/editor.js`, `things.js`, `workspace.js` | the editor |
| `mac/`, `windows/` | the window and the download for each |

There is no second copy of a scene for the preview: the project's own HTML plays, and the render gets the same changes. `tests/match.py` renders a video with every kind of edit and compares it with the preview, picture by picture.

Settings and previews are in `~/.kitestudio`. `KITESTUDIO_HOME` names another place, and `KITESTUDIO_FOLDERS` (a list like `PATH`) sets the folders without the app.
</details>

<details><summary><b>Tests</b></summary><br>

```sh
sh tests/run.sh
sh tests/run.sh render
```

The second one also makes a real render. GitHub runs them on macOS, Linux and Windows for every change. Before a release it also installs the downloads on clean Macs and Windows computers, opens the app, and renders the example.
</details>

## Help and ideas

Found a problem or miss something? [Open an issue](https://github.com/Abir-Molla/kitestudio-editor/issues) and say what you did, what you expected and what happened. Changes are welcome as a pull request.

## License

Made by [Abir Molla](https://github.com/Abir-Molla). [MIT](LICENSE). The fonts, GSAP and the other parts have licenses of their own, see [NOTICE.md](NOTICE.md). KiteStudio is not made by, or connected with, HeyGen (HyperFrames).
