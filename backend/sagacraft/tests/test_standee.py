"""Plan 116: standees. A picture's side, fill and proportions, a character's height, the display templates' Standee
mode, and the Actors Scene's Standee layout (the main picture as a cutout)."""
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


def test_the_standee_mode_has_one_region():
    assert display.REGIONS["standee"] == ("bottom",)
    old = display.names_only()
    del old["modes"]["standee"]  # a template from before the mode: it starts with what its face card shows
    old["modes"]["face"]["player"]["bottom"] = [display.element("hp", "bar")]
    assert [e["key"] for e in display.view_regions(old, "standee", "player")["bottom"]] == ["@name", "hp"]
    assert [e["key"] for e in display.view_regions(old, "standee", "dm")["bottom"]] == ["@name"]
    merged = display.merge_config(old, {"color": "#112233"}, {})
    assert [e["key"] for e in merged["modes"]["standee"]["player"]["bottom"]] == ["@name", "hp"]
    assert display.names_only()["modes"]["standee"]["player"] == {"bottom": [display.element("@name", "text")]}


def test_the_standee_layout_draws_standees(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    _portrait(api, client, saga_id, dm, thorin["id"], facing="left", fill="#102030")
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
    assert cards["Thorin"]["style"] == "standee" and cards["Thorin"]["picture"]["url"]
    assert cards["Thorin"]["looks"]["face"]["picture"]["fill"] == "#102030"
    assert cards["Thorin"]["standee"] == {"ratio": 0.4, "height": 140, "facing": "left"}
    # No picture: the app's silhouette, at the default height
    assert cards["Goblin 1"]["picture"] is None and cards["Goblin 1"]["standee"] == {"ratio": None, "height": 170, "facing": "right"}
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
    assert config["tabs"][1]["standee_height"] == 80 and config["tabs"][1]["standee_center"] is True
