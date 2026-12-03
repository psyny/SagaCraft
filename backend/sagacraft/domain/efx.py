"""EFX (environment effects): environments built by the DM and shown on Stages. Pure rules.

An **environment** has three layers, back to front: **far** (the sky, space, colours, an opaque picture), **near**
(landscapes, abstract light, a transparent picture; often empty) and **fore** (weather and the like, drawn over the
Stage without catching clicks). Each layer holds up to MAX_EFFECTS **effects**, drawn in order. An effect is one
of the catalog's kinds with its settings. An animated effect has an intensity range (0..100), optional ranges
for its numeric visual settings, and a variation interval in seconds. Each range follows the same clock with
independent values. A range holds its midpoint when the interval is zero.

The catalog is the single source of the kinds, their settings and limits: the frontend builds its editor from it,
and the server checks every change against it. See docs/concepts/efx.md.
"""
import copy
import functools
import json
import math
import os
import re
import uuid
from typing import Any

LAYERS = ("far", "near", "fore")
MAX_EFFECTS = 4
MAX_VARY = 600
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class EfxError(ValueError):
    pass


def _num(key, label, lo, hi, default, step=1, *, mode="animated", legacy_range=False, whole=False):
    return {"key": key, "label": label, "type": "number", "min": lo, "max": hi, "step": step,
            "default": default, "mode": mode, **({"legacy_range": True} if legacy_range else {}),
            **({"whole": True} if whole else {})}


def _period(key, label):
    return _num(key, label, 0, MAX_VARY, None, 0.1, mode="period")


def _color(key, label, default=None, *, inherit=None):
    return {"key": key, "label": label, "type": "color", "default": default,
            **({"inherit": inherit} if inherit else {})}


def _choice(key, label, options, default):
    return {"key": key, "label": label, "type": "choice", "options": options, "default": default}


def _bool(key, label, default):
    return {"key": key, "label": label, "type": "bool", "default": default}


def _image(key, label):
    return {"key": key, "label": label, "type": "image", "default": None}


ABSTRACT_STYLES = [["bokeh", "Bokeh"], ["aurora", "Aurora"], ["flow", "Silk"], ["rays", "Light rays"], ["dust", "Dust motes"],
                   ["caustics", "Caustic light"], ["ink", "Ink bloom"], ["constellation", "Constellations"],
                   ["prisms", "Prismatic arcs"]]
WEATHER = [["rain", "Rain"], ["storm", "Storm"], ["snow", "Snow"], ["hail", "Hail"], ["sandstorm", "Sandstorm"],
           ["leaves", "Leaves"], ["wind", "Wind"], ["embers", "Embers"], ["ash", "Dark motes"], ["fireflies", "Fireflies"]]

STAGE_WEATHER = [["petals", "Flower petals"], ["spores", "Glowing spores"], ["sea_spray", "Sea spray"],
                 ["diamond_dust", "Diamond dust"]]

# kind -> name, what its intensity drives (None: not animated that way), its settings
EFFECTS: dict[str, dict] = {
    "gradient": {"name": "Colours", "intensity": None, "params": [
        _choice("style", "Style", [["plain", "Plain"], ["vertical", "Top to bottom"], ["radial", "From the middle"]], "vertical"),
        _color("top", "Top (or middle)", "#141a33"), _color("bottom", "Bottom (or edges)", "#3d2a4f")]},
    "sky": {"name": "Sky", "intensity": "Clouds", "params": [
        _choice("time", "Time of day", [["dawn", "Dawn"], ["day", "Day"], ["dusk", "Dusk"], ["night", "Night"]], "dusk"),
        _bool("sun", "Sun", True), _bool("moon", "Moon", True), _num("height", "Sun or moon height", 0, 100, 35),
        _num("body_x", "Sun or moon position", 5, 95, 72), _num("body_size", "Sun or moon size", 10, 180, 100),
        _num("glow", "Halo", 0, 100, 45), _num("moon_phase", "Moon phase (new to full)", 0, 100, 76),
        _num("stars", "Stars", 0, 100, 60), _color("clouds", "Cloud colour", "#ffffff"),
        _choice("cloud_style", "Clouds", [["cumulus", "Cumulus"], ["cirrus", "Cirrus"], ["storm", "Storm banks"],
                                          ["layered", "Layered"], ["flat", "Flat (storybook)"]], "cirrus"),
        _choice("cloud_motion", "Cloud motion", [["still", "Still"], ["drift", "Drift"], ["billow", "Drift and billow"]], "billow"),
        _num("cloud_scale", "Cloud scale", 0, 100, 55), _num("cloud_height", "Cloud height", 0, 100, 48),
        _num("wind", "Cloud drift", -100, 100, 20), _num("billow", "Billow rate", 0, 100, 20)]},
    "space": {"name": "Space", "intensity": "Nebula glow", "params": [
        _color("nebula_a", "Nebula", "#6a2c91"), _color("nebula_b", "Nebula (second)", "#1d6f8f"),
        _num("stars", "Stars", 0, 100, 70), _bool("planet", "A planet", True), _color("planet_color", "Planet colour", "#c98a4b"),
        _num("planet_size", "Planet size", 5, 100, 35), _num("drift", "Drift", 0, 100, 15)]},
    "abstract": {"name": "Abstract", "intensity": "Amount", "params": [
        _choice("style", "Style", ABSTRACT_STYLES, "bokeh"), _color("color_a", "Colour", "#f2c46d"),
        _color("color_b", "Second colour", "#7a5cff"), _num("size", "Size", 0, 100, 50), _num("speed", "Speed", 0, 100, 30),
        _choice("aperture", "Bokeh shape", [["round", "Round"], ["hex", "Hexagon"], ["octagon", "Octagon"],
                                            ["cat", "Cat's eye"], ["ring", "Soap bubble"], ["heart", "Heart"],
                                            ["star", "Star"], ["mixed", "Mixed"]], "round"),
        _num("focus", "Edge definition", 0, 100, 48), _num("depth", "Depth", 0, 100, 65),
        _num("bloom", "Bloom", 0, 100, 45), _num("scatter", "Spread", 0, 100, 85)]},
    "image": {"name": "Picture", "intensity": None, "params": [
        _image("file", "Picture"), _choice("fit", "Fit", [["cover", "Fill"], ["contain", "Whole picture"]], "cover"),
        _choice("align", "Align", [["center", "Middle"], ["bottom", "Bottom"]], "center"), _bool("drift", "Slow drift", False)]},
    "landscape": {"name": "Landscape", "intensity": "Wind", "params": [
        _num("seed", "Composition seed", 1, 999, 7, mode="number"),
        _color("color", "Ground silhouette", "#151826"), _color("haze", "Ground haze", "#55618a"),
        _bool("hills", "Hills", False), _bool("valley", "Valley", False),
        _choice("hill_style", "Hill profile", [["rolling", "Rolling"], ["dunes", "Dunes"], ["moor", "Moorland"]], "rolling"),
        _num("hill_height", "Hill height", 10, 90, 45, mode="slider"),
        _num("hill_detail", "Hill detail", 0, 100, 55, mode="slider"),
        _num("hill_haze", "Hill haze", 0, 100, 0), _period("hill_vary", "Hills variation interval"),
        _bool("mountains", "Mountains", True),
        _choice("mountain_style", "Mountain profile", [["alpine", "Alpine"], ["mesa", "Mesas"], ["karst", "Karst"],
                                                       ["volcanic", "Volcanic"]], "alpine"),
        _num("mountain_height", "Mountain height", 10, 90, 45, mode="slider"),
        _num("mountain_height_drop", "Height drop toward foreground", 0, 85, 42, mode="slider"),
        _num("mountain_detail", "Mountain detail", 0, 100, 55, mode="slider"),
        _num("mountain_density", "Mountain density", 0, 100, 45, mode="slider"),
        _num("mountain_layers", "Mountain layers", 1, 6, 3, mode="number", whole=True),
        _color("mountain_color", "Mountain silhouette", inherit="color"),
        _color("mountain_haze", "Mountain haze", inherit="haze"),
        _num("mountain_fog", "Vertical fog", 0, 100, 55),
        _color("mountain_fog_color", "Vertical fog colour", inherit="mountain_haze"),
        _period("mountain_vary", "Mountains variation interval"),
        _bool("forest", "Forest", True),
        _choice("forest_style", "Forest", [["pine", "Pine"], ["broadleaf", "Broadleaf"], ["birch", "Birch grove"],
                                          ["cypress", "Cypress"], ["palms", "Palms"], ["mixed", "Mixed"]], "pine"),
        _num("tree_density", "Forest density", 0, 100, 55, mode="slider", legacy_range=True),
        _num("tree_layers", "Forest layers", 1, 6, 3, mode="slider", whole=True),
        _num("tree_size", "Forest size by depth", 10, 260, 50, mode="layout"),
        _num("tree_spread", "Forest spread (left to right)", 0, 100, [0, 100], mode="layout"),
        _bool("tree_inverse_spread", "Inverse forest spread", False),
        _color("forest_color", "Forest silhouette", inherit="color"), _color("forest_haze", "Forest haze", inherit="haze"),
        _period("forest_vary", "Forest variation interval"),
        _bool("buildings", "Buildings", False),
        _choice("building_style", "Settlement", [["village", "Village"], ["castle", "Citadel"], ["city", "City"],
                                                ["ruins", "Ruins"], ["pagoda", "Pagodas"]], "village"),
        _num("building_density", "Settlement density", 0, 100, 48, mode="slider"),
        _num("building_layers", "Settlement layers", 1, 6, 2, mode="slider", whole=True),
        _num("building_size", "Settlement size by depth", 15, 350, 100, mode="layout"),
        _num("building_spread", "Settlement spread (left to right)", 0, 100, [0, 100], mode="layout"),
        _bool("building_inverse_spread", "Inverse settlement spread", False),
        _color("building_color", "Settlement silhouette", inherit="color"),
        _color("building_haze", "Settlement haze", inherit="haze"),
        _num("windows", "Window lights", 0, 100, 45),
        _color("window_color", "Window light colour", "#ffbd72"), _bool("window_bloom", "Window bloom", True),
        _period("building_vary", "Settlement variation interval"),
        _bool("water", "Water", False), _bool("waterfalls", "Waterfalls", False),
        _choice("water_style", "Water body", [["lake", "Lake"], ["river", "River"], ["sea", "Coast"]], "lake"),
        _color("water_color", "Water tint", "#547c91"),
        _num("water_level", "Water in frame (%)", 8, 45, 16, mode="number", legacy_range=True),
        _num("water_motion", "Current", 0, 100, 30),
        _num("water_direction", "Current direction (°)", -90, 90, 0, mode="animated"),
        _num("roughness", "Ripples", 0, 100, 35), _period("water_vary", "Water variation interval")]},
    "weather": {"name": "Weather", "intensity": "Amount", "params": [
        _choice("kind", "Weather", WEATHER + STAGE_WEATHER, "rain"), _num("wind", "Wind", -100, 100, 15), _num("size", "Size", 50, 200, 100),
        _num("chaos", "Chaos (gusts, swirls)", 0, 100, 30), _num("length", "Length (streaks)", 0, 100, 50),
        _color("color", "Colour", "#cfd8ea"), _num("speed", "Speed", 0, 200, 100),
        _num("opacity", "Opacity", 0, 100, 85), _num("depth", "Depth", 0, 100, 50),
        _num("lightning", "Lightning", 0, 100, 45),
        _choice("leaf_style", "Leaf shapes", [["mixed", "Mixed"], ["maple", "Maple"], ["oak", "Oak"],
                                              ["birch", "Birch"], ["willow", "Willow"]], "mixed")]},
    "fog": {"name": "Fog", "intensity": "Density", "params": [
        _num("speed", "Speed (← left, right →)", -100, 100, 25), _num("size", "Size of the banks", 0, 100, 50),
        _num("opacity", "Opacity", 0, 100, 65), _num("ground", "Lies low", 0, 100, 40), _color("color", "Colour", "#d9dee8")]},
    "vignette": {"name": "Vignette", "intensity": "Darkness", "params": [
        _color("color", "Colour", "#000000"), _num("size", "Size", 0, 100, 50)]},
}

LAYER_EFFECTS: dict[str, tuple[str, ...]] = {
    "far": ("gradient", "sky", "space", "abstract", "image"),
    "near": ("landscape", "fog", "abstract", "image"),
    "fore": ("weather", "fog", "abstract", "vignette"),
}
LAYER_NAMES = {"far": "Far background", "near": "Near background", "fore": "Foreground"}

# Map weathers (plans 48, 87): world maps' and local maps'. Their **near** layer is drawn at the map's height, among
# the things on it (under the taller ones, veiling the shorter: `height` tiles); their **fore** layer above the map.
WEATHER_KINDS = ("weather", "local_weather")
WEATHER_LAYER_EFFECTS: dict[str, tuple[str, ...]] = {"far": (), "near": ("weather", "fog"), "fore": LAYER_EFFECTS["fore"]}
WEATHER_LAYER_NAMES = {"far": "", "near": "At map height", "fore": "Above the map"}
WEATHER_HEIGHT = (0.1, 4.0, 1.0)  # tiles: least, most, default


def catalog() -> dict:
    return {"layers": {k: list(v) for k, v in LAYER_EFFECTS.items()}, "layer_names": LAYER_NAMES,
            "weather_layers": {k: list(v) for k, v in WEATHER_LAYER_EFFECTS.items() if v},
            "weather_layer_names": {k: v for k, v in WEATHER_LAYER_NAMES.items() if v},
            "weather_height": list(WEATHER_HEIGHT),
            "effects": copy.deepcopy(EFFECTS), "stage_weather": [key for key, _ in STAGE_WEATHER],
            "max_effects": MAX_EFFECTS, "max_vary": MAX_VARY}


def default_params(kind: str) -> dict:
    return {p["key"]: copy.deepcopy(p["default"]) for p in EFFECTS[kind]["params"]}


def new_effect(kind: str, /, **params) -> dict:
    animated = EFFECTS[kind]["intensity"] is not None
    return {"id": uuid.uuid4().hex[:8], "kind": kind, "params": {**default_params(kind), **params},
            "intensity": [40, 60] if animated else [50, 50], "vary": 60 if animated else 0}


def empty_layers() -> dict:
    return {layer: {"effects": []} for layer in LAYERS}


def _param(spec: dict, value: Any) -> Any:
    label = spec["label"]
    kind = spec["type"]
    if kind == "number":
        if value is None and spec["mode"] == "period":
            return None

        def endpoint(v: Any) -> float:
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not -math.inf < v < math.inf:
                raise EfxError(f"{label}: a finite number")
            return round(max(spec["min"], min(spec["max"], v)), 2)

        if isinstance(value, list):
            if spec["mode"] in ("animated", "layout"):
                if len(value) != 2:
                    raise EfxError(f"{label}: expected a pair of endpoints")
                return sorted(endpoint(v) for v in value)
            if spec.get("legacy_range") and len(value) == 2:
                return round(sum(endpoint(v) for v in value) / 2, 2)
            raise EfxError(f"{label}: expected a fixed number")
        value = endpoint(value)
        if spec.get("whole"):
            return round(value)
        return value
    if kind == "color":
        if value is None and spec.get("inherit"):
            return None
        if not isinstance(value, str) or not _HEX.match(value):
            raise EfxError(f"{label}: a colour like #a1b2c3")
        return value.lower()
    if kind == "choice":
        if value not in [o[0] for o in spec["options"]]:
            raise EfxError(f"{label}: one of {[o[0] for o in spec['options']]}")
        return value
    if kind == "bool":
        return bool(value)
    if kind == "image":
        if value is not None and (isinstance(value, bool) or not isinstance(value, int)):
            raise EfxError(f"{label}: an uploaded picture")
        return value
    raise EfxError(f"Unknown setting type {kind}")


def landscape_params(params: dict) -> dict:
    """Translate the old shared terrain settings on read and on save."""
    if not ("height" in params or "relief" in params):
        return params
    upgraded = dict(params)
    for key, label, bounds, targets in (
        ("height", "Terrain height", (10, 90), ("mountain_height", "hill_height")),
        ("relief", "Terrain detail", (0, 100), ("mountain_detail", "hill_detail")),
    ):
        if key not in upgraded:
            continue
        value = _param(_num(key, label, *bounds, None, mode="slider", legacy_range=True), upgraded.pop(key))
        for target in targets:
            upgraded.setdefault(target, value)
    return upgraded


def _rules(env_kind: str | None) -> tuple[dict[str, tuple[str, ...]], dict[str, str]]:
    """The effects each layer takes, and the layers' names, for a kind of environment."""
    return (WEATHER_LAYER_EFFECTS, WEATHER_LAYER_NAMES) if env_kind in WEATHER_KINDS else (LAYER_EFFECTS, LAYER_NAMES)


def clean_effect(layer: str, raw: Any, env_kind: str | None = None) -> dict:
    if not isinstance(raw, dict):
        raise EfxError("An effect is {kind, params, intensity, vary}")
    kind = raw.get("kind")
    allowed, names = _rules(env_kind)
    if kind not in allowed[layer]:
        if not allowed[layer]:
            raise EfxError("A map weather has no far background")
        raise EfxError(f"{names[layer]}: effects are {list(allowed[layer])}")
    specs = {p["key"]: p for p in EFFECTS[kind]["params"]}
    params = default_params(kind)
    raw_params = raw.get("params")
    if raw_params is not None and not isinstance(raw_params, dict):
        raise EfxError("Effect settings must be an object")
    if kind == "landscape":
        raw_params = landscape_params(raw_params or {})
    for key, value in (raw_params or {}).items():
        if key not in specs:
            raise EfxError(f"Unknown setting '{key}' for {EFFECTS[kind]['name']}")
        params[key] = _param(specs[key], value)
    if kind == "weather" and env_kind in WEATHER_KINDS and params["kind"] not in [key for key, _ in WEATHER]:
        raise EfxError("Choose a map weather from the catalog")
    span = raw.get("intensity", [50, 50])
    if (not isinstance(span, list) or len(span) != 2
            or any(isinstance(v, bool) or not isinstance(v, (int, float)) or not -math.inf < v < math.inf for v in span)):
        raise EfxError("intensity: [from, to], 0 to 100")
    lo, hi = sorted(max(0.0, min(100.0, v)) for v in span)
    vary = raw.get("vary", 0)
    if isinstance(vary, bool) or not isinstance(vary, (int, float)) or not 0 <= vary <= MAX_VARY:
        raise EfxError(f"vary: 0 to {MAX_VARY} seconds")
    effect_id = raw.get("id")
    if not isinstance(effect_id, str) or not re.match(r"^[a-z0-9]{1,16}$", effect_id):
        effect_id = uuid.uuid4().hex[:8]
    return {"id": effect_id, "kind": kind, "params": params, "intensity": [round(lo, 1), round(hi, 1)], "vary": round(float(vary), 1)}


def clean_layer(layer: str, raw: Any, env_kind: str | None = None) -> dict:
    """A layer's effects, checked for a kind of environment (a map weather's layers take other effects; its near layer
    keeps its `height`, tiles)."""
    if layer not in LAYERS:
        raise EfxError(f"Layers are {list(LAYERS)}")
    effects = (raw or {}).get("effects") if isinstance(raw, dict) else None
    if not isinstance(effects, list):
        raise EfxError(f"{LAYER_NAMES[layer]}: {{effects: [...]}}")
    if len(effects) > MAX_EFFECTS:
        raise EfxError(f"At most {MAX_EFFECTS} effects per layer")
    cleaned = [clean_effect(layer, e, env_kind) for e in effects]
    if len({e["id"] for e in cleaned}) != len(cleaned):
        for e in cleaned:
            e["id"] = uuid.uuid4().hex[:8]
    out: dict = {"effects": cleaned}
    if env_kind in WEATHER_KINDS and layer == "near":
        out["height"] = weather_height(raw.get("height"))
    return out


def weather_height(raw: Any) -> float:
    """How high a map weather's near layer reaches among the map's things (tiles)."""
    low, high, default = WEATHER_HEIGHT
    if isinstance(raw, bool) or not isinstance(raw, (int, float)):
        return default
    return round(max(low, min(high, float(raw))), 2)


def files_in(layers: dict) -> set[int]:
    """Uploaded pictures an environment uses."""
    out = set()
    for layer in LAYERS:
        for effect in (layers.get(layer) or {}).get("effects", []):
            for spec in EFFECTS.get(effect.get("kind"), {}).get("params", []):
                value = effect.get("params", {}).get(spec["key"])
                if spec["type"] == "image" and isinstance(value, int):
                    out.add(value)
    return out


def _fx(kind, intensity=(40, 60), vary=60, /, **params):
    effect = new_effect(kind, **params)
    effect["intensity"] = list(intensity)
    effect["vary"] = vary if EFFECTS[kind]["intensity"] else 0
    return effect


def examples() -> dict[str, dict]:
    """Starting points the DM can add in one click (our own, no copied content): these, then the ones made in a Saga
    and kept as data (plan 94: `efx_examples.json`, the Test Saga's Stage environments)."""
    found = {
        "silver_falls": {"name": "Silver Falls",
                         "far": [_fx("sky", (30, 49), 75, time="dawn", cloud_style="layered", body_x=37, height=52,
                                     body_size=91, wind=[-18, -7], billow=[14, 32])],
                         "near": [_fx("landscape", (12, 38), 42, mountains=True, hills=True, valley=True, forest=True,
                                      forest_style="mixed", water=True, water_style="river", waterfalls=True, mountain_height=69, hill_height=59,
                                      color="#1d3547", haze="#788ea5", mountain_haze="#97aebc", mountain_fog=[43, 61], mountain_fog_color="#90adbd", mountain_vary=87,
                                      forest_color="#193346", forest_haze="#597883", tree_size=[29, 68], tree_density=62,
                                      tree_spread=[42, 56], tree_inverse_spread=True, water_color="#478b91", water_level=20,
                                      water_motion=[29, 52], water_direction=[-22, 25], seed=123),
                                  _fx("fog", (20, 35), 70, color="#f0d5c6", size=64, speed=[-15, 12], opacity=40, ground=81)],
                         "fore": [_fx("weather", (13, 27), 80, kind="sea_spray", size=75, speed=[40, 68], opacity=46)]},
        "lantern_city": {"name": "Lantern Citadel",
                         "far": [_fx("sky", (18, 37), 80, time="dusk", cloud_style="cirrus", body_x=52, height=47,
                                     body_size=113, wind=[8, 22])],
                         "near": [_fx("landscape", (11, 25), 55, mountains=True, mountain_style="karst", hills=True,
                                      forest=True, forest_style="cypress", tree_density=37, tree_size=[22, 39],
                                      buildings=True, building_style="pagoda", building_size=[70, 120],
                                      building_spread=[40, 61], building_inverse_spread=True, building_color="#362337",
                                      building_haze="#9c7c89", mountain_height=56, hill_height=56, color="#302439", haze="#91748f",
                                      windows=[44, 64], window_color="#ffc07c", building_vary=40, water=True, water_color="#6f617c", seed=68)],
                         "fore": [_fx("abstract", (22, 36), 50, style="bokeh", aperture="hex", color_a="#ffd39d",
                                      color_b="#f1738c", focus=[46, 68], bloom=63, size=[33, 50], speed=20)]},
        "winter_pass": {"name": "Moonlit Pass",
                        "far": [_fx("sky", (25, 49), 70, time="night", body_x=65, body_size=109, height=69,
                                    moon_phase=57, cloud_style="cumulus", glow=75, stars=90)],
                        "near": [_fx("landscape", (34, 59), 51, mountain_height=70, hill_height=65, valley=True, hills=True, forest_style="birch",
                                     color="#111a2b", haze="#647896", tree_density=55, seed=416)],
                        "fore": [_fx("weather", (29, 53), 58, kind="snow", color="#d4e9ff", wind=[-43, -15],
                                     speed=[52, 91], depth=88, chaos=[26, 66], opacity=80),
                                 _fx("weather", (17, 29), 55, kind="wind", color="#addeff", wind=-16,
                                     chaos=78, length=53, opacity=49)]},
        "tidal_dream": {"name": "Tidal Dream",
                        "far": [_fx("gradient", style="vertical", top="#12182e", bottom="#19525a"),
                                _fx("abstract", (64, 81), 80, style="ink", color_a="#369ba5", color_b="#554198", speed=21)],
                        "near": [_fx("abstract", (27, 48), 55, style="caustics", color_a="#91e9e3", color_b="#ae91fa",
                                     size=[52, 78], speed=[11, 28]),
                                 _fx("abstract", (20, 39), 70, style="prisms", color_a="#5af0cc", color_b="#dca1ff", size=43, speed=20)],
                        "fore": [_fx("abstract", (26, 47), 65, style="bokeh", aperture="ring", color_a="#84f6ed",
                                     color_b="#c3a1ff", size=62, bloom=45, focus=74, speed=29)]},
        "starry_night": {"name": "Starry night", "far": [_fx("sky", (15, 30), 90, time="night", stars=85, height=60, cloud_style="layered")],
                         "near": [_fx("landscape", (5, 20), 60, mountains=True, forest=True, color="#0b0d18", haze="#2b3560", seed=12)],
                         "fore": [_fx("weather", (20, 35), 60, kind="fireflies", color="#ffe9a3")]},
        "stormy_coast": {"name": "Stormy coast", "far": [_fx("sky", (70, 95), 45, time="night", stars=0, moon=False, clouds="#9aa3b5", wind=60, cloud_style="layered")],
                         "near": [_fx("landscape", (40, 80), 45, mountains=False, hills=True, forest=False, water=True, color="#0d1118", haze="#3a4659", seed=31),
                                  _fx("fog", (30, 55), 60, speed=-35, size=60, opacity=45, ground=70, color="#8d97a8")],
                         "fore": [_fx("weather", (50, 85), 40, kind="storm", wind=-35), _fx("vignette", (45, 60), 30, size=55)]},
        "deep_space": {"name": "Deep space", "far": [_fx("space", (55, 80), 120, drift=10)], "near": [],
                       "fore": [_fx("abstract", (15, 25), 90, style="dust", color_a="#c8d6ff", size=20, speed=10)]},
        "autumn_forest": {"name": "Autumn forest", "far": [_fx("sky", (30, 50), 90, time="day", height=70, stars=0, cloud_style="layered")],
                          "near": [_fx("landscape", (20, 45), 60, mountains=True, hills=True, forest=True, color="#2a1d1a", haze="#9a8f86", seed=44)],
                          "fore": [_fx("weather", (25, 55), 60, kind="leaves", wind=30)]},
        "desert_noon": {"name": "Desert noon", "far": [_fx("sky", (0, 15), 120, time="day", height=85, stars=0, moon=False, cloud_style="layered")],
                        "near": [_fx("landscape", (10, 30), 60, mountains=False, hills=True, forest=False, color="#8a5a32", haze="#e0b583", seed=5)],
                        "fore": [_fx("weather", (10, 60), 90, kind="sandstorm", wind=60, color="#e2b47a")]},
        "ember_cave": {"name": "Ember cave", "far": [_fx("gradient", style="radial", top="#3a1208", bottom="#050203")],
                       "near": [_fx("abstract", (30, 50), 60, style="bokeh", color_a="#ff8a3d", color_b="#ff3d1f", size=35, speed=15)],
                       "fore": [_fx("weather", (40, 70), 45, kind="embers", wind=10, chaos=55, length=45), _fx("vignette", (55, 70), 20, size=60)]},
        "dreamscape": {"name": "Dreamscape", "far": [_fx("gradient", style="vertical", top="#0f0c29", bottom="#302b63"),
                                                     _fx("abstract", (50, 70), 90, style="aurora", color_a="#4ef2c6", color_b="#a35cff", speed=25)],
                       "near": [_fx("abstract", (25, 45), 60, style="bokeh", color_a="#ffd1f0", color_b="#8fd3ff", size=25, speed=20)],
                       "fore": [_fx("abstract", (15, 30), 60, style="bokeh", color_a="#ffffff", color_b="#ffd1f0", size=85, speed=35)]},
    }
    return {**found, **_data_examples()}


_EXAMPLES_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "efx_examples.json")


@functools.lru_cache(maxsize=1)
def _examples_file() -> str:
    with open(_EXAMPLES_FILE, encoding="utf-8") as f:
        return f.read()


def _data_examples() -> dict[str, dict]:
    """The examples kept as data: {key: {"name", "far", "near", "fore": [effects]}} (a fresh copy each time)."""
    return json.loads(_examples_file())


KINDS = ("stage", *WEATHER_KINDS)


def weather_presets() -> dict[str, dict]:
    """A Saga's first world map weathers (plan 48): effects above the map (fore) and, mists, at its height (near,
    plan 87: among the trees)."""
    return {
        "clear": {"name": "Clear", "fore": [_fx("abstract", (12, 22), 90, style="dust", color_a="#fff6dc", color_b="#ffffff", size=18, speed=12)]},
        "light_rain": {"name": "Light rain", "fore": [_fx("weather", (18, 32), 60, kind="rain", wind=12, length=45)]},
        "heavy_rain": {"name": "Heavy rain", "fore": [_fx("weather", (60, 85), 45, kind="rain", wind=22, length=70)],
                       "near": [_fx("fog", (15, 30), 60, speed=20, size=55, opacity=30, ground=40, color="#9aa6b8")], "height": 0.5},
        "thunderstorm": {"name": "Thunderstorm", "fore": [_fx("weather", (70, 95), 40, kind="storm", wind=-35),
                                                           _fx("vignette", (35, 50), 30, size=55)]},
        "light_snow": {"name": "Light snow", "fore": [_fx("weather", (15, 30), 60, kind="snow", wind=8, chaos=35)]},
        "heavy_snow": {"name": "Heavy snow", "fore": [_fx("weather", (55, 80), 45, kind="snow", wind=15, chaos=45, size=120)]},
        "snowstorm": {"name": "Snowstorm", "fore": [_fx("weather", (80, 100), 30, kind="snow", wind=75, chaos=70, size=110),
                                                     _fx("fog", (35, 60), 40, speed=70, size=45, opacity=45, ground=30, color="#e8eef6")]},
        "sandy_wind": {"name": "Sandy wind", "fore": [_fx("weather", (15, 35), 60, kind="sandstorm", wind=55, color="#e2c48e")]},
        "sandstorm": {"name": "Sandstorm", "fore": [_fx("weather", (70, 95), 40, kind="sandstorm", wind=80, color="#d9a866"),
                                                     _fx("fog", (45, 70), 40, speed=80, size=50, opacity=55, ground=20, color="#c99a5e")]},
        "mist": {"name": "Mist", "near": [_fx("fog", (35, 60), 90, speed=12, size=65, opacity=45, ground=55, color="#dfe5ec")], "height": 0.7},
        "falling_leaves": {"name": "Falling leaves", "fore": [_fx("weather", (20, 45), 60, kind="leaves", wind=30)]},
        "emberfall": {"name": "Emberfall", "fore": [_fx("weather", (35, 65), 45, kind="embers", wind=10, chaos=55, length=45)]},
        "ashfall": {"name": "Ashfall", "fore": [_fx("weather", (30, 55), 60, kind="ash", wind=12, chaos=40)]},
    }


def local_weather_presets() -> dict[str, dict]:
    """A Saga's first local map weathers (plan 87): seen from straight above; rain and snow fall from above the map onto
    roofs, trees and floors, mist and blown sand lie among the things on it."""
    return {
        "clear": {"name": "Clear", "fore": [_fx("abstract", (10, 18), 90, style="dust", color_a="#fff6dc", color_b="#ffffff", size=14, speed=10)]},
        "light_rain": {"name": "Light rain", "fore": [_fx("weather", (16, 30), 60, kind="rain", wind=10, length=40)]},
        "heavy_rain": {"name": "Heavy rain", "fore": [_fx("weather", (60, 85), 45, kind="rain", wind=20, length=65)],
                       "near": [_fx("fog", (12, 25), 60, speed=15, size=45, opacity=25, ground=60, color="#a4afbf")], "height": 0.4},
        "thunderstorm": {"name": "Thunderstorm", "fore": [_fx("weather", (70, 95), 40, kind="storm", wind=-30),
                                                           _fx("vignette", (30, 45), 30, size=55)]},
        "light_snow": {"name": "Light snow", "fore": [_fx("weather", (15, 30), 60, kind="snow", wind=6, chaos=35)]},
        "heavy_snow": {"name": "Heavy snow", "fore": [_fx("weather", (55, 80), 45, kind="snow", wind=12, chaos=45, size=115)]},
        "snowstorm": {"name": "Snowstorm", "fore": [_fx("weather", (80, 100), 30, kind="snow", wind=70, chaos=70, size=105)],
                      "near": [_fx("fog", (30, 55), 40, speed=70, size=40, opacity=40, ground=50, color="#e8eef6")], "height": 0.8},
        "sandy_wind": {"name": "Sandy wind", "near": [_fx("weather", (15, 35), 60, kind="sandstorm", wind=50, color="#e2c48e")], "height": 0.6},
        "sandstorm": {"name": "Sandstorm", "near": [_fx("weather", (70, 95), 40, kind="sandstorm", wind=80, color="#d9a866")],
                      "fore": [_fx("fog", (40, 65), 40, speed=80, size=45, opacity=45, ground=20, color="#c99a5e")], "height": 1.2},
        "mist": {"name": "Mist", "near": [_fx("fog", (35, 60), 90, speed=10, size=55, opacity=50, ground=60, color="#dfe5ec")], "height": 0.8},
        "fog_bank": {"name": "Fog bank", "near": [_fx("fog", (60, 85), 90, speed=8, size=75, opacity=70, ground=40, color="#d3d9e0")], "height": 2.0},
        "falling_leaves": {"name": "Falling leaves", "near": [_fx("weather", (20, 45), 60, kind="leaves", wind=25)], "height": 2.5},
        "fireflies": {"name": "Fireflies", "near": [_fx("weather", (25, 45), 60, kind="fireflies", color="#ffe9a3")], "height": 1.5},
        "emberfall": {"name": "Emberfall", "fore": [_fx("weather", (35, 65), 45, kind="embers", wind=8, chaos=55, length=40)]},
        "ashfall": {"name": "Ashfall", "fore": [_fx("weather", (30, 55), 60, kind="ash", wind=10, chaos=40)]},
    }


def presets_for(kind: str) -> dict[str, dict]:
    """The presets (examples) of a kind of environment."""
    return weather_presets() if kind == "weather" else local_weather_presets() if kind == "local_weather" else examples()
