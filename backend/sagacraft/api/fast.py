"""Big answers (a Stage's view) written straight to JSON.

A route that returns a dict has FastAPI walk it value by value first (`jsonable_encoder`): on a Stage's view that was
a third of the whole answer's time. Views are plain data already, so they go to the JSON writer as they are; anything
it doesn't know (a date) still goes through FastAPI's encoder.
"""
import json

from fastapi.encoders import jsonable_encoder
from fastapi.responses import Response


def fast_json(data) -> Response:
    body = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"), default=jsonable_encoder)
    return Response(body.encode("utf-8"), media_type="application/json")
