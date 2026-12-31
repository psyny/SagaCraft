"""Plan 122: the Spellbook tool (an account's spellbooks and the spellbook's page), and casting from a character:
the action that pays for a spell and the Stage's "EFX - Actions" Set that shows it (plan 139: each kind of action
its own way)."""
import json

from services import spellbook_page

SCORES = {"intelligence": 15, "constitution": 14, "dexterity": 13, "wisdom": 12, "charisma": 10, "strength": 8}


def test_the_page_is_made_here_and_hosted():
    book, version = spellbook_page.page("book")
    sigil, sigil_version = spellbook_page.page("sigil")
    assert version != sigil_version and spellbook_page.page("book")[1] == version  # made once
    # The whole book holds the spells; the sigil player none of them, only the art
    assert "Fireball" in book and "Fireball" not in sigil and len(sigil) < len(book) / 2
    for page in (book, sigil):
        assert "window.__scStart = function (localStorage)" in page and "sc.ready" in page and "sc.cast" in page
        # The player fits a sigil by the box the page says it is drawn in (plan 132) and makes still pictures (plan 134)
        assert "data-drawn-box" in page and "sc.picture" in page
        assert "{{ " not in page and "DOMContentLoaded" not in page  # every placeholder filled; started by the host
    assert len(spellbook_page.spells()) > 900


def test_an_account_keeps_its_spellbooks(api, client, root):
    saga_id, dm = api.saga(root)
    _, ana = api.member(saga_id, dm, "ana")
    assert client.get("/api/spellbooks").status_code == 401
    start = api.ok("GET", "/api/spellbooks", ana)
    assert start["spellbooks"] == [] and start["page"] == spellbook_page.page("book")[1] and "own the books" in start["declaration"]
    assert client.post("/api/spellbooks", headers=ana, json={"name": "Elara"}).status_code == 400  # the declaration first
    book = api.ok("POST", "/api/spellbooks", ana, json={"name": "  Elara's  book ", "declared": True})
    assert book["name"] == "Elara's book" and book["data"] == {}
    url = f"/api/spellbooks/{book['id']}"
    data = {"espellbook_sheet": json.dumps({"name": "Elara"}), "espellbook_spellbook": "[]", "theme": "dark"}
    assert api.ok("PUT", url, ana, json={"data": data})["character"] == "Elara"
    assert api.ok("GET", url, ana)["data"] == data
    assert client.put(url, headers=ana, json={"data": {"a": 1}}).status_code == 400  # text by key
    assert client.put(url, headers=ana, json={"data": {"a": "x" * 500_000}}).status_code == 400
    copy = api.ok("POST", "/api/spellbooks", ana, json={"name": "Second", "declared": True, "copy_of": book["id"]})
    assert copy["data"] == data and len(api.ok("GET", "/api/spellbooks", ana)["spellbooks"]) == 2
    # Each account's own
    assert api.ok("GET", "/api/spellbooks", dm)["spellbooks"] == []
    assert client.get(url, headers=dm).status_code == 404 and client.delete(url, headers=dm).status_code == 404
    assert client.delete(url, headers=ana).status_code == 204
    assert [b["name"] for b in api.ok("GET", "/api/spellbooks", ana)["spellbooks"]] == ["Second"]
    # The page: the book for signed-in accounts, the sigil player for any screen; kept by the browser by version
    assert client.get("/api/spellbooks/page").status_code == 401
    page = client.get(f"/api/spellbooks/page?v={start['page']}", headers=ana)
    assert page.status_code == 200 and page.headers["content-type"].startswith("text/html") and "immutable" in page.headers["cache-control"]
    assert client.get("/api/spellbooks/page", headers=ana).headers["cache-control"] == "no-cache"
    # What a sigil's symbols mean (plan 138), for anyone who sees one
    symbols = client.get("/api/spellbooks/symbols").json()
    assert set(symbols) == {"school", "essence", "intent", "flow", "reach"} and len(symbols["school"]) == 8
    assert {"Fire", "Mind"} <= {s["name"] for s in symbols["essence"]} and all(s["description"] for kind in symbols.values() for s in kind)
    player = client.get("/api/spellbooks/sigil")
    assert player.status_code == 200 and "Fireball" not in player.text


def _table(api, root):
    saga = api.ok("POST", "/api/system/sagas", root, json={"name": "Basic", "ruleset_key": "dnd_basic", "admin_login": "dm",
                                                            "admin_password": "dm-pass", "admin_display_name": "The DM"})["id"]
    dm = api.login("dm", "dm-pass")
    base = f"/api/sagas/{saga}"
    ana_id, ana = api.member(saga, dm, "ana")
    _, bob = api.member(saga, dm, "bob")
    api.ok("POST", f"{base}/template/command", dm, json={"name": "module.set", "args": {"key": "phb14", "on": True, "declared": True}})
    ruleset = api.ok("GET", f"{base}/ruleset", dm)
    pack = api.ok("GET", f"/api/packs/dnd_spells?v={ruleset['packs'][0]['version']}", dm)
    spell = lambda name: next(e for e in pack["entries"] if e["name"] == name and e["module"] == "phb14")  # noqa: E731
    spells = {name: spell(name) for name in ("Fire Bolt", "Magic Missile", "Fireball", "Alarm")}
    controllers = next(a["key"] for a in ruleset["kinds"]["character"]["types"]["pc"]["attributes"] if a.get("controllers"))
    build = {"picks": {"*:class": [{"key": "wizard", "level": 5}], "*:skills": [{"key": "skill_arcana"}, {"key": "skill_history"}],
                       "*:increases": [{"key": "increase_intelligence", "level": 2}, {"key": "increase_constitution", "level": 1}],
                       "wizard:improvements": [{"key": "increase_intelligence", "level": 2}],
                       "wizard:spells": [{"key": s["key"]} for s in spells.values()]},
             "scores": {"method": "standard_array", "values": SCORES}}
    elara = api.ok("POST", f"{base}/resources", dm, json={"kind": "character", "type": "pc", "build": build,
                                                          "attributes": {"name": "Elara", controllers: [ana_id]}})
    stage = api.ok("POST", f"{base}/stages", dm, json={"name": "Table"})
    stage = api.ok("POST", f"{base}/stages/{stage['id']}/sets", dm, json={"type": "actors_scene"})
    stage = api.ok("POST", f"{base}/stages/{stage['id']}/sets", dm, json={"type": "ability_efx"})
    api.ok("PUT", f"{base}/live", dm, json={"stage_id": stage["id"]})
    efx = next(s for s in stage["sets"] if s["type"] == "ability_efx")
    return base, dm, ana, bob, elara, spells, stage["id"], efx


def test_a_spell_is_cast_from_the_sheet_and_shown_on_the_stage(api, client, root):
    base, dm, ana, bob, elara, spells, stage_id, efx = _table(api, root)
    assert efx["name"] == "EFX - Actions" and efx["content"]["uses"] == []
    assert efx["content"]["kinds"]["spell"] == {"mode": "caster", "style": "sigil", "animate": True, "particles": True, "names": True,
                                               "size": 60, "film": 80, "seconds": 3, "draw": 5}
    assert {k: (v["mode"], v["style"]) for k, v in efx["content"]["kinds"].items()} == {
        "spell": ("caster", "sigil"), "ability": ("caster", "info"), "common": ("full", "info"), "system": ("none", "info")}
    # The sheet's spells say how they're used; the character's actions which ones are ways to cast
    sheet = api.ok("GET", f"{base}/resources/{elara['id']}/sheet", ana)
    entries = next(i for i in sheet["informative"] if i["key"] == "@archetypes:dnd_spell")["value"]["entries"]
    fireball = next(e for e in entries if e["name"] == "Fireball")
    assert fireball["use"] == {"key": spells["Fireball"]["key"], "category": "dnd_spell", "level": 3}
    # ...and what their category shows of them (plan 128): a spell is read on the sheet with its range
    assert fireball["facts"][:2] == [{"name": "Casting time", "value": "Action"}, {"name": "Range", "value": "150 feet"}]
    assert [f["name"] for f in fireball["facts"]] == ["Casting time", "Range", "Components", "Duration", "Book"]
    actions = {a["key"]: a for a in api.ok("GET", f"{base}/resources/{elara['id']}/actions", ana)["actions"]}
    assert actions["cast_slot_3"]["uses"] == {"category": "dnd_spell", "level": 3} and actions["long_rest"]["uses"] is None
    assert (actions["cast_slot_3"]["kind"], actions["long_rest"]["kind"], actions["use_arcane_recovery"]["kind"]) == ("spell", "common", "ability")
    # The ways to cast one: slots of its level or higher (a level 5 wizard: 3rd at most), a cantrip freely
    ways = lambda who, name: api.ok("GET", f"{base}/resources/{elara['id']}/uses/{spells[name]['key']}", who)  # noqa: E731
    assert ways(ana, "Fireball") == {"name": "Fireball", "level": 3, "free": False, "actions": [
        {"key": "cast_slot_3", "name": actions["cast_slot_3"]["name"], "level": 3, "can": True}]}
    assert [a["key"] for a in ways(ana, "Magic Missile")["actions"]] == ["cast_slot_1", "cast_slot_2", "cast_slot_3"]
    assert ways(ana, "Fire Bolt")["free"] and ways(ana, "Fire Bolt")["actions"] == []
    assert ways(ana, "Alarm")["free"] and ways(dm, "Fireball")["free"]
    assert ways(bob, "Fireball") == {"name": "Fireball", "level": 3, "free": False, "actions": []}
    use = lambda who, **body: client.post(f"{base}/resources/{elara['id']}/use", headers=who, json=body)  # noqa: E731
    # A slot of its level or higher; not a lower one, not none at all, and only its player
    assert use(ana, archetype=spells["Fireball"]["key"], action="cast_slot_2").status_code == 400
    assert use(ana, archetype=spells["Fireball"]["key"]).status_code == 400
    assert use(bob, archetype=spells["Fireball"]["key"], action="cast_slot_3").status_code == 403
    assert use(ana, archetype="sp_nope", action="cast_slot_3").status_code == 400
    assert use(ana, archetype=spells["Fireball"]["key"], action="cast_slot_3").status_code == 200
    assert api.ok("GET", f"{base}/resources/{elara['id']}", dm)["attributes"]["spell_slots_3"] == {"current": 1, "max": 2}
    live = lambda who: next(s for s in api.ok("GET", f"{base}/live", who)["stage"]["sets"] if s["type"] == "ability_efx")["content"]  # noqa: E731
    shown = live(bob)["uses"]
    assert len(shown) == 1 and shown[0]["name"] == "Fireball" and shown[0]["by"] == "Elara" and shown[0]["level"] == 3
    assert shown[0]["kind"] == "spell"  # (once, as the spell: not again as the action that paid for it)
    assert shown[0]["player"] == "Ana" and shown[0]["age"] < 30 and shown[0]["actor_ids"] == []
    sigil = shown[0]["spell"]
    assert sigil["name"] == "Fireball" and sigil["level"] == 3 and {"school", "style", "essence_top"} <= set(sigil["sigil_params"])
    # A cantrip needs no slot, a ritual may go without one; a spell cast higher says so; out of slots: refused
    assert use(ana, archetype=spells["Fire Bolt"]["key"]).status_code == 200
    assert use(ana, archetype=spells["Alarm"]["key"]).status_code == 200
    assert use(ana, archetype=spells["Magic Missile"]["key"], action="cast_slot_3").status_code == 200
    assert [(u["name"], u["level"]) for u in live(bob)["uses"]] == [("Fireball", 3), ("Fire Bolt", 0), ("Alarm", 1), ("Magic Missile", 3)]
    assert use(ana, archetype=spells["Fireball"]["key"], action="cast_slot_3").status_code == 400
    # On the caster's card: the Set is told which actors are the caster's
    scene = next(s for s in api.ok("GET", f"{base}/stages/{stage_id}", dm)["sets"] if s["type"] == "actors_scene")
    api.ok("POST", f"{base}/sets/{scene['id']}/actors", dm, json={"resource_ids": [elara["id"]], "hidden": False})
    assert use(ana, archetype=spells["Fire Bolt"]["key"]).status_code == 200
    assert len(live(bob)["uses"][-1]["actor_ids"]) == 1
    # Plan 139: an action run is shown too, as its kind: an ability on its character, a rest for everyone; what the
    # rest runs by itself (system: not shown) stays out
    run = lambda who, key: client.post(f"{base}/resources/{elara['id']}/actions/{key}", headers=who, json={})  # noqa: E731
    assert run(ana, "use_arcane_recovery").status_code == 200
    last = live(bob)["uses"][-1]
    assert (last["kind"], last["name"], last["by"], last["spell"], len(last["actor_ids"])) == ("ability", "Arcane Recovery", "Elara", None, 1)
    assert run(ana, "long_rest").status_code == 200
    assert [(u["kind"], u["name"]) for u in live(bob)["uses"]][-2:] == [("ability", "Arcane Recovery"), ("common", "Long Rest")]
    # A paused game: nothing is cast
    api.ok("PATCH", f"{base}/stages/{stage_id}", dm, json={"paused": True})
    assert use(ana, archetype=spells["Fire Bolt"]["key"]).status_code == 403


def test_the_dm_sets_how_abilities_show(api, client, root):
    base, dm, ana, _bob, _elara, _spells, stage_id, efx = _table(api, root)
    url = f"{base}/sets/{efx['id']}"
    kinds = lambda stage: next(s for s in stage["sets"] if s["id"] == efx["id"])["content"]["kinds"]  # noqa: E731
    # One kind at a time: the others keep theirs
    stage = api.ok("PATCH", url, dm, json={"config": {"kinds": {"spell": {"mode": "full", "size": 40, "animate": False, "style": "info", "seconds": 6, "film": 30, "draw": 9}}}})
    spell = kinds(stage)["spell"]
    assert (spell["mode"], spell["size"], spell["animate"], spell["style"], spell["seconds"], spell["film"], spell["draw"]) == ("full", 40, False, "info", 6, 30, 9)
    assert kinds(stage)["ability"]["mode"] == "caster" and kinds(stage)["common"]["mode"] == "full"
    stage = api.ok("PATCH", url, dm, json={"config": {"kinds": {"common": {"mode": "none"}}}})
    assert kinds(stage)["common"]["mode"] == "none" and kinds(stage)["spell"]["size"] == 40
    for bad in ({"spell": {"mode": "moon"}}, {"spell": {"size": 5}}, {"spell": {"seconds": 99}}, {"spell": {"animate": "yes"}},
                {"spell": {"style": "runes"}}, {"spell": {"draw": 0}}, {"magic": {"mode": "full"}}, {"spell": "full"}):
        assert client.patch(url, headers=dm, json={"config": {"kinds": bad}}).status_code == 400
    assert client.patch(url, headers=ana, json={"config": {"kinds": {"spell": {"mode": "caster"}}}}).status_code in (403, 404)
    # One group of settings for everything (a template file made before the kinds) is its spells' and abilities'
    from set_types.ability_efx import AbilityEfx, kinds_of

    old = AbilityEfx().validate_config({"sigil": False, "place": "center", "film": 10, "seconds": 2}, None)["kinds"]
    assert (old["spell"]["style"], old["spell"]["mode"], old["spell"]["film"], old["ability"]["mode"], old["ability"]["seconds"]) == ("info", "full", 10, "full", 2)
    assert old["common"] == kinds_of(None)["common"]
    assert kinds_of({"sigil": True, "place": "caster", "size": 30, "uses": []})["spell"]["size"] == 30  # a Set kept that way
    # A kind that isn't shown keeps nothing; shown again, it does
    run = lambda key: client.post(f"{base}/resources/{_elara['id']}/actions/{key}", headers=dm, json={})  # noqa: E731
    shown = lambda: next(s for s in api.ok("GET", f"{base}/live", ana)["stage"]["sets"] if s["type"] == "ability_efx")["content"]["uses"]  # noqa: E731
    assert run("long_rest").status_code == 200 and shown() == []
    api.ok("PATCH", url, dm, json={"config": {"kinds": {"common": {"mode": "full"}}}})
    assert run("long_rest").status_code == 200 and [u["name"] for u in shown()] == ["Long Rest"]
    api.ok("POST", f"{url}/command", dm, json={"name": "clear", "args": {}})
    # Test shows a sample to everyone; Clear takes what's showing away
    api.ok("POST", f"{url}/command", dm, json={"name": "test", "args": {}})
    live = lambda: next(s for s in api.ok("GET", f"{base}/live", ana)["stage"]["sets"] if s["type"] == "ability_efx")["content"]  # noqa: E731
    assert len(live()["uses"]) == 1 and live()["uses"][0]["spell"]["sigil_params"]
    api.ok("POST", f"{url}/command", dm, json={"name": "test", "args": {"kind": "system"}})  # (a kind that isn't shown can still be tried)
    assert [u["kind"] for u in live()["uses"]] == ["spell", "system"] and live()["uses"][1]["spell"] is None
    assert client.post(f"{url}/command", headers=dm, json={"name": "test", "args": {"kind": "moon"}}).status_code == 400
    api.ok("POST", f"{url}/command", dm, json={"name": "clear", "args": {}})
    assert live()["uses"] == []


def test_a_spell_is_read_with_its_facts_and_sigil(api, client, root):
    """Plan 124: the spells' category says which of a spell's data is shown with its rules and what draws its sigil;
    spells are tagged with what they are, and anyone can ask the sigil player's version."""
    from domain import archetypes, packs

    pack = packs.get("dnd_spells")
    category = pack["categories"][0]
    assert category["sigil"] == "sigil" and {"key": "range", "name": "Range"} in category["facts"]
    fireball = next(e for e in pack["entries"] if e["name"] == "Fireball")
    assert {"fire", "burst", "reach_far", "flow_burst", "wizard", "level_3", "evocation"} <= set(fireball["tags"])
    assert fireball["data"]["sigil"]["essence_top"] == ["Fire"] and fireball["data"]["range"] == "150 feet"
    # A template's categories keep them, cleaned (a pack's and a Saga's own alike)
    cleaned, _ = archetypes.parse("t", {"archetype_categories": [
        {"key": "spell", "name": "Spell", "sigil": "sigil", "facts": [
            {"key": "range", "name": " Range "}, {"key": "Bad Key", "name": "x"}, {"key": "empty", "name": " "}, "nope",
            *[{"key": f"k{i}", "name": f"K{i}"} for i in range(12)]]},
        {"key": "feat", "name": "Feat", "sigil": "Not A Key"}]}, set())
    assert cleaned[0]["sigil"] == "sigil" and cleaned[0]["facts"][0] == {"key": "range", "name": "Range"}
    assert len(cleaned[0]["facts"]) == archetypes.MAX_FACTS and "facts" not in cleaned[1] and "sigil" not in cleaned[1]
    # A Saga playing with a spell book gets the category whole
    saga_id = api.ok("POST", "/api/system/sagas", root, json={"name": "Basic", "ruleset_key": "dnd_basic", "admin_login": "dm",
                                                               "admin_password": "dm-pass", "admin_display_name": "The DM"})["id"]
    dm = api.login("dm", "dm-pass")
    api.ok("POST", f"/api/sagas/{saga_id}/template/command", dm, json={"name": "module.set", "args": {"key": "phb14", "on": True, "declared": True}})
    played = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)
    spells = next(c for c in played["archetype_categories"] if c["key"] == "dnd_spell")
    assert spells["sigil"] == "sigil" and len(spells["facts"]) == 5
    # The sigil player's version needs no sign-in (the live link's screen draws sigils too)
    assert client.get("/api/spellbooks/versions").json() == {"sigil": spellbook_page.page("sigil")[1]}


def test_a_category_names_what_its_list_is_narrowed_by():
    """Plan 126: a category's `filters` say which of its archetypes' data a long list of them is narrowed by."""
    from domain import archetypes, packs

    category = packs.get("dnd_spells")["categories"][0]
    assert category["filters"][0] == {"key": "level", "name": "Level", "names": {"0": "Cantrip"}}
    assert [f["key"] for f in category["filters"]] == ["level", "school", "purpose", "essence", "book"]
    # Plan 133: what a spell is for and made of (its sigil's symbols), several values each; the purposes in plain words
    fireball = next(e for e in packs.get("dnd_spells")["entries"] if e["name"] == "Fireball")
    assert fireball["data"]["purpose"] == ["Burst"] and fireball["data"]["essence"] == ["Fire"]
    assert category["filters"][2]["names"]["Burst"] == "Damage"
    drawn = {name for e in packs.get("dnd_spells")["entries"] for name in e["data"]["purpose"]}
    assert drawn <= set(category["filters"][2]["names"])
    assert category["order"] == "level"  # plan 129
    kept, _ = archetypes.parse("t", {"archetype_categories": [{"key": "spell", "name": "Spell", "order": "level"},
                                                             {"key": "feat", "name": "Feat", "order": "Not A Key"}]}, set())
    assert kept[0]["order"] == "level" and "order" not in kept[1]
    cleaned, _ = archetypes.parse("t", {"archetype_categories": [
        {"key": "spell", "name": "Spell", "filters": [
            {"key": "level", "name": " Level ", "names": {0: " Cantrip ", "1": " ", "2": "Second"}}, {"key": "Bad Key", "name": "x"},
            "nope", {"key": "school", "name": "School", "names": "no"},
            *[{"key": f"k{i}", "name": f"K{i}"} for i in range(8)]]},
        {"key": "feat", "name": "Feat"}]}, set())
    assert cleaned[0]["filters"][0] == {"key": "level", "name": "Level", "names": {"0": "Cantrip", "2": "Second"}}
    assert cleaned[0]["filters"][1] == {"key": "school", "name": "School"}
    assert len(cleaned[0]["filters"]) == archetypes.MAX_FILTERS and "filters" not in cleaned[1]
