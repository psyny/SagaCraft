"""Storage cleanup (plan 95): deleted data and unused pictures leave the database after the days system admins set.

SagaCraft deletes things at once. What lingers is the undo history (each step keeps the rows it changed or deleted, so
undo can bring them back) and uploaded pictures nothing uses anymore (a replaced portrait, a deleted character's
pictures, an upload never saved). A cleanup, once a day by itself (`main.py`) or from System → Storage:

1. deletes the undo steps older than `data_days` (a step's age: since it was done, or undone if it waits in Redo);
2. finds the pictures in use (`domain/cleanup.pictures_in` over every JSON column of every table) and marks the others
   (`files.unused_since`), unmarking any that is used again;
3. deletes the pictures marked more than `picture_days` ago, with their smaller copies.

Postgres reuses the freed space for new data; it doesn't hand it back to the disk (that takes a VACUUM FULL).
"""
import logging
import threading
from datetime import datetime, timedelta, timezone
from typing import Any, Iterable

from sqlalchemy import JSON, Text, cast, delete, func, select, text, update
from sqlalchemy.orm import Session

from db.base import Base
from domain import cleanup as rules
from domain import permissions as perms
from models import FileVariant, StoredFile, SystemSetting, UndoStep, User, utcnow
from services.access import require_permission, system_permissions
from services.errors import BadRequest, Forbidden

SETTINGS_KEY = "cleanup"
LAST_RUN_KEY = "cleanup_last_run"
EVERY = timedelta(days=1)  # the automatic cleanup's interval
_PG_LOCK = 950001  # Postgres advisory lock: one cleanup at a time, whatever runs it
_lock = threading.Lock()
_CHUNK = 500
log = logging.getLogger("sagacraft.cleanup")


def get_settings(db: Session) -> dict:
    row = db.get(SystemSetting, SETTINGS_KEY)
    return rules.settings_of(row.value if row else None)


def _save(db: Session, key: str, value: dict, user: User | None) -> None:
    row = db.get(SystemSetting, key)
    if row is None:
        row = SystemSetting(key=key, value={})
        db.add(row)
    row.value = value
    row.updated_by_user_id = user.id if user else None


def _chunks(ids: list[int]) -> Iterable[list[int]]:
    for start in range(0, len(ids), _CHUNK):
        yield ids[start:start + _CHUNK]


def _aware(value: datetime | None) -> datetime | None:
    """SQLite gives dates back without their time zone (always UTC here)."""
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


# -- what's in use ------------------------------------------------------------------------------------------------


def pictures_in_use(db: Session) -> set[int]:
    """The ids of the pictures any saved data names: every JSON column of every table, whatever its table (new tables
    and columns are read too), undo steps' kept rows included."""
    used: set[int] = set()
    for table in Base.metadata.sorted_tables:
        columns = [c for c in table.columns if isinstance(c.type, JSON)]
        if not columns:
            continue
        for row in db.execute(select(*columns).execution_options(yield_per=200)):
            for value in row:
                if value is not None:
                    rules.pictures_in(value, used)
    return used


def _variant_sizes(db: Session) -> dict[int, int]:
    return {file_id: int(size or 0) for file_id, size in
            db.execute(select(FileVariant.file_id, func.sum(FileVariant.size)).group_by(FileVariant.file_id))}


def _old_steps(cutoff: datetime):
    return func.coalesce(UndoStep.undone_at, UndoStep.created_at) < cutoff


def _steps_size():
    # Characters of the steps' JSON: close enough to their bytes for a storage overview
    return func.coalesce(func.sum(func.length(cast(UndoStep.changes, Text))), 0)


# -- the overview (System → Storage) ------------------------------------------------------------------------------


def overview(db: Session, user: User) -> dict:
    """Where the space goes and what the next cleanup deletes: any system admin."""
    if not system_permissions(user):
        raise Forbidden("Only system admins can see this")
    days = get_settings(db)
    now = utcnow()
    used = pictures_in_use(db)
    variants = _variant_sizes(db)
    picture_cutoff = now - timedelta(days=days["picture_days"])
    pictures = {"count": 0, "bytes": 0, "unused_count": 0, "unused_bytes": 0, "due_count": 0, "due_bytes": 0}
    for file_id, size, since in db.execute(select(StoredFile.id, StoredFile.size, StoredFile.unused_since)):
        size = int(size or 0) + variants.get(file_id, 0)
        pictures["count"] += 1
        pictures["bytes"] += size
        if file_id in used:
            continue
        pictures["unused_count"] += 1
        pictures["unused_bytes"] += size
        if since is not None and _aware(since) < picture_cutoff:
            pictures["due_count"] += 1
            pictures["due_bytes"] += size
    steps, steps_size = db.execute(select(func.count(), _steps_size()).select_from(UndoStep)).one()
    due, due_size = db.execute(select(func.count(), _steps_size()).where(_old_steps(now - timedelta(days=days["data_days"])))).one()
    database = None
    if db.get_bind().dialect.name == "postgresql":
        database = int(db.scalar(text("select pg_database_size(current_database())")) or 0)
    last = db.get(SystemSetting, LAST_RUN_KEY)
    return {
        "settings": days, "defaults": dict(rules.DEFAULTS), "limits": {"min": rules.DAYS[0], "max": rules.DAYS[1]},
        "can_edit": perms.SYSTEM_SETTINGS_MANAGE in system_permissions(user),
        "database_bytes": database, "pictures": pictures,
        "undo": {"count": int(steps or 0), "bytes": int(steps_size or 0), "due_count": int(due or 0), "due_bytes": int(due_size or 0)},
        "last_run": last.value if last else None,
    }


def update_settings(db: Session, user: User, changes: Any) -> dict:
    require_permission(user, perms.SYSTEM_SETTINGS_MANAGE)
    try:
        cleaned = rules.clean_settings(changes, get_settings(db))
    except rules.CleanupError as exc:
        raise BadRequest(str(exc)) from None
    _save(db, SETTINGS_KEY, cleaned, user)
    db.commit()
    return overview(db, user)


# -- the cleanup --------------------------------------------------------------------------------------------------


def run(db: Session, user: User | None = None) -> dict:
    """One cleanup (see the module's doc). `user`: who asked (None: the daily one). One at a time."""
    if not _lock.acquire(blocking=False):
        raise BadRequest("A cleanup is running: try again in a moment")
    try:
        if db.get_bind().dialect.name == "postgresql" and not db.scalar(text("select pg_try_advisory_xact_lock(:key)"), {"key": _PG_LOCK}):
            raise BadRequest("A cleanup is running: try again in a moment")
        days = get_settings(db)
        now = utcnow()
        # 1. The undo history past its days
        old = _old_steps(now - timedelta(days=days["data_days"]))
        steps, steps_size = db.execute(select(func.count(), _steps_size()).where(old)).one()
        db.execute(delete(UndoStep).where(old).execution_options(synchronize_session=False))
        db.expire_all()
        # 2. Pictures: what's in use now (the steps just deleted no longer keep theirs)
        used = pictures_in_use(db)
        files = db.execute(select(StoredFile.id, StoredFile.unused_since)).all()
        unmark = [file_id for file_id, since in files if file_id in used and since is not None]
        mark = [file_id for file_id, since in files if file_id not in used and since is None]
        cutoff = now - timedelta(days=days["picture_days"])
        due = [file_id for file_id, since in files if file_id not in used and since is not None and _aware(since) < cutoff]
        for chunk in _chunks(unmark):
            db.execute(update(StoredFile).where(StoredFile.id.in_(chunk)).values(unused_since=None)
                       .execution_options(synchronize_session=False))
        for chunk in _chunks(mark):
            db.execute(update(StoredFile).where(StoredFile.id.in_(chunk)).values(unused_since=now)
                       .execution_options(synchronize_session=False))
        # 3. The pictures unused past their days, with their smaller copies
        variants = _variant_sizes(db)
        freed = 0
        for chunk in _chunks(due):
            freed += int(db.scalar(select(func.coalesce(func.sum(StoredFile.size), 0)).where(StoredFile.id.in_(chunk))) or 0)
            freed += sum(variants.get(file_id, 0) for file_id in chunk)
            db.execute(delete(FileVariant).where(FileVariant.file_id.in_(chunk)).execution_options(synchronize_session=False))
            db.execute(delete(StoredFile).where(StoredFile.id.in_(chunk)).execution_options(synchronize_session=False))
        result = {"at": now.isoformat(), "by": user.login if user else None,
                  "undo_steps": int(steps or 0), "undo_bytes": int(steps_size or 0),
                  "pictures_deleted": len(due), "pictures_bytes": freed, "pictures_marked": len(mark)}
        _save(db, LAST_RUN_KEY, result, user)
        db.commit()
        log.info("Storage cleanup: %s", result)
        return result
    except BaseException:
        db.rollback()
        raise
    finally:
        _lock.release()


def run_now(db: Session, user: User) -> dict:
    """System → Storage's Clean up now (`system_settings.manage`)."""
    require_permission(user, perms.SYSTEM_SETTINGS_MANAGE)
    result = run(db, user)
    return {"result": result, "overview": overview(db, user)}


def run_if_due(db: Session) -> dict | None:
    """The automatic cleanup: when the last one (automatic or not) was a day ago or more, or never ran."""
    last = db.get(SystemSetting, LAST_RUN_KEY)
    try:
        at = datetime.fromisoformat((last.value or {}).get("at")) if last else None
    except (TypeError, ValueError):
        at = None
    if at is not None and utcnow() - _aware(at) < EVERY:
        return None
    try:
        return run(db)
    except BadRequest:  # another one is running
        return None
