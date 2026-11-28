"""Plan 62: movement rules in the Saga template, the map's movement data, group alliances, and the evaluator that
checks a planned move."""
import pytest

from domain import maps, movement
from tests.test_locations import _command, _location, _map_set
from tests.test_map_tokens import _setup, _tokens

SQUARE = {"type": "square", "size": 100, "x": 0, "y": 0, "cols": 8, "rows": 6, "unit_size": 5, "unit": "ft"}
HEX = {**SQUARE, "type": "hex"}


def _ctx(rules=None, grid=SQUARE, moves=None, elevation=None, walls=(), effects=(), tokens=()):
    return movement.Context(grid, movement.clean_rules(rules or {}), moves or {}, elevation or {}, list(walls), list(effects), list(tokens))


def _mover(tile=(0, 0), size=1, size_index=2, mode="walk", **extra):
    return {"id": "me", "tile": list(tile), "size": size, "size_index": size_index, "height": 6, "ignore": 0, "walk": 5,
            "elevation": 0, "mode": mode, "own_speed": True, "enemies": [], **extra}


def _cost(ctx, mover, path, **flags):
    return movement.check_route(ctx, mover, [list(t) for t in path], **flags)["cost"]


# -- the rules ----------------------------------------------------------------------------------------------------------


def test_rules_have_defaults_and_are_checked():
    rules = movement.clean_rules(None)
    assert rules["diagonals"] == "uniform" and rules["default_size"] == "medium" and [m["key"] for m in rules["modes"]] == list(movement.MODES)
    assert movement.clean_movement(None)["local"] == rules  # older templates: the defaults, for both kinds of maps
    # Changes merge over the defaults; modes are always all five, in order
    changed = movement.clean_rules({"diagonals": "alternating", "modes": [{"key": "fly", "on": True}], "passage": {"enemy": {"cost": 2}}})
    assert changed["modes"][4]["on"] is True and changed["modes"][0]["on"] is True and changed["passage"]["enemy"]["min_diff"] == 2
    for bad in ({"diagonals": "sideways"}, {"diagonal_multiplier": 5}, {"sizes": []}, {"sizes": [{"name": ""}]},
                {"passage": {"ally": {"cost": 1.25}}}, {"modes": [{"key": k, "on": False} for k in movement.MODES]},
                {"vertical": {"distance": "sometimes"}}):
        with pytest.raises(movement.MovementError):
            movement.clean_rules(bad)
    with pytest.raises(movement.MovementError):  # a speed that's no character number variable
        movement.clean_rules({"modes": [{"key": "walk", "speed": "hp"}]}, numbers={"level"}, texts=set())
    # A token's size: its character's size variable (key or name), else its tiles, else the default
    assert [movement.size_index(rules, v, t) for v, t in (("Large", 1), ("huge", 1), (None, 1), (None, 2), ("??", 3), (None, 9))] == [3, 4, 2, 3, 4, 2]


def test_template_movement_rules(api, client, root):
    saga_id, dm = api.saga(root)
    url = f"/api/sagas/{saga_id}/template/command"
    run = lambda name, **args: client.post(url, headers=dm, json={"name": name, "args": args})  # noqa: E731
    assert run("variable.add", kind="character", variable={"name": "Speed", "type": "number"}).status_code == 200
    assert run("movement.set", map="world", rules={"diagonals": "alternating", "modes": [{"key": "walk", "speed": "speed"}]}).status_code == 200
    ruleset = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)
    assert ruleset["movement"]["world"]["diagonals"] == "alternating" and ruleset["movement"]["world"]["modes"][0]["speed"] == "speed"
    assert ruleset["movement"]["local"]["diagonals"] == "uniform"  # the other kind's untouched
    for bad in ({"map": "dungeon", "rules": {}}, {"map": "world", "rules": {"stacking": "sometimes"}},
                {"map": "world", "rules": {"modes": [{"key": "climb", "speed": "nothing"}]}}):
        response = run("movement.set", **bad)
        assert response.status_code == 400, bad
    # A variable the rules use, deleted: the rules forget it
    assert run("variable.delete", kind="character", key="speed").status_code == 200
    ruleset = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)
    assert ruleset["movement"]["world"]["modes"][0]["speed"] is None


# -- the evaluator ---------------------------------------------------------------------------------------------------


def test_diagonals_and_costs():
    path = [(1, 1), (2, 2), (3, 3), (4, 3)]
    assert _cost(_ctx(), _mover(), path) == 4
    assert _cost(_ctx({"diagonals": "alternating"}), _mover(), path) == 1 + 2 + 1 + 1  # 1, 2, 1... along the route
    assert _cost(_ctx({"diagonals": "multiplier", "diagonal_multiplier": 1.5}), _mover(), path) == 1.5 * 3 + 1
    with pytest.raises(movement.MovementError, match="diagonal"):
        _cost(_ctx({"diagonals": "forbidden"}), _mover(), path)
    with pytest.raises(movement.MovementError, match="touching"):
        _cost(_ctx(), _mover(), [(2, 0)])
    # Tile costs and temporary effects, stacked by the rules; ignoring the effects
    effect = {"tiles": [[1, 0]], "cost": 3}
    assert _cost(_ctx(moves={"1,0": 2}, effects=[effect]), _mover(), [(1, 0)]) == 3  # the highest
    assert _cost(_ctx({"stacking": "add"}, moves={"1,0": 2}, effects=[effect]), _mover(), [(1, 0)]) == 4
    assert _cost(_ctx({"stacking": "multiply"}, moves={"1,0": 2}, effects=[effect]), _mover(), [(1, 0)]) == 6
    assert _cost(_ctx(moves={"1,0": 2}, effects=[effect]), _mover(), [(1, 0)], ignore_effects=True) == 2
    # A mode without its own speed costs its multiplier; flying ignores terrain
    assert _cost(_ctx(moves={"1,0": 2}), _mover(mode="climb", own_speed=False), [(1, 0)]) == 4
    assert _cost(_ctx({"modes": [{"key": "fly", "on": True}]}, moves={"1,0": 2}), _mover(mode="fly"), [(1, 0)]) == 1
    with pytest.raises(movement.MovementError, match="mode"):
        _cost(_ctx(), _mover(mode="fly"), [(1, 0)])  # not allowed by default


def test_blocked_tiles_walls_and_corners():
    with pytest.raises(movement.MovementError, match="blocked"):
        _cost(_ctx(moves={"1,0": "x"}), _mover(), [(1, 0)])
    fly = {"modes": [{"key": "fly", "on": True}]}
    # A flyer passes over a blocked tile of a given height (rising to it), never an unbounded one
    assert movement.check_route(_ctx(fly, moves={"1,0": "x"}, elevation={"1,0": 10}), _mover(mode="fly"), [[1, 0], [2, 0]])["vertical"] == 10
    with pytest.raises(movement.MovementError):
        _cost(_ctx(fly, moves={"1,0": "x"}), _mover(mode="fly"), [(1, 0)])
    wall = maps._wall(SQUARE, (0, 0, 0))  # between (0, 0) and (1, 0)
    with pytest.raises(movement.MovementError, match="wall"):
        _cost(_ctx(walls=[wall]), _mover(), [(1, 0)])
    # Diagonals past a corner: cutting allowed while one side is open, else both must be
    assert _cost(_ctx(walls=[wall]), _mover(), [(1, 1)]) == 1
    with pytest.raises(movement.MovementError, match="wall"):
        _cost(_ctx({"corners": False}, walls=[wall]), _mover(), [(1, 1)])
    with pytest.raises(movement.MovementError, match="wall"):
        _cost(_ctx(moves={"0,1": "x"}, walls=[wall]), _mover(), [(1, 1)])
    # Hex grids: no diagonals, walls on their six edges
    hex_wall = maps._wall(HEX, (0, 0, 0))
    with pytest.raises(movement.MovementError, match="wall"):
        _cost(_ctx(grid=HEX, walls=[hex_wall]), _mover(), [(1, 0)])
    assert _cost(_ctx(grid=HEX), _mover(), [(1, 0), (1, 1)]) == 2


def test_height():
    ground = {"1,0": 5, "2,0": 15}
    # Walking: up or down at most the walking step; climbing: any height
    assert movement.check_route(_ctx(elevation=ground), _mover(), [[1, 0]])["vertical"] == 5
    with pytest.raises(movement.MovementError, match="steep"):
        _cost(_ctx(elevation=ground), _mover(), [(1, 0), (2, 0)])
    assert _cost(_ctx(elevation=ground), _mover(walk=10), [(1, 0), (2, 0)]) == 3  # a bigger size's walking step (plan 63): 1, then 2
    # The walking step is each size's; a template's older single one becomes every size's
    assert [s["walk"] for s in movement.clean_rules(None)["sizes"]] == [2.5, 5, 5, 10, 15, 20]
    assert {s["walk"] for s in movement.clean_rules({"vertical": {"walk": 7}})["sizes"]} == {7}
    assert "walk" not in movement.clean_rules(None)["vertical"]
    climbed = movement.check_route(_ctx(elevation=ground), _mover(mode="climb"), [[1, 0], [2, 0]])
    assert climbed["vertical"] == 15 and climbed["z"] == 15
    # Vertical distance (in tiles of 5 ft) by the rules; the size's ignored elevation doesn't count
    one = lambda policy, ignore=0: _cost(_ctx({"vertical": {"distance": policy}}, elevation={"1,0": 10}), _mover(mode="climb", ignore=ignore), [(1, 0)])  # noqa: E731
    assert (one("ignore"), one("additive"), one("uniform"), one("euclidean")) == (1, 3, 2, round(5 ** 0.5, 3))
    assert one("additive", ignore=5) == 2


def test_other_tokens():
    goblin = {"id": "gob", "tile": [1, 0], "size": 1, "size_index": 2, "height": 6, "elevation": 0}
    ogre = {**goblin, "id": "ogre", "size_index": 4}
    # An enemy of its size blocks; one two sizes bigger lets it pass, at a cost; it can't end there
    with pytest.raises(movement.MovementError, match="creature"):
        _cost(_ctx(tokens=[goblin]), _mover(enemies=["gob"]), [(1, 0), (2, 0)])
    assert _cost(_ctx(tokens=[ogre]), _mover(enemies=["ogre"]), [(1, 0), (2, 0)]) == 3
    with pytest.raises(movement.MovementError, match="end"):
        _cost(_ctx(tokens=[ogre]), _mover(enemies=["ogre"]), [(1, 0)])
    # An ally (or neutral) lets it pass; an unblocking one, a flyer above, or ignoring tokens: as if none
    assert _cost(_ctx(tokens=[goblin]), _mover(), [(1, 0), (2, 0)]) == 3
    assert _cost(_ctx(tokens=[{**goblin, "unblocking": True}]), _mover(enemies=["gob"]), [(1, 0)]) == 1
    assert _cost(_ctx(tokens=[{**goblin, "elevation": 30}]), _mover(enemies=["gob"]), [(1, 0)]) == 1
    assert _cost(_ctx(tokens=[goblin]), _mover(enemies=["gob"]), [(1, 0)], ignore_tokens=True) == 1


def test_footprints_and_squeezing():
    # A large token (2 × 2) needs every tile free; squeezed, through one tile, at a cost
    rules = {"squeeze": {"allowed": False}}
    big = _mover(size=2, size_index=3)
    with pytest.raises(movement.MovementError, match="blocked"):
        _cost(_ctx(rules, moves={"2,1": "x"}), big, [(1, 0)])
    assert _cost(_ctx(moves={"2,1": "x"}), big, [(1, 0)]) == 2
    # Its tiles' costs: the highest, or the average
    assert _cost(_ctx(moves={"2,1": 3}), big, [(1, 0)]) == 3
    assert _cost(_ctx({"footprint": "average"}, moves={"2,1": 3}), big, [(1, 0)]) == 1.5
    assert len(movement.footprint(HEX, (3, 3), 2)) == 3 and len(movement.footprint(HEX, (3, 3), 3)) == 7


def test_squeezing_through_a_walled_channel():
    """Plan 63: a channel walled in on both sides (one tile wide) is too narrow for a large token: it squeezes, at the
    squeezing cost, or can't go."""
    # Walls between rows 0 and 1, from column 1 on: a corridor one tile tall along row 0
    walls = [maps._wall(SQUARE, (c, 0, 2)) for c in range(1, 6)]
    big = _mover(size=2, size_index=3)
    assert _cost(_ctx(walls=walls), big, [(1, 0), (2, 0)]) == 4  # 2 tiles, each 1 + 1 for squeezing
    with pytest.raises(movement.MovementError, match="wall"):
        _cost(_ctx({"squeeze": {"allowed": False}}, walls=walls), big, [(1, 0)])
    assert _cost(_ctx(walls=walls), _mover(), [(1, 0), (2, 0)]) == 2  # a medium one fits as it is
    # A wall line with a one-tile gap (a door): crossing it, the large token squeezes through
    door = [maps._wall(SQUARE, (2, r, 0)) for r in (1, 2, 3)]  # between columns 2 and 3, row 0 open
    assert _cost(_ctx(walls=door), _mover(tile=(1, 0), size=2, size_index=3), [(2, 0), (3, 0)]) == 2 + 2  # squeezed both steps in the door
    # Hex: every tile of a big token crosses walls the same way (odd and even rows). A large one on (2, 3) covers
    # (2, 3), (3, 3), (3, 4); going east, its (3, 4) meets a wall to (4, 4): it squeezes, or can't go
    assert sorted(movement.footprint(HEX, (2, 3), 2)) == [(2, 3), (3, 3), (3, 4)]
    hex_wall = [maps._wall(HEX, (3, 4, 0))]
    hex_big = _mover(tile=(2, 3), size=2, size_index=3)
    assert _cost(_ctx(grid=HEX, walls=hex_wall), hex_big, [(3, 3)]) == 2
    with pytest.raises(movement.MovementError, match="wall"):
        _cost(_ctx({"squeeze": {"allowed": False}}, grid=HEX, walls=hex_wall), hex_big, [(3, 3)])
    assert _cost(_ctx(grid=HEX), hex_big, [(3, 3)]) == 1


# -- the map's movement data -------------------------------------------------------------------------------------------


def test_map_movement_data(api, client, root):
    saga_id, dm, (ana_id, ana), _, _, g, town = _setup(api, root)
    url = f"/api/sagas/{saga_id}/locations/{town['id']}/map/command"
    _command(api, saga_id, dm, town["id"], "elevation.paint", tiles=[[1, 1], [2, 1]], value=10)
    _command(api, saga_id, dm, town["id"], "elevation.paint", tiles=[[2, 1]], value=0)
    _command(api, saga_id, dm, town["id"], "walls.paint", edges=[[1, 0, 4], [0, 0, 2], [9, 9, 0]], on=True)
    data = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)
    assert data["elevation"] == {"1,1": 10} and data["walls"] == ["0,0,0", "0,0,2"]  # kept on the edge's own tile
    assert data["movement"]["diagonals"] == "uniform"  # the world maps' rules
    _command(api, saga_id, dm, town["id"], "walls.paint", edges=[[0, 0, 0]], on=False)
    # The painted boundaries become walls, by the DM's choice
    _command(api, saga_id, dm, town["id"], "paint.boundaries", type="wall.fence", edges=[[3, 3, 0]])
    _command(api, saga_id, dm, town["id"], "walls.from_paint")
    assert api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)["walls"] == ["0,0,2", "3,3,0"]
    assert client.post(url, headers=dm, json={"name": "elevation.paint", "args": {"tiles": [[0, 0]], "value": "high"}}).status_code == 400
    # A region as a temporary effect on movement; a token's elevation and unblocking
    region = _command(api, saga_id, dm, town["id"], "regions.save", region={"name": "Mud", "tiles": [[0, 0]], "move_cost": 2})
    region = next(r for r in region["regions"] if r["name"] == "Mud") if "regions" in region else None
    data = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)
    mud = next(r for r in data["regions"] if r["name"] == "Mud")
    assert (mud["move_cost"], mud["move_on"]) == (2, True)
    _command(api, saga_id, dm, town["id"], "regions.save", region={"id": mud["id"], "move_on": False})
    assert next(r for r in api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)["regions"] if r["name"] == "Mud")["move_on"] is False
    assert client.post(url, headers=dm, json={"name": "regions.save", "args": {"region": {"id": mud["id"], "move_cost": 1}}}).status_code == 400
    _command(api, saga_id, dm, town["id"], "tokens.save", token={"kind": "custom", "name": "Rock", "tile": [0, 0], "elevation": 5, "unblocking": True})
    rock = next(t for t in _tokens(api, saga_id, dm, town) if t["name"] == "Rock")
    assert (rock["elevation"], rock["unblocking"], rock["size_key"], rock["height"]) == (5, True, "medium", 6)
    assert client.post(url, headers=dm, json={"name": "tokens.save", "args": {"token": {"id": rock["id"], "elevation": -1}}}).status_code == 400
    # Players: elevations and walls of the tiles they know
    _command(api, saga_id, dm, town["id"], "fog.set", enabled=True)
    _command(api, saga_id, dm, town["id"], "fog.paint", group_ids=[g["players"]], state="2", tiles=[[0, 0]])
    seen = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", ana)
    assert seen["elevation"] == {} and seen["walls"] == ["0,0,2"]
    # Resizing drops what's off the grid
    _command(api, saga_id, dm, town["id"], "grid.set", changes={"cols": 2, "rows": 2})
    data = api.ok("GET", f"/api/sagas/{saga_id}/locations/{town['id']}/map", dm)
    assert data["elevation"] == {"1,1": 10} and data["walls"] == ["0,0,2"]


# -- alliances -----------------------------------------------------------------------------------------------------------


def test_group_alliances(api, client, root):
    saga_id, dm = api.saga(root)
    url = f"/api/sagas/{saga_id}/character-groups"
    party = api.ok("POST", url, dm, json={"name": "Party", "player_party": True})
    goblins = api.ok("POST", url, dm, json={"name": "Goblins"})
    court = api.ok("POST", url, dm, json={"name": "Court"})
    others = api.ok("POST", url, dm, json={"name": "Others", "player_party": True})
    mine = {str(x["id"]) for x in (party, goblins, court, others)}  # (the Saga's starting groups aside)
    groups = {x["name"]: {**x, "alliances": {k: v for k, v in x["alliances"].items() if k in mine}} for x in api.ok("GET", url, dm)}
    # Defaults: player parties are enemies of the other groups and allies of each other; the rest neutral
    assert groups["Party"]["alliances"] == {str(goblins["id"]): "enemy", str(court["id"]): "enemy", str(others["id"]): "ally"}
    assert groups["Goblins"]["alliances"] == {str(party["id"]): "enemy", str(others["id"]): "enemy"}
    # The DM sets them: allies, enemies, neutral (none)
    api.ok("PATCH", f"{url}/{court['id']}", dm, json={"alliances": {str(party["id"]): "ally", str(goblins["id"]): "enemy"}})
    api.ok("PATCH", f"{url}/{goblins['id']}", dm, json={"alliances": {str(others["id"]): "neutral"}})
    groups = {x["name"]: {**x, "alliances": {k: v for k, v in x["alliances"].items() if k in mine}} for x in api.ok("GET", url, dm)}
    assert groups["Court"]["alliances"] == {str(party["id"]): "ally", str(goblins["id"]): "enemy", str(others["id"]): "enemy"}
    assert str(others["id"]) not in groups["Goblins"]["alliances"]
    for bad in ({str(court["id"]): "friend"}, {"9999": "ally"}, {str(goblins["id"]): "ally"}):
        assert client.patch(f"{url}/{goblins['id']}", headers=dm, json={"alliances": bad}).status_code == 400, bad
    # A group made a player party later: its defaults with the groups it has none with
    api.ok("PATCH", f"{url}/{goblins['id']}", dm, json={"player_party": True})
    assert {x["name"]: x for x in api.ok("GET", url, dm)}["Goblins"]["alliances"][str(others["id"])] == "ally"
    # Deleting a group drops its alliances
    api.ok("DELETE", f"{url}/{court['id']}", dm)
    assert str(court["id"]) not in {x["name"]: x for x in api.ok("GET", url, dm)}["Party"]["alliances"]


def test_moves_checked_by_the_rules(api, client, root):
    saga_id, dm, (ana_id, ana), _, _, g, town = _setup(api, root)
    shared = {"groups": [g["players"]], "members": []}
    everyone = {"groups": [g["players"], g["viewers"]], "members": []}
    hero = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={
        "kind": "character", "type": "pc", "visibility": shared, "attributes": {"name": "Thorin", "controllers": [ana_id]}})
    orc = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={"kind": "character", "type": "npc", "visibility": shared,
                                                                      "attributes": {"name": "Orc"}})
    party = api.ok("POST", f"/api/sagas/{saga_id}/character-groups", dm, json={"name": "Party", "player_party": True,
                                                                               "members": [{"resource_id": hero["id"]}]})
    api.ok("POST", f"/api/sagas/{saga_id}/character-groups", dm, json={"name": "Orcs", "members": [{"resource_id": orc["id"]}]})
    for token in ({"kind": "character", "ref": hero["id"], "tile": [0, 0], "visibility": everyone, "move_by": "owners"},
                  {"kind": "character", "ref": orc["id"], "tile": [1, 0], "visibility": everyone}):
        _command(api, saga_id, dm, town["id"], "tokens.save", token=token)
    stage_id, set_id = _map_set(api, saga_id, dm)
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/actors", dm, json={"resource_ids": [town["id"]]})
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    ids = {t["name"]: t["id"] for t in _tokens(api, saga_id, dm, town)}
    live = {t["name"]: t for s in api.ok("GET", f"/api/sagas/{saga_id}/live", ana)["stage"]["sets"] if s["type"] == "world_map"
            for t in s["content"]["map"]["tokens"]}
    assert live["Thorin"]["enemies"] == [ids["Orc"]] and "enemies" not in live["Orc"]  # what they may plan with
    # Plan 64: each token's group colour (the minimap's dots)
    orcs = next(g for g in api.ok("GET", f"/api/sagas/{saga_id}/character-groups", dm) if g["name"] == "Orcs")
    assert live["Orc"]["group_color"] == orcs["color"][:7] and live["Thorin"]["group_color"] is not None
    # A token they can't tell ("?"): no group colour
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{orc['id']}", dm, json={"visibility": {"groups": [], "members": []}})
    hidden = [t for s in api.ok("GET", f"/api/sagas/{saga_id}/live", ana)["stage"]["sets"] if s["type"] == "world_map"
              for t in s["content"]["map"]["tokens"] if t["name"] is None]
    assert hidden and all(t["group_color"] is None for t in hidden)
    move = lambda path, **flags: client.post(f"/api/sagas/{saga_id}/sets/{set_id}/act", headers=ana,  # noqa: E731
                                             json={"name": "token.move", "args": {"id": ids["Thorin"], "path": path, **flags}})
    response = move([[1, 0], [2, 0]])
    assert response.status_code == 400 and "creature" in response.json()["detail"]
    assert move([[1, 0], [2, 0]], ignore_tokens=True).status_code == 200  # the planner's toggle, checked the same
    _command(api, saga_id, dm, town["id"], "walls.paint", edges=[[2, 0, 2]], on=True)
    assert move([[2, 1]]).status_code == 400
    assert move([[2, 1]], mode="fly").status_code == 400  # flying isn't allowed by these rules
    del party
