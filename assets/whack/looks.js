// Everything about the look that can be changed, and the ready-made ones.
import { recall, remember } from "../suck/panel.js";

export const PLAIN = {
  caps: "#efece2", side: "#46464b", enter: "#ff4a30", ink: "auto", many: false, shape: "classic", finish: "matt",
  body: "#34343a", stuff: "plastic", wire: "#ff4a30", name: "whack / kon", glow: "mood", tint: "#ff4a30", bright: 1, click: "soft",
  tool: "mallet", paint: "#ff4a30", grip: "#c9935a", big: 1, bits: "stars",
  who: "mole", fur: "natural", coat: "#ff9ecb", wear: "mix", eyes: 1, fat: 1, voice: 0.5,
  place: "paper", light: "auto", weather: "none", view: 47,
};

// Name and choices, in the order they show up.
export const CHOICES = {
  shape: [["classic", "classic"], ["low", "flat"], ["tall", "tall"], ["round", "typewriter"]],
  finish: [["matt", "matt"], ["shiny", "shiny"], ["metal", "metal"], ["jelly", "jelly"]],
  stuff: [["plastic", "plastic"], ["metal", "metal"], ["wood", "wood"], ["glow", "glowing"]],
  glow: [["mood", "follows the game"], ["rainbow", "rainbow"], ["waves", "waves"], ["swirl", "swirl"], ["rain", "rain"], ["fire", "fire"], ["breathe", "breathing"], ["beat", "to the music"], ["off", "off"]],
  click: [["soft", "soft"], ["clicky", "clicky"], ["deep", "deep"], ["old", "typewriter"], ["bubble", "bubbles"], ["piano", "piano"]],
  tool: [["mallet", "mallet"], ["toy", "toy hammer"], ["pan", "frying pan"], ["fish", "fish"], ["bat", "bat"], ["paw", "big paw"], ["bread", "bread"], ["light", "light stick"], ["weight", "weight"], ["mix", "all of them"]],
  bits: [["stars", "stars"], ["hearts", "hearts"], ["flowers", "flowers"], ["blocks", "blocks"], ["notes", "notes"], ["bones", "bones"], ["mix", "all of them"]],
  who: [["mole", "moles"], ["cat", "cats"], ["rabbit", "rabbits"], ["frog", "frogs"], ["chick", "chicks"], ["panda", "pandas"], ["pig", "pigs"], ["fox", "foxes"], ["penguin", "penguins"], ["robot", "robots"], ["mix", "everybody"]],
  fur: [["natural", "as they are"], ["candy", "candy"], ["mono", "black and white"], ["own", "my colour"]],
  wear: [["mix", "a bit of everything"], ["none", "nothing"], ["glasses", "glasses"], ["shades", "sunglasses"], ["moustache", "moustache"], ["patch", "eye patch"], ["scarf", "scarf"], ["bow", "bow tie"], ["bell", "bell"], ["headphones", "headphones"]],
  place: [["paper", "squared paper"], ["desk", "my desk"], ["garden", "garden"], ["beach", "beach"], ["snow", "snow"], ["space", "space"], ["neon", "neon"], ["picture", "a picture"]],
  light: [["auto", "by itself"], ["day", "day"], ["evening", "evening"], ["night", "night"], ["party", "party"]],
  weather: [["none", "clear"], ["snow", "snow"], ["rain", "rain"], ["petals", "petals"], ["leaves", "leaves"], ["fireflies", "fireflies"], ["bubbles", "bubbles"]],
};

const NUMBERS = { bright: [0, 1.6], big: [0.6, 1.7], eyes: [0.7, 1.5], fat: [0.8, 1.35], voice: [0, 1], view: [32, 72] };
const COLOURS = ["caps", "side", "enter", "body", "wire", "tint", "paint", "grip", "coat"];
const isColour = (value) => /^#[0-9a-f]{6}$/i.test(value);

// Saved looks and looks out of a link are checked, so a broken one can't break the game.
export const clean = (given) => {
  const look = { ...PLAIN };
  if (!given || typeof given !== "object") return look;
  for (const name of COLOURS) if (isColour(given[name])) look[name] = given[name];
  for (const [name, among] of Object.entries(CHOICES)) if (among.some(([value]) => value === given[name])) look[name] = given[name];
  for (const [name, [low, high]] of Object.entries(NUMBERS)) if (Number.isFinite(given[name])) look[name] = Math.min(high, Math.max(low, given[name]));
  if (given.ink === "auto" || isColour(given.ink)) look.ink = given.ink;
  if (typeof given.name === "string") look.name = given.name.slice(0, 18);
  look.many = given.many === true;
  return look;
};

// Only the keyboard's colours.
export const SETS = {
  paper: { name: "paper", caps: "#efece2", side: "#46464b", enter: "#ff4a30", body: "#34343a", wire: "#ff4a30" },
  night: { name: "midnight", caps: "#2c2d36", side: "#191a20", enter: "#7c5cff", body: "#101116", wire: "#7c5cff" },
  candy: { name: "candy", caps: "#ffe0ef", side: "#a9dcff", enter: "#ff6fb1", body: "#fff2f8", wire: "#ff6fb1" },
  mint: { name: "mint", caps: "#e9f6ee", side: "#5fae8c", enter: "#ff8a5c", body: "#2d4a40", wire: "#ff8a5c" },
  sunset: { name: "sunset", caps: "#ffe3c2", side: "#d9573f", enter: "#f7b32b", body: "#4a1f3a", wire: "#f7b32b" },
  ocean: { name: "ocean", caps: "#dff1fb", side: "#1f5f8b", enter: "#ffcf4a", body: "#12324a", wire: "#ffcf4a" },
  terminal: { name: "terminal", caps: "#18221c", side: "#0d130f", enter: "#1f9d57", body: "#0a0d0b", wire: "#39ff88", ink: "#39ff88" },
  old: { name: "old computer", caps: "#ddd3bc", side: "#a89e88", enter: "#8a4b3c", body: "#c9bfa6", wire: "#8d8470" },
  toy: { name: "toy box", caps: "#ffd23e", side: "#3a7bff", enter: "#ff4a30", body: "#f5f3ea", wire: "#22b573", many: true },
  coal: { name: "all black", caps: "#1d1d20", side: "#1d1d20", enter: "#1d1d20", body: "#121214", wire: "#1d1d20" },
};

// Whole worlds at once.
export const READY = {
  plain: { name: "how I made it", look: {} },
  sweets: { name: "sweet shop", look: { ...SETS.candy, name: "sweet tooth", finish: "jelly", stuff: "plastic", glow: "waves", tint: "#ff8fc7", tool: "toy", paint: "#ff6fb1", bits: "hearts", who: "pig", fur: "candy", wear: "bow", weather: "bubbles", click: "bubble" } },
  arcade: { name: "arcade", look: { ...SETS.night, name: "insert coin", finish: "shiny", glow: "rainbow", bright: 1.4, tool: "light", paint: "#39e6ff", bits: "blocks", who: "robot", place: "neon", light: "party", click: "clicky" } },
  picnic: { name: "picnic", look: { ...SETS.mint, name: "picnic", stuff: "wood", body: "#b98a5a", glow: "breathe", tint: "#ffe08a", tool: "bread", bits: "flowers", who: "rabbit", wear: "scarf", place: "garden", weather: "petals", light: "day" } },
  holiday: { name: "holiday", look: { ...SETS.ocean, name: "gone swimming", shape: "round", glow: "waves", tint: "#6fd6ff", tool: "fish", paint: "#4fb3d9", bits: "stars", who: "frog", wear: "shades", place: "beach", light: "evening" } },
  winter: { name: "winter", look: { ...SETS.coal, caps: "#eef6ff", side: "#6f8fb3", enter: "#e2453c", body: "#26364d", wire: "#e2453c", name: "brrr", finish: "shiny", glow: "breathe", tint: "#8fd0ff", tool: "paw", paint: "#ffffff", bits: "blocks", who: "penguin", wear: "scarf", place: "snow", weather: "snow", light: "day" } },
  orbit: { name: "orbit", look: { ...SETS.night, caps: "#d9dcea", name: "houston", finish: "metal", stuff: "metal", body: "#8b90a6", glow: "swirl", tool: "weight", bits: "stars", who: "robot", place: "space", light: "night", click: "deep" } },
  hacker: { name: "3 in the morning", look: { ...SETS.terminal, name: "one more thing", shape: "low", glow: "rain", tint: "#39ff88", tool: "light", paint: "#39ff88", bits: "blocks", who: "cat", fur: "mono", place: "desk", light: "night", weather: "none", click: "clicky" } },
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const hue = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`; };
// Random, but with colours that go together.
export const surprise = (before) => {
  const h = Math.random(), other = (h + pick([0.33, 0.5, 0.58, 0.08])) % 1, deep = Math.random() < 0.35, any = (name, not = []) => pick(CHOICES[name].filter(([value]) => !not.includes(value)))[0];
  return clean({
    ...before, caps: hue(h, 0.35, deep ? 0.2 : 0.9), side: hue(h, 0.4, deep ? 0.12 : 0.42), enter: hue(other, 0.85, 0.58), ink: "auto", many: Math.random() < 0.12, body: hue(h, 0.3, deep ? 0.08 : 0.22), wire: hue(other, 0.85, 0.58),
    shape: any("shape"), finish: any("finish"), stuff: any("stuff"), glow: any("glow", ["off"]), tint: hue(other, 0.9, 0.6), click: any("click"), tool: any("tool"), paint: hue(other, 0.85, 0.58), bits: any("bits"), who: any("who"), fur: pick(["natural", "natural", "candy", "mono"]), wear: any("wear"),
    place: any("place", ["picture"]), light: pick(["day", "day", "evening", "night", "party"]), weather: pick(["none", "none", "snow", "rain", "petals", "leaves", "fireflies", "bubbles"]), eyes: 0.85 + Math.random() * 0.5, fat: 0.85 + Math.random() * 0.4, voice: Math.random(),
  });
};

// ---- keeping them
export const kept = () => clean(recall("whack-look", null) ?? {});
export const keepLook = (look) => remember("whack-look", look);
export const shelf = () => { const all = recall("whack-shelf", []); return Array.isArray(all) ? all.slice(0, 12).map(clean) : []; };
export const keepShelf = (all) => remember("whack-shelf", all.slice(0, 12));

// A link only carries what is different from mine.
export const toLink = (look) => { const own = Object.fromEntries(Object.entries(look).filter(([name, value]) => PLAIN[name] !== value && !(name === "place" && value === "picture"))); return `${location.origin}${location.pathname}#look=${encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(own)))))}`; };
export const fromLink = () => { const found = /^#look=(.+)$/.exec(location.hash); if (!found) return null; try { return clean(JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(found[1])))))); } catch { return null; } };
