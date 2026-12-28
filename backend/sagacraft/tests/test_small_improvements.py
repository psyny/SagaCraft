"""Plan 34: the Actors Scene's margins, card sizes and card styles (evidence, sheets), and who is told an action ran."""
from set_types.actors_scene import ActorsScene
from tests.test_actions import _setup
from tests.test_encounters import _combat, _content, _tab
from tests.test_stages import _command, _live


def test_tab_margins_sizes_and_the_old_distance_to_top():
    scene = ActorsScene()
    old = scene.normalize({"tabs": [{"id": 1, "name": "A", "top": 16}, {"id": 2, "name": "B", "top": 30}]})
    a, b = old["tabs"]
    # The old default distance to top (16) becomes the new top margin's default; a value the DM chose stays
    assert (a["margin_top"], b["margin_top"], a["margin_sides"], a["card_size"], a["current_size"]) == (50, 30, 50, 100, 170)
    assert "top" not in a and a["evidence_card_style"] == a["card_style"] == "face"  # evidence: as the default
    again = scene.normalize(old)
    assert again["tabs"][1]["margin_top"] == 30


def test_card_styles_are_the_tabs():
    """Plan 36: a scene's card styles (before) become each of its tabs'; a tab's own stay."""
    scene = ActorsScene()
    old = scene.normalize({"card_style": "full", "evidence_card_style": "informative",
                           "tabs": [{"id": 1, "name": "A"}, {"id": 2, "name": "B", "card_style": "none"}]})
    a, b = old["tabs"]
    assert (a["card_style"], a["evidence_card_style"]) == ("full", "informative")
    assert (b["card_style"], b["evidence_card_style"]) == ("none", "informative")
    assert "card_style" not in old and "evidence_card_style" not in old
    assert scene.normalize(old) == old
    # Before plan 34 (no evidence style): the evidence card as the tab's default
    older = scene.normalize({"card_style": "full", "tabs": [{"id": 1, "name": "A"}]})
    assert older["tabs"][0]["evidence_card_style"] == "full"


def test_scene_settings_and_evidence_card(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    # Tab settings: margins, card size and the current turn's, kept within their limits
    _command(api, saga_id, dm, set_id, "tab.set", tab_id=combat, changes={
        "shape": "bar", "margin_top": 20, "margin_sides": 900, "card_size": 10, "current_size": 250})
    tab = _tab(_content(api, saga_id, dm, stage_id), "Combat")
    assert (tab["margin_top"], tab["margin_sides"], tab["card_size"], tab["current_size"]) == (20, 600, 50, 250)
    # Default and evidence card styles, per tab: the card ones and the sheets
    url = f"/api/sagas/{saga_id}/sets/{set_id}/command"
    bad = {"name": "tab.set", "args": {"tab_id": combat, "changes": {"evidence_card_style": "poster"}}}
    assert client.post(url, headers=dm, json=bad).status_code == 400
    # The scene has no styles of its own any more
    patch = client.patch(f"/api/sagas/{saga_id}/sets/{set_id}", headers=dm, json={"config": {"card_style": "full"}})
    assert patch.status_code == 400
    _command(api, saga_id, dm, set_id, "tab.set", tab_id=combat, changes={"card_style": "full", "evidence_card_style": "informative"})
    content = _content(api, saga_id, dm, stage_id)
    tab = _tab(content, "Combat")
    assert (tab["card_style"], tab["evidence_card_style"]) == ("full", "informative")
    assert content["tab"]["card_style"] == "full" and {c["style"] for c in content["cards"]} == {"full"}
    # The DM's other tabs draw in face: each card carries that look too (Build shows any tab); no sheet yet
    assert all(set(c["looks"]) == {"face"} for c in content["cards"])
    _command(api, saga_id, dm, set_id, "turn", action="start")
    content = _content(api, saga_id, dm, stage_id)
    drawn = [c for c in content["cards"] if "informative" in c.get("looks", {})]
    assert [c["id"] for c in drawn] == [cards["Goblin 1"]]
    evidence = drawn[0]["looks"]["informative"]
    assert evidence["style"] == "informative" and evidence["sheet"]["name"] == "Goblin 1"  # an instance: its number
    # Players get only their tab's: the card in evidence's look, nothing else
    _command(api, saga_id, dm, set_id, "cards.show_all", shown=True, tab_id=combat)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    theirs = _live(api, saga_id, ana)["sets"][0]["content"]
    assert theirs["tab"]["evidence_card_style"] == "informative" and len(theirs["cards"]) > 1
    looks = {c["id"]: set(c.get("looks", {})) for c in theirs["cards"]}
    assert looks.pop(cards["Goblin 1"]) == {"informative"} and not any(looks.values())
    # A sheet as the default style: every card carries its sheet
    _command(api, saga_id, dm, set_id, "tab.set", tab_id=combat, changes={"card_style": "informative"})
    content = _content(api, saga_id, dm, stage_id)
    assert all(c["style"] == "informative" and c["sheet"]["informative"] is not None and c["sheet"]["look"] for c in content["cards"])
    # A new tab draws its cards as the active one does
    _command(api, saga_id, dm, set_id, "tab.add", name="Aftermath")
    new = _tab(_content(api, saga_id, dm, stage_id), "Aftermath")
    assert (new["card_style"], new["evidence_card_style"]) == ("informative", "informative")


def test_who_is_told_an_action_ran(api, client, root):
    saga_id, dm, (ana_id, ana), (bob_id, bob), vic, thorin, bram, rope = _setup(api, root)
    command = f"/api/sagas/{saga_id}/template/command"
    post = lambda cmd, **args: client.post(command, headers=dm, json={"name": cmd, "args": args})  # noqa: E731
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}/actions"
    assert post("action.update", key="short_rest", changes={"notify": "loud"}).status_code == 400
    sent: list[dict] = []
    import services.realtime as realtime

    async def direct(saga, messages):
        sent.append(messages)

    original, realtime.hub.direct = realtime.hub.direct, direct
    try:
        # Who ran it (the default): the DM is told, with everything; nobody else
        result = api.ok("POST", f"{url}/short_rest", ana)
        assert not result["secret"] and result["changes"]
        assert len(sent) == 1 and len(sent[0]) == 1
        (notice,) = sent[0].values()
        assert (notice["type"], notice["by"], notice["action"], notice["on"]) == ("action_notice", "Ana", "Short rest", "Thorin")
        assert {c["variable"] for c in notice["changes"]} == {"Hit dice", "HP"}
        # Only the DM: Ana isn't told the result
        assert post("action.update", key="long_rest", changes={"notify": "dm"}).status_code == 200
        result = api.ok("POST", f"{url}/long_rest", ana)
        assert result["secret"] and result["changes"] == [] and result["rolls"] == []
        assert len(sent[1]) == 1
        # Everyone: each member told what they may see (Bob doesn't see Thorin, the owners' character)
        assert post("action.update", key="long_rest", changes={"notify": "all"}).status_code == 200
        api.ok("POST", f"{url}/long_rest", ana)
        told = sent[2]
        assert len(told) == 3  # the DM, Bob and the viewer (not Ana, who ran it)
        bobs = told[bob_id]
        assert bobs["on"] is None and bobs["changes"] == []
    finally:
        realtime.hub.direct = original


def test_an_action_on_a_character_focuses_maps_auto_camera(api, client, root):
    """Plan 67: after an action runs on a character, every screen that sees it is told its id (not for items)."""
    saga_id, dm, (ana_id, ana), (bob_id, bob), vic, thorin, bram, rope = _setup(api, root)
    import services.realtime as realtime
    from services.realtime import _seeing_targets

    focused: list[tuple[int, int]] = []

    async def action_focus(saga, resource_id):
        focused.append((saga, resource_id))

    original, realtime.hub.action_focus = realtime.hub.action_focus, action_focus
    try:
        api.ok("POST", f"/api/sagas/{saga_id}/resources/{thorin['id']}/actions/short_rest", ana)
    finally:
        realtime.hub.action_focus = original
    assert focused == [(saga_id, thorin["id"])]
    assert ana_id in _seeing_targets(saga_id, [ana_id, bob_id], thorin["id"])
    assert bob_id not in _seeing_targets(saga_id, [ana_id, bob_id], thorin["id"])  # Bob doesn't see Thorin


def test_scatter_layout_seed_and_float(api, root):
    # Plan 114: the Scatter layout with its seed, and the float's distance and speed, kept within their limits
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    tab = _tab(_content(api, saga_id, dm, stage_id), "Combat")
    assert (tab["seed"], tab["float_distance"], tab["float_speed"]) == (1234, 0, 30)
    _command(api, saga_id, dm, set_id, "tab.set", tab_id=combat, changes={
        "shape": "scatter", "seed": 77, "float_distance": 500, "float_speed": 45})
    tab = _tab(_content(api, saga_id, dm, stage_id), "Combat")
    assert (tab["shape"], tab["seed"], tab["float_distance"], tab["float_speed"]) == ("scatter", 77, 60, 45)
    # Players get them too (their cards spread and drift the same way)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    seen = _live(api, saga_id, ana)["sets"][0]["content"]["tab"]
    assert (seen["shape"], seen["seed"], seen["float_distance"], seen["float_speed"]) == ("scatter", 77, 60, 45)
    # A tab from before has none: the defaults
    old = ActorsScene().normalize({"tabs": [{"id": 1, "name": "A"}]})["tabs"][0]
    assert (old["seed"], old["float_distance"], old["float_speed"]) == (1234, 0, 30)
