#!/bin/sh
# All tests. They work on throw-away copies and need FFmpeg, Node and Google Chrome.
# "sh tests/run.sh <folder>" keeps pictures of the screens there. "sh tests/run.sh render" also makes one real render and compares it with the preview, and one that goes on without the app (about two minutes).
cd "$(dirname "$0")/.." || exit 1
bad=0
pics="$1"; [ "$1" = render ] && pics=""
${PYTHON:=python3} tests/test_project.py || bad=1
for t in ui_start ui ui_vertical ui_many ui_keys; do echo "$t"; node "tests/$t.cjs" $pics || bad=1; done
[ "$1" = render ] && { $PYTHON tests/match.py || bad=1; $PYTHON tests/goes_on.py || bad=1; }
exit $bad
