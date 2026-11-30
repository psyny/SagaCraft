# 84 - Local floor joins and midday light

Status: Done
Requirements: LOC-186, LOC-187
Depends on: 83-local-light-relief-and-road-scale

Reduce local terrain's fine normal detail, paint transitions at the edges of built floors, and give emitters
a midday fade.

- Reduce and widen terrain bevel slopes. Sample the ground detail at a softer mip level for normals so the
  color retains its detail. Preserve the broad form of planks and cutouts.
- Flag aligned surfaces in the terrain texture. Draw their shared floor edges with a short blend and a
  visible threshold. Keep the rounded transition for neighboring organic terrain.
- Apply a single local emission envelope to the grid light, illuminated surface details, and bloom. Ease out
  from 10:00 to 11:00, stay off until 13:00, and ease back in by 14:00. Saved switches keep their state.

## Verification

- Chrome previews show floor transitions on square and hex grids. A point light shows the gentler plank relief.
- The lamp preview fades at 10:30 and 13:30. At noon the images with the lamp enabled and manually off match
  pixel for pixel. The future road strips also lose their glow at noon.
- Frontend and backend tests and the production build passed. The GPU check passed on Metal and SwiftShader.
  OpenGL was unavailable on the test host.
