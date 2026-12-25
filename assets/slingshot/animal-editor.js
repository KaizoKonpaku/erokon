// Where animals get made. Any part can be longer, rounder, stripier or gone.
import { Editor } from "../suck/editor.js";
import * as THREE from "../suck/lib/three.js";
import { BACK, GLASSES, HATS, MADE_OF, NECK } from "../suck/looks.js";
import * as noise from "../suck/noise.js";
import { button, heading, make, row, slider, toggle } from "../suck/panel.js";
import { any, borrow, cleanAnimal, IDLING, PLAIN, randomAnimal, TRICKS } from "./animal-kit.js";
import { animalLook, CALLS, COATS, FEET, GAITS, HORNS, KINDS, MANES, NOSES, PATTERNS, PUPILS, SHAPES, TAILS, WEAR } from "./animals.js";

// view: the part the camera looks at, and how far away it is, compared to the size of the animal.
const TABS = {
  mine: { view: ["spine_01", 2.1], keys: [] }, body: { view: ["spine_01", 1.9], keys: ["stand", "size"], groups: ["body"] }, legs: { view: ["calf_l", 1.6], keys: ["feet", "split", "web"], groups: ["legs"] },
  neck: { view: ["neck_02", 1.4], keys: ["mane"], groups: ["neck"] }, head: { view: ["head", 0.95], keys: [], groups: ["head"] }, snout: { view: ["head", 0.8], keys: ["nose"], groups: ["snout"] }, ears: { view: ["head", 0.85], keys: [], groups: ["ears"] },
  eyes: { view: ["head", 0.6], keys: ["eyeColour", "eyeGlow", "eyeWhite", "pupil", "lids"], groups: ["eyes"] }, tail: { view: ["tail_02", 1.6], keys: ["tailKind"], groups: ["tail"] }, more: { view: ["head", 1.2], keys: ["horns"], groups: ["horns and more"] },
  coat: { view: ["spine_02", 1.5], keys: ["coat", "furLong", "furComb", "hairLong", "shine", "pattern", "patternSize", "patternMuch"] }, colours: { view: ["spine_01", 1.8], keys: ["main", "under", "underMuch", "second", "points", "tip", "socks", "earTips", "tailTip", "face", "mask", "patch", "eyePatch", "hair", "noseColour", "horn", "hoof", "pink"] },
  clothes: { view: ["spine_02", 1.6], keys: ["jumper", "jumperColour", "jumperSecond", "jumperPattern", "jumperSize", "boots", "bootsColour"] }, extras: { view: ["head", 1.1], keys: ["glasses", "glassesColour", "hat", "hatColour", "back", "backColour", "neck", "neckColour"] },
  special: { view: ["spine_01", 1.9], keys: ["madeOf", "madeColour"] }, moves: { view: ["spine_01", 2.1], keys: ["gait", "idle", "call", "voice", "mood", "spring"] },
};
const COLOURS = ["#f6f2e8", "#d9b077", "#b06a30", "#7a4420", "#3a2417", "#17161a", "#8d8272", "#c2551b", "#e7a89c", "#8fa05a", "#7db7e8", "#b06ad8"], CLOTHES = ["#f4f4ef", "#1c1c1e", "#c23b22", "#e8a90c", "#35b06a", "#19a7a0", "#2f6fd0", "#7b3fd0", "#e0457b", "#8a5a2c"];
const EYES = ["#6a3d18", "#1a120c", "#c98a2b", "#e8c02c", "#9bb94a", "#4f9a6a", "#7db7e8", "#6a4ab0", "#d8401c"];
const names = (list) => list.map((name) => [name, name]);

export class AnimalEditor extends Editor {
  get tabs() { return TABS; }
  get shelf() { return "pets"; }
  get tag() { return "pet1"; }
  get usual() { return animalLook(this.look.base); }
  get words() { return { saved: "saved animals", none: "No animals yet.", file: "animal" }; }
  clean(look) { return cleanAnimal(look); }
  keepMine() { this.who.keepLook?.(); }

  // ---- changing things
  // A new body takes a moment, so while a slider moves it makes rough ones, one after the other.
  remake(look, fine = 1) {
    this.wanted = { look, fine };
    this.making ??= (async () => { while (this.wanted) { const { look: next, fine: how } = this.wanted; this.wanted = null; this.who.person.fine = how; await this.who.dress(next).catch((problem) => { console.warn(problem); this.say("That didn’t work. Try something else."); }); } })().finally(() => { this.making = null; });
    return this.making;
  }
  async change(part, how) {
    const { person } = this.who;
    Object.assign(person.look, part);
    if (how === "body") await this.remake({ ...person.look }, 1);
    else if (how === "rough") await this.remake({ ...person.look }, 2.2);
    else if (how === "size") { person.reshape(part); this.who.fitCapsule(); }
    else { if (how === "worn") person.accessorise(); person.paint(); }
  }
  async wear(look) { await this.remake(look); this.commit(); this.render(); }
  async step(from, to) { if (!from.length) return; to.push(this.now); this.now = from.pop(); await this.remake(JSON.parse(this.now)); this.keepMine(); this.render(); noise.click(); }

  random(only) {
    const look = { ...this.look, shape: { ...this.look.shape } }, other = randomAnimal(only ? true : undefined);
    noise.click();
    if (!only && !this.locks.size) return this.wear({ ...other, name: look.name, size: look.size });
    for (const [tab, { keys, groups = [] }] of Object.entries(TABS)) {
      if (only ? tab !== only : this.locks.has(tab) || tab === "moves") continue;
      for (const key of keys) if (key !== "size" && key !== "stand") look[key] = other[key];
      if (groups.length) look.shape = borrow(look.shape, other.shape, groups);
    }
    if (only === "more") look.shape.horn = look.horns === "none" ? 0 : look.shape.head * (1 + Math.random() * 3);
    if (only === "clothes") Object.assign(look, { jumper: true, jumperColour: any(CLOTHES), jumperSecond: any(CLOTHES), jumperPattern: any(WEAR), jumperSize: Math.random(), boots: Math.random() < 0.6 ? 0.25 + Math.random() * 0.3 : 0, bootsColour: any(CLOTHES) });
    if (only === "extras") Object.assign(look, { hat: any(HATS), glasses: any(GLASSES), neck: any(NECK), back: any(BACK), hatColour: any(CLOTHES), glassesColour: any(CLOTHES), neckColour: any(CLOTHES), backColour: any(CLOTHES) });
    if (only === "special") Object.assign(look, { madeOf: any(MADE_OF), madeColour: any(CLOTHES) });
    if (only === "moves") Object.assign(look, { gait: any(GAITS), idle: any(IDLING)[0], call: any(CALLS), voice: Math.random(), mood: Math.random() * 2 - 1 });
    return this.wear(look);
  }

  // ---- the panel
  show(tab, group) {
    super.show(tab, group);
    const { orbit } = this.player, { person } = this.who, [bone, far] = TABS[tab].view, { reach, made } = person;
    if (!orbit) return;
    orbit.toHigh = 0.5;
    orbit.toFar = 2;
    if (!made) return;
    const big = Math.max((reach.front - reach.back) * 0.8, made.tall), close = ["head", "snout", "ears", "eyes", "extras", "more"].includes(tab) ? (made.limbs.R * 2.6 + made.limbs.snout + this.look.shape.earLong * 0.8 + this.look.shape.horn * 0.8) * 3.4 : big;
    Object.assign(orbit, { toFar: far * close + made.limbs.W * 0.5, follow: () => person.bone[bone].getWorldPosition(new THREE.Vector3()) });
    if (tab === "tail") orbit.yaw = 2.3; else if (this.behind) orbit.yaw = 0.7;
    this.behind = tab === "tail";
  }
  open(who, tab = this.tab) { super.open(who, tab); this.player.orbit.yaw = 0.75; }

  part(label, name, low, high) {
    return slider(label, this.look.shape[name], { low, high, start: this.usual.shape[name], step: high - low > 20 ? 1 : 1000, show: (n) => (high - low > 20 ? `${Math.round(n)}°` : `${Math.round((n / Math.max(Math.abs(high), Math.abs(low))) * 100)}`), input: (value) => this.change({ shape: { ...this.look.shape, [name]: value } }, "rough"), done: () => { this.change({}, "body"); this.commit(); } });
  }
  // Lengths go further than any real animal's, but the slider stays useful round the size it is now.
  dials(where) {
    const { usual, look } = this, { head, long } = usual.shape, onHead = ["head", "snout", "ears", "eyes", "horns and more"].includes(where);
    return SHAPES.filter(([, , group]) => group === where).map(([name, label, , low, high]) => this.part(label, name, low, PLAIN.has(name) ? high : Math.min(high, Math.max(look.shape[name] * 1.02, usual.shape[name] * 2.6, (onHead ? head * 4 : long) * (/Thick|foot|eye$/.test(name) ? 0.35 : 1)))));
  }
  one(label, key, list, how = "body") { return this.pick(label, key, names(list), how, () => setTimeout(() => this.render(), 30)); }
  shade(label, key, colours = COLOURS, how = "paint") { return this.well(label, key, colours, how); }

  startFrom() {
    const lists = [...new Set(Object.values(KINDS).map(([, list]) => list))];
    return lists.map((list) => make("div", { className: "chips" }, ...Object.entries(KINDS).filter(([, [, where]]) => where === list).map(([name, [label]]) => button(label, () => this.wear(animalLook(name, { name: this.look.name, size: 1 })), { pressed: this.look.base === name }))));
  }
  bodyTab() { return [this.pick("stands on", "stand", [[4, "four legs"], [2, "two legs"]], "body", (stand) => { this.change({ shape: { ...this.look.shape, upright: stand === 2 ? 62 : 0, wing: stand === 2 ? Math.max(this.look.shape.wing, this.look.shape.long * 0.5) : this.look.shape.wing } }, "body"); }), this.dial("size", "size", "size", { low: 0.2, high: 4, start: 1, show: (n) => `${n.toFixed(2)}×` }), this.dials("body")]; }
  legsTab() { return [this.one("feet", "feet", FEET), this.look.feet === "hooves" && row(toggle("split hooves", this.look.split, (split) => { this.change({ split }, "body"); this.commit(); })), this.look.feet === "bird" && row(toggle("webbed", this.look.web, (web) => { this.change({ web }, "body"); this.commit(); })), this.dials("legs")]; }
  neckTab() { return [this.one("mane", "mane", MANES), this.look.mane !== "none" && [this.dial("mane length", "hairLong"), this.shade("mane colour", "hair")], this.dials("neck")]; }
  headTab() { return [this.dials("head")]; }
  snoutTab() { return [this.one("nose", "nose", NOSES), this.shade("colour", this.look.nose === "beak" ? "horn" : "noseColour"), this.dials("snout")]; }
  earsTab() { return [this.dials("ears"), this.shade("inside", "pink")]; }
  eyesTab() { return [this.shade("colour", "eyeColour", EYES), this.pick("pupils", "pupil", names(PUPILS), "paint"), this.dial("glow", "eyeGlow"), this.dial("white round the edge", "eyeWhite"), this.dial("sleepy", "lids"), this.dials("eyes")]; }
  tailTab() { return [this.one("kind", "tailKind", TAILS), this.shade("tip", "tip"), this.dial("how much tip", "tailTip"), this.dials("tail")]; }
  moreTab() { return [this.pick("horns", "horns", names(HORNS), "body", (horns) => { const { shape } = this.look; if (horns !== "none" && shape.horn < shape.head) this.change({ shape: { ...shape, horn: shape.head * (horns === "comb" ? 1.2 : 2.6) } }, "body"); setTimeout(() => this.render(), 30); }), this.shade("colour", "horn"), this.dials("horns and more")]; }
  coatTab() { return [this.one("made of", "coat", COATS, "paint"), this.dial("length", "furLong"), this.dial("combed flat", "furComb"), this.dial("shine", "shine"), heading("pattern"), this.pick("", "pattern", names(PATTERNS), "paint"), this.shade("colour", "second"), this.dial("size", "patternSize"), this.dial("how strong", "patternMuch")]; }
  coloursTab() { return [this.shade("main", "main"), heading("underneath"), this.shade("colour", "under"), this.dial("how much", "underMuch"), heading("socks and ears"), this.shade("colour", "points"), this.dial("socks", "socks"), this.dial("ears", "earTips"), heading("face"), this.shade("colour", "face"), this.dial("how much", "mask"), heading("round the eyes"), this.shade("colour", "patch"), this.dial("how much", "eyePatch"), heading("feet"), this.shade("hooves and claws", "hoof")]; }
  clothesTab() { return [row(toggle("jumper", this.look.jumper, (jumper) => { this.change({ jumper }, "paint"); this.commit(); })), this.shade("colour", "jumperColour", CLOTHES), this.pick("pattern", "jumperPattern", names(WEAR), "paint"), this.shade("second colour", "jumperSecond", CLOTHES), this.dial("pattern size", "jumperSize"), heading("boots"), this.dial("how high", "boots"), this.shade("colour", "bootsColour", CLOTHES)]; }
  extrasTab() { return [["hat", HATS], ["glasses", GLASSES], ["neck", NECK], ["back", BACK]].map(([key, list]) => [heading(key), this.pick("", key, names(list), "worn"), this.shade("colour", `${key}Colour`, CLOTHES, "worn")]); }
  specialTab() { return [this.pick("made of", "madeOf", names(MADE_OF), "body"), this.shade("colour", "madeColour", ["#f0b429", "#e0457b", "#35b06a", "#2f6fd0", "#7b3fd0", "#19e0d0", "#ff5020", "#f4f4ef", "#101010"], "body")]; }
  movesTab() {
    const { animator } = this.who, go = (name) => animator.play(name), rest = () => animator.play(this.look.idle);
    return [
      this.pick("walk", "gait", [["walk", "like a dog"], ["heavy", "heavy"], ["hop", "hopping"], ["strut", "like a bird"], ["waddle", "waddling"]], "body", () => setTimeout(() => go("walk"), 400)), row(button("see them walk", () => go("walk")), button("trot", () => go("jog")), button("gallop", () => go("sprint")), button("stop", rest)),
      this.pick("standing still", "idle", IDLING, "paint", go), this.pick("sound", "call", names(CALLS), "paint", (name) => noise.call(name, this.look.voice)), this.dial("voice", "voice", "paint", { done: () => { this.commit(); noise.call(this.look.call, this.look.voice); } }), this.dial("mood", "mood", "paint", { low: -1, start: 0.1 }), this.dial("bouncy ears and tail", "spring", "paint"),
      heading("try a trick"), make("div", { className: "chips" }, ...TRICKS.map(([name, label]) => button(label, () => animator.play(name, { again: true, then: rest })))),
    ];
  }

  // Clicking on a part of the animal goes to the right tab.
  tap(x, y) {
    const { person } = this.who, { clientWidth: w, clientHeight: h } = this.stage.renderer.domElement, spot = new THREE.Vector3(), { made } = person;
    person.updateMatrixWorld(true);
    const at = (bone, px = 0, py = 0, pz = 0) => person.bone[bone].localToWorld(spot.set(px, py, pz)).project(this.stage.camera).clone(), nose = person.limbs.find(([name]) => name === "head")[1];
    const places = [["snout", at("head", ...nose)], ["head", at("head", 0, made.limbs.R * 0.6, made.limbs.R * 0.4)], ["neck", at("neck_02")], ["body", at("spine_02")], ["coat", at("spine_01")], ["body", at("pelvis")], ["tail", at("tail_02")], ["tail", at("tail_04")], ...["l", "r"].flatMap((s) => [["ears", at(`ear_${s}`, 0, this.look.shape.earLong * 0.5, 0)], ["legs", at(`calf_${s}`)], ["legs", at(`ball_${s}`)], ["legs", at(`lowerarm_${s}`)], ["legs", at(`hand_${s}`)]])];
    for (const lid of person.lids) places.push(["eyes", lid.getWorldPosition(spot).project(this.stage.camera).clone()]);
    let best = null, least = 80;
    for (const [tab, place] of places) { const far = Math.hypot(((place.x + 1) / 2) * w - x, ((1 - place.y) / 2) * h - y); if (place.z < 1 && far < least) { least = far; best = tab; } }
    if (best) { noise.click(); this.show(best); }
    return Boolean(best);
  }
}
