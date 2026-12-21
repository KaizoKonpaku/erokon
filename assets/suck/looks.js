// Everything a person can be, wear and do.
// Each outfit: [file, name, has a shirt that can be coloured, where a picture goes on the front].
export const OUTFITS = [
  ["male_casualsuit06", "t-shirt and jeans", true, [0.532, 0.155, 0]],
  ["male_casualsuit04", "striped tee and jeans", true, [0.558, 0.166, 0]],
  ["male_casualsuit02", "long sleeves and jeans", true, [0.56, 0.17, 0]],
  ["female_casualsuit01", "fitted tee and jeans", true, [0.79, 0.232, 1]],
  ["female_casualsuit02", "tee and shorts", true, [0.79, 0.232, 1]],
  ["female_sportsuit01", "sports top and leggings", true, [0.79, 0.232, 1]],
  ["male_casualsuit01", "jumper and dark jeans", true, null],
  ["male_casualsuit03", "striped shirt and jeans", false, null],
  ["male_casualsuit05", "waistcoat and jeans", false, null],
  ["male_worksuit01", "dungarees", false, null],
  ["male_elegantsuit01", "suit and tie", false, null],
  ["female_elegantsuit01", "blouse and skirt", false, null],
];
export const PLAIN = new Set(["male_elegantsuit01"]);
export const PATTERNS = ["plain", "stripes", "bars", "checks", "dots", "camo", "fade", "tie-dye", "zigzag", "stars"];
export const SHOES = [["shoes01", "leather shoes"], ["shoes02", "trainers"], ["shoes03", "slip-ons"], ["shoes04", "dark boots"], ["shoes05", "white trainers"], ["shoes06", "canvas shoes"]];
// The picture on each hairstyle and how bright it is, so any colour can go on top.
export const HAIR = {
  none: ["bald"], fuzz: ["buzz cut"], afro01: ["afro"],
  short01: ["tidy", "short01_diffuse", 0.105], short02: ["short", "short02_diffuse", 0.25], short03: ["fringe", "short03_diffuse", 0.229],
  short04: ["swept back", "short04_diffuse", 0.141], bob01: ["bob", "bob01_diffuse", 0.131],
  bob02: ["side bob", "bob02_diffuse", 0.596], braid01: ["braids", "braid01_diffuse", 0.081], long01: ["long", "long01_diffuse", 0.134],
  ponytail01: ["ponytail", "ponytail01_diffuse", 0.254],
};
export const HAIR_COLOURS = ["#0c0908", "#1d120c", "#3a2113", "#5e3a1f", "#8a5a2c", "#b98a4e", "#dfc487", "#8c2f14", "#b5451b", "#6f6f70", "#c9c9c9", "#f2f2f2", "#2f6fd0", "#19a7a0", "#d0408f", "#7b3fd0", "#3fa35a", "#e0352b"];
export const EYES = ["brown", "brownlight", "blue", "lightblue", "green", "grey", "deepblue", "bluegreen", "ice"];
export const BROWS = [["eyebrow001", "natural"], ["eyebrow005", "straight"], ["eyebrow009", "thick"], ["eyebrow012", "thin"]];
export const SKINS = [
  ["young_lightskinned", "", "fair", 0.51], ["young_lightskinned", "2", "light", 0.49], ["young_lightskinned", "3", "warm", 0.5], ["young_darkskinned", "", "dark", 0.065],
  ["middleage_lightskinned", "", "older fair", 0.5], ["middleage_lightskinned", "2", "older warm", 0.5], ["middleage_darkskinned", "", "older dark", 0.076],
  ["old_lightskinned", "", "old fair", 0.57], ["old_lightskinned", "2", "old warm", 0.4], ["old_darkskinned", "", "old dark", 0.072],
];
export const MADE_OF = ["skin", "gold", "chrome", "stone", "glass", "clay", "neon", "jelly"];
export const BEARDS = ["none", "full", "goatee", "moustache", "sideburns", "chin strap", "chops", "soul patch"];
export const MOTIONS = {
  still: { hairMoves: false, clothesMove: false, capeMoves: false, extrasMove: false }, calm: { hairSwing: 0.25, flutter: 0.15, capeSway: 0.2, extrasSwing: 0.2, spring: 0.2, wobble: 0.2 },
  normal: { hairSwing: 0.5, flutter: 0.35, capeSway: 0.5, extrasSwing: 0.5, spring: 0.5, wobble: 0.5 }, bouncy: { hairSwing: 0.8, flutter: 0.5, capeSway: 0.7, extrasSwing: 0.9, spring: 0.95, wobble: 0.8 },
  stormy: { hairSwing: 1, flutter: 1, capeSway: 1, extrasSwing: 0.8, spring: 0.6, wobble: 0.6 }, underwater: { hairSwing: 1, flutter: 0.6, capeSway: 1, extrasSwing: 1, spring: 0.05, wobble: 1 },
};
export const TATTOOS = ["star", "heart", "bolt", "wave", "sun", "moon", "band", "flower", "arrow", "mark"];
export const GLASSES = ["none", "round", "square", "shades", "aviators", "hearts", "visor", "eyepatch"];
export const HATS = ["none", "fedora", "cap", "cap backwards", "beanie", "top hat", "crown", "party hat", "headphones", "halo", "horns", "bunny ears", "cat ears", "space helmet", "bucket", "propeller"];
export const BACK = ["none", "wings", "dark wings", "cape", "backpack", "jetpack", "balloon"];
export const NECK = ["none", "chain", "scarf", "bow tie", "medal", "flowers"];
export const WALKS = [["walk", "normal"], ["walk_formal", "proper"], ["zombie", "zombie"], ["drunk", "wobbly"], ["moonwalk", "moonwalk"], ["crouch", "sneaky"], ["jog", "always jogging"]];
export const IDLES = [["idle", "relaxed"], ["idle_talking", "chatty"], ["robot", "robot"], ["dance", "always dancing"], ["mickey", "bouncy"], ["pistol_idle", "ready"], ["spell_idle", "magic"]];
export const EMOTES = [
  ["wave", "wave"], ["dance", "dance"], ["macarena", "macarena"], ["chicken", "chicken dance"], ["twist", "the twist"], ["charleston", "charleston"], ["russian", "squat dance"],
  ["lambada", "lambada"], ["robot", "robot"], ["mickey", "bounce"], ["breakdance", "breakdance"], ["windmill", "windmill"], ["handstand", "handstand kicks"], ["backflip", "backflip"],
  ["sideflip", "side flip"], ["cartwheel", "cartwheel"], ["roll", "roll"], ["kick", "kick"], ["punch_cross", "punch"], ["jacks", "jumping jacks"], ["laugh", "laugh"], ["bow", "bow"],
  ["idle_talking", "talk"], ["fixing_kneeling", "fix something"], ["spell_idle", "cast a spell"], ["death01", "play dead"],
];

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (odds) => Math.random() < odds;
const colour = (s = 0.55, l = 0.45) => {
  const h = Math.random() * 360, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min((n + h / 30) % 12 - 3, 9 - ((n + h / 30) % 12), 1)))).toString(16).padStart(2, "0");
  return `#${f(0)}${f(8)}${f(4)}`;
};

export const freshLook = (kind = "male") => ({
  name: "", kind, face: [1, 0, 0], muscle: 0.5, weight: 0.5, height: 0, age: 0.05, shape: {}, size: 1,
  skin: 0, skinColour: "#ffffff", skinColouring: 0, shine: 0.45, madeOf: "skin", madeColour: "#f0b429", fur: 0, furColour: "#8a5a2c",
  lips: "#b03040", lipsAmount: 0, blush: "#e0605a", blushAmount: 0, shadow: "#5a4a8a", shadowAmount: 0, smoky: 0, freckles: 0, noseColour: "#e02020", noseAmount: 0, band: "#101010", bandAmount: 0,
  beard: "none", beardLength: 0.3, beardColour: "#2d1c12", stubble: 0, tattoos: [],
  hair: kind === "male" ? "short01" : "long01", hairColour: "#3a2113", tips: "#dfc487", tipsAmount: 0, hairShine: 0.5, hairLength: 0.5,
  brows: "eyebrow001", browColour: "#2d1c12", lashes: 0.6, eyes: "brown", eyeColour: "#30c0ff", eyeColouring: 0, eyeGlow: 0,
  outfit: kind === "male" ? "male_casualsuit06" : "female_casualsuit01", shirt: "#f4f4ef", shirtSecond: "#101010", pattern: "plain", patternSize: 0.5, picture: "", pictureSize: 0.5,
  legs: "#3a5a8a", legsAmount: 0, shoes: "shoes05", shoesColour: "#ffffff", shoesAmount: 0,
  glasses: "none", glassesColour: "#101010", hat: "none", hatColour: "#c23b22", back: "none", backColour: "#f4f4ef", neck: "none", neckColour: "#d9a520",
  walk: "walk", idle: "idle", voice: 0.5, mood: 0.15,
  fit: 0, hairMoves: true, hairSwing: 0.5, clothesMove: true, flutter: 0.35, capeMoves: true, capeSway: 0.5, extrasMove: true, extrasSwing: 0.5, spring: 0.5, wobble: 0.5,
});

export const randomFace = (sliders, amount = 0.5) => {
  const shape = {};
  for (const { id, group, low } of sliders) {
    if (/body|arms|shape/.test(group) ? chance(0.7) : chance(0.35)) continue;
    const size = (Math.random() + Math.random() - 1) * amount * (/body|arms/.test(group) ? 0.6 : 1);
    shape[id] = Math.round((low ? size : Math.max(0, size)) * 100) / 100;
  }
  return shape;
};

export const randomLook = (sliders = [], kind = pick(["male", "female"])) => {
  const skin = chance(0.75) ? Math.floor(Math.random() * 4) : 4 + Math.floor(Math.random() * 6);
  const dark = [3, 6, 9].includes(skin), man = kind === "male";
  const tastes = man ? ["short01", "short02", "short03", "short04", "afro01", "fuzz", "none"] : ["bob01", "bob02", "braid01", "long01", "ponytail01", "afro01", "long01"];
  const hairColour = skin > 6 ? pick(["#6f6f70", "#c9c9c9", "#f2f2f2"]) : chance(0.1) ? pick(HAIR_COLOURS) : pick(HAIR_COLOURS.slice(0, dark ? 3 : 9));
  const outfit = pick(OUTFITS.filter(([file]) => file.startsWith(man ? "male" : "female") || (!man && /casualsuit0[46]|worksuit/.test(file))));
  return {
    ...freshLook(kind), skin, age: skin < 4 ? Math.random() * 0.15 : skin < 7 ? 0.45 : 0.9,
    face: [1, 0.15, 0.4].map((n, i) => Math.random() * (dark ? [0.2, 1, 0.1][i] : skin === 2 || skin === 5 || skin === 8 ? [0.2, 0.1, 1][i] : n)),
    muscle: 0.3 + Math.random() * 0.5, weight: 0.3 + Math.random() * 0.45, height: Math.random() * 0.8 - 0.4, shape: randomFace(sliders, 0.45),
    hair: pick(tastes), hairColour, browColour: hairColour, tips: pick(HAIR_COLOURS), tipsAmount: chance(0.1) ? 0.7 : 0,
    beard: man && chance(0.4) ? pick(BEARDS.slice(1)) : "none", beardLength: Math.random() * 0.7, stubble: man && chance(0.4) ? Math.random() * 0.6 : 0, beardColour: hairColour, freckles: !dark && chance(0.2) ? 0.6 : 0,
    lipsAmount: !man && chance(0.5) ? 0.5 : 0, lips: pick(["#b03040", "#c0504a", "#7a2030", "#d06a70"]), shadowAmount: !man && chance(0.3) ? 0.4 : 0, blushAmount: !man && chance(0.4) ? 0.35 : 0,
    eyes: pick(dark ? EYES.slice(0, 2) : EYES), brows: pick(BROWS)[0], outfit: outfit[0], shirt: chance(0.3) ? pick(["#f4f4ef", "#1c1c1e", "#8d8d88"]) : colour(), shirtSecond: chance(0.5) ? "#f4f4ef" : colour(0.6, 0.3),
    pattern: chance(0.55) ? "plain" : pick(PATTERNS), patternSize: Math.random(), shoes: pick(SHOES)[0], legsAmount: chance(0.35) ? 1 : 0, legs: pick(["#1c1c1e", "#8a7a5a", "#4a4f3a", "#5a2a2a", "#2a3a5a"]),
    glasses: chance(0.2) ? pick(GLASSES.slice(1, 5)) : "none", hat: chance(0.18) ? pick(HATS.slice(1, 9)) : "none", hatColour: colour(), back: "none", mood: Math.random() * 0.5,
  };
};
