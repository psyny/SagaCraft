"""Documents (plan 88): a document's main subject and its citations as relationships read by whoever sees it; players'
own documents; bookmarks."""
from tests.test_locations import _setup


def _new(api, saga_id, headers, kind, type_, name, shared=None, **attributes):
    return api.ok("POST", f"/api/sagas/{saga_id}/resources", headers, json={
        "kind": kind, "type": type_, "attributes": {"name": name, **attributes},
        "visibility": {"groups": shared or [], "members": []}})


def _text(text, page_id="p1"):
    return [{"id": page_id, "kind": "text", "title": "", "text": text}]


def _rels(api, saga_id, headers, resource_id):
    return api.ok("GET", f"/api/sagas/{saga_id}/relationships?resource_id={resource_id}", headers)


def test_a_documents_subject_and_citations_are_relationships_it_keeps(api, client, root):
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    players = [groups["players"]]
    aldric = _new(api, saga_id, dm, "character", "npc", "Aldric", players)
    moor = _new(api, saga_id, dm, "location", "location", "Moor", players)
    secret = _new(api, saga_id, dm, "character", "npc", "The Hooded")  # the players don't see it
    url = f"/api/sagas/{saga_id}/resources"
    letter = api.ok("POST", url, dm, json={"kind": "document", "type": "document", "subject_id": aldric["id"],
        "attributes": {"name": "Letter", "pages": _text(f"# To @[Aldric]({aldric['id']})\\nFrom @[Moor]({moor['id']}) and @[x]({secret['id']}).")},
        "visibility": {"groups": players, "members": []}})
    assert letter["subject_id"] == aldric["id"] and letter["subject"]["name"] == "Aldric" and letter["subject"]["kind"] == "character"
    rels = {(r["type"]["ref"], r["from"]["id"], r["to"]["id"]): r for r in _rels(api, saga_id, dm, letter["id"])}
    assert set(rels) == {("main_subject", letter["id"], aldric["id"]), ("cited_in", aldric["id"], letter["id"]),
                         ("cited_in", moor["id"], letter["id"]), ("cited_in", secret["id"], letter["id"])}
    assert all(not r["editable"] and r["system"] for r in rels.values())
    assert rels[("main_subject", letter["id"], aldric["id"])]["type"]["label"] == "has main subject"
    # A player who sees the document reads them (an end they don't see: masked)
    seen = _rels(api, saga_id, ana, letter["id"])
    assert len(seen) == 4 and sum(1 for r in seen if r["from"]["hidden"]) == 1
    assert {r["type"]["ref"] for r in _rels(api, saga_id, ana, aldric["id"])} == {"main_subject", "cited_in"}
    # ...and one who doesn't, no (an unshared document's)
    diary = _new(api, saga_id, dm, "document", "document", "Diary", pages=_text(f"@[Aldric]({aldric['id']})"))
    assert len(_rels(api, saga_id, dm, diary["id"])) == 1
    assert [r for r in _rels(api, saga_id, ana, aldric["id"]) if r["to"]["id"] == diary["id"] or r["to"]["hidden"]] == []
    # Editing the text keeps them in step; the subject changes or goes
    letter = api.ok("PATCH", f"{url}/{letter['id']}", dm, json={"attributes": {"pages": _text(f"Only @[Moor]({moor['id']})")}, "subject_id": moor["id"]})
    assert letter["subject_id"] == moor["id"]
    assert {(r["type"]["ref"], r["from"]["id"]) for r in _rels(api, saga_id, dm, letter["id"])} == {("main_subject", letter["id"]), ("cited_in", moor["id"])}
    api.ok("PATCH", f"{url}/{letter['id']}", dm, json={"subject_id": None})
    assert [r["type"]["ref"] for r in _rels(api, saga_id, dm, letter["id"])] == ["cited_in"]
    assert api.ok("PATCH", f"{url}/{letter['id']}", dm, json={"attributes": {"name": "Letter!"}})["subject_id"] is None  # left as it is
    # Not by hand: no editing, deleting, revealing; their types aren't offered
    rel = _rels(api, saga_id, dm, letter["id"])[0]
    assert client.patch(f"/api/sagas/{saga_id}/relationships/{rel['id']}", headers=dm, json={"note": "x"}).status_code == 403
    assert client.delete(f"/api/sagas/{saga_id}/relationships/{rel['id']}", headers=dm).status_code == 403
    types = {t["ref"] for t in api.ok("GET", f"/api/sagas/{saga_id}/relationship-types", dm)}
    assert "cited_in" not in types and "main_subject" not in types and "killed" in types
    made = client.post(f"/api/sagas/{saga_id}/relationships", headers=dm, json={"from_id": aldric["id"], "to_id": letter["id"], "type": "cited_in"})
    assert made.status_code == 400
    # A subject is a character, a location or an item
    assert client.patch(f"{url}/{letter['id']}", headers=dm, json={"subject_id": diary["id"]}).status_code == 400
    assert client.patch(f"{url}/{aldric['id']}", headers=dm, json={"subject_id": moor["id"]}).status_code == 400
    # Deleting the document takes them away
    client.delete(f"{url}/{letter['id']}", headers=dm)
    assert [r for r in _rels(api, saga_id, dm, moor["id"]) if r["system"]] == []


def test_players_write_their_own_documents(api, client, root):
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    bea_id, bea = api.member(saga_id, dm, "bea")
    _, vic = api.member(saga_id, dm, "vic", role="viewer")
    url = f"/api/sagas/{saga_id}/resources"
    aldric = _new(api, saga_id, dm, "character", "npc", "Aldric", [groups["players"]])
    notes = api.ok("POST", url, ana, json={"kind": "document", "type": "document", "subject_id": aldric["id"],
                                           "attributes": {"name": "Ana's notes", "pages": _text("We met @[Aldric](%d)." % aldric["id"])},
                                           "visibility": {"groups": [groups["players"]], "members": []}})  # (theirs alone at first)
    assert notes["editable"] and "pages" in notes["editable"] and notes["deletable"] and notes["subject_id"] == aldric["id"]
    assert api.ok("GET", f"{url}/{notes['id']}", dm)["owners"] == [ana_id]
    assert client.get(f"{url}/{notes['id']}", headers=bea).status_code == 404
    notes = api.ok("PATCH", f"{url}/{notes['id']}", ana, json={"attributes": {"pages": _text("Edited.")}})
    assert notes["attributes"]["pages"][0]["text"] == "Edited."
    # Shared with the players: Bea reads it, doesn't write or delete it
    api.ok("PATCH", f"{url}/{notes['id']}", ana, json={"visibility": {"groups": [groups["players"]], "members": []}})
    seen = api.ok("GET", f"{url}/{notes['id']}", bea)
    assert seen["name"] == "Ana's notes" and seen["editable"] == [] and "deletable" not in seen
    assert client.patch(f"{url}/{notes['id']}", headers=bea, json={"attributes": {"name": "Mine"}}).status_code == 403
    assert client.patch(f"{url}/{notes['id']}", headers=bea, json={"subject_id": None}).status_code == 403
    assert client.delete(f"{url}/{notes['id']}", headers=bea).status_code == 403
    # The DM's documents stay the DM's; viewers write none; players make no other kind
    dm_doc = _new(api, saga_id, dm, "document", "document", "Orders", [groups["players"]])
    assert client.patch(f"{url}/{dm_doc['id']}", headers=ana, json={"attributes": {"name": "Mine"}}).status_code == 403
    assert client.post(url, headers=vic, json={"kind": "document", "type": "document", "attributes": {"name": "V"}}).status_code == 403
    assert client.post(url, headers=ana, json={"kind": "item", "type": "gear", "attributes": {"name": "Sword"}}).status_code == 403
    assert client.delete(f"{url}/{notes['id']}", headers=ana).status_code == 200
    assert client.get(f"{url}/{notes['id']}", headers=dm).status_code == 404


def test_bookmarks_are_their_members_and_shared_when_they_say(api, client, root):
    saga_id, dm, ana_id, ana, groups = _setup(api, root)
    bea_id, bea = api.member(saga_id, dm, "bea")
    _, vic = api.member(saga_id, dm, "vic", role="viewer")
    doc = _new(api, saga_id, dm, "document", "document", "Book", [groups["players"], groups["viewers"]], pages=_text("Once upon a time"))
    secret = _new(api, saga_id, dm, "document", "document", "Secret")
    url = f"/api/sagas/{saga_id}/resources/{doc['id']}/bookmarks"
    mark = api.ok("POST", url, ana, json={"page_id": "p1", "kind": "text", "anchor": {"quote": " upon a ", "prefix": "Once", "suffix": "time"}, "note": "  look  here "})
    assert mark["anchor"]["quote"] == "upon a" and mark["note"] == "look here" and mark["mine"] and mark["member_name"] == "Ana"
    region = api.ok("POST", url, ana, json={"page_id": "p2", "kind": "region", "anchor": {"x": 0.9, "y": 0.1, "w": 0.5, "h": 0.2}})
    assert region["anchor"] == {"x": 0.9, "y": 0.1, "w": 0.1, "h": 0.2}  # kept in the picture
    for bad in ({"page_id": "p1", "kind": "text", "anchor": {"quote": " "}}, {"page_id": "p1", "kind": "region", "anchor": {"x": 0, "y": 0, "w": 0, "h": 0}},
                {"page_id": "", "kind": "text", "anchor": {"quote": "a"}}, {"page_id": "p1", "kind": "ink", "anchor": {}}):
        assert client.post(url, headers=ana, json=bad).status_code == 400, bad
    assert client.post(url, headers=vic, json={"page_id": "p1", "kind": "text", "anchor": {"quote": "a"}}).status_code == 403
    assert client.post(f"/api/sagas/{saga_id}/resources/{secret['id']}/bookmarks", headers=ana,
                       json={"page_id": "p1", "kind": "text", "anchor": {"quote": "a"}}).status_code == 404
    # Ana's alone (and the DM's to see) until she shares them
    assert len(api.ok("GET", url, ana)["bookmarks"]) == 2 and api.ok("GET", url, bea)["bookmarks"] == []
    assert len(api.ok("GET", url, dm)["bookmarks"]) == 2
    shared = api.ok("PUT", f"{url}/sharing", ana, json={"visibility": {"groups": [groups["players"]], "members": [ana_id]}})
    assert shared == {"sharing": {"groups": [groups["players"]], "members": []}}
    assert [m["mine"] for m in api.ok("GET", url, bea)["bookmarks"]] == [False, False]
    assert len(api.ok("GET", url, vic)["bookmarks"]) == 2  # viewers see what players see
    assert api.ok("GET", url, ana)["sharing"]["groups"] == [groups["players"]]
    # One's own to delete (the DM: any)
    assert client.delete(f"/api/sagas/{saga_id}/bookmarks/{mark['id']}", headers=bea).status_code == 403
    assert client.delete(f"/api/sagas/{saga_id}/bookmarks/{mark['id']}", headers=ana).status_code == 204
    assert client.delete(f"/api/sagas/{saga_id}/bookmarks/{region['id']}", headers=dm).status_code == 204
    assert api.ok("GET", url, ana)["bookmarks"] == []
