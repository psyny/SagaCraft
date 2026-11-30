# 85 - Painted local floor finishes

Status: Done
Requirements: LOC-188
Depends on: 84-local-floor-joins-and-midday-light

Paint nine floor finishes from the Painterly Fantasy brief. Register them at encounter scale for flagstones,
oak planks, herringbone brick, cobbles, concrete slabs, sidewalk pavers, industrial concrete, alloy deck, and
steel grating.

Package the floor swatches in a shared texture with matched repeat edges and wrapped gutters. Keep the existing
brush IDs and align the painted details to their existing terrain boundaries. Use the brush palette to color
the finishes and sample soft relief for their lighting. Terrain transitions draw between painted finishes and
procedural terrain as before.

## Verification

- Chrome previews show each material in assembled Fantasy, Modern, and Future maps. The floor joins and
  lamp previews render on square and hex grids.
- The frontend and backend suites and production build passed. The GPU check passed on Metal and SwiftShader.
  OpenGL was unavailable on the test host.
