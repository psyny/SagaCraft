# Unused pictures pile up in the database

Every upload is a row in Postgres (`files`, with its smaller copies in `file_variants`). Online (Railway) the
database is billed by size, and today it only grows.

## What's deleted now

- A map's custom token picture, when its token or its location goes (`services/locations.py`).
- A picture put straight on a Stage (Desktop pieces, `temp_file_id`), when its piece, Set or Stage goes and undo
  can no longer bring it back (`services/stages.py`, `services/undo.py`).
- Everything, when a whole Saga is deleted.

## What stays forever

- A replaced picture: a character's portrait, a gallery picture, a document's picture page.
- The pictures of a deleted character, item or document.
- Replaced or removed map pictures and EFX environment pictures.
- A picture uploaded and never saved: the uploader stores it as soon as it's accepted, before the form is saved
  (cancel the editor and it's left behind).

## Why not delete right away

- Undo can bring back an old value, which points at the old picture.
- Copies may share a picture (duplicated characters, instances).

## Idea: a cleanup sweep

Find the Saga's pictures that nothing uses anymore and are older than a grace period (longer than undo keeps its
steps; a day or more), and delete them (their smaller copies go with them).

Where pictures are used today (the sweep must know every one):

- Resource values: image variables (portraits, galleries), documents' picture pages.
- Location maps: layer pictures (`images[].file_id`), custom tokens.
- EFX environments.
- Stage actors (`temp_file_id`).
- Undo history (old values).
- Check too: Saga settings, members, the Saga template, anything newer.

## The part that bites

If a later feature keeps a picture somewhere the sweep doesn't look, the sweep deletes a picture still in use. Guards:

- Keep it conservative: any `file_id` / `temp_file_id` with that number anywhere in the Saga's data keeps the
  picture. Keeping too much is fine; deleting too much isn't.
- A test that fails when a picture id is stored in a place the sweep doesn't scan.
- Look before deleting: System → a Saga shows "unused pictures: N, X MB" first (it already shows files per category).
- Maybe mark first, delete later: marked pictures are deleted after some days, and a mark is lifted if the
  picture is used again.

When it runs: a button in System administration (one Saga or all), maybe on a schedule later.
