// The slingshot: a big fork cut from a branch, two rubber bands and a leather pouch that really stretches.
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3;
const { lerp, clamp } = THREE.MathUtils;
export const LONGEST = 2.1;

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const soft = (x) => { const i = Math.floor(x), f = x - i; return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)); };

// Draws long wood grain with a few knots, and the bumps that go with it.
const grain = () => {
  const w = 256, h = 1024, shade = new Float32Array(w * h);
  const knots = Array.from({ length: 5 }, (_, i) => [hash(i + 3) * w, hash(i + 11) * h, 7 + hash(i + 21) * 12]);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let bend = Math.sin((y / h) * Math.PI * 2) * 6 + Math.sin((y / h) * Math.PI * 6) * 2, dark = 0;
    for (const [kx, ky, r] of knots) { const dx = x - kx, dy = (y - ky) * 0.35, far = Math.hypot(dx, dy); bend += (Math.sign(dx) * r * 14) / (far + r); dark += Math.exp(-(far * far) / (r * r * 0.7)); }
    const at = x + bend, rings = 0.5 + 0.5 * Math.sin(at * 0.42 + 2.6 * Math.sin(at * 0.071)), fine = soft(at * 1.9 + Math.floor(y / 90) * 0.4);
    shade[y * w + x] = clamp(0.62 + rings * 0.2 + fine * 0.22 - dark * 0.5, 0, 1);
  }
  const colour = new Uint8Array(w * h * 4), bumps = new Uint8Array(w * h * 4), n = new V();
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = y * w + x, s = shade[i];
    colour.set([lerp(70, 196, s), lerp(38, 138, s), lerp(18, 82, s), 255], i * 4);
    n.set((shade[y * w + ((x + w - 1) % w)] - shade[y * w + ((x + 1) % w)]) * 1.4, (shade[((y + h - 1) % h) * w + x] - shade[((y + 1) % h) * w + x]) * 1.4, 1).normalize();
    bumps.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], i * 4);
  }
  return [colour, bumps].map((data, i) => {
    const texture = new THREE.DataTexture(data, w, h);
    Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: i ? THREE.NoColorSpace : THREE.SRGBColorSpace, needsUpdate: true });
    return texture;
  });
};

// A branch: round, a bit lumpy, and thinner towards the end.
const branch = (points, thick, seed, steps = 70, around = 26) => {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new V(...p))), long = curve.getLength(), frames = curve.computeFrenetFrames(steps);
  const places = [], uv = [], index = [], spot = new V(), out = new V();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps, r = thick(t);
    curve.getPointAt(t, spot);
    for (let j = 0; j <= around; j += 1) {
      const a = (j / around) * Math.PI * 2, lump = 1 + 0.045 * Math.sin(a * 2 + seed + t * 5) + 0.03 * Math.sin(a * 3 - t * 11 + seed) + 0.025 * (soft(t * 14 + seed * 7) - 0.5);
      out.copy(frames.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a)).multiplyScalar(r * lump);
      places.push(spot.x + out.x, spot.y + out.y, spot.z + out.z);
      uv.push(j / around, (t * long) / 1.4);
    }
  }
  for (let i = 0; i < steps; i += 1) for (let j = 0; j < around; j += 1) { const a = i * (around + 1) + j, b = a + around + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
};

// A strip of leather that wraps round the back of the ball and runs forward to the bands.
const strap = () => {
  const curve = new THREE.CatmullRomCurve3([[-0.2, -0.07], [-0.125, 0], [-0.085, 0.078], [0, 0.114], [0.085, 0.078], [0.125, 0], [0.2, -0.07]].map(([x, z]) => new V(x, 0, z)));
  const places = [], uv = [], index = [], across = 44, up = 12;
  for (let i = 0; i <= across; i += 1) {
    const t = i / across, side = Math.abs(t * 2 - 1), at = curve.getPoint(t), tall = lerp(0.074, 0.026, side ** 2.2);
    for (let j = 0; j <= up; j += 1) { const k = (j / up) * 2 - 1; places.push(at.x, k * tall, at.z - k * k * 0.022 * (1 - side)); uv.push(t * 0.6, j / up / 5); }
  }
  for (let i = 0; i < across; i += 1) for (let j = 0; j < up; j += 1) { const a = i * (up + 1) + j, b = a + up + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(places, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
};

const solid = (geometry, material) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; return mesh; };

// Everything that never moves is made once, however many slingshots there are.
const carve = () => {
  const [map, normalMap] = grain(), all = [];
  const wood = new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const cut = new THREE.MeshStandardMaterial({ color: "#d9b07c", roughness: 0.8 });
  const string = new THREE.MeshStandardMaterial({ color: "#cdbb94", roughness: 1 });
  all.push(solid(branch([[0.03, -0.5, 0], [0, 0.1, 0.01], [-0.015, 0.7, 0], [0, 1.2, 0]], (t) => 0.125 - t * 0.012 + 0.03 * Math.exp(-((t - 1) ** 2) * 30), 1), wood));
  for (const s of [-1, 1]) {
      const end = [s * 0.54, 2.28, 0.02];
      all.push(solid(branch([[0, 1.02, 0], [s * 0.1, 1.28, 0], [s * 0.36, 1.58, 0.015], [s * 0.49, 1.95, 0.02], end], (t) => 0.115 - t * 0.045, 4 + s * 2), wood));
      const cap = solid(new THREE.SphereGeometry(0.071, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), cut);
      cap.position.set(...end);
      cap.rotation.z = -s * 0.13;
      all.push(cap);
      for (let i = 0; i < 9; i += 1) { const ring = solid(new THREE.TorusGeometry(0.079 - i * 0.0004, 0.0085, 8, 30).rotateX(Math.PI / 2 + (hash(i + s) - 0.5) * 0.12), string); ring.position.set(s * (0.522 - i * 0.0014), 2.13 - i * 0.0155, 0.02); ring.rotation.z = -s * 0.1; all.push(ring); }
    }
    for (let i = 0; i < 16; i += 1) { const ring = solid(new THREE.TorusGeometry(0.139 - Math.abs(i - 8) * 0.0005, 0.011, 8, 36).rotateX(Math.PI / 2 + (hash(i) - 0.5) * 0.1), string); ring.position.set(-0.012, 0.5 + i * 0.0205, 0); all.push(ring); }
  const rubber = new THREE.MeshPhysicalMaterial({ color: "#a8552c", roughness: 0.45, sheen: 0.4, side: THREE.DoubleSide }), hide = new THREE.MeshPhysicalMaterial({ color: "#5a3420", roughness: 0.75, sheen: 0.5, sheenColor: new THREE.Color("#a0704a"), side: THREE.DoubleSide, normalMap, normalScale: new THREE.Vector2(0.25, 0.25) });
  return { all, rubber, hide, leather: strap() };
};
let carved = null;

export class Fork extends THREE.Group {
  constructor() {
    super();
    const { all, rubber, hide, leather } = (carved ??= carve());
    this.add(...all.map((piece) => piece.clone()));
    this.tips = [-1, 1].map((s) => new V(s * 0.525, 2.14, 0.02));

    this.middle = new V(0, 2.12, 0.02);
    this.home = new V(0, 1.6, 0.26);
    this.pouchAt = this.home.clone();
    this.speed = new V();
    this.held = false;
    // It leans with the pull, and shakes when it lets go.
    this.twang = this.lean = this.leaning = this.clock = 0;
    this.bands = [0, 1].map(() => { const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(25 * 9 * 3), 3)); const index = []; for (let i = 0; i < 24; i += 1) for (let j = 0; j < 8; j += 1) { const a = i * 9 + j; index.push(a, a + 1, a + 9, a + 1, a + 10, a + 9); } geometry.setIndex(index); const band = solid(geometry, rubber); band.frustumCulled = false; this.add(band); return band; });
    this.pouch = solid(leather, hide);
    this.add(this.pouch);
    this.stretch();
  }

  // Bigger balls need a bigger pouch.
  fits(size) { this.pouch.scale.setScalar(Math.max(0.9, size / 0.1)); }

  // How far back it is, from 0 to 1.
  get pull() { return clamp((this.pouchAt.distanceTo(this.middle) - 0.3) / (LONGEST - 0.3), 0, 1); }
  get way() { return this.middle.clone().sub(this.pouchAt).normalize(); }

  // x and y run from -1 to 1, back from 0 to 1.
  pullTo(x, y, back) {
    this.held = true;
    this.goal = new V(x * 0.95 * back, 0.05 - y * 0.5 * back, 1).normalize().multiplyScalar(0.3 + back * (LONGEST - 0.3)).add(this.middle);
  }

  release() {
    const { pull, way } = this;
    this.held = false;
    this.goal = null;
    this.speed.copy(way).multiplyScalar(6 + pull * 30);
    this.twang = 0.3 + pull * 0.7;
    this.leaning -= 0.3 + pull * 1.3;
    return { pull, way };
  }

  nudge(x, y, z) { if (!this.goal) this.speed.add(new V(x, y, z)); }

  update(delta) {
    this.clock += delta;
    this.twang *= Math.exp(-delta * 4.2);
    for (let left = Math.min(delta, 0.05); left > 0; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      this.leaning += (((this.held ? this.pull * 0.035 : 0) - this.lean) * 560 - this.leaning * 9) * step;
      this.lean += this.leaning * step;
    }
    this.rotation.x = this.lean;
    if (this.goal) this.pouchAt.lerp(this.goal, 1 - Math.exp(-delta * 22));
    else {
      for (let left = Math.min(delta, 0.05); left > 0; left -= 1 / 240) {
        const step = Math.min(left, 1 / 240);
        this.speed.addScaledVector(this.home.clone().sub(this.pouchAt), 420 * step).multiplyScalar(1 - 7 * step);
        this.pouchAt.addScaledVector(this.speed, step);
      }
    }
    this.stretch();
  }

  stretch() {
    const aim = this.held ? this.way : new V(0, 0.1, -1).normalize();
    this.pouch.position.copy(this.pouchAt);
    this.pouch.quaternion.setFromUnitVectors(new V(0, 0, 1), aim.clone().negate());
    const side = new V(0, 1, 0).cross(aim).normalize().negate();
    this.bands.forEach((band, n) => {
      const from = this.tips[n], s = n ? 1 : -1, to = this.pouchAt.clone().addScaledVector(side, s * 0.195).addScaledVector(aim, 0.065);
      const gap = from.distanceTo(to), slack = clamp(0.64 - gap, 0, 0.2), thin = clamp(0.75 / Math.max(0.5, gap), 0.45, 1.15);
      const along = to.clone().sub(from).normalize(), up = new V(0, 1, 0).addScaledVector(along, -along.y).normalize(), flat = along.clone().cross(up), places = band.geometry.attributes.position;
      for (let i = 0; i <= 24; i += 1) {
        const t = i / 24, spot = from.clone().lerp(to, t);
        const buzz = Math.sin(Math.PI * t) * this.twang * 0.055;
        spot.x += Math.sin(this.clock * 118 + n * 2) * buzz;
        spot.z += Math.cos(this.clock * 97 + n) * buzz * 0.6;
        spot.y -= slack * 1.5 * t * (1 - t) * 2 + gap * 0.012 * Math.sin(Math.PI * t);
        for (let j = 0; j <= 8; j += 1) { const a = (j / 8) * Math.PI * 2, h = Math.cos(a) * 0.034 * thin, w = Math.sin(a) * 0.0085 * thin; places.setXYZ(i * 9 + j, spot.x + up.x * h + flat.x * w, spot.y + up.y * h + flat.y * w, spot.z + up.z * h + flat.z * w); }
      }
      places.needsUpdate = true;
      band.geometry.computeVertexNormals();
    });
  }
}
