# 57 - Epic Fantasy and world-map material revision

Status: Done
Requirements: LOC-54, LOC-79, LOC-93, LOC-94

- Build a complete Epic Fantasy pack from the reference sheet, with shaded, textured scenery, detailed architecture,
  natural terrain relief and deep water. Keep the shared paint keys and feature variant order.
- Redraw settlement details and give Storybook and Low Poly their own wall and cliff finishes.
- Use the illustrated lava recipes as the basis for faceted Low Poly lava fields and lakes. Break up Storybook's
  animated river highlights with drifting foam.
- Check style switching, sprite catalogs and shader builds. Preview the brush artwork at map scale.

## Verification

- All three packs served the same 82 paint types and 66 sprites. The style-switch test preserved the saved paint.
- The frontend map and backend painter suites passed. The GPU check passed on Direct3D 11, Vulkan, and SwiftShader.
- The browser sample showed the Epic Fantasy map and the revised lava field, lava lake, and Storybook foam.
