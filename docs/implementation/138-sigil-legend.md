# 138 - A sigil's legend

Status: Done
Requirements: SAGA-36
Depends on: 130 (a sigil opened large)

## Goal

A sigil opened large said what it is drawn from in bare words ("Fire", "Burst", "reach: far", "flow: burst"). The
words are the symbols' names: someone who doesn't know the system can't tell that the first Burst is what the spell
is for and the second how it spreads, nor what either means. A sigil should be readable by whoever looks at it.

## Design

- The meanings are the symbol definitions the vectors are authored against
  (`spellbook/database/sigils/symbols_definitions.json`): one source for the author and the reader.
  `GET /api/spellbooks/symbols` gives them by kind (school, essence, intent, flow, reach), name and description; no sign-in,
  as the sigil player (no spell is named).
- `frontend/src/spellbook/symbols.ts`: asked once per visit; `legend(spell, symbols)` gives a row per symbol drawn,
  in the order a sigil is read: its **School** (the frame's figure), **Made of** (its essences), **For** (its
  intents), **Reach**, **Flow**, each with its name and its definition without the name in front; then **Runes**:
  the spell's name, which the frame's bands of writing spell out.
- `SigilButton`'s window shows the legend under the sigil; until the meanings arrive, or if the server gives none,
  the words as before.

## Steps

1. `spellbook_page.symbols`, the route.
2. `symbols.ts`, `SigilButton.tsx`, the styles.
3. Tests: `tests/test_spellbook.py`, `SigilButton.test.tsx`.
4. A look: Fireball's sigil opened in the builder.
