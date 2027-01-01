"""Plan 141: action effects (the "Simplified" style of EFX - Actions): built on the EFX page from layers, attached
there to the template's actions, categories and kinds, and played on every character something was done by."""
from domain import action_effects as rules
from tests.test_spellbook import _table


def test_an_effect_is_layers_checked_against_the_catalogue():
    catalog = rules.catalog()
    assert {"flame", "fireball", "wildfire", "sparks", "circle", "drops", "splashes", "vines"} <= set(catalog["layers"]) and catalog["max_layers"] == 6
    assert all(layer["shift"] for layer in catalog["layers"].values())  # (what each runs its colour range through)
    assert {"spell", "heal", "blood", "vines"} <= {e["key"] for e in catalog["examples"]}
    assert {"skull", "bone", "heart"} <= {o[0] for p in catalog["layers"]["motes"]["params"] if p["key"] == "shape" for o in p["options"]}
    for example in rules.EXAMPLES.values():  # every example is a whole effect
        data = rules.clean({k: v for k, v in example.items() if k != "name"})
        assert data["layers"] and rules.for_play(data)["layers"]
    made = rules.clean({"seconds": [3, 1], "film": 40, "level": True, "layers": [
        {"type": "flame", "start": 50, "length": 90, "color": {"source": "player", "color": "#ABCDEF", "light": 20},
         "params": {"intensity": 70, "size": [80, 40]}}]})
    layer = made["layers"][0]
    assert "film" not in made  # (how dark the film behind is: the Set's, per kind of action)
    assert made["seconds"] == [1.0, 3.0] and (layer["start"], layer["length"]) == (50, 50)  # (it ends with the effect)
    assert layer["color"] == {"source": "player", "color": "#abcdef", "light": [20, 20], "hue": [0, 0]} and layer["blend"] == "light"
    assert layer["params"]["intensity"] == [70.0, 70.0] and layer["params"]["size"] == [40.0, 80.0]
    assert layer["params"]["chaos"] == [30.0, 60.0]  # (what isn't said: the layer's own)
    assert layer["params"]["soft"] == [0.0, 0.0]  # (a fire is crisp bands unless softened)
    # A colour's shifts are ranges (lighter or darker, hue); one kept as a single number reads as that number all through
    ranged = rules.clean({"layers": [{"type": "vines", "color": {"light": [30, -10], "hue": [-40, 90]}}]})["layers"][0]["color"]
    assert ranged["light"] == [-10, 30] and ranged["hue"] == [-40, 90]
    older = {"seconds": [1, 2], "level": False, "plays": [], "layers": [{**layer, "color": {"source": "picked", "color": "#112233", "light": 15, "hue": -30}}]}
    assert rules.clean(None, older)["layers"][0]["color"] == {"source": "picked", "color": "#112233", "light": [15, 15], "hue": [-30, -30]}
    assert rules.for_play(older)["layers"][0]["color"]["hue"] == [-30, -30]
    play = rules.for_play(made)  # as browsers play it: shares of what each setting allows
    assert play["layers"][0]["params"]["intensity"] == [0.7, 0.7] and play["layers"][0]["params"]["size"] == [0.3333, 0.7778]
    assert (play["layers"][0]["start"], play["layers"][0]["length"], play["layers"][0]["solid"]) == (0.5, 0.5, False)
    for bad in ({"layers": [{"type": "sigil"}]}, {"layers": [{"type": "flame", "params": {"size": [0, 500]}}]},
                {"layers": [{"type": "sparks", "params": {"direction": "sideways"}}]}, {"layers": [{"type": "glow"}] * 7},
                {"layers": [{"type": "glow", "color": {"source": "moon"}}]}, {"layers": [{"type": "glow", "color": {"color": "red"}}]},
                {"layers": [{"type": "glow", "color": {"hue": [0, 400]}}]},
                {"seconds": [0, 99]}, {"level": "yes"}, {"layers": [{"type": "motes", "params": {"shape": "cube"}}]}, {"plays": [{"type": "kind", "key": "magic"}]},
                {"plays": [{"type": "spell", "key": "x"}]}, {"layers": [{"type": "glow", "blend": "burn"}]}):
        try:
            rules.clean(bad)
        except rules.EffectError:
            continue
        raise AssertionError(f"accepted {bad}")
    # The most specific target wins: its action, then its category, then its kind
    effects = [(1, {"plays": [{"type": "kind", "key": "spell"}]}), (2, {"plays": [{"type": "category", "key": "dnd_spell"}]}),
               (3, {"plays": [{"type": "action", "key": "cast_slot_3"}]})]
    assert rules.match(effects, "spell", "dnd_spell", "cast_slot_3") == 3 and rules.match(effects, "spell", "dnd_spell", "cast_slot_1") == 2
    assert rules.match(effects, "spell", "other", None) == 1 and rules.match(effects, "common", None, "long_rest") is None


def test_the_dm_builds_effects_and_attaches_them(api, client, root):
    base, dm, ana, _bob, _elara, _spells, _stage_id, _efx = _table(api, root)
    url = f"{base}/action-effects"
    assert client.get(url, headers=ana).status_code == 403
    start = api.ok("GET", url, dm)
    # Plan 143: a new one may come whole (an imported file), checked like any other
    whole = api.ok("POST", url, dm, json={"name": "From a file", "seconds": [1, 2], "level": True, "layers": [{"type": "vines"}]})
    assert whole["name"] == "From a file" and whole["level"] is True and whole["layers"][0]["type"] == "vines" and whole["plays"] == []
    assert client.post(url, headers=dm, json={"layers": [{"type": "sigil"}]}).status_code == 400
    assert client.delete(f"{url}/{whole['id']}", headers=dm).status_code == 204
    start = api.ok("GET", url, dm)
    assert [e["name"] for e in start["effects"]] == ["Rest"] and "flame" in start["catalog"]["layers"]  # the template's own
    assert any(a["key"] == "party_long_rest" and a["on"] == "group" for a in start["targets"]["actions"])
    assert start["targets"]["kinds"] == ["spell", "ability", "common", "system"]
    assert {"key": "dnd_spell", "name": "Spell"} in start["targets"]["categories"] or any(c["key"] == "dnd_spell" for c in start["targets"]["categories"])
    assert any(a["key"] == "long_rest" and a["kind"] == "common" for a in start["targets"]["actions"])
    cast = api.ok("POST", url, dm, json={"example": "spell", "plays": [{"type": "category", "key": "dnd_spell"}]})
    assert cast["name"] == "Spell cast" and cast["level"] and [layer["type"] for layer in cast["layers"]] == ["glow", "circle", "sparks"]
    blank = api.ok("POST", url, dm, json={})
    assert blank["name"] == "New effect" and blank["layers"] == [] and blank["plays"] == []
    assert client.post(url, headers=dm, json={"example": "moon"}).status_code == 400
    assert client.post(url, headers=ana, json={}).status_code == 403
    # Edited part by part; one effect per target: attaching it here takes it from the other
    effects = api.ok("PATCH", f"{url}/{blank['id']}", dm, json={"name": " Rest  light ", "seconds": [1, 2], "layers": [{"type": "motes"}],
                                                                 "plays": [{"type": "action", "key": "long_rest"}, {"type": "category", "key": "dnd_spell"}]})
    by_id = {e["id"]: e for e in effects}
    assert by_id[blank["id"]]["name"] == "Rest light" and by_id[blank["id"]]["seconds"] == [1.0, 2.0] and len(by_id[blank["id"]]["plays"]) == 2
    assert by_id[cast["id"]]["plays"] == []
    assert client.patch(f"{url}/{blank['id']}", headers=dm, json={"layers": [{"type": "sigil"}]}).status_code == 400
    copy = api.ok("POST", url, dm, json={"copy_of": blank["id"]})
    assert copy["name"] == "Rest light (copy)" and copy["plays"] == [] and copy["layers"] == by_id[blank["id"]]["layers"]
    assert client.delete(f"{url}/{copy['id']}", headers=ana).status_code == 403
    assert client.delete(f"{url}/{copy['id']}", headers=dm).status_code == 204
    assert len(api.ok("GET", url, dm)["effects"]) == 3  # with the template's own
    # A template file carries them, with what they play for
    exported = api.ok("GET", f"{base}/template/export", dm)
    found = str(exported)
    assert "Rest light" in found and "long_rest" in found


def test_the_simplified_style_cascades_and_plays_on_every_character(api, client, root):
    base, dm, ana, bob, elara, spells, stage_id, efx = _table(api, root)
    url, set_url = f"{base}/action-effects", f"{base}/sets/{efx['id']}"
    live = lambda who: next(s for s in api.ok("GET", f"{base}/live", who)["stage"]["sets"] if s["type"] == "ability_efx")["content"]  # noqa: E731
    use = lambda **body: client.post(f"{base}/resources/{elara['id']}/use", headers=ana, json=body)  # noqa: E731
    scene = next(s for s in api.ok("GET", f"{base}/stages/{stage_id}", dm)["sets"] if s["type"] == "actors_scene")
    api.ok("POST", f"{base}/sets/{scene['id']}/actors", dm, json={"resource_ids": [elara["id"]], "hidden": False})
    # Nothing attached: a use names no effect (the browser shows it in words)
    api.ok("PATCH", set_url, dm, json={"config": {"kinds": {"spell": {"style": "simple"}, "common": {"style": "simple"}}}})
    assert use(archetype=spells["Fire Bolt"]["key"]).status_code == 200
    assert live(bob)["uses"][-1]["effect"] is None and live(bob)["effects"] == {}
    # Attached to the spells' category: every spell plays it, on the caster's card, in the colours it may take
    api.ok("POST", f"{base}/template/command", dm, json={"name": "archetype_category.update", "args": {"key": "dnd_spell", "changes": {"color": "#8F7BFF"}}})
    cast = api.ok("POST", url, dm, json={"example": "spell", "plays": [{"type": "category", "key": "dnd_spell"}]})
    assert use(archetype=spells["Fireball"]["key"], action="cast_slot_3").status_code == 200
    content = live(bob)
    shown = content["uses"][-1]
    assert shown["effect"] == cast["id"] and shown["tint"] == "#8f7bff" and shown["level"] == 3
    target = shown["targets"][0]
    assert target["resource_id"] == elara["id"] and len(target["actor_ids"]) == 1 and target["player"] and "group" in target
    played = content["effects"][str(cast["id"])]
    assert played["level"] and [layer["type"] for layer in played["layers"]] == ["glow", "circle", "sparks"] and "plays" not in played
    assert all(0 <= v <= 1 for layer in played["layers"] for pair in layer["params"].values() if isinstance(pair, list) for v in pair)
    # The action it was cast through is more specific than its category
    third = api.ok("POST", url, dm, json={"example": "storm", "plays": [{"type": "action", "key": "cast_slot_1"}]})
    assert use(archetype=spells["Magic Missile"]["key"], action="cast_slot_1").status_code == 200
    assert live(bob)["uses"][-1]["effect"] == third["id"]
    assert use(archetype=spells["Magic Missile"]["key"], action="cast_slot_2").status_code == 200
    assert live(bob)["uses"][-1]["effect"] == cast["id"]
    # A group's action shows nothing itself (plan 144): the character action it triggers shows, once, on every
    # character it ran on
    groups = f"{base}/character-groups"
    for g in api.ok("GET", groups, dm):
        api.ok("PATCH", f"{groups}/{g['id']}", dm, json={"active": False, "player_party": False})
    party = api.ok("POST", groups, dm, json={"name": "The party", "player_party": True, "active": True, "color": "#22aa66",
                                             "members": [{"resource_id": elara["id"]}]})
    rest = api.ok("POST", url, dm, json={"example": "rest", "plays": [{"type": "kind", "key": "common"}, {"type": "action", "key": "long_rest"},
                                                                 {"type": "action", "key": "short_rest"}]})
    before = len(live(bob)["uses"])
    assert client.post(f"{groups}/{party['id']}/actions/party_long_rest", headers=dm).status_code == 200
    uses = live(bob)["uses"]
    assert len(uses) == before + 1 and "party" not in uses[-1]["name"].lower()  # (the party's own action: not shown)
    shown = uses[-1]
    assert shown["name"] == "Long Rest" and shown["kind"] == "common"
    assert shown["effect"] == rest["id"] and [t["resource_id"] for t in shown["targets"]] == [elara["id"]]
    assert shown["targets"][0]["group"] == "#22aa66" and len(shown["targets"][0]["actor_ids"]) == 1
    # Test plays the effect attached to the kind; an effect deleted leaves its uses in words
    api.ok("POST", f"{set_url}/command", dm, json={"name": "clear", "args": {}})
    api.ok("POST", f"{set_url}/command", dm, json={"name": "test", "args": {"kind": "common"}})
    assert live(bob)["uses"][0]["effect"] == rest["id"]
    assert client.delete(f"{url}/{rest['id']}", headers=dm).status_code == 204
    assert live(bob)["uses"][0]["effect"] is None and live(bob)["effects"] == {}
    assert client.patch(set_url, headers=dm, json={"config": {"kinds": {"spell": {"style": "runes"}}}}).status_code == 400


def test_groups_run_together_show_on_the_characters_that_are_on_the_stage(api, client, root):
    """Plan 145: the Action control's "All": several groups in one run, told once; a group with nobody on the Stage
    shows nothing where its kind shows on the character."""
    base, dm, ana, bob, elara, spells, stage_id, efx = _table(api, root)
    live = lambda who: next(s for s in api.ok("GET", f"{base}/live", who)["stage"]["sets"] if s["type"] == "ability_efx")["content"]  # noqa: E731
    scene = next(s for s in api.ok("GET", f"{base}/stages/{stage_id}", dm)["sets"] if s["type"] == "actors_scene")
    api.ok("POST", f"{base}/sets/{scene['id']}/actors", dm, json={"resource_ids": [elara["id"]], "hidden": False})
    brom = api.ok("POST", f"{base}/resources", dm, json={"kind": "character", "type": "pc", "attributes": {"name": "Brom"}})
    groups = f"{base}/character-groups"
    for g in api.ok("GET", groups, dm):
        api.ok("PATCH", f"{groups}/{g['id']}", dm, json={"active": False, "player_party": False})
    party = api.ok("POST", groups, dm, json={"name": "The party", "player_party": True, "active": True, "members": [{"resource_id": elara["id"]}]})
    away = api.ok("POST", groups, dm, json={"name": "Away", "members": [{"resource_id": brom["id"]}]})
    # Asked from a Stage, each group says whether it has a character there
    listed = {g["id"]: g for g in api.ok("GET", f"{base}/actions/actors?stage_id={stage_id}", dm)["group"]}
    assert listed[party["id"]]["on_stage"] is True and listed[away["id"]]["on_stage"] is False
    assert "on_stage" not in api.ok("GET", f"{base}/actions/actors", dm)["group"][0]
    key = next(a["key"] for a in listed[away["id"]]["actions"] if a["key"] in {x["key"] for x in listed[party["id"]]["actions"]})
    api.ok("PATCH", f"{base}/sets/{efx['id']}", dm, json={"config": {"kinds": {k: {"mode": "caster"} for k in ("spell", "ability", "common", "system")}}})
    # Nobody of the group is on the Stage: nothing shows (not at the centre)
    assert client.post(f"{groups}/{away['id']}/actions/{key}", headers=dm).status_code == 200
    assert live(bob)["uses"] == []
    # Both groups in one run: told once, for all their characters
    result = api.ok("POST", f"{base}/actions/groups/{key}", dm, json={"group_ids": [party["id"], away["id"], party["id"]]})
    assert result["action"] and "notices" not in result and "stage_ids" not in result
    uses = live(bob)["uses"]
    assert len(uses) == 1 and uses[0]["grouped"] is True
    assert sorted(t["resource_id"] for t in uses[0]["targets"]) == sorted([elara["id"], brom["id"]])
    assert client.post(f"{base}/actions/groups/{key}", headers=dm, json={"group_ids": []}).status_code == 400
    assert client.post(f"{base}/actions/groups/{key}", headers=ana, json={"group_ids": [away["id"]]}).status_code in (403, 404)
    # Shown on the screen instead: a group with nobody here still shows
    api.ok("PATCH", f"{base}/sets/{efx['id']}", dm, json={"config": {"kinds": {"common": {"mode": "full"}, "system": {"mode": "full"}}}})
    assert client.post(f"{groups}/{away['id']}/actions/{key}", headers=dm).status_code == 200
    assert len(live(bob)["uses"]) == 2
