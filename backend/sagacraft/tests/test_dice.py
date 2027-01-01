"""Plan 23: dice rules, the Dice roller Set (tray, the DM's pick, rolls), Saga template defaults."""
import pytest

from domain import dice
from tests.test_stages import _live


def test_reading_rolls():
    t = lambda read, x=0, mod=0: {"read": read, "x": x, "modifier": mod}
    assert dice.read_result(t("sum", mod=3), [2, 5]) == 10
    assert dice.read_result(t("highest"), [4, 17]) == 17 and dice.read_result(t("lowest"), [4, 17]) == 4
    assert dice.read_result(t("sum_above", 4), [3, 5, 6]) == 11 and dice.counted("sum_above", 4, [3, 5, 6]) == [False, True, True]
    assert dice.read_result(t("sum_below", 4), [3, 5, 1]) == 4
    assert dice.counted("highest", 0, [9, 9]) == [True, False]  # one die counts
    cleaned = dice.clean_roll_types([{"name": " Ability ", "dice": [{"count": 4, "sides": 6}], "read": "sum_above", "x": 2, "modifier": -1}])
    assert cleaned[0] == {"id": "r1", "name": "Ability", "dice": [{"count": 4, "sides": 6}], "read": "sum_above", "x": 2, "modifier": -1}
    assert dice.label(cleaned[0]) == "4d6 (above 2) -1"
    for bad in ([{"name": "", "dice": [{"sides": 6}]}], [{"name": "X", "dice": [{"sides": 7}]}], [{"name": "X", "dice": []}],
                [{"name": "X", "dice": [{"count": 13, "sides": 6}]}], [{"name": "X", "dice": [{"sides": 6}], "read": "average"}],
                [{"id": "a", "name": "X", "dice": [{"sides": 6}]}, {"id": "a", "name": "Y", "dice": [{"sides": 6}]}]):
        with pytest.raises(dice.DiceError):
            dice.clean_roll_types(bad)
    assert all(1 <= dice.roll_value(100) <= 100 for _ in range(50))
    coin = dice.clean_roll_types([{"name": "Coin", "dice": [{"sides": 2}]}])  # a d2: a coin
    assert coin[0]["dice"] == [{"count": 1, "sides": 2}] and {dice.roll_value(2) for _ in range(60)} == {1, 2}


def _setup(api, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    _, bob = api.member(saga_id, dm, "bob")
    _, vic = api.member(saga_id, dm, "vic", role="viewer")
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Rolls"})
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage['id']}/sets", dm, json={"type": "dice"})
    return saga_id, dm, (ana_id, ana), bob, vic, stage["id"], stage["sets"][0]["id"]


def test_the_dice_tray(api, client, root):
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    act = f"/api/sagas/{saga_id}/sets/{set_id}/act"
    post = lambda who, name, **args: client.post(act, headers=who, json={"name": name, "args": args})
    content = api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["sets"][0]["content"]
    ids = [r["id"] for r in content["roll_types"]]
    assert ids[:3] == ["d20", "advantage", "disadvantage"] and content["roll_types"][1]["label"] == "2d20 (highest)"  # DnD Lite's
    # Not live: players can't act yet; the DM can (rehearsing)
    assert post(ana, "tray.add", type_id="d20").status_code == 404
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "advantage"}})
    api.ok("POST", act, bob, json={"name": "tray.add", "args": {"type_id": "2d6"}})
    assert post(vic, "tray.add", type_id="d20").status_code == 403
    # Each member's tray is their own: players get only theirs, the DM everyone's
    mine = _live(api, saga_id, ana)["sets"][0]["content"]
    assert [d["sides"] for d in mine["tray"]] == [20, 20] and mine["tray"][0]["member"] == "Ana" and mine["can_roll"] is True
    assert [d["sides"] for d in _live(api, saga_id, dm)["sets"][0]["content"]["tray"]] == [20, 20, 6, 6]
    assert _live(api, saga_id, vic)["sets"][0]["content"]["tray"] == []
    bobs = _live(api, saga_id, dm)["sets"][0]["content"]["tray"][2]["group"]
    assert post(ana, "tray.remove", group=bobs).status_code == 403
    assert post(ana, "clear.all").status_code == 403
    # The DM's pick: honoured, never shown to players
    first = mine["tray"][0]["id"]
    assert post(ana, "tray.force", die_id=first, value=20).status_code == 403
    assert post(dm, "tray.force", die_id=first, value=21).status_code == 400
    api.ok("POST", act, dm, json={"name": "tray.force", "args": {"die_id": first, "value": 20}})
    assert "forced" not in _live(api, saga_id, ana)["sets"][0]["content"]["tray"][0]
    assert _live(api, saga_id, dm)["sets"][0]["content"]["tray"][0]["forced"] == 20
    # Roll: yours only; values, results per roll type; a row that stays
    api.ok("POST", act, ana, json={"name": "roll", "args": {}})
    content = _live(api, saga_id, bob)["sets"][0]["content"]
    assert [d["sides"] for d in content["tray"]] == [6, 6]  # Bob's still waiting
    [roll] = content["rolls"]
    assert roll["by"] == "Ana" and roll["member_id"] == ana_id and roll["color"].startswith("#") and isinstance(roll["seed"], int)
    [advantage] = roll["groups"]
    assert advantage["result"] == 20 and advantage["dice"][0]["value"] == 20
    assert "forced" not in str(content)
    assert post(ana, "roll").status_code == 400  # nothing to roll
    api.ok("POST", act, bob, json={"name": "roll", "args": {}})
    two_d6 = _live(api, saga_id, ana)["sets"][0]["content"]["rolls"][1]["groups"][0]
    assert two_d6["result"] == sum(d["value"] for d in two_d6["dice"]) and all(1 <= d["value"] <= 6 for d in two_d6["dice"])
    # The same roll added again joins its group (3 × d12 is one sum); taking one back
    for _ in range(3):
        api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d12"}})
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "advantage"}})
    api.ok("POST", act, ana, json={"name": "tray.take", "args": {"type_id": "advantage"}})
    api.ok("POST", act, ana, json={"name": "tray.take", "args": {"type_id": "d12"}})
    assert [d["sides"] for d in _live(api, saga_id, ana)["sets"][0]["content"]["tray"]] == [12, 12]
    assert post(ana, "tray.take", type_id="d4").status_code == 400
    api.ok("POST", act, ana, json={"name": "roll", "args": {}})
    rolls = _live(api, saga_id, ana)["sets"][0]["content"]["rolls"]
    assert len(rolls) == 3 and rolls[2]["groups"][0]["name"] == "d12 ×2"
    # Clear: your row (your rolls and waiting dice); clear all: the DM
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d4"}})
    api.ok("POST", act, ana, json={"name": "clear", "args": {}})
    content = _live(api, saga_id, ana)["sets"][0]["content"]
    assert [r["by"] for r in content["rolls"]] == ["Bob"] and content["tray"] == []
    # The DM hides the rolled dice for everyone (the results stay); a new roll shows them again
    assert post(ana, "rolls.hide", hidden=True).status_code == 403
    api.ok("POST", act, dm, json={"name": "rolls.hide", "args": {"hidden": True}})
    hidden = _live(api, saga_id, ana)["sets"][0]["content"]
    assert hidden["rolled_hidden"] is True and len(hidden["rolls"]) == 1
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d4"}})
    api.ok("POST", act, ana, json={"name": "roll", "args": {}})
    assert _live(api, saga_id, ana)["sets"][0]["content"]["rolled_hidden"] is False
    api.ok("POST", act, dm, json={"name": "clear.all", "args": {}})
    assert _live(api, saga_id, bob)["sets"][0]["content"]["rolls"] == []
    # Who can roll: some groups and members (the DM always can)
    set_url = f"/api/sagas/{saga_id}/sets/{set_id}"
    api.ok("PATCH", set_url, dm, json={"config": {"rollers": {"groups": [], "members": [ana_id]}}})
    assert _live(api, saga_id, bob)["sets"][0]["content"]["can_roll"] is False
    assert "rollers" not in _live(api, saga_id, bob)["sets"][0]["content"]
    assert post(bob, "tray.add", type_id="d20").status_code == 403
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d20"}})
    api.ok("POST", act, dm, json={"name": "tray.add", "args": {"type_id": "d20"}})
    assert client.patch(set_url, headers=dm, json={"config": {"rollers": {"groups": ["players"]}}}).status_code == 400
    api.ok("PATCH", set_url, dm, json={"config": {"rollers": None}})
    # Kept rolls: at most 12 on the Set, the oldest go
    for _ in range(13):
        api.ok("POST", act, bob, json={"name": "tray.add", "args": {"type_id": "d4"}})
        api.ok("POST", act, bob, json={"name": "roll", "args": {}})
    assert len(_live(api, saga_id, bob)["sets"][0]["content"]["rolls"]) == 12
    assert client.patch(f"/api/sagas/{saga_id}/sets/{set_id}", headers=dm, json={"config": {"tray_edge": "middle"}}).status_code == 400
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{set_id}", dm, json={"config": {"tray_edge": "left"}})
    assert _live(api, saga_id, ana)["sets"][0]["content"]["tray_edge"] == "left"
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{set_id}", dm, json={"config": {"speed": 5.5, "dice_size": 1.4}})
    shown = _live(api, saga_id, ana)["sets"][0]["content"]
    assert (shown["speed"], shown["dice_size"]) == (5.5, 1.4)
    # Plan 147: dice land by their character's card, unless the DM turns it off
    assert shown["over_character"] is True
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{set_id}", dm, json={"config": {"over_character": False}})
    assert _live(api, saga_id, ana)["sets"][0]["content"]["over_character"] is False
    for bad in ({"speed": 0.2}, {"speed": 9}, {"dice_size": 3}, {"over_character": "yes"}):
        assert client.patch(f"/api/sagas/{saga_id}/sets/{set_id}", headers=dm, json={"config": bad}).status_code == 400
    # The DM changes the roll types (checked); the template's default changes too
    set_url = f"/api/sagas/{saga_id}/sets/{set_id}"
    api.ok("PATCH", set_url, dm, json={"config": {"roll_types": [{"id": "hit", "name": "Hit", "dice": [{"count": 1, "sides": 20}], "modifier": 5}]}})
    assert [r["label"] for r in _live(api, saga_id, ana)["sets"][0]["content"]["roll_types"]] == ["1d20 +5"]
    assert client.patch(set_url, headers=dm, json={"config": {"roll_types": [{"name": "Bad", "dice": [{"sides": 3}]}]}}).status_code == 400
    command = f"/api/sagas/{saga_id}/template/command"
    api.ok("POST", command, dm, json={"name": "starting.set", "args": {"changes": {"dice_rolls": [
        {"id": "fate", "name": "Fate", "dice": [{"count": 4, "sides": 6}]}]}}})
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/sets", dm, json={"type": "dice"})
    newest = next(s for s in stage["sets"] if s["id"] not in (set_id,) and s["type"] == "dice")
    assert [r["id"] for r in newest["content"]["roll_types"]] == ["fate"]


def test_members_carry_their_dice_style(api, client, root):
    saga_id, dm, (ana_id, ana), *_ = _setup(api, root)
    api.ok("PATCH", f"/api/sagas/{saga_id}/me", ana, json={"die_style": "ember"})
    members = api.ok("GET", f"/api/sagas/{saga_id}", dm)["members"]
    assert next(m for m in members if m["id"] == ana_id)["die_style"] == "ember"
    assert client.patch(f"/api/sagas/{saga_id}/me", headers=ana, json={"die_style": "glitter"}).status_code == 400
    for style in ("marble", "granite", "agate", "hex", "glass", "gnomish", "jelly", "cosmic", "bone", "metal_matte", "metal_satin",
                  "metal_polished", "metal_hammered", "metal_rusted", "carbon", "amber", "crystal", "charoite", "iridescent", "hellish",
                  "aristocrat", "guild", "fire"):
        api.ok("PATCH", f"/api/sagas/{saga_id}/me", ana, json={"die_style": style})
    for gone in ("cobble", "sanded_glass"):  # taken out (plan 32)
        assert client.patch(f"/api/sagas/{saga_id}/me", headers=ana, json={"die_style": gone}).status_code == 400


def test_members_set_how_dice_draw_on_their_screen(api, client, root):
    """Plan 33: no animations, simple dice; each member's own (others keep theirs), off at first."""
    saga_id, dm, (ana_id, ana), *_ = _setup(api, root)
    me = api.ok("GET", f"/api/sagas/{saga_id}", ana)["me"]
    assert me["dice_still"] is False and me["dice_simple"] is False
    me = api.ok("PATCH", f"/api/sagas/{saga_id}/me", ana, json={"dice_still": True, "dice_simple": True})["me"]
    assert me["dice_still"] is True and me["dice_simple"] is True
    assert api.ok("GET", f"/api/sagas/{saga_id}", dm)["me"]["dice_still"] is False  # the DM's own stay
    assert client.patch(f"/api/sagas/{saga_id}/me", headers=ana, json={"dice_still": "yes"}).status_code == 400


def test_calling_off_a_roll(api, client, root):
    """Plan 63: the tray's Call off: your waiting dice back out, your rolls (and the others' dice) stay."""
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    act = f"/api/sagas/{saga_id}/sets/{set_id}/act"
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d20"}})
    api.ok("POST", act, ana, json={"name": "roll", "args": {}})
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d20"}})
    api.ok("POST", act, bob, json={"name": "tray.add", "args": {"type_id": "d4"}})
    api.ok("POST", act, ana, json={"name": "tray.clear", "args": {}})
    content = _live(api, saga_id, dm)["sets"][0]["content"]
    assert [d["sides"] for d in content["tray"]] == [4]  # bob's
    assert len(content["rolls"]) == 1  # ana's roll stays


def _party(api, saga_id, dm, ana_id, bob_id):
    """Thorin (Ana's) and Lia (Bob's) in a party, a goblin outside it."""
    make = lambda kind, name, **more: api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={  # noqa: E731
        "kind": "character", "type": kind, "attributes": {"name": name, "hp": {"current": 9, "max": 20}, **more}})["id"]
    thorin = make("pc", "Thorin", initiative=3, controllers=[ana_id])
    lia = make("pc", "Lia", initiative=-1, controllers=[bob_id])
    goblin = make("npc", "Goblin", initiative=2)
    group = api.ok("POST", f"/api/sagas/{saga_id}/character-groups", dm, json={
        "name": "Heroes", "members": [{"resource_id": thorin}, {"resource_id": lia}]})
    return thorin, lia, goblin, group["id"]


def test_dice_added_in_a_row_come_in_one_request(api, client, root):
    """Plan 111: the dice a member added in a row reach the server together, in order; the same roll type's join one
    group; one that can't be added refuses them all."""
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    act = f"/api/sagas/{saga_id}/sets/{set_id}/act"
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    add = lambda *ids: client.post(act, headers=ana, json={"name": "tray.add", "args": {"type_ids": list(ids)}})  # noqa: E731
    assert add("d20", "advantage", "d20").status_code == 200
    tray = _live(api, saga_id, ana)["sets"][0]["content"]["tray"]
    assert [d["type_id"] for d in tray] == ["d20", "advantage", "advantage", "d20"]
    assert tray[0]["group"] == tray[3]["group"] != tray[1]["group"]
    assert add("d20", "no-such-roll").status_code == 400 and add().status_code == 400
    assert add(*["d20"] * 27).status_code == 400  # 4 waiting: 27 more is over 30
    assert len(_live(api, saga_id, ana)["sets"][0]["content"]["tray"]) == 4
    assert add(*["d20"] * 26).status_code == 200


def test_roll_requests(api, client, root):
    """Plan 107: the DM asks characters for a roll; their players (or the DM for them) roll it, the bonus added; the
    DM's pick of what the dice land on is honoured and never sent to players."""
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    bob_id = next(m["id"] for m in api.ok("GET", f"/api/sagas/{saga_id}", dm)["members"] if m["display_name"] == "Bob")
    thorin, lia, goblin, heroes = _party(api, saga_id, dm, ana_id, bob_id)
    act, command = f"/api/sagas/{saga_id}/sets/{set_id}/act", f"/api/sagas/{saga_id}/sets/{set_id}/command"
    run = lambda who, name, **args: client.post(command, headers=who, json={"name": name, "args": args})  # noqa: E731
    roll = lambda who, prompt_id: client.post(act, headers=who, json={"name": "request.roll", "args": {"prompt_id": prompt_id}})  # noqa: E731
    seen = lambda who: _live(api, saga_id, who)["sets"][0]["content"]  # noqa: E731
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    # What the DM asks from: only theirs
    ask = seen(dm)["ask"]
    assert {"initiative", "hp"} <= {v["key"] for v in ask["variables"]}
    groups = {g["name"]: g for g in ask["groups"]}  # the Saga's player party (player characters join it) and ours
    assert set(groups) == {"Player Party", "Heroes"} and sorted(groups["Heroes"]["resource_ids"]) == sorted([thorin, lia])
    assert groups["Player Party"]["party"] is True and groups["Heroes"]["party"] is False
    assert {c["name"] for c in ask["characters"]} == {"Thorin", "Lia"}  # player characters and grouped ones
    assert "ask" not in seen(ana)
    # Checked: players don't ask; the roll, the bonus, who, the picked numbers
    assert run(ana, "request.create", type_id="d20", group_ids=[heroes]).status_code == 403
    for bad in ({"type_id": "d7", "group_ids": [heroes]}, {"type_id": "d20", "group_ids": [heroes], "variable": "name"},
                {"type_id": "d20"}, {"type_id": "d20", "resource_ids": [999999]}, {"type_id": "d20", "group_ids": [999999]},
                {"type_id": "d20", "group_ids": [heroes], "values": [21]}, {"type_id": "d20", "group_ids": [heroes], "values": [3, 4]}):
        assert run(dm, "request.create", **bad).status_code == 400, bad
    # A whole group, a bonus, every die landing on 17
    assert run(dm, "request.create", type_id="d20", variable="initiative", group_ids=[heroes], resource_ids=[thorin], values=[17]).status_code == 200
    [request] = seen(dm)["requests"]
    assert (request["label"], request["thing"], request["dice"], request["sides"]) == ("Initiative", "Initiative", "1d20", [20])
    assert [(p["name"], p["bonus"], p["forced"]) for p in request["prompts"]] == [("Thorin", 3, [17]), ("Lia", -1, [17])]
    # Each player gets their character's prompt only, without the DM's pick; viewers none
    [mine] = seen(ana)["requests"]
    [prompt] = mine["prompts"]
    assert (prompt["name"], prompt["bonus"], prompt["mine"]) == ("Thorin", 3, True) and "forced" not in str(seen(ana))
    assert seen(vic)["requests"] == []
    lias = seen(bob)["requests"][0]["prompts"][0]["id"]
    # The DM changes one prompt's pick; players can't
    assert client.post(act, headers=ana, json={"name": "request.force", "args": {"prompt_id": prompt["id"], "values": [20]}}).status_code == 400
    assert run(ana, "request.force", prompt_id=prompt["id"], values=[20]).status_code == 403
    assert run(dm, "request.force", prompt_id=lias, values=[25]).status_code == 400
    assert run(dm, "request.force", prompt_id=lias, values=[2]).status_code == 200
    # Rolling: yours only; paused, players wait
    assert roll(ana, lias).status_code == 403 and roll(vic, prompt["id"]).status_code == 403
    stage_url = f"/api/sagas/{saga_id}/stages/{stage_id}"
    api.ok("PATCH", stage_url, dm, json={"paused": True})
    assert roll(ana, prompt["id"]).status_code == 403
    api.ok("PATCH", stage_url, dm, json={"paused": False})
    assert roll(ana, prompt["id"]).status_code == 200
    content = seen(bob)
    [row] = content["rolls"]
    [group] = row["groups"]
    assert (row["by"], row["member_id"], group["type_id"], group["name"]) == ("Thorin", ana_id, "d20", "Initiative")
    assert group["dice"][0]["value"] == 17 and group["result"] == 20
    assert group["request"] == {"character": "Thorin", "thing": "Initiative", "natural": 17, "bonus": 3}
    assert "forced" not in str(content) and len(content["requests"][0]["prompts"]) == 1  # Lia's still waits
    assert roll(ana, prompt["id"]).status_code == 400  # made already
    # The DM rolls for Lia: Bob's row and dice, said so; the request is over
    assert roll(dm, lias).status_code == 200
    content = seen(ana)
    group = content["rolls"][1]["groups"][0]
    assert content["rolls"][1]["by"] == "Lia" and group["result"] == 1 and group["request"]["rolled_by"] == "The DM"
    assert content["requests"] == [] and seen(dm)["requests"] == []
    # The bonus is the character's effective value when the roll is made (a condition's modifier counts); a counter
    # adds its current value; a roll type's own reading and modifier stay
    url = f"/api/sagas/{saga_id}/template/command"
    tpl = api.ok("POST", url, dm, json={"name": "condition.add", "args": {"name": "Slowed"}})["template"]
    slowed = tpl["conditions"][-1]["key"]
    api.ok("POST", url, dm, json={"name": "condition.update", "args": {"key": slowed, "changes": {
        "modifiers": [{"variable": "initiative", "op": "add", "amount": -5}]}}})
    assert run(dm, "request.create", type_id="advantage", variable="initiative", resource_ids=[thorin], values=[4, 11], label=" Ambush! ").status_code == 200
    api.ok("POST", f"/api/sagas/{saga_id}/conditions/apply", dm, json={"targets": [["character", thorin]], "key": slowed})
    [request] = seen(ana)["requests"]
    assert request["label"] == "Ambush!" and request["prompts"][0]["bonus"] == -2
    assert roll(ana, request["prompts"][0]["id"]).status_code == 200
    group = seen(ana)["rolls"][-1]["groups"][0]
    assert [d["value"] for d in group["dice"]] == [4, 11] and [d["counted"] for d in group["dice"]] == [False, True]
    assert group["result"] == 9 and group["request"]["natural"] == 11 and group["request"]["bonus"] == -2
    assert run(dm, "request.create", type_id="d20", variable="hp", resource_ids=[lia, goblin]).status_code == 200
    [request] = seen(dm)["requests"]
    assert [(p["name"], p["bonus"], p["forced"]) for p in request["prompts"]] == [("Lia", 9, None), ("Goblin", 9, None)]
    # Dismissed: one prompt, then the whole request; no bonus: the roll's name
    assert run(ana, "request.dismiss", request_id=request["id"]).status_code == 403
    assert run(dm, "request.dismiss", prompt_id=request["prompts"][1]["id"]).status_code == 200
    assert [p["name"] for p in seen(dm)["requests"][0]["prompts"]] == ["Lia"]
    assert run(dm, "request.dismiss", request_id=request["id"]).status_code == 200
    assert seen(bob)["requests"] == [] and run(dm, "request.dismiss", request_id=request["id"]).status_code == 400
    assert run(dm, "request.create", type_id="2d6", resource_ids=[lia]).status_code == 200
    [request] = seen(bob)["requests"]
    assert (request["label"], request["thing"], request["prompts"][0]["bonus"]) == ("2d6", None, 0)
    assert roll(bob, request["prompts"][0]["id"]).status_code == 200
    group = seen(bob)["rolls"][-1]["groups"][0]
    assert group["result"] == sum(d["value"] for d in group["dice"]) and group["request"]["bonus"] == 0
    # Who rolls on the tray doesn't stop a prompt: the DM asked
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{set_id}", dm, json={"config": {"rollers": {"groups": [], "members": []}}})
    assert run(dm, "request.create", type_id="d20", resource_ids=[thorin]).status_code == 200
    assert roll(ana, seen(ana)["requests"][0]["prompts"][0]["id"]).status_code == 200


def test_the_spotlight(api, client, root):
    """Plans 107, 146: the DM says how the rolled dice are marked for everyone who sees the Set (the live link's
    screens too): off, names, ring or full. It stays, roll after roll."""
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    act = f"/api/sagas/{saga_id}/sets/{set_id}/act"
    light = lambda who, mode="full": client.post(act, headers=who, json={"name": "spotlight", "args": {"mode": mode}})  # noqa: E731
    seen = lambda who: _live(api, saga_id, who)["sets"][0]["content"]["spotlight"]  # noqa: E731
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    assert seen(ana) == "off"
    assert light(ana).status_code == 403 and light(vic).status_code == 403  # the DM's
    assert light(dm, "dim").status_code == 400 and light(dm, None).status_code == 400
    assert light(dm, "ring").status_code == 200  # before any roll: it waits for the dice
    assert seen(dm) == "ring" and seen(ana) == "ring" and seen(vic) == "ring"
    token = api.ok("PUT", f"/api/sagas/{saga_id}/live-link", dm, json={"on": True})["live_token"]
    assert client.get(f"/api/live/{token}").json()["stage"]["sets"][0]["content"]["spotlight"] == "ring"
    # A roll, a cleared row, the rolled dice hidden and shown: it stays as the DM set it
    api.ok("POST", act, ana, json={"name": "tray.add", "args": {"type_id": "d20"}})
    api.ok("POST", act, ana, json={"name": "roll", "args": {}})
    assert seen(bob) == "ring"
    api.ok("POST", act, dm, json={"name": "rolls.hide", "args": {"hidden": True}})
    api.ok("POST", act, dm, json={"name": "clear.all", "args": {}})
    assert seen(bob) == "ring"
    for mode in ("names", "full", "off"):
        assert light(dm, mode).status_code == 200 and seen(bob) == mode


def test_a_roll_is_a_characters(api, client, root):
    """Plan 120: members roll as one of the characters they control (kept on the member, the first by default); the
    roll is named after the character, its player beside it. The DM rolls as any character, or as themself."""
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    bob_id = next(m["id"] for m in api.ok("GET", f"/api/sagas/{saga_id}", dm)["members"] if m["display_name"] == "Bob")
    seen = lambda who: _live(api, saga_id, who)["sets"][0]["content"]  # noqa: E731
    act = lambda who, name, **args: client.post(f"/api/sagas/{saga_id}/sets/{set_id}/act", headers=who, json={"name": name, "args": args})  # noqa: E731
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    assert seen(ana)["roll_as"] == []  # no character yet: Ana rolls as herself
    thorin, lia, goblin, _ = _party(api, saga_id, dm, ana_id, bob_id)
    assert seen(ana)["roll_as"] == [{"id": thorin, "name": "Thorin"}] and seen(bob)["roll_as"] == [{"id": lia, "name": "Lia"}]
    assert seen(vic)["roll_as"] == [] and seen(dm)["roll_as"] == []  # the DM picks among the characters to ask
    # As her character: the row is Thorin's, thrown by Ana
    assert act(ana, "tray.add", type_id="d20").status_code == 200
    assert act(ana, "roll", **{"as": lia}).status_code == 403 and act(ana, "roll", **{"as": 999999}).status_code == 400
    assert act(ana, "roll", **{"as": thorin}).status_code == 200
    row = seen(bob)["rolls"][-1]
    assert (row["by"], row["player"], row["resource_id"], row["member_id"]) == ("Thorin", "Ana", thorin, ana_id)
    # As nobody: her own name
    assert act(ana, "tray.add", type_id="d20").status_code == 200 and act(ana, "roll").status_code == 200
    row = seen(bob)["rolls"][-1]
    assert (row["by"], row["player"]) == ("Ana", "Ana") and "resource_id" not in row
    # The DM: any character
    assert act(dm, "tray.add", type_id="d20").status_code == 200 and act(dm, "roll", **{"as": goblin}).status_code == 200
    assert seen(ana)["rolls"][-1]["by"] == "Goblin"
    # Plan 148: a character whose card on the Stage is hidden from players rolls for the DM only (and for its player)
    scene = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/sets", dm, json={"type": "actors_scene"})["sets"][-1]["id"]
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{scene}/actors", dm, json={"resource_ids": [goblin, thorin]})  # hidden at first
    by = lambda who: [r["by"] for r in seen(who)["rolls"]]  # noqa: E731
    assert by(dm) == ["Thorin", "Ana", "Goblin"] and by(bob) == ["Ana"] and by(ana) == ["Thorin", "Ana"]
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{scene}/command", dm, json={"name": "cards.show_all", "args": {"shown": True}})
    assert by(bob) == ["Thorin", "Ana", "Goblin"]
    # Control changes, the lists follow: Thorin goes to Bob; a deleted character leaves them
    players = next(a["key"] for a in api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)["kinds"]["character"]["types"]["pc"]["attributes"]
                   if a.get("controllers"))
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{thorin}", dm, json={"attributes": {players: [bob_id]}})
    assert seen(ana)["roll_as"] == [] and [c["name"] for c in seen(bob)["roll_as"]] == ["Thorin", "Lia"]
    api.ok("DELETE", f"/api/sagas/{saga_id}/resources/{thorin}", dm)
    assert [c["name"] for c in seen(bob)["roll_as"]] == ["Lia"]
