"""The contract every Set type implements. The Stage core only talks to Sets through it.

Adding a Set type = one module here + one folder in frontend/src/stage/sets/, registered in both
registries. See docs/concepts/stages.md.
"""
import copy
from dataclasses import dataclass, field
from typing import Any

from domain.ruleset import Ruleset
from domain.visibility import Viewer
from models import Resource, StageActor, StageSet
from services.errors import BadRequest


@dataclass
class RenderContext:
    viewer: Viewer
    ruleset: Ruleset
    secret: str
    # The Saga's display templates (services.displays.DisplayBook): how characters are displayed
    displays: Any = None
    # The visibility "all players" in this Saga (viewers see what players see) (for types that show things to everyone or nobody)
    everyone: dict = field(default_factory=lambda: {"groups": [], "members": []})
    # Locations' maps for this viewer (services.locations.MapBook)
    maps: Any = None
    # Relationship graphs (services.relationships.RelationshipBook)
    relationships: Any = None
    # EFX environments (services.environments.EfxBook)
    efx: Any = None
    # Plan 141: the effects that play for what is done (services.action_effects.ActionEffectBook)
    action_effects: Any = None
    # Timelines as known by member groups, the calendar (services.events.EventBook)
    events: Any = None
    # The Saga's uploads (services.stages.FileBook): a picture added on the spot (actor.config["temp_file_id"]: the
    # Stage core deletes it with its actor, Set or Stage)
    files: Any = None
    # The Saga's members: name, colour and dice style (services.stages.MemberBook)
    members: Any = None
    # Plan 115: what the DM's screen shows of each Set beyond what players see, by Set id (the take being prepared:
    # {"take": id}; the desktop: {"desk": id}), from the request (`X-SagaCraft-Shown`). A Set type renders only what
    # players see plus what is named here; never anything for a viewer who isn't the DM
    shown: dict = field(default_factory=dict)

    def shown_of(self, set_id: int, key: str) -> int | None:
        value = (self.shown.get(set_id) or {}).get(key) if self.viewer.is_admin else None
        return value if isinstance(value, int) and not isinstance(value, bool) else None


@dataclass
class TemplateRefs:
    """The Saga's own things a Set's settings point to (plan 41): by id in a Saga, by name in a Saga template file.
    Kinds: "member_group" (a default group by its key, others by name), "display_template" (characters'),
    "fog_preset". `name` turns an id into its name for a file (None: not this Saga's); `id` a name back."""
    names: dict[str, dict[int, str]] = field(default_factory=dict)
    ids: dict[str, dict[str, int]] = field(default_factory=dict)

    def name(self, kind: str, value: Any) -> str | None:
        if isinstance(value, bool) or not isinstance(value, int):
            return None
        return self.names.get(kind, {}).get(value)

    def id(self, kind: str, value: Any) -> int | None:
        return self.ids.get(kind, {}).get(value) if isinstance(value, str) else None

    def names_of(self, kind: str, values: Any) -> list[str]:
        out = [self.name(kind, v) for v in (values if isinstance(values, list) else [])]
        return [n for n in out if n is not None]

    def ids_of(self, kind: str, values: Any) -> list[int]:
        out = [self.id(kind, v) for v in (values if isinstance(values, list) else [])]
        return list(dict.fromkeys(i for i in out if i is not None))


@dataclass
class CommandResult:
    """What a command asks the Stage core to do beyond changing the Set (the core owns the database)."""
    delete_actor_ids: list[int] = field(default_factory=list)
    # Plan 76: messages for members (conditions' notices: {member id: message}), sent by the route
    notices: dict = field(default_factory=dict)


class SetType:
    key: str = ""
    name: str = ""
    default_size: tuple[int, int] = (800, 500)
    uses_actors: bool = False
    actor_kinds: tuple[str, ...] = ()
    # Where a new Set goes among the layers: below the Sets of a higher depth (backgrounds 0-1, most Sets 2,
    # foregrounds 3, overlays 4)
    depth: int = 2
    # A backdrop covers the other Sets on a canvas Stage when added
    backdrop: bool = False
    default_transparent: bool = False
    # Its place on an interface Stage when added (None: the default)
    default_screen: dict | None = None
    # Admins only when added (the DM's tools)
    private: bool = False
    # The config keys a Saga template keeps (plan 41): the Set's settings, never the Saga's content (resources,
    # actors, pictures) nor what happened live (rolls, turns). Ids of the Saga's own things go by name.
    template_settings: tuple[str, ...] = ()

    def default_config(self) -> dict:
        return {}

    def initial_config(self, ctx: RenderContext) -> dict:
        """Config of a new Set (may follow the Saga's ruleset)."""
        return self.default_config()

    def validate_config(self, config: dict, current: dict | None = None) -> dict:
        """Merge a (partial) config into the current one and return a valid config."""
        return {**self.default_config(), **(current or {})}

    def place_actors(self, ctx: RenderContext, stage_set: StageSet, resources: list[Resource],
                     options: dict) -> list[StageActor]:
        """New actors for these resources (not yet added). May also change existing actors (e.g. reveal them).
        options: hidden, tab_id, sources (per resource: the group it was added with, or None)."""
        hidden = options.get("hidden", True)
        return [StageActor(resource_id=r.id, position={}, config={},
                           visibility={"groups": [], "members": []} if hidden else dict(ctx.everyone))
                for r in resources]

    def validate_actor_config(self, ctx: RenderContext, config: dict, current: dict | None = None) -> dict:
        return {**(current or {})}

    def command(self, ctx: RenderContext, stage_set: StageSet, name: str, args: dict) -> CommandResult | None:
        """A named action on the Set (UX-6: buttons, shortcuts and later voice/AI send the same)."""
        raise BadRequest(f"Unknown command '{name}'")

    # Plan 75: which commands and acts are steps of the Stage's undo stack, with their labels ({set}: the Set's name).
    # Not named: not a step (views, the active tab, which location is shown, dice).
    step_commands: dict[str, str] = {}
    step_acts: dict[str, str] = {}

    def step_label(self, stage_set: StageSet, name: str, args: dict) -> str | None:
        """Plan 75: a command's label as a step of the Stage's undo (None: it isn't one)."""
        label = self.step_commands.get(name)
        return label.format(set=stage_set.name) if label else None

    def act_step_label(self, stage_set: StageSet, name: str, args: dict) -> str | None:
        label = self.step_acts.get(name)
        return label.format(set=stage_set.name) if label else None

    # Acts viewers may do too (plan 58: moving a token the DM lets anyone move); every other act is players' and the DM's
    viewer_acts: tuple[str, ...] = ()

    def act(self, ctx: RenderContext, stage_set: StageSet, member_id: int, name: str, args: dict) -> Any:
        """What members (players and the DM, not viewers but for `viewer_acts`) do on a Set of the live Stage (the
        dice tray, moving a token). The DM's own changes go through `command`. ctx.viewer is the member acting. It may
        return what happened, for the route to tell (the Map: a planned move's route, plan 59)."""
        raise BadRequest("Nothing to do on this Set")

    def attention_target(self, ctx: RenderContext, stage_set: StageSet, target: dict) -> dict:
        """Grab attention on something of the Set's own (e.g. map tiles). Returns the cleaned target, which the
        frontend's targetRect turns into a place to centre on."""
        raise BadRequest("This Set has no attention targets")

    def after_change(self, ctx: RenderContext, stage_set: StageSet) -> None:
        """Called after actors were added or a command ran (e.g. keep derived actor visibility in sync)."""

    def in_play(self, stage_set: StageSet, actor: StageActor, shown: dict | None = None) -> bool:
        """Whether an actor is part of what the asking screen has of this Set (plan 148, "Staged only"): a Set with
        several parts says no for the parts put away (`shown`: what that screen shows of the Set, as `shown_of`)."""
        return True

    def action_rolled(self, ctx: RenderContext, stage_set: StageSet, roll: dict) -> bool:
        """An action's dice, rolled when it ran (plan 37), for a Set on the live Stage that shows rolls (the dice
        roller; the Saga's settings say whether actions roll there). roll: {"member_id" (whose dice they are),
        "action" (its name), "formulas": [{"formula", "value", "dice": [{"sides", "value"}]}]}. True: the Set changed."""
        return False

    def ability_used(self, ctx: RenderContext, stage_set: StageSet, event: dict) -> bool:
        """Something was done (plan 122: a spell cast from a sheet; plan 139: any action run), for a Set on the live
        Stage that shows them. event: {"kind" (what it is like: domain/actions.KINDS), "by" (the character, by the
        name players see; none: a group's), "player", "color", "resource_id", "actor_ids" (its actors on this
        Stage), "name", "note", "level", "spell" (its sigil, or None)}. True: the Set changed."""
        return False

    def forget_actor(self, config: dict, actor_id: int) -> dict:
        """The Set's config once an actor is removed (drop references to it)."""
        return config

    def copy_config(self, config: dict, id_map: dict[int, int]) -> dict:
        """The config for a copy of the Set, where actor ids changed (old id -> new id)."""
        return config

    def template_config(self, config: dict, refs: TemplateRefs) -> dict:
        """The Set's settings for a Saga template file (an export, a built-in template): its template_settings.
        Types whose settings name the Saga's own things turn their ids into names (refs)."""
        return {k: copy.deepcopy(config[k]) for k in self.template_settings if k in (config or {})}

    def config_from_template(self, ctx: RenderContext, settings: dict, refs: TemplateRefs) -> dict:
        """A new Set's config from a template file's settings (names back to ids): each checked as the DM's change
        would be; one that isn't valid stays at its default (a file is never trusted)."""
        config = self.initial_config(ctx)
        for key in self.template_settings:
            if isinstance(settings, dict) and key in settings:
                try:
                    config = self.validate_config({key: settings[key]}, config)
                except (BadRequest, TypeError, ValueError, KeyError, AttributeError):
                    pass
        return config

    def render(self, ctx: RenderContext, stage_set: StageSet, actors: list[StageActor]) -> dict:
        """The Set's content for this viewer. Must never include what the viewer can't see."""
        return {}
