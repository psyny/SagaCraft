"""A Saga template's pictures (plan 110): archetypes' and guidance themes', kept as the Saga's uploads.

- A Saga's template names each picture by its upload (`{"file_id"}`): `refuse_foreign` keeps them the Saga's own,
  `with_urls` hands the ruleset out with a signed URL beside each (any member reads the template's pictures).
- A template file carries them in its art part (domain/template_art.py): `embed` writes it on export, `settle` makes
  the pictures a document names the Saga's uploads on import (and for a new Saga), each through the checks an upload
  passes (services/uploads.py: a real picture of an allowed format, within the limits of character pictures).
"""
import base64
import binascii
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain import template_art as art
from models import Saga, StoredFile
from services.errors import BadRequest
from services.security import signed_file_url

CATEGORY = "character"  # the upload limits a template's pictures follow


def _own(db: Session, saga_id: int, ids: list[int]) -> set[int]:
    """Which of these uploads are the Saga's."""
    if not ids:
        return set()
    return set(db.scalars(select(StoredFile.id).where(StoredFile.saga_id == saga_id, StoredFile.id.in_(ids))).all())


def refuse_foreign(db: Session, saga_id: int, doc: dict) -> None:
    """Every picture the document names is one of this Saga's uploads."""
    ids = art.file_ids(doc)
    if set(ids) - _own(db, saga_id, ids):
        raise BadRequest("A picture isn't one of this Saga's uploads")


def numbers(db: Session, saga_id: int, doc: dict) -> dict[str, int]:
    """The pictures the document shows: how many, and their size in bytes (what the art part of an export holds)."""
    ids = art.file_ids(doc)
    sizes = list(db.scalars(select(StoredFile.size).where(StoredFile.saga_id == saga_id, StoredFile.id.in_(ids))).all()) if ids else []
    return {"count": len(sizes), "bytes": sum(int(size or 0) for size in sizes)}


def with_urls(data: dict) -> dict:
    """A ruleset as sent to a member (`Ruleset.to_dict()`), each picture with its signed URL. The ruleset itself is
    shared between requests: what changes is copied."""
    def shown(item: dict) -> dict:
        file_id = art.file_id(item.get("picture"))
        return item if file_id is None else {**item, "picture": {"file_id": file_id, "url": signed_file_url(file_id)}}

    out = {**data, "archetypes": [shown(a) for a in data.get("archetypes") or []]}
    guidance = data.get("guidance")
    if isinstance(guidance, dict):
        out["guidance"] = {**guidance, "themes": [shown(t) for t in guidance.get("themes") or []]}
    return out


# -- export ---------------------------------------------------------------------------------------------------------


def embed(db: Session, saga: Saga, doc: dict) -> dict:
    """The document as a file carries it: its pictures in an art part (`doc["art"]`), each named by a key (the first
    thing that shows it gives the key). In place. A picture that is gone is left out."""
    ids = art.file_ids(doc)
    files = {f.id: f for f in db.scalars(select(StoredFile).where(StoredFile.saga_id == saga.id, StoredFile.id.in_(ids))).all()} if ids else {}
    keys: dict[int, str] = {}
    pictures: dict[str, dict] = {}
    for kind, item in art.holders(doc):
        file_id = art.file_id(item.get("picture"))
        if file_id is None:
            item.pop("picture", None)
            continue
        file = files.get(file_id)
        if file is None:
            del item["picture"]
            continue
        if file_id not in keys:
            base = str(item.get("key") or "picture")[:70]
            base = base if kind == "archetype" else f"theme_{base}"
            key, n = base, 2
            while key in pictures:
                key, n = f"{base}_{n}", n + 1
            keys[file_id] = key
            pictures[key] = {"type": file.content_type, "data": base64.b64encode(file.data).decode("ascii")}
        item["picture"] = {"art": keys[file_id]}
    if pictures:
        doc["art"] = {"pictures": pictures}
        reason = art.problem(doc["art"])
        if reason:
            raise BadRequest(f"{reason}. Export without the pictures, or with fewer.")
    return doc


# -- import ---------------------------------------------------------------------------------------------------------


def _read(db: Session, entry: Any) -> tuple[bytes, str, int, int]:
    """An art picture's bytes, checked as an upload is: (data, content type, width, height). Raises BadRequest."""
    from services.uploads import get_limits, inspect_image

    data = entry.get("data") if isinstance(entry, dict) else None
    if not isinstance(data, str) or not data:
        raise BadRequest("It has no data")
    try:
        raw = base64.b64decode(data, validate=True)
    except (binascii.Error, ValueError):
        raise BadRequest("Its data isn't base64") from None
    limit = get_limits(db)["categories"][CATEGORY]
    if len(raw) > int(limit["max_mb"] * 1024 * 1024):
        raise BadRequest(f"Over {limit['max_mb']} MB")
    content_type, width, height = inspect_image(raw)
    if max(width, height) > limit["max_px"]:
        raise BadRequest(f"Over {limit['max_px']} px on its longest side")
    return raw, content_type, width, height


def _same(db: Session, saga: Saga, data: bytes, known: dict[int, int]) -> int | None:
    """One of the Saga's template pictures with these very bytes (`known`: their sizes by id)."""
    for file_id, size in known.items():
        if size == len(data):
            file = db.get(StoredFile, file_id)
            if file is not None and file.data == data:
                return file_id
    return None


def settle(db: Session, saga: Saga, doc: dict, pictures: Any, member_id: int | None = None) -> dict:
    """A document about to be the Saga's template, with a file's art part (`pictures`: its `art`, or None): every
    picture it names in the file becomes an upload of the Saga (one already among the Saga's template pictures is
    used again), and the document names the upload. Only the pictures named are made. A picture that is missing,
    broken or over the limits is left out and reported; an upload that isn't the Saga's is left out too. In place.
    Returns {"pictures": how many were made, "skipped": [{"key", "reason"}]}."""
    report: dict[str, Any] = {"pictures": 0, "skipped": []}
    wanted = art.art_keys(doc)
    entries = art.pictures_of(pictures)
    made: dict[str, int] = {}
    if wanted:
        mine = art.file_ids(saga.template) if isinstance(saga.template, dict) else []
        known = {file_id: size for file_id, size in db.execute(
            select(StoredFile.id, StoredFile.size).where(StoredFile.saga_id == saga.id, StoredFile.id.in_(mine)))} if mine else {}
        for key in wanted:
            if key not in entries:
                report["skipped"].append({"key": key, "reason": "Not in the file's art part"})
                continue
            try:
                data, content_type, width, height = _read(db, entries[key])
            except BadRequest as exc:
                report["skipped"].append({"key": key, "reason": str(exc)})
                continue
            same = _same(db, saga, data, known)
            if same is not None:
                made[key] = same
                continue
            file = StoredFile(saga_id=saga.id, category=CATEGORY, content_type=content_type, size=len(data), width=width,
                              height=height, data=data, created_by_member_id=member_id)
            db.add(file)
            db.flush()
            made[key] = file.id
            known[file.id] = len(data)
            report["pictures"] += 1
    for _, item in art.holders(doc):
        key = art.art_key(item.get("picture"))
        if key is not None and key in made:
            item["picture"] = {"file_id": made[key]}
    art.strip(doc)  # what named a picture that wasn't made
    ids = art.file_ids(doc)
    own = _own(db, saga.id, ids)
    for _, item in art.holders(doc):
        file_id = art.file_id(item.get("picture"))
        if file_id is not None and file_id not in own:
            del item["picture"]
    return report
