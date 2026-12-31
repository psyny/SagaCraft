"""Doubts about authored sigil vectors: plain checks of an entry against the spell's own words, for an author to
look at again. A doubt is a question, not a verdict: the conventions (authored/PROMPT.md) allow most of what is
flagged here in some case, and the author answers by leaving the entry or by authoring it again.

    essence   the spell rolls one kind of damage and its essence isn't drawn; or its first essence is a thing its
              text never names; or it offers five kinds of damage or more to choose from and isn't Magic alone
    reach     the range line says another distance class than the entry (a spell cast on oneself is read with its
              area, as lib/learned.py does)
    flow      the range or the name says a shape (a cone, a line, a wall) and the entry another

An author who looks at a doubt and keeps the entry marks it kept (`keep`): the entry lists the kinds of doubt it
was kept through (`"kept": ["reach"]`) and is not asked about them again until it is authored anew.
"""
from __future__ import annotations

import re

from lib import authored, learned

# The damage a spell's text names, and the essence that stands for it.
DAMAGE = {"fire": "Fire", "cold": "Cold", "lightning": "Lightning", "thunder": "Thunder", "acid": "Acid",
          "poison": "Poison", "necrotic": "Necrosis", "radiant": "Radiance", "force": "Force", "psychic": "Mind"}
# Essences that are a thing the text would name, and the words that name each.
NAMED = {"Fire": r"fire|flame|burn|blaz|ember|heat|scorch|ignit", "Cold": r"cold|ice|icy|frost|freez|snow|sleet|hail|chill|frigid|winter",
         "Lightning": r"lightning|electric|shock|spark|storm|thunderbolt", "Thunder": r"thunder|boom|sonic|shatter|concuss",
         "Acid": r"acid|corro|dissolv|caustic", "Poison": r"poison|venom|toxic|noxious|sicken|nause",
         "Water": r"water|wave|sea|rain|flood|drown|tidal|liquid|swim|river|ocean|mist|fog",
         "Plant": r"plant|vine|tree|thorn|root|wood|grass|leaf|leaves|bloom|flower|bark|herb|weed|seed|grove|druid|berr|club|staff",
         "Stone": r"stone|rock|earth|boulder|crystal|gem|petrif|pebble",
         "Metal": r"metal|steel|iron|blade|sword|dagger|weapon|armor|chain|coin|silver|gold|mithral|adamantine|hammer|ammunition|lock|construct|clockwork"}
# Damage the spell rolls (dice before it): a kind only named (immune to poison damage) is not what the spell does.
_DAMAGE = re.compile(r"\d+d\d+(?:\s*\+\s*[\w' ]{1,40}?)?\s+(" + "|".join(DAMAGE) + r")\s+damage")
# A choice among kinds of damage ("acid, cold, fire, lightning, or thunder"): with this many, no one of them is
# what the spell is made of (PROMPT.md: Magic alone).
_KINDS = "(?:" + "|".join(DAMAGE) + ")"
_CHOICE = re.compile(_KINDS + r"(?:(?:,\s*(?:or\s+)?|\s+or\s+)" + _KINDS + r"){4,}")
_ORDER = ["touch", "close", "medium", "far", "unlimited"]
# How much of the strongest weight an essence needs to be drawn (authored.DEFAULTS' ratio).
DRAWN = authored.DEFAULTS["essence_top_ratio"]


def _drawn(weights: dict, most: int) -> list[str]:
    top = max(weights.values(), default=0)
    ranked = sorted(weights, key=lambda name: -weights[name])
    return [name for name in ranked if weights[name] >= DRAWN * top][:most]


def kind(doubt: str) -> str:
    """The kind of a doubt: what its sentence starts with (essence, reach, flow)."""
    return doubt.split(":", 1)[0]


def open_doubts(spell: dict, entry: dict) -> list[str]:
    """The doubts about an entry that no author has kept it through."""
    kept = set(entry.get("kept") or [])
    return [doubt for doubt in doubts(spell, entry) if kind(doubt) not in kept]


def keep(vectors: dict, spells: list[dict]) -> int:
    """Mark every open doubt as looked at: each entry lists the kinds it was kept through. Returns how many
    entries were marked; the caller saves the store."""
    marked = 0
    for spell in spells:
        entry = vectors.get(str(spell["id"]))
        asked = {kind(doubt) for doubt in open_doubts(spell, entry)} if entry else set()
        if asked:
            entry["kept"] = sorted(set(entry.get("kept") or []) | asked)
            marked += 1
    return marked


def doubts(spell: dict, entry: dict) -> list[str]:
    """What to ask about a spell's entry, as short sentences; none when the checks have nothing to ask."""
    found = []
    text = authored.plain(spell.get("description")).lower()
    name = str(spell.get("name") or "").lower()
    spread = str(spell.get("range") or "").lower()
    drawn = _drawn(entry["essence"], authored.DEFAULTS["essence_top_max"])

    kinds = sorted(set(_DAMAGE.findall(text)))
    if len(kinds) == 1 and DAMAGE[kinds[0]] not in drawn:
        found.append(f"essence: its only damage is {kinds[0]}, and {DAMAGE[kinds[0]]} isn't drawn ({', '.join(drawn)})")
    if _CHOICE.search(text) and drawn != ["Magic"]:
        found.append(f"essence: it offers five kinds of damage or more to choose from, and isn't Magic alone ({', '.join(drawn)})")
    first = drawn[0] if drawn else ""
    if first in NAMED and not re.search(NAMED[first], f"{name} {text}"):
        found.append(f"essence: {first} comes first, and the text names nothing of it")

    read = learned.reach_of(spell)
    if read != entry["reach"] and "touch" not in spread:
        gap = abs(_ORDER.index(read) - _ORDER.index(entry["reach"]))
        # A neighbouring class is the author's judgement of the text; further apart is worth a look. A spell that
        # carries the caster or their senses away is read by where it gets to (PROMPT.md).
        carried = re.search(r"teleport|transport|plane|scry|sense|message|sending|contact", text)
        if gap >= 2 and not ("self" in spread and carried):
            found.append(f"reach: the range ({spell.get('range')}) reads {read}, the entry says {entry['reach']}")

    shape = None
    if re.search(r"\bcone\b", spread):
        shape = "cone"
    elif re.search(r"\bline\b", spread):
        shape = "line"
    elif name.startswith("wall of") or name.endswith(" wall"):
        shape = "wall"
    if shape and entry["flow"] != shape:
        found.append(f"flow: the {'name' if shape == 'wall' else 'range'} says a {shape}, the entry says {entry['flow']}")
    return found
