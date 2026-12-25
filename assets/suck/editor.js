// Where characters get made. Everything about a person can be changed here.
import * as THREE from "./lib/three.js";
import { BACK, BEARDS, BROWS, EMOTES, EYES, freshLook, GLASSES, HAIR, HAIR_COLOURS, HATS, IDLES, MADE_OF, MOTIONS, NECK, OUTFITS, PATTERNS, randomFace, randomLook, SHOES, SKINS, TATTOOS, WALKS } from "./looks.js";
import * as noise from "./noise.js";
import { button, choices, download, heading, make, note, pickFile, recall, redraw, remember, row, slider, smallPicture, swatches, toggle } from "./panel.js";

const FACE = ["head shape", "forehead", "eyebrows", "eyes", "nose", "mouth", "jaw and chin", "cheeks", "ears"];
const CLOTHES = ["#f4f4ef", "#1c1c1e", "#c23b22", "#e8a90c", "#35b06a", "#19a7a0", "#2f6fd0", "#7b3fd0", "#e0457b", "#8a5a2c"];
const SKIN_COLOURS = ["#f5d5c0", "#e0ac86", "#b97a50", "#7a4a2c", "#3d2417", "#5fbf5a", "#4a8fd8", "#b06ad8", "#d84a3a", "#9aa0a6"];
const PAINTS = ["#b03040", "#7a2030", "#e0605a", "#d0408f", "#5a4a8a", "#19a7a0", "#2f6fd0", "#e8a90c", "#101010", "#f4f4ef"];

// What each tab looks after, and where the camera goes: how high up the body, and how far away.
const TABS = {
  mine: { view: [0.54, 3.5], keys: [] },
  body: { view: [0.52, 3.6], keys: ["kind", "height", "weight", "muscle", "age", "size"], groups: ["body", "arms and legs"] },
  face: { view: [0.93, 1.15], keys: ["face"], groups: FACE },
  skin: { view: [0.8, 1.9], keys: ["skin", "skinColour", "skinColouring", "shine", "freckles"] },
  makeup: { view: [0.93, 1], keys: ["lips", "lipsAmount", "blush", "blushAmount", "shadow", "shadowAmount", "smoky", "noseColour", "noseAmount", "band", "bandAmount"] },
  tattoos: { view: [0.66, 2.6], keys: ["tattoos"] },
  hair: { view: [0.94, 1.45], keys: ["hair", "hairColour", "tips", "tipsAmount", "hairShine", "hairLength", "brows", "browColour"] },
  beard: { view: [0.91, 1], keys: ["beard", "beardLength", "beardColour", "stubble"] },
  eyes: { view: [0.935, 0.75], keys: ["eyes", "eyeColour", "eyeColouring", "eyeGlow", "lashes"] },
  clothes: { view: [0.55, 3.3], keys: ["outfit", "fit", "shirt", "shirtSecond", "pattern", "patternSize", "picture", "pictureSize", "legs", "legsAmount", "shoes", "shoesColour", "shoesAmount"] },
  extras: { view: [0.8, 2.3], keys: ["glasses", "glassesColour", "hat", "hatColour", "back", "backColour", "neck", "neckColour"] },
  physics: { view: [0.6, 3.2], keys: ["hairMoves", "hairSwing", "clothesMove", "flutter", "capeMoves", "capeSway", "extrasMove", "extrasSwing", "spring", "wobble"] },
  special: { view: [0.55, 3.4], keys: ["madeOf", "madeColour", "fur", "furColour"] },
  moves: { view: [0.52, 3.8], keys: ["walk", "idle", "voice", "mood"] },
};
const PRESETS = {
  "just a person": {}, strong: { muscle: 1, weight: 0.62, height: 0.4, shape: { shoulders: 0.7, "v-shape": 0.7, "arm-muscle": 0.8, "chest-muscle": 0.6, "neck-width": 0.5, "chin-width": 0.4 } }, skinny: { muscle: 0.25, weight: 0.08, height: 0.5 },
  big: { weight: 1, muscle: 0.5, shape: { "head-fat": 0.7, "double-chin": 0.8, belly: -0.6, "neck-width": 0.6 } }, tiny: { size: 0.45, shape: { "eye-size": 0.8, "head-width": 0.4 } }, giant: { size: 3, muscle: 0.8 },
  grandad: { skin: 7, age: 1, hair: "none", beard: "full", beardLength: 0.8, beardColour: "#f2f2f2", browColour: "#e8e8e8", glasses: "round", walk: "walk_formal" },
  wizard: { skin: 7, age: 1, hair: "long01", hairColour: "#f2f2f2", beard: "full", beardLength: 1, beardColour: "#f2f2f2", browColour: "#f2f2f2", hat: "top hat", hatColour: "#3a2a7a", back: "cape", backColour: "#3a2a7a", shirt: "#3a2a7a", idle: "spell_idle", eyeGlow: 0.5, eyeColour: "#7ab0ff" },
  clown: { skinColouring: 1, skinColour: "#ffffff", noseAmount: 1, lipsAmount: 1, lips: "#d01020", shadowAmount: 1, shadow: "#2f6fd0", hair: "afro01", hairColour: "#e0352b", hairLength: 0.8, shirt: "#f4c542", shirtSecond: "#d0408f", pattern: "dots", neck: "bow tie", neckColour: "#d01020", legsAmount: 1, legs: "#2f6fd0", shape: { "foot-size": 1 } },
  alien: { skinColouring: 1, skinColour: "#7ad06a", hair: "none", eyeColouring: 1, eyeColour: "#101010", weight: 0.1, height: 0.8, shape: { "eye-size": 1, "head-height": 0.8, "head-width": 0.6, "nose-size": -1, "mouth-width": -0.8, "finger-long": 1, "chin-width": -1, "brows-height": 0.6 } },
  angel: { back: "wings", hat: "halo", shirt: "#ffffff", hairColour: "#dfc487", mood: 0.6, eyes: "ice" }, devil: { skinColouring: 1, skinColour: "#c8281e", hat: "horns", hatColour: "#1a1012", back: "dark wings", eyeGlow: 1, eyeColour: "#ffb020", beard: "goatee", beardColour: "#100808", shape: { "ear-point": 1, "brows-angle": 1 } },
  zombie: { skinColouring: 0.85, skinColour: "#8fa37c", smoky: 1, eyes: "ice", walk: "zombie", mood: -0.5, weight: 0.15, shape: { "eye-deep": 0.6, "eye-bags": 1, "cheek-full": -1 } }, yeti: { fur: 0.9, furColour: "#eef3f6", hair: "none", size: 1.6, muscle: 0.9, weight: 0.9, beard: "full", beardLength: 0.9, beardColour: "#eef3f6" },
  hero: { muscle: 1, height: 0.4, back: "cape", backColour: "#c01828", shirt: "#1f4fb8", shirtSecond: "#f0c020", picture: "bolt", legsAmount: 1, legs: "#1f4fb8", bandAmount: 1, band: "#c01828" },
  statue: { madeOf: "stone", idle: "pistol_idle" }, gold: { madeOf: "gold", madeColour: "#f0b429" }, robot: { madeOf: "chrome", walk: "walk_formal", idle: "robot", glasses: "visor", glassesColour: "#ff3020" },
  jelly: { madeOf: "jelly", madeColour: "#e0457b", wobble: 0.9 }, spaceman: { hat: "space helmet", back: "jetpack", backColour: "#e8e8ea", shirt: "#e8e8ea", legsAmount: 1, legs: "#d8d8dc" }, pharaoh: { madeOf: "gold", hat: "crown", neck: "medal" },
};
const WORN_LIST = (list) => list.map((name) => [name, name]);

// Looks can come from anyone's file, so only known things with sensible values get in.
export const cleanLook = (given, sliders) => {
  const kind = given?.kind === "female" ? "female" : "male", look = freshLook(kind);
  if (!given || typeof given !== "object") return look;
  const lists = { outfit: OUTFITS.map(([n]) => n), shoes: SHOES.map(([n]) => n), hair: Object.keys(HAIR), brows: BROWS.map(([n]) => n), eyes: EYES, madeOf: MADE_OF, beard: BEARDS, glasses: GLASSES, hat: HATS, back: BACK, neck: NECK, pattern: PATTERNS, walk: WALKS.map(([n]) => n), idle: IDLES.map(([n]) => n) };
  const isColour = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  const isPicture = (value) => typeof value === "string" && value.length < 400000 && (TATTOOS.includes(value) || /^data:image\/(png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(value));
  const within = (value, low, high) => Math.min(high, Math.max(low, value));
  for (const [key, usual] of Object.entries(look)) {
    const value = given[key];
    if (value === undefined || key === "kind") continue;
    if (lists[key]) { if (lists[key].includes(value)) look[key] = value; }
    else if (key === "picture") { if (value === "" || isPicture(value)) look.picture = value; }
    else if (key === "name") look.name = String(value).slice(0, 24);
    else if (key === "skin") look.skin = within(Math.round(Number(value)) || 0, 0, SKINS.length - 1);
    else if (key === "face") { if (Array.isArray(value)) look.face = [0, 1, 2].map((i) => within(Number(value[i]) || 0, 0, 1)); }
    else if (key === "shape") { for (const { id, low } of sliders) if (Number.isFinite(value?.[id]) && value[id]) look.shape[id] = within(value[id], low ? -1.5 : 0, 1.5); }
    else if (key === "tattoos") { if (Array.isArray(value)) look.tattoos = value.slice(0, 24).filter((t) => t && (t.kind === "words" || isPicture(t.kind)) && typeof t.spot === "string").map((t) => ({ spot: t.spot.slice(0, 30), kind: t.kind, text: String(t.text ?? "").slice(0, 24), colour: isColour(t.colour) ? t.colour : "#101010", size: within(Number(t.size) || 0.4, 0, 1), turn: within(Number(t.turn) || 0, -180, 180) })); }
    else if (typeof usual === "boolean") look[key] = Boolean(value);
    else if (typeof usual === "number") { if (Number.isFinite(value)) look[key] = key === "size" ? within(value, 0.4, 3) : within(value, ["height", "mood", "fit"].includes(key) ? -1 : 0, 1); }
    else if (isColour(value)) look[key] = value;
  }
  return look;
};

const toCode = async (look, usual, tag) => {
  const small = { kind: look.kind, base: look.base, thing: look.thing };
  for (const key of Object.keys(usual)) if (JSON.stringify(look[key]) !== JSON.stringify(usual[key])) small[key] = look[key];
  const packed = new Uint8Array(await new Response(new Blob([JSON.stringify(small)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  let text = "";
  for (const byte of packed) text += String.fromCharCode(byte);
  return `${tag}.${btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")}`;
};
const fromCode = async (code) => {
  const text = atob(code.trim().replace(/^[a-z]+1\./, "").replaceAll("-", "+").replaceAll("_", "/"));
  const plain = new Response(new Blob([Uint8Array.from(text, (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw")));
  return JSON.parse(await plain.text());
};

export class Editor {
  constructor({ player, kit, panel, stage, close }) {
    Object.assign(this, { player, kit, panel, stage, finish: close, who: player, tab: "mine", group: "head shape", past: [], ahead: [], locks: new Set(), ticket: 0 });
    this.saved = recall(this.shelf, []);
  }

  // What another kind of body does differently.
  get tabs() { return TABS; }
  get shelf() { return "people"; }
  get tag() { return "suck1"; }
  get usual() { return freshLook(this.look.kind); }
  get words() { return { saved: "saved people", none: "Nobody yet.", file: "character" }; }
  clean(look) { return cleanLook(look, this.sliders); }
  startFrom() {
    return make("div", { className: "chips" }, ...Object.entries(PRESETS).map(([label, part]) => button(label, () => { const base = label === "just a person" || this.look.madeOf !== "skin" || this.look.fur ? freshLook(this.look.kind) : this.look; this.wear({ ...base, size: 1, ...part, shape: { ...base.shape, ...part.shape }, name: this.look.name }); })));
  }

  get look() { return this.who.person.look; }
  get sliders() { return this.kit.sliders.list; }

  open(who = this.player, tab = this.tab) {
    this.who = who;
    this.past = [];
    this.ahead = [];
    this.now = JSON.stringify(this.look);
    this.player.orbit = { who, yaw: 0.35, pitch: 0.04, zoom: 1, toHigh: 0.5, toFar: 3.4, aside: 0 };
    who.stayPut = true;
    this.show(tab);
  }

  shut() {
    this.who.stayPut = false;
    this.player.orbit = null;
    this.keepMine();
  }

  keepMine() { if (this.who === this.player) remember("me", this.look); }

  // ---- changing things
  async change(part, how) {
    const { person } = this.who;
    if (how === "dress") {
      this.waiting = { ...this.waiting, ...part };
      Object.assign(person.look, part);
      clearTimeout(this.timer);
      this.timer = setTimeout(async () => { const next = { ...this.look, ...this.waiting }; this.waiting = {}; await this.who.dress(next).catch(() => this.say("That didn’t load. Try again.")); }, 25);
    } else if (how === "shape") { person.reshape(part); this.who.fitCapsule(); }
    else if (how === "worn") { Object.assign(person.look, part); person.accessorise(); person.paint(); }
    else await person.paint(part);
  }

  commit() {
    const now = JSON.stringify(this.look);
    if (now === this.now) return;
    this.past.push(this.now);
    if (this.past.length > 120) this.past.shift();
    this.now = now;
    this.ahead = [];
    this.keepMine();
    this.showHistory();
  }

  async step(from, to) {
    if (!from.length) return;
    to.push(this.now);
    this.now = from.pop();
    await this.who.dress(JSON.parse(this.now));
    this.keepMine();
    this.render();
    noise.click();
  }

  async wear(look) {
    await this.who.dress(look).catch(() => this.say("That didn’t load. Try again."));
    this.commit();
    this.render();
  }

  random(only) {
    const look = { ...this.look }, other = randomLook(this.sliders, only || this.locks.has("body") ? look.kind : undefined);
    if (Math.random() < 0.12 || only === "special") Object.assign(other, Math.random() < 0.5 ? { madeOf: MADE_OF[1 + Math.floor(Math.random() * 7)], madeColour: CLOTHES[Math.floor(Math.random() * 10)] } : { fur: Math.random(), furColour: HAIR_COLOURS[Math.floor(Math.random() * 18)] });
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    if (only === "extras" || Math.random() < 0.15) Object.assign(other, { glasses: any(GLASSES), hat: any(HATS), back: any(BACK), neck: any(NECK), glassesColour: any(CLOTHES), hatColour: any(CLOTHES), backColour: any(CLOTHES), neckColour: any(CLOTHES) });
    if (only === "makeup") Object.assign(other, { lips: any(PAINTS), lipsAmount: Math.random(), shadow: any(PAINTS), shadowAmount: Math.random(), blushAmount: Math.random() * 0.8, smoky: Math.random() * 0.6 });
    if (only === "tattoos") other.tattoos = Array.from({ length: 1 + Math.floor(Math.random() * 5) }, () => ({ spot: any(Object.keys(this.kit.spots)), kind: any(TATTOOS), colour: any(["#101010", "#202060", "#7a2030", "#1f5f3a"]), size: 0.2 + Math.random() * 0.6, turn: Math.round(Math.random() * 60 - 30) }));
    if (only === "moves") Object.assign(other, { walk: any(WALKS)[0], idle: any(IDLES)[0], voice: Math.random(), mood: Math.random() * 2 - 1 });
    if (only === "physics") Object.assign(other, any(Object.values(MOTIONS)));
    if (only === "eyes" && Math.random() < 0.4) Object.assign(other, { eyeColouring: 1, eyeColour: any(CLOTHES), eyeGlow: Math.random() < 0.3 ? 1 : 0 });
    const shape = { ...look.shape };
    for (const [tab, { keys, groups = [] }] of Object.entries(TABS)) {
      if (only ? tab !== only : this.locks.has(tab) || tab === "physics" || tab === "moves") continue;
      for (const key of keys) if (!(only === "body" && key === "kind")) look[key] = other[key];
      const fresh = randomFace(this.sliders, tab === "face" ? 0.6 : 0.5);
      for (const { id, group } of this.sliders) if (groups.includes(group)) { delete shape[id]; if (fresh[id]) shape[id] = fresh[id]; }
    }
    look.shape = shape;
    if (!only) look.size = this.look.size;
    noise.click();
    return this.wear(look);
  }

  // ---- the panel
  say(text) { this.line.textContent = text; }

  show(tab, group) {
    this.tab = tab;
    if (group) this.group = group;
    const { orbit } = this.player, [high, far] = this.tabs[tab].view;
    if (orbit) Object.assign(orbit, { toHigh: high, toFar: far, zoom: 1, yaw: tab === "extras" && this.look.back !== "none" ? orbit.yaw : orbit.yaw });
    this.render();
  }

  showHistory() { if (this.undo) { this.undo.disabled = !this.past.length; this.redo.disabled = !this.ahead.length; } }

  render() {
    const { panel } = this, scroll = panel.querySelector(".panel__body")?.scrollTop ?? 0, same = this.shown === `${this.tab} ${this.group}`;
    this.shown = `${this.tab} ${this.group}`;
    this.line = make("p", { className: "panel__note", role: "status" });
    this.undo = button("[ undo ]", () => this.step(this.past, this.ahead));
    this.redo = button("[ redo ]", () => this.step(this.ahead, this.past));
    const tabs = make("div", { className: "tabs", role: "group", ariaLabel: "What to change" }, ...Object.keys(this.tabs).map((name) => button(name, () => this.show(name), { pressed: name === this.tab })));
    const lock = this.tab === "mine" ? null : button(this.locks.has(this.tab) ? "kept" : "keep this", () => { if (this.locks.has(this.tab)) this.locks.delete(this.tab); else this.locks.add(this.tab); this.render(); }, { pressed: this.locks.has(this.tab), title: "random leaves this part alone" });
    const body = make("div", { className: "panel__body" }, ...this[`${this.tab}Tab`]().flat(9), this.tab !== "mine" && make("div", { className: "buttons panel__foot" }, button("random " + this.tab, () => this.random(this.tab)), lock));
    redraw(panel,
      make("div", { className: "panel__top" }, make("h2", {}, this.who === this.player ? "your character" : this.who.name), row(this.undo, this.redo, button("[ random ]", () => this.random()), button("[ done ]", () => this.finish(), { main: true }))),
      tabs, body, this.line,
    );
    if (same) body.scrollTop = scroll;
    this.showHistory();
  }

  dial(label, key, how = "paint", options = {}) {
    return slider(label, this.look[key], { start: this.usual[key], input: (value) => this.change({ [key]: value }, how), done: () => this.commit(), ...options });
  }
  well(label, key, colours = CLOTHES, how = "paint") {
    const set = (value) => { const extra = key === "skinColour" && !this.look.skinColouring ? { skinColouring: 1 } : key === "eyeColour" && !this.look.eyeColouring ? { eyeColouring: 1 } : key === "legs" && !this.look.legsAmount ? { legsAmount: 1 } : key === "shoesColour" && !this.look.shoesAmount ? { shoesAmount: 1 } : key === "tips" && !this.look.tipsAmount ? { tipsAmount: 0.8 } : {}; this.change({ [key]: value, ...extra }, how); };
    return swatches(label, this.look[key], { colours, input: set, done: () => { this.commit(); } });
  }
  pick(label, key, options, how = "dress", after) {
    return choices(label, options, this.look[key], (value) => { this.change({ [key]: value }, how); after?.(value); setTimeout(() => this.commit(), 60); });
  }
  shapes(groups) {
    return this.sliders.filter(({ group }) => groups.includes(group)).map(({ id, label, low }) => slider(label, this.look.shape[id] ?? 0, { low: low ? -1 : 0, start: 0, input: (value) => { const shape = { ...this.look.shape }; if (value) shape[id] = value; else delete shape[id]; this.change({ shape }, "shape"); }, done: () => this.commit() }));
  }

  mineTab() {
    const code = make("input", { className: "input", placeholder: "paste a code here", ariaLabel: "character code", on: { keydown: (event) => event.stopPropagation() } });
    const name = make("input", { className: "input", placeholder: "name", value: this.look.name, maxLength: 24, ariaLabel: "name", on: { input: () => { this.look.name = name.value; }, change: () => this.commit(), keydown: (event) => event.stopPropagation() } });
    const people = this.saved.map(({ look, picture }, i) => make("div", { className: "saved" },
      make("button", { type: "button", className: "saved__face", ariaLabel: `wear ${look.name || "character"}`, on: { click: () => this.wear(this.clean(look)) } }, picture ? make("img", { src: picture, alt: "" }) : "?", make("span", {}, look.name || `no. ${i + 1}`)),
      make("button", { type: "button", className: "dial__reset", ariaLabel: `delete ${look.name || `no. ${i + 1}`}`, title: "delete", on: { click: () => { const [gone] = this.saved.splice(i, 1); remember(this.shelf, this.saved); this.render(); this.say("Deleted."); this.line.append(" ", button("[ bring back ]", () => { this.saved.splice(i, 0, gone); remember(this.shelf, this.saved); this.render(); })); } } }, "×")));
    return [
      note("Pick a tab and change anything. You can also click a part of the face or body to jump to it. Drag to turn, scroll to zoom."), name,
      heading("start from"), this.startFrom(),
      heading(this.words.saved), people.length ? make("div", { className: "people" }, ...people) : note(this.words.none),
      row(button("[ save this one ]", () => this.saveOne(), { main: true })),
      heading("share"), row(button("copy code", async () => { const text = await toCode(this.look, this.usual, this.tag); try { await navigator.clipboard.writeText(text); this.say("Copied. Paste it anywhere."); } catch { code.value = text; code.select(); this.say("Here’s the code. Copy it from the box."); } }), button("save as file", () => download(new Blob([JSON.stringify(this.look, null, 2)], { type: "application/json" }), `${this.look.name || this.words.file}.json`)), button("open a file", async () => { const file = await pickFile(".json,application/json"); if (!file) return; try { await this.wear(this.clean(JSON.parse(await file.text()))); } catch { this.say("I can’t read that file."); } })),
      make("div", { className: "joined" }, code, button("use it", async () => { try { await this.wear(this.clean(await fromCode(code.value))); } catch { this.say("That code doesn’t work."); } })),
    ];
  }

  saveOne() {
    this.player.orbit.yaw = 0.3;
    const { domElement } = this.stage.renderer, small = make("canvas", { width: 112, height: 112 });
    this.stage.render(0);
    const side = Math.min(domElement.width, domElement.height) * 0.9;
    const middle = domElement.width / 2 - (this.stage.shiftX ?? 0) * (domElement.width / Math.max(1, domElement.clientWidth));
    small.getContext("2d").drawImage(domElement, middle - side / 2, (domElement.height - side) / 2, side, side, 0, 0, 112, 112);
    this.saved.unshift({ look: JSON.parse(JSON.stringify(this.look)), picture: small.toDataURL("image/jpeg", 0.8) });
    const kept = remember(this.shelf, this.saved);
    this.render();
    this.say(kept ? "Saved on this device." : "There’s no room left on this device. Save it as a file instead.");
    noise.shutter();
  }

  bodyTab() {
    return [
      this.pick("", "kind", [["male", "male"], ["female", "female"]]),
      this.dial("size", "size", "shape", { low: 0.4, high: 3, start: 1, show: (n) => `${n.toFixed(2)}×` }),
      this.dial("height", "height", "shape", { low: -1 }), this.dial("weight", "weight", "shape"), this.dial("muscle", "muscle", "shape"), this.dial("age", "age", "shape"),
      heading("body"), this.shapes(["body"]), heading("arms and legs"), this.shapes(["arms and legs"]),
    ];
  }

  faceTab() {
    const mix = ["one", "two", "three"].map((label, i) => slider(`base ${label}`, this.look.face[i], { start: i ? 0 : 1, input: (value) => { const face = [...this.look.face]; face[i] = value; this.change({ face }, "shape"); }, done: () => this.commit() }));
    return [make("div", { className: "chips" }, ...FACE.map((name) => button(name, () => this.show("face", name), { pressed: name === this.group }))), this.shapes([this.group]), this.group === "head shape" && [heading("mix of three faces"), mix]];
  }

  skinTab() {
    return [choices("skin", SKINS.map(([, , label], i) => [i, label]), this.look.skin, (skin) => { this.change({ skin }, "dress"); setTimeout(() => this.commit(), 60); }), this.well("any colour", "skinColour", SKIN_COLOURS), this.dial("how much colour", "skinColouring"), this.dial("shine", "shine"), this.dial("freckles", "freckles")];
  }

  makeupTab() {
    const pair = (title, colour, amount) => [heading(title), this.well("colour", colour, PAINTS), this.dial("amount", amount)];
    return [pair("lips", "lips", "lipsAmount"), pair("eyeshadow", "shadow", "shadowAmount"), this.dial("smoky eyes", "smoky"), pair("blush", "blush", "blushAmount"), pair("nose", "noseColour", "noseAmount"), pair("stripe across the forehead", "band", "bandAmount")];
  }

  tattoosTab() {
    const list = this.look.tattoos, spots = Object.keys(this.kit.spots), update = (i, part) => this.change({ tattoos: this.look.tattoos.map((t, n) => (n === i ? { ...t, ...part } : t)) });
    const kinds = [...TATTOOS.map((name) => [name, name]), ["words", "words"]];
    return [
      ...list.map((tattoo, i) => make("div", { className: "card" },
        choices("where", spots.map((name) => [name, name]), tattoo.spot, (spot) => { update(i, { spot }); this.commit(); }), choices("what", kinds, tattoo.kind, (kind) => { update(i, { kind }); this.commit(); this.render(); }),
        tattoo.kind === "words" && make("input", { className: "input", value: tattoo.text ?? "", placeholder: "kon", maxLength: 24, ariaLabel: "tattoo words", on: { input: (event) => update(i, { text: event.target.value }), change: () => this.commit(), keydown: (event) => event.stopPropagation() } }),
        swatches("colour", tattoo.colour, { colours: ["#101010", "#202060", "#7a2030", "#1f5f3a", "#f4f4ef", "#d01020"], input: (colour) => update(i, { colour }), done: () => this.commit() }),
        slider("size", tattoo.size, { start: 0.4, input: (size) => update(i, { size }), done: () => this.commit() }), slider("turn", tattoo.turn, { low: -180, high: 180, start: 0, step: 1, show: (n) => `${n}°`, input: (turn) => update(i, { turn }), done: () => this.commit() }),
        row(button("my own picture", async () => { const file = await pickFile("image/*"); if (!file) return; try { await update(i, { kind: await smallPicture(file) }); this.commit(); } catch { this.say("I can’t open that picture."); } }), button("remove", () => { this.change({ tattoos: this.look.tattoos.filter((_, n) => n !== i) }); this.commit(); this.render(); })))),
      !list.length && note("No tattoos yet."),
      row(button("[ add a tattoo ]", () => { this.change({ tattoos: [...this.look.tattoos, { spot: spots[list.length % spots.length], kind: TATTOOS[list.length % TATTOOS.length], text: "", colour: "#101010", size: 0.4, turn: 0 }] }); this.commit(); this.render(); }, { main: true })),
    ];
  }

  hairTab() {
    return [this.pick("style", "hair", Object.entries(HAIR).map(([id, [label]]) => [id, label]), "dress", () => setTimeout(() => this.render(), 300)), this.well("colour", "hairColour", HAIR_COLOURS), ["fuzz", "afro01"].includes(this.look.hair) && this.dial("length", "hairLength"), this.well("tips", "tips", HAIR_COLOURS), this.dial("how far up", "tipsAmount"), this.dial("shine", "hairShine"), heading("eyebrows"), this.pick("shape", "brows", BROWS), this.well("colour", "browColour", HAIR_COLOURS)];
  }
  beardTab() { return [this.pick("style", "beard", WORN_LIST(BEARDS)), this.dial("length", "beardLength"), this.dial("stubble", "stubble"), this.well("colour", "beardColour", HAIR_COLOURS)]; }
  eyesTab() {
    const names = { brownlight: "light brown", lightblue: "light blue", deepblue: "deep blue", bluegreen: "blue green" };
    return [this.pick("real colours", "eyes", EYES.map((name) => [name, names[name] ?? name])), this.well("any colour", "eyeColour", CLOTHES), this.dial("how much colour", "eyeColouring"), this.dial("glow", "eyeGlow"), this.dial("eyelashes", "lashes"), heading("shape"), this.shapes(["eyes"])];
  }

  clothesTab() {
    const item = OUTFITS.find(([file]) => file === this.look.outfit);
    return [
      this.pick("outfit", "outfit", OUTFITS.map(([file, label]) => [file, label]), "dress", () => setTimeout(() => this.render(), 300)), this.dial("fit", "fit", "shape", { low: -1, start: 0, show: (n) => (Math.abs(n) < 0.05 ? "normal" : n > 0 ? `loose ${Math.round(n * 100)}` : `tight ${Math.round(-n * 100)}`) }),
      item[2] && [heading("top"), this.well("colour", "shirt"), this.pick("pattern", "pattern", WORN_LIST(PATTERNS), "paint"), this.well("second colour", "shirtSecond"), this.dial("pattern size", "patternSize")],
      item[3] && [choices("picture on the front", [["", "none"], ...TATTOOS.map((name) => [name, name])], this.look.picture, (picture) => { this.change({ picture }, "dress"); setTimeout(() => this.commit(), 60); }), this.dial("picture size", "pictureSize"), row(button("my own picture", async () => { const file = await pickFile("image/*"); if (!file) return; try { await this.change({ picture: await smallPicture(file) }, "dress"); setTimeout(() => this.commit(), 60); } catch { this.say("I can’t open that picture."); } }))],
      heading("legs"), this.well("colour", "legs"), this.dial("how much colour", "legsAmount"), heading("shoes"), this.pick("", "shoes", SHOES), this.well("colour", "shoesColour"), this.dial("how much colour", "shoesAmount"),
    ];
  }

  extrasTab() {
    const worn = (title, key, list) => [heading(title), choices("", WORN_LIST(list), this.look[key], (value) => { const { orbit } = this.player; if (key === "back") { orbit.yaw = value === "none" ? 0.35 : Math.PI * 0.82; orbit.toHigh = 0.6; orbit.toFar = 3.4; } else { orbit.yaw = 0.35; orbit.toHigh = key === "neck" ? 0.84 : 0.94; orbit.toFar = key === "neck" ? 1.6 : 1.5; } this.change({ [key]: value }, key === "hat" || key === "neck" ? "dress" : "worn"); setTimeout(() => this.commit(), 60); }), this.well("colour", `${key}Colour`, CLOTHES, "worn")];
    return [worn("hat", "hat", HATS), worn("glasses", "glasses", GLASSES), worn("back", "back", BACK), worn("neck", "neck", NECK)];
  }

  physicsTab() {
    const set = (part) => { Object.assign(this.look, part); this.commit(); this.render(); }, part = (title, on, amount, label) => [heading(title), toggle("moves", this.look[on], (value) => { this.look[on] = value; this.commit(); }), this.dial(label, amount)];
    return [
      note("How hair, cloth and loose things move. Press a button below to see it."), make("div", { className: "chips" }, ...Object.entries(MOTIONS).map(([name, values]) => button(name, () => set(values)))),
      row(button("spin round", () => this.who.animator.play("charleston", { again: true })), button("jump about", () => this.who.animator.play("jacks", { again: true })), button("run", () => this.who.animator.play("sprint")), button("stop", () => this.who.animator.play(this.look.idle))),
      part("hair", "hairMoves", "hairSwing", "swing"), part("clothes", "clothesMove", "flutter", "flutter"), part("cape", "capeMoves", "capeSway", "sway"), part("balloon and other extras", "extrasMove", "extrasSwing", "swing"), heading("springs"), this.dial("bounce", "spring"), this.dial("jelly wobble", "wobble"), this.look.madeOf !== "jelly" && note("Wobble is for people made of jelly. Pick that in special."),
    ];
  }

  specialTab() { return [this.pick("made of", "madeOf", WORN_LIST(MADE_OF)), this.well("colour", "madeColour", ["#f0b429", "#e0457b", "#35b06a", "#2f6fd0", "#7b3fd0", "#19e0d0", "#ff5020", "#f4f4ef", "#101010"], "dress"), heading("fur"), this.dial("length", "fur", "dress"), this.well("colour", "furColour", HAIR_COLOURS)]; }

  movesTab() {
    const { animator } = this.who;
    return [
      this.pick("walk", "walk", WALKS, "paint", (name) => animator.play(name)), this.pick("standing still", "idle", IDLES, "paint", (name) => animator.play(name)),
      this.dial("voice", "voice", "paint", { done: () => { this.commit(); noise.talk(this.look.voice, 5); } }), this.dial("mood", "mood", "paint", { low: -1, start: 0.15 }),
      heading("try a move"), make("div", { className: "chips" }, ...EMOTES.map(([name, label]) => button(label, () => animator.play(name, { again: true, then: () => animator.play(this.look.idle) })))),
    ];
  }

  // Clicking on a part of the person goes to the right tab.
  tap(x, y) {
    const { person } = this.who, f = person.face, { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement, head = person.bone.head, spot = new THREE.Vector3();
    const on = (bone, px = 0, py = 0, pz = 0) => person.bone[bone].localToWorld(spot.set(px, py, pz)).project(this.stage.camera).clone();
    person.updateMatrixWorld(true);
    const places = [["face", "nose", on("head", 0, f.eyes - 0.035, f.front)], ["face", "mouth", on("head", 0, f.eyes - 0.072, f.front - 0.01)], ["face", "jaw and chin", on("head", 0, f.chin + 0.01, f.front - 0.02)], ["face", "forehead", on("head", 0, f.brow + 0.02, f.front - 0.02)], ["hair", "", on("head", 0, f.top, f.middle)], ["tattoos", "", on("lowerarm_l")], ["tattoos", "", on("lowerarm_r")], ["clothes", "", on("spine_02", 0, 0.05, 0.1)], ["clothes", "", on("thigh_l", 0, -0.2)], ["clothes", "", on("thigh_r", 0, -0.2)], ["clothes", "", on("foot_l")], ["clothes", "", on("foot_r")], ["body", "", on("upperarm_l")], ["body", "", on("upperarm_r")], ["body", "", on("neck_01", 0, 0.03, 0.05)]];
    for (const s of [-1, 1]) places.push(["eyes", "", on("head", s * f.apart, f.eyes, f.eyeFront)], ["face", "eyebrows", on("head", s * f.apart, f.eyes + 0.022, f.eyeFront)], ["face", "cheeks", on("head", s * f.apart * 1.2, f.eyes - 0.045, f.eyeFront - 0.01)], ["face", "ears", on("head", s * f.wide, f.eyes - 0.01, f.ears)]);
    let best = null, least = 70;
    for (const [tab, group, at] of places) {
      if (at.z > 1) continue;
      const far = Math.hypot(((at.x + 1) / 2) * w - x, ((1 - at.y) / 2) * h - y);
      if (far < least) { least = far; best = [tab, group]; }
    }
    if (best) { noise.click(); this.show(...best); }
    return Boolean(best && head);
  }
}
