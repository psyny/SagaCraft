"""Plan 101: actions for some archetypes only, their activation label, unlisted actions, and actions the turn
controls propose (cues) in the DM's review."""
from tests.test_encounters import _combat
from tests.test_stages import _command


def _template(api, client, saga_id, dm):
    url = f"/api/sagas/{saga_id}/template/command"
    post = lambda cmd, **args: client.post(url, headers=dm, json={"name": cmd, "args": args})  # noqa: E731
    assert post("archetype_category.add", name="Class").status_code == 200
    assert post("archetype.add", name="Werewolf", category="class").status_code == 200
    for name, changes in (
            ("Bleed", {"cues": ["turn_start"], "listed": False, "changes": [{"target": "self", "variable": "hp", "op": "remove", "amount": 1}]}),
            ("Brace", {"cues": ["fight_start"], "archetypes": ["werewolf"], "activation": "Bonus Action", "who": "players",
                       "changes": [{"target": "self", "variable": "hp", "op": "remove", "amount": 2}]})):
        assert post("action.add", name=name, on="character").status_code == 200
        done = post("action.update", key=name.lower(), changes=changes)
        assert done.status_code == 200, done.text
    return post


def test_actions_for_archetypes_unlisted_and_checked(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    post = _template(api, client, saga_id, dm)
    tpl = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]
    brace = next(a for a in tpl["actions"] if a["key"] == "brace")
    assert (brace["archetypes"], brace["activation"], brace["cues"], brace["listed"]) == (["werewolf"], "Bonus Action", ["fight_start"], True)
    for bad in ({"archetypes": ["nope"]}, {"cues": ["midnight"]}, {"cues": "turn_start"}):
        assert post("action.update", key="brace", changes=bad).status_code == 400, bad
    # An archetype an action is for stays
    assert post("archetype.delete", key="werewolf").status_code == 400
    thorin = next(r for r in api.ok("GET", f"/api/sagas/{saga_id}/resources?kind=character", dm) if r["name"] == "Thorin")
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}/actions"
    # Thorin is no werewolf: Brace isn't his; Bleed is never listed
    keys = [a["key"] for a in api.ok("GET", url, dm)["actions"]]
    assert "brace" not in keys and "bleed" not in keys and "short_rest" in keys
    assert client.post(f"{url}/brace", headers=dm).status_code in (400, 404)
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm, json={"archetypes": [{"key": "werewolf", "level": 1}]})
    listed = {a["key"]: a for a in api.ok("GET", url, dm)["actions"]}
    assert listed["brace"]["activation"] == "Bonus Action" and "bleed" not in listed
    assert api.ok("POST", f"{url}/brace", dm)["changes"][0]["variable"] == "HP"


def test_the_turn_controls_propose_cue_actions(api, client, root):
    saga_id, dm, ana, stage_id, set_id, combat, cards = _combat(api, root)
    _template(api, client, saga_id, dm)
    thorin = next(r for r in api.ok("GET", f"/api/sagas/{saga_id}/resources?kind=character", dm) if r["name"] == "Thorin")
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm, json={"archetypes": [{"key": "werewolf", "level": 1}]})
    tab = lambda stage: stage["sets"][0]["content"]["tab"]  # noqa: E731
    lines = lambda t: sorted((line["name"], line["condition"], line["amount"]) for m in t["moments"] for line in m["lines"])  # noqa: E731
    # The fight starts: Brace for the werewolf only; Goblin 1's turn starts: its Bleed. Nothing applied yet
    started = tab(_command(api, saga_id, dm, set_id, "turn", action="start"))
    assert lines(started) == [("Goblin 1", "Bleed", "1"), ("Thorin", "Brace", "2")]
    before = api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm)["attributes"]["hp"]["current"]
    _command(api, saga_id, dm, set_id, "review.confirm", moment_id="all")
    assert api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm)["attributes"]["hp"]["current"] == before - 2
    # Thorin's turn: his Bleed; ignored: nothing changes
    nxt = tab(_command(api, saga_id, dm, set_id, "turn", action="next"))
    assert lines(nxt) == [("Thorin", "Bleed", "1")]
    _command(api, saga_id, dm, set_id, "review.ignore", moment_id="all")
    assert api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm)["attributes"]["hp"]["current"] == before - 2
