"""Storage cleanup (plan 95): the undo history and unused pictures leave the database after their days."""
import re
from datetime import timedelta
from pathlib import Path

from domain.cleanup import DEFAULTS, clean_settings, pictures_in
from tests.test_uploads import picture, upload

ROOT = Path(__file__).resolve().parents[1]


def _upload(client, saga_id, dm) -> int:
    response = upload(client, saga_id, dm, picture(40, 30))
    assert response.status_code == 200, response.text
    return response.json()["id"]


def _db():
    from db.session import SessionLocal
    return SessionLocal()


def _age(file_id: int, days: int) -> None:
    """A picture marked unused `days` ago."""
    from models import StoredFile, utcnow
    with _db() as db:
        db.get(StoredFile, file_id).unused_since = utcnow() - timedelta(days=days)
        db.commit()


def test_pictures_in_reads_file_ids_anywhere_and_efx_pictures():
    data = {"attributes": {"portrait": {"file_id": 1, "face": {"x": 0.5}}, "gallery": [{"file_id": 2}, {"file_id": "3"}],
                           "pages": [{"image": {"file_id": 4}}]},
            "config": {"temp_file_id": 5, "id": 99, "file_id": True},
            "layers": [{"images": [{"id": 7, "file_id": 6}], "tokens": [{"file_id": None}]}],
            "far": {"effects": [{"kind": "image", "params": {"file": 8}}, {"kind": "stars", "params": {"file": 98}}]}}
    assert pictures_in(data) == {1, 2, 3, 4, 5, 6, 8}
    assert pictures_in([{"before": {"x": {"file_id": 9}}, "after": None}]) == {9}
    assert pictures_in("text") == set() and pictures_in(None) == set()


def test_settings_have_defaults_and_are_checked():
    assert DEFAULTS == {"data_days": 30, "picture_days": 14}
    assert clean_settings({"picture_days": 7}, DEFAULTS) == {"data_days": 30, "picture_days": 7}
    for bad in ({"picture_days": 0}, {"data_days": 4000}, {"data_days": 2.5}, {"data_days": True}, {"other": 3}):
        try:
            clean_settings(bad, DEFAULTS)
        except ValueError:
            continue
        raise AssertionError(f"accepted {bad}")


def test_storage_page_and_settings_need_their_permissions(api, client, root):
    page = api.ok("GET", "/api/system/storage", root)
    assert page["settings"] == {"data_days": 30, "picture_days": 14} and page["can_edit"] is True
    assert page["pictures"]["count"] == 0 and page["undo"]["count"] == 0 and page["last_run"] is None
    page = api.ok("PUT", "/api/system/settings/cleanup", root, json={"data_days": 60, "picture_days": 7})
    assert page["settings"] == {"data_days": 60, "picture_days": 7}
    assert client.put("/api/system/settings/cleanup", headers=root, json={"picture_days": 0}).status_code == 400
    # A system admin without system_settings.manage sees the page, can't change it or clean up
    api.ok("POST", "/api/system/admins", root, json={"login": "helper", "password": "helper-pass", "permissions": ["sagas.create"]})
    helper = api.login("helper", "helper-pass")
    assert api.ok("GET", "/api/system/storage", helper)["can_edit"] is False
    assert client.put("/api/system/settings/cleanup", headers=helper, json={"data_days": 5}).status_code == 403
    assert client.post("/api/system/storage/cleanup", headers=helper).status_code == 403
    # A DM isn't a system admin
    _, dm = api.saga(root)
    assert client.get("/api/system/storage", headers=dm).status_code == 403
    assert client.post("/api/system/storage/cleanup", headers=dm).status_code == 403


def test_cleanup_keeps_pictures_in_use_and_deletes_unused_ones_after_their_days(api, client, root):
    from models import Environment, FileVariant, LocationMap, Resource, StoredFile, UndoStep, utcnow

    saga_id, dm = api.saga(root)
    portrait, map_picture, efx_picture, kept_by_undo, replaced, never_saved = (_upload(client, saga_id, dm) for _ in range(6))
    npc = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={
        "kind": "character", "type": "npc", "attributes": {"name": "Ogre", "portrait": {"file_id": replaced}}})
    # The portrait replaced: the old one is used by nothing (the edit isn't an undo step)
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{npc['id']}", dm, json={"attributes": {"name": "Ogre", "portrait": {"file_id": portrait}}})
    with _db() as db:
        town = Resource(saga_id=saga_id, kind="location", type="location", name="Town", attributes={}, visibility={})
        db.add(town)
        db.flush()
        db.add(LocationMap(resource_id=town.id, data={"layers": [{"id": "layer1", "images": [{"id": 1, "file_id": map_picture}], "tokens": []}]}))
        db.add(Environment(saga_id=saga_id, name="Painted sky", far={"effects": [{"kind": "image", "params": {"file": efx_picture}}]},
                           near={"effects": []}, fore={"effects": []}))
        db.add(UndoStep(saga_id=saga_id, scope="map", scope_id=town.id, stack="map", label="Deleted Goblin",
                        changes=[{"table": "resources", "key": [999], "before": {"attributes": {"portrait": {"file_id": kept_by_undo}}}, "after": None}]))
        db.add(FileVariant(file_id=never_saved, width=64, content_type="image/webp", size=100, data=b"x"))
        db.commit()

    # First cleanup: the two unused ones are marked, nothing is deleted yet
    run = api.ok("POST", "/api/system/storage/cleanup", root)
    assert run["result"]["pictures_marked"] == 2 and run["result"]["pictures_deleted"] == 0 and run["result"]["undo_steps"] == 0
    assert run["overview"]["pictures"]["unused_count"] == 2 and run["overview"]["pictures"]["due_count"] == 0
    assert run["overview"]["last_run"]["by"] == "root"

    # Past their days, they go (with their smaller copies); the rest stays
    _age(replaced, 15)
    _age(never_saved, 15)
    assert api.ok("GET", "/api/system/storage", root)["pictures"]["due_count"] == 2
    run = api.ok("POST", "/api/system/storage/cleanup", root)["result"]
    assert run["pictures_deleted"] == 2 and run["pictures_bytes"] > 100
    with _db() as db:
        left = {f.id for f in db.query(StoredFile).filter(StoredFile.saga_id == saga_id)}
        assert left == {portrait, map_picture, efx_picture, kept_by_undo}
        assert db.query(FileVariant).count() == 0

    # A picture marked unused but used again is unmarked, never deleted
    _age(portrait, 40)
    api.ok("POST", "/api/system/storage/cleanup", root)
    with _db() as db:
        assert db.get(StoredFile, portrait).unused_since is None

    # The undo history past its days goes; the picture only it kept is then unused (marked, deleted later)
    with _db() as db:
        step = db.query(UndoStep).one()
        step.created_at = utcnow() - timedelta(days=31)
        db.add(UndoStep(saga_id=saga_id, scope="map", scope_id=1, stack="map", label="Undone lately", changes=[],
                        created_at=utcnow() - timedelta(days=40), undone_at=utcnow() - timedelta(days=1)))
        db.commit()
    assert api.ok("GET", "/api/system/storage", root)["undo"]["due_count"] == 1
    run = api.ok("POST", "/api/system/storage/cleanup", root)["result"]
    assert run["undo_steps"] == 1 and run["pictures_marked"] == 1
    with _db() as db:
        assert [s.label for s in db.query(UndoStep)] == ["Undone lately"]  # in Redo since yesterday: kept
        assert db.get(StoredFile, kept_by_undo).unused_since is not None


def test_the_daily_cleanup_runs_once_a_day(api, root):
    from models import SystemSetting
    from services import cleanup

    with _db() as db:
        assert cleanup.run_if_due(db) is not None  # never ran
        assert cleanup.run_if_due(db) is None  # ran just now
        last = db.get(SystemSetting, cleanup.LAST_RUN_KEY)
        assert last.value["by"] is None
        last.value = {**last.value, "at": (cleanup.utcnow() - timedelta(hours=25)).isoformat()}
        db.commit()
        assert cleanup.run_if_due(db) is not None


def test_every_picture_url_is_made_from_a_place_the_cleanup_reads():
    """A picture shown must be named where `domain/cleanup.pictures_in` looks (a `file_id` key, or an EFX picture
    setting), or the cleanup would delete it while it's in use. A new kind of place: teach `pictures_in` to read it,
    then add it here."""
    known = {("services/environments.py", "value"),  # EFX picture settings (pictures_in reads them by the catalog)
             ("services/uploads.py", "file.id")}  # the upload's own answer
    calls = []
    for path in ROOT.rglob("*.py"):
        relative = path.relative_to(ROOT).as_posix()
        if relative.startswith(("tests/", "alembic/")) or relative == "services/security.py":
            continue
        for argument in re.findall(r"signed_file_url\(((?:[^()]|\([^()]*\))*)\)", path.read_text(encoding="utf-8")):
            calls.append((relative, argument.strip()))
    assert calls, "no picture URLs found: has signed_file_url moved?"
    strange = [call for call in calls if "file_id" not in call[1] and call not in known]
    assert not strange, f"pictures named somewhere the cleanup doesn't read: {strange}"
