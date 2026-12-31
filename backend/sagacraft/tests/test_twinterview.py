"""Plan 102: the DnD Twinterview Lite template (built from the Twilight Interview book by
backend/scripts/build_twinterview_template.py): it loads, a character of each class builds legally with the book's
numbers, and its resources are tracked by its actions."""
import json
import pathlib

from domain import build as rules
from domain import saga_template as tpl
from domain import template_parts as parts
from domain.archetypes import apply_levels, variables_for
from domain.ruleset import default_value
from tests.conftest import twinterview_ruleset

FILE = pathlib.Path(__file__).resolve().parent.parent / "rulesets" / "archive" / "dnd_twinterview_lite.json"
ARRAY = {"strength": 15, "constitution": 14, "dexterity": 13, "wisdom": 12, "charisma": 10, "intelligence": 8}
COMMON = {"*:background": [{"key": "background_soldier"}], "*:skills": [{"key": "skill_perception"}, {"key": "skill_stealth"}],
          "*:increases": [{"key": "increase_strength", "level": 2}, {"key": "increase_constitution", "level": 1}]}


def _ruleset():
    return tpl.check(parts.flat(json.loads(FILE.read_text(encoding="utf-8"))))


def _build(ruleset, picks, scores=ARRAY):
    base = ruleset.type_def("character", "pc")

    def state(archetypes):
        attrs = [*base.attributes, *variables_for(ruleset.archetypes, archetypes)]
        values = {a.key: default_value(a) for a in base.attributes}
        return apply_levels(ruleset.archetypes, [], archetypes, values), {a.key: a.type for a in attrs}

    background = ruleset.archetypes[picks["*:background"][0]["key"]]
    picks = {**picks, f"{background.key}:skill": [{"key": background.slots[0]["from"]["keys"][0]}]}
    return rules.evaluate(ruleset.archetypes, ruleset.creation,
                          rules.clean_build({"picks": picks, "scores": {"method": "standard_array", "values": scores}}), state,
                          {a.key: a.name for a in base.attributes})


def test_the_template_ships_and_holds_the_book():
    ruleset = twinterview_ruleset()
    assert ruleset.name == "DnD Twinterview Lite"
    by_category = {}
    for archetype in ruleset.archetypes.values():
        by_category[archetype.category] = by_category.get(archetype.category, 0) + 1
    assert by_category["class"] == 4 and by_category["gene"] == 41 and by_category["secret"] == 64 and by_category["background"] == 42
    assert by_category["lineage"] == 6 and by_category["dominion"] == 9 and by_category["discipline"] == 4 and by_category["skill"] == 18
    werewolf = ruleset.archetypes["werewolf"]
    assert [f["name"] for f in werewolf.features if f["level"] == 1][:3] == ["Beast Form", "Natural Weapons", "Feral Defense"]
    assert [s["key"] for s in ruleset.creation["slots"]] == ["class", "background", "skills", "increases"]
    # Every character sheet number the book names: scores, modifiers, saves, skills
    keys = {a.key for a in ruleset.type_def("character", "pc").attributes}
    assert {"strength", "strength_mod", "save_modifier.wisdom", "skill_modifier.stealth", "check.strength", "proficiency_bonus", "ac", "hit_dice"} <= keys
    # A file in the four parts
    assert set(json.loads(FILE.read_text(encoding="utf-8"))["parts"]) == set(parts.PARTS)


def test_a_character_of_each_class_builds_legally():
    ruleset = _ruleset()
    # Werewolf 1: 17 Strength, 15 Constitution: 12 + 2 Hit Points, 10 stamina, 2 Shapeshifts, a free form and 2 gene points
    wolf = _build(ruleset, {**COMMON, "*:class": [{"key": "werewolf", "level": 1}], "werewolf:beast_form": [{"key": "gene_werewolf_form"}],
                            "werewolf:genes": [{"key": "gene_wall_crawler"}]})
    assert wolf.issues == [], wolf.issues
    v = wolf.values
    assert (v["strength"], v["constitution"], v["level"], v["hp"]["max"], v["hit_dice"]["max"]) == (17, 15, 1, 14, 1)
    assert v["stamina"] == {"current": 10, "max": 10} and v["shifts"]["max"] == 2 and v["frenzy_damage"] == "1d4"
    assert (v["save.strength"], v["save.constitution"], v["skill.perception"], v["skill.arcana"]) == (1, 1, 1, 0)
    # Level 5: 14 + 4 x 9 Hit Points, 6 gene points, its 3rd-level node and its 4th-level increases to choose; a
    # level-5 gene is allowed now; the stamina gene raises its maximum
    wolf5 = _build(ruleset, {**COMMON, "*:class": [{"key": "werewolf", "level": 5}], "werewolf:beast_form": [{"key": "gene_werewolf_form"}],
                             "werewolf:genes": [{"key": "gene_crippling_bite"}, {"key": "gene_deep_lungs", "level": 1}, {"key": "gene_wall_crawler"}],
                             "werewolf:node_3": [{"key": "node_werewolf_alpha"}],
                             "werewolf:improvements": [{"key": "increase_strength", "level": 2}]})
    assert wolf5.issues == [], wolf5.issues
    assert wolf5.values["hp"]["max"] == 14 + 4 * 9 and wolf5.values["strength"] == 19 and wolf5.values["stamina"]["max"] == 13
    assert wolf5.values["stamina_recovery"] == 2 and wolf5.values["shifts"]["max"] == 2
    early = _build(ruleset, {**COMMON, "*:class": [{"key": "werewolf", "level": 1}], "werewolf:beast_form": [{"key": "gene_wolf_form"}],
                             "werewolf:genes": [{"key": "gene_crippling_bite"}]})
    assert "Crippling Bite needs Werewolf 5" in [i["text"] for i in early.issues]
    # Vampire 1: a lineage with its six slots, a Dominion's first rank free, 3 gift points (a spell and a gift)
    vampire = _build(ruleset, {**COMMON, "*:class": [{"key": "vampire", "level": 1}], "vampire:lineage": [{"key": "lineage_ashen"}],
                               "vampire:dominion": [{"key": "dominion_flame"}],
                               "vampire:gifts": [{"key": "spell_hellspark"}, {"key": "gift_marble_flesh"}]})
    assert vampire.issues == [], vampire.issues
    levels = {a["key"]: a["level"] for a in vampire.archetypes}
    assert levels["dominion_flame"] == 1 and {"trait_ashen_sun", "trait_ashen_bite", "trait_ashen_newborn"} <= set(levels)
    assert vampire.values["blood"] == {"current": 12, "max": 12} and vampire.values["spell_cost"] == 3 and vampire.values["hp"]["max"] == 10
    # A second Dominion rank needs level 5; another Dominion's spell needs that Dominion
    for picks, why in (([{"key": "dominion_flame", "level": 1}], "Dominion of Flame needs Vampire 5"),
                       ([{"key": "spell_" + next(a.key for a in ruleset.archetypes.values() if a.category == "spell" and "frost" in a.tags)[6:]}],
                        "needs Dominion of Frost")):
        bad = _build(ruleset, {**COMMON, "*:class": [{"key": "vampire", "level": 1}], "vampire:lineage": [{"key": "lineage_ashen"}],
                               "vampire:dominion": [{"key": "dominion_flame"}], "vampire:gifts": picks})
        assert any(why in i["text"] for i in bad.issues), (why, bad.issues)
    # A dhampir chooses slot by slot
    dhampir = _build(ruleset, {**COMMON, "*:class": [{"key": "vampire", "level": 1}], "vampire:lineage": [{"key": "lineage_dhampir"}],
                               "vampire:dominion": [{"key": "dominion_flame"}], "vampire:gifts": [{"key": "spell_hellspark"}, {"key": "gift_marble_flesh"}],
                               "lineage_dhampir:sun": [{"key": "trait_mortal_sun"}], "lineage_dhampir:sleep": [{"key": "trait_mortal_sleep"}],
                               "lineage_dhampir:bite": [{"key": "trait_ashen_bite"}], "lineage_dhampir:flesh": [{"key": "trait_ashen_flesh"}],
                               "lineage_dhampir:mark": [{"key": "trait_mortal_mark"}]})
    assert dhampir.issues == [], dhampir.issues
    # Hunter 1: one more skill, a Discipline's first rank free, 2 talent points; supplies by level
    hunter = _build(ruleset, {**COMMON, "*:class": [{"key": "hunter", "level": 1}], "hunter:skill": [{"key": "skill_survival"}],
                              "hunter:discipline": [{"key": "discipline_galvanics"}],
                              "hunter:talents": [{"key": "art_spark_gun"}, {"key": "art_charged_bolts"}]})
    assert hunter.issues == [], hunter.issues
    assert hunter.values["supplies"] == {"current": 2, "max": 2} and hunter.values["hp"]["max"] == 12 and hunter.values["quarry_die"] == "d6"
    # Occultist 1: two more skills, Expertise in two skills it has, two secrets; analysis starts empty
    occultist = _build(ruleset, {**COMMON, "*:class": [{"key": "occultist", "level": 1}],
                                 "occultist:skills": [{"key": "skill_arcana"}, {"key": "skill_investigation"}],
                                 "occultist:expertise": [{"key": "skill_arcana"}, {"key": "skill_perception"}],
                                 "occultist:secrets": [{"key": "secret_blood_count"}, {"key": "secret_break_the_thrall"}]})
    assert occultist.issues == [], occultist.issues
    assert occultist.values["skill.arcana"] == 2 and occultist.values["skill.perception"] == 2 and occultist.values["skill.stealth"] == 1
    assert occultist.values["analysis"] == {"current": 0, "max": 5} and occultist.values["forethought"] == 2
    # Expertise in a skill it isn't proficient in
    bad = _build(ruleset, {**COMMON, "*:class": [{"key": "occultist", "level": 1}],
                           "occultist:skills": [{"key": "skill_arcana"}, {"key": "skill_investigation"}],
                           "occultist:expertise": [{"key": "skill_history"}, {"key": "skill_perception"}],
                           "occultist:secrets": [{"key": "secret_blood_count"}, {"key": "secret_break_the_thrall"}]})
    assert any("History isn't something it already has" in i["text"] for i in bad.issues)


def test_a_saga_plays_it(api, client, root):
    file = json.loads(FILE.read_text(encoding="utf-8"))
    made = client.post("/api/system/sagas", headers=root, json={"name": "Night", "admin_login": "night-dm", "admin_password": "dm-pass", "template": file})
    assert made.status_code in (200, 201), made.text
    saga_id = made.json()["id"]
    dm = api.login("night-dm", "dm-pass")
    build = {"picks": {**COMMON, "background_soldier:skill": [{"key": "skill_athletics"}], "*:class": [{"key": "vampire", "level": 5}],
                       "vampire:lineage": [{"key": "lineage_ashen"}], "vampire:dominion": [{"key": "dominion_flame"}],
                       "vampire:gifts": [{"key": "dominion_flame", "level": 1}, {"key": "spell_hellspark"}, {"key": "gift_marble_flesh"},
                                         {"key": "gift_deep_reservoir"}, {"key": "gift_spider_climb"}],
                       "vampire:node_3": [{"key": next(a["key"] for a in file["parts"]["rules"]["archetypes"] if a["key"].startswith("node_vampire_"))}],
                       "vampire:improvements": [{"key": "increase_dexterity", "level": 2}]},
             "scores": {"method": "standard_array", "values": ARRAY}}
    mira = api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={
        "kind": "character", "type": "pc", "attributes": {"name": "Mira"}, "visibility": {"groups": [], "members": []}, "build": build})
    url = f"/api/sagas/{saga_id}/resources/{mira['id']}"
    assert api.ok("POST", f"{url}/build", dm, json={})["issues"] == []
    values = mira["attributes"]
    assert values["level"] == 5 and values["blood"] == {"current": 16, "max": 16} and values["spell_cost"] == 2 and values["dexterity"] == 15
    assert values["hp"]["max"] == 8 + 2 + 4 * (5 + 2)
    # Its actions: its class's, its ranks' (I and II, not III), none of the other classes'
    actions = {a["key"]: a for a in api.ok("GET", f"{url}/actions", dm)["actions"]}
    assert {"feed", "blood_mending", "cast_rank_1", "cast_rank_2", "long_rest", "short_rest", "bloodbound_rest"} <= set(actions)
    assert not {"cast_rank_3", "shapeshift", "use_an_art", "subvert", "nights_toll", "spend_hit_die_werewolf"} & set(actions)
    assert actions["feed"]["activation"] == "Bonus Action"
    # A rank II spell at level 5: 2 + 2 blood; the long rest takes the night's toll
    api.ok("POST", f"{url}/actions/cast_rank_2", dm)
    assert api.ok("GET", url, dm)["attributes"]["blood"]["current"] == 12
    api.ok("POST", f"{url}/actions/long_rest", dm)
    assert api.ok("GET", url, dm)["attributes"]["blood"]["current"] == 10
    api.ok("POST", f"{url}/actions/feed", dm)
    assert api.ok("GET", url, dm)["attributes"]["blood"]["current"] == 11


def test_every_themes_plan_builds_legally():
    """Plan 109: "Fill in from its plan" at a low, a middle and the plans' level: never anything not allowed, and
    at the plans' level most of them taken (the rest: picks the template gives fewer of)."""
    from domain import guidance

    ruleset = _ruleset()
    base = ruleset.type_def("character", "pc")

    def state(archetypes):
        attrs = [*base.attributes, *variables_for(ruleset.archetypes, archetypes)]
        values = {a.key: default_value(a) for a in base.attributes}
        return apply_levels(ruleset.archetypes, [], archetypes, values), {a.key: a.type for a in attrs}

    def work(build):
        return rules.evaluate(ruleset.archetypes, ruleset.creation, build, state, {a.key: a.name for a in base.attributes})

    themes = ruleset.guidance["themes"]
    assert len(themes) == 31 and all(t["plan"] and t["tags"] and t["scores"] for t in themes)
    assert ruleset.creation["level"] == {"slots": ["class"]}
    for theme in themes:
        for level in (1, 5, 11):
            build = guidance.take_plan(ruleset.creation, rules.clean_build({}), theme, work, level)
            result = work(build)
            assert not [i for i in result.issues if i["level"] == "error"], (theme["key"], level)
            assert rules.total_level(ruleset.creation, build) == level and build["scores"]["values"] == theme["scores"]
            if level == 11:
                have = {a["key"]: a["level"] for a in result.archetypes}
                taken = sum(1 for step in theme["plan"] if have.get(step["key"], 0) >= step["level"])
                assert taken >= len(theme["plan"]) * 0.7, (theme["key"], taken, len(theme["plan"]))
    # Archetypes carry the tags themes like
    assert "shapeshift" in ruleset.archetypes["gene_wolf_form"].tags


def test_only_players_characters_are_built():
    """Plan 113: a creation names the character types built with it; the others have none (an NPC: values typed)."""
    import copy

    import pytest

    from domain import build as rules
    from domain.ruleset import Ruleset, RulesetError

    ruleset = twinterview_ruleset()
    assert ruleset.creation["types"] == ["pc"]
    assert ruleset.creation_for("pc") is ruleset.creation
    npc = ruleset.creation_for("npc")
    assert (npc["slots"], npc["scores"], npc["level"]) == ([], None, None)
    # Nothing to choose, nothing wrong: an NPC's values are typed, its archetypes given by hand
    base = ruleset.type_def("character", "npc")

    def state(archetypes):
        attrs = [*base.attributes, *variables_for(ruleset.archetypes, archetypes)]
        values = {a.key: default_value(a) for a in base.attributes}
        return apply_levels(ruleset.archetypes, [], archetypes, values), {a.key: a.type for a in attrs}

    result = rules.evaluate(ruleset.archetypes, npc, rules.clean_build({"picks": {}, "scores": None, "manual": [{"key": "werewolf", "level": 2}]}, trusted=True),
                            state, {a.key: a.name for a in base.attributes})
    assert [i for i in result.issues if i["level"] in ("todo", "error") and i["path"].startswith("*")] == []
    assert {"key": "werewolf", "level": 2} in result.archetypes
    # Every type named is the same as none named; a type the template doesn't have is refused
    every = copy.deepcopy(parts.flat(json.loads(FILE.read_text(encoding="utf-8"))))
    every["creation"]["types"] = ["pc", "dm", "npc"]
    assert Ruleset(every).creation["types"] is None
    every["creation"]["types"] = ["dragon"]
    with pytest.raises(RulesetError):
        Ruleset(every)
