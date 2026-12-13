// Combat: one forecast function feeds both the hover preview and the real
// resolution, so the numbers the player reads are the numbers that roll.

import { coverBonusAt, heightAt } from './terrain.js';
import { manhattan, hasLineOfSight, adjacentTiles, unitAt } from './pathfinding.js';
import { rollPercent } from './rng.js';

export function effectiveMaxRange(map, unit) {
  // High ground stretches a bow or hex by one tile.
  const bonus = heightAt(map, unit.x, unit.y) > 0 && unit.maxRange > 1 ? 1 : 0;
  return unit.maxRange + bonus;
}

export function canTarget(map, attacker, target) {
  const d = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (d < attacker.minRange || d > effectiveMaxRange(map, attacker)) return false;
  if (d > 1 && !hasLineOfSight(map, attacker.x, attacker.y, target.x, target.y)) return false;
  return true;
}

export function isFlanked(units, attacker, target) {
  // An ally of the attacker standing on the far side of the target.
  for (const t of adjacentTiles(target.x, target.y)) {
    const ally = unitAt(units, t.x, t.y);
    if (!ally || ally.side !== attacker.side || ally.id === attacker.id) continue;
    const opposite = Math.sign(t.x - target.x) === -Math.sign(attacker.x - target.x) && t.x !== target.x ||
                     Math.sign(t.y - target.y) === -Math.sign(attacker.y - target.y) && t.y !== target.y;
    if (opposite) return true;
  }
  return false;
}

// The full preview: hit chance, damage, and every reason behind them,
// so a miss always explains itself ("MISS — pinewood cover").
export function forecastAttack(map, units, attacker, target, options) {
  const opts = options || {};
  const ranged = manhattan(attacker.x, attacker.y, target.x, target.y) > 1;
  let hit = ranged ? 82 : 92;
  const reasons = [];
  const cover = opts.ignoreCover ? 0 : coverBonusAt(map, target.x, target.y);
  if (cover > 0) { hit -= cover; reasons.push('cover -' + cover + '%'); }
  if (opts.ignoreCover) reasons.push('piercing: cover ignored');
  const heightEdge = heightAt(map, attacker.x, attacker.y) - heightAt(map, target.x, target.y);
  let damage = attacker.attack;
  if (heightEdge > 0) { hit += 15; damage += 2; reasons.push('high ground +15% / +2 dmg'); }
  if (heightEdge < 0) { hit -= 10; reasons.push('shooting uphill -10%'); }
  const flanked = isFlanked(units, attacker, target);
  if (flanked) { hit += 10; damage += 2; reasons.push('flanking +10% / +2 dmg'); }
  let defense = target.defense + (target.shielded ? 4 : 0);
  if (target.shielded) reasons.push('shieldwall +4 DEF');
  damage = Math.max(1, damage - defense);
  hit = Math.max(5, Math.min(100, hit));
  if (opts.guaranteed) hit = 100;
  return {
    hitChance: hit, damage, ranged, flanked, cover,
    lethal: damage >= target.hp, reasons,
  };
}

export function resolveAttack(map, units, attacker, target, random, options) {
  const forecast = forecastAttack(map, units, attacker, target, options);
  const roll = rollPercent(random);
  const hit = roll < forecast.hitChance;
  let dealt = 0;
  if (hit) {
    dealt = forecast.damage;
    target.hp = Math.max(0, target.hp - dealt);
    target.flash = 1;
    if (target.hp <= 0) target.dead = true;
  }
  return { ...forecast, roll, hit, dealt, killed: target.dead };
}

export function healAmount(healer) {
  return 11 + (healer.level - 1);
}

export function applyHeal(healer, ally) {
  const amount = Math.min(healAmount(healer), ally.maxHp - ally.hp);
  ally.hp += amount;
  return amount;
}
