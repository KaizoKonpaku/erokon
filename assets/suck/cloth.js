// A cape made of real cloth: points joined by threads, pulled by gravity and wind, resting on the body.
import * as THREE from "./lib/three.js";

const V = THREE.Vector3;
const ACROSS = 13, DOWN = 17, STEP = 1 / 120;

export class Cape {
  constructor(person, colour) {
    Object.assign(this, { person, spare: 0, gusts: Math.random() * 9 });
    const wide = 0.46, long = 1.12, count = ACROSS * DOWN;
    this.geometry = new THREE.PlaneGeometry(wide, long, ACROSS - 1, DOWN - 1);
    this.mesh = new THREE.Mesh(this.geometry, new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.8, sheen: 1, sheenRoughness: 0.4, sheenColor: colour, side: THREE.DoubleSide }));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.now = new Float32Array(count * 3);
    this.before = new Float32Array(count * 3);
    this.ties = [];
    const tie = (a, b, size) => this.ties.push([a * 3, b * 3, size]);
    for (let j = 0; j < DOWN; j += 1) {
      const flare = (n) => 0.72 + (n / (DOWN - 1)) * 0.9, gapX = (wide / (ACROSS - 1)) * flare(j), gapY = long / (DOWN - 1);
      for (let i = 0; i < ACROSS; i += 1) {
        const n = j * ACROSS + i;
        if (i + 1 < ACROSS) tie(n, n + 1, gapX);
        if (j + 1 < DOWN) tie(n, n + ACROSS, gapY);
        if (i + 1 < ACROSS && j + 1 < DOWN) { tie(n, n + ACROSS + 1, Math.hypot(gapX, gapY)); tie(n + 1, n + ACROSS, Math.hypot(gapX, gapY)); }
        if (j + 2 < DOWN) tie(n, n + ACROSS * 2, gapY * 2);
      }
    }
    this.fresh = true;
  }

  // The top edge is sewn to the shoulders.
  pins() {
    const { person } = this, left = person.bone.upperarm_l.getWorldPosition(new V()), right = person.bone.upperarm_r.getWorldPosition(new V()), neck = person.bone.neck_01.getWorldPosition(new V());
    const size = person.scale.x * (person.grown ?? 1), turn = person.bone.spine_03.getWorldQuaternion(new THREE.Quaternion()), back = new V(0, 0, -1).applyQuaternion(turn), up = new V(0, 1, 0).applyQuaternion(turn);
    return Array.from({ length: ACROSS }, (_, i) => {
      const t = i / (ACROSS - 1), side = Math.abs(t - 0.5) * 2;
      return right.clone().lerp(left, 0.12 + t * 0.76).lerp(neck, (1 - side) * 0.35).addScaledVector(back, (0.075 + (1 - side) * 0.03) * size).addScaledVector(up, (0.055 - side * 0.01) * size);
    });
  }

  update(delta, time, { sway = 0.5, wind = 1 } = {}) {
    const { person, now, before } = this, size = person.scale.x * (person.grown ?? 1), pins = this.pins();
    const bone = (name) => person.bone[name].getWorldPosition(new V());
    const solids = [[bone("pelvis"), bone("neck_01"), 0.135], ...["l", "r"].flatMap((s) => [[bone(`thigh_${s}`), bone(`calf_${s}`), 0.095], [bone(`calf_${s}`), bone(`foot_${s}`), 0.07]])];
    if (this.fresh || Math.hypot(now[0] - pins[0].x, now[1] - pins[0].y, now[2] - pins[0].z) > 2.5 * size) {
      const back = new V(0, 0, -1).applyQuaternion(person.quaternion);
      for (let j = 0; j < DOWN; j += 1) for (let i = 0; i < ACROSS; i += 1) pins[i].clone().addScaledVector(back, j * 0.012 * size).setY(pins[i].y - (j * 1.1 * size) / DOWN).toArray(now, (j * ACROSS + i) * 3);
      before.set(now);
      this.fresh = false;
    }
    this.spare = Math.min(this.spare + delta, STEP * 6);
    const drag = 0.955 + sway * 0.04;
    while (this.spare >= STEP) {
      this.spare -= STEP;
      const t = time + this.gusts, blow = wind * (0.8 + Math.sin(t * 0.9) + 0.6 * Math.sin(t * 2.7)) * 1.3;
      for (let n = ACROSS * 3; n < now.length; n += 3) {
        const flutter = Math.sin(t * 9 + now[n + 1] * 7 + now[n] * 5) * (0.5 + sway) * 1.6 * wind;
        const pull = [blow * 0.9 + flutter * 0.6, -9.81, blow * 0.45 + flutter];
        for (let k = 0; k < 3; k += 1) { const move = Math.max(-0.2, Math.min(0.2, (now[n + k] - before[n + k]) * drag)); before[n + k] = now[n + k]; now[n + k] += move + pull[k] * size * STEP * STEP; }
      }
      pins.forEach((pin, i) => { pin.toArray(now, i * 3); pin.toArray(before, i * 3); });
      for (let round = 0; round < 5; round += 1) {
        for (const [a, b, rest] of this.ties) {
          const x = now[b] - now[a], y = now[b + 1] - now[a + 1], z = now[b + 2] - now[a + 2], long = Math.sqrt(x * x + y * y + z * z) || 1e-5;
          const held = a < ACROSS * 3, both = held && b < ACROSS * 3;
          if (both) continue;
          const part = ((long - rest * size) / long) * (held ? 1 : 0.5);
          if (!held) { now[a] += x * part; now[a + 1] += y * part; now[a + 2] += z * part; }
          now[b] -= x * part; now[b + 1] -= y * part; now[b + 2] -= z * part;
        }
      }
      for (let n = ACROSS * 3; n < now.length; n += 3) {
        for (const [a, b, r] of solids) {
          const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, f = Math.max(0, Math.min(1, ((now[n] - a.x) * ux + (now[n + 1] - a.y) * uy + (now[n + 2] - a.z) * uz) / (ux * ux + uy * uy + uz * uz || 1)));
          const x = now[n] - a.x - ux * f, y = now[n + 1] - a.y - uy * f, z = now[n + 2] - a.z - uz * f, away = Math.sqrt(x * x + y * y + z * z), thick = r * size;
          if (away < thick && away > 1e-5) { const out = thick / away; now[n] += x * (out - 1); now[n + 1] += y * (out - 1); now[n + 2] += z * (out - 1); }
        }
        const floor = person.floorAt?.(now[n], now[n + 2]) ?? -1e9;
        if (now[n + 1] < floor + 0.015) now[n + 1] = floor + 0.015;
      }
    }
    const back = person.matrixWorld.clone().invert(), spot = new V(), to = this.geometry.attributes.position;
    for (let n = 0; n < to.count; n += 1) to.setXYZ(n, ...spot.fromArray(now, n * 3).applyMatrix4(back).toArray());
    to.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.mesh.material.dispose(); }
}
