// What the games sound like. Everything is made here, so there is nothing to download.
import { puff, tone } from "../suck/noise.js";
export { wake } from "../suck/noise.js";
export { coins, count, finish, lose, nope, tick } from "../whack/sounds.js";

const any = (low, high) => low + Math.random() * (high - low);
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (step) => 2 ** (STEPS[Math.min(STEPS.length - 1, Math.max(0, step))] / 12);

// A hand on something.
export const slap = (strength = 1) => {
  puff("bandpass", any(1300, 1800), 0.6 * strength, 0.07 + 0.04 * strength, { q: 0.6 });
  puff("highpass", 3500, 0.16 * strength, 0.02);
  tone("sine", 190, 55, 0.5 * strength, 0.12);
};
export const swish = () => puff("bandpass", 500, 0.1, 0.16, { q: 0.9, to: 2400, attack: 0.05 });
export const card = () => {
  puff("bandpass", any(2600, 3600), 0.14, 0.035, { q: 1.1 });
  puff("lowpass", 700, 0.1, 0.05, { when: 0.02 });
};
export const slide = () => puff("bandpass", 900, 0.16, 0.26, { q: 0.7, to: 3400, attack: 0.03 });
// Better and better.
export const good = (row = 0) => {
  const f = 523 * note(row);
  tone("triangle", f, f, 0.2, 0.16);
  tone("sine", f * 2, f * 2, 0.08, 0.22, 0.03);
};
export const oops = () => {
  tone("square", 170, 150, 0.06, 0.12);
  tone("square", 128, 112, 0.07, 0.24, 0.12);
};

// --- football ---
export const kick = (strength = 1) => {
  tone("sine", 230, 70, 0.34 * strength, 0.1);
  puff("lowpass", 1500, 0.28 * strength, 0.05);
};
export const bounce = (strength = 1) => {
  tone("sine", 140, 70, 0.2 * strength, 0.07);
  puff("lowpass", 700, 0.16 * strength, 0.05);
};
export const post = () => {
  for (const [f, v] of [[1240, 0.12], [2490, 0.07], [3310, 0.04]]) tone("triangle", f, f * 0.997, v, 0.45);
};
export const whistle = () => {
  for (const f of [2320, 2440]) tone("square", f, f, 0.018, 0.22);
  puff("highpass", 4200, 0.03, 0.2);
};
export const cheer = (strength = 1) => {
  puff("bandpass", 700, 0.34 * strength, 1.5, { q: 0.6, to: 1300, attack: 0.2 });
  puff("bandpass", 1700, 0.15 * strength, 1.2, { q: 0.8, to: 2300, attack: 0.3 });
};
export const paper = () => puff("highpass", any(2400, 3200), 0.06, 0.08, { to: 5600, attack: 0.012 });

// --- paper that swells ---
// `part` runs from 0 to 1, and it gets higher the closer it is.
export const blow = (part) => {
  puff("bandpass", 320 + 900 * part, 0.1 + 0.08 * part, 0.26, { q: 1.4, to: 520 + 1500 * part, attack: 0.09 });
  tone("sine", 170 + 420 * part, 190 + 480 * part, 0.06, 0.2);
};
export const creak = () => tone("sawtooth", any(420, 760), any(300, 900), 0.022, 0.13);
export const burst = () => {
  puff("highpass", 900, 0.8, 0.14);
  puff("lowpass", 2600, 0.75, 0.32, { to: 180 });
  tone("sine", 260, 38, 0.7, 0.3);
};

// --- the jar ---
export { squish } from "../suck/noise.js";
export const plop = (strength = 1) => {
  tone("sine", 250, 105, 0.17 * strength, 0.08);
  puff("lowpass", 800, 0.09 * strength, 0.05);
};
export const melt = (level = 0, row = 1) => {
  const f = 294 * note(Math.min(9, level + row - 1));
  tone("sine", f, f * 2.1, 0.22, 0.1);
  tone("triangle", f * 1.5, f * 1.5, 0.1, 0.24, 0.07);
  puff("bandpass", 1500, 0.07, 0.05);
};
export const stone = () => {
  puff("lowpass", 520, 0.3, 0.08);
  tone("triangle", 160, 95, 0.16, 0.1);
};

// --- flies ---
export const splat = () => {
  puff("lowpass", 1700, 0.5, 0.07, { to: 260 });
  puff("bandpass", 2600, 0.12, 0.05, { q: 2, when: 0.02 });
};
export const buzz = (high = 1) => {
  for (let i = 0; i < 3; i += 1) tone("sawtooth", 165 * high + i * 9, 150 * high - i * 7, 0.022, 0.16, i * 0.11);
};
export const sting = () => {
  tone("sawtooth", 900, 240, 0.09, 0.16);
  tone("square", 300, 120, 0.05, 0.24, 0.06);
};
