# 117 - The sheet

Status: Done
Requirements: DSP-3, DSP-5, DSP-8, DSP-17, DSP-48, DSP-49, DSP-50, DSP-51, DSP-52, DSP-53, DSP-54, SET-12, SET-59, SET-85
Depends on: 04-display-templates, 06-template-lists-and-colors, 59 (borders), 100 (building characters)

## Goal

One sheet that really informs: everything a player needs to play the character, on screen and on paper.

1. A display template has one **Sheet** mode. The sheet has two presentations of the same template: **on screen**
   (the header stays while the pages change) and **on paper** (Print / Save as PDF).
2. The page body is one list, with two special elements: **Page break** and **Title**.
3. A character's archetypes (its class features, spells, gifts, talents…) show as **lists of entries**: what each one
   is, how it's used and what it does.
4. The editor's **Variables** tab decides what shows, where and in which order; its **Visual** tab decides how it
   looks.
5. A full character's sheet fits a template view (a change to a template checks all of it, so a view over the limit
   could not be edited at all).

## Out of scope

- A PDF made by the server: the browser's own print makes the file.
- Free placement of elements on a page (a layout designer).
- Pictures of archetypes on the sheet.

## Design

### The mode and its regions (DSP-3, DSP-5, DSP-17)

`domain/display.py`: `SHEET_MODES = ("informative",)` (the key templates store; the app calls it **Sheet**). Regions:
**Header** (at most 12 elements; a template made by the app fills the first 4) and **Page body**. A view of the
sheet holds up to 300 elements (`max_elements(mode)`); cards, the standee and the token keep 40.

A template saved with a mode the app doesn't have is read as it is and saved without it (`merge_config`); an Actors
Scene tab or a Desktop piece whose style isn't one of the app's draws in the default one.

### Special elements (DSP-48, DSP-49)

System elements of the page body, any number of each (their keys end in `:<n>` to tell them apart):

- `@break:<n>` (**Page break**): what follows starts a new page. No settings.
- `@title:<n>` (**Title**): `{key, style: "title", text}` (80 characters). A page is named after its first title.

An archetypes element (`@archetypes`, `@archetypes:<category>`) may be in a view more than once, the others' keys
ending in `#<n>` (`display.plain` gives the key without it): the names in a line on the first page, the list on
another.

What would show nothing takes no room (`display.tidy_sheet`, after rendering): a title with nothing under it (its
list is empty for this character), a page break with no page before or after it. So one template serves every class:
a character without spells has no Spells title and no empty page.

### Lists of entries (DSP-50)

An archetypes element has two value styles: **Text** (the names in a line: "Warrior 4") and, on the sheet, **List**.
A list's value is `{"entries": [{id, name, group, note, activation, text}]}`, made by
`services/displays.archetype_entries` from the Saga's template: each archetype's own text, then each feature its
level reaches, with how it's used (Action, Reaction…) and where it comes from. One category's, or all but the hidden
categories' (a hidden category shows only where a template lists it). A character with none: the element is left
out.

### The look (DSP-51)

The template's `visual.informative` holds the sheet's border (plan 59) and its look (`display.SHEET_LOOK`, each
setting checked; `display.sheet_look` gives them all, at their defaults when unset). The sheet carries it
(`sheet["look"]`, the titles' colour worked out), so every place that draws a sheet draws it the same.

| Group | Settings |
|-------|----------|
| Header | Picture: face, tall, none. Values per row: 1 to 6. |
| Pages | Columns: 1 to 3. Spacing: compact, normal, roomy. Values: under the name, beside it, in boxes. Page height on screen: short, medium, tall. |
| Titles | Size: small, medium, large. Colour: theme, group, template, player. A line under each. |
| Lists | Drawn as cards, rows or a table. On screen: all its text, a summary (three lines), names. On paper: the same choice, on its own. |
| Paper | Size: A4, Letter. Margins: narrow, normal, wide. Ink saver (dark on white). |

An element's own settings (⚙) stay what they were: its value style and view style.

### On screen (DSP-8, DSP-52)

`saga/sheet/CharacterSheet.tsx` (`SheetView`, the modal), `SheetPages.tsx` (the header, the units, the pages),
`sheetFlow.ts` (pure: units and pagination).

- The **header** (the picture, the name and type, the header's values) stays; under it, one page at a time, with a
  **tab per page** (its title's name; a page without a title continues the one before: "Spells (2)") and ‹ Prev,
  "2 / 3", Next › under it.
- The body's elements become **units**: a value, a title, a break, and for a list one unit per entry, so a long list
  runs from page to page. Every unit is drawn once in a hidden copy as wide as the page and measured; pages are cut
  at page breaks and where a row of units would pass the page's height. Units side by side stay together; a title
  never ends a page.
- An entry shown short opens whole on a click (a window with its text).
- A sheet drawn as a card (an Actors Scene card style) is the same view made narrow: a small face by the name, the
  header's first four values in two columns, the page in one column, ‹ Prev and Next › without the tabs.

### On paper (DSP-53)

The sheet's **🖶 Print** opens its paper pages over the whole window (`SheetPrint`): the pages at the paper's real
size, the paper size and ink saver (starting from the template's), **Print / Save as PDF** (the browser's print) and
Close.

- The **header** opens the first page. The other pages start with a line: the name, the page's title, "2 / 3".
- A paper sheet is filled in by hand: a counter (hit points, a class resource) prints a line to write the current
  value on, then its maximum ("____ / 38"), never its bar or its current value (`OnPaper`, `SheetValue.tsx`). (DSP-55)
- The same pagination as on screen, with the paper's height (less the margins; the first page less the header).
- While it's open, printing the window prints only the pages (`@media print`), one paper each, without the
  browser's margins (`@page`).
- **Ink saver** prints dark on white; without it the pages print as on screen.

### The editor (DSP-54)

- Mode tabs: Card (Face, Full, None), Standee, **Sheet**, Map (Token).
- **Variables**: the page body's "+ Add" offers **Title** and **Page break** first, then the values, then the
  archetypes already placed, again, as a list. A page break is a dashed row; a title is its text, typed in place.
- **Visual**: the sheet's look (the table above), then its border.
- The preview switches between **On screen** and **On paper**.

### The Twilight Interview display templates

`backend/scripts/build_twinterview_template.py` (`displays`).

- **Cards, tokens and standees** stay light: the name, the hit points and the conditions. Players read another
  creature's hit points as steps, never as numbers. Each class's main resource (stamina, blood, supplies, analysis)
  sits right under the hit points, and the rest (shapeshifts, stamina recovery, calm DC, spell cost bonus, vigilance,
  forethought) on hover. A player character's resources are everyone's; another creature's are the DM's alone.
- **The sheet** (a player character's, and the DM's of any other creature): the header holds level, HP, AC, speed,
  initiative, proficiency, hit dice and the class resources (a character shows only its own). Its pages: the
  character, its abilities and its skills (in blocks, plan 118); the class (its values, then its features); lineage,
  lineage traits and background; a page for each kind of thing the character uses (choice nodes, genes, maneuvers,
  gifts, dominions, spells, talents, disciplines, arts, secrets); inventory and notes. Three columns, values beside
  their names.

## Tools

None new: the browser's print (`window.print`, `@page`, `@media print`).

## Steps

1. `domain/display.py`: the one sheet mode, limits per mode, special elements, archetype styles, the look,
   `tidy_sheet`; `services/displays.py`: entries, the sheet's look.
2. The generator and the shipped templates.
3. Frontend: `sheetFlow.ts`, `SheetPages.tsx`, the sheet modal, the editor, the styles.
4. Tests: `tests/test_sheet_pages.py`, `saga/sheet/CharacterSheet.test.tsx`.
5. Docs.

## Checks

- `tests/test_sheet_pages.py`: every shipped display template can be edited; special elements, repeated archetype
  elements and the limits are checked; the look; what shows nothing takes no room; entries by level; a sheet from
  the API.
- `CharacterSheet.test.tsx`: the header and the body, the look, pages by height, page breaks and tabs, lists, the
  paper pages, the page flow.
