"""A copy of a JSON document (a Saga template, a part of one) that nothing shares with the original.

`copy.deepcopy` walks a document value by value in Python: on a Saga template (hundreds of KB) each copy took over a
tenth of a second, and an edit made several. Templates are plain JSON, which the JSON writer and reader copy tens of
times faster; anything that isn't plain JSON still goes through deepcopy.
"""
import copy
import json
from typing import Any


def clone(value: Any) -> Any:
    try:
        return json.loads(json.dumps(value, allow_nan=False))
    except (TypeError, ValueError):
        return copy.deepcopy(value)
