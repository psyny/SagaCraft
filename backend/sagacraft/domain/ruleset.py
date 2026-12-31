"""Rulesets are data, loaded and validated here: the built-in Saga templates (backend/sagacraft/rulesets/*.json)
and each Saga's own copy (sagas.template, edited on the Template page: services/saga_templates.py).

A ruleset defines, per resource kind, the shared attributes ("variables") and the types (subtypes: item
categories, character types) with their own attributes, overrides of inherited view/edit rules, and Stage display
defaults; plus the Saga template's starting content (`starting`: categories, groups, Actors Scene tabs). See
docs/concepts/rulesets.md. Nothing outside this module and the ruleset files knows "HP" or "NPC".
"""
import copy
import dataclasses
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

KINDS = ("document", "character", "location", "item", "event")
FACINGS = ("right", "left")  # the side a picture looks to
HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
BLOCKS = ("text", "rich_text", "number", "boolean", "choice", "counter", "resource_ref", "member_ref", "list", "image",
          "pages", "date", "calculated")
# Actors Scene tab layouts a template's starting tabs may name (set_types/actors_scene.py SHAPES)
TAB_LAYOUTS = ("grid", "row", "circle", "bar", "boundary", "free", "standee")
MAX_PAGES, PAGE_TEXT = 200, 20000
MAX_SUB_EVENTS, SUB_EVENT_LENGTH = 30, 40
DISPLAY_MODES = ("bar", "number", "discrete", "hidden")
GROUP_KEYS = ("admins", "players", "viewers", "controllers")

RULESET_DIR = Path(__file__).resolve().parent.parent / "rulesets"



# Variables lists sort by (plan 38): numbers, counters (their current value), calculated values
SORT_TYPES = ("number", "counter", "calculated")

class RulesetError(ValueError):
    pass


class AttributeValueError(ValueError):
    pass


@dataclass
class AttributeDef:
    key: str
    name: str
    type: str
    view: list[str]
    edit: list[str]
    required: bool = False
    default: Any = None
    many: bool = False
    controllers: bool = False
    of: dict | None = None
    options: list[str] = field(default_factory=list)
    sortable: bool = False  # read from older templates; lists sort by any number since plan 38 (sort_variables)
    category: str | None = None  # images: the upload category (sizes, how many per resource)
    parent: bool = False  # resource_ref to the same kind: the structural hierarchy (a Location's "part of")
    ends: bool = False  # an optional date: when an event ends (events with one are periods on the timeline)
    defeat: bool = False  # a counter: at 0 its creature is defeated (Hit Points; set_types/actors_scene.is_defeated)
    calc: dict | None = None  # calculated variables: how (domain/calculated.py)
    archetype: str | None = None  # a character variable an archetype gives (domain/archetypes.py)
    level: int | None = None  # ... from this level of the archetype on
    by_level: list | None = None  # ... changing at these levels: [{"level", "value"}] (a counter: its max)
    of_category: str | None = None  # plan 112: a variable category's (domain/variable_categories.py)
    member: str | None = None  # ... for this member of its list
    rolls: list | None = None  # ... its named rolls: [{"key", "name", "roll", "add"}]

    def to_dict(self) -> dict:
        return {
            "key": self.key, "name": self.name, "type": self.type, "view": self.view, "edit": self.edit,
            "required": self.required, "default": self.default, "many": self.many,
            "controllers": self.controllers, "of": self.of, "options": self.options,
            "sortable": self.sortable, "category": self.category, "parent": self.parent, "ends": self.ends,
            **({"calc": self.calc} if self.calc is not None else {}),
            **({"defeat": True} if self.defeat else {}),
            **({"archetype": self.archetype, "level": self.level, "by_level": self.by_level or []} if self.archetype else {}),
            **({"of_category": self.of_category, "member": self.member, "rolls": self.rolls or []} if self.of_category else {}),
        }

    @property
    def ref_kind(self) -> str | None:
        """resource_ref (and lists of them): the kind they point to, if the ruleset says."""
        return (self.of or {}).get("kind")


@dataclass
class TypeDef:
    key: str
    name: str
    attributes: list[AttributeDef]
    stage_display: dict[str, str]
    plural: str = ""  # "NPCs": list section titles
    # What can happen to a resource of this type in an event ("born", "died"; a Location: "discovered")
    sub_events: list[str] = field(default_factory=list)
    # Characters (plan 40: types took over the categories): player characters (the players' side; never
    # instanceable), and whether new ones are instanceable (copies on the Stage)
    player: bool = False
    instanceable: bool = False

    def picture(self) -> AttributeDef | None:
        """The main picture: the first single image that isn't an icon."""
        return next((a for a in self.attributes if a.type == "image" and not a.many and a.category != "icon"), None)

    def icon(self) -> AttributeDef | None:
        return next((a for a in self.attributes if a.type == "image" and not a.many and a.category == "icon"), None)

    def parent_attr(self) -> AttributeDef | None:
        return next((a for a in self.attributes if a.parent), None)

    def controllers_attr(self) -> AttributeDef | None:
        """A character's members in control (its owners)."""
        return next((a for a in self.attributes if a.controllers), None)

    def date_attr(self) -> AttributeDef | None:
        """An event's date: its required date variable (the one the app keeps), else its first."""
        dates = [a for a in self.attributes if a.type == "date"]
        return next((a for a in dates if a.required), dates[0] if dates else None)

    def end_attr(self) -> AttributeDef | None:
        """An event's end (optional): its date variable marked `ends`."""
        return next((a for a in self.attributes if a.type == "date" and a.ends), None)


class Ruleset:
    def __init__(self, data: dict):
        self.key: str = data["key"]
        # Plan 121: everything below reads the template as it's played (what its modules that are off own taken out,
        # its packs' entries in); `data` stays the whole document, the one a Saga copies and keeps
        from domain import modules, packs

        self.data = data
        try:
            data, self.modules, self.packs = modules.active(data, packs.all_packs())
        except modules.ModuleError as exc:
            raise RulesetError(f"{self.key}: {exc}") from None
        self.name: str = data.get("name", self.key)
        self.version: str = data.get("version", "0")
        self.types: dict[tuple[str, str], TypeDef] = {}
        # Plan 112: lists of members and the variable categories on them (characters')
        self.variable_lists: list[dict] = []
        self.variable_categories: list[dict] = []
        self._build()
        # Variables every group of characters has (a party's shared gold...): see services/characters.py
        self.group_attributes: list[AttributeDef] = [_attribute(self.key, a) for a in data.get("group_attributes") or []]
        keys = [a.key for a in self.group_attributes]
        if len(keys) != len(set(keys)):
            raise RulesetError(f"{self.key}: duplicate group variable")
        # Archetypes: races, classes, talents... adding character variables by level (domain/archetypes.py)
        from domain import archetypes

        taken = {a.key for (k, _), d in self.types.items() if k == "character" for a in d.attributes}
        self.archetype_categories, self.archetypes = archetypes.parse(self.key, data, taken)
        # Plan 100: what archetypes' rules point to, and the choices every character makes (domain/build.py)
        from domain import build

        try:
            build.check_links(self.archetype_categories, self.archetypes, self.variables("character"))
            self.creation = build.clean_creation(data.get("creation"), self.archetype_categories, self.archetypes,
                                                 self.variables("character"),
                                                 [t for (k, t) in self.types if k == "character"])
            from domain import guidance

            # Plan 109: themes, their plans and the words for tags
            self.guidance = guidance.clean(data.get("guidance"), self.archetypes, (self.creation.get("scores") or {}).get("variables") or [])
        except build.BuildError as exc:
            raise RulesetError(f"{self.key}: {exc}") from None
        self._rules(data)
        self.saga_template = self._saga_template(data.get("starting") or data.get("saga_template") or {})
        # Movement on maps (plan 62): a rule set for world maps and one for local maps (domain/movement.py)
        from domain import movement

        characters = self.variables("character")
        try:
            self.movement = movement.clean_movement(
                data.get("movement"), {k for k, t in characters.items() if t in ("number", "calculated")},
                {k for k, t in characters.items() if t in ("text", "choice")})
        except movement.MovementError as exc:
            raise RulesetError(f"{self.key}: movement: {exc}") from None
        # New maps' grid looks and tactical look (plan 94; domain/maps.py)
        from domain import maps

        try:
            self.map_defaults = maps.clean_map_defaults(data.get("maps"))
        except maps.MapError as exc:
            raise RulesetError(f"{self.key}: new maps: {exc}") from None

    def variables(self, kind: str) -> dict[str, str]:
        """A kind's variables (every type's) and their types; "group": the group variables."""
        if kind == "group":
            return {a.key: a.type for a in self.group_attributes}
        out = {a.key: a.type for (k, _), d in self.types.items() if k == kind for a in d.attributes}
        if kind == "character":  # an archetype's variables are character variables too
            out.update({v.key: v.type for a in self.archetypes.values() for v in a.variables})
        return out

    def dormant_variables(self) -> list[AttributeDef]:
        """Plan 121: the variables of the archetypes whose module is off. No character has them now; display
        templates keep the elements that show them, for when the module comes back."""
        found = getattr(self, "_dormant", None)
        if found is None:
            found = []
            for raw in self.data.get("archetypes") or []:
                if isinstance(raw, dict) and raw.get("key") not in self.archetypes:
                    for variable in raw.get("variables") or []:
                        try:
                            found.append(_attribute(self.key, variable))
                        except (RulesetError, KeyError, TypeError, ValueError):
                            continue
            self._dormant = found
        return found

    def _rules(self, data: dict) -> None:
        """Calculated variables and actions (domain/calculated.py, domain/actions.py), checked against the variables."""
        from domain import actions, calculated

        kinds = {k: self.variables(k) for k in ("character", "item", "group")}
        try:
            for kind in kinds:
                attrs = self.group_attributes if kind == "group" else [a for (k, _), d in self.types.items() if k == kind for a in d.attributes]
                for attr in attrs:
                    if attr.type == "calculated":
                        attr.calc = calculated.check(attr.calc, kind, kinds)
            self.actions = actions.clean_actions(
                data.get("actions"), lambda kind: kinds.get(kind, {}),
                lambda kind: {t for (k, t) in self.types if k == kind}, set(self.archetypes))
        except (actions.ActionError, calculated.CalcError) as exc:
            raise RulesetError(f"{self.key}: {exc}") from None
        # Plan 76: conditions (their modifiers, effects and ends) and how modified values round
        from domain import conditions as conditions_rules

        try:
            self.conditions = conditions_rules.clean_conditions(
                data.get("conditions"), kinds.get("character", {}), {a["key"]: a["on"] for a in self.actions})
        except conditions_rules.ConditionError as exc:
            raise RulesetError(f"{self.key}: conditions: {exc}") from None
        known = {c["key"] for c in self.conditions}
        for action in self.actions:
            for line in action.get("conditions", []):
                if line["condition"] not in known:
                    raise RulesetError(f"{self.key}: {action['name']}: unknown condition '{line['condition']}'")
        self.rounding = data.get("rounding", "down")
        if self.rounding not in conditions_rules.ROUNDING:
            raise RulesetError(f"{self.key}: rounding is one of {list(conditions_rules.ROUNDING)}")

    def _saga_template(self, raw: dict) -> dict:
        """The Saga template's starting groups, Actors Scene tabs, turn order... (see docs/concepts/characters.md).
        Character categories were merged into the types (plan 40): older files' are read by
        domain/saga_template.merge_categories before they get here."""
        groups = []
        for g in raw.get("groups") or []:
            group = {"name": g.get("name") or "Group", "player_party": bool(g.get("player_party", False)),
                     "active": bool(g.get("active", False)), "favorite": bool(g.get("favorite", False))}
            if g.get("color"):
                if not re.match(r"^#[0-9a-fA-F]{6}$", str(g["color"])):
                    raise RulesetError(f"{self.key}: group {group['name']!r} color must be like #a1b2c3")
                group["color"] = str(g["color"]).lower()
            groups.append(group)
        turn_order = raw.get("turn_order")
        if turn_order is not None and not any(
            a.key == turn_order and a.type == "number" for (k, _), d in self.types.items() if k == "character" for a in d.attributes
        ):
            raise RulesetError(f"{self.key}: turn_order {turn_order!r} is not a character number attribute")
        tabs = []
        for t in raw.get("actors_tabs") or []:
            name = str((t or {}).get("name") or "").strip()[:60]
            layout = (t or {}).get("layout", "grid")
            if not name:
                raise RulesetError(f"{self.key}: an Actors Scene tab needs a name and a layout from {TAB_LAYOUTS}")
            if layout not in TAB_LAYOUTS:
                layout = "grid"  # a layout this version doesn't have: the grid
            tabs.append({"name": name, "layout": layout, "turns": bool((t or {}).get("turns", False))})
        calendar = None
        if raw.get("calendar") is not None:
            from domain.calendar import CalendarError, normalize

            try:
                calendar = normalize(raw["calendar"])
            except CalendarError as exc:
                raise RulesetError(f"{self.key}: calendar: {exc}") from None
        from domain.dice import DiceError, clean_roll_types, default_roll_types

        try:
            dice_rolls = clean_roll_types(raw["dice_rolls"]) if raw.get("dice_rolls") is not None else default_roll_types()
        except DiceError as exc:
            raise RulesetError(f"{self.key}: dice_rolls: {exc}") from None
        return {"name": raw.get("name") or self.name, "groups": groups, "turn_order": turn_order,
                "actors_tabs": tabs, "calendar": calendar, "dice_rolls": dice_rolls}

    def _build(self) -> None:
        kinds = self.data.get("kinds") or {}
        if not kinds:
            raise RulesetError(f"{self.key}: no kinds")
        for kind, kind_data in kinds.items():
            if kind not in KINDS:
                raise RulesetError(f"{self.key}: unknown kind {kind!r}")
            shared = [_attribute(self.key, a) for a in kind_data.get("attributes", [])]
            if kind_data.get("lists") or kind_data.get("categories"):
                shared += self._categories(kind, kind_data, {a.key for a in shared})
            types = kind_data.get("types") or {}
            if not types:
                raise RulesetError(f"{self.key}: kind {kind!r} has no types")
            for type_key, type_data in types.items():
                attrs = [copy.deepcopy(a) for a in shared]
                for attr_key, override in (type_data.get("overrides") or {}).items():
                    target = next((a for a in attrs if a.key == attr_key), None)
                    if target is None:
                        raise RulesetError(f"{self.key}: override of unknown attribute {attr_key!r}")
                    # Only view/edit rules can be overridden for now (see open points in rulesets.md)
                    for rule in ("view", "edit"):
                        if rule in override:
                            setattr(target, rule, _keys(self.key, override[rule]))
                attrs += [_attribute(self.key, a) for a in type_data.get("attributes", [])]
                keys = [a.key for a in attrs]
                if len(keys) != len(set(keys)):
                    raise RulesetError(f"{self.key}: duplicate attribute in {kind}/{type_key}")
                display = type_data.get("stage_display") or {}
                for attr_key, mode in display.items():
                    if mode not in DISPLAY_MODES or attr_key not in keys:
                        raise RulesetError(f"{self.key}: bad stage_display {attr_key}={mode}")
                name = type_data.get("name", type_key)
                sub_events = clean_sub_events(type_data.get("sub_events"))
                if sub_events is None:
                    raise RulesetError(f"{self.key}: {kind}/{type_key} sub_events must be a list of names")
                if kind == "event" and not any(a.type == "date" for a in attrs):
                    raise RulesetError(f"{self.key}: event type {type_key!r} needs a date variable")
                player = kind == "character" and bool(type_data.get("player", False))
                self.types[(kind, type_key)] = TypeDef(type_key, name, attrs, display, type_data.get("plural") or name,
                                                       sub_events, player,
                                                       kind == "character" and not player and bool(type_data.get("instanceable", False)))

    def _categories(self, kind: str, kind_data: dict, taken: set[str]) -> list[AttributeDef]:
        """Plan 112: the variables a kind's categories give (one per category and member)."""
        from domain import variable_categories as cats

        if kind != "character":
            raise RulesetError(f"{self.key}: only characters have variable categories")
        try:
            self.variable_lists = cats.clean_lists(kind_data.get("lists"))
            self.variable_categories = cats.clean_categories(kind_data.get("categories"), self.variable_lists)
            clash = sorted({c["key"] for c in self.variable_categories} & taken)
            if clash:
                raise cats.CategoryError(f"'{clash[0]}' is a variable: a category needs another key")
            for category in self.variable_categories:
                _keys(self.key, category["view"])
                _keys(self.key, category["edit"])
            out = []
            for raw in cats.expand(self.variable_lists, self.variable_categories):
                attr = _attribute(self.key, raw)
                attr.of_category, attr.member, attr.rolls = raw["of_category"], raw["member"], raw["rolls"]
                out.append(attr)
            return out
        except cats.CategoryError as exc:
            raise RulesetError(f"{self.key}: {exc}") from None

    def creation_for(self, type_key: str | None) -> dict:
        """The creation a character of this type is built with (plan 113): the template's, or none when the
        template builds only other types (an NPC: its values typed, its archetypes by hand)."""
        from domain import build

        built = self.creation.get("types")
        return self.creation if built is None or type_key in built else dict(build.NO_CREATION)

    def character_variable(self, key: str) -> AttributeDef | None:
        """A character variable by its key, whichever type has it."""
        for (kind, _), type_def in self.types.items():
            if kind == "character":
                found = next((a for a in type_def.attributes if a.key == key), None)
                if found is not None:
                    return found
        return None

    def named_rolls(self, key: str) -> list[dict]:
        """A character variable's named rolls (plan 112); none: []."""
        found = self.character_variable(key)
        return (found.rolls or []) if found is not None else []

    def sort_variables(self, kind: str) -> dict[str, tuple[str, str]]:
        """What lists of this kind sort by (plan 38): every number, counter (its current value) and calculated
        variable its types have (characters: and their archetypes give), by key: (name, type). Data, not code: no
        variable is named here."""
        out: dict[str, tuple[str, str]] = {}
        for (k, _), type_def in self.types.items():
            if k == kind:
                for attr in type_def.attributes:
                    if attr.type in SORT_TYPES:
                        out.setdefault(attr.key, (attr.name, attr.type))
        if kind == "character":
            for archetype in self.archetypes.values():
                for attr in archetype.variables:
                    if attr.type in SORT_TYPES:
                        out.setdefault(attr.key, (attr.name, attr.type))
        return out

    def def_for(self, resource: Any) -> TypeDef:
        """A resource's variables: its type's, and for a character those its archetypes give it up to their levels."""
        base = self.type_def(resource.kind, resource.type)
        if resource.kind != "character" or not self.archetypes or not getattr(resource, "archetypes", None):
            return base
        from domain.archetypes import variables_for

        extra = variables_for(self.archetypes, resource.archetypes)
        return dataclasses.replace(base, attributes=[*base.attributes, *extra]) if extra else base

    def type_def(self, kind: str, type_key: str) -> TypeDef:
        try:
            return self.types[(kind, type_key)]
        except KeyError:
            raise AttributeValueError(f"Unknown type {kind}/{type_key} in ruleset {self.key}") from None

    def to_dict(self) -> dict:
        """As sent to members. Made once (a ruleset doesn't change): the same dict each time, to be read only."""
        made = getattr(self, "_as_dict", None)
        if made is None:
            made = self._as_dict = self._to_dict()
        return made

    def _to_dict(self) -> dict:
        kinds: dict[str, dict] = {}
        for (kind, type_key), type_def in self.types.items():
            kinds.setdefault(kind, {"types": {}})["types"][type_key] = {
                "name": type_def.name,
                "plural": type_def.plural,
                "attributes": [a.to_dict() for a in type_def.attributes],
                "stage_display": type_def.stage_display,
                "sub_events": type_def.sub_events,
                **({"player": type_def.player, "instanceable": type_def.instanceable} if kind == "character" else {}),
            }
        if "character" in kinds:
            kinds["character"].update({"lists": self.variable_lists, "categories": self.variable_categories})
        return {"key": self.key, "name": self.name, "version": self.version, "kinds": kinds,
                "group_attributes": [a.to_dict() for a in self.group_attributes],
                "archetype_categories": self.archetype_categories,
                # A pack's archetypes go as their key only: browsers read the pack itself, once (api/packs.py)
                "archetypes": [{"key": a.key, "pack": a.pack} if a.pack else a.to_dict() for a in self.archetypes.values()],
                "modules": self.modules,
                "packs": self.packs,
                "creation": self.creation,
                "guidance": self.guidance,
                "actions": self.actions,
                "conditions": self.conditions,
                "rounding": self.rounding,
                "movement": self.movement,
                "saga_template": {"name": self.saga_template["name"], "turn_order": self.saga_template["turn_order"]}}


def clean_sub_events(raw: Any) -> list[str] | None:
    """A type's sub-event names: trimmed, each once, at most MAX_SUB_EVENTS. None when it's not a list."""
    if raw is None:
        return []
    if not isinstance(raw, list):
        return None
    names: list[str] = []
    for item in raw:
        name = re.sub(r"\s+", " ", str(item or "")).strip()[:SUB_EVENT_LENGTH]
        if name and name.lower() not in [n.lower() for n in names]:
            names.append(name)
    return names[:MAX_SUB_EVENTS]


def _keys(ruleset_key: str, keys: list[str]) -> list[str]:
    for k in keys:
        if k not in GROUP_KEYS:
            raise RulesetError(f"{ruleset_key}: unknown group key {k!r}")
    return list(keys)


def _attribute(ruleset_key: str, raw: dict) -> AttributeDef:
    if raw.get("type") not in BLOCKS:
        raise RulesetError(f"{ruleset_key}: attribute {raw.get('key')!r} has unknown type {raw.get('type')!r}")
    if raw["type"] == "list" and (raw.get("of") or {}).get("type") not in BLOCKS:
        raise RulesetError(f"{ruleset_key}: list attribute {raw['key']!r} needs 'of'")
    from domain.uploads import CATEGORIES

    category = raw.get("category")
    if raw["type"] == "image" and category is not None and category not in CATEGORIES:
        raise RulesetError(f"{ruleset_key}: image {raw['key']!r} has unknown upload category {category!r}")
    if raw["type"] == "choice" and not raw.get("options"):
        raise RulesetError(f"{ruleset_key}: choice {raw['key']!r} needs options")
    if raw.get("parent") and (raw["type"] != "resource_ref" or raw.get("many")):
        raise RulesetError(f"{ruleset_key}: parent attribute {raw['key']!r} must be a single resource_ref")
    if raw.get("ends") and (raw["type"] != "date" or raw.get("required")):
        raise RulesetError(f"{ruleset_key}: end date {raw['key']!r} must be an optional date")
    if raw.get("defeat") and raw["type"] != "counter":
        raise RulesetError(f"{ruleset_key}: {raw['key']!r} marks defeat: only a counter does")
    return AttributeDef(
        key=raw["key"],
        name=raw.get("name", raw["key"]),
        type=raw["type"],
        view=_keys(ruleset_key, raw.get("view", ["admins"])),
        edit=_keys(ruleset_key, raw.get("edit", ["admins"])),
        required=bool(raw.get("required", False)),
        default=raw.get("default"),
        many=bool(raw.get("many", False)),
        controllers=bool(raw.get("controllers", False)),
        of=raw.get("of"),
        options=list(raw.get("options", [])),
        sortable=bool(raw.get("sortable", False)),
        category=category,
        parent=bool(raw.get("parent", False)),
        ends=bool(raw.get("ends", False)),
        defeat=bool(raw.get("defeat", False)),
        calc=raw.get("calc") if raw["type"] == "calculated" else None,
    )


# ---------------------------------------------------------------------------
# Value validation (one function per building block)
# ---------------------------------------------------------------------------


def _number(value: Any, label: str) -> float | int:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise AttributeValueError(f"{label} must be a number")
    return value


def validate_block(block: dict | AttributeDef, value: Any, label: str) -> Any:
    kind = block.type if isinstance(block, AttributeDef) else block.get("type")
    many = block.many if isinstance(block, AttributeDef) else block.get("many", False)
    if kind == "calculated":
        raise AttributeValueError(f"{label} is worked out, not typed")
    if value is None:
        return None
    if kind in ("text", "rich_text"):
        if not isinstance(value, str):
            raise AttributeValueError(f"{label} must be text")
        limit = 200 if kind == "text" else 20000
        return value.strip()[:limit]
    if kind == "number":
        return _number(value, label)
    if kind == "boolean":
        if not isinstance(value, bool):
            raise AttributeValueError(f"{label} must be true or false")
        return value
    if kind == "choice":
        options = block.options if isinstance(block, AttributeDef) else block.get("options", [])
        if value not in options:
            raise AttributeValueError(f"{label} must be one of {options}")
        return value
    if kind == "counter":
        # A counter's current value stays between its min (0 unless set) and its max (plan 40): past them, it's the
        # boundary (HP set to 99 of 30 is 30)
        if not isinstance(value, dict):
            raise AttributeValueError(f"{label} must have current and max")
        current = _number(value.get("current"), f"{label} current")
        maximum = _number(value.get("max"), f"{label} max")
        if maximum < 0:
            raise AttributeValueError(f"{label} max can't be negative")
        minimum = _number(value["min"], f"{label} min") if value.get("min") is not None else 0
        if minimum > maximum:
            raise AttributeValueError(f"{label} min can't be more than its max")
        out = {"current": max(minimum, min(maximum, current)), "max": maximum}
        if minimum:
            out["min"] = minimum
        return out
    if kind in ("resource_ref", "member_ref"):
        if many:
            if not isinstance(value, list):
                raise AttributeValueError(f"{label} must be a list")
            return sorted({int(_number(v, label)) for v in value})
        return int(_number(value, label))
    if kind == "list":
        if not isinstance(value, list):
            raise AttributeValueError(f"{label} must be a list")
        of = block.of if isinstance(block, AttributeDef) else block.get("of")
        return [validate_block(of, v, label) for v in value]
    if kind == "pages":
        return _pages(value, label)
    if kind == "date":
        from domain.calendar import CalendarError, check_shape

        try:
            return check_shape(value, label)
        except CalendarError as exc:
            raise AttributeValueError(str(exc)) from None
    if kind == "image" and many:
        if not isinstance(value, list):
            raise AttributeValueError(f"{label} must be a list of pictures")
        single = {"type": "image"}
        seen, pictures = set(), []
        for item in value:
            picture = validate_block(single, item, label)
            if picture["file_id"] not in seen:  # the same picture once
                seen.add(picture["file_id"])
                pictures.append(picture)
        return pictures
    if kind == "image":
        if not isinstance(value, dict) or "file_id" not in value:
            raise AttributeValueError(f"{label} must have a file")
        face = value.get("face") or {}
        clamp = lambda v, d: max(0.0, min(1.0, float(v if isinstance(v, (int, float)) else d)))  # noqa: E731
        facing = value.get("facing") or FACINGS[0]
        if facing not in FACINGS:
            raise AttributeValueError(f"{label} looks {' or '.join(FACINGS)}")
        fill = value.get("fill") or None
        if fill is not None and not (isinstance(fill, str) and HEX_COLOR.match(fill)):
            raise AttributeValueError(f"{label}: its fill is a colour like #1a2b3c")
        ratio = value.get("ratio")
        return {
            "file_id": int(_number(value["file_id"], label)),
            "face": {"x": clamp(face.get("x"), 0.5), "y": clamp(face.get("y"), 0.3), "size": clamp(face.get("size"), 0.4)},
            # Plan 116: the side the picture looks to, the colour drawn behind its transparent parts wherever a
            # picture needs a background (none: nothing), and its width / height (set from the file when saved)
            "facing": facing,
            "fill": fill.lower() if fill else None,
            **({"ratio": float(ratio)} if isinstance(ratio, (int, float)) and not isinstance(ratio, bool) and ratio > 0 else {}),
        }
    raise AttributeValueError(f"{label}: unsupported type {kind}")


def _pages(value: Any, label: str) -> list[dict]:
    """A document's pages, in order: each a text (a title and its text) or a picture (and a caption)."""
    if not isinstance(value, list) or len(value) > MAX_PAGES:
        raise AttributeValueError(f"{label}: at most {MAX_PAGES} pages")
    pages, ids = [], set()
    for raw in value:
        if not isinstance(raw, dict) or raw.get("kind") not in ("text", "image"):
            raise AttributeValueError(f"{label}: each page is a text or a picture")
        page_id = str(raw.get("id") or "")[:24] or f"p{len(pages) + 1}"
        while page_id in ids:
            page_id += "x"
        ids.add(page_id)
        page = {"id": page_id, "kind": raw["kind"], "title": str(raw.get("title") or "").strip()[:120]}
        if raw["kind"] == "text":
            text = raw.get("text") or ""
            if not isinstance(text, str):
                raise AttributeValueError(f"{label}: a page's text must be text")
            page["text"] = text[:PAGE_TEXT]
        else:
            page["image"] = validate_block({"type": "image"}, raw.get("image"), f"{label} picture")
            if page["image"] is None:
                raise AttributeValueError(f"{label}: a picture page needs a picture")
        pages.append(page)
    return pages


def default_value(attr: AttributeDef) -> Any:
    if attr.default is not None:
        return copy.deepcopy(attr.default)
    if attr.type in ("member_ref", "image") and attr.many or attr.type == "pages":
        return []
    return None


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------

_RULESETS: dict[str, Ruleset] = {}


def load_rulesets(directory: Path = RULESET_DIR) -> dict[str, Ruleset]:
    _RULESETS.clear()
    for path in sorted(directory.glob("*.json")):
        from domain.template_parts import flat  # plan 99: a built-in file in parts is read as the flat document

        ruleset = Ruleset(flat(json.loads(path.read_text(encoding="utf-8"))))
        _RULESETS[ruleset.key] = ruleset
    return _RULESETS


def get_ruleset(key: str) -> Ruleset:
    if not _RULESETS:
        load_rulesets()
    try:
        return _RULESETS[key]
    except KeyError:
        raise RulesetError(f"Unknown ruleset {key!r}") from None


def available_rulesets() -> list[Ruleset]:
    if not _RULESETS:
        load_rulesets()
    return list(_RULESETS.values())
