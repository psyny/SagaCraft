"""A map's ambience (plan 48): its hour (the light on the painting and pictures) and its weather (one of the Saga's map
weathers: EFX environments of kind "weather", starting as presets), set from the editor or a Stage, seen by players."""
from domain.template_parts import flat
from domain import efx, maps
from tests.test_locations import _command, _location, _setup


def test_the_hour_is_kept_set_and_seen_by_players(api, client, root):
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    place = _location(api, saga_id, dm, "Barovia", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    before = api.ok("GET", url, dm)
    assert before["ambience"] == {"hour": 12.0, "weather": None}
    data = _command(api, saga_id, dm, place["id"], "ambience.set", changes={"hour": 21.5})
    assert data["ambience"]["hour"] == 21.5 and data["version"] == before["version"]  # players' picture stays cached
    assert api.ok("GET", url, ana)["ambience"]["hour"] == 21.5
    assert _command(api, saga_id, dm, place["id"], "ambience.set", changes={"hour": 24})["ambience"]["hour"] == 0.0
    for bad in ({"hour": 25}, {"hour": "noon"}, {"wind": 3}, {"weather": "rain"}):
        assert client.post(f"{url}/command", headers=dm, json={"name": "ambience.set", "args": {"changes": bad}}).status_code == 400
    # players don't set it
    assert client.post(f"{url}/command", headers=ana, json={"name": "ambience.set", "args": {"changes": {"hour": 3}}}).status_code in (403, 404)
    assert maps.normalize({"ambience": {"hour": "x", "weather": True}})["ambience"] == {"hour": 12.0, "weather": None}


def test_map_weathers_start_as_presets_and_are_drawn_over_the_map(api, client, root):
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    base = f"/api/sagas/{saga_id}/environments"
    weathers = api.ok("GET", f"{base}?kind=weather", dm)
    assert {w["name"] for w in weathers} == {p["name"] for p in efx.weather_presets().values()}
    assert all(w["kind"] == "weather" and (w["fore"]["effects"] or w["near"]["effects"]) for w in weathers)
    mist = next(w for w in weathers if w["name"] == "Mist")
    assert mist["near"]["height"] == 0.7 and mist["near"]["effects"][0]["kind"] == "fog"  # among the trees (plan 87)
    assert api.ok("GET", base, dm) == []  # the Stages' environments are another list
    # Once: deleting them all leaves none (the Saga's settings changing doesn't bring them back)
    for w in weathers:
        assert client.delete(f"{base}/{w['id']}", headers=dm).status_code == 204
    api.ok("PATCH", f"/api/sagas/{saga_id}/settings", dm, json={"action_dice": False})
    assert api.ok("GET", f"{base}?kind=weather", dm) == []
    rain = api.ok("POST", base, dm, json={"kind": "weather", "example": "light_rain"})
    assert rain["kind"] == "weather" and rain["name"] == "Light rain"
    stage_env = api.ok("POST", base, dm, json={"example": "starry_night"})
    # A map's weather: one of the Saga's map weathers, its effects for everyone
    place = _location(api, saga_id, dm, "Moor", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    data = _command(api, saga_id, dm, place["id"], "ambience.set", changes={"weather": rain["id"]})
    assert data["ambience"]["weather"]["id"] == rain["id"]
    seen = api.ok("GET", url, ana)["ambience"]["weather"]
    assert seen["name"] == "Light rain" and seen["fore"]["effects"][0]["kind"] == "weather"
    assert seen["near"] == {"effects": [], "height": 1.0} and seen["kind"] == "weather"
    assert client.post(f"{url}/command", headers=dm, json={"name": "ambience.set", "args": {"changes": {"weather": stage_env["id"]}}}).status_code == 400
    # A Stage can't show a map weather as its environment
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Night"})
    assert client.patch(f"/api/sagas/{saga_id}/stages/{stage['id']}", headers=dm, json={"environment_id": rain["id"]}).status_code == 400
    # Deleted: the map has none
    assert client.delete(f"{base}/{rain['id']}", headers=dm).status_code == 204
    assert api.ok("GET", url, ana)["ambience"]["weather"] is None


def test_local_map_weathers_and_the_layer_at_map_height(api, client, root):
    """Plan 87: local maps' weathers are a list of their own (seeded once, apart from the world's); a map weather's near
    layer is drawn at the map's height (weather and fog, and how high it reaches), its fore above the map."""
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    base = f"/api/sagas/{saga_id}/environments"
    local = api.ok("GET", f"{base}?kind=local_weather", dm)
    assert {w["name"] for w in local} == {p["name"] for p in efx.local_weather_presets().values()}
    assert all(w["kind"] == "local_weather" for w in local)
    mist = next(w for w in local if w["name"] == "Mist")
    assert mist["near"]["effects"][0]["kind"] == "fog" and mist["near"]["height"] == 0.8 and mist["fore"]["effects"] == []
    # Seeded on its own: the world's list is still to come, and deleting the local ones leaves none
    for w in local:
        assert client.delete(f"{base}/{w['id']}", headers=dm).status_code == 204
    assert api.ok("GET", f"{base}?kind=local_weather", dm) == []
    assert len(api.ok("GET", f"{base}?kind=weather", dm)) == len(efx.weather_presets())
    # The layers' rules: at the map's height weather and fog (a height, kept within 0.1 to 4 tiles); no far layer
    fog = api.ok("POST", base, dm, json={"kind": "local_weather", "example": "fog_bank"})
    assert fog["kind"] == "local_weather" and fog["near"]["height"] == 2.0
    rain = {"kind": "weather", "params": {"kind": "rain"}, "intensity": [40, 60], "vary": 0}
    fog = api.ok("PATCH", f"{base}/{fog['id']}", dm, json={"near": {"effects": [rain], "height": 9}})
    assert fog["near"]["height"] == 4.0 and fog["near"]["effects"][0]["params"]["kind"] == "rain"
    assert api.ok("PATCH", f"{base}/{fog['id']}", dm, json={"near": {"effects": []}})["near"]["height"] == 1.0
    for bad in ({"near": {"effects": [{"kind": "landscape"}]}}, {"near": {"effects": [{"kind": "vignette"}]}},
                {"far": {"effects": [{"kind": "sky"}]}}):
        assert client.patch(f"{base}/{fog['id']}", headers=dm, json=bad).status_code == 400, bad
    # A Stage's environment keeps its own rules (a landscape near, no height)
    stage_env = api.ok("POST", base, dm, json={"example": "stormy_coast"})
    assert "height" not in stage_env["near"]
    # A copy keeps its kind; a map takes either kind; a Stage takes neither
    copy = api.ok("POST", base, dm, json={"copy_of": fog["id"]})
    assert copy["kind"] == "local_weather" and copy["name"] == "Fog bank (copy)"
    place = _location(api, saga_id, dm, "Cellar", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    _command(api, saga_id, dm, place["id"], "ambience.set", changes={"weather": copy["id"]})
    seen = api.ok("GET", url, ana)["ambience"]["weather"]
    assert seen["kind"] == "local_weather" and seen["near"]["height"] == 1.0
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Night"})
    assert client.patch(f"/api/sagas/{saga_id}/stages/{stage['id']}", headers=dm, json={"environment_id": copy["id"]}).status_code == 400


def test_map_weathers_kinds_travel_with_the_template(api, client, root):
    """Plan 87: a template file keeps each environment's kind and a map weather's height at the map's height."""
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    api.ok("POST", f"/api/sagas/{saga_id}/environments", dm, json={"kind": "local_weather", "example": "mist", "name": "Cellar damp"})
    exported = flat(api.ok("GET", f"/api/sagas/{saga_id}/template/export", dm))
    item = next(e for e in exported["environments"] if e["name"] == "Cellar damp")
    assert item["kind"] == "local_weather" and item["near"]["height"] == 0.8
    exported["environments"] = [item, {**item, "name": "Odd", "kind": "nope"}]
    other_id, other = api.saga(root, name="Other Saga", admin_login="dm2")
    api.ok("POST", f"/api/sagas/{other_id}/template/import", other, json=exported)
    local = {w["name"]: w for w in api.ok("GET", f"/api/sagas/{other_id}/environments?kind=local_weather", other)}
    assert local["Cellar damp"]["near"]["height"] == 0.8 and local["Cellar damp"]["near"]["effects"][0]["kind"] == "fog"
    odd = next(e for e in api.ok("GET", f"/api/sagas/{other_id}/environments", other) if e["name"] == "Odd")
    assert odd["kind"] == "stage" and "height" not in odd["near"]  # an unknown kind: a Stage's environment
