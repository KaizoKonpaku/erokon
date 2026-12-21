// Every sound is made here from scratch, so there is nothing to download.
let ctx = null, out = null, hiss = null, muted = false;

const ready = () => {
  if (ctx) return ctx.state === "running";
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return false;
  ctx = new Context();
  const squeeze = ctx.createDynamicsCompressor();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.7;
  out.connect(squeeze).connect(ctx.destination);
  hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return true;
};
export const wake = () => { if (ready() || ctx) ctx?.resume?.(); };
export const mute = (value) => { muted = value; if (out) out.gain.setTargetAtTime(value ? 0 : 0.7, ctx.currentTime, 0.05); };
export const isMuted = () => muted;

const noise = (type, frequency, q = 1) => {
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = hiss;
  source.loop = true;
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(out);
  return { source, filter, gain };
};
const puff = (type, frequency, volume, seconds, { q = 1, to = frequency, when = 0, attack = 0.004 } = {}) => {
  if (!ready()) return;
  const at = ctx.currentTime + when, { source, filter, gain } = noise(type, frequency, q);
  filter.frequency.setValueAtTime(frequency, at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.start(at, Math.random() * 1.5);
  source.stop(at + seconds + 0.02);
};
const tone = (type, from, to, volume, seconds, when = 0, where = out) => {
  if (!ready()) return;
  const at = ctx.currentTime + when, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(where ?? out);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
};

const STEPS = { sand: [900, 0.05, 0.11], grass: [2200, 0.045, 0.09], stone: [1300, 0.07, 0.05], wet: [700, 0.12, 0.16] };
export const step = (ground, hard = 1) => { const [f, v, s] = STEPS[ground] ?? STEPS.stone; puff("bandpass", f * (0.85 + Math.random() * 0.3), v * hard, s, { q: 0.8 }); if (ground === "stone") tone("sine", 130, 60, 0.05 * hard, 0.05); };
let lastThud = 0;
export const thud = (strength, stuff = "wood") => {
  const now = performance.now();
  if (now - lastThud < 35) return;
  lastThud = now;
  const v = Math.min(0.5, strength * 0.05);
  if (stuff === "metal") { tone("triangle", 620 + Math.random() * 200, 560, v * 0.5, 0.5); tone("sine", 1480, 1440, v * 0.25, 0.35); }
  tone("sine", stuff === "metal" ? 180 : 110, 45, v, 0.16);
  puff("lowpass", stuff === "wood" ? 1400 : 700, v * 0.7, 0.09);
};
export const punch = () => { puff("lowpass", 900, 0.35, 0.09); tone("sine", 160, 50, 0.4, 0.12); };
export const swing = () => puff("bandpass", 500, 0.12, 0.2, { q: 1.5, to: 1600, attack: 0.06 });
export const jump = () => puff("bandpass", 400, 0.08, 0.18, { to: 900, attack: 0.03 });
export const boing = (power = 1) => { tone("sine", 130 * power, 420 * power, 0.22, 0.32); tone("triangle", 132 * power, 400 * power, 0.07, 0.28); };
export const squish = (power = 1) => { puff("bandpass", 380, 0.2 * power, 0.28, { q: 4, to: 1100, attack: 0.02 }); tone("sine", 240, 90, 0.12 * power, 0.22); };
export const splash = (power = 1) => { puff("lowpass", 2600, 0.3 * power, 0.7, { to: 500, attack: 0.01 }); puff("highpass", 3000, 0.1 * power, 0.5, { when: 0.06 }); };
export const gulp = () => { tone("sine", 190, 620, 0.35, 0.13); tone("sine", 620, 130, 0.28, 0.16, 0.13); puff("bandpass", 800, 0.16, 0.14, { q: 3, to: 3000 }); };
export const spit = () => { tone("sine", 520, 90, 0.4, 0.2); puff("lowpass", 3500, 0.35, 0.22, { to: 400 }); };
export const boom = () => { tone("sine", 120, 28, 0.9, 0.7); puff("lowpass", 1800, 0.8, 0.8, { to: 80 }); };
export const click = () => tone("square", 900, 700, 0.03, 0.035);
export const place = () => { tone("sine", 320, 180, 0.2, 0.07); puff("lowpass", 1500, 0.1, 0.05); };
export const shutter = () => { puff("highpass", 2500, 0.25, 0.04); puff("highpass", 1800, 0.2, 0.05, { when: 0.09 }); };

// Made-up talking. Voice runs from 0, deep, to 1, squeaky.
export const talk = (voice = 0.5, syllables = 6) => {
  if (!ready()) return;
  const base = 85 * 2 ** (voice * 1.9);
  for (let i = 0; i < syllables; i += 1) {
    const at = ctx.currentTime + i * 0.13 + Math.random() * 0.03, long = 0.09 + Math.random() * 0.05;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.35), at);
    osc.frequency.linearRampToValueAtTime(base * (0.85 + Math.random() * 0.3), at + long);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.3, at + 0.02);
    gain.gain.linearRampToValueAtTime(0.0001, at + long);
    const vowel = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870]][Math.floor(Math.random() * 5)];
    for (const formant of vowel) {
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = formant * (0.85 + voice * 0.35);
      filter.Q.value = 7;
      osc.connect(filter).connect(gain);
    }
    gain.connect(out);
    osc.start(at);
    osc.stop(at + long + 0.02);
  }
};

// Sounds that keep going and change: the sea, the wind, the vacuum, the engine.
const going = new Map();
const LOOPS = {
  sea: () => [noise("lowpass", 480, 0.4)], wind: () => [noise("bandpass", 380, 0.6)], rain: () => [noise("highpass", 1700, 0.3)], air: () => [noise("bandpass", 700, 0.7)],
  suck: () => { const osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = "sawtooth"; osc.frequency.value = 90; gain.gain.value = 0; osc.connect(gain).connect(out); return [noise("bandpass", 1100, 0.8), { source: osc, filter: osc, gain, part: 0.18 }]; },
  engine: () => { const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(); osc.type = "sawtooth"; osc.frequency.value = 40; filter.type = "lowpass"; filter.frequency.value = 420; gain.gain.value = 0; osc.connect(filter).connect(gain).connect(out); return [{ source: osc, filter: osc, gain, part: 1 }]; },
};
export const keep = (name, volume, frequency) => {
  if (!ready()) return;
  if (!going.has(name)) {
    if (volume <= 0.001) return;
    const parts = LOOPS[name]();
    for (const { source } of parts) source.start();
    going.set(name, parts);
  }
  going.get(name).forEach(({ filter, gain, part = 1 }, i) => {
    gain.gain.setTargetAtTime(volume * part, ctx.currentTime, 0.08);
    if (frequency) filter.frequency.setTargetAtTime(i ? frequency * 0.09 : frequency, ctx.currentTime, 0.06);
  });
};
export const bird = () => { const f = 2400 + Math.random() * 1800; for (let i = 0; i < 2 + Math.random() * 4; i += 1) tone("sine", f * (1 + Math.random() * 0.2), f * (0.8 + Math.random() * 0.5), 0.018, 0.07, i * 0.11); };
export const cricket = () => { for (let i = 0; i < 3; i += 1) tone("sine", 4300, 4250, 0.012, 0.035, i * 0.055); };

// ---- the radio
const TUNES = [
  { name: "beach", beat: 104, root: 57, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]], kick: "x...x...x...x...", clap: "....x.......x...", hat: "x.x.x.x.x.x.x.xx", bass: "x..x..x.x..x..x.", lead: [12, , 16, , 19, , 16, , 21, , 19, , 16, , 14, ] },
  { name: "club", beat: 124, root: 52, chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5]], kick: "x...x...x...x...", clap: "....x.......x..x", hat: "..x...x...x...x.", bass: ".xx..xx..xx..xx.", lead: [12, 12, , 15, , 12, , 19, , 17, , 15, , 12, , 10] },
  { name: "slow", beat: 78, root: 55, chords: [[0, 4, 11], [-3, 4, 7], [5, 9, 16], [-5, 2, 7]], kick: "x......x..x.....", clap: "....x.......x...", hat: "x.xxx.x.x.xxx.x.", bass: "x.....x...x.....", lead: [16, , , 14, , , 11, , , 12, , , 7, , , ] },
];
let tune = -1, nextBeat = 0, beatCount = 0, timer = 0, desk = null;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const playBeat = () => {
  const song = TUNES[tune], each = 60 / song.beat / 4;
  while (nextBeat < ctx.currentTime + 0.18) {
    const i = beatCount % 16, when = Math.max(0, nextBeat - ctx.currentTime), chord = song.chords[Math.floor(beatCount / 16) % 4];
    if (song.kick[i] === "x") tone("sine", 140, 42, 0.6, 0.22, when, desk);
    if (song.clap[i] === "x") tone("square", 340, 160, 0.1, 0.09, when, desk);
    if (song.hat[i] === "x") tone("square", 7800, 7200, 0.018, 0.03, when, desk);
    if (song.bass[i] === "x") tone("triangle", hz(song.root - 12 + chord[0]), hz(song.root - 12 + chord[0]), 0.28, each * 1.6, when, desk);
    if (i % 8 === 0) for (const n of chord) tone("triangle", hz(song.root + n), hz(song.root + n), 0.06, each * 7, when, desk);
    const lead = song.lead[i];
    if (lead !== undefined && Math.floor(beatCount / 32) % 2) tone("square", hz(song.root + lead), hz(song.root + lead), 0.035, each * 1.5, when, desk);
    nextBeat += each;
    beatCount += 1;
  }
};
export const nextTune = () => {
  if (!ready()) return "";
  if (!desk) { desk = ctx.createGain(); desk.connect(out); }
  tune = tune + 1 >= TUNES.length ? -1 : tune + 1;
  clearInterval(timer);
  if (tune < 0) return "";
  nextBeat = ctx.currentTime + 0.05;
  beatCount = 0;
  timer = setInterval(playBeat, 60);
  return TUNES[tune].name;
};
export const musicOn = () => tune >= 0;
export const musicFrom = (far) => { if (desk) desk.gain.setTargetAtTime(Math.max(0.02, Math.min(1, 1.3 / (1 + (far / 7) ** 2))), ctx.currentTime, 0.1); };
export const beat = () => (tune < 0 || !ctx ? 0 : (ctx.currentTime * TUNES[tune].beat) / 60);
