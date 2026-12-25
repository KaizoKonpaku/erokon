// The music. It is played live, so it can grow with a good row, slow down in the cold and hurry at the end.
import { bus } from "../suck/noise.js";

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
// Melodies are steps of the scale: 1 to 7, a to g an octave up, A to G an octave down.
// The bass counts in half tones above the chord.
const SONGS = {
  bouncy: {
    beat: 116, swing: 0.16, root: 53, scale: "major", chords: [[0, 4, 7, 9], [-3, 0, 4, 7], [2, 5, 9, 12], [-5, -1, 2, 5]], kick: "x.....x.x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.xx", bass: "0.....7.0...4.7.", stab: "..x...x...x...x.", lead: "bell",
    tune: ["5.3.5.a.6.5.3...", "1.3.5.6.5...3...", "2.4.6.a.6.4.2...", "5.4.2.G.2.4.5...", "a.a.6.5.a.b.c...", "c.b.a.6.5.6.a...", "b.a.6.4.2.4.6...", "5.6.7.b.a......."],
  },
  sneaky: {
    beat: 104, swing: 0.22, root: 57, scale: "harmonic", chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [-5, -1, 2, 5]], kick: "x.......x.......", snare: "....x.......x..x", hat: "..x...x...x...x.", bass: "0...3...5...6.7.", stab: "......x.......x.", lead: "pluck",
    tune: ["1..23..5....4.3.", "1..23..5....6.5.", "4..56..a....6.5.", "7..75..4..3.2...", "a..75..3....5.a.", "a..75..3....2.1.", "d..ca..6....a.b.", "g..e...d.b.g...."],
  },
  chip: {
    beat: 140, swing: 0, root: 60, scale: "major", chords: [[-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-5, -1, 2]], kick: "x...x...x...x...", snare: "....x.......x.x.", hat: "x.x.x.x.x.x.x.x.", bass: "0.c.0.c.0.c.0.c.", stab: "................", lead: "square", arp: true,
    tune: ["3.3.3.1.5...3...", "6.6.5.3.4...3...", "5.5.5.3.a...5...", "7.6.5.4.5.......", "a.a.g.a.c...a...", "6.6.a.6.d...c...", "c.a.5.3.5...a...", "b.a.g.b.d......."],
  },
  lazy: {
    beat: 84, swing: 0.2, root: 56, scale: "major", chords: [[0, 4, 7, 11], [5, 9, 12, 16], [4, 7, 11, 14], [-3, 0, 4, 7]], kick: "x......x..x.....", snare: "....x.......x...", hat: "x.xxx.x.x.xxx.x.", bass: "0.....7...0.....", stab: "x...............", pad: true, lead: "bell",
    tune: ["......5...3.....", "....6...5.......", "..7...5...3.....", "5...............", "......a...7.....", "..6...a...c.....", "b.....7...5.....", "a..............."],
  },
  party: {
    beat: 126, swing: 0.04, root: 53, scale: "dorian", chords: [[0, 3, 7, 10], [0, 3, 7, 10], [-2, 2, 5, 9], [5, 9, 12, 15]], kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...xx", bass: "..00..0...00..c.", stab: "..x..x....x..x..", pad: true, lead: "square",
    tune: ["1...3.5...4.3...", "1...3.5.6.5.....", "7...5.4...3.2...", "4...6.a...c.....", "a.a...7.5.....3.", "a.a...7.5.6.....", "g.g...5.4.....2.", "4.6.a.c.d......."],
  },
  boss: {
    beat: 152, swing: 0, root: 50, scale: "harmonic", chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-1, 2, 5]], kick: "x..x..x.x..x..x.", snare: "....x.......x..x", hat: "xxxxxxxxxxxxxxxx", bass: "00.000.000.000.3", stab: "x..x..x.........", lead: "square", arp: true,
    tune: ["1.1.5.1.4.3.2.1.", "1.1.5.1.6.5.4.3.", "6.6.a.6.5.4.3.4.", "7.7.b.7.d.b.7.5.", "a...5...a.b.c...", "c.b.a.7.a.....5.", "6...a...c.d.c.a.", "g.b.d.g.f.d.b.7."],
  },
};
export const NAMES = [["auto", "by itself"], ["bouncy", "bouncy"], ["sneaky", "sneaky"], ["chip", "chip"], ["lazy", "lazy"], ["party", "party"], ["off", "off"]];

let desk = null, filter = null, echo = null, song = null, name = "", step = 0, next = 0, timer = 0, loud = 0.5, hushed = false, heat = 0, wanted = 1, rate = 1, startedAt = 0, stepsAtStart = 0;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

const setUp = (out) => {
  const { ctx, end } = out;
  desk = ctx.createGain();
  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 16000;
  desk.gain.value = hushed ? 0 : loud;
  const delay = ctx.createDelay(1), back = ctx.createGain(), wet = ctx.createGain();
  delay.delayTime.value = 0.28;
  back.gain.value = 0.3;
  wet.gain.value = 0.35;
  echo = ctx.createGain();
  echo.connect(desk);
  echo.connect(delay);
  delay.connect(back).connect(delay);
  delay.connect(wet).connect(desk);
  desk.connect(filter).connect(end);
};
const play = (ctx, at, { type = "triangle", note, long = 0.2, strong = 0.1, cut = 3000, to = desk, attack = 0.005, slide = 0, off = 0 }) => {
  const osc = ctx.createOscillator(), low = ctx.createBiquadFilter(), gain = ctx.createGain(), f = hz(note);
  osc.type = type;
  osc.detune.value = off;
  osc.frequency.setValueAtTime(f * 2 ** (slide / 12), at);
  if (slide) osc.frequency.exponentialRampToValueAtTime(f, at + 0.05);
  low.type = "lowpass";
  low.frequency.setValueAtTime(cut, at);
  low.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), at + long);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(strong, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  osc.connect(low).connect(gain).connect(to);
  osc.start(at);
  osc.stop(at + long + 0.02);
};
const drum = ({ ctx, hiss }, at, type, frequency, strong, long, q = 0.8) => {
  const source = ctx.createBufferSource(), shape = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = hiss;
  shape.type = type;
  shape.frequency.value = frequency;
  shape.Q.value = q;
  gain.gain.setValueAtTime(strong, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
  source.connect(shape).connect(gain).connect(desk);
  source.start(at, Math.random());
  source.stop(at + long + 0.02);
};
const kick = (ctx, at, strong) => {
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.frequency.setValueAtTime(150, at);
  osc.frequency.exponentialRampToValueAtTime(44, at + 0.13);
  gain.gain.setValueAtTime(strong, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
  osc.connect(gain).connect(desk);
  osc.start(at);
  osc.stop(at + 0.26);
};
const LEADS = {
  bell: (ctx, at, note, long) => { play(ctx, at, { type: "sine", note: note + 12, long: long * 2.4, strong: 0.1, cut: 6000, to: echo }); play(ctx, at, { type: "sine", note: note + 31, long: long * 0.7, strong: 0.025, cut: 9000, to: echo }); },
  pluck: (ctx, at, note, long) => { play(ctx, at, { type: "triangle", note: note + 12, long: long * 1.3, strong: 0.13, cut: 4200, to: echo }); play(ctx, at, { type: "square", note, long: long * 0.5, strong: 0.02, cut: 1800, to: echo }); },
  square: (ctx, at, note, long) => { play(ctx, at, { type: "square", note: note + 12, long: long * 1.4, strong: 0.036, cut: 5200, to: echo, slide: -0.4 }); play(ctx, at, { type: "square", note: note + 12, long: long * 1.4, strong: 0.02, cut: 4200, to: echo, off: 9 }); },
};
const pitch = (letter, { root, scale }) => {
  const degree = "1234567".indexOf(letter), up = "abcdefg".indexOf(letter), down = "ABCDEFG".indexOf(letter), notes = SCALES[scale];
  return degree >= 0 ? root + notes[degree] : up >= 0 ? root + 12 + notes[up] : down >= 0 ? root - 12 + notes[down] : null;
};

const beatOn = () => {
  const out = bus();
  if (!out || !song) return;
  const { ctx } = out;
  if (next < ctx.currentTime - 0.3) next = ctx.currentTime + 0.05;
  while (next < ctx.currentTime + 0.16) {
    const i = step % 16, bar = Math.floor(step / 16), chord = song.chords[bar % 4], each = 60 / (song.beat * rate) / 4, at = next + (i % 2 ? each * song.swing : 0), h = heat;
    heat += (wanted - heat) * 0.12;
    if (h > 0.5 && song.kick[i] === "x") kick(ctx, at, 0.5);
    if (h > 0.5 && song.snare[i] === "x") { drum(out, at, "bandpass", 1900, 0.2, 0.13); play(ctx, at, { type: "triangle", note: 57, long: 0.09, strong: 0.13, cut: 1500 }); }
    if (h > 0.5 && song.hat[i] === "x" || h > 2.5 && i % 2 === 0) drum(out, at, "highpass", 8200, i % 4 === 2 ? 0.06 : 0.035, i % 4 === 2 ? 0.07 : 0.03);
    if (h > 2.5 && i % 4 === 2) drum(out, at, "bandpass", 5200, 0.05, 0.05, 2);
    const low = song.bass[i];
    if (low !== ".") play(ctx, at, { type: "sawtooth", note: song.root - 24 + chord[0] + parseInt(low, 36) + (chord[0] < -4 ? 12 : 0), long: each * 1.9, strong: 0.17, cut: 520 + h * 260 });
    if (song.stab[i] === "x") for (const tone of chord) play(ctx, at, { type: "triangle", note: song.root + tone, long: song.pad ? each * 6 : each * 1.5, strong: 0.045, cut: 2200 });
    if (song.pad && i === 0) for (const tone of chord) for (const off of [-7, 7]) play(ctx, at, { type: "sawtooth", note: song.root + tone, long: each * 16, strong: 0.017, cut: 900 + h * 350, attack: each * 3, off });
    if (song.arp && h > 0.5 && i % 2 === 0) play(ctx, at, { type: "square", note: song.root + 12 + chord[(step / 2) % chord.length], long: each * 1.1, strong: 0.013 + h * 0.004, cut: 3000, to: echo });
    // The tune joins once it goes well, and comes back now and then by itself.
    if (h > 1.4 || h > 0.5 && Math.floor(bar / 4) % 3 === 1) { const note = pitch(song.tune[bar % 8][i], song); if (note !== null) LEADS[song.lead](ctx, at, note, each * 1.6); }
    if (h > 2.6) { const note = pitch(song.tune[(bar + 4) % 8][i], song); if (note !== null) play(ctx, at, { type: "sine", note: note + 24, long: each, strong: 0.025, cut: 8000, to: echo }); }
    next += each;
    step += 1;
  }
};

export const start = (which) => {
  const out = bus();
  if (which === name && song) return;
  stop();
  if (!out || !SONGS[which]) return;
  if (!desk) setUp(out);
  Object.assign(filter.frequency, { value: 16000 });
  [song, name, step, next, heat] = [SONGS[which], which, 0, out.ctx.currentTime + 0.06, wanted];
  startedAt = next;
  stepsAtStart = 0;
  timer = setInterval(beatOn, 45);
};
export const stop = () => { clearInterval(timer); song = null; name = ""; };
export const playing = () => name;
// How much is going on, from 0 in the menu to 3 in a fever.
export const push = (level) => { wanted = level; };
export const pace = (value) => { if (Math.abs(value - rate) < 0.01) return; const out = bus(); if (out && song) { stepsAtStart = step; startedAt = next; } rate = value; };
export const muffle = (on) => { const out = bus(); if (out && filter) filter.frequency.setTargetAtTime(on ? 420 : 16000, out.ctx.currentTime, 0.12); };
export const setLoud = (value) => { loud = value; hush(hushed); };
export const hush = (value) => { hushed = value; const out = bus(); if (out && desk) desk.gain.setTargetAtTime(value ? 0 : loud, out.ctx.currentTime, 0.06); };
// Which beat it is right now, for everything that moves along. Null without music.
export const beat = () => { const out = bus(); if (!out || !song || hushed || loud === 0) return null; return stepsAtStart / 4 + Math.max(0, out.ctx.currentTime - startedAt) * (song.beat * rate) / 60; };
