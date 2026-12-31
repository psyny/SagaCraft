"""Build the client-side sigil library: a shared <defs> block of <symbol>s
plus the lookup tables the browser needs to compose each spell's sigil on
the fly, following database/sigils/composition_def.md.
"""

import copy
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

from generate_processed_symbols import INKSCAPE_NS, SODIPODI_NS, is_group, label_of
from lib.sigil_strokes import UnsupportedGeometry, _element_subpaths, build_draw_chains

# Frames for the spell levels nobody drew (see `_generated_tiers`): what
# process_params.json's "generated_tiers" leaves unsaid.
TIER_DEFAULTS = {
    "from_level": 2,
    "levels": {
        "3": ["band"],
        "4": ["band", "rim"],
        "5": ["band", "band"],
        "6": ["band", "rim", "band"],
        "7": ["band", "rim", "band", "rim"],
        "8": ["band", "band", "rim", "rim"],
        "9": ["band", "rim", "band", "rim", "rim"],
    },
    "rim_step": 1.035,
    "line_step": 1.08,
    "max_scale": 1.45,
    "outline_share": 0.95,
    "inner_share": 0.7,
}

ART_LAYER_LABELS = ("symbol_art", "sigil_art")
SKIP_ATTR_NAMESPACES = (INKSCAPE_NS, SODIPODI_NS)

# Color is driven entirely by the parent .immersive-sigil CSS (currentColor
# via .sigil-symbol-path / .sigil-symbol-stroke), never by the art itself.
# Drop internal ids so splitting one SVG into multiple symbols does not
# produce duplicate IDs in the shared <defs> block.
SKIP_ATTR_NAMES = ("fill", "stroke", "id")


def _art_root(root_dir):
    return Path(root_dir) / "database" / "sigils" / "art" / "processed"


def load_viewbox_per_level(root_dir):
    """Return the spell-level -> sigil viewBox size map from process_params.json."""
    params_path = Path(root_dir) / "database" / "spells" / "process_params.json"
    if not params_path.exists():
        return {}
    params = json.loads(params_path.read_text(encoding="utf-8"))
    return params.get("viewbox_per_level", {})


def load_generated_tiers(root_dir):
    """The settings of the generated frames, with their defaults."""
    params_path = Path(root_dir) / "database" / "spells" / "process_params.json"
    given = {}
    if params_path.exists():
        given = json.loads(params_path.read_text(encoding="utf-8")).get("generated_tiers", {})
    return {**TIER_DEFAULTS, **given}


def _slugify(text):
    return "".join(ch if ch.isalnum() else "-" for ch in text.lower()).strip("-") or "x"


def _local_tag(tag):
    return tag.split("}", 1)[1] if tag.startswith("{") else tag


def _clean_copy(elem, drop_stroke_width=False):
    """Copy an element dropping inkscape/sodipodi bookkeeping and namespace
    prefixes, so it can be embedded directly as literal HTML (foreign
    content), matching the plain-tag style of svg_reuse_example.html.
    When `drop_stroke_width` is true, the `stroke-width` attribute is also
    stripped so callers can set it on a `<use>` reference instead."""
    new = ET.Element(_local_tag(elem.tag))
    for name, value in elem.attrib.items():
        if name.startswith("{"):
            uri, local = name[1:].split("}", 1)
            if uri in SKIP_ATTR_NAMESPACES:
                continue
            name = local
        if name in SKIP_ATTR_NAMES:
            continue
        if drop_stroke_width and name == "stroke-width":
            continue
        new.set(name, value)
    for child in elem:
        new.append(_clean_copy(child, drop_stroke_width=drop_stroke_width))
    return new


def _clean_entity_copy(elem):
    """Clean an entity element and return the cleaned element plus its original
    stroke-width. The returned element has no stroke-width attributes, so the
    value can be applied (and overridden) on the referencing `<use>`."""
    raw_stroke = elem.get("stroke-width")
    stroke_width = None
    if raw_stroke is not None:
        try:
            stroke_width = float(raw_stroke)
        except ValueError:
            pass
    return _clean_copy(elem, drop_stroke_width=True), stroke_width


def _art_layer(svg_path):
    root = ET.parse(svg_path).getroot()
    layer = next(
        (child for child in root if is_group(child) and label_of(child) in ART_LAYER_LABELS),
        None,
    )
    if layer is None:
        return None, None, None
    view_box = root.get("viewBox", "0 0 100 100")
    width = float(view_box.split()[2])
    return _clean_copy(layer), width, layer


def _symbol_markup(symbol_id, width, layer):
    inner = ET.tostring(layer, encoding="unicode")
    return f'<symbol id="{symbol_id}" viewBox="0 0 {width:g} {width:g}">{inner}</symbol>'


def _element_by_id(root, elem_id):
    for elem in root.iter():
        if _local_tag(elem.get("id", "")) == elem_id:
            return elem
    return None


def _register_school_entities(register, raw_layer, width, base_symbol_id, entity_map):
    """For a school SVG, register one symbol per entity and return per-group
    metadata containing entity lists. Each entity record includes its
    is_stroke flag, random_group, original stroke-width, and generated symbol
    id so the client can draw and optionally rescale stroke widths."""
    groups = (entity_map or {}).get("groups", {})
    entities = (entity_map or {}).get("entities", {})
    entity_symbols = {}

    for entity_id, entity_data in entities.items():
        elem = _element_by_id(raw_layer, entity_id)
        if elem is None:
            continue
        cleaned, stroke_width = _clean_entity_copy(elem)
        symbol_id = f"{base_symbol_id}--entity-{entity_id}"
        register(symbol_id, width, cleaned, entity_map)
        entity_symbols[entity_id] = {
            "id": entity_id,
            "is_stroke": entity_data.get("is_stroke", False),
            "random_group": entity_data.get("random_group", []),
            "stroke_width": stroke_width,
            "symbol": {"id": symbol_id, "size": width},
        }

    result = []
    for group_id, group_data in groups.items():
        result.append({
            "id": group_id,
            "category": group_data.get("category", ""),
            "random_group": group_data.get("random_group", []),
            "entities": [
                entity_symbols[entity_id]
                for entity_id in group_data.get("entities", [])
                if entity_id in entity_symbols
            ],
        })
    return result


def _school_draw_chains(raw_layer, entity_map):
    """Pen strokes for the draw-on-cast animation of a school frame (see
    lib/sigil_strokes.py). Empty when the frame has geometry that can't be
    chained; the client then falls back to tracing each shape as stored."""
    entities = (entity_map or {}).get("entities", {})
    elements = []
    for entity_id, entity_data in entities.items():
        if not entity_data.get("is_stroke", False):
            continue
        elem = _element_by_id(raw_layer, entity_id)
        if elem is not None:
            elements.append((entity_id, elem))
    try:
        return build_draw_chains(elements)
    except UnsupportedGeometry:
        return []


def _reach(elem, centre):
    """How far from the centre a stroke shape goes, or None if it can't be read."""
    try:
        subpaths = _element_subpaths(elem)
    except UnsupportedGeometry:
        return None
    points = [point for segments, _closed in subpaths for segment in segments for point in segment]
    if not points:
        return None
    return max(math.hypot(x - centre, y - centre) for x, y in points)


def _extent(raw_layer, entity_map):
    """The box a frame's lines are drawn in, `[left, top, right, bottom]`: the
    true one, from the shapes' own points (a browser measures a turned shape
    by the box it was turned in, which is larger). None if nothing is read."""
    xs, ys = [], []
    for entity_id, entity_data in (entity_map or {}).get("entities", {}).items():
        if not entity_data.get("is_stroke", False):
            continue
        elem = _element_by_id(raw_layer, entity_id)
        try:
            subpaths = _element_subpaths(elem) if elem is not None else []
        except UnsupportedGeometry:
            continue
        for segments, _closed in subpaths:
            for segment in segments:
                for x, y in segment:
                    xs.append(x)
                    ys.append(y)
    if not xs:
        return None
    return [round(min(xs), 1), round(min(ys), 1), round(max(xs), 1), round(max(ys), 1)]


def _grown(box, centre, scale):
    """A box grown from the centre."""
    return [round(centre + (value - centre) * scale, 1) for value in box] if box else None


def _outline(raw_layer, entity_map, centre, settings):
    """A frame's outer outline (the ids of the stroke shapes that go as far
    out as any) and its band ratio: how far the next line inside goes, as a
    share of the outline. The band between the two is where the frame writes
    the spell's name in small runes."""
    reaches = {}
    for entity_id, entity_data in (entity_map or {}).get("entities", {}).items():
        if not entity_data.get("is_stroke", False):
            continue
        elem = _element_by_id(raw_layer, entity_id)
        reach = _reach(elem, centre) if elem is not None else None
        if reach:
            reaches[entity_id] = reach
    if not reaches:
        return [], None
    top = max(reaches.values())
    outline = [entity_id for entity_id, reach in reaches.items() if reach >= settings["outline_share"] * top]
    inside = [
        reach for reach in reaches.values()
        if settings["inner_share"] * top <= reach < settings["outline_share"] * top
    ]
    return outline, (max(inside) / top if inside else None)


def _banded_record(register, source, steps, settings, symbol_id):
    """A frame for a level nobody drew: the drawn frame `source` with more
    around it, step by step outwards (`steps`: "band" or "rim"). A band is the
    frame's own outer band echoed one step larger (the outline again, and
    its small rune places, runes grown by the same step), so a higher level
    has the same figure, more lines and more writing, and the core stays as
    it was drawn. A figure with no line inside its outline to measure a band
    from (its points would run into an echo of its band) gets the outline
    echoed closer, with no writing; so does a band that would take the frame
    past `max_scale` (the core would get too small to read). A rim is the
    outline once more, just outside the last.

    The record holds only what it adds to the drawn frame it names
    (`extends`): the echoed lines (`groups`), how much larger each written
    band is (`bands`), every pen stroke of the whole frame (`draw_chains`)
    how much wider the sigil's view must be (`viewbox_scale`) and the box
    its lines are drawn in (`box`).
    `frame_of` gives the whole frame; the page's script does the same."""
    raw_layer, width, entity_map, from_level = source
    centre = width / 2
    outline, ratio = _outline(raw_layer, entity_map, centre, settings)
    if not outline:
        return None
    written = ratio is not None
    step = 1 / ratio if written else settings["line_step"]

    main = next(
        (group for group in (entity_map or {}).get("groups", {}).values() if group.get("category") == "main"), None
    )
    groups = []
    written_scales = []
    strokes = [
        (entity_id, _element_by_id(raw_layer, entity_id))
        for entity_id, entity_data in (entity_map or {}).get("entities", {}).items()
        if entity_data.get("is_stroke", False)
    ]
    strokes = [(entity_id, elem) for entity_id, elem in strokes if elem is not None]

    scale = 1.0
    for band, kind in enumerate(steps, 1):
        rim = kind == "rim"
        lines = not written or scale * step > settings["max_scale"]
        scale *= settings["rim_step"] if rim else settings["line_step"] if lines else step
        grow = f"translate({centre:g},{centre:g}) scale({scale:.5f}) translate({-centre:g},{-centre:g})"
        entities = []
        for entity_id in outline:
            echo = copy.deepcopy(_element_by_id(raw_layer, entity_id))
            echo_id = f"{entity_id}-b{band}"
            echo.set("id", echo_id)
            echo.set("transform", f"{grow} {echo.get('transform', '')}".strip())
            cleaned, stroke_width = _clean_entity_copy(echo)
            echo_symbol = f"{symbol_id}--entity-{echo_id}"
            register(echo_symbol, width, cleaned)
            entities.append({
                "id": echo_id,
                "is_stroke": True,
                "random_group": entity_map["entities"][entity_id].get("random_group", []),
                "stroke_width": stroke_width * scale if stroke_width is not None else None,
                "symbol": {"id": echo_symbol, "size": width},
            })
            strokes.append((echo_id, echo))
        groups.append({
            "id": f"band-{band}",
            "category": "main",
            "random_group": (main or {}).get("random_group", []),
            "entities": entities,
        })
        if not (rim or lines):
            written_scales.append(round(scale, 5))

    try:
        chains = build_draw_chains(strokes)
    except UnsupportedGeometry:
        chains = []
    return {
        "extends": from_level,
        "symbol": {"id": symbol_id, "size": width},
        "groups": groups,
        "bands": written_scales,
        "draw_chains": chains,
        "viewbox_scale": round(scale, 5),
        "box": _grown(_extent(raw_layer, entity_map), centre, scale),
    }


def frame_of(levels, level):
    """The whole frame a school draws a level with, from its records: a
    drawn frame as it is, a made one put on the drawn frame it extends (its
    lines after the drawn ones, and the small rune places once more per
    written band, moved out from the centre and marked with the band's
    scale)."""
    record = levels[str(level)]
    if "same_as" in record:
        record = levels[record["same_as"]]
    if "extends" not in record:
        return record
    base = levels[record["extends"]]
    centre = record["symbol"]["size"] / 2
    small = base["topology"].get("ornamentation_s", [])
    topology = dict(base["topology"])
    topology["ornamentation_s"] = small + [
        {
            **slot,
            "x": centre + (slot["x"] - centre) * scale,
            "y": centre + (slot["y"] - centre) * scale,
            "scale": scale,
        }
        for scale in record["bands"]
        for slot in small
    ]
    return {**record, "topology": topology, "groups": base["groups"] + record["groups"]}


def _generated_tiers(register, schools, sources, settings):
    """Give every school a frame for the levels it has no drawing for, made
    from its drawn frame of `from_level`, by the steps the settings give the
    level. Levels with the same steps share one record: the later ones only
    name the first (`{"same_as": level}`)."""
    from_level = str(settings["from_level"])
    for school, levels in schools.items():
        source = sources.get((school, from_level))
        if source is None:
            continue
        first = {}
        for level, steps in sorted(settings["levels"].items(), key=lambda item: int(item[0])):
            made = tuple(step for step in steps if step in ("band", "rim"))
            if level in levels or not made:
                continue
            if made in first:
                levels[level] = {"same_as": first[made]}
                continue
            record = _banded_record(
                register, source, made, settings, f"sig-school-{_slugify(school)}-{level}"
            )
            if record is not None:
                levels[level] = record
                first[made] = level


def build_sigil_library(root_dir):
    """Scan every processed sigil art asset and return everything needed to
    build spell sigils client-side: the shared symbol defs, per-category
    asset lookup tables, per-category fallbacks, school topology data, and
    per-symbol entity maps."""
    art_root = _art_root(root_dir)
    symbols_html = []
    entity_maps = {}

    def register(symbol_id, width, layer, entity_map=None):
        symbols_html.append(_symbol_markup(symbol_id, width, layer))
        if entity_map is not None:
            entity_maps[symbol_id] = entity_map

    named_categories = {"essence": {}, "intent": {}, "reach": {}, "flow": {}}
    for category, table in named_categories.items():
        folder = art_root / category
        if not folder.exists():
            continue
        for json_path in sorted(folder.glob("*.json")):
            svg_path = json_path.with_suffix(".svg")
            if not svg_path.exists():
                continue
            data = json.loads(json_path.read_text(encoding="utf-8"))
            metadata = data.get("metadata", {})
            subtype = metadata.get("subtype", "").lower()
            if not subtype:
                continue
            layer, width, _ = _art_layer(svg_path)
            if layer is None:
                continue
            size = int(round(width))
            symbol_id = f"sig-{category}-{_slugify(subtype)}-{size}"
            register(symbol_id, width, layer, data.get("entity_map"))
            table.setdefault(subtype, {})[size] = {"id": symbol_id, "size": size}

    runes = {}
    runes_folder = art_root / "ornamentation" / "runes"
    if runes_folder.exists():
        for json_path in sorted(runes_folder.glob("*.json")):
            svg_path = json_path.with_suffix(".svg")
            if not svg_path.exists():
                continue
            data = json.loads(json_path.read_text(encoding="utf-8"))
            metadata = data.get("metadata", {})
            variant = metadata.get("variant", "").lower()
            if not variant:
                continue
            layer, width, _ = _art_layer(svg_path)
            if layer is None:
                continue
            size = int(round(width))
            # Each rune can have one file per ornamentation slot size
            # (s / m / l), drawn with progressively thinner strokes so they
            # keep a similar weight once the slot scales them up.
            size_class = metadata.get("size_class", "s")
            symbol_id = f"sig-rune-{_slugify(variant)}-{size_class}"
            register(symbol_id, width, layer, data.get("entity_map"))
            runes.setdefault(variant, {})[size_class] = {"id": symbol_id, "size": size}

    geo = []
    geo_folder = art_root / "ornamentation" / "geo"
    if geo_folder.exists():
        for index, json_path in enumerate(sorted(geo_folder.glob("*.json"))):
            svg_path = json_path.with_suffix(".svg")
            if not svg_path.exists():
                continue
            data = json.loads(json_path.read_text(encoding="utf-8"))
            layer, width, _ = _art_layer(svg_path)
            if layer is None:
                continue
            size = int(round(width))
            symbol_id = f"sig-geo-{index}-{size}"
            register(symbol_id, width, layer, data.get("entity_map"))
            geo.append({"id": symbol_id, "size": size})

    schools = {}
    sources = {}
    schools_folder = art_root / "schools"
    if schools_folder.exists():
        for json_path in sorted(schools_folder.glob("*.json")):
            svg_path = json_path.with_suffix(".svg")
            if not svg_path.exists():
                continue
            data = json.loads(json_path.read_text(encoding="utf-8"))
            metadata = data.get("metadata", {})
            school = metadata.get("school", "").lower()
            level = metadata.get("level")
            if not school or level is None:
                continue
            layer, width, raw_layer = _art_layer(svg_path)
            if layer is None:
                continue
            symbol_id = f"sig-school-{_slugify(school)}-{level}"
            register(symbol_id, width, layer, data.get("entity_map"))
            groups_meta = _register_school_entities(
                register, raw_layer, width, symbol_id, data.get("entity_map")
            )
            schools.setdefault(school, {})[str(level)] = {
                "symbol": {"id": symbol_id, "size": width},
                "topology": data.get("topology", {}),
                "groups": groups_meta,
                "draw_chains": _school_draw_chains(raw_layer, data.get("entity_map")),
                "box": _extent(raw_layer, data.get("entity_map")),
            }
            sources[(school, str(level))] = (raw_layer, width, data.get("entity_map"), str(level))
    _generated_tiers(register, schools, sources, load_generated_tiers(root_dir))

    fallbacks = {
        category: sorted(table.keys())[0]
        for category, table in named_categories.items()
        if table
    }
    default_school = sorted(schools.keys())[0] if schools else None

    return {
        "defs_html": "".join(symbols_html),
        "assets": {
            "essence": named_categories["essence"],
            "intent": named_categories["intent"],
            "reach": named_categories["reach"],
            "flow": named_categories["flow"],
            "runes": runes,
            "geo": geo,
        },
        "fallbacks": fallbacks,
        "schools": schools,
        "default_school": default_school,
        "entity_maps": entity_maps,
    }
