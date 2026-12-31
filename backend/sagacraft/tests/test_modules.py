"""Plan 121: template modules (what a Saga keeps on) and packs (shared lists of archetypes)."""
import copy

import pytest

from domain import modules
from domain.ruleset import Ruleset, RulesetError, get_ruleset

PACK = {"key": "tomes", "name": "Tomes", "version": "3", "categories": [{"key": "spell", "name": "Spell", "book": True}],
        "entries": [{"key": "spark", "name": "Spark", "category": "spell", "module": "arcana", "pack": "tomes", "data": {"level": 0}},
                    {"key": "gale", "name": "Gale", "category": "spell", "module": "storms", "pack": "tomes"}]}


def _doc() -> dict:
    doc = copy.deepcopy(get_ruleset("dnd_lite").data)
    doc["modules"] = [{"key": "arcana", "name": "Arcana", "on": True},
                      {"key": "storms", "name": "Storms", "requires": ["arcana"], "declaration": "I own Storms."}]
    doc["archetype_categories"] = [{"key": "class", "name": "Class"}, {"key": "school", "name": "School", "module": "arcana"}]
    doc["archetypes"] = [{"key": "fighter", "name": "Fighter", "category": "class"},
                         {"key": "mage", "name": "Mage", "category": "class", "module": "arcana"},
                         {"key": "evoker", "name": "Evoker", "category": "school"},
                         {"key": "stormcaller", "name": "Stormcaller", "category": "class", "module": "storms"}]
    doc["creation"] = {"slots": [{"key": "class", "name": "Class", "from": {"categories": ["class"]}},
                                 {"key": "school", "name": "School", "from": {"categories": ["school"]}}],
                       "level": {"slots": ["class", "school"]}}
    doc["packs"] = ["tomes"]
    return doc


def test_modules_are_checked():
    assert modules.clean(None) == []
    for bad in ([{"name": "No key"}], [{"key": "a", "name": "A"}, {"key": "a", "name": "Again"}],
                [{"key": "a", "name": "A", "requires": ["nope"]}],
                [{"key": "a", "name": "A"}, {"key": "b", "name": "B", "on": True, "requires": ["a"]}],  # needs A on
                [{"key": "a", "name": "A", "on": True, "declaration": "I own it."}]):  # on, undeclared
        with pytest.raises(modules.ModuleError):
            modules.clean(bad)
    [module] = modules.clean([{"key": "a", "name": " A  book ", "on": True, "declaration": "I own it.", "declared": True}])
    assert (module["name"], module["on"], module["declared"], module["requires"]) == ("A book", True, True, [])


def test_what_is_off_is_out():
    """A module's entries go with it; an archetype goes with its category; a creation slot with its categories."""
    played, mods, packs = modules.active(_doc(), {"tomes": PACK})
    assert [a["key"] for a in played["archetypes"]] == ["fighter", "mage", "evoker", "spark"]
    assert [c["key"] for c in played["archetype_categories"]] == ["class", "school", "spell"]
    assert packs == [{"key": "tomes", "name": "Tomes", "version": "3", "count": 1}]
    off = modules.switch(_doc()["modules"], "arcana", False)
    played, _, packs = modules.active({**_doc(), "modules": off}, {"tomes": PACK})
    assert [a["key"] for a in played["archetypes"]] == ["fighter"]  # Evoker went with its category
    assert [s["key"] for s in played["creation"]["slots"]] == ["class"] and played["creation"]["level"]["slots"] == ["class"]
    assert packs[0]["count"] == 0 and [c["key"] for c in played["archetype_categories"]] == ["class"]
    with pytest.raises(modules.ModuleError):
        modules.active({**_doc(), "archetypes": [{"key": "x", "name": "X", "category": "class", "module": "nope"}]}, {})
    with pytest.raises(modules.ModuleError):
        modules.active(_doc(), {})  # the pack isn't there


def test_switching():
    mods = _doc()["modules"]
    with pytest.raises(modules.ModuleError):
        modules.switch(mods, "storms", True)  # undeclared
    on = modules.switch(mods, "storms", True, declared=True)
    assert [m["on"] for m in on] == [True, True]
    assert [m["on"] for m in modules.switch(on, "arcana", False)] == [False, False]  # Storms requires it
    with pytest.raises(modules.ModuleError):
        modules.switch(mods, "nope", True)


def test_a_ruleset_reads_its_modules_and_packs(monkeypatch):
    from domain import packs

    monkeypatch.setattr(packs, "_PACKS", {"tomes": PACK})
    ruleset = Ruleset(_doc())
    assert set(ruleset.archetypes) == {"fighter", "mage", "evoker", "spark"}
    assert ruleset.archetypes["spark"].pack == "tomes" and ruleset.archetypes["spark"].data == {"level": 0}
    sent = ruleset.to_dict()
    assert {"key": "spark", "pack": "tomes"} in sent["archetypes"]  # the pack's own, by key only
    assert next(a for a in sent["archetypes"] if a["key"] == "mage")["module"] == "arcana"
    assert [m["key"] for m in sent["modules"]] == ["arcana", "storms"] and sent["packs"][0]["version"] == "3"
    assert next(c for c in sent["archetype_categories"] if c["key"] == "spell")["book"] is True
    with pytest.raises(RulesetError):
        Ruleset({**_doc(), "modules": [{"key": "arcana", "name": "Arcana"}]})  # Stormcaller's module is unknown


def test_a_saga_switches_its_modules(api, client, root, monkeypatch):
    from domain import packs

    monkeypatch.setattr(packs, "_PACKS", {"tomes": PACK})
    saga_id, dm = api.saga(root)
    _, ana = api.member(saga_id, dm, "ana")
    base = f"/api/sagas/{saga_id}/template"
    doc = api.ok("GET", base, dm)["template"]
    wanted = _doc()
    for key in ("modules", "archetype_categories", "archetypes", "creation", "packs"):
        doc[key] = wanted[key]
    api.ok("POST", f"{base}/import", dm, json={"file": {**doc, "format": "sagacraft.saga_template", "format_version": 2},
                                               "modes": {"rules": "replace", "game": "skip", "display": "skip", "starting": "skip"}})
    keys = lambda: {a["key"] for a in api.ok("GET", f"/api/sagas/{saga_id}/ruleset", ana)["archetypes"]}  # noqa: E731
    assert keys() == {"fighter", "mage", "evoker", "spark"}
    run = lambda who, **args: client.post(f"{base}/command", headers=who, json={"name": "module.set", "args": args})  # noqa: E731
    assert run(ana, key="arcana", on=False).status_code == 403
    assert run(dm, key="storms", on=True).status_code == 400  # its declaration first
    assert run(dm, key="storms", on=True, declared=True).status_code == 200
    assert keys() == {"fighter", "mage", "evoker", "spark", "stormcaller", "gale"}
    assert run(dm, key="arcana", on=False).status_code == 200
    assert keys() == {"fighter"}
    # A pack's entries, read once by browsers: signed-in accounts only
    pack = api.ok("GET", "/api/packs/tomes", ana)
    assert pack["version"] == "3" and [e["key"] for e in pack["entries"]] == ["spark", "gale"]
    assert client.get("/api/packs/tomes").status_code == 401 and client.get("/api/packs/nope", headers=ana).status_code == 404
