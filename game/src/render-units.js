// Emberfall Tactics — unit figures and combat effects. Each class has its
// own silhouette and weapon so the board reads at a glance, shrunk or not.

import { TILE, CLASSES } from './data.js';

const SKIN = '#e8c39a';

function cloak(ctx, cx, cy, s, color, dark) {
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * s, cy + 20 * s);
  ctx.quadraticCurveTo(cx - 15 * s, cy - 2 * s, cx - 7 * s, cy - 12 * s);
  ctx.lineTo(cx + 7 * s, cy - 12 * s);
  ctx.quadraticCurveTo(cx + 15 * s, cy - 2 * s, cx + 13 * s, cy + 20 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - 10 * s, cy + 19 * s);
  ctx.quadraticCurveTo(cx - 11 * s, cy - 1 * s, cx - 5 * s, cy - 11 * s);
  ctx.lineTo(cx + 5 * s, cy - 11 * s);
  ctx.quadraticCurveTo(cx + 11 * s, cy - 1 * s, cx + 10 * s, cy + 19 * s);
  ctx.closePath(); ctx.fill();
}

function head(ctx, cx, cy, s, hood) {
  if (hood) {
    ctx.fillStyle = hood;
    ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 9.5 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = SKIN;
  ctx.beginPath(); ctx.arc(cx, cy - 15 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a1c10';
  ctx.fillRect(cx - 3.6 * s, cy - 16.5 * s, 2 * s, 2.4 * s);
  ctx.fillRect(cx + 1.8 * s, cy - 16.5 * s, 2 * s, 2.4 * s);
}

// The figure itself, drawn around (cx, cy) at scale s facing `dir` (+1/-1).
export function drawFigure(ctx, cls, team, cx, cy, s, dir, time) {
  const c = CLASSES[cls];
  const bob = Math.sin(time * 2.4 + cx * 0.05) * 1.1 * s;
  cy += bob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(dir, 1);
  ctx.translate(-cx, -cy);
  const ally = team === 'ally';
  const main = ally ? c.color : shade(c.color, -28);
  const dark = ally ? shade(c.color, -55) : '#2e2620';

  if (cls === 'wraith') {
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = 'rgba(150,220,235,0.30)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 4 * s, 17 * s, 24 * s, 0, 0, Math.PI * 2); ctx.fill();
    cloak(ctx, cx, cy, s, '#a8dcea', '#4a7a8a');
    ctx.fillStyle = '#eafcff';
    ctx.beginPath(); ctx.arc(cx, cy - 16 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#12303c';
    ctx.beginPath(); ctx.ellipse(cx - 2.8 * s, cy - 16 * s, 1.7 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 2.8 * s, cy - 16 * s, 1.7 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    return;
  }
  if (cls === 'brute' || cls === 'regent') {
    const big = cls === 'regent' ? 1.22 : 1.14;
    cloak(ctx, cx, cy, s * big, main, dark);
    head(ctx, cx, cy - 4 * s, s * big, null);
    // Horned helm / ash crown.
    ctx.fillStyle = cls === 'regent' ? '#3a3230' : '#55483c';
    ctx.beginPath(); ctx.arc(cx, cy - 21 * s * big, 8.4 * s * big, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = cls === 'regent' ? '#e8b64c' : '#cfc4a8';
    ctx.lineWidth = 3 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 8 * s * big, cy - 22 * s * big);
      ctx.quadraticCurveTo(cx + side * 16 * s * big, cy - 30 * s * big,
        cx + side * 13 * s * big, cy - 36 * s * big);
      ctx.stroke();
    }
    // Furnace heart / regent's ember.
    const glow = 0.7 + Math.sin(time * 4 + cx) * 0.3;
    ctx.fillStyle = `rgba(255,${120 + glow * 60},50,${glow})`;
    ctx.beginPath(); ctx.arc(cx, cy + 2 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
    // Great axe / sceptre.
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(cx + 14 * s, cy + 16 * s); ctx.lineTo(cx + 19 * s, cy - 18 * s); ctx.stroke();
    ctx.fillStyle = '#b8bcc2';
    ctx.beginPath();
    ctx.moveTo(cx + 19 * s, cy - 24 * s); ctx.lineTo(cx + 29 * s, cy - 14 * s);
    ctx.lineTo(cx + 19 * s, cy - 6 * s); ctx.closePath(); ctx.fill();
    ctx.restore();
    return;
  }

  cloak(ctx, cx, cy, s, main, dark);
  const hoodColors = { longbow: '#3f6030', pyreling: '#8a3c14', skirmisher: '#4a2c66', hexer: '#3c2060' };
  head(ctx, cx, cy, s, hoodColors[cls] || null);
  ctx.lineWidth = 3 * s; ctx.lineCap = 'round';

  if (cls === 'warden') {
    // Tower shield with a gold boss, sword raised.
    ctx.fillStyle = '#31597e';
    ctx.beginPath();
    ctx.moveTo(cx - 19 * s, cy - 12 * s); ctx.lineTo(cx - 5 * s, cy - 12 * s);
    ctx.lineTo(cx - 5 * s, cy + 14 * s); ctx.lineTo(cx - 12 * s, cy + 21 * s);
    ctx.lineTo(cx - 19 * s, cy + 14 * s); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 1.8 * s; ctx.stroke();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.arc(cx - 12 * s, cy + 1 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
    blade(ctx, cx + 13 * s, cy + 4 * s, cx + 22 * s, cy - 20 * s, s);
  } else if (cls === 'lancer') {
    ctx.strokeStyle = '#6e5232'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(cx - 8 * s, cy + 18 * s); ctx.lineTo(cx + 20 * s, cy - 26 * s); ctx.stroke();
    ctx.fillStyle = '#d7dde2';
    ctx.beginPath();
    ctx.moveTo(cx + 20 * s, cy - 32 * s); ctx.lineTo(cx + 24 * s, cy - 20 * s);
    ctx.lineTo(cx + 15 * s, cy - 22 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#39c2a5';
    ctx.beginPath();
    ctx.moveTo(cx + 16 * s, cy - 20 * s); ctx.lineTo(cx + 8 * s, cy - 12 * s);
    ctx.lineTo(cx + 17 * s, cy - 13 * s); ctx.closePath(); ctx.fill();
  } else if (cls === 'longbow' || cls === 'spitter') {
    if (cls === 'longbow') {
      ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.2 * s;
      ctx.beginPath(); ctx.arc(cx + 12 * s, cy - 2 * s, 19 * s, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,235,220,0.85)'; ctx.lineWidth = 1.2 * s;
      const ex = cx + 12 * s + Math.cos(1.25) * 19 * s, ey = cy - 2 * s + Math.sin(1.25) * 19 * s;
      const ex2 = cx + 12 * s + Math.cos(-1.25) * 19 * s, ey2 = cy - 2 * s + Math.sin(-1.25) * 19 * s;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex2, ey2); ctx.stroke();
      ctx.strokeStyle = '#c9b18a'; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(cx + 2 * s, cy - 2 * s); ctx.lineTo(cx + 26 * s, cy - 2 * s); ctx.stroke();
    } else {
      ctx.fillStyle = '#87b45e';
      ctx.beginPath(); ctx.ellipse(cx + 6 * s, cy - 8 * s, 8 * s, 10 * s, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cfe8a8';
      ctx.beginPath(); ctx.arc(cx + 12 * s, cy - 14 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (cls === 'pyreling' || cls === 'hexer') {
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(cx + 13 * s, cy + 18 * s); ctx.lineTo(cx + 16 * s, cy - 20 * s); ctx.stroke();
    const glow = 0.75 + Math.sin(time * 5 + cx * 0.1) * 0.25;
    const orb = cls === 'pyreling' ? '255,140,60' : '170,110,255';
    const g = ctx.createRadialGradient(cx + 16 * s, cy - 24 * s, 1, cx + 16 * s, cy - 24 * s, 13 * s);
    g.addColorStop(0, `rgba(${orb},${glow})`);
    g.addColorStop(1, `rgba(${orb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx + 16 * s, cy - 24 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cls === 'pyreling' ? '#ffd9a0' : '#e4d4ff';
    ctx.beginPath(); ctx.arc(cx + 16 * s, cy - 24 * s, 4.2 * s, 0, Math.PI * 2); ctx.fill();
  } else if (cls === 'mendicant') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(cx + 13 * s, cy + 18 * s); ctx.lineTo(cx + 14 * s, cy - 18 * s); ctx.stroke();
    ctx.strokeStyle = '#e8d44c'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.arc(cx + 14 * s, cy - 22 * s, 6 * s, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(cx + 14 * s, cy - 22 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(cx - 2.2 * s, cy - 2 * s, 4.4 * s, 13 * s);
    ctx.fillRect(cx - 6 * s, cy + 1.6 * s, 12 * s, 4 * s);
  } else if (cls === 'skirmisher') {
    blade(ctx, cx + 12 * s, cy + 6 * s, cx + 23 * s, cy - 8 * s, s);
    blade(ctx, cx - 12 * s, cy + 8 * s, cx - 22 * s, cy - 4 * s, s);
    ctx.fillStyle = '#2e1c44';
    ctx.fillRect(cx - 7 * s, cy - 19 * s, 14 * s, 4.4 * s);
  } else if (cls === 'husk') {
    ctx.fillStyle = '#6e675e';
    ctx.beginPath(); ctx.arc(cx, cy - 17 * s, 8 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 8 * s, cy - 17 * s, 16 * s, 3 * s);
    blade(ctx, cx + 13 * s, cy + 8 * s, cx + 20 * s, cy - 12 * s, s, '#9aa0a6');
    ctx.fillStyle = 'rgba(255,140,60,0.9)';
    ctx.beginPath(); ctx.arc(cx - 3 * s, cy - 15 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 3 * s, cy - 15 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function blade(ctx, x1, y1, x2, y2, s, color) {
  ctx.strokeStyle = color || '#d7dde2';
  ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2.4 * s;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const gx = x1 + dx / len * 5 * s, gy = y1 + dy / len * 5 * s;
  ctx.beginPath();
  ctx.moveTo(gx - dy / len * 5 * s, gy + dx / len * 5 * s);
  ctx.lineTo(gx + dy / len * 5 * s, gy - dx / len * 5 * s);
  ctx.stroke();
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// A unit on the board: team ring, figure, banner glyph, HP bar, statuses.
export function drawUnit(ctx, state, unit, view, t) {
  const cx = unit.drawX * TILE + 30;
  const cy = unit.drawY * TILE + 34;
  const dead = !unit.alive;
  ctx.save();
  if (dead) {
    ctx.globalAlpha = Math.max(0, 1 - unit.deadT / 0.7);
    ctx.translate(cx, cy + unit.deadT * 16);
    ctx.rotate(unit.deadT * 0.9 * unit.facing);
    ctx.translate(-cx, -cy);
  }
  // Ground shadow and team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 19, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  const isActive = view.activeId === unit.id && unit.alive;
  ctx.strokeStyle = unit.team === 'ally' ? 'rgba(110,190,255,0.95)' : 'rgba(255,110,90,0.95)';
  ctx.lineWidth = isActive ? 3.6 : 2.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 21, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (isActive) {
    ctx.strokeStyle = `rgba(232,182,76,${0.65 + Math.sin(t * 6) * 0.35})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(cx, cy + 20, 26 + Math.sin(t * 6) * 2, 10.5, 0, 0, Math.PI * 2); ctx.stroke();
    // Bouncing order chevron above the active unit.
    const by = cy - 52 + Math.sin(t * 6) * 3;
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.moveTo(cx - 9, by); ctx.lineTo(cx + 9, by); ctx.lineTo(cx, by + 11);
    ctx.closePath(); ctx.fill();
  }
  const lungeX = unit.lunge * unit.facing * 13;
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,240,220,${unit.flash * 0.55})`;
    ctx.beginPath(); ctx.ellipse(cx + lungeX, cy - 4, 24, 30, 0, 0, Math.PI * 2); ctx.fill();
  }
  const dimmed = unit.hasActed && unit.alive && view.mode !== 'title';
  if (dimmed) ctx.globalAlpha *= 0.62;
  drawFigure(ctx, unit.cls, unit.team, cx + lungeX, cy, unit.boss ? 1.12 : 1, unit.facing, t);
  ctx.globalAlpha = dead ? ctx.globalAlpha : 1;
  if (!dead) {
    // Banner glyph disc.
    const c = CLASSES[unit.cls];
    ctx.fillStyle = unit.team === 'ally' ? '#1c3a54' : '#54201c';
    ctx.strokeStyle = c.color; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cx - 21, cy - 30, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Georgia';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(c.glyph, cx - 21, cy - 29.5);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    // HP bar with numeric pips.
    const w = 42, frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = 'rgba(10,8,6,0.82)';
    ctx.fillRect(cx - w / 2 - 1, cy + 24, w + 2, 8);
    ctx.fillStyle = unit.team === 'ally' ? '#7ac74f' : '#e05252';
    if (frac < 0.32) ctx.fillStyle = '#ffb03a';
    ctx.fillRect(cx - w / 2, cy + 25, w * frac, 6);
    if (unit.shield > 0) {
      ctx.fillStyle = '#9ad4ff';
      ctx.fillRect(cx - w / 2, cy + 25, Math.min(w, unit.shield * 2), 2.4);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9.5px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText(unit.hp + '/' + unit.maxHp, cx, cy + 40);
    ctx.textAlign = 'left';
    // Status letters.
    const marks = [];
    if (unit.statuses.burning) marks.push(['BURN', '#ff9a4c']);
    if (unit.statuses.rooted) marks.push(['ROOT', '#a8d47a']);
    if (unit.statuses.sunder) marks.push(['SUNDER', '#ffd24c']);
    if (unit.statuses.shieldwall) marks.push(['WALL', '#9ad4ff']);
    marks.forEach(([label, color], i) => {
      ctx.font = 'bold 8.5px Georgia';
      const tw = ctx.measureText(label).width + 7;
      ctx.fillStyle = 'rgba(12,9,6,0.85)';
      ctx.fillRect(cx + 12, cy - 38 + i * 12, tw, 11);
      ctx.fillStyle = color;
      ctx.fillText(label, cx + 15.5, cy - 29.5 + i * 12);
    });
  }
  ctx.restore();
}

// Particles, projectiles and floating combat text.
export function drawEffects(ctx, view, t) {
  for (const p of view.projectiles || []) {
    const x = (p.x + (p.tx - p.x) * p.t) * TILE + 30;
    const arc = Math.sin(p.t * Math.PI) * (p.kind === 'arrow' ? 46 : 26);
    const y = (p.y + (p.ty - p.y) * p.t) * TILE + 26 - arc;
    if (p.kind === 'arrow') {
      const ang = Math.atan2((p.ty - p.y) * TILE - arc * 0.4, (p.tx - p.x) * TILE);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      ctx.fillStyle = '#d7dde2';
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(8, -3.4); ctx.lineTo(8, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e05252';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const color = p.kind === 'heal' ? '150,255,170' : p.kind === 'hex' ? '190,140,255' : '255,150,70';
      const g = ctx.createRadialGradient(x, y, 1, x, y, 17);
      g.addColorStop(0, `rgba(255,255,255,0.95)`);
      g.addColorStop(0.35, `rgba(${color},0.9)`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const p of view.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * TILE + 30, p.y * TILE + 30, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of view.floaters || []) {
    const x = f.x * TILE + 30, y = f.y * TILE + 6 - f.t * 44;
    ctx.globalAlpha = Math.max(0, 1 - f.t * 0.85);
    ctx.font = `bold ${f.big ? 27 : 20}px Georgia`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,6,3,0.9)';
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
    ctx.textAlign = 'left';
  }
  ctx.globalAlpha = 1;
}

// Small portrait used on the title roster and unit card.
export function drawPortrait(canvas, cls, team) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 1.4);
  g.addColorStop(0, team === 'ally' ? '#3a4a5e' : '#5e3a34');
  g.addColorStop(1, '#171008');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  drawFigure(ctx, cls, team, w / 2, h / 2 + 12, Math.min(w, h) / 74, 1, 1.2);
}
