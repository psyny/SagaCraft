"""SagaCraft API entry point: uvicorn main:app (PYTHONPATH=backend/sagacraft)."""
import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from api import access, bookmarks, characters, displays, efx, live, locations, lore, packs, resources, saga_templates, spellbooks, stages, tokens, ws
from db.session import SessionLocal
from domain.ruleset import load_rulesets
from infrastructure.config.settings import settings
from services.realtime import RequestOrigin
from services import cleanup
from services.access import bootstrap_root_admin
from services.errors import ServiceError

logging.basicConfig(level=logging.INFO)


def _cleanup_if_due() -> None:
    with SessionLocal() as db:
        cleanup.run_if_due(db)


async def _daily_cleanup() -> None:
    """The storage cleanup (plan 95): checked a minute after start, then every hour; it runs once a day."""
    await asyncio.sleep(60)
    while True:
        try:
            await asyncio.to_thread(_cleanup_if_due)
        except Exception:  # noqa: BLE001 - the API keeps running; the next check tries again
            logging.getLogger("sagacraft.cleanup").exception("Storage cleanup failed")
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_rulesets()
    if settings.is_production and settings.jwt_secret_key == "dev-secret-change-me-in-production-0123456789":
        raise RuntimeError("Set JWT_SECRET_KEY in production")
    with SessionLocal() as db:
        bootstrap_root_admin(db, settings.root_admin_login, settings.root_admin_password)
    daily = asyncio.create_task(_daily_cleanup()) if settings.cleanup_automatic else None
    yield
    if daily is not None:
        daily.cancel()
        with suppress(asyncio.CancelledError):
            await daily


app = FastAPI(title="SagaCraft API", version="0.1.0", lifespan=lifespan)

class JsonGZip(GZipMiddleware):
    """Compresses the API's JSON (Stages, templates, lists: several times smaller); pictures are compressed already."""

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith(("/api/files/", "/api/maps/")):
            await self.app(scope, receive, send)
            return
        await super().__call__(scope, receive, send)


app.add_middleware(JsonGZip, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=86400,  # the browser asks once per route whether it may call it, not every ten minutes
)
app.add_middleware(RequestOrigin)


@app.exception_handler(ServiceError)
async def service_error_handler(_request: Request, exc: ServiceError):
    return JSONResponse(status_code=exc.status, content={"detail": exc.message})


@app.get("/health")
def health():
    return {"status": "ok"}


app.include_router(access.router)
app.include_router(resources.router)
app.include_router(characters.router)
app.include_router(displays.router)
app.include_router(locations.router)
app.include_router(efx.router)
app.include_router(lore.router)
app.include_router(bookmarks.router)
app.include_router(saga_templates.router)
app.include_router(packs.router)
app.include_router(spellbooks.router)
app.include_router(stages.router)
app.include_router(tokens.router)
app.include_router(ws.router)
app.include_router(live.router)
