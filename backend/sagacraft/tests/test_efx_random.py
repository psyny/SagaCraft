"""Plan 92: random environments: eight rows of eight choices made into an environment the catalog accepts, kept as
the Saga's "Random" environment, and shown by a Stage."""
import colorsys
import random

import pytest

from domain import efx, efx_random

BASE = {"setting": "fantasy", "place": "forest", "palette": "natural", "mood": "calm", "time": "morning",
        "weather": "clear", "magic": "mundane", "energy": "gentle"}


def _made(seed=1, **changes):
    return efx_random.generate({**BASE, **changes}, seed)


def _effects(made, layer, kind=None):
    return [e for e in made[layer]["effects"] if kind is None or e["kind"] == kind]


def _no_ids(made):
    return {layer: [{k: v for k, v in e.items() if k != "id"} for e in made[layer]["effects"]] for layer in efx.LAYERS}


def test_the_matrix_is_eight_rows_of_eight():
    rows = efx_random.matrix()
    assert [r["key"] for r in rows] == ["setting", "place", "palette", "mood", "time", "weather", "magic", "energy"]
    assert all(len(r["options"]) == 8 and all(o["icon"] and o["name"] for o in r["options"]) for r in rows)
    palettes = rows[2]["options"]
    assert [o["key"] for o in palettes] == ["natural", "pastel", "sober", "earthy", "icy", "high_fantasy", "neon", "miami"]
    assert all(len(o["swatch"]) == 5 and all(c.startswith("#") and len(c) == 7 for c in o["swatch"]) for o in palettes)
    for bad in (None, {}, {**BASE, "place": "moon"}, {k: v for k, v in BASE.items() if k != "energy"}):
        with pytest.raises(efx_random.RecipeError):
            efx_random.check(bad)


def test_every_choice_makes_an_environment_the_catalog_accepts():
    rng = random.Random(92)
    combos = [efx_random.any_choices(rng) for _ in range(500)]
    for row, keys in efx_random.KEYS.items():  # every option at least once, on random others
        combos += [{**efx_random.any_choices(rng), row: key} for key in keys]
    for i, choices in enumerate(combos):
        made = efx_random.generate(choices, i)
        assert made["name"] == "Random"
        for layer in efx.LAYERS:
            effects = made[layer]["effects"]
            assert len(effects) <= efx.MAX_EFFECTS, (choices, layer)
            assert efx.clean_layer(layer, made[layer]) == made[layer], (choices, layer)  # as the catalog keeps it
        assert made["far"]["effects"], choices  # always something behind the Stage
        falling = [e["params"]["kind"] for e in made["fore"]["effects"] if e["kind"] == "weather"]
        assert len(falling) == len(set(falling)), choices  # never the same weather twice


def test_the_same_choices_and_seed_make_the_same_environment():
    assert _no_ids(_made(7)) == _no_ids(_made(7))
    assert _no_ids(_made(7)) != _no_ids(_made(8))


def test_place_setting_and_time_shape_the_scene():
    city = _effects(_made(place="city", setting="modern", time="night"), "near", "landscape")[0]["params"]
    assert city["buildings"] and city["building_style"] == "city" and city["building_density"] >= 60
    assert city["windows"][1] >= 50  # lit at night
    assert _effects(_made(place="city", setting="ancient"), "near", "landscape")[0]["params"]["building_style"] in ("ruins", "village")
    forest = _effects(_made(place="forest"), "near", "landscape")[0]["params"]
    assert forest["forest"] and forest["tree_density"] >= 65
    assert _effects(_made(place="desert"), "near", "landscape")[0]["params"]["hill_style"] == "dunes"
    assert _effects(_made(place="coast"), "near", "landscape")[0]["params"]["water_style"] == "sea"
    assert _effects(_made(place="space"), "far", "space")
    abstract = _made(place="abstract")
    assert [e["kind"] for e in abstract["far"]["effects"][:2]] == ["gradient", "abstract"]
    assert not _effects(abstract, "near", "landscape")
    sky = _effects(_made(time="night"), "far", "sky")[0]["params"]
    assert (sky["time"], sky["moon"], sky["sun"]) == ("night", True, False) and sky["stars"] >= 60
    assert _effects(_made(time="midnight"), "far", "sky")[0]["params"]["moon"] is False
    golden = _effects(_made(time="golden"), "far", "sky")[0]["params"]
    assert (golden["time"], golden["sun"]) == ("dusk", True) and golden["height"] <= 25


def test_weather_magic_mood_and_energy():
    storm = _made(weather="storm", seed=3)
    assert _effects(storm, "fore", "weather")[0]["params"]["kind"] == "storm"
    assert _effects(storm, "far", "sky")[0]["params"]["cloud_style"] == "storm"
    assert _effects(storm, "far", "sky")[0]["intensity"][0] >= 60  # cloudy
    assert _effects(_made(weather="rain"), "fore", "weather")[0]["params"]["kind"] == "rain"
    assert _effects(_made(weather="snow"), "fore", "weather")[0]["params"]["kind"] in ("snow", "diamond_dust")
    assert _effects(_made(weather="dust", place="desert"), "fore", "weather")[0]["params"]["kind"] == "sandstorm"
    assert _effects(_made(weather="fog"), "near", "fog")
    assert not _effects(_made(weather="clear"), "fore", "weather")
    assert _effects(_made(magic="infernal"), "fore", "weather")[0]["params"]["kind"] == "embers"
    assert _effects(_made(magic="fey", time="night"), "fore", "weather")[0]["params"]["kind"] == "fireflies"
    assert any(e["params"]["style"] == "aurora" for e in _effects(_made(magic="arcane", time="night"), "far", "abstract"))
    assert any(e["params"]["style"] == "rays" for e in _effects(_made(magic="divine"), "far", "abstract"))
    assert _effects(_made(mood="dark"), "fore", "vignette") and not _effects(_made(mood="calm"), "fore", "vignette")
    # Energy: still moves slowly and varies seldom; frenzied the other way
    still, frenzied = _made(weather="rain", energy="still", seed=5), _made(weather="rain", energy="frenzied", seed=5)
    rain = lambda made: _effects(made, "fore", "weather")[0]  # noqa: E731
    assert rain(still)["params"]["speed"] < rain(frenzied)["params"]["speed"]
    assert rain(still)["vary"] >= 180 and rain(frenzied)["vary"] <= 22


def test_clouds_vary_from_one_roll_to_the_next():
    """The user's note: some rolls want fewer clouds, some more, and other kinds of cloud."""
    def skies(**changes):
        return [_effects(_made(seed, **changes), "far", "sky")[0] for seed in range(60)]

    for weather, low, high in (("clear", 8, 20), ("breezy", 20, 45), ("snow", 55, 75)):
        covers = [sum(s["intensity"]) / 2 for s in skies(weather=weather)]
        assert min(covers) < low and max(covers) > high, (weather, min(covers), max(covers))
    for weather in ("clear", "breezy", "overcast", "rain", "snow", "dust"):
        kinds = {s["params"]["cloud_style"] for s in skies(weather=weather)}
        assert len(kinds) >= 3, (weather, kinds)
    storms = [s["params"]["cloud_style"] for s in skies(weather="storm", mood="dark")]
    assert storms.count("storm") > len(storms) / 2  # a storm is mostly storm banks
    drifts = [s["intensity"][1] - s["intensity"][0] for s in skies()]
    assert min(drifts) < 8 and max(drifts) > 22  # some skies hold, some come and go
    sky = skies()[0]["params"]
    scales, heights = [s["params"]["cloud_scale"] for s in skies()], [s["params"]["cloud_height"] for s in skies()]
    assert max(scales) - min(scales) > 50 and max(heights) - min(heights) > 30 and sky["clouds"].startswith("#")
    # Cirrus is the usual kind (the one that fits most scenes); flat clouds come with fairy tales
    rng = random.Random(7)
    kinds = [_effects(efx_random.generate({**efx_random.any_choices(rng), "place": "forest"}, i), "far", "sky")[0]["params"]["cloud_style"]
             for i in range(300)]
    assert max(set(kinds), key=kinds.count) == "cirrus" and kinds.count("cirrus") > len(kinds) * 0.4
    tales = [s["params"]["cloud_style"] for s in skies(setting="fantasy", palette="pastel")]
    assert tales.count("flat") >= 10
    assert "flat" not in [s["params"]["cloud_style"] for s in skies(setting="modern", palette="natural")]
    # Rain and storms darken the clouds
    def light(colour):
        return sum(int(colour[i:i + 2], 16) for i in (1, 3, 5))
    assert light(_effects(_made(3, weather="storm"), "far", "sky")[0]["params"]["clouds"]) < light(
        _effects(_made(3, weather="clear"), "far", "sky")[0]["params"]["clouds"]) * 0.8


def test_colours_follow_the_palette_and_the_time():
    def hsl(hex_colour):
        r, g, b = (int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5))
        h, light, s = colorsys.rgb_to_hls(r, g, b)
        return h * 360, s * 100, light * 100

    neon = _effects(_made(place="city", setting="future", palette="neon", time="night"), "near", "landscape")[0]["params"]
    h, s, _ = hsl(neon["window_color"])
    assert 295 <= h <= 325 and s >= 75  # magenta lights (a calm mood softens them a little)
    sober = _effects(_made(palette="sober"), "near", "landscape")[0]["params"]
    assert hsl(sober["haze"])[1] <= 20  # greys
    day = hsl(_effects(_made(time="noon", seed=4), "near", "landscape")[0]["params"]["haze"])[2]
    night = hsl(_effects(_made(time="night", seed=4), "near", "landscape")[0]["params"]["haze"])[2]
    assert night < day * 0.6


def test_the_random_environment_on_a_stage(api, client, root):
    saga_id, dm = api.saga(root)
    _, ana = api.member(saga_id, dm, "ana")
    url = f"/api/sagas/{saga_id}/environments/random"
    rows = api.ok("GET", f"/api/sagas/{saga_id}/efx/random", dm)["rows"]
    assert len(rows) == 8 and client.get(f"/api/sagas/{saga_id}/efx/random", headers=ana).status_code == 403
    first = api.ok("POST", url, dm, json={"choices": BASE, "seed": 11})
    env = first["environment"]
    assert env["name"] == "Random" and env["kind"] == "stage" and first["seed"] == 11 and first["stage"] is None
    assert first["choices"] == BASE
    # Again (a new seed): the same environment, made anew
    again = api.ok("POST", url, dm, json={"choices": {**BASE, "place": "space"}})
    assert again["environment"]["id"] == env["id"] and again["environment"]["far"]["effects"][0]["kind"] == "space"
    assert isinstance(again["seed"], int)
    # On a Stage: the Stage shows it
    sid = api.ok("POST", f"/api/sagas/{saga_id}/stages", dm, json={"name": "Road"})["id"]
    api.ok("POST", f"/api/sagas/{saga_id}/stages/{sid}/sets", dm, json={"type": "efx_far"})
    shown = api.ok("POST", url, dm, json={"choices": BASE, "stage_id": sid})
    assert shown["stage"]["environment_id"] == env["id"] and shown["stage"]["efx"]["current"] == env["id"]
    assert shown["stage"]["sets"][0]["content"]["environment"]["name"] == "Random"
    # Renamed (kept): the next one is new
    api.ok("PATCH", f"/api/sagas/{saga_id}/environments/{env['id']}", dm, json={"name": "Lovely woods"})
    other = api.ok("POST", url, dm, json={"choices": BASE})
    assert other["environment"]["id"] != env["id"]
    names = [e["name"] for e in api.ok("GET", f"/api/sagas/{saga_id}/environments", dm)]
    assert names == ["Lovely woods", "Random"]
    for bad in ({"choices": {**BASE, "mood": "angry"}}, {"choices": BASE, "stage_id": "x"}, {}):
        assert client.post(url, headers=dm, json=bad).status_code == 400, bad
    assert client.post(url, headers=ana, json={"choices": BASE}).status_code == 403
