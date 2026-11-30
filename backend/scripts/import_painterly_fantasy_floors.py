"""Package Painterly Fantasy floor finishes, bedrock, and wall pigments."""
from argparse import ArgumentParser
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps, ImageStat

from import_painterly_fantasy_art import FOLDER
from painterly_floor_joints import GRATE_COLUMNS, GRATE_ROWS, JOINTS

SLOT = 512
GUTTER = 16
SAMPLE = SLOT - 2 * GUTTER


def matched_edges(sample: Image.Image) -> Image.Image:
    """Choose an interval whose material seams line up across the repeat."""
    size = 96
    probe = sample.convert("L").resize((size, size), Image.Resampling.BILINEAR).filter(ImageFilter.GaussianBlur(0.7))
    best = (float("inf"), 0, size)
    for left in range(2, 19):
        start = probe.crop((left - 2, 0, left + 2, size))
        for right in range(max(75, left + 63), size - 1):
            end = probe.crop((right - 2, 0, right + 2, size))
            cost = ImageStat.Stat(ImageChops.difference(start, end)).mean[0] + (size - right + left) * 0.13
            if cost < best[0]:
                best = (cost, left, right)
    _, left, right = best
    return sample.crop((round(left * sample.width / size), 0, round(right * sample.width / size), sample.height))


def fade_edges(sample: Image.Image) -> Image.Image:
    """Finish the join over a few pixels, preserving the original direction of the pattern."""
    for _ in range(2):
        for i in range(10):
            far = SAMPLE - 1 - i
            left = sample.crop((i, 0, i + 1, SAMPLE))
            right = sample.crop((far, 0, far + 1, SAMPLE))
            weight = 0.5 * (1 - i / 10) ** 2
            sample.paste(Image.blend(left, right, weight), (i, 0))
            sample.paste(Image.blend(right, left, weight), (far, 0))
        sample = sample.transpose(Image.Transpose.TRANSPOSE)
    return sample


def padded_sample(sample: Image.Image, *, register_edges: bool = True) -> Image.Image:
    """Pack a material with wrapped gutters for filtering beyond its edge."""
    if register_edges:
        sample = matched_edges(sample)
        sample = matched_edges(sample.transpose(Image.Transpose.TRANSPOSE)).transpose(Image.Transpose.TRANSPOSE)
    sample = sample.resize((SAMPLE, SAMPLE), Image.Resampling.LANCZOS)
    gray = sample.convert("L")
    tone = ImageOps.autocontrast(gray, cutoff=2)
    # Keep the original pigment variation around the standardized tone.
    neutral = Image.merge("RGB", (gray, gray, gray))
    tone = Image.merge("RGB", (tone, tone, tone))
    pigment = ImageChops.subtract(sample, neutral, offset=128)
    sample = fade_edges(ImageChops.add(tone, pigment, offset=-128))
    row = Image.new("RGB", (SLOT, SAMPLE))
    row.paste(sample, (GUTTER, 0))
    row.paste(sample.crop((SAMPLE - GUTTER, 0, SAMPLE, SAMPLE)), (0, 0))
    row.paste(sample.crop((0, 0, GUTTER, SAMPLE)), (SLOT - GUTTER, 0))
    tile = Image.new("RGB", (SLOT, SLOT))
    tile.paste(row, (0, GUTTER))
    tile.paste(row.crop((0, SAMPLE - GUTTER, SLOT, SAMPLE)), (0, 0))
    tile.paste(row.crop((0, 0, SLOT, GUTTER)), (0, SLOT - GUTTER))
    return tile


def floor_finishes(source: Path, bedrock: Path, walls: Path) -> Image.Image:
    with Image.open(source) as image:
        sheet = image.convert("RGB")
    atlas = Image.new("RGB", (SLOT * 4, SLOT * 4))
    trim = round(min(sheet.size) * 0.012)
    for index in range(9):
        row, col = divmod(index, 3)
        sample = sheet.crop((col * sheet.width // 3 + trim, row * sheet.height // 3 + trim,
                             (col + 1) * sheet.width // 3 - trim, (row + 1) * sheet.height // 3 - trim))
        atlas.paste(padded_sample(sample), (index % 4 * SLOT, index // 4 * SLOT))
    with Image.open(bedrock) as sample:
        # The fissures were traced against the whole swatch, whose major joins meet at the supplied edges.
        atlas.paste(padded_sample(sample.convert("RGB"), register_edges=False), (SLOT, 2 * SLOT))
    with Image.open(walls) as image:
        pigments = image.convert("RGB")
    trim = round(min(pigments.size) * 0.018)
    for index in range(4):
        row, col = divmod(index, 2)
        sample = pigments.crop((col * pigments.width // 2 + trim, row * pigments.height // 2 + trim,
                                (col + 1) * pigments.width // 2 - trim, (row + 1) * pigments.height // 2 - trim))
        slot = 10 + index
        atlas.paste(padded_sample(sample, register_edges=False), (slot % 4 * SLOT, slot // 4 * SLOT))
    return atlas


def floor_relief() -> Image.Image:
    """Bake slopes only around the traced geometry. Color pixels never enter this map."""
    size = SAMPLE // 2
    pad = GUTTER // 2
    slot = SLOT // 2
    atlas = Image.new("RGB", (slot * 4, slot * 4), (128, 128, 255))
    for index, joints in enumerate(JOINTS):
        # Extend strokes across the repeat before blurring so the derivative wraps at the join.
        height = Image.new("L", (size * 3, size * 3), 220)
        draw = ImageDraw.Draw(height)
        # Hearth brick and bedrock have fine, shallow seams visible against broad flat faces.
        joint_level, joint_width = {2: (178, 3), 9: (173, 3)}.get(index, (145, 4))
        for col in range(3):
            for row in range(3):
                def point(x: float, y: float) -> tuple[float, float]:
                    return (col + x / 100) * size, (row + y / 100) * size

                for path in joints:
                    draw.line([point(x, y) for x, y in path], fill=joint_level, width=joint_width, joint="curve")
                if index == 8:
                    for y in GRATE_ROWS:
                        for left, right in GRATE_COLUMNS:
                            draw.rounded_rectangle([point(left, y - .85), point(right, y + .85)], radius=2, fill=106)
        height = height.filter(ImageFilter.GaussianBlur(1.7))
        px = height.load()
        slopes = bytearray()
        for y in range(size - pad, 2 * size + pad):
            for x in range(size - pad, 2 * size + pad):
                sx = px[x - 1, y] - px[x + 1, y]
                sy = px[x, y - 1] - px[x, y + 1]
                slopes.extend((max(0, min(255, 128 + sx * 2)), max(0, min(255, 128 + sy * 2)), 255))
        atlas.paste(Image.frombytes("RGB", (slot, slot), bytes(slopes)), (index % 4 * slot, index // 4 * slot))
    return atlas


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("sheet", type=Path)
    parser.add_argument("bedrock", type=Path)
    parser.add_argument("walls", type=Path)
    args = parser.parse_args()
    floor_finishes(args.sheet, args.bedrock, args.walls).save(FOLDER / "floor-finishes.webp", quality=88, method=6)
    floor_relief().save(FOLDER / "floor-relief.webp", lossless=True, method=6)
