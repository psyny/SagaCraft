# 141 - Action effects: the Simplified style

Status: Done
Requirements: EFX-21, EFX-22, SET-155, RUL-95, TPL-59
Depends on: 139 (EFX - Actions, action kinds), 122 (using abilities)

## Goal

From the owner (2026-12-31): a sigil takes much work per spell. A simpler way to show that something was done:
an effect over the character, such as green lights for a rest, a plain circle with the level for a spell, something
that recalls blood for a Blood Gift. Defined by hand, easy to build, never the same twice.

## Design

### An effect (EFX-21)

`domain/action_effects.py` (pure): the catalogue of layers, the checks, the examples.

    {"name", "seconds": [low, high], "level": bool,
     "plays": [{"type": "kind" | "category" | "action", "key"}],
     "layers": [{"type", "blend": "light" | "solid", "start": 0..90, "length": 10..100,
                 "color": {"source": "picked" | "player" | "group" | "archetype", "color",
                           "light": [from, to], "hue": [from, to]},
                 "params": {key: [low, high] | a choice}}]}

- Fourteen kinds of layer: flame, fireball, wildfire, glow, circle, ring, rays, sparks (thickness, trail, flare),
  motes (shape, trail), drops, splashes, vines, mist, arcs. At most 6 in an effect.
- Every number is a range in its setting's own units; browsers get them as shares (0..1) of what the setting
  allows (`for_play`), and a play draws a value inside each, seeded by the use and the character, so every screen
  shows the same play and no two plays are alike.
- A layer's colour is resolved when it plays: picked, or the character's player's, its group's, or the colour of
  what was used; `color` is what is used when there is none. `light` and `hue` shift it, each a range: the
  browser sends the colour and both ranges to the layer's shader (`u_color`, `u_shift`), whose `tint(k)` gives the
  colour at a point of the range; each kind chooses its `k` (the catalogue's `shift` says it in words: the bands
  of a fire, edge to heart; a hash per particle, ray or flash). A shift kept as one number reads as that number all through.
- Nothing is derived from the action, and nothing reads a spell's sigil.

Kept in the table `action_effects` (`services/action_effects.py`; routes `/api/sagas/{id}/action-effects`, Saga
admins only). Template files carry them (TPL-59: `services/template_extras.py`).

### What an effect plays for (EFX-22)

Attached on the EFX page, in the effect's `plays`: the template's own keys, so actions hold nothing about effects.
`match` takes what was done (its action, its archetype's category, its kind) and gives the effect of the most
specific target. A target has one effect: saving `plays` takes those targets from the Saga's other effects.

### The colour of what was used (RUL-95)

An archetype's `data.color`, else its category's `color`. A category's colour is edited with the categories
(Template → Archetypes → Categories) and on EFX → Action effects, which lists every category in play; one a pack
brings isn't the Saga's document's, so its colour is kept beside them (`category_colors`) and read when the
template is parsed.

### On the Stage (SET-155)

`services/abilities.tell` tells Sets what was done with, besides its kind: `action` and `category` (the keys an
effect may be attached to), `tint` (the colour of what was used) and `targets`: each character it was done by
(several when a group's action triggered it on them, plan 144) with its cards on the live Stage and its player's
and group's colours (the group: the one an instance came with, else the character's active group, else its first).

EFX - Actions keeps with each use the effect that matches (`ctx.action_effects`, a book read once per request) and
renders the effects its fresh uses play. Its kinds' `style` is `sigil`, `simple` or `info`; the browser cascades
(`styleOf`): a sigil when the use has one, else its effect, else words. A Simplified use plays on each target's
card at once (none on the Stage, or the kind shown full screen: the middle, in a card's shape), over the kind's
film (the Set's setting, as for the other styles), the level at the centre when the effect says so, and the name on the card when the kind shows names.

### Drawing

Each kind of layer is a small fragment shader (`frontend/src/efx/actions/layers.ts`): value noise and fbm for
flame, fireball, wildfire and mist, distance fields with a glow falloff for circle, ring, rays and arcs, short loops of hashed
particles for sparks, motes and drops; a soft shoulder keeps bright light from clipping to flat white. One canvas
over the Set draws every play showing (`renderer.ts`: a viewport per character and layer, light added), so many
characters need one WebGL context. `resolve.ts` (pure) draws a play's values and colours. `make gpu-check` builds
every layer under each graphics backend.

## UX

- EFX → Action effects: a library (each effect with its layers' colours and what it plays for), ＋ New, From an
  example; below it, the colours of what is used. The editor: a preview that plays the effect on a sample card
  after each change (and again on demand), "Plays for" first, then the whole effect, then the layers in drawing
  order, each with its colour, its settings and its share of the time.
- In "Attach to", a target another effect has says so; picking it moves it.
- On a Stage no effect is tuned: the EFX - Actions Set's settings pick the style per kind (and its film), with a
  link to the page.

## Steps

1. Rules, table and migration, service, routes; template files.
2. What is told to Sets: targets, colours, keys; the Set's Simplified style.
3. The shaders, the renderer, the player; the Set's view.
4. The EFX page; the category colour.
5. Tests: `tests/test_action_effects.py`; `efx/actions/resolve.test.ts`, `saga/efx/ActionEffects.test.tsx`,
   `stage/sets/abilityEfx/AbilityEfx.test.tsx`.

## Not done

- A new Saga starts with no action effect: the built-in templates carry none.
- An effect plays on cards of the Actors Scene; a map's tokens show nothing.
