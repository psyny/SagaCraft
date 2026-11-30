"""EFX (environment effects): the effects catalog, and the DM's environments (Stages using one update live)."""
from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from api.deps import current_member
from db.session import get_db
from domain import efx
from models import SagaMember
from services import environments as svc
from services.access import require_admin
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
