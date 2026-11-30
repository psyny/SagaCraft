# 86 - Dedicated map lights and structural floor normals

Status: Done
Requirements: LOC-170, LOC-183, LOC-188, LOC-189, LOC-190, LOC-191
Depends on: 85-painted-local-floor-finishes

Add an independent Lights tool to Painterly Fantasy map editing. Use only authored joints and slots to shape
floor normals.

- Paint and edit independently placed light sources. Store the radius, on/off switch, colors, animation,
  and phase on the map layer. Use map units in the Radius control. Let the DM toggle lights from Stage Select.
- Move the previous standalone Effects lamps into the Lights layer. Keep their color, radius, height,
  intensity, and enabled state. Existing fire, smoke, and terrain emitters continue to use their brush art.
- Cache each light's grid footprint after occlusion. Use a small GPU pass to apply animation and the three
  colors. Continue to interpolate light across square and hex grids. Moving a light, changing its radius,
  or changing the occlusion within reach refreshes its footprint.
- Draw important floor joints as normalized paths against the atlas. Bake the matching relief atlas and
  sample it separately from the painted color.

## Material and tool refinements

- Keep Move active and preserve the selected light across repositioning. Save successive moves in click order.
- Give brush cards a square preview and a consistent label area at narrow and wide window sizes.
- Give overhead stone, brick, concrete, and metal walls painted finishes, flat caps, and shallow structural joints.
- Paint broken inner contours into the wall colors. Draw full-width jambs around narrower leaves and glazing
  so each opening reads as a change in the wall silhouette.
- Paint a new bedrock swatch with relief traced along the main fissures. Register the hearth brick relief
  to the visible mortar and halve the repeat width of dungeon flagstones.

## Verification

- Frontend and backend suites, the production build, and GPU checks on Metal and SwiftShader passed.
  OpenGL was unavailable on the test host.
- The running preview shows alternating siren colors, occlusion across a closed door and propagation through
  the open door, and the same light controls on square and hex maps.
- The floor preview shows directional relief on joints and openings. Flat portions of the relief atlas
  have neutral normals.
- Two successive Move clicks save for the same selected light, and Move stays active. The brush picker
  keeps its previews square at desktop and phone widths.
- The dungeon preview shows the smaller flagstones and new bedrock on square and hex grids. Day and night
  previews show the flatter wall caps, and the hearth mortar receives the relief in the floor preview.
- Square and hex sprite tests check the jamb, leaf and glazing widths and the open leaf's swing. The night
  preview shows light passing through the glazing and through the door once it opens.
