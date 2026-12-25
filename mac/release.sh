#!/bin/bash
# Makes the file people download: KiteStudio.dmg with the whole app in it. GitHub runs this (.github/workflows/release.yml).
# Usage: mac/release.sh <folder for the result>. It downloads Python for both kinds of Mac, and the npm parts.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/.." && pwd)"
mkdir -p "$1"; out="$(cd "$1" && pwd)"; w="$(mktemp -d)"; trap 'rm -rf "$w"' EXIT

day=20261215; py=3.13.18
get() { # chip, its other name, checksum
  curl -sfL -o "$w/$1.tgz" "https://github.com/astral-sh/python-build-standalone/releases/download/$day/cpython-$py+$day-$2-apple-darwin-install_only_stripped.tar.gz"
  echo "$3  $w/$1.tgz" | shasum -a 256 -c - >/dev/null
  mkdir "$w/$1"; tar -xzf "$w/$1.tgz" -C "$w/$1"; mv "$w/$1/python" "$w/python-$1"
  # only what a small server needs
  (cd "$w/python-$1" && rm -rf include share lib/pkgconfig lib/tcl* lib/tk* lib/itcl* lib/thread* lib/libtcl* lib/libtk* lib/*.a &&
    cd lib/python3.13 && rm -rf test idlelib tkinter turtledemo ensurepip lib2to3 pydoc_data site-packages config-3.13-darwin lib-dynload/_tkinter* lib-dynload/_test*)
  find "$w/python-$1/bin" -mindepth 1 ! -name 'python3' ! -name 'python3.13' -delete
}
get arm64 aarch64 d48c41b0e03bb060c3a87e18b00e4b1947671fb0286fa6c9066e1637f40c82c8
get x86_64 x86_64 f42a1c210e73a27dcbecb5bafc0ef6733b5d9f2606c73fc714ecef3e3428cfc0

(cd "$root" && npm ci --no-audit --no-fund)
mkdir "$w/app"; ALL_IN=1 PYTHONS="$w" "$here/build.sh" "$w/app"
python3 -m venv "$w/v"; "$w/v/bin/pip" -q install dmgbuild==2.0.0
"$w/v/bin/dmgbuild" -s "$here/dmg.py" -D app="$w/app/KiteStudio.app" -D here="$here" KiteStudio "$out/KiteStudio.dmg"
(cd "$out" && shasum -a 256 KiteStudio.dmg | tee KiteStudio.dmg.sha256 && du -h KiteStudio.dmg)
