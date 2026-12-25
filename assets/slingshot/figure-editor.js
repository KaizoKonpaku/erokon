// Where models people bring get shaped and dressed, when they have bones like a person.
import { Editor } from "../suck/editor.js";
import * as THREE from "../suck/lib/three.js";
import { BACK, GLASSES, HATS, MADE_OF, NECK } from "../suck/looks.js";
import * as noise from "../suck/noise.js";
import { button, choices, heading, make, note, slider, swatches } from "../suck/panel.js";
import { cleanFigure, FIGURE_DIALS, freshFigure, planOf, randomFigure } from "./figure.js";
import { any, PAINTS } from "./things.js";

const inGroup = (group) => FIGURE_DIALS.filter(([, , where]) => where === group).map(([key]) => key);
// view: how high up the camera looks, and how far away it is.
const TABS = {
  mine: { view: [0.52, 3.6], keys: [] }, body: { view: [0.56, 3.5], keys: inGroup("body") }, arms: { view: [0.64, 3], keys: inGroup("arms") }, legs: { view: [0.3, 2.9], keys: inGroup("legs") },
  colours: { view: [0.54, 3.4], keys: ["tint", "tintMuch", "paints"] }, extras: { view: [0.84, 1.9], keys: ["hat", "hatColour", "hatSize", "glasses", "glassesColour", "neck", "neckColour", "back", "backColour"] },
  special: { view: [0.54, 3.5], keys: ["madeOf", "madeColour"] }, moves: { view: [0.52, 3.9], keys: ["walk", "idle", "voice", "mood", "hairSwing", "capeSway"] },
};
const PRESETS = {
  "as it came": {}, "big head": { headSize: 1.9 }, small: { size: 0.5 }, giant: { size: 2.6 }, lanky: { armLong: 1.55, legLong: 1.6, armThick: 0.75, legThick: 0.75, bodyThick: 0.85, neckLong: 1.4 }, strong: { shoulders: 1.4, armThick: 1.9, bodyThick: 1.2, legThick: 1.35, handSize: 1.35, headSize: 0.85, neckLong: 0.8 },
  cartoon: { headSize: 1.95, legLong: 0.62, armLong: 0.72, bodyLong: 0.8, handSize: 1.35, footSize: 1.4, neckLong: 0.5 }, "huge hands": { handSize: 2.8, armThick: 1.4 }, "huge feet": { footSize: 2.6 }, "long neck": { neckLong: 2.5 }, "gorilla arms": { armLong: 1.7, armThick: 1.7, shoulders: 1.3, legLong: 0.75, handSize: 1.6 },
  gold: { madeOf: "gold", madeColour: "#f0b429" }, chrome: { madeOf: "chrome" }, stone: { madeOf: "stone" }, jelly: { madeOf: "jelly", madeColour: "#e0457b" },
};
const names = (list) => list.map((name) => [name, name]);

export class FigureEditor extends Editor {
  get tabs() { return TABS; }
  get shelf() { return "figures"; }
  get tag() { return "figure1"; }
  get usual() { return freshFigure(); }
  get words() { return { saved: "saved looks", none: "Nothing yet.", file: "model" }; }
  clean(look) { return cleanFigure(look); }
  keepMine() { this.who.keepLook?.(); }
  open(who, tab = this.tab) { this.paint = 0; super.open(who, tab); }

  async change(part, how) {
    const { person } = this.who;
    if (how !== "worn") return super.change(part, how);
    Object.assign(person.look, part);
    person.accessorise();
  }
  // A look from somewhere else also fits the model that's here now.
  async wear(look) { const known = look.model && (await planOf(look.model).then(() => true, () => false)); return super.wear(known ? look : { ...look, model: this.look.model }); }

  random(only) {
    noise.click();
    const other = randomFigure(this.look), look = { ...this.look };
    if (!only && !this.locks.size) return this.wear(other);
    for (const [tab, { keys }] of Object.entries(TABS)) if (only ? tab === only : !this.locks.has(tab) && tab !== "moves") for (const key of keys) look[key] = other[key];
    if (only === "colours") Object.assign(look, { tintMuch: Math.random() < 0.3 ? Math.random() * 0.6 : 0, paints: this.who.person.plan.materials.slice(0, 24).map((_, n) => [n, any(PAINTS), Math.random() < 0.6 ? 0.35 + Math.random() * 0.65 : 0]).filter(([, , much]) => much) });
    if (only === "extras") Object.assign(look, { hat: any(HATS), glasses: any(GLASSES), neck: any(NECK), back: any(BACK), hatSize: 0.3 + Math.random() * 0.5 });
    if (only === "special") Object.assign(look, { madeOf: any(MADE_OF), madeColour: any(PAINTS) });
    return this.wear(this.clean(look));
  }

  // ---- the panel
  show(tab, group) {
    super.show(tab, group);
    const { orbit } = this.player, { person } = this.who;
    if (!orbit || !person.plan) return;
    // Small ones are looked at from closer by.
    orbit.toFar *= person.grown * (tab === "extras" ? Math.max(1, this.look.headSize * 0.8) : 1);
    if (tab === "extras" && this.look.back !== "none" && this.onBack) orbit.yaw = 2.6; else if (this.behind) orbit.yaw = 0.35;
    this.behind = tab === "extras" && this.onBack;
  }
  dials(group) { return FIGURE_DIALS.filter(([, , where]) => where === group).map(([key, label, , low, high]) => this.dial(label, key, "shape", { low, high, show: (n) => `${n.toFixed(2)}×` })); }

  startFrom() { return make("div", { className: "chips" }, ...Object.entries(PRESETS).map(([label, part]) => button(label, () => this.wear({ ...(label === "as it came" || part.madeOf ? freshFigure() : { ...this.look, ...Object.fromEntries(FIGURE_DIALS.map(([key]) => [key, 1])), madeOf: "skin" }), size: 1, ...part, model: this.look.model, name: this.look.name })))); }
  bodyTab() { return [this.dial("size", "size", "shape", { low: 0.2, high: 4, start: 1, show: (n) => `${n.toFixed(2)}×` }), this.dials("body")]; }
  armsTab() { return this.dials("arms"); }
  legsTab() { return this.dials("legs"); }
  coloursTab() {
    const { materials } = this.who.person.plan, list = materials.slice(0, 24), n = Math.min(this.paint, list.length - 1), [, colour = "#e0457b", much = 0] = this.look.paints.find(([i]) => i === n) ?? [];
    const label = ({ name }, i) => (name || "").replace(/\(?instance\)?/gi, "").replace(/^[NF]\d+_\d+_\d+_/, "").replace(/[_.]+/g, " ").trim().slice(0, 22).toLowerCase() || `part ${i + 1}`;
    const set = (next) => { const now = this.look.paints.find(([i]) => i === n) ?? [n, colour, 0]; this.change({ paints: [...this.look.paints.filter(([i]) => i !== n), [n, next.colour ?? now[1], next.much ?? (next.colour && !now[2] ? 0.85 : now[2])]].sort(([a], [b]) => a - b) }, "paint"); };
    return [
      heading("all over"), this.well("colour", "tint", PAINTS), this.dial("how much", "tintMuch"),
      heading("one part at a time"), choices("", list.map((material, i) => [i, label(material, i)]), n, (i) => { this.paint = i; this.render(); }),
      swatches("colour", colour, { colours: PAINTS, input: (next) => set({ colour: next }), done: () => { this.commit(); this.render(); } }), slider("how much", much, { start: 0, input: (next) => set({ much: next }), done: () => this.commit() }),
    ];
  }
  extrasTab() {
    const list = (key, values) => [heading(key), this.pick("", key, names(values), "worn", (value) => { this.onBack = key === "back" && value !== "none"; setTimeout(() => this.show("extras"), 30); }), this.look[key] !== "none" && this.well("colour", `${key}Colour`, PAINTS, "worn")];
    return [list("hat", HATS), this.look.hat !== "none" && this.dial("size", "hatSize", "worn"), list("glasses", GLASSES), list("neck", NECK), list("back", BACK)];
  }
  specialTab() { return [this.pick("made of", "madeOf", MADE_OF.map((name) => [name, name === "skin" ? "as it came" : name]), "dress"), this.well("colour", "madeColour", ["#f0b429", "#e0457b", "#35b06a", "#2f6fd0", "#7b3fd0", "#19e0d0", "#ff5020", "#f4f4ef", "#101010"], "dress")]; }
  movesTab() {
    const { strands } = this.who.person;
    return [strands.length > 0 && this.dial("how loose the hair is", "hairSwing"), this.look.back === "cape" && this.dial("how much the cape moves", "capeSway"), !strands.length && note("If a model has bones in its hair, that swings too."), ...super.movesTab()];
  }

  // Clicking on a part goes to the right tab.
  tap(x, y) {
    const { person } = this.who, { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement, spot = new THREE.Vector3();
    person.updateMatrixWorld(true);
    let best = null, least = 80;
    const add = (tab, bone, up = 0) => { const at = person.bone[bone].localToWorld(spot.set(0, up, 0)).project(this.stage.camera), far = Math.hypot(((at.x + 1) / 2) * w - x, ((1 - at.y) / 2) * h - y); if (at.z < 1 && far < least) { least = far; best = tab; } };
    add("extras", "head", person.plan.face.top * 0.5 * this.look.headSize); add("extras", "head", person.plan.face.top * this.look.headSize);
    for (const bone of ["spine_01", "spine_03", "neck_01"]) add("body", bone);
    for (const s of ["l", "r"]) { for (const bone of ["lowerarm", "hand"]) add("arms", `${bone}_${s}`); for (const bone of ["calf", "foot", "ball"]) add("legs", `${bone}_${s}`); }
    if (best) { noise.click(); this.show(best); }
    return Boolean(best);
  }
}
