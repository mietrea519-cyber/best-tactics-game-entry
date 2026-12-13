// Missions: three hand-built maps. Terrain changes the plan each time —
// a river ford with one bridge, a shrine ringed by pinewood, an ashfield
// gate where ember vents punish a straight charge.

export const MISSIONS = [
  {
    id: 'ember-ford',
    title: 'Mission 1 — The Ember Ford',
    objective: 'Defeat all raiders crossing the ford',
    brief: 'Raiders are wading the Ember River at dawn. Hold the bridge, ' +
           'shoot from the pines, and do not let the Skitters past Bram.',
    par: 6,
    rows: [
      '....F..~..F.',
      '.F....H~....',
      '....##.~.F..',
      '..F....B..r.',
      '....r..B.rF.',
      '.H..r..~....',
      '....F..~.##.',
      '..F....~....',
      '.....H.~..F.',
    ],
    squad: [ [2, 3], [1, 5], [2, 6], [0, 4], [3, 4] ],
    enemies: [
      ['raider', 'Raider', 8, 3], ['raider', 'Raider', 9, 4],
      ['skitter', 'Skitter', 8, 1], ['skitter', 'Skitter', 10, 6],
      ['hexer', 'Hexer', 10, 3], ['brute', 'Brute', 11, 4],
    ],
  },
  {
    id: 'shrine-of-tides',
    title: 'Mission 2 — Shrine of Tides',
    objective: 'Defeat Captain Vess and her guard',
    brief: 'Vess has seized the Ember Shrine. Pinewood cover rings the ' +
           'clearing — flank through the trees or be hexed in the open.',
    par: 7,
    rows: [
      '.F....FF....',
      '...##....F..',
      '.F....H...#.',
      '....FF..F...',
      '..r..rS.r...',
      '....FF..F.H.',
      '.H....##....',
      '...F....FF..',
      '....F.......',
    ],
    squad: [ [1, 4], [0, 2], [1, 6], [0, 5], [2, 4] ],
    enemies: [
      ['raider', 'Raider', 8, 3], ['raider', 'Raider', 8, 5],
      ['hexer', 'Hexer', 9, 2], ['hexer', 'Hexer', 9, 6],
      ['skitter', 'Skitter', 7, 1], ['brute', 'Brute', 9, 4],
      ['captain', 'Captain Vess', 7, 4],
    ],
  },
  {
    id: 'ashen-gate',
    title: 'Mission 3 — The Ashen Gate',
    objective: 'Break the gate guard — defeat every raider',
    brief: 'Beyond the gate the drowned fleet waits. Ashfields and ember ' +
           'vents channel you into hexer range: use the crags as walls.',
    par: 8,
    rows: [
      'aa..L.##..aa',
      '.a..a....a..',
      '..##..FF..#.',
      'a....L....a.',
      '..r.rrBrr...',
      '....L....##.',
      '.#..FF..L...',
      '..a....a..a.',
      'aa..#....aa.',
    ],
    squad: [ [1, 4], [0, 3], [1, 6], [0, 5], [2, 5] ],
    enemies: [
      ['raider', 'Raider', 8, 3], ['raider', 'Raider', 8, 5],
      ['skitter', 'Skitter', 9, 1], ['skitter', 'Skitter', 9, 7],
      ['hexer', 'Hexer', 10, 4], ['hexer', 'Hexer', 11, 2],
      ['brute', 'Brute', 9, 4], ['captain', 'Captain Vess', 11, 5],
    ],
  },
];

export function missionByIndex(index) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
}
