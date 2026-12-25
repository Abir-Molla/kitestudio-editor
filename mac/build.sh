#!/bin/bash
# Builds KiteStudio.app. Needs only Apple's command line tools (xcode-select --install).
#   mac/build.sh [folder]           for yourself: the app opens the files in this folder, so build it again after you move the folder.
#                                   Goes to /Applications when no folder is named.
#   ALL_IN=1 mac/build.sh <folder>  for others: everything is inside the app, for both kinds of Mac (mac/release.sh does this)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/.." && pwd)"
to="${1:-/Applications}"; name="KiteStudio"; all="${ALL_IN:-}"
version="$(sed -n 's/^ *"version": "\(.*\)",*$/\1/p' "$root/package.json")"
t="$(mktemp -d)"; trap 'rm -rf "$t"' EXIT
a="$t/$name.app/Contents"
if pgrep -f "$to/$name.app/Contents/MacOS/" >/dev/null; then echo "Quit $name first"; exit 1; fi
mkdir -p "$a/MacOS" "$a/Resources" "$t/i.iconset" "$to"

chips="$(uname -m)"; [ -n "$all" ] && chips="arm64 x86_64"
for c in $chips; do swiftc -O -swift-version 5 -target "$c-apple-macos14.0" -o "$t/$c" "$here/main.swift" "$here/web.swift"; done
lipo -create $(for c in $chips; do echo "$t/$c"; done) -output "$a/MacOS/$name"

for s in 16 32 128 256 512; do
  sips -z $s $s "$here/icon.png" --out "$t/i.iconset/icon_${s}x$s.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$here/icon.png" --out "$t/i.iconset/icon_${s}x$s@2x.png" >/dev/null
done
iconutil -c icns "$t/i.iconset" -o "$a/Resources/icon.icns"

folder=""
if [ -n "$all" ]; then
  mkdir -p "$a/Resources/app"
  (cd "$root" && cp -R ./*.py stills.cjs package.json LICENSE NOTICE.md web examples skills node_modules "$a/Resources/app/")
  for c in $chips; do cp -R "$PYTHONS/python-$c" "$a/Resources/"; done
  find "$a/Resources" -name __pycache__ -prune -exec rm -rf {} +
else
  folder="<key>KiteStudioFolder</key><string>$root</string>"
fi

cat > "$a/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$name</string><key>CFBundleDisplayName</key><string>$name</string>
<key>CFBundleIdentifier</key><string>app.kitestudio.editor</string><key>CFBundleExecutable</key><string>$name</string>
$folder
<key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$version</string><key>CFBundleVersion</key><string>$(date +%Y%m%d%H%M)</string>
<key>CFBundleDocumentTypes</key><array><dict><key>CFBundleTypeName</key><string>HyperFrames project</string><key>CFBundleTypeRole</key><string>Editor</string><key>LSHandlerRank</key><string>None</string><key>LSItemContentTypes</key><array><string>public.folder</string></array></dict></array>
<key>LSMinimumSystemVersion</key><string>14.0</string><key>LSApplicationCategoryType</key><string>public.app-category.video</string>
<key>NSDocumentsFolderUsageDescription</key><string>To open and save the video projects you keep there.</string>
<key>NSDesktopFolderUsageDescription</key><string>To open and save the video projects you keep there.</string>
<key>NSDownloadsFolderUsageDescription</key><string>To open and save the video projects you keep there.</string>
<key>NSRemovableVolumesUsageDescription</key><string>To open and save the video projects you keep there.</string>
<key>NSHighResolutionCapable</key><true/><key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P

# every program inside gets a signature of its own first, then the app around them
if [ -n "$all" ]; then
  find "$a/Resources" -type f \( -name '*.dylib' -o -name '*.so' -o -perm +111 \) -print0 | while IFS= read -r -d '' f; do
    if file -b "$f" | grep -q Mach-O; then codesign --force -s - "$f" 2>/dev/null; fi
  done
fi
codesign --force -s - "$t/$name.app" 2>/dev/null
codesign --verify --deep --strict "$t/$name.app"
rm -rf "$to/$name.app"
ditto "$t/$name.app" "$to/$name.app"
echo "$to/$name.app"
