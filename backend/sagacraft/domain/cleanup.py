"""Storage cleanup (plan 95): its settings, and which uploaded pictures a piece of saved data uses.

Pure. The service (`services/cleanup.py`) runs `pictures_in` over every JSON column of the database: a picture that
none of them names is unused. A new place that keeps a picture must name it the way `pictures_in` reads (a key
`file_id`, or ending in `_file_id`), or the cleanup deletes it.
"""
from typing import Any

from domain import efx

# Days kept: the undo history (the only place deleted things live on) and pictures nothing uses anymore
DEFAULTS = {"data_days": 30, "picture_days": 14}
DAYS = (1, 3650)
LABELS = {"data_days": "Undo history", "picture_days": "Unused pictures"}


class CleanupError(ValueError):
    pass


def settings_of(saved: Any) -> dict:
    """The saved settings over the defaults (a missing or broken one at its default)."""
    out = dict(DEFAULTS)
    if isinstance(saved, dict):
        for key in DEFAULTS:
            value = saved.get(key)
            if isinstance(value, int) and not isinstance(value, bool) and DAYS[0] <= value <= DAYS[1]:
                out[key] = value
    return out


def clean_settings(changes: Any, current: dict) -> dict:
    """`current` with `changes` checked and applied: whole numbers of days within DAYS."""
    if not isinstance(changes, dict) or not set(changes) <= set(DEFAULTS):
        raise CleanupError("Unknown cleanup settings")
    out = settings_of(current)
    for key, value in changes.items():
        if isinstance(value, bool) or not isinstance(value, int) or not DAYS[0] <= value <= DAYS[1]:
            raise CleanupError(f"{LABELS[key]}: a whole number of days, from {DAYS[0]} to {DAYS[1]}")
        out[key] = value
    return out


def _picture_id(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.isdigit():
        return int(value)
    return None


def _image_params(kind: Any) -> list[str]:
    spec = efx.EFFECTS.get(kind) if isinstance(kind, str) else None
    return [p["key"] for p in (spec or {}).get("params", []) if p.get("type") == "image"]


def pictures_in(value: Any, found: set[int] | None = None) -> set[int]:
    """Every uploaded picture `value` (a JSON column's value) names, added to `found`: under any key `file_id` or
    ending in `_file_id` (portraits, galleries, picture pages, map pictures and tokens, Desktop pieces, the rows undo
    steps keep), and in EFX effects' picture settings (`efx.EFFECTS`, type image). Conservative: keeping a picture
    nothing uses costs a little space, deleting one in use would lose it."""
    found = set() if found is None else found
    stack = [value]
    while stack:
        item = stack.pop()
        if isinstance(item, dict):
            for key, child in item.items():
                if isinstance(key, str) and (key == "file_id" or key.endswith("_file_id")):
                    picture = _picture_id(child)
                    if picture is not None:
                        found.add(picture)
                if isinstance(child, (dict, list)):
                    stack.append(child)
            params = item.get("params")
            if isinstance(params, dict):
                for key in _image_params(item.get("kind")):
                    picture = _picture_id(params.get(key))
                    if picture is not None:
                        found.add(picture)
        elif isinstance(item, list):
            stack.extend(child for child in item if isinstance(child, (dict, list)))
    return found
