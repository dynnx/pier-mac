#!/bin/bash
# Puts Pier on this Mac, or updates it. One line in Terminal:
#   curl -fsSL https://github.com/dynnx/pier-mac/releases/latest/download/install.sh | bash
#
#   --file FILE   install this Pier.app.tar.gz instead of downloading the newest one
#   --to FOLDER   put the app in this folder instead of /Applications
#   --no-open     do not open Pier at the end
# Nothing is built here and it never asks for your password. Your data in the app is left alone.
set -euo pipefail

main() {
  local url=https://github.com/dynnx/pier-mac/releases/latest/download/Pier.app.tar.gz
  local file="" folder=/Applications open=1 name other work

  while [ $# -gt 0 ]; do
    case "$1" in
      --file) file="$2"; shift 2 ;;
      --to) folder="$2"; shift 2 ;;
      --no-open) open=0; shift ;;
      -h | --help) echo "Usage: install-mac.sh [--file FILE] [--to FOLDER] [--no-open]"; return 0 ;;
      *) stop "Unknown option: $1" ;;
    esac
  done

  [ "$(uname -s)" = Darwin ] || stop "This installs the Mac app, so run it on a Mac."
  # An Intel-mode Terminal on an Apple silicon Mac still says x86_64, so ask the chip itself.
  [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = 1 ] ||
    stop "Pier needs a Mac with an Apple chip (M1 or newer). This one has an Intel chip."
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 15 ] ||
    stop "Pier needs macOS 15 or newer. This Mac has $(sw_vers -productVersion)."
  if [ "$folder" = /Applications ] && [ ! -w /Applications ]; then
    folder="$HOME/Applications" # an account that is not an administrator
  fi
  mkdir -p "$folder"

  work="$(mktemp -d)"
  trap "rm -rf '$work'" EXIT
  if [ -z "$file" ]; then
    say "Downloading the newest Pier"
    file="$work/pier.tar.gz"
    curl -fL --retry 3 --progress-bar -o "$file" "$url" || stop "The download did not work. Check your internet and try again."
  fi
  say "Unpacking"
  mkdir "$work/new"
  tar -xzf "$file" -C "$work/new" || stop "That file could not be unpacked. Try again."
  for name in "Pier.app" "Harbor Plus.app"; do [ ! -d "$work/new/$name" ] || break; done
  codesign --verify --deep --strict "$work/new/$name" 2>/dev/null || stop "The app came through damaged. Try again."
  is_ours "$work/new/$name" || stop "That file holds another app."

  if [ -e "$folder/$name" ] && ! is_ours "$folder/$name"; then
    stop "Another app called ${name%.app} is already in $folder. Move or rename that one and run this again."
  fi

  if running; then
    say "Closing the app"
    osascript -e 'tell application id "io.github.dynnx.harborplus" to quit' >/dev/null 2>&1 || true
    for _ in $(seq 40); do running || break; sleep 0.5; done
    ! running || stop "The app is still open. Quit it and run this again."
  fi
  # The old app only goes once the new one is in place.
  rm -rf "$folder/.harbor-old"
  [ ! -e "$folder/$name" ] || mv "$folder/$name" "$folder/.harbor-old"
  if ! mv "$work/new/$name" "$folder/$name"; then
    [ ! -e "$folder/.harbor-old" ] || mv "$folder/.harbor-old" "$folder/$name"
    stop "Could not write to $folder."
  fi
  rm -rf "$folder/.harbor-old"
  say "Pier $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$folder/$name/Contents/Info.plist") is in $folder"
  # Version 1.3.2 and older install as Harbor Plus and share their data with this one, so only one stays.
  for other in "Pier.app" "Harbor Plus.app"; do
    if [ "$other" != "$name" ] && is_ours "$folder/$other"; then
      rm -rf "${folder:?}/$other"
      say "It replaces ${other%.app}, with everything you had in it. If that was in your Dock, add ${name%.app} there."
    fi
  done
  [ "$open" = 0 ] || open "$folder/$name"
}

# Is this our app? The official Harbor, or anything else with the same file name, stays alone.
is_ours() {
  [ "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$1/Contents/Info.plist" 2>/dev/null)" = io.github.dynnx.harborplus ]
}
running() { pgrep -f "$folder/(Pier|Harbor Plus)\.app/Contents/MacOS/harbor" >/dev/null; }
say() { printf '\033[33m==>\033[0m %s\n' "$1"; }
stop() { printf '\033[31m%s\033[0m\n' "$1" >&2; exit 1; }

# Everything is in functions, so a download cut off halfway runs nothing.
main "$@"
