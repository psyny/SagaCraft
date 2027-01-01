# 146: Actions that run after others, organized actions, spotlight modes

Status: **built** (2027-01-01).

Covers: RUL-98, RUL-99, RUL-100, RUL-101, TPL-60, EFX-24, SET-158.

## What

- **An action may run after others.** An action names the actions it runs after (`after`): whenever one of them
  runs, it runs too, on the same character, item or group. The followed action holds nothing about it. What comes
  back on a rest says so itself, so a rest keeps only what it does to everyone.
- **A trigger stays what it is**: a line of the action that runs another one, on whom it says, with its options
  ("a party's Long Rest runs each character's"). An action is made of its triggers; it is followed by what runs
  after it.
- **No loops.** A change to an action's triggers or to what it runs after is refused when the action would end up
  running itself; the message names the loop. The pickers show what would loop and don't offer it.
- **DnD Basic's rests are plain.** The character's Short Rest and Long Rest do only their own part (Hit Points, Hit
  Point Dice, Exhaustion); each class resource, the werewolf's, the hunter's and the Night's Toll run after them
  by their own action. The party's rests trigger the characters'.
- **DnD Basic comes with a Rest effect**, attached to the character's Short Rest and Long Rest, and its starting
  Stages have an EFX - Actions Set that plays common actions' effects on the character.
- **Actions are organized by what they are like** (Common, Abilities, Spells, System), alphabetical inside, wherever
  they are listed: Template › Actions, a character's actions, the pickers. Every action says what it is on
  (Characters, Items, Groups), since two may share a name.
- **An action's window** has four tabs: Settings, Mechanics, **Triggered by** (the actions it runs after, the
  actions that trigger it, the turn cues that propose it) and **Trigger chain** (a graph: what ends up running it
  on its left, what it ends up running on its right).
- **A character's actions open nearly full screen**, in the same sections, as a grid.
- **EFX → Action effects** attaches an effect to an action from a list to search, sectioned and alphabetical, of
  characters' actions only (effects play over characters; a group's action shows the character actions it runs).
- **The dice spotlight has four modes** the DM picks from its button in the tray: Disabled, Names, SpotRing (names
  and the ring of light), FullSpot (and the Stage dark under the dice). The mode stays, roll after roll; it shows
  while there are rolled dice to see.

## Design

- `domain/actions.py`: `after` is checked in `clean_actions` (known actions, on the same kind of thing, not itself);
  `run` runs an action's `followers` after its triggers, where they fit (type, archetypes), never when the run
  skips triggers; `runs_next` and `loop_through` read triggers and `after` as one link.
- `domain/saga_template.update_action` refuses a loop through the changed action (an existing loop elsewhere
  never blocks an edit); `delete_action` takes the deleted action out of the others' `after`.
- `domain/modules.py`: an action of a module that is off is taken out of the others' `after`, as for triggers.
- Generators: `build_dnd_basic_template.py` (`restore`: `after`; `effects`: the files of
  `backend/scripts/dnd_basic_data/` with the actions each plays for; `show_actions`: the EFX - Actions Set),
  `build_twinterview_template.py` (the rest parts follow the rests).
- `frontend/src/saga/actionChain.ts` (pure): `sections`, `links`, `wouldLoop`, `loopThrough`, `chainOf`.
  `saga/ActionPicker.tsx`: the searchable list and the `OnTag`. `saga/template/RulesEditors.tsx`: the sectioned
  cards, the tabs, `ChainGraph`. `saga/ActionsPanel.tsx`: sections, the full window.
- `services/action_effects.targets` gives each action's `on` and the names of the archetypes it comes with.
- `set_types/dice.py`: `spotlight` is the mode (`SPOTLIGHTS`), set by the act `spotlight {mode}` (the DM's), a Set
  setting that goes in templates. `stage/sets/dice/Spotlight.tsx` draws by mode; `SPOT_MODES` in `types.ts`.

## Tests

- `tests/test_actions.py`: `test_actions_run_after_others`, `test_following_in_memory`.
- `tests/test_dnd_basic.py`: the rests' followers, no loop, the Rest effect of a new Saga.
- `tests/test_dice.py`: `test_the_spotlight` (modes, the DM's, it stays).
- `saga/actionChain.test.ts`, `saga/template/ActionsTab.test.tsx`, `saga/efx/ActionEffects.test.tsx`,
  `stage/sets/dice/SpotModes.test.tsx`.

## Not in it

- A Saga keeps its own template: one made before this keeps its rests as they were (they still work). Importing
  the built-in DnD Basic into it brings the new ones.
