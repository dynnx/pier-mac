"""The work behind apply-icon.sh."""
import base64
import io
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageChops, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
NAME = json.loads((ROOT / "src-tauri/tauri.mac-plus.conf.json").read_text())["productName"]
FONTS = ROOT / "installer/ui/assets/fonts"
LOTTIE = ROOT / "src/assets/lottie"
EDGE = (21, 24, 30, 46)
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

tmp = tempfile.TemporaryDirectory()
TMP = pathlib.Path(tmp.name)
done = []


def render(src, width, height=None):
    out = TMP / "render.png"
    subprocess.run(
        [sys.executable, str(HERE / "render.py"), str(src), str(out), str(width), str(height or width)],
        check=True,
    )
    return Image.open(out).convert("RGBA").copy()


def resize(image, size):
    return image.resize((size, size), Image.LANCZOS)


def masked(image, shape):
    """Cuts an ellipse, or a square with corners of 22%, out of a full square."""
    size = image.width
    big = Image.new("L", (size * 4, size * 4), 0)
    box = (0, 0, size * 4 - 1, size * 4 - 1)
    draw = ImageDraw.Draw(big)
    if shape == "circle":
        draw.ellipse(box, fill=255)
    else:
        draw.rounded_rectangle(box, radius=round(size * 4 * 0.22), fill=255)
    out = image.copy()
    out.putalpha(ImageChops.multiply(image.getchannel("A"), big.resize((size, size), Image.LANCZOS)))
    return out


def edged(image, shape):
    """A thin grey line just inside the edge, so a white icon does not melt into a white page."""
    size, k = image.width, 4
    wide = max(2, round(size * k / 128))
    ring = Image.new("L", (size * k, size * k), 0)
    box = (0, 0, size * k - 1, size * k - 1)
    draw = ImageDraw.Draw(ring)
    if shape == "circle":
        draw.ellipse(box, outline=255, width=wide)
    else:
        draw.rounded_rectangle(box, radius=round(size * k * 0.22), outline=255, width=wide)
    line = Image.new("RGBA", image.size, EDGE[:3] + (0,))
    line.putalpha(ring.resize(image.size, Image.LANCZOS).point(lambda v: v * EDGE[3] // 255))
    out = Image.alpha_composite(image, line)
    out.putalpha(image.getchannel("A"))
    return out


def on_canvas(image, size):
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    at = (size - image.width) // 2
    out.alpha_composite(image, (at, at))
    return out


def write(path, text):
    path.write_text(text, encoding="utf-8")
    done.append(path)


def save(image, path, **options):
    image.save(path, **(options or {"optimize": True}))
    done.append(path)


def replace(path, pattern, text):
    old = path.read_text(encoding="utf-8")
    new, count = re.subn(pattern, lambda _: text, old, count=1, flags=re.S)
    if count != 1:
        raise SystemExit(f"{path}: the place of the logo was not found")
    write(path, new)


def simplify(points, tolerance):
    """Ramer-Douglas-Peucker on an open run of points."""
    keep, stack = {0, len(points) - 1}, [(0, len(points) - 1)]
    pts = np.array(points)
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        line, rest = pts[b] - pts[a], pts[a + 1 : b] - pts[a]
        length = np.hypot(*line)
        away = np.hypot(*rest.T) if length == 0 else abs(line[0] * rest[:, 1] - line[1] * rest[:, 0]) / length
        far = int(away.argmax())
        if away[far] > tolerance:
            keep.add(a + 1 + far)
            stack += [(a, a + 1 + far), (a + 1 + far, b)]
    return [points[i] for i in sorted(keep)]


def trace(alpha, tolerance=0.3):
    """The outlines of a drawn shape as closed lists of points, in pixels. Works for every kind of
    SVG (strokes and masks too), which the animations and the wordmark need as plain outlines."""
    grid = np.pad(np.asarray(alpha, dtype=float) / 255, 1)
    level = 0.5
    inside = grid >= level
    code = inside[:-1, :-1] * 1 + inside[:-1, 1:] * 2 + inside[1:, 1:] * 4 + inside[1:, :-1] * 8
    # Edges of a cell: 0 top, 1 right, 2 bottom, 3 left. Every pair keeps the inside on its right.
    pairs = {
        1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 0), (1, 2)], 6: [(0, 2)], 7: [(3, 2)],
        8: [(2, 3)], 9: [(2, 0)], 10: [(0, 1), (2, 3)], 11: [(2, 1)], 12: [(1, 3)], 13: [(1, 0)], 14: [(0, 3)],
    }  # fmt: skip

    def edge(x, y, side):
        return [("h", x, y), ("v", x + 1, y), ("h", x, y + 1), ("v", x, y)][side]

    def point(key):
        kind, x, y = key
        a = grid[y, x]
        b = grid[y, x + 1] if kind == "h" else grid[y + 1, x]
        part = (level - a) / (b - a)
        return (x + part - 0.5, y - 0.5) if kind == "h" else (x - 0.5, y + part - 0.5)

    following = {}
    for y, x in zip(*np.nonzero((code > 0) & (code < 15))):
        for a, b in pairs[int(code[y, x])]:
            following[edge(int(x), int(y), a)] = edge(int(x), int(y), b)
    shapes = []
    while following:
        start, at = next(iter(following.items()))
        del following[start]
        loop = [point(start)]
        while at != start:
            loop.append(point(at))
            at = following.pop(at)
        half = len(loop) // 2
        loop = simplify(loop[: half + 1], tolerance)[:-1] + simplify(loop[half:] + loop[:1], tolerance)[:-1]
        if len(loop) > 2:
            shapes.append(loop)
    return shapes


def path_data(shapes, scale=1.0, dx=0.0, dy=0.0):
    return "".join(
        "M" + "L".join(f"{x * scale + dx:.2f} {y * scale + dy:.2f}" for x, y in shape) + "Z" for shape in shapes
    )


def cut(image):
    """The drawn part of a picture, without the empty space around it."""
    alpha = image.getchannel("A")
    return alpha.crop(alpha.getbbox())


# --- The mark: one shape that takes the colour of the text around it ---------

for given, kept in ((sys.argv[1], HERE / "mark.svg"), (sys.argv[2], HERE / "icon.svg")):
    if not kept.exists() or not kept.samefile(given):
        shutil.copyfile(given, kept)
mark_file, icon_file = HERE / "mark.svg", HERE / "icon.svg"

source = mark_file.read_text(encoding="utf-8")
source = re.sub(r"<!--.*?-->|<\?.*?\?>|<(title|desc|metadata)\b.*?</\1>", "", source, flags=re.S)
found = re.search(r"<svg\b[^>]*>(.*)</svg>", source, re.S)
if not found or 'viewBox="0 0 512 512"' not in source:
    raise SystemExit("mark.svg has to be an SVG with viewBox 0 0 512 512")
inner = found.group(1).strip()
if re.search(r"<style\b|\sstyle=", inner):
    raise SystemExit("mark.svg uses CSS styles; use plain attributes such as fill instead")
# White inside a mask means "show", so only the drawn shapes lose their white.
WHITE = r"(?:#fff|#ffffff|white)"
parts = re.split(r"(<mask\b.*?</mask>)", inner, flags=re.S)
for i in range(0, len(parts), 2):
    parts[i] = re.sub(rf'\sfill="{WHITE}"', "", parts[i], flags=re.I)
    parts[i] = re.sub(rf'\sstroke="{WHITE}"', ' stroke="currentColor"', parts[i], flags=re.I)
inner = re.sub(r">\s+<", "><", "".join(parts))

# Trimmed to the shape, because the app sizes the logo by its edges.
left, top, right, bottom = render(mark_file, 1024).getchannel("A").getbbox()
left, top, right, bottom = left / 2, top / 2, right / 2, bottom / 2
side = max(right - left, bottom - top) + 4
box = [(left + right - side) / 2, (top + bottom - side) / 2, side, side]
view_box = " ".join(f"{n:g}" for n in box)

jsx = re.sub(
    r'\s([a-z]+(?:[-:][a-z]+)+)="',
    lambda m: " " + re.sub(r"[-:]([a-z])", lambda c: c.group(1).upper(), m.group(1)) + '="',
    inner,
).replace(' class="', ' className="')
shape_jsx = jsx.replace("><", ">\n      <")
# The sail class is what a kid profile colours (src/index.css). The setup flow and the intro draw
# the same shape through HarborMarkShape.
write(
    ROOT / "src/components/icons/harbor-mark.tsx",
    f"""// Written by brand/apply-icon.sh.
/** The square the mark fills: x, y, width, height. */
export const HARBOR_MARK_BOX = [{", ".join(f"{n:g}" for n in box)}] as const;

export function HarborMarkShape() {{
  return (
    <g className="harbor-mark-sail">
      {shape_jsx}
    </g>
  );
}}

export function HarborMark({{ className }}: {{ className?: string }}) {{
  return (
    <svg
      viewBox={{HARBOR_MARK_BOX.join(" ")}}
      fill="currentColor"
      aria-hidden
      className={{className}}
    >
      <HarborMarkShape />
    </svg>
  );
}}
""",
)

# The two pages draw it before any script has loaded.
replace(
    ROOT / "index-tv.html",
    r'<svg class="boot-mark".*?</svg>',
    f'<svg class="boot-mark" viewBox="{view_box}" fill="currentColor">{inner}</svg>',
)
replace(
    ROOT / "index.html",
    r'(?<=<div id="harbor-boot">)\s*<svg.*?</svg>',
    f'\n      <svg viewBox="{view_box}" fill="currentColor" aria-hidden="true">{inner}</svg>',
)

white = (
    f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
    f'viewBox="{view_box}" fill="#fff" color="#fff">{inner}</svg>\n'
)
write(ROOT / "src/assets/harbor-logo-test.svg", white)
small = render(ROOT / "src/assets/harbor-logo-test.svg", 200)
save(small, ROOT / "src/assets/harbor-logo-test.png")

# --- The wordmark --------------------------------------------------------------


def word(text, font, weight, spacing="0"):
    page = TMP / "word.html"
    page.write_text(
        f"""<!doctype html><meta charset="utf-8"><style>
@font-face{{font-family:Latin;font-weight:300 700;src:url("file://{FONTS}/fraunces-02.woff2")}}
@font-face{{font-family:LatinExt;font-weight:300 700;src:url("file://{FONTS}/fraunces-01.woff2")}}
*{{margin:0}}body{{width:2400px;padding:200px;font:{weight} 600px/1.2 {font};letter-spacing:{spacing};font-variation-settings:"opsz" 28;color:#fff;white-space:nowrap}}
</style>{text}""",
        encoding="utf-8",
    )
    return cut(render(page, 2800, 1120))


SERIF = "Latin,LatinExt,Georgia,serif"
words = {
    "serif": word(NAME, SERIF, 600),
    "caps": word(NAME.upper(), SERIF, 600, "0.08em"),
    "sans": word(NAME, '"Helvetica Neue",Arial,sans-serif', 700),
    "thin": word(NAME, '"Helvetica Neue",Arial,sans-serif', 400),
}
name_shapes = trace(words["serif"])
name_w, name_h = words["serif"].size
write(
    ROOT / "src/assets/harbor-wordmark.svg",
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {name_w} {name_h}">'
    f'<path fill="#f3f3f3" fill-rule="evenodd" d="{path_data(name_shapes)}"/></svg>\n',
)
mark_alpha = render(ROOT / "src/assets/harbor-logo-test.svg", 1024).getchannel("A")
mark_shapes = trace(mark_alpha)

write(ROOT / "docs/media/harbor-mark.svg", white)
for tone, ink in (("dark", "#f3f3f3"), ("light", "#16181d")):
    high = 200
    width = round(330 + name_w * high / name_h + 40)
    write(
        ROOT / f"docs/media/harbor-wordmark-{tone}.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 360" width="{width}" height="360" '
        f'role="img" aria-label="{NAME}"><path fill="{ink}" fill-rule="evenodd" '
        f'd="{path_data(mark_shapes, 260 / 1024, 30, 50)}{path_data(name_shapes, high / name_h, 330, 80)}"/></svg>\n',
    )

# --- The animations ------------------------------------------------------------


def lottie_paths(shapes, scale, dx, dy):
    out = []
    for i, shape in enumerate(shapes):
        points = [[round(x * scale + dx, 2), round(y * scale + dy, 2)] for x, y in shape]
        zero = [[0, 0]] * len(points)
        out.append({"ty": "sh", "ind": i, "ks": {"a": 0, "k": {"i": zero, "o": zero, "v": points, "c": True}}})
    return out


STILL = {
    "ty": "tr",
    **{key: {"a": 0, "k": value} for key, value in
       {"p": [0, 0], "a": [0, 0], "s": [100, 100], "r": 0, "o": 100, "sk": 0, "sa": 0}.items()},
}  # fmt: skip


def colour_of(node):
    if isinstance(node, list):
        return next((c for c in map(colour_of, node) if c), None)
    if isinstance(node, dict):
        return node if node.get("ty") == "fl" else colour_of(node.get("it") or node.get("shapes"))
    return None


def put_mark(name, layers, size=560, middle=-91.5, foot=812):
    """Swaps the drawing inside a layer of an animation; its movement and colour stay."""
    path = LOTTIE / f"{name}.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    scale = size / 1024
    for layer_name, shapes in layers.items():
        layer = next(l for l in data["layers"] if l["nm"] == layer_name)
        fill = {**colour_of(layer), "r": 2}
        layer["shapes"] = [
            {"ty": "gr", "nm": "mark", "it": [*lottie_paths(shapes, scale, middle - size / 2, foot - size), fill, STILL]}
        ]
    write(path, json.dumps(data, separators=(",", ":"), ensure_ascii=False))


# Addon logos drop in behind the front half of the mark.
front = mark_alpha.copy()
front.paste(0, (0, 0, 1024, 640))
loose = trace(mark_alpha, 0.8)
put_mark("harbor-loader", {"g1": loose})
put_mark("install-boat-white", {"g1": loose})
for tone in ("white", "dark"):
    put_mark(f"addons-boat-{tone}", {"g1": loose, "Boat": trace(front, 0.8)})
    put_mark(f"wt-waiting-{tone}", {"g1": loose})


# The opening animation: the mark settles, then the name comes out from beside it.
def moving(*frames):
    keys = [{"t": t, "s": value, "o": {"x": [0.2], "y": [0]}, "i": {"x": [0.2], "y": [1]}} for t, value in frames]
    return {"a": 1, "k": keys}


def opening_layer(number, name, shapes, pivot, start, scale_from, slide):
    fill = {"ty": "fl", "c": {"a": 0, "k": [1, 1, 1, 1]}, "o": {"a": 0, "k": 100}, "r": 2}
    here = [*pivot, 0]
    return {
        "ddd": 0, "ind": number, "ty": 4, "nm": name, "sr": 1, "ao": 0, "ip": 0, "op": 161, "st": 0, "bm": 0,
        "ks": {
            "o": moving((start, [0]), (start + 24, [100])),
            "r": {"a": 0, "k": 0},
            "p": moving((start, [here[0] - slide, here[1], 0]), (start + 40, here)),
            "a": {"a": 0, "k": here},
            "s": moving((start, [scale_from, scale_from, 100]), (start + 40, [100, 100, 100])),
        },
        "shapes": [{"ty": "gr", "nm": name, "it": [*shapes, fill, STILL]}],
    }  # fmt: skip


tall, gap = 150, 34
name_tall = 104
name_wide = name_w * name_tall / name_h
begin = (800 - tall - gap - name_wide) / 2
opening = {
    "v": "5.12.0", "fr": 30, "ip": 0, "op": 161, "w": 800, "h": 300, "nm": "opening", "ddd": 0, "assets": [],
    "layers": [
        opening_layer(1, "mark", lottie_paths(loose, tall / 1024, begin, 150 - tall / 2), (begin + tall / 2, 150), 0, 86, 0),
        opening_layer(
            2, "name", lottie_paths(trace(words["serif"], 0.8), name_tall / name_h, begin + tall + gap, 150 - name_tall / 2),
            (begin + tall + gap + name_wide / 2, 150), 16, 100, 26,
        ),
    ],
}  # fmt: skip
write(ROOT / "src/assets/harbor-lottie.json", json.dumps(opening, separators=(",", ":")))

# --- The pictures of the app -----------------------------------------------------


def wipe(image, area):
    """Fills an area with what is left and right of it."""
    x0, y0, x1, y1 = area
    data = np.asarray(image).astype(float)
    part = data[y0:y1, x0:x1]
    across = np.linspace(0, 1, x1 - x0)[None, :, None]
    part = part[:, :2].mean(1, keepdims=True) * (1 - across) + part[:, -2:].mean(1, keepdims=True) * across
    data[y0:y1, x0:x1] = part
    return Image.fromarray(data.round().astype("uint8"), image.mode)


def stamp(image, alpha, place, colour):
    """Draws a shape in a colour; place is (x, y, width, height) and may fall between pixels."""
    x, y, w, h = place
    k = 8
    x0, y0 = int(x), int(y)
    size = (int(w) + 3, int(h) + 3)
    big = Image.new("L", (size[0] * k, size[1] * k), 0)
    big.paste(alpha.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS), (round((x - x0) * k), round((y - y0) * k)))
    shape = big.resize(size, Image.BOX)
    image.paste(Image.new(image.mode, size, tuple(colour) + (255,) * (len(image.mode) - 3)), (x0, y0), shape)


def with_logo(image, spots):
    for spot in spots:
        image = wipe(image, spot["area"])
        x0, y0, x1, y1 = spot["mark"]
        high = y1 - y0
        stamp(image, mark_alpha, ((x0 + x1 - high) / 2, y0, high, high), spot["color"])
        if "text" in spot:
            x0, y0, x1, y1 = spot["text"]
            letters = words["thin" if spot.get("thin") else spot.get("word", "serif")]
            # A long name gets smaller, so the next run can wipe all of it.
            high = min(y1 - y0, (spot["area"][2] - 3 - x0) * letters.height / letters.width)
            place = (x0, (y0 + y1 - high) / 2, letters.width * high / letters.height, high)
            stamp(image, letters, place, spot.get("ink", spot["color"]))
    return image


for name, spots in json.loads((HERE / "pictures.json").read_text(encoding="utf-8")).items():
    if name == "note":
        continue
    path = ROOT / name
    if path.suffix == ".svg":
        text = path.read_text(encoding="utf-8")
        inside = re.search(r'data:image/png;base64,([^"]+)', text)
        picture = Image.open(io.BytesIO(base64.b64decode(inside.group(1))))
        out = io.BytesIO()
        with_logo(picture.convert("RGB"), spots).save(out, "PNG", optimize=True)
        write(path, text.replace(inside.group(1), base64.b64encode(out.getvalue()).decode()))
        continue
    picture = Image.open(path)
    picture = picture.convert("RGBA" if picture.mode in ("RGBA", "P") and path.suffix == ".png" else "RGB")
    quality = {".jpg": {"quality": 92}, ".webp": {"quality": 92, "method": 6}}.get(path.suffix, {})
    save(with_logo(picture, spots), path, **quality)

# --- The icon ----------------------------------------------------------------

icon = render(icon_file, 1024)
if icon.getchannel("A").getextrema()[0] < 255:
    raise SystemExit("icon.svg has to fill its whole square")
rounded, circle = edged(masked(icon, "square"), "square"), edged(masked(icon, "circle"), "circle")
icons = ROOT / "src-tauri/icons"
for path in sorted(icons.glob("*.png")):
    save(resize(rounded, Image.open(path).width), path)
for path in sorted((icons / "ios").glob("*.png")):
    save(resize(icon, Image.open(path).width).convert("RGB"), path)
for name, scale in DENSITIES.items():
    folder, size = icons / f"android/mipmap-{name}", round(48 * scale)
    if folder.is_dir():
        save(on_canvas(resize(rounded, round(size * 160 / 192)), size), folder / "ic_launcher.png")
        save(on_canvas(resize(circle, round(size * 176 / 192)), size), folder / "ic_launcher_round.png")
        save(resize(icon, round(108 * scale)).convert("RGB"), folder / "ic_launcher_foreground.png")
save(rounded, icons / "icon.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 256)])
# A Mac icon leaves a margin around its rounded square.
save(on_canvas(resize(rounded, 824), 1024), icons / "icon.icns", format="ICNS")
save(resize(rounded, 512), ROOT / "docs/google-tv/icon.png")
# The whole icon, because the white mark alone cannot be seen on a light browser tab.
save(resize(rounded, 200), ROOT / "public/favicon.png")

# --- The Mac download's window ---------------------------------------------------

page = ROOT / "packaging/mac/dmg-background.html"
replace(page, r"(?<=<h1>).*?(?=</h1>)", f"Drag {NAME} onto Applications")
for suffix, scale in (("", 1), ("@2x", 2)):
    (TMP / "dmg.html").write_text(
        page.read_text(encoding="utf-8").replace("</style>", f"html{{zoom:{scale}}}</style>", 1), encoding="utf-8"
    )
    picture = render(TMP / "dmg.html", 640 * scale, 420 * scale).convert("RGB")
    save(picture, ROOT / f"packaging/mac/dmg-background{suffix}.png")

for path in done:
    print(path.relative_to(ROOT))
print(f"{len(done)} files written, name {NAME}")
