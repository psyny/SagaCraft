# 130 - A sigil opened large

Status: Done
Requirements: SAGA-32
Depends on: 124 (a spell read with its sigil), 125 (a frame for every level)

## Goal

Beside a spell's rules the sigil is a thumbnail: its runes can't be read, and the frame a spell gets when cast with
a higher slot was only ever seen on a Stage, in the middle of a game. A player can now look at a sigil properly,
and see what a higher slot makes of it.

## Design

`spellbook/SigilButton.tsx`: the small sigil is a button (the builder's `ArchetypeDetails`, the sheet's
`EntryReader`). It opens a window with:

- the sigil large, drawn in as when cast, with its particles;
- what it is drawn from (essences and intents as chips, its reach and flow);
- **Cast at level**: one choice per level from the spell's own to `TOP_SIGIL_LEVEL` (9: the highest level the sigil
  player has a frame for). Choosing one draws the sigil again on that level's frame. A cantrip, cast at one level
  only, has no choice.

`SigilView` takes `particles` (off for the small ones).

## Steps

1. `SigilButton.tsx`; `SigilView.tsx` (`particles`); used in `BuildTab.tsx` and `SheetPages.tsx`; `styles.css`.
2. Tests: `spellbook/SigilButton.test.tsx`. Seen in the app: Fireball opened from the builder, cast at level 7.
