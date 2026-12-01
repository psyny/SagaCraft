"""Random environments (plan 92): the DM's intentions, eight rows of eight choices, made into an environment. Pure.

Not 100% random: each choice narrows what the dice may pick.
- **Setting**: what's built (settlements, window lights, mountain and forest kinds) and its flavour of magic and
  dust.
- **Place**: the landscape (or space, or abstract light).
- **Colours**: every colour, as ranges of hue, saturation and lightness per role (ground, haze, clouds, lights, ...).
- **Mood**: how saturated, how dark, how dramatic (clouds, vignette, fog, intensity).
- **Time of day**: the sky (sun or moon, stars, their height), window lights, and how light the colours are.
- **Weather**: the clouds and what falls or blows.
- **Magic**: the wonder on top (motes, fireflies, rays, auroras, embers, ink).
- **Energy**: how fast everything moves, and how often it varies.

`generate(choices, seed, tags)` returns {name, far, near, fore}: layers the catalog's checks accept (`efx.clean_layer`).
The same choices and seed give the same environment. See docs/concepts/efx.md ("Random environments").
"""
from __future__ import annotations

import colorsys
import random
from typing import Any

from domain import efx

NAME = "Random"

# The matrix: rows (categories) of eight options (key, name, icon). Colours' icons are their swatches (the UI's).
ROWS: list[dict] = [
    {"key": "setting", "name": "Setting", "options": [
        ("fantasy", "Fantasy", "🧙"), ("medieval", "Medieval", "🏰"), ("ancient", "Ancient", "🏛️"), ("mythic", "Mythic", "🐉"),
        ("modern", "Modern", "🏙️"), ("post_apocalyptic", "Post-apocalyptic", "☢️"), ("future", "Future", "🚀"), ("dream", "Dream", "💭")]},
    {"key": "place", "name": "Place", "options": [
        ("city", "City", "🌆"), ("countryside", "Countryside", "🌾"), ("forest", "Forest", "🌲"), ("mountains", "Mountains", "🏔️"),
        ("coast", "Coast", "🌊"), ("desert", "Desert", "🏜️"), ("space", "Space", "🪐"), ("abstract", "Abstract", "🌀")]},
    {"key": "palette", "name": "Colours", "options": [
        ("natural", "Natural", "🎨"), ("pastel", "Pastel", "🎨"), ("sober", "Sober", "🎨"), ("earthy", "Earthy", "🎨"),
        ("icy", "Icy", "🎨"), ("high_fantasy", "High fantasy", "🎨"), ("neon", "Neon", "🎨"), ("miami", "Miami vice", "🎨")]},
    {"key": "mood", "name": "Mood", "options": [
        ("calm", "Calm", "😌"), ("joyful", "Joyful", "😄"), ("wondrous", "Wondrous", "🤩"), ("mysterious", "Mysterious", "🔮"),
        ("melancholy", "Melancholy", "😔"), ("tense", "Tense", "😬"), ("dramatic", "Dramatic", "🎭"), ("dark", "Dark", "🖤")]},
    {"key": "time", "name": "Time of day", "options": [
        ("dawn", "Dawn", "🌄"), ("morning", "Morning", "🌤️"), ("noon", "Noon", "☀️"), ("afternoon", "Afternoon", "⛅"),
        ("golden", "Golden hour", "🌅"), ("dusk", "Dusk", "🌇"), ("night", "Night", "🌙"), ("midnight", "Midnight", "🌑")]},
    {"key": "weather", "name": "Weather", "options": [
        ("clear", "Clear", "✨"), ("breezy", "Breezy", "🍃"), ("overcast", "Overcast", "☁️"), ("fog", "Fog", "🌫️"),
        ("rain", "Rain", "🌧️"), ("storm", "Storm", "⛈️"), ("snow", "Snow", "❄️"), ("dust", "Dust", "💨")]},
    {"key": "magic", "name": "Magic", "options": [
        ("mundane", "Mundane", "🪨"), ("subtle", "Subtle", "🫧"), ("fey", "Fey", "🧚"), ("arcane", "Arcane", "🔯"),
        ("divine", "Divine", "😇"), ("infernal", "Infernal", "🔥"), ("primal", "Primal", "🌿"), ("eldritch", "Eldritch", "🐙")]},
    {"key": "energy", "name": "Energy", "options": [
        ("still", "Still", "🧘"), ("slow", "Slow", "🐢"), ("gentle", "Gentle", "🕊️"), ("steady", "Steady", "🚶"),
        ("lively", "Lively", "🏃"), ("restless", "Restless", "🌪️"), ("wild", "Wild", "🐺"), ("frenzied", "Frenzied", "⚡")]},
]
KEYS = {row["key"]: [o[0] for o in row["options"]] for row in ROWS}

# Colours: per role, (hue from, to, saturation from, to, lightness from, to); hues in degrees, the rest in %
_Band = tuple[float, float, float, float, float, float]
PALETTES: dict[str, dict[str, _Band]] = {
    "natural": {"ground": (95, 150, 18, 35, 9, 16), "haze": (200, 220, 18, 32, 50, 62), "accent_a": (40, 55, 70, 90, 65, 78),
                "accent_b": (190, 215, 50, 70, 60, 72), "glow": (30, 42, 90, 100, 68, 76), "water": (195, 210, 25, 40, 40, 52),
                "cloud": (210, 225, 10, 25, 90, 97), "fog": (205, 220, 10, 22, 80, 88), "top": (215, 230, 45, 65, 14, 24),
                "bottom": (200, 215, 40, 60, 40, 55)},
    "pastel": {"ground": (250, 290, 15, 30, 28, 40), "haze": (300, 340, 35, 55, 78, 86), "accent_a": (320, 350, 70, 90, 82, 90),
               "accent_b": (170, 200, 55, 75, 80, 88), "glow": (40, 55, 90, 100, 82, 88), "water": (180, 200, 40, 55, 70, 80),
               "cloud": (330, 350, 60, 80, 92, 96), "fog": (280, 320, 30, 50, 88, 93), "top": (220, 250, 40, 60, 78, 86),
               "bottom": (330, 350, 60, 80, 84, 90)},
    "sober": {"ground": (210, 230, 6, 14, 10, 16), "haze": (205, 225, 6, 14, 48, 58), "accent_a": (35, 45, 15, 30, 70, 80),
              "accent_b": (200, 220, 10, 20, 65, 75), "glow": (35, 45, 40, 60, 70, 78), "water": (200, 215, 10, 20, 35, 45),
              "cloud": (210, 220, 5, 12, 80, 88), "fog": (210, 220, 5, 12, 72, 80), "top": (215, 225, 10, 18, 14, 22),
              "bottom": (210, 220, 8, 16, 38, 48)},
    "earthy": {"ground": (18, 35, 30, 45, 10, 17), "haze": (28, 40, 30, 45, 52, 64), "accent_a": (30, 45, 70, 85, 58, 68),
               "accent_b": (12, 22, 55, 70, 45, 55), "glow": (28, 38, 90, 100, 62, 70), "water": (160, 185, 18, 30, 34, 44),
               "cloud": (30, 40, 30, 45, 85, 92), "fog": (30, 42, 25, 40, 74, 82), "top": (20, 35, 30, 45, 18, 26),
               "bottom": (30, 40, 45, 60, 50, 60)},
    "icy": {"ground": (205, 225, 25, 40, 14, 22), "haze": (190, 210, 30, 50, 70, 82), "accent_a": (180, 195, 70, 90, 75, 85),
            "accent_b": (205, 225, 60, 80, 78, 88), "glow": (190, 200, 70, 90, 80, 88), "water": (190, 205, 40, 60, 45, 58),
            "cloud": (195, 210, 25, 45, 92, 97), "fog": (195, 210, 25, 40, 86, 92), "top": (215, 230, 50, 70, 16, 26),
            "bottom": (190, 205, 40, 60, 60, 72)},
    "high_fantasy": {"ground": (255, 285, 35, 55, 10, 18), "haze": (270, 300, 40, 60, 50, 62), "accent_a": (40, 52, 85, 100, 60, 68),
                     "accent_b": (275, 300, 70, 90, 58, 68), "glow": (42, 52, 95, 100, 65, 72), "water": (170, 190, 55, 75, 40, 52),
                     "cloud": (280, 310, 40, 60, 84, 92), "fog": (260, 290, 35, 55, 72, 82), "top": (250, 275, 60, 80, 14, 24),
                     "bottom": (290, 320, 55, 75, 40, 52)},
    "neon": {"ground": (240, 270, 30, 50, 5, 10), "haze": (280, 300, 60, 80, 30, 42), "accent_a": (300, 320, 95, 100, 58, 64),
             "accent_b": (178, 190, 95, 100, 50, 58), "glow": (300, 320, 100, 100, 62, 68), "water": (190, 210, 70, 90, 30, 40),
             "cloud": (290, 310, 50, 70, 60, 72), "fog": (270, 300, 50, 70, 40, 52), "top": (250, 270, 50, 70, 5, 10),
             "bottom": (290, 310, 70, 90, 22, 32)},
    "miami": {"ground": (270, 290, 40, 55, 14, 22), "haze": (330, 345, 60, 80, 62, 72), "accent_a": (330, 345, 85, 100, 65, 72),
              "accent_b": (172, 185, 70, 90, 52, 60), "glow": (25, 35, 95, 100, 62, 70), "water": (175, 190, 60, 80, 42, 52),
              "cloud": (330, 350, 70, 90, 82, 90), "fog": (320, 340, 50, 70, 76, 84), "top": (265, 285, 50, 70, 22, 32),
              "bottom": (15, 30, 85, 100, 62, 70)},
}

# Time of day: the sky's time, sun or moon, where it is (height, left to right), stars, window lights, how light colours are
TIMES: dict[str, dict] = {
    "dawn": {"time": "dawn", "sun": True, "height": (8, 22), "x": (15, 35), "stars": (10, 25), "windows": (20, 40), "light": 0.85, "warm": 0.35},
    "morning": {"time": "day", "sun": True, "height": (35, 55), "x": (20, 40), "stars": (0, 0), "windows": (0, 10), "light": 1.0, "warm": 0.0},
    "noon": {"time": "day", "sun": True, "height": (75, 92), "x": (40, 60), "stars": (0, 0), "windows": (0, 5), "light": 1.05, "warm": 0.0},
    "afternoon": {"time": "day", "sun": True, "height": (40, 60), "x": (60, 80), "stars": (0, 0), "windows": (0, 10), "light": 1.0, "warm": 0.1},
    "golden": {"time": "dusk", "sun": True, "height": (12, 25), "x": (60, 82), "stars": (0, 10), "windows": (30, 50), "light": 0.9, "warm": 0.5},
    "dusk": {"time": "dusk", "sun": False, "height": (5, 15), "x": (25, 75), "stars": (25, 45), "windows": (50, 70), "light": 0.7, "warm": 0.35},
    "night": {"time": "night", "sun": False, "height": (45, 75), "x": (20, 80), "stars": (60, 85), "windows": (60, 85), "light": 0.45, "warm": 0.0},
    "midnight": {"time": "night", "sun": False, "height": (55, 85), "x": (30, 70), "stars": (80, 100), "windows": (30, 60), "light": 0.35, "warm": 0.0},
}

# Mood: saturation and lightness (times), a tint blended in (colour, how much), how strong effects are, vignette; the
# kinds of cloud it favours (weights added to the weather's) and how it moves the cover (points)
MOODS: dict[str, dict] = {
    "calm": {"sat": 0.85, "light": 1.0, "pull": None, "strength": 0.75, "vignette": None,
             "clouds": {"cirrus": 2}, "cover": -6},
    "joyful": {"sat": 1.15, "light": 1.08, "pull": None, "strength": 1.0, "vignette": None,
               "clouds": {"cumulus": 2, "flat": 1}, "cover": -8},
    "wondrous": {"sat": 1.2, "light": 1.0, "pull": None, "strength": 1.1, "vignette": None,
                 "clouds": {"cirrus": 2}, "cover": -4},
    "mysterious": {"sat": 0.9, "light": 0.85, "pull": ("#6a4c9c", 0.18), "strength": 0.95, "vignette": (25, 40),
                   "clouds": {"layered": 1, "cirrus": 1}, "cover": 4},
    "melancholy": {"sat": 0.6, "light": 0.92, "pull": ("#5a6f8f", 0.2), "strength": 0.85, "vignette": (15, 30),
                   "clouds": {"layered": 2}, "cover": 8},
    "tense": {"sat": 0.9, "light": 0.88, "pull": None, "strength": 1.05, "vignette": (35, 50),
              "clouds": {"cirrus": 1, "storm": 1}, "cover": 4},
    "dramatic": {"sat": 1.1, "light": 0.95, "pull": None, "strength": 1.25, "vignette": (30, 45),
                 "clouds": {"storm": 2, "cumulus": 1}, "cover": 8},
    "dark": {"sat": 0.8, "light": 0.65, "pull": None, "strength": 1.0, "vignette": (50, 70),
             "clouds": {"storm": 2, "layered": 1}, "cover": 6},
}

# Energy: how fast things move (times), and how often their ranges vary (seconds)
ENERGY: dict[str, tuple[float, tuple[int, int]]] = {
    "still": (0.15, (180, 300)), "slow": (0.35, (120, 200)), "gentle": (0.55, (80, 140)), "steady": (0.75, (60, 100)),
    "lively": (1.0, (40, 70)), "restless": (1.25, (28, 50)), "wild": (1.55, (18, 35)), "frenzied": (1.9, (10, 22)),
}

# Weather: how much cloud (the sky's cover, a wide band: some days have less, some more), the kinds of cloud (weights:
# cirrus, the one that fits most scenes, is the usual; the others are a situation's), how dark the clouds are (a grey
# blended in), stars kept (times); what falls or blows is `fore`'s
WEATHERS: dict[str, dict] = {
    "clear": {"clouds": (0, 30), "kinds": {"cirrus": 7, "cumulus": 2, "layered": 1}, "grey": 0.0, "stars": 1.0},
    "breezy": {"clouds": (10, 60), "kinds": {"cirrus": 6, "cumulus": 2, "layered": 1}, "grey": 0.0, "stars": 0.9},
    "overcast": {"clouds": (60, 100), "kinds": {"cirrus": 4, "layered": 3, "cumulus": 1, "storm": 1}, "grey": 0.3, "stars": 0.1},
    "fog": {"clouds": (30, 80), "kinds": {"cirrus": 5, "layered": 2, "cumulus": 1}, "grey": 0.15, "stars": 0.4},
    "rain": {"clouds": (55, 95), "kinds": {"layered": 3, "storm": 3, "cirrus": 2}, "grey": 0.35, "stars": 0.1},
    "storm": {"clouds": (75, 100), "kinds": {"storm": 5, "layered": 1}, "grey": 0.55, "stars": 0.0},
    "snow": {"clouds": (40, 90), "kinds": {"cirrus": 4, "layered": 3, "cumulus": 1}, "grey": 0.1, "stars": 0.3},
    "dust": {"clouds": (10, 60), "kinds": {"cirrus": 5, "layered": 2, "cumulus": 1}, "grey": 0.0, "stars": 0.5},
}
# Flat (storybook) clouds suit fairy tales: the settings and colours that call for them (weights added)
FLAT_CLOUDS = {"fantasy": 3, "dream": 3, "mythic": 1, "pastel": 3, "high_fantasy": 2, "miami": 1}
STORM_GREY = "#3b404c"

SETTLEMENTS = {"fantasy": ("castle", "village"), "medieval": ("village", "castle"), "ancient": ("ruins", "ruins", "village"),
               "mythic": ("castle", "ruins", "pagoda"), "modern": ("city",), "post_apocalyptic": ("ruins",),
               "future": ("city",), "dream": ("pagoda", "castle", "city")}


class RecipeError(ValueError):
    pass


def check(choices: Any) -> dict[str, str]:
    """The eight choices, one per row."""
    if not isinstance(choices, dict):
        raise RecipeError("Choices: one per row")
    out = {}
    for row in ROWS:
        value = choices.get(row["key"])
        if value not in KEYS[row["key"]]:
            raise RecipeError(f"{row['name']}: one of {KEYS[row['key']]}")
        out[row["key"]] = value
    return out


def matrix() -> list[dict]:
    """The rows as the UI shows them (Colours: each palette's swatch, its middle colours)."""
    out = []
    for row in ROWS:
        options = []
        for key, name, icon in row["options"]:
            option = {"key": key, "name": name, "icon": icon}
            if row["key"] == "palette":
                band = PALETTES[key]
                option["swatch"] = [_hsl((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2)
                                    for b in (band["top"], band["haze"], band["accent_a"], band["accent_b"], band["glow"])]
            options.append(option)
        out.append({"key": row["key"], "name": row["name"], "options": options})
    return out


# -- colour ------------------------------------------------------------------------------------------------------------


def _hsl(h: float, s: float, light: float) -> str:
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360, max(0.0, min(100.0, light)) / 100, max(0.0, min(100.0, s)) / 100)
    return "#{:02x}{:02x}{:02x}".format(round(r * 255), round(g * 255), round(b * 255))


def _mix(colour: str, tint: str, amount: float) -> str:
    """A colour blended toward a tint (by `amount`, 0 to 1)."""
    a = [int(colour[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(tint[i:i + 2], 16) for i in (1, 3, 5)]
    return "#{:02x}{:02x}{:02x}".format(*(round(x + (y - x) * amount) for x, y in zip(a, b)))


WARM = "#ffa860"


class _Dice:
    def __init__(self, seed: int):
        self.r = random.Random(seed)

    def u(self, lo: float, hi: float) -> float:
        return self.r.uniform(lo, hi)

    def i(self, lo: int, hi: int) -> int:
        return self.r.randint(lo, hi)

    def pick(self, options):
        return self.r.choice(list(options))

    def weighted(self, weights: dict[str, float]) -> str:
        keys = [k for k, w in weights.items() if w > 0]
        return self.r.choices(keys, weights=[weights[k] for k in keys])[0]

    def chance(self, p: float) -> bool:
        return self.r.random() < p

    def span(self, lo: float, hi: float, width: float) -> list[float]:
        """A range of `width` inside [lo, hi] (an animated setting drifting in it)."""
        lo, hi = min(lo, hi), max(lo, hi)
        width = min(width, hi - lo)
        start = self.u(lo, hi - width)
        return [round(start, 1), round(start + width, 1)]


def _colours(d: _Dice, c: dict[str, str]) -> dict[str, str]:
    """Every role's colour: the palette's band, then the time of day (lightness, warmth) and the mood."""
    time, mood = TIMES[c["time"]], MOODS[c["mood"]]
    out = {}
    for role, (h0, h1, s0, s1, l0, l1) in PALETTES[c["palette"]].items():
        h, s, light = d.u(h0, h1), d.u(s0, s1), d.u(l0, l1)
        s *= mood["sat"]
        lights = role in ("accent_a", "accent_b", "glow")  # lights keep their light
        if not lights:
            factor = time["light"] * mood["light"]
            light = light * (0.6 + 0.4 * factor) if role == "ground" else light * factor
        colour = _hsl(h, s, light)
        if time["warm"] and role in ("haze", "fog", "cloud", "bottom"):
            colour = _mix(colour, WARM, time["warm"] * 0.35)
        if mood["pull"] and not lights:
            colour = _mix(colour, *mood["pull"])
        out[role] = colour
    return out


# -- effects -----------------------------------------------------------------------------------------------------------


def _fx(kind: str, intensity: list[float], vary: float, /, **params) -> dict:
    effect = efx.new_effect(kind, **params)
    lo, hi = sorted(max(0.0, min(100.0, v)) for v in intensity)
    effect["intensity"] = [round(lo, 1), round(hi, 1)]
    effect["vary"] = round(vary, 1) if efx.EFFECTS[kind]["intensity"] else 0
    return effect


class _Recipe:
    def __init__(self, choices: dict[str, str], seed: int):
        self.c = choices
        self.d = _Dice(seed)
        self.col = _colours(self.d, choices)
        self.time = TIMES[choices["time"]]
        self.mood = MOODS[choices["mood"]]
        self.weather = WEATHERS[choices["weather"]]
        self.e, vary = ENERGY[choices["energy"]]
        self.vary_range = vary
        self.night = choices["time"] in ("dusk", "night", "midnight")

    # helpers
    def vary(self) -> float:
        return self.d.u(*self.vary_range)

    def amount(self, lo: float, hi: float, width: float = 18) -> list[float]:
        """An intensity range, scaled by the mood."""
        k = self.mood["strength"]
        return self.d.span(lo * k, min(100, hi * k), width)

    def wind(self, lo: float, hi: float) -> list[float]:
        """A signed drift (one way, chosen once), scaled by the energy."""
        sign = self.d.pick((-1, 1))
        a, b = sorted((sign * lo * self.e, sign * hi * self.e))
        return [round(max(-100, a), 1), round(min(100, b), 1)]

    def speed(self, base: float, top: float = 100) -> float:
        return round(min(top, base * self.e), 1)

    # layers
    def far(self) -> list[dict]:
        place, col = self.c["place"], self.col
        if place == "space":
            out = [_fx("space", self.amount(30, 62, 20), self.vary(), nebula_a=_mix(col["accent_b"], "#000000", 0.45),
                       nebula_b=_mix(col["accent_a"], "#000000", 0.6),
                       stars=round(self.d.u(60, 95)), planet=self.c["setting"] in ("future", "fantasy", "mythic", "dream") or self.d.chance(0.5),
                       planet_color=col["haze"], planet_size=round(self.d.u(15, 55)), drift=round(self.d.u(5, 20) * self.e, 1))]
        elif place == "abstract":
            # Depth: a darker top (a pale palette alone washes out)
            out = [_fx("gradient", [50, 50], 0, style=self.d.pick(("vertical", "radial")), top=_mix(col["top"], "#0b0a12", 0.45),
                       bottom=col["bottom"])]
            out.append(_fx("abstract", self.amount(60, 90, 20), self.vary(), style=self._dreamy_style(),
                           color_a=col["accent_a"], color_b=col["accent_b"], speed=self.speed(self.d.u(15, 30)),
                           size=self.d.span(35, 80, 20)))
        else:
            out = [self._sky()]
        # The wonder in the sky: auroras, rays
        magic = self.c["magic"]
        if place == "space":
            if magic in ("arcane", "eldritch", "divine"):
                out.append(_fx("abstract", self.amount(20, 45, 12), self.vary(), style="constellation", color_a=col["accent_b"],
                               color_b=col["glow"], speed=self.speed(self.d.u(5, 15))))
        elif place != "abstract" and len(out) < efx.MAX_EFFECTS:
            if magic in ("arcane", "eldritch") and self.night or (self.c["palette"] == "high_fantasy" and self.night):
                out.append(_fx("abstract", self.amount(30, 60, 18), self.vary(), style="aurora", color_a=col["accent_b"],
                               color_b=col["accent_a"] if magic != "eldritch" else "#3cff9a", speed=self.speed(self.d.u(15, 30))))
            elif magic == "divine" and place != "space":
                out.append(_fx("abstract", self.amount(25, 50, 15), self.vary(), style="rays", color_a=col["glow"],
                               color_b="#fff4d6", speed=self.speed(self.d.u(10, 20))))
        return out

    def _clouds(self) -> tuple[list[float], dict]:
        """The sky's clouds: how many (a level in the weather's band, moved by the mood, drifting a little or a lot),
        what kind (weighted by the weather and the mood), how big, how high, how they move, how dark."""
        d, w = self.d, self.weather
        lo, hi = w["clouds"]
        cover = max(0.0, min(100.0, d.u(lo, hi) + self.mood["cover"]))
        drift = d.u(4, 30)
        span = [round(max(0.0, cover - drift / 2), 1), round(min(100.0, cover + drift / 2), 1)]
        weights = dict(w["kinds"])
        for kind, extra in self.mood["clouds"].items():
            weights[kind] = weights.get(kind, 0) + extra
        if self.c["weather"] not in ("storm", "rain"):
            weights["flat"] = weights.get("flat", 0) + FLAT_CLOUDS.get(self.c["setting"], 0) + FLAT_CLOUDS.get(self.c["palette"], 0)
        style = d.weighted(weights)
        height = {"cirrus": (50, 88), "storm": (12, 45), "layered": (20, 65), "cumulus": (25, 70), "flat": (30, 72)}[style]
        motion = d.pick(("still", "still", "drift") if self.e < 0.3 else ("drift", "drift", "billow", "still") if self.e < 0.6
                        else ("billow", "billow", "drift"))
        colour = _mix(self.col["cloud"], STORM_GREY, w["grey"] * d.u(0.7, 1.2)) if w["grey"] else self.col["cloud"]
        return span, {"cloud_style": style, "cloud_motion": motion, "cloud_scale": round(d.u(15, 90)),
                      "cloud_height": round(d.u(*height)), "clouds": colour}

    def _sky(self) -> dict:
        t, d = self.time, self.d
        dark_moon = self.c["time"] == "midnight"
        cover, clouds = self._clouds()
        stars = d.u(*t["stars"]) * self.weather["stars"]
        return _fx("sky", cover, self.vary(), time=t["time"], sun=t["sun"],
                   moon=not t["sun"] and not dark_moon, height=round(d.u(*t["height"])), body_x=round(d.u(*t["x"])),
                   body_size=round(d.u(80, 150) if self.c["mood"] in ("dramatic", "wondrous") or self.c["time"] == "golden" else d.u(70, 115)),
                   glow=round(d.u(55, 85) if self.c["mood"] in ("wondrous", "dramatic", "joyful") else d.u(30, 55)),
                   moon_phase=round(d.u(50, 100)), stars=round(stars), **clouds,
                   wind=self.wind(8, 30), billow=self.d.span(5, min(100, 40 * self.e + 10), 12))

    def _dreamy_style(self) -> str:
        return {"arcane": "constellation", "eldritch": "ink", "divine": "rays", "fey": "bokeh", "primal": "flow",
                "infernal": "ink", "subtle": "dust"}.get(self.c["magic"]) or self.d.pick(("aurora", "flow", "ink", "caustics"))

    def near(self) -> list[dict]:
        place, col, d = self.c["place"], self.col, self.d
        out: list[dict] = []
        if place == "abstract":
            out.append(_fx("abstract", self.amount(40, 70, 18), self.vary(), style=d.pick(("caustics", "prisms", "flow", "bokeh")),
                           color_a=col["accent_b"], color_b=col["accent_a"], size=d.span(30, 75, 18),
                           speed=self.speed(d.u(10, 30))))
        elif place != "space" or d.chance(0.45):
            out.append(self._landscape())
        # Fog among the land
        dust = self.c["weather"] == "dust"
        fog = self.c["weather"] == "fog" or dust or (self.c["mood"] == "mysterious" and d.chance(0.7)) or (
            place in ("forest", "mountains", "coast") and self.c["time"] in ("dawn", "morning") and d.chance(0.5))
        if fog and place not in ("space", "abstract"):
            thick = self.c["weather"] == "fog"
            out.append(_fx("fog", self.amount(45, 80) if thick else self.amount(25, 50), self.vary(),
                           speed=self.wind(5, 25)[1] if not dust else self.wind(30, 70)[1], size=round(d.u(45, 80)),
                           opacity=round(d.u(50, 75) if thick else d.u(35, 55) if dust else d.u(30, 50)),
                           ground=round(d.u(25, 55) if dust else d.u(40, 80)),
                           color=col["haze"] if dust else col["fog"]))
        # Magic among the land
        magic = self.c["magic"]
        spark = {"fey": ("bokeh", col["accent_a"], col["glow"]), "eldritch": ("ink", "#3a1f5c", "#2f8f5a"),
                 "primal": ("flow", col["accent_a"], col["water"])}.get(magic)
        if spark and place not in ("abstract", "space") and len(out) < efx.MAX_EFFECTS:
            style, a, b = spark
            out.append(_fx("abstract", self.amount(12, 32), self.vary(), style=style, color_a=a, color_b=b,
                           size=d.span(20, 60, 15), speed=self.speed(d.u(10, 25)),
                           aperture=d.pick(("round", "hex", "ring")) if magic != "fey" else d.pick(("round", "heart", "star"))))
        return out[:efx.MAX_EFFECTS]

    def _landscape(self) -> dict:
        place, setting, col, d = self.c["place"], self.c["setting"], self.col, self.d
        palette, weather = self.c["palette"], self.c["weather"]
        warm = palette in ("earthy", "miami") or place == "desert"
        cold = palette == "icy" or weather == "snow"
        p: dict[str, Any] = {"seed": d.i(1, 999), "color": col["ground"], "haze": col["haze"],
                             "hills": False, "valley": False, "mountains": False, "forest": False, "buildings": False, "water": False}
        # Mountains
        if place == "mountains" or (place in ("countryside", "forest", "coast", "city") and d.chance(0.45)) or (
                place == "desert" and d.chance(0.65)) or place == "space":
            p["mountains"] = True
            if place == "space":
                style = d.pick(("volcanic", "karst", "mesa"))
            elif setting == "post_apocalyptic" or self.c["magic"] == "infernal":
                style = "volcanic"
            elif place == "desert" or (warm and d.chance(0.5)):
                style = "mesa"
            elif setting in ("mythic", "dream") and d.chance(0.6):
                style = "karst"
            else:
                style = "alpine"
            big = place == "mountains"
            p.update(mountain_style=style, mountain_height=round(d.u(55, 85) if big else d.u(25, 50)),
                     mountain_layers=d.i(3, 6) if big else d.i(1, 3), mountain_density=round(d.u(40, 75)),
                     mountain_detail=round(d.u(40, 80)), mountain_height_drop=round(d.u(25, 60)),
                     mountain_fog=d.span(25, 70, 18) if big or weather == "fog" else d.span(0, 30, 10))
        # Hills
        if place in ("countryside", "desert", "forest", "coast") or (place == "space") or d.chance(0.4):
            p["hills"] = True
            p["hill_style"] = "dunes" if place == "desert" else "moor" if place == "space" or (palette == "sober" and d.chance(0.5)) else "rolling"
            p["hill_height"] = round(d.u(55, 85) if place == "desert" else d.u(30, 65))
            p["valley"] = place == "countryside" and d.chance(0.5)
        # Forest
        if place in ("forest", "countryside", "mountains") or (place in ("coast", "city") and d.chance(0.35)) or (place == "desert" and d.chance(0.3)):
            p["forest"] = True
            if place in ("desert", "coast") and warm:
                style = "palms"
            elif cold:
                style = d.pick(("pine", "pine", "birch"))
            elif setting == "dream" or setting == "mythic":
                style = d.pick(("cypress", "birch", "mixed"))
            else:
                style = d.pick(("broadleaf", "mixed", "pine", "birch"))
            dense = place == "forest"
            p.update(forest_style=style, tree_density=round(d.u(65, 95) if dense else d.u(20, 50)),
                     tree_layers=d.i(4, 6) if dense else d.i(1, 3))
        # Settlements
        if place == "city" or (place in ("countryside", "coast", "desert") and d.chance(0.4)):
            p["buildings"] = True
            city = place == "city"
            windows = self.time["windows"]
            lit = {"post_apocalyptic": 0.3, "ancient": 0.4}.get(setting, 1.0)
            p.update(building_style=d.pick(SETTLEMENTS[setting]), building_density=round(d.u(60, 90) if city else d.u(15, 40)),
                     building_layers=d.i(3, 5) if city else d.i(1, 2), building_size=d.span(50, 200 if city else 110, 50),
                     windows=d.span(windows[0] * lit, max(windows[0] * lit, windows[1] * lit), 15),
                     window_color=col["glow"] if setting in ("future", "dream") or palette in ("neon", "miami") else d.pick((col["glow"], "#ffbd72")),
                     window_bloom=self.night or palette == "neon")
        # Water
        if place == "coast" or (place in ("countryside", "mountains", "forest") and d.chance(0.4)):
            p["water"] = True
            p.update(water_style="sea" if place == "coast" else d.pick(("lake", "river")), water_color=col["water"],
                     water_level=round(d.u(24, 40) if place == "coast" else d.u(10, 22)),
                     water_motion=d.span(10, min(100, 25 + 45 * self.e), 15), roughness=d.span(15, min(100, 30 + 40 * self.e), 15),
                     waterfalls=place == "mountains" and d.chance(0.5))
        if not any(p[k] for k in ("mountains", "hills", "forest", "buildings")):
            p["hills"] = True  # never an empty landscape
        return _fx("landscape", self.d.span(5, min(100, 25 + 35 * self.e), 15), self.vary(), **p)

    def fore(self) -> list[dict]:
        weather, place, setting, magic, col, d = self.c["weather"], self.c["place"], self.c["setting"], self.c["magic"], self.col, self.d
        out: list[dict] = []
        speed = lambda base: min(200, base * (0.5 + 0.6 * self.e))  # noqa: E731
        if weather == "breezy":
            out.append(_fx("weather", self.amount(15, 35), self.vary(), kind="wind", wind=self.wind(25, 55), chaos=round(d.u(30, 60)),
                           opacity=round(d.u(25, 45)), color=col["cloud"], speed=round(speed(100))))
            if place in ("forest", "countryside", "mountains") or self.c["palette"] in ("earthy",):
                out.append(_fx("weather", self.amount(15, 40), self.vary(), kind="leaves", wind=self.wind(20, 45),
                               speed=round(speed(90)), leaf_style=d.pick(("mixed", "maple", "oak", "birch", "willow"))))
            elif self.c["palette"] in ("pastel", "miami") or self.c["mood"] == "joyful":
                out.append(_fx("weather", self.amount(15, 35), self.vary(), kind="petals", wind=self.wind(20, 40), speed=round(speed(80))))
        elif weather == "fog":
            out.append(_fx("fog", self.amount(20, 40), self.vary(), speed=self.wind(5, 20)[1], size=round(d.u(50, 85)),
                           opacity=round(d.u(25, 45)), ground=round(d.u(10, 40)), color=col["fog"]))
        elif weather == "rain":
            out.append(_fx("weather", self.amount(30, 70), self.vary(), kind="rain", wind=self.wind(5, 30), length=round(d.u(40, 70)),
                           speed=round(speed(110)), opacity=round(d.u(55, 85)), color=col["cloud"]))
        elif weather == "storm":
            out.append(_fx("weather", self.amount(60, 95), self.vary(), kind="storm", wind=self.wind(25, 60), length=round(d.u(55, 85)),
                           lightning=d.span(45, 90, 20), speed=round(speed(130)), chaos=round(d.u(40, 75))))
        elif weather == "snow":
            icy_clear = self.c["palette"] == "icy" and self.c["mood"] in ("calm", "wondrous")
            out.append(_fx("weather", self.amount(25, 70), self.vary(), kind="diamond_dust" if icy_clear and d.chance(0.5) else "snow",
                           wind=self.wind(5, 35), chaos=round(d.u(25, 60)), speed=round(speed(70)), color=col["cloud"],
                           depth=round(d.u(50, 90))))
        elif weather == "dust":
            if place == "desert" or self.c["palette"] == "earthy":
                out.append(_fx("weather", self.amount(30, 75), self.vary(), kind="sandstorm", wind=self.wind(35, 80), color=col["haze"],
                               speed=round(speed(110))))
            elif setting == "post_apocalyptic" or magic == "infernal" or self.c["mood"] == "dark":
                out.append(_fx("weather", self.amount(25, 55), self.vary(), kind="ash", wind=self.wind(5, 25), speed=round(speed(60))))
            else:
                out.append(_fx("abstract", self.amount(20, 45), self.vary(), style="dust", color_a=col["haze"], color_b=col["glow"],
                               size=round(d.u(15, 35)), speed=self.speed(d.u(10, 30))))
        # Magic in the air (never a second of a kind already falling)
        falling = {e["params"].get("kind") for e in out if e["kind"] == "weather"}
        if magic == "fey":
            kind = "fireflies" if self.night else ("spores" if place == "forest" or "petals" in falling else "petals")
            out.append(_fx("weather", self.amount(20, 45), self.vary(), kind=kind, color=col["glow"] if kind != "petals" else col["accent_a"],
                           wind=self.wind(3, 15), speed=round(speed(50))))
        elif magic == "infernal":
            out.append(_fx("weather", self.amount(30, 65), self.vary(), kind="embers", wind=self.wind(5, 20), chaos=round(d.u(40, 70)),
                           speed=round(speed(80))))
        elif magic == "primal":
            out.append(_fx("weather", self.amount(15, 40), self.vary(), kind="spores" if self.night or "leaves" in falling else "leaves", wind=self.wind(10, 30),
                           color=col["accent_a"], speed=round(speed(60))))
        elif magic == "subtle" or (magic == "mundane" and setting == "ancient"):
            out.append(_fx("abstract", self.amount(10, 25), self.vary(), style="dust", color_a=col["glow"], color_b=col["cloud"],
                           size=round(d.u(12, 25)), speed=self.speed(d.u(8, 18))))
        elif magic == "arcane":
            out.append(_fx("abstract", self.amount(15, 35), self.vary(), style="bokeh", aperture=d.pick(("hex", "star", "octagon")),
                           color_a=col["accent_b"], color_b=col["accent_a"], size=d.span(25, 60, 15), speed=self.speed(d.u(10, 25))))
        elif magic == "eldritch":
            out.append(_fx("weather", self.amount(15, 35), self.vary(), kind="spores", color="#7dffb0", wind=self.wind(2, 10),
                           speed=round(speed(35))))
        elif magic == "divine":
            out.append(_fx("abstract", self.amount(12, 30), self.vary(), style="bokeh", aperture="round", color_a="#fff4d6",
                           color_b=col["glow"], size=d.span(20, 50, 12), speed=self.speed(d.u(8, 18))))
        elif self.c["palette"] == "neon" and setting in ("future", "modern"):
            out.append(_fx("abstract", self.amount(15, 35), self.vary(), style="bokeh", aperture="round", color_a=col["accent_a"],
                           color_b=col["accent_b"], size=d.span(30, 70, 15), speed=self.speed(d.u(8, 20))))
        # The edges: darker for dark, tense, dramatic and mysterious moods (red for the infernal)
        if self.mood["vignette"]:
            lo, hi = self.mood["vignette"]
            out.append(_fx("vignette", self.d.span(lo, hi, 10), self.vary(), size=round(d.u(45, 65)),
                           color="#1a0503" if magic == "infernal" else "#000000"))
        # At most the layer's: the weather first, then the vignette, then the magic
        if len(out) > efx.MAX_EFFECTS:
            out = out[:efx.MAX_EFFECTS - 1] + [out[-1]]
        return out


# -- refinements (plan 93) -------------------------------------------------------------------------------------------
# Details the matrix can't say ("a storm offshore", "warm windows"), each a defined change to the recipe's result:
# narrowing a range, requiring an effect or taking one away. Applied in this order (a later one wins), with dice of
# their own: the same roll with and without them is the same scene.
TAGS: dict[str, str] = {
    # the sky
    "clear_sky": "Clear sky", "cloudy_sky": "Heavy clouds", "distant_storm": "Distant storm", "no_lightning": "No lightning",
    "full_moon": "Full moon", "no_moon": "No moon", "big_moon": "Big sun or moon", "starry": "Starry sky",
    "aurora": "Aurora", "sunbeams": "Light rays",
    "wispy_clouds": "Wispy clouds", "fluffy_clouds": "Fluffy clouds", "flat_clouds": "Flat clouds",
    "clouds_white": "White clouds", "clouds_grey": "Grey clouds", "clouds_pink": "Pink clouds", "clouds_purple": "Purple clouds",
    "clouds_gold": "Golden clouds", "clouds_orange": "Orange clouds", "clouds_red": "Red clouds", "clouds_blue": "Blue clouds",
    # the air
    "heavy_rain": "Heavy rain", "light_rain": "Light rain", "no_rain": "No rain", "thick_fog": "Thick fog",
    "no_fog": "No fog", "strong_wind": "Strong wind", "still_air": "Still air", "falling_leaves": "Falling leaves",
    "petals": "Petals", "fireflies": "Fireflies", "embers": "Embers",
    # the land
    "warm_windows": "Warm windows", "dark_windows": "Dark windows", "castle": "A castle", "ruins": "Ruins",
    "village": "A village", "river": "A river", "lake": "A lake", "waterfalls": "Waterfalls", "no_water": "No water",
    "snowy_peaks": "Snowy peaks", "volcano": "A volcano", "palms": "Palm trees", "pines": "Pine trees", "no_trees": "No trees",
}


CLOUD_KINDS = {"wispy_clouds": "cirrus", "fluffy_clouds": "cumulus", "flat_clouds": "flat"}
CLOUD_COLOURS = {"clouds_white": "#f4f6fb", "clouds_grey": "#8a909c", "clouds_pink": "#ff9fc8", "clouds_purple": "#a77be0",
                 "clouds_gold": "#ffcf6b", "clouds_orange": "#ff9a52", "clouds_red": "#e8584f", "clouds_blue": "#8fb8ff"}


def check_tags(tags: Any) -> list[str]:
    """Refinements: known ones, each once, in the allowlist's order."""
    if tags is None:
        return []
    if not isinstance(tags, list) or any(not isinstance(t, str) for t in tags):
        raise RecipeError("Refinements: a list of their keys")
    unknown = [t for t in tags if t not in TAGS]
    if unknown:
        raise RecipeError(f"Unknown refinement '{unknown[0]}'")
    return [t for t in TAGS if t in tags]


def _first(effects: list[dict], kind: str, test=lambda e: True) -> dict | None:
    return next((e for e in effects if e["kind"] == kind and test(e)), None)


def _weathers(effects: list[dict], *kinds: str) -> list[dict]:
    return [e for e in effects if e["kind"] == "weather" and e["params"].get("kind") in kinds]


def _scale(value: Any, k: float) -> Any:
    if isinstance(value, list):
        return [round(max(-100, min(100, v * k)), 1) for v in value]
    return round(max(-100, min(100, value * k)), 1) if isinstance(value, (int, float)) else value


def _refine(recipe: "_Recipe", layers: dict[str, list[dict]], tags: list[str], seed: int) -> None:
    """Each refinement's change, in place."""
    d, col = _Dice(seed ^ 0x5EED), recipe.col
    far, near, fore = layers["far"], layers["near"], layers["fore"]
    sky = _first(far, "sky")
    land = _first(near, "landscape")
    room = lambda layer: len(layer) < efx.MAX_EFFECTS  # noqa: E731
    add = lambda layer, effect: room(layer) and layer.append(effect)  # noqa: E731

    def falling(kind: str, **params) -> None:
        if not _weathers(fore, kind):
            effect = _fx("weather", d.span(20, 45, 15), recipe.vary(), kind=kind, wind=recipe.wind(5, 25), **params)
            if room(fore):
                fore.insert(0, effect)
            else:  # the vignette and the weather stay: the magic gives way
                fore[-2 if fore[-1]["kind"] == "vignette" else -1] = effect

    for tag in tags:
        p = sky["params"] if sky else None
        if tag == "clear_sky" and sky:
            sky["intensity"] = [0, round(d.u(0, 5), 1)]
        elif tag == "cloudy_sky" and sky:
            sky["intensity"] = d.span(68, 98, 15)
            p["cloud_style"] = p["cloud_style"] if p["cloud_style"] in ("layered", "storm") else "layered"
        elif tag == "distant_storm":
            if sky:
                sky["intensity"] = d.span(62, 88, 14)
                p.update(cloud_style="storm", clouds=_mix(p["clouds"], STORM_GREY, 0.5), cloud_height=round(d.u(12, 35)))
            for e in _weathers(fore, "rain", "storm"):  # the rain stays out there: faint here
                e["intensity"] = [round(d.u(2, 6), 1), round(d.u(8, 14), 1)]
                e["params"]["length"] = round(d.u(25, 45))
        elif tag == "no_lightning":
            for e in _weathers(fore, "storm"):
                e["params"]["lightning"] = 0
        elif tag in ("full_moon", "no_moon") and sky:
            p["moon"] = tag == "full_moon"
            if tag == "full_moon":
                p["moon_phase"] = 100
        elif tag == "big_moon" and sky:
            p["body_size"] = round(d.u(150, 180))
        elif tag == "starry" and sky:
            p["stars"] = round(d.u(90, 100))
            sky["intensity"] = [min(v, 20) for v in sky["intensity"]]
        elif tag in CLOUD_KINDS and sky:
            p["cloud_style"] = CLOUD_KINDS[tag]
            if tag == "flat_clouds" and sky["intensity"][1] < 25:  # storybook clouds want to be seen
                sky["intensity"] = d.span(30, 60, 12)
        elif tag in CLOUD_COLOURS and sky:
            p["clouds"] = _mix(CLOUD_COLOURS[tag], p["clouds"], d.u(0.0, 0.12))
            if sky["intensity"][1] < 15:  # coloured clouds asked for: some to see
                sky["intensity"] = d.span(25, 50, 12)
        elif tag == "aurora" and not _first(far, "abstract", lambda e: e["params"].get("style") == "aurora"):
            add(far, _fx("abstract", d.span(35, 65, 15), recipe.vary(), style="aurora", color_a=col["accent_b"],
                         color_b=col["accent_a"], speed=recipe.speed(d.u(15, 30))))
        elif tag == "sunbeams" and not _first(far, "abstract", lambda e: e["params"].get("style") == "rays"):
            add(far, _fx("abstract", d.span(25, 50, 12), recipe.vary(), style="rays", color_a=col["glow"], color_b="#fff4d6",
                         speed=recipe.speed(d.u(8, 18))))
        elif tag in ("heavy_rain", "light_rain"):
            rain = _weathers(fore, "rain", "storm")
            if not rain:
                falling("rain", length=round(d.u(40, 70)), color=col["cloud"])
                rain = _weathers(fore, "rain")
            for e in rain:
                e["intensity"] = d.span(72, 96, 12) if tag == "heavy_rain" else d.span(6, 24, 10)
                if tag == "light_rain":
                    e["params"]["length"] = round(d.u(25, 45))
        elif tag == "no_rain":
            fore[:] = [e for e in fore if not (e["kind"] == "weather" and e["params"].get("kind") in ("rain", "storm"))]
        elif tag == "thick_fog":
            fog = _first(near, "fog")
            if fog is None and room(near):
                fog = _fx("fog", [0, 0], recipe.vary(), speed=recipe.wind(5, 20)[1], size=round(d.u(55, 85)),
                          ground=round(d.u(35, 70)), color=col["fog"])
                near.append(fog)
            if fog:
                fog["intensity"] = d.span(66, 92, 12)
                fog["params"]["opacity"] = round(d.u(70, 88))
        elif tag == "no_fog":
            near[:] = [e for e in near if e["kind"] != "fog"]
            fore[:] = [e for e in fore if e["kind"] != "fog"]
        elif tag in ("strong_wind", "still_air"):
            k = 1.8 if tag == "strong_wind" else 0.15
            for e in far + near + fore:
                for key in ("wind", "speed") if e["kind"] in ("weather", "fog") else ("wind",):
                    if key in e["params"] and not (e["kind"] == "weather" and key == "speed"):
                        e["params"][key] = _scale(e["params"][key], k)
            if land:
                land["intensity"] = d.span(65, 95, 12) if tag == "strong_wind" else [0, round(d.u(0, 6), 1)]
            if tag == "strong_wind":
                falling("wind", chaos=round(d.u(50, 80)), opacity=round(d.u(30, 50)), color=col["cloud"])
            else:
                fore[:] = [e for e in fore if not (e["kind"] == "weather" and e["params"].get("kind") == "wind")]
        elif tag == "falling_leaves":
            falling("leaves", leaf_style=d.pick(("mixed", "maple", "oak", "birch", "willow")))
        elif tag == "petals":
            falling("petals")
        elif tag == "fireflies":
            falling("fireflies", color=col["glow"])
        elif tag == "embers":
            falling("embers", chaos=round(d.u(40, 70)))
        elif land:
            q = land["params"]
            if tag == "warm_windows" and q["buildings"]:
                lo, hi = q["windows"] if isinstance(q["windows"], list) else (q["windows"], q["windows"])
                q.update(window_color=_mix("#ffb46a", col["glow"], d.u(0, 0.15)), window_bloom=True,
                         windows=[round(min(100, lo + 15), 1), round(min(100, hi + 20), 1)])
            elif tag == "dark_windows" and q["buildings"]:
                q["windows"] = [0, 0]
            elif tag in ("castle", "ruins", "village"):
                if not q["buildings"]:
                    q.update(buildings=True, building_density=round(d.u(22, 45)), building_layers=d.i(1, 2),
                             building_size=d.span(60, 140, 40), windows=d.span(0, 40 if recipe.night else 8, 10),
                             window_color=col["glow"])
                q["building_style"] = tag
            elif tag in ("river", "lake"):
                if not q["water"]:
                    q.update(water=True, water_color=col["water"], water_level=round(d.u(10, 22)),
                             water_motion=d.span(10, 45, 12), roughness=d.span(15, 50, 12))
                q["water_style"] = tag
            elif tag == "waterfalls":
                if not q["water"]:
                    q.update(water=True, water_style="river", water_color=col["water"], water_level=round(d.u(12, 22)))
                if not q["mountains"]:
                    q.update(mountains=True, mountain_height=round(d.u(50, 75)), mountain_layers=d.i(2, 4))
                q["waterfalls"] = True
            elif tag == "no_water":
                q.update(water=False, waterfalls=False)
            elif tag in ("snowy_peaks", "volcano"):
                if not q["mountains"]:
                    q.update(mountains=True, mountain_height=round(d.u(55, 80)), mountain_layers=d.i(2, 4),
                             mountain_density=round(d.u(40, 70)))
                q["mountain_style"] = "alpine" if tag == "snowy_peaks" else "volcanic"
                if tag == "snowy_peaks":
                    q["mountain_haze"] = _mix(q.get("mountain_haze") or q["haze"], "#f4f8ff", 0.45)
            elif tag in ("palms", "pines"):
                if not q["forest"]:
                    q.update(forest=True, tree_density=round(d.u(30, 60)), tree_layers=d.i(1, 3))
                q["forest_style"] = "palms" if tag == "palms" else "pine"
            elif tag == "no_trees":
                q["forest"] = False
                if not any(q[k] for k in ("mountains", "hills", "buildings")):
                    q["hills"] = True


def generate(choices: dict[str, str], seed: int, tags: list[str] | None = None) -> dict:
    """An environment from the eight choices (checked with `check`), a seed and refinements (plan 93: `check_tags`):
    {name, far, near, fore}, each layer checked by the catalog."""
    c = check(choices)
    refinements = check_tags(tags)
    recipe = _Recipe(c, seed)
    layers = {"far": recipe.far(), "near": recipe.near(), "fore": recipe.fore()}
    if refinements:
        _refine(recipe, layers, refinements, seed)
    return {"name": NAME, **{layer: efx.clean_layer(layer, {"effects": effects[:efx.MAX_EFFECTS]}) for layer, effects in layers.items()}}



def any_choices(rng: random.Random) -> dict[str, str]:
    """Eight random choices (tests; "fill the rest" is the UI's)."""
    return {row: rng.choice(keys) for row, keys in KEYS.items()}
