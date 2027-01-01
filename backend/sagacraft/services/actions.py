"""Running the Saga template's actions (domain/actions.py) on characters, items and groups: who may, the things an
action reaches (an item's owner, a character's party, a group's characters), and saving every change at once. Its
dice, when the Saga's settings say so, are thrown on the live Stage's dice roller (plan 37).
See docs/implementation/30-actions-and-calculated-variables.md and 37-display-and-action-upgrades.md."""
from __future__ import annotations

from typing import Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain import actions as rules
from domain.calculated import tidy as _tidy
from domain.ruleset import default_value
from domain.visibility import Viewer, rule_allows
from models import CharacterGroup, Resource, SagaMember, Stage, StageActor, StageSet
from services.access import get_saga, saga_settings, viewer_for
from services.calculated import groups_of, owners_of
from services.errors import BadRequest, Forbidden, NotFound
from services.resources import can_see_resource, controller_ids, ruleset_for, shown_name


class _World:
    """The things an action reaches, each loaded once (so changes add up), for one Saga. An instance (a Stage actor
    of an instanceable character: its own values on top of the character's) is a thing of its own ("instance")."""

    def __init__(self, db: Session, saga_id: int):
        self.db = db
        self.saga_id = saga_id
        self.ruleset = ruleset_for(db, saga_id)
        self.things: dict[tuple[str, int], rules.Thing] = {}
        self.rows: dict[tuple[str, int], Resource | CharacterGroup | StageActor] = {}
        # Plan 148 ("Staged only"): a group's characters are only the ones with a card on this Stage (None: all)
        self.only_stage: int | None = None
        self._staged: dict[int, list[StageActor]] | None = None
        # What a run on several groups already reached ("All"): a creature in two of them is reached once
        self.reached: set[tuple[str, int]] = set()

    def staged(self) -> dict[int, list[StageActor]]:
        """The actors on `only_stage`, by their character: hidden cards too, but only what the asking screen has of
        each Set (the Actors Scene: the take it has open, not the other takes' creatures)."""
        if self._staged is None:
            from services.realtime import shown
            from set_types import get_set_type

            self._staged = {}
            parts = shown.get() or {}
            rows = self.db.scalars(select(StageActor).join(StageSet, StageSet.id == StageActor.set_id)
                                   .where(StageSet.stage_id == self.only_stage, StageActor.resource_id.is_not(None))
                                   .order_by(StageActor.id)).all()
            for actor in rows:
                stage_set = actor.stage_set
                if not stage_set.off and get_set_type(stage_set.type).in_play(stage_set, actor, parts.get(stage_set.id)):
                    self._staged.setdefault(actor.resource_id, []).append(actor)
        return self._staged

    def _here(self, character: Resource, group: CharacterGroup) -> list[rules.Thing]:
        """Staged only: what of a group's character is on the Stage. An instanceable one: its instances there that
        came with this group or with none (never the character behind them); another: itself, when it has a card."""
        actors = self.staged().get(character.id, [])
        if character.instanceable:
            mine = [a for a in actors if (a.config or {}).get("instance") and (a.config or {}).get("group_id") in (group.id, None)]
            things = [self.instance(a) for a in mine]
        else:
            things = [self.resource(character)] if actors else []
        out = [t for t in things if (t.kind, t.id) not in self.reached]
        self.reached.update((t.kind, t.id) for t in out)
        return out

    def resource(self, resource: Resource) -> rules.Thing:
        ref = (resource.kind, resource.id)
        if ref not in self.things:
            attrs = self.ruleset.def_for(resource).attributes
            self.things[ref] = rules.Thing(resource.kind, resource.id, resource.name or "?", resource.type,
                                           _with_defaults(resource.attributes, attrs), {a.key: a.type for a in attrs},
                                           has=_has(resource))
            self.rows[ref] = resource
            if resource.kind == "character" and resource.conditions:  # plan 76: formulas read effective values
                self.things[ref].modify = self._modifier(resource, lambda: list(resource.conditions or []))
        return self.things[ref]

    def _modifier(self, resource: Resource, applied):
        from services.conditions import effective

        return lambda values: effective(self.ruleset, resource, values, applied())[0]

    def instance(self, actor: StageActor) -> rules.Thing:
        """An instance: the character's values with its own on top; its changes are saved as its own."""
        ref = ("instance", actor.id)
        if ref not in self.things:
            resource = actor.resource
            attrs = self.ruleset.def_for(resource).attributes
            own = ((actor.config or {}).get("instance") or {})
            values = {**(resource.attributes or {}), **(own.get("values") or {})}
            name = f"{resource.name or '?'} {own.get('number')}" if own.get("number") else (resource.name or "?")
            self.things[ref] = rules.Thing("instance", actor.id, name, resource.type, _with_defaults(values, attrs),
                                           {a.key: a.type for a in attrs}, has=_has(resource))
            self.rows[ref] = actor
            if own.get("conditions"):  # plan 76
                self.things[ref].modify = self._modifier(resource, lambda: list(((actor.config or {}).get("instance") or {}).get("conditions") or []))
        return self.things[ref]

    def instances(self, character: Resource, group: CharacterGroup) -> list[StageActor]:
        """The instances of an instanceable character that came with this group, on any of the Saga's Stages."""
        actors = self.db.scalars(select(StageActor).join(StageSet, StageActor.set_id == StageSet.id)
                                 .join(Stage, StageSet.stage_id == Stage.id)
                                 .where(Stage.saga_id == self.saga_id, StageActor.resource_id == character.id)
                                 .order_by(StageActor.id)).all()
        return [a for a in actors if (a.config or {}).get("instance") and (a.config or {}).get("group_id") == group.id]

    def group(self, group: CharacterGroup) -> rules.Thing:
        ref = ("group", group.id)
        if ref not in self.things:
            attrs = self.ruleset.group_attributes
            self.things[ref] = rules.Thing("group", group.id, group.name, None, _with_defaults(group.attributes, attrs),
                                           {a.key: a.type for a in attrs})
            self.rows[ref] = group
        return self.things[ref]

    def party(self, character: Resource) -> CharacterGroup | None:
        """A character's party: the active player party it's in, else a player party, else its first group."""
        groups = groups_of(self.db, character.id)
        return next((g for g in groups if g.player_party and g.active), None) or next((g for g in groups if g.player_party), None) \
            or (groups[0] if groups else None)

    def related(self, thing: rules.Thing, place: str) -> Iterable[rules.Thing]:
        row = self.rows[thing.ref]
        if place == "self":
            return [thing]
        if isinstance(row, StageActor):  # an instance: its group is the one it came with, else its character's party
            if place == "group":
                came = self.db.get(CharacterGroup, (row.config or {}).get("group_id") or 0)
                party = came if came is not None and came.saga_id == self.saga_id else self.party(row.resource)
                return [self.group(party)] if party is not None else []
            return []
        if place == "character":  # an item's owner(s)
            return [self.resource(c) for c in owners_of(self.db, self.ruleset, row)]
        if place == "group":  # a character's party, an item's owner's
            character = row if thing.kind == "character" else next(iter(owners_of(self.db, self.ruleset, row)), None)
            party = self.party(character) if character is not None else None
            return [self.group(party)] if party is not None else []
        if place == "group_characters":
            # Each character; an instanceable one: each of its instances that came with this group (their values are
            # what the table plays with), else the character itself
            ids = [m.resource_id for m in row.members]
            out: list[rules.Thing] = []
            for r in self.db.scalars(select(Resource).where(Resource.id.in_(ids)).order_by(Resource.id)).all():
                if self.only_stage is not None:  # only what is on the Stage
                    out.extend(self._here(r, row))
                    continue
                instances = self.instances(r, row) if r.instanceable else []
                out.extend([self.instance(a) for a in instances] if instances else [self.resource(r)])
            return out
        return []

    def save(self) -> list[rules.Change]:
        found = rules.changed(self.things.values())
        for change in found:
            row = self.rows[change.thing.ref]
            if isinstance(row, StageActor):  # an instance keeps only its own values
                config = dict(row.config or {})
                own = dict(config.get("instance") or {})
                own["values"] = {**(own.get("values") or {}), change.key: change.thing.values[change.key]}
                row.config = {**config, "instance": own}
            else:
                row.attributes = dict(change.thing.values)
                if isinstance(row, Resource):
                    from services.resources import rebake

                    rebake(self.ruleset, row)  # plan 100: what its build adds follows (Hit Points from Constitution)
        return found

    def character_of(self, row) -> Resource | None:
        """The character a row is (an instance: its character's), for who may see it and whose it is."""
        return row.resource if isinstance(row, StageActor) else row


def _has(resource: Resource) -> dict:
    """A character's archetypes' levels by key (plan 101: the actions that come with them)."""
    return {(p or {}).get("key"): (p or {}).get("level") or 1 for p in (resource.archetypes or []) if resource.kind == "character"}


def _with_defaults(values: dict | None, attrs) -> dict:
    """Its values, a number or counter it has none of (added to the template after it was made) at its default."""
    out = dict(values or {})
    for attr in attrs:
        if attr.type in rules.VALUE_TYPES and out.get(attr.key) is None:
            out[attr.key] = default_value(attr)
    return out


def _may_run(world: _World, viewer: Viewer, action: dict, row: Resource | CharacterGroup) -> bool:
    """Who may run an action on this thing (the DM always; viewers never)."""
    if viewer.is_admin:
        return True
    if viewer.role != "player" or action["who"] == "admins":
        return False
    if action["who"] == "players":
        return True
    me = viewer.member_id

    def controls(character: Resource) -> bool:
        return me in controller_ids(world.ruleset, character, viewer)

    def group_characters(group: CharacterGroup | None) -> list[Resource]:
        if group is None:
            return []
        ids = [m.resource_id for m in group.members]
        return list(world.db.scalars(select(Resource).where(Resource.id.in_(ids))).all()) if ids else []

    if isinstance(row, CharacterGroup):
        return any(controls(c) for c in group_characters(row))
    character = row if row.kind == "character" else next(iter(owners_of(world.db, world.ruleset, row)), None)
    if character is None:
        return False
    if action["who"] == "owner":
        return controls(character)
    return any(controls(c) for c in group_characters(world.party(character)))  # "group": anyone in its party


def _resource(db: Session, member: SagaMember, viewer: Viewer, resource_id: int) -> Resource:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.saga_id != member.saga_id or not can_see_resource(viewer, ruleset_for(db, member.saga_id), resource):
        raise NotFound("Resource not found")
    if resource.kind not in ("character", "item"):
        raise BadRequest("Actions are on characters, items and groups")
    return resource


def _group(db: Session, member: SagaMember, group_id: int) -> CharacterGroup:
    group = db.get(CharacterGroup, group_id)
    if group is None or group.saga_id != member.saga_id:
        raise NotFound("Group not found")
    return group


def _out(action: dict, can: bool) -> dict:
    return {"key": action["key"], "name": action["name"], "description": action["description"], "on": action["on"],
            "who": action["who"], "notify": action.get("notify", "user"), "activation": action.get("activation", ""),
            "archetypes": action.get("archetypes", []), "costs": action["costs"], "changes": action["changes"], "triggers": action["triggers"], "can": can,
            "conditions": action.get("conditions", []),
            "uses": action.get("uses"),  # plan 122: what it is a way to use
            "kind": action.get("kind", rules.DEFAULT_KIND),  # plan 139: what it is like
            **({"icon": action["icon"], "icon_color": action.get("icon_color")} if action.get("icon") else {}),  # plan 149
            "picks": any(l["target"] == "picked" for l in action.get("conditions", []))}  # plan 76: "On whom?"


def resource_actions(db: Session, member: SagaMember, resource_id: int) -> dict:
    """A character's or item's actions (the ones on its kind and type), and its party's for a character."""
    viewer = viewer_for(db, member)
    resource = _resource(db, member, viewer, resource_id)
    world = _World(db, member.saga_id)
    actions = world.ruleset.actions
    own = [_out(a, _may_run(world, viewer, a, resource)) for a in actions
           if a.get("listed", True) and rules.applies(a, resource.kind, resource.type, _has(resource))]
    out: dict = {"actions": own, "party": None}
    party = world.party(resource) if resource.kind == "character" else None
    if party is not None:
        listed = [_out(a, _may_run(world, viewer, a, party)) for a in actions if a["on"] == "group" and a.get("listed", True)]
        if viewer.is_admin or any(a["can"] for a in listed):
            out["party"] = {"id": party.id, "name": party.name, "actions": [a for a in listed if viewer.is_admin or a["can"]]}
    return out


def group_actions(db: Session, member: SagaMember, group_id: int) -> list[dict]:
    viewer = viewer_for(db, member)
    world = _World(db, member.saga_id)
    _group(db, member, group_id)
    if not viewer.is_admin:  # groups are the DM's: players see the actions they may run, from their character
        raise Forbidden("Groups are the DM's")
    return [_out(a, True) for a in world.ruleset.actions if a["on"] == "group" and a.get("listed", True)]


def groups_on_stage(db: Session, saga_id: int, stage_id: int) -> set[int]:
    """The groups with a character on a Stage (plan 145): one of their characters has an actor there, or an instance
    there came with them."""
    from models import CharacterGroupMember

    stage = db.get(Stage, stage_id)
    if stage is None or stage.saga_id != saga_id:
        return set()
    rows = db.execute(select(StageActor.resource_id, StageActor.config).join(StageSet, StageSet.id == StageActor.set_id)
                      .where(StageSet.stage_id == stage_id, StageActor.resource_id.is_not(None))).all()
    found = {(config or {}).get("group_id") for _, config in rows} - {None}
    resource_ids = {resource_id for resource_id, _ in rows}
    if resource_ids:
        found |= set(db.scalars(select(CharacterGroupMember.group_id).where(CharacterGroupMember.resource_id.in_(resource_ids))).all())
    return found


def actors(db: Session, member: SagaMember, stage_id: int | None = None) -> dict:
    """What this member runs actions on from the Stage's Action control (plan 33), each with the actions they may run
    on it: the DM every character, item and group with actions; a player their characters, those characters' items
    and their groups. Viewers nothing. Asked from a Stage (plan 145), each group says whether it has a character
    there (`on_stage`)."""
    viewer = viewer_for(db, member)
    out: dict[str, list[dict]] = {"character": [], "item": [], "group": []}
    world = _World(db, member.saga_id)
    actions = world.ruleset.actions
    if not actions or viewer.role not in ("admin", "player"):
        return out
    characters = db.scalars(select(Resource).where(Resource.saga_id == member.saga_id, Resource.kind == "character")
                            .order_by(Resource.name, Resource.id)).all()
    if viewer.is_admin:
        items = db.scalars(select(Resource).where(Resource.saga_id == member.saga_id, Resource.kind == "item")
                           .order_by(Resource.name, Resource.id)).all()
        groups = db.scalars(select(CharacterGroup).where(CharacterGroup.saga_id == member.saga_id)
                            .order_by(CharacterGroup.name, CharacterGroup.id)).all()
    else:
        characters = [c for c in characters if viewer.member_id in controller_ids(world.ruleset, c, viewer)]
        from services.calculated import inventory_ids
        item_ids = sorted({i for c in characters for i in inventory_ids(world.ruleset, c)})
        items = db.scalars(select(Resource).where(Resource.id.in_(item_ids), Resource.kind == "item")
                           .order_by(Resource.name, Resource.id)).all() if item_ids else []
        seen: dict[int, CharacterGroup] = {}
        for c in characters:
            for g in groups_of(db, c.id):
                seen.setdefault(g.id, g)
        groups = sorted(seen.values(), key=lambda g: (g.name, g.id))

    def offers(row: Resource | CharacterGroup, kind: str, type_key: str | None) -> list[dict]:
        has = _has(row) if isinstance(row, Resource) else None
        return [{"key": a["key"], "name": a["name"], "description": a["description"], "activation": a.get("activation", ""),
                 "picks": any(l["target"] == "picked" for l in a.get("conditions", []))} for a in actions
                if a.get("listed", True) and rules.applies(a, kind, type_key, has) and _may_run(world, viewer, a, row)]

    for c in characters:
        if (listed := offers(c, "character", c.type)):
            name = c.name if viewer.is_admin else shown_name(viewer, c, controller_ids(world.ruleset, c, viewer))
            out["character"].append({"id": c.id, "name": name or "???", "actions": listed})
    for item in items:
        if can_see_resource(viewer, world.ruleset, item) and (listed := offers(item, "item", item.type)):
            out["item"].append({"id": item.id, "name": item.name or "?", "actions": listed})
    there = groups_on_stage(db, member.saga_id, stage_id) if stage_id is not None else None
    for g in groups:
        if (listed := offers(g, "group", None)):
            out["group"].append({"id": g.id, "name": g.name, "actions": listed, **({} if there is None else {"on_stage": g.id in there})})
    return out


def _run(db: Session, member: SagaMember, world: _World, row: Resource | CharacterGroup | StageActor, thing: rules.Thing,
         key: str, targets: list | None = None, shown: bool = True, later: list | None = None) -> dict:
    """`later` (plan 145: several groups at once): what it would tell the Stage is kept there instead, for one
    telling of them all."""
    from services.stages import refuse_if_paused

    refuse_if_paused(db, member)  # the DM paused the game (plan 58): players run nothing until it's resumed
    viewer = viewer_for(db, member)
    action = next((a for a in world.ruleset.actions if a["key"] == key), None)
    character = row.resource if isinstance(row, StageActor) else None  # plan 76: an instance runs its character's actions
    kind = "group" if isinstance(row, CharacterGroup) else "character" if character is not None else row.kind
    type_key = None if kind == "group" else (character.type if character is not None else row.type)
    owner = character if character is not None else row
    if action is None or not rules.applies(action, kind, type_key, _has(owner) if isinstance(owner, Resource) else None):
        raise BadRequest("That action isn't on this")
    if not _may_run(world, viewer, action, character if character is not None else row):
        raise Forbidden(f"You can't run {action['name']}")
    log: list[dict] = []
    ran: list[tuple] = []
    try:
        rules.run({a["key"]: a for a in world.ruleset.actions}, key, thing, world, log=log, ran=ran)
        conditions_done = _conditions(db, member, world, action, row, thing, targets)
    except rules.ActionError as exc:
        db.rollback()
        raise BadRequest(str(exc)) from None
    changes = world.save()
    db.commit()
    notify = action.get("notify", "user")
    secret = notify == "dm" and not viewer.is_admin  # only the DM is told: the player who ran it isn't
    # Its dice on the live dice roller (unless only the DM may know: a secret is rolled behind the screen)
    stage_ids = [] if notify == "dm" else _roll_on_stage(db, member, world, action, log)
    # Instances changed: the Stages they're on show it
    actors = [world.rows[c.thing.ref] for c in changes if c.thing.kind == "instance"]
    stage_ids = sorted(set(stage_ids) | {a.stage_set.stage_id for a in actors})
    if shown and notify != "dm" and later is not None:
        later.append((world, row, ran))
    elif shown and notify != "dm":  # plan 139: the live Stage's Sets that show what is done
        stage_ids = sorted(set(stage_ids) | set(_show_on_stage(db, member, world, row, action, ran)))
    return {
        "action": action["name"],
        "conditions": [] if secret else conditions_done,  # plan 76: what its Conditions lines did
        "changes": [] if secret else _shown(world, viewer, changes),
        "rolls": [] if secret else _rolls_shown(world, viewer, log),
        "secret": secret,
        "resource_ids": sorted({c.thing.id for c in changes if c.thing.kind in ("character", "item")}),
        "stage_ids": stage_ids,
        "notices": _notices(db, member, world, row, action, changes, log, conditions_done),
    }


def _roll_on_stage(db: Session, runner: SagaMember, world: _World, action: dict, log: list[dict],
                   setting: str = "action_dice") -> list[int]:
    """An action's dice, thrown on the live Stage's dice rollers (plan 37) when the Saga's settings say so: each
    formula's dice, in the dice of the player of the character it worked on (else whoever ran it). The Stages
    changed (to push). Plan 76: conditions' effects by their own setting (`conditions_dice`)."""
    saga = get_saga(db, runner.saga_id)
    if not saga_settings(saga)[setting] or saga.live_stage_id is None:
        return []
    thrown = [entry for entry in log if any(r["results"] for r in entry["rolls"])]
    if not thrown:
        return []
    sets = [s for s in db.scalars(select(StageSet).where(StageSet.stage_id == saga.live_stage_id)).all() if not s.off]
    if not sets:
        return []
    by_owner: dict[tuple[int, str | None], list[dict]] = {}
    for entry in thrown:
        dice = [{"sides": r["sides"], "value": value} for r in entry["rolls"] for value in r["results"]]
        by_owner.setdefault(_dice_owner(world, runner, entry["ref"]), []).append(
            {"formula": entry["formula"], "value": entry["value"], "dice": dice})
    from services.stages import _context
    from set_types import get_set_type

    ctx = _context(db, saga.id, viewer_for(db, runner))
    changed = False
    for stage_set in sets:
        for (owner, character, resource_id, actor_id), formulas in by_owner.items():
            roll = {"member_id": owner, "character": character, "resource_id": resource_id, "actor_id": actor_id,
                    "action": action["name"], "formulas": formulas,
                    "icon": {"shape": action["icon"], "color": action.get("icon_color")} if action.get("icon") else None}
            changed = get_set_type(stage_set.type).action_rolled(ctx, stage_set, roll) or changed
    if not changed:
        return []
    db.commit()
    return [saga.live_stage_id]


def _show_on_stage(db: Session, runner: SagaMember, world: _World, row: Resource | CharacterGroup | StageActor, action: dict,
                   ran: list[tuple]) -> list[int]:
    """Plan 139: an action that ran, told to the live Stage's Sets that show what is done. What is shown is always a
    character's: its own action (or one of its instances'). A group's action shows nothing itself (plan 144): each
    character action it triggered is told, once, for all the characters it ran on. The Stages changed."""
    from services import abilities

    def what_of(a: dict) -> dict:
        return {"kind": a.get("kind", rules.DEFAULT_KIND), "name": a["name"], "note": a.get("activation") or "", "action": a["key"]}

    if isinstance(row, StageActor):
        return abilities.tell(db, runner, what_of(action), [(row.resource, row)])
    if not isinstance(row, CharacterGroup):
        return abilities.tell(db, runner, what_of(action), [(row, None)]) if row.kind == "character" else []
    return _show_groups(db, runner, [(world, row, ran)])


def _show_groups(db: Session, runner: SagaMember, runs: list[tuple]) -> list[int]:
    """Groups' actions that ran (each its world, group and what ran), told to the live Stage (plan 144): each
    character action they triggered, once, for all the characters it ran on, whatever their group (plan 145). The
    Stages changed."""
    from services import abilities

    if not runs:
        return []
    triggered: dict[str, list[tuple]] = {}
    for world, _, ran in runs:
        for key, thing, parent in ran:
            if parent is None or parent.kind != "group" or thing.kind not in ("character", "instance"):
                continue
            found = world.rows[thing.ref]
            doer = (found.resource, found) if isinstance(found, StageActor) else (found, None)
            if doer not in triggered.setdefault(key, []):
                triggered[key].append(doer)
    by_key = {a["key"]: a for a in runs[0][0].ruleset.actions}
    stage_ids: set[int] = set()
    for key, doers in triggered.items():
        a = by_key[key]
        what = {"kind": a.get("kind", rules.DEFAULT_KIND), "name": a["name"], "note": a.get("activation") or "", "action": a["key"]}
        stage_ids |= set(abilities.tell(db, runner, what, doers, grouped=True))
    return sorted(stage_ids)


def _dice_owner(world: _World, runner: SagaMember, ref: tuple[str, int]) -> tuple[int, str | None, int | None, int | None]:
    """Whose dice a formula is thrown in: the player of the character it worked on (an item: its owner's; whoever
    ran it, when they're one of them), else whoever ran it (a group, an NPC). And the character the roll is named
    after (plan 120: by the name players see; None: nobody's), and which one it is (plan 147: its dice land by it; an instance:
    its own card too)."""
    from services.resources import player_name

    found = world.rows.get(ref)
    actor_id = found.id if isinstance(found, StageActor) else None
    row = world.character_of(found)
    if row is None or isinstance(row, CharacterGroup):
        return runner.id, None, None, None
    characters = owners_of(world.db, world.ruleset, row) if row.kind == "item" else [row]
    for character in characters:
        players = controller_ids(world.ruleset, character)
        if runner.id in players:
            return runner.id, player_name(character), character.id, actor_id
        if players:
            return min(players), player_name(character), character.id, actor_id
    return (runner.id, player_name(characters[0]), characters[0].id, actor_id) if characters else (runner.id, None, None, None)


def _notices(db: Session, runner: SagaMember, world: _World, row: Resource | CharacterGroup, action: dict,
             changes: list[rules.Change], log: list[dict], conditions: list[str] | None = None) -> dict[int, dict]:
    """Who else is told the action ran (plan 34), each with what they may see: the DM always; everyone when the action
    says so. {member id: message}. Plan 76: the DM is told what its Conditions lines did too."""
    everyone = action.get("notify", "user") == "all"
    members = db.scalars(select(SagaMember).where(SagaMember.saga_id == runner.saga_id, SagaMember.id != runner.id)).all()
    from services.access import member_name

    by = member_name(runner) if runner.user is not None else "Someone"
    out: dict[int, dict] = {}
    for member in members:
        if not everyone and member.role != "admin":
            continue
        viewer = viewer_for(db, member)
        out[member.id] = {"type": "action_notice", "by": by, "action": action["name"], "on": _thing_name(world, viewer, row),
                          "changes": _shown(world, viewer, changes), "rolls": _rolls_shown(world, viewer, log)}
        if conditions and viewer.is_admin:
            out[member.id]["conditions"] = conditions
    return out


def _thing_name(world: _World, viewer: Viewer, row: Resource | CharacterGroup | StageActor) -> str | None:
    """What a member is told the action ran on: its name as they see it, or nothing if they don't see it."""
    if isinstance(row, CharacterGroup):
        if viewer.is_admin:
            return row.name
        ids = [m.resource_id for m in row.members]
        characters = world.db.scalars(select(Resource).where(Resource.id.in_(ids))).all() if ids else []
        return row.name if any(viewer.member_id in controller_ids(world.ruleset, c, viewer) for c in characters) else None
    if isinstance(row, StageActor):  # plan 76: an instance, by its number
        number = ((row.config or {}).get("instance") or {}).get("number")
        base = _thing_name(world, viewer, row.resource)
        return f"{base} {number}" if base and number else base
    if not can_see_resource(viewer, world.ruleset, row):
        return None
    return shown_name(viewer, row, controller_ids(world.ruleset, row, viewer)) if row.kind == "character" else row.name


def _rolls_shown(world: _World, viewer: Viewer, log: list[dict]) -> list[dict]:
    """The formulas' rolls this member may see: the DM all; a player those on their characters (and their items and
    groups): a formula reads values they may not see elsewhere."""
    def mine(ref: tuple[str, int]) -> bool:
        if viewer.is_admin:
            return True
        row = world.character_of(world.rows.get(ref))
        if isinstance(row, CharacterGroup):
            ids = [m.resource_id for m in row.members]
            characters = world.db.scalars(select(Resource).where(Resource.id.in_(ids))).all() if ids else []
        elif row is not None and row.kind == "item":
            characters = owners_of(world.db, world.ruleset, row)
        else:
            characters = [row] if row is not None else []
        return any(viewer.member_id in controller_ids(world.ruleset, c, viewer) for c in characters)

    return [{k: v for k, v in entry.items() if k != "ref"} for entry in log if mine(entry["ref"])]


def _shown(world: _World, viewer: Viewer, changes: list[rules.Change]) -> list[dict]:
    """The changes this member may see (an action on the party changes characters they may not see, or values of
    theirs that are hidden), with the names they see."""
    out = []
    for c in changes:
        actor = world.rows[c.thing.ref] if c.thing.kind == "instance" else None
        row = world.character_of(world.rows[c.thing.ref])
        name: str | None = c.thing.name
        if isinstance(row, CharacterGroup):
            members = [m.resource_id for m in row.members]
            mine = viewer.is_admin or any(
                viewer.member_id in controller_ids(world.ruleset, r, viewer)
                for r in world.db.scalars(select(Resource).where(Resource.id.in_(members))).all())
            if not mine:
                continue
        else:
            if not can_see_resource(viewer, world.ruleset, row):
                continue
            controllers = controller_ids(world.ruleset, row, viewer)
            attr = next((a for a in world.ruleset.def_for(row).attributes if a.key == c.key), None)
            if attr is None or not rule_allows(viewer, attr.view, controllers):
                continue
            name = shown_name(viewer, row, controllers) if row.kind == "character" else row.name
            number = ((actor.config or {}).get("instance") or {}).get("number") if actor is not None else None
            if number and name:
                name = f"{name} {number}"  # an instance: "Goblin 2"
        out.append({"kind": c.thing.kind, "id": c.thing.id, "name": name or "???", "key": c.key,
                    "variable": _name(world, c.thing, c.key), "before": _tidy(c.before), "after": _tidy(c.after)})
    return out


def _name(world: _World, thing: rules.Thing, key: str) -> str:
    attrs = world.ruleset.group_attributes if thing.kind == "group" else world.ruleset.def_for(world.character_of(world.rows[thing.ref])).attributes
    return next((a.name for a in attrs if a.key == key), key)


def run_on_resource(db: Session, member: SagaMember, resource_id: int, key: str, targets: list | None = None,
                    shown: bool = True) -> dict:
    """`shown` off: the Stage isn't told it ran (whoever asked shows it as something else: a spell cast)."""
    viewer = viewer_for(db, member)
    resource = _resource(db, member, viewer, resource_id)
    world = _World(db, member.saga_id)
    return _run(db, member, world, resource, world.resource(resource), key, targets, shown)


def _staged_only(db: Session, member: SagaMember, stage_id) -> int | None:
    """Plan 148: the Stage a group's action is kept to (its characters with a card there), when asked for one."""
    if stage_id is None:
        return None
    stage = db.get(Stage, stage_id) if isinstance(stage_id, int) and not isinstance(stage_id, bool) else None
    if stage is None or stage.saga_id != member.saga_id:
        raise NotFound("Stage not found")
    return stage.id


def run_on_group(db: Session, member: SagaMember, group_id: int, key: str, targets: list | None = None,
                 stage_id: int | None = None) -> dict:
    """A group's action: the DM, or a player it lets run it (from their character's Actions: its party's).
    `stage_id` (plan 148, "Staged only"): only on its characters with a card on that Stage."""
    group = _group(db, member, group_id)
    world = _World(db, member.saga_id)
    world.only_stage = _staged_only(db, member, stage_id)
    return _run(db, member, world, group, world.group(group), key, targets)


def run_on_groups(db: Session, member: SagaMember, group_ids: list, key: str, targets: list | None = None,
                  stage_id: int | None = None) -> dict:
    """Plan 145: one action on several groups at once (the Action control's "All"), as one result: the live Stage is
    told once, so every group's characters show together."""
    ids = list(dict.fromkeys(i for i in group_ids or [] if isinstance(i, int) and not isinstance(i, bool)))
    if not ids:
        raise BadRequest("No group to run it on")
    groups = [_group(db, member, group_id) for group_id in ids]
    only = _staged_only(db, member, stage_id)
    if only is not None:  # a group with nobody there is left alone (its own costs and changes too)
        probe = _World(db, member.saga_id)
        probe.only_stage = only
        there = probe.staged()
        groups = [g for g in groups if any(m.resource_id in there for m in g.members)]
        if not groups:
            raise BadRequest("None of these groups has a character on the Stage")
    later: list[tuple] = []
    results = []
    reached: set[tuple[str, int]] = set()
    try:
        for group in groups:
            world = _World(db, member.saga_id)
            world.only_stage, world.reached = only, reached
            results.append(_run(db, member, world, group, world.group(group), key, targets, later=later))
    finally:  # (one refused: the ones that ran before it are still shown)
        told = _show_groups(db, member, later)
    notices: dict[int, dict] = {}
    for group, result in zip(groups, results):
        for member_id, notice in result["notices"].items():
            if member_id not in notices:
                notices[member_id] = {**notice, "on": [notice["on"]] if notice["on"] else []}
                continue
            kept = notices[member_id]
            if notice["on"]:
                kept["on"].append(notice["on"])
            for part in ("changes", "rolls", "conditions"):
                if notice.get(part):
                    kept[part] = [*kept.get(part, []), *notice[part]]
    for notice in notices.values():
        notice["on"] = ", ".join(notice["on"]) or None
    return {
        "action": results[0]["action"],
        "conditions": [line for r in results for line in r["conditions"]],
        "changes": [c for r in results for c in r["changes"]],
        "rolls": [roll for r in results for roll in r["rolls"]],
        "secret": all(r["secret"] for r in results),
        "resource_ids": sorted({i for r in results for i in r["resource_ids"]}),
        "stage_ids": sorted({i for r in results for i in r["stage_ids"]} | set(told)),
        "notices": notices,
    }


def run_on_instance(db: Session, member: SagaMember, actor_id: int, key: str, targets: list | None = None) -> dict:
    """Plan 76: an action on an instance (an NPC's card): its own values change, the character's don't. The DM's."""
    from services.access import require_admin

    require_admin(member)
    actor = db.get(StageActor, actor_id)
    if actor is None or actor.resource is None or actor.resource.saga_id != member.saga_id or not (actor.config or {}).get("instance"):
        raise NotFound("Card not found")
    world = _World(db, member.saga_id)
    return _run(db, member, world, actor, world.instance(actor), key, targets)


def _conditions(db: Session, member: SagaMember, world: _World, action: dict, row, thing: rules.Thing,
                targets: list | None) -> list[str]:
    """Plan 76: an action's Conditions lines (apply, remove, a level more or less) on itself, its party or the
    creatures the runner picked (those they see on the live Stage). Their source: the character it ran on (an item's
    owner; a group's: none). What they did, as text."""
    from domain import conditions as cond_rules
    from services import conditions as cs

    lines = action.get("conditions") or []
    if not lines:
        return []
    defs = cs.defs_of(world.ruleset)

    def creature_of(t: rules.Thing) -> cs.Creature | None:
        r = world.rows.get(t.ref)
        if isinstance(r, StageActor):
            return cs.Creature(["instance", r.id], r)
        if isinstance(r, Resource) and r.kind == "character":
            return cs.Creature(["character", r.id], r)
        return None

    if isinstance(row, StageActor):
        source = cs.Creature(["instance", row.id], row)
    elif isinstance(row, Resource) and row.kind == "character":
        source = cs.Creature(["character", row.id], row)
    elif isinstance(row, Resource):  # an item: its owner
        owner = next(iter(world.related(thing, "character")), None)
        source = creature_of(owner) if owner is not None else None
    else:
        source = None
    source_ref = {"ref": source.ref, "name": source.name} if source is not None else None
    picked: list[cs.Creature] | None = None
    done: list[str] = []
    for line in lines:
        cond = defs.get(line["condition"])
        if line["target"] == "picked":
            if picked is None:
                allowed = {tuple(c["ref"]) for c in cs.creatures_seen(db, member)}
                refs = [t for t in (targets or []) if isinstance(t, list) and tuple(t) in allowed]
                if not refs:
                    raise rules.ActionError(f"{action['name']}: pick who it's on")
                picked = [cs.creature(db, member.saga_id, r) for r in refs]
            found = picked
        elif line["target"] in ("self", "character"):
            found = [source] if source is not None else []
        elif line["target"] == "party":
            group = next(iter(world.related(source_thing(world, row, thing), "group")), None) if source is not None else None
            found = [c for c in (creature_of(t) for t in (world.related(group, "group_characters") if group else [])) if c]
        else:  # a group's characters
            found = [c for c in (creature_of(t) for t in world.related(thing, "group_characters")) if c]
        if not found:
            continue
        name = (cond or {}).get("name", line["condition"])
        if line["do"] == "apply":
            result = cs.apply_rows(db, world.ruleset, found, cond, source=source_ref, level=line.get("level", 1),
                                   params=line.get("params"), rounds=line.get("rounds"))
            done.append(f"{name} on {', '.join(result['applied'])}")
            done += [l["text"] for l in result["lines"]]
        else:
            for c in found:
                kept = []
                for a in c.applied:
                    if a.get("key") != line["condition"]:
                        kept.append(a)
                        continue
                    if line["do"] == "remove":
                        done.append(f"{name} off {c.name}")
                        continue
                    new = cond_rules.adjust(a, cond, level=1 if line["do"] == "level_up" else -1)
                    if new is None:
                        done.append(f"{name} off {c.name}")
                    else:
                        kept.append(new)
                        done.append(f"{name} {new['level']} on {c.name}")
                c.applied = kept
    return done


def source_thing(world: _World, row, thing: rules.Thing) -> rules.Thing:
    """The thing whose party a "party" line reaches (an item: its owner)."""
    if isinstance(row, Resource) and row.kind == "item":
        return next(iter(world.related(thing, "character")), thing)
    return thing
