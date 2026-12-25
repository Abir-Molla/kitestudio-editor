# Install KiteStudio on Windows

About five minutes. You need Windows 11, or Windows 10 (64-bit, version 1809 or newer). On a Mac, read [this guide](INSTALL.md).

> **Beta.** KiteStudio for Windows is new. GitHub installs it on clean Windows computers and makes a real video with every version, but few people use it every day yet. [Tell us](https://github.com/Abir-Molla/kitestudio-editor/issues) what does not work.

1. [Download and install it](#1-download-and-install-it) (Windows shows a warning, this is why and what to click)
2. [Get the three free helpers](#2-get-the-three-free-helpers)
3. [Try the example](#3-try-the-example)

## 1. Download and install it

1. Click **[Download KiteStudio-Setup.exe](https://github.com/Abir-Molla/kitestudio-editor/releases/latest/download/KiteStudio-Setup.exe)**.

   Your browser may say that the file "isn't commonly downloaded". In Edge, point at it in the list of downloads, click **...**, then **Keep**. Click **Show more** and **Keep anyway** if it asks once more.
2. Open the file from your Downloads folder.
3. Windows may show a blue window: **"Windows protected your PC"**. Click **More info**, then **Run anyway**.

   <img src="images/windows-warning.webp" width="640" alt="The blue window of Windows. On the left the link More info, on the right the same window after the click, with the button Run anyway">
4. Follow the installer: **Next**, then **Install**. It does not ask for an administrator, because it installs KiteStudio only for you.

   <img src="images/windows-setup.webp" width="480" alt="The installer of KiteStudio">

### Why does this warning come?

Windows knows an app by the certificate of its maker, which costs money every year, or by how many people already opened it. KiteStudio is free, has no certificate and is new. **The warning does not mean that a virus was found.** It means "Windows does not know this app yet".

You decide if you trust it. All of its code is in this repository for anyone to read, and the download is built by GitHub from exactly that code. Only download it from this page.

There is no **Run anyway**? Then the owner of the computer switched it off (often at work or school), or **Smart App Control** of Windows 11 is on. It has no exception for a single app. We do not advise you to turn it off for KiteStudio.

## 2. Get the three free helpers

KiteStudio is the editor. Other free programs make the video file. If you already use HyperFrames, you probably have them all.

| Helper | What for | How to get it |
| --- | --- | --- |
| **Node.js** 22 or newer | HyperFrames runs with it | Download it from [nodejs.org](https://nodejs.org/en/download), open the file and follow its steps |
| **FFmpeg** | reads the sound and finishes the video | See below |
| **Google Chrome** or **Microsoft Edge** | makes the small pictures in the timeline | Edge is already in Windows |

**FFmpeg** comes with one line:

1. Right-click the **Start** button and click **Terminal** (on Windows 10: **Windows PowerShell**).
2. Paste this line and press Enter:

   ```powershell
   winget install --id Gyan.FFmpeg -e
   ```

3. If it asks a question, type `Y` and press Enter.

It says that winget is not found? Install **App Installer** from the Microsoft Store, then try again.

KiteStudio tells you on its first screen if Node.js or FFmpeg is missing. After you installed them, click **Check again** there.

## 3. Try the example

Open KiteStudio from the Start menu. This is the first screen. The yellow box is only there when a helper is missing:

<img src="images/windows-first-screen.webp" width="720" alt="The first screen of KiteStudio on Windows: a yellow box that says FFmpeg is not on this computer, with a line to copy, and below it the buttons Choose a folder and Try the example">

Click **Try the example**. It copies two small videos to `Videos\KiteStudio examples`. Change what you like, nothing can break.

Then read [how to use it](GUIDE.md).

## If something does not work

| What you see | What to do |
| --- | --- |
| "One part of Windows is missing" | KiteStudio shows its pages with WebView2 from Microsoft. Click **Yes**, install the "Evergreen Bootstrapper" from that page, and open KiteStudio again |
| "KiteStudio could not start" | Restart the computer and try again. If it stays, [tell us](https://github.com/Abir-Molla/kitestudio-editor/issues) and add the text from that screen |
| FFmpeg or Node.js "is not on this computer", but you installed it | Click **Check again**. If it stays, close KiteStudio and open it again |
| Your project is not in the list | Choose the folder that has the project folders **in** it. A project folder has an `index.html` in it, and a name with only letters, numbers, dots and dashes |
| "... is open in another program" after a render | Close the video in the other program and render again |
| The first render takes long | The first time, HyperFrames is downloaded. Later renders are faster |

## Update

Download the new version and open it. Your videos, edits and settings stay.

## Remove it

Did you add the instruction for Claude or ChatGPT? Remove it first, in the window **Claude and ChatGPT**. Then open **Settings > Apps > Installed apps**, find KiteStudio and click **Uninstall**. Its settings are in the folder `.kitestudio` in your user folder, and you can delete that too. Your projects stay as they are.
