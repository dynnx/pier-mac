#!/bin/bash
# Packs a built app as the Mac download: a window with the app and the Applications folder side by side.
#   scripts/mac-dmg.sh "build-mac/public/Pier.app" OUTPUT.dmg
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
app="$(cd "$1" && pwd)"
tools="$root/build-mac/tools"
[ -x "$tools/bin/python3" ] || python3 -m venv "$tools"
[ -x "$tools/bin/dmgbuild" ] || "$tools/bin/pip" install --quiet 'dmgbuild==2.0.0'
rm -f "$2"
"$tools/bin/dmgbuild" -s "$root/packaging/mac/dmg-settings.py" -D app="$app" \
  -D background="$root/packaging/mac/dmg-background.png" "$(basename "$app" .app)" "$2" >/dev/null
hdiutil verify -quiet "$2"
# Anything the packing adds to the app (a Finder tag, say) breaks its signature, so look inside.
mount="$(mktemp -d)"
hdiutil attach -quiet -nobrowse -readonly -mountpoint "$mount" "$2"
good=0
codesign --verify --deep --strict "$mount/$(basename "$app")" && good=1
hdiutil detach -quiet "$mount"
[ "$good" = 1 ] || { echo "The app inside $2 has a broken signature" >&2; exit 1; }
echo "Made $2"
