"""Build the D&D Basic template (rulesets/dnd_basic.json).

D&D Basic is the light D&D chassis (abilities, saves, skills, Hit Points, building a character step by step) with
what a table adds to it as **modules** the Saga's admin turns on or off (domain/modules.py):

- `dnd_classes`: the twelve classes as resource trackers (Hit Point Dice, spell slots, rage, ki...), written here;
- the spell books of the `dnd_spells` pack (build_spell_pack.py): one module per book, each with its declaration;
- `twilight`: everything of DnD Twinterview Lite (its classes, lineages, powers, actions, conditions, guidance).

It starts from the generated DnD Twinterview Lite file, so build that one first when the book changed. "Basic": it
builds a character and tracks its resources. It doesn't run the game.

    python backend/scripts/build_dnd_basic_template.py

Change the template here, never in the JSON.
"""
from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "sagacraft"
sys.path.insert(0, str(BACKEND))

from domain import modules, packs  # noqa: E402
from domain import saga_template as tpl  # noqa: E402
from domain import template_parts as parts  # noqa: E402

SOURCE = BACKEND / "rulesets" / "archive" / "dnd_twinterview_lite.json"
CASTERS = Path(__file__).resolve().parent.parent / "sagacraft" / "spellbook" / "database" / "classes"
OUT = BACKEND / "rulesets" / "dnd_basic.json"
DATA = Path(__file__).resolve().parent / "dnd_basic_data"
# The action effects the template comes with (files exported from EFX → Action effects), and the actions each plays for
EFFECTS = {"rest.action-effect.json": ("short_rest", "long_rest")}
VERSION = "0.1.0"
PACK = "dnd_spells"

EVERYONE = {"view": ["admins", "players", "viewers"], "edit": ["admins", "players"]}
PB = "(2 + floor((max(level, 1) - 1) / 4))"
CORE_CATEGORIES = ("class", "skill", "increase")  # the chassis: every other category of the source is Twilight's
CORE_ACTIONS = ("short_rest", "long_rest", "party_long_rest", "party_short_rest", "roll_initiative", "roll_initiative_2")
TWILIGHT_CONDITIONS = ("frenzy", "beast_form", "starving", "on_watch")
ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"]


def mod(ability: str) -> str:
    return f"floor(({ability} - 10) / 2)"


def formula(text: str) -> dict:
    return {"formula": text}


def steps(variable: str, values: list[int]) -> list[dict]:
    """A column of a class table as bonuses: what it adds at each level where it grows."""
    out, before = [], 0
    for level, value in enumerate(values, start=1):
        if value > before:
            out.append({"variable": variable, "amount": value - before, "from_level": level})
            before = value
    return out


def spread(pairs: dict[int, int], top: int = 20) -> list[int]:
    """{level: value from that level on} as a value for each level."""
    out, value = [], 0
    for level in range(1, top + 1):
        value = pairs.get(level, value)
        out.append(value)
    return out


def counter(key: str, name: str, level: int = 1) -> dict:
    return {"key": key, "name": name, "type": "counter", "default": {"current": 0, "max": 0}, "level": level, **EVERYONE}


def text_by_level(key: str, name: str, values: dict[int, str]) -> dict:
    first = min(values)
    return {"key": key, "name": name, "type": "text", "default": values[first], "level": first,
            "by_level": [{"level": level, "value": value} for level, value in sorted(values.items()) if level != first], **EVERYONE}


# A class resource: (key, name, the class level it comes at, its maximum: a column {level: value} or a formula reading
# `level` (the class's) and the character's numbers, when it comes back, what its button says; a button's name None: no button)
RAGES = {1: 2, 3: 3, 6: 4, 12: 5, 17: 6}
CLASSES = [
    {"key": "barbarian", "name": "Barbarian", "die": 12, "primary": "Strength", "saves": ("strength", "constitution"),
     "about": "A warrior of fury: rages a few times a day and shrugs off blows.",
     "resources": [("rage", "Rages", 1, RAGES, "long", "Rage", "Spend one rage.")],
     "values": [text_by_level("rage_damage", "Rage damage", {1: "+2", 9: "+3", 16: "+4"})]},
    {"key": "bard", "name": "Bard", "die": 8, "primary": "Charisma", "saves": ("dexterity", "charisma"),
     "about": "A performer whose words carry magic and lift allies.",
     "resources": [("bardic_inspiration", "Bardic Inspiration", 1, f"max(1, {mod('charisma')})", "long", "Bardic Inspiration",
                    "Give one inspiration die.")],
     "values": [text_by_level("inspiration_die", "Inspiration die", {1: "d6", 5: "d8", 10: "d10", 15: "d12"})]},
    {"key": "cleric", "name": "Cleric", "die": 8, "primary": "Wisdom", "saves": ("wisdom", "charisma"),
     "about": "A priest who channels a god's power.",
     "resources": [("channel_divinity", "Channel Divinity", 2, {2: 1, 6: 2, 18: 3}, "short", "Channel Divinity", "Spend one use.")]},
    {"key": "druid", "name": "Druid", "die": 8, "primary": "Wisdom", "saves": ("intelligence", "wisdom"),
     "about": "A keeper of the old faith who takes the shapes of beasts.",
     "resources": [("wild_shape", "Wild Shape", 2, {2: 2}, "short", "Wild Shape", "Spend one use.")]},
    {"key": "fighter", "name": "Fighter", "die": 10, "primary": "Strength or Dexterity", "saves": ("strength", "constitution"),
     "about": "A master of arms who pushes past the limits of the body.",
     "resources": [("second_wind", "Second Wind", 1, {1: 1}, "short", None, ""),
                   ("action_surge", "Action Surge", 2, {2: 1, 17: 2}, "short", "Action Surge", "Spend one use: one more action this turn."),
                   ("indomitable", "Indomitable", 9, {9: 1, 13: 2, 17: 3}, "long", "Indomitable", "Spend one use: roll a failed save again.")]},
    {"key": "monk", "name": "Monk", "die": 8, "primary": "Dexterity and Wisdom", "saves": ("strength", "dexterity"),
     "about": "A martial artist who spends ki on feats of speed and focus.",
     "resources": [("ki", "Ki", 2, "level", "short", "Spend ki", "Spend 1 ki point.")],
     "values": [text_by_level("martial_arts_die", "Martial Arts die", {1: "d4", 5: "d6", 11: "d8", 17: "d10"})]},
    {"key": "paladin", "name": "Paladin", "die": 10, "primary": "Strength and Charisma", "saves": ("wisdom", "charisma"),
     "about": "A sworn knight who heals with a touch and smites with spell slots.",
     "resources": [("lay_on_hands", "Lay on Hands", 1, "5 * level", "long", "Lay on Hands", "Spend 1 point of the pool."),
                   ("divine_sense", "Divine Sense", 1, f"max(1, 1 + {mod('charisma')})", "long", "Divine Sense", "Spend one use."),
                   ("sacred_oath", "Channel Divinity (oath)", 3, {3: 1}, "short", "Channel Divinity", "Spend one use.")]},
    {"key": "ranger", "name": "Ranger", "die": 10, "primary": "Dexterity and Wisdom", "saves": ("strength", "dexterity"),
     "about": "A hunter of the wilds with a little nature magic.", "resources": []},
    {"key": "rogue", "name": "Rogue", "die": 8, "primary": "Dexterity", "saves": ("dexterity", "intelligence"),
     "about": "A scoundrel who strikes where it hurts.", "resources": [],
     "values": [text_by_level("sneak_attack", "Sneak Attack", {level: f"{(level + 1) // 2}d6" for level in range(1, 20, 2)})]},
    {"key": "sorcerer", "name": "Sorcerer", "die": 6, "primary": "Charisma", "saves": ("constitution", "charisma"),
     "about": "A caster born with magic, bent with sorcery points.",
     "resources": [("sorcery_points", "Sorcery Points", 2, "level", "long", "Spend a sorcery point", "Spend 1 sorcery point.")]},
    {"key": "warlock", "name": "Warlock", "die": 8, "primary": "Charisma", "saves": ("wisdom", "charisma"),
     "about": "A caster bound to a patron: few slots, back on every Short Rest.", "resources": []},
    {"key": "wizard", "name": "Wizard", "die": 6, "primary": "Intelligence", "saves": ("intelligence", "wisdom"),
     "about": "A scholar of magic with a spellbook.",
     "resources": [("arcane_recovery", "Arcane Recovery", 1, {1: 1}, "long", "Arcane Recovery",
                    "Once a day on a Short Rest: recover spell slots (set them on the sheet).")]},
]
IMPROVEMENTS = {"fighter": (4, 6, 8, 12, 14, 16, 19), "rogue": (4, 8, 10, 12, 16, 19)}


class Builder:
    def __init__(self) -> None:
        self.archetypes: list[dict] = []
        self.actions: list[dict] = []

    def action(self, key: str, name: str, **more) -> None:
        self.actions.append({"key": key, "name": name, "description": "", "on": "character", "types": [], "who": "owner", "notify": "user",
                             "costs": [], "changes": [], "triggers": [], "conditions": [], "module": "dnd_classes", **more})

    def restore(self, variable: str, name: str, archetype: str, level: int, rest: str) -> None:
        """A hidden action that fills a counter: it runs after the rests that bring it back."""
        self.action(f"restore_{variable}", f"{name}: back to full", archetypes=[archetype], min_level=level, listed=False,
                    after=["short_rest", "long_rest"] if rest == "short" else ["long_rest"],
                    changes=[{"target": "self", "variable": variable, "op": "add", "amount": "max"}])


def spellcasting(b: Builder) -> None:
    """What every caster counts: kept in two hidden archetypes the classes give, so one set of buttons and one place on
    the sheet serve them all."""
    number = lambda key, name: {"key": key, "name": name, "type": "number", "default": 0, "level": 1, **EVERYONE}  # noqa: E731
    b.archetypes.append({
        "key": "dnd_spellcasting", "name": "Spellcasting", "category": "dnd_feature", "module": "dnd_classes", "max_level": 1,
        "description": "A caster's numbers",
        "text": "Your spell save DC, your spell attack bonus, and how many cantrips and spells your class gives you.",
        "variables": [number("spell_dc", "Spell save DC"), number("spell_attack", "Spell attack"),
                      number("cantrips_known", "Cantrips"), number("spells_prepared", "Spells known or prepared")]})
    b.archetypes.append({
        "key": "dnd_spell_slots", "name": "Spell slots", "category": "dnd_feature", "module": "dnd_classes", "max_level": 9,
        "description": "Spell slots by level", "text": "Your spell slots. Casting a spell spends one of its level or higher; a Long Rest brings them back.",
        "variables": [counter(f"spell_slots_{n}", f"{ORDINALS[n - 1]}-level slots", n) for n in range(1, 10)]})
    for n in range(1, 10):
        b.action(f"cast_slot_{n}", f"Cast with a {ORDINALS[n - 1]}-level slot", archetypes=["dnd_spell_slots"], min_level=n, activation="Spell",
                 uses={"category": "dnd_spell", "level": n},
                 costs=[{"source": "self", "variable": f"spell_slots_{n}", "amount": 1}],
                 description=f"Spend one {ORDINALS[n - 1]}-level spell slot.")
        b.restore(f"spell_slots_{n}", f"{ORDINALS[n - 1]}-level slots", "dnd_spell_slots", n, "long")


def caster(b: Builder, key: str) -> tuple[list[dict], list[dict], list[dict], list[dict], str]:
    """A class's spellcasting from its table: (variables, bonuses, grants, slots, a line of text)."""
    file = CASTERS / f"{key}.json"
    if not file.exists():
        return [], [], [], [], ""
    data = json.loads(file.read_text(encoding="utf-8"))
    rows = [data["progression"][str(level)] for level in range(1, 21)]
    stat = data["casting_stat"]
    first = next(n for n, row in enumerate(rows, start=1) if row.get("pact_slots") or any(row.get("spell_slots") or []))
    grants = [{"level": first, "key": "dnd_spellcasting", "at": 1}]
    bonuses = [{"variable": "spell_dc", "amount": formula(f"8 + {PB} + {mod(stat)}"), "from_level": first},
               {"variable": "spell_attack", "amount": formula(f"{PB} + {mod(stat)}"), "from_level": first},
               *steps("cantrips_known", [row["cantrips"] or 0 for row in rows])]
    if data.get("prepared_caster"):
        share = "floor(level / 2)" if data["spellcasting"] == "half" else "level"
        bonuses.append({"variable": "spells_prepared", "amount": formula(f"max(1, {mod(stat)} + {share})"), "from_level": first})
        how = f"You prepare spells from your class's list each day: your {stat.title()} modifier + {'half your' if 'floor' in share else 'your'} level."
    else:
        bonuses += steps("spells_prepared", [row["spells_known"] or 0 for row in rows])
        how = "You know a set number of spells, shown on the sheet."
    variables: list[dict] = []
    if data["spellcasting"] == "pact":
        variables = [counter("pact_slots", "Pact slots"),
                     {"key": "pact_slot_level", "name": "Pact slot level", "type": "number", "default": 0, "level": 1, **EVERYONE}]
        bonuses += [*steps("pact_slots", [row["pact_slots"] for row in rows]), *steps("pact_slot_level", [row["pact_slot_level"] for row in rows])]
        b.action("cast_pact_slot", "Cast with a pact slot", archetypes=[key], activation="Spell",
                 uses={"category": "dnd_spell", "level": {"variable": "pact_slot_level"}},
                 costs=[{"source": "self", "variable": "pact_slots", "amount": 1}], description="Spend one pact slot.")
        b.restore("pact_slots", "Pact slots", key, 1, "short")
        how += " Your pact slots are all of one level and come back on a Short Rest."
    else:
        for n in range(1, 10):
            column = [row["spell_slots"][n - 1] for row in rows]
            if any(column):
                grants.append({"level": next(i for i, v in enumerate(column, start=1) if v), "key": "dnd_spell_slots", "at": n})
                bonuses += steps(f"spell_slots_{n}", column)
    slots = [{"key": "spells", "name": "Spells", "level": first, "amount": 60, "max_each": 1, "optional": True,
              "text": "The spells your character knows, prepares or keeps in its spellbook. The sheet says how many the rules give you; "
                      "the list shows the spell books turned on for this Saga.",
              "from": {"categories": ["dnd_spell"], "tags": [key]}}]
    return variables, bonuses, grants, slots, f"**Spellcasting:** {stat.title()} is your spellcasting ability. {how}"


def classes(b: Builder) -> None:
    con = mod("constitution")
    for item in CLASSES:
        key, die = item["key"], item["die"]
        variables, bonuses, grants, slots, magic = caster(b, key)
        variables = [*(item.get("values") or []), *variables]
        lines = [f"**Hit Point Die:** d{die} per level.", f"**Primary ability:** {item['primary']}.",
                 f"**Saving throws:** {' and '.join(s.title() for s in item['saves'])}."]
        for variable, name, level, most, rest, button, says in item["resources"]:
            variables.append(counter(variable, name, level))
            if isinstance(most, dict):
                bonuses += steps(variable, spread(most))
            else:
                bonuses.append({"variable": variable, "amount": formula(most), "from_level": level})
            b.restore(variable, name, key, level, rest)
            if button:
                b.action(f"use_{variable}", button, archetypes=[key], min_level=level, description=says,
                         costs=[{"source": "self", "variable": variable, "amount": 1}])
            lines.append(f"**{name}:** from level {level}, back on a {'Short or Long' if rest == 'short' else 'Long'} Rest.")
        if key == "fighter":
            b.action("use_second_wind", "Second Wind", archetypes=[key], activation="Bonus Action",
                     costs=[{"source": "self", "variable": "second_wind", "amount": 1}],
                     changes=[{"target": "self", "variable": "hp", "op": "add", "amount": formula("1d10 + level")}],
                     description="Regain 1d10 + your level Hit Points.")
        if magic:
            lines.append(magic)
        b.action(f"spend_hit_die_{key}", "Spend a Hit Point Die", archetypes=[key],
                 costs=[{"source": "self", "variable": "hit_dice", "amount": 1}],
                 changes=[{"target": "self", "variable": "hp", "op": "add", "amount": formula(f"max(1, 1d{die} + {con})")}],
                 description=f"On a Short Rest: 1d{die} + your Constitution modifier Hit Points.")
        levels = IMPROVEMENTS.get(key, (4, 8, 12, 16, 19))
        slots.append({"key": "improvements", "name": "Ability Score Improvements", "mode": "points", "level": levels[0], "amount": 2,
                      "by_level": [{"level": level, "value": 2 * n} for n, level in enumerate(levels[1:], start=2)],
                      "text": "Two points each time: one score by 2, or two scores by 1. No score above 20.",
                      "from": {"categories": ["increase"]}, "stack": True})
        b.archetypes.append({
            "key": key, "name": item["name"], "category": "class", "module": "dnd_classes", "description": item["primary"], "max_level": 20,
            "tags": ["dnd"], "text": f"*{item['about']}*\n\n" + "\n\n".join(lines), "variables": variables,
            "bonuses": [{"variable": "level", "amount": formula("level")}, {"variable": "hit_dice", "amount": formula("level")},
                        {"variable": "hp", "amount": formula(f"{die} + {con} + (level - 1) * ({die // 2 + 1} + {con})")},
                        *[{"variable": f"save.{s}", "amount": 1} for s in item["saves"]], *bonuses],
            "grants": grants, "slots": slots})


def rests(actions: list[dict]) -> None:
    """The rests say what they do themselves; what each class counts comes back by its own action, after them."""
    by_key = {a["key"]: a for a in actions}
    by_key["short_rest"]["description"] = "What comes back on a Short Rest comes back. Spend Hit Point Dice with their own button."
    by_key["long_rest"]["description"] = ("Hit Points and Hit Point Dice back to full, one level of Exhaustion off, and what your class "
                                          "counts (spell slots, uses) back.")


def show_actions(stages: list[dict]) -> None:
    """Every starting Stage shows what is done on it: an EFX - Actions Set over its other Sets, a rest's effect (and
    every other common action's) playing on the character."""
    from set_types.ability_efx import kind_defaults

    kinds = {kind: kind_defaults(kind) for kind in ("spell", "ability", "common", "system")}
    kinds["common"] = {**kinds["common"], "mode": "caster", "style": "simple"}
    for stage in stages:
        if any(s["type"] == "ability_efx" for s in stage["sets"]):
            continue
        stage["sets"].append({
            "type": "ability_efx", "name": "EFX - Actions", "x": 0, "y": 0, "width": 1600, "height": 900,
            "layer": max((s["layer"] for s in stage["sets"]), default=0) + 1, "transparent": True, "off": False,
            "screen": {"anchor": "center", "width": 100.0, "height": 100.0, "x": 0.0, "y": 0.0}, "toolbars": None,
            "visibility": {"groups": ["players"]}, "config": {"kinds": kinds}})


def effects() -> list[dict]:
    """The template's action effects, each playing for its actions."""
    out = []
    for name, plays in EFFECTS.items():
        file = json.loads((DATA / name).read_text(encoding="utf-8"))
        out.append({"name": file["name"], **file["data"], "plays": [{"type": "action", "key": key} for key in plays]})
    return out


def sheet(doc: dict, b: Builder) -> None:
    """The sheet's class page also shows a caster's numbers and slots and the classes' resources; a page lists the spells."""
    magic = ["spell_dc", "spell_attack", "cantrips_known", "spells_prepared", "pact_slot_level"]
    slots = [*(f"spell_slots_{n}" for n in range(1, 10)), "pact_slots"]
    counted = [v["key"] for a in b.archetypes if a["category"] == "class" for v in a["variables"]
               if v["type"] == "counter" and v["key"] != "pact_slots"]
    read = [v["key"] for a in b.archetypes if a["category"] == "class" for v in a["variables"] if v["type"] == "text"]
    for template in (t for t in doc["display_templates"] if t["kind"] == "character"):
        for view in template["config"]["modes"]["informative"].values():
            body = view.get("body") or []
            at = next((n for n, e in enumerate(body) if e["key"] == "@archetypes:class#2"), None)
            if at is None:
                continue
            sample = next(e for e in body if not e["key"].startswith("@"))
            listing = body[at]
            count = iter(range(500, 600))
            value = lambda key, style: {**sample, "key": key, "style": style, "show_label": True}  # noqa: E731
            block = lambda text, inside: [{"key": f"@block:{next(count)}", "style": "block", "text": text, "block": "table"}, *inside,  # noqa: E731
                                          {"key": f"@end:{next(count)}", "style": "end"}]
            extra = [*block("", [value(k, "text") for k in read]), *block("Class resources", [value(k, "bar") for k in counted]),
                     *block("Spellcasting", [value(k, "number") for k in magic]), *block("Spell slots", [value(k, "bar") for k in slots])]
            spells = [{"key": f"@break:{next(count)}", "style": "break"}, {"key": f"@title:{next(count)}", "style": "title", "text": "Spells (D&D)"},
                      {**listing, "key": "@archetypes:dnd_spell"}]
            last = max(n for n, e in enumerate(body) if e["style"] == "break")  # the last page: inventory and notes
            view["body"] = [*body[:at], *extra, *body[at:last], *spells, *body[last:]]


# Plan 149: icons. Off the sheet a value shows its icon in place of its name (a name takes a card's room); the sheet
# keeps the names. (shape, colour) by variable key, then by action key: the first pattern that fits.
VALUE_ICONS = {
    "hp": ("heart", "#d9534f"), "stamina": ("bolt", "#e0b13c"), "blood": ("drop", "#b3262f"), "supplies": ("bag", "#b98a4e"),
    "analysis": ("idea", "#6fb6e6"), "initiative_rolled": ("d20", "#d9a441"), "shifts": ("paw", "#c98a3b"),
    "stamina_recovery": ("recover", "#e0b13c"), "calm_dc": ("moon", "#9fb4d9"), "spell_cost": ("wand", "#9b7be0"),
    "vigilance": ("eye", "#7fc7a4"), "forethought": ("hourglass", "#c9b37a"),
    "weight": ("down", "#a89f94"), "armor_class": ("armor", "#8fa3b8"), "uses": ("potion", "#6cc3a0"),
}
ACTION_ICONS = [
    ("cast_", "wand", "#9b7be0"), ("restore_", "recover", "#7fc7a4"), ("spend_hit_die", "hit_die", "#d9534f"),
    ("short_rest", "campfire", "#e08a3c"), ("long_rest", "bed", "#8fa3d9"), ("bloodbound_rest", "bed", "#b3262f"),
    ("roll_initiative", "d20", "#d9a441"), ("stamina_recovery", "recover", "#e0b13c"), ("nights_toll", "moon", "#9fb4d9"),
    ("forethought", "hourglass", "#c9b37a"), ("analysis_fades", "idea", "#6fb6e6"),
    ("use_rage", "axe", "#d9534f"), ("use_bardic_inspiration", "music", "#d98ac2"), ("use_channel_divinity", "holy", "#e6cf7a"),
    ("use_sacred_oath", "holy", "#e6cf7a"), ("use_divine_sense", "eye", "#e6cf7a"), ("use_wild_shape", "paw", "#7fb45a"),
    ("use_action_surge", "swords", "#d9a441"), ("use_indomitable", "armor", "#8fa3b8"), ("use_second_wind", "heart", "#d9534f"),
    ("use_ki", "spiral", "#6fb6e6"), ("use_lay_on_hands", "hand", "#e6cf7a"), ("use_sorcery_points", "flame", "#e0683c"),
    ("use_arcane_recovery", "book", "#9b7be0"), ("use_gene_", "claws", "#c98a3b"), ("use_gift_", "fang", "#b3262f"),
    ("use_secret_", "scroll", "#c9b37a"), ("shapeshift", "paw", "#c98a3b"), ("enter_frenzy", "claws", "#d9534f"),
    ("feral_mend", "heart", "#c98a3b"), ("retaliate", "sword", "#d9534f"), ("feed", "fang", "#b3262f"),
    ("blood_mending", "drop", "#b3262f"), ("unnatural_reflexes", "feather", "#9fb4d9"), ("use_an_art", "gem", "#9b7be0"),
    ("subvert", "key", "#c9b37a"),
]


def icons(doc: dict) -> None:
    for action in doc["actions"]:
        found = next((rule for rule in ACTION_ICONS if rule[0] in action["key"]), None)
        if found:
            action["icon"], action["icon_color"] = found[1], found[2]
        elif action.get("kind") == "ability":
            action["icon"], action["icon_color"] = "star", "#d9a441"
    for template in doc["display_templates"]:
        for mode, views in template["config"]["modes"].items():
            if mode == "informative":  # the sheet: names stay
                continue
            for view in views.values():
                lists = [v for v in view.values() if isinstance(v, list)] if isinstance(view, dict) else []
                # A character's only resource in a view (what players see of an NPC: its hit points) needs no icon
                # to tell it apart
                resources = [e for elements in lists for e in elements
                             if template["kind"] == "character" and e["key"] in VALUE_ICONS and e["style"] in ("bar", "discrete")]
                for elements in lists:
                    for element in elements:
                        pick = VALUE_ICONS.get(element["key"])
                        if pick and element["style"] in ("bar", "number", "discrete"):
                            element["show_label"] = False
                            if len(resources) == 1 and element is resources[0]:
                                continue
                            element.update({"mark": pick[0], "mark_color": pick[1], "mark_style": "gradient", "mark_side": "left"})


def build() -> dict:
    doc = parts.flat(json.loads(SOURCE.read_text(encoding="utf-8")))
    pack = packs.get(PACK)
    b = Builder()
    spellcasting(b)
    classes(b)
    for category in doc["archetype_categories"]:
        if category["key"] not in CORE_CATEGORIES:
            category["module"] = "twilight"
    for archetype in doc["archetypes"]:
        if archetype["category"] not in ("skill", "increase"):
            archetype["module"] = "twilight"
    for action in doc["actions"]:
        if action["key"] not in CORE_ACTIONS:
            action["module"] = "twilight"
    for condition in doc["conditions"]:
        if condition["key"] in TWILIGHT_CONDITIONS:
            condition["module"] = "twilight"
    for slot in doc["creation"]["slots"]:
        if slot["key"] == "background":
            slot["module"] = "twilight"
    for theme in doc["guidance"]["themes"]:
        theme["module"] = "twilight"
    rests(doc["actions"])
    doc["action_effects"] = effects()
    show_actions(doc["stages"])
    doc["archetype_categories"].append({"key": "dnd_feature", "name": "Class feature", "hidden": True, "module": "dnd_classes"})
    doc["archetypes"] = [*b.archetypes, *doc["archetypes"]]
    doc["actions"] = [*doc["actions"], *b.actions]
    import action_kinds

    action_kinds.mark(doc["actions"])  # plan 139: what each action is like
    sheet(doc, b)
    icons(doc)
    books = [{"key": m["key"], "name": m["name"], "group": m.get("group") or "Spell books", "description": m.get("description") or "",
              "declaration": m.get("declaration"), "on": False, "requires": ["dnd_classes"]} for m in pack["modules"]]
    doc.update({
        "format": tpl.FORMAT, "format_version": tpl.FORMAT_VERSION, "key": "dnd_basic", "name": "DnD Basic", "version": VERSION,
        "description": "Light D&D with modules: the classes and their resources (spell slots, rages, ki...), spell books you own, and "
                       "Twilight Interview. It builds characters and tracks what they spend; it doesn't run the game.",
        "packs": [PACK],
        "modules": modules.clean([
            {"key": "dnd_classes", "name": "D&D classes", "group": "Rules", "on": True,
             "description": "The twelve classes: Hit Points, saving throws, spell slots and each class's resources, with their rests."},
            {"key": "twilight", "name": "Twilight Interview", "group": "Rules", "on": False,
             "description": "Werewolves, vampires, hunters and occultists: their classes, lineages, backgrounds, powers and guidance."},
            *books]),
    })
    return doc


def main() -> None:
    doc = build()
    ruleset = tpl.check(doc)  # the same check a Saga's template passes
    everything = copy.deepcopy(doc)  # and with every module on: nothing of one module may break another
    for module in everything["modules"]:
        module["on"], module["declared"] = True, bool(module.get("declaration"))
    full = tpl.check(everything)
    file = parts.split(doc)
    OUT.write_text(json.dumps(file, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {len(ruleset.archetypes)} archetypes and {len(ruleset.actions)} actions as shipped, "
          f"{len(full.archetypes)} archetypes with every module on")


if __name__ == "__main__":
    main()
