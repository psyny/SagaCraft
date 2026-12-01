"""Bookmarks in documents (plan 88): every member who writes (players and the DM; viewers only read) marks parts of
the documents they see: a passage of a text page (`text`: the passage quoted, with a few characters before and after
it, so it's found again after edits) or a region of a picture page (`region`: x, y, w, h, 0..1 of the picture), with a
one-line note. A member's bookmarks on a document are seen by them, the DM, and whoever they share them with (per
document: member groups, members); never by someone who doesn't see the document.
"""
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from domain.visibility import can_see
from models import DocumentBookmark, DocumentBookmarkShare, Resource, SagaMember
from services.access import check_visibility, member_name, viewer_for
from services.errors import BadRequest, Forbidden, NotFound

MAX_PER_MEMBER = 300
QUOTE_LENGTH, CONTEXT_LENGTH, NOTE_LENGTH = 2000, 40, 200
NOBODY = {"groups": [], "members": []}


def _document(db: Session, member: SagaMember, document_id: int) -> Resource:
    from services.resources import can_see_resource, ruleset_for

    document = db.get(Resource, document_id)
    if document is None or document.saga_id != member.saga_id or document.kind != "document" \
            or not can_see_resource(viewer_for(db, member), ruleset_for(db, member.saga_id), document):
        raise NotFound("Document not found")
    return document


def _shares(db: Session, document_id: int) -> dict[int, dict]:
    return {s.member_id: s.visibility or NOBODY for s in db.scalars(select(DocumentBookmarkShare)
                                                                  .where(DocumentBookmarkShare.document_id == document_id)).all()}


def _out(db: Session, mark: DocumentBookmark, mine: bool) -> dict:
    owner = db.get(SagaMember, mark.member_id)
    return {"id": mark.id, "page_id": mark.page_id, "kind": mark.kind, "anchor": mark.anchor, "note": mark.note or "",
            "member_id": mark.member_id, "member_name": member_name(owner) if owner else None,
            "color": owner.color if owner is not None else None, "mine": mine,
            "created_at": mark.created_at.isoformat() if mark.created_at else None}


def list_bookmarks(db: Session, member: SagaMember, document_id: int) -> dict:
    """The bookmarks this member sees on a document (theirs; others' they're shared with; the DM: all), and who sees
    theirs."""
    document = _document(db, member, document_id)
    viewer = viewer_for(db, member)
    shares = _shares(db, document.id)
    marks = db.scalars(select(DocumentBookmark).where(DocumentBookmark.document_id == document.id)
                       .order_by(DocumentBookmark.id)).all()
    seen = [m for m in marks if m.member_id == member.id or viewer.is_admin or can_see(viewer, shares.get(m.member_id, NOBODY))]
    return {"bookmarks": [_out(db, m, m.member_id == member.id) for m in seen], "sharing": shares.get(member.id, NOBODY)}


def _clean_anchor(kind: Any, raw: Any) -> dict:
    if not isinstance(raw, dict):
        raise BadRequest("A bookmark marks a passage {quote, prefix, suffix} or a region {x, y, w, h}")
    if kind == "text":
        quote = str(raw.get("quote") or "").strip()[:QUOTE_LENGTH]
        if not quote:
            raise BadRequest("Pick a passage to bookmark")
        return {"quote": quote, "prefix": str(raw.get("prefix") or "")[-CONTEXT_LENGTH:], "suffix": str(raw.get("suffix") or "")[:CONTEXT_LENGTH]}
    if kind == "region":
        try:
            x, y, w, h = (max(0.0, min(1.0, float(raw[k]))) for k in ("x", "y", "w", "h"))
        except (KeyError, TypeError, ValueError):
            raise BadRequest("A region is x, y, w, h (0 to 1)") from None
        if w < 0.005 or h < 0.005:
            raise BadRequest("Drag a region on the picture")
        return {"x": round(x, 4), "y": round(y, 4), "w": round(min(w, 1 - x), 4), "h": round(min(h, 1 - y), 4)}
    raise BadRequest("A bookmark is a text passage or a picture region")


def add_bookmark(db: Session, member: SagaMember, document_id: int, data: dict) -> dict:
    if member.role not in ("admin", "player"):
        raise Forbidden("Viewers only read")
    document = _document(db, member, document_id)
    page_id = str(data.get("page_id") or "")[:40]
    if not page_id:
        raise BadRequest("Which page?")
    kind = data.get("kind")
    anchor = _clean_anchor(kind, data.get("anchor"))
    count = len(db.scalars(select(DocumentBookmark.id).where(DocumentBookmark.member_id == member.id)).all())
    if count >= MAX_PER_MEMBER:
        raise BadRequest(f"At most {MAX_PER_MEMBER} bookmarks each")
    mark = DocumentBookmark(saga_id=member.saga_id, document_id=document.id, member_id=member.id, page_id=page_id,
                            kind=kind, anchor=anchor, note=" ".join(str(data.get("note") or "").split())[:NOTE_LENGTH])
    db.add(mark)
    db.commit()
    return _out(db, mark, True)


def delete_bookmark(db: Session, member: SagaMember, bookmark_id: int) -> None:
    """A member's own; the DM's: any."""
    mark = db.get(DocumentBookmark, bookmark_id)
    if mark is None or mark.saga_id != member.saga_id:
        raise NotFound("Bookmark not found")
    _document(db, member, mark.document_id)
    if mark.member_id != member.id and member.role != "admin":
        raise Forbidden("That bookmark isn't yours")
    db.delete(mark)
    db.commit()


def share_bookmarks(db: Session, member: SagaMember, document_id: int, visibility: Any) -> dict:
    """Who sees this member's bookmarks on this document (the DM always does)."""
    if member.role not in ("admin", "player"):
        raise Forbidden("Viewers only read")
    document = _document(db, member, document_id)
    clean = check_visibility(db, member.saga_id, visibility if isinstance(visibility, dict) else NOBODY)
    clean = {"groups": clean["groups"], "members": [m for m in clean["members"] if m != member.id]}
    share = db.scalars(select(DocumentBookmarkShare).where(DocumentBookmarkShare.document_id == document.id,
                                                          DocumentBookmarkShare.member_id == member.id)).first()
    if share is None:
        share = DocumentBookmarkShare(document_id=document.id, member_id=member.id, visibility=clean)
        db.add(share)
    else:
        share.visibility = clean
    db.commit()
    return clean
