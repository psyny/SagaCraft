# Map painter asset recipe

Use the target style's own reference sheet. Design the silhouette before drawing the finish. A wide citadel with
terraces, a tall keep with a narrow footprint, and an open tent cluster should each read at map zoom. Once the
footprint and subject work, add materials, varied line weights or facet shading, and selected details. Keep the
view elevated and consistent, with light from the upper left.

## Make a small batch

1. Start with one asset that establishes the style and a second with a different silhouette. Review both at map
   scale before building the rest of the batch.
2. For painted artwork, attach the matching sheet to OpenAI ImageGen. Request a single fully visible isolated
   sprite with real transparency. Describe the main masses and the ground contact as well as the finish. Keep
   frames, horizon, text, baked spot shadows, and ground plates out of the sprite.
3. For inked SVGs, lay down the colour masses, draw the main contours, then add hatching and material marks.
   For Low Poly, project the geometry first and shade each face from its orientation. Let bevels, roof planes,
   and wall profiles carry the detail. [Style sheets and visual rules](MAP_ART_STYLES.md)

The Epic Fantasy batch used separate prompts for every landmark and landform. Its citadel, keep, and camp prompts
show how to specify the composition. The meadow, earth, and rock swatches were generated as separate opaque
overhead textures with even lighting and matching opposite edges. [Exact prompts from the batch](EPIC_FANTASY_PAINTED_SPRITES.md)

## Pack and verify

- Trim each transparent cutout with a small margin. Set its anchor where it meets the map. Keep the bottom outline
  open and set a soft foot fade for organic assets.
- For painted sprites, save a transparent WebP and an RGB mask for the three brush colours. Record the original
  palette and anchor in the manifest. SVGs can use the three palette variables directly.
- Keep the original PNGs. The Epic batch trimmed its cutouts before exporting them to WebP at about 650 pixels
  on the longest side. It packed the three terrain swatches as normalized luminance in a square RGB light map
  with matching borders so the shader could repeat them and apply the map's brush colours.
- Keep fire, surf, and other animation in the renderer. Reserve an uncluttered position for a live campfire.
  Check the assembled map as well as the isolated sprites, especially silhouettes, recolouring, and coast joins.
- On local maps, draw the footprint from overhead and center each object's anchor. Test detailed pen marks at tile
  scale. Include broad rock and canopy stamps as well as small foliage and litter. Inspect the cutout at the same
  size against both light and dark terrain and check for stray matte pixels around its outline.
  Draw the short form of a tall feature with a matching base and palette, such as a tree stump that retains its roots.
  Preview the short form next to a character token and check it restores when the token moves away.
- Add new brushes to Storybook. Development WIP packs can use that art until they get their own version.
  [File formats and preview pages](../map-painter-art.md)
