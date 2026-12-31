"""Processing the sigil art again: a symbol keeps the IDs it had (spellbook/generate_processed_symbols.py)."""
from spellbook import generate_processed_symbols as generator


def _files(tmp_path, svg, data):
    paths = (tmp_path / "a.svg", tmp_path / "a.json")
    paths[0].write_text(svg, encoding="utf-8")
    paths[1].write_text(data, encoding="utf-8")
    return paths


def test_ids_are_read_once_each_in_the_order_they_appear():
    texts = ['<g id="10000000007" href="#10000000003"/>', '{"10000000003": 1, "10000000009": 0.10000000001}']
    assert generator.ids_in_order(texts) == ["10000000007", "10000000003", "10000000009"]


def test_a_symbol_processed_again_keeps_its_ids(tmp_path):
    before = ['<g id="10000000001"><path id="10000000002"/></g>', '{"10000000002": "path"}']
    paths = _files(tmp_path, '<g id="10000000500"><path id="10000000501"/></g>', '{"10000000501": "path"}')
    counter = generator.IdCounter(10000000502)
    generator.keep_ids(paths, before, counter, 10000000500)
    assert [path.read_text(encoding="utf-8") for path in paths] == before
    assert counter.next_id == 10000000500


def test_a_symbol_whose_art_changed_keeps_its_new_ids(tmp_path):
    before = ['<g id="10000000001"/>', "{}"]
    svg = '<g id="10000000500"><path id="10000000501"/></g>'
    paths = _files(tmp_path, svg, "{}")
    counter = generator.IdCounter(10000000502)
    generator.keep_ids(paths, before, counter, 10000000500)
    assert paths[0].read_text(encoding="utf-8") == svg
    assert counter.next_id == 10000000502


def test_a_new_symbol_keeps_its_new_ids(tmp_path):
    paths = _files(tmp_path, '<g id="10000000500"/>', "{}")
    counter = generator.IdCounter(10000000501)
    generator.keep_ids(paths, [None, None], counter, 10000000500)
    assert counter.next_id == 10000000501
