#!/usr/bin/env bash
# The wall iPad may be an iPad Air 2, stuck on iOS 15.8 (Safari 15). Fail the build if the
# output uses JavaScript it can't run: anything past ES2020, or regex lookbehind (Safari 16.4+),
# which makes Safari 15 refuse the whole bundle and show a blank page.
set -euo pipefail
npx es-check es2020 'dist/assets/*.js' dist/sw.js
if grep -lE '\(\?<[=!]' dist/assets/*.js dist/sw.js; then
  echo "Regex lookbehind found in the build: Safari 15 can't parse it." >&2
  exit 1
fi
echo "Safari 15 compatibility check passed."
