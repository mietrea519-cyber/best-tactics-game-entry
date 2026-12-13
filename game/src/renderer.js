// Renderer: draws the whole game on one canvas — battlefield, turn-order
// strip, unit cards, damage forecast, mission select and victory screens.
// Everything is vector shapes drawn in code; there are no image assets.

import { TERRAIN, terrainKeyAt, describeTerrain } from './terrain.js';
import { classOf, xpForNextLevel } from './units.js';
import { MISSIONS } from './missions.js';
import { sortByInitiative } from './enemy-ai.js';

export const LAYOUT = {
  width: 1280, height: 800,
  boardX: 20, boardY: 108, tile: 66, cols: 12, rows: 9,
  panelX: 828, panelW: 432,
  endTurnButton: { x: 828, y: 640, w: 432, h: 62 },
  abilityButton: { x: 844, y: 470, w: 400, h: 52 },
  missionCards: [0, 1, 2].map(i => ({ x: 60 + i * 400, y: 210, w: 360, h: 380 })),
  victoryPrimary: { x: 440, y: 626, w: 190, h: 54 },
  victorySecondary: { x: 650, y: 626, w: 190, h: 54 },
};

export function tileCenter(x, y) {
  return {
    px: LAYOUT.boardX + x * LAYOUT.tile + LAYOUT.tile / 2,
    py: LAYOUT.boardY + y * LAYOUT.tile + LAYOUT.tile / 2,
  };
}

export function tileAt(px, py) {
  const x = Math.floor((px - LAYOUT.boardX) / LAYOUT.tile);
  const y = Math.floor((py - LAYOUT.boardY) / LAYOUT.tile);
  if (x < 0 || y < 0 || x >= LAYOUT.cols || y >= LAYOUT.rows) return null;
  return { x, y };
}

export function pointInRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

const INK = '#f2ead8';
const DIM = '#b8b2a4';
const PANEL = '#1d2233';
const PANEL_EDGE = '#3a4160';
const GOLD = '#ffd27a';
const RED = '#ff6a5a';
const BLUE = '#6ab4ff';
const GREEN = '#7dd87d';

function font(size, weight) {
  return (weight || 600) + ' ' + size + 'px "Segoe UI", "Helvetica Neue", Arial, sans-serif';
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = fill || PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = font(size, weight);
  ctx.fillStyle = color || INK;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, size, color) {
  ctx.font = font(size, 500);
  const words = str.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', 500);
      line = word; cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', 500);
  return cy + lineHeight;
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function drawBackdrop(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, LAYOUT.height);
  grad.addColorStop(0, '#161b2b');
  grad.addColorStop(0.55, '#10131c');
  grad.addColorStop(1, '#0b0e16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  // Drifting ember motes.
  for (let i = 0; i < 42; i++) {
    const seed = hash2(i, 7);
    const ex = (seed * 1400 + time * (6 + seed * 14)) % 1320 - 20;
    const ey = 800 - ((hash2(i, 13) * 900 + time * (10 + seed * 22)) % 860);
    ctx.globalAlpha = 0.12 + seed * 0.3;
    ctx.fillStyle = '#ffb35a';
    ctx.beginPath();
    ctx.arc(ex, ey, 1 + seed * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- terrain tiles -------------------------------------------------------

function drawTileArt(ctx, key, px, py, size, gx, gy, time) {
  const t = TERRAIN[key] || TERRAIN['.'];
  const checker = (gx + gy) % 2 === 0;
  ctx.fillStyle = t.fill;
  ctx.fillRect(px, py, size, size);
  if (checker) {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(px, py, size, size);
  }
  const r1 = hash2(gx, gy), r2 = hash2(gy, gx + 31);
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, size, size);
  ctx.clip();
  if (key === '.') {
    ctx.strokeStyle = t.detail;
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const bx = px + 8 + hash2(gx * 4 + i, gy) * (size - 16);
      const by = py + size - 8 - hash2(gx, gy * 4 + i) * 18;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 8, bx + 5, by - 11);
      ctx.stroke();
    }
  } else if (key === 'F') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 14 + i * 19 + r1 * 6;
      const ty = py + size - 10 - (i % 2) * 16;
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(tx - 2, ty - 8, 4, 9);
      ctx.fillStyle = i % 2 ? '#2e5230' : '#38663c';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 38);
      ctx.lineTo(tx - 13, ty - 8);
      ctx.lineTo(tx + 13, ty - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 38);
      ctx.lineTo(tx - 6, ty - 14);
      ctx.lineTo(tx + 2, ty - 14);
      ctx.closePath();
      ctx.fill();
    }
  } else if (key === 'H') {
    ctx.strokeStyle = t.detail;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(px + size / 2, py + size / 2 + 6, 26 - i * 8, 15 - i * 4.5, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, '▲', px + size - 11, py + 11, 13, '#6e5a30', 'center', 800);
  } else if (key === '~') {
    ctx.strokeStyle = t.detail;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 19 + Math.sin(time * 2 + gx + i) * 2;
      ctx.beginPath();
      for (let wx = 0; wx <= size; wx += 6) {
        const yy = wy + Math.sin((wx + gx * 20) / 9 + time * 3) * 2.4;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
  } else if (key === 'B') {
    ctx.fillStyle = t.detail;
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 5 + i * 16, size - 6, 11);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px, py, 5, size);
    ctx.fillRect(px + size - 5, py, 5, size);
  } else if (key === '#') {
    ctx.fillStyle = t.detail;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + size - 6);
    ctx.lineTo(px + 18, py + 16);
    ctx.lineTo(px + 34, py + 6);
    ctx.lineTo(px + size - 8, py + 26);
    ctx.lineTo(px + size - 4, py + size - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(px + 34, py + 6);
    ctx.lineTo(px + 26, py + 34);
    ctx.lineTo(px + 44, py + 34);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'S') {
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect(px + 14, py + size - 16, size - 28, 9);
    ctx.fillRect(px + 20, py + 22, 6, size - 38);
    ctx.fillRect(px + size - 26, py + 22, 6, size - 38);
    const flicker = 1 + Math.sin(time * 9 + gx) * 0.14;
    const flame = ctx.createRadialGradient(px + size / 2, py + 26, 2, px + size / 2, py + 26, 17 * flicker);
    flame.addColorStop(0, '#fff3c4');
    flame.addColorStop(0.45, '#ffb35a');
    flame.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(px + size / 2, py + 26, 17 * flicker, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'r') {
    ctx.fillStyle = t.detail;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash2(gx + i, gy * 3) * (size - 20),
                  py + 10 + hash2(gx * 3, gy + i) * (size - 20), 5, 3.4, r1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'L') {
    ctx.strokeStyle = '#2e1c16';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + size - 10);
    ctx.lineTo(px + 26, py + 34);
    ctx.lineTo(px + 40, py + 42);
    ctx.lineTo(px + size - 10, py + 14);
    ctx.stroke();
    ctx.strokeStyle = t.detail;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    const glow = 0.5 + Math.sin(time * 4 + gx * 2) * 0.25;
    ctx.fillStyle = 'rgba(255,140,60,' + glow * 0.35 + ')';
    ctx.beginPath();
    ctx.arc(px + size / 2, py + size / 2, 20, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'a') {
    ctx.fillStyle = t.detail;
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(px + 6 + hash2(gx * 6 + i, gy) * (size - 12),
                   py + 6 + hash2(gx, gy * 6 + i) * (size - 12), 3, 3);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(16,20,30,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, size - 1, size - 1);
}

// ---- unit figures --------------------------------------------------------

function drawUnitFigure(ctx, unit, cx, cy, scale, time) {
  const c = classOf(unit);
  const s = scale || 1;
  const bob = Math.sin(time * 3 + unit.id * 1.7) * 1.6 * s;
  const x = cx + unit.lungeX * s;
  const y = cy + bob + unit.lungeY * s;
  const spent = unit.side === 'player' && unit.moved && unit.acted;
  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  // Ground shadow + side ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24 * s, 20 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? BLUE : RED;
  ctx.lineWidth = 2.6 * s;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24 * s, 21 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.stroke();

  const wide = unit.classKey === 'bulwark' || unit.classKey === 'brute' ? 1.35
             : unit.classKey === 'skitter' ? 0.85 : 1;
  const tall = unit.classKey === 'skitter' ? 0.72 : 1;
  // Cloak / body.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.moveTo(x - 15 * s * wide, y + 24 * s);
  ctx.quadraticCurveTo(x - 14 * s * wide, y - 6 * s * tall, x - 8 * s * wide, y - 14 * s * tall);
  ctx.lineTo(x + 8 * s * wide, y - 14 * s * tall);
  ctx.quadraticCurveTo(x + 14 * s * wide, y - 6 * s * tall, x + 15 * s * wide, y + 24 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(x - 15 * s * wide, y + 18 * s, 30 * s * wide, 6 * s);
  // Sash in trim colour.
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 9 * s * wide, y - 8 * s * tall);
  ctx.lineTo(x + 10 * s * wide, y + 12 * s);
  ctx.stroke();
  // Head.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(x, y - 21 * s * tall, 9 * s, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#20242e';
  ctx.fillRect(x - 4.4 * s, y - 22.5 * s * tall, 2.4 * s, 2.4 * s);
  ctx.fillRect(x + 2 * s, y - 22.5 * s * tall, 2.4 * s, 2.4 * s);

  // Class silhouettes: headgear and weapon make each class readable.
  ctx.lineWidth = 3 * s;
  if (unit.classKey === 'warden') {
    ctx.fillStyle = '#d8dee8';
    ctx.beginPath(); ctx.arc(x, y - 24 * s, 9.5 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(x, y - 33 * s); ctx.quadraticCurveTo(x + 9 * s, y - 38 * s, x + 13 * s, y - 30 * s); ctx.stroke();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(x + 13 * s, y + 8 * s); ctx.lineTo(x + 24 * s, y - 14 * s); ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(x + 10 * s, y + 3 * s); ctx.lineTo(x + 17 * s, y + 8 * s); ctx.stroke();
  } else if (unit.classKey === 'longbow') {
    ctx.fillStyle = '#2e5230';
    ctx.beginPath();
    ctx.moveTo(x - 11 * s, y - 16 * s); ctx.quadraticCurveTo(x, y - 38 * s, x + 11 * s, y - 16 * s);
    ctx.quadraticCurveTo(x, y - 24 * s, x - 11 * s, y - 16 * s); ctx.fill();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.2 * s;
    ctx.beginPath(); ctx.arc(x + 15 * s, y - 2 * s, 17 * s, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#f2ead8'; ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(x + 15 * s + Math.cos(-1.25) * 17 * s, y - 2 * s + Math.sin(-1.25) * 17 * s);
    ctx.lineTo(x + 15 * s + Math.cos(1.25) * 17 * s, y - 2 * s + Math.sin(1.25) * 17 * s);
    ctx.stroke();
  } else if (unit.classKey === 'embermage') {
    ctx.fillStyle = '#8e3b1e';
    ctx.beginPath();
    ctx.moveTo(x - 13 * s, y - 26 * s); ctx.lineTo(x + 3 * s, y - 48 * s); ctx.lineTo(x + 12 * s, y - 26 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(x - 14 * s, y - 28 * s, 27 * s, 4 * s);
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(x + 16 * s, y + 22 * s); ctx.lineTo(x + 19 * s, y - 20 * s); ctx.stroke();
    const pulse = 1 + Math.sin(time * 6 + unit.id) * 0.18;
    const orb = ctx.createRadialGradient(x + 19 * s, y - 25 * s, 1, x + 19 * s, y - 25 * s, 9 * s * pulse);
    orb.addColorStop(0, '#fff3c4'); orb.addColorStop(0.5, '#ffb35a'); orb.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(x + 19 * s, y - 25 * s, 9 * s * pulse, 0, Math.PI * 2); ctx.fill();
  } else if (unit.classKey === 'mender') {
    ctx.fillStyle = '#f5f0e0';
    ctx.beginPath();
    ctx.moveTo(x - 11 * s, y - 15 * s); ctx.quadraticCurveTo(x, y - 36 * s, x + 11 * s, y - 15 * s);
    ctx.quadraticCurveTo(x, y - 22 * s, x - 11 * s, y - 15 * s); ctx.fill();
    ctx.strokeStyle = '#c2542e'; ctx.lineWidth = 4.4 * s;
    ctx.beginPath();
    ctx.moveTo(x, y - 4 * s); ctx.lineTo(x, y + 12 * s);
    ctx.moveTo(x - 7 * s, y + 2 * s); ctx.lineTo(x + 7 * s, y + 2 * s);
    ctx.stroke();
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(x + 16 * s, y + 22 * s); ctx.lineTo(x + 17 * s, y - 16 * s); ctx.stroke();
  } else if (unit.classKey === 'bulwark') {
    ctx.fillStyle = '#b8b2c8';
    ctx.beginPath(); ctx.arc(x, y - 24 * s, 10 * s, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 10 * s, y - 24 * s, 20 * s, 4 * s);
    ctx.fillStyle = '#5e5480';
    roundRect(ctx, x + 6 * s, y - 14 * s, 20 * s, 38 * s, 5 * s); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 2.4 * s;
    roundRect(ctx, x + 6 * s, y - 14 * s, 20 * s, 38 * s, 5 * s); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(x + 16 * s, y + 5 * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
  } else if (unit.classKey === 'captain') {
    ctx.fillStyle = '#3a1420';
    ctx.beginPath();
    ctx.moveTo(x - 16 * s, y - 12 * s); ctx.lineTo(x - 22 * s, y + 24 * s); ctx.lineTo(x - 6 * s, y + 24 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = GOLD;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 7 * s - 3 * s, y - 28 * s);
      ctx.lineTo(x + i * 7 * s, y - 38 * s);
      ctx.lineTo(x + i * 7 * s + 3 * s, y - 28 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillRect(x - 10 * s, y - 29 * s, 20 * s, 4 * s);
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(x + 13 * s, y + 10 * s); ctx.quadraticCurveTo(x + 26 * s, y - 2 * s, x + 22 * s, y - 16 * s); ctx.stroke();
  } else if (unit.classKey === 'hexer') {
    ctx.fillStyle = '#2e2448';
    ctx.beginPath();
    ctx.moveTo(x - 13 * s, y - 25 * s); ctx.quadraticCurveTo(x - 2 * s, y - 46 * s, x + 14 * s, y - 34 * s);
    ctx.lineTo(x + 12 * s, y - 25 * s); ctx.closePath(); ctx.fill();
    text(ctx, '☾', x + 18 * s, y - 24 * s, 17 * s, '#b8a6e8', 'center', 800);
    ctx.strokeStyle = '#3a2c50'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(x + 15 * s, y + 22 * s); ctx.lineTo(x + 17 * s, y - 16 * s); ctx.stroke();
  } else if (unit.classKey === 'brute') {
    ctx.fillStyle = '#4a3220';
    ctx.beginPath(); ctx.arc(x - 16 * s, y - 10 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 16 * s, y - 10 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(x + 18 * s, y + 14 * s); ctx.lineTo(x + 26 * s, y - 16 * s); ctx.stroke();
    ctx.fillStyle = '#6e6a72';
    ctx.beginPath(); ctx.arc(x + 27 * s, y - 19 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
  } else if (unit.classKey === 'skitter') {
    ctx.strokeStyle = '#d8e6a0'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(x - 6 * s, y - 28 * s); ctx.lineTo(x - 13 * s, y - 38 * s);
    ctx.moveTo(x + 6 * s, y - 28 * s); ctx.lineTo(x + 13 * s, y - 38 * s);
    ctx.stroke();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.moveTo(x + 12 * s, y + 6 * s); ctx.lineTo(x + 21 * s, y - 4 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 12 * s, y + 6 * s); ctx.lineTo(x - 21 * s, y - 4 * s); ctx.stroke();
  } else { // raider
    ctx.strokeStyle = '#d8c9a6'; ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y - 27 * s); ctx.quadraticCurveTo(x - 16 * s, y - 34 * s, x - 14 * s, y - 40 * s);
    ctx.moveTo(x + 8 * s, y - 27 * s); ctx.quadraticCurveTo(x + 16 * s, y - 34 * s, x + 14 * s, y - 40 * s);
    ctx.stroke();
    ctx.strokeStyle = '#e8edf5'; ctx.lineWidth = 3.2 * s;
    ctx.beginPath(); ctx.moveTo(x + 13 * s, y + 9 * s); ctx.quadraticCurveTo(x + 25 * s, y, x + 21 * s, y - 13 * s); ctx.stroke();
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y - 4 * s, 24 * s, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Class glyph badge.
  ctx.fillStyle = unit.side === 'player' ? '#24507e' : '#6e2430';
  ctx.beginPath(); ctx.arc(cx + 21 * s, cy + 17 * s, 10.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6 * s; ctx.stroke();
  text(ctx, c.glyph, cx + 21 * s, cy + 18 * s, 13 * s, '#fff', 'center', 800);
  if (unit.level > 1) {
    text(ctx, 'Lv' + unit.level, cx - 22 * s, cy + 18 * s, 11 * s, GOLD, 'center', 800);
  }
  if (unit.shielded) text(ctx, '⛨', cx - 23 * s, cy - 26 * s, 16 * s, BLUE, 'center', 800);
  if (unit.stunned) text(ctx, '✶ ✶', cx, cy - 42 * s, 13 * s, GOLD, 'center', 800);
}

function drawHpBar(ctx, unit, cx, cy, w) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  roundRect(ctx, cx - w / 2 - 1, cy - 6, w + 2, 12, 4);
  ctx.fillStyle = 'rgba(10,12,20,0.82)';
  ctx.fill();
  roundRect(ctx, cx - w / 2, cy - 5, Math.max(3, w * frac), 10, 3);
  ctx.fillStyle = frac > 0.55 ? '#57c95e' : frac > 0.28 ? '#e8b13a' : '#e84a3a';
  ctx.fill();
  text(ctx, unit.hp + '/' + unit.maxHp, cx, cy + 0.5, 10.5, '#fff', 'center', 800);
}

// ---- battle screen -------------------------------------------------------

function drawTopBar(ctx, state) {
  const mission = MISSIONS[state.missionIndex];
  panel(ctx, 12, 8, 1256, 46, '#1a1f30');
  text(ctx, '⚔ EMBERWARD TACTICS', 28, 32, 21, GOLD, 'left', 800);
  text(ctx, mission.title, 330, 32, 17, INK, 'left', 700);
  const enemiesLeft = state.units.filter(u => u.side === 'enemy' && !u.dead).length;
  const phaseLabel = state.phase === 'player' ? 'YOUR TURN' : 'ENEMY TURN';
  roundRect(ctx, 880, 16, 150, 30, 8);
  ctx.fillStyle = state.phase === 'player' ? '#24507e' : '#6e2430';
  ctx.fill();
  text(ctx, phaseLabel, 955, 32, 15, '#fff', 'center', 800);
  text(ctx, 'Turn ' + state.turn + '   ·   Enemies left: ' + enemiesLeft,
       1248, 32, 16, DIM, 'right', 700);
}

function drawTurnOrderStrip(ctx, state) {
  text(ctx, 'TURN ORDER', 20, 80, 13, DIM, 'left', 800);
  text(ctx, '(fastest acts first)', 20, 96, 10.5, '#7d7868', 'left', 500);
  const order = sortByInitiative(state.units);
  const chipW = 88, gap = 6;
  order.forEach((unit, i) => {
    const x = 118 + i * (chipW + gap);
    if (x + chipW > 1268) return;
    const c = classOf(unit);
    const isSelected = unit.id === state.selectedId;
    const isActing = unit.id === state.actingId;
    const spent = unit.side === 'player' && unit.moved && unit.acted;
    roundRect(ctx, x, 60, chipW, 40, 8);
    ctx.fillStyle = isActing ? '#6e2430' : unit.side === 'player' ? '#22344e' : '#3a2230';
    ctx.fill();
    ctx.strokeStyle = isSelected ? GOLD : isActing ? RED : PANEL_EDGE;
    ctx.lineWidth = isSelected || isActing ? 2.6 : 1.2;
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(x + 17, 80, 13, 0, Math.PI * 2); ctx.fill();
    text(ctx, c.glyph, x + 17, 81, 15, '#fff', 'center', 800);
    text(ctx, unit.name, x + 34, 72, 12.5, spent ? '#8a8578' : INK, 'left', 700);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x + 34, 84, 46, 6);
    ctx.fillStyle = frac > 0.5 ? '#57c95e' : frac > 0.28 ? '#e8b13a' : '#e84a3a';
    ctx.fillRect(x + 34, 84, 46 * frac, 6);
    if (spent) text(ctx, '✓', x + chipW - 10, 70, 13, GREEN, 'center', 800);
    if (unit.stunned) text(ctx, '✶', x + chipW - 10, 70, 13, GOLD, 'center', 800);
  });
}

function drawBoard(ctx, state) {
  const { boardX, boardY, tile } = LAYOUT;
  // Board frame.
  roundRect(ctx, boardX - 6, boardY - 6, LAYOUT.cols * tile + 12, LAYOUT.rows * tile + 12, 10);
  ctx.fillStyle = '#141927';
  ctx.fill();
  ctx.strokeStyle = '#4a3a28';
  ctx.lineWidth = 3;
  ctx.stroke();

  for (let y = 0; y < LAYOUT.rows; y++) {
    for (let x = 0; x < LAYOUT.cols; x++) {
      drawTileArt(ctx, terrainKeyAt(state.map, x, y),
                  boardX + x * tile, boardY + y * tile, tile, x, y, state.time);
    }
  }

  const selected = state.units.find(u => u.id === state.selectedId && !u.dead);

  // Attack / heal ring under everything else so it never hides the board.
  if (selected && state.phase === 'player' && !selected.acted && state.attackRingTiles) {
    for (const t of state.attackRingTiles) {
      const px = boardX + t.x * tile, py = boardY + t.y * tile;
      ctx.fillStyle = state.abilityArmed ? 'rgba(255,170,60,0.20)' : 'rgba(255,80,60,0.14)';
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(255,106,90,0.55)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 3, py + 3, tile - 6, tile - 6);
    }
  }

  // Movement range: blue wash with a bright rim on the frontier.
  if (selected && state.phase === 'player' && !selected.moved && state.reachable) {
    for (const entry of state.reachable.values()) {
      if (entry.x === selected.x && entry.y === selected.y) continue;
      const px = boardX + entry.x * tile, py = boardY + entry.y * tile;
      ctx.fillStyle = 'rgba(70,150,255,0.34)';
      ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(150,205,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, tile - 5, tile - 5);
      ctx.fillStyle = 'rgba(230,245,255,0.9)';
      ctx.beginPath();
      ctx.arc(px + tile / 2, py + tile / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Path preview to the hovered destination.
    if (state.hoverPath && state.hoverPath.length > 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.setLineDash([2, 9]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      state.hoverPath.forEach((step, i) => {
        const c = tileCenter(step.x, step.y);
        if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Hover tile + selected brackets.
  if (state.hover && state.phase === 'player') {
    const px = boardX + state.hover.x * tile, py = boardY + state.hover.y * tile;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(px + 2, py + 2, tile - 4, tile - 4);
  }
  if (selected) {
    const c = tileCenter(selected.x, selected.y);
    const pulse = 3 + Math.sin(state.time * 5) * 1.6;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.4;
    const hx = tile / 2 - 3 + pulse, hy = tile / 2 - 3 + pulse;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(c.px + sx * hx, c.py + sy * hy - sy * 15);
      ctx.lineTo(c.px + sx * hx, c.py + sy * hy);
      ctx.lineTo(c.px + sx * hx - sx * 15, c.py + sy * hy);
      ctx.stroke();
    }
  }

  // Targetable enemies pulse with a red reticle.
  if (selected && state.phase === 'player' && !selected.acted) {
    for (const unit of state.units) {
      if (unit.dead || unit.side === selected.side) continue;
      if (!state.targetableIds || !state.targetableIds.has(unit.id)) continue;
      const c = tileCenter(unit.x, unit.y);
      const r = 27 + Math.sin(state.time * 6) * 2.4;
      ctx.strokeStyle = RED;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(c.px, c.py - 4, r, a - 0.42, a + 0.42);
        ctx.stroke();
      }
    }
  }

  // Units, back rows first.
  const sorted = state.units.filter(u => !u.dead)
    .slice().sort((a, b) => a.drawY - b.drawY);
  for (const unit of sorted) {
    const px = boardX + unit.drawX * tile + tile / 2;
    const py = boardY + unit.drawY * tile + tile / 2 + 4;
    drawUnitFigure(ctx, unit, px, py, 1, state.time);
    drawHpBar(ctx, unit, px, py - 44, 52);
    // Name tag.
    ctx.font = font(11.5, 800);
    const nameW = ctx.measureText(unit.name).width + 12;
    roundRect(ctx, px - nameW / 2, py + 30, nameW, 15, 5);
    ctx.fillStyle = unit.side === 'player' ? 'rgba(24,52,84,0.88)' : 'rgba(84,26,34,0.88)';
    ctx.fill();
    text(ctx, unit.name, px, py + 38, 11.5, '#fff', 'center', 800);
    // Enemy intent pill.
    if (unit.side === 'enemy' && state.intents && state.phase === 'player') {
      const intent = state.intents.get(unit.id);
      if (intent) {
        const label = intent.kind === 'attack' ? 'ATK ' + intent.label
                    : intent.kind === 'stunned' ? '✶ STUNNED' : '➤ advancing';
        ctx.font = font(10.5, 800);
        const w = ctx.measureText(label).width + 12;
        roundRect(ctx, px - w / 2, py - 66, w, 16, 6);
        ctx.fillStyle = intent.kind === 'attack' ? 'rgba(120,30,30,0.92)' : 'rgba(40,42,54,0.88)';
        ctx.fill();
        text(ctx, label, px, py - 57.5, 10.5, intent.kind === 'attack' ? '#ffd9d2' : DIM, 'center', 800);
      }
    }
    // Action pips for the squad: move + act.
    if (unit.side === 'player') {
      for (let i = 0; i < 2; i++) {
        const ready = i === 0 ? !unit.moved : !unit.acted;
        ctx.fillStyle = ready ? GOLD : 'rgba(120,116,100,0.5)';
        ctx.beginPath();
        ctx.arc(px - 28, py - 12 + i * 12, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Projectiles, particles, floating combat text.
  for (const p of state.projectiles) {
    ctx.strokeStyle = p.kind === 'ember' ? '#ffb35a' : '#f2ead8';
    ctx.lineWidth = p.kind === 'ember' ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (p.kind === 'ember') {
      ctx.fillStyle = '#ff8a3a';
      ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const particle of state.particles) {
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const floater of state.floaters) {
    ctx.globalAlpha = Math.min(1, floater.life * 1.6);
    ctx.font = font(floater.size, 800);
    ctx.strokeStyle = 'rgba(10,12,20,0.85)';
    ctx.lineWidth = 4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(floater.text, floater.x, floater.y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.globalAlpha = 1;
}

function drawSidePanel(ctx, state) {
  const x = LAYOUT.panelX, w = LAYOUT.panelW;
  panel(ctx, x, 108, w, 516);
  const mission = MISSIONS[state.missionIndex];
  text(ctx, 'OBJECTIVE', x + 18, 130, 12, DIM, 'left', 800);
  text(ctx, mission.objective, x + 18, 150, 16.5, GOLD, 'left', 700);

  const focus = state.focusUnit;
  if (focus) {
    const c = classOf(focus);
    // Portrait medallion.
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(x + 52, 212, 34, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6; ctx.stroke();
    text(ctx, c.glyph, x + 52, 214, 36, '#fff', 'center', 800);
    text(ctx, focus.name, x + 100, 196, 24, INK, 'left', 800);
    text(ctx, c.label + ' · Level ' + focus.level +
              (focus.side === 'enemy' ? ' · ENEMY' : ''),
         x + 100, 220, 15, focus.side === 'enemy' ? RED : BLUE, 'left', 700);
    // HP bar.
    const frac = Math.max(0, focus.hp / focus.maxHp);
    roundRect(ctx, x + 100, 232, 300, 18, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
    roundRect(ctx, x + 100, 232, Math.max(6, 300 * frac), 18, 6);
    ctx.fillStyle = frac > 0.55 ? '#57c95e' : frac > 0.28 ? '#e8b13a' : '#e84a3a';
    ctx.fill();
    text(ctx, 'HP ' + focus.hp + ' / ' + focus.maxHp, x + 392, 242, 13.5, '#fff', 'right', 800);
    // Stat grid.
    const stats = [
      ['MOVE', focus.move], ['ATK', focus.attack], ['DEF', focus.defense + (focus.shielded ? 4 : 0)],
      ['RANGE', focus.minRange === focus.maxRange ? focus.maxRange : focus.minRange + '–' + focus.maxRange],
      ['SPEED', focus.speed],
      ['XP', focus.side === 'player' ? focus.xp + '/' + xpForNextLevel(focus) : '—'],
    ];
    stats.forEach(([label, value], i) => {
      const sx = x + 18 + (i % 3) * 136, sy = 272 + Math.floor(i / 3) * 52;
      panel(ctx, sx, sy, 126, 44, '#161b2b');
      text(ctx, label, sx + 63, sy + 13, 11, DIM, 'center', 800);
      text(ctx, String(value), sx + 63, sy + 31, 19, INK, 'center', 800);
    });
    wrapText(ctx, c.blurb, x + 18, 392, w - 36, 19, 14.5, DIM);
    if (focus.side === 'player') {
      text(ctx, (focus.moved ? '✓ moved' : '● can move') + '    ' +
                (focus.acted ? '✓ acted' : '● can act'),
           x + 18, 432, 14.5, focus.moved && focus.acted ? DIM : GREEN, 'left', 700);
    }
  }

  // Ability button (or enemy intent readout).
  const btn = LAYOUT.abilityButton;
  if (focus && focus.side === 'player' && classOf(focus).ability) {
    const ability = classOf(focus).ability;
    const ready = focus.cooldown <= 0 && !focus.acted && state.phase === 'player';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
    ctx.fillStyle = state.abilityArmed ? '#8a5a1e' : ready ? '#2e4a2e' : '#232838';
    ctx.fill();
    ctx.strokeStyle = state.abilityArmed ? GOLD : ready ? GREEN : PANEL_EDGE;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    const suffix = focus.cooldown > 0 ? '  (cooldown ' + focus.cooldown + ')'
                 : state.abilityArmed ? '  — ARMED: pick a target' : '  [A]';
    text(ctx, ability.icon + '  ' + ability.name + suffix,
         btn.x + 16, btn.y + 17, 17, ready || state.abilityArmed ? INK : DIM, 'left', 800);
    text(ctx, ability.text, btn.x + 16, btn.y + 38, 13, DIM, 'left', 500);
  } else if (focus && focus.side === 'enemy') {
    panel(ctx, btn.x, btn.y, btn.w, btn.h, '#2a1c26');
    const intent = state.intents && state.intents.get(focus.id);
    const label = !intent ? '—'
      : intent.kind === 'attack' ? 'Intent: attack ' + intent.target.name + ' next turn'
      : intent.kind === 'stunned' ? 'Intent: stunned — loses its turn'
      : 'Intent: advancing toward your squad';
    text(ctx, '⚠ ' + label, btn.x + 16, btn.y + 26, 16, '#ffb3a6', 'left', 700);
  }

  // Forecast / terrain readout.
  const fy = 536;
  if (state.forecast) {
    const f = state.forecast;
    panel(ctx, x + 16, fy, w - 32, 76, '#2e1e1a');
    ctx.strokeStyle = RED; ctx.lineWidth = 1.6;
    roundRect(ctx, x + 16, fy, w - 32, 76, 10); ctx.stroke();
    text(ctx, 'DAMAGE FORECAST', x + 32, fy + 16, 12, RED, 'left', 800);
    text(ctx, f.attackerName + ' → ' + f.targetName, x + 32, fy + 38, 17, INK, 'left', 800);
    text(ctx, f.hitChance + '% HIT · ' + f.damage + ' DMG' + (f.lethal ? ' · LETHAL!' : ''),
         x + w - 32, fy + 38, 18, f.lethal ? RED : GOLD, 'right', 800);
    text(ctx, f.reasons.length ? f.reasons.join(' · ') : 'clean shot, no modifiers',
         x + 32, fy + 60, 13, DIM, 'left', 500);
  } else if (state.hover) {
    panel(ctx, x + 16, fy, w - 32, 76, '#161b2b');
    text(ctx, 'TERRAIN', x + 32, fy + 16, 12, DIM, 'left', 800);
    wrapText(ctx, describeTerrain(state.map, state.hover.x, state.hover.y),
             x + 32, fy + 38, w - 64, 19, 15, INK);
  } else {
    panel(ctx, x + 16, fy, w - 32, 76, '#161b2b');
    text(ctx, 'Select a Warden, then click a blue tile to move.', x + 32, fy + 28, 15, INK, 'left', 600);
    text(ctx, 'Red reticles mark enemies in weapon range.', x + 32, fy + 52, 15, DIM, 'left', 500);
  }

  // End turn.
  const end = LAYOUT.endTurnButton;
  const canEnd = state.phase === 'player';
  roundRect(ctx, end.x, end.y, end.w, end.h, 12);
  ctx.fillStyle = canEnd ? '#b06a1e' : '#3a3f52';
  ctx.fill();
  ctx.strokeStyle = canEnd ? GOLD : PANEL_EDGE;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, canEnd ? 'END TURN  ⏎' : 'ENEMY TURN…',
       end.x + end.w / 2, end.y + end.h / 2, 23, '#fff', 'center', 800);
}

function drawBottomBar(ctx, state) {
  panel(ctx, 12, 712, 1256, 76, '#161b2b');
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    text(ctx, line, 28, 732 + i * 21, 14.5, i === lines.length - 1 ? INK : DIM, 'left', 600);
  });
  text(ctx, 'Click select / move / attack · Tab next unit · Space end turn · A ability · M mute',
       1252, 770, 13, '#7d7868', 'right', 500);
}

function drawBanner(ctx, state) {
  if (!state.banner || state.banner.life <= 0) return;
  const alpha = Math.min(1, state.banner.life * 2);
  ctx.globalAlpha = alpha * 0.92;
  roundRect(ctx, 290, 330, 700, 84, 14);
  ctx.fillStyle = state.banner.color || '#1d2233';
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  text(ctx, state.banner.text, 640, 372, 40, '#fff', 'center', 800);
  ctx.globalAlpha = 1;
}

export function drawBattle(ctx, state) {
  drawBackdrop(ctx, state.time);
  drawTopBar(ctx, state);
  drawTurnOrderStrip(ctx, state);
  drawBoard(ctx, state);
  drawSidePanel(ctx, state);
  drawBottomBar(ctx, state);
  drawBanner(ctx, state);
}

// ---- mission select ------------------------------------------------------

function drawMiniMap(ctx, mission, x, y, w, h) {
  const tileW = w / 12, tileH = h / 9;
  for (let gy = 0; gy < 9; gy++) {
    for (let gx = 0; gx < 12; gx++) {
      const t = TERRAIN[mission.rows[gy][gx]] || TERRAIN['.'];
      ctx.fillStyle = t.fill;
      ctx.fillRect(x + gx * tileW, y + gy * tileH, tileW - 1, tileH - 1);
    }
  }
  for (const [sx, sy] of mission.squad) {
    ctx.fillStyle = BLUE;
    ctx.beginPath();
    ctx.arc(x + (sx + 0.5) * tileW, y + (sy + 0.5) * tileH, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [, , ex, ey] of mission.enemies) {
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(x + (ex + 0.5) * tileW, y + (ey + 0.5) * tileH, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawMissionSelect(ctx, state) {
  drawBackdrop(ctx, state.time);
  text(ctx, '⚔ EMBERWARD TACTICS', 640, 62, 46, GOLD, 'center', 800);
  text(ctx, 'Wardens of the Ember Coast — hold the ford, retake the shrine, break the gate.',
       640, 104, 18, DIM, 'center', 600);
  text(ctx, 'CHOOSE YOUR MISSION', 640, 146, 16, BLUE, 'center', 800);
  text(ctx, 'Blue = your squad · Red = raiders · Terrain, cover and flanking decide every fight.',
       640, 174, 14.5, DIM, 'center', 500);

  MISSIONS.forEach((mission, i) => {
    const card = LAYOUT.missionCards[i];
    const locked = i > state.unlocked;
    const hovered = state.hoverCard === i && !locked;
    panel(ctx, card.x, card.y, card.w, card.h, hovered ? '#242c46' : PANEL);
    if (hovered) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
      roundRect(ctx, card.x, card.y, card.w, card.h, 10); ctx.stroke();
    }
    text(ctx, mission.title, card.x + 20, card.y + 30, 19, INK, 'left', 800);
    drawMiniMap(ctx, mission, card.x + 20, card.y + 52, card.w - 40, 170);
    text(ctx, '🎯 ' + mission.objective, card.x + 20, card.y + 244, 14.5, GOLD, 'left', 700);
    wrapText(ctx, mission.brief, card.x + 20, card.y + 272, card.w - 40, 19, 14, DIM);
    text(ctx, mission.enemies.length + ' raiders · par ' + mission.par + ' turns',
         card.x + 20, card.y + card.h - 24, 14, DIM, 'left', 700);
    if (state.completed[i]) {
      text(ctx, '★ CLEARED', card.x + card.w - 20, card.y + card.h - 24, 15, GREEN, 'right', 800);
    }
    if (locked) {
      ctx.fillStyle = 'rgba(10,12,20,0.72)';
      roundRect(ctx, card.x, card.y, card.w, card.h, 10); ctx.fill();
      text(ctx, '🔒', card.x + card.w / 2, card.y + 170, 44, INK, 'center', 800);
      text(ctx, 'Clear the previous mission', card.x + card.w / 2, card.y + 212, 16, DIM, 'center', 700);
    }
  });

  // Squad roster strip.
  panel(ctx, 60, 622, 1160, 108, '#161b2b');
  text(ctx, 'YOUR SQUAD — XP and levels carry between missions', 84, 646, 14, DIM, 'left', 800);
  state.squadPreview.forEach((unit, i) => {
    const x = 84 + i * 228;
    const c = classOf(unit);
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(x + 26, 690, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, c.glyph, x + 26, 692, 25, '#fff', 'center', 800);
    text(ctx, unit.name, x + 60, 678, 17, INK, 'left', 800);
    text(ctx, c.label + ' Lv' + unit.level, x + 60, 700, 13.5, BLUE, 'left', 700);
  });
  text(ctx, 'Click a mission to deploy · Keyboard + mouse · Seeded battles (?seed=N replays a fight)',
       640, 762, 14, '#7d7868', 'center', 500);
}

// ---- victory / defeat ----------------------------------------------------

export function drawEndScreen(ctx, state) {
  drawBattle(ctx, state);
  ctx.fillStyle = 'rgba(8,10,16,0.72)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  const won = state.screen === 'victory';
  const mission = MISSIONS[state.missionIndex];
  panel(ctx, 340, 110, 600, 590, '#1a1f30');
  ctx.strokeStyle = won ? GOLD : RED;
  ctx.lineWidth = 3;
  roundRect(ctx, 340, 110, 600, 590, 10); ctx.stroke();
  text(ctx, won ? '🏆 VICTORY' : '☠ DEFEAT', 640, 162, 46, won ? GOLD : RED, 'center', 800);
  text(ctx, mission.title, 640, 202, 19, INK, 'center', 700);
  if (won) {
    const stars = state.turn <= mission.par ? 3 : state.turn <= mission.par + 3 ? 2 : 1;
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), 640, 242, 38, GOLD, 'center', 800);
    text(ctx, 'Cleared in ' + state.turn + ' turns (par ' + mission.par + ') · ' +
              state.kills + ' raiders defeated',
         640, 282, 16.5, DIM, 'center', 600);
  } else {
    text(ctx, 'The squad has fallen on turn ' + state.turn + '. The coast still needs you.',
         640, 248, 16.5, DIM, 'center', 600);
  }
  text(ctx, 'SQUAD RESULTS', 400, 322, 14, DIM, 'left', 800);
  state.resultRows.forEach((row, i) => {
    const y = 356 + i * 52;
    const c = classOf(row.unit);
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(424, y, 19, 0, Math.PI * 2); ctx.fill();
    text(ctx, c.glyph, 424, y + 1, 19, '#fff', 'center', 800);
    text(ctx, row.unit.name + ' — ' + c.label, 454, y - 8, 17, INK, 'left', 800);
    text(ctx, row.note, 454, y + 14, 13.5, row.leveled ? GREEN : DIM, 'left', 600);
    text(ctx, '+' + row.xpGained + ' XP', 880, y, 17, GOLD, 'right', 800);
  });
  const primary = LAYOUT.victoryPrimary, secondary = LAYOUT.victorySecondary;
  roundRect(ctx, primary.x, primary.y, primary.w, primary.h, 10);
  ctx.fillStyle = '#b06a1e'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
  text(ctx, won && state.missionIndex < MISSIONS.length - 1 ? 'NEXT MISSION ▶'
            : won ? 'PLAY AGAIN' : 'RETRY MISSION',
       primary.x + primary.w / 2, primary.y + primary.h / 2, 17, '#fff', 'center', 800);
  roundRect(ctx, secondary.x, secondary.y, secondary.w, secondary.h, 10);
  ctx.fillStyle = '#232838'; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
  text(ctx, 'MISSION SELECT', secondary.x + secondary.w / 2,
       secondary.y + secondary.h / 2, 17, INK, 'center', 800);
}

export function drawGame(ctx, state) {
  if (state.screen === 'missions') drawMissionSelect(ctx, state);
  else if (state.screen === 'victory' || state.screen === 'defeat') drawEndScreen(ctx, state);
  else drawBattle(ctx, state);
}
