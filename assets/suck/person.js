// A person: one skeleton, a body made from over a hundred controls, and clothes fitted to it.
import * as THREE from "./lib/three.js";
import { Cape } from "./cloth.js";
import { dressUp } from "./extras.js";
import { browMaterial, clothMaterial, eyeMaterial, furMaterial, hairMaterial, newSwing, shoeMaterial, skinMaterial, solidMaterial } from "./fabric.js";
import { here, loadPack, loadPicture } from "./files.js";
import { drawInk, printOf } from "./ink.js";
import { BEARDS, HAIR, OUTFITS, PLAIN, SKINS } from "./looks.js";

const { clamp } = THREE.MathUtils;
const FUR_LAYERS = 14;

const COVERING = new Set(["beanie", "cap", "cap backwards", "propeller", "top hat", "fedora", "bucket"]);

export const loadKit = async () => {
  const look = (name, colour) => loadPicture(`people/look/${name}.webp`, { colour });
  const [moves, body, sliders, spots, makeup, hair, paint] = await Promise.all([
    loadPack("people/moves.gz"), loadPack("people/shape/body.gz"), loadPack("people/shape/sliders.gz"), fetch(here("people/spots.json")).then((r) => r.json()),
    look("mask-makeup", false), look("mask-hair", false), look("mask-paint", false),
  ]);
  return { moves, body, sliders, spots, masks: { makeup, hair, paint } };
};

// All the files that somebody who looks like this is made of.
const piecesOf = ({ kind, skin, hair: style, outfit, shoes, brows, eyes }) => {
  const shape = (name) => loadPack(`people/shape/${name}.gz`);
  const picture = (name, colour) => loadPicture(`people/look/${name}.webp`, { colour });
  const [tone, number] = SKINS[skin], hair = HAIR[style], bumpy = !PLAIN.has(outfit);
  return [
    shape(`base-${kind}`), shape(outfit), shape(shoes), hair[1] && shape(style), shape(brows), shape("eyelashes01"), shape("low-poly"),
    picture(`${tone}_${kind}_diffuse${number}`), picture(`${outfit}_diffuse`), bumpy ? picture(`${outfit}_normal`, false) : null, bumpy ? picture(`${outfit}_ao`, false) : null,
    picture(`${shoes}_diffuse`), hair[1] && picture(hair[1]), picture(brows), picture("eyelashes01"), picture(`${eyes}_eye`),
  ];
};
// Sets them off early, for somebody who's about to turn up.
export const expect = async (look) => { await Promise.allSettled(piecesOf(look)); };

// How much of each stored body goes into this one.
const mixOf = (look) => {
  const total = look.face.reduce((sum, part) => sum + part, 0) || 1;
  const ends = (amount) => {
    const low = Math.max(0, 1 - 2 * amount), high = Math.max(0, 2 * amount - 1);
    return [low, 1 - low - high, high];
  };
  const [thin, fit, strong] = ends(clamp(look.muscle, 0, 1));
  const [light, middle, heavy] = ends(clamp(look.weight, 0, 1));
  return [
    ...look.face.map((part) => part / total),
    thin * light, thin * middle, thin * heavy, fit * light, fit * heavy, strong * light, strong * middle, strong * heavy,
    Math.max(0, -look.height) * 0.6, Math.max(0, look.height) * 0.6, look.age,
  ];
};

const pointsOf = (base, sliders, look) => {
  const { pos, delta } = base;
  const points = Float32Array.from(pos);
  mixOf(look).forEach((amount, shape) => {
    if (!amount) return;
    const start = shape * pos.length;
    for (let i = 0; i < pos.length; i += 1) points[i] += delta[start + i] * amount;
  });
  for (const slider of sliders.list) {
    const amount = look.shape?.[slider.id];
    const side = amount > 0 ? slider.high : slider.low;
    if (!amount || !side) continue;
    const [from, count] = side, size = Math.abs(amount);
    for (let n = from; n < from + count; n += 1) {
      const i = sliders.id[n] * 3;
      points[i] += sliders.move[n * 3] * size;
      points[i + 1] += sliders.move[n * 3 + 1] * size;
      points[i + 2] += sliders.move[n * 3 + 2] * size;
    }
  }
  for (let i = 0; i < points.length; i += 1) points[i] *= base.scale;
  return points;
};

// Clothes are tied to three points of the body each, so they follow any shape.
const fitted = (pack, points) => {
  if (!pack.ref) return points;
  const { ref, share, off, sizes, count } = pack;
  const stretch = sizes.map((s, k) => (s ? Math.abs(points[s[0] * 3 + k] - points[s[1] * 3 + k]) / s[2] : 0.1) / 4096);
  const result = new Float32Array(count * 3);
  for (let n = 0; n < count; n += 1) {
    const a = ref[n * 3] * 3, b = ref[n * 3 + 1] * 3, c = ref[n * 3 + 2] * 3;
    const u = share[n * 3] / 4096, v = share[n * 3 + 1] / 4096, w = share[n * 3 + 2] / 4096;
    for (let k = 0; k < 3; k += 1) result[n * 3 + k] = points[a + k] * u + points[b + k] * v + points[c + k] * w + off[n * 3 + k] * stretch[k];
  }
  return result;
};

const normalsOf = (pack, points) => {
  const normals = new Float32Array(points.length);
  const { src, idx } = pack;
  for (let i = 0; i < idx.length; i += 3) {
    const a = src[idx[i]] * 3, b = src[idx[i + 1]] * 3, c = src[idx[i + 2]] * 3;
    const ux = points[b] - points[a], uy = points[b + 1] - points[a + 1], uz = points[b + 2] - points[a + 2];
    const vx = points[c] - points[a], vy = points[c + 1] - points[a + 1], vz = points[c + 2] - points[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    normals[a] += nx; normals[a + 1] += ny; normals[a + 2] += nz;
    normals[b] += nx; normals[b + 1] += ny; normals[b + 2] += nz;
    normals[c] += nx; normals[c + 1] += ny; normals[c + 2] += nz;
  }
  return normals;
};

// The parts of a mesh that never change when a slider moves.
const startGeometry = (pack, { hidden, faces, only, layers } = {}) => {
  const { src, idx } = pack;
  let index = [];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    if (hidden?.has(src[a]) && hidden.has(src[b]) && hidden.has(src[c])) continue;
    if (only && !(only(pack.uv[a * 2] / 65535, pack.uv[a * 2 + 1] / 65535) && only(pack.uv[c * 2] / 65535, pack.uv[c * 2 + 1] / 65535))) continue;
    index.push(a, b, c);
  }
  let corners = null, count = src.length, layer = null;
  if (layers) {
    const used = [...new Set(index)], at = new Map(used.map((corner, i) => [corner, i])), flat = index.map((corner) => at.get(corner));
    count = used.length * layers;
    corners = new Uint32Array(count);
    layer = new Float32Array(count);
    index = [];
    for (let n = 0; n < layers; n += 1) {
      used.forEach((corner, i) => { corners[n * used.length + i] = corner; layer[n * used.length + i] = n / (layers - 1); });
      for (const i of flat) index.push(n * used.length + i);
    }
  }
  const bone = new Uint8Array(count * 4), weight = new Uint8Array(count * 4), uv = layers ? new Uint16Array(count * 2) : pack.uv;
  for (let i = 0; i < count; i += 1) {
    const corner = corners ? corners[i] : i, p = src[corner];
    for (let k = 0; k < 4; k += 1) { bone[i * 4 + k] = pack.bone[p * 4 + k]; weight[i * 4 + k] = pack.weight[p * 4 + k]; }
    if (layers) { uv[i * 2] = pack.uv[corner * 2]; uv[i * 2 + 1] = pack.uv[corner * 2 + 1]; }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true));
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(bone, 4));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4, true));
  if (layer) geometry.setAttribute("layer", new THREE.BufferAttribute(layer, 1));
  if (faces) {
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = faces.map((moved) => {
      const whole = pack.ref ? fitted({ ...pack, off: new Int16Array(pack.off.length) }, moved) : moved;
      const out = new Float32Array(count * 3);
      for (let i = 0; i < count; i += 1) for (let k = 0; k < 3; k += 1) out[i * 3 + k] = whole[src[i] * 3 + k];
      return new THREE.BufferAttribute(out, 3);
    });
  }
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.8);
  geometry.userData = { corners, pack };
  return geometry;
};

const fill = (geometry, points, normals) => {
  const { corners, pack } = geometry.userData;
  const position = geometry.attributes.position.array, normal = geometry.attributes.normal.array;
  for (let i = 0; i < position.length / 3; i += 1) {
    const p = pack.src[corners ? corners[i] : i] * 3;
    const size = Math.hypot(normals[p], normals[p + 1], normals[p + 2]) || 1;
    for (let k = 0; k < 3; k += 1) {
      position[i * 3 + k] = points[p + k];
      normal[i * 3 + k] = normals[p + k] / size;
    }
  }
  geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true;
};

// Finds how far out the body is all round the neck, so a necklace rests on it.
const collarOf = (layers, neck) => (high, low, margin, steps = 28, widest = 0.12) => Array.from({ length: steps }, (_, i) => {
  const a = (i / steps) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a);
  const y = high + (low - high) * ((1 + sz) / 2) ** 1.6;
  let out = 0.045;
  for (const points of layers) {
    for (let p = 0; p < points.length; p += 3) {
      if (Math.abs(points[p + 1] - neck.y - y) > 0.014) continue;
      const x = points[p] - neck.x, z = points[p + 2] - neck.z, along = x * sx + z * sz;
      if (along > out && along < (sz > 0.3 ? 0.2 : widest) && Math.abs(x * sz - z * sx) < 0.016) out = along;
    }
  }
  return [sx * (out + margin), y, sz * (out + margin)];
});

let faceMoves = null;
const facesOf = ({ sliders, body }) => (faceMoves ??= sliders.faces.map(([from, count]) => {
  const moved = new Float32Array(body.count * 3);
  for (let n = from; n < from + count; n += 1) for (let k = 0; k < 3; k += 1) moved[sliders.id[n] * 3 + k] = sliders.move[n * 3 + k] * sliders.scale;
  return moved;
}));

export class Person extends THREE.Group {
  constructor(kit) {
    super();
    this.kit = kit;
    const { moves } = kit;
    this.bones = moves.bones.map((name) => Object.assign(new THREE.Bone(), { name }));
    this.bone = Object.fromEntries(this.bones.map((bone) => [bone.name, bone]));
    this.bones.forEach((bone, i) => (moves.parents[i] < 0 ? this : this.bones[moves.parents[i]]).add(bone));
    this.skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    this.parts = new Map();
    this.worn = [];
    this.mood = { blink: 0, smile: 0, open: 0, up: 0, down: 0, kiss: 0, sad: 0 };
    this.blinkIn = 1 + Math.random() * 4;
    this.sole = 0;
    this.fit = 1;
    this.joints = moves.bones.map(() => new THREE.Vector3());
    this.ticket = 0;
    this.swing = newSwing();
    this.pull = { at: new THREE.Vector3(), speed: new THREE.Vector3(), off: new THREE.Vector3(), rate: new THREE.Vector3() };
  }

  // Loads whatever this look needs, then builds, shapes and colours it.
  async dress(look) {
    const ticket = (this.ticket += 1), style = look.hair, hair = HAIR[style];
    const [base, outfit, shoes, locks, brows, lashes, eyes, skinMap, outfitMap, outfitBumps, outfitShade, shoesMap, hairMap, browMap, lashMap, eyeMap, print] = await Promise.all([...piecesOf(look), printOf(look.picture, look.shirtSecond)]);
    if (this.ticket !== ticket) return false;
    Object.assign(this, { look: { ...look }, base, maps: { skinMap, eyeMap, print } });

    const { body, masks } = this.kit;
    const faces = facesOf(this.kit);
    const solid = look.madeOf !== "skin" ? look.madeOf : "";
    const dressed = `${look.outfit} ${look.shoes}`;
    const beard = BEARDS.indexOf(look.beard);
    const head = (u, v) => u > 0.63 && v > 0.13 && v < 0.84;
    const wanted = [
      ["body", `${dressed} ${solid}`, () => startGeometry(body, { hidden: new Set([...outfit.hidden, ...shoes.hidden]), faces }), () => skinMaterial(masks)],
      ["outfit", `${look.outfit} ${solid}`, () => startGeometry(outfit), () => clothMaterial({ map: outfitMap, normalMap: outfitBumps, aoMap: outfitShade }, this.swing)],
      ["shoes", `${look.shoes} ${solid}`, () => startGeometry(shoes), () => shoeMaterial(shoesMap)],
      ["eyes", solid, () => startGeometry(eyes), () => eyeMaterial()],
      ["brows", `${look.brows} ${solid}`, () => startGeometry(brows, { faces }), () => browMaterial(browMap)],
      ["lashes", solid, () => startGeometry(lashes, { faces }), () => browMaterial(lashMap)],
      locks && !(solid && COVERING.has(look.hat)) && ["hair", `${style} ${solid}`, () => startGeometry(locks), () => hairMaterial(hairMap, hair[2], false, this.swing)],
      locks && !solid && ["wisps", style, () => startGeometry(locks), () => hairMaterial(hairMap, hair[2], true, this.swing)],
      beard > 0 && !solid && ["beard", "beard", () => startGeometry(body, { only: (u, v) => head(u, v) && u > 0.79, layers: FUR_LAYERS }), furMaterial],
      ["fuzz", "afro01"].includes(look.hair) && !solid && ["fuzz", "fuzz", () => startGeometry(body, { only: (u, v) => head(u, v) && u < 0.86, layers: FUR_LAYERS }), furMaterial],
      look.fur > 0 && !solid && ["fur", dressed, () => startGeometry(body, { hidden: new Set([...outfit.hidden, ...shoes.hidden]), only: (u, v) => !(u < 0.16 && v > 0.53 && v < 0.65) && !(u > 0.74 && v < 0.15), layers: FUR_LAYERS }), furMaterial],
    ].filter(Boolean);

    const keep = new Set(wanted.map(([name]) => name));
    for (const name of [...this.parts.keys()]) if (!keep.has(name)) this.drop(name);
    for (const [name, key, build, material] of wanted) {
      const old = this.parts.get(name);
      if (old && old.userData.key === key) continue;
      this.drop(name);
      const geometry = build();
      const mesh = new THREE.SkinnedMesh(geometry, solid ? solidMaterial(solid, look.madeColour, name === "outfit" ? outfitBumps : null, this.swing) : material());
      mesh.name = name;
      mesh.castShadow = !["wisps", "brows", "lashes", "eyes", "beard", "fuzz", "fur"].includes(name);
      mesh.receiveShadow = true;
      mesh.renderOrder = { wisps: 3, lashes: 2, brows: 1 }[name] ?? 0;
      mesh.userData = { key, person: this };
      mesh.frustumCulled = false;
      mesh.bind(this.skeleton, new THREE.Matrix4());
      this.add(mesh);
      this.parts.set(name, mesh);
    }
    this.reshape();
    await this.paint();
    return this.ticket === ticket;
  }

  drop(name) {
    const mesh = this.parts.get(name);
    if (!mesh) return;
    this.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.parts.delete(name);
  }

  // Moves every point to fit the current look. Quick enough to run while a slider is dragged.
  reshape(look = this.look) {
    const { body, moves, sliders } = this.kit;
    this.look = { ...this.look, ...look };
    const points = pointsOf(this.base, sliders, this.look);
    const done = new Map();
    let lowest = Infinity;
    for (const [name, mesh] of this.parts) {
      const { pack } = mesh.geometry.userData;
      if (!done.has(pack)) {
        const place = fitted(pack, points);
        done.set(pack, [place, normalsOf(pack, place)]);
      }
      const [place, normals] = done.get(pack);
      // A looser or tighter fit moves the cloth out or in.
      if (name === "outfit" && this.look.fit && !mesh.userData.fitted) {
        for (let i = 0; i < place.length; i += 3) { const size = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1, out = (this.look.fit * (this.look.fit > 0 ? 0.03 : 0.005)) / size; place[i] += normals[i] * out; place[i + 1] += normals[i + 1] * out * 0.3; place[i + 2] += normals[i + 2] * out; }
      }
      fill(mesh.geometry, place, normals);
      if (name === "shoes") for (let i = 1; i < place.length; i += 3) lowest = Math.min(lowest, place[i]);
    }
    this.joints.forEach((joint, i) => {
      joint.set(0, 0, 0);
      if (i === 0) return;
      const cube = body.cubes[i];
      for (const p of cube) joint.x += points[p * 3] / cube.length, joint.y += points[p * 3 + 1] / cube.length, joint.z += points[p * 3 + 2] / cube.length;
    });
    this.bones.forEach((bone, i) => {
      const parent = moves.parents[i];
      bone.position.copy(this.joints[i]);
      if (parent >= 0) bone.position.sub(this.joints[parent]);
      this.skeleton.boneInverses[i].makeTranslation(-this.joints[i].x, -this.joints[i].y, -this.joints[i].z);
    });
    const at = (name) => this.joints[moves.bones.indexOf(name)];
    const floor = Math.min(at("foot_l").y, at("ball_l").y);
    this.sole = floor - lowest;
    this.fit = (at("pelvis").y - floor) / moves.height;
    this.measure(points, at("head"));
    if (this.look.neck !== "none") this.face.collar = collarOf([points, done.get(this.parts.get("outfit")?.geometry.userData.pack)?.[0]].filter(Boolean), at("neck_01"));
    this.tall = (this.face.top + at("head").y - lowest) * (this.look.size ?? 1);
    this.scale.setScalar(this.look.size ?? 1);
    this.accessorise();
  }

  // Finds where the eyes, ears and top of the head ended up, so glasses and hats fit.
  measure(points, head) {
    const { body } = this.kit;
    const eye = [0, 0, 0];
    for (const p of body.eyesAt[0]) for (let k = 0; k < 3; k += 1) eye[k] += points[p * 3 + k] / body.eyesAt[0].length;
    const brow = eye[1] + 0.047;
    let top = -Infinity, wide = 0, front = -Infinity, back = Infinity, browFront = -Infinity, browBack = Infinity, eyeFront = -Infinity, earZ = 0, ears = 0, chin = Infinity;
    for (const p of (this.skinPoints ??= [...new Set(body.src)])) {
      const x = points[p * 3], y = points[p * 3 + 1], z = points[p * 3 + 2];
      if (y < eye[1] - 0.16) continue;
      if (y > top) top = y;
      if (Math.abs(y - brow) < 0.01) { wide = Math.max(wide, Math.abs(x)); browFront = Math.max(browFront, z); browBack = Math.min(browBack, z); }
      if (Math.abs(y - eye[1]) < 0.012) {
        if (Math.abs(x) < 0.012) front = Math.max(front, z);
        back = Math.min(back, z);
        if (Math.abs(Math.abs(x) - Math.abs(eye[0])) < 0.015) eyeFront = Math.max(eyeFront, z);
        if (Math.abs(x) > 0.076) { earZ += z; ears += 1; }
      }
      if (Math.abs(x) < 0.01 && z > eye[2] - 0.02) chin = Math.min(chin, y);
    }
    this.face = {
      apart: Math.abs(eye[0]), eyes: eye[1] - head.y, eyeFront: eyeFront - head.z, front: front - head.z, back: back - head.z, top: top - head.y, brow: brow - head.y, chin: chin - head.y,
      wide, deep: (browFront - browBack) / 2, middle: (browFront + browBack) / 2 - head.z, ears: (ears ? earZ / ears : eye[2] - 0.09) - head.z,
    };
  }

  accessorise() {
    for (const thing of this.worn) { thing.removeFromParent(); thing.traverse((node) => { node.geometry?.dispose(); node.material?.dispose(); }); }
    this.worn = [];
    this.lively = [];
    this.cape?.dispose();
    this.cape = null;
    if (this.look.back === "cape") {
      this.cape = new Cape(this, this.look.madeOf === "skin" ? this.look.backColour : this.look.madeColour);
      this.add(this.cape.mesh);
    }
    const { look } = this;
    const things = dressUp(look, this.face);
    for (const [bone, list] of [["head", things.head], ["spine_03", things.chest], ["neck_01", things.neck]]) {
      for (const thing of list) {
        this.bone[bone].add(thing);
        this.worn.push(thing);
        thing.traverse((node) => {
          if (node.isMesh) node.receiveShadow = true;
          if (Object.keys(node.userData).length) this.lively.push(node);
        });
      }
    }
    if (look.madeOf !== "skin") for (const thing of this.worn) thing.traverse((node) => { if (node.material) { node.material = solidMaterial(look.madeOf, look.madeColour); node.material.side = THREE.DoubleSide; } });
  }

  // Puts the colours on without rebuilding anything.
  async paint(look = this.look) {
    this.look = { ...this.look, ...look };
    const now = this.look;
    const { skinMap, eyeMap } = this.maps;
    const tattoos = JSON.stringify(now.tattoos ?? []);
    if (tattoos !== this.tattoos) {
      this.tattoos = tattoos;
      this.ink = await drawInk(now.tattoos ?? [], this.kit.spots, this.ink);
    }
    if (now.madeOf !== "skin") return;
    const paint = (name, ...rest) => this.parts.get(name)?.material.userData.paint?.(...rest);
    paint("body", now, skinMap, SKINS[now.skin][3], this.ink);
    paint("outfit", now, OUTFITS.find(([file]) => file === now.outfit)?.[3], this.maps.print);
    paint("shoes", now);
    paint("eyes", now, eyeMap);
    paint("brows", now.browColour);
    paint("lashes", "#0c0908", now.lashes);
    const hair = this.parts.get("hair");
    if (hair) {
      const { array } = hair.geometry.attributes.position;
      let low = Infinity, high = -Infinity;
      for (let i = 1; i < array.length; i += 3) { low = Math.min(low, array[i]); high = Math.max(high, array[i]); }
      const covered = COVERING.has(now.hat);
      const hatLine = covered ? this.joints[this.kit.moves.bones.indexOf("head")].y + this.face.brow + 0.014 : 9;
      paint("hair", now, low, high, hatLine);
      paint("wisps", now, low, high, hatLine);
    }
    const mask = this.kit.masks.hair;
    paint("beard", { colour: now.beardColour, reach: 0.002 + now.beardLength * now.beardLength * 0.075, many: 820 - now.beardLength * 260, cut: BEARDS.indexOf(now.beard), mask, channel: new THREE.Vector3(1, 0, 0), whole: 0, droop: 0.55 });
    const flat = now.hair === "fuzz" || COVERING.has(now.hat);
    paint("fuzz", { colour: now.hairColour, reach: flat ? 0.002 + now.hairLength * 0.009 : 0.025 + now.hairLength * 0.085, many: flat ? 900 : 520, cut: 0, mask, channel: new THREE.Vector3(0, 1, 0), whole: 0, droop: 0 });
    paint("fur", { colour: now.furColour, reach: 0.004 + now.fur * 0.05, many: 620 - now.fur * 250, cut: 0, mask, channel: new THREE.Vector3(1, 1, 1), whole: 1, droop: 0.55 });
  }

  // Puts a pose from the animator on the bones.
  wear(pose, place) {
    for (let i = 1; i < this.bones.length; i += 1) this.bones[i].quaternion.fromArray(pose, i * 4);
    this.bone.pelvis.position.set(place[0] * this.fit, place[1] * this.fit + this.sole, place[2] * this.fit);
  }

  live(delta, time = 0, speed = 0) {
    const { mood, look } = this;
    if (!look) return;
    this.blinkIn -= delta;
    if (this.blinkIn < 0) this.blinkIn = 1.5 + Math.random() * 4.5;
    const closing = this.blinkIn < 0.16 ? 1 - Math.abs(this.blinkIn - 0.08) / 0.08 : 0;
    const resting = look.mood ?? 0;
    const amounts = [Math.max(closing, mood.blink), Math.max(mood.smile, resting), mood.open, mood.up, Math.max(mood.down, -resting * 0.8), mood.kiss, Math.max(mood.sad, -resting)];
    for (const name of ["body", "brows", "lashes"]) {
      const to = this.parts.get(name)?.morphTargetInfluences;
      if (to) for (let i = 0; i < amounts.length; i += 1) to[i] = amounts[i];
    }
    this.swingParts(delta, time);
    for (const node of this.lively ?? []) {
      const { spin, flap, sway, flame } = node.userData;
      if (spin) node.rotation.y += delta * (spin + speed * 6);
      if (flap) node.rotation.y = flap * (0.35 + Math.sin(time * (this.flying ? 11 : 2)) * (this.flying ? 0.6 : 0.12));
      if (sway && look.extrasMove) { const { off } = this.pull; node.rotation.x = 0.05 * Math.sin(time * 1.7) + off.z * 4 * look.extrasSwing; node.rotation.z = 0.05 * Math.cos(time * 1.3) - off.x * 4 * look.extrasSwing; }
      if (flame) { node.visible = Boolean(this.flying); node.scale.y = 0.8 + Math.random() * 0.5; }
    }
  }

  // A spring hangs off the head. Hair, hats and balloons all follow it.
  swingParts(delta, time) {
    const { look, pull, swing } = this;
    if (delta <= 0) return;
    const at = this.bone.head.getWorldPosition(new THREE.Vector3()), step = Math.min(delta, 1 / 30);
    if (at.distanceTo(pull.at) > 3) { pull.at.copy(at); pull.speed.set(0, 0, 0); pull.off.set(0, 0, 0); pull.rate.set(0, 0, 0); }
    const speed = at.clone().sub(pull.at).divideScalar(delta), push = speed.clone().sub(pull.speed).divideScalar(delta).clampLength(0, 60);
    pull.at.copy(at);
    pull.speed.copy(speed);
    const wind = this.wind ?? 1, stiff = 190 - look.spring * 90, calm = 17 - look.spring * 14;
    const drag = speed.clone().clampLength(0, 14).multiplyScalar(-2.2);
    push.set(-push.x + drag.x + wind * (2.4 + 2 * Math.sin(time * 1.3)), -push.y * 0.4, -push.z + drag.z + wind * 1.2 * Math.sin(time * 0.9 + 1));
    pull.rate.addScaledVector(push, step).addScaledVector(pull.off, -stiff * step).multiplyScalar(Math.max(0, 1 - calm * step));
    pull.off.addScaledVector(pull.rate, step).clampLength(0, 0.22);
    const local = pull.off.clone().applyQuaternion(this.quaternion.clone().invert());
    swing.swing.value.copy(look.hairMoves || look.madeOf === "jelly" ? local.multiplyScalar(look.madeOf === "jelly" ? look.wobble * 2 : look.hairSwing * 1.9) : local.set(0, 0, 0));
    swing.swingTime.value = time % 628;
    swing.flutter.value = look.clothesMove ? look.flutter * Math.min(1, 0.12 * wind + speed.length() * 0.09) * 0.007 : 0;
    swing.wobble.value = look.madeOf === "jelly" ? look.wobble * (0.006 + Math.min(0.03, pull.rate.length() * 0.012)) : 0;
    if (this.cape) { this.updateMatrixWorld(true); this.cape.update(look.capeMoves ? delta : 0, time, { sway: look.capeSway, wind }); }
  }

  dispose() {
    this.cape?.dispose();
    this.ticket += 1;
    for (const name of [...this.parts.keys()]) this.drop(name);
    for (const thing of this.worn) thing.removeFromParent();
    this.skeleton.dispose();
    this.ink?.dispose();
    this.removeFromParent();
  }
}
