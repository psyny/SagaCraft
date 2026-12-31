"""An account's spellbooks (plan 122): the home page's Spellbook tool keeps each one here. What a spellbook holds is
the spellbook page's own (`services/spellbook_page.py`): text values by key, never read by the server."""
from __future__ import annotations

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from models import Spellbook, User, utcnow
from services.errors import BadRequest, NotFound

MAX_BOOKS, MAX_DATA, MAX_KEYS = 40, 400_000, 200
DECLARATION = "I own the books whose spells I use here, and use them for my own table."


def _name(raw) -> str:
    name = " ".join(str(raw or "").split())[:80]
    if not name:
        raise BadRequest("A spellbook needs a name")
    return name


def _data(raw) -> dict:
    """What the page keeps: text by key (its own format), within a size."""
    if not isinstance(raw, dict) or len(raw) > MAX_KEYS or any(not isinstance(k, str) or not isinstance(v, str) for k, v in raw.items()):
        raise BadRequest("A spellbook's data is text by key")
    if len(json.dumps(raw)) > MAX_DATA:
        raise BadRequest("This spellbook is too big to keep")
    return dict(raw)


def _character(data: dict) -> str:
    """The character's name in the page's sheet, for the list."""
    try:
        return str(json.loads(data.get("espellbook_sheet") or "{}").get("name") or "")[:80]
    except (ValueError, AttributeError):
        return ""


def _row(book: Spellbook, whole: bool = False) -> dict:
    out = {"id": book.id, "name": book.name, "character": _character(book.data or {}), "updated_at": book.updated_at.isoformat()}
    if whole:
        out["data"] = book.data or {}
    return out


def _mine(db: Session, user: User, book_id: int) -> Spellbook:
    book = db.get(Spellbook, book_id)
    if book is None or book.user_id != user.id:
        raise NotFound("Spellbook not found")
    return book


def list_books(db: Session, user: User) -> list[dict]:
    rows = db.scalars(select(Spellbook).where(Spellbook.user_id == user.id).order_by(Spellbook.updated_at.desc(), Spellbook.id.desc())).all()
    return [_row(b) for b in rows]


def create(db: Session, user: User, name, declared, copy_of=None) -> dict:
    if declared is not True:
        raise BadRequest("Declare that you own the books first")
    count = len(db.scalars(select(Spellbook.id).where(Spellbook.user_id == user.id)).all())
    if count >= MAX_BOOKS:
        raise BadRequest(f"At most {MAX_BOOKS} spellbooks")
    data = dict(_mine(db, user, copy_of).data or {}) if isinstance(copy_of, int) and not isinstance(copy_of, bool) else {}
    book = Spellbook(user_id=user.id, name=_name(name), data=data)
    db.add(book)
    db.commit()
    return _row(book, whole=True)


def get(db: Session, user: User, book_id: int) -> dict:
    return _row(_mine(db, user, book_id), whole=True)


def update(db: Session, user: User, book_id: int, name=None, data=None) -> dict:
    book = _mine(db, user, book_id)
    if name is not None:
        book.name = _name(name)
    if data is not None:
        book.data = _data(data)
    book.updated_at = utcnow()
    db.commit()
    return _row(book)


def delete(db: Session, user: User, book_id: int) -> None:
    db.delete(_mine(db, user, book_id))
    db.commit()
