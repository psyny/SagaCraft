"""Package the Storybook overhead nature sheets as palette-tintable cutouts."""

from argparse import ArgumentParser
import json
from math import exp
from pathlib import Path
from struct import iter_unpack

from PIL import Image, ImageColor


STORYBOOK = Path(__file__).resolve().parents[1] / "sagacraft/map_painter/styles/storybook"
NATURE = (
    ("canopy-oak", "#8e9d58 #566b44 #a87850"),
    ("canopy-pine", "#6d8b58 #425e47 #88623f"),
    ("canopy-birch", "#a1a864 #698054 #dbd2b9"),
    ("mossy-boulders", "#a79c86 #6c6257 #82905a"),
    ("limestone-shelf", "#a79c86 #6c6257 #c9b897"),
    ("shale-outcrop", "#8f8d92 #58565c #b1ad9a"),
    ("fern-rosette", "#6b8752 #496149 #9eac69"),
    ("berry-thicket", "#748253 #4e6242 #ab6e58"),
    ("rooted-stump", "#8e9d58 #566b44 #a87850"),
)
CANOPIES = (
    ("canopy-oak-ochre", "#8e9d58 #566b44 #a87850"),
    ("canopy-cedar", "#6d8b58 #425e47 #88623f"),
    ("canopy-birch-copper", "#a1a864 #698054 #dbd2b9"),
    ("canopy-willow", "#94a35c #58744e #987657"),
    ("canopy-palm", "#739857 #456d4d #ab8859"),
    ("canopy-snag", "#8c9474 #656455 #a4896d"),
    ("huckleberry", "#748253 #4e6242 #ab6e58"),
    None,
    ("cut-stump", "#8e9d58 #566b44 #a87850"),
)
SHEETS = {
    (1312, 1199): ((0, 428, 875, 1312), (0, 393, 774, 1199), NATURE),
    (1262, 1246): ((0, 430, 841, 1262), (0, 415, 830, 1246), CANOPIES),
}


def role_mask(image, colors):
    anchors = tuple(ImageColor.getrgb(color) for color in colors)
    weights = []
    for r, g, b, a in iter_unpack("4B", image.tobytes()):
        if a == 0:
            weights.append((0, 0, 0))
            continue
        luminance = max(r, g, b)
        # Keep the fine pen outlines while allowing the pigment masses to follow the brush colours.
        coverage = min(1, max(0, (luminance - 39) / 54))
        beliefs = [exp(-sum((actual - base)**2 for actual, base in zip((r, g, b), rgb)) / 3700) for rgb in anchors]
        total = sum(beliefs)
        weights.append(tuple(round(255 * coverage * weight / total) for weight in beliefs))
    mask = Image.new("RGB", image.size)
    mask.putdata(weights)
    return mask


def cutout_alpha(image, hazy):
    if not hazy:
        return image.getchannel("A").point(lambda value: min(255, max(0, round((value - 36) * 255 / 195))))
    # The first sheet has a pale wash beyond the ink. At low alpha the near-neutral washes belong to the matte.
    pixels = bytearray()
    for r, g, b, a in iter_unpack("4B", image.tobytes()):
        pale = min(r,g,b) > 149 and max(r,g,b) - min(r,g,b) < 61
        begin = 220 if pale else 158
        pixels.append(max(0, min(255, round((a - begin) * 255 / (239 - begin)))))
    return Image.frombytes("L", image.size, bytes(pixels))


def build(source):
    folder = STORYBOOK / "painted"
    folder.mkdir(exist_ok=True)
    with Image.open(source) as image:
        atlas = image.convert("RGBA")
    if atlas.size not in SHEETS:
        raise ValueError("Expected one of the original Storybook overhead sheets")
    columns, rows, cutouts = SHEETS[atlas.size]
    manifest_file = folder / "sprites.json"
    manifest = json.loads(manifest_file.read_text(encoding="utf-8")) if manifest_file.exists() else {}
    for index, entry in enumerate(cutouts):
        if not entry:
            continue
        key, palette = entry
        row, col = divmod(index, 3)
        art = atlas.crop((columns[col], rows[row], columns[col + 1], rows[row + 1]))
        alpha = cutout_alpha(art, cutouts is NATURE)
        bbox = alpha.getbbox()
        if not bbox:
            raise ValueError(f"No visible cutout in cell {index + 1}")
        art.putalpha(alpha)
        art = art.crop(bbox)
        art.thumbnail((320, 320), Image.Resampling.LANCZOS)
        padded = Image.new("RGBA", (art.width + 4, art.height + 4))
        padded.paste(art, (2, 2))
        name = f"local-painted-{key}"
        colors = palette.split()
        padded.save(folder / f"{name}.webp", quality=88, method=6)
        mask = role_mask(padded, colors)
        mask.thumbnail((96, 96), Image.Resampling.LANCZOS)
        mask.save(folder / f"{name}-roles.webp", lossless=True, method=6)
        manifest[name] = {"size": list(padded.size), "anchor": [.5, .5], "colors": colors}
    manifest_file.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="+")
    for source in parser.parse_args().source:
        build(source)
