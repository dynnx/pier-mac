#!/bin/bash
# Releases Pier to its own GitHub (dynnx/pier-mac), where the app's updater finds it
# (src/lib/updater/plus.ts, src-tauri/src/plus_update.rs).
#
#   scripts/release.sh beta   [version] [--dry-run]   pre-release vX.Y.Z-beta.N (Beta channel only)
#   scripts/release.sh public [version] [--dry-run]   normal release vX.Y.Z (everyone)
#     --prepare     only build the files into build-mac/release/<tag>; nothing leaves this Mac
#     --prepared    publish the files --prepare made (and tested) instead of building again
#
# Without a version, beta goes to the next -beta.N (or starts -beta.1 on the next minor when the
# current version is public) and public drops the -beta suffix (or bumps the patch).
#
# It bumps `version` in src-tauri/tauri.mac-plus.conf.json, builds with scripts/mac-build.sh --public
# (signed as DYNNX, macOS 15 or newer), signs the updater archive with ~/.tauri/harbor-plus.key,
# writes latest.json pointing at this tag's downloads, commits the version bump, pushes only the
# tag, creates the GitHub release with every file, and last of all pushes `main` of the `mine`
# remote: the page never offers a download that is not there yet. install-mac.sh goes along as
# install.sh, so the one-line install always uses the newest release.
# Commit everything else first: it only commits the version.
#
# Harbor.Plus.dmg is the same file as Pier.dmg, for links to the file name of version 1.3.2 and older.
# Installed apps need no older file names: latest.json tells them where the archive is.
#
# It refuses to publish unless HARBOR_RELEASE_OK=1 is set, so nothing releases by accident.
# --dry-run prints every step and changes nothing.
#
# The repo must be public for updates to work: GitHub only serves release files of a private repo
# with a token, and the app sends none, so a private repo means no app can download its updates.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"

REPO="dynnx/pier-mac"
REMOTE="${HARBOR_PLUS_REMOTE:-mine}"
CONF="src-tauri/tauri.mac-plus.conf.json"
KEY="$HOME/.tauri/harbor-plus.key"
KEY_PASSWORD_FILE="$HOME/.tauri/harbor-plus.password"

channel="" version="" dry=0 stage=all
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry=1 ;;
    --prepare) stage=prepare ;;
    --prepared) stage=publish ;;
    beta | public) channel="$arg" ;;
    -h | --help) sed -n '2,25p' "$0"; exit 0 ;;
    *) version="${arg#v}" ;;
  esac
done
[ -n "$channel" ] || { echo "usage: scripts/release.sh beta|public [version] [--dry-run | --prepare | --prepared]" >&2; exit 2; }
if [ "$dry" = 0 ] && [ "$stage" != prepare ] && [ "${HARBOR_RELEASE_OK:-}" != 1 ]; then
  echo "Refusing to release without --dry-run or --prepare. Set HARBOR_RELEASE_OK=1 to release for real." >&2
  exit 1
fi

step() { echo "==> $*"; }
run() {
  if [ "$dry" = 1 ]; then printf '    would run:'; printf ' %q' "$@"; echo; else "$@"; fi
}

current="$(node -p "require('./$CONF').version")"
re='^([0-9]+)\.([0-9]+)\.([0-9]+)(-beta\.([0-9]+))?$'
[[ "$current" =~ $re ]] || { echo "Current version $current is not X.Y.Z or X.Y.Z-beta.N" >&2; exit 1; }
major="${BASH_REMATCH[1]}" minor="${BASH_REMATCH[2]}" patch="${BASH_REMATCH[3]}" beta="${BASH_REMATCH[5]}"

if [ -z "$version" ]; then
  if [ "$channel" = beta ]; then
    if [ -n "$beta" ]; then version="$major.$minor.$patch-beta.$((beta + 1))"
    else version="$major.$((minor + 1)).0-beta.1"; fi
  else
    if [ -n "$beta" ]; then version="$major.$minor.$patch"
    else version="$major.$minor.$((patch + 1))"; fi
  fi
fi
if [ "$channel" = beta ]; then
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+-beta\.[0-9]+$ ]] || { echo "A beta needs X.Y.Z-beta.N, got $version" >&2; exit 1; }
else
  [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "A public release needs X.Y.Z, got $version" >&2; exit 1; }
fi
tag="v$version"
step "Pier $current -> $version ($channel, tag $tag, repo $REPO)"

# Checks before anything changes.
[ -f "$KEY" ] || { echo "Missing updater key $KEY" >&2; exit 1; }
[ -f "$KEY_PASSWORD_FILE" ] || { echo "Missing $KEY_PASSWORD_FILE" >&2; exit 1; }
remote_url="$(git remote get-url "$REMOTE" 2>/dev/null || true)"
if [ "$stage" != prepare ] && [[ "$remote_url" != *"github.com"*"$REPO"* ]]; then
  msg="Remote '$REMOTE' must point at github.com/$REPO (now: ${remote_url:-missing}). Add it with: git remote add $REMOTE https://github.com/$REPO.git"
  if [ "$dry" = 1 ]; then echo "    note: $msg"; else echo "$msg" >&2; exit 1; fi
fi
if [ "$dry" = 0 ] && [ "$stage" != prepare ]; then
  gh repo view "$REPO" --json visibility -q .visibility | grep -qx PUBLIC ||
    echo "warning: $REPO is not public; installed apps cannot download this update." >&2
  if git rev-parse -q --verify "refs/tags/$tag" >/dev/null; then echo "Tag $tag already exists" >&2; exit 1; fi
  if [ "${ALLOW_DIRTY:-}" != 1 ] && [ -n "$(git status --porcelain | grep -v " $CONF\$")" ]; then
    echo "Commit your changes first (or set ALLOW_DIRTY=1), so the release matches the code." >&2; exit 1
  fi
fi

arch=aarch64
app="build-mac/public/Pier.app"
out="$root/build-mac/release/$tag"
notes="Pier $version"
[ -n "${HARBOR_RELEASE_NOTES:-}" ] && [ -f "$HARBOR_RELEASE_NOTES" ] && notes="$(cat "$HARBOR_RELEASE_NOTES")"

files=(Pier.dmg Harbor.Plus.dmg install.sh Pier.app.tar.gz Pier.app.tar.gz.sig latest.json)

if [ "$stage" = publish ]; then
  step "Use the files in $out"
  for file in "${files[@]}"; do
    [ -f "$out/$file" ] || { echo "Missing $out/$file: run with --prepare first" >&2; exit 1; }
    # --prepare writes the version first, so anything older comes from an earlier build.
    [ ! "$CONF" -nt "$out/$file" ] || { echo "$out/$file is older than the version in $CONF: run with --prepare again" >&2; exit 1; }
  done
  [ "$(node -p "require('$out/latest.json').version")" = "$version" ] || { echo "latest.json is for another version" >&2; exit 1; }
  [ "$current" = "$version" ] || { echo "$CONF says $current, not $version" >&2; exit 1; }
else

step "Set version $version in $CONF"
if [ "$dry" = 1 ]; then
  echo "    would write \"version\": \"$version\""
else
  node -e '
    const fs = require("fs");
    const [file, version] = process.argv.slice(1);
    const text = fs.readFileSync(file, "utf8");
    const next = text.replace(/("version":\s*")[^"]*(")/, `$1${version}$2`);
    if (next === text && !text.includes(`"version": "${version}"`)) throw new Error("version not found");
    if (next !== text) fs.writeFileSync(file, next);
  ' "$CONF" "$version"
fi

step "Build Pier for macOS 15 or newer, signed as DYNNX"
run bash scripts/mac-build.sh --public

step "Collect the release files in $out"
run rm -rf "$out"
run mkdir -p "$out"
run bash scripts/mac-dmg.sh "$app" "$out/Pier.dmg"
run cp "$out/Pier.dmg" "$out/Harbor.Plus.dmg"
# The archive the app's updater and the one-line install use.
run env COPYFILE_DISABLE=1 tar -czf "$out/Pier.app.tar.gz" -C "$(dirname "$app")" "$(basename "$app")"
if [ "$dry" = 1 ]; then
  echo "    would sign it with $KEY"
else
  TAURI_SIGNING_PRIVATE_KEY_PATH="$KEY" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="$(cat "$KEY_PASSWORD_FILE")" \
    npx --yes pnpm@11.9.0 tauri signer sign "$out/Pier.app.tar.gz" >/dev/null
fi
run cp install-mac.sh "$out/install.sh"

step "Write latest.json (darwin-$arch) pointing at https://github.com/$REPO/releases/download/$tag/"
if [ "$dry" = 1 ]; then
  echo "    would write $out/latest.json"
else
  node -e '
    const fs = require("fs");
    const [dir, version, notes, url, key] = process.argv.slice(1);
    const signature = fs.readFileSync(`${dir}/Pier.app.tar.gz.sig`, "utf8").trim();
    const manifest = {
      version,
      notes,
      pub_date: new Date().toISOString(),
      platforms: { [key]: { signature, url: `${url}/Pier.app.tar.gz` } },
    };
    fs.writeFileSync(`${dir}/latest.json`, JSON.stringify(manifest, null, 2) + "\n");
  ' "$out" "$version" "$notes" "https://github.com/$REPO/releases/download/$tag" "darwin-$arch"
fi

fi
if [ "$stage" = prepare ]; then
  step "Ready in $out. Publish with: HARBOR_RELEASE_OK=1 scripts/release.sh $channel $version --prepared"
  exit 0
fi

step "Commit the version bump and tag it"
if [ "$dry" = 1 ] || ! git diff --quiet HEAD -- "$CONF"; then
  run git commit -m "Pier $version" -- "$CONF"
fi
run git tag -a "$tag" -m "Pier $version"
run git push "$REMOTE" "refs/tags/$tag"

step "Create the GitHub release"
flags=(--repo "$REPO" --verify-tag --title "Pier $version")
if [ -n "${HARBOR_RELEASE_NOTES:-}" ]; then flags+=(--notes-file "$HARBOR_RELEASE_NOTES"); else flags+=(--generate-notes); fi
if [ "$channel" = beta ]; then flags+=(--prerelease --latest=false); else flags+=(--latest); fi
run gh release create "$tag" "${flags[@]}" \
  "${files[@]/#/$out/}"

step "Show the new code and README"
run git push "$REMOTE" HEAD:refs/heads/main

step "Done: https://github.com/$REPO/releases/tag/$tag"
