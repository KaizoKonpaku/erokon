// Every sound is made here from scratch, so there is nothing to download.
let ctx = null, out = null, end = null, hiss = null, muted = false, loud = 1;

const ready = () => {
  if (ctx) return ctx.state === "running";
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return false;
  ctx = new Context();
  const squeeze = ctx.createDynamicsCompressor();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.7 * loud;
  out.connect(squeeze).connect(ctx.destination);
  end = squeeze;
  hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return true;
};
export const wake = () => { if (ready() || ctx) ctx?.resume?.(); };
export const mute = (value) => { muted = value; if (out) out.gain.setTargetAtTime(value ? 0 : 0.7 * loud, ctx.currentTime, 0.05); };
export const setLoud = (value) => { loud = value; mute(muted); };
// For music that is played somewhere else.
export const bus = () => (ready() ? { ctx, end, hiss } : null);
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
export const puff = (type, frequency, volume, seconds, { q = 1, to = frequency, when = 0, attack = 0.004 } = {}) => {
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
export const tone = (type, from, to, volume, seconds, when = 0, where = out) => {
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
// Someone flying through the air.
export const scream = (voice = 0.5, seconds = 0.9) => {
  if (!ready()) return;
  const at = ctx.currentTime, base = 140 * 2 ** (voice * 1.7), osc = ctx.createOscillator(), shake = ctx.createOscillator(), depth = ctx.createGain(), gain = ctx.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(base * 1.1, at);
  osc.frequency.linearRampToValueAtTime(base * 1.9, at + seconds * 0.25);
  osc.frequency.exponentialRampToValueAtTime(base * 0.85, at + seconds);
  shake.frequency.value = 7.5;
  depth.gain.value = base * 0.07;
  shake.connect(depth).connect(osc.frequency);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.32, at + 0.05);
  gain.gain.setValueAtTime(0.32, at + seconds * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  for (const formant of [820, 1250, 2600]) { const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = formant * (0.85 + voice * 0.35); filter.Q.value = 6; osc.connect(filter).connect(gain); }
  gain.connect(out);
  for (const part of [osc, shake]) { part.start(at); part.stop(at + seconds + 0.05); }
};
export const ding = (step = 0) => { const f = 660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, step)] / 12); tone("sine", f, f * 0.998, 0.16, 0.5); tone("sine", f * 2, f * 1.99, 0.06, 0.35, 0.03); };
export const slowDown = () => { tone("sine", 210, 48, 0.3, 0.55); puff("lowpass", 1200, 0.12, 0.6, { to: 140 }); };
export const speedUp = () => puff("bandpass", 260, 0.1, 0.4, { to: 1500, attack: 0.2 });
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

// Animals. Each sound is a list of short pieces: how long, how high over time, which vowels, how much breath, and how it shakes.
const CALLS = {
  bark: [{ s: 0.13, f: [330, 210], v: [650, 1300], air: 0.5 }, { gap: 0.09, s: 0.16, f: [350, 180], v: [650, 1300], air: 0.5 }], yap: [0, 1, 2].map((i) => ({ gap: i ? 0.07 : 0, s: 0.08, f: [760, 520], v: [1100, 2200], air: 0.35 })),
  howl: [{ s: 1.9, f: [260, 480, 510, 470, 300], v: [480, 900], wobble: [5, 0.02], soft: 1 }], meow: [{ s: 0.62, f: [520, 760, 700, 430], v: [750, 1700], wobble: [6, 0.012] }],
  roar: [{ s: 1.25, f: [95, 135, 110, 60], v: [420, 900], air: 0.9, rough: [31, 0.6], big: 1.5 }], growl: [{ s: 0.9, f: [78, 95, 70], v: [350, 800], air: 0.5, rough: [24, 0.8], big: 1.3 }],
  moo: [{ s: 1.35, f: [135, 172, 165, 118], v: [310, 720], big: 1.4 }], oink: [0, 1, 2].map((i) => ({ gap: i ? 0.08 : 0, s: 0.14, f: [190, 260, 170], v: [620, 1600], air: 0.7, rough: [46, 0.8] })),
  baa: [{ s: 0.85, f: [340, 360, 320], v: [820, 1350, 2500], rough: [9, 0.75], wobble: [9, 0.03] }], neigh: [{ s: 1.35, f: [820, 1150, 900, 620, 380], v: [1200, 2500], wobble: [11, 0.075], air: 0.25 }],
  quack: [0, 1, 2].map((i) => ({ gap: i ? 0.06 : 0, s: 0.13, f: [430, 340], v: [1150, 1950], q: 10 })), cluck: [0, 1, 2, 3].map((i) => (i < 3 ? { gap: i ? 0.09 : 0, s: 0.06, f: [480, 620], v: [1000, 2100] } : { gap: 0.1, s: 0.34, f: [520, 880, 640], v: [1100, 2300], air: 0.2 })),
  honk: [{ s: 0.3, f: [300, 350, 290], v: [800, 1500], q: 8, rough: [32, 0.3] }, { gap: 0.08, s: 0.34, f: [330, 370, 280], v: [800, 1500], q: 8, rough: [32, 0.3] }], squeak: [0, 1].map((i) => ({ gap: i ? 0.05 : 0, s: 0.11, f: [2100, 2900, 2300], v: [2600, 4200], soft: 1 })),
  trumpet: [{ s: 1.0, f: [360, 640, 690, 560], v: [950, 1900, 3000], wobble: [17, 0.03], air: 0.3, big: 1.2 }], hiss: [{ s: 0.8, f: [200, 200], v: [], air: 2.4, high: 4200 }], bellow: [{ s: 0.7, f: [190, 240, 170], v: [450, 1000], air: 0.3 }],
  // Things have sounds of their own. A gap below zero means two at once.
  boing: [{ s: 0.8, f: [170, 420, 230, 380, 260, 330], v: [], soft: 1, hit: 1, wobble: [13, 0.14], big: 2.2 }], pop: [{ s: 0.08, f: [300, 1300], v: [], soft: 1, big: 1.4 }], knock: [0, 1, 2].map((i) => ({ gap: i ? 0.07 : 0, s: 0.1, f: [250, 140], v: [420, 900], q: 3, soft: 1, hit: 1, air: 0.5, high: 700, big: 1.5 })),
  clang: [{ s: 1, f: [412, 410], v: [], soft: 1, hit: 1, big: 1.4 }, { gap: -1, s: 0.8, f: [1103, 1100], v: [], soft: 1, hit: 1 }, { gap: -0.8, s: 0.55, f: [1731, 1726], v: [], soft: 1, hit: 1, big: 0.9 }, { gap: -0.55, s: 0.3, f: [2790, 2780], v: [], soft: 1, hit: 1, air: 0.6, big: 0.7 }],
  ding: [{ s: 1.2, f: [1568, 1566], v: [], soft: 1, hit: 1, big: 1.4 }, { gap: -1.2, s: 0.8, f: [3145, 3140], v: [], soft: 1, hit: 1, big: 0.6 }], beep: [880, 1175, 1480].map((hz, i) => ({ gap: i ? 0.05 : 0, s: i === 2 ? 0.2 : 0.1, f: [hz, hz], v: [], soft: 1, big: 0.7 })),
  creak: [{ s: 0.75, f: [190, 260, 205, 340], v: [700, 1500, 2600], q: 9, rough: [38, 0.9], big: 1.8 }], rumble: [{ s: 1.1, f: [52, 66, 44], v: [160, 380], air: 1.4, high: 240, rough: [13, 0.6], big: 1.7 }],
  cackle: [0, 1, 2, 3, 4].map((i) => ({ gap: i ? 0.05 : 0, s: 0.11, f: [580 - i * 35, 400 - i * 25], v: [900, 1700], air: 0.3, rough: [28, 0.3] })), fizz: [{ s: 1, f: [90, 90], v: [], air: 2.2, high: 6200, rough: [43, 0.5] }],
};
export const call = (name = "bark", voice = 0.5, loudness = 1) => {
  if (!ready()) return;
  const high = 2 ** ((voice - 0.5) * 1.8);
  let at = ctx.currentTime;
  for (const { gap = 0, s, f, v, air = 0, rough, wobble, soft, hit, big = 1, q = 6, high: hissAt = 1500 } of CALLS[name] ?? CALLS.bark) {
    at += gap;
    const gain = ctx.createGain(), osc = ctx.createOscillator(), parts = [osc], line = (target, scale = 1) => { target.setValueAtTime(f[0] * scale, at); f.slice(1).forEach((hz, i) => target.linearRampToValueAtTime(hz * scale, at + (s * (i + 1)) / (f.length - 1))); }, all = 0.42 * loudness * big;
    osc.type = soft ? "triangle" : "sawtooth";
    line(osc.frequency, high);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(all, at + (hit ? 0.004 : Math.min(0.05, s * 0.2)));
    if (hit) gain.gain.exponentialRampToValueAtTime(0.0001, at + s);
    else { gain.gain.setValueAtTime(all, at + s * 0.6); gain.gain.linearRampToValueAtTime(0.0001, at + s); }
    for (const formant of v) { const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = formant * (0.8 + voice * 0.4); filter.Q.value = q; osc.connect(filter).connect(gain); }
    if (soft) { const plain = ctx.createGain(); plain.gain.value = 0.5; osc.connect(plain).connect(gain); }
    if (wobble) { const slow = ctx.createOscillator(), depth = ctx.createGain(); slow.frequency.value = wobble[0]; depth.gain.value = f[0] * high * wobble[1] * 1.6; slow.connect(depth).connect(osc.frequency); parts.push(slow); }
    if (air) { const breath = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), much = ctx.createGain(); breath.buffer = hiss; breath.loop = true; filter.type = "bandpass"; filter.frequency.value = hissAt * high; filter.Q.value = 0.8; much.gain.value = air * 0.35; breath.connect(filter).connect(much).connect(gain); parts.push(breath); }
    let last = gain;
    if (rough) { const shake = ctx.createOscillator(), depth = ctx.createGain(), am = ctx.createGain(); shake.frequency.value = rough[0]; depth.gain.value = rough[1] * 0.5; am.gain.value = 1 - rough[1] * 0.5; shake.connect(depth).connect(am.gain); gain.connect(am); last = am; parts.push(shake); }
    last.connect(out);
    for (const part of parts) { part.start(at); part.stop(at + s + 0.05); }
    at += s;
  }
};

// Sounds that keep going and change: the sea, the wind, the vacuum, the engine.
const going = new Map();
const LOOPS = {
  fizz: () => [noise("highpass", 5200, 0.7)],
  band: () => { const osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = "triangle"; osc.frequency.value = 80; gain.gain.value = 0; osc.connect(gain).connect(out); return [noise("bandpass", 800, 6), { source: osc, filter: osc, gain, part: 0.3 }]; },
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
