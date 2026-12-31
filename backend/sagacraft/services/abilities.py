"""Using an ability (plan 122): a character uses one of its archetypes (a spell it knows), maybe through an action
that pays for it (a spell slot), and the live Stage's Sets that show abilities are told.

An action says what it is a way to use: `uses: {"category", "level"}` (the level it uses it at: a number, or
`{"variable": key}`, the character's value). An archetype's own level is its `data.level` (none: 0): an action is a
way to use it when its level is at least that. Level 0 needs no action.
"""
from __future__ import annotations

import re
from sqlalchemy import select
from sqlalchemy.orm import Session

from models import CharacterGroup, Resource, SagaMember, StageActor, StageSet
from services.access import get_saga, viewer_for
from services.controlled import controlled
from services.errors import BadRequest, Forbidden, NotFound
from services.resources import player_name, ruleset_for


def level_of(action: dict, values: dict) -> int | None:
    """The level an action uses things at (None: it isn't a way to use anything)."""
    uses = action.get("uses")
    if not uses:
        return None
    level = uses.get("level")
    if isinstance(level, dict):
        value = values.get(level.get("variable"))
        value = value.get("current") if isinstance(value, dict) else value
        return int(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0
    return int(level or 0)


def _own(archetype) -> int:
    own = (archetype.data or {}).get("level")
    return int(own) if isinstance(own, (int, float)) and not isinstance(own, bool) else 0


def _free(member: SagaMember, ruleset, archetype) -> bool:
    """It may be used without an action: its level is 0, it's a ritual, nothing pays for its category, or the DM
    shows it."""
    if _own(archetype) == 0 or member.role == "admin" or (archetype.data or {}).get("ritual"):
        return True
    return not any((a.get("uses") or {}).get("category") == archetype.category for a in ruleset.actions)


def ways(db: Session, member: SagaMember, resource_id: int, archetype_key) -> dict:
    """How this member may use one of a character's archetypes: `free` (no action), and the actions that are ways to
    use it at its level or higher, each with the level it uses it at and whether it can run now."""
    from services import actions

    resource = db.get(Resource, resource_id)
    if resource is None or resource.saga_id != member.saga_id or resource.kind != "character":
        raise NotFound("Character not found")
    ruleset = ruleset_for(db, member.saga_id)
    archetype = ruleset.archetypes.get(archetype_key) if isinstance(archetype_key, str) else None
    if archetype is None or not any((p or {}).get("key") == archetype.key for p in resource.archetypes or []):
        raise BadRequest("This character doesn't have that")
    theirs = member.role == "admin" or resource.id in controlled(db, member)
    if not theirs:
        return {"name": archetype.name, "level": _own(archetype), "free": False, "actions": []}
    own, out = _own(archetype), []
    for offer in actions.resource_actions(db, member, resource_id)["actions"]:
        if (offer.get("uses") or {}).get("category") != archetype.category:
            continue
        level = level_of(offer, resource.attributes or {}) or 0
        if (level >= own) if own > 0 else level == 0:  # (what needs no level isn't paid for with one)
            out.append({"key": offer["key"], "name": offer["name"], "level": level, "can": bool(offer.get("can"))})
    out.sort(key=lambda a: a["level"])
    return {"name": archetype.name, "level": own, "free": _free(member, ruleset, archetype), "actions": out}


def use(db: Session, member: SagaMember, resource_id: int, archetype_key, action_key=None) -> dict:
    """A character uses an archetype it has, through an action (run as any action: its costs) or freely. Returns
    {"result": the action's result or None, "stage_ids": the Stages to push}."""
    from services import actions
    from services.stages import refuse_if_paused

    refuse_if_paused(db, member)
    resource = db.get(Resource, resource_id)
    if resource is None or resource.saga_id != member.saga_id or resource.kind != "character":
        raise NotFound("Character not found")
    if member.role != "admin" and resource.id not in controlled(db, member):
        raise Forbidden("That character isn't yours")
    ruleset = ruleset_for(db, member.saga_id)
    archetype = ruleset.archetypes.get(archetype_key) if isinstance(archetype_key, str) else None
    if archetype is None or not any((p or {}).get("key") == archetype.key for p in resource.archetypes or []):
        raise BadRequest("This character doesn't have that")
    own = _own(archetype)
    level, result, action = own, None, None
    if action_key is not None:
        action = next((a for a in ruleset.actions if a["key"] == action_key), None)
        if action is None or (action.get("uses") or {}).get("category") != archetype.category:
            raise BadRequest("That isn't a way to use it")
        level = level_of(action, resource.attributes or {}) or 0
        if level < own:
            raise BadRequest(f"{archetype.name} needs level {own} or higher")
        result = actions.run_on_resource(db, member, resource_id, action_key, shown=False)  # shown here, as what it uses
    elif not _free(member, ruleset, archetype):
        raise BadRequest(f"{archetype.name} is used through one of its actions")
    return {"result": result, "stage_ids": _tell(db, member, resource, archetype, level, kind_of(archetype, action), action)}


def kind_of(archetype, action: dict | None = None) -> str:
    """What using this is like (plan 139): the kind of the action it is used through when it says one, else
    spell-like for what draws a sigil and ability-like for the rest."""
    if action is not None and action.get("kind"):
        return action["kind"]
    return "spell" if isinstance((archetype.data or {}).get("sigil"), dict) else "ability"


def _tell(db: Session, member: SagaMember, resource: Resource, archetype, level: int, kind: str, action: dict | None = None) -> list[int]:
    """The live Stage's Sets that show what is done get this use. The Stages changed."""
    from set_types.ability_efx import spell_of

    return tell(db, member, {"kind": kind, "name": archetype.name, "note": archetype.description or "", "level": level,
                             "spell": spell_of(archetype), "action": (action or {}).get("key"), "category": archetype.category,
                             "tint": tint_of(ruleset_for(db, member.saga_id), archetype)}, resource=resource)


def tint_of(ruleset, archetype) -> str | None:
    """The colour of what was used (plan 141): the archetype's own (`data.color`), else its category's."""
    own = (archetype.data or {}).get("color")
    if isinstance(own, str) and re.match(r"^#[0-9a-fA-F]{6}$", own):
        return own.lower()
    return next((c.get("color") for c in ruleset.archetype_categories if c["key"] == archetype.category), None)


def tell(db: Session, member: SagaMember, what: dict, resource: Resource | None = None, actor: StageActor | None = None,
         group: CharacterGroup | None = None) -> list[int]:
    """The live Stage's Sets that show what is done are told (plan 139): `what` ({"kind", "name", "note", "level",
    "spell"; plan 141: "action" and "category", the template's keys an effect may be attached to, and "tint", the
    colour of what was used}), done by a character (`resource`), one of its instances (`actor`), or a `group` (nobody
    named: every character of it is a target). The Stages changed."""
    from services.stages import _context
    from set_types import get_set_type

    saga = get_saga(db, member.saga_id)
    if saga.live_stage_id is None:
        return []
    sets = [s for s in db.scalars(select(StageSet).where(StageSet.stage_id == saga.live_stage_id)).all() if not s.off]
    if not sets:
        return []
    actor_ids: list[int] = []
    if actor is not None:
        actor_ids = [actor.id]
    elif resource is not None:
        actor_ids = list(db.scalars(select(StageActor.id).where(StageActor.resource_id == resource.id,
                                                                StageActor.set_id.in_([s.id for s in sets]))).all())
    ctx = _context(db, saga.id, viewer_for(db, member))
    who = ctx.members.get(member.id) if ctx.members is not None else None
    targets = _targets(db, ctx, [s.id for s in sets], resource, actor, group)
    event = {"action": None, "category": None, "tint": None, "targets": targets,
             "by": (player_name(resource) or "Someone") if resource is not None else None,
             "player": (who or {}).get("name"), "color": (who or {}).get("color"),
             "resource_id": resource.id if resource is not None else None, "actor_ids": actor_ids,
             "level": None, "spell": None, "note": "", **what}
    changed = False
    for stage_set in sets:
        changed = get_set_type(stage_set.type).ability_used(ctx, stage_set, event) or changed
    if not changed:
        return []
    db.commit()
    return [saga.live_stage_id]


def _targets(db: Session, ctx, set_ids: list[int], resource: Resource | None, actor: StageActor | None,
             group: CharacterGroup | None) -> list[dict]:
    """Who an effect plays on (plan 141): the character (or its one instance), or every character of the group. Each
    with its cards on the live Stage and the colours an effect may take: its player's, its group's."""
    from services.calculated import groups_of
    from services.resources import controller_ids

    if group is not None:
        ids = [m.resource_id for m in group.members]
        characters = list(db.scalars(select(Resource).where(Resource.id.in_(ids))).all()) if ids else []
    else:
        characters = [resource] if resource is not None else []
    if not characters:
        return []
    cards: dict[int, list[int]] = {}
    for actor_id, resource_id in db.execute(select(StageActor.id, StageActor.resource_id).where(
            StageActor.resource_id.in_([c.id for c in characters]), StageActor.set_id.in_(set_ids)).order_by(StageActor.id)).all():
        cards.setdefault(resource_id, []).append(actor_id)
    out = []
    for character in characters:
        players = sorted(controller_ids(ctx.ruleset, character))
        own = group
        if own is None:
            theirs = groups_of(db, character.id)
            own = next((g for g in theirs if g.active), theirs[0] if theirs else None)
        out.append({"resource_id": character.id,
                    "actor_ids": [actor.id] if actor is not None else cards.get(character.id, []),
                    "player": ctx.members.get(players[0])["color"] if players and ctx.members is not None else None,
                    "group": own.color if own is not None else None})
    return out
