# 136 - Sigils on the sheet

Status: Done
Requirements: SAGA-35
Depends on: 128 (a sheet's spell read with its sigil), 134 (small still sigils)

## Goal

On a character sheet a spell was a name among names; its sigil showed only after opening it. The sheet is where a
player looks for a spell during play, and the sigil's figure and colour find it faster than its name. The sheet is
also printed, so the sigil must print, and must not change how the pages are measured.

## Design

- A sheet's list entry that has a sigil (`EntrySigilContext`, what its category says draws one) shows it before its
  name: `SigilThumb` at 30 px (`.entry-sigil`), in every list layout and detail. Its place has its size with or
  without the picture, so a page measured before the pictures arrive stays right.
- The paper pages get the same sigils. Pages to print ask for every picture at once (`EagerSigils`, provided by
  `PrintPages`): a row out of view prints with its sigil too.
- With the ink saver the sigil is drawn as dark lines on white (a CSS filter on the same picture); without it, as
  on screen.
- Stage cards and other places that draw a sheet without the character sheet's context show no sigils.

## Steps

1. `SheetPages.tsx` (`Entry`), `CharacterSheet.tsx` (the print view inside the sigil context), `SigilThumb.tsx`
   (`EagerSigils`), the styles.
2. Test: `SheetFacts.test.tsx` (a spell has its sigil beside its name, another entry has none).
3. A look: a wizard's sheet on screen, on paper, and on paper with the ink saver.
