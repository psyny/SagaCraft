"""Plan 108: a Saga's player colours (swatches or custom), picked on Saga → User and checked by the server."""
from services.access import DM_COLORS, PLAYER_SWATCHES

WHITE, BLACK = DM_COLORS
RED, ORANGE, YELLOW = PLAYER_SWATCHES[:3]


def _colors(overview: dict) -> dict:
    return {m["display_name"]: m["color"] for m in overview["members"]}


def test_new_members_start_with_a_colour_of_their_role(api, client, root):
    saga_id, dm = api.saga(root)
    overview = api.ok("GET", f"/api/sagas/{saga_id}", dm)
    assert overview["player_colors"] == {"mode": "swatches", "swatches": list(PLAYER_SWATCHES), "repeat": False,
                                         "dm": [WHITE, BLACK]}
    assert len(PLAYER_SWATCHES) == 10 and not set(PLAYER_SWATCHES) & set(DM_COLORS)
    assert overview["me"]["color"] == WHITE
    ana_id, ana = api.member(saga_id, dm, "ana")
    bob_id, bob = api.member(saga_id, dm, "bob")
    vic_id, vic = api.member(saga_id, dm, "vic", role="viewer")
    api.member(saga_id, dm, "co", role="admin")
    # Players get the first free swatch; a viewer holds none, so starts on the first nobody has; DMs white
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", ana)) == {
        "The DM": WHITE, "Ana": RED, "Bob": ORANGE, "Vic": YELLOW, "Co": WHITE}
    assert api.ok("GET", f"/api/sagas/{saga_id}", ana)["player_colors"]["mode"] == "swatches"  # players read the rules


def test_players_pick_a_free_swatch(api, client, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    bob_id, bob = api.member(saga_id, dm, "bob")
    vic_id, vic = api.member(saga_id, dm, "vic", role="viewer")
    me = f"/api/sagas/{saga_id}/me"
    assert api.ok("PATCH", me, ana, json={"color": YELLOW.upper()})["me"]["color"] == YELLOW
    taken = client.patch(me, headers=bob, json={"color": YELLOW})
    assert taken.status_code == 409 and "Ana already has this colour" in taken.text
    for outside in ("#123456", WHITE, BLACK, None):
        assert client.patch(me, headers=bob, json={"color": outside}).status_code == 400
    assert client.patch(me, headers=bob, json={"color": "red"}).status_code == 400
    api.ok("PATCH", me, bob, json={"color": ORANGE})  # the one they have
    # Viewers pick among the swatches, taken or not, and hold none
    api.ok("PATCH", me, vic, json={"color": ORANGE})
    assert client.patch(me, headers=vic, json={"color": "#123456"}).status_code == 400
    api.ok("PATCH", me, bob, json={"color": RED})  # Ana left it
    # DMs: black, white or any colour they like, whatever the mode
    api.ok("PATCH", me, dm, json={"color": BLACK})
    api.ok("PATCH", me, dm, json={"color": "#123456"})
    api.ok("PATCH", me, dm, json={"color": BLACK})
    # Repeats allowed: two players on one colour
    url = f"/api/sagas/{saga_id}/player-colors"
    assert api.ok("PATCH", url, dm, json={"repeat": True})["player_colors"]["repeat"] is True
    api.ok("PATCH", me, bob, json={"color": YELLOW})
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", dm)) == {"The DM": BLACK, "Ana": YELLOW, "Bob": YELLOW, "Vic": ORANGE}


def test_the_dm_sets_the_swatches_and_members_keep_their_colour(api, client, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    url, me = f"/api/sagas/{saga_id}/player-colors", f"/api/sagas/{saga_id}/me"
    assert client.patch(url, headers=ana, json={"repeat": True}).status_code == 403
    for bad in ({"mode": "free"}, {"repeat": "yes"}, {"swatches": []}, {"swatches": ["blue"]}, {"swatches": [WHITE]},
                {"swatches": ["#000000"]}, {"swatches": "#123456"}, {"loud": True},
                {"swatches": [f"#0000{i:02x}" for i in range(1, 102)]}):  # (more than 100)
        assert client.patch(url, headers=dm, json=bad).status_code == 400, bad
    # Ana's swatch goes: she keeps it (and may send it again) until she picks another, then it's gone for her too
    rules = api.ok("PATCH", url, dm, json={"swatches": ["#ABCDEF", ORANGE, "#abcdef"]})["player_colors"]
    assert rules["swatches"] == ["#abcdef", ORANGE]
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", ana))["Ana"] == RED
    api.ok("PATCH", me, ana, json={"color": RED})
    api.ok("PATCH", me, ana, json={"color": "#abcdef"})
    assert client.patch(me, headers=ana, json={"color": RED}).status_code == 400
    # A player added now gets the first swatch nobody has; with every swatch taken, the one the fewest have
    api.member(saga_id, dm, "bob")
    api.member(saga_id, dm, "cid")
    api.member(saga_id, dm, "dee")
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", dm)) == {
        "The DM": WHITE, "Ana": "#abcdef", "Bob": ORANGE, "Cid": "#abcdef", "Dee": ORANGE}
    # New swatches with a reset (plan 142): every player starts again on one, as if just joined; the DM keeps white
    assert client.patch(url, headers=dm, json={"reset": "yes"}).status_code == 400
    api.ok("PATCH", url, dm, json={"swatches": ["#111111", "#222222", "#333333"], "reset": True})
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", dm)) == {
        "The DM": WHITE, "Ana": "#111111", "Bob": "#222222", "Cid": "#333333", "Dee": "#111111"}
    api.ok("PATCH", url, dm, json={"swatches": ["#abcdef", ORANGE]})  # (without it, they keep theirs)
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", dm))["Ana"] == "#111111"
    # The Saga's other settings stay as they were
    assert api.ok("PATCH", f"/api/sagas/{saga_id}/settings", dm, json={"action_dice": False})["action_dice"] is False
    assert api.ok("GET", f"/api/sagas/{saga_id}", dm)["player_colors"]["swatches"] == ["#abcdef", ORANGE]


def test_custom_mode_checks_nothing(api, client, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    url, me = f"/api/sagas/{saga_id}/player-colors", f"/api/sagas/{saga_id}/me"
    assert api.ok("PATCH", url, dm, json={"mode": "custom"})["player_colors"]["mode"] == "custom"
    bob_id, bob = api.member(saga_id, dm, "bob")
    assert api.ok("GET", f"/api/sagas/{saga_id}", bob)["me"]["color"] is None  # a palette colour until they pick
    for who in (ana, bob, dm):
        assert api.ok("PATCH", me, who, json={"color": "#123456"})["me"]["color"] == "#123456"
    api.ok("PATCH", me, bob, json={"color": WHITE})
    # Back to swatches: everyone keeps what they have, shown as it is; a new pick follows the swatches
    api.ok("PATCH", url, dm, json={"mode": "swatches"})
    assert _colors(api.ok("GET", f"/api/sagas/{saga_id}", dm)) == {"The DM": "#123456", "Ana": "#123456", "Bob": WHITE}
    assert client.patch(me, headers=ana, json={"color": "#654321"}).status_code == 400
    api.ok("PATCH", me, ana, json={"color": RED})


def test_a_role_change_refits_the_colour(api, client, root):
    saga_id, dm = api.saga(root)
    ana_id, ana = api.member(saga_id, dm, "ana")
    bob_id, bob = api.member(saga_id, dm, "bob")
    member = f"/api/sagas/{saga_id}/members"
    # A DM picks any colour: a player made DM keeps theirs (it no longer counts as a player's)
    assert _colors(api.ok("PATCH", f"{member}/{ana_id}", dm, json={"role": "admin"}))["Ana"] == RED
    api.ok("PATCH", f"/api/sagas/{saga_id}/me", bob, json={"color": RED})
    # Back to a player: red is Bob's now, so the first free swatch
    assert _colors(api.ok("PATCH", f"{member}/{ana_id}", dm, json={"role": "player"}))["Ana"] == ORANGE
    # A viewer keeps a swatch; the same role again changes nothing
    assert _colors(api.ok("PATCH", f"{member}/{ana_id}", dm, json={"role": "viewer"}))["Ana"] == ORANGE
    api.ok("PATCH", f"/api/sagas/{saga_id}/me", ana, json={"color": RED})
    # A viewer on a player's colour who becomes a player gets a free one
    assert _colors(api.ok("PATCH", f"{member}/{ana_id}", dm, json={"role": "player"}))["Ana"] == ORANGE


def test_player_colours_stay_in_their_saga(api, client, root):
    saga_id, dm = api.saga(root)
    other_id, other_dm = api.saga(root, "Other", "dm2")
    api.ok("PATCH", f"/api/sagas/{saga_id}/player-colors", dm, json={"mode": "custom"})
    assert api.ok("GET", f"/api/sagas/{other_id}", other_dm)["player_colors"]["mode"] == "swatches"
    assert client.patch(f"/api/sagas/{other_id}/player-colors", headers=dm, json={"mode": "custom"}).status_code == 404
