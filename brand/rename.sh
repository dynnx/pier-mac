#!/bin/bash
# Gives the app another name everywhere people see it, and redraws the wordmark and the pictures:
#   brand/rename.sh Pier "New name"
# File names, ids, storage keys, addresses and the original Harbor's name stay. By hand after a
# rename: the release file names in scripts/release.sh, and the dropped name in install-mac.sh,
# scripts/mac-build.sh and src-tauri/src/bundle_name.rs, so the old app makes way for the new one.
# Needs tools/rename-web.mjs from the folder above this one, node_modules, and what apply-icon.sh needs.
set -euo pipefail
[ $# = 2 ] && [ -n "$1" ] && [ -n "$2" ] || { echo "Usage: brand/rename.sh OLD NEW" >&2; exit 1; }
root="$(cd "$(dirname "$0")/.." && pwd)"
tool="$root/../tools/rename-web.mjs"
[ -f "$tool" ] || { echo "Missing $tool" >&2; exit 1; }
now="$(node -p "require('$root/src-tauri/tauri.mac-plus.conf.json').productName")"
[ "$now" = "$1" ] || { echo "The app is called $now, not $1. Nothing was changed." >&2; exit 1; }
node "$tool" "$root" "$2" --from "$1"
# These hold the name inside generated code.
(cd "$root" && node scripts/build-reader-runtimes.mjs >/dev/null)
"$root/brand/apply-icon.sh" | tail -1
