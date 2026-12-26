// The ones that live under the keys, and what they do up there.
import * as THREE from "../suck/lib/three.js";
import { CAP, REST } from "./board.js";

const { clamp, lerp } = THREE.MathUtils;
const V = THREE.Vector3;
const DEEP = 1.42;
const HEAD = 0.93;
const HIGH = 0.16;

export const KINDS = {
  mole: { points: 10, hits: 1, stay: 1, colour: "#ffffff" },
  tin: { points: 25, hits: 2, stay: 1.5, skin: "tin", colour: "#bcd2ff" },
  gold: { points: 50, hits: 1, stay: 0.62, skin: "gold", colour: "#ffc93c" },
  ice: { points: 20, hits: 1, stay: 0.9, skin: "ice", colour: "#6fd6ff" },
  bomb: { points: -30, hits: 1, stay: 1.05, skin: "bomb", colour: "#ff3b1f" },
  crew: { points: 100, hits: 6, stay: 2.6, colour: "#ffffff" },
  clock: { points: 10, hits: 1, stay: 0.85, skin: "clock", colour: "#5fe0a0" },
  heart: { points: 10, hits: 1, stay: 0.85, skin: "heart", colour: "#ff7eb6" },
  bolt: { points: 20, hits: 1, stay: 0.85, skin: "bolt", colour: "#9a6bff" },
  strong: { points: 20, hits: 1, stay: 0.85, skin: "strong", colour: "#ff9b2f" },
  runner: { points: 30, hits: 1, stay: 0.62, skin: "runner", colour: "#c9f24d", hops: 2 },
  mum: { points: 15, hits: 1, stay: 1.1, colour: "#ffffff" },
  baby: { points: 15, hits: 1, stay: 0.95, colour: "#ffe08a", size: 0.7 },
};

// Metal is nothing without something to reflect.
export const polish = (around) => { for (const [material, much] of [[GOLD, 1.5], [IRON, 0.9]]) Object.assign(material, { envMap: around, envMapIntensity: much, needsUpdate: true }); };

// ---- shapes, joined into one so a crowd stays cheap
export const joined = (parts) => {
  const at = [], normal = [], colour = [], index = [], tint = new THREE.Color();
  for (const [shape, color, place] of parts) {
    const part = shape.clone().applyMatrix4(place), from = at.length / 3, { position, normal: n } = part.attributes;
    tint.set(color);
    for (let i = 0; i < position.count; i += 1) { at.push(position.getX(i), position.getY(i), position.getZ(i)); normal.push(n.getX(i), n.getY(i), n.getZ(i)); colour.push(tint.r, tint.g, tint.b); }
    if (part.index) for (const i of part.index.array) index.push(from + i); else for (let i = 0; i < position.count; i += 1) index.push(from + i);
    part.dispose();
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  shape.setIndex(index);
  return shape;
};
export const put = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(sx, sy, sz));
const ball = new THREE.SphereGeometry(1, 24, 16), small = new THREE.SphereGeometry(1, 14, 10);
const bodyShape = new THREE.LatheGeometry([[0.31, -1.1], [0.345, -0.5], [0.36, 0], [0.362, 0.25], [0.35, 0.48], [0.322, 0.66], [0.275, 0.81], [0.205, 0.92], [0.115, 0.983], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 32);

const cone = new THREE.ConeGeometry(1, 1, 18), drum = new THREE.CylinderGeometry(1, 1, 1, 24), pill = new THREE.CapsuleGeometry(1, 2, 6, 12), hoop = new THREE.TorusGeometry(1, 0.2, 10, 40), box = new THREE.BoxGeometry(1, 1, 1);
const both = (run) => [-1, 1].flatMap(run);
const QUARTER = Math.PI / 2;

// ---- who there is. Every fur is dark, light and nose.
const belly = (light) => [ball, light, put(0, -0.06, 0.075, 0.265, 0.34, 0.3)];
const snout = (light, nose, size = 1) => [...both((s) => [[ball, light, put(s * 0.075 * size, 0.33, 0.33, 0.115 * size, 0.09, 0.1)]]), [ball, nose, put(0, 0.415, 0.415, 0.068, 0.052, 0.06)]];
const blush = (nose) => both((s) => [[small, nose, put(s * 0.25, 0.37, 0.245, 0.05, 0.035, 0.03)]]);
const roundEars = (fur, inside, size = 1) => both((s) => [[small, fur, put(s * 0.31, 0.72, -0.02, 0.1 * size, 0.11 * size, 0.06)], [small, inside, put(s * 0.32, 0.72, 0.022, 0.06 * size, 0.07 * size, 0.035)]]);
const pointyEars = (fur, inside, tip = fur) => both((s) => [[cone, fur, put(s * 0.37, 0.8, -0.03, 0.12, 0.3, 0.07, 0, 0, s * -0.85)], [cone, inside, put(s * 0.365, 0.79, 0.015, 0.075, 0.2, 0.05, 0, 0, s * -0.85)], [cone, tip, put(s * 0.45, 0.87, -0.03, 0.05, 0.11, 0.045, 0, 0, s * -0.85)]]);
const whiskers = (color) => both((s) => [0.05, -0.2].map((turn, i) => [pill, color, put(s * 0.29, 0.38 - i * 0.05, 0.31, 0.006, 0.05, 0.006, 0, s * -0.5, QUARTER + s * turn)]));
const ANIMALS = {
  mole: { teeth: true, furs: [["#9a6a45", "#ecd0a8", "#ff8d94"], ["#7d7f8c", "#dcdde4", "#ff8d94"], ["#b8763f", "#f6dcb4", "#ff8d94"], ["#6d4c3d", "#d8b393", "#ff8d94"], ["#c98f6b", "#fbe6d0", "#ff8d94"]], build: ([a, b, n]) => [belly(b), ...roundEars(a, n), ...snout(b, n), ...blush(n)] },
  cat: { furs: [["#e39a4f", "#fdebd3", "#ff8d94"], ["#6a6d7a", "#d9dbe3", "#ff9ea6"], ["#34343b", "#a5a5b0", "#ff9ea6"], ["#efe5d6", "#ffffff", "#ff9ea6"]], build: ([a, b, n]) => [belly(b), ...pointyEars(a, n), ...snout(b, n, 0.92), ...whiskers("#fffaf0"), ...both((s) => [[ball, b, put(s * 0.31, 0.46, 0.12, 0.05, 0.018, 0.09)], [ball, b, put(s * 0.325, 0.38, 0.1, 0.045, 0.016, 0.08)]])] },
  rabbit: { teeth: true, furs: [["#d9cbbb", "#fffaf2", "#ff9ea6"], ["#a9886c", "#f0ddc7", "#ff9ea6"], ["#8b8c97", "#e8e9ee", "#ff9ea6"], ["#fbf7f0", "#ffffff", "#ffb0b8"]], build: ([a, b, n]) => [belly(b), ...both((s) => [[pill, a, put(s * 0.42, 0.56, 0, 0.082, 0.11, 0.05, 0, 0, s * 0.36)], [pill, n, put(s * 0.432, 0.55, 0.026, 0.048, 0.08, 0.034, 0, 0, s * 0.36)]]), ...snout(b, n), ...blush(n)] },
  frog: { wide: 2.1, furs: [["#6fbf4a", "#e4f3b8", "#4f9a35"], ["#3fae7c", "#d9f5d4", "#2b8a5e"], ["#a3c93a", "#f6f7bd", "#7da324"]], build: ([a, b, n]) => [belly(b), ...both((s) => [[ball, a, put(s * 0.165, 0.62, 0.22, 0.155, 0.17, 0.13)], [small, n, put(s * 0.04, 0.42, 0.385, 0.012, 0.012, 0.012)], [small, n, put(s * 0.29, 0.75, -0.06, 0.05, 0.03, 0.05)], [small, "#ffb0a0", put(s * 0.26, 0.34, 0.24, 0.055, 0.035, 0.03)]]), [ball, b, put(0, 0.29, 0.21, 0.25, 0.12, 0.19)]] },
  chick: { beak: "#ff9b2f", furs: [["#ffd84a", "#fff1a8", "#ff9b2f"], ["#ffc06b", "#ffeccb", "#ff8a2a"], ["#fff3cf", "#ffffff", "#ff9b2f"]], build: ([a, b, n]) => [belly(b), [cone, n, put(0, 0.4, 0.42, 0.085, 0.17, 0.06, QUARTER)], ...both((s) => [[ball, a, put(s * 0.36, 0.16, 0.03, 0.06, 0.17, 0.13, 0, 0, s * 0.35)], [small, "#ffab7d", put(s * 0.25, 0.4, 0.245, 0.05, 0.035, 0.03)]])] },
  panda: { furs: [["#f7f5f0", "#ffffff", "#232328"], ["#f3e6d6", "#fffaf2", "#5b3a2a"]], paws: 2, build: ([a, b, n]) => [belly(b), ...roundEars(n, n, 1.3), ...both((s) => [[ball, n, put(s * 0.16, 0.545, 0.225, 0.14, 0.17, 0.11, 0, 0, s * 0.45)]]), ...snout(b, n), [ball, n, put(0, -0.34, 0, 0.372, 0.3, 0.372)]] },
  pig: { furs: [["#ffb0c0", "#ffd9e0", "#ff86a0"], ["#f2a58c", "#ffd8c8", "#d97a62"], ["#6f5a56", "#c7a79c", "#ff9ea6"]], build: ([a, b, n]) => [belly(b), ...both((s) => [[cone, a, put(s * 0.33, 0.76, 0.05, 0.11, 0.2, 0.05, 0.9, 0, s * -0.7)], [small, "#7a2c40", put(s * 0.045, 0.4, 0.463, 0.022, 0.034, 0.012)]]), [drum, n, put(0, 0.4, 0.405, 0.125, 0.11, 0.1, QUARTER)], ...blush(n)] },
  fox: { furs: [["#e8743b", "#fff3e6", "#232328"], ["#c9c4c0", "#ffffff", "#34343b"], ["#b5532c", "#ffe6d0", "#232328"]], paws: 2, build: ([a, b, n]) => [belly(b), ...pointyEars(a, b, n), ...both((s) => [[ball, b, put(s * 0.17, 0.35, 0.22, 0.16, 0.14, 0.13, 0, 0, s * 0.4)]]), [cone, a, put(0, 0.44, 0.36, 0.11, 0.24, 0.07, QUARTER)], [ball, n, put(0, 0.43, 0.475, 0.045, 0.038, 0.035)]] },
  penguin: { beak: "#ffab2e", furs: [["#2b2f3a", "#ffffff", "#ffab2e"], ["#3f5f8a", "#f3f8ff", "#ff9b2f"]], build: ([a, b, n]) => [[ball, b, put(0, -0.04, 0.095, 0.275, 0.4, 0.285)], ...both((s) => [[ball, b, put(s * 0.13, 0.54, 0.185, 0.155, 0.19, 0.145)], [ball, a, put(s * 0.38, 0.12, 0, 0.045, 0.22, 0.12, 0, 0, s * 0.28)], [small, "#ffb3a0", put(s * 0.25, 0.38, 0.235, 0.05, 0.035, 0.03)]]), [cone, n, put(0, 0.42, 0.42, 0.07, 0.17, 0.05, QUARTER)]] },
  robot: { metal: true, furs: [["#b9c6d3", "#e9eff5", "#ff6a3d"], ["#f0c14b", "#fff0c4", "#3a3f4b"], ["#6fb7b0", "#dff5f2", "#ff6a3d"]], build: ([a, b, n]) => [[ball, "#22252d", put(0, 0.565, 0.17, 0.29, 0.185, 0.17)], ...both((s) => [[drum, n, put(s * 0.36, 0.6, 0, 0.09, 0.1, 0.09, 0, 0, QUARTER)], [drum, b, put(s * 0.42, 0.6, 0, 0.05, 0.06, 0.05, 0, 0, QUARTER)]]), [hoop, b, put(0, 0.36, 0, 0.35, 0.35, 0.12, QUARTER)], [hoop, b, put(0, 0.04, 0, 0.365, 0.365, 0.12, QUARTER)], ...[-0.09, -0.03, 0.03, 0.09].map((x) => [box, "#22252d", put(x, 0.24, 0.355, 0.02, 0.09, 0.03)]), [small, n, put(0.12, 0.13, 0.35, 0.035)], [small, "#5fe0a0", put(-0.12, 0.13, 0.35, 0.035)]] },
};
export const ANIMAL_NAMES = Object.keys(ANIMALS);
const CANDY = [["#ff9ecb", "#ffe3f1", "#ff5fa2"], ["#8fd0ff", "#e2f4ff", "#4a9fe0"], ["#b79bff", "#ece4ff", "#7f5be0"], ["#8fe3b0", "#e4fbec", "#3fb574"], ["#ffc27a", "#fff0dc", "#ff8f3d"], ["#fff08a", "#fffbd9", "#ffb52e"]];
const MONO = [["#2a2a2e", "#d9d9de", "#8b8b93"], ["#f4f4ef", "#ffffff", "#2a2a2e"], ["#8b8b93", "#ececf0", "#2a2a2e"]];

const toe = new THREE.CapsuleGeometry(0.036, 0.07, 4, 8);
export const pawShape = (fur) => joined([
  [ball, fur, put(0, 0, 0, 0.095, 0.062, 0.1)],
  ...[-0.052, 0, 0.052].map((x) => [toe, fur, put(x, -0.008, 0.075, 1, 1, 1, Math.PI / 2.3)]),
]);

// ---- flat shapes with some thickness, for what flies off and what they hold
const thick = (draw, deep = 0.3, bevel = 0.08) => { const shape = new THREE.Shape(); draw(shape); return new THREE.ExtrudeGeometry(shape, { depth: deep, curveSegments: 8, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).center(); };
const turning = (n, radius) => (shape) => { for (let i = 0; i <= n; i += 1) { const a = (i / n) * Math.PI * 2 + QUARTER, r = radius(i); shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } };
const heartOutline = (s) => { s.moveTo(0, -0.9); s.bezierCurveTo(-0.5, -0.45, -1.05, -0.1, -1, 0.42); s.bezierCurveTo(-0.95, 0.95, -0.25, 1, 0, 0.45); s.bezierCurveTo(0.25, 1, 0.95, 0.95, 1, 0.42); s.bezierCurveTo(1.05, -0.1, 0.5, -0.45, 0, -0.9); };
const boltOutline = (s) => { for (const [i, [x, y]] of [[0.2, 1], [-0.6, -0.1], [-0.08, -0.1], [-0.3, -1], [0.6, 0.22], [0.08, 0.22], [0.5, 1]].entries()) s[i ? "lineTo" : "moveTo"](x, y); s.closePath(); };
export const starShape = thick(turning(10, (i) => (i % 2 ? 0.46 : 1)));
export const BIT_SHAPES = {
  stars: starShape,
  hearts: thick(heartOutline),
  flowers: thick(turning(60, (i) => 0.62 + 0.38 * Math.abs(Math.cos((i / 60) * Math.PI * 5))), 0.22),
  blocks: new THREE.BoxGeometry(1.25, 1.25, 1.25),
  notes: thick((s) => { s.moveTo(0.1, 1); s.lineTo(0.75, 0.62); s.lineTo(0.75, 0.3); s.lineTo(0.3, 0.52); s.lineTo(0.3, -0.62); s.bezierCurveTo(0.3, -1.05, -0.6, -1.1, -0.6, -0.68); s.bezierCurveTo(-0.6, -0.32, -0.1, -0.28, 0.1, -0.42); s.closePath(); }, 0.22, 0.05),
  bones: thick((s) => { s.moveTo(-0.6, 0.18); s.lineTo(0.6, 0.18); s.bezierCurveTo(0.55, 0.6, 1.05, 0.6, 1, 0.12); s.bezierCurveTo(1.15, 0, 1.15, 0, 1, -0.12); s.bezierCurveTo(1.05, -0.6, 0.55, -0.6, 0.6, -0.18); s.lineTo(-0.6, -0.18); s.bezierCurveTo(-0.55, -0.6, -1.05, -0.6, -1, -0.12); s.bezierCurveTo(-1.15, 0, -1.15, 0, -1, 0.12); s.bezierCurveTo(-1.05, 0.6, -0.55, 0.6, -0.6, 0.18); }, 0.24),
};
const plainer = (shape) => { const flat = shape.index ? shape.toNonIndexed() : shape.clone(); return flat; };
const PROPS = {
  clock: joined([[drum, "#ffffff", put(0, 0, 0, 0.17, 0.07, 0.17, QUARTER)], [hoop, "#22b573", put(0, 0, 0.02, 0.17, 0.17, 0.14)], [box, "#1a1a1a", put(0, 0.045, 0.045, 0.022, 0.1, 0.012)], [box, "#1a1a1a", put(0.034, 0, 0.045, 0.075, 0.022, 0.012)], ...both((s) => [[small, "#22b573", put(s * 0.11, 0.16, 0, 0.055, 0.045, 0.05)]])]),
  heart: joined([[plainer(BIT_SHAPES.hearts), "#ff3d7f", put(0, 0, 0, 0.17, 0.17, 0.17)]]),
  bolt: joined([[plainer(thick(boltOutline)), "#ffe03a", put(0, 0.02, 0, 0.2, 0.2, 0.2)]]),
  strong: joined([[drum, "#ff4a30", put(0, 0.07, 0, 0.1, 0.26, 0.1, 0, 0, QUARTER)], [drum, "#fff3dc", put(0.09, 0.07, 0, 0.105, 0.03, 0.105, 0, 0, QUARTER)], [drum, "#fff3dc", put(-0.09, 0.07, 0, 0.105, 0.03, 0.105, 0, 0, QUARTER)], [drum, "#c9935a", put(0, -0.1, 0, 0.026, 0.3, 0.026)]]),
};

// ---- what they are made of
const velvet = (more = {}) => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.82, sheen: 0.7, sheenRoughness: 0.45, sheenColor: "#fff2e0", ...more });
export const FUR = velvet();
const GOLD = new THREE.MeshStandardMaterial({ color: "#ffc72e", metalness: 0.75, roughness: 0.22, emissive: "#a86200", emissiveIntensity: 0.4 });
const ICE = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, emissive: "#1e7fb8", emissiveIntensity: 0.35 });
const IRON = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.05, metalness: 0.2 });
const plain = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...more });
const WHITE = plain("#fffdf8", { roughness: 0.18 }), BLACK = plain("#121214", { roughness: 0.12 }), DARK = plain("#4a1518", { roughness: 0.7 }), PINK = plain("#ff7f8c", { roughness: 0.45 }), STAR = plain("#ffd23e", { emissive: "#ff9d00", emissiveIntensity: 0.7 }), SPARK = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.4, 1.2) });
const CLOTH = ["#ff4a30", "#2f6bff", "#ffc93c", "#22b573", "#ff6fb1", "#f4f4ef"].map((color) => new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.6 }));
const TINTED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });

// ---- what they wear
const EXTRAS = {
  glasses: { shape: joined(both((s) => [[new THREE.TorusGeometry(0.135, 0.02, 8, 24), "#1a1a1a", put(s * 0.15, 0, 0)]])), at: [0, 0.575, 0.415] },
  shades: { shape: joined([...both((s) => [[drum, "#101014", put(s * 0.15, 0, 0, 0.14, 0.035, 0.105, QUARTER)], [hoop, "#ffffff", put(s * 0.15, 0, 0.004, 0.142, 0.107, 0.1)]]), [box, "#ffffff", put(0, 0.03, 0, 0.08, 0.03, 0.03)]]), at: [0, 0.575, 0.44], cloth: true },
  moustache: { shape: joined(both((s) => [[new THREE.CapsuleGeometry(0.036, 0.13, 4, 10), "#2a1c14", put(s * 0.085, 0, 0, 1, 1, 1, 0, 0, s * -1.25)]])), at: [0, 0.345, 0.455] },
  patch: { shape: joined([[ball, "#141416", put(0.145, 0, 0.12, 0.125, 0.125, 0.05)], [hoop, "#141416", put(0, 0.06, -0.29, 0.335, 0.335, 0.09, QUARTER + 0.12, 0.1)]]), at: [0, 0.575, 0.29] },
  scarf: { shape: joined([[hoop, "#ffffff", put(0, 0, 0, 0.36, 0.36, 0.36, QUARTER)], [box, "#ffffff", put(0.13, -0.09, 0.4, 0.13, 0.22, 0.045, -0.12, 0, 0.12)], [box, "#d8d8d8", put(0.142, -0.185, 0.418, 0.132, 0.03, 0.05, -0.12, 0, 0.12)]]), at: [0, 0.12, 0], cloth: true },
  bow: { shape: joined([...both((s) => [[cone, "#ffffff", put(s * 0.085, 0, 0, 0.085, 0.15, 0.05, 0, 0, s * QUARTER)]]), [small, "#d8d8d8", put(0, 0, 0.02, 0.04, 0.045, 0.045)]]), at: [0, 0.14, 0.41], cloth: true },
  bell: { shape: joined([[hoop, "#ffffff", put(0, 0, 0, 0.358, 0.358, 0.16, QUARTER)], [small, "#ffc93c", put(0, -0.055, 0.4, 0.062)], [box, "#7a4c00", put(0, -0.085, 0.455, 0.05, 0.012, 0.02)]]), at: [0, 0.13, 0], cloth: true },
  headphones: { shape: joined([...both((s) => [[drum, "#ffffff", put(s * 0.38, 0, 0, 0.135, 0.09, 0.135, 0, 0, QUARTER)], [drum, "#1a1a1e", put(s * 0.335, 0, 0, 0.12, 0.05, 0.12, 0, 0, QUARTER)]]), [new THREE.TorusGeometry(0.39, 0.03, 8, 30, Math.PI), "#1a1a1e", put(0, 0, 0)]]), at: [0, 0.62, -0.02], cloth: true },
};
const FACES = ["glasses", "shades", "moustache", "patch"], NECKS = ["scarf", "bow", "bell", "headphones"];

// ---- how you want them
const style = { who: "mole", fur: "natural", coat: "#ff9ecb", wear: "mix", eyes: 1, fat: 1, voice: 0.5 };
const looks = new Map();
export const setPals = (look) => {
  if (look.coat !== style.coat) for (const [name, { shape, paws }] of looks) if (name.includes("own")) { looks.delete(name); shape.dispose(); paws?.dispose(); }
  for (const name of Object.keys(style)) style[name] = look[name];
};
const mixed = (colour, much) => `#${new THREE.Color(colour).lerp(new THREE.Color("#ffffff"), much).getHexString()}`;
const any = (list) => list[Math.floor(Math.random() * list.length)];
const dressUp = (kind, wanted) => {
  const animal = wanted ?? (style.who === "mix" ? any(ANIMAL_NAMES) : style.who), one = ANIMALS[animal], furs = { natural: one.furs, candy: CANDY, mono: MONO, own: [[style.coat, mixed(style.coat, 0.72), mixed(style.coat, 0.25)]] }[style.fur], turn = Math.floor(Math.random() * furs.length);
  const special = kind === "gold" || kind === "ice" || kind === "bomb", name = kind === "bomb" ? "bomb" : special ? `${kind}-${animal}` : `${animal}-${style.fur}-${turn}`;
  if (!looks.has(name)) {
    if (kind === "bomb") looks.set(name, { shape: joined([[new THREE.SphereGeometry(0.375, 36, 26), "#1b1b20", put(0, 0.5, 0)], [new THREE.CylinderGeometry(0.17, 0.2, 0.18, 24), "#3a3a42", put(0, 0.89, 0)], [new THREE.TorusGeometry(0.16, 0.026, 8, 20, 2.2), "#d9c08a", put(0.2, 0.86, 0.2, 1, 1, 1, 0, -0.75, 0.3)]]), paws: null, material: IRON, lid: plain("#1b1b20", { roughness: 0.3 }), fur: ["#1b1b20"] });
    else {
      // Beaks and noses keep their colour, whatever the fur is.
      const fur = kind === "gold" ? ["#ffcb45", "#ffe08a", "#ffb02e"] : kind === "ice" ? ["#9fe0fb", "#e4f8ff", "#5db4e6"] : style.fur === "natural" || !one.beak ? furs[turn] : [furs[turn][0], furs[turn][1], one.beak];
      looks.set(name, { shape: joined([[bodyShape, fur[0], put(0, 0, 0)], ...one.build(fur)]), paws: pawShape(special ? fur[0] : fur[one.paws ?? 0]), material: kind === "gold" ? GOLD : kind === "ice" ? ICE : one.metal ? IRON : FUR, lid: kind === "gold" ? GOLD : plain(kind === "ice" ? "#8fd4f2" : animal === "panda" ? fur[2] : animal === "robot" ? "#22252d" : fur[0], { roughness: kind === "ice" ? 0.15 : 0.85 }), fur: [...fur.slice(0, 3), fur[one.paws ?? 0]] });
    }
  }
  return { ...looks.get(name), animal, teeth: kind !== "bomb" && Boolean(one.teeth), wide: one.wide ?? 1, beak: Boolean(one.beak) || animal === "robot" };
};

// ---- small things they do while they're up. k goes from 0 to 1 and back.
const ACTS = {
  wave: { long: 1.1, run: (pal, t, k) => { pal.reach(1, 0.5, 0.72 + Math.sin(t * 17) * 0.09, 0.2, k); pal.tilt -= 0.12 * k; pal.smile = k; } },
  tip: { long: 0.95, run: (pal, t, k) => { pal.reach(1, 0.42, 1.02, 0.12, k); pal.hat = 0.3 * k; pal.bow = 0.16 * k; } },
  laugh: { long: 0.9, run: (pal, t, k) => { pal.jiggle = Math.sin(t * 42) * 0.05 * k; pal.smile = 1.2 * k; pal.shut = 0.75 * k; for (const s of [-1, 1]) pal.reach(s, s * 0.13, 0.12, 0.46, k); } },
  yawn: { long: 1.2, run: (pal, t, k) => { pal.smile = 1.5 * k * k; pal.shut = 0.9 * k; pal.reach(-1, -0.1, 0.36, 0.53, k); pal.bow = -0.14 * k; } },
  wiggle: { long: 0.8, run: (pal, t, k) => { pal.tilt += Math.sin(t * 15) * 0.2 * k; pal.smile = k * 0.5; } },
  clap: { long: 0.9, run: (pal, t, k) => { const x = 0.07 + Math.abs(Math.sin(t * 19)) * 0.14; for (const s of [-1, 1]) pal.reach(s, s * x, 0.3, 0.54, k); pal.smile = k; } },
  scratch: { long: 0.9, run: (pal, t, k) => { pal.reach(1, 0.37, 0.6 + Math.sin(t * 36) * 0.045, 0.24, k); pal.tilt += 0.16 * k; pal.shut = 0.35 * k; } },
  hide: { long: 1.25, run: (pal, t, k, part) => { const cover = part < 0.6 ? k : 0; for (const s of [-1, 1]) pal.reach(s, s * (cover ? 0.142 : 0.4), cover ? 0.56 : 0.5, 0.5, part < 0.6 ? 1 : k); pal.smile = part < 0.6 ? 0 : 1.2 * k; } },
  flex: { long: 1.1, run: (pal, t, k) => { for (const s of [-1, 1]) pal.reach(s, s * 0.52, 0.62 + Math.sin(t * 13 + s) * 0.05, 0.16, k); pal.jiggle = Math.sin(t * 13) * 0.05 * k; } },
  nod: { long: 0.8, run: (pal, t, k) => { pal.bow = Math.sin(t * 15) * 0.16 * k; } },
  sing: { long: 1.4, run: (pal, t, k) => { pal.smile = (0.6 + 0.5 * Math.sin(t * 11)) * k; pal.tilt += Math.sin(t * 5.5) * 0.17 * k; pal.shut = 0.6 * k; pal.reach(1, 0.36, 0.28, 0.46, k); } },
  shiver: { long: 1, run: (pal, t, k) => { pal.tilt += Math.sin(t * 60) * 0.045 * k; for (const s of [-1, 1]) pal.reach(s, s * 0.15, 0.16, 0.44, k); } },
};
const LITTLE = ["wave", "tip", "laugh", "yawn", "wiggle", "clap", "scratch", "hide", "nod", "sing"];

const eyeball = new THREE.SphereGeometry(0.118, 22, 16), pupil = new THREE.SphereGeometry(0.066, 16, 10), glint = new THREE.SphereGeometry(0.021, 8, 6), lid = new THREE.SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, 0, QUARTER);
const cross = joined([[box, "#fff", put(0, 0, 0, 0.17, 0.042, 0.03, 0, 0, Math.PI / 4)], [box, "#fff", put(0, 0, 0, 0.17, 0.042, 0.03, 0, 0, -Math.PI / 4)]]);
const tooth = new THREE.BoxGeometry(0.062, 0.095, 0.03);

export class Pal {
  constructor(parent) {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.root.visible = false;
    parent.add(this.root);
    const mesh = (shape, material, where = this.body, shadow = false) => { const made = new THREE.Mesh(shape, material); made.castShadow = made.receiveShadow = shadow; where.add(made); return made; };
    this.shape = mesh(bodyShape, FUR, this.body, true);
    this.eyes = [-1, 1].map((side) => {
      const at = new THREE.Group(), gaze = new THREE.Group();
      at.position.set(side * 0.142, 0.565, 0.29);
      this.body.add(at);
      at.add(gaze);
      const white = mesh(eyeball, WHITE, at), black = mesh(pupil, BLACK, gaze), shine = mesh(glint, WHITE, gaze), out = mesh(cross, BLACK, at), cover = mesh(lid, FUR, at);
      black.position.z = 0.084;
      black.scale.z = 0.72;
      shine.position.set(0.024, 0.032, 0.122);
      out.position.set(0, 0.055, 0.112);
      out.rotation.x = -0.5;
      cover.rotation.order = "ZXY";
      return { side, at, gaze, white, black, out, cover };
    });
    this.teeth = [-1, 1].map((side) => { const made = mesh(tooth, WHITE); made.position.set(side * 0.034, 0.235, 0.385); return made; });
    this.mouth = mesh(small, DARK);
    this.mouth.position.set(0, 0.225, 0.335);
    this.tongue = mesh(small, PINK);
    this.tongue.position.set(0, 0.18, 0.41);
    this.face2 = mesh(EXTRAS.glasses.shape, CLOTH[0]);
    this.neck = mesh(EXTRAS.scarf.shape, CLOTH[0], this.body, true);
    this.prop = mesh(PROPS.clock, TINTED, this.root, true);
    this.paws = [-1, 1].map((side) => { const made = mesh(ball, FUR, this.root, true); made.position.set(side * 0.27, 0.05, 0.37); return Object.assign(made, { side, goal: new V(), much: 0 }); });
    this.spark = mesh(small, SPARK);
    this.spark.position.set(0.4, 0.98, 0.36);
    this.dizzy = new THREE.Group();
    for (let i = 0; i < 4; i += 1) { const star = mesh(starShape, STAR, this.dizzy), a = (i / 4) * Math.PI * 2; star.scale.setScalar(0.09); star.position.set(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62); }
    this.root.add(this.dizzy);
    this.face = { lid: 0, angry: 0, x: 0, y: 0, tongue: 0, gape: 0, out: 0 };
    this.want = { ...this.face };
    this.reset();
  }

  reset() { Object.assign(this, { up: 0, squash: 0, pressing: 0, lean: 0, leanSpeed: 0, turn: 0, flat: 0, dizzyFor: 0, dance: 0, free: false, act: null, beat: null, hat: 0, tilt: 0, bow: 0, smile: 0, shut: 0, jiggle: 0, size: 1, tumble: 0 }); }
  dress(kind, animal) {
    const wear = dressUp(kind, animal), bomb = kind === "bomb", tough = bomb || kind === "tin";
    this.reset();
    Object.assign(this, { kind, busy: true, clock: Math.random() * 9, blink: 1 + Math.random() * 2, voice: clamp(style.voice + (Math.random() - 0.5) * 0.6, 0, 1), animal: wear.animal, coat: wear.fur, mouthWide: wear.wide, size: KINDS[kind]?.size ?? 1 });
    this.shape.geometry = wear.shape;
    this.shape.material = wear.material;
    for (const { cover } of this.eyes) cover.material = wear.lid;
    for (const paw of this.paws) { paw.visible = !bomb; paw.much = 0; if (!bomb) { paw.geometry = wear.paws; paw.material = wear.material; } }
    for (const one of this.teeth) one.visible = wear.teeth;
    this.mouthOn = !wear.beak;
    this.spark.visible = bomb;
    this.prop.visible = Object.hasOwn(PROPS, kind);
    if (this.prop.visible) this.prop.geometry = PROPS[kind];
    // One thing at most on the face and one round the neck.
    const fancy = style.wear === "mix", pick = Math.random(), face = bomb || kind === "gold" ? "" : fancy ? (pick < 0.36 ? any(FACES) : "") : FACES.includes(style.wear) ? style.wear : "", neck = bomb || this.prop.visible ? "" : fancy ? (pick > 0.7 ? any(NECKS) : "") : NECKS.includes(style.wear) ? style.wear : "";
    for (const [mesh, name] of [[this.face2, face], [this.neck, neck]]) { mesh.visible = Boolean(name); if (name) { mesh.geometry = EXTRAS[name].shape; mesh.position.set(...EXTRAS[name].at); mesh.material = EXTRAS[name].cloth ? any(CLOTH) : TINTED; } }
    Object.assign(this.want, { lid: tough ? 0.45 : 0, angry: bomb ? 0.62 : kind === "tin" ? 0.4 : 0, x: 0, y: 0, tongue: 0, gape: 0, out: 0 });
    Object.assign(this.face, this.want);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.setScalar(this.size);
    this.root.visible = true;
    return this;
  }
  leave() { this.busy = this.root.visible = false; }

  do(name) { this.act = { name, time: 0 }; }
  reach(side, x, y, z, much) { const paw = this.paws[side < 0 ? 0 : 1]; paw.goal.set(x, y, z); paw.much = much; }
  hurt(hard = 1) { this.pressing += 9 * hard; this.leanSpeed += (Math.random() - 0.5) * 7; this.act = null; }
  get low() { return lerp(-DEEP, HIGH + (1 - this.size) * 0.3, this.up); }
  get top() { return this.low + HEAD * this.size * (1 - this.squash) * (1 - this.flat * 0.78) + this.hat; }

  update(delta) {
    const { face, want, root, body } = this;
    this.clock += delta;
    this.pressing += (-this.squash * 620 - this.pressing * 21) * delta;
    this.squash = clamp(this.squash + this.pressing * delta, -0.22, 0.55);
    this.leanSpeed += (-this.lean * 130 - this.leanSpeed * 7) * delta;
    this.lean += this.leanSpeed * delta;
    for (const name of Object.keys(face)) face[name] = lerp(face[name], want[name], 1 - Math.exp(-delta * (name === "x" || name === "y" ? 11 : 26)));

    // What they're up to.
    Object.assign(this, { tilt: 0, bow: 0, smile: 0, shut: 0, jiggle: 0, hat: 0 });
    for (const paw of this.paws) paw.much = 0;
    if (this.act) {
      const { long, run } = ACTS[this.act.name], t = (this.act.time += delta), part = t / long;
      if (part >= 1) this.act = null; else run(this, t, Math.min(1, part * 6, (1 - part) * 5), part);
    }

    if (!this.free) root.position.y = this.low;
    const { fat: wide } = style, squash = clamp(this.squash + this.jiggle, -0.3, 0.6), fat = (1 + squash * 0.55 + this.flat * 0.5) * (this.kind === "bomb" ? 1 : wide), wild = this.dizzyFor > 0 ? Math.sin(this.clock * 17) * 0.13 : 0;
    const step = this.beat ?? this.clock * 1.45, bop = Math.sin(step * Math.PI), beat = this.dance ? bop : 0, sway = this.beat === null || this.dance || this.kind === "bomb" ? 0 : bop * 0.05;
    body.scale.set(fat, (1 - squash) * (1 - this.flat * 0.8), fat);
    body.position.y = this.dance ? Math.abs(bop) * 0.09 * this.dance : 0;
    body.rotation.set(this.bow, this.turn + beat * 0.3 * this.dance, this.lean + wild + this.tilt + sway + beat * 0.12 * this.dance);
    this.blink -= delta;
    if (this.blink < -0.12) this.blink = 0.7 + Math.random() * 2.6;
    const closed = this.blink < 0 ? 1 : Math.max(face.lid, this.shut), gape = Math.max(face.gape, this.smile);
    for (const { side, at, gaze, white, out, cover } of this.eyes) {
      const gone = face.out > 0.5;
      at.scale.setScalar(this.kind === "bomb" ? 1 : style.eyes);
      gaze.visible = !gone;
      out.visible = gone;
      white.scale.setScalar(1 + face.gape * 0.16);
      gaze.rotation.set(-0.32 - face.y * 0.5, face.x * 0.62, 0);
      cover.rotation.set(lerp(-1.5, 0.95, closed), 0, side * face.angry);
    }
    this.mouth.visible = this.mouthOn || gape > 0.35;
    this.mouth.scale.set((0.075 + gape * 0.02) * this.mouthWide, 0.012 + gape * 0.085 + face.tongue * 0.05, 0.06);
    this.tongue.visible = face.tongue > 0.05;
    this.tongue.scale.set(0.062, 0.03 + face.tongue * 0.09, 0.03);
    this.tongue.position.y = 0.2 - face.tongue * 0.06;
    this.tongue.rotation.z = Math.sin(this.clock * 26) * 0.35 * face.tongue;
    const grip = this.free ? 1 : clamp((this.up - 0.62) * 3.2, 0, 1), edge = this.free ? 0.2 : (0.05 - root.position.y) / this.size, holds = this.prop.visible ? 1 : 0;
    for (const paw of this.paws) {
      const { side, goal, much } = paw;
      paw.scale.setScalar(Math.max(0.001, grip));
      paw.position.set(lerp(side * lerp(0.27, 0.19, holds), goal.x, much), lerp(edge + holds * 0.12, goal.y, much), lerp(lerp(0.37, 0.47, holds), goal.z, much));
      paw.rotation.x = lerp(0, -1.1, much);
      if (this.free) paw.position.set(side * 0.5, 0.45 + Math.sin(this.clock * 30 + side) * 0.1, 0.1);
    }
    if (holds) { this.prop.scale.setScalar(Math.max(0.001, grip)); this.prop.position.set(0, edge + 0.2 + Math.sin(this.clock * 5) * 0.012, 0.5); this.prop.rotation.set(-0.35, 0, Math.sin(this.clock * 4) * 0.12); }
    this.dizzy.visible = this.dizzyFor > 0 && !this.free;
    if (this.dizzyFor > 0) { this.dizzyFor -= delta; this.dizzy.rotation.y += delta * 7; this.dizzy.position.y = HEAD * (1 - this.squash) * (1 - this.flat * 0.78) + (CAP + 0.12) / this.size; for (const star of this.dizzy.children) star.rotation.y += delta * 5; }
    if (this.spark.visible) this.spark.scale.setScalar(0.045 + Math.random() * 0.04);
  }
}

const out = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const ease = (t) => t * t * (3 - 2 * t);
const TAUNT = 0.24;

// How they come up. Each gives how high, and how far turned, at k from 0 to 1.
const RISES = {
  pop: { long: 0.2, run: (k) => [out(k), 0] },
  peek: { long: 0.66, run: (k) => [k < 0.18 ? 0.56 * ease(k / 0.18) : k < 0.68 ? 0.56 : 0.56 + 0.44 * out((k - 0.68) / 0.32), 0] },
  spin: { long: 0.34, run: (k) => [out(Math.min(1, k * 1.2)), (1 - ease(k)) * -Math.PI * 2] },
  jump: { long: 0.42, run: (k) => [k < 0.4 ? 1.75 * (1 - (1 - k / 0.4) ** 2) : 1.75 - 0.75 * ((k - 0.4) / 0.6) ** 2, 0] },
  slow: { long: 0.5, run: (k) => [ease(k), Math.sin(k * 12) * 0.15 * (1 - k)] },
};
export const LEAVE = ["bye", "flat", "screw", "rocket", "balloon"];

// One key with somebody under it. It keeps the time, the pals only act.
// Everything counts more the longer you go without a miss.
export const times = (row) => (row >= 25 ? 4 : row >= 12 ? 3 : row >= 5 ? 2 : 1);

export class Guest {
  constructor(board, key, kind, pals, stay, { rise = "pop", soon = 0, animal, from = null, calm = false } = {}) {
    const rule = KINDS[kind];
    Object.assign(this, { board, key, kind, pals, rule, left: rule.hits, hops: rule.hops ?? 0, stay: stay * rule.stay, rise: RISES[rise] ? rise : "pop", state: soon > 0 ? "soon" : "rise", soon, time: 0, shown: 0, held: false, escaped: false, gone: false, loose: false, extra: 0, calm, cap: { y: 0, v: 0, was: 0 }, nextAct: 0.25 + Math.random() * 0.9, bye: "bye", cold: false });
    this.wide = kind === "crew" ? key.wide * 0.28 : 0;
    pals.forEach((pal, i) => { pal.dress(kind, animal); pal.root.position.set(key.x + (i - (pals.length - 1) / 2) * this.wide, -DEEP, key.z); pal.update(0); });
    key.resident = this;
    if (rule.skin) board.setSkin(key, rule.skin);
    // Watches where the last hit was.
    this.glance = Math.random() * 0.4;
    if (from) this.fly(from);
  }
  get safe() { return this.kind === "bomb"; }
  get open() { return !this.held && !this.loose && (this.state === "soon" || this.state === "rise" || this.state === "up" || (this.state === "duck" && this.time < TAUNT + 0.05)); }
  get up() { return this.pals.reduce((sum, pal) => sum + pal.up, 0) / this.pals.length; }
  go(state) { this.state = state; this.time = 0; }

  // Comes through the air and lands under this key.
  fly(from) { this.path = { from: from.clone(), high: 2.4, long: 0.62 }; this.go("fly"); this.pals[0].free = true; }
  // Runs to another key and takes that one's cap instead.
  hopTo(next) {
    const { key, board, pals: [pal] } = this, from = pal.root.position.clone().setY(pal.low);
    this.letGo();
    this.key = next;
    this.hops -= 1;
    this.cap = { y: 0, v: 0, was: 0 };
    next.hop = null;
    next.resident = this;
    board.setSkin(next, this.rule.skin ?? next.home);
    this.path = { from, high: 1.15, long: 0.36, before: key };
    pal.free = true;
    pal.turn = 0;
    this.loose = false;
    this.go("fly");
  }
  // The key gets its cap back, whatever happens to whoever was under it.
  letGo(throwIt = 0) {
    const { key, board, cap } = this;
    if (this.loose) return;
    this.loose = true;
    if (key.resident === this) key.resident = null;
    if (cap.y > 0.06 || throwIt) key.hop = { y: Math.max(0, cap.y), v: throwIt || Math.min(2, cap.v), spin: throwIt ? (Math.random() - 0.5) * throwIt : 0, nod: throwIt ? (Math.random() - 0.5) * throwIt : 0, wait: 0, a: key.lean, b: key.nod, times: 0, loud: Boolean(throwIt) };
    else board.push(key, 0.7);
    Object.assign(key, { lift: 0, lean: 0, nod: 0, back: 0, turn: 0 });
    board.setSkin(key);
  }

  // The hammer has landed. True when that was the last hit it needed.
  hit(x, bye = "bye") {
    this.held = false;
    this.left -= 1;
    const close = this.pals.reduce((a, b) => (Math.abs(b.root.position.x - x) < Math.abs(a.root.position.x - x) ? b : a));
    for (const pal of this.pals) pal.hurt(pal === close ? 1 : 0.45);
    if (this.left > 0) {
      if (this.kind === "tin") this.board.setSkin(this.key);
      this.extra += this.kind === "crew" ? 0.12 : 0.55;
      if (this.state === "duck") this.go("up");
      close.dizzyFor = 0.25;
      for (const pal of this.pals) { pal.want.gape = 1; pal.want.lid = 0; }
      this.ouch = 0.25;
      return false;
    }
    this.go("out");
    this.bye = this.pals.length > 1 ? "bye" : bye;
    for (const pal of this.pals) { pal.dizzyFor = 0.62; Object.assign(pal.want, { out: 1, lid: 0, angry: 0, gape: 0.8, tongue: 0.6 }); pal.up = Math.min(1, pal.up + 0.15); pal.turn = 0; }
    return true;
  }
  // Ducks on its own, because of a bang or the end.
  scare() { if (["soon", "rise", "up"].includes(this.state)) { this.escaped = true; this.go("drop"); for (const pal of this.pals) { pal.act = null; Object.assign(pal.want, { gape: 1, lid: 0 }); } } }

  update(delta, pace, eye, beat = null) {
    const { key, pals, board } = this;
    if (!this.held) { this.time += delta * (this.state === "up" ? pace : 1); if (this.state !== "soon" && this.state !== "fly") this.shown += delta; }
    const t = this.time;
    for (const pal of pals) pal.beat = beat;
    if (this.state === "soon") {
      // Something moves under there.
      key.rattle = Math.max(key.rattle, 0.05);
      if (t > this.soon) this.go("rise");
    } else if (this.state === "rise") {
      const { long, run } = RISES[this.rise], k = Math.min(1, t / long), [high, turn] = run(k);
      for (const pal of pals) { pal.up = high; pal.turn = turn; }
      if (this.rise === "peek") for (const pal of pals) { pal.want.x = k < 0.4 ? -1 : k < 0.66 ? 1 : 0; pal.want.y = 0.2; }
      if (k === 1) { if (this.rise === "jump") pals[0].pressing += 5; this.go("up"); }
    } else if (this.state === "up") {
      if (this.ouch > 0 && (this.ouch -= delta) <= 0) { for (const pal of pals) Object.assign(pal.want, { gape: 0, lid: this.kind === "tin" ? 0.6 : 0.2, angry: 0.5 }); }
      if (eye?.y !== undefined) for (const pal of pals) { pal.want.x = clamp((eye.x - key.x) / 4, -1, 1); pal.want.y = clamp(eye.y + key.z * 0.12, -0.6, 1); }
      else if ((this.glance -= delta) < 0) { this.glance = 0.25 + Math.random() * 0.7; for (const pal of pals) { pal.want.x = eye && Math.random() < 0.6 ? clamp((eye.x - key.x) / 5, -1, 1) : (Math.random() - 0.5) * 1.6; pal.want.y = Math.random() * 0.8 - 0.2; } }
      if (!this.safe && (this.nextAct -= delta) < 0) { this.nextAct = 1.1 + Math.random() * 1.8; const pal = any(pals); if (!pal.act) { const name = this.cold ? "shiver" : this.kind === "strong" ? "flex" : any(LITTLE); if (!pal.prop.visible || name === "nod" || name === "wiggle" || name === "flex") pal.do(name); if (name === "sing") this.onSing?.(this); } }
      const late = this.calm ? 0 : clamp((t - this.stay * 0.7) / 0.3, 0, 1);
      for (const pal of pals) pal.up = 1 - late * 0.06 + (beat === null ? Math.sin(pal.clock * 6.5) * 0.018 : Math.abs(Math.sin(beat * Math.PI)) * 0.035);
      if (t > this.stay + this.extra) {
        if (this.hops > 0) { const next = this.onHop?.(this); if (next) { this.hopTo(next); return; } }
        this.go("duck");
        for (const pal of pals) { pal.act = null; Object.assign(pal.want, this.safe ? { lid: 0.2 } : { tongue: 1, gape: 0.7, lid: 0.35, angry: 0, x: 0, y: 0.6 }); }
        this.onTaunt?.(this);
      }
    } else if (this.state === "duck") {
      if (t > TAUNT) { if (!this.escaped) { this.escaped = true; this.onEscape?.(this); } const k = Math.min(1, (t - TAUNT) / 0.15); for (const pal of pals) pal.up = 1 - k * k; if (k === 1) this.finish(); }
    } else if (this.state === "drop") {
      const k = Math.min(1, t / 0.13);
      for (const pal of pals) pal.up = Math.min(pal.up, 1 - k * k);
      if (k === 1) this.finish();
    } else if (this.state === "fly") {
      const { from, high, long } = this.path, k = Math.min(1, t / long), [pal] = pals;
      pal.up = 1;
      pal.root.position.set(lerp(from.x, key.x, k), lerp(from.y, pal.low, k) + Math.sin(k * Math.PI) * high, lerp(from.z, key.z, k));
      pal.root.rotation.z = Math.sin(k * Math.PI) * (key.x > from.x ? -0.5 : 0.5);
      Object.assign(pal.want, { gape: 0.9, lid: 0 });
      // The cap makes room and comes down on the new head.
      key.lift = Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.62) * 2.2;
      this.cap.y = key.lift;
      if (k === 1) { pal.free = false; pal.root.rotation.z = 0; pal.root.position.x = key.x; pal.root.position.z = key.z; pal.want.gape = 0; pal.pressing += 6; this.cap.v = -4; this.shown = 0; this.onArrive?.(this); this.go("up"); }
    } else if (this.state === "out") this.sayBye(t, delta);
    if (this.gone) return;
    for (const pal of pals) pal.update(delta);
    if (this.loose || this.state === "fly") return;

    // The cap rides on their heads, but it isn't stuck: it flies up a little and drops back.
    const tops = pals.map((pal) => pal.top), rest = Math.max(0, tops.reduce((a, b) => a + b, 0) / tops.length - REST), { cap } = this, speed = delta > 0 ? (rest - cap.was) / delta : 0;
    cap.was = rest;
    cap.v -= 34 * delta;
    cap.y += cap.v * delta;
    if (cap.y <= rest) {
      const bump = speed - cap.v;
      if (bump > 4 && this.state !== "rise" && this.state !== "drop") for (const pal of pals) pal.pressing += Math.min(5, bump * 0.35);
      cap.y = rest;
      cap.v = clamp(speed, -12, 4.6);
    }
    key.lift = cap.y;
    const worn = key.lift > 0.05 ? 1 : 0;
    key.lean = worn * (pals.length > 1 ? Math.atan2(tops[2] - tops[0], this.wide * 2) : pals[0].body.rotation.z * 0.9 + Math.sin(pals[0].clock * 5) * 0.025);
    key.nod = worn * (-0.04 + pals[0].bow * 0.6 - pals[0].hat * 0.8);
    key.back = worn * -0.13;
    key.turn = pals.length > 1 ? 0 : pals[0].turn;
  }

  // Five ways to go.
  sayBye(t, delta) {
    const { pals, bye } = this, [pal] = pals;
    if (bye === "flat") {
      pal.flat = t < 0.42 ? Math.min(1, t / 0.05) : 1;
      const k = clamp((t - 0.46) / 0.16, 0, 1);
      pal.up = Math.min(pal.up, 1 - k * k);
      if (k === 1) this.finish();
    } else if (bye === "screw") {
      pal.turn += delta * lerp(9, 34, Math.min(1, t / 0.4));
      const k = clamp((t - 0.2) / 0.5, 0, 1);
      pal.up = Math.min(pal.up, 1 - k * k);
      if (k === 1) this.finish();
    } else if (bye === "rocket" || bye === "balloon") {
      if (!pal.free && t > (bye === "rocket" ? 0.09 : 0.16)) {
        pal.free = true;
        this.letGo(bye === "rocket" ? 9 : 5);
        this.way = bye === "rocket" ? new V((Math.random() - 0.5) * 7, 13.5, -10 - Math.random() * 3) : new V((Math.random() - 0.5) * 3, 5, -1);
        this.onLaunch?.(this);
      }
      if (!pal.free) return;
      const { root } = pal, flown = t - 0.1, long = bye === "rocket" ? 0.95 : 1.15, k = clamp(flown / long, 0, 1);
      if (bye === "balloon") { this.way.x += Math.sin(t * 21) * 120 * delta; this.way.y += (Math.cos(t * 13) * 40 + 9) * delta; this.way.z += (Math.sin(t * 9 + 2) * 50 - 16) * delta; this.way.multiplyScalar(Math.exp(-delta * 1.6)); } else this.way.y -= 11 * delta;
      root.position.addScaledVector(this.way, delta);
      root.rotation.z += delta * (bye === "rocket" ? 13 : Math.sin(t * 15) * 26);
      root.rotation.x -= delta * (bye === "rocket" ? 5 : 3);
      root.scale.setScalar(Math.max(0.02, pal.size * (bye === "rocket" ? 1 - k * 0.72 : 1 - k ** 1.4)));
      this.onTrail?.(this, root.position);
      if (k === 1) { this.onVanish?.(this, root.position); this.finish(); }
    } else {
      const k = clamp((t - 0.42) / 0.2, 0, 1);
      for (const one of pals) one.up = Math.min(one.up, 1 - k * k);
      if (k === 1) this.finish();
    }
  }

  finish() {
    if (this.gone) return;
    this.gone = true;
    for (const pal of this.pals) pal.leave();
    this.letGo();
    this.onGone?.(this);
  }
}
