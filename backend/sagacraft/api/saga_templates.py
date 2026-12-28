"""A Saga's own Saga template (the Template page): variables, types, starting content, export and import.
Changes reach everyone at once (forms, sheets and Stages read the template)."""
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Body, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from api.deps import current_member
from api.fast import fast_json
from db.session import get_db
from models import SagaMember, Stage
from schemas.requests import MapCommand
from services import saga_templates as svc
from services.realtime import hub

router = APIRouter(prefix="/api/sagas/{saga_id}/template")


def _changed(tasks: BackgroundTasks, db: Session, saga_id: int) -> None:
    stage_ids = set(db.scalars(select(Stage.id).where(Stage.saga_id == saga_id)).all())
    tasks.add_task(hub.notify, saga_id, stage_ids, True)


@router.get("")
def get_template(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return fast_json(svc.get(db, member))


@router.post("/command")
def template_command(saga_id: int, body: MapCommand, tasks: BackgroundTasks,
                     member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Commands: variable.add/update/delete/move, override.set, type.add/update/delete, starting.set, info.set."""
    result = svc.command(db, member, body.name, body.args)
    _changed(tasks, db, saga_id)
    return fast_json(result)


@router.get("/export")
def export_template(parts: str | None = None, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Plan 99: `parts`: only these of rules, game, display, starting (comma-separated); none: all four."""
    return svc.export(db, member, [p for p in parts.split(",") if p] if parts is not None else None)


@router.get("/builtins")
def builtin_templates(member: SagaMember = Depends(current_member)):
    """Plan 104: the built-in templates (key, name, version, description), to import from."""
    return svc.builtin_list(member)


@router.post("/import/preview")
def preview_import(body: dict[str, Any] = Body(...), member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """What a file (or a built-in template: {"builtin": key}) holds, part by part, and whether importing it with these
    choices would work: {"file", "modes"}."""
    return svc.import_preview(db, member, svc.source_of(body), body.get("modes"))


@router.post("/import")
def import_template(saga_id: int, tasks: BackgroundTasks, body: dict[str, Any] = Body(...),
                    member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """A template file, or {"file", "modes": {part: skip | add | replace}} to choose what each part does (plan 99)."""
    chosen = ("file" in body or "builtin" in body) and "kinds" not in body and "parts" not in body
    result = svc.import_into(db, member, svc.source_of(body) if chosen else body, body.get("modes") if chosen else None)
    _changed(tasks, db, saga_id)
    return result
