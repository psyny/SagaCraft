# 118 - Sheet blocks

Status: Done
Requirements: DSP-56, DSP-57, DSP-58, DSP-59, DSP-60
Depends on: 117 (the sheet)

## Goal

A sheet that is easy to read at a glance and wastes no room: values that belong together are drawn together.
Strength, its modifier and its save are three forms of one thing; the sheet shows them as one.

1. Two more special elements in the sheet's page body: **Block start** and **Block end**. What is between them is a
   **block**, drawn together in the block's kind.
2. A value can take **a name of its own** on the sheet ("Score", "Save"), since in a block the block's name already
   says what it is about.
3. The Twilight Interview sheet uses blocks: an ability per block, the skills, the class's values.
4. The sheet's modal fits the window: no scrollbar on the window, none inside a page, and the pages' tabs read as
   tabs.

## Out of scope

- Blocks inside blocks.
- Blocks in the header, on cards, tokens or standees.
- A layout designer (free placement).

## Design

### Blocks (DSP-56, DSP-57)

`domain/display.py`: `BLOCK = "@block"`, `BLOCK_END = "@end"`, keyed like the other special elements (`@block:3`).

- A block start is `{"key", "style": "block", "text": <its name, may be empty>, "block": <kind>}`; a block end is
  `{"key", "style": "end"}`. Both go in the page body only.
- A block ends at its block end, or before a title, a page break, the next block start, or at the body's end. So a
  forgotten end never takes the rest of the page, and a block end is needed only when plain values follow the block.
- Kinds (`BLOCK_KINDS`):

| Kind | Draws |
|------|-------|
| `stat` | The block's name, its first value big, the others small under it with their names. Stat blocks that follow each other stand in one row. |
| `table` | Its values as compact rows (name, value), in the page's columns. |
| `box` | Its values in a frame, in the page's columns, under the block's name. |

- What a viewer gets (`tidy_sheet`): every block that stays is closed by an end item (made where the template had
  none); a block with nothing in it for this character is dropped, and so is a title left with nothing under it; a
  block end with no block open is dropped.
- A block is one unit of the page flow (`sheetFlow.ts` `unitsOf`: `stats`, `table`, `box`), so it is never cut
  between two pages, on screen or on paper.

### A value's own name (DSP-58)

An element of the sheet may carry `label` (up to 40 characters): the name shown for it there, in place of the
variable's. Cards, tokens and standees keep the variable's name.

### The editor (DSP-59)

- The page body's "+ Add" offers **Block start** (it comes with its **Block end**: values moved between the two are in
  the block) and **Block end**.
- A block start's row holds its name and its kind; the rows inside a block are set in.
- A value's settings (⚙) hold "Its name here".

### The sheet's window (DSP-60)

- The measuring copy of the body sits in a box that takes no room, so it never stretches what scrolls.
- A page is as tall as its content was measured for (`.sheet-rest.one-page`), so nothing scrolls inside it.
- In the sheet's modal a page is no taller than leaves the whole sheet in the window (`PagedBody` `fit`): the
  template's page size is the most it takes.
- The pages' tabs are pills over the line that opens the page.

### The Twilight Interview sheet

`backend/scripts/build_twinterview_template.py` (`sheet_body`): each ability is a stat block (its modifier, then
"Score" and "Save"); the skills are a table block, each named with its ability ("Stealth (Dex)"); the class's values
are a table block over the class's features. Pages are the tallest (`page_size: l`).

## Tools

None new.

## Steps

1. `domain/display.py`: the two special elements, the block kinds, a value's own name, `tidy_sheet`.
2. The generator and the Twilight template.
3. Frontend: `sheetFlow.ts`, `SheetPages.tsx`, `SheetValue.tsx`, the editor's rows, the styles, the modal's fit.
4. Tests: `tests/test_sheet_pages.py`, `CharacterSheet.test.tsx`, `TemplateEditor.test.tsx`.

## Checks

- A block with values for another class shows nothing, and leaves no frame or title.
- A template with a block start and no end still saves and draws.
- The sheet's modal has no scrollbar at 1500 x 950, on any page.
