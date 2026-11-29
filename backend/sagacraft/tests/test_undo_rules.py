"""Plan 75: undo's rules, pure (domain/undo.py), with the draft's own examples."""
from domain import map_paint
from domain.undo import MISSING, Rules, redo, rules_for, take_back, take_back_row


def values() -> Rules:
    return rules_for("resources", "attributes")


def test_numbers_and_counters_go_back_by_what_changed():
    # Undoing "-4" on a Thorin who took 3 more since gives back the 4
    before, after, now = {"hp": {"current": 20, "max": 30}}, {"hp": {"current": 16, "max": 30}}, {"hp": {"current": 13, "max": 30}}
    assert take_back(before, after, now, values()) == {"hp": {"current": 17, "max": 30}}
    # A long rest set his HP from 6 to 20, he took 4 since (16): undone, 2 (as if the rest never happened)
    assert take_back({"hp": {"current": 6, "max": 30}}, {"hp": {"current": 20, "max": 30}}, {"hp": {"current": 16, "max": 30}},
                     values()) == {"hp": {"current": 2, "max": 30}}
    # Within its min and max; a number goes by its change
    assert take_back({"hp": {"current": 30, "max": 30}}, {"hp": {"current": 10, "max": 30}}, {"hp": {"current": 25, "max": 30}},
                     values()) == {"hp": {"current": 30, "max": 30}}
    assert take_back({"gold": 10, "note": "a"}, {"gold": 25, "note": "b"}, {"gold": 30, "note": "c"}, values()) == {"gold": 15, "note": "c"}


def test_still_as_left_goes_back_else_kept_and_named():
    r = Rules()
    assert take_back({"turn": 1}, {"turn": 2}, {"turn": 2}, r) == {"turn": 1}
    r = Rules()
    assert take_back({"turn": 1, "round": 1}, {"turn": 2, "round": 1}, {"turn": 3, "round": 2}, r) == {"turn": 3, "round": 2}
    assert r.kept == [("turn",)]
    # Untouched by the step: whatever it is now
    assert take_back({"a": 1, "b": 1}, {"a": 2, "b": 1}, {"a": 2, "b": 5}, Rules()) == {"a": 1, "b": 5}


def test_things_with_an_id_go_or_come_back():
    before = [{"id": "t1", "tile": [1, 1]}, {"id": "t2", "tile": [2, 2]}]
    after = [{"id": "t2", "tile": [2, 2]}, {"id": "t3", "tile": [5, 5]}]  # t1 removed, t3 added
    now = [{"id": "t2", "tile": [4, 4]}, {"id": "t3", "tile": [6, 6]}]  # t2 and t3 moved since
    out = take_back(before, after, now, Rules())
    assert out == [{"id": "t1", "tile": [1, 1]}, {"id": "t2", "tile": [4, 4]}]  # t3 goes anyway; t1 back; t2 kept
    # Only reordered (tabs moved), still in that order: the order it had
    tabs = [{"id": "a"}, {"id": "b"}, {"id": "c"}]
    assert take_back(tabs, [tabs[1], tabs[0], tabs[2]], [tabs[1], tabs[0], tabs[2], {"id": "d"}], Rules()) \
        == [tabs[0], tabs[1], tabs[2], {"id": "d"}]


def test_map_fog_paint_and_walls_tile_by_tile():
    grid = {"type": "square", "cols": 4, "rows": 1}
    r = rules_for("location_maps", "data", 4, map_paint.rle_decode, map_paint.rle_encode, map_paint.CHANNELS)
    before = {"fog": {"layers": {"5": "0000"}}, "layers": [{"id": "l1", "walls": ["0,0,0"],
                                                             "paint": {"tiles": map_paint.rle_encode(bytes([0, 0, 0, 0]))}}], "grid": grid}
    after = {"fog": {"layers": {"5": "2200"}}, "layers": [{"id": "l1", "walls": ["0,0,0", "1,0,0"],
                                                            "paint": {"tiles": map_paint.rle_encode(bytes([3, 3, 0, 0]))}}], "grid": grid}
    now = {"fog": {"layers": {"5": "2122"}}, "layers": [{"id": "l1", "walls": ["0,0,0", "1,0,0", "2,0,0"],
                                                         "paint": {"tiles": map_paint.rle_encode(bytes([3, 7, 0, 1]))}}], "grid": grid}
    out = take_back(before, after, now, r)
    assert out["fog"]["layers"]["5"] == "0122"  # tile 0 back; tile 1 changed since: kept
    assert out["layers"][0]["walls"] == ["0,0,0", "2,0,0"]
    assert list(map_paint.rle_decode(out["layers"][0]["paint"]["tiles"], 4)) == [0, 7, 0, 1]


def test_rows_and_redo():
    rules = lambda column: rules_for("stage_actors", column)  # noqa: E731
    # A row the step added goes; one it deleted comes back (not if it's there again)
    assert take_back_row("stage_actors", None, {"id": 1}, {"id": 1}, rules)[0] == "delete"
    assert take_back_row("stage_actors", {"id": 1, "config": {}}, None, None, rules)[:2] == ("insert", {"id": 1, "config": {}})
    assert take_back_row("stage_actors", {"id": 1}, None, {"id": 1}, rules)[0] == "keep"
    # An instance's values by their change, its other settings by the leaf rule; timestamps never
    before = {"id": 1, "config": {"instance": {"values": {"hp": {"current": 7, "max": 7}}}, "hidden": False}, "updated_at": 1}
    after = {"id": 1, "config": {"instance": {"values": {"hp": {"current": 2, "max": 7}}}, "hidden": True}, "updated_at": 2}
    now = {"id": 1, "config": {"instance": {"values": {"hp": {"current": 1, "max": 7}}}, "hidden": True}, "updated_at": 3}
    action, row, kept = take_back_row("stage_actors", before, after, now, rules)
    assert action == "update" and row["config"] == {"instance": {"values": {"hp": {"current": 6, "max": 7}}}, "hidden": False}
    assert row["updated_at"] == 3 and kept == []
    # Redo: the same rules, the other way
    assert redo(before["config"], after["config"], row["config"], rules("config"))["instance"]["values"]["hp"]["current"] == 1
    assert take_back_row("stage_actors", None, {"id": 1}, None, rules, again=True)[0] == "insert"
    assert take_back(MISSING, 5, MISSING, Rules()) is MISSING
