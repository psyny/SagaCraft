"""Plan 76: conditions' rules, pure (domain/conditions.py)."""
import pytest

from domain import conditions as c

VARS = {"hp": "counter", "speed": "number", "ac": "number", "name": "text"}
ACTIONS = {"long_rest": "character", "party_rest": "group"}


def test_the_template_checks_its_conditions():
    out = c.clean_conditions([
        {"name": "Exhaustion", "levels": 6, "modifiers": [{"variable": "speed", "op": "multiply", "amount": 0.5, "from_level": 2}]},
        {"name": "Burning", "unique": "none", "levels": 4, "params": [{"name": "Damage", "key": "damage", "default": 3}],
         "effects": [{"cue": "turn_start", "do": "change", "variable": "hp", "how": "remove", "amount": {"formula": "1d6 + damage"}}],
         "ends": [{"kind": "rounds", "n": 2}]},
    ], VARS, ACTIONS)
    assert [x["key"] for x in out] == ["exhaustion", "burning"]
    assert out[1]["levels"] == 1  # only unique ones have levels
    assert out[0]["modifiers"][0] == {"variable": "speed", "op": "multiply", "amount": 0.5, "from_level": 2}
    bad = [
        [{"name": "X", "modifiers": [{"variable": "name", "op": "add", "amount": 1}]}],  # not a number
        [{"name": "X", "effects": [{"cue": "lunch", "do": "reminder", "text": "a"}]}],
        [{"name": "X", "effects": [{"cue": "on", "do": "action", "action": "party_rest"}]}],  # not on characters
        [{"name": "X", "modifiers": [{"variable": "ac", "op": "add", "amount": {"formula": "str + 1"}}]}],  # not its params
        [{"name": "X", "color": "red"}],
        [{"name": "X", "ends": [{"kind": "ask", "cue": "on"}]}],
    ]
    for raw in bad:
        with pytest.raises(c.ConditionError):
            c.clean_conditions(raw, VARS, ACTIONS)


def test_uniqueness_on_a_creature():
    exhaustion = {"key": "exh", "name": "Exhaustion", "unique": "character", "levels": 6, "params": [], "ends": []}
    mark = {"key": "mark", "name": "Hunter's Mark", "unique": "source", "levels": 1, "params": [], "ends": [{"kind": "rounds", "n": 10}]}
    applied, what = c.apply_on([], exhaustion, c.new_applied(exhaustion))
    applied, what = c.apply_on(applied, exhaustion, c.new_applied(exhaustion))
    assert what == "level" and len(applied) == 1 and applied[0]["level"] == 2  # again: a level more
    ana, bo = {"ref": ["character", 1], "name": "Ana"}, {"ref": ["character", 2], "name": "Bo"}
    applied, _ = c.apply_on(applied, mark, c.new_applied(mark, source=ana))
    applied, what = c.apply_on(applied, mark, c.new_applied(mark, source=bo))
    assert what == "added" and len(applied) == 3  # one from each source
    applied, what = c.apply_on(applied, mark, c.new_applied(mark, source=ana, rounds=3))
    assert what == "refreshed" and [a["time"]["rounds"] for a in applied if a["key"] == "mark"] == [3, 10]
    assert c.adjust(applied[0], exhaustion, level=-2) is None  # down to nothing: off
    assert c.adjust(applied[1], mark, time=2)["time"]["rounds"] == 5


def test_effective_values_in_layers_rounded_once():
    defs = {"slow": {"key": "slow", "name": "Slowed", "modifiers": [{"variable": "speed", "op": "multiply", "amount": 0.5, "from_level": 1}]},
            "haste": {"key": "haste", "name": "Hasted", "modifiers": [{"variable": "speed", "op": "multiply", "amount": 2, "from_level": 1},
                                                                       {"variable": "ac", "op": "add", "amount": 2, "from_level": 1}]},
            "aid": {"key": "aid", "name": "Aid", "modifiers": [{"variable": "hp", "op": "add", "amount": {"formula": "5 * level"}, "from_level": 1}]},
            "grappled": {"key": "grappled", "name": "Grappled", "modifiers": [{"variable": "speed", "op": "set", "amount": 0, "from_level": 1}]}}
    values = {"speed": 15, "ac": 12, "hp": {"current": 20, "max": 20}}
    applied = [{"key": "slow", "name": "Slowed"}, {"key": "haste", "name": "Hasted"}, {"key": "aid", "name": "Aid", "level": 2}]
    out, marks = c.effective(VARS, values, applied, defs)
    assert out["speed"] == 15  # halved and doubled: never 7 then 14
    assert out["ac"] == 14 and out["hp"] == {"current": 20, "max": 30}
    out, _ = c.effective(VARS, {"speed": 25}, [{"key": "slow", "name": "Slowed"}], defs, "down")
    assert out["speed"] == 12
    assert c.effective(VARS, {"speed": 25}, [{"key": "slow", "name": "Slowed"}], defs, "up")[0]["speed"] == 13
    assert c.effective(VARS, {"speed": 2.5}, [{"key": "slow", "name": "Slowed"}], defs)[0]["speed"] == 1.25
    out, marks = c.effective(VARS, values, applied + [{"key": "grappled", "name": "Grappled"}], defs)
    assert out["speed"] == 0  # a set wins
    assert c.breakdown(marks["speed"], lambda a: a["key"] != "haste") == "15 · Slowed ×½, Grappled = 0 → 0"
    # A counter's max lowered: the current no higher
    cursed = {"curse": {"key": "curse", "name": "Curse", "modifiers": [{"variable": "hp", "op": "at_most", "amount": 10, "from_level": 1}]}}
    assert c.effective(VARS, {"hp": {"current": 18, "max": 20}}, [{"key": "curse"}], cursed)[0]["hp"] == {"current": 10, "max": 10}


def test_cues_pass_time_and_make_the_review():
    burning = {"key": "burning", "name": "Burning", "defeated": "paused", "params": [], "levels": 1,
               "effects": [{"cue": "turn_start", "do": "change", "variable": "hp", "how": "remove", "target": "bearer",
                            "amount": {"formula": "1d6"}, "from_level": 1},
                           {"cue": "turn_start", "do": "reminder", "text": "DC {dc} to put it out", "from_level": 1}],
               "ends": [{"kind": "rounds", "n": 2}, {"kind": "ask", "cue": "turn_end", "text": "Stamped out?"}]}
    dodge = {"key": "dodge", "name": "Dodging", "effects": [], "ends": [{"kind": "source_turn", "at": "start"}]}
    defs = {"burning": burning, "dodge": dodge}
    ana, gob = ["character", 1], ["instance", 7]
    fire_on_gob = {"id": "b1", "key": "burning", "name": "Burning", "level": 1, "params": {"dc": 12},
                   "source": {"ref": ana, "name": "Ana"}, "time": c.time_of(burning)}
    dodging = {"id": "d1", "key": "dodge", "name": "Dodging", "level": 1, "params": {}, "source": {"ref": ana, "name": "Ana"},
               "time": c.time_of(dodge)}
    creatures = [{"ref": ana, "name": "Ana", "conditions": [dodging]}, {"ref": gob, "name": "Goblin 2", "conditions": [fire_on_gob]}]
    roll = lambda formula, names: (4.0, [{"count": 1, "sides": 6, "results": [4]}])  # noqa: E731
    lines, after = c.fire([{"cue": "turn_start", "who": gob}], creatures, defs, roll=roll)
    assert [(l["kind"], l.get("text") or l.get("amount")) for l in lines] == [("change", "4"), ("reminder", "DC 12 to put it out")]
    # Ana's turn starts: Burning's round counts (its source's turn), Dodging ends (until her next turn)
    lines, after = c.fire([{"cue": "turn_end", "who": gob}, {"cue": "turn_start", "who": ana}],
                          [{**x, "conditions": after[tuple(x["ref"])]} for x in creatures], defs, roll=roll)
    kinds = [(l["kind"], l.get("condition")) for l in lines]
    assert ("ask", "Burning") in kinds and ("end", "Dodging") in kinds
    assert after[tuple(gob)][0]["time"]["rounds"] == 1
    lines, after = c.fire([{"cue": "turn_start", "who": ana}], [{**x, "conditions": after[tuple(x["ref"])]} for x in creatures], defs, roll=roll)
    assert {l["condition"] for l in lines if l["kind"] == "end"} == {"Burning", "Dodging"}  # Burning's 2 rounds are up
    # A defeated bearer: its paused conditions fire nothing (their time still runs)
    lines, _ = c.fire([{"cue": "turn_start", "who": gob}], creatures, defs, roll=roll, defeated={tuple(gob)})
    assert lines == []
    # Its source not in the fight (Ana gone): its rounds count on round starts
    alone = [{"ref": gob, "name": "Goblin 2", "conditions": [{**fire_on_gob, "time": c.time_of(burning)}]}]
    _, after = c.fire([{"cue": "round_start", "round": 2}], alone, defs, roll=roll)
    assert after[tuple(gob)][0]["time"]["rounds"] == 1


def test_next_turn_ends_count_only_turns_begun_since_it_was_put_on():
    stun = {"key": "stun", "name": "Stunned", "effects": [], "ends": [{"kind": "turns", "n": 1}]}
    held = {"key": "held", "name": "Held", "effects": [], "ends": [{"kind": "source_turn", "at": "end"}]}
    defs = {"stun": stun, "held": held}
    monk, gob = ["character", 1], ["instance", 7]
    roll = lambda formula, names: (0.0, [])  # noqa: E731

    def on_gob(cond, applied_id):
        return {"id": applied_id, "key": cond["key"], "name": cond["name"], "level": 1, "params": {},
                "source": {"ref": monk, "name": "Monk"}, "time": c.time_of(cond)}

    def run(cues, conditions):
        creatures = [{"ref": monk, "name": "Monk", "conditions": []}, {"ref": gob, "name": "Goblin", "conditions": conditions}]
        lines, after = c.fire(cues, creatures, defs, roll=roll)
        return {l["condition"] for l in lines if l["kind"] == "end"}, after[tuple(gob)]

    # Put on during the monk's turn: that turn's end isn't "its next turn's end"
    ended, now = run([{"cue": "turn_end", "who": monk}, {"cue": "turn_start", "who": gob}], [on_gob(held, "h1"), on_gob(stun, "s1")])
    assert ended == set()
    ended, now = run([{"cue": "turn_end", "who": gob}], now)
    assert ended == {"Stunned"}  # the goblin's turn begun since: "until the end of its next turn"
    ended, _ = run([{"cue": "turn_start", "who": monk}, {"cue": "turn_end", "who": monk}], now)
    assert ended == {"Held"}  # the monk's next turn, at its end
    # Put on during the goblin's own turn (an opportunity attack): it loses its next turn, not this one's end
    ended, now = run([{"cue": "turn_end", "who": gob}], [on_gob(stun, "s2")])
    assert ended == set() and now[0]["time"]["turns"] == 1
    ended, _ = run([{"cue": "turn_start", "who": gob}, {"cue": "turn_end", "who": gob}], now)
    assert ended == {"Stunned"}
    # A clock from before the marks counts as it did
    old = {**on_gob(stun, "s3"), "time": {"rounds": None, "turns": 1, "source_turn": None, "fight": False}}
    assert run([{"cue": "turn_end", "who": gob}], [old])[0] == {"Stunned"}


def test_turn_cues():
    assert [x["cue"] for x in c.turn_cues("start", {}, {"actor_id": 3, "round": 1}, [3, 4])] == ["round_start", "turn_start"]
    assert [x["cue"] for x in c.turn_cues("next", {"actor_id": 4, "round": 1}, {"actor_id": 3, "round": 2}, [3, 4])] \
        == ["turn_end", "round_end", "round_start", "turn_start"]
    assert [x["cue"] for x in c.turn_cues("end", {"actor_id": 3, "round": 2}, {"actor_id": None, "round": 0}, [3, 4])] \
        == ["turn_end", "round_end", "fight_end"]


def test_character_templates_place_their_conditions():
    from domain import display

    config = display.names_only()
    del config["modes"]["token"]  # made before tokens had their own mode: it reads as the name only
    config["modes"]["face"]["dm"]["hover_left"] = [display.element("@conditions", "names")]  # placed by the DM: kept
    out = display.with_conditions(config)
    places = {(m, v): [(r, e["style"]) for r, es in out["modes"][m][v].items() for e in es if e["key"] == "@conditions"]
              for m in display.MODES for v in display.VIEWS}
    assert places[("face", "player")] == [("bottom", "icons")] and places[("face", "dm")] == [("hover_left", "names")]
    assert places[("informative", "dm")] == [("body", "list")] and places[("immersive", "player")] == [("bottom_panel", "list")]
    assert places[("token", "player")] == [("token", "icons")]
    assert [e["key"] for e in out["modes"]["token"]["dm"]["hover_top"]] == ["@name"]  # as it read before
    assert display.with_conditions(out) == out  # once
    assert "@conditions" not in str(display.blank_config([], kind="item"))
