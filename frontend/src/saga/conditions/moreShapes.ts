/**
 * More shapes for the library (plan 149): what values and actions are about (hit points, armour, speed, the ability
 * scores, rests, attacks, magic, gear), drawn as the conditions' ones are: a 24 x 24 box, filled paths (even-odd)
 * and stroked ones. Never rename a key (templates keep them).
 */
import type { ConditionShape } from './shapes'

const dot = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`

export const MORE_SHAPES: ConditionShape[] = [
  // -- what a character has --------------------------------------------------------------------------------------
  {
    key: 'heart', name: 'Heart', tags: ['health', 'hit points', 'hp', 'life', 'vitality'],
    parts: [{ d: 'M12 21 C12 21 3 15.5 3 9.2 C3 6.3 5.3 4 8 4 C9.8 4 11.2 5 12 6.4 C12.8 5 14.2 4 16 4 C18.7 4 21 6.3 21 9.2 C21 15.5 12 21 12 21 Z' }],
  },
  {
    key: 'armor', name: 'Armor', tags: ['armour', 'ac', 'defense', 'defence', 'protection', 'guard'],
    parts: [{ d: 'M12 2.5 L20 5.5 V11 C20 16 16.5 19.8 12 21.5 C7.5 19.8 4 16 4 11 V5.5 Z' }],
  },
  {
    key: 'boot', name: 'Boot', tags: ['speed', 'movement', 'walk', 'run', 'step', 'travel'],
    parts: [{ d: 'M8 3 H14.5 V11.5 L20 14.5 C21 15.1 21.5 16.2 21.5 17.5 V20 H5 V15.5 L8 12 Z' }],
  },
  {
    key: 'bolt', name: 'Bolt', tags: ['initiative', 'lightning', 'quick', 'turn order', 'reaction', 'energy'],
    parts: [{ d: 'M13.5 2 L5 13.2 H11 L9.5 22 L19 10.2 H13 Z' }],
  },
  {
    key: 'star', name: 'Star', tags: ['level', 'experience', 'xp', 'feat', 'proficiency', 'bonus'],
    parts: [{ d: 'M12 2 L14.9 8.6 L22 9.3 L16.6 14 L18.2 21 L12 17.3 L5.8 21 L7.4 14 L2 9.3 L9.1 8.6 Z' }],
  },
  {
    key: 'flame', name: 'Flame', tags: ['spell slot', 'energy', 'magic', 'power', 'sorcery', 'ember'],
    parts: [{ d: 'M12.5 2 C13 6.5 18 9 18 15 C18 19 15.3 22 12 22 C8.7 22 6 19 6 15 C6 12.3 7.6 11 8.8 8.5 C9.8 10.2 11.2 10 12.5 2 Z' }],
  },
  {
    key: 'drop', name: 'Drop', tags: ['mana', 'water', 'blood', 'essence', 'liquid', 'point'],
    parts: [{ d: 'M12 2 C12 2 5 11 5 15.5 C5 19.2 8.1 22 12 22 C15.9 22 19 19.2 19 15.5 C19 11 12 2 12 2 Z' }],
  },
  {
    key: 'skull', name: 'Skull', tags: ['death', 'death saves', 'kill', 'undead', 'danger', 'doom'],
    parts: [{ d: `M12 2.5 C7 2.5 4 6.2 4 10.8 C4 13.8 5.4 15.6 7 16.6 V20.5 H17 V16.6 C18.6 15.6 20 13.8 20 10.8 C20 6.2 17 2.5 12 2.5 Z ${dot(8.8, 11, 2)} ${dot(15.2, 11, 2)}` }],
  },
  {
    key: 'hit_die', name: 'Die', tags: ['hit dice', 'roll', 'd6', 'chance', 'luck', 'gamble'],
    parts: [{ d: `M5 3 H19 C20.1 3 21 3.9 21 5 V19 C21 20.1 20.1 21 19 21 H5 C3.9 21 3 20.1 3 19 V5 C3 3.9 3.9 3 5 3 Z ${dot(8, 8, 1.6)} ${dot(16, 8, 1.6)} ${dot(12, 12, 1.6)} ${dot(8, 16, 1.6)} ${dot(16, 16, 1.6)}` }],
  },
  {
    key: 'd20', name: 'D20', tags: ['check', 'save', 'saving throw', 'twenty', 'roll', 'test'],
    parts: [{ d: 'M12 2 L21 7 V17 L12 22 L3 17 V7 Z', w: 1.8 }, { d: 'M12 2 L7.5 14.5 H16.5 Z M3 7 L7.5 14.5 L12 22 L16.5 14.5 L21 7', w: 1.3 }],
  },
  {
    key: 'coin', name: 'Coin', tags: ['gold', 'money', 'wealth', 'treasure', 'pay', 'price'],
    parts: [{ d: `${dot(12, 12, 9.5)} ${dot(12, 12, 6.5)}` }, { d: 'M12 8.5 V15.5', w: 2.2 }],
  },
  {
    key: 'bag', name: 'Bag', tags: ['inventory', 'item', 'carry', 'loot', 'pack', 'gear'],
    parts: [{ d: 'M8 7 V5 C8 2.4 16 2.4 16 5 V7 H18 C19.4 7 20 8 20 9.5 V19 C20 20.4 19.2 21 18 21 H6 C4.8 21 4 20.4 4 19 V9.5 C4 8 4.6 7 6 7 Z M10 7 H14 V5.4 C14 4.4 10 4.4 10 5.4 Z M8 12 H16 V14 H8 Z' }],
  },
  {
    key: 'gem', name: 'Gem', tags: ['diamond', 'focus', 'component', 'jewel', 'crystal', 'rare'],
    parts: [{ d: 'M7 3 H17 L22 9 L12 21.5 L2 9 Z M7.6 9 H16.4 L12 17.6 Z' }],
  },
  // -- the ability scores ------------------------------------------------------------------------------------------
  {
    key: 'fist', name: 'Fist', tags: ['strength', 'might', 'punch', 'muscle', 'force', 'athletics'],
    parts: [{ d: 'M6 10 C6 8.4 8.2 8.4 8.2 10 V8.6 C8.2 7 10.6 7 10.6 8.6 V8 C10.6 6.4 13 6.4 13 8 V8.6 C13 7.2 15.4 7.2 15.4 8.8 V10.4 L18 9.4 C19.6 8.9 20.4 10.7 19 11.7 L15.4 14.3 V19 H7 V14.5 C6.3 13.5 6 12.4 6 11.2 Z' }],
  },
  {
    key: 'feather', name: 'Feather', tags: ['dexterity', 'agility', 'nimble', 'light', 'acrobatics', 'finesse'],
    parts: [{ d: 'M20.5 3 C12 3 6 8 5 16 L3 21 H5.2 L7 17 C14 17 19.5 12 20.5 3 Z' }],
  },
  {
    key: 'vigor', name: 'Vigor', tags: ['constitution', 'endurance', 'stamina', 'medic', 'toughness', 'fortitude'],
    parts: [{ d: `${dot(12, 12, 9.5)} M10.4 6.5 H13.6 V10.4 H17.5 V13.6 H13.6 V17.5 H10.4 V13.6 H6.5 V10.4 H10.4 Z` }],
  },
  {
    key: 'idea', name: 'Idea', tags: ['intelligence', 'mind', 'knowledge', 'think', 'lore', 'investigation'],
    parts: [{ d: 'M12 2 C8 2 5.5 5 5.5 8.5 C5.5 11 7 12.6 8.5 14 V17.2 H15.5 V14 C17 12.6 18.5 11 18.5 8.5 C18.5 5 16 2 12 2 Z' }, { d: 'M9.5 20.4 H14.5', w: 2.2 }],
  },
  {
    key: 'insight', name: 'Insight', tags: ['wisdom', 'intuition', 'third eye', 'perception', 'sense', 'awareness'],
    parts: [{ d: `M12 2.5 L22 20.5 H2 Z ${dot(12, 14.2, 3)}` }],
  },
  {
    key: 'speech', name: 'Speech', tags: ['charisma', 'talk', 'persuasion', 'social', 'presence', 'deception'],
    parts: [{ d: 'M5 4 H19 C20.1 4 21 4.9 21 6 V14 C21 15.1 20.1 16 19 16 H12.5 L7 21 V16 H5 C3.9 16 3 15.1 3 14 V6 C3 4.9 3.9 4 5 4 Z' }],
  },
  {
    key: 'eye', name: 'Eye', tags: ['perception', 'see', 'watch', 'spot', 'notice', 'passive'],
    parts: [{ d: `M2 12 C5 6.2 19 6.2 22 12 C19 17.8 5 17.8 2 12 Z ${dot(12, 12, 3.2)}` }],
  },
  // -- what a character does ---------------------------------------------------------------------------------------
  {
    key: 'sword', name: 'Sword', tags: ['attack', 'weapon', 'melee', 'strike', 'blade', 'fighter'],
    parts: [{ d: 'M18.5 2.5 H21.5 V5.5 L10.5 16.5 L7.5 13.5 Z' }, { d: 'M5.5 11.5 L12.5 18.5', w: 2.4 }, { d: 'M7.5 16.5 L3.5 20.5', w: 2.8 }],
  },
  {
    key: 'swords', name: 'Swords', tags: ['combat', 'fight', 'battle', 'encounter', 'duel', 'war'],
    parts: [{ d: 'M4 3.5 L17 16.5 M20 3.5 L7 16.5', w: 2.4 }, { d: 'M14.5 19.5 L19.5 14.5 M4.5 14.5 L9.5 19.5', w: 2.2 }, { d: 'M18 18 L21 21 M6 18 L3 21', w: 2.6 }],
  },
  {
    key: 'bow', name: 'Bow', tags: ['ranged', 'arrow', 'archery', 'shoot', 'ranger', 'aim'],
    parts: [{ d: 'M7 2.5 C17 4.5 19.5 8 21.5 17', w: 2.2 }, { d: 'M7 2.5 L21.5 17', w: 1.2 }, { d: 'M3 21 L14.5 9.5 M14.5 9.5 H10.3 M14.5 9.5 V13.7', w: 2 }],
  },
  {
    key: 'axe', name: 'Axe', tags: ['barbarian', 'chop', 'cleave', 'weapon', 'hack', 'rage'],
    parts: [{ d: 'M6 21 L15.5 5', w: 2.6 }, { d: 'M12.5 3.6 C16.5 1.6 21.5 4.6 21.5 9.4 C18.6 8.2 16.4 9 15 11.6 Z' }],
  },
  {
    key: 'wand', name: 'Wand', tags: ['magic', 'spell', 'cast', 'wizard', 'arcane', 'cantrip'],
    parts: [{ d: 'M4 20 L14.5 9.5', w: 2.6 }, { d: 'M18 2 L19.1 5 L22 6 L19.1 7 L18 10 L16.9 7 L14 6 L16.9 5 Z' }],
  },
  {
    key: 'book', name: 'Book', tags: ['spellbook', 'knowledge', 'study', 'skill', 'tome', 'learn'],
    parts: [{ d: 'M3.5 4 H10.5 C11.3 4 12 4.6 12 5.4 C12 4.6 12.7 4 13.5 4 H20.5 V19 H13.5 C12.7 19 12 19.6 12 20.4 C12 19.6 11.3 19 10.5 19 H3.5 Z' }],
  },
  {
    key: 'scroll', name: 'Scroll', tags: ['spell', 'document', 'quest', 'note', 'ritual', 'letter'],
    parts: [{ d: 'M6 3 H18 V21 H6 Z M9 7.5 H15 V9.3 H9 Z M9 11.3 H15 V13.1 H9 Z M9 15.1 H13 V16.9 H9 Z' }],
  },
  {
    key: 'potion', name: 'Potion', tags: ['heal', 'flask', 'bottle', 'drink', 'elixir', 'alchemy'],
    parts: [{ d: 'M9.5 2 H14.5 V4 H13.8 V8.5 L19 17 C20.3 19.3 19 22 16.4 22 H7.6 C5 22 3.7 19.3 5 17 L10.2 8.5 V4 H9.5 Z' }],
  },
  {
    key: 'hand', name: 'Hand', tags: ['lay on hands', 'touch', 'help', 'grab', 'healing', 'stop'],
    parts: [{ d: 'M8 21.5 V14 L5.4 11 C4.4 9.8 6.1 8.3 7.2 9.4 L8.6 10.8 V5 C8.6 3.5 10.9 3.5 10.9 5 V10 V3.8 C10.9 2.3 13.2 2.3 13.2 3.8 V10 V4.8 C13.2 3.3 15.5 3.3 15.5 4.8 V10.6 V7 C15.5 5.5 17.8 5.5 17.8 7 V15.5 C17.8 18.8 16 21.5 13.5 21.5 Z' }],
  },
  {
    key: 'claws', name: 'Claws', tags: ['werewolf', 'slash', 'beast', 'scratch', 'rend', 'feral'],
    parts: [{ d: 'M6.5 3.5 C7.5 10 7.5 15 5.5 20.5 M12.5 2.5 C13.5 10 13.5 15.5 11.5 21.5 M18.5 3.5 C19.5 10 19.5 15 17.5 20.5', w: 2.6 }],
  },
  {
    key: 'fang', name: 'Fang', tags: ['bite', 'vampire', 'tooth', 'predator', 'venom', 'maw'],
    parts: [{ d: 'M6 3 H18 C18 10 15.2 15.5 12 21.5 C8.8 15.5 6 10 6 3 Z' }],
  },
  {
    key: 'paw', name: 'Paw', tags: ['animal', 'wild shape', 'companion', 'pet', 'track', 'druid'],
    parts: [{ d: `${dot(6.2, 10.4, 2.1)} ${dot(9.9, 6.2, 2.1)} ${dot(14.1, 6.2, 2.1)} ${dot(17.8, 10.4, 2.1)} M12 11.2 C15.6 11.2 18.2 15.2 17.2 18.2 C16.5 20.2 14.2 19.7 12 19.7 C9.8 19.7 7.5 20.2 6.8 18.2 C5.8 15.2 8.4 11.2 12 11.2 Z` }],
  },
  {
    key: 'music', name: 'Music', tags: ['bard', 'song', 'performance', 'note', 'melody', 'inspiration'],
    parts: [{ d: `${dot(7.3, 18, 3)} ${dot(17.3, 16, 3)}` }, { d: 'M10.3 18 V5.2 L20.3 3.2 V16', w: 2 }],
  },
  {
    key: 'holy', name: 'Holy', tags: ['divine', 'cleric', 'prayer', 'channel divinity', 'faith', 'paladin'],
    parts: [{ d: 'M10.4 2 H13.6 V7.6 H19 V10.8 H13.6 V22 H10.4 V10.8 H5 V7.6 H10.4 Z' }],
  },
  {
    key: 'spiral', name: 'Spiral', tags: ['ki', 'focus', 'chi', 'monk', 'meditation', 'psionic'],
    parts: [{ d: 'M12 12 C12 10 15 10 15 12.6 C15 16.2 9 16.2 9 12 C9 7 18 7 18 13 C18 19.2 6 20 6 12 C6 6 12 4 16.5 5.2', w: 2.1 }],
  },
  {
    key: 'leaf', name: 'Leaf', tags: ['nature', 'herb', 'plant', 'growth', 'forest', 'survival'],
    parts: [{ d: 'M20.5 3.5 C10 3.5 4 8.8 4 17 V20.5 H7 C15.5 20.5 20.5 14.5 20.5 3.5 Z' }],
  },
  {
    key: 'crown', name: 'Crown', tags: ['leader', 'noble', 'king', 'command', 'royal', 'authority'],
    parts: [{ d: 'M3 17.5 L2 6.5 L8 11.5 L12 3.5 L16 11.5 L22 6.5 L21 17.5 Z M3 19.3 H21 V21.5 H3 Z' }],
  },
  {
    key: 'flag', name: 'Flag', tags: ['banner', 'party', 'group', 'rally', 'team', 'standard'],
    parts: [{ d: 'M5 2 V22', w: 2.4 }, { d: 'M7 3 H20.5 L16.5 8 L20.5 13 H7 Z' }],
  },
  // -- time and rest -----------------------------------------------------------------------------------------------
  {
    key: 'bed', name: 'Bed', tags: ['long rest', 'sleep', 'rest', 'night', 'recover', 'inn'],
    parts: [{ d: 'M3 5.5 V19.5 M3 15.5 H21 V19.5', w: 2.4 }, { d: 'M6 9.6 H10 V13 H6 Z M12 9.6 H18 C19.7 9.6 21 11 21 13 H12 Z' }],
  },
  {
    key: 'campfire', name: 'Campfire', tags: ['short rest', 'camp', 'break', 'warmth', 'bonfire', 'pause'],
    parts: [{ d: 'M12.4 2.5 C13 6.5 16.2 7.8 16.2 11.8 C16.2 14.4 14.3 16 12 16 C9.7 16 7.8 14.4 7.8 11.8 C7.8 9.8 8.9 9.2 9.8 7.2 C10.5 8.6 11.6 8.4 12.4 2.5 Z' }, { d: 'M4 21 L20 17.5 M4 17.5 L20 21', w: 2.4 }],
  },
  {
    key: 'moon', name: 'Moon', tags: ['night', 'lunar', 'twilight', 'dusk', 'crescent', 'dark'],
    parts: [{ d: 'M15 2.5 C9.8 2.5 5.5 6.8 5.5 12 C5.5 17.2 9.8 21.5 15 21.5 C17.2 21.5 19.2 20.8 20.8 19.5 C14.5 19.3 11 15.8 11 12 C11 8.2 14.5 4.7 20.8 4.5 C19.2 3.2 17.2 2.5 15 2.5 Z' }],
  },
  {
    key: 'sun', name: 'Sun', tags: ['day', 'light', 'radiant', 'dawn', 'bright', 'daylight'],
    parts: [{ d: dot(12, 12, 4.6) }, { d: 'M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M4.9 4.9 L7 7 M17 17 L19.1 19.1 M4.9 19.1 L7 17 M17 7 L19.1 4.9', w: 2.1 }],
  },
  {
    key: 'hourglass', name: 'Hourglass', tags: ['time', 'duration', 'wait', 'turn', 'round', 'delay'],
    parts: [{ d: 'M6 2 H18 V4.2 C18 8 14 10 14 12 C14 14 18 16 18 19.8 V22 H6 V19.8 C6 16 10 14 10 12 C10 10 6 8 6 4.2 Z' }],
  },
  {
    key: 'recover', name: 'Recover', tags: ['refresh', 'regain', 'reset', 'recharge', 'again', 'renew'],
    parts: [{ d: 'M19 12.5 C19 16.4 15.9 19.5 12 19.5 C8.1 19.5 5 16.4 5 12.5 C5 8.6 8.1 5.5 12 5.5 C14.2 5.5 15.8 6.3 17.2 7.6', w: 2.3 }, { d: 'M19.5 3 V9.5 H13 Z' }],
  },
  {
    key: 'up', name: 'Up', tags: ['raise', 'increase', 'level up', 'gain', 'more', 'boost'],
    parts: [{ d: 'M12 2.5 L20.5 12 H15.2 V21.5 H8.8 V12 H3.5 Z' }],
  },
  {
    key: 'down', name: 'Down', tags: ['lower', 'decrease', 'penalty', 'lose', 'less', 'spend'],
    parts: [{ d: 'M12 21.5 L3.5 12 H8.8 V2.5 H15.2 V12 H20.5 Z' }],
  },
  {
    key: 'key', name: 'Key', tags: ['unlock', 'access', 'thieves tools', 'open', 'secret', 'rogue'],
    parts: [{ d: `${dot(7.5, 12, 4.8)} ${dot(7.5, 12, 2)}` }, { d: 'M12.3 12 H21 M17.8 12 V16 M21 12 V15', w: 2.3 }],
  },
  {
    key: 'lock', name: 'Lock', tags: ['locked', 'secure', 'sealed', 'closed', 'bound', 'ward'],
    parts: [{ d: 'M5.5 10.5 H18.5 C19.3 10.5 20 11.2 20 12 V20 C20 20.8 19.3 21.5 18.5 21.5 H5.5 C4.7 21.5 4 20.8 4 20 V12 C4 11.2 4.7 10.5 5.5 10.5 Z' }, { d: 'M8 10.5 V8 C8 4.2 16 4.2 16 8 V10.5', w: 2.3 }],
  },
]
