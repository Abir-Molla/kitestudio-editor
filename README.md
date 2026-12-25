# KiteStudio

A timeline editor for [HyperFrames](https://github.com/heygen-com/hyperframes) projects. Open a finished motion, change it by hand, render it to a new file. It is another way to edit beside HyperFrames' own Studio. It runs on your computer, needs no account, and has no AI in it.

![The editor with a sample project: lines on the left, the picture, notes on the right and the timeline below](docs/editor.png)

## What you can do

- **Words:** click them on the picture and type.
- **Boxes:** drag, resize, recolour, copy or hide any element of a scene. Its animation stays, and lines that end at it come along.
- **Add:** zoom, box, arrow, blur, cover, text, and sounds from the project's own `assets/sfx` folder (WAV).
- **Cut** a piece out of the whole video.
- **Voice:** move a phrase, turn it down or off. Its caption goes along.
- **Notes** at any second, undo and redo, named versions.
- **Render** with the HyperFrames version the project was made with.

Your project is only read. Edits are in `edits.json`, notes in `review.json`, versions in `edits-history/`, and the render goes to `out/<project>-edited.mp4`, all in the project's folder. Delete those files and nothing is left of it.

## Start

You need macOS or Linux, Python 3.9 or newer, [Node.js](https://nodejs.org) 22 or newer, FFmpeg (`brew install ffmpeg`) and Google Chrome (for the small pictures in the timeline).

```sh
git clone https://github.com/Abir-Molla/kitestudio-editor.git
cd kitestudio-editor
./start.sh
```

It opens http://localhost:4370. Choose the folder your projects are in, and every HyperFrames project in it is listed. A new project in that folder shows up by itself. The first render downloads HyperFrames through `npx`.

On a Mac it can also have a window of its own. Run `./start.sh` once, then:

```sh
mac/build.sh
```

This makes `KiteStudio.app` in Applications. It is not signed by Apple, so build it on the Mac you use it on.

## Open only projects you trust

A HyperFrames project is a web page with scripts, and those scripts run inside the app's page to play the preview. Treat a project from somebody else like a program from somebody else. The app answers only on your own computer, and other websites cannot use it.

## What it cannot open or do yet

It says so when a project uses one of these:

- a script loaded as a module (`<script type="module">`)
- HyperFrames variables
- a composition inside a composition inside the main one
- a scene that starts after another one by name (`data-start="other-scene"`)

Also not possible: moving a video or picture clip of the project in time, making a new animation, and opening a plain MP4. A project folder needs a name with letters, numbers, dots and dashes only.

Linux is not tested yet. Windows does not work.

## How it works

| File | What it does |
| --- | --- |
| `server.py` | the local server, jobs and saving |
| `project.py` | reads a project, makes its preview pages, writes the edits into a copy for the render |
| `edits.py` | the format of `edits.json` and what is drawn on top |
| `markup.py` | changes words and elements in a page |
| `config.py` | folders, settings, missing programs |
| `stills.cjs` | the small pictures in the timeline |
| `web/scenes.js` | plays the project's own pages and changes them live |
| `web/editor.js`, `things.js`, `workspace.js` | the editor |
| `mac/` | the Mac window |

There is no second copy of a scene for the preview: the project's own HTML plays, and the render gets the same changes. `tests/match.py` renders a video with every kind of edit and compares it with the preview, picture by picture.

Settings and previews are in `~/.kitestudio`. `KITESTUDIO_HOME` names another place, and `KITESTUDIO_FOLDERS` (a list like `PATH`) sets the folders without the app.

## Tests

```sh
sh tests/run.sh
sh tests/run.sh render
```

The second one also makes a real render.

## License

MIT, see [LICENSE](LICENSE). The fonts and GSAP have licenses of their own, see [NOTICE.md](NOTICE.md).
