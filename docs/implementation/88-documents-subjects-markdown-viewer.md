# 88 - Documents: their subject, written in place in Markdown, citations, the viewer, bookmarks

Status: Done (2026-11-30)
Requirements: DOC-10, DOC-11, DOC-12, DOC-13, DOC-14, DOC-15, DOC-16, DOC-17, REL-19
Depends on: 11, 12 (documents, folders), 13 (relationships)

From the draft `docs/drafts/next_steps.md` ("Documents"; the user's standing draft).

## Goal

- A document can have a **main subject**: a character, a location or an item. It's found from that subject (a
  **Documents** tab in the character and item editors, a Documents window on a location) and in the documents list,
  **By entity**. Setting it adds the relationship **has main subject** from the document to it.
- Text pages are **Markdown**, written **in place**: the page itself is the editor (headings show as headings, bold
  as bold), with a small formatting bar. There's no page title field any more: a page's headings are its titles.
- In the text, **@** cites a character, a location or another document: after @ and three letters, the three best
  matches and "More…" (the picker). Each citation adds the relationship **cited in** from the cited resource to the
  document; removing it removes the relationship. Who sees these relationships: whoever sees the document.
- A **viewer**: a window over almost the whole screen. On its left a tray with **Index** (the headings, or the
  pages), **Bookmarks** and **Citations**; in the middle the page, with its controls (pages, zoom, fit). Everything in
  the tray takes you to its place.
- **Bookmarks**: every player (and the DM) marks parts of a document: a passage of a text page, a region of a picture
  page. They're kept per member and document. Each member picks who else sees their bookmarks on it (the DM always
  does).
- **Players write documents** too: theirs (they're its owner), seen by them and the DM until they share it.

## Out of scope

- Per-page visibility (DOC-5), PDFs (DOC-6).
- Comments or replies on bookmarks; a bookmark's note is one line.
- Citing items and events (the draft names creatures, locations and documents).
- Collaborative live editing (the last save wins, as before).

## UX

- **Documents list** (Lore → Documents):
  - its sidebar starts with **All documents**, then **By folder** (the folders, as before) and **By entity** (each
    subject with its documents' count), each part collapsible;
  - a card opens the viewer; players get **＋ New document** too.
- **A character's or item's editor** gets a **Documents** tab: the documents about it (new, open, delete) and those
  citing it. A location's page gets a **Documents** button opening the same.
- **The document page** (its editors):
  - the pages on the left;
  - the page in the middle, editable in place, with a formatting bar (Heading 1, 2, 3, bold, italic, lists, quote,
    divider, @) and saving by itself;
  - **Details** (title, icon, who sees it, folder) and **Subject** (pick or clear) as before;
  - **Read** opens the viewer.
  - Its other readers get the viewer.
- **@**: type @ and three letters: a small list (icon: a character green when it's a player character, red when
  not; a location; a document) with the three best matches and **More…** (the resource picker). Enter or a click
  inserts the citation, shown as a chip with the icon and name. In the viewer a citation opens its resource.
- **The viewer**:
  - the tray's tabs:
    - Index: headings by level, else the pages;
    - Bookmarks: mine and those shared with me, by page; who sees mine;
    - Citations: each resource cited, opening to its places;
  - the top bar: ← page n of m →, zoom − % +, Fit, Edit (its editors), ✕;
  - select text and **Bookmark** it; on a picture page, **Mark a region** and drag.

## Design

- **Relationships** (`models.Relationship.system`, migration):
  - two app types, `main_subject` (has main subject / main subject of) and `cited_in` (cited in / cites), kept in the
    DM's group but read by whoever sees their document;
  - never edited, deleted or revealed by hand, nor offered in the relationship form;
  - `services/relationships.py`: the reading rule; `sync_document(db, document)` makes them match the document's
    subject and citations.
- **Subject**: `subject_id` in a document's changes (its editors), kept as its `main_subject` relationship; a
  document's `subject_id` comes with it (null when its reader can't see the subject). Documents list: one query for
  all subjects.
- **Citations**: `@[Name](id)` in a text page's Markdown; the server reads them on every save
  (`domain/documents.citations`) and keeps characters, locations and other documents of the Saga.
- **Players' documents** (`services/resources.py`):
  - players create documents: they're the owner, and it's seen by its owners (and the DM);
  - a document's owners edit its title, icon, pages and subject, share it (all players or some), and delete it,
    whatever the template's edit rules (`domain/documents.owner_may_write`).
- **Bookmarks** (`models.DocumentBookmark`, `DocumentBookmarkShare`, migration; `services/bookmarks.py`,
  `api/bookmarks.py`):
  - a bookmark: document, member, page id, kind (`text`: the passage quoted, with a few characters around it;
    `region`: x, y, w, h of the picture, 0..1), a note;
  - per member and document, who sees their bookmarks (a visibility; default: nobody but the DM);
  - routes: list (mine, those shared with me; the DM: all), add, delete (mine; the DM: any), set who sees mine.
- **Editor and renderer**: Tiptap 3 (`@tiptap/react`, starter kit, `@tiptap/markdown`, mention, MIT). One component,
  `saga/documents/MarkdownPage.tsx`: editable, or read-only (the viewer, with bookmarks drawn as decorations).
  Citations are a Mention node written `@[Name](id)`.
- **Viewer**: `saga/documents/DocumentViewer.tsx` (a Modal, nearly full screen), `outline.ts` (headings and citations
  of the pages, pure).

## Tools chosen

| Need | Choice | Why |
|------|--------|-----|
| Markdown written in place (WYSIWYG), @ suggestions | Tiptap 3 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/extension-mention`) | MIT; ProseMirror underneath (robust selection, undo, paste); official Markdown in and out; the Mention extension has the suggestion popup we need |

## Steps

- [x] Server: the system relationships and their rule, subject, citations, players' documents; tests.
- [x] Server: bookmarks (models, migration, service, routes); tests.
- [x] The Markdown page (editor, renderer, citations' suggestions), the document page's editing in place.
- [x] The viewer (tray, controls, bookmarks, citations), opened from lists and pages.
- [x] The Documents tab / window; the list's By entity; players' New document.
- [x] Tests, the full suites, the app check, docs.

## Tests

- **Server**:
  - a subject and citations make their relationships, which follow edits and go away;
  - who reads them (a player who sees the document, one who doesn't);
  - they can't be edited by hand;
  - players create, edit, share and delete their own documents, and not others';
  - bookmarks: who sees which, sharing, deleting.
- **Frontend**:
  - outline (headings, citations);
  - the Markdown page (Markdown in and out, citations kept);
  - the @ suggestions (three and More…);
  - the viewer's tray (index, citations jump, bookmarks);
  - the list's By entity; the Documents tab.

## What was built

**Server**:

- Migration `a1d5c8e2f417`: `relationships.system`, `document_bookmarks` and `document_bookmark_shares`.
- `domain/documents.py`: `citations(pages)`, the subject's and citations' kinds.
- `domain/relationships.py`: the app's types `main_subject` and `cited_in` (`system`).
- `services/relationships.py`:
  - `_readable` (by group; system rows by their document);
  - `_get` refuses hand edits;
  - no system types in the form or in label matching;
  - `set_subject`, `sync_citations`, `subject_of`;
  - `Lens.out` gives `system`.
- `services/resources.py`:
  - `writes_document` (a player who owns a document);
  - players create documents (theirs, seen by their owners) and write, share and delete their own;
  - `subject_id` on create and update (`UNCHANGED` when left out; the writer must see the subject);
  - citations synced on every save;
  - `with_subjects` (`subject_id`, `subject` {kind, name, icon}) on documents, the list in one query.
- `services/bookmarks.py`, `api/bookmarks.py`: list (mine; shared with me; the DM all), add (text passages, picture
  regions kept inside the picture), delete (mine; the DM any), share mine.

**Frontend** (Tiptap 3: `@tiptap/react`, `starter-kit`, `markdown`, `extension-mention`, `suggestion`, `extensions`):

- `saga/documents/markdown.ts`: `pageMarkdown` (an old title as the first heading), `plain`, `headings`,
  `citations` (places and snippets), `pageLabel`.
- `saga/documents/citables.ts`: what can be cited (loaded once per Saga; again after a document changes),
  `rankCitables`.
- `saga/documents/MarkdownPage.tsx`, one component for writing and reading:
  - the citation node (Mention read and written as `@[Name](id)`);
  - the @ list (three best and More…, which opens the picker);
  - decorations: bookmarks' highlights and citations' kinds;
  - the formatting bar, saving 0.8 s after typing and on blur;
  - selections for bookmarks (from the browser's selection);
  - focus (a heading, a bookmark, a citation: scrolled to, flashed).
- `saga/documents/DocumentViewer.tsx`: the tray (Index, Bookmarks with who sees mine, Citations), the controls
  (pages, ← →, zoom, Fit, Mark a region), the text page or the picture with its regions, Bookmark on a selection;
  citations open ResourceView.
- `saga/documents/DocumentsPanel.tsx` (+ `DocumentsButton`), `NewDocument.tsx`.
- `saga/lore/DocumentPage.tsx` for writers: the pages named by their headings, the page written in place, About…
  (`SubjectChip`), Read, a player's title, sharing and Delete. Readers get the viewer.
- `saga/lore/ResourceList.tsx`, `Folders.tsx`:
  - By folder and By entity, folding (`entitiesOf`, `?about=`);
  - cards open the viewer (✎ for writers);
  - players' New document.
- `CharacterForm.tsx`: the Documents tab (characters, items). `LocationPage.tsx`: Documents.
- `components/ResourceView.tsx`: documents open in the viewer.
- `api`: `subject_id`, the bookmarks' calls; types `Bookmark`, `ResourceRef`, `Relationship.system`.

## Checked

- **Server** (`tests/test_documents.py`):
  - a subject and citations make their relationships, follow edits and go with the document;
  - a player who sees the document reads them (a hidden end masked), and not an unshared document's;
  - no hand edits, deletes or types;
  - subjects' kinds;
  - players' own documents: create, write, share, delete; others' and the DM's not; viewers none;
  - bookmarks: who sees which, sharing, deleting, regions kept in the picture, bad ones refused.
  - The whole suite: 283 passed.
- **Frontend**:
  - Markdown helpers (headings, citations, labels, plain text), @ ranking, finding a bookmarked passage again;
  - the page: Markdown and citations in and out (a headless editor), reading (headings, emphasis, citation kinds,
    a click opens), the formatting bar;
  - the viewer: pages, keys, zoom, Fit, the index (an old title too; pages without headings), citations and their
    places, bookmarks (others' named, deleting mine, marking a picture's region).
  - The whole suite (418), tsc and the build pass.
- **In the app** (Saga 4, a throwaway document, deleted after):
  - the list's By folder and By entity (Aldric 1), "about Aldric" on the card;
  - the viewer: its index; citations as chips (Thorin green, Aldric red, a place); the Citations tab opening to
    places;
  - bookmarking a selected passage (highlighted in the member's colour, listed, who sees mine);
  - writing in place: "@Ald" offered Aldric and More…, the citation saved as `@[Aldric](14)`;
  - Aldric's Documents tab, and his relationships "has main subject" and "cited in" ("its document's").

## Changes from the draft

- **The subject's kinds**: the draft names location, item and player. A subject can be any character, a location
  or an item. Characters and items get the Documents tab, and locations a Documents window (their page has no editor
  tabs).
- **Citable kinds**: as the draft: characters, locations and documents. Items and events can come later.
- **"Who can view" the citation and subject relationships**: whoever sees the document, as the draft says. They're
  app relationships, not a group's; they can't be edited by hand.
- **Edit in place**: a WYSIWYG editor (Tiptap) whose source stays Markdown, so writers never see the syntax unless
  they type it (`# ` turns into a title as they type).
- **The viewer** is where every reader reads: a document's card opens it, and writers have ✎ on the card and Edit in
  the viewer. Its zoom scales the text (and a picture), Fit is as wide as the window.
- **Bookmarks**: a passage is kept with a little text around it, so it's found again after edits; a note can be kept
  (the server takes one), the viewer doesn't ask for one yet.
- **Players' documents**: they write their own whatever the template's rules (otherwise DnD Lite's DM-only edit
  rules would leave them unable to write what they made). They share them with the players, not with groups; the
  DM still files them.

## Not checked

- Touch screens: selecting text to bookmark on a phone, marking a region with a finger, the @ list's keyboard on
  mobile keyboards.
- Very long documents (hundreds of pages): the index and citations are computed from all pages at once.
- Two writers editing one page at the same time: the last save wins, as before.
- A player's own document in the app (by the tests only); a viewer's view of bookmarks.
