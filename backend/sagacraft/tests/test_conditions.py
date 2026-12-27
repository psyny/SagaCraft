"""Plan 76: conditions: the template's, applied on creatures, their effective values, the turn controls' cues and the
DM's review, actions' Conditions lines, actions on instances."""
from domain.template_parts import flat
import json

from tests.test_encounters import _combat, _content, _tab
from tests.test_stages import _command, _live


def _template(api, saga_id, dm, *conditions):
    """Add conditions to the Saga template: (name, changes) pairs. Returns their keys."""
    url = f"/api/sagas/{saga_id}/template/command"
    keys = []
    for name, changes in conditions:
        tpl = api.ok("POST", url, dm, json={"name": "condition.add", "args": {"name": name}})["template"]
        key = tpl["conditions"][-1]["key"]
        if changes:
            api.ok("POST", url, dm, json={"name": "condition.update", "args": {"key": key, "changes": changes}})
        keys.append(key)
    return keys


def _apply(api, saga_id, who, targets, key=None, **more):
    return api.ok("POST", f"/api/sagas/{saga_id}/conditions/apply", who, json={"targets": targets, "key": key, **more})


def _card(content, name):
    return next(c for c in content["cards"] if c.get("real_name", c["name"]) == name)


def _chips(card):
    found = [a for a in card["attributes"] if a["key"] == "@conditions"]
    return found[0]["value"]["chips"] if found else []


def _hp(api, saga_id, dm, stage_id, name):
    item = next(a for a in _card(_content(api, saga_id, dm, stage_id), name)["attributes"] if a["key"] == "hp")
    return item["current"], item["max"]


def test_template_conditions_are_checked(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    url = f"/api/sagas/{saga_id}/template/command"
    post = lambda cmd, **args: client.post(url, headers=dm, json={"name": cmd, "args": args})  # noqa: E731
    (key,) = _template(api, saga_id, dm, ("Weakened", {"levels": 3, "icon": "W", "modifiers": [
        {"variable": "hp", "op": "multiply", "amount": 0.5, "from_level": 2}]}))
    tpl = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]
    cond = tpl["conditions"][0]
    assert (cond["key"], cond["levels"], cond["unique"], cond["modifiers"][0]["op"]) == ("weakened", 3, "character", "multiply")
    for bad in ({"modifiers": [{"variable": "name", "op": "add", "amount": 1}]},  # not a number
                {"modifiers": [{"variable": "hp", "op": "double", "amount": 1}]},
                {"modifiers": [{"variable": "hp", "op": "add", "amount": 1, "from_level": 4}]},  # past its levels
                {"effects": [{"cue": "midnight", "do": "reminder", "text": "x"}]},
                {"effects": [{"cue": "on", "do": "reminder"}]},  # no text
                {"effects": [{"cue": "turn_start", "do": "action", "action": "party_long_rest"}]},  # on groups
                {"ends": [{"kind": "ask", "cue": "on"}]},
                {"color": "red"}, {"unique": "twice"}, {"wings": 2}):
        assert post("condition.update", key=key, changes=bad).status_code == 400, bad
    # An action that uses it can't lose it
    assert post("action.update", key="short_rest", changes={"conditions": [{"do": "apply", "condition": key, "target": "self"}]}).status_code == 200
    assert post("action.update", key="short_rest", changes={"conditions": [{"do": "apply", "condition": "nope", "target": "self"}]}).status_code == 400
    assert post("condition.delete", key=key).status_code == 400
    assert post("action.update", key="short_rest", changes={"conditions": []}).status_code == 200
    assert post("condition.delete", key=key).status_code == 200
    # The template's rounding
    assert post("info.set", changes={"rounding": "up"}).status_code == 200
    assert post("info.set", changes={"rounding": "sideways"}).status_code == 400
    assert api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)["rounding"] == "up"


def test_applied_conditions_change_values_and_show_by_viewer(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    content = _content(api, saga_id, dm, stage_id)
    thorin = _card(content, "Thorin")
    goblin = ["instance", cards["Goblin 1"]]
    assert thorin["creature"][0] == "character" and _card(content, "Goblin 1")["creature"] == goblin
    weak, slow, curse = _template(api, saga_id, dm,
                                  ("Weakened", {"levels": 3, "modifiers": [{"variable": "hp", "op": "multiply", "amount": 0.5, "from_level": 2}]}),
                                  ("Slowed", {"who": "dm", "modifiers": [{"variable": "initiative", "op": "add", "amount": -20}]}),
                                  ("Cursed", {"unique": "global", "description": "Cursed by {who}",
                                              "params": [{"name": "Who", "type": "text", "default": "a witch"}]}))
    result = _apply(api, saga_id, dm, [thorin["creature"]], weak)
    assert result["applied"] == ["Thorin"]
    assert _hp(api, saga_id, dm, stage_id, "Thorin") == (20, 20)  # level 1: nothing yet
    _apply(api, saga_id, dm, [thorin["creature"]], weak)  # again: a level more
    content = _content(api, saga_id, dm, stage_id)
    hp = next(a for a in _card(content, "Thorin")["attributes"] if a["key"] == "hp")
    assert (hp["current"], hp["max"]) == (10, 10)
    assert hp["mod"] == {"dir": "down", "text": "20 · Weakened ×½ → 10"}
    (chip,) = _chips(_card(content, "Thorin"))
    assert (chip["name"], chip["level"], chip["levels"]) == ("Weakened", 2, 3)
    # The base is kept: the editor's value didn't change
    assert api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin['resource_id']}", dm)["attributes"]["hp"] == {"current": 20, "max": 20}
    # A DM-only condition moves the turn order (effective values) but players never see it
    _apply(api, saga_id, dm, [goblin], slow)
    tab = _tab(_content(api, saga_id, dm, stage_id), "Combat")
    assert tab["card_ids"] == [cards["Thorin"], cards["Goblin 2"], cards["Goblin 1"]]  # 12, 5, then 18 - 20
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    live = _live(api, saga_id, ana)["sets"][0]["content"]
    assert "Slowed" not in json.dumps(live)
    assert [c["name"] for c in _chips(_card(live, "Thorin"))] == ["Weakened"]
    # Hidden: the DM's only
    _apply(api, saga_id, dm, [goblin], curse, hidden=True, params={"who": "the hag"})
    assert "Cursed" not in json.dumps(_live(api, saga_id, ana))
    dm_chips = {c["name"]: c for c in _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 1"))}
    assert dm_chips["Cursed"]["hidden"] and dm_chips["Cursed"]["description"] == "Cursed by the hag"
    # Globally unique: put on another, it leaves the first
    moved = _apply(api, saga_id, dm, [thorin["creature"]], curse)
    assert moved["moved"] == ["Goblin 1"]
    assert "Cursed" not in [c["name"] for c in _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 1"))]
    # Players can't apply
    assert client.post(f"/api/sagas/{saga_id}/conditions/apply", headers=ana, json={"targets": [goblin], "key": weak}).status_code == 403


def test_per_source_ad_hoc_and_the_chips_controls(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    g1, g2 = ["instance", cards["Goblin 1"]], ["instance", cards["Goblin 2"]]
    thorin = _card(_content(api, saga_id, dm, stage_id), "Thorin")["creature"]
    (marked,) = _template(api, saga_id, dm, ("Marked", {"unique": "source", "ends": [{"kind": "rounds", "n": 3}]}))
    _apply(api, saga_id, dm, [g1], marked, source=thorin)
    moved = _apply(api, saga_id, dm, [g2], marked, source=thorin)  # Thorin marks one at a time
    assert moved["moved"] == ["Goblin 1"]
    _apply(api, saga_id, dm, [g1], marked, source=g2)  # another source: its own
    chips = lambda name: _chips(_card(_content(api, saga_id, dm, stage_id), name))  # noqa: E731
    (chip,) = chips("Goblin 1")
    assert (chip["source"], chip["rounds"]) == ("Goblin 2", 3)
    url = f"/api/sagas/{saga_id}/conditions"
    api.ok("POST", f"{url}/change", dm, json={"creature": g1, "id": chip["id"], "changes": {"time": -1, "note": "glowing"}})
    (chip,) = chips("Goblin 1")
    assert (chip["rounds"], chip["note"]) == (2, "glowing")
    assert client.post(f"{url}/change", headers=dm, json={"creature": g1, "id": chip["id"], "changes": {"colour": 1}}).status_code == 400
    api.ok("POST", f"{url}/remove", dm, json={"creature": g1, "id": chip["id"]})
    assert chips("Goblin 1") == []
    assert client.post(f"{url}/remove", headers=dm, json={"creature": g1, "id": chip["id"]}).status_code == 404
    # Ad-hoc: a name only; its menu puts it in the template
    assert client.post(f"{url}/apply", headers=dm, json={"targets": [g1]}).status_code == 400
    _apply(api, saga_id, dm, [g1], name="Covered in honey", rounds=2)
    (chip,) = chips("Goblin 1")
    assert chip["ad_hoc"] and chip["rounds"] == 2
    added = api.ok("POST", f"{url}/to-template", dm, json={"creature": g1, "id": chip["id"]})
    assert added["key"] == "covered_in_honey"
    assert not chips("Goblin 1")[0]["ad_hoc"]
    # Another Saga's creature isn't found
    other_saga, other_dm = api.saga(root, "Other", "dm2")
    assert client.post(f"/api/sagas/{other_saga}/conditions/apply", headers=other_dm, json={"targets": [g1], "name": "x"}).status_code == 404


def test_turns_fire_cues_into_moments_the_dm_reviews(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    g1 = ["instance", cards["Goblin 1"]]
    burn, = _template(api, saga_id, dm, ("Burning", {
        "effects": [{"cue": "turn_start", "do": "change", "variable": "hp", "how": "remove", "amount": 2},
                    {"cue": "turn_end", "do": "reminder", "text": "Put it out: DC {dc}"}],
        "params": [{"name": "DC", "type": "number", "default": 12}],
        "ends": [{"kind": "turns", "n": 2}, {"kind": "ask", "cue": "round_end", "text": "Still burning?"}]}))
    _apply(api, saga_id, dm, [g1], burn)
    tab = lambda stage: stage["sets"][0]["content"]["tab"]  # noqa: E731
    # Start: round 1, Goblin 1's turn starts: its burn, for the review (nothing applied yet)
    started = tab(_command(api, saga_id, dm, set_id, "turn", action="start"))
    (moment,) = started["moments"]
    assert moment["label"] == "Round 1 · Goblin 1's turn"
    (line,) = moment["lines"]
    assert (line["kind"], line["variable"], line["amount"], line["ticked"]) == ("change", "hp", "2", True)
    assert _hp(api, saga_id, dm, stage_id, "Goblin 1") == (7, 7)
    # Edited to 4, then halved; confirmed: one change
    _command(api, saga_id, dm, set_id, "review.line", moment_id=moment["id"], index=0, amount=4, half=True)
    sent: list[dict] = []
    import services.realtime as realtime

    async def direct(saga, messages):
        sent.append(messages)

    original, realtime.hub.direct = realtime.hub.direct, direct
    try:
        done = tab(_command(api, saga_id, dm, set_id, "review.confirm", moment_id=moment["id"]))
        assert done["moments"] == []
        assert _hp(api, saga_id, dm, stage_id, "Goblin 1") == (5, 7)
        (dm_notice,) = [m for m in sent[0].values()]
        assert dm_notice["by"] == "Conditions" and dm_notice["lines"] == ["Goblin 1: HP 7 → 5 · Burning"]
        # Next: Goblin 1's turn ends: a reminder only, told at once (no review)
        nxt = tab(_command(api, saga_id, dm, set_id, "turn", action="next"))
        assert nxt["moments"] == []
        assert list(sent[1].values())[0]["lines"] == ["Burning · Goblin 1: Put it out: DC 12"]
    finally:
        realtime.hub.direct = original
    # Previous fires nothing; Next after it doesn't fire again
    _command(api, saga_id, dm, set_id, "turn", action="previous")
    assert tab(_command(api, saga_id, dm, set_id, "turn", action="next"))["moments"] == []
    # Round 1 ends (Goblin 2 next, then round 2): the ask; then Goblin 1's second turn, and at its end its time is up
    _command(api, saga_id, dm, set_id, "turn", action="next")  # Goblin 2
    round2 = tab(_command(api, saga_id, dm, set_id, "turn", action="next"))  # round 2, Goblin 1
    kinds = [line["kind"] for m in round2["moments"] for line in m["lines"]]
    assert "ask" in kinds and "change" in kinds
    _command(api, saga_id, dm, set_id, "review.ignore", moment_id="all")
    ended = tab(_command(api, saga_id, dm, set_id, "turn", action="next"))
    (end,) = [line for m in ended["moments"] for line in m["lines"] if line["kind"] == "end"]
    assert end["why"] == "its turns are done"
    _command(api, saga_id, dm, set_id, "review.confirm", moment_id="all")
    assert _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 1")) == []
    # Players never get the moments
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    assert "moments" not in _live(api, saga_id, ana)["sets"][0]["content"]["tab"]
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=dm,
                       json={"name": "review.confirm", "args": {"moment_id": "nope"}}).status_code == 400


def test_review_off_applies_at_once_and_defeated_creatures_turns(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    g1, g2 = ["instance", cards["Goblin 1"]], ["instance", cards["Goblin 2"]]
    burn, dying, fires = _template(api, saga_id, dm,
                                   ("Burning", {"effects": [{"cue": "turn_start", "do": "change", "variable": "hp", "how": "remove", "amount": 1}]}),
                                   ("Dying", {"defeated": "keeps_turn"}),
                                   ("Regrowing", {"defeated": "fires", "effects": [{"cue": "turn_start", "do": "change", "variable": "hp", "how": "add", "amount": 3}]}))
    api.ok("PATCH", f"/api/sagas/{saga_id}/settings", dm, json={"conditions_review": False})
    _apply(api, saga_id, dm, [g1], burn)
    stage = _command(api, saga_id, dm, set_id, "turn", action="start")
    assert stage["sets"][0]["content"]["tab"]["moments"] == []
    assert _hp(api, saga_id, dm, stage_id, "Goblin 1") == (6, 7)  # applied at once
    api.ok("PATCH", f"/api/sagas/{saga_id}/settings", dm, json={"conditions_review": True})
    # Goblin 2 down: skipped, unless Dying keeps its turn
    api.ok("POST", f"/api/sagas/{saga_id}/actors/{cards['Goblin 2']}/counter", dm, json={"key": "hp", "current": 0})
    turn = lambda: _content(api, saga_id, dm, stage_id)["tab"]["turn"]  # noqa: E731
    _command(api, saga_id, dm, set_id, "turn", action="next")  # Thorin
    _command(api, saga_id, dm, set_id, "turn", action="next")
    assert turn()["actor_id"] == cards["Goblin 1"]
    _apply(api, saga_id, dm, [g2], dying)
    _command(api, saga_id, dm, set_id, "review.ignore", moment_id="all")
    _command(api, saga_id, dm, set_id, "turn", action="next")  # Thorin
    _command(api, saga_id, dm, set_id, "turn", action="next")
    assert turn()["actor_id"] == cards["Goblin 2"]
    # A condition that fires on a defeated one holds the turn on it; confirmed (back up): it plays on
    api.ok("POST", f"/api/sagas/{saga_id}/conditions/remove", dm, json={
        "creature": g2, "id": _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 2"))[0]["id"]})
    _apply(api, saga_id, dm, [g2], fires)
    _command(api, saga_id, dm, set_id, "review.ignore", moment_id="all")
    _command(api, saga_id, dm, set_id, "turn", action="next")  # Goblin 1, round 3
    _command(api, saga_id, dm, set_id, "turn", action="next")  # Thorin
    _command(api, saga_id, dm, set_id, "review.ignore", moment_id="all")
    held = _command(api, saga_id, dm, set_id, "turn", action="next")["sets"][0]["content"]["tab"]
    assert held["turn"]["actor_id"] == cards["Goblin 2"] and held["holding"] == cards["Goblin 2"]
    after = _command(api, saga_id, dm, set_id, "review.confirm", moment_id="all")["sets"][0]["content"]["tab"]
    assert after["holding"] is None and after["turn"]["actor_id"] == cards["Goblin 2"]  # 3 HP: up, its turn
    assert _hp(api, saga_id, dm, stage_id, "Goblin 2") == (3, 7)


def test_actions_put_conditions_on_picked_creatures(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    g1 = ["instance", cards["Goblin 1"]]
    url = f"/api/sagas/{saga_id}/template/command"
    (hexed, tired) = _template(api, saga_id, dm, ("Hexed", {"unique": "source"}), ("Tired", {"levels": 3}))
    api.ok("POST", url, dm, json={"name": "action.add", "args": {"name": "Hex", "on": "character"}})
    api.ok("POST", url, dm, json={"name": "action.update", "args": {"key": "hex", "changes": {
        "who": "owner", "conditions": [{"do": "apply", "condition": hexed, "target": "picked"},
                                       {"do": "level_up", "condition": tired, "target": "self"}]}}})
    content = _content(api, saga_id, dm, stage_id)
    thorin = _card(content, "Thorin")
    run = f"/api/sagas/{saga_id}/resources/{thorin['resource_id']}/actions/hex"
    # Not live: nobody to pick
    assert client.post(run, headers=dm, json={"targets": [g1]}).status_code == 400
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    seen = api.ok("GET", f"/api/sagas/{saga_id}/conditions/creatures", dm)
    assert g1 in [c["ref"] for c in seen]
    result = api.ok("POST", run, dm, json={"targets": [g1]})
    assert "Hexed on Goblin 1" in result["conditions"]
    (chip,) = _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 1"))
    assert chip["source"] == "Thorin"
    # A level more on itself: none yet, nothing; then apply and up
    assert _chips(_card(_content(api, saga_id, dm, stage_id), "Thorin")) == []
    _apply(api, saga_id, dm, [thorin["creature"]], tired)
    api.ok("POST", run, dm, json={"targets": [g1]})
    assert _chips(_card(_content(api, saga_id, dm, stage_id), "Thorin"))[0]["level"] == 2


def test_actions_on_instances_and_undo_of_an_apply(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    g1 = ["instance", cards["Goblin 1"]]
    api.ok("POST", f"/api/sagas/{saga_id}/actors/{cards['Goblin 1']}/counter", dm, json={"key": "hp", "current": 2})
    assert [a["key"] for a in api.ok("GET", f"/api/sagas/{saga_id}/actors/{cards['Goblin 1']}/actions", dm)["actions"]] == ["short_rest", "long_rest"]
    result = api.ok("POST", f"/api/sagas/{saga_id}/actors/{cards['Goblin 1']}/actions/long_rest", dm)
    assert result["action"] == "Long rest"
    assert _hp(api, saga_id, dm, stage_id, "Goblin 1") == (7, 7)  # its own values
    assert _hp(api, saga_id, dm, stage_id, "Goblin 2") == (7, 7)
    assert client.post(f"/api/sagas/{saga_id}/actors/{cards['Goblin 1']}/actions/long_rest", headers=ana).status_code == 403
    # Applying from a Stage is a step of its Play stack
    (weak,) = _template(api, saga_id, dm, ("Weakened", {}))
    on_stage = {**dm, "X-SagaCraft-Stage": f"{stage_id}:play"}
    _apply(api, saga_id, on_stage, [g1], weak)
    step = api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["undo"]["play"]["undo"]
    assert step["label"] == "Weakened on Goblin 1"
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "play"})
    assert _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 1")) == []
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/redo", dm, json={"stack": "play"})
    assert [c["name"] for c in _chips(_card(_content(api, saga_id, dm, stage_id), "Goblin 1"))] == ["Weakened"]


def test_condition_icons_letter_or_shape_and_two_colours(api, client, root):
    """Plan 91: a condition's icon is a letter or a shape of the library, on its background, in its details colour."""
    from domain.conditions import background_of
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    url = f"/api/sagas/{saga_id}/template/command"
    post = lambda cmd, **args: client.post(url, headers=dm, json={"name": cmd, "args": args})  # noqa: E731
    (key,) = _template(api, saga_id, dm, ("Burning", None))
    cond = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]["conditions"][0]
    # A new one: its letter, on the dark of its colour (what conditions showed before)
    assert (cond["icon_kind"], cond["shape"], cond["icon"]) == ("letter", None, "B")
    assert cond["background"] == background_of(cond["color"]) == "#362b48"
    for bad in ({"icon_kind": "shape"},  # no shape picked
                {"icon_kind": "emoji"}, {"shape": "Not a key!"}, {"shape": 7}, {"background": "blue"}):
        assert post("condition.update", key=key, changes=bad).status_code == 400, bad
    assert post("condition.update", key=key, changes={"icon_kind": "shape", "shape": "burning", "color": "#ff9a3c",
                                                       "background": "#2a1208"}).status_code == 200
    # Its chips carry the look (players' too)
    thorin = _card(_content(api, saga_id, dm, stage_id), "Thorin")
    _apply(api, saga_id, dm, [thorin["creature"]], key)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    for content in (_content(api, saga_id, dm, stage_id), _live(api, saga_id, ana)["sets"][0]["content"]):
        (chip,) = _chips(_card(content, "Thorin"))
        assert (chip["icon_kind"], chip["shape"], chip["color"], chip["background"]) == ("shape", "burning", "#ff9a3c", "#2a1208")
    # Back to its letter: the shape is kept for later
    assert post("condition.update", key=key, changes={"icon_kind": "letter"}).status_code == 200
    cond = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]["conditions"][0]
    assert (cond["icon_kind"], cond["shape"]) == ("letter", "burning")
    # An ad-hoc condition: a letter on the default colours
    _apply(api, saga_id, dm, [thorin["creature"]], None, name="Soaked")
    chip = next(c for c in _chips(_card(_content(api, saga_id, dm, stage_id), "Thorin")) if c["name"] == "Soaked")
    assert (chip["icon_kind"], chip["icon"], chip["background"]) == ("letter", "S", background_of(chip["color"]))


def test_the_stage_efx_control_lists_environments_not_map_weathers(api, root):
    """Plan 91: the Stage's EFX control offers the Saga's environments; map weathers are the maps'."""
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    base = f"/api/sagas/{saga_id}/environments"
    api.ok("POST", base, dm, json={"example": "ember_cave"})
    api.ok("POST", base, dm, json={"kind": "weather", "example": "light_rain"})
    sid = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Cave"})["id"]
    stage = api.ok("POST", f"/api/sagas/{saga_id}/stages/{sid}/sets", dm, json={"type": "efx_far"})
    assert [e["name"] for e in stage["efx"]["environments"]] == ["Ember cave"]


def test_conditions_show_where_the_template_places_them(api, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    g1 = ["instance", cards["Goblin 1"]]
    (poisoned,) = _template(api, saga_id, dm, ("Poisoned", {}))

    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})

    def placed(who):
        content = _content(api, saga_id, dm, stage_id) if who is dm else _live(api, saga_id, who)["sets"][0]["content"]
        card = next(c for c in content["cards"] if c["id"] == cards["Goblin 1"])
        return [(a["region"], a["style"]) for a in card["attributes"] if a["key"] == "@conditions"]

    assert placed(dm) == []  # none on it: it takes no room
    _apply(api, saga_id, dm, [g1], poisoned)
    assert placed(dm) == placed(ana) == [("bottom", "icons")]  # where the template placed it
    # The DM moves it (names, in the hover tray) for players, and takes it off the DM's cards
    url = f"/api/sagas/{saga_id}/display-templates"
    data = api.ok("GET", url, dm)
    template = next(t for t in data["templates"] if t["id"] == data["defaults"]["character"]["minor_npc"])
    modes = {}
    for mode in ("face", "full", "none"):
        views = template["config"]["modes"][mode]
        player = [e for e in views["player"]["bottom"] if e["key"] != "@conditions"]
        modes[mode] = {"player": {"bottom": player, "hover_left": [{"key": "@conditions", "style": "names"}]},
                       "dm": {"bottom": [e for e in views["dm"]["bottom"] if e["key"] != "@conditions"]}}
    api.ok("PATCH", f"{url}/{template['id']}", dm, json={"modes": modes})
    assert placed(ana) == [("hover_left", "names")]
    assert placed(dm) == []  # not in the DM's view: not shown (no fallback)


def test_older_template_files_place_their_conditions(api, root):
    saga_id, dm = api.saga(root, "Exporter", "dm3")
    exported = flat(api.ok("GET", f"/api/sagas/{saga_id}/template/export", dm))
    assert exported["format_version"] == 3
    [player] = [t for t in exported["display_templates"] if t["name"] == "Player"]
    assert "@conditions" in json.dumps(player["config"])
    # A template without them: in an older file it showed them anyway (placed on import); in a new one, it doesn't
    bare = json.loads(json.dumps(player["config"]).replace('"@conditions"', '"@name"'))
    for version, name in ((1, "From an older file"), (2, "From a new file")):
        doc = {**exported, "format_version": version,
               "display_templates": [{"name": name, "kind": "character", "config": bare}]}
        api.ok("POST", f"/api/sagas/{saga_id}/template/import", dm, json=doc)
    templates = {t["name"]: t for t in api.ok("GET", f"/api/sagas/{saga_id}/display-templates", dm)["templates"]}
    older = templates["From an older file"]["config"]["modes"]
    assert [e["style"] for e in older["face"]["player"]["bottom"] if e["key"] == "@conditions"] == ["icons"]
    assert [e["style"] for e in older["immersive"]["dm"]["bottom_panel"] if e["key"] == "@conditions"] == ["list"]
    assert "@conditions" not in json.dumps(templates["From a new file"]["config"])
