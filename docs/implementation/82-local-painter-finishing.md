# 82 - Local painter effects, lighting and terrain edges

Status: Done
Requirements: LOC-179, LOC-180, LOC-181, LOC-182
Depends on: 81-local-map-lighting-and-themes

## Goal

Make placed effects easy for the DM to find and switch, strengthen the role of lighting at night, and round
natural terrain transitions without changing the grid or the precision of built floors.

## UX

Effect markers appear in the map editor and with Select in a flat Stage map. The marker names its effect and toggles it
where the brush supports switching. Doors, Trees, and Rocks each have their own picker categories.

## Design

- Store the paused state per painted effect tile. The effect brush declares whether it can be toggled. The same
  state controls particles and light. Keep it through layer composition, fog, grid resizing, and undo.
- Darken local nights and use the sun's direction for ambient diffuse lighting and a short ground shadow.
  Use broad sprite relief for softer normals. Lava fields, pools, and streams emit subdued grid light.
- Smooth local organic terrain by the combined influence of surrounding tiles. Preserve exact edges for built
  flooring and use a visible contour around organic materials. Use Storybook's flowing-crust lava river material.
- Generate fresh overhead tree crowns and bases and a set of rocks and low scree from the Painterly Fantasy brief.

## Verification

- Backend tests cover state changes, brush eligibility, fog, and undo. Frontend tests cover light sources and
  contact shadows, ambient direction, and the Stage Select controls.
- The production build passed. The shaders compiled on Chrome with Metal and SwiftShader. The host's OpenGL
  backend was unavailable.
- Chrome previews show the new trees and rocks, the dark scene with lights on and off, lava lighting nearby
  ground, and round land and shore contours on both grid types.
