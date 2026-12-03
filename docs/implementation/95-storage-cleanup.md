# 95 - Storage cleanup

Status: Done (2026-12-03)
Requirements: SYS-11, SYS-17..SYS-20
Depends on: uploads (02, 31), undo (75), system administration (43)

From the draft "next steps" (unused pictures pile up in the database), widened by the user: everything deleted
leaves the database after some days set by system admins, one number for data and one for pictures, to keep the
hosting bill (Railway: the database is billed by size) reasonable.

## Goal

The database stops growing with what nobody uses. A system admin sees where the space goes and sets how long
deleted data and unused pictures are kept; a cleanup runs by itself once a day, and on demand.

## Out of scope

- A trash (deleted things listed and restored): undo already brings things back while their steps last.
- Shrinking the database's file (`VACUUM FULL`: locks the tables while it rewrites them). Postgres reuses the freed
  space for new data, so the database stops growing; it doesn't get smaller on disk.
- Smaller undo steps (they keep whole rows: a map edit keeps the map twice). The Storage tab shows their size; worth
  doing if they turn out big.
- Turned-off Sagas (`is_archived`) are kept as they are: turning off isn't deleting.

## What "deleted" means here

SagaCraft deletes at once (rows go; a Saga's delete takes everything in it). Two things linger:

- **The undo history** (plan 75): each step keeps the rows it changed or deleted, before and after, so undo can bring
  them back. Stacks keep their last 50 or 100 steps, however old. This is the "data" of the request.
- **Unused pictures**: a replaced portrait, a deleted character's or document's pictures, replaced map and environment
  pictures, an upload never saved (the uploader stores a picture as soon as it's accepted). Only token pictures and
  Desktop pieces were deleted with their thing (UPL-14, UPL-15: unchanged).

## UX

System admins, rarely, on any device. System → **Storage** (a new tab):

- The database's size; a table: Pictures and Undo history, each **kept**, **unused now** and **deleted by the next
  cleanup** (count and size).
- **Cleanup**: "Undo history kept for [30] days", "Unused pictures kept for [14] days", Save (and back to the
  defaults); the last cleanup in a sentence ("8 Dec 2026, 10:00 (daily): deleted 40 undo steps (2.0 MB) and 2 pictures
  (1.0 MB); 1 picture found unused").
- **Clean up now**: when something is due, it says what goes ("Delete 40 undo steps · 2.0 MB and 2 pictures · 1.0 MB
  for good?") and waits for **Delete for good**; with nothing due it just runs (it marks newly unused pictures).
  It waits while the days aren't saved. Without `system_settings.manage` the tab is read-only.

## Design

- **Settings**: `system_settings` key `cleanup` (`{"data_days", "picture_days"}`; `domain/cleanup.py`: defaults 30 and
  14 days, whole days 1 to 3650). The last run: key `cleanup_last_run` (when, by whom or null for the daily one, what
  it deleted and marked).
- **Pictures in use** (`domain/cleanup.pictures_in`, pure): every value under a key `file_id` or ending in `_file_id`,
  anywhere in a JSON value, and EFX effects' picture settings (the catalog's image params). `services/cleanup` reads
  **every JSON column of every table** (from the models' metadata: new tables and columns are read with no change),
  undo steps' kept rows included. Conservative on purpose: keeping a picture costs a little space, deleting one in use
  would lose it. A test fails when the server makes a picture URL from anything else.
- **Marking**: `files.unused_since` (migration `b6e3f19a4c27`): set when a cleanup first finds a picture unused,
  cleared when one finds it used again. A picture is deleted once marked for `picture_days`, so its days count from
  when it stopped being used (as near as a daily cleanup tells).
- **A cleanup** (`services/cleanup.run`): (1) delete undo steps older than `data_days` (a step's age: since it was done,
  or since it was undone for one in Redo); (2) find the pictures in use, mark and unmark; (3) delete the pictures
  marked for their days, with their smaller copies (`file_variants`). One transaction; one at a time (a lock in the
  process and a Postgres advisory lock).
- **Once a day**: the API checks a minute after it starts and then every hour (`main.py`, a background task); it runs
  when the last cleanup (daily or by hand) was a day ago or more. `CLEANUP_AUTOMATIC=false` turns it off (the tests
  do). One API replica (as for real time), so one checker.
- **API**: `GET /api/system/storage` (any system admin), `PUT /api/system/settings/cleanup`, `POST
  /api/system/storage/cleanup` (both `system_settings.manage`).
- Not Saga content: system admins see sizes and counts, never what the pictures or steps hold.

## Tools chosen

None new.

## Steps

- [x] Rules and settings (`domain/cleanup.py`), the column and migration, the service, routes, the daily task.
- [x] System → Storage (`pages/SystemStorage.tsx`).
- [x] Tests, the running app, docs.

## Tests

- `tests/test_cleanup.py`: `pictures_in` (file ids anywhere, EFX pictures, nothing else); settings' checks and
  permissions (any system admin reads, `system_settings.manage` changes and runs, a DM can't); a cleanup keeping
  pictures used by a portrait, a map, an environment and an undo step, marking a replaced portrait and a never-saved
  upload and deleting them (and a smaller copy) past their days, unmarking one used again; undo steps past their days
  deleted (a step in Redo by when it was undone), freeing the picture only they kept; the daily run once a day; every
  picture URL made from a place the cleanup reads. Run on SQLite and Postgres.
- `pages/SystemStorage.test.tsx`: the numbers, saving the days, the confirmation before Clean up now, read-only.

## Changes from the draft

- The draft only had pictures; the user asked for "everything deleted": in SagaCraft that is the undo history (things
  are deleted at once), so the data's days are the undo history's.
- No "look before deleting" step apart from the Storage tab's numbers and the confirmation: marking first and deleting
  after the days is the safety margin (a mistake in what counts as used shows up as marks, and is unmarked once fixed,
  as long as it's fixed within the pictures' days).
- Defaults picked: 30 days for the undo history (several sessions back), 14 for unused pictures (pictures weigh most;
  two weeks to notice a mistake).
