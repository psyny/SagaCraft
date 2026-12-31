"""Packs (plan 121, domain/packs.py): a pack's entries, for any signed-in account. A pack never changes for a
version: browsers keep it (the page asks for `?v=<version>`)."""
from fastapi import APIRouter, Depends, Response

from api.deps import current_user
from api.fast import fast_json
from domain import packs
from models import User
from services.errors import NotFound

router = APIRouter(prefix="/api/packs", tags=["packs"])
YEAR = 365 * 24 * 3600


@router.get("")
def list_packs(_: User = Depends(current_user)):
    return [{"key": p["key"], "name": p["name"], "version": p["version"], "description": p["description"],
             "modules": p["modules"], "count": len(p["entries"])} for p in packs.all_packs().values()]


@router.get("/{key}")
def get_pack(key: str, v: str | None = None, _: User = Depends(current_user)) -> Response:
    pack = packs.get(key)
    if pack is None:
        raise NotFound("Pack not found")
    response = fast_json(pack)
    if v == pack["version"]:  # asked by version: it never changes
        response.headers["Cache-Control"] = f"private, max-age={YEAR}, immutable"
    return response
