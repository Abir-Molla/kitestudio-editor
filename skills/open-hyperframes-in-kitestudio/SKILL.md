---
name: open-hyperframes-in-kitestudio
description: Open a HyperFrames video project in KiteStudio, the Mac and Windows app where a person edits it by hand. Use when they say KiteStudio or Kite Studio in any language, or ask to open, preview, watch, review or edit a HyperFrames video themselves, also right after you made or changed one. Use it instead of HyperFrames Studio and "hyperframes preview", unless they ask for those by name.
---

# KiteStudio

You make and change videos with HyperFrames as always. KiteStudio is where the person opens the finished project to change words, boxes, colours, timing and sound by hand, and to render it. It takes the place of HyperFrames Studio for that, not of HyperFrames.

## Open a project

1. Find the project folder: the one whose `index.html` has `data-composition-id` in it. If several fit, take the one you are working on, or ask which.
2. Open it, with the full path in quotes:

   On a Mac:

   ```bash
   open -a KiteStudio "/full/path/to/project"
   ```

   On Windows, in PowerShell:

   ```powershell
   & "$env:LOCALAPPDATA\Programs\KiteStudio\KiteStudio.exe" "C:\full\path\to\project"
   ```

   On Windows, in Git Bash:

   ```bash
   "$LOCALAPPDATA/Programs/KiteStudio/KiteStudio.exe" "C:/full/path/to/project"
   ```

3. Tell the person that it is open in KiteStudio. The first time, the preview takes up to half a minute.

Do not also start `hyperframes preview` or open a browser.

- The command needs the person's desktop. If a sandbox stops it, ask to run it outside the sandbox.
- "Unable to find application named 'KiteStudio'", or no KiteStudio.exe at that place: it is not installed. Give them https://github.com/Abir-Molla/kitestudio-editor/releases/latest and offer HyperFrames Studio for now. Do not install it unasked.
- The folder name may have only letters, numbers, dots, dashes and underscores. With a space or another letter in it, ask before you rename the folder.
- A folder with several projects in it can be opened too. Then the list is shown.
- KiteStudio is an app for Mac and Windows. On another system, and inside WSL, use HyperFrames Studio.

## What the person changed

- `edits.json` in the project holds their changes by hand, and `edits-history/` their versions. Never edit, overwrite or delete them. You can go on changing the project itself: their changes follow, and KiteStudio asks them about any that no longer fit.
- `hyperframes render` does not know `edits.json`. When that file is there, the video with their changes is made in KiteStudio, with its Render tab. The result is `out/<project>-edited.mp4`.
- `review.json` holds the notes they left, each with its second. Read it when they say they left notes.
