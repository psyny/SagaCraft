/**
 * The shape library (plans 91, 149): small glyphs for conditions (instead of a letter, drawn in the condition's
 * details colour on its background), for values on cards (their icon) and for actions. Minimal on purpose: they're seen at 12-24 px (chips, tokens' edges).
 *
 * Each shape is drawn on a 24 x 24 box from parts: filled paths (even-odd: inner paths cut holes) and stroked ones
 * (`w`: the stroke's width, round ends). Its tags are what the picker's search finds it by; `era` marks the
 * modern and futuristic ones (most are any setting's). The server keeps only a shape's key: a key this list doesn't
 * know draws the condition's letter. Add shapes at will; never rename a key (templates keep them).
 */

import { MORE_SHAPES } from './moreShapes'

export interface ShapePart {
  d: string
  /** A stroked part's width (none: filled). */
  w?: number
}

export interface ConditionShape {
  key: string
  name: string
  tags: string[]
  era?: 'modern' | 'future'
  parts: ShapePart[]
}

const circle = (cx: number, cy: number, r: number, ry = r) => `M${cx - r} ${cy} a${r} ${ry} 0 1 0 ${2 * r} 0 a${r} ${ry} 0 1 0 ${-2 * r} 0 Z`

const CONDITION_SHAPES: ConditionShape[] = [
  // -- any setting -------------------------------------------------------------------------------------------------
  {
    key: 'blinded', name: 'Blinded', tags: ['blind', 'eye', 'closed', 'darkness', 'sight', 'vision'],
    parts: [{ d: 'M3 10 Q12 18.5 21 10', w: 2.2 }, { d: 'M6.6 14.2 L5 16.8 M12 16.3 V19.4 M17.4 14.2 L19 16.8', w: 2 }],
  },
  {
    key: 'charmed', name: 'Charmed', tags: ['charm', 'heart', 'love', 'enthralled', 'friendly', 'seduced'],
    parts: [{ d: 'M12 21 C12 21 3 15.5 3 9.2 C3 6.3 5.3 4 8 4 C9.8 4 11.2 5 12 6.4 C12.8 5 14.2 4 16 4 C18.7 4 21 6.3 21 9.2 C21 15.5 12 21 12 21 Z' }],
  },
  {
    key: 'deafened', name: 'Deafened', tags: ['deaf', 'sound', 'mute', 'hearing', 'ears', 'speaker'],
    parts: [{ d: 'M3 9 H7 L12 5 V19 L7 15 H3 Z' }, { d: 'M15.5 9.5 L20.5 14.5 M20.5 9.5 L15.5 14.5', w: 2.2 }],
  },
  {
    key: 'frightened', name: 'Frightened', tags: ['fear', 'scared', 'terrified', 'ghost', 'afraid', 'horror', 'panic'],
    parts: [{
      d: `M12 3 C7.6 3 5 6.3 5 10.5 V20.5 L7.4 18.6 L9.7 20.5 L12 18.6 L14.3 20.5 L16.6 18.6 L19 20.5 V10.5 C19 6.3 16.4 3 12 3 Z ${circle(9.6, 10.3, 1.5, 1.8)} ${circle(14.4, 10.3, 1.5, 1.8)} ${circle(12, 14.6, 1.1, 1.4)}`,
    }],
  },
  {
    key: 'grappled', name: 'Grappled', tags: ['grapple', 'hand', 'grabbed', 'held', 'seized', 'wrestled'],
    parts: [
      { d: 'M6.7 12 H18.3 V15.5 C18.3 18.8 15.8 21 12.5 21 C9 21 6.7 18.8 6.7 15.5 Z' },
      { d: 'M8 12.5 V7.2 M11 12 V4.6 M14 12 V5.2 M17 12.5 V7.8 M7 15 L4.4 12.2', w: 2.5 },
    ],
  },
  {
    key: 'incapacitated', name: 'Incapacitated', tags: ['incapacitated', 'pause', 'no actions', 'helpless', 'out', 'stopped'],
    parts: [{ d: 'M6.5 5 H10.5 V19 H6.5 Z M13.5 5 H17.5 V19 H13.5 Z' }],
  },
  {
    key: 'invisible', name: 'Invisible', tags: ['invisibility', 'unseen', 'eye', 'hidden', 'vanished', 'cloaked'],
    parts: [
      { d: 'M2.5 12 C5 7.5 8.3 5.5 12 5.5 C15.7 5.5 19 7.5 21.5 12 C19 16.5 15.7 18.5 12 18.5 C8.3 18.5 5 16.5 2.5 12 Z', w: 2 },
      { d: circle(12, 12, 2.8) },
      { d: 'M4 20 L20 4', w: 2.2 },
    ],
  },
  {
    key: 'paralyzed', name: 'Paralyzed', tags: ['paralysis', 'paralysed', 'held', 'hold person', 'lock', 'frozen stiff'],
    parts: [{ d: 'M8 11 V8 C8 5.6 9.8 4 12 4 C14.2 4 16 5.6 16 8 V11', w: 2.4 }, { d: `M5.5 10.5 H18.5 V20.5 H5.5 Z ${circle(12, 15, 1.5)}` }],
  },
  {
    key: 'petrified', name: 'Petrified', tags: ['petrify', 'stone', 'rock', 'statue', 'medusa', 'turned to stone'],
    parts: [{ d: 'M4 18.5 L6 10 L10 6 L15.5 5.5 L19.5 9.5 L21 17 L17 20 H7 Z M10 6.3 L12.6 11 L11.2 19.6 L12.2 19.6 L13.7 11 L11.2 6.1 Z' }],
  },
  {
    key: 'poisoned', name: 'Poisoned', tags: ['poison', 'venom', 'toxic', 'flask', 'potion', 'sick', 'alchemy'],
    parts: [{
      d: `M9.5 3 H14.5 V5 H13.8 V9.2 C17.2 10.2 19.5 13 19.5 16 C19.5 19.3 16.3 21.5 12 21.5 C7.7 21.5 4.5 19.3 4.5 16 C4.5 13 6.8 10.2 10.2 9.2 V5 H9.5 Z ${circle(9.8, 15.6, 1.4)} ${circle(14, 17.6, 1)}`,
    }],
  },
  {
    key: 'prone', name: 'Prone', tags: ['prone', 'lying', 'knocked down', 'fallen', 'tripped', 'ground'],
    parts: [{ d: circle(5.5, 13.2, 2.6) }, { d: 'M10.2 13.8 H20', w: 3.2 }, { d: 'M2.5 18.6 H21.5', w: 1.6 }],
  },
  {
    key: 'restrained', name: 'Restrained', tags: ['restrain', 'chains', 'bound', 'tied', 'entangled', 'webbed', 'shackled'],
    parts: [{
      d: 'M7.84 19.84 L12.34 15.34 A2.6 2.6 0 0 0 8.66 11.66 L4.16 16.16 A2.6 2.6 0 0 0 7.84 19.84 Z M15.34 12.34 L19.84 7.84 A2.6 2.6 0 0 0 16.16 4.16 L11.66 8.66 A2.6 2.6 0 0 0 15.34 12.34 Z',
      w: 2,
    }],
  },
  {
    key: 'stunned', name: 'Stunned', tags: ['stun', 'star', 'seeing stars', 'knocked', 'reeling'],
    parts: [{ d: 'M12 3 L14.35 9.26 L21.03 9.56 L15.8 13.74 L17.58 20.19 L12 16.5 L6.42 20.19 L8.2 13.74 L2.97 9.56 L9.65 9.26 Z' }],
  },
  {
    key: 'unconscious', name: 'Unconscious', tags: ['unconscious', 'asleep', 'sleep', 'sleeping', 'knocked out', 'zz'],
    parts: [{ d: 'M4 9.5 H10.5 L4 18 H10.5', w: 2.3 }, { d: 'M13.5 4.5 H18.8 L13.5 11 H18.8', w: 2 }],
  },
  {
    key: 'exhausted', name: 'Exhausted', tags: ['exhaustion', 'tired', 'fatigue', 'fatigued', 'weary', 'levels down'],
    parts: [{ d: 'M6 5.5 L12 10.5 L18 5.5 M6 13 L12 18 L18 13', w: 2.6 }],
  },
  {
    key: 'burning', name: 'Burning', tags: ['fire', 'flame', 'on fire', 'burn', 'ignited', 'heat'],
    parts: [{
      d: 'M12 2.5 C12.5 6 16 8 17.5 11 C19.5 15 17.5 21 12 21.5 C6.5 21 4.5 16.5 6 12.5 C6.8 10.3 8.4 9.3 8.5 7 C10 8 10.6 9.6 10.4 11.3 C12 9.5 12.6 6.3 12 2.5 Z M12 14 C13.5 15.5 14.5 16.8 14 18.3 C13.6 19.5 12.8 20 12 20 C10.6 20 9.8 18.8 10.2 17.5 C10.5 16.4 11.6 15.5 12 14 Z',
    }],
  },
  {
    key: 'bleeding', name: 'Bleeding', tags: ['bleed', 'blood', 'drop', 'wounded', 'hemorrhage', 'cut'],
    parts: [{ d: 'M12 2.5 C12 2.5 5 10.5 5 15 C5 18.9 8.1 21.5 12 21.5 C15.9 21.5 19 18.9 19 15 C19 10.5 12 2.5 12 2.5 Z' }],
  },
  {
    key: 'blessed', name: 'Blessed', tags: ['bless', 'blessing', 'sun', 'holy', 'divine', 'favoured', 'light'],
    parts: [{ d: circle(12, 12, 4.2) }, {
      d: 'M18.5 12 H21.5 M2.5 12 H5.5 M12 2.5 V5.5 M12 18.5 V21.5 M16.6 7.4 L18.7 5.3 M7.4 7.4 L5.3 5.3 M16.6 16.6 L18.7 18.7 M7.4 16.6 L5.3 18.7', w: 2.2,
    }],
  },
  {
    key: 'cursed', name: 'Cursed', tags: ['curse', 'hex', 'doom', 'bane', 'moon', 'night', 'dark magic'],
    parts: [{ d: 'M15.5 3.5 C10.5 4 7 8 7 12.5 C7 17.5 11 21 15.5 21 C17.2 21 18.8 20.5 20 19.7 C14.5 19 11.5 15.8 11.5 12 C11.5 8.3 13.8 5 17.5 3.8 C16.9 3.6 16.2 3.5 15.5 3.5 Z' }, { d: 'M4.5 5 L5.2 6.8 L7 7.5 L5.2 8.2 L4.5 10 L3.8 8.2 L2 7.5 L3.8 6.8 Z' }],
  },
  {
    key: 'hasted', name: 'Hasted', tags: ['haste', 'fast', 'speed', 'quick', 'fast forward', 'extra action'],
    parts: [{ d: 'M3.5 6 L11.5 12 L3.5 18 Z M12.5 6 L20.5 12 L12.5 18 Z' }],
  },
  {
    key: 'slowed', name: 'Slowed', tags: ['slow', 'hourglass', 'time', 'delayed', 'sluggish', 'waiting'],
    parts: [{ d: 'M6 3 H18 V4.5 H16.8 C16.8 8 14.3 10.3 13.2 12 C14.3 13.7 16.8 16 16.8 19.5 H18 V21 H6 V19.5 H7.2 C7.2 16 9.7 13.7 10.8 12 C9.7 10.3 7.2 8 7.2 4.5 H6 Z' }],
  },
  {
    key: 'concentrating', name: 'Concentrating', tags: ['concentration', 'focus', 'focused', 'spell', 'channeling', 'sustaining'],
    parts: [{ d: circle(12, 12, 8), w: 2 }, { d: circle(12, 12, 3.6) }],
  },
  {
    key: 'marked', name: 'Marked', tags: ['mark', "hunter's mark", 'target', 'targeted', 'crosshair', 'aimed', 'hunted'],
    parts: [{ d: circle(12, 12, 6.5), w: 2 }, { d: 'M12 2.5 V7 M12 17 V21.5 M2.5 12 H7 M17 12 H21.5', w: 2 }, { d: circle(12, 12, 1.5) }],
  },
  {
    key: 'inspired', name: 'Inspired', tags: ['inspiration', 'bardic', 'music', 'song', 'note', 'morale'],
    parts: [{ d: `${circle(7, 18, 2.8, 2.2)} ${circle(16, 16, 2.8, 2.2)} M9.5 6.5 L18.5 4.5 V7.5 L9.5 9.5 Z` }, { d: 'M9.6 18 V7 M18.6 16 V5', w: 2 }],
  },
  {
    key: 'raging', name: 'Raging', tags: ['rage', 'berserk', 'fury', 'angry', 'frenzy', 'burst'],
    parts: [{ d: 'M12 2 L13.91 7.38 L19.07 4.93 L16.62 10.09 L22 12 L16.62 13.91 L19.07 19.07 L13.91 16.62 L12 22 L10.09 16.62 L4.93 19.07 L7.38 13.91 L2 12 L7.38 10.09 L4.93 4.93 L10.09 7.38 Z' }],
  },
  {
    key: 'shielded', name: 'Shielded', tags: ['shield', 'protected', 'protection', 'warded', 'armor', 'defended', 'sanctuary'],
    parts: [{ d: 'M12 2.5 L19.5 5.5 V11 C19.5 15.8 16.4 19.6 12 21.5 C7.6 19.6 4.5 15.8 4.5 11 V5.5 Z' }],
  },
  {
    key: 'regenerating', name: 'Regenerating', tags: ['regeneration', 'regen', 'healing', 'heal', 'recovering', 'plus', 'cure'],
    parts: [{ d: 'M9.5 3.5 H14.5 V9.5 H20.5 V14.5 H14.5 V20.5 H9.5 V14.5 H3.5 V9.5 H9.5 Z' }],
  },
  {
    key: 'frozen', name: 'Frozen', tags: ['freeze', 'cold', 'ice', 'snow', 'frost', 'chilled'],
    parts: [{
      d: 'M12 12 L12 2.5 M12 12 L20.23 7.25 M12 12 L20.23 16.75 M12 12 L12 21.5 M12 12 L3.77 16.75 M12 12 L3.77 7.25 M14.6 3.8 L12 6.4 L9.4 3.8 M20.4 10.15 L16.85 9.2 L17.8 5.65 M17.8 18.35 L16.85 14.8 L20.4 13.85 M9.4 20.2 L12 17.6 L14.6 20.2 M3.6 13.85 L7.15 14.8 L6.2 18.35 M6.2 5.65 L7.15 9.2 L3.6 10.15',
      w: 1.8,
    }],
  },
  {
    key: 'wet', name: 'Wet', tags: ['soaked', 'drenched', 'water', 'waves', 'swimming', 'underwater'],
    parts: [{ d: 'M3 7.5 C5 5.5 7 5.5 9 7.5 C11 9.5 13 9.5 15 7.5 C17 5.5 19 5.5 21 7.5 M3 12.5 C5 10.5 7 10.5 9 12.5 C11 14.5 13 14.5 15 12.5 C17 10.5 19 10.5 21 12.5 M3 17.5 C5 15.5 7 15.5 9 17.5 C11 19.5 13 19.5 15 17.5 C17 15.5 19 15.5 21 17.5', w: 2.2 }],
  },
  {
    key: 'dying', name: 'Dying', tags: ['death', 'dead', 'skull', 'death saves', 'mortal', 'doomed'],
    parts: [{
      d: `M12 3 C7.3 3 4 6.3 4 10.5 C4 13.2 5.3 15.2 7.5 16.3 V19.5 C7.5 20.3 8.2 21 9 21 H15 C15.8 21 16.5 20.3 16.5 19.5 V16.3 C18.7 15.2 20 13.2 20 10.5 C20 6.3 16.7 3 12 3 Z ${circle(9.4, 11, 2, 2.2)} ${circle(14.6, 11, 2, 2.2)} M12 13.9 L10.9 16.1 H13.1 Z M10.5 18.2 V21 H11.2 V18.2 Z M12.8 18.2 V21 H13.5 V18.2 Z`,
    }],
  },
  {
    key: 'shocked', name: 'Shocked', tags: ['shock', 'lightning', 'electric', 'electrified', 'thunder', 'bolt', 'zapped'],
    parts: [{ d: 'M13.5 2.5 L5 13.5 H11 L9.5 21.5 L19 9.5 H13 Z' }],
  },
  {
    key: 'diseased', name: 'Diseased', tags: ['disease', 'sick', 'plague', 'infected', 'virus', 'illness', 'contagion'],
    parts: [
      { d: 'M6.4 12 a5.6 5.6 0 1 0 11.2 0 a5.6 5.6 0 1 0 -11.2 0 Z M10.3 3.4 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M16.38 5.92 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M18.9 12 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M16.38 18.08 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M10.3 20.6 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M4.22 18.08 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M1.7 12 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z M4.22 5.92 a1.7 1.7 0 1 0 3.4 0 a1.7 1.7 0 1 0 -3.4 0 Z' },
      { d: 'M12 7 L12 4.4 M15.54 8.46 L17.37 6.63 M17 12 L19.6 12 M15.54 15.54 L17.37 17.37 M12 17 L12 19.6 M8.46 15.54 L6.63 17.37 M7 12 L4.4 12 M8.46 8.46 L6.63 6.63', w: 1.6 },
    ],
  },
  {
    key: 'confused', name: 'Confused', tags: ['confusion', 'question', 'bewildered', 'lost', 'puzzled', 'madness'],
    parts: [{ d: 'M8.4 8.6 C8.4 5.8 10 4.2 12.2 4.2 C14.5 4.2 16 5.7 16 7.8 C16 10.8 12.3 11 12.3 14.6', w: 2.6 }, { d: circle(12.3, 19, 1.7) }],
  },
  {
    key: 'silenced', name: 'Silenced', tags: ['silence', 'mute', 'muted', 'no speech', 'gagged', 'no spells', 'speech'],
    parts: [
      { d: 'M5 5 H19 C20.1 5 21 5.9 21 7 V14 C21 15.1 20.1 16 19 16 H11 L7 19.5 V16 H5 C3.9 16 3 15.1 3 14 V7 C3 5.9 3.9 5 5 5 Z', w: 2 },
      { d: 'M5 20.5 L19.5 3', w: 2.2 },
    ],
  },
  {
    key: 'weakened', name: 'Weakened', tags: ['weak', 'weakness', 'debuff', 'down', 'drained', 'enfeebled', 'lower'],
    parts: [{ d: 'M9.5 3 H14.5 V12.5 H19 L12 21 L5 12.5 H9.5 Z' }],
  },
  {
    key: 'empowered', name: 'Empowered', tags: ['empower', 'strong', 'strength', 'buff', 'up', 'enlarged', 'boost'],
    parts: [{ d: 'M9.5 21 H14.5 V11.5 H19 L12 3 L5 11.5 H9.5 Z' }],
  },
  {
    key: 'flying', name: 'Flying', tags: ['fly', 'flight', 'wing', 'levitating', 'airborne', 'feather fall'],
    parts: [{ d: 'M2.5 8.5 C6 5 12.5 3.5 21.5 4.5 C20.6 7.6 18.6 9.9 15.8 11.1 C17.2 11.5 18.1 12.1 18.7 12.9 C16.1 14.4 13.5 15 11 15 C12 15.8 12.6 16.6 12.9 17.6 C9.4 18 6.4 16.6 4.5 14 C3.3 12.4 2.6 10.5 2.5 8.5 Z' }],
  },
  {
    key: 'hidden', name: 'Hidden', tags: ['hide', 'stealth', 'sneaking', 'disguised', 'mask', 'incognito'],
    parts: [{
      d: 'M2.5 9 C5 7.5 8.5 7.2 12 8.6 C15.5 7.2 19 7.5 21.5 9 C21.8 12.8 20 16 16.8 16 C14.5 16 13.2 14.8 12 13.3 C10.8 14.8 9.5 16 7.2 16 C4 16 2.2 12.8 2.5 9 Z M5.8 11.3 C6.8 10.3 8.6 10.2 9.8 11.3 C8.8 12.6 6.8 12.6 5.8 11.3 Z M14.2 11.3 C15.4 10.2 17.2 10.3 18.2 11.3 C17.2 12.6 15.2 12.6 14.2 11.3 Z',
    }],
  },
  {
    key: 'enchanted', name: 'Enchanted', tags: ['enchantment', 'magic', 'sparkle', 'spell', 'arcane', 'glamour', 'buffed'],
    parts: [{ d: 'M11 3.5 C11.6 9 13 10.4 20 12.5 C13 14.6 11.6 16 11 21.5 C10.4 16 9 14.6 2 12.5 C9 10.4 10.4 9 11 3.5 Z M19 2.5 C19.2 4.2 19.8 4.8 21.5 5 C19.8 5.2 19.2 5.8 19 7.5 C18.8 5.8 18.2 5.2 16.5 5 C18.2 4.8 18.8 4.2 19 2.5 Z' }],
  },
  {
    key: 'dazed', name: 'Dazed', tags: ['daze', 'dizzy', 'spiral', 'confused', 'disoriented', 'hypnotized'],
    parts: [{
      d: 'M12.6 12 L12.72 12.2 L12.76 12.46 L12.71 12.75 L12.54 13.04 L12.27 13.29 L11.91 13.46 L11.47 13.51 L11 13.43 L10.54 13.2 L10.14 12.83 L9.85 12.32 L9.7 11.71 L9.73 11.05 L9.96 10.38 L10.38 9.78 L10.99 9.29 L11.75 8.97 L12.6 8.88 L13.48 9.02 L14.32 9.42 L15.05 10.07 L15.59 10.92 L15.9 11.92 L15.91 13 L15.62 14.09 L15.03 15.09 L14.15 15.92 L13.05 16.49 L11.8 16.75 L10.49 16.66 L9.21 16.2 L8.07 15.39 L7.18 14.27 L6.6 12.91 L6.41 11.41 L6.64 9.88 L7.3 8.43 L8.34 7.18 L9.72 6.24 L11.34 5.7 L13.08 5.61 L14.82 6.01 L16.42 6.88 L17.75 8.18 L18.7 9.82 L19.19 11.7 L19.14 13.68 L18.55 15.6 L17.45 17.33 L15.88 18.73 L13.97 19.66 L11.83 20.05 L9.63 19.85 L7.53 19.04 L5.7 17.68 L4.27 15.84 L3.39 13.64 L3.12 11.25 L3.51 8.84 L4.56 6.59',
      w: 1.9,
    }],
  },
  // -- modern ------------------------------------------------------------------------------------------------------
  {
    key: 'handcuffed', name: 'Handcuffed', era: 'modern', tags: ['handcuffs', 'arrested', 'cuffed', 'detained', 'police', 'restrained'],
    parts: [{ d: `${circle(7.3, 16.7, 4.3)} ${circle(16.7, 7.3, 4.3)} ${circle(11.3, 12.7, 1.25)} ${circle(12.7, 11.3, 1.25)}`, w: 2.1 }],
  },
  {
    key: 'suppressed', name: 'Suppressed', era: 'modern', tags: ['suppression', 'pinned', 'under fire', 'gunfire', 'shot', 'bullet', 'covering fire'],
    parts: [{ d: 'M9 21 V10.5 C9 7 10.2 4.2 12 2.5 C13.8 4.2 15 7 15 10.5 V21 Z M9 15 H15 V16.3 H9 Z' }],
  },
  {
    key: 'intoxicated', name: 'Intoxicated', era: 'modern', tags: ['drunk', 'alcohol', 'tipsy', 'drugged', 'high', 'cocktail', 'hangover'],
    parts: [{ d: 'M4 4 H20 L13.2 12.5 V19 H17 V21 H7 V19 H10.8 V12.5 Z' }],
  },
  {
    key: 'tracked', name: 'Tracked', era: 'modern', tags: ['tracking', 'gps', 'located', 'bugged', 'surveillance', 'pin', 'wanted'],
    parts: [{ d: `M12 2.5 C8.1 2.5 5 5.6 5 9.5 C5 14.5 12 21.5 12 21.5 C12 21.5 19 14.5 19 9.5 C19 5.6 15.9 2.5 12 2.5 Z ${circle(12, 9.5, 2.6)}` }],
  },
  {
    key: 'sedated', name: 'Sedated', era: 'modern', tags: ['sedative', 'drugged', 'injected', 'syringe', 'tranquilized', 'medicated', 'stimulant'],
    parts: [
      { d: 'M6.2 13.98 L12.92 7.26 L16.74 11.08 L10.02 17.8 Z M7.69 12.49 L8.18 12 L10.09 13.91 L9.6 14.4 Z M9.38 10.8 L9.88 10.3 L11.79 12.21 L11.29 12.71 Z M11.08 9.1 L11.58 8.61 L13.48 10.52 L12.99 11.01 Z M7.26 15.04 L6.48 16.67 L7.33 17.52 L8.96 16.74 Z' },
      { d: 'M6.91 17.09 L3.9 20.1 M14.83 9.17 L17.66 6.34 M15.54 4.22 L19.78 8.46 M12.28 5.78 L18.22 11.72', w: 1.7 },
    ],
  },
  // -- futuristic ----------------------------------------------------------------------------------------------------
  {
    key: 'hacked', name: 'Hacked', era: 'future', tags: ['hack', 'chip', 'cyber', 'virus', 'compromised', 'implant', 'malware'],
    parts: [
      { d: 'M7 7 H17 V17 H7 Z M9.4 9.4 V14.6 H14.6 V9.4 Z M11 11 H13 V13 H11 Z' },
      { d: 'M9.5 3.5 V7 M12 3.5 V7 M14.5 3.5 V7 M9.5 17 V20.5 M12 17 V20.5 M14.5 17 V20.5 M3.5 9.5 H7 M3.5 12 H7 M3.5 14.5 H7 M17 9.5 H20.5 M17 12 H20.5 M17 14.5 H20.5', w: 1.5 },
    ],
  },
  {
    key: 'irradiated', name: 'Irradiated', era: 'future', tags: ['radiation', 'radioactive', 'rads', 'nuclear', 'fallout', 'contaminated'],
    parts: [{ d: 'M13.65 9.14 L17 3.34 A10 10 0 0 1 22 12 L15.3 12 A3.3 3.3 0 0 0 13.65 9.14 Z M13.65 14.86 L17 20.66 A10 10 0 0 1 7 20.66 L10.35 14.86 A3.3 3.3 0 0 0 13.65 14.86 Z M8.7 12 L2 12 A10 10 0 0 1 7 3.34 L10.35 9.14 A3.3 3.3 0 0 0 8.7 12 Z M10.1 12 a1.9 1.9 0 1 0 3.8 0 a1.9 1.9 0 1 0 -3.8 0 Z' }],
  },
  {
    key: 'drained', name: 'Drained', era: 'future', tags: ['power', 'battery', 'emp', 'depleted', 'energy', 'low power', 'offline'],
    parts: [{ d: 'M3 7.5 H18 V16.5 H3 Z', w: 2 }, { d: 'M19.2 10 H21.2 V14 H19.2 Z M5.6 10 H8 V14 H5.6 Z' }],
  },
  {
    key: 'zero_g', name: 'Zero-G', era: 'future', tags: ['zero g', 'gravity', 'weightless', 'floating', 'space', 'planet', 'orbit'],
    parts: [{ d: circle(12, 12, 5) }, { d: 'M2.48 16.44 A10.5 3.5 -25 1 0 21.52 7.56 A10.5 3.5 -25 1 0 2.48 16.44', w: 1.8 }],
  },
  {
    key: 'jammed', name: 'Jammed', era: 'future', tags: ['jamming', 'signal', 'no signal', 'comms down', 'disconnected', 'wifi', 'blackout'],
    parts: [
      { d: circle(12, 18.6, 1.7) },
      { d: 'M8.5 15 C10.5 13 13.5 13 15.5 15 M5.5 11.8 C9.3 8.4 14.7 8.4 18.5 11.8 M2.5 8.6 C8 3.8 16 3.8 21.5 8.6', w: 2 },
      { d: 'M4 3.5 L20 20.5', w: 2.2 },
    ],
  },
]

/** The whole library: the conditions' shapes, then the ones for values and actions (plan 149: moreShapes.ts). */
export const SHAPES: ConditionShape[] = [...CONDITION_SHAPES, ...MORE_SHAPES]

const BY_KEY = new Map(SHAPES.map((s) => [s.key, s]))

/** A shape by its key (unknown: none, the condition draws its letter). */
export const shapeOf = (key: string | null | undefined): ConditionShape | undefined => (key ? BY_KEY.get(key) : undefined)

const ERA_WORDS: Record<string, string[]> = { modern: ['modern', 'contemporary'], future: ['future', 'futuristic', 'sci-fi', 'scifi', 'cyberpunk'] }

/**
 * The picker's search: shapes whose name, key, tags or era start with each word typed, best first (a name match,
 * then a tag's); empty: all of them, in the library's order.
 */
export function searchShapes(query: string): ConditionShape[] {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean)
  if (!words.length) return SHAPES
  const scored: [ConditionShape, number][] = []
  SHAPES.forEach((shape, index) => {
    const name = shape.name.toLowerCase()
    const terms = [name, shape.key.replace(/_/g, ' '), ...shape.tags, ...(shape.era ? ERA_WORDS[shape.era] : [])]
    let score = 0
    for (const word of words) {
      const hit = (t: string) => t.startsWith(word) || t.split(/[\s'-]+/).some((part) => part.startsWith(word))
      if (name.startsWith(word)) score += 3
      else if (terms.some(hit)) score += 1
      else return
    }
    scored.push([shape, score * 1000 - index])
  })
  return scored.sort((a, b) => b[1] - a[1]).map(([s]) => s)
}

/** The shape a new pick starts from: the best match for the condition's name (none: no guess). */
export const suggestShape = (name: string): ConditionShape | undefined => {
  for (const word of name.toLowerCase().split(/[^a-z']+/).filter((w) => w.length > 2)) {
    const found = searchShapes(word)[0]
    if (found) return found
  }
  return undefined
}
