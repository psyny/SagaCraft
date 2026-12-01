# 93 - Describe a random environment by voice

Status: Done (2026-12-01)
Requirements: EFX-25, EFX-26, EFX-27, EFX-28, EFX-29
Depends on: 92 (random environments)

From the draft `docs/drafts/next_steps.md` ("Describe a random environment by voice"; the user's standing draft).

## Goal

The DM says, or types, the scene they want ("a quiet medieval harbour at dusk, with a storm offshore and warm
windows"), in English or Brazilian Portuguese.
- The words preselect the random environment's eight rows and add **refinements**: details the matrix can't say.
- The DM can change both, then Generate as before: the same recipe picks within the bounds, so ↻ varies the scene
  and keeps its identity.
- No model, no paid service: a small deterministic interpreter on the server, and the browser's own speech
  recognition.

## UX

- In the random environment window, **🎤 Describe it** opens a box:
  - the **language** (English / Português (Brasil)): the last one picked here, else the app's (English);
  - **🎤 Speak** / **■ Stop**: the browser's speech recognition, its text appearing live, editable. Where the browser
    has none, a line says to type;
  - **Read it** (or Enter). Stopping the microphone reads it at once.
- **What it understood**:
  - the rows it read from the words are picked and marked (🗣, the name in gold; the words in its tooltip);
  - the rest keep the DM's previous picks (or defaults);
  - picking another option in a marked row makes it the DM's.
- **Refinements**: a row of chips under the matrix (✕ takes one away) and **＋ Refinement…** to add one by hand.
- **Generate** sends the picks and the refinements. Both are remembered with the picks, so **↻** keeps them. On a
  Stage, the Stage shows it as before.

### Fewer steps (the user's note after the first build)

- **On top of the window**, always there: the **language** (remembered), **⌨ Describe in text** (the box, its cursor
  in it) and **🎤 Describe in voice**. The voice button listens at once, in one click: a red "Listening… say the scene,
  then Stop" bar, the words appearing live, and **■ Stop**, which reads them. Where the browser can't listen, the voice
  button is off and says so.
- **What was heard shows strongly**:
  - each pick from your words pops in with a gold glow, row after row, the row sweeping gold;
  - those picks keep a gold glow and a 🗣 badge, the row's name gold;
  - a gold line says "🗣 From your words: 6 rows, 2 refinements · change anything before Generate", or that nothing
    matched;
  - the refinement chips slide in after the picks, in gold.
  - Every new reading replays it. With reduced motion, only the marks stay.

### Every word counts; clouds (the user's second note)

- "A neon style Miami Vice sunset in a forest" gave a plain forest: Neon and Miami vice tied in Colours, so the row
  kept its previous pick. Now a tie goes to the **more specific phrase** ("Miami vice", two words, over "neon"), then to
  the one **said last**; only a row nothing spoke of keeps the previous pick (Energy, a scale, still takes its middle).
- **Colour words** count: pink, teal → Miami vice; lilac, peach, mint → Pastel; purple, gold, emerald → High fantasy;
  orange, amber → Earthy; green → Natural; blue → Icy; black → Dark (hints, one point).
- **The clouds' colour** from words: refinements White, Grey, Pink, Purple, Golden, Orange, Red, Blue clouds ("pink
  clouds", "nuvens roxas", "céu dourado", "red sky"); they set the sky's cloud colour and, on a near-clear sky, enough
  cover to see them.
- **The clouds' kind** from words: Wispy (cirrus), Fluffy (cumulus), **Flat** ("flat clouds", "cartoon", "storybook";
  "fairy tale" / "conto de fadas" asks for them too). One kind and one colour at a time (the last said).
- **Cirrus is the usual kind**: the recipe weights it first in every weather but rain and storms (storm banks there);
  the others come with their situations. New skies in the editor start with cirrus too; the built-in examples that
  had the old default keep Layered.
- **A new kind: Flat (storybook)** (`sky.ts` style 4): rows of round puffs on flat bottoms in two flat tones (lit, and
  a shade band underneath), edges one pixel soft, a paler row behind: no gradients, like the scenes' flat colours. The
  recipe favours them for Fantasy and Dream settings and Pastel and High fantasy colours (not in rain or storms).

## Design

- `domain/efx_describe.py` (pure):
  - `normalise` (case, accents, punctuation as clause marks);
  - `LEXICON`: entries of phrases (English and Portuguese; `*` ends a stem; plurals allowed) that give points to rows'
    options (3: the thing; 2: a strong cue; 1: a hint) and refinements, and what they give when negated;
  - `interpret(text, language, previous)`: phrases matched longest first, exact forms before plurals, each word once.
    A negation in the clause (English: no, not, without, …; Portuguese: sem, não, nenhum, …; a clause ends at
    punctuation and but / mas) gives the phrase's negated meaning ("no lightning" → no_lightning; "sem nuvens" → a
    clear sky), or counts against it.
  - A row's option is inferred when it alone has the most points. Energy, a scale, settles a tie in its middle,
    rounded up. Of two refinements that clash, the one said last stays. The language is the DM's pick, else detected
    from common words. Portuguese "no" (in the) never negates.
- `domain/efx_random.py`: `TAGS` (35 refinements), `check_tags`, `generate(choices, seed, tags)`.
  - Each refinement is a defined change to the recipe's result, applied in order, with its own dice (the same roll
    without them is the same scene): narrowing a range, requiring an effect, or taking one away.
  - Sky: clear sky, heavy clouds, distant storm (storm banks in the sky, the rain here faint), no lightning, full moon,
    no moon, big sun or moon, starry, aurora, light rays.
  - Air: heavy rain, light rain, no rain, thick fog, no fog, strong wind, still air, falling leaves, petals, fireflies,
    embers.
  - Land: warm windows, dark windows, a castle, ruins, a village, a river, a lake, waterfalls, no water, snowy peaks,
    a volcano, palm trees, pine trees, no trees.
- Routes:
  - `GET /efx/random` adds the refinements' names;
  - `POST /efx/random/describe` {text, language?, previous?}: {choices, inferred: {row: {option, words}}, tags,
    language};
  - `POST /environments/random` takes `tags`.
- Frontend:
  - `saga/efx/speech.ts`: the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, `pt-BR` / `en-US`,
    continuous, live results). It recognises on the device when the browser says it can (`available({processLocally})`).
    Its errors are said plainly (microphone blocked, nothing heard, no service).
  - `saga/efx/RandomEnvironment.tsx`: `Describe`, the marked rows, the refinement chips; the recipe ({choices, tags})
    is remembered and sent.

## Steps

- [x] Refinements in the generator; tests.
- [x] The interpreter, its lexicon (both languages), the labelled descriptions; tests.
- [x] The routes; tests.
- [x] The describe box, speech, marked rows, refinement chips, ↻ keeping them; tests.
- [x] The full suites, the app check, docs.
- [x] Fewer steps: language and the two ways on top, voice listening in one click; what was heard animated and marked.
- [x] Every word counts (ties to the specific, then the last), colour words, cloud colours and kinds; cirrus usual; flat
  clouds (shader); `make gpu-check`.

## Tests

- **A labelled set of 36 descriptions**:
  - 21 in English and 15 in Portuguese, most said in both languages: the draft's example; storms with and without
    lightning; a neon city in heavy rain; snowy peaks at sunrise; an enchanted forest with fireflies under a full moon;
    a wasteland; cosmic horror in space; a cloudless desert; a misty lake village with no wind; a pastel dream; a
    Miami-vice beach; a volcano; a cathedral with sunbeams; drizzle on a grey town; haunted fog over a river; northern
    lights; autumn leaves; a castle on a cliff; a desert without trees or water; a moonless starry night.
  - For each: the rows it must infer and exactly the refinements it must give, and an environment made from them.
- Equivalent English and Portuguese descriptions (13 pairs) give the same rows and refinements.
- **Negation**:
  - Portuguese "no" doesn't negate;
  - a storm without lightning stays a storm;
  - "not dark" isn't dark;
  - "but" ends a clause.
- **Ambiguity and missing words**:
  - a tie keeps the previous pick; Energy's tie is its middle;
  - an incomplete description keeps the previous picks (an unknown one: the default);
  - clashing refinements: the last stays;
  - capitals, accents, stems; the language detected;
  - every lexicon target is a real option or refinement.
- **Refinements change the scene**:
  - distant storm (storm banks, faint rain), warm windows and a castle on the same roll, no rain, falling leaves, no
    lightning, a full starry moon;
  - unknown refinements refused;
  - 200 random scenes with random refinements, all accepted by the catalog.
- **The routes**: describe (previous picks kept), Generate with refinements, unknown ones refused, players refused.
- **The window**:
  - typed in Portuguese: the rows picked and marked, a hand pick unmarking its row, a refinement removed and one
    added, Generate and ↻ sending them, the language remembered;
  - spoken (a stand-in for the browser's recognition): `pt-BR`, the live text, read when it stops.

## Checked

- Tests: the above; the whole backend and frontend suites, tsc, the build.
- In the app (Saga 4, the EFX page; the Chrome used offers speech recognition):
  - the draft's example typed in Portuguese picked Medieval, Coast, Natural, Calm, Dusk, Storm, Mundane, Gentle and the
    refinements Distant storm and Warm windows, the six rows it read marked;
  - Generate made a dusk harbour: a medieval town with warm lit windows reflected in the sea, a storm band on the
    horizon, faint rain.
  - Then "Random" was deleted.

- Fewer steps (in the app, Saga 4):
  - the top row (language, Describe in text, Describe in voice);
  - text: the box focused, the draft's example in Portuguese read: "From your words: 6 rows, 2 refinements", six
    glowing picks with 🗣, Natural and Mundane (not said) plain;
  - a frame mid-animation (Energy's pick popping, its row sweeping);
  - voice in a headless browser without a microphone: "The microphone is blocked for this site: allow it, or type the
    description".
  - Tests: Describe in voice disabled without speech, then listening in one click; the summary; the marked picks; a
    hand pick taking its mark away.

- Every word counts, clouds:
  - tests: the user's sentence in both languages (Miami vice, Forest, Golden hour), pink clouds over a fairy-tale
    castle (fantasy, pink, flat, a castle), golden sky with wispy clouds, fluffy white cartoon clouds, purple clouds
    over a neon city; a tie to the last said; cirrus the most common of 300 random skies, flat ones for fantasy and
    pastel and never for modern natural scenes; flat pink clouds generated;
  - `make gpu-check`: 99 checks, none failing (Metal, SwiftShader);
  - rendered: the sentence now a purple-to-pink sunset over magenta mountains and forest; flat pink storybook clouds
    over a castle; flat white clouds over a village.

## Changes from the draft

- **The app's language is English**, so a first description starts in English. The language picked is remembered in
  the browser, so a Portuguese-speaking DM switches once.
- **Refinements can be added by hand** too (＋ Refinement…), not only removed.
- **A row picked by hand** after reading loses its mark: it's the DM's.
- **The classifier trial** (TF-IDF and linear models) isn't built. The labelled set shows no recurring gaps the
  lexicon can't cover by adding phrases. It stays the next step if corrections show some.

## Not checked

- Real speech: a microphone in a browser (tests use a stand-in). Recognition quality depends on the browser and its
  speech service, and on-device recognition on its language packs.
- Firefox, which has no speech recognition: there it's typed.
- Long, rambling descriptions (the interpreter reads the first 1,000 characters).
