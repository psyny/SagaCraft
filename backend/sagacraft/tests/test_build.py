"""Plan 100: building a character: archetypes' rules (choices, costs, requirements, bonuses, what they give), the
template's creation (the choices every character makes, generated scores), a character's build worked out (issues,
open choices) and its bonuses moved into its values."""
from domain import build as rules
from domain.archetypes import ArchetypeDef


def _arch(key, category="gene", max_level=1, **more):
    cleaned = rules.clean_archetype(more, key, max_level)
    return ArchetypeDef(key, key.replace("_", " ").title(), category, "", max_level, [], **cleaned)


def _state(values, types):
    return lambda archetypes: (dict(values), dict(types))


def test_the_engine_opens_slots_by_level_and_checks_picks():
    archetypes = {a.key: a for a in (
        _arch("werewolf", "class", 5, slots=[
            {"key": "genes", "name": "Genes", "mode": "points", "amount": 2, "by_level": [{"level": 2, "value": 3}],
             "from": {"category": "gene"}},
            {"key": "form", "name": "Beast Form", "from": {"keys": ["wolf_form", "werewolf_form"]}},
            {"key": "node", "name": "Heart of the Beast", "level": 3, "from": {"category": "node"}}],
            bonuses=[{"variable": "level", "amount": {"formula": "level"}}]),
        _arch("wolf_form", cost=3), _arch("werewolf_form", cost=3),
        _arch("long_stride", max_level=3, requires=[{"kind": "value", "variable": "level", "at_least": 2, "from_level": 2}]),
        _arch("wall_crawler", cost=2, requires=[{"kind": "has", "key": "werewolf_form"}]),
        _arch("alpha", "node"))}
    creation = {"scores": None, "slots": [rules.clean_slot(
        {"key": "class", "name": "Class", "from": {"category": "class"}}, "Creation", 1, set())]}
    state = _state({"level": 0}, {"level": "number"})

    def run(picks):
        return rules.evaluate(archetypes, creation, rules.clean_build({"picks": picks}), state, {"level": "Level"})

    # Nothing yet: the class is to choose
    empty = run({})
    assert [i["text"] for i in empty.issues] == ["Class: 1 pick left"] and empty.archetypes == []
    assert [o["key"] for o in empty.slots[0]["options"]] == ["werewolf"]
    # Werewolf 1: its level-1 slots open (not the level-3 node); 2 gene points and a form to choose
    one = run({"*:class": [{"key": "werewolf", "level": 1}]})
    assert [s["path"] for s in one.slots] == ["*:class", "werewolf:genes", "werewolf:form"]
    assert sorted(i["text"] for i in one.issues) == ["Werewolf: Beast Form: 1 pick left", "Werewolf: Genes: 2 points left"]
    assert one.values["level"] == 1 and one.baked == {"level": 1}
    # Wall Crawler needs Werewolf Form: an option that says why it can't be taken
    genes = next(s for s in one.slots if s["key"] == "genes")
    assert next(o for o in genes["options"] if o["key"] == "wall_crawler")["blocked"] == "needs Werewolf Form"
    # Picks: the form (free), Wall Crawler (2 points): legal
    picks = {"*:class": [{"key": "werewolf", "level": 1}], "werewolf:form": [{"key": "werewolf_form"}],
             "werewolf:genes": [{"key": "wall_crawler"}]}
    legal = run(picks)
    assert legal.legal and [a["key"] for a in legal.archetypes] == ["werewolf", "werewolf_form", "wall_crawler"]
    # The form picked twice (the free one and with points): it already has it; and over the points
    twice = run({**picks, "werewolf:genes": [{"key": "wall_crawler"}, {"key": "werewolf_form"}]})
    assert {i["text"] for i in twice.issues} >= {"Werewolf: Genes: it already has Werewolf Form", "Werewolf: Genes: 5 points used of 2"}
    # A second rank needs level 2: refused at level 1, fine at level 2 (3 points then)
    ranks = {**picks, "werewolf:genes": [{"key": "long_stride", "level": 2}]}
    assert [i["text"] for i in run(ranks).issues] == ["Long Stride needs Level 2"]
    ranks["*:class"] = [{"key": "werewolf", "level": 2}]
    assert [i["text"] for i in run(ranks).issues] == ["Werewolf: Genes: 1 point left"]
    # Level 3 opens the node
    ranks["*:class"] = [{"key": "werewolf", "level": 3}]
    assert "werewolf:node" in [s["path"] for s in run(ranks).slots]
    # Something that isn't an option; more levels than it has
    wrong = run({"*:class": [{"key": "alpha"}]})
    assert wrong.issues[0]["text"] == "Class: Alpha isn't one of its options"
    assert run({"*:class": [{"key": "werewolf", "level": 9}]}).issues[0]["text"] == "Werewolf: 9 levels taken, it has 5"


def test_grants_upgrades_and_stacking():
    archetypes = {a.key: a for a in (
        _arch("occultist", "class", 3, grants=[{"level": 1, "key": "cipher"}, {"level": 2, "key": "stealth", "at": 1}],
              slots=[{"key": "expertise", "name": "Expertise", "from": {"category": "skill"}, "upgrade": True},
                     {"key": "boost", "name": "Boost", "mode": "points", "amount": 2, "from": {"category": "increase"},
                      "stack": True, "max_each": 2}]),
        _arch("cipher", "feature"), _arch("stealth", "skill", 2), _arch("arcana", "skill", 2),
        _arch("strength_up", "increase", 10))}
    creation = {"scores": None, "slots": [
        rules.clean_slot({"key": "class", "name": "Class", "from": {"category": "class"}}, "Creation", 1, set()),
        rules.clean_slot({"key": "skills", "name": "Skills", "amount": 1, "from": {"category": "skill"}}, "Creation", 1, set()),
        rules.clean_slot({"key": "increases", "name": "Increases", "mode": "points", "amount": 3, "max_each": 2,
                          "from": {"category": "increase"}, "stack": True}, "Creation", 1, set())]}

    def run(picks, manual=()):
        return rules.evaluate(archetypes, creation, rules.clean_build({"picks": picks, "manual": list(manual)}), _state({}, {}))

    base = {"*:class": [{"key": "occultist", "level": 2}], "*:skills": [{"key": "arcana"}],
            "*:increases": [{"key": "strength_up", "level": 2}]}
    got = run({**base, "occultist:expertise": [{"key": "arcana"}], "occultist:boost": [{"key": "strength_up", "level": 2}]})
    levels = {a["key"]: a["level"] for a in got.archetypes}
    # What the class gives comes with it; expertise raises a skill it has; increases stack across choices
    assert levels == {"occultist": 2, "cipher": 1, "stealth": 1, "arcana": 2, "strength_up": 4}
    assert [i["text"] for i in got.issues] == ["Increases: 1 point left"]
    # Expertise in a skill it doesn't have; the class's own skill can't be picked again as a skill
    assert run({**base, "occultist:expertise": [{"key": "cipher"}]}).issues[0]["text"] == "Occultist: Expertise: Cipher isn't one of its options"
    assert "Skills: it already has Stealth" in [i["text"] for i in run({**base, "*:skills": [{"key": "stealth"}]}).issues]
    # More of one option than a choice allows
    assert "Increases: Strength Up at most 2 times here" in [
        i["text"] for i in run({**base, "*:increases": [{"key": "strength_up", "level": 3}]}).issues]
    # An archetype the DM gave by hand counts like any other
    assert {a["key"] for a in run({}, [{"key": "cipher", "level": 1}]).archetypes} == {"cipher"}


def test_bonuses_move_into_values_and_hand_changes_stay():
    archetypes = {a.key: a for a in (
        _arch("warrior", "class", 5, bonuses=[
            {"variable": "hp", "amount": {"formula": "10 + floor((con - 10) / 2) + (level - 1) * (6 + floor((con - 10) / 2))"}},
            {"variable": "speed", "amount": 5, "from_level": 3}]),
        _arch("tough", bonuses=[{"variable": "con", "amount": 2}]))}
    types = {"hp": "counter", "con": "number", "speed": "number", "note": "text"}
    values = {"hp": {"current": 0, "max": 0}, "con": 14, "speed": 30}
    out, baked = rules.bake(archetypes, {"warrior": 1}, None, values, types, None)
    assert out["hp"] == {"current": 12, "max": 12} and baked == {"hp": 12}
    # Level 2: 8 more, the current too (what was lost stays lost); a hand change of its max stays
    hurt = {**out, "hp": {"current": 5, "max": 15}}
    out2, baked2 = rules.bake(archetypes, {"warrior": 2}, None, hurt, types, baked)
    assert out2["hp"] == {"current": 13, "max": 23} and baked2 == {"hp": 20}
    # Tough: +2 Constitution, and Hit Points follow it (a bonus reading a value another bonus changes)
    out3, baked3 = rules.bake(archetypes, {"warrior": 2, "tough": 1}, None, out2, types, baked2)
    assert out3["con"] == 16 and baked3 == {"hp": 22, "con": 2} and out3["hp"]["max"] == 25
    # Level 3: its speed; then without the class: everything it added goes
    out4, baked4 = rules.bake(archetypes, {"warrior": 3, "tough": 1}, None, out3, types, baked3)
    assert out4["speed"] == 35
    out5, baked5 = rules.bake(archetypes, {}, None, out4, types, baked4)
    assert out5["speed"] == 30 and out5["con"] == 14 and out5["hp"]["max"] == 3 and baked5 == {}


def test_generated_scores():
    creation = rules.clean_creation({"scores": {"variables": ["str", "dex"], "methods": [
        {"kind": "array", "values": [15, 8]},
        {"kind": "points", "budget": 9, "min": 8, "max": 15, "costs": {"8": 0, "13": 5, "14": 7, "15": 9}},
        {"kind": "manual", "min": 3, "max": 18}]}}, [], {}, {"str": "number", "dex": "number"})
    assert [m["key"] for m in creation["scores"]["methods"]] == ["standard_array", "point_buy", "by_hand"]
    types = {"str": "number", "dex": "number"}

    def run(scores, baked=None):
        return rules.evaluate({}, creation, rules.clean_build({"scores": scores}, baked), _state({"str": 0, "dex": 0}, types),
                              {"str": "Strength", "dex": "Dexterity"})

    assert [i["text"] for i in run(None).issues] == ["Generate its scores"]
    array = run({"method": "standard_array", "values": {"str": 15}})
    assert [i["text"] for i in array.issues] == ["Scores still to set: Dexterity"] and array.scores["left"] == [8]
    assert array.values["str"] == 15
    assert run({"method": "standard_array", "values": {"str": 15, "dex": 15}}).issues[0]["text"] == "Dexterity: 15 isn't one of the scores left"
    points = run({"method": "point_buy", "values": {"str": 14, "dex": 13}})
    assert points.issues[0]["text"] == "Scores: 12 points spent of 9"
    assert [i["text"] for i in run({"method": "point_buy", "values": {"str": 14, "dex": 8}}).issues] == ["Scores: 2 points left"]
    assert run({"method": "point_buy", "values": {"str": 9, "dex": 8}}).issues[0]["text"] == "Strength: 9 can't be bought"
    assert run({"method": "by_hand", "values": {"str": 19, "dex": 8}}).issues[0]["text"] == "Strength: from 3 to 18"
    assert run({"method": "by_hand", "values": {"str": 18, "dex": 8}}).legal


# -- through the API ----------------------------------------------------------------------------------------------------


def _setup(api, client, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    command = f"/api/sagas/{saga_id}/template/command"

    def post(cmd, **args):
        return client.post(command, headers=dm, json={"name": cmd, "args": args})

    for name in ("Class", "Gene", "Skill"):
        assert post("archetype_category.add", name=name).status_code == 200
    assert post("archetype_category.update", key="skill", changes={"hidden": True}).status_code == 200
    for name, type_ in (("Constitution", "number"), ("Athletics", "number")):
        assert post("variable.add", kind="character", variable={"name": name, "type": type_}).status_code == 200
    for name, category in (("Werewolf", "class"), ("Wolf Form", "gene"), ("Long Stride", "gene"), ("Athletics skill", "skill")):
        assert post("archetype.add", name=name, category=category).status_code == 200
    assert post("archetype.update", key="werewolf", changes={
        "max_level": 5, "text": "A human who carries the wolf.",
        "features": [{"level": 1, "name": "Frenzy", "text": "You may enter a Frenzy.", "activation": "Bonus Action"}],
        "bonuses": [{"variable": "level", "amount": {"formula": "level"}},
                    {"variable": "hp", "amount": {"formula": "12 + constitution + (level - 1) * (7 + constitution)"}}],
        "slots": [{"name": "Genes", "mode": "points", "amount": 2, "by_level": [{"level": 2, "value": 3}], "from": {"category": "gene"}}],
    }).status_code == 200
    assert post("archetype.update", key="wolf_form", changes={"cost": 2, "activation": "Bonus Action"}).status_code == 200
    assert post("archetype.update", key="long_stride", changes={
        "max_level": 3, "requires": [{"kind": "value", "variable": "level", "at_least": 2, "from_level": 2}]}).status_code == 200
    assert post("archetype.update", key="athletics_skill", changes={"bonuses": [{"variable": "athletics", "amount": 1}]}).status_code == 200
    assert post("creation.set", changes={
        "slots": [{"name": "Class", "from": {"category": "class"}}, {"name": "Skills", "from": {"category": "skill"}}],
        "scores": {"variables": ["constitution"], "methods": [{"kind": "manual", "min": 0, "max": 5}]}}).status_code == 200
    thorin = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={"kind": "character", "type": "pc", "attributes": {
        "name": "Thorin", "controllers": [ana_id], "level": 0, "hp": {"current": 0, "max": 0}}, "visibility": {"groups": [], "members": [], "owner": True}})
    return saga_id, dm, ana, post, thorin


def test_the_templates_building_rules_are_checked(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    tpl = api.ok("GET", f"/api/sagas/{saga_id}/template", dm)["template"]
    werewolf = next(a for a in tpl["archetypes"] if a["key"] == "werewolf")
    assert werewolf["slots"][0]["key"] == "genes" and werewolf["features"][0]["activation"] == "Bonus Action"
    assert tpl["creation"]["slots"][0]["key"] == "class" and tpl["creation"]["scores"]["methods"][0]["key"] == "by_hand"
    assert next(c for c in tpl["archetype_categories"] if c["key"] == "skill")["hidden"] is True
    # A bonus on something that isn't a number; a formula reading an unknown name; a choice from nowhere; a
    # requirement on an unknown archetype; what it gives at a level the other lacks
    for changes in ({"bonuses": [{"variable": "name", "amount": 1}]}, {"bonuses": [{"variable": "hp", "amount": {"formula": "wisdom"}}]},
                    {"slots": [{"name": "Things", "from": {"category": "nope"}}]}, {"slots": [{"name": "Things"}]},
                    {"requires": [{"kind": "has", "key": "nope"}]}, {"grants": [{"key": "wolf_form", "at": 3}]},
                    {"slots": [{"name": "A", "from": {"category": "gene"}}, {"name": "A", "key": "a", "from": {"category": "gene"}}]}):
        response = post("archetype.update", key="werewolf", changes=changes)
        assert response.status_code == 400, changes
    assert post("creation.set", changes={"scores": {"variables": ["name"], "methods": [{"kind": "manual"}]}}).status_code == 400
    # An archetype something points to stays; a variable a bonus uses too
    assert post("archetype.update", key="werewolf", changes={"grants": [{"level": 2, "key": "wolf_form"}]}).status_code == 200
    assert "Werewolf points to Wolf Form" in post("archetype.delete", key="wolf_form").json()["detail"]
    assert post("variable.delete", kind="character", key="athletics").status_code == 400
    # The ruleset every member reads carries them
    ruleset = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", ana)
    assert ruleset["creation"]["slots"][1]["name"] == "Skills"
    assert next(a for a in ruleset["archetypes"] if a["key"] == "werewolf")["text"] == "A human who carries the wolf."


def test_a_build_is_worked_out_and_saved(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    # Nothing saved by a check: what's left to choose
    check = api.ok("POST", f"{url}/build", dm, json={})
    assert sorted(i["text"] for i in check["issues"]) == ["Class: 1 pick left", "Generate its scores", "Skills: 1 pick left"]
    build = {"picks": {"*:class": [{"key": "werewolf", "level": 1}], "*:skills": [{"key": "athletics_skill"}],
                       "werewolf:genes": [{"key": "wolf_form"}]},
             "scores": {"method": "by_hand", "values": {"constitution": 2}}}
    check = api.ok("POST", f"{url}/build", dm, json={"build": build})
    assert check["legal"] and {c["name"]: c["to"] for c in check["changes"]}["HP"] == {"current": 14, "max": 14}
    assert api.ok("GET", url, dm)["archetypes"] == []
    # Saved: its archetypes, its values with its bonuses (level 1, 12 + 2 HP, its skill, its score)
    got = api.ok("PATCH", url, dm, json={"build": build})
    assert [a["key"] for a in got["archetypes"]] == ["werewolf", "wolf_form", "athletics_skill"]
    values = got["attributes"]
    assert (values["level"], values["hp"], values["constitution"], values["athletics"]) == (1, {"current": 14, "max": 14}, 2, 1)
    assert got["build"]["baked"] == {"level": 1, "hp": 14, "constitution": 2, "athletics": 1}
    # Hurt, then level 2: 9 more Hit Points, what it lost stays lost; a gene point to spend
    api.ok("PATCH", url, dm, json={"attributes": {"hp": {"current": 4, "max": 14}}})
    build["picks"]["*:class"] = [{"key": "werewolf", "level": 2}]
    got = api.ok("PATCH", url, dm, json={"build": build})
    assert got["attributes"]["hp"] == {"current": 13, "max": 23} and got["attributes"]["level"] == 2
    assert [i["text"] for i in api.ok("POST", f"{url}/build", dm, json={})["issues"]] == ["Werewolf: Genes: 1 point left"]
    # Its Constitution changed by hand: its Hit Points follow
    got = api.ok("PATCH", url, dm, json={"attributes": {"constitution": 3}})
    assert got["attributes"]["hp"]["max"] == 25
    # The DM saves a build that isn't allowed (its issues say so); what its class added goes with the class
    build["picks"]["werewolf:genes"] = [{"key": "wolf_form"}, {"key": "long_stride", "level": 3}]
    got = api.ok("PATCH", url, dm, json={"build": build})
    assert "Werewolf: Genes: 5 points used of 3" in [i["text"] for i in api.ok("POST", f"{url}/build", dm, json={})["issues"]]
    got = api.ok("PATCH", url, dm, json={"build": {"picks": {}, "scores": None}})
    assert got["archetypes"] == [] and got["attributes"]["level"] == 0 and got["attributes"]["hp"]["max"] == 0
    assert got["attributes"]["constitution"] == 1  # 3 by hand, less the 2 it had generated


def test_who_builds_and_archetypes_by_hand(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    build = {"picks": {"*:class": [{"key": "werewolf", "level": 1}]}}
    # Its player sees its build, and changes it with a token from the DM (plan 105): until then its choices are locked
    assert "build" in api.ok("GET", url, ana)
    assert api.ok("POST", f"{url}/build", ana, json={})["session"]["problem"].startswith("This character is locked")
    assert client.patch(url, headers=ana, json={"build": build}).status_code == 403
    api.ok("POST", f"/api/sagas/{saga_id}/tokens/characters/{thorin['id']}/reset", dm, json={})
    api.ok("PATCH", url, dm, json={"attributes": {"level": 0}})
    assert api.ok("PATCH", url, ana, json={"build": build})["archetypes"] == [{"key": "werewolf", "level": 1}]
    # A player's build must be allowed (to-dos are fine, errors aren't)
    wrong = {"picks": {"*:class": [{"key": "werewolf", "level": 1}], "werewolf:genes": [{"key": "long_stride", "level": 2}]}}
    refused = client.patch(url, headers=ana, json={"build": wrong})
    assert refused.status_code == 400 and refused.json()["detail"] == "Long Stride needs Level 2"
    # Another player's character: never
    bob_id, bob = api.member(saga_id, dm, "bob")
    assert client.patch(url, headers=bob, json={"build": build}).status_code in (403, 404)
    # Not even "by hand": a player's build keeps the archetypes the DM gave, no more
    sneaky = api.ok("PATCH", url, ana, json={"build": {**build, "manual": [{"key": "athletics_skill", "level": 1}]}})
    assert [a["key"] for a in sneaky["archetypes"]] == ["werewolf"]
    # The DM gives its archetypes as a list: what its choices give stays chosen, the rest is by hand, with its bonuses
    got = api.ok("PATCH", url, dm, json={"archetypes": [{"key": "werewolf", "level": 1}, {"key": "athletics_skill", "level": 1}]})
    assert [a["key"] for a in got["archetypes"]] == ["werewolf", "athletics_skill"] and got["attributes"]["athletics"] == 1
    assert got["build"]["manual"] == [{"key": "athletics_skill", "level": 1}]
    assert client.patch(url, headers=dm, json={"archetypes": [{"key": "nope", "level": 1}]}).status_code == 400
    # A new character made with its build
    made = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={
        "kind": "character", "type": "pc", "attributes": {"name": "Mira", "level": 0, "hp": {"current": 0, "max": 0}}, "visibility": {"groups": [], "members": []},
        "build": {"picks": {"*:class": [{"key": "werewolf", "level": 3}]}}})
    assert made["attributes"]["level"] == 3 and made["attributes"]["hp"]["max"] == 26
    # A build for a character not made yet
    fresh = api.ok("POST", f"/api/sagas/{saga_id}/build", dm, json={"type": "pc", "build": build})
    assert [a["key"] for a in fresh["archetypes"]] == ["werewolf"]


def test_bonuses_stay_right_through_levels_removals_and_older_characters(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    # A variable of the archetype's own that changes by level, with a bonus on it from another archetype
    assert post("variable.add", kind="archetype", type="werewolf", variable={"name": "Stamina", "type": "counter"}).status_code == 200
    assert post("variable.update", kind="archetype", type="werewolf", key="stamina", changes={
        "default": {"current": 10, "max": 10}, "by_level": [{"level": 2, "value": 12}]}).status_code == 200
    assert post("archetype.update", key="wolf_form", changes={"bonuses": [{"variable": "stamina", "amount": 3}]}).status_code == 200
    build = lambda level, genes=True: {"picks": {"*:class": [{"key": "werewolf", "level": level}],  # noqa: E731
                                                 **({"werewolf:genes": [{"key": "wolf_form"}]} if genes else {})}}
    got = api.ok("PATCH", url, dm, json={"build": build(1)})
    assert got["attributes"]["stamina"] == {"current": 13, "max": 13}
    # Spent stamina stays spent through a save that changes nothing, and through a level: 12 at level 2, and the 3
    api.ok("PATCH", url, dm, json={"attributes": {"stamina": {"current": 4, "max": 13}}})
    assert api.ok("PATCH", url, dm, json={"build": build(1)})["attributes"]["stamina"] == {"current": 4, "max": 13}
    assert api.ok("PATCH", url, dm, json={"build": build(2)})["attributes"]["stamina"] == {"current": 6, "max": 15}
    # The gene goes: its 3 with it; the class goes and returns with the gene: the 3 once, never twice
    assert api.ok("PATCH", url, dm, json={"build": build(2, genes=False)})["attributes"]["stamina"]["max"] == 12
    api.ok("PATCH", url, dm, json={"build": build(2)})
    api.ok("PATCH", url, dm, json={"build": {"picks": {}}})
    assert api.ok("PATCH", url, dm, json={"build": build(2)})["attributes"]["stamina"]["max"] == 15
    # A value typed in the same save as a level stays as typed where the level would set it
    got = api.ok("PATCH", url, dm, json={"build": build(1, genes=False), "attributes": {"stamina": {"current": 20, "max": 20}}})
    assert got["attributes"]["stamina"] == {"current": 20, "max": 20}
    # A character from before builds (archetypes, no build): they show as given by hand, and stay when it's built
    old = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={
        "kind": "character", "type": "pc", "attributes": {"name": "Old", "level": 0, "hp": {"current": 0, "max": 0}},
        "visibility": {"groups": [], "members": []}, "archetypes": [{"key": "athletics_skill", "level": 1}]})
    from db.session import SessionLocal
    from models import Resource

    with SessionLocal() as db:  # as the migration leaves them
        row = db.get(Resource, old["id"])
        row.build = None
        db.commit()
    old_url = f"/api/sagas/{saga_id}/resources/{old['id']}"
    assert api.ok("GET", old_url, dm)["build"]["manual"] == [{"key": "athletics_skill", "level": 1}]
    assert [a["key"] for a in api.ok("POST", f"{old_url}/build", dm, json={})["archetypes"]] == ["athletics_skill"]
    # A build of a type that isn't one
    assert client.post(f"/api/sagas/{saga_id}/build", headers=dm, json={"type": ["pc"], "build": {}}).status_code == 400
