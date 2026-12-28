"""Plan 116: standees. A picture's side, fill and proportions, a character's portraits and standees (one of each in
use) and its token's order, its height, the display templates' Standee mode, and the Actors Scene's Standee layout."""
import io

from PIL import Image

from domain import display
from set_types.actors_scene import ActorsScene
from tests.test_encounters import _content, _encounter, _tab
from tests.test_stages import _command, _live
from tests.test_uploads import upload


def _cutout(width=200, height=500) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGBA", (width, height), (40, 40, 40, 0)).save(buffer, "PNG")
    return buffer.getvalue()


def _portrait(api, client, saga_id, dm, resource_id, **settings):
    file = upload(client, saga_id, dm, _cutout()).json()
    return api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{resource_id}", dm,
                  json={"attributes": {"portrait": {"file_id": file["id"], **settings}}})


def test_a_picture_keeps_its_side_its_fill_and_its_proportions(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    saved = _portrait(api, client, saga_id, dm, goblin["id"], facing="left", fill="#AA3311")["attributes"]["portrait"]
    assert (saved["facing"], saved["fill"], saved["ratio"]) == ("left", "#aa3311", 0.4)
    plain = _portrait(api, client, saga_id, dm, thorin["id"])["attributes"]["portrait"]
    assert (plain["facing"], plain["fill"], plain["ratio"]) == ("right", None, 0.4)
    for bad in ({"facing": "up"}, {"fill": "red"}):
        file = upload(client, saga_id, dm, _cutout()).json()
        assert client.patch(f"/api/sagas/{saga_id}/resources/{goblin['id']}", headers=dm,
                            json={"attributes": {"portrait": {"file_id": file["id"], **bad}}}).status_code == 400
    # The fill goes with the picture wherever it is an icon
    templates = api.ok("GET", f"/api/sagas/{saga_id}/display-templates", dm)["templates"]
    template = next(t for t in templates if t["kind"] == "character")
    token = api.ok("GET", f"/api/sagas/{saga_id}/display-templates/{template['id']}/preview?resource_id={goblin['id']}", dm)["token"]
    assert token["dm"]["icon"]["fill"] == "#aa3311"


def _pictures(api, saga_id, dm, resource_id, **pictures):
    return api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{resource_id}", dm, json={"presentation": {"pictures": pictures}})


def test_a_character_has_portraits_and_standees_one_of_each_in_use(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    assert goblin["pictures"] == {"portraits": [], "portrait": None, "standees": [], "standee": "man", "token": ["portrait", "standee", "icon"]}
    a, b, c = (upload(client, saga_id, dm, _cutout()).json()["id"] for _ in range(3))
    saved = _pictures(api, saga_id, dm, goblin["id"], portraits=[{"file_id": a, "fill": "#112233"}, {"file_id": b, "facing": "left"}],
                      standees=[{"file_id": c, "face": {"x": 0.5, "y": 0.1, "size": 0.3}}])
    pictures = saved["pictures"]
    # The first of each is in use; the portrait in use is the main picture, with its own settings
    assert (pictures["portrait"], pictures["standee"]) == (a, c)
    assert [(p["file_id"], p["facing"], p["fill"], p["ratio"], bool(p["url"])) for p in pictures["portraits"]] == [
        (a, "right", "#112233", 0.4, True), (b, "left", None, 0.4, True)]
    assert saved["attributes"]["portrait"]["file_id"] == a and saved["attributes"]["portrait"]["fill"] == "#112233"
    assert "pictures" not in saved["presentation"]
    # Another one in use: each keeps its settings
    saved = _pictures(api, saga_id, dm, goblin["id"], portrait=b)
    assert saved["pictures"]["portrait"] == b and saved["attributes"]["portrait"]["facing"] == "left"
    assert [p["fill"] for p in saved["pictures"]["portraits"]] == ["#112233", None]
    # Another change to how it is shown keeps them; removing the one in use puts the next in use; none: no portrait
    kept = api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{goblin['id']}", dm, json={"presentation": {"alias": "Sneak"}})
    assert kept["pictures"]["portrait"] == b and len(kept["pictures"]["standees"]) == 1
    saved = _pictures(api, saga_id, dm, goblin["id"], portraits=[{"file_id": a, "fill": "#112233"}])
    assert saved["pictures"]["portrait"] == a and saved["attributes"]["portrait"]["file_id"] == a
    saved = _pictures(api, saga_id, dm, goblin["id"], portraits=[])
    # No portrait: its standee picture in use stands in wherever a portrait shows; a silhouette doesn't
    assert saved["pictures"]["portrait"] is None and saved["pictures"]["portraits"] == []
    assert saved["attributes"]["portrait"]["file_id"] == c
    # ... its cards too (a character whose pictures were saved before has it as well: read, not only written)
    cards = {x["name"]: x for x in _content(api, saga_id, dm, stage_id)["cards"]}
    assert all(x["picture"]["url"].startswith(f"/api/files/{c}?") for name, x in cards.items() if name.startswith("Goblin"))
    emptied = api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{goblin['id']}", dm, json={"attributes": {"portrait": None}})
    assert emptied["attributes"]["portrait"]["file_id"] == c and emptied["pictures"]["portrait"] is None
    cards = {x["name"]: x for x in _content(api, saga_id, dm, stage_id)["cards"]}
    assert all(x["picture"]["url"].startswith(f"/api/files/{c}?") for name, x in cards.items() if name.startswith("Goblin"))
    # The app's two silhouettes are always there to stand as: one of them, or one of its standee pictures
    saved = _pictures(api, saga_id, dm, goblin["id"], standee="woman")
    assert saved["pictures"]["standee"] == "woman" and len(saved["pictures"]["standees"]) == 1
    assert saved["attributes"]["portrait"] is None
    assert _pictures(api, saga_id, dm, goblin["id"], standee=c)["pictures"]["standee"] == c
    assert _pictures(api, saga_id, dm, goblin["id"], standees=[])["pictures"]["standee"] == "man"
    assert _pictures(api, saga_id, dm, goblin["id"], standee="dragon")["pictures"]["standee"] == "man"
    for bad in ({"portraits": [{"file_id": 999999}]}, {"token": ["icon"]}, {"standees": "x"}):
        assert client.patch(f"/api/sagas/{saga_id}/resources/{goblin['id']}", headers=dm, json={"presentation": {"pictures": bad}}).status_code == 400


def test_a_main_picture_set_the_old_way_is_the_portrait_in_use(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    saved = _portrait(api, client, saga_id, dm, thorin["id"], fill="#445566")
    file_id = saved["attributes"]["portrait"]["file_id"]
    assert saved["pictures"]["portrait"] == file_id and [p["fill"] for p in saved["pictures"]["portraits"]] == ["#445566"]


def test_a_token_takes_the_first_picture_its_order_has(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    templates = api.ok("GET", f"/api/sagas/{saga_id}/display-templates", dm)["templates"]
    template = next(t for t in templates if t["kind"] == "character")
    icon_of = lambda: api.ok("GET", f"/api/sagas/{saga_id}/display-templates/{template['id']}/preview?resource_id={goblin['id']}", dm)["token"]["dm"]["icon"]  # noqa: E731
    a, c = (upload(client, saga_id, dm, _cutout()).json()["id"] for _ in range(2))
    i = upload(client, saga_id, dm, _cutout(64, 64), category="icon").json()["id"]
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{goblin['id']}", dm, json={"attributes": {"icon": {"file_id": i}}})
    assert icon_of()["url"].startswith(f"/api/files/{i}?") and icon_of()["face"] is None  # only an icon
    _pictures(api, saga_id, dm, goblin["id"], standees=[{"file_id": c, "fill": "#101010"}])
    assert icon_of()["url"].startswith(f"/api/files/{c}?") and icon_of()["fill"] == "#101010"  # a standee comes before it
    _pictures(api, saga_id, dm, goblin["id"], portraits=[{"file_id": a}])
    assert icon_of()["url"].startswith(f"/api/files/{a}?")  # and a portrait first
    saved = _pictures(api, saga_id, dm, goblin["id"], token=["icon", "standee", "portrait"])
    assert saved["pictures"]["token"] == ["icon", "standee", "portrait"] and icon_of()["url"].startswith(f"/api/files/{i}?")


def test_a_character_has_a_height(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    assert goblin["height"] == 170
    saved = api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{goblin['id']}", dm, json={"presentation": {"height": 110}})
    assert saved["height"] == 110 and "height" not in saved["presentation"]
    # Another change to how it's shown keeps its height
    renamed = api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{goblin['id']}", dm, json={"presentation": {"alias": "Sneak"}})
    assert renamed["height"] == 110 and renamed["presentation"]["alias"] == "Sneak"
    for bad in (0, "tall", 20000):
        assert client.patch(f"/api/sagas/{saga_id}/resources/{goblin['id']}", headers=dm,
                            json={"presentation": {"height": bad}}).status_code == 400


def test_the_standee_mode_has_its_regions():
    assert display.REGIONS["standee"] == ("bottom", "hover_over")
    old = display.names_only()
    del old["modes"]["standee"]  # a template from before the mode: it starts with what its face card shows
    old["modes"]["face"]["player"]["bottom"] = [display.element("hp", "bar")]
    assert [e["key"] for e in display.view_regions(old, "standee", "player")["bottom"]] == ["@name", "hp"]
    assert [e["key"] for e in display.view_regions(old, "standee", "dm")["bottom"]] == ["@name"]
    merged = display.merge_config(old, {"color": "#112233"}, {})
    assert [e["key"] for e in merged["modes"]["standee"]["player"]["bottom"]] == ["@name", "hp"]
    assert display.names_only()["modes"]["standee"]["player"] == {"bottom": [display.element("@name", "text")], "hover_over": []}


def test_the_standee_layout_draws_standees(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _portrait(api, client, saga_id, dm, thorin["id"], fill="#102030")
    standee = upload(client, saga_id, dm, _cutout()).json()["id"]
    _pictures(api, saga_id, dm, thorin["id"], standees=[{"file_id": standee, "facing": "left"}])
    api.ok("PATCH", f"/api/sagas/{saga_id}/resources/{thorin['id']}", dm, json={"presentation": {"height": 140}})
    content = _content(api, saga_id, dm, stage_id)
    exploration = _tab(content, "Exploration")["id"]
    api.ok("POST", f"/api/sagas/{saga_id}/sets/{set_id}/actors", dm,
           json={"group_ids": [party["id"], ambush["id"]], "tab_id": exploration, "hidden": False})
    content = _command(api, saga_id, dm, set_id, "tab.set", tab_id=exploration,
                       changes={"shape": "standee", "standee_height": 75, "standee_max": 9999, "standee_bar": 120,
                                "standee_negative": 30, "standee_center": False})["sets"][0]["content"]
    tab = _tab(content, "Exploration")
    assert (tab["shape"], tab["card_style"], tab["standee_height"], tab["standee_max"]) == ("standee", "standee", 75, 3000)
    assert (tab["standee_bar"], tab["standee_negative"], tab["standee_center"]) == (120, 30, False)
    cards = {c["real_name"]: c for c in content["cards"]}
    assert cards["Thorin"]["style"] == "standee" and cards["Thorin"]["picture"]["url"].startswith(f"/api/files/{standee}?")
    assert cards["Thorin"]["looks"]["face"]["picture"]["fill"] == "#102030"
    assert cards["Thorin"]["standee"] == {"ratio": 0.4, "height": 140, "facing": "left", "silhouette": None}
    # No standee picture: one of the app's silhouettes, at the default height
    assert cards["Goblin 1"]["picture"] is None
    assert cards["Goblin 1"]["standee"] == {"ratio": 0.4022, "height": 170, "facing": "right", "silhouette": "man"}
    assert [a["region"] for a in cards["Thorin"]["attributes"]] and {a["region"] for a in cards["Thorin"]["attributes"]} == {"bottom"}
    # The other tabs keep their cards' looks
    assert cards["Thorin"]["looks"]["face"]["style"] == "face"
    # Players get the standees too
    api.ok("PUT", f"/api/sagas/{saga_id}/live", dm, json={"stage_id": stage_id})
    player = _live(api, saga_id, ana)["sets"][0]["content"]
    assert player["tab"]["shape"] == "standee" and all(c["style"] == "standee" and "standee" in c for c in player["cards"])
    # A player's scene is laid out with the standees that player has: a hidden creature isn't one of them
    count = len(player["cards"])
    _command(api, saga_id, dm, set_id, "card.show", tab_id=exploration, actor_id=cards["Goblin 1"]["id"], shown=False)
    assert len(_live(api, saga_id, ana)["sets"][0]["content"]["cards"]) == count - 1
    assert len(_content(api, saga_id, dm, stage_id)["cards"]) == len(content["cards"])  # the DM keeps it (a ghost, in its place)


def test_a_layout_the_app_does_not_have_reads_as_the_grid():
    scene = ActorsScene()
    config = scene.normalize({"tabs": [{"id": 1, "name": "A", "shape": "column"}, {"id": 2, "name": "B", "shape": "standee"}]})
    assert [t["shape"] for t in config["tabs"]] == ["grid", "standee"]
    assert config["tabs"][1]["standee_height"] == 75 and config["tabs"][1]["standee_center"] is True
