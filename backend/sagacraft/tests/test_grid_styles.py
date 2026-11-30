"""Plan 59: a map grid's style (solid, dots, crosshairs) and glow."""
from tests.test_locations import _command, _location


def test_grid_style_and_glow(api, client, root):
    saga_id, dm = api.saga(root)
    town = _location(api, saga_id, dm, "Town")
    grid = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)["grid"]
    assert (grid["style"], grid["glow"], grid["glow_color"], grid["glow_opacity"]) == ("solid", 0, "#6cc9e0", 0.6)  # older maps too
    grid = _command(api, saga_id, dm, town["id"], "grid.set", changes={"style": "crosshair", "glow": 6, "glow_color": "#FF00AA", "glow_opacity": 0.8})["grid"]
    assert (grid["style"], grid["glow"], grid["glow_color"], grid["glow_opacity"]) == ("crosshair", 6, "#ff00aa", 0.8)
    url = f"/api/sagas/{saga_id}/locations/{town['id']}/map/command"
    for bad in ({"style": "wavy"}, {"glow": "far"}, {"glow_color": "pink"}):
        assert client.post(url, headers=dm, json={"name": "grid.set", "args": {"changes": bad}}).status_code == 400, bad
    # Numbers out of range are kept in it (as the opacity and the line width)
    grid = _command(api, saga_id, dm, town["id"], "grid.set", changes={"glow": 99, "glow_opacity": 2})["grid"]
    assert (grid["glow"], grid["glow_opacity"]) == (24, 1)


def test_grid_on_top_and_over_the_terrain(api, client, root):
    """Plans 61, 87: the grid on top of the map (shown by default) and over the painted terrain (hidden by default),
    each with its own look; maps from before plan 87 had one look and a layer."""
    from domain import maps

    saga_id, dm = api.saga(root)
    town = _location(api, saga_id, dm, "Town")
    grid = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)["grid"]
    assert grid["top"] is True and grid["terrain"]["on"] is False and "layer" not in grid
    grid = _command(api, saga_id, dm, town["id"], "grid.set",
                    changes={"terrain": {"on": True, "line": 1.5, "mode": "color", "color": "#AA3300", "glow": 3}, "opacity": 0.3})["grid"]
    assert grid["terrain"] == {"on": True, "color": "#aa3300", "opacity": 0.5, "mode": "color", "line": 1.5, "style": "solid",
                               "glow": 3, "glow_color": "#6cc9e0", "glow_opacity": 0.6}
    assert grid["opacity"] == 0.3 and grid["top"] is True  # the top look is the grid's own fields
    grid = _command(api, saga_id, dm, town["id"], "grid.set", changes={"top": False, "terrain": {"opacity": 0.9}})["grid"]
    assert grid["top"] is False and grid["terrain"]["opacity"] == 0.9 and grid["terrain"]["line"] == 1.5
    url = f"/api/sagas/{saga_id}/locations/{town['id']}/map/command"
    for bad in ({"terrain": {"style": "wavy"}}, {"terrain": {"layer": "x"}}, {"terrain": "on"}, {"layer": "under"}):
        assert client.post(url, headers=dm, json={"name": "grid.set", "args": {"changes": bad}}).status_code == 400, bad
    # An older client's layer: the terrain's grid shown and the top one hidden, or back
    grid = _command(api, saga_id, dm, town["id"], "grid.set", changes={"layer": "top"})["grid"]
    assert grid["top"] is True and grid["terrain"]["on"] is False and grid["terrain"]["line"] == 1.5
    # Maps from before: one look on top, or over the terrain (the terrain's look is the map's, the top one hidden)
    older = {**maps.default_map(), "grid": {**{k: v for k, v in maps.default_grid().items() if k not in ("top", "terrain")},
                                            "line": 1.2, "color": "#123456", "mode": "color"}}
    grid = maps.normalize(older)["grid"]
    assert grid["top"] is True and grid["terrain"]["on"] is False and "layer" not in grid
    grid = maps.normalize({**older, "grid": {**older["grid"], "layer": "terrain"}})["grid"]
    assert grid["top"] is False and grid["terrain"]["on"] is True
    assert (grid["terrain"]["line"], grid["terrain"]["color"], grid["terrain"]["mode"]) == (1.2, "#123456", "color")
    assert maps.normalize({**older, "grid": {**older["grid"], "layer": "sky"}})["grid"]["top"] is True
    # A broken terrain look falls back to the default
    assert maps.normalize({**older, "grid": {**older["grid"], "terrain": {"on": True, "style": "wavy"}}})["grid"]["terrain"]["style"] == "solid"
