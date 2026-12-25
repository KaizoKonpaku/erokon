// People you bring yourself. Any model with bones like a person's walks, dances, falls over and gets dressed like everybody else here.
import { Cape } from "../suck/cloth.js";
import { dressUp } from "../suck/extras.js";
import { solidMaterial } from "../suck/fabric.js";
import * as THREE from "../suck/lib/three.js";
import { BACK, GLASSES, HATS, IDLES, MADE_OF, NECK, WALKS } from "../suck/looks.js";
import { library } from "./library.js";

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4;
const { clamp, lerp } = THREE.MathUtils;
const UP = new V(0, 1, 0), SIDES = ["l", "r"];

// ---- how one of them can look
// [key, label, group, lowest, highest]
export const FIGURE_DIALS = [
  ["headSize", "head", "body", 0.5, 2.6], ["neckLong", "neck", "body", 0.3, 2.6], ["bodyLong", "how long", "body", 0.6, 1.7], ["bodyThick", "how wide", "body", 0.6, 2], ["shoulders", "shoulders", "body", 0.6, 1.8],
  ["armLong", "length", "arms", 0.5, 2.2], ["armThick", "how thick", "arms", 0.5, 2.8], ["handSize", "hands", "arms", 0.5, 3.2],
  ["legLong", "length", "legs", 0.5, 2.2], ["legThick", "how thick", "legs", 0.5, 2.8], ["footSize", "feet", "legs", 0.5, 3.2],
];
export const freshFigure = (model = "", name = "") => ({
  kind: "figure", model, name, size: 1, ...Object.fromEntries(FIGURE_DIALS.map(([key]) => [key, 1])),
  tint: "#2f6fd0", tintMuch: 0, paints: [], madeOf: "skin", madeColour: "#f0b429",
  hat: "none", hatColour: "#c23b22", hatSize: 0.5, glasses: "none", glassesColour: "#1c1c1e", neck: "none", neckColour: "#c23b22", back: "none", backColour: "#2f6fd0",
  hairSwing: 0.5, capeSway: 0.5, walk: "walk", idle: "idle", voice: 0.5, mood: 0.15,
});
const LISTS = { madeOf: MADE_OF, hat: HATS, glasses: GLASSES, neck: NECK, back: BACK, walk: WALKS.map(([name]) => name), idle: IDLES.map(([name]) => name) };
const isColour = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");
// A look can come from anyone, so only known things with sensible values get in.
export const cleanFigure = (given) => {
  const look = freshFigure();
  if (!given || typeof given !== "object") return look;
  const set = (key, low, high) => { if (Number.isFinite(given[key])) look[key] = clamp(given[key], low, high); };
  if (/^[0-9a-f]{40}$/.test(given.model ?? "")) look.model = given.model;
  if (typeof given.name === "string") look.name = given.name.slice(0, 24);
  for (const [key, , , low, high] of FIGURE_DIALS) set(key, low, high);
  set("size", 0.2, 4);
  for (const key of ["tintMuch", "hatSize", "hairSwing", "capeSway", "voice"]) set(key, 0, 1);
  set("mood", -1, 1);
  for (const [key, list] of Object.entries(LISTS)) if (list.includes(given[key])) look[key] = given[key];
  for (const key of Object.keys(look)) if ((key === "tint" || key.endsWith("Colour")) && isColour(given[key])) look[key] = given[key];
  if (Array.isArray(given.paints)) look.paints = given.paints.slice(0, 24).filter((one) => Array.isArray(one) && Number.isInteger(one[0]) && one[0] >= 0 && one[0] < 64 && isColour(one[1]) && Number.isFinite(one[2])).map(([n, colour, much]) => [n, colour, clamp(much, 0, 1)]);
  return look;
};
const any = (list) => list[Math.floor(Math.random() * list.length)];
const COLOURS = ["#f4f4ef", "#1c1c1e", "#c23b22", "#ff7a1a", "#e8a90c", "#35b06a", "#19a7a0", "#2f6fd0", "#7b3fd0", "#e0457b"];
export const randomFigure = (from) => {
  const look = { ...freshFigure(from.model, from.name), size: from.size }, wild = Math.random() < 0.5;
  for (const [key, , , low, high] of FIGURE_DIALS) if (Math.random() < 0.6) look[key] = clamp(1 + (Math.random() - 0.42) * (wild ? 1.5 : 0.5), low, high);
  Object.assign(look, { hat: Math.random() < 0.6 ? any(HATS) : "none", glasses: Math.random() < 0.35 ? any(GLASSES) : "none", neck: Math.random() < 0.3 ? any(NECK) : "none", back: Math.random() < 0.3 ? any(BACK) : "none", walk: Math.random() < 0.75 ? "walk" : any(WALKS)[0], idle: any(IDLES)[0], voice: Math.random(), tint: any(COLOURS), tintMuch: Math.random() < 0.3 ? 0.3 + Math.random() * 0.6 : 0 });
  for (const key of ["hatColour", "glassesColour", "neckColour", "backColour"]) look[key] = any(COLOURS);
  if (Math.random() < 0.12) Object.assign(look, { madeOf: any(MADE_OF.slice(1)), madeColour: any(COLOURS) });
  return look;
};

// ---- which bone is which. Every program has its own names for them.
const WORDS = {
  pelvis: ["hips", "hip", "pelvis"], head: ["head"], upperarm: ["upperarm", "uparm", "shldr", "shldrbend", "humerus", "arm", "shoulder"], lowerarm: ["lowerarm", "lowarm", "forearm", "forearmbend", "elbow"], hand: ["hand", "wrist", "palm", "fist"], clavicle: ["clavicle", "collar", "collarbone", "shoulder"],
  thigh: ["thigh", "thighbend", "upperleg", "upleg", "femur", "leg"], calf: ["calf", "lowerleg", "lowleg", "shin", "shank", "knee", "leg"], foot: ["foot", "ankle"], ball: ["ball", "toe", "toes"],
};
// In the names some programs use for people, in their own files.
const GIVEN = { hips: "pelvis", head: "head", shoulder: "clavicle", upperarm: "upperarm", lowerarm: "lowerarm", hand: "hand", upperleg: "thigh", lowerleg: "calf", foot: "foot", toes: "ball" };
const SPARE = new Set(["bone", "joint", "jnt", "jt", "bind", "skin", "def", "org", "rig", "bip", "j", "c", "cc", "base", "sk", "b", "m", "main", "mixamorig"]);
const FINGERS = [["thumb", /thumb/], ["index", /index|point/], ["middle", /mid/], ["ring", /ring/], ["pinky", /pink|little/]];
const readName = (name) => {
  const tokens = name.replace(/^.*[:|]/, "").replace(/mixamorig\d*/i, "").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([A-Z])([A-Z][a-z])/g, "$1 $2").replace(/(left|right)/gi, " $1 ").replace(/[^A-Za-z]+/g, " ").toLowerCase().trim().split(" ");
  const side = tokens.find((one) => ["l", "left", "r", "right"].includes(one))?.[0] ?? "";
  return { side, word: tokens.filter((one) => !SPARE.has(one) && !["l", "left", "r", "right"].includes(one)).join("") };
};
const above = (node, top) => { const list = []; for (let up = node.parent; up && up !== top; up = up.parent) list.push(up); return list; };
const isUnder = (node, top) => { for (let up = node; up; up = up.parent) if (up === top) return true; return false; };
const shared = (first, ...rest) => { for (let up = first; up; up = up.parent) if (rest.every((one) => isUnder(one, up))) return up; return null; };

const findParts = (nodes, given) => {
  const all = nodes.map((node) => ({ node, deep: above(node).length, ...readName(node.name) })).sort((a, b) => a.deep - b.deep), used = new Set(), found = {};
  for (const [bone, node] of Object.entries(given ?? {})) { const side = /^(left|right)/.exec(bone)?.[0], part = GIVEN[bone.replace(/^(left|right)/, "").toLowerCase()]; if (!part || !node) continue; found[side ? `${part}_${side[0]}` : part] = node; used.add(node); }
  const take = (part, side) => { const key = side ? `${part}_${side}` : part; if (found[key]) return; for (const word of WORDS[part]) { const one = all.find((other) => other.side === side && other.word === word && !used.has(other.node)); if (one) { used.add(one.node); found[key] = one.node; return; } } };
  take("pelvis", ""); take("head", "");
  for (const s of SIDES) for (const part of ["thigh", "calf", "foot", "ball", "upperarm", "lowerarm", "hand", "clavicle"]) take(part, s);
  // Some never name the head. Then it's the end of the back.
  found.head ??= all.filter(({ word, side }) => !side && /^(neck|spine)/.test(word)).at(-1)?.node;
  if (["head", "upperarm_l", "upperarm_r", "thigh_l", "thigh_r"].some((part) => !found[part])) return null;
  for (const s of SIDES) {
    for (const [part, top] of [["lowerarm", "upperarm"], ["hand", "lowerarm"], ["calf", "thigh"], ["foot", "calf"], ["ball", "foot"]]) { const node = found[`${part}_${s}`], up = found[`${top}_${s}`]; if (node && (!up || !isUnder(node, up))) delete found[`${part}_${s}`]; }
    if (found[`clavicle_${s}`] && !isUnder(found[`upperarm_${s}`], found[`clavicle_${s}`])) delete found[`clavicle_${s}`];
    // Fingers hang on the hand. Biped files only number them.
    const hand = found[`hand_${s}`], fingers = {};
    if (!hand) continue;
    const under = all.filter(({ node }) => node !== hand && isUnder(node, hand) && !/meta|palm|end|nub|tip/i.test(node.name)), numbered = under.map(({ node }) => [node, /finger\D?(\d)/i.exec(node.name)]).filter(([, hit]) => hit), first = Math.min(...numbered.map(([, hit]) => Number(hit[1])));
    for (const { node, word } of under) { const number = numbered.find(([one]) => one === node)?.[1], name = number ? FINGERS[Number(number[1]) - first]?.[0] : FINGERS.find(([, test]) => test.test(word))?.[0]; if (name) (fingers[name] ??= []).push(node); }
    for (const [name, list] of Object.entries(fingers)) list.slice(0, 3).forEach((node, i) => { found[`${name}_0${i + 1}_${s}`] = node; });
  }
  found.pelvis = shared(found.thigh_l, found.thigh_r, found.head, found.upperarm_l);
  if (!found.pelvis || found.pelvis === found.head) return null;
  // The back is everything between the hips and the head. The neck starts where the arms come off.
  const back = above(found.head, found.pelvis).reverse(), fork = shared(found.head, found.upperarm_l), arms = back.indexOf(fork);
  return { found, spine: back.slice(0, arms + 1), neck: back.slice(arms + 1) };
};

// ---- how everybody here stands when no movement is playing. Every movement is a turn away from this.
const REST = {
  pelvis: [0, 0.168, 0.006], spine_01: [0, 0.258, -0.027], spine_02: [0, 0.332, -0.018], spine_03: [0, 0.397, -0.027], neck_01: [0, 0.753, 0.014], head: [0, 0.853, 0.047],
  clavicle_l: [0.024, 0.676, 0.027], upperarm_l: [0.193, 0.646, 0.02], lowerarm_l: [0.37, 0.444, 0.02], hand_l: [0.508, 0.312, 0.216], thigh_l: [0.113, 0.161, -0.005], calf_l: [0.157, -0.293, 0.03], foot_l: [0.202, -0.743, 0.015], ball_l: [0.205, -0.81, 0.148],
  index_01_l: [0.539, 0.27, 0.325], index_02_l: [0.543, 0.254, 0.349], index_03_l: [0.542, 0.236, 0.369], middle_01_l: [0.558, 0.257, 0.306], middle_02_l: [0.566, 0.228, 0.33], middle_03_l: [0.569, 0.204, 0.35], ring_01_l: [0.566, 0.248, 0.286], ring_02_l: [0.577, 0.22, 0.303], ring_03_l: [0.582, 0.197, 0.319],
  pinky_01_l: [0.568, 0.237, 0.264], pinky_02_l: [0.575, 0.215, 0.274], pinky_03_l: [0.577, 0.199, 0.281], thumb_01_l: [0.509, 0.306, 0.267], thumb_02_l: [0.485, 0.296, 0.291], thumb_03_l: [0.471, 0.282, 0.327],
};
for (const [name, [x, y, z]] of Object.entries(REST)) if (name.endsWith("_l")) REST[name.replace(/_l$/, "_r")] = [-x, y, z];
// The ones that can end up on the ground, and how far the ground is from the bone.
const SOFT = { pelvis: 0.13, spine_03: 0.13, neck_01: 0.07, head: 0.1, upperarm: 0.05, lowerarm: 0.045, hand: 0.03, calf: 0.06, foot: 0.085, ball: 0.026 };
let ground = null, rests = null;
const lowestOf = (moves) => (ground ??= moves.bones.map((name, i) => [i, name, SOFT[name] ?? SOFT[name.replace(/_[lr]$/, "")] ?? 0]).filter(([i, name]) => i && !/^(thumb|index|middle|ring|pinky)/.test(name)));
const restOf = (moves) => (rests ??= moves.bones.map((name) => new V(...(REST[name] ?? [0, 0, 0]))));
const usual = (from, to) => new V(...REST[to]).sub(new V(...REST[from]));
const snap = (way) => { way.normalize(); for (const axis of [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)]) if (Math.abs(way.dot(axis)) > 0.94) return axis.multiplyScalar(Math.sign(way.dot(axis))); return way; };
const frame = (along, across) => { const x = along.clone().normalize(), z = across.clone().addScaledVector(x, -across.dot(x)).normalize(); return new Q().setFromRotationMatrix(new M4().makeBasis(x, new V().crossVectors(z, x), z)); };
const turnIn = (matrix) => { const turn = new Q(); matrix.decompose(new V(), turn, new V()); return turn; };
const spotIn = (matrix) => new V().setFromMatrixPosition(matrix);

// Things that swing about by themselves.
const LOOSE = /\b(hair|tail|ears?\b|ribbon|scarf|cape|cloak|coat|skirt|hood|string|strap|antenna|ahoge|bangs|braid|pony|twintail)|髪|尾|スカート|リボン/;
const loose = (name) => LOOSE.test(`${name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[^A-Za-z]+/g, " ").toLowerCase()} ${name}`);
const FACES = {
  blink: [/^(fcl_eye_close|eye_?blink(_?(left|right|l|r))?|blink|eyes?_?closed?|vrc\.blink|まばたき)$/i], smile: [/^(fcl_mth_joy|mouth_?smile(_?(left|right|l|r))?)$/i, /^(smile|joy|happy|fcl_all_joy|にこり|笑い)$/i], open: [/^(fcl_mth_a|jaw_?open|mouth_?open)$/i, /^(vrc\.v_aa|viseme_aa|aa|a|あ)$/i],
  up: [/^(fcl_brw_surprised|brow_?inner_?up)$/i, /^surprised$/i], down: [/^(fcl_brw_angry|brow_?down_?(left|right|l|r))$/i, /^angry$/i], kiss: [/^(fcl_mth_u|mouth_?pucker)$/i, /^(viseme_u|ou|u|う)$/i], sad: [/^(fcl_mth_sorrow|mouth_?frown_?(left|right|l|r))$/i, /^(sad|sorrow)$/i],
};
const near = (list, share) => { const sorted = Float32Array.from(list).sort(); return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0; };

// ---- reads a file once: which bone does what, how it stands, how thick everything is
export const planOf = (() => {
  const plans = new Map();
  return (id) => {
    if (!plans.has(id)) { const plan = library.find(id).then(makePlan); plan.catch(() => plans.delete(id)); plans.set(id, plan); if (plans.size > 6) plans.delete(plans.keys().next().value); }
    return plans.get(id);
  };
})();
const makePlan = ({ scene, human }) => {
  scene.updateMatrixWorld(true);
  const skins = [], bones = new Set();
  scene.traverse((node) => { if (!node.isSkinnedMesh) return; skins.push(node); for (const bone of node.skeleton.bones) for (let up = bone; up?.isBone; up = up.parent) bones.add(up); });
  const every = [];
  scene.traverse((node) => { if (skins.length ? bones.has(node) : node !== scene) every.push(node); });
  const parts = findParts(every, human);
  if (!parts) throw new Error("not a person");
  let { found } = parts;

  // Where every bone was when the skin was put on it. Files often come in the middle of some movement.
  const rest = new Map(), whole = new Map();
  for (const skin of [...skins].sort((a, b) => b.skeleton.bones.length - a.skeleton.bones.length)) {
    const { bones: list, boneInverses } = skin.skeleton, n = Math.max(0, list.findIndex((bone) => rest.has(bone))), all = rest.has(list[n]) ? rest.get(list[n]).clone().multiply(boneInverses[n]) : new M4();
    list.forEach((bone, i) => { if (!rest.has(bone)) rest.set(bone, all.clone().multiply(boneInverses[i].clone().invert())); });
    whole.set(skin, all);
  }
  // Bones without skin go where they are next to the others.
  const placeOf = (node) => {
    if (rest.has(node)) return;
    if (skins.length && rest.has(node.parent)) { rest.set(node, rest.get(node.parent).clone().multiply(node.matrix)); return; }
    let below = null;
    if (skins.length) node.traverse((one) => { if (!below && rest.has(one)) below = one; });
    rest.set(node, below ? rest.get(below).clone().multiply(below.matrixWorld.clone().invert()).multiply(node.matrixWorld) : node.matrixWorld.clone());
  };
  const list = [];
  found.pelvis.traverse((node) => { if (!node.isSkinnedMesh) list.push(node); });
  for (const { skeleton } of skins) for (const bone of skeleton.bones) if (!list.includes(bone)) list.push(bone);
  for (const node of list) placeOf(node);

  // Turned upright, looking forwards, feet on the floor.
  const at = (part) => spotIn(rest.get(found[part])), legs = () => at("thigh_l").lerp(at("thigh_r"), 0.5);
  const up = snap(at("head").sub(legs())), left = at("upperarm_l").sub(at("upperarm_r"));
  if (!(at("head").distanceTo(legs()) > 1e-6)) throw new Error("no shape");
  left.copy(snap(left.addScaledVector(up, -left.dot(up)))).addScaledVector(up, -left.dot(up)).normalize();
  const ahead = new V().crossVectors(left, up);
  if (found.ball_l && found.ball_r) {
    const toes = SIDES.map((s) => at(`ball_${s}`).sub(at(`foot_${s}`))), forwards = toes.reduce((sum, toe) => sum + toe.dot(ahead) / (toe.length() || 1), 0);
    // Left and right were mixed up in the file.
    if (forwards < -0.6) { found = Object.fromEntries(Object.entries(found).map(([part, node]) => [part.replace(/_([lr])$/, (_, s) => (s === "l" ? "_r" : "_l")), node])); left.negate(); ahead.negate(); }
  }
  const fig = new M4().makeBasis(left, up, ahead).transpose(), low = new V(1e9, 1e9, 1e9), high = low.clone().negate(), spot = new V();
  const meshes = list.filter((node) => node.isMesh), each = (mesh, run) => { const { position } = mesh.geometry.attributes, step = Math.max(1, Math.floor(position.count / 9000)); for (let i = 0; i < position.count; i += step) run(spot.fromBufferAttribute(position, i), i); };
  const toFig = (mesh) => (mesh.isSkinnedMesh ? fig.clone().multiply(whole.get(mesh)).multiply(mesh.bindMatrix) : fig.clone().multiply(rest.get(mesh)));
  for (const mesh of [...skins, ...meshes]) { const by = toFig(mesh); each(mesh, (p) => { p.applyMatrix4(by); low.min(p); high.max(p); }); }
  const raw = high.y - low.y, scale = raw > 2.6 || raw < 0.5 ? 1.72 / raw : 1, middle = legs().applyMatrix4(fig);
  fig.premultiply(new M4().makeTranslation(-middle.x, -low.y, -middle.z)).premultiply(new M4().makeScale(scale, scale, scale));
  for (const [node, matrix] of rest) rest.set(node, fig.clone().multiply(matrix));

  // Which of our bones moves which of theirs, parents first.
  const driven = new Map(Object.entries(found).map(([part, node]) => [node, part]));
  parts.spine.forEach((node, i) => driven.set(node, ["spine_01", "spine_02", "spine_03"][parts.spine.length === 1 ? 1 : Math.round((i / (parts.spine.length - 1)) * 2)]));
  for (const node of parts.neck) driven.set(node, "neck_01");
  const number = new Map(list.map((node, i) => [node, i])), drive = [...driven].filter(([node]) => number.has(node)).sort(([a], [b]) => above(a).length - above(b).length).map(([node, part]) => ({ node, n: number.get(node), part, kind: part.replace(/(_0\d)?_[lr]$/, ""), side: /_([lr])$/.exec(part)?.[1] ?? "", from: spotIn(rest.get(node)), turn: new Q(), way: null, up: -1 }));
  const index = new Map(drive.map((one, i) => [one.node, i])), first = (part) => drive.find((one) => one.part === part);
  for (const one of drive) for (let node = one.node.parent; node; node = node.parent) if (index.has(node)) { one.up = index.get(node); break; }
  const pivot = drive[0].from.clone();
  // A bone on the floor can't be what the hips turn round.
  const hips = first("thigh_l").from.clone().lerp(first("thigh_r").from, 0.5), tall = (high.y - low.y) * scale;
  if (pivot.distanceTo(hips) > tall * 0.2) pivot.copy(hips).y += tall * 0.03;

  // Every bone and every loose part belongs to the nearest one that's moved.
  const owner = list.map((node) => { for (let up = node; up; up = up.parent) if (index.has(up)) return index.get(up); return 0; });
  const nodes = list.map((node, n) => ({ name: node.name, parent: n === drive[0].n ? -1 : number.get(node.parent) ?? drive[0].n, owner: owner[n], rest: rest.get(node), mesh: node.isMesh ? { geometry: node.geometry, material: node.material } : null }));
  const order = [];
  const visit = (n) => { order.push(n); nodes.forEach((node, i) => { if (node.parent === n) visit(i); }); };
  visit(drive[0].n);

  // Points of the skin, by the part they're on.
  const crown = index.get(found.head);
  const points = drive.map(() => []), bare = [], iris = [], called = (mesh) => `${mesh.name} ${[mesh.material].flat().map(({ name }) => name).join(" ")}`, isHair = (mesh) => /hair|wig|afro|bangs|\bhat|helmet/i.test(called(mesh)), isEye = (mesh) => /eye/i.test(called(mesh)) && !/brow|lash|line|shadow|glass/i.test(called(mesh));
  // Big flat sides get a few points in between, so simple models are measured right too.
  const cover = (mesh, by, run) => {
    each(mesh, (p, i) => run(p.applyMatrix4(by), i));
    const { index: corners, attributes: { position } } = mesh.geometry, count = (corners ?? position).count / 3, get = (n) => (corners ? corners.getX(n) : n), spots = [new V(), new V(), new V()], p = new V();
    if (count > 4000) return;
    for (let t = 0; t < count; t += 1) {
      const [a, b, c] = spots.map((one, k) => one.fromBufferAttribute(position, get(t * 3 + k)).applyMatrix4(by)), n = Math.min(12, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (tall * 0.03)));
      if (n > 2) for (let u = 0; u <= n; u += 1) for (let v = 0; v <= n - u; v += 1) run(p.copy(a).multiplyScalar(u / n).addScaledVector(b, v / n).addScaledVector(c, 1 - (u + v) / n), get(t * 3));
    }
  };
  for (const skin of skins) {
    const by = toFig(skin), hairy = isHair(skin), eye = isEye(skin), { skinIndex, skinWeight } = skin.geometry.attributes, which = skin.skeleton.bones.map((bone) => number.get(bone));
    cover(skin, by, (p, i) => { let best = 0; for (let k = 1; k < 4; k += 1) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k; const n = which[skinIndex.getComponent(i, best)]; if (n === undefined) return; points[owner[n]].push(p.x, p.y, p.z); if (owner[n] !== crown) return; if (eye) iris.push(p.clone()); if (n === first("head").n && !hairy) bare.push(p.x, p.y, p.z); });
  }
  for (const mesh of meshes) { const by = rest.get(mesh), n = number.get(mesh); cover(mesh, by, (p) => { points[owner[n]].push(p.x, p.y, p.z); if (owner[n] !== crown) return; if (isEye(mesh)) iris.push(p.clone()); if (!isHair(mesh)) bare.push(p.x, p.y, p.z); }); }

  // How far each limb has to turn to stand like everybody else.
  // Without a next bone, a limb goes where its skin goes.
  const tip = (one) => {
    const list = points[index.get(one.node)] ?? [], all = [], middle = new V();
    for (let k = 0; k < list.length; k += 3) { const p = new V(list[k], list[k + 1], list[k + 2]).sub(one.from); all.push(p); middle.add(p); }
    if (all.length < 8 || middle.divideScalar(all.length).length() < tall * 0.02) return null;
    const way = middle.clone().normalize(), far = near(all.map((p) => p.dot(way)), 0.8) * 0.999, end = all.filter((p) => p.dot(way) >= far).reduce((sum, p, _, { length }) => sum.addScaledVector(p, 1 / length), new V());
    one.reach = near(all.map((p) => p.dot(way)), 0.98);
    return end.length() > tall * 0.03 ? end.normalize() : null;
  };
  for (const s of SIDES) {
    const chain = (names, turn, way = null) => {
      for (let i = 0; i < names.length; i += 1) {
        const one = first(names[i]), next = names.slice(i + 1).map(first).find(Boolean), after = names[i + 1] ?? names[i], before = names[i + 1] ? names[i] : names[i - 1];
        if (!one) return;
        way = next ? next.from.clone().sub(one.from).normalize() : (/^(upperarm|lowerarm|thigh|calf)$/.test(one.kind) && tip(one)) || way;
        if (!way || !(way.length() > 0.5)) { one.turn.copy(turn); continue; }
        one.way = way.clone();
        const now = way.clone().applyQuaternion(turn), goal = usual(before, after).normalize();
        turn = new Q().setFromUnitVectors(now, goal).multiply(turn);
        one.turn.copy(turn);
      }
    };
    chain([`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`], new Q(), new V(s === "l" ? 1 : -1, 0, 0));
    chain([`thigh_${s}`, `calf_${s}`, `foot_${s}`], new Q(), new V(0, -1, 0));
    for (const part of ["foot", "ball"]) first(`${part}_${s}`)?.turn.identity();
    // An arm or a leg in one piece points at where the hand or the foot would be.
    for (const [top, ...more] of [["upperarm", "lowerarm", "hand"], ["thigh", "calf", "foot"]]) if (!more.some((part) => first(`${part}_${s}`))) first(`${top}_${s}`).whole = more.map((part) => `${part}_${s}`);
    const [hand, lower, point, little, collar] = [`hand_${s}`, `lowerarm_${s}`, `index_01_${s}`, `pinky_01_${s}`, `clavicle_${s}`].map(first), last = little ?? first(`ring_01_${s}`);
    if (collar) collar.way = first(`upperarm_${s}`).from.clone().sub(collar.from).normalize();
    if (hand && lower) hand.turn.copy(lower.turn);
    if (hand && point && last) {
      const other = last === little ? "pinky" : "ring", mine = frame(usual(`hand_${s}`, `index_01_${s}`).add(usual(`hand_${s}`, `${other}_01_${s}`)), usual(`${other}_01_${s}`, `index_01_${s}`)), theirs = frame(point.from.clone().add(last.from).addScaledVector(hand.from, -2), point.from.clone().sub(last.from));
      hand.turn.copy(mine.multiply(theirs.invert()));
      // The forearm twists along, or the wrist would look like a sweet wrapper.
      if (lower) { const twist = hand.turn.clone().multiply(lower.turn.clone().invert()), way = usual(`lowerarm_${s}`, `hand_${s}`).normalize(), much = twist.x * way.x + twist.y * way.y + twist.z * way.z; lower.turn.premultiply(new Q().slerp(new Q(way.x * much, way.y * much, way.z * much, twist.w).normalize(), 0.5)); }
    }
    if (hand) for (const [name] of FINGERS) chain([1, 2, 3].map((n) => `${name}_0${n}_${s}`), hand.turn);
  }
  for (const one of drive) {
    const own = turnIn(rest.get(one.node)), outer = one.up < 0 ? null : turnIn(rest.get(one.node.parent));
    one.rest = one.turn.clone().multiply(own);
    one.between = outer ? turnIn(rest.get(drive[one.up].node)).invert().multiply(outer) : null;
  }

  const inHead = every.filter((node) => number.has(node) && isUnder(node, found.head)), eyes = (human?.leftEye && human.rightEye ? [human.leftEye, human.rightEye] : inHead.filter((node) => /^(adj)?(face)?eye(ball)?$/.test(readName(node.name).word))).filter((node) => rest.has(node)).map((node) => spotIn(rest.get(node)));
  // No bones for the eyes, but maybe the eyes themselves.
  if (eyes.length < 2 && iris.length > 7) { const sides = [iris.filter(({ x }) => x > 0), iris.filter(({ x }) => x < 0)]; if (sides.every((side) => side.length > 2)) eyes.splice(0, 9, ...sides.map((side) => side.reduce((sum, p) => sum.add(p), new V()).divideScalar(side.length))); }
  const jaw = human?.jaw ?? inHead.find((node) => /^(lower)?jaw(root)?$/.test(readName(node.name).word));
  const plan = { nodes, order, drive, pivot, tall, points, bare, eyes, jaw: jaw ? number.get(jaw) : -1, skins: skins.map((skin) => ({ geometry: skin.geometry, material: skin.material, bind: skin.bindMatrix.clone(), bones: skin.skeleton.bones.map((bone) => number.get(bone)), inverses: skin.skeleton.boneInverses, words: skin.morphTargetDictionary ?? null })), materials: [] };
  for (const { material } of [...plan.skins, ...nodes.map(({ mesh }) => mesh).filter(Boolean)]) for (const one of [material].flat()) if (!plan.materials.includes(one)) plan.materials.push(one);
  plan.loose = order.filter((n) => loose(nodes[n].name) && !nodes[n].mesh && !index.has(list[n])).slice(0, 90);
  plan.face = faceOf(plan);
  plan.thick = thickOf(plan);
  return plan;
};

// Where the eyes, the chin and the top of the head are, measured from where the head turns.
const faceOf = ({ drive, points, bare, eyes: balls, tall }) => {
  const i = drive.findIndex(({ part }) => part === "head"), { from } = drive[i], unit = tall / 1.75, list = (flat) => { const out = []; for (let k = 0; k < flat.length; k += 3) out.push([flat[k] - from.x, flat[k + 1] - from.y, flat[k + 2] - from.z]); return out; };
  const all = list(points[i]), skin = bare.length > 450 ? list(bare) : all;
  if (all.length < 24) return Object.fromEntries(Object.entries({ corner: 1 / unit, apart: 0.03, eyes: 0.041, eyeFront: 0.111, front: 0.113, back: -0.095, top: 0.153, brow: 0.088, chin: -0.085, wide: 0.073, cheek: 0.073, deep: 0.103, middle: 0.007, ears: 0.001 }).map(([key, value]) => [key, value * unit]));
  const get = (from2, k, test = () => true) => from2.filter(test).map((p) => p[k]), highest = Math.max(...get(all, 1)), low = near(get(skin, 1), 0.02), long = highest - low, half = near(get(all, 0).map(Math.abs), 0.97);
  // Ears and ponytails stick out. The top is where the head gets wide.
  let top = highest;
  for (let y = highest; y > highest - long * 0.5; y -= long * 0.02) { const row = get(all, 0, (p) => Math.abs(p[1] - y) < long * 0.02).map(Math.abs); if (row.length && near(row, 0.85) > half * 0.38) { top = Math.min(highest, y + half * 0.14); break; } }
  const z0 = near(get(skin, 2), 0.02), z1 = near(get(skin, 2), 0.98), fronts = get(skin, 1, (p) => Math.abs(p[0]) < half * 0.35 && p[2] > z0 + (z1 - z0) * 0.72), chin = fronts.length ? near(fronts, 0.02) : low, head = top - chin;
  const seen = balls.length > 1 ? { y: balls.reduce((sum, p) => sum + p.y, 0) / balls.length - from.y, x: Math.abs(balls[0].x - balls[1].x) / 2 } : null, eyes = seen && seen.y > chin && seen.y < top ? seen.y : chin + head * 0.47, cheek = near(get(skin, 0, (p) => Math.abs(p[1] - eyes) < head * 0.06).map(Math.abs), 0.95) || half, apart = seen?.x > cheek * 0.15 ? seen.x : cheek * 0.42, brow = eyes + head * 0.2;
  const round = (p) => Math.abs(p[1] - brow) < head * 0.06, wide = near(get(all, 0, round).map(Math.abs), 0.95) || half, ring = get(all, 2, round), back = ring.length ? near(ring, 0.03) : z0, front = ring.length ? near(ring, 0.97) : z1, nose = (x, w) => { const list = get(skin, 2, (p) => Math.abs(Math.abs(p[0]) - x) < w && Math.abs(p[1] - eyes) < head * 0.08); return list.length ? Math.max(...list) : z1; };
  const deep = Math.max((front - back) / 2, wide * 0.8), middle = (front + back) / 2, corner = near(skin.filter((p) => p[1] > eyes && p[1] < top).map(([x, , z]) => Math.hypot(x / wide, (z - middle) / deep)), 0.93);
  return { corner: corner > 1.16 ? Math.min(corner, 1.42) : 1, apart, eyes, eyeFront: nose(apart, cheek * 0.2), front: nose(0, cheek * 0.2), back: z0, top, brow, chin, wide, cheek, deep, middle, ears: (z0 + z1) / 2 - 0.004 * unit };
};
// How thick each limb is, from the skin on it.
const thickOf = ({ drive, points, tall }) => {
  const unit = tall / 1.75, out = {}, at = (part) => drive.find((one) => one.part === part)?.from, end = (part) => { const one = drive.find((other) => other.part === part); return one?.reach && one.way ? one.from.clone().addScaledVector(one.way, one.reach) : null; };
  for (const [kind, next, plain] of [["upperarm", "lowerarm", 0.05], ["lowerarm", "hand", 0.045], ["thigh", "calf", 0.075], ["calf", "foot", 0.055]]) {
    const a = at(`${kind}_l`), b = at(`${next}_l`) ?? end(`${kind}_l`), list = points[drive.findIndex((one) => one.part === `${kind}_l`)] ?? [], far = [];
    if (a && b) { const way = b.clone().sub(a), long = way.lengthSq(), p = new V(); for (let i = 0; i < list.length; i += 3) { p.set(list[i], list[i + 1], list[i + 2]).sub(a); const t = p.dot(way) / long; if (t > 0.1 && t < 0.9) far.push(p.addScaledVector(way, -t).length()); } }
    out[kind] = clamp(far.length > 8 ? near(far, 0.6) : plain * unit, 0.02 * unit, 0.16 * unit);
  }
  const body = [];
  drive.forEach(({ kind }, i) => { if (/^(pelvis|spine)/.test(kind)) for (let k = 0; k < points[i].length; k += 3) body.push(Math.hypot(points[i][k], points[i][k + 2])); });
  out.body = clamp(body.length > 8 ? near(body, 0.5) : 0.13 * unit, 0.05 * unit, 0.3 * unit);
  return out;
};

// ---- shaping: every part is stretched round its own joint
const along = ({ x, y, z }, thick, long) => { const k = long - thick; return new M4().set(thick + k * x * x, k * x * y, k * x * z, 0, k * x * y, thick + k * y * y, k * y * z, 0, k * x * z, k * y * z, thick + k * z * z, 0, 0, 0, 0, 1); };
const stretchOf = ({ kind, way }, look) => {
  if (kind === "head") return along(UP, look.headSize, look.headSize);
  if (kind === "hand" || FINGERS.some(([name]) => name === kind)) return along(UP, look.handSize, look.handSize);
  if (kind === "foot" || kind === "ball") return along(UP, look.footSize, look.footSize);
  if (kind === "clavicle") return along(way, lerp(1, look.armThick, 0.3), look.shoulders);
  if (kind === "upperarm" || kind === "lowerarm") return along(way ?? UP, look.armThick, look.armLong);
  if (kind === "thigh" || kind === "calf") return along(way ?? UP, look.legThick, look.legLong);
  if (kind === "neck_01") return along(UP, lerp(1, look.bodyThick, 0.35), look.neckLong);
  return along(UP, look.bodyThick, kind === "pelvis" ? 1 : look.bodyLong);
};

const RECOLOUR = "uniform vec4 paint; uniform vec4 allOver;\nvec3 recolour( vec3 base, vec4 by ) { return mix( base, by.rgb * ( 0.3 + dot( base, vec3( 0.3, 0.59, 0.11 ) ) * 1.5 ), by.a ); }\n";
const coat = (from, { madeOf, madeColour }, allOver) => {
  const solid = madeOf !== "skin", holes = Boolean(from.map) && (from.transparent || from.alphaTest > 0), paint = { value: new THREE.Vector4(0, 0, 0, 0) };
  let material;
  if (solid) { material = solidMaterial(madeOf, madeColour, from.normalMap); material.side = from.side; if (holes) Object.assign(material, { map: from.map, alphaTest: 0.4 }); }
  // Flat colours and odd shaders would ignore the sun.
  else if (from.isMeshBasicMaterial || from.isShaderMaterial) material = new THREE.MeshStandardMaterial({ map: from.map ?? null, color: from.color ?? "#c9c5bb", vertexColors: Boolean(from.vertexColors), transparent: from.transparent, opacity: from.opacity ?? 1, alphaTest: from.alphaTest, side: from.side, depthWrite: from.depthWrite, roughness: 0.85 });
  else material = from.clone();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { paint, allOver });
    shader.fragmentShader = solid ? shader.fragmentShader.replace("#include <map_fragment>", "#ifdef USE_MAP\ndiffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif") : `${RECOLOUR}${shader.fragmentShader}`.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = recolour( recolour( diffuseColor.rgb, paint ), allOver );");
  };
  material.customProgramCacheKey = () => (solid ? "figure-solid" : "figure");
  material.userData.paint = paint;
  return material;
};
const tidyUp = (nodes) => { for (const node of nodes) node.removeFromParent(); setTimeout(() => { for (const node of nodes) node.traverse((one) => { if (one.userData.keep) return; one.geometry?.dispose(); one.material?.dispose?.(); }); }, 400); };

export const figureKit = (kit) => ({ Form: Figure, moves: kit.moves, clean: cleanFigure });

export class Figure extends THREE.Group {
  constructor(kit) {
    super();
    const { moves } = kit;
    this.kit = kit;
    // The bones everybody here has. The ones from the file follow along.
    this.bones = moves.bones.map((name) => Object.assign(new THREE.Bone(), { name }));
    this.bone = Object.fromEntries(this.bones.map((bone) => [bone.name, bone]));
    this.bones.forEach((bone, i) => (moves.parents[i] < 0 ? this : this.bones[moves.parents[i]]).add(bone));
    this.joints = moves.bones.map(() => new V());
    this.worlds = moves.bones.map(() => new Q());
    this.spare = [];
    Object.assign(this, { nodes: [], skins: [], coats: [], worn: [], lively: [], strands: [], faces: {}, mood: { blink: 0, smile: 0, open: 0, up: 0, down: 0, kiss: 0, sad: 0 }, blinkIn: 1 + Math.random() * 4, sole: 0, fit: 1, tall: 1.75, grown: 1, mass: 75, ticket: 0, cape: null });
    this.allOver = { value: new THREE.Vector4(0, 0, 0, 0) };
    this.offset = new V();
    this.pull = { at: new V(), speed: new V(), off: new V(), rate: new V() };
  }

  async dress(look) {
    const ticket = (this.ticket += 1), plan = await planOf(look.model);
    if (this.ticket !== ticket) return false;
    this.look = { ...look };
    if (this.plan !== plan) this.unpack(plan);
    const solid = `${look.madeOf} ${look.madeColour}`;
    if (this.solid !== solid) this.newCoats(solid);
    this.build();
    this.paint();
    return true;
  }

  // Their own copy of everything in the file that moves.
  unpack(plan) {
    tidyUp(this.parts ?? []);
    this.plan = plan;
    this.solid = "";
    this.jawIn = this.jawRest = null;
    this.nodes = plan.nodes.map(({ name }) => Object.assign(new THREE.Bone(), { name }));
    plan.nodes.forEach(({ parent }, n) => (parent < 0 ? this : this.nodes[parent]).add(this.nodes[n]));
    this.solids = [];
    const ready = (mesh, from) => { Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false }); mesh.userData = { person: this, keep: true, from }; };
    plan.nodes.forEach(({ mesh }, n) => { if (!mesh) return; const one = new THREE.Mesh(mesh.geometry); ready(one, mesh.material); one.matrixAutoUpdate = false; this.nodes[n].add(one); this.solids.push([one, n]); });
    this.skins = plan.skins.map((skin) => { const mesh = new THREE.SkinnedMesh(skin.geometry); ready(mesh, skin.material); mesh.bind(new THREE.Skeleton(skin.bones.map((n) => this.nodes[n]), skin.inverses.map((one) => one.clone())), skin.bind); this.add(mesh); return mesh; });
    this.faces = Object.fromEntries(Object.entries(FACES).map(([mood, tests]) => { for (const test of tests) { const list = plan.skins.flatMap(({ words }, i) => Object.entries(words ?? {}).filter(([word]) => test.test(word.split(".").at(-1)) || test.test(word)).map(([, n]) => [this.skins[i], n])); if (list.length) return [mood, list]; } return [mood, []]; }));
    this.parts = [this.nodes[plan.drive[0].n], ...this.skins];
  }
  newCoats(solid) {
    const old = this.coats, { plan, look } = this;
    this.solid = solid;
    this.coats = plan.materials.map((material) => coat(material, look, this.allOver));
    const dressed = (material) => { const list = [material].flat().map((one) => this.coats[plan.materials.indexOf(one)]); return Array.isArray(material) ? list : list[0]; };
    for (const mesh of [...this.skins, ...this.solids.map(([one]) => one)]) mesh.material = dressed(mesh.userData.from);
    setTimeout(() => { for (const material of old) material.dispose(); }, 400);
  }

  // Longer legs, a bigger head and so on. Quick enough to run while a slider is dragged.
  build() {
    const { plan, look, kit: { moves } } = this, { drive, nodes, face } = plan, size = drive.map((one) => stretchOf(one, look)), to = [], moved = [];
    drive.forEach((one, i) => {
      const spot = one.up < 0 ? one.from.clone() : one.from.clone().sub(drive[one.up].from).applyMatrix4(size[one.up]).add(to[one.up]);
      if (one.kind === "upperarm" && drive[one.up]?.kind !== "clavicle") spot.x *= look.shoulders;
      to.push(spot);
      moved.push(new M4().makeTranslation(spot.x, spot.y, spot.z).multiply(size[i]).multiply(new M4().makeTranslation(-one.from.x, -one.from.y, -one.from.z)));
    });
    const now = nodes.map(({ rest, owner }) => rest.clone().setPosition(spotIn(rest).applyMatrix4(moved[owner]))), back = now.map((matrix) => matrix.clone().invert());
    nodes.forEach(({ parent }, n) => { const { position, quaternion, scale } = this.nodes[n]; (parent < 0 ? now[n].clone() : back[parent].clone().multiply(now[n])).decompose(position, quaternion, scale); });
    for (const [mesh, n] of this.solids) { mesh.matrix.copy(back[n]).multiply(moved[nodes[n].owner]).multiply(nodes[n].rest); mesh.matrixWorldNeedsUpdate = true; }
    plan.skins.forEach(({ bones, inverses }, k) => { const { boneInverses } = this.skins[k].skeleton; bones.forEach((n, i) => boneInverses[i].copy(back[n]).multiply(moved[nodes[n].owner]).multiply(nodes[n].rest).multiply(inverses[i])); });

    // The same body the way everybody here stands.
    const joint = [], at = {};
    drive.forEach((one, i) => { joint.push(one.up < 0 ? to[0].clone() : to[i].clone().sub(to[one.up]).applyQuaternion(drive[one.up].turn).add(joint[one.up])); at[one.part] ??= joint[i]; });
    at.pelvis = plan.pivot.clone().applyMatrix4(moved[0]);
    this.offset.copy(to[0]).sub(at.pelvis);
    const shoulders = at.upperarm_l.clone().lerp(at.upperarm_r, 0.5), unit = Math.max(0.05, (shoulders.y - at.pelvis.y) / 0.478), put = (name, make) => { at[name] ??= make(); }, between = (a, b, t) => at[a].clone().lerp(at[b], t), next = (name, from, k) => at[from].clone().addScaledVector(usual(from, name), k);
    put("neck_01", () => shoulders.clone().lerp(at.head, 0.4));
    put("spine_02", () => (at.spine_01 && at.spine_03 ? between("spine_01", "spine_03", 0.5) : between("pelvis", "neck_01", 0.28)));
    put("spine_01", () => between("pelvis", "spine_02", 0.55));
    put("spine_03", () => between("spine_02", "neck_01", 0.2));
    // Missing joints are shared out along what there is of the limb.
    const share = (long) => { const one = drive.findLast(({ part }) => long.some(([name]) => name === part)), from = long.findIndex(([name]) => name === one?.part); return one?.reach ? one.reach / long.slice(from).reduce((sum, [, n]) => sum + n, 0) : unit; };
    for (const s of SIDES) {
      const armUnit = share([[`upperarm_${s}`, 0.268], [`lowerarm_${s}`, 0.277], [`hand_${s}`, 0.18]]) * look.armLong, legUnit = share([[`thigh_${s}`, 0.458], [`calf_${s}`, 0.455], [`foot_${s}`, 0.093]]) * look.legLong;
      put(`clavicle_${s}`, () => shoulders.clone().lerp(at[`upperarm_${s}`], 0.12));
      put(`lowerarm_${s}`, () => next(`lowerarm_${s}`, `upperarm_${s}`, armUnit)); put(`hand_${s}`, () => next(`hand_${s}`, `lowerarm_${s}`, armUnit));
      put(`calf_${s}`, () => next(`calf_${s}`, `thigh_${s}`, legUnit)); put(`foot_${s}`, () => next(`foot_${s}`, `calf_${s}`, legUnit)); put(`ball_${s}`, () => next(`ball_${s}`, `foot_${s}`, drive.some(({ part }) => part === `foot_${s}`) ? unit * look.footSize : legUnit));
    }
    moves.bones.forEach((name, i) => { if (i && !at[name]) at[name] = next(name, `hand_${name.at(-1)}`, unit * look.handSize); });
    this.bones.forEach((bone, i) => { if (i) this.joints[i].copy(at[bone.name]); bone.position.copy(this.joints[i]); if (moves.parents[i] >= 0) bone.position.sub(this.joints[moves.parents[i]]); });

    // From the lowest joint down to the ground.
    const feet = drive.map(({ kind }, i) => [kind, i]).filter(([kind]) => kind === "foot" || kind === "ball"), spot = new V();
    let under = 1e9;
    for (const [, i] of feet) for (let k = 0; k < plan.points[i].length; k += 3) under = Math.min(under, spot.fromArray(plan.points[i], k).applyMatrix4(moved[i]).y);
    const ankle = Math.min(1e9, ...feet.map(([, i]) => to[i].y)), floor = Math.min(at.foot_l.y, at.ball_l.y, at.foot_r.y, at.ball_r.y);
    this.sole = under < 1e8 && ankle < 1e8 ? clamp(ankle - under, 0, 0.4) : 0.02 * unit;
    this.fit = (at.pelvis.y - floor) / moves.height;
    this.at = at;
    this.high = at.head.y - floor + this.sole + face.top * look.headSize;
    this.grown = this.high / 1.75;
    this.tall = this.high * look.size;
    this.scale.setScalar(look.size);
    Object.assign(this, { to, back, now, moved, unit, mass: clamp(75 * this.grown ** 2, 12, 260) });
    this.measure();
    this.strandUp();
    this.accessorise();
  }
  async reshape(look) {
    const keys = Object.keys(look);
    this.look = { ...this.look, ...look };
    if (!this.plan) return;
    if (keys.length === 1 && keys[0] === "size") { this.tall = this.high * look.size; this.scale.setScalar(look.size); return; }
    this.build();
  }

  // How thick everything is, for being hit and for falling over.
  measure() {
    const { plan: { thick, face }, look, mass } = this, arm = look.armThick, leg = look.legThick, body = thick.body * look.bodyThick, m = mass / 75, h = look.headSize, r = clamp((face.wide + face.deep) / 2, 0.02, 1) * h, middle = ((face.top + face.chin) / 2) * h, z = face.middle * h, half = Math.max(0.001, ((face.top - face.chin) / 2) * h - r * 0.9);
    this.limbs = [["pelvis", "spine_02", body], ["spine_02", "neck_01", body * 1.08], ["head", [0, middle + half, z], r * 1.05, [0, middle - half, z]], ...SIDES.flatMap((s) => [[`upperarm_${s}`, `lowerarm_${s}`, thick.upperarm * arm * 1.1], [`lowerarm_${s}`, `hand_${s}`, thick.lowerarm * arm * 1.1], [`thigh_${s}`, `calf_${s}`, thick.thigh * leg * 1.05], [`calf_${s}`, `foot_${s}`, thick.calf * leg * 1.05]])];
    this.floppy = [["pelvis", null, "spine_02", body, 13 * m], ["spine_02", "pelvis", "neck_01", body * 1.05, 24 * m], ["head", "spine_02", [0, middle * 2, z * 2], r * 0.9, 5 * m], ...SIDES.flatMap((s) => [[`upperarm_${s}`, "spine_02", `lowerarm_${s}`, thick.upperarm * arm, 2.6 * m], [`lowerarm_${s}`, `upperarm_${s}`, `hand_${s}`, thick.lowerarm * arm, 2.2 * m, "elbow"], [`thigh_${s}`, "pelvis", `calf_${s}`, thick.thigh * leg, 9 * m], [`calf_${s}`, `thigh_${s}`, `foot_${s}`, thick.calf * leg, 5 * m, "knee"]])];
  }

  // Something to hang things on, at a spot of the standing body, that goes wherever part goes.
  hold(part, spot) {
    const { plan: { drive }, now, back } = this, one = drive.find((other) => other.part === part) ?? drive.filter(({ kind }) => /^(spine|pelvis)/.test(kind)).at(-1), holder = new THREE.Group(), turn = new Q(), size = new V();
    now[one.n].decompose(new V(), turn, size);
    holder.position.copy(spot).applyMatrix4(back[one.n]);
    holder.quaternion.copy(turn.invert());
    holder.scale.setScalar(1 / (size.x || 1));
    this.nodes[one.n].add(holder);
    this.worn.push(holder);
    return holder;
  }
  accessorise() {
    if (!this.plan) return;
    const { look, plan: { drive, face, points, bare }, to, moved, unit, scale } = this, none = { hat: "none", glasses: "none", neck: "none", back: "none" }, old = this.worn;
    this.worn = [];
    this.lively = [];
    const wear = (holder, list, size = 1, spot = null) => { for (const thing of list) { const box = new THREE.Group().add(thing); box.scale.setScalar(size); if (spot) box.position.copy(spot); holder.add(box); thing.traverse((node) => { if (node.isMesh) { node.receiveShadow = true; if (look.madeOf !== "skin") { node.material = solidMaterial(look.madeOf, look.madeColour); node.material.side = THREE.DoubleSide; } } if (["spin", "flap", "flame", "sway"].some((key) => node.userData[key])) this.lively.push(node); }); } };
    const head = drive.findIndex(({ part }) => part === "head"), small = (k, wide) => ({ ...Object.fromEntries(Object.entries(face).map(([key, value]) => [key, value / k])), wide: wide / k });
    if (look.hat !== "none" || look.glasses !== "none") {
      const holder = this.hold("head", to[head]), big = lerp(0.6, 1.4, look.hatSize) * (look.hat === "headphones" || look.hat === "halo" ? 1 : face.corner), k = clamp(face.wide / 0.073, 0.2, 8), g = clamp(face.apart / 0.03, 0.2, 8);
      holder.scale.multiplyScalar(look.headSize);
      if (look.hat !== "none") wear(holder, dressUp({ ...look, ...none, hat: look.hat }, small(k, face.wide)).head, k * big, new V(0, face.brow, face.middle).multiplyScalar(1 - big));
      if (look.glasses !== "none") wear(holder, dressUp({ ...look, ...none, glasses: look.glasses }, small(g, face.cheek)).head, g);
    }
    const skin = [];
    if (look.neck !== "none" || look.back !== "none") drive.forEach(({ kind }, i) => { const list = kind === "head" ? bare : /^(neck|spine|clavicle|upperarm)/.test(kind) ? points[i] : [], p = new V(); for (let k = 0; k < list.length; k += 3) { p.fromArray(list, k); if (kind === "head") p.add(to[i]).sub(drive[i].from); else p.applyMatrix4(moved[i]); skin.push([p.x, p.y, p.z, kind]); } });
    if (look.neck !== "none") {
      const i = drive.findIndex(({ part }) => part === "neck_01"), spot = i < 0 ? to[head].clone().lerp(new V(0, (to[drive.findIndex(({ part }) => part === "upperarm_l")].y + to[head].y) / 2, to[head].z), 0.6) : to[i].clone(), round = skin.filter(([, y]) => y > spot.y + 0.01 * unit && y < spot.y + 0.05 * unit), own = round.filter(([, , , kind]) => kind === "neck_01"), ring = (own.length > 11 ? own : round).map(([x, , z]) => Math.hypot(x - spot.x, z - spot.z)), k = clamp((near(ring, 0.5) || 0.06 * unit) / 0.06, 0.2, Math.max(0.6, Math.abs(to[drive.findIndex(({ part }) => part === "upperarm_l")].x) / 0.15)), close = skin.map(([x, y, z]) => [(x - spot.x) / k, (y - spot.y) / k, (z - spot.z) / k]).filter(([, y]) => Math.abs(y) < 0.26);
      const collar = (high, low, margin, steps = 28, widest = 0.12) => Array.from({ length: steps }, (_, n) => { const a = (n / steps) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a), y = high + (low - high) * ((1 + sz) / 2) ** 1.6; const most = sz > 0.3 ? 0.2 : widest, line = close.filter(([px, , pz]) => Math.abs(px * sz - pz * sx) < 0.022 && px * sx + pz * sz > 0), out = (up) => line.reduce((far, [px, py, pz]) => (Math.abs(py - up) < 0.02 ? Math.max(far, px * sx + pz * sz) : far), 0.045); let up = y; while (up < high + 0.05 && out(up) > most) up += 0.01; const far = Math.min(most, out(up)) + margin; return [sx * far, up, sz * far]; });
      wear(this.hold("neck_01", spot), dressUp({ ...look, ...none, neck: look.neck }, { ...small(k, face.wide), collar }).neck, k);
    }
    this.cape?.dispose();
    this.cape = null;
    if (look.back === "cape") { this.cape = new Cape(this, look.madeOf === "skin" ? look.backColour : look.madeColour); this.add(this.cape.mesh); }
    else if (look.back !== "none") {
      const arm = to[drive.findIndex(({ part }) => part === "upperarm_l")], k = clamp(Math.abs(arm.x) / 0.19, 0.2, 6), behind = near(skin.filter(([x, y, , kind]) => kind !== "upperarm" && Math.abs(x) < 0.1 * k && y > arm.y - 0.3 * k && y < arm.y - 0.04 * k).map(([, , z]) => z), 0.06) || -0.1 * k;
      wear(this.hold("spine_03", new V(0, arm.y - 0.249 * k, behind + 0.115 * k)), dressUp({ ...look, ...none, back: look.back }, small(k, face.wide)).chest, k);
    }
    tidyUp(old);
    return scale;
  }

  // Colours only.
  paint(look = this.look) {
    this.look = { ...this.look, ...look };
    const { look: now, coats } = this, set = ({ value }, colour, much) => { const { r, g, b } = new THREE.Color(colour); value.set(r, g, b, much); };
    set(this.allOver, now.tint, now.tintMuch);
    coats.forEach(({ userData }, i) => { const one = now.paints.find(([n]) => n === i); set(userData.paint, one?.[1] ?? "#ffffff", one?.[2] ?? 0); });
  }

  // Puts a pose from the animator on the bones.
  wear(turns, place) {
    const { bones, bone: { pelvis }, kit: { moves }, joints, unit, look } = this;
    for (let i = 1; i < bones.length; i += 1) bones[i].quaternion.fromArray(turns, i * 4);
    pelvis.position.set(place[0] * this.fit, place[1] * this.fit + this.sole, place[2] * this.fit);
    if (!this.plan) return;
    // With other arms and legs the ground is somewhere else, so whatever should touch it is put on it.
    const low = (spots, from, thick) => { const at = [], turn = []; let least = 1e9; for (const [i, name, soft] of lowestOf(moves)) { const up = moves.parents[i]; turn[i] = (this.spare[i] ??= new Q()).copy(bones[i].quaternion); if (name === "pelvis") at[i] = from; else { turn[i].premultiply(turn[up]); at[i] = new V().copy(spots[i]).sub(spots[up]).applyQuaternion(turn[up]).add(at[up]); } if (soft) least = Math.min(least, at[i].y - thick(name, soft)); } return least; };
    const usualLow = low(restOf(moves), new V(place[0], place[1] * 1.068 + 0.026, place[2]), (_, soft) => soft), sizes = { hand: look.handSize, foot: look.footSize, ball: look.footSize, head: look.headSize, spine: look.bodyThick, pelvis: look.bodyThick, neck: look.bodyThick };
    pelvis.position.y += usualLow * unit - low(joints, pelvis.position, (name, soft) => (name.startsWith("ball") ? this.sole : soft * unit * (sizes[name.replace(/_.*/, "")] ?? 1)));
  }
  // Their own bones do what everybody else's do.
  follow() {
    const { plan, worlds, bones, nodes, offset, kit: { moves: { parents } } } = this;
    if (!plan) return;
    bones.forEach((bone, i) => { worlds[i].copy(bone.quaternion); if (parents[i] >= 0) worlds[i].premultiply(worlds[parents[i]]); });
    this.turns ??= [];
    plan.drive.forEach((one, i) => {
      const goal = (this.turns[i] ??= new Q()).copy(worlds[this.numbers?.[one.part] ?? (this.numbers = Object.fromEntries(bones.map(({ name }, n) => [name, n])))[one.part]]).multiply(one.rest), { quaternion, position } = nodes[one.n];
      if (one.whole) { const [a, b, c] = [one.part, ...one.whole].map((part) => this.numbers[part]), bend = usual(one.part, one.whole[0]).normalize().applyQuaternion(worlds[a]), to = this.joints[b].clone().sub(this.joints[a]).applyQuaternion(worlds[a]).add(this.joints[c].clone().sub(this.joints[b]).applyQuaternion(worlds[b])); if (to.lengthSq() > 1e-6) goal.premultiply(new Q().setFromUnitVectors(bend, to.normalize())); }
      if (one.up < 0) { quaternion.copy(goal); position.copy(offset).applyQuaternion(worlds[1]).add(this.bone.pelvis.position); } else quaternion.copy(this.turns[one.up]).multiply(one.between).invert().multiply(goal);
    });
  }
  updateMatrixWorld(force) { this.follow(); super.updateMatrixWorld(force); }

  live(delta, time = 0, speed = 0) {
    const { mood, look, plan } = this;
    if (!look || !plan) return;
    this.blinkIn -= delta;
    if (this.blinkIn < 0) this.blinkIn = 1.5 + Math.random() * 4.5;
    const closing = this.blinkIn < 0.16 ? 1 - Math.abs(this.blinkIn - 0.08) / 0.08 : 0, now = { blink: Math.max(closing, mood.blink), smile: Math.max(mood.smile, look.mood), open: mood.open, up: mood.up, down: Math.max(mood.down, -look.mood * 0.8), kiss: mood.kiss, sad: Math.max(mood.sad, -look.mood) };
    for (const [name, list] of Object.entries(this.faces)) for (const [mesh, n] of list) mesh.morphTargetInfluences[n] = clamp(now[name], 0, 1);
    if (plan.jaw >= 0 && !this.faces.open.length) { const outer = (this.jawIn ??= turnIn(plan.nodes[plan.nodes[plan.jaw].parent].rest)), own = (this.jawRest ??= this.nodes[plan.jaw].quaternion.clone()); this.nodes[plan.jaw].quaternion.copy(outer).invert().multiply(new Q().setFromAxisAngle(new V(1, 0, 0), now.open * 0.42)).multiply(outer).multiply(own); }
    if (delta <= 0) return;
    this.updateMatrixWorld(true);
    const { pull } = this, at = this.bone.head.getWorldPosition(new V()), step = Math.min(delta, 1 / 30);
    if (at.distanceTo(pull.at) > 3) { pull.at.copy(at); for (const one of [pull.speed, pull.off, pull.rate]) one.set(0, 0, 0); this.jumped = true; }
    const quick = at.clone().sub(pull.at).divideScalar(delta), push = quick.clone().sub(pull.speed).divideScalar(delta).clampLength(0, 60).negate();
    pull.at.copy(at);
    pull.speed.copy(quick);
    pull.rate.addScaledVector(push, step).addScaledVector(pull.off, -140 * step).multiplyScalar(Math.max(0, 1 - 9 * step));
    pull.off.addScaledVector(pull.rate, step).clampLength(0, 0.22);
    for (const node of this.lively) { const { spin, flap, flame, sway } = node.userData; if (spin) node.rotation.y += delta * (spin + speed * 6); if (flap) node.rotation.y = flap * (0.35 + Math.sin(time * (this.flying ? 11 : 2)) * (this.flying ? 0.6 : 0.12)); if (flame) { node.visible = Boolean(this.flying); node.scale.y = 0.8 + Math.random() * 0.5; } if (sway) { node.rotation.x = 0.05 * Math.sin(time * 1.7) + pull.off.z * 2; node.rotation.z = 0.05 * Math.cos(time * 1.3) - pull.off.x * 2; } }
    this.sway(step, this.jumped);
    this.jumped = false;
    this.cape?.update(delta, time, { sway: look.capeSway, wind: this.wind ?? 1 });
  }

  // Hair, tails and ribbons hang on springs, one bone after the other.
  strandUp() {
    const { plan: { nodes, loose }, now } = this;
    this.strands = loose.map((n) => {
      const from = spotIn(now[n]), next = nodes.findIndex(({ parent }) => parent === n), way = next >= 0 ? spotIn(now[next]).sub(from) : from.clone().sub(spotIn(now[nodes[n].parent])).multiplyScalar(0.7), long = way.length(), own = turnIn(now[n]);
      return long > 1e-4 ? { n, long, own: own.clone().invert(), way: way.divideScalar(long).applyQuaternion(own.invert()), rest: this.nodes[n].quaternion.clone(), tip: null, was: null } : null;
    }).filter(Boolean);
    this.jumped = true;
  }
  sway(step, fresh) {
    const { strands, nodes, look, scale } = this, soft = look.hairSwing, keep = lerp(0.35, 0.9, soft) ** (step * 60), stiff = lerp(34, 6, soft) * step, most = lerp(0.2, 1.25, soft), outer = new Q(), turn = new Q(), spare = new V(), from = new V(), by = new Q();
    for (const one of strands) {
      const node = nodes[one.n], long = one.long * scale.x;
      node.quaternion.copy(one.rest);
      node.updateWorldMatrix(false, false);
      node.parent.matrixWorld.decompose(spare, outer, spare);
      from.setFromMatrixPosition(node.matrixWorld);
      turn.copy(outer).multiply(one.rest);
      const usualWay = one.way.clone().applyQuaternion(turn), goal = usualWay.clone().multiplyScalar(long).add(from);
      if (fresh || !one.tip || one.tip.distanceTo(goal) > long * 6 + 1) { one.tip = goal.clone(); one.was = goal.clone(); continue; }
      // Hanging upside down, hair falls the other way.
      const down = new V(0, 1, 0).applyQuaternion(turn.clone().multiply(one.own)).add(new V(0, -1, 0)), tip = one.tip.clone().addScaledVector(one.tip.clone().sub(one.was), keep).addScaledVector(usualWay, long * stiff).addScaledVector(down, long * 9 * step);
      one.was.copy(one.tip);
      by.setFromUnitVectors(usualWay, tip.sub(from).normalize());
      const angle = 2 * Math.acos(clamp(Math.abs(by.w), 0, 1));
      if (angle > most) by.slerp(new Q(), 1 - most / angle);
      one.tip.copy(usualWay).applyQuaternion(by).multiplyScalar(long).add(from);
      node.quaternion.copy(outer.invert()).multiply(by).multiply(turn);
      node.updateWorldMatrix(false, false);
    }
  }

  dispose() {
    this.ticket += 1;
    this.cape?.dispose();
    tidyUp([...this.worn, ...(this.parts ?? [])]);
    const { coats, skins } = this;
    setTimeout(() => { for (const material of coats) material.dispose(); for (const { skeleton } of skins) skeleton.dispose(); }, 500);
    this.removeFromParent();
  }
}
