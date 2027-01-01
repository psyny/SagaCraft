"""Action effects (plan 141): the Saga's effects for what is done on a Stage, built by the DM on the EFX page and
attached there to the template's actions, categories and kinds. The rules are `domain/action_effects.py`.

Only Saga admins see and edit them; everyone gets the one that plays, as the EFX - Actions Set renders it.
"""
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain import action_effects as rules
from models import ActionEffect, SagaMember
from services.access import require_admin
from services.errors import BadRequest, NotFound

MAX_EFFECTS = 100


def serialize(row: ActionEffect) -> dict:
    return {"id": row.id, "name": row.name, **rules.clean(None, row.data or None)}


def _rows(db: Session, saga_id: int) -> list[ActionEffect]:
    return list(db.scalars(select(ActionEffect).where(ActionEffect.saga_id == saga_id).order_by(ActionEffect.id)).all())


def _get(db: Session, saga_id: int, effect_id: Any) -> ActionEffect:
    row = db.get(ActionEffect, effect_id) if isinstance(effect_id, int) and not isinstance(effect_id, bool) else None
    if row is None or row.saga_id != saga_id:
        raise NotFound("Effect not found")
    return row


def _name(raw: Any, fallback: str) -> str:
    return " ".join(str(raw or "").split())[:80] or fallback


def targets(db: Session, member: SagaMember) -> dict:
    """What an effect can be attached to: the template's kinds of action, archetype categories and actions."""
    from domain.actions import KINDS
    from services.resources import ruleset_for

    require_admin(member)
    ruleset = ruleset_for(db, member.saga_id)
    return {"kinds": list(KINDS),
            "categories": [{"key": c["key"], "name": c["name"], "color": c.get("color")} for c in ruleset.archetype_categories],
            # (two actions may share a name: what each is on and the archetypes it comes with tell them apart)
            "actions": [{"key": a["key"], "name": a["name"], "kind": a.get("kind", "common"), "on": a["on"],
                         "with": [ruleset.archetypes[k].name for k in a.get("archetypes") or [] if k in ruleset.archetypes]}
                        for a in ruleset.actions]}


def list_effects(db: Session, member: SagaMember) -> list[dict]:
    require_admin(member)
    return [serialize(row) for row in _rows(db, member.saga_id)]


def _take(db: Session, saga_id: int, keeper: ActionEffect | None, plays: list[dict]) -> None:
    """One effect per target: what `keeper` plays for now, no other effect of the Saga does."""
    for row in _rows(db, saga_id):
        if keeper is not None and row.id == keeper.id:
            continue
        kept = [p for p in (row.data or {}).get("plays") or [] if not any(p["type"] == q["type"] and p["key"] == q["key"] for q in plays)]
        if len(kept) != len((row.data or {}).get("plays") or []):
            row.data = {**row.data, "plays": kept}


def create(db: Session, member: SagaMember, body: dict) -> dict:
    """A new effect: empty, a copy of one (it plays for nothing yet), or an example."""
    require_admin(member)
    if len(_rows(db, member.saga_id)) >= MAX_EFFECTS:
        raise BadRequest(f"At most {MAX_EFFECTS} effects")
    name, source = "New effect", {}
    if body.get("copy_of") is not None:
        original = _get(db, member.saga_id, body["copy_of"])
        name, source = f"{original.name} (copy)", {**(original.data or {}), "plays": []}
    elif body.get("example") is not None:
        example = rules.EXAMPLES.get(body["example"]) if isinstance(body["example"], str) else None
        if example is None:
            raise BadRequest(f"Examples are {list(rules.EXAMPLES)}")
        name, source = example["name"], {k: v for k, v in example.items() if k != "name"}
    try:
        data = rules.clean({**source, **{k: v for k, v in body.items() if k in ("seconds", "level", "plays", "layers")}})
    except rules.EffectError as exc:
        raise BadRequest(str(exc)) from None
    row = ActionEffect(saga_id=member.saga_id, name=_name(body.get("name"), name), data=data)
    db.add(row)
    db.flush()
    _take(db, member.saga_id, row, data["plays"])
    db.commit()
    return serialize(row)


def update(db: Session, member: SagaMember, effect_id: int, body: dict) -> dict:
    require_admin(member)
    row = _get(db, member.saga_id, effect_id)
    if "name" in body:
        row.name = _name(body["name"], row.name)
    try:
        row.data = rules.clean(body, rules.clean(None, row.data or None))
    except rules.EffectError as exc:
        raise BadRequest(str(exc)) from None
    if "plays" in body:
        _take(db, member.saga_id, row, row.data["plays"])
    db.commit()
    return serialize(row)


def delete(db: Session, member: SagaMember, effect_id: int) -> None:
    require_admin(member)
    db.delete(_get(db, member.saga_id, effect_id))
    db.commit()


class ActionEffectBook:
    """What plays for what is done (RenderContext.action_effects), read once for a request."""

    def __init__(self, db: Session, saga_id: int):
        self.db, self.saga_id = db, saga_id
        self._all: dict[int, dict] | None = None

    def _effects(self) -> dict[int, dict]:
        if self._all is None:
            self._all = {row.id: rules.clean(None, row.data or None) for row in _rows(self.db, self.saga_id)}
        return self._all

    def match(self, kind: str | None, category: str | None, action: str | None) -> int | None:
        """The effect that plays for this (None: none is attached)."""
        return rules.match(list(self._effects().items()), kind, category, action)

    def play(self, effect_id: Any) -> dict | None:
        """An effect as browsers play it (None: it's gone, or has no layer)."""
        data = self._effects().get(effect_id) if isinstance(effect_id, int) else None
        return rules.for_play(data) if data and data["layers"] else None
