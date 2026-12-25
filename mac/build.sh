#!/bin/bash
# Builds "KiteStudio.app". Usage: build.sh [folder, default /Applications]. Needs only Apple's command line tools (xcode-select --install).
# The app opens the files in this folder, so build it again after you move the folder.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; to="${1:-/Applications}"; name="KiteStudio"; t="$(mktemp -d)"; a="$t/$name.app/Contents"
if pgrep -f "$to/$name.app/Contents/MacOS/" >/dev/null; then echo "Quit $name first"; exit 1; fi
mkdir -p "$a/MacOS" "$a/Resources" "$t/i.iconset"
swiftc -O -swift-version 5 -o "$a/MacOS/$name" "$here/main.swift" "$here/web.swift"
for s in 16 32 128 256 512; do sips -z $s $s "$here/icon.png" --out "$t/i.iconset/icon_${s}x$s.png" >/dev/null; sips -z $((s*2)) $((s*2)) "$here/icon.png" --out "$t/i.iconset/icon_${s}x$s@2x.png" >/dev/null; done
iconutil -c icns "$t/i.iconset" -o "$a/Resources/icon.icns"
cat > "$a/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$name</string><key>CFBundleDisplayName</key><string>$name</string>
<key>CFBundleIdentifier</key><string>app.kitestudio.editor</string><key>CFBundleExecutable</key><string>$name</string>
<key>KiteStudioFolder</key><string>$(cd "$here/.." && pwd)</string>
<key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string><key>CFBundleVersion</key><string>$(date +%Y%m%d%H%M)</string>
<key>LSMinimumSystemVersion</key><string>14.0</string><key>LSApplicationCategoryType</key><string>public.app-category.video</string>
<key>NSHighResolutionCapable</key><true/><key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
codesign --force -s - "$t/$name.app" 2>/dev/null
ditto "$t/$name.app" "$to/$name.app"; echo "$to/$name.app"
