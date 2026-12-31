# 137 - Sigils for the Twilight spells

Status: Done
Requirements: TPL-57
Depends on: 123 (authored sigil vectors), 124 (a category's sigil), 134 and 136 (sigils in lists and on the sheet)

## Goal

Only the spells of the D&D catalogue had sigils. The Twilight Interview's own spells (DnD Twinterview Lite, and D&D
Basic's Twilight module) had none: in the builder and on a sheet they were names, beside D&D spells with their
drawings. They aren't in the spell catalogue and have no school, which a sigil's frame needs.

## Design

- Their vectors are authored like the catalogue's, by the most capable AI at hand, and kept beside the generator:
  `backend/scripts/twinterview_sigil_data/vectors.json`, one entry per spell archetype (`spell_pyre`), with the
  essence and intent weights, reach and flow of `authored/PROMPT.md`, and the **school** the author judges the
  spell would have (its Dominion is not its school: Burning Blood, a fire lit in the target's blood, is Necromancy
  among the Evocations of Flame). An entry records the name and text it was written for.
- `backend/scripts/twinterview_sigils.py` turns an entry into the sigil an archetype keeps (`data.sigil`, the shape
  the spells pack keeps: `lib/catalog.slim_sigil`, which the pack's builder now shares), through the same
  `authored.derive` and colours as a catalogue spell.
- The book's spells have ranks, not levels. A sigil may say its own level (`sigil.level`): a cantrip is drawn in
  the plainest frame (0), ranks I to V in the frames of levels 1, 3, 5, 7 and 9. A sigil with its own level is drawn
  at that one only (`SigilSpell.fixed`: no "cast at level" choice when it is opened large), on the Stage too
  (`set_types/ability_efx.spell_of`).
- The generator (`build_twinterview_template.py`) gives the Spell category its `sigil` and each spell with a current
  entry its drawing. A spell with no entry, or whose name or text changed, is listed and left without:
  `--sigils` writes the work file (`twinterview_sigil_data/work.json`), `--apply-sigils <answers> <model>` checks
  and keeps the answers (all or none).
- `sigil_sheet.py --template <key>` draws a template's own spells, to look at them.
- A sheet's entry finds its sigil by its archetype (`entry.id`), used from the sheet or not: the Twilight spells
  aren't cast through an action, and show their sigils on the sheet all the same.
- In a list's summaries, paragraphs that run on are a space apart ("60 feet. Cantrip.").

## Steps

1. `lib/catalog.slim_sigil`; `twinterview_sigils.py`; the generator's hook and options.
2. The 55 spells authored (by claude-fable-5-2); the template and D&D Basic rebuilt (the spells pack is unchanged).
3. `sigilSpell` and `SigilButton` (a sigil's own level), `ability_efx.spell_of`.
4. Tests: `tests/test_twinterview_sigils.py`, `SigilButton.test.tsx`.
5. A look: the four contact sheets (`sigil_sheet.py --template dnd_twinterview_lite`); a vampire's spells in the
   builder and on its sheet, in a Saga made from the template.

## Notes

A Saga keeps its own copy of its template: one made before this gets the sigils when its DM imports the built-in
template again with its rules part replacing the Saga's (Template page, import; plan 104).
