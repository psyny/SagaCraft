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

Each layer stacks up to 4 **effects**, drawn in order (↑ ↓ change it). An effect is a kind from the catalog with
its settings. Animated effects also have:

- an **intensity range** (0–100: what it drives depends on the effect: cloud cover, how much rain, the wind in a
  landscape's trees, a nebula's glow…),
- **changes every** N seconds (0: steady, at the middle of the range): every N seconds the intensity eases to a
  new value inside the range, then holds. It follows the clock, so every screen shows the same storm at the same
  time. Rain between 30 and 50 changing every 60 s keeps a long scene alive without anyone touching it.

### The effects

| Effect | Layers | Settings | Intensity |
|--------|--------|----------|-----------|
| **Colours** | far | plain, top to bottom, from the middle; two colours | — |
| **Sky** | far | time of day (dawn, day, dusk, night), sun or moon and its height, stars, cloud colour, wind | cloud cover |
| **Space** | far | two nebula colours, stars, a planet (colour, size), drift | nebula glow |
| **Abstract** | far, near, fore | bokeh, aurora, silk, light rays, dust motes; two colours, size, speed | amount |
| **Picture** | far, near | an uploaded picture (category "Environment pictures"), fill or whole, middle or bottom, slow drift | — |
| **Landscape** | near | mountains, hills, forest, water, buildings; silhouette and haze colours, height, variation | wind |
| **Fog** | near, fore | banks of fog sliding across: speed and direction, size of the banks, opacity, how low it lies, colour | density |
| **Weather** | fore | rain, storm (with lightning), snow, hail, sandstorm, leaves, wind, embers (short bright strokes), dark motes, fireflies; wind, size, **chaos** (gusts and swirls), **length** (of streaks: rain, hail, wind, embers, sand), colour | amount |
| **Vignette** | fore | colour, size | darkness |

Depth comes from layering: a slow, soft bokeh far away and a livelier one in front; mountains fading into the haze.
The landscape is drawn artistically (silhouettes, swaying pines, shimmering water); for a specific place, upload a
transparent picture for the near layer.

The catalog of effects lives on the server (`domain/efx.py`): the editor is built from it and every change is
checked against it. Adding an effect = a catalog entry + a renderer (`frontend/src/efx/effects/`).

**Examples** to start from (our own): Starry night, Stormy coast, Deep space, Autumn forest, Desert noon, Ember cave,
Dreamscape.

## The EFX page

EFX → Environments: the list (＋ New, From an example…), and for the picked one: its name, Duplicate, Delete, a
**live preview** (the three layers as on a Stage, with an optional **sample Stage** ghost between the near layer and
the foreground to judge readability; full screen), and the three layers' effects with their settings. Changes save
by themselves and show at once on every Stage using the environment.

The EFX page has three sections: **Environments**, **Map weather** (below) and **Fog presets** (how map Sets draw the
fog of war; see `locations.md`, "Fog presets").

## On Stages: the EFX Sets

A Stage has **one environment** (Build: the Stage panel's "Environment", or any EFX Set's panel). Its EFX Sets are
connected: each shows its own layer of the Stage's environment, and switching the environment changes them all.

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

## Open points

- Sounds and music as EFX (ambient loops per environment, one-shot effects).
- Per-tab or per-scene environments (switching with the Actors Scene's tabs).
- Effects reacting to the Stage (lightning when the DM grabs attention…).
