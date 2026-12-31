"""EFX: environments (the DM's), checked against the effects catalog; a Stage's environment, shown by its EFX Sets
(far, near, fore) and switched live by EFX Controls; pictures as signed URLs; new EFX Sets placed by depth."""
from domain.template_parts import flat



def _setup(api, root):
    saga_id, dm = api.saga(root)
    _, ana = api.member(saga_id, dm, "ana")
    return saga_id, dm, ana


def test_environments(api, client, root):
    saga_id, dm, ana = _setup(api, root)
    url = f"/api/sagas/{saga_id}/environments"
    catalog = api.ok("GET", f"/api/sagas/{saga_id}/efx/catalog", dm)
    assert catalog["layers"]["fore"] == ["weather", "fog", "abstract", "vignette"] and catalog["examples"]
    assert catalog["layers"]["near"] == ["landscape", "fog", "abstract", "image"]
    assert client.get(f"/api/sagas/{saga_id}/efx/catalog", headers=ana).status_code == 403
    env = api.ok("POST", url, dm, json={})
    assert env["name"] == "New environment" and env["fore"] == {"effects": []}
    # Plan 143: a new one may come whole (an imported file), checked like any other; a picture not the Saga's is refused
    whole = api.ok("POST", url, dm, json={"name": "From a file", "fore": {"effects": [{"kind": "weather", "params": {"kind": "snow"}}]}})
    assert whole["name"] == "From a file" and whole["fore"]["effects"][0]["params"]["kind"] == "snow" and whole["far"] == {"effects": []}
    assert client.post(url, headers=dm, json={"fore": {"effects": [{"kind": "sky"}]}}).status_code == 400
    assert client.delete(f"{url}/{whole['id']}", headers=dm).status_code == 204
    rain = {"kind": "weather", "params": {"kind": "rain", "wind": 500}, "intensity": [70, 20], "vary": 30}
    env = api.ok("PATCH", f"{url}/{env['id']}", dm, json={"name": " Rainy  road ", "fore": {"effects": [rain]}})
    effect = env["fore"]["effects"][0]
    assert env["name"] == "Rainy road"
    assert effect["params"]["wind"] == 100 and effect["params"]["size"] == 100  # clamped; defaults filled in
    assert effect["intensity"] == [20, 70] and effect["vary"] == 30 and effect["id"]
    for bad in ({"fore": {"effects": [{"kind": "sky"}]}},  # not a foreground effect
                {"far": {"effects": [{"kind": "sky", "params": {"time": "noon"}}]}},
                {"far": {"effects": [{"kind": "gradient", "params": {"top": "red"}}]}},
                {"near": {"effects": [{"kind": "landscape", "params": {"trees": True}}]}},
                {"fore": {"effects": [rain] * 5}}, {"fore": {"effects": [{**rain, "vary": 9999}]}},
                {"fore": {"effects": [{"kind": "weather", "params": {"kind": "mist"}}]}},  # mist became the Fog effect
                {"far": {"effects": [{"kind": "fog"}]}},
                {"far": {"effects": [{"kind": "image", "params": {"file": 999999}}]}}):  # not this Saga's upload
        assert client.patch(f"{url}/{env['id']}", headers=dm, json=bad).status_code == 400, bad
    assert client.get(url, headers=ana).status_code == 403
    example = api.ok("POST", url, dm, json={"example": "stormy_coast"})
    assert example["name"] == "Stormy coast" and example["fore"]["effects"][0]["params"]["kind"] == "storm"
    copy = api.ok("POST", url, dm, json={"copy_of": env["id"]})
    assert copy["name"] == "Rainy road (copy)" and copy["fore"]["effects"][0]["params"]["kind"] == "rain"
    assert [e["name"] for e in api.ok("GET", url, dm)] == ["Rainy road", "Rainy road (copy)", "Stormy coast"]


def test_stage_environment_and_efx_sets(api, client, root):
    saga_id, dm, ana = _setup(api, root)
    env = api.ok("POST", f"/api/sagas/{saga_id}/environments", dm, json={"example": "ember_cave"})
    other = api.ok("POST", f"/api/sagas/{saga_id}/environments", dm, json={"example": "deep_space"})
    sid = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Cave"})["id"]
    add = lambda t: api.ok("POST", f"/api/sagas/{saga_id}/stages/{sid}/sets", dm, json={"type": t})  # noqa: E731
    add("actors_scene")
    add("efx_fore")
    add("efx_far")
    stage = add("efx_near")
    # By depth: far, near at the back; the scene; fore on top
    assert [s["type"] for s in stage["sets"]] == ["efx_far", "efx_near", "actors_scene", "efx_fore"]
    far = stage["sets"][0]
    assert far["transparent"] and far["screen"]["width"] == 100 and far["width"] >= 900
    # EFX Controls is the Stage's own control now (plan 33), not a Set
    assert client.post(f"/api/sagas/{saga_id}/stages/{sid}/sets", headers=dm, json={"type": "efx_controls"}).status_code == 400
    assert stage["controls"] == {"efx": True, "actions": True, "stages": True} and stage["efx"]["current"] is None
    assert far["content"] == {"layer": "far", "effects": [], "environment": None}
    stage = api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"environment_id": env["id"]})
    assert stage["environment_id"] == env["id"]
    assert stage["sets"][0]["content"]["effects"][0]["kind"] == "gradient"
    assert stage["sets"][0]["content"]["environment"]["name"] == "Ember cave"
    # Players: the layers, not the environment's name nor the controls
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": sid})
    seen = api.ok("GET", f"/api/sagas/{saga_id}/live", ana)["stage"]
    assert [s["type"] for s in seen["sets"]] == ["efx_far", "efx_near", "actors_scene", "efx_fore"]
    assert "environment" not in seen["sets"][0]["content"] and seen["environment_id"] is None
    assert seen["sets"][3]["content"]["effects"][0]["params"]["kind"] == "embers"
    assert seen["controls"] == {"actions": True} and "efx" not in seen
    # Switching live from the Stage's EFX control (the Stage's environment)
    stage = api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"environment_id": other["id"]})
    assert stage["sets"][0]["content"]["effects"][0]["kind"] == "space"
    assert stage["efx"]["current"] == other["id"]
    assert [e["name"] for e in stage["efx"]["environments"]] == ["Deep space", "Ember cave"]
    # Its controls turn off (and on); a Stage without EFX Sets offers no EFX control
    stage = api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"controls": {"efx": False}})
    assert stage["controls"] == {"efx": False, "actions": True, "stages": True} and "efx" not in stage
    stage = api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"controls": {"stages": False}})
    assert stage["controls"]["stages"] is False and stage["controls"]["efx"] is False  # one at a time, the others kept
    assert client.patch(f"/api/sagas/{saga_id}/stages/{sid}", headers=dm, json={"controls": {"lights": True}}).status_code in (400, 422)
    bare = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Bare"})["id"]
    assert "efx" not in api.ok("GET", f"/api/sagas/{saga_id}/stages/{bare}", dm)
    api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"controls": {"efx": True}})
    assert client.patch(f"/api/sagas/{saga_id}/stages/{sid}", headers=dm, json={"environment_id": 99999}).status_code == 404
    # Editing it shows at once; deleting it leaves the Stage without one
    api.ok("PATCH", f"/api/sagas/{saga_id}/environments/{other['id']}", dm, json={"far": {"effects": []}})
    assert api.ok("GET", f"/api/sagas/{saga_id}/stages/{sid}", dm)["sets"][0]["content"]["effects"] == []
    copy = api.ok("POST", f"/api/sagas/{saga_id}/stages/{sid}/duplicate", dm)
    assert copy["environment_id"] == other["id"]
    assert client.delete(f"/api/sagas/{saga_id}/environments/{other['id']}", headers=dm).status_code == 204
    assert api.ok("GET", f"/api/sagas/{saga_id}/stages/{sid}", dm)["environment_id"] is None
    # Unset stays as it is when the body leaves it out
    stage = api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"environment_id": env["id"]})
    assert api.ok("PATCH", f"/api/sagas/{saga_id}/stages/{sid}", dm, json={"name": "Cave 2"})["environment_id"] == env["id"]


def test_efx_pictures(api, client, root):
    import io
    from PIL import Image

    saga_id, dm, _ = _setup(api, root)
    buf = io.BytesIO()
    Image.new("RGBA", (200, 100), (10, 20, 30, 0)).save(buf, "PNG")
    up = client.post(f"/api/sagas/{saga_id}/files", headers=dm, data={"category": "efx"},
                     files={"file": ("hills.png", buf.getvalue(), "image/png")})
    assert up.status_code == 200, up.text
    file_id = up.json()["id"]
    env = api.ok("POST", f"/api/sagas/{saga_id}/environments", dm, json={"near": {"effects": [
        {"kind": "image", "params": {"file": file_id, "fit": "contain", "align": "bottom"}}]}})
    params = env["near"]["effects"][0]["params"]
    assert params["file"] == file_id and params["file_url"].startswith(f"/api/files/{file_id}")


def test_numeric_effect_ranges_survive_live_view_and_template_round_trip(api, client, root):
    saga, dm, player = _setup(api, root)
    base = f"/api/sagas/{saga}"
    env = api.ok("POST", f"{base}/environments", dm, json={"example": "silver_falls"})
    url = f"{base}/environments/{env['id']}"
    sky = env["far"]["effects"][0]
    sky["params"].update(wind=[126, -151], body_size=[73.256, 73.256], stars=5)
    env = api.ok("PATCH", url, dm, json={"far": {"effects": [sky]}})
    params = env["far"]["effects"][0]["params"]
    assert params["wind"] == [-100, 100]
    assert params["body_size"] == [73.26, 73.26]
    assert params["stars"] == 5  # Old scalar settings stay fixed.

    for malformed in ([1], [1, 2, 3], [True, 5], ["4", 8], {"lo": 1, "hi": 2}):
        sky["params"]["wind"] = malformed
        assert client.patch(url, headers=dm, json={"far": {"effects": [sky]}}).status_code == 400
    landscape = env["near"]["effects"][0]
    landscape["params"]["seed"] = [1, 2]
    assert client.patch(url, headers=dm, json={"near": {"effects": [landscape]}}).status_code == 400

    stage = api.ok("POST", f"{base}/stages", dm, json={"name": "Silver Falls"})
    stage_url = f"{base}/stages/{stage['id']}"
    api.ok("POST", f"{stage_url}/sets", dm, json={"type": "efx_far"})
    api.ok("PATCH", stage_url, dm, json={"environment_id": env["id"]})
    api.ok("PUT", f"{base}/live", dm, json={"stage_id": stage["id"]})
    far = api.ok("GET", f"{base}/live", player)["stage"]["sets"][0]["content"]
    assert far["effects"][0]["params"] == params

    exported = flat(api.ok("GET", f"{base}/template/export", dm))
    second = api.ok("POST", "/api/system/sagas", root, json={
        "name": "Copy", "admin_login": "dm-copy", "admin_password": "dm-pass", "template": exported,
    })["id"]
    imported = api.ok("GET", f"/api/sagas/{second}/environments", api.login("dm-copy", "dm-pass"))
    assert imported[0]["far"]["effects"][0]["params"] == params
    assert imported[0]["fore"]["effects"][0]["params"]["kind"] == "sea_spray"


def test_stage_weather_choices_do_not_fall_back_to_rain_on_maps(api, client, root):
    saga, dm, _ = _setup(api, root)
    url = f"/api/sagas/{saga}/environments"
    effect = {"kind": "weather", "params": {"kind": "petals", "speed": [25, 50]}}
    layer = {"effects": [effect]}
    assert api.ok("POST", url, dm, json={"fore": layer})["fore"]["effects"][0]["params"]["kind"] == "petals"
    for kind in ("weather", "local_weather"):
        assert client.post(url, headers=dm, json={"kind": kind, "fore": layer}).status_code == 400


def test_landscape_layout_controls_and_legacy_ranges(api, client, root):
    saga, dm, _ = _setup(api, root)
    base = f"/api/sagas/{saga}"
    url = f"{base}/environments"
    catalog = api.ok("GET", f"{base}/efx/catalog", dm)
    specs = {field["key"]: field for field in catalog["effects"]["landscape"]["params"]}
    for key in ("tree_size", "tree_spread", "building_size", "building_spread"):
        assert specs[key]["mode"] == "layout"
    for key in ("mountain_density", "tree_density", "building_density", "tree_layers", "building_layers"):
        assert specs[key]["mode"] == "slider"
    assert "height" not in specs and "relief" not in specs
    for key in ("mountain_height", "mountain_height_drop", "mountain_detail", "hill_height", "hill_detail"):
        assert specs[key]["mode"] == "slider"
    for key in ("mountain_vary", "hill_vary", "forest_vary", "building_vary", "water_vary"):
        assert specs[key]["mode"] == "period"
    assert specs["water_level"]["mode"] == "number"
    assert specs["water_direction"]["mode"] == specs["windows"]["mode"] == "animated"

    landscape = {"kind": "landscape", "params": {
        "tree_density": [22, 68], "water_level": [9, 29], "height": [77, 35], "relief": [26, 74], "mountain_layers": 3.7,
        "mountain_height": 71, "mountain_height_drop": 60, "hill_detail": 42,
        "mountain_fog": [25, 68], "mountain_fog_color": "#99CCBB",
        "mountain_vary": 75, "hill_vary": None, "forest_vary": 15, "building_vary": 0, "water_vary": 27.5,
        "forest_color": None, "forest_haze": "#789baa", "tree_size": [250, 33],
        "building_spread": [52, 69], "building_size": [88, 281], "building_inverse_spread": True,
        "windows": [39, 73], "window_color": "#B4EBFF", "window_bloom": False,
        "water_direction": [-127, 42],
    }}
    env = api.ok("POST", url, dm, json={"near": {"effects": [landscape]}})
    params = env["near"]["effects"][0]["params"]
    assert params["tree_density"] == 45 and params["water_level"] == 19
    assert "height" not in params and "relief" not in params
    assert params["mountain_height"] == 71 and params["hill_height"] == 56 and params["mountain_layers"] == 4
    assert params["mountain_detail"] == 50 and params["hill_detail"] == 42
    assert params["mountain_height_drop"] == 60
    assert params["mountain_fog"] == [25, 68] and params["mountain_fog_color"] == "#99ccbb"
    assert [params[key] for key in ("mountain_vary", "hill_vary", "forest_vary", "building_vary", "water_vary")] == [
        75, None, 15, 0, 27.5,
    ]
    assert params["forest_color"] is None and params["forest_haze"] == "#789baa"
    assert params["tree_size"] == [33, 250] and params["building_size"] == [88, 281]
    assert params["building_spread"] == [52, 69] and params["building_inverse_spread"]
    assert params["windows"] == [39, 73] and params["window_color"] == "#b4ebff" and not params["window_bloom"]
    assert params["water_direction"] == [-90, 42]

    for key in ("mountain_density", "mountain_height", "water_vary"):
        invalid = {**landscape, "params": {**landscape["params"], key: [10, 70]}}
        assert client.post(url, headers=dm, json={"near": {"effects": [invalid]}}).status_code == 400

    # The compatibility path also works for a scene written by an older server before it is saved here.
    from db.session import engine
    from models import Environment
    from sqlalchemy.orm import Session

    with Session(engine) as db:
        stored = db.get(Environment, env["id"])
        stored.near = {"effects": [{"id": "old", "kind": "landscape", "params": {"height": [30, 80], "relief": 39}}]}
        db.commit()
    listed = next(row for row in api.ok("GET", url, dm) if row["id"] == env["id"])
    reused = listed["near"]["effects"][0]["params"]
    assert reused == {"mountain_height": 55, "hill_height": 55, "mountain_detail": 39, "hill_detail": 39}
