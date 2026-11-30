"""Locations' maps (the map for a viewer, the DM's map commands), tags, players' composed map picture, and the
fog presets map Sets draw the fog with (built on the Locations page)."""
from fastapi import APIRouter, BackgroundTasks, Body, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from api.deps import StageContext, current_member, stage_context, stage_step
from db.session import get_db
from infrastructure.config.settings import settings
from models import SagaMember
from schemas.requests import FogPresetIn, FogPresetUpdate, MapCommand
from domain import map_paint
from services import fog_presets
from services import locations as svc
from services.errors import NotFound
from services.security import cache_headers
from services.realtime import hub
from services.stages import stages_showing_resource

router = APIRouter(prefix="/api")


@router.get("/sagas/{saga_id}/locations/graph")
def location_graph(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """The location map: how the locations this member sees link to each other, and which are part of which."""
    return svc.location_graph(db, member)


@router.get("/map-painter")
def map_painter_styles():
    """The style picker offers preview packs in development."""
    styles = []
    for key in map_paint.available_styles(development=settings.is_development):
        art = map_paint.style_pack(key)["style"]
        styles.append({"key": key, "name": art["name"], "description": art.get("description", ""),
                       "wip": bool(art.get("wip")), "map_kind": art["map_kind"]})
    return {"styles": styles}


@router.get("/map-painter/{style}")
def map_painter_style(request: Request, style: str):
    """A map painting style (plan 48): its types, how each is drawn, its sprites. Not secret and needed by every viewer
    of a painted map (the live link too): no sign-in; cached."""
    if style != map_paint.LEGACY_STYLE and style not in map_paint.available_styles(development=settings.is_development):
        raise NotFound("No such map painting style")
    pack = map_paint.style_pack(style)
    headers = {"Cache-Control": "public, max-age=600", "ETag": f'"mp-{pack["version"]}"'}
    if request.headers.get("if-none-match") == headers["ETag"]:
        return Response(status_code=304, headers=headers)
    return JSONResponse(pack, headers=headers)


@router.get("/sagas/{saga_id}/locations/{resource_id}/map")
def get_map(resource_id: int, layer: str | None = None, member: SagaMember = Depends(current_member),
            db: Session = Depends(get_db)):
    return svc.get_map(db, member, resource_id, layer)


@router.get("/sagas/{saga_id}/locations/{resource_id}/map/players")
def get_map_as_players(resource_id: int, layer: str | None = None, fog: bool = True, member: SagaMember = Depends(current_member),
                       db: Session = Depends(get_db)):
    """The map as the players see it (the DM's download; `fog=false`: as if the fog were off)."""
    return svc.get_map_as_players(db, member, resource_id, layer, fog)


@router.post("/sagas/{saga_id}/locations/{resource_id}/map/command")
def map_command(saga_id: int, resource_id: int, body: MapCommand, tasks: BackgroundTasks,
                member: SagaMember = Depends(current_member), db: Session = Depends(get_db),
                context: StageContext | None = Depends(stage_context)):
    """A map command (paint fog, link a resource, save a path...). The location page's tools and the map Sets'
    send the same. Stages showing the location and open location pages update live.
    Plan 75: tokens and fog changed from a Stage are a step of its Play stack; the other edits (and all the map
    editor's: `scope: "map"`) of the map's own stack; the daytime and the weather aren't steps."""
    from services.undo import recording

    args = dict(body.args or {})
    editor = args.pop("scope", None) == "map"
    if body.name in NOT_MAP_STEPS:
        step = recording(db, member, None, None, None)
    elif body.name in PLAY_MAP_COMMANDS and context is not None and not editor:
        step = stage_step(db, member, context)
    elif member.role == "admin":
        step = recording(db, member, "map", resource_id, "map", MAP_STEP_LABELS.get(body.name))
    else:
        step = recording(db, member, None, None, None)
    with step:
        result = svc.run_command(db, member, resource_id, body.name, args)
    tasks.add_task(hub.notify, saga_id, stages_showing_resource(db, saga_id, resource_id), False)
    tasks.add_task(hub.broadcast, saga_id, {"type": "location_updated", "id": resource_id})
    return result


# Plan 75: map commands and the undo stacks
PLAY_MAP_COMMANDS = {"tokens.save", "tokens.move", "tokens.delete", "tokens.layer", "fog.paint", "fog.fill", "paint.door.set",
                     "paint.effect.set", "paint.light.set"}
NOT_MAP_STEPS = {"ambience.set"}
MAP_STEP_LABELS = {
    "images.set": "Pictures", "grid.set": "Grid", "background.set": "Background", "layers.add": "Layer added",
    "layers.update": "Layer changed", "layers.move": "Layers reordered", "layers.delete": "Layer deleted",
    "moves.paint": "Movement costs", "elevation.paint": "Elevation", "walls.paint": "Walls", "walls.from_paint": "Walls from boundaries",
    "fog.set": "Fog of war on or off", "fog.paint": "Fog painted", "fog.fill": "Fog filled", "links.add": "Link added",
    "links.remove": "Link removed", "links.hide": "Link shown or hidden", "links.move": "Link moved", "paths.save": "Path",
    "paths.delete": "Path deleted", "regions.save": "Region", "regions.delete": "Region deleted", "labels.save": "Label",
    "labels.delete": "Label deleted", "tokens.save": "Token", "tokens.move": "Token moved", "tokens.delete": "Token deleted",
    "tokens.layer": "Token's layer", "painter.set": "Painting settings", "tactical.set": "Tactical map settings",
    "paint.tiles": "Terrain painted", "paint.scenery": "Scenery painted", "paint.boundaries": "Boundaries painted",
    "paint.boundaries.turn": "Boundaries turned", "paint.door.set": "Door", "paint.effects": "Effects painted", "paint.connect": "Roads and rivers",
    "paint.effect.set": "Effect toggled",
    "paint.light.save": "Light edited", "paint.light.set": "Light toggled", "paint.light.delete": "Light erased",
    "paint.features.save": "Feature", "paint.features.add": "Features placed", "paint.features.delete": "Features erased",
}


@router.post("/sagas/{saga_id}/locations/{resource_id}/map/undo")
def undo_map(saga_id: int, resource_id: int, tasks: BackgroundTasks, body: dict = Body(default={}),
             member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Command: map.undo (plan 75): take back the map's last edit (or a given one)."""
    from services import undo

    result = undo.undo(db, member, "map", resource_id, "map", body.get("step_id"))
    _map_undone(tasks, db, saga_id, resource_id, result.pop("changes"))
    return {**result, "map": svc.get_map(db, member, resource_id, body.get("layer"))}


@router.post("/sagas/{saga_id}/locations/{resource_id}/map/redo")
def redo_map(saga_id: int, resource_id: int, tasks: BackgroundTasks, body: dict = Body(default={}),
             member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """Command: map.redo (plan 75)."""
    from services import undo

    result = undo.redo(db, member, "map", resource_id, "map", body.get("step_id"))
    _map_undone(tasks, db, saga_id, resource_id, result.pop("changes"))
    return {**result, "map": svc.get_map(db, member, resource_id, body.get("layer"))}


def _map_undone(tasks: BackgroundTasks, db: Session, saga_id: int, resource_id: int, changes: list[dict]) -> None:
    tasks.add_task(hub.notify, saga_id, stages_showing_resource(db, saga_id, resource_id), False)
    tasks.add_task(hub.broadcast, saga_id, {"type": "location_updated", "id": resource_id})


@router.get("/sagas/{saga_id}/fog-presets")
def list_fog_presets(member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return fog_presets.list_presets(db, member)


def _fog_changed(tasks: BackgroundTasks, db: Session, saga_id: int) -> None:
    """Map Sets draw the fog with presets: their Stages update live."""
    tasks.add_task(hub.notify, saga_id, fog_presets.stages_with_map_sets(db, saga_id), False)


@router.post("/sagas/{saga_id}/fog-presets")
def create_fog_preset(saga_id: int, body: FogPresetIn, tasks: BackgroundTasks,
                      member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    result = fog_presets.create(db, member, body.name, body.look, body.copy_of)
    _fog_changed(tasks, db, saga_id)
    return result


@router.patch("/sagas/{saga_id}/fog-presets/{preset_id}")
def update_fog_preset(saga_id: int, preset_id: int, body: FogPresetUpdate, tasks: BackgroundTasks,
                      member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    result = fog_presets.update(db, member, preset_id, body.name, body.changes)
    _fog_changed(tasks, db, saga_id)
    return result


@router.delete("/sagas/{saga_id}/fog-presets/{preset_id}", status_code=204)
def delete_fog_preset(saga_id: int, preset_id: int, tasks: BackgroundTasks,
                      member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    fog_presets.delete(db, member, preset_id)
    _fog_changed(tasks, db, saga_id)


@router.get("/sagas/{saga_id}/tags")
def tags(kind: str | None = None, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    return svc.tags(db, member, kind)


@router.get("/maps/{resource_id}")
def composed_map(request: Request, resource_id: int, g: str = "", e: int = 0, s: str = "", v: int = 0, l: str = "",  # noqa: E741
                 db: Session = Depends(get_db)):
    """A location's composed picture of one layer for one fog (signed URL, handed out by the map's render). Its URL
    names the map's version (every change but tokens makes a new one), so it's cached like a file."""
    if not svc.verify_map_signature(resource_id, g, e, s, l):
        raise NotFound("Map not found")
    headers = cache_headers(e, f'"m{resource_id}-{v}-{g}-{l}"')
    if request.headers.get("if-none-match") == headers["ETag"]:
        return Response(status_code=304, headers=headers)
    groups = [int(x) for x in g.split(",") if x.strip().isdigit()]
    return Response(content=svc.compose(db, resource_id, groups, l or None), media_type="image/webp", headers=headers)
