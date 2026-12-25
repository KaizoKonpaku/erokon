// Where things get a face. Any object, or any model you bring, turns into somebody here.
import { Editor } from "../suck/editor.js";
import * as THREE from "../suck/lib/three.js";
import { GLASSES, HATS, MADE_OF, NECK } from "../suck/looks.js";
import * as noise from "../suck/noise.js";
import { button, heading, make, note, row, slider } from "../suck/panel.js";
import { TRICKS } from "./thing.js";
import { any, BACKS, BROWS, CALLS, cleanThing, DIALS, EYES, FEET, freshThing, GAITS, HANDS, IDLES, KINDS_OF_THINGS, MOUTHS, NOSES, PAINTS, PATTERNS, randomThing, THINGS } from "./things.js";

const inGroup = (...groups) => DIALS.filter(([, , group]) => groups.includes(group)).map(([key]) => key);
// view: how high up the camera looks, and how much of it fits in the picture.
const TABS = {
  mine: { view: [0.5, 1], keys: [] }, shape: { view: [0.5, 1], keys: ["size", ...inGroup("shape", "feel")] }, eyes: { view: ["eyes", 0.62], keys: ["eyes", "eyeColour", "brows", "browColour", ...inGroup("eyes")] }, mouth: { view: ["mouth", 0.62], keys: ["mouth", "mouthColour", "teethColour", "nose", "noseColour", ...inGroup("mouth")] },
  arms: { view: [0.5, 0.95], keys: ["gloves", "armColour", "gloveColour", ...inGroup("arms")] }, legs: { view: [0.22, 0.8], keys: ["shoes", "legColour", "shoeColour", "soleColour", ...inGroup("legs")] },
  colours: { view: [0.55, 0.95], keys: ["tint", "tintMuch", "pattern", "patternColour", "patternSize", "patternMuch"] }, extras: { view: [0.72, 0.85], keys: ["hat", "hatColour", "hatSize", "glasses", "glassesColour", "neck", "neckColour", "back", "backColour"] },
  special: { view: [0.5, 1], keys: ["madeOf", "madeColour"] }, moves: { view: [0.5, 1.15], keys: ["gait", "idle", "call", "voice", "mood"] },
};
const IRIS = ["#3b7fc4", "#4f9a6a", "#6a3d18", "#e8a90c", "#c23b22", "#7b3fd0", "#e0457b", "#19a7a0", "#8d9299", "#1c1c1e"];
// These only mean something on the thing they're for, so random stays close to what's normal there.
const PLACES = ["eyeHigh", "eyeApart", "mouthHigh", "mouthWide", "armHigh", "faceSide"];
const names = (list) => list.map((name) => [name, name]);

export class ThingEditor extends Editor {
  get tabs() { return TABS; }
  get shelf() { return "things"; }
  get tag() { return "thing1"; }
  get usual() { return freshThing(this.look.thing); }
  get words() { return { saved: "saved things", none: "Nothing yet.", file: "thing" }; }
  clean(look) { return cleanThing(look); }
  keepMine() { this.who.keepLook?.(); }

  async change({ eyeColouring, ...part }, how) {
    const { person } = this.who;
    if (how === "dress") return super.change(part, how);
    if (how === "shape") { person.reshape(part); this.who.fitCapsule(); } else if (how === "worn") { Object.assign(person.look, part); person.accessorise(); person.paint(); } else person.paint(part);
  }

  random(only) {
    noise.click();
    const other = randomThing(only ? true : undefined), { usual } = this, look = { ...this.look };
    if (!only && !this.locks.size && look.thing !== "own") return this.wear({ ...other, name: look.name, size: look.size });
    for (const [tab, { keys }] of Object.entries(TABS)) {
      if (only ? tab !== only : this.locks.has(tab) || tab === "moves") continue;
      for (const key of keys) if (key !== "size") look[key] = PLACES.includes(key) ? usual[key] + (Math.random() - 0.5) * 0.24 * (key === "faceSide" ? 0.3 : usual[key] + 0.2) : other[key];
    }
    if (only === "shape") for (const key of ["taper", "bulge", "square", "twist", "lean"]) look[key] = Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 1.8;
    if (only === "extras") Object.assign(look, { hat: any(HATS), glasses: any(GLASSES), neck: any(NECK), back: any(BACKS), hatSize: Math.random() });
    if (only === "colours") Object.assign(look, { tintMuch: Math.random(), pattern: any(PATTERNS), patternSize: Math.random() });
    if (only === "special") Object.assign(look, { madeOf: any(MADE_OF), madeColour: any(PAINTS) });
    if (only === "arms" || only === "legs") Object.assign(look, only === "arms" ? { gloves: any(HANDS.slice(0, 3)), arms: 0.15 + Math.random() * 0.75, armThick: Math.random(), handSize: Math.random() } : { shoes: any(FEET.slice(0, 3)), shoeColour: any(PAINTS), legs: 0.1 + Math.random() * 0.75, legThick: Math.random(), footSize: Math.random() });
    if (only === "moves") Object.assign(look, { gait: any(GAITS), idle: any(IDLES)[0], call: any(CALLS), voice: Math.random(), mood: Math.random() * 2 - 1 });
    return this.wear(this.clean(look));
  }

  // ---- the panel
  show(tab, group) {
    super.show(tab, group);
    const { orbit } = this.player, { person } = this.who, { lay } = person;
    if (!orbit || !lay) return;
    const [place, near] = TABS[tab].view, size = this.look.size, top = lay.up + lay.H, wide = Math.max(lay.W, lay.D) + (lay.reaches ? 0.4 : 0), close = typeof place === "string", big = close ? Math.max(lay.S * 1.25, 0.5) : Math.max(top * 1.12, wide * 1.05) + 0.15;
    const high = place === "eyes" ? lay.up + this.look.eyeHigh * lay.H : place === "mouth" ? lay.up + this.look.mouthHigh * lay.H : top * place;
    Object.assign(orbit, { toHigh: 0.5, toFar: (big * near * 2.1 + lay.D / 2) * size, follow: () => { const at = person.getWorldPosition(new THREE.Vector3()); at.y += high * size; return at; } });
    if (tab === "extras" && this.look.back !== "none" && this.onBack) orbit.yaw = 2.6; else if (this.behind) orbit.yaw = 0.35;
    this.behind = tab === "extras" && this.onBack;
  }

  // Every slider of a group, except the ones that are somewhere else already.
  dials(group, skip = []) {
    return DIALS.filter(([key, , where]) => where === group && !skip.includes(key)).map(([key, label, , low, high]) => this.dial(label, key, "shape", { low, high }));
  }
  one(label, key, list, how = "shape") { return this.pick(label, key, names(list), how, () => setTimeout(() => this.render(), 30)); }
  shade(label, key, colours = PAINTS, how = "paint") { return this.well(label, key, colours, how); }

  startFrom() {
    return KINDS_OF_THINGS.map((where) => make("div", { className: "chips" }, ...Object.entries(THINGS).filter(([, [, list]]) => list === where).map(([thing, [label]]) => button(label, () => this.wear({ ...freshThing(thing), name: this.look.name }), { pressed: this.look.thing === thing }))));
  }
  shapeTab() {
    const own = this.look.thing === "own", turned = (key, value) => { this.change({ [key]: value }, "dress"); setTimeout(() => { this.commit(); this.render(); }, 200); };
    return [
      own && [note("If your model faces the wrong way, turn it round here."), slider("turn", this.look.turn, { low: -180, high: 180, step: 5, start: 0, show: (n) => `${Math.round(n)}°`, input: (turn) => this.change({ turn }, "dress"), done: () => this.commit() }), row(...[[0, "standing"], [90, "tip forward"], [180, "upside down"], [270, "tip back"]].map(([upright, label]) => button(label, () => turned("upright", upright), { pressed: this.look.upright === upright })))],
      this.dial("size", "size", "shape", { low: 0.2, high: 4, start: 1, show: (n) => `${n.toFixed(2)}×` }), this.dials("shape"), heading("feel"), this.dials("feel"),
    ];
  }
  eyesTab() {
    const { eyes, brows } = this.look;
    return [this.one("", "eyes", EYES), ["round", "one", "buttons"].includes(eyes) && this.shade("colour", "eyeColour", IRIS), this.dials("eyes", ["round", "one"].includes(eyes) ? [] : ["lids"]), heading("eyebrows"), this.one("", "brows", BROWS), brows !== "none" && this.shade("colour", "browColour")];
  }
  mouthTab() {
    const { mouth, nose } = this.look;
    return [this.one("", "mouth", MOUTHS), mouth !== "none" && this.shade(mouth === "moustache" ? "mouth" : "colour", "mouthColour"), mouth === "moustache" && this.shade("moustache", "browColour"), ["teeth", "fangs", "open"].includes(mouth) && this.shade("teeth", "teethColour", ["#fbf8ef", "#f0b429", "#1c1c1e", "#19e0d0", "#c23b22", "#c9ced6"]), this.dials("mouth", ["noseSize"]), heading("nose"), this.one("", "nose", NOSES), nose !== "none" && [this.dial("size", "noseSize", "shape"), this.shade("colour", "noseColour")]];
  }
  armsTab() { return [this.dials("arms"), this.shade("arms", "armColour"), heading("hands"), this.one("", "gloves", HANDS), ["gloves", "boxing gloves"].includes(this.look.gloves) && this.shade("colour", "gloveColour")]; }
  legsTab() { return [this.dials("legs"), this.shade("legs", "legColour"), heading("feet"), this.one("", "shoes", FEET), ["shoes", "boots"].includes(this.look.shoes) && [this.shade("shoes", "shoeColour"), this.shade("soles and laces", "soleColour")]]; }
  coloursTab() { return [this.shade("paint", "tint"), this.dial("how much paint", "tintMuch"), heading("pattern"), this.pick("", "pattern", names(PATTERNS), "paint"), this.shade("colour", "patternColour"), this.dial("size", "patternSize"), this.dial("how strong", "patternMuch")]; }
  extrasTab() {
    const list = (key, values) => [heading(key), this.pick("", key, names(values), "worn", (value) => { this.onBack = key === "back" && value !== "none"; setTimeout(() => this.show("extras"), 30); }), this.look[key] !== "none" && this.shade("colour", `${key}Colour`, PAINTS, "worn")];
    return [list("hat", HATS), this.look.hat !== "none" && this.dial("size", "hatSize", "worn"), list("glasses", GLASSES), list("neck", NECK), list("back", BACKS)];
  }
  specialTab() { return [this.pick("made of", "madeOf", names(MADE_OF).map(([key]) => [key, key === "skin" ? "itself" : key]), "dress"), this.shade("colour", "madeColour", ["#f0b429", "#e0457b", "#35b06a", "#2f6fd0", "#7b3fd0", "#19e0d0", "#ff5020", "#f4f4ef", "#101010"], "dress")]; }
  movesTab() {
    const { animator } = this.who, go = (name) => animator.play(name), rest = () => animator.play(this.look.idle);
    return [
      this.pick("walk", "gait", [["walk", "normal"], ["waddle", "waddling"], ["hop", "hopping"], ["heavy", "heavy"], ["roll", "rolling"], ["float", "floating"]], "shape", () => setTimeout(() => go("walk"), 400)), row(button("see them walk", () => go("walk")), button("run", () => go("jog")), button("faster", () => go("sprint")), button("stop", rest)),
      this.pick("standing still", "idle", IDLES, "paint", go), this.pick("sound", "call", names(CALLS), "paint", (name) => noise.call(name, this.look.voice)), this.dial("voice", "voice", "paint", { done: () => { this.commit(); noise.call(this.look.call, this.look.voice); } }), this.dial("mood", "mood", "paint", { low: -1, start: 0.3 }),
      heading("try a trick"), make("div", { className: "chips" }, ...TRICKS.map(([name, label]) => button(label, () => animator.play(name, { again: true, then: rest })))),
    ];
  }

  // Clicking on a part goes to the right tab.
  tap(x, y) {
    const { person } = this.who, { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement, { lay, face, holders } = person, spot = new THREE.Vector3(), places = [];
    person.updateMatrixWorld(true);
    const add = (tab, object, px = 0, py = 0, pz = 0) => places.push([tab, object.localToWorld(spot.set(px, py, pz)).project(this.stage.camera).clone()]);
    for (const { eye } of face.eyes) add("eyes", eye);
    if (this.look.mouth !== "none") add("mouth", face.group, face.aside, lay.up + this.look.mouthHigh * lay.H, person.seen.front.at(face.aside, this.look.mouthHigh * lay.H));
    if (this.look.hat !== "none") add("extras", holders.hat.holder, 0, lay.S * 0.12, 0);
    for (const s of ["l", "r"]) { if (lay.reaches) for (const bone of ["lowerarm", "hand"]) add("arms", person.bone[`${bone}_${s}`]); if (lay.walks) for (const bone of ["calf", "ball"]) add("legs", person.bone[`${bone}_${s}`]); }
    for (const bone of ["spine_01", "spine_03", "head"]) add(bone === "head" ? "colours" : "shape", person.bone[bone]);
    let best = null, least = 70;
    for (const [tab, place] of places) { const far = Math.hypot(((place.x + 1) / 2) * w - x, ((1 - place.y) / 2) * h - y) * (tab === "shape" || tab === "colours" ? 1.6 : 1); if (place.z < 1 && far < least) { least = far; best = tab; } }
    if (best) { noise.click(); this.show(best); }
    return Boolean(best);
  }
}
