# 74 - Storybook local maps and the Modern and Future catalogues

Status: Done
Requirements: LOC-42, LOC-54, LOC-93, LOC-154, LOC-155, LOC-156, LOC-157, LOC-158
Depends on: 72-map-painter-themes, 73-storybook-fantasy-expansion

The location editor's **Details → Map painting → Map type** setting offers **World map** and **Local map**.
The selected map type filters brushes alongside the theme. Artists can declare a brush for either scale or both.
Saved paint and feature names continue to render when the map type changes. The eyedropper can pick a previously
painted brush at either scale.

Local maps use individual trees, built cover, furnishings, room surfaces, and small ground clutter at tile scale.
Tall features can include an alternate sprite at the same anchor. Wall segments can specify a low height. On a
local map, a visible character's whole footprint triggers nearby cutaways and either bordering tile lowers a wall.
Use the existing renderer and palette, with both sprite forms in the atlas so movement only changes what is shown.

1. Add scale metadata, the local cutaways and the Fantasy local suite. Verify square and hex maps. Commit and push.
2. Draw Storybook Modern regional infrastructure and local streets, interiors and props. Verify, commit and push.
3. Draw Storybook Future colonies and infrastructure and local facility, vehicle and alien landscape assets.
   Verify, commit and push.
4. Enable Local map in Map type and accept both map types in the painting settings command.

Use the Storybook reference and palette-aware SVG recipe. Development styles can inherit the new brushes.

## Local maps

The 71 new local brushes use 86 sprites. Shared nature brushes include individual trees, reeds, puddles and
stones. Fantasy adds rooms, courtyard surfaces, fixtures and furnishings. The floor brushes can follow the
grid and use staggered timber planks.

Verified the picker, both map kinds, square and hex rendering, and live character cutaways that restore after
moving away. The full test suites and production build passed. Direct3D 11, Vulkan and SwiftShader compiled and
drew the shaders. Chrome's OpenGL GPU process crashed on this test host.

## Modern maps

The 74 Modern brushes use 61 sprites. The regional palette includes residential and industrial districts, ports,
airfields, rail stations and power generation. Local brushes cover roads and yards, partitions, vehicles, street
fixtures and furnished rooms. Modern uses the same lighting and animation controls for windows, streetlights,
wind turbines, exhaust and ship wakes.

Rendered a coastal region and a street with interior and freight details. Verified the brush flags, assets,
full suites and production build. The boundary shader evaluates the visible face once to keep Direct3D startup
within the painter's build budget.

## Future maps

The 72 Future brushes use 66 sprites. Regional maps can show colony districts, domes, elevated transit,
spaceports and alien terrain. Local maps have deck panels, airlocks, vehicles, control and medical equipment,
and bioluminescent plants. Colour roles drive the luminous detail, and the existing map animation preference
controls holograms, floating objects and particle effects.

Verified world and local brush coverage, the full test suites and the production build. Rendered both scales
and checked hologram motion in the app. The atlas's three additions regenerate all 213 drawings byte for byte.
