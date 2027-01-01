"""Resources (characters, items...) and files."""
from fastapi import APIRouter, BackgroundTasks, Body, Depends, File, Form, Request, Response, UploadFile
from sqlalchemy.orm import Session

from api.deps import StageContext, current_member, stage_context, stage_step
from db.session import get_db
from models import Resource, SagaMember
from schemas.requests import CounterChange, FileIn, FolderIn, FolderRename, ResourceIn, ResourceUpdate
from services import resources as svc
from services import folders, uploads
from services.access import viewer_for
from services.errors import BadRequest, NotFound
from services.realtime import hub
from services import files as file_service
from services.security import cache_headers, verify_file_signature
from services.stages import stages_showing_resource

router = APIRouter(prefix="/api")


def _notify(tasks: BackgroundTasks, db: Session, saga_id: int, resource_id: int) -> None:
    from services.relationships import stages_with_graphs

    stage_ids = stages_showing_resource(db, saga_id, resource_id) | stages_with_graphs(db, saga_id)
    tasks.add_task(hub.notify, saga_id, stage_ids, False)


def _conditions_changed(tasks: BackgroundTasks, db: Session, saga_id: int, result: dict) -> None:
    """Plan 76: an action that put conditions on creatures: every Stage updates (cheap: a push asks each to refetch)."""
    if result.get("conditions"):
        from services.stages import all_stage_ids

        tasks.add_task(hub.notify, saga_id, all_stage_ids(db, saga_id), False)


@router.post("/sagas/{saga_id}/actors/{actor_id}/actions/{key}")
def run_instance_action(saga_id: int, actor_id: int, key: str, tasks: BackgroundTasks, body: dict = Body(default={}),
                        member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                        context: StageContext | None = Depends(stage_context)):
    """Command: run an action on an instance (an NPC's card: its own values; plan 76). The DM's."""
    from models import StageActor
    from services import actions

    with stage_step(db, member, context) as step:
        result = actions.run_on_instance(db, member, actor_id, key, (body or {}).get("targets"))
        actor = db.get(StageActor, actor_id)
        number = ((actor.config or {}).get("instance") or {}).get("number") if actor else None
        step.label = _ran(member, result["action"], f"{actor.resource.name} {number}" if actor and number else "a card")
    _with_step(result, step)
    result.pop("resource_ids", None)
    notices = result.pop("notices")
    if notices:
        tasks.add_task(hub.direct, saga_id, notices)
    stage_ids = set(result.pop("stage_ids") or [])
    if actor is not None:
        stage_ids.add(actor.stage_set.stage_id)
    tasks.add_task(hub.notify, saga_id, stage_ids, False)
    _conditions_changed(tasks, db, saga_id, result)
    return result


@router.get("/sagas/{saga_id}/actors/{actor_id}/actions")
def instance_actions(saga_id: int, actor_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """An instance's actions (its character's type's), for its sheet (plan 76). The DM's."""
    from models import StageActor
    from services import actions
    from services.access import require_admin

    require_admin(member)
    actor = db.get(StageActor, actor_id)
    if actor is None or actor.resource is None or actor.resource.saga_id != member.saga_id:
        raise NotFound("Card not found")
    return {**actions.resource_actions(db, member, actor.resource_id), "party": None}  # an instance has no party


# -- conditions (plan 76): the DM's, each a step of the Stage it's done from ---------------------------------------


def _pushed(tasks: BackgroundTasks, db: Session, saga_id: int, refs: list) -> None:
    from services.conditions import stage_ids_of

    tasks.add_task(hub.notify, saga_id, stage_ids_of(db, saga_id, refs), False)


@router.get("/sagas/{saga_id}/conditions/creatures")
def condition_creatures(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The live Stage's creatures this member sees (an action's "On whom?")."""
    from services import conditions

    return conditions.creatures_seen(db, member)


@router.post("/sagas/{saga_id}/conditions/apply")
def apply_condition(saga_id: int, tasks: BackgroundTasks, body: dict = Body(...), member: SagaMember = Depends(current_member),
                    db: Session = Depends(get_db), context: StageContext | None = Depends(stage_context)):
    """Command: condition.apply: a condition (or an ad-hoc one: `name`) on creatures (`targets`: refs)."""
    from services import conditions

    targets = body.get("targets") or []
    with stage_step(db, member, context) as step:
        result = conditions.apply(db, member, targets, body.get("key"), name=body.get("name"), source=body.get("source"),
                                  level=body.get("level") or 1, params=body.get("params"), rounds=body.get("rounds"),
                                  note=body.get("note") or "", hidden=bool(body.get("hidden")))
        step.label = f"{result['condition']} on {', '.join(result['applied'])}"
    _pushed(tasks, db, saga_id, [t for t in targets if isinstance(t, list)])
    if result["moved"]:
        from services.stages import all_stage_ids

        tasks.add_task(hub.notify, saga_id, all_stage_ids(db, saga_id), False)
    return {**result, "step": _step_ref(step)}


@router.post("/sagas/{saga_id}/conditions/remove")
def remove_condition(saga_id: int, tasks: BackgroundTasks, body: dict = Body(...), member: SagaMember = Depends(current_member),
                     db: Session = Depends(get_db), context: StageContext | None = Depends(stage_context)):
    """Command: condition.remove (one click; the notice's Undo takes it back)."""
    from services import conditions

    with stage_step(db, member, context) as step:
        result = conditions.remove(db, member, body.get("creature"), str(body.get("id")))
        step.label = f"{result['condition']} taken off {result['from']}"
    _pushed(tasks, db, saga_id, [body.get("creature")])
    return {**result, "step": _step_ref(step)}


@router.post("/sagas/{saga_id}/conditions/change")
def change_condition(saga_id: int, tasks: BackgroundTasks, body: dict = Body(...), member: SagaMember = Depends(current_member),
                     db: Session = Depends(get_db), context: StageContext | None = Depends(stage_context)):
    """Command: condition.adjust: −/+ time, −/+ level, its note, hidden, parameters or source."""
    from services import conditions

    with stage_step(db, member, context) as step:
        result = conditions.change(db, member, body.get("creature"), str(body.get("id")), body.get("changes") or {})
        step.label = f"{result['condition']} changed on {result.get('on') or result.get('from')}"
    _pushed(tasks, db, saga_id, [body.get("creature")])
    return {**result, "step": _step_ref(step)}


@router.post("/sagas/{saga_id}/conditions/to-template")
def condition_to_template(saga_id: int, tasks: BackgroundTasks, body: dict = Body(...), member: SagaMember = Depends(current_member),
                          db: Session = Depends(get_db)):
    """An ad-hoc condition's "Add to the template"."""
    from services import conditions

    result = conditions.to_template(db, member, body.get("creature"), str(body.get("id")))
    _pushed(tasks, db, saga_id, [body.get("creature")])
    tasks.add_task(hub.notify, saga_id, None, True)  # the template changed: everyone's rules again
    return result


def _step_ref(step) -> dict | None:
    if getattr(step, "step_id", None) is None:
        return None
    return {"id": step.step_id, "stage_id": step.scope_id, "stack": step.stack}


def _ran(member: SagaMember, action: str, on: str) -> str:
    """Plan 75: an action's step label: who ran what on what."""
    from services.access import member_name

    return f"{member_name(member)} ran {action} on {on}"


def _with_step(result: dict, step) -> None:
    """Plan 75: the action's undo step ({id, stage_id, stack}), on its result and its notices (the DM's Undo)."""
    if getattr(step, "step_id", None) is None:
        return
    ref = {"id": step.step_id, "stage_id": step.scope_id, "stack": step.stack}
    result["step"] = ref
    for notice in (result.get("notices") or {}).values():
        notice["step"] = ref


def _out(db: Session, member: SagaMember, resource) -> dict:
    return svc.serialize_for(db, viewer_for(db, member), resource)


@router.get("/sagas/{saga_id}/resources")
def list_resources(kind: str | None = None, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return svc.list_resources(db, member, kind)


@router.post("/sagas/{saga_id}/resources")
def create_resource(saga_id: int, body: ResourceIn, member: SagaMember = Depends(current_member),
                    db: Session = Depends(get_db)):
    visibility = body.visibility.model_dump() if body.visibility else None
    resource = svc.create_resource(db, member, body.kind, body.type, body.attributes, visibility, body.presentation,
                                   body.instanceable, body.group_ids, body.tags, body.folder_id,
                                   body.owners, body.editors.model_dump() if body.editors else None, body.active,
                                   body.archetypes, subject_id=body.subject_id if "subject_id" in body.model_fields_set else svc.UNCHANGED,
                                   build=body.build)
    return _out(db, member, resource)


@router.post("/sagas/{saga_id}/resources/{resource_id}/build")
def check_build(resource_id: int, body: dict = Body(default={}), member: SagaMember = Depends(current_member),
                db: Session = Depends(get_db)):
    """Plan 100: a character's build worked out without saving it (what's left to choose, what isn't allowed, each
    open choice with its options); no `build`: its saved one."""
    return svc.check_build(db, member, resource_id, body.get("build"), fill=body.get("fill"))


@router.post("/sagas/{saga_id}/build")
def check_new_build(body: dict = Body(default={}), member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The same for a character not made yet (of a type)."""
    return svc.check_build(db, member, None, body.get("build"), body.get("type"), fill=body.get("fill"))


@router.get("/sagas/{saga_id}/resources/{resource_id}")
def get_resource(resource_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return svc.get_resource(db, member, resource_id)


@router.patch("/sagas/{saga_id}/resources/{resource_id}")
def update_resource(saga_id: int, resource_id: int, body: ResourceUpdate, tasks: BackgroundTasks,
                    member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                    context: StageContext | None = Depends(stage_context)):
    visibility = body.visibility.model_dump() if body.visibility else None
    # Plan 75: values changed on a Stage (a sheet, a card's editor) are a step of its Play stack
    with stage_step(db, member, context, on=body.attributes is not None):
        resource = svc.update_resource(db, member, resource_id, body.attributes, visibility, body.presentation,
                                       body.type, body.instanceable, body.group_ids, body.tags, body.folder_id,
                                       body.owners, body.editors.model_dump() if body.editors else None, body.active,
                                       body.archetypes, subject_id=body.subject_id if "subject_id" in body.model_fields_set else svc.UNCHANGED,
                                   build=body.build, done=body.done)
    if body.done and body.build is not None and member.role == "player":
        from services import tokens

        tasks.add_task(hub.direct, saga_id, tokens.done_notice(db, member, resource))  # the DM is told, not asked
    if body.build is not None:
        tasks.add_task(hub.broadcast, saga_id, {"type": "tokens"})
    _notify(tasks, db, saga_id, resource_id)
    return _out(db, member, resource)


@router.post("/sagas/{saga_id}/resources/{resource_id}/use-item")
def use_item(saga_id: int, resource_id: int, tasks: BackgroundTasks, body: dict = Body(...),
             member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
             context: StageContext | None = Depends(stage_context)):
    """Command: use an item from this character's inventory (one less on its counter: uses, charges)."""
    item_id = body.get("item_id")
    if isinstance(item_id, bool) or not isinstance(item_id, int):
        raise BadRequest("item_id: an item")
    with stage_step(db, member, context) as step:
        item = svc.use_item(db, member, resource_id, item_id, body.get("key"))
        step.label = f"{item.name} used"
    _notify(tasks, db, saga_id, item.id)
    return _out(db, member, item)


@router.post("/sagas/{saga_id}/resources/{resource_id}/counter")
def change_counter(saga_id: int, resource_id: int, body: CounterChange, tasks: BackgroundTasks,
                   member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                   context: StageContext | None = Depends(stage_context)):
    """Command: change_counter (e.g. HP -7). Same action a button, shortcut or voice command will use."""
    with stage_step(db, member, context):
        resource = svc.change_counter(db, member, resource_id, body.key, body.delta, body.current)
    _notify(tasks, db, saga_id, resource_id)
    return _out(db, member, resource)


@router.delete("/sagas/{saga_id}/resources/{resource_id}")
def delete_resource(saga_id: int, resource_id: int, tasks: BackgroundTasks,
                    member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    stage_ids = stages_showing_resource(db, saga_id, resource_id)
    svc.delete_resource(db, member, resource_id)
    tasks.add_task(hub.notify, saga_id, stage_ids, False)
    return {"ok": True}


def _folder_out(folder) -> dict:
    return folders.folder_out(folder, 0, True)


@router.get("/sagas/{saga_id}/folders")
def list_folders(kind: str = "document", member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The folders this member may see (the DM: all; others: those holding something they see)."""
    return folders.list_folders(db, member, kind)


@router.post("/sagas/{saga_id}/folders")
def create_folder(body: FolderIn, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return _folder_out(folders.create_folder(db, member, body.kind, body.name))


@router.patch("/sagas/{saga_id}/folders/{folder_id}")
def update_folder(saga_id: int, folder_id: int, body: FolderRename, tasks: BackgroundTasks,
                  member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Rename it, or set who sees it (inherit, or a visibility overriding its resources')."""
    folder = folders.update_folder(db, member, folder_id, body.name, body.inherit,
                                   body.visibility.model_dump() if body.visibility else None)
    tasks.add_task(hub.notify, saga_id, set(), False)  # what players see may have changed
    return _folder_out(folder)


@router.delete("/sagas/{saga_id}/folders/{folder_id}", status_code=204)
def delete_folder(saga_id: int, folder_id: int, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
                  db: Session = Depends(get_db)):
    """The folder goes; its resources stay, out of any folder (with their own visibility)."""
    folders.delete_folder(db, member, folder_id)
    tasks.add_task(hub.notify, saga_id, set(), False)
    return Response(status_code=204)


@router.post("/sagas/{saga_id}/folders/file")
def file_resources(saga_id: int, body: FileIn, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
                   db: Session = Depends(get_db)):
    """Command: file resources in a folder (dragging cards onto a folder)."""
    moved = folders.file_resources(db, member, body.folder_id, body.resource_ids)
    tasks.add_task(hub.notify, saga_id, set(), False)
    return {"moved": moved}


@router.post("/sagas/{saga_id}/files")
async def upload_file(file: UploadFile = File(...), category: str = Form("character"),
                      member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    data = await file.read()
    return uploads.upload_file(db, member, category, file.content_type or "", data)


@router.get("/files/{file_id}")
def get_file(request: Request, file_id: int, e: int = 0, s: str = "", w: int = 0, db: Session = Depends(get_db)):
    """A picture (signed URL); `w`: the width it shows at, for a smaller copy (cards, lists). Cacheable by anyone
    until the URL stops working: browsers and a CDN keep it (a file never changes)."""
    if not verify_file_signature(file_id, e, s):
        raise NotFound("File not found")
    file = svc.get_file(db, file_id)
    width = file_service.variant_width(file, w)
    headers = cache_headers(e, f'"f{file_id}-{width or 0}"')
    if request.headers.get("if-none-match") == headers["ETag"]:
        return Response(status_code=304, headers=headers)
    if width:
        made = file_service.variant(db, file, width)
        return Response(content=made.data, media_type=made.content_type, headers=headers)
    return Response(content=file.data, media_type=file.content_type, headers=headers)


@router.get("/sagas/{saga_id}/resources/{resource_id}/actions")
def resource_actions(saga_id: int, resource_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The Saga template's actions on this character or item (and its party's, for a character), and which this member
    may run."""
    from services import actions

    return actions.resource_actions(db, member, resource_id)


@router.get("/sagas/{saga_id}/resources/{resource_id}/uses/{archetype}")
def ability_ways(saga_id: int, resource_id: int, archetype: str, member: SagaMember = Depends(current_member),
                 db: Session = Depends(get_db)):
    """How this member may use one of the character's archetypes (plan 122): freely, and through which actions."""
    from services import abilities

    return abilities.ways(db, member, resource_id, archetype)


@router.post("/sagas/{saga_id}/resources/{resource_id}/use")
def use_ability(saga_id: int, resource_id: int, tasks: BackgroundTasks, body: dict = Body(default={}),
                member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                context: StageContext | None = Depends(stage_context)):
    """Command (plan 122): this character uses one of its archetypes (casts a spell), through an action that pays
    for it (`action`: a spell slot) or freely; the live Stage's ability Sets show it."""
    from services import abilities

    with stage_step(db, member, context) as step:
        used = abilities.use(db, member, resource_id, (body or {}).get("archetype"), (body or {}).get("action"))
        result = used["result"]
        if result is not None:
            target = db.get(Resource, resource_id)
            step.label = _ran(member, result["action"], target.name if target else "something")
    stage_ids = set(used["stage_ids"])
    if result is None:
        if stage_ids:
            tasks.add_task(hub.notify, saga_id, stage_ids, False)
        return {"used": True}
    _with_step(result, step)
    for changed in result.pop("resource_ids"):
        _notify(tasks, db, saga_id, changed)
    notices = result.pop("notices")
    if notices:
        tasks.add_task(hub.direct, saga_id, notices)
    _conditions_changed(tasks, db, saga_id, result)
    stage_ids |= set(result.pop("stage_ids"))
    if stage_ids:
        tasks.add_task(hub.notify, saga_id, stage_ids, False)
    return result


@router.post("/sagas/{saga_id}/resources/{resource_id}/actions/{key}")
def run_resource_action(saga_id: int, resource_id: int, key: str, tasks: BackgroundTasks, body: dict = Body(default={}),
                        member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                        context: StageContext | None = Depends(stage_context)):
    """Command: run an action on this character or item (all its changes at once, or none). `targets`: the creatures
    picked for its Conditions lines on picked creatures (plan 76)."""
    from services import actions

    with stage_step(db, member, context) as step:
        result = actions.run_on_resource(db, member, resource_id, key, (body or {}).get("targets"))
        target = db.get(Resource, resource_id)
        step.label = _ran(member, result["action"], target.name if target else "something")
    _with_step(result, step)
    for changed in result.pop("resource_ids"):  # every changed one (some this member may not see)
        _notify(tasks, db, saga_id, changed)
    notices = result.pop("notices")
    if notices:  # who else is told it ran (the DM; everyone, if the action says so)
        tasks.add_task(hub.direct, saga_id, notices)
    target = db.get(Resource, resource_id)
    if target is not None and target.kind == "character":  # plan 67: maps' auto camera goes to its token
        tasks.add_task(hub.action_focus, saga_id, resource_id)
    _conditions_changed(tasks, db, saga_id, result)
    stage_ids = result.pop("stage_ids")
    if stage_ids:  # its dice, thrown on the live Stage's dice roller
        tasks.add_task(hub.notify, saga_id, set(stage_ids), False)
    return result


@router.get("/sagas/{saga_id}/actions/actors")
def action_actors(saga_id: int, stage_id: int | None = None, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The Stage's Action control: the characters, items and groups this member runs actions on, with those actions
    (`stage_id`: each group says whether it has a character on that Stage)."""
    from services import actions

    return actions.actors(db, member, stage_id)


@router.post("/sagas/{saga_id}/actions/groups/{key}")
def run_groups_action(saga_id: int, key: str, tasks: BackgroundTasks, body: dict = Body(default={}),
                      member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                      context: StageContext | None = Depends(stage_context)):
    """Command (plan 145): run an action on several groups at once (`group_ids`), as one step: the Action control's "All".
    `stage_id` (plan 148): only on their characters with a card on that Stage."""
    from services import actions

    with stage_step(db, member, context) as step:
        result = actions.run_on_groups(db, member, (body or {}).get("group_ids"), key, (body or {}).get("targets"),
                                       (body or {}).get("stage_id"))
        step.label = _ran(member, result["action"], "all groups")
    _with_step(result, step)
    for changed in result.pop("resource_ids"):
        _notify(tasks, db, saga_id, changed)
    notices = result.pop("notices")
    if notices:
        tasks.add_task(hub.direct, saga_id, notices)
    stage_ids = result.pop("stage_ids")
    if stage_ids:
        tasks.add_task(hub.notify, saga_id, set(stage_ids), False)
    return result


@router.get("/sagas/{saga_id}/character-groups/{group_id}/actions")
def group_actions(saga_id: int, group_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    from services import actions

    return actions.group_actions(db, member, group_id)


@router.post("/sagas/{saga_id}/character-groups/{group_id}/actions/{key}")
def run_group_action(saga_id: int, group_id: int, key: str, tasks: BackgroundTasks, body: dict = Body(default={}),
                     member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                     context: StageContext | None = Depends(stage_context)):
    """Command: run an action on a group (the DM; or a player it lets run it, from their character's party)."""
    from models import CharacterGroup
    from services import actions

    with stage_step(db, member, context) as step:
        result = actions.run_on_group(db, member, group_id, key, (body or {}).get("targets"), (body or {}).get("stage_id"))
        group = db.get(CharacterGroup, group_id)
        step.label = _ran(member, result["action"], group.name if group else "a group")
    _with_step(result, step)
    for changed in result.pop("resource_ids"):  # every changed one (some this member may not see)
        _notify(tasks, db, saga_id, changed)
    notices = result.pop("notices")
    if notices:  # who else is told it ran (the DM; everyone, if the action says so)
        tasks.add_task(hub.direct, saga_id, notices)
    stage_ids = result.pop("stage_ids")
    if stage_ids:  # its dice, thrown on the live Stage's dice roller
        tasks.add_task(hub.notify, saga_id, set(stage_ids), False)
    return result
