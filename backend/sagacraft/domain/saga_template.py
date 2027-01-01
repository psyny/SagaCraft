"""Saga templates: what a Saga is built on, as one JSON document (exported, shared, imported). Pure rules.

A template document:
    {"format": "sagacraft.saga_template", "format_version": 2, "key", "name", "version", "description",
     "kinds": {kind: {"attributes": [...shared variables], "types": {type: {"name", "plural", "attributes",
                                                                         "overrides", "stage_display", "sub_events",
                                                                         characters: "player", "instanceable"}}}},
     "group_attributes": [...variables every group of characters has],
     "archetype_categories": [{"key", "name"}], "archetypes": [{"key", "name", "category", "description", "max_level",
                                                               "variables": [...each with its "level"]}],
     "actions": [...rules: costs, changes, triggers (domain/actions.py)],
     "starting": {"groups", "turn_order", "actors_tabs", "dice_rolls", "calendar"},
     # Extras: in files (exports and built-in templates) only: what a Saga made its own, applied when a Saga is made
     # from the file (services/template_extras.py; plan 41 added environments and Stages):
     "display_templates": [{"name", "kind", "config", "for_types"}],
     "fog_presets": [{"name", "look"}],
     "environments": [{"name", "far", "near", "fore"}],
     "stages": [{"name", "layout", "environment", "controls", "sets": [{"type", "name", "x", "y", "width", "height",
                 "layer", "transparent", "off", "screen", "toolbars", "visibility": {"groups": [keys or names]},
                 "config": {...the Set type's settings: SetType.template_config}}]}]}

"Variables" are the ruleset's attributes: shared by a kind's resources, or a type's own (an item category's,
a character type's). The editing functions here change a document; the caller validates the result with
domain.ruleset.Ruleset. See docs/concepts/rulesets.md ("Saga templates").

Before plan 40 characters had categories besides types (`starting.categories`, each based on a type, with "player"
and "instanceable"): `merge_categories` turns them into types, as the database migration did for Sagas.
"""
import re
from typing import Any

from domain.clone import clone
from domain.ruleset import GROUP_KEYS, KINDS, TAB_LAYOUTS, Ruleset, RulesetError

FORMAT = "sagacraft.saga_template"
# 2: character display templates place their @conditions (before, a template that didn't place them showed them
# anyway: an older file's get them where they showed, display.with_conditions)
FORMAT_VERSION = 2
# Kinds the Template page edits
EDITABLE_KINDS = ("character", "item", "document", "location", "event")
# The variables of groups of characters (no types): edited with the same commands, kind "group"
GROUP = "group"
# An archetype's variables: the same commands, kind "archetype" and the archetype as the type (domain/archetypes.py)
ARCHETYPE = "archetype"
# The variable types a DM adds (others, like pictures and references, come with the built-in templates)
NEW_TYPES = ("text", "rich_text", "number", "boolean", "choice", "counter", "date", "calculated")
# A new calculated variable's first calculation (always valid; the DM changes it)
FIRST_CALC = {"character": {"op": "count", "of": "inventory"}, "item": {"op": "formula", "formula": "0"},
              "group": {"op": "count", "of": "characters"}}
MAX_VARIABLES, MAX_TYPES, MAX_OPTIONS = 200, 40, 40
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class TemplateError(ValueError):
    pass


def slug(name: str, taken: set[str], fallback: str = "value") -> str:
    base = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:40] or fallback
    if base[0].isdigit():
        base = f"{fallback}_{base}"
    key, n = base, 2
    while key in taken:
        key, n = f"{base}_{n}", n + 1
    return key


# A file's parts that become the Saga's own things (not kept in the Saga's template document)
# (`art`, plan 110: a file's pictures become the Saga's uploads, which its archetypes and themes then name)
EXTRAS = ("display_templates", "fog_presets", "environments", "action_effects", "stages", "art")


def definitions(doc: dict) -> dict:
    """The parts a Saga keeps as its template (without the extras)."""
    return {k: clone(v) for k, v in doc.items() if k not in EXTRAS}


def check(doc: dict) -> Ruleset:
    """Validate a document; returns its ruleset."""
    if not isinstance(doc, dict) or not isinstance(doc.get("kinds"), dict):
        raise TemplateError("Not a Saga template (no kinds)")
    if doc.get("format") not in (None, FORMAT):
        raise TemplateError("Not a Saga template file")
    try:
        return Ruleset({**doc, "key": str(doc.get("key") or "custom")[:80]})
    except (RulesetError, KeyError, TypeError, AttributeError) as exc:
        raise TemplateError(f"This template isn't valid: {exc}") from None


# -- variables ----------------------------------------------------------------


def _kind(doc: dict, kind: str) -> dict:
    if kind not in EDITABLE_KINDS:
        raise TemplateError(f"Kind must be one of {list(EDITABLE_KINDS)}")
    return doc["kinds"].setdefault(kind, {"attributes": [], "types": {}})


def _list(doc: dict, kind: str, type_key: str | None) -> list[dict]:
    """The shared variables (type_key None) or a type's own; or the groups' variables; or an archetype's."""
    if kind == ARCHETYPE:
        found = next((a for a in doc.get("archetypes") or [] if a["key"] == type_key), None)
        if found is None:
            raise TemplateError(f"Unknown archetype '{type_key}'")
        return found.setdefault("variables", [])
    if kind == GROUP:
        if type_key is not None:
            raise TemplateError("Groups have no types")
        return doc.setdefault("group_attributes", [])
    data = _kind(doc, kind)
    if type_key is None:
        return data.setdefault("attributes", [])
    types = data.setdefault("types", {})
    if type_key not in types:
        raise TemplateError(f"Unknown type '{type_key}'")
    return types[type_key].setdefault("attributes", [])


def _all_keys(doc: dict, kind: str) -> set[str]:
    if kind == GROUP:
        return {a["key"] for a in doc.get("group_attributes", [])}
    data = _kind(doc, "character" if kind == ARCHETYPE else kind)
    keys = {a["key"] for a in data.get("attributes", [])}
    for t in data.get("types", {}).values():
        keys |= {a["key"] for a in t.get("attributes", [])}
    if kind in ("character", ARCHETYPE):  # archetypes' variables are character variables: one key each
        keys |= {v["key"] for a in doc.get("archetypes") or [] for v in a.get("variables") or []}
    return keys


def _rules(raw: Any, label: str, kind: str) -> list[str]:
    if not isinstance(raw, list) or not set(raw) <= set(GROUP_KEYS):
        raise TemplateError(f"{label}: pick from {list(GROUP_KEYS)}")
    if "controllers" in raw and kind not in ("character", ARCHETYPE):
        raise TemplateError(f"{label}: only characters have controllers")
    return ["admins"] + [g for g in GROUP_KEYS[1:] if g in raw]  # admins always


def _default(attr: dict, value: Any) -> Any:
    if value is None:
        return None
    kind = attr["type"]
    if kind in ("text", "rich_text"):
        return str(value)[:200 if kind == "text" else 2000]
    if kind == "number":
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TemplateError("The default must be a number")
        return value
    if kind == "boolean":
        return bool(value)
    if kind == "choice":
        if value not in attr.get("options", []):
            raise TemplateError("The default must be one of the options")
        return value
    if kind == "counter":
        numbers = [value.get(k) for k in ("current", "max")] if isinstance(value, dict) else []
        if len(numbers) != 2 or any(isinstance(n, bool) or not isinstance(n, (int, float)) for n in numbers):
            raise TemplateError("A counter's default is {current, max}")
        return {"current": numbers[0], "max": numbers[1]}
    if kind == "date":
        from domain.calendar import CalendarError, check_shape

        try:
            return check_shape(value, "The default")
        except CalendarError as exc:
            raise TemplateError(str(exc)) from None
    return value


def _apply(attr: dict, changes: dict, kind: str) -> dict:
    """Name, who sees and edits, default, options, sortable (key and type stay)."""
    attr = clone(attr)
    for key, value in changes.items():
        if key == "name":
            name = str(value or "").strip()[:60]
            if not name:
                raise TemplateError("A variable needs a name")
            attr["name"] = name
        elif key in ("view", "edit"):
            attr[key] = _rules(value, "Who sees" if key == "view" else "Who edits", kind)
        elif key == "options":
            if attr["type"] != "choice":
                raise TemplateError("Only choices have options")
            options = [str(o).strip()[:60] for o in (value or []) if str(o).strip()]
            options = list(dict.fromkeys(options))
            if not options or len(options) > MAX_OPTIONS:
                raise TemplateError(f"A choice has 1 to {MAX_OPTIONS} options")
            attr["options"] = options
            if attr.get("default") not in options:
                attr["default"] = None
        elif key == "default":
            attr["default"] = _default(attr, value)
        elif key == "calc":
            if attr["type"] != "calculated":
                raise TemplateError("Only calculated variables have a calculation")
            if not isinstance(value, dict):
                raise TemplateError("A calculation is an object")
            attr["calc"] = value  # checked with the whole template (domain/calculated.py)
        elif key == "level":
            if "level" not in attr:
                raise TemplateError("Only an archetype's variables come at a level")
            if isinstance(value, bool) or not isinstance(value, int) or value < 1:
                raise TemplateError("A level is a whole number from 1")
            attr["level"] = value  # (at most the archetype's levels: checked with the whole template)
        elif key == "by_level":
            if "level" not in attr:
                raise TemplateError("Only an archetype's variables change by level")
            if not isinstance(value, list) or not all(isinstance(x, dict) and "level" in x for x in value):
                raise TemplateError("Changes by level: a list of {level, value}")
            attr["by_level"] = sorted(({"level": x["level"], "value": x.get("value")} for x in value),  # checked with the template
                                      key=lambda x: x["level"] if isinstance(x["level"], int) else 0)
        elif key == "sortable":
            if attr["type"] not in ("number", "counter", "calculated"):
                raise TemplateError("Only numbers and counters sort lists")
            attr["sortable"] = bool(value)
        elif key == "defeat":
            if attr["type"] != "counter":
                raise TemplateError("Only a counter marks its creature defeated at 0")
            if value:
                attr["defeat"] = True
            else:
                attr.pop("defeat", None)
        else:
            raise TemplateError(f"Unknown variable setting '{key}'")
    return attr


def locked(attr: dict) -> bool:
    """Variables the app needs (the name, who controls a character, a location's parent, an event's end): never
    deleted."""
    return bool(attr.get("required") or attr.get("controllers") or attr.get("parent") or attr.get("ends"))


def add_variable(doc: dict, kind: str, type_key: str | None, raw: dict) -> dict:
    doc = clone(doc)
    target = _list(doc, kind, type_key)
    if len(_all_keys(doc, kind)) >= MAX_VARIABLES:
        raise TemplateError(f"At most {MAX_VARIABLES} variables per kind")
    var_type = (raw or {}).get("type")
    from domain.archetypes import TYPES as ARCHETYPE_TYPES

    allowed = ARCHETYPE_TYPES if kind == ARCHETYPE else NEW_TYPES
    if var_type not in allowed:
        raise TemplateError(f"Type must be one of {list(allowed)}")
    name = str((raw or {}).get("name") or "").strip()
    attr = {"key": slug(name, _all_keys(doc, kind)), "name": name or "Value", "type": var_type,
            "view": ["admins", "players", "viewers"], "edit": ["admins"]}
    if var_type == "choice":
        attr["options"] = ["Option 1"]
    if var_type == "counter":
        attr["default"] = {"current": 0, "max": 0}
    if var_type == "calculated":
        attr["calc"] = dict(FIRST_CALC.get(kind if kind in FIRST_CALC else "character", FIRST_CALC["character"]))
        attr["edit"] = ["admins"]
    if kind == ARCHETYPE:
        attr["level"] = 1
    changes = {k: v for k, v in (raw or {}).items() if k not in ("type",)}
    target.append(_apply(attr, changes, kind))
    return doc


def update_variable(doc: dict, kind: str, type_key: str | None, key: str, changes: dict) -> dict:
    doc = clone(doc)
    target = _list(doc, kind, type_key)
    index = next((i for i, a in enumerate(target) if a["key"] == key), None)
    if index is None:
        raise TemplateError(f"Unknown variable '{key}'")
    target[index] = _apply(target[index], changes or {}, kind)
    return doc


def delete_variable(doc: dict, kind: str, type_key: str | None, key: str) -> dict:
    """Values already saved stay on the resources (unseen) and come back if a variable with the key returns."""
    doc = clone(doc)
    target = _list(doc, kind, type_key)
    attr = next((a for a in target if a["key"] == key), None)
    if attr is None:
        raise TemplateError(f"Unknown variable '{key}'")
    if locked(attr):
        raise TemplateError(f"'{attr['name']}' is needed by the app and can't be deleted")
    used_by = [x["name"] for x in doc.get("actions") or []
               if any(line.get("variable") == key for part in ("costs", "changes", "gains") for line in x.get(part) or [])]
    if used_by:
        raise TemplateError(f"'{attr['name']}' is used by the actions {', '.join(used_by)}: change them first")
    target.remove(attr)
    if kind in (GROUP, ARCHETYPE):
        return doc
    if type_key is None:  # the types' overrides and Stage defaults of it go too
        for t in _kind(doc, kind).get("types", {}).values():
            (t.get("overrides") or {}).pop(key, None)
            (t.get("stage_display") or {}).pop(key, None)
    else:
        (_kind(doc, kind)["types"][type_key].get("stage_display") or {}).pop(key, None)
    starting = doc.get("starting") or {}
    if kind == "character" and starting.get("turn_order") == key:
        starting["turn_order"] = None
    if kind == "character":  # movement rules naming it (plan 62): a mode's speed, the size
        for rules in (doc.get("movement") or {}).values():
            if not isinstance(rules, dict):
                continue
            if rules.get("size_variable") == key:
                rules["size_variable"] = None
            for mode in rules.get("modes") or []:
                if isinstance(mode, dict) and mode.get("speed") == key:
                    mode["speed"] = None
    return doc


def move_variable(doc: dict, kind: str, type_key: str | None, key: str, delta: int) -> dict:
    doc = clone(doc)
    target = _list(doc, kind, type_key)
    index = next((i for i, a in enumerate(target) if a["key"] == key), None)
    if index is None:
        raise TemplateError(f"Unknown variable '{key}'")
    new = max(0, min(len(target) - 1, index + int(delta)))
    target.insert(new, target.pop(index))
    return doc


def set_override(doc: dict, kind: str, type_key: str, key: str, view: list[str] | None) -> dict:
    """Who sees a shared variable, for one type (None: like every type)."""
    doc = clone(doc)
    data = _kind(doc, kind)
    if type_key not in data.get("types", {}):
        raise TemplateError(f"Unknown type '{type_key}'")
    if not any(a["key"] == key for a in data.get("attributes", [])):
        raise TemplateError(f"'{key}' isn't shared by every type")
    overrides = data["types"][type_key].setdefault("overrides", {})
    if view is None:
        overrides.pop(key, None)
    else:
        overrides[key] = {**overrides.get(key, {}), "view": _rules(view, "Who sees", kind)}
    return doc


# -- types (item categories, character types...) -----------------------------


def add_type(doc: dict, kind: str, name: str) -> dict:
    doc = clone(doc)
    types = _kind(doc, kind).setdefault("types", {})
    if len(types) >= MAX_TYPES:
        raise TemplateError(f"At most {MAX_TYPES} types per kind")
    name = str(name or "").strip()[:60] or "New type"
    types[slug(name, set(types), "type")] = {"name": name, "plural": name, "attributes": []}
    return doc


def update_type(doc: dict, kind: str, type_key: str, changes: dict) -> dict:
    doc = clone(doc)
    types = _kind(doc, kind).get("types", {})
    if type_key not in types:
        raise TemplateError(f"Unknown type '{type_key}'")
    for key in ("name", "plural"):
        if key in (changes or {}):
            value = str(changes[key] or "").strip()[:60]
            if not value:
                raise TemplateError("A type needs a name")
            types[type_key][key] = value
    for key in ("player", "instanceable"):  # character types (plan 40): player characters; new ones instanceable
        if key in (changes or {}):
            if kind != "character":
                raise TemplateError(f"Only character types are {key}")
            types[type_key][key] = bool(changes[key])
    if types[type_key].get("player"):
        types[type_key]["instanceable"] = False  # player characters are never copies
    if "sub_events" in (changes or {}):  # what can happen to a resource of this type in an event
        from domain.ruleset import clean_sub_events

        names = clean_sub_events(changes["sub_events"])
        if names is None:
            raise TemplateError("Sub-events are a list of names")
        types[type_key]["sub_events"] = names
    return doc


def delete_type(doc: dict, kind: str, type_key: str, used: int) -> dict:
    doc = clone(doc)
    types = _kind(doc, kind).get("types", {})
    if type_key not in types:
        raise TemplateError(f"Unknown type '{type_key}'")
    if used:
        raise TemplateError(f"{used} resources are of this type: move or delete them first")
    if len(types) == 1:
        raise TemplateError("A kind keeps at least one type")
    del types[type_key]
    return doc


def merge_categories(doc: Any, categories: list[dict] | None = None) -> tuple[Any, dict]:
    """A document with character categories (before plan 40: `starting.categories`, or a Saga's own `categories`
    given) as character types: each category is a type. The first category of each type takes the type's key (its
    name, plural and flags become the category's); the others become copies of it (a key from their own, or their
    name), and an action only for that type is also for them. Returns (the document, {category ref: type key}), a
    category's ref being its "id", else its "key". A document without categories comes back as it is."""
    if not isinstance(doc, dict):
        return doc, {}
    starting = doc.get("starting") if isinstance(doc.get("starting"), dict) else {}
    if categories is None:
        categories = starting.get("categories")
    if not categories:
        if "categories" in starting:
            doc = clone(doc)
            doc["starting"].pop("categories", None)
        return doc, {}
    doc = clone(doc)
    doc.get("starting", {}).pop("categories", None)
    kind = doc.setdefault("kinds", {}).setdefault("character", {})
    old = kind.get("types") or {}
    types: dict[str, dict] = {}
    mapping: dict = {}
    taken = set(old)
    for category in categories:
        base = category.get("type")
        if base not in old:
            continue
        if base not in types:
            key = base
            types[key] = clone(old[base])
        else:
            key = slug(str(category.get("key") or category.get("name") or "type"), taken | set(types), "type")
            types[key] = clone(old[base])
            for action in doc.get("actions") or []:
                if isinstance(action, dict) and base in (action.get("types") or []):
                    action["types"] = [*action["types"], key]
        player = bool(category.get("player", False))
        types[key].update({"name": str(category.get("name") or types[key].get("name") or key)[:60],
                           "plural": str(category.get("plural") or category.get("name") or types[key].get("plural") or key)[:60],
                           "player": player, "instanceable": bool(category.get("instanceable", False)) and not player})
        mapping[category.get("id", category.get("key"))] = key
    for key, value in old.items():  # types no category was based on stay
        types.setdefault(key, value)
    kind["types"] = types
    return doc, mapping


# -- actions --------------------------------------------------------------------


def _actions(doc: dict) -> list[dict]:
    return doc.setdefault("actions", [])


def add_action(doc: dict, name: Any, on: Any) -> dict:
    from domain.actions import ON, new_action

    doc = clone(doc)
    if on not in ON:
        raise TemplateError(f"An action is on one of {list(ON)}")
    _actions(doc).append(new_action(_actions(doc), str(name or ""), on))
    return doc


def update_action(doc: dict, key: str, changes: dict) -> dict:
    """Name, description, types, who, costs, changes, triggers, the actions it runs after (each list replaced
    whole); checked with the template. A change that makes the action run itself in the end is refused (plan 146)."""
    from domain.actions import loop_through, upgrade

    doc = clone(doc)
    doc["actions"] = [upgrade(a) for a in _actions(doc)]  # written before plan 37: gains are changes
    action = next((a for a in _actions(doc) if a["key"] == key), None)
    if action is None:
        raise TemplateError(f"Unknown action '{key}'")
    for field, value in (changes or {}).items():
        if field not in ("name", "description", "types", "who", "notify", "costs", "changes", "triggers", "conditions",
                         "archetypes", "min_level", "activation", "cues", "listed", "kind", "after", "icon", "icon_color"):
            raise TemplateError(f"Unknown action setting '{field}'")
        action[field] = value
    if "triggers" in (changes or {}) or "after" in (changes or {}):
        loop = loop_through(_actions(doc), key)
        if loop:
            names = {a["key"]: a.get("name", a["key"]) for a in _actions(doc) if isinstance(a, dict)}
            raise TemplateError(f"That would loop: {' → '.join(str(names.get(k, k)) for k in loop)}")
    return doc


def delete_action(doc: dict, key: str) -> dict:
    doc = clone(doc)
    actions = _actions(doc)
    action = next((a for a in actions if a["key"] == key), None)
    if action is None:
        raise TemplateError(f"Unknown action '{key}'")
    using = [a["name"] for a in actions if any(t.get("action") == key for t in a.get("triggers") or [])]
    if using:
        raise TemplateError(f"'{action['name']}' is triggered by {', '.join(using)}: change them first")
    actions.remove(action)
    for other in actions:  # what ran after it runs after nothing of it
        if key in (other.get("after") or []):
            other["after"] = [k for k in other["after"] if k != key]
    return doc


# -- conditions (plan 76) -------------------------------------------------------


def _conditions(doc: dict) -> list[dict]:
    return doc.setdefault("conditions", [])


def add_condition(doc: dict, name: Any) -> dict:
    from domain.conditions import new_condition

    doc = clone(doc)
    _conditions(doc).append(new_condition(_conditions(doc), str(name or "")))
    return doc


CONDITION_FIELDS = ("name", "icon", "icon_kind", "shape", "color", "background", "description", "who", "unique", "levels", "params", "defeated", "modifiers",
                    "effects", "ends")


def update_condition(doc: dict, key: str, changes: dict) -> dict:
    """A condition's settings (each list replaced whole); checked with the template."""
    doc = clone(doc)
    condition = next((c for c in _conditions(doc) if c.get("key") == key), None)
    if condition is None:
        raise TemplateError(f"Unknown condition '{key}'")
    for field, value in (changes or {}).items():
        if field not in CONDITION_FIELDS:
            raise TemplateError(f"Unknown condition setting '{field}'")
        condition[field] = value
    return doc


def delete_condition(doc: dict, key: str) -> dict:
    doc = clone(doc)
    conditions = _conditions(doc)
    condition = next((c for c in conditions if c.get("key") == key), None)
    if condition is None:
        raise TemplateError(f"Unknown condition '{key}'")
    using = [a["name"] for a in doc.get("actions") or [] if any(l.get("condition") == key for l in a.get("conditions") or [])]
    if using:
        raise TemplateError(f"'{condition['name']}' is used by {', '.join(using)}: change them first")
    conditions.remove(condition)
    return doc


# -- starting content ---------------------------------------------------------


# -- archetypes ----------------------------------------------------------------


def _categories(doc: dict) -> list[dict]:
    return doc.setdefault("archetype_categories", [])


def _archetypes(doc: dict) -> list[dict]:
    return doc.setdefault("archetypes", [])


def add_category(doc: dict, name: Any) -> dict:
    doc = clone(doc)
    name = str(name or "").strip()[:40]
    if not name:
        raise TemplateError("A category needs a name")
    _categories(doc).append({"key": slug(name, {c["key"] for c in _categories(doc)}, "category"), "name": name})
    return doc


def update_category(doc: dict, key: str, changes: dict) -> dict:
    doc = clone(doc)
    found = next((c for c in _categories(doc) if c["key"] == key), None)
    if found is None and set(changes) == {"color"} and isinstance(key, str) and re.match(r"^[a-z][a-z0-9_]{0,59}$", key):
        # Plan 141: a category a pack brings (its spells) isn't this document's: its colour is kept beside them
        colors = dict(doc.get("category_colors") or {})
        color = changes["color"]
        if color in (None, ""):
            colors.pop(key, None)
        elif isinstance(color, str) and re.match(r"^#[0-9a-fA-F]{6}$", color):
            colors[key] = color.lower()
        else:
            raise TemplateError("A colour is like #a1b2c3")
        doc["category_colors"] = colors
        return doc
    if found is None:
        raise TemplateError(f"Unknown category '{key}'")
    if "name" in changes:
        name = str(changes["name"] or "").strip()[:40]
        if not name:
            raise TemplateError("A category needs a name")
        found["name"] = name
    if "hidden" in changes:  # plan 100: not listed among a character's archetypes on cards and sheets
        found["hidden"] = bool(changes["hidden"])
    if "color" in changes:  # plan 141: the colour of what is of this category (none: no colour of its own)
        color = changes["color"]
        if color in (None, ""):
            found.pop("color", None)
        elif isinstance(color, str) and re.match(r"^#[0-9a-fA-F]{6}$", color):
            found["color"] = color.lower()
        else:
            raise TemplateError("A colour is like #a1b2c3")
    return doc


def delete_category(doc: dict, key: str) -> dict:
    doc = clone(doc)
    if any(a.get("category") == key for a in _archetypes(doc)):
        raise TemplateError("Archetypes are in this category: move or delete them first")
    doc["archetype_categories"] = [c for c in _categories(doc) if c["key"] != key]
    return doc


def add_archetype(doc: dict, name: Any, category: Any) -> dict:
    doc = clone(doc)
    name = str(name or "").strip()[:60]
    if not name:
        raise TemplateError("An archetype needs a name")
    if not any(c["key"] == category for c in _categories(doc)):
        raise TemplateError("Pick a category for it")
    _archetypes(doc).append({"key": slug(name, {a["key"] for a in _archetypes(doc)}, "archetype"), "name": name,
                             "category": category, "description": "", "max_level": 1, "variables": []})
    return doc


def update_archetype(doc: dict, key: str, changes: dict) -> dict:
    """Name, category, description, levels (never below a variable's level)."""
    doc = clone(doc)
    found = next((a for a in _archetypes(doc) if a["key"] == key), None)
    if found is None:
        raise TemplateError(f"Unknown archetype '{key}'")
    for field_key, value in (changes or {}).items():
        if field_key == "name":
            name = str(value or "").strip()[:60]
            if not name:
                raise TemplateError("An archetype needs a name")
            found["name"] = name
        elif field_key == "category":
            if not any(c["key"] == value for c in _categories(doc)):
                raise TemplateError("Unknown category")
            found["category"] = value
        elif field_key == "description":
            found["description"] = str(value or "").strip()[:500]
        elif field_key == "max_level":
            from domain.archetypes import MAX_LEVEL

            if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= MAX_LEVEL:
                raise TemplateError(f"Levels: 1 to {MAX_LEVEL}")
            highest = max((max([v.get("level", 1), *(c.get("level", 1) for c in v.get("by_level") or [])])
                           for v in found.get("variables") or []), default=1)
            if value < highest:
                raise TemplateError(f"A variable comes or changes at level {highest}: keep at least {highest} levels")
            found["max_level"] = value
        elif field_key in ARCHETYPE_RULES:  # plan 100: its building rules, each replaced whole (checked with the template)
            found[field_key] = value
        else:
            raise TemplateError(f"Unknown archetype setting '{field_key}'")
    return doc


# An archetype's building rules (domain/build.py)
ARCHETYPE_RULES = ("text", "tags", "cost", "activation", "features", "requires", "bonuses", "grants", "slots", "picture")


def set_module(doc: dict, key: str, on: bool, declared: Any = None) -> dict:
    """Plan 121: one of the template's modules turned on or off (domain/modules.py); what it owns comes or goes
    with it (the template is checked as it's played afterwards)."""
    from domain import modules

    doc = clone(doc)
    try:
        doc["modules"] = modules.switch(doc.get("modules"), key, on, None if declared is None else bool(declared))
    except modules.ModuleError as exc:
        raise TemplateError(str(exc)) from None
    return doc


def set_creation(doc: dict, changes: Any) -> dict:
    """Plan 100: the choices every character makes, how scores are generated, whether players build their own
    (each replaced whole; checked with the template)."""
    doc = clone(doc)
    creation = dict(doc.get("creation") or {})
    for field_key, value in (changes or {}).items():
        if field_key not in ("slots", "scores", "level", "types"):
            raise TemplateError(f"Unknown creation setting '{field_key}'")
        creation[field_key] = value
    doc["creation"] = creation
    return doc


def set_categories(doc: dict, changes: Any) -> dict:
    """Plan 112: characters' lists of members and the variable categories on them (each replaced whole; checked with
    the template)."""
    doc = clone(doc)
    data = _kind(doc, "character")
    for field_key, value in (changes or {}).items():
        if field_key not in ("lists", "categories"):
            raise TemplateError(f"Unknown categories setting '{field_key}'")
        data[field_key] = value
    return doc


def set_guidance(doc: dict, changes: Any) -> dict:
    """Plan 109: the themes players pick from and the words for tags (each replaced whole; checked with the template)."""
    doc = clone(doc)
    guidance = dict(doc.get("guidance") or {})
    for field_key, value in (changes or {}).items():
        if field_key not in ("tags", "themes"):
            raise TemplateError(f"Unknown guidance setting '{field_key}'")
        guidance[field_key] = value
    doc["guidance"] = guidance
    return doc


def delete_archetype(doc: dict, key: str, used: int) -> dict:
    doc = clone(doc)
    found = next((a for a in _archetypes(doc) if a["key"] == key), None)
    if found is None:
        raise TemplateError(f"Unknown archetype '{key}'")
    if used:
        raise TemplateError(f"{used} character{'s have' if used > 1 else ' has'} {found['name']}: take it off them first")
    own = {v["key"] for v in found.get("variables") or []}
    used_by = [x["name"] for x in doc.get("actions") or []
               if any(line.get("variable") in own for part in ("costs", "changes", "gains") for line in x.get(part) or [])]
    if used_by:
        raise TemplateError(f"The actions {', '.join(used_by)} use its variables: change them first")
    # Plan 100, 101: what points to it (other archetypes' rules, the creation's choices, actions that come with it)
    def names(slots: list | None) -> bool:
        return any(key in ((s.get("from") or {}).get("keys") or []) for s in slots or [])

    pointing = [a["name"] for a in _archetypes(doc) if a["key"] != key and (
        any(g.get("key") == key for g in a.get("grants") or [])
        or any(r.get("key") == key or key in (r.get("keys") or []) for r in a.get("requires") or []) or names(a.get("slots")))]
    if names((doc.get("creation") or {}).get("slots")):
        pointing.append("the creation's choices")
    pointing += [x["name"] for x in doc.get("actions") or [] if key in (x.get("archetypes") or [])]
    if pointing:
        raise TemplateError(f"{', '.join(pointing[:5])} point{'s' if len(pointing) == 1 else ''} to {found['name']}: change them first")
    doc["archetypes"] = [a for a in _archetypes(doc) if a["key"] != key]
    for theme in (doc.get("guidance") or {}).get("themes") or []:  # plan 109: themes' plans go on without it
        theme["plan"] = [step for step in theme.get("plan") or [] if step.get("key") != key]
    return doc


def set_starting(doc: dict, changes: dict) -> dict:
    """What a Saga made from this template starts with: character groups, Actors Scene tabs, turn order, dice rolls."""
    doc = clone(doc)
    starting = doc.setdefault("starting", {})
    for key, value in (changes or {}).items():
        if key == "groups":
            if not isinstance(value, list) or len(value) > 30:
                raise TemplateError("At most 30 starting groups")
            groups = []
            for g in value:
                name = str((g or {}).get("name") or "").strip()[:120]
                if not name:
                    raise TemplateError("A group needs a name")
                color = str((g or {}).get("color") or "#6cc9e0")
                if not _HEX.match(color):
                    raise TemplateError("A group's color is like #a1b2c3")
                groups.append({"name": name, "color": color.lower(), "player_party": bool(g.get("player_party")),
                               "active": bool(g.get("active")), "favorite": bool(g.get("favorite"))})
            starting["groups"] = groups
        elif key == "actors_tabs":
            if not isinstance(value, list) or not 1 <= len(value) <= 12:
                raise TemplateError("1 to 12 starting tabs")
            tabs = []
            for t in value:
                name = str((t or {}).get("name") or "").strip()[:60]
                layout = (t or {}).get("layout", "grid")
                if not name or layout not in TAB_LAYOUTS:
                    raise TemplateError(f"A tab needs a name and a layout from {list(TAB_LAYOUTS)}")
                tabs.append({"name": name, "layout": layout, "turns": bool(t.get("turns"))})
            starting["actors_tabs"] = tabs
        elif key == "turn_order":
            starting["turn_order"] = value or None
        elif key == "dice_rolls":  # the Dice roller Sets' roll types (each Set starts with them)
            from domain.dice import DiceError, clean_roll_types

            try:
                starting["dice_rolls"] = clean_roll_types(value)
            except DiceError as exc:
                raise TemplateError(str(exc)) from None
        else:
            raise TemplateError(f"Unknown starting setting '{key}'")
    return doc


def set_movement(doc: dict, map_kind: Any, rules: Any) -> dict:
    """Movement rules for world or local maps (plan 62): changes over the current ones, checked (a mode's speed and
    the size name character variables)."""
    from domain import movement

    if map_kind not in movement.MAP_KINDS:
        raise TemplateError(f"Movement rules are for {' or '.join(movement.MAP_KINDS)} maps")
    if not isinstance(rules, dict):
        raise TemplateError("Movement rules are an object")
    variables = check(doc).variables("character")
    doc = clone(doc)
    current = (doc.get("movement") or {}).get(map_kind) or {}
    try:
        cleaned = movement.clean_rules(movement.merge(current, rules),
                                       {k for k, t in variables.items() if t in ("number", "calculated")},
                                       {k for k, t in variables.items() if t in ("text", "choice")})
    except movement.MovementError as exc:
        raise TemplateError(str(exc)) from None
    doc.setdefault("movement", {})[map_kind] = cleaned
    return doc


def set_map_defaults(doc: dict, changes: Any) -> dict:
    """New maps' defaults (plan 94): changes over the current ones ({"grid": {a look's settings, "top", "terrain": {its
    look's, "on"}}, "tactical": {"style", "height_scale"}}), checked as a map's grid and tactical settings are. A new
    location's map starts with them; maps that exist keep theirs."""
    from domain import maps

    if not isinstance(changes, dict) or not set(changes) <= {"grid", "tactical"}:
        raise TemplateError("New maps' defaults are their grid and their tactical look")
    grid_changes, tactical_changes = changes.get("grid") or {}, changes.get("tactical") or {}
    if not isinstance(grid_changes, dict) or not isinstance(tactical_changes, dict) \
            or not isinstance(grid_changes.get("terrain") or {}, dict):
        raise TemplateError("New maps' grid and tactical look are objects")
    doc = clone(doc)
    try:
        full = maps.default_map(maps.clean_map_defaults(doc.get("maps")))
        grid = {k: full["grid"][k] for k in (*maps.GRID_LOOK_KEYS, "top")}
        grid.update({k: v for k, v in grid_changes.items() if k != "terrain"})
        grid["terrain"] = {**full["grid"]["terrain"], **(grid_changes.get("terrain") or {})}
        doc["maps"] = maps.clean_map_defaults({"grid": grid, "tactical": {**full["tactical"], **tactical_changes}})
    except maps.MapError as exc:
        raise TemplateError(str(exc)) from None
    return doc


def set_info(doc: dict, changes: dict) -> dict:
    doc = clone(doc)
    if "rounding" in (changes or {}):  # plan 76: how modified values round (down, nearest, up)
        from domain.conditions import ROUNDING

        if changes["rounding"] not in ROUNDING:
            raise TemplateError(f"Rounding is one of {list(ROUNDING)}")
        doc["rounding"] = changes["rounding"]
    for key in ("name", "description"):
        if key in (changes or {}):
            value = str(changes[key] or "").strip()[:80 if key == "name" else 500]
            if key == "name" and not value:
                raise TemplateError("A template needs a name")
            doc[key] = value
    return doc


def type_keys(doc: dict) -> dict[str, set[str]]:
    return {kind: set((data or {}).get("types", {})) for kind, data in doc.get("kinds", {}).items() if kind in KINDS}
