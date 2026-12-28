"""Stages, Sets, cards, the live Stage and grab attention. Every change is pushed in real time."""
from fastapi import APIRouter, BackgroundTasks, Body, Depends
from sqlalchemy.orm import Session

from api.deps import StageContext, current_member, stage_context, stage_step
from api.fast import fast_json
from db.session import get_db
from models import SagaMember, StageActor, StageSet
from schemas.requests import (
    ActorsIn,
    ActorValues,
    AttentionIn,
    CounterChange,
    LiveIn,
    SetCommand,
    SetIn,
    SetUpdate,
    LayersIn,
    StageIn,
    StageUpdate,
)
from services import stages as svc
from services.realtime import hub
from set_types import SET_TYPES

router = APIRouter(prefix="/api/sagas/{saga_id}")


def _push(tasks: BackgroundTasks, saga_id: int, *stage_ids: int, first: int | None = None) -> None:
    tasks.add_task(hub.notify, saga_id, set(stage_ids), False, first)


def _who(member: SagaMember, label: str) -> str:
    """A player's step says who did it (plan 75)."""
    from services.access import member_name

    return label if member.role == "admin" else f"{member_name(member)}: {label}"


def _step_label(db: Session, set_id: int, name: str, args: dict, act: bool = False) -> str | None:
    """Plan 75: a Set command's (or act's) label as a step, if its type names it one."""
    stage_set = db.get(StageSet, set_id)
    kind = SET_TYPES.get(stage_set.type) if stage_set is not None else None
    if kind is None:
        return None
    return kind.act_step_label(stage_set, name, args) if act else kind.step_label(stage_set, name, args)


def _set_label(db: Session, set_id: int, changes: dict) -> str:
    stage_set = db.get(StageSet, set_id)
    name = stage_set.name if stage_set is not None else "A Set"
    keys = set(changes)
    if keys == {"off"}:
        return f"{name} {'put away' if changes['off'] else 'brought back'}"
    if keys <= {"x", "y", "screen"}:
        return f"{name} moved"
    if keys <= {"x", "y", "width", "height", "screen"}:
        return f"{name} resized"
    return f"{name}: settings"


@router.post("/stages/{stage_id}/undo")
def undo_stage(saga_id: int, stage_id: int, tasks: BackgroundTasks, body: dict = Body(default={}),
               member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Command: stage.undo (plan 75): take back the stack's last step (Play or Build), or a given one."""
    from services import undo

    result = undo.undo(db, member, "stage", stage_id, str(body.get("stack") or "play"), body.get("step_id"))
    _after_undo(tasks, db, saga_id, result.pop("changes"), stage_id)
    return {**result, "stage": svc.stage_view(db, member, stage_id)}


@router.post("/stages/{stage_id}/redo")
def redo_stage(saga_id: int, stage_id: int, tasks: BackgroundTasks, body: dict = Body(default={}),
               member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Command: stage.redo (plan 75)."""
    from services import undo

    result = undo.redo(db, member, "stage", stage_id, str(body.get("stack") or "play"), body.get("step_id"))
    _after_undo(tasks, db, saga_id, result.pop("changes"), stage_id)
    return {**result, "stage": svc.stage_view(db, member, stage_id)}


def _after_undo(tasks: BackgroundTasks, db: Session, saga_id: int, changes: list[dict], stage_id: int | None = None) -> None:
    """Everyone sees what an undo changed: its Stages, the Stages showing its resources and maps, the maps' pages."""
    from services import undo

    stages, resources, locations = undo.affected(db, changes)
    if stage_id is not None:
        stages.add(stage_id)
    for resource_id in resources | locations:
        stages |= svc.stages_showing_resource(db, saga_id, resource_id)
    tasks.add_task(hub.notify, saga_id, stages, False)
    for location_id in locations:
        tasks.add_task(hub.broadcast, saga_id, {"type": "location_updated", "id": location_id})


@router.get("/set-types")
def set_types(member: SagaMember = Depends(current_member)):
    return [{"key": t.key, "name": t.name, "uses_actors": t.uses_actors, "actor_kinds": list(t.actor_kinds),
             "default_config": t.default_config()} for t in SET_TYPES.values()]


@router.get("/live")
def live(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return fast_json({"stage": svc.live_view(db, member)})


@router.put("/live")
def set_live(saga_id: int, body: LiveIn, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
             db: Session = Depends(get_db)):
    """Command: set_live_stage (or stop showing with stage_id null)."""
    svc.set_live(db, member, body.stage_id)
    tasks.add_task(hub.notify, saga_id, {body.stage_id} if body.stage_id else set(), True)
    return {"live_stage_id": body.stage_id}


@router.post("/attention")
async def attention(saga_id: int, body: AttentionIn, member: SagaMember = Depends(current_member),
                    db: Session = Depends(get_db)):
    """Command: grab_attention on a Set (or one card) of the live Stage."""
    message = svc.attention(db, member, body.set_id, body.actor_id, body.target)
    await hub.attention(saga_id, message)
    return {"ok": True}


@router.post("/sets/{set_id}/act")
def act(saga_id: int, set_id: int, tasks: BackgroundTasks, body: dict = Body(...), member: SagaMember = Depends(current_member),
        db: Session = Depends(get_db), context: StageContext | None = Depends(stage_context)):
    """A member acting on a Set of the live Stage (the dice tray: add dice, roll; a token moved). Everyone sees it live."""
    name = str(body.get("name") or "")
    label = _step_label(db, set_id, name, body.get("args") or {}, act=True)
    with stage_step(db, member, context, label and _who(member, label), on=label is not None):
        stage_set, result = svc.act(db, member, set_id, name, body.get("args") or {})
    moved = (result or {}).get("moved") if isinstance(result, dict) else None
    if moved:  # a planned move (plan 59): the others see the token go along its route
        tasks.add_task(hub.token_drag, saga_id, {
            "type": "token_route", "stage_id": stage_set.stage_id, "set_id": stage_set.id, "member_id": member.id,
            "location_id": moved["location_id"], "token": moved["token"], "origin": moved["origin"], "path": moved["path"],
            "tile": moved["path"][-1], "moved": True, "dropped": False, "set_visibility": stage_set.visibility})
    _push(tasks, saga_id, stage_set.stage_id, first=member.id)  # whoever acted sees it before the others' Stages are made
    if stage_set.type == "world_map":  # a token moved: the location's map changed (other Stages, its page)
        location_id = svc.shown_location(stage_set)
        if location_id is not None:
            tasks.add_task(hub.notify, saga_id, svc.stages_showing_resource(db, saga_id, location_id), False)
            tasks.add_task(hub.broadcast, saga_id, {"type": "location_updated", "id": location_id})
    return {"ok": True}


@router.post("/sets/{set_id}/ping")
async def ping(saga_id: int, set_id: int, body: dict = Body(...), member: SagaMember = Depends(current_member),
               db: Session = Depends(get_db)):
    """Command: ping a tile of a map Set on the live Stage (players and the DM)."""
    message = svc.ping(db, member, set_id, body.get("tile"))
    await hub.ping(saga_id, message)
    return {"ok": True}


@router.post("/sets/{set_id}/token-drag")
async def token_drag(saga_id: int, set_id: int, body: dict = Body(...), member: SagaMember = Depends(current_member),
                     db: Session = Depends(get_db)):
    """The DM dragging a token on a map Set of the live Stage: others see it go, live (plan 39). Nothing is saved."""
    message = svc.token_drag(db, member, set_id, body.get("token"), body.get("tile"), bool(body.get("dropped")))
    if message is not None:
        await hub.token_drag(saga_id, message)
    return {"ok": True}


@router.post("/sets/{set_id}/token-route")
async def token_route(saga_id: int, set_id: int, body: dict = Body(...), member: SagaMember = Depends(current_member),
                      db: Session = Depends(get_db)):
    """A move being planned on a map Set of the live Stage (plan 59): its route, seen by the others. Nothing is saved."""
    message = svc.token_route(db, member, set_id, body.get("token"), body.get("path"))
    if message is not None:
        await hub.token_drag(saga_id, message)
    return {"ok": True}


@router.get("/stages")
def list_stages(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return svc.list_stages(db, member)


@router.post("/stages")
def create_stage(body: StageIn, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    stage = svc.create_stage(db, member, body.name)
    return fast_json(svc.stage_view(db, member, stage.id))


@router.get("/stages/{stage_id}")
def get_stage(stage_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return fast_json(svc.stage_view(db, member, stage_id))


@router.get("/stages/{stage_id}/as-players")
def get_stage_as_players(stage_id: int, member_id: int | None = None, member: SagaMember = Depends(current_member),
                         db: Session = Depends(get_db)):
    """The DM's player view (plan 59): the Stage as every player sees it, or as one player (member_id)."""
    return fast_json(svc.stage_as_players(db, member, stage_id, member_id))


@router.patch("/stages/{stage_id}")
def update_stage(saga_id: int, stage_id: int, body: StageUpdate, tasks: BackgroundTasks,
                 member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                 context: StageContext | None = Depends(stage_context)):
    """Rename, or switch the layout (canvas: a world to pan; interface: Sets fixed to the screen)."""
    extra = {"environment_id": body.environment_id} if "environment_id" in body.model_fields_set else {}
    if body.controls is not None:
        extra["controls"] = body.controls
    if body.paused is not None:
        extra["paused"] = body.paused
    # Plan 75: its layout and controls are Build's steps; its name, environment and pause aren't
    step = body.layout is not None or body.controls is not None
    with stage_step(db, member, context, "The Stage's layout and controls", on=step):
        svc.update_stage(db, member, stage_id, body.name, body.layout, **extra)
    _push(tasks, saga_id, stage_id)
    return fast_json(svc.stage_view(db, member, stage_id))


@router.put("/stages/{stage_id}/layers")
def order_layers(saga_id: int, stage_id: int, body: LayersIn, tasks: BackgroundTasks,
                 member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                 context: StageContext | None = Depends(stage_context)):
    """Command: put the Sets in this order, bottom to top."""
    with stage_step(db, member, context, "Sets' layers"):
        svc.order_layers(db, member, stage_id, body.set_ids)
    _push(tasks, saga_id, stage_id)
    return fast_json(svc.stage_view(db, member, stage_id))


@router.post("/stages/{stage_id}/duplicate")
def duplicate_stage(stage_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    stage = svc.duplicate_stage(db, member, stage_id)
    return fast_json(svc.stage_view(db, member, stage.id))


@router.delete("/stages/{stage_id}")
def delete_stage(saga_id: int, stage_id: int, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
                 db: Session = Depends(get_db)):
    svc.delete_stage(db, member, stage_id)
    tasks.add_task(hub.notify, saga_id, {stage_id}, True)
    return {"ok": True}


@router.post("/stages/{stage_id}/sets")
def add_set(saga_id: int, stage_id: int, body: SetIn, tasks: BackgroundTasks,
            member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
            context: StageContext | None = Depends(stage_context)):
    kind = SET_TYPES.get(body.type)
    with stage_step(db, member, context, f"{body.name or (kind.name if kind else 'A Set')} added"):
        svc.add_set(db, member, stage_id, body.type, body.name, body.x, body.y, body.config)
    _push(tasks, saga_id, stage_id)
    return fast_json(svc.stage_view(db, member, stage_id))


@router.patch("/sets/{set_id}")
def update_set(saga_id: int, set_id: int, body: SetUpdate, tasks: BackgroundTasks,
               member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
               context: StageContext | None = Depends(stage_context)):
    changes = body.model_dump(exclude_unset=True)
    if body.visibility is not None:
        changes["visibility"] = body.visibility.model_dump()
    with stage_step(db, member, context, _set_label(db, set_id, changes)):
        stage_set = svc.update_set(db, member, set_id, changes)
    _push(tasks, saga_id, stage_set.stage_id)
    return fast_json(svc.stage_view(db, member, stage_set.stage_id))


@router.delete("/sets/{set_id}")
def delete_set(saga_id: int, set_id: int, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
               db: Session = Depends(get_db), context: StageContext | None = Depends(stage_context)):
    stage_set = db.get(StageSet, set_id)
    with stage_step(db, member, context, f"{stage_set.name if stage_set else 'A Set'} deleted"):
        stage_id = svc.delete_set(db, member, set_id)
    _push(tasks, saga_id, stage_id)
    return fast_json(svc.stage_view(db, member, stage_id))


@router.post("/sets/{set_id}/actors")
def add_actors(saga_id: int, set_id: int, body: ActorsIn, tasks: BackgroundTasks,
               member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
               context: StageContext | None = Depends(stage_context)):
    """Command: add_creatures (characters and/or groups) to a Set (an Actors Scene: to one tab)."""
    target = db.get(StageSet, set_id)
    count = len(body.resource_ids or []) + len(body.group_ids or [])
    with stage_step(db, member, context, f"{count} added to {target.name if target else 'the Set'}"):
        stage_set = svc.add_actors(db, member, set_id, body.resource_ids, body.hidden, body.group_ids, body.tab_id, body.take_id,
                                   body.desk_id)
    _push(tasks, saga_id, stage_set.stage_id)
    return fast_json(svc.stage_view(db, member, stage_set.stage_id))


@router.post("/sets/{set_id}/command")
def set_command(saga_id: int, set_id: int, body: SetCommand, tasks: BackgroundTasks,
                member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                context: StageContext | None = Depends(stage_context)):
    """A Set type's named command, e.g. {"name": "turn", "args": {"action": "next"}}."""
    label = _step_label(db, set_id, body.name, body.args or {})
    with stage_step(db, member, context, label, on=label is not None):
        stage_set = svc.run_command(db, member, set_id, body.name, body.args)
    notices = getattr(stage_set, "pending_notices", None)
    if notices:  # plan 76: conditions' reminders and what their effects did
        tasks.add_task(hub.direct, saga_id, notices)
    if body.name in ("turn", "review.confirm"):  # conditions' time and effects: anywhere their creatures show
        _push(tasks, saga_id, stage_set.stage_id, *svc.all_stage_ids(db, saga_id))
    else:
        _push(tasks, saga_id, stage_set.stage_id)
    return fast_json(svc.stage_view(db, member, stage_set.stage_id))


@router.post("/actors/{actor_id}/counter")
def change_actor_counter(saga_id: int, actor_id: int, body: CounterChange, tasks: BackgroundTasks,
                         member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                         context: StageContext | None = Depends(stage_context)):
    """Command: change_counter on a card (an instance keeps its own value; others change the character)."""
    with stage_step(db, member, context):
        actor = svc.change_actor_counter(db, member, actor_id, body.key, body.delta, body.current)
    stage_id = actor.stage_set.stage_id
    _push(tasks, saga_id, *svc.actor_changed_stages(db, member, actor))
    return fast_json(svc.stage_view(db, member, stage_id))


@router.patch("/actors/{actor_id}/values")
def update_actor_values(saga_id: int, actor_id: int, body: ActorValues, tasks: BackgroundTasks,
                        member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                        context: StageContext | None = Depends(stage_context)):
    """Values typed on a card (e.g. initiative in the order tray)."""
    with stage_step(db, member, context):
        actor = svc.update_actor_values(db, member, actor_id, body.attributes)
    stage_id = actor.stage_set.stage_id
    _push(tasks, saga_id, *svc.actor_changed_stages(db, member, actor))
    return fast_json(svc.stage_view(db, member, stage_id))


@router.delete("/actors/{actor_id}")
def delete_actor(saga_id: int, actor_id: int, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
                 db: Session = Depends(get_db), context: StageContext | None = Depends(stage_context)):
    actor = db.get(StageActor, actor_id)
    name = actor.resource.name if actor is not None and actor.resource is not None else "A card"
    with stage_step(db, member, context, f"{name} removed"):
        stage_id = svc.delete_actor(db, member, actor_id)
    _push(tasks, saga_id, stage_id)
    return fast_json(svc.stage_view(db, member, stage_id))
