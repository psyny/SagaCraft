"""The map painter (plans 47 to 50): a map painted on its tiles in layers, bottom to top: terrain (grounds, water),
routes (roads and rivers joining tiles), boundaries (walls, cliffs: on the edges between tiles), scenery (forests,
mountains, settlements painted on tiles), environmental effects (fireflies, mist, embers... on tiles) and features
(unique things on a tile). Pure rules (no database, no HTTP).

What can be painted, and how each style draws it, is data in `map_painter/styles/<style>/`. This module validates
commands against the map's style and resolves older paintings. See docs/concepts/map-painter-art.md.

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
import copy
import hashlib
import json
import random
import re
from pathlib import Path
from typing import Any

ASSETS = Path(__file__).resolve().parent.parent / "map_painter"
STYLES_DIR = ASSETS / "styles"
DEFAULT_STYLE = "storybook"
LOCAL_STYLE = "painterly_fantasy"
LEGACY_STYLE = "storybook_legacy"
DEFAULT_STYLES = {"world": DEFAULT_STYLE, "local": LOCAL_STYLE}
STYLES = tuple(sorted(d.name for d in STYLES_DIR.iterdir() if (d / "style.json").is_file()))
_STYLE_INFO = {key: json.loads((STYLES_DIR / key / "style.json").read_text(encoding="utf-8")) for key in STYLES}
PUBLIC_STYLES = tuple(style for style in STYLES if not _STYLE_INFO[style].get("wip"))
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
LIGHT_ANIMATIONS = ("steady", "fireplace", "torch", "unstable", "siren")
LIGHT_COLORS = ["#ffd99b", "#e78e4a", "#685053"]
LEGACY_LIGHTS = {"local.lantern-light", "local.work-light", "local.neon-light", "local.area-light"}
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


def available_styles(*, development: bool, kind: str | None = None) -> tuple[str, ...]:
    styles = STYLES if development else PUBLIC_STYLES
    return tuple(style for style in styles if kind is None or _STYLE_INFO[style]["map_kind"] == kind)


def style_pack(style: str) -> dict:
    """A style as the browser gets it (one JSON): its settings, per layer its categories and types with their art, and
    its sprites and material textures. Types have keys, kinds, layers, categories, names, brush colours and art.
    Read again when a file of the style changes (art can be edited live)."""
    if style not in STYLES and style != LEGACY_STYLE:
        raise PaintError("Unknown map painting style")
    folder = STYLES_DIR / (DEFAULT_STYLE if style == LEGACY_STYLE else style)
    meta = json.loads((folder / "style.json").read_text(encoding="utf-8"))
    kind = meta["map_kind"]
    default = DEFAULT_STYLES[kind]
    fallback = style_pack(default) if meta.get("wip") and style != default else None
    legacy_features = ASSETS / "legacy-features.json"
    latest_art = max(f.stat().st_mtime for f in folder.rglob("*") if f.is_file())
    if style == LEGACY_STYLE:
        latest_art = max(latest_art, legacy_features.stat().st_mtime)
    stamp = (latest_art, THEMES_FILE.stat().st_mtime,
             fallback["version"] if fallback else "")
    cached = _PACKS.get(style)
    if cached and cached[0] == stamp:
        return cached[1]
    if style == LEGACY_STYLE:
        meta.pop("map_kind")
        meta.update(key=style, name="Storybook (legacy)")
    style_themes = [t for t in themes() if t["key"] in meta.get("themes", THEME_KEYS)]
    theme_keys = [t["key"] for t in style_themes]
    pack = {"style": meta, "themes": style_themes,
            "categories": [], "types": [], "sprites": {}}
    local_file = folder / "local-art.json"
    local_art = json.loads(local_file.read_text(encoding="utf-8")) if style == LEGACY_STYLE and local_file.is_file() else {}
    for layer, file in LAYER_FILES.items():
        data = json.loads((folder / file).read_text(encoding="utf-8"))
        additions_folder = folder / "additions"
        extras = [additions_folder / file, *sorted(additions_folder.glob(f"*/{file}"))]
        if style == LEGACY_STYLE and layer == "features":
            extras.append(legacy_features)
        for source in (path for path in extras if path.is_file()):
            additions = json.loads(source.read_text(encoding="utf-8"))
            existing = {c["key"] for c in data["categories"]}
            data["categories"].extend(c for c in additions["categories"] if c["key"] not in existing)
            data["types"].extend(additions["types"])
        categories = [{**c, "layer": layer} for c in data["categories"]]
        pack["categories"] += categories
        default_kind = {"terrain": "terrain", "scenery": "scenery", "boundaries": "boundary", "effects": "effect",
                        "features": "feature"}.get(layer)
        for t in data["types"]:
            # its themes (plan 72): its own, else its category's, else every theme
            category = next((c for c in categories if c["key"] == t.get("category")), {})
            scales = t.get("map_kinds") or category.get("map_kinds") or KINDS
            if style != LEGACY_STYLE and kind not in scales:
                continue
            entry = {**t, "kind": t.get("kind", default_kind), "layer": layer,
                     "themes": list(t.get("themes") or category.get("themes") or theme_keys),
                     "map_kinds": list(scales) if style == LEGACY_STYLE else [kind]}
            if style == LEGACY_STYLE:
                if local := local_art.get(t["key"]):
                    entry["local_art"] = local
            else:
                entry.pop("local_art", None)
            pack["types"].append(entry)
    used = sprites_used(pack) | (sprites_used(fallback) if fallback else set())
    for svg in sorted((folder / "sprites").glob("*.svg")):
        if svg.stem in used:
            pack["sprites"][svg.stem] = svg.read_text(encoding="utf-8")
    painted = folder / "painted"
    manifest = painted / "sprites.json"
    if manifest.is_file():
        pack["painted_sprites"] = {}
        for name, meta in json.loads(manifest.read_text(encoding="utf-8")).items():
            if name not in used:
                continue
            if not re.fullmatch(r"[a-z0-9-]+", name):
                raise ValueError(f"Invalid painted sprite name in {style}: {name}")
            pack["painted_sprites"][name] = {**meta, "image": _webp_url(painted / f"{name}.webp"),
                                             "roles": _webp_url(painted / f"{name}-roles.webp")}
            normal = painted / f"{name}-normal.webp"
            if normal.is_file():
                pack["painted_sprites"][name]["normal"] = _webp_url(normal)
    ground_detail = folder / "ground-detail.webp"
    if ground_detail.is_file():
        pack["ground_detail"] = _webp_url(ground_detail)
    floor_finishes = folder / "floor-finishes.webp"
    if floor_finishes.is_file():
        pack["floor_finishes"] = _webp_url(floor_finishes)
    floor_relief = folder / "floor-relief.webp"
    if floor_relief.is_file():
        pack["floor_relief"] = _webp_url(floor_relief)
    if fallback:
        _fill_wip_pack(pack, fallback)
    categories = {(t["layer"], t["category"]) for t in pack["types"]}
    pack["categories"] = [c for c in pack["categories"] if (c["layer"], c["key"]) in categories]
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


def _catalogue(pack: dict) -> dict[str, dict]:
    out = {}
    most = {c["key"]: float(c.get("per_tile") or DEFAULT_PER_TILE) for c in pack["categories"] if c["layer"] == "scenery"}
    for t in pack["types"]:
        entry = {k: t[k] for k in ("key", "kind", "category", "name", "roles", "colors", "themes", "map_kinds")}
        if t["kind"] == "feature":
            entry["size"] = int(t.get("size", 1))
            entry["variants"] = len(t["art"]["variants"])
        if t["kind"] == "boundary" and t["art"].get("barrier"):
            entry["barrier"] = t["art"]["barrier"]
        if t["kind"] == "effect":
            entry.update(toggleable=t["art"].get("toggleable", False), light=bool(t["art"].get("light")))
        if t["kind"] == "scenery":  # its own count a tile, its category's most (plan 56: the Density tray's 100%)
            entry["per_tile"] = round(own_per_tile(t["art"]), 1)
            entry["most"] = most.get(t["category"], DEFAULT_PER_TILE)
        out[t["key"]] = entry
    return out


CATALOGUE: dict[str, dict] = _catalogue(style_pack(LEGACY_STYLE))
_CATALOGUES = {LEGACY_STYLE: (style_pack(LEGACY_STYLE)["version"], CATALOGUE)}


def _fresh(style: str = LEGACY_STYLE) -> dict[str, dict]:
    """A catalog follows the same pack as the renderer, including art changes made in development."""
    pack = style_pack(style)
    version, catalog = _CATALOGUES.get(style, (None, {}))
    if version != pack["version"]:
        fresh = _catalogue(pack)
        if style == LEGACY_STYLE:
            CATALOGUE.clear()
            CATALOGUE.update(fresh)
            fresh = CATALOGUE
        _CATALOGUES[style] = (pack["version"], fresh)
        return fresh
    return catalog


def catalogue(style: str = DEFAULT_STYLE) -> dict:
    """What can be painted in this style, without the art."""
    return {"categories": style_pack(style)["categories"], "types": list(_fresh(style).values())}


def _type(key: Any, kind: str | tuple[str, ...], style: str) -> dict:
    entry = _fresh(style).get(str(key))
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
BOUND_FLAGS = ("bound_sides", "bound_open")
CHANNELS = ("tiles", "scenery", *BOUND_CHANNELS, *BOUND_FLAGS, "effects", "effects_off", "roads", "road_kinds", "rivers", "river_kinds",
            "river_out")
ENTRY_CHANNELS = ("tiles", "scenery", *BOUND_CHANNELS, "effects", "road_kinds", "river_kinds")  # their values are palette entries


def default_paint() -> dict:
    return {"palette": [], **{c: "" for c in CHANNELS}, "features": [], "lights": []}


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
    if grid and isinstance(raw.get("lights"), list):
        for light in raw["lights"]:
            if not isinstance(light, dict) or not isinstance(light.get("id"), str) or not light["id"]:
                continue
            try:
                paint["lights"].append(_light(light, grid, light["id"]))
            except PaintError:
                continue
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
    kind = raw.get("kind") if raw.get("kind") in KINDS else "world"
    style = raw.get("style")
    if style != LEGACY_STYLE and (style not in STYLES or _STYLE_INFO[style]["map_kind"] != kind):
        style = LEGACY_STYLE if kind == "local" else DEFAULT_STYLE
    return {"style": style, "kind": kind,
            "animated": bool(raw.get("animated")),
            "theme": raw.get("theme") if raw.get("theme") in THEME_KEYS else THEME_KEYS[0]}


def shown_settings(saved: dict, *, development: bool) -> dict:
    if saved["style"] == LEGACY_STYLE or saved["style"] in available_styles(development=development, kind=saved["kind"]):
        return saved
    return {**saved, "style": DEFAULT_STYLES[saved["kind"]]}


def set_settings(settings: dict, changes: Any, *, painted: bool = False, development: bool = False) -> None:
    if not isinstance(changes, dict) or not set(changes) <= {"style", "kind", "animated", "theme"}:
        raise PaintError("Unknown map painting settings")
    kind = changes.get("kind", settings["kind"])
    if kind not in KINDS:
        raise PaintError("Unknown map type")
    changed_kind = kind != settings["kind"]
    if changed_kind and painted:
        raise PaintError("Clear the painting on every layer before changing the map type")
    style = changes.get("style", DEFAULT_STYLES[kind] if changed_kind else settings["style"])
    if "style" in changes and style not in available_styles(development=development, kind=kind):
        raise PaintError("This painting style is unavailable for this map type")
    if style != settings["style"] and settings["style"] == LEGACY_STYLE and painted:
        raise PaintError("This map still contains legacy brushes")
    themes_for_style = _STYLE_INFO.get(style, {}).get("themes", THEME_KEYS)
    theme = changes.get("theme", settings["theme"])
    if "theme" in changes and theme not in themes_for_style:
        raise PaintError("Unknown map painting theme")
    settings.update(style=style, kind=kind, animated=bool(changes.get("animated", settings["animated"])),
                    theme=theme if theme in themes_for_style else themes_for_style[0])


def is_empty(paint: dict) -> bool:
    return not paint.get("features") and not paint.get("lights") and not any(
        paint.get(c) for c in CHANNELS if c not in ("bound_open", "effects_off"))


def migrate_map_paint(settings: dict, layers: list[dict], grid: dict) -> None:
    """Resolve saved paintings as a whole. Maps with unmatched brushes keep their original palette and channels."""
    style, kind = settings["style"], settings["kind"]
    if kind == "world":
        world = _fresh(DEFAULT_STYLE if style == LEGACY_STYLE else style)
        if any(_has_unknown_brush(layer["paint"], grid, world) for layer in layers):
            settings["style"] = LEGACY_STYLE
        elif style == LEGACY_STYLE:
            settings["style"] = DEFAULT_STYLE
        return
    if style != LOCAL_STYLE:
        blank = all(is_empty(layer["paint"]) for layer in layers)
        if blank or settings["theme"] in _STYLE_INFO[LOCAL_STYLE].get("themes", THEME_KEYS):
            replacements = _upgrade_local_layers(layers, grid)
            if replacements is not None:
                for layer, paint in zip(layers, replacements):
                    layer["paint"] = paint
                settings["style"] = LOCAL_STYLE
        if settings["style"] != LOCAL_STYLE:
            settings["style"] = LEGACY_STYLE
    if settings["style"] == LOCAL_STYLE:
        for layer in layers:
            _migrate_lights(layer["paint"], grid, layer["id"])


def _migrate_lights(paint: dict, grid: dict, layer_id: str) -> None:
    if not paint["effects"]:
        return
    entries = {index: entry for index, entry in enumerate(paint["palette"], 1) if entry["type"] in LEGACY_LIGHTS}
    if not entries:
        return
    brushes = {t["key"]: t for t in style_pack(LOCAL_STYLE)["types"] if t["key"] in LEGACY_LIGHTS}
    cols, rows = grid["cols"], grid["rows"]
    effects = rle_decode(paint["effects"], cols * rows)
    off = rle_decode(paint["effects_off"], cols * rows)
    for at, index in enumerate(effects):
        entry = entries.get(index)
        if not entry:
            continue
        brush = brushes[entry["type"]]
        color = _colors(entry["colors"], brush)[0]
        paint["lights"].append({"id": f"legacy-{layer_id}-{at}", "name": brush["name"], "tile": [at % cols, at // cols],
                                "offset": [0, 0], "colors": [color, color, "#000000"], "on": not off[at],
                                "animation": "steady", "phase": 0, **brush["art"]["light"]})
        effects[at] = off[at] = 0
    paint["effects"] = rle_encode(effects)
    paint["effects_off"] = rle_encode(off)
    prune(paint, cols * rows)


def _has_unknown_brush(paint: dict, grid: dict, catalog: dict) -> bool:
    if any(f.get("type") not in catalog for f in paint["features"]):
        return True
    missing = {i for i, entry in enumerate(paint["palette"], 1) if entry["type"] not in catalog}
    if not missing:
        return False
    count = grid["cols"] * grid["rows"]
    return any(not missing.isdisjoint(rle_decode(paint[channel], count)) for channel in ENTRY_CHANNELS)


def _upgrade_local_layers(layers: list[dict], grid: dict) -> list[dict] | None:
    local = _fresh(LOCAL_STYLE)
    aliases = style_pack(LOCAL_STYLE)["style"]["legacy_brushes"]
    cols, rows = grid["cols"], grid["rows"]
    paints = []
    for layer in layers:
        paint = copy.deepcopy(layer["paint"])
        prune(paint, cols * rows)
        scenery = rle_decode(paint["scenery"], cols * rows)
        features = paint["features"]
        for feature in features:
            old = feature.get("type")
            target = local.get(aliases.get(old))
            if not target or target["kind"] != "feature":
                return None
            feature.update(type=target["key"], colors=_migration_colors(feature, target),
                           variant=feature.get("variant", 0) % target["variants"])
        for index, entry in enumerate(paint["palette"], 1):
            old = CATALOGUE.get(entry["type"])
            target = local.get(aliases.get(entry["type"]))
            if not old or not target:
                return None
            if old["kind"] == target["kind"]:
                entry.update(type=target["key"], colors=_migration_colors(entry, target))
            elif old["kind"] == "scenery" and target["kind"] == "feature" and entry.get("per_tile", 1) == 1:
                spots = [i for i, v in enumerate(scenery) if v == index]
                if len(features) + len(spots) > MAX_FEATURES:
                    return None
                for i in spots:
                    features.append({"id": f"local-feature-{layer['id']}-{i}", "type": target["key"],
                                     "tile": [i % cols, i // cols], "size": target["size"], "variant": 0,
                                     "colors": _migration_colors(entry, target), "name": target["name"], "hidden": False})
                    scenery[i] = 0
            else:
                return None
        paint["scenery"] = rle_encode(scenery)
        prune(paint, cols * rows)
        paints.append(paint)
    return paints


def _migration_colors(item: dict, target: dict) -> list[str]:
    old = CATALOGUE.get(item.get("type"), {})
    colors = item.get("colors") or []
    if len(colors) != 3 or not all(isinstance(c, str) and _HEX.match(c) for c in colors) or colors == old.get("colors"):
        return list(target["colors"])
    return _colors(colors, target)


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
                per_tile: Any = None, *, style: str = DEFAULT_STYLE) -> None:
    """Terrain (or scenery, effects) on tiles; no type erases it. Scenery has a density (plan 56: sprites a tile)."""
    if layer not in TILE_LAYERS:
        raise PaintError("Unknown painting layer")
    channel, kind = TILE_LAYERS[layer]
    count = grid["cols"] * grid["rows"]
    values = rle_decode(paint[channel], count)
    off = rle_decode(paint.get("effects_off"), count) if channel == "effects" else None
    if type_key is None:
        index = 0
    else:
        entry = _type(type_key, kind, style)
        amounts = _per_tile(per_tile, entry) if layer == "scenery" else {}
        index = _entry(paint, entry["key"], _colors(colors, entry), count, amounts) + 1
    for c, r in _tiles(grid, tiles):
        at = r * grid["cols"] + c
        if off is not None:
            previous = values[at]
            if not index or not 0 < previous <= len(paint["palette"]) or paint["palette"][previous - 1]["type"] != type_key:
                off[at] = 0
        values[at] = index
    paint[channel] = rle_encode(values)
    if off is not None:
        paint["effects_off"] = rle_encode(off)
    prune(paint, count)


def effect_markers(paint: dict, grid: dict, style: str) -> list[dict]:
    if not paint.get("effects"):
        return []
    cols, rows = grid["cols"], grid["rows"]
    catalog = _fresh(style)
    entries = [catalog.get(entry["type"], {}) for entry in paint["palette"]]
    flags = rle_decode(paint.get("effects_off"), cols * rows)
    return [
        {"tile": [i % cols, i // cols], "name": entry["name"], "toggleable": entry["toggleable"],
         "light": entry["light"], "on": not flags[i] or not entry["toggleable"]}
        for i, index in enumerate(rle_decode(paint["effects"], cols * rows))
        if 0 < index <= len(entries) and (entry := entries[index - 1]).get("kind") == "effect"
    ]


def set_effect(paint: dict, grid: dict, tile: Any, on: Any, style: str) -> None:
    if (not isinstance(on, bool) or not isinstance(tile, (list, tuple)) or len(tile) != 2
            or any(type(v) is not int for v in tile) or not _in(grid, *tile)):
        raise PaintError("Choose an effect tile and specify whether it is on")
    cols, rows = grid["cols"], grid["rows"]
    at = tile[1] * cols + tile[0]
    index = rle_decode(paint["effects"], cols * rows)[at]
    if not 0 < index <= len(paint["palette"]) or not _type(paint["palette"][index - 1]["type"], "effect", style)["toggleable"]:
        raise PaintError("This effect cannot be toggled")
    flags = rle_decode(paint.get("effects_off"), cols * rows)
    flags[at] = 0 if on else 1
    paint["effects_off"] = rle_encode(flags)


def paint_edges(paint: dict, grid: dict, type_key: Any, colors: Any, edges: Any, *, style: str = DEFAULT_STYLE) -> None:
    """A boundary on edges between tiles (one per edge); no type erases them. A new boundary on an edge has the edge's
    first tile as its high side (a cliff faces the viewer); one painted again keeps its side."""
    count = grid["cols"] * grid["rows"]
    bounds = [rle_decode(paint[c], count) for c in BOUND_CHANNELS]
    sides = rle_decode(paint["bound_sides"], count)
    opened = rle_decode(paint.get("bound_open"), count)
    index = 0
    if type_key is not None:
        entry = _type(type_key, "boundary", style)
        index = _entry(paint, entry["key"], _colors(colors, entry), count) + 1
    for at, k, _mine in _edges(grid, edges):
        old = bounds[k][at]
        if old != index:
            sides[at] &= ~(1 << k) & 0xFF
            if not 0 < old <= len(paint["palette"]) or paint["palette"][old - 1]["type"] != type_key:
                opened[at] &= ~(1 << k) & 0xFF
        bounds[k][at] = index
    for k, channel in enumerate(BOUND_CHANNELS):
        paint[channel] = rle_encode(bounds[k])
    paint["bound_sides"] = rle_encode(sides)
    paint["bound_open"] = rle_encode(opened)
    prune(paint, count)


def set_door(paint: dict, grid: dict, raw_edge: Any, opened: Any, style: str) -> None:
    """Set the state of the painted door on an edge. A new door starts closed."""
    edges = _edges(grid, [raw_edge])
    if not edges or not isinstance(opened, bool):
        raise PaintError("Choose a door and specify whether it is open")
    at, slot, _mine = edges[0]
    count = grid["cols"] * grid["rows"]
    index = rle_decode(paint[BOUND_CHANNELS[slot]], count)[at]
    if not index or _type(paint["palette"][index - 1]["type"], "boundary", style).get("barrier") != "door":
        raise PaintError("There is no door on that edge")
    flags = rle_decode(paint.get("bound_open"), count)
    flags[at] = flags[at] | (1 << slot) if opened else flags[at] & ~(1 << slot)
    paint["bound_open"] = rle_encode(flags)


def barriers(paint: dict, grid: dict, style: str):
    """The structural boundary brushes on this layer, in canonical edge coordinates."""
    if style != LOCAL_STYLE or not any(paint.get(channel) for channel in BOUND_CHANNELS):
        return
    catalog = _fresh(style)
    cols, rows = grid["cols"], grid["rows"]
    flags = rle_decode(paint.get("bound_open"), cols * rows)
    kinds = [catalog.get(entry["type"], {}).get("barrier") for entry in paint["palette"]]
    for slot, d in enumerate(own_edges(grid)):
        for at, index in enumerate(rle_decode(paint[BOUND_CHANNELS[slot]], cols * rows)):
            if index and index <= len(kinds) and kinds[index - 1]:
                c, r = at % cols, at // cols
                dc, dr = directions(grid, r)[d]
                if _in(grid, c + dc, r + dr):
                    yield (c, r, d), kinds[index - 1], bool(flags[at] & (1 << slot))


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
            flow: str = "join", width: Any = None, *, style: str = DEFAULT_STYLE) -> None:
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
        entry = _type(type_key, channel, style)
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


def _light(raw: dict, grid: dict, light_id: str) -> dict:
    tile = raw.get("tile")
    if not isinstance(tile, (list, tuple)) or len(tile) != 2 or any(type(v) is not int for v in tile) or not _in(grid, *tile):
        raise PaintError("Choose a light's tile on the grid")
    animation = raw.get("animation", "steady")
    if animation not in LIGHT_ANIMATIONS:
        raise PaintError("Unknown light animation")
    phase, on = raw.get("phase", 0), raw.get("on", True)
    if type(phase) is not int or phase not in (0, 1) or not isinstance(on, bool):
        raise PaintError("Choose a light's phase and whether it is on")
    result = {"id": light_id, "name": str(raw.get("name") or "Light")[:60], "tile": list(tile),
              "offset": _feature_offset(raw.get("offset", [0, 0])), "colors": _colors(raw.get("colors"), {"colors": LIGHT_COLORS}),
              "animation": animation, "phase": phase, "on": on}
    for key, low, high, default in (("radius", .5, 20, 4), ("height", .05, 4, .85), ("intensity", .05, 2, .9)):
        value = raw.get(key, default)
        if not _number(value) or not low <= value <= high:
            raise PaintError(f"A light's {key} is between {low:g} and {high:g}")
        result[key] = round(value, 2)
    return result


def save_light(paint: dict, grid: dict, raw: Any, new_id: str) -> None:
    if not isinstance(raw, dict):
        raise PaintError("A light is an object")
    if "id" not in raw:
        paint["lights"].append(_light(raw, grid, new_id))
        return
    index = _light_index(paint, raw["id"])
    paint["lights"][index] = _light({**paint["lights"][index], **raw}, grid, raw["id"])


def _light_index(paint: dict, light_id: Any) -> int:
    index = next((i for i, light in enumerate(paint["lights"]) if light["id"] == light_id), None)
    if index is None:
        raise PaintError("That light isn't on this layer")
    return index


def set_light(paint: dict, light_id: Any, on: Any) -> None:
    if not isinstance(on, bool):
        raise PaintError("Specify whether the light is on")
    index = _light_index(paint, light_id)
    paint["lights"][index] = {**paint["lights"][index], "on": on}


def delete_light(paint: dict, light_id: Any) -> None:
    del paint["lights"][_light_index(paint, light_id)]


def save_feature(paint: dict, grid: dict, raw: Any, new_id: str, *, style: str = DEFAULT_STYLE) -> dict:
    """A feature placed (no id) or changed (its id and what changes): type, tile, offset, size, angle, flip, look
    (`variant`), colours, hidden, name."""
    if not isinstance(raw, dict):
        raise PaintError("A feature is an object")
    features = paint["features"]
    existing = next((f for f in features if f["id"] == raw.get("id")), None) if raw.get("id") else None
    if existing is None and len(features) >= MAX_FEATURES:
        raise PaintError(f"At most {MAX_FEATURES} features on a layer")
    entry = _type(raw.get("type", existing["type"] if existing else None), "feature", style)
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


def add_features(paint: dict, grid: dict, raws: Any, new_id, *, style: str = DEFAULT_STYLE) -> list[dict]:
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
        return [save_feature(paint, grid, {k: v for k, v in raw.items() if k != "id"} if isinstance(raw, dict) else raw,
                             new_id(), style=style)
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
    paint["lights"] = [f for f in paint["lights"] if f["tile"][0] < cols and f["tile"][1] < rows]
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
        values = {c: rle_decode(paint.get(c), count) for c in CHANNELS}
        for i in range(count):
            for c in ("tiles", "scenery", "effects"):
                if values[c][i]:
                    merged[c][i] = remap.get(values[c][i], 0)
            if values["effects"][i]:
                merged["effects_off"][i] = values["effects_off"][i]
            for k, c in enumerate(BOUND_CHANNELS):
                if values[c][i]:
                    bit = 1 << k
                    merged[c][i] = remap.get(values[c][i], 0)
                    for flag in BOUND_FLAGS:
                        merged[flag][i] = (merged[flag][i] & ~bit) | (values[flag][i] & bit)
            if values["roads"][i]:
                merged["roads"][i], merged["road_kinds"][i] = values["roads"][i], remap.get(values["road_kinds"][i], 0)
            if values["rivers"][i]:
                merged["rivers"][i], merged["river_kinds"][i] = values["rivers"][i], remap.get(values["river_kinds"][i], 0)
                merged["river_out"][i] = values["river_out"][i]
        out["features"] += paint["features"]
        out["lights"] += paint.get("lights", [])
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
    edge_channels = (*BOUND_CHANNELS, *BOUND_FLAGS)
    for c in CHANNELS:
        if shown is None or not paint.get(c) or c in edge_channels:
            out[c] = paint.get(c, "")
        else:
            values = rle_decode(paint[c], count)
            out[c] = rle_encode(bytes(v if i in shown else 0 for i, v in enumerate(values)))
    if shown is not None and any(paint[c] for c in BOUND_CHANNELS):
        own = own_edges(grid)
        cols = grid["cols"]
        flags = {c: rle_decode(paint.get(c), count) for c in BOUND_FLAGS}
        kept = bytearray(count)
        for k, c in enumerate(BOUND_CHANNELS):
            values = rle_decode(paint[c], count)
            for i, v in enumerate(values):
                if not v:
                    continue
                col, row = i % cols, i // cols
                dc, dr = directions(grid, row)[own[k]]
                if i in shown or (_in(grid, col + dc, row + dr) and (row + dr) * cols + col + dc in shown):
                    kept[i] |= 1 << k
                else:
                    values[i] = 0
            out[c] = rle_encode(values)
        for flag, values in flags.items():
            out[flag] = rle_encode(bytes(v & mask for v, mask in zip(values, kept)))
    cols = grid["cols"]
    out["features"] = [
        {k: v for k, v in f.items() if admin or k != "name"}
        for f in paint["features"]
        if (admin or not f.get("hidden")) and (shown is None or f["tile"][1] * cols + f["tile"][0] in shown)
    ]
    out["lights"] = [
        {k: v for k, v in light.items() if admin or k != "name"}
        for light in paint.get("lights", [])
        if admin or light["on"]
        if shown is None or light["tile"][1] * cols + light["tile"][0] in shown
    ]
    return out
