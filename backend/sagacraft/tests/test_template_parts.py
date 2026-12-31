"""Plan 99: a Saga template's four parts (rules, game, display, starting): files in parts, exporting some of them,
importing each part skipped, added or replacing, the import's preview."""
import copy
import json
import pathlib

from domain import saga_template as tpl
from domain import template_parts as parts

ARCHIVE = pathlib.Path(__file__).resolve().parent.parent / "rulesets" / "archive" / "dnd_lite_0.4.0.json"


def _doc():
    return json.loads(ARCHIVE.read_text(encoding="utf-8"))


def test_a_document_splits_into_parts_and_joins_back():
    doc = _doc()
    file = parts.split(doc)
    assert file["format_version"] == 3 and set(file["parts"]) <= set(parts.PARTS) and "kinds" not in file
    # Who sees and edits a variable is the game's, not the rules'
    hp = next(a for a in file["parts"]["rules"]["kinds"]["character"]["attributes"] if a["key"] == "hp")
    assert "view" not in hp and "edit" not in hp
    assert "view" in file["parts"]["game"]["access"]["kinds"]["character"]["attributes"]["hp"]
    assert "actions" in file["parts"]["game"] and "actions" not in file["parts"]["rules"]
    again = parts.flat(file)
    assert tpl.check(again).to_dict() == tpl.check(doc).to_dict()
    # An older (flat) file reads as itself; what a file holds, and only some of it
    assert parts.flat(doc) == doc and parts.parts_in(doc) == [p for p in parts.PARTS if p in file["parts"]]
    game_only = parts.only(file, ["game"])
    assert list(game_only["parts"]) == ["game"] and parts.parts_in(game_only) == ["game"]
    assert parts.summary(file)["game"]["actions"] == len(doc["actions"])
    # Modes: each part of the file, one of skip / add / replace
    assert parts.clean_modes(None, ["rules", "game"]) == {"rules": "replace", "game": "replace", "display": "skip", "starting": "skip", "art": "skip"}
    assert parts.clean_modes({"game": "add"}, ["rules", "game"]) == {"rules": "skip", "game": "add", "display": "skip", "starting": "skip", "art": "skip"}
    for bad in ({"game": "merge"}, {"nope": "add"}, "all"):
        try:
            parts.clean_modes(bad, ["rules", "game"])
        except parts.PartsError:
            continue
        raise AssertionError(bad)


def test_merging_parts():
    mine = _doc()
    theirs = copy.deepcopy(mine)
    theirs["actions"] = [a for a in theirs["actions"] if a["key"] != "long_rest" and all(
        t.get("action") != "long_rest" for t in a.get("triggers") or [])]
    theirs["actions"].append({"key": "second_wind", "name": "Second wind", "on": "character", "who": "players",
                              "changes": [{"target": "self", "variable": "hp", "op": "add", "amount": 3}]})
    theirs["kinds"]["character"]["attributes"].append({"key": "luck", "name": "Luck", "type": "number", "view": ["admins"], "edit": ["admins"]})
    next(a for a in theirs["kinds"]["character"]["attributes"] if a["key"] == "hp")["name"] = "Hit Points"
    # Game added: the Saga keeps its actions and gains the new one; its rules stay
    added = parts.merge(mine, theirs, {"rules": "skip", "game": "add"})
    keys = [a["key"] for a in added["actions"]]
    assert "second_wind" in keys and "long_rest" in keys
    assert "luck" not in [a["key"] for a in added["kinds"]["character"]["attributes"]]
    # Game replaced: the file's actions only
    replaced = parts.merge(mine, theirs, {"rules": "skip", "game": "replace"})
    assert [a["key"] for a in replaced["actions"]] == [a["key"] for a in theirs["actions"]]
    # Rules added: the new variable, the Saga's own name for the one it has
    rules = parts.merge(mine, theirs, {"rules": "add", "game": "skip"})
    names = {a["key"]: a["name"] for a in rules["kinds"]["character"]["attributes"]}
    assert names["luck"] == "Luck" and names["hp"] == "HP"
    assert "second_wind" not in [a["key"] for a in rules["actions"]]
    # Rules replaced: the file's; the Saga's who-sees stays for the variables that stay (the game's)
    next(a for a in mine["kinds"]["character"]["attributes"] if a["key"] == "hp")["view"] = ["admins"]
    rules = parts.merge(mine, theirs, {"rules": "replace", "game": "skip"})
    hp = next(a for a in rules["kinds"]["character"]["attributes"] if a["key"] == "hp")
    assert hp["name"] == "Hit Points" and hp["view"] == ["admins"]
    for doc in (added, replaced, rules):
        tpl.check(doc)


def test_export_in_parts_and_import_by_part(api, client, root):
    saga_id, dm = api.saga(root)
    url = f"/api/sagas/{saga_id}/template"
    command = lambda cmd, **args: api.ok("POST", f"{url}/command", dm, json={"name": cmd, "args": args})  # noqa: E731
    file = api.ok("GET", f"{url}/export", dm)
    assert file["format_version"] == 3 and set(file["parts"]) == set(parts.PARTS) - {"art"}  # no pictures: no art part
    assert "kinds" in file["parts"]["rules"] and "display_templates" in file["parts"]["display"]
    game = api.ok("GET", f"{url}/export?parts=game", dm)
    assert list(game["parts"]) == ["game"]
    assert client.get(f"{url}/export?parts=nope", headers=dm).status_code == 400
    # The Saga changes: an action of its own, a variable of its own
    command("action.add", name="Second wind", on="character")
    command("variable.add", kind="character", variable={"name": "Luck", "type": "number"})
    # The preview: what the file holds, the modes it would use, no problem; nothing changes
    preview = api.ok("POST", f"{url}/import/preview", dm, json={"file": game})
    assert preview["parts"] == ["game"] and preview["modes"]["game"] == "replace" and preview["problem"] is None
    assert preview["summary"]["game"]["actions"] == len(file["parts"]["game"]["actions"])
    whole = api.ok("POST", f"{url}/import/preview", dm, json={"file": file, "modes": {"game": "add"}})
    assert whole["modes"] == {"rules": "skip", "game": "add", "display": "skip", "starting": "skip", "art": "skip"}
    assert "second_wind" in [a["key"] for a in api.ok("GET", url, dm)["template"]["actions"]]
    # The game added: the Saga's action stays; replaced: it goes; its rules (Luck) untouched either way
    got = api.ok("POST", f"{url}/import", dm, json={"file": game, "modes": {"game": "add"}})["template"]
    assert "second_wind" in [a["key"] for a in got["actions"]]
    got = api.ok("POST", f"{url}/import", dm, json={"file": game, "modes": {"game": "replace"}})["template"]
    assert "second_wind" not in [a["key"] for a in got["actions"]]
    assert "luck" in [a["key"] for a in got["kinds"]["character"]["attributes"]]
    # Who sees and edits each variable came with the game part, and stays the Saga's for what the file doesn't name
    rules_of = lambda doc: {a["key"]: (a.get("view"), a.get("edit")) for a in doc["kinds"]["character"]["attributes"]}  # noqa: E731
    before = rules_of(api.ok("GET", url, dm)["template"])
    assert any(view != ["admins"] for view, _ in before.values())
    assert rules_of(api.ok("POST", f"{url}/import", dm, json={"file": game, "modes": {"game": "replace"}})["template"]) == before
    # A file that isn't shaped like one is refused, never an error of the server's
    for bad in ({"kinds": [1]}, {"parts": {"rules": {"kinds": [1]}}}, {"parts": {"rules": {"kinds": {"character": []}}, "game": {"access": []}}}, [1], "x"):
        seen = client.post(f"{url}/import/preview", headers=dm, json={"file": bad})
        assert seen.status_code == 400 or seen.json()["problem"], bad
        assert client.post(f"{url}/import", headers=dm, json={"file": bad}).status_code == 400, bad
    # A game part that doesn't fit the Saga's rules: the preview says why, the import is refused
    broken = copy.deepcopy(game)
    broken["parts"]["game"]["actions"].append({"key": "pray", "name": "Pray", "on": "character", "who": "players",
                                               "changes": [{"target": "self", "variable": "faith", "op": "add", "amount": 1}]})
    preview = api.ok("POST", f"{url}/import/preview", dm, json={"file": broken})
    assert preview["problem"].startswith("These parts don't fit this Saga's template")
    assert client.post(f"{url}/import", headers=dm, json={"file": broken}).status_code == 400
    # Everything skipped; a part the file lacks; not a template
    assert client.post(f"{url}/import", headers=dm, json={"file": game, "modes": {"game": "skip"}}).status_code == 400
    assert client.post(f"{url}/import", headers=dm, json={"file": game, "modes": {"rules": "add"}}).status_code == 400
    assert client.post(f"{url}/import/preview", headers=dm, json={"file": {"hello": 1}}).status_code == 400
    # The whole file with the rules replacing: Luck goes (no character uses it); the display part replaced
    result = api.ok("POST", f"{url}/import", dm, json={"file": file, "modes": {"rules": "replace", "game": "replace", "display": "replace", "starting": "skip"}})
    assert "luck" not in [a["key"] for a in result["template"]["kinds"]["character"]["attributes"]]
    assert result["added"]["replaced"] == len(file["parts"]["display"]["display_templates"]) and result["added"]["display_templates"] == 0
    # A new Saga from a file in parts; one without rules makes none
    made = client.post("/api/system/sagas", headers=root, json={"name": "Second", "admin_login": "dm2", "admin_password": "dm-pass", "template": file})
    assert made.status_code in (200, 201), made.text
    refused = client.post("/api/system/sagas", headers=root, json={"name": "Third", "admin_login": "dm3", "admin_password": "dm-pass", "template": game})
    assert refused.status_code == 400
    # Players never
    _, ana = api.member(saga_id, dm, "ana")
    assert client.get(f"{url}/export", headers=ana).status_code == 403
    assert client.post(f"{url}/import/preview", headers=ana, json={"file": game}).status_code == 403


def test_importing_a_built_in_template(api, client, root, twinterview):
    """Plan 104: a Saga's DM imports from a built-in template, part by part, as from a file."""
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    url = f"/api/sagas/{saga_id}/template"
    listed = api.ok("GET", f"{url}/builtins", dm)
    assert {"dnd_lite", "dnd_twinterview_lite"} <= {b["key"] for b in listed} and all(b["name"] and b["version"] for b in listed)
    assert client.get(f"{url}/builtins", headers=ana).status_code == 403
    preview = api.ok("POST", f"{url}/import/preview", dm, json={"builtin": "dnd_twinterview_lite"})
    assert preview["name"] == "DnD Twinterview Lite" and preview["parts"] == list(parts.PARTS) and preview["summary"]["rules"]["archetypes"] == 408
    assert preview["problem"] is None
    got = api.ok("POST", f"{url}/import", dm, json={"builtin": "dnd_twinterview_lite", "modes": {"rules": "add", "game": "add"}})["template"]
    assert "werewolf" in [a["key"] for a in got["archetypes"]] and "feed" in [a["key"] for a in got["actions"]]
    assert client.post(f"{url}/import", headers=dm, json={"builtin": "nope"}).status_code == 400
    assert client.post(f"{url}/import/preview", headers=dm, json={"builtin": ["x"]}).status_code == 400
    assert client.post(f"{url}/import", headers=ana, json={"builtin": "dnd_lite"}).status_code == 403
