import contextvars
import time
from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from infrastructure.config.settings import settings

_url = settings.sqlalchemy_url
_is_sqlite = _url.startswith("sqlite")

engine = create_engine(
    _url,
    pool_pre_ping=not _is_sqlite,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
)

if _is_sqlite:
    @event.listens_for(engine, "connect")
    def _sqlite_fk(dbapi_connection, _record):  # pragma: no cover - sqlite only
        dbapi_connection.execute("PRAGMA foreign_keys=ON")

# What the request being answered (or the push being made) cost the database: how many statements, how long in all.
# A plain dict in a context variable: the threads a request's work runs in share it.
cost: contextvars.ContextVar[dict | None] = contextvars.ContextVar("sagacraft_db_cost", default=None)


@event.listens_for(engine, "before_cursor_execute")
def _statement_starts(conn, cursor, statement, parameters, context, executemany):
    if cost.get() is not None:
        context._sagacraft_started = time.perf_counter()


@event.listens_for(engine, "after_cursor_execute")
def _statement_ends(conn, cursor, statement, parameters, context, executemany):
    tally = cost.get()
    started = getattr(context, "_sagacraft_started", None)
    if tally is not None and started is not None:
        tally["statements"] += 1
        tally["seconds"] += time.perf_counter() - started


def new_cost() -> dict:
    return {"statements": 0, "seconds": 0.0}


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


# Plan 115: a session lives for one request (or one push). It keeps every row it read until it closes: SQLAlchemy
# holds them weakly, so a row nobody was holding any more (the Saga, the Stage, a Set: read by one helper after
# another) was read from the database again each time. Uploads' rows carry their bytes: those aren't kept.
@event.listens_for(SessionLocal, "loaded_as_persistent")
def _keep_loaded(session, instance):
    if type(instance).__name__ != "StoredFile":
        session.info.setdefault("kept", []).append(instance)


@event.listens_for(SessionLocal, "pending_to_persistent")
def _keep_added(session, instance):
    _keep_loaded(session, instance)


# A row that was read again came with its lists read again too (a Stage's Sets, a Set's actors), so code could add a
# child row on its own and find it in the parent's list afterwards. Kept rows give the same: once the session has
# written something, the lists they had loaded are read again when next asked for.
@event.listens_for(SessionLocal, "after_flush_postexec")
def _reread_lists(session, _context):
    from sqlalchemy import inspect

    for instance in session.info.get("kept", ()):
        state = inspect(instance)
        if not state.persistent:
            continue
        loaded = [r.key for r in state.mapper.relationships if r.key in state.dict]
        if loaded:
            session.expire(instance, loaded)


# Plan 115: what a request works out from the database more than once (who the viewer is, the default groups) is
# worked out once: `memo(db, key, classes, make)` keeps it until the session writes a row of one of `classes` (model
# names), runs a bulk statement, or rolls back.
def memo(db: Session, key, classes: tuple[str, ...], make):
    store = db.info.setdefault("memo", {})
    if key not in store:
        store[key] = (classes, make())
    return store[key][1]


@event.listens_for(SessionLocal, "after_flush")
def _forget_changed(session, _context):
    store = session.info.get("memo")
    if store:
        changed = {type(o).__name__ for o in (*session.new, *session.dirty, *session.deleted)}
        for key in [k for k, (classes, _) in store.items() if changed.intersection(classes)]:
            del store[key]


@event.listens_for(SessionLocal, "do_orm_execute")
def _forget_on_bulk(state):
    if (state.is_insert or state.is_update or state.is_delete) and state.session.info.get("memo"):
        state.session.info["memo"] = {}


@event.listens_for(SessionLocal, "after_rollback")
def _forget_on_rollback(session):
    session.info.pop("memo", None)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
