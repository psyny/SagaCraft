"""Pushes stay small: the live Stage is made once for everyone, whoever acted gets theirs first, a screen isn't sent
the Stage it already has, and a change's push names the request that made it."""
from sqlalchemy import event

from db.session import SessionLocal, engine
from models import SagaMember
from services import realtime
from services.stages import live_view, live_views
from tests.test_dice import _setup


def _token(headers):
    return headers["Authorization"].split(" ", 1)[1]


def test_the_live_stage_for_everyone_reads_the_saga_once(api, client, root):
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    for name in ("cal", "dan", "eve"):
        api.member(saga_id, dm, name)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    act = f"/api/sagas/{saga_id}/sets/{set_id}/act"
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d20"}})  # a waiting die: only Ana's and the DM's
    with SessionLocal() as db:
        members = list(db.query(SagaMember).filter_by(saga_id=saga_id))
        together = live_views(db, saga_id, members)
        # Each member's is exactly what they'd get alone (what they may see is still worked out per member)
        assert together == {m.id: live_view(db, m) for m in members}
        assert len(together[ana_id]["sets"][0]["content"]["tray"]) == 1
        assert sum(len(v["sets"][0]["content"]["tray"]) for v in together.values()) == 2  # Ana and the DM
    count = [0]
    listen = lambda *a: count.__setitem__(0, count[0] + 1)  # noqa: E731
    event.listen(engine, "before_cursor_execute", listen)
    try:
        realtime._build_payloads(saga_id, [m.id for m in members], [stage_id], False)
        seven = count[0]
        count[0] = 0
        realtime._build_payloads(saga_id, [members[0].id], [stage_id], False)
        one = count[0]
    finally:
        event.remove(engine, "before_cursor_execute", listen)
    assert seven <= one + 2  # more members: no more reads of the Saga


def test_who_acted_first_unchanged_screens_nothing_and_the_request_named(api, client, root):
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    act = f"/api/sagas/{saga_id}/sets/{set_id}/act"
    ws = lambda who: client.websocket_connect(f"/api/sagas/{saga_id}/ws?token={_token(who)}")  # noqa: E731
    with ws(ana) as ana_ws, ws(bob) as bob_ws, ws(dm) as dm_ws:
        for socket in (ana_ws, bob_ws, dm_ws):
            assert socket.receive_json()["type"] == "live_stage"
        # Ana's waiting die: her screen and the DM's change; Bob's Stage is as it was, so he's sent nothing
        client.post(act, headers={**ana, "X-SagaCraft-Request": "r-1"}, json={"name": "tray.add", "args": {"type_id": "d20"}})
        assert len(ana_ws.receive_json()["stage"]["sets"][0]["content"]["tray"]) == 1
        assert dm_ws.receive_json()["type"] == "live_stage"
        assert dm_ws.receive_json() == {"type": "stage_updated", "stage_ids": [stage_id], "request": "r-1"}
        # The roll is everyone's: Bob's next message is that one (nothing came for the waiting die)
        api.ok("POST", act, ana, json={"name": "roll", "args": {}})
        rolled = bob_ws.receive_json()
        assert rolled["type"] == "live_stage" and len(rolled["stage"]["sets"][0]["content"]["rolls"]) == 1


def test_a_change_to_another_stage_makes_nobodys_live_stage_again(api, client, root):
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    other = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Being built"})["id"]
    with SessionLocal() as db:
        members = [m.id for m in db.query(SagaMember).filter_by(saga_id=saga_id)]
    dm_id = next(m["id"] for m in api.ok("GET", f"/api/sagas/{saga_id}", dm)["members"] if m["role"] == "admin")
    count = [0]
    listen = lambda *a: count.__setitem__(0, count[0] + 1)  # noqa: E731
    event.listen(engine, "before_cursor_execute", listen)
    try:
        assert realtime._live_among(saga_id, {other}) is False and realtime._live_among(saga_id, {other, stage_id}) is True
        count[0] = 0
        payloads = realtime._build_payloads(saga_id, members, [other], False, "r-2", False)
        reads = count[0]
    finally:
        event.remove(engine, "before_cursor_execute", listen)
    assert reads == 1  # the members, and nothing of the Stage
    assert payloads[ana_id] == []
    assert payloads[dm_id] == [{"type": "stage_updated", "stage_ids": [other], "request": "r-2"}]
    # Through the socket: the DM is told the other Stage changed; Ana's next message is the live Stage's own change
    ws = lambda who: client.websocket_connect(f"/api/sagas/{saga_id}/ws?token={_token(who)}")  # noqa: E731
    with ws(ana) as ana_ws, ws(dm) as dm_ws:
        assert ana_ws.receive_json()["type"] == "live_stage" and dm_ws.receive_json()["type"] == "live_stage"
        api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{other}", dm, json={"name": "Renamed"})
        assert dm_ws.receive_json()["type"] == "stage_updated"
        api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/act", ana, json={"name": "tray.add", "args": {"type_id": "d20"}})
        after = ana_ws.receive_json()
        assert after["type"] == "live_stage" and len(after["stage"]["sets"][0]["content"]["tray"]) == 1
