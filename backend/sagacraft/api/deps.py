from fastapi import Depends, Header
from sqlalchemy.orm import Session

from db.session import get_db
from models import SagaMember, User
from services.access import get_member
from services.errors import Unauthorized
from services.security import decode_token


def user_from_token(db: Session, token: str | None) -> User:
    user_id = decode_token(token or "")
    user = db.get(User, user_id) if user_id else None
    if user is None or not user.is_active:
        raise Unauthorized("Please sign in")
    return user


def current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> User:
    token = authorization[7:] if authorization and authorization.lower().startswith("bearer ") else None
    return user_from_token(db, token)


def current_member(saga_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> SagaMember:
    return get_member(db, saga_id, user)


# -- plan 75: where a request comes from, for the undo stacks -----------------------------------------------------------

from dataclasses import dataclass  # noqa: E402

from fastapi import Request  # noqa: E402


@dataclass
class StageContext:
    """A request made from a Stage (the browser's `X-SagaCraft-Stage: <stage id>:<play|build>`): its changes are steps
    of that Stage's Play or Build stack."""
    stage_id: int
    stack: str


def stage_context(request: Request, member: SagaMember = Depends(current_member), db: Session = Depends(get_db)) -> StageContext | None:
    from models import Saga, Stage

    raw = request.headers.get("x-sagacraft-stage") or ""
    stage_id, _, stack = raw.partition(":")
    if not stage_id.isdigit() or stack not in ("play", "build"):
        return None
    stage = db.get(Stage, int(stage_id))
    if stage is None or stage.saga_id != member.saga_id:
        return None
    if member.role != "admin":  # players' and viewers' changes count on the live Stage, in Play
        saga = db.get(Saga, member.saga_id)
        if saga is None or saga.live_stage_id != stage.id:
            return None
        stack = "play"
    return StageContext(stage.id, stack)


def stage_step(db: Session, member: SagaMember, context: StageContext | None, label: str | None = None, *, on: bool = True):
    """Record what runs inside as one step of the Stage's stack it came from (none: nothing is recorded)."""
    from services.undo import recording

    if context is None or not on:
        return recording(db, member, None, None, None)
    return recording(db, member, "stage", context.stage_id, context.stack, label)
