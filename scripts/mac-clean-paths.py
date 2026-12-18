#!/usr/bin/env python3
"""mac-clean-paths.py APP FOLDER...: takes this computer's folder names out of the built app.

mpv writes the folder it was built for into itself (its build settings and its system config folder,
which the app never uses). Each one becomes /var/empty, padded with slashes so nothing moves inside
the file. Run it before signing.
"""
import pathlib
import sys

app = pathlib.Path(sys.argv[1])
for path in [*(app / "Contents/MacOS").iterdir(), *(app / "Contents/Frameworks").glob("*.dylib")]:
    if path.is_symlink() or not path.is_file():
        continue
    before = data = path.read_bytes()
    for folder in sorted(sys.argv[2:], key=len, reverse=True):
        name = folder.encode()
        data = data.replace(name, b"/var/empty".ljust(len(name), b"/"))
    if data != before:
        path.write_bytes(data)
        print(f"Cleaned {path.name}")
left = [p for p in app.rglob("*") if p.is_file() and any(f.encode() in p.read_bytes() for f in sys.argv[2:])]
if left:
    sys.exit("Folder names are still in: " + ", ".join(str(p.relative_to(app)) for p in left))
