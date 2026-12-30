"""The characters each member controls, kept on the member (`SagaMember.characters`: character ids, oldest first).

Plan 120: a roll is a character's, so whoever rolls needs their characters at hand. Who controls a character comes
from several places (its players in control, who can edit it, member groups, roles: `services.resources.controller_ids`);
this list is that answer, stored. It is kept by the session itself: any change to one of those places marks the Saga,
and the lists are worked out again before the commit. Nothing else writes it.

The DM controls every character and keeps no list (theirs is empty).
"""
from sqlalchemy import event, inspect, select
from sqlalchemy.orm import Session

from db.session import SessionLocal
from models import Group, GroupMember, Resource, SagaMember

_KEY = "controlled_sagas"
_WATCHED = ("attributes", "editors", "owners", "type", "kind")


def controlled(db: Session, member: SagaMember) -> list[int]:
    """The ids of the characters this member controls (worked out now when the Saga's lists never were)."""
    if member.characters is None:
        refresh(db, member.saga_id)
    return list(member.characters or [])


def refresh(db: Session, saga_id: int) -> None:
    """Every member's list in a Saga, from its characters as they are now."""
    from services.access import default_group_ids
    from services.resources import editors_of, owner_ids, ruleset_for

    ruleset = ruleset_for(db, saga_id)
    members = db.scalars(select(SagaMember).where(SagaMember.saga_id == saga_id)).all()
    players = {m.id for m in members if m.role == "player"}
    in_group: dict[int, set[int]] = {}
    for member_id, group_id in db.execute(select(GroupMember.member_id, GroupMember.group_id).join(
            Group, Group.id == GroupMember.group_id).where(Group.saga_id == saga_id)).all():
        in_group.setdefault(group_id, set()).add(member_id)
    role_group = default_group_ids(db, saga_id).get("players")
    if role_group is not None:
        in_group.setdefault(role_group, set()).update(players)
    lists: dict[int, list[int]] = {m.id: [] for m in members}
    rows = db.scalars(select(Resource).where(Resource.saga_id == saga_id, Resource.kind == "character")
                      .order_by(Resource.id)).all()
    for resource in rows:
        editors = editors_of(resource)
        ids = owner_ids(ruleset, resource) if editors.get("owner") else set()
        ids.update(int(m) for m in editors.get("members", []))
        for group_id in editors.get("groups", []):
            ids.update(in_group.get(group_id, ()))
        for member_id in ids & players:  # the DM has them all; viewers never control
            lists[member_id].append(resource.id)
    for member in members:
        if member.characters != lists[member.id]:
            member.characters = lists[member.id]


def _saga_of(session: Session, row) -> int | None:
    if isinstance(row, Resource):
        return row.saga_id if row.kind == "character" else None
    if isinstance(row, SagaMember):
        return row.saga_id
    if isinstance(row, GroupMember):
        group = session.get(Group, row.group_id) if row.group_id else None
        return group.saga_id if group is not None else None
    return None


def _control_changed(row) -> bool:
    """Whether a changed row may change who controls what."""
    state = inspect(row)
    if isinstance(row, SagaMember):
        return state.attrs.role.history.has_changes()
    if isinstance(row, Resource):
        return any(state.attrs[key].history.has_changes() for key in _WATCHED)
    return True


@event.listens_for(SessionLocal, "before_flush")
def _mark(session, _context, _instances):
    marked = session.info.setdefault(_KEY, set())
    for row in (*session.new, *session.deleted):
        if isinstance(row, (Resource, SagaMember, GroupMember)):
            saga_id = _saga_of(session, row)
            if saga_id is not None:
                marked.add(saga_id)
    for row in session.dirty:
        if isinstance(row, (Resource, SagaMember, GroupMember)) and _control_changed(row):
            saga_id = _saga_of(session, row)
            if saga_id is not None:
                marked.add(saga_id)


@event.listens_for(SessionLocal, "before_commit")
def _keep(session):
    if session.new or session.dirty or session.deleted:
        session.flush()  # what this commit writes is marked now, not after
    if not session.info.get(_KEY):
        return
    from models import Saga

    for saga_id in sorted(session.info.pop(_KEY)):
        if session.get(Saga, saga_id) is not None:  # not a Saga being deleted
            refresh(session, saga_id)
    session.info.pop(_KEY, None)  # the lists themselves are no change of control


@event.listens_for(SessionLocal, "after_rollback")
def _forget(session):
    session.info.pop(_KEY, None)
