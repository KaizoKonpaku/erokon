// Turns a list of numbers into an animal: where its bones are, the skin round them and which way the fur lies.
// It runs in the background, so the game keeps going while somebody changes shape.
const { abs, ceil, cos, max, min, PI, sin, sqrt } = Math;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, low, high) => min(high, max(low, x));
const ease = (x, from, to) => { const t = clamp((x - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
const rad = (degrees) => (degrees * PI) / 180;
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), times = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], long = (a) => sqrt(dot(a, a)), unit = (a) => times(a, 1 / (long(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((n, i) => lerp(n, b[i], t));
const across = (a, b) => unit(add(a, b, -dot(a, b)));
// Turns nose down by an angle.
const tip = ([x, y, z], a) => [x, y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)];
const round = (v, axis, a) => { const c = cos(a), s = sin(a), d = dot(v, axis) * (1 - c), w = cross(axis, v); return [v[0] * c + w[0] * s + axis[0] * d, v[1] * c + w[1] * s + axis[1] * d, v[2] * c + w[2] * s + axis[2] * d]; };

const SIDES = ["upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball"];
export const BONES = ["Root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "neck_02", "head", "jaw", "ear_l", "ear_r", "trunk_01", "trunk_02", "trunk_03", "trunk_04", ...SIDES.map((name) => `${name}_l`), ...SIDES.map((name) => `${name}_r`), "tail_01", "tail_02", "tail_03", "tail_04", "tail_05"];
const FROM = { pelvis: "Root", spine_01: "pelvis", spine_02: "spine_01", spine_03: "spine_02", neck_01: "spine_03", neck_02: "neck_01", head: "neck_02", jaw: "head", ear_l: "head", ear_r: "head", trunk_01: "head", trunk_02: "trunk_01", trunk_03: "trunk_02", trunk_04: "trunk_03", tail_01: "pelvis", tail_02: "tail_01", tail_03: "tail_02", tail_04: "tail_03", tail_05: "tail_04" };
for (const s of ["l", "r"]) Object.assign(FROM, { [`upperarm_${s}`]: "spine_03", [`lowerarm_${s}`]: `upperarm_${s}`, [`hand_${s}`]: `lowerarm_${s}`, [`thigh_${s}`]: "pelvis", [`calf_${s}`]: `thigh_${s}`, [`foot_${s}`]: `calf_${s}`, [`ball_${s}`]: `foot_${s}` });
export const PARENTS = BONES.map((name) => (FROM[name] ? BONES.indexOf(FROM[name]) : -1));
const id = Object.fromEntries(BONES.map((name, i) => [name, i]));

// ---- where everything goes
export const layOut = (look) => {
  const s = look.shape, two = look.stand === 2, L = s.long, D = s.deep, W = s.wide, u = rad(s.upright), R = s.head;
  const way = [0, sin(u), cos(u)], up = [0, cos(u), -sin(u)];
  const start = [0, s.legs + cos(u) * D * 0.5 + sin(u) * L * 0.02, two ? -L * 0.42 * cos(u) + 0.04 * L : -L / 2];
  // Along the back, up from the middle of the body, and out to the side.
  const on = (t, high = 0, x = 0) => { const sag = s.arch * D * 0.32 * (1 - ((t - 0.45) / 0.45) ** 2), slope = s.slope * L * (0.5 - t); return [x, start[1] + way[1] * t * L + up[1] * (high * D + sag) + slope, start[2] + way[2] * t * L + up[2] * (high * D + sag)]; };
  const at = { Root: [0, 0, 0], pelvis: on(0.2, 0.16), spine_01: on(0.42, 0.18), spine_02: on(0.6, 0.18), spine_03: on(0.8, 0.18), neck_01: on(0.89, 0.16) };
  const nu = rad(s.neckUp), neckWay = [0, sin(nu), cos(nu)], neckUp = [0, cos(nu), -sin(nu)];
  at.head = add(at.neck_01, neckWay, s.neck);
  at.neck_02 = add(add(at.neck_01, neckWay, s.neck * 0.52), neckUp, s.neckCurve * s.neck * 0.22);
  const tilt = rad(s.headTilt), inHead = (v) => add(tip(v, tilt), at.head);
  at.jaw = inHead([0, -R * 0.25, R * 0.3]);

  // Legs. Straight ones stand like pillars, the others bend at the knee and the heel.
  const bent = 1 - s.pillar, foot = s.foot, fx = W * 0.5 * s.apart, hx = s.hips * 0.5 * s.apart;
  const paw = { paws: 0.62, hooves: 1.25, claws: 0.55, round: 0.5, bird: 0.3 }[look.feet] * foot;
  if (two) {
    const shoulder = on(0.82, 0.02, W * 0.46);
    at.upperarm_l = shoulder;
    if (look.nose === "beak") { at.lowerarm_l = add(add(shoulder, way, -s.wing * 0.42), [1, 0, 0], W * 0.04); at.hand_l = add(at.lowerarm_l, way, -s.wing * 0.34); }
    else { at.lowerarm_l = add(shoulder, unit([0.12, -1, 0.1]), s.wing * 0.46); at.hand_l = add(at.lowerarm_l, unit([-0.08, -0.42, 1]), s.wing * 0.4); }
  } else {
    const shoulder = on(0.86, -0.04, fx);
    at.upperarm_l = shoulder;
    at.lowerarm_l = [fx, lerp(s.legs, shoulder[1], 0.12), shoulder[2] - D * 0.3 * bent - L * 0.02];
    at.hand_l = [fx, max(paw * 1.15, s.legs * s.cannon), at.lowerarm_l[2] + s.legs * 0.05 * bent];
  }
  const hip = on(two ? 0.3 : 0.2, two ? -0.1 : 0.1, hx);
  if (two) hip[1] = max(hip[1], s.legs * 1.02);
  at.thigh_l = hip;
  at.calf_l = [hx * 1.08, max(s.legs * 0.55, min(s.legs * (two ? 0.72 : 1.04), hip[1] - D * 0.12)), hip[2] + (D * 0.24 + s.legs * 0.12) * bent];
  at.foot_l = [hx, max(paw * 1.1, s.legs * s.hock), hip[2] - s.legs * (two ? 0.12 : 0.27) * bent];
  at.ball_l = [hx, paw * 0.5, at.foot_l[2] + s.legs * 0.09 * bent + foot * 0.45];
  const frontToe = two ? null : [fx, paw * 0.5, at.hand_l[2] + foot * 0.4 + s.legs * 0.03];
  for (const name of SIDES) if (at[`${name}_l`]) at[`${name}_r`] = [-at[`${name}_l`][0], at[`${name}_l`][1], at[`${name}_l`][2]];

  // The tail starts at the rump and bends the same way all along.
  const tail = [on(0.03, 0.2)], pieces = 20, piece = s.tail / pieces;
  let angle = rad(180 - s.tailUp);
  for (let i = 0; i < pieces; i += 1) { tail.push(add(tail.at(-1), [0, sin(angle), cos(angle)], piece)); angle -= rad(s.tailCurl) / pieces; }
  for (let i = 0; i < 5; i += 1) at[`tail_0${i + 1}`] = tail[i * 4];
  const trunk = [inHead([0, -R * 0.1, R * 1.25])];
  let bend = tilt + rad(8);
  for (let i = 0; i < pieces; i += 1) { trunk.push(add(trunk.at(-1), [0, -sin(bend), cos(bend)], s.trunk / pieces)); bend = min(rad(96), bend + rad(70) / (pieces * 0.35)); if (i > pieces * 0.72) bend -= rad(55) / (pieces * 0.28); }
  for (let i = 0; i < 4; i += 1) at[`trunk_0${i + 1}`] = trunk[i * 5];
  return { s, look, two, at, on, way, up, inHead, tilt, neckWay, neckUp, fx, hx, paw, frontToe, tail, trunk, L, D, W, R, bent };
};

// ---- round shapes that melt into each other
const cone = (a, b, ra, rb, rest = {}) => ({ cone: true, a, b, ra, rb, sx: 1, fur: 1, ...rest });
const ball = (c, r, rest = {}) => ({ c, r: Array.isArray(r) ? r : [r, r, r], tilt: 0, fur: 1, ...rest });
const farFrom = (p, x, y, z) => {
  if (p.cone) {
    const { a, b, sx } = p, bx = (b[0] - a[0]) / sx, by = b[1] - a[1], bz = b[2] - a[2], px = (x - a[0]) / sx, py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz + 1e-9), 0, 1), dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
    return (sqrt(dx * dx + dy * dy + dz * dz) - lerp(p.ra, p.rb, t)) * min(1, sx);
  }
  const { r } = p, px = x - p.c[0];
  let py = y - p.c[1], pz = z - p.c[2];
  if (p.tilt) { const c = p.cos, s = p.sin, ty = py * c + pz * s; pz = pz * c - py * s; py = ty; }
  const ax = px / r[0], ay = py / r[1], az = pz / r[2], one = sqrt(ax * ax + ay * ay + az * az), bx = ax / r[0], by = ay / r[1], bz = az / r[2];
  return one < 1e-6 ? -min(r[0], r[1], r[2]) : (one * (one - 1)) / sqrt(bx * bx + by * by + bz * bz);
};
const melt = (a, b, k) => { const h = k - abs(a - b); return (a < b ? a : b) - (h > 0 ? (h * h) / (4 * k) : 0); };
const group = (name, k, join, list) => {
  const lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
  for (const p of list) {
    p.group = name;
    if (p.tilt) { p.cos = cos(p.tilt); p.sin = sin(p.tilt); }
    for (let i = 0; i < 3; i += 1) for (const [spot, r] of p.cone ? [[p.a, p.ra * max(1, p.sx)], [p.b, p.rb * max(1, p.sx)]] : [[p.c, i && p.tilt ? max(p.r[1], p.r[2]) : p.r[i]]]) { lo[i] = min(lo[i], spot[i] - r); hi[i] = max(hi[i], spot[i] + r); }
  }
  return { name, k, join, list, lo, hi };
};
const fieldOf = (groups) => (x, y, z) => {
  let d = 1e3;
  for (const { lo, hi, list, k, join } of groups) {
    const bx = max(lo[0] - x, 0, x - hi[0]), by = max(lo[1] - y, 0, y - hi[1]), bz = max(lo[2] - z, 0, z - hi[2]), near = sqrt(bx * bx + by * by + bz * bz);
    if (near > d + join) continue;
    if (near > 0.2 + join) { d = min(d, near); continue; }
    let e = 1e3;
    for (const p of list) e = melt(e, farFrom(p, x, y, z), k);
    d = melt(d, e, join);
  }
  return d;
};

// ---- the skin over those shapes, as a net of small squares pulled onto the surface
const steepest = (field, x, y, z, e) => { const g = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)]; return times(g, 1 / (2 * e)); };
const surface = (field, { x: wide, y0, y1, z0, z1, cell, middle = 0, skip }, vertex, index) => {
  // One side is a mirror of the other, so only half has to be worked out.
  const mirrored = middle === 0, half = ceil(wide / cell) + 1, nx = half * 2 + 1, ny = ceil((y1 - y0) / cell) + 1, nz = ceil((z1 - z0) / cell) + 1, columns = mirrored ? half + 1 : nx, B = 4;
  const f = new Float32Array(columns * ny * nz), reach = cell * B * 1.45, xOf = (i) => (mirrored ? i : i - half) * cell + middle;
  for (let i = 0; i < columns; i += B) for (let j = 0; j < ny; j += B) for (let k = 0; k < nz; k += B) {
    const centre = field(xOf(i + 1.5), y0 + (j + 1.5) * cell, z0 + (k + 1.5) * cell), known = abs(centre) > reach;
    for (let a = i; a < min(columns, i + B); a += 1) for (let b = j; b < min(ny, j + B); b += 1) for (let c = k; c < min(nz, k + B); c += 1) f[(a * ny + b) * nz + c] = known ? centre : field(xOf(a), y0 + b * cell, z0 + c * cell);
  }
  const value = (i, j, k) => f[((mirrored ? abs(i - half) : i) * ny + j) * nz + k], ids = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), slot = (i, j, k) => (i * (ny - 1) + j) * (nz - 1) + k, spots = [];
  const corner = new Float32Array(8);
  for (let i = 0; i < nx - 1; i += 1) for (let j = 0; j < ny - 1; j += 1) for (let k = 0; k < nz - 1; k += 1) {
    let inside = 0;
    for (let n = 0; n < 8; n += 1) { corner[n] = value(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)); if (corner[n] < 0) inside += 1; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, count = 0;
    for (let n = 0; n < 8; n += 1) for (const bit of [1, 2, 4]) {
      if (n & bit || corner[n] < 0 === corner[n | bit] < 0) continue;
      const t = corner[n] / (corner[n] - corner[n | bit]);
      sx += (n & 1) + (bit === 1 ? t : 0); sy += ((n >> 1) & 1) + (bit === 2 ? t : 0); sz += (n >> 2) + (bit === 4 ? t : 0); count += 1;
    }
    let x = (i - half + sx / count) * cell + middle, y = y0 + (j + sy / count) * cell, z = z0 + (k + sz / count) * cell, normal;
    if (skip?.(x, y, z)) continue;
    const e = cell * 0.25;
    for (let turn = 0; turn < 3; turn += 1) {
      const side = mirrored && x < 0 ? -1 : 1, g = steepest(field, x * side, y, z, e), size = dot(g, g) || 1;
      normal = unit([g[0] * side, g[1], g[2]]);
      if (turn === 2) break;
      const step = clamp(field(x * side, y, z) / sqrt(size), -cell * 0.6, cell * 0.6);
      x -= normal[0] * step; y -= normal[1] * step; z -= normal[2] * step;
    }
    ids[slot(i, j, k)] = vertex(x, y, z, normal);
    spots[ids[slot(i, j, k)]] = [x, y, z];
  }
  const square = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const [p, q, r, s] = [a, b, c, d].map((n) => spots[n]), one = long(sub(p, r)) <= long(sub(q, s)), list = one ? [a, b, c, a, c, d] : [b, c, d, b, d, a];
    if (flip) index.push(list[0], list[2], list[1], list[3], list[5], list[4]); else index.push(...list);
  };
  for (let i = 1; i < nx - 1; i += 1) for (let j = 1; j < ny - 1; j += 1) for (let k = 1; k < nz - 1; k += 1) {
    const here = value(i, j, k) < 0;
    if (here !== value(i + 1, j, k) < 0) square(ids[slot(i, j - 1, k - 1)], ids[slot(i, j, k - 1)], ids[slot(i, j, k)], ids[slot(i, j - 1, k)], !here);
    if (here !== value(i, j + 1, k) < 0) square(ids[slot(i - 1, j, k - 1)], ids[slot(i - 1, j, k)], ids[slot(i, j, k)], ids[slot(i, j, k - 1)], !here);
    if (here !== value(i, j, k + 1) < 0) square(ids[slot(i - 1, j - 1, k)], ids[slot(i, j - 1, k)], ids[slot(i, j, k)], ids[slot(i - 1, j, k)], !here);
  }
};

// What a point is made of: [number, how much, long hair, swings].
export const STUFF = { nose: 1, horn: 2, hoof: 3, tooth: 4, pink: 5, dark: 6 };

class Pile {
  constructor() { Object.assign(this, { place: [], normal: [], bone: [], weight: [], zone: [], stuff: [], flow: [], index: [], fur: [] }); }
  get count() { return this.place.length / 3; }
  // bones: [[number, how much], ...]. zone: [fur, underneath, how far out, how far to the nose]. part: 0 body, 1 leg, 2 ear, 3 tail.
  add([x, y, z], [nx, ny, nz], bones, { fur = 1, under = 0, out = 0, front = 0, stuff = 0, much = 0, hair = 0, loose = 0, flow = [0, -1, 0], part = 0 }) {
    const n = this.count, best = bones.filter(([, w]) => w > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((all, [, w]) => all + w, 0) || 1;
    this.place.push(x, y, z);
    this.normal.push(nx, ny, nz);
    let left = 255;
    const list = [0, 1, 2, 3].map((i) => (best[i] ? [best[i][0], Math.round((best[i][1] / sum) * 255)] : [0, 0]));
    for (const [, w] of list) left -= w;
    list[0][1] += left;
    for (const [bone, w] of list) { this.bone.push(bone); this.weight.push(w); }
    this.zone.push(clamp(fur / 2, 0, 1) * 255, clamp(under, 0, 1) * 255, clamp(out, 0, 1) * 255, clamp(front, 0, 1) * 255);
    this.stuff.push(stuff * 25, clamp(much, 0, 1) * 255, clamp(hair, 0, 1) * 255, clamp(loose, 0, 1) * 255);
    const normal = [nx, ny, nz], lie = add(flow, normal, -dot(flow, normal));
    this.flow.push(...times(long(lie) > 0.05 ? unit(lie) : [0, 0, 0], 127), part * 40);
    return n;
  }
  // A round thing along a line, like a tail or a horn.
  tube(points, size, about, { around = 14, sx = 1, bones, flat = false } = {}) {
    const rows = points.length, first = this.count;
    let side = [1, 0, 0];
    for (let i = 0; i < rows; i += 1) {
      const dir = unit(sub(points[min(rows - 1, i + 1)], points[max(0, i - 1)])), t = i / (rows - 1), r = max(0.0003, size(t)), more = (size(min(1, t + 0.02)) - size(max(0, t - 0.02))) / (0.04 * max(1e-4, points.reduce((sum, p, n) => (n ? sum + long(sub(p, points[n - 1])) : 0), 0)));
      side = across(side, dir);
      const other = cross(dir, side);
      for (let j = 0; j < around; j += 1) {
        const a = (j / around) * PI * 2, out = add(times(side, cos(a) * sx), other, sin(a)), n = unit(add(add(times(side, cos(a) / sx), other, sin(a)), dir, -clamp(more, -3, 3)));
        this.add(add(points[i], out, r), n, bones(t), { flow: dir, ...about(t, a, n) });
      }
    }
    for (let i = 0; i < rows - 1; i += 1) for (let j = 0; j < around; j += 1) { const a = first + i * around + j, b = first + i * around + ((j + 1) % around), c = a + around, d = b + around; this.index.push(a, b, c, b, d, c); }
    // Closed at both ends.
    for (const [row, turn] of [[0, -1], [rows - 1, 1]]) {
      const dir = unit(sub(points[row], points[row ? row - 1 : 1])), t = row ? 1 : 0, middle = this.add(add(points[row], dir, flat ? 0 : size(t) * 0.35), dir, bones(t), { flow: dir, ...about(t, 0, dir) }), base = first + row * around;
      for (let j = 0; j < around; j += 1) { const a = base + j, b = base + ((j + 1) % around); if (turn > 0) this.index.push(a, b, middle); else this.index.push(b, a, middle); }
    }
  }
  blob(centre, [rx, ry, rz], bones, about, { turn = 0, up = 10, around = 16 } = {}) {
    const first = this.count;
    for (let i = 0; i <= up; i += 1) for (let j = 0; j < around; j += 1) {
      const a = (i / up) * PI, b = (j / around) * PI * 2, p = [sin(a) * cos(b), cos(a), sin(a) * sin(b)];
      this.add(add(centre, tip([p[0] * rx, p[1] * ry, p[2] * rz], turn)), unit(tip([p[0] / rx, p[1] / ry, p[2] / rz], turn)), bones, typeof about === "function" ? about(p) : about);
    }
    for (let i = 0; i < up; i += 1) for (let j = 0; j < around; j += 1) { const a = first + i * around + j, b = first + i * around + ((j + 1) % around); this.index.push(a, b, a + around, b, b + around, a + around); }
  }
  finish() {
    const furry = [], { index, zone } = this;
    for (let i = 0; i < index.length; i += 3) if (zone[index[i] * 4] > 3 || zone[index[i + 1] * 4] > 3 || zone[index[i + 2] * 4] > 3) furry.push(index[i], index[i + 1], index[i + 2]);
    return { place: Float32Array.from(this.place), normal: Float32Array.from(this.normal), bone: Uint8Array.from(this.bone), weight: Uint8Array.from(this.weight), zone: Uint8Array.from(this.zone), stuff: Uint8Array.from(this.stuff), flow: Int8Array.from(this.flow), index: Uint32Array.from(index), furry: Uint32Array.from(furry) };
  }
}
const both = (list) => [...list, ...list.map(([bone, w]) => [bone, w])];
const mirror = (bones) => bones.map(([bone, w]) => { const name = BONES[bone]; return [name.endsWith("_l") ? id[name.replace(/_l$/, "_r")] : bone, w]; });

const NEXT = { torso: ["torso", "neck", "front", "hind"], neck: ["torso", "neck", "head"], head: ["neck", "head"], front: ["torso", "front"], hind: ["torso", "hind"] };

// fine: 1 is what you play with, 2 is quick and rough for while a slider moves.
export const sculpt = (look, fine = 1) => {
  const p = layOut(look), { s, two, at, on, inHead, tilt, L, D, W, R, paw, frontToe, bent } = p, pile = new Pile(), slim = W / D;
  const b = s.belly, t = s.legThick, f = s.foot, snoutEnd = [0, -R * 0.12 - s.snoutDrop, R * 1.02 + sqrt(s.snout ** 2 + (R * 0.56) ** 2)], tipR = s.snoutThick, deepNeck = max(s.neckThick * 1.3, D * 0.24);
  const muscle = 0.75 + s.muscle * 0.5;
  // The tummy hangs down or is pulled up.
  const torso = group("torso", D * 0.24, 0.001, [
    ball(on(0.17, 0.02), [s.hips * 0.5, D * 0.42, L * 0.19], { tilt: -rad(s.upright), flow: [0, -0.5, -1] }),
    cone(on(0.24, 0.07 - b * 0.09), on(0.62, 0.01), D * (0.37 + b * 0.07), D * 0.45, { sx: (W * 0.94) / D, flow: [0, -0.35, -1] }),
    ball(on(0.66, 0), [W * 0.5, D * 0.5, L * 0.3], { tilt: -rad(s.upright), flow: [0, -0.35, -1] }),
    ball(on(0.45, -0.05 - max(0, b) * 0.1), [W * (0.42 + max(0, b) * 0.2), D * (0.4 + b * 0.13), L * 0.26], { tilt: -rad(s.upright), flow: [0, -0.2, -1] }),
    ball(on(0.88, 0.0), [W * 0.37, D * 0.38, L * 0.13], { tilt: -rad(s.upright), flow: [0, -0.8, -0.6] }),
    ball(on(0.78, 0.36 + s.hump * 0.12), [W * 0.19 * (1 + s.hump * 0.6), D * (0.15 + s.hump * 0.3), L * (0.15 + s.hump * 0.05)], { tilt: -rad(s.upright), flow: [0, 0, -1], fur: 1.15 }),
  ]);
  const maned = look.mane === "lion", neckFur = maned ? 1 : 1.12;
  const neck = group("neck", s.neckThick * 0.8, max(s.neckThick, D * 0.2) * 0.9, [
    cone(add(at.neck_01, p.way, -L * 0.03), at.neck_02, deepNeck, s.neckThick * 1.05, { sx: 0.82, flow: times(p.neckWay, -1), fur: neckFur }), cone(at.neck_02, at.head, s.neckThick * 1.05, s.neckThick * 0.95, { sx: 0.86, flow: times(p.neckWay, -1), fur: neckFur }),
    ...(maned ? [ball(add(at.neck_02, p.neckUp, -s.neckThick * 0.3), [s.neckThick * 2.05, s.neckThick * 2.3, s.neckThick * 2.0], { tilt: -rad(s.neckUp - 25), hair: 1, fur: 1.6, flow: [0, -1, -0.55] }), ball(add(at.neck_01, [0, -1, 0.35], D * 0.26), [W * 0.36, D * 0.36, L * 0.14], { hair: 0.9, fur: 1.5, flow: [0, -1, -0.2] })] : []),
  ]);
  const hw = s.headWide, sw = s.snoutWide, back = tip([0, 0, -1], tilt), cheek = 0.3 + s.cheeks * 0.22, long1 = snoutEnd[2] - R;
  const head = group("head", R * 0.36, R * 0.5, [
    ball(inHead([0, R * 0.28, R * 0.5]), [R * 0.93 * hw, R * 0.86, R * 1.02], { tilt, flow: back, fur: 0.62 }),
    ...(look.nose === "beak" ? [] : [cone(inHead([0, -R * 0.02, R * 0.9]), inHead([snoutEnd[0], snoutEnd[1] + tipR * 0.22, snoutEnd[2] - tipR * 0.8]), R * ((look.nose === "horse" ? 0.64 : 0.5) + s.brow * 0.12), tipR, { sx: sw, flow: back, fur: 0.3 })]),
    ball(inHead([R * 0.4 * hw, R * (0.42 + s.brow * 0.1), R * 0.98]), R * (0.24 + s.brow * 0.16), { flow: back, fur: 0.45 }),
    ball(inHead([R * 0.5 * hw, -R * 0.18, R * 0.58]), [R * cheek, R * (cheek + 0.08), R * (cheek + 0.12)], { tilt, flow: tip([0.25, -0.5, -1], tilt), fur: 0.8 + s.cheeks * 0.5 }),
    ...(maned ? [ball(inHead([0, R * 0.42, -R * 0.34]), [R * 1.62, R * 1.34, R * 0.95], { tilt, hair: 1, fur: 1.55, flow: tip([0, 0.2, -1], tilt) })] : []),
    ...(look.nose === "horse" ? [ball(inHead([0, snoutEnd[1] + tipR * 0.05, snoutEnd[2] - tipR * 0.75]), [tipR * 1.02 * sw, tipR * 1.0, tipR * 0.95], { tilt, flow: back, fur: 0.16 })] : []),
  ]);
  const toes = (foot, sz, spread, dug) => {
    if (look.feet === "paws" || look.feet === "claws") return [
      ball([foot[0], sz * 0.5, foot[2] - f * 0.1], [f * 0.92, sz * 0.52, f * 1.0], { fur: 0.35, flow: [0, -0.4, 1] }),
      ...[-0.62, -0.22, 0.22, 0.62].map((x, i) => ball([foot[0] + x * f, sz * 0.44, foot[2] + f * (i % 3 ? 0.78 : 0.56)], [f * 0.3, sz * 0.46, f * 0.44], { fur: 0.22, flow: [0, -0.4, 1] })),
    ];
    if (look.feet === "round") return [cone([foot[0], sz * 0.5 + f * 0.5, foot[2]], [foot[0], sz * 0.7, foot[2] + f * 0.08], f * 0.98, f * 1.12, { fur: 0.4 }), ball([foot[0], sz * 0.42, foot[2] + f * 0.06], [f * 1.2, sz * 0.46, f * 1.24], { fur: 0.3 })];
    return [];
  };
  const down = [0, -1, 0], frontList = two ? [] : [
    ball(mix(at.upperarm_l, on(0.8, 0.2, W * 0.34), 0.45), [W * 0.17 * muscle, D * 0.36, L * 0.105 * muscle], { tilt: rad(-12), flow: [0, -1, -0.5] }),
    cone(at.upperarm_l, at.lowerarm_l, t * 2.0 * muscle, t * 1.5 * muscle, { flow: [0, -1, -0.4], fur: 0.9 }),
    cone(at.lowerarm_l, mix(at.lowerarm_l, at.hand_l, 0.6), t * 1.42 * muscle, t * 0.98, { flow: down, fur: 0.6 }), cone(mix(at.lowerarm_l, at.hand_l, 0.6), at.hand_l, t * 0.98, t * 0.88, { flow: down, fur: 0.45 }),
    cone(at.hand_l, [frontToe[0], look.feet === "hooves" ? f * 1.2 : paw * 0.85, frontToe[2] - f * (look.feet === "hooves" ? 0.1 : 0.42)], t * 0.88, t * 0.86, { flow: down, fur: 0.4 }),
    ...toes(frontToe, paw),
  ];
  const arms = two && look.nose !== "beak", wing = arms && s.wing > 0.02 ? [cone(at.upperarm_l, at.lowerarm_l, s.wing * 0.15 * muscle, s.wing * 0.1, { flow: down, fur: 0.7 }), cone(at.lowerarm_l, at.hand_l, s.wing * 0.1, s.wing * 0.07, { flow: [0, -0.4, 1], fur: 0.6 }), ball(add(at.hand_l, unit([0, -0.4, 1]), s.wing * 0.05), [s.wing * 0.085, s.wing * 0.06, s.wing * 0.1], { fur: 0.3, flow: [0, -0.4, 1] })] : two && s.wing > 0.02 ? [cone(at.upperarm_l, at.lowerarm_l, s.wing * 0.12, s.wing * 0.17, { sx: 0.34, flow: times(p.way, -1), fur: 0.5 }), cone(at.lowerarm_l, add(at.hand_l, p.way, -s.wing * 0.24), s.wing * 0.17, s.wing * 0.035, { sx: 0.28, flow: times(p.way, -1), fur: 0.4 })] : [];
  const birdy = look.feet === "bird", stumpy = s.upright > 60 && birdy, thigh = muscle * (0.8 + 0.2 * bent) * (stumpy ? 0.55 : 1), kneeToHeel = mix(at.calf_l, at.foot_l, birdy ? 0.4 : 0.55), legs = [
    ball(mix(at.thigh_l, at.calf_l, birdy ? 0.25 : 0.42), [s.hips * (birdy ? 0.18 : 0.21) * thigh, max(D * (stumpy ? 0.1 : birdy ? 0.24 : 0.3), long(sub(at.thigh_l, at.calf_l)) * 0.68), L * (birdy ? 0.11 : 0.13) * thigh], { tilt: rad(two ? 0 : -28 * bent), flow: [0, -1, -0.5] }),
    cone(at.thigh_l, at.calf_l, t * 2.3 * thigh, t * 1.7 * muscle, { flow: [0, -1, -0.2], fur: 0.95 }),
    cone(at.calf_l, kneeToHeel, t * (birdy ? 1.4 : 1.65) * muscle, t * (birdy ? 0.75 : 1), { flow: [0, -1, -0.3], fur: 0.7 }), cone(kneeToHeel, at.foot_l, t * 1.0, t * 0.8, { flow: [0, -1, -0.3], fur: 0.5 }),
    cone(at.foot_l, [at.ball_l[0], look.feet === "hooves" ? f * 1.2 : paw * 0.85, at.ball_l[2] - f * (look.feet === "hooves" ? 0.1 : 0.42)], t * 0.8, t * 0.84, { flow: down, fur: 0.4 }),
    ...(look.feet === "bird" ? [] : toes(at.ball_l, paw)),
  ];
  const groups = [torso, neck, head, frontList.length && group("front", t * 0.6, min(D * 0.2, t * 3.2), frontList), group("hind", t * 0.6, min(D * 0.2, t * 3.2), look.feet === "bird" ? legs.slice(0, 3) : legs)].filter(Boolean);
  const bald = fieldOf([group("head", R * 0.36, 0.001, head.list.filter(({ hair }) => !hair).map((one) => ({ ...one })))]), field = fieldOf(groups), everything = groups.flatMap(({ list }) => list);

  // ---- which bones pull on what
  const link = (name, a, c, r, where) => ({ name, bone: id[`${name}_l`] ?? id[name], pair: id[`${name}_r`] ?? id[name], a, c, r, where, side: id[`${name}_l`] !== undefined });
  const links = [
    link("pelvis", on(0.02, 0), at.spine_01, D * 0.3, "torso"), link("spine_01", at.spine_01, at.spine_02, D * 0.3, "torso"), link("spine_02", at.spine_02, at.spine_03, D * 0.3, "torso"), link("spine_03", at.spine_03, on(0.92, 0), D * 0.32, "torso"),
    link("neck_01", at.neck_01, at.neck_02, s.neckThick, "neck"), link("neck_02", at.neck_02, add(at.head, p.neckWay, -s.neck * 0.06), s.neckThick * 0.9, "neck"), link("head", at.head, inHead([0, 0, R + s.snout]), R * 0.72, "head"),
    ...(two ? [] : [link("upperarm", at.upperarm_l, at.lowerarm_l, t * 1.6, "front"), link("lowerarm", at.lowerarm_l, at.hand_l, t, "front"), link("hand", at.hand_l, frontToe, t * 0.8, "front")]),
    link("thigh", at.thigh_l, at.calf_l, t * 2, "hind"), link("calf", at.calf_l, at.foot_l, t, "hind"), link("foot", at.foot_l, mix(at.foot_l, at.ball_l, 0.75), t * 0.8, "hind"), link("ball", at.ball_l, add(at.ball_l, [0, 0, f]), paw * 0.5, "hind"),
  ];
  const lineTo = (x, y, z, a, c) => { const v = sub(c, a), w = [x - a[0], y - a[1], z - a[2]], k = clamp(dot(w, v) / (dot(v, v) || 1), 0, 1); return long(add(w, v, -k)); };
  const bonesAt = (x, y, z, where) => {
    const ax = abs(x), left = x >= 0, list = [];
    for (const { name, bone, pair, a, c, r, where: home, side } of links) {
      // The body only follows the very top of a leg, so a tummy doesn't tear when somebody sits down.
      if (!NEXT[where].includes(home) || (side && where === "torso" && name !== "thigh" && name !== "upperarm")) continue;
      const gap = max(0, lineTo(ax, y, z, a, c) - r), w = (side && where === "torso" ? 0.16 * ease(ax, 0, p.hx * 0.8) : 1) / (gap + 0.1 * r + 0.004) ** (where === "torso" ? 3 : 4);
      list.push([left ? bone : pair, w]);
    }
    const sum = list.reduce((all, [, w]) => all + w, 0) || 1;
    return list.map(([bone, w]) => [bone, w / sum]);
  };

  // ---- eyes sit just inside the head
  const turned = rad(lerp(22, 82, s.eyeSide)), gaze = unit([sin(turned), 0.12, cos(turned)]), from = [0, R * (0.3 + s.eyeHigh * 0.3), R * 0.72], er = s.eye * 1.32;
  let reach = 0.2 * R;
  const eyeField = (d) => { const [x, y, z] = inHead(add(from, gaze, d)); return field(x, y, z); };
  while (reach < R * 2.4 && eyeField(reach) < 0) reach += R * 0.02;
  const eyeAt = add(from, gaze, reach - er * 0.76), eyeSpot = inHead(eyeAt), look2 = unit(mix(gaze, [0, 0.02, 1], 0.45));

  const tellSkin = (x, y, z, n) => {
    const ax = abs(x), side = x < 0 ? -1 : 1;
    let least = 1e3, where = "torso";
    const near = everything.map((q) => { const d = farFrom(q, ax, y, z); if (d < least) { least = d; where = q.group; } return d; });
    let sum = 0, fur = 0, hair = 0, flow = [0, 0, 0];
    const soft = R * 0.16 + 0.004;
    everything.forEach((q, i) => {
      const w = Math.exp(-(near[i] - least) / soft);
      if (w < 0.01) return;
      const lie = q.flow ?? down;
      sum += w; fur += q.fur * w; hair += (q.hair ?? 0) * w; flow = add(flow, [lie[0] * side, lie[1], lie[2]], w);
    });
    fur /= sum;
    const v = tip(sub([ax, y, z], at.head), -tilt), onHead = where === "head", inLeg = where === "front" || where === "hind";
    const front = onHead ? 0.12 + 0.88 * clamp((v[2] - R * 0.7) / (long1 + R * 0.3), 0, 1) : 0, out = inLeg ? 0.1 + 0.9 * clamp(1 - y / (s.legs * 1.1), 0, 1) : 0;
    if (onHead || where === "neck") fur *= 0.12 + 0.88 * ease(long(sub([ax, y, z], eyeSpot)), er * 0.95, er * 2.6);
    // The roof of the mouth, for when it's open.
    const roof = onHead && look.nose !== "beak" ? ease(-tip(n, -tilt)[1], 0.55, 0.85) * ease(v[2], R * 0.95, R * 1.15) : 0;
    const under = where === "torso" ? ease(-n[1] * p.up[1] - n[2] * p.up[2], -0.15, 0.6) : where === "neck" ? ease(-(n[1] * p.neckUp[1] + n[2] * p.neckUp[2]), -0.1, 0.7) : onHead ? ease(-tip(n, -tilt)[1], 0.0, 0.7) * 0.9 : ease(-n[0] * side, 0.35, 0.95) * 0.5 * (1 - out);
    return [bonesAt(x, y, z, where), { fur: fur * (1 - roof), hair: hair / sum, flow, under, out, front, part: inLeg ? 1 : 0, stuff: onHead ? STUFF.pink : 0, much: roof, loose: 0 }];
  };

  // ---- the skin, with smaller squares on the head and feet
  const size = max(L, s.legs + D, 0.35), cell = clamp(size / 62, 0.0075, 0.05) * fine, headCell = clamp(R / 9.5, 0.003, 0.03) * fine, footCell = clamp(f / 5, 0.003, 0.03) * fine;
  const put = (x, y, z, n) => { const [bones, about] = tellSkin(x, y, z, n); return pile.add([x, y, z], n, bones, about); };
  const reachOf = (list, i, sign) => list.reduce((best, g) => (sign > 0 ? max(best, g.hi[i]) : min(best, g.lo[i])), sign * -1e3);
  const headBox = { x: head.hi[0] + 0.01, y0: head.lo[1] - 0.02, y1: head.hi[1] + 0.02, z0: at.head[2] + (maned ? -R * 0.2 : R * 0.15), z1: head.hi[2] + 0.02, cell: headCell };
  const inBox = (box, edge) => (x, y, z) => abs(x) < box.x - edge && y > box.y0 + edge && y < box.y1 - edge && z > box.z0 + edge && z < box.z1 - edge;
  const headIn = inBox(headBox, cell * 1.2), footTop = ["paws", "claws", "round"].includes(look.feet) ? paw * 1.5 : 0, holes = [headIn, footTop && ((x, y) => y < footTop - cell)].filter(Boolean);
  surface(field, { x: reachOf(groups, 0, 1) + D * 0.08, y0: footTop ? -cell : reachOf(groups, 1, -1) - cell * 2, y1: reachOf(groups, 1, 1) + D * 0.1, z0: reachOf(groups, 2, -1) - D * 0.1, z1: reachOf(groups, 2, 1) + D * 0.1, cell, skip: (x, y, z) => holes.some((hole) => hole(x, y, z)) }, put, pile.index);
  surface(field, headBox, put, pile.index);
  if (footTop) for (const foot of [at.ball_l, frontToe].filter(Boolean)) for (const side of [1, -1]) surface((x, y, z) => field(abs(x), y, z), { middle: foot[0] * side, x: f * 1.7, y0: -footCell * 2, y1: footTop, z0: foot[2] - f * 1.9 - s.legs * 0.12, z1: foot[2] + f * 1.9, cell: footCell }, put, pile.index);

  // ---- the lower jaw is a piece of its own, so the mouth can open
  const headBones = [[id.head, 1]], jawBones = [[id.jaw, 1]], beak = look.nose === "beak";
  if (!beak) {
    const jawEnd = [0, snoutEnd[1] - tipR * (0.52 + s.jaw * 0.1), snoutEnd[2] - tipR * 1.15 - s.snout * 0.06], jr = tipR * (0.5 + s.jaw * 0.22), jawStart = [0, -R * 0.36, R * 0.62];
    const jaw = [group("head", R * 0.2, 0.001, [cone(inHead(jawStart), inHead(jawEnd), R * (0.26 + s.jaw * 0.14), jr, { sx: sw * 1.02, flow: back }), ball(inHead(jawEnd), [jr * 1.02 * sw, jr * 0.92, jr], { tilt })])], jawField = fieldOf(jaw);
    surface(jawField, { x: jaw[0].hi[0] + 0.004, y0: jaw[0].lo[1] - 0.006, y1: jaw[0].hi[1] + 0.006, z0: jaw[0].lo[2] - 0.006, z1: jaw[0].hi[2] + 0.006, cell: clamp(jr / 3.6, 0.0028, 0.03) * fine }, (x, y, z, n) => {
      const v = tip(sub([x, y, z], at.head), -tilt), high = tip(n, -tilt)[1], share = ease(v[2], R * 0.35, R * 0.75);
      return pile.add([x, y, z], n, [[id.jaw, share], [id.head, 1 - share]], { fur: 0.24 * (1 - ease(high, 0.1, 0.5)), under: 1, front: 0.12 + 0.8 * clamp((v[2] - R * 0.7) / (long1 + R * 0.3), 0, 1), stuff: STUFF.pink, much: ease(high, 0.35, 0.7), flow: back });
    }, pile.index);
    pile.blob(inHead([0, lerp(jawStart[1], jawEnd[1], 0.72) + jr * 0.78, lerp(jawStart[2], jawEnd[2], 0.68)]), [jr * 0.62 * sw, jr * 0.24, max(jr, (jawEnd[2] - jawStart[2]) * 0.42)], jawBones, { fur: 0, stuff: STUFF.pink, much: 1 }, { turn: tilt, up: 8, around: 14 });
  }

  // ---- nose
  const nose = s.nose * tipR, noseAt = inHead([0, snoutEnd[1] + tipR * 0.52, snoutEnd[2] + tipR * 0.1]);
  const spotted = (kind, much = 1) => ({ fur: 0, stuff: STUFF[kind], much, front: 1 });
  if (look.nose === "dog" || look.nose === "cat") {
    const small = look.nose === "cat" ? 0.72 : 1, k = nose * 0.3 * small, w = nose * small;
    const pad = [group("head", k, 0.001, [ball(noseAt, [w * 0.72, w * 0.5, w * 0.46], { tilt }), ball(add(noseAt, tip([w * 0.4, -w * 0.06, 0], tilt)), [w * 0.42, w * 0.4, w * 0.4], { tilt }), ball(add(noseAt, tip([0, -w * 0.42, -w * 0.02], tilt)), [w * 0.2, w * 0.4, w * 0.3], { tilt })])], solid = fieldOf(pad), hole = add(noseAt, tip([w * 0.4, -w * 0.08, w * 0.36], tilt)), slit = add(noseAt, tip([w * 0.72, -w * 0.2, w * 0.18], tilt));
    const cut = cone(hole, slit, w * 0.15, w * 0.07), groove = cone(add(noseAt, tip([0, -w * 0.1, w * 0.5], tilt)), add(noseAt, tip([0, -w * 0.9, w * 0.32], tilt)), w * 0.05, w * 0.06);
    const carved = (x, y, z) => -melt(-solid(x, y, z), min(farFrom(cut, x, y, z), farFrom(groove, x, y, z)), w * 0.08);
    surface(carved, { x: w * 1.1, y0: noseAt[1] - w * 1.1, y1: noseAt[1] + w, z0: noseAt[2] - w, z1: noseAt[2] + w, cell: (w / 11) * fine }, (x, y, z, n) => pile.add([x, y, z], n, headBones, spotted(farFrom(cut, abs(x), y, z) < w * 0.03 ? "dark" : "nose")), pile.index);
  } else if (look.nose === "pig") {
    const disc = [group("head", tipR * 0.3, 0.001, [cone(inHead([0, snoutEnd[1] + tipR * 0.2, snoutEnd[2] - tipR * 0.9]), inHead([0, snoutEnd[1] + tipR * 0.24, snoutEnd[2] + tipR * 0.02]), tipR * 1.02, tipR * 1.12, { sx: sw * 1.08 })])], solid = fieldOf(disc), face = inHead([0, snoutEnd[1] + tipR * 0.24, snoutEnd[2] + tipR * 0.32]), out = tip([0, 0, 1], tilt), hole = ball(add(face, tip([tipR * 0.42, 0, 0], tilt)), [tipR * 0.2, tipR * 0.32, tipR * 0.4], { tilt, cos: cos(tilt), sin: sin(tilt) });
    const carved = (x, y, z) => -melt(-Math.max(solid(x, y, z), dot(sub([x, y, z], face), out)), farFrom(hole, x, y, z), tipR * 0.12);
    surface(carved, { x: tipR * 1.6, y0: face[1] - tipR * 1.8, y1: face[1] + tipR * 1.8, z0: face[2] - tipR * 2.2, z1: face[2] + tipR * 0.9, cell: (tipR / 9) * fine }, (x, y, z, n) => pile.add([x, y, z], n, headBones, spotted(farFrom(hole, abs(x), y, z) < tipR * 0.04 ? "dark" : "nose")), pile.index);
  } else if (look.nose === "horse") {
    for (const side of [1, -1]) pile.blob(inHead([side * tipR * 0.62 * sw, snoutEnd[1] + tipR * 0.42, snoutEnd[2] - tipR * 0.02]), [tipR * 0.17, tipR * 0.27, tipR * 0.3], headBones, spotted("dark"), { turn: tilt + 0.5 });
  } else if (look.nose === "holes") {
    for (const side of [1, -1]) pile.blob(inHead([side * tipR * 0.42 * sw, snoutEnd[1] + tipR * 0.98, snoutEnd[2] - tipR * 0.9]), [tipR * 0.13, tipR * 0.08, tipR * 0.2], headBones, spotted("dark"), { turn: tilt });
  } else if (beak) {
    // Two halves that open.
    const base = R * 1.42, hook = s.snoutDrop, line = (low) => Array.from({ length: 15 }, (_, i) => { const k = i / 14; return inHead([0, R * (low ? -0.1 : 0.02) - hook * k * k * (low ? 0.75 : 1.15) - (low ? tipR * 0.4 : 0), base - R * 0.32 + k * (s.snout + R * 0.32) * (low ? 0.86 : 1)]); });
    pile.tube(line(false), (k) => tipR * (1 - k ** 1.9) * (1 - k * 0.25) + 0.0006, () => ({ fur: 0, stuff: STUFF.horn, much: 1 }), { bones: () => headBones, sx: sw });
    pile.tube(line(true), (k) => tipR * 0.68 * (1 - k ** 1.7) + 0.0005, () => ({ fur: 0, stuff: STUFF.horn, much: 1 }), { bones: () => jawBones, sx: sw * 1.1 });
    for (const side of [1, -1]) pile.blob(add(line(false)[6], [side * tipR * 0.6 * sw, tipR * 0.34, 0]), [tipR * 0.07, tipR * 0.07, tipR * 0.16], headBones, spotted("dark"), { up: 6, around: 8 });
  }
  if (s.trunk > 0.02) {
    const chain = (k) => { const spot = k * 4, i = min(3, Math.floor(spot)), part = spot - i; return [[id[`trunk_0${i + 1}`], 1 - ease(part, 0.5, 1) * (i < 3 ? 1 : 0)], ...(i < 3 ? [[id[`trunk_0${i + 2}`], ease(part, 0.5, 1)]] : [])]; };
    pile.tube(p.trunk, (k) => tipR * lerp(1.25, 0.5, k ** 0.8), (k, a) => ({ fur: 0, front: 0.5, under: ease(-sin(a), 0.2, 0.9) }), { bones: chain, around: 18 });
    const end = p.trunk.at(-1);
    for (const side of [1, -1]) pile.blob(add(end, [side * tipR * 0.18, 0, 0]), [tipR * 0.12, tipR * 0.2, tipR * 0.12], [[id.trunk_04, 1]], spotted("dark"), { up: 6, around: 10 });
  }

  // ---- ears: a leaf that can stand up, fold over or hang down
  if (s.earLong > 0.004) for (const side of [1, -1]) {
    const place = rad(s.earPlace), out = rad(s.earOut), base0 = [0, R * 0.3, maned ? R * 0.46 : R * (0.32 - s.earBack * 0.4 - max(0, tilt) * 0.42)], dir0 = [sin(place), cos(place), 0];
    let far = R * 0.3;
    const seen = (d) => { const [x, y, z] = inHead(add(base0, dir0, d)); return bald(x, y, z); };
    while (far < R * 2.5 && seen(far) < 0) far += R * 0.03;
    const base = inHead(add(base0, dir0, far - s.earWide * 0.3)), lean = tilt > 0 ? tilt * -0.15 : tilt, grow = tip(unit([sin(out), cos(out), -s.earBack * 0.35]), lean), faces = rad(lerp(s.earTurn, 74, s.earFold)), opens = tip(unit([sin(faces), 0, cos(faces)]), lean), open = across(opens, grow), wide = cross(grow, open);
    const rows = 16, cols = 12, thick = s.earWide * 0.09 + 0.0012, first = pile.count, line = [base], frames = [];
    for (let i = 0; i <= rows; i += 1) {
      // A floppy ear folds over its own opening and hangs down.
      const k = i / rows, angle = s.earFold * rad(176 - s.earOut) * ease(k, 0.0, 0.42), dir = round(grow, wide, angle);
      frames.push({ dir, open: round(open, wide, angle), wide });
      line.push(add(line.at(-1), dir, s.earLong / rows));
    }
    const pointed = s.earPoint, wideAt = (k) => { const sharp = (1 - k) ** 0.8 * (0.8 + 0.95 * k), soft = k < 0.5 ? lerp(0.74, 1, ease(k, 0, 0.5)) : sqrt(max(0, 1 - ((k - 0.5) / 0.5) ** 2)); return s.earWide * lerp(soft, sharp, pointed); };
    for (const inner of [0, 1]) for (let i = 0; i <= rows; i += 1) for (let j = 0; j <= cols; j += 1) {
      const k = i / rows, v = (j / cols) * 2 - 1, frame = frames[i], w = max(0.0006, wideAt(k)), cup = rad(lerp(105, 38, k) * s.earCup * (1 - s.earFold * 0.7) + 6), a = v * cup, x = (w * sin(a)) / sin(min(cup, PI / 2)), z = (w * (1 - cos(a))) / sin(min(cup, PI / 2)), body = inner ? 0 : thick * (1 - v * v) * (1 - k * k * 0.7);
      const normal = unit(add(add(times(frame.wide, sin(a)), frame.open, -cos(a)), frame.dir, k * 0.2)), spot = add(add(add(line[i], frame.wide, x), frame.open, z), normal, body), flip = ([q, y, r]) => [q * side, y, r];
      const share = ease(k, 0, 0.28);
      pile.add(flip(spot), flip(inner ? times(normal, -1) : normal), [[side > 0 ? id.ear_l : id.ear_r, share], [id.head, 1 - share]], { fur: inner ? 0.35 * ease(abs(v), 0.55, 0.95) : 0.42 * s.earFur, flow: flip(frame.dir), stuff: STUFF.pink, much: inner ? (1 - ease(abs(v), 0.6, 0.98)) * 0.9 : 0, out: 0.1 + 0.9 * k, part: 2, loose: ease(k, 0.2, 1) * (0.25 + s.earFold * 0.5) });
    }
    for (const inner of [0, 1]) for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) { const a = first + (inner * (rows + 1) + i) * (cols + 1) + j, c = a + cols + 1, turn = (inner === 0) === side > 0; if (turn) pile.index.push(a, c, a + 1, a + 1, c, c + 1); else pile.index.push(a, a + 1, c, a + 1, c + 1, c); }
  }

  // ---- tail
  if (s.tail > 0.01) {
    const thickAt = { plain: (k) => lerp(1, 0.42, k), bushy: (k) => lerp(0.75, 1, ease(k, 0, 0.45)) * (1 + 0.9 * sin(PI * min(1, k * 1.05))) * (1 - ease(k, 0.75, 1) * 0.8), tuft: (k) => lerp(1, 0.5, min(1, k * 1.4)) + (k > 0.74 ? 1.15 * sin(((k - 0.74) / 0.26) * PI) : 0), hair: (k) => 0.8 + 1.1 * sin(PI * min(1, k * 0.85 + 0.12)) - ease(k, 0.8, 1) * 0.9, lizard: (k) => (1 - k) ** 0.85 * 1.0 + 0.02, stub: (k) => sqrt(max(0.02, 1 - k ** 2.4)) }[look.tailKind] ?? ((k) => lerp(1, 0.42, k));
    const furAt = { plain: () => 0.7, bushy: (k) => 1.3 + 0.7 * sin(PI * k), tuft: (k) => (k > 0.72 ? 1.4 : 0.3), hair: (k) => 1.2 + k * 0.8, lizard: () => 0, stub: () => 1.2 }[look.tailKind] ?? (() => 0.7), chain = (k) => { const spot = k * 5, i = min(4, Math.floor(spot)), part = spot - i, next = ease(part, 0.45, 1); return i < 4 ? [[id[`tail_0${i + 1}`], 1 - next], [id[`tail_0${i + 2}`], next]] : [[id.tail_05, 1]]; };
    const smooth = Array.from({ length: 41 }, (_, i) => { const k = i / 2, a = Math.floor(k); return a >= 20 ? p.tail[20] : mix(p.tail[a], p.tail[a + 1], k - a); });
    pile.tube(smooth, (k) => s.tailThick * thickAt(k), (k, a) => ({ fur: furAt(k) * s.tailFur, out: 0.1 + 0.9 * k, part: 3, under: ease(sin(a), 0.3, 0.95) * 0.8, hair: look.tailKind === "hair" ? 1 : look.tailKind === "tuft" ? ease(k, 0.7, 0.8) : 0, loose: k }), { bones: (k) => (k < 0.04 ? [[id.pelvis, 0.6], [id.tail_01, 0.4]] : chain(k)), around: 16 });
  }

  // ---- hooves, claws, toes and nails
  const footParts = (foot, bone, side) => {
    const bones = [[id[`${bone}_${side > 0 ? "l" : "r"}`], 1]], x = foot[0] * side, z = foot[2], horn = { fur: 0, stuff: STUFF.hoof, much: 1, part: 1, out: 1 };
    if (look.feet === "hooves") {
      const tall = f * 1.35, halves = look.split ? [-1, 1] : [0];
      for (const h of halves) {
        const w = h ? 0.54 : 1, mid = x + h * f * 0.47, line = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [mid + h * f * 0.05 * k, tall * (1 - k), z - f * 0.28 + k * f * 0.5]; });
        pile.tube(line, (k) => f * lerp(0.74, 1.02, k) * (k > 0.96 ? 0.97 : 1), () => horn, { bones: () => bones, sx: w, around: 18, flat: true });
      }
    } else if (look.feet === "paws" || look.feet === "claws") {
      const big = look.feet === "claws" ? 1.9 : s.claws;
      if (big > 0.05) [-0.62, -0.22, 0.22, 0.62].forEach((k, i) => { const from2 = [x + k * f * side * side, paw * 0.5, z + f * (i % 3 ? 1.12 : 0.9)], line = Array.from({ length: 6 }, (_, n) => { const q = n / 5; return [from2[0], from2[1] - q * q * paw * 0.42, from2[2] + q * f * 0.4 * big]; }); pile.tube(line, (q) => f * 0.085 * (1 - q) * (0.8 + big * 0.3), () => horn, { bones: () => bones, around: 8 }); });
    } else if (look.feet === "round") {
      for (const k of [-0.72, -0.26, 0.26, 0.72]) pile.blob([x + sin(k) * f * 1.1, paw * 0.4, z + f * 0.06 + cos(k) * f * 1.13], [f * 0.2, f * 0.2, f * 0.1], bones, horn, { up: 6, around: 10 });
    } else if (look.feet === "bird") {
      const sticks = { fur: 0, stuff: STUFF.hoof, much: 1, part: 1, out: 1 }, shin = [id[`foot_${side > 0 ? "l" : "r"}`], 1], knee = at.foot_l, start2 = mix(at.calf_l, at.foot_l, 0.35), flip = ([q, y, r]) => [q * side, y, r], calf = [id[`calf_${side > 0 ? "l" : "r"}`], 1];
      const thin = t * 0.62, walk = (list, bones2, r0, r1) => pile.tube(list.map(flip), (k) => lerp(r0, r1, k), () => sticks, { bones: () => bones2, around: 10 });
      walk(Array.from({ length: 6 }, (_, i) => mix(start2, knee, i / 5)), [calf], thin * 1.1, thin);
      walk(Array.from({ length: 6 }, (_, i) => mix(knee, [foot[0], paw * 0.7, foot[2] - f * 0.2], i / 5)), [shin], thin, thin * 0.95);
      for (const [turn, much] of [[-0.55, 1], [0, 1.12], [0.55, 1], [PI, 0.55]]) walk(Array.from({ length: 6 }, (_, i) => { const k = i / 5; return [foot[0] + sin(turn) * k * f * 2.1 * much, paw * 0.42 + sin(k * PI) * paw * 0.25, foot[2] - f * 0.2 + cos(turn) * k * f * 2.1 * much]; }), bones, thin * 0.85, thin * 0.3);
      if (look.web) {
        const first = pile.count, fan = Array.from({ length: 13 }, (_, i) => { const a = -0.55 + (i / 12) * 1.1, scallop = 1 - 0.16 * abs(sin((i / 12) * PI * 2)); return [foot[0] + sin(a) * f * 2.05 * scallop, paw * 0.3, foot[2] - f * 0.2 + cos(a) * f * 2.15 * scallop]; });
        for (const face of [1, -1]) { const middle = pile.add(flip([foot[0], paw * 0.5 + face * 0.001, foot[2] - f * 0.2]), [0, face, 0], bones, sticks); for (const spot of fan) pile.add(flip(add(spot, [0, face * 0.001, 0])), [0, face, 0], bones, sticks); for (let i = 0; i < 12; i += 1) if ((face > 0) === side > 0) pile.index.push(middle, middle + i + 1, middle + i + 2); else pile.index.push(middle, middle + i + 2, middle + i + 1); }
        void first;
      }
    }
  };
  for (const side of [1, -1]) { footParts(at.ball_l, "ball", side); if (frontToe) footParts(frontToe, "hand", side); }

  // ---- wings and flippers for whoever walks on two legs
  if (wing.length) for (const side of [1, -1]) {
    const own = fieldOf([group("front", s.wing * 0.1, 0.001, wing.map((q) => ({ ...q })))]), limit = arms ? add(at.hand_l, [0, -0.3, 1], s.wing * 0.15) : add(at.hand_l, p.way, -s.wing * 0.3);
    const arm = [link("upperarm", at.upperarm_l, at.lowerarm_l, s.wing * 0.05, "front"), link("lowerarm", at.lowerarm_l, at.hand_l, s.wing * 0.05, "front"), link("hand", at.hand_l, limit, s.wing * 0.04, "front")];
    surface((x, y, z) => own(x * side, y, z), { middle: at.lowerarm_l[0] * side, x: s.wing * (arms ? 0.24 : 0.16), y0: min(at.upperarm_l[1], at.hand_l[1], limit[1]) - s.wing * 0.22, y1: max(at.upperarm_l[1], limit[1]) + s.wing * 0.22, z0: min(at.upperarm_l[2], limit[2]) - s.wing * 0.22, z1: max(at.upperarm_l[2], limit[2]) + s.wing * 0.22, cell: clamp(s.wing / 34, 0.0035, 0.03) * fine }, (x, y, z, n) => {
      const list = arm.map(({ bone, pair, a, c, r }) => [side > 0 ? bone : pair, 1 / (max(0, lineTo(abs(x), y, z, a, c) - r) + 0.006) ** 3]), k = clamp(long(sub([abs(x), y, z], at.upperarm_l)) / (s.wing * 1.1), 0, 1);
      return pile.add([x, y, z], n, list, { fur: 0.45, flow: arms ? down : times(p.way, -1), out: 0.1 + 0.9 * k, part: arms ? 1 : 2, under: ease(-n[0] * side, 0.2, 0.8) * (arms ? 0.5 : 1) });
    }, pile.index);
    if (arms) for (const q of [-0.6, 0, 0.6]) pile.tube(Array.from({ length: 6 }, (_, i) => { const k = i / 5; return [(at.hand_l[0] + q * s.wing * 0.08) * side, at.hand_l[1] - s.wing * (0.03 + k * k * 0.07), at.hand_l[2] + s.wing * (0.12 + k * 0.1)]; }), (k) => s.wing * 0.02 * (1 - k) + 0.0003, () => ({ fur: 0, stuff: STUFF.hoof, much: 1, part: 1, out: 1 }), { bones: () => [[id[side > 0 ? "hand_l" : "hand_r"], 1]], around: 8 });
  }

  // ---- horns, tusks, teeth, a horse's mane, plates along the back
  const topAt = (x, z) => { let y = R * 0.4; while (y < R * 2.4) { const spot = inHead([x, y, z]); if (field(...spot) > 0) break; y += R * 0.03; } return y; };
  const horn = (points, r, bones = headBones, kind = "horn", wide = 12) => { for (const side of [1, -1]) { if (side < 0 && points.every(([x]) => abs(x) < 1e-6)) continue; pile.tube(points.map(([x, y, z]) => [x * side, y, z]), r, () => ({ fur: 0, stuff: STUFF[kind], much: 1 }), { bones: () => bones, around: wide }); } };
  const curve = (steps, run) => Array.from({ length: steps + 1 }, (_, i) => run(i / steps)), hs = s.horn;
  if (hs > 0.004) {
    const hx2 = R * 0.42 * hw, hz = R * 0.35, hy = topAt(hx2, hz) - R * 0.12, ridged = (r) => (k) => r * (1 - k) ** 0.8 * (1 + 0.07 * sin(k * 60)) + 0.0008;
    if (look.horns === "short") horn(curve(16, (k) => inHead([hx2 + sin(k * 1.9) * hs * 0.42, hy + (1 - cos(k * 1.9)) * hs * 0.55 + k * hs * 0.12, hz + k * hs * 0.1])), ridged(R * 0.2));
    if (look.horns === "long") horn(curve(22, (k) => inHead([hx2 + k * hs * 0.22, hy + sin(k * 1.35) * hs * 0.92, hz - (1 - cos(k * 1.5)) * hs * 0.6])), ridged(R * 0.2));
    if (look.horns === "curled") horn(curve(34, (k) => { const a = k * 5.4, r = hs * (0.44 - k * 0.24); return inHead([hx2 + R * 0.3 + k * hs * 0.3, hy + R * 0.02 + cos(a) * r - hs * 0.44 + hs * 0.24 * k, hz - R * 0.1 - sin(a) * r]); }), (k) => R * 0.34 * (1 - k * 0.86) * (1 + 0.06 * sin(k * 90)));
    if (look.horns === "one") horn(curve(18, (k) => inHead([0, topAt(0, R * 0.9) - R * 0.1 + k * hs * 0.92, R * 0.9 + k * hs * 0.4])), (k) => R * 0.2 * (1 - k) * (1 + 0.1 * sin(k * 44)) + 0.0006);
    if (look.horns === "nose") { horn(curve(16, (k) => { const spot = [0, snoutEnd[1] + tipR * 0.9 + k * hs * 0.85, snoutEnd[2] - tipR * 0.8 + sin(k * 1.4) * hs * 0.25]; return inHead(spot); }), (k) => tipR * 0.62 * (1 - k) ** 0.8 + 0.001); horn(curve(12, (k) => inHead([0, snoutEnd[1] + tipR * 1.05 + k * hs * 0.36, snoutEnd[2] - tipR * 2.5 + k * hs * 0.05])), (k) => tipR * 0.5 * (1 - k) ** 0.8 + 0.001); }
    if (look.horns === "knobs") horn(curve(10, (k) => inHead([hx2, hy + k * hs * 0.5, hz - k * hs * 0.1])), (k) => R * 0.16 * (k > 0.72 ? 1.35 * sqrt(max(0.05, 1 - ((k - 0.84) / 0.17) ** 2)) : 0.85), headBones, "hoof");
    if (look.horns === "comb") {
      // A cockerel's comb, and the two bits that hang under the beak.
      for (let i = 0; i < 5; i += 1) { const k = i / 4, z = lerp(R * 1.15, -R * 0.1, k), big = hs * (0.62 + 0.5 * sin(PI * (0.2 + k * 0.7))); pile.blob(inHead([0, topAt(0, z) + big * 0.28, z]), [R * 0.12, big * 0.62, big * 0.34], headBones, { fur: 0, stuff: STUFF.pink, much: 1 }, { turn: tilt - 0.25 - k * 0.4 }); }
      for (const side of [1, -1]) pile.blob(inHead([side * R * 0.16, -R * 0.62 - hs * 0.3, R * 1.0]), [R * 0.14, hs * 0.5, R * 0.2], [[id.jaw, 1]], { fur: 0, stuff: STUFF.pink, much: 1 }, { turn: tilt });
    }
    if (look.horns === "antlers") {
      const main = (k) => [hx2 + sin(k * 1.7) * hs * 0.55, hy + k * hs * 0.95 - (1 - cos(k * 1.2)) * hs * 0.1, hz - sin(k * 2.4) * hs * 0.3 + k * k * hs * 0.24];
      horn(curve(20, (k) => inHead(main(k))), (k) => R * 0.15 * (1 - k * 0.75));
      for (const [from2, up2, out2, front2, size2] of [[0.12, 0.35, 0.05, 0.95, 0.42], [0.42, 0.7, -0.1, 0.7, 0.4], [0.64, 0.95, -0.35, 0.25, 0.36], [0.82, 0.95, -0.5, -0.1, 0.24]]) horn(curve(8, (k) => inHead(add(main(from2), unit([out2, up2 + k * 0.5, front2 - k * 0.3]), k * hs * size2))), (k) => R * 0.11 * (1 - k) + 0.001);
    }
  }
  // ---- whiskers
  if (s.whisker > 0.01 && !beak) for (const side of [1, -1]) for (let i = 0; i < 5; i += 1) {
    const k = i / 4, root = inHead([side * tipR * 0.75 * sw, snoutEnd[1] + tipR * (0.25 - k * 0.5), snoutEnd[2] - tipR * (0.5 + (i % 2) * 0.35)]), way2 = unit(tip([side, 0.42 - k * 0.7, -0.1 - (i % 2) * 0.16], tilt));
    pile.tube(Array.from({ length: 7 }, (_, n) => { const q = n / 6; return add(add(root, way2, q * s.whisker * (0.8 + 0.2 * (i % 3))), [0, -1, 0], q * q * s.whisker * 0.16); }), (q) => (0.0004 + R * 0.006) * (1 - q * 0.85), () => ({ fur: 0, stuff: STUFF.tooth, much: 1 }), { bones: () => headBones, around: 3 });
  }
  if (s.tusk > 0.004) horn(curve(16, (k) => inHead([tipR * 0.8 * sw + sin(k * 1.2) * s.tusk * 0.16, snoutEnd[1] - tipR * 0.4 - sin(k * 1.7) * s.tusk * 0.32 + k * k * s.tusk * 0.3, snoutEnd[2] - tipR * 1.6 + k * s.tusk * 0.8])), (k) => tipR * 0.3 * (1 - k * 0.8), headBones, "tooth");
  if (s.teeth > 0.02 && !beak) {
    const many = Math.round(clamp(s.snout / (tipR * 0.42), 3, 14)), bite = tipR * 0.5 * s.teeth;
    for (let i = 0; i < many; i += 1) {
      const k = i / (many - 1), z = lerp(R * 1.15, snoutEnd[2] - tipR * 0.35, k), w = lerp(R * 0.42, tipR * 0.72, k) * sw * (1 - ease(k, 0.86, 1) * 0.45), y = lerp(-R * 0.36, snoutEnd[1] - tipR * 0.46, k), big = bite * (0.7 + 0.5 * abs(sin(i * 2.4)));
      horn(curve(5, (q) => inHead([w, y - q * big, z])), (q) => bite * 0.24 * (1 - q) + 0.0004, headBones, "tooth", 7);
      horn(curve(5, (q) => inHead([w * 0.9, y - tipR * 0.42 + q * big * 0.9, z - tipR * 0.25])), (q) => bite * 0.22 * (1 - q) + 0.0004, jawBones, "tooth", 7);
    }
  }
  if (look.mane === "horse" || look.mane === "mohawk") {
    const crest = [], rows = 26, stand = look.mane === "mohawk";
    for (let i = 0; i <= rows; i += 1) { const k = i / rows, onNeck = clamp((k - 0.12) / 0.8, 0, 1), base = k < 0.12 ? inHead([0, topAt(0, R * (0.75 - k * 5)) - R * 0.12, R * (0.75 - k * 5)]) : add(onNeck < 0.5 ? mix(at.head, at.neck_02, onNeck * 2) : mix(at.neck_02, on(0.82, 0.3), onNeck * 2 - 1), p.neckUp, lerp(s.neckThick * 0.86, onNeck > 0.9 ? 0 : s.neckThick * 1.1, min(1, onNeck * 1.5))); crest.push(base); }
    for (let turn = 0; turn < 3; turn += 1) for (let i = 1; i < rows; i += 1) crest[i] = mix(crest[i], mix(crest[i - 1], crest[i + 1], 0.5), 0.6);
    pile.tube(crest, (k) => s.neckThick * 0.4 * sin(PI * clamp(k * 0.9 + 0.08, 0, 1)) ** 0.5, (k, a) => ({ fur: stand ? 1.2 : 1.9, hair: 1, flow: stand ? [0, 1, -0.4] : [1, -1.1, -0.2], loose: 0.4 }), { bones: (k) => { const g = clamp((k - 0.12) / 0.8, 0, 1); return k < 0.14 ? headBones : [[id.head, 1 - ease(g, 0, 0.3)], [id.neck_02, ease(g, 0, 0.3) * (1 - ease(g, 0.4, 0.7))], [id.neck_01, ease(g, 0.4, 0.7) * (1 - ease(g, 0.8, 1))], [id.spine_03, ease(g, 0.8, 1)]]; }, around: 12, sx: 0.5 });
  }
  if (s.spikes > 0.004) {
    const many = 15, topOf = (x, z, y) => { let high = y; for (let n = 0; n < 60 && field(0, high, z) < 0; n += 1) high += D * 0.02; return high; };
    for (let i = 0; i < many; i += 1) {
      const k = i / (many - 1), onBack = k < 0.62, base = onBack ? on(0.96 - k * 1.45, 0.2) : mix(p.tail[0], p.tail[Math.round(((k - 0.62) / 0.38) * 14)], 1), y = onBack ? topOf(0, base[2], base[1]) : base[1] + s.tailThick * 0.7, size2 = s.spikes * (0.45 + 0.55 * sin(PI * clamp(k * 1.05, 0, 1))), bones = onBack ? bonesAt(0, y, base[2], "torso") : [[id[`tail_0${1 + min(4, Math.floor(((k - 0.62) / 0.38) * 3.5))}`], 1]];
      pile.tube(curve(6, (q) => [0, y - size2 * 0.18 + q * size2, base[2] - q * size2 * 0.35]), (q) => size2 * 0.42 * (1 - q) ** 0.8 + 0.0005, () => ({ fur: 0, stuff: STUFF.horn, much: 1 }), { bones: () => bones, sx: 0.28, around: 12 });
    }
  }

  // ---- what hats, glasses, scarves and the game itself need to know
  const measured = (x, z) => topAt(x, z);
  let wideAt = R * 0.4;
  while (wideAt < R * 2 && field(...inHead([wideAt, R * 0.62, R * 0.45])) < 0) wideAt += R * 0.03;
  const collar = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * PI * 2, dir = add(times([1, 0, 0], sin(a)), p.neckUp, -cos(a)), centre = mix(at.neck_01, at.head, 0.5);
    let d = s.neckThick * 0.2;
    while (d < s.neckThick * 3 && field(abs(centre[0] + dir[0] * d), centre[1] + dir[1] * d, centre[2] + dir[2] * d) < 0) d += s.neckThick * 0.05;
    return sub(add(centre, dir, d), at.neck_01);
  });
  const face = { tilt, apart: eyeAt[0], eyes: eyeAt[1], eyeFront: eyeAt[2] + er * 0.9, front: R + s.snout * 0.35, back: -R * 0.4, top: measured(0, R * 0.4), brow: R * 0.72, chin: snoutEnd[1] - tipR, wide: wideAt, deep: R * 0.98, middle: R * 0.42, ears: R * 0.2, collar, eye: { at: eyeAt, r: er, gaze: look2, out: gaze }, nose: snoutEnd };
  const tall = max(at.head[1] + R * 1.25, on(0.8, 0.5)[1]);
  const limbs = { D, W, L, t, R, neck: s.neckThick, snout: s.snout, tipR };
  return { ...pile.finish(), joints: Float32Array.from(BONES.flatMap((name) => at[name] ?? [0, 0, 0])), face, tall, limbs, frontToe, ballToe: at.ball_l, box: { front: snoutEnd[2] + at.head[2], back: min(...p.tail.map(([, , z]) => z)) } };
};

if (typeof WorkerGlobalScope !== "undefined" && globalThis instanceof WorkerGlobalScope) {
  addEventListener("message", ({ data: { ticket, look, fine } }) => {
    try {
      const made = sculpt(look, fine);
      postMessage({ ticket, made }, [made.place, made.normal, made.bone, made.weight, made.zone, made.stuff, made.flow, made.index, made.furry, made.joints].map(({ buffer }) => buffer));
    } catch (problem) { postMessage({ ticket, problem: String(problem?.stack ?? problem) }); }
  });
}
