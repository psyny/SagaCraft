# 83 - Local light relief and road scale

Status: Done
Requirements: LOC-183, LOC-184, LOC-185
Depends on: 82-local-painter-finishing

Use visible surface relief for Painterly Fantasy and paint road footprints at encounter scale.

- Bake cutout normals from rounded silhouettes, broad surface values, and subdued mid-scale detail.
  Give wall caps and built floors procedural normals at their bevels and joints.
- Keep occlusion propagation on the grid. Interpolate light and source position across square or hex samples
  inside open space. Use the light's position relative to the shaded surface and limit direct illumination
  on surfaces facing away. Block light samples across closed structural edges.
- Paint road surfaces over several tiles with Terrain. Paint lane stripes, ruts, and luminous roadside strips
  with Routes. Keep older route brushes available to saved paintings and the eyedropper.
- Give the major vehicles measured footprints. Render the same dimensions in the picker previews, placement,
  and transform handles.

## Verification

- The relief preview shows the oak's highlight switching sides when the lamp moves. The floor and wall
  relief and the gradient rendered on square and hex grids, with closed walls blocking nearby light.
- The Modern preview shows vehicle footprints at default size. The Future preview shows the road strips
  and their light by day and at night.
- Backend and frontend suites and the production build passed. The GPU check passed on Metal and
  SwiftShader. OpenGL was unavailable on the test host.
