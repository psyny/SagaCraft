# 92 - Random environments

Status: Done (2026-12-01)
Requirements: EFX-21, EFX-22, EFX-23, EFX-24
Depends on: 18 (EFX environments), 90 (environment art: ranges, landscapes)

From the draft `docs/drafts/next_steps.md` ("Random environment effect"; the user's standing draft).

## Goal

The DM gets a new environment in a few clicks, during play, without building it. They pick what they want in a matrix
of 8 rows (categories) by 8 options. Generate makes an environment from those picks: each pick narrows the values
the dice may choose. On a Stage, it shows at once. It's kept as the Saga's "Random" environment: duplicate it on the
EFX page to keep one.

## UX

- **Where**: 🎲 next to the environment list in three places:
  - the Stage's EFX control (Play, the Set bar);
  - an EFX Set's panel (Build);
  - the EFX page's Environments (and in the editor while it shows "Random").
- **The window**:
  - a row per category, its name on the left, eight cells (an icon over its name: Colours show the palette's colours
    as a little wheel);
  - one pick per row (radio buttons);
  - 🎲 **Fill the rest** (random picks for the empty rows), **Clear**, and **Generate**, available once every row
    has a pick ("Still to pick: Energy" until then);
  - on a phone, each row's cells wrap four by four under its name.
- **Remembered**: the picks are kept in this browser (per Saga) as they're made, so the window opens with them. Once
  all eight are kept, **↻** beside 🎲 makes another from them in one click, without the window.
- **Generate** (or ↻): the Saga's "Random" environment is made again.
  - On a Stage, the Stage shows it (and every Stage showing it updates live).
  - On the EFX page, it opens in the editor.
  - Renamed, it's kept, and the next one is a new "Random".

## The matrix: what each choice means

| Row | Options | What it decides |
|---|---|---|
| Setting | Fantasy, Medieval, Ancient, Mythic, Modern, Post-apocalyptic, Future, Dream | settlements (castles and villages; ruins; cities; pagodas), how lit windows are and their colour, mountain and forest kinds, a planet in space, the flavour of dust (ash in the wasteland) |
| Place | City, Countryside, Forest, Mountains, Coast, Desert, Space, Abstract | the landscape: what's in it and how much (dense city, hills and a valley, dense forest, tall ranges with waterfalls, the sea, dunes and mesas), or a space scene, or abstract light on a gradient |
| Colours | Natural, Pastel, Sober, Earthy, Icy, High fantasy, Neon, Miami vice | every colour: per role (ground, haze, clouds, fog, water, lights, two accents, a gradient's top and bottom) a band of hue, saturation and lightness the dice pick in |
| Mood | Calm, Joyful, Wondrous, Mysterious, Melancholy, Tense, Dramatic, Dark | saturation and lightness, a tint (mysterious violet, melancholy blue-grey), how strong effects are, the clouds' kind, a vignette (tense, dramatic, mysterious, dark), fog |
| Time of day | Dawn, Morning, Noon, Afternoon, Golden hour, Dusk, Night, Midnight | the sky's time, sun or moon (midnight: none), where it is, stars, window lights, how light colours are, a warm blend at dawn, golden hour and dusk |
| Weather | Clear, Breezy, Overcast, Fog, Rain, Storm, Snow, Dust | the clouds (a wide band of cover, the kinds it favours, how dark), stars kept, what falls or blows (wind and leaves or petals, rain, a storm with lightning, snow or diamond dust, a sandstorm or ash or motes, fog banks; dust also lies low in the palette's haze) |
| Magic | Mundane, Subtle, Fey, Arcane, Divine, Infernal, Primal, Eldritch | the wonder on top, in two layers at most: motes; fey lights and fireflies or petals; auroras and starry bokeh; rays and soft light; embers and a red vignette; flowing silk and leaves; ink and green spores |
| Energy | Still, Slow, Gentle, Steady, Lively, Restless, Wild, Frenzied | how fast everything moves (winds, speeds, currents, cloud drift and billow, a landscape's wind) and how often ranges vary (still: 3 to 5 minutes; frenzied: 10 to 22 seconds) |

Animated settings come out as ranges (they drift while shown), and fixed ones as values.

**Clouds** vary from one roll to the next (the user's note after the first build: they didn't vary enough):
- the cover is a level picked in the weather's wide band (clear 0 to 30, breezy 10 to 60, overcast 60 to 100, ...),
  moved by the mood (joyful fewer, dramatic and melancholy more), drifting a little or a lot;
- the kind (cumulus, cirrus, layered, storm banks) is weighted by the weather and the mood, so each weather sees at
  least three kinds (a storm mostly storm banks);
- their size, height (cirrus high, storm banks low) and motion vary too;
- rain and storms darken them.

## Design

- `domain/efx_random.py` (pure):
  - `ROWS` (the matrix, with icons); `PALETTES` (bands per role); `TIMES`, `MOODS`, `WEATHERS`, `ENERGY`,
    `SETTLEMENTS`;
  - `check(choices)`;
  - `matrix()`: the rows, with each palette's swatch;
  - `generate(choices, seed)`: {name: "Random", far, near, fore}. The same picks and seed give the same environment.
    Each layer goes through `efx.clean_layer`, at most `MAX_EFFECTS` effects, never one weather twice.
  - Colours are picked in their band, then lit by the time of day, then blended toward a warm tint and a mood's tint.
    They are blended in RGB: rotating hues went through green.
- `services/environments.randomize`: checks the picks; makes or replaces the Saga's Stage environment named "Random".
- Routes:
  - `GET /efx/random` (the rows);
  - `POST /environments/random` {choices, seed?, stage_id?}: with a Stage, it shows it (not an undo step, as switching
    environments isn't); pushes to the Stages showing it.
- Frontend:
  - `saga/efx/RandomEnvironment.tsx`: `RandomMatrix`, `RandomEnvironmentButton` (🎲, ↻ and the window), `lastChoices`
    (localStorage `sagacraft.randomEnvironment.<sagaId>`);
  - used by `stage/StageControls.EfxControl`, `stage/sets/efx/EfxInspector.StageEnvironment` and
    `saga/efx/EnvironmentsPage`.

## Steps

- [x] The generator and the matrix; tests over every option.
- [x] The route and the service; tests.
- [x] The window, the buttons (Stage, Build, EFX page), remembered picks and ↻; tests.
- [x] Rendered results looked at and tuned; the app check; the full suites; docs.
- [x] Clouds varied more (cover, kinds, size, height, motion, darkness); a test; six rolls rendered.

## Tests

- Backend:
  - the matrix: 8 x 8, icons, swatches; wrong picks refused;
  - 564 sets of picks (every option at least once) make layers the catalog keeps as they are (≤ 4 effects, something
    behind the Stage, never one weather twice);
  - the same picks and seed give the same environment;
  - place, setting and time shape the scene (city buildings and night windows, ruins for the ancient, dense forests,
    dunes, the sea, space, abstract, night and midnight skies, golden hour);
  - weather, magic, mood and energy (storm, rain, snow, dust, fog; embers, fireflies, auroras, rays; the dark's
    vignette; still vs frenzied speeds and intervals);
  - colours (neon's magenta lights, sober greys, night darker than noon);
  - clouds over 60 rolls: cover spread (clear under 8 and over 20, breezy, snow), at least three kinds per weather,
    storms mostly storm banks, drifts from still to wide, sizes and heights spread, storm clouds darker;
  - the route: made, replaced, shown by a Stage, a renamed one kept, wrong picks and Stage refused, players refused.
- Frontend:
  - the window: 8 x 8 with swatches; Generate once all are picked; picks kept as they're made; ↻ with the same picks;
    reopened with them; Fill the rest and Clear;
  - the Stage's EFX control generating on its Stage.

## Checked

- Tests: the above; the whole backend and frontend suites, tsc, the build.
- Rendered (Saga 4, the EFX editor's preview), 8 contrasting sets of picks:
  - a fey forest at dawn; a neon city in the rain at night; arcane space at midnight; icy peaks at golden hour in
    snow; an ancient desert at noon in dust; a pastel dream; a wasteland at dusk with infernal embers; a mythic Miami
    coast at golden hour.
  - Tuned after looking at them:
    - space was garish: darker nebulas, gentler, constellations rather than auroras;
    - the icy peaks came out mint: warm and mood tints are blended now, not rotated;
    - the pastel dream washed out: a darker gradient top, stronger light;
    - the desert was bland: mesas, taller dunes, dust lying low;
    - magic stacked in three layers: two at most;
    - petals twice: one of each weather.
- Clouds: one set of picks (a medieval countryside, natural, calm, afternoon, breezy) rendered six times: a clear sky, a
  few high cirrus, scattered cumulus, a sky of small layered clouds, fuller skies.
- In the app (Saga 4):
  - on the EFX page: the window (picks, Fill the rest, Generate opened "Random" in the editor);
  - on "Table view" (live for the check): the EFX control's 🎲, Generate (the Stage showed "Random"), ↻ (another), and
    the window reopened with the eight picks.
  - Then Table view's environment (Stormy coast) and the live Stage (Journey) were put back, and "Random" was deleted.

## Changes from the draft

- **The eight rows** are Setting, Place, Colours, Mood, Time of day, Weather, Magic, Energy. The draft named four
  (setting, place, colours, mood) and asked for eight. Time of day, Weather, Magic and Energy are what the catalog can
  show most strongly.
- **Its options** keep the draft's (Fantasy, Modern, Future; city, nature as Countryside and Forest, abstract; pastel,
  sober, high fantasy, neon, Miami vice; calm, drama as Dramatic, dark), and complete each row to eight.
- **Icons** are emoji, and Colours show the palette's own colours.
- **↻** makes another from the same picks without opening the window, and **Fill the rest** fills the empty rows at
  random.
- **Picks are remembered** in the browser as they're made (the user asked for this during the build). The window opens
  with them, and ↻ uses them.
- **"Random" is found by its name**: renaming it keeps it; a Saga environment someone named "Random" would be replaced.

## Not checked

- Touch screens: the window on a phone (it wraps four cells a row), and ↻ with fingers.
- Every one of 8⁸ combinations by eye: the tests check them all build, and 8 were looked at.
- How emoji look on Windows and Linux (Apple's in the check).
