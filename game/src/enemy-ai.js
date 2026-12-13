// Enemy AI: each raider scores every tile it can reach by the best shot
// it could take from there, preferring kills, wounded targets, the Mender,
// and cover — then commits. Intent is computed the same way a turn early
// so the player can read the threat icons and plan around them.

import { reachableTiles, manhattan } from './pathfinding.js';
import { forecastAttack, effectiveMaxRange } from './combat.js';
import { coverBonusAt, heightAt } from './terrain.js';
import { hasLineOfSight } from './pathfinding.js';

function targetValue(target) {
  let value = 10;
  if (target.classKey === 'mender') value += 8;      // kill the healer first
  if (target.classKey === 'embermage') value += 8;
  if (target.classKey === 'longbow') value += 6;
  value += (1 - target.hp / target.maxHp) * 16;       // finish the wounded
  if (target.shielded) value -= 18;                   // shieldwall deters
  return value;
}

function shotScore(map, units, enemy, fromX, fromY, target) {
  const ghost = { ...enemy, x: fromX, y: fromY };
  const d = manhattan(fromX, fromY, target.x, target.y);
  if (d < enemy.minRange || d > effectiveMaxRange(map, ghost)) return -Infinity;
  if (d > 1 && !hasLineOfSight(map, fromX, fromY, target.x, target.y)) return -Infinity;
  const f = forecastAttack(map, units, ghost, target);
  let score = targetValue(target) + f.damage * 2.2 + f.hitChance * 0.25;
  if (f.lethal) score += 40;
  return score;
}

export function planEnemyAction(map, units, enemy) {
  const players = units.filter(u => u.side === 'player' && !u.dead);
  if (players.length === 0) return { path: null, target: null };
  const reachable = reachableTiles(map, units, enemy);
  let best = null;
  for (const entry of reachable.values()) {
    let bestShot = -Infinity, bestTarget = null;
    for (const target of players) {
      const s = shotScore(map, units, enemy, entry.x, entry.y, target);
      if (s > bestShot) { bestShot = s; bestTarget = target; }
    }
    // Positioning value when no shot is available: close the distance,
    // end in cover or on high ground, stay out of the whole squad's reach.
    const nearest = Math.min(...players.map(p => manhattan(entry.x, entry.y, p.x, p.y)));
    let score = bestShot === -Infinity
      ? -nearest * 3 + coverBonusAt(map, entry.x, entry.y) * 0.15 +
        heightAt(map, entry.x, entry.y) * 4
      : bestShot + coverBonusAt(map, entry.x, entry.y) * 0.1;
    if (enemy.maxRange > 1 && nearest <= 1) score -= 12;  // ranged units keep distance
    if (!best || score > best.score) {
      best = { score, path: entry.path, target: bestShot === -Infinity ? null : bestTarget,
               destX: entry.x, destY: entry.y };
    }
  }
  return best || { path: null, target: null };
}

// What the threat icon over an enemy promises: who it means to hit.
export function enemyIntent(map, units, enemy) {
  if (enemy.stunned) return { kind: 'stunned', label: 'STUNNED' };
  const plan = planEnemyAction(map, units, enemy);
  if (plan.target) return { kind: 'attack', label: '→ ' + plan.target.name, target: plan.target };
  return { kind: 'advance', label: 'ADVANCING' };
}

export function sortByInitiative(units) {
  return units.filter(u => !u.dead)
    .slice()
    .sort((a, b) => (b.speed - a.speed) || (a.id - b.id));
}
