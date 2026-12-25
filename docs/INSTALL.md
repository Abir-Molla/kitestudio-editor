# Install KiteStudio on a Mac

About five minutes. You need macOS 14 (Sonoma) or newer. Apple silicon and Intel both work. On Windows, read [this guide](INSTALL-WINDOWS.md).

1. [Download and copy it](#1-download-and-copy-it)
2. [Open it the first time](#2-open-it-the-first-time) (your Mac shows a warning, this is why and what to click)
3. [Get the three free helpers](#3-get-the-three-free-helpers)
4. [Try the example](#4-try-the-example)

## 1. Download and copy it

1. Click **[Download KiteStudio.dmg](https://github.com/Abir-Molla/kitestudio-editor/releases/latest/download/KiteStudio.dmg)**.
2. Open the file from your Downloads folder. This window appears:

   <img src="images/install-window.webp" width="560" alt="The window of the download: the KiteStudio icon on the left, an arrow, and the Applications folder on the right">

3. Drag the **KiteStudio** icon onto the **Applications** folder.
4. Close the window. You can delete the downloaded file now.

## 2. Open it the first time

Open KiteStudio from your Applications folder. Your Mac stops it and shows this warning:

<img src="images/warning.webp" width="300" alt="The warning of the Mac: “KiteStudio” Not Opened. Apple could not verify “KiteStudio” is free of malware that may harm your Mac or compromise your privacy. Two buttons: Done, and Move to Trash">

### Why does this come?

Apple checks apps before they open. For that check, the maker needs a paid Apple developer account (99 US dollars a year). KiteStudio is free and has no such account yet, so Apple has not checked it and your Mac tells you so. **It does not mean that a virus was found.** It means "Apple does not know who made this".

You decide if you trust it. All of its code is in this repository for anyone to read, and the download is built by GitHub from exactly that code. Only download it from this page.

### How to open it anyway

**macOS 15 (Sequoia) and newer**

1. In the warning, click **Done**. Do not click "Move to Trash".
2. Click the Apple logo at the top left of the screen, then **System Settings**.
3. Click **Privacy & Security** on the left, and scroll down to **Security**.
4. Next to the line about "KiteStudio", click **Open Anyway**.

   <img src="images/open-anyway.webp" width="640" alt="System Settings, Privacy & Security. Under Security it says: “KiteStudio” was blocked to protect your Mac. The button Open Anyway beside it is marked">

5. Click **Open Anyway** once more, and enter the password of your Mac when it asks for it.

The button is there for about an hour after you tried to open the app. If you do not see it, open KiteStudio again, click Done, and look again.

**macOS 14 (Sonoma)**

1. Close the warning (**Cancel** or **OK**, not "Move to Trash").
2. In Applications, hold the **Control** key and click KiteStudio, then choose **Open**.
3. Click **Open**.

You do this only once. After that it opens like every other app. A new version may ask again.

Apple describes these steps too: [Open a Mac app from an unknown developer](https://support.apple.com/guide/mac-help/mh40616/mac) and [Safely open apps on your Mac](https://support.apple.com/en-us/102445).

### It may also ask for a folder

When you choose a folder in Documents, Desktop or Downloads, your Mac asks if KiteStudio may use it. Click **Allow**. The app needs it to open your projects and to save your edits.

## 3. Get the three free helpers

KiteStudio is the editor. Other free programs make the video file. If you already use HyperFrames, you probably have them all.

| Helper | What for | How to get it |
| --- | --- | --- |
| **Node.js** 22 or newer | HyperFrames runs with it | Download it from [nodejs.org](https://nodejs.org/en/download), open the file and follow its steps |
| **FFmpeg** | reads the sound and finishes the video | See below |
| **Google Chrome** | makes the small pictures in the timeline | [google.com/chrome](https://www.google.com/chrome/). Without it the timeline works, but has no pictures |

**FFmpeg** comes through Homebrew, a free installer for the Mac:

1. Open the app **Terminal** (press Command and Space, type `Terminal`, press Return).
2. If you do not have Homebrew: go to [brew.sh](https://brew.sh), copy the line on that page, paste it into Terminal and press Return. At the end it may show you a few "Next steps" lines. Do those too.
3. Paste this line and press Return:

   ```sh
   brew install ffmpeg
   ```

   On a Mac with Apple silicon this takes a minute or two. On a Mac with **Intel** it can take an hour or more, because Homebrew has no ready-made FFmpeg for it any more and builds it on your Mac. Let it run.

KiteStudio tells you on its first screen if Node.js or FFmpeg is missing. After you installed them, click **Check again** there.

## 4. Try the example

Open KiteStudio. This is the first screen. The yellow box is only there when a helper is missing:

<img src="images/first-screen.webp" width="720" alt="The first screen of KiteStudio: a yellow box that says FFmpeg is not on this computer, with a line to copy, and below it the buttons Choose a folder and Try the example">

Click **Try the example**. It copies two small videos to `Movies/KiteStudio examples`. Change what you like, nothing can break.

Then read [how to use it](GUIDE.md).

## If something does not work

| What you see | What to do |
| --- | --- |
| "KiteStudio is damaged and can't be opened" | The download did not arrive whole. Delete it and download it again from this page |
| There is no "Open Anyway" button | Open KiteStudio once more, click Done, then look in Privacy & Security again. On a Mac from work or school, the button may be switched off by its owner |
| "KiteStudio could not start" | Restart the Mac and try again. If it stays, [tell us](https://github.com/Abir-Molla/kitestudio-editor/issues) and add the text from that screen |
| FFmpeg or Node.js "is not on this computer", but you installed it | Click Check again. If it stays, quit KiteStudio with Command and Q, then open it again |
| Your project is not in the list | Choose the folder that has the project folders **in** it. A project folder has an `index.html` in it, and a name with only letters, numbers, dots and dashes |
| The first render takes long | The first time, HyperFrames is downloaded. Later renders are faster |

## Update

Download the new version and drag it onto Applications again. Click **Replace**. Your videos, edits and settings stay.

## Remove it

Did you add the instruction for Claude or ChatGPT? Remove it first, in the window **Claude and ChatGPT**. Then drag KiteStudio from Applications to the Trash. Its settings are in a hidden folder, `.kitestudio` in your home folder, and you can delete that too. Your projects stay as they are.

## Linux, or from the source

See [Run it from the source](../README.md#run-it-from-the-source).
