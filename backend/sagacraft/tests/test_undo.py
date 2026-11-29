"""Plan 75: the Stage's and the map editor's undo, through the API."""
from tests.test_locations import _command
from tests.test_map_tokens import _tokens
from tests.test_token_moves import _move, _scene


def _on(headers: dict, stage_id: int, stack: str = "play") -> dict:
    return {**headers, "X-SagaCraft-Stage": f"{stage_id}:{stack}"}


def _hp(api, saga_id, who, resource_id):
    return api.ok("GET", f"/api/sagas/{saga_id}/resources/{resource_id}", who)["attributes"]["hp"]["current"]


def _stacks(api, saga_id, dm, stage_id):
    return api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["undo"]


def test_values_changed_on_a_stage_go_back_by_what_changed(api, client, root):
    saga_id, dm, (ana_id, ana), _, _, g, town, hero, spy, stage_id, set_id, ids = _scene(api, root)
    url = f"/api/sagas/{saga_id}/resources/{hero['id']}"
    api.ok("PATCH", url, _on(dm, stage_id), json={"attributes": {"hp": {"current": 12, "max": 20}}})
    assert _stacks(api, saga_id, dm, stage_id)["play"]["undo"]["label"] == "Thorin: HP 20 → 12"
    api.ok("PATCH", url, dm, json={"attributes": {"hp": {"current": 9, "max": 20}}})  # not from a Stage: no step
    result = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "play"})
    assert result["undone"] == "Thorin: HP 20 → 12" and result["stage"]["undo"]["play"]["redo"]["label"] == "Thorin: HP 20 → 12"
    assert _hp(api, saga_id, dm, hero["id"]) == 17  # the 8 back; the 3 taken since kept
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/redo", dm, json={"stack": "play"})
    assert _hp(api, saga_id, dm, hero["id"]) == 9
    # Nothing left to redo; players have no undo
    assert client.post(f"/api/sagas/{saga_id}/stages/{stage_id}/redo", headers=dm, json={"stack": "play"}).status_code == 404
    assert client.post(f"/api/sagas/{saga_id}/stages/{stage_id}/undo", headers=ana, json={"stack": "play"}).status_code == 403


def test_a_players_move_is_a_step_the_dm_takes_back(api, client, root):
    saga_id, dm, (ana_id, ana), _, _, g, town, hero, spy, stage_id, set_id, ids = _scene(api, root)
    _command(api, saga_id, dm, town["id"], "tokens.save", token={"id": ids["Thorin"], "move_by": "players"})
    assert _move(client, saga_id, _on(ana, stage_id), set_id, ids["Thorin"], [[1, 0], [2, 0]]) == 200
    step = _stacks(api, saga_id, dm, stage_id)["play"]["undo"]
    assert step["label"].startswith("Ana: Token moved")
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "play"})
    tiles = {t["name"]: t["tile"] for t in _tokens(api, saga_id, dm, town)}
    assert tiles["Thorin"] == [0, 0]
    # A Stage a player isn't on doesn't take their steps (only the live one, in Play)
    other = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Other"})
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{hero['id']}", _on(ana, other["id"], "build"),
           json={"attributes": {"hp": {"current": 15, "max": 20}}})
    assert _stacks(api, saga_id, dm, other["id"])["play"]["undo"] is None


def test_the_map_editor_has_its_own_stack_tile_by_tile(api, client, root):
    saga_id, dm, _, _, _, g, town, hero, spy, stage_id, set_id, ids = _scene(api, root)
    _command(api, saga_id, dm, town["id"], "fog.set", enabled=True)
    group = str(g["players"])
    paint = lambda tiles, state: _command(api, saga_id, dm, town["id"], "fog.paint", group_ids=[g["players"]], tiles=tiles, state=state, scope="map")  # noqa: E731
    paint([[0, 0], [1, 0]], "2")
    paint([[1, 0], [2, 0]], "1")
    view = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)
    assert view["undo"]["undo"]["label"] == "Fog painted"
    # Undo the first stroke: tile 0 back to unknown, tile 1 painted again since: kept
    first = api.ok("POST", f"/api/sagas/{saga_id}/locations/{town['id']}/map/undo", dm, json={"step_id": view["undo"]["undo"]["id"] - 1})
    assert first["kept"]
    states = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)["fog"]["layers"][group]
    assert states[:3] == "011"
    # Tokens moved from a Stage go in its Play stack, not the map's
    _command(api, saga_id, _on(dm, stage_id), town["id"], "tokens.move", id=ids["Boulder"], tile=[3, 3])
    assert _stacks(api, saga_id, dm, stage_id)["play"]["undo"]["label"].startswith("Town")
    assert api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)["undo"]["undo"]["label"] == "Fog painted"


def test_build_steps_redo_and_a_new_step_clears_redo(api, client, root):
    saga_id, dm, _, _, _, g, town, hero, spy, stage_id, set_id, ids = _scene(api, root)
    build = _on(dm, stage_id, "build")
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/sets", build, json={"type": "dice"})
    added = next(s["id"] for s in stage["sets"] if s["type"] == "dice")
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{added}", build, json={"x": 300, "y": 40})
    assert _stacks(api, saga_id, dm, stage_id)["build"]["undo"]["label"].endswith("moved")
    undo = lambda: api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "build"})  # noqa: E731
    undo()
    undo()
    assert added not in [s["id"] for s in api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["sets"]]
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/redo", dm, json={"stack": "build"})["stage"]
    assert added in [s["id"] for s in stage["sets"]]  # back with its id
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{added}", build, json={"name": "Rolls"})
    assert _stacks(api, saga_id, dm, stage_id)["build"]["redo"] is None  # a new step cleared Redo
    # Play and Build are apart
    assert _stacks(api, saga_id, dm, stage_id)["play"]["undo"] is None


def test_an_action_is_one_step_undone_by_its_own_undo(api, client, root):
    saga_id, dm, (ana_id, ana), _, _, g, town, hero, spy, stage_id, set_id, ids = _scene(api, root)
    url = f"/api/sagas/{saga_id}/resources/{hero['id']}"
    api.ok("PATCH", url, dm, json={"attributes": {"hp": {"current": 6, "max": 20}, "hit_dice": {"current": 5, "max": 5}}})
    result = api.ok("POST", f"{url}/actions/long_rest", _on(dm, stage_id))
    assert result["step"]["stage_id"] == stage_id and result["step"]["stack"] == "play"
    assert _stacks(api, saga_id, dm, stage_id)["play"]["undo"]["label"] == "The DM ran Long rest on Thorin"
    api.ok("PATCH", url, _on(dm, stage_id), json={"attributes": {"hp": {"current": 16, "max": 20}}})  # 4 taken after
    # The notice's Undo: that step, with another after it
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "play", "step_id": result["step"]["id"]})
    assert _hp(api, saga_id, dm, hero["id"]) == 2  # as if the rest never happened and the hit did
    assert _stacks(api, saga_id, dm, stage_id)["play"]["undo"]["label"] == "Thorin: HP 20 → 16"


def test_a_removed_card_comes_back_as_it_was(api, client, root):
    saga_id, dm, _, _, _, g, town, hero, spy, stage_id, set_id, ids = _scene(api, root)
    shown = lambda: api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["sets"][0]["content"]  # noqa: E731
    (place,) = shown()["locations"]
    api.ok("DELETE", f"/api/sagas/{saga_id}/actors/{place['actor_id']}", _on(dm, stage_id))
    assert not shown().get("locations")
    assert _stacks(api, saga_id, dm, stage_id)["play"]["undo"]["label"] == "Town removed"
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "play"})
    content = shown()
    assert [p["actor_id"] for p in content["locations"]] == [place["actor_id"]]  # back with its id
    assert content["current"] == town["id"]  # and shown again
