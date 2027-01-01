"""Plan 121: the DnD Basic template (backend/scripts/build_dnd_basic_template.py): the light D&D chassis with its
modules (the classes, the spell books of a pack, Twilight Interview). It loads, a caster builds with its table's
numbers, and what a module holds is there only while the module is on."""
import copy
import json
import pathlib

from domain import actions as action_rules
from domain import build as rules
from domain import saga_template as tpl
from domain import template_parts as parts
from domain.archetypes import apply_levels, variables_for
from domain.ruleset import default_value, load_rulesets

FILE = pathlib.Path(__file__).resolve().parent.parent / "rulesets" / "dnd_basic.json"
SCORES = {"intelligence": 15, "constitution": 14, "dexterity": 13, "wisdom": 12, "charisma": 10, "strength": 8}
COMMON = {"*:skills": [{"key": "skill_arcana"}, {"key": "skill_history"}],
          "*:increases": [{"key": "increase_intelligence", "level": 2}, {"key": "increase_constitution", "level": 1}]}


def _doc(**on):
    doc = parts.flat(json.loads(FILE.read_text(encoding="utf-8")))
    for module in doc["modules"]:
        if module["key"] in on:
            module["on"], module["declared"] = on[module["key"]], bool(module.get("declaration")) and on[module["key"]]
    return doc


def _build(ruleset, picks):
    base = ruleset.type_def("character", "pc")

    def state(archetypes):
        attrs = [*base.attributes, *variables_for(ruleset.archetypes, archetypes)]
        values = {a.key: default_value(a) for a in base.attributes}
        return apply_levels(ruleset.archetypes, [], archetypes, values), {a.key: a.type for a in attrs}

    return rules.evaluate(ruleset.archetypes, ruleset.creation,
                          rules.clean_build({"picks": {**COMMON, **picks}, "scores": {"method": "standard_array", "values": SCORES}}),
                          state, {a.key: a.name for a in base.attributes})


def test_the_template_ships_with_its_modules():
    ruleset = load_rulesets()["dnd_basic"]
    assert ruleset.name == "DnD Basic"
    modules = {m["key"]: m for m in ruleset.modules}
    assert modules["dnd_classes"]["on"] and not modules["twilight"]["on"]
    books = [m for m in ruleset.modules if m["group"] == "Spell books"]
    assert len(books) >= 3 and all(not m["on"] and m["declaration"] and m["requires"] == ["dnd_classes"] for m in books)
    classes = sorted(a.key for a in ruleset.archetypes.values() if a.category == "class")
    assert classes == ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"]
    assert "dnd_spell" not in {c["key"] for c in ruleset.archetype_categories}  # no book on: no spells
    assert [s["key"] for s in ruleset.creation["slots"]] == ["class", "skills", "increases"]
    assert "frenzy" not in {c["key"] for c in ruleset.conditions} and "use_rage" in {a["key"] for a in ruleset.actions}
    assert [s["key"] for s in ruleset.archetypes["wizard"].slots] == ["improvements"]  # nothing to pick spells from yet
    assert set(json.loads(FILE.read_text(encoding="utf-8"))["parts"]) >= set(parts.PARTS)
    # What a new Saga copies is the whole template, the modules that are off included
    assert "werewolf" in {a["key"] for a in ruleset.data["archetypes"]}
    assert "spells" in [s["key"] for a in ruleset.data["archetypes"] if a["key"] == "wizard" for s in a["slots"]]


def test_casters_build_with_their_tables():
    ruleset = tpl.check(_doc())
    # Wizard 5: Intelligence 17 (+3), Constitution 15 (+2): 6 + 2 + 4 x (4 + 2) Hit Points; slots 4 / 3 / 2; DC 8 + 3 + 3
    wizard = _build(ruleset, {"*:class": [{"key": "wizard", "level": 5}], "wizard:improvements": [{"key": "increase_intelligence", "level": 2}]})
    assert wizard.issues == [], wizard.issues
    v = wizard.values
    assert (v["intelligence"], v["level"], v["hp"]["max"], v["hit_dice"]["max"]) == (19, 5, 8 + 4 * 6, 5)
    assert [v[f"spell_slots_{n}"]["max"] for n in (1, 2, 3)] == [4, 3, 2] and "spell_slots_4" not in v
    assert (v["spell_dc"], v["spell_attack"], v["cantrips_known"], v["spells_prepared"]) == (8 + 3 + 4, 3 + 4, 4, 4 + 5)
    assert (v["save.intelligence"], v["save.wisdom"], v["save.strength"], v["arcane_recovery"]["max"]) == (1, 1, 0, 1)
    # A half caster starts at level 2; a paladin's pool is five times its level
    paladin = _build(ruleset, {"*:class": [{"key": "paladin", "level": 1}]}).values
    assert "spell_slots_1" not in paladin and "spell_dc" not in paladin and paladin["lay_on_hands"]["max"] == 5
    paladin = _build(ruleset, {"*:class": [{"key": "paladin", "level": 5}], "paladin:improvements": [{"key": "increase_charisma", "level": 2}]}).values
    assert [paladin[f"spell_slots_{n}"]["max"] for n in (1, 2)] == [4, 2] and paladin["lay_on_hands"]["max"] == 25
    assert paladin["sacred_oath"]["max"] == 1
    # A warlock has pact slots, not the others'
    warlock = _build(ruleset, {"*:class": [{"key": "warlock", "level": 3}]}).values
    assert warlock["pact_slots"]["max"] == 2 and warlock["pact_slot_level"] == 2 and "spell_slots_1" not in warlock
    assert warlock["spells_prepared"] == 4 and warlock["cantrips_known"] == 2
    # Classes without magic count their own things
    barbarian = _build(ruleset, {"*:class": [{"key": "barbarian", "level": 6}], "barbarian:improvements": [{"key": "increase_strength", "level": 2}]}).values
    assert barbarian["rage"]["max"] == 4 and barbarian["rage_damage"] == "+2" and "spell_dc" not in barbarian
    monk = _build(ruleset, {"*:class": [{"key": "monk", "level": 7}], "monk:improvements": [{"key": "increase_dexterity", "level": 2}]}).values
    assert monk["ki"]["max"] == 7 and monk["martial_arts_die"] == "d6"
    # The rests bring them back: each by its own hidden action, which runs after the rest (plan 146)
    actions = {a["key"]: a for a in ruleset.actions}
    assert actions["long_rest"]["triggers"] == [] and actions["short_rest"]["triggers"] == []
    reached = {a["key"] for a in action_rules.followers(ruleset.actions, "long_rest")}
    assert {"restore_spell_slots_9", "restore_rage", "restore_ki", "restore_pact_slots"} <= reached
    short = {a["key"] for a in action_rules.followers(ruleset.actions, "short_rest")}
    assert "restore_pact_slots" in short and "restore_ki" in short and "restore_rage" not in short and "restore_spell_slots_1" not in short
    assert all(action_rules.loop_through(ruleset.actions, a["key"]) is None for a in ruleset.actions)
    assert actions["cast_slot_3"]["costs"][0]["variable"] == "spell_slots_3" and actions["cast_slot_3"]["min_level"] == 3


def test_a_spell_book_brings_its_spells_once_declared():
    doc = _doc()
    book = next(m for m in doc["modules"] if m["group"] == "Spell books")
    from domain import modules

    try:
        tpl.check({**doc, "modules": [{**m, "on": True} if m["key"] == book["key"] else m for m in doc["modules"]]})
        raise AssertionError("a book goes on only with its declaration")
    except Exception as error:  # noqa: BLE001
        assert "declaration" in str(error)
    ruleset = tpl.check({**doc, "modules": modules.switch(doc["modules"], book["key"], True, declared=True)})
    spells = [a for a in ruleset.archetypes.values() if a.category == "dnd_spell"]
    assert len(spells) > 50 and all(a.pack == "dnd_spells" and a.module == book["key"] for a in spells)
    assert ruleset.packs[0]["key"] == "dnd_spells" and ruleset.packs[0]["count"] == len(spells)
    slot = next(s for s in ruleset.archetypes["wizard"].slots if s["key"] == "spells")
    assert slot["from"] == {"categories": ["dnd_spell"], "tags": ["wizard"], "keys": []} and slot["optional"]
    mine = next(a for a in spells if "wizard" in a.tags and "level_1" in a.tags)
    wizard = _build(ruleset, {"*:class": [{"key": "wizard", "level": 1}], "wizard:spells": [{"key": mine.key}]})
    assert wizard.issues == [], wizard.issues
    assert mine.key in {a["key"] for a in wizard.archetypes}
    # The classes off: the books that need them go off too
    off = modules.switch(ruleset.modules, "dnd_classes", False)
    assert not any(m["on"] for m in off)


def test_twilight_interview_is_a_module():
    ruleset = tpl.check(_doc(twilight=True))
    classes = {a.key for a in ruleset.archetypes.values() if a.category == "class"}
    assert {"werewolf", "vampire", "hunter", "occultist", "wizard"} <= classes
    assert [s["key"] for s in ruleset.creation["slots"]] == ["class", "background", "skills", "increases"]
    assert {"frenzy", "on_watch"} <= {c["key"] for c in ruleset.conditions} and len(ruleset.guidance["themes"]) > 20
    actions = {a["key"]: a for a in ruleset.actions}
    assert {"werewolf_long_rest", "hunter_long_rest", "nights_toll", "restore_rage"} <= {a["key"] for a in action_rules.followers(ruleset.actions, "long_rest")}
    alone = tpl.check(_doc(twilight=True, dnd_classes=False))  # Twilight Interview on its own
    assert {a.key for a in alone.archetypes.values() if a.category == "class"} == {"werewolf", "vampire", "hunter", "occultist"}
    assert [a["key"] for a in action_rules.followers(alone.actions, "long_rest")] == ["werewolf_long_rest", "nights_toll", "hunter_long_rest"]
    everything = copy.deepcopy(_doc())
    for module in everything["modules"]:
        module["on"], module["declared"] = True, bool(module.get("declaration"))
    assert len(tpl.check(everything).archetypes) > 1300


def test_a_saga_plays_d_and_d_basic(api, client, root):
    saga = api.ok("POST", "/api/system/sagas", root, json={"name": "Basic", "ruleset_key": "dnd_basic", "admin_login": "dm",
                                                            "admin_password": "dm-pass", "admin_display_name": "The DM"})["id"]
    dm = api.login("dm", "dm-pass")
    base = f"/api/sagas/{saga}"
    # The Saga keeps the whole template: a book turned on brings the class's Spells choice
    run = lambda **args: api.ok("POST", f"{base}/template/command", dm, json={"name": "module.set", "args": args})  # noqa: E731
    view = run(key="xge", on=True, declared=True)
    assert next(m for m in view["template"]["modules"] if m["key"] == "xge")["on"]
    ruleset = api.ok("GET", f"{base}/ruleset", dm)
    stubs = [a for a in ruleset["archetypes"] if a.get("pack")]
    assert len(stubs) > 50 and set(stubs[0]) == {"key", "pack"} and ruleset["packs"][0]["count"] == len(stubs)
    pack = api.ok("GET", f"/api/packs/dnd_spells?v={ruleset['packs'][0]['version']}", dm)
    spell = next(e for e in pack["entries"] if e["module"] == "xge" and "wizard" in e["tags"] and "level_1" in e["tags"])
    build = {"picks": {**COMMON, "*:class": [{"key": "wizard", "level": 3}], "wizard:spells": [{"key": spell["key"]}]},
             "scores": {"method": "standard_array", "values": SCORES}}
    elara = api.ok("POST", f"{base}/resources", dm, json={"kind": "character", "type": "pc", "attributes": {"name": "Elara"}, "build": build})
    assert elara["attributes"]["spell_slots_2"] == {"current": 2, "max": 2}
    # Casting spends a slot; a Long Rest brings it back
    api.ok("POST", f"{base}/resources/{elara['id']}/actions/cast_slot_2", dm, json={})
    assert api.ok("GET", f"{base}/resources/{elara['id']}", dm)["attributes"]["spell_slots_2"]["current"] == 1
    api.ok("POST", f"{base}/resources/{elara['id']}/actions/long_rest", dm, json={})
    assert api.ok("GET", f"{base}/resources/{elara['id']}", dm)["attributes"]["spell_slots_2"]["current"] == 2
    # It comes with the Rest effect, which plays for a character's rests (plan 146)
    effects = api.ok("GET", f"{base}/action-effects", dm)["effects"]
    assert [(e["name"], sorted(p["key"] for p in e["plays"])) for e in effects] == [("Rest", ["long_rest", "short_rest"])]
    # The sheet: its slots and its spells, and nothing of the module that is off
    body = {i["key"]: i for i in api.ok("GET", f"{base}/resources/{elara['id']}/sheet", dm)["informative"] if i["region"] == "body"}
    assert {"spell_slots_1", "spell_slots_2", "spell_dc", "arcane_recovery", "@archetypes:dnd_spell"} <= set(body)
    assert [e["name"] for e in body["@archetypes:dnd_spell"]["value"]["entries"]] == [spell["name"]]
    assert "@archetypes:lineage" not in body and "@archetypes:background" not in body and "spell_slots_3" not in body


def test_importing_it_into_a_twilight_saga_turns_twilight_on(api, client, root, twinterview):
    """A Saga on the Twilight Interview template whose characters have Twilight archetypes takes DnD Basic: the Twilight
    Interview module goes on with the import (its characters need it), and says so."""
    saga = api.ok("POST", "/api/system/sagas", root, json={"name": "Dusk", "ruleset_key": "dnd_twinterview_lite", "admin_login": "dm2",
                                                            "admin_password": "dm-pass", "admin_display_name": "The DM"})["id"]
    dm = api.login("dm2", "dm-pass")
    base = f"/api/sagas/{saga}"
    hero = api.ok("POST", f"{base}/resources", dm, json={"kind": "character", "type": "pc", "attributes": {"name": "Vex"}})
    api.ok("PATCH", f"{base}/resources/{hero['id']}", dm, json={"archetypes": [{"key": "dominion_flame", "level": 1}]})
    preview = api.ok("POST", f"{base}/template/import/preview", dm, json={"builtin": "dnd_basic"})
    assert preview["problem"] is None and preview["modules_on"] == ["Twilight Interview"]
    result = api.ok("POST", f"{base}/template/import", dm, json={"builtin": "dnd_basic"})
    assert result["modules_on"] == ["Twilight Interview"]
    modules = {m["key"]: m["on"] for m in result["template"]["modules"]}
    assert modules["twilight"] and modules["dnd_classes"] and not modules["phb14"]
    assert any(p["key"] == "dominion_flame" for p in api.ok("GET", f"{base}/resources/{hero['id']}", dm)["archetypes"])
    # Nothing of its characters' in a module that is off: nothing is turned on
    api.ok("PATCH", f"{base}/resources/{hero['id']}", dm, json={"archetypes": []})
    again = api.ok("POST", f"{base}/template/import/preview", dm, json={"builtin": "dnd_basic"})
    assert again["problem"] is None and again["modules_on"] == []


def test_a_saga_keeps_the_whole_template_whatever_is_saved(api, client, root):
    """Importing DnD Basic and changing the template keep every module's entries and their tags: the classes go off
    and on, and Twilight Interview comes on later with everything it holds."""
    saga = api.ok("POST", "/api/system/sagas", root, json={"name": "Lite", "ruleset_key": "dnd_lite", "admin_login": "dm3",
                                                            "admin_password": "dm-pass", "admin_display_name": "The DM"})["id"]
    dm = api.login("dm3", "dm-pass")
    base = f"/api/sagas/{saga}"
    whole = _doc()
    tags = lambda doc: {a["key"]: a.get("module") for a in doc["actions"]}  # noqa: E731
    got = api.ok("POST", f"{base}/template/import", dm, json={"builtin": "dnd_basic"})["template"]
    assert tags(got) == tags(whole) and tags(got)["cast_slot_1"] == "dnd_classes"
    assert [(s["key"], s.get("module")) for s in got["creation"]["slots"]] == [(s["key"], s.get("module")) for s in whole["creation"]["slots"]]
    assert [t.get("module") for t in got["guidance"]["themes"]] == [t.get("module") for t in whole["guidance"]["themes"]]
    assert [c.get("module") for c in got["conditions"]] == [c.get("module") for c in whole.get("conditions") or []]
    run = lambda **args: api.ok("POST", f"{base}/template/command", dm, json={"name": "module.set", "args": args})["template"]  # noqa: E731
    off = run(key="dnd_classes", on=False)
    assert tags(off) == tags(whole)
    played = {a["key"] for a in api.ok("GET", f"{base}/ruleset", dm)["actions"]}
    assert "cast_slot_1" not in played and "long_rest" in played
    # Another change to the template, then the modules back on: nothing was lost
    api.ok("POST", f"{base}/template/command", dm, json={"name": "action.add", "args": {"name": "Wave", "on": "character"}})
    run(key="dnd_classes", on=True)
    on = run(key="twilight", on=True)
    assert {k: v for k, v in tags(on).items() if k in tags(whole)} == tags(whole)
    ruleset = api.ok("GET", f"{base}/ruleset", dm)
    assert "cast_slot_1" in {a["key"] for a in ruleset["actions"]} and any(a["key"] == "dominion_flame" for a in ruleset["archetypes"])
    assert any(s["key"] == "background" for s in ruleset["creation"]["slots"])
