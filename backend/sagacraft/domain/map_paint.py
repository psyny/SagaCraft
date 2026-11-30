"""The map painter (plans 47 to 50): a map painted on its tiles in layers, bottom to top: terrain (grounds, water),
routes (roads and rivers joining tiles), boundaries (walls, cliffs: on the edges between tiles), scenery (forests,
mountains, settlements painted on tiles), environmental effects (fireflies, mist, embers... on tiles) and features
(unique things on a tile). Pure rules (no database, no HTTP).

What can be painted, and how each style draws it, is data: `map_painter/styles/<style>/` (style.json; terrain, routes,
scenery and features JSON, sprites and material textures), see docs/concepts/map-painter-art.md. This module loads the default style's
types (the catalogue, checked on every command) and keeps the paintings.

A layer's painting (`layer["paint"]`):
    {"palette": [{"type", "colors": [a, b, c], "per_tile"?, "width"?}],  # at most 255 entries: a type in its three
                                                         # colours (scenery at a density, a route at a width: plan 56)
     "tiles": RLE, "scenery": RLE, "effects": RLE,       # per tile: its terrain's / scenery's / effect's palette index + 1
     "bounds_0", "bounds_1", "bounds_2": RLE,            # per tile: the boundary's palette index + 1 on its own edges
     "bound_sides": RLE,                                 # per tile: bits per own edge, the neighbour's side is high
     "roads": RLE, "road_kinds": RLE,                    # per tile: road connections (bits), its road's index + 1
     "rivers": RLE, "river_kinds": RLE, "river_out": RLE,  # rivers: connections, kind, the directions it flows out
     "features": [{"id", "type", "tile": [c, r], "size", "variant", "colors", "name", "hidden",
                   "angle"?, "flip"?, "offset"?}]}
A feature (plan 78): its size 0.25 to 4 times its type's height; `angle` degrees clockwise (kept when not 0); `flip`
mirrored (kept when true); `offset` [dx, dy] from its tile's centre in tile sizes (kept when not 0: its tile is the one
it stands on, players see it with that tile). Its name is the DM's (no longer edited: plan 78 dropped the list).
A map's settings (`data["painter"]`): {"style", "kind": world|local, "animated", "theme"} (plan 72: the theme its
painter tools show; themes only filter what's offered, never what's painted). Plan 47's paintings ("objects",
forests and mountains as terrain) are read into this once (`normalize_paint`).

RLE: base64 of runs over the tiles, row by row (painted maps are big areas of one thing): the run's length - 1 in 7-bit
groups, low first (the high bit set on all but the last), then the value.
Connections: a bit per direction from the tile. Square grids, 8: E, SE, S, SW, W, NW, N, NE. Hex grids (odd rows
shifted right), 6: E, SE, SW, W, NW, NE. A connection is kept on both tiles; a river's "out" bit says it flows that way.
Edges (plan 50: boundaries): every edge between two neighbouring tiles is kept on one of them, its **own edges**: square
grids east and south (diagonal neighbours share no edge), hex grids east, south-east and south-west (`own_edges`).
Density and width (plan 56), part of what an entry is: scenery's `per_tile`, how many of its sprites stand on a tile
(its category's `per_tile` at most: the tool's 100%; none: the type's own count); a route's `width`, times the type's
own (1, the default, isn't kept; the tool's 100% is 4).
"""
from __future__ import annotations

import base64
import hashlib
import json
import random
import re
from pathlib import Path
from typing import Any

ASSETS = Path(__file__).resolve().parent.parent / "map_painter"
STYLES_DIR = ASSETS / "styles"
DEFAULT_STYLE = "storybook"
STYLES = tuple(sorted(d.name for d in STYLES_DIR.iterdir() if (d / "style.json").is_file()))
PUBLIC_STYLES = tuple(style for style in STYLES
                      if not json.loads((STYLES_DIR / style / "style.json").read_text(encoding="utf-8")).get("wip"))
KINDS = ("world", "local")
THEMES_FILE = ASSETS / "themes.json"  # plan 72: Fantasy, Modern, Future (the first is the default)


def themes() -> list[dict]:
    """The painter's themes, in order: [{"key", "name"}] (shared by every style)."""
    return json.loads(THEMES_FILE.read_text(encoding="utf-8"))["themes"]


THEME_KEYS = tuple(t["key"] for t in themes())
DEFAULT_SETTINGS = {"style": DEFAULT_STYLE, "kind": "world", "animated": False, "theme": THEME_KEYS[0]}
MAX_PALETTE = 255
MAX_FEATURES = 500
FEATURE_SIZES = (0.25, 4.0)  # plan 78: times the type's height (were whole tiles, 1 to 4)
MAX_FEATURE_OFFSET = 0.75  # from its tile's centre, in tile sizes
MAX_FEATURES_AT_ONCE = 100  # paint.features.add
WIDTH = (0.2, 4.0)  # a road's or river's width (plan 56), times the type's own
DEFAULT_PER_TILE = 100  # a scenery category's most sprites a tile, unless its JSON says (plan 56)
LAYER_FILES = {"terrain": "terrain.json", "routes": "routes.json", "boundaries": "boundaries.json", "scenery": "scenery.json",
               "effects": "effects.json", "features": "features.json"}
# a painting layer painted on tiles: its channel, its types' kind
TILE_LAYERS = {"terrain": ("tiles", "terrain"), "scenery": ("scenery", "scenery"), "effects": ("effects", "effect")}
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class PaintError(ValueError):
    pass


# -- the styles and the catalogue ---------------------------------------------------------------------------------


_PACKS: dict[str, tuple[tuple[float, float, str], dict]] = {}


def available_styles(*, development: bool) -> tuple[str, ...]:
    return STYLES if development else PUBLIC_STYLES


def style_pack(style: str) -> dict:
    """A style as the browser gets it (one JSON): its settings, per layer its categories and types with their art, and
    its sprites and material textures. Types have keys, kinds, layers, categories, names, brush colours and art.
    Read again when a file of the style changes (art can be edited live)."""
    if style not in STYLES:
        raise PaintError("Unknown map painting style")
    folder = STYLES_DIR / style
    fallback = style_pack(DEFAULT_STYLE) if style not in PUBLIC_STYLES and style != DEFAULT_STYLE else None
    stamp = (max(f.stat().st_mtime for f in folder.rglob("*") if f.is_file()), THEMES_FILE.stat().st_mtime,
             fallback["version"] if fallback else "")
    cached = _PACKS.get(style)
    if cached and cached[0] == stamp:
        return cached[1]
    pack = {"style": json.loads((folder / "style.json").read_text(encoding="utf-8")), "themes": themes(),
            "categories": [], "types": [], "sprites": {}}
    local_file = folder / "local-art.json"
    local_art = json.loads(local_file.read_text(encoding="utf-8")) if local_file.is_file() else {}
    for layer, file in LAYER_FILES.items():
        data = json.loads((folder / file).read_text(encoding="utf-8"))
        additions_folder = folder / "additions"
        extras = [additions_folder / file, *sorted(additions_folder.glob(f"*/{file}"))]
        for source in (path for path in extras if path.is_file()):
            additions = json.loads(source.read_text(encoding="utf-8"))
            data["categories"].extend(additions["categories"])
            data["types"].extend(additions["types"])
        categories = [{**c, "layer": layer} for c in data["categories"]]
        pack["categories"] += categories
        default_kind = {"terrain": "terrain", "scenery": "scenery", "boundaries": "boundary", "effects": "effect",
                        "features": "feature"}.get(layer)
        for t in data["types"]:
            # its themes (plan 72): its own, else its category's, else every theme
            category = next((c for c in categories if c["key"] == t.get("category")), {})
            entry = {**t, "kind": t.get("kind", default_kind), "layer": layer,
                     "themes": list(t.get("themes") or category.get("themes") or THEME_KEYS),
                     "map_kinds": list(t.get("map_kinds") or category.get("map_kinds") or KINDS)}
            if local := local_art.get(t["key"]):
                entry["local_art"] = local
            pack["types"].append(entry)
    for svg in sorted((folder / "sprites").glob("*.svg")):
        pack["sprites"][svg.stem] = svg.read_text(encoding="utf-8")
    painted = folder / "painted"
    manifest = painted / "sprites.json"
    if manifest.is_file():
        pack["painted_sprites"] = {}
        for name, meta in json.loads(manifest.read_text(encoding="utf-8")).items():
            if not re.fullmatch(r"[a-z0-9-]+", name):
                raise ValueError(f"Invalid painted sprite name in {style}: {name}")
            pack["painted_sprites"][name] = {**meta, "image": _webp_url(painted / f"{name}.webp"),
                                             "roles": _webp_url(painted / f"{name}-roles.webp")}
    ground_detail = folder / "ground-detail.webp"
    if ground_detail.is_file():
        pack["ground_detail"] = _webp_url(ground_detail)
    if fallback:
        _fill_wip_pack(pack, fallback)
    pack["version"] = hashlib.sha1(json.dumps(pack, sort_keys=True).encode("utf-8")).hexdigest()[:16]
    _PACKS[style] = (stamp, pack)
    return pack


def _webp_url(path: Path) -> str:
    return "data:image/webp;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def sprites_used(pack: dict) -> set[str]:
    """Every sprite a style's types name (their art: scenery layers, walls' towers and gates, features' parts)."""
    out: set[str] = set()
    for t in pack["types"]:
        for art in (t.get("art"), t.get("local_art")):
            if not art:
                continue
            for layer in art.get("layers") or []:
                out.update(layer.get("sprites") or [])
            out.update((art.get(part) or {}).get("sprite") for part in ("corner", "gate", "short") if (art.get(part) or {}).get("sprite"))
            for variant in art.get("variants") or []:
                for part in variant:
                    out.add(part["sprite"])
                    out.update(part.get("frames") or [])
    return out


def _fill_wip_pack(pack: dict, fallback: dict) -> None:
    """Let previews draw brushes from Storybook until the preview style has their own art."""
    canonical = {t["key"]: t for t in fallback["types"]}
    for t in pack["types"]:
        if source := canonical.get(t["key"]):
            t.update(themes=source["themes"], map_kinds=source["map_kinds"])
            if "local_art" in source:
                t.setdefault("local_art", source["local_art"])
    for group, identity in (("categories", ("layer", "key")), ("types", ("key",))):
        present = {tuple(item[field] for field in identity) for item in pack[group]}
        pack[group].extend(item for item in fallback[group] if tuple(item[field] for field in identity) not in present)
    names = pack["sprites"].keys() | pack.get("painted_sprites", {}).keys()
    for name in sprites_used(pack) - names:
        if name in fallback["sprites"]:
            pack["sprites"][name] = fallback["sprites"][name]
        elif name in fallback.get("painted_sprites", {}):
            pack.setdefault("painted_sprites", {})[name] = fallback["painted_sprites"][name]


def own_per_tile(art: dict) -> float:
    """How many sprites a scenery type stands on a (square) tile when painted at its own density (plan 56): its art's
    `per_tile`, else its layers' (each `keep` over its spacing's area)."""
    if art.get("per_tile"):
        return float(art["per_tile"])
    total = 0.0
    for layer in art.get("layers") or []:
        sx, sy = layer["spacing"] if isinstance(layer["spacing"], list) else (layer["spacing"], layer["spacing"])
        total += layer["keep"] / (max(0.05, sx) * max(0.05, sy))
    return total


def _catalogue() -> dict[str, dict]:
    out = {}
    pack = style_pack(DEFAULT_STYLE)
    most = {c["key"]: float(c.get("per_tile") or DEFAULT_PER_TILE) for c in pack["categories"] if c["layer"] == "scenery"}
    for t in pack["types"]:
        entry = {k: t[k] for k in ("key", "kind", "category", "name", "roles", "colors", "themes", "map_kinds")}
        if t["kind"] == "feature":
            entry["size"] = int(t.get("size", 1))
            entry["variants"] = len(t["art"]["variants"])
        if t["kind"] == "scenery":  # its own count a tile, its category's most (plan 56: the Density tray's 100%)
            entry["per_tile"] = round(own_per_tile(t["art"]), 1)
            entry["most"] = most.get(t["category"], DEFAULT_PER_TILE)
        out[t["key"]] = entry
    return out


CATALOGUE: dict[str, dict] = _catalogue()
_CATALOGUE_VERSION = style_pack(DEFAULT_STYLE)["version"]


def _fresh() -> dict[str, dict]:
    """The catalogue, read again when the default style's files change: a type added to its JSON can be painted at
    once, as the browser already offers it (the style is re-read live; the server restarts only for code)."""
    global _CATALOGUE_VERSION
    version = style_pack(DEFAULT_STYLE)["version"]
    if version != _CATALOGUE_VERSION:
        fresh = _catalogue()
        CATALOGUE.clear()
        CATALOGUE.update(fresh)
        _CATALOGUE_VERSION = version
    return CATALOGUE


def catalogue() -> dict:
    """What can be painted (the default style's types, without their art)."""
    pack = style_pack(DEFAULT_STYLE)
    return {"categories": pack["categories"], "types": list(_fresh().values())}


def _type(key: Any, kind: str | tuple[str, ...]) -> dict:
    entry = _fresh().get(str(key))
    kinds = (kind,) if isinstance(kind, str) else kind
    if entry is None or entry["kind"] not in kinds:
        raise PaintError("Unknown painting type")
    return entry


def _colors(raw: Any, entry: dict) -> list[str]:
    """Three colours: the ones given (valid #rrggbb), else the type's own."""
    given = list(raw) if isinstance(raw, (list, tuple)) else []
    out = []
    for i in range(3):
        value = given[i] if i < len(given) else None
        if value is None:
            out.append(entry["colors"][i])
        elif isinstance(value, str) and _HEX.match(value):
            out.append(value.lower())
        else:
            raise PaintError("A colour is #rrggbb")
    return out


# -- RLE --------------------------------------------------------------------------------------------------------


def rle_encode(values: bytes | bytearray) -> str:
    out = bytearray()
    i, n = 0, len(values)
    while i < n:
        v = values[i]
        j = i + 1
        while j < n and values[j] == v:
            j += 1
        run = j - i - 1  # the run's length - 1, 7 bits a byte (high bit: more bytes follow), then the value
        while run >= 0x80:
            out.append((run & 0x7F) | 0x80)
            run >>= 7
        out += bytes((run, v))
        i = j
    # An all-zero channel is kept empty
    return "" if not any(values) else base64.b64encode(bytes(out)).decode("ascii")


def rle_decode(text: Any, count: int) -> bytearray:
    out = bytearray()
    if isinstance(text, str) and text:
        try:
            raw = base64.b64decode(text.encode("ascii"), validate=True)
        except (ValueError, UnicodeEncodeError):
            raise PaintError("A painting channel is broken") from None
        i = 0
        while i < len(raw) and len(out) < count:
            run, shift = 0, 0
            while i < len(raw) and raw[i] & 0x80:
                run |= (raw[i] & 0x7F) << shift
                shift += 7
                i += 1
            if i + 1 >= len(raw):
                break
            run |= raw[i] << shift
            out += bytes((raw[i + 1],)) * min(run + 1, count - len(out))
            i += 2
    out = out[:count]
    out += bytes(count - len(out))
    return out


BOUND_CHANNELS = ("bounds_0", "bounds_1", "bounds_2")  # per tile, its own edges' boundaries (see the top)
CHANNELS = ("tiles", "scenery", *BOUND_CHANNELS, "bound_sides", "effects", "roads", "road_kinds", "rivers", "river_kinds",
            "river_out")
ENTRY_CHANNELS = ("tiles", "scenery", *BOUND_CHANNELS, "effects", "road_kinds", "river_kinds")  # their values are palette entries


def default_paint() -> dict:
    return {"palette": [], **{c: "" for c in CHANNELS}, "features": []}


# Plan 56: types that differed only in how packed or how wide they were became one: stored ones are the type they
# became at their density (times its own count) or width (in their old default colours: its own colours)
_MERGED = {"settlement.city": ("settlement.town", "density", 2.0, ["#e0d2b4", "#b0553c", "#5d6a82"]),
           "settlement.village": ("settlement.town", "density", 0.4, ["#e6d7b6", "#9a5a36", "#6b4e2e"]),
           "river.stream": ("river.river", "width", 0.6, ["#93c3d4", "#4a7a90", "#e8f5f9"])}

# Plan 47's landmarks: what they are now (settlements and ruins are scenery on their tiles; the rest features)
_OLD_OBJECTS = {"settlement.castle": "settlement.castle", "settlement.city": "settlement.city",
                "settlement.village": "settlement.village", "settlement.house": "settlement.farms",
                "landmark.ruins": "settlement.ruins", "settlement.tower": "feature.tower"}
# Plan 47's forests and mountains were terrain: their ground now (a ground type, its first colour from theirs or None)
_OLD_GROUNDS = {"trees": ("ground.grass", 2), "mountains.hills": ("ground.grass", 2), "mountains.mountain": ("ground.rock", 2),
                "mountains.peaks": ("ground.rock", None), "mountains.volcano": ("ground.ash", None)}


def _from_plan_47(raw: dict, paint: dict, grid: dict | None) -> None:
    """Plan 47's painting into this one's layers (once: it had "objects")."""
    cols, rows = (grid["cols"], grid["rows"]) if grid else (0, 0)
    count = cols * rows
    if not count:
        paint["tiles"] = ""
        return
    tiles = rle_decode(paint["tiles"], count)
    scenery = bytearray(count)
    moved: dict[int, tuple[int, int]] = {}  # old entry -> (its scenery entry, its ground entry)
    for i, v in enumerate(tiles):
        if not v or v - 1 >= len(paint["palette"]):
            continue
        old = paint["palette"][v - 1]
        info = CATALOGUE.get(old["type"])
        if not info or info["kind"] != "scenery":
            continue
        if v not in moved:
            ground_key, from_colour = _OLD_GROUNDS.get(old["type"]) or _OLD_GROUNDS.get(old["type"].split(".")[0]) or ("ground.grass", None)
            colors = list(CATALOGUE[ground_key]["colors"])
            if from_colour is not None and len(old["colors"]) > from_colour and _HEX.match(str(old["colors"][from_colour])):
                colors[0] = old["colors"][from_colour]
            if old["type"].startswith("trees."):  # their third colour was their ground, now their trunks
                old["colors"] = [*old["colors"][:2], CATALOGUE[old["type"]]["colors"][2]]
            moved[v] = (v, _entry(paint, ground_key, colors, count) + 1)
        scenery[i], tiles[i] = moved[v]
    features = []
    for o in raw.get("objects") or []:
        if not isinstance(o, dict) or not isinstance(o.get("tile"), (list, tuple)) or len(o["tile"]) != 2:
            continue
        key = _OLD_OBJECTS.get(str(o.get("type")), str(o.get("type")).replace("landmark.", "feature."))
        info = CATALOGUE.get(key) or CATALOGUE.get(_MERGED.get(key, ("",))[0])  # (merged types: renamed below)
        c, r = int(o["tile"][0]), int(o["tile"][1])
        if not info or not _in(grid, c, r):
            continue
        if info["kind"] == "scenery":
            index = _entry(paint, key, list(info["colors"]), count) + 1
            spots = [(c, r)] + ([(c + dc, r + dr) for dc, dr in directions(grid, r)] if int(o.get("size") or 1) > 1 else [])
            for cc, rr in spots:
                if _in(grid, cc, rr):
                    scenery[rr * cols + cc] = index
        elif info["kind"] == "feature":
            colors = o.get("colors") if isinstance(o.get("colors"), list) and all(_HEX.match(str(x)) for x in o["colors"][:3]) else info["colors"]
            features.append({"id": str(o.get("id") or f"f{len(features) + 1}"), "type": key, "tile": [c, r],
                             "size": max(1, min(int(FEATURE_SIZES[1]), int(o.get("size") or info["size"]))),
                             "variant": int(o.get("variant") or 0) % info["variants"], "colors": list(colors[:3]),
                             "name": str(o.get("name") or info["name"])[:60], "hidden": bool(o.get("hidden"))})
    paint["tiles"], paint["scenery"] = rle_encode(tiles), rle_encode(scenery)
    paint["features"] = features[:MAX_FEATURES]
    prune(paint, count)


def normalize_paint(raw: Any, grid: dict | None = None) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    _fresh()
    paint = default_paint()
    paint["palette"] = [{"type": str(e.get("type")), "colors": list(e.get("colors") or [])[:3], **_amounts(e),
                         **({"density": e["density"]} if _number(e.get("density")) and "per_tile" not in e else {})}
                        for e in (raw.get("palette") or []) if isinstance(e, dict)][:MAX_PALETTE]
    for e in paint["palette"]:  # plan 53: a lava lake's colours became molten, highlights, crust (the old defaults: the new)
        if e["type"] == "water.lava" and [str(c).lower() for c in e["colors"]] == _OLD_LAVA_LAKE:
            e["colors"] = list(CATALOGUE["water.lava"]["colors"])
    for c in CHANNELS:
        paint[c] = raw.get(c) if isinstance(raw.get(c), str) else ""
    if "objects" in raw and "features" not in raw:
        _from_plan_47(raw, paint, grid)
    else:
        paint["features"] = [dict(f) for f in (raw.get("features") or []) if isinstance(f, dict)][:MAX_FEATURES]
        if grid and any(f.get("type") in _TO_SCENERY for f in paint["features"]):
            _features_to_scenery(paint, grid)
    if grid and "bounds_0" not in raw:
        if "bounds" in raw:  # plan 49 painted boundaries on tiles: they stood on the painted areas' outer edges
            if isinstance(raw["bounds"], str) and raw["bounds"]:
                _edges_from_areas(paint, grid, rle_decode(raw["bounds"], grid["cols"] * grid["rows"]))
        elif paint["scenery"]:
            _walls_from_plan_48(paint, grid)
    for e in paint["palette"]:
        density = e.pop("density", None)  # plan 56's first take: scenery's density, times its type's own count
        if e["type"] in _MERGED:
            key, field, amount, old_colors = _MERGED[e["type"]]
            e["type"] = key
            if field == "width":
                e.setdefault("width", amount)
            else:
                density = amount
            if [str(c).lower() for c in e["colors"]] == old_colors:
                e["colors"] = list(CATALOGUE[key]["colors"])
        info = CATALOGUE.get(e["type"])
        if density is not None and "per_tile" not in e and info and info["kind"] == "scenery":
            e["per_tile"] = min(info["most"], max(info["most"] / 100, round(density * info["per_tile"], 1)))
    return paint


# Plan 78: features that cover ground more than they stand alone are scenery, painted one a tile
_TO_SCENERY = {f"feature.local-{k}": f"scenery.local-{k}" for k in (
    "oak", "pine", "birch", "willow", "palm", "snag", "stump", "log", "boulder", "low-rock", "rock-mass",
    "barrels", "crates", "sacks", "grave", "debris")}
_TO_SCENERY.update({f"feature.future-{k}": f"scenery.future-{k}" for k in ("tree", "fans", "outcrop")})


def _features_to_scenery(paint: dict, grid: dict) -> None:
    """Saved features of a type that became scenery (plan 78): scenery on their tile, in their colours (a tile that
    has scenery keeps it); the features go."""
    cols, rows = grid["cols"], grid["rows"]
    count = cols * rows
    scenery = rle_decode(paint["scenery"], count)
    kept = []
    for f in paint["features"]:
        key = _TO_SCENERY.get(f.get("type"))
        if key is None:
            kept.append(f)
            continue
        tile = f.get("tile")
        info = CATALOGUE.get(key)
        if not info or not isinstance(tile, (list, tuple)) or len(tile) != 2 or not _in(grid, int(tile[0]), int(tile[1])):
            continue
        i = int(tile[1]) * cols + int(tile[0])
        if scenery[i]:
            continue
        colors = f.get("colors")
        valid = isinstance(colors, list) and len(colors) == 3 and all(_HEX.match(str(c)) for c in colors)
        scenery[i] = _entry(paint, key, [str(c).lower() for c in colors] if valid else list(info["colors"]), count) + 1
    paint["features"] = kept
    paint["scenery"] = rle_encode(scenery)
    prune(paint, count)


def _number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _amounts(e: dict) -> dict:
    """A stored entry's density (sprites a tile) and width, when valid (plan 56; a width of 1 isn't kept)."""
    out: dict = {}
    if _number(e.get("per_tile")) and 0 < e["per_tile"] <= 1000:
        out["per_tile"] = float(e["per_tile"])
    if _number(e.get("width")) and WIDTH[0] <= e["width"] <= WIDTH[1] and e["width"] != 1:
        out["width"] = float(e["width"])
    return out


def _per_tile(raw: Any, entry: dict) -> dict:
    """Scenery's density given with a command: sprites a tile, from a hundredth of its category's most to its most, by
    tenths ({}: none given, the type's own)."""
    if raw is None:
        return {}
    most = entry["most"]
    if not _number(raw) or not most / 100 - 1e-9 <= raw <= most + 1e-9:
        raise PaintError(f"A density is {most / 100:g} to {most:g} a tile")
    return {"per_tile": round(float(raw), 1)}


def _width(raw: Any) -> dict:
    """A route's width given with a command: times the type's own, by hundredths ({}: the type's own)."""
    if raw is None:
        return {}
    if not _number(raw) or not WIDTH[0] <= raw <= WIDTH[1]:
        raise PaintError(f"A width is {WIDTH[0]:g} to {WIDTH[1]:g} times the type's own")
    v = round(float(raw), 2)
    return {} if v == 1 else {"width": v}


_OLD_LAVA_LAKE = ["#ff8a2a", "#3a2420", "#2a1a16"]  # plan 49's lava lake: molten, crust, shoreline

# Plan 48's walled scenery drew its own walls; plan 49's walls are boundaries
_OLD_WALLS = {"settlement.castle": "wall.castle", "settlement.keep": "wall.castle", "settlement.ruins": "wall.ruined"}


def _walls_from_plan_48(paint: dict, grid: dict) -> None:
    count = grid["cols"] * grid["rows"]
    scenery = rle_decode(paint["scenery"], count)
    areas = bytearray(count)
    walls: dict[int, int] = {}
    for i, v in enumerate(scenery):
        if not v or v - 1 >= len(paint["palette"]):
            continue
        key = _OLD_WALLS.get(paint["palette"][v - 1]["type"])
        if key is None or key not in CATALOGUE:
            continue
        if v not in walls:
            walls[v] = _entry(paint, key, list(CATALOGUE[key]["colors"]), count) + 1
        areas[i] = walls[v]
    if walls:
        _edges_from_areas(paint, grid, areas)


def _edges_from_areas(paint: dict, grid: dict, areas: bytearray) -> None:
    """Boundaries painted on tiles (plan 49) onto the edges they stood on: each painted area's outer edges (between two
    areas, the first tile's); a cliff's painted side is its high ground."""
    cols = grid["cols"]
    bounds = [bytearray(len(areas)) for _ in BOUND_CHANNELS]
    sides = bytearray(len(areas))
    for i, e in enumerate(areas):
        if not e:
            continue
        c, r = i % cols, i // cols
        for d, (dc, dr) in enumerate(directions(grid, r)):
            if not _in(grid, c + dc, r + dr):
                continue
            j = (r + dr) * cols + c + dc
            if areas[j] == e or (areas[j] and j < i):
                continue
            slot = edge_slot(grid, c, r, d)
            if slot is None:
                continue
            at, k, mine = slot
            bounds[k][at] = e
            if not mine:
                sides[at] |= 1 << k
    for k, channel in enumerate(BOUND_CHANNELS):
        paint[channel] = rle_encode(bounds[k])
    paint["bound_sides"] = rle_encode(sides)


def normalize_settings(raw: Any) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    return {"style": raw.get("style") if raw.get("style") in STYLES else DEFAULT_STYLE,
            "kind": raw.get("kind") if raw.get("kind") in KINDS else "world",
            "animated": bool(raw.get("animated")),
            "theme": raw.get("theme") if raw.get("theme") in THEME_KEYS else THEME_KEYS[0]}


def shown_settings(saved: dict, *, development: bool) -> dict:
    if saved["style"] in available_styles(development=development):
        return saved
    return {**saved, "style": DEFAULT_STYLE}


def set_settings(settings: dict, changes: Any, *, development: bool = False) -> None:
    if not isinstance(changes, dict):
        raise PaintError("changes must be an object")
    for key, value in changes.items():
        if key == "style":
            if value not in available_styles(development=development):
                raise PaintError("Unknown map painting style")
            settings["style"] = value
        elif key == "kind":
            if value not in KINDS:
                raise PaintError("Unknown map type")
            settings["kind"] = value
        elif key == "animated":
            settings["animated"] = bool(value)
        elif key == "theme":
            if value not in THEME_KEYS:
                raise PaintError("Unknown map painting theme")
            settings["theme"] = value
        else:
            raise PaintError(f"Unknown map painting setting '{key}'")


def is_empty(paint: dict) -> bool:
    return not paint.get("features") and not any(paint.get(c) for c in CHANNELS)


# -- the palette --------------------------------------------------------------------------------------------------


def _entry(paint: dict, type_key: str, colors: list[str], count: int, amounts: dict | None = None) -> int:
    """The palette index of a type in these colours (at this density or width: plan 56), added if new."""
    amounts = amounts or {}
    for i, e in enumerate(paint["palette"]):
        if e["type"] == type_key and e["colors"] == colors and _amounts(e) == amounts:
            return i
    if len(paint["palette"]) >= MAX_PALETTE:
        prune(paint, count)
        if len(paint["palette"]) >= MAX_PALETTE:
            raise PaintError(f"At most {MAX_PALETTE} kinds of painting on a layer")
    paint["palette"].append({"type": type_key, "colors": colors, **amounts})
    return len(paint["palette"]) - 1


def prune(paint: dict, count: int) -> None:
    """Drops the palette entries nothing uses (the channels' indexes follow)."""
    channels = {c: rle_decode(paint[c], count) for c in ENTRY_CHANNELS}
    used = {v for values in channels.values() for v in values if v}
    keep = [i for i in range(len(paint["palette"])) if i + 1 in used]
    if len(keep) == len(paint["palette"]):
        return
    remap = {old + 1: new + 1 for new, old in enumerate(keep)}
    paint["palette"] = [paint["palette"][i] for i in keep]
    for c, values in channels.items():
        paint[c] = rle_encode(bytes(remap.get(v, 0) for v in values))


# -- geometry: directions -----------------------------------------------------------------------------------------

SQUARE_DIRS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]


def hex_dirs(row: int) -> list[tuple[int, int]]:
    s = row % 2  # odd rows sit half a tile right
    return [(1, 0), (s, 1), (s - 1, 1), (-1, 0), (s - 1, -1), (s, -1)]


def directions(grid: dict, row: int) -> list[tuple[int, int]]:
    return hex_dirs(row) if grid["type"] == "hex" else SQUARE_DIRS


def direction(grid: dict, a: tuple[int, int], b: tuple[int, int]) -> int | None:
    """The direction from tile a to its neighbour b (None: not neighbours)."""
    offset = (b[0] - a[0], b[1] - a[1])
    dirs = directions(grid, a[1])
    return dirs.index(offset) if offset in dirs else None


def _in(grid: dict, c: int, r: int) -> bool:
    return 0 <= c < grid["cols"] and 0 <= r < grid["rows"]


def own_edges(grid: dict) -> list[int]:
    """The directions of a tile's own edges (each edge is kept on one of its two tiles): square E, S; hex E, SE, SW."""
    return [0, 1, 2] if grid["type"] == "hex" else [0, 2]


def edge_slot(grid: dict, c: int, r: int, d: int) -> tuple[int, int, bool] | None:
    """Where the edge between tile (c, r) and its neighbour in direction d is kept: (that tile's index, which of its own
    edges, whether it's (c, r)). None: no edge there (off the grid; a square grid's diagonal)."""
    dirs = directions(grid, r)
    if not 0 <= d < len(dirs) or not _in(grid, c, r):
        return None
    nc, nr = c + dirs[d][0], r + dirs[d][1]
    if not _in(grid, nc, nr):
        return None
    own = own_edges(grid)
    if d in own:
        return r * grid["cols"] + c, own.index(d), True
    back = (d + len(dirs) // 2) % len(dirs)
    if back in own:
        return nr * grid["cols"] + nc, own.index(back), False
    return None


def _edges(grid: dict, raw: Any, limit: int = 4000) -> list[tuple[int, int, bool]]:
    """Edges given as [column, row, direction] (to the neighbour), as where they're kept; ones not on the grid skipped."""
    if not isinstance(raw, list) or len(raw) > limit:
        raise PaintError("edges must be a list")
    out = []
    for e in raw:
        if not isinstance(e, (list, tuple)) or len(e) != 3 or any(isinstance(v, bool) or not isinstance(v, int) for v in e):
            raise PaintError("An edge is [column, row, direction]")
        slot = edge_slot(grid, e[0], e[1], e[2])
        if slot is not None:
            out.append(slot)
    return out


def _tiles(grid: dict, raw: Any, limit: int = 40000) -> list[tuple[int, int]]:
    if not isinstance(raw, list) or len(raw) > limit:
        raise PaintError("tiles must be a list")
    out = []
    for t in raw:
        if not isinstance(t, (list, tuple)) or len(t) != 2:
            raise PaintError("A tile is [column, row]")
        c, r = int(t[0]), int(t[1])
        if _in(grid, c, r):
            out.append((c, r))
    return out


# -- painting -----------------------------------------------------------------------------------------------------


def paint_tiles(paint: dict, grid: dict, type_key: Any, colors: Any, tiles: Any, layer: str = "terrain",
                per_tile: Any = None) -> None:
    """Terrain (or scenery, effects) on tiles; no type erases it. Scenery has a density (plan 56: sprites a tile)."""
    if layer not in TILE_LAYERS:
        raise PaintError("Unknown painting layer")
    channel, kind = TILE_LAYERS[layer]
    count = grid["cols"] * grid["rows"]
    values = rle_decode(paint[channel], count)
    if type_key is None:
        index = 0
    else:
        entry = _type(type_key, kind)
        amounts = _per_tile(per_tile, entry) if layer == "scenery" else {}
        index = _entry(paint, entry["key"], _colors(colors, entry), count, amounts) + 1
    for c, r in _tiles(grid, tiles):
        values[r * grid["cols"] + c] = index
    paint[channel] = rle_encode(values)
    prune(paint, count)


def paint_edges(paint: dict, grid: dict, type_key: Any, colors: Any, edges: Any) -> None:
    """A boundary on edges between tiles (one per edge); no type erases them. A new boundary on an edge has the edge's
    first tile as its high side (a cliff faces the viewer); one painted again keeps its side."""
    count = grid["cols"] * grid["rows"]
    bounds = [rle_decode(paint[c], count) for c in BOUND_CHANNELS]
    sides = rle_decode(paint["bound_sides"], count)
    index = 0
    if type_key is not None:
        entry = _type(type_key, "boundary")
        index = _entry(paint, entry["key"], _colors(colors, entry), count) + 1
    for at, k, _mine in _edges(grid, edges):
        if bounds[k][at] != index:
            sides[at] &= ~(1 << k) & 0xFF
        bounds[k][at] = index
    for k, channel in enumerate(BOUND_CHANNELS):
        paint[channel] = rle_encode(bounds[k])
    paint["bound_sides"] = rle_encode(sides)
    prune(paint, count)


def turn_edges(paint: dict, grid: dict, edges: Any) -> None:
    """Boundaries on these edges turned the other way (a cliff's high side: the other tile)."""
    count = grid["cols"] * grid["rows"]
    bounds = [rle_decode(paint[c], count) for c in BOUND_CHANNELS]
    sides = rle_decode(paint["bound_sides"], count)
    for at, k, _mine in set(_edges(grid, edges)):
        if bounds[k][at]:
            sides[at] ^= 1 << k
    paint["bound_sides"] = rle_encode(sides)


FLOWS = ("join", "a", "b")


def _flows_on(masks: bytearray, out: bytearray, i: int, j: int, d: int, full: int) -> bool | None:
    """Joining rivers (plan 52): which way a new link from tile i to its neighbour j (direction d) flows to go on as
    the rivers at its ends do: True from i to j (water arrives at i, or leaves from j), False from j to i, None when
    nothing says (no river there, or both ways)."""
    back = (d + full // 2) % full
    others = lambda t, skip: [k for k in range(full) if k != skip and masks[t] & (1 << k)]  # noqa: E731
    i_in = any(not out[i] & (1 << k) for k in others(i, d))
    i_out = any(out[i] & (1 << k) for k in others(i, d))
    j_in = any(not out[j] & (1 << k) for k in others(j, back))
    j_out = any(out[j] & (1 << k) for k in others(j, back))
    forward, backward = i_in or j_out, j_in or i_out
    return None if forward == backward else forward


def connect(paint: dict, grid: dict, channel: str, type_key: Any, colors: Any, steps: Any, erase: bool = False,
            flow: str = "join", width: Any = None) -> None:
    """Roads or rivers along tiles in order: each step to a neighbouring tile joins (or, erasing, parts) the two.
    Erasing on one tile alone removes all its connections. A river's flow (plan 52), set again when painted over: "a"
    toward the south or east (the first half of the directions), "b" the other way, "join" (the default) the way the
    rivers it joins flow, each step on its own (so a stroke from a river goes on as it does), "a" when it joins none.
    A width (plan 56) times the type's own. The stroke's first and last tiles, when a route there goes on elsewhere
    (other links than the stroke's), keep theirs (a road drawn into another doesn't change it where they meet)."""
    if channel not in ("road", "river"):
        raise PaintError("Unknown kind of way")
    if flow not in FLOWS:
        raise PaintError("A river flows a, b or join")
    count = grid["cols"] * grid["rows"]
    masks = rle_decode(paint[f"{channel}s"], count)
    kinds = rle_decode(paint[f"{channel}_kinds"], count)
    out = rle_decode(paint["river_out"], count) if channel == "river" else None
    tiles = _tiles(grid, steps, 2000)
    index = 0
    if not erase:
        entry = _type(type_key, channel)
        index = _entry(paint, entry["key"], _colors(colors, entry), count, _width(width)) + 1
    full = len(directions(grid, 0))
    opposite = lambda d: (d + full // 2) % full  # noqa: E731

    def cell(t: tuple[int, int]) -> int:
        return t[1] * grid["cols"] + t[0]

    kept: set[int] = set()  # the stroke's ends on a route going on elsewhere: they keep their kind
    if not erase and len(tiles) > 1:
        for end, nxt in ((tiles[0], tiles[1]), (tiles[-1], tiles[-2])):
            d = direction(grid, end, nxt)
            if d is not None and kinds[cell(end)] and masks[cell(end)] & ~(1 << d) & 0xFF:
                kept.add(cell(end))

    if erase and len(tiles) == 1:
        i = cell(tiles[0])
        for d, (dc, dr) in enumerate(directions(grid, tiles[0][1])):  # its neighbours forget it too
            n = (tiles[0][0] + dc, tiles[0][1] + dr)
            if masks[i] & (1 << d) and _in(grid, *n):
                j = cell(n)
                masks[j] &= ~(1 << opposite(d)) & 0xFF
                if out is not None:
                    out[j] &= ~(1 << opposite(d)) & 0xFF
                if not masks[j]:
                    kinds[j] = 0
        masks[i], kinds[i] = 0, 0
        if out is not None:
            out[i] = 0
    for a, b in zip(tiles, tiles[1:]):
        d = direction(grid, a, b)
        if d is None:
            continue
        i, j = cell(a), cell(b)
        if erase:
            masks[i] &= ~(1 << d) & 0xFF
            masks[j] &= ~(1 << opposite(d)) & 0xFF
            if out is not None:
                out[i] &= ~(1 << d) & 0xFF
                out[j] &= ~(1 << opposite(d)) & 0xFF
            for k in (i, j):
                if not masks[k]:
                    kinds[k] = 0
        else:
            masks[i] |= 1 << d
            masks[j] |= 1 << opposite(d)
            for k in (i, j):
                if k not in kept:
                    kinds[k] = index
            if out is not None:
                joined = _flows_on(masks, out, i, j, d, full) if flow == "join" else None
                forward = joined if joined is not None else (d < full // 2) == (flow != "b")
                if forward:
                    out[i] |= 1 << d
                    out[j] &= ~(1 << opposite(d)) & 0xFF
                else:
                    out[j] |= 1 << opposite(d)
                    out[i] &= ~(1 << d) & 0xFF
    paint[f"{channel}s"] = rle_encode(masks)
    paint[f"{channel}_kinds"] = rle_encode(kinds)
    if out is not None:
        paint["river_out"] = rle_encode(out)
    prune(paint, count)


def clear_connections(paint: dict, count: int) -> None:
    """Directions mean another thing on another kind of grid: roads, rivers and boundaries (on edges) go."""
    for c in ("roads", "road_kinds", "rivers", "river_kinds", "river_out", *BOUND_CHANNELS, "bound_sides"):
        paint[c] = ""
    prune(paint, count)


def _feature_size(raw: Any) -> float:
    if not _number(raw) or not FEATURE_SIZES[0] <= raw <= FEATURE_SIZES[1]:
        raise PaintError(f"A feature's size is {FEATURE_SIZES[0]:g} to {FEATURE_SIZES[1]:g} times its type's")
    return round(float(raw), 2)


def _feature_offset(raw: Any) -> list[float]:
    if not isinstance(raw, (list, tuple)) or len(raw) != 2 or not all(_number(v) and abs(v) <= MAX_FEATURE_OFFSET for v in raw):
        raise PaintError(f"A feature stands at most {MAX_FEATURE_OFFSET:g} tiles from its tile's centre")
    return [round(float(raw[0]), 3), round(float(raw[1]), 3)]


def save_feature(paint: dict, grid: dict, raw: Any, new_id: str) -> dict:
    """A feature placed (no id) or changed (its id and what changes): type, tile, offset, size, angle, flip, look
    (`variant`), colours, hidden, name."""
    if not isinstance(raw, dict):
        raise PaintError("A feature is an object")
    features = paint["features"]
    existing = next((f for f in features if f["id"] == raw.get("id")), None) if raw.get("id") else None
    if existing is None and len(features) >= MAX_FEATURES:
        raise PaintError(f"At most {MAX_FEATURES} features on a layer")
    entry = _type(raw.get("type", existing["type"] if existing else None), "feature")
    base = existing or {"id": new_id, "type": entry["key"], "tile": [0, 0], "size": entry["size"],
                        "variant": random.randrange(entry["variants"]), "colors": list(entry["colors"]), "name": entry["name"]}
    tile = raw.get("tile", base["tile"])
    if (not isinstance(tile, (list, tuple)) or len(tile) != 2 or not all(_number(v) and int(v) == v for v in tile)
            or not _in(grid, int(tile[0]), int(tile[1]))):
        raise PaintError("That tile isn't on the grid")
    size = _feature_size(raw.get("size", base["size"]))
    variant = raw.get("variant", base["variant"])
    if isinstance(variant, bool) or not isinstance(variant, int):
        raise PaintError("A feature's look is a number")
    angle = raw.get("angle", base.get("angle", 0))
    if not _number(angle):
        raise PaintError("A feature's turn is in degrees")
    angle = round(float(angle) % 360, 1) % 360
    offset = _feature_offset(raw.get("offset", base.get("offset", [0, 0])))
    feature = {k: v for k, v in base.items() if k not in ("angle", "flip", "offset")}
    feature.update({"type": entry["key"], "tile": [int(tile[0]), int(tile[1])], "size": size,
                    "variant": variant % entry["variants"], "colors": _colors(raw.get("colors", base["colors"]), entry),
                    "name": str(raw.get("name", base["name"]) or entry["name"]).strip()[:60],
                    "hidden": bool(raw.get("hidden", base.get("hidden", False)))})
    if angle:
        feature["angle"] = angle
    if bool(raw.get("flip", base.get("flip", False))):
        feature["flip"] = True
    if offset != [0, 0]:
        feature["offset"] = offset
    if existing is None:
        features.append(feature)
    else:
        features[features.index(existing)] = feature
    return feature


def add_features(paint: dict, grid: dict, raws: Any, new_id) -> list[dict]:
    """Several features placed at once (plan 78: a click or a drag of the Features tool's Paint; one undo step).
    `new_id()` gives each its id. All or none: a bad one leaves the painting as it was."""
    if not isinstance(raws, list) or not raws:
        raise PaintError("features must be a list of features")
    if len(raws) > MAX_FEATURES_AT_ONCE:
        raise PaintError(f"At most {MAX_FEATURES_AT_ONCE} features at once")
    if len(paint["features"]) + len(raws) > MAX_FEATURES:
        raise PaintError(f"At most {MAX_FEATURES} features on a layer")
    before = list(paint["features"])
    try:
        return [save_feature(paint, grid, {k: v for k, v in raw.items() if k != "id"} if isinstance(raw, dict) else raw, new_id())
                for raw in raws]
    except PaintError:
        paint["features"] = before
        raise


def delete_feature(paint: dict, feature_id: Any = None, ids: Any = None) -> None:
    """Features taken away: one (`feature_id`) or several (`ids`, plan 78: the Erase tool's stroke)."""
    gone = {str(i) for i in ids} if isinstance(ids, list) else set()
    if feature_id is not None:
        gone.add(str(feature_id))
    paint["features"] = [f for f in paint["features"] if f["id"] not in gone]


# -- the grid changes ---------------------------------------------------------------------------------------------


def resize(paint: dict, old_cols: int, old_rows: int, cols: int, rows: int) -> None:
    """New columns and rows: every channel keeps its tiles from the top left (like the fog)."""
    old = old_cols * old_rows
    for c in CHANNELS:
        if not paint[c]:
            continue
        values = rle_decode(paint[c], old)
        paint[c] = rle_encode(bytes(values[r * old_cols + col] if col < old_cols and r < old_rows else 0
                                    for r in range(rows) for col in range(cols)))
    paint["features"] = [f for f in paint["features"] if f["tile"][0] < cols and f["tile"][1] < rows]
    prune(paint, cols * rows)


# -- per viewer ---------------------------------------------------------------------------------------------------


def merge(paints: list[dict], count: int) -> dict:
    """Layers' paintings seen together (bottom first): where an upper layer painted a tile (terrain, scenery, a road,
    a river) or an edge (a boundary), it wins; their palettes join; every layer's features show."""
    if len(paints) == 1:
        return paints[0]
    out = default_paint()
    merged = {c: bytearray(count) for c in CHANNELS}
    for paint in paints:
        if is_empty(paint):
            continue
        remap = {i + 1: _entry(out, e["type"], e["colors"], count, _amounts(e)) + 1 for i, e in enumerate(paint["palette"])}
        values = {c: rle_decode(paint[c], count) for c in CHANNELS}
        for i in range(count):
            for c in ("tiles", "scenery", "effects"):
                if values[c][i]:
                    merged[c][i] = remap.get(values[c][i], 0)
            for k, c in enumerate(BOUND_CHANNELS):
                if values[c][i]:
                    bit = 1 << k
                    merged[c][i] = remap.get(values[c][i], 0)
                    merged["bound_sides"][i] = (merged["bound_sides"][i] & ~bit) | (values["bound_sides"][i] & bit)
            if values["roads"][i]:
                merged["roads"][i], merged["road_kinds"][i] = values["roads"][i], remap.get(values["road_kinds"][i], 0)
            if values["rivers"][i]:
                merged["rivers"][i], merged["river_kinds"][i] = values["rivers"][i], remap.get(values["river_kinds"][i], 0)
                merged["river_out"][i] = values["river_out"][i]
        out["features"] += paint["features"]
    for c in CHANNELS:
        out[c] = rle_encode(merged[c])
    return out


def render(paint: dict, grid: dict, shown: set[int] | None, admin: bool = True) -> dict | None:
    """A layer's painting as a viewer gets it (None: nothing painted). `shown`: the tiles a player may see (None: all);
    an edge's boundary shows if either of its tiles does. Hidden features and features' names are the DM's."""
    if is_empty(paint):
        return None
    count = grid["cols"] * grid["rows"]
    out: dict = {"palette": [dict(e) for e in paint["palette"]]}
    edge_channels = (*BOUND_CHANNELS, "bound_sides")
    for c in CHANNELS:
        if shown is None or not paint[c] or c in edge_channels:
            out[c] = paint[c]
        else:
            values = rle_decode(paint[c], count)
            out[c] = rle_encode(bytes(v if i in shown else 0 for i, v in enumerate(values)))
    if shown is not None and any(paint[c] for c in BOUND_CHANNELS):
        own = own_edges(grid)
        cols = grid["cols"]
        sides = rle_decode(paint["bound_sides"], count)
        kept = bytearray(count)
        for k, c in enumerate(BOUND_CHANNELS):
            values = rle_decode(paint[c], count)
            for i, v in enumerate(values):
                if not v:
                    continue
                col, row = i % cols, i // cols
                dc, dr = directions(grid, row)[own[k]]
                if i in shown or (_in(grid, col + dc, row + dr) and (row + dr) * cols + col + dc in shown):
                    kept[i] |= sides[i] & (1 << k)
                else:
                    values[i] = 0
            out[c] = rle_encode(values)
        out["bound_sides"] = rle_encode(kept)
    cols = grid["cols"]
    out["features"] = [
        {k: v for k, v in f.items() if admin or k != "name"}
        for f in paint["features"]
        if (admin or not f.get("hidden")) and (shown is None or f["tile"][1] * cols + f["tile"][0] in shown)
    ]
    return out
