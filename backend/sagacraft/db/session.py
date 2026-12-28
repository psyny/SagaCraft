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


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
