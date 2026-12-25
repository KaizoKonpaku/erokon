// Arms, legs, gloves, shoes and faces for things that never had any.
import * as THREE from "../suck/lib/three.js";
import { faceSpot } from "./thing-shape.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const { abs, cos, max, min, PI, sin, sqrt } = Math;
const UP = new V(0, 1, 0), AHEAD = new V(0, 0, 1);

// ---- one mesh out of many round bits, each hanging on the bones it belongs to
export class Bag {
  constructor(names) { Object.assign(this, { names, place: [], normal: [], bone: [], weight: [], index: [] }); }
  // hang says which two bones a point belongs to, and how much to the second one.
  add(geometry, matrix, hang, mirror = false) {
    const { position, normal } = geometry.attributes, base = this.place.length / 3, a = new V(), n = new V(), turn = new THREE.Matrix3().getNormalMatrix(matrix), index = geometry.index ? [...geometry.index.array] : Array.from({ length: position.count }, (_, i) => i);
    for (let i = 0; i < position.count; i += 1) {
      a.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      this.point([mirror ? -a.x : a.x, a.y, a.z], [mirror ? -n.x : n.x, n.y, n.z], hang(a.x, a.y, a.z));
    }
    const inside = matrix.determinant() < 0 !== mirror;
    for (let i = 0; i < index.length; i += 3) this.index.push(base + index[i], base + index[i + (inside ? 2 : 1)], base + index[i + (inside ? 1 : 2)]);
    geometry.dispose();
    return this;
  }
  point(place, normal, [one, two = one, share = 0]) {
    this.place.push(...place);
    this.normal.push(...normal);
    this.bone.push(this.names.indexOf(one), this.names.indexOf(two), 0, 0);
    this.weight.push(1 - share, share, 0, 0);
  }
  // A bendy tube through three joints.
  hose(points, bones, from, to, rings = 11, sides = 14) {
    const [a, b, c] = points.map((p) => new V(...p)), one = a.distanceTo(b), two = b.distanceTo(c), base = this.place.length / 3, soft = min(one, two) * 0.42, first = b.clone().sub(a).normalize(), second = c.clone().sub(b).normalize(), side = new V(), up = new V(), spot = new V(), n = new V(), way = new V();
    for (let j = 0; j <= rings * 2; j += 1) {
      const s = (j / (rings * 2)) * (one + two), bend = smoothstep(s - one, -soft, soft), t = j / (rings * 2), r = lerp(from, to, t) * (1 - 0.1 * sin(PI * t));
      if (s <= one) spot.copy(a).addScaledVector(first, s); else spot.copy(b).addScaledVector(second, s - one);
      way.copy(first).lerp(second, bend).normalize();
      side.crossVectors(way, abs(way.z) < 0.9 ? AHEAD : UP).normalize();
      up.crossVectors(side, way);
      for (let i = 0; i < sides; i += 1) { const w = (i / sides) * PI * 2; n.copy(side).multiplyScalar(cos(w)).addScaledVector(up, sin(w)); this.point(spot.clone().addScaledVector(n, r).toArray(), n.toArray(), [bones[0], bones[1], bend]); }
      if (j) for (let i = 0; i < sides; i += 1) { const p = base + (j - 1) * sides + i, q = base + (j - 1) * sides + ((i + 1) % sides); this.index.push(p, p + sides, q, q, p + sides, q + sides); }
    }
    return this;
  }
  get geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.place, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.place.length / 3) * 2), 2));
    geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.bone, 4));
    geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weight, 4));
    geometry.setIndex(this.index);
    return geometry;
  }
}
const at = (x, y, z, turn, size = 1) => new THREE.Matrix4().compose(new V(x, y, z), turn ?? new Q(), Array.isArray(size) ? new V(...size) : new V(size, size, size));
const warp = (geometry, how) => { const { position: p } = geometry.attributes, spot = new V(); for (let i = 0; i < p.count; i += 1) { how(spot.fromBufferAttribute(p, i)); p.setXYZ(i, spot.x, spot.y, spot.z); } geometry.computeVertexNormals(); return geometry; };

// Everything below the hips and next to the shoulders. Returns lists of points for each colour.
export const limbsFor = (look, lay, names) => {
  const { at: joint, legThick, armThick, foot, hand, ankle, walks, reaches } = lay, bags = {}, bag = (name) => (bags[name] ??= new Bag(names)), mid = (s) => (s === "l" ? 1 : -1);
  if (walks) for (const s of ["l", "r"]) {
    const [hip, knee, low, ball] = ["thigh", "calf", "foot", "ball"].map((name) => joint[`${name}_${s}`]), on = [`foot_${s}`, `ball_${s}`], heel = low[2] - foot * 0.27, x = low[0], step = (px, py, pz) => [...on, smoothstep(pz, ball[2] - foot * 0.12, ball[2] + foot * 0.12)];
    bag("legs").hose([hip, knee, low], [`thigh_${s}`, `calf_${s}`], legThick * 1.05, legThick * 0.92);
    const upper = (wide, high, base) => warp(new THREE.SphereGeometry(1, 30, 20), (p) => { const k = (p.z + 1) / 2, side = 0.8 + 0.42 * smoothstep(k, 0.2, 0.85) - 0.1 * smoothstep(k, 0.85, 1); p.x = x + p.x * foot * wide * side; p.z = heel + foot * (0.5 + 0.5 * Math.sign(p.z) * abs(p.z) ** 0.86); p.y = p.y > 0 ? foot * (base + p.y * high * (1.12 - 0.34 * smoothstep(k, 0.25, 0.7))) : foot * base * (1 + p.y); });
    if (look.shoes === "shoes" || look.shoes === "boots") {
      const boots = look.shoes === "boots", high = min(ankle + foot * 0.95, lerp(ankle, hip[1], 0.62));
      bag("shoes").add(upper(0.215, 0.29, 0.1), at(0, 0, 0), step);
      bag("soles").add(warp(new THREE.SphereGeometry(1, 30, 16), (p) => { const k = (p.z + 1) / 2, side = 0.8 + 0.42 * smoothstep(k, 0.2, 0.85) - 0.1 * smoothstep(k, 0.85, 1); p.x = x + p.x * foot * 0.232 * side; p.z = heel - foot * 0.02 + foot * 1.04 * (0.5 + 0.5 * Math.sign(p.z) * abs(p.z) ** 0.8); p.y = foot * (0.058 + clamp(p.y * 3.2, -1, 1) * 0.058); }), at(0, 0, 0), step);
      if (boots) bag("shoes").add(warp(new THREE.CylinderGeometry(1, 1, 1, 26, 7, false), (p) => { const k = p.y + 0.5, r = legThick * (1.42 + 0.12 * k) + foot * 0.03; p.x = x + p.x * r; p.z = low[2] + p.z * r; p.y = lerp(foot * 0.16, high, k); }), at(0, 0, 0), (px, py) => [`foot_${s}`, `calf_${s}`, smoothstep(py, ankle * 0.8, ankle * 1.5)]);
      else {
        bag("shoes").add(new THREE.TorusGeometry(legThick * 1.2 + foot * 0.012, foot * 0.045, 12, 28).rotateX(PI / 2), at(x, foot * 0.36, low[2] - foot * 0.02), () => on);
        for (const k of [0.5, 0.6, 0.7]) bag("soles").add(new THREE.CapsuleGeometry(foot * 0.017, foot * 0.16, 4, 8).rotateZ(PI / 2), at(x, foot * (0.1 + 0.29 * sqrt(max(0, 1 - (k * 2 - 1) ** 2)) * (1.12 - 0.34 * smoothstep(k, 0.25, 0.7))) + foot * 0.004, heel + foot * k), step);
      }
    } else if (look.shoes === "feet") {
      bag("legs").add(upper(0.2, 0.2, 0.07), at(0, 0, 0), step);
      for (const k of [-1, 0, 1]) bag("legs").add(new THREE.SphereGeometry(foot * 0.115, 18, 12), at(x + k * foot * 0.17, foot * 0.1, heel + foot * (0.93 - abs(k) * 0.06), null, [1, 0.85, 1.15]), step);
    } else bag("legs").add(new THREE.SphereGeometry(legThick * 1.25, 18, 12), at(x, legThick * 1.1, low[2]), () => on);
  }
  if (reaches) for (const s of ["l", "r"]) {
    const [shoulder, elbow, wrist] = ["upperarm", "lowerarm", "hand"].map((name) => joint[`${name}_${s}`]), on = [`hand_${s}`], turn = new Q().setFromUnitVectors(new V(0, -1, 0), new V(...wrist).sub(new V(...elbow)).normalize()), g = hand;
    bag("arms").hose([shoulder, elbow, wrist], [`upperarm_${s}`, `lowerarm_${s}`], armThick * 1.05, armThick * 0.92);
    // Hands are made for the left side and mirrored for the right one.
    const holder = new THREE.Matrix4().compose(new V(...wrist), turn, new V(mid(s), 1, 1)), part = (geometry, matrix, to) => bag(to).add(geometry, holder.clone().multiply(matrix), () => on);
    const finger = (x, y, z, long, r, ax, az, to) => part(new THREE.CapsuleGeometry(r, long, 7, 14), at(x, y, z, new Q().setFromEuler(new THREE.Euler(ax, 0, az))), to);
    if (look.gloves === "gloves") {
      part(new THREE.TorusGeometry(max(armThick * 1.25, g * 0.42), g * 0.17, 12, 26).rotateX(PI / 2), at(0, -g * 0.12, 0), "gloves");
      part(new THREE.SphereGeometry(1, 24, 18), at(0, -g * 0.86, 0, null, [g * 0.46, g * 0.74, g * 0.7]), "gloves");
      for (const k of [-1, 0, 1]) finger(-g * 0.1, -g * (1.62 - abs(k) * 0.08), k * g * 0.42, g * 0.52, g * 0.235, k * -0.14, -0.22, "gloves");
      finger(-g * 0.02, -g * 0.92, g * 0.82, g * 0.42, g * 0.215, -0.85, -0.12, "gloves");
    } else if (look.gloves === "boxing gloves") {
      part(new THREE.CylinderGeometry(g * 0.62, g * 0.72, g * 0.62, 26, 2), at(0, -g * 0.2, 0), "soles");
      part(new THREE.SphereGeometry(1, 28, 20), at(0, -g * 1.25, g * 0.05, null, [g * 0.84, g * 1.02, g]), "gloves");
      part(new THREE.SphereGeometry(1, 20, 14), at(-g * 0.35, -g * 1.05, g * 0.82, new Q().setFromEuler(new THREE.Euler(0.4, 0, 0)), [g * 0.36, g * 0.62, g * 0.38]), "gloves");
    } else if (look.gloves === "hands") part(new THREE.SphereGeometry(1, 22, 16), at(0, -g * 0.62, 0, null, [g * 0.72, g * 0.82, g * 0.78]), "arms");
    else part(new THREE.SphereGeometry(armThick * 1.05, 16, 12), at(0, 0, 0), "arms");
  }
  return Object.fromEntries(Object.entries(bags).map(([name, one]) => [name, one.geometry]));
};

// ---- faces
const coat = (color, roughness = 0.4, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...more });
const mesh = (geometry, material) => Object.assign(new THREE.Mesh(geometry, material), { receiveShadow: true });
// A tube along some points, thick or thin wherever it wants. More lists of points make shapes it can turn into.
const strand = (lists, thick, sides = 9) => {
  const [first] = lists, many = first.length, place = lists.map(() => []), normal = [], index = [];
  lists.forEach((points, which) => points.forEach((p, i) => {
    const way = new V().subVectors(points[min(many - 1, i + 1)], points[max(0, i - 1)]).normalize(), side = new V().crossVectors(way, abs(way.y) < 0.9 ? UP : AHEAD).normalize(), up = new V().crossVectors(side, way), r = thick(i / (many - 1));
    for (let k = 0; k < sides; k += 1) { const a = (k / sides) * PI * 2, n = side.clone().multiplyScalar(cos(a)).addScaledVector(up, sin(a)); place[which].push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r); if (!which) normal.push(n.x, n.y, n.z); }
  }));
  for (let i = 1; i < many; i += 1) for (let k = 0; k < sides; k += 1) { const p = (i - 1) * sides + k, q = (i - 1) * sides + ((k + 1) % sides); index.push(p, p + sides, q, q, p + sides, q + sides); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(place[0], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  if (lists.length > 1) geometry.morphAttributes.position = place.slice(1).map((list) => new THREE.Float32BufferAttribute(list, 3));
  return geometry;
};
const rounded = (r) => (t) => r * sqrt(max(0.0004, 1 - (2 * t - 1) ** 10));

const eyeOf = (kind, r, look, lidColour) => {
  const eye = new THREE.Group(), looks = new THREE.Group(), parts = { eye, looks, r, kind };
  if (kind === "googly") {
    const back = mesh(new THREE.CylinderGeometry(r, r, r * 0.16, 40).rotateX(PI / 2), coat("#ffffff", 0.35)), pupil = mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, r * 0.07, 34).rotateX(PI / 2), coat("#0b0b0d", 0.3)), cover = mesh(new THREE.SphereGeometry(r, 36, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.42), coat("#ffffff", 0.03, { transparent: true, opacity: 0.14, clearcoat: 1, depthWrite: false }));
    pupil.position.z = r * 0.14;
    cover.position.z = r * 0.08;
    back.castShadow = true;
    eye.add(back, pupil, cover);
    Object.assign(parts, { pupil, x: 0, y: -r * 0.4, vx: 0, vy: 0, was: null });
  } else if (kind === "dots") {
    const dot = mesh(new THREE.SphereGeometry(1, 28, 20), coat("#0c0c10", 0.12, { clearcoat: 1 }));
    dot.scale.set(r * 0.62, r * 0.9, r * 0.32);
    const shine = mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    shine.scale.set(r * 0.19, r * 0.23, r * 0.08);
    shine.position.set(-r * 0.18, r * 0.36, r * 0.27);
    looks.add(dot, shine);
    eye.add(looks);
  } else if (kind === "buttons") {
    const face = mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.86, r * 0.2, 36).rotateX(PI / 2), coat(look.eyeColour, 0.3, { clearcoat: 0.6 })), rim = mesh(new THREE.TorusGeometry(r * 0.8, r * 0.13, 12, 40), face.material), thread = coat("#f4f4ef", 0.9);
    rim.position.z = r * 0.1;
    eye.add(face, rim, ...[1, -1].map((s) => { const one = mesh(new THREE.CapsuleGeometry(r * 0.055, r * 0.5, 4, 8), thread); one.position.z = r * 0.11; one.rotation.z = (s * PI) / 4; return one; }));
    parts.tinted = [face.material];
  } else {
    const white = mesh(new THREE.SphereGeometry(r, 36, 26), coat("#fbfbf8", 0.12, { clearcoat: 1 })), cap = (wide, far, material) => mesh(new THREE.SphereGeometry(r * far, 30, 10, 0, PI * 2, 0, wide).rotateX(PI / 2), material), iris = coat(look.eyeColour, 0.25, { clearcoat: 1 });
    const shine = cap(0.13, 1.022, new THREE.MeshBasicMaterial({ color: "#ffffff" }));
    shine.rotation.set(-0.32, -0.26, 0);
    looks.add(cap(0.6, 1.006, iris), cap(0.36, 1.013, coat("#08080a", 0.15, { clearcoat: 1 })), shine);
    const skin = coat(lidColour, 0.6, { side: THREE.DoubleSide }), lid = (up) => { const one = mesh(new THREE.SphereGeometry(r * 1.06, 30, 12, 0, PI * 2, 0, PI / 2), skin); one.userData.up = up; return one; };
    white.castShadow = true;
    parts.lids = [lid(1), lid(-1)];
    eye.add(white, looks, ...parts.lids);
    parts.tinted = [iris];
  }
  return parts;
};

// Puts eyes, brows, a nose and a mouth on whatever the front looks like.
export const faceFor = (look, lay, seen, lidColour) => {
  const { W, H, D, S, up } = lay, group = new THREE.Group(), lift = (p) => p.setY(p.y + up), r = lerp(0.045, 0.24, look.eyeSize) * S * (look.eyes === "one" ? 1.45 : 1), y = look.eyeHigh * H, high = look.eyeHigh > 0.975, x = look.eyes === "one" ? 0 : (look.eyeApart * W) / 2, aside = (look.faceSide * W) / 2;
  const face = { group, eyes: [], brows: [], r, eyeX: (look.eyeApart * W) / 2, eyeY: y + up, aside };
  // ---- eyes
  if (look.eyes !== "none") for (const side of look.eyes === "one" ? [0] : [1, -1]) {
    const parts = eyeOf(look.eyes === "one" ? "round" : look.eyes, r, look, lidColour), { eye } = parts;
    // All the way up, they sit on top, like a frog's.
    const spot = high ? { at: new V(aside + side * x, seen.top.most(aside + side * x, D * 0.12, r * 0.5) + r * 0.62, D * 0.12), out: AHEAD.clone() } : faceSpot(seen, aside + side * x, y, r);
    const out = spot.out.lerp(AHEAD, look.eyes === "googly" || look.eyes === "buttons" ? 0.25 : 0.5).normalize();
    eye.position.copy(lift(spot.at)).addScaledVector(out, high ? 0 : ({ googly: 0.06, buttons: 0.08, dots: 0.04 }[look.eyes] ?? 0.16) * r);
    eye.quaternion.setFromUnitVectors(AHEAD, out);
    group.add(eye);
    face.eyes.push(parts);
    face.eyeZ = eye.position.z;
    if (look.brows !== "none") {
      const brow = new THREE.Group(), thick = look.brows === "thick", long = r * (thick ? 1.05 : 0.9), s = side || 1, slant = { angry: -0.42, sad: 0.4 }[look.brows] ?? 0;
      const line = strand([Array.from({ length: 13 }, (_, i) => { const t = i / 12, u = (t * 2 - 1) * long; return new V(u, -(u * u) / (long * 3.4), -(u * u) / (long * 5)); })], (t) => r * (thick ? 0.25 : 0.14) * sqrt(max(0.001, 1 - (2 * t - 1) ** 6)) * (thick ? 1 : 0.7 + 0.5 * (s > 0 ? 1 - t : t)));
      brow.add(mesh(line, coat(look.browColour, 0.8)));
      const from = new V(0, r * (look.eyes === "googly" || look.eyes === "buttons" ? 1.32 : 1.38), r * 0.42).applyQuaternion(eye.quaternion).add(eye.position);
      brow.position.copy(from);
      brow.quaternion.copy(eye.quaternion);
      Object.assign(brow.userData, { side: s, slant, rest: from.clone(), high: r });
      if (!side) brow.userData.slant = 0;
      group.add(brow);
      face.brows.push(brow);
    }
  }
  // ---- mouth
  const my = look.mouthHigh * H, wide = (look.mouthWide * W) / 2, thin = clamp(S * 0.016, 0.004, 0.03), ink = coat(look.mouthColour, 0.5);
  const on = (across, v, off) => { const u = aside + across, spot = faceSpot(seen, u, v, max(S * 0.05, wide * 0.3)), z = seen.front.at(u, v); return lift(new V(u, v, max(z, spot.at.z - S * 0.02))).addScaledVector(spot.out, off); };
  if (look.mouth !== "none") {
    const middle = on(0, my, 0), line = (curve) => Array.from({ length: 25 }, (_, i) => { const u = (i / 24) * 2 - 1; return on(u * wide, my + curve * wide * (u * u - 0.42) * 0.62, thin * 0.5); });
    const moustache = look.mouth === "moustache";
    face.line = mesh(strand([line(0.12), line(1), line(-0.9)], rounded(thin)), ink);
    face.line.morphTargetInfluences = [0, 0];
    group.add(face.line);
    // Wide open, it's dark inside, with teeth on top and a tongue below.
    const open = new THREE.Group(), disc = (from, to, off, rows = 6, cols = 30) => {
      const place = [], index = [];
      for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= cols; i += 1) { const [u, v] = from(i / cols, j / rows); place.push(...on(u * wide * 0.82, my + v * wide * 0.82, off).sub(middle).toArray()); }
      for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) { const p = j * (cols + 1) + i, q = p + cols + 1; index.push(p, p + 1, q, p + 1, q + 1, q); }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(place, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      return mesh(geometry, to);
    };
    // The shape of an open mouth: nearly flat at the top, round at the bottom.
    const edge = (a) => [cos(a) * (1 - 0.06 * max(0, -sin(a))), sin(a) > 0 ? sin(a) * 0.34 : sin(a) * 0.95], flat = { side: THREE.DoubleSide, polygonOffset: true };
    open.add(disc((i, j) => { const [u, v] = edge(i * PI * 2); return [u * j, v * j - 0.0]; }, coat("#3a0a10", 0.7, { ...flat, polygonOffsetFactor: -1 }), thin * 0.25));
    open.add(disc((i, j) => { const a = PI + i * PI, [u, v] = edge(a); return [u * 0.62 * j, lerp(-0.62, v * 0.93, j) + 0.0 * i]; }, coat("#e2606a", 0.45, { ...flat, polygonOffsetFactor: -2 }), thin * 0.4));
    open.add(disc((i, j) => { const u = (i * 2 - 1) * 0.86, topEdge = 0.34 * sqrt(max(0, 1 - u * u)); return [u, lerp(topEdge * 0.96, min(topEdge * 0.9, 0.02 - 0.05 * (1 - u * u)), j)]; }, coat(look.teethColour, 0.25, { ...flat, polygonOffsetFactor: -3 }), thin * 0.5, 3));
    const lip = Array.from({ length: 41 }, (_, i) => { const [u, v] = edge((i / 40) * PI * 2 + PI / 2); return on(u * wide * 0.82, my + v * wide * 0.82, thin * 0.5).sub(middle); });
    open.add(mesh(strand([lip], () => thin * 0.85), ink));
    open.position.copy(middle);
    open.visible = false;
    face.open = open;
    face.teeth = open.children[2].material;
    group.add(open);
    if (look.mouth === "teeth") {
      // A big grin with every tooth showing.
      const grin = new THREE.Group(), tall = 0.3, arc = (u) => 0.55 * (u * u - 0.35) * 0.62, half = (u) => tall * sqrt(max(0, 1 - abs(u) ** 5));
      const band = new THREE.BufferGeometry(), place = [], index = [];
      for (let j = 0; j <= 4; j += 1) for (let i = 0; i <= 32; i += 1) { const u = (i / 32) * 2 - 1; place.push(...on(u * wide, my + (arc(u) + lerp(half(u), -half(u), j / 4)) * wide, thin * 0.3).toArray()); }
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 32; i += 1) { const p = j * 33 + i, q = p + 33; index.push(p, q, p + 1, p + 1, q, q + 1); }
      band.setAttribute("position", new THREE.Float32BufferAttribute(place, 3));
      band.setIndex(index);
      band.computeVertexNormals();
      const enamel = coat(look.teethColour, 0.2, { clearcoat: 0.6, side: THREE.DoubleSide });
      grin.add(mesh(band, enamel));
      const round = Array.from({ length: 49 }, (_, i) => { const k = i / 48, u = k < 0.5 ? k * 4 - 1 : 3 - k * 4, s = k < 0.5 ? 1 : -1; return on(u * wide, my + (arc(u) + s * half(u)) * wide, thin * 0.35); });
      grin.add(mesh(strand([round], () => thin * 0.85), ink), mesh(strand([Array.from({ length: 21 }, (_, i) => { const u = ((i / 20) * 2 - 1) * 0.985; return on(u * wide, my + arc(u) * wide, thin * 0.3); })], () => thin * 0.4), ink));
      for (let i = 1; i < 6; i += 1) { const u = (i / 6) * 2 - 1; grin.add(mesh(strand([[1, 0.33, -0.33, -1].map((k) => on(u * wide, my + (arc(u) + half(u) * k * 0.98) * wide, thin * 0.3))], () => thin * 0.4), ink)); }
      face.grin = grin;
      face.enamel = enamel;
      group.add(grin);
      face.line.visible = false;
    }
    if (look.mouth === "fangs") { face.fangs = new THREE.Group(); const bone = coat(look.teethColour, 0.2, { clearcoat: 0.8 }); face.enamel = bone; for (const s of [1, -1]) { const fang = mesh(new THREE.ConeGeometry(wide * 0.085, wide * 0.3, 14).rotateX(PI), bone); fang.position.copy(on(s * wide * 0.46, my + 0.6 * wide * (0.46 ** 2 - 0.42) * 0.62 - wide * 0.14, thin * 0.6)); face.fangs.add(fang); } group.add(face.fangs); }
    if (look.mouth === "tongue") { const u = 0.32, top = my + wide * (u * u - 0.42) * 0.62 * 0.7, tongue = strand([Array.from({ length: 9 }, (_, i) => on(u * wide, top - (i / 8) * wide * 0.5, thin * (0.5 + sin((i / 8) * PI) * 1.4)))], (t) => wide * 0.19 * sqrt(max(0.001, 1 - max(0, (t - 0.45) / 0.55) ** 2.4))); face.tongue = mesh(tongue, coat("#e2606a", 0.35, { clearcoat: 0.5 })); face.tongue.geometry.computeVertexNormals(); group.add(face.tongue); }
    if (moustache) {
      const hair = coat(look.browColour, 0.85), up2 = my + wide * 0.34;
      for (const s of [1, -1]) group.add(mesh(strand([Array.from({ length: 17 }, (_, i) => { const t = i / 16; return on(s * wide * (0.02 + t * 1.12), up2 + wide * (0.06 - 0.32 * sin(t * PI * 0.72) + 0.42 * t ** 3), wide * 0.09 * (1 - t)); })], (t) => wide * (0.13 + 0.09 * sin(min(1, t * 2.2) * PI * 0.5)) * (1 - t) ** 0.7 + thin * 0.1, 12), hair));
      face.hair = hair;
    }
  }
  // ---- nose and cheeks
  if (look.nose !== "none") {
    const ny = lerp(my, y, 0.5), size = lerp(0.03, 0.17, look.noseSize) * S, spot = faceSpot(seen, aside, min(ny, H), size), skin = coat(look.noseColour, look.nose === "carrot" ? 0.6 : 0.25, { clearcoat: look.nose === "carrot" ? 0 : 0.8 }), nose = mesh(look.nose === "carrot" ? new THREE.ConeGeometry(size * 0.42, size * 3.2, 20, 5).translate(0, size * 1.45, 0).rotateX(PI / 2) : new THREE.SphereGeometry(size, 28, 20), skin);
    if (look.nose === "carrot") skin.color.set(look.noseColour === "#e0352b" ? "#ef7d22" : look.noseColour);
    nose.position.copy(lift(spot.at)).addScaledVector(spot.out, look.nose === "carrot" ? 0 : size * 0.45);
    nose.quaternion.setFromUnitVectors(AHEAD, spot.out);
    nose.castShadow = true;
    face.nose = skin;
    group.add(nose);
  }
  if (look.cheeks > 0.02) {
    const blush = new THREE.MeshStandardMaterial({ color: "#ff5f6d", transparent: true, opacity: 0.62 * look.cheeks, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), cr = max(r * 0.55, S * 0.045), sides = seen.sideAt(lerp(my, y, 0.42)), room = min(sides[1] - aside, aside - sides[0]) - cr * 1.05, cx = max(min(max(x + r * 0.9, wide * 1.05), room), cr * 0.7), cy = cx < x + r * 0.5 ? min(lerp(my, y, 0.42), y - r * 1.5) : lerp(my, y, 0.42);
    for (const s of [1, -1]) {
      const place = [], index = [];
      for (let j = 0; j <= 4; j += 1) for (let i = 0; i <= 20; i += 1) { const a = (i / 20) * PI * 2; place.push(...on(s * cx + (cos(a) * cr * j) / 4, cy + (sin(a) * cr * 0.72 * j) / 4, thin * 0.15).toArray()); }
      for (let j = 0; j < 4; j += 1) for (let i = 0; i < 20; i += 1) { const p = j * 21 + i, q = p + 21; index.push(p, q, p + 1, p + 1, q, q + 1); }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(place, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      group.add(mesh(geometry, blush));
    }
    face.blush = blush;
  }
  return face;
};
