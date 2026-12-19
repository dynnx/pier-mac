#!/bin/bash
# Builds Pier for this Mac: the desktop app with this fork's additions, under its own
# name and bundle id, so it sits beside the official Harbor instead of replacing it.
#
#   scripts/mac-build.sh             build build-mac/Pier.app
#   scripts/mac-build.sh --install   and put it in /Applications (a running copy is asked to quit)
#   scripts/mac-build.sh --check     build build-mac/Pier Check.app, a test build with its own
#                                    data that a script can ask questions (src-tauri/src/check_door.rs)
#   scripts/mac-build.sh --public    build build-mac/public/Pier.app for other Macs: macOS 15 or
#                                    newer instead of only this Mac's version (scripts/release.sh uses it)
#
# Every build is signed as DYNNX by scripts/mac-sign.sh.
#
# The first run builds the pinned mpv into build-mac/mpv (needs Homebrew).
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
work="$root/build-mac"
target=aarch64-apple-darwin
[ "$(uname -m)" = x86_64 ] && target=x86_64-apple-darwin
mkdir -p "$work"

out="$work"
if [ "${1:-}" = --public ]; then
  [ "$target" = aarch64-apple-darwin ] || { echo "The public build needs an Apple silicon Mac" >&2; exit 1; }
  # Everything of this build stays in its own folder, so it never mixes with this Mac's own build.
  out="$work/public"
  mkdir -p "$out"
  system="$(brew --prefix)/Library/Homebrew/os/mac/pkgconfig/$(sw_vers -productVersion | cut -d. -f1)"
  HARBOR_MACOS_LIBS_PKG_CONFIG="$(python3 scripts/macos-public-libs.py "$out/libs"):$system"
  export HARBOR_MACOS_LIBS_PKG_CONFIG
  [ -f "$out/mpv/lib/libmpv.dylib" ] || bash scripts/macos-build-libmpv.sh "$out/mpv"
  export PKG_CONFIG_PATH="$out/mpv/lib/pkgconfig" PKG_CONFIG_LIBDIR="$HARBOR_MACOS_LIBS_PKG_CONFIG"
  export HARBOR_MACOS_HIGHEST_MINIMUM=15 CARGO_TARGET_DIR="$out/target"
else
  [ -f "$work/mpv/lib/libmpv.dylib" ] || bash scripts/macos-build-libmpv.sh "$work/mpv"
  export PKG_CONFIG_PATH="$work/mpv/lib/pkgconfig:$(brew --prefix)/lib/pkgconfig:$(brew --prefix libarchive)/lib/pkgconfig"
  export HARBOR_MACOS_HIGHEST_MINIMUM="${HARBOR_MACOS_HIGHEST_MINIMUM:-$(sw_vers -productVersion | cut -d. -f1)}"
fi
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=10240}"
# A vendored library still asks for an older cmake than Homebrew's.
if [ ! -x "$work/tools/bin/cmake" ]; then
  python3 -m venv "$work/tools"
  "$work/tools/bin/pip" install --quiet 'cmake<4'
fi
export CMAKE="$work/tools/bin/cmake" PATH="$work/tools/bin:$PATH"
pnpm() { npx --yes pnpm@11.9.0 "$@"; }

[ -d node_modules ] || pnpm install --frozen-lockfile
ls src-tauri/fonts/*.ttf >/dev/null 2>&1 || node scripts/fetch-fonts.mjs
[ -f "src-tauri/binaries/yt-dlp-$target" ] || node scripts/fetch-binaries.mjs
# The extension runtime and the game engine come from an installed Harbor of the same version when
# there is one; `node scripts/capstan-stage.mjs` and tools/pokemon-engine build them from source.
official=/Applications/Harbor.app/Contents/Resources/resources
for part in capstan pokemon-engine; do
  if [ "$(ls "src-tauri/resources/$part" | wc -l)" -eq 0 ] && [ -d "$official/$part" ]; then
    cp -R "$official/$part/." "src-tauri/resources/$part/"
    chmod -R u+w "src-tauri/resources/$part" # read-only files stop the bundler
  fi
done

# Tauri signs without a name; scripts/mac-sign.sh puts DYNNX on it at the end. No certificate from
# this Mac's keychain is ever used, because those carry a person's name.
unset APPLE_SIGNING_IDENTITY APPLE_CERTIFICATE

python3 scripts/macos-bundle-libmpv.py prepare --frameworks "$out/frameworks" --config "$out/frameworks.json" --target "$target"
export HARBOR_MACOS_FRAMEWORKS_DIR="$out/frameworks" HARBOR_MACOS_LIB_DIR="$out/frameworks/link"
# No build path (with the user's name in it) inside the app.
export RUSTFLAGS="${RUSTFLAGS:-} --remap-path-prefix=$root=harbor --remap-path-prefix=$HOME/.cargo=cargo"

# The web side updates from dynnx/pier-mac with a Public/Beta channel (src/lib/updater/plus.ts).
export VITE_HARBOR_PLUS=1
VITE_HARBOR_PLUS_VERSION="$(node -p "require('./src-tauri/tauri.mac-plus.conf.json').version")"
export VITE_HARBOR_PLUS_VERSION

name="Pier"
extra=()
if [ "${1:-}" = --check ]; then
  name="Pier Check"
  extra+=(--features check --config '{"productName":"Pier Check","identifier":"io.github.dynnx.harborplus.check"}')
fi
pnpm tauri build --target "$target" --bundles app --config "$out/frameworks.json" \
  --config src-tauri/tauri.mac-plus.conf.json ${extra[@]+"${extra[@]}"}

built="${CARGO_TARGET_DIR:-$root/src-tauri/target}/$target/release/bundle/macos/$name.app"
python3 scripts/mac-clean-paths.py "$built" "$root" "$HOME"
bash scripts/mac-sign.sh "$built"
[ "${1:-}" != --public ] || python3 scripts/macos-bundle-libmpv.py verify-app --app "$built" --target "$target"
rm -rf "$out/$name.app"
mv "$built" "$out/$name.app" # one copy, so Spotlight shows one app
echo "Built $out/$name.app"

if [ "${1:-}" = --install ]; then
  osascript -e 'tell application id "io.github.dynnx.harborplus" to quit' 2>/dev/null || true
  old="/Applications/Harbor Plus.app" # version 1.3.2 and older, replaced by this one
  for _ in $(seq 20); do
    pgrep -f "^(/Applications/$name.app|$old)/Contents/MacOS/harbor" >/dev/null || break
    sleep 0.5
  done
  rm -rf "/Applications/$name.app"
  mv "$work/$name.app" /Applications/
  if [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$old/Contents/Info.plist" 2>/dev/null)" = io.github.dynnx.harborplus ]; then
    rm -rf "$old"
  fi
  echo "Installed /Applications/$name.app"
fi
