# 81 - Local map lighting and themes

Status: Done
Requirements: LOC-175, LOC-176, LOC-177, LOC-178
Depends on: 80-painterly-fantasy-local-maps

## Goal

Fill out Painterly Fantasy with Modern and Future brushes, more terrain and effects, and stronger wall caps.
Give local maps colored grid lights, contact shadows, and operable doors.

## UX

The local brush picker offers Fantasy, Modern, and Future on every tool. Lights are a category in Effects.
A DM clicks a door to open or close it in the location or Stage map. Windows transmit light while blocking movement.

## Design

- Make wall caps 2.5× their original thickness. Draw softened contact shadows on both sides in the ground pass,
  above terrain and routes. Keep objects and scenery in the subsequent sprite pass.
- Painted walls, closed doors and windows supply movement barriers. Open doors give passage. Doors are initially
  closed; open bits are stored alongside each boundary and follow its layer, fog, resize, and undo behavior.
- Propagate colored light by grid adjacency. Walls and closed doors stop the passage of light. Features can declare
  projected radius and occlusion height. Add local light to the ground and sprite passes. Use diffuse normal lighting
  for material and sprite relief. A wall cap samples the light separately on either side of its center line.
- Generate new Modern and Future cutouts from the same overhead art brief. Keep their catalog local.

## Tests

Verify all six tools offer brushes in each theme. Verify closed doors and windows reject movement, open doors
admit movement, and a window and open door transmit a painted light. Check both grid kinds, fog, and undo.
Check the visual ordering of wall shadows and cap lighting in the running renderer and run the GPU checks.

275 backend tests passed, including a focused rerun of the 37 map painter tests after the final catalog adjustment.
367 frontend tests and the production build passed. Chrome rendered the Modern, Future, and lighting previews,
including both door states and the hex layout. Metal and SwiftShader passed the GPU check. OpenGL was unavailable
on the test host.

## Changes from plan

The light brushes have preset radii, heights, and intensities. Their first swatch controls the light color.
Door interaction follows existing DM edit permissions. Unmatched legacy paintings retain their compatibility pack.
