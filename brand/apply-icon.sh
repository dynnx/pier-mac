#!/bin/bash
# Puts a new logo everywhere the Mac app and its web build show one.
#   brand/apply-icon.sh mark.svg icon.svg
#     mark.svg  one white shape, viewBox 0 0 512 512, transparent
#     icon.svg  the full square, 1024, corners not rounded (rounding happens here)
#   brand/apply-icon.sh            the same again with the logo used last (after a name change)
# The name in the wordmark and the pictures is productName in src-tauri/tauri.mac-plus.conf.json.
# Needs Google Chrome (it does the drawing) and python3 with Pillow and numpy.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mark="${1:-$here/mark.svg}" icon="${2:-$here/icon.svg}"
[ -s "$mark" ] && [ -s "$icon" ] || { echo "Usage: brand/apply-icon.sh mark.svg icon.svg" >&2; exit 1; }
exec python3 "$here/apply_icon.py" "$mark" "$icon"
