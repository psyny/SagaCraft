"""The map painter (plans 47 to 50): the style's catalogue and art, the RLE channels, painting terrain, routes,
boundaries (on edges), scenery, effects and features, plan 47's paintings read into layers, layers seen together, the
grid changing, and what players get."""
import base64
import io
import json
import random
import re

import pytest

from PIL import Image

from domain import map_paint as mp
from domain import maps
from infrastructure.config.settings import settings
from tests.test_locations import _command, _location, _map_picture, _setup

SQUARE = {"type": "square", "size": 100, "x": 0, "y": 0, "cols": 6, "rows": 4}
HEX = {**SQUARE, "type": "hex"}


def values(paint, channel, grid=SQUARE):
    return list(mp.rle_decode(paint[channel], grid["cols"] * grid["rows"]))


def test_rle_round_trips_and_stays_small():
    rng = random.Random(4)
    for data in (bytes(1000), bytes([7]) * 700, bytes(rng.randrange(3) for _ in range(5000)), bytes([1, 2, 3])):
        assert bytes(mp.rle_decode(mp.rle_encode(data), len(data))) == data
    assert mp.rle_encode(bytes(40000)) == ""  # nothing painted: nothing kept
    big = bytes([3]) * 20000 + bytes([5]) * 20000  # a 200 x 200 map in two halves
    assert len(mp.rle_encode(big)) < 16
    assert list(mp.rle_decode("", 4)) == [0, 0, 0, 0]


def test_the_style_folder_is_the_catalogue_and_its_art_is_complete():
    cat = mp.catalogue()
    kinds = {t["kind"] for t in cat["types"]}
    assert kinds == {"terrain", "road", "river", "boundary", "scenery", "effect", "feature"}
    assert all(len(t["colors"]) == 3 and len(t["roles"]) == 3 for t in cat["types"])
    assert {t["category"] for t in cat["types"]} <= {c["key"] for c in cat["categories"]}
    assert len({t["key"] for t in cat["types"]}) == len(cat["types"])
    for style in mp.STYLES:
        pack = mp.style_pack(style)
        if pack["style"].get("wip"):
            assert {t["key"] for t in cat["types"]} <= {t["key"] for t in pack["types"]}
        else:
            assert {t["key"]: (t["kind"], t["roles"], len(t["art"].get("variants", []))) for t in pack["types"]} == {
                t["key"]: (t["kind"], t["roles"], t.get("variants", 0)) for t in mp.catalogue(style)["types"]
            }
        # Every type is drawn and every sprite named has an anchor and a raster source.
        for t in pack["types"]:
            art = t["art"]
            assert t["map_kinds"] and set(t["map_kinds"]) <= set(mp.KINDS), t["key"]
            if short := art.get("short"):
                assert t["kind"] in ("feature", "scenery", "boundary"), t["key"]
                full = min(layer["height"][0] for layer in art["layers"]) if t["kind"] == "scenery" else art["height"]
                assert 0 < short["height"] < full, t["key"]
                assert bool(short.get("sprite")) == (t["kind"] != "boundary"), t["key"]
            if t["kind"] == "terrain":
                assert art.get("fluid") or art.get("patterns") or art.get("surface"), t["key"]
                if "surface" in art:
                    assert pack["style"]["materials"]["ground"]["look"] == "painted", t["key"]
                    assert art["surface"] in ("meadow", "sand", "earth", "rock", "snow"), t["key"]
                # the ground shader's patterns (frontend/src/maps/painter/shader.ts, data.ts PATTERNS)
                assert {p["kind"] for p in art.get("patterns", [])} <= {"strokes", "stipple", "cracks", "flecks", "drifts", "sparkle", "puddles", "lava",
                                                                        "reeds", "fields", "tufts", "dunes", "cobbles", "tiles", "bricks", "ice", "boards", "strata"}, t["key"]
                assert len(art.get("patterns", [])) <= 2, t["key"]
            elif t["kind"] == "effect":
                # the sprite shader's particle shapes and motions (frontend/src/maps/painter/sprites.ts)
                assert art.get("particles") or art.get("layers") or art.get("light"), t["key"]
                for p in art.get("particles", []):
                    assert p["shape"] in ("glow", "puff", "spark", "leaf", "bubble", "mote", "flame"), t["key"]
                    assert p.get("motion", "still") in ("still", "wander", "rise", "fall", "drift", "pulse"), t["key"]
                    assert 0 < p["density"] <= 40 and 0 < p["size"][0] <= p["size"][1] <= 1, t["key"]
            elif t["kind"] == "boundary":
                assert art["look"] in ("fence", "palisade", "stone", "brick", "castle", "hedge", "cliff", "barrier",
                                       "slope", "fissure", "dam", "mesh", "glass", "concrete", "bulkhead"), t["key"]
                max_width = .5 if pack["style"].get("strict_plan") else .2
                assert 0 < art["height"] <= 0.6 and 0 < art["thickness"] <= max_width, t["key"]
                max_run = 1.2 if t["map_kinds"] == ["local"] else 0.6
                assert (art["look"] == "slope") == (0 < art.get("run", 0) <= max_run), t["key"]
            elif t["kind"] in ("road", "river"):
                assert art["look"] in ("dirt", "paved", "trail", "highway", "rail", "light", "river", "lava",
                                       "covered_bridge", "stone_viaduct", "rope_bridge", "ford", "raised_causeway",
                                       "aqueduct", "mountain_steps", "dry_wash", "lane_stripe", "lane_dash", "edge_light"), t["key"]
            elif t["kind"] == "scenery":
                assert art["layers"], t["key"]
                # plan 56: a layer shows within a range of densities (sprites a tile); the type's named densities, in
                # order, within its category's most; a type with ranges says its own count, at which something shows
                most = next(c for c in pack["categories"] if c["key"] == t["category"] and c["layer"] == "scenery")["per_tile"]
                spans = [layer.get("density", [0]) for layer in art["layers"]]
                for span in spans:
                    assert 1 <= len(span) <= 2 and 0 <= span[0] < (span[1] if len(span) > 1 else most + 1), t["key"]
                named = [d for d, _name in art.get("densities", [])]
                assert named == sorted(named) and all(0 < d <= most for d in named), t["key"]
                if any(len(span) > 1 or span[0] > 0 for span in spans):
                    own = art["per_tile"]
                    assert any(span[0] <= own < (span[1] if len(span) > 1 else most + 1) for span in spans), t["key"]
                assert 0 < mp.own_per_tile(art) <= most, t["key"]
            else:
                assert art["variants"] and art["height"] > 0, t["key"]
        painted = pack.get("painted_sprites", {})
        missing = mp.sprites_used(pack) - (pack["sprites"].keys() | painted.keys())
        assert not missing, missing
        for name, text in pack["sprites"].items():
            assert text.startswith("<svg") and "viewBox" in text and "data-anchor" in text, name
            assert not re.search(r"<(image|script|foreignObject)|href=", text), name  # self-contained, safe to draw
        for name, sprite in painted.items():
            assert len(sprite["anchor"]) == 2 and all(0 <= coordinate <= 1 for coordinate in sprite["anchor"]), name
            assert len(sprite["colors"]) == 3 and all(re.fullmatch(r"#[0-9a-fA-F]{6}", color) for color in sprite["colors"]), name
            with Image.open(io.BytesIO(base64.b64decode(sprite["image"].split(",", 1)[1]))) as image:
                assert image.format == "WEBP" and image.mode == "RGBA" and list(image.size) == sprite["size"], name
                assert image.getchannel("A").getextrema() == (0, 255), name
            with Image.open(io.BytesIO(base64.b64decode(sprite["roles"].split(",", 1)[1]))) as mask:
                assert mask.format == "WEBP" and mask.mode == "RGB", name
                # The mask can be stored smaller than the art. Both are sampled over the same sprite bounds.
                assert abs(mask.width * image.height - mask.height * image.width) <= max(image.size), name
        if style == "epic_fantasy":
            with Image.open(io.BytesIO(base64.b64decode(pack["ground_detail"].split(",", 1)[1]))) as material:
                assert material.format == "WEBP" and material.mode == "RGB"
                assert material.width == material.height and material.width & (material.width - 1) == 0
        if style == mp.LOCAL_STYLE:
            swatches = [t["art"]["floor"] for t in pack["types"] if "floor" in t["art"]]
            assert sorted(swatch["sample"] for swatch in swatches) == list(range(1, 11))
            assert all(0 < swatch["span"] <= 16 for swatch in swatches)
            with Image.open(io.BytesIO(base64.b64decode(pack["floor_finishes"].split(",", 1)[1]))) as material:
                assert material.format == "WEBP" and material.mode == "RGB" and material.size == (2048, 2048)
            with Image.open(io.BytesIO(base64.b64decode(pack["floor_relief"].split(",", 1)[1]))) as normals:
                assert normals.size == (1024, 1024)
                # The smooth industrial concrete has a perfectly flat normal.
                assert normals.crop((512, 256, 768, 512)).getextrema() == ((128, 128), (128, 128), (255, 255))
        assert pack["style"]["key"] == style and pack["version"]


def test_storybook_expansion_types_are_paintable_in_fantasy_and_inherited_by_previews():
    folder = mp.STYLES_DIR / "storybook" / "additions"
    keys = {t["key"] for file in folder.glob("*.json") for t in json.loads(file.read_text(encoding="utf-8"))["types"]}
    pack = mp.style_pack("storybook")
    types = [t for t in pack["types"] if t["key"] in keys]
    assert {t["kind"] for t in types} == {"boundary", "feature", "road", "scenery"}
    catalogue = {t["key"]: t for t in mp.catalogue()["types"]}
    assert all(catalogue[key]["themes"] == ["fantasy"] for key in keys)
    paint = mp.default_paint()
    mp.paint_tiles(paint, SQUARE, "enchanted.crystals", None, [[0, 0]], "scenery")
    mp.connect(paint, SQUARE, "road", "road.rope_bridge", None, [[1, 0], [2, 0], [3, 0]])
    mp.paint_edges(paint, SQUARE, "wall.spillway_dam", None, [[2, 1, 2]])
    mp.save_feature(paint, SQUARE, {"type": "feature.floating-island", "tile": [3, 2], "variant": 3}, "atlas")
    reloaded = mp.normalize_paint(paint, SQUARE)
    assert {entry["type"] for entry in reloaded["palette"]} == {"enchanted.crystals", "road.rope_bridge", "wall.spillway_dam"}
    assert reloaded["features"][0]["variant"] == 3
    sprites = mp.sprites_used({"types": types})
    assert {name for name in pack["sprites"] if name.startswith("fantasy-")} <= sprites
    for style in mp.STYLES:
        preview = mp.style_pack(style)
        if not preview["style"].get("wip"):
            continue
        assert keys <= {t["key"] for t in preview["types"]}
        assert sprites <= preview["sprites"].keys() | preview.get("painted_sprites", {}).keys()


def test_world_and_local_packs_have_independent_brushes_and_art():
    local = mp.style_pack(mp.LOCAL_STYLE)
    keys = {t["key"] for t in local["types"]}
    assert {"local.grass", "local.oak", "local.scribe-table", "local.ferns"} <= keys
    for style in mp.available_styles(development=True, kind="world"):
        world = mp.style_pack(style)
        assert keys.isdisjoint(t["key"] for t in world["types"])
        assert mp.sprites_used(local).isdisjoint(mp.sprites_used(world))
        assert all(t["map_kinds"] == ["world"] and "local_art" not in t for t in world["types"])
    assert all(t["map_kinds"] == ["local"] and "local_art" not in t for t in local["types"])
    paint = mp.default_paint()
    with pytest.raises(mp.PaintError):
        mp.paint_tiles(paint, SQUARE, "ground.grass", None, [[0, 0]], style=mp.LOCAL_STYLE)
    with pytest.raises(mp.PaintError):
        mp.save_feature(paint, SQUARE, {"type": "local.oak", "tile": [1, 1]}, "tree")
    tree = mp.save_feature(paint, SQUARE, {"type": "local.oak", "tile": [1, 1]}, "tree", style=mp.LOCAL_STYLE)
    assert tree["type"] == "local.oak"


def test_legacy_local_paint_is_upgraded_atomically_across_layers():
    data = maps.default_map()
    data["grid"] = {**data["grid"], **SQUARE}
    data["painter"]["kind"] = "local"
    ground = data["layers"][0]["paint"]
    data["layers"].append(maps.default_layer("upper", "Upper floor"))
    upper = data["layers"][1]["paint"]
    colors = ["#ff0000", "#006600", "#0000ff"]
    mp.paint_tiles(ground, SQUARE, "ground.grass", colors, [[0, 0]])
    mp.paint_tiles(ground, SQUARE, "scenery.local-oak", None, [[1, 2]], "scenery", style=mp.LEGACY_STYLE)
    mp.connect(ground, SQUARE, "river", "river.river", None, [[2, 1], [3, 1]], width=.4)
    upper["features"].append({"id": "ft1", "type": "feature.local-pine", "tile": [2, 1], "size": 1.6, "variant": 0,
                              "angle": 90, "offset": [.1, 0], "hidden": True, "name": "Secret tree", "colors": colors})
    upgraded = maps.normalize(data)
    assert upgraded["painter"]["style"] == mp.LOCAL_STYLE
    paint, upper_paint = (layer["paint"] for layer in upgraded["layers"])
    assert paint["palette"][0] == {"type": "local.grass", "colors": colors}
    assert paint["tiles"] == ground["tiles"] and paint["rivers"] == ground["rivers"]
    assert paint["palette"][-1]["type"] == "local.stream" and paint["palette"][-1]["width"] == .4
    assert not paint["scenery"] and paint["features"][0]["tile"] == [1, 2]
    assert paint["features"][0]["type"] == "local.oak"
    assert upper_paint["features"] == [{**upper["features"][0], "type": "local.pine"}]
    assert maps.normalize(upgraded) == upgraded
    assert data["painter"]["style"] == "storybook" and ground["palette"][0]["type"] == "ground.grass"

    mp.paint_tiles(upper, SQUARE, "ground.marsh", None, [[3, 2]])
    retained = maps.normalize(data)
    assert retained["painter"]["style"] == mp.LEGACY_STYLE
    assert retained["layers"][0]["paint"] == ground
    old_paint = retained["layers"][1]["paint"]
    assert old_paint["palette"][0]["type"] == "ground.marsh"
    assert old_paint["features"] == upper["features"]
    assert mp.render(old_paint, SQUARE, None, admin=False)["features"] == []


def test_blank_map_switches_to_its_local_catalog_and_rejects_cross_scale_brushes(api, client, root):
    saga_id, dm, _, _, _ = _setup(api, root)
    place = _location(api, saga_id, dm, "An encounter")
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map/command"
    _command(api, saga_id, dm, place["id"], "painter.set", changes={"theme": "future"})
    local = _command(api, saga_id, dm, place["id"], "painter.set", changes={"kind": "local"})
    assert local["painter"] == {"style": mp.LOCAL_STYLE, "kind": "local", "animated": False, "theme": "future"}
    for name, args in (
        ("painter.set", {"changes": {"style": "storybook"}}),
        ("paint.tiles", {"type": "ground.grass", "tiles": [[0, 0]]}),
        ("paint.features.add", {"features": [{"type": "feature.windmill", "tile": [0, 0]}]}),
    ):
        assert client.post(url, headers=dm, json={"name": name, "args": args}).status_code == 400
    painted = _command(api, saga_id, dm, place["id"], "paint.features.add",
                       features=[{"type": "local.oak", "tile": [0, 0]}])
    assert painted["paint"]["features"][0]["type"] == "local.oak"


def test_painterly_fantasy_has_every_tool_and_a_light_in_each_theme():
    pack = mp.style_pack(mp.LOCAL_STYLE)
    assert pack["themes"] == mp.themes()
    for theme in mp.THEME_KEYS:
        brushes = [brush for brush in pack["types"] if theme in brush["themes"]]
        assert {brush["layer"] for brush in brushes} == set(mp.LAYER_FILES)
        assert any(brush["category"] == "lights" and brush["art"].get("light") and brush["art"].get("toggleable") for brush in brushes)
        assert any(brush["category"] == "doors" and brush["art"].get("barrier") == "door" for brush in brushes)
    for brush in [brush for brush in pack["types"] if brush["kind"] == "river" and brush["art"]["look"] == "river"]:
        assert brush["roles"][2] == "Foam"
    assert all("normal" in sprite for sprite in pack["painted_sprites"].values())


def test_local_road_surfaces_and_lane_details_have_distinct_brushes():
    pack = mp.style_pack(mp.LOCAL_STYLE)
    types = {t["key"]: t for t in pack["types"]}
    for suffix in ("road-earth", "cobbles", "asphalt", "transit-pavement"):
        assert types[f"local.{suffix}"]["kind"] == "terrain"
    for suffix in ("trail", "asphalt-street", "luminal-road"):
        saved = types[f"local.{suffix}"]
        assert saved["kind"] == "road" and saved["picker"] is False
    for suffix in ("road-stripe", "road-dash", "road-edge-light"):
        assert types[f"local.{suffix}"]["kind"] == "road"
    assert types["local.road-edge-light"]["art"]["emission"]["intensity"] > 0
    sedan = types["local.modern-sedan"]["art"]
    assert 3 <= sedan["height"] <= 3.5
    assert 1.1 <= sedan["height"] * sedan["aspect"] <= 1.5


def test_effect_markers_switch_on_the_active_layer_and_undo(api, client, root):
    saga_id, dm, _, player, groups = _setup(api, root)
    place = _location(api, saga_id, dm, "The lamp room", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    _command(api, saga_id, dm, place["id"], "grid.set", changes={"type": "square", "cols": 6, "rows": 4})
    _command(api, saga_id, dm, place["id"], "painter.set", changes={"kind": "local"})
    lamp, smoke, pollen = [1, 0], [2, 0], [3, 0]
    for name, tile in (("fire", lamp), ("smoke", smoke), ("pollen", pollen)):
        _command(api, saga_id, dm, place["id"], "paint.effects", type=f"local.{name}", tiles=[tile])
    on_map = _command(api, saga_id, dm, place["id"], "paint.effect.set", tile=lamp, on=False)
    assert [(m["tile"], m["on"], m["toggleable"], m["light"]) for m in on_map["effect_markers"]] == [
        (lamp, False, True, True), (smoke, True, True, False), (pollen, True, False, False),
    ]
    assert values(on_map["paint"], "effects_off")[1:4] == [1, 0, 0]
    viewed = api.ok("GET", url, player)
    assert "effect_markers" not in viewed and values(viewed["paint"], "effects_off")[1] == 1
    payload = {"name": "paint.effect.set", "args": {"tile": lamp, "on": True}}
    assert client.post(f"{url}/command", headers=player, json=payload).status_code == 403
    payload["args"]["tile"] = pollen
    assert client.post(f"{url}/command", headers=dm, json=payload).status_code == 400

    restored = api.ok("POST", f"{url}/undo", dm)["map"]
    assert restored["effect_markers"][0]["on"]
    off_smoke = _command(api, saga_id, dm, place["id"], "paint.effect.set", tile=smoke, on=False)
    assert off_smoke["effect_markers"][1]["on"] is False
    repainted = _command(api, saga_id, dm, place["id"], "paint.effects", type="local.embers", tiles=[smoke])
    assert repainted["effect_markers"][1]["on"]
    _command(api, saga_id, dm, place["id"], "paint.effect.set", tile=lamp, on=False)
    _command(api, saga_id, dm, place["id"], "fog.set", enabled=True)
    _command(api, saga_id, dm, place["id"], "fog.paint", group_ids=[groups["players"]], state="2", tiles=[[5, 3]])
    assert values(api.ok("GET", url, player)["paint"], "effects_off")[1] == 0


def test_dedicated_lights_preserve_old_lamps_and_support_editing(api, client, root):
    saga_id, dm, _, player, groups = _setup(api, root)
    place = _location(api, saga_id, dm, "Lights", shared=[groups["players"]])
    pid = place["id"]
    url = f"/api/sagas/{saga_id}/locations/{pid}/map"
    _command(api, saga_id, dm, pid, "grid.set", changes={"type": "square", "cols": 6, "rows": 4})
    _command(api, saga_id, dm, pid, "painter.set", changes={"kind": "local"})
    migrated = _command(api, saga_id, dm, pid, "paint.effects", type="local.lantern-light", tiles=[[0, 0]])
    legacy = migrated["light_markers"][0]
    assert legacy["name"] == "Lantern light" and legacy["colors"] == ["#ffbc67", "#ffbc67", "#000000"]
    assert migrated["effect_markers"] == []
    placed = _command(api, saga_id, dm, pid, "paint.light.save",
                      light={"tile": [2, 1], "offset": [.2, -.2], "animation": "siren", "phase": 1,
                             "radius": 3.5, "colors": ["#ff7070", "#aa2222", "#423461"]})
    light = placed["light_markers"][1]
    assert light["radius"] == 3.5 and light["phase"] == 1 and light["on"]
    assert "light_markers" not in api.ok("GET", url, player)
    assert len(api.ok("GET", url, player)["paint"]["lights"]) == 2
    assert client.post(f"{url}/command", headers=player,
                       json={"name": "paint.light.set", "args": {"id": light["id"], "on": False}}).status_code == 403
    muted = _command(api, saga_id, dm, pid, "paint.light.set", id=light["id"], on=False)
    assert muted["light_markers"][1]["on"] is False
    assert len(api.ok("GET", url, player)["paint"]["lights"]) == 1
    assert api.ok("POST", f"{url}/undo", dm)["map"]["light_markers"][1]["on"]
    resized = _command(api, saga_id, dm, pid, "grid.set", changes={"cols": 2})
    assert [l["id"] for l in resized["light_markers"]] == [legacy["id"]]
    _command(api, saga_id, dm, pid, "fog.set", enabled=True)
    _command(api, saga_id, dm, pid, "fog.paint", group_ids=[groups["players"]], state="2", tiles=[[1, 3]])
    assert not api.ok("GET", url, player)["paint"]["lights"]


@pytest.mark.parametrize("grid_type", ["square", "hex"])
def test_painted_doors_windows_and_undo(api, client, root, grid_type):
    saga_id, dm, _, player, groups = _setup(api, root)
    place = _location(api, saga_id, dm, "An illuminated hall", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    door, window = [1, 1, 0], [1, 3, 0]
    _command(api, saga_id, dm, place["id"], "grid.set", changes={"type": grid_type, "cols": 6, "rows": 4})
    _command(api, saga_id, dm, place["id"], "painter.set", changes={"kind": "local"})
    _command(api, saga_id, dm, place["id"], "paint.boundaries", type="local.oak-door", edges=[door])
    closed = _command(api, saga_id, dm, place["id"], "paint.boundaries", type="local.stone-window", edges=[window])
    assert closed["doors"] == [{"open": False, "edge": door}]
    assert closed["walls"] == ["1,1,0", "1,3,0"]
    opened = _command(api, saga_id, dm, place["id"], "paint.door.set", edge=door, open=True)
    assert opened["doors"] == [{"open": True, "edge": door}]
    assert opened["walls"] == ["1,3,0"] and opened["paint"]["bound_open"]
    players = api.ok("GET", url, player)
    assert players["walls"] == ["1,3,0"] and players["paint"]["bound_open"] and "doors" not in players
    assert client.post(f"{url}/command", headers=player,
                       json={"name": "paint.door.set", "args": {"edge": door, "open": False}}).status_code == 403
    undo = api.ok("POST", f"{url}/undo", dm)["map"]
    assert undo["doors"] == [{"open": False, "edge": door}]
    assert undo["walls"] == closed["walls"]
    assert client.post(f"{url}/command", headers=dm,
                       json={"name": "paint.door.set", "args": {"edge": window, "open": True}}).status_code == 400


def test_legacy_catalogue_has_modern_and_future_brushes_at_both_scales():
    types = {t["key"]: t for t in mp.style_pack(mp.LEGACY_STYLE)["types"]}
    for theme in ("modern", "future"):
        for kind in mp.KINDS:
            layers = {t["layer"] for t in types.values() if theme in t["themes"] and kind in t["map_kinds"]
                      and t["category"].startswith(f"{theme}-")}
            assert layers == set(mp.LAYER_FILES), (theme, kind)
    assert types["feature.modern-airfield"]["map_kinds"] == ["world"]
    assert types["feature.modern-sedan"]["map_kinds"] == ["local"]
    assert types["feature.modern-freighter"]["map_kinds"] == ["world", "local"]
    assert types["feature.future-elevator"]["map_kinds"] == ["world"]
    assert types["feature.future-airlock"]["map_kinds"] == ["local"]
    assert types["feature.future-shuttle"]["map_kinds"] == ["world", "local"]


def test_styles_are_cached_and_wip_packs_are_development_only(client, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "development")
    styles = {s["key"]: s for s in client.get("/api/map-painter").json()["styles"]}
    for key in mp.STYLES:
        meta = mp.style_pack(key)["style"]
        assert styles[key] == {"key": key, "name": meta["name"], "wip": bool(meta.get("wip")),
                               "description": meta["description"], "map_kind": meta["map_kind"]}
        url = f"/api/map-painter/{key}"
        res = client.get(url)
        assert res.status_code == 200 and "max-age" in res.headers["cache-control"]
        assert res.json()["types"]
        assert client.get(url, headers={"If-None-Match": res.headers["etag"]}).status_code == 304
    assert client.get("/api/map-painter/nope").status_code == 404
    monkeypatch.setattr(settings, "app_env", "production")
    assert {style["key"] for style in client.get("/api/map-painter").json()["styles"]} == {"storybook", mp.LOCAL_STYLE}
    assert client.get(f"/api/map-painter/{mp.LEGACY_STYLE}").status_code == 200
    for key in ("lowpoly", "epic_fantasy"):
        assert client.get(f"/api/map-painter/{key}").status_code == 404


def test_a_wip_pack_can_omit_brushes_and_their_assets():
    base = mp.style_pack("storybook")
    preview = {"categories": [], "types": [], "sprites": {"citadel": "<svg>preview</svg>"}}
    mp._fill_wip_pack(preview, base)
    assert preview["categories"] == base["categories"] and preview["types"] == base["types"]
    assert preview["sprites"]["citadel"] == "<svg>preview</svg>"
    assert mp.sprites_used(preview) <= (preview["sprites"].keys() | preview.get("painted_sprites", {}).keys())


def test_older_styles_read_as_storybook():
    # plan 48: sketch renamed Storybook, diorama dropped (the styles mechanism stays)
    for old in ("sketch", "diorama", None, "storybook"):
        assert mp.normalize_settings({"style": old})["style"] == "storybook"
    water = mp.CATALOGUE["water.ocean"]
    assert water["roles"] == ["Water", "Deep", "Shoreline"]


def test_terrain_painting_shares_and_prunes_the_palette():
    paint = mp.default_paint()
    mp.paint_tiles(paint, SQUARE, "ground.sand", None, [[0, 0], [1, 0], [99, 0]])  # off the grid: ignored
    mp.paint_tiles(paint, SQUARE, "ground.sand", None, [[2, 0]])
    mp.paint_tiles(paint, SQUARE, "ground.sand", ["#112233"], [[3, 0]])  # other colours: another entry
    assert [e["colors"][0] for e in paint["palette"]] == ["#e8d49a", "#112233"]
    assert values(paint, "tiles")[:4] == [1, 1, 1, 2]
    mp.paint_tiles(paint, SQUARE, None, None, [[0, 0], [1, 0], [2, 0]])  # erased: the unused entry goes
    assert [e["colors"][0] for e in paint["palette"]] == ["#112233"] and values(paint, "tiles")[:4] == [0, 0, 0, 1]
    for bad in (("nope", None), ("road.dirt", None), ("trees.pine", None), ("ground.sand", ["red"])):
        try:
            mp.paint_tiles(paint, SQUARE, bad[0], bad[1], [[0, 0]])
        except mp.PaintError:
            continue
        raise AssertionError(bad)


def test_roads_join_tiles_both_ways_and_rivers_flow():
    paint = mp.default_paint()
    # Square: E, SE, S, SW, W, NW, N, NE; (0,0) → (1,1) → (2,1): SE then E
    mp.connect(paint, SQUARE, "road", "road.dirt", None, [[0, 0], [1, 1], [2, 1]])
    roads = values(paint, "roads")
    assert roads[0] == 1 << 1 and roads[7] == (1 << 5) | (1 << 0) and roads[8] == 1 << 4
    assert values(paint, "road_kinds")[:9] == [1, 0, 0, 0, 0, 0, 0, 1, 1]
    # A junction: another road through (1,1) going down
    mp.connect(paint, SQUARE, "road", "road.dirt", None, [[1, 1], [1, 2]])
    assert values(paint, "roads")[7] == (1 << 5) | (1 << 0) | (1 << 2)
    # Erasing a step parts the two tiles; erasing one tile alone clears it and its neighbours' arms to it
    mp.connect(paint, SQUARE, "road", None, None, [[1, 1], [2, 1]], erase=True)
    assert values(paint, "roads")[8] == 0 and values(paint, "road_kinds")[8] == 0
    mp.connect(paint, SQUARE, "road", None, None, [[1, 1]], erase=True)
    assert not any(values(paint, "roads")) and paint["palette"] == []
    # Rivers flow the way they're drawn
    mp.connect(paint, SQUARE, "river", "river.river", None, [[0, 3], [1, 3], [2, 3]])
    out = values(paint, "river_out")
    assert out[18] == 1 and out[19] == 1 and out[20] == 0
    # Hex (odd rows shifted right): E, SE, SW, W, NW, NE; (1,0) → (1,1) is SE from an even row
    hexes = mp.default_paint()
    mp.connect(hexes, HEX, "road", "road.paved", None, [[1, 0], [1, 1], [2, 2]])
    roads = values(hexes, "roads", HEX)
    assert roads[1] == 1 << 1  # SE
    assert roads[7] == (1 << 4) | (1 << 1)  # back NW to (1,0); SE from an odd row: (2,2)
    assert roads[14] == 1 << 4
    mp.connect(hexes, HEX, "road", "road.paved", None, [[0, 0], [3, 3]])  # not neighbours: nothing
    assert values(hexes, "roads", HEX)[0] == 0


def test_rivers_flow_a_b_or_as_the_rivers_they_join():
    paint = mp.default_paint()
    # b: toward the north or west, whichever way it's drawn
    mp.connect(paint, SQUARE, "river", "river.river", None, [[0, 0], [1, 0], [2, 0]], flow="b")
    assert values(paint, "river_out")[:3] == [0, 16, 16]  # (2,0) flows west into (1,0), (1,0) into (0,0)
    # painted over with a: toward the south or east
    mp.connect(paint, SQUARE, "river", "river.river", None, [[2, 0], [1, 0]], flow="a")
    assert values(paint, "river_out")[:3] == [0, 1 | 16, 0]
    # join: going on from (2,0), drawn either way, it flows on away from the river it leaves; alone, it's a
    joined = mp.default_paint()
    mp.connect(joined, SQUARE, "river", "river.river", None, [[1, 0], [2, 0]], flow="a")  # (1,0) → (2,0)
    mp.connect(joined, SQUARE, "river", "river.river", None, [[2, 2], [2, 1], [2, 0]])  # drawn up to it
    out = values(joined, "river_out")
    assert out[2] & (1 << 2) and out[8] & (1 << 2)  # (2,0) → (2,1) → (2,2): on downstream
    mp.connect(joined, SQUARE, "river", "river.river", None, [[5, 3], [4, 3]])
    assert values(joined, "river_out")[22] == 1 and values(joined, "river_out")[23] == 0  # alone: a (east)
    try:
        mp.connect(joined, SQUARE, "river", "river.river", None, [[0, 0], [1, 0]], flow="up")
    except mp.PaintError:
        pass
    else:
        raise AssertionError("an unknown flow")


def test_scenery_is_its_own_layer_over_the_terrain():
    paint = mp.default_paint()
    mp.paint_tiles(paint, SQUARE, "ground.grass", None, [[0, 0], [1, 0]])
    mp.paint_tiles(paint, SQUARE, "trees.pine", None, [[0, 0], [2, 0]], "scenery")
    mp.paint_tiles(paint, SQUARE, "settlement.castle", None, [[3, 0]], "scenery")
    assert values(paint, "tiles")[:4] == [1, 1, 0, 0] and values(paint, "scenery")[:4] == [2, 0, 2, 3]
    mp.paint_tiles(paint, SQUARE, None, None, [[0, 0], [2, 0]], "scenery")  # erasing scenery leaves the ground
    assert values(paint, "tiles")[:2] == [1, 1] and [e["type"] for e in paint["palette"]] == ["ground.grass", "settlement.castle"]
    for bad in (("ground.grass", "scenery"), ("trees.pine", "terrain"), ("trees.pine", "sky")):
        try:
            mp.paint_tiles(paint, SQUARE, bad[0], None, [[0, 0]], bad[1])
        except mp.PaintError:
            continue
        raise AssertionError(bad)


def test_features_have_a_size_and_a_look():
    paint = mp.default_paint()
    mill = mp.save_feature(paint, SQUARE, {"type": "feature.windmill", "tile": [2, 2]}, "ft1")
    assert mill["size"] == 1 and mill["variant"] == 0 and mill["name"] == "Windmill"
    moved = mp.save_feature(paint, SQUARE, {"id": "ft1", "tile": [3, 1], "size": 3, "variant": 7, "name": "Old mill"}, "x")
    assert (moved["tile"], moved["size"], moved["variant"], moved["name"]) == ([3, 1], 3, 0, "Old mill")
    for bad in ({"type": "trees.pine", "tile": [0, 0]}, {"type": "feature.mine", "tile": [9, 9]}, {"type": "feature.mine", "tile": [0, 0], "size": 9}):
        try:
            mp.save_feature(paint, SQUARE, bad, "ft9")
        except mp.PaintError:
            continue
        raise AssertionError(bad)
    mp.delete_feature(paint, "ft1")
    assert paint["features"] == []


def test_features_turn_mirror_and_stand_off_their_tile_centre():
    """Plan 78: a size from a quarter to four times the type's, a turn in degrees, a mirror, an offset from the tile's
    centre; the defaults aren't kept."""
    paint = mp.default_paint()
    table = mp.save_feature(paint, SQUARE, {"type": "local.scribe-table", "tile": [2, 1], "size": 1.256, "angle": 370,
                                            "flip": True, "offset": [0.5, -0.25]}, "ft1", style=mp.LOCAL_STYLE)
    assert (table["size"], table["angle"], table["flip"], table["offset"]) == (1.26, 10, True, [0.5, -0.25])
    turned = mp.save_feature(paint, SQUARE, {"id": "ft1", "angle": -90.04}, "x", style=mp.LOCAL_STYLE)
    assert turned["angle"] == 270 and turned["flip"] and turned["offset"] == [0.5, -0.25]
    plain = mp.save_feature(paint, SQUARE, {"id": "ft1", "angle": 360, "flip": False, "offset": [0, 0], "size": 0.25}, "x", style=mp.LOCAL_STYLE)
    assert not {"angle", "flip", "offset"} & plain.keys() and plain["size"] == 0.25
    for bad in ({"size": 0.2}, {"size": 4.5}, {"size": True}, {"angle": "north"}, {"offset": [0.8, 0]}, {"offset": [0.1]},
                {"tile": [1.5, 1]}, {"variant": 1.5}):
        try:
            mp.save_feature(paint, SQUARE, {"id": "ft1", **bad}, "x", style=mp.LOCAL_STYLE)
        except mp.PaintError:
            continue
        raise AssertionError(bad)
    assert paint["features"] == [plain]


def test_several_features_are_placed_and_erased_at_once():
    paint = mp.default_paint()
    ids = iter(f"ft{i}" for i in range(1, 10))
    made = mp.add_features(paint, SQUARE, [{"type": "feature.windmill", "tile": [0, 0]},
                                          {"id": "mine", "type": "feature.cave", "tile": [1, 0], "angle": 90}], lambda: next(ids))
    assert [f["id"] for f in made] == ["ft1", "ft2"] and paint["features"][1]["angle"] == 90  # (ids are the server's)
    for bad in ([{"type": "feature.windmill", "tile": [2, 0]}, {"type": "trees.pine", "tile": [3, 0]}], [], "a tower",
                [{"type": "feature.windmill", "tile": [0, 0]}] * (mp.MAX_FEATURES_AT_ONCE + 1)):
        try:
            mp.add_features(paint, SQUARE, bad, lambda: next(ids))
        except mp.PaintError:
            assert len(paint["features"]) == 2  # all or none
            continue
        raise AssertionError(bad)
    mp.add_features(paint, SQUARE, [{"type": "feature.cave", "tile": [3, 3]}], lambda: "ft9")
    mp.delete_feature(paint, ids=["ft1", "ft9", "gone"])
    assert [f["id"] for f in paint["features"]] == ["ft2"]


def test_legacy_pack_can_draw_preexisting_features_and_scenery_for_the_same_props():
    types = {t["key"]: t for t in mp.style_pack(mp.LEGACY_STYLE)["types"]}
    for name in ("oak", "boulder", "barrels", "crates", "grave"):
        old, scenery = types[f"feature.local-{name}"], types[f"scenery.local-{name}"]
        assert old["kind"] == "feature" and old["map_kinds"] == ["local"]
        assert scenery["kind"] == "scenery" and scenery["map_kinds"] == ["local"]
        assert scenery["art"]["layers"][0]["placement"] == "tile"


def test_plan_47_paintings_are_read_into_the_layers():
    old = {"palette": [{"type": "trees.pine", "colors": ["#56744a", "#2c4230", "#a7b27c"]}, {"type": "ground.sand", "colors": ["#e8d49a", "#b8985a", "#f6eac4"]}],
           "tiles": mp.rle_encode(bytes([1, 1, 2, 0, 0, 0] + [0] * 18)), "roads": "", "road_kinds": "", "rivers": "", "river_kinds": "", "river_out": "",
           "objects": [{"id": "obj1", "type": "settlement.castle", "tile": [4, 2], "size": 2, "variant": 1, "colors": ["#b9b2a5", "#58627a", "#b23a3a"], "name": "Keep"},
                       {"id": "obj2", "type": "landmark.windmill", "tile": [0, 3], "size": 1, "variant": 1, "colors": ["#e2d3b4", "#8a6a4a", "#7a4a3a"], "name": "Mill", "hidden": True},
                       {"id": "obj3", "type": "landmark.ruins", "tile": [5, 0], "size": 1, "variant": 0, "colors": ["#b0a898", "#77705f", "#6d8a4a"], "name": "Ruins"}]}
    data = maps.normalize({"grid": {"cols": 6, "rows": 4}, "layers": [{"id": "layer1", "name": "Map", "paint": old}]})
    paint = data["layers"][0]["paint"]
    kinds = {i + 1: e["type"] for i, e in enumerate(paint["palette"])}
    tiles, scenery = values(paint, "tiles"), values(paint, "scenery")
    # the forest stands over a ground of its old ground colour; sand stays terrain
    assert [kinds.get(v) for v in scenery[:3]] == ["trees.pine", "trees.pine", None]
    assert [kinds.get(v) for v in tiles[:3]] == ["ground.grass", "ground.grass", "ground.sand"]
    grass = next(e for e in paint["palette"] if e["type"] == "ground.grass")
    assert grass["colors"][0] == "#a7b27c"
    # the castle covers its tile and its neighbours; the ruins their tile; the windmill is a feature (still hidden)
    assert kinds[scenery[2 * 6 + 4]] == "settlement.castle" and kinds[scenery[1 * 6 + 4]] == "settlement.castle"
    assert kinds[scenery[5]] == "settlement.ruins"
    assert paint["features"] == [{"id": "obj2", "type": "feature.windmill", "tile": [0, 3], "size": 1, "variant": 0,
                                  "colors": ["#e2d3b4", "#8a6a4a", "#7a4a3a"], "name": "Mill", "hidden": True}]
    assert "objects" not in paint and maps.normalize(data)["layers"][0]["paint"] == paint  # once


def test_resizing_and_new_grid_kinds():
    data = maps.normalize({"grid": {"cols": 4, "rows": 3}})
    paint = data["layers"][0]["paint"]
    mp.paint_tiles(paint, data["grid"], "water.lake", None, [[3, 2], [1, 1]])
    mp.connect(paint, data["grid"], "road", "road.dirt", None, [[0, 0], [1, 0]])
    mp.save_feature(paint, data["grid"], {"type": "feature.cave", "tile": [3, 2]}, "ft1")
    mp.paint_tiles(paint, data["grid"], "trees.dead", None, [[3, 0], [0, 2]], "scenery")
    maps.resize(data, 3, 5)
    grid = data["grid"]
    assert values(paint, "tiles", grid)[1 * 3 + 1] == 1 and sum(1 for v in values(paint, "tiles", grid) if v) == 1
    assert [i for i, v in enumerate(values(paint, "scenery", grid)) if v] == [6]
    assert paint["features"] == []  # its tile is gone
    assert values(paint, "roads", grid)[:2] == [1, 16]
    maps.set_grid(data, {"type": "hex"})  # directions change meaning: roads go, terrain stays
    assert paint["roads"] == "" and values(paint, "tiles", grid)[4] == 1


def test_players_get_the_painting_of_their_tiles_only(api, client, root, monkeypatch):
    monkeypatch.setattr(settings, "app_env", "development")
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    players = [groups["players"]]
    place = _location(api, saga_id, dm, "Barovia", shared=players)
    _command(api, saga_id, dm, place["id"], "grid.set", changes={"cols": 6, "rows": 4})
    data = _command(api, saga_id, dm, place["id"], "paint.tiles", type="ground.grass", tiles=[[c, r] for c in range(6) for r in range(4)])
    assert data["paint"]["palette"][0]["type"] == "ground.grass" and data["painter"] == {"style": "storybook", "kind": "world", "animated": False, "theme": "fantasy"}
    _command(api, saga_id, dm, place["id"], "paint.scenery", type="trees.pine", tiles=[[0, 0], [5, 3]])
    _command(api, saga_id, dm, place["id"], "paint.features.save", feature={"type": "feature.tower", "tile": [5, 3], "name": "Ravenloft"})
    # plan 78: several at once (one undo step), turned and off their tile's centre; erased at once
    two = [{"type": "feature.windmill", "tile": [1, 1], "angle": 45, "offset": [0.5, 0]}, {"type": "feature.cave", "tile": [2, 1]}]
    added = _command(api, saga_id, dm, place["id"], "paint.features.add", features=two)
    assert [(f["type"], f.get("angle")) for f in added["paint"]["features"]] == [("feature.tower", None), ("feature.windmill", 45), ("feature.cave", None)]
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    assert api.ok("GET", url, dm)["undo"]["undo"]["label"] == "Features placed"
    assert len(api.ok("POST", f"{url}/undo", dm)["map"]["paint"]["features"]) == 1
    added = _command(api, saga_id, dm, place["id"], "paint.features.add", features=two)
    erased = _command(api, saga_id, dm, place["id"], "paint.features.delete", ids=[f["id"] for f in added["paint"]["features"][1:]])
    assert [f["type"] for f in erased["paint"]["features"]] == ["feature.tower"]
    assert api.ok("GET", url, dm)["undo"]["undo"]["label"] == "Features erased"
    _command(api, saga_id, dm, place["id"], "paint.connect", channel="road", type="road.dirt", tiles=[[0, 0], [1, 0], [2, 0], [3, 0]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    seen = api.ok("GET", url, ana)  # no fog: everything
    assert seen["paint"]["tiles"] and seen["paint"]["scenery"] and seen["paint"]["features"][0]["type"] == "feature.tower"
    assert "name" not in seen["paint"]["features"][0]
    # With fog: only the tiles they know and the ring around them
    _command(api, saga_id, dm, place["id"], "fog.set", enabled=True)
    _command(api, saga_id, dm, place["id"], "fog.paint", group_ids=players, state="2", tiles=[[0, 0]])
    seen = api.ok("GET", url, ana)["paint"]
    grid = {**SQUARE, "cols": 6, "rows": 4}
    painted = [i for i, v in enumerate(values(seen, "tiles", grid)) if v]
    assert painted == [0, 1, 6, 7] and seen["features"] == []  # (0,0) and its neighbours; the tower is far
    assert [i for i, v in enumerate(values(seen, "scenery", grid)) if v] == [0]
    assert [i for i, v in enumerate(values(seen, "roads", grid)) if v] == [0, 1]
    # A hidden feature: only the DM sees it
    _command(api, saga_id, dm, place["id"], "fog.paint", group_ids=players, state="2", tiles=[[5, 3]])
    tower = api.ok("GET", url, dm)["paint"]["features"][0]
    assert len(api.ok("GET", url, ana)["paint"]["features"]) == 1
    _command(api, saga_id, dm, place["id"], "paint.features.save", feature={"id": tower["id"], "hidden": True})
    assert api.ok("GET", url, ana)["paint"]["features"] == []
    # The DM sees it all; settings; bad ones refused
    painting = api.ok("GET", url, dm)["paint"]
    assert len(painting["features"]) == 1
    for style in ("storybook", "lowpoly", "epic_fantasy"):
        data = _command(api, saga_id, dm, place["id"], "painter.set", changes={"style": style, "animated": True})
        assert data["painter"] == {"style": style, "kind": "world", "animated": True, "theme": "fantasy"}
        assert data["paint"] == painting
    monkeypatch.setattr(settings, "app_env", "production")
    public = api.ok("GET", url, dm)
    assert public["painter"]["style"] == "storybook" and public["paint"] == painting
    assert client.post(f"{url}/command", headers=dm,
                       json={"name": "painter.set", "args": {"changes": {"style": "lowpoly"}}}).status_code == 400
    assert client.post(f"{url}/command", headers=dm,
                       json={"name": "painter.set", "args": {"changes": {"kind": "local"}}}).status_code == 400
    assert api.ok("GET", url, dm)["paint"] == painting
    _command(api, saga_id, dm, place["id"], "painter.set", changes={"animated": False})
    monkeypatch.setattr(settings, "app_env", "development")
    assert api.ok("GET", url, dm)["painter"] == {"style": "epic_fantasy", "kind": "world", "animated": False, "theme": "fantasy"}
    # the map's theme (plan 72): its painter tools' (what's painted stays)
    assert _command(api, saga_id, dm, place["id"], "painter.set", changes={"theme": "future"})["painter"]["theme"] == "future"
    assert api.ok("GET", url, dm)["paint"] == painting
    for bad in ({"name": "painter.set", "args": {"changes": {"kind": "dungeon"}}}, {"name": "paint.tiles", "args": {"type": "lava", "tiles": [[0, 0]]}},
                {"name": "painter.set", "args": {"changes": {"theme": "steampunk"}}},
                {"name": "paint.scenery", "args": {"type": "ground.grass", "tiles": [[0, 0]]}}):
        assert client.post(f"{url}/command", headers=dm, json=bad).status_code == 400


def test_the_dm_gets_the_map_as_the_players_see_it(api, client, root):
    saga_id, dm, _ana_id, ana, groups = _setup(api, root)
    place = _location(api, saga_id, dm, "Vallaki", shared=[groups["players"]])
    _command(api, saga_id, dm, place["id"], "grid.set", changes={"cols": 6, "rows": 4})
    _command(api, saga_id, dm, place["id"], "paint.tiles", type="ground.grass", tiles=[[c, r] for c in range(6) for r in range(4)])
    _command(api, saga_id, dm, place["id"], "paint.features.save", feature={"type": "feature.tower", "tile": [5, 3], "hidden": True})
    _command(api, saga_id, dm, place["id"], "fog.set", enabled=True)
    _command(api, saga_id, dm, place["id"], "fog.paint", group_ids=[groups["players"]], state="2", tiles=[[0, 0]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map/players"
    seen = api.ok("GET", url, dm)
    assert "images" not in seen and seen["fog"]["enabled"] and seen["fog"]["states"][0] == "2"
    assert seen["paint"]["features"] == []  # hidden: the DM's
    grid = {**SQUARE, "cols": 6, "rows": 4}
    assert [i for i, v in enumerate(values(seen["paint"], "tiles", grid)) if v] == [0, 1, 6, 7]  # their tiles and the ring
    assert client.get(url, headers=ana).status_code == 403  # the DM's only
    # without the fog: all of the painting, still without the DM's hidden things
    clear = api.ok("GET", f"{url}?fog=false", dm)
    assert not clear["fog"]["enabled"] and clear["images"] == [] and clear["paint"]["features"] == []
    assert sum(1 for v in values(clear["paint"], "tiles", grid) if v) == 24


def test_layers_seen_together_and_the_composed_picture(api, client, root):
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    place = _location(api, saga_id, dm, "Tower", shared=[groups["players"]])
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map"
    _command(api, saga_id, dm, place["id"], "grid.set", changes={"cols": 4, "rows": 2, "size": 64})
    red = _map_picture(client, saga_id, dm, size=(64, 64))
    _command(api, saga_id, dm, place["id"], "images.set", images=[{"file_id": red["id"], "x": 0, "y": 0},
                                                                    {"file_id": red["id"], "x": 64, "y": 0, "hidden": True}])
    before = api.ok("GET", url, ana)
    picture = Image.open(io.BytesIO(client.get(before["image"]["url"]).content))
    assert picture.mode == "RGB" and picture.convert("RGB").getpixel((96, 32))[0] < 20  # the hidden picture isn't there
    # Painted: a new composed picture, transparent where no picture lies
    data = _command(api, saga_id, dm, place["id"], "paint.tiles", type="ground.sand", tiles=[[0, 1], [1, 1]])
    assert data["version"] > before["version"]
    after = api.ok("GET", url, ana)
    picture = Image.open(io.BytesIO(client.get(after["image"]["url"]).content)).convert("RGBA")
    assert picture.getpixel((32, 32))[3] == 255 and picture.getpixel((32, 32))[0] > 150 and picture.getpixel((96, 32))[3] == 0
    # More strokes keep the same picture
    again = _command(api, saga_id, dm, place["id"], "paint.tiles", type="ground.sand", tiles=[[2, 1]])
    assert again["version"] == data["version"]
    # A see-through layer on top: its painting wins where it painted, the one under shows elsewhere
    top = api.ok("POST", f"{url}/command", dm, json={"name": "layers.add", "args": {"name": "Upstairs"}})["layers"][-1]["id"]
    _command(api, saga_id, dm, place["id"], "layers.update", id=top, changes={"see_through": True})
    data = _command(api, saga_id, dm, place["id"], "paint.tiles", layer=top, type="water.lake", tiles=[[1, 1]])
    grid = {**SQUARE, "cols": 4, "rows": 2}
    merged = data["paint"]
    kinds = {i + 1: e["type"] for i, e in enumerate(merged["palette"])}
    assert [kinds.get(v) for v in values(merged, "tiles", grid)[4:7]] == ["ground.sand", "water.lake", "ground.sand"]


def kinds_of(paint):
    return {i + 1: e["type"] for i, e in enumerate(paint["palette"])}


def test_boundaries_are_on_the_edges_between_tiles():
    paint = mp.default_paint()
    # (0, 0)'s east edge, given from either side; its south edge; a diagonal and the map's own edge have none
    mp.paint_edges(paint, SQUARE, "wall.fence", None, [[0, 0, 0], [1, 0, 4], [0, 1, 6], [0, 0, 1], [5, 0, 0], [0, 0, 6]])
    assert values(paint, "bounds_0")[:2] == [1, 0] and values(paint, "bounds_1")[:2] == [1, 0]
    assert paint["palette"] == [{"type": "wall.fence", "colors": ["#a07a4c", "#5c4128", "#c9a878"]}]
    # one boundary per edge: painting another replaces it; erasing clears it (and its colours go)
    mp.paint_edges(paint, SQUARE, "wall.stone", None, [[1, 0, 4]])
    assert kinds_of(paint)[values(paint, "bounds_0")[0]] == "wall.stone" and kinds_of(paint)[values(paint, "bounds_1")[0]] == "wall.fence"
    mp.paint_edges(paint, SQUARE, None, None, [[0, 0, 0], [0, 0, 2]])
    assert not paint["bounds_0"] and not paint["bounds_1"] and paint["palette"] == []
    # cliffs face the viewer (the edge's first tile is the high side) until turned; painted again, they keep their side
    mp.paint_edges(paint, SQUARE, "cliff.low", None, [[2, 1, 2]])
    assert values(paint, "bound_sides")[8] == 0
    mp.turn_edges(paint, SQUARE, [[2, 2, 6], [2, 2, 6], [3, 3, 0]])
    assert values(paint, "bound_sides")[8] == 2  # its second own edge (south): the neighbour's side is high
    mp.paint_edges(paint, SQUARE, "cliff.low", None, [[2, 1, 2]])
    assert values(paint, "bound_sides")[8] == 2
    mp.paint_edges(paint, SQUARE, "cliff.high", None, [[2, 1, 2]])
    assert values(paint, "bound_sides")[8] == 0
    for bad in (("trees.pine", [[0, 0, 0]]), ("wall.fence", [[0, 0]]), ("wall.fence", [[0, 0, True]]), ("wall.fence", "x")):
        try:
            mp.paint_edges(paint, SQUARE, bad[0], None, bad[1])
        except mp.PaintError:
            continue
        raise AssertionError(bad)
    # hex grids: three own edges (E, SE, SW); the north-west edge of an odd row's tile is the tile above's south-east
    hexed = mp.default_paint()
    mp.paint_edges(hexed, HEX, "wall.stone", None, [[1, 1, 4], [1, 0, 2]])
    assert values(hexed, "bounds_1", HEX)[1] == 1 and values(hexed, "bounds_2", HEX)[1] == 1
    # a new kind of grid: they go with the roads
    mp.clear_connections(hexed, HEX["cols"] * HEX["rows"])
    assert not any(hexed[c] for c in mp.BOUND_CHANNELS) and hexed["palette"] == []


def test_painted_areas_of_plan_49_and_walls_of_plan_48_become_edges():
    # plan 49: a cliff painted on (1, 0) and (2, 0): their outer edges, the painted side high
    raw = {"palette": [{"type": "cliff.low", "colors": ["#a89c88", "#5e554a", "#9aa868"]}],
           "bounds": mp.rle_encode(bytes([0, 1, 1] + [0] * 21)), "features": []}
    data = maps.normalize({"grid": {"cols": 6, "rows": 4}, "layers": [{"id": "layer1", "name": "Map", "paint": raw}]})
    paint = data["layers"][0]["paint"]
    assert "bounds" not in paint
    assert values(paint, "bounds_0")[:4] == [1, 0, 1, 0]  # west of (1, 0) (kept on (0, 0)), east of (2, 0)
    assert values(paint, "bounds_1")[:4] == [0, 1, 1, 0]  # their south edges
    assert values(paint, "bound_sides")[:4] == [1, 0, 0, 0]  # (0, 0)'s east edge: its neighbour (painted) is high
    assert maps.normalize(data)["layers"][0]["paint"] == paint  # once
    # plan 48: a castle's walls were its own: its tiles' outer edges get a castle wall
    old = {"palette": [{"type": "settlement.castle", "colors": ["#c9c1b2", "#55607a", "#b23a3a"]}],
           "tiles": "", "scenery": mp.rle_encode(bytes([1, 1] + [0] * 22)), "features": []}
    data = maps.normalize({"grid": {"cols": 6, "rows": 4}, "layers": [{"id": "layer1", "name": "Map", "paint": old}]})
    paint = data["layers"][0]["paint"]
    kinds = kinds_of(paint)
    assert [kinds.get(v) for v in values(paint, "bounds_0")[:3]] == [None, "wall.castle", None]
    assert [kinds.get(v) for v in values(paint, "bounds_1")[:3]] == ["wall.castle", "wall.castle", None]
    assert maps.normalize(data)["layers"][0]["paint"] == paint


def test_boundaries_seen_together_and_by_players():
    lower, upper = mp.default_paint(), mp.default_paint()
    mp.paint_edges(lower, SQUARE, "cliff.low", None, [[0, 0, 0], [1, 0, 0]])
    mp.turn_edges(lower, SQUARE, [[0, 0, 0], [1, 0, 0]])
    mp.paint_edges(upper, SQUARE, "wall.stone", None, [[1, 0, 0]])
    merged = mp.merge([lower, upper], SQUARE["cols"] * SQUARE["rows"])
    kinds = kinds_of(merged)
    assert [kinds.get(v) for v in values(merged, "bounds_0")[:3]] == ["cliff.low", "wall.stone", None]
    assert values(merged, "bound_sides")[:2] == [1, 0]  # the wall's side, not the cliff's under it
    # a player sees an edge's boundary when they may see either of its tiles
    seen = mp.render(lower, SQUARE, {1})
    assert values(seen, "bounds_0")[:3] == [1, 1, 0] and values(seen, "bound_sides")[:3] == [1, 1, 0]
    seen = mp.render(lower, SQUARE, {0})
    assert values(seen, "bounds_0")[:3] == [1, 0, 0] and values(seen, "bound_sides")[:3] == [1, 0, 0]


def test_boundary_commands(api, client, root):
    saga_id, dm, _ana_id, _ana, _groups = _setup(api, root)
    place = _location(api, saga_id, dm, "Krezk")
    _command(api, saga_id, dm, place["id"], "grid.set", changes={"cols": 6, "rows": 4})
    data = _command(api, saga_id, dm, place["id"], "paint.boundaries", type="cliff.medium", edges=[[0, 0, 2], [1, 0, 2]])
    assert values(data["paint"], "bounds_1")[:3] == [1, 1, 0]
    data = _command(api, saga_id, dm, place["id"], "paint.boundaries.turn", edges=[[1, 1, 6]])
    assert values(data["paint"], "bound_sides")[:3] == [0, 2, 0]
    data = _command(api, saga_id, dm, place["id"], "paint.boundaries", type=None, edges=[[0, 0, 2]])
    assert values(data["paint"], "bounds_1")[:3] == [0, 1, 0]
    url = f"/api/sagas/{saga_id}/locations/{place['id']}/map/command"
    for bad in ({"type": "trees.pine", "edges": [[0, 0, 2]]}, {"type": "wall.stone", "edges": [[0, 0]]}, {"type": "wall.stone", "tiles": [[0, 0]], "edges": "all"}):
        assert client.post(url, headers=dm, json={"name": "paint.boundaries", "args": bad}).status_code == 400


def test_effects_are_painted_on_tiles_and_merged_like_scenery():
    paint = mp.default_paint()
    mp.paint_tiles(paint, SQUARE, "lights.fireflies", None, [[0, 0], [1, 0]], "effects")
    assert values(paint, "effects")[:3] == [1, 1, 0] and paint["palette"][0]["type"] == "lights.fireflies"
    try:
        mp.paint_tiles(paint, SQUARE, "trees.pine", None, [[0, 0]], "effects")
    except mp.PaintError:
        pass
    else:
        raise AssertionError("scenery painted as an effect")
    upper = mp.default_paint()
    mp.paint_tiles(upper, SQUARE, "mists.ground", None, [[1, 0]], "effects")
    merged = mp.merge([paint, upper], SQUARE["cols"] * SQUARE["rows"])
    kinds = {i + 1: e["type"] for i, e in enumerate(merged["palette"])}
    assert [kinds.get(v) for v in values(merged, "effects")[:3]] == ["lights.fireflies", "mists.ground", None]


def test_lava_lakes_in_plan_49s_colours_get_the_new_ones():
    # plan 53: a lava lake's colours are molten, highlights, crust (and shore); the old defaults become the new ones
    raw = {"palette": [{"type": "water.lava", "colors": ["#ff8a2a", "#3a2420", "#2a1a16"]},
                       {"type": "water.lava", "colors": ["#ff0000", "#3a2420", "#2a1a16"]}], "tiles": "", "features": []}
    paint = mp.normalize_paint(raw, SQUARE)
    assert paint["palette"][0]["colors"] == mp.CATALOGUE["water.lava"]["colors"]
    assert paint["palette"][1]["colors"][0] == "#ff0000"  # chosen colours stay


def test_a_type_added_to_the_style_can_be_painted_at_once(monkeypatch):
    # the style is re-read when its files change (the browser gets it so): the catalogue follows, no restart needed
    pack = mp.style_pack(mp.DEFAULT_STYLE)
    added = {**next(t for t in pack["types"] if t["key"] == "lights.wildfire"), "key": "lights.test_new_fire"}
    changed = {**pack, "types": [*pack["types"], added], "version": pack["version"] + "-new"}
    monkeypatch.setattr(mp, "style_pack", lambda style: changed)
    paint = mp.default_paint()
    mp.paint_tiles(paint, SQUARE, "lights.test_new_fire", None, [[0, 0]], "effects")
    assert paint["palette"][0]["type"] == "lights.test_new_fire"
    monkeypatch.undo()
    mp._fresh()  # back as the files say
    assert "lights.test_new_fire" not in mp.CATALOGUE


def test_scenery_has_a_density_and_routes_a_width():
    # plan 56: scenery's density is how many sprites a tile (up to its category's most), a route's width times its type's
    # own; both part of what a palette entry is
    pine = mp.CATALOGUE["trees.pine"]
    assert pine["most"] == 100 and 20 < pine["per_tile"] < 23  # its own: about 21 a tile
    assert mp.CATALOGUE["mountains.hills"]["most"] == 30 and mp.CATALOGUE["settlement.town"]["per_tile"] == 25
    paint = mp.default_paint()
    mp.paint_tiles(paint, SQUARE, "trees.pine", None, [[0, 0]], "scenery", per_tile=60)
    mp.paint_tiles(paint, SQUARE, "trees.pine", None, [[1, 0]], "scenery")
    mp.paint_tiles(paint, SQUARE, "trees.pine", None, [[2, 0]], "scenery", per_tile=60.04)  # by tenths
    assert [e.get("per_tile") for e in paint["palette"]] == [60, None]
    assert values(paint, "scenery")[:3] == [1, 2, 1]
    mp.paint_tiles(paint, SQUARE, "ground.grass", None, [[0, 0]], per_tile=3)  # terrain has none
    assert "per_tile" not in paint["palette"][-1]
    mp.connect(paint, SQUARE, "river", "river.river", None, [[0, 3], [1, 3]], width=0.28)
    assert paint["palette"][-1] == {"type": "river.river", "colors": mp.CATALOGUE["river.river"]["colors"], "width": 0.28}
    for bad in ({"per_tile": 101}, {"per_tile": 0.5}, {"per_tile": "2"}, {"per_tile": True}):
        try:
            mp.paint_tiles(paint, SQUARE, "trees.pine", None, [[0, 0]], "scenery", **bad)
        except mp.PaintError:
            continue
        raise AssertionError(bad)
    mp.paint_tiles(paint, SQUARE, "mountains.hills", None, [[4, 0]], "scenery", per_tile=0.3)  # mountains: 0.3 to 30
    try:
        mp.paint_tiles(paint, SQUARE, "mountains.hills", None, [[4, 0]], "scenery", per_tile=31)
    except mp.PaintError:
        pass
    else:
        raise AssertionError("more than mountains' most")
    try:
        mp.connect(paint, SQUARE, "road", "road.dirt", None, [[0, 0], [1, 0]], width=4.5)
    except mp.PaintError:
        pass
    else:
        raise AssertionError("too wide")
    # kept as they are, merged with them
    again = mp.normalize_paint(paint, SQUARE)
    assert again["palette"] == paint["palette"]
    merged = mp.merge([paint, mp.normalize_paint({"palette": [{"type": "trees.pine", "colors": paint["palette"][1]["colors"]}],
                                                   "scenery": mp.rle_encode(bytes([0, 0, 0, 1]) + bytes(20))}, SQUARE)], 24)
    assert [merged["palette"][v - 1].get("per_tile") for v in values(merged, "scenery")[:4]] == [60, None, 60, None]
    # plan 56's first take kept a density times the type's own: read as sprites a tile
    first = mp.normalize_paint({"palette": [{"type": "trees.pine", "colors": pine["colors"], "density": 2},
                                            {"type": "trees.pine", "colors": pine["colors"], "density": 5}]}, SQUARE)
    assert [e["per_tile"] for e in first["palette"]] == [round(2 * pine["per_tile"], 1), 100]
    assert all("density" not in e for e in first["palette"])


def test_a_route_drawn_into_another_leaves_it_as_it_is():
    # plan 56: a stroke's end on a route that goes on elsewhere keeps its kind (a tributary doesn't narrow the river)
    paint = mp.default_paint()
    mp.connect(paint, SQUARE, "river", "river.river", None, [[0, 1], [1, 1], [2, 1]], width=2)
    mp.connect(paint, SQUARE, "river", "river.river", None, [[1, 3], [1, 2], [1, 1]], width=0.5)
    kinds = values(paint, "river_kinds")
    wide, narrow = kinds[6], kinds[13]
    assert paint["palette"][wide - 1]["width"] == 2 and paint["palette"][narrow - 1]["width"] == 0.5
    assert kinds[7] == wide and kinds[19] == narrow  # where they meet: the river's
    # drawn again from its source into the river: all of it but the river's tile
    mp.connect(paint, SQUARE, "river", "river.river", None, [[1, 3], [1, 2], [1, 1]], width=3)
    kinds = values(paint, "river_kinds")
    assert [paint["palette"][kinds[i] - 1]["width"] for i in (19, 13, 7)] == [3, 3, 2]
    # and its middle tiles always
    mp.connect(paint, SQUARE, "river", "river.river", None, [[0, 1], [1, 1], [2, 1]], width=1)
    assert "width" not in paint["palette"][values(paint, "river_kinds")[7] - 1]


def test_village_city_and_stream_became_one_type_at_their_density_or_width():
    raw = {"palette": [{"type": "settlement.city", "colors": ["#e0d2b4", "#b0553c", "#5d6a82"]},
                       {"type": "settlement.village", "colors": ["#ff0000", "#9a5a36", "#6b4e2e"]},
                       {"type": "river.stream", "colors": ["#93c3d4", "#4a7a90", "#e8f5f9"]},
                       {"type": "settlement.town", "colors": ["#e2d4b2", "#a9583a", "#5d6a82"]}],
           "scenery": mp.rle_encode(bytes([1, 2, 4])), "features": []}
    paint = mp.normalize_paint(raw, SQUARE)
    assert paint["palette"] == [
        {"type": "settlement.town", "colors": mp.CATALOGUE["settlement.town"]["colors"], "per_tile": 50},  # a city
        {"type": "settlement.town", "colors": ["#ff0000", "#9a5a36", "#6b4e2e"], "per_tile": 10},  # chosen colours stay
        {"type": "river.river", "colors": mp.CATALOGUE["river.river"]["colors"], "width": 0.6},
        {"type": "settlement.town", "colors": ["#e2d4b2", "#a9583a", "#5d6a82"]}]
    assert "settlement.city" not in mp.CATALOGUE and "river.stream" not in mp.CATALOGUE
    # plan 47's cities too
    old = mp.normalize_paint({"palette": [], "tiles": "", "objects": [{"type": "settlement.city", "tile": [1, 1]}]}, SQUARE)
    assert old["palette"][0]["type"] == "settlement.town" and old["palette"][0]["per_tile"] == 50


def test_every_type_is_flagged_with_its_themes_the_same_in_every_style():
    # plan 72: Fantasy, Modern, Future; a type's own themes, else its category's; the picker shows them by theme
    assert [t["key"] for t in mp.themes()] == ["fantasy", "modern", "future"]
    flags = None
    for style in mp.available_styles(development=True, kind="world"):
        pack = mp.style_pack(style)
        assert pack["themes"] == mp.themes()
        for c in pack["categories"]:
            assert c.get("themes") and set(c["themes"]) <= set(mp.THEME_KEYS), (style, c["key"])
        mine = {t["key"]: t["themes"] for t in pack["types"]}
        assert all(themes and set(themes) <= set(mp.THEME_KEYS) for themes in mine.values()), style
        assert flags is None or mine == flags, style  # the same in every style
        flags = mine
    assert mp.CATALOGUE["ground.grass"]["themes"] == ["fantasy", "modern", "future"]
    # Routes' former Modern category is Future's Transit; settlements are Fantasy's, camps everyone's
    for key in ("road.highway", "road.rail", "road.light"):
        assert mp.CATALOGUE[key]["themes"] == ["future"] and mp.CATALOGUE[key]["category"] == "transit"
    assert flags["settlement.town"] == ["fantasy"] and flags["settlement.camp"] == ["fantasy", "modern", "future"]
    assert flags["water.lava"] == ["fantasy", "future"] and flags["water.ocean"] == ["fantasy", "modern", "future"]
    # every theme has something on every layer
    for theme in mp.THEME_KEYS:
        assert {t["layer"] for t in mp.style_pack(mp.DEFAULT_STYLE)["types"] if theme in t["themes"]} == set(mp.LAYER_FILES), theme
    # a map's theme: Fantasy unless it says another
    assert mp.normalize_settings({})["theme"] == "fantasy" and mp.normalize_settings({"theme": "future"})["theme"] == "future"
    assert mp.normalize_settings({"theme": "nope"})["theme"] == "fantasy"
