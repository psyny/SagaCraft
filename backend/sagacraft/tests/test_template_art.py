"""Plan 110: pictures in a Saga template. Archetypes and guidance themes each show one of the Saga's uploads; a
template file carries them in its art part; an import or a new Saga makes them uploads again."""
import base64
import copy

from domain import template_art as art
from domain import template_parts as parts
from tests.test_uploads import picture, upload


def _command(api, saga_id, dm, command, **args):
    return api.client.post(f"/api/sagas/{saga_id}/template/command", headers=dm, json={"name": command, "args": args})


def _upload(client, saga_id, dm, data=None) -> int:
    response = upload(client, saga_id, dm, data or picture(40, 30))
    assert response.status_code == 200, response.text
    return response.json()["id"]


def _with_pictures(api, client, root, name="Art Saga", login="dm"):
    """A Saga with a class (Werewolf, a picture) and a theme (Pack Alpha, another picture)."""
    saga_id, dm = api.saga(root, name, login)
    assert _command(api, saga_id, dm, "archetype_category.add", name="Class").status_code == 200
    assert _command(api, saga_id, dm, "archetype.add", name="Werewolf", category="class").status_code == 200
    assert _command(api, saga_id, dm, "archetype.add", name="Vampire", category="class").status_code == 200
    wolf, alpha = _upload(client, saga_id, dm), _upload(client, saga_id, dm, picture(30, 40))
    response = _command(api, saga_id, dm, "archetype.update", key="werewolf", changes={"picture": {"file_id": wolf, "url": "x"}})
    assert response.status_code == 200, response.text
    response = _command(api, saga_id, dm, "guidance.set", changes={"themes": [
        {"name": "Pack Alpha", "plan": [{"key": "werewolf", "level": 1}], "picture": {"file_id": alpha}}]})
    assert response.status_code == 200, response.text
    return saga_id, dm, wolf, alpha


def _files(saga_id: int) -> list[int]:
    from db.session import SessionLocal
    from models import StoredFile
    from sqlalchemy import select

    with SessionLocal() as db:
        return list(db.scalars(select(StoredFile.id).where(StoredFile.saga_id == saga_id).order_by(StoredFile.id)).all())


def _entry(data: bytes, content_type: str = "image/png") -> dict:
    return {"type": content_type, "data": base64.b64encode(data).decode("ascii")}


def test_the_art_part_in_a_file():
    doc = {"kinds": {}, "archetypes": [{"key": "werewolf", "picture": {"art": "wolf"}}, {"key": "vampire", "picture": {"file_id": 4}}],
           "guidance": {"themes": [{"key": "alpha", "picture": {"art": "wolf"}}, {"key": "loner"}]},
           "art": {"pictures": {"wolf": _entry(b"12345678")}}}
    assert art.art_keys(doc) == ["wolf"] and art.file_ids(doc) == [4]
    file = parts.split(doc)
    assert file["parts"]["art"] == doc["art"] and "art" in parts.parts_in(file) and "art" in parts.parts_in(doc)
    assert parts.flat(file)["art"] == doc["art"]
    assert parts.summary(file)["art"] == {"pictures": 1, "bytes": 9}  # base64's padding: about its size
    assert "art" not in parts.split({k: v for k, v in doc.items() if k != "art"})["parts"]
    # Added or skipped; "replace" is adding
    assert parts.clean_modes(None, ["rules", "art"])["art"] == "add"
    assert parts.clean_modes({"art": "replace"}, ["rules", "art"])["art"] == "add"
    assert parts.clean_modes({"art": "add"}, ["rules"])["art"] == "skip"
    # Without the pictures that name the file's art, or the Saga's uploads
    assert [a.get("picture") for a in art.strip(copy.deepcopy(doc))["archetypes"]] == [None, {"file_id": 4}]
    assert [a.get("picture") for a in art.strip(copy.deepcopy(doc), files=True)["archetypes"]] == [None, None]
    # A Saga's things of the same key, without a picture, take the file's
    mine = {"archetypes": [{"key": "werewolf"}, {"key": "vampire", "picture": {"file_id": 9}}], "guidance": {"themes": [{"key": "alpha"}]}}
    art.take(mine, doc)
    assert mine["archetypes"] == [{"key": "werewolf", "picture": {"art": "wolf"}}, {"key": "vampire", "picture": {"file_id": 9}}]
    assert mine["guidance"]["themes"][0]["picture"] == {"art": "wolf"}
    # Its limits: how many, how big, its shape
    assert art.problem(doc["art"]) is None
    assert "at most" in art.problem({"pictures": {f"p{i}": {"data": ""} for i in range(art.MAX_PICTURES + 1)}})
    assert "MB" in art.problem({"pictures": {"big": {"data": "A" * (art.MAX_BYTES * 4 // 3 + 8)}}})
    for bad in ([], {"pictures": []}, {"pictures": {"a b": {}}}):
        assert art.problem(bad)
    try:
        parts.flat({"parts": {"rules": {"kinds": {}}, "art": {"pictures": []}}})
    except parts.PartsError:
        pass
    else:
        raise AssertionError("a broken art part was read")


def test_archetypes_and_themes_show_a_picture_of_the_saga(api, client, root):
    saga_id, dm, wolf, alpha = _with_pictures(api, client, root)
    view = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)
    template = view["template"]
    assert view["pictures"] == {"count": 2, "bytes": len(picture(40, 30)) + len(picture(30, 40))}
    assert next(a for a in template["archetypes"] if a["key"] == "werewolf")["picture"] == {"file_id": wolf}
    assert "picture" not in next(a for a in template["archetypes"] if a["key"] == "vampire")
    assert template["guidance"]["themes"][0]["picture"] == {"file_id": alpha}
    # Any member gets them with a URL that works; the ruleset kept in memory is left as it was
    _, player = api.member(saga_id, dm, "ana")
    for _ in range(2):
        ruleset = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", player)
        shown = next(a for a in ruleset["archetypes"] if a["key"] == "werewolf")["picture"]
        assert shown["file_id"] == wolf and client.get(shown["url"]).status_code == 200
        assert "picture" not in next(a for a in ruleset["archetypes"] if a["key"] == "vampire")
        theme = ruleset["guidance"]["themes"][0]["picture"]
        assert theme["file_id"] == alpha and theme["url"].startswith(f"/api/files/{alpha}?")
    from db.session import SessionLocal
    from services.resources import ruleset_for

    with SessionLocal() as db:
        kept = ruleset_for(db, saga_id)
        assert kept.archetypes["werewolf"].picture == {"file_id": wolf} and kept.guidance["themes"][0]["picture"] == {"file_id": alpha}
    # A picture of another Saga, or one that doesn't exist, is refused: for an archetype and for a theme
    other_id, other_dm = api.saga(root, "Other", "dm2")
    foreign = _upload(client, other_id, other_dm)
    for file_id in (foreign, 99999):
        assert _command(api, saga_id, dm, "archetype.update", key="vampire", changes={"picture": {"file_id": file_id}}).status_code == 400
        assert _command(api, saga_id, dm, "guidance.set", changes={"themes": [{"name": "Loner", "picture": {"file_id": file_id}}]}).status_code == 400
    # Taken off again
    assert _command(api, saga_id, dm, "archetype.update", key="werewolf", changes={"picture": None}).status_code == 200
    template = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]
    assert "picture" not in next(a for a in template["archetypes"] if a["key"] == "werewolf")


def test_the_cleanup_counts_template_pictures_as_used(api, client, root):
    saga_id, dm, wolf, alpha = _with_pictures(api, client, root)
    loose = _upload(client, saga_id, dm)
    from db.session import SessionLocal
    from services.cleanup import pictures_in_use

    with SessionLocal() as db:
        used = pictures_in_use(db)
    assert {wolf, alpha} <= used and loose not in used
    assert _command(api, saga_id, dm, "archetype.update", key="werewolf", changes={"picture": None}).status_code == 200
    with SessionLocal() as db:
        used = pictures_in_use(db)
    assert wolf not in used and alpha in used


def test_export_embeds_the_pictures_and_an_import_makes_them_uploads(api, client, root):
    saga_id, dm, wolf, alpha = _with_pictures(api, client, root)
    url = f"/api/sagas/{saga_id}/template"
    file = api.ok("GET", f"{url}/export", dm)
    pictures = file["parts"]["art"]["pictures"]
    assert set(pictures) == {"werewolf", "theme_pack_alpha"} and pictures["werewolf"]["type"] == "image/png"
    assert base64.b64decode(pictures["werewolf"]["data"]) == picture(40, 30)
    rules = file["parts"]["rules"]
    assert next(a for a in rules["archetypes"] if a["key"] == "werewolf")["picture"] == {"art": "werewolf"}
    assert rules["guidance"]["themes"][0]["picture"] == {"art": "theme_pack_alpha"}
    # Without the art part: no pictures, and nothing names one; the pictures alone make no file
    plain = api.ok("GET", f"{url}/export?parts=rules,game", dm)
    assert "art" not in plain["parts"] and "file_id" not in str(plain) and all("picture" not in a for a in plain["parts"]["rules"]["archetypes"])
    assert client.get(f"{url}/export?parts=art", headers=dm).status_code == 400
    assert set(api.ok("GET", f"{url}/export?parts=rules,art", dm)["parts"]) == {"rules", "art"}

    # Into another Saga: the preview counts them; imported, each picture named is an upload of that Saga
    other_id, other_dm = api.saga(root, "Other", "dm2")
    other = f"/api/sagas/{other_id}/template"
    preview = api.ok("POST", f"{other}/import/preview", other_dm, json={"file": file})
    assert preview["summary"]["art"]["pictures"] == 2 and preview["summary"]["art"]["bytes"] > 100
    assert preview["modes"]["art"] == "add" and preview["problem"] is None and _files(other_id) == []
    result = api.ok("POST", f"{other}/import", other_dm, json={"file": file, "modes": {"rules": "replace", "game": "replace", "art": "add"}})
    made = _files(other_id)
    assert result["added"]["pictures"] == 2 and result["skipped_pictures"] == [] and len(made) == 2 and not {wolf, alpha} & set(made)
    theirs = result["template"]
    assert next(a for a in theirs["archetypes"] if a["key"] == "werewolf")["picture"] == {"file_id": made[0]}
    assert theirs["guidance"]["themes"][0]["picture"] == {"file_id": made[1]}
    shown = next(a for a in api.ok("GET", f"/api/sagas/{other_id}/ruleset", other_dm)["archetypes"] if a["key"] == "werewolf")["picture"]
    assert client.get(shown["url"]).content == picture(40, 30)
    # Again: the same pictures are used again, none is made twice
    result = api.ok("POST", f"{other}/import", other_dm, json={"file": file, "modes": {"rules": "replace", "art": "add"}})
    assert result["added"]["pictures"] == 0 and _files(other_id) == made
    # The art skipped: the rules come without pictures, and no upload is made
    third_id, third_dm = api.saga(root, "Third", "dm3")
    result = api.ok("POST", f"/api/sagas/{third_id}/template/import", third_dm, json={"file": file, "modes": {"rules": "replace", "game": "replace", "art": "skip"}})
    assert _files(third_id) == [] and all("picture" not in a for a in result["template"]["archetypes"])
    assert "picture" not in result["template"]["guidance"]["themes"][0]
    # ...then the pictures alone: what the Saga has of the same key, without a picture, takes the file's
    result = api.ok("POST", f"/api/sagas/{third_id}/template/import", third_dm, json={"file": file, "modes": {"art": "add"}})
    assert result["added"]["pictures"] == 2 and len(_files(third_id)) == 2
    assert next(a for a in result["template"]["archetypes"] if a["key"] == "werewolf")["picture"] == {"file_id": _files(third_id)[0]}


def test_only_named_pictures_are_made_and_broken_ones_are_reported(api, client, root):
    saga_id, dm, _, _ = _with_pictures(api, client, root)
    file = api.ok("GET", f"/api/sagas/{saga_id}/template/export", dm)
    rules = file["parts"]["rules"]
    vampire = next(a for a in rules["archetypes"] if a["key"] == "vampire")
    vampire["picture"] = {"art": "broken"}
    rules["guidance"]["themes"][0]["picture"] = {"art": "missing"}
    rules["archetypes"].append({**copy.deepcopy(vampire), "key": "hunter", "name": "Hunter", "picture": {"art": "huge"}})
    rules["archetypes"].append({**copy.deepcopy(vampire), "key": "occultist", "name": "Occultist", "picture": {"art": "text"}})
    rules["archetypes"].append({**copy.deepcopy(vampire), "key": "ghoul", "name": "Ghoul", "picture": {"file_id": 1}})
    file["parts"]["art"]["pictures"] |= {
        "broken": _entry(b"not a picture"), "huge": _entry(picture(3000, 20)), "text": {"type": "image/png", "data": "@@@"},
        "unused": _entry(picture(20, 20))}
    other_id, other_dm = api.saga(root, "Other", "dm2")
    result = api.ok("POST", f"/api/sagas/{other_id}/template/import", other_dm, json={"file": file})
    assert result["added"]["pictures"] == 1 and len(_files(other_id)) == 1  # the werewolf's; "unused" is named by nothing
    assert {s["key"] for s in result["skipped_pictures"]} == {"broken", "missing", "huge", "text"}
    assert all(s["reason"] for s in result["skipped_pictures"])
    by_key = {a["key"]: a for a in result["template"]["archetypes"]}
    assert by_key["werewolf"]["picture"] == {"file_id": _files(other_id)[0]}
    assert all("picture" not in by_key[k] for k in ("vampire", "hunter", "occultist", "ghoul"))  # ghoul: a file names no upload
    assert "picture" not in result["template"]["guidance"]["themes"][0]
    # An art part past its limits, or not one: refused with the reason, never an error of the server
    for bad in ({"pictures": {f"p{i}": {"data": ""} for i in range(art.MAX_PICTURES + 1)}}, {"pictures": [1]}, [1]):
        broken = {**file, "parts": {**file["parts"], "art": bad}}
        for path in ("import", "import/preview"):
            response = client.post(f"/api/sagas/{other_id}/template/{path}", headers=other_dm, json={"file": broken})
            assert response.status_code == 400, (bad if not isinstance(bad, dict) else "many", path, response.status_code)


def test_a_new_saga_from_a_file_gets_its_pictures(api, client, root):
    saga_id, dm, wolf, _ = _with_pictures(api, client, root)
    file = api.ok("GET", f"/api/sagas/{saga_id}/template/export", dm)
    # A file names no Saga's upload: one that does (here, the first Saga's) gets no picture from it
    next(a for a in file["parts"]["rules"]["archetypes"] if a["key"] == "vampire")["picture"] = {"file_id": wolf}
    made = api.ok("POST", "/api/system/sagas", root, json={"name": "From a file", "admin_login": "dm2", "admin_password": "dm-pass", "template": file})
    new_dm = api.login("dm2", "dm-pass")
    files = _files(made["id"])
    assert len(files) == 2
    template = api.ok("GET", f"/api/sagas/{made['id']}/template", new_dm)["template"]
    assert "art" not in template
    assert next(a for a in template["archetypes"] if a["key"] == "werewolf")["picture"] == {"file_id": files[0]}
    assert "picture" not in next(a for a in template["archetypes"] if a["key"] == "vampire")
    assert template["guidance"]["themes"][0]["picture"] == {"file_id": files[1]}
    ruleset = api.ok("GET", f"/api/sagas/{made['id']}/ruleset", new_dm)
    assert client.get(ruleset["guidance"]["themes"][0]["picture"]["url"]).content == picture(30, 40)


def test_the_built_in_twinterview_brings_its_pictures(api, client, root, twinterview):
    """A new Saga from a built-in template with pictures (the Twilight Interview one), and a Saga importing it, get its classes' and lineages' pictures."""
    made = api.ok("POST", "/api/system/sagas", root, json={
        "name": "Twilight", "ruleset_key": "dnd_twinterview_lite", "admin_login": "dm", "admin_password": "dm-pass"})
    dm = api.login("dm", "dm-pass")
    files = _files(made["id"])
    ruleset = api.ok("GET", f"/api/sagas/{made['id']}/ruleset", dm)
    shown = {a["key"]: a["picture"] for a in ruleset["archetypes"] if a.get("picture")}
    assert {"werewolf", "vampire", "hunter", "occultist", "lineage_dhampir"} <= set(shown) and len(shown) == len(files) >= 9
    assert sorted(p["file_id"] for p in shown.values()) == files
    response = client.get(shown["werewolf"]["url"])
    assert response.status_code == 200 and response.headers["content-type"] == "image/webp"
    template = api.ok("GET", f"/api/sagas/{made['id']}/template", dm)["template"]
    assert "art" not in template and all("art" not in a.get("picture", {}) for a in template["archetypes"])
    # Another Saga takes the built-in's rules, game and pictures
    saga_id, other_dm = api.saga(root, "Other", "dm2")
    url = f"/api/sagas/{saga_id}/template"
    preview = api.ok("POST", f"{url}/import/preview", other_dm, json={"builtin": "dnd_twinterview_lite"})
    assert preview["summary"]["art"]["pictures"] == len(files) and preview["modes"]["art"] == "add"
    result = api.ok("POST", f"{url}/import", other_dm, json={"builtin": "dnd_twinterview_lite", "modes": {"rules": "replace", "game": "replace", "art": "add"}})
    assert result["added"]["pictures"] == len(files) == len(_files(saga_id)) and result["skipped_pictures"] == []
    assert next(a for a in result["template"]["archetypes"] if a["key"] == "werewolf")["picture"]["file_id"] in _files(saga_id)
