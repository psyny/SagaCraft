# 103 - General review after plans 99 to 102

Status: Done
Requirements: none of its own

## Goal

One pass over the whole system after the template parts, the builder, archetype actions and the new template: find
what doesn't fit together and fix it. Two independent reads (backend, frontend) of the whole change, then the fixes,
each with a test.

## Found and fixed

| Where | What was wrong | Now |
|-------|----------------|-----|
| Import by part | A file with its game part and no rules, replacing, left every variable for the DM only | Who sees and edits comes with the game part alone; the Saga's rules stay for variables the file doesn't name |
| Bonuses | An archetype's bonus on its own variable was added again each time the archetype left and returned | A build is worked out from the values without what it added before (`unbake`), then added whole |
| Bonuses | A level that sets a variable's value erased a bonus on it | Same: levels apply to the plain values, bonuses go over them |
| Counters | Working a build out again could move a counter's current value | `settle`: current moves as much as its maximum did; what was spent stays spent |
| Players | A player who may build could give their character any archetype "by hand" through the API | A player's build keeps the archetypes the DM gave; the check too |
| Older characters | A character with archetypes and no build showed none in the builder and lost them on a build save | Its archetypes are its build's "by hand" ones |
| Archetype list (templates without creation) | Posting the list on a built character counted picked archetypes twice | The list is what it has: choices stay where still listed, the rest is by hand |
| Same save | A value typed with a level change was overwritten by the level's | Typed values are put back where a level would set them (a bonus still goes over what was typed) |
| Actions, conditions | A formula bonus didn't follow a value they changed (Hit Points from Constitution) | They work the bonuses out again |
| Template files | A file of the wrong shape was a server error | Refused as "Not a Saga template file" |
| Build check | It listed changes of variables the member can't see; a new build's `type` of the wrong kind was a server error | Only the variables seen; refused |
| Rules editors | A save's answer wiped what was typed since; number fields saved on every key and snapped back to 1 | The draft stays when it changed since it was sent; numbers are given when the field is left |
| Rules editors | A refused change showed only at the top of the page | Shown in the editor, kept in view, "Not saved yet" |
| Scores | Adding a score variable always failed while a set to place existed; "Generate scores" started from 0 | The set grows or shrinks with the variables; the base starts at the variable's default |
| Builder | Quick taps on a level's ＋ each sent the same level; the pane jumped to the next choice after each pick | The level is read from the build being edited; the step shown stays once something changed |
| Rules text | A table of only separator lines crashed the page | Plain text; quotes nest four deep at most |
| Import note | Replacing parts said "Nothing new to add" | "Replaced: Rules, Game." |
| Sheets | Hidden categories' archetypes were listed with the others | Off the list |
| Twinterview | Class features had no "used as" label | Taken from a feature that opens with "As a Bonus Action..." |

## Left as they are

- A template change to an archetype's bonus, grants or levels reaches a built character at its next save (or the next
  action or condition that changes it), not at once.
- Importing rules as **Add** while skipping the game part leaves the new variables for the DM only until who sees
  them is set; adding a type whose variable's key exists under another type skips that variable.
- The whole ruleset goes to every member (`/ruleset`): about 480 KB for DnD Twinterview Lite before compression.
- A cue's action that only puts conditions on proposes nothing in the review (it proposes value changes).
- The builder's screens were checked by tests, the build and through the running app's API, not by eye in a browser.
