// Synthesized music and sound effects (WebAudio, no files).
let ctx = null, master, musicBus, sfxBus, comp, verb;
const state = { music: 0.6, sfx: 0.8, track: null, step: 0, next: 0, timer: null, paused: false };

function init() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(comp); comp.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = state.music * 0.5; musicBus.connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = state.sfx; sfxBus.connect(master);
  // simple reverb
  verb = ctx.createConvolver(); const L = ctx.sampleRate * 2.2, b = ctx.createBuffer(2, L, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3); }
  verb.buffer = b; const vg = ctx.createGain(); vg.gain.value = 0.28; verb.connect(vg); vg.connect(master);
}
export function unlock() { init(); if (ctx.state === 'suspended') ctx.resume(); }
export function setVolumes(m, s) { state.music = m; state.sfx = s; if (ctx) { musicBus.gain.value = m * 0.5; sfxBus.gain.value = s; } }
export function pauseAll(p) { state.paused = p; if (ctx) { if (p) ctx.suspend(); else ctx.resume(); } }

const noiseBuf = () => { const n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return b; };
let NB = null;
function noise(t, dur, f, q, gain, type = 'bandpass', dest = sfxBus, sweep = 0) {
  NB = NB || noiseBuf();
  const s = ctx.createBufferSource(); s.buffer = NB; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + dur); fl.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); return g;
}
function tone(t, f, dur, type, gain, dest = sfxBus, f2 = 0, a = 0.005, toVerb = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(dest); if (toVerb) { const v = ctx.createGain(); v.gain.value = toVerb; g.connect(v); v.connect(verb); }
  o.start(t); o.stop(t + dur + 0.05);
}
const hz = n => 440 * Math.pow(2, (n - 69) / 12);

let lastPlay = {};
export function sfx(name, vol = 1) {
  if (!ctx || state.paused) return;
  const t = ctx.currentTime;
  const gap = { shot: 0.05, clash: 0.06, hit: 0.07, send: 0.1 }[name];
  if (gap && lastPlay[name] && t - lastPlay[name] < gap) return; lastPlay[name] = t;
  switch (name) {
    case 'click': tone(t, 880, 0.06, 'triangle', 0.18 * vol); tone(t, 1320, 0.05, 'sine', 0.08 * vol); break;
    case 'open': tone(t, 520, 0.12, 'triangle', 0.15, sfxBus, 780); break;
    case 'link': tone(t, 300, 0.18, 'sawtooth', 0.06, sfxBus, 900); noise(t, 0.2, 2000, 1, 0.08, 'bandpass', sfxBus, 6000); break;
    case 'cut': noise(t, 0.15, 4000, 2, 0.12, 'highpass'); tone(t, 900, 0.1, 'square', 0.04, sfxBus, 300); break;
    case 'shot': noise(t, 0.08, 2500, 1, 0.1 * vol, 'bandpass', sfxBus, 800); tone(t, 1600, 0.04, 'square', 0.025 * vol, sfxBus, 400); break;
    case 'clash': noise(t, 0.07, 3500, 3, 0.07 * vol); tone(t, 2400 + Math.random() * 600, 0.05, 'triangle', 0.03 * vol); break;
    case 'hit': noise(t, 0.09, 600, 1, 0.09 * vol, 'lowpass'); break;
    case 'boom': noise(t, 1.2, 900, 0.7, 0.55 * vol, 'lowpass', sfxBus, 60); tone(t, 90, 0.7, 'sine', 0.5 * vol, sfxBus, 30); break;
    case 'bigboom': noise(t, 2.2, 1200, 0.6, 0.8, 'lowpass', sfxBus, 40); tone(t, 70, 1.4, 'sine', 0.7, sfxBus, 25); noise(t + 0.15, 1.5, 300, 0.5, 0.4, 'lowpass'); break;
    case 'capture': [0, 4, 7, 12].forEach((n, i) => tone(t + i * 0.06, hz(72 + n), 0.35, 'triangle', 0.13, sfxBus, 0, 0.005, 0.4)); noise(t, 0.4, 3000, 0.8, 0.1, 'bandpass', sfxBus, 9000); break;
    case 'lost': [0, -3, -7].forEach((n, i) => tone(t + i * 0.09, hz(64 + n), 0.4, 'sawtooth', 0.07, sfxBus, 0, 0.01, 0.3)); break;
    case 'upgrade': [0, 7, 12, 19].forEach((n, i) => tone(t + i * 0.05, hz(76 + n), 0.3, 'sine', 0.12, sfxBus, 0, 0.005, 0.5)); break;
    case 'jet': noise(t, 2.2, 400, 0.4, 0.3, 'lowpass', sfxBus, 2500); tone(t, 180, 2, 'sawtooth', 0.04, sfxBus, 90); break;
    case 'ice': noise(t, 1.3, 6000, 1, 0.25, 'highpass', sfxBus, 2000); [0, 5, 12].forEach((n, i) => tone(t + i * 0.08, hz(88 + n), 0.8, 'sine', 0.06, sfxBus, 0, 0.005, 0.6)); break;
    case 'shield': tone(t, 300, 0.8, 'sine', 0.2, sfxBus, 900, 0.02, 0.5); tone(t, 450, 0.8, 'triangle', 0.08, sfxBus, 1350, 0.02, 0.5); break;
    case 'rally': [0, 4, 7, 12, 7, 12].forEach((n, i) => tone(t + i * 0.09, hz(67 + n), 0.25, 'sawtooth', 0.07, sfxBus, 0, 0.01, 0.4)); break;
    case 'thunder': noise(t, 2.5, 500, 0.5, 0.7, 'lowpass', sfxBus, 50); noise(t, 0.2, 5000, 0.5, 0.4, 'highpass'); break;
    case 'crack': noise(t, 0.5, 5000, 3, 0.3, 'bandpass', sfxBus, 1200); tone(t, 200, 0.4, 'triangle', 0.1, sfxBus, 60); break;
    case 'repair': for (let i = 0; i < 4; i++) noise(t + i * 0.09, 0.06, 1800, 4, 0.2); tone(t + 0.36, hz(84), 0.3, 'sine', 0.12, sfxBus, 0, 0.005, 0.4); break;
    case 'coin': tone(t, hz(88), 0.08, 'square', 0.06); tone(t + 0.07, hz(95), 0.25, 'square', 0.06); break;
    case 'buy': [0, 4, 7, 12, 16].forEach((n, i) => tone(t + i * 0.045, hz(79 + n), 0.22, 'triangle', 0.12, sfxBus, 0, 0.005, 0.3)); break;
    case 'error': tone(t, 220, 0.15, 'square', 0.08, sfxBus, 160); break;
    case 'star': tone(t, hz(84 + Math.round(vol * 4)), 0.5, 'triangle', 0.16, sfxBus, 0, 0.005, 0.6); noise(t, 0.3, 8000, 1, 0.06, 'highpass'); break;
    case 'victory': { const seq = [[0, 60], [0.18, 64], [0.36, 67], [0.54, 72], [0.9, 72], [1.08, 76], [1.26, 79], [1.5, 84]]; seq.forEach(([d, n]) => { tone(t + d, hz(n), 0.6, 'sawtooth', 0.07, sfxBus, 0, 0.01, 0.5); tone(t + d, hz(n - 12), 0.6, 'triangle', 0.08, sfxBus, 0, 0.01, 0.3); }); break; }
    case 'defeat': [[0, 62], [0.35, 58], [0.7, 55], [1.1, 50]].forEach(([d, n]) => tone(t + d, hz(n), 0.9, 'sawtooth', 0.07, sfxBus, 0, 0.02, 0.6)); break;
    case 'alarm': tone(t, 660, 0.18, 'square', 0.06); tone(t + 0.2, 660, 0.18, 'square', 0.06); break;
    case 'whoosh': noise(t, 0.5, 600, 1, 0.2, 'bandpass', sfxBus, 4000); break;
  }
}

// ---------------- music ----------------
const TRACKS = {
  menu: { bpm: 84, chords: [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]], arp: true, drums: 'soft' },
  battle: { bpm: 126, chords: [[50, 57, 62, 65], [50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64]], arp: true, drums: 'war', bass: true, brass: true },
  boss: { bpm: 138, chords: [[45, 52, 57, 60], [45, 52, 57, 60], [41, 48, 53, 57], [44, 51, 56, 60]], arp: true, drums: 'war', bass: true, brass: true },
};
function pad(t, notes, dur) {
  for (const n of notes) for (const det of [-6, 6]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1400, t + dur * 0.5); f.frequency.linearRampToValueAtTime(600, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.018, t + 0.6); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(musicBus); const v = ctx.createGain(); v.gain.value = 0.6; g.connect(v); v.connect(verb);
    o.start(t); o.stop(t + dur + 0.1);
  }
}
function schedule() {
  if (!ctx || !state.track) return;
  const tr = TRACKS[state.track], spb = 60 / tr.bpm / 4; // 16th notes
  while (state.next < ctx.currentTime + 0.25) {
    const t = state.next, s = state.step, bar = Math.floor(s / 16) % 4, i = s % 16, ch = tr.chords[bar];
    if (i === 0) pad(t, ch, spb * 16);
    if (tr.arp && (i % 2 === 0)) { const n = ch[[0, 1, 2, 3, 2, 1, 3, 2][(i / 2) % 8]] + 12; tone(t, hz(n), spb * 1.6, 'triangle', state.track === 'menu' ? 0.03 : 0.025, musicBus, 0, 0.005, 0.35); }
    if (tr.bass && [0, 3, 6, 8, 11, 14].includes(i)) tone(t, hz(ch[0] - 12), spb * 1.8, 'sawtooth', 0.05, musicBus, 0, 0.005);
    if (tr.brass && bar % 2 === 1 && (i === 0 || i === 6 || i === 12)) for (const n of ch.slice(1)) tone(t, hz(n), spb * 3, 'sawtooth', 0.016, musicBus, 0, 0.03, 0.3);
    if (tr.drums === 'war') {
      if (i === 0 || i === 8 || i === 10) { tone(t, 120, 0.3, 'sine', 0.35, musicBus, 40); noise(t, 0.08, 200, 1, 0.12, 'lowpass', musicBus); }
      if (i === 4 || i === 12) { noise(t, 0.18, 1800, 0.7, 0.16, 'bandpass', musicBus); tone(t, 220, 0.12, 'triangle', 0.08, musicBus, 120); }
      if (i % 2 === 0) noise(t, 0.04, 9000, 1, i % 4 === 2 ? 0.035 : 0.02, 'highpass', musicBus);
      if (i === 14 && bar === 3) for (let k = 0; k < 4; k++) tone(t + k * spb * 0.5, 160 - k * 20, 0.15, 'sine', 0.2, musicBus, 60);
    } else if (tr.drums === 'soft') {
      if (i === 0 || i === 10) tone(t, 90, 0.5, 'sine', 0.18, musicBus, 40);
      if (i === 8) noise(t, 0.3, 1200, 0.5, 0.04, 'bandpass', musicBus);
      if (i % 4 === 2) noise(t, 0.03, 9000, 1, 0.012, 'highpass', musicBus);
    }
    state.step++; state.next += spb;
  }
}
export function music(name) {
  init();
  if (state.track === name) return;
  state.track = name; state.step = 0; state.next = ctx.currentTime + 0.1;
  if (!state.timer) state.timer = setInterval(schedule, 60);
}
export function stopMusic() { state.track = null; }
