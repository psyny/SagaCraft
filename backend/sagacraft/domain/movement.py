"""Movement on maps (plan 62): the Saga template's rules, and the evaluator that checks a planned move.

A system-agnostic spatial calculator: it says where a token can go, what a route costs and where it may stop, from
spatial data the DM sets (tile costs, elevations, walls, temporary effects, tokens' sizes and heights) and the rules
here. It never decides gameplay (no actions, conditions, falling, opportunity attacks). The browser has the same
evaluator (frontend/src/maps/movement.ts: routes, pathfinding, the reachable area); the server checks a member's move
with it. Keep the two the same.

Rules (the template's `movement`: one set for world maps, one for local maps; a map's painter kind picks):
- diagonals (square grids): uniform (1), alternating (1, 2, 1...: counted along the whole route), a multiplier, forbidden;
- corners: may a diagonal step cut past a blocked tile or a wall's corner;
- stacking: a tile's cost and the temporary effects on it: the highest, added or multiplied; footprint: a big token's
  tiles' costs: the highest or the average;
- sizes: ordered categories (name, tiles, height, the elevation ignored in each climb or drop, plan 63: how far its
  walking goes up or down in one step), the default one, and the character variable naming a character's size;
- passage: for allies (neutral counts as allied) and enemies: through smaller, equal or larger ones (at least
  `min_diff` sizes apart), the extra cost, whether a move may end there;
- squeeze: through a footprint up to `sizes` smaller, its extra cost, whether a move may end squeezed;
- vertical: the vertical distance (ignored, added, uniform: the larger, euclidean), the elevation step (plan 63: the
  walking step is each size's; an older single one is every size's);
- modes: walking, crawling, climbing, swimming, flying: allowed, the character variable of its own speed, its cost
  multiplier without that speed, whether terrain costs apply.

Elevations and heights are in the map's units (its grid's "ft", "m"...); a step's cost is in tiles.
"""
import copy
import math
import re
from typing import Any, Callable

from domain import map_paint

MAP_KINDS = ("world", "local")
MODES = ("walk", "crawl", "climb", "swim", "fly")
MODE_NAMES = {"walk": "Walking", "crawl": "Crawling", "climb": "Climbing", "swim": "Swimming", "fly": "Flying"}
SURFACE = ("walk", "crawl", "swim")  # follow the ground, within the walking step (climbing: at any height)
DIAGONALS = ("uniform", "alternating", "multiplier", "forbidden")
STACKING = ("highest", "add", "multiply")
FOOTPRINT = ("highest", "average")
VERTICAL = ("ignore", "additive", "uniform", "euclidean")
RELATIONS = ("ally", "enemy")
MAX_SIZES = 12
MAX_HEIGHT = 10000

DEFAULT_SIZES = [
    {"key": "tiny", "name": "Tiny", "tiles": 1, "height": 2.5, "ignore": 0, "walk": 2.5},
    {"key": "small", "name": "Small", "tiles": 1, "height": 4, "ignore": 0, "walk": 5},
    {"key": "medium", "name": "Medium", "tiles": 1, "height": 6, "ignore": 0, "walk": 5},
    {"key": "large", "name": "Large", "tiles": 2, "height": 10, "ignore": 0, "walk": 10},
    {"key": "huge", "name": "Huge", "tiles": 3, "height": 15, "ignore": 0, "walk": 15},
    {"key": "gargantuan", "name": "Gargantuan", "tiles": 4, "height": 20, "ignore": 0, "walk": 20},
]
DEFAULT_WALK = {s["key"]: s["walk"] for s in DEFAULT_SIZES}
DEFAULT_RULES = {
    "diagonals": "uniform", "diagonal_multiplier": 1.5, "corners": True,
    "stacking": "highest", "footprint": "highest",
    "sizes": DEFAULT_SIZES, "default_size": "medium", "size_variable": None,
    "passage": {
        "ally": {"smaller": True, "equal": True, "larger": True, "min_diff": 0, "cost": 1, "stop": False},
        "enemy": {"smaller": True, "equal": False, "larger": True, "min_diff": 2, "cost": 1, "stop": False},
    },
    "squeeze": {"allowed": True, "sizes": 1, "cost": 1, "stop": True},
    "vertical": {"distance": "uniform", "step": 5},
    "modes": [
        {"key": "walk", "on": True, "speed": None, "cost": 1, "terrain": True},
        {"key": "crawl", "on": True, "speed": None, "cost": 2, "terrain": True},
        {"key": "climb", "on": True, "speed": None, "cost": 2, "terrain": True},
        {"key": "swim", "on": True, "speed": None, "cost": 2, "terrain": True},
        {"key": "fly", "on": False, "speed": None, "cost": 1, "terrain": False},
    ],
}


class MovementError(ValueError):
    pass


def default_movement() -> dict:
    return {kind: copy.deepcopy(DEFAULT_RULES) for kind in MAP_KINDS}


def merge(base: Any, changes: Any) -> Any:
    """Changes over a rule set: objects merged key by key, anything else (lists too) replaced."""
    if not isinstance(base, dict) or not isinstance(changes, dict):
        return copy.deepcopy(changes)
    out = copy.deepcopy(base)
    for key, value in changes.items():
        out[key] = merge(out.get(key), value) if isinstance(value, dict) else copy.deepcopy(value)
    return out


def _choice(value: Any, options: tuple, label: str) -> str:
    if value not in options:
        raise MovementError(f"{label}: one of {', '.join(options)}")
    return value


def _number(value: Any, label: str, low: float, high: float, halves: bool = False) -> float | int:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
        raise MovementError(f"{label}: a number from {low:g} to {high:g}")
    if halves and (value * 2) % 1:
        raise MovementError(f"{label}: by halves (1, 1.5, 2...)")
    value = round(float(value), 2)
    return int(value) if value == int(value) else value


def _int(value: Any, label: str, low: int, high: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise MovementError(f"{label}: a whole number from {low} to {high}")
    return value


def _slug(name: str, taken: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_") or "size"
    key, n = base, 2
    while key in taken:
        key, n = f"{base}_{n}", n + 1
    return key


def clean_rules(raw: Any, numbers: set[str] | None = None, texts: set[str] | None = None) -> dict:
    """A rule set over the defaults, checked. `numbers`, `texts`: the character variables a mode's speed and the size
    may name (None: not checked here)."""
    rules = merge(DEFAULT_RULES, raw if isinstance(raw, dict) else {})
    out: dict[str, Any] = {
        "diagonals": _choice(rules["diagonals"], DIAGONALS, "Diagonals"),
        "diagonal_multiplier": _number(rules["diagonal_multiplier"], "Diagonal cost", 1, 3),
        "corners": bool(rules["corners"]),
        "stacking": _choice(rules["stacking"], STACKING, "Difficult terrain"),
        "footprint": _choice(rules["footprint"], FOOTPRINT, "A big token's tiles"),
    }
    sizes = rules["sizes"]
    # (before plan 63 the walking step was one for every size: a size without its own takes it)
    old_walk = ((raw or {}).get("vertical") or {}).get("walk") if isinstance(raw, dict) else None
    given_sizes = isinstance(raw, dict) and isinstance(raw.get("sizes"), list)
    if not isinstance(sizes, list) or not 1 <= len(sizes) <= MAX_SIZES:
        raise MovementError(f"1 to {MAX_SIZES} sizes")
    taken: set[str] = set()
    out["sizes"] = []
    for raw_size in sizes:
        if not isinstance(raw_size, dict):
            raise MovementError("A size is an object")
        name = str(raw_size.get("name") or "").strip()[:40]
        if not name:
            raise MovementError("A size needs a name")
        key = str(raw_size.get("key") or "").strip()[:40] or _slug(name, taken)
        if key in taken:
            raise MovementError(f"Two sizes are '{key}'")
        taken.add(key)
        if "walk" in raw_size and (given_sizes or old_walk is None):
            walk = raw_size["walk"]
        else:
            walk = old_walk if old_walk is not None else DEFAULT_WALK.get(key, 5)
        out["sizes"].append({"key": key, "name": name, "tiles": _int(raw_size.get("tiles", 1), f"{name}: tiles", 1, 10),
                             "height": _number(raw_size.get("height", 6), f"{name}: height", 0.5, MAX_HEIGHT),
                             "ignore": _number(raw_size.get("ignore", 0), f"{name}: elevation ignored", 0, MAX_HEIGHT),
                             "walk": _number(walk, f"{name}: walking up or down", 0, MAX_HEIGHT)})
    default = rules.get("default_size")
    out["default_size"] = default if default in taken else ("medium" if "medium" in taken else out["sizes"][0]["key"])
    size_variable = rules.get("size_variable") or None
    if size_variable is not None and (not isinstance(size_variable, str) or (texts is not None and size_variable not in texts)):
        raise MovementError("The size variable: a character's text or choice variable")
    out["size_variable"] = size_variable
    passage = rules["passage"]
    out["passage"] = {}
    for relation in RELATIONS:
        p = passage.get(relation) if isinstance(passage, dict) else None
        if not isinstance(p, dict):
            raise MovementError(f"Passage rules for {relation}s")
        label = "Allies" if relation == "ally" else "Enemies"
        out["passage"][relation] = {
            "smaller": bool(p["smaller"]), "equal": bool(p["equal"]), "larger": bool(p["larger"]),
            "min_diff": _int(p["min_diff"], f"{label}: the least size difference", 0, 5),
            "cost": _number(p["cost"], f"{label}: the extra cost", 0, 10, halves=True), "stop": bool(p["stop"]),
        }
    s = rules["squeeze"]
    out["squeeze"] = {"allowed": bool(s["allowed"]), "sizes": _int(s["sizes"], "Squeezing: sizes", 1, 3),
                      "cost": _number(s["cost"], "Squeezing: the extra cost", 0, 10, halves=True), "stop": bool(s["stop"])}
    v = rules["vertical"]
    out["vertical"] = {"distance": _choice(v["distance"], VERTICAL, "Vertical distance"),
                       "step": _number(v["step"], "The elevation step", 0.5, 1000)}
    modes = rules["modes"]
    if not isinstance(modes, list):
        raise MovementError("Movement modes: a list")
    given = {m.get("key"): m for m in modes if isinstance(m, dict)}
    defaults = {m["key"]: m for m in DEFAULT_RULES["modes"]}
    out["modes"] = []
    for key in MODES:  # every mode, in this order
        m = {**defaults[key], **(given.get(key) or {})}
        speed = m.get("speed") or None
        if speed is not None and (not isinstance(speed, str) or (numbers is not None and speed not in numbers)):
            raise MovementError(f"{MODE_NAMES[key]}: its speed is a character's number variable")
        out["modes"].append({"key": key, "on": bool(m["on"]), "speed": speed,
                             "cost": _number(m["cost"], f"{MODE_NAMES[key]}: its cost", 1, 10, halves=True),
                             "terrain": bool(m["terrain"])})
    if not any(m["on"] for m in out["modes"]):
        raise MovementError("Allow at least one movement mode")
    return out


TACTICAL_STYLES = ("board", "radar")


def clean_tactical(raw: Any) -> dict:
    """The tactical map's look per map kind (plan 65): "board" (an army's board: shaded blocks) or "radar" (a sci-fi
    wireframe)."""
    raw = raw if isinstance(raw, dict) else {}
    out = {}
    for kind in MAP_KINDS:
        entry = raw.get(kind)
        style = entry.get("style", "board") if isinstance(entry, dict) else "board" if entry is None else None
        if style not in TACTICAL_STYLES:
            raise MovementError(f"The tactical map's style: {' or '.join(TACTICAL_STYLES)}")
        out[kind] = {"style": style}
    return out


def clean_movement(raw: Any, numbers: set[str] | None = None, texts: set[str] | None = None) -> dict:
    """The template's movement: a rule set per map kind (older templates: the defaults)."""
    raw = raw if isinstance(raw, dict) else {}
    unknown = set(raw) - set(MAP_KINDS)
    if unknown:
        raise MovementError(f"Movement rules are for {' and '.join(MAP_KINDS)} maps")
    return {kind: clean_rules(raw.get(kind), numbers, texts) for kind in MAP_KINDS}


def size_index(rules: dict, value: Any = None, tiles: int = 1) -> int:
    """A token's size: the category its character's size variable names (its key or name), else the first category
    covering its tiles (the default one first), else the default one."""
    sizes = rules["sizes"]
    if isinstance(value, str) and value.strip():
        wanted = value.strip().lower()
        for i, s in enumerate(sizes):
            if wanted in (s["key"].lower(), s["name"].lower()):
                return i
    default = next((i for i, s in enumerate(sizes) if s["key"] == rules["default_size"]), 0)
    if sizes[default]["tiles"] == tiles:
        return default
    return next((i for i, s in enumerate(sizes) if s["tiles"] == tiles), default)


def mode_of(rules: dict, key: Any) -> dict:
    mode = next((m for m in rules["modes"] if m["key"] == key), None)
    if mode is None or not mode["on"]:
        raise MovementError("That movement mode isn't allowed here")
    return mode


# -- the evaluator ----------------------------------------------------------------------------------------------------

Tile = tuple[int, int]


def footprint(grid: dict, tile: Tile, size: int) -> list[Tile]:
    """The tiles a token of `size` covers from its tile (mirrors MapTokens.tokenTiles): square n×n from its top left;
    hex a disc (odd sizes) or the hexes around a corner (even); off the grid too."""
    c, r = tile
    if size <= 1:
        return [(c, r)]
    if grid["type"] != "hex":
        return [(c + dc, r + dr) for dr in range(size) for dc in range(size)]
    if size % 2:
        return _hex_disc(tile, (size - 1) // 2)
    from domain.maps import hex_radius, tile_center

    big_r = hex_radius(grid)
    x, y = tile_center(grid, c, r)
    corner = (x + grid["size"] / 2, y + big_r / 2)
    reach = big_r * (math.sqrt(3) * size / 2 - 0.72) * 1.01
    out = []
    for cc, rr in _hex_disc(tile, size // 2 + 1):
        px, py = tile_center(grid, cc, rr)
        if math.hypot(px - corner[0], py - corner[1]) <= reach:
            out.append((cc, rr))
    return out


def _hex_disc(tile: Tile, radius: int) -> list[Tile]:
    c, r = tile

    def cube(cc: int, rr: int) -> tuple[int, int, int]:
        q = cc - (rr - (rr & 1)) // 2
        return q, rr, -q - rr

    q0, r0, s0 = cube(c, r)
    out = []
    for rr in range(r - radius, r + radius + 1):
        for cc in range(c - radius - 1, c + radius + 2):
            q, r1, s = cube(cc, rr)
            if max(abs(q - q0), abs(r1 - r0), abs(s - s0)) <= radius:
                out.append((cc, rr))
    return out


def wall_key(grid: dict, a: Tile, b: Tile) -> str | None:
    """The wall key of the edge between two touching tiles ("c,r,d" on the tile that keeps it), None: no edge."""
    d = map_paint.direction(grid, a, b)
    if d is None:
        return None
    slot = map_paint.edge_slot(grid, a[0], a[1], d)
    if slot is None:
        return None
    index, k, _ = slot
    return f"{index % grid['cols']},{index // grid['cols']},{map_paint.own_edges(grid)[k]}"


def _key(tile: Tile) -> str:
    return f"{tile[0]},{tile[1]}"


class Context:
    """What moves are checked against: the grid, the rules, a layer's costs, elevations, walls and active effects, and
    the other tokens (as the mover's member sees them). `known`: tiles the mover's member knows (None: all)."""

    def __init__(self, grid: dict, rules: dict, moves: dict, elevation: dict, walls: list | set, effects: list,
                 tokens: list[dict], known: Callable[[Tile], bool] | None = None):
        self.grid, self.rules, self.moves, self.elevation = grid, rules, moves or {}, elevation or {}
        self.walls = set(walls or ())
        self.effects = [(set(_key(tuple(t)) for t in e["tiles"]), e["cost"]) for e in effects or []]
        self.tokens = tokens
        self.known = known
        self.unit = float(grid.get("unit_size") or 0) or 1.0

    def inside(self, tile: Tile) -> bool:
        return 0 <= tile[0] < self.grid["cols"] and 0 <= tile[1] < self.grid["rows"]

    def ground(self, tiles: list[Tile]) -> float:
        return max((float(self.elevation.get(_key(t), 0)) for t in tiles if self.inside(t)), default=0.0)

    def blocked(self, tile: Tile, fly: bool) -> bool:
        """Nothing moves into it; a flyer over one with a height (its elevation)."""
        return self.inside(tile) and self.moves.get(_key(tile)) == "x" and not (fly and float(self.elevation.get(_key(tile), 0)) > 0)

    def wall(self, a: Tile, b: Tile) -> bool:
        if not (self.inside(a) and self.inside(b)):
            return False
        key = wall_key(self.grid, a, b)
        return key is not None and key in self.walls

    def terrain(self, tile: Tile, ignore_effects: bool) -> float:
        cost = self.moves.get(_key(tile))
        base = 1.0 if cost in (None, "x") else float(cost)
        mults = [] if ignore_effects else [m for tiles, m in self.effects if _key(tile) in tiles]
        if not mults:
            return base
        stacking = self.rules["stacking"]
        if stacking == "add":
            return base + sum(m - 1 for m in mults)
        if stacking == "multiply":
            return base * math.prod(mults)
        return max([base, *mults])


def _stand_on(ctx: Context, tiles: list[Tile], fly: bool) -> str | None:
    """Can a footprint stand there: none of its tiles blocked, no wall between two of them (None: yes)."""
    from domain.maps import neighbours

    if any(ctx.blocked(t, fly) for t in tiles):
        return "blocked"
    own = {_key(t) for t in tiles}
    for t in tiles:
        if not ctx.inside(t):
            continue
        for n in neighbours(ctx.grid, *t):
            if _key(n) in own and ctx.wall(t, n):
                return "wall"
    return None


def _moved(grid: dict, tile: Tile, here: Tile, to: Tile) -> Tile:
    """A tile moved the way the token's own tile moves (square: the same columns and rows; hex: the same cube step)."""
    c, r = tile
    if grid["type"] != "hex":
        return c + to[0] - here[0], r + to[1] - here[1]

    def q(cc: int, rr: int) -> int:
        return cc - (rr - (rr & 1)) // 2

    dq, dr = q(*to) - q(*here), to[1] - here[1]
    nr = r + dr
    return q(c, r) + dq + (nr - (nr & 1)) // 2, nr


def _crossing(ctx: Context, here: Tile, to: Tile, n: int, diagonal: bool, fly: bool) -> str | None:
    """Does a footprint of `n` cross a wall from its tile to the next (every tile moving the same way)? A diagonal
    passes a corner by the rules: cutting it allowed while one side is open, else both."""
    grid = ctx.grid
    start_tiles = footprint(grid, here, n)
    own = {_key(t) for t in start_tiles} | {_key(t) for t in footprint(grid, to, n)}
    for a in start_tiles:
        b = _moved(grid, a, here, to)
        if not diagonal:
            if ctx.wall(a, b):
                return "wall"
            continue
        x, y = (b[0], a[1]), (a[0], b[1])
        open_x = not ctx.wall(a, x) and not ctx.wall(x, b) and not (_key(x) not in own and ctx.blocked(x, fly))
        open_y = not ctx.wall(a, y) and not ctx.wall(y, b) and not (_key(y) not in own and ctx.blocked(y, fly))
        if not ((open_x or open_y) if ctx.rules["corners"] else (open_x and open_y)):
            return "wall"
    return None


def start(ctx: Context, mover: dict) -> dict:
    """A mover's state where it stands: its tile, its height (its ground and its elevation over it), the diagonals'
    count (alternating)."""
    tile = tuple(mover["tile"])
    return {"tile": tile, "z": ctx.ground(footprint(ctx.grid, tile, mover["size"])) + float(mover.get("elevation") or 0),
            "parity": 0}


def step(ctx: Context, mover: dict, state: dict, to: Tile, ignore_tokens: bool = False, ignore_effects: bool = False) -> dict | str:
    """One step to a touching tile: the new state, what it costs, the vertical distance it covers (less the size's
    ignored elevation) and whether the move could end there; or why it can't be taken."""
    grid, rules = ctx.grid, ctx.rules
    here = state["tile"]
    to = (int(to[0]), int(to[1]))
    d = map_paint.direction(grid, here, to)
    if d is None or not ctx.inside(to):
        return "far"
    square = grid["type"] != "hex"
    diagonal = square and d % 2 == 1
    if diagonal and rules["diagonals"] == "forbidden":
        return "diagonal"
    if ctx.known is not None and not ctx.known(to):
        return "unknown"
    mode = mode_of(rules, mover["mode"])
    fly = mode["key"] == "fly"
    # The footprint: the whole token where it stands on its tiles and crosses no wall getting there, else (squeezing)
    # the first narrower one that does. A wall between two of its own tiles counts too: a channel walled in on both
    # sides is too narrow for a big token (plan 63)
    sizes = [mover["size"]]
    if rules["squeeze"]["allowed"]:
        sizes += [n for n in range(mover["size"] - 1, max(0, mover["size"] - rules["squeeze"]["sizes"] - 1), -1) if n >= 1]
    size, tiles, fail = mover["size"], [], None
    for n in sizes:
        at = footprint(grid, to, n)
        why = _stand_on(ctx, at, fly) or _crossing(ctx, here, to, n, diagonal, fly)
        if why:
            fail = fail or why
            continue
        size, tiles, fail = n, at, None
        break
    if fail or not tiles:
        return fail or "blocked"
    squeezed = size < mover["size"]
    # Height: on the ground (its elevation over it kept); a flyer keeps its height, rising over higher ground
    g = ctx.ground(tiles)
    z = max(state["z"], g) if fly else g + float(mover.get("elevation") or 0)
    dz = z - state["z"]
    if mode["key"] in SURFACE and abs(dz) > float(mover.get("walk", 5)) + 1e-9:  # its size's walking step
        return "steep"
    # Other tokens whose footprint and height overlap: the passage rules by relation and size
    extra, stop = 0.0, True
    if not ignore_tokens:
        mine = {_key(t) for t in tiles}
        enemies = set(mover.get("enemies") or ())
        for other in ctx.tokens:
            if other["id"] == mover["id"] or other.get("unblocking"):
                continue
            theirs = footprint(grid, tuple(other["tile"]), other["size"])
            if not mine & {_key(t) for t in theirs}:
                continue
            base = ctx.ground(theirs) + float(other.get("elevation") or 0)
            if not (base < z + mover["height"] and z < base + other["height"]):
                continue
            p = rules["passage"]["enemy" if other["id"] in enemies else "ally"]
            diff = other["size_index"] - mover["size_index"]
            ok = p["equal"] if diff == 0 else (p["larger"] if diff > 0 else p["smaller"]) and abs(diff) >= max(1, p["min_diff"])
            if not ok:
                return "creature"
            extra, stop = max(extra, p["cost"]), stop and p["stop"]
    if squeezed:
        extra += rules["squeeze"]["cost"]
        stop = stop and rules["squeeze"]["stop"]
    # What it costs: its distance (diagonals; height by the rules) × the terrain × the mode, plus passing and squeezing
    parity = state["parity"]
    h = 1.0
    if diagonal:
        if rules["diagonals"] == "multiplier":
            h = rules["diagonal_multiplier"]
        elif rules["diagonals"] == "alternating":
            h, parity = (2.0 if parity else 1.0), parity ^ 1
    vertical = max(0.0, abs(dz) - mover.get("ignore", 0))
    v = vertical / ctx.unit
    policy = rules["vertical"]["distance"]
    distance = h + v if policy == "additive" else max(h, v) if policy == "uniform" else math.hypot(h, v) if policy == "euclidean" else h
    terrain = 1.0
    if mode["terrain"]:
        costs = [ctx.terrain(t, ignore_effects) for t in tiles if ctx.inside(t)] or [1.0]
        terrain = max(costs) if rules["footprint"] == "highest" else sum(costs) / len(costs)
    multiplier = 1.0 if mover.get("own_speed") else mode["cost"]
    cost = distance * terrain * multiplier + extra
    return {"tile": to, "z": z, "parity": parity, "cost": cost, "vertical": vertical, "stop": stop, "squeezed": squeezed}


REASONS = {
    "far": "Each step goes to a tile touching the last one",
    "diagonal": "No diagonal steps here",
    "unknown": "Only through tiles you know",
    "blocked": "That route crosses a blocked tile",
    "steep": "Too steep to walk there (climb or fly)",
    "wall": "A wall is in the way",
    "creature": "A creature is in the way",
}


def check_route(ctx: Context, mover: dict, path: Any, ignore_tokens: bool = False, ignore_effects: bool = False,
                max_steps: int = 200) -> dict:
    """A planned move, step by step: its tiles, what it costs (tiles), the vertical distance covered and the height
    it ends at; refused (MovementError) when a step can't be taken or the move can't end there."""
    if not isinstance(path, list) or not 1 <= len(path) <= max_steps:
        raise MovementError(f"A route is 1 to {max_steps} tiles")
    state = start(ctx, mover)
    route, cost, vertical, last = [], 0.0, 0.0, None
    for raw in path:
        try:
            tile = (int(raw[0]), int(raw[1]))
        except (TypeError, ValueError, IndexError):
            raise MovementError("A tile is [column, row]") from None
        result = step(ctx, mover, state, tile, ignore_tokens, ignore_effects)
        if isinstance(result, str):
            raise MovementError(REASONS[result])
        route.append(list(tile))
        cost += result["cost"]
        vertical += result["vertical"]
        state, last = result, result
    if last is not None and not last["stop"]:
        raise MovementError("It can't end its move there")
    return {"route": route, "cost": round(cost, 3), "vertical": round(vertical, 3), "z": state["z"],
            "ground": ctx.ground(footprint(ctx.grid, state["tile"], mover["size"]))}
