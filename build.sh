#!/usr/bin/env bash
# Build a Chrome Web Store upload zip (manifest at zip root).
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(grep -o '"version"[^,]*' manifest.json | grep -o '[0-9][0-9.]*')
OUT="mdfilebrowser-${VERSION}.zip"

rm -f "$OUT"
zip -r "$OUT" \
  manifest.json \
  background.js \
  viewer.html \
  viewer.css \
  viewer.js \
  lib \
  icons \
  -x '*.DS_Store'

echo "Built $OUT"
unzip -l "$OUT"
