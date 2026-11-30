# Painterly Fantasy asset production

The [Painterly Fantasy brief](../../drafts/localmap_refs/painterly_fantasy/PainterlyFantasy.md) sets the projection,
material treatment, and footprint rules. This pack lives in
`backend/sagacraft/map_painter/styles/painterly_fantasy/`. It provides 125 catalog entries that use an original ground detail
texture, procedural materials, and 63 transparent cutouts. Each cutout has a palette mask and a normal map.

## Generation prompts

The initial raster sources were made with the built-in image generation tool. Each subject was commissioned in a
square, transparent 3 × 3 sheet with independent cells, centred anchors and clear gutters. The prompts specified a
vertical 90° orthographic view, exact plan geometry, dark charcoal-brown contours, layered oil brushwork, warm upper-left
lighting, and cool shadows. The sheets have no text, grid, broad cast shadows, staging background, or vertical faces.
Each object was asked to fit within 72% of its cell. Use the following rows in the same order when preparing named
replacement sheets for the importer.

| Sheet | First row | Second row | Third row |
|---|---|---|---|
| Wilderness | Broadleaf oak crown, matched oak trunk cross-section and roots, compact pine crown | Matched pine trunk cross-section and roots, mossy boulders, hawthorn clump | Fern, pebble chips, fallen oak leaves |
| Dungeon | Round pillar cap, closed ironbound chest lid, scribe tabletop with parchment and a mug | Barrel lid, single bed with an off-white pillow, brazier rim with coals | Carved altar top, parallel stair treads in a rectangular footprint, loose masonry chips |
| Town | Terracotta symmetrical gabled roof, slate cruciform chapel roof, circular fountain | Striped market canopy, timber dock deck with post caps, empty rowboat | Braced crate lid, tavern tabletop with two mugs, cluster of courtyard weeds |
| Modern | Blue compact sedan, off-white delivery van roof, green dumpster lid | Ribbed warehouse roof with skylights, industrial forklift plan, concrete picnic table | Rooftop air conditioner grille, scattered cardboard and paper, sidewalk weeds |
| Future | White and teal shuttle, rust-red science rover roof, hexagonal habitat roof | Laboratory bench with samples, ribbed cargo pod lid, reactor cap with a cyan ring | Horizontal console, low purple alien fern, luminous mineral fragments |
| Trees | Silver birch crown, birch trunk cross-section and flared roots, drooping willow crown | Willow trunk cross-section and roots, cedar crown, cedar trunk cross-section and roots | Copper beech crown, beech trunk cross-section and roots, bare snag |
| Rocks | Granite boulders, blue slate slabs, chalk limestone | Black obsidian, red sandstone, glacial boulders | Angular scree, smooth river stones, scattered slate gravel |

For the dungeon specify centered circles, a consistent horizontal stair footprint, and zero visible shafts, furniture
sides, or risers. For the town specify symmetrical gable slopes with equal projected widths, roof ridges at their plan
coordinates, and horizontal wood surfaces with only the caps of posts visible. Trace the proposed footprint before
accepting each cutout.

The first Wilderness and Trees sheets required a second pass for transparency. The edit preserved reading order,
designs, and gaps in the crowns, cleaned the PNG alpha, and gave the tree cells wider clear gutters.

For the ground detail, ask for a seamless square diffuse texture of neutral warm-gray granulation with fine grass-like
impasto and broad directional brushwork. Keep lighting even across the canvas and leave the full surface free of distinct
objects, material boundaries, and baked grid marks.

## Packaging and review

Run the importer with the original sheets in the order below. The ground detail remains a separate image.

```sh
python backend/scripts/import_painterly_fantasy_art.py wilderness.png dungeon.png town.png ground.png modern.png future.png trees.png rocks.png
```

The importer crops each cell, registers the tree anchors, writes palette masks and lossless terrain detail, and blends
the ground detail's wrapping edges. The importer builds deep, broad bevels from the cutout's silhouette and adds
smoothed surface detail. Foliage crowns taper over a wider portion of their height field. If tree centres move in
a new source sheet, record their coordinates in the importer
before rebuilding. Check that each base and crown share a ground point even after rotation and resizing.

Use the running app's painter preview to check an assembled scene and the character cutaway at encounter scale.

- [Wilderness](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=wilderness&gridlines=1)
- [Tree cutaway](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=wilderness&cutaway=1&gridlines=1)
- [Dungeon](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=dungeon&gridlines=1)
- [Town](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=town&gridlines=1)
- [Modern](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=modern)
- [Future](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=future)
- [Lighting with a closed door](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=lighting)
- [Lighting with an open door](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=lighting&door=open)
- [Lighting with the painted light off](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=lighting&lights=off)
- [Relief with light from the left](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=relief)
- [Relief with light from the right](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=relief&side=right)
- [Future road at night](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=future&hour=22)
- [Organic terrain transitions](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=edges)
- [Lava at night](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=lava)

## Painted floor, rock, and wall finishes

The built-in image generator used the primary Painterly Fantasy reference for brushwork. Pack the floor sheet
with a square overhead bedrock swatch and a two-by-two wall pigment sheet.

```sh
python backend/scripts/import_painterly_fantasy_floors.py floor-swatches.png bedrock.png wall-pigments.png
```

The importer registers repeating edges and packs the swatches with wrapped gutters. It writes
`backend/sagacraft/map_painter/styles/painterly_fantasy/floor-finishes.webp`. The catalog's
`art.floor.sample` follows reading order, starting at 1. Bedrock uses slot 10. `art.floor.span` sets each
swatch's width in map tiles. The wall sheet supplies slots 11 to 14 in reading order: dressed limestone,
fired terracotta, cast concrete, and matte brushed metal. Each wall pigment is a continuous flat surface.
The same importer bakes `floor-relief.webp` from the traced joints in `backend/scripts/painterly_floor_joints.py`.
Trace new structural joints after replacing a terrain swatch so they align with its finished repeat. Bedrock
relief follows only the branching fissures. The wall shader supplies the bond, coping and bevels separately.

[Floor preview](http://localhost:3100/painter-check.html?style=painterly_fantasy&scene=floors)

### Floor sheet prompt

```text
Create one high-quality 3 by 3 texture atlas for SagaCraft's original Painterly Fantasy tabletop battle map, square 1536 px or greater. Use the supplied ref only for richly layered oil brushwork, dark organic stroke language and nuanced surfaces. All nine textures are strict vertical 90-degree orthographic plan. Each fills its own equal third of the canvas as a borderless raw material sample, straight vertical and horizontal transitions exactly on the thirds, full bleed, no gutters, no titles, no props, no walls, no gaming grid, no light pool or cast shadows. Use very even diffuse light, restrained contact shading at joints and no large-scale light gradient. Keep each swatch internally consistent at its edges so it can repeat. Deliberately vary the shapes and markings within each swatch so repetition is less obvious.
Reading order:
1 row left: old dungeon flagstones, broad uneven rectangular floor stones in a mixed ashlar bond, chipped corners, hairline fractures and hand-brushed olive gray, ochre and muted slate; approximately five stones across, mostly clean.
1 row middle: aged oak plank interior floor, horizontal planks of varying lengths with staggered joints, six to ten boards in height, flowing wood grain, occasional small knots and hand-hewn edges, varied mid warm umber tones.
1 row right: old hearth brick floor, small long terracotta bricks laid in herringbone, mottled faded red and earthy ochre, thin darker mortar, no focal shapes.
2 row left: medieval town cobbles, small irregular rounded warm gray stones with individually drawn contours, close fitted, sparse moss chips in a few crevices, almost flat surfaces.
2 row middle: worn poured concrete slabs in broad staggered sections with thin expansion lines, chalky warm gray, broad trowel strokes, a few aggregate flecks and shallow spalls, subtle wear and repairs.
2 row right: sidewalk paving in staggered lighter stone blocks, flattened fine grit, cooler taupe with sparse scuff marks, no curbs or paint.
3 row left: sealed industrial concrete floor with irregular trowelled patches, hairline cracks, rubbed charcoal gray wear and quiet old scuffs, few seams, no stripes or symbols.
3 row middle: science-fiction matte alloy deck, interlocking asymmetric rectangular gray-blue panels with shallow recessed channels, fine scratched finish, corner fasteners, no visible lighting fixtures, colored indicators, writing or icons.
3 row right: dense dark steel walkway grating with multiple broad fitted frames, slender slots and subdued worn brushed metal, safe walking surface, no deep extrusion. 
Every swatch is sophisticated painted game material with broad clean forms and restrained detail, ready for separately relighting underneath tactical tokens.
```
