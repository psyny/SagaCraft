"""Tokens (plan 105): character tokens, level-ups, resets and points. See services/tokens.py."""
from fastapi import APIRouter, BackgroundTasks, Body, Depends
from sqlalchemy.orm import Session

from api.deps import current_member
from db.session import get_db
from models import SagaMember
from services import resources, tokens as svc
from services.access import viewer_for
from services.realtime import hub
from services.stages import stages_showing_resource

router = APIRouter(prefix="/api/sagas/{saga_id}")


def _changed(tasks: BackgroundTasks, db: Session, saga_id: int, resource_ids: list[int] = ()) -> None:
    """Everyone refetches their tokens; Stages showing these characters update."""
    tasks.add_task(hub.broadcast, saga_id, {"type": "tokens"})
    stage_ids: set[int] = set()
    for resource_id in resource_ids:
        stage_ids |= stages_showing_resource(db, saga_id, resource_id)
    if stage_ids:
        tasks.add_task(hub.notify, saga_id, stage_ids, False)


@router.post("/build/roll")
def roll_new(body: dict = Body(default={}), member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The DM's rolled score sets for a character not saved yet (sent back with its build)."""
    from services.access import require_admin

    require_admin(member)
    return svc.make_rolls(resources.ruleset_for(db, member.saga_id), body.get("method"))


@router.get("/tokens")
def overview(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return svc.overview(db, member)


@router.post("/tokens")
def give(saga_id: int, tasks: BackgroundTasks, body: dict = Body(default={}), member: SagaMember = Depends(current_member),
         db: Session = Depends(get_db)):
    svc.give(db, member, body.get("member_id"), body.get("level"), body.get("type"))
    _changed(tasks, db, saga_id)
    return svc.overview(db, member)


@router.delete("/tokens/{token_id}")
def take(saga_id: int, token_id: int, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
         db: Session = Depends(get_db)):
    svc.take(db, member, token_id)
    _changed(tasks, db, saga_id)
    return svc.overview(db, member)


@router.post("/tokens/{token_id}/spend")
def spend(saga_id: int, token_id: int, tasks: BackgroundTasks, body: dict = Body(default={}),
          member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """A player's new character, from their character token."""
    resource, notice = svc.spend(db, member, token_id, body.get("type"), body.get("name"))
    tasks.add_task(hub.direct, saga_id, notice)
    _changed(tasks, db, saga_id)
    return resources.serialize_for(db, viewer_for(db, member), resource)


@router.post("/tokens/level-up")
def level_up(saga_id: int, tasks: BackgroundTasks, body: dict = Body(default={}), member: SagaMember = Depends(current_member),
             db: Session = Depends(get_db)):
    changed = svc.level_up(db, member, body.get("resource_ids"), body.get("group_id"), body.get("levels", 1))
    _changed(tasks, db, saga_id, [r.id for r in changed])
    return svc.overview(db, member)


@router.post("/tokens/characters/{resource_id}/{what}")
def character(saga_id: int, resource_id: int, what: str, tasks: BackgroundTasks, body: dict = Body(default={}),
              member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """reset (cleared down to who it is, to be built again to `level`; `new_rolls`), points (`slot`, `amount`), close (what's open is taken back),
    roll (its score sets for a rolled `method`: its players once per token, the DM any time)."""
    if what == "reset":
        svc.reset(db, member, resource_id, bool(body.get("new_rolls")), body.get("level"))
    elif what == "points":
        svc.points(db, member, resource_id, body.get("slot"), body.get("amount"))
    elif what == "close":
        svc.close(db, member, resource_id)
    elif what == "roll":
        resource = svc.roll_scores(db, member, resource_id, body.get("method"))
        _changed(tasks, db, saga_id, [resource_id])
        return resources.serialize_for(db, viewer_for(db, member), resource)
    else:
        from services.errors import NotFound

        raise NotFound("Not found")
    _changed(tasks, db, saga_id, [resource_id])
    return svc.overview(db, member)
