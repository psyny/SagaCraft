"""Plan 93: a random environment described in words (English and Brazilian Portuguese) read into the matrix's choices
and refinements; a labelled set of descriptions (synonyms, negation, ambiguity, incomplete ones)."""
import pytest

from domain import efx_describe, efx_random

# (description, language, rows it must infer, refinements it must give (exactly))
LABELLED = [
    ("A quiet medieval harbour at dusk, with a storm offshore and warm windows", "en",
     {"setting": "medieval", "place": "coast", "mood": "calm", "time": "dusk", "weather": "storm", "energy": "gentle"},
     ["distant_storm", "warm_windows"]),
    ("Um porto medieval tranquilo ao anoitecer, com uma tempestade ao longe e janelas quentes", "pt",
     {"setting": "medieval", "place": "coast", "mood": "calm", "time": "dusk", "weather": "storm", "energy": "gentle"},
     ["distant_storm", "warm_windows"]),
    ("A thunderstorm over the mountains at night, no lightning", "en",
     {"place": "mountains", "time": "night", "weather": "storm"}, ["no_lightning"]),
    ("Tempestade sobre as montanhas à noite, sem relâmpagos", "pt",
     {"place": "mountains", "time": "night", "weather": "storm"}, ["no_lightning"]),
    ("Thunder and lightning over a dark forest", "en", {"place": "forest", "weather": "storm", "mood": "dark"}, []),
    ("Raios e trovões sobre uma floresta escura", "pt", {"place": "forest", "weather": "storm", "mood": "dark"}, []),
    ("A neon cyberpunk city in heavy rain at midnight", "en",
     {"setting": "future", "place": "city", "palette": "neon", "weather": "rain", "time": "midnight"}, ["heavy_rain"]),
    ("Uma cidade cyberpunk neon sob chuva forte à meia-noite", "pt",
     {"setting": "future", "place": "city", "palette": "neon", "weather": "rain", "time": "midnight"}, ["heavy_rain"]),
    ("Snowy peaks at sunrise, icy and majestic", "en",
     {"place": "mountains", "time": "dawn", "palette": "icy", "mood": "wondrous"}, ["snowy_peaks"]),
    ("Picos nevados ao nascer do sol, gelado e majestoso", "pt",
     {"place": "mountains", "time": "dawn", "palette": "icy", "mood": "wondrous"}, ["snowy_peaks"]),
    ("An enchanted forest with fireflies and a full moon", "en",
     {"place": "forest", "magic": "fey", "time": "night"}, ["full_moon", "fireflies"]),
    ("Uma floresta encantada com vaga-lumes e lua cheia", "pt",
     {"place": "forest", "magic": "fey", "time": "night"}, ["full_moon", "fireflies"]),
    ("A post-apocalyptic wasteland, dusty and grim, with ruins", "en",
     {"setting": "post_apocalyptic", "weather": "dust", "mood": "dark"}, ["ruins"]),
    ("Uma terra devastada pós-apocalíptica, empoeirada e sombria, com ruínas", "pt",
     {"setting": "post_apocalyptic", "weather": "dust", "mood": "dark"}, ["ruins"]),
    ("Deep space with a nebula, cosmic horror, slow", "en", {"place": "space", "magic": "eldritch", "energy": "slow"}, []),
    ("Espaço profundo com uma nebulosa, horror cósmico, lento", "pt", {"place": "space", "magic": "eldritch", "energy": "slow"}, []),
    ("A sunny desert at noon without clouds", "en", {"place": "desert", "time": "noon", "weather": "clear"}, ["clear_sky"]),
    ("Um deserto ensolarado ao meio-dia sem nuvens", "pt", {"place": "desert", "time": "noon", "weather": "clear"}, ["clear_sky"]),
    ("Misty lake village in the morning, calm, no wind", "en",
     {"weather": "fog", "time": "morning", "mood": "calm", "place": "countryside"}, ["still_air", "village", "lake"]),
    ("Vilarejo no lago com neblina de manhã, calmo, sem vento", "pt",
     {"weather": "fog", "time": "morning", "mood": "calm", "place": "countryside"}, ["still_air", "village", "lake"]),
    ("Pastel dreamscape, joyful, petals drifting gently", "en",
     {"setting": "dream", "palette": "pastel", "mood": "joyful", "energy": "gentle"}, ["petals"]),
    ("Paisagem de sonho em tons pastéis, alegre, pétalas caindo suavemente", "pt",
     {"setting": "dream", "palette": "pastel", "mood": "joyful"}, ["petals"]),
    ("A tropical beach at golden hour, Miami vice colours", "en",
     {"place": "coast", "time": "golden", "palette": "miami"}, ["palms"]),
    ("Uma praia tropical na hora dourada, cores Miami vice", "pt",
     {"place": "coast", "time": "golden", "palette": "miami"}, ["palms"]),
    ("A volcano erupting, hellish, wild and chaotic", "en", {"magic": "infernal", "energy": "frenzied"}, ["volcano"]),
    ("A holy cathedral with sunbeams, wondrous", "en", {"magic": "divine", "mood": "wondrous"}, ["sunbeams"]),
    ("Uma catedral sagrada com raios de sol, maravilhosa", "pt", {"magic": "divine", "mood": "wondrous"}, ["sunbeams"]),
    ("Light drizzle on a sad grey town", "en", {"weather": "rain", "mood": "melancholy", "palette": "sober", "place": "city"}, ["light_rain"]),
    ("Garoa fina numa cidade cinzenta e triste", "pt", {"weather": "rain", "mood": "melancholy", "palette": "sober", "place": "city"}, ["light_rain"]),
    ("Thick fog over the river, haunted", "en", {"weather": "fog", "mood": "mysterious"}, ["thick_fog", "river"]),
    ("Northern lights over a frozen tundra at night", "en", {"time": "night", "palette": "icy"}, ["aurora"]),
    ("Aurora boreal sobre a tundra gelada à noite", "pt", {"time": "night", "palette": "icy"}, ["aurora"]),
    ("Autumn countryside with falling leaves, breezy", "en", {"place": "countryside", "weather": "breezy"}, ["falling_leaves"]),
    ("A castle on a cliff above the sea, dramatic storm", "en",
     {"place": "coast", "weather": "storm", "mood": "dramatic", "setting": "medieval"}, ["castle"]),
    ("Desert with no trees and no water", "en", {"place": "desert"}, ["no_water", "no_trees"]),
    ("Night without the moon, stars everywhere", "en", {"time": "night"}, ["no_moon", "starry"]),
    # The user's note: every word of it counts (the more specific colours win a tie)
    ("A neon style Miami Vice sunset in a forest", "en", {"palette": "miami", "place": "forest", "time": "golden"}, []),
    ("Um pôr do sol estilo neon Miami Vice numa floresta", "pt", {"palette": "miami", "place": "forest", "time": "golden"}, []),
    ("Pink clouds over a fairy tale castle", "en", {"setting": "fantasy"}, ["clouds_pink", "flat_clouds", "castle"]),
    ("Nuvens rosas sobre um castelo de conto de fadas", "pt", {"setting": "fantasy"}, ["clouds_pink", "flat_clouds", "castle"]),
    ("A golden sky with wispy clouds over the desert", "en", {"place": "desert"}, ["clouds_gold", "wispy_clouds"]),
    ("Céu dourado com nuvens finas sobre o deserto", "pt", {"place": "desert"}, ["clouds_gold", "wispy_clouds"]),
    ("Fluffy white clouds over green hills, cartoon style", "en", {"place": "countryside", "palette": "natural"},
     ["clouds_white", "flat_clouds"]),
    ("Purple clouds, neon city at night", "en", {"place": "city", "palette": "neon", "time": "night"}, ["clouds_purple"]),
]


@pytest.mark.parametrize("text,language,rows,tags", LABELLED)
def test_the_labelled_descriptions(text, language, rows, tags):
    result = efx_describe.interpret(text, language)
    assert {row: result["choices"][row] for row in rows} == rows, (text, result["inferred"])
    assert all(row in result["inferred"] for row in rows)
    assert sorted(result["tags"]) == sorted(tags), (text, result["tags"])
    efx_random.generate(result["choices"], 1, result["tags"])  # and it makes an environment


def test_equivalent_descriptions_agree_across_the_languages():
    pairs = [(LABELLED[i], LABELLED[i + 1]) for i in range(len(LABELLED) - 1) if LABELLED[i][1] == "en" and LABELLED[i + 1][1] == "pt"
             and set(LABELLED[i][2]) == set(LABELLED[i + 1][2])]
    assert len(pairs) >= 10
    for (en, *_), (pt, *_) in pairs:
        a, b = efx_describe.interpret(en, "en"), efx_describe.interpret(pt, "pt")
        assert a["tags"] == b["tags"], (en, pt)
        shared = set(a["inferred"]) & set(b["inferred"])
        assert {r: a["choices"][r] for r in shared} == {r: b["choices"][r] for r in shared}, (en, pt)


def test_negation_ambiguity_and_what_isnt_said():
    # "no" negates in English, not in Portuguese ("no porto": in the harbour)
    assert efx_describe.interpret("no rain", "en")["tags"] == ["no_rain"]
    assert efx_describe.interpret("noite no porto", "pt")["choices"]["place"] == "coast"
    assert "no_rain" not in efx_describe.interpret("chuva no porto", "pt")["tags"]
    # A storm without lightning is still a storm; "not dark" counts against dark
    assert efx_describe.interpret("tempestade sem relâmpagos", "pt")["choices"]["weather"] == "storm"
    assert "mood" not in efx_describe.interpret("not dark", "en")["inferred"]
    # A clause ends at "but"
    result = efx_describe.interpret("no fog, but heavy rain", "en")
    assert result["tags"] == ["heavy_rain", "no_fog"] and result["choices"]["weather"] == "rain"
    # A tie (two weathers as strong, as specific): the one said last
    tied = efx_describe.interpret("a stormy or snowy night", "en", {**efx_describe.DEFAULTS, "weather": "breezy"})
    assert tied["choices"]["weather"] == "snow"
    # Incomplete: only what's said; the rest the previous choices, else defaults
    forest = efx_describe.interpret("a forest", "en", {"palette": "neon", "mood": "nonsense"})
    assert list(forest["inferred"]) == ["place"] and forest["choices"]["palette"] == "neon"
    assert forest["choices"]["mood"] == efx_describe.DEFAULTS["mood"]
    # Clashing refinements: the one said last stays
    assert efx_describe.interpret("clear sky, then heavy clouds", "en")["tags"] == ["cloudy_sky"]
    # Accents, case and stems: Portuguese inflections
    caps = efx_describe.interpret("NOITE CHUVOSA E ESCURA", "pt")["choices"]
    assert (caps["time"], caps["weather"], caps["mood"]) == ("night", "rain", "dark")
    # A scale's tie is its middle: wild and chaotic, frenzied
    assert efx_describe.interpret("slow and lively", "en")["choices"]["energy"] == "steady"
    assert efx_describe.interpret("uma noite chuvosa", None)["language"] == "pt"
    assert efx_describe.interpret("a rainy night in the city", None)["language"] == "en"
    # Every row and refinement it can give is one the generator knows
    for entry in efx_describe.LEXICON:
        for row, option, _ in entry.gives + entry.negated:
            assert option in (efx_random.TAGS if row == "tag" else efx_random.KEYS[row]), (row, option)
    with pytest.raises(efx_random.RecipeError):
        efx_describe.interpret(None)


def test_refinements_change_the_scene():
    base = {"setting": "medieval", "place": "coast", "palette": "natural", "mood": "calm", "time": "dusk",
            "weather": "storm", "magic": "mundane", "energy": "gentle"}
    plain = efx_random.generate(base, 5)
    tagged = efx_random.generate(base, 5, ["distant_storm", "warm_windows", "castle"])
    sky = next(e for e in tagged["far"]["effects"] if e["kind"] == "sky")
    assert sky["params"]["cloud_style"] == "storm" and sky["intensity"][0] >= 62
    storm = next(e for e in tagged["fore"]["effects"] if e["kind"] == "weather" and e["params"]["kind"] == "storm")
    assert storm["intensity"][1] <= 14  # faint here: it's out there
    land = next(e for e in tagged["near"]["effects"] if e["kind"] == "landscape")["params"]
    assert land["buildings"] and land["building_style"] == "castle" and land["window_bloom"]
    # The rest of the scene is the same roll
    assert next(e for e in plain["near"]["effects"] if e["kind"] == "landscape")["params"]["seed"] == land["seed"]
    def fore_kinds(tags):
        return [e["params"].get("kind") for e in efx_random.generate(base, 5, tags)["fore"]["effects"] if e["kind"] == "weather"]
    assert "storm" not in fore_kinds(["no_rain"]) and "leaves" in fore_kinds(["falling_leaves"])
    no_flash = efx_random.generate(base, 5, ["no_lightning"])
    assert next(e for e in no_flash["fore"]["effects"] if e["params"].get("kind") == "storm")["params"]["lightning"] == 0
    night = {**base, "time": "midnight", "weather": "clear"}
    moon = next(e for e in efx_random.generate(night, 5, ["full_moon", "starry"])["far"]["effects"] if e["kind"] == "sky")["params"]
    assert moon["moon"] and moon["moon_phase"] == 100 and moon["stars"] >= 90
    with pytest.raises(efx_random.RecipeError):
        efx_random.check_tags(["made_up"])
    # The clouds' kind and colour
    clear = {**base, "weather": "clear", "time": "afternoon"}
    flat = next(e for e in efx_random.generate(clear, 5, ["flat_clouds", "clouds_pink"])["far"]["effects"] if e["kind"] == "sky")
    assert flat["params"]["cloud_style"] == "flat" and flat["intensity"][1] >= 25
    r, g, b = (int(flat["params"]["clouds"][i:i + 2], 16) for i in (1, 3, 5))
    assert r > 220 and r > g + 40  # pink
    # Every refinement on any scene stays one the catalog accepts
    import random
    rng = random.Random(93)
    for i in range(200):
        tags = rng.sample(list(efx_random.TAGS), rng.randint(1, 6))
        efx_random.generate(efx_random.any_choices(rng), i, tags)


def test_the_describe_route_and_generating_with_refinements(api, client, root):
    saga_id, dm = api.saga(root)
    _, ana = api.member(saga_id, dm, "ana")
    base = f"/api/sagas/{saga_id}"
    matrix = api.ok("GET", f"{base}/efx/random", dm)
    assert {"key": "distant_storm", "name": "Distant storm"} in matrix["tags"]
    read = api.ok("POST", f"{base}/efx/random/describe", dm, json={
        "text": "A quiet medieval harbour at dusk, with a storm offshore and warm windows", "language": "en",
        "previous": {"palette": "earthy"}})
    assert read["choices"]["place"] == "coast" and read["choices"]["palette"] == "earthy"  # not said: kept
    assert set(read["inferred"]) == {"setting", "place", "mood", "time", "weather", "energy"}
    assert read["tags"] == ["distant_storm", "warm_windows"] and read["language"] == "en"
    made = api.ok("POST", f"{base}/environments/random", dm, json={"choices": read["choices"], "tags": read["tags"], "seed": 3})
    assert made["tags"] == ["distant_storm", "warm_windows"]
    sky = made["environment"]["far"]["effects"][0]
    assert sky["kind"] == "sky" and sky["params"]["cloud_style"] == "storm"
    assert client.post(f"{base}/environments/random", headers=dm, json={"choices": read["choices"], "tags": ["nope"]}).status_code == 400
    assert client.post(f"{base}/efx/random/describe", headers=dm, json={"text": 5}).status_code == 400
    assert client.post(f"{base}/efx/random/describe", headers=ana, json={"text": "rain"}).status_code == 403
