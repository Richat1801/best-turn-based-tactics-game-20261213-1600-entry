// Emberfall Tactics — game flow: campaign, initiative turns, player orders,
// enemy activations, combat resolution, overlays and screenshot staging.

import { COLS, ROWS, TILE, CLASSES, ABILITIES, SQUAD, MAPS, DIFFICULTIES } from './data.js';
import {
  makeUnit, terrainAt, unitAt, livingUnits, reachableTiles, attackTilesFrom,
  abilityTargets, abilityReady, forecastAttack, planEnemyActivation,
  buildTurnOrder, manhattan, key, effRangeMax,
} from './engine.js';
import { drawScene } from './render.js';
import { drawPortrait } from './render-units.js';
import {
  renderObjective, renderTurnOrder, renderUnitCard, renderActions,
  renderForecast, forecastHtml, renderLog, showBanner, setStatus, esc,
} from './ui.js';
import { ensureAudio, startDrone, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

// Seeded RNG so a battle can be replayed (and screenshots staged) exactly.
let rngState = (parseInt(params.get('seed') || '0', 10) || (Math.random() * 1e9 | 0)) >>> 0;
function rng() {
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const campaign = {
  mapIndex: 0, difficulty: DIFFICULTIES[1], startedAt: Date.now(),
  stats: { shots: 0, hits: 0, kills: 0, damage: 0, rounds: 0, heroesLost: 0, mapsWon: 0 },
  squadHp: null,
};

let state = null;
let battleSeq = 0;
const view = {
  time: 0, mode: 'title', activeId: null, hover: null, cursor: { x: 1, y: 4 },
  moveTiles: null, attackTiles: null, abilityTiles: null, aoePreview: null,
  threatTiles: null, pathPreview: null,
  particles: [], floaters: [], projectiles: [],
};
let armedAbility = null;
let inspectUnit = null;
let showThreat = false;
let preMove = null;
let busy = false;

// ---------------------------------------------------------------- battle setup
function newBattle(mapIndex, opts = {}) {
  battleSeq++;
  const map = MAPS[mapIndex];
  campaign.mapIndex = mapIndex;
  const units = [];
  SQUAD.forEach((spec, i) => {
    const [x, y] = map.squad[i];
    const u = makeUnit({ ...spec, x, y }, 'ally', null);
    if (campaign.squadHp && campaign.squadHp[spec.name] != null && !opts.fresh) {
      u.hp = Math.max(1, Math.min(u.maxHp, campaign.squadHp[spec.name]));
    }
    units.push(u);
  });
  for (const spec of map.foes) units.push(makeUnit(spec, 'foe', campaign.difficulty));
  state = {
    map, mapIndex, rows: map.rows, units, round: 1, order: [], orderIdx: 0,
    activeId: null, phase: 'player', over: false, log: [],
  };
  armedAbility = null; preMove = null; busy = false;
  view.particles = []; view.floaters = []; view.projectiles = [];
  view.threatTiles = null; showThreat = false;
  log(`<b>${esc(map.name)}</b> — ${esc(map.objective)}.`, 'sys');
  log('Blue tiles: move. Red tiles: strike range. Fastest unit acts first.');
  startRound(true);
  refresh();
}

function activeUnit() {
  return state.units.find(u => u.id === state.activeId) || null;
}

function startRound(first) {
  state.order = buildTurnOrder(state);
  state.orderIdx = 0;
  for (const u of state.units) { u.hasMoved = false; u.hasActed = false; u.movedTiles = 0; }
  if (!first) {
    // Cooldowns and status durations tick down between rounds.
    for (const u of livingUnits(state)) {
      for (const k of Object.keys(u.cds)) if (u.cds[k] > 0) u.cds[k]--;
      for (const k of Object.keys(u.statuses)) {
        if (--u.statuses[k] <= 0) delete u.statuses[k];
      }
    }
    showBanner('ROUND ' + state.round, state.map.objective, 1100);
    sfx.turn();
  }
  advanceActivation();
}

// Move the initiative pointer to the next living unit and hand it the turn.
async function advanceActivation() {
  if (!state || state.over) return;
  const seq = battleSeq;
  while (state.orderIdx < state.order.length) {
    const unit = state.units.find(u => u.id === state.order[state.orderIdx]);
    if (unit && unit.alive && !unit.hasActed) break;
    state.orderIdx++;
  }
  if (state.orderIdx >= state.order.length) {
    state.round++;
    campaign.stats.rounds++;
    startRound(false);
    return;
  }
  const unit = state.units.find(u => u.id === state.order[state.orderIdx]);
  state.activeId = unit.id;
  view.activeId = unit.id;
  view.cursor = { x: unit.x, y: unit.y };
  armedAbility = null; preMove = null;
  await startOfActivation(unit);
  if (seq !== battleSeq || state.over) return;
  refresh();
  if (unit.team === 'foe') {
    state.phase = 'enemy';
    sfx.enemyTurn();
    refresh();
    await sleep(620);
    if (seq !== battleSeq || state.over) return;
    await runEnemyActivation(unit);
    if (seq !== battleSeq) return;
    finishActivation(unit);
  } else {
    state.phase = 'player';
    setStatus(unit.name + ' to act. Click a blue tile to move, a red foe to strike.');
    refresh();
  }
}

async function startOfActivation(unit) {
  if (unit.statuses.burning) {
    await dealDamage(null, unit, 3, 'burning');
    log(`<b>${esc(unit.name)}</b> burns for 3.`, 'hit');
    if (!unit.alive) { checkBattleEnd(); return; }
  }
  const terr = terrainAt(state, unit.x, unit.y);
  if (terr.ember && !unit.fly) {
    await dealDamage(null, unit, 4, 'ember vent');
    log(`<b>${esc(unit.name)}</b> stands in an ember vent: −4 HP.`, 'hit');
    if (!unit.alive) { checkBattleEnd(); return; }
  }
  if (terr.shrine && unit.hp < unit.maxHp) {
    healUnit(unit, 6);
    log(`The wayshrine mends <b>${esc(unit.name)}</b> for 6.`, 'heal');
  }
}

function finishActivation(unit) {
  unit.hasActed = true;
  state.orderIdx++;
  view.moveTiles = view.attackTiles = view.abilityTiles = null;
  view.pathPreview = view.aoePreview = null;
  armedAbility = null;
  refresh();
  if (!checkBattleEnd()) advanceActivation();
}

function checkBattleEnd() {
  if (!state || state.over) return true;
  const foes = livingUnits(state, 'foe').length;
  const allies = livingUnits(state, 'ally').length;
  if (foes > 0 && allies > 0) return false;
  state.over = true;
  state.phase = 'over';
  view.mode = 'over';
  if (allies > 0) onMapWon(); else onMapLost();
  refresh();
  return true;
}

// ------------------------------------------------------------------- rendering
function refresh() {
  if (!state) return;
  renderObjective(state);
  renderTurnOrder(state);
  const unit = inspectUnit && inspectUnit.alive ? inspectUnit : activeUnit();
  renderUnitCard(state, unit);
  renderLog(state.log);
  updateOverlays();
  renderActionPanel();
  updateForecastPanel();
}

function updateOverlays() {
  view.moveTiles = view.attackTiles = view.abilityTiles = null;
  view.aoePreview = null;
  const unit = activeUnit();
  if (!unit || state.phase !== 'player' || busy || state.over) return;
  if (armedAbility) {
    view.abilityTiles = abilityTargets(state, unit, armedAbility);
    const ab = ABILITIES[armedAbility];
    if (ab.aoe && view.hover) {
      view.aoePreview = [];
      for (let dy = -ab.aoe; dy <= ab.aoe; dy++) for (let dx = -ab.aoe; dx <= ab.aoe; dx++) {
        const x = view.hover.x + dx, y = view.hover.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) view.aoePreview.push({ x, y });
      }
    }
    return;
  }
  if (!unit.hasMoved) {
    view.moveTiles = [...reachableTiles(state, unit).values()]
      .filter(t => !(t.x === unit.x && t.y === unit.y));
  }
  view.attackTiles = attackTilesFrom(state, unit, unit.x, unit.y);
}

function computeThreatTiles() {
  const set = new Map();
  for (const foe of livingUnits(state, 'foe')) {
    for (const dest of reachableTiles(state, foe).values()) {
      for (const t of attackTilesFrom(state, foe, dest.x, dest.y)) {
        set.set(key(t.x, t.y), t);
      }
    }
  }
  return [...set.values()];
}

function renderActionPanel() {
  const unit = activeUnit();
  if (!unit || state.over) { renderActions('ORDERS', [], () => {}); return; }
  if (unit.team === 'foe') {
    renderActions('ENEMY ACTING', [{
      id: 'none', key: '…', name: unit.name + ' · ' + CLASSES[unit.cls].name,
      desc: 'Watch the red ring. Your next hero is already marked in the turn order.',
      disabled: true,
    }], () => {});
    return;
  }
  const actions = [];
  CLASSES[unit.cls].abilities.forEach((aid, i) => {
    const ab = ABILITIES[aid];
    const cd = unit.cds[aid] || 0;
    actions.push({
      id: 'ability:' + aid, key: String(i + 1),
      name: ab.name, desc: ab.desc,
      cd: cd ? 'CD ' + cd : 'ready',
      disabled: busy || cd > 0, armed: armedAbility === aid,
    });
  });
  if (preMove && !busy) {
    actions.push({
      id: 'undo', key: 'U', name: 'Undo move',
      desc: 'Step back to where ' + unit.name + ' started this turn.',
    });
  }
  actions.push({
    id: 'threat', key: 'T', name: showThreat ? 'Hide threat range' : 'Show threat range',
    desc: 'Every tile any foe could strike next activation, in pale red.',
    armed: showThreat,
  });
  actions.push({
    id: 'wait', key: '␣', name: unit.hasMoved ? 'End turn' : 'Wait here',
    desc: unit.hasMoved ? 'Finish ' + unit.name + '’s activation.'
      : 'Hold position. Terrain defence still applies.',
    disabled: busy,
  });
  renderActions('ORDERS — ' + unit.name.toUpperCase(), actions, onAction);
}

function onAction(id) {
  ensureAudio(); startDrone();
  const unit = activeUnit();
  if (!unit || unit.team !== 'ally' || busy || state.over) return;
  if (id.startsWith('ability:')) {
    const aid = id.slice(8);
    const ab = ABILITIES[aid];
    if (ab.target === 'self') { useSelfAbility(unit, aid); return; }
    armedAbility = armedAbility === aid ? null : aid;
    sfx.select();
    refresh();
  } else if (id === 'undo' && preMove) {
    unit.x = preMove.x; unit.y = preMove.y;
    unit.drawX = unit.x; unit.drawY = unit.y;
    unit.hasMoved = false; unit.movedTiles = 0; preMove = null;
    sfx.move(); refresh();
  } else if (id === 'threat') {
    showThreat = !showThreat;
    view.threatTiles = showThreat ? computeThreatTiles() : null;
    sfx.ui(); refresh();
  } else if (id === 'wait') {
    log(`<b>${esc(unit.name)}</b> ${unit.hasMoved ? 'ends the turn' : 'waits'}.`);
    finishActivation(unit);
  }
}

function log(html, cls) {
  state.log.push({ html, cls });
  if (state.log.length > 40) state.log.shift();
}

// ------------------------------------------------------------------ movement
async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  const seq = battleSeq;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    unit.facing = to.x > from.x ? 1 : to.x < from.x ? -1 : unit.facing;
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.drawX = from.x + (to.x - from.x) * s / steps;
      unit.drawY = from.y + (to.y - from.y) * s / steps
        - Math.sin(s / steps * Math.PI) * 0.09;
      await sleep(17);
      if (seq !== battleSeq) return;
    }
    spawnParticles(to.x, to.y, 3, 'rgba(214,196,150,0.8)', 2.2);
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.drawX = unit.x; unit.drawY = unit.y;
  unit.movedTiles = path.length - 1;
  unit.hasMoved = true;
}

function spawnParticles(x, y, count, color, size) {
  for (let i = 0; i < count; i++) {
    view.particles.push({
      x: x + (rng() - 0.5) * 0.5, y: y + (rng() - 0.5) * 0.5,
      vx: (rng() - 0.5) * 1.6, vy: -rng() * 1.7 - 0.3,
      life: 0.65 + rng() * 0.5, color, size: (size || 3) * (0.6 + rng() * 0.8),
    });
  }
}
function floater(x, y, text, color, big) {
  view.floaters.push({ x, y, text, color, big: !!big, t: 0 });
}
function flyProjectile(from, to, kind) {
  return new Promise(resolve => {
    view.projectiles.push({
      x: from.x, y: from.y, tx: to.x, ty: to.y, t: 0, kind, resolve,
    });
  });
}

// -------------------------------------------------------------------- combat
async function dealDamage(source, target, amount, cause) {
  let remaining = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining);
    target.shield -= absorbed; remaining -= absorbed;
  }
  target.hp -= remaining;
  target.flash = 1;
  floater(target.x, target.y, '-' + amount, cause === 'heal' ? '#9fe870' : '#ffd9a0', amount >= 14);
  spawnParticles(target.x, target.y, 10, 'rgba(255,150,80,0.9)', 3);
  if (source && source.team === 'ally') campaign.stats.damage += amount;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false; target.deadT = 0;
    sfx.death();
    floater(target.x, target.y - 0.4, 'FALLEN', '#ff8a6a', true);
    spawnParticles(target.x, target.y, 26, 'rgba(255,180,110,0.95)', 3.6);
    log(`<b>${esc(target.name)}</b> falls${source ? ' to ' + esc(source.name) : ''}.`, 'kill');
    if (target.team === 'foe') campaign.stats.kills++;
    else campaign.stats.heroesLost++;
    await sleep(420);
  }
}

function healUnit(unit, amount) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  floater(unit.x, unit.y, '+' + healed, '#9fe870', healed >= 12);
  spawnParticles(unit.x, unit.y, 12, 'rgba(150,255,170,0.9)', 2.8);
  return healed;
}

// One strike, rolled against the exact forecast the player was shown.
// Returns true if it hit. Handles counterattacks when `allowCounter`.
async function strike(attacker, defender, abilityId, allowCounter) {
  const ab = abilityId ? ABILITIES[abilityId] : null;
  const fc = forecastAttack(state, attacker, defender, abilityId);
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (dist > 1) {
    const kind = attacker.cls === 'longbow' || attacker.cls === 'spitter' ? 'arrow'
      : attacker.cls === 'hexer' ? 'hex' : 'fire';
    if (kind === 'arrow') sfx.bow(); else sfx.fire();
    await flyProjectile(attacker, defender, kind);
  } else {
    attacker.lunge = 1;
    if (attacker.cls === 'lancer') sfx.spear(); else sfx.sword();
    await sleep(150);
    attacker.lunge = 0;
  }
  if (attacker.team === 'ally') campaign.stats.shots++;
  const roll = rng() * 100;
  if (roll > fc.hitChance) {
    sfx.miss();
    floater(defender.x, defender.y, 'MISS', '#aebdd1', false);
    const why = fc.cover && !fc.magic ? 'cover in the ' + terrainAt(state, defender.x, defender.y).name.toLowerCase()
      : dist > 3 ? 'the long shot drifted' : 'the blow went wide';
    log(`<b>${esc(attacker.name)}</b> misses <b>${esc(defender.name)}</b> — ${why} (${fc.hitChance}%).`, 'miss');
    await sleep(300);
  } else {
    if (attacker.team === 'ally') campaign.stats.hits++;
    const crit = rng() * 100 < fc.critChance;
    const dmg = crit ? Math.round(fc.damage * 1.5) : fc.damage;
    if (crit) { sfx.crit(); floater(defender.x, defender.y - 0.5, 'CRIT!', '#ffd24c', true); }
    log(`<b>${esc(attacker.name)}</b> hits <b>${esc(defender.name)}</b> for <b>${dmg}</b>`
      + `${crit ? ' (critical)' : ''}${ab ? ' with ' + ab.name : ''}.`, 'hit');
    await dealDamage(attacker, defender, dmg, ab && ab.magic ? 'fire' : 'strike');
    applyAbilitySideEffects(attacker, defender, abilityId);
    await sleep(280);
  }
  if (allowCounter && defender.alive && attacker.alive && fc.counter) {
    log(`<b>${esc(defender.name)}</b> counterattacks.`);
    await strike(defender, attacker, null, false);
  }
  return roll <= fc.hitChance;
}

function applyAbilitySideEffects(attacker, defender, abilityId) {
  if (!defender.alive) return;
  if (abilityId === 'sunder') {
    defender.statuses.sunder = 2;
    floater(defender.x, defender.y - 0.4, 'ARMOUR SUNDERED', '#ffd24c');
  }
  if (abilityId === 'pinning') {
    defender.statuses.rooted = 2;
    floater(defender.x, defender.y - 0.4, 'ROOTED', '#a8d47a');
  }
  if (abilityId === 'kindle' || abilityId === 'cinderburst') {
    defender.statuses.burning = 2;
    floater(defender.x, defender.y - 0.4, 'BURNING', '#ff9a4c');
  }
  if (abilityId === 'skewer') {
    const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
    const behind = unitAt(state, defender.x + dx, defender.y + dy);
    if (behind && behind.team !== attacker.team) {
      const dmg = Math.max(1, Math.round(attacker.atk * 0.45));
      log(`The spear pierces through into <b>${esc(behind.name)}</b> for ${dmg}.`, 'hit');
      dealDamage(attacker, behind, dmg, 'pierce');
    }
  }
}

async function useSelfAbility(unit, abilityId) {
  if (busy) return;
  busy = true; refresh();
  const ab = ABILITIES[abilityId];
  unit.cds[abilityId] = ab.cd;
  if (abilityId === 'shieldwall') {
    unit.statuses.shieldwall = 2;
    unit.shield += 6;
    sfx.shield();
    floater(unit.x, unit.y - 0.4, 'SHIELDWALL', '#9ad4ff', true);
    spawnParticles(unit.x, unit.y, 16, 'rgba(140,200,255,0.9)', 3);
    log(`<b>${esc(unit.name)}</b> raises the shieldwall (+4 DEF, shield 6).`, 'sys');
  } else if (abilityId === 'sanctuary') {
    sfx.heal();
    floater(unit.x, unit.y - 0.4, 'SANCTUARY', '#ffe98a', true);
    for (const ally of livingUnits(state, unit.team)) {
      if (manhattan(ally.x, ally.y, unit.x, unit.y) <= 2) {
        ally.statuses.sanctuary = 2;
        healUnit(ally, 6);
      }
    }
    log(`<b>${esc(unit.name)}</b> calls a sanctuary: nearby allies mend and brace.`, 'heal');
  }
  await sleep(520);
  busy = false;
  finishActivation(unit);
}

async function useTargetedAbility(unit, abilityId, tile) {
  if (busy) return;
  busy = true; armedAbility = null; refresh();
  const ab = ABILITIES[abilityId];
  unit.cds[abilityId] = ab.cd;
  if (ab.kind === 'heal') {
    const target = unitAt(state, tile.x, tile.y);
    sfx.heal();
    await flyProjectile(unit, tile, 'heal');
    const healed = healUnit(target, ab.power);
    log(`<b>${esc(unit.name)}</b> mends <b>${esc(target.name)}</b> for ${healed}.`, 'heal');
    await sleep(420);
  } else if (ab.kind === 'move') {
    spawnParticles(unit.x, unit.y, 22, 'rgba(180,150,230,0.9)', 3.4);
    sfx.miss();
    await sleep(240);
    unit.x = tile.x; unit.y = tile.y; unit.drawX = tile.x; unit.drawY = tile.y;
    unit.hasMoved = true;
    spawnParticles(unit.x, unit.y, 22, 'rgba(180,150,230,0.9)', 3.4);
    log(`<b>${esc(unit.name)}</b> smokesteps across the field.`, 'sys');
    await sleep(320);
    busy = false;
    refresh(); // smokestep does not end the turn: strike from the new spot
    return;
  } else if (ab.aoe) {
    unit.facing = tile.x >= unit.x ? 1 : -1;
    if (abilityId === 'volley') sfx.bow(); else sfx.fire();
    await flyProjectile(unit, tile, abilityId === 'volley' ? 'arrow' : 'fire');
    const victims = livingUnits(state)
      .filter(u => manhattan(u.x, u.y, tile.x, tile.y) <= ab.aoe);
    log(`<b>${esc(unit.name)}</b> unleashes <b>${ab.name}</b> — ${victims.length} caught in it.`, 'sys');
    for (let dy = -ab.aoe; dy <= ab.aoe; dy++) for (let dx = -ab.aoe; dx <= ab.aoe; dx++) {
      spawnParticles(tile.x + dx, tile.y + dy, 9, 'rgba(255,140,60,0.95)', 3.6);
    }
    for (const victim of victims) {
      if (!victim.alive) continue;
      await strike(unit, victim, abilityId, false);
    }
  } else {
    const target = unitAt(state, tile.x, tile.y);
    if (target) await strike(unit, target, abilityId, true);
  }
  busy = false;
  finishActivation(unit);
}

// ------------------------------------------------------------------ enemy turn
async function runEnemyActivation(unit) {
  const plan = planEnemyActivation(state, unit);
  inspectUnit = unit;
  if (plan.path && plan.path.length > 1) {
    await animateMove(unit, plan.path);
    refresh();
    await sleep(180);
  }
  if (state.over) return;
  if (plan.type === 'attack') {
    const target = state.units.find(u => u.id === plan.targetId);
    if (target && target.alive) {
      if (plan.abilityId) {
        const ab = ABILITIES[plan.abilityId];
        unit.cds[plan.abilityId] = ab.cd;
        if (ab.aoe) {
          await useTargetedAbilityEnemy(unit, plan.abilityId, plan.aim);
          return;
        }
      }
      await strike(unit, target, plan.abilityId, true);
    }
  } else {
    log(`<b>${esc(unit.name)}</b> advances through the ash.`);
    await sleep(260);
  }
  refresh();
}

async function useTargetedAbilityEnemy(unit, abilityId, aim) {
  const ab = ABILITIES[abilityId];
  sfx.fire();
  await flyProjectile(unit, aim, 'fire');
  const victims = livingUnits(state)
    .filter(u => manhattan(u.x, u.y, aim.x, aim.y) <= ab.aoe);
  log(`<b>${esc(unit.name)}</b> unleashes <b>${ab.name}</b>!`, 'sys');
  for (const victim of victims) {
    if (victim.alive) await strike(unit, victim, abilityId, false);
  }
}

// ---------------------------------------------------------------------- input
function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - rect.left) / rect.width * COLS);
  const y = Math.floor((ev.clientY - rect.top) / rect.height * ROWS);
  return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
}

// Best reachable tile from which `unit` could strike `target` this turn.
function planMoveAndStrike(unit, target) {
  if (unit.hasMoved) return null;
  let best = null;
  for (const node of reachableTiles(state, unit).values()) {
    const d = manhattan(node.x, node.y, target.x, target.y);
    const hi = effRangeMax(state, { ...unit, x: node.x, y: node.y });
    if (d < unit.range[0] || d > hi) continue;
    if (!best || node.cost < best.cost) best = node;
  }
  return best;
}

function updateForecastPanel() {
  const unit = activeUnit();
  const hover = view.hover;
  if (!unit || !hover || state.over) {
    if (state && !state.over) {
      renderForecast('Hover a foe to preview damage, hit chance and the counterattack before you commit.');
    }
    return;
  }
  const target = unitAt(state, hover.x, hover.y);
  const terr = terrainAt(state, hover.x, hover.y);
  if (armedAbility) {
    const ab = ABILITIES[armedAbility];
    if (ab.kind === 'heal' && target) {
      renderForecast(`<span class="vs">Mend ${esc(target.name)}</span><br>`
        + `<span class="big">+${Math.min(ab.power, target.maxHp - target.hp)} HP</span>`
        + ` (${target.hp} → ${Math.min(target.maxHp, target.hp + ab.power)})`);
      return;
    }
    if (ab.aoe) {
      const caught = livingUnits(state)
        .filter(u => manhattan(u.x, u.y, hover.x, hover.y) <= ab.aoe);
      const names = caught.map(u => (u.team === 'ally' ? '⚠ ' : '') + u.name).join(', ');
      renderForecast(`<span class="vs">${esc(ab.name)} — 3×3 blast</span><br>`
        + (caught.length ? 'Catches: <b>' + esc(names) + '</b>' : 'Catches nobody here.')
        + (caught.some(u => u.team === 'ally') ? '<br><span class="warn">Friendly fire!</span>' : ''));
      return;
    }
    if (target && target.team !== unit.team) {
      renderForecast(forecastHtml(unit, target,
        forecastAttack(state, unit, target, armedAbility), ab.name));
      return;
    }
    renderForecast(`<span class="vs">${esc(ab.name)}</span><br>${esc(ab.desc)}<br>`
      + '<span style="color:var(--muted)">Click an orange tile. Esc cancels.</span>');
    return;
  }
  if (target && target.team !== unit.team && unit.team === 'ally') {
    const d = manhattan(unit.x, unit.y, target.x, target.y);
    if (d >= unit.range[0] && d <= effRangeMax(state, unit)) {
      renderForecast(forecastHtml(unit, target, forecastAttack(state, unit, target, null)));
    } else {
      const plan = planMoveAndStrike(unit, target);
      if (plan) {
        const ghost = { ...unit, x: plan.x, y: plan.y, movedTiles: plan.path.length - 1 };
        renderForecast(forecastHtml(ghost, target, forecastAttack(state, ghost, target, null))
          + '<br><span style="color:var(--muted)">Click: move there and strike.</span>');
      } else {
        renderForecast(`<span class="vs">${esc(target.name)}</span> is out of reach this turn`
          + ` (range ${unit.range[0]}–${effRangeMax(state, unit)}, move ${unit.move}).`);
      }
    }
    return;
  }
  const moveNode = !unit.hasMoved && unit.team === 'ally'
    ? reachableTiles(state, unit).get(key(hover.x, hover.y)) : null;
  renderForecast(`<span class="vs">${esc(terr.name)}</span>`
    + (terr.def ? ` · DEF +${terr.def}` : '') + (terr.eva ? ` · cover ${terr.eva}%` : '')
    + (terr.high ? ' · ranged +1 range, +2 damage' : '')
    + (terr.ember ? ' · <span class="warn">−4 HP at turn start</span>' : '')
    + (terr.shrine ? ' · <span class="ok">+6 HP at turn start</span>' : '')
    + (terr.blocks ? ' · blocks sight' : '')
    + (moveNode && !(hover.x === unit.x && hover.y === unit.y)
      ? `<br><span style="color:var(--muted)">Move cost ${moveNode.cost} — click to move.</span>` : ''));
}

async function onTileChosen(tile) {
  ensureAudio(); startDrone();
  const unit = activeUnit();
  if (!unit || unit.team !== 'ally' || busy || state.over || state.phase !== 'player') return;
  const target = unitAt(state, tile.x, tile.y);
  if (armedAbility) {
    const legal = abilityTargets(state, unit, armedAbility)
      .some(t => t.x === tile.x && t.y === tile.y);
    if (legal) { await useTargetedAbility(unit, armedAbility, tile); }
    else { armedAbility = null; sfx.ui(); refresh(); }
    return;
  }
  if (target && target.team === 'foe') {
    const d = manhattan(unit.x, unit.y, target.x, target.y);
    if (d >= unit.range[0] && d <= effRangeMax(state, unit)
        && (d === 1 || attackTilesFrom(state, unit, unit.x, unit.y)
          .some(t => t.x === target.x && t.y === target.y))) {
      busy = true; refresh();
      await strike(unit, target, null, true);
      busy = false;
      finishActivation(unit);
      return;
    }
    const plan = planMoveAndStrike(unit, target);
    if (plan) {
      busy = true; refresh();
      preMove = { x: unit.x, y: unit.y };
      await animateMove(unit, plan.path);
      await strike(unit, target, null, true);
      busy = false;
      finishActivation(unit);
      return;
    }
    sfx.miss();
    return;
  }
  if (!unit.hasMoved) {
    const node = reachableTiles(state, unit).get(key(tile.x, tile.y));
    if (node && node.path.length > 1) {
      busy = true; refresh();
      preMove = { x: unit.x, y: unit.y };
      await animateMove(unit, node.path);
      busy = false;
      log(`<b>${esc(unit.name)}</b> moves to the ${terrainAt(state, unit.x, unit.y).name.toLowerCase()}.`);
      refresh();
      return;
    }
  }
  if (target && target.team === 'ally') { inspectUnit = target; sfx.select(); refresh(); }
}

canvas.addEventListener('mousemove', ev => {
  const tile = tileFromEvent(ev);
  view.hover = tile;
  if (tile) view.cursor = tile;
  const unit = activeUnit();
  view.pathPreview = null;
  if (tile && unit && unit.team === 'ally' && !unit.hasMoved && !armedAbility && !busy) {
    const target = unitAt(state, tile.x, tile.y);
    if (target && target.team === 'foe') {
      const plan = planMoveAndStrike(unit, target);
      if (plan) view.pathPreview = plan.path;
    } else {
      const node = reachableTiles(state, unit).get(key(tile.x, tile.y));
      if (node && node.path.length > 1) view.pathPreview = node.path;
    }
  }
  const hovered = tile ? unitAt(state, tile.x, tile.y) : null;
  if (hovered) inspectUnit = hovered;
  refresh();
});
canvas.addEventListener('click', ev => {
  const tile = tileFromEvent(ev);
  if (tile) onTileChosen(tile);
});

window.addEventListener('keydown', ev => {
  const unit = activeUnit();
  const k = ev.key.toLowerCase();
  if (k === 'h') { toggleHelp(); return; }
  if (k === 'm') { toggleSound(); return; }
  if (!unit || unit.team !== 'ally' || busy || state.over) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    view.cursor = {
      x: Math.max(0, Math.min(COLS - 1, view.cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, view.cursor.y + moves[k][1])),
    };
    view.hover = view.cursor;
    const hovered = unitAt(state, view.cursor.x, view.cursor.y);
    if (hovered) inspectUnit = hovered;
    refresh();
  } else if (k === 'enter') {
    onTileChosen(view.cursor);
  } else if (k === ' ' || k === 'spacebar') {
    ev.preventDefault(); onAction('wait');
  } else if (k === 'escape') {
    armedAbility = null; refresh();
  } else if (k === 't') {
    onAction('threat');
  } else if (k === 'u') {
    onAction('undo');
  } else if (['1', '2', '3'].includes(k)) {
    const aid = CLASSES[unit.cls].abilities[Number(k) - 1];
    if (aid && abilityReady(unit, aid)) onAction('ability:' + aid);
  }
});

// ------------------------------------------------------------------- overlays
function toggleSound() {
  ensureAudio();
  const nowMuted = setMuted(!isMuted());
  document.getElementById('btn-sound').textContent =
    'Sound: ' + (nowMuted ? 'off' : 'on') + ' (M)';
}
document.getElementById('btn-sound').addEventListener('click', toggleSound);
document.getElementById('btn-help').addEventListener('click', () => toggleHelp());
document.getElementById('btn-menu').addEventListener('click', () => showTitle());

function toggleHelp() {
  const el = document.getElementById('ov-help');
  if (el.classList.contains('on')) { el.classList.remove('on'); return; }
  el.innerHTML = `<div class="sheet"><h1 style="font-size:34px">HOW TO PLAY</h1>
    <p>Units act one at a time in <b>initiative order</b> (the chips up top — fastest first).
    On a hero's turn: move along the blue tiles, then strike a foe in the red ring,
    use an ability, or wait. Clicking a distant foe walks into range and strikes.
    The forecast panel always shows damage, hit chance, crit and the counterattack
    <i>before</i> you commit — no surprises, only decisions.</p>
    <p><b>Terrain decides fights.</b> Cinderwood gives DEF+2 and 20% cover. High ground
    adds +1 range and +2 damage to ranged attacks. Ruined walls block sight. Blackwater
    stops everyone but wraiths. Ember vents burn whoever starts a turn on them;
    wayshrines mend. Flank a foe — ally on the far side — for +10% hit and 25% crit.</p>
    <p>Abilities combine: Shieldwall taunts and guards neighbours, Gatefall Charge grows
    with every tile moved, Cinderburst and Ember Volley splash a 3×3 (friendly fire!),
    Mend and Sanctuary keep the squad standing, Smokestep repositions for a flank.
    Win all three maps to take the Ember Crown.</p>
    <table class="keys">
      <tr><td>Mouse</td><td>hover to preview path & forecast · click to move / strike</td></tr>
      <tr><td>Arrows / WASD</td><td>move the gold cursor</td></tr>
      <tr><td>Enter</td><td>confirm tile under cursor</td></tr>
      <tr><td>1 · 2</td><td>arm an ability (Esc cancels)</td></tr>
      <tr><td>Space</td><td>wait / end turn</td></tr>
      <tr><td>T</td><td>toggle enemy threat range</td></tr>
      <tr><td>U</td><td>undo this turn's move</td></tr>
      <tr><td>H · M</td><td>help · mute</td></tr>
    </table>
    <button class="bigbtn" id="help-close">Back to battle</button></div>`;
  el.classList.add('on');
  document.getElementById('help-close').addEventListener('click', () => el.classList.remove('on'));
}

let titleMap = 0;
let titleDifficulty = 1;
function showTitle() {
  view.mode = 'title';
  const el = document.getElementById('ov-title');
  const roster = SQUAD.map(spec => {
    const c = CLASSES[spec.cls];
    return `<div class="rcard"><canvas width="72" height="80" data-cls="${spec.cls}"></canvas>`
      + `<div class="rn">${spec.name}</div><div class="rc">${c.name.toUpperCase()}</div>`
      + `<div class="rd">HP ${c.hp} · ATK ${c.atk} · MOVE ${c.move} · RNG ${c.range[0]}–${c.range[1]}</div></div>`;
  }).join('');
  const maps = MAPS.map((m, i) =>
    `<div class="mapcard ${i === titleMap ? 'sel' : ''}" data-map="${i}">`
    + `<div class="stars">${'★'.repeat(m.stars)}${'☆'.repeat(3 - m.stars)}</div>`
    + `<div class="mn">${esc(m.name)}</div><div class="md">${esc(m.objective)}<br>${m.foes.length} foes</div></div>`
  ).join('');
  const diffs = DIFFICULTIES.map((d, i) =>
    `<button class="ghostbtn" data-diff="${i}" style="${i === titleDifficulty
      ? 'border-color:var(--gold);color:var(--gold)' : ''}">${d.name}</button>`).join('');
  el.innerHTML = `<div class="sheet">
    <h1>EMBERFALL</h1><h2>TACTICS · THE ASHEN VALE</h2>
    <p>Six heroes. Three maps. One Ashen Regent taxing a burned valley in ash.
    Command them tile by tile — terrain, flanks and combined abilities decide
    every fight, and the forecast never lies.</p>
    <div class="roster">${roster}</div>
    <div class="maps">${maps}</div>
    <div>${diffs}</div>
    <button class="bigbtn" id="btn-start">March to ${esc(MAPS[titleMap].name.split('· ')[1] || 'battle')}</button>
    <button class="ghostbtn" id="btn-how">How to play (H)</button>
    <p style="font-size:12px;color:var(--muted)">Keyboard + mouse · click blue to move, red to strike ·
    1–2 abilities · Space wait · T threat range</p></div>`;
  el.classList.add('on');
  el.querySelectorAll('canvas[data-cls]').forEach(cv => drawPortrait(cv, cv.dataset.cls, 'ally'));
  el.querySelectorAll('.mapcard').forEach(card => card.addEventListener('click', () => {
    titleMap = Number(card.dataset.map); sfx.ui(); showTitle();
  }));
  el.querySelectorAll('[data-diff]').forEach(btn => btn.addEventListener('click', () => {
    titleDifficulty = Number(btn.dataset.diff); sfx.ui(); showTitle();
  }));
  document.getElementById('btn-how').addEventListener('click', () => toggleHelp());
  document.getElementById('btn-start').addEventListener('click', () => {
    ensureAudio(); startDrone(); sfx.turn();
    campaign.difficulty = DIFFICULTIES[titleDifficulty];
    campaign.squadHp = null;
    campaign.stats = { shots: 0, hits: 0, kills: 0, damage: 0, rounds: 0, heroesLost: 0, mapsWon: 0 };
    el.classList.remove('on');
    view.mode = 'player';
    newBattle(titleMap, { fresh: true });
    showBanner(MAPS[titleMap].name, MAPS[titleMap].objective, 1600);
  });
}

function campaignRank() {
  const s = campaign.stats;
  const acc = s.shots ? s.hits / s.shots : 1;
  const score = s.mapsWon * 100 + acc * 40 - s.heroesLost * 18 - s.rounds * 0.7;
  if (score >= 312) return 'S';
  if (score >= 268) return 'A';
  if (score >= 205) return 'B';
  return 'C';
}

function statsHtml() {
  const s = campaign.stats;
  const acc = s.shots ? Math.round(s.hits / s.shots * 100) : 100;
  return `<div class="statgrid">
    <div><div class="sv">${s.kills}</div><div class="sl">FOES FELLED</div></div>
    <div><div class="sv">${acc}%</div><div class="sl">ACCURACY</div></div>
    <div><div class="sv">${s.damage}</div><div class="sl">DAMAGE DEALT</div></div>
    <div><div class="sv">${s.rounds}</div><div class="sl">ROUNDS</div></div>
    <div><div class="sv">${s.heroesLost}</div><div class="sl">HEROES LOST</div></div></div>`;
}

function onMapWon() {
  campaign.stats.mapsWon++;
  sfx.victory();
  // Survivors carry their wounds onward, mended halfway between maps.
  campaign.squadHp = {};
  for (const u of state.units.filter(u => u.team === 'ally')) {
    campaign.squadHp[u.name] = u.alive
      ? Math.min(u.maxHp, u.hp + Math.ceil((u.maxHp - u.hp) / 2)) : Math.ceil(u.maxHp / 2);
  }
  const last = state.mapIndex >= MAPS.length - 1;
  const el = document.getElementById('ov-end');
  el.innerHTML = `<div class="sheet">
    <h1 style="font-size:42px">${last ? 'THE VALE IS FREE' : 'VICTORY'}</h1>
    <h2>${esc(state.map.name)} — ${esc(state.map.objective)} · DONE IN ${state.round} ROUNDS</h2>
    ${last ? `<p>The Ashen Regent's crown cools in the ash.
      Bram plants the banner, Wren counts her arrows, and somewhere below the cinderwood
      the wayshrines light one by one.</p>
      <div style="letter-spacing:4px;color:var(--muted);font-size:11px">CAMPAIGN RANK</div>
      <div id="rank">${campaignRank()}</div>` : '<p>The patrol breaks. Your squad binds its wounds — half of every hurt mends before the next map — and marches on.</p>'}
    ${statsHtml()}
    ${last
      ? '<button class="bigbtn" id="end-again">New campaign</button>'
      : `<button class="bigbtn" id="end-next">March on: ${esc(MAPS[state.mapIndex + 1].name)}</button>`}
    <button class="ghostbtn" id="end-menu">Campaign menu</button></div>`;
  el.classList.add('on');
  const next = document.getElementById('end-next');
  if (next) next.addEventListener('click', () => {
    el.classList.remove('on'); view.mode = 'player';
    newBattle(state.mapIndex + 1);
    showBanner(MAPS[campaign.mapIndex].name, MAPS[campaign.mapIndex].objective, 1600);
  });
  const again = document.getElementById('end-again');
  if (again) again.addEventListener('click', () => { el.classList.remove('on'); showTitle(); });
  document.getElementById('end-menu').addEventListener('click', () => {
    el.classList.remove('on'); showTitle();
  });
}

function onMapLost() {
  sfx.defeat();
  const el = document.getElementById('ov-end');
  el.innerHTML = `<div class="sheet">
    <h1 style="font-size:42px;color:#e05252">THE SQUAD FALLS</h1>
    <h2>${esc(state.map.name)} · ROUND ${state.round}</h2>
    <p>Ash settles over the vale. But tactics are learned by losing them:
    hold the forest, flank before you strike, keep Pell behind Bram's shield,
    and never end a turn on an ember vent.</p>
    ${statsHtml()}
    <button class="bigbtn" id="end-retry">Retry this map</button>
    <button class="ghostbtn" id="end-menu2">Campaign menu</button></div>`;
  el.classList.add('on');
  document.getElementById('end-retry').addEventListener('click', () => {
    el.classList.remove('on'); view.mode = 'player';
    campaign.squadHp = null;
    newBattle(state.mapIndex, { fresh: true });
  });
  document.getElementById('end-menu2').addEventListener('click', () => {
    el.classList.remove('on'); showTitle();
  });
}

// ------------------------------------------------------------------ main loop
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  view.time = now;
  for (const p of view.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.4 * dt; p.life -= dt;
  }
  view.particles = view.particles.filter(p => p.life > 0);
  for (const f of view.floaters) f.t += dt;
  view.floaters = view.floaters.filter(f => f.t < 1.25);
  for (const p of view.projectiles) {
    p.t += dt / 0.42;
    if (p.t >= 1 && p.resolve) { const r = p.resolve; p.resolve = null; r(); }
  }
  view.projectiles = view.projectiles.filter(p => p.t < 1.05);
  if (state) {
    for (const u of state.units) {
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3.2);
      if (!u.alive) u.deadT += dt;
    }
    view.activeId = state.activeId;
    drawScene(ctx, state, view);
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------- screenshot staging
// ?shot=cover|volley|enemy|victory puts the real game into a real mid-battle
// state (same code paths as play) so screenshots show the game at its best.
function place(unit, x, y, hp) {
  unit.x = x; unit.y = y; unit.drawX = x; unit.drawY = y;
  if (hp != null) unit.hp = hp;
}
function byName(name) { return state.units.find(u => u.name === name); }
function setActive(unit, actedNames) {
  state.order = buildTurnOrder(state);
  for (const u of state.units) u.hasActed = actedNames.includes(u.name);
  state.orderIdx = state.order.indexOf(unit.id);
  state.activeId = unit.id;
  view.activeId = unit.id;
  state.phase = unit.team === 'ally' ? 'player' : 'enemy';
  view.mode = 'player';
  inspectUnit = unit;
}

function stageShot(kind) {
  document.getElementById('ov-title').classList.remove('on');
  if (kind === 'cover') {
    newBattle(0, { fresh: true });
    battleSeq++; // freeze the staged activation; no AI runs under the camera
    state.round = 3;
    place(byName('Bram'), 6, 4, 27);
    place(byName('Sella'), 6, 6, 22);
    place(byName('Wren'), 8, 2, 22);
    place(byName('Ivo'), 4, 7, 18);
    place(byName('Pell'), 5, 5, 24);
    place(byName('Nix'), 8, 5, 19);
    const husks = state.units.filter(u => u.cls === 'husk');
    place(husks[0], 9, 3, 13); place(husks[1], 10, 5, 20); place(husks[2], 9, 7, 8);
    place(byName('Spitter'), 11, 2, 19);
    place(byName('Brute'), 11, 6, 31);
    place(byName('Hexer'), 12, 4, 20);
    byName('Bram').statuses.shieldwall = 2;
    byName('Bram').shield = 6;
    husks[2].statuses.burning = 2;
    setActive(byName('Wren'), ['Nix', 'Wraith']);
    view.hover = { x: 9, y: 3 };
    view.cursor = { x: 9, y: 3 };
    inspectUnit = husks[0];
    state.log = [
      { html: '<b>Sella</b> charges the Brute for <b>15</b> — Gatefall bonus +9.', cls: 'hit' },
      { html: '<b>Ivo</b> kindles the Husk: it is burning.', cls: 'hit' },
      { html: '<b>Bram</b> raises the shieldwall (+4 DEF, shield 6).', cls: 'sys' },
      { html: '<b>Pell</b> mends <b>Nix</b> for 11.', cls: 'heal' },
      { html: 'Wren to act — blue: move, red: bow range 2–5 from the hill.', cls: 'sys' },
    ];
    refresh();
  } else if (kind === 'volley') {
    newBattle(1, { fresh: true });
    battleSeq++;
    state.round = 4;
    place(byName('Bram'), 7, 3, 24);
    place(byName('Sella'), 7, 7, 20);
    place(byName('Wren'), 4, 2, 17);
    place(byName('Ivo'), 7, 5, 21);
    place(byName('Pell'), 4, 6, 24);
    place(byName('Nix'), 8, 6, 15);
    const husks = state.units.filter(u => u.cls === 'husk');
    place(husks[0], 9, 3, 16); place(husks[1], 9, 7, 20); place(husks[2], 11, 8, 12);
    const wraiths = state.units.filter(u => u.cls === 'wraith');
    place(wraiths[0], 6, 1, 18); place(wraiths[1], 6, 8, 9);
    place(byName('Spitter'), 10, 2, 19);
    place(byName('Hexer'), 10, 5, 14);
    place(byName('Brute'), 10, 6, 28);
    setActive(byName('Ivo'), ['Nix']);
    armedAbility = 'cinderburst';
    view.hover = { x: 10, y: 5 };
    view.cursor = { x: 10, y: 5 };
    inspectUnit = byName('Hexer');
    spawnParticles(10, 5, 16, 'rgba(255,150,70,0.95)', 3.4);
    state.log = [
      { html: 'Wraiths cross the blackwater — only they can.', cls: 'sys' },
      { html: '<b>Nix</b> smokesteps behind the Brute: flank ready.', cls: 'sys' },
      { html: '<b>Spitter</b> roots <b>Sella</b> with a pinning shot.', cls: 'hit' },
      { html: 'Ivo aims Cinderburst: 3×3 fire, ignores DEF.', cls: 'sys' },
    ];
    refresh();
  } else if (kind === 'enemy') {
    newBattle(2, { fresh: true });
    battleSeq++;
    state.round = 5;
    place(byName('Bram'), 8, 3, 19);
    place(byName('Sella'), 8, 6, 16);
    place(byName('Wren'), 6, 2, 14);
    place(byName('Ivo'), 6, 7, 12);
    place(byName('Pell'), 5, 5, 20);
    place(byName('Nix'), 10, 5, 17);
    place(byName('Ashen Regent'), 11, 3, 38);
    place(byName('Brute'), 10, 7, 24);
    const hexers = state.units.filter(u => u.cls === 'hexer');
    place(hexers[0], 12, 2, 20); place(hexers[1], 12, 5, 11);
    place(byName('Spitter'), 12, 7, 19);
    place(byName('Wraith'), 9, 1, 18);
    const husks = state.units.filter(u => u.cls === 'husk');
    place(husks[0], 9, 3, 7); place(husks[1], 9, 8, 20);
    byName('Bram').statuses.burning = 2;
    byName('Ashen Regent').statuses.sunder = 2;
    setActive(byName('Ashen Regent'), ['Nix', 'Wraith', 'Sella']);
    inspectUnit = byName('Ashen Regent');
    view.projectiles.push({ x: 11, y: 3, tx: 8, ty: 3, t: 0.55, kind: 'fire', resolve: null });
    view.projectiles.push({ x: 6, y: 2, tx: 9, ty: 3, t: 0.7, kind: 'arrow', resolve: null });
    floater(8, 3, '-13', '#ffd9a0', true);
    floater(9, 3, 'CRIT!', '#ffd24c', true);
    spawnParticles(8, 3, 18, 'rgba(255,140,60,0.95)', 3.6);
    showBanner('ENEMY TURN', 'THE ASHEN REGENT ACTS', 60000);
    state.log = [
      { html: '<b>Wren</b> crits the Husk from the hill for <b>16</b>.', cls: 'hit' },
      { html: '<b>Sella</b> sunders the Regent: −3 DEF for 2 rounds.', cls: 'hit' },
      { html: '<b>Hexer</b> sets <b>Bram</b> burning.', cls: 'hit' },
      { html: 'The Regent answers with Cinderburst…', cls: 'sys' },
    ];
    refresh();
  } else if (kind === 'victory') {
    newBattle(2, { fresh: true });
    battleSeq++;
    state.round = 7;
    place(byName('Bram'), 10, 4, 22);
    place(byName('Sella'), 10, 6, 18);
    place(byName('Wren'), 8, 2, 15);
    place(byName('Ivo'), 8, 7, 13);
    place(byName('Pell'), 9, 5, 21);
    place(byName('Nix'), 12, 4, 16);
    for (const foe of state.units.filter(u => u.team === 'foe')) {
      foe.alive = false; foe.hp = 0; foe.deadT = 2;
    }
    campaign.stats = { shots: 41, hits: 36, kills: 22, damage: 318, rounds: 17, heroesLost: 0, mapsWon: 2 };
    state.over = true; state.phase = 'over';
    setActive(byName('Bram'), []);
    spawnParticles(10, 4, 30, 'rgba(255,210,120,0.95)', 3.4);
    spawnParticles(12, 4, 22, 'rgba(255,150,70,0.95)', 3.2);
    state.log = [
      { html: '<b>Nix</b> lands the Second Blade, flanked: <b>24</b>.', cls: 'hit' },
      { html: '<b>Ashen Regent</b> falls to Nix.', cls: 'kill' },
      { html: 'The vale is free.', cls: 'sys' },
    ];
    refresh();
    onMapWon();
  }
}

// ------------------------------------------------------------------------ init
newBattle(0, { fresh: true });
battleSeq++; // title sits over a live board; no activation runs beneath it
view.mode = 'title';
showTitle();
const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
