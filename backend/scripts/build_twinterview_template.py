"""Build the DnD Twinterview Lite template (rulesets/dnd_twinterview_lite.json) from the Twilight Interview book.

The book's data (classes, lineages, backgrounds, the character rules) is read from its `data/*.yaml` and its class
features' text from `output/players.md`; what SagaCraft adds (variables, actions, the choices of creation) is here.
Everything else (item kinds, conditions, movement, starting content, display templates' looks) comes from DnD Lite.

"Lite": the template builds a legal character and tracks its resources (stamina, blood, supplies, analysis, shifts,
Hit Points and dice). It doesn't run the game: actions are buttons for what costs or gives a resource.

    python backend/scripts/build_twinterview_template.py [--book <the book's folder>]
    python backend/scripts/build_twinterview_template.py --sigils                    the spells with no sigil yet, as a work file
    python backend/scripts/build_twinterview_template.py --apply-sigils <answers> <model>   keep an AI's answers

The spells' sigils (plan 137) are authored, not generated: twinterview_sigils.py.

Change the template here, never in the JSON.
"""
from __future__ import annotations

import copy
import json
import re
import sys
from argparse import ArgumentParser
from pathlib import Path

import yaml

BACKEND = Path(__file__).resolve().parent.parent / "sagacraft"
sys.path.insert(0, str(BACKEND))

from domain import saga_template as tpl  # noqa: E402
from domain import template_parts as parts  # noqa: E402

DEFAULT_BOOK = BACKEND.parents[2] / "HomeBrewery" / "books" / "twilight-interview"
OUT = BACKEND / "rulesets" / "archive" / "dnd_twinterview_lite.json"
VERSION = "0.3.0"

ABILITIES = {"STR": "strength", "DEX": "dexterity", "CON": "constitution", "INT": "intelligence", "WIS": "wisdom",
             "CHA": "charisma"}
ACTIVATION = {"passive": "", "action": "Action", "bonus": "Bonus Action", "reaction": "Reaction", "exploit": "Exploit"}
ROMAN = ["I", "II", "III", "IV", "V"]
EVERYONE = {"view": ["admins", "players", "viewers"], "edit": ["admins", "players"]}
PB = "(2 + floor((max(level, 1) - 1) / 4))"


def mod(ability: str) -> str:
    return f"floor(({ability} - 10) / 2)"


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower().replace("'", "").replace("’", "")).strip("_")


def words(text: str | None) -> str:
    """The book's markup (Typst: *bold*, _italic_) as Markdown."""
    text = str(text or "").strip()
    text = re.sub(r"(?<![\w*])\*([^*\n]+)\*(?![\w*])", r"**\1**", text)
    return re.sub(r"(?<![\w_])_([^_\n]+)_(?![\w_])", r"*\1*", text)


def by_level(values: list) -> tuple:
    """A column of a class table as a variable's first value and the levels where it changes."""
    changes = [{"level": i + 1, "value": v} for i, v in enumerate(values) if i and v != values[i - 1]]
    return values[0], changes


def features_of(markdown: str, class_name: str) -> list[dict]:
    """A class's features from the player's book: "### Level N: Name" under "## <Class> Features"."""
    start = markdown.index(f"\n## {class_name} Features\n")
    end = re.search(r"\n## ", markdown[start + 5:])
    section = markdown[start:start + 5 + end.start()] if end else markdown[start:]
    out = []
    for match in re.finditer(r"\n### Level (\d+): ([^\n]+)\n(.*?)(?=\n### |\Z)", section, re.S):
        level, name, text = int(match.group(1)), match.group(2).strip(), match.group(3).strip()
        out.append({"level": level, "name": name.replace("’", "'"), "text": text[:7900], "activation": activation_of(text)})
    return out


def activation_of(text: str) -> str:
    """How a feature is used, when it opens by saying so ("As a Bonus Action, ..."): else nothing."""
    said = {found.group(1).title() for found in re.finditer(r"\bas an? (bonus action|reaction|action)\b", text[:160], re.I)}
    return said.pop() if len(said) == 1 else ""


class Book:
    def __init__(self, folder: Path):
        load = lambda name: yaml.safe_load((folder / "data" / f"{name}.yaml").read_text(encoding="utf-8"))  # noqa: E731
        self.character, self.backgrounds, self.lineages = load("character"), load("backgrounds"), load("lineages")
        self.classes = {name: load(name) for name in ("werewolf", "vampire", "hunter", "occultist")}
        self.players = (folder / "output" / "players.md").read_text(encoding="utf-8")


class Template:
    """The archetypes, categories and actions as they're gathered."""

    def __init__(self) -> None:
        self.categories: list[dict] = []
        self.archetypes: list[dict] = []
        self.actions: list[dict] = []
        self.ids: dict[tuple[str, str], str] = {}  # (class, the book's id) -> archetype key

    def category(self, key: str, name: str, hidden: bool = False) -> None:
        self.categories.append({"key": key, "name": name, **({"hidden": True} if hidden else {})})

    def add(self, key: str, name: str, category: str, **more) -> dict:
        assert not any(a["key"] == key for a in self.archetypes), key
        archetype = {"key": key, "name": name, "category": category, "description": "", "max_level": 1, "variables": [], **more}
        self.archetypes.append(archetype)
        return archetype

    def action(self, key: str, name: str, **more) -> dict:
        assert not any(a["key"] == key for a in self.actions), key
        action = {"key": key, "name": name[:60], "description": "", "on": "character", "types": [], "who": "owner",
                  "notify": "user", "costs": [], "changes": [], "triggers": [], "conditions": [], **more}
        self.actions.append(action)
        return action


def cost(variable: str, amount=1) -> dict:
    return {"source": "self", "variable": variable, "amount": amount}


def change(variable: str, op: str, amount) -> dict:
    return {"target": "self", "variable": variable, "op": op, "amount": amount}


def formula(text: str) -> dict:
    return {"formula": text}


def trigger(action: str) -> dict:
    return {"target": "self", "action": action, "skip_costs": False, "skip_changes": False, "skip_triggers": False}


# -- picks: genes, gifts, talents, secrets, spells, arts -----------------------------------------------------------------


def requirements(t: Template, class_key: str, pick: dict) -> list[dict]:
    """A pick's requirements: a level of its class, other picks, a Discipline's rank; its ranks' levels."""
    raw = pick.get("requires") or {}
    out = []
    if raw.get("level"):
        out.append({"kind": "has", "key": class_key, "level": raw["level"]})
    for field in ("genes", "talents", "secrets"):
        out += [{"kind": "has", "key": t.ids[(class_key, other)]} for other in raw.get(field) or []]
    for field in ("any_genes", "nodes"):
        if raw.get(field):
            out.append({"kind": "any", "keys": [t.ids[(class_key, other)] for other in raw[field]]})
    if raw.get("discipline"):
        out.append({"kind": "has", "key": t.ids[(class_key, raw["discipline"]["id"])], "level": raw["discipline"]["rank"]})
    for rank, entry in enumerate(pick.get("ranks") or [], start=1):
        if rank > 1 and entry.get("level"):
            out.append({"kind": "has", "key": class_key, "level": entry["level"], "from_level": rank})
    return out


def pick_text(pick: dict) -> tuple[str, list[dict], int]:
    """A pick's text, its ranks as features (when it has several) and how many ranks it has. Gifts keep their first
    rank in `text` and the others in `ranks`; genes and talents keep them all in `ranks`."""
    ranks = [words(r.get("text")) for r in pick.get("ranks") or []]
    if pick.get("text"):
        ranks = [words(pick["text"]), *ranks]
    if len(ranks) <= 1:
        return (ranks[0] if ranks else ""), [], 1
    return ranks[0], [{"level": i, "name": f"Rank {ROMAN[i - 1]}", "text": text} for i, text in enumerate(ranks[1:], start=2)], len(ranks)


def scaled(entry: dict, what: str) -> str:
    """A spell's or an Art's text: its range, its words, and what grows with its Dominion's or Discipline's rank."""
    lines = []
    if entry.get("range"):
        lines.append(f"**Range.** {entry['range']}.")
    if entry.get("cantrip"):
        lines.append("**Cantrip.** No blood spent: you need at least 2 blood, and it works at your Dominion rank.")
    if entry.get("free"):
        lines.append("**No supplies.**")
    lines.append(words(entry.get("text")))
    scaling = entry.get("scaling")
    if scaling:
        first = entry.get("rank", 1)
        shown = ", ".join(f"{ROMAN[i]} {v}" for i, v in enumerate(scaling["values"]) if i + 1 >= first)
        lines.append(f"**{scaling['label']} by {what} rank.** {shown}.")
    return "\n\n".join(lines)


def resource_bonuses(texts: list[str]) -> list[dict]:
    """What a pick's ranks add to a resource's maximum ("Your stamina maximum increases by 2")."""
    out = []
    for rank, text in enumerate(texts, start=1):
        for resource, amount in re.findall(r"[Yy]our (stamina|blood) maximum increases by (?:a further )?(\d+)", text):
            out.append({"variable": resource, "amount": int(amount), "from_level": rank})
        if re.search(r"Your Vigilance increases by 1", text):
            out.append({"variable": "vigilance", "amount": 1, "from_level": rank})
    return out


def spend_action(t: Template, key: str, pick: dict, texts: list[str]) -> None:
    """A button for a pick that spends its class's resource ("spend 2 stamina"): the first cost its text names."""
    found = re.search(r"spend(?:s|ing)? (\d+) (stamina|blood)", " ".join(texts))
    if found:
        t.action(f"use_{key}"[:60], pick["name"], description=f"Spend {found.group(1)} {found.group(2)}.",
                 archetypes=[key], activation=ACTIVATION[pick["type"]], costs=[cost(found.group(2), int(found.group(1)))])


def add_pick(t: Template, class_key: str, prefix: str, category: str, pick: dict, extra_requires: list[dict] | None = None,
             text: str | None = None, extra_tags: list[str] | None = None) -> dict:
    key = f"{prefix}_{slug(pick['id'])}"
    t.ids[(class_key, pick["id"])] = key
    first, features, ranks = pick_text(pick)
    texts = [first, *[f["text"] for f in features]]
    archetype = t.add(key, pick["name"], category, max_level=ranks, text=text if text is not None else first,
                      features=features, cost=pick.get("cost", 1), activation=ACTIVATION[pick["type"]],
                      tags=[slug(x) for x in [*(pick.get("tags") or []), *(extra_tags or [])]][:12],
                      bonuses=resource_bonuses(texts))
    archetype["_pick"] = pick
    archetype["_extra"] = extra_requires or []
    if pick.get("ability"):
        archetype["description"] = pick["ability"]
    spend_action(t, key, pick, texts)
    return archetype


def finish_requirements(t: Template, class_key: str, archetypes: list[dict]) -> None:
    """Once every pick of a class has its key: their requirements."""
    for archetype in archetypes:
        archetype["requires"] = [*archetype.pop("_extra"), *requirements(t, class_key, archetype.pop("_pick"))]


# -- the classes ---------------------------------------------------------------------------------------------------------


def class_text(data: dict, columns: list[str]) -> str:
    lines = [f"**Hit Point Die.** {data['hit_die']} per level.", f"**Primary abilities.** {data['primary']}.",
             f"**Saving throws.** {' and '.join(ABILITIES[s].title() for s in data['saves'])}.",
             f"**Armor.** {', '.join(data['armor'])}.", f"**Weapons.** {', '.join(data['weapons'])}."]
    if data.get("tools"):
        lines.append(f"**Tools.** {', '.join(data['tools'])}.")
    if data.get("extra_skills"):
        lines.append(f"**Skills.** {data['extra_skills']}.")
    lines.append(f"**Equipment.** {data['equipment']['a']}; or {data['equipment']['b_gold']} GP.")
    lines += columns
    return "\n\n".join(lines)


def class_variable(key: str, name: str, type_: str, values: list, level: int = 1) -> dict:
    first, changes = by_level(values)
    default = {"current": first, "max": first} if type_ == "counter" else first
    return {"key": key, "name": name, "type": type_, "default": default, "level": level, "by_level": changes, **EVERYONE}


def add_class(t: Template, book: Book, key: str, slots: list[dict], variables: list[dict], notes: list[str]) -> dict:
    data = book.classes[key]
    die = int(data["hit_die"][1:])
    con = mod("constitution")
    rows = data["progression"]["rows"]
    nodes = []
    for node in data["nodes"]:
        options = []
        for option in node["options"]:
            option_key = f"node_{key}_{slug(option['id'])}"
            t.ids[(key, option["id"])] = option_key
            t.add(option_key, option["name"], "node", description=node["name"], text=words(option["text"]), tags=[key])
            options.append(option_key)
        nodes.append({"key": f"node_{node['level']}", "name": node["name"], "text": words(node["blurb"])[:1000],
                      "level": node["level"], "from": {"keys": options}})
    increases = [{"level": row["level"], "value": 2 * n} for n, row in enumerate(
        (r for r in rows if any(f in ("Ability Score Improvement", "Beyond Mortal Limits") for f in r["features"])), start=1)]
    improvement = {"key": "improvements", "name": "Ability Score Improvements", "mode": "points", "level": increases[0]["level"],
                   "text": "Two points each time: one score by 2, or two scores by 1. No score above 20 (22 with Beyond Mortal Limits, level 19).",
                   "amount": increases[0]["value"], "by_level": increases[1:], "from": {"categories": ["increase"]}, "stack": True}
    return t.add(key, data["name"], "class", description=data["primary"], max_level=20, text=class_text(data, notes),
                 features=features_of(book.players, data["name"]), variables=variables,
                 bonuses=[{"variable": "level", "amount": formula("level")},
                          {"variable": "hit_dice", "amount": formula("level")},
                          {"variable": "hp", "amount": formula(f"{die} + {con} + (level - 1) * ({die // 2 + 1} + {con})")},
                          *[{"variable": f"save.{ABILITIES[s]}", "amount": 1} for s in data["saves"]]],
                 slots=[*slots, *nodes, improvement])


def points(key: str, name: str, values: list[int], categories: list[str], text: str) -> dict:
    first, changes = by_level(values)
    return {"key": key, "name": name, "mode": "points", "amount": first, "by_level": changes, "text": text,
            "from": {"categories": categories}, "stack": True}


def column(data: dict, key: str) -> list:
    return [row[key] for row in data["progression"]["rows"]]


def werewolf(t: Template, book: Book) -> None:
    data = book.classes["werewolf"]
    picks = [add_pick(t, "werewolf", "gene", "gene", gene) for gene in data["genes"]]
    for maneuver in data["maneuvers"]:
        t.add(f"maneuver_{slug(maneuver['name'])}", maneuver["name"], "maneuver", text=words(maneuver["text"]), tags=["stamina"])
    next(a for a in picks if a["key"] == "gene_feral_maneuvers")["slots"] = [
        {"key": "maneuvers", "name": "Maneuvers", "amount": 2, "by_level": [{"level": 2, "value": 4}, {"level": 3, "value": 6}],
         "from": {"categories": ["maneuver"]}, "max_each": 1}]
    add_class(t, book, "werewolf", [
        {"key": "beast_form", "name": "Beast Form", "text": "One form gene for free. The other can be bought with gene points.",
         "from": {"keys": ["gene_wolf_form", "gene_werewolf_form"]}},
        points("genes", "Genes", column(data, "genes"), ["gene"], "Each gene costs its points; each rank of a gene costs them again.")],
        [{"key": "stamina", "name": "Stamina", "type": "counter", "default": {"current": 10, "max": 10}, "level": 1, **EVERYONE},
         class_variable("shifts", "Shapeshifts", "counter", column(data, "shifts")),
         class_variable("stamina_recovery", "Stamina recovery", "number", column(data, "recovery")),
         class_variable("frenzy_damage", "Frenzy damage", "text", column(data, "frenzy")),
         class_variable("natural_weapons", "Strong / weak die", "text", column(data, "fangs")),
         class_variable("calm_dc", "Calm DC", "number", column(data, "calm_dc"))], [])
    finish_requirements(t, "werewolf", picks)
    everyone = ["werewolf"]
    t.action("shapeshift", "Shapeshift", archetypes=everyone, activation="Bonus Action", costs=[cost("shifts")],
             description="Take a beast form, or switch to the other. Returning to human form costs no use; under a full moon, none either.")
    t.action("enter_frenzy", "Enter a Frenzy", archetypes=everyone, activation="Bonus Action", changes=[change("stamina", "add", 5)],
             description="Regain 5 stamina. From human form you also Shapeshift (spend a use; with none left you shift, regain nothing and lose all your stamina). Already in a beast form: the stamina only when the Frenzy was forced on you.")
    t.action("feral_mend", "Feral Mend", archetypes=everyone, activation="Bonus Action", costs=[cost("stamina", 2)],
             description="Regain Hit Points: a roll of your weak die + your Constitution modifier + your werewolf level.")
    t.action("retaliate", "Retaliate", archetypes=everyone, activation="Reaction", costs=[cost("stamina", 1)],
             description="When a creature within your reach hits you with a melee attack: one natural weapon or melee weapon attack against it.")
    t.action("stamina_recovery", "Stamina recovery", archetypes=everyone, cues=["turn_start"], listed=False, who="admins",
             changes=[change("stamina", "add", formula("stamina_recovery"))],
             description="At the start of its turn in combat: its Stamina Recovery (+1 in a Frenzy, +1 under a full moon: change the amount).")
    t.action("werewolf_short_rest", "Werewolf: Short Rest", archetypes=everyone, listed=False,
             changes=[change("stamina", "add", "max"), change("shifts", "add", 1)])
    t.action("werewolf_long_rest", "Werewolf: Long Rest", archetypes=everyone, listed=False,
             changes=[change("stamina", "add", "max"), change("shifts", "add", "max")])


def vampire(t: Template, book: Book) -> None:
    data = book.classes["vampire"]
    picks = [add_pick(t, "vampire", "gift", "gift", gift) for gift in data["gifts"]]
    levels = {r["rank"]: r["level"] for r in data["dominion_ranks"]}
    dominions = []
    for dominion in data["dominions"]:
        key = f"dominion_{slug(dominion['id'])}"
        t.ids[("vampire", dominion["id"])] = key
        dominions.append(key)
        t.add(key, dominion["name"], "dominion", description=f"{dominion['ability']} · {dominion['element']}", max_level=5,
              cost=data["dominion_rank_cost"], text=words(dominion["blurb"]), tags=[slug(dominion["element"])],
              features=[{"level": 1, "name": "Attunement", "text": words(dominion["attunement"])}],
              requires=[{"kind": "has", "key": "vampire", "level": levels[rank], "from_level": rank} for rank in range(2, 6)])
        for gift in dominion.get("gifts") or []:
            picks.append(add_pick(t, "vampire", "gift", "gift", gift, [{"kind": "has", "key": key}], extra_tags=[dominion["id"]]))
        for spell in dominion["spells"]:
            picks.append(add_pick(t, "vampire", "spell", "spell", spell, [{"kind": "has", "key": key, "level": spell["rank"]}],
                                  text=scaled(spell, "Dominion"),
                                  extra_tags=[dominion["id"], f"rank_{spell['rank']}", *(["cantrip"] if spell.get("cantrip") else [])]))
            picks[-1]["description"] = f"{dominion['name']} · rank {ROMAN[spell['rank'] - 1]}"
            picks[-1]["data"] = {**(picks[-1].get("data") or {}), "level": 0 if spell.get("cantrip") else spell["rank"]}  # what casts it
    spell_cost = [int(v.split("+")[1]) if "+" in v else 0 for v in column(data, "spell_cost")]
    add_class(t, book, "vampire", [
        {"key": "lineage", "name": "Lineage", "text": "The lineage of the vampire who made you.", "from": {"categories": ["lineage"]}},
        {"key": "dominion", "name": "First Dominion", "text": "Rank I in one Dominion, for free. More ranks cost gift points.",
         "from": {"categories": ["dominion"]}, "max_each": 1},
        points("gifts", "Gifts", column(data, "gifts"), ["gift", "dominion", "spell"],
               "General gifts, Dominion ranks (2 points each), and the spells and gifts of your Dominions.")],
        [{"key": "blood", "name": "Blood", "type": "counter", "default": {"current": data["blood"]["maximum"], "max": data["blood"]["maximum"]},
          "level": 1, **EVERYONE},
         class_variable("spell_cost", "Spell cost bonus", "number", spell_cost),
         class_variable("dominion_max_rank", "Max Dominion rank", "text", column(data, "max_rank")),
         class_variable("claw_bite", "Claw / Bite", "text", column(data, "claws"))],
        ["**Casting.** A spell costs blood equal to the rank you cast it at + your Spell cost bonus, never less than 2."])
    finish_requirements(t, "vampire", picks)
    everyone = ["vampire"]
    t.action("feed", "Feed", archetypes=everyone, activation="Bonus Action", changes=[change("blood", "add", 1)],
             description="A Bite attack against a creature that is Grappled by you, Incapacitated, Restrained or willing: on a hit, its damage and 1 blood.")
    t.action("blood_mending", "Blood Mending", archetypes=everyone, activation="Bonus Action", costs=[cost("blood", 1)],
             changes=[change("hp", "add", formula("1d8 + level"))],
             description="One point of blood: 1d8 + your vampire level Hit Points. Up to your Proficiency Bonus in points each time: run it once per point.")
    t.action("unnatural_reflexes", "Unnatural Reflexes", archetypes=everyone, activation="Reaction", costs=[cost("blood", 1)],
             description="When you're hit by an attack roll: add your Proficiency Bonus to your AC against that attack.")
    for rank in range(1, 6):
        t.action(f"cast_rank_{rank}", f"Cast a spell at rank {ROMAN[rank - 1]}", archetypes=dominions, min_level=rank, activation="Spell",
                 uses={"category": "spell", "level": rank},  # a way to cast the spells of this rank or lower, from the sheet
                 costs=[cost("blood", formula(f"max(2, {rank} + spell_cost)"))],
                 description="Blood equal to the rank + your Spell cost bonus (never less than 2). Cantrips cost none. One spell that isn't a cantrip per turn.")
    t.action("bloodbound_rest", "Bloodbound Rest", archetypes=everyone, costs=[cost("blood", 1)],
             changes=[change("hp", "add", formula(f"max(1, 1d{data['hit_die'][1:]} + {mod('constitution')})"))],
             description="When you finish a Short Rest: for each point of blood, a roll of your Hit Point Die + your Constitution modifier.")
    t.action("nights_toll", "The Night's Toll", archetypes=everyone, listed=False,
             costs=[{**cost("blood", data["blood"]["nightly_toll"]), "required": False}],
             description="A Long Rest costs 2 blood (not a dhampir: give it back). With no blood, the rest heals nothing: undo its Hit Points.")


def hunter(t: Template, book: Book) -> None:
    data = book.classes["hunter"]
    picks = [add_pick(t, "hunter", "talent", "talent", talent) for talent in data["talents"]]
    levels = {r["rank"]: r["level"] for r in data["discipline_ranks"]}
    disciplines = []
    for discipline in data["disciplines"]:
        key = f"discipline_{slug(discipline['id'])}"
        t.ids[("hunter", discipline["id"])] = key
        disciplines.append(key)
        t.add(key, discipline["name"], "discipline", description=f"{discipline['ability']} · {discipline['element']}", max_level=5,
              cost=data["discipline_rank_cost"], text=words(discipline["blurb"]), tags=[slug(discipline["element"])],
              features=[{"level": 1, "name": "Attunement", "text": words(discipline["attunement"])}],
              requires=[{"kind": "has", "key": "hunter", "level": levels[rank], "from_level": rank} for rank in range(2, 6)])
    for discipline in data["disciplines"]:
        key = t.ids[("hunter", discipline["id"])]
        for talent in discipline.get("talents") or []:
            picks.append(add_pick(t, "hunter", "talent", "talent", talent, [{"kind": "has", "key": key}], extra_tags=[discipline["id"]]))
        for art in discipline["arts"]:
            picks.append(add_pick(t, "hunter", "art", "art", art, [{"kind": "has", "key": key, "level": art["rank"]}],
                                  text=scaled(art, "Discipline"),
                                  extra_tags=[discipline["id"], f"rank_{art['rank']}", *(["no_supplies"] if art.get("free") else [])]))
            picks[-1]["description"] = f"{discipline['name']} · rank {ROMAN[art['rank'] - 1]}"
    add_class(t, book, "hunter", [
        {"key": "skill", "name": "Extra skill", "text": "One more skill of your choice.", "from": {"categories": ["skill"]}, "max_each": 1},
        {"key": "discipline", "name": "First Discipline", "text": "Rank I in one Discipline, for free. More ranks cost talent points.",
         "from": {"categories": ["discipline"]}, "max_each": 1},
        points("talents", "Talents", column(data, "talents"), ["talent", "discipline", "art"],
               "Talents, Discipline ranks (2 points each) and the Arts of your Disciplines.")],
        [class_variable("supplies", "Supplies", "counter", column(data, "supplies")),
         class_variable("vigilance", "Vigilance", "number", [int(v) for v in column(data, "vigilance")]),
         class_variable("quarry_die", "Quarry die", "text", column(data, "quarry")),
         class_variable("discipline_max_rank", "Max Discipline rank", "text", column(data, "max_rank"))], [])
    finish_requirements(t, "hunter", picks)
    t.action("use_an_art", "Use an Art", archetypes=["hunter"], activation="Art", costs=[cost("supplies", 1)],
             description="One supply, unless the Art says No supplies. It works at your rank in its Discipline.")
    t.action("hunter_long_rest", "Hunter: Long Rest", archetypes=["hunter"], listed=False, changes=[change("supplies", "add", "max")])


def occultist(t: Template, book: Book) -> None:
    data = book.classes["occultist"]
    categories = {c["id"]: c["name"] for c in data["secret_categories"]}
    picks = []
    for secret in data["secrets"]:
        archetype = add_pick(t, "occultist", "secret", "secret", secret, extra_tags=[secret["category"]])
        archetype["description"] = " · ".join(x for x in (categories[secret["category"]], secret.get("ability")) if x)
        points_text = " · ".join(x for x in (f"{secret['ap']} AP" if secret.get("ap") else "", f"+{secret['gain']} AP" if secret.get("gain") else "") if x)
        if points_text:
            archetype["text"] = f"**{points_text}.** {archetype['text']}"
            t.action(f"use_{archetype['key']}"[:60], secret["name"], archetypes=[archetype["key"]], activation=ACTIVATION[secret["type"]],
                     description=points_text, costs=[cost("analysis", secret["ap"])] if secret.get("ap") else [],
                     changes=[change("analysis", "add", secret["gain"])] if secret.get("gain") else [])
        picks.append(archetype)
    first, changes = by_level(column(data, "secrets"))
    add_class(t, book, "occultist", [
        {"key": "skills", "name": "Extra skills", "text": "Two more skills of your choice.", "amount": 2, "from": {"categories": ["skill"]}, "max_each": 1},
        {"key": "expertise", "name": "Expertise", "text": "Expertise in skills you're proficient in: two at 1st level, two more at 6th.",
         "amount": 2, "by_level": [{"level": 6, "value": 4}], "from": {"categories": ["skill"]}, "upgrade": True, "max_each": 1},
        {"key": "secrets", "name": "Secrets", "text": "Secrets have no point cost and no ranks.", "amount": first, "by_level": changes,
         "from": {"categories": ["secret"]}, "max_each": 1}],
        [{"key": "analysis", "name": "Analysis", "type": "counter", "default": {"current": 0, "max": data["analysis"]["maximum"]}, "level": 1, **EVERYONE},
         class_variable("forethought", "Forethought", "number", column(data, "forethought")),
         class_variable("subvert_die", "Subvert die", "text", column(data, "subvert"))], [])
    finish_requirements(t, "occultist", picks)
    everyone = ["occultist"]
    t.action("subvert", "Subvert", archetypes=everyone, activation="Exploit", changes=[change("analysis", "add", 1)],
             description="Roll your Subvert die and add it to the roll or subtract it from the roll. You gain 1 analysis point.")
    t.action("forethought", "Forethought", archetypes=everyone, cues=["fight_start"], listed=False, who="admins",
             changes=[change("analysis", "set", formula("forethought"))],
             description="When Initiative is rolled: its analysis points become its Forethought.")
    t.action("analysis_fades", "Analysis fades", archetypes=everyone, cues=["fight_end"], listed=False, who="admins",
             changes=[change("analysis", "set", 0)], description="When a combat ends: its analysis points drop to 0.")


# -- everyone: lineages, backgrounds, skills, scores ---------------------------------------------------------------------

SLOTS = ("sun", "sleep", "bite", "flesh", "mark", "newborn")


def lineages(t: Template, book: Book) -> None:
    data = book.lineages
    names = {s["id"]: s["name"] for s in data["slots"]}
    by_slot: dict[str, list[str]] = {slot: [] for slot in SLOTS}
    for lineage in data["lineages"]:
        grants = []
        for slot in SLOTS:
            if slot == "bite":
                name = lineage["feeding"]["name"]
                text = (f"***{names[slot]}.*** **Feeding.** {words(lineage['feeding']['text'])}\n\n"
                        f"**Turning: {lineage['turning']['name']}.** {words(lineage['turning']['text'])}")
            elif slot == "newborn":
                name = lineage["newborn"]["name"]
                text = f"***{names[slot]}.*** {words(lineage['newborn']['text'])} It lasts only while you are 1st level."
            else:
                name = lineage[slot]["name"]
                text = f"***{names[slot]}.*** **Gift.** {words(lineage[slot]['gift'])}\n\n**Price.** {words(lineage[slot]['price'])}"
            key = f"trait_{slug(lineage['id'])}_{slot}"
            t.add(key, name, "lineage_trait", description=f"{lineage['name']} · {names[slot]}", text=text, tags=[slot, slug(lineage["id"])])
            by_slot[slot].append(key)
            grants.append({"level": 1, "key": key})
        t.add(f"lineage_{slug(lineage['id'])}", lineage["name"], "lineage", description=words(lineage["tagline"]),
              text=f"*{words(lineage['tagline'])}*\n\n{words(data['nature']['text'])}", grants=grants)
    mortal = {}
    for slot, entry in data["mortal"].items():
        mortal[slot] = f"trait_mortal_{slot}"
        t.add(mortal[slot], entry["name"], "lineage_trait", description=f"Mortal · {names[slot]}", text=words(entry["text"]), tags=[slot, "mortal"])
    half = data["half_blood"]
    t.add("lineage_half_blood", half["name"], "lineage", description=words(half["tagline"]),
          text=f"*{words(half['tagline'])}*\n\n{words(half['text'])}\n\n{words(data['nature']['text'])}",
          slots=[{"key": slot, "name": names[slot], "from": {"keys": by_slot[slot]}} for slot in SLOTS])
    dhampir = data["dhampir"]
    t.add("lineage_dhampir", dhampir["name"], "lineage", description=words(dhampir["tagline"]),
          text=f"*{words(dhampir['tagline'])}*\n\n{words(dhampir['text'])}",
          features=[{"level": 1, "name": trait["name"], "text": words(trait["text"])} for trait in dhampir["traits"]],
          slots=[{"key": slot, "name": names[slot], "from": {"keys": [*by_slot[slot], mortal[slot]]}} for slot in SLOTS if slot != "newborn"])


def everyone(t: Template, book: Book) -> dict:
    """Skills, ability increases and backgrounds; returns the creation (the choices every character makes)."""
    data = book.character
    skills = {}
    for skill in data["skills"]:
        key = slug(skill["name"])
        skills[skill["name"]] = f"skill_{key}"
        t.add(f"skill_{key}", skill["name"], "skill", description=ABILITIES[skill["ability"]].title(), max_level=2, text=words(skill["text"]),
              features=[{"level": 2, "name": "Expertise", "text": "Your Proficiency Bonus counts twice."}],
              bonuses=[{"variable": f"skill.{key}", "amount": formula("level")}])
    for ability in data["abilities"]:
        name = ABILITIES[ability["id"]]
        t.add(f"increase_{name}", f"{ability['name']} +1", "increase", description=words(ability["measures"]), max_level=12,
              bonuses=[{"variable": name, "amount": formula("level")}])
    eras = {era["id"]: era["name"] for era in book.backgrounds["eras"]}
    for background in book.backgrounds["backgrounds"]:
        t.add(f"background_{slug(background['id'])}", background["name"], "background", description=eras[background["era"]],
              tags=[slug(background["era"])],
              text=f"*{words(background['text'])}*\n\n**Edge.** You have Advantage on ability checks made to {words(background['edge'])}",
              slots=[{"key": "skill", "name": "Skill", "text": "One of your background's skills.",
                      "from": {"keys": [skills[s] for s in background["skills"]]}, "max_each": 1}])
    costs = {str(k): v for k, v in data["point_buy"]["costs"].items()}
    return {
        "slots": [
            {"key": "class", "name": "Class", "text": "One class for the whole career. Raise its level here when the character gains one.",
             "from": {"categories": ["class"]}},
            {"key": "background", "name": "Background", "text": "Who you were before the night: one skill and an edge.",
             "from": {"categories": ["background"]}, "max_each": 1},
            {"key": "skills", "name": "Skills", "text": "Proficiency in two skills of your choice.", "amount": 2,
             "from": {"categories": ["skill"]}, "max_each": 1},
            {"key": "increases", "name": "Ability Score Increases", "mode": "points", "amount": 3, "max_each": 2, "stack": True,
             "text": "One score by 2 and another by 1, or three scores by 1. No score above 20.", "from": {"categories": ["increase"]}}],
        "scores": {"variables": list(ABILITIES.values()), "base": 10, "methods": [
            {"kind": "array", "name": "Standard Array", "values": data["standard_array"]},
            {"kind": "points", "name": "Point Buy", "budget": data["point_buy"]["budget"], "min": 8, "max": 15, "costs": costs},
            {"kind": "roll", "name": "Rolling", "dice": 4, "sides": 6, "keep": 3, "sets": 2, "order": "free",
             "text": "Two sets of six scores are rolled: keep the one you like and place its scores as you want."},
            {"kind": "manual", "name": "Rolled at the table", "min": 3, "max": 18}]},
        # A character's level is its class's: what the DM's tokens count
        "level": {"slots": ["class"]},
        "types": ["pc"],  # players' characters are built; the DM's and NPCs get their values typed
    }


# -- the character's variables, the common actions, how it's shown ------------------------------------------------------


def variables(book: Book, base: list[dict]) -> list[dict]:
    keep = {a["key"]: a for a in base}
    number = lambda key, name, default=0, **more: {"key": key, "name": name, "type": "number", "default": default, **EVERYONE, **more}  # noqa: E731
    calc = lambda key, name, text: {"key": key, "name": name, "type": "calculated", "calc": {"op": "formula", "formula": text},  # noqa: E731
                                    "view": EVERYONE["view"], "edit": []}
    out = [keep["name"], keep["portrait"], keep["icon"], keep["pictures"], keep["controllers"],
           {**keep["level"], "default": 0}, {**keep["hp"], "default": {"current": 0, "max": 0}},
           {"key": "hit_dice", "name": "Hit Point Dice", "type": "counter", "default": {"current": 0, "max": 0}, **EVERYONE},
           number("ac", "Armor Class", 10),
           {**keep["initiative"], "name": "Initiative bonus"}, keep["initiative_rolled"], keep["speed"], keep["size"],
           {"key": "alignment", "name": "Alignment", "type": "choice", "options": [a["name"] for a in book.character["alignments"]],
            "default": "True Neutral" if any(a["name"] == "True Neutral" for a in book.character["alignments"]) else book.character["alignments"][0]["name"],
            **EVERYONE},
           calc("proficiency_bonus", "Proficiency Bonus", PB)]
    for ability in book.character["abilities"]:
        out.append(number(ABILITIES[ability["id"]], ability["name"], 10, sortable=True))
    for ability in book.character["abilities"]:
        key = ABILITIES[ability["id"]]
        out.append(calc(f"{key}_mod", f"{ability['name']} modifier", mod(key)))
    return [*out, keep["inventory"], keep["carried"]]


# How a d20 is thrown: the roller's own rolls (DnD Lite's dice), picked by whoever rolls
D20 = [{"key": key, "name": name, "roll": roll, "add": True}
       for key, name, roll in (("normal", "Normal", "d20"), ("advantage", "Advantage", "advantage"), ("disadvantage", "Disadvantage", "disadvantage"))]


def categories(book: Book) -> tuple[list[dict], list[dict]]:
    """Plan 112: abilities and skills written once; a proficiency mark (0 none, 1 proficient, 2 expertise) and a
    modifier for each, with the d20 rolls."""
    lists = [
        {"key": "abilities", "name": "Abilities",
         "members": [{"key": ABILITIES[a["id"]], "name": a["name"], "base": ABILITIES[a["id"]]} for a in book.character["abilities"]]},
        {"key": "skills", "name": "Skills",
         "members": [{"key": slug(s["name"]), "name": s["name"], "base": ABILITIES[s["ability"]]} for s in book.character["skills"]]},
    ]
    seen = {"view": EVERYONE["view"]}
    mark = lambda key, name, of, label: {"key": key, "name": name, "list": of, "type": "number", "label": label, "default": 0, "rolls": [], **EVERYONE}  # noqa: E731
    value = lambda key, name, of, label, text: {"key": key, "name": name, "list": of, "type": "calculated", "label": label,  # noqa: E731
                                                "formula": text, "rolls": D20, **seen}
    return lists, [
        value("check", "Ability check", "abilities", "{member} check", mod("base")),
        mark("save", "Save proficiency", "abilities", "{member} save proficiency"),
        value("save_modifier", "Save", "abilities", "{member} save", f"{mod('base')} + save * {PB}"),
        mark("skill", "Skill proficiency", "skills", "{member} proficiency"),
        value("skill_modifier", "Skill", "skills", "{member}", f"{mod('base')} + skill * {PB}"),
    ]


def common_actions(t: Template, base: list[dict]) -> None:
    keep = {a["key"]: a for a in base}
    dice = {"werewolf": 12, "hunter": 10, "occultist": 8}
    for key, die in dice.items():
        t.action(f"spend_hit_die_{key}", "Spend a Hit Point Die", archetypes=[key], costs=[cost("hit_dice", 1)],
                 changes=[change("hp", "add", formula(f"max(1, 1d{die} + {mod('constitution')})"))],
                 description=f"On a Short Rest: 1d{die} + your Constitution modifier Hit Points.")
    t.action("short_rest", "Short Rest", triggers=[trigger("werewolf_short_rest")],
             description="A werewolf regains all its stamina and one Shapeshift. Spend Hit Point Dice (a vampire: blood) with their own buttons.")
    t.action("long_rest", "Long Rest", changes=[change("hp", "add", "max"), change("hit_dice", "add", "max")],
             triggers=[trigger("werewolf_long_rest"), trigger("hunter_long_rest"), trigger("nights_toll")],
             conditions=keep["long_rest"].get("conditions") or [],
             description="Hit Points and Hit Point Dice back to full, one level of Exhaustion off; stamina, Shapeshifts and supplies back; a vampire loses 2 blood.")
    t.actions.append({**keep["party_long_rest"], "name": "Long Rest", "description": "Everyone in the group finishes a Long Rest."})
    t.action("party_short_rest", "Short Rest", on="group", who="admins", notify="all", triggers=[
        {"target": "group_characters", "action": "short_rest", "skip_costs": False, "skip_changes": False, "skip_triggers": False}],
        description="Everyone in the group finishes a Short Rest.")
    t.actions.append({**keep["roll_initiative"], "changes": [change("initiative_rolled", "set", formula(f"{mod('dexterity')} + initiative + 1d20"))],
                      "description": "1d20 + your Dexterity modifier + your Initiative bonus."})
    t.actions.append(keep["roll_initiative_2"])


CONDITIONS = (
    ("frenzy", "Frenzy", "F", "#e04b5a", "#481f28",
     "A werewolf's Frenzy: Resistance to Bludgeoning, Piercing and Slashing damage, Advantage on Strength checks and saves, Frenzy damage "
     "on every attack roll (allies within 5 feet take it too), 1 extra stamina each turn. It must attack if it can, and can't end it at will.",
     "+1 stamina this turn. It must attack if it can: an enemy it sees, or the nearest ally."),
    ("beast_form", "Beast Form", "B", "#d9a441", "#4a3516",
     "In Wolf Form or Werewolf Form: Claw and Bite natural weapons. It lasts 1 hour, or until it returns to human form (a Bonus Action).", ""),
    ("starving", "Starving", "S", "#b48cf2", "#33264d",
     "A vampire with 0 blood: a DC 13 Willpower save whenever a creature it sees within 30 feet takes Piercing or Slashing damage, and when "
     "it first sees a Bloodied Humanoid; on a failure it moves to Feed on it.", ""),
    ("on_watch", "On Watch", "W", "#6cc9e0", "#293f4b",
     "A hunter after Prepare, until its next turn starts: a Reaction to make a Watch Shot at a creature that moves, attacks or casts a spell in range.", ""),
)


def conditions(base: list[dict]) -> list[dict]:
    out = copy.deepcopy(base)
    for key, name, letter, color, background, description, reminder in CONDITIONS:
        out.append({"key": key, "name": name, "icon": letter, "icon_kind": "letter", "shape": None, "color": color, "background": background,
                    "description": description, "who": "players", "unique": "character", "levels": 1, "params": [], "defeated": "paused",
                    "modifiers": [], "ends": [],
                    "effects": [{"cue": "turn_start", "do": "reminder", "from_level": 1, "text": reminder}] if reminder else []})
    return out


# Each class's main resource (on cards under the hit points, for whoever may see them), and what else it counts (on hover)
RESOURCES = ("stamina", "blood", "supplies", "analysis")
SECONDARY = ("shifts", "stamina_recovery", "calm_dc", "spell_cost", "vigilance", "forethought")
# The classes' other values: read on the sheet's class page
CLASS_VALUES = ("stamina_recovery", "frenzy_damage", "natural_weapons", "calm_dc", "spell_cost", "dominion_max_rank", "claw_bite",
                "vigilance", "quarry_die", "discipline_max_rank", "forethought", "subvert_die")
SHEET_LOOK = {"columns": 3, "page_size": "l", "header_columns": 4, "values": "inline", "list_layout": "cards", "list_detail": "summary"}
# What a character is (one page of the sheet), then what it can do (a page for each kind)
ORIGIN_LISTS = ("lineage", "lineage_trait", "background")
PLURALS = {"node": "Choice nodes", "gene": "Genes", "maneuver": "Maneuvers", "gift": "Gifts", "dominion": "Dominions", "spell": "Spells",
           "talent": "Talents", "discipline": "Disciplines", "art": "Arts", "secret": "Secrets"}


def sheet_body(element, skills: list[dict], categories: list[dict], notes: list[dict]) -> list[dict]:
    """The sheet's pages: who the character is with its abilities and skills, its class, its origin, a page for each
    kind of thing it uses, then what it carries. What belongs together is a block: an ability with its score and its
    save, the skills, the class's values."""
    count = iter(range(1, 200))
    title = lambda text: {"key": f"@title:{next(count)}", "style": "title", "text": text}  # noqa: E731
    page = lambda: {"key": f"@break:{next(count)}", "style": "break"}  # noqa: E731
    block = lambda kind, text, *inside: [{"key": f"@block:{next(count)}", "style": "block", "text": text, "block": kind}, *inside,  # noqa: E731
                                         {"key": f"@end:{next(count)}", "style": "end"}]
    short = {key: code.capitalize() for code, key in ABILITIES.items()}
    name = {c["key"]: c["name"] for c in categories}
    again = lambda key: f"@archetypes:{key}#2" if key in ("class", "lineage", "background") else f"@archetypes:{key}"  # noqa: E731
    listed = lambda key, text=None: [title(text or name[key]), element(again(key), "list", show_label=False)]  # noqa: E731
    powers = [c["key"] for c in categories if not c.get("hidden") and c["key"] not in ("class", *ORIGIN_LISTS)]
    return [
        title("Character"),
        element("@archetypes:class", "text"), element("@archetypes:lineage", "text"), element("@archetypes:background", "text"),
        element("alignment", "text"), element("size", "text"), element("initiative_rolled", "number"),
        element("@conditions", "list"),
        title("Abilities"),
        *[e for key in ABILITIES.values() for e in block(
            "stat", key.capitalize(), element(f"{key}_mod", "number"), element(key, "number", label="Score"),
            element(f"save_modifier.{key}", "number", label="Save"))],
        title("Skills"),
        *block("table", "", *[element(f"skill_modifier.{slug(s['name'])}", "number", label=f"{s['name']} ({short[ABILITIES[s['ability']]]})")
                              for s in skills]),
        page(), title("Class"),
        *block("table", "", *[element(key, "number" if key in SECONDARY else "text") for key in CLASS_VALUES]),
        element(again("class"), "list", show_label=False),
        page(), *[e for key in ORIGIN_LISTS for e in listed(key)],
        *[e for key in powers for e in (page(), *listed(key, PLURALS.get(key)))],
        page(), title("Inventory and notes"), *notes]


def displays(base: list[dict], skills: list[dict], categories: list[dict]) -> list[dict]:
    """DnD Lite's display templates, showing what this game tracks. Cards, tokens and standees stay light: the hit
    points (players get other creatures' as steps, never numbers), each class's main resource under them and the rest
    on hover; a player character's are everyone's, another creature's the DM's alone. The sheet holds everything, in
    pages."""
    out = copy.deepcopy(base)
    for template in (t for t in out if t["kind"] == "character"):
        config, players = template["config"], "pc" in (template.get("for_types") or [])
        modes = config["modes"]
        sample = modes["informative"]["dm"]["header"][0]
        element = lambda key, style, **more: {**sample, "key": key, "style": style, "show_label": True, **more}  # noqa: E731
        modes["standee"] = {}
        for view in ("player", "dm"):
            shown = players or view == "dm"  # who gets the class resources
            discrete = not shown  # players read another creature's hit points as steps
            modes["standee"][view] = {
                "bottom": [element("@name", "text", color="player")],
                "hover_over": [element("hp", "discrete" if discrete else "bar", gradient=True, icon="diamonds", hide_full=True,
                                       logic="soft_variant" if discrete else "full_variant", number_color="contrast", show_label=False)]}
            if not shown:
                continue
            for mode, region in (("face", "bottom"), ("full", "bottom"), ("none", "bottom"), ("token", "hover_top"), ("standee", "hover_over")):
                card = modes[mode][view]
                at = next(n for n, e in enumerate(card[region]) if e["key"] == "hp")
                card[region][at + 1:at + 1] = [{**card[region][at], "key": key, "style": "bar", "show_label": True} for key in RESOURCES]
                if mode in ("face", "full", "none"):
                    card["hover_bottom"] = [*card["hover_bottom"], *[element(key, "discrete" if key == "shifts" else "number") for key in SECONDARY]]
            sheet = modes["informative"][view]
            notes = [e for e in sheet["body"] if e["key"] not in ("@conditions",)]
            hp = next(e for e in sheet["header"] if e["key"] == "hp")
            sheet["header"] = [element("level", "number"), hp, element("ac", "number"), element("speed", "number"),
                               element("initiative", "number"), element("proficiency_bonus", "number"), element("hit_dice", "number"),
                               *[element(key, "bar") for key in RESOURCES], element("shifts", "discrete")]
            placed = [e["key"] for e in sheet["header"]]
            sheet["body"] = [e for e in sheet_body(element, skills, categories, notes) if e["key"] not in placed and not placed.append(e["key"])]
            config.setdefault("visual", {})["informative"] = {**(config.get("visual") or {}).get("informative", {}), **SHEET_LOOK}
    return out


def build(folder: Path) -> dict:
    book = Book(folder)
    base = parts.flat(json.loads((BACKEND / "rulesets" / "dnd_lite.json").read_text(encoding="utf-8")))
    t = Template()
    for key, name, hidden in (
            ("class", "Class", False), ("lineage", "Lineage", False), ("lineage_trait", "Lineage trait", False),
            ("background", "Background", False), ("node", "Choice node", False), ("gene", "Gene", False), ("maneuver", "Maneuver", False),
            ("gift", "Gift", False), ("dominion", "Dominion", False), ("spell", "Spell", False), ("talent", "Talent", False),
            ("discipline", "Discipline", False), ("art", "Art", False), ("secret", "Secret", False),
            ("skill", "Skill", True), ("increase", "Ability increase", True)):
        t.category(key, name, hidden)
    werewolf(t, book)
    vampire(t, book)
    hunter(t, book)
    occultist(t, book)
    lineages(t, book)
    creation = everyone(t, book)
    common_actions(t, base["actions"])
    from twinterview_guidance import apply as guidance

    themes, left_out = guidance(t, base)  # (adds archetypes' tags)
    import twinterview_sigils as sigils

    without = sigils.attach(t.archetypes)  # plan 137: each spell's sigil, from its authored vector
    next(c for c in t.categories if c["key"] == sigils.CATEGORY).update({"sigil": sigils.SIGIL_KEY, "book": True})  # (book: cast from the sheet)
    import action_kinds

    action_kinds.mark(t.actions)  # plan 139: what each action is like
    if without:
        print(f"sigils: {len(without)} spells have none ({', '.join(without[:8])}...): --sigils writes the work file")
    if left_out:
        print(f"guidance: {len(left_out)} left out (no archetype for them): {', '.join(sorted(set(left_out))[:12])}...")
    doc = copy.deepcopy(base)
    doc.update({
        "format": tpl.FORMAT, "format_version": tpl.FORMAT_VERSION, "key": "dnd_twinterview_lite", "name": "DnD Twinterview Lite",
        "version": VERSION,
        "description": "Twilight Interview (playtest 0.5): werewolves, vampires, hunters and occultists, built step by step, with "
                       "their stamina, blood, supplies and analysis tracked. Lite: it doesn't run the game.",
        "archetype_categories": t.categories, "archetypes": t.archetypes, "actions": t.actions, "creation": creation, "guidance": themes,
        "conditions": conditions(base["conditions"]), "display_templates": displays(base["display_templates"], book.character["skills"], t.categories),
    })
    character = doc["kinds"]["character"]
    character["attributes"] = variables(book, character["attributes"])
    character["lists"], character["categories"] = categories(book)
    for type_def in character["types"].values():  # who sees what, per type: DnD Lite's, for the variables still here
        type_def["overrides"] = {k: v for k, v in (type_def.get("overrides") or {}).items()}
    return doc


def main() -> None:
    parser = ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--book", type=Path, default=DEFAULT_BOOK, help="the Twilight Interview book's folder")
    parser.add_argument("--sigils", action="store_true", help="write the work file of the spells with no current sigil vector")
    parser.add_argument("--apply-sigils", nargs=2, metavar=("ANSWERS", "MODEL"), help="keep an AI's answers, then build")
    args = parser.parse_args()
    if args.sigils or args.apply_sigils:
        import twinterview_sigils as sigils

        spells = build(args.book)["archetypes"]
        if args.sigils:
            count = sigils.work(spells)
            print(f"{count} spells to author: {sigils.WORK}" if count else "Every spell has its sigil vector.")
            return
        print(f"{sigils.apply(spells, Path(args.apply_sigils[0]), args.apply_sigils[1])} answers kept.")
    doc = build(args.book)
    ruleset = tpl.check(doc)  # the same check a Saga's template passes
    from twinterview_art import apply as art

    art(doc)  # plan 110: the classes' and lineages' pictures, as the file's art part
    file = parts.split(doc)
    OUT.write_text(json.dumps(file, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{OUT.name}: {len(ruleset.archetypes)} archetypes, {len(doc['actions'])} actions, "
          f"{len(doc['kinds']['character']['attributes'])} character variables")


if __name__ == "__main__":
    main()
