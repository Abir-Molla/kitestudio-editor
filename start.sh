#!/bin/sh
# Starts the app and opens it in the browser. The first time it gets the two parts it needs from npm.
cd "$(dirname "$0")" || exit 1
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
port="${1:-4370}"
command -v python3 >/dev/null || { echo "Python 3.9 or newer is missing. Get it from python.org."; exit 1; }
command -v npm >/dev/null || { echo "Node.js is missing. Get version 22 or newer from nodejs.org."; exit 1; }
[ -f node_modules/gsap/dist/gsap.min.js ] || npm install --no-audit --no-fund || exit 1
(sleep 1; if command -v open >/dev/null; then open "http://localhost:$port"; elif command -v xdg-open >/dev/null; then xdg-open "http://localhost:$port"; fi) >/dev/null 2>&1 &
exec python3 server.py "$port"
