"""The school frames of a sigil (spellbook/lib/sigils.py): the drawn ones, and the ones made from them for the spell
levels nobody drew (more rune bands around the same figure)."""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1] / "spellbook"
sys.path.insert(0, str(ROOT))

from lib import sigils  # noqa: E402


@pytest.fixture(scope="module")
def library():
    return sigils.build_sigil_library(ROOT)


def _frame(levels, level):
    return sigils.frame_of(levels, level)


def test_every_school_has_a_frame_for_every_spell_level(library):
    assert len(library["schools"]) == 8
    for school, levels in library["schools"].items():
        assert sorted(levels, key=int) == [str(level) for level in range(10)], school
        for level, record in levels.items():
            if "same_as" in record:
                assert "same_as" not in levels[record["same_as"]], (school, level)
                continue
            whole = sigils.frame_of(levels, level)
            assert whole["groups"] and whole["topology"]["essence"], (school, level)


def test_a_made_frame_is_the_drawn_one_with_more_around_it(library):
    settings = sigils.load_generated_tiers(ROOT)
    for school, levels in library["schools"].items():
        drawn = _frame(levels, 2)
        assert "viewbox_scale" not in drawn
        before = (len(drawn["groups"]), 1.0)
        for level in (3, 5, 8):
            made = _frame(levels, level)
            # The core is the drawn frame's: the same places for the essence, the intent, the reach and the flow.
            for part in ("essence", "intent", "reach", "flow", "ornamentation_l", "ornamentation_m"):
                assert made["topology"].get(part) == drawn["topology"].get(part), (school, level, part)
            assert made["groups"][:len(drawn["groups"])] == drawn["groups"]
            # More lines than the tier before, and a wider view that never passes what the settings allow.
            now = (len(made["groups"]), made["viewbox_scale"])
            assert now[0] > before[0] and now[1] > before[1], (school, level)
            assert now[1] <= settings["max_scale"] * settings["rim_step"] * settings["line_step"]
            before = now
            # Every line of it can be drawn, and is one stroke of the casting animation.
            ids = {str(entity["id"]) for group in made["groups"] for entity in group["entities"]}
            for group in made["groups"][len(drawn["groups"]):]:
                assert group["category"] == "main"
                for entity in group["entities"]:
                    assert f'id="{entity["symbol"]["id"]}"' in library["defs_html"]
            assert len(made["draw_chains"]) > len(drawn["draw_chains"])
            assert {str(i) for chain in made["draw_chains"] for i in chain["entities"]} <= ids


def test_a_higher_level_has_more_writing(library):
    """A frame with a band between two lines gets that band again, larger: the small rune places once more, each
    saying how much larger its rune is."""
    for school in ("evocation", "enchantment", "abjuration", "necromancy"):
        levels = library["schools"][school]
        drawn = _frame(levels, 2)["topology"]["ornamentation_s"]
        made = _frame(levels, 3)["topology"]["ornamentation_s"]
        assert len(made) == 2 * len(drawn)
        scale = _frame(levels, 3)["viewbox_scale"]
        for old, new in zip(drawn, made[len(drawn):]):
            assert new["scale"] == scale and new["rotation"] == old["rotation"]
            assert new["x"] - 500 == pytest.approx((old["x"] - 500) * scale, abs=0.01)
            assert new["y"] - 500 == pytest.approx((old["y"] - 500) * scale, abs=0.01)
    # Conjuration's figure has no line inside its outline: its echoes are lines only.
    conjuration = library["schools"]["conjuration"]
    assert len(_frame(conjuration, 9)["topology"]["ornamentation_s"]) == len(
        _frame(conjuration, 2)["topology"]["ornamentation_s"])


def test_levels_share_a_frame_and_a_drawn_level_is_kept(library, monkeypatch):
    # As shipped, every level from 3 up has a frame of its own, never smaller than the one before
    for school, levels in library["schools"].items():
        made = [levels[str(level)] for level in range(3, 10)]
        assert all("extends" in record for record in made), school
        for earlier, later in zip(made, made[1:]):
            assert later["viewbox_scale"] >= earlier["viewbox_scale"] and len(later["groups"]) >= len(earlier["groups"]), school
            assert later["draw_chains"] != earlier["draw_chains"], school
    settings = {**sigils.load_generated_tiers(ROOT), "levels": {"1": ["band"], "3": ["band"], "4": ["band"], "5": []}}
    monkeypatch.setattr(sigils, "load_generated_tiers", lambda root_dir: settings)
    again = sigils.build_sigil_library(ROOT)["schools"]["evocation"]
    assert "extends" not in again["1"] and "extends" in again["3"] and sorted(again, key=int) == ["0", "1", "2", "3", "4"]
    assert again["4"] == {"same_as": "3"}  # the same steps: one frame


def test_every_frame_says_the_box_its_lines_are_drawn_in(library):
    """`box`: what a sigil is centred and sized by wherever it is shown (the page's data-drawn-box)."""
    for school, levels in library["schools"].items():
        drawn = _frame(levels, 2)["box"]
        left, top, right, bottom = drawn
        # Around the middle of the canvas across; a triangle's figure isn't around it down
        assert 0 < left < 500 < right < 1000 and 0 < top < 500 < bottom < 1000, school
        assert abs((left + right) / 2 - 500) < 1, school
        for level in range(3, 10):
            made = _frame(levels, level)
            scale = made["viewbox_scale"]
            grown = [500 + (value - 500) * scale for value in drawn]
            assert all(abs(got - want) < 0.2 for got, want in zip(made["box"], grown)), (school, level)
    # A triangle is measured by its own points, not by the box of the shape it was turned from
    assert library["schools"]["divination"]["0"]["box"] == [351.4, 328.4, 648.6, 585.8]
