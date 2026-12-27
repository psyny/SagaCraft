# 110 - Template pictures

Status: Done
Requirements: TPL-36, TPL-37, TPL-38, TPL-39
Depends on: 99 (template parts), 100 (archetypes' rules), 104 (import a built-in), 109 (guidance), 95 (storage cleanup)

## Goal

Archetypes (a class, a lineage, a background) and guidance themes each show a picture while a character is built
and read. Pictures are set by hand in the template's editors, travel inside a template file as an optional fifth
part, and come with the built-in DnD Twinterview Lite.

## Out of scope

- Pictures on other template things (categories, actions, conditions, score methods).
- Galleries: one picture each.
- A crop per place it shows: the picture covers its box.

## UX

- **The DM, editing the template** (prep). An archetype's Rules tab and a theme in Guidance have a **Picture**
  field: a thumbnail, *Picture…* (the app's uploader: pick, crop, done) and ✕. Two clicks and a file pick.
- **Whoever builds a character** sees the picture on each option and theme; a character's Features list shows its
  archetypes' pictures beside their names.
- **Export**: the window lists **Pictures** with how many and how big ("9 pictures, 1.2 MB"), ticked; it goes only
  with the Rules (unticking Rules unticks it), and is off when the template has none.
- **Import** (a file or a built-in): **Pictures** shows its count and size, with **Skip** or **Add**, on Add. After,
  the note says how many pictures were added and names any left out with why.

## Design

- **In a Saga's template** a picture is one of the Saga's uploads: `"picture": {"file_id": 12}` on an archetype
  (a rule like its text: `domain/build.clean_archetype`, `archetype.update`) or a theme (`domain/guidance.py`).
  Saving a template refuses a picture that isn't this Saga's (`services/template_art.refuse_foreign`, 400).
- **Who sees them**: `GET /sagas/{id}/ruleset` gives every member each picture with a signed URL
  (`services/template_art.with_urls`, on a copy: the parsed ruleset is shared between requests).
- **Storage cleanup**: they are named under `file_id` inside `sagas.template`, which the cleanup already reads.
- **In a template file** (format version 3, unchanged) the pictures are in a fifth part, and named by key:

  ```json
  "parts": {
    "rules": {"archetypes": [{"key": "werewolf", "picture": {"art": "werewolf"}}],
              "guidance": {"themes": [{"key": "pack_alpha", "picture": {"art": "werewolf"}}]}},
    "art": {"pictures": {"werewolf": {"type": "image/webp", "data": "<the file's bytes, base64>"}}}
  }
  ```

  A key is letters, numbers, `_`, `-`, `.` (at most 80); several things may name one picture; `type` is a hint (the
  server reads the real format). At most 300 pictures and 40 MB (decoded) a file, else the file is refused (400).
  Pure rules in `domain/template_art.py`; `domain/template_parts.py` lists the part (`PARTS`, `parts_in`,
  `summary`: `{"pictures", "bytes"}`, `clean_modes`: skip or add).
- **Export** (`services/template_art.embed`): with the art part, each picture's stored bytes go in, keyed by the
  first archetype that shows it (`theme_<key>` for a theme), and references become `{"art": key}`; without it,
  the file has no pictures and nothing names one. The art part alone is refused: it goes with the rules.
- **Import** (`services/template_art.settle`): on **Add**, every picture the Saga's new template names in the file
  becomes an upload of the Saga, through an upload's checks (`services/uploads.inspect_image`: a real PNG, JPEG,
  WebP or GIF; the size and pixel limits of character pictures), and the reference becomes `{"file_id"}`. Only
  pictures that are named are made; one whose bytes the Saga's template already shows is used again. Add also gives
  the file's picture to what the Saga has of the same key without one (so the pictures alone can be taken from a
  built-in). A picture that is missing, broken or over the limits is left out and listed in the result
  (`skipped_pictures`: key and reason). On **Skip**, what comes in has no pictures. A file never names a Saga's
  upload: a `file_id` in a file is dropped.
- **A new Saga** from a file or a built-in template gets its pictures the same way
  (`services/saga_templates.apply_extras`).
- **DnD Twinterview Lite**: `backend/scripts/twinterview_art.py` puts the book's own art (four classes, five
  lineages) in the generated file's art part, read from the Chasheet app's content folder (or `TWINTERVIEW_ART`).
- Frontend: `saga/template/PictureField.tsx` (the editors' field), `saga/build/FeaturesPanel.tsx`,
  `saga/template/TemplateFileWindows.tsx`; the template view says how many pictures an export would carry
  (`pictures`: count and bytes).

## Tools chosen

None new (Pillow checks pictures, as for uploads).

## Steps

- [x] The picture rule on archetypes; URLs in the ruleset; the ownership check on save.
- [x] The art part: export, preview, import, a new Saga, a built-in.
- [x] The editors' picture field; pictures in Features; the Pictures part in the import and export windows.
- [x] DnD Twinterview Lite's art, from the generator.
- [x] Tests: `tests/test_template_art.py`, `TemplateFileWindows.test.tsx`.

## Tests

A picture set, shown to a player with a working URL, and taken off; another Saga's upload refused; the shared
ruleset left untouched; the cleanup counts template pictures; export with and without the art part; import with
Add (uploads made in the importing Saga, none twice), Skip, and the pictures alone; unnamed pictures not made;
missing, broken, oversized and non-base64 pictures reported, never a server error; the caps; a new Saga from a file
and from DnD Twinterview Lite; the windows' count, size and choices.

## Open points

- The Half-Blood lineage has no picture (the book's art has none for it); the book's "human" picture has no
  archetype to go on.
- Rebuilding DnD Twinterview Lite needs the art folder on the machine (as it needs the book).

## Changes from plan

- **Add** also fills what the Saga already has (same key, no picture): without it, a Saga made from a built-in
  before its pictures existed could only get them by replacing its rules.
- **Replace** isn't offered for pictures: the rules' mode already decides which archetypes are the file's.
- The file format stays at version 3: an older reader refuses a file with an art part by its unknown part, and a
  file without one is unchanged.
