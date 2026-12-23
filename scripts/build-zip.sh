#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

verify_zip() {
  local target_zip="$1"
  if [[ ! -f "$target_zip" ]]; then
    echo "ERROR: zip file not found: $target_zip" >&2
    return 1
  fi

  local entries
  entries="$(unzip -Z1 "$target_zip")"

  printf '%s\n' "$entries" | node -e '
    const fs = require("node:fs");
    const lines = fs.readFileSync(0, "utf8").split(/\r?\n/).filter(Boolean);
    const forbiddenPatterns = [
      /(^|\/)node_modules(\/|$)/,
      /(^|\/)test(\/|$)/,
      /(^|\/)docs(\/|$)/,
      /(^|\/)store-assets(\/|$)/,
      /(^|\/)scripts(\/|$)/,
      /(^|\/)package\.json$/,
      /(^|\/)package-lock\.json$/,
      /(^|\/)\.github(\/|$)/,
      /(^|\/)\.git(\/|$)/,
      /(^|\/)\.DS_Store$/,
      /(^|\/)__MACOSX(\/|$)/,
      /\.zip$/i,
    ];
    const allowedTopLevel = new Set([
      "manifest.json",
      "background.js",
      "content-handoff.js",
      "popup.html",
      "popup.css",
      "popup.js",
      "options.html",
      "options.js",
      "styles.css",
      "icons",
      "_locales",
    ]);
    const required = ["manifest.json", "background.js", "content-handoff.js"];
    const entrySet = new Set(lines);
    const failures = [];

    for (const req of required) {
      if (!entrySet.has(req)) {
        failures.push(`Missing required entry: ${req}`);
      }
    }

    for (const entry of lines) {
      for (const re of forbiddenPatterns) {
        if (re.test(entry)) {
          failures.push(`Forbidden zip entry detected: ${entry}`);
          break;
        }
      }
      const top = entry.split("/")[0];
      if (!allowedTopLevel.has(top)) {
        failures.push(`Unexpected top-level entry outside allowlist: ${entry}`);
      }
    }

    if (failures.length > 0) {
      console.error("Chrome Web Store zip verification FAILED:\n" + failures.join("\n"));
      process.exit(1);
    }
    console.log(`Chrome Web Store zip verification OK (${lines.length} entries, 0 forbidden entries).`);
  '
}

if [[ "${1:-}" == "--verify-zip" ]]; then
  if [[ -z "${2:-}" ]]; then
    echo "Usage: $0 --verify-zip <zip-path>" >&2
    exit 2
  fi
  verify_zip "$2"
  exit 0
fi

node scripts/verify-i18n.mjs
node scripts/check-copy-compliance.mjs

VERSION="$(node -e "const m = JSON.parse(require('fs').readFileSync('manifest.json','utf8')); if (m.manifest_version !== 3) process.exit(1); console.log(m.version);")"
OUT_DIR="${PHOTODEW_ZIP_OUT_DIR:-$ROOT_DIR/dist}"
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
  -x "node_modules/*" "*/node_modules/*" \
     "test/*" "*/test/*" \
     "docs/*" "*/docs/*" \
     "store-assets/*" "*/store-assets/*" \
     "scripts/*" "*/scripts/*" \
     "package.json" "*/package.json" \
     "package-lock.json" "*/package-lock.json" \
     ".github/*" "*/.github/*" \
     ".git/*" "*/.git/*" \
     "*.DS_Store" "*__MACOSX*"

if ! verify_zip "$ZIP_PATH"; then
  rm -f "$ZIP_PATH"
  exit 1
fi

echo "Built Chrome Web Store package: $ZIP_PATH"
unzip -l "$ZIP_PATH"
