"""Location maps: pictures, grid, fog of war, links on tiles, paths and regions, in layers. Pure rules (no database,
no HTTP).

A map's data (the grid, the fog and the no-map colour are the whole map's; the rest is each layer's):
    {"grid": {"type": none|square|hex, "size", "x", "y", "cols", "rows", "auto" (always false now),
              "unit_size", "unit", "color", "opacity", "mode": color|contrast|inverse, "line"},
     "fog": {"enabled", "layers": {member_group_id: "0120..."}},     # one char per tile: 0 unknown, 1 known, 2 visible
     "background": "#rrggbb",                                        # where no picture covers the map
     "layers": [{"id", "name", "see_through", ...the layer's content}],   # bottom first
     "next_id": int}

A layer's content (the commands' `data` is a view of one layer: layer_view):
    {"images": [{"id", "file_id", "x", "y", "w", "h", "scale", "rotation", "flip_x", "flip_y"}],  # map px; w, h: the file's size
     "links": [{"tile": [col, row], "resource_id", "hidden" (only the DM sees it; missing: false)}],
     "paths": [{"id", "name", "tiles": [[col, row], ...], "color", "width", "body", "head", "tail", "render",
                "shown" (0-100: how much of it is drawn, from its start), "visibility"}],
     "regions": [{"id", "name", "tiles": [[col, row], ...], "show": fill|border|both, "color" (border), "fill",
                  "opacity" (fill), "width", "line": solid|dashed|dotted, "render": poly|spline, "label",
                  "visibility"}],
     "labels": [...], "tokens": [...]}

Tiles are counted from the grid's top left corner (the origin): column, row. Resizing the grid adds or drops
tiles at the last columns and rows, so everything on a tile (fog, links, paths, regions) stays on it. Hex grids are
pointy-top, odd rows shifted right by half a tile ("odd-r"); a hex's size is its width.
See docs/concepts/locations.md.
"""
import copy
import math
import re
from typing import Any, Iterable

from domain import map_paint

GRID_TYPES = ("none", "square", "hex")
GRID_MODES = ("color", "contrast", "inverse")
# Plan 59: how lines are drawn (solid; only dots where they meet; crosshairs: only their ends, about 20% of each side,
# so squares meet in "+" and hexes in "Y") and their glow (a colour, its opacity, how far it reaches in px)
GRID_STYLES = ("solid", "dot", "crosshair")
# Plan 61: the grid on top of the whole map, or over the painted terrain and routes (under the scenery, boundaries,
# effects and features). Plan 87: both, each its own look: the grid's own fields are the top one's (`top`: shown),
# `terrain` the terrain's (`on`: shown); with both shown, the top one shows only where something covers the terrain
GRID_LOOK_KEYS = ("color", "opacity", "mode", "line", "style", "glow", "glow_color", "glow_opacity")
MAX_GLOW = 24
UNKNOWN, KNOWN, VISIBLE = "0", "1", "2"
FOG_STATES = (UNKNOWN, KNOWN, VISIBLE)
PATH_BODIES = ("solid", "dashed", "dotted", "arrows", "arrowheads")
PATH_ENDS = ("none", "arrow", "circle")
PATH_RENDERS = ("poly", "spline")
REGION_SHOWS = ("fill", "border", "both")
REGION_LINES = ("solid", "dashed", "dotted")
MAX_TILES = 40000
MAX_SIDE = 400
MAX_LINKS_PER_TILE = 12
MAX_PATHS = 60
MAX_PATH_TILES = 600
MAX_REGIONS = 60
LABEL_PINS = ("pin", "dot", "star", "flag", "diamond", "none")
LABEL_SIDES = ("above", "left", "right")
LABEL_SIZES = ("small", "medium", "large")
MAX_LABELS = 200
MAX_REGION_TILES = 10000
MAX_LAYERS = 12
LAYER_KEYS = ("images", "links", "paths", "regions", "labels", "tokens")
DEFAULT_BACKGROUND = "#000000"
MIN_SIZE, MAX_SIZE = 8, 1024
SQRT3 = math.sqrt(3)
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

Tile = tuple[int, int]


class MapError(ValueError):
    pass


def default_grid() -> dict:
    """Maps are grid first (plan 46): the DM sets the tiles, and places and sizes the pictures on them. "auto" (the grid
    following the pictures) is gone: always false. Lines in contrast (black or white against the map), thin."""
    return {"type": "square", "size": 100, "x": 0, "y": 0, "cols": 16, "rows": 12, "auto": False,
            "unit_size": 5, "unit": "ft", "color": "#ffffff", "opacity": 0.5, "mode": "contrast", "line": 0.5,
            "style": "solid", "glow": 0, "glow_color": "#6cc9e0", "glow_opacity": 0.6, "top": True,
            "terrain": {"on": False, "color": "#ffffff", "opacity": 0.5, "mode": "contrast", "line": 0.5, "style": "solid",
                        "glow": 0, "glow_color": "#6cc9e0", "glow_opacity": 0.6}}


def default_layer(layer_id: str = "layer1", name: str = "Map") -> dict:
    return {"id": layer_id, "name": name, "see_through": False, **{k: [] for k in LAYER_KEYS}, "paint": map_paint.default_paint(),
            "moves": {}, "elevation": {}, "walls": []}


def default_map(defaults: dict | None = None) -> dict:
    """A new map; `defaults` (the Saga template's `maps`, plan 94: checked by clean_map_defaults): its grid's two
    looks and its tactical look."""
    grid, tactical = default_grid(), default_tactical()
    if defaults:
        grid.update({k: v for k, v in (defaults.get("grid") or {}).items() if k != "terrain"})
        grid["terrain"] = {**grid["terrain"], **((defaults.get("grid") or {}).get("terrain") or {})}
        tactical.update(defaults.get("tactical") or {})
    return {"grid": grid, "fog": {"enabled": False, "layers": {}}, "background": DEFAULT_BACKGROUND,
            "layers": [default_layer()], "next_id": 1, "painter": dict(map_paint.DEFAULT_SETTINGS),
            "ambience": default_ambience(), "tactical": tactical}


def clean_map_defaults(raw: Any) -> dict:
    """New maps' defaults (a Saga template's `maps`, plan 94), checked as the grid tool and the tactical settings check
    a map's: {"grid": {the top look and "top" (shown), "terrain": {its look and "on"}}, "tactical": {"style",
    "height_scale"}}. Whatever isn't given stays the app's default. Empty or missing: {}."""
    if raw is None:
        return {}
    if not isinstance(raw, dict) or not set(raw) <= {"grid", "tactical"}:
        raise MapError("New maps' defaults are their grid and their tactical look")
    out: dict = {}
    grid = raw.get("grid")
    if grid is not None:
        if not isinstance(grid, dict) or not set(grid) <= {*GRID_LOOK_KEYS, "top", "terrain"}:
            raise MapError(f"New maps' grid: its looks ({', '.join(GRID_LOOK_KEYS)}), top and terrain")
        base = default_grid()
        top = {k: base[k] for k in GRID_LOOK_KEYS}
        _set_look(top, {k: v for k, v in grid.items() if k in GRID_LOOK_KEYS})
        terrain = dict(base["terrain"])
        if grid.get("terrain") is not None:
            if not isinstance(grid["terrain"], dict):
                raise MapError("New maps' grid over the terrain: its look")
            _set_look(terrain, grid["terrain"])
        out["grid"] = {**top, "top": bool(grid.get("top", True)), "terrain": terrain}
    tactical = raw.get("tactical")
    if tactical is not None:
        out["tactical"] = default_tactical()
        set_tactical(out["tactical"], tactical)
    return out


# -- the tactical map's settings (plans 66, 67): its look (board or radar), how tall heights (and walls) stand ----------

TACTICAL_STYLES = ("board", "radar")
TACTICAL_HEIGHT_SCALE = (0.1, 4.0)


def default_tactical() -> dict:
    return {"style": "board", "height_scale": 0.2}


def _clamped(value: Any, bounds: tuple[float, float], default: float) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return default
    return round(max(bounds[0], min(bounds[1], float(value))), 3)


def normalize_tactical(raw: Any) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    base = default_tactical()
    return {"style": raw.get("style") if raw.get("style") in TACTICAL_STYLES else base["style"],
            "height_scale": _clamped(raw.get("height_scale"), TACTICAL_HEIGHT_SCALE, base["height_scale"])}


def set_tactical(tactical: dict, changes: Any) -> None:
    """The map's tactical settings: its look ("board": shaded blocks; "radar": black blocks, coloured outlines) and its
    height scale (×0.1 to ×4: the terrain's heights, tokens' elevation and walls)."""
    if not isinstance(changes, dict) or not set(changes) <= {"style", "height_scale"}:
        raise MapError("The tactical map's settings are its look and its height scale")
    if "style" in changes:
        if changes["style"] not in TACTICAL_STYLES:
            raise MapError(f"The tactical map's look: {' or '.join(TACTICAL_STYLES)}")
        tactical["style"] = changes["style"]
    if "height_scale" in changes:
        value = changes["height_scale"]
        low, high = TACTICAL_HEIGHT_SCALE
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
            raise MapError(f"The tactical map's height scale is from {low:g} to {high:g}")
        tactical["height_scale"] = round(float(value), 3)


# -- the ambience (plan 48): the hour of the day (its light) and the weather over the map ------------------------------


def default_ambience() -> dict:
    return {"hour": 12.0, "weather": None}


def normalize_ambience(raw: Any) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    hour = raw.get("hour", 12.0)
    hour = float(hour) % 24 if isinstance(hour, (int, float)) and not isinstance(hour, bool) else 12.0
    weather = raw.get("weather")
    return {"hour": round(hour, 2), "weather": weather if isinstance(weather, int) and not isinstance(weather, bool) else None}


def set_hour(ambience: dict, hour: Any) -> None:
    """The hour of the day, 0 to 24 (24 is midnight again)."""
    if isinstance(hour, bool) or not isinstance(hour, (int, float)) or not 0 <= hour <= 24:
        raise MapError("The hour is a number from 0 to 24")
    ambience["hour"] = round(float(hour) % 24, 2)


def normalize(data: dict | None) -> dict:
    result = default_map()
    data = copy.deepcopy(data or {})
    result["next_id"] = int(data.get("next_id") or 1)
    result["background"] = data.get("background") if _HEX.match(str(data.get("background") or "")) else DEFAULT_BACKGROUND
    raw_grid = data.get("grid") or {}
    result["grid"] = {**default_grid(), **raw_grid, "auto": False}  # grids no longer follow the pictures
    try:  # lines are 0 to 2 px (plan 51; they were up to 8)
        result["grid"]["line"] = max(0.0, min(MAX_LINE, round(float(result["grid"]["line"]), 1)))
    except (TypeError, ValueError):
        result["grid"]["line"] = default_grid()["line"]
    result["grid"]["top"], result["grid"]["terrain"] = _grid_looks(raw_grid)
    result["grid"].pop("layer", None)
    result["painter"] = map_paint.normalize_settings(data.get("painter"))
    if data.get("layers"):
        result["layers"] = [{**default_layer(str(l.get("id") or f"layer{i + 1}"), str(l.get("name") or "Layer")),
                             "see_through": bool(l.get("see_through")),
                             **{k: list(l.get(k) or []) for k in LAYER_KEYS},
                             "paint": map_paint.normalize_paint(l.get("paint"), result["grid"]),
                             "moves": clean_moves(l.get("moves")),
                             "elevation": clean_elevation(l.get("elevation")),
                             "walls": clean_walls(l.get("walls"), result["grid"])} for i, l in enumerate(data["layers"])]
    else:  # from before layers: everything was one layer
        result["layers"] = [{**default_layer(), **{k: list(data.get(k) or []) for k in LAYER_KEYS}}]
    result["fog"] = {"enabled": bool((data.get("fog") or {}).get("enabled")), "layers": dict((data.get("fog") or {}).get("layers") or {})}
    map_paint.migrate_map_paint(result["painter"], result["layers"], result["grid"])
    result["ambience"] = normalize_ambience(data.get("ambience"))
    result["tactical"] = normalize_tactical(data.get("tactical"))
    n = tile_count(result["grid"])
    for key, layer in list(result["fog"]["layers"].items()):
        result["fog"]["layers"][key] = (str(layer) + UNKNOWN * n)[:n]
    return result


# -- layers -------------------------------------------------------------------


def get_layer(data: dict, layer_id: Any = None) -> dict:
    """A layer by id; without one, the first (the bottom one)."""
    if layer_id is None:
        return data["layers"][0]
    found = next((l for l in data["layers"] if l["id"] == layer_id), None)
    if found is None:
        raise MapError("That layer isn't on this map")
    return found


def layer_view(data: dict, layer: dict) -> dict:
    """One layer's content with the map's grid and fog: what the per-layer rules work on (commit it back)."""
    return {**{k: layer[k] for k in LAYER_KEYS}, "paint": layer["paint"], "grid": data["grid"], "fog": data["fog"], "next_id": data["next_id"],
            "layers": data["layers"]}  # (read only: the map's size)


def commit(data: dict, layer: dict, view: dict) -> None:
    for k in LAYER_KEYS:
        layer[k] = view[k]
    layer["paint"] = view["paint"]
    data["next_id"] = view["next_id"]


def shown_layers(data: dict, layer: dict) -> list[dict]:
    """What viewing a layer shows: it, and where it's see-through the layers under it (down to one that isn't);
    bottom first."""
    index = data["layers"].index(layer)
    stack = [layer]
    while stack[-1]["see_through"] and index > 0:
        index -= 1
        stack.append(data["layers"][index])
    return list(reversed(stack))


def all_images(data: dict) -> list[dict]:
    return [img for l in data["layers"] for img in l["images"]]


def find_token_layer(data: dict, token_id: str) -> dict | None:
    return next((l for l in data["layers"] if any(t["id"] == token_id for t in l["tokens"])), None)


def add_layer(data: dict, name: Any) -> dict:
    if len(data["layers"]) >= MAX_LAYERS:
        raise MapError(f"At most {MAX_LAYERS} layers")
    layer = default_layer(new_id(data, "layer"), str(name or "").strip()[:60] or f"Layer {len(data['layers']) + 1}")
    data["layers"].append(layer)  # on top
    return layer


def update_layer(data: dict, layer_id: Any, changes: Any) -> dict:
    layer = get_layer(data, layer_id)
    if not isinstance(changes, dict):
        raise MapError("changes must be an object")
    for key, value in changes.items():
        if key == "name":
            name = str(value or "").strip()[:60]
            if not name:
                raise MapError("A layer needs a name")
            layer["name"] = name
        elif key == "see_through":
            layer["see_through"] = bool(value)
        else:
            raise MapError(f"Unknown layer setting '{key}'")
    return layer


def move_layer(data: dict, layer_id: Any, delta: Any) -> None:
    layer = get_layer(data, layer_id)
    layers = data["layers"]
    index = layers.index(layer)
    new = max(0, min(len(layers) - 1, index + int(delta or 0)))
    layers.insert(new, layers.pop(index))


def delete_layer(data: dict, layer_id: Any) -> dict:
    """Removes a layer with its content (not the last one); returns it."""
    layer = get_layer(data, layer_id)
    if len(data["layers"]) < 2:
        raise MapError("A map keeps at least one layer")
    data["layers"].remove(layer)
    return layer


def move_token_to_layer(data: dict, token_id: str, layer_id: Any) -> dict:
    source = find_token_layer(data, token_id)
    target = get_layer(data, layer_id)
    if source is None:
        raise MapError("Token not found")
    token = next(t for t in source["tokens"] if t["id"] == token_id)
    if target is not source:
        if len(target["tokens"]) >= MAX_TOKENS:
            raise MapError(f"At most {MAX_TOKENS} tokens on a layer")
        source["tokens"] = [t for t in source["tokens"] if t["id"] != token_id]
        target["tokens"].append(token)
    return token


def set_background(data: dict, value: Any) -> None:
    data["background"] = _color(value, "The no-map colour")


# -- geometry -----------------------------------------------------------------


def hex_radius(grid: dict) -> float:
    return grid["size"] / SQRT3


def tile_count(grid: dict) -> int:
    return int(grid["cols"]) * int(grid["rows"])


def in_grid(grid: dict, tile: Tile) -> bool:
    return 0 <= tile[0] < grid["cols"] and 0 <= tile[1] < grid["rows"]


def tile_center(grid: dict, col: int, row: int) -> tuple[float, float]:
    size = grid["size"]
    if grid["type"] == "hex":
        r = hex_radius(grid)
        return grid["x"] + size * (col + 0.5 + (0.5 if row % 2 else 0)), grid["y"] + r + row * 1.5 * r
    return grid["x"] + size * (col + 0.5), grid["y"] + size * (row + 0.5)


def tile_polygon(grid: dict, col: int, row: int) -> list[tuple[float, float]]:
    cx, cy = tile_center(grid, col, row)
    if grid["type"] == "hex":
        r = hex_radius(grid)
        return [(cx + r * math.cos(math.radians(60 * i - 30)), cy + r * math.sin(math.radians(60 * i - 30))) for i in range(6)]
    h = grid["size"] / 2
    return [(cx - h, cy - h), (cx + h, cy - h), (cx + h, cy + h), (cx - h, cy + h)]


def neighbours(grid: dict, col: int, row: int) -> list[Tile]:
    """The tiles touching one (square: eight, corners included; hex: six), on the grid."""
    if grid["type"] == "hex":
        shift = row % 2  # odd rows sit half a tile right
        around = [(-1, 0), (1, 0), (shift - 1, -1), (shift, -1), (shift - 1, 1), (shift, 1)]
    else:
        around = [(dc, dr) for dr in (-1, 0, 1) for dc in (-1, 0, 1) if dc or dr]
    return [(col + dc, row + dr) for dc, dr in around if in_grid(grid, (col + dc, row + dr))]


# -- moves (plan 59): what a tile costs to move into, and planned routes ------------------------------------------

BLOCKED = "x"
MIN_COST, MAX_COST = 1, 10  # what a tile costs to move into: 1 (the usual) to 10, by halves (plan 60), or blocked
MAX_ROUTE = 200  # steps in a planned move (domain/movement.check_route)


def move_cost(value: Any) -> float | str | None:
    """A tile cost as kept: "x" (blocked), or a number 1 to 10 by halves (1.5, 2, ...); None: not one."""
    if value == BLOCKED:
        return BLOCKED
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not MIN_COST <= value <= MAX_COST or (value * 2) % 1:
        return None
    return int(value) if value == int(value) else float(value)


def clean_moves(raw: Any) -> dict:
    """A layer's tile costs: {"c,r": 1.5 .. 10 | "x"} (blocked); the usual 1 and anything else are dropped."""
    out = {}
    for key, value in (raw or {}).items() if isinstance(raw, dict) else ():
        cost = move_cost(value)
        if cost is not None and cost != 1 and isinstance(key, str) and key.count(",") == 1:
            out[key] = cost
    return out


def paint_moves(grid: dict, layer: dict, raw_tiles: Any, raw_cost: Any) -> None:
    """Paint what tiles cost to move into: 1 (the usual: cleared) to 10 by halves, or blocked ("x")."""
    cost = move_cost(raw_cost)
    if cost is None:
        raise MapError(f"A tile costs {MIN_COST} to {MAX_COST} (by halves) to move into, or is blocked (x)")
    moves = layer.setdefault("moves", {})
    for tile in clean_tiles(grid, raw_tiles, tile_count(grid)):
        key = f"{tile[0]},{tile[1]}"
        if cost == 1:
            moves.pop(key, None)
        else:
            moves[key] = cost


# -- elevation and walls (plan 62): a tile's ground height, blocked edges between tiles --------------------------------

MAX_ELEVATION = 100000


def _key_tile(key: str) -> Tile:
    c, r = key.split(",")[:2]
    return int(c), int(r)


def clean_elevation(raw: Any) -> dict:
    """A layer's tiles' ground heights (in the map's units): {"c,r": number}; 0 and anything else dropped."""
    out = {}
    for key, value in (raw or {}).items() if isinstance(raw, dict) else ():
        if isinstance(key, str) and key.count(",") == 1 and not isinstance(value, bool) and isinstance(value, (int, float)) \
                and value and -MAX_ELEVATION <= value <= MAX_ELEVATION:
            out[key] = int(value) if value == int(value) else round(float(value), 2)
    return out


def paint_elevation(grid: dict, layer: dict, raw_tiles: Any, raw_value: Any) -> None:
    """Set tiles' ground height (0 clears). A blocked tile's elevation is its height: a flyer above it passes."""
    if isinstance(raw_value, bool) or not isinstance(raw_value, (int, float)) or not -MAX_ELEVATION <= raw_value <= MAX_ELEVATION:
        raise MapError(f"An elevation is a number from {-MAX_ELEVATION} to {MAX_ELEVATION}")
    value = int(raw_value) if raw_value == int(raw_value) else round(float(raw_value), 2)
    elevation = layer.setdefault("elevation", {})
    for tile in clean_tiles(grid, raw_tiles, tile_count(grid)):
        key = f"{tile[0]},{tile[1]}"
        if value:
            elevation[key] = value
        else:
            elevation.pop(key, None)


def _wall(grid: dict, raw: Any) -> str | None:
    """An edge as kept: "c,r,d" on the tile that keeps it (map_paint.edge_slot); None: not an edge between two tiles."""
    try:
        c, r, d = int(raw[0]), int(raw[1]), int(raw[2])
    except (TypeError, ValueError, IndexError):
        return None
    slot = map_paint.edge_slot(grid, c, r, d)
    if slot is None:
        return None
    index, k, _ = slot
    return f"{index % grid['cols']},{index // grid['cols']},{map_paint.own_edges(grid)[k]}"


def clean_walls(raw: Any, grid: dict) -> list[str]:
    out = set()
    for item in raw if isinstance(raw, list) else ():
        key = _wall(grid, item.split(",") if isinstance(item, str) else item)
        if key:
            out.add(key)
    return sorted(out)


def paint_walls(grid: dict, layer: dict, raw_edges: Any, on: Any) -> None:
    """Walls (blocked edges) on or off the edges given ([c, r, d]: a tile and the direction across it)."""
    if not isinstance(raw_edges, list) or len(raw_edges) > MAX_REGION_TILES:
        raise MapError("edges: a list of [column, row, direction]")
    walls = set(layer.get("walls") or [])
    for raw in raw_edges:
        key = _wall(grid, raw)
        if key is None:
            continue
        if on:
            walls.add(key)
        else:
            walls.discard(key)
    layer["walls"] = sorted(walls)


def walls_from_paint(grid: dict, layer: dict) -> int:
    """The DM's choice: every edge with a painted boundary (walls, fences, hedges) becomes a wall. Returns how many."""
    count = tile_count(grid)
    walls = set(layer.get("walls") or [])
    own = map_paint.own_edges(grid)
    before = len(walls)
    for k, channel in enumerate(map_paint.BOUND_CHANNELS[:len(own)]):
        values = map_paint.rle_decode(layer["paint"].get(channel) or "", count)
        for index, value in enumerate(values):
            if value:
                key = _wall(grid, (index % grid["cols"], index // grid["cols"], own[k]))
                if key:
                    walls.add(key)
    layer["walls"] = sorted(walls)
    return len(walls) - before


def shown_tiles(fog: str, grid: dict) -> set[int]:
    """Tiles whose picture a member gets: the ones they know (known or visible) and the unknown tiles touching
    them (the immersive fog's soft edge is drawn there, so what they know stays fully shown)."""
    cols = grid["cols"]
    known = {i for i, state in enumerate(fog) if state != UNKNOWN}
    ring = {r * cols + c for i in known for c, r in neighbours(grid, i % cols, i // cols)}
    return known | ring


def grid_extent(grid: dict) -> tuple[float, float]:
    """Width and height the grid covers, from its origin."""
    size, cols, rows = grid["size"], grid["cols"], grid["rows"]
    if grid["type"] == "hex":
        r = hex_radius(grid)
        return size * cols + (size / 2 if rows > 1 else 0), 2 * r + 1.5 * r * (rows - 1)
    return size * cols, size * rows


def images_bounds(images: list[dict]) -> tuple[float, float]:
    boxes = [image_box(i) for i in images]
    return max((b[2] for b in boxes), default=0), max((b[3] for b in boxes), default=0)


def world_size(data: dict) -> tuple[int, int]:
    """The map's size in px: its pictures (every layer's) and its grid (at least 256)."""
    right, bottom = images_bounds(all_images(data))
    grid = data["grid"]
    if grid["type"] != "none":
        w, h = grid_extent(grid)
        right, bottom = max(right, grid["x"] + w), max(bottom, grid["y"] + h)
    return max(256, math.ceil(right)), max(256, math.ceil(bottom))


# -- editing ------------------------------------------------------------------


def _tile(value: Any) -> Tile:
    try:
        col, row = int(value[0]), int(value[1])
    except (TypeError, ValueError, IndexError, KeyError):
        raise MapError("A tile is [column, row]") from None
    return col, row


def _int(value: Any, label: str, low: int, high: int) -> int:
    try:
        number = int(round(float(value)))
    except (TypeError, ValueError):
        raise MapError(f"{label} must be a number") from None
    return max(low, min(high, number))


MAX_LINE = 2.0  # the grid's lines, px


def _float(value: Any, label: str, low: float, high: float) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise MapError(f"{label} must be a number") from None
    if math.isnan(number):
        raise MapError(f"{label} must be a number")
    return max(low, min(high, number))


def _color(value: Any, label: str) -> str:
    if not isinstance(value, str) or not _HEX.match(value):
        raise MapError(f"{label} must be a color like #a1b2c3")
    return value.lower()


def _choice(value: Any, options: tuple, label: str):
    if value not in options:
        raise MapError(f"{label} must be one of {options}")
    return value


def new_id(data: dict, prefix: str) -> str:
    data["next_id"] = int(data.get("next_id") or 1) + 1
    return f"{prefix}{data['next_id'] - 1}"


def set_images(data: dict, raw: Any, files: dict[int, tuple[int, int]]) -> None:
    """The map's pictures, in drawing order. `files`: the allowed file ids with their (width, height)."""
    if not isinstance(raw, list):
        raise MapError("images must be a list")
    images = []
    for item in raw:
        if not isinstance(item, dict):
            raise MapError("Each picture is an object")
        file_id = _int(item.get("file_id"), "file_id", 0, 2**31)
        if file_id not in files:
            raise MapError("Unknown map picture")
        w, h = files[file_id]
        rotation = _float(item.get("rotation", 0), "Rotation", -3600, 3600)
        images.append({
            "id": str(item.get("id") or new_id(data, "img"))[:20],
            "file_id": file_id,
            "x": _int(item.get("x", 0), "x", -20000, 40000),
            "y": _int(item.get("y", 0), "y", -20000, 40000),
            "w": w, "h": h,
            "scale": round(_float(item.get("scale", 1), "Scale", 0.05, 8), 4),
            # Turned around its middle (degrees, clockwise), and mirrored (flipped before it's turned)
            "rotation": round(((rotation + 180) % 360) - 180, 2),
            "flip_x": bool(item.get("flip_x")),
            "flip_y": bool(item.get("flip_y")),
            "hidden": bool(item.get("hidden")),  # only the DM sees it (not in players' composed picture)
            "name": str(item.get("name") or "").strip()[:60],
        })
    data["images"] = images


def image_box(image: dict) -> tuple[float, float, float, float]:
    """The box a picture covers on the map (left, top, right, bottom), turned as it is drawn."""
    w, h = image["w"] * image["scale"], image["h"] * image["scale"]
    cx, cy = image["x"] + w / 2, image["y"] + h / 2
    a = math.radians(image.get("rotation") or 0)
    half_w = (abs(math.cos(a)) * w + abs(math.sin(a)) * h) / 2
    half_h = (abs(math.sin(a)) * w + abs(math.cos(a)) * h) / 2
    return cx - half_w, cy - half_h, cx + half_w, cy + half_h


def resize(data: dict, cols: int, rows: int) -> None:
    """New columns and rows: tiles keep their place from the top left; the last ones are added or dropped."""
    grid = data["grid"]
    cols, rows = max(1, min(MAX_SIDE, int(cols))), max(1, min(MAX_SIDE, int(rows)))
    if cols * rows > MAX_TILES:
        raise MapError(f"At most {MAX_TILES} tiles")
    old_cols, old_rows = grid["cols"], grid["rows"]
    if (cols, rows) == (old_cols, old_rows):
        return
    for key, layer in data["fog"]["layers"].items():
        cells = []
        for row in range(rows):
            for col in range(cols):
                inside = col < old_cols and row < old_rows
                cells.append(layer[row * old_cols + col] if inside else UNKNOWN)
        data["fog"]["layers"][key] = "".join(cells)
    grid["cols"], grid["rows"] = cols, rows
    for layer in data["layers"]:  # every layer's painting, on its tiles
        map_paint.resize(layer["paint"], old_cols, old_rows, cols, rows)
    for layer in data["layers"]:  # every layer's tiles
        layer["elevation"] = {k: v for k, v in (layer.get("elevation") or {}).items() if in_grid(grid, _key_tile(k))}
        layer["walls"] = clean_walls(layer.get("walls"), grid)
        layer["links"] = [link for link in layer["links"] if in_grid(grid, tuple(link["tile"]))]
        layer["tokens"] = [t for t in layer["tokens"] if in_grid(grid, tuple(t["tile"]))]
        for item in layer["paths"] + layer["regions"]:
            item["tiles"] = [t for t in item["tiles"] if in_grid(grid, tuple(t))]


def _grid_looks(raw: dict) -> tuple[bool, dict]:
    """The grid's two looks (plan 87): whether the top one shows, and the terrain's. A map from before had one look and
    a layer (plan 61): over the terrain, it's the terrain's look (shown) and the top one is hidden."""
    default = default_grid()["terrain"]
    if isinstance(raw.get("terrain"), dict):
        terrain = {**default}
        try:
            _set_look(terrain, raw["terrain"])
        except MapError:
            pass
        return raw.get("top") is not False, terrain
    own = {k: raw.get(k, default[k]) for k in GRID_LOOK_KEYS}
    terrain = {**default}
    try:
        _set_look(terrain, own)
    except MapError:
        pass
    if raw.get("layer") == "terrain":
        return False, {**terrain, "on": True}
    return True, {**terrain, "on": False}


def _set_look(look: dict, changes: dict) -> None:
    """A grid look's settings (the top one's, on the grid itself; the terrain's)."""
    for key, value in changes.items():
        if key == "color":
            look["color"] = _color(value, "Grid color")
        elif key == "opacity":
            look["opacity"] = round(_float(value, "Opacity", 0, 1), 3)
        elif key == "mode":
            look["mode"] = _choice(value, GRID_MODES, "Grid color mode")
        elif key == "line":
            look["line"] = round(_float(value, "Line width", 0, MAX_LINE), 1)
        elif key == "style":
            look["style"] = _choice(value, GRID_STYLES, "Grid style")
        elif key == "glow":
            look["glow"] = round(_float(value, "Glow", 0, MAX_GLOW), 1)
        elif key == "glow_color":
            look["glow_color"] = _color(value, "Glow color")
        elif key == "glow_opacity":
            look["glow_opacity"] = round(_float(value, "Glow opacity", 0, 1), 3)
        elif key == "on" and "on" in look:
            look["on"] = bool(value)
        else:
            raise MapError(f"Unknown grid setting '{key}'")


def set_grid(data: dict, changes: Any) -> None:
    if not isinstance(changes, dict):
        raise MapError("changes must be an object")
    grid = data["grid"]
    cols, rows = grid["cols"], grid["rows"]
    for key, value in changes.items():
        if key == "type":
            kind = _choice(value, GRID_TYPES, "Grid")
            if kind != grid["type"]:  # roads' and rivers' directions mean another thing on another grid
                for layer in data["layers"]:
                    map_paint.clear_connections(layer["paint"], cols * rows)
            grid["type"] = kind
        elif key == "size":
            grid["size"] = _int(value, "Tile size", MIN_SIZE, MAX_SIZE)
        elif key in ("x", "y"):
            grid[key] = _int(value, key, -MAX_SIZE * 4, MAX_SIZE * 4)
        elif key == "cols":
            cols = _int(value, "Tiles X", 1, MAX_SIDE)
        elif key == "rows":
            rows = _int(value, "Tiles Y", 1, MAX_SIDE)
        elif key == "auto":
            pass  # grids no longer follow the pictures (older clients may still send it)
        elif key == "unit_size":
            grid["unit_size"] = round(_float(value, "Tile's physical size", 0, 100000), 3)
        elif key == "unit":
            grid["unit"] = str(value or "").strip()[:12]
        elif key in GRID_LOOK_KEYS:
            _set_look(grid, {key: value})
        elif key == "top":
            grid["top"] = bool(value)
        elif key == "terrain":
            if not isinstance(value, dict):
                raise MapError("The terrain's grid is {on?, color?, opacity?, mode?, line?, style?, glow?, ...}")
            terrain = {**grid.get("terrain", default_grid()["terrain"])}
            _set_look(terrain, value)
            grid["terrain"] = terrain
        elif key == "layer":
            # (plan 61's single look's layer, from an older client: the terrain's grid shown, the top one hidden, or back)
            on_terrain = _choice(value, ("top", "terrain"), "Grid layer") == "terrain"
            grid["top"] = not on_terrain
            grid["terrain"] = {**grid.get("terrain", default_grid()["terrain"]), "on": on_terrain}
        else:
            raise MapError(f"Unknown grid setting '{key}'")
    grid["auto"] = False
    resize(data, cols, rows)


def layer(data: dict, group_id: int | str) -> str:
    return data["fog"]["layers"].get(str(group_id)) or UNKNOWN * tile_count(data["grid"])


def paint(data: dict, group_ids: Iterable[int], state: str, tiles: Iterable[Any]) -> None:
    state = _choice(str(state), FOG_STATES, "Fog state")
    grid = data["grid"]
    indexes = set()
    for raw in tiles:
        col, row = _tile(raw)
        if in_grid(grid, (col, row)):
            indexes.add(row * grid["cols"] + col)
    for group_id in group_ids:
        cells = list(layer(data, group_id))
        for i in indexes:
            cells[i] = state
        data["fog"]["layers"][str(group_id)] = "".join(cells)


def fill(data: dict, group_ids: Iterable[int], state: str) -> None:
    state = _choice(str(state), FOG_STATES, "Fog state")
    for group_id in group_ids:
        data["fog"]["layers"][str(group_id)] = state * tile_count(data["grid"])


def effective_fog(data: dict, group_ids: Iterable[int]) -> str | None:
    """What a member sees: per tile, the best state over their groups' layers (no layer: unknown).
    None when the fog is off (everything visible)."""
    if not data["fog"]["enabled"]:
        return None
    n = tile_count(data["grid"])
    layers = [layer(data, g) for g in group_ids if str(g) in data["fog"]["layers"]]
    if not layers:
        return UNKNOWN * n
    return "".join(max(cells) for cells in zip(*layers))


def fog_key(data: dict, group_ids: Iterable[int]) -> list[int]:
    """The groups whose layers make a member's fog (members with the same ones see the same map)."""
    if not data["fog"]["enabled"]:
        return []
    return sorted(int(g) for g in group_ids if str(g) in data["fog"]["layers"])


def state_at(fog: str | None, grid: dict, tile: Tile) -> str:
    if fog is None:
        return VISIBLE
    if not in_grid(grid, tile):
        return UNKNOWN
    return fog[tile[1] * grid["cols"] + tile[0]]


def add_links(data: dict, tile: Any, resource_ids: Iterable[int]) -> None:
    col, row = _tile(tile)
    if not in_grid(data["grid"], (col, row)):
        raise MapError("That tile isn't on the grid")
    here = [l for l in data["links"] if tuple(l["tile"]) == (col, row)]
    for rid in resource_ids:
        if any(l["resource_id"] == rid for l in here):
            continue
        if len(here) >= MAX_LINKS_PER_TILE:
            raise MapError(f"At most {MAX_LINKS_PER_TILE} resources on a tile")
        link = {"tile": [col, row], "resource_id": int(rid)}
        here.append(link)
        data["links"].append(link)


def remove_link(data: dict, tile: Any, resource_id: int | None) -> None:
    col, row = _tile(tile)
    data["links"] = [l for l in data["links"] if not (tuple(l["tile"]) == (col, row)
                                                      and (resource_id is None or l["resource_id"] == resource_id))]


def _link(data: dict, tile: Any, resource_id: Any) -> dict:
    col, row = _tile(tile)
    link = next((l for l in data["links"] if tuple(l["tile"]) == (col, row) and l["resource_id"] == resource_id), None)
    if link is None:
        raise MapError("That link isn't on the map")
    return link


def hide_link(data: dict, tile: Any, resource_id: Any, hidden: bool) -> None:
    """A link only the DM sees (hidden) or that players see (when they may see its resource)."""
    link = _link(data, tile, resource_id)
    if hidden:
        link["hidden"] = True
    else:
        link.pop("hidden", None)


def move_link(data: dict, tile: Any, resource_id: Any, to: Any) -> None:
    """A link to another tile (dropped if that tile already has it)."""
    link = _link(data, tile, resource_id)
    col, row = _tile(to)
    if not in_grid(data["grid"], (col, row)):
        raise MapError("That tile isn't on the grid")
    here = [l for l in data["links"] if tuple(l["tile"]) == (col, row)]
    if any(l["resource_id"] == resource_id for l in here):
        data["links"].remove(link)
        return
    if len(here) >= MAX_LINKS_PER_TILE:
        raise MapError(f"At most {MAX_LINKS_PER_TILE} resources on a tile")
    link["tile"] = [col, row]


def save_path(data: dict, raw: Any, visibility: dict) -> dict:
    if not isinstance(raw, dict):
        raise MapError("A path is an object")
    existing = next((p for p in data["paths"] if p["id"] == raw.get("id")), None) if raw.get("id") else None
    if existing is None and len(data["paths"]) >= MAX_PATHS:
        raise MapError(f"At most {MAX_PATHS} paths")
    tiles = raw.get("tiles", existing["tiles"] if existing else [])
    if not isinstance(tiles, list) or len(tiles) > MAX_PATH_TILES:
        raise MapError(f"A path has at most {MAX_PATH_TILES} tiles")
    cleaned = [list(_tile(t)) for t in tiles]
    if any(not in_grid(data["grid"], tuple(t)) for t in cleaned):
        raise MapError("A path's tiles must be on the grid")
    base = existing or {"id": new_id(data, "path"), "name": "Path", "color": "#e2b742", "width": 7, "body": "dashed",
                        "head": "arrow", "tail": "circle", "render": "spline", "shown": 100}
    path = {
        **base,
        "name": str(raw.get("name", base["name"]) or "Path").strip()[:80],
        "tiles": cleaned,
        "color": _color(raw.get("color", base["color"]), "Path color"),
        "width": _int(raw.get("width", base["width"]), "Width", 1, 24),
        "body": _choice(raw.get("body", base["body"]), PATH_BODIES, "Line"),
        "head": _choice(raw.get("head", base["head"]), PATH_ENDS, "Head"),
        "tail": _choice(raw.get("tail", base["tail"]), PATH_ENDS, "Tail"),
        "render": _choice(raw.get("render", base["render"]), PATH_RENDERS, "Line shape"),
        "shown": _int(raw.get("shown", base.get("shown", 100)), "Shown", 0, 100),
        "visibility": visibility,
    }
    if existing is None:
        data["paths"].append(path)
    else:
        data["paths"][data["paths"].index(existing)] = path
    return path


def path_cut(path: dict) -> float | None:
    """How far along a partly shown path is drawn, in tiles from the first tile's centre (0 to tiles - 1); None: all
    of it. Progress counts tiles, not lengths, so the server and every screen cut at the same place without geometry."""
    n = len(path["tiles"])
    shown = path.get("shown", 100)
    return None if shown >= 100 or n < 2 else shown / 100 * (n - 1)


def cut_piece(cut: float, n: int, render: str) -> int:
    """The piece of the line the cut falls in. Poly: piece i joins tile i to tile i + 1. Spline: n pieces, the first and
    last half a tile (centre to edge), the others edge to edge (piece i ends on the edge after tile i)."""
    if render == "poly":
        return min(int(cut), n - 2)
    if cut < 0.5:
        return 0
    if cut >= n - 1.5:
        return n - 1
    return int(cut - 0.5) + 1


def shown_part(path: dict) -> dict:
    """A path for players: only the tiles its shown part needs (never the route ahead) and where it's cut."""
    out = {k: v for k, v in path.items() if k not in ("visibility", "shown")}
    cut = path_cut(path)
    if cut is not None:
        out["tiles"] = path["tiles"][: cut_piece(cut, len(path["tiles"]), path["render"]) + 2]
        out["cut"] = cut
    return out


def delete_path(data: dict, path_id: str) -> None:
    data["paths"] = [p for p in data["paths"] if p["id"] != path_id]


def save_region(data: dict, raw: Any, visibility: dict) -> dict:
    """A named set of tiles (a kingdom, a forest, a district): filled, outlined or both."""
    if not isinstance(raw, dict):
        raise MapError("A region is an object")
    existing = next((r for r in data["regions"] if r["id"] == raw.get("id")), None) if raw.get("id") else None
    if existing is None and len(data["regions"]) >= MAX_REGIONS:
        raise MapError(f"At most {MAX_REGIONS} regions")
    tiles = raw.get("tiles", existing["tiles"] if existing else [])
    if not isinstance(tiles, list) or len(tiles) > MAX_REGION_TILES:
        raise MapError(f"A region has at most {MAX_REGION_TILES} tiles")
    cleaned, seen = [], set()
    for raw_tile in tiles:
        tile = _tile(raw_tile)
        if not in_grid(data["grid"], tile):
            raise MapError("A region's tiles must be on the grid")
        if tile not in seen:
            seen.add(tile)
            cleaned.append(list(tile))
    base = existing or {"id": new_id(data, "region"), "name": "Region", "show": "both", "color": "#6cc9e0",
                        "fill": "#6cc9e0", "opacity": 0.25, "width": 4, "line": "solid", "render": "spline",
                        "label": True}
    region = {
        **base,
        "name": str(raw.get("name", base["name"]) or "Region").strip()[:80],
        "tiles": cleaned,
        "show": _choice(raw.get("show", base["show"]), REGION_SHOWS, "Show"),
        "color": _color(raw.get("color", base["color"]), "Border color"),
        "fill": _color(raw.get("fill", base["fill"]), "Fill color"),
        "opacity": round(_float(raw.get("opacity", base["opacity"]), "Fill opacity", 0.05, 1), 3),
        "width": _int(raw.get("width", base["width"]), "Border width", 1, 24),
        "line": _choice(raw.get("line", base["line"]), REGION_LINES, "Border line"),
        "render": _choice(raw.get("render", base["render"]), PATH_RENDERS, "Border shape"),
        "label": bool(raw.get("label", base["label"])),
        "visibility": visibility,
    }
    # Plan 62: a temporary effect on movement (a druid's difficult terrain): its cost (1.5x to 10x by halves; none:
    # no effect), on or off (off: the map's own costs again)
    move_cost_value = raw.get("move_cost", base.get("move_cost"))
    if move_cost_value is not None and (move_cost(move_cost_value) in (None, BLOCKED, 1)):
        raise MapError(f"A region's movement cost is 1.5 to {MAX_COST} (by halves), or none")
    region["move_cost"] = None if move_cost_value is None else move_cost(move_cost_value)
    region["move_on"] = bool(raw.get("move_on", base.get("move_on", True)))
    if existing is None:
        data["regions"].append(region)
    else:
        data["regions"][data["regions"].index(existing)] = region
    return region


def tile_at(grid: dict, x: float, y: float) -> Tile:
    """The tile under a point in map px (may be off the grid)."""
    size = grid["size"]
    if grid["type"] != "hex":
        return math.floor((x - grid["x"]) / size), math.floor((y - grid["y"]) / size)
    r = hex_radius(grid)
    row = round((y - grid["y"] - r) / (1.5 * r))
    best, best_d = (0, 0), float("inf")
    for rr in (row - 1, row, row + 1):
        col = round((x - grid["x"]) / size - 0.5 - (0.5 if rr % 2 else 0))
        for cc in (col - 1, col, col + 1):
            cx, cy = tile_center(grid, cc, rr)
            d = (cx - x) ** 2 + (cy - y) ** 2
            if d < best_d:
                best, best_d = (cc, rr), d
    return best


def save_label(data: dict, raw: Any, visibility: dict) -> dict:
    """A marker on the map: a pin (or none) and a text beside or above it, optionally shown only on click. The DM
    marks places without editing the picture."""
    if not isinstance(raw, dict):
        raise MapError("A label is an object")
    labels = data.setdefault("labels", [])
    existing = next((l for l in labels if l["id"] == raw.get("id")), None) if raw.get("id") else None
    if existing is None and len(labels) >= MAX_LABELS:
        raise MapError(f"At most {MAX_LABELS} labels")
    base = existing or {"id": new_id(data, "label"), "text": "Label", "point": [0, 0], "pin": "pin", "side": "above",
                        "size": "medium", "color": "#e0b25a", "on_click": False}
    point = raw.get("point", base["point"])
    w, h = world_size(data)
    if not (isinstance(point, list) and len(point) == 2):
        raise MapError("A label's place is [x, y]")
    label = {
        **base,
        "text": str(raw.get("text", base["text"]) or "").strip()[:80],
        "point": [round(_float(point[0], "x", 0, w), 1), round(_float(point[1], "y", 0, h), 1)],
        "pin": _choice(raw.get("pin", base["pin"]), LABEL_PINS, "Pin"),
        "side": _choice(raw.get("side", base["side"]), LABEL_SIDES, "Text side"),
        "size": _choice(raw.get("size", base["size"]), LABEL_SIZES, "Size"),
        "color": _color(raw.get("color", base["color"]), "Pin color"),
        "on_click": bool(raw.get("on_click", base["on_click"])),
        "visibility": visibility,
    }
    if not label["text"] and label["pin"] == "none":
        raise MapError("A label needs a text or a pin")
    if existing is None:
        labels.append(label)
    else:
        labels[labels.index(existing)] = label
    return label


def delete_label(data: dict, label_id: str) -> None:
    data["labels"] = [l for l in data.get("labels", []) if l["id"] != label_id]


TOKEN_KINDS = ("character", "item", "group", "custom")
MAX_TOKENS, MAX_TOKEN_SIZE = 100, 10  # size: n×n tiles on a square grid; hexes 1, 3, 7, 12, 19 and on
# Who may move a token on a map Set of the live Stage besides the DM (plan 58): nobody else, every player who sees it,
# its players (a character's players in control, an item's owners), everyone who sees it (viewers too); and when
MOVE_BY = ("dm", "players", "owners", "anyone")
MOVE_WHEN = ("always", "turn")  # turn: while its character is the current creature of a running turn order


def may_move(token: dict, role: str, owns: bool, on_turn: bool) -> bool:
    """Can a member (not the DM: the DM always can) move this token? `owns`: they're its players; `on_turn`: its
    character has the turn."""
    by = token.get("move_by", "dm")
    allowed = (by == "anyone" and role in ("player", "viewer")) or (by == "players" and role == "player") or \
        (by == "owners" and owns)
    return allowed and (token.get("move_when", "always") == "always" or on_turn)


def save_token(data: dict, raw: Any, visibility: dict) -> dict:
    """A mobile token on a tile: a character, an item, a group of characters, or a custom one (a name and a
    picture). It covers `size` tiles around its tile. The service checks `ref` and `file_id` belong to the Saga."""
    if not isinstance(raw, dict):
        raise MapError("A token is an object")
    tokens = data.setdefault("tokens", [])
    existing = next((t for t in tokens if t["id"] == raw.get("id")), None) if raw.get("id") else None
    if existing is None and len(tokens) >= MAX_TOKENS:
        raise MapError(f"At most {MAX_TOKENS} tokens on a map")
    base = existing or {"id": new_id(data, "token"), "kind": raw.get("kind"), "ref": None, "name": "", "file_id": None,
                        "tile": [0, 0], "size": 1}
    kind = _choice(base["kind"], TOKEN_KINDS, "Token kind")
    tile = list(_tile(raw.get("tile", base["tile"])))
    if not in_grid(data["grid"], tuple(tile)):
        raise MapError("That tile isn't on the grid")
    size = raw.get("size", base["size"])
    if isinstance(size, bool) or not isinstance(size, int) or not 1 <= size <= MAX_TOKEN_SIZE:
        raise MapError(f"A token covers 1 to {MAX_TOKEN_SIZE} tiles")
    token = {**base, "kind": kind, "tile": tile, "size": size, "visibility": visibility}
    # Plan 62: how far above its ground it is (map units), and whether others move through it freely
    elevation = raw.get("elevation", base.get("elevation", 0))
    if isinstance(elevation, bool) or not isinstance(elevation, (int, float)) or not 0 <= elevation <= MAX_ELEVATION:
        raise MapError(f"A token's elevation is 0 to {MAX_ELEVATION}")
    token["elevation"] = int(elevation) if elevation == int(elevation) else round(float(elevation), 2)
    token["unblocking"] = bool(raw.get("unblocking", base.get("unblocking", False)))
    token["move_by"] = _choice(raw.get("move_by", base.get("move_by", "dm")), MOVE_BY, "Moved by")
    token["move_when"] = _choice(raw.get("move_when", base.get("move_when", "always")), MOVE_WHEN, "When")
    if token["move_by"] == "owners" and kind not in ("character", "item"):
        raise MapError("Only a character's or an item's token has its players")
    if token["move_when"] == "turn" and kind != "character":
        raise MapError("Only a character's token has a turn")
    if kind == "custom":
        token["name"] = str(raw.get("name", base["name"]) or "").strip()[:40]
        token["file_id"] = raw.get("file_id", base["file_id"])
        if not token["name"] and token["file_id"] is None:
            raise MapError("A custom token needs a name or a picture")
        token["ref"] = None
    else:
        ref = raw.get("ref", base["ref"])
        if isinstance(ref, bool) or not isinstance(ref, int):
            raise MapError(f"Pick the {kind}")
        token.update({"ref": ref, "name": "", "file_id": None})
    if existing is None:
        tokens.append(token)
    else:
        tokens[tokens.index(existing)] = token
    return token


def move_token(data: dict, token_id: str, raw_tile: Any) -> dict:
    token = next((t for t in data.get("tokens", []) if t["id"] == token_id), None)
    if token is None:
        raise MapError("Token not found")
    tile = list(_tile(raw_tile))
    if not in_grid(data["grid"], tuple(tile)):
        raise MapError("That tile isn't on the grid")
    token["tile"] = tile
    return token


def delete_token(data: dict, token_id: str) -> dict | None:
    """Removes it; returns it (its custom picture goes too: the service deletes the file)."""
    token = next((t for t in data.get("tokens", []) if t["id"] == token_id), None)
    data["tokens"] = [t for t in data.get("tokens", []) if t["id"] != token_id]
    return token


def delete_region(data: dict, region_id: str) -> None:
    data["regions"] = [r for r in data["regions"] if r["id"] != region_id]


def clean_tiles(grid: dict, raw: Any, limit: int = 400) -> list[list[int]]:
    """A list of tiles on the grid (highlight, attention)."""
    if not isinstance(raw, list) or not raw or len(raw) > limit:
        raise MapError(f"Pick between 1 and {limit} tiles")
    tiles = [list(_tile(t)) for t in raw]
    if any(not in_grid(grid, tuple(t)) for t in tiles):
        raise MapError("Those tiles aren't on the grid")
    return tiles


def tiles_rect(grid: dict, tiles: list[list[int]]) -> tuple[float, float, float, float]:
    """Bounding box (x, y, w, h) in map px of some tiles."""
    points = [p for t in tiles for p in tile_polygon(grid, t[0], t[1])]
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
