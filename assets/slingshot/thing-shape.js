// Turns an object into a body: every point it's made of, squeezed into shape, and the places where a face, arms and legs go.
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3;
const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const { abs, cos, hypot, max, min, sin, sqrt } = Math;

// ---- reading an object
// Long flat faces can't bend, so they are cut into smaller ones.
const finer = (part, longest, most) => {
  const { place, normal, uv, colour } = part, limit = longest * longest;
  let { index } = part;
  const far = (a, b) => (place[a * 3] - place[b * 3]) ** 2 + (place[a * 3 + 1] - place[b * 3 + 1]) ** 2 + (place[a * 3 + 2] - place[b * 3 + 2]) ** 2 > limit;
  for (let go = 0; go < 7 && index.length / 3 < most; go += 1) {
    const halves = new Map(), next = [];
    const half = (a, b) => {
      const key = a < b ? a * 4194304 + b : b * 4194304 + a;
      let at = halves.get(key);
      if (at !== undefined) return at;
      at = place.length / 3;
      halves.set(key, at);
      const n = [0, 1, 2].map((k) => normal[a * 3 + k] + normal[b * 3 + k]), long = hypot(...n) || 1;
      for (let k = 0; k < 3; k += 1) { place.push((place[a * 3 + k] + place[b * 3 + k]) / 2); normal.push(n[k] / long); }
      for (let k = 0; k < 2; k += 1) uv.push((uv[a * 2 + k] + uv[b * 2 + k]) / 2);
      if (colour) for (let k = 0; k < 3; k += 1) colour.push((colour[a * 3 + k] + colour[b * 3 + k]) / 2);
      return at;
    };
    let cut = false;
    for (let i = 0; i < index.length; i += 3) {
      let a = index[i], b = index[i + 1], c = index[i + 2], ab = far(a, b), bc = far(b, c), ca = far(c, a);
      const many = ab + bc + ca;
      if (!many) { next.push(a, b, c); continue; }
      cut = true;
      if (many === 3) { const p = half(a, b), q = half(b, c), r = half(c, a); next.push(a, p, r, p, b, q, r, q, c, p, q, r); continue; }
      while (many === 1 ? !ab : ca) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; }
      const p = half(a, b);
      if (many === 1) next.push(a, p, c, p, b, c); else { const q = half(b, c); next.push(p, b, q, a, p, q, a, q, c); }
    }
    index = next;
    if (!cut) break;
  }
  part.index = index;
};

// One list of points for each material, standing on the floor, facing forwards and as tall as it should be.
export const gather = (root, { high = 0, wide = 1, asItIs = false, only, turn = 0, tip = 0, lean = 0, most = 150000 } = {}) => {
  root.updateMatrixWorld(true);
  const lists = new Map(), whole = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(degToRad(tip), degToRad(turn), degToRad(lean), "YXZ")), full = new THREE.Matrix4(), turned = new THREE.Matrix3(), a = new V(), b = new V(), n = new V(), box = new THREE.Box3();
  let many = 0;
  root.traverse((node) => {
    if (!node.isMesh || node.visible === false || !node.geometry.attributes.position) return;
    const { index, attributes: { position, normal, uv, color }, groups } = node.geometry, materials = [node.material].flat(), all = index?.count ?? position.count;
    if (only && !only(new THREE.Box3().setFromObject(node).getCenter(a).x)) return;
    if (!normal) node.geometry.computeVertexNormals();
    const normals = node.geometry.attributes.normal;
    full.multiplyMatrices(whole, node.matrixWorld);
    turned.getNormalMatrix(full);
    const inside = full.determinant() < 0;
    for (const { start, count, materialIndex } of materials.length > 1 && groups.length ? groups : [{ start: 0, count: all, materialIndex: 0 }]) {
      const material = materials[materialIndex] ?? materials[0];
      if (!lists.has(material)) lists.set(material, { material, place: [], normal: [], uv: [], colour: material.vertexColors ? [] : null, index: [] });
      const to = lists.get(material), known = new Map(), end = min(all, start + count);
      const point = (i) => {
        let at = known.get(i);
        if (at !== undefined) return at;
        at = to.place.length / 3;
        known.set(i, at);
        node.getVertexPosition(i, a);
        n.fromBufferAttribute(normals, i);
        // Something with bones is read in the pose it's in.
        if (node.isSkinnedMesh) { b.fromBufferAttribute(position, i).addScaledVector(n, 0.001); node.applyBoneTransform(i, b); n.copy(b).sub(a); }
        a.applyMatrix4(full);
        n.applyMatrix3(turned).normalize();
        box.expandByPoint(a);
        to.place.push(a.x, a.y, a.z);
        to.normal.push(n.x || 0, n.y || 0, n.z || 0);
        to.uv.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        to.colour?.push(...(color ? [color.getX(i), color.getY(i), color.getZ(i)] : [1, 1, 1]));
        return at;
      };
      for (let i = start; i + 2 < end; i += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => point(index ? index.getX(i + k) : i + k));
        if (inside) to.index.push(p, r, q); else to.index.push(p, q, r);
      }
      many += count / 3;
      if (many > most) throw new Error("too big");
    }
  });
  const size = box.getSize(new V()), middle = box.getCenter(new V());
  if (!(max(size.x, size.y, size.z) > 0)) throw new Error("empty");
  const k = high ? high / size.y : asItIs ? 1 : 1.05 / max(size.x, size.y, size.z), parts = [...lists.values()].filter(({ index }) => index.length), body = { W: size.x * k * wide, H: size.y * k, D: size.z * k * wide };
  for (const part of parts) {
    const { place } = part;
    for (let i = 0; i < place.length; i += 3) { place[i] = (place[i] - middle.x) * k * wide; place[i + 1] = (place[i + 1] - box.min.y) * k; place[i + 2] = (place[i + 2] - middle.z) * k * wide; }
    finer(part, max(body.W, body.H, body.D) * 0.085, 42000 / parts.length);
    for (const key of ["place", "normal", "uv", "colour"]) if (part[key]) part[key] = new Float32Array(part[key]);
    part.index = part.place.length / 3 > 65535 ? new Uint32Array(part.index) : new Uint16Array(part.index);
  }
  return { ...body, parts };
};

// ---- shaping it
export const PLAIN = { wide: 1, tall: 1, deep: 1, taper: 0, bulge: 0, square: 0, twist: 0, lean: 0, melt: 0, lumps: 0 };
const mould = (look, { W, H, D }) => {
  const { taper, bulge, square, twist, lean, melt, lumps } = look, w = (W * look.wide) / 2, h = H * look.tall, d = (D * look.deep) / 2, rough = lumps * 0.075 * sqrt(w * h), f = 7.5 / sqrt(w * h * 2);
  return (x, y, z, out) => {
    let px = x / (W / 2 || 1), py = y / (H / 2) - 1, pz = z / (D / 2 || 1);
    // Boxy one way, round the other.
    if (square) { const far = max(abs(px), abs(py), abs(pz)), long = hypot(px, py, pz); if (far > 1e-4) { const k = square > 0 ? lerp(1, min(1.74, long / far), square) : lerp(1, far / long, -square); px *= k; py *= k; pz *= k; } }
    const t = clamp((py + 1) / 2, 0, 1), k = (1 + taper * (t - 0.5) * 1.35) * (1 + bulge * (0.62 * sin(Math.PI * t) - 0.17)) * (1 + melt * 1.25 * (1 - t) ** 3), a = twist * 2.6 * (t - 0.5), s = sin(a), c = cos(a), qx = px * w * k, qz = pz * d * k;
    x = qx * c + qz * s + lean * h * 0.42 * t * t;
    y = ((py + 1) / 2) * h * (1 - melt * 0.28 * (1 - 0.5 * t));
    z = qz * c - qx * s;
    if (rough) { const ox = sin(f * y + 1) * cos(f * z * 1.1), oy = sin(f * z + 2) * cos(f * x * 0.9) * min(1, t * 4), oz = sin(f * x + 3) * cos(f * y * 1.2); x += ox * rough; y += oy * rough; z += oz * rough; }
    out[0] = x; out[1] = y; out[2] = z;
  };
};
// Every point where it ends up, and which way the surface faces there.
export const shapeUp = (source, look) => {
  const same = Object.entries(PLAIN).every(([key, usual]) => look[key] === usual), to = mould(look, source), p = [0, 0, 0], q = [0, 0, 0], r = [0, 0, 0], e = 0.004, low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  const parts = source.parts.map((part) => {
    if (same) { for (let i = 0; i < part.place.length; i += 1) { const k = i % 3; if (part.place[i] < low[k]) low[k] = part.place[i]; if (part.place[i] > high[k]) high[k] = part.place[i]; } return { place: part.place, normal: part.normal, index: part.index }; }
    const { place: from, normal: way } = part, place = new Float32Array(from.length), normal = new Float32Array(from.length);
    for (let i = 0; i < from.length; i += 3) {
      const x = from[i], y = from[i + 1], z = from[i + 2], nx = way[i], ny = way[i + 1], nz = way[i + 2];
      to(x, y, z, p);
      // Two steps along the surface say how it's tilted now.
      let ax, ay, az;
      if (abs(nx) < 0.8) { ax = 0; ay = nz; az = -ny; } else { ax = -nz; ay = 0; az = nx; }
      const long = hypot(ax, ay, az) || 1;
      ax /= long; ay /= long; az /= long;
      const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
      to(x + ax * e, y + ay * e, z + az * e, q);
      to(x + bx * e, y + by * e, z + bz * e, r);
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2], mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx, size = hypot(mx, my, mz) || 1;
      for (let k = 0; k < 3; k += 1) { place[i + k] = p[k]; if (p[k] < low[k]) low[k] = p[k]; if (p[k] > high[k]) high[k] = p[k]; }
      normal[i] = mx / size; normal[i + 1] = my / size; normal[i + 2] = mz / size;
    }
    return { place, normal, index: part.index };
  });
  return { parts, low, high };
};

// ---- looking at it from one side
const CELLS = 56;
// How far out the surface is. a runs across the picture, b up it, and c comes out of it.
const lookFrom = ({ parts, low, high }, [a, b, c], sign) => {
  const n = CELLS, far = new Float32Array(n * n).fill(-1e9), sx = (n - 1) / (high[a] - low[a] || 1), sy = (n - 1) / (high[b] - low[b] || 1);
  const mark = (x, y, deep) => { const i = clamp(Math.round(y), 0, n - 1) * n + clamp(Math.round(x), 0, n - 1); if (deep > far[i]) far[i] = deep; };
  for (const { place: p, index } of parts) for (let i = 0; i < index.length; i += 3) {
    const i0 = index[i] * 3, i1 = index[i + 1] * 3, i2 = index[i + 2] * 3, x0 = (p[i0 + a] - low[a]) * sx, y0 = (p[i0 + b] - low[b]) * sy, z0 = p[i0 + c] * sign, x1 = (p[i1 + a] - low[a]) * sx, y1 = (p[i1 + b] - low[b]) * sy, z1 = p[i1 + c] * sign, x2 = (p[i2 + a] - low[a]) * sx, y2 = (p[i2 + b] - low[b]) * sy, z2 = p[i2 + c] * sign;
    mark(x0, y0, z0); mark(x1, y1, z1); mark(x2, y2, z2);
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (abs(area) < 1e-6) continue;
    for (let y = max(0, Math.ceil(min(y0, y1, y2))); y <= min(n - 1, max(y0, y1, y2)); y += 1) for (let x = max(0, Math.ceil(min(x0, x1, x2))); x <= min(n - 1, max(x0, x1, x2)); x += 1) {
      const v = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area, w = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area;
      if (v < -0.01 || w < -0.01 || v + w > 1.01) continue;
      const deep = z0 + (z1 - z0) * v + (z2 - z0) * w;
      if (deep > far[y * n + x]) far[y * n + x] = deep;
    }
  }
  const seen = Uint8Array.from(far, (deep) => (deep > -1e8 ? 1 : 0)), full = Uint8Array.from(seen);
  // Where nothing is, the edges are carried on.
  for (let left = 1, go = 0; left && go < n * 2; go += 1) {
    left = 0;
    const was = Uint8Array.from(full);
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
      const i = y * n + x;
      if (was[i]) continue;
      let sum = 0, many = 0;
      if (x > 0 && was[i - 1]) { sum += far[i - 1]; many += 1; }
      if (x < n - 1 && was[i + 1]) { sum += far[i + 1]; many += 1; }
      if (y > 0 && was[i - n]) { sum += far[i - n]; many += 1; }
      if (y < n - 1 && was[i + n]) { sum += far[i + n]; many += 1; }
      if (many) { far[i] = sum / many; full[i] = 1; } else left += 1;
    }
  }
  const cell = (u, v) => [clamp((u - low[a]) * sx, 0, n - 1), clamp((v - low[b]) * sy, 0, n - 1)];
  return {
    n, sx, sy, far, seen, u: (x) => low[a] + x / sx, v: (y) => low[b] + y / sy,
    at(u, v) { const [x, y] = cell(u, v), i = min(n - 2, Math.floor(x)), j = min(n - 2, Math.floor(y)), s = x - i, t = y - j; return sign * lerp(lerp(far[j * n + i], far[j * n + i + 1], s), lerp(far[(j + 1) * n + i], far[(j + 1) * n + i + 1], s), t); },
    on(u, v) { const [x, y] = cell(u, v); return Boolean(seen[Math.round(y) * n + Math.round(x)]); },
    // The part that sticks out most, round a spot.
    most(u, v, r) { const [x, y] = cell(u, v), i = r * sx, j = r * sy; let best = -1e9; for (let row = max(0, Math.round(y - j)); row <= min(n - 1, Math.round(y + j)); row += 1) for (let col = max(0, Math.round(x - i)); col <= min(n - 1, Math.round(x + i)); col += 1) if (((col - x) / (i || 1)) ** 2 + ((row - y) / (j || 1)) ** 2 <= 1.1) best = max(best, far[row * n + col]); return best < -1e8 ? this.at(u, v) : sign * best; },
  };
};
export const views = (shaped) => {
  const front = lookFrom(shaped, [0, 1, 2], 1), back = lookFrom(shaped, [0, 1, 2], -1), top = lookFrom(shaped, [0, 2, 1], 1), under = lookFrom(shaped, [0, 2, 1], -1), { n, seen } = front;
  // How far it goes to the left and right, at every height.
  const sides = Array.from({ length: n }, (_, y) => { let left = -1, right = -1; for (let x = 0; x < n; x += 1) if (seen[y * n + x]) { if (left < 0) left = x; right = x; } return left < 0 ? null : [front.u(left), front.u(right)]; });
  const sideAt = (y) => { const row = clamp(Math.round((y - shaped.low[1]) * front.sy), 0, n - 1); for (let k = 0; k < n; k += 1) for (const other of [row - k, row + k]) if (sides[other]) return sides[other]; return [shaped.low[0], shaped.high[0]]; };
  return { front, back, top, under, sideAt };
};
// Where the surface is, seen from the front, and which way it faces round there.
export const faceSpot = ({ front }, x, y, r) => {
  const step = r * 1.15, middle = front.at(x, y), z = lerp(middle, front.most(x, y, r * 0.8), 0.72), slope = (a, b, far) => clamp((a - b) / far, -1.1, 1.1);
  const out = new V(-slope(front.at(x + step, y), front.at(x - step, y), step * 2), -slope(front.at(x, y + step), front.at(x, y - step), step * 2), 1).normalize();
  return { at: new V(x, y, z), out };
};

// How far out it goes all the way round, at one height. 0 is the front.
export const ringAt = ({ parts }, y, steps = 64) => {
  const ring = new Float32Array(steps);
  for (const { place: p, index } of parts) for (let i = 0; i < index.length; i += 3) {
    const cuts = [];
    for (let k = 0; k < 3; k += 1) { const a = index[i + k] * 3, b = index[i + ((k + 1) % 3)] * 3, ya = p[a + 1] - y, yb = p[b + 1] - y; if (ya * yb < 0) { const t = ya / (ya - yb); cuts.push([lerp(p[a], p[b], t), lerp(p[a + 2], p[b + 2], t)]); } }
    if (cuts.length < 2) continue;
    for (let k = 0; k <= 6; k += 1) { const x = lerp(cuts[0][0], cuts[1][0], k / 6), z = lerp(cuts[0][1], cuts[1][1], k / 6), at = ((Math.round((Math.atan2(x, z) / (Math.PI * 2)) * steps) % steps) + steps) % steps; ring[at] = max(ring[at], hypot(x, z)); }
  }
  // Something round the neck lies on the outermost parts and hangs across the gaps.
  const dots = Array.from(ring, (r, i) => [sin((i / steps) * Math.PI * 2) * r, cos((i / steps) * Math.PI * 2) * r]).filter(([x, z]) => x || z);
  if (dots.length < 3) return Array.from({ length: steps }, () => 0.1);
  return Array.from({ length: steps }, (_, i) => { const s = sin((i / steps) * Math.PI * 2), c = cos((i / steps) * Math.PI * 2); let best = 1e9; for (let k = -15; k <= 15; k += 1) { const a = (i / steps) * Math.PI * 2 + k * 0.09, ax = sin(a), az = cos(a), reach = max(...dots.map(([x, z]) => x * ax + z * az)); best = min(best, reach / max(0.12, s * ax + c * az)); } return best; });
};

// ---- where everything goes
export const HEIGHTS = [["pelvis", 0.1], ["spine_01", 0.24], ["spine_02", 0.38], ["spine_03", 0.54], ["neck_01", 0.68], ["neck_02", 0.8], ["head", 0.9]];
// Which two parts of the back a height belongs to, and how much to the upper one.
export const shareAt = (t) => { for (let i = HEIGHTS.length - 1; i > 0; i -= 1) { const at = HEIGHTS[i][1], half = min(at - HEIGHTS[i - 1][1], (HEIGHTS[i + 1]?.[1] ?? 1.2) - at) / 2; if (t > at - half) return [i - 1, smoothstep(t, at - half, at + half)]; } return [0, 0]; };

export const layOut = (look, shaped, seen) => {
  const { low, high } = shaped, W = high[0] - low[0], H = high[1], D = high[2] - low[2], S = clamp(sqrt(W * H), min(W, H) * 0.85, min(W, H) * 1.6), size = clamp(S, 0.3, 1.2) ** 0.6;
  const walks = look.legs > 0.02, reaches = look.arms > 0.02, up = walks ? 0.05 + look.legs * 0.9 : clamp(H * 0.4, 0.16, 0.5);
  const legThick = lerp(0.014, 0.095, look.legThick) * size, armThick = lerp(0.01, 0.075, look.armThick) * size, foot = lerp(0.1, 0.44, look.footSize) * size, hand = lerp(0.028, 0.12, look.handSize) * size;
  const at = { Root: [0, 0, 0] };
  for (const [name, t] of HEIGHTS) at[name] = [0, up + t * H, 0];
  for (const name of ["jaw", "ear_l", "ear_r", "trunk_01", "trunk_02", "trunk_03", "trunk_04"]) at[name] = at.head;
  for (let i = 1; i < 6; i += 1) at[`tail_0${i}`] = at.pelvis;

  // Legs start under it, wherever there is something to hold on to.
  const { under } = seen;
  const spread = (high) => { let far = 0; for (let x = 0; x < under.n; x += 1) for (let z = Math.floor(under.n * 0.32); z < under.n * 0.68; z += 1) if (under.seen[z * under.n + x] && -under.far[z * under.n + x] < H * high) far = max(far, abs(under.u(x))); return far; };
  let reach = spread(0.13);
  if (reach < legThick * 1.4) reach = spread(0.28) || W * 0.3;
  const hx = clamp(lerp(legThick * 1.15, max(legThick * 1.2, reach * 0.92), look.legApart), foot * 0.2, W), hipY = up + clamp(max(under.on(hx, 0) ? under.at(hx, 0) : 0, under.on(-hx, 0) ? under.at(-hx, 0) : 0), 0, H * 0.55) + legThick * 0.6, ankle = foot * 0.3;
  const mirrored = (name, [x, y, z]) => { at[`${name}_l`] = [x, y, z]; at[`${name}_r`] = [-x, y, z]; };
  mirrored("thigh", [hx, hipY, 0]);
  mirrored("calf", [hx * 1.02, lerp(ankle, hipY, 0.5), (hipY - ankle) * 0.05 + 0.004]);
  mirrored("foot", [hx * 1.04, ankle, -foot * 0.1]);
  mirrored("ball", [hx * 1.05, foot * 0.05, foot * 0.33]);

  // Arms start at the sides, half way between front and back.
  const y = look.armHigh * H, long = (0.1 + look.arms * 0.95) * size ** 0.5, [left, right] = seen.sideAt(y);
  for (const [s, side, x] of [["l", 1, right], ["r", -1, left]]) {
    const edge = x * 0.94, z = (seen.front.at(edge, y) + seen.back.at(edge, y)) / 2, one = [x - side * armThick * 0.7, up + y, clamp(z, -D * 0.3, D * 0.3)], two = [one[0] + side * long * 0.24, one[1] - long * 0.435, one[2] + long * 0.02];
    Object.assign(at, { [`upperarm_${s}`]: one, [`lowerarm_${s}`]: two, [`hand_${s}`]: [two[0] + side * long * 0.1, two[1] - long * 0.475, two[2] + long * 0.085] });
  }
  return { at, up, W, H, D, S, walks, reaches, hipY, legThick, armThick, foot, hand, ankle, long };
};
