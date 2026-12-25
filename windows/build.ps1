# Makes the file people download: KiteStudio-Setup.exe with the whole app in it. GitHub runs this (.github/workflows/release.yml).
# Usage: windows/build.ps1 <folder for the result>. It needs the .NET SDK, Inno Setup 6 and Node.js, and downloads Python and the npm parts.
param([Parameter(Mandatory)][string]$out)
$ErrorActionPreference = "Stop"; $ProgressPreference = "SilentlyContinue"
$root = Split-Path $PSScriptRoot
function ran($what) { if ($LASTEXITCODE) { throw "$what did not work ($LASTEXITCODE)" } }
$out = (New-Item -ItemType Directory -Force $out).FullName
$w = Join-Path ([IO.Path]::GetTempPath()) "kitestudio-$([guid]::NewGuid())"
$to = "$w/KiteStudio"; New-Item -ItemType Directory $to | Out-Null
$version = (Get-Content "$root/package.json" -Raw | ConvertFrom-Json).version

$day = "20261215"; $py = "3.13.18"
Invoke-WebRequest "https://github.com/astral-sh/python-build-standalone/releases/download/$day/cpython-$py+$day-x86_64-pc-windows-msvc-install_only_stripped.tar.gz" -OutFile "$w/py.tgz"
if ((Get-FileHash "$w/py.tgz").Hash -ne "8eeb270d51cc9cd544cb6c314719f170b251859b61016ec7915494d016ef5932") { throw "The Python is another one" }
tar -xzf "$w/py.tgz" -C $to; ran "unpacking Python"
# only what a small server needs
"include", "libs", "tcl", "Scripts", "pythonw.exe", "Lib/test", "Lib/idlelib", "Lib/tkinter", "Lib/turtledemo", "Lib/ensurepip", "Lib/pydoc_data", "Lib/site-packages", "DLLs/tcl86t.dll", "DLLs/tk86t.dll" |
  ForEach-Object { if (Test-Path "$to/python/$_") { Remove-Item -Recurse -Force "$to/python/$_" } }
Remove-Item "$to/python/DLLs/_test*", "$to/python/DLLs/_tkinter*", "$to/python/DLLs/_ctypes_test*"

Push-Location $root; npm ci --no-audit --no-fund; ran "npm ci"; Pop-Location
New-Item -ItemType Directory "$to/app" | Out-Null
"*.py", "stills.cjs", "package.json", "LICENSE", "NOTICE.md", "web", "examples", "skills", "node_modules" | ForEach-Object { Copy-Item -Recurse "$root/$_" "$to/app/" }
Get-ChildItem $to -Recurse -Directory -Filter __pycache__ | Remove-Item -Recurse -Force

dotnet build "$PSScriptRoot/KiteStudio.csproj" -c Release -p:Version=$version -p:BaseIntermediateOutputPath="$w/obj/" -o "$w/exe" --nologo; ran "dotnet build"
Copy-Item "$w/exe/KiteStudio.exe", "$w/exe/KiteStudio.exe.config", "$w/exe/Microsoft.Web.WebView2.Core.dll", "$w/exe/Microsoft.Web.WebView2.WinForms.dll" $to
Copy-Item "$(dotnet nuget locals global-packages --list | ForEach-Object { $_ -replace "^global-packages: " })/microsoft.web.webview2/*/LICENSE.txt" "$to/WebView2-LICENSE.txt"
Copy-Item (Get-ChildItem "$w/exe" -Recurse -Filter WebView2Loader.dll | Where-Object { $_.FullName -notmatch "x86|arm64" } | Select-Object -First 1).FullName $to

$iscc = @("$env:ProgramFiles", "${env:ProgramFiles(x86)}", "$env:LOCALAPPDATA\Programs") | ForEach-Object { "$_\Inno Setup 6\ISCC.exe" } | Where-Object { Test-Path $_ } | Select-Object -First 1
& $iscc /Qp "/DVersion=$version" "/DFrom=$to" "/O$out" "$PSScriptRoot/setup.iss"; ran "Inno Setup"
$f = Get-Item "$out/KiteStudio-Setup.exe"
"$((Get-FileHash $f).Hash.ToLower())  $($f.Name)" | Set-Content "$out/KiteStudio-Setup.exe.sha256"
"$($f.Name): $([math]::Round($f.Length / 1MB)) MB"
Remove-Item -Recurse -Force $w
