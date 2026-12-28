"""Undo (plan 75): the Stage's Play and Build stacks and each map's, kept on the server.

Recording is generic: while a step runs (`recording`), every row of the tracked tables it touches is kept as it was
(snapshots taken when rows load, and of those already loaded when the step starts) and as it is after each flush; the
rows that changed make the step. Nothing else in the app writes undo code: routes say a command is a step (and its
label), Set types which of their commands are (`SetType.step_label`). Undoing works the rows back by domain/undo.py's
rules from what's there now; redo the other way. A step's deleted rows live in it (an actor's temporary upload too,
until the step leaves the stack: `drop_temp_files` waits while a step records).
"""
from __future__ import annotations

import copy
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Iterator

from sqlalchemy import DateTime, event, inspect, select
from sqlalchemy.orm import Session

from domain import map_paint, maps
from domain.undo import IGNORED, rules_for, take_back_row
from models import (CharacterGroup, CharacterGroupMember, LocationMap, Resource, SagaMember, Stage, StageActor, StageSet,
                    StoredFile, UndoStep, utcnow)
from services.errors import BadRequest, NotFound

TRACKED = (Resource, LocationMap, CharacterGroup, CharacterGroupMember, Stage, StageSet, StageActor)
TABLES = {m.__tablename__: m for m in TRACKED}
LIMITS = {"play": 50, "build": 50, "map": 100}
STACKS = {"stage": ("play", "build"), "map": ("map",)}
_KEY = "undo_recording"


def _plain(value: Any) -> Any:
    """A column's value as JSON (dates as text; JSON copied)."""
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return copy.deepcopy(value)


def _row(obj: Any) -> dict:
    mapper = inspect(type(obj))
    return {c.key: _plain(getattr(obj, c.key)) for c in mapper.column_attrs}


def _key(obj: Any) -> tuple[str, tuple]:
    """A row's table and primary key (from its columns: a new row has no identity yet while it's flushed)."""
    ident = tuple(inspect(type(obj)).primary_key_from_instance(obj))
    return type(obj).__tablename__, () if any(v is None for v in ident) else ident


@dataclass
class Recording:
    """A step being recorded: the rows as they were (`before`) and as they are (`after`; None: deleted)."""
    saga_id: int
    member_id: int | None
    scope: str
    scope_id: int
    stack: str
    label: str | None = None
    before: dict[tuple, dict | None] = field(default_factory=dict)
    after: dict[tuple, dict | None] = field(default_factory=dict)
    order: list[tuple] = field(default_factory=list)
    step_id: int | None = None

    def seen(self, obj: Any) -> None:
        table, ident = _key(obj)
        if not ident or (table, ident) in self.before:
            return
        self.before[(table, ident)] = _row(obj)
        self.order.append((table, ident))


class _Nothing:
    """No step is recorded (not from a Stage, not the DM's map editor): a label may still be set, it goes nowhere."""
    label: str | None = None
    step_id: int | None = None


def recording_of(db: Session) -> Recording | None:
    return db.info.get(_KEY)


@event.listens_for(Session, "loaded_as_persistent")
def _loaded(session: Session, obj: Any) -> None:
    rec = session.info.get(_KEY)
    if rec is not None and isinstance(obj, TRACKED):
        rec.seen(obj)


@event.listens_for(Session, "before_flush")
def _before_flush(session: Session, flush_context: Any, instances: Any) -> None:
    rec = session.info.get(_KEY)
    if rec is None:
        return
    for obj in list(session.dirty) + list(session.deleted):
        if isinstance(obj, TRACKED) and _key(obj) not in rec.before:
            # Loaded before the step began (and not snapshotted): its columns as they were, from their history
            row = _row(obj)
            state = inspect(obj)
            for attr in state.mapper.column_attrs:
                history = state.attrs[attr.key].history
                if history.deleted:
                    row[attr.key] = _plain(history.deleted[0])
            table, ident = _key(obj)
            rec.before[(table, ident)] = row
            rec.order.append((table, ident))


@event.listens_for(Session, "after_flush")
def _after_flush(session: Session, flush_context: Any) -> None:
    rec = session.info.get(_KEY)
    if rec is None:
        return
    for obj in session.new:
        if isinstance(obj, TRACKED):
            key = _key(obj)
            if key not in rec.before:
                rec.before[key] = None
                rec.order.append(key)
            rec.after[key] = _row(obj)
    for obj in session.dirty:
        if isinstance(obj, TRACKED) and _key(obj) in rec.before:
            rec.after[_key(obj)] = _row(obj)
    for obj in session.deleted:
        if isinstance(obj, TRACKED) and _key(obj) in rec.before:
            rec.after[_key(obj)] = None


def _changed(before: dict | None, after: dict | None) -> bool:
    if before is None or after is None:
        return before is not after
    return any(before.get(k) != after.get(k) for k in set(before) | set(after) if k not in IGNORED)


def _dice(table: str, row: dict | None) -> bool:
    """A dice roller: its rolls and tray (its config) are never part of a step: dice stay rolled."""
    return table == "stage_sets" and (row or {}).get("type") == "dice"


@contextmanager
def recording(db: Session, member: SagaMember | None, scope: str | None, scope_id: int | None, stack: str | None,
              label: str | None = None) -> Iterator[Recording | _Nothing]:
    """Record what runs inside as one step of a stack (no scope: nothing is recorded). Its label can be set inside."""
    if scope is None or member is None or scope_id is None or stack is None or db.info.get(_KEY) is not None:
        yield _Nothing()
        return
    rec = Recording(member.saga_id, member.id, scope, scope_id, stack, label)
    for obj in list(db.identity_map.values()):
        if isinstance(obj, TRACKED):
            rec.seen(obj)
    db.info[_KEY] = rec
    try:
        yield rec
        db.flush()
    except BaseException:
        db.info.pop(_KEY, None)
        raise
    db.info.pop(_KEY, None)
    _save(db, rec)


def _save(db: Session, rec: Recording) -> None:
    changes = []
    for key in rec.order:
        if key not in rec.after:
            continue
        table, ident = key
        before, after = rec.before.get(key), rec.after.get(key)
        if before is not None and after is not None and (_dice(table, before) or _dice(table, after)):
            before, after = ({k: v for k, v in row.items() if k != "config"} for row in (before, after))
        if not _changed(before, after):
            continue
        changes.append({"table": table, "key": list(ident), "before": before, "after": after})
    if not changes:
        return
    label = rec.label or describe(db, changes)
    # A new step clears Redo
    dropped = db.scalars(select(UndoStep).where(UndoStep.scope == rec.scope, UndoStep.scope_id == rec.scope_id,
                                                UndoStep.stack == rec.stack, UndoStep.undone_at.is_not(None))).all()
    step = UndoStep(saga_id=rec.saga_id, scope=rec.scope, scope_id=rec.scope_id, stack=rec.stack, label=label[:300],
                    member_id=rec.member_id, changes=changes)
    db.add(step)
    for old in dropped:
        db.delete(old)
    db.flush()
    rec.step_id = step.id
    done = db.scalars(select(UndoStep).where(UndoStep.scope == rec.scope, UndoStep.scope_id == rec.scope_id,
                                             UndoStep.stack == rec.stack, UndoStep.undone_at.is_(None))
                      .order_by(UndoStep.id.desc())).all()
    dropped += done[LIMITS[rec.stack]:]
    for old in done[LIMITS[rec.stack]:]:
        db.delete(old)
    db.commit()
    if dropped:
        _purge_files(db, rec.saga_id, dropped)


def _purge_files(db: Session, saga_id: int, steps: list[UndoStep]) -> None:
    """Temporary uploads of actors kept only by steps that left the stack: deleted now."""
    ids = set()
    for step in steps:
        for c in step.changes or []:
            if c["table"] == "stage_actors":
                for row in (c.get("before"), c.get("after")):
                    file_id = ((row or {}).get("config") or {}).get("temp_file_id")
                    if isinstance(file_id, int):
                        ids.add(file_id)
    if not ids:
        return
    used = set()
    for config in db.scalars(select(StageActor.config).join(StageSet).join(Stage).where(Stage.saga_id == saga_id)):
        file_id = (config or {}).get("temp_file_id")
        if file_id in ids:
            used.add(file_id)
    for step in db.scalars(select(UndoStep).where(UndoStep.saga_id == saga_id)):
        text = str(step.changes)
        used |= {i for i in ids if f"'temp_file_id': {i}" in text}
    for file_id in ids - used:
        file = db.get(StoredFile, file_id)
        if file is not None:
            db.delete(file)
    db.commit()


def recording_now(db: Session) -> bool:
    """A step records now (deleted actors' uploads wait for it to leave the stack)."""
    return db.info.get(_KEY) is not None


# -- labels ------------------------------------------------------------------------------------------------------------


def _name(db: Session, table: str, row: dict | None) -> str:
    row = row or {}
    if table == "resources":
        return row.get("name") or "Something"
    if table == "stage_actors":
        resource = db.get(Resource, row.get("resource_id")) if row.get("resource_id") else None
        return resource.name if resource else "A card"
    if table == "stage_sets":
        return row.get("name") or "A Set"
    if table == "location_maps":
        resource = db.get(Resource, row.get("resource_id"))
        return f"{resource.name if resource else 'The'} map"
    if table == "character_groups":
        return row.get("name") or "A group"
    if table == "stages":
        return row.get("name") or "The Stage"
    return "Something"


def _variable(db: Session, table: str, row: dict, key: str) -> str:
    """A variable's name as the Saga template gives it (its key if it's gone)."""
    from services.resources import ruleset_for

    try:
        if table == "character_groups":
            ruleset = ruleset_for(db, row.get("saga_id"))
            return next((a.name for a in ruleset.group_attributes if a.key == key), key)
        resource = db.get(Resource, row.get("id") if table == "resources" else row.get("resource_id"))
        if resource is None:
            return key
        attrs = ruleset_for(db, resource.saga_id).def_for(resource).attributes
        return next((a.name for a in attrs if a.key == key), key)
    except Exception:  # a label is never worth a failed step
        return key


def _number(v: Any) -> Any:
    return v.get("current") if isinstance(v, dict) and "current" in v else v


def describe(db: Session, changes: list[dict]) -> str:
    """A step's label from what it changed, when its route gave none ("Goblin 2: HP 12 → 5", "Thorin: 3 values")."""
    parts = []
    for c in changes[:3]:
        table, before, after = c["table"], c.get("before"), c.get("after")
        name = _name(db, table, after or before)
        if before is None:
            parts.append(f"{name} added")
        elif after is None:
            parts.append(f"{name} removed")
        else:
            values_before = before.get("attributes") if table in ("resources", "character_groups") else \
                ((before.get("config") or {}).get("instance") or {}).get("values") if table == "stage_actors" else None
            values_after = after.get("attributes") if table in ("resources", "character_groups") else \
                ((after.get("config") or {}).get("instance") or {}).get("values") if table == "stage_actors" else None
            changed = [k for k in set(values_before or {}) | set(values_after or {})
                       if (values_before or {}).get(k) != (values_after or {}).get(k)]
            if len(changed) == 1:
                k = changed[0]
                label = _variable(db, table, after or before, k)
                parts.append(f"{name}: {label} {_number((values_before or {}).get(k, '–'))} → {_number((values_after or {}).get(k, '–'))}")
            elif changed:
                parts.append(f"{name}: {len(changed)} values")
            else:
                parts.append(f"{name} changed")
    more = len(changes) - 3
    return ", ".join(parts) + (f" and {more} more" if more > 0 else "")


# -- undo and redo -----------------------------------------------------------------------------------------------------


def _from_row(model: Any, row: dict) -> dict:
    """A kept row's columns as the model takes them (dates back from text)."""
    out = {}
    for attr in inspect(model).column_attrs:
        if attr.key not in row:
            continue
        value = row[attr.key]
        column = attr.columns[0]
        if isinstance(column.type, DateTime) and isinstance(value, str):
            value = datetime.fromisoformat(value)
        out[attr.key] = value
    return out


def _rules(table: str, row: dict | None):
    count = maps.tile_count(((row or {}).get("data") or {}).get("grid") or {}) if table == "location_maps" else 0
    return lambda column: rules_for(table, column, count, map_paint.rle_decode, map_paint.rle_encode, map_paint.CHANNELS)


def _kept_text(db: Session, table: str, row: dict | None, column: str, path: tuple) -> str:
    name = _name(db, table, row)
    if table == "location_maps" and len(path) >= 4 and path[0] == "layers" and path[2] == "tokens":
        token = next((t for l in ((row or {}).get("data") or {}).get("layers", []) for t in l.get("tokens", [])
                      if t.get("id") == path[3]), None)
        return f"{(token or {}).get('name') or 'A token'} changed since: kept"
    if table == "location_maps" and path[:1] == ("fog",):
        return f"The fog on {name.removesuffix(' map')} changed since: kept where it did"
    if column in ("attributes",) or (column == "config" and path[:2] == ("instance", "values")):
        key = path[-1] if path else "a value"
        return f"{name}'s {key} changed since: kept"
    return f"{name} changed since: kept"


def _apply(db: Session, step: UndoStep, again: bool) -> list[str]:
    kept: list[str] = []
    changes = step.changes if again else list(reversed(step.changes))
    touched_maps = set()
    for c in changes:
        model = TABLES.get(c["table"])
        if model is None:
            continue
        ident = tuple(c["key"])
        obj = db.get(model, ident if len(ident) > 1 else ident[0])
        now = _row(obj) if obj is not None else None
        action, row, kept_paths = take_back_row(c["table"], c.get("before"), c.get("after"), now,
                                                _rules(c["table"], now or c.get("before") or c.get("after")), again=again)
        if action == "delete" and obj is not None:
            db.delete(obj)
        elif action == "insert" and row is not None:
            db.add(model(**_from_row(model, row)))
        elif action == "update" and obj is not None and row is not None:
            mapper = inspect(model)
            primary = {col.key for col in mapper.primary_key}
            for column, value in _from_row(model, row).items():
                if column in primary or column in IGNORED:
                    continue
                if getattr(obj, column) != value:
                    setattr(obj, column, value)
            if c["table"] == "location_maps":
                touched_maps.add(obj)
        for column, path in kept_paths:
            text = _kept_text(db, c["table"], now, column, path)
            if text not in kept:
                kept.append(text)
        db.flush()
    for location_map in touched_maps:  # players' composed pictures follow
        location_map.version = (location_map.version or 1) + 1
    return kept


def _step(db: Session, member: SagaMember, scope: str, scope_id: int, stack: str, step_id: int | None, undone: bool) -> UndoStep:
    if stack not in STACKS.get(scope, ()):
        raise BadRequest("No such undo stack")
    query = select(UndoStep).where(UndoStep.saga_id == member.saga_id, UndoStep.scope == scope,
                                   UndoStep.scope_id == scope_id, UndoStep.stack == stack)
    if step_id is not None:
        step = db.scalars(query.where(UndoStep.id == step_id)).first()
    elif undone:
        step = db.scalars(query.where(UndoStep.undone_at.is_not(None)).order_by(UndoStep.undone_at.desc(), UndoStep.id.desc())).first()
    else:
        step = db.scalars(query.where(UndoStep.undone_at.is_(None)).order_by(UndoStep.id.desc())).first()
    if step is None or (step.undone_at is not None) != undone:
        raise NotFound("Nothing to undo" if not undone else "Nothing to redo")
    return step


def undo(db: Session, member: SagaMember, scope: str, scope_id: int, stack: str, step_id: int | None = None) -> dict:
    """Take back the stack's last step (or a given one, even with others after it). The DM's."""
    from services.access import require_admin

    require_admin(member)
    step = _step(db, member, scope, scope_id, stack, step_id, undone=False)
    kept = _apply(db, step, again=False)
    step.undone_at = utcnow()
    db.commit()
    return {"undone": step.label, "step_id": step.id, "kept": kept, "changes": step.changes}


def redo(db: Session, member: SagaMember, scope: str, scope_id: int, stack: str, step_id: int | None = None) -> dict:
    from services.access import require_admin

    require_admin(member)
    step = _step(db, member, scope, scope_id, stack, step_id, undone=True)
    kept = _apply(db, step, again=True)
    step.undone_at = None
    db.commit()
    return {"redone": step.label, "step_id": step.id, "kept": kept, "changes": step.changes}


def stack_view(db: Session, scope: str, scope_id: int, stack: str) -> dict:
    """What Undo and Redo would do now: {"undo": {id, label} | None, "redo": ...}."""
    return stack_views(db, scope, scope_id, (stack,))[stack]


def stack_views(db: Session, scope: str, scope_id: int, stacks: tuple[str, ...]) -> dict[str, dict]:
    """stack_view for several stacks, in one read (a stack keeps few steps: their ids and labels are light)."""
    rows = db.execute(select(UndoStep.id, UndoStep.label, UndoStep.stack, UndoStep.undone_at).where(
        UndoStep.scope == scope, UndoStep.scope_id == scope_id, UndoStep.stack.in_(stacks))).all()
    out = {}
    for stack in stacks:
        mine = [r for r in rows if r.stack == stack]
        last = max((r for r in mine if r.undone_at is None), key=lambda r: r.id, default=None)
        back = max((r for r in mine if r.undone_at is not None), key=lambda r: (r.undone_at, r.id), default=None)
        out[stack] = {"undo": {"id": last.id, "label": last.label} if last else None,
                      "redo": {"id": back.id, "label": back.label} if back else None}
    return out


def affected(db: Session, changes: list[dict]) -> tuple[set[int], set[int], set[int]]:
    """What an undo changed, for the live updates: (Stage ids, resource ids, location ids)."""
    stages, resources, locations = set(), set(), set()
    for c in changes:
        row = c.get("before") or c.get("after") or {}
        if c["table"] == "stages":
            stages.add(row.get("id"))
        elif c["table"] == "stage_sets":
            stages.add(row.get("stage_id"))
        elif c["table"] == "stage_actors":
            stage_set = db.get(StageSet, row.get("set_id"))
            if stage_set is not None:
                stages.add(stage_set.stage_id)
        elif c["table"] == "resources":
            resources.add(row.get("id"))
        elif c["table"] == "location_maps":
            locations.add(row.get("resource_id"))
    return {s for s in stages if s}, {r for r in resources if r}, {loc for loc in locations if loc}
