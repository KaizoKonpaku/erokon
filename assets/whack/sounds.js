// What whack sounds like. Everything is made here, so there is nothing to download.
import { keep, puff, tone } from "../suck/noise.js";
import * as music from "./music.js";
import { mute as muteAll } from "../suck/noise.js";
export { boom, ding, isMuted, setLoud, wake } from "../suck/noise.js";
export const mute = (value) => { muteAll(value); music.hush(value); };

const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (step) => 2 ** (STEPS[Math.min(STEPS.length - 1, Math.max(0, step))] / 12);
const any = (low, high) => low + Math.random() * (high - low);

// Wood on somebody's hat. It climbs with every hit in a row.
export const bonk = (row = 0) => {
  const f = 330 * note(Math.floor(row / 2));
  tone("sine", f * 1.5, f * 0.8, 0.42, 0.13);
  tone("triangle", f * 3.1, f * 2.2, 0.1, 0.07);
  tone("sine", 120, 48, 0.45, 0.12);
  puff("bandpass", 1900, 0.32, 0.035, { q: 0.8 });
};
export const squeak = (voice = 0.5) => { const f = 620 + voice * 720; tone("sine", f, f * 1.9, 0.12, 0.07, 0.03); tone("sine", f * 1.9, f * 0.9, 0.1, 0.13, 0.1); };
export const clang = () => { for (const [f, v] of [[523, 0.16], [1187, 0.13], [1973, 0.08], [2871, 0.05]]) tone("triangle", f, f * 0.995, v, 0.42); tone("sine", 160, 60, 0.35, 0.1); puff("highpass", 3200, 0.2, 0.03); };
export const tock = () => { puff("bandpass", any(2300, 3000), 0.3, 0.03, { q: 1.2 }); tone("sine", 210, 90, 0.28, 0.07); tone("square", 640, 420, 0.03, 0.03); };
export const wrong = () => { tone("triangle", 190, 120, 0.2, 0.16); };
// What a key sounds like when nobody is under it.
let clicks = "soft";
export const setClick = (name) => { clicks = name; };
const CLICKS = {
  soft: () => { puff("bandpass", any(3200, 4200), 0.12, 0.018, { q: 1.4 }); tone("sine", 260, 170, 0.05, 0.03); },
  clicky: () => { puff("highpass", any(4600, 5600), 0.22, 0.012); tone("square", 2100, 1500, 0.03, 0.012); puff("bandpass", 2600, 0.12, 0.014, { when: 0.035 }); },
  deep: () => { tone("sine", any(150, 175), 82, 0.3, 0.055); puff("lowpass", 900, 0.22, 0.035); },
  old: () => { puff("bandpass", any(1700, 2100), 0.34, 0.022, { q: 2 }); tone("triangle", 1240, 900, 0.05, 0.05); puff("highpass", 3600, 0.1, 0.02, { when: 0.05 }); },
  bubble: () => { const f = any(300, 520); tone("sine", f, f * 2.4, 0.16, 0.06); },
  piano: (at = 0.5) => { const f = 262 * note(Math.round(at * 10)); tone("triangle", f, f * 0.998, 0.16, 0.5); tone("sine", f * 2, f * 1.99, 0.05, 0.3); },
};
export const tap = (at) => CLICKS[clicks](at);
export const pop = (voice = 0.5) => { const f = 210 + voice * 190; tone("sine", f, f * 2.5, 0.13, 0.085); puff("bandpass", 1300, 0.05, 0.04); };
export const giggle = (voice = 0.5) => { const f = 480 + voice * 420; for (let i = 0; i < 3; i += 1) tone("triangle", f * (1.25 - i * 0.12), f * (0.95 - i * 0.1), 0.085, 0.075, i * 0.085); };
export const coins = () => { for (let i = 0; i < 4; i += 1) { const f = 1320 * note(i); tone("sine", f, f, 0.1, 0.32, i * 0.05); tone("sine", f * 2.01, f * 2, 0.035, 0.22, i * 0.05); } };
export const freeze = () => { for (let i = 0; i < 7; i += 1) { const f = 3100 / note(i); tone("sine", f, f * 0.99, 0.055, 0.5, i * 0.045); } puff("highpass", 5200, 0.1, 0.8, { to: 1800, attack: 0.1 }); };
export const level = (step) => { for (const [i, k] of [0, 2, 4].entries()) tone("square", 392 * note(step + k), 392 * note(step + k), 0.035, 0.12, i * 0.06); };
export const tick = (last = false) => tone("sine", last ? 1320 : 880, last ? 1300 : 860, 0.12, 0.06);
export const count = (go = false) => { const f = go ? 784 : 392; tone("triangle", f, f, 0.22, go ? 0.5 : 0.16); tone("sine", f * 2, f * 2, 0.08, go ? 0.45 : 0.13); };
export const lose = () => { tone("sawtooth", 300, 90, 0.09, 0.4); tone("sine", 220, 70, 0.25, 0.35); };
export const finish = () => { for (const [i, k] of [0, 3, 5, 8].entries()) { tone("triangle", 262 * note(k), 262 * note(k), 0.2, i === 3 ? 0.9 : 0.16, i * 0.13); tone("sine", 524 * note(k), 524 * note(k), 0.07, i === 3 ? 0.9 : 0.16, i * 0.13); } };
export const fizz = (on) => keep("fizz", on ? 0.05 : 0);

// ---- what each tool sounds like on top of a bonk
export const TOOLS = {
  mallet: () => {},
  toy: () => { tone("sine", 1500, 2500, 0.16, 0.06); tone("sine", 2300, 1300, 0.12, 0.09, 0.06); },
  pan: () => { for (const [f, v] of [[410, 0.2], [987, 0.13], [1630, 0.08]]) tone("triangle", f, f * 0.996, v, 0.75); },
  fish: () => { puff("lowpass", 1500, 0.5, 0.07, { to: 300 }); puff("bandpass", 700, 0.25, 0.1, { q: 3, to: 260, when: 0.02 }); },
  bat: () => { puff("bandpass", 1500, 0.55, 0.03, { q: 2 }); tone("triangle", 820, 500, 0.2, 0.05); },
  paw: () => { puff("lowpass", 700, 0.4, 0.09); if (Math.random() < 0.3) tone("sawtooth", 620, 430, 0.03, 0.22, 0.05); },
  bread: () => { puff("bandpass", 1100, 0.4, 0.04, { q: 0.7 }); for (let i = 0; i < 3; i += 1) puff("highpass", any(2500, 4000), 0.12, 0.012, { when: 0.02 + i * 0.022 }); },
  light: () => { tone("sawtooth", 190, 95, 0.16, 0.22); tone("square", 1900, 300, 0.05, 0.12); puff("highpass", 4200, 0.16, 0.1, { to: 1500 }); },
  weight: () => { tone("sine", 85, 34, 0.7, 0.28); puff("lowpass", 420, 0.5, 0.18); tone("triangle", 330, 322, 0.09, 0.5); },
};
export const deflate = () => { puff("bandpass", 900, 0.22, 0.95, { q: 5, to: 2400, attack: 0.03 }); for (let i = 0; i < 7; i += 1) tone("sawtooth", 210 + (i % 2) * 90 + i * 22, 180 + i * 26, 0.05, 0.11, i * 0.12); };
export const launch = () => { puff("bandpass", 380, 0.3, 0.5, { q: 1.2, to: 3200, attack: 0.02 }); tone("sine", 320, 1700, 0.13, 0.5); };
export const twinkle = () => { for (let i = 0; i < 3; i += 1) tone("sine", 2093 * note(i), 2093 * note(i), 0.06, 0.35, i * 0.06); };
export const spin = () => { for (let i = 0; i < 4; i += 1) puff("bandpass", 700 + i * 220, 0.09, 0.09, { q: 2, to: 1500, when: i * 0.08, attack: 0.03 }); };
export const zap = () => { for (let i = 0; i < 5; i += 1) puff("highpass", any(1800, 4200), 0.24, 0.03, { when: i * 0.035 }); tone("sawtooth", 1500, 90, 0.16, 0.3); };
export const grow = () => { tone("triangle", 130, 520, 0.24, 0.4); tone("square", 131, 524, 0.03, 0.4); };
export const shrink = () => tone("triangle", 480, 140, 0.16, 0.3);
export const extra = () => { for (const [i, k] of [0, 3, 5].entries()) tone("triangle", 660 * note(k), 660 * note(k), 0.13, 0.22, i * 0.07); };
export const fever = () => { for (let i = 0; i < 8; i += 1) tone("square", 330 * note(i), 330 * note(i), 0.04, 0.1, i * 0.045); puff("bandpass", 500, 0.25, 0.6, { to: 5000, attack: 0.4 }); };
export const badge = () => { for (const [i, k] of [2, 5, 7, 10].entries()) { const f = 523 * note(k); tone("triangle", f, f, 0.12, i === 3 ? 0.6 : 0.12, i * 0.08); } };
export const star = (n = 0) => { const f = 523 * note(n * 2 + 1); tone("triangle", f, f, 0.24, 0.5); tone("sine", f * 2, f * 2, 0.1, 0.4); puff("highpass", 5000, 0.12, 0.15); };
export const roar = () => { tone("sawtooth", 130, 58, 0.34, 1.1); tone("sawtooth", 137, 52, 0.28, 1.2); puff("lowpass", 700, 0.5, 1.1, { to: 160, attack: 0.12 }); };
export const slam = () => { tone("sine", 105, 26, 0.95, 0.5); puff("lowpass", 1300, 0.7, 0.35, { to: 120 }); for (let i = 0; i < 6; i += 1) puff("bandpass", any(2200, 4200), 0.12, 0.02, { when: 0.05 + i * 0.035 }); };
export const yelp = () => { tone("sawtooth", 300, 620, 0.12, 0.12); tone("sine", 620, 260, 0.24, 0.3, 0.1); };
export const rumbling = (seconds = 1) => puff("lowpass", 110, 0.75, seconds, { to: 60, attack: seconds * 0.6 });
export const sing = (at, long = 0.4) => { const f = 262 * note(Math.round(at * 10)); tone("triangle", f, f, 0.24, long); tone("sine", f * 2, f * 2, 0.08, long * 0.8); };
export const nope = () => { tone("square", 160, 150, 0.06, 0.12); tone("square", 130, 118, 0.06, 0.2, 0.13); };
export const swish = () => puff("bandpass", 420, 0.12, 0.34, { q: 0.8, to: 2200, attack: 0.12 });
export const crowd = () => { for (let i = 0; i < 9; i += 1) giggle(Math.random()); };
