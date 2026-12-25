# Tries the finished KiteStudio-Setup.exe the way a person does, on a clean Windows: install it, open it, take an example, render it, remove it.
# It installs programs, so it is meant for GitHub's machines. Usage: tests/download.ps1 <KiteStudio-Setup.exe> <folder for pictures>
param([Parameter(Mandatory)][string]$setup, [Parameter(Mandatory)][string]$shots)
$ErrorActionPreference = "Stop"; $ProgressPreference = "SilentlyContinue"
if (!$env:CI) { throw "Only for GitHub's machines (it installs programs)" }
$setup = (Resolve-Path $setup).Path; $shots = (New-Item -ItemType Directory -Force $shots).FullName
$url = "http://127.0.0.1:4370"; $dir = "$env:LOCALAPPDATA\Programs\KiteStudio"; $exe = "$dir\KiteStudio.exe"
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Name U -Namespace W -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr w, out R r);
public struct R { public int L, T, Rr, B; }
'@
function shot($n) {
  try {
    $b = [Windows.Forms.SystemInformation]::VirtualScreen; $p = New-Object Drawing.Bitmap $b.Width, $b.Height
    $g = [Drawing.Graphics]::FromImage($p); $g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $p.Save("$shots\$n.png"); $g.Dispose(); $p.Dispose()
  } catch { Write-Host "no picture $n`: $_" }
}
function ok($t) { Write-Host "ok   $t" }
function fail($t) {
  Write-Host "FAIL $t"; shot fail
  Get-ChildItem "$env:LOCALAPPDATA\KiteStudio\KiteStudio.log", "$HOME\.kitestudio\cache\*\render.log" -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "--- $_"; Get-Content $_ -Tail 60 }
  Get-WinEvent -FilterHashtable @{ LogName = "Application"; Level = 2 } -MaxEvents 4 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "--- $($_.ProviderName)"; Write-Host $_.Message }
  exit 1
}
function click($x, $y) { [W.U]::SetCursorPos($x, $y) | Out-Null; [W.U]::mouse_event(2, 0, 0, 0, 0); [W.U]::mouse_event(4, 0, 0, 0, 0) }
function get($p) { Invoke-RestMethod "$url$p" -TimeoutSec 20 }
function post($p, $b = "{}") { Invoke-RestMethod "$url$p" -Method Post -ContentType "application/json" -Body $b -TimeoutSec 60 }
function until($secs, $what) { for ($i = 0; $i -lt $secs * 2; $i++) { try { if (& $what) { return $true } } catch { }; Start-Sleep -Milliseconds 500 }; return $false }
function server { (Get-NetTCPConnection -LocalPort 4370 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess }
function window { Get-Process KiteStudio -ErrorAction SilentlyContinue | Where-Object MainWindowHandle | Select-Object -First 1 }
function install { $p = Start-Process $setup "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /LOG=$shots\setup.log" -PassThru -Wait; if ($p.ExitCode) { fail "the installer ended with $($p.ExitCode)" } }
function quit { if (!(window)) { fail 'no window to close' }; (window).CloseMainWindow() | Out-Null; if (!(until 20 { !(server) -and !(Get-Process KiteStudio -ErrorAction SilentlyContinue) })) { fail "something is left running after closing" } }

if ((Get-Content "$setup.sha256").Split(" ")[0] -ne (Get-FileHash $setup).Hash) { fail "the checksum" }
"Windows: $((Get-CimInstance Win32_OperatingSystem).Caption) $([Environment]::OSVersion.Version), $env:PROCESSOR_ARCHITECTURE"
# the window that asks new people of Windows 11 things, and the one of GitHub, are in front of everything
Stop-Process -Name WWAHost, UserOOBEBroker -Force -ErrorAction SilentlyContinue; (New-Object -ComObject Shell.Application).MinimizeAll(); Start-Sleep 1
# the picture of the installer, then a real installation
Start-Process $setup; Start-Sleep 6; shot setup; Get-Process KiteStudio-Setup* | Stop-Process -Force; Start-Sleep 1
install; if (!(Test-Path $exe)) { fail "it is not installed" }; ok "installed for this person, without an administrator's question"
if (!(Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\KiteStudio.lnk")) { fail "not in the Start menu" }
$was = Get-ChildItem $dir -Recurse -File | Where-Object Name -NotLike "unins*" | Get-FileHash | ForEach-Object { "$($_.Path) $($_.Hash)" }

Start-Process $exe
if (!(until 40 { get /api/projects })) { fail "it does not start" }
$p = Get-Process -Id (server); if ($p.Path -ne "$dir\python\python.exe") { fail "another Python runs: $($p.Path)" }; ok "its own Python runs"
if (!(until 20 { window })) { fail "there is no window" }
$need = (get /api/projects).needs; "missing here: $($need.name -join ', ')"
Start-Sleep 5; shot first
# "Choose a folder" opens the dialog of Windows
$w = window; [W.U]::SetForegroundWindow($w.MainWindowHandle) | Out-Null; $r = New-Object W.U+R; [W.U]::GetWindowRect($w.MainWindowHandle, [ref]$r) | Out-Null
"window: $($r.L) $($r.T) $($r.Rr) $($r.B)"
if ($env:PICK) { $x, $y = $env:PICK.Split(" "); click $x $y; Start-Sleep 4; shot dialog; [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep 1 }

$f = $need | Where-Object name -EQ FFmpeg
if ($f) {
  "$($f.copy)"
  if (Get-Command winget -ErrorAction SilentlyContinue) { cmd /c "$($f.copy) --accept-source-agreements --accept-package-agreements --disable-interactivity" | Select-Object -Last 4 }
  # the app that is running has to see it now, without a restart
  if (until 5 { !((get /api/projects).needs | Where-Object name -EQ FFmpeg) }) { ok "FFmpeg is found right after its line was used" }
  else { "winget did not do it here"; choco install ffmpeg -y --no-progress | Select-Object -Last 3 }
  $env:PATH = "$env:PATH;$([Environment]::GetEnvironmentVariable('PATH', 'User'));$([Environment]::GetEnvironmentVariable('PATH', 'Machine'))"
}
if ((get /api/projects).needs) { fail "still missing after installing: $((get /api/projects).needs.name)" }
post /api/example | Out-Null
$ex = "$HOME\Videos\KiteStudio examples\harbor-launch"
if (!(Test-Path "$ex\index.html")) { fail "the example has no folder" }
function job($n, $secs) { until $secs { $j = (get "/api/p/$n/job").job; if ($j.st -in "error", "stopped") { fail "$($j.kind): $($j.error)" }; !$j -or $j.st -eq "done" } }
post /api/p/harbor-launch/prepare | Out-Null
if (!(job harbor-launch 180) -or !(get /api/p/harbor-launch).ready) { fail "the preview" }; ok "the example opens"
$d = get /api/p/harbor-launch
# twice: the second one has to take the place of a video that is being played
foreach ($n in 1, 2) {
  post /api/p/harbor-launch/render | Out-Null; Start-Sleep 1
  $t = Get-Date; if (!(job harbor-launch 420)) { fail "the render takes too long" }
  $v = "$ex\out\harbor-launch-edited.mp4"; $s = [double](ffprobe -v error -show_entries format=duration -of csv=p=0 $v)
  if ($s -lt 17 -or $s -gt 18.5) { fail "the video is $s seconds" }
  ok "render $n`: $s seconds of video, made in $([int]((Get-Date) - $t).TotalSeconds) s"
  Start-Process $exe """$ex"""; Start-Sleep 5
}
ffmpeg -v error -y -ss 9 -i $v -frames:v 1 "$shots\rendered.png"
shot editor
function parts { @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match "hyperframes" -and $_.ProcessId -ne $PID }).Count }
$first = (Get-Item $v).LastWriteTime
post /api/p/harbor-launch/render | Out-Null; if (!(until 60 { parts })) { fail "the render does not start" }; Start-Sleep 4
post /api/p/harbor-launch/stop | Out-Null
if (!(until 20 { (get /api/p/harbor-launch/job).job.st -eq "stopped" -and !(parts) })) { fail "after Stop something goes on: $(parts)" }
if ((Get-Item $v).LastWriteTime -ne $first) { fail "a stopped render changed the video" }; ok "Stop ends all of a render"
quit

# closed in the middle of a render: it asks, and the render goes on without a window
$env:KITESTUDIO_ANSWER = "$env:TEMP\answer.txt"; Set-Content $env:KITESTUDIO_ANSWER "stay"; Start-Process $exe """$ex"""
if (!(until 40 { (window) -and (get /api/p/harbor-launch).ready })) { fail "it does not open again" }; Start-Sleep 4
post /api/p/harbor-launch/render | Out-Null; if (!(until 60 { parts })) { fail "the render does not start" }
(window).CloseMainWindow() | Out-Null; Start-Sleep 3; if (!(window)) { fail "it closed, and the answer was to stay" }
Set-Content $env:KITESTUDIO_ANSWER "quit"; (window).CloseMainWindow() | Out-Null; if (!(until 10 { !(window) })) { fail "it does not close" }
if (!(job harbor-launch 420) -or (Get-Item $v).LastWriteTime -le $first) { fail "the render ended with the window" }; ok "a render goes on after closing ($((Get-Content "$env:KITESTUDIO_ANSWER.asked") -join ' '))"
Remove-Item Env:KITESTUDIO_ANSWER
$theme = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"; Set-ItemProperty $theme AppsUseLightTheme 0
Start-Process $exe """$ex"""; if (!(until 40 { window })) { fail "it does not open again" }; Start-Sleep 7; shot dark
quit; ok "and the server it left is gone after closing again"; Set-ItemProperty $theme AppsUseLightTheme 1
Start-Process $exe; if (!(until 40 { (window) -and (get /api/projects) })) { fail "it does not open again" }; Start-Sleep 3

# what Claude Code and ChatGPT do: open one project by command, with the app open and with it closed
New-Item -ItemType Directory -Force C:\one | Out-Null
Copy-Item -Recurse tests\sample "C:\one\by-command"; Copy-Item -Recurse tests\sample "C:\one\by-command-2"; Copy-Item -Recurse tests\sample "C:\one\by-bash"
$cmd = (Select-String -Path skills\*\SKILL.md -Pattern '^\s*(& "\$env:LOCALAPPDATA.*)"C:').Matches[0].Groups[1].Value
$sh = (Select-String -Path skills\*\SKILL.md -Pattern '^\s*("\$LOCALAPPDATA.*)"C:').Matches[0].Groups[1].Value
"$cmd`n$sh"
Invoke-Expression "$cmd 'C:\one\by-command'"
if (!(until 60 { (get /api/p/by-command).ready })) { fail "by command, with the app open" }; Start-Sleep 2; shot by-command
quit; ok "closed, and nothing is left running"
Invoke-Expression "$cmd 'C:\one\by-command-2\'"
if (!(until 60 { (get /api/p/by-command-2).ready })) { fail "by command, with the app closed" }; quit
# Claude Code uses Git Bash, and waits until a command gives its output back
$t = Get-Date; $o = & "C:\Program Files\Git\bin\bash.exe" -c "$sh 'C:/one/by-bash' 2>&1; echo came back"
$t = ((Get-Date) - $t).TotalSeconds; if ("$o" -notmatch "came back" -or $t -gt 10) { fail "the command does not come back: $o $t" }
if (!(until 60 { (get /api/p/by-bash).ready })) { fail "by command from Git Bash" }; ok "a project opens by command, and the command comes back in $([int]$t) s"
New-Item -ItemType Directory -Force "$HOME\.claude", "$HOME\.codex" | Out-Null; post /api/agents '{"on":true}' | Out-Null
foreach ($a in ".claude", ".agents") { if (!(Test-Path "$HOME\$a\skills\open-hyperframes-in-kitestudio\SKILL.md")) { fail "the instruction for $a" } }; ok "the instruction for Claude Code and Codex"

$now = Get-ChildItem $dir -Recurse -File | Where-Object Name -NotLike "unins*" | Get-FileHash | ForEach-Object { "$($_.Path) $($_.Hash)" }
if (Compare-Object $was $now) { fail "the app changed itself while it ran: $(Compare-Object $was $now | Out-String)" }; ok "nothing in the app changed"
quit
# a new version over the old one, then away with it
install; Start-Process $exe; if (!(until 40 { (get /api/projects).projects.Count -ge 4 })) { fail "after an update the projects are gone" }; ok "an update keeps the projects"; quit
Start-Process "$dir\unins000.exe" "/VERYSILENT /SUPPRESSMSGBOXES" -Wait
if (!(until 20 { !(Test-Path $exe) })) { fail "it cannot be removed" }
if (!(Test-Path "$ex\edits.json") -and !(Test-Path "$ex\index.html")) { fail "a project went away with the app" }; ok "removed, and the projects are still there"

# what a person sees who got it with a browser: Windows stops it the first time
$dl = "$HOME\Downloads"; New-Item -ItemType Directory -Force $dl | Out-Null; Copy-Item $setup $dl
Set-Content "$dl\KiteStudio-Setup.exe" -Stream Zone.Identifier "[ZoneTransfer]`nZoneId=3`nHostUrl=https://github.com/"
"SmartScreen here: $((Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer' -ErrorAction SilentlyContinue).SmartScreenEnabled)"
explorer.exe "$dl\KiteStudio-Setup.exe"; Start-Sleep 12; shot warning; click 298 223; Start-Sleep 2; shot warning-more
"All fine"; exit 0
