# 98 - Actors Scene: card shadow

Status: Done (2026-12-25)
Requirements: SET-122
Depends on: 96 (takes), 97

From the user's request: "add an option to card shadow size and card shadow opacity. Meaning, they drop shadow and
we pick an opacity. It's a whole scene option, under Actors Scene section. Default shadow is 20px with 50% opacity."

## Goal

Cards lift off the scene's background: each drops a shadow whose size and opacity the DM sets once for the scene.

## Out of scope

- A shadow per tab, per take or per card; its colour or direction.

## UX

Build, the scene selected, the side panel's **Actors Scene** section: two sliders, **Card shadow size** (0–80 px)
and **Card shadow opacity** (0–100 %). Dragging shows the shadow at once; releasing saves it (one undo step) and
sends it to the players. Size or opacity 0: no shadow.

## Design

- Config (`set_types/actors_scene.py`): `card_shadow` (px, default 20) and `card_shadow_opacity` (%, default 50),
  changed through the Set's config (`validate_config`, kept in range), missing ones at their defaults (scenes saved
  before get the default shadow). In the scene's Saga template settings.
- Render: every viewer gets `card_shadow: {size, opacity}`.
- Frontend: the scene sets `--card-drop` (`cardShadowCss`: black, the size as blur, 40 % of it down); `.creature-card`
  draws it, under the highlight and current turn glows too.

## Tests

Backend (`test_takes.py`): the default, a change kept in range, a wrong value refused, an older scene's default.
Frontend (`Takes.test.tsx`): the CSS for the default, a set shadow and none.

## Changes from plan

None.
