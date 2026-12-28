"""What a Stage's answer costs: the same number of database reads whatever the number of creatures, and views
written straight to JSON (api/fast.py)."""
import re

from tests.test_encounters import _encounter
from tests.test_takes import _add


def _statements(response) -> int:
    return int(re.search(r'desc="(\d+) statements"', response.headers["server-timing"]).group(1))


def test_a_command_reads_the_same_whatever_the_number_of_creatures(api, client, root):
    saga_id, dm, ana, thorin, goblin, party, ambush, stage_id, set_id = _encounter(api, root)
    url = f"/api/sagas/{saga_id}/sets/{set_id}/command"
    switch = {"name": "highlight", "args": {"actor_id": None}}

    def npcs(count, start):
        ids = [api.ok("POST", f"/api/sagas/{saga_id}/resources", dm, json={
            "kind": "character", "type": "npc", "attributes": {"name": f"N{start + i}"}})["id"] for i in range(count)]
        _add(api, saga_id, dm, set_id, resource_ids=ids, hidden=False)

    npcs(2, 0)
    few = client.post(url, headers=dm, json=switch)
    assert few.status_code == 200
    npcs(10, 2)
    many = client.post(url, headers=dm, json=switch)
    assert many.status_code == 200 and len(many.json()["sets"][0]["content"]["cards"]) >= 12
    assert _statements(many) == _statements(few)
    assert many.headers["content-type"].startswith("application/json")
