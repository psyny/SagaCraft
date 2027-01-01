# 149: Icons for values and actions

Status: **built** (2027-01-01).

Covers: DSP-66, DSP-67, RUL-104, TPL-61.

## What

- **A value's icon.** In a display template, a value drawn as a bar, a number or discrete icons may come with an
  **icon**: a shape of the library, picked in the searchable shape picker. Its settings, in the element's **Icon**
  section: the shape, its **colour** (Theme, Group, Template, Player, or one of its own), its **style** (Flat, or
  Gradient: the colour lighter at the top and darker at the bottom; set apart from the bar's own gradient) and its
  **side** (left or right of the value). With an icon a value can drop its name where room is short (cards,
  standees, tokens).
- **The room it takes.** The icon is as tall as its value: a bar's height, a number's line, a discrete icon's
  height. A bar takes all the room its icon leaves, and bars drawn in one stack (a card's values, a tray's) keep a
  side free on all of them when one has its icon there, so they start and end together (`MarkSlots`). A number or a
  row of discrete icons keeps the same room empty on its other side and stays in the middle. Beside a bar the icon
  sits close (the bar needs the width); beside discrete icons it is twice their spacing away.
- **The library grew** from 50 to 98 shapes: what values and actions are about (hit points, armour, speed, the six
  abilities, dice, coins, gear), what characters do (weapons, magic, claws, music, prayer) and time (rests, night,
  day, recovering). Conditions, values and actions pick from the same library, searched by name and tags.
- **An action's icon.** An action may have an icon and the icon's colour (its Settings tab). It is drawn before the
  action's name in Template › Actions, in every list of actions a member runs from, in the action picker and on the
  lines of the Dice roller's results.
- **DnD Basic** comes with icons: its cards, standees and tokens show each value's icon in place of its name (the
  sheet keeps the names), and its actions have icons by what they are (casting, rests, Hit Point Dice, each class's
  and lineage's abilities). A character's only resource in a view has neither icon nor name: what players see of an
  NPC is its hit points alone.

## Design

- `domain/display.py`: optional element fields `mark` (the shape's key), `mark_color` (one of `COLORS` or
  `#rrggbb`), `mark_style` (`MARK_STYLES`), `mark_side` (`MARK_SIDES`); an element with no `mark` keeps none of
  them. A rendered value carries `mark: {shape, color, style, side}` (the colour worked out as the value's own is;
  null: the theme's) when its style is bar, number or discrete.
- `domain/actions.py`: an action's `icon` (a shape's key) and `icon_color` (`#rrggbb`). An action's roll on the Dice
  roller carries them (`services/actions._roll_on_stage`, `set_types/dice.py`: the group's `icon`).
- Frontend: `saga/conditions/moreShapes.ts` (the new shapes; `shapes.ts` joins them to the conditions' ones),
  `saga/sheet/ValueMark.tsx` (the icon, or its empty room), `ValueBody` wraps a bar or a number with it and hands
  it to `Balls` for discrete icons (so the row still scales to its room as one), `saga/conditions/IconField.tsx`
  (the pick button for the template editor and the action editor; `ActionIcon`).
- `backend/scripts/build_dnd_basic_template.py` `icons()`: the picks, by variable key and by action key.

## Tests

- `tests/test_displays.py`: a value's icon as players get it (defaults, colour, style, side), taken away, refused.
- `tests/test_display_and_action_upgrades.py`: an action's icon on the action as offered and on its roll; refused.
- `SheetValue.test.tsx`: the icon and its empty room by a bar and a number, the gradient, discrete icons' row.
  `shapes.test.tsx`: the library's 98 shapes.
- In the running app: a bar's and a number's icon on cards, an action's icon on the Dice roller's results.
