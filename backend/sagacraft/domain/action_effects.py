"""Action effects (plan 141): what a Stage plays over a character when something is done, in the "Simplified" style
of the EFX - Actions Set. Pure rules: the catalogue of layers, the checks, the examples, which effect plays for what.

An effect is built by hand on the EFX page: a stack of **layers** (a flame, sparks, a magic circle...), each with its
colour and its numbers. Every number is a **range**: each time the effect plays, and for each character it plays on,
a value is drawn inside it, so no two plays look the same.

    {"name", "seconds": [low, high], "level": bool,
     "plays": [{"type": "kind" | "category" | "action", "key"}],
     "layers": [{"type", "blend": "light" | "solid", "start": 0..90, "length": 10..100,
                 "color": {"source": "picked" | "player" | "group" | "archetype", "color": "#rrggbb",
                           "light": [from, to], "hue": [from, to]},
                 "params": {key: [low, high] | a choice}}]}

- `plays`: what it plays for: an action of the template, an archetype category (every spell), or a whole kind of
  action. The most specific wins: action, then category, then kind. One effect per target.
- `level`: the level used is written at its centre.
- A layer's `start` and `length` are shares (%) of the effect's time. Its colour is picked, or comes from who it
  plays on (the character's player, its group) or from what was used (the archetype's colour), `color` then being
  what is used when there is none. `light` (lighter or darker) and `hue` shift it, each a range the layer runs
  through in its own way (`shift` in the catalogue: a fire from its outer edge to its heart, each spark a colour of its own).

Nothing here reads a spell's sigil.
"""
from __future__ import annotations

import re
from typing import Any

from domain.actions import KINDS

MAX_LAYERS = 6
MAX_PLAYS = 40
SECONDS = (0.5, 8.0, (1.6, 2.2))  # least, most, a new effect's
SOURCES = ("picked", "player", "group", "archetype")
BLENDS = ("light", "solid")
TARGETS = ("action", "category", "kind")  # most specific first
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_KEY = re.compile(r"^[a-z][a-z0-9_]{0,59}$")


class EffectError(ValueError):
    pass


def _range(key: str, label: str, low: float, high: float, default: tuple[float, float], hint: str = "") -> dict:
    return {"key": key, "label": label, "type": "range", "min": low, "max": high, "default": list(default), **({"hint": hint} if hint else {})}


def _choice(key: str, label: str, options: list[list[str]], default: str) -> dict:
    return {"key": key, "label": label, "type": "choice", "options": options, "default": default}


_INTENSITY = _range("intensity", "Intensity", 0, 100, (60, 80))
_SIZE = _range("size", "Size", 10, 100, (55, 70))
_SPEED = _range("speed", "Speed", 0, 100, (40, 60))
_CHAOS = _range("chaos", "Chaos", 0, 100, (30, 60), "How unruly it is")
_SOFT = _range("soft", "Softness", 0, 100, (0, 0), "0: crisp bands of colour, like a painted flame; higher: blurred into each other")

# The layers: name, what it is, its settings. The browser has a drawing for each (frontend/src/efx/actions/layers.ts)
LAYERS: dict[str, dict] = {
    "flame": {"name": "Flame", "hint": "A tongue of fire rising over the character, then gone", "shift": "from its outer edge to its heart",
              "params": [_INTENSITY, _SIZE, _SPEED, _CHAOS, _SOFT]},
    "fireball": {"name": "Fireball", "hint": "A ball on fire at the centre, its flames licking upwards", "shift": "from its outer edge to its heart",
                 "params": [_INTENSITY, _SIZE, _SPEED, _CHAOS, _SOFT]},
    "wildfire": {"name": "Wildfire", "hint": "Flames over the whole character: a few wisps at low intensity, a wall of fire at high",
                 "shift": "from the flames' outer edge to their heart",
                 "params": [_range("intensity", "Intensity", 0, 100, (55, 75), "Low: sparse wisps; high: a wall of fire"),
                            _range("size", "Height", 10, 100, (55, 75)), _SPEED, _CHAOS, _SOFT]},
    "glow": {"name": "Glow", "hint": "A soft light behind everything", "shift": "from its centre to its edge",
             "params": [_INTENSITY, _SIZE, _range("speed", "Pulse", 0, 100, (20, 40))]},
    "circle": {"name": "Magic circle", "hint": "A drawn circle with a star inside; the level is written at its centre",
               "shift": "from its centre to its outer ring",
               "params": [_INTENSITY, _SIZE, _range("speed", "Spin", 0, 100, (15, 35)), _range("amount", "Points", 3, 8, (5, 6))]},
    "ring": {"name": "Shockwave", "hint": "A ring that grows out from the centre", "shift": "as it grows",
             "params": [_INTENSITY, _SIZE, _range("width", "Thickness", 5, 100, (25, 40)), _CHAOS]},
    "rays": {"name": "Rays", "hint": "Beams of light from the centre", "shift": "each ray a colour of its own",
             "params": [_range("amount", "How many", 4, 24, (9, 14)), _INTENSITY, _SIZE, _range("speed", "Turn", 0, 100, (10, 30)), _CHAOS]},
    "sparks": {"name": "Sparks", "hint": "Quick bright streaks", "shift": "each spark a colour of its own",
               "params": [_range("amount", "How many", 4, 28, (14, 22)), _INTENSITY, _range("size", "Reach", 10, 100, (55, 70)),
                          _range("width", "Thickness", 0, 100, (35, 50)),
                          _range("trail", "Trail", 0, 100, (25, 40), "How long a trail each one leaves on its path (0: none)"),
                          _range("flare", "Flare", 0, 100, (0, 0), "A star of light on each one (0: none)"),
                          _SPEED, _CHAOS,
                          _choice("direction", "They fly", [["out", "Outwards"], ["up", "Upwards"], ["in", "Inwards"]], "out")]},
    "motes": {"name": "Motes", "hint": "Slow lights drifting up", "shift": "each mote a colour of its own",
              "params": [_range("amount", "How many", 4, 28, (10, 18)), _INTENSITY, _SIZE,
                         _choice("shape", "Shape", [["round", "Round"], ["star", "Star"], ["diamond", "Diamond"], ["ring", "Ring"],
                                                     ["skull", "Skull"], ["bone", "Bone"], ["heart", "Heart"]], "round"),
                         _range("trail", "Trail", 0, 100, (0, 0), "How long a trail each one leaves on its path (0: none)"),
                         _SPEED, _CHAOS]},
    "drops": {"name": "Drops", "hint": "Drops falling down the character", "shift": "each drop a colour of its own",
              "params": [_range("amount", "How many", 4, 28, (8, 14)), _INTENSITY, _SIZE, _SPEED, _CHAOS]},
    "splashes": {"name": "Splashes", "hint": "Blood, water, any liquid: it bursts from a few spots, drops flying and falling",
                 "shift": "each drop and each splash a colour of its own",
                 "params": [_range("amount", "How many", 4, 28, (14, 22)), _INTENSITY, _SIZE,
                            _range("speed", "Force", 0, 100, (45, 65), "How hard the drops are thrown"),
                            _range("chaos", "Spread", 0, 100, (40, 65), "Low: thrown upwards; high: every way")]},
    "vines": {"name": "Vines", "hint": "Vines, roots or tentacles that sprout from the bottom, grow up and wiggle",
              "shift": "from their roots to their tips",
              "params": [_range("amount", "How many", 1, 8, (3, 5)), _INTENSITY,
                         _range("size", "Growth", 10, 100, (55, 75), "How high they grow"),
                         _range("width", "Thickness", 0, 100, (45, 65)),
                         _range("chaos", "Wiggle", 0, 100, (40, 65), "How much they sway"),
                         _range("speed", "Wiggle speed", 0, 100, (35, 55))]},
    "mist": {"name": "Mist", "hint": "A drifting haze", "shift": "through the haze, thin to thick",
             "params": [_INTENSITY, _SIZE, _SPEED, _CHAOS]},
    "arcs": {"name": "Lightning", "hint": "Jagged arcs from the centre", "shift": "each flash a colour of its own",
             "params": [_range("amount", "How many", 1, 6, (2, 4)), _INTENSITY, _SIZE, _SPEED, _CHAOS]},
}


def catalog() -> dict:
    return {"layers": LAYERS, "order": list(LAYERS), "max_layers": MAX_LAYERS, "sources": list(SOURCES),
            "seconds": {"min": SECONDS[0], "max": SECONDS[1]},
            "examples": [{"key": k, "name": v["name"]} for k, v in EXAMPLES.items()]}


def _number(raw: Any, low: float, high: float, label: str) -> float:
    if isinstance(raw, bool) or not isinstance(raw, (int, float)) or not low <= raw <= high:
        raise EffectError(f"{label}: from {low} to {high}")
    return round(float(raw), 2)


def _pair(raw: Any, low: float, high: float, label: str) -> list[float]:
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        raw = [raw, raw]
    if not isinstance(raw, (list, tuple)) or len(raw) != 2:
        raise EffectError(f"{label}: a range, from {low} to {high}")
    a, b = _number(raw[0], low, high, label), _number(raw[1], low, high, label)
    return [min(a, b), max(a, b)]


def clean_color(raw: Any) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    source = raw.get("source", "picked")
    if source not in SOURCES:
        raise EffectError(f"A colour comes from one of {list(SOURCES)}")
    color = raw.get("color", "#ffd27a")
    if not isinstance(color, str) or not _HEX.match(color):
        raise EffectError("A colour is like #a1b2c3")
    # Each shift is a range (one number: that shift all through)
    return {"source": source, "color": color.lower(),
            "light": [int(n) for n in _pair(raw.get("light", 0), -50, 50, "Lighter or darker")],
            "hue": [int(n) for n in _pair(raw.get("hue", 0), -180, 180, "Hue shift")]}


def new_layer(kind: str, /, **changes) -> dict:
    spec = LAYERS[kind]
    layer = {"type": kind, "blend": "light", "start": 0, "length": 100, "color": clean_color(None),
             "params": {p["key"]: (list(p["default"]) if p["type"] == "range" else p["default"]) for p in spec["params"]}}
    params = changes.pop("params", {})
    return {**layer, **changes, "params": {**layer["params"], **params}}


def clean_layer(raw: Any) -> dict:
    if not isinstance(raw, dict) or raw.get("type") not in LAYERS:
        raise EffectError(f"A layer is one of {list(LAYERS)}")
    spec = LAYERS[raw["type"]]
    given = raw.get("params") if isinstance(raw.get("params"), dict) else {}
    params: dict[str, Any] = {}
    for p in spec["params"]:
        value = given.get(p["key"], p["default"])
        if p["type"] == "range":
            params[p["key"]] = _pair(value, p["min"], p["max"], f"{spec['name']}: {p['label']}")
        else:
            if value not in [o[0] for o in p["options"]]:
                raise EffectError(f"{spec['name']}: {p['label']}: one of {[o[0] for o in p['options']]}")
            params[p["key"]] = value
    blend = raw.get("blend", "light")
    if blend not in BLENDS:
        raise EffectError(f"A layer adds its light or is solid: one of {list(BLENDS)}")
    start = int(_number(raw.get("start", 0), 0, 90, "Starts at"))
    length = int(_number(raw.get("length", 100), 10, 100, "Lasts"))
    return {"type": raw["type"], "blend": blend, "start": start, "length": min(length, 100 - start) if start + length > 100 else length,
            "color": clean_color(raw.get("color")), "params": params}


def clean_plays(raw: Any) -> list[dict]:
    """What an effect plays for, each target once. Keys are the template's: one that is gone simply never matches."""
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_PLAYS:
        raise EffectError(f"Plays for: a list of at most {MAX_PLAYS}")
    out: list[dict] = []
    for item in raw:
        kind, key = (item or {}).get("type") if isinstance(item, dict) else None, (item or {}).get("key") if isinstance(item, dict) else None
        if kind not in TARGETS or not isinstance(key, str) or not _KEY.match(key) or (kind == "kind" and key not in KINDS):
            raise EffectError("Plays for: an action, a category or a kind of action")
        if not any(p["type"] == kind and p["key"] == key for p in out):
            out.append({"type": kind, "key": key})
    return out


def clean(raw: Any, current: dict | None = None) -> dict:
    """An effect's data with these changes, checked whole."""
    raw = raw if isinstance(raw, dict) else {}
    start = {"seconds": list(SECONDS[2]), "level": False, "plays": [], "layers": []}
    out = {key: (current or {}).get(key, value) for key, value in start.items()}
    if "seconds" in raw:
        out["seconds"] = _pair(raw["seconds"], SECONDS[0], SECONDS[1], "Seconds")
    if "level" in raw:
        if not isinstance(raw["level"], bool):
            raise EffectError("level: on or off")
        out["level"] = raw["level"]
    if "plays" in raw:
        out["plays"] = clean_plays(raw["plays"])
    if "layers" in raw:
        if not isinstance(raw["layers"], list) or len(raw["layers"]) > MAX_LAYERS:
            raise EffectError(f"At most {MAX_LAYERS} layers")
        out["layers"] = [clean_layer(layer) for layer in raw["layers"]]
    else:
        out["layers"] = [{**layer, "color": clean_color(layer.get("color"))} for layer in out["layers"]]
    return out


def match(effects: list[tuple[Any, dict]], kind: str | None, category: str | None, action: str | None) -> Any:
    """Which effect plays: `effects` are (id, data) in the order they were made. The most specific target wins."""
    wanted = {"action": action, "category": category, "kind": kind}
    for target in TARGETS:
        if not wanted[target]:
            continue
        for ident, data in effects:
            if any(p["type"] == target and p["key"] == wanted[target] for p in data.get("plays") or []):
                return ident
    return None


def for_play(data: dict) -> dict:
    """An effect as browsers play it: every range as shares (0..1) of what its setting allows."""
    layers = []
    for layer in data.get("layers") or []:
        spec = LAYERS.get(layer.get("type"))
        if spec is None:
            continue
        params: dict[str, Any] = {}
        for p in spec["params"]:
            value = layer["params"].get(p["key"], p["default"])
            if p["type"] == "range":
                span = (p["max"] - p["min"]) or 1
                params[p["key"]] = [round((value[0] - p["min"]) / span, 4), round((value[1] - p["min"]) / span, 4)]
            else:
                params[p["key"]] = value
        layers.append({"type": layer["type"], "solid": layer.get("blend") == "solid", "start": layer["start"] / 100,
                       "length": layer["length"] / 100, "color": clean_color(layer.get("color")), "params": params})
    return {"seconds": data["seconds"], "level": data["level"], "layers": layers}


def _color(source: str, color: str, light: Any = 0, hue: Any = 0) -> dict:
    return clean_color({"source": source, "color": color, "light": light, "hue": hue})


# Effects to start from
EXAMPLES: dict[str, dict] = {
    "spell": {"name": "Spell cast", "seconds": [1.8, 2.4], "level": True, "layers": [
        new_layer("glow", color=_color("archetype", "#8f7bff"), params={"intensity": [35, 50], "size": [60, 75]}),
        new_layer("circle", color=_color("archetype", "#8f7bff", [5, 25]), length=90),
        new_layer("sparks", color=_color("archetype", "#8f7bff", [15, 40], [-25, 25]), start=30, length=70,
                  params={"amount": [10, 18], "direction": "out", "size": [30, 45], "flare": [20, 40]}),
    ]},
    "heal": {"name": "Healing light", "seconds": [1.8, 2.6], "level": False, "layers": [
        new_layer("flame", color=_color("picked", "#58e08a", [-10, 25], [-20, 25]), params={"intensity": [45, 65], "speed": [25, 40], "chaos": [35, 60]}),
        new_layer("motes", color=_color("picked", "#c6ffd2", 0, [-30, 30]), start=10, length=90,
                  params={"amount": [10, 18], "size": [35, 55], "trail": [30, 50]}),
    ]},
    "blood": {"name": "Blood", "seconds": [1.8, 2.4], "level": False, "layers": [
        new_layer("mist", color=_color("picked", "#7a0c16"), params={"intensity": [50, 70], "chaos": [40, 70]}),
        new_layer("splashes", color=_color("picked", "#c20d1c", [-20, 5]), blend="solid", params={"amount": [16, 24], "size": [50, 70]}),
        new_layer("drops", color=_color("picked", "#d0101f", [-15, 0]), blend="solid", start=25, length=75, params={"amount": [6, 10], "size": [40, 55]}),
    ]},
    "rest": {"name": "Rest", "seconds": [2.2, 3.0], "level": False, "layers": [
        new_layer("glow", color=_color("group", "#ffd27a"), params={"intensity": [30, 45], "size": [70, 85], "speed": [10, 20]}),
        new_layer("motes", color=_color("group", "#ffd27a", 25), params={"amount": [8, 14], "speed": [20, 35], "size": [40, 60]}),
    ]},
    "strike": {"name": "Surge", "seconds": [1.0, 1.4], "level": False, "layers": [
        new_layer("rays", color=_color("player", "#ffb347"), length=70, params={"intensity": [55, 75]}),
        new_layer("ring", color=_color("player", "#ffb347", 20), params={"size": [70, 90], "width": [20, 30]}),
        new_layer("sparks", color=_color("player", "#ffb347", [20, 45]), params={"amount": [16, 24], "speed": [60, 85]}),
    ]},
    "fireball": {"name": "Fireball", "seconds": [1.6, 2.2], "level": False, "layers": [
        new_layer("glow", color=_color("picked", "#ff7a1a"), params={"intensity": [35, 50], "size": [65, 80]}),
        new_layer("fireball", color=_color("picked", "#ff9a2a", [-15, 10], [-22, 20])),
        new_layer("sparks", color=_color("picked", "#ffd27a", 0, [-25, 10]), start=20, length=80,
                  params={"amount": [12, 20], "direction": "up", "width": [20, 35], "trail": [40, 60]}),
    ]},
    "wildfire": {"name": "Wildfire", "seconds": [2.0, 2.8], "level": False, "layers": [
        new_layer("wildfire", color=_color("picked", "#ff8a1a", [-15, 10], [-20, 18]), params={"intensity": [70, 90]}),
        new_layer("motes", color=_color("picked", "#ffc46a"), start=10, length=90,
                  params={"amount": [12, 20], "size": [20, 35], "shape": "diamond", "speed": [55, 80]}),
    ]},
    "vines": {"name": "Vines", "seconds": [2.4, 3.2], "level": False, "layers": [
        new_layer("mist", color=_color("picked", "#1f4a24"), params={"intensity": [30, 45], "size": [60, 80]}),
        new_layer("vines", color=_color("picked", "#3f9a3a", [-25, 20], [-15, 25]), blend="solid"),
        new_layer("motes", color=_color("picked", "#b6f27a", 0, [-20, 20]), start=30, length=70,
                  params={"amount": [6, 10], "size": [20, 35], "speed": [20, 35]}),
    ]},
    "storm": {"name": "Lightning", "seconds": [1.0, 1.5], "level": False, "layers": [
        new_layer("glow", color=_color("picked", "#7ab8ff"), params={"intensity": [30, 45], "speed": [70, 90]}),
        new_layer("arcs", color=_color("picked", "#cfe6ff", 0, [-30, 30]), params={"amount": [3, 5], "chaos": [50, 80]}),
    ]},
}
