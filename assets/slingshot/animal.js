// An animal that can do everything a person can: stand, run, fall over, wear a hat and be shot out of a slingshot.
import { dressUp } from "../suck/extras.js";
import { solidMaterial } from "../suck/fabric.js";
import * as THREE from "../suck/lib/three.js";
import { BONES, PARENTS, sculpt } from "./animal-shape.js";
import { bake } from "./animal-moves.js";
import { coatMaterials, eyeMaterial } from "./coat.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const { clamp, degToRad, lerp } = THREE.MathUtils;
const ACROSS = new V(1, 0, 0), UP = new V(0, 1, 0), ALONG = new V(0, 0, 1);

// ---- the shape is worked out in the background, and kept for the next one who looks the same
let helper = null, tickets = 0;
const waiting = new Map(), kept = new Map();
const KEYS = ["stand", "feet", "split", "web", "nose", "tailKind", "horns", "mane"];
const bodyKey = (look) => JSON.stringify([KEYS.map((name) => look[name]), look.gait, look.shape]);
const inBackground = (look, fine) => new Promise((done, fail) => {
  const direct = () => { try { done(sculpt(look, fine)); } catch (problem) { fail(problem); } };
  if (helper === false) { direct(); return; }
  try {
    if (!helper) {
      helper = new Worker(new URL("./animal-shape.js", import.meta.url), { type: "module" });
      helper.onmessage = ({ data: { ticket, made, problem } }) => { const one = waiting.get(ticket); waiting.delete(ticket); if (problem) one?.fail(new Error(problem)); else one?.done(made); };
      helper.onerror = () => { helper = false; for (const { direct: run } of waiting.values()) run(); waiting.clear(); };
    }
  } catch { helper = false; direct(); return; }
  const ticket = (tickets += 1);
  waiting.set(ticket, { done, fail, direct });
  helper.postMessage({ ticket, look: { shape: look.shape, ...Object.fromEntries(KEYS.map((key) => [key, look[key]])) }, fine });
});
const shapeOf = (look, fine) => {
  const key = JSON.stringify([fine, KEYS.map((name) => look[name]), look.shape]);
  if (!kept.has(key)) { if (kept.size > 10) kept.delete(kept.keys().next().value); const made = inBackground(look, fine); kept.set(key, made); made.catch(() => kept.delete(key)); }
  return kept.get(key);
};

const LIVELY = ["jaw", "ear_l", "ear_r", "tail_01", "tail_02", "tail_03", "tail_04", "tail_05"];
export const LAYERS = { low: 8, medium: 12, high: 18, ultra: 26 };

export class Animal extends THREE.Group {
  constructor(kit) {
    super();
    this.kit = kit;
    this.bones = BONES.map((name) => Object.assign(new THREE.Bone(), { name }));
    this.bone = Object.fromEntries(this.bones.map((bone) => [bone.name, bone]));
    this.bones.forEach((bone, i) => (PARENTS[i] < 0 ? this : this.bones[PARENTS[i]]).add(bone));
    this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    this.joints = BONES.map(() => new V());
    this.rest = Object.fromEntries(LIVELY.map((name) => [name, new Q()]));
    Object.assign(this, { isAnimal: true, parts: new Map(), worn: [], lids: [], mood: { blink: 0, smile: 0, open: 0, up: 0, down: 0, kiss: 0, sad: 0 }, blinkIn: 1 + Math.random() * 4, earIn: 1 + Math.random() * 3, twitch: [0, 0], wag: 0, sole: 0, fit: 1, ticket: 0, fine: 1, tall: 0.8 });
    this.pull = { at: new V(), speed: new V(), off: new V(), rate: new V() };
    this.coat = coatMaterials();
    this.headHolder = new THREE.Group();
    this.bone.head.add(this.headHolder);
  }

  // Further away, fewer layers of fur are enough.
  get strands() { const { kit } = this, most = LAYERS[kit.quality?.() ?? "high"] ?? 18, far = kit.eye ? kit.eye.position.distanceTo(new V().setFromMatrixPosition(this.matrixWorld)) / this.scale.x : 0; return Math.max(5, Math.round(most * clamp(5.5 / Math.max(1, far), 0.32, 1))); }

  async dress(look) {
    const ticket = (this.ticket += 1), made = await shapeOf(look, this.fine);
    if (this.ticket !== ticket) return false;
    this.look = { ...look };
    this.wearShape(made);
    this.accessorise();
    this.paint();
    return true;
  }

  // Puts a new body on the same bones.
  wearShape(made) {
    if (this.made === made && this.solid === this.look.madeOf) { this.scale.setScalar(this.look.size); return; }
    this.made = made;
    this.solid = this.look.madeOf;
    const { joints } = made, attribute = (array, size, normal = false) => new THREE.BufferAttribute(array, size, normal);
    this.joints.forEach((joint, i) => joint.fromArray(joints, i * 3));
    this.bones.forEach((bone, i) => { const parent = PARENTS[i]; bone.position.copy(this.joints[i]); if (parent >= 0) bone.position.sub(this.joints[parent]); this.skeleton.boneInverses[i].makeTranslation(-this.joints[i].x, -this.joints[i].y, -this.joints[i].z); });
    const shared = { position: attribute(made.place, 3), normal: attribute(made.normal, 3), skinIndex: attribute(made.bone, 4), skinWeight: attribute(made.weight, 4, true), zone: attribute(made.zone, 4, true), stuff: attribute(made.stuff, 4, true), flow: attribute(made.flow, 4, true) };
    const fill = (geometry, index) => { for (const [name, value] of Object.entries(shared)) geometry.setAttribute(name, value); geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.boundingSphere = new THREE.Sphere(new V(0, made.tall / 2, 0), 3 + made.tall); return geometry; };
    const solid = this.solid !== "skin";
    for (const name of [...this.parts.keys()]) this.drop(name);
    this.put("body", fill(new THREE.BufferGeometry(), made.index), solid ? solidMaterial(this.solid, this.look.madeColour) : this.coat.skin, true);
    if (!solid) this.put("fur", fill(new THREE.InstancedBufferGeometry(), made.furry), this.coat.fur, false);
    this.tall = made.tall * this.look.size;
    this.scale.setScalar(this.look.size);
    this.face = { ...made.face };
    this.reach = made.box;
    this.measure();
    const key = bodyKey(this.look);
    if (key !== this.movesFor) { this.movesFor = key; this.kit.moves = bake({ made, look: this.look }); this.kit.onMoves?.(this.kit.moves); }
  }

  // Where its limbs are, how thick and how heavy: for falling over and for being hit.
  measure() {
    const { made: { limbs: { D, W, L, t, R, neck, snout }, frontToe, ballToe }, joints, look: { shape, stand, nose } } = this, at = (name) => joints[BONES.indexOf(name)], from = (name, spot) => new V(...spot).sub(at(name)).toArray();
    const two = stand === 2, winged = nose === "beak", tip = new V(0, -R * 0.1, R * 1.2 + snout * 0.8).applyAxisAngle(ACROSS, this.face.tilt).toArray(), u = degToRad(shape.upright), low = (n) => [0, -Math.cos(u) * D * n, Math.sin(u) * D * n], flip = ([x, y, z], s) => [s === "r" ? -x : x, y, z];
    const sides = ["l", "r"], arm = Math.max(shape.wing * 0.09, 0.012), tail = shape.tail > 0.12 * L && shape.tail > 0.05, tailThick = Math.max(shape.tailThick, 0.012);
    this.mass = clamp(750 * L * D * W, 3, 420) * this.look.size ** 3;
    this.round = clamp(Math.max(W * 0.55, L * 0.3), 0.06, 0.8);
    this.tilt = new Q().setFromAxisAngle(ACROSS, u - Math.PI / 2);
    this.limbs = [
      ["pelvis", "spine_02", D * 0.42, low(0.14)], ["spine_02", "neck_01", D * 0.44, low(0.14)], ["head", tip, R * 0.95], ["neck_01", "head", neck * 1.15],
      ...sides.flatMap((s) => [
        ...(two ? (shape.wing > 0.05 ? [[`upperarm_${s}`, `lowerarm_${s}`, arm], [`lowerarm_${s}`, `hand_${s}`, arm]] : []) : [[`upperarm_${s}`, `lowerarm_${s}`, t * 1.8], [`lowerarm_${s}`, `hand_${s}`, t * 1.2], [`hand_${s}`, flip(from("hand_l", frontToe), s), t * 1.1]]),
        [`thigh_${s}`, `calf_${s}`, t * 2], [`calf_${s}`, `foot_${s}`, t * 1.2], [`foot_${s}`, `ball_${s}`, t * 1.1],
      ]),
      ...(tail ? [["tail_01", "tail_03", tailThick], ["tail_03", "tail_05", tailThick * 0.8]] : []),
    ];
    const M = clamp(750 * L * D * W, 3, 420), back = { axis: [-1, 0, 0], limits: [-0.5, 2] }, knee = { axis: [1, 0, 0], limits: [-0.7, 1.6] };
    this.floppy = [
      ["pelvis", null, "spine_02", D * 0.36, M * 0.27, null, low(0.15)], ["spine_02", "pelvis", "neck_01", D * 0.38, M * 0.3, null, low(0.15)], ["neck_01", "spine_02", "head", Math.max(neck * 0.9, 0.014), M * 0.07], ["head", "neck_01", tip, R * 0.8, M * 0.1],
      ...sides.flatMap((s) => [
        ...(two ? (shape.wing > 0.05 ? [[`upperarm_${s}`, "spine_02", `lowerarm_${s}`, arm, M * 0.03], [`lowerarm_${s}`, `upperarm_${s}`, `hand_${s}`, arm, M * 0.02]] : []) : [[`upperarm_${s}`, "spine_02", `lowerarm_${s}`, Math.max(t * 1.5, 0.014), M * 0.04], [`lowerarm_${s}`, `upperarm_${s}`, flip(from("lowerarm_l", frontToe), s), Math.max(t * 1.05, 0.012), M * 0.03, back]]),
        [`thigh_${s}`, "pelvis", `calf_${s}`, Math.max(t * 1.6, 0.014), M * 0.045], [`calf_${s}`, `thigh_${s}`, flip(from("calf_l", ballToe), s), Math.max(t * 1.05, 0.012), M * 0.03, knee],
      ]),
      ...(tail ? [["tail_01", "pelvis", "tail_03", tailThick, M * 0.02], ["tail_03", "tail_01", "tail_05", tailThick * 0.7, M * 0.015]] : []),
    ];
    // The parts that can be turned by hand, and the spot that is dragged to do it.
    const names = two ? [["upperarm", winged ? "wing" : "arm", "lowerarm"], ["lowerarm", winged ? "wing tip" : "elbow", "hand"]] : [["upperarm", "front leg", "lowerarm"], ["lowerarm", "front knee", "hand"], ["hand", "front foot", from("hand_l", frontToe)]], word = { l: "left", r: "right" }, legs = [["thigh", two ? "leg" : "back leg", "calf"], ["calf", two ? "knee" : "back knee", "foot"], ["foot", two ? "foot" : "back foot", "ball"]];
    this.links = [["head", "head", tip], ["neck_01", "neck", "head"], ["spine_01", "back", "neck_01"], ...sides.flatMap((s) => [...names, ...legs].map(([bone, label, end]) => [`${bone}_${s}`, `${word[s]} ${label}`, Array.isArray(end) ? flip(end, s) : `${end}_${s}`])), ...(tail ? [["tail_01", "tail", "tail_03"], ["tail_03", "tail tip", "tail_05"]] : [])];
  }
  put(name, geometry, material, shadow) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    Object.assign(mesh, { name, castShadow: shadow, receiveShadow: true, frustumCulled: false });
    mesh.userData = { person: this };
    mesh.bind(this.skeleton, new THREE.Matrix4());
    this.add(mesh);
    this.parts.set(name, mesh);
  }
  drop(name) {
    const mesh = this.parts.get(name);
    if (!mesh) return;
    this.remove(mesh);
    mesh.geometry.dispose();
    if (![this.coat.skin, this.coat.fur].includes(mesh.material)) mesh.material.dispose();
    this.parts.delete(name);
  }

  // Eyes, hats, glasses and whatever else they have on.
  accessorise() {
    const { look, face, made: { limbs, joints }, headHolder } = this, solid = look.madeOf !== "skin" ? solidMaterial(look.madeOf, look.madeColour) : null;
    for (const thing of this.worn) { thing.removeFromParent(); thing.traverse((node) => { node.geometry?.dispose(); node.material?.dispose?.(); }); }
    this.worn = [];
    this.lids = [];
    this.lively = [];
    headHolder.rotation.x = face.tilt;
    const wear = (holder, thing) => { holder.add(thing); this.worn.push(thing); thing.traverse((node) => { if (node.isMesh) { node.receiveShadow = true; if (solid) node.material = solid; } if (Object.keys(node.userData).length) this.lively.push(node); }); };

    // ---- eyes, with lids that close
    const { at, r, out } = face.eye;
    this.eyeInk = eyeMaterial();
    const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.eyePatch > 0.2 ? look.patch : look.mask > 0.75 ? look.face : look.main).multiplyScalar(look.coat === "skin" || look.coat === "scales" ? 0.72 : 0.4), roughness: 0.7 });
    for (const side of [1, -1]) {
      const eye = new THREE.Group(), gaze = new V(out[0] * side, out[1], out[2]).lerp(new V(0, 0.02, 1), 0.3).normalize();
      eye.position.set(at[0] * side, at[1], at[2]);
      eye.quaternion.setFromUnitVectors(ALONG, new V(out[0] * side, out[1], out[2]));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), this.eyeInk);
      ball.quaternion.setFromUnitVectors(ALONG, gaze).premultiply(eye.quaternion.clone().invert());
      const lid = (up) => { const mesh = new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), skin); mesh.userData.up = up; mesh.scale.set(1.02, 1, 1); this.lids.push(mesh); return mesh; };
      eye.add(ball, lid(1), lid(-1));
      wear(headHolder, eye);
    }

    // ---- things made for people's heads, made as big as this head
    const big = face.wide / 0.078, small = Object.fromEntries(["apart", "eyes", "eyeFront", "front", "back", "top", "brow", "chin", "wide", "deep", "middle", "ears"].map((name) => [name, face[name] / big]));
    const { neck, D } = limbs, nu = degToRad(look.shape.neckUp), thick = neck / 0.058;
    const ring = Array.from({ length: 48 }, (_, i) => { const [x, y, z] = face.collar[i], mid = look.shape.neck * 0.5; return [x / thick, (y * Math.sin(nu) + z * Math.cos(nu) - mid) / thick, (-y * Math.cos(nu) + z * Math.sin(nu)) / thick]; });
    small.collar = (high, low, margin, steps = 28) => Array.from({ length: steps }, (_, i) => { const a = (i / steps) * Math.PI * 2, [x, y, z] = ring[Math.round((i / steps) * 48) % 48], far = Math.hypot(x, z) || 1; return [x + (x / far) * margin, y + high * 0.6 + (Math.max(low, -0.1) - high) * 0.6 * ((1 + Math.cos(a)) / 2) ** 1.6, z + (z / far) * margin]; });
    const things = dressUp({ ...look, back: look.back === "cape" ? "none" : look.back }, small);
    for (const thing of things.head) { const holder = new THREE.Group().add(thing); holder.scale.setScalar(big); wear(headHolder, holder); }
    for (const thing of things.neck) { const holder = new THREE.Group().add(thing); holder.position.set(0, Math.sin(nu), Math.cos(nu)).multiplyScalar(look.shape.neck * 0.5); holder.rotation.x = Math.PI / 2 - nu; holder.scale.setScalar(thick); wear(this.bone.neck_01, holder); }
    for (const thing of things.chest) { const holder = new THREE.Group().add(thing), k = Math.max(0.4, D / 0.3), u = degToRad(look.shape.upright); holder.rotation.x = Math.PI / 2 - u; holder.scale.setScalar(k); holder.position.set(0, Math.cos(u), -Math.sin(u)).multiplyScalar(D * 0.34 - 0.115 * k); wear(this.bone.spine_03, holder); }
    this.blinked = -1;
  }

  paint(look = this.look) {
    this.look = { ...this.look, ...look };
    const { made, look: now } = this, { limbs } = made, tall = now.shape.legs + limbs.D;
    const start = new V(), u = degToRad(now.shape.upright), way = new V(0, Math.sin(u), Math.cos(u));
    // The middle of the body, from the tail end.
    start.copy(this.joints[BONES.indexOf("pelvis")]).addScaledVector(way, -0.2 * limbs.L).addScaledVector(new V(0, Math.cos(u), -Math.sin(u)), -0.16 * limbs.D);
    const spot = new V(...made.face.eye.at).applyAxisAngle(ACROSS, made.face.tilt).add(this.joints[BONES.indexOf("head")]);
    const furry = this.coat.paint(now, { size: tall, L: limbs.L, W: limbs.W, D: limbs.D, R: limbs.R, face: { eyeWorld: spot }, joints: { start, way } });
    const fur = this.parts.get("fur");
    if (fur) fur.visible = furry;
    this.eyeInk?.userData.paint(now);
  }
  // Only shapes come from the background. Everything else is quick.
  async reshape(look) { this.look = { ...this.look, ...look }; if (this.made) { this.tall = this.made.tall * this.look.size; this.scale.setScalar(this.look.size); this.measure(); } }

  // Puts a pose from the animator on the bones.
  wear(pose, place) {
    for (let i = 1; i < this.bones.length; i += 1) this.bones[i].quaternion.fromArray(pose, i * 4);
    this.bone.pelvis.position.set(place[0], place[1], place[2]);
    for (const name of LIVELY) this.rest[name].copy(this.bone[name].quaternion);
  }

  live(delta, time = 0, speed = 0) {
    const { mood, look, bone, rest, coat: { uniforms } } = this;
    if (!look || !this.made) return;
    this.blinkIn -= delta;
    if (this.blinkIn < 0) this.blinkIn = 1.5 + Math.random() * 5;
    const closing = this.blinkIn < 0.16 ? 1 - Math.abs(this.blinkIn - 0.08) / 0.08 : 0, shut = Math.max(closing, mood.blink), sad = Math.max(mood.sad, -look.mood);
    for (const lid of this.lids) { const up = lid.userData.up, open = up > 0 ? lerp(62, 12, look.lids) + mood.up * 22 - sad * 14 : lerp(58, 34, look.lids); lid.rotation.x = up > 0 ? degToRad(-lerp(open, -8, shut)) : degToRad(180 + lerp(open, 8, shut)); }
    // Jaw, ears and tail move by themselves, on top of whatever the rest is doing.
    const turn = new Q(), by = (name, x, y, z) => bone[name].quaternion.copy(rest[name]).multiply(turn.setFromEuler(new THREE.Euler(x, y, z)));
    by("jaw", clamp(mood.open + mood.smile * 0.12, 0, 1) * (look.nose === "beak" ? 0.42 : 0.55), 0, 0);
    this.earIn -= delta;
    if (this.earIn < 0) { this.earIn = 1.5 + Math.random() * 4; this.twitch[Math.random() < 0.5 ? 0 : 1] = 1; }
    this.twitch = this.twitch.map((amount) => Math.max(0, amount - delta * 3.4));
    const { off } = this.pull;
    ["l", "r"].forEach((s, i) => { const side = i ? -1 : 1, flick = Math.sin(this.twitch[i] * Math.PI * 3) * this.twitch[i] * 0.32; by(`ear_${s}`, -sad * 0.5 - mood.open * 0.3 - off.z * 2.4 + flick * 0.4, 0, -side * (sad * 0.35 + flick) + off.x * 2.4 + side * Math.min(0.5, Math.abs(off.y) * 2)); });
    const wag = clamp(look.mood + mood.smile, 0, 1) * (speed < 0.5 ? 1 : 0.3) * 0.32;
    this.wag += delta * (6 + wag * 22);
    for (let i = 1; i <= 5; i += 1) by(`tail_0${i}`, off.y * 0.5 * i * 0.3, Math.sin(this.wag - i * 0.55) * wag * (0.6 + i * 0.12) - off.x * 0.8, 0);
    this.swingParts(delta);
    uniforms.layers.value = this.strands;
    const fur = this.parts.get("fur");
    if (fur) fur.geometry.instanceCount = this.strands;
    for (const node of this.lively) { const { spin, flap, flame } = node.userData; if (spin) node.rotation.y += delta * (spin + speed * 6); if (flap) node.rotation.y = flap * (0.35 + Math.sin(time * (this.flying ? 11 : 2)) * (this.flying ? 0.6 : 0.12)); if (flame) { node.visible = Boolean(this.flying); node.scale.y = 0.8 + Math.random() * 0.5; } }
  }
  // A spring hangs off the head. Ears, tails and long hair all follow it.
  swingParts(delta) {
    const { pull, look } = this;
    if (delta <= 0) return;
    const at = this.bone.head.getWorldPosition(new V()), step = Math.min(delta, 1 / 30);
    if (at.distanceTo(pull.at) > 3) { pull.at.copy(at); pull.speed.set(0, 0, 0); pull.off.set(0, 0, 0); pull.rate.set(0, 0, 0); }
    const speed = at.clone().sub(pull.at).divideScalar(delta), push = speed.clone().sub(pull.speed).divideScalar(delta).clampLength(0, 60);
    pull.at.copy(at);
    pull.speed.copy(speed);
    push.set(-push.x - speed.x * 1.6, -push.y * 0.5, -push.z - speed.z * 1.6);
    pull.rate.addScaledVector(push, step).addScaledVector(pull.off, -(190 - look.spring * 90) * step).multiplyScalar(Math.max(0, 1 - (16 - look.spring * 12) * step));
    pull.off.addScaledVector(pull.rate, step).clampLength(0, 0.2);
    this.coat.uniforms.swing.value.copy(pull.off).applyQuaternion(this.quaternion.clone().invert()).multiplyScalar(1.1);
  }

  dispose() {
    this.ticket += 1;
    for (const name of [...this.parts.keys()]) this.drop(name);
    for (const thing of this.worn) thing.removeFromParent();
    this.coat.skin.dispose();
    this.coat.fur.dispose();
    this.skeleton.dispose();
    this.removeFromParent();
  }
}
