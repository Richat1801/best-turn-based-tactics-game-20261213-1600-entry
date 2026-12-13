// Emberfall Tactics — rules engine: grid, movement, sight, combat maths, AI.
// Pure logic over the battle state; rendering and input live elsewhere.

import { COLS, ROWS, TERRAIN, CLASSES, ABILITIES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

let nextId = 1;
export function makeUnit(spec, team, difficulty) {
  const c = CLASSES[spec.cls];
  const foeBoost = team === 'foe' && difficulty ? difficulty : { foeHp: 1, foeAtk: 0 };
  const hp = Math.round(c.hp * foeBoost.foeHp);
  return {
    id: nextId++, cls: spec.cls, name: spec.name, team,
    x: spec.x, y: spec.y, hp, maxHp: hp,
    atk: c.atk + (team === 'foe' ? foeBoost.foeAtk : 0),
    def: c.def, move: c.move, range: c.range.slice(), spd: c.spd,
    hit: c.hit, fly: !!c.fly, boss: !!c.boss,
    movedTiles: 0, hasMoved: false, hasActed: false, alive: true,
    cds: {}, statuses: {}, shield: 0, facing: team === 'ally' ? 1 : -1,
    drawX: spec.x, drawY: spec.y, flash: 0, lunge: 0, deadT: 0,
  };
}

export function terrainAt(state, x, y) {
  return TERRAIN[state.rows[y][x]] || TERRAIN['.'];
}
export function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}
export function livingUnits(state, team) {
  return state.units.filter(u => u.alive && (!team || u.team === team));
}

// Effective stats fold in statuses: sundered armour, shieldwall, rooted legs.
export function effDef(state, unit) {
  let d = unit.def + terrainAt(state, unit.x, unit.y).def;
  if (unit.statuses.sunder) d -= 3;
  if (unit.statuses.shieldwall) d += 4;
  if (unit.statuses.sanctuary) d += 2;
  const guard = livingUnits(state, unit.team).some(o =>
    o !== unit && o.statuses.shieldwall && manhattan(o.x, o.y, unit.x, unit.y) === 1);
  if (guard) d += 2;
  return Math.max(0, d);
}
export function effMove(unit) {
  return Math.max(1, unit.move - (unit.statuses.rooted ? 3 : 0));
}
export function effRangeMax(state, unit) {
  const hill = terrainAt(state, unit.x, unit.y).high && unit.range[1] > 1;
  return unit.range[1] + (hill ? 1 : 0);
}

// Dijkstra over terrain costs. Allies can be passed through, foes block.
// Returns a Map key -> {cost, path:[{x,y}...]} for every reachable tile.
export function reachableTiles(state, unit) {
  const budget = effMove(unit);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (t.solid) continue;
      if (t.flyOnly && !unit.fly) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.team !== unit.team) continue;
      const cost = cur.cost + (unit.fly ? 1 : t.cost);
      if (cost > budget) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        queue.push(node);
      }
    }
  }
  // Standing tiles must be empty (or the unit's own start tile).
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from where it stands (range ring, sight-checked
// for ranged attacks). Used for the red overlay and for AI planning.
export function attackTilesFrom(state, unit, x, y, range) {
  const tiles = [];
  const [lo, hi] = range || unit.range;
  const hillBonus = terrainAt(state, x, y).high && hi > 1 ? 1 : 0;
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = manhattan(x, y, tx, ty);
    if (d < lo || d > hi + hillBonus) continue;
    if (d > 1 && !hasLineOfSight(state, x, y, tx, ty)) continue;
    tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// Bresenham sight line; ruined walls block, forest does not (it gives cover).
export function hasLineOfSight(state, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy, guard = 0;
  while (!(x === bx && y === by) && guard++ < 64) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if (x === bx && y === by) break;
    if (terrainAt(state, x, y).blocks) return false;
  }
  return true;
}

// Is `target` flanked: an ally of the attacker stands on the opposite side?
export function isFlanked(state, attacker, target) {
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  if (Math.abs(target.x - attacker.x) + Math.abs(target.y - attacker.y) !== 1) return false;
  const ox = target.x + dx, oy = target.y + dy;
  const occ = inBounds(ox, oy) ? unitAt(state, ox, oy) : null;
  return !!occ && occ.team === attacker.team && occ !== attacker;
}

// The full combat forecast the player sees before committing: damage, hit
// chance, crit chance, and what comes back. One source of truth — the actual
// strike rolls against exactly these numbers.
export function forecastAttack(state, attacker, defender, abilityId) {
  const ab = abilityId ? ABILITIES[abilityId] : null;
  const magic = !!(ab && ab.magic);
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  let power = attacker.atk * (ab ? (ab.power || 1) : 1);
  if (abilityId === 'charge') power += Math.min(12, attacker.movedTiles * 3);
  if (abilityId === 'backstab' && isFlanked(state, attacker, defender)) power *= 2;
  if (terrainAt(state, attacker.x, attacker.y).high && dist > 1) power += 2;
  const soak = magic ? 0 : effDef(state, defender);
  const damage = Math.max(1, Math.round(power) - soak);
  let hitChance = attacker.hit;
  if (!magic) hitChance -= terrainAt(state, defender.x, defender.y).eva;
  if (dist > 1) hitChance -= Math.max(0, dist - 3) * 8;
  if (isFlanked(state, attacker, defender)) hitChance += 10;
  hitChance = Math.max(35, Math.min(100, hitChance));
  const critChance = isFlanked(state, attacker, defender) ? 25 : 10;
  // Counterattack: defender strikes back if the attacker is in its range.
  let counter = null;
  const dRange = defender.range;
  if (dist >= dRange[0] && dist <= effRangeMax(state, defender)
      && (dist === 1 || hasLineOfSight(state, defender.x, defender.y, attacker.x, attacker.y))) {
    const cDmg = Math.max(1, defender.atk - (magic ? 0 : effDef(state, attacker)));
    counter = { damage: cDmg, hitChance: Math.max(35, Math.min(100, defender.hit)) };
  }
  return {
    damage, hitChance, critChance, counter, magic,
    lethal: damage >= defender.hp + defender.shield,
    flanked: isFlanked(state, attacker, defender),
    cover: terrainAt(state, defender.x, defender.y).eva,
  };
}

export function abilityReady(unit, abilityId) {
  return !(unit.cds[abilityId] > 0);
}

// Every legal target tile for an ability from the unit's current position.
export function abilityTargets(state, unit, abilityId) {
  const ab = ABILITIES[abilityId];
  if (!ab) return [];
  if (ab.target === 'self') return [{ x: unit.x, y: unit.y, unit }];
  const tiles = attackTilesFrom(state, unit, unit.x, unit.y, ab.range);
  if (ab.kind === 'heal') {
    return tiles.filter(t => {
      const u = unitAt(state, t.x, t.y);
      return u && u.team === unit.team && u.hp < u.maxHp;
    }).map(t => ({ ...t, unit: unitAt(state, t.x, t.y) }));
  }
  if (ab.kind === 'move') {
    return tiles.filter(t => {
      const terr = terrainAt(state, t.x, t.y);
      return !terr.solid && (!terr.flyOnly || unit.fly) && !unitAt(state, t.x, t.y);
    });
  }
  if (ab.aoe) return tiles; // any tile in range is an aim point
  return tiles.filter(t => {
    const u = unitAt(state, t.x, t.y);
    return u && u.team !== unit.team;
  }).map(t => ({ ...t, unit: unitAt(state, t.x, t.y) }));
}

// Initiative: fastest first, ties broken by team then name, stable per round.
export function buildTurnOrder(state) {
  return livingUnits(state)
    .sort((a, b) => b.spd - a.spd
      || (a.team === b.team ? a.name.localeCompare(b.name) : a.team === 'ally' ? -1 : 1))
    .map(u => u.id);
}

// ---- Enemy AI ------------------------------------------------------------
// Scores every (destination, action) pair an enemy could take this activation
// and picks the best: expected damage, kills, healing, terrain safety and
// closing distance all count. Deterministic given the same board.
export function planEnemyActivation(state, unit) {
  const foes = livingUnits(state, 'ally');
  if (!foes.length) return { type: 'wait' };
  const reach = reachableTiles(state, unit);
  let best = null;
  const consider = (score, plan) => {
    if (!best || score > best.score) best = { score, ...plan };
  };

  for (const node of reach.values()) {
    const ghost = { ...unit, x: node.x, y: node.y, movedTiles: node.path.length - 1 };
    const terr = terrainAt(state, node.x, node.y);
    const safety = terr.def * 1.6 + terr.eva * 0.05 - (terr.ember ? 6 : 0);
    const nearest = Math.min(...foes.map(f => manhattan(node.x, node.y, f.x, f.y)));

    // Plain attacks and damage abilities against each hero in range.
    const attacks = [{ abilityId: null, range: unit.range }];
    for (const aid of CLASSES[unit.cls].abilities) {
      const ab = ABILITIES[aid];
      if (ab.kind === 'damage' && abilityReady(unit, aid)) {
        attacks.push({ abilityId: aid, range: ab.range, aoe: ab.aoe || 0 });
      }
    }
    for (const atk of attacks) {
      for (const foe of foes) {
        const d = manhattan(node.x, node.y, foe.x, foe.y);
        const hi = atk.range[1] + (terr.high && atk.range[1] > 1 ? 1 : 0);
        if (d < atk.range[0] || d > hi) continue;
        if (d > 1 && !hasLineOfSight(state, node.x, node.y, foe.x, foe.y)) continue;
        const fc = forecastAttack(state, ghost, foe, atk.abilityId);
        let score = fc.damage * fc.hitChance / 100 * 2 + safety;
        if (fc.lethal) score += 40;
        score += (1 - foe.hp / foe.maxHp) * 8;            // finish the wounded
        if (foe.cls === 'mendicant' || foe.cls === 'pyreling') score += 5;
        if (fc.counter) score -= fc.counter.damage * fc.counter.hitChance / 100 * 1.1;
        if (atk.aoe) {
          // Count extra heroes caught in the blast, minus friendly fire.
          for (const o of livingUnits(state)) {
            if (o === foe || manhattan(o.x, o.y, foe.x, foe.y) > atk.aoe) continue;
            score += o.team === 'ally' ? 9 : -11;
          }
        }
        consider(score, {
          type: 'attack', path: node.path, targetId: foe.id,
          abilityId: atk.abilityId, aim: { x: foe.x, y: foe.y },
        });
      }
    }
    // No shot from here: value closing in, holding good ground, and not
    // ending the turn standing in a vent or in everyone's sights.
    let advance = 14 - nearest * 2.2 + safety;
    const exposed = foes.filter(f =>
      manhattan(node.x, node.y, f.x, f.y) <= effRangeMax(state, f) + effMove(f)).length;
    advance -= exposed * 1.3;
    if (unit.hp < unit.maxHp * 0.35) advance += nearest * 0.8; // wounded fall back
    consider(advance, { type: 'move', path: node.path });
  }
  return best || { type: 'wait' };
}
