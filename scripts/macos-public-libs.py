#!/usr/bin/env python3
"""Fetch the macOS 15 builds of the video libraries for a public Harbor Plus.

Homebrew installs libraries built for the macOS it runs on, so an app made from them only opens on
that macOS or newer. Homebrew also publishes the same libraries built for macOS 15. This puts those
in a folder of their own (Homebrew itself is not touched), checks every download against its
published SHA-256 and points the libraries at each other inside that folder.

  scripts/macos-public-libs.py FOLDER     prints the pkg-config search path for that folder
"""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile

TAG = "arm64_sequoia"
ROOTS = [
    "ffmpeg", "jpeg-turbo", "libarchive", "libass", "libbluray", "libplacebo", "little-cms2",
    "luajit", "mujs", "rubberband", "uchardet", "vulkan-loader", "zimg", "zstd",
]
# Only ffplay uses SDL, and the bundle never ships it.
SKIP = {"sdl2-compat", "sdl3", "python@3.14", "ca-certificates"}
MAGIC = {b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe"}


def run(*args: str) -> str:
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE).stdout


def formula(name: str, cache: Path) -> dict:
    path = cache / f"{name}.json"
    if not path.is_file():
        run("curl", "-fsSL", "--retry", "3", "-o", str(path) + ".part",
            f"https://formulae.brew.sh/api/formula/{name}.json")
        Path(str(path) + ".part").rename(path)
    return json.loads(path.read_text())


def closure(cache: Path) -> dict[str, dict]:
    found: dict[str, dict] = {}
    queue = list(ROOTS)
    while queue:
        name = queue.pop(0)
        if name in found or name in SKIP:
            continue
        found[name] = formula(name, cache)
        queue += found[name]["dependencies"]
    return found


def fetch(name: str, info: dict, cache: Path) -> Path:
    files = info["bottle"]["stable"]["files"]
    bottle = files.get(TAG) or files.get("all")
    if bottle is None:
        raise RuntimeError(f"{name} has no {TAG} build")
    path = cache / f"{name}-{bottle['sha256'][:12]}.tar.gz"
    if not path.is_file():
        part = Path(str(path) + ".part")
        # The fixed token is Homebrew's public one for anonymous downloads.
        run("curl", "-fsSL", "--retry", "3", "-H", "Authorization: Bearer QQ==", "-o", str(part), bottle["url"])
        part.rename(path)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != bottle["sha256"]:
        path.unlink()
        raise RuntimeError(f"{name}: the download does not match its published checksum")
    return path


def relocate(root: Path) -> None:
    swaps = {"@@HOMEBREW_PREFIX@@": str(root), "@@HOMEBREW_CELLAR@@": str(root / "Cellar")}
    for path in (root / "Cellar").rglob("*"):
        if path.is_symlink() or not path.is_file():
            continue
        path.chmod(path.stat().st_mode | 0o200)
        with path.open("rb") as handle:
            head = handle.read(4)
        if path.suffix == ".pc":
            text = path.read_text()
            for old, new in swaps.items():
                text = text.replace(old, new)
            path.write_text(text)
        elif head in MAGIC and path.suffix != ".class": # Java classes start with the same bytes
            changes: list[str] = []
            own = run("otool", "-D", str(path)).splitlines()[1:]
            for line in own:
                if "@@" in line:
                    changes += ["-id", swap(line.strip(), swaps)]
            for line in run("otool", "-L", str(path)).splitlines()[1:]:
                load = line.strip().split(" (compat", 1)[0]
                if "@@" in load and load not in own:
                    changes += ["-change", load, swap(load, swaps)]
            if changes:
                subprocess.run(["install_name_tool", *changes, str(path)], check=True, stderr=subprocess.DEVNULL)
                subprocess.run(["codesign", "--force", "-s", "-", str(path)], check=True, stderr=subprocess.DEVNULL)


def swap(value: str, swaps: dict[str, str]) -> str:
    for old, new in swaps.items():
        value = value.replace(old, new)
    return value


def main() -> int:
    if len(sys.argv) != 2 or not Path(sys.argv[1]).is_absolute():
        print(__doc__, file=sys.stderr)
        return 2
    root = Path(sys.argv[1])
    done = root / "done.json"
    if not done.is_file():
        cache = root / "downloads"
        cache.mkdir(parents=True, exist_ok=True)
        shutil.rmtree(root / "Cellar", ignore_errors=True) # left by a run that stopped halfway
        (root / "opt").mkdir(exist_ok=True)
        formulae = closure(cache)
        with concurrent.futures.ThreadPoolExecutor(6) as pool:
            bottles = dict(zip(formulae, pool.map(lambda n: fetch(n, formulae[n], cache), formulae)))
        for name, bottle in bottles.items():
            with tarfile.open(bottle) as archive:
                archive.extractall(root / "Cellar", filter="tar")
            version = next((root / "Cellar" / name).iterdir())
            link = root / "opt" / name
            link.unlink(missing_ok=True)
            link.symlink_to(version)
        relocate(root)
        done.write_text(json.dumps({n: f["versions"]["stable"] for n, f in formulae.items()}, indent=1))
        print(f"{len(formulae)} libraries for macOS 15 in {root}", file=sys.stderr)
    folders = sorted({str(p.parent) for p in (root / "opt").glob("*/*/pkgconfig/*.pc")})
    print(":".join(folders))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
