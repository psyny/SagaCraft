# Painterly Fantasy

Style identifier: `painterly_fantasy`

Revision: 3 — reinforced urban roof-plan geometry following dungeon and town generation tests.

Primary visual reference: `exemple_01.png`. Match its dark organic contours, substantial shapes, lush natural palette, richly painted material surfaces and clear terrain regions. Do not reproduce its composition or its occasional exaggerated cliff faces literally.

## Core principle

Simple geometry. Complex shading. Clear boundaries. Strict top-down projection.

Painterly Fantasy combines traditional hand-drawn fantasy cartography with sophisticated digital oil painting. It is intended for modular, procedurally assembled square-grid tabletop maps, not cinematic illustrations or oblique dioramas.

## 1. Projection — mandatory, highest priority

Treat the image as an architectural floor plan painted in oils, not as a scene viewed from a high camera angle. Establish the flat plan geometry first, then paint it. If artistic depth conflicts with plan accuracy, sacrifice depth.

The projection is `(screen_x, screen_y) = (world_x, world_y)` up to a uniform scale and translation. Height has zero effect on screen position. Every vertical line projects to a point; every vertical planar face projects to a line and has zero visible area. Top and bottom of a vertical extrusion coincide in screen space. This applies uniformly to the entire image, including props, regardless of their location.

### Concrete visual tests

| Object | Required overhead appearance | Reject |
|---|---|---|
| Pillar | Circular or polygonal cap; concentric rings if the base is wider | Visible shaft or offset base |
| Wall | Narrow strip of masonry caps matching the wall footprint | Any visible wall front or side face |
| Closed chest | Rectangular lid seen directly above | Front panel, lock on front, or side panel |
| Open chest | Overhead opening and contents; lid only as its actual horizontal projection | Upright lid shown face-on; invented visible front |
| Barrel or pot | Circular lid or opening with concentric rim | Visible cylindrical body below the rim |
| Table or altar | Horizontal tabletop only, with objects seen from above | Front apron, legs or hanging cloth shown face-on |
| Bed | Mattress, pillow and blanket in plan | Visible bed frame side or footboard face |
| Brazier | Circular rim, coals and flame viewed from directly above | Side-on bowl, pedestal or upright flame silhouette |
| Door | Threshold and thin door leaf in plan | Upright door panel shown face-on |
| Stairs | Parallel tread bands within the stair footprint | Visible vertical risers, displaced landings |
| Cliff | Bounded overhead rock texture, contour and edge shading | Projected vertical rock wall occupying lower ground |

Sloped or curved surfaces may naturally be visible from overhead; strictly vertical faces may not. Real physical overhangs are not height-based offsets, but must follow the requested footprint policy. Shadows may extend beyond an object, but must remain recognizable as shadows, never as its body.

### Dungeon-specific generation protocol

1. Start with a flat square-grid floor plan: rooms, corridors, wall strips, openings and stairs.
2. Place every prop as a two-dimensional plan silhouette at its intended coordinates. Use closed chests and simple circular braziers for initial tests to reduce ambiguous geometry.
3. Paint only surfaces visible from directly above, using the painterly style below. Do not extrude walls or props visually.
4. Add restrained contact shadows and local illumination without altering the plan. Overlay the square grid only if requested.
5. Inspect every prop and wall for visible vertical faces. Reject and regenerate any image that fails, even if it looks beautiful. An image-generation prompt alone cannot guarantee exact geometry; use a supplied plan or masks and validate output where precision matters.

### Town and city-specific generation protocol

Treat the town as an architectural **roof plan painted in oils**, not an aerial illustration of a medieval settlement. Building identity must come from roof geometry, footprint, materials and surrounding ground features, never from visible facades. This rule overrides any semantic associations with churches, taverns, shops or other recognizable architecture.

1. Establish an undistorted square-grid site plan with streets, plazas, building footprints, courtyards, gardens and water boundaries.
2. Draw each roof as a flat plan silhouette anchored to its building footprint. Ridge lines, hips, valleys, eaves and roof intersections must follow their actual horizontal coordinates. Opposite slopes of a symmetrical gabled roof have equal projected widths. Height never displaces a ridge or roof outline.
3. Add only features visible directly above: roof tiles, chimney openings, tower caps, skylights, market canopies, tabletop surfaces and ground markings. Represent entrances through paths or thresholds, not upright door panels.
4. Paint the resulting plan using the same contours, oil-painted shading and material detail specified below. Use shadows to suggest height without drawing the object's vertical faces.
5. Inspect every building, roof and street prop independently. Reject any visible facade, upright window, gable end, exposed support shaft or offset roof caused by camera tilt. Do not allow individual objects to adopt a different viewpoint.

| Urban element | Required overhead appearance | Reject |
|---|---|---|
| House, tavern, shop | Roof outline, ridges, shingles and footprint | Visible doors, storefronts, windows, wall strips beneath eaves |
| Gabled roof | Two overhead slope areas meeting at a ridge; equal widths for symmetrical slopes | Visible triangular gable end or foreshortened slope |
| Church or temple | Distinctive roof plan, transepts, tower caps, adjacent paths | Front entrance facade, upright stained-glass windows |
| Tower | Circular or polygonal roof/cap centered on its base | Visible tower shaft or displaced cap |
| Chimney | Top rim and opening, or cap | Visible vertical masonry shaft |
| Doors and windows | Only actual upward-facing surfaces; ground thresholds where appropriate | Upright door panels or facade windows |
| Market stall | Canopy roof in plan; exposed goods outside its footprint viewed from above | Hanging front valance or visible upright support poles |
| Fountain | Basin, water and central ornament in overhead plan; concentric forms where circular | Side-facing pedestal or basin wall |
| Dock and bridge | Horizontal deck, planks and post caps | Exposed vertical supports or bridge side elevation |
| Street lamps | Overhead lantern cap and restrained light pool | Visible pole shaft or side-on lantern |
| Streets and plazas | Flat ground-plane surfaces and paving | Distorted grid, displaced streets or invented space for facades |

Do not draw a thin band of facade under a roof to improve readability. A vertical facade has zero visible area in this projection. Genuine sloped roofs and physical eaves remain permitted; their actual horizontal projection must be preserved. For production precision, use a supplied roof-plan mask or layout and validate against it rather than relying solely on text prompts.

### General projection rules

- Use a strict orthographic overhead view: camera looking vertically downward at 90 degrees, with no tilt, perspective convergence or camera roll.
- Preserve the square ground grid at every elevation. Horizontal ground surfaces retain their true plan shape and scale.
- A ground coordinate maps to the same screen coordinate regardless of elevation. Never shift terrain, roofs, or objects upward or sideways as a function of height.
- Do not expose vertical building facades, pillar shafts, wall fronts or cliff faces by tilting the camera or using plan-oblique projection.
- Show buildings through roofs or roofless floor plans, walls through their top surfaces, and props through their overhead silhouettes.
- Convey volume through local highlights, surface shading, ambient occlusion, and restrained contact shadows, not geometric extrusion.
- Keep terrain geometry within its assigned region. A decorative canopy or genuine physical overhang may extend beyond its ground anchor only when explicitly requested; it must not imply a displaced ground grid.
- No isometric, oblique, three-quarter, axonometric tilted, or perspective projection.

## 2. Shape language and contours

- Use large, substantial, simplified organic shapes and recognizable silhouettes.
- Use strong, dark brown or charcoal outer contours with subtle hand-drawn irregularity. Avoid uniform heavy black strokes.
- Use thinner internal lines to communicate rock fractures, timber joints, foliage clusters and other structural divisions.
- Maintain crisp, readable edges between grass, stone, water, soil, architecture and other materials.
- Keep the large forms dominant; subordinate small details to them. Avoid both flat cartoon simplicity and photorealistic clutter.

## 3. Painting, shading and palette

- Render like a sophisticated digital oil painting, with layered brushwork, textured color transitions and nuanced highlights, midtones and shadows.
- Use semi-realistic material rendering within deliberately stylized geometry.
- Use broad, directional brushstrokes on stone and ground; clustered strokes for foliage; subtle granular details only where useful.
- Combine crisp material boundaries with softer tonal transitions inside each form.
- Use a rich natural palette: moss and olive greens, golden yellow-green highlights, earthy browns, warm gray stone and cooler slate-gray shadows. Adapt colors to the biome or material rather than forcing everything into this palette.
- Use soft consistent upper-left illumination as a proposed library default, with warm highlights, cool shadows and restrained ambient occlusion.
- Avoid heavy atmosphere, excessive contrast, glossy 3D materials, strong bloom and long baked-in shadows. Maintain readability at tabletop zoom levels.

## 4. Material rendering

| Material | Treatment |
|---|---|
| Grass | Broad mottled green and gold brushwork, restrained tufts and tiny flowers, readable open areas. |
| Rock | Large irregular masses, dark fracture lines, layered warm highlights and cool crevices, subtle mineral variation. |
| Trees and shrubs | Overhead crowns composed of substantial foliage clusters, dark internal recesses and selective yellow-green highlights. |
| Soil and sand | Broad warm tonal variation, subtle grains, occasional small stones and clearly separated edges. |
| Water | Blue-green depth variation, restrained painted ripples and reflections, well-defined shorelines. |
| Masonry | Overhead stone caps and floor patterns, irregular joints, beveled highlights and restrained weathering. |
| Wood | Recognizable overhead planks or beams, directional grain and painted edge wear. |
| Roofs | Top-down roof planes, clear ridges, layered shingles or tiles, no exposed facades. |
| Furniture and props | Overhead silhouettes, readable structure, rich material-specific shading, predictable footprints. |

## 5. Elevation and terrain boundaries

Elevation is logical map data, not a screen-space displacement.

- Use contour lines, edge highlights, local relief shading, changes in surface coloration and narrow painted rocky boundary treatments to indicate elevation.
- A cliff transition may use a bounded strip of rock texture viewed from above, provided that the strip corresponds to its actual assigned ground area. For an edge-only boundary, keep artwork within the configured boundary width; do not invent additional occupied tiles.
- Never extend a cliff face into neighboring traversable cells to simulate height. Do not hide lower ground or shift upper ground.
- Boundary treatments must work in all orientations, including horizontal, vertical, curved and closed boundaries. Do not rely on south-facing facades.
- Keep terrain connectivity, elevation transitions and traversable areas visually unambiguous. The illustration must follow the supplied map geometry, not invent it.

## 6. Modular asset production

Generate the requested asset, not a complete scenic illustration unless a battlemap is explicitly requested.

| Asset category | Requirements |
|---|---|
| Ground textures | Seamless in both axes when requested; no obvious repeating features, baked grid or elevation displacement. |
| Terrain transitions | Match adjoining materials and supplied masks or edge geometry; clean, natural transitions. |
| Walls and boundaries | Top surfaces only, consistent width, connection points and compatible corners or end caps. |
| Cliffs | Bounded overhead relief or edge treatment, matching actual terrain geometry. |
| Roads and rivers | Follow supplied routes, consistent widths and seamless connections. |
| Standalone props | Transparent background, complete silhouette, consistent scale, declared footprint and anchor. |
| Trees | Overhead canopy, identifiable trunk anchor; no visible side-on trunk unless physically visible from above. |
| Buildings | True overhead roofs or roofless floor plans; no height-based offset. |
| Shadows and lighting | Keep broad environmental illumination separate where practical; use restrained local shading in assets. |

For production assets, follow the requested dimensions, footprint, orientation, padding and alpha requirements. Do not bake in a grid, labels, watermarks, decorative borders or unrelated scenery. If a complete reference battlemap is requested, a square grid may be included as an independent overlay. Verify seamless edges, transparency and geometry in the asset pipeline rather than assuming an AI-generated image is technically exact.

## 7. Master AI image-generation prompt

Create [ASSET DESCRIPTION] as a TRUE PLAN VIEW: an architectural floor plan painted in oils, seen exactly vertically downward. Geometry is the highest-priority requirement. All vertical lines collapse to points and all vertical planar faces have zero visible area. Top and bottom of vertical extrusions align exactly. Show only overhead silhouettes: circular pillar caps without shafts, masonry wall caps without wall fronts, rectangular chest lids without front panels, circular barrel rims without cylindrical sides, tabletops without legs or aprons, and stair treads without visible risers. No object may be drawn from a different camera angle. Use the supplied reference for Painterly Fantasy rendering only, never its perspective imperfections.

Contour-defined fantasy cartography combining traditional hand-drawn tabletop illustration with sophisticated digital oil painting. Large, simplified organic shapes with strong dark brown or charcoal outlines, slightly irregular edges, thinner internal structural lines and clearly separated materials. Rich multilayered painterly shading, visible controlled brushstrokes, nuanced tonal transitions, natural material textures, warm highlights, cool shadows and subtle ambient occlusion. Semi-realistic materials within stylized, immediately recognizable geometry. Rich natural colors and selective detail; preserve broad readable surfaces and crisp silhouettes.

MANDATORY CAMERA: strict orthographic overhead projection, looking vertically downward at exactly 90 degrees. No camera tilt, no perspective convergence, no isometric or plan-oblique projection. Ground coordinates, terrain regions and object footprints must retain their actual plan positions at every elevation. Do not expose vertical facades or displace surfaces to communicate height. Represent volume with shading and elevation with bounded overhead relief and edge treatments. Never obscure playable terrain with projected cliff faces.

Prioritize modular square-grid tabletop usability. Follow the requested footprint, orientation, scale and output dimensions. For isolated objects use a transparent background and complete silhouette; for tileable ground textures ensure matching edges. No baked-in grid unless explicitly requested for a complete map, no text, no watermark, no decorative frame, no unrelated scenery. Maintain consistent soft upper-left lighting unless the asset library specifies otherwise.

Simple geometry. Complex shading. Clear boundaries. Strict top-down projection.

### Mandatory urban prompt extension

For towns, cities and exterior architecture, create a painted architectural roof plan, not an elevated view of a settlement. Show roof surfaces and tower caps only; no vertical facade, triangular gable end, upright doors, facade windows, chimney shafts or dock supports. Symmetrical gabled roof slopes must have equal projected widths and meet at their true plan ridge. Use roof geometry, materials, footprints and surrounding ground features to distinguish buildings. Market canopies, fountains and street props must follow the same strict overhead projection. Establish the two-dimensional site plan before painting. Do not sacrifice geometric accuracy to make a building recognizable.

## 8. Negative prompt

Visible vertical faces of any kind, visible gable ends, exposed facades beneath roof eaves, upright stained-glass windows, visible storefronts, displaced roof ridges, foreshortened symmetrical roof slopes, chimney shafts, tower shafts, side-facing market valances, dock support shafts, fountain pedestals viewed from the side, visible pillar shafts, offset pillar bases, chest fronts or side panels, barrel bodies, table legs or aprons, side-on braziers or flames, upright door panels, visible stair risers, inconsistent prop viewpoints, high-angle camera, fake overhead view, isometric projection, plan-oblique projection, three-quarter view, tilted camera, perspective convergence, vanishing points, diorama perspective, side-on buildings, visible front-facing facades, exposed vertical cliff faces, height-based screen displacement, foreshortened ground plane, distorted footprints, terrain overlap caused by elevation, hidden playable cells, photorealism, realistic 3D rendering, plastic surfaces, low-poly facets, pixel art, vector illustration, flat coloring, simplistic cartoon shading, children's book illustration, watercolor bleeding, excessive microdetail, uniformly noisy texture, blurry contours, indistinct terrain boundaries, heavy atmospheric fog, excessive bloom, dramatic cast shadows obscuring terrain, unwanted grid, text, labels, watermarks, decorative borders.

## 9. Quality control checklist

- [ ] Matches the reference's contour language, painterly texture and material richness.
- [ ] Camera is strictly overhead, with no oblique or isometric drift.
- [ ] Every vertical planar face has zero visible area; wall fronts, pillar shafts and furniture sides are absent.
- [ ] Pillar caps, barrel rims and braziers are viewed directly above, not as offset cylinders.
- [ ] Chests, tables, beds and doors follow their overhead silhouettes; no individual prop uses a three-quarter view.
- [ ] Stair treads remain within the designated plan footprint, without visible risers.
- [ ] For towns, buildings read as roof plans: no exposed facades, gable ends, upright windows or doors.
- [ ] Symmetrical roof slopes retain equal projected widths, and towers and chimneys show only their overhead caps or openings.
- [ ] Urban props, fountains, market stalls and docks contain no visible vertical support surfaces.
- [ ] Reject the entire image if any mandatory projection test fails.
- [ ] Ground grid remains square and stationary at all elevations.
- [ ] Terrain and objects match their specified footprints and anchors.
- [ ] Elevation is represented without obscuring or displacing neighboring playable ground.
- [ ] Terrain types and structural silhouettes are readable at normal gameplay scale.
- [ ] Shading is rich without overwhelming the primary shapes.
- [ ] Lighting, scale and contour weights are consistent with other library assets.
- [ ] Required transparency, tiling, connections and dimensions are verified.
- [ ] No unwanted grid, labels, backgrounds or environmental lighting.

## 10. Distinction from Oblique Fantasy

Both styles share the same painterly rendering philosophy. Oblique Fantasy permits single-axis height projection and visible vertical faces; Painterly Fantasy expressly prohibits these. The two must not share interchangeable perspective instructions. If the visual reference conflicts with the strict overhead rule, the overhead rule takes priority.
