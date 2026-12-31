# Authoring sigil vectors

Instructions for the AI that authors the spells' sigil vectors. Use the most capable model available: this is a
reading and judgment task.

## The job

Every spell is drawn as a **sigil**, composed from what the spell *is*. You read each spell in a work file and say,
for that spell:

- **essence**: what the spell is made of or acts through (fire, the mind, space...);
- **intent**: what the spell is for (to harm, to protect, to move...);
- **reach**: how far it acts;
- **flow**: how its effect spreads.

Your answers are estimates from understanding the spell, not measurements. What matters is that someone who knows
the spell would look at its sigil's symbols and colour and agree: "yes, that is this spell". Judge by what the spell
does in play, not by which words appear in its text.

`EXAMPLES.md`, beside this file, shows the judgements already made: for every symbol, spells an author gave it to,
with their whole answer. **Read it before the first spell**, and answer a spell of the same kind the same way. It is
made from the store each time the catalogue is built.

## Files

A work file (`work/batch_NN.json`) holds:

- `symbols`: the symbols to choose from, by category (`Essence`, `Intent`, `Flow`, `Reach`), each with its
  `description`, what it is `associated` with and what it is `not_associated` with. **These definitions are the
  authority**: read them all before the first spell. Use the names exactly as written.
- `spells`: the spells to author, each with `id`, `name`, `level`, `school`, `casting_time`, `range`,
  `components`, `duration`, `ritual`, `description`.
- `answer_file`: the name of the file to write, in the same folder.

Write the answer file as JSON, one answer per spell, every spell of the batch answered, in the same order:

```json
{"answers": [
  {"id": 1000191, "name": "Fireball", "essence": {"Fire": 10}, "intent": {"Burst": 10},
   "reach": "far", "flow": "burst", "note": "A bead that explodes into flame over a wide area."}
]}
```

## Essence and intent: weights

Give a weight from 1 to 10 to each symbol that **really applies**, and leave out the rest.

- The strongest symbol is **10**. Exactly one symbol is the strongest unless two are truly equal.
- **7 to 9**: a second nature nearly as central as the first (Flame Strike: Fire 10, Radiance 8).
- **5 to 6**: clearly part of the spell, secondary.
- **1 to 4**: a trace: present, worth recording, not worth showing.
- Symbols weighing **at least half of the strongest are drawn** in the sigil (the strongest fills the sigil and
  gives it its colour; up to two more essences and one more intent appear as smaller marks). So 5 or more means
  "this should be visible in the sigil". Be deliberate about that line.
- List few: usually 1 to 3 essences and 1 to 2 intents. Up to 6 essences and 4 intents are accepted. A spell that
  is one thing should list one thing.

### Choosing essences

Ask: **what is the phenomenon?** The substance, energy or domain the spell manifests or manipulates.

- A damage type names an essence: fire → Fire, cold → Cold, lightning → Lightning, thunder → Thunder, acid → Acid,
  poison → Poison, force → Force, radiant → Radiance, necrotic → Necrosis, psychic → Mind. Bludgeoning, piercing
  and slashing name none: use what causes the harm (hail → Cold, thorns → Plant, a blade of force → Force,
  conjured weapons → Metal, falling rock → Stone).
- Healing and restoring bodies → Life. Raising the dead: Life with Soul; undeath: Necrosis (with Soul when a spirit
  is bound).
- Charm, fear, command, sleep, confusion, telepathy, illusions that exist in a mind → Mind.
- Illusions that are seen → Light; heard → Sound; made of darkness → Shadow. Invisibility → Light.
- Teleportation, planes, portals, extradimensional spaces, banishing → Space.
- Haste, slowing, stopping or seeing through time, foretelling the future → Time.
- Spirits, souls, possession, the astral self → Soul. Holy, celestial, divine power → Radiance.
- Flight and wind → Air. Weapons and armour → Metal. Beasts and living bodies changing shape → Life.
- **Magic** is for spells whose substance is magic itself: dispelling, counterspelling, detecting or identifying
  magic, antimagic, glyphs, contingencies, arcane wards with no other nature. **Do not add Magic to a spell that has
  another essence**, and do not use it as a default: look for the real phenomenon first. Use it when there truly is
  none (a pure arcane ward, a spell that only alters other spells).
- Divination that reveals knowledge with no medium: Mind (it acts on perception and knowing), or Soul when it asks
  spirits or gods, or Time when it looks ahead.

### Choosing intents

Ask: **what is the caster trying to achieve by casting it?** One primary purpose; a second only when the spell
truly does two things.

- **Burst**: the point is to deal damage.
- **Protection**: to prevent or reduce harm, ward, shield, resist, hide from danger, and also to **heal or restore**
  (healing preserves the target: it belongs here, with essence Life).
- **Creation**: something new comes to exist: a summoned or conjured creature, an object, a structure, a wall, a
  cloud, a lasting magical effect placed in the world.
- **Transformation**: an existing creature or object is changed: its form, body, size, senses, abilities, or a
  physical condition laid on it (blinded, paralysed, petrified, strengthened, weakened).
- **Movement**: relocating things: teleporting, pushing, pulling, flying, speeding, restraining movement in place.
- **Knowledge**: learning or passing on information: detecting, scrying, identifying, speaking across distance,
  foreseeing.
- **Influence**: changing what a creature thinks, feels or chooses: charm, fear, command, compulsion, deception of
  the mind.
- A spell that damages **and** does something as important (Thunderwave pushes, Ray of Frost slows): Burst 10 and
  the other at 4 to 6 by how much of the spell it is. A spell whose damage is incidental to its purpose (Web,
  Entangle, Wall of Stone): the purpose is 10.
- A debuff through the mind (Bane, Hex's disadvantage) is Influence; a debuff of the body is Transformation.

## Reach

The practical distance at which the spell acts: **how far from the caster its effect gets**, from its `range` **and**
what it does. The `range` line alone is not the answer for a Self spell. One of:

- `touch`: range Touch, or Self when the effect stays on the caster or what they hold or wear (a ward, a changed
  body, a weapon made deadlier in the hand).
- `close`: up to 30 feet, including Self spells whose area extends up to 30 feet from the caster (a 15-foot cone, a
  10-foot radius aura).
- `medium`: more than 30 and up to 120 feet, including Self spells with such an area (a 60-foot cone, a 100-foot
  line).
- `far`: more than 120 feet, up to miles: a defined long distance.
- `unlimited`: sight, any distance, the same plane, another plane, or 500 miles and more.

A spell that carries the caster, their senses or their words somewhere has the reach of **where it gets to**: Misty
Step is `close` (30 feet), Far Step `medium`, Dimension Door `far`, Teleport and Plane Shift `unlimited`; Arcane Eye
and Animal Messenger are `far`; Scrying, Sending, Commune, Augury and Legend Lore are `unlimited` (the knowledge comes
from anywhere). A Touch or Self spell that lays a large area (Hallow, Guards and Wards) has the reach of the area's
size. A spell cast as part of a weapon attack has the weapon's reach: `touch` for a melee strike (the smites,
Green-Flame Blade), `medium` or `far` for a shot (Hail of Thorns, Lightning Arrow); a lasting buff laid on a weapon
or its ammunition (Magic Weapon, Flame Arrows) is `touch`. Stepping into the Ethereal where one stands (Blink,
Etherealness) stays `touch`.

## Flow

How the effect propagates. One of:

- `point`: one target, object or spot, with nothing visibly travelling or spreading. Buffs, curses, most utility.
- `projectile`: something flies from the caster to the target, then takes effect: bolts, rays, arrows, hurled
  missiles, a ranged spell attack. (A bead that flies and then explodes over an area is `burst`: judge by the main
  effect.)
- `line`: a straight narrow path from the caster (Lightning Bolt, a line of wind).
- `cone`: a widening area from the caster (Burning Hands, Cone of Cold).
- `burst`: an area around a point: spheres, radii, cubes, cylinders, clouds and zones centred somewhere, placed at
  once or lasting.
- `wall`: a barrier, surface, dome, cage or boundary (Wall of Fire, Forcecage, Tiny Hut).
- `aura`: an effect that surrounds a creature or object and moves with it or radiates from it over time (Spirit
  Guardians, Aura of Vitality, an emanation around the caster).
- `chain`: it jumps from target to target (Chain Lightning), or strikes several separate targets in sequence.

## Hard cases: the conventions

The same answer for the same kind of spell, whoever authors it:

- **The caster picks the element**: when the options are few and named (up to four: Conjure Minor Elementals), give each 10. With five
  or more options, or when the type is random or any energy at all may come out (Chromatic Orb, Dragon's Breath,
  Absorb Elements, Protection from Energy, Chaos Bolt, Sorcerous Burst), no element is the spell's own: it is raw
  magic, Magic alone. A weapon given an element is Metal 10 with the elements at 6.
- **Summoned and conjured creatures**: the essence is the creature's nature (beast → Life, celestial → Radiance,
  undead → Necrosis, fiend → Fire, shadow creature → Shadow, aberration → Mind, construct → Metal, elemental → its
  element or the four at 10), with Soul 5 when it is a spirit taking a form. Fey and dragons, which have no symbol:
  Soul 10 with what they wield. Calling a real creature across the planes (Gate, Infernal Calling, the demon
  summons): Space 10 with the creature's nature at 6. Intent is Creation; when the summoned thing is really a damage
  aura (the 2024 Conjure spells), Burst 10 with Creation 5. Familiars and steeds (the Find spells) are spirits
  first: Soul 10, Life 5.
- **Objects made to move or serve** (Animate Objects, Tiny Servant, Unseen Servant, Mage Hand): Force when a force
  does the work; Magic alone when the object itself is given motion.
- **Pure wards and tricks with no substance** (Resistance, Nondetection, Magic Circle, Remove Curse,
  Prestidigitation, Mending): Magic alone.
- **Walls and zones**: a wall that harms those who cross it is Burst 10 with Creation 7 to 8; a wall that only bars
  the way is Creation 10 (Protection 10 when its point is to shelter those behind it); a solid wall that harms only
  when it appears or is broken (Wall of Ice) is Creation 10 with Burst 5 to 6. Flow `wall`.
- **Holding still**: paralysis or restraint through the mind (Hold Person) is Mind, Influence 10 with Movement 6;
  through matter (Entangle, Earthbind) the matter is the essence and Movement the intent; Web, whose matter has no
  symbol, is Magic alone.
- **Bodies improved** (Darkvision, Enhance Ability, Alter Self): Life, Transformation 10. When the change is only
  about getting around (Jump, Longstrider, Spider Climb): Life, Movement 10 with Transformation 5. Speed through time (Haste, Slow, Expeditious Retreat): Time.
- **Luck and insight** (Guidance, Bless, Bane, Foresight): the intent says which: a blessing that guards is
  Protection, an insight is Knowledge, a curse on the mind is Influence. Holy ones are Radiance; plain ones Mind.
- **Buffs whose only effect is extra damage** (Divine Favor, Hunter's Mark, Hex): Burst 10, with the second effect
  (Influence for Hex's disadvantage, Knowledge for the Mark's tracking) at 5 to 6.
- **Many creatures with no stated shape** ("up to six creatures", "any number of creatures within range": Mass
  Healing Word, Water Breathing, Beacon of Hope): flow `burst`. A few chosen creatures (Bless, Bane, Aid: up to three)
  stay `point`. A single ranged spell attack is `projectile` even when the text describes a hand or a whip. A link
  between creatures (Warding Bond, Rary's Telepathic Bond) is `chain`.
- **A zone the caster moves about**: `aura` when it surrounds a creature or a creature-like thing (Spirit Guardians,
  Guardian of Faith, the 2024 Conjure Animals), `burst` when it is the area itself (Moonbeam, Flaming Sphere).
- **Editions**: the 2014 and 2024 texts of a spell get the same answer unless the spell really changed (the 2024
  True Strike is a weapon attack; the 2024 Conjure spells are auras).

## Note

One short sentence (under 200 characters) saying what the spell is, as you read it: the reason for the weights.
It is kept with the vector for whoever reviews it.

## Care

- Read the whole description. The first line is often flavour; the mechanics say what the spell is.
- Spells with modes (Enhance Ability, Prismatic Spray, Chaos Bolt): author the spell's common nature, not one mode.
- Different books may print variants of a spell under one name: each entry is its own spell; author what its text
  says.
- Be consistent: similar spells get similar answers.
- Use only the names in `symbols`. Every spell gets at least one essence and one intent, a reach and a flow.

## Reviewing

`python backend/scripts/spell_vectors.py review` writes `work/review.json`: every spell on one line (id, name, level,
school, range, duration, its vector and note). Read it whole, looking for spells of one kind answered differently and
for answers that break the conventions above; open the spell's full text in the catalogue
(`processed/spells.json`) when the line isn't enough. Write only the corrected spells as an answer file
(`work/answer_review.json`, the same format, the whole answer for each), then `apply`.

## Doubts

`python backend/scripts/spell_vectors.py doubts` checks every entry against its spell's own words
(`lib/doubts.py`) and writes `work/doubts.json`: each spell in doubt with its text, its entry and what is asked:

- **essence**: the spell rolls one kind of damage and that essence isn't drawn; or its first essence is a thing
  (fire, water, metal...) its text never names; or it offers five kinds of damage or more to choose from and isn't
  Magic alone;
- **reach**: the range line reads two classes or more away from the entry's reach;
- **flow**: the range or the name says a cone, a line or a wall, and the entry another.

A doubt is a question, not a correction. Most have a good answer in the conventions above: damage that is only a
mishap or a side effect (Teleport, Web), a spell that carries the caster or their senses far from a short range
(Gate, Scrying), a spell whose weapon gives the reach (Lightning Arrow). Read each spell's text and decide. For the
entries to change, write the whole answer in `work/answer_doubts.json` (the same format) and `apply`; then
`doubts --keep` marks what is left as looked at: each entry lists the kinds of doubt it was kept through (`kept`)
and is not asked about them again until it is authored anew. A new answer is asked again, so run `doubts` after
every `apply`.

## Alike

`python backend/scripts/spell_vectors.py alike` lists the different spells of one school and level whose sigils
draw the same symbols with the same reach and flow (`lib/alike.py`), and writes `work/alike.json`: each group with
its spells' texts and entries. Only chance tells such sigils apart.

Read each group and ask what the spells' own words give to tell them apart:

- a second essence or intent recorded as a trace (4 or less) that the text makes clearly part of the spell: raise
  it to 5 so it is drawn (Geas: the psychic damage that enforces it; Darkvision: the dark it sees through);
- a second purpose the entry left out (Compelled Duel also holds its target near: Movement);
- a reach or a flow judged loosely.

**Never invent a difference.** Spells that are the same kind of thing draw alike, and should: Magic Missile and
Jim's Magic Missile, Jump and Longstrider, Charm Person and Animal Friendship. Keep the conventions above (no Magic
beside another essence, healing is Protection), and answer a spell the same way in every edition of it.

Write the entries to change, whole, in `work/answer_alike.json` and `apply`; `doubts` again (a new answer is asked
again); then `alike --keep` marks the groups left as looked at (`kept` lists `alike`). A kept group comes back when a
spell nobody looked at draws like it.

## Spells of another book

A book whose spells aren't in the catalogue keeps their vectors beside its own generator (the Twilight Interview:
`backend/scripts/twinterview_sigil_data/vectors.json`; `build_twinterview_template.py --sigils` writes
`work.json`, `--apply-sigils <answers> <model>` keeps the answers). Everything above holds. An answer there is
`{key, school, essence, intent, reach, flow, note}`, with one more judgement:

- **school**: such spells have none, and a sigil's frame is its school's. Name the school the spell would have by
  what it does (one of the work file's `schools`), spell by spell: a book's own grouping (a Dominion) is not a
  school. Fire thrown is Evocation; a fire lit in the target's blood is Necromancy; fog called up is Conjuration;
  a body turned to mist is Transmutation.
- A group's spells still read as a family through their essences (a Dominion of Frost is Cold throughout), not by
  forcing one school on them.
- The range and what grows with rank are in the text; read the reach from the text's range line.

## Round trip

`python backend/scripts/spell_vectors.py check` writes the work files (`check --all` for every spell);
`apply --by <model name>` checks the answers and keeps them in `vectors.json`; `doubts` asks about the entries
their spell's words disagree with; `alike` lists the different spells that draw the same; `build` rebuilds the
catalogue and the spells pack. `make spells-check`, `make spells-apply`, `make spells-doubts`, `make spells-alike`,
`make spells-build` do the same.
