# Oblique Fantasy — Art Style Specification

Oblique Fantasy combines traditional fantasy illustration, sophisticated digital oil painting and plan-oblique projection. It is designed for grid-based tabletop maps, balancing artistic richness, environmental depth and tactical readability.

**Simple geometry. Complex shading. Clear boundaries. Oblique depth.**

## 1. Visual identity

| Attribute | Specification |
|---|---|
| Rendering technique | Hand-painted digital oil illustration |
| Perspective | Plan-oblique, single-axis projected height |
| Geometry | Simplified, recognizable, substantial shapes |
| Contours | Strong, dark, organically irregular outlines |
| Shading | Complex, multilayered, semi-realistic |
| Textures | Painterly, material-specific brushwork |
| Colors | Rich, natural, moderately saturated |
| Lighting | Warm highlights, cool shadows, soft ambient occlusion |
| Detail density | Medium-high, subordinate to shape readability |
| Atmosphere | Classical high fantasy, grounded and immersive |
| Visual priority | Tactical readability before environmental realism |

## 2. Projection and perspective

- Use plan-oblique projection rather than conventional isometric projection.
- Preserve the horizontal and vertical axes of the ground plane.
- Keep square footprints square and rectangular footprints rectangular.
- Project object height exclusively toward the top of the image.
- Reveal front-facing vertical surfaces, particularly on walls, buildings, pillars and furniture.
- Use a consistent height projection factor across all assets.
- Avoid vanishing points, camera rotation, diagonal ground axes and perspective convergence.
- Allow artwork to extend beyond its logical footprint to represent height.

The projection can be expressed as `screenX = worldX` and `screenY = worldY - k * height`, where positive world Y points down and `k` is a shared projection factor. The ground grid remains undistorted.

The dungeon reference establishes the desired visual direction, although individual assets should follow stricter geometric consistency than the reference image itself. The exact projection factor remains to be standardized.

## 3. Shape language and contours

- Use large, substantial, clearly defined forms recognizable even at small rendering sizes.
- Simplify primary geometry without simplifying material rendering.
- Use dark charcoal, deep brown or material-tinted outer contours.
- Keep outer contours stronger than internal detail lines.
- Use slightly irregular, hand-drawn edges instead of mechanically perfect outlines.
- Define structural subdivisions through thinner lines and painterly shading.
- Clearly separate neighboring materials and terrain types.
- Avoid exaggerated cartoon proportions, excessive ornamentation and fragmented silhouettes.

## 4. Painting and shading

- Use multilayered highlights, midtones and shadows.
- Incorporate subtle, visible directional brushstrokes.
- Create depth through tonal variation within individual shapes.
- Use warm highlights and cooler, desaturated shadows.
- Apply localized ambient occlusion in crevices, joints and overlapping surfaces.
- Use soft transitions within surfaces and sharp transitions between distinct objects.
- Represent weathering, imperfections and natural material variations.
- Keep textures controlled and intentional rather than uniformly noisy.

**The geometry should be stylized, but the materials should feel believable.**

## 5. Material representation

| Material | Rendering guidance |
|---|---|
| Stone and rock | Large fractured masses, irregular masonry, beveled edges, cool crevices, warm highlights and subtle mineral variation. |
| Wood | Clearly defined planks and beams, directional grain, worn edges, warm brown tones and deep structural joints. |
| Vegetation | Large readable foliage clusters, layered leaf masses, deep green shadows and selective yellow-green highlights. |
| Grass and soil | Broad painterly color variation, occasional grass tufts, scattered imperfections and restrained surface detail. |
| Water | Rich blue-green tones, layered depth, painterly reflections, controlled ripples and clearly defined shorelines. |
| Metal | Defined silhouettes, concentrated highlights, dark recesses, subtle oxidation and restrained reflectivity. |
| Fabric | Broad folds, soft tonal transitions, visible seams, rich colors and recognizable material thickness. |
| Roofing | Distinct structural slopes, layered tiles or shingles, clear ridgelines and natural weathering. |

## 6. Asset generation requirements

Assets will be assembled dynamically inside a map editor.

| Asset category | Requirements |
|---|---|
| Terrain textures | Seamlessly tileable, no projected height, no prominent repeating features |
| Props and furniture | Isolated, transparent background, consistent projection and scale |
| Trees and vegetation | Defined silhouettes, consistent ground anchors |
| Buildings | Predictable rectangular footprints, projected roofs and façades |
| Boundary walls | Consistent thickness, height and connection points |
| Cliffs | Clearly separated upper surfaces, vertical faces and lower boundaries |
| Roads and rivers | Flat ground-plane geometry, seamless connections |
| Stairs | Clearly communicated elevation changes, grid-aligned geometry |
| Light sources | Prefer separate illumination and object layers |
| Shadows | Prefer separate cast-shadow layers where possible |

All individual assets should have:

- No baked-in grid.
- No text, labels, borders or watermarks.
- No unnecessary surrounding scenery.
- No clipped silhouettes.
- Consistent lighting direction and visual scale.
- Transparent backgrounds, except for terrain textures.
- Clearly identifiable ground footprints.

## 7. Master AI generation prompt

> Create a professional fantasy tabletop map asset in the Oblique Fantasy art style.
>
> **Art direction:** Combine traditional hand-drawn fantasy cartography with sophisticated digital oil painting. Use large, simplified, recognizable shapes defined by strong, dark, organically irregular contours. Apply complex, multilayered painterly shading within these shapes.
>
> Maintain semi-realistic material representation within stylized geometry. Use visible but controlled brushwork, nuanced tonal transitions, natural material textures, subtle weathering, warm highlights, cool shadows and localized ambient occlusion.
>
> The artwork should feel rich, grounded, handcrafted and evocative of classical high fantasy.
>
> **Projection:** Use plan-oblique projection with an undistorted square ground plane. Preserve horizontal and vertical ground axes. Project vertical height exclusively upward along the image's vertical axis, revealing front-facing vertical surfaces.
>
> Maintain consistent height projection across all objects. Do not rotate the ground plane, introduce vanishing points or use conventional isometric projection.
>
> All objects must retain predictable ground footprints suitable for placement on a square tabletop grid.
>
> **Shape and readability:** Prioritize strong silhouettes, clear material boundaries, substantial shapes and recognizable structural features.
>
> Keep external contours stronger than internal details. Use painterly shading to communicate material depth and complexity without compromising the clarity of the underlying geometry.
>
> Surface detail must enrich the artwork without obscuring its primary shapes.
>
> **Lighting:** Use consistent, soft directional lighting from the upper-left. Combine warm illuminated surfaces with cooler shadows. Emphasize structural depth through ambient occlusion and localized contact shading.
>
> Avoid dramatic environmental lighting or long baked-in cast shadows that would prevent the asset from being reused in different environments.
>
> **Production requirements:** Generate clean, reusable game assets suitable for a modular tabletop map editor.
>
> Use a transparent background for standalone objects and seamless tiling for terrain textures. Preserve the entire object silhouette and maintain consistent scale, projection and rendering quality.
>
> Do not include grids, text, labels, watermarks, decorative frames or unrelated environmental elements.
>
> **Core principle:** Simple geometry. Complex shading. Clear boundaries. Oblique depth.

## 8. Negative prompt

> Conventional isometric projection, rotated ground axes, perspective convergence, vanishing points, cinematic camera angles, inconsistent object projection, distorted footprints, photorealism, realistic 3D rendering, plastic surfaces, low-poly geometry, pixel art, vector illustration, flat coloring, simplistic cartoon shading, cel shading, children's book illustration, watercolor bleeding, excessive microdetail, noisy textures, blurry silhouettes, indistinct terrain boundaries, excessive bloom, heavy atmospheric fog, exaggerated cast shadows, baked-in grid, text, watermarks, decorative borders.

## 9. Quality control checklist

- [ ] Ground footprint remains compatible with a square grid.
- [ ] Height is projected upward along a single axis.
- [ ] Projection is consistent with other Oblique Fantasy assets.
- [ ] Silhouette is recognizable at gameplay scale.
- [ ] Material boundaries are clearly defined.
- [ ] Outer contours are stronger than internal details.
- [ ] Shading is rich and painterly rather than flat.
- [ ] Textures communicate recognizable materials.
- [ ] Lighting is consistent with other assets.
- [ ] Surface details do not compromise readability.
- [ ] Asset can be combined seamlessly with other assets.
- [ ] No unnecessary background, grid or baked-in environmental lighting.

## 10. What makes Oblique Fantasy distinct

- **EpicFantasy:** Emphasizes atmosphere and cinematic environmental rendering. Oblique Fantasy prioritizes structural clarity and spatial consistency while retaining sophisticated painting techniques.
- **StoryBook:** Uses gentler shading and more playful shapes. Oblique Fantasy uses complex material shading, grounded proportions and substantially richer rendering.
- **LowPoly:** Communicates depth through geometric facets. Oblique Fantasy communicates depth through painterly shading and illustrated surfaces.

## 11. Production defaults and reference

The exact height projection factor should be standardized before generating the entire asset library. Upper-left lighting is a proposed default. Neither is an inherent requirement of the art style, but both should remain consistent across modular assets.

Use the approved dungeon illustration (the underground stone sanctuary with connected rooms, pillars, a ritual chamber, a central chasm and a turquoise cavern pool) as the primary visual reference alongside this written specification. When prompting an image model, supply that image as a style reference if available. Its composition is illustrative rather than a mathematically exact projection template.

The logical grid defines reality; the projection defines appearance.
