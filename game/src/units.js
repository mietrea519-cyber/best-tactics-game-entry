// Unit classes: the five Warden callings and the raider kinds they face.
// Each class has a silhouette glyph, a palette, and one signature ability
// on a cooldown, so a squad combines instead of just trading blows.

export const CLASSES = {
  warden: {
    label: 'Warden', glyph: '⚔', side: 'player',
    hp: 30, move: 4, attack: 10, defense: 3, minRange: 1, maxRange: 1, speed: 6,
    color: '#3f7fbf', trim: '#ffd27a', skin: '#e8b98a',
    blurb: 'Front-line blade. Holds the ford so others can shoot.',
    ability: { name: 'Shieldwall', cooldown: 3, icon: '⛨',
               text: '+4 DEF and draws enemy attacks until next turn.' },
  },
  longbow: {
    label: 'Longbow', glyph: '➶', side: 'player',
    hp: 19, move: 4, attack: 9, defense: 1, minRange: 2, maxRange: 3, speed: 8,
    color: '#4d9e57', trim: '#eaf5c8', skin: '#c98d5f',
    blurb: 'Shoots over the river from pinewood and high ground.',
    ability: { name: 'Piercing Volley', cooldown: 3, icon: '✦',
               text: 'Next shot ignores cover and cannot miss.' },
  },
  embermage: {
    label: 'Embermage', glyph: '✺', side: 'player',
    hp: 17, move: 3, attack: 11, defense: 0, minRange: 1, maxRange: 2, speed: 5,
    color: '#c2542e', trim: '#ffd27a', skin: '#8a5a3b',
    blurb: 'Splashes emberfire onto clustered raiders.',
    ability: { name: 'Cinder Nova', cooldown: 4, icon: '☄',
               text: 'Blast: 6 dmg to target and every adjacent enemy.' },
  },
  mender: {
    label: 'Mender', glyph: '✚', side: 'player',
    hp: 20, move: 4, attack: 4, defense: 1, minRange: 1, maxRange: 2, speed: 7,
    color: '#e8e3d5', trim: '#c2542e', skin: '#e8b98a',
    blurb: 'Keeps the squad standing. Heals instead of harming.',
    ability: { name: 'Dawn Mend', cooldown: 0, icon: '✚',
               text: 'Heal an ally in range 2 for 11 HP.' },
  },
  bulwark: {
    label: 'Bulwark', glyph: '⬣', side: 'player',
    hp: 40, move: 3, attack: 7, defense: 5, minRange: 1, maxRange: 1, speed: 3,
    color: '#7a6a9e', trim: '#cfc4ea', skin: '#6e4a2f',
    blurb: 'A walking gate. Slow, near-unbreakable, stuns on slam.',
    ability: { name: 'Gate Slam', cooldown: 3, icon: '⬣',
               text: 'Melee hit that stuns: the target loses its turn.' },
  },
  raider: {
    label: 'Raider', glyph: '†', side: 'enemy',
    hp: 18, move: 3, attack: 7, defense: 1, minRange: 1, maxRange: 1, speed: 6,
    color: '#8e3b46', trim: '#2b2b33', skin: '#c98d5f',
    blurb: 'Drowned-coast cutthroat with a hooked blade.',
    ability: null,
  },
  skitter: {
    label: 'Skitter', glyph: '≋', side: 'enemy',
    hp: 14, move: 5, attack: 6, defense: 0, minRange: 1, maxRange: 1, speed: 10,
    color: '#5e7a3a', trim: '#d8e6a0', skin: '#a8b06a',
    blurb: 'Fast marsh-runner. Darts at your back line.',
    ability: null,
  },
  hexer: {
    label: 'Hexer', glyph: '☾', side: 'enemy',
    hp: 15, move: 3, attack: 7, defense: 0, minRange: 1, maxRange: 2, speed: 5,
    color: '#4a3a6e', trim: '#b8a6e8', skin: '#9e8ab0',
    blurb: 'Hurls drowning hexes from behind the rocks.',
    ability: null,
  },
  brute: {
    label: 'Brute', glyph: '♜', side: 'enemy',
    hp: 30, move: 2, attack: 9, defense: 3, minRange: 1, maxRange: 1, speed: 2,
    color: '#6e4a2f', trim: '#e0c9a6', skin: '#8a5a3b',
    blurb: 'Siege-strong raider. Do not let it reach the Mender.',
    ability: null,
  },
  captain: {
    label: 'Captain Vess', glyph: '♛', side: 'enemy',
    hp: 34, move: 3, attack: 9, defense: 3, minRange: 1, maxRange: 2, speed: 7,
    color: '#2b2b33', trim: '#ff5a4d', skin: '#e8b98a',
    blurb: 'Leader of the drowned fleet. Break her and they scatter.',
    ability: null,
  },
};

export const SQUAD_ROSTER = [
  { classKey: 'warden',    name: 'Bram' },
  { classKey: 'longbow',   name: 'Sella' },
  { classKey: 'embermage', name: 'Ondine' },
  { classKey: 'mender',    name: 'Pell' },
  { classKey: 'bulwark',   name: 'Halla' },
];

let nextUnitId = 1;

export function makeUnit(classKey, name, x, y, level) {
  const c = CLASSES[classKey];
  const lv = level || 1;
  const bonusHp = (lv - 1) * 3;
  const bonusAtk = Math.floor((lv - 1) / 2);
  return {
    id: nextUnitId++,
    classKey, name, x, y,
    side: c.side,
    level: lv, xp: 0,
    maxHp: c.hp + bonusHp, hp: c.hp + bonusHp,
    move: c.move, attack: c.attack + bonusAtk, defense: c.defense,
    minRange: c.minRange, maxRange: c.maxRange, speed: c.speed,
    moved: false, acted: false,
    cooldown: 0, shielded: false, stunned: false, piercing: false,
    drawX: x, drawY: y, lungeX: 0, lungeY: 0, flash: 0, dead: false,
  };
}

export function classOf(unit) {
  return CLASSES[unit.classKey];
}

export function isHealer(unit) {
  return unit.classKey === 'mender';
}

export function xpForNextLevel(unit) {
  return 60 + (unit.level - 1) * 40;
}

export function grantXp(unit, amount) {
  unit.xp += amount;
  let leveled = false;
  while (unit.xp >= xpForNextLevel(unit)) {
    unit.xp -= xpForNextLevel(unit);
    unit.level += 1;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 6);
    if (unit.level % 2 === 1) unit.attack += 1;
    leveled = true;
  }
  return leveled;
}
