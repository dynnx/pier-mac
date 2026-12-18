#!/bin/bash
# Puts Harbor Plus on this Mac, or updates it. One line in Terminal:
#   curl -fsSL https://github.com/dynnx/HarborMac/releases/latest/download/install.sh | bash
#
#   --file FILE   install this Harbor.Plus.app.tar.gz instead of downloading the newest one
#   --to FOLDER   put the app in this folder instead of /Applications
#   --no-open     do not open Harbor at the end
# Nothing is built here and it never asks for your password. Your Harbor data is left alone.
set -euo pipefail

main() {
  local url=https://github.com/dynnx/HarborMac/releases/latest/download/Harbor.Plus.app.tar.gz
  local file="" folder=/Applications open=1 name="Harbor Plus.app" work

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
    stop "Harbor Plus needs a Mac with an Apple chip (M1 or newer). This one has an Intel chip."
  [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 15 ] ||
    stop "Harbor Plus needs macOS 15 or newer. This Mac has $(sw_vers -productVersion)."
  if [ "$folder" = /Applications ] && [ ! -w /Applications ]; then
    folder="$HOME/Applications" # an account that is not an administrator
  fi
  mkdir -p "$folder"

  work="$(mktemp -d)"
  trap "rm -rf '$work'" EXIT
  if [ -z "$file" ]; then
    say "Downloading the newest Harbor Plus"
    file="$work/harbor.tar.gz"
    curl -fL --retry 3 --progress-bar -o "$file" "$url" || stop "The download did not work. Check your internet and try again."
  fi
  say "Unpacking"
  mkdir "$work/new"
  tar -xzf "$file" -C "$work/new" || stop "That file could not be unpacked. Try again."
  codesign --verify --deep --strict "$work/new/$name" 2>/dev/null || stop "The app came through damaged. Try again."

  if pgrep -f "$folder/$name/Contents/MacOS/harbor" >/dev/null; then
    say "Closing Harbor"
    osascript -e 'tell application id "io.github.dynnx.harborplus" to quit' >/dev/null 2>&1 || true
    for _ in $(seq 40); do pgrep -f "$folder/$name/Contents/MacOS/harbor" >/dev/null || break; sleep 0.5; done
    ! pgrep -f "$folder/$name/Contents/MacOS/harbor" >/dev/null || stop "Harbor is still open. Quit it and run this again."
  fi
  # The old app only goes once the new one is in place.
  rm -rf "$folder/.harbor-old"
  [ ! -e "$folder/$name" ] || mv "$folder/$name" "$folder/.harbor-old"
  if ! mv "$work/new/$name" "$folder/$name"; then
    [ ! -e "$folder/.harbor-old" ] || mv "$folder/.harbor-old" "$folder/$name"
    stop "Could not write to $folder."
  fi
  rm -rf "$folder/.harbor-old"
  say "Harbor Plus $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$folder/$name/Contents/Info.plist") is in $folder"
  [ "$open" = 0 ] || open "$folder/$name"
}

say() { printf '\033[33m==>\033[0m %s\n' "$1"; }
stop() { printf '\033[31m%s\033[0m\n' "$1" >&2; exit 1; }

# Everything is in functions, so a download cut off halfway runs nothing.
main "$@"
