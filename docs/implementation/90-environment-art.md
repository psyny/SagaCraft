# 90 - Environment art and editing

Status: Done
Requirements: EFX-4..6, EFX-16..19
Depends on: 18-efx-environments, 87-map-weather-layers-and-two-grids

## UX

- Browse rendered stills in the environment library. In the editor, keep the composition visible while the layer stack and effect settings cards scroll in their own pane. Offer a sample Stage and a pause control.
- Give numeric effect settings two handles on one track, with keyboard and numeric entry. Coincident handles hold a value. The variation interval configures the clock, and the landscape seed chooses a composition.
- Show settings for the selected styles and features. Provide examples that demonstrate the new palettes and motion.

## Design

- Extend the server catalog and validation to accept either a scalar or two endpoints for numeric visual settings. Sample each setting with its own seed on the effect's existing clock. Preserve scalar values from older environments and templates.
- Render evolving settings without restarting the simulation. Keep movement phases continuous as rates change. Gallery stills use each range’s midpoint and release rendering resources after painting.
- Reuse Canvas 2D and WebGL for layered terrain, reflective water, sky lighting and clouds, weather and abstract styles. Extend the map renderers for the shared weather settings and keep map-specific landing behavior.

## Checks

- [x] API, template round trip, player view and client variation regression checks.
- [x] Full backend and frontend suites passed with 285 backend tests and 426 frontend tests. The production build passed.
- [x] GPU checks passed on Metal and SwiftShader. OpenGL was unavailable on the test machine.
- [x] Chrome review covered the rendered library, deep links, independently scrolling settings at desktop and mobile widths, create and duplicate, autosave, the local map weather preview, and a player’s live Stage with reduced motion. The art review covered every cloud style and all Stage weather renderers.

## Visual refinements

- Mountain profiles keep their fine surface strokes and snow lines. Broad hanging facets were removed.
- Cumulus, layered skies and storm banks use horizontal masses with flatter bases, broken edges and directional light. Cirrus uses the same ribbons as before.
- Embers use irregular cinders, hot edges, halos and fading trails.

## Landscape composition

Terrain, forest and settlement geometry is seeded and cached between layout edits. Mountains and hills have
separate height and detail controls. Each mountain profile is normalized to its assigned peak height, with
a fixed reduction toward the foreground. Forest and settlement size ranges map from back to front. Spread
selects horizontal placement. Legacy height and detail use their midpoint in both terrain sections.
Legacy density and water-level ranges also use their midpoint. Colour overrides inherit their palette until set.

Mountains, hills, forest, settlement and water each have their own variation interval. Mountain fog and
hill haze use cached overlays clipped to their terrain, with animated opacity. Forest and settlement layers
interleave by depth. Window lights have their own colour and optional bloom. Water integrates its signed
current direction. The waterfall and its downstream strip draw before trees and buildings.
