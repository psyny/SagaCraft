"""Display templates: how a resource is shown in each display mode, for players and for the DM.

Pure rules (no database, no HTTP). A template config (version 3; plan 57) is
    {"version": 3, "color": "#rrggbb",
     "modes": {mode: {view: {region: [element, ...]}}}}
Each region is an ordered list of elements; an element is a value (an attribute key) or a system element
(@name, @category, @group; @archetypes, or @archetypes:<category> for one archetype category's, e.g. "Warrior 4";
@conditions, a character's conditions) with its value style and view style. What isn't in a view's lists isn't shown.
The sheet's page body also takes two special elements, any number of each: a page break (@break:<n>) and a title
(@title:<n>, with its text). The sheet's look (its columns, lists, titles, paper) is in the template's `visual`.
See docs/concepts/stages.md ("Display templates") and docs/implementation/06-template-lists-and-colors.md.
"""
import copy
import re
from typing import Any, Callable

from domain import discrete
from domain.ruleset import AttributeDef, TypeDef

VERSION = 3
CARD_MODES = ("face", "full", "none")
SHEET_MODES = ("informative",)  # the sheet: on screen, a fixed header over pages; on paper, the same in print
TOKEN_MODES = ("token",)  # a character's token on maps: values on it, and in trays around it on hover
# Plan 116: a character's standee (its cutout standing on an Actors Scene): values over the scene's status bar, under it
STANDEE_MODES = ("standee",)
MODES = CARD_MODES + STANDEE_MODES + SHEET_MODES + TOKEN_MODES
SMALL_MODES = CARD_MODES + STANDEE_MODES + TOKEN_MODES  # counters and numbers only
VIEWS = ("player", "dm")

CARD_REGIONS = ("top", "bottom", "hover_left", "hover_right", "hover_bottom")
REGIONS = {
    "face": CARD_REGIONS,
    "full": CARD_REGIONS,
    "none": CARD_REGIONS,
    # hover_over: a panel growing up from the status bar, over the standee, while the pointer is on it
    "standee": ("bottom", "hover_over"),
    "informative": ("header", "body"),
    # hover_over (plan 37): over the token itself, while the pointer is on it
    "token": ("token", "hover_over", "hover_left", "hover_right", "hover_top", "hover_bottom"),
}
# The token's border (the template's): its colour follows its players (see services/resources.token_of)
TOKEN_STYLES = ("gradient", "simple", "chip")
# Plan 59: every mode's border (the template's `visual`, the same for both views): a style (simple: flat, gradient, chip,
# neon; framed, drawn as a layer over the card or the token: electric, hud, lightframe, mayan, noble, roses, vines), a
# colour (the owner's: the token colour; the group's; a custom one) and a width
BORDER_STYLES = ("flat", "gradient", "chip", "neon", "electric", "hud", "lightframe", "mayan", "noble", "roses", "vines")
BORDER_COLORS = ("owner", "group", "custom")
BORDER_WIDTHS = ("s", "m", "l", "xl")
_FROM_TOKEN_STYLE = {"gradient": "gradient", "simple": "flat", "chip": "chip"}
# How many elements a region holds (others: any number)
REGION_LIMITS = {"top": 1, "header": 12}
MAX_HEADER = REGION_LIMITS["header"]
AUTO_HEADER = 4  # how many values a template made by the app puts in the header
MAX_ELEMENTS = 40  # per view: cards, the standee, the token
MAX_SHEET_ELEMENTS = 300  # per view of the sheet (a full character: every score, skill and list, in pages)


def max_elements(mode: str) -> int:
    return MAX_SHEET_ELEMENTS if mode in SHEET_MODES else MAX_ELEMENTS


# Value styles. Counters: bar, number, discrete; numbers: number; anything else: text.
STYLES = ("bar", "number", "discrete")
VALUE_STYLES = STYLES + ("text",)
# Plan 57: round (was "rounded"), rounded (was "flat": its corners are rounded), flat (square corners)
BAR_SHAPES = ("round", "rounded", "flat")
OLD_BAR_SHAPES = {"rounded": "round", "flat": "rounded"}  # version 2's names
ICONS = ("balls", "hearts", "diamonds", "squares", "stars", "bars")
# What a bar, or a counter's number, writes: nothing, "23 / 31", "74%"
VALUE_SHOWN = ("none", "current_max", "percent")
MIN_GAP, MAX_GAP = 0, 50  # px between discrete icons
COLORS = ("theme", "group", "template", "player")  # player: the token colour (its player's; several: white; none: black)
NUMBER_COLORS = ("contrast", "theme", "black", "white")
# Plan 149: a value's icon (a shape of the library, frontend saga/conditions/shapes.ts), beside its bar, number or
# discrete icons: the element's `mark` (the shape's key), `mark_color` (one of COLORS, or its own "#rrggbb"),
# `mark_style` and `mark_side`. Kept only when the element has one
MARK_STYLES = ("flat", "gradient")
MARK_SIDES = ("left", "right")
_MARK = re.compile(r"^[a-z0-9_]{1,40}$")
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
ELEMENT_DEFAULTS = {"bar": "round", "gradient": False, "value_shown": "current_max", "icon": "balls",
                    "icons": discrete.DEFAULT_ICONS, "icon_gap": 5, "logic": discrete.DEFAULT_LOGIC, "hide_full": False,
                    "color": "theme", "number_color": "theme", "show_label": True}

SYSTEM = {"@name": "Name", "@category": "Type", "@group": "Group", "@archetypes": "Archetypes",  # "@category": its type (plan 40)
          "@conditions": "Conditions"}  # plan 76: the creature's conditions (icons, names, or a list)
CONDITIONS = "@conditions"
CONDITION_STYLES = ("icons", "names", "list")
# Plan 76: where a character template's conditions go until the DM moves them (region, style), per mode: new
# templates, and older ones and files from before the editor placed them
CONDITIONS_PLACES = {**{mode: ("bottom", "icons") for mode in ("face", "full", "none", "standee")},
                     "informative": ("body", "list"), "token": ("token", "icons")}
NAME = "@name"
ARCHETYPES = "@archetypes"  # and "@archetypes:<category key>": one category's
# The sheet body's special elements, any number of each (their keys end in ":<n>" to tell them apart)
BREAK = "@break"  # the next element starts a new page
TITLE = "@title"  # a title, with its `text`; a page is named after its first one
# Plan 118: a block draws the values between its start and its end together, in its kind's way
BLOCK = "@block"  # with its `text` (the block's name) and its `block` (the kind)
BLOCK_END = "@end"  # a block also ends at a title, a page break, the next block's start, the body's end
SPECIALS = {BREAK: "Page break", TITLE: "Title", BLOCK: "Block start", BLOCK_END: "Block end"}
SPECIAL_STYLES = {BREAK: "break", TITLE: "title", BLOCK: "block", BLOCK_END: "end"}
# stat: the first value big, the others small under it; table: compact rows in columns; box: the values in a frame
BLOCK_KINDS = ("stat", "table", "box")
MAX_TITLE = 80
MAX_LABEL = 40  # a value's own name on a sheet ("Score" for Strength, in Strength's block)
ARCHETYPE_STYLES = ("text", "list")  # their names in a line, or (sheets) a list of entries: what each one does
# An archetypes element may be in a view more than once (its names in a line on one page, its list on another): the
# others' keys end in "#<n>"


def plain(key: str) -> str:
    """An element's key without the "#<n>" that tells a repeated one apart."""
    return key.split("#", 1)[0]


# The sheet's look (the template's visual, with its border): each setting's default and what it can be
SHEET_LOOK: dict[str, tuple] = {
    "columns": (2, (1, 2, 3)),  # the page body's columns
    "density": ("normal", ("compact", "normal", "roomy")),
    "values": ("stacked", ("stacked", "inline", "boxes")),  # a value under its name, beside it, or in a box
    "page_size": ("m", ("s", "m", "l")),  # how tall a page is on screen
    "header_picture": ("face", ("face", "tall", "none")),
    "header_columns": (2, (1, 2, 3, 4, 5, 6)),
    "title_size": ("m", ("s", "m", "l")),
    "title_line": (True, (True, False)),
    "title_color": ("theme", ("theme", "group", "template", "player")),
    "list_layout": ("cards", ("cards", "rows", "table")),
    "list_detail": ("summary", ("full", "summary", "names")),  # on screen (the rest opens on a click)
    "print_detail": ("full", ("full", "summary", "names")),
    "paper": ("a4", ("a4", "letter")),
    "margin": ("normal", ("narrow", "normal", "wide")),
    "ink_saver": (True, (True, False)),  # print dark on white
}


def special_of(key: str) -> str | None:
    """The special element a key is (BREAK, TITLE, BLOCK, BLOCK_END), or None."""
    head = key.split(":", 1)[0]
    return head if head in SPECIALS else None


def is_archetypes(key: str) -> bool:
    return plain(key) == ARCHETYPES or plain(key).startswith(f"{ARCHETYPES}:")


def is_system(key: str) -> bool:
    return key in SYSTEM or is_archetypes(key) or special_of(key) is not None


def system_label(key: str, labels: dict[str, str] | None = None) -> str:
    """A system element's label: its own, or for one archetype category's, the category's name."""
    if special_of(key):
        return SPECIALS[special_of(key)]
    if is_archetypes(key):
        key = plain(key)
    return (labels or {}).get(key) or SYSTEM.get(key) or (key.split(":", 1)[1].replace("_", " ").title() if ":" in key else key)
CARD_TYPES = ("counter", "number", "calculated")
# On sheets every value can show except the picture (the background / face) and the name attribute (@name is the name)
SHEET_SKIP_TYPES = ("image",)
NAME_KEY = "name"

DEFAULT_COLOR = "#b48cf2"
PALETTE = ("#6cc9e0", "#e2604f", "#52c06e", "#e2b742", "#b48cf2", "#f08cc0", "#f0a35e", "#8fa3b8")
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class TemplateError(ValueError):
    pass


def clean_color(value: Any, label: str = "Color") -> str:
    if not isinstance(value, str) or not _HEX.match(value):
        raise TemplateError(f"{label} must be a color like #a1b2c3")
    return value.lower()


def applies(mode: str, attr: AttributeDef) -> bool:
    """Can this value show in this mode?"""
    if mode in SMALL_MODES:
        return attr.type in CARD_TYPES
    return attr.type not in SHEET_SKIP_TYPES and attr.key != NAME_KEY


def styles_for(attr: AttributeDef | None, key: str | None = None) -> tuple[str, ...]:
    if key == CONDITIONS:
        return CONDITION_STYLES
    if key and special_of(key):
        return (SPECIAL_STYLES[special_of(key)],)
    if key and is_archetypes(key):
        return ARCHETYPE_STYLES
    if attr is None:
        return ("text",)
    if attr.type == "counter":
        return STYLES
    if attr.type in ("number", "calculated"):
        return ("number",)
    return ("text",)


def default_style(attr: AttributeDef | None, key: str | None = None) -> str:
    return styles_for(attr, key)[0]


def element(key: str, style: str, **view) -> dict:
    return {"key": key, "style": style, **ELEMENT_DEFAULTS, **view}


def empty_view(mode: str) -> dict:
    return {region: [] for region in REGIONS[mode]}


def _top(mode: str) -> str | None:
    return {"token": "hover_top", "standee": "bottom"}.get(mode, "top" if mode in CARD_MODES else None)


def names_only(color: str = DEFAULT_COLOR) -> dict:
    """A template with only the names (each view's top)."""
    modes = {}
    for mode in MODES:
        modes[mode] = {}
        for view in VIEWS:
            regions = empty_view(mode)
            top = _top(mode)
            if top:
                regions[top] = [element(NAME, "text")]
            modes[mode][view] = regions
    return {"version": VERSION, "color": color, "token_style": "gradient", "modes": modes}


def builtin_config(type_def: TypeDef, color: str = DEFAULT_COLOR, kind: str | None = None) -> dict:
    """The template built from a ruleset type. Players: on cards the ruleset's Stage defaults, on sheets its
    view rules. The DM: everything (on cards, values without a Stage default go to the hover tray). The first
    AUTO_HEADER counters and numbers go in the sheet's header, in ruleset order."""
    config = names_only(color)
    for mode in MODES:
        for attr in type_def.attributes:
            if not applies(mode, attr):
                continue
            stage = type_def.stage_display.get(attr.key)
            players_may_view = bool({"players", "viewers"} & set(attr.view))
            if stage in STYLES and attr.type == "counter" or stage == "number":
                player_style = stage
            elif stage == "hidden" or not players_may_view or mode in SMALL_MODES:
                player_style = None
            else:
                player_style = default_style(attr)
            for view, style in (("player", player_style), ("dm", default_style(attr))):
                if style is None:
                    continue
                if mode in STANDEE_MODES and stage is None:
                    continue  # a standee stays light: only the values with a Stage default
                regions = config["modes"][mode][view]
                if mode in STANDEE_MODES:
                    region = "bottom"
                elif mode in TOKEN_MODES:
                    region = "hover_bottom"  # the token stays clean: values in the tray under it
                elif mode in CARD_MODES:
                    region = "hover_bottom" if view == "dm" and stage is None else "bottom"
                else:
                    region = "header" if attr.type in CARD_TYPES and len(regions["header"]) < AUTO_HEADER else "body"
                regions[region].append(element(attr.key, style))
    return with_conditions(config) if kind == "character" else config


def blank_config(attributes: list[AttributeDef], color: str = DEFAULT_COLOR, kind: str | None = None) -> dict:
    """A new template: the DM view shows every value, players only the names (and a character's conditions), until
    the DM adds them."""
    config = names_only(color)
    for mode in MODES:
        dm = config["modes"][mode]["dm"]
        for attr in attributes:
            if not applies(mode, attr):
                continue
            if mode in STANDEE_MODES:
                if attr.type != "counter":
                    continue  # a standee stays light: its counters
                region = "bottom"
            elif mode in TOKEN_MODES:
                region = "hover_bottom"
            elif mode in CARD_MODES:
                region = "bottom"
            else:
                region = "header" if attr.type in CARD_TYPES and len(dm["header"]) < AUTO_HEADER else "body"
            dm[region].append(element(attr.key, default_style(attr)))
    return with_conditions(config) if kind == "character" else config


def with_conditions(config: dict) -> dict:
    """A character template (version 3) with @conditions in each view that doesn't show them, at their places
    (CONDITIONS_PLACES); a full view is left as it is."""
    out = copy.deepcopy(config)
    modes = out.setdefault("modes", {})
    for mode, (region, style) in CONDITIONS_PLACES.items():
        if not isinstance(modes.get(mode), dict):
            modes[mode] = _views_of(modes, mode)  # a mode it doesn't have reads as its default
        for view in VIEWS:
            regions = modes[mode].setdefault(view, empty_view(mode))
            elements = [e for es in regions.values() for e in es or []]
            if any(e.get("key") == CONDITIONS for e in elements) or len(elements) >= max_elements(mode):
                continue
            regions.setdefault(region, []).append(element(CONDITIONS, style))
    return out


# -- older configs ------------------------------------------------------------

_OLD_PLACES = {"card": "bottom", "hover": "hover_bottom", "highlight": "header", "body": "body"}


def upgrade(config: dict | None) -> dict:
    """Older configs, read as version 3: version 2's bars renamed (plan 57) and its elements' new settings at their
    defaults; version 1's ({"modes": {mode: {key: {view: {style, display_on}}}}}) become lists, in the order the values
    were stored, the name on top."""
    config = config or {}
    if config.get("version") == VERSION:
        return config
    if config.get("version") == 2:
        return _from_version_2(config)
    result = names_only(config.get("color") or DEFAULT_COLOR)
    for mode, entries in (config.get("modes") or {}).items():
        if mode not in MODES or not isinstance(entries, dict):
            continue
        for key, views in entries.items():
            for view, item in (views or {}).items():
                if view not in VIEWS or not isinstance(item, dict):
                    continue
                region = _OLD_PLACES.get(item.get("display_on"))
                if region is None or region not in REGIONS[mode]:
                    continue
                target = result["modes"][mode][view][region]
                if region in REGION_LIMITS and len(target) >= REGION_LIMITS[region]:
                    region = "body" if mode == "informative" else region
                    target = result["modes"][mode][view].get(region, target)
                style = item.get("style") if item.get("style") in STYLES else "number"
                target.append(element(str(key), style))
    return result


def _from_version_2(config: dict) -> dict:
    result = copy.deepcopy(config)
    result["version"] = VERSION
    for views in (result.get("modes") or {}).values():
        for regions in (views or {}).values():
            for elements in (regions or {}).values():
                for e in elements or []:
                    bar = e.get("bar")
                    e["bar"] = OLD_BAR_SHAPES.get(bar) or (bar if bar in BAR_SHAPES else "round")
                    for field, value in ELEMENT_DEFAULTS.items():
                        e.setdefault(field, value)
    return result


# -- editing ------------------------------------------------------------------


def _clean_element(mode: str, raw: Any, attributes: dict[str, AttributeDef]) -> dict:
    if not isinstance(raw, dict) or not isinstance(raw.get("key"), str):
        raise TemplateError("Each element needs a key")
    key = raw["key"]
    attr = attributes.get(key)
    if not is_system(key) and (attr is None or not applies(mode, attr)):
        raise TemplateError(f"'{key}' can't show in {mode}")
    special = special_of(key)
    if special:
        if mode not in SHEET_MODES:
            raise TemplateError(f"A {SPECIALS[special].lower()} goes in the sheet's page body")
        if special in (BREAK, BLOCK_END):
            return {"key": key, "style": SPECIAL_STYLES[special]}
        text = raw.get("text")
        text = " ".join(text.split())[:MAX_TITLE] if isinstance(text, str) else ""
        if special == BLOCK:
            return {"key": key, "style": "block", "text": text, "block": _one_of(raw.get("block", BLOCK_KINDS[0]), BLOCK_KINDS, "Block kind")}
        return {"key": key, "style": "title", "text": text}
    allowed = styles_for(attr, key)
    if mode not in SHEET_MODES:
        allowed = tuple(s for s in allowed if not (is_archetypes(key) and s == "list"))
    result = element(key, default_style(attr, key))
    for field, value in raw.items():
        if field == "key":
            continue
        if field == "style":
            if value not in allowed:
                raise TemplateError(f"{system_label(key) if attr is None else attr.name}: value style must be one of {allowed}")
        elif field == "bar":
            value = _one_of(value, BAR_SHAPES, "Bar shape")
        elif field == "value_shown":
            value = _one_of(value, VALUE_SHOWN, "Value")
        elif field == "icon":
            value = _one_of(value, ICONS, "Icon")
        elif field == "icons":
            value = _whole(value, discrete.MIN_ICONS, discrete.MAX_ICONS, "Number of icons")
        elif field == "icon_gap":
            value = _whole(value, MIN_GAP, MAX_GAP, "Icon spacing")
        elif field == "logic":
            value = _one_of(value, discrete.LOGICS, "Icon logic")
        elif field == "color":
            value = _one_of(value, COLORS, "Color")
        elif field == "number_color":
            value = _one_of(value, NUMBER_COLORS, "Number color")
        elif field in ("gradient", "show_label", "hide_full"):
            value = bool(value)
        elif field == "mark":
            if not value:
                continue  # no icon
            if not isinstance(value, str) or not _MARK.match(value):
                raise TemplateError("Icon: a shape of the library")
        elif field == "mark_color":
            if isinstance(value, str) and _HEX.match(value):
                value = value.lower()
            else:
                value = _one_of(value, COLORS, "Icon color")
        elif field == "mark_style":
            value = _one_of(value, MARK_STYLES, "Icon style")
        elif field == "mark_side":
            value = _one_of(value, MARK_SIDES, "Icon side")
        elif field == "label":  # its own name here (sheets), in place of the value's
            if mode not in SHEET_MODES:
                raise TemplateError("A value takes a name of its own on the sheet only")
            value = " ".join(value.split())[:MAX_LABEL] if isinstance(value, str) else ""
            if not value:
                continue
        else:
            raise TemplateError(f"Unknown element setting '{field}'")
        result[field] = value
    if not result.get("mark"):  # its colour, style and side go with it
        for field in ("mark", "mark_color", "mark_style", "mark_side"):
            result.pop(field, None)
    return result


def _one_of(value: Any, options: tuple, label: str):
    if value not in options:
        raise TemplateError(f"{label} must be one of {options}")
    return value


def _whole(value: Any, low: int, high: int, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != int(value) or not low <= value <= high:
        raise TemplateError(f"{label} must be a whole number from {low} to {high}")
    return int(value)


def merge_config(current: dict | None, changes: dict | None, attributes: dict[str, AttributeDef]) -> dict:
    """Apply changes ({"color"?, "modes": {mode: {view: {region: [elements]}}}}: each region given replaces its
    list) and validate the result."""
    result = copy.deepcopy(upgrade(current))
    changes = changes or {}
    if "color" in changes:
        result["color"] = clean_color(changes["color"])
    if "token_style" in changes:
        result["token_style"] = _one_of(changes["token_style"], TOKEN_STYLES, "Token border")
    for mode, raw in (changes.get("visual") or {}).items():
        if mode not in MODES or not isinstance(raw, dict):
            raise TemplateError(f"Visual settings are per display mode: {MODES}")
        visual = result.setdefault("visual", {}).setdefault(mode, {})
        for key, value in raw.items():
            if key == "style":
                visual[key] = _one_of(value, BORDER_STYLES, "Border style")
            elif key == "color":
                visual[key] = _one_of(value, BORDER_COLORS, "Border colour")
            elif key == "custom":
                visual[key] = clean_color(value, "Border colour")
            elif key == "width":
                visual[key] = _one_of(value, BORDER_WIDTHS, "Border width")
            elif key in SHEET_LOOK and mode in SHEET_MODES:
                visual[key] = _one_of(value, SHEET_LOOK[key][1], key.replace("_", " ").capitalize())
            else:
                raise TemplateError(f"Unknown border setting '{key}'")
    for mode, views in (changes.get("modes") or {}).items():
        if mode not in MODES:
            raise TemplateError(f"Unknown display mode '{mode}'")
        if not isinstance(views, dict):
            raise TemplateError("A mode's views must be an object")
        for view, regions in views.items():
            if view not in VIEWS:
                raise TemplateError(f"Unknown view '{view}'")
            if not isinstance(regions, dict):
                raise TemplateError("A view's regions must be an object")
            if not isinstance(result["modes"].get(mode), dict):
                result["modes"][mode] = _views_of(result["modes"], mode)
            target = result["modes"][mode].setdefault(view, empty_view(mode))
            for region, elements in regions.items():
                if region not in REGIONS[mode]:
                    raise TemplateError(f"In {mode}, regions are {REGIONS[mode]}")
                if not isinstance(elements, list):
                    raise TemplateError("A region is a list of elements")
                target[region] = [_clean_element(mode, e, attributes) for e in elements]
    for mode in MODES:
        if not isinstance(result["modes"].get(mode), dict):
            result["modes"][mode] = _views_of(result["modes"], mode)
        for view in VIEWS:
            regions = result["modes"][mode].setdefault(view, empty_view(mode))
            seen: set[str] = set()
            for region, elements in regions.items():
                limit = REGION_LIMITS.get(region)
                if limit is not None and len(elements) > limit:
                    raise TemplateError(f"{region.replace('_', ' ').capitalize()} holds at most {limit}")
                for e in elements:
                    if e["key"] in seen:
                        raise TemplateError(f"'{e['key']}' is already in this view")
                    if special_of(e["key"]) and region != "body":
                        raise TemplateError(f"A {SPECIALS[special_of(e['key'])].lower()} goes in the page body")
                    seen.add(e["key"])
            if len(seen) > max_elements(mode):
                raise TemplateError(f"At most {max_elements(mode)} elements per view")
    # Only the modes the app has
    result["modes"] = {mode: result["modes"][mode] for mode in MODES}
    if isinstance(result.get("visual"), dict):
        result["visual"] = {mode: v for mode, v in result["visual"].items() if mode in MODES}
    return result


# -- reading ------------------------------------------------------------------


def _defaults(mode: str) -> dict:
    """A mode a template made before it existed (the token): the name only."""
    return copy.deepcopy(names_only()["modes"][mode])


def _views_of(modes: dict, mode: str) -> dict:
    """A mode's views in a template that doesn't have it: a standee starts with what the face card shows (its top band's
    element, then the card's), any other mode with the name only."""
    face = modes.get("face")
    if mode in STANDEE_MODES and isinstance(face, dict):
        return {view: {"bottom": [copy.deepcopy(e) for region in ("top", "bottom")
                                  for e in ((face.get(view) or {}).get(region) or [])]} for view in VIEWS}
    return _defaults(mode)


def view_regions(config: dict, mode: str, view: str) -> dict[str, list[dict]]:
    modes = upgrade(config).get("modes") or {}
    regions = (modes.get(mode) or _views_of(modes, mode)).get(view) or {}
    return {region: list(regions.get(region) or []) for region in REGIONS[mode]}


def token_style(config: dict | None) -> str:
    style = (config or {}).get("token_style")
    return style if style in TOKEN_STYLES else "gradient"


def visual_of(config: dict | None, mode: str) -> dict:
    """A mode's border settings (plan 59), each at its default when unset (a token: its older token_style)."""
    raw = ((config or {}).get("visual") or {}).get(mode) or {}
    style = raw.get("style") if raw.get("style") in BORDER_STYLES else (
        _FROM_TOKEN_STYLE[token_style(config)] if mode in TOKEN_MODES else "gradient")
    custom = raw.get("custom") if isinstance(raw.get("custom"), str) and _HEX.match(raw["custom"]) else DEFAULT_COLOR
    return {"style": style, "color": raw.get("color") if raw.get("color") in BORDER_COLORS else "owner",
            "custom": custom.lower(), "width": raw.get("width") if raw.get("width") in BORDER_WIDTHS else "m"}


def sheet_look(config: dict | None, mode: str = "informative") -> dict:
    """The sheet's look, each setting at its default when unset."""
    raw = ((config or {}).get("visual") or {}).get(mode) or {}
    return {key: raw[key] if key in raw and raw[key] in options else default for key, (default, options) in SHEET_LOOK.items()}


def tidy_sheet(items: list[dict]) -> list[dict]:
    """A sheet's rendered elements without what would show nothing: a title with nothing under it (its list is empty
    for this character), a page break with no page before or after it, a block with nothing in it. Every block that
    stays is closed by a block end (where its own was missing: before the title, the page break or the block start
    that ends it, or at the body's end), and a block end with no block open is dropped."""
    items = _tidy_blocks(items)
    out: list[dict] = []
    for i, item in enumerate(items):
        if item.get("style") == "title":
            following = next((n for n in items[i + 1:] if n.get("region") == "body"), None)
            if following is None or following.get("style") in ("title", "break"):
                continue
        out.append(item)
    tidy: list[dict] = []
    body = [item for item in out if item.get("region") == "body"]
    for item in out:
        if item.get("style") == "break":
            at = body.index(item)
            if at == 0 or at == len(body) - 1 or body[at - 1].get("style") == "break":
                continue
            if all(n.get("style") == "break" for n in body[at:]):
                continue
        tidy.append(item)
    return tidy


def _tidy_blocks(items: list[dict]) -> list[dict]:
    out: list[dict] = []
    opened: int | None = None  # where the open block's start is in `out`

    def close() -> None:
        nonlocal opened
        if opened is None:
            return
        if len(out) - opened > 1:
            start = out[opened]
            out.append({"key": f"{start['key']}/end", "label": SPECIALS[BLOCK_END], "type": "system", "region": start["region"], "style": "end"})
        else:
            out.pop()  # nothing in it for this character
        opened = None

    for item in items:
        style = item.get("style")
        if item.get("region") != "body":
            out.append(item)
        elif style == "end":
            close()
        elif style in ("block", "title", "break"):
            close()
            if style == "block":
                opened = len(out)
            out.append(item)
        else:
            out.append(item)
    close()
    return out


def border(config: dict | None, mode: str, owner: str | None, group: str | None) -> dict:
    """A mode's border as drawn: its style, its colour (the owner's, the group's: else the owner's, or the custom one)
    and its width."""
    visual = visual_of(config, mode)
    color = visual["custom"] if visual["color"] == "custom" else (group or owner) if visual["color"] == "group" else owner
    return {"style": visual["style"], "color": (color or "#000000")[:7], "width": visual["width"]}


def placed(config: dict, mode: str, view: str) -> dict[str, tuple[str, dict]]:
    """key -> (region, element) for one view."""
    return {e["key"]: (region, e) for region, elements in view_regions(config, mode, view).items() for e in elements}


def with_extras(config: dict, mode: str, extra_keys: set[str]) -> dict[str, list[dict]]:
    """The players' regions plus some DM-view elements (a character's controllers: what the ruleset lets them
    see), in the DM's region, where there's room."""
    regions = view_regions(config, mode, "player")
    present = {e["key"] for elements in regions.values() for e in elements}
    for region, elements in view_regions(config, mode, "dm").items():
        for e in elements:
            if e["key"] in extra_keys and e["key"] not in present:
                limit = REGION_LIMITS.get(region)
                if limit is None or len(regions[region]) < limit:
                    regions[region].append(e)
                    present.add(e["key"])
    return regions


def render_element(e: dict, region: str, attr: AttributeDef | None, value: Any, player: tuple[str, dict] | None, *,
                   admin: bool, secret: str, seed: str, colors: dict[str, str | None],
                   describe: Callable[[AttributeDef, Any], Any] | None = None, labels: dict[str, str] | None = None) -> dict | None:
    """One element for a viewer (None: not shown now: discrete hidden while full). `player` (DM only): where and how
    players get it (None: they don't). Players get exact values only when their style shows them (a bar or number
    with Current / Max); a percentage or nothing: only the percentage; discrete: only the level."""
    style = e["style"] if e["style"] in styles_for(attr, e["key"]) else default_style(attr, e["key"])
    if special_of(e["key"]):  # a page break, a title: nothing of the character's
        return {"key": e["key"], "label": SPECIALS[special_of(e["key"])], "type": "system", "region": region, "style": style,
                **({"value": e.get("text") or ""} if style in ("title", "block") else {}),
                **({"block": e.get("block") if e.get("block") in BLOCK_KINDS else BLOCK_KINDS[0]} if style == "block" else {})}
    item = {
        "key": e["key"],
        "label": e.get("label") or (attr.name if attr is not None else system_label(e["key"], labels)),
        "type": attr.type if attr is not None else "system",
        "region": region,
        "style": style,
        "bar": e.get("bar", "round"),
        "gradient": bool(e.get("gradient")),
        "value_shown": e.get("value_shown", "current_max"),
        "icon": e.get("icon", "balls"),
        "icon_gap": e.get("icon_gap", ELEMENT_DEFAULTS["icon_gap"]),
        "color": colors.get(e.get("color", "theme")),
        "number_color": e.get("number_color", "theme"),
        "show_label": e.get("show_label", True),
    }
    if e.get("mark") and style in STYLES:  # plan 149: its icon, beside a bar, a number or discrete icons
        tint = e.get("mark_color", "theme")
        item["mark"] = {"shape": e["mark"], "color": tint if tint.startswith("#") else colors.get(tint),
                        "style": e.get("mark_style", MARK_STYLES[0]), "side": e.get("mark_side", MARK_SIDES[0])}
    if attr is not None and attr.type == "counter":
        value = value or {"current": 0, "max": 0}
        current, maximum, minimum = value.get("current", 0), value.get("max", 0), value.get("min") or 0
        if style == "discrete" and e.get("hide_full") and current >= maximum:
            return None
        # The icons: this element's, or (the DM) the players' when they see icons
        icons_of = e if style == "discrete" else player[1] if admin and player and player[1].get("style") == "discrete" else None
        if icons_of is not None:
            count = icons_of.get("icons", discrete.DEFAULT_ICONS)
            item["level"] = discrete.level_for(current, minimum, maximum, count, icons_of.get("logic", discrete.DEFAULT_LOGIC), secret, seed)
            item["levels"] = count
        if style in ("bar", "number"):
            item["percent"] = discrete.percent(current, minimum, maximum)
        if admin or (style in ("bar", "number") and item["value_shown"] == "current_max"):
            item["current"] = current
            item["max"] = maximum
            if minimum:
                item["min"] = minimum  # its own min (plan 40; else 0)
    elif attr is not None and describe is not None:
        item["value"] = describe(attr, value)
    else:
        item["value"] = value
    if admin:
        item["player_style"] = player[1].get("style") if player else None
        item["player_region"] = player[0] if player else "hidden"
    return item
