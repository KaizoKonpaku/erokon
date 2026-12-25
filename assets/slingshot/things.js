// Things that can be somebody: a barrel, a sofa, a banana, or any model you bring. Give them a face, arms and legs and off they go.
import { BACK, GLASSES, HATS, MADE_OF, NECK } from "../suck/looks.js";

// Where the real ones come from. high is how tall they are here, only keeps some of what's in a file.
export const REAL = {
  barrel: { file: "Barrel_01", high: 0.88 }, cask: { file: "wine_barrel_01", high: 0.86 }, chest: { file: "wooden_crate_01", high: 0.5 }, box: { file: "cardboard_box_01", high: 0.6 },
  armchair: { file: "ArmChair_01", high: 1.02 }, sofa: { file: "Sofa_01", high: 0.84 }, chair: { file: "plastic_monobloc_chair_01", high: 0.9 }, bench: { file: "painted_wooden_bench", high: 0.86 }, planter: { file: "planter_box_01", high: 0.5 },
  player: { file: "portable_cassette_player", high: 0.86, only: (x) => x < 0.03 }, tape: { file: "portable_cassette_player", high: 0.56, only: (x) => x > 0.03 },
  hydrant: { file: "fire_hydrant", high: 0.95, only: (x) => x < 0 }, lamp: { file: "street_lamp_01", high: 2 }, sign: { file: "WetFloorSign_01", high: 0.86 },
  football: { file: "football", high: 0.66, only: (x) => x > 0 }, flat: { file: "football", high: 0.62, only: (x) => x < 0 }, baseball: { file: "baseball_01", high: 0.6 }, rugby: { file: "american_football", high: 0.95, lean: 90 },
  boulder: { file: "namaqualand_boulder_03", high: 0.8, wide: 0.72 }, rock: { file: "namaqualand_boulder_05", high: 0.52 }, palm: { file: "quiver_tree_02", high: 1.6 }, tree: { file: "tree-far", high: 1.75 },
};

const face = (eyeHigh, eyeApart, eyeSize, mouthHigh, mouthWide) => ({ eyeHigh, eyeApart, eyeSize, mouthHigh, mouthWide });
// [what it's called, where it's listed, what makes it different from the rest]
export const THINGS = {
  barrel: ["oil drum", "around the house", { ...face(0.7, 0.42, 0.42, 0.42, 0.5), call: "clang" }],
  cask: ["barrel", "around the house", { ...face(0.68, 0.38, 0.4, 0.42, 0.45), eyes: "round", brows: "thick", mouth: "teeth", gait: "waddle", call: "knock", legColour: "#5b3a22", armColour: "#5b3a22", shoes: "boots" }],
  chest: ["wooden chest", "around the house", { ...face(0.8, 0.3, 0.42, 0.32, 0.4), mouth: "teeth", gait: "hop", legs: 0.18, call: "creak" }],
  box: ["cardboard box", "around the house", { ...face(0.66, 0.4, 0.42, 0.34, 0.42), eyes: "dots", call: "knock", cheeks: 0.7 }],
  armchair: ["armchair", "around the house", { ...face(0.76, 0.3, 0.34, 0.58, 0.28), eyes: "round", lids: 0.55, brows: "thick", mouth: "moustache", call: "creak", legs: 0.2, arms: 0.35, armHigh: 0.55 }],
  sofa: ["sofa", "around the house", { ...face(0.7, 0.22, 0.36, 0.52, 0.22), eyes: "round", lids: 0.7, gait: "waddle", legs: 0.18, arms: 0.35, armHigh: 0.55, call: "creak" }],
  chair: ["plastic chair", "around the house", { ...face(0.86, 0.34, 0.36, 0.68, 0.32), call: "squeak", legs: 0.25, arms: 0.45, armHigh: 0.66 }],
  bench: ["bench", "around the house", { ...face(0.88, 0.24, 0.3, 0.66, 0.26), eyes: "round", brows: "angry", call: "creak", legs: 0.2, armHigh: 0.8 }],
  planter: ["planter", "around the house", { ...face(0.72, 0.24, 0.42, 0.34, 0.3), eyes: "round", call: "knock", legs: 0.25 }],
  player: ["tape player", "around the house", { ...face(0.64, 0.34, 0.42, 0.22, 0.4), glasses: "none", mouth: "open", hat: "headphones", hatColour: "#e8a90c", idle: "dance", call: "beep" }],
  tape: ["cassette", "around the house", { ...face(0.52, 0.42, 0.34, 0.2, 0.36), eyes: "googly", call: "beep", gait: "waddle" }],
  telly: ["old telly", "around the house", { ...face(0.41, 0.28, 0.42, 0.24, 0.34), faceSide: -0.2, eyes: "dots", mouth: "smile", mouthColour: "#101418", call: "beep", legs: 0.3 }],
  mug: ["mug", "around the house", { ...face(0.62, 0.36, 0.4, 0.38, 0.4), eyes: "dots", cheeks: 0.8, call: "ding" }],
  pillow: ["pillow", "around the house", { ...face(0.6, 0.34, 0.4, 0.4, 0.34), eyes: "round", lids: 0.85, call: "pop", soft: 0.8, bendy: 0.7, gait: "waddle" }],
  hydrant: ["fire hydrant", "outside", { ...face(0.72, 0.34, 0.42, 0.42, 0.4), brows: "angry", call: "clang", armHigh: 0.55 }],
  lamp: ["street lamp", "outside", { ...face(0.875, 0.42, 0.4, 0.8, 0.4), eyes: "round", lids: 0.4, legs: 0.2, arms: 0.55, armHigh: 0.7, call: "clang", bendy: 0.6, hat: "none" }],
  sign: ["wet floor sign", "outside", { ...face(0.8, 0.36, 0.42, 0.42, 0.36), brows: "sad", mouth: "open", call: "squeak", gait: "waddle" }],
  cone: ["traffic cone", "outside", { ...face(0.6, 0.27, 0.36, 0.36, 0.3), eyes: "googly", gait: "hop", call: "honk" }],
  boulder: ["boulder", "outside", { ...face(0.66, 0.3, 0.42, 0.36, 0.36), eyes: "round", lids: 0.5, brows: "thick", mouth: "teeth", gait: "heavy", call: "rumble", armThick: 0.7, legThick: 0.7, legColour: "#7a5a3c", armColour: "#7a5a3c", gloves: "hands", shoes: "feet" }],
  rock: ["flat rock", "outside", { ...face(0.66, 0.2, 0.44, 0.36, 0.22), eyes: "round", lids: 0.7, gait: "hop", legs: 0, arms: 0, call: "rumble" }],
  palm: ["palm tree", "outside", { ...face(0.43, 0.12, 0.28, 0.32, 0.13), legs: 0.18, armHigh: 0.4, bendy: 0.8, legColour: "#8a7f70", armColour: "#8a7f70", call: "creak" }],
  tree: ["tree", "outside", { ...face(0.66, 0.15, 0.24, 0.52, 0.17), eyes: "round", brows: "thick", mouth: "open", legs: 0.16, armHigh: 0.36, bendy: 0.6, legColour: "#6b5a45", armColour: "#6b5a45", gloves: "hands", shoes: "feet", call: "creak" }],
  cactus: ["cactus", "outside", { ...face(0.72, 0.17, 0.36, 0.56, 0.17), arms: 0, legs: 0.25, hat: "fedora", hatColour: "#8a5a2c", mouth: "moustache", call: "squeak", shoes: "boots" }],
  mushroom: ["mushroom", "outside", { ...face(0.42, 0.17, 0.34, 0.22, 0.16), eyes: "dots", cheeks: 0.8, legs: 0.15, arms: 0.3, armHigh: 0.36, call: "pop", soft: 0.5 }],
  pumpkin: ["pumpkin", "outside", { ...face(0.56, 0.36, 0.42, 0.3, 0.5), brows: "angry", mouth: "teeth", call: "cackle", armHigh: 0.45 }],
  cloud: ["cloud", "outside", { ...face(0.5, 0.2, 0.36, 0.3, 0.2), eyes: "dots", cheeks: 0.7, legs: 0, arms: 0, gait: "float", call: "pop", soft: 0.9 }],
  football: ["football", "to play with", { ...face(0.62, 0.4, 0.44, 0.36, 0.46), call: "boing", soft: 0.5 }],
  flat: ["flat football", "to play with", { ...face(0.62, 0.36, 0.42, 0.36, 0.4), eyes: "round", lids: 0.8, brows: "sad", mood: -0.6, call: "squeak", soft: 0.7 }],
  baseball: ["baseball", "to play with", { ...face(0.6, 0.4, 0.44, 0.36, 0.44), legs: 0, arms: 0, gait: "roll", call: "boing", soft: 0.3 }],
  rugby: ["rugby ball", "to play with", { ...face(0.64, 0.42, 0.42, 0.42, 0.5), brows: "thick", mouth: "teeth", call: "boing" }],
  dice: ["dice", "to play with", { ...face(0.64, 0.42, 0.44, 0.34, 0.44), gait: "hop", call: "knock" }],
  duck: ["rubber duck", "to play with", { ...face(0.86, 0.36, 0.36, 0.3, 0.3), eyes: "dots", mouth: "none", arms: 0, legs: 0.2, legColour: "#ff8a1c", shoes: "feet", gait: "waddle", call: "quack" }],
  bomb: ["bomb", "to play with", { ...face(0.44, 0.4, 0.44, 0.24, 0.46), brows: "angry", call: "fizz", legColour: "#e8a90c", armColour: "#e8a90c", shoeColour: "#c23b22" }],
  pencil: ["pencil", "to play with", { ...face(0.62, 0.42, 0.42, 0.48, 0.5), glasses: "round", bendy: 0.7, call: "squeak" }],
  present: ["present", "to play with", { ...face(0.5, 0.34, 0.4, 0.24, 0.36), eyes: "dots", cheeks: 0.6, call: "ding" }],
  star: ["star", "to play with", { ...face(0.58, 0.22, 0.4, 0.42, 0.24), eyes: "dots", cheeks: 0.6, arms: 0.3, armHigh: 0.58, legs: 0.2, call: "ding" }],
  heart: ["heart", "to play with", { ...face(0.64, 0.32, 0.42, 0.42, 0.34), eyes: "round", cheeks: 0.5, call: "ding", soft: 0.6 }],
  rocket: ["rocket", "to play with", { ...face(0.6, 0.32, 0.36, 0.44, 0.34), eyes: "round", legs: 0.22, call: "fizz" }],
  planet: ["planet", "to play with", { ...face(0.68, 0.2, 0.36, 0.42, 0.2), eyes: "round", lids: 0.4, legs: 0, arms: 0, gait: "float", call: "ding" }],
  snowman: ["snowman", "to play with", { ...face(0.88, 0.2, 0.2, 0.795, 0.2), eyes: "dots", nose: "carrot", mouth: "smile", hat: "top hat", hatColour: "#17171a", hatSize: 0.3, neck: "scarf", neckColour: "#c23b22", armThick: 0.15, armColour: "#5b3a22", gloves: "gloves", gloveColour: "#c23b22", armHigh: 0.6, legs: 0, gait: "hop", call: "ding" }],
  ghost: ["ghost", "to play with", { ...face(0.72, 0.34, 0.4, 0.52, 0.28), eyes: "dots", mouth: "open", legs: 0, arms: 0.2, armThick: 0.5, armColour: "#eef1ff", gloves: "hands", gait: "float", call: "howl", soft: 0.8 }],
  banana: ["banana", "food", { ...face(0.62, 0.42, 0.42, 0.44, 0.5), eyes: "round", lids: 0.3, bendy: 0.8, soft: 0.4, call: "squeak" }],
  donut: ["donut", "food", { ...face(0.82, 0.3, 0.36, 0.2, 0.36), eyes: "googly", mouth: "smile", call: "pop", soft: 0.5 }],
  burger: ["burger", "food", { ...face(0.78, 0.36, 0.44, 0.6, 0.4), eyes: "googly", mouth: "smile", mouthColour: "#5a2c10", call: "pop", soft: 0.6, gait: "waddle" }],
  egg: ["egg", "food", { ...face(0.6, 0.34, 0.4, 0.42, 0.34), eyes: "round", lids: 0.3, call: "cluck" }],
  icecream: ["ice cream", "food", { ...face(0.6, 0.36, 0.36, 0.46, 0.34), eyes: "dots", cheeks: 0.8, call: "ding", soft: 0.5, bendy: 0.6, armHigh: 0.34 }],
  cheese: ["cheese", "food", { ...face(0.5, 0.3, 0.36, 0.2, 0.3), eyes: "round", call: "squeak", gait: "waddle" }],
  toast: ["toast", "food", { ...face(0.6, 0.34, 0.4, 0.36, 0.4), eyes: "dots", cheeks: 0.6, call: "ding", bendy: 0.5 }],
  avocado: ["avocado", "food", { ...face(0.74, 0.24, 0.34, 0.6, 0.24), eyes: "dots", cheeks: 0.7, call: "pop" }],
};
export const KINDS_OF_THINGS = ["around the house", "outside", "to play with", "food"];

export const EYES = ["googly", "round", "dots", "one", "buttons", "none"], BROWS = ["none", "plain", "thick", "angry", "sad"], NOSES = ["none", "ball", "carrot"], MOUTHS = ["smile", "open", "teeth", "fangs", "tongue", "moustache", "none"];
export const HANDS = ["gloves", "hands", "boxing gloves", "none"], FEET = ["shoes", "boots", "feet", "none"], GAITS = ["walk", "waddle", "hop", "heavy", "roll", "float"];
export const CALLS = ["boing", "knock", "clang", "creak", "squeak", "pop", "beep", "ding", "honk", "rumble", "cackle", "fizz", "quack", "cluck", "howl", "meow", "moo", "roar"];
export const PATTERNS = ["plain", "stripes", "bars", "checks", "dots", "zigzag", "camo", "stars", "rainbow"];
export const BACKS = BACK.filter((name) => name !== "cape");
export const IDLES = [["idle", "stand"], ["sitting_idle", "sit"], ["lie", "lie down"], ["sleep", "sleep"], ["bounce", "bounce"], ["wiggle", "wiggle"], ["dance", "dance"], ["robot", "robot"]];

// [name, what the slider says, where it's listed, lowest, highest, normal]
export const DIALS = [
  ["wide", "width", "shape", 0.4, 2.2, 1], ["tall", "height", "shape", 0.4, 2.2, 1], ["deep", "depth", "shape", 0.4, 2.2, 1], ["taper", "wide at the top", "shape", -1, 1, 0], ["bulge", "belly", "shape", -1, 1, 0], ["square", "boxy", "shape", -1, 1, 0], ["twist", "twist", "shape", -1, 1, 0], ["lean", "bend", "shape", -1, 1, 0], ["melt", "melted", "shape", 0, 1, 0], ["lumps", "lumps", "shape", 0, 1, 0],
  ["bendy", "bendy", "feel", 0, 1, 0.35], ["soft", "wobbly", "feel", 0, 1, 0.2],
  ["eyeSize", "size", "eyes", 0, 1, 0.42], ["eyeHigh", "up and down", "eyes", 0.05, 1, 0.68], ["eyeApart", "apart", "eyes", 0, 1, 0.36], ["faceSide", "face left or right", "eyes", -1, 1, 0], ["lids", "sleepy", "eyes", 0, 1, 0],
  ["mouthHigh", "up and down", "mouth", 0.02, 0.98, 0.4], ["mouthWide", "width", "mouth", 0.08, 1, 0.42], ["cheeks", "red cheeks", "mouth", 0, 1, 0], ["noseSize", "nose size", "mouth", 0, 1, 0.4],
  ["arms", "length", "arms", 0, 1, 0.45], ["armThick", "how thick", "arms", 0, 1, 0.35], ["armHigh", "up and down", "arms", 0.1, 0.95, 0.52], ["handSize", "hands", "arms", 0, 1, 0.45],
  ["legs", "length", "legs", 0, 1, 0.32], ["legThick", "how thick", "legs", 0, 1, 0.35], ["legApart", "apart", "legs", 0.05, 1, 0.5], ["footSize", "feet", "legs", 0, 1, 0.45],
  ["hatSize", "size", "hat", 0, 1, 0.5],
  ["tintMuch", "how much colour", "colours", 0, 1, 0], ["patternSize", "size", "pattern", 0, 1, 0.45], ["patternMuch", "how strong", "pattern", 0, 1, 1],
  ["voice", "voice", "moves", 0, 1, 0.5], ["mood", "mood", "moves", -1, 1, 0.3],
];
export const freshThing = (name = "barrel") => {
  const own = THINGS[name]?.[2] ?? {};
  return {
    kind: "thing", thing: THINGS[name] || name === "own" ? name : "barrel", model: "", name: "", size: 1, ...Object.fromEntries(DIALS.map(([key, , , , , usual]) => [key, usual])),
    turn: 0, upright: 0, tint: "#e0457b", pattern: "plain", patternColour: "#f4f4ef", madeOf: "skin", madeColour: "#f0b429",
    eyes: "googly", eyeColour: "#3b7fc4", brows: "none", browColour: "#1c1c1e", nose: "none", noseColour: "#e0352b", mouth: "smile", mouthColour: "#1c1214", teethColour: "#fbf8ef",
    gloves: "gloves", armColour: "#1b1b1e", gloveColour: "#f7f7f4", shoes: "shoes", legColour: "#1b1b1e", shoeColour: "#c23b22", soleColour: "#f4f4ef",
    hat: "none", hatColour: "#2f6fd0", glasses: "none", glassesColour: "#1c1c1e", neck: "none", neckColour: "#c23b22", back: "none", backColour: "#2f6fd0",
    gait: "walk", idle: "idle", call: "boing", ...own,
  };
};

const LISTS = { pattern: PATTERNS, madeOf: MADE_OF, eyes: EYES, brows: BROWS, nose: NOSES, mouth: MOUTHS, gloves: HANDS, shoes: FEET, hat: HATS, glasses: GLASSES, neck: NECK, back: BACKS, gait: GAITS, idle: IDLES.map(([name]) => name), call: CALLS };
// A look can come from anyone, so only known things with sensible values get in.
export const cleanThing = (given) => {
  const own = given?.thing === "own" && /^[0-9a-f]{40}$/.test(given.model ?? ""), look = freshThing(own ? "own" : given?.thing);
  if (!given || typeof given !== "object") return look;
  const within = (value, low, high) => Math.min(high, Math.max(low, value));
  if (own) look.model = given.model;
  for (const [key, , , low, high] of DIALS) if (Number.isFinite(given[key])) look[key] = within(given[key], low, high);
  if (Number.isFinite(given.size)) look.size = within(given.size, 0.2, 4);
  if (Number.isFinite(given.turn)) look.turn = within(Math.round(given.turn), -180, 180);
  if ([0, 90, 180, 270].includes(given.upright)) look.upright = given.upright;
  if (typeof given.name === "string") look.name = given.name.slice(0, 24);
  for (const [key, list] of Object.entries(LISTS)) if (list.includes(given[key])) look[key] = given[key];
  for (const key of Object.keys(look)) if ((key === "tint" || key.endsWith("Colour")) && /^#[0-9a-f]{6}$/i.test(given[key] ?? "")) look[key] = given[key];
  return look;
};

export const any = (list) => list[Math.floor(Math.random() * list.length)];
export const PAINTS = ["#f4f4ef", "#1c1c1e", "#c23b22", "#ff7a1a", "#e8a90c", "#ffd93b", "#35b06a", "#19a7a0", "#2f6fd0", "#7b3fd0", "#e0457b", "#8a5a2c"];
// Somebody new: one of the things as it is, or with everything mixed up.
export const randomThing = (wild = Math.random() < 0.45) => {
  const look = freshThing(any(Object.keys(THINGS))), around = (key, much) => { const [, , , low, high] = DIALS.find(([name]) => name === key); look[key] = Math.min(high, Math.max(low, look[key] + (Math.random() - 0.5) * much)); };
  for (const [key, much] of [["wide", 0.25], ["tall", 0.25], ["eyeSize", 0.2], ["legs", 0.12], ["arms", 0.2], ["footSize", 0.3], ["handSize", 0.3], ["voice", 0.7]]) if (!(["legs", "arms"].includes(key) && !look[key])) around(key, much);
  Object.assign(look, { shoeColour: any(PAINTS), eyeColour: any(PAINTS.slice(2)) });
  if (!wild) return look;
  Object.assign(look, { eyes: any(EYES.slice(0, 5)), brows: any(BROWS), mouth: any(MOUTHS.slice(0, 6)), nose: any(["none", "none", "ball", "carrot"]), hat: any(HATS), glasses: Math.random() < 0.3 ? any(GLASSES) : "none", neck: Math.random() < 0.3 ? any(NECK) : "none", back: Math.random() < 0.2 ? any(BACKS) : "none", gait: any(["walk", "walk", "waddle", "hop"]), tint: any(PAINTS), tintMuch: Math.random() < 0.5 ? 0.4 + Math.random() * 0.6 : 0, pattern: Math.random() < 0.4 ? any(PATTERNS) : "plain", patternColour: any(PAINTS), legs: 0.15 + Math.random() * 0.5, arms: 0.2 + Math.random() * 0.5, cheeks: Math.random() < 0.4 ? 0.7 : 0 });
  if (look.eyes === "one") look.glasses = "none";
  for (const key of ["hatColour", "glassesColour", "neckColour", "backColour", "gloveColour", "legColour", "armColour"]) look[key] = any(PAINTS);
  for (const key of ["taper", "bulge", "square", "twist", "lean"]) if (Math.random() < 0.35) look[key] = (Math.random() - 0.5) * 1.5;
  if (Math.random() < 0.12) Object.assign(look, { madeOf: any(MADE_OF.slice(1)), madeColour: any(PAINTS) });
  return look;
};
