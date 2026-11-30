"""Actors Scene: characters as cards, in tabs (Exploration, Dialog, Combat...). The main Set for showing
characters; it replaced the first version's Creature panel. See docs/concepts/stages.md ("Actors Scene").

- The scene holds the default card style and the evidence card style (the card in evidence: a turn bar's current
  creature), the templates per character type, its creatures (the cast: the same in every tab) and the active tab (what
  players see). A card style is a card mode (face, full, none) or a sheet mode (immersive, informative: the sheet
  drawn in the card).
- Each tab holds, per creature, whether players see it there and its free position
  (actor.config["tabs"][tab_id] = {"shown", "position"}; missing: hidden), and its layout, order, turn and
  highlight.
- actor.config["group_id"]: the group a creature was added with (its color, the Group element).
- Actors of instanceable characters are instances: actor.config["instance"] = {"number", "values"}, the
  values changed on the Stage (the rest follows the character).

Players only ever receive the active tab: its shown cards, in order, with values filtered by the display
templates (balls carry only the level), no sort values, no other tab.
"""
import copy

from domain import display
from domain.ruleset import TypeDef
from domain.visibility import normalize
from models import Resource, StageActor, StageSet
from services.errors import BadRequest
from services.resources import player_name
from services.security import signed_file_url
from set_types.base import CommandResult, RenderContext, SetType, TemplateRefs

SHAPES = ("grid", "row", "column", "circle", "bar", "boundary", "free")
FLOWS = ("static", "rotate")
FLOW_SHAPES = ("grid", "row", "column", "circle")
TURN_ACTIONS = ("start", "next", "previous", "end")
CARD_STYLES = display.CARD_MODES + display.SHEET_MODES
DEFAULT_STYLE = "face"
DEFAULT_SPACING = 14
MAX_SPACING = 300
DEFAULT_MARGIN = 50  # top margin (the scene's top to the first cards) and sides margin (the edges to the cards)
OLD_DEFAULT_TOP = 16  # the "distance to top" tabs had before (plan 34): it becomes the new default
MAX_MARGIN = 600
CARD_SIZE = (100, 50, 200)  # % of a card's size: default, lowest, highest
CURRENT_SIZE = (170, 50, 300)  # the turn bar's current card, % of a card's size (it still fits the room)
MAX_SCATTER = 80  # boundary: each card's random shift, up to this many px each way
OLD_SCATTER = 12  # what "scatter on" (a yes/no before) becomes
MAX_NEUTRAL = 80  # boundary: % of the width, in the middle, with no cards
MAX_TABS = 12
CUSTOM = "custom"
# A tab's settings a Saga template keeps (plan 41): never its cards' order, turn, highlight or spotlight
TAB_TEMPLATE = ("shape", "flow", "scatter", "neutral", "spacing", "spacing_y", "margin_top", "margin_sides",
                "card_size", "current_size", "card_style", "evidence_card_style", "turn_controls", "order_by")


def new_tab(tab_id: int, name: str, **settings) -> dict:
    tab = {
        "id": tab_id, "name": name, "shape": "grid", "flow": "static", "scatter": 0, "neutral": 0,
        # spacing: between cards (grid, row, turn bar: horizontal); spacing_y: vertical (grid, turn bar)
        "spacing": DEFAULT_SPACING, "spacing_y": DEFAULT_SPACING, "margin_top": DEFAULT_MARGIN,
        "margin_sides": DEFAULT_MARGIN, "card_size": CARD_SIZE[0], "current_size": CURRENT_SIZE[0],
        # how its cards are drawn, and the card in evidence (the turn bar's current creature)
        "card_style": DEFAULT_STYLE, "evidence_card_style": DEFAULT_STYLE,
        "order_by": CUSTOM, "order": [], "turn_controls": False, "turn": {"actor_id": None, "round": 0},
        "highlight_actor_id": None, "spotlight": False,
    }
    tab.update(settings)
    return tab


def _choice(value, options, label):
    if value not in options:
        raise BadRequest(f"{label} must be one of {list(options)}")
    return value


def _int(value, label: str) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        raise BadRequest(f"{label} must be a number") from None


def is_defeated(type_def: TypeDef, values: dict) -> bool:
    for attr in type_def.attributes:
        counter = values.get(attr.key) if attr.type == "counter" else None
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
                     "turn": "Turns · {set}", "review.confirm": "Conditions' effects confirmed · {set}",
                     "review.ignore": "Conditions' effects ignored · {set}", "review.line": "A condition's effect edited · {set}"}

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
            for key in ("card_style", "evidence_card_style"):
                if tab.get(key) not in CARD_STYLES:
                    tab[key] = DEFAULT_STYLE
            if isinstance(tab.get("scatter"), bool):
                tab["scatter"] = OLD_SCATTER if tab["scatter"] else 0
            tab["turn"] = {"actor_id": None, "round": 0, **(tab.get("turn") or {})}
            tab["order"] = [int(a) for a in tab.get("order") or []]
        result["tabs"] = tabs
        ids = [t["id"] for t in tabs]
        if result.get("active_tab") not in ids:
            result["active_tab"] = ids[0]
        result["next_tab"] = max(int(result.get("next_tab") or 0), max(ids) + 1)
        return result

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
        tabs = [{"id": t["id"], "name": t["name"], **{k: t[k] for k in TAB_TEMPLATE if k in t}} for t in config["tabs"]]
        return {"templates": templates, "active_tab": config["active_tab"], "tabs": tabs}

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
                if value != CUSTOM and value not in self._sort_keys(ctx):
                    raise BadRequest("Order by your order or a sortable value")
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
        """Into the scene (every tab), revealed only in the tab they're added from ("Add and reveal"). Instanceable
        characters always become a new instance; others are at most once in the scene."""
        config = self.normalize(stage_set.config)
        tab = self._tab(config, options.get("tab_id"))
        shown = not options.get("hidden", True)
        sources = list(options.get("sources") or [])
        existing = list(stage_set.actors)
        numbers: dict[int, int] = {}
        for actor in existing:
            instance = (actor.config or {}).get("instance")
            if instance and actor.resource_id is not None:
                numbers[actor.resource_id] = max(numbers.get(actor.resource_id, 0), int(instance.get("number") or 0))
        created: list[StageActor] = []
        for index, resource in enumerate(resources):
            source = sources[index] if index < len(sources) else None
            base: dict = {"tabs": {str(tab["id"]): {"shown": shown}}}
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
        """Players see a card when it's shown in the active tab. The actor's visibility mirrors that, so the rest
        of the app (grab attention, opening a sheet from the live Stage) keeps one rule."""
        config = self.normalize(stage_set.config)
        active = config["active_tab"]
        hidden = {"groups": [], "members": []}
        for actor in stage_set.actors:
            wanted = dict(ctx.everyone) if self._shown(actor, active) else hidden
            if normalize(actor.visibility) != normalize(wanted):
                actor.visibility = wanted

    def forget_actor(self, config: dict, actor_id: int) -> dict:
        config = self.normalize(config)
        for tab in config["tabs"]:
            tab["order"] = [a for a in tab["order"] if a != actor_id]
            if tab["turn"]["actor_id"] == actor_id:
                tab["turn"] = {**tab["turn"], "actor_id": None}
            if tab["highlight_actor_id"] == actor_id:
                tab["highlight_actor_id"], tab["spotlight"] = None, False
        return config

    def copy_config(self, config: dict, id_map: dict[int, int]) -> dict:
        config = self.normalize(config)
        for tab in config["tabs"]:
            tab["order"] = [id_map[a] for a in tab["order"] if a in id_map]
            tab["turn"] = {"actor_id": id_map.get(tab["turn"]["actor_id"]), "round": tab["turn"]["round"]}
            if tab["turn"]["actor_id"] is None:
                tab["turn"]["round"] = 0
            tab["highlight_actor_id"] = id_map.get(tab["highlight_actor_id"])
            tab["spotlight"] = tab["spotlight"] and tab["highlight_actor_id"] is not None
        return config

    # -- order and turns ------------------------------------------------------

    def _cast(self, stage_set: StageSet, tab: dict | None = None) -> list[StageActor]:
        """The scene's creatures: the same in every tab."""
        return [a for a in stage_set.actors if a.resource is not None]

    def ordered(self, actors: list[StageActor], tab: dict, ctx: RenderContext | None = None) -> list[StageActor]:
        """Custom order (new cards last), or by a value, highest first, ties in the custom order."""
        custom = {actor_id: i for i, actor_id in enumerate(tab["order"])}
        result = sorted(actors, key=lambda a: (custom.get(a.id, len(custom)), a.sort_order, a.id))
        if tab["order_by"] != CUSTOM:
            key = tab["order_by"]
            kind = (ctx.ruleset.sort_variables("character").get(key) or (None, None))[1] if ctx is not None else None
            values = {a.id: self.sort_values(ctx, a, {key: kind}).get(key) for a in result}
            result.sort(key=lambda a: (values[a.id] is None, -(values[a.id] or 0)))
        return result

    def _defeated(self, ctx: RenderContext, actor: StageActor) -> bool:
        from services.conditions import applied_of_actor, effective

        resource = actor.resource
        return is_defeated(ctx.ruleset.def_for(resource), effective(ctx.ruleset, resource, actor_values(actor), applied_of_actor(actor))[0])

    def _turn(self, ctx: RenderContext, stage_set: StageSet, tab: dict, action: str, result: CommandResult | None = None) -> None:
        """Start, Next, Previous, End. Plan 76: a defeated creature is skipped unless its conditions keep its turn
        (Dying) or fire on it (held on it for their moment: on Confirm it plays on or passes); the cues fired make a
        moment for the DM's review (conditions' time passes at once)."""
        from services.conditions import turn_mode

        _choice(action, TURN_ACTIONS, "Turn action")
        actors = self.ordered(self._cast(stage_set, tab), tab, ctx)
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
        self._fire(ctx, stage_set, tab, action, before, actors, defeated, result)

    def _fire(self, ctx: RenderContext, stage_set: StageSet, tab: dict, action: str, before: dict,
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
            self._confirm(ctx, stage_set, tab, {**moment, "lines": [l for l in moment["lines"] if l["kind"] != "ask"]}, result,
                          remove=False)
            moment["lines"] = [l for l in moment["lines"] if l["kind"] == "ask"]
            if not moment["lines"]:
                return
        tab["moments"] = (tab.get("moments") or [])[-(cs.MAX_MOMENTS - 1):] + [moment]

    def _confirm(self, ctx: RenderContext, stage_set: StageSet, tab: dict, moment: dict, result: CommandResult | None,
                 remove: bool = True) -> None:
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
                self._turn(ctx, stage_set, tab, "next", result)  # still defeated: its turn ends, the next one's starts

    # -- commands -------------------------------------------------------------

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict) -> CommandResult | None:
        config = self.normalize(stage_set.config)
        result = CommandResult()
        actors = {a.id: a for a in stage_set.actors}

        def actor_arg() -> StageActor:
            actor = actors.get(_int(args.get("actor_id"), "actor_id"))
            if actor is None:
                raise BadRequest("Card not found")
            return actor

        if name == "tab.switch":
            config["active_tab"] = self._tab(config, args.get("tab_id"))["id"]
        elif name == "tab.add":
            if len(config["tabs"]) >= MAX_TABS:
                raise BadRequest(f"At most {MAX_TABS} tabs")
            active = self._tab(config, None)  # a new tab draws its cards as the active one does
            tab = new_tab(config["next_tab"], str(args.get("name") or "").strip()[:60] or f"Tab {len(config['tabs']) + 1}",
                          card_style=active["card_style"], evidence_card_style=active["evidence_card_style"])
            config["next_tab"] += 1
            config["tabs"].append(tab)
        elif name == "tab.rename":
            self._set_tab(ctx, self._tab(config, args.get("tab_id")), {"name": args.get("name")})
        elif name == "tab.move":
            tab = self._tab(config, args.get("tab_id"))
            config["tabs"].remove(tab)
            to = max(0, min(len(config["tabs"]), _int(args.get("to"), "to")))
            config["tabs"].insert(to, tab)
        elif name == "tab.delete":
            tab = self._tab(config, args.get("tab_id"))
            if len(config["tabs"]) == 1:
                raise BadRequest("A scene keeps at least one tab")
            config["tabs"].remove(tab)
            if config["active_tab"] == tab["id"]:
                config["active_tab"] = config["tabs"][0]["id"]
            for actor in stage_set.actors:
                self._leave(actor, tab["id"])  # the creatures stay in the scene
        elif name == "tab.set":
            changes = args.get("changes")
            if not isinstance(changes, dict):
                raise BadRequest("changes must be an object")
            self._set_tab(ctx, self._tab(config, args.get("tab_id")), changes)
        elif name == "card.show":
            tab = self._tab(config, args.get("tab_id"))
            self._put(actor_arg(), tab["id"], shown=bool(args.get("shown", True)))
        elif name == "cards.show_all":
            tab = self._tab(config, args.get("tab_id"))
            for actor in self._cast(stage_set, tab):
                self._put(actor, tab["id"], shown=bool(args.get("shown", True)))
        elif name == "card.position":
            tab = self._tab(config, args.get("tab_id"))
            actor = actor_arg()
            self._put(actor, tab["id"], position={"x": _int(args.get("x"), "x"), "y": _int(args.get("y"), "y")})
        elif name == "order.set":
            tab = self._tab(config, args.get("tab_id"))
            if args.get("actor_ids") is not None:
                cast = {a.id for a in self._cast(stage_set, tab)}
                wanted = [_int(a, "actor id") for a in args["actor_ids"]]
                if set(wanted) != cast or len(wanted) != len(cast):
                    raise BadRequest("The order must list every card of the scene")
                tab["order"], tab["order_by"] = wanted, CUSTOM
            if args.get("by") is not None:
                self._set_tab(ctx, tab, {"order_by": args["by"]})
        elif name == "order.move":
            # Moving a card keeps the order the DM sees (even when sorted by a value) and makes it custom
            tab = self._tab(config, args.get("tab_id"))
            ids = [a.id for a in self.ordered(self._cast(stage_set, tab), tab, ctx)]
            actor = actor_arg()
            index = ids.index(actor.id)
            to = max(0, min(len(ids) - 1, index + _int(args.get("by", 1), "by")))
            ids.insert(to, ids.pop(index))
            tab["order"], tab["order_by"] = ids, CUSTOM
        elif name == "turn":
            self._turn(ctx, stage_set, self._tab(config, args.get("tab_id")), str(args.get("action")), result)
        elif name in ("review.confirm", "review.ignore", "review.line"):  # plan 76: the DM's review of conditions' moments
            tab = self._tab(config, args.get("tab_id"))
            moments = tab.get("moments") or []
            which = args.get("moment_id")
            picked = list(moments) if which == "all" else [m for m in moments if m["id"] == which]
            if not picked and which != "all":  # all of none: nothing to do
                raise BadRequest("No such moment to review")
            if name == "review.confirm":
                for moment in picked:  # oldest first
                    self._confirm(ctx, stage_set, tab, moment, result)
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
            tab = self._tab(config, args.get("tab_id"))
            actor_id = args.get("actor_id")
            if actor_id is not None:
                actor_id = actor_arg().id
            tab["highlight_actor_id"] = actor_id
            tab["spotlight"] = bool(args.get("spotlight", False)) and actor_id is not None
        else:
            raise BadRequest(f"Unknown command '{name}'")
        stage_set.config = config
        return result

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
        portrait = (resource.attributes or {}).get(portrait_attr.key) if portrait_attr else None
        if style != "none" and portrait and portrait.get("file_id"):
            picture = {"url": signed_file_url(portrait["file_id"]), "face": portrait.get("face")}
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

    def _tab_out(self, ctx: RenderContext, stage_set: StageSet, tab: dict, admin: bool) -> dict:
        cast = self.ordered(self._cast(stage_set, tab), tab, ctx)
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
            "current_size": tab["current_size"], "card_style": tab["card_style"],
            "evidence_card_style": tab["evidence_card_style"],
            "order_by": tab["order_by"], "turn": turn, "highlight_actor_id": highlight,
            "spotlight": bool(tab["spotlight"] and highlight is not None), "card_ids": ids,
        }
        if admin:
            out.update({"order": tab["order"], "sequence": sequence, "turn_controls": tab["turn_controls"],
                        # Plan 76: conditions' moments waiting for the DM's review (oldest first), a turn held on a defeated
                        # creature's conditions
                        "moments": tab.get("moments") or [], "holding": tab.get("holding")})
        return out

    def render(self, ctx: RenderContext, stage_set: StageSet, actors: list[StageActor]) -> dict:
        admin = ctx.viewer.is_admin
        config = self.normalize(stage_set.config)
        active = self._tab(config, None)
        sort_keys = self._sort_keys(ctx)
        tab = self._tab_out(ctx, stage_set, active, admin)
        # Inactive characters (resting, retired) stay off the Set: players don't get them; the DM sees them marked
        inactive = {a.id for a in actors if a.resource is not None and a.resource.active is False}
        if not admin:
            tab["card_ids"] = [i for i in tab["card_ids"] if i not in inactive]
        wanted = [a for a in actors if a.resource is not None] if admin else \
            [a for a in actors if a.id in set(tab["card_ids"])]
        # Card styles are the tab's: cards come in the active tab's, with the other looks they need ("looks"): the
        # DM's tabs' styles (Build shows any tab), and the card in evidence (a turn bar's current creature) in its
        # tab's evidence style (the DM: in any tab; players: the active one)
        base = active["card_style"]
        tabs_seen = config["tabs"] if admin else [active]
        every = {t["card_style"] for t in tabs_seen}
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
                                         if k in ("style", "picture", "attributes", "sheet")} for style in looks}
            if admin:
                own = self._tabs_of(actor)
                card["tabs"] = {t["id"]: {"shown": bool((own.get(str(t["id"])) or {}).get("shown")),
                                          "position": (own.get(str(t["id"])) or {}).get("position") or {}}
                                for t in config["tabs"]}
                card["hidden"] = not self._shown(actor, active["id"])
                card["instanceable"] = bool(resource.instanceable)
                card["inactive"] = actor.id in inactive
                card["sort_values"] = self.sort_values(ctx, actor, {k: kind for k, (_, kind) in sort_keys.items()})
            cards.append(card)
        if not admin:
            order = {actor_id: i for i, actor_id in enumerate(tab["card_ids"])}
            cards.sort(key=lambda c: order[c["id"]])
        content = {"active_tab": active["id"], "tab": tab, "cards": cards}
        if admin:
            content.update({
                "tabs": [self._tab_out(ctx, stage_set, t, True) for t in config["tabs"]],
                "sort_keys": [[k, name, kind] for k, (name, kind) in sort_keys.items()],  # [key, name, type]
                "turn_order": ctx.ruleset.saga_template.get("turn_order"),  # the value typed in the order tray
                "config": config,
            })
        return content
