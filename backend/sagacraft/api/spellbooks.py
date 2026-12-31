"""The Spellbook tool (plan 122): an account's spellbooks, and the spellbook's page (services/spellbook_page.py).
The whole page holds the spells' text: signed-in accounts only. The sigil player holds only the sigil art and is
what the live link's screen shows too: no sign-in."""
from fastapi import APIRouter, Body, Depends, Response
from sqlalchemy.orm import Session

from api.deps import current_user
from db.session import get_db
from models import User
from services import spellbook_page, spellbooks

router = APIRouter(prefix="/api/spellbooks", tags=["spellbooks"])
YEAR = 365 * 24 * 3600


def _page(kind: str, v: str | None, scope: str) -> Response:
    html, version = spellbook_page.page(kind)
    response = Response(content=html, media_type="text/html; charset=utf-8")
    # Asked by version, it never changes; else the browser asks again each time
    response.headers["Cache-Control"] = f"{scope}, max-age={YEAR}, immutable" if v == version else "no-cache"
    response.headers["ETag"] = f'"{version}"'
    return response


@router.get("")
def list_spellbooks(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return {"spellbooks": spellbooks.list_books(db, user), "page": spellbook_page.page("book")[1],
            "declaration": spellbooks.DECLARATION}


@router.post("")
def create_spellbook(body: dict = Body(default={}), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return spellbooks.create(db, user, body.get("name"), body.get("declared"), body.get("copy_of"))


@router.get("/versions")
def page_versions():
    """The sigil player's version, for whoever shows a sigil (no sign-in: the live link's screen too)."""
    return {"sigil": spellbook_page.page("sigil")[1]}


@router.get("/symbols")
def sigil_symbols(response: Response):
    """What the symbols of a sigil mean (no sign-in, as the sigil player: no spell is named)."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    return spellbook_page.symbols()


@router.get("/page")
def book_page(v: str | None = None, _: User = Depends(current_user)) -> Response:
    return _page("book", v, "private")


@router.get("/sigil")
def sigil_page(v: str | None = None) -> Response:
    return _page("sigil", v, "public")


@router.get("/{book_id}")
def get_spellbook(book_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return spellbooks.get(db, user, book_id)


@router.put("/{book_id}")
def update_spellbook(book_id: int, body: dict = Body(default={}), user: User = Depends(current_user), db: Session = Depends(get_db)):
    return spellbooks.update(db, user, book_id, body.get("name"), body.get("data"))


@router.delete("/{book_id}", status_code=204)
def delete_spellbook(book_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    spellbooks.delete(db, user, book_id)
