# Sigils

A **sigil** is a spell written down as one drawing. It is made by the spellbook (`backend/sagacraft/spellbook/`,
plan 122) from what the spell is, never drawn by hand per spell: the same spell always gives the same sigil, and two
spells that are alike give sigils that look alike. The Spellbook tool shows sigils on its pages and when a spell is
cast; the Stage's "EFX: abilities and spells" Set shows them to everyone.

This page is the map of the whole system: what a sigil is made of, where each part comes from, and what to change to
make sigils better. Details of single mechanisms stay beside the code (`spellbook/code_map/`,
`spellbook/database/sigils/composition_def.md`, the art direction in `spellbook/database/sigils/art/`).

## The chain, end to end

```
spell data (text)                 database/spells/general/*.json
   |  an AI reads each spell        database/spells/authored/PROMPT.md
   v
authored vector                   database/spells/authored/vectors.json     (make spells-check / spells-apply)
   |  (none: estimated from the authored ones, lib/learned.py)
   |  worked out by code            lib/authored.py, lib/sigil_params.py, process_params.json
   v
sigil parameters                  database/spells/processed/spells.json     (make spells-build)
   |                                packs/dnd_spells.json keeps the part that draws
   v
drawing (in the browser)          template/default/script.js: buildSigilSvg
   ^
sigil art                         database/sigils/art/raw  ->  art/processed (generate_processed_symbols.py)
```

Two things meet in the browser: **what the spell is** (its sigil parameters) and **the art** (school frames and
symbols, each prepared once). Neither knows the other: a new spell needs no art, a new symbol drawing needs no spell
to change.

## 1. What a spell is: the vector

Four questions describe a spell (plan 123, `lib/authored.py`). The answers to choose from are the **symbols**
(`database/sigils/symbols_definitions.json`: name, description, what it is and isn't associated with):

| Question | Field | Symbols |
|----------|-------|---------|
| What is it made of? | `essence` | 24: Fire, Cold, Lightning, Thunder, Acid, Poison, Force, Radiance, Necrosis, Life, Mind, Soul, Time, Space, Air, Earth, Water, Plant, Stone, Metal, Light, Shadow, Sound, Magic |
| What is it for? | `intent` | 7: Burst, Protection, Creation, Transformation, Movement, Knowledge, Influence |
| How far does it act? | `reach` | touch, close, medium, far, unlimited |
| How does it spread? | `flow` | point, projectile, line, cone, burst, wall, aura, chain |

An AI reads the spell and gives weights (1-10) to the essences and intents that apply, the strongest being 10, and one
reach and one flow. That is the **authored vector**.

A spell nobody authored is **estimated** (`lib/learned.py`): the authored spells whose text is most like its own
vote for its essences and intents, the words the authoring conventions tie to a symbol count for it ("teleport" for
Space and for Movement), a spell that rolls no damage is rarely taken for one that deals it, and its reach and flow
are read from its range and the shapes its text names. Left out in turn, an authored spell's first essence is
estimated right 72 times in 100 (one its sigil draws: 80) and its first intent 81 (drawn: 92).
It needs nothing installed, gets better with every authored spell, and is what the spells users make will be drawn
from. `spell_vectors.py measure` says how often it agrees with the authors. With nothing authored at all, the
embedding model guesses (`lib/sigil_params.py`, `SigilEmbedder`: the spell's words against the symbols'
definitions). Both are to be improved.

### From the vector to the sigil parameters

Code works out the rest, the same way for every spell (`authored.derive`); the result is the spell's `sigil_params`:

| Parameter | How it is made | What it does in the drawing |
|-----------|----------------|-----------------------------|
| `school` | the spell's own | picks the frame |
| `essence_top` | the strongest essence, then those weighing at least half of it (3 at most) | the first is the heart of the sigil and its colour; the others are drawn as secondary symbols |
| `intent_top` | the same for intents (2 at most) | the first is the main satellite; the second a secondary symbol |
| `reach`, `flow` | as authored | one satellite each |
| `essence`, `intent` | the weights over every symbol (a small floor under those left out), summing to 1 | feed the noises, the random factors and the aura colour |
| `style.vector_noise`, `angle_noise`, `position_noise` (0-1) | the school's base moved by the vectors: each essence and intent pushes toward order or chaos (`process_params.json`) | how irregular the sigil is (below) |
| `style.rand_factor_1..5` (0-1) | hashes: 1 of school and name, 2 of the essence vector, 3 of the intent vector, 4 of reach and flow, 5 of the other four | every "random" choice of the drawing, so that it is the same every time |
| `style.color_1..3` | the first essence's colour (`essence_colors`), drifted a little by noise and factors; a darker core; an aura mixing the drawn essences' hues | fill, inner glow, outer glow |

The noises are the spell's temperament. Abjuration and Divination start at order (0), Evocation and Necromancy near
chaos; Fire, Lightning, Necrosis and Burst push toward chaos, Cold, Time, Metal, Protection and Knowledge toward
order. In the drawing:

- **vector noise** bends the lines (the shader's displacement) and, in a restless spell (mean noise of 0.5 or
  more), thins or drops the frame's secondary line groups;
- **angle noise** decides, group by group, whether symbols follow the frame's turning or stand upright, and how fine
  the bending is;
- **position noise** erodes the lines (how much of them is eaten away).

## 2. The art

All art is black line art on a transparent canvas; colour, glow and animation are added when drawn. The art
direction (what a symbol should look like, and how to make one) is in `database/sigils/art/art_direction_*.md`.

| Kind | Files (`art/raw/...`) | Canvas | What it is |
|------|-----------------------|--------|------------|
| School frame | `schools/<school>_level_<0-2>.svg` | 1000 x 1000 | The figure everything sits on, and the **places** for every other symbol. Drawn for levels 0, 1 and 2; made from the level 2 drawing for 3 to 9 |
| Essence | `essence/e_<name>_<version>_s100.svg`, `_s50.svg` | 100, 50 | The heart; the small one is a reduction, used as a secondary symbol |
| Intent, reach, flow | `intent/`, `reach/`, `flow/` `<name>_<version>_s50.svg` | 50 | The satellites |
| Runes | `ornamentation/runes/flair_rune_<letter>_<version>_<s,m,l>.svg` | 50 | An alphabet: the spell's name is written in the ornament places |
| Separators | `ornamentation/geo/` | 50 | Plain shapes standing for the spaces of the name |

### The school frame is the layout

A school has a frame for every level a spell is cast at, each richer than the one before: more lines, more places.
Those of levels **0** (cantrips), **1** and **2** are drawn by hand; those of levels 3 to 9 are made from the level 2
drawing ("Frames of the higher levels", below).

The frame's file has two kinds of layers:

- the **drawing** (`sigil_art`): its lines, in a main group and sub-groups. Sub-groups are the parts a spell may draw
  thinner or leave out;
- the **layout** (`symbols_layout`): one marker for every place a symbol can go. A marker's group says what kind of
  place it is; its position and turning are the place's. A group whose label has `_r_` marks places whose symbols
  may stand upright instead of following the turning.

| Place | Holds | In a frame |
|-------|-------|-----------|
| `essence` | the first essence (large) | 1, at the centre |
| `intent` | the first intent | 1 |
| `reach` | the reach | 1 |
| `flow` | the flow | 1 |
| `ornamentation_l` (full size) | the other drawn essences and intents, in turn; when the spell has none, the letters of its name. A frame with no such place (Abjuration, Divination) gives them three of its medium places | 0 to 5 |
| `ornamentation_m` (half size) | the spell's name in runes, a separator for each space | 0 to 16 |
| `ornamentation_s` (three tenths) | the same, smaller: the outer bands of writing | 0 to 72 |

`generate_processed_symbols.py` turns the raw files into `art/processed/`: clean SVG plus a JSON with the **topology**
(every place: x, y, rotation, whether it may stand upright) and the **entity map** (the drawing's groups and shapes,
each with a `random_group`: which of the spell's five random factors decide its fate). Only the highest version of a
symbol is processed. Processed files are kept in the repository; run the script (`make generate-symbols`) after changing raw art. Every
shape gets a global ID; a symbol whose art did not change keeps the IDs it had, so a run changes only the files of
the art that changed.

`lib/sigils.py` gathers the processed art for the page: every drawing once as an SVG `<symbol>`, the tables to find
them by name, the schools' topologies, the frames of the levels nobody drew, and each frame's **pen strokes** (`lib/sigil_strokes.py`: the frame's shapes
joined into the lines a hand would draw, for the drawing-in animation).

### Frames of the higher levels

`lib/sigils.py` makes the frames of levels 3 to 9 when it gathers the art, by the art direction's own rule: the base
figure and the core never change, complexity is built from **echo**, and a higher level has more writing.

- It finds the level 2 frame's **outline** (the lines reaching furthest from the centre) and the next line inside
  it. The two bound the frame's outer **band**, where the name is written in small runes; how far in the inner line
  is, as a share of the outline, is the band's ratio.
- A **band** more is that band again, one step larger (1 / ratio): the outline echoed, and the small rune places
  once more, further out, their runes larger by the same step. The name goes on being written in them.
- A figure whose outline has no line inside it to measure from (Conjuration's star: an echo of its band would run
  into its own points) gets **lines only**: the outline echoed closer, with no writing. So does a band that would
  make the frame wider than `max_scale` times the drawn one, where the core would get too small to read (the
  triangles and the six-pointed star, from their second band).
- A **rim** is the outline once more, just outside the last line: the closing line of the highest levels.

| Levels | Added to the level 2 frame |
|--------|----------------------------|
| 3 | a band |
| 4 | a band, a rim |
| 5 | two bands |
| 6 | a band, a rim, a band |
| 7 | a band, a rim, a band, a rim |
| 8 | two bands, two rims |
| 9 | a band, a rim, a band, two rims |

Every level has a frame of its own, so a spell cast with a higher slot grows by a line or a band each level.

The sigil's view widens by as much as the frame grew, so the frame fills the same share of the picture at every
level and the core gets smaller as the level rises. The echoed lines are part of the frame's pen strokes, so they
are drawn in with it. The settings are `process_params.json`'s `generated_tiers` (`levels`: each level's steps outwards, "band" or "rim"; the
steps, `max_scale`); a level that has a drawing of its own is never made.

## 3. Drawing a sigil

`buildSigilSvg` (in `template/default/script.js`) composes one SVG from the spell's parameters and the level it is
cast at, in layers, back to front:

1. **The frame**, shape by shape. A sub-group is left out when its seed (the mean of the random factors its
   `random_group` names) is 0.3 or less; in a restless spell its lines are rescaled by the vector noise.
2. **Essence**, **intent**, **reach**, **flow** in their places.
3. **Large ornament**: the second and third essences and the second intent, repeating in turn over the places; or
   the name's letters.
4. **Medium and small ornament**: the name in runes, over and over until the places are filled. A group of them may
   be turned upside down (its seed against random factor 4).

The same spell at a higher level is the same sigil on a richer frame.

The SVG is not shown as it is. It is rasterised into masks and painted by a WebGL shader, which adds the bending and
erosion of the noises, the colour and its slow shimmer; CSS adds the glow in the spell's second and third colours.
When cast, the sigil is **drawn in**: the frame along its pen strokes, then each symbol in the order essence,
intent, reach, flow, ornament (`code_map/html_sigil_gen.md`), with particles in the spell's colours, and it erodes
away at the end.

## 4. Where sigils are shown

| Where | What |
|-------|------|
| The Spellbook tool (`/tools/spellbook`) | The whole spellbook's page in a frame: a sigil on each spell's page, and the cast view |
| The Stage's "EFX: abilities and spells" Set | The **sigil player** (`services/spellbook_page.py`, kind `sigil`): the same code with no spell text, told which spell to draw (`sc.cast`) |
| Wherever a spell's rules are read in a Saga (building a character) | `SigilView` (plan 124): the sigil player told one spell, beside the spell's facts |
| `backend/scripts/sigil_sheet.py` | A contact sheet: any spells side by side, each with what it was drawn from; for judging changes |

The app's servers send only what draws (the pack's `sigil`: school, drawn symbols, reach, flow, style).

A spell read from a character's sheet (plan 128) shows its sigil the same way, in the entry's reader. In both
places the sigil opens large (plan 130, `spellbook/SigilButton.tsx`): drawn in again, with a choice of the level it
is cast at, which is where the frames of the higher levels are seen outside a game. Under it, a legend (plan 138,
`spellbook/symbols.ts`, `GET /api/spellbooks/symbols`) says what each symbol drawn means, from
`symbols_definitions.json`: a change to a symbol's description changes what readers are told, as well as what the
author reads.

In a list (the builder's spells) each spell has its sigil small and still beside its name (plan 134,
`spellbook/SigilThumb.tsx`): pictures made by one hidden player (`sigilPictures.ts`, the player's `sc.picture`), a
few at a time as the rows come into view, each cut to what is drawn and kept for the visit. A character sheet's
entries show theirs the same way (plan 136), and print them: every picture is asked for at once on paper pages
(`EagerSigils`), and with the ink saver they are dark lines on white.

## 5. Making sigils better: what to change

| To change | Change | Then |
|-----------|--------|------|
| What a spell is judged to be | `authored/PROMPT.md` (for every spell; `authored/EXAMPLES.md` beside it shows the judgements made, per symbol, and is made from the store), or the spell's entry through a new answer | `make spells-check ARGS=--all` (or only what changed), have the AI answer, `make spells-apply`, `make spells-build` |
| Entries that may be wrong | `make spells-doubts`: plain checks of every entry against its spell's words (`lib/doubts.py`: a damage kind not drawn, an essence the text never names, a reach far from the range line, a shape the range names) | have the AI answer the ones to change (`PROMPT.md`, "Doubts"), `make spells-apply`, `make spells-doubts ARGS=--keep`, `make spells-build` |
| Spells whose sigils look the same | `make spells-alike`: the different spells of one school and level that draw the same symbols, reach and flow (`lib/alike.py`) | have the AI tell apart the ones whose words allow it (`PROMPT.md`, "Alike"), `make spells-apply`, `make spells-doubts`, `make spells-alike ARGS=--keep`, `make spells-build` |
| The sigils of a book outside the catalogue (the Twilight Interview's spells, plan 137) | `backend/scripts/twinterview_sigil_data/vectors.json` through an answer (`PROMPT.md`, "Spells of another book"): the vector, and the school the spell would have | `make twinterview ARGS=--sigils` (the work file), have the AI answer, `make twinterview ARGS="--apply-sigils <answers> <model>"`, `make dnd-basic`; `sigil_sheet.py --template dnd_twinterview_lite` |
| How many symbols are drawn, how decided the vectors are, how strong the noises | `process_params.json`, `"authored"` (`floor`, `essence_top_ratio`, `intent_top_ratio`, `essence_top_max`, `intent_top_max`, `noise_gain`) | `make spells-build` |
| A school's or an essence's temperament, the essences' colours | `process_params.json` (`school_base`, `essence_factors`, `intent_factors`, `essence_colors`) | `make spells-build` |
| How a spell with no vector is estimated | `lib/learned.py` (its settings at the top) | `python backend/scripts/spell_vectors.py measure` before and after |
| What a symbol means | `symbols_definitions.json` | every vector is then out of date: `make spells-check` |
| A symbol's drawing, a frame, its places | the raw SVG (a new version), following the art direction | `make generate-symbols` |
| How rich the frames of levels 3 to 9 are | `process_params.json`, `"generated_tiers"` (`levels`: each level's steps, `max_scale`, the step sizes); or draw the level (`schools/<school>_level_<n>.svg`), which then replaces the made one | the page is made again when the server starts; `sigil_sheet.py --at <level>` |
| How a sigil sits in its space | a frame's `box` (`lib/sigils.py`, `_extent`: the extent of its lines), the page's `data-drawn-box` (`buildSigilSvg`), the player's fit (`services/spellbook_page.py`, `scFit`) | the page is made again when the server starts; `make sigil-sheet` |
| Which place holds what, the animation, the shader | `template/default/script.js` (and `composition_def.md`, `code_map/`) | the page is made again when the server starts |

Always look at the result: `make sigil-sheet ARGS="Fireball Shield"` (`backend/scripts/sigil_sheet.py`) with a few spells you know, before and after
(`--levels` draws each spell at every level from its own to 9: the frames, tier by tier).

## Rules

- Never edit `sigil_params` in the catalogue or the pack, nor a processed art file: change the source and rebuild.
- A sigil is a function of the spell and the level: no randomness that isn't one of the spell's own factors.
- Symbols are chosen by what the spell does in play, not by the words of its text (`PROMPT.md`).
