// Pathfinding: Dijkstra over terrain costs for the blue move overlay,
// plus line-of-sight and range rings for attack targeting.

import { terrainAt, isPassable } from './terrain.js';

export function tileKey(x, y) {
  return x + ',' + y;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function unitAt(units, x, y) {
  for (const u of units) {
    if (!u.dead && u.x === x && u.y === y) return u;
  }
  return null;
}

// Every tile the unit can reach this turn, with the cheapest path to it.
// Allies can be passed through but not stopped on; enemies block fully.
export function reachableTiles(map, units, unit) {
  const best = new Map();
  const startKey = tileKey(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curEntry = best.get(tileKey(cur.x, cur.y));
    if (!curEntry || cur.cost > curEntry.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isPassable(map, nx, ny)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const step = terrainAt(map, nx, ny).moveCost;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const key = tileKey(nx, ny);
      const known = best.get(key);
      if (!known || cost < known.cost) {
        best.set(key, { x: nx, y: ny, cost,
                        path: curEntry.path.concat([{ x: nx, y: ny }]) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end the move standing on another unit.
  for (const [key, entry] of best) {
    const occupant = unitAt(units, entry.x, entry.y);
    if (occupant && occupant.id !== unit.id) best.delete(key);
  }
  return best;
}

// Tiles within weapon range of a position (a ring for bows: minRange > 1
// leaves a dead zone up close, which the overlay draws honestly).
export function attackRing(map, x, y, minRange, maxRange) {
  const tiles = [];
  for (let ty = y - maxRange; ty <= y + maxRange; ty++) {
    for (let tx = x - maxRange; tx <= x + maxRange; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d < minRange || d > maxRange) continue;
      if (!terrainAt(map, tx, ty)) continue;
      tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// Bresenham sight line: crag rock blocks shots, pinewood only gives cover.
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  while (!(x === bx && y === by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    const t = terrainAt(map, x, y);
    if (t && t.blocksSight) return false;
  }
  return true;
}

export function adjacentTiles(x, y) {
  return [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
}
