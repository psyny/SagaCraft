"""Plan 109: guidance in the Saga template (themes, their plans, the words for tags), edited by hand, and a build
filled from a theme's plan."""
from tests.test_build import _setup


def test_guidance_is_template_data_and_fills_a_build(api, client, root):
    saga_id, dm, ana, post, thorin = _setup(api, client, root)
    assert post("archetype.update", key="wolf_form", changes={"tags": ["shapeshift"]}).status_code == 200
    themes = [{"name": "Pack Wolf", "pitch": "Run with the pack.", "difficulty": 2, "tags": {"shapeshift": 3},
               "plan": [{"key": "werewolf", "level": 3, "note": "The wolf."}, {"key": "wolf_form", "note": "Four legs."},
                        {"key": "long_stride", "level": 2}, {"key": "athletics_skill"}],
               "scores": {"constitution": 3, "athletics": 9}}]
    assert post("guidance.set", changes={"themes": themes, "tags": [{"key": "shapeshift", "name": "Shapeshifting"}]}).status_code == 200
    # Checked with the template: a plan names its archetypes; tags are short words
    assert post("guidance.set", changes={"themes": [{"name": "X", "plan": [{"key": "nope"}]}]}).status_code == 400
    assert post("guidance.set", changes={"themes": [{"name": "X", "tags": {"!!": 1}}]}).status_code == 400
    assert post("guidance.set", changes={"nope": 1}).status_code == 400
    ruleset = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", ana)
    theme = ruleset["guidance"]["themes"][0]
    assert theme["key"] == "pack_wolf" and theme["scores"] == {"constitution": 3}  # (only the generated scores)
    assert theme["plan"][0] == {"key": "werewolf", "level": 3, "note": "The wolf."}
    assert ruleset["guidance"]["tags"] == [{"key": "shapeshift", "name": "Shapeshifting", "text": ""}]
    # It travels with the template's rules
    exported = api.ok("GET", f"/api/sagas/{saga_id}/template/export", dm)
    assert exported["parts"]["rules"]["guidance"]["themes"][0]["name"] == "Pack Wolf"
    # Filling a build from it: what the rules allow, to the level the DM's token opened
    url = f"/api/sagas/{saga_id}/resources/{thorin['id']}"
    assert post("creation.set", changes={"level": {"slots": ["class"]}}).status_code == 200
    api.ok("POST", f"/api/sagas/{saga_id}/tokens/characters/{thorin['id']}/reset", dm, json={})
    api.ok("POST", f"/api/sagas/{saga_id}/tokens/level-up", dm, json={"resource_ids": [thorin["id"]]})
    filled = api.ok("POST", f"{url}/build", ana, json={"build": {}, "fill": "pack_wolf"})
    picks = filled["build"]["picks"]
    assert picks["*:class"] == [{"key": "werewolf", "level": 2}] and filled["build"]["theme"] == "pack_wolf"
    # (3 points at Werewolf 2: Wolf Form costs 2, one rank of Long Stride the third; its second rank needs more)
    assert picks["werewolf:genes"] == [{"key": "wolf_form", "level": 1}, {"key": "long_stride", "level": 1}]
    assert picks["*:skills"] == [{"key": "athletics_skill", "level": 1}]
    assert filled["build"]["scores"] == {"method": "by_hand", "values": {"constitution": 3}}
    assert not [i for i in filled["issues"] if i["level"] == "error"]
    # What was chosen stays
    kept = api.ok("POST", f"{url}/build", ana, json={"build": {"picks": {"*:class": [{"key": "werewolf", "level": 1}],
                                                                          "werewolf:genes": [{"key": "long_stride", "level": 1}]}}, "fill": "pack_wolf"})
    assert kept["build"]["picks"]["werewolf:genes"][0] == {"key": "long_stride", "level": 1}
    assert client.post(f"{url}/build", headers=ana, json={"fill": "nope"}).status_code == 400
    # The theme is kept on the character
    saved = api.ok("PATCH", url, ana, json={"build": filled["build"]})
    assert saved["build"]["theme"] == "pack_wolf"
    # A deleted archetype leaves the plans
    api.ok("PATCH", url, dm, json={"build": {"picks": {}}})
    assert post("creation.set", changes={"slots": [{"name": "Class", "from": {"category": "class"}}], "level": None}).status_code == 200
    assert post("archetype.delete", key="athletics_skill").status_code == 200
    plan = api.ok("GET", f"/api/sagas/{saga_id}/ruleset", dm)["guidance"]["themes"][0]["plan"]
    assert [s["key"] for s in plan] == ["werewolf", "wolf_form", "long_stride"]
