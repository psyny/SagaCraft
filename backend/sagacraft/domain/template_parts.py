"""A Saga template's parts (plan 99): what a file holds, part by part, and how a file's parts join a Saga's.

- **rules**: what things are: the kinds' variables and types, groups' variables, archetypes and their categories, the
  choices of character creation, how values round.
- **game**: what happens in play and who may: actions, conditions, movement on maps, and who sees and edits each
  variable (`access`).
- **display**: how things look: display templates.
- **starting**: what a new Saga starts with: starting groups, Actors Scene tabs, dice rolls, the calendar, new maps'
  looks, fog presets, EFX environments, Stages.
- **art** (plan 110, optional): the pictures the rules' archetypes and themes show, inside the file
  (domain/template_art.py): `{"pictures": {key: {"type", "data": base64}}}`, each named `{"art": key}` where it shows.
  Added or skipped; a Saga keeps its pictures as uploads, never in its document.

A Saga keeps its template as one flat document (domain/saga_template.py); a **file** (format version 3) holds the
parts apart, any of them:

    {"format": "sagacraft.saga_template", "format_version": 3, "key", "name", "version", "description",
     "parts": {"rules": {...}, "game": {...}, "display": {...}, "starting": {...}}}

`flat` reads a file of any version as the flat document; `split` cuts a flat document into its parts; `merge` joins a
file's parts into a Saga's, each part skipped, added (what the Saga lacks) or replacing the Saga's. Pure.
"""
from __future__ import annotations

import copy
from typing import Any

from domain import template_art

PARTS = ("rules", "game", "display", "starting", "art")
MODES = ("skip", "add", "replace")
FILE_VERSION = 3
INFO = ("format", "format_version", "key", "name", "version", "description")
# The flat document's keys, by part (a kind's variables' view and edit rules are the game's: `access`)
RULES_KEYS = ("kinds", "group_attributes", "archetype_categories", "archetypes", "creation", "guidance", "rounding",
              "modules", "packs", "category_colors")
GAME_KEYS = ("actions", "conditions", "movement")
DISPLAY_KEYS = ("display_templates",)
STARTING_KEYS = ("starting", "maps", "fog_presets", "environments", "action_effects", "stages")
# What importing a file did before parts could be chosen: its definitions replace, the rest is added
DEFAULT_MODES = {"rules": "replace", "game": "replace", "display": "add", "starting": "add", "art": "add"}
_RULE_FIELDS = ("view", "edit")


class PartsError(ValueError):
    pass


def _take_access(variables: list | None) -> tuple[list, dict]:
    """Variables without their view and edit rules, and those rules by key."""
    out, access = [], {}
    for v in variables or []:
        if not isinstance(v, dict):
            out.append(v)
            continue
        rules = {f: v[f] for f in _RULE_FIELDS if f in v}
        if rules and v.get("key"):
            access[v["key"]] = rules
        out.append({k: x for k, x in v.items() if k not in _RULE_FIELDS})
    return out, access


def _give_access(variables: list | None, access: dict | None) -> list:
    return [({**v, **{f: x for f, x in ((access or {}).get(v.get("key")) or {}).items() if f in _RULE_FIELDS}}
             if isinstance(v, dict) else v) for v in variables or []]


def split(doc: dict) -> dict:
    """A flat document as a file: its info and its parts (each only with what the document has)."""
    doc = copy.deepcopy(doc)
    rules: dict[str, Any] = {k: doc[k] for k in RULES_KEYS if k in doc}
    access: dict[str, Any] = {}
    kinds_access: dict[str, Any] = {}
    for kind, data in (rules.get("kinds") or {}).items():
        if not isinstance(data, dict):
            continue
        entry: dict[str, Any] = {}
        data["attributes"], shared = _take_access(data.get("attributes"))
        if shared:
            entry["attributes"] = shared
        types: dict[str, Any] = {}
        for type_key, type_data in (data.get("types") or {}).items():
            if not isinstance(type_data, dict):
                continue
            type_entry: dict[str, Any] = {}
            if "attributes" in type_data:
                type_data["attributes"], own = _take_access(type_data.get("attributes"))
                if own:
                    type_entry["attributes"] = own
            if type_data.get("overrides"):
                type_entry["overrides"] = type_data.pop("overrides")
            else:
                type_data.pop("overrides", None)
            if type_entry:
                types[type_key] = type_entry
        if types:
            entry["types"] = types
        if entry:
            kinds_access[kind] = entry
    if kinds_access:
        access["kinds"] = kinds_access
    if "group_attributes" in rules:
        rules["group_attributes"], groups = _take_access(rules["group_attributes"])
        if groups:
            access["group_attributes"] = groups
    by_archetype = {}
    for archetype in rules.get("archetypes") or []:
        if isinstance(archetype, dict) and archetype.get("variables"):
            archetype["variables"], own = _take_access(archetype["variables"])
            if own:
                by_archetype[archetype.get("key")] = own
    if by_archetype:
        access["archetypes"] = by_archetype
    game: dict[str, Any] = {k: doc[k] for k in GAME_KEYS if k in doc}
    if access:
        game["access"] = access
    elif isinstance(doc.get("access"), dict) and doc["access"]:
        game["access"] = doc["access"]  # a file with its game part and no rules: its rules for who sees and edits
    parts = {"rules": rules, "game": game, "display": {k: doc[k] for k in DISPLAY_KEYS if k in doc},
             "starting": {k: doc[k] for k in STARTING_KEYS if k in doc},
             "art": doc["art"] if template_art.pictures_of(doc.get("art")) else {}}
    out = {k: doc[k] for k in INFO if k in doc}
    out["format_version"] = FILE_VERSION
    out["parts"] = {name: part for name, part in parts.items() if part}
    return out


def join(file: dict) -> dict:
    """A file with parts as the flat document."""
    parts = file.get("parts")
    if not isinstance(parts, dict) or any(not isinstance(v, dict) for v in parts.values()) or set(parts) - set(PARTS):
        raise PartsError(f"A template file's parts are {list(PARTS)}")
    out: dict[str, Any] = {k: copy.deepcopy(file[k]) for k in INFO if k in file}
    rules = copy.deepcopy(parts.get("rules") or {})
    game = copy.deepcopy(parts.get("game") or {})
    access = game.pop("access", None) or {}
    if not isinstance(access, dict):
        raise PartsError("A template file's access is an object")
    for kind, data in (rules.get("kinds") or {}).items():
        if not isinstance(data, dict):
            continue
        entry = (access.get("kinds") or {}).get(kind) or {}
        data["attributes"] = _give_access(data.get("attributes"), entry.get("attributes"))
        for type_key, type_data in (data.get("types") or {}).items():
            if not isinstance(type_data, dict):
                continue
            type_entry = (entry.get("types") or {}).get(type_key) or {}
            if "attributes" in type_data:
                type_data["attributes"] = _give_access(type_data.get("attributes"), type_entry.get("attributes"))
            shared = {v.get("key") for v in data["attributes"] if isinstance(v, dict)}
            overrides = {k: v for k, v in (type_entry.get("overrides") or {}).items() if k in shared}
            if overrides:
                type_data["overrides"] = overrides
    if "group_attributes" in rules:
        rules["group_attributes"] = _give_access(rules["group_attributes"], access.get("group_attributes"))
    for archetype in rules.get("archetypes") or []:
        if isinstance(archetype, dict) and archetype.get("variables"):
            archetype["variables"] = _give_access(archetype["variables"], (access.get("archetypes") or {}).get(archetype.get("key")))
    for name, keys in (("rules", RULES_KEYS), ("game", GAME_KEYS), ("display", DISPLAY_KEYS), ("starting", STARTING_KEYS)):
        source = rules if name == "rules" else game if name == "game" else parts.get(name) or {}
        for key in keys:
            if key in source:
                out[key] = copy.deepcopy(source[key]) if name not in ("rules", "game") else source[key]
    if access and not rules.get("kinds"):
        out["access"] = access  # no variables here to put them on: kept for `merge`
    if parts.get("art"):
        out["art"] = parts["art"]  # the pictures themselves: never copied
    return out


def version_of(raw: Any) -> int:
    try:
        return int((raw or {}).get("format_version") or 1) if isinstance(raw, dict) else 1
    except (TypeError, ValueError):
        return 1


def flat(raw: Any) -> Any:
    """A file of any version as the flat document (older files are flat already). Its art part, when it has one, is
    one the app reads (plan 110: how many pictures, how big)."""
    doc = join(raw) if isinstance(raw, dict) and "parts" in raw else raw
    if isinstance(doc, dict) and doc.get("art") is not None:
        reason = template_art.problem(doc["art"])
        if reason:
            raise PartsError(reason)
    return doc


def parts_in(raw: Any) -> list[str]:
    """The parts a file holds."""
    if isinstance(raw, dict) and isinstance(raw.get("parts"), dict):
        return [p for p in PARTS if raw["parts"].get(p)]
    if not isinstance(raw, dict):
        return []
    present = split(raw)["parts"]
    return [p for p in PARTS if present.get(p)]


def only(file: dict, parts: list[str] | None) -> dict:
    """A file with only these parts (None: all)."""
    if parts is None:
        return file
    return {**file, "parts": {name: part for name, part in file.get("parts", {}).items() if name in parts}}


def clean_modes(raw: Any, present: list[str]) -> dict[str, str]:
    """What to do with each part of a file: skip, add or replace (a part the file lacks: skipped). The art part is
    added or skipped: replacing it is adding it."""
    modes = dict(DEFAULT_MODES)
    if raw is not None:
        if not isinstance(raw, dict) or set(raw) - set(PARTS) or any(v not in MODES for v in raw.values()):
            raise PartsError(f"For each part ({', '.join(PARTS)}): one of {list(MODES)}")
        modes = {p: raw.get(p, "skip") for p in PARTS}
    if modes.get("art") == "replace":
        modes["art"] = "add"
    return {p: (modes[p] if p in present else "skip") for p in PARTS}


def _by_key(items: list | None, field: str = "key") -> dict:
    return {i.get(field): i for i in items or [] if isinstance(i, dict)}


def _add_list(mine: list | None, theirs: list | None, field: str = "key") -> list:
    """Mine, then theirs I have none of (by key)."""
    have = set(_by_key(mine, field))
    return [*(mine or []), *[copy.deepcopy(i) for i in theirs or [] if isinstance(i, dict) and i.get(field) not in have]]


def _add_access(mine: dict | None, theirs: dict | None) -> dict:
    """Access rules: mine, and theirs for what I have no rule for."""
    out = copy.deepcopy(mine or {})
    for key, value in (theirs or {}).items():
        if key not in out:
            out[key] = copy.deepcopy(value)
        elif isinstance(value, dict) and isinstance(out[key], dict) and not set(value) <= set(_RULE_FIELDS):
            out[key] = _add_access(out[key], value)
    return out


def merge(mine: dict, theirs: dict, modes: dict[str, str]) -> dict:
    """A Saga's flat document with a file's parts joined in (`theirs`: the file, flat). The display part and the
    starting part's fog presets, environments and Stages aren't in a Saga's document: the service adds those, and
    makes the art part's pictures the Saga's uploads."""
    a, b = split(mine)["parts"], split(theirs)["parts"]
    rules, game, starting = a.get("rules") or {}, a.get("game") or {}, a.get("starting") or {}
    if modes.get("rules") == "replace":
        rules = b.get("rules") or {}
    elif modes.get("rules") == "add":
        other = b.get("rules") or {}
        kinds = copy.deepcopy(rules.get("kinds") or {})
        for kind, data in (other.get("kinds") or {}).items():
            if kind not in kinds:
                kinds[kind] = copy.deepcopy(data)
                continue
            # A variable once in a kind: shared, or a type's own
            have = {v.get("key") for v in kinds[kind].get("attributes") or []} | {
                v.get("key") for t in (kinds[kind].get("types") or {}).values() for v in t.get("attributes") or []}
            new_shared = [copy.deepcopy(v) for v in data.get("attributes") or [] if v.get("key") not in have]
            kinds[kind]["attributes"] = [*(kinds[kind].get("attributes") or []), *new_shared]
            for field in ("lists", "categories"):  # plan 112: the lists of members and categories it doesn't have
                if data.get(field) or kinds[kind].get(field):
                    kinds[kind][field] = _add_list(kinds[kind].get(field), data.get(field))
            have |= {v["key"] for v in new_shared}
            types = kinds[kind].setdefault("types", {})
            for type_key, type_data in (data.get("types") or {}).items():
                fresh = [copy.deepcopy(v) for v in type_data.get("attributes") or [] if v.get("key") not in have]
                if type_key not in types:
                    types[type_key] = {**copy.deepcopy(type_data), "attributes": fresh}
                else:
                    types[type_key]["attributes"] = [*(types[type_key].get("attributes") or []), *fresh]
                have |= {v["key"] for v in fresh}
        merged = {**rules, "kinds": kinds,
                  "group_attributes": _add_list(rules.get("group_attributes"), other.get("group_attributes")),
                  "archetype_categories": _add_list(rules.get("archetype_categories"), other.get("archetype_categories")),
                  "archetypes": _add_list(rules.get("archetypes"), other.get("archetypes"))}
        if not (rules.get("creation") or {}).get("slots") and not (rules.get("creation") or {}).get("scores") and other.get("creation"):
            merged["creation"] = copy.deepcopy(other["creation"])
        if other.get("guidance"):  # themes and tags' words the Saga doesn't have (plan 109)
            mine = rules.get("guidance") or {}
            merged["guidance"] = {"tags": _add_list(mine.get("tags"), other["guidance"].get("tags")),
                                  "themes": _add_list(mine.get("themes"), other["guidance"].get("themes"))}
        rules = merged
    if modes.get("game") == "replace":
        # The file's game; who sees and edits the variables it doesn't name stays the Saga's
        game = {**(b.get("game") or {}), "access": _add_access((b.get("game") or {}).get("access"), game.get("access"))}
    elif modes.get("game") == "add":
        other = b.get("game") or {}
        game = {**game, "actions": _add_list(game.get("actions"), other.get("actions")),
                "conditions": _add_list(game.get("conditions"), other.get("conditions")),
                "access": _add_access(game.get("access"), other.get("access"))}
        if "movement" not in game and "movement" in other:
            game["movement"] = copy.deepcopy(other["movement"])
    if modes.get("starting") == "replace":
        other = b.get("starting") or {}
        starting = {**starting, **{k: copy.deepcopy(other[k]) for k in ("starting", "maps") if k in other}}
    elif modes.get("starting") == "add":
        other = b.get("starting") or {}
        starting = {**{k: copy.deepcopy(other[k]) for k in ("starting", "maps") if k in other}, **starting}
    info = {k: mine[k] for k in INFO if k in mine}
    out = join({**info, "parts": {"rules": rules, "game": game, "starting": {k: v for k, v in starting.items() if k in ("starting", "maps")}}})
    return out


def summary(raw: Any) -> dict[str, dict[str, int]]:
    """What each part of a file holds, in numbers (the import window's)."""
    doc = flat(raw) if isinstance(raw, dict) else {}
    kinds = doc.get("kinds") or {} if isinstance(doc, dict) else {}
    variables = sum(len(d.get("attributes") or []) + sum(len(t.get("attributes") or []) for t in (d.get("types") or {}).values())
                    for d in kinds.values() if isinstance(d, dict))
    types = sum(len(d.get("types") or {}) for d in kinds.values() if isinstance(d, dict))
    count = lambda key: len(doc.get(key) or []) if isinstance(doc.get(key), list) else 0  # noqa: E731
    present = parts_in(raw)
    out = {
        "rules": {"variables": variables, "types": types, "archetypes": count("archetypes")},
        "game": {"actions": count("actions"), "conditions": count("conditions")},
        "display": {"display_templates": count("display_templates")},
        "starting": {"stages": count("stages"), "environments": count("environments"), "fog_presets": count("fog_presets"),
                     "groups": len((doc.get("starting") or {}).get("groups") or []) if isinstance(doc.get("starting"), dict) else 0},
        "art": template_art.summary(doc.get("art")),  # plan 110: how many pictures, their size in bytes
    }
    return {p: out[p] for p in PARTS if p in present}
