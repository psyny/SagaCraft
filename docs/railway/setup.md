# Deploying on Railway

Three services in one Railway project: Postgres, the API and the frontend. Same images as
`docker-compose.prod-local.yml`, so test there first (`make.bat prod-local`).

## 1. Postgres

Add a **PostgreSQL** database. Railway exposes `DATABASE_URL` (a `postgres://` URL is fine).

## 2. Backend API

- Source: this repo, **Root directory** `backend` (its `Dockerfile` is found by itself: Railway builds with a
  Dockerfile only when it's named exactly that, otherwise it falls back to Railpack, which can't start the API).
- Variables:

```
APP_ENV=production
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET_KEY=<long random string, 32+ characters>
CORS_ORIGINS=https://<your-frontend>.up.railway.app
RUN_MIGRATIONS_ON_STARTUP=true
ROOT_ADMIN_LOGIN=<your login>
ROOT_ADMIN_PASSWORD=<a strong password>
```

- Health check path: `/health`.
- The container waits for Postgres, runs `alembic upgrade head`, then starts uvicorn on `$PORT`.
- The API refuses to start in production with the default `JWT_SECRET_KEY`.
- `ROOT_ADMIN_*` only matter on the first start (they create the root system admin when there is none).
  You can remove them afterwards.

**Slow actions**: every answer says what it cost. In the browser's Network panel, a request's Timing tab shows
*Server Timing*: `app` (the server's whole time) and `db` (the database's part, with the number of statements). The
API's logs have a line per push (`push saga=... after=...ms db=...ms statements=...`). A large `db` with few
statements means the database is far from the API (use the private `DATABASE_URL`, same region); a large `app` with
a small `db` is the API's own work (its CPU); both small with a slow request is the network between the browser and
Railway (the region).

**Real-time**: the WebSocket hub is in memory, so keep the API at **one replica** for now.

**Files**: uploaded pictures are stored in Postgres (v1), so no volume is needed besides the database's. Picture URLs
stay the same for `FILE_URL_WINDOW_HOURS` (default 6) and work `FILE_URL_MINUTES` (default 120) past it; the API
serves them `public, immutable` with an ETag, so browsers download each once per window.

**Storage** (plan 95): the database is billed by size. The storage cleanup (once a day by itself; System → Storage
for its days, the sizes and Clean up now) deletes the undo history and unused pictures past their days. Postgres
reuses the freed space; the volume doesn't shrink.

**A CDN (optional, recommended once players are many)**: put Cloudflare (free plan) in front of the API's domain
(a custom domain on the API service, proxied). Add a **Cache Rule**: URI path starts with `/api/files/` or
`/api/maps/` → *Eligible for cache*, *Edge TTL: use cache-control header*, cache key with the query string (the
default). Cloudflare then serves repeated pictures without reaching Railway (the paths have no file extension, so
they aren't cached without the rule). Everything else under `/api/` must stay uncached (the default). Point
`VITE_API_URL` at the CDN domain and add the frontend's origin to `CORS_ORIGINS` as before.

## 3. Frontend

- Source: this repo, **Root directory** `frontend` (its `Dockerfile` is found by itself).
- Variable (used at **build** time): `VITE_API_URL=https://<your-api>.up.railway.app`
- nginx listens on Railway's `$PORT` and falls back to `index.html`, so links like `/s/1/stages` work. It gzips
  scripts and styles and caches the hashed `/assets/` files for a year (`index.html` is never cached).

## First run

Open the frontend, sign in with `ROOT_ADMIN_LOGIN` / `ROOT_ADMIN_PASSWORD`, go to **System
administration**, and create a Saga with its first admin (the DM).

## Migrations after model changes

```sh
make.bat be-migration "describe the change"   # against the local Docker Postgres (make.bat up first)
```

Review the generated file (Alembic doesn't handle every case: see the initial migration's note on the
sagas/stages foreign key), commit it, and deploy: the API runs it on startup.
