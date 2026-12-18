#!/bin/bash
# Signs a Mac build as "DYNNX": a certificate made on this Mac that carries no person's name and is
# not registered with Apple. The same certificate every time keeps macOS permissions across updates.
#
#   scripts/mac-sign.sh "build-mac/Harbor Plus.app"
#
# The certificate lives in its own file, ~/.tauri/harbor-plus-sign.keychain-db, with its password
# beside it. It never goes into git, and the Mac's own keychains and settings are not touched.
set -euo pipefail
app="$1"
here="$(cd "$(dirname "$0")" && pwd)"
entitlements="$here/../src-tauri/Entitlements.mac-plus.plist"
store="$HOME/.tauri/harbor-plus-sign"
keychain="$store.keychain-db"

if [ ! -f "$keychain" ]; then
  umask 077
  mkdir -p "$HOME/.tauri"
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  /usr/bin/openssl rand -hex 24 > "$store.password"
  password="$(cat "$store.password")"
  cat > "$work/request" <<'REQUEST'
[req]
distinguished_name = name
x509_extensions = use
prompt = no
[name]
CN = DYNNX
[use]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
REQUEST
  /usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 9000 -config "$work/request" \
    -keyout "$work/key" -out "$work/certificate" 2>/dev/null
  /usr/bin/openssl pkcs12 -export -inkey "$work/key" -in "$work/certificate" -name DYNNX \
    -out "$work/both.p12" -passout "file:$store.password"
  security create-keychain -p "$password" "$keychain"
  security set-keychain-settings "$keychain"
  security import "$work/both.p12" -k "$keychain" -P "$password" -T /usr/bin/codesign >/dev/null
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$keychain" >/dev/null
  echo "Made the DYNNX signing certificate in $keychain"
fi

security unlock-keychain -p "$(cat "$store.password")" "$keychain"
identity="$(security find-identity -p codesigning "$keychain" | awk '/"DYNNX"/ {print $2; exit}')"
[ -n "$identity" ] || { echo "No DYNNX certificate in $keychain" >&2; exit 1; }
sign() { codesign --force --keychain "$keychain" --sign "$identity" --timestamp=none "$@" 2>&1 | grep -v 'replacing existing signature' || true; }

# Inside first, the app last: its signature covers the rest.
for part in "$app"/Contents/Frameworks/*.dylib; do sign --options runtime "$part"; done
for part in "$app"/Contents/MacOS/*; do
  [ "$(basename "$part")" = harbor ] || sign --options runtime --entitlements "$entitlements" "$part"
done
sign --options runtime --entitlements "$entitlements" "$app"

codesign --verify --deep --strict "$app"
for part in "$app" "$app"/Contents/MacOS/* "$app"/Contents/Frameworks/*.dylib; do
  who="$(codesign -dvv "$part" 2>&1 | sed -n 's/^Authority=//p')"
  [ "$who" = DYNNX ] || { echo "$part is signed by '$who', not DYNNX" >&2; exit 1; }
done
echo "Signed $(basename "$app") as DYNNX"
