// Everything the game has to know about an animal before it is there: its movements, its habits, and which looks are allowed.
import { BACK, GLASSES, HATS, MADE_OF, NECK } from "../suck/looks.js";
import * as THREE from "../suck/lib/three.js";
import { BONES, layOut } from "./animal-shape.js";
import { Animal } from "./animal.js";
import { bake } from "./animal-moves.js";
import { ANIMALS, animalLook, CALLS, COATS, FEET, GAITS, HORNS, MANES, NOSES, PATTERNS, PUPILS, SHAPES, TAILS, WEAR } from "./animals.js";

// What they can be told to do, in the order it's listed.
export const DOING = [["idle", "stand"], ["sitting_idle", "sit"], ["lie", "lie down"], ["sleep", "sleep"], ["eat", "eat"], ["dance", "dance"], ["prance", "prance"], ["wiggle", "wiggle"], ["bounce", "bounce"], ["spin", "chase their tail"], ["robot", "robot"]];
export const TRICKS = [["wave", "wave"], ["beg", "beg"], ["bow", "bow"], ["shake", "shake"], ["scratch", "scratch"], ["stretch", "stretch"], ["howl", "howl"], ["pounce", "pounce"], ["kick", "kick"], ["punch_cross", "swipe"], ["backflip", "backflip"], ["sideflip", "side flip"], ["cartwheel", "roll over"], ["breakdance", "spin on their back"], ["handstand", "handstand"], ["laugh", "laugh"], ["death01", "play dead"]];
export const IDLING = [["idle", "stand"], ["sitting_idle", "sit"], ["lie", "lie down"], ["sleep", "sleep"], ["eat", "eat"], ["wiggle", "wiggle"], ["bounce", "bounce"]];
const HABITS = {
  bored: [["scratch", 0], ["shake", 0], ["sitting_idle", 5], ["stretch", 0], ["lie", 7], ["spin", 2.8], ["eat", 4], ["howl", 0], ["wiggle", 2.5], ["pounce", 0]], aimed: [["beg", 0], ["crouch_idle", 30], ["wiggle", 30], ["wave", 0]],
  cheers: [["bounce", 2.2], ["dance", 2.4], ["wave", 0], ["spin", 2.8], ["laugh", 0]], sore: [["shake", 0], ["kick", 0], ["hit_head", 0], ["scratch", 0]],
};

// A look can come from anyone, so only known things with sensible values get in.
const LISTS = { feet: FEET, nose: NOSES, tailKind: TAILS, horns: HORNS, mane: MANES, coat: COATS, pattern: PATTERNS, pupil: PUPILS, jumperPattern: WEAR, hat: HATS, glasses: GLASSES, neck: NECK, back: BACK, madeOf: MADE_OF, gait: GAITS, call: CALLS, idle: IDLING.map(([name]) => name) };
export const cleanAnimal = (given) => {
  const base = ANIMALS[given?.base] ? given.base : "dog", look = animalLook(base);
  if (!given || typeof given !== "object") return look;
  const within = (value, low, high) => Math.min(high, Math.max(low, value));
  for (const [key, usual] of Object.entries(look)) {
    const value = given[key];
    if (value === undefined || key === "kind" || key === "base") continue;
    if (key === "shape") { for (const [name, , , low, high] of SHAPES) if (Number.isFinite(value?.[name])) look.shape[name] = within(value[name], low, high); }
    else if (key === "name") look.name = String(value).slice(0, 24);
    else if (key === "stand") look.stand = value === 2 ? 2 : 4;
    else if (key === "size") { if (Number.isFinite(value)) look.size = within(value, 0.2, 4); }
    else if (LISTS[key]) { if (LISTS[key].includes(value)) look[key] = value; }
    else if (typeof usual === "boolean") look[key] = Boolean(value);
    else if (typeof usual === "number") { if (Number.isFinite(value)) look[key] = within(value, key === "mood" ? -1 : 0, 1); }
    else if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) look[key] = value;
  }
  return look;
};

// Movements can be made from the numbers alone, long before the skin is ready.
export const movesFor = (look) => {
  const { at, D, L, W, R, s, frontToe } = layOut(look);
  return bake({ made: { joints: Float32Array.from(BONES.flatMap((name) => at[name] ?? [0, 0, 0])), limbs: { D, W, L, R, t: s.legThick }, frontToe, ballToe: at.ball_l }, look });
};
export const animalKit = (look, { quality, eye } = {}) => ({ Form: Animal, moves: movesFor(look), quality, eye, clean: cleanAnimal, habits: HABITS, doing: DOING, tricks: TRICKS });

export const any = (list) => list[Math.floor(Math.random() * list.length)];
const { randFloatSpread, clamp } = THREE.MathUtils;
const PAINT = ["#f4f0e7", "#1a1513", "#7a4420", "#c98f4a", "#8d8272", "#c2551b", "#e58ab8", "#7db7e8", "#8fc43a", "#e8c02c", "#7b3fd0", "#19a7a0", "#c23b22", "#2f4a6a"];
// Numbers that don't depend on how big somebody is.
export const PLAIN = new Set(["earPlace", "earOut", "earBack", "earTurn", "earFold", "earPoint", "earCup", "earFur", "eyeSide", "eyeHigh", "tailUp", "tailCurl", "tailFur", "snoutWide", "jaw", "nose", "headWide", "headTilt", "brow", "cheeks", "belly", "muscle", "slope", "arch", "hump", "upright", "neckUp", "neckCurve", "apart", "cannon", "hock", "pillar", "claws", "teeth"]);
// Takes some parts from another animal, made as big as this one.
export const borrow = (shape, other, groups) => {
  const next = { ...shape };
  for (const [name, , where, low, high] of SHAPES) if (groups.includes(where)) next[name] = clamp(PLAIN.has(name) ? other[name] : other[name] * (["ears", "snout", "eyes", "head", "horns and more"].includes(where) ? shape.head / other.head : shape.long / other.long), low, high);
  return next;
};
// A new animal: one of the real ones with everything nudged, and now and then something nobody has seen before.
export const randomAnimal = (wild = Math.random() < 0.4) => {
  const names = Object.keys(ANIMALS), base = any(names), look = animalLook(base), { shape } = look;
  for (const [name, , , low, high] of SHAPES) if (shape[name] && !["upright", "earPlace"].includes(name)) shape[name] = clamp(shape[name] * (1 + randFloatSpread(wild ? 0.8 : 0.24)), low, high);
  if (!wild) return look;
  const other = animalLook(any(names.filter((name) => (ANIMALS[name].stand ?? 4) === look.stand)));
  Object.assign(shape, borrow(shape, other.shape, ["ears", "tail", "snout", "eyes"].filter(() => Math.random() < 0.5)));
  Object.assign(look, { tailKind: other.tailKind, coat: any(["fur", "fur", "fur", "wool", look.coat]), furLong: Math.random() ** 1.5, pattern: any(PATTERNS), patternSize: Math.random(), patternMuch: 0.6 + Math.random() * 0.4, main: any(PAINT), under: any(PAINT), second: any(PAINT), points: any(PAINT), tip: any(PAINT), hair: any(PAINT), eyeColour: any(PAINT), socks: Math.random() < 0.4 ? Math.random() : 0, mane: any(["none", "none", "mohawk", "lion", "horse"]), horns: any(HORNS), pupil: any(PUPILS) });
  shape.horn = look.horns === "none" || look.horns === "comb" ? 0 : shape.head * (1 + Math.random() * 3);
  return look;
};
