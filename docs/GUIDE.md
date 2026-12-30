# How to use KiteStudio

KiteStudio changes a video that already exists as a [HyperFrames](https://github.com/heygen-com/hyperframes) project. You click, drag and type, and you see the change at once. Your first video is never overwritten.

Not installed yet? Start with the install guide for [Mac](INSTALL.md) or [Windows](INSTALL-WINDOWS.md). On Windows, use Ctrl where this page says Command or ⌘.

- [Open a project](#open-a-project)
- [Open it from Claude or ChatGPT](#open-it-from-claude-or-chatgpt)
- [The screen](#the-screen)
- [Change words](#change-words)
- [Move or recolour something in the picture](#move-or-recolour-something-in-the-picture)
- [Add a zoom, box, arrow, blur or text](#add-a-zoom-box-arrow-blur-or-text)
- [Cut a piece out](#cut-a-piece-out)
- [Move the voice](#move-the-voice)
- [Sounds](#sounds)
- [Notes](#notes)
- [Undo and versions](#undo-and-versions)
- [Make the video](#make-the-video)
- [Keyboard](#keyboard)
- [Where your files are](#where-your-files-are)

## Open a project

The first time, KiteStudio asks where your projects are.

- **Try the example** gives you two small videos to play with.
- **Choose a folder** opens your own. Choose the folder that has your project folders in it, for example `Movies/HyperFrames` (Windows: `Videos\HyperFrames`).

Every project in that folder is listed. A new project shows up by itself. With **Folders** at the top right you can add more folders.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/projects-dark.webp"><img src="images/projects-light.webp" alt="The list of projects"></picture>

Click a project to open it. The first time this can take half a minute, because the small pictures and the sound for the timeline are made.

> Open only projects you trust. A HyperFrames project is a web page with scripts in it, so treat one from a stranger like a program from a stranger.

You can also drop a project folder on the KiteStudio icon in the Dock (Windows: on the desktop).

## Open it from Claude or ChatGPT

Do you make your videos with Claude Code or ChatGPT? Then you can say **“Open this video in KiteStudio”** there, and it opens in the editor.

They need a short instruction for that. You add it once:

1. In the list of projects, click **Claude and ChatGPT**.
2. Click **Add the instruction**.
3. Start a new chat and try it.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/agents-dark.webp"><img src="images/agents-light.webp" alt="The window where the instruction is added"></picture>

| You say | What happens |
| --- | --- |
| “Open this video in KiteStudio” | The project you are working on opens here |
| “Show me the video, I want to change it myself” | The same, in place of HyperFrames Studio |
| “I left notes, please fix them” | It reads your notes and changes the project. KiteStudio then asks you to load the new version, and your own edits stay |

- The instruction is one text file for each of them: `~/.claude/skills/open-hyperframes-in-kitestudio/SKILL.md` and `~/.agents/skills/open-hyperframes-in-kitestudio/SKILL.md`. **Remove** in the same window takes it away again. There is still no AI in KiteStudio, and it sends nothing to them.
- In ChatGPT this works with Codex, which can use your computer. A normal chat cannot open an app. Codex may ask you first if it may run the command.
- If you add Claude Code or Codex later, open this window again.

Under the hood it is one line, which you can use yourself too:

```sh
open -a KiteStudio "/path/to/your/project"
```

## The screen

<picture><source media="(prefers-color-scheme: dark)" srcset="images/editor-dark.webp"><img src="images/editor-light.webp" alt="The editor: lines on the left, the picture in the middle, details on the right, the timeline below"></picture>

| Where | What |
| --- | --- |
| Left | **Lines**: everything that is said. Click a line to go there |
| Middle | The video. Click anything in it to change it |
| Over the video | Buttons to add things |
| Right | Details of what you clicked, and notes |
| Below | The timeline. Each kind of thing has a row of its own |

To watch slower or faster, choose a speed under the picture (`0.25x` to `2x`), or press `<` and `>`. The voice keeps its normal pitch. This is only for watching: the rendered video stays at its own speed.

The speaker beside it turns the sound off and on (or press `Shift M`), and the slider makes it quieter. This too is only for watching: the rendered video keeps its own volume.

The **Render** page has the same speed box for the finished video, and **Full screen** beside it (or press `F`; `Esc` goes back). `Space` plays and stops, the left and right arrows jump 5 seconds.

The three tabs at the top are **Review** (only watch and leave notes), **Edit** and **Render**. The upright line in the timeline (the playhead) shows where you are. Drag it, or click a line on the left.

## Change words

1. Click the words in the picture.
2. Type the new words in the field on the right.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/words-dark.webp"><img src="images/words-light.webp" alt="The words of a title are changed in the field on the right"></picture>

This changes the picture, not the voice. Captions can be changed the same way.

**Bigger or smaller words:** click the words and drag **Font size** on the right. They keep their place and their movement, and the app tells you when they run out of their card. **Back to the original size** takes it back. A text you added yourself has the same slider.

**Underline:** click the words and press **Underline** (or `U`). Press it again to take the line away.

## Move or recolour something in the picture

1. Click a box, a card or a logo in the picture. It gets a blue frame.
2. Drag it to a new place, or drag a corner to change its size.
3. For a small step, press an arrow key. With Shift the step is bigger.
4. On the right you can change its colours, copy it, or hide it.

It keeps its movement: a card that flies in still flies in, only to the new place.

### Several things at once

1. Press on an empty place in the picture and drag a frame over the things you want. Everything inside it is selected.
2. Drag any one of them. All of them move together, the same way.
3. Hold Shift and click a thing to add it, or to take it out again.

If there is no empty place to start from, hold Shift and drag. Delete hides all of them, and ⌘ Z (Ctrl Z on Windows) brings them back.
A click on an empty place selects nothing.

## Add a zoom, box, arrow, blur or text

1. Go to the second where it should start.
2. Click a button over the picture: **Zoom, Box, Arrow, Underline, Blur, Cover** or **Text**.
3. Drag it to its place in the picture, or move it with the arrow keys.
4. In the timeline, drag its ends to make it longer or shorter.

| Button | Good for |
| --- | --- |
| Zoom | Going closer to one part of the picture |
| Box, Arrow | Showing where to look. Several boxes at the same moment all stay clear, only the rest gets darker |
| Underline | A line under words in a recording. With words of the video selected, it underlines those |
| Blur, Cover | Hiding a name, an e-mail address or a number |
| Text | A word or a short line on top |

<picture><source media="(prefers-color-scheme: dark)" srcset="images/box-dark.webp"><img src="images/box-light.webp" alt="A box and an arrow show where to look, the rest is a little darker"></picture>

## Cut a piece out

1. Put the playhead where the piece starts.
2. Click **Cut** at the timeline.
3. Drag the end of the cut to where the piece stops.

Picture, voice and sounds are cut together. The new length is shown under the video. To take a cut back, click it and press Delete.

## Move the voice

The Voice row has one clip for each phrase. Drag a clip to say it earlier or later. Its caption goes with it. Click a clip to make it louder, softer or silent.

## Sounds

Click **Sound** to add a sound from the project. KiteStudio has no sounds of its own: it offers the WAV files in the folder `assets/sfx` of your project. Click a sound in the Sounds row to turn it down or off.

## Notes

Write a note on the right, and it stays at that second. It gets a small flag in the timeline: click the flag, and the same note turns blue in the list on the right. Good for "change this later" or for a second person. You can copy a note, for example to send it to somebody, or remove it.

## Undo and versions

- Everything is saved as you work. There is no Save button.
- **Command Z** undoes, also many steps.
- The clock button at the top right keeps versions. Give this moment a name, and you can go back to it any time.

## Make the video

1. Click **Render** at the top right. You see a list of everything that changes.
2. Click **Render the full video** and wait. You can go on working in other apps.
3. Watch the finished video on the same page.

<picture><source media="(prefers-color-scheme: dark)" srcset="images/render-dark.webp"><img src="images/render-light.webp" alt="The render page: what changes, and the finished video"></picture>

The new file is in your project: `out/<project>-edited.mp4`. The first video stays as it is.

Tall videos (Shorts, Reels) work exactly the same:

<picture><source media="(prefers-color-scheme: dark)" srcset="images/tall-dark.webp"><img src="images/tall-light.webp" alt="A tall video in the editor"></picture>

## Keyboard

Press **?** in the editor to see all of them.

| Key | What it does |
| --- | --- |
| Space | Play or pause |
| < > | Watch slower or faster |
| ← → | One frame back or forward, with Shift one second |
| ↑ ↓ | Previous or next edit |
| ← → ↑ ↓ with something selected on the picture | Move it, with Shift in bigger steps |
| , . | One frame back or forward, also with something selected |
| Shift M | Sound off or on |
| Z B A U R V T | Zoom, box, arrow, underline, blur, cover, text |
| C | Cut |
| E | Sound |
| M | Note |
| ⌘ B | Split |
| ⌘ C, ⌘ V, ⌘ D | Copy, paste, duplicate |
| ⌘ Z, ⇧ ⌘ Z | Undo, redo |
| Delete | Delete, or hide a box of the video |
| F | Full screen |

## Where your files are

All in the folder of your project. KiteStudio never changes the project's own files.

| File | What is in it |
| --- | --- |
| `edits.json` | your edits |
| `review.json` | your notes |
| `edits-history/` | your versions |
| `out/<project>-edited.mp4` | the finished video |

Delete these and the project is as it was before.

Something missing or wrong? [Tell us](https://github.com/Abir-Molla/kitestudio-editor/issues).
