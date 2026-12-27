**Twelve bugs fixed, all of them found by people who use KiteStudio.**

## Rendering

- **Stop works until the end.** Near the end of a render it could be ignored, and the new file still took the place of the old one
- **A new video is not "final" yet.** After a new render the mark of the old video stayed on
- **A project that was changed is loaded again first.** A render could run to the end and then fail, because it still used the old length
- **Closing the app always asks when a video is rendering.** With a slow or unreadable project in the list it could close without a word and end the render
- **An added sound that starts inside a cut is silent**, as in the preview
- **The volume goes to the right sound** when a scene is used twice. Both uses have one volume, and the app says so
- **A box with a new size or colour no longer breaks a scene** whose script has no semicolon at its end

## Opening projects

- **One project that cannot be read no longer hides all the others**
- **Damaged notes no longer stop a project from opening**, and nothing is written over them
- **Scenes and sounds inside an HTML comment are left out**, as they should be
- **Pictures, sounds and videos from a linked assets folder show in the preview**

## Editing

- **"Cut whole sentences instead" works** when a cut only touches a sentence

Thank you @Rownok-Shihab for twelve clear bug reports and four fixes, and @Rohit-girish-Belagali for the fix for damaged notes.

## Install or update on Windows

1. Download **KiteStudio-Setup.exe** below and open it. If you have KiteStudio already, close it first.
2. **Windows may show a blue warning**, because the app is free and has no paid certificate. Click **More info**, then **Run anyway**.
3. Follow the installer. Your projects and edits stay as they are.

## Install or update on a Mac

1. Download **KiteStudio.dmg** below and open it. If you have KiteStudio already, quit it first.
2. Drag KiteStudio onto **Applications**. Your projects and edits stay as they are.
3. Open it. **Your Mac shows a warning the first time**, because the app is free and has no paid Apple account. Click **Done**, go to **System Settings > Privacy & Security**, scroll down and click **Open Anyway**.

Every step with pictures, and what to do when something does not work: **[Mac](https://github.com/Abir-Molla/kitestudio-editor/blob/main/docs/INSTALL.md)**, **[Windows](https://github.com/Abir-Molla/kitestudio-editor/blob/main/docs/INSTALL-WINDOWS.md)**. Then: **[How to use it](https://github.com/Abir-Molla/kitestudio-editor/blob/main/docs/GUIDE.md)**.

For macOS 14 or newer (Apple silicon and Intel) and 64-bit Windows 10 or 11. Rendering needs Node.js 22 or newer and FFmpeg.

The files that end in `.sha256` are the checksums of the downloads, for those who want to check them.
