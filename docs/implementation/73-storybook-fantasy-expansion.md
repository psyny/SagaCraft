# 73 - Storybook fantasy atlas expansion

Status: Done
Requirements: LOC-54, LOC-79, LOC-93, LOC-154, LOC-155
Depends on: 72-map-painter-themes

The Fantasy picker offers 36 scenery brushes, 74 features, eight routes and two boundaries through the
existing painting tools. The catalogue uses 125 palette-aware Storybook SVGs, including alternate silhouettes
and frames for moving parts.

- Draw woodland, marsh, cultivation, and landmark trees with the palette-aware Storybook ink and wash.
- Add boats, sea life, hazards, coasts, ports and inland pools. Place wakes and spouts as sprite parts.
- Draw distinct geology, underground cover, settlements, travel landmarks, sacred sites and ruins.
- Draw crystal fields, floating islands, mythical creatures and enchanted places. Reuse structures and vegetation
  as parts where their silhouettes belong.
- Give crystal facets a night light in the brush's Highlights colour. The crystal field and standalone spire share
  the same night artwork.
- Give crossings, waterways and fissures continuous profiles along their painted connections.
- Check each named brush and variation in the catalogue, preview the art, and run the app and shader checks.

Only Storybook supplies new art. Development WIP styles inherit the new brush definitions and sprites.

## Verification

- Regenerated all 125 drawings byte for byte and checked their references, anchors and registration in the Fantasy catalogue.
- Viewed the complete sprite sheet and rendered the new features and connected profiles in the app's map renderer.
  Tested square and hex connections and confirmed that all six sample animations stop with Animated maps off.
- The backend and frontend suites and production build passed. The GPU check passed on Direct3D 11, Vulkan and
  SwiftShader. Chrome's OpenGL GPU process crashed before it could create a painter WebGL context.
