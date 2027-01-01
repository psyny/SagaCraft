"""Plan 96: the Actors Scene's takes (each its own creatures, reveals, order, turns and notes; the tabs are the
scene's) and the DM's notes."""
import json

from models import StageActor
from set_types.actors_scene import ActorsScene, take_of
from tests.test_encounters import _content, _encounter, _tab
from tests.test_stages import _command, _live
from tests.test_undo import _on


def _takes(content):
    return {t["name"]: t for t in content["takes"]}


def _scene_of(content, name):
    """A take's content as the DM gets it: the live one at the top, the one their screen prepares in its entry."""
    take = _takes(content)[name]
    assert take["id"] == content["take"] or "scene" in take, f"{name}: not the take prepared (see _prepare)"
    return take.get("scene") or content


def _prepare(dm, set_id, take_id):
    """The DM's screen prepares this take (plan 115): answers hold its scene, and no other take's of its Set."""
    shown = json.loads(dm.get("X-SagaCraft-Shown", "{}"))
    shown[str(set_id)] = {"take": take_id}
    dm["X-SagaCraft-Shown"] = json.dumps(shown)


def _add(api, saga_id, dm, set_id, **body):
    return api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/actors", dm, json=body)["sets"][0]["content"]


def test_a_scene_from_before_becomes_take_1():
    scene = ActorsScene()
    old = scene.normalize({"active_tab": 2, "tabs": [
        {"id": 1, "name": "A", "order": [5, "3"], "highlight_actor_id": 3, "spotlight": True},
        {"id": 2, "name": "B", "shape": "bar", "order_by": "initiative", "turn": {"actor_id": 5, "round": 2},
         "cue_mark": {"round": 2, "index": 0}}]})
    assert [t["name"] for t in old["takes"]] == ["Take 1"] and old["take"] == 1 and old["next_take"] == 2
    assert not {"order", "turn", "highlight_actor_id", "cue_mark"} & set(old["tabs"][1])
    # "Order by" is a setting of the tab, like its layout: every take's
    assert (old["tabs"][1]["shape"], old["tabs"][1]["order_by"], old["active_tab"]) == ("bar", "initiative", 2)
    a, b = old["takes"][0]["tabs"]["1"], old["takes"][0]["tabs"]["2"]
    assert (a["order"], a["highlight_actor_id"], a["spotlight"]) == ([5, 3], 3, True)
    assert (b["turn"], b["cue_mark"]) == ({"actor_id": 5, "round": 2}, {"round": 2, "index": 0}) and "order_by" not in b
    assert scene.normalize(old) == old
    # The live take's scene is what the rest of the app reads (a turn running: SET-99's "on its turn")
    assert scene.live_scene(old)["tabs"][1]["turn"]["actor_id"] == 5
    # Creatures from before are in take 1
    assert take_of(StageActor(config={})) == 1 and take_of(StageActor(config={"take": 4})) == 4


def test_players_get_only_the_live_take(api, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    exploration = _tab(_content(api, saga_id, dm, stage_id), "Exploration")["id"]
    _add(api, saga_id, dm, set_id, group_ids=[party["id"]], tab_id=exploration, hidden=False)
    content = _command(api, saga_id, dm, set_id, "take.add", name="Ambush")["sets"][0]["content"]
    ambush_take = _takes(content)["Ambush"]["id"]
    assert "scene" not in _takes(content)["Ambush"] and _takes(content)["Ambush"]["count"] == 0  # not prepared: not sent
    _prepare(dm, set_id, ambush_take)
    assert content["take"] == _takes(content)["Take 1"]["id"]  # a new take in Build: the live one stays
    content = _add(api, saga_id, dm, set_id, group_ids=[ambush["id"]], tab_id=exploration, hidden=False, take_id=ambush_take)
    assert [c["real_name"] for c in content["cards"]] == ["Thorin"]  # the top level: the live take
    assert sorted(c["real_name"] for c in _scene_of(content, "Ambush")["cards"]) == ["Goblin 1", "Goblin 2"]
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    live = _live(api, saga_id, ana)["sets"][0]["content"]
    assert [c["name"] for c in live["cards"]] == ["Thorin"]
    assert "takes" not in live and "take" not in live and "Ambush" not in json.dumps(live)
    # Switching the live take: players follow, the creatures' visibility too
    content = _command(api, saga_id, dm, set_id, "take.switch", take_id=ambush_take)["sets"][0]["content"]
    assert content["take"] == ambush_take and sorted(c["real_name"] for c in content["cards"]) == ["Goblin 1", "Goblin 2"]
    live = _live(api, saga_id, ana)["sets"][0]["content"]
    assert sorted(c["name"] for c in live["cards"]) == ["Goblin 1", "Goblin 2"]
    from db.session import SessionLocal

    with SessionLocal() as db:
        seen = {a.resource_id: bool((a.visibility or {}).get("groups")) for a in db.query(StageActor).filter_by(set_id=set_id)}
    assert seen == {thorin["id"]: False, goblin["id"]: True}


def test_a_prepared_take_has_its_own_state_and_the_scenes_tabs(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _add(api, saga_id, dm, set_id, group_ids=[party["id"]])
    content = _command(api, saga_id, dm, set_id, "take.add", name="Other", copy=True)["sets"][0]["content"]
    other = _takes(content)["Other"]["id"]
    _prepare(dm, set_id, other)
    content = _content(api, saga_id, dm, stage_id)
    combat = _tab(content, "Combat")["id"]
    copy_card = _scene_of(content, "Other")["cards"][0]["id"]
    # Highlight and reveal in the prepared take: the live one doesn't change
    _command(api, saga_id, dm, set_id, "highlight", take_id=other, tab_id=combat, actor_id=copy_card, spotlight=True)
    content = _command(api, saga_id, dm, set_id, "card.show", take_id=other, tab_id=combat, actor_id=copy_card)["sets"][0]["content"]
    prepared = _tab(_scene_of(content, "Other"), "Combat")
    assert prepared["highlight_actor_id"] == copy_card and prepared["spotlight"]
    assert _tab(content, "Combat")["highlight_actor_id"] is None and content["cards"][0]["hidden"]
    # A creature of another take is not this take's
    live_card = content["cards"][0]["id"]
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=dm, json={
        "name": "highlight", "args": {"take_id": other, "tab_id": combat, "actor_id": live_card}}).status_code == 400
    # Tabs are the scene's: a tab added or changed from one take is every take's
    _command(api, saga_id, dm, set_id, "tab.add", take_id=other, name="Chase")
    content = _command(api, saga_id, dm, set_id, "tab.set", take_id=other, tab_id=combat, changes={"spacing": 60})["sets"][0]["content"]
    assert [t["name"] for t in content["tabs"]] == [t["name"] for t in _scene_of(content, "Other")["tabs"]] == [
        "Exploration", "Dialog", "Combat", "Chase"]
    assert _tab(content, "Combat")["spacing"] == 60
    # "Order by" is the tab's (every take's): dragging makes it custom everywhere; each take keeps its own custom order
    assert _tab(content, "Combat")["order_by"] == "initiative"
    live_order = _tab(content, "Combat")["order"]
    content = _command(api, saga_id, dm, set_id, "order.set", take_id=other, tab_id=combat, actor_ids=[copy_card])["sets"][0]["content"]
    assert _tab(_scene_of(content, "Other"), "Combat")["order_by"] == _tab(content, "Combat")["order_by"] == "custom"
    assert _tab(_scene_of(content, "Other"), "Combat")["order"] == [copy_card] and _tab(content, "Combat")["order"] == live_order
    content = _command(api, saga_id, dm, set_id, "order.set", tab_id=combat, by="initiative")["sets"][0]["content"]
    assert _tab(_scene_of(content, "Other"), "Combat")["order_by"] == "initiative"


def test_a_new_take_empty_or_copied_and_deleting_one(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    combat = _tab(_content(api, saga_id, dm, stage_id), "Combat")["id"]
    _command(api, saga_id, dm, set_id, "tab.switch", tab_id=combat)
    content = _add(api, saga_id, dm, set_id, group_ids=[party["id"], ambush["id"]], hidden=False)
    cards = {c["real_name"]: c["id"] for c in content["cards"]}
    api.ok("PATCH", f"/api/sagas/{saga_id}/actors/{cards['Goblin 2']}/values", dm, json={"attributes": {"hp": {"current": 3, "max": 7}}})
    _command(api, saga_id, dm, set_id, "turn", action="start")
    _command(api, saga_id, dm, set_id, "highlight", actor_id=cards["Thorin"])
    _command(api, saga_id, dm, set_id, "note.add", title="Goblins", text="They flee at 2 HP")
    # Empty: no creatures, no notes; its tabs' settings are the scene's (Combat: by initiative)
    content = _command(api, saga_id, dm, set_id, "take.add")["sets"][0]["content"]
    _prepare(dm, set_id, _takes(content)["Take 2"]["id"])
    content = _content(api, saga_id, dm, stage_id)
    empty = _scene_of(content, "Take 2")
    assert empty["cards"] == [] and _takes(content)["Take 2"]["notes"] == []
    assert _tab(empty, "Combat")["order_by"] == _tab(content, "Combat")["order_by"] == "initiative"
    # A copy: new cards, the same creatures (an instance keeps its values and number), reveals, order, highlight, notes;
    # its turns start over; in Play it goes live
    content = _command(api, saga_id, dm, set_id, "take.add", copy=True, live=True)["sets"][0]["content"]
    copy = _takes(content)["Take 1 (copy)"]
    assert content["take"] == copy["id"]
    copied = {c["real_name"]: c for c in content["cards"]}
    assert set(copied) == set(cards) and not {c["id"] for c in copied.values()} & set(cards.values())
    assert copied["Goblin 2"]["instance"] == 2 and not copied["Goblin 2"]["hidden"]
    hp = next(a for a in copied["Goblin 2"]["attributes"] if a["key"] == "hp")
    assert hp["current"] == 3
    tab = _tab(content, "Combat")
    assert set(tab["card_ids"]) == {c["id"] for c in copied.values()} and tab["turn"] == {"actor_id": None, "round": 0}
    assert tab["highlight_actor_id"] == copied["Thorin"]["id"]
    assert [n["title"] for n in copy["notes"]] == ["Goblins"] and copy["notes"][0]["id"] != _takes(content)["Take 1"]["notes"][0]["id"]
    # Changing the copy's instance leaves the original's
    api.ok("PATCH", f"/api/sagas/{saga_id}/actors/{copied['Goblin 2']['id']}/values", dm, json={"attributes": {"hp": {"current": 1, "max": 7}}})
    _prepare(dm, set_id, _takes(content)["Take 1"]["id"])
    first = _scene_of(_content(api, saga_id, dm, stage_id), "Take 1")
    assert next(a for a in next(c for c in first["cards"] if c["real_name"] == "Goblin 2")["attributes"] if a["key"] == "hp")["current"] == 3
    # Deleting a take takes its creatures; the live one goes to the first left; a scene keeps one take
    content = _command(api, saga_id, dm, set_id, "take.delete", take_id=copy["id"])["sets"][0]["content"]
    assert [t["name"] for t in content["takes"]] == ["Take 1", "Take 2"] and content["take"] == _takes(content)["Take 1"]["id"]
    from db.session import SessionLocal

    with SessionLocal() as db:
        assert db.query(StageActor).filter_by(set_id=set_id).count() == 3
    _command(api, saga_id, dm, set_id, "take.rename", take_id=_takes(content)["Take 2"]["id"], name="Camp")
    content = _command(api, saga_id, dm, set_id, "take.move", take_id=_takes(content)["Take 2"]["id"], to=0)["sets"][0]["content"]
    assert [t["name"] for t in content["takes"]] == ["Camp", "Take 1"]
    _command(api, saga_id, dm, set_id, "take.delete", take_id=_takes(content)["Camp"]["id"])
    last = _takes(_content(api, saga_id, dm, stage_id))["Take 1"]["id"]
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=dm,
                       json={"name": "take.delete", "args": {"take_id": last}}).status_code == 400


def test_characters_once_per_take_and_instances_numbered_per_take(api, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _add(api, saga_id, dm, set_id, resource_ids=[thorin["id"], goblin["id"], goblin["id"]])
    content = _command(api, saga_id, dm, set_id, "take.add", name="B")["sets"][0]["content"]
    b = _takes(content)["B"]["id"]
    _prepare(dm, set_id, b)
    _add(api, saga_id, dm, set_id, resource_ids=[thorin["id"], goblin["id"]], take_id=b)
    content = _add(api, saga_id, dm, set_id, resource_ids=[thorin["id"]], take_id=b)
    assert sorted(c["real_name"] for c in _scene_of(content, "B")["cards"]) == ["Goblin 1", "Thorin"]
    assert sorted(c["real_name"] for c in content["cards"]) == ["Goblin 1", "Goblin 2", "Thorin"]


def test_notes_are_the_dms_only(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _command(api, saga_id, dm, set_id, "note.add", title="  ", text="Line 1\nLine 2")
    content = _command(api, saga_id, dm, set_id, "note.add", title="X" * 200, text="Secret plan")["sets"][0]["content"]
    first, second = _takes(content)["Take 1"]["notes"]
    assert (first["title"], first["text"]) == ("Note", "Line 1\nLine 2") and len(second["title"]) == 80
    _command(api, saga_id, dm, set_id, "note.update", note_id=first["id"], title="Tavern")
    content = _command(api, saga_id, dm, set_id, "note.move", note_id=second["id"], by=-1)["sets"][0]["content"]
    assert [(n["title"], n["text"]) for n in _takes(content)["Take 1"]["notes"]] == [("X" * 80, "Secret plan"), ("Tavern", "Line 1\nLine 2")]
    # Players never get notes (nor the takes)
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    assert "Secret plan" not in json.dumps(_live(api, saga_id, ana))
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=ana,
                       json={"name": "note.add", "args": {"title": "Mine"}}).status_code == 403
    content = _command(api, saga_id, dm, set_id, "note.delete", note_id=second["id"])["sets"][0]["content"]
    assert [n["title"] for n in _takes(content)["Take 1"]["notes"]] == ["Tavern"]
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=dm,
                       json={"name": "note.update", "args": {"note_id": second["id"], "text": "?"}}).status_code == 400
    # A Saga template keeps no take and no note
    exported = json.dumps(api.ok("GET", f"/api/sagas/{saga_id}/template/export", dm))
    assert "Tavern" not in exported and '"takes"' not in exported


def test_undo_steps_and_a_duplicated_stage(api, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _add(api, saga_id, dm, set_id, group_ids=[party["id"], ambush["id"]])
    on = _on(dm, stage_id, "build")
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/command", on, json={"name": "note.add", "args": {"title": "Plan"}})
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/command", on, json={"name": "take.add", "args": {"copy": True}})
    stacks = api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["undo"]
    assert stacks["build"]["undo"]["label"].startswith("Take added")
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/undo", dm, json={"stack": "build"})
    content = _content(api, saga_id, dm, stage_id)
    assert [t["name"] for t in content["takes"]] == ["Take 1"] and [n["title"] for n in content["takes"][0]["notes"]] == ["Plan"]
    from db.session import SessionLocal

    with SessionLocal() as db:
        assert db.query(StageActor).filter_by(set_id=set_id).count() == 3  # the copy's creatures went with the undo
    # Switching the live take isn't a step
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/command", on, json={"name": "take.add", "args": {"name": "B"}})
    b = _takes(_content(api, saga_id, dm, stage_id))["B"]["id"]
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/command", on, json={"name": "take.switch", "args": {"take_id": b}})
    assert api.ok("GET", f"/api/sagas/{saga_id}/stages/{stage_id}", dm)["undo"]["build"]["undo"]["label"].startswith("Take added")
    # A duplicated Stage: every take, its creatures' new ids
    first = _takes(_content(api, saga_id, dm, stage_id))["Take 1"]["id"]
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/command", dm,
           json={"name": "take.add", "args": {"copy": True, "name": "C", "from": first}})  # a copy of a take not live
    _prepare(dm, set_id, _takes(_content(api, saga_id, dm, stage_id))["C"]["id"])
    original = _content(api, saga_id, dm, stage_id)
    made = api.ok("POST", f"/api/sagas/{saga_id}/stages/{stage_id}/duplicate", dm)
    _prepare(dm, made["sets"][0]["id"], _takes(made["sets"][0]["content"])["C"]["id"])
    copy = api.ok("GET", f"/api/sagas/{saga_id}/stages/{made['id']}", dm)["sets"][0]["content"]
    assert [t["name"] for t in copy["takes"]] == ["Take 1", "B", "C"] and copy["take"] == b
    c = _scene_of(copy, "C")
    old_ids = {card["id"] for card in _scene_of(original, "C")["cards"]}
    assert len(c["cards"]) == 3 and not {card["id"] for card in c["cards"]} & old_ids
    assert set(_tab(c, "Combat")["card_ids"]) == {card["id"] for card in c["cards"]}


def test_the_scenes_card_shadow_is_a_setting_every_viewer_gets(api, client, root):
    saga_id, dm, _ana, _thorin, _goblin, _party, _ambush, _stage_id, set_id = _encounter(api, root)
    assert _content(api, saga_id, dm, set_id)["card_shadow"] == {"size": 20, "opacity": 50}
    api.ok("PATCH", f"/api/sagas/{saga_id}/sets/{set_id}", dm, json={"config": {"card_shadow": 36, "card_shadow_opacity": 500}})
    content = _content(api, saga_id, dm, set_id)
    assert content["card_shadow"] == {"size": 36, "opacity": 100}  # kept in range
    assert content["config"]["card_shadow"] == 36
    bad = client.patch(f"/api/sagas/{saga_id}/sets/{set_id}", headers=dm, json={"config": {"card_shadow": "big"}})
    assert bad.status_code == 400
    # A scene saved before has the default; a template keeps the setting
    scene = ActorsScene()
    assert scene.normalize({"tabs": []})["card_shadow"] == 20
    assert scene.validate_config({"card_shadow": 0}, None)["card_shadow"] == 0


# -- Plan 113: order by group; a take's own layout and order ----------------------------------------


def test_order_by_group_then_name(api, client, root):
    from tests.test_encounters import _character, _new_scene, _saga

    saga_id, dm, ana_id, ana = _saga(api, root)
    made = {name: _character(api, saga_id, dm, "npc", name) for name in ("Zed", "Bea", "Cy", "Al", "Dot", "Solo")}

    def group(name, *members):
        return api.ok("POST", f"/api/sagas/{saga_id}/character-groups", dm, json={
            "name": name, "members": [{"resource_id": made[m]["id"]} for m in members]})

    group("Wolves", "Zed", "Bea", "Al")
    group("Bandits", "Cy", "Dot")
    group("Alone", "Al")       # nobody else of the scene in it: Al goes under Wolves
    group("Away", "Solo")      # the same: Solo has no group here, so it goes last
    group("Crows", "Bea", "Dot")  # two groups each: the first by name with another creature here
    stage_id, set_id = _new_scene(api, saga_id, dm)
    content = _add(api, saga_id, dm, set_id, resource_ids=[c["id"] for c in made.values()])
    tab = content["tabs"][0]["id"]
    content = _command(api, saga_id, dm, set_id, "order.set", tab_id=tab, by="@group")["sets"][0]["content"]
    assert content["tabs"][0]["order_by"] == "@group"
    names = {c["id"]: c["real_name"] for c in content["cards"]}
    # Bandits: Cy, Dot; Crows: Bea (Dot is a Bandit first); Wolves: Al, Zed; no group: Solo
    assert [names[i] for i in content["tabs"][0]["card_ids"]] == ["Cy", "Dot", "Bea", "Al", "Zed", "Solo"]
    # Which cards stand together follows that listing (the Standee layout's group gap): a number per group, none alone
    cluster = {c["real_name"]: c["cluster"] for c in content["cards"]}
    assert cluster == {"Cy": 1, "Dot": 1, "Bea": 2, "Al": 3, "Zed": 3, "Solo": None}
    # By group, then random: the groups in the same order, each one's creatures drawn from the tab's order seed
    def drawn(seed):
        _command(api, saga_id, dm, set_id, "tab.set", tab_id=tab, changes={"order_seed": seed})
        out = _command(api, saga_id, dm, set_id, "order.set", tab_id=tab, by="@group_random")["sets"][0]["content"]["tabs"][0]
        assert (out["order_by"], out["order_seed"]) == ("@group_random", seed)
        return [names[i] for i in out["card_ids"]]

    orders = {seed: drawn(seed) for seed in range(0, 12)}
    assert orders[3] == drawn(3)  # the same seed: the same order
    for order in orders.values():
        assert [sorted(order[0:2]), order[2], sorted(order[3:5]), order[5]] == [["Cy", "Dot"], "Bea", ["Al", "Zed"], "Solo"]
    assert len({tuple(o) for o in orders.values()}) > 1  # another place of the slider: another order
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=dm, json={
        "name": "order.set", "args": {"tab_id": tab, "by": "@nothing"}}).status_code == 400


def test_a_take_may_have_its_own_layout_and_order(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _add(api, saga_id, dm, set_id, group_ids=[party["id"]])
    content = _command(api, saga_id, dm, set_id, "take.add", name="Other", copy=True)["sets"][0]["content"]
    other = _takes(content)["Other"]["id"]
    _prepare(dm, set_id, other)
    combat = _tab(content, "Combat")["id"]
    base = _tab(content, "Combat")["shape"]
    assert _tab(content, "Combat")["own"] == []
    # Until then it uses the tab's: a change in one take is every take's
    content = _command(api, saga_id, dm, set_id, "tab.set", take_id=other, tab_id=combat, changes={"spacing": 44})["sets"][0]["content"]
    assert _tab(content, "Combat")["spacing"] == 44 and _tab(_scene_of(content, "Other"), "Combat")["spacing"] == 44
    # Its own layout: the type and every setting are the take's, starting from the tab's; the tab's stay
    _command(api, saga_id, dm, set_id, "tab.own", take_id=other, tab_id=combat, key="layout")
    content = _command(api, saga_id, dm, set_id, "tab.set", take_id=other, tab_id=combat,
                       changes={"shape": "circle", "spacing": 60, "card_size": 150})["sets"][0]["content"]
    mine = _tab(_scene_of(content, "Other"), "Combat")
    assert (mine["shape"], mine["own"], mine["spacing"], mine["card_size"]) == ("circle", ["layout"], 60, 150)
    live = _tab(content, "Combat")
    assert (live["shape"], live["own"], live["spacing"], live["card_size"]) == (base, [], 44, 100)
    # The tab's changing doesn't change the take's own
    content = _command(api, saga_id, dm, set_id, "tab.set", tab_id=combat, changes={"shape": "row", "margin_top": 80})["sets"][0]["content"]
    assert (_tab(content, "Combat")["shape"], _tab(content, "Combat")["margin_top"]) == ("row", 80)
    mine = _tab(_scene_of(content, "Other"), "Combat")
    assert (mine["shape"], mine["margin_top"]) == ("circle", 50)
    # Its own order: dragging in that take leaves the others' "order by"
    _command(api, saga_id, dm, set_id, "tab.own", take_id=other, tab_id=combat, key="order_by")
    card = _scene_of(content, "Other")["cards"][0]["id"]
    content = _command(api, saga_id, dm, set_id, "order.set", take_id=other, tab_id=combat, actor_ids=[card])["sets"][0]["content"]
    assert _tab(_scene_of(content, "Other"), "Combat")["order_by"] == "custom" and _tab(content, "Combat")["order_by"] == "initiative"
    # A copy of the take keeps what it has its own of
    content = _command(api, saga_id, dm, set_id, "take.add", name="Third", copy=True, **{"from": other})["sets"][0]["content"]
    _prepare(dm, set_id, _takes(content)["Third"]["id"])
    third = _tab(_scene_of(_content(api, saga_id, dm, stage_id), "Third"), "Combat")
    assert (third["shape"], third["spacing"], third["own"]) == ("circle", 60, ["layout", "order_by"])
    _prepare(dm, set_id, other)
    # Back to the tab's: its type and its settings again
    content = _command(api, saga_id, dm, set_id, "tab.own", take_id=other, tab_id=combat, key="layout", own=False)["sets"][0]["content"]
    mine = _tab(_scene_of(content, "Other"), "Combat")
    assert (mine["shape"], mine["spacing"], mine["card_size"], mine["margin_top"], mine["own"]) == ("row", 44, 100, 80, ["order_by"])
    assert client.post(f"/api/sagas/{saga_id}/sets/{set_id}/command", headers=dm, json={
        "name": "tab.own", "args": {"tab_id": combat, "key": "spacing"}}).status_code == 400
