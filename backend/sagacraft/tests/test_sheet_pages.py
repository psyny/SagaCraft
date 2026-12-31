"""Plan 117: the sheet. Its page body takes page breaks and titles, a character's archetypes show as lists of entries
(what each one does), its look is the template's, and a full character's sheet fits a view."""
import json
import pathlib

import pytest

from domain import display
from domain import saga_template as tpl
from domain import template_parts as parts
from services.displays import _kind_attributes, archetype_entries, archetype_facts
from services.displays import in_order as displays_in_order

RULESETS = pathlib.Path(__file__).resolve().parent.parent / "rulesets"


def _flat(name: str) -> dict:
    return parts.flat(json.loads((RULESETS / name).read_text(encoding="utf-8")))


@pytest.mark.parametrize("name", ["dnd_lite.json", "archive/dnd_twinterview_lite.json", "dnd_basic.json"])
def test_every_shipped_display_template_can_be_edited(name):
    """A change to any part of a template checks all of it: every shipped one passes."""
    doc = _flat(name)
    ruleset = tpl.check(doc)
    assert doc["display_templates"]
    for template in doc["display_templates"]:
        attributes = {a.key: a for a in _kind_attributes(ruleset, template["kind"])}
        merged = display.merge_config(template["config"], {"color": "#112233"}, attributes)
        assert set(merged["modes"]) == set(display.MODES), template["name"]
        # Every list saved back as the editor sends it (a class's resource, an archetype's variable, is a value too)
        again = display.merge_config(merged, {"modes": merged["modes"]}, attributes)
        assert again["modes"] == merged["modes"], template["name"]


def test_the_twilight_sheet_has_pages_titles_and_lists():
    doc = _flat("archive/dnd_twinterview_lite.json")
    player = next(t for t in doc["display_templates"] if "pc" in (t.get("for_types") or []))
    body = player["config"]["modes"]["informative"]["player"]["body"]
    assert len(body) > display.MAX_ELEMENTS  # a full character: more than a card holds
    assert [e["text"] for e in body if e["key"].startswith("@title")][:4] == ["Character", "Abilities", "Skills", "Class"]
    # An ability is one block: its modifier (the big value), then its score and its save under their own names
    at = next(n for n, e in enumerate(body) if e.get("text") == "Strength")
    assert (body[at]["style"], body[at]["block"]) == ("block", "stat")
    assert [(e["key"], e.get("label")) for e in body[at + 1:at + 4]] == [
        ("strength_mod", None), ("strength", "Score"), ("save_modifier.strength", "Save")]
    assert body[at + 4]["style"] == "end"
    skills = next(e for e in body if e["key"] == "skill_modifier.stealth")
    assert skills["label"] == "Stealth (Dex)"
    assert len([e for e in body if e["style"] == "block" and e["block"] == "table"]) == 2  # the skills, the class's values
    for kind in ("gift", "spell", "talent", "secret"):  # everything a player uses starts a page of its own
        at = next(n for n, e in enumerate(body) if e["key"] == f"@archetypes:{kind}")
        assert (body[at - 2]["style"], body[at - 1]["style"]) == ("break", "title")
    assert "subvert_die" in [e["key"] for e in body]  # the classes' other values: on the class page
    lists = [e["key"] for e in body if e["style"] == "list" and display.is_archetypes(e["key"])]
    assert {"@archetypes:class#2", "@archetypes:spell", "@archetypes:gift", "@archetypes:talent"} <= set(lists)
    assert "@archetypes:skill" not in lists  # a hidden category: not listed
    assert player["config"]["visual"]["informative"]["columns"] == 3


def test_twilight_cards_show_class_resources_to_who_may_see_them():
    doc = _flat("archive/dnd_twinterview_lite.json")
    player = next(t for t in doc["display_templates"] if "pc" in (t.get("for_types") or []))["config"]["modes"]
    other = next(t for t in doc["display_templates"] if "npc" in (t.get("for_types") or []))["config"]["modes"]
    keys = lambda elements: [e["key"] for e in elements]  # noqa: E731
    for view in ("player", "dm"):  # a player character's: everyone's, right under the hit points
        for mode, region in (("face", "bottom"), ("full", "bottom"), ("none", "bottom"), ("token", "hover_top"), ("standee", "hover_over")):
            shown = keys(player[mode][view][region])
            assert shown[shown.index("hp") + 1:][:4] == ["stamina", "blood", "supplies", "analysis"], (mode, view)
        assert "shifts" in keys(player["face"][view]["hover_bottom"])
    for mode in ("face", "full", "none", "token", "standee"):  # another creature's: the DM's alone, its hit points in steps
        elements = [e for region in other[mode]["player"].values() for e in region]
        assert not {"stamina", "blood", "supplies", "analysis", "shifts"} & set(keys(elements)), mode
        assert next(e for e in elements if e["key"] == "hp")["style"] == "discrete", mode
        assert "blood" in keys([e for region in other[mode]["dm"].values() for e in region]), mode
    assert keys(other["informative"]["player"]["header"]) == ["hp", "initiative_rolled"]


def test_blocks_are_checked_and_tidied():
    ruleset = tpl.check(_flat("archive/dnd_twinterview_lite.json"))
    attributes = {a.key: a for a in _kind_attributes(ruleset, "character")}

    def merge(elements, mode="informative", region="body"):
        return display.merge_config(None, {"modes": {mode: {"player": {region: elements}}}}, attributes)["modes"][mode]["player"][region]

    got = merge([{"key": "@block:1", "text": " Strength ", "block": "stat"}, {"key": "strength_mod"}, {"key": "strength", "label": "  Score "},
                 {"key": "@end:1"}, {"key": "@block:2"}, {"key": "level", "label": ""}])
    assert got[0] == {"key": "@block:1", "style": "block", "text": "Strength", "block": "stat"}
    assert got[2]["label"] == "Score" and got[3] == {"key": "@end:1", "style": "end"}
    assert got[4]["block"] == "stat" and "label" not in got[5]  # a block starts as a stat block; no name of its own: the value's
    for bad, where in (([{"key": "@block:1", "block": "pile"}], ("informative", "body")), ([{"key": "@block:1"}], ("informative", "header")),
                       ([{"key": "@end:1"}], ("face", "bottom")), ([{"key": "hp", "label": "Life"}], ("face", "bottom"))):
        with pytest.raises(display.TemplateError):
            merge(bad, *where)

    item = lambda key, style="number", **more: {"key": key, "style": style, "region": "body", **more}  # noqa: E731
    start = lambda n: item(f"@block:{n}", "block", block="stat", value="")  # noqa: E731
    tidy = display.tidy_sheet([
        item("@end:9", "end"),  # no block open: dropped
        start(1), item("a"), item("@end:1", "end"),
        start(2), item("@end:2", "end"),  # nothing in it (another class's values): dropped
        start(3), item("b"), start(4), item("c"), item("@title:1", "title"), item("d"),  # closed by the next start, by a title
        start(5), item("e")])  # closed by the body's end
    assert [i["style"] for i in tidy] == ["block", "number", "end", "block", "number", "end", "block", "number", "end", "title", "number",
                                          "block", "number", "end"]
    assert [i["key"] for i in tidy if i["style"] == "block"] == ["@block:1", "@block:3", "@block:4", "@block:5"]
    # A title over a block that came out empty has nothing under it
    assert display.tidy_sheet([item("@title:1", "title"), start(1), item("@end:1", "end")]) == []


def test_special_elements_and_archetype_lists_are_checked():
    ruleset = tpl.check(_flat("archive/dnd_twinterview_lite.json"))
    attributes = {a.key: a for a in _kind_attributes(ruleset, "character")}

    def body(elements, mode="informative", region="body"):
        return display.merge_config(None, {"modes": {mode: {"player": {region: elements}}}}, attributes)["modes"][mode]["player"][region]

    got = body([{"key": "@title:1", "text": "  Spells   and  gifts "}, {"key": "@archetypes:spell", "style": "list"}, {"key": "@break:1"},
                {"key": "@title:2", "text": "x" * 200}, {"key": "@archetypes:class"}, {"key": "@archetypes:class#2", "style": "list"}])
    assert got[0] == {"key": "@title:1", "style": "title", "text": "Spells and gifts"}
    assert got[2] == {"key": "@break:1", "style": "break"} and len(got[3]["text"]) == display.MAX_TITLE
    assert (got[4]["style"], got[5]["style"]) == ("text", "list")
    for bad, where in (([{"key": "@break:1"}], ("informative", "header")), ([{"key": "@title:1"}], ("face", "bottom")),
                       ([{"key": "@archetypes:spell", "style": "list"}], ("face", "bottom")),
                       ([{"key": "@break:1"}, {"key": "@break:1"}], ("informative", "body"))):
        with pytest.raises(display.TemplateError):
            body(bad, *where)
    # The sheet holds a full character; a card stays small
    many = [{"key": f"@title:{n}", "text": str(n)} for n in range(display.MAX_ELEMENTS + 20)]
    assert len(body(many)) == display.MAX_ELEMENTS + 20
    with pytest.raises(display.TemplateError, match="At most 300"):
        body([{"key": f"@break:{n}"} for n in range(display.MAX_SHEET_ELEMENTS + 1)])
    assert display.system_label("@archetypes:spell#2", {"@archetypes:spell": "Spells"}) == "Spells"


def test_the_sheets_look_is_the_templates():
    assert display.sheet_look(None) == {key: default for key, (default, _) in display.SHEET_LOOK.items()}
    config = display.merge_config(None, {"visual": {"informative": {"columns": 3, "list_layout": "table", "ink_saver": False, "width": "l"}}}, {})
    look = display.sheet_look(config)
    assert (look["columns"], look["list_layout"], look["ink_saver"], look["paper"]) == (3, "table", False, "a4")
    assert display.visual_of(config, "informative")["width"] == "l"  # its border, beside it
    for bad in ({"informative": {"columns": 7}}, {"informative": {"paper": "a3"}}, {"face": {"columns": 2}}):
        with pytest.raises(display.TemplateError):
            display.merge_config(None, {"visual": bad}, {})
    # A template saved with a mode the app doesn't have: saved without it
    stored = display.names_only()
    stored["modes"]["poster"] = {"player": {"top": []}}
    stored["visual"] = {"poster": {"style": "flat"}, "face": {"style": "flat"}}
    saved = display.merge_config(stored, {"color": "#112233"}, {})
    assert "poster" not in saved["modes"] and set(saved["visual"]) == {"face"}


def test_what_shows_nothing_takes_no_room():
    item = lambda key, style="number", region="body": {"key": key, "style": style, "region": region}  # noqa: E731
    items = [item("hp", region="header"), item("@break:0", "break"), item("@title:1", "title"), item("str"), item("@break:1", "break"),
             item("@title:2", "title"), item("@break:2", "break"), item("@title:3", "title"), item("spells", "list"),
             item("@title:4", "title"), item("@break:3", "break")]
    # The page break before any page, the title with nothing under it (and its page), the last title and break
    assert [i["key"] for i in display.tidy_sheet(items)] == ["hp", "@title:1", "str", "@break:1", "@title:3", "spells"]


def test_archetypes_as_entries():
    ruleset = tpl.check(_flat("archive/dnd_twinterview_lite.json"))
    leveled = next(a for a in ruleset.archetypes.values() if a.max_level > 1 and len({f["level"] for f in a.features}) > 1)
    first = min(f["level"] for f in leveled.features)
    low = archetype_entries(ruleset, [{"key": leveled.key, "level": first}], leveled.category)
    high = archetype_entries(ruleset, [{"key": leveled.key, "level": leveled.max_level}], leveled.category)
    assert 0 < len(low) < len(high)  # only the features its level reaches
    assert all(set(e) == {"id", "name", "group", "note", "activation", "text"} for e in high)
    assert any(e["text"] for e in high) and len({e["id"] for e in high}) == len(high)
    assert archetype_entries(ruleset, [{"key": leveled.key, "level": 1}], "no_such_category") == []
    # All of them: but for the hidden categories'
    hidden = next(a for a in ruleset.archetypes.values() if a.category == "skill")
    assert archetype_entries(ruleset, [{"key": hidden.key, "level": 1}]) == []
    assert [e["name"] for e in archetype_entries(ruleset, [{"key": hidden.key, "level": 1}], "skill")] == [f"{hidden.name} 1"]


def test_a_list_is_in_its_categorys_order():
    """Plan 129: a category names the data its lists are ordered by (spells by level), then by name."""
    from types import SimpleNamespace as N

    spells = {"a": N(name="Wish", data={"level": 9}), "b": N(name="Fire Bolt", data={"level": 0}),
              "c": N(name="Shield", data={"level": 1}), "d": N(name="Alarm", data={"level": 1}),
              "e": N(name="Odd", data={"level": "special"}), "f": N(name="Bare", data=None)}
    ruleset = N(archetypes=spells)
    picked = [{"key": key} for key in "abcdef"] + [{"key": "gone"}]
    names = lambda picks: [spells[p["key"]].name if p["key"] in spells else "?" for p in picks]  # noqa: E731
    assert names(displays_in_order(ruleset, picked, {"order": "level"})) == ["Fire Bolt", "Alarm", "Shield", "Wish", "?", "Bare", "Odd"]
    assert displays_in_order(ruleset, picked, {"key": "spell"}) == picked and displays_in_order(ruleset, None, None) == []


def test_an_entry_carries_the_facts_its_category_shows():
    """Plan 128: what a category shows of an archetype's own data goes with its entry, read as text."""
    category = {"facts": [{"key": "range", "name": "Range"}, {"key": "classes", "name": "Classes"}, {"key": "level", "name": "Level"},
                          {"key": "ritual", "name": "Ritual"}, {"key": "sigil", "name": "Sigil"}, {"key": "none", "name": "None"}]}
    data = {"range": " 150 feet ", "classes": ["sorcerer", "wizard", {"no": 1}], "level": 3, "ritual": False, "sigil": {"school": "x"}}
    assert archetype_facts(category, data) == [{"name": "Range", "value": "150 feet"}, {"name": "Classes", "value": "sorcerer, wizard"},
                                               {"name": "Level", "value": "3"}]
    assert archetype_facts(None, data) == [] and archetype_facts(category, None) == []


def test_a_sheet_lists_what_the_character_has(api, client, root):
    saga_id, dm = api.saga(root)
    command = f"/api/sagas/{saga_id}/template/command"
    post = lambda cmd, **args: client.post(command, headers=dm, json={"name": cmd, "args": args}).status_code  # noqa: E731
    assert post("archetype_category.add", name="Class") == 200
    assert post("archetype.add", name="Warrior", category="class") == 200
    assert post("archetype.update", key="warrior", changes={"max_level": 5, "description": "Fights"}) == 200
    make = lambda name: api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={  # noqa: E731
        "kind": "character", "type": "pc", "attributes": {"name": name}, "visibility": {"groups": [], "members": []}})
    thorin, mira = make("Thorin"), make("Mira")
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm, json={"archetypes": [{"key": "warrior", "level": 2}]})
    template = next(t for t in api.ok("GET", f"/api/sagas/{saga_id}/display-templates", dm)["templates"]
                    if t["kind"] == "character" and "pc" in t["default_for"])
    url = f"/api/sagas/{saga_id}/display-templates/{template['id']}"
    api.ok("PATCH", url, dm, json={"visual": {"informative": {"list_layout": "rows", "title_color": "template"}},
                                   "modes": {"informative": {"dm": {"header": [], "body": [
                                       {"key": "@title:1", "text": "Numbers"}, {"key": "hp"}, {"key": "@archetypes:class"}, {"key": "@break:1"},
                                       {"key": "@title:2", "text": "Class"}, {"key": "@archetypes:class#2", "style": "list", "show_label": False}]}}}})
    sheet = api.ok("GET", f"/api/sagas/{saga_id}/resources/{thorin['id']}/sheet", dm)
    body = [i for i in sheet["informative"] if i["region"] == "body"]
    assert [(i["key"], i["style"]) for i in body] == [("@title:1", "title"), ("hp", "bar"), ("@archetypes:class", "text"), ("@break:1", "break"),
                                                       ("@title:2", "title"), ("@archetypes:class#2", "list")]
    assert body[0]["value"] == "Numbers" and body[2]["value"] == "Warrior 2" and body[2]["label"] == body[5]["label"] == "Class"
    assert body[5]["value"] == {"entries": [{"id": "warrior", "name": "Warrior 2", "group": "Class", "note": "Fights", "activation": "", "text": ""}]}
    assert sheet["look"]["list_layout"] == "rows" and sheet["look"]["title_color"] == template["config"]["color"]
    # A character with none: the list, its title and its page take no room
    other = [i["key"] for i in api.ok("GET", f"/api/sagas/{saga_id}/resources/{mira['id']}/sheet", dm)["informative"] if i["region"] == "body"]
    assert other == ["@title:1", "hp", "@archetypes:class"]
