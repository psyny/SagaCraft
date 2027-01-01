export type RollRead = 'sum' | 'highest' | 'lowest' | 'sum_above' | 'sum_below'
export const DIE_SIDES = [2, 4, 6, 8, 10, 12, 20, 100] as const

/** A roll type: some dice and how they're read (backend domain/dice.py). */
export interface RollType {
  id: string
  name: string
  dice: { count: number; sides: number }[]
  read: RollRead
  x: number
  modifier: number
  /** "2d20 (highest)", from the server. */
  label?: string
}

export interface TrayDie {
  id: number
  group: number
  type_id: string
  sides: number
  member_id: number
  member: string
  color: string
  style: string
  /** The DM's pick (the DM only). */
  forced?: number | null
}

export interface RolledGroup {
  group: number
  type_id: string
  name: string
  label: string
  member: string
  color: string
  style: string
  dice: { id: number; sides: number; value: number; counted: boolean }[]
  result: number
  /** An action's roll: the action's icon (plan 149). */
  icon?: { shape: string; color: string | null }
  /** A roll request's answer (plan 107): for which character, the thing whose value was added (null: none), the dice
   *  as read (`natural`) and the bonus; `rolled_by`: the DM, when they rolled it for the player. */
  request?: { character: string; thing: string | null; natural: number; bonus: number; rolled_by?: string; named?: string }
}

/** One character's roll in a request, waiting: its players in control (`mine`) and the DM roll it. */
export interface RollPrompt {
  id: number
  resource_id: number
  name: string
  /** What the character adds now. */
  bonus: number
  mine: boolean
  /** The DM's pick of what its dice land on, one per die (the DM only). */
  forced?: (number | null)[] | null
}

/** A roll request (plan 107): the prompts this viewer gets (the DM: all of them). */
export interface RollRequest {
  id: number
  label: string
  /** The variable added (its name); null: no bonus. */
  thing: string | null
  /** "1d20", "2d20 (highest)". */
  dice: string
  /** Its dice, one by one. */
  sides: number[]
  /** Plan 112: the variable's named rolls: whoever rolls picks one (`add`: the variable's value is added). */
  choices?: { key: string; name: string; dice: string; add: boolean }[]
  prompts: RollPrompt[]
}

/** What the DM makes a roll request from. */
export interface AskOptions {
  /** `category`: its variable category's name; `rolls`: its named rolls this dice roller can make (plan 112). */
  variables: { key: string; name: string; category?: string | null; rolls?: string[] }[]
  /** Character groups (`party`: the active player party). */
  groups: { id: number; name: string; color: string; party: boolean; resource_ids: number[] }[]
  characters: { id: number; name: string; player: boolean }[]
}

/** A roll on the Set: one member's (a row of results); it stays until they (or the DM) clear it. */
export interface Roll {
  id: number
  seed: number
  /** Whose (null: from before rolls were rows). */
  member_id: number | null
  /** Whose roll it is (plan 120): the character rolled as, by the name players see (none: the member), and who threw it. */
  by: string
  player?: string
  resource_id?: number
  /** Plan 148: an instance's roll: its own card. */
  actor_id?: number
  color?: string
  groups: RolledGroup[]
  at: number
}

/** What the server renders for a Dice roller Set (backend set_types/dice.py). */
export interface DiceContent {
  roll_types: RollType[]
  /** The dice waiting: your own (the DM: everyone's). */
  tray: TrayDie[]
  /** The rolls on the Set, oldest first. */
  rolls: Roll[]
  /** The DM hid the rolled 3D dice for everyone (the results stay; a new roll shows them again). */
  rolled_hidden?: boolean
  /** May this viewer roll here? */
  can_roll?: boolean
  /** The DM: who may roll (null: everyone who sees it). */
  rollers?: { groups: number[]; members: number[] } | null
  /** Where the tray sits (the dice are thrown from it). */
  tray_edge?: 'bottom' | 'top' | 'left' | 'right'
  /** The throw's speed (0.5 to 5; above 5: instant) and the dice's size (0.6 to 1.8). */
  speed?: number
  dice_size?: number
  /** Plan 147: a character's dice land by its card in an Actors Scene on the Stage (missing: yes). */
  over_character?: boolean
  /** Roll requests waiting (plan 107). */
  requests?: RollRequest[]
  /** The DM only. */
  ask?: AskOptions
  /** How the rolled dice are marked on every screen (plans 107, 146), as the DM set it: it stays, roll after roll. */
  spotlight?: SpotMode
  /** Plan 120: the characters this viewer rolls as (a player's own; the DM picks among `ask.characters`). */
  roll_as?: { id: number; name: string }[]
}

/** The dice spotlight's modes (plan 146): nothing; who rolled, by their dice; and a ring of light around the dice;
 *  and the Stage dark under them. */
export type SpotMode = 'off' | 'names' | 'ring' | 'full'
export const SPOT_MODES: { key: SpotMode; name: string; hint: string }[] = [
  { key: 'off', name: 'Disabled', hint: 'No spotlight' },
  { key: 'names', name: 'Names', hint: "Each roller's name by their dice" },
  { key: 'ring', name: 'SpotRing', hint: 'Names, and a ring of light around the dice' },
  { key: 'full', name: 'FullSpot', hint: 'Names, the ring, and the Stage dark under the dice' },
]
