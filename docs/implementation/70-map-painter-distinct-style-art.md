# 70 - Distinct Low Poly and Epic Fantasy art

Status: Done
Requirements: LOC-54, LOC-79, LOC-93, LOC-94

## UX

A style switch uses the same saved brush keys, edges, feature variants, and chosen colours. A castle district has
one central fortress. At higher densities, surrounding buildings fill the district. Camps continue to animate at the
ground anchor. Low Poly and Epic Fantasy each follow their own reference sheet.

## Implementation

- Project Low Poly fortifications, settlement buildings, gates and furnished camps from shaped meshes into SVG.
- Generate Epic Fantasy landmarks and landforms with OpenAI ImageGen. Pack transparent WebP sprites with colour-role
  masks so the map's saved colours still apply. [Sources and prompts](../concepts/map-painter-styles/EPIC_FANTASY_PAINTED_SPRITES.md)
- Repeat painted grass, shale and earth light maps in world coordinates. Epic's ocean has breakers
  and a teal shelf. Lake ripples use smaller crests and lower foam.
- Project thick crenellations and stepped cliffs in Low Poly, with high buttressed walls and fractured stone ledges
  in Epic Fantasy. Apply a contact fade at the cliff foot.
- Document the art files, ground anchors, palette masks and material selections.

## Verification

- The production frontend build and 97 map tests passed. All 73 Storybook pack files matched their starting checksums.
- The browser rendered both styles on the same hex map and animated Epic's ocean and lake. The GPU check rendered all
  packs on square and hex grids with Direct3D 11, Vulkan and SwiftShader. OpenGL and Direct3D 9 were unavailable on
  the test machine.
