// The keyboard: its case, its keys and the light under them. One key is one unit wide.
import * as THREE from "../suck/lib/three.js";

const { clamp, lerp } = THREE.MathUtils;
// How high a cap is, which depends on its shape.
export let CAP = 0.42;
export const REST = 0.08;
const HOLE = 0.39;
const SHAPES = {
  classic: { high: 0.42, corner: 0.09, inW: 0.12, inD: 0.125, top: 0.12, dish: 0.035, back: -0.03, round: 0.075, word: 1 },
  low: { high: 0.25, corner: 0.1, inW: 0.045, inD: 0.045, top: 0.1, dish: 0.012, back: 0, round: 0.05, word: 1.12 },
  tall: { high: 0.58, corner: 0.1, inW: 0.15, inD: 0.15, top: 0.2, dish: 0.05, back: -0.035, round: 0.12, word: 0.88 },
  round: { high: 0.42, corner: 0.44, inW: 0.05, inD: 0.05, top: 0.4, dish: 0.06, back: 0, round: 0.065, word: 0.84 },
};

const mac = /mac|iphone|ipad/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? "");
const letters = (row) => [...row].map((letter) => [`Key${letter}`, letter]);
const digits = [..."1234567890"].map((digit) => [`Digit${digit}`, digit]);
const ROWS = [
  [["Backquote", "`"], ...digits, ["Minus", "-"], ["Equal", "="], ["Backspace", "delete", 2]],
  [["Tab", "tab", 1.5], ...letters("QWERTYUIOP"), ["BracketLeft", "["], ["BracketRight", "]"], ["Backslash", "\\", 1.5]],
  [["CapsLock", "caps", 1.75], ...letters("ASDFGHJKL"), ["Semicolon", ";"], ["Quote", "'"], ["Enter", mac ? "return" : "enter", 2.25]],
  [["ShiftLeft", "shift", 2.25], ...letters("ZXCVBNM"), ["Comma", ","], ["Period", "."], ["Slash", "/"], ["ShiftRight", "shift", 2.75]],
  [["ControlLeft", "ctrl", 1.25], [mac ? "AltLeft" : "MetaLeft", mac ? "opt" : "win", 1.25], [mac ? "MetaLeft" : "AltLeft", mac ? "cmd" : "alt", 1.25], ["Space", "", 6.25], [mac ? "MetaRight" : "AltRight", mac ? "cmd" : "alt", 1.25], [mac ? "AltRight" : "MetaRight", mac ? "opt" : "win", 1.25], ["ContextMenu", "fn", 1.25], ["ControlRight", "ctrl", 1.25]],
];
// The small one, for phones: five big keys across, and still every letter.
const POCKET = [digits.slice(0, 5), digits.slice(5), letters("QWERT"), letters("YUIOP"), letters("ASDFG"), [...letters("HJKL"), ["Semicolon", ";"]], letters("ZXCVB"), [...letters("NM"), ["Comma", ","], ["Period", "."], ["Slash", "/"]], [["Space", "", 5]]];
const LEFT = new Set([..."QWERTASDFGZXCVB"].map((letter) => `Key${letter}`).concat([..."12345"].map((digit) => `Digit${digit}`), "Backquote"));

export const SETS = {
  middle: (key) => /^Key[ASDFGHJKL]$/.test(key.code),
  letters: (key) => key.code.startsWith("Key"),
  numbers: (key) => /^(Key|Digit)/.test(key.code),
  everything: (key) => key.wide === 1,
};

// ---- shapes
const corner = 7;
const ring = (w, d, most, y, z = 0) => {
  const points = [], r = Math.min(most, w, d);
  for (const [sx, sz, start] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) {
    for (let i = 0; i < corner; i += 1) { const a = ((start + i / (corner - 1)) * Math.PI) / 2; points.push([sx * (w - r) + Math.cos(a) * r, y, sz * (d - r) + Math.sin(a) * r + z]); }
  }
  return points;
};
const capShapes = new Map();
export const capShape = (wide, style = "classic") => {
  const name = `${style}-${wide}`;
  if (capShapes.has(name)) return capShapes.get(name);
  const { high, corner: r, inW, inD, top, dish, back, round } = SHAPES[style], w = wide / 2 - 0.045, d = 0.455, rings = [];
  rings.push(ring(w, d, r, 0), ring(w - 0.012, d - 0.012, r, 0.05));
  for (let i = 0; i <= 5; i += 1) {
    const a = (i / 5) * (Math.PI / 2), out = round * Math.sin(a), y = high - round + out, inside = round * (1 - Math.cos(a));
    const t = (high - round) / high;
    rings.push(ring(w - inW * t - inside, d - inD * t - inside, top, y, back * (y / high)));
  }
  const topW = w - inW - round * 0.8, topD = d - inD - round * 0.8;
  for (const s of [0.8, 0.55, 0.28]) rings.push(ring(topW * s + (w - 0.45) * (1 - s) * 0.4, topD * s, top * s, high - dish * (1 - s * s), back));
  const at = rings.flat(2), index = [], n = corner * 4;
  for (let k = 0; k < rings.length - 1; k += 1) for (let i = 0; i < n; i += 1) { const a = k * n + i, b = k * n + ((i + 1) % n), c = a + n, e = b + n; index.push(a, c, b, b, c, e); }
  const last = (rings.length - 1) * n, middle = at.length / 3;
  at.push(0, high - dish, back);
  for (let i = 0; i < n; i += 1) index.push(last + i, middle, last + ((i + 1) % n));
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  capShapes.set(name, shape);
  return shape;
};
const rounded = (path, x, y, w, d, r) => {
  path.moveTo(x - w + r, y - d);
  path.lineTo(x + w - r, y - d); path.quadraticCurveTo(x + w, y - d, x + w, y - d + r);
  path.lineTo(x + w, y + d - r); path.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  path.lineTo(x - w + r, y + d); path.quadraticCurveTo(x - w, y + d, x - w, y + d - r);
  path.lineTo(x - w, y - d + r); path.quadraticCurveTo(x - w, y - d, x - w + r, y - d);
  return path;
};
const slab = (shape, deep, top, bevel = 0) => {
  const made = new THREE.ExtrudeGeometry(shape, { depth: deep - bevel * 2, curveSegments: 6, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 4 });
  made.rotateX(-Math.PI / 2);
  made.computeBoundingBox();
  made.translate(0, top - made.boundingBox.max.y, 0);
  return made;
};

// ---- what a cap can be made of
const plastic = (color, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.5, ...more });
const SKINS = {
  paper: { cap: plastic("#efece2"), ink: "dark" },
  dark: { cap: plastic("#46464b"), ink: "light" },
  red: { cap: plastic("#ff4a30"), ink: "light" },
  tin: { cap: new THREE.MeshStandardMaterial({ color: "#c9ced6", metalness: 0.85, roughness: 0.3 }), ink: "dark" },
  gold: { cap: new THREE.MeshStandardMaterial({ color: "#ffc42a", metalness: 0.75, roughness: 0.22, emissive: "#a86200", emissiveIntensity: 0.4 }), ink: "dark" },
  ice: { cap: plastic("#a8e6ff", { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: "#2b8fc4", emissiveIntensity: 0.25 }), ink: "dark" },
  bomb: { cap: plastic("#e3170a", { roughness: 0.3, emissive: "#ff1a00", emissiveIntensity: 0.2 }), ink: "light" },
  clock: { cap: plastic("#5fe0a0", { emissive: "#0d9a58", emissiveIntensity: 0.25 }), ink: "dark" },
  heart: { cap: plastic("#ff7eb6", { emissive: "#d11a6b", emissiveIntensity: 0.22 }), ink: "dark" },
  bolt: { cap: plastic("#9a6bff", { emissive: "#5a22ff", emissiveIntensity: 0.4 }), ink: "light" },
  strong: { cap: plastic("#ff9b2f", { emissive: "#d85a00", emissiveIntensity: 0.25 }), ink: "dark" },
  runner: { cap: plastic("#c9f24d", { emissive: "#7fae00", emissiveIntensity: 0.2 }), ink: "dark" },
  toe: { cap: plastic("#fff3a8", { emissive: "#ffb800", emissiveIntensity: 0.55 }), ink: "dark" },
  heat0: { cap: plastic("#3ecf7a"), ink: "dark" }, heat1: { cap: plastic("#b6d94a"), ink: "dark" }, heat2: { cap: plastic("#ffd23e"), ink: "dark" }, heat3: { cap: plastic("#ff9a3d"), ink: "dark" }, heat4: { cap: plastic("#ff4a30"), ink: "light" },
  many0: { cap: plastic("#ff4a30"), ink: "light" }, many1: { cap: plastic("#ffd23e"), ink: "dark" }, many2: { cap: plastic("#3a7bff"), ink: "light" }, many3: { cap: plastic("#22b573"), ink: "light" }, many4: { cap: plastic("#f7f5ec"), ink: "dark" },
};
const HOME = ["paper", "dark", "red", "many0", "many1", "many2", "many3", "many4"];
const FINISHES = {
  matt: { roughness: 0.46, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.5 },
  shiny: { roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 },
  metal: { roughness: 0.3, metalness: 0.85, clearcoat: 0.3, clearcoatRoughness: 0.3 },
  jelly: { roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 },
};
const bright = (colour) => { const { r, g, b } = new THREE.Color(colour); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
let studio = null;
export const polishCaps = (around) => { studio = around; for (const name of ["tin", "gold"]) Object.assign(SKINS[name].cap, { envMap: around, envMapIntensity: 1.5, needsUpdate: true }); };
const shine = (material, metal, much = 1.4) => { const around = metal ? studio : null; if (material.envMap !== around) { material.envMap = around; material.needsUpdate = true; } material.envMapIntensity = metal ? much : 1; };

// What the light under the keys does while nothing else happens. Each one sets a colour.
const TAU = Math.PI * 2, scatter = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const GLOWS = {
  mood: (key, t, { mood }, to) => { const breath = 0.5 + 0.5 * Math.sin(t * 1.3 - key.x * 0.32 + key.z * 0.5); to.setHSL((((t * 0.12 + key.x * 0.035 + key.z * 0.03) % 1) + 1) % 1, clamp(mood, 0, 1) * 0.95, 0.5).multiplyScalar(0.1 + breath * 0.12 + mood * 0.42); },
  rainbow: (key, t, { mood }, to) => { to.setHSL((((t * 0.14 - key.x * 0.055 + key.z * 0.04) % 1) + 1) % 1, 0.95, 0.5).multiplyScalar(0.42 + mood * 0.3); },
  waves: (key, t, { tint, mood }, to) => { to.copy(tint).multiplyScalar(0.06 + (0.5 + 0.5 * Math.sin(key.x * 0.75 + key.z * 0.35 - t * 2.2)) ** 3 * (0.75 + mood * 0.4)); },
  swirl: (key, t, { mood }, to) => { to.setHSL((((Math.atan2(key.z * 1.8, key.x) / TAU + t * 0.16 + Math.hypot(key.x, key.z) * 0.03) % 1) + 1) % 1, 0.9, 0.5).multiplyScalar(0.4 + mood * 0.35); },
  rain: (key, t, { tint, mood, deep }, to) => { const column = Math.round(key.x), d = (t * (0.45 + scatter(column) * 0.4) + scatter(column + 40)) % 1.4, near = Math.max(0, 1 - Math.abs(key.z - lerp(-deep - 0.4, deep + 0.4, d)) / 1.3); to.copy(tint).multiplyScalar(0.05 + near * near * (1 + mood * 0.5)); },
  fire: (key, t, { mood, deep }, to) => { const lick = Math.sin(t * 7 + scatter(key.at) * 30) * 0.5 + Math.sin(t * 11.3 + key.x * 3) * 0.3, high = clamp((key.z + deep) / (deep * 2 - 0.6) + lick * 0.22, 0.03, 1); to.setRGB(high * 1.1, high * high * 0.42, high ** 4 * 0.1).multiplyScalar(0.8 + mood * 0.4); },
  breathe: (key, t, { tint, mood }, to) => { to.copy(tint).multiplyScalar(0.08 + (0.5 + 0.5 * Math.sin(t * 1.5)) ** 2 * (0.6 + mood * 0.4)); },
  beat: (key, t, { tint, mood, beat, half }, to) => { const b = beat ?? t * 1.9, hit = (1 - (b % 1)) ** 3, bar = Math.abs(key.x) / half < 0.25 + hit * 0.9 ? 1 : 0.12; to.copy(tint).multiplyScalar(0.05 + hit * bar * (0.85 + mood * 0.5)); },
  off: (key, t, { mood }, to) => { to.setRGB(0, 0, 0).addScalar(mood > 0.9 ? 0.12 : 0); },
};

// Light and dark stripes that take on the colour of whatever they are put on.
const grain = () => {
  const sheet = document.createElement("canvas"), pen = Object.assign(sheet, { width: 1024, height: 256 }).getContext("2d");
  pen.fillStyle = "#e8e8e8";
  pen.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 90; i += 1) {
    const y = scatter(i) * 256, dark = scatter(i + 200) < 0.6;
    pen.strokeStyle = dark ? `rgba(60,60,60,${0.08 + scatter(i + 7) * 0.24})` : "rgba(255,255,255,.35)";
    pen.lineWidth = 0.6 + scatter(i + 90) * 3;
    pen.beginPath();
    for (let x = -20; x <= 1044; x += 24) pen.lineTo(x, y + Math.sin(x * 0.006 + i) * 7 + Math.sin(x * 0.021 + i * 3) * 2);
    pen.stroke();
  }
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.11, 0.3);
  map.anisotropy = 8;
  return map;
};
export const bombGlow = (amount) => { SKINS.bomb.cap.emissiveIntensity = amount; };

const CELL = 256;
const FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

export class Board {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    Object.assign(this, { size: "", half: 7.6, deep: 2.6, tilt: 0.075, all: [], case: null, lampCount: 48, shapes: "classic", look: null, tint: new THREE.Color("#ff4a30"), beat: null, groove: 0, float: 0, floating: 0, jelly: 0, dim: 1, keys: new Map(), list: [], waves: [], glow: 0.5, mood: 0, clock: 0, y: 0, vy: 0, rx: 0, vrx: 0, rz: 0, vrz: 0, bar: 1, barColour: new THREE.Color("#ff4a30") });

    this.drawing = document.createElement("canvas");
    this.drawing.width = this.drawing.height = CELL * 8;
    this.legends = new THREE.CanvasTexture(this.drawing);
    this.legends.anisotropy = 8;
    this.inks = Object.fromEntries([["dark", "#1a1a1a"], ["light", "#f7f6f0"], ["own", "#39ff88"]].map(([name, color]) => [name, new THREE.MeshStandardMaterial({ color, map: this.legends, transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })]));

    for (const [code, legend, wide = 1] of ROWS.flat()) this.addKey({ code, legend, wide, x: 0, z: 0, line: 0 });
    this.draw();
    this.addCase();
    this.addLights();
    this.layout("full");
  }

  // Puts the keys where they go, on the whole keyboard or on the small one.
  layout(size) {
    if (size === this.size) return false;
    const pocket = size === "pocket", rows = pocket ? POCKET : ROWS, across = pocket ? 5 : 15;
    Object.assign(this, { size, half: across / 2 + 0.1, deep: rows.length / 2 + 0.1, list: [], lampCount: pocket ? 16 : 48 });
    this.tilt = 0.23 / (this.deep + 0.46);
    for (const key of this.all) { key.cap.visible = false; key.hop = null; }
    rows.forEach((row, line) => {
      let x = -across / 2;
      for (const [code, , wide = 1] of row) {
        const key = this.keys.get(code);
        Object.assign(key, { x: x + wide / 2, z: line - (rows.length - 1) / 2, line, wide });
        // Two people share it: left and right on the whole one, far and near on the small one.
        key.hand = pocket ? (key.x < 0 ? "left" : "right") : LEFT.has(code) ? "left" : "right";
        key.side = pocket ? (line < 5 ? "left" : "right") : key.hand;
        key.shape.geometry = capShape(wide, this.shapes);
        key.cap.position.set(key.x, REST, key.z);
        key.cap.visible = true;
        this.list.push(key);
        x += wide;
      }
    });
    this.buildCase();
    this.placeLights();
    return true;
  }

  addKey(key) {
    const plain = key.wide === 1 || key.code === "Space", at = this.all.length;
    Object.assign(key, { at, skin: key.code === "Enter" ? "red" : plain ? "paper" : "dark", side: "left", hand: "left", held: false, down: 0, speed: 0, lift: 0, lean: 0, nod: 0, back: 0, turn: 0, rattle: 0, hop: null, resident: null });
    key.home = key.skin;
    key.cap = new THREE.Group();
    key.shape = new THREE.Mesh(capShape(key.wide), SKINS[key.skin].cap);
    key.shape.castShadow = key.shape.receiveShadow = true;
    const size = 0.62, patch = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), uv = patch.attributes.uv, cx = at % 8, cy = Math.floor(at / 8);
    for (let i = 0; i < 4; i += 1) uv.setXY(i, (cx + uv.getX(i)) / 8, 1 - (cy + 1 - uv.getY(i)) / 8);
    key.legendMesh = new THREE.Mesh(patch, this.inks[SKINS[key.skin].ink]);
    key.legendMesh.position.set(key.wide > 1 ? -key.wide / 2 + 0.55 : 0, CAP - 0.017, -0.03);
    key.legendMesh.receiveShadow = true;
    key.cap.add(key.shape, key.legendMesh);
    key.cap.position.set(key.x, REST, key.z);
    this.group.add(key.cap);
    this.keys.set(key.code, key);
    this.all.push(key);
  }

  draw() {
    const pen = this.drawing.getContext("2d");
    pen.clearRect(0, 0, CELL * 8, CELL * 8);
    pen.fillStyle = "#fff";
    pen.textBaseline = "middle";
    for (const { at, legend } of this.all) {
      const x = (at % 8) * CELL, y = Math.floor(at / 8) * CELL, word = legend.length > 1;
      pen.font = `${word ? 500 : 700} ${word ? 62 : 190}px ${FONT}`;
      pen.textAlign = word ? "left" : "center";
      pen.fillText(legend, x + (word ? 22 : CELL / 2), y + CELL / 2 + (word ? 40 : 10));
    }
    this.legends.needsUpdate = true;
  }

  // Keyboards differ, so every key shows what it types on yours.
  learn(code, typed) {
    const key = this.keys.get(code), letter = typed?.toUpperCase();
    if (!key || key.wide !== 1 || code.startsWith("Digit") || !letter || [...letter].length !== 1 || letter === " " || key.legend === letter) return false;
    key.legend = letter;
    this.draw();
    return true;
  }

  byLegend(letter) { const wanted = letter.toUpperCase(); return this.list.find((key) => key.wide === 1 && key.legend === wanted) ?? this.keys.get(`Key${wanted}`); }

  // Colours, shapes and light, all while it runs.
  setLook(look) {
    const before = this.look;
    this.look = look;
    const caps = { paper: look.caps, dark: look.side, red: look.enter }, finish = FINISHES[look.finish], jelly = look.finish === "jelly";
    this.jelly = jelly ? 1 : 0;
    for (const name of HOME) {
      const { cap } = SKINS[name];
      if (caps[name]) cap.color.set(caps[name]);
      Object.assign(cap, finish);
      cap.emissive.copy(cap.color);
      cap.emissiveIntensity = jelly ? 0.22 : 0;
      shine(cap, look.finish === "metal");
      SKINS[name].ink = look.ink !== "auto" ? "own" : bright(cap.color) > 0.2 ? "dark" : "light";
    }
    if (look.ink !== "auto") { this.inks.own.color.set(look.ink); this.inks.own.emissive.set(look.ink); this.inks.own.emissiveIntensity = 0.7; }
    if (look.shape !== this.shapes) {
      this.shapes = look.shape;
      const { high, dish, back, word } = SHAPES[look.shape];
      CAP = high;
      for (const key of this.all) { key.shape.geometry = capShape(key.wide, look.shape); key.legendMesh.position.y = high - dish + 0.018; key.legendMesh.position.z = back; key.legendMesh.scale.setScalar(word); }
    }
    this.all.forEach((key) => {
      const home = key.code === "Enter" ? "red" : key.wide === 1 || key.code === "Space" ? (look.many ? `many${(key.at * 3 + key.line) % 5}` : "paper") : "dark", was = key.home;
      key.home = home;
      if (key.skin === was || HOME.includes(key.skin)) { key.skin = ""; this.setSkin(key, home); }
    });

    const metal = this.metal, stuff = { plastic: [0.38, 0.35, 0.5], metal: [0.26, 0.9, 0.3], wood: [0.62, 0, 0.35], glow: [0.4, 0, 0.6] }[look.stuff];
    metal.color.set(look.body);
    Object.assign(metal, { roughness: stuff[0], metalness: stuff[1], clearcoat: stuff[2], map: look.stuff === "wood" ? (this.grain ??= grain()) : this.flat });
    shine(metal, look.stuff === "metal");
    metal.emissive.set(look.stuff === "glow" ? look.tint : "#000000");
    this.wire.color.set(look.wire);
    this.tint.set(look.tint);
    if (look.name !== before?.name) this.write(look.name);
    this.label.material.color.set(bright(look.body) > 0.25 ? "#101010" : "#ffffff");
  }

  setSkin(key, name = key.home) {
    if (key.skin === name) return;
    key.skin = name;
    key.shape.material = SKINS[name].cap;
    key.legendMesh.material = this.inks[SKINS[name].ink];
  }

  addCase() {
    const white = document.createElement("canvas"), dot = Object.assign(white, { width: 4, height: 4 }).getContext("2d");
    dot.fillStyle = "#fff";
    dot.fillRect(0, 0, 4, 4);
    this.flat = new THREE.CanvasTexture(white);
    this.metal = plastic("#34343a", { roughness: 0.38, metalness: 0.35, clearcoat: 0.5, map: this.flat });
    this.deck = new THREE.MeshStandardMaterial({ color: "#39393e", roughness: 0.6, metalness: 0.4 });
    this.dark = new THREE.MeshStandardMaterial({ color: "#08080a", roughness: 1, envMapIntensity: 0.1 });

    // The name, pressed into the back edge.
    this.print = new THREE.CanvasTexture(Object.assign(document.createElement("canvas"), { width: 512, height: 64 }));
    this.print.anisotropy = 8;
    this.write("whack / kon");
    this.label = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.325).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.print, transparent: true, opacity: 0.55, depthWrite: false }));
    this.wire = plastic("#ff4a30", { roughness: 0.55 });
    this.cable = new THREE.Mesh(new THREE.BufferGeometry(), this.wire);
    this.cable.castShadow = this.cable.receiveShadow = true;
    this.group.add(this.label);
    this.group.parent.add(this.cable);
  }
  // The case fits around whatever keys there are.
  buildCase() {
    const { half: w, deep: d, metal } = this, edge = 0.46, pocket = this.size === "pocket";
    if (this.case) { for (const { geometry } of this.case.children) geometry.dispose(); this.group.remove(this.case); }
    const plate = rounded(new THREE.Shape(), 0, 0, w, d, 0.1);
    for (const key of this.list) {
      if (key.wide === 1) plate.holes.push(rounded(new THREE.Path(), key.x, -key.z, HOLE, HOLE, 0.14));
      if (key.code === "Space") plate.holes.push(rounded(new THREE.Path(), key.x, -key.z, key.wide / 2 - 0.52, HOLE, 0.14));
    }
    const rim = rounded(new THREE.Shape(), 0, 0, w + edge, d + edge, 0.42);
    rim.holes.push(rounded(new THREE.Path(), 0, 0, w - 0.02, d - 0.02, 0.1));
    const parts = [
      new THREE.Mesh(slab(plate, 0.16, 0), this.deck), new THREE.Mesh(slab(rim, 1.02, 0.2, 0.07), metal), new THREE.Mesh(new THREE.PlaneGeometry(w * 2, d * 2).rotateX(-Math.PI / 2).translate(0, -0.74, 0), this.dark),
      ...[-1, 1].map((side) => new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, 0.5, 0.3).translate(side * w * 0.73, -0.98, -d), metal)),
    ];
    for (const part of parts) part.castShadow = part.receiveShadow = true;
    this.case = new THREE.Group();
    this.case.add(...parts);
    this.group.add(this.case);
    this.label.position.set(w - 1.4, 0.206, -d - 0.24);
    this.layWire();
  }
  // Far enough to never see where it ends. At the beach the last bit is under the sand.
  layWire(buried = false) {
    const back = 2.6 - this.deep, spots = this.size === "pocket" ? [[-1.2, -0.45, -2.95], [-1.2, -0.45, -3.6], [-1.5, -0.84, -4.8], [-2.9, -0.86, -5.8], [-3.3, -0.86, -8.2], [-1.6, -0.86, -11], [-2.6, -0.86, -24], [-2.6, -0.86, -80]] : [[-4.6, -0.45, -2.95], [-4.6, -0.45, -3.6], [-5.1, -0.84, -4.8], [-8, -0.86, -5.8], [-9.6, -0.86, -8.4], [-6.5, -0.86, -11], [-8, -0.86, -24], [-8, -0.86, -80]];
    const path = buried ? [...spots.slice(0, 3), [spots[3][0], -0.9, -5.3], [spots[3][0] * 1.12, -1.3, -6.2]] : spots;
    this.cable.geometry.dispose();
    this.cable.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z + back)), false, "centripetal"), buried ? 40 : 170, 0.11, 10);
  }
  write(text) {
    const pen = this.print.image.getContext("2d");
    pen.clearRect(0, 0, 512, 64);
    pen.fillStyle = "#fff";
    pen.font = `600 40px ${FONT}`;
    pen.textAlign = "right";
    pen.fillText(text, 500, 46);
    this.print.needsUpdate = true;
  }

  // A loose cap with something on it, for somebody who needs a bigger hat.
  makeCap(word, wide = 1) {
    const cap = new THREE.Group(), label = document.createElement("canvas"), pen = Object.assign(label, { width: 256, height: 256 }).getContext("2d");
    pen.fillStyle = "#fff";
    pen.font = `700 96px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(word, 128, 134);
    const shape = new THREE.Mesh(capShape(wide, "classic"), SKINS.red.cap), print = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#f7f6f0", map: new THREE.CanvasTexture(label), transparent: true, depthWrite: false, roughness: 0.7 }));
    print.position.set(0, 0.403, -0.03);
    shape.castShadow = shape.receiveShadow = true;
    cap.add(shape, print);
    return cap;
  }

  addLights() {
    const soft = document.createElement("canvas"), pen = Object.assign(soft, { width: 64, height: 64 }).getContext("2d");
    const fade = pen.createRadialGradient(32, 32, 6, 32, 32, 32);
    fade.addColorStop(0, "#fff");
    fade.addColorStop(0.62, "#bbb");
    fade.addColorStop(1, "#000");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
    const glow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
    this.lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glow, this.all.length);
    for (const { at } of this.all) this.lights.setColorAt(at, new THREE.Color(0, 0, 0));
    this.lights.frustumCulled = false;
    this.group.add(this.lights);

    // A row of small lamps along the front that shows how much is left.
    this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.03, 0.075), new THREE.MeshBasicMaterial(), 48);
    for (let i = 0; i < 48; i += 1) this.lamps.setColorAt(i, new THREE.Color(0, 0, 0));
    this.lamps.frustumCulled = false;
    this.group.add(this.lamps);
  }
  placeLights() {
    const place = new THREE.Matrix4(), { lights, lamps, lampCount } = this;
    for (const { at } of this.all) lights.setMatrixAt(at, place.makeScale(0, 0, 0));
    for (const { at, wide, x, z } of this.list) lights.setMatrixAt(at, place.makeScale(wide + 0.55, 1, 1.55).setPosition(x, 0.012, z));
    for (let i = 0; i < 48; i += 1) lamps.setMatrixAt(i, i < lampCount ? place.makeTranslation((i - (lampCount - 1) / 2) * 0.3, 0.205, this.deep + 0.26) : place.makeScale(0, 0, 0));
    lights.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = true;
  }

  // ---- things that happen to it
  wave(key, colour, strong = 1, x = key.x) { this.waves.push({ x, z: key.z, colour: new THREE.Color(colour), strong, time: 0 }); if (this.waves.length > 14) this.waves.shift(); }
  knock(key, hard = 1, x = key.x) {
    this.vy -= 1.5 * hard;
    this.vrx += key.z * 0.075 * hard;
    this.vrz -= x * 0.022 * hard;
  }
  push(key, hard = 1) { key.speed += 5.5 * hard; }
  // Keys near a bang jump out of their holes and fall back in.
  scatter(from, power) {
    for (const key of this.list) {
      if (key.resident || key.hop) continue;
      const far = Math.hypot(key.x - from.x, key.z - from.z), up = power / (1 + far * 0.55);
      if (up > 1.2 && key.wide < 6) key.hop = { y: 0, v: up * (0.8 + Math.random() * 0.4), spin: (Math.random() - 0.5) * up * 1.4, nod: (Math.random() - 0.5) * up * 1.4, wait: far * 0.03, a: 0, b: 0, times: 0 };
    }
  }

  // Every key falls into place, one after the other.
  assemble(slow = 1) {
    for (const key of this.list) {
      key.hop = { y: 5.5, v: -2, spin: (Math.random() - 0.5) * 5, nod: (Math.random() - 0.5) * 5, wait: (Math.hypot(key.x + this.half - 1.6, key.z * 0.8) * 0.055 + Math.random() * 0.12) * slow, a: Math.random() - 0.5, b: Math.random() - 0.5, times: 0, hide: true, loud: true };
      key.cap.visible = false;
    }
  }
  // How quick you were on every key, from green to red.
  showHeat(times) {
    const all = [...times.values()].sort((a, b) => a - b);
    for (const [key, time] of times) this.setSkin(key, `heat${Math.min(4, Math.floor((all.filter((one) => one < time).length / Math.max(1, all.length)) * 5))}`);
  }
  hideHeat() { for (const key of this.list) if (key.skin.startsWith("heat")) this.setSkin(key); }

  spot(key, up = CAP + REST, x = key.x) { return this.group.localToWorld(new THREE.Vector3(x, up, key.z)); }

  update(delta) {
    this.clock += delta;
    // The whole thing bounces on the desk.
    this.vy += (-this.y * 420 - this.vy * 17) * delta;
    this.y += this.vy * delta;
    this.vrx += (-this.rx * 420 - this.vrx * 17) * delta;
    this.rx += this.vrx * delta;
    this.vrz += (-this.rz * 420 - this.vrz * 17) * delta;
    this.rz += this.vrz * delta;
    this.floating = lerp(this.floating, this.float, 1 - Math.exp(-delta * 2));
    const air = this.floating;
    this.group.position.y = lerp(Math.max(-0.02, this.y), this.y + Math.sin(this.clock * 0.9) * 0.13, air);
    this.group.rotation.set(this.tilt + this.rx + Math.sin(this.clock * 0.7) * 0.018 * air, Math.sin(this.clock * 0.43) * 0.016 * air, this.rz + Math.sin(this.clock * 0.57 + 1) * 0.022 * air);

    for (const wave of this.waves) wave.time += delta;
    this.waves = this.waves.filter(({ time }) => time < 1.3);
    const colour = new THREE.Color(), light = GLOWS[this.look?.glow ?? "mood"], much = this.glow * (this.look?.bright ?? 1), dance = this.beat ?? this.clock * 1.9;
    if (this.look?.stuff === "glow") this.metal.emissiveIntensity = (0.35 + 0.2 * Math.sin(this.clock * 1.7) + this.mood * 0.3) * this.glow;
    this.list.forEach((key) => {
      let up = this.groove ? Math.max(0, Math.sin(dance * Math.PI - key.x * 0.55)) ** 2 * 0.12 * this.groove : 0;
      // The better it goes, the more there is.
      light(key, this.clock, this, colour);
      colour.multiplyScalar(much);
      for (const wave of this.waves) {
        const far = Math.hypot(key.x - wave.x, key.z - wave.z), near = Math.exp(-(((far - wave.time * 11) / 0.95) ** 2)), left = (1 - wave.time / 1.3) ** 2 * wave.strong;
        colour.r += wave.colour.r * near * left * this.glow * 1.9;
        colour.g += wave.colour.g * near * left * this.glow * 1.9;
        colour.b += wave.colour.b * near * left * this.glow * 1.9;
        up += near * left * 0.13 * (far > 0.6 ? 1 : 0);
      }
      this.lights.setColorAt(key.at, colour);

      const { cap } = key, goal = key.held ? 0.13 : 0;
      key.speed += ((goal - key.down) * 900 - key.speed * 34) * delta;
      key.down = clamp(key.down + key.speed * delta, -0.06, 0.16);
      if (key.hop) {
        const hop = key.hop;
        if ((hop.wait -= delta) < 0) {
          hop.hide = false;
          hop.v -= 26 * delta; hop.y += hop.v * delta; hop.a += hop.spin * delta; hop.b += hop.nod * delta;
          if (hop.y <= 0 && hop.v < 0) { hop.times += 1; if (hop.loud && hop.times === 1) this.onLand?.(key); hop.y = 0; hop.v *= -0.3; hop.a = hop.b = hop.spin = hop.nod = 0; if (hop.times > 1) key.hop = null; }
        }
      }
      const { hop } = key;
      cap.visible = !hop?.hide;
      key.rattle = Math.max(0, key.rattle - delta);
      const shiver = key.rattle > 0 ? Math.sin(this.clock * 95 + key.at) : 0;
      if (shiver) up += Math.abs(shiver) * 0.055;
      cap.position.y = REST + key.lift + (hop?.y ?? 0) + (key.lift > 0.05 ? 0 : up) - key.down;
      cap.position.z = key.z + key.back;
      cap.rotation.set(key.nod + (hop?.b ?? 0) + shiver * 0.05, key.turn, key.lean + (hop?.a ?? 0) + shiver * 0.07);
    });
    this.lights.instanceColor.needsUpdate = true;

    for (let i = 0; i < 48; i += 1) {
      const on = clamp(this.bar * this.lampCount - i, 0, 1);
      this.lamps.setColorAt(i, colour.copy(this.barColour).multiplyScalar(0.03 + on * (0.8 + this.glow * 0.9)));
    }
    this.lamps.instanceColor.needsUpdate = true;
  }

  // The closest key in a direction, for arrows and remotes.
  next(key, dx, dz) {
    let best = null, least = Infinity;
    for (const other of this.list) {
      const x = other.x - key.x, z = other.z - key.z, ahead = x * dx + z * dz, aside = Math.abs(x * dz) + Math.abs(z * dx);
      if (other === key || !(other.wide === 1 || other.code === "Space") || ahead < 0.4) continue;
      const wide = other.code === "Space" && dz ? Math.max(0, aside - other.wide / 2 + 0.3) : aside, score = ahead + wide * 2.4;
      if (score < least) [best, least] = [other, score];
    }
    return best ?? key;
  }
}
