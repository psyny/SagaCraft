"""Real-time updates over WebSockets, one connection per open Saga.

Every message is built for its connection's member, so filtering stays on the server:
- live_stage: the live Stage as that member may see it (to everyone whose Stage came out different from the last
  one their screen got; whoever made the change gets theirs first),
- stage_updated: ids of Stages that changed (admins refetch what they're editing), with the id of the request that
  changed them (`request`: the screen that made it already has the answer),
- saga_updated: members, groups or Saga settings changed (clients refetch the overview),
- attention: grab attention target (only to members who can see the target),
- location_updated: a location's map changed (clients showing it refetch it, filtered for them),
- live_closed: (live link screens) the link was turned off or replaced,
- ping: a member pointing at a tile of a map Set (to whoever sees the Set; nothing stored).

Live link screens (services/live_link.py) are guest connections: member_id 0 and the token they came with; they
get the live Stage as a viewer, while the token is still the Saga's.

In-memory: works with one API process. Scaling out needs a shared pub/sub (e.g. Redis).
"""
import asyncio
import contextvars
import hashlib
import json
import logging
import time
from dataclasses import dataclass, field

from fastapi import WebSocket
from starlette.concurrency import run_in_threadpool

from db.session import SessionLocal, cost, new_cost
from domain.visibility import can_see
from models import SagaMember

log = logging.getLogger(__name__)

# The id the browser gave the request being answered (`X-SagaCraft-Request`), for the pushes it causes
origin: contextvars.ContextVar[str | None] = contextvars.ContextVar("sagacraft_request", default=None)
# Plan 115: what the asking screen shows of each Set beyond what players see (`X-SagaCraft-Shown`, by Set id): the
# answer's Stage holds that and no more (services.stages.stage_view)
shown: contextvars.ContextVar[dict] = contextvars.ContextVar("sagacraft_shown", default={})


def read_shown(raw: str | None) -> dict[int, dict]:
    """The header's JSON ({"12": {"take": 3}}), kept only if it is what it should be."""
    import json

    try:
        data = json.loads(raw) if raw else {}
    except ValueError:
        return {}
    if not isinstance(data, dict) or len(data) > 200:
        return {}
    out: dict[int, dict] = {}
    for key, value in data.items():
        if str(key).isdigit() and isinstance(value, dict):
            out[int(key)] = {k: v for k, v in value.items() if isinstance(k, str) and isinstance(v, int) and not isinstance(v, bool)}
    return out


class RequestOrigin:
    """ASGI middleware: keeps the request's id for the pushes made while it's answered (its background tasks too)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        found = next((v.decode("latin-1")[:64] for k, v in scope.get("headers") or [] if k == b"x-sagacraft-request"), None)
        token = origin.set(found)
        shown_token = shown.set(read_shown(next((v.decode("latin-1")[:4000] for k, v in scope.get("headers") or [] if k == b"x-sagacraft-shown"), None)))
        # What the answer cost, in the browser's Network panel (Server-Timing): the whole answer and the database's part
        tally = new_cost()
        cost_token = cost.set(tally)
        started = time.perf_counter()

        async def timed(message):
            if message["type"] == "http.response.start":
                total = (time.perf_counter() - started) * 1000
                value = f'app;dur={total:.0f}, db;dur={tally["seconds"] * 1000:.0f};desc="{tally["statements"]} statements"'
                message = {**message, "headers": [*message.get("headers", []), (b"server-timing", value.encode()),
                                                  (b"timing-allow-origin", b"*")]}
            await send(message)

        try:
            await self.app(scope, receive, timed)
        finally:
            origin.reset(token)
            shown.reset(shown_token)
            cost.reset(cost_token)


@dataclass(eq=False)
class Connection:
    websocket: WebSocket
    member_id: int  # 0: a live link screen (guest)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    token: str | None = None  # a guest's live link token
    live: str | None = None  # the live Stage this screen last got (its digest): the same one isn't sent again

    @property
    def guest(self) -> bool:
        return self.token is not None


def stage_digest(stage: dict | None) -> str:
    """A live Stage as sent, in short: two the same have the same one."""
    return hashlib.blake2b(json.dumps(stage, sort_keys=True, default=str).encode(), digest_size=16).hexdigest()


class Hub:
    def __init__(self) -> None:
        self.connections: dict[int, set[Connection]] = {}

    def add(self, saga_id: int, connection: Connection) -> None:
        self.connections.setdefault(saga_id, set()).add(connection)

    def remove(self, saga_id: int, connection: Connection) -> None:
        self.connections.get(saga_id, set()).discard(connection)

    async def _send(self, saga_id: int, connection: Connection, message: dict) -> None:
        if message.get("type") == "live_stage":
            # Most changes leave most screens' Stage as it was (a document edited, a die only its owner sees waiting)
            digest = stage_digest(message.get("stage"))
            if connection.live == digest:
                return
            connection.live = digest
        try:
            async with connection.lock:
                await connection.websocket.send_json(message)
        except Exception:  # noqa: BLE001 - a dead socket must not break the others
            self.remove(saga_id, connection)

    async def notify(self, saga_id: int, stage_ids: set[int] | None = None, saga: bool = False, first: int | None = None) -> None:
        """`first`: the member who made the change: their screens get it before the others' are worked out."""
        connections = list(self.connections.get(saga_id, set()))
        if not connections:
            return
        request = origin.get()
        started, tally = time.perf_counter(), new_cost()
        cost.set(tally)  # (the push's own: the answer's figures are sent already)
        members = [c for c in connections if not c.guest]
        guests = [c for c in connections if c.guest]
        # Only other Stages changed (the DM building one that isn't shown): nobody's live Stage is made again
        live = saga or not stage_ids or await run_in_threadpool(_live_among, saga_id, set(stage_ids))
        if not live:
            guests = []
        waves = [[c for c in members if c.member_id == first], [c for c in members if c.member_id != first]]
        for wave in waves if waves[0] and waves[1] else [members]:
            payloads = await run_in_threadpool(_build_payloads, saga_id, [c.member_id for c in wave],
                                               sorted(stage_ids or []), saga, request, live)
            await asyncio.gather(*(
                self._send(saga_id, c, message) for c in wave for message in payloads.get(c.member_id, [])
            ))
            log.info("push saga=%s screens=%s after=%.0fms db=%.0fms statements=%s", saga_id, len(wave),
                     (time.perf_counter() - started) * 1000, tally["seconds"] * 1000, tally["statements"])
        if guests:
            token, stage = await run_in_threadpool(_guest_payload, saga_id)
            for c in guests:
                if c.token == token:
                    await self._send(saga_id, c, {"type": "live_stage", "stage": stage})
                else:
                    await self._close_guest(saga_id, c)

    async def _close_guest(self, saga_id: int, connection: Connection) -> None:
        """The live link was turned off or replaced: tell the screen, then hang up."""
        await self._send(saga_id, connection, {"type": "live_closed"})
        self.remove(saga_id, connection)
        try:
            await connection.websocket.close(code=4404)
        except Exception:  # noqa: BLE001
            pass

    async def broadcast(self, saga_id: int, message: dict) -> None:
        """A message with no hidden data for everyone in the Saga (e.g. "location 12 changed": each refetches
        what they may see)."""
        connections = [c for c in self.connections.get(saga_id, set()) if not c.guest]
        await asyncio.gather(*(self._send(saga_id, c, message) for c in connections))

    async def direct(self, saga_id: int, messages: dict[int, dict]) -> None:
        """One message per member (built for each: what they may see), to their open screens."""
        connections = [c for c in self.connections.get(saga_id, set()) if not c.guest and c.member_id in messages]
        await asyncio.gather(*(self._send(saga_id, c, messages[c.member_id]) for c in connections))

    async def ping(self, saga_id: int, message: dict) -> None:
        """A ping, to whoever sees its Set (live link screens too)."""
        connections = list(self.connections.get(saga_id, set()))
        if not connections:
            return
        allowed = await run_in_threadpool(_attention_targets, saga_id, [c.member_id for c in connections], message)
        public = {k: v for k, v in message.items() if k != "set_visibility"}
        await asyncio.gather(*(self._send(saga_id, c, public) for c in connections if c.member_id in allowed))

    async def token_drag(self, saga_id: int, message: dict) -> None:
        """A token being dragged (plan 39), to the others who see its Set: where it would land, for those who'd see the
        token there (shared with them, not under their fog where it was or where it's going); the others only learn
        that it isn't (tile: null), so a preview they had goes."""
        connections = [c for c in self.connections.get(saga_id, set()) if c.member_id != message["member_id"]]
        if not connections:
            return
        shown, told = await run_in_threadpool(_drag_targets, saga_id, [c.member_id for c in connections], message)
        public = {k: v for k, v in message.items() if k != "set_visibility"}
        hidden = {**public, "tile": None, "origin": None, "dropped": False, **({"path": None} if "path" in public else {})}
        await asyncio.gather(*(self._send(saga_id, c, public if c.member_id in shown else hidden)
                               for c in connections if c.member_id in told))

    async def action_focus(self, saga_id: int, resource_id: int) -> None:
        """Plan 67: an action ran on a character: to every screen that sees the character (live link screens too), its
        id only, so a map's auto camera can go to its token."""
        connections = list(self.connections.get(saga_id, set()))
        if not connections:
            return
        allowed = await run_in_threadpool(_seeing_targets, saga_id, [c.member_id for c in connections], resource_id)
        message = {"type": "action_focus", "resource_id": resource_id}
        await asyncio.gather(*(self._send(saga_id, c, message) for c in connections if c.member_id in allowed))

    async def attention(self, saga_id: int, message: dict) -> None:
        connections = list(self.connections.get(saga_id, set()))
        if not connections:
            return
        allowed = await run_in_threadpool(_attention_targets, saga_id, [c.member_id for c in connections], message)
        public = {k: message[k] for k in ("type", "stage_id", "set_id", "actor_id")}
        if message.get("target") is not None:
            public["target"] = message["target"]
        await asyncio.gather(*(self._send(saga_id, c, public) for c in connections if c.member_id in allowed))


def _live_among(saga_id: int, stage_ids: set[int]) -> bool:
    """Is the Saga's live Stage one of these?"""
    from sqlalchemy import select

    from models import Saga

    with SessionLocal() as db:
        return db.scalar(select(Saga.live_stage_id).where(Saga.id == saga_id)) in stage_ids


def _build_payloads(saga_id: int, member_ids: list[int], stage_ids: list[int], saga: bool,
                    request: str | None = None, live: bool = True) -> dict[int, list[dict]]:
    from sqlalchemy import select

    from services.stages import live_views

    result: dict[int, list[dict]] = {}
    with SessionLocal() as db:
        members = list(db.scalars(select(SagaMember).where(SagaMember.saga_id == saga_id, SagaMember.id.in_(set(member_ids)))).all())
        views = live_views(db, saga_id, members) if live else {}
        for member in members:
            messages = []
            if saga:
                messages.append({"type": "saga_updated"})
            if live:
                messages.append({"type": "live_stage", "stage": views[member.id]})
            if member.role == "admin" and stage_ids:
                messages.append({"type": "stage_updated", "stage_ids": stage_ids, "request": request})
            result[member.id] = messages
    return result


def _guest_payload(saga_id: int) -> tuple[str | None, dict | None]:
    """The Saga's live link token now, and the live Stage as its guest sees it."""
    from models import Saga
    from services.live_link import guest_view

    with SessionLocal() as db:
        saga = db.get(Saga, saga_id)
        if saga is None or not saga.live_token or saga.is_archived:
            return None, None
        return saga.live_token, guest_view(db, saga)


def _attention_targets(saga_id: int, member_ids: list[int], message: dict) -> set[int]:
    from services.access import guest_viewer, viewer_for

    allowed = set()
    with SessionLocal() as db:
        for member_id in set(member_ids):
            if member_id == 0:  # live link screens: a viewer
                viewer = guest_viewer(db, saga_id)
            else:
                member = db.get(SagaMember, member_id)
                if member is None or member.saga_id != saga_id:
                    continue
                viewer = viewer_for(db, member)
            if not can_see(viewer, message.get("set_visibility")):
                continue
            if message.get("actor_id") is not None and not can_see(viewer, message.get("actor_visibility")):
                continue
            allowed.add(member_id)
    return allowed


def _seeing_targets(saga_id: int, member_ids: list[int], resource_id: int) -> set[int]:
    """Who sees a resource (live link screens: as a viewer)."""
    from models import Resource
    from services.access import guest_viewer, viewer_for
    from services.resources import can_see_resource, ruleset_for

    allowed: set[int] = set()
    with SessionLocal() as db:
        resource = db.get(Resource, resource_id)
        if resource is None or resource.saga_id != saga_id:
            return allowed
        ruleset = ruleset_for(db, saga_id)
        for member_id in set(member_ids):
            if member_id == 0:
                viewer = guest_viewer(db, saga_id)
            else:
                member = db.get(SagaMember, member_id)
                if member is None or member.saga_id != saga_id:
                    continue
                viewer = viewer_for(db, member)
            if can_see_resource(viewer, ruleset, resource):
                allowed.add(member_id)
    return allowed


def _drag_targets(saga_id: int, member_ids: list[int], message: dict) -> tuple[set[int], set[int]]:
    """(who sees the token being dragged where it is going, who sees its Set at all)."""
    from domain import maps as map_rules
    from models import Resource
    from services.access import guest_viewer, viewer_for
    from services.locations import map_row

    shown: set[int] = set()
    told: set[int] = set()
    with SessionLocal() as db:
        resource = db.get(Resource, message["location_id"])
        whole = map_rules.normalize(map_row(db, resource).data) if resource is not None else None
        token = next((t for layer in whole["layers"] for t in layer["tokens"] if t["id"] == message["token"]), None) if whole else None
        for member_id in set(member_ids):
            if member_id == 0:  # live link screens: a viewer
                viewer = guest_viewer(db, saga_id)
            else:
                member = db.get(SagaMember, member_id)
                if member is None or member.saga_id != saga_id:
                    continue
                viewer = viewer_for(db, member)
            if not can_see(viewer, message.get("set_visibility")):
                continue
            told.add(member_id)
            if token is None or message.get("tile") is None:
                continue
            if viewer.is_admin:
                shown.add(member_id)
                continue
            fog = map_rules.effective_fog(whole, viewer.group_ids)
            places = [tuple(message["origin"]), tuple(message["tile"]), *(tuple(t) for t in message.get("path") or [])]
            if can_see(viewer, token.get("visibility")) and all(
                    map_rules.state_at(fog, whole["grid"], p) != map_rules.UNKNOWN for p in places):
                shown.add(member_id)
    return shown, told


hub = Hub()
