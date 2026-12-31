"""The spells' authored sigil vectors (spellbook/lib/authored.py): what an AI says a spell is made of, kept with the
fingerprint of the text it read; what needs authoring again; the sigil parameters worked out from an entry."""
import copy
import json
import shutil
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1] / "spellbook"
sys.path.insert(0, str(ROOT))

from lib import alike, authored, catalog, doubts, examples, learned  # noqa: E402


def _spell(spell_id, name, description, school="Evocation", level=3):
    return {"id": spell_id, "name": name, "level": level, "school": school, "casting_time": "1 action",
            "range": "150 feet", "components": "V, S, M", "duration": "Instantaneous", "ritual": False,
            "description": description}


def _answer(spell, **over):
    return {"id": spell["id"], "name": spell["name"], "essence": {"Fire": 10}, "intent": {"Burst": 10},
            "reach": "far", "flow": "burst", "note": "A ball of fire.", **over}


@pytest.fixture
def root(tmp_path):
    """A spellbook folder of its own: the real symbols and settings, an empty store."""
    (tmp_path / "database" / "sigils").mkdir(parents=True)
    (tmp_path / "database" / "spells").mkdir(parents=True)
    shutil.copy(ROOT / "database" / "sigils" / "symbols_definitions.json", tmp_path / "database" / "sigils")
    shutil.copy(ROOT / "database" / "spells" / "process_params.json", tmp_path / "database" / "spells")
    return tmp_path


def test_a_fingerprint_follows_what_an_author_reads():
    fire = _spell(1, "Fireball", "<p>A bright streak   flashes.</p>")
    same = {**fire, "description": "<p>A bright streak flashes.</p>", "classes": ["Wizard"], "sigil_params": {"x": 1}}
    assert authored.fingerprint(fire) == authored.fingerprint(same)  # markup, spacing and other fields aren't read
    assert authored.fingerprint(fire) != authored.fingerprint({**fire, "description": "<p>A dim streak flashes.</p>"})
    assert authored.fingerprint(fire) != authored.fingerprint({**fire, "range": "Touch"})
    assert authored.plain("<p>One &amp;  two</p><ul><li>three</li></ul>") == "One & two\nthree"


def test_answers_are_checked_and_kept_all_or_none(root):
    fire, ice = _spell(1, "Fireball", "Fire."), _spell(2, "Ice Storm", "Hail.")
    bad = [
        _answer(fire, essence={"Flame": 10}),          # not a symbol
        _answer(fire, essence={}),                     # nothing
        _answer(fire, intent={"Burst": 0}),            # no weight
        _answer(fire, intent={"Burst": 11}),           # too much
        _answer(fire, essence={"Fire": True}),
        _answer(fire, reach="very far"),
        _answer(fire, flow="ball"),
        _answer(fire, essence={n: 5 for n in ("Fire", "Cold", "Air", "Earth", "Water", "Light", "Sound")}),
        {**_answer(fire), "id": 99},                   # no such spell
        "Fireball",
    ]
    for answer in bad:
        result = authored.apply_answers(root, [fire, ice], [_answer(ice), answer], "test", "2026-12-31")
        assert result["kept"] == 0 and len(result["problems"]) == 1, answer
        assert authored.load_store(root) == {}  # the good one beside it wasn't kept either
    twice = authored.apply_answers(root, [fire, ice], [_answer(fire), _answer(fire)], "test", "2026-12-31")
    assert "answered twice" in twice["problems"][0]

    kept = authored.apply_answers(root, [fire, ice], [
        _answer(fire, essence={"Light": 2, "Fire": 8}, reach=" FAR ", note="  a   ball\nof fire "),
        _answer(ice, essence={"Cold": 10, "Stone": 5}, intent={"Burst": 10}),
    ], "claude-test", "2026-12-31")
    assert kept == {"kept": 2, "problems": []}
    store = authored.load_store(root)
    entry = store["1"]
    # The strongest is the measure (10), strongest first; the text and symbols it was made from are kept with it
    assert entry["essence"] == {"Fire": 10.0, "Light": 2.5} and entry["reach"] == "far" and entry["note"] == "a ball of fire"
    assert entry["text"] == authored.fingerprint(fire) and entry["by"] == "claude-test" and entry["on"] == "2026-12-31"
    assert entry["symbols"] == authored.symbols_fingerprint(authored.load_symbols(root))
    # One spell a line, so a change is one line of a diff
    lines = authored.store_path(root).read_text(encoding="utf-8").splitlines()
    assert sum(1 for line in lines if line.startswith('    "')) == 2 and json.loads("\n".join(lines))["format"] == authored.FORMAT


def test_review_says_what_needs_an_author(root):
    fire, ice, new = _spell(1, "Fireball", "Fire."), _spell(2, "Ice Storm", "Hail."), _spell(3, "Gust", "Wind.")
    old = _spell(4, "Old Spell", "Gone tomorrow.")
    authored.apply_answers(root, [fire, ice, old], [_answer(fire), _answer(ice), _answer(old)], "test", "2026-12-31")
    changed = {**ice, "description": "Hail and sleet."}
    found = authored.review(root, [fire, changed, new])
    names = {key: [row["name"] for row in rows] for key, rows in found.items()}
    assert names == {"missing": ["Gust"], "changed": ["Ice Storm"], "symbols": [], "gone": ["Old Spell"], "current": ["Fireball"]}

    # The work files hold exactly what needs doing, with the symbols to choose from
    paths = authored.work_batches(root, [fire, changed, new], {"2", "3"}, size=1)
    assert [p.name for p in paths] == ["batch_01.json", "batch_02.json"]
    first = json.loads(paths[0].read_text(encoding="utf-8"))
    assert first["answer_file"] == "answer_01.json" and [s["name"] for s in first["spells"]] == ["Ice Storm"]
    assert first["spells"][0]["description"] == "Hail and sleet." and "sigil_params" not in first["spells"][0]
    assert {s["name"] for s in first["symbols"]["Essence"]} >= {"Fire", "Cold", "Magic"}
    assert [p.name for p in authored.work_batches(root, [fire, changed, new], {"3"})] == ["batch_01.json"]
    assert len(list(authored.work_dir(root).glob("batch_*.json"))) == 1  # older work files are gone

    # Other symbol definitions make every vector one to look at again
    path = root / "database" / "sigils" / "symbols_definitions.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    data["Essence"]["symbols"][0]["definitions"]["description"] += " Changed."
    path.write_text(json.dumps(data), encoding="utf-8")
    assert [row["name"] for row in authored.review(root, [fire])["symbols"]] == ["Fireball"]


def test_an_entry_becomes_the_sigil_parameters(root):
    symbols = authored.load_symbols(root)
    params = json.loads((root / "database" / "spells" / "process_params.json").read_text(encoding="utf-8"))
    fire = _spell(1, "Fireball", "Fire.")
    entry = authored.clean_answer(_answer(fire, essence={"Fire": 10, "Light": 5, "Air": 4, "Sound": 2},
                                          intent={"Burst": 10, "Creation": 3}), symbols)
    sigil = authored.derive(fire, entry, symbols, params)
    # Drawn: the strongest, and what weighs at least half of it
    assert sigil["essence_top"] == ["Fire", "Light"] and sigil["intent_top"] == ["Burst"]
    assert (sigil["reach"], sigil["flow"]) == ("far", "burst")
    # The vectors cover every symbol, sum to 1 and keep the author's order
    assert set(sigil["essence"]) == set(authored.names(symbols, "Essence")) and abs(sum(sigil["essence"].values()) - 1) < 1e-9
    assert abs(sum(sigil["intent"].values()) - 1) < 1e-9
    essence = sigil["essence"]
    assert essence["Fire"] > essence["Light"] > essence["Air"] > essence["Sound"] > essence["Cold"] > 0
    assert sigil["essence_stats"]["dominance"] > 0.2  # decided, where the model's vectors were nearly flat
    for key in ("vector_noise", "angle_noise", "position_noise"):
        assert 0 <= sigil[key] <= 1
    assert len(sigil["rand_factors"]) == 5 and sigil == authored.derive(fire, entry, symbols, params)  # the same every time

    many = authored.clean_answer(_answer(fire, essence={"Fire": 10, "Light": 9, "Air": 8, "Sound": 7},
                                         intent={"Burst": 10, "Creation": 10, "Movement": 10}), symbols)
    crowded = authored.derive(fire, many, symbols, params)
    assert crowded["essence_top"] == ["Fire", "Light", "Air"] and crowded["intent_top"] == ["Burst", "Creation"]
    looser = authored.derive(fire, entry, symbols, {**params, "authored": {"essence_top_ratio": 0.4}})
    assert looser["essence_top"] == ["Fire", "Light", "Air"]  # the settings are the spell data's


def test_the_catalogue_takes_authored_vectors_first(root):
    params = json.loads((root / "database" / "spells" / "process_params.json").read_text(encoding="utf-8"))
    real = {spell["name"]: spell for spell in catalog.load_processed_spells(ROOT)}
    fire, shield = copy.deepcopy(real["Fireball"]), copy.deepcopy(real["Shield"])
    before = copy.deepcopy(shield["sigil_params"])
    authored.apply_answers(root, [fire, shield], [_answer(fire, essence={"Fire": 10}, intent={"Burst": 10})], "test", "2026-12-31")
    spells = [copy.deepcopy(fire), {**copy.deepcopy(shield), "sigil_params": {"school": "Abjuration", "ornamentation": {}, "style": {}}}]
    catalog._fill_sigil_params(root, spells, [fire, shield], params)
    made = spells[0]["sigil_params"]
    assert made["source"] == "authored" and made["essence_top"] == ["Fire"] and made["intent_top"] == ["Burst"]
    assert made["style"]["color_1"] != before["style"]["color_1"] and made["style"]["color_1"].startswith("rgb")
    # A spell nobody authored is estimated from the authored ones
    everything = catalog.load_processed_spells(ROOT)
    others = {key: entry for key, entry in authored.load_store(ROOT).items() if entry["name"] != "Shield"}
    authored.save_store(root, others)
    fresh = [{**copy.deepcopy(spell), "sigil_params": {"school": spell["school"], "ornamentation": {}, "style": {}}}
             for spell in everything]
    catalog._fill_sigil_params(root, fresh, everything, params)
    guessed = next(spell for spell in fresh if spell["name"] == "Shield")["sigil_params"]
    assert guessed["source"] == "estimated" and guessed["intent_top"][0] == "Protection" and guessed["reach"] == "touch"
    assert sum(1 for spell in fresh if spell["sigil_params"]["source"] == "authored") == len(others)

    # With nothing authored, and the model not installed, a spell keeps what the catalogue had for it
    authored.save_store(root, {})
    kept = [{**copy.deepcopy(shield), "sigil_params": {"school": "Abjuration", "ornamentation": {}, "style": {}}}]
    catalog._fill_sigil_params(root, kept, [shield], params)
    assert {k: v for k, v in kept[0]["sigil_params"].items() if k != "source"} == {k: v for k, v in before.items() if k != "source"}


def test_a_spell_nobody_authored_is_estimated_from_the_authored_ones():
    spells = catalog.load_processed_spells(ROOT)
    vectors = authored.load_store(ROOT)
    estimator = learned.Estimator(spells, vectors)
    symbols = authored.load_symbols(ROOT)
    new = _spell(1, "Cinder Lance", "<p>You hurl a lance of flame at a creature within range. Make a ranged spell attack. "
                 "On a hit, the target takes 4d6 fire damage and catches fire.</p>", level=2)
    guess = estimator.estimate(new)
    assert next(iter(guess["essence"])) == "Fire" and next(iter(guess["intent"])) == "Burst"
    assert guess["reach"] == "far" and guess["flow"] == "projectile" and guess["note"].startswith("Estimated from")
    authored.clean_answer({**guess, "id": 1, "name": "Cinder Lance"}, symbols)  # an answer like an author's
    mend = _spell(2, "Soothing Hands", "<p>A creature you touch regains hit points equal to 2d8 + your spellcasting "
                  "ability modifier. This spell has no effect on undead or constructs.</p>", school="Abjuration", level=1)
    mend["range"] = "Touch"
    healed = estimator.estimate(mend)
    assert next(iter(healed["essence"])) == "Life" and next(iter(healed["intent"])) == "Protection" and healed["reach"] == "touch"
    # A spell cast on oneself reaches as far as what it does
    assert learned.reach_of({"range": "Self (60-foot cone)", "description": ""}) == "medium"
    assert learned.reach_of({"range": "Self", "description": "You teleport up to 30 feet to a space you can see."}) == "close"
    assert learned.reach_of({"range": "Self", "description": "Your skin turns to bark."}) == "touch"
    assert learned.Estimator([], {}).estimate(new) is None  # nothing to compare with

    # How well it does, each spell estimated without itself and its other editions: far from chance, short of an author
    found = learned.measure(spells, vectors)
    assert found["spells"] == len(spells)
    assert found["essence"] > 0.65 and found["intent"] > 0.75 and found["reach"] > 0.8 and found["flow"] > 0.75, found
    assert found["essence_drawn"] > 0.75 and found["intent_drawn"] > 0.85, found
    # A ward names damage and rolls none: it isn't taken for a spell that deals it
    ward = _spell(3, "Ember Guard", "<p>A creature you touch has resistance to fire damage and cold damage, and takes "
                  "no damage from mundane flames, for the duration.</p>", school="Abjuration", level=2)
    ward["range"] = "Touch"
    assert next(iter(estimator.estimate(ward)["intent"])) == "Protection"
    # The words the conventions tie to a symbol count for it
    step = _spell(4, "Blinkstep", "<p>You teleport up to 60 feet to an unoccupied space that you can see.</p>",
                  school="Conjuration", level=2)
    step["range"] = "Self"
    stepped = estimator.estimate(step)
    assert next(iter(stepped["essence"])) == "Space" and next(iter(stepped["intent"])) == "Movement"


def test_every_shipped_spell_has_a_current_vector():
    """Run `make spells-check` and have the work files answered when this fails: a spell came in or its text
    changed."""
    spells = catalog.load_processed_spells(ROOT)
    found = authored.review(ROOT, spells)
    for key in ("missing", "changed", "symbols", "gone"):
        assert found[key] == [], f"{key}: {[row['name'] for row in found[key]][:10]}"
    assert all(spell["sigil_params"].get("source") == "authored" for spell in spells)
    pack = json.loads((ROOT.parent / "packs" / "dnd_spells.json").read_text(encoding="utf-8"))
    assert pack  # rebuilt by `make spells-build`


def test_doubts_ask_about_entries_their_spell_disagrees_with():
    """lib/doubts.py: plain checks of an entry against the spell's own words; a doubt kept is not asked again."""
    fire = _spell(1, "Fireball", "<p>Each creature takes 8d6 fire damage. It is immune to poison damage.</p>")
    good = _answer(fire)
    assert doubts.doubts(fire, good) == []
    # The one damage it rolls isn't drawn; the first essence is a thing the text never names
    cold = {**good, "essence": {"Cold": 10, "Fire": 2}}
    asked = doubts.doubts(fire, cold)
    assert [doubts.kind(d) for d in asked] == ["essence", "essence"] and "fire" in asked[0] and "Cold comes first" in asked[1]
    # Reach: two classes away from the range line asks; a neighbouring class is the author's judgement
    assert [doubts.kind(d) for d in doubts.doubts(fire, {**good, "reach": "close"})] == ["reach"]
    assert doubts.doubts(fire, {**good, "reach": "medium"}) == []
    carried = _spell(2, "Far Sight", "<p>You teleport to a place you know.</p>")
    carried["range"] = "Self"
    assert doubts.doubts(carried, _answer(carried, essence={"Space": 10}, reach="unlimited")) == []
    # Flow: the range or the name says a shape
    cone = {**_spell(3, "Burning Hands", "<p>Flames: 3d6 fire damage.</p>"), "range": "Self (15-foot cone)"}
    assert [doubts.kind(d) for d in doubts.doubts(cone, _answer(cone, reach="close"))] == ["flow"]
    assert doubts.doubts(cone, _answer(cone, reach="close", flow="cone")) == []
    wall = _spell(4, "Wall of Fire", "<p>A wall of flame: 5d8 fire damage.</p>")
    assert [doubts.kind(d) for d in doubts.doubts(wall, _answer(wall))] == ["flow"]
    # A choice among five kinds of damage is Magic alone
    any_kind = _spell(5, "Chaos Orb", "<p>It takes 2d6 acid, cold, fire, lightning, or thunder damage (your choice).</p>")
    assert [doubts.kind(d) for d in doubts.doubts(any_kind, _answer(any_kind))] == ["essence"]
    assert doubts.doubts(any_kind, _answer(any_kind, essence={"Magic": 10, "Air": 4})) == []
    # Kept: the entry says which kinds it was kept through, and only those are quiet
    vectors = {"1": dict(cold, reach="close"), "4": _answer(wall)}
    assert doubts.keep(vectors, [fire, wall, any_kind]) == 2
    assert vectors["1"]["kept"] == ["essence", "reach"] and vectors["4"]["kept"] == ["flow"]
    assert doubts.open_doubts(fire, vectors["1"]) == [] and doubts.keep(vectors, [fire, wall]) == 0
    vectors["4"]["kept"] = []
    assert [doubts.kind(d) for d in doubts.open_doubts(wall, vectors["4"])] == ["flow"]


def test_no_shipped_vector_is_left_in_doubt():
    """Every doubt about a shipped vector was answered or kept by its author (spell_vectors.py doubts)."""
    vectors = authored.load_store(ROOT)
    left = [spell["name"] for spell in catalog.load_processed_spells(ROOT)
            if doubts.open_doubts(spell, vectors[str(spell["id"])])]
    assert left == []


def test_spells_that_draw_alike_are_found_and_kept():
    """lib/alike.py: different spells of one school and level drawing the same symbols, reach and flow."""
    fire, blaze = _spell(1, "Fireball", "<p>Fire.</p>"), _spell(2, "Blaze", "<p>Fire.</p>")
    again = _spell(3, "Fireball", "<p>Fire, in another book.</p>")
    higher = _spell(4, "Inferno", "<p>Fire.</p>", level=5)
    spells = [fire, blaze, again, higher]
    vectors = {str(spell["id"]): _answer(spell) for spell in spells}
    # Editions of one spell are one spell; another level is another frame
    found = alike.groups(spells, vectors)
    assert [[spell["id"] for spell in group] for _key, group in found] == [[2, 1, 3]]
    assert alike.describe(found[0][0]) == "Evocation 3: Fire / Burst / far / burst"
    assert alike.groups([fire, again, higher], vectors) == []
    # A trace changes nothing; a second symbol that is drawn tells them apart
    vectors["2"]["essence"] = {"Fire": 10, "Air": 4}
    assert len(alike.groups(spells, vectors)) == 1
    vectors["2"]["essence"] = {"Fire": 10, "Air": 5}
    assert alike.groups(spells, vectors) == []
    vectors["2"] = _answer(blaze, reach="medium")
    assert alike.groups(spells, vectors) == []
    # Kept: the group is quiet until a spell that wasn't looked at draws like it
    vectors["2"] = _answer(blaze)
    assert alike.keep(vectors, spells) == 3 and vectors["1"]["kept"] == ["alike"]
    assert alike.open_groups(spells, vectors) == [] and alike.keep(vectors, spells) == 0
    ember = _spell(5, "Ember", "<p>Fire.</p>")
    vectors["5"] = _answer(ember)
    assert len(alike.open_groups(spells + [ember], vectors)) == 1


def test_no_shipped_spells_are_left_drawing_alike():
    """Every group of spells that draw alike was told apart or kept by its author (spell_vectors.py alike)."""
    assert alike.open_groups(catalog.load_processed_spells(ROOT), authored.load_store(ROOT)) == []


def test_the_authored_examples_show_every_symbol_and_are_current():
    """authored/EXAMPLES.md (lib/examples.py): what the next author reads beside the prompt, made from the store."""
    fire, ward = _spell(1, "Fireball", "<p>Fire.</p>"), _spell(2, "Ward", "<p>A ward.</p>", school="Abjuration", level=1)
    again = _spell(3, "Fireball", "<p>Fire, in another book.</p>")
    both = _spell(4, "Flame Strike", "<p>Holy fire.</p>", level=5)
    vectors = {"1": _answer(fire), "3": _answer(again), "4": _answer(both, essence={"Fire": 10, "Radiance": 8}),
               "2": _answer(ward, essence={"Magic": 10}, intent={"Protection": 10}, reach="touch", flow="point", note="A ward.")}
    symbols = authored.load_symbols(ROOT)
    text = examples.render([fire, ward, again, both], vectors, symbols)
    assert "3 spells are authored (4 with their other editions)" in text
    assert "### Fire (2 spells)" in text and "### Magic (1 spells)" in text and "### Water (0 spells)" in text
    assert text.count("**Fireball**") == 4  # once under its essence, its intent, its reach and its flow
    assert "- **Ward** (Abjuration, level 1, range 150 feet): essence Magic 10; intent Protection 10; touch; point. A ward." in text
    assert text.split("## Two natures")[1].count("- **") == 1 and "Radiance 8" in text.split("## Two natures")[1]
    for category in ("Essence", "Intent"):
        for name in authored.names(symbols, category):
            assert f"### {name} (" in text
    # The shipped file is the store's: `make spells-build` makes it again
    shipped = examples.path(ROOT).read_text(encoding="utf-8")
    assert shipped == examples.render(catalog.load_processed_spells(ROOT), authored.load_store(ROOT), symbols)
    assert "No authored spell has it first" not in shipped.split("## Reach")[0]  # every essence and intent is in use
