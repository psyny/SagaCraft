"""Plan 112: variable categories (a variable per category and member, one formula for all), their named rolls on the
Dice roller (a request whose roller picks, a roll from the sheet)."""
import pytest

from domain import calculated
from domain import variable_categories as cats
from tests.test_dice import _party, _setup
from tests.test_stages import _live

LISTS = [{"name": "Skills", "members": [{"name": "Perception", "base": "level"}, {"name": "Sleight of Hand", "base": "initiative"}]}]
CATEGORIES = [
    {"key": "skill", "name": "Skill", "list": "skills", "label": "{member} proficiency", "view": ["admins", "players"],
     "edit": ["admins", "controllers"]},
    {"key": "skill_modifier", "name": "Skill modifier", "list": "skills", "type": "calculated", "label": "{member}",
     "formula": "floor((base - 10) / 2) + skill * 2", "view": ["admins", "players"],
     "rolls": [{"name": "Normal", "roll": "d20"}, {"name": "Advantage", "roll": "advantage"},
               {"name": "Flat", "roll": "d20", "add": False}, {"name": "Unknown", "roll": "d7"}]},
]


def test_lists_and_categories_become_variables():
    lists = cats.clean_lists(LISTS)
    assert [(m["key"], m["base"]) for m in lists[0]["members"]] == [("perception", "level"), ("sleight_of_hand", "initiative")]
    categories = cats.clean_categories(CATEGORIES, lists)
    assert categories[1]["edit"] == [] and [r["key"] for r in categories[1]["rolls"]] == ["normal", "advantage", "flat", "unknown"]
    variables = {v["key"]: v for v in cats.expand(lists, categories)}
    assert list(variables) == ["skill.perception", "skill.sleight_of_hand", "skill_modifier.perception", "skill_modifier.sleight_of_hand"]
    assert variables["skill.perception"]["name"] == "Perception proficiency" and variables["skill.perception"]["default"] == 0
    assert variables["skill_modifier.sleight_of_hand"]["calc"]["formula"] == "floor((initiative - 10) / 2) + skill.sleight_of_hand * 2"
    for bad in ([{**CATEGORIES[0], "list": "saves"}], [{**CATEGORIES[0], "label": "Skill"}], [{**CATEGORIES[0], "type": "text"}],
                [{**CATEGORIES[1], "formula": ""}], [CATEGORIES[0], CATEGORIES[0]], [{**CATEGORIES[0], "key": "Skill!"}],
                [{**CATEGORIES[1], "rolls": [{"name": "Normal"}]}]):
        with pytest.raises(cats.CategoryError):
            cats.clean_categories(bad, lists)
    with pytest.raises(cats.CategoryError):  # `base` needs every member's
        cats.expand(cats.clean_lists([{"name": "Skills", "members": [{"name": "Luck"}]}]), categories)


def test_formulas_read_a_categorys_variable():
    assert calculated.names_in("floor((wisdom - 10) / 2) + skill.perception * max(level, 1)") == {"wisdom", "skill.perception", "level"}
    assert calculated.evaluate("skill.perception * 2 + wisdom", {"skill.perception": 2, "wisdom": 3}) == 7
    assert calculated.names_in("skill.perception d6 + 1", dice=True) == {"skill.perception"}
    with pytest.raises(calculated.CalcError):
        calculated.names_in("a.b.c + 1")


def _categories(api, saga_id, dm, **changes):
    return api.ok("POST", f"/api/sagas/{saga_id}/template/command", dm, json={"name": "categories.set", "args": {"changes": changes}})


def test_a_sagas_categories(api, client, root):
    saga_id, dm, (ana_id, ana), bob, vic, stage_id, set_id = _setup(api, root)
    bob_id = next(m["id"] for m in api.ok("GET", f"/api/sagas/{saga_id}", dm)["members"] if m["display_name"] == "Bob")
    thorin, lia, goblin, heroes = _party(api, saga_id, dm, ana_id, bob_id)
    command = f"/api/sagas/{saga_id}/template/command"
    bad = client.post(command, headers=dm, json={"name": "categories.set", "args": {"changes": {"lists": LISTS, "categories": [
        {**CATEGORIES[1], "formula": "floor((base - 10) / 2) + nothing"}]}}})
    assert bad.status_code == 400 and "nothing" in bad.json()["detail"]
    data = _categories(api, saga_id, dm, lists=LISTS, categories=CATEGORIES)
    kept = data["template"]["kinds"]["character"]
    assert kept["lists"][0]["key"] == "skills" and [c["key"] for c in kept["categories"]] == ["skill", "skill_modifier"]
    ruleset = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", ana)
    character = ruleset["kinds"]["character"]
    assert [c["key"] for c in character["categories"]] == ["skill", "skill_modifier"]
    pc = {a["key"]: a for a in character["types"]["pc"]["attributes"]}
    assert pc["skill_modifier.perception"]["of_category"] == "skill_modifier" and pc["skill_modifier.perception"]["member"] == "perception"
    assert [r["name"] for r in pc["skill_modifier.perception"]["rolls"]] == ["Normal", "Advantage", "Flat", "Unknown"]
    # A mark set like any value; the modifier follows it and the member's base
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{thorin}", dm, json={"attributes": {"level": 14, "skill.perception": 2}})
    assert api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin}", ana)["attributes"]["skill_modifier.perception"] == 6

    # On the Dice roller: asked with no roll picked, whoever rolls picks one of the variable's rolls this roller has
    act, run_url = f"/api/sagas/{saga_id}/sets/{set_id}/act", f"/api/sagas/{saga_id}/sets/{set_id}/command"
    run = lambda name, **args: client.post(run_url, headers=dm, json={"name": name, "args": args})  # noqa: E731
    acts = lambda who, name, **args: client.post(act, headers=who, json={"name": name, "args": args})  # noqa: E731
    seen = lambda who: _live(api, saga_id, who)["sets"][0]["content"]  # noqa: E731
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    asked = {v["key"]: v for v in seen(dm)["ask"]["variables"]}
    assert asked["skill_modifier.perception"] == {"key": "skill_modifier.perception", "name": "Perception", "category": "Skill modifier",
                                                  "rolls": ["Normal", "Advantage", "Flat"]}
    assert asked["hp"]["category"] is None and asked["hp"]["rolls"] == []
    assert run("request.create", variable="hp", resource_ids=[thorin]).status_code == 400  # no named rolls: a roll is picked
    assert run("request.create", variable="skill_modifier.perception", resource_ids=[thorin], values=[12]).status_code == 200
    [request] = seen(ana)["requests"]
    assert request["label"] == "Perception" and [(c["key"], c["dice"], c["add"]) for c in request["choices"]] == [
        ("normal", "1d20", True), ("advantage", "2d20 (highest)", True), ("flat", "1d20", False)]
    prompt = request["prompts"][0]["id"]
    assert acts(ana, "request.roll", prompt_id=prompt, roll="lucky").status_code == 400
    assert acts(ana, "request.roll", prompt_id=prompt, roll="advantage").status_code == 200
    [group] = seen(ana)["rolls"][-1]["groups"]
    assert group["name"] == "Perception (Advantage)" and [d["value"] for d in group["dice"]] == [12, 12] and group["result"] == 18
    assert group["request"] == {"character": "Thorin", "thing": "Perception", "natural": 12, "bonus": 6, "named": "Advantage"}

    # From the sheet: one of the variable's rolls, for a character you control
    assert acts(bob, "variable.roll", resource_id=thorin, variable="skill_modifier.perception", roll="normal").status_code == 403
    assert acts(ana, "variable.roll", resource_id=thorin, variable="hp").status_code == 400
    assert acts(ana, "variable.roll", resource_id=thorin, variable="skill_modifier.perception", roll="flat").status_code == 200
    [group] = seen(ana)["rolls"][-1]["groups"]
    assert group["name"] == "Perception (Flat)" and group["request"]["bonus"] == 0 and group["result"] == group["dice"][0]["value"]
    assert acts(dm, "variable.roll", resource_id=thorin, variable="skill_modifier.perception").status_code == 200
    [group] = seen(dm)["rolls"][-1]["groups"]
    assert group["name"] == "Perception (Normal)" and group["result"] == group["dice"][0]["value"] + 6
    # Plan 120: asked from a sheet, one named roll; the sheet says whose rolls its values are
    assert run("request.create", variable="skill_modifier.perception", resource_ids=[thorin], roll="nope").status_code == 400
    assert run("request.create", variable="skill_modifier.perception", resource_ids=[thorin], roll="advantage").status_code == 200
    asked = seen(ana)["requests"][-1]
    assert asked["label"] == "Perception (Advantage)" and [c["key"] for c in asked["choices"]] == ["advantage"]
    assert acts(ana, "request.roll", prompt_id=asked["prompts"][0]["id"]).status_code == 200
    row = seen(dm)["rolls"][-1]
    assert (row["by"], row["player"], row["groups"][0]["name"]) == ("Thorin", "Ana", "Perception (Advantage)")
    sheet = lambda who: api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin}/sheet", who)  # noqa: E731
    assert (sheet(dm)["rolls"], sheet(dm)["has_player"], sheet(ana)["rolls"]) == (True, True, True)
    assert "has_player" not in sheet(ana)
