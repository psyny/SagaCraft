"""EFX (environment effects): the effects catalog, and the DM's environments (Stages using one update live)."""
from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from api.deps import current_member
from db.session import get_db
from domain import efx
from models import SagaMember
from services import environments as svc
from services.access import require_admin
from services.errors import BadRequest
from services.realtime import hub

router = APIRouter(prefix="/api/sagas/{saga_id}")


@router.get("/efx/catalog")
def catalog(member: SagaMember = Depends(current_member)):
    """Effect kinds per layer, their settings and limits (the editor is built from it); the examples."""
    require_admin(member)
    return {**efx.catalog(), "examples": [{"key": k, "name": v["name"]} for k, v in efx.examples().items()],
            "weather_examples": [{"key": k, "name": v["name"]} for k, v in efx.weather_presets().items()],
            "local_weather_examples": [{"key": k, "name": v["name"]} for k, v in efx.local_weather_presets().items()]}


@router.get("/environments")
def list_environments(kind: str = "stage", member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """A kind's environments: stage (the Stages'), weather (world maps', plan 48), local_weather (local maps', plan 87);
    a kind of map weather is made from its presets the first time."""
    return svc.list_environments(db, member, kind)


@router.post("/environments")
def create_environment(body: dict, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{kind?, name?, copy_of?, example?, far?, near?, fore?}"""
    return svc.create(db, member, body or {})


@router.get("/efx/random")
def random_matrix(member: SagaMember = Depends(current_member)):
    """Plan 92: the random environment's eight rows of eight choices (icons; the colours' swatches); plan 93: the
    refinements a description can add."""
    require_admin(member)
    from domain import efx_random

    return {"rows": efx_random.matrix(), "tags": [{"key": k, "name": v} for k, v in efx_random.TAGS.items()]}


@router.post("/efx/random/describe")
def describe_random(body: dict, member: SagaMember = Depends(current_member)):
    """Plan 93: {text, language? (en | pt), previous? (the matrix's picks)}: the description read into the eight
    choices (the rows it inferred, the rest kept) and refinements. Text only: the voice stays in the browser."""
    require_admin(member)
    from domain import efx_describe, efx_random

    try:
        return efx_describe.interpret((body or {}).get("text"), (body or {}).get("language"), (body or {}).get("previous"))
    except efx_random.RecipeError as exc:
        raise BadRequest(str(exc)) from None


@router.post("/environments/random")
def random_environment(saga_id: int, body: dict, tasks: BackgroundTasks, member: SagaMember = Depends(current_member),
                       db: Session = Depends(get_db)):
    """Plan 92: {choices: {row: option}, tags? (plan 93), seed?, stage_id?}: the "Random" environment made from them (replaced if it's
    there); with a Stage, that Stage shows it. Stages showing it update live."""
    from services import stages as stages_svc

    env, recipe = svc.randomize(db, member, body or {})
    stage = None
    stage_id = (body or {}).get("stage_id")
    if stage_id is not None and (isinstance(stage_id, bool) or not isinstance(stage_id, int)):
        raise BadRequest("stage_id: a Stage's id")
    if stage_id is not None:
        stages_svc.update_stage(db, member, stage_id, None, environment_id=env.id)
        stage = stages_svc.stage_view(db, member, stage_id)
    tasks.add_task(hub.notify, saga_id, svc.stages_using(db, member.saga_id, env.id), False)
    return {"environment": svc.serialize(env), **recipe, "stage": stage}


@router.get("/action-effects")
def list_action_effects(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Plan 141: the Saga's action effects, the catalogue of layers the editor is built from, and what an effect can
    be attached to (the template's kinds, categories and actions)."""
    from domain import action_effects as rules
    from services import action_effects

    return {"effects": action_effects.list_effects(db, member), "catalog": rules.catalog(), "targets": action_effects.targets(db, member)}


@router.post("/action-effects")
def create_action_effect(body: dict, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{name?, copy_of?, example?, seconds?, film?, level?, plays?, layers?}"""
    from services import action_effects

    return action_effects.create(db, member, body or {})


@router.patch("/action-effects/{effect_id}")
def update_action_effect(effect_id: int, body: dict, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{name?, seconds?, film?, level?, plays?, layers?}: `layers` and `plays` are replaced whole. What it plays for
    now, no other effect does. Returns every effect (another may have lost a target)."""
    from services import action_effects

    action_effects.update(db, member, effect_id, body or {})
    return action_effects.list_effects(db, member)


@router.delete("/action-effects/{effect_id}", status_code=204)
def delete_action_effect(effect_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    from services import action_effects

    action_effects.delete(db, member, effect_id)


@router.patch("/environments/{env_id}")
def update_environment(saga_id: int, env_id: int, body: dict, tasks: BackgroundTasks,
                       member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{name?, far?, near?, fore?}: a layer is replaced whole. Stages showing it update live."""
    result = svc.update(db, member, env_id, body or {})
    tasks.add_task(hub.notify, saga_id, svc.stages_using(db, member.saga_id, env_id), False)
    return result


@router.delete("/environments/{env_id}", status_code=204)
def delete_environment(saga_id: int, env_id: int, tasks: BackgroundTasks,
                       member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    tasks.add_task(hub.notify, saga_id, svc.delete(db, member, env_id), False)
