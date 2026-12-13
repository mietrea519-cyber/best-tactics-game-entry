// Emberward Tactics — main game state and turn orchestration.
// A squad of five Wardens (blade, bow, emberfire, mend, bulwark) holds
// the Ember Coast against drowned raiders across three missions.
// Move + act each turn; terrain cover, high ground and flanking decide
// fights; XP and levels carry between missions. Battles are seeded.

import { MISSIONS, missionByIndex } from './missions.js';
import { SQUAD_ROSTER, makeUnit, classOf, isHealer, grantXp } from './units.js';
import { reachableTiles, attackRing, unitAt, manhattan, hasLineOfSight } from './pathfinding.js';
import { canTarget, forecastAttack, resolveAttack, applyHeal, effectiveMaxRange } from './combat.js';
import { planEnemyAction, enemyIntent, sortByInitiative } from './enemy-ai.js';
import { makeSeededRandom } from './rng.js';
import { attachInput } from './input.js';
import { unlockAudio, toggleMute, sfx } from './audio.js';
import { LAYOUT, tileAt, tileCenter, pointInRect, drawGame } from './renderer.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20261213;

const state = {
  screen: 'missions',
  missionIndex: 0,
  map: MISSIONS[0],
  units: [],
  selectedId: null,
  actingId: null,
  hover: null,
  hoverPx: 0, hoverPy: 0, hoverCard: -1,
  phase: 'player',
  turn: 1,
  kills: 0,
  log: [],
  floaters: [], particles: [], projectiles: [],
  reachable: null, attackRingTiles: null, targetableIds: new Set(),
  hoverPath: null, forecast: null, focusUnit: null,
  abilityArmed: false,
  intents: new Map(),
  banner: null,
  busy: false,
  time: 0,
  unlocked: 0,
  completed: [false, false, false],
  squadPreview: [],
  resultRows: [],
  random: makeSeededRandom(seed),
};

// Persistent squad progression between missions.
const squadProgress = SQUAD_ROSTER.map(member => ({ ...member, level: 1, xp: 0 }));
const missionXpAtStart = new Map();

function refreshSquadPreview() {
  state.squadPreview = squadProgress.map((member, i) => {
    const unit = makeUnit(member.classKey, member.name, i, 0, member.level);
    unit.xp = member.xp;
    return unit;
  });
}

function logLine(message) {
  state.log.push(message);
  if (state.log.length > 30) state.log.shift();
}

function selectedUnit() {
  return state.units.find(u => u.id === state.selectedId && !u.dead) || null;
}

function livingPlayers() {
  return state.units.filter(u => u.side === 'player' && !u.dead);
}

function livingEnemies() {
  return state.units.filter(u => u.side === 'enemy' && !u.dead);
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function showBanner(text, color) {
  state.banner = { text, color, life: 1.5 };
}

function addFloater(x, y, text, color, size) {
  const c = tileCenter(x, y);
  state.floaters.push({ x: c.px, y: c.py - 52, text, color, size: size || 24, life: 1.25 });
}

function burstParticles(x, y, color, count) {
  const c = tileCenter(x, y);
  for (let i = 0; i < (count || 16); i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 40 + Math.random() * 130;
    state.particles.push({
      x: c.px, y: c.py - 6,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60,
      size: 2 + Math.random() * 3.4, color, life: 0.55 + Math.random() * 0.4,
    });
  }
}

// ---- derived overlays ----------------------------------------------------

function abilityTargetIds(unit) {
  const ids = new Set();
  if (!unit || unit.acted) return ids;
  for (const other of state.units) {
    if (other.dead) continue;
    const d = manhattan(unit.x, unit.y, other.x, other.y);
    if (state.abilityArmed && unit.classKey === 'mender') {
      if (other.side === 'player' && d <= 2) ids.add(other.id);
    } else if (state.abilityArmed && unit.classKey === 'embermage') {
      if (other.side === 'enemy' && d <= 2 &&
          (d <= 1 || hasLineOfSight(state.map, unit.x, unit.y, other.x, other.y))) ids.add(other.id);
    } else if (state.abilityArmed && unit.classKey === 'bulwark') {
      if (other.side === 'enemy' && d === 1) ids.add(other.id);
    } else if (other.side === 'enemy' && canTarget(state.map, unit, other)) {
      ids.add(other.id);
    }
  }
  return ids;
}

function refreshDerived() {
  const selected = selectedUnit();
  state.reachable = selected && !selected.moved && state.phase === 'player'
    ? reachableTiles(state.map, state.units, selected) : null;
  if (selected && !selected.acted && state.phase === 'player') {
    const maxRange = state.abilityArmed && selected.classKey === 'embermage'
      ? 2 : effectiveMaxRange(state.map, selected);
    const minRange = state.abilityArmed ? 1 : selected.minRange;
    state.attackRingTiles = attackRing(state.map, selected.x, selected.y, minRange, maxRange);
    state.targetableIds = abilityTargetIds(selected);
  } else {
    state.attackRingTiles = null;
    state.targetableIds = new Set();
  }
  state.hoverPath = null;
  if (state.reachable && state.hover) {
    const entry = state.reachable.get(state.hover.x + ',' + state.hover.y);
    if (entry) state.hoverPath = entry.path;
  }
  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  state.focusUnit = hoverUnit || selected || livingPlayers()[0] || null;
  state.forecast = null;
  if (selected && hoverUnit && hoverUnit.side === 'enemy' &&
      state.targetableIds.has(hoverUnit.id) && selected.classKey !== 'mender') {
    const opts = state.abilityArmed && selected.classKey === 'longbow'
      ? { ignoreCover: true, guaranteed: true } : {};
    const f = forecastAttack(state.map, state.units, selected, hoverUnit, opts);
    state.forecast = { ...f, attackerName: selected.name, targetName: hoverUnit.name };
  }
}

function refreshIntents() {
  state.intents = new Map();
  for (const enemy of livingEnemies()) {
    state.intents.set(enemy.id, enemyIntent(state.map, state.units, enemy));
  }
}

// ---- mission setup -------------------------------------------------------

function startMission(index) {
  const mission = missionByIndex(index);
  state.missionIndex = index;
  state.map = mission;
  state.screen = 'battle';
  state.phase = 'player';
  state.turn = 1;
  state.kills = 0;
  state.busy = false;
  state.abilityArmed = false;
  state.hover = null;
  state.floaters = []; state.particles = []; state.projectiles = [];
  state.random = makeSeededRandom(seed + index * 7919);
  missionXpAtStart.clear();
  const squad = mission.squad.map(([x, y], i) => {
    const member = squadProgress[i];
    const unit = makeUnit(member.classKey, member.name, x, y, member.level);
    unit.xp = member.xp;
    missionXpAtStart.set(unit.name, { level: member.level, xp: member.xp, gained: 0 });
    return unit;
  });
  const enemies = mission.enemies.map(([classKey, name, x, y]) =>
    makeUnit(classKey, name, x, y, 1));
  state.units = squad.concat(enemies);
  state.selectedId = squad[0].id;
  state.log = [];
  logLine(mission.title + ' — ' + mission.objective + '.');
  logLine('Blue tiles: movement. Red reticles: enemies in range. Hover for a damage forecast.');
  refreshIntents();
  refreshDerived();
  showBanner('MISSION START', '#24507e');
  sfx.turnStart();
}

function saveSquadProgress() {
  for (const unit of state.units) {
    if (unit.side !== 'player') continue;
    const member = squadProgress.find(m => m.name === unit.name);
    if (member) { member.level = unit.level; member.xp = unit.xp; }
  }
  refreshSquadPreview();
}

function finishMission(won) {
  state.screen = won ? 'victory' : 'defeat';
  state.phase = 'player';
  state.actingId = null;
  if (won) {
    state.completed[state.missionIndex] = true;
    state.unlocked = Math.max(state.unlocked,
      Math.min(MISSIONS.length - 1, state.missionIndex + 1));
  }
  state.resultRows = state.units
    .filter(u => u.side === 'player')
    .map(unit => {
      const start = missionXpAtStart.get(unit.name) || { level: 1, gained: 0 };
      let bonus = 0;
      if (won && !unit.dead) {
        bonus = 35;
        const leveled = grantXp(unit, bonus);
        if (leveled) logLine(unit.name + ' reached level ' + unit.level + '!');
      }
      const totalGained = (start.gained || 0) + bonus;
      const leveled = unit.level > start.level;
      return {
        unit, xpGained: totalGained, leveled,
        note: unit.dead ? 'Fell in battle — will recover for the next mission'
          : leveled ? 'LEVEL UP! Now level ' + unit.level + ' · HP ' + unit.hp + '/' + unit.maxHp
          : 'Level ' + unit.level + ' · HP ' + unit.hp + '/' + unit.maxHp +
            ' · ' + classOf(unit).label,
      };
    });
  saveSquadProgress();
  if (won) sfx.victory(); else sfx.defeat();
}

function checkMissionEnd() {
  if (state.screen !== 'battle') return true;
  if (livingEnemies().length === 0) { finishMission(true); return true; }
  if (livingPlayers().length === 0) { finishMission(false); return true; }
  return false;
}

// ---- actions -------------------------------------------------------------

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.drawX = from.x + (to.x - from.x) * (s / steps);
      unit.drawY = from.y + (to.y - from.y) * (s / steps);
      await delay(16);
    }
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.drawX = unit.x;
  unit.drawY = unit.y;
}

async function animateAttack(attacker, target, kind) {
  const from = tileCenter(attacker.x, attacker.y);
  const to = tileCenter(target.x, target.y);
  const distance = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (distance > 1 || kind === 'ember') {
    if (kind === 'ember') sfx.emberBlast(); else sfx.bowShot();
    const flight = 0.3;
    const projectile = {
      x: from.px, y: from.py - 18,
      vx: (to.px - from.px) / flight, vy: (to.py - 18 - (from.py - 18)) / flight,
      kind: kind === 'ember' ? 'ember' : 'arrow', life: flight,
    };
    state.projectiles.push(projectile);
    await delay(flight * 1000);
    state.projectiles = state.projectiles.filter(p => p !== projectile);
  } else {
    sfx.swordHit();
    attacker.lungeX = Math.sign(target.x - attacker.x) * 15;
    attacker.lungeY = Math.sign(target.y - attacker.y) * 15;
    await delay(150);
    attacker.lungeX = 0;
    attacker.lungeY = 0;
    await delay(90);
  }
}

function awardKillXp(attacker, target) {
  if (attacker.side !== 'player') return;
  const gained = target.classKey === 'captain' ? 90 : target.classKey === 'brute' ? 55 : 40;
  const record = missionXpAtStart.get(attacker.name);
  if (record) record.gained += gained;
  const leveled = grantXp(attacker, gained);
  addFloater(attacker.x, attacker.y, '+' + gained + ' XP', '#ffd27a', 19);
  if (leveled) {
    addFloater(attacker.x, attacker.y, 'LEVEL ' + attacker.level + '!', '#7dd87d', 26);
    logLine(attacker.name + ' reached level ' + attacker.level + '!');
    sfx.levelUp();
  }
}

async function performAttack(attacker, target, options) {
  const opts = options || {};
  const kind = attacker.classKey === 'embermage' ? 'ember'
             : attacker.maxRange > 1 && manhattan(attacker.x, attacker.y, target.x, target.y) > 1
               ? 'arrow' : 'melee';
  await animateAttack(attacker, target, kind);
  const result = resolveAttack(state.map, state.units, attacker, target, state.random, opts);
  if (result.hit) {
    burstParticles(target.x, target.y, kind === 'ember' ? '#ff9a4d' : '#e84a3a', 18);
    addFloater(target.x, target.y, '-' + result.dealt, '#ff6a5a', 30);
    logLine(attacker.name + ' hits ' + target.name + ' for ' + result.dealt +
            (result.flanked ? ' (flanking!)' : '') +
            (result.killed ? ' — ' + target.name + ' is down!' : '.'));
    if (opts.stun && !result.killed) {
      target.stunned = true;
      addFloater(target.x, target.y, 'STUNNED', '#ffd27a', 22);
      logLine(target.name + ' is stunned and will lose its turn.');
    }
    if (result.killed) {
      burstParticles(target.x, target.y, '#f2ead8', 26);
      sfx.death();
      if (target.side === 'enemy') state.kills += 1;
      awardKillXp(attacker, target);
    }
  } else {
    sfx.miss();
    const why = result.cover > 0 ? 'cover!' : result.reasons[0] || 'dodged!';
    addFloater(target.x, target.y, 'MISS — ' + why, '#b8b2a4', 21);
    logLine(attacker.name + ' misses ' + target.name + ' (' + result.hitChance +
            '% to hit' + (result.reasons.length ? '; ' + result.reasons.join(', ') : '') + ').');
  }
  refreshDerived();
  return result;
}

async function performCinderNova(attacker, target) {
  await animateAttack(attacker, target, 'ember');
  const victims = state.units.filter(u =>
    u.side === 'enemy' && !u.dead &&
    manhattan(u.x, u.y, target.x, target.y) <= 1);
  for (const victim of victims) {
    const damage = Math.max(1, 6 + attacker.level - victim.defense);
    victim.hp = Math.max(0, victim.hp - damage);
    victim.flash = 1;
    burstParticles(victim.x, victim.y, '#ff9a4d', 20);
    addFloater(victim.x, victim.y, '-' + damage, '#ffb35a', 28);
    if (victim.hp <= 0) {
      victim.dead = true;
      state.kills += 1;
      logLine('Cinder Nova fells ' + victim.name + '!');
      awardKillXp(attacker, victim);
    }
  }
  logLine(attacker.name + "'s Cinder Nova scorches " + victims.length + ' raider(s).');
}

async function performHeal(healer, ally) {
  sfx.heal();
  burstParticles(ally.x, ally.y, '#7dd87d', 18);
  const amount = applyHeal(healer, ally);
  addFloater(ally.x, ally.y, '+' + amount + ' HP', '#7dd87d', 27);
  logLine(healer.name + ' mends ' + ally.name + ' for ' + amount + ' HP.');
  await delay(320);
}

function selectUnit(unit) {
  if (!unit || unit.dead) return;
  state.selectedId = unit.id;
  state.abilityArmed = false;
  sfx.select();
  refreshDerived();
}

function advanceSelectionIfSpent(unit) {
  if (!(unit.moved && unit.acted)) return;
  const next = livingPlayers().find(u => !(u.moved && u.acted));
  if (next) selectUnit(next);
  else logLine('Every Warden has acted — press END TURN when ready.');
}

async function playerMove(unit, entry) {
  state.busy = true;
  await animateMove(unit, entry.path);
  unit.moved = true;
  logLine(unit.name + ' moves to (' + (unit.x + 1) + ',' + (unit.y + 1) + ')' +
          (unit.acted ? '.' : ' — now pick a target or end the turn.'));
  state.busy = false;
  refreshIntents();
  refreshDerived();
  advanceSelectionIfSpent(unit);
}

async function playerActOnTarget(unit, target) {
  state.busy = true;
  const armed = state.abilityArmed;
  state.abilityArmed = false;
  if (armed && unit.classKey === 'mender') {
    await performHeal(unit, target);
  } else if (armed && unit.classKey === 'embermage') {
    await performCinderNova(unit, target);
    unit.cooldown = classOf(unit).ability.cooldown;
  } else if (armed && unit.classKey === 'longbow') {
    await performAttack(unit, target, { ignoreCover: true, guaranteed: true });
    unit.cooldown = classOf(unit).ability.cooldown;
  } else if (armed && unit.classKey === 'bulwark') {
    await performAttack(unit, target, { stun: true });
    unit.cooldown = classOf(unit).ability.cooldown;
  } else if (isHealer(unit) && target.side === 'player') {
    await performHeal(unit, target);
  } else {
    await performAttack(unit, target, {});
  }
  unit.acted = true;
  unit.piercing = false;
  state.busy = false;
  if (!checkMissionEnd()) {
    refreshIntents();
    refreshDerived();
    advanceSelectionIfSpent(unit);
  }
}

function useSelfAbility(unit) {
  // Shieldwall is instant; the other abilities arm a targeting mode.
  if (unit.classKey === 'warden') {
    unit.shielded = true;
    unit.acted = true;
    unit.cooldown = classOf(unit).ability.cooldown;
    burstParticles(unit.x, unit.y, '#6ab4ff', 16);
    addFloater(unit.x, unit.y, 'SHIELDWALL +4 DEF', '#6ab4ff', 21);
    logLine(unit.name + ' raises Shieldwall: +4 DEF, raiders will come for him.');
    sfx.heal();
    refreshIntents();
    refreshDerived();
    advanceSelectionIfSpent(unit);
    return;
  }
  state.abilityArmed = !state.abilityArmed;
  if (state.abilityArmed) {
    logLine(classOf(unit).ability.name + ' armed — click a highlighted target.');
  }
  sfx.select();
  refreshDerived();
}

// ---- enemy phase ---------------------------------------------------------

async function runEnemyPhase() {
  state.phase = 'enemy';
  state.abilityArmed = false;
  showBanner('ENEMY TURN', '#6e2430');
  refreshDerived();
  await delay(750);
  const order = sortByInitiative(livingEnemies());
  for (const enemy of order) {
    if (enemy.dead || state.screen !== 'battle') continue;
    state.actingId = enemy.id;
    refreshDerived();
    if (enemy.stunned) {
      enemy.stunned = false;
      addFloater(enemy.x, enemy.y, 'STUNNED', '#ffd27a', 21);
      logLine(enemy.name + ' is stunned and loses its turn.');
      await delay(550);
      continue;
    }
    const plan = planEnemyAction(state.map, state.units, enemy);
    if (plan.path && plan.path.length > 1) {
      await animateMove(enemy, plan.path);
    }
    refreshDerived();
    await delay(160);
    if (plan.target && !plan.target.dead && canTarget(state.map, enemy, plan.target)) {
      await performAttack(enemy, plan.target, {});
      await delay(260);
    }
    if (checkMissionEnd()) return;
  }
  state.actingId = null;
  state.turn += 1;
  state.phase = 'player';
  for (const unit of livingPlayers()) {
    unit.moved = false;
    unit.acted = false;
    unit.shielded = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
  }
  const first = livingPlayers()[0];
  if (first) state.selectedId = first.id;
  showBanner('YOUR TURN — ' + state.turn, '#24507e');
  sfx.turnStart();
  logLine('Turn ' + state.turn + ': the Wardens move again.');
  refreshIntents();
  refreshDerived();
}

function endPlayerTurn() {
  if (state.screen !== 'battle' || state.phase !== 'player' || state.busy) return;
  state.busy = true;
  runEnemyPhase().then(() => { state.busy = false; });
}

// ---- input ---------------------------------------------------------------

function explainUntargetable(unit, target) {
  const d = manhattan(unit.x, unit.y, target.x, target.y);
  if (d < unit.minRange) {
    logLine(unit.name + ' is too close: ' + classOf(unit).label +
            ' needs range ' + unit.minRange + '–' + unit.maxRange + '. Step back!');
  } else if (d > effectiveMaxRange(state.map, unit)) {
    logLine(target.name + ' is out of range (' + d + ' tiles; ' + unit.name +
            ' reaches ' + effectiveMaxRange(state.map, unit) + '). Move closer first.');
  } else {
    logLine('No line of sight — crag rock blocks ' + unit.name + "'s shot.");
  }
  sfx.denied();
}

function onBattleClick(px, py, tile) {
  if (state.phase !== 'player' || state.busy) return;
  if (pointInRect(px, py, LAYOUT.endTurnButton)) { endPlayerTurn(); return; }
  const selected = selectedUnit();
  if (pointInRect(px, py, LAYOUT.abilityButton)) {
    if (selected && !selected.acted && selected.cooldown <= 0) useSelfAbility(selected);
    else if (selected && selected.cooldown > 0) {
      logLine(classOf(selected).ability.name + ' is on cooldown for ' +
              selected.cooldown + ' more turn(s).');
      sfx.denied();
    }
    return;
  }
  if (!tile) return;
  const clicked = unitAt(state.units, tile.x, tile.y);

  if (selected && !selected.acted && clicked &&
      state.targetableIds.has(clicked.id) &&
      (clicked.side === 'enemy' || state.abilityArmed || isHealer(selected))) {
    if (!(clicked.id === selected.id && !state.abilityArmed)) {
      playerActOnTarget(selected, clicked);
      return;
    }
  }
  if (clicked && clicked.side === 'player') {
    // A Mender clicking a wounded ally mends them; otherwise select.
    if (selected && isHealer(selected) && !selected.acted &&
        clicked.id !== selected.id && clicked.hp < clicked.maxHp &&
        manhattan(selected.x, selected.y, clicked.x, clicked.y) <= 2) {
      playerActOnTarget(selected, clicked);
      return;
    }
    selectUnit(clicked);
    return;
  }
  if (clicked && clicked.side === 'enemy' && selected) {
    if (selected.acted) logLine(selected.name + ' has already acted this turn.');
    else explainUntargetable(selected, clicked);
    state.hover = tile;
    refreshDerived();
    return;
  }
  if (selected && !selected.moved && state.reachable) {
    const entry = state.reachable.get(tile.x + ',' + tile.y);
    if (entry && !(entry.x === selected.x && entry.y === selected.y)) {
      playerMove(selected, entry);
      return;
    }
  }
  if (selected && selected.moved) {
    logLine(selected.name + ' has already moved. Tab to the next Warden, or end the turn.');
  }
}

const handlers = {
  onHover(px, py, tile) {
    state.hoverPx = px; state.hoverPy = py;
    state.hover = tile;
    state.hoverCard = LAYOUT.missionCards.findIndex(card => pointInRect(px, py, card));
    if (state.screen === 'battle' || state.screen === 'victory' || state.screen === 'defeat') {
      refreshDerived();
    }
  },
  onClick(px, py, tile) {
    unlockAudio();
    if (state.screen === 'missions') {
      const index = LAYOUT.missionCards.findIndex(card => pointInRect(px, py, card));
      if (index >= 0 && index <= state.unlocked) startMission(index);
      else if (index > state.unlocked) sfx.denied();
      return;
    }
    if (state.screen === 'victory' || state.screen === 'defeat') {
      if (pointInRect(px, py, LAYOUT.victoryPrimary)) {
        const next = state.screen === 'victory' && state.missionIndex < MISSIONS.length - 1
          ? state.missionIndex + 1 : state.missionIndex;
        startMission(next);
      } else if (pointInRect(px, py, LAYOUT.victorySecondary)) {
        state.screen = 'missions';
        refreshSquadPreview();
      }
      return;
    }
    onBattleClick(px, py, tile);
  },
  onCancel() {
    if (state.abilityArmed) {
      state.abilityArmed = false;
      refreshDerived();
    }
  },
  onCycleUnit(direction) {
    if (state.screen !== 'battle' || state.phase !== 'player') return;
    const players = livingPlayers();
    if (players.length === 0) return;
    const current = players.findIndex(u => u.id === state.selectedId);
    const next = players[(current + direction + players.length) % players.length];
    selectUnit(next);
  },
  onEndTurnKey() {
    if (state.screen === 'battle') endPlayerTurn();
  },
  onAbilityKey() {
    const selected = selectedUnit();
    if (state.screen === 'battle' && state.phase === 'player' && !state.busy &&
        selected && !selected.acted && selected.cooldown <= 0) {
      useSelfAbility(selected);
    }
  },
  onMuteKey() {
    logLine(toggleMute() ? 'Sound muted.' : 'Sound on.');
  },
  onPickUnit(index) {
    if (state.screen !== 'battle') return;
    const unit = livingPlayers()[index];
    if (unit) selectUnit(unit);
  },
};

attachInput(canvas, { tileAt }, handlers);

// ---- frame loop ----------------------------------------------------------

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  state.time += dt;
  for (const unit of state.units) {
    if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 2.4);
  }
  state.floaters = state.floaters.filter(f => {
    f.y -= dt * 42;
    f.life -= dt;
    return f.life > 0;
  });
  state.particles = state.particles.filter(p => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
    p.life -= dt;
    return p.life > 0;
  });
  state.projectiles.forEach(p => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  });
  if (state.banner && state.banner.life > 0) state.banner.life -= dt;
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}

// ---- staged scenes for screenshots (?shot=cover|attack|mission|victory) --

function placeUnit(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
  if (hp !== undefined) unit.hp = hp;
}

function stageShot(name) {
  if (name === 'mission') {
    state.screen = 'missions';
    state.unlocked = 1;
    state.completed = [true, false, false];
    state.hoverCard = 1;
    squadProgress[0].level = 2; squadProgress[1].level = 3;
    squadProgress[2].level = 2; squadProgress[4].level = 2;
    refreshSquadPreview();
    return;
  }
  startMission(0);
  state.banner = null;
  const byName = {};
  for (const unit of state.units) (byName[unit.name] = byName[unit.name] || []).push(unit);
  const bram = byName.Bram[0], sella = byName.Sella[0], ondine = byName.Ondine[0];
  const pell = byName.Pell[0], halla = byName.Halla[0];
  const raiders = state.units.filter(u => u.classKey === 'raider');
  const skitters = state.units.filter(u => u.classKey === 'skitter');
  const hexer = state.units.find(u => u.classKey === 'hexer');
  const brute = state.units.find(u => u.classKey === 'brute');

  if (name === 'cover') {
    state.turn = 3;
    placeUnit(bram, 5, 4, 21);
    placeUnit(sella, 5, 6, 19);
    placeUnit(ondine, 3, 6, 14);
    placeUnit(pell, 4, 6, 20);
    placeUnit(halla, 6, 4, 33);
    placeUnit(raiders[0], 7, 4, 13);
    placeUnit(raiders[1], 8, 3, 20);
    placeUnit(skitters[0], 8, 1, 9);
    placeUnit(skitters[1], 8, 6, 14);
    placeUnit(hexer, 9, 3, 15);
    placeUnit(brute, 9, 4, 27);
    bram.level = 2; sella.level = 2;
    state.selectedId = sella.id;
    state.hover = { x: 6, y: 5 };
    state.log = [
      'Bram holds the bridge — Shieldwall ready.',
      'Skitter darts toward the back line!',
      'Sella selected: blue tiles are her move range, red ring her bow range.',
    ];
    refreshIntents();
    refreshDerived();
  } else if (name === 'attack') {
    state.turn = 4;
    placeUnit(bram, 10, 2, 18);
    placeUnit(sella, 6, 2, 16);
    placeUnit(ondine, 4, 5, 17);
    placeUnit(pell, 3, 4, 12);
    placeUnit(halla, 6, 4, 30);
    placeUnit(raiders[0], 9, 2, 11);
    placeUnit(raiders[1], 8, 4, 20);
    placeUnit(skitters[0], 8, 6, 14);
    placeUnit(skitters[1], 10, 6, 7);
    placeUnit(hexer, 10, 3, 15);
    placeUnit(brute, 9, 5, 24);
    sella.level = 3;
    state.selectedId = sella.id;
    state.hover = { x: 9, y: 2 };
    state.log = [
      'Raider hides in pinewood cover — but Bram flanks him.',
      'Forecast: cover -30%, flanking +10% / +2 dmg.',
      'Click the reticle to loose the arrow.',
    ];
    refreshIntents();
    refreshDerived();
  } else if (name === 'victory') {
    state.turn = 5;
    state.kills = 6;
    placeUnit(bram, 7, 4, 19);
    placeUnit(sella, 6, 3, 16);
    placeUnit(ondine, 5, 5, 14);
    placeUnit(pell, 5, 4, 20);
    placeUnit(halla, 8, 4, 29);
    for (const enemy of livingEnemies()) { enemy.hp = 0; enemy.dead = true; }
    bram.xp = 50; sella.xp = 20; ondine.xp = 45; pell.xp = 10; halla.xp = 35;
    const stagedGains = { Bram: 55, Sella: 40, Ondine: 25, Pell: 15, Halla: 30 };
    for (const unit of livingPlayers()) {
      const record = missionXpAtStart.get(unit.name);
      if (record) record.gained = stagedGains[unit.name] || 0;
    }
    refreshIntents();
    refreshDerived();
    finishMission(true);
  }
}

refreshSquadPreview();
const shot = params.get('shot');
if (shot) stageShot(shot);
window.__emberward = state;
requestAnimationFrame(frame);
