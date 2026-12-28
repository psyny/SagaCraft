"""Building a character (plan 100): what an archetype brings besides variables, the choices a character makes, and
the check that says what is left to choose and what isn't allowed. Pure rules, no code in templates: a game's rules
are these building blocks, filled in as data.

An archetype (domain/archetypes.py) also has:
    "text": its rules text; "tags": [words]; "cost": points one level of it costs in a points slot;
    "activation": how it's used in play ("Action", "Bonus Action", "Reaction": a label, nothing is enforced);
    "features": [{"level", "name", "text", "activation"}]   what it gives at its levels, as text (a class's features,
                                                            a pick's ranks);
    "requires": [{"kind": "has", "key", "level"} | {"kind": "any", "keys"} | {"kind": "value", "variable",
                  "at_least"}, each with "from_level" (the archetype's level it applies from)];
    "bonuses": [{"variable", "amount": number | {"formula"}, "from_level"}]   added to the character's numbers and
                                                            counters' max (a formula reads `level`, the archetype's,
                                                            and the character's numbers);
    "grants": [{"level", "key", "at"}]                      other archetypes it gives at its levels;
    "slots": [{"key", "name", "text", "level", "mode": "count" | "points", "amount", "by_level": [{"level", "value"}],
               "from": {"categories", "tags", "keys"}, "stack", "upgrade", "max_each", "optional"}]   choices it opens;
    "picture": {"file_id"}                                  a picture of the Saga's, shown where it's chosen and read
                                                            (plan 110; left out when it has none).

The template's `creation`: {"slots": [...the choices every
character makes], "scores": {"variables": [keys], "methods": [{"key", "name", "kind": "array", "values"} |
{"kind": "points", "budget", "min", "max", "costs": {score: cost}} | {"kind": "manual", "min", "max"} |
{"kind": "roll", "dice", "sides", "keep", "add", "sets", "order": "free" | "rolled", "min_total"}]},
"level": {"slots": [keys of those choices: a character's level is its levels in them, added up]} or None}.
A character's build also keeps what the DM's tokens opened (plan 105: `open`, `allowed`, `floor`, `extra`) and its
rolled scores (plan 106: `rolls`): the server's, never taken from a request.

A character's `build`: {"picks": {"<owner>:<slot>": [{"key", "level"}]} (owner "*": the template's own slots),
"scores": {"method", "values": {variable: n}}, "manual": [{"key", "level"}] (archetypes the DM gave by hand),
"baked": {variable: n} (what its bonuses and scores add now: kept by the server)}.

`evaluate` works a build out: the archetypes it gives (stored on the character, as before), its issues (errors: not
allowed; to-dos: still to choose) and each open slot with its options. `bake` moves the bonuses into the
character's values: each variable changes by the difference with what was added before, so values changed by hand
stay (as domain/archetypes.apply_levels does for variables that change by level).
"""
from __future__ import annotations

import copy
import re
from dataclasses import dataclass, field
from typing import Any, Callable

from domain import calculated

ROOT = "*"
MODES = ("count", "points")
SCORE_KINDS = ("array", "points", "manual", "roll")
SESSIONS = ("create", "level", "reset")  # a player's building session (plan 105): what the DM's token opened
REQUIRE_KINDS = ("has", "any", "value")
VALUE_TYPES = ("number", "counter")
MAX_TEXT, MAX_TAGS, MAX_REQUIRES, MAX_BONUSES, MAX_GRANTS, MAX_SLOTS, MAX_FEATURES = 8000, 12, 8, 16, 80, 16, 60
MAX_KEYS, MAX_PICKS, MAX_PATHS, MAX_METHODS, MAX_SCORES = 200, 200, 600, 6, 12
_KEY = re.compile(r"^[a-z][a-z0-9_]{0,59}$")
_TAG = re.compile(r"^[a-z0-9][a-z0-9 _'-]{0,29}$")


class BuildError(ValueError):
    pass


def _int(value: Any, low: int, high: int, label: str, default: int | None = None) -> int:
    if value is None and default is not None:
        return default
    if isinstance(value, bool) or not isinstance(value, (int, float)) or int(value) != value or not low <= value <= high:
        raise BuildError(f"{label}: a whole number from {low} to {high}")
    return int(value)


def _number(value: Any, label: str, low: float = -100000, high: float = 100000) -> float | int:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
        raise BuildError(f"{label}: a number")
    return value


def _list(raw: Any, limit: int, label: str) -> list:
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) > limit:
        raise BuildError(f"{label}: a list of at most {limit}")
    return raw


def _keys(raw: Any, label: str) -> list[str]:
    out: list[str] = []
    for key in _list(raw, MAX_KEYS, label):
        if not isinstance(key, str) or not _KEY.match(key):
            raise BuildError(f"{label}: archetype keys")
        if key not in out:
            out.append(key)
    return out


def clean_tags(raw: Any, label: str = "tags") -> list[str]:
    out: list[str] = []
    for tag in _list(raw, MAX_TAGS, label):
        text = re.sub(r"\s+", " ", str(tag or "")).strip().lower()[:30]
        if not text:
            continue
        if not _TAG.match(text):
            raise BuildError(f"{label}: short words (letters, numbers, spaces)")
        if text not in out:
            out.append(text)
    return out


def _slug(name: str, taken: set[str], fallback: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:40] or fallback
    if base[0].isdigit():
        base = f"{fallback}_{base}"
    key, n = base, 2
    while key in taken:
        key, n = f"{base}_{n}", n + 1
    return key


def _amount(raw: Any, label: str) -> Any:
    """A bonus's amount: a number, or a formula (no dice: a value worked out must stay the same)."""
    if isinstance(raw, dict) and "formula" in raw:
        formula = str(raw.get("formula") or "").strip()
        try:
            calculated.names_in(formula)
        except calculated.CalcError as exc:
            raise BuildError(f"{label}: {exc}") from None
        return {"formula": formula}
    return _number(raw, label)


def clean_slot(raw: Any, label: str, max_level: int, taken: set[str]) -> dict:
    """A slot (a choice an archetype or the template opens), checked on its own; its links are checked by
    `check_links`."""
    if not isinstance(raw, dict):
        raise BuildError(f"{label}: a choice is an object")
    name = str(raw.get("name") or "").strip()[:60]
    if not name:
        raise BuildError(f"{label}: a choice needs a name")
    key = str(raw.get("key") or _slug(name, taken, "choice"))
    if not _KEY.match(key) or key in taken:
        raise BuildError(f"{label}: the choice {name!r} needs a key of its own")
    taken.add(key)
    mode = raw.get("mode", "count")
    if mode not in MODES:
        raise BuildError(f"{label}: {name}: it counts picks or spends points")
    level = _int(raw.get("level"), 1, max_level, f"{label}: {name}: its level", 1)
    by_level = []
    for item in _list(raw.get("by_level"), max_level, f"{label}: {name}: by level"):
        at = _int((item or {}).get("level") if isinstance(item, dict) else None, level + 1, max_level,
                  f"{label}: {name}: a change's level (after {level})")
        if any(x["level"] == at for x in by_level):
            raise BuildError(f"{label}: {name}: level {at} is there twice")
        by_level.append({"level": at, "value": _number(item.get("value"), f"{label}: {name}: how many at level {at}", 0, 1000)})
    source = raw.get("from") if isinstance(raw.get("from"), dict) else {}
    # The categories it picks from (a file may name one as "category")
    categories = source.get("categories") if source.get("categories") is not None else (
        [source["category"]] if source.get("category") is not None else [])
    if not isinstance(categories, list) or len(categories) > 12 or any(not isinstance(c, str) or not _KEY.match(c) for c in categories):
        raise BuildError(f"{label}: {name}: its categories")
    categories = list(dict.fromkeys(categories))
    keys = _keys(source.get("keys"), f"{label}: {name}")
    if not categories and not keys:
        raise BuildError(f"{label}: {name}: say what it picks from (categories, or archetypes)")
    max_each = raw.get("max_each")
    return {"key": key, "name": name, "text": str(raw.get("text") or "").strip()[:1000], "level": level, "mode": mode,
            "amount": _number(raw.get("amount", 1), f"{label}: {name}: how many", 0, 1000),
            "by_level": sorted(by_level, key=lambda x: x["level"]),
            "from": {"categories": categories, "tags": clean_tags(source.get("tags"), f"{label}: {name}: tags"), "keys": keys},
            "stack": bool(raw.get("stack", False)), "upgrade": bool(raw.get("upgrade", False)),
            "max_each": None if max_each is None else _int(max_each, 1, 30, f"{label}: {name}: at most of each"),
            "optional": bool(raw.get("optional", False))}


def clean_picture(raw: Any) -> dict | None:
    """A template's picture (plan 110): {"file_id"}, one of the Saga's uploads (the service checks whose it is).
    Anything else is no picture: a template file's {"art": key} becomes a file when the file is imported."""
    if isinstance(raw, dict) and isinstance(raw.get("file_id"), int) and not isinstance(raw.get("file_id"), bool):
        return {"file_id": raw["file_id"]}
    return None


def clean_archetype(raw: dict, name: str, max_level: int) -> dict:
    """An archetype's building rules, checked on their own (`check_links` checks what they point to)."""
    label = name
    cost = _number(raw.get("cost", 1), f"{label}: cost", 0, 1000)
    requires = []
    for line in _list(raw.get("requires"), MAX_REQUIRES, f"{label}: requirements"):
        if not isinstance(line, dict) or line.get("kind") not in REQUIRE_KINDS:
            raise BuildError(f"{label}: a requirement is one of {list(REQUIRE_KINDS)}")
        out: dict[str, Any] = {"kind": line["kind"], "from_level": _int(line.get("from_level"), 1, max_level, f"{label}: a requirement's level", 1)}
        if line["kind"] == "has":
            keys = _keys([line.get("key")], f"{label}: a requirement")
            out |= {"key": keys[0], "level": _int(line.get("level"), 1, 30, f"{label}: a requirement's level", 1)}
        elif line["kind"] == "any":
            out["keys"] = _keys(line.get("keys"), f"{label}: a requirement")
            if not out["keys"]:
                raise BuildError(f"{label}: 'any of' needs its archetypes")
        else:
            variable = str(line.get("variable") or "")
            if not variable:
                raise BuildError(f"{label}: a requirement needs its variable")
            out |= {"variable": variable, "at_least": _number(line.get("at_least", 1), f"{label}: at least")}
        requires.append(out)
    bonuses = []
    for line in _list(raw.get("bonuses"), MAX_BONUSES, f"{label}: bonuses"):
        if not isinstance(line, dict) or not str(line.get("variable") or ""):
            raise BuildError(f"{label}: a bonus names its variable")
        bonuses.append({"variable": str(line["variable"]), "amount": _amount(line.get("amount", 1), f"{label}: a bonus"),
                        "from_level": _int(line.get("from_level"), 1, max_level, f"{label}: a bonus's level", 1)})
    grants = []
    for line in _list(raw.get("grants"), MAX_GRANTS, f"{label}: what it gives"):
        if not isinstance(line, dict):
            raise BuildError(f"{label}: what it gives: objects")
        keys = _keys([line.get("key")], f"{label}: what it gives")
        grants.append({"level": _int(line.get("level"), 1, max_level, f"{label}: what it gives: its level", 1), "key": keys[0],
                       "at": _int(line.get("at"), 1, 30, f"{label}: what it gives: at level", 1)})
    taken: set[str] = set()
    slots = [clean_slot(s, label, max_level, taken) for s in _list(raw.get("slots"), MAX_SLOTS, f"{label}: choices")]
    features = []
    for line in _list(raw.get("features"), MAX_FEATURES, f"{label}: features"):
        if not isinstance(line, dict) or not str(line.get("name") or "").strip():
            raise BuildError(f"{label}: a feature needs a name")
        features.append({"level": _int(line.get("level"), 1, max_level, f"{label}: a feature's level", 1),
                         "name": str(line["name"]).strip()[:80], "text": str(line.get("text") or "").strip()[:MAX_TEXT],
                         "activation": str(line.get("activation") or "").strip()[:30]})
    return {"text": str(raw.get("text") or "").strip()[:MAX_TEXT], "tags": clean_tags(raw.get("tags"), f"{label}: tags"),
            "cost": cost, "activation": str(raw.get("activation") or "").strip()[:30], "requires": requires,
            "bonuses": bonuses, "grants": grants, "slots": slots,
            "features": sorted(features, key=lambda f: f["level"]), "picture": clean_picture(raw.get("picture"))}


def _check_slot(slot: dict, label: str, categories: set[str], archetypes: dict) -> None:
    source = slot["from"]
    for category in source["categories"]:
        if category not in categories:
            raise BuildError(f"{label}: {slot['name']}: unknown category {category!r}")
    for key in source["keys"]:
        if key not in archetypes:
            raise BuildError(f"{label}: {slot['name']}: unknown archetype {key!r}")


def check_links(categories: list[dict], archetypes: dict, variables: dict[str, str]) -> None:
    """What archetypes' rules point to: other archetypes, categories, and characters' numbers and counters
    (`variables`: {key: type})."""
    known = {c["key"] for c in categories}
    numbers = {k for k, t in variables.items() if t in VALUE_TYPES}
    for found in archetypes.values():
        label = found.name
        for line in found.requires:
            for key in ([line["key"]] if line["kind"] == "has" else line.get("keys", [])):
                if key not in archetypes:
                    raise BuildError(f"{label}: it requires an unknown archetype {key!r}")
            if line["kind"] == "value" and line["variable"] not in numbers:
                raise BuildError(f"{label}: it requires '{line['variable']}', which isn't a number or counter of characters")
        for line in found.bonuses:
            if line["variable"] not in numbers:
                raise BuildError(f"{label}: '{line['variable']}' isn't a number or counter of characters")
            if isinstance(line["amount"], dict):
                unknown = sorted(calculated.names_in(line["amount"]["formula"]) - numbers - {"level"})
                if unknown:
                    raise BuildError(f"{label}: '{unknown[0]}' isn't a number of characters (or 'level')")
        for line in found.grants:
            if line["key"] not in archetypes or line["key"] == found.key:
                raise BuildError(f"{label}: it gives an unknown archetype {line['key']!r}")
            if line["at"] > archetypes[line["key"]].max_level:
                raise BuildError(f"{label}: {archetypes[line['key']].name} has no level {line['at']}")
        for slot in found.slots:
            _check_slot(slot, label, known, archetypes)


# No creation: a character type the template doesn't build (plan 113), or a template without one
NO_CREATION: dict = {"slots": [], "scores": None, "level": None, "types": None}


def clean_creation(raw: Any, categories: list[dict], archetypes: dict, variables: dict[str, str],
                   types: list[str] | None = None) -> dict:
    """The template's `creation`: the choices every character makes and how ability scores are generated; `types`
    (plan 113): the character types built this way (None: every type; `types` given: the template's character
    types, to check them against)."""
    if raw is None:
        return dict(NO_CREATION)
    if not isinstance(raw, dict):
        raise BuildError("creation: an object")
    taken: set[str] = set()
    slots = [clean_slot(s, "Creation", 1, taken) for s in _list(raw.get("slots"), MAX_SLOTS, "Creation: choices")]
    known = {c["key"] for c in categories}
    for slot in slots:
        _check_slot(slot, "Creation", known, archetypes)
    scores = None
    if raw.get("scores"):
        given = raw["scores"]
        if not isinstance(given, dict):
            raise BuildError("Creation: scores: an object")
        keys = [str(v) for v in _list(given.get("variables"), MAX_SCORES, "Creation: scores")]
        if not keys or len(set(keys)) != len(keys) or any(variables.get(k) != "number" for k in keys):
            raise BuildError("Creation: scores are numbers of characters, each once")
        methods = []
        for m in _list(given.get("methods"), MAX_METHODS, "Creation: score methods"):
            if not isinstance(m, dict) or m.get("kind") not in SCORE_KINDS:
                raise BuildError(f"Creation: a score method is one of {list(SCORE_KINDS)}")
            name = str(m.get("name") or "").strip()[:40] or {"array": "Standard array", "points": "Point buy", "manual": "By hand",
                                                             "roll": "Rolled"}[m["kind"]]
            key = str(m.get("key") or _slug(name, {x["key"] for x in methods}, "method"))
            if not _KEY.match(key) or any(x["key"] == key for x in methods):
                raise BuildError("Creation: each score method needs a key of its own")
            method: dict[str, Any] = {"key": key, "name": name, "kind": m["kind"], "text": str(m.get("text") or "").strip()[:500]}
            if m["kind"] == "roll":
                # Plan 106: each score is `dice` dice of `sides`, the `keep` highest kept, plus `add`; the player
                # rolls `sets` sets (the server's dice) and takes one, placed freely or in the order rolled
                method["dice"] = _int(m.get("dice"), 1, 20, f"Creation: {name}: dice", 4)
                method["sides"] = _int(m.get("sides"), 2, 100, f"Creation: {name}: sides", 6)
                method["keep"] = _int(m.get("keep"), 1, method["dice"], f"Creation: {name}: dice kept", min(3, method["dice"]))
                method["add"] = _int(m.get("add"), -100, 100, f"Creation: {name}: added", 0)
                method["sets"] = _int(m.get("sets"), 1, 10, f"Creation: {name}: sets", 1)
                method["order"] = "rolled" if m.get("order") == "rolled" else "free"
                floor = m.get("min_total")
                method["min_total"] = None if floor is None else _int(floor, 0, 10000, f"Creation: {name}: lowest total")
            elif m["kind"] == "array":
                values = [_number(v, "Creation: an array's scores", -100, 1000) for v in _list(m.get("values"), MAX_SCORES, "Creation: an array")]
                if len(values) != len(keys):
                    raise BuildError(f"Creation: {name}: one score for each of the {len(keys)} variables")
                method["values"] = values
            else:
                method["min"] = _number(m.get("min", 1), f"Creation: {name}: lowest", -100, 1000)
                method["max"] = _number(m.get("max", 20), f"Creation: {name}: highest", -100, 1000)
                if method["min"] > method["max"]:
                    raise BuildError(f"Creation: {name}: its lowest is above its highest")
                if m["kind"] == "points":
                    method["budget"] = _number(m.get("budget", 0), f"Creation: {name}: points", 0, 10000)
                    costs = m.get("costs")
                    if not isinstance(costs, dict) or not costs:
                        raise BuildError(f"Creation: {name}: what each score costs")
                    method["costs"] = {}
                    for score, cost in costs.items():
                        try:
                            at = int(score)
                        except (TypeError, ValueError):
                            raise BuildError(f"Creation: {name}: costs are by score") from None
                        method["costs"][str(at)] = _number(cost, f"Creation: {name}: a cost", 0, 10000)
            methods.append(method)
        if not methods:
            raise BuildError("Creation: scores need at least one method")
        # `base`: what the variables hold before (their default: 10 for D&D's abilities): a generated score takes its place
        scores = {"variables": keys, "base": _number(given.get("base", 0), "Creation: scores: their base"), "methods": methods}
    # Plan 105: what a character's level is: the levels of its picks in these choices (a class), summed
    level = None
    if raw.get("level"):
        named = raw["level"].get("slots") if isinstance(raw["level"], dict) else None
        if not isinstance(named, list) or not named or any(k not in taken for k in named):
            raise BuildError("Creation: a character's level is counted in choices of the creation")
        level = {"slots": list(dict.fromkeys(named))}
    built = None
    if raw.get("types") is not None:
        built = raw["types"]
        if not isinstance(built, list) or not built or any(not isinstance(k, str) or (types is not None and k not in types) for k in built):
            raise BuildError("Creation: the types built this way are character types of the template, at least one")
        built = list(dict.fromkeys(built))
        if types is not None and set(built) == set(types):
            built = None  # every type
    return {"slots": slots, "scores": scores, "level": level, "types": built}


# -- a character's build ---------------------------------------------------------------------------------------------


# What the server keeps in a build, never taken from a request: what it added (`baked`), the level its players may
# build to (`allowed`), their open building session (`open`: one of SESSIONS) and what they can't undo in it
# (`floor`: the picks it started with), points the DM gave on top of a choice's (`extra`), its rolled score sets
# (`rolls`), its theme (`theme`: a request's, kept as given)
KEPT = ("allowed", "open", "floor", "extra", "rolls")


def clean_build(raw: Any, baked: dict | None = None, kept: dict | None = None, trusted: bool = False) -> dict:
    """A character's build as stored: its shape checked (what it picks is checked by `evaluate`). `baked` and
    `kept` (the stored build: its KEPT fields) are the server's: never taken from a request, but the rolled scores
    the server made for the DM (`trusted`: a character not saved yet)."""
    raw = raw if isinstance(raw, dict) else {}
    picks: dict[str, list[dict]] = {}
    given = raw.get("picks") if isinstance(raw.get("picks"), dict) else {}
    if len(given) > MAX_PATHS:
        raise BuildError("Too many choices")
    for path, items in given.items():
        if not isinstance(path, str) or len(path) > 130 or ":" not in path:
            raise BuildError("A choice's path is owner:choice")
        out: list[dict] = []
        for item in _list(items, MAX_PICKS, "Picks"):
            if not isinstance(item, dict) or not isinstance(item.get("key"), str):
                raise BuildError("A pick names its archetype")
            level = _int(item.get("level"), 1, 30, "A pick's level", 1)
            if any(x["key"] == item["key"] for x in out):
                raise BuildError(f"{item['key']} is picked twice in the same choice")
            out.append({"key": item["key"], "level": level})
        if out:
            picks[path] = out
    scores = None
    if isinstance(raw.get("scores"), dict) and raw["scores"].get("method"):
        values = raw["scores"].get("values") if isinstance(raw["scores"].get("values"), dict) else {}
        scores = {"method": str(raw["scores"]["method"])[:60],
                  "values": {str(k)[:60]: _number(v, "A score", -100, 1000) for k, v in list(values.items())[:MAX_SCORES] if v is not None}}
        if raw["scores"].get("set") is not None:  # a rolled method: which of its sets
            scores["set"] = _int(raw["scores"]["set"], 0, 9, "A set of rolled scores")
    manual = []
    for item in _list(raw.get("manual"), MAX_PICKS, "Archetypes by hand"):
        if not isinstance(item, dict) or not isinstance(item.get("key"), str):
            raise BuildError("An archetype by hand names its archetype")
        if any(x["key"] == item["key"] for x in manual):
            raise BuildError(f"{item['key']} is there twice")
        manual.append({"key": item["key"], "level": _int(item.get("level"), 1, 30, "Its level", 1)})
    out_build: dict[str, Any] = {"picks": picks, "scores": scores, "manual": manual, "baked": dict(baked or {})}
    theme = raw.get("theme")
    if isinstance(theme, str) and theme and len(theme) <= 60:
        out_build["theme"] = theme
    for field_key in KEPT:
        if (kept or {}).get(field_key) is not None:
            out_build[field_key] = copy.deepcopy(kept[field_key])
    if trusted and isinstance(raw.get("rolls"), dict):
        out_build["rolls"] = _clean_rolls(raw["rolls"])
    return out_build


def _clean_rolls(raw: dict) -> dict:
    sets = []
    for scores in _list(raw.get("sets"), 10, "Rolled sets"):
        out = []
        for score in _list(scores, MAX_SCORES, "A rolled set"):
            if not isinstance(score, dict):
                raise BuildError("A rolled score has its dice")
            dice = [_int(d, 1, 1000, "A die") for d in _list(score.get("dice"), 20, "A score's dice")]
            kept_dice = [_int(d, 1, 1000, "A die") for d in _list(score.get("kept"), 20, "A score's dice")]
            out.append({"dice": dice, "kept": kept_dice, "total": _int(score.get("total"), -1000, 100000, "A rolled score")})
        sets.append(out)
    return {"method": str(raw.get("method") or "")[:60], "sets": sets}


def is_empty(build: dict | None) -> bool:
    return not build or not (build.get("picks") or build.get("scores") or build.get("manual") or build.get("baked")
                             or build.get("theme") or any(build.get(k) is not None for k in KEPT))


def total_level(creation: dict, build: dict | None) -> int | None:
    """A character's level, as the template counts it (None: the template doesn't say)."""
    rule = creation.get("level")
    if not rule:
        return None
    picks = (build or {}).get("picks") or {}
    return sum(p.get("level", 1) for slot in rule["slots"] for p in picks.get(f"{ROOT}:{slot}") or [])


def session_problem(creation: dict, build: dict) -> str | None:
    """Why a player's build isn't allowed by what the DM gave (plan 105), or None: no session open, a level past the
    one allowed, or something taken back that it had before a level-up (only a reset undoes choices)."""
    kind = build.get("open")
    if kind not in SESSIONS:
        return "This character is locked: its choices change with a token from the DM"
    level, top = total_level(creation, build), build.get("allowed")
    if level is not None and top is not None and level > top:
        return f"It can be built to level {top}"
    if kind == "level":
        now = build.get("picks") or {}
        for path, before in (build.get("floor") or {}).items():
            mine = {p["key"]: p["level"] for p in now.get(path) or []}
            for pick in before:
                if mine.get(pick["key"], 0) < pick.get("level", 1):
                    return "A level-up adds to its choices: what it chose before stays (a reset token changes those)"
    return None


def roll_sets(method: dict, count: int, rng: Any = None) -> list[list[dict]]:
    """Plan 106: a rolled method's sets, each a score per variable: {"dice": [...], "kept": [...], "total"}. A set
    under the method's lowest total is rolled again."""
    import random

    rand = rng or random.SystemRandom()

    def one() -> dict:
        dice = [rand.randint(1, method["sides"]) for _ in range(method["dice"])]
        kept = sorted(dice, reverse=True)[:method["keep"]]
        return {"dice": dice, "kept": kept, "total": sum(kept) + method["add"]}

    sets = []
    for _ in range(method["sets"]):
        for _attempt in range(200):
            scores = [one() for _ in range(count)]
            if method.get("min_total") is None or sum(s["total"] for s in scores) >= method["min_total"]:
                break
        sets.append(scores)
    return sets


def budget_of(slot: dict, level: int) -> float:
    """How many picks (or points) a slot gives at its owner's level."""
    value = slot["amount"]
    for change in slot.get("by_level") or []:
        if change["level"] <= level:
            value = change["value"]
    return value


def allowed(slot: dict, archetype: Any) -> bool:
    """Is this archetype one of a slot's options?"""
    source = slot["from"]
    if source["keys"]:
        return archetype.key in source["keys"]
    if archetype.category not in source["categories"]:
        return False
    return not source["tags"] or bool(set(source["tags"]) & set(archetype.tags))


@dataclass
class Result:
    archetypes: list[dict] = field(default_factory=list)  # [{"key", "level"}], in the template's order
    issues: list[dict] = field(default_factory=list)  # [{"level": "error" | "todo", "path", "key", "text"}]
    slots: list[dict] = field(default_factory=list)  # the open slots, with their options
    values: dict = field(default_factory=dict)  # the character's values with its bonuses
    baked: dict = field(default_factory=dict)  # what its bonuses and scores add, by variable
    scores: dict | None = None  # the scores' state: {"method", "spent", "budget", "left"}

    @property
    def legal(self) -> bool:
        return not self.issues

    def to_dict(self) -> dict:
        return {"archetypes": self.archetypes, "issues": self.issues, "slots": self.slots, "scores": self.scores,
                "legal": self.legal}


def _n(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else str(round(value, 2))


def _levels(archetypes: dict, creation: dict, build: dict) -> tuple[dict[str, int], dict[str, list[str]], list[tuple]]:
    """A build's archetypes with their levels, where each comes from (slot paths, "manual", "grant") and the open
    slots [(path, owner, owner level, slot)]. Slots open with their owner's level, so it's worked out in rounds."""
    picks = build.get("picks") or {}
    manual = {m["key"]: m["level"] for m in build.get("manual") or [] if m["key"] in archetypes}
    levels: dict[str, int] = dict(manual)
    sources: dict[str, list[str]] = {}
    active: list[tuple] = []
    for _ in range(10):
        active = [(f"{ROOT}:{s['key']}", None, 1, s) for s in creation.get("slots") or []]
        for key, level in levels.items():
            active += [(f"{key}:{s['key']}", key, level, s) for s in archetypes[key].slots if s["level"] <= level]
        new: dict[str, int] = dict(manual)
        sources = {key: ["manual"] for key in manual}
        for path, _owner, _level, _slot in active:
            for pick in picks.get(path) or []:
                if pick["key"] in archetypes:
                    new[pick["key"]] = new.get(pick["key"], 0) + pick["level"]
                    sources.setdefault(pick["key"], []).append(path)
        changed = True
        while changed:
            changed = False
            for key in list(new):
                reach = min(new[key], archetypes[key].max_level)
                for grant in archetypes[key].grants:
                    if grant["level"] <= reach and new.get(grant["key"], 0) < grant["at"]:
                        new[grant["key"]] = grant["at"]
                        changed = True
                    if grant["level"] <= reach and "grant" not in sources.setdefault(grant["key"], []):
                        sources[grant["key"]].append("grant")
        if new == levels:
            break
        levels = new
    return levels, sources, active


def _unmet(archetypes: dict, found: Any, level: int, levels: dict[str, int], values: dict,
           names: dict[str, str] | None = None) -> str | None:
    """The first requirement an archetype at a level doesn't meet, in words."""
    for line in found.requires:
        if line["from_level"] > level:
            continue
        if line["kind"] == "has":
            if levels.get(line["key"], 0) < line["level"]:
                other = archetypes[line["key"]]
                return f"needs {other.name}{' ' + str(line['level']) if line['level'] > 1 else ''}"
        elif line["kind"] == "any":
            if not any(levels.get(k, 0) >= 1 for k in line["keys"]):
                return "needs one of " + ", ".join(archetypes[k].name for k in line["keys"] if k in archetypes)
        else:
            have = calculated.number(values.get(line["variable"])) or 0
            if have < line["at_least"]:
                return f"needs {(names or {}).get(line['variable'], line['variable'])} {_n(line['at_least'])}"
    return None


def bonuses_of(archetypes: dict, levels: dict[str, int], values: dict) -> dict[str, float]:
    """What a character's archetypes add to its variables, from these values."""
    sums: dict[str, float] = {}
    for key, level in levels.items():
        found = archetypes.get(key)
        if found is None:
            continue
        for line in found.bonuses:
            if line["from_level"] > level:
                continue
            amount = line["amount"]
            if isinstance(amount, dict):
                amount = calculated.evaluate(amount["formula"], {**values, "level": level}) or 0
            sums[line["variable"]] = sums.get(line["variable"], 0) + float(amount)
    return sums


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def unbake(values: dict, baked: dict | None) -> dict:
    """The values without what the build added (`baked`): a number less so much, a counter's maximum (its current is
    settled at the end: `settle`). Whatever the variables' types now: a variable that left with its archetype is
    taken back too, so its bonus isn't added twice when it returns."""
    out = dict(values)
    for key, amount in (baked or {}).items():
        if not _is_number(amount) or not amount:
            continue
        raw = out.get(key)
        if isinstance(raw, dict) and "max" in raw:
            out[key] = {**raw, "max": calculated.tidy((raw.get("max") or 0) - amount)}
        elif _is_number(raw):
            out[key] = calculated.tidy(raw - amount)
    return out


def settle(original: dict, values: dict) -> dict:
    """Counters' current values after a build was worked out again: each moved as much as its maximum did since
    `original` (what was spent stays spent), within its bounds."""
    out = dict(values)
    for key, value in values.items():
        was = original.get(key)
        if not (isinstance(value, dict) and "max" in value and isinstance(was, dict) and _is_number(was.get("max"))):
            continue
        top, low = value.get("max") or 0, value.get("min") or 0
        current = (was.get("current") or 0) + (top - was["max"])
        out[key] = {**value, "current": max(low, min(top, calculated.tidy(current)))}
    return out


def bake(archetypes: dict, levels: dict[str, int], scores: dict | None, values: dict, types: dict[str, str],
         baked: dict | None) -> tuple[dict, dict]:
    """The character's values with what its archetypes' bonuses and its generated scores add now, in place of what
    they added before (`baked`). Returns (the values, what's added now). A bonus's formula may read a variable
    another bonus changes (Hit Points from Constitution): worked out in rounds until nothing moves."""
    before = {k: float(v) for k, v in (baked or {}).items() if isinstance(v, (int, float)) and not isinstance(v, bool)}
    allocated = {k: float(v) for k, v in ((scores or {}).get("values") or {}).items()}
    out = dict(values)
    now: dict[str, float] | None = None
    for _ in range(6):
        sums = bonuses_of(archetypes, levels, out)
        for key, amount in allocated.items():
            sums[key] = sums.get(key, 0) + amount
        sums = {k: v for k, v in sums.items() if types.get(k) in VALUE_TYPES}
        if sums == now:
            break
        now = sums
        out = dict(values)
        for key in set(before) | set(sums):
            kind = types.get(key)
            if kind not in VALUE_TYPES:
                continue
            delta = now.get(key, 0) - before.get(key, 0)
            if not delta:
                continue
            raw = values.get(key)
            if kind == "counter":
                counter = dict(raw) if isinstance(raw, dict) else {"current": 0, "max": 0}
                top = max(0, calculated.tidy((counter.get("max") or 0) + delta))
                low = counter.get("min") or 0
                counter["max"] = top
                counter["current"] = max(low, min(top, calculated.tidy((counter.get("current") or 0) + delta)))
                out[key] = counter
            else:
                base = raw if isinstance(raw, (int, float)) and not isinstance(raw, bool) else 0
                out[key] = calculated.tidy(base + delta)
    return out, {k: calculated.tidy(v) for k, v in (now or {}).items() if v}


def _check_scores(creation: dict, build: dict, names: dict[str, str]) -> tuple[list[dict], dict | None, dict | None]:
    """A build's generated scores: (issues, the scores to add: None when none are generated, their state)."""
    rules = creation.get("scores")
    if not rules:
        return [], None, None
    chosen = build.get("scores")
    path = f"{ROOT}:scores"
    if not chosen:
        return [{"level": "todo", "path": path, "key": None, "text": "Generate its scores"}], None, None
    method = next((m for m in rules["methods"] if m["key"] == chosen["method"]), None)
    if method is None:
        return [{"level": "error", "path": path, "key": None, "text": "Unknown way to generate scores"}], None, None
    values = {k: chosen["values"].get(k) for k in rules["variables"]}
    missing = [k for k, v in values.items() if v is None]
    issues: list[dict] = []
    state: dict[str, Any] = {"method": method["key"]}
    given = {k: v for k, v in values.items() if v is not None}
    if method["kind"] == "roll":
        rolls = build.get("rolls") or {}
        sets = rolls.get("sets") if rolls.get("method") == method["key"] else None
        state["sets"] = sets
        state["set"] = chosen.get("set")
        if not sets:
            return [{"level": "todo", "path": path, "key": None, "text": "Roll its scores"}], None, state
        if chosen.get("set") is None or chosen["set"] >= len(sets):
            return [{"level": "todo", "path": path, "key": None, "text": "Pick one of the rolled sets"}], None, state
        totals = [s["total"] for s in sets[chosen["set"]]]
        if method["order"] == "rolled":
            given = dict(zip(rules["variables"], totals))  # as they fell
            missing = []
            state["placed"] = given
        else:
            pool = list(totals)
            for key, value in given.items():
                if value in pool:
                    pool.remove(value)
                else:
                    issues.append({"level": "error", "path": path, "key": key, "text": f"{names.get(key, key)}: {_n(value)} isn't one of the scores left"})
            state["left"] = pool
    elif method["kind"] == "array":
        pool = list(method["values"])
        for key, value in given.items():
            if value in pool:
                pool.remove(value)
            else:
                issues.append({"level": "error", "path": path, "key": key, "text": f"{names.get(key, key)}: {_n(value)} isn't one of the scores left"})
        state["left"] = pool
    else:
        for key, value in given.items():
            if not method["min"] <= value <= method["max"]:
                issues.append({"level": "error", "path": path, "key": key,
                               "text": f"{names.get(key, key)}: from {_n(method['min'])} to {_n(method['max'])}"})
        if method["kind"] == "points":
            spent = 0.0
            for key, value in given.items():
                cost = method["costs"].get(str(int(value))) if float(value).is_integer() else None
                if cost is None:
                    issues.append({"level": "error", "path": path, "key": key, "text": f"{names.get(key, key)}: {_n(value)} can't be bought"})
                else:
                    spent += cost
            state |= {"spent": spent, "budget": method["budget"]}
            if spent > method["budget"]:
                issues.append({"level": "error", "path": path, "key": None,
                               "text": f"Scores: {_n(spent)} points spent of {_n(method['budget'])}"})
            elif spent < method["budget"] and not missing:
                issues.append({"level": "todo", "path": path, "key": None,
                               "text": f"Scores: {_n(method['budget'] - spent)} points left"})
    if missing:
        issues.append({"level": "todo", "path": path, "key": None,
                       "text": "Scores still to set: " + ", ".join(names.get(k, k) for k in missing)})
    return issues, score_amounts(creation, {"values": given}), state


def score_amounts(creation: dict, scores: dict | None) -> dict | None:
    """What a build's generated scores add to their variables: each score, less what the variable starts with."""
    rules = creation.get("scores")
    if not rules or not scores:
        return None
    base = rules.get("base") or 0
    return {"values": {k: v - base for k, v in (scores.get("values") or {}).items()
                       if k in rules["variables"] and isinstance(v, (int, float)) and not isinstance(v, bool)}}


def evaluate(archetypes: dict, creation: dict, build: dict | None,
             state: Callable[[list[dict]], tuple[dict, dict[str, str]]], names: dict[str, str] | None = None) -> Result:
    """A build worked out. `archetypes`: the template's ({key: ArchetypeDef}); `state(its archetypes)`: the
    character's values and its variables' types once it has them (the variables they give included); `names`:
    variables' names, for the issues' words."""
    names = names or {}
    build = build or {"picks": {}, "scores": None, "manual": [], "baked": {}}
    result = Result()
    levels, sources, active = _levels(archetypes, creation, build)
    picks = build.get("picks") or {}
    issues: list[dict] = []

    def issue(level: str, path: str | None, key: str | None, text: str) -> None:
        issues.append({"level": level, "path": path, "key": key, "text": text})

    for m in build.get("manual") or []:
        if m["key"] not in archetypes:
            issue("error", "manual", m["key"], f"Unknown archetype {m['key']!r}")
    # Levels past what an archetype has
    for key, level in list(levels.items()):
        top = archetypes[key].max_level
        if level > top:
            issue("error", next((s for s in sources.get(key, []) if ":" in s), None), key,
                  f"{archetypes[key].name}: {level} levels taken, it has {top}")
            levels[key] = top
    score_issues, scores, result.scores = _check_scores(creation, build, names)
    issues += score_issues
    order = {key: i for i, key in enumerate(archetypes)}
    result.archetypes = [{"key": key, "level": level} for key, level in sorted(levels.items(), key=lambda kv: order[kv[0]])]
    values, types = state(result.archetypes)
    result.values, result.baked = bake(archetypes, levels, scores, values, types, build.get("baked"))
    # Requirements of everything picked or given by hand (what an archetype gives comes with it)
    for key, level in levels.items():
        if sources.get(key) == ["grant"]:
            continue
        why = _unmet(archetypes, archetypes[key], level, levels, result.values, names)
        if why:
            issue("error", next((s for s in sources.get(key, []) if ":" in s), None), key, f"{archetypes[key].name} {why}")
    # Choices that raise what the character already has aren't where it has it from
    upgrades = {path for path, _owner, _level, slot in active if slot["upgrade"]}
    # ...and choices that stack add to it (a Dominion's first rank free, more ranks bought with points)
    adding = upgrades | {path for path, _owner, _level, slot in active if slot["stack"]}
    for path, owner, owner_level, slot in active:
        mine = picks.get(path) or []
        budget = budget_of(slot, owner_level) + ((build.get("extra") or {}).get(path) or 0)  # (points the DM gave)
        owner_name = archetypes[owner].name if owner else None
        label = f"{owner_name}: {slot['name']}" if owner_name else slot["name"]
        spent = 0.0
        for pick in mine:
            found = archetypes.get(pick["key"])
            if found is None:
                issue("error", path, pick["key"], f"{label}: unknown archetype {pick['key']!r}")
                continue
            # Points pay for every level; a counted pick is one pick whatever its level (a class and its levels)
            spent += pick["level"] * found.cost if slot["mode"] == "points" else 1
            if not allowed(slot, found):
                issue("error", path, found.key, f"{label}: {found.name} isn't one of its options")
            top = min(slot["max_each"] or found.max_level, found.max_level)
            if pick["level"] > top:
                issue("error", path, found.key, f"{label}: {found.name} at most {top} time{'s' if top > 1 else ''} here")
            others = [s for s in sources.get(found.key, []) if s != path and s not in upgrades]
            if slot["upgrade"] and not others:
                issue("error", path, found.key, f"{label}: {found.name} isn't something it already has")
            elif not slot["stack"] and not slot["upgrade"] and [s for s in others if s not in adding]:
                issue("error", path, found.key, f"{label}: it already has {found.name}")
        unit = "point" if slot["mode"] == "points" else "pick"
        if spent > budget:
            issue("error", path, None, f"{label}: {_n(spent)} {unit}s used of {_n(budget)}")
        elif spent < budget and not slot["optional"]:
            left = budget - spent
            issue("todo", path, None, f"{label}: {_n(left)} {unit}{'' if left == 1 else 's'} left")
        options = []
        taken = {p["key"]: p["level"] for p in mine}
        for found in archetypes.values():
            if not allowed(slot, found):
                continue
            have = taken.get(found.key, 0)
            others = [s for s in sources.get(found.key, []) if s != path and s not in upgrades]
            top = min(slot["max_each"] or found.max_level, found.max_level)
            blocked = None
            if slot["upgrade"] and not others:
                blocked = "not something it has"
            elif not slot["stack"] and not slot["upgrade"] and [s for s in others if s not in adding]:
                blocked = "already has it"
            elif have >= top or levels.get(found.key, 0) >= found.max_level and not have:
                blocked = "at its most" if have else "already at its most"
            else:
                next_level = levels.get(found.key, 0) + 1 if (slot["stack"] or slot["upgrade"]) else have + 1
                blocked = _unmet(archetypes, found, next_level, levels, result.values, names)
            options.append({"key": found.key, "level": have, "max": top, "blocked": blocked,
                            "cost": found.cost if slot["mode"] == "points" else 1})
        result.slots.append({"path": path, "owner": owner, "owner_name": owner_name, "key": slot["key"], "name": slot["name"],
                             "text": slot["text"], "mode": slot["mode"], "budget": budget, "spent": calculated.tidy(spent),
                             "stack": slot["stack"], "upgrade": slot["upgrade"], "optional": slot["optional"],
                             "categories": slot["from"]["categories"], "picks": mine, "options": options})
    result.issues = sorted(issues, key=lambda i: i["level"] != "error")
    return result


def requirement_text(archetypes: dict, found: Any, names: dict[str, str] | None = None) -> list[str]:
    """An archetype's requirements, in words ("Werewolf Form"; "Level 5 (rank 2)")."""
    names = names or {}
    out = []
    for line in found.requires:
        at = f" (from its level {line['from_level']})" if line["from_level"] > 1 else ""
        if line["kind"] == "has":
            other = archetypes.get(line["key"])
            out.append(f"{other.name if other else line['key']}{' ' + str(line['level']) if line['level'] > 1 else ''}{at}")
        elif line["kind"] == "any":
            out.append("One of " + ", ".join(archetypes[k].name for k in line["keys"] if k in archetypes) + at)
        else:
            out.append(f"{names.get(line['variable'], line['variable'])} {_n(line['at_least'])}{at}")
    return out
