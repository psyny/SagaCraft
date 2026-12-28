"""Variable categories (plan 112): character variables written once for a whole list of members. Pure rules.

A template names its **lists** of members once (Skills: Perception on Wisdom, Stealth on Dexterity...) and its
**categories**, each on a list. A category gives every member of its list one character variable, keyed
`<category>.<member>` (`skill.perception`, `skill_modifier.perception`):

    list:     {key, name, members: [{key, name, base (a character variable's key, optional)}]}
    category: {key, name, list, type: number | calculated, label ("{member} proficiency"), default (numbers),
               formula (calculated), view, edit, rolls: [{key, name, roll (a roll type's id), add}]}

A category's formula is written once, for all its members. In it `base` reads the member's base variable, and another
category's key (of the same list) reads that category's variable of the same member:

    skill_modifier: floor((base - 10) / 2) + skill * 2
    -> skill_modifier.perception = floor((wisdom - 10) / 2) + skill.perception * 2

`rolls` are the named rolls of a category's variables (Normal, Advantage, Disadvantage): each one of the dice
roller's roll types, with the variable's value added (`add`) or not. Whoever rolls picks which.

`expand` turns lists and categories into ordinary variables: everything else (sheets, formulas, bonuses, conditions,
roll requests) reads them like any other.
"""
from __future__ import annotations

import re
from typing import Any

TYPES = ("number", "calculated")
MAX_LISTS, MAX_MEMBERS, MAX_CATEGORIES, MAX_ROLLS, MAX_NAME = 12, 60, 24, 8, 60
BASE = "base"  # in a category's formula: the member's base variable
_KEY = re.compile(r"^[a-z][a-z0-9_]{0,39}$")
_ROLL_ID = re.compile(r"^[a-z0-9_-]{1,24}$")
_NAME = re.compile(r"(?<![\w.])[A-Za-z_]\w*(?![\w.])")


class CategoryError(ValueError):
    pass


def _name(raw: Any, label: str) -> str:
    name = " ".join(str(raw or "").split())[:MAX_NAME]
    if not name:
        raise CategoryError(f"{label} needs a name")
    return name


def slug(name: str, taken: set[str], fallback: str = "member") -> str:
    """A key from a name ("Sleight of Hand" -> sleight_of_hand), not one of `taken`."""
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:36]
    if not base or not base[0].isalpha():
        base = f"{fallback}_{base}".strip("_")[:36]
    key, n = base, 2
    while key in taken:
        key, n = f"{base}_{n}", n + 1
    return key


def _key(raw: Any, name: str, taken: set[str], fallback: str) -> str:
    key = str(raw or "") or slug(name, taken, fallback)
    if not _KEY.match(key):
        raise CategoryError(f"'{key}': a key is lowercase letters, digits and _ (a letter first)")
    if key in taken:
        raise CategoryError(f"'{key}' is there twice")
    taken.add(key)
    return key


def clean_lists(raw: Any) -> list[dict]:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_LISTS:
        raise CategoryError(f"Lists of members: at most {MAX_LISTS}")
    out, keys = [], set()
    for item in raw:
        if not isinstance(item, dict):
            raise CategoryError("A list of members is an object")
        name = _name(item.get("name"), "A list of members")
        members_raw = item.get("members") or []
        if not isinstance(members_raw, list) or len(members_raw) > MAX_MEMBERS:
            raise CategoryError(f"{name}: at most {MAX_MEMBERS} members")
        members, member_keys = [], set()
        for m in members_raw:
            if not isinstance(m, dict):
                raise CategoryError(f"{name}: a member is an object")
            member_name = _name(m.get("name"), f"{name}: a member")
            base = str(m.get("base") or "").strip() or None
            members.append({"key": _key(m.get("key"), member_name, member_keys, "member"), "name": member_name, "base": base})
        out.append({"key": _key(item.get("key"), name, keys, "list"), "name": name, "members": members})
    return out


def _rolls(raw: Any, name: str) -> list[dict]:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_ROLLS:
        raise CategoryError(f"{name}: at most {MAX_ROLLS} named rolls")
    out, keys = [], set()
    for item in raw:
        if not isinstance(item, dict):
            raise CategoryError(f"{name}: a named roll is an object")
        roll_name = _name(item.get("name"), f"{name}: a named roll")
        roll = str(item.get("roll") or "")
        if not _ROLL_ID.match(roll):
            raise CategoryError(f"{name}: {roll_name} needs one of the dice roller's rolls")
        out.append({"key": _key(item.get("key"), roll_name, keys, "roll"), "name": roll_name, "roll": roll,
                    "add": bool(item.get("add", True))})
    return out


def clean_categories(raw: Any, lists: list[dict]) -> list[dict]:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > MAX_CATEGORIES:
        raise CategoryError(f"Variable categories: at most {MAX_CATEGORIES}")
    known = {item["key"] for item in lists}
    out, keys = [], set()
    for item in raw:
        if not isinstance(item, dict):
            raise CategoryError("A variable category is an object")
        name = _name(item.get("name"), "A variable category")
        kind = item.get("type", "number")
        if kind not in TYPES:
            raise CategoryError(f"{name}: a number or a calculated value")
        if item.get("list") not in known:
            raise CategoryError(f"{name}: pick its list of members")
        label = " ".join(str(item.get("label") or "").split())[:MAX_NAME] or "{member} (" + name + ")"
        if "{member}" not in label:
            raise CategoryError(f"{name}: its variables' name has {{member}} in it (\"{{member}} save\")")
        category = {"key": _key(item.get("key"), name, keys, "category"), "name": name, "list": item["list"], "type": kind,
                    "label": label, "view": list(item.get("view") or ["admins"]), "edit": list(item.get("edit") or ["admins"]),
                    "rolls": _rolls(item.get("rolls"), name)}
        if kind == "number":
            default = item.get("default", 0)
            if isinstance(default, bool) or not isinstance(default, (int, float)):
                raise CategoryError(f"{name}: its starting value is a number")
            category["default"] = default
        else:
            formula = str(item.get("formula") or "").strip()
            if not formula:
                raise CategoryError(f"{name}: write its formula")
            category["formula"], category["edit"] = formula, []
        out.append(category)
    return out


def formula_for(category: dict, member: dict, categories: list[dict]) -> str:
    """A calculated category's formula for one member: `base` and its list's other categories written out."""
    siblings = {c["key"] for c in categories if c["list"] == category["list"]}

    def name(match: re.Match) -> str:
        word = match.group(0)
        if word == BASE:
            if not member["base"]:
                raise CategoryError(f"{category['name']}: {member['name']} has no base variable for the formula's '{BASE}'")
            return member["base"]
        return f"{word}.{member['key']}" if word in siblings else word

    return _NAME.sub(name, category["formula"])


def expand(lists: list[dict], categories: list[dict]) -> list[dict]:
    """The categories' variables, as a kind's shared variables are written (one per category and member)."""
    by_key = {item["key"]: item for item in lists}
    out = []
    for category in categories:
        for member in by_key[category["list"]]["members"]:
            variable: dict[str, Any] = {
                "key": f"{category['key']}.{member['key']}", "name": category["label"].replace("{member}", member["name"]),
                "type": category["type"], "view": category["view"], "edit": category["edit"],
                "of_category": category["key"], "member": member["key"], "rolls": category["rolls"]}
            if category["type"] == "number":
                variable["default"] = category["default"]
            else:
                variable["calc"] = {"op": "formula", "formula": formula_for(category, member, categories)}
            out.append(variable)
    return out
