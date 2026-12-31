"""Plan 137: the Twilight Interview spells have sigils, from vectors authored for them (backend/scripts/twinterview_sigils.py)."""
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
SCRIPTS = BACKEND.parent / "scripts"
sys.path.insert(0, str(SCRIPTS))

import twinterview_sigils as sigils  # noqa: E402
from domain import template_parts  # noqa: E402
from set_types.ability_efx import spell_of  # noqa: E402


def _template(key: str) -> dict:
    return template_parts.flat(json.loads((BACKEND / "rulesets" / f"{key}.json").read_text(encoding="utf-8")))


def test_every_twilight_spell_has_a_current_sigil():
    doc = _template("archive/dnd_twinterview_lite")
    category = next(c for c in doc["archetype_categories"] if c["key"] == sigils.CATEGORY)
    assert category["sigil"] == sigils.SIGIL_KEY
    spells = sigils.spells_of(doc["archetypes"])
    vectors, symbols = sigils.load(), sigils.authored.load_symbols(sigils.ROOT)
    assert len(spells) > 40 and set(vectors) == {s["key"] for s in spells}  # no entry of a spell the book dropped
    schools = set()
    for spell in spells:
        entry = sigils.current(spell, vectors, symbols)
        assert entry is not None, f"{spell['name']}: its sigil vector is missing or was written for another text"
        drawn = spell["data"][sigils.SIGIL_KEY]
        assert drawn["school"] == entry["school"] and drawn["essence_top"] and drawn["intent_top"]
        assert drawn["level"] == sigils.level_of(spell) and {"color_1", "rand_factor_1"} <= set(drawn["style"])
        assert drawn["reach"] == entry["reach"] and drawn["flow"] == entry["flow"]
        schools.add(drawn["school"])
    assert len(schools) >= 6  # the Dominions don't all draw alike
    # DnD Basic carries them too (its Twilight module)
    basic = {a["key"]: a for a in _template("dnd_basic")["archetypes"]}
    assert basic[spells[0]["key"]]["data"][sigils.SIGIL_KEY] == spells[0]["data"][sigils.SIGIL_KEY]


def test_a_spells_frame_follows_its_rank_and_a_changed_text_asks_again():
    cantrip = {"key": "spell_x", "name": "X", "text": "Words.", "category": "spell", "tags": ["rank_1", "cantrip"]}
    assert sigils.level_of(cantrip) == 0
    assert [sigils.level_of({**cantrip, "tags": [f"rank_{rank}"]}) for rank in (1, 2, 3, 4, 5)] == [1, 3, 5, 7, 9]
    symbols = sigils.authored.load_symbols(sigils.ROOT)
    entry = {"name": "X", "text": sigils.fingerprint(cantrip), "school": "Evocation", "essence": {"Fire": 10.0},
             "intent": {"Burst": 10.0}, "reach": "medium", "flow": "projectile", "note": ""}
    assert sigils.current(cantrip, {"spell_x": entry}, symbols) == entry
    assert sigils.current({**cantrip, "text": "Other words."}, {"spell_x": entry}, symbols) is None
    assert sigils.current(cantrip, {"spell_x": {**entry, "school": "Pyromancy"}}, symbols) is None


def test_the_stage_draws_a_sigil_at_its_own_level():
    class Archetype:
        key, name = "spell_pyre", "Pyre"
        data = {"sigil": {"school": "Evocation", "essence_top": ["Fire"], "level": 3}}

    assert spell_of(Archetype) == {"id": "spell_pyre", "name": "Pyre", "level": 3, "school": "Evocation",
                                   "sigil_params": Archetype.data["sigil"]}
    Archetype.data = {"id": 191, "level": 5, "school": "Evocation", "sigil": {"school": "Evocation", "essence_top": ["Fire"]}}
    assert spell_of(Archetype)["level"] == 5


def test_twilight_spells_are_cast_from_the_sheet_at_their_rank():
    """Plan 139: the spells' category is used from the sheet, a spell's level is its rank (a cantrip: none), and
    "Cast a spell at rank N" is a way to cast the spells of that rank or lower. In DnD Basic too."""
    for key in ("archive/dnd_twinterview_lite", "dnd_basic"):
        doc = _template(key)
        assert next(c for c in doc["archetype_categories"] if c["key"] == sigils.CATEGORY)["book"] is True
        for spell in sigils.spells_of(doc["archetypes"]):
            tags = spell["tags"]
            rank = next(int(t[5:]) for t in tags if t.startswith("rank_"))
            assert spell["data"]["level"] == (0 if "cantrip" in tags else rank), spell["name"]
        actions = {a["key"]: a for a in doc["actions"]}
        for rank in range(1, 6):
            cast = actions[f"cast_rank_{rank}"]
            assert cast["uses"] == {"category": "spell", "level": rank} and cast["kind"] == "spell"
        assert actions["feed"]["kind"] == "ability" and actions["nights_toll"]["kind"] == "system" and "kind" not in actions["long_rest"]
