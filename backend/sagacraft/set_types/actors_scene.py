"""Actors Scene: characters as cards, in tabs (Exploration, Dialog, Combat...). The main Set for showing
characters; it replaced the first version's Creature panel. See docs/concepts/stages.md ("Actors Scene").

- The scene holds the templates per character type, its tabs (names, layouts and settings: card styles, spacing,
  turn controls...) and the active tab (what players see). A card style is a card mode (face, full, none) or a sheet
  mode (informative: the sheet drawn in the card). Plan 116: in the Standee layout the cards are standees
  (the display templates' Standee mode): each character's cutout, its values over the scene's status bar.
- Plan 96: the scene's **takes** hold what's on it: each take its creatures (the cast: the same in every tab), per tab
  its custom order, turn, highlight, spotlight and conditions' moments, and its notes (the DM's
  only). config["takes"] = [{"id", "name", "notes": [{"id", "title", "text"}], "tabs": {tab id: state}}]; one is
  live (config["take"]): players get only its creatures. actor.config["take"]: the creature's take (missing: take 1,
  as before plan 96). Inside, a take's scene is the tabs merged with its state (_scene), split back by _keep.
- Each tab holds, per creature, whether players see it there and its free position
  (actor.config["tabs"][tab_id] = {"shown", "position"}; missing: hidden).
- actor.config["group_id"]: the group a creature was added with (its color, the Group element).
- Actors of instanceable characters are instances: actor.config["instance"] = {"number", "values"}, the
  values changed on the Stage (the rest follows the character).

Players only ever receive the live take's active tab: its shown cards, in order, with values filtered by the display
templates (balls carry only the level), no sort values, no other tab, no other take, no notes.
"""
import copy

from domain import display
from domain.ruleset import TypeDef
from domain.visibility import normalize
from models import Resource, StageActor, StageSet
from services.errors import BadRequest
from services.resources import player_name, with_stand_in
from services.security import signed_file_url
from set_types.base import CommandResult, RenderContext, SetType, TemplateRefs

SHAPES = ("grid", "row", "circle", "bar", "boundary", "free", "scatter", "standee")
FLOWS = ("static", "rotate")
FLOW_SHAPES = ("grid", "row", "circle")
TURN_ACTIONS = ("start", "next", "previous", "end")
CARD_STYLES = display.CARD_MODES + display.SHEET_MODES
STANDEE = "standee"  # plan 116: the layout, and the style its cards are drawn in (the display templates' Standee mode)
DEFAULT_STYLE = "face"
DEFAULT_SPACING = 14
MAX_SPACING = 300
DEFAULT_MARGIN = 50  # top margin (the scene's top to the first cards) and sides margin (the edges to the cards)
OLD_DEFAULT_TOP = 16  # the "distance to top" tabs had before (plan 34): it becomes the new default
MAX_MARGIN = 600
CARD_SHADOW = (20, 0, 80)  # the cards' drop shadow, px (the scene's): default, lowest, highest
CARD_SHADOW_OPACITY = (50, 0, 100)  # its opacity, %
CARD_SIZE = (100, 50, 200)  # % of a card's size: default, lowest, highest
CURRENT_SIZE = (170, 50, 300)  # the turn bar's current card, % of a card's size (it still fits the room)
MAX_SCATTER = 80  # boundary: each card's random shift, up to this many px each way
OLD_SCATTER = 12  # what "scatter on" (a yes/no before) becomes
# Plan 114: the Scatter layout's seed (cards spread at random, the same on every screen), and the float (cards drift
# around their place: how far, px, and how fast, %; either at 0: none; not on the turn bar)
SEED = (1234, 0, 999999)
FLOAT_DISTANCE = (0, 0, 60)
FLOAT_SPEED = (30, 0, 100)
# Plan 116: the Standee layout (characters' cutouts standing in a row at the scene's bottom, behind a status bar):
# the room for the tallest one (px from the scene's bottom), the height (cm) that fills it (a taller character takes its
# place), the status bar's height (px), and how far each picture starts above its own bottom (px: waist up); each: default,
# lowest, highest. standee_center: the cutouts look to the middle of the scene
STANDEE_SETTINGS = {"standee_height": (75, 10, 100, "Total height"), "standee_max": (200, 30, 3000, "Tallest character"),
                    "standee_bar": (150, 0, 400, "Status bar height"), "standee_negative": (30, 0, 1000, "Negative height"),
                    "standee_gap": (0, -50, 50, "Crowded gap"), "standee_group_gap": (50, 0, 100, "Group gap")}
MAX_NEUTRAL = 80  # boundary: % of the width, in the middle, with no cards
MAX_TABS = 12
CUSTOM = "custom"
BY_GROUP = "@group"  # plan 113: by character group's name, then by the character's
BY_GROUP_RANDOM = "@group_random"  # by group, then in an order drawn from the tab's order seed
ORDER_SEED = (0, 0, 100)  # what that order is drawn from (a slider: each place another order)
# A tab's settings a Saga template keeps (plan 41): never its cards' order, turn, highlight or spotlight
TAB_TEMPLATE = ("shape", "flow", "scatter", "neutral", "spacing", "spacing_y", "margin_top", "margin_sides",
                "seed", "order_seed", "float_distance", "float_speed", "card_size", "current_size", "card_style", "evidence_card_style", "turn_controls", "order_by",
                *STANDEE_SETTINGS, "standee_center")
# A tab's keys that are the scene's (every take's): its settings, "order by" too; the rest of a tab (its custom order,
# turn, highlight, moments...) is each take's. A take may have its own of the tab's layout (OWN_LAYOUT: its type and
# every one of its settings, all together) and of its "order by": its state keeps them under "own"
TAB_LAYOUT = ("id", "name", "shape", "flow", "scatter", "neutral", "spacing", "spacing_y", "margin_top", "margin_sides",
              "seed", "order_seed", "float_distance", "float_speed", "card_size", "current_size", "card_style", "evidence_card_style", "turn_controls", "order_by",
              *STANDEE_SETTINGS, "standee_center")
OWN_LAYOUT = tuple(k for k in TAB_TEMPLATE if k not in ("turn_controls", "order_by"))
OWN = (*OWN_LAYOUT, "order_by")
FIRST_TAKE = 1  # creatures from before plan 96 (no "take") are in it; take ids are never reused
MAX_TAKES = 20
MAX_NOTES = 50
NOTE_TITLE = 80
NOTE_TEXT = 5000


def new_state(**settings) -> dict:
    """A tab's state in one take (plan 96)."""
    return {"order": [], "turn": {"actor_id": None, "round": 0}, "highlight_actor_id": None,
            "spotlight": False, **settings}


def new_tab(tab_id: int, name: str, **settings) -> dict:
    """A tab as a take's scene has it: its layout and settings, and that take's state."""
    tab = {
        "id": tab_id, "name": name, "shape": "grid", "flow": "static", "scatter": 0, "neutral": 0,
        # spacing: between cards (grid, row, turn bar: horizontal); spacing_y: vertical (grid, turn bar)
        "spacing": DEFAULT_SPACING, "spacing_y": DEFAULT_SPACING, "margin_top": DEFAULT_MARGIN,
        "margin_sides": DEFAULT_MARGIN, "card_size": CARD_SIZE[0], "current_size": CURRENT_SIZE[0],
        "seed": SEED[0], "order_seed": ORDER_SEED[0], "float_distance": FLOAT_DISTANCE[0], "float_speed": FLOAT_SPEED[0],
        **{key: limits[0] for key, limits in STANDEE_SETTINGS.items()}, "standee_center": True,
        # how its cards are drawn, and the card in evidence (the turn bar's current creature)
        "card_style": DEFAULT_STYLE, "evidence_card_style": DEFAULT_STYLE, "turn_controls": False, "order_by": CUSTOM,
        **new_state(),
    }
    tab.update(settings)
    return tab


def style_of(tab: dict) -> str:
    """The style a tab's cards are drawn in: its card style; the Standee layout's is the standee."""
    return STANDEE if tab["shape"] == STANDEE else tab["card_style"]


def take_of(actor: StageActor) -> int:
    """The take a creature is in (plan 96; before it, every creature was in the one take, take 1)."""
    try:
        return int((actor.config or {}).get("take") or FIRST_TAKE)
    except (TypeError, ValueError):
        return FIRST_TAKE


def _clean_layout(tab: dict) -> dict:
    """A tab's layout settings as saved, each one the app has and inside its limits (in place)."""
    for key in ("card_style", "evidence_card_style"):
        if tab.get(key) not in CARD_STYLES:
            tab[key] = DEFAULT_STYLE
    if isinstance(tab.get("scatter"), bool):
        tab["scatter"] = OLD_SCATTER if tab["scatter"] else 0
    for key, (default, low, high) in (("seed", SEED), ("order_seed", ORDER_SEED), ("float_distance", FLOAT_DISTANCE), ("float_speed", FLOAT_SPEED),
                                      *((k, v[:3]) for k, v in STANDEE_SETTINGS.items())):
        value = tab.get(key)
        tab[key] = max(low, min(high, value)) if isinstance(value, int) and not isinstance(value, bool) else default
    tab["standee_center"] = bool(tab.get("standee_center", True))
    if tab.get("shape") not in SHAPES:
        tab["shape"] = "grid"
    return tab


def _state(raw) -> dict:
    """A tab's state in a take, as saved (missing keys at their defaults)."""
    raw = raw if isinstance(raw, dict) else {}
    state = {**new_state(), **{k: v for k, v in raw.items() if k not in TAB_LAYOUT}}
    state["turn"] = {"actor_id": None, "round": 0, **(state.get("turn") if isinstance(state.get("turn"), dict) else {})}
    state["order"] = [int(a) for a in state.get("order") or []]
    own = state.pop("own", None)
    state.pop("_base", None)
    own = {k: v for k, v in (own if isinstance(own, dict) else {}).items() if k in OWN}
    if own.get("shape") not in (None, *SHAPES):
        del own["shape"]
    if own:
        state["own"] = own  # a layout of its own is made whole from the scene's tab (normalize)
    return state


def _note(raw, note_id: int) -> dict:
    return {"id": note_id, "title": str(raw.get("title") or "").strip()[:NOTE_TITLE] or "Note",
            "text": str(raw.get("text") or "")[:NOTE_TEXT]}


def _choice(value, options, label):
    if value not in options:
        raise BadRequest(f"{label} must be one of {list(options)}")
    return value


def _int(value, label: str) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        raise BadRequest(f"{label} must be a number") from None


def defeat_counters(type_def: TypeDef) -> list:
    """The counters that mean defeat at 0: the ones the template marks (`defeat`: Hit Points). A template that marks
    none (one from before the mark): its first counter."""
    counters = [a for a in type_def.attributes if a.type == "counter"]
    return [a for a in counters if a.defeat] or counters[:1]


def is_defeated(type_def: TypeDef, values: dict) -> bool:
    """A creature is defeated when a counter that means it is at 0 (not any counter: a spent spell slot isn't)."""
    for attr in defeat_counters(type_def):
        counter = values.get(attr.key)
        if isinstance(counter, dict) and counter.get("max", 0) > 0 and counter.get("current", 1) <= 0:
            return True
    return False


def actor_values(actor: StageActor) -> dict:
    """The values a card shows: the character's, with an instance's own changes on top."""
    instance = (actor.config or {}).get("instance") or {}
    return {**((actor.resource.attributes if actor.resource else None) or {}), **(instance.get("values") or {})}


from services.conditions import applied_of_actor, ref_of  # noqa: E402  (plan 76)


class ActorsScene(SetType):
    # Plan 75: the undo's steps (the active tab, the highlight aren't)
    step_commands = {"card.position": "Card moved · {set}", "card.show": "Shown or hidden · {set}",
                     "cards.show_all": "All shown or hidden · {set}", "order.move": "Turn order · {set}",
                     "order.set": "Turn order · {set}", "tab.add": "Tab added · {set}", "tab.delete": "Tab deleted · {set}",
                     "tab.move": "Tab moved · {set}", "tab.rename": "Tab renamed · {set}", "tab.set": "Tab settings · {set}",
                     "tab.own": "Tab settings · {set}",
                     "turn": "Turns · {set}", "review.confirm": "Conditions' effects confirmed · {set}",
                     "review.ignore": "Conditions' effects ignored · {set}", "review.line": "A condition's effect edited · {set}",
                     # Plan 96 (the live take, like the active tab, isn't)
                     "take.add": "Take added · {set}", "take.rename": "Take renamed · {set}", "take.move": "Take moved · {set}",
                     "take.delete": "Take deleted · {set}", "note.add": "Note added · {set}", "note.update": "Note edited · {set}",
                     "note.move": "Note moved · {set}", "note.delete": "Note deleted · {set}"}

    def step_label(self, stage_set: StageSet, name: str, args: dict) -> str | None:
        if name == "turn":
            return {"start": "Turns started", "next": "Next turn", "previous": "Previous turn", "prev": "Previous turn",
                    "end": "Turns ended"}.get(str(args.get("action")), "Turns") + f" · {stage_set.name}"
        return super().step_label(stage_set, name, args)

    key = "actors_scene"
    name = "Actors Scene"
    default_size = (1000, 520)
    uses_actors = True
    actor_kinds = ("character",)

    # -- config ---------------------------------------------------------------

    def default_config(self) -> dict:
        return {
            "templates": {},
            "card_shadow": CARD_SHADOW[0],
            "card_shadow_opacity": CARD_SHADOW_OPACITY[0],
            "active_tab": 1,
            "next_tab": 4,
            "tabs": [
                new_tab(1, "Exploration"),
                new_tab(2, "Dialog", shape="boundary", neutral=20),
                new_tab(3, "Combat", shape="bar", turn_controls=True),
            ],
        }

    def initial_config(self, ctx: RenderContext) -> dict:
        """A new scene: the Saga template's starting tabs (names, layouts, turns), else the app's three. Tabs with
        turns are ordered by the template's turn order (DnD Lite: initiative)."""
        config = self.default_config()
        starting = ctx.ruleset.saga_template.get("actors_tabs") or []
        if starting:
            config["tabs"] = [new_tab(i + 1, t["name"], shape=t["layout"], turn_controls=t["turns"],
                                      **({"neutral": 20} if t["layout"] == "boundary" else {}))
                              for i, t in enumerate(starting)]
            config["next_tab"] = len(starting) + 1
        turn_order = ctx.ruleset.saga_template.get("turn_order")
        if turn_order:
            for tab in config["tabs"]:
                if tab.get("turn_controls"):
                    tab["order_by"] = turn_order
        return config

    def normalize(self, config: dict | None) -> dict:
        result = {**self.default_config(), **copy.deepcopy(config or {})}
        tabs = [new_tab(int(t.get("id", i + 1)), str(t.get("name") or "Tab"), **{
            k: v for k, v in t.items() if k not in ("id", "name")}) for i, t in enumerate(result.get("tabs") or [])]
        if not tabs:
            tabs = [new_tab(1, "Scene")]
        # Card styles were the scene's (before plan 36): a tab saved before takes them
        scene_style = result.pop("card_style", None)
        scene_style = scene_style if scene_style in CARD_STYLES else DEFAULT_STYLE
        scene_evidence = result.pop("evidence_card_style", None)
        for raw, tab in zip(result.get("tabs") or [], tabs):
            if "card_style" not in raw:
                tab["card_style"] = scene_style
            if "evidence_card_style" not in raw:
                tab["evidence_card_style"] = scene_evidence if scene_evidence in CARD_STYLES else tab["card_style"]
            if "top" in tab:  # "distance to top" (before plan 34) is the top margin; its old default becomes 50
                old = tab.pop("top")
                if "margin_top" not in raw:
                    tab["margin_top"] = DEFAULT_MARGIN if old == OLD_DEFAULT_TOP else old
        for tab in tabs:
            _clean_layout(tab)
        ids = [t["id"] for t in tabs]
        if result.get("active_tab") not in ids:
            result["active_tab"] = ids[0]
        result["next_tab"] = max(int(result.get("next_tab") or 0), max(ids) + 1)
        # Plan 96: the takes (a config without them, from before or from default_config: the tabs' state is Take 1's)
        takes: list[dict] = []
        note_ids: list[int] = []
        for i, raw in enumerate(t for t in result.get("takes") or [] if isinstance(t, dict)):
            try:
                take_id = int(raw.get("id") or 0)
            except (TypeError, ValueError):
                take_id = 0
            if take_id < 1 or any(t["id"] == take_id for t in takes):
                take_id = max([t["id"] for t in takes] + [0]) + 1
            states = raw.get("tabs") if isinstance(raw.get("tabs"), dict) else {}
            notes = []
            for note in raw.get("notes") or []:
                if isinstance(note, dict) and isinstance(note.get("id"), int) and note["id"] not in note_ids:
                    notes.append(_note(note, note["id"]))
                    note_ids.append(note["id"])
            takes.append({"id": take_id, "name": str(raw.get("name") or "").strip()[:60] or f"Take {i + 1}",
                          "notes": notes, "tabs": {str(t["id"]): _state(states.get(str(t["id"]))) for t in tabs}})
        if not takes:
            takes = [{"id": FIRST_TAKE, "name": "Take 1", "notes": [], "tabs": {str(t["id"]): _state(t) for t in tabs}}]
        result["tabs"] = [{k: v for k, v in t.items() if k in TAB_LAYOUT} for t in tabs]
        for take in takes:  # a take's own layout is whole: what it lacks is the tab's
            for t in result["tabs"]:
                own = take["tabs"][str(t["id"])].get("own") or {}
                if any(k in own for k in OWN_LAYOUT):
                    whole = _clean_layout({k: own.get(k, t[k]) for k in OWN_LAYOUT})
                    take["tabs"][str(t["id"])]["own"] = {**whole, **({"order_by": own["order_by"]} if "order_by" in own else {})}
        result["takes"] = takes
        take_ids = [t["id"] for t in takes]
        if result.get("take") not in take_ids:
            result["take"] = take_ids[0]
        result["next_take"] = max(int(result.get("next_take") or 0), max(take_ids) + 1)
        result["next_note"] = max(int(result.get("next_note") or 0), max(note_ids, default=0) + 1)
        return result

    # -- takes (plan 96) ------------------------------------------------------

    def _take(self, config: dict, take_id) -> dict:
        """A take of a normalized config (None: the live one)."""
        take_id = config["take"] if take_id is None else _int(take_id, "take_id")
        take = next((t for t in config["takes"] if t["id"] == take_id), None)
        if take is None:
            raise BadRequest("Unknown take")
        return take

    @staticmethod
    def _scene(config: dict, take: dict) -> dict:
        """A take's scene: the config with its tabs merged with the take's state (copies: _keep saves them)."""
        tabs = []
        for t in config["tabs"]:
            tab = {**copy.deepcopy(t), **copy.deepcopy(take["tabs"].get(str(t["id"])) or new_state())}
            own = tab.get("own") or {}
            if own:  # the take's own layout or order, over the tab's (kept aside for _keep)
                tab["_base"] = {k: tab[k] for k in own}
                tab.update(own)
            tabs.append(tab)
        return {**config, "tabs": tabs}

    @staticmethod
    def _keep(config: dict, take: dict, scene: dict) -> None:
        """A take's scene saved back: the tabs' layout and the active tab to the scene, their state to the take; a tab
        added gets a fresh state in the other takes, a tab deleted leaves them."""
        config["active_tab"], config["next_tab"] = scene["active_tab"], scene["next_tab"]
        # (a setting the take has its own of goes to the take, the tab keeping its own)
        config["tabs"] = [{k: (t.get("_base") or {}).get(k, v) if k in (t.get("own") or {}) else v
                           for k, v in t.items() if k in TAB_LAYOUT} for t in scene["tabs"]]
        take["tabs"] = {}
        for t in scene["tabs"]:
            state = {k: v for k, v in t.items() if k not in TAB_LAYOUT and k not in ("_base", "own")}
            if t.get("own"):
                state["own"] = {k: t[k] for k in t["own"]}
            take["tabs"][str(t["id"])] = state
        for other in config["takes"]:
            if other is not take:
                other["tabs"] = {str(t["id"]): other["tabs"].get(str(t["id"])) or new_state() for t in scene["tabs"]}

    def live_scene(self, config: dict | None) -> dict:
        """The live take's scene (tabs with their order, turn, highlight...): what the rest of the app reads."""
        config = self.normalize(config)
        return self._scene(config, self._take(config, None))

    def in_live_take(self, stage_set: StageSet, actor: StageActor) -> bool:
        return take_of(actor) == self.normalize(stage_set.config)["take"]

    def in_play(self, stage_set: StageSet, actor: StageActor, shown: dict | None = None) -> bool:
        """In the take the asking screen has open (the DM's, maybe one being prepared), else the live one."""
        config = self.normalize(stage_set.config)
        take = (shown or {}).get("take")
        if not any(t["id"] == take for t in config["takes"]):
            take = config["take"]
        return take_of(actor) == take

    def validate_config(self, config: dict, current: dict | None = None) -> dict:
        result = self.normalize(current)
        for key, value in (config or {}).items():
            if key == "templates":
                # Per character type: a template id, or null for the type's default. Partial updates merge.
                if not isinstance(value, dict):
                    raise BadRequest("templates must be an object")
                templates = dict(result.get("templates") or {})
                for type_key, template_id in value.items():
                    if template_id is None:
                        templates.pop(str(type_key), None)
                    else:
                        templates[str(type_key)] = _int(template_id, "A template id")
                result[key] = templates
            elif key in ("card_shadow", "card_shadow_opacity"):
                _, low, high = CARD_SHADOW if key == "card_shadow" else CARD_SHADOW_OPACITY
                result[key] = max(low, min(high, _int(value, "Card shadow size" if key == "card_shadow" else "Card shadow opacity")))
            else:
                raise BadRequest(f"Unknown setting '{key}': tab settings change through the scene's commands")
        return result

    # -- Saga templates (plan 41): the tabs' settings and the templates per type (by name); no cards ---------

    def template_config(self, config: dict, refs: TemplateRefs) -> dict:
        config = self.normalize(config)
        templates = {}
        for type_key, template_id in (config.get("templates") or {}).items():
            name = refs.name("display_template", template_id)
            if name is not None:
                templates[type_key] = name
        # Takes and notes are content: never in a template (plan 96)
        tabs = [{"id": t["id"], "name": t["name"], **{k: t[k] for k in TAB_TEMPLATE if k in t}} for t in config["tabs"]]
        return {"templates": templates, "active_tab": config["active_tab"], "tabs": tabs,
                "card_shadow": config["card_shadow"], "card_shadow_opacity": config["card_shadow_opacity"]}

    def config_from_template(self, ctx: RenderContext, settings: dict, refs: TemplateRefs) -> dict:
        config = self.initial_config(ctx)
        settings = settings if isinstance(settings, dict) else {}
        raw_tabs = settings.get("tabs") if isinstance(settings.get("tabs"), list) else []
        tabs: list[dict] = []
        for raw in [t for t in raw_tabs if isinstance(t, dict)][:MAX_TABS]:
            tab_id = raw.get("id")
            if isinstance(tab_id, bool) or not isinstance(tab_id, int) or tab_id < 1 or any(t["id"] == tab_id for t in tabs):
                tab_id = max((t["id"] for t in tabs), default=0) + 1
            tab = new_tab(tab_id, str(raw.get("name") or "").strip()[:60] or f"Tab {len(tabs) + 1}")
            for key in TAB_TEMPLATE:
                if key in raw:
                    try:
                        self._set_tab(ctx, tab, {key: raw[key]})
                    except (BadRequest, TypeError, ValueError):
                        pass  # a bad setting (or an order by a variable this Saga lacks) stays at its default
            tabs.append(tab)
        if tabs:
            config["tabs"] = tabs
            config["next_tab"] = max(t["id"] for t in tabs) + 1
            active = settings.get("active_tab")
            config["active_tab"] = active if any(t["id"] == active for t in tabs) else tabs[0]["id"]
        templates = {}
        for type_key, name in (settings.get("templates") or {}).items() if isinstance(settings.get("templates"), dict) else []:
            template_id = refs.id("display_template", name)
            if template_id is not None and ("character", str(type_key)) in ctx.ruleset.types:
                templates[str(type_key)] = template_id
        config["templates"] = templates
        for key in ("card_shadow", "card_shadow_opacity"):
            if key in settings:
                try:
                    config[key] = self.validate_config({key: settings[key]}, config)[key]
                except (BadRequest, TypeError, ValueError):
                    pass
        return self.normalize(config)

    def _tab(self, config: dict, tab_id) -> dict:
        tab_id = config["active_tab"] if tab_id is None else _int(tab_id, "tab_id")
        tab = next((t for t in config["tabs"] if t["id"] == tab_id), None)
        if tab is None:
            raise BadRequest("Unknown tab")
        return tab

    def _sort_keys(self, ctx: RenderContext) -> dict[str, tuple[str, str]]:
        """The values a tab can be ordered by (plan 38): any number, counter or calculated variable characters
        have (key: (name, type))."""
        return ctx.ruleset.sort_variables("character")

    @staticmethod
    def sort_values(ctx: RenderContext | None, actor: StageActor, keys: dict[str, str | None]) -> dict[str, float]:
        """A card's values to order by ({key: type}): numbers, counters' current values, calculated values (worked
        out once for the card); keys it has no number for are left out."""
        values = actor_values(actor)
        if ctx is not None and actor.resource is not None:  # plan 76: its conditions' modifiers (initiative...)
            from services.conditions import applied_of_actor as applied_of, effective

            values = effective(ctx.ruleset, actor.resource, values, applied_of(actor))[0]
        if ctx is not None and ctx.displays is not None and actor.resource is not None and "calculated" in keys.values():
            from services.calculated import resource_values

            values = {**values, **resource_values(ctx.displays.db, ctx.ruleset, actor.resource, values)}
        out: dict[str, float] = {}
        for key in keys:
            value = values.get(key)
            if isinstance(value, dict):
                value = value.get("current")
            if isinstance(value, (int, float)) and not isinstance(value, bool):
                out[key] = value
        return out

    def _set_tab(self, ctx: RenderContext, tab: dict, changes: dict) -> None:
        for key, value in changes.items():
            if key == "name":
                tab["name"] = str(value or "").strip()[:60] or tab["name"]
            elif key == "shape":
                tab["shape"] = _choice(value, SHAPES, "Layout")
            elif key == "flow":
                tab["flow"] = _choice(value, FLOWS, "Initiative flow")
            elif key == "scatter":
                tab["scatter"] = max(0, min(MAX_SCATTER, _int(value, "Scatter")))
            elif key == "neutral":
                tab["neutral"] = max(0, min(MAX_NEUTRAL, _int(value, "Neutral zone")))
            elif key in ("spacing", "spacing_y"):
                tab[key] = max(0, min(MAX_SPACING, _int(value, "Spacing")))
            elif key in ("margin_top", "margin_sides"):
                tab[key] = max(0, min(MAX_MARGIN, _int(value, "Margin")))
            elif key in ("seed", "order_seed", "float_distance", "float_speed"):
                _, low, high = {"seed": SEED, "order_seed": ORDER_SEED, "float_distance": FLOAT_DISTANCE, "float_speed": FLOAT_SPEED}[key]
                tab[key] = max(low, min(high, _int(value, {"seed": "Seed", "order_seed": "Random order", "float_distance": "Float distance",
                                                           "float_speed": "Float speed"}[key])))
            elif key in STANDEE_SETTINGS:
                _, low, high, label = STANDEE_SETTINGS[key]
                tab[key] = max(low, min(high, _int(value, label)))
            elif key == "standee_center":
                tab[key] = bool(value)
            elif key == "card_size":
                tab[key] = max(CARD_SIZE[1], min(CARD_SIZE[2], _int(value, "Card size")))
            elif key == "current_size":
                tab[key] = max(CURRENT_SIZE[1], min(CURRENT_SIZE[2], _int(value, "Current turn card size")))
            elif key == "card_style":
                tab[key] = _choice(value, CARD_STYLES, "Default card style")
            elif key == "evidence_card_style":
                tab[key] = _choice(value, CARD_STYLES, "Evidence card style")
            elif key == "turn_controls":
                tab["turn_controls"] = bool(value)
            elif key == "order_by":
                if value not in (CUSTOM, BY_GROUP, BY_GROUP_RANDOM) and value not in self._sort_keys(ctx):
                    raise BadRequest("Order by your order, by group or a sortable value")
                tab["order_by"] = value
            else:
                raise BadRequest(f"Unknown tab setting '{key}'")

    # -- actors ---------------------------------------------------------------

    @staticmethod
    def _tabs_of(actor: StageActor) -> dict:
        return dict((actor.config or {}).get("tabs") or {})

    def _shown(self, actor: StageActor, tab_id: int) -> bool:
        return bool((self._tabs_of(actor).get(str(tab_id)) or {}).get("shown"))

    @staticmethod
    def _put(actor: StageActor, tab_id: int, **changes) -> None:
        config = copy.deepcopy(actor.config or {})
        tabs = config.setdefault("tabs", {})
        tabs[str(tab_id)] = {**(tabs.get(str(tab_id)) or {}), **changes}
        actor.config = config

    @staticmethod
    def _leave(actor: StageActor, tab_id: int) -> None:
        config = copy.deepcopy(actor.config or {})
        (config.get("tabs") or {}).pop(str(tab_id), None)
        actor.config = config

    def place_actors(self, ctx: RenderContext, stage_set: StageSet, resources: list[Resource],
                     options: dict) -> list[StageActor]:
        """Into a take (options' take_id, else the live one; every tab), revealed only in the tab they're added from
        ("Add and reveal"). Instanceable characters always become a new instance (numbered per take); others are at
        most once in a take."""
        config = self.normalize(stage_set.config)
        tab = self._tab(config, options.get("tab_id"))
        take_id = self._take(config, options.get("take_id"))["id"]
        shown = not options.get("hidden", True)
        sources = list(options.get("sources") or [])
        existing = [a for a in stage_set.actors if take_of(a) == take_id]
        numbers: dict[int, int] = {}
        for actor in existing:
            instance = (actor.config or {}).get("instance")
            if instance and actor.resource_id is not None:
                numbers[actor.resource_id] = max(numbers.get(actor.resource_id, 0), int(instance.get("number") or 0))
        created: list[StageActor] = []
        for index, resource in enumerate(resources):
            source = sources[index] if index < len(sources) else None
            base: dict = {"tabs": {str(tab["id"]): {"shown": shown}}, "take": take_id}
            if source is not None:
                base["group_id"] = source
            if resource.instanceable:
                numbers[resource.id] = numbers.get(resource.id, 0) + 1
                created.append(StageActor(resource_id=resource.id, resource=resource, position={}, visibility={}, config={
                    **base, "instance": {"number": numbers[resource.id], "values": {}},
                }))
                continue
            same = next((a for a in existing + created
                         if a.resource_id == resource.id and not (a.config or {}).get("instance")), None)
            if same is None:
                created.append(StageActor(resource_id=resource.id, resource=resource, position={}, visibility={},
                                          config=base))
            elif shown:
                self._put(same, tab["id"], shown=True)  # already in the scene: "Add and reveal" reveals it here
        return created

    def validate_actor_config(self, ctx: RenderContext, config: dict, current: dict | None = None) -> dict:
        if config:
            raise BadRequest("Cards have no settings of their own: use the scene's commands or the display templates")
        return dict(current or {})

    def after_change(self, ctx: RenderContext, stage_set: StageSet) -> None:
        """Players see a card when it's in the live take and shown in the active tab. The actor's visibility mirrors
        that, so the rest of the app (grab attention, opening a sheet from the live Stage) keeps one rule."""
        config = self.normalize(stage_set.config)
        active = config["active_tab"]
        hidden = {"groups": [], "members": []}
        for actor in stage_set.actors:
            wanted = dict(ctx.everyone) if take_of(actor) == config["take"] and self._shown(actor, active) else hidden
            if normalize(actor.visibility) != normalize(wanted):
                actor.visibility = wanted

    @staticmethod
    def _states(config: dict) -> list[dict]:
        """Every tab's state in every take."""
        return [state for take in config["takes"] for state in take["tabs"].values()]

    def forget_actor(self, config: dict, actor_id: int) -> dict:
        config = self.normalize(config)
        for tab in self._states(config):
            tab["order"] = [a for a in tab["order"] if a != actor_id]
            if tab["turn"]["actor_id"] == actor_id:
                tab["turn"] = {**tab["turn"], "actor_id": None}
            if tab["highlight_actor_id"] == actor_id:
                tab["highlight_actor_id"], tab["spotlight"] = None, False
            if tab.get("holding") == actor_id:
                tab["holding"] = None
        return config

    @staticmethod
    def _remap(tab: dict, id_map: dict[int, int]) -> None:
        """A tab's state with its creatures' new ids (a copied Stage, a copied take)."""
        tab["order"] = [id_map[a] for a in tab["order"] if a in id_map]
        tab["turn"] = {"actor_id": id_map.get(tab["turn"]["actor_id"]), "round": tab["turn"]["round"]}
        if tab["turn"]["actor_id"] is None:
            tab["turn"]["round"] = 0
        tab["highlight_actor_id"] = id_map.get(tab["highlight_actor_id"])
        tab["spotlight"] = tab["spotlight"] and tab["highlight_actor_id"] is not None
        if tab.get("holding") is not None:
            tab["holding"] = id_map.get(tab["holding"])

    def copy_config(self, config: dict, id_map: dict[int, int]) -> dict:
        config = self.normalize(config)
        for tab in self._states(config):
            self._remap(tab, id_map)
        return config

    # -- order and turns ------------------------------------------------------

    def _cast(self, stage_set: StageSet, take_id: int) -> list[StageActor]:
        """A take's creatures: the same in every tab."""
        return [a for a in stage_set.actors if a.resource is not None and take_of(a) == take_id]

    def ordered(self, actors: list[StageActor], tab: dict, ctx: RenderContext | None = None) -> list[StageActor]:
        """Custom order (new cards last), or by a value, highest first, ties in the custom order."""
        custom = {actor_id: i for i, actor_id in enumerate(tab["order"])}
        result = sorted(actors, key=lambda a: (custom.get(a.id, len(custom)), a.sort_order, a.id))
        if tab["order_by"] == BY_GROUP_RANDOM:
            # Groups by name, each one's creatures in an order drawn from the seed (the same for every viewer)
            import hashlib

            names = self._group_names(ctx, result)
            seed = tab.get("order_seed", ORDER_SEED[0])
            drawn = {a.id: hashlib.sha256(f"{seed}:{a.id}".encode()).hexdigest() for a in result}
            result.sort(key=lambda a: (names.get(a.id) is None, (names.get(a.id) or "").lower(), drawn[a.id]))
        elif tab["order_by"] == BY_GROUP:
            names = self._group_names(ctx, result)
            result.sort(key=lambda a: (names.get(a.id) is None, (names.get(a.id) or "").lower(),
                                       ((a.resource.name if a.resource is not None else "") or "").lower()))
        elif tab["order_by"] != CUSTOM:
            key = tab["order_by"]
            kind = (ctx.ruleset.sort_variables("character").get(key) or (None, None))[1] if ctx is not None else None
            values = {a.id: self.sort_values(ctx, a, {key: kind}).get(key) for a in result}
            result.sort(key=lambda a: (values[a.id] is None, -(values[a.id] or 0)))
        return result

    @staticmethod
    def _group_names(ctx: RenderContext | None, actors: list[StageActor]) -> dict[int, str]:
        """Plan 113: the group each card is listed under: its first character group by name among those with another
        creature of these in it; none: left out (they go last)."""
        if ctx is None or ctx.displays is None:
            return {}
        out: dict[int, str] = {}
        groups = sorted(ctx.displays.groups, key=lambda g: ((g.name or "").lower(), g.id))
        members = {g.id: {link.resource_id for link in g.members} for g in groups}
        for actor in actors:
            for group in groups:
                if actor.resource_id in members[group.id] and any(
                        other is not actor and other.resource_id in members[group.id] for other in actors):
                    out[actor.id] = group.name or ""
                    break
        return out

    def _defeated(self, ctx: RenderContext, actor: StageActor) -> bool:
        from services.conditions import applied_of_actor, effective

        resource = actor.resource
        return is_defeated(ctx.ruleset.def_for(resource), effective(ctx.ruleset, resource, actor_values(actor), applied_of_actor(actor))[0])

    def _turn(self, ctx: RenderContext, stage_set: StageSet, take_id: int, tab: dict, action: str,
              result: CommandResult | None = None) -> None:
        """Start, Next, Previous, End (a take's tab). Plan 76: a defeated creature is skipped unless its conditions keep
        its turn (Dying) or fire on it (held on it for their moment: on Confirm it plays on or passes); the cues fired
        make a moment for the DM's review (conditions' time passes at once)."""
        from services.conditions import turn_mode

        _choice(action, TURN_ACTIONS, "Turn action")
        actors = self.ordered(self._cast(stage_set, take_id), tab, ctx)
        ids = [a.id for a in actors]
        defeated = {a.id for a in actors if self._defeated(ctx, a)}
        modes = {a.id: turn_mode(ctx.ruleset, a) for a in actors if a.id in defeated}
        alive = {i for i in ids if i not in defeated or modes.get(i) in ("keeps_turn", "fires")}
        before = dict(tab["turn"])
        turn = tab["turn"]
        if action == "end" or not alive:
            tab["turn"] = {"actor_id": None, "round": 0}
        elif action == "start" or turn["actor_id"] not in ids:
            tab["turn"] = {"actor_id": next(i for i in ids if i in alive), "round": 1}
            action = "start"
        else:
            step = 1 if action == "next" else -1
            index, round_ = ids.index(turn["actor_id"]), max(1, int(turn["round"] or 1))
            for _ in range(len(ids)):
                index += step
                if index >= len(ids):
                    index, round_ = 0, round_ + 1
                elif index < 0:
                    index, round_ = len(ids) - 1, max(1, round_ - 1)
                if ids[index] in alive:
                    break
            tab["turn"] = {"actor_id": ids[index], "round": round_}
        now = tab["turn"]["actor_id"]
        tab["holding"] = now if now in defeated and modes.get(now) == "fires" else None
        self._fire(ctx, stage_set, take_id, tab, action, before, actors, defeated, result)

    def _fire(self, ctx: RenderContext, stage_set: StageSet, take_id: int, tab: dict, action: str, before: dict,
              actors: list[StageActor], defeated: set[int], result: CommandResult | None) -> None:
        """Plan 76: the turn control's cues on the cast's conditions: a moment kept for the review (with the Saga's
        Review effects off: applied at once, its asks still waiting), reminders told at once."""
        from services import conditions as cs
        from services.access import get_saga, saga_settings

        if ctx.displays is None or not actors:
            return
        db = ctx.displays.db
        saga_id = actors[0].resource.saga_id if actors[0].resource else None
        if saga_id is None:
            return
        moment, reminders = cs.fire_turn(db, ctx.ruleset, saga_id, tab, action, before, tab["turn"], actors, defeated)
        if reminders is not None and result is not None:
            result.notices.update(cs.notices(db, saga_id, reminders["label"], cs.reminder_lines(reminders["lines"])))
        if moment is None:
            return
        if not saga_settings(get_saga(db, saga_id))["conditions_review"]:
            self._confirm(ctx, stage_set, take_id, tab, {**moment, "lines": [l for l in moment["lines"] if l["kind"] != "ask"]},
                          result, remove=False)
            moment["lines"] = [l for l in moment["lines"] if l["kind"] == "ask"]
            if not moment["lines"]:
                return
        tab["moments"] = (tab.get("moments") or [])[-(cs.MAX_MOMENTS - 1):] + [moment]

    def _confirm(self, ctx: RenderContext, stage_set: StageSet, take_id: int, tab: dict, moment: dict,
                 result: CommandResult | None, remove: bool = True) -> None:
        """A moment's ticked lines applied (one change); notices to the DM and players; a held turn plays on or passes."""
        from models import SagaMember
        from services import conditions as cs

        db = ctx.displays.db
        member = db.get(SagaMember, ctx.viewer.member_id) if ctx.viewer.member_id else None
        saga_id = member.saga_id if member else None
        if member is None:
            return
        done = cs.confirm(db, ctx.ruleset, member, saga_id, moment)
        if remove:
            tab["moments"] = [m for m in tab.get("moments") or [] if m["id"] != moment["id"]]
        if done and result is not None:
            for mid, message in cs.notices(db, saga_id, moment.get("label") or "Conditions", done).items():
                if mid in result.notices:
                    result.notices[mid]["lines"] += message["lines"]
                else:
                    result.notices[mid] = message
        held = tab.get("holding")
        if held is not None and any(l.get("bearer") == ["instance", held] or l.get("ref") == ["instance", held] for l in moment.get("lines", [])):
            actor = next((a for a in stage_set.actors if a.id == held), None)
            tab["holding"] = None
            if actor is not None and self._defeated(ctx, actor):
                self._turn(ctx, stage_set, take_id, tab, "next", result)  # still defeated: its turn ends, the next one's starts

    # -- commands -------------------------------------------------------------

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict) -> CommandResult | None:
        config = self.normalize(stage_set.config)
        result = CommandResult()
        if name.startswith(("take.", "note.")):
            self._take_command(ctx, stage_set, config, name, args, result)
            stage_set.config = config
            return result
        # Plan 96: the other commands act on one take's scene (take_id; default: the live take)
        take = self._take(config, args.get("take_id"))
        scene = self._scene(config, take)
        actors = {a.id: a for a in stage_set.actors if take_of(a) == take["id"]}

        def actor_arg() -> StageActor:
            actor = actors.get(_int(args.get("actor_id"), "actor_id"))
            if actor is None:
                raise BadRequest("Card not found")
            return actor

        if name == "tab.switch":
            scene["active_tab"] = self._tab(scene, args.get("tab_id"))["id"]
        elif name == "tab.add":
            if len(scene["tabs"]) >= MAX_TABS:
                raise BadRequest(f"At most {MAX_TABS} tabs")
            active = self._tab(scene, None)  # a new tab draws its cards as the active one does
            tab = new_tab(scene["next_tab"], str(args.get("name") or "").strip()[:60] or f"Tab {len(scene['tabs']) + 1}",
                          card_style=active["card_style"], evidence_card_style=active["evidence_card_style"])
            scene["next_tab"] += 1
            scene["tabs"].append(tab)
        elif name == "tab.rename":
            self._set_tab(ctx, self._tab(scene, args.get("tab_id")), {"name": args.get("name")})
        elif name == "tab.move":
            tab = self._tab(scene, args.get("tab_id"))
            scene["tabs"].remove(tab)
            to = max(0, min(len(scene["tabs"]), _int(args.get("to"), "to")))
            scene["tabs"].insert(to, tab)
        elif name == "tab.delete":
            tab = self._tab(scene, args.get("tab_id"))
            if len(scene["tabs"]) == 1:
                raise BadRequest("A scene keeps at least one tab")
            scene["tabs"].remove(tab)
            if scene["active_tab"] == tab["id"]:
                scene["active_tab"] = scene["tabs"][0]["id"]
            for actor in stage_set.actors:
                self._leave(actor, tab["id"])  # the creatures stay in the scene (every take's)
        elif name == "tab.set":
            changes = args.get("changes")
            if not isinstance(changes, dict):
                raise BadRequest("changes must be an object")
            self._set_tab(ctx, self._tab(scene, args.get("tab_id")), changes)
        elif name == "tab.own":
            # This take has its own of the tab's layout (key "layout": its type and all its settings) or of its order
            # (key "order_by"): own true starts from the values in effect, false goes back to the tab's
            tab = self._tab(scene, args.get("tab_id"))
            keys = OWN_LAYOUT if _choice(args.get("key"), ("layout", "order_by"), "Setting") == "layout" else ("order_by",)
            own = dict(tab.get("own") or {})
            base = dict(tab.get("_base") or {})
            for key in keys:
                if bool(args.get("own", True)):
                    if key not in own:
                        own[key], base[key] = tab[key], tab[key]
                elif key in own:
                    del own[key]
                    tab[key] = base.pop(key)
            tab["own"], tab["_base"] = own, base
        elif name == "card.show":
            tab = self._tab(scene, args.get("tab_id"))
            self._put(actor_arg(), tab["id"], shown=bool(args.get("shown", True)))
        elif name == "cards.show_all":
            tab = self._tab(scene, args.get("tab_id"))
            for actor in self._cast(stage_set, take["id"]):
                self._put(actor, tab["id"], shown=bool(args.get("shown", True)))
        elif name == "card.position":
            tab = self._tab(scene, args.get("tab_id"))
            actor = actor_arg()
            self._put(actor, tab["id"], position={"x": _int(args.get("x"), "x"), "y": _int(args.get("y"), "y")})
        elif name == "order.set":
            tab = self._tab(scene, args.get("tab_id"))
            if args.get("actor_ids") is not None:
                cast = {a.id for a in self._cast(stage_set, take["id"])}
                wanted = [_int(a, "actor id") for a in args["actor_ids"]]
                if set(wanted) != cast or len(wanted) != len(cast):
                    raise BadRequest("The order must list every card of the scene")
                tab["order"], tab["order_by"] = wanted, CUSTOM
            if args.get("by") is not None:
                self._set_tab(ctx, tab, {"order_by": args["by"]})
        elif name == "order.move":
            # Moving a card keeps the order the DM sees (even when sorted by a value) and makes the tab's order custom
            tab = self._tab(scene, args.get("tab_id"))
            ids = [a.id for a in self.ordered(self._cast(stage_set, take["id"]), tab, ctx)]
            actor = actor_arg()
            index = ids.index(actor.id)
            to = max(0, min(len(ids) - 1, index + _int(args.get("by", 1), "by")))
            ids.insert(to, ids.pop(index))
            tab["order"], tab["order_by"] = ids, CUSTOM
        elif name == "turn":
            self._turn(ctx, stage_set, take["id"], self._tab(scene, args.get("tab_id")), str(args.get("action")), result)
        elif name in ("review.confirm", "review.ignore", "review.line"):  # plan 76: the DM's review of conditions' moments
            tab = self._tab(scene, args.get("tab_id"))
            moments = tab.get("moments") or []
            which = args.get("moment_id")
            picked = list(moments) if which == "all" else [m for m in moments if m["id"] == which]
            if not picked and which != "all":  # all of none: nothing to do
                raise BadRequest("No such moment to review")
            if name == "review.confirm":
                for moment in picked:  # oldest first
                    self._confirm(ctx, stage_set, take["id"], tab, moment, result)
            elif name == "review.ignore":
                tab["moments"] = [m for m in moments if m not in picked]
            elif picked:
                lines = picked[0]["lines"]
                index = _int(args.get("index"), "index")
                if not 0 <= index < len(lines):
                    raise BadRequest("No such line")
                line = lines[index]
                for key in ("ticked", "half"):
                    if key in args:
                        line[key] = bool(args[key])
                if "amount" in args and line["kind"] == "change":
                    amount = args["amount"]
                    if isinstance(amount, bool) or not isinstance(amount, (int, float)) or not 0 <= amount <= 100000:
                        raise BadRequest("An amount is a number")
                    line["amount"] = amount
                if "choice" in args and line["kind"] == "ask":
                    line["choice"] = "ends" if args["choice"] == "ends" else "stays"
        elif name == "highlight":
            tab = self._tab(scene, args.get("tab_id"))
            actor_id = args.get("actor_id")
            if actor_id is not None:
                actor_id = actor_arg().id
            tab["highlight_actor_id"] = actor_id
            tab["spotlight"] = bool(args.get("spotlight", False)) and actor_id is not None
        else:
            raise BadRequest(f"Unknown command '{name}'")
        self._keep(config, take, scene)
        stage_set.config = config
        return result

    def _take_command(self, ctx: RenderContext, stage_set: StageSet, config: dict, name: str, args: dict,
                      result: CommandResult) -> None:
        """Plan 96: the takes (switch the live one, add, rename, move, delete) and their notes."""
        if name == "take.switch":
            config["take"] = self._take(config, args.get("take_id"))["id"]
        elif name == "take.add":
            if len(config["takes"]) >= MAX_TAKES:
                raise BadRequest(f"At most {MAX_TAKES} takes")
            source = self._take(config, args.get("from"))
            names = {t["name"] for t in config["takes"]}
            fallback = next(f"Take {n}" for n in range(len(names) + 1, len(names) + MAX_TAKES + 2) if f"Take {n}" not in names)
            take = {"id": config["next_take"],
                    "name": str(args.get("name") or "").strip()[:60] or (f"{source['name']} (copy)"[:60] if args.get("copy") else fallback),
                    "notes": [], "tabs": {key: new_state() for key in source["tabs"]}}
            config["next_take"] += 1
            if args.get("copy"):
                self._copy_take(ctx, stage_set, config, source, take)
            config["takes"].append(take)
            if args.get("live"):
                config["take"] = take["id"]
        elif name == "take.rename":
            take = self._take(config, args.get("take_id"))
            take["name"] = str(args.get("name") or "").strip()[:60] or take["name"]
        elif name == "take.move":
            take = self._take(config, args.get("take_id"))
            config["takes"].remove(take)
            to = max(0, min(len(config["takes"]), _int(args.get("to"), "to")))
            config["takes"].insert(to, take)
        elif name == "take.delete":
            take = self._take(config, args.get("take_id"))
            if len(config["takes"]) == 1:
                raise BadRequest("A scene keeps at least one take")
            config["takes"].remove(take)
            if config["take"] == take["id"]:
                config["take"] = config["takes"][0]["id"]
            result.delete_actor_ids.extend(a.id for a in stage_set.actors if take_of(a) == take["id"])  # its creatures go
        elif name == "note.add":
            take = self._take(config, args.get("take_id"))
            if len(take["notes"]) >= MAX_NOTES:
                raise BadRequest(f"At most {MAX_NOTES} notes in a take")
            take["notes"].append(_note(args, config["next_note"]))
            config["next_note"] += 1
        elif name in ("note.update", "note.move", "note.delete"):
            note_id = _int(args.get("note_id"), "note_id")
            take = next((t for t in config["takes"] if any(n["id"] == note_id for n in t["notes"])), None)
            if take is None:
                raise BadRequest("Note not found")
            notes = take["notes"]
            index = next(i for i, n in enumerate(notes) if n["id"] == note_id)
            if name == "note.update":
                notes[index] = _note({**notes[index], **{k: args[k] for k in ("title", "text") if k in args}}, note_id)
            elif name == "note.move":
                to = max(0, min(len(notes) - 1, index + _int(args.get("by", 1), "by")))
                notes.insert(to, notes.pop(index))
            else:
                notes.pop(index)
        else:
            raise BadRequest(f"Unknown command '{name}'")

    def _copy_take(self, ctx: RenderContext, stage_set: StageSet, config: dict, source: dict, take: dict) -> None:
        """A copy of a take: its creatures (new cards; instances keep their own values and numbers), where they're
        shown, the order, highlight and notes. Its turns start over."""
        originals = sorted((a for a in stage_set.actors if take_of(a) == source["id"]), key=lambda a: (a.sort_order, a.id))
        order = max((a.sort_order for a in stage_set.actors), default=0)
        copies: list[tuple[StageActor, StageActor]] = []
        for actor in originals:
            order += 1
            new = StageActor(resource_id=actor.resource_id, resource=actor.resource, position=dict(actor.position or {}),
                             visibility={"groups": [], "members": []}, sort_order=order,
                             config={**copy.deepcopy(actor.config or {}), "take": take["id"]})
            stage_set.actors.append(new)
            copies.append((actor, new))
        if copies and ctx.displays is not None:
            ctx.displays.db.flush()  # the copies' ids, for the order and highlight
        id_map = {old.id: new.id for old, new in copies}
        for key, state in source["tabs"].items():
            copied = {k: v for k, v in copy.deepcopy(state).items() if k not in ("moments", "holding", "cue_mark")}
            copied["turn"] = {"actor_id": None, "round": 0}
            self._remap(copied, id_map)
            take["tabs"][key] = copied
        for note in source["notes"]:
            take["notes"].append({**note, "id": config["next_note"]})
            config["next_note"] += 1

    # -- render ---------------------------------------------------------------

    def _card(self, ctx: RenderContext, resource: Resource, values: dict, template: tuple, style: str,
              number: int | None = None, seed: str | None = None, source_group: int | None = None,
              actor_id: int | None = None, conditions: list | None = None, creature: list | None = None) -> dict:
        from services.conditions import effective

        template_id, template_name, config = template
        applied = conditions if conditions is not None else list(resource.conditions or [])
        type_def = ctx.ruleset.def_for(resource)
        picture = None
        portrait_attr = type_def.picture()
        portrait = with_stand_in(ctx.ruleset, resource, resource.attributes or {}).get(portrait_attr.key) if portrait_attr else None
        standee = None
        if style != "none" and portrait and portrait.get("file_id"):
            picture = {"url": signed_file_url(portrait["file_id"]), "face": portrait.get("face"), "fill": portrait.get("fill")}
        if style == STANDEE:  # plan 116: its standee in use as a cutout (a picture or one of the app's silhouettes), by its height
            from services.resources import SILHOUETTES, height_of, picture_in_use, pictures_of

            pictures = pictures_of(ctx.ruleset, resource)
            own = picture_in_use(pictures, "standee")
            picture = {"url": signed_file_url(own["file_id"]), "face": own.get("face"), "fill": own.get("fill")} if own else None
            standee = {"ratio": own.get("ratio") if own else SILHOUETTES[pictures["standee"]], "height": height_of(resource),
                       "facing": (own.get("facing") if own else None) or "right",
                       "silhouette": None if own else pictures["standee"]}
        numbered = (lambda n: f"{n} {number}" if n and number else n)
        # On the Stage, a character's name is what the table sees: the alias, even for its controllers
        name = numbered(resource.name if ctx.viewer.is_admin else player_name(resource))
        book = ctx.displays
        group = book.group(resource, source_group)
        player_side = ctx.ruleset.type_def(resource.kind, resource.type).player
        card = {
            "resource_id": resource.id,
            "instance": number,
            "name": name,
            "type": resource.type,
            "side": "player" if player_side else "other",  # player characters' types: the players' side
            "style": style,
            "picture": picture,
            "frame": book.frame(resource),
            # Plan 59: its border as the template draws it in this card style (style, colour, width)
            "border": display.border(config, style, book.frame(resource), group.color if group is not None else None),
            "color": group.color if group is not None else None,
            "attributes": book.render(ctx.viewer, resource, values, config, style, seed or str(resource.id),
                                      name=name, group=group, conditions=applied, creature=creature),
            "defeated": is_defeated(type_def, effective(ctx.ruleset, resource, values, applied)[0]),
            "creature": creature or ["character", resource.id],  # plan 76: its conditions' creature
        }
        if standee is not None:
            card["standee"] = standee
        if style in display.SHEET_MODES:  # the sheet, drawn in the card (an instance: its own values)
            from services.displays import render_sheet

            card["sheet"] = render_sheet(book.db, ctx.viewer, ctx.ruleset, book, resource, config=config,
                                         instance={"values": values, "number": number} if number else None,
                                         actor_id=actor_id, source_group=source_group, conditions=applied)
        if ctx.viewer.is_admin:
            card.update({"real_name": numbered(resource.name), "player_name": numbered(player_name(resource)),
                         "template": {"id": template_id, "name": template_name},
                         "group": {"id": group.id, "name": group.name} if group is not None else None})
        return card

    def preview_card(self, ctx: RenderContext, resource: Resource, config: dict, style: str) -> dict:
        """A card for the template editor's preview (no scene, no actor)."""
        return {"id": 0, "position": {}, **self._card(ctx, resource, resource.attributes or {}, (None, "", config), style)}

    def _tab_out(self, ctx: RenderContext, cast: list[StageActor], tab: dict, admin: bool) -> dict:
        cast = self.ordered(cast, tab, ctx)
        if not admin:
            cast = [a for a in cast if self._shown(a, tab["id"])]
        ids = [a.id for a in cast]
        sequence = list(ids)  # in order, before rotating: who goes first
        turn = dict(tab["turn"])
        if turn["actor_id"] not in ids:
            turn["actor_id"] = None  # players don't learn that a hidden creature is acting
        if tab["flow"] == "rotate" and tab["shape"] in FLOW_SHAPES and turn["actor_id"] in ids:
            start = ids.index(turn["actor_id"])
            ids = ids[start:] + ids[:start]  # the creature whose turn it is comes first
        highlight = tab["highlight_actor_id"] if tab["highlight_actor_id"] in ids else None
        out = {
            "id": tab["id"], "name": tab["name"], "shape": tab["shape"], "flow": tab["flow"], "scatter": tab["scatter"],
            "neutral": tab["neutral"], "spacing": tab["spacing"], "spacing_y": tab["spacing_y"],
            "margin_top": tab["margin_top"], "margin_sides": tab["margin_sides"], "card_size": tab["card_size"],
            "seed": tab.get("seed", SEED[0]), "order_seed": tab.get("order_seed", ORDER_SEED[0]), "float_distance": tab.get("float_distance", FLOAT_DISTANCE[0]),
            "float_speed": tab.get("float_speed", FLOAT_SPEED[0]),
            "current_size": tab["current_size"], "card_style": style_of(tab),
            **{key: tab.get(key, limits[0]) for key, limits in STANDEE_SETTINGS.items()},
            "standee_center": bool(tab.get("standee_center", True)),
            "evidence_card_style": tab["evidence_card_style"],
            "order_by": tab["order_by"], "turn": turn, "highlight_actor_id": highlight,
            # what this take has its own of: the tab's layout (its type and all its settings), its order
            "own": [name for name, key in (("layout", "shape"), ("order_by", "order_by")) if key in (tab.get("own") or {})],
            "spotlight": bool(tab["spotlight"] and highlight is not None), "card_ids": ids,
        }
        if admin:
            out.update({"order": tab["order"], "sequence": sequence, "turn_controls": tab["turn_controls"],
                        # Plan 76: conditions' moments waiting for the DM's review (oldest first), a turn held on a defeated
                        # creature's conditions
                        "moments": tab.get("moments") or [], "holding": tab.get("holding")})
        return out

    def render(self, ctx: RenderContext, stage_set: StageSet, actors: list[StageActor]) -> dict:
        """Players: the live take's active tab. The DM: the live take's scene, and (plan 96) every take with its notes
        and how many creatures it has; plan 115: one other take's scene, the one their screen prepares
        (`ctx.shown`), never all of them."""
        admin = ctx.viewer.is_admin
        config = self.normalize(stage_set.config)
        sort_keys = self._sort_keys(ctx)
        live = self._take(config, None)
        content = self._take_out(ctx, config, live, [a for a in actors if take_of(a) == live["id"]], admin, sort_keys)
        # The cards' drop shadow (the scene's, for every viewer): px and %
        content["card_shadow"] = {"size": config["card_shadow"], "opacity": config["card_shadow_opacity"]}
        if admin:
            prepared = ctx.shown_of(stage_set.id, "take")
            content.update({
                "take": live["id"],
                "takes": [{"id": t["id"], "name": t["name"], "notes": t["notes"],
                           "count": sum(1 for a in actors if take_of(a) == t["id"] and a.resource_id is not None),
                           **({"scene": self._take_out(ctx, config, t, [a for a in actors if take_of(a) == t["id"]], True, sort_keys)}
                              if t is not live and t["id"] == prepared else {})}
                          for t in config["takes"]],
                "sort_keys": [[k, name, kind] for k, (name, kind) in sort_keys.items()],  # [key, name, type]
                "turn_order": ctx.ruleset.saga_template.get("turn_order"),  # the value typed in the order tray
                "config": {k: v for k, v in config.items() if k != "takes"},
            })
        return content

    def _take_out(self, ctx: RenderContext, config: dict, take: dict, actors: list[StageActor], admin: bool,
                  sort_keys: dict) -> dict:
        """A take's content: its active tab (the scene's), its cards; the DM: every tab."""
        scene = self._scene(config, take)
        active = self._tab(scene, None)
        cast = [a for a in actors if a.resource is not None]
        tab = self._tab_out(ctx, cast, active, admin)
        # Inactive characters (resting, retired) stay off the Set: players don't get them; the DM sees them marked
        inactive = {a.id for a in cast if a.resource.active is False}
        if not admin:
            tab["card_ids"] = [i for i in tab["card_ids"] if i not in inactive]
        wanted = cast if admin else [a for a in cast if a.id in set(tab["card_ids"])]
        # Card styles are the tab's: cards come in the active tab's, with the other looks they need ("looks"): the
        # DM's tabs' styles (Build shows any tab), and the card in evidence (a turn bar's current creature) in its
        # tab's evidence style (the DM: in any tab; players: the active one)
        base = style_of(active)
        tabs_seen = scene["tabs"] if admin else [active]
        every = {style_of(t) for t in tabs_seen}
        in_evidence: dict[int, set[str]] = {}
        for t in tabs_seen:
            if t["shape"] == "bar" and t["turn"]["actor_id"]:
                in_evidence.setdefault(t["turn"]["actor_id"], set()).add(t["evidence_card_style"])
        cards = []
        for actor in wanted:
            resource = actor.resource
            instance = (actor.config or {}).get("instance") or {}
            values = actor_values(actor)
            seed = f"{resource.id}:{actor.id}" if instance else str(resource.id)
            template = ctx.displays.template_for(resource, config["templates"])
            drawn = (lambda style: self._card(ctx, resource, values, template, style, instance.get("number"), seed,
                                              (actor.config or {}).get("group_id"), actor.id, applied_of_actor(actor), ref_of(actor)))
            card = {
                "id": actor.id,
                "position": (self._tabs_of(actor).get(str(active["id"])) or {}).get("position") or {},
                **drawn(base),
            }
            looks = sorted((every | in_evidence.get(actor.id, set())) - {base})
            if looks:
                card["looks"] = {style: {k: v for k, v in drawn(style).items()
                                         if k in ("style", "picture", "attributes", "sheet", "standee")} for style in looks}
            if admin:
                own = self._tabs_of(actor)
                card["tabs"] = {t["id"]: {"shown": bool((own.get(str(t["id"])) or {}).get("shown")),
                                          "position": (own.get(str(t["id"])) or {}).get("position") or {}}
                                for t in scene["tabs"]}
                card["hidden"] = not self._shown(actor, active["id"])
                card["instanceable"] = bool(resource.instanceable)
                card["inactive"] = actor.id in inactive
                card["sort_values"] = self.sort_values(ctx, actor, {k: kind for k, (_, kind) in sort_keys.items()})
            cards.append(card)
        # Which cards stand together is how the order by group lists them (the Standee layout's group gap)
        listed = self._group_names(ctx, cast if admin else wanted)
        numbers = {name: n + 1 for n, name in enumerate(sorted(set(listed.values()), key=str.lower))}
        for card in cards:
            card["cluster"] = numbers.get(listed.get(card["id"]))
        if not admin:
            order = {actor_id: i for i, actor_id in enumerate(tab["card_ids"])}
            cards.sort(key=lambda c: order[c["id"]])
        content = {"active_tab": active["id"], "tab": tab, "cards": cards}
        if admin:
            content["tabs"] = [self._tab_out(ctx, cast, t, True) for t in scene["tabs"]]
        return content
