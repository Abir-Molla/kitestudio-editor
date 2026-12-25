; The installer people download. It installs for this person only, so it needs no administrator. windows/build.ps1 runs it
[Setup]
AppId={{7C1E0E0B-6B0F-4B55-9E0C-3B6B1D5C4A70}
AppName=KiteStudio
AppVersion={#Version}
AppVerName=KiteStudio {#Version}
AppPublisher=KiteStudio contributors
AppPublisherURL=https://github.com/Abir-Molla/kitestudio-editor
AppSupportURL=https://github.com/Abir-Molla/kitestudio-editor/issues
VersionInfoVersion={#Version}
DefaultDirName={autopf}\KiteStudio
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
OutputBaseFilename=KiteStudio-Setup
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\KiteStudio.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
AppMutex=KiteStudio-4370
CloseApplications=force
RestartApplications=no

[Tasks]
Name: desktop; Description: "Put KiteStudio on the desktop"

[InstallDelete]
; what an older version had and this one does not
Type: filesandordirs; Name: "{app}\app"
Type: filesandordirs; Name: "{app}\python"

[Files]
Source: "{#From}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\KiteStudio"; Filename: "{app}\KiteStudio.exe"; AppUserModelID: "KiteStudio.Editor"
Name: "{autodesktop}\KiteStudio"; Filename: "{app}\KiteStudio.exe"; Tasks: desktop; AppUserModelID: "KiteStudio.Editor"

[Run]
Filename: "{app}\KiteStudio.exe"; Description: "Open KiteStudio"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; its log and window size. The settings in .kitestudio and every project stay
Type: filesandordirs; Name: "{localappdata}\KiteStudio"
