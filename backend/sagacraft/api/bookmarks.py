"""Bookmarks in documents (plan 88): a member's marks on a document's passages and picture regions, and who sees them."""
from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from api.deps import current_member
from db.session import get_db
from models import SagaMember
from services import bookmarks as svc

router = APIRouter(prefix="/api/sagas/{saga_id}")


@router.get("/resources/{document_id}/bookmarks")
def list_bookmarks(document_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{bookmarks: those this member sees, sharing: who sees theirs}"""
    return svc.list_bookmarks(db, member, document_id)


@router.post("/resources/{document_id}/bookmarks")
def add_bookmark(document_id: int, body: dict = Body(...), member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{page_id, kind: text | region, anchor: {quote, prefix, suffix} | {x, y, w, h}, note?}"""
    return svc.add_bookmark(db, member, document_id, body or {})


@router.put("/resources/{document_id}/bookmarks/sharing")
def share_bookmarks(document_id: int, body: dict = Body(...), member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    """{visibility: {groups, members}}: who sees this member's bookmarks on it (the DM always does)."""
    return {"sharing": svc.share_bookmarks(db, member, document_id, (body or {}).get("visibility"))}


@router.delete("/bookmarks/{bookmark_id}", status_code=204)
def delete_bookmark(bookmark_id: int, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)):
    svc.delete_bookmark(db, member, bookmark_id)
