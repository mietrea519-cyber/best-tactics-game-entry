// Terrain: what each tile does to movement, cover, height and sight lines.
// Maps in missions.js are written with these single-character keys.

export const TERRAIN = {
  '.': { name: 'Embergrass', moveCost: 1, cover: 0,  height: 0, blocksSight: false,
         fill: '#7fa653', edge: '#6b9046', detail: '#93bc63' },
  'r': { name: 'Old road',   moveCost: 1, cover: 0,  height: 0, blocksSight: false,
         fill: '#c9b183', edge: '#b39a6d', detail: '#dcc49b' },
  'F': { name: 'Pinewood',   moveCost: 2, cover: 30, height: 0, blocksSight: false,
         fill: '#4d7a44', edge: '#3e6537', detail: '#2e5230' },
  'H': { name: 'High ground',moveCost: 2, cover: 10, height: 1, blocksSight: false,
         fill: '#b7a06a', edge: '#9c8754', detail: '#8a7444' },
  '~': { name: 'River',      moveCost: 99, cover: 0, height: 0, blocksSight: false,
         fill: '#3d7ea6', edge: '#326b8d', detail: '#5fa3c4' },
  'B': { name: 'Stone bridge',moveCost: 1, cover: 0, height: 0, blocksSight: false,
         fill: '#9a8f7d', edge: '#7f7462', detail: '#b3a893' },
  '#': { name: 'Crag rock',  moveCost: 99, cover: 0, height: 2, blocksSight: true,
         fill: '#6e6a72', edge: '#57545e', detail: '#8b8794' },
  'S': { name: 'Ember shrine',moveCost: 1, cover: 20, height: 1, blocksSight: false,
         fill: '#c98a4b', edge: '#a96f37', detail: '#ffd27a' },
  'a': { name: 'Ashfield',   moveCost: 1, cover: 0,  height: 0, blocksSight: false,
         fill: '#8a7a68', edge: '#756556', detail: '#9c8a76' },
  'L': { name: 'Ember vent', moveCost: 2, cover: 0,  height: 0, blocksSight: false,
         fill: '#7a4a3a', edge: '#633b2e', detail: '#ff9a4d' },
};

export function terrainAt(map, x, y) {
  if (y < 0 || y >= map.rows.length) return null;
  const row = map.rows[y];
  if (x < 0 || x >= row.length) return null;
  return TERRAIN[row[x]] || TERRAIN['.'];
}

export function terrainKeyAt(map, x, y) {
  if (y < 0 || y >= map.rows.length) return '#';
  const row = map.rows[y];
  if (x < 0 || x >= row.length) return '#';
  return row[x];
}

export function isPassable(map, x, y) {
  const t = terrainAt(map, x, y);
  return !!t && t.moveCost < 99;
}

export function coverBonusAt(map, x, y) {
  const t = terrainAt(map, x, y);
  return t ? t.cover : 0;
}

export function heightAt(map, x, y) {
  const t = terrainAt(map, x, y);
  return t ? t.height : 0;
}

export function describeTerrain(map, x, y) {
  const t = terrainAt(map, x, y);
  if (!t) return '';
  const parts = [t.name];
  if (t.moveCost >= 99) parts.push('impassable');
  else if (t.moveCost > 1) parts.push('move cost ' + t.moveCost);
  if (t.cover > 0) parts.push('cover -' + t.cover + '% to be hit');
  if (t.height > 0) parts.push('high ground: +15% hit, +2 dmg, +1 range');
  if (t.blocksSight) parts.push('blocks line of sight');
  return parts.join(' · ');
}
