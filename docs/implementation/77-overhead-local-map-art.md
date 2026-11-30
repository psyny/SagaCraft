# 77 - Overhead local map artwork

Status: Done
Requirements: LOC-156, LOC-157, LOC-158, LOC-162
Depends on: 74-storybook-local-maps

Use the encounter maps in `docs/drafts/localmap_refs/` as references for projection and detail. Read the shapes of
tree crowns, stone layers, rooms and vehicles from overhead. Give the DM broad brushes for rocky shelves and
woodland, plus smaller objects and cliff edges that can follow tile boundaries. Natural terrain needs irregular
edges and a visible bank where it meets water. Use exact tile borders for floors and other constructed surfaces.

Keep the existing paint keys, colour roles, variants, lighting and cutaways. Use overhead art for the local
catalogues and allow shared brushes to define local art on the same key. Keep regional scenery in the world
picker, where it can still be painted at its intended scale. Work in the existing SVG and painted WebP formats.

1. Archive the full original Storybook pack and the catalogue sources outside the runtime tree.
2. Rebuild the local art and brush sizes for Fantasy, Modern and Future.
3. Draw local terrain and boundary details in overhead space. Verify paint, cutaways and both grid kinds in the app.
4. Review the painter on each GPU backend and run the full suites and build.

## Verification

The backup archive contains 447 original files. All 243 drawings used by world brushes matched the archived art.
The catalogue builders reproduced the generated files byte for byte.

Rendered Fantasy and Modern encounters on square grids and a Future outpost at night on a hex grid. Moving a
character beside an oak revealed its stump. Moving away restored its canopy. The backend and frontend suites and
the production build passed. Direct3D 11, Vulkan and SwiftShader passed the GPU checks. Chrome's OpenGL GPU
process crashed on the test host.
