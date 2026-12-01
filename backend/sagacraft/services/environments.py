"""EFX environments (the DM's): build them on the EFX page, pick one per Stage; the Stage's EFX Sets show its layers.

- Only Saga admins see and edit environments; players get what a Stage's EFX Sets draw (render_layer), with
  pictures as signed URLs.
- Editing an environment updates every Stage using it, live (the routes push them).
See domain/efx.py and docs/concepts/efx.md.
"""
import copy
import secrets
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain import efx, efx_random
from models import Environment, SagaMember, Stage, StoredFile, Saga
from services.access import require_admin
from services.errors import BadRequest, NotFound
from services.security import signed_file_url

MAX_ENVIRONMENTS = 100


def _with_urls(layer: dict) -> dict:
    """A layer as drawn: each uploaded picture gets a signed URL beside its id (`<key>_url`)."""
    out = copy.deepcopy(layer or {"effects": []})
    for effect in out.get("effects", []):
        if effect.get("kind") == "landscape":
            effect["params"] = efx.landscape_params(effect.get("params", {}))
        for spec in efx.EFFECTS.get(effect.get("kind"), {}).get("params", []):
            value = effect.get("params", {}).get(spec["key"])
            if spec["type"] == "image":
                effect["params"][f"{spec['key']}_url"] = signed_file_url(value) if isinstance(value, int) else None
    return out


def serialize(env: Environment) -> dict:
    return {"id": env.id, "name": env.name, "kind": env.kind or "stage", **{layer: _with_urls(getattr(env, layer)) for layer in efx.LAYERS}}


def weather_view(env: Environment) -> dict:
    """A map weather as a map's viewers get it: what to draw at the map's height (near, plan 87: with how high it
    reaches) and above it (fore)."""
    near = _with_urls(env.near)
    near["height"] = efx.weather_height((env.near or {}).get("height"))
    return {"id": env.id, "name": env.name, "kind": env.kind, "near": near, "fore": _with_urls(env.fore)}


def _kind(raw: Any) -> str:
    if raw is None:
        return "stage"
    if raw not in efx.KINDS:
        raise BadRequest(f"An environment is one of {list(efx.KINDS)}")
    return raw


# Each kind of map weather is seeded once (deleting them all leaves none): world maps' since plan 48, local maps'
# since plan 87 (an older Saga gets them the first time it opens the list)
_SEEDED = {"weather": "map_weather_seeded", "local_weather": "local_weather_seeded"}


def preset_layers(preset: dict, kind: str) -> dict:
    """A preset's (an example's) layers, as a kind of environment keeps them."""
    raw = {layer: {"effects": preset.get(layer, [])} for layer in efx.LAYERS}
    if kind in efx.WEATHER_KINDS:
        raw["near"]["height"] = preset.get("height")
    return {layer: efx.clean_layer(layer, raw[layer], kind) for layer in efx.LAYERS}


def _seed_weathers(db: Session, saga_id: int, kind: str) -> None:
    """A Saga's map weathers of a kind start as its presets."""
    saga = db.get(Saga, saga_id)
    own = dict(saga.settings) if isinstance(saga.settings, dict) else {}
    if own.get(_SEEDED[kind]):
        return
    for preset in efx.presets_for(kind).values():
        db.add(Environment(saga_id=saga_id, name=preset["name"], kind=kind, **preset_layers(preset, kind)))
    own[_SEEDED[kind]] = True
    saga.settings = own
    db.commit()


def _get(db: Session, saga_id: int, env_id: Any) -> Environment:
    env = db.get(Environment, env_id) if isinstance(env_id, int) and not isinstance(env_id, bool) else None
    if env is None or env.saga_id != saga_id:
        raise NotFound("Environment not found")
    return env


def _name(raw: Any, fallback: str) -> str:
    name = " ".join(str(raw or "").split())[:80]
    return name or fallback


def _check_files(db: Session, saga_id: int, layers: dict) -> None:
    ids = efx.files_in(layers)
    if not ids:
        return
    found = set(db.scalars(select(StoredFile.id).where(StoredFile.id.in_(ids), StoredFile.saga_id == saga_id)).all())
    if ids - found:
        raise BadRequest("A picture isn't one of this Saga's uploads")


def _clean_layers(db: Session, saga_id: int, raw: dict, current: Environment | None, kind: str) -> dict:
    layers = {layer: getattr(current, layer) if current else {"effects": []} for layer in efx.LAYERS}
    for layer in efx.LAYERS:
        if layer in raw:
            try:
                layers[layer] = efx.clean_layer(layer, raw[layer], kind)
            except efx.EfxError as exc:
                raise BadRequest(str(exc)) from None
    _check_files(db, saga_id, layers)
    return layers


def list_environments(db: Session, member: SagaMember, kind: str | None = "stage") -> list[dict]:
    """A kind's environments (stage: the Stages'; weather: world maps'; local_weather: local maps')."""
    require_admin(member)
    kind = _kind(kind)
    if kind in efx.WEATHER_KINDS:
        _seed_weathers(db, member.saga_id, kind)
    rows = db.scalars(select(Environment).where(Environment.saga_id == member.saga_id, Environment.kind == kind)
                      .order_by(Environment.name, Environment.id)).all()
    return [serialize(e) for e in rows]


def create(db: Session, member: SagaMember, data: dict) -> dict:
    """A new environment: empty, a copy of one, or one of the examples."""
    require_admin(member)
    count = len(db.scalars(select(Environment.id).where(Environment.saga_id == member.saga_id)).all())
    if count >= MAX_ENVIRONMENTS:
        raise BadRequest(f"At most {MAX_ENVIRONMENTS} environments")
    kind = _kind(data.get("kind"))
    source: dict = {}
    name = "New weather" if kind in efx.WEATHER_KINDS else "New environment"
    if data.get("copy_of") is not None:
        original = _get(db, member.saga_id, data["copy_of"])
        source = {layer: getattr(original, layer) for layer in efx.LAYERS}
        name = f"{original.name} (copy)"
        kind = original.kind or "stage"
    elif data.get("example") is not None:
        examples = efx.presets_for(kind)
        example = examples.get(data["example"])
        if example is None:
            raise BadRequest(f"Examples are {list(examples)}")
        source = preset_layers(example, kind)
        name = example["name"]
    layers = _clean_layers(db, member.saga_id, {**efx.empty_layers(), **source, **{k: v for k, v in data.items() if k in efx.LAYERS}}, None, kind)
    env = Environment(saga_id=member.saga_id, name=_name(data.get("name"), name), kind=kind, **layers)
    db.add(env)
    db.commit()
    return serialize(env)


def randomize(db: Session, member: SagaMember, data: dict) -> tuple[Environment, dict]:
    """Plan 92: an environment made from the DM's eight choices (`choices`; plan 93: refinements, `tags`; `seed`, else a
    new one), kept as the Saga's
    "Random" environment (made the first time, then replaced: renamed, it's kept and the next one is new)."""
    require_admin(member)
    try:
        choices = efx_random.check(data.get("choices"))
        tags = efx_random.check_tags(data.get("tags"))  # plan 93: the refinements a description gave
    except efx_random.RecipeError as exc:
        raise BadRequest(str(exc)) from None
    seed = data.get("seed")
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed < 2 ** 31:
        seed = secrets.randbelow(2 ** 31)
    made = efx_random.generate(choices, seed, tags)
    env = db.scalars(select(Environment).where(Environment.saga_id == member.saga_id, Environment.kind == "stage",
                                               Environment.name == efx_random.NAME).order_by(Environment.id)).first()
    if env is None:
        if len(db.scalars(select(Environment.id).where(Environment.saga_id == member.saga_id)).all()) >= MAX_ENVIRONMENTS:
            raise BadRequest(f"At most {MAX_ENVIRONMENTS} environments")
        env = Environment(saga_id=member.saga_id, name=efx_random.NAME, kind="stage", **efx.empty_layers())
        db.add(env)
    for layer in efx.LAYERS:
        setattr(env, layer, made[layer])
    db.commit()
    return env, {"choices": choices, "tags": tags, "seed": seed}


def update(db: Session, member: SagaMember, env_id: int, data: dict) -> dict:
    require_admin(member)
    env = _get(db, member.saga_id, env_id)
    if "name" in data:
        env.name = _name(data["name"], env.name)
    layers = _clean_layers(db, member.saga_id, data, env, env.kind or "stage")
    for layer in efx.LAYERS:
        setattr(env, layer, layers[layer])
    db.commit()
    return serialize(env)


def delete(db: Session, member: SagaMember, env_id: int) -> set[int]:
    """Stages that showed it show none now: their ids, to update them."""
    require_admin(member)
    env = _get(db, member.saga_id, env_id)
    stage_ids = stages_using(db, member.saga_id, env.id)
    for stage in db.scalars(select(Stage).where(Stage.environment_id == env.id)).all():
        stage.environment_id = None
    db.delete(env)
    db.commit()
    return stage_ids


def stages_using(db: Session, saga_id: int, env_id: int) -> set[int]:
    return set(db.scalars(select(Stage.id).where(Stage.saga_id == saga_id, Stage.environment_id == env_id)).all())


def check_environment(db: Session, saga_id: int, env_id: Any) -> int | None:
    """A Stage's environment: one of the Saga's (not a map weather), or None."""
    if env_id is None:
        return None
    env = _get(db, saga_id, env_id)
    if env.kind in efx.WEATHER_KINDS:
        raise BadRequest("That's a map weather, not a Stage's environment")
    return env.id


def map_weather(db: Session, saga_id: int, env_id: Any) -> Environment | None:
    """One of the Saga's map weathers, of either kind (None: there's no such one, or it's gone)."""
    if isinstance(env_id, bool) or not isinstance(env_id, int):
        return None
    env = db.get(Environment, env_id)
    return env if env is not None and env.saga_id == saga_id and env.kind in efx.WEATHER_KINDS else None


class EfxBook:
    """What EFX Sets draw (RenderContext.efx): the layers of their Stage's environment, and the DM's choices."""

    def __init__(self, db: Session, saga_id: int):
        self.db, self.saga_id = db, saga_id
        self._cache: dict[int, Environment | None] = {}

    def environment(self, env_id: int | None) -> Environment | None:
        if env_id is None:
            return None
        if env_id not in self._cache:
            env = self.db.get(Environment, env_id)
            self._cache[env_id] = env if env is not None and env.saga_id == self.saga_id else None
        return self._cache[env_id]

    def layer(self, env_id: int | None, layer: str) -> dict:
        env = self.environment(env_id)
        return _with_urls(getattr(env, layer)) if env else {"effects": []}

    def choices(self) -> list[dict]:
        """The Stage's EFX control: the Saga's environments, not its map weathers (plan 91)."""
        rows = self.db.scalars(select(Environment).where(Environment.saga_id == self.saga_id)
                               .order_by(Environment.name, Environment.id)).all()
        return [{"id": e.id, "name": e.name} for e in rows if (e.kind or "stage") not in efx.WEATHER_KINDS]
