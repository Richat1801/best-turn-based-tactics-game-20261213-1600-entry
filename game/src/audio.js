// Emberfall Tactics — procedural WebAudio: every sound is synthesised here,
// no audio files. A low ember-drone under the battle, struck-metal hits,
// bow twangs, fire whooshes and a small victory motif.

let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}
export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq, delay) {
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = filterFreq || 1200;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.12, 880); },
  move() { noiseBurst(0.16, 0.10, 500); tone(180, 0.14, 'sine', 0.06, 120); },
  sword() { noiseBurst(0.12, 0.22, 3800); tone(1240, 0.16, 'square', 0.05, 420); },
  spear() { noiseBurst(0.1, 0.18, 2600); tone(920, 0.12, 'triangle', 0.08, 300); },
  bow() { tone(300, 0.16, 'sawtooth', 0.05, 90); noiseBurst(0.08, 0.12, 2000, 0.02); },
  fire() { noiseBurst(0.45, 0.26, 900); tone(140, 0.4, 'sawtooth', 0.07, 60); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.32, 'sine', 0.11, null, i * 0.09)); },
  shield() { tone(220, 0.25, 'triangle', 0.16, 330); noiseBurst(0.1, 0.1, 1400); },
  miss() { noiseBurst(0.14, 0.1, 3000); tone(880, 0.12, 'sine', 0.05, 520); },
  crit() { tone(1560, 0.22, 'square', 0.07, 780); noiseBurst(0.18, 0.24, 4200); },
  death() { tone(320, 0.55, 'triangle', 0.16, 55); noiseBurst(0.4, 0.14, 600, 0.03); },
  turn() { tone(440, 0.12, 'triangle', 0.1); tone(587, 0.16, 'triangle', 0.1, null, 0.1); },
  enemyTurn() { tone(196, 0.22, 'sawtooth', 0.06, 147); },
  victory() {
    [392, 523, 659, 784, 1047].forEach((f, i) =>
      tone(f, 0.55, 'triangle', 0.14, null, i * 0.14));
  },
  defeat() {
    [392, 370, 311, 233].forEach((f, i) =>
      tone(f, 0.7, 'triangle', 0.13, null, i * 0.2));
  },
  ui() { tone(520, 0.06, 'triangle', 0.08); },
};

// A quiet two-oscillator drone with a slow ember crackle, started on the
// first user gesture and left running under the whole campaign.
export function startDrone() {
  ensureAudio();
  if (!ctx || droneNodes) return;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = 73.4;
  const b = ctx.createOscillator(); b.type = 'triangle'; b.frequency.value = 110.2;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.014;
  lfo.connect(lfoGain).connect(gain.gain);
  a.connect(gain); b.connect(gain); gain.connect(master);
  a.start(); b.start(); lfo.start();
  droneNodes = { a, b, gain };
}
