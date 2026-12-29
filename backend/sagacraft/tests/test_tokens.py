"""Tokens (plan 105): character tokens, level-ups, resets, points; rolled scores (plan 106)."""
from tests.test_build import _setup


def _levels(post):
    assert post("creation.set", changes={"level": {"slots": ["class"]}}).status_code == 200


def test_character_token_makes_a_players_character(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    _levels(post)
    tokens = f"/api/sagas/{saga_id}/tokens"
    mine = api.ok("GET", tokens, ana)
    assert mine["tokens"] == [] and mine["levels"] is True and "members" not in mine
    assert [c["name"] for c in mine["characters"]] == ["Thorin"]
    # Only the DM gives tokens; they go to players
    ana_id = api.ok("GET", tokens, dm)["members"][0]["id"]
    assert client.post(tokens, headers=ana, json={"member_id": ana_id, "level": 3}).status_code == 403
    assert client.post(tokens, headers=dm, json={"member_id": ana_id, "level": 0}).status_code == 400
    given = api.ok("POST", tokens, dm, json={"member_id": ana_id, "level": 3})
    token = given["tokens"][0]
    assert token["level"] == 3 and token["member_id"] == ana_id
    # A player can't make a character without one
    made = client.post(f"/api/sagas/{saga_id}/resources", headers=ana, json={"kind": "character", "type": "pc", "attributes": {"name": "X"}})
    assert made.status_code == 403
    # Another player can't use it
    bob_id, bob = api.member(saga_id, dm, "bob")
    assert client.post(f"{tokens}/{token['id']}/spend", headers=bob, json={}).status_code == 403
    mira = api.ok("POST", f"{tokens}/{token['id']}/spend", ana, json={"name": "Mira"})
    assert mira["name"] == "Mira" and mira["attributes"]["controllers"] == [ana_id]
    assert mira["build"]["open"] == "create" and mira["build"]["allowed"] == 3
    assert api.ok("GET", tokens, ana)["tokens"] == []  # used up
    url = f"/api/sagas/{saga_id}/resources/{mira['id']}"
    # Seen by its player and the DM only
    assert client.get(url, headers=bob).status_code == 404
    assert api.ok("GET", url, dm)["visibility"] == {"groups": [], "members": [], "owner": True}
    # Built to the token's level, no further
    too_far = client.patch(url, headers=ana, json={"build": {"picks": {"*:class": [{"key": "werewolf", "level": 4}]}}})
    assert too_far.status_code == 403 and too_far.json()["detail"] == "It can be built to level 3"
    build = {"picks": {"*:class": [{"key": "werewolf", "level": 3}]}}
    saved = api.ok("PATCH", url, ana, json={"build": build})
    assert saved["archetypes"] == [{"key": "werewolf", "level": 3}] and saved["build"]["open"] == "create"
    # Done needs everything chosen
    undone = client.patch(url, headers=ana, json={"build": build, "done": True})
    assert undone.status_code == 400 and undone.json()["detail"].startswith("Still to choose")
    whole = {"picks": {**build["picks"], "werewolf:genes": [{"key": "wolf_form", "level": 1}, {"key": "long_stride", "level": 1}],
                       "*:skills": [{"key": "athletics_skill", "level": 1}]},
             "scores": {"method": "by_hand", "values": {"constitution": 2}}}
    done = api.ok("PATCH", url, ana, json={"build": whole, "done": True})
    assert "open" not in done["build"] and done["archetypes"][0] == {"key": "werewolf", "level": 3}
    # Locked: its choices change with another token
    locked = client.patch(url, headers=ana, json={"build": build})
    assert locked.status_code == 403 and "locked" in locked.json()["detail"]
    # The DM still changes it freely
    assert api.ok("PATCH", url, dm, json={"build": whole})["archetypes"][0]["level"] == 3


def test_level_up_reset_and_points(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    _levels(post)
    tokens = f"/api/sagas/{saga_id}/tokens"
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    start = {"picks": {"*:class": [{"key": "werewolf", "level": 1}], "werewolf:genes": [{"key": "wolf_form", "level": 1}],
                       "*:skills": [{"key": "athletics_skill", "level": 1}]},
             "scores": {"method": "by_hand", "values": {"constitution": 2}}}
    api.ok("PATCH", url, dm, json={"build": start})
    assert client.post(f"{tokens}/level-up", headers=ana, json={"resource_ids": [thorin["id"]]}).status_code == 403
    seen = api.ok("POST", f"{tokens}/level-up", dm, json={"resource_ids": [thorin["id"]]})
    row = next(c for c in seen["characters"] if c["id"] == thorin["id"])
    assert (row["level"], row["allowed"], row["open"]) == (1, 2, "level")
    # Its player sees the build though the template doesn't have players build their own: the token opened it
    assert api.ok("GET", url, ana)["build"]["open"] == "level"
    # A level-up adds: what it chose stays, its scores too
    swapped = {**start, "picks": {**start["picks"], "werewolf:genes": [{"key": "long_stride", "level": 1}]}}
    refused = client.patch(url, headers=ana, json={"build": swapped})
    assert refused.status_code == 403 and "stays" in refused.json()["detail"]
    up = {"picks": {**start["picks"], "*:class": [{"key": "werewolf", "level": 2}],
                    "werewolf:genes": [{"key": "wolf_form", "level": 1}, {"key": "long_stride", "level": 1}]},
          "scores": {"method": "by_hand", "values": {"constitution": 5}}}
    done = api.ok("PATCH", url, ana, json={"build": up, "done": True})
    assert done["attributes"]["level"] == 2 and done["build"]["scores"]["values"] == {"constitution": 2}
    assert "open" not in done["build"] and "floor" not in done["build"]
    # The party levels up together
    group = api.ok("POST", f"/api/sagas/{saga_id}/character-groups", dm, json={"name": "Heroes"})
    api.ok("PATCH", url, dm, json={"group_ids": [group["id"]]})
    seen = api.ok("POST", f"{tokens}/level-up", dm, json={"group_id": group["id"]})
    assert next(c for c in seen["characters"] if c["id"] == thorin["id"])["allowed"] == 3
    # The DM takes it back
    seen = api.ok("POST", f"{tokens}/characters/{thorin['id']}/close", dm, json={})
    row = next(c for c in seen["characters"] if c["id"] == thorin["id"])
    assert (row["allowed"], row["open"]) == (2, None)
    # A reset clears it down to who it is, to be built again to the level it had
    seen = api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={})
    row = next(c for c in seen["characters"] if c["id"] == thorin["id"])
    assert (row["level"], row["allowed"], row["open"]) == (0, 2, "reset")
    clean = api.ok("GET", url, ana)
    assert clean["name"] == "Thorin" and clean["attributes"]["controllers"] == done["attributes"]["controllers"]
    assert clean["archetypes"] == [] and clean["build"]["picks"] == {} and clean["build"]["scores"] is None
    assert clean["attributes"]["hp"] != done["attributes"]["hp"] and clean["attributes"]["constitution"] != done["attributes"]["constitution"]
    fresh = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={"kind": "character", "type": "pc", "attributes": {"name": "New"}})
    assert {k: v for k, v in clean["attributes"].items() if k not in ("name", "controllers")} == \
        {k: v for k, v in fresh["attributes"].items() if k not in ("name", "controllers")}  # its values: a new character's
    assert api.ok("GET", url, dm)["group_ids"] == [group["id"]]
    # ... or to the level the DM names
    assert client.post(f"{tokens}/characters/{thorin['id']}/reset", headers=dm, json={"level": 0}).status_code == 400
    assert client.post(f"{tokens}/characters/{thorin['id']}/reset", headers=ana, json={}).status_code == 403
    seen = api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={"level": 4})
    assert next(c for c in seen["characters"] if c["id"] == thorin["id"])["allowed"] == 4
    api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={"level": 2})
    redone = api.ok("PATCH", url, ana, json={"build": {**up, "picks": {**up["picks"], "werewolf:genes": [{"key": "wolf_form", "level": 1}]}}})
    assert [a["key"] for a in redone["archetypes"]] == ["werewolf", "wolf_form", "athletics_skill"]
    # Points: one more skill pick for this character
    assert client.post(f"{tokens}/characters/{thorin['id']}/points", headers=dm, json={"slot": "nope", "amount": 1}).status_code == 400
    seen = api.ok("POST", f"{tokens}/characters/{thorin['id']}/points", dm, json={"slot": "skills", "amount": 1})
    row = next(c for c in seen["characters"] if c["id"] == thorin["id"])
    assert row["extra"] == {"*:skills": 1} and row["open"] == "reset"
    check = api.ok("POST", f"{url}/build", ana, json={})
    assert any(i["level"] == "todo" for i in check["issues"]) and check["session"]["problem"] is None


def test_no_levels_without_the_templates_word(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    tokens = f"/api/sagas/{saga_id}/tokens"
    assert api.ok("GET", tokens, dm)["levels"] is False
    refused = client.post(f"{tokens}/level-up", headers=dm, json={"resource_ids": [thorin["id"]]})
    assert refused.status_code == 400
    assert post("creation.set", changes={"level": {"slots": ["nope"]}}).status_code == 400
    # A character token still works: a character, no level
    ana_id = api.ok("GET", tokens, dm)["members"][0]["id"]
    token = api.ok("POST", tokens, dm, json={"member_id": ana_id})["tokens"][0]
    assert token["level"] is None
    made = api.ok("POST", f"{tokens}/{token['id']}/spend", ana, json={})
    assert made["build"]["open"] == "create" and "allowed" not in made["build"]
    # An unused token is taken back
    token = api.ok("POST", tokens, dm, json={"member_id": ana_id})["tokens"][0]
    assert api.ok("DELETE", f"{tokens}/{token['id']}", dm)["tokens"] == []


def test_rolled_scores(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    assert post("creation.set", changes={"scores": {"variables": ["constitution", "athletics"], "methods": [
        {"kind": "roll", "name": "Rolled", "dice": 4, "sides": 6, "keep": 3, "sets": 2}]}}).status_code == 200
    tokens = f"/api/sagas/{saga_id}/tokens"
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    roll = f"{tokens}/characters/{thorin['id']}/roll"
    # Its player: only while creating or reset
    assert client.post(roll, headers=ana, json={"method": "rolled"}).status_code == 403
    api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={})
    assert client.post(roll, headers=ana, json={"method": "nope"}).status_code == 400
    rolled = api.ok("POST", roll, ana, json={"method": "rolled"})["build"]["rolls"]
    assert len(rolled["sets"]) == 2 and all(len(s) == 2 for s in rolled["sets"])
    first = rolled["sets"][0][0]
    assert len(first["dice"]) == 4 and len(first["kept"]) == 3 and first["total"] == sum(first["kept"])
    # Once per token
    assert client.post(roll, headers=ana, json={"method": "rolled"}).status_code == 403
    # A request can't bring its own dice
    totals = sorted(s["total"] for s in rolled["sets"][1])
    fake = {"method": "rolled", "sets": [[{"dice": [6] * 4, "kept": [6] * 3, "total": 18}] * 2]}
    cheat = client.patch(url, headers=ana, json={"build": {"rolls": fake, "scores": {"method": "rolled", "set": 0,
                                                                                    "values": {"constitution": 18, "athletics": 18}}}})
    if sorted(s["total"] for s in rolled["sets"][0]) != [18, 18]:
        assert cheat.status_code == 400
    # The second set, placed freely
    placed = api.ok("PATCH", url, ana, json={"build": {"scores": {"method": "rolled", "set": 1,
                                                                 "values": {"constitution": totals[1], "athletics": totals[0]}}}})
    assert placed["build"]["rolls"] == rolled and placed["attributes"]["constitution"] == totals[1]
    # A reset keeps its dice, to be placed again, unless the DM asks for new ones
    api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={})
    kept = api.ok("GET", url, ana)
    assert kept["build"]["rolls"] == rolled and kept["build"]["scores"] == {"method": "rolled", "values": {}}
    assert kept["attributes"]["constitution"] != totals[1]
    assert client.post(roll, headers=ana, json={"method": "rolled"}).status_code == 403
    api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={"new_rolls": True})
    cleared = api.ok("GET", url, ana)
    assert "rolls" not in cleared["build"] and cleared["build"]["scores"] is None and not cleared["attributes"]["constitution"]
    # The DM rolls for a character not saved yet
    sets = api.ok("POST", f"/api/sagas/{saga_id}/build/roll", dm, json={"method": "rolled"})
    assert len(sets["sets"]) == 2
    assert client.post(f"/api/sagas/{saga_id}/build/roll", headers=ana, json={"method": "rolled"}).status_code == 403


def test_typed_in_scores_are_the_dms_where_there_is_another_way(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    _levels(post)
    tokens = f"/api/sagas/{saga_id}/tokens"
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    api.ok("POST", f"{tokens}/characters/{thorin['id']}/reset", dm, json={})
    typed = {"picks": {"*:class": [{"key": "werewolf", "level": 1}]}, "scores": {"method": "by_hand", "values": {"constitution": 2}}}
    api.ok("PATCH", url, ana, json={"build": typed})  # the only way there is: anyone types them
    scores = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]["creation"]["scores"]
    assert post("creation.set", changes={"scores": {**scores, "methods": [*scores["methods"], {"kind": "array", "name": "Set", "values": [3]}]}}).status_code == 200
    # Now there is another way: a player keeps what it has, and types nothing new
    api.ok("PATCH", url, ana, json={"build": typed})
    refused = client.patch(url, headers=ana, json={"build": {**typed, "scores": {"method": "by_hand", "values": {"constitution": 18}}}})
    assert refused.status_code == 403 and "the DM's" in refused.json()["detail"]
    api.ok("PATCH", url, ana, json={"build": {**typed, "scores": {"method": "set", "values": {"constitution": 3}}}})
    assert api.ok("PATCH", url, dm, json={"build": {**typed, "scores": {"method": "by_hand", "values": {"constitution": 18}}}})["build"]["scores"]["values"] == {"constitution": 18}
