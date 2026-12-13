// Emberfall Tactics — DOM panels around the board: objective, turn-order
// chips, unit card, orders, combat forecast, battle log and the overlays.

import { CLASSES, TERRAIN } from './data.js';
import { effDef, effMove, effRangeMax, terrainAt } from './engine.js';
import { drawPortrait } from './render-units.js';

const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"]/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderObjective(state) {
  const foes = state.units.filter(u => u.alive && u.team === 'foe').length;
  const allies = state.units.filter(u => u.alive && u.team === 'ally').length;
  $('objective').innerHTML =
    `<b>${esc(state.map.name)}</b> — ${esc(state.map.objective)}`
    + ` &nbsp;·&nbsp; Squad ${allies} &nbsp;vs&nbsp; Foes ${foes}`
    + `<div class="sub">${esc(state.map.brief)}</div>`;
  $('roundlbl').textContent = 'ROUND ' + state.round
    + (state.phase === 'enemy' ? ' · ENEMY' : '');
}

export function renderTurnOrder(state) {
  const chips = state.order.map(id => state.units.find(u => u.id === id))
    .filter(u => u && u.alive);
  $('chips').innerHTML = chips.map(u => {
    const c = CLASSES[u.cls];
    const cls = ['chip', u.team === 'ally' ? 'ally' : 'foe',
      state.activeId === u.id ? 'now' : '', u.hasActed ? 'done' : ''].join(' ');
    return `<span class="${cls}" title="${esc(u.name)} the ${c.name}">`
      + `<span class="dot" style="background:${c.color}">${c.glyph}</span>`
      + `${esc(u.name.length > 7 ? u.name.split(' ').pop() : u.name)} <span class="hp">${u.hp}</span></span>`;
  }).join('');
}

export function renderUnitCard(state, unit) {
  const el = $('unitcard');
  if (!unit) {
    el.innerHTML = '<h3>UNIT</h3><div id="unitdesc">Hover a unit to inspect it.</div>';
    return;
  }
  const c = CLASSES[unit.cls];
  const terr = terrainAt(state, unit.x, unit.y);
  const frac = Math.max(0, Math.round(unit.hp / unit.maxHp * 100));
  const statuses = Object.keys(unit.statuses)
    .map(s => s[0].toUpperCase() + s.slice(1)).join(' · ');
  el.innerHTML = `<h3>${unit.team === 'ally' ? 'YOUR UNIT' : 'ENEMY'} · ON ${esc(terr.name.toUpperCase())}</h3>`
    + `<div style="display:flex;gap:10px;align-items:center">`
    + `<canvas id="portrait" width="54" height="60" style="border:1px solid var(--line);border-radius:8px"></canvas>`
    + `<div><div id="unitname">${esc(unit.name)}</div>`
    + `<div id="unitclass">${c.name.toUpperCase()}${unit.boss ? ' · BOSS' : ''}${unit.fly ? ' · FLIES' : ''}</div>`
    + `<div style="font-size:12px;color:var(--muted)">HP ${unit.hp}/${unit.maxHp}`
    + `${unit.shield ? ' · shield ' + unit.shield : ''}</div></div></div>`
    + `<div class="hpbar ${unit.team === 'foe' ? 'foe' : ''}"><i style="width:${frac}%"></i></div>`
    + `<div id="unitstats">`
    + `<span>ATK <b>${unit.atk}</b></span><span>DEF <b>${effDef(state, unit)}</b></span>`
    + `<span>MOVE <b>${effMove(unit)}</b></span>`
    + `<span>RANGE <b>${unit.range[0]}–${effRangeMax(state, unit)}</b></span>`
    + `<span>SPD <b>${unit.spd}</b></span><span>HIT <b>${unit.hit}%</b></span></div>`
    + (statuses ? `<div style="font-size:12px;color:var(--ember);margin-top:3px">${esc(statuses)}</div>` : '')
    + `<div id="unitdesc">${esc(c.blurb)}</div>`;
  const canvas = $('portrait');
  if (canvas) drawPortrait(canvas, unit.cls, unit.team);
}

export function renderActions(title, actions, onPick) {
  $('actiontitle').textContent = title;
  const box = $('actions');
  box.innerHTML = '';
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.className = 'abtn' + (a.armed ? ' armed' : '');
    btn.disabled = !!a.disabled;
    btn.innerHTML = `<span class="key">${esc(a.key)}</span>`
      + `<span><span class="an">${esc(a.name)}</span><br><span class="ad">${esc(a.desc)}</span></span>`
      + (a.cd ? `<span class="cd">${esc(a.cd)}</span>` : '');
    btn.addEventListener('click', () => onPick(a.id));
    box.appendChild(btn);
  }
}

export function renderForecast(html) {
  $('forecast').innerHTML = html;
}

export function forecastHtml(attacker, defender, fc, abilityName) {
  const kill = fc.lethal ? ' <span class="warn">— LETHAL</span>' : '';
  const counter = fc.counter
    ? `<br>Counter: <span class="warn">${fc.counter.damage} dmg</span> at ${fc.counter.hitChance}%`
    : '<br><span class="ok">No counterattack</span>';
  const notes = [];
  if (fc.flanked) notes.push('flanked +10% hit, 25% crit');
  if (fc.cover && !fc.magic) notes.push('cover −' + fc.cover + '% hit');
  if (fc.magic) notes.push('fire ignores DEF & cover');
  return `<span class="vs">${esc(attacker.name)} → ${esc(defender.name)}</span>`
    + (abilityName ? ` <span style="color:var(--ember)">(${esc(abilityName)})</span>` : '')
    + `<br><span class="big">${fc.damage} damage</span> · ${fc.hitChance}% hit · ${fc.critChance}% crit${kill}`
    + counter
    + (notes.length ? `<br><span style="color:var(--muted)">${esc(notes.join(' · '))}</span>` : '');
}

export function renderLog(lines) {
  $('log').innerHTML = '<h3>BATTLE LOG</h3>'
    + lines.slice(-4).map(l => `<div class="${l.cls || ''}">${l.html}</div>`).join('');
}

let bannerTimer = null;
export function showBanner(text, sub, holdMs) {
  const el = $('banner');
  el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : '');
  el.classList.add('on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('on'), holdMs || 1400);
}

export function setStatus(text) {
  $('status').textContent = text;
}
