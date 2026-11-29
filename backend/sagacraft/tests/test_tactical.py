"""Plans 65, 66: the tactical map: a map Set's toggle, the template's look, members' own options, the map's settings."""
import pytest

from tests.test_locations import _location, _map_set


def test_tactical_map_settings(api, client, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    groups = {g["key"]: g["id"] for g in api.ok("GET", f"/api/sagas/{saga_id}", dm)["groups"] if g["key"]}
    town = _location(api, saga_id, dm, "Town", shared=[groups["players"]])
    stage_id, set_id = _map_set(api, saga_id, dm)
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/actors", dm, json={"resource_ids": [town["id"]]})
    content = lambda who: api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", who)["sets"][0]["content"]  # noqa: E731
    assert content(dm)["tactical"] is False  # off by default
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/command", dm, json={"name": "tactical.set", "args": {"on": True}})
    assert content(dm)["tactical"] is True
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    live = api.ok("GET", f"/api/sagas/{saga_id}/live", ana)["stage"]["sets"][0]["content"]
    assert live["tactical"] is True and live["map"]["tactical"] == {"style": "board", "height_scale": 0.2}  # everyone sees it
    # Plan 67: the look is each map's (the template's is gone)
    assert "tactical" not in api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)
    url = f"/api/sagas/{saga_id}/template/command"
    assert client.post(url, headers=dm, json={"name": "tactical.set", "args": {"map": "world", "style": "radar"}}).status_code == 400
    # Each member's own options (off by default)
    me = api.ok("GET", f"/api/sagas/{saga_id}", ana)["me"]
    assert (me["tactical_aa"], me["tactical_shadows"]) == (False, False)
    api.ok("PATCH", f"/api/sagas/{saga_id}/me", ana, json={"tactical_aa": True, "tactical_shadows": True})
    me = api.ok("GET", f"/api/sagas/{saga_id}", ana)["me"]
    assert (me["tactical_aa"], me["tactical_shadows"]) == (True, True)
    assert client.patch(f"/api/sagas/{saga_id}/me", headers=ana, json={"tactical_aa": "yes"}).status_code == 400


def test_a_maps_tactical_settings(api, client, root):
    """Plans 66, 67: a map's look and height scale, the editor's; everyone gets them with the map."""
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    groups = {g["key"]: g["id"] for g in api.ok("GET", f"/api/sagas/{saga_id}", dm)["groups"] if g["key"]}
    town = _location(api, saga_id, dm, "Town", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{town['id']}/map"
    assert api.ok("GET", url, dm)["tactical"] == {"style": "board", "height_scale": 0.2}
    api.ok("POST", f"{url}/command", dm, json={"name": "tactical.set", "args": {"changes": {"height_scale": 2.5, "style": "radar"}}})
    assert api.ok("GET", url, ana)["tactical"] == {"style": "radar", "height_scale": 2.5}
    for bad in ({"height_scale": 9}, {"height_scale": 0.05}, {"height_scale": True}, {"style": "neon"}, {"depth": 0.1}):
        assert client.post(f"{url}/command", headers=dm, json={"name": "tactical.set", "args": {"changes": bad}}).status_code == 400
    assert client.post(f"{url}/command", headers=ana, json={"name": "tactical.set", "args": {"changes": {"style": "board"}}}).status_code in (403, 404)


def test_tactical_settings_are_normalised():
    from domain import maps

    assert maps.normalize({})["tactical"] == {"style": "board", "height_scale": 0.2}
    assert maps.normalize({"tactical": {"height_scale": 12, "style": "neon", "depth": 0.1}})["tactical"] == {"style": "board", "height_scale": 4.0}
