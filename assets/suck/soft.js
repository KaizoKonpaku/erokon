// Big squishy things. Each one is a block of points joined to their neighbours,
// with a tough skin, soft fat under it and a firmer middle, worked out 240 times a second.
import * as THREE from "./lib/three.js";

const STEP = 1 / 240;
const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
const egg = (x, y, z, cx, cy, cz, rx, ry = rx, rz = rx) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const near = Math.hypot(px, py, pz), steep = Math.hypot(px / rx, py / ry, pz / rz);
  return steep ? (near * (near - 1)) / steep : -Math.min(rx, ry, rz);
};
const box = (x, y, z, cy, half, round) => {
  const qx = Math.abs(x) - half + round, qy = Math.abs(y - cy) - half + round, qz = Math.abs(z) - half + round;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
};

// How far a spot is from the outside of each shape, for a shape one metre big.
export const SHAPES = {
  blob: (x, y, z) => egg(x, y, z, 0, 0.4, 0, 0.5, 0.4, 0.5),
  cube: (x, y, z) => box(x, y, z, 0.42, 0.42, 0.12),
  donut: (x, y, z) => Math.hypot(Math.hypot(x, z) - 0.33, y - 0.17) - 0.17,
  bear: (x, y, z) => {
    const side = Math.abs(x);
    let d = egg(x, y, z, 0, 0.36, 0, 0.25, 0.29, 0.21);
    d = blend(d, egg(x, y, z, 0, 0.76, 0.02, 0.2, 0.185, 0.18), 0.09);
    d = blend(d, egg(side, y, z, 0.145, 0.93, 0, 0.075, 0.075, 0.05), 0.04);
    d = blend(d, egg(side, y, z, 0.22, 0.46, 0.13, 0.085, 0.085, 0.15), 0.06);
    d = blend(d, egg(side, y, z, 0.16, 0.11, 0.17, 0.11, 0.11, 0.18), 0.06);
    return blend(d, egg(x, y, z, 0, 0.715, 0.18, 0.085, 0.065, 0.06), 0.04);
  },
};

// Turns a shape into a smooth skin: one point in every small cube the outside passes through.
const skinOf = (shape, cell) => {
  const low = [-0.62, -0.08, -0.62], n = Math.ceil(1.24 / cell) + 1, tall = Math.ceil(1.2 / cell) + 1;
  const at = (i, j, k) => (k * tall + j) * n + i;
  const field = new Float32Array(n * n * tall);
  for (let k = 0; k < n; k += 1) for (let j = 0; j < tall; j += 1) for (let i = 0; i < n; i += 1) field[at(i, j, k)] = shape(low[0] + i * cell, low[1] + j * cell, low[2] + k * cell);
  const spot = new Map(), places = [], index = [];
  for (let k = 0; k < n - 1; k += 1) for (let j = 0; j < tall - 1; j += 1) for (let i = 0; i < n - 1; i += 1) {
    let x = 0, y = 0, z = 0, count = 0;
    for (let c = 0; c < 8; c += 1) for (const step of [1, 2, 4]) {
      if (c & step) continue;
      const d = c | step, a = field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))], b = field[at(i + (d & 1), j + ((d >> 1) & 1), k + (d >> 2))];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      x += (c & 1) + (step === 1 ? t : 0); y += ((c >> 1) & 1) + (step === 2 ? t : 0); z += (c >> 2) + (step === 4 ? t : 0);
      count += 1;
    }
    if (!count) continue;
    spot.set(at(i, j, k), places.length / 3);
    places.push(low[0] + (i + x / count) * cell, low[1] + (j + y / count) * cell, low[2] + (k + z / count) * cell);
  }
  const quad = (a, b, c, d, flip) => index.push(...(flip ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
  for (let k = 1; k < n - 1; k += 1) for (let j = 1; j < tall - 1; j += 1) for (let i = 1; i < n - 1; i += 1) {
    const inside = field[at(i, j, k)] < 0, get = (a, b, c) => spot.get(at(i - a, j - b, k - c));
    if (inside !== field[at(i + 1, j, k)] < 0) quad(get(0, 1, 1), get(0, 0, 1), get(0, 1, 0), get(0, 0, 0), !inside);
    if (inside !== field[at(i, j + 1, k)] < 0) quad(get(1, 0, 1), get(1, 0, 0), get(0, 0, 1), get(0, 0, 0), !inside);
    if (inside !== field[at(i, j, k + 1)] < 0) quad(get(1, 1, 0), get(0, 1, 0), get(1, 0, 0), get(0, 0, 0), !inside);
  }
  return { places: new Float32Array(places), index };
};

export class Soft {
  constructor({ shape = "blob", size = 4, colour = "#e0457b", softness = 0.6, wobble = 0.7, detail = 11, at = [0, 5, 0], ground }) {
    Object.assign(this, { shape, size, colour, softness, wobble, ground, spare: 0, gravity: -9.81, asleep: false, quiet: 0 });
    const inside = SHAPES[shape], h = 1 / detail, skin = skinOf(inside, h * 0.42);
    const nodes = new Map(), grid = [];
    const node = (i, j, k) => {
      const key = `${i} ${j} ${k}`;
      if (!nodes.has(key)) { nodes.set(key, grid.length); grid.push([i, j, k]); }
      return nodes.get(key);
    };
    const cells = new Map();
    const cell = (i, j, k) => {
      const key = `${i} ${j} ${k}`;
      if (!cells.has(key)) cells.set(key, [0, 1, 2, 3, 4, 5, 6, 7].map((c) => node(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))));
      return cells.get(key);
    };
    const reach = Math.ceil(0.62 * detail), top = Math.ceil(1.12 * detail);
    for (let i = -reach; i < reach; i += 1) for (let j = -1; j < top; j += 1) for (let k = -reach; k < reach; k += 1) if (inside((i + 0.5) * h, (j + 0.5) * h, (k + 0.5) * h) < 0) cell(i, j, k);

    // Every point of the skin rides in one cell.
    const many = skin.places.length / 3;
    this.ride = new Uint32Array(many * 8);
    this.share = new Float32Array(many * 8);
    for (let n = 0; n < many; n += 1) {
      const p = [0, 1, 2].map((k) => skin.places[n * 3 + k] / h), base = p.map(Math.floor), part = p.map((v, k) => v - base[k]);
      cell(...base).forEach((corner, c) => {
        this.ride[n * 8 + c] = corner;
        this.share[n * 8 + c] = (c & 1 ? part[0] : 1 - part[0]) * (c & 2 ? part[1] : 1 - part[1]) * (c & 4 ? part[2] : 1 - part[2]);
      });
    }
    const count = (this.count = grid.length);
    this.rest = new Float32Array(count * 3);
    grid.forEach((g, n) => g.forEach((v, k) => { this.rest[n * 3 + k] = v * h * size; }));
    this.now = new Float32Array(count * 3);
    this.before = new Float32Array(count * 3);
    this.speed = new Float32Array(count * 3);
    this.weight = (size * h) ** 3 * 160;

    const seen = new Set(), edges = [];
    for (const corners of cells.values()) for (let a = 0; a < 8; a += 1) for (let b = a + 1; b < 8; b += 1) {
      const p = Math.min(corners[a], corners[b]), q = Math.max(corners[a], corners[b]), key = p * count + q;
      if (!seen.has(key)) { seen.add(key); edges.push([p, q]); }
    }
    for (let i = edges.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [edges[i], edges[j]] = [edges[j], edges[i]]; }
    this.edges = Uint32Array.from(edges.flat());
    this.long = Float32Array.from(edges, ([a, b]) => Math.hypot(...[0, 1, 2].map((k) => this.rest[a * 3 + k] - this.rest[b * 3 + k])));
    this.layer = Uint8Array.from(edges, ([a, b]) => {
      const mid = [0, 1, 2].map((k) => (grid[a][k] + grid[b][k]) * 0.5 * h), deep = -inside(...mid);
      return deep < h * 0.6 ? 0 : deep < 0.2 ? 1 : 2;
    });
    this.give = new Float32Array(edges.length);
    this.feel(softness, wobble);

    this.touch = [];
    const each = Math.max(1, Math.round(many / 700));
    for (let n = 0; n < many; n += each) this.touch.push(n);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(many * 3), 3));
    geometry.setIndex(skin.index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: colour, emissive: colour, emissiveIntensity: 0.07, transparent: true, opacity: 0.9 }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.userData.soft = this;
    this.centre = new THREE.Vector3(...at);
    this.put(at);
  }

  // Skin barely stretches, fat gives a lot, the middle is in between.
  feel(softness = this.softness, wobble = this.wobble) {
    Object.assign(this, { softness, wobble });
    this.wake();
    const loose = 10 ** (-6.5 + softness * 2.7) * (4 / this.size);
    const layers = [loose * 0.35, loose * 3, loose * 0.8];
    for (let e = 0; e < this.give.length; e += 1) this.give[e] = layers[this.layer[e]] / (STEP * STEP);
    this.calm = 1 - (1 - wobble) * 0.02 - 0.0008;
  }

  put([x, y, z]) {
    this.wake();
    for (let n = 0; n < this.count; n += 1) { this.now[n * 3] = this.rest[n * 3] + x; this.now[n * 3 + 1] = this.rest[n * 3 + 1] + y; this.now[n * 3 + 2] = this.rest[n * 3 + 2] + z; }
    this.before.set(this.now);
    this.speed.fill(0);
    this.draw();
  }

  // solids: { a, b, r, push } for round ones, { at, turn, half, push } for boxes. push collects the shove they get back.
  update(delta, solids = []) {
    this.spare = Math.min(this.spare + delta, STEP * 12);
    while (this.spare >= STEP) { this.step(solids); this.spare -= STEP; }
    this.draw();
    // Once it has settled there is nothing to work out until something touches it.
    let fastest = 0;
    for (let i = 0; i < this.speed.length; i += 7) fastest = Math.max(fastest, Math.abs(this.speed[i]));
    this.quiet = fastest < 0.12 ? this.quiet + delta : 0;
    this.asleep = this.quiet > 1;
  }

  wake() {
    this.asleep = false;
    this.quiet = 0;
  }

  step(solids) {
    const { now, before, speed, edges, long, give, count } = this, w = 1 / this.weight;
    for (let n = 0; n < count; n += 1) {
      const i = n * 3;
      speed[i + 1] += this.gravity * STEP;
      for (let k = 0; k < 3; k += 1) { before[i + k] = now[i + k]; now[i + k] += speed[i + k] * STEP; }
    }
    if (this.held) {
      const { points, target } = this.held;
      for (const [n, x, y, z] of points) { now[n * 3] += (target.x + x - now[n * 3]) * 0.06; now[n * 3 + 1] += (target.y + y - now[n * 3 + 1]) * 0.06; now[n * 3 + 2] += (target.z + z - now[n * 3 + 2]) * 0.06; }
    }
    for (let e = 0; e < give.length; e += 1) {
      const a = edges[e * 2] * 3, b = edges[e * 2 + 1] * 3;
      const x = now[a] - now[b], y = now[a + 1] - now[b + 1], z = now[a + 2] - now[b + 2];
      const size = Math.sqrt(x * x + y * y + z * z) || 1e-6, ratio = size / long[e];
      const slack = ratio > 1.6 || ratio < 0.45 ? 0 : give[e];
      const move = ((long[e] - size) / (2 * w + slack)) * w / size;
      now[a] += x * move; now[a + 1] += y * move; now[a + 2] += z * move;
      now[b] -= x * move; now[b + 1] -= y * move; now[b + 2] -= z * move;
    }
    this.collide(solids);
    const { calm } = this;
    for (let i = 0; i < now.length; i += 1) speed[i] = Math.max(-60, Math.min(60, ((now[i] - before[i]) / STEP) * calm));
  }

  collide(solids) {
    const { now, before, ride, share } = this, p = new THREE.Vector3(), q = new THREE.Vector3(), back = new THREE.Quaternion();
    for (const n of this.touch) {
      const at = n * 8;
      let x = 0, y = 0, z = 0, total = 0;
      for (let c = 0; c < 8; c += 1) { const s = share[at + c], i = ride[at + c] * 3; x += now[i] * s; y += now[i + 1] * s; z += now[i + 2] * s; total += s * s; }
      const shove = (dx, dy, dz, grip) => {
        for (let c = 0; c < 8; c += 1) {
          const s = share[at + c] / total, i = ride[at + c] * 3;
          now[i] += dx * s; now[i + 1] += dy * s; now[i + 2] += dz * s;
          if (grip) { const hold = grip * share[at + c]; now[i] += (before[i] - now[i]) * hold; now[i + 2] += (before[i + 2] - now[i + 2]) * hold; }
        }
        x += dx; y += dy; z += dz;
      };
      const floor = this.ground(x, z);
      if (y < floor) shove(0, floor - y, 0, 0.5);
      for (const solid of solids) {
        if (solid.half) {
          back.copy(solid.turn).invert();
          p.set(x, y, z).sub(solid.at).applyQuaternion(back);
          const dx = solid.half.x - Math.abs(p.x), dy = solid.half.y - Math.abs(p.y), dz = solid.half.z - Math.abs(p.z);
          if (dx <= 0 || dy <= 0 || dz <= 0) continue;
          if (dy < dx && dy < dz) q.set(0, Math.sign(p.y) * dy, 0); else if (dx < dz) q.set(Math.sign(p.x) * dx, 0, 0); else q.set(0, 0, Math.sign(p.z) * dz);
          q.applyQuaternion(solid.turn);
        } else {
          const { a, b, r } = solid;
          const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz || 1)));
          q.set(x - a.x - ux * t, y - a.y - uy * t, z - a.z - uz * t);
          const away = q.length();
          if (away >= r || away < 1e-5) continue;
          q.multiplyScalar((r - away) / away);
        }
        shove(q.x, q.y, q.z, 0);
        solid.push?.addScaledVector(q, (-this.weight / total / STEP) * 0.35);
      }
    }
  }

  // Pulls everything near a spot towards it, for the vacuum, or away from it.
  pull(to, way, reach, strength, delta) {
    if (this.centre.distanceTo(to) < reach + this.size) this.wake();
    let most = 0;
    for (let n = 0; n < this.count; n += 1) {
      const i = n * 3, x = to.x - this.now[i], y = to.y - this.now[i + 1], z = to.z - this.now[i + 2], far = Math.hypot(x, y, z);
      if (far > reach || far < 0.01) continue;
      const aim = -(x * way.x + y * way.y + z * way.z) / far;
      if (aim < 0.8) continue;
      const force = (strength * (1 - far / reach) ** 1.5 * (aim - 0.8) * 5 * delta) / far;
      this.speed[i] += x * force; this.speed[i + 1] += y * force; this.speed[i + 2] += z * force;
      most = Math.max(most, 1 - far / reach);
    }
    return most;
  }

  grab(point, reach = this.size * 0.17) {
    this.wake();
    const points = [];
    for (let n = 0; n < this.count; n += 1) {
      const x = this.now[n * 3] - point.x, y = this.now[n * 3 + 1] - point.y, z = this.now[n * 3 + 2] - point.z;
      if (Math.hypot(x, y, z) < reach) points.push([n, x, y, z]);
    }
    this.held = points.length ? { points, target: point.clone() } : null;
    return Boolean(this.held);
  }

  kick(point, push, reach) {
    this.wake();
    for (let n = 0; n < this.count; n += 1) {
      const far = Math.hypot(this.now[n * 3] - point.x, this.now[n * 3 + 1] - point.y, this.now[n * 3 + 2] - point.z);
      if (far < reach) for (let k = 0; k < 3; k += 1) this.speed[n * 3 + k] += push.getComponent(k) * (1 - far / reach);
    }
  }

  draw() {
    const { ride, share, now } = this, to = this.mesh.geometry.attributes.position;
    let cx = 0, cy = 0, cz = 0;
    for (let n = 0; n < to.count; n += 1) {
      let x = 0, y = 0, z = 0;
      for (let c = n * 8; c < n * 8 + 8; c += 1) { const s = share[c], i = ride[c] * 3; x += now[i] * s; y += now[i + 1] * s; z += now[i + 2] * s; }
      to.array[n * 3] = x; to.array[n * 3 + 1] = y; to.array[n * 3 + 2] = z;
      cx += x; cy += y; cz += z;
    }
    this.centre.set(cx / to.count, cy / to.count, cz / to.count);
    to.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    this.mesh.geometry.boundingSphere ??= new THREE.Sphere();
    this.mesh.geometry.boundingSphere.set(this.centre, this.size * 1.6);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
