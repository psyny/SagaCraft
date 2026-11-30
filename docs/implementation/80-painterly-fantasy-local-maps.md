# 80 - Painterly Fantasy local maps

Status: Done
Requirements: LOC-162, LOC-172, LOC-173, LOC-174
Depends on: 77-overhead-local-map-art, 78-features-paint-tool, 79-brush-picker

## Goal

Give local maps their own encounter-scale brushes and a true overhead Painterly Fantasy style. The art brief is
`docs/drafts/localmap_refs/painterly_fantasy/PainterlyFantasy.md` and its wilderness, urban and dungeon references.

## UX

Choosing Local map on an unpainted map selects Painterly Fantasy. Choose precise props and tree crowns with
Features and paint low ground clutter with Scenery. Near a visible character, a large tree shows its base
at full opacity and its crown at 20% opacity. Map kind can be changed after clearing the painting.

## Design

- Publish styles for one map kind. Validate brush commands against the effective style, including in map Sets.
  World preview styles inherit their world catalog. Painterly Fantasy owns its keys, palette, artwork and Fantasy theme.
- Upgrade legacy local maps with unambiguous replacements across every layer. Keep their coordinates, paint channels,
  colours where customized, and game state. Trees previously moved to Scenery become placed Features when that
  conversion preserves the brushwork. Keep maps with unmatched marks on the compatibility pack until they can be
  migrated. This also covers world maps that already contain local-only marks.
- Use painted materials for ground and water, cap-only boundaries, overhead route treatments and transparent WebP
  sprites on the existing painter atlas. Treat the tree base and crown as one transformed feature. Pass crown opacity
  in sprite instances based on the character footprint and surrounding tiles. Boundaries retain their own cutaway.
- Author the original Wilderness, Dungeon and Town starter kits from the revised brief. Use the existing WebGL
  pipeline and the built-in image generation tool.

## Steps

- [x] Separate catalogues, styles, editor choices and saved-map compatibility.
- [x] Implement strict plan boundaries and the tree canopy cutaway.
- [x] Package and inspect the three starter kits.
- [x] Verify backend, frontend, local painter previews and WebGL.

## Tests

Check kind and brush validation, old-map normalization, route and layer preservation, and square and hex cutaway
behavior with moving character footprints. Verify brush cards and assembled scenes at gameplay zoom.

The full suites passed with 272 backend tests and 362 frontend tests. The 34 painter backend tests also passed after
the final compatibility adjustment. The production build passed. Chrome rendered all three preview scenes and the
tree cutaway. Metal and SwiftShader passed the GPU checks on square and hex grids. OpenGL was unavailable on the
test host. The three world packs' 264 brush definitions and referenced art were compared with the previous revision.

## Changes from plan

The first release covered Fantasy. Plan 81 adds the Modern and Future local catalogs.
Supported local paintings upgrade on read, and subsequent map edits store the converted data. The local database
audit found nine Storybook world maps. Legacy upgrades were exercised with saved-map fixtures.
