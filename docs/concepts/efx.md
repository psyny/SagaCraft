# EFX: environment effects

**EFX** are effects that help immersion on Stages: a sky behind the scene, rain over it, embers drifting up.
They're the DM's: built on the **EFX** page (top bar, DM only) and shown through **EFX Sets** on a Stage. The first
kind of EFX is the **environment**; sounds and other effects can join the EFX page later.

The Stage must stay readable and usable: EFX layers never catch clicks, and the foreground is meant to be light
enough to see through.

## Environments

An **environment** has three **layers**, back to front:

| Layer | Holds | Notes |
|-------|-------|-------|
| **Far background** | Sky, space, colours (plain or gradient), abstract light, a picture | Covers everything (opaque). |
| **Near background** | Landscape, fog, abstract light, a transparent picture | Between the far background and the Stage; can be **empty** (an environment with nothing here). |
| **Foreground** | Weather, fog, abstract light, a vignette | Over the Stage; procedural only. |

A Saga's environments go with its **Saga template** file (plan 41: export, built-in templates such as DnD Lite's Abstract
Cave and Dark Night), without uploaded pictures; a Stage's environment goes by name (see `rulesets.md`).

Each layer stacks up to four effects, drawn in order. Animated ranges use two handles on one track. Drag or
type either endpoint to define the range. Matching endpoints give a fixed value. Each animated range eases to
an independent value and holds before its next change. The effect’s **variation interval** sets the pace. At
0 seconds, animated ranges hold their midpoint. The clock coordinates those settings across screens.

In a **Landscape**, each feature has its own composition controls. Mountain height sets the tallest
ridge. **Height drop toward foreground** sets how much lower the nearest ridge is. Mountains and hills
each have their own fixed height and detail controls. Forest and settlement size ranges apply from back
to front, and a single layer uses the midpoint. Each forest and settlement **spread** selects where those
features are placed from left to right. **Inverse spread** reserves the selected span as open space.

Mountains, forests and settlements each have silhouette and haze colours. The colour and strength of
mountain vertical fog control how the foot of each ridge fades. Each landscape section has its own
variation interval for its animated ranges: mountain fog, hill haze, forest wind, settlement window
lights, and water current, direction and ripples. Older scenes start with the interval they already
used for the landscape. At 0 seconds, a section’s ranges hold their midpoints.

**Water in frame** is a fixed percentage. Waterfalls run into a narrow channel behind the forest and
settlement. Window lights have their own colour and optional bloom.

Older shared height and detail settings populate the mountain and hill controls. Older scalar sizes
work across all forest or settlement layers. Older tree-density and water-height ranges settle at their
midpoints. The composition seed picks the layout. Map weather height places the whole layer among map features.

### The effects

| Effect | Layers | Settings | Intensity |
|--------|--------|----------|-----------|
| **Colours** | far | plain, top to bottom, from the middle; two colours | — |
| **Sky** | far | dawn, day, dusk or night, sun or moon position and size, halo, moon phase, star field, cumulus, cirrus and storm banks, still clouds, drift and billow | cloud cover |
| **Space** | far | two nebula colours, stars, a planet (colour, size), drift | nebula glow |
| **Abstract** | far, near, fore | bokeh, aurora, silk, light rays, dust motes, caustics, ink bloom, constellations and prismatic arcs. Bokeh has round, polygonal, cat’s eye, soap bubble, heart, star and mixed apertures, with focus, depth, bloom and spread | amount |
| **Picture** | far, near | an uploaded picture (category "Environment pictures"), fill or whole, middle or bottom, slow drift | — |
| **Landscape** | near | alpine, mesa, karst and volcanic peaks, rolling hills, dunes and moorland, six forest options, five settlement styles, valleys, waterfalls, and reflective lakes, rivers or coasts | wind |
| **Fog** | near, fore | banks of fog sliding across: speed and direction, size of the banks, opacity, how low it lies, colour | density |
| **Weather** | fore | rain, storm, snow, hail, sandstorm, shaped leaves, curling wind, embers, dark motes, and fireflies. Stages also have petals, glowing spores, sea spray, and diamond dust. Controls include speed, opacity, depth, turbulence, and lightning | amount |
| **Vignette** | fore | colour, size | darkness |

Depth comes from layering: a slow, soft bokeh far away and a livelier one in front; mountains fading into the haze.
The landscape is drawn artistically (silhouettes, swaying pines, shimmering water); for a specific place, upload a
transparent picture for the near layer.

The catalog of effects lives on the server (`domain/efx.py`): the editor is built from it and every change is
checked against it. Adding an effect = a catalog entry + a renderer (`frontend/src/efx/effects/`).

The example menu includes Silver Falls, Lantern Citadel, Moonlit Pass, and Tidal Dream alongside the original seven environments,
and (plan 94) the Test Saga's: Abstract Night, Aurora Night, Cold Night, Desert and Other Planet, kept as data
(`domain/efx_examples.json`). The sky's moon is painted like the other effects: one flat tone, a few round craters, a
soft rim and a clean shadow for its phase.

## The EFX page

In **EFX → Environments**, the library shows a still of each composition. Open a card to edit it, create a blank
environment, or start from an example. The editor gives the live preview its own space. The scrollable controls hold
the layer stack and a separate settings card for the selected effect. Use **Pause motion** to inspect the composition
or **Sample Stage** to check the foreground over a map and cards. Fullscreen preview is available in browsers that support
it. Changes save automatically and show on every Stage using the environment.

The EFX page has three sections: **Environments**, **Map weather** (below) and **Fog presets** (how map Sets draw the
fog of war; see `locations.md`, "Fog presets").

## Effect files

(Plan 143.) One effect travels between Sagas as a small file. An open environment, map weather, action effect or
fog preset has **Export**; each of their lists has **Import…** (beside ＋ New), which makes a new one from a file of
its own kind and never replaces anything. A file leaves out the Saga's uploaded pictures (the setting comes empty)
and what an action effect plays for (attach it again where it lands). The server checks an imported effect like
any new one.

## Random environments

Plan 92. During play the DM may want "a stormy night over a medieval town, eerie" without building it. **🎲** beside
the environment list (the Stage's EFX control, an EFX Set's panel, the EFX page) opens a matrix: 8 rows of 8 options,
one pick each.

| Row | Options |
|---|---|
| Setting | Fantasy, Medieval, Ancient, Mythic, Modern, Post-apocalyptic, Future, Dream |
| Place | City, Countryside, Forest, Mountains, Coast, Desert, Space, Abstract |
| Colours | Natural, Pastel, Sober, Earthy, Icy, High fantasy, Neon, Miami vice |
| Mood | Calm, Joyful, Wondrous, Mysterious, Melancholy, Tense, Dramatic, Dark |
| Time of day | Dawn, Morning, Noon, Afternoon, Golden hour, Dusk, Night, Midnight |
| Weather | Clear, Breezy, Overcast, Fog, Rain, Storm, Snow, Dust |
| Magic | Mundane, Subtle, Fey, Arcane, Divine, Infernal, Primal, Eldritch |
| Energy | Still, Slow, Gentle, Steady, Lively, Restless, Wild, Frenzied |

**Generate** makes the Saga's environment named **Random** (replacing the last one). It isn't 100% random: each pick
narrows what the dice may choose. Place and Setting decide what's in the scene; Colours give every colour a band of
hue, saturation and lightness; Time of day lights them and sets the sky; Mood tints them and decides how dramatic it
is; Weather and Magic decide what falls, blows and glows; Energy how fast it all moves and how often it varies.
`domain/efx_random.py` holds the recipe; plan 92 has the table of what each row decides.

**Describe it** (plan 93): on top of the window, the language, **Describe in text** and **Describe in voice** (it
listens at once, one click). Instead of picking, the DM says or types the scene, in English or Brazilian Portuguese
("um porto medieval tranquilo ao anoitecer, com uma tempestade ao longe e janelas quentes"). The server reads it
(`domain/efx_describe.py`: a lexicon of phrases in both languages, negation, no model) into the rows it understood
(marked; the rest keep the DM's picks) and **refinements**: details the matrix can't say, each a defined change to the
recipe (a distant storm: storm banks in the sky, faint rain here; warm windows; a castle; no lightning; a full moon;
...). The picks it read pop in with a gold glow, row after row, and keep a 🗣; a line says how many rows and
refinements came from the words; when two options tie, the more specific phrase wins ("Miami vice" over "neon"), then
the one said last, and colour words count (pink, purple, golden...; "pink clouds" and "céu dourado" colour the
clouds). The DM adjusts both, then Generates; ↻ keeps the reading.

**Clouds** (the Sky effect): Cumulus, Cirrus (the usual: it fits most scenes, and new skies start with it), Storm
banks, Layered, and **Flat (storybook)**: round puffs on flat bottoms in two flat tones, no gradients, for scenes made
of flat colours and fairy tales. The voice is the browser's (Web Speech API): SagaCraft
only gets the text.

On a Stage the Stage shows it at once; on the EFX page it opens in the editor. To keep one, duplicate it (or rename
it: the next is a new Random). The picks are remembered in the browser as they're made: the window opens with them,
and **↻** makes another from them in one click.

## On Stages: the EFX Sets

A Stage has **one environment** (Build: the Stage panel's "Environment", or any EFX Set's panel; Play: the EFX
control in the Set bar). Those lists hold the Saga's environments only: map weathers are the maps' (plan 91). Its EFX
Sets are connected: each shows its own layer of the Stage's environment, and switching the environment changes them all.

| Set | Shows | When added |
|-----|-------|-----------|
| **EFX - Far background** | the far layer | at the back; covers the screen (interface) or the other Sets (canvas); no frame |
| **EFX - Near background** | the near layer | just above the far background |
| **EFX - Foreground** | the foreground | over the other Sets |

EFX layer Sets fill their whole box and let every click through (in Build only their title catches clicks, to move
them; pick them in the Set list too). Their own main toolbar starts hidden: their eye is on the Stage's **EFX control**
(the Set bar's EFX button, when the Stage has an EFX layer and its EFX control is on: the environment, an eye per layer,
"Environments →"; EFX Controls was a Set until plan 33). Players get
the layers' effects (pictures as signed URLs), never the environments' names or the DM's choices. With "reduce
motion" asked for by the system, effects are drawn once and stay still.

## Map weather

Plans 48, 87. **EFX → Map weather** (its own tab) holds the Saga's weathers for maps, in two lists (the toggle at its
top): **World maps** and **Local maps**. A map's **Weather** tool, in its editor or on a Stage (players see it live),
lists its kind's: a local map the local maps' weathers, any other map the world maps'. A map weather is an environment
of kind `weather` (world maps) or `local_weather` (local maps) with two layers (the same effects and editor as an
environment's):

| Layer | Holds | Drawn |
|-------|-------|-------|
| **At map height** (`near`) | Weather, fog; its **height** (0.1 to 4 tiles, 1 by default) | Among the map's things: over the ground, under what stands taller than its height, veiling what is lower (most near the ground): mist among the trees, leaves under the canopy, sand blown between the rocks |
| **Above the map** (`fore`) | Weather, fog, light, a vignette | Over everything, as weathers were before plan 87 |

It's previewed over a sample map of its kind (a world map from the front, a local map from above) with a pond and a few
trees: the layer at the map's height under the trees, the one above over them. Each list starts with its presets the
first time it's opened (`domain/efx.weather_presets`, `local_weather_presets`): world maps' clear, light rain, heavy rain
(its mist at the map's height), thunderstorm, light snow, heavy snow, snowstorm, sandy wind, sandstorm, mist (at the
map's height, among the trees), falling leaves, emberfall, ashfall; local maps' the same with a fog bank and fireflies,
their mists, blown sand, leaves and fireflies at the map's height. Then the DM adds, renames, edits and deletes them (a
map whose weather is deleted has none). Stages never show a map weather as their environment. Map weathers go with the
Saga's template like environments (their kind and height too).

Over a map (plan 49) its **weather** and **fog** effects are drawn in the map, not across the screen
(`frontend/src/maps/weather/`): every drop, flake or leaf falls toward a point on the map, in the painter's perspective
(a height goes up the screen, a little nearer the eye), and lands there: rain splashes, hail bounces, snow and ash
settle and melt away, leaves lie down, embers spark; falling flakes cast a shadow that sharpens as they near the
ground; storms strike lightning onto a ground point; fog banks drift over the ground. They move with the map when it
pans or zooms. Ash and embers are irregular flakes (embers glowing), snow has crystals. The weather's other effects (a
vignette, light) stay screen effects. A map opened in a weather shows it already falling; a change of weather sets in
gently. Still when maps aren't animated on the device.

Plan 87: it lands on **what is there** (`maps/weather/surface.ts`, from the painting: its things, its water and lava):

| Weather | On a thing (a tree, a roof, a wall, a feature) | On water | On lava | On other ground |
|---------|-----------------------------------------------|----------|---------|-----------------|
| Rain, storm | sprinkles off its top | ripples | a hiss of steam | a splash |
| Hail | a high bounce | a plop and ripples | steam | a bounce |
| Snow | settles on top (longer) | melts (a faint ripple) | steam | settles |
| Dark motes (ash) | settle on top | float | — | settle |
| Leaves | rest on top a while | float, drifting | steam, a spark | lie |
| Embers | a shower of sparks | steam | a glow | a glow, ash, a spark |

On a world map a thing's top is a dome over its foot (as wide as its picture: drops land higher near its middle, so on
the screen they land all over it), and above the map a ground mark behind a standing thing is hidden by it. A **local
map** is seen from straight above: drops fall the same way, onto their landing point; what they leave is round and
spreads along the ground, settled things lie flat, fog banks are rounder, and lightning strikes from above, its
branches forking along the ground. Lightning comes only from a storm above the map. The layer at the map's height
lands on the ground under the things (it's drawn under them), and the painter draws it there
(`painter/weatherPass.ts`: over the ground, under the sprites, then a veil over what stands lower than its height,
from the sprites' cover and height); on a map without painting it's drawn under the layer above.

## Action effects

(Plan 141.) What plays over a character when something is done, where a Stage's EFX - Actions Set shows that kind
of action as **Simplified** (`stages.md`, "EFX - Actions"). A sigil takes much work per spell; an action effect is
quick to build and says clearly that someone did something.

- **Built by hand**, on EFX → Action effects: nothing is derived, and nothing reads a spell's sigil. An effect is a
  stack of up to 6 **layers**: flame, fireball (a ball that burns, its flames licking upwards), wildfire (flames over
  the whole character: a few wisps at low intensity, a wall of fire at high), glow, magic circle, shockwave, rays,
  sparks (their thickness, the trail each leaves on its path, a star-shaped flare on each), motes (round, star,
  diamond, ring, skull, bone or heart; the trail each leaves on its path), drops, splashes (blood, water, any
  liquid: it bursts from a few spots, drops flying and falling), vines (vines, roots or tentacles that sprout from
  the bottom, grow up and wiggle: how many, how high, how thick, how much they sway), mist, lightning. The three
  fires are drawn the way games paint them: a plain shape (a teardrop, a ball, a row of tongues) pushed about and
  eaten away by noise that climbs, so its top breaks into licks, in a few crisp bands of colour (their Softness
  blurs the bands into each other); a fire comes and goes by being eaten away, never by fading. Later layers draw over earlier ones.
- A layer has its **colour**: picked, or taken when it plays from the character's player, its group, or what was
  used (the archetype's colour: its own, else its category's; `rulesets.md`), with a colour for when there is none,
  so one effect looks its own on every character. Two shifts change it, lighter or darker and hue, each a
  **range** that the layer runs through in its own way (the editor says how): a fire from its outer edge to its heart, a
  glow or a magic circle from its centre outwards, a shockwave as it grows, vines from root to tip, mist through
  its haze; every spark, mote, drop, splash, ray and lightning flash takes a colour of its own inside it. It plays
  for a share of the effect's time, and either adds its light or covers what is under it.
- Every number is a **range** (intensity, size, speed, chaos, how many): each play, and each character it plays on,
  draws its own values, so no two plays look the same. The effect's seconds are a range too.
- The whole effect: how long it lasts, and whether the **level** used is written at its centre (a cantrip: none).
  How dark the film behind it is belongs to the Stage's EFX - Actions Set, per kind of action.
- **Plays for**: the effect is attached here to an action of the template, an archetype category (every spell) or a
  whole kind of action. The most specific plays: the action's, else the category's, else the kind's. A target has
  one effect: attaching it to another moves it. Actions hold nothing about effects (EFX knows actions, not the
  other way). One action is picked from a list to search (plan 146): in sections by what the actions are like,
  alphabetical, each with what it is on and the archetypes it comes with. Only characters' actions are offered,
  since effects play over characters: a group's action shows the character actions it runs.
- **Examples** to start from (Spell cast, Healing light, Blood, Rest, Surge, Fireball, Wildfire, Lightning), and a preview that plays
  the effect on a sample card after each change.
- No effect is set up per Stage: a Stage picks the style of each kind of action, and its film, as for the other
  styles.

How: the catalogue of layers and the checks are `domain/action_effects.py` (the editor is built from it), the
effects `services/action_effects.py` (table `action_effects`); each layer is a small fragment shader
(`frontend/src/efx/actions/layers.ts`), and one canvas draws every play showing (`renderer.ts`,
`ActionEffectPlayer.tsx`): a new kind of layer is a catalogue entry and a shader, checked by `make gpu-check`.
Template files carry the effects with what they play for.

## Open points

- Sounds and music as EFX (ambient loops per environment, one-shot effects).
- Per-tab or per-scene environments (switching with the Actors Scene's tabs).
- Effects reacting to the Stage (lightning when the DM grabs attention…).
