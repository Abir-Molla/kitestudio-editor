#!/bin/sh
# All tests. They work on throw-away copies and need FFmpeg, Node and Google Chrome.
# "sh tests/run.sh render" also makes one real render and compares it with the preview (about a minute).
cd "$(dirname "$0")/.." || exit 1
bad=0
python3 tests/test_project.py || bad=1
for t in ui_start ui ui_vertical; do echo "$t"; node "tests/$t.cjs" || bad=1; done
[ "$1" = render ] && { python3 tests/match.py || bad=1; }
exit $bad
