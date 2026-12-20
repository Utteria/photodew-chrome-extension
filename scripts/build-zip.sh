#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

node scripts/verify-i18n.mjs

VERSION="$(node -e "const m = JSON.parse(require('fs').readFileSync('manifest.json','utf8')); if (m.manifest_version !== 3) process.exit(1); console.log(m.version);")"
OUT_DIR="$ROOT_DIR/dist"
ZIP_NAME="photodew-chrome-extension-v${VERSION}.zip"
ZIP_PATH="$OUT_DIR/$ZIP_NAME"

mkdir -p "$OUT_DIR"
rm -f "$ZIP_PATH"

zip -r -X "$ZIP_PATH" \
  manifest.json \
  background.js \
  content-handoff.js \
  popup.html \
  popup.css \
  popup.js \
  options.html \
  options.js \
  styles.css \
  icons \
  _locales \
  -x "*.DS_Store" "*__MACOSX*"

echo "Built Chrome Web Store package: $ZIP_PATH"
unzip -l "$ZIP_PATH"
