"""Package the original Painterly Fantasy art sheets and terrain detail for the runtime catalog."""
from argparse import ArgumentParser
import json
from math import pi, sin, sqrt
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageOps

from import_storybook_local_atlas import role_mask


FOLDER = Path(__file__).resolve().parents[1] / "sagacraft/map_painter/styles/painterly_fantasy"
OAK = "#839b3a #354720 #ad804b"
PINE = "#60793a #293e2d #9e783f"
STONE = "#8d8880 #4e4b46 #c6ae8c"
WOOD = "#a37245 #573c2d #cb9b63"
SHEETS = (
    (
        ("oak-crown", OAK, (207, 205)), ("oak-roots", OAK, (625, 197)), ("pine-crown", PINE, (1047, 205)),
        ("pine-roots", PINE, (211, 621)), ("mossy-boulders", "#81857a #484a3f #788b32", None),
        ("hawthorn", "#879839 #4e5927 #b6ad47", None), ("fern", "#7d9434 #41531f #aab64e", None),
        ("pebbles", STONE, None), ("oak-litter", "#ae7634 #6b482a #bb964b", None),
    ),
    (
        ("pillar-cap", STONE, None), ("chest-lid", "#97663d #4f3526 #777366", None),
        ("scribe-table", WOOD, None), ("barrel-lid", WOOD, None), ("bed", "#8a3f28 #503526 #ccc0a2", None),
        ("brazier", "#72655a #41352a #f19239", None), ("altar-top", STONE, None),
        ("stair-treads", STONE, None), ("rubble-chips", STONE, None),
    ),
    (
        ("gable-roof", "#b85e37 #6c3325 #de8750", None), ("chapel-roof", "#58758c #35495e #a5a9a7", None),
        ("fountain", "#448b8c #27575b #b8a287", None), ("market-canopy", "#a04730 #5e3029 #d9bb8e", None),
        ("dock-deck", WOOD, None), ("rowboat", WOOD, None), ("crate-lid", WOOD, None),
        ("tavern-table", WOOD, None), ("courtyard-weeds", "#6b813d #424d24 #a98b4b", None),
    ),
    (
        ("painterly-modern-sedan", "#59758f #2f3d4d #bbccc8", None), ("painterly-modern-delivery-van", "#aaa9a1 #4d595b #ddc9a4", None),
        ("painterly-modern-dumpster", "#6c7961 #393d37 #a4ac87", None), ("painterly-modern-warehouse", "#995a49 #463c3c #c89a78", None),
        ("painterly-modern-forklift", "#b77838 #42403f #e5ab60", None), ("painterly-modern-picnic-table", STONE, None),
        ("painterly-modern-rooftop-air", "#909994 #4e5354 #b6bead", None), ("painterly-modern-litter", "#a38c70 #5f5248 #d4c2a8", None),
        ("painterly-modern-weeds", "#78854a #484e35 #a6a66a", None),
    ),
    (
        ("painterly-future-shuttle", "#99b5b1 #405458 #6baeb3", None), ("painterly-future-rover", "#a75f4b #493d41 #d69a72", None),
        ("painterly-future-habitat", "#72848a #34454d #65b6ba", None), ("painterly-future-lab-bench", "#999e94 #4e5a5d #69a5a1", None),
        ("painterly-future-cargo", "#9b7b61 #544c49 #c6a082", None), ("painterly-future-reactor", "#78828d #3c4d56 #69d5d2", None),
        ("painterly-future-console", "#7d8a8d #46575f #79c9d0", None), ("painterly-future-alien-fern", "#887298 #413e5c #b7a0c0", None),
        ("painterly-future-minerals", "#638c9f #334956 #90c8d2", None),
    ),
    (
        ("birch-crown", "#a0a84d #485634 #b5aa76", (222, 231)), ("birch-roots", "#a0a84d #485634 #b5aa76", (628, 209)),
        ("willow-crown", "#8d953f #46592b #a28249", (1034, 192)), ("willow-roots", "#8d953f #46592b #a28249", (211, 610)),
        ("cedar-crown", "#6d8b52 #2d5554 #ae8151", (615, 610)), ("cedar-roots", "#6d8b52 #2d5554 #ae8151", (1046, 612)),
        ("beech-crown", "#b67841 #683b3f #d19256", (219, 1030)), ("beech-roots", "#b67841 #683b3f #d19256", (625, 1027)),
        ("bare-snag", "#938067 #4b382d #c8ab81", (1040, 1030)),
    ),
    (
        ("granite-boulder", "#8b8884 #54535a #c6ae8c", None), ("slate-slabs", "#777981 #403d47 #aca098", None),
        ("chalk-limestone", "#aaa195 #68666a #ddbaa0", None), ("obsidian-outcrop", "#766c80 #332c39 #a99087", None),
        ("sandstone-shelf", "#b96942 #6a3d36 #e9aa69", None), ("glacial-rocks", "#879097 #646964 #d8d9d0", None),
        ("angular-scree", "#8e8277 #51493f #bbab94", None), ("river-stones", "#9c9276 #55584e #c4a97c", None),
        ("slate-gravel", "#7b7e84 #45434a #aca08b", None),
    ),
)


def sprites(source: Path, sheet: tuple, destination: Path) -> dict:
    manifest = {}
    with Image.open(source) as image:
        atlas = image.convert("RGBA")
    if atlas.getchannel("A").getextrema() != (0, 255):
        raise ValueError(f"{source.name} needs transparent gutters and solid artwork")
    for index, (name, palette, registered_anchor) in enumerate(sheet):
        row, column = divmod(index, 3)
        x, y = column * atlas.width // 3, row * atlas.height // 3
        cell = atlas.crop((x, y, (column + 1) * atlas.width // 3, (row + 1) * atlas.height // 3))
        # Crop on the visible marks so isolated nearly transparent pixels do not set the footprint.
        bounds = cell.getchannel("A").point(lambda a: 255 if a >= 55 else 0).getbbox()
        if bounds is None:
            raise ValueError(f"No sprite in cell {index + 1} of {source.name}")
        left, top, right, bottom = bounds
        art = cell.crop(bounds)
        art.thumbnail((320, 320), Image.Resampling.LANCZOS)
        padded = Image.new("RGBA", (art.width + 4, art.height + 4))
        padded.paste(art, (2, 2))
        anchor = [0.5, 0.5]
        if registered_anchor:
            ax, ay = registered_anchor
            anchor = [
                round((2 + art.width * (ax - x - left) / (right - left)) / padded.width, 5),
                round((2 + art.height * (ay - y - top) / (bottom - top)) / padded.height, 5),
            ]
        colors = palette.split()
        padded.save(destination / f"{name}.webp", quality=89, method=6)
        mask = role_mask(padded, colors)
        mask.thumbnail((96, 96), Image.Resampling.LANCZOS)
        mask.save(destination / f"{name}-roles.webp", lossless=True, method=6)
        normal_map(padded, crown=name.endswith("-crown")).save(destination / f"{name}-normal.webp", lossless=True, method=5)
        manifest[name] = {"size": list(padded.size), "anchor": anchor, "colors": colors}
    return manifest


def normal_map(art: Image.Image, *, crown: bool = False) -> Image.Image:
    """Bevel the cutout's silhouette, adding the broad masses and a little mid-scale surface relief."""
    silhouette = art.getchannel("A")
    volume = ImageChops.multiply(art.convert("L"), silhouette)
    for image in (silhouette, volume):
        image.thumbnail((96, 96), Image.Resampling.LANCZOS)
    # Close small gaps before building height so a leaf, grain mark, or highlight cannot carve a hole in the volume.
    mass = silhouette.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    width, height = mass.size
    stride = width + 2
    distance = [0.0] * (stride * (height + 2))
    for y in range(height):
        for x in range(width):
            if mass.getpixel((x, y)) >= 100:
                distance[(y + 1) * stride + x + 1] = float(max(width, height))
    diagonal = sqrt(2)
    for step, rows, columns in (
        (1, range(1, height + 1), range(1, width + 1)),
        (-1, range(height, 0, -1), range(width, 0, -1)),
    ):
        for y in rows:
            for x in columns:
                at = y * stride + x
                prev = at - stride * step
                distance[at] = min(distance[at], distance[at - step] + 1, distance[prev] + 1,
                                   distance[prev - 1] + diagonal, distance[prev + 1] + diagonal)
    reach = min(width, height) * (0.34 if crown else 0.14)
    bevel = Image.frombytes("L", (width, height), bytes(
        round(207 * sin(min(1.0, distance[(y + 1) * stride + x + 1] / reach) * pi / 2))
        for y in range(height) for x in range(width)
    )).filter(ImageFilter.GaussianBlur(1.55 if crown else 1.2))

    def painted_height(blur: float) -> bytes:
        painted = volume.filter(ImageFilter.GaussianBlur(blur)).tobytes()
        coverage = silhouette.filter(ImageFilter.GaussianBlur(blur)).tobytes()
        return bytes(min(255, round(255 * value / max(32, alpha))) for value, alpha in zip(painted, coverage))

    broad, detail = painted_height(4.1), painted_height(1.8)
    samples = [form + col * 0.46 + (fine - col) * 0.22 for form, col, fine in zip(bevel.tobytes(), broad, detail)]
    scale = 15 if crown else 24
    pixels = bytearray()
    for y in range(height):
        above, below = max(0, y - 1) * width, min(height - 1, y + 1) * width
        for x in range(width):
            row = y * width
            dx = (samples[row + max(0, x - 1)] - samples[row + min(width - 1, x + 1)]) / scale
            dy = (samples[above + x] - samples[below + x]) / scale
            length = sqrt(1 + dx * dx + dy * dy)
            pixels.extend(round(127.5 * (1 + component / length)) for component in (dx, dy, 1))
    return Image.frombytes("RGB", (width, height), bytes(pixels))


def terrain_detail(source: Path) -> Image.Image:
    with Image.open(source) as image:
        grain = ImageOps.autocontrast(ImageOps.fit(image.convert("L"), (256, 256)), cutoff=1)
    # Crossfade only the seams. At the edges both samples meet at their midpoint.
    for vertical in (False, True):
        if vertical:
            grain = grain.transpose(Image.Transpose.TRANSPOSE)
        for x in range(24):
            weight = (1 - x / 24) ** 2 * 0.5
            left = grain.crop((x, 0, x + 1, 256))
            right = grain.crop((255 - x, 0, 256 - x, 256))
            grain.paste(Image.blend(left, right, weight), (x, 0))
            grain.paste(Image.blend(right, left, weight), (255 - x, 0))
        if vertical:
            grain = grain.transpose(Image.Transpose.TRANSPOSE)
    return Image.merge("RGB", (grain, ImageChops.offset(grain, 71, 103), grain.transpose(Image.Transpose.ROTATE_90)))


def main():
    parser = ArgumentParser(description=__doc__)
    for name in ("wilderness", "dungeon", "town", "ground", "modern", "future", "trees", "rocks"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    destination = FOLDER / "painted"
    destination.mkdir(exist_ok=True)
    manifest = {}
    sources = (args.wilderness, args.dungeon, args.town, args.modern, args.future, args.trees, args.rocks)
    for source, sheet in zip(sources, SHEETS):
        manifest.update(sprites(source, sheet, destination))
    (destination / "sprites.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    terrain_detail(args.ground).save(FOLDER / "ground-detail.webp", lossless=True, method=6)


if __name__ == "__main__":
    main()
