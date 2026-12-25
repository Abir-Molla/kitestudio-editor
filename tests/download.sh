#!/bin/bash
# Tries the finished KiteStudio.dmg the way a person does, on a clean Mac: copy it to Applications, open it, take an example, render it.
# It writes to /Applications and ~/Movies, so it is meant for GitHub's machines. Usage: tests/download.sh <KiteStudio.dmg> <folder for pictures>
set -euo pipefail
[ -n "${CI:-}" ] || { echo "Only for GitHub's machines (it writes to /Applications)"; exit 1; }
dmg="$1"; mkdir -p "$2"; shots="$(cd "$2" && pwd)"; url=http://localhost:4370; app=/Applications/KiteStudio.app
ok() { echo "ok   $*"; }
fail() { echo "FAIL $*"; screencapture -x "$shots/fail.png" || true; cat ~/Library/Logs/KiteStudio.log ~/.kitestudio/cache/*/render.log 2>/dev/null | tail -60 || true; exit 1; }
shot() { screencapture -x "$shots/$1.png" || true; }
osa() { perl -e 'alarm 20; exec @ARGV' osascript "$@" || true; }   # a question of the system must not hold it up
post() { curl -sf -X POST -H 'Content-Type: application/json' -d '{}' "$url$1"; }
get() { curl -sf "$url$1"; }
field() { /usr/bin/python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }

(cd "$(dirname "$dmg")" && shasum -a 256 -c KiteStudio.dmg.sha256) || fail "the checksum"
v="$(hdiutil attach "$dmg" | sed -n 's|.*\(/Volumes/.*\)|\1|p')"
[ "$(readlink "$v/Applications")" = /Applications ] || fail "Applications is not beside the app"
open "$v"; sleep 5; shot dmg
ditto "$v/KiteStudio.app" "$app"; hdiutil detach "$v" -force >/dev/null; ok "copied to Applications"
codesign --verify --deep --strict "$app" || fail "the signature"
lipo "$app/Contents/MacOS/KiteStudio" -verify_arch arm64 x86_64 || fail "not for both kinds of Mac"

# without Node.js and FFmpeg it opens and says what is missing
open "$app"
for i in $(seq 40); do get /api/projects >/dev/null && break; sleep 1; done
get /api/projects >/dev/null || fail "it does not start"
p="$(ps -o command= -p "$(lsof -tiTCP:4370 -sTCP:LISTEN)")"
case "$p" in "$app"/Contents/Resources/python-*) ok "its own Python runs: $p" ;; *) fail "another Python runs: $p" ;; esac
echo "missing here: $(get /api/projects | field '[n["name"] for n in d["needs"]]')"
sleep 4; shot first
# "Choose a folder" opens the dialog of the Mac
osa -e 'tell application "System Events" to tell process "KiteStudio"' -e 'set frontmost to true' -e 'set {x, y} to position of window 1' -e 'set {w, h} to size of window 1' -e 'end tell' -e 'return {x, y, w, h}'
osa -e 'tell application "System Events" to click at {551, 509}' >/dev/null; sleep 3; shot dialog
osa -e 'tell application "System Events" to tell process "KiteStudio" to get count of sheets of window 1'
osa -e 'tell application "System Events" to key code 53'; sleep 1

if ! command -v ffmpeg >/dev/null; then
  if [ "$(uname -m)" = arm64 ]; then brew install --quiet ffmpeg >/dev/null
  else # Homebrew would build it for an hour here, so a ready one is used
    u=https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1
    for x in ffmpeg:ebdddc936f61e14049a2d4b549a412b8a40deeff6540e58a9f2a2da9e6b18894 ffprobe:fa3add0ce901f7241abe0dfc0155d958fc834aca3f8ce61f87cc712ae669c1e0; do
      curl -sfL -o "/tmp/${x%%:*}" "$u/${x%%:*}-darwin-x64"; echo "${x##*:}  /tmp/${x%%:*}" | shasum -a 256 -c -; sudo install -m 755 "/tmp/${x%%:*}" /usr/local/bin/
    done
  fi
fi
[ "$(get /api/projects | field 'len(d["needs"])')" = 0 ] || fail "still missing after installing: $(get /api/projects)"
post /api/example >/dev/null || fail "the example"
get /api/projects | field '[p["name"] for p in d["projects"]]' | grep -q harbor-launch || fail "the example is not listed"
[ -f ~/Movies/"KiteStudio examples"/harbor-launch/index.html ] || fail "the example has no folder"
wait_job() { for i in $(seq 300); do s="$(get "/api/p/$1/job" | field '(d["job"] or {}).get("st")')"; case "$s" in done|None) return 0 ;; error|stopped) return 1 ;; esac; sleep 1; done; return 1; }
post /api/p/harbor-launch/prepare >/dev/null; wait_job harbor-launch || fail "the preview: $(get /api/p/harbor-launch/job)"
[ "$(get /api/p/harbor-launch | field 'd["ready"]')" = True ] || fail "the preview is not ready"; ok "the example opens"
post /api/p/harbor-launch/render >/dev/null || fail "the render does not start"
sleep 2; wait_job harbor-launch || fail "the render: $(get /api/p/harbor-launch/job)"
f=~/Movies/"KiteStudio examples"/harbor-launch/out/harbor-launch-edited.mp4
s="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")" || fail "no video"
awk "BEGIN{exit !($s>17 && $s<18.5)}" || fail "the video is $s seconds"; ok "rendered, $s seconds"
shot after
# what Claude Code and ChatGPT do: open one project by command, with the app closed and with it open
mkdir -p /tmp/one && cp -R tests/sample /tmp/one/by-command && cp -R tests/sample /tmp/one/by-command-2
opened() { for i in $(seq 40); do [ "$(get "/api/p/$1" | field 'd["ready"]' 2>/dev/null)" = True ] && return 0; sleep 1; done; return 1; }
open -a KiteStudio /tmp/one/by-command; opened by-command || fail "open -a, with the app open"; sleep 2; shot by-command
osa -e 'quit app "KiteStudio"'; for i in $(seq 15); do lsof -tiTCP:4370 -sTCP:LISTEN >/dev/null || break; sleep 1; done
open -a KiteStudio /tmp/one/by-command-2; opened by-command-2 || fail "open -a, with the app closed"; ok "a project opens by command"
mkdir -p ~/.claude ~/.codex; curl -sf -X POST -H 'Content-Type: application/json' -d '{"on":true}' "$url/api/agents" >/dev/null || fail "the instruction"
grep -q "open -a KiteStudio" ~/.claude/skills/open-hyperframes-in-kitestudio/SKILL.md ~/.agents/skills/open-hyperframes-in-kitestudio/SKILL.md || fail "the instruction is not there"; ok "the instruction for Claude Code and Codex"
codesign --verify --deep --strict "$app" || fail "the app changed itself while it ran"; ok "nothing in the app changed"
osa -e 'quit app "KiteStudio"'
for i in $(seq 15); do lsof -tiTCP:4370 -sTCP:LISTEN >/dev/null || break; sleep 1; done
lsof -tiTCP:4370 -sTCP:LISTEN >/dev/null && fail "the server stays after quitting"; ok "quit, and nothing is left running"

# what a person sees who got it with a browser: macOS stops it the first time
echo "Gatekeeper here: $(spctl --status 2>&1 || true)"
xattr -w -r com.apple.quarantine "0083;$(printf %x "$(date +%s)");Safari;" "$app"
spctl --assess --type execute -v "$app" 2>&1 || true
(open "$app" || true) & sleep 8; shot warning
osa -e 'tell application "System Events" to tell process "CoreServicesUIAgent" to click button "Done" of window 1'
open "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Security" || true; sleep 8; shot settings
osa -e 'tell application "System Events" to key code 119'; sleep 2; shot settings2
echo "All fine"
