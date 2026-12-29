"""Tokens (plan 105): what the DM gives so players build their own characters. A **character token** (a player's:
a level, maybe a character type) lets them create one; a **level-up** opens a character's build one level further; a
**reset** clears a character down to who it is, to be built again to a level; **points** add to one of its choices (games without levels). Each opens a
building *session* on the character (`build.open`); its players close it with Done. What a level is comes from the
Saga template (`creation.level`). See docs/concepts/characters.md ("Tokens")."""
import copy
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain import build as rules
from models import CharacterGroupMember, CharacterToken, Resource, SagaMember
from services import resources as res
from services.access import member_name, require_admin, viewer_for
from services.errors import BadRequest, Forbidden, NotFound

MAX_LEVEL = 30


def _player_types(ruleset) -> list:
    return [t for (kind, _key), t in ruleset.types.items() if kind == "character" and t.player]


def _level(value: Any, ruleset) -> int | None:
    if not ruleset.creation.get("level"):
        return None  # the template doesn't say what a level is: a token is just "a character"
    if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value <= MAX_LEVEL:
        raise BadRequest(f"A level is 1 to {MAX_LEVEL}")
    return value


def _token(db: Session, saga_id: int, token_id: int) -> CharacterToken:
    token = db.get(CharacterToken, token_id)
    if token is None or token.saga_id != saga_id:
        raise NotFound("Token not found")
    return token


def _character(db: Session, member: SagaMember, resource_id: int) -> Resource:
    resource = db.get(Resource, resource_id)
    if resource is None or resource.saga_id != member.saga_id or resource.kind != "character":
        raise NotFound("Character not found")
    return resource


def _empty() -> dict:
    return {"picks": {}, "scores": None, "manual": [], "baked": {}}


def _build(resource: Resource) -> dict:
    return {**_empty(), **copy.deepcopy(res.stored_build(resource) or {})}


def session_of(ruleset, resource: Resource) -> dict:
    """A character's building session, for lists: its level, the level it may be built to, what's open."""
    build = res.stored_build(resource) or {}
    return {"level": rules.total_level(ruleset.creation_for(resource.type), build), "allowed": build.get("allowed"),
            "open": build.get("open"), "extra": build.get("extra") or {}}


def overview(db: Session, member: SagaMember) -> dict:
    """The DM: every player with their tokens and characters. A player: their own tokens and characters."""
    ruleset = res.ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    tokens = db.scalars(select(CharacterToken).where(CharacterToken.saga_id == member.saga_id).order_by(CharacterToken.id)).all()
    characters = db.scalars(select(Resource).where(Resource.saga_id == member.saga_id, Resource.kind == "character")
                            .order_by(Resource.name)).all()
    out_characters = []
    for resource in characters:
        owners = sorted(res.owner_ids(ruleset, resource))
        if not owners or (not viewer.is_admin and member.id not in owners):
            continue
        out_characters.append({"id": resource.id, "name": res.shown_name(viewer, resource), "type": resource.type,
                               "member_ids": owners, **session_of(ruleset, resource)})
    slots = [{"key": s["key"], "name": s["name"]} for s in ruleset.creation.get("slots") or []]
    data = {
        "levels": bool(ruleset.creation.get("level")),
        "types": [{"key": t.key, "name": t.name} for t in _player_types(ruleset)],
        "slots": slots,
        "tokens": [{"id": t.id, "member_id": t.member_id, "level": t.level if ruleset.creation.get("level") else None,
                    "type": t.type_key}
                   for t in tokens if viewer.is_admin or t.member_id == member.id],
        "characters": out_characters,
    }
    if viewer.is_admin:
        players = db.scalars(select(SagaMember).where(SagaMember.saga_id == member.saga_id, SagaMember.role == "player")).all()
        data["members"] = sorted(({"id": m.id, "name": member_name(m), "color": m.color} for m in players),
                                 key=lambda m: m["name"].lower())
    return data


def give(db: Session, member: SagaMember, member_id: Any, level: Any, type_key: Any = None) -> CharacterToken:
    require_admin(member)
    ruleset = res.ruleset_for(db, member.saga_id)
    player = db.get(SagaMember, member_id) if isinstance(member_id, int) and not isinstance(member_id, bool) else None
    if player is None or player.saga_id != member.saga_id or player.role != "player":
        raise BadRequest("Character tokens go to players")
    types = {t.key for t in _player_types(ruleset)}
    if not types:
        raise BadRequest("The template has no type of player character")
    if type_key is not None and type_key not in types:
        raise BadRequest("Pick one of the player character types")
    token = CharacterToken(saga_id=member.saga_id, member_id=player.id, level=_level(level, ruleset) or 1, type_key=type_key)
    db.add(token)
    db.commit()
    return token


def take(db: Session, member: SagaMember, token_id: int) -> None:
    require_admin(member)
    db.delete(_token(db, member.saga_id, token_id))
    db.commit()


def spend(db: Session, member: SagaMember, token_id: int, type_key: Any = None, name: Any = None) -> tuple[Resource, dict]:
    """A player uses their character token: a new character of theirs (seen by them and the DM), its build open to
    the token's level. Returns it and what the DM is told."""
    token = _token(db, member.saga_id, token_id)
    if token.member_id != member.id or member.role != "player":
        raise Forbidden("This token isn't yours")
    ruleset = res.ruleset_for(db, member.saga_id)
    types = {t.key: t for t in _player_types(ruleset)}
    chosen = token.type_key or type_key or (next(iter(types)) if len(types) == 1 else None)
    if chosen not in types:
        raise BadRequest("Pick one of the player character types")
    controllers = types[chosen].controllers_attr()
    label = " ".join(str(name or "").split())[:200] or "New character"
    attributes: dict = {"name": label}
    if controllers is not None:
        attributes[controllers.key] = [member.id]
    resource = res.create_resource(db, member, "character", chosen, attributes,
                                   {"groups": [], "members": [], "owner": True}, granted=True, commit=False)
    if controllers is None:
        resource.owners = [member.id]
    level = token.level if ruleset.creation.get("level") else None
    resource.build = {**_build(resource), "open": "create", **({"allowed": level} if level else {})}
    db.delete(token)
    db.commit()
    return resource, _notice(db, member.saga_id, f"{member_name(member)} started a new character"
                             + (f" (level {level})" if level else ""))


def _open(build: dict, kind: str) -> None:
    """Opens a session, keeping a wider one that's already open (creating, or a reset)."""
    if build.get("open") in ("create", "reset"):
        return
    if kind == "level" and build.get("open") != "level":
        build["floor"] = copy.deepcopy(build.get("picks") or {})
    build["open"] = kind
    if kind != "level":
        build.pop("floor", None)


def level_up(db: Session, member: SagaMember, resource_ids: list | None, group_id: int | None = None, levels: Any = 1) -> list[Resource]:
    """One more level (or `levels`) for these characters, or every player character of a group (the party)."""
    require_admin(member)
    ruleset = res.ruleset_for(db, member.saga_id)
    if not ruleset.creation.get("level"):
        raise BadRequest("The template doesn't say what a level is (Template → Creation)")
    if isinstance(levels, bool) or not isinstance(levels, int) or not 1 <= levels <= MAX_LEVEL:
        raise BadRequest("Levels to add: 1 or more")
    ids = [i for i in resource_ids or [] if isinstance(i, int) and not isinstance(i, bool)]
    if group_id is not None:
        ids += list(db.scalars(select(CharacterGroupMember.resource_id).where(CharacterGroupMember.group_id == group_id)).all())
    out = []
    for resource_id in dict.fromkeys(ids):
        resource = _character(db, member, resource_id)
        if group_id is not None and resource_id not in (resource_ids or []) and not res.owner_ids(ruleset, resource):
            continue  # a group's level-up is its players' characters'
        build = _build(resource)
        now = rules.total_level(ruleset.creation_for(resource.type), build) or 0
        build["allowed"] = min(MAX_LEVEL, max(now, build.get("allowed") or 0) + levels)
        _open(build, "level")
        resource.build = build
        out.append(resource)
    if not out:
        raise BadRequest("No character to level up")
    db.commit()
    return out


def _identity(attr) -> bool:
    """What a reset keeps of a character: who it is (its name, its pictures) and who plays it."""
    return attr.type in ("image", "member_ref") or (attr.type == "text" and (attr.required or attr.key == "name"))


def reset(db: Session, member: SagaMember, resource_id: int, new_rolls: bool = False, level: Any = None) -> Resource:
    """The character is cleared down to who it is (its name, its pictures, its players), to be built again to
    `level` (none given: the level it had). Its choices, scores, archetypes, conditions and every other value go; the
    dice it rolled for its scores stay, to be placed again, unless `new_rolls`."""
    require_admin(member)
    ruleset = res.ruleset_for(db, member.saga_id)
    resource = _character(db, member, resource_id)
    before = _build(resource)
    build = _empty()
    if ruleset.creation.get("level"):
        had = max(rules.total_level(ruleset.creation_for(resource.type), before) or 0, before.get("allowed") or 0)
        build["allowed"] = _level(level, ruleset) if level is not None else min(MAX_LEVEL, had or 1)
    build["open"] = "create" if before.get("open") == "create" else "reset"
    rolls = None if new_rolls else before.get("rolls")
    if rolls:
        build["rolls"] = rolls
        build["scores"] = {"method": rolls["method"], "values": {}, **({"set": 0} if len(rolls["sets"]) == 1 else {})}
    values = resource.attributes or {}
    resource.attributes = {a.key: values[a.key] if _identity(a) and a.key in values else res.default_value(a)
                           for a in ruleset.type_def("character", resource.type).attributes if not a.archetype}
    resource.archetypes = None
    resource.conditions = None
    resource.build = build
    db.commit()
    return resource


def points(db: Session, member: SagaMember, resource_id: int, slot: Any, amount: Any) -> Resource:
    """More (or fewer) picks or points in one of the creation's choices, for this character."""
    require_admin(member)
    ruleset = res.ruleset_for(db, member.saga_id)
    resource = _character(db, member, resource_id)
    if not any(s["key"] == slot for s in ruleset.creation.get("slots") or []):
        raise BadRequest("Pick one of the creation's choices")
    if isinstance(amount, bool) or not isinstance(amount, (int, float)) or not -1000 <= amount <= 1000 or amount == 0:
        raise BadRequest("How many to give")
    build = _build(resource)
    path = f"{rules.ROOT}:{slot}"
    extra = dict(build.get("extra") or {})
    extra[path] = (extra.get(path) or 0) + amount
    if not extra[path]:
        del extra[path]
    build["extra"] = extra or None
    if amount > 0:
        _open(build, "level")
    resource.build = {k: v for k, v in build.items() if v is not None or k == "scores"}
    db.commit()
    return resource


def close(db: Session, member: SagaMember, resource_id: int) -> Resource:
    """The DM takes back what's open on a character: its choices are locked at what it has."""
    require_admin(member)
    ruleset = res.ruleset_for(db, member.saga_id)
    resource = _character(db, member, resource_id)
    build = _build(resource)
    build.pop("open", None)
    build.pop("floor", None)
    now = rules.total_level(ruleset.creation_for(resource.type), build)
    if now is not None:
        build["allowed"] = now
    resource.build = None if rules.is_empty(build) else build
    db.commit()
    return resource


def roll_scores(db: Session, member: SagaMember, resource_id: int, method_key: Any) -> Resource:
    """Plan 106: the server rolls a character's score sets for a rolled method, once per token (the DM any time):
    every die is kept on the character, for its players and the DM to see."""
    ruleset = res.ruleset_for(db, member.saga_id)
    viewer = viewer_for(db, member)
    resource = _character(db, member, resource_id)
    if not res.can_see_resource(viewer, ruleset, resource):
        raise NotFound("Character not found")
    build = _build(resource)
    if not viewer.is_admin:
        if viewer.role != "player" or member.id not in res.controller_ids(ruleset, resource, viewer):
            raise Forbidden("You can't build this character")
        if build.get("open") not in ("create", "reset"):
            raise Forbidden("Its scores are rolled when it's created (or reset by the DM)")
        if build.get("rolls"):
            raise Forbidden("Its scores are rolled already: the DM's reset with new rolls rolls again")
    build["rolls"] = make_rolls(ruleset, method_key)
    build["scores"] = {"method": method_key, "values": {}, **({"set": 0} if len(build["rolls"]["sets"]) == 1 else {})}
    resource.build = build
    res.rebake(ruleset, resource)
    db.commit()
    return resource


def make_rolls(ruleset, method_key: Any) -> dict:
    scores = ruleset.creation.get("scores") or {}
    method = next((m for m in scores.get("methods") or [] if m["key"] == method_key and m["kind"] == "roll"), None)
    if method is None:
        raise BadRequest("Pick a method that rolls")
    return {"method": method["key"], "sets": rules.roll_sets(method, len(scores.get("variables") or []))}


def _notice(db: Session, saga_id: int, text: str, lines: list[str] | None = None) -> dict:
    """What the DMs are told when a player uses a token or finishes building (an action notice)."""
    admins = db.scalars(select(SagaMember).where(SagaMember.saga_id == saga_id, SagaMember.role == "admin")).all()
    return {m.id: {"type": "action_notice", "by": "Tokens", "action": text, "on": None, "changes": [], "rolls": [],
                   "lines": lines or []} for m in admins}


def done_notice(db: Session, member: SagaMember, resource: Resource) -> dict:
    ruleset = res.ruleset_for(db, member.saga_id)
    level = rules.total_level(ruleset.creation_for(resource.type), res.stored_build(resource) or {})
    return _notice(db, member.saga_id, f"{member_name(member)} finished building {resource.name or 'a character'}"
                   + (f" (level {level})" if level else ""))
