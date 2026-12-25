// How an animal walks, runs, sits, dances and falls. It's worked out from its own shape, so a sausage dog and a giraffe each move their own way.
import { BONES, PARENTS } from "./animal-shape.js";
const { abs, asin, cos, floor, hypot, max, min, PI, sin, sqrt } = Math;
const TAU = PI * 2, FPS = 30, clamp = (x, low, high) => min(high, max(low, x)), lerp = (a, b, t) => a + (b - a) * t, rad = (d) => (d * PI) / 180;
const ease = (x, from = 0, to = 1) => { const t = clamp((x - from) / (to - from), 0, 1); return t * t * (3 - 2 * t); };
// Goes up and comes back down again.
const bump = (x, from, top, till, to) => ease(x, from, top) * (1 - ease(x, till, to));
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a) => hypot(a[0], a[1], a[2]), unit = (a) => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Turns are [x, y, z, w].
const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const back = ([x, y, z, w]) => [-x, -y, -z, w], about = ([x, y, z], a) => { const s = sin(a / 2); return [x * s, y * s, z * s, cos(a / 2)]; };
const spin = (q, v) => { const u = [q[0], q[1], q[2]], t = cross(u, v).map((n) => n * 2), w = cross(u, t); return [v[0] + q[3] * t[0] + w[0], v[1] + q[3] * t[1] + w[1], v[2] + q[3] * t[2] + w[2]]; };
// nose down, to its left, leaning over
const turn = (pitch = 0, yaw = 0, roll = 0) => mul(about([0, 1, 0], yaw), mul(about([1, 0, 0], pitch), about([0, 0, 1], roll)));
const basis = (x, y, z) => {
  const [a, d, g] = x, [b, e, h] = y, [c, f, i] = z, trace = a + e + i;
  if (trace > 0) { const s = 0.5 / sqrt(trace + 1); return [(h - f) * s, (c - g) * s, (d - b) * s, 0.25 / s]; }
  if (a > e && a > i) { const s = 2 * sqrt(1 + a - e - i); return [0.25 * s, (b + d) / s, (c + g) / s, (h - f) / s]; }
  if (e > i) { const s = 2 * sqrt(1 + e - a - i); return [(b + d) / s, 0.25 * s, (f + h) / s, (c - g) / s]; }
  const s = 2 * sqrt(1 + i - a - e); return [(c + g) / s, (f + h) / s, 0.25 * s, (d - b) / s];
};
const frame = (dir, hinge) => { const y = unit(dir), x = unit(add(hinge, y, -dot(hinge, y))); return basis(x, y, cross(x, y)); };

const id = Object.fromEntries(BONES.map((name, i) => [name, i]));
const LEGS = { fl: ["upperarm_l", "lowerarm_l", "hand_l"], fr: ["upperarm_r", "lowerarm_r", "hand_r"], bl: ["thigh_l", "calf_l", "foot_l", "ball_l"], br: ["thigh_r", "calf_r", "foot_r", "ball_r"] };

class Rig {
  constructor({ joints, frontToe, ballToe, limbs, middle }, look) {
    const { shape } = look, u = rad(shape.upright);
    this.two = look.stand === 2;
    this.winged = this.two && look.nose === "beak";
    Object.assign(this, { l: shape.legs, L: limbs.L, D: limbs.D, W: limbs.W, R: limbs.R, shape, look, way: [0, sin(u), cos(u)] });
    this.rest = BONES.map((_, i) => [joints[i * 3], joints[i * 3 + 1], joints[i * 3 + 2]]);
    this.toes = { bl: ballToe, br: [-ballToe[0], ballToe[1], ballToe[2]] };
    if (frontToe) Object.assign(this.toes, { fl: frontToe, fr: [-frontToe[0], frontToe[1], frontToe[2]] });
    this.names = Object.keys(this.toes);
    const hip = this.rest[id.thigh_l], shoulder = this.rest[id.upperarm_l];
    this.hips = [0, hip[1], hip[2]];
    this.shoulders = [0, shoulder[1], shoulder[2]];
    this.middle = middle ?? (this.two ? [0, this.rest[id.spine_01][1], this.rest[id.spine_01][2]] : [0, (hip[1] + shoulder[1]) / 2, (hip[2] + shoulder[2]) / 2]);
    this.span = max(0.02, shoulder[2] - hip[2]);
    // The way each knee bends when it stands.
    this.legs = Object.fromEntries(this.names.map((name) => {
      const [a, b, c] = LEGS[name].map((bone) => this.rest[id[bone]]), reach = unit(sub(c, a)), hinge = unit(add([1, 0, 0], reach, -reach[0])), side = cross(hinge, reach);
      return [name, { a: long(sub(b, a)), b: long(sub(c, b)), bends: dot(sub(b, a), side) < 0 ? -1 : 1, upper: frame(sub(b, a), [1, 0, 0]), lower: frame(sub(c, b), [1, 0, 0]), cannon: sub(this.toes[name], c) }];
    }));
    this.turns = BONES.map(() => [0, 0, 0, 1]);
    this.at = BONES.map(() => [0, 0, 0]);
  }
  // A pose to start from: standing still.
  fresh() {
    return {
      x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, pivot: this.middle, hips: [0, 0, 0], spine: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0], tail: Array.from({ length: 5 }, () => [0, 0]), trunk: [0, 0, 0, 0],
      legs: Object.fromEntries(this.names.map((name) => [name, { x: 0, y: 0, z: 0, bend: 0, toe: 0, local: false }])), wings: { l: { open: 0, flap: 0, swing: 0, bend: 0 }, r: { open: 0, flap: 0, swing: 0, bend: 0 } },
    };
  }
  place(name, q) {
    const i = id[name], parent = PARENTS[i], pq = this.turns[parent];
    this.turns[i] = q ? mul(pq, q) : pq;
    this.at[i] = add(this.at[parent], spin(pq, sub(this.rest[i], this.rest[parent])));
  }
  solve(p) {
    const { rest, turns, at } = this, body = turn(p.pitch, p.yaw, p.roll), shift = [p.x, p.y, p.z], move = (spot) => add(add(p.pivot, shift), spin(body, sub(spot, p.pivot)));
    turns[0] = [0, 0, 0, 1]; at[0] = [0, 0, 0];
    turns[1] = mul(body, turn(...p.hips));
    at[1] = move(rest[1]);
    for (const name of ["spine_01", "spine_02", "spine_03"]) this.place(name, turn(...p.spine.map((n) => n / 3)));
    this.place("neck_01", turn(...p.neck.map((n) => n * 0.55)));
    this.place("neck_02", turn(...p.neck.map((n) => n * 0.45)));
    this.place("head", turn(...p.head));
    for (const name of ["jaw", "ear_l", "ear_r"]) this.place(name);
    p.trunk.forEach((bend, i) => this.place(`trunk_0${i + 1}`, turn(Array.isArray(bend) ? bend[0] : bend, Array.isArray(bend) ? bend[1] : 0)));
    p.tail.forEach(([pitch, yaw], i) => this.place(`tail_0${i + 1}`, turn(pitch, yaw)));
    for (const name of this.names) this.leg(name, p, body, move);
    if (this.two) for (const [s, side] of [["l", 1], ["r", -1]]) {
      const wing = p.wings[s];
      if (this.winged) {
        const open = about(unit(cross(add([0, 0, 0], this.way, -1), [side, 0, 0])), wing.open * 1.45), flap = about(this.way, side * wing.flap);
        this.place(`upperarm_${s}`, mul(flap, open));
        this.place(`lowerarm_${s}`, about(this.way, side * wing.flap * 0.4));
        this.place(`hand_${s}`, about(this.way, side * wing.flap * 0.3));
      } else {
        this.place(`upperarm_${s}`, turn(-wing.swing, 0, side * wing.open));
        this.place(`lowerarm_${s}`, turn(-wing.bend));
        this.place(`hand_${s}`, turn(wing.bend * 0.3));
      }
    }
  }
  leg(name, p, body, move) {
    const { rest, turns, at } = this, leg = this.legs[name], goal = p.legs[name], [upper, lower, end, toe] = LEGS[name], i = id[upper], parent = PARENTS[i], start = add(at[parent], spin(turns[parent], sub(rest[i], rest[parent])));
    const lean = goal.local ? body : [0, 0, 0, 1], spot = add(this.toes[name], [goal.x, goal.y, goal.z]), target = goal.local ? move(spot) : spot, cannon = mul(lean, about([1, 0, 0], goal.bend)), wrist = sub(target, spin(cannon, leg.cannon));
    const side = spin(goal.local ? body : turn(0, p.yaw), [1, 0, 0]), line = sub(wrist, start), dir = unit(line), far = clamp(long(line), abs(leg.a - leg.b) * 1.03 + 1e-4, (leg.a + leg.b) * 0.9985), hinge = unit(add(side, dir, -dot(side, dir)));
    const c = clamp((leg.a * leg.a + far * far - leg.b * leg.b) / (2 * leg.a * far), -1, 1), out = cross(hinge, dir), knee = add(add(start, dir, leg.a * c), out, leg.bends * leg.a * sqrt(1 - c * c)), low = add(start, dir, far);
    at[i] = start;
    turns[i] = mul(frame(sub(knee, start), hinge), back(leg.upper));
    at[id[lower]] = knee;
    turns[id[lower]] = mul(frame(sub(low, knee), hinge), back(leg.lower));
    at[id[end]] = low;
    turns[id[end]] = cannon;
    if (toe) { at[id[toe]] = add(low, spin(cannon, sub(rest[id[toe]], rest[id[end]]))); turns[id[toe]] = mul(lean, about([1, 0, 0], goal.toe)); }
  }
  write(q, p, n) {
    for (let i = 0; i < BONES.length; i += 1) { const parent = PARENTS[i], local = parent < 0 ? this.turns[i] : mul(back(this.turns[parent]), this.turns[i]), size = hypot(...local) || 1; for (let k = 0; k < 4; k += 1) q[(n * BONES.length + i) * 4 + k] = Math.round((local[k] / size) * 32767); }
    p.set(this.at[1], n * 3);
  }
}

// One leg through one step: on the ground it goes back, in the air it swings forward again.
const step = (phase, duty) => {
  const k = phase - floor(phase);
  if (k < duty) return { z: 1 - (2 * k) / duty, up: 0, air: 0 };
  const s = (k - duty) / (1 - duty), m = (-2 / duty) * (1 - duty), s2 = s * s, s3 = s2 * s;
  return { z: -(2 * s3 - 3 * s2 + 1) + (s3 - 2 * s2 + s) * m + (-2 * s3 + 3 * s2) + (s3 - s2) * m, up: sin(PI * s) ** 1.2, air: sin(PI * min(1, s * 1.15)) };
};

export const bake = ({ made, look }) => {
  const rig = new Rig(made, look), { l, L, D, R, two, shape, span } = rig, list = [], poses = [];
  const clip = (name, seconds, loop, pose, speed = 0) => { const frames = max(2, Math.round(seconds * FPS)); list.push({ name, at: 0, frames, loop, speed }); poses.push(pose); };
  const w = (k, n = 1, lag = 0) => sin(TAU * (k * n + lag)), front = two ? [] : ["fl", "fr"], hind = ["bl", "br"], heavy = look.gait === "heavy", hops = look.gait === "hop", waddles = look.gait === "waddle", arms = Boolean(look.arms), calm = heavy ? 0.6 : 1, sideOf = (name) => (name.endsWith("l") ? 1 : -1);
  // Legs held up under the body, in the air.
  const tuck = (p, amount, spread = 0) => { for (const name of front) p.legs[name] = { x: sideOf(name) * spread * l, y: l * 0.42 * amount, z: l * 0.12 * amount, bend: 1.5 * amount, toe: 0, local: true }; for (const name of hind) p.legs[name] = { x: sideOf(name) * spread * l, y: l * (two ? 0.4 : 0.34) * amount, z: l * 0.1 * amount, bend: 0.5 * amount, toe: 0.5 * amount, local: true }; };
  const sway = (p, k, n, amount, lift = 0) => p.tail.forEach((one, i) => { one[1] += w(k, n, -i * 0.09) * amount * (0.5 + i * 0.16); one[0] += lift; });
  const wings = (p, values) => { Object.assign(p.wings.l, values); Object.assign(p.wings.r, values); };
  const walkLegs = (p, k, lags, duty, stride, high, fold = 1) => { for (const [name, lag] of Object.entries(lags)) { if (!p.legs[name]) continue; const { z, up, air } = step(k - lag, duty), front1 = name[0] === "f"; Object.assign(p.legs[name], { z: (z * stride) / 2, y: up * high, bend: -z * 0.32 * min(1.2, stride / l) + air * (front1 ? 1.25 : 0.75) * fold, toe: z < -0.5 && !air ? 0 : air * 0.6 }); } };
  // Puts the head down to the ground, or as near as the neck allows.
  const headDown = (p, amount, high = R * 0.9) => { const base = rig.rest[id.neck_01], up = rad(shape.neckUp), goal = asin(clamp((high + shape.snout * 0.4 - base[1] - p.y) / max(shape.neck + R * 0.5, 0.01), -0.97, 0.99)); p.neck[0] += (up - goal) * amount; const left = base[1] + p.y + sin(goal) * shape.neck, nose = asin(clamp((left - R * 0.5) / max(0.01, R + shape.snout), 0.15, 1)); p.head[0] += (nose - rad(shape.headTilt) - (up - goal)) * amount; };
  // How far the back end goes down to sit, and what the legs do then.
  const sit = (p, amount) => {
    if (two) { p.y -= amount * l * 0.62; for (const name of hind) Object.assign(p.legs[name], { x: sideOf(name) * l * 0.1 * amount, z: l * 0.34 * amount, bend: -0.5 * amount }); return; }
    const drop = max(0, rig.hips[1] - max(D * 0.34, l * 0.2)), angle = asin(clamp(drop / span, 0, 0.72)), rest2 = drop - sin(angle) * span;
    p.pivot = rig.shoulders; p.pitch -= angle * amount; p.y -= max(0, rest2) * amount; p.neck[0] += angle * 0.72 * amount; p.head[0] += angle * 0.2 * amount;
    for (const name of hind) Object.assign(p.legs[name], { x: sideOf(name) * D * 0.16 * amount, z: (span * (1 - cos(angle)) + l * 0.42) * amount, bend: -1.25 * amount });
    for (const name of front) p.legs[name].z = -l * 0.08 * amount;
    p.tail.forEach((one, i) => { one[0] += (i < 2 ? -angle * 0.55 : 0) * amount; });
  };
  const lie = (p, amount) => {
    const down = l * (two ? 0.86 : 0.9);
    p.y -= down * amount;
    if (two) { for (const name of hind) Object.assign(p.legs[name], { x: sideOf(name) * l * 0.12 * amount, z: l * 0.4 * amount, bend: -1.1 * amount }); return; }
    for (const name of front) Object.assign(p.legs[name], { z: l * 0.52 * amount, bend: -1.38 * amount });
    for (const name of hind) Object.assign(p.legs[name], { x: sideOf(name) * D * 0.18 * amount, z: l * 0.42 * amount, bend: -1.3 * amount });
  };
  // Up on the back legs.
  const rear = (p, amount, high = 58) => {
    if (two) return;
    const a = rad(high) * amount;
    p.pivot = rig.hips; p.pitch -= a; p.y += l * 0.03 * amount; p.neck[0] += a * 0.5; p.head[0] += a * 0.38;
    for (const name of front) Object.assign(p.legs[name], { local: true, x: 0, y: l * 0.4 * amount, z: l * 0.3 * amount, bend: 1.15 * amount });
  };
  const turnOver = (p, pitch, roll = 0) => { p.pitch += pitch; p.roll += roll; };

  // ---- standing about
  clip("idle", 4, true, (k, p) => {
    p.y = -l * (0.012 + 0.008 * w(k, 1)); p.spine[0] = 0.02 * w(k, 1); p.roll = 0.012 * w(k, 1, 0.2) * calm; p.neck[0] = 0.05 * w(k, 1, 0.1); p.neck[1] = 0.12 * w(k, 1, 0.3) + 0.06 * w(k, 2); p.head[1] = 0.12 * w(k, 1, 0.35); p.head[2] = 0.06 * w(k, 1, 0.55); p.head[0] = 0.05 * w(k, 2, 0.1);
    sway(p, k, 1, 0.1); p.trunk = [0.05 * w(k, 1), 0.08 * w(k, 1, -0.1), 0.12 * w(k, 1, -0.2), 0.16 * w(k, 1, -0.3)].map((a, i) => [a, 0.1 * w(k, 1, 0.3 - i * 0.1)]);
    if (rig.winged) { wings(p, { open: 0.03 + 0.02 * w(k, 1), flap: 0 }); p.head[1] = 0.4 * (ease(k, 0.1, 0.13) - ease(k, 0.42, 0.45) - ease(k, 0.6, 0.63) + ease(k, 0.9, 0.93)); }
  });
  clip("idle_talking", 3, true, (k, p) => { p.y = -l * 0.012; p.head[0] = 0.1 * w(k, 3) - 0.05; p.head[1] = 0.12 * w(k, 1); p.neck[0] = 0.07 * w(k, 2, 0.2); sway(p, k, 2, 0.15); });

  // ---- getting about
  const WALK = { bl: 0, fl: 0.25, br: 0.5, fr: 0.75 }, TROT = { bl: 0, fr: 0.02, br: 0.5, fl: 0.52 }, pace = (stride, duty, seconds) => stride / duty / seconds;
  const amble = (name, stride, duty, seconds, high, low = 0, more = null) => clip(name, seconds, true, (k, p) => {
    if (two) {
      walkLegs(p, k, { bl: 0, br: 0.5 }, duty, stride, high, 0.9);
      const lean = waddles ? 0.16 : heavy ? 0.05 : 0.03; p.roll = -lean * w(k, 1, 0.08); p.x = l * (waddles ? 0.22 : 0.08) * w(k, 1, 0.08); p.y = -l * (0.05 + low) + l * 0.05 * abs(w(k, 1, 0.1)); p.yaw = 0.07 * w(k, 1); p.spine[1] = -0.09 * w(k, 1);
      // Birds keep their heads still while the body moves on, then catch up.
      if (rig.winged && !waddles) { const jerk = (k * 2) % 1, still = jerk < 0.6 ? 0.5 - jerk / 0.6 : ease(jerk, 0.6, 1) - 0.5; p.neck[0] = still * 0.55; p.head[0] = -still * 0.55; }
      wings(p, { open: waddles ? 0.16 + 0.05 * w(k, 1) : 0.02, flap: 0, swing: (arms ? 0.5 : 0.12) * w(k, 1), bend: arms ? 0.3 : 0.1 }); p.wings.r.swing *= -1; sway(p, k, 1, 0.12);
    } else {
      walkLegs(p, k, WALK, duty, stride, high, heavy ? 0.6 : 1);
      p.y = -l * (0.045 + low) + l * 0.014 * w(k, 2, 0.1); p.roll = 0.035 * w(k, 1, 0.1) * calm; p.yaw = 0.025 * w(k, 1); p.spine[1] = -0.12 * w(k, 1, 0.05); p.hips[2] = 0.05 * w(k, 1); p.neck[0] = (heavy ? 0.03 : 0.06) * w(k, 2, 0.3) + 0.05; p.neck[1] = 0.05 * w(k, 1); p.head[0] = -0.05 * w(k, 2, 0.25); sway(p, k, 1, 0.13); p.trunk = [0, 1, 2, 3].map((i) => [0.05 * w(k, 1, -i * 0.12), 0.12 * w(k, 1, -i * 0.1)]);
    }
    more?.(k, p);
  }, pace(stride, duty, seconds));
  const leap = (name, stride, duty, seconds, high) => clip(name, seconds, true, (k, p) => {
    // Rabbits and kangaroos: both back legs push together.
    const air = sin(PI * clamp((k - duty * 0.8) / (1 - duty * 0.8), 0, 1));
    walkLegs(p, k, two ? { bl: 0, br: 0 } : { bl: 0, br: 0.03, fl: 0.5, fr: 0.57 }, duty, stride, high, 1);
    p.y = l * (-0.12 + 0.55 * air * (high / l)) ; p.pitch = two ? 0.16 * w(k, 1, 0.1) + 0.2 : -0.2 * w(k, 1, 0.02); p.spine[0] = two ? 0.08 * w(k, 1) : 0.34 * w(k, 1, 0.42); p.neck[0] = two ? -0.16 : 0.12 * w(k, 1, 0.1); p.tail.forEach((one, i) => { one[0] = (two ? 0.13 : 0.1) * w(k, 1, 0.3 - i * 0.05); }); wings(p, { swing: 0.3 + 0.2 * w(k, 1), bend: 0.4 });
  }, pace(stride, duty, seconds));
  const slow = sqrt(max(0.06, l) / 0.31);
  if (hops) { leap("walk", l * 1.0, 0.5, 0.52 * slow, l * 0.24); leap("jog", l * 1.7, 0.36, 0.42 * slow, l * 0.45); leap("sprint", l * 2.2, 0.28, 0.36 * slow, l * 0.6); }
  else {
    amble("walk", l * (two ? 0.95 : 0.86), 0.62, (heavy ? 1.15 : 0.92) * slow, l * (heavy ? 0.09 : 0.14));
    if (two) amble("jog", l * 1.35, 0.5, 0.56 * slow, l * 0.26, 0.03, (k, p) => { p.pitch += 0.08; p.neck[0] -= 0.06; if (arms) for (const [s, side] of [["l", 1], ["r", -1]]) Object.assign(p.wings[s], { swing: side * 0.85 * w(k, 1), bend: 1.35, open: 0.12 }); });
    else if (heavy) amble("jog", l * 1.05, 0.52, 0.72 * slow, l * 0.17, 0.02);
    else clip("jog", 0.52 * slow, true, (k, p) => {
      walkLegs(p, k, TROT, 0.44, l * 1.12, l * 0.24, 1); p.y = -l * 0.06 + l * 0.055 * w(k, 2, 0.02); p.roll = 0.02 * w(k, 1); p.spine[1] = -0.05 * w(k, 1); p.neck[0] = 0.05 * w(k, 2, 0.4); p.head[0] = -0.04 * w(k, 2, 0.4); p.tail.forEach((one, i) => { one[0] = 0.07 * w(k, 2, 0.2 - i * 0.07); one[1] = 0.05 * w(k, 1, -i * 0.08); });
    }, pace(l * 1.12, 0.44, 0.52 * slow));
    if (two) amble("sprint", l * 1.8, 0.36, 0.42 * slow, l * 0.4, 0.05, (k, p) => { p.pitch += 0.24; p.neck[0] -= 0.2; p.roll *= 0.6; wings(p, { open: rig.winged ? 0.75 : 0.1, flap: 0.3 * w(k, 2), swing: 0.5, bend: 0.5 }); if (arms) for (const [s, side] of [["l", 1], ["r", -1]]) Object.assign(p.wings[s], { swing: 0.15 + side * 1.15 * w(k, 1), bend: 1.6, open: 0.16 }); });
    else clip("sprint", 0.44 * slow, true, (k, p) => {
      const flex = heavy ? 0.4 : 1;
      walkLegs(p, k, { bl: 0, br: 0.1, fl: 0.46, fr: 0.58 }, 0.3, l * (heavy ? 1.35 : 1.6), l * (heavy ? 0.24 : 0.34), 1);
      p.y = -l * 0.07 + l * 0.09 * flex * w(k, 1, 0.52); p.pitch = 0.11 * flex * w(k, 1, 0.3); p.hips[0] = 0.34 * flex * w(k, 1, 0.36); p.spine[0] = -0.42 * flex * w(k, 1, 0.36); p.neck[0] = 0.18 + 0.16 * w(k, 1, 0.55); p.head[0] = -0.12 - 0.1 * w(k, 1, 0.55); p.tail.forEach((one, i) => { one[0] = 0.16 * w(k, 1, 0.1 - i * 0.07) - 0.03; });
    }, pace(l * (heavy ? 1.35 : 1.6), 0.3, 0.44 * slow));
  }
  const low = two ? 0.24 : 0.3;
  amble("crouch", l * 0.7, 0.66, 1.0 * slow, l * 0.1, low, (k, p) => { p.neck[0] += two ? 0.2 : 0.42; p.head[0] -= two ? 0.2 : 0.3; });
  clip("crouch_idle", 3, true, (k, p) => { p.y = -l * (low + 0.05 + 0.01 * w(k, 1)); p.neck[0] = (two ? 0.2 : 0.42) + 0.03 * w(k, 1); p.head[0] = two ? -0.2 : -0.3; p.hips[2] = 0.05 * w(k, 3); sway(p, k, 3, 0.14); });
  amble("push", l * 0.7, 0.66, 1.1 * slow, l * 0.1, 0.12, (k, p) => { p.pitch += 0.1; p.neck[0] += 0.45; p.head[0] += 0.2; });
  amble("zombie", l * 0.55, 0.7, 1.5 * slow, l * 0.08, 0.05, (k, p) => { p.neck[0] += 0.3; p.neck[2] = 0.35; p.head[2] = 0.3; p.roll += 0.09 * w(k, 1); });
  amble("drunk", l * 0.8, 0.64, 1.5 * slow, l * 0.16, 0.05, (k, p) => { p.roll += 0.2 * w(k, 1, 0.2); p.yaw += 0.2 * w(k, 1); p.x += l * 0.22 * w(k, 1, 0.3); p.neck[2] = 0.3 * w(k, 1, 0.5); p.head[2] = 0.3 * w(k, 1, 0.4); });
  clip("moonwalk", 1.1 * slow, true, (k, p) => { walkLegs(p, 1 - k, two ? { bl: 0, br: 0.5 } : TROT, 0.6, l * 0.95, l * 0.07, 0.4); p.y = -l * 0.07; p.neck[0] = 0.1 * w(k, 2); p.head[0] = -0.1 * w(k, 2); sway(p, k, 2, 0.2); }, pace(l * 0.95, 0.6, 1.1 * slow));

  // ---- up in the air
  const flying = (p, k, n, much) => { wings(p, { open: 0.85, flap: 0.75 * w(k, n) * much + 0.15, swing: 0.7, bend: 0.4 }); };
  clip("jump_start", 0.4, false, (k, p) => { const a = bump(k, 0, 0.4, 0.55, 0.9); p.y = -l * 0.3 * a + l * 0.1 * ease(k, 0.6, 1); p.pitch = two ? 0.2 * a : 0.1 * a - 0.32 * ease(k, 0.5, 1); flying(p, k, 1, a); });
  clip("jump", 1.2, true, (k, p) => { tuck(p, 0.72 + 0.06 * w(k, 1), 0.06); p.y = l * 0.12; p.pitch = two ? 0.12 : -0.1 + 0.05 * w(k, 1); p.neck[0] = 0.08; sway(p, k, 2, 0.14, -0.1); flying(p, k, 3, 1); });
  clip("jump_land", 0.6, false, (k, p) => { const a = bump(k, 0, 0.22, 0.3, 1); p.y = -l * 0.36 * a; p.pitch = 0.12 * a; p.neck[0] = 0.3 * a; p.head[0] = -0.18 * a; wings(p, { open: 0.6 * (1 - ease(k)), flap: 0.3 * a, swing: 0.4 * a, bend: 0.5 * a }); p.tail.forEach((one) => { one[0] = -0.12 * a; }); });
  const paddle = (p, k, much) => { for (const name of rig.names) { const lag = TROT[name], a = TAU * (k - lag); p.legs[name] = { x: 0, y: l * (0.24 + 0.16 * sin(a)), z: l * 0.34 * cos(a) * much, bend: 0.7 + 0.6 * sin(a), toe: 0.3, local: true }; } };
  clip("swim", 0.8, true, (k, p) => { paddle(p, k, 1); p.pitch = two ? 0.1 : -0.12; p.y = l * 0.02 * w(k, 2); p.neck[0] = -0.2; p.head[0] = 0.1; p.roll = 0.04 * w(k, 1); sway(p, k, 1, 0.24); wings(p, { open: 0.3 + 0.3 * w(k, 1), flap: 0, swing: 0.6 * w(k, 1), bend: 0.4 }); }, 0.8);
  clip("swim_idle", 1.6, true, (k, p) => { paddle(p, k, 0.6); p.pitch = two ? 0 : -0.22; p.y = l * 0.03 * w(k, 1); p.neck[0] = -0.1; sway(p, k, 1, 0.14); wings(p, { open: 0.3 + 0.2 * w(k, 1), flap: 0, swing: 0.3, bend: 0.4 }); }, 0.4);

  // ---- shapes to be shot in
  // Flat out like a dart: legs along the body, neck and tail straight.
  clip("arrow", 0.2, true, (k, p) => {
    if (two) { for (const name of hind) p.legs[name] = { x: 0, y: l * 0.12, z: -l * 0.62, bend: 1.0, toe: 0.9, local: true }; p.neck[0] = rad(shape.neckUp - shape.upright) * 0.8; p.head[0] = -rad(shape.neckUp - shape.upright) * 0.4; return; }
    for (const name of front) p.legs[name] = { x: 0, y: l * 0.5, z: -l * 0.52, bend: 1.25, toe: 0, local: true };
    for (const name of hind) p.legs[name] = { x: 0, y: l * 0.36, z: -l * 0.78, bend: 1.2, toe: 1, local: true };
    p.neck[0] = rad(shape.neckUp) * 0.75; p.head[0] = -rad(shape.neckUp) * 0.35 - rad(shape.headTilt) * 0.5; p.tail.forEach((one) => { one[0] = rad(shape.tailUp) * 0.16; });
  });
  clip("jacks", 1.1, true, (k, p) => {
    const a = max(0, sin(PI * min(1, k / 0.3 < 1 ? k / 0.3 : (1 - k) / 0.7)));
    p.y = l * 0.35 * a; if (!two) p.pitch = 0;
    for (const name of rig.names) p.legs[name] = { x: sideOf(name) * l * 0.62 * a, y: l * 0.26 * a, z: l * (name[0] === "f" ? 0.5 : -0.35) * a * (two ? 0 : 1), bend: (name[0] === "f" ? -0.7 : 0.5) * a, toe: 0, local: a > 0.02 };
    wings(p, { open: a * (rig.winged ? 1 : arms ? 2.3 : 1.3), flap: 0.2 * a, swing: 0.5 * a, bend: 0 }); p.neck[0] = -0.1 * a;
  });
  clip("roll", 1.1, false, (k, p) => {
    const a = bump(k, 0, 0.3, 0.7, 1), over = ease(k, 0.12, 0.88);
    tuck(p, a * 1.15); p.spine[0] = 1.1 * a; p.hips[0] = -0.45 * a; p.neck[0] = 1.15 * a; p.head[0] = 0.6 * a; p.tail.forEach((one) => { one[0] = 0.3 * a; }); p.y = -rig.middle[1] * 0.5 * a; p.pitch = TAU * over; wings(p, { open: 0, flap: 0, swing: 0.9 * a, bend: 1.2 * a });
  });

  // ---- sitting, lying, sleeping
  const sat = (k, p) => { sit(p, 1); p.neck[0] += 0.03 * w(k, 1); p.neck[1] = 0.1 * w(k, 1, 0.2); p.head[2] = 0.09 * w(k, 1, 0.4); sway(p, k, 2, 0.12); };
  clip("sitting_enter", 0.8, false, (k, p) => { sit(p, ease(k)); });
  clip("sitting_exit", 0.7, false, (k, p) => { sit(p, 1 - ease(k)); });
  clip("sitting_idle", 3, true, sat);
  clip("sitting_talking", 3, true, (k, p) => { sat(k, p); p.head[0] += 0.1 * w(k, 3); });
  // Things lie on their backs. The one who wears it stops at the floor.
  const flat = (p, k) => { p.pitch = -1.5; p.y = -rig.middle[1]; p.spine[0] = 0.02 * w(k, 1); for (const name of hind) p.legs[name] = { x: sideOf(name) * l * 0.12, y: l * 0.03, z: l * 0.04, bend: 0.25, toe: 0, local: true }; wings(p, { open: 0.7 + 0.03 * w(k, 1), flap: 0 }); };
  clip("lie", 4, true, (k, p) => { if (arms) { flat(p, k); for (const name of hind) p.legs[name].y = l * (0.05 + 0.07 * max(0, w(k, 2, sideOf(name) * 0.25))); return; } lie(p, 1); p.y += l * 0.012 * w(k, 1); p.neck[1] = 0.2 * w(k, 1); p.head[1] = 0.1 * w(k, 1, 0.1); p.head[2] = 0.07 * w(k, 1, 0.3); sway(p, k, 1, 0.12); });
  clip("sleep", 5, true, (k, p) => { if (arms) { flat(p, k); return; } lie(p, 1); headDown(p, 1, R * 0.6); p.y += l * 0.025 * w(k, 1); p.spine[0] = 0.02 * w(k, 1); p.spine[1] = 0.2; p.neck[1] = 0.25; });
  clip("death01", 1.6, false, (k, p) => { const a = ease(k, 0.05, 0.62), high = rig.W * 0.45 - rig.middle[1]; p.roll = 1.5 * a; p.y = high * a + l * 0.12 * bump(k, 0.6, 0.68, 0.7, 0.82); p.x = -l * 0.3 * a; for (const name of rig.names) p.legs[name] = { x: 0, y: l * 0.1 * a, z: l * (name[0] === "f" ? 0.18 : -0.12) * a, bend: 0.4 * a, toe: 0, local: true }; p.neck[0] = -0.2 * a; p.neck[2] = 0.25 * a; wings(p, { open: 0.4 * a, flap: 0 }); });

  // ---- tricks
  clip("wave", 2.4, false, (k, p) => { const a = bump(k, 0, 0.18, 0.84, 1), n = w(k, 5) * a; if (two) { Object.assign(p.wings.l, { open: (rig.winged ? 1 : arms ? 2.35 : 1.9) * a + (arms ? 0.32 * n : 0), flap: 0.9 * a + 0.35 * n, swing: arms ? 0 : 0.4 * a, bend: (arms ? 0.25 : 0.5) * a + (arms ? 0 : 0.4 * n) }); p.roll = -0.08 * a; } else { sit(p, a); Object.assign(p.legs.fl, { local: true, x: l * 0.1 * a, y: l * (0.75 + 0.14 * n) * a, z: l * (0.62) * a, bend: (0.2 + 0.7 * n) * a }); p.roll = -0.06 * a; } p.head[2] = 0.18 * a; });
  clip("punch_cross", 0.7, false, (k, p) => { const a = bump(k, 0, 0.3, 0.42, 1), hit = bump(k, 0.22, 0.42, 0.5, 0.85); if (two) { Object.assign(p.wings.r, { open: 1.2 * a, flap: 0.6 - hit, swing: 1.6 * hit, bend: 0.2 }); p.yaw = 0.5 * hit; p.pitch = 0.2 * hit; } else { Object.assign(p.legs.fr, { local: true, x: l * 0.25 * hit, y: l * 0.62 * a, z: l * (0.2 * a + 0.6 * hit), bend: 0.9 * a - 1.3 * hit }); p.pitch = -0.14 * a; p.yaw = 0.22 * hit; p.roll = -0.08 * a; } });
  clip("kick", 0.9, false, (k, p) => { const a = bump(k, 0, 0.34, 0.44, 1), out = bump(k, 0.26, 0.42, 0.48, 0.8); if (two) { Object.assign(p.legs.br, { local: true, y: l * 0.4 * a, z: l * 0.7 * out, bend: 0.6 * a - 1.1 * out }); p.pitch = -0.25 * out; wings(p, { open: a, flap: 0.4 * a }); } else { p.pivot = rig.shoulders; p.pitch = 0.55 * a; p.neck[0] = 0.4 * a; for (const name of hind) Object.assign(p.legs[name], { local: true, y: l * (0.55 * a), z: -l * 0.75 * out + l * 0.1 * a, bend: 0.4 * a + 1.0 * out }); } });
  const hop2 = (k, n) => abs(sin(PI * n * k));
  clip("dance", 1.2, true, (k, p) => { if (two) { p.x = l * 0.3 * w(k, 1); p.y = -l * 0.12 + l * 0.2 * hop2(k, 4); p.roll = -0.16 * w(k, 1); p.yaw = 0.2 * w(k, 1); wings(p, { open: 0.8, flap: 0.5 * w(k, 2), swing: 1 + 0.4 * w(k, 2), bend: 0.6 }); p.neck[0] = 0.22 * w(k, 2); } else { rear(p, 1); p.x = l * 0.16 * w(k, 1); p.y += l * 0.1 * hop2(k, 4) - l * 0.06; p.roll = -0.12 * w(k, 1); p.yaw = 0.16 * w(k, 1); p.legs.fl.y += l * 0.25 * w(k, 1); p.legs.fr.y -= l * 0.25 * w(k, 1); p.head[2] = 0.18 * w(k, 1); for (const name of hind) p.legs[name].y = max(0, sideOf(name) * w(k, 1)) * l * 0.16; } sway(p, k, 2, 0.3); }, 0);
  clip("prance", 1, true, (k, p) => { walkLegs(p, k, two ? { bl: 0, br: 0.5 } : TROT, 0.5, l * 0.06, l * 0.42, 1.2); p.y = -l * 0.06 + l * 0.1 * hop2(k, 2); p.neck[0] = -0.14 + 0.08 * w(k, 2); p.head[0] = 0.16; p.roll = 0.05 * w(k, 1); sway(p, k, 1, 0.25, -0.05); wings(p, { open: 0.5, flap: 0.4 * w(k, 2), swing: 0.5 * w(k, 1), bend: 0.6 }); });
  clip("wiggle", 0.9, true, (k, p) => { p.y = -l * 0.12; p.hips[1] = 0.42 * w(k, 1); p.hips[2] = 0.14 * w(k, 1); p.spine[1] = -0.75 * w(k, 1); p.neck[1] = 0.45 * w(k, 1, -0.1); p.x = l * 0.1 * w(k, 1); sway(p, k, 1, 0.5); wings(p, { open: 0.5 + 0.3 * w(k, 1), flap: 0.2, swing: 0.6 * w(k, 1), bend: 0.8 }); });
  clip("spin", 1.4, true, (k, p) => { p.yaw = TAU * k; for (const name of rig.names) { const [x, , z] = rig.toes[name], a = p.yaw, turned = [x * cos(a) + z * sin(a), -x * sin(a) + z * cos(a)]; Object.assign(p.legs[name], { x: turned[0] - x, z: turned[1] - z, y: max(0, sin(TAU * (k * 6 + (TROT[name] ?? 0)))) * l * 0.18, bend: 0.2 }); } p.y = -l * 0.12; p.spine[1] = two ? 0 : 0.75; p.neck[1] = 0.6; p.head[2] = -0.2; p.tail.forEach((one) => { one[1] = -0.35; }); wings(p, { open: 0.9, flap: 0.2 * w(k, 6) }); });
  clip("bounce", 0.7, true, (k, p) => { const a = sin(PI * k); p.y = l * (-0.24 + 0.85 * a); if (a > 0.3) tuck(p, ease(a, 0.3, 1) * 0.55); p.spine[0] = 0.12 * w(k, 1, 0.25); p.neck[0] = 0.12 * w(k, 1); wings(p, { open: 0.8 * a, flap: 0.6 * w(k, 2), swing: a, bend: 0.5 }); p.tail.forEach((one) => { one[0] = 0.12 * w(k, 1); }); });
  clip("shake", 1.6, false, (k, p) => { const a = bump(k, 0, 0.15, 0.7, 1), n = sin(TAU * k * 14) * a; p.y = -l * 0.08 * a; p.roll = 0.17 * n; p.spine[2] = -0.4 * n; p.neck[2] = 0.5 * n; p.head[2] = 0.35 * n; p.neck[0] = 0.2 * a; p.tail.forEach((one, i) => { one[1] = 0.3 * sin(TAU * k * 14 - i) * a; }); wings(p, { open: 0.4 * a, flap: 0.5 * n, swing: 0.2 * n }); });
  clip("scratch", 2, false, (k, p) => { const a = bump(k, 0, 0.2, 0.84, 1), n = sin(TAU * k * 16) * a; if (two) { Object.assign(p.legs.bl, { local: true, x: 0, y: l * 0.8 * a, z: l * (0.5 + 0.08 * n) * a, bend: -0.4 * a }); p.roll = 0.14 * a; p.neck[0] = 0.5 * a; wings(p, { open: 0.4 * a }); } else { sit(p, a); p.roll = 0.16 * a; Object.assign(p.legs.bl, { local: true, x: D * 0.2 * a, y: l * (0.72 + 0.1 * n) * a, z: (span * 0.72 + l * 0.04 * n) * a, bend: -0.7 * a }); p.neck[1] = 0.35 * a; p.neck[2] = 0.5 * a; p.head[2] = 0.3 * a; } });
  clip("howl", 2.6, false, (k, p) => { const a = bump(k, 0, 0.25, 0.8, 1); if (!two) sit(p, a); p.neck[0] -= 0.75 * a; p.head[0] -= (0.75 + 0.04 * w(k, 8)) * a; wings(p, { open: 0.7 * a, flap: 0.3 * a }); });
  clip("beg", 2.2, false, (k, p) => { const a = bump(k, 0, 0.2, 0.82, 1); if (two) { sit(p, a * 0.5); wings(p, { open: 0.5 * a, flap: 0.4 * w(k, 6) * a, swing: 1.3 * a, bend: 1 * a }); } else { rear(p, a, 74); p.y -= rig.hips[1] * 0.42 * a; for (const name of hind) Object.assign(p.legs[name], { x: sideOf(name) * D * 0.12 * a, z: l * 0.34 * a, bend: -1.05 * a }); for (const name of front) p.legs[name].y += l * 0.1 * w(k, 6) * a; } p.head[2] = 0.2 * a; });
  clip("bow", 2, false, (k, p) => { const a = bump(k, 0, 0.25, 0.75, 1); if (two) { p.pitch = 0.6 * a; p.neck[0] = 0.4 * a; wings(p, { open: 0.7 * a }); } else { p.pivot = rig.hips; p.pitch = asin(clamp((l * 0.62) / span, 0, 0.62)) * a; for (const name of front) Object.assign(p.legs[name], { z: l * 0.5 * a, bend: -1.3 * a }); p.neck[0] = -0.4 * a; p.head[0] = -0.12 * a; } sway(p, k, 6, 0.35 * a, -0.08 * a); });
  clip("stretch", 2.4, false, (k, p) => { const a = bump(k, 0, 0.3, 0.7, 1); if (two) { p.pitch = 0.2 * a; p.neck[0] = -0.4 * a; Object.assign(p.legs.br, { z: -l * 0.8 * a, y: l * 0.2 * a, bend: 0.9 * a }); wings(p, { open: a, flap: -0.3 * a }); } else { p.pivot = rig.hips; p.pitch = asin(clamp((l * 0.5) / span, 0, 0.5)) * a; p.z = -l * 0.2 * a; for (const name of front) Object.assign(p.legs[name], { z: l * 0.6 * a, bend: -1.1 * a }); p.spine[0] = -0.3 * a; p.neck[0] = -0.5 * a; } });
  clip("pounce", 1.1, false, (k, p) => { const down = bump(k, 0, 0.22, 0.3, 0.45), air = sin(PI * clamp((k - 0.34) / 0.44, 0, 1)); p.y = -l * 0.42 * down + l * 1.1 * air; p.z = l * 1.4 * ease(k, 0.34, 0.76) * (1 - ease(k, 0.86, 1)); p.pitch = -0.4 * bump(k, 0.3, 0.45, 0.5, 0.62) + 0.45 * bump(k, 0.55, 0.68, 0.72, 0.9); if (air > 0.05) tuck(p, air * 0.6); wings(p, { open: air, flap: 0.6 * w(k, 5) * air, swing: air, bend: 0.3 }); });
  clip("eat", 3, true, (k, p) => { if (rig.winged) { const a = 0.5 + 0.5 * w(k, 3); headDown(p, 0.55 + 0.45 * ease(a, 0.4, 0.8), R * 0.8); p.pitch = 0.35; } else { headDown(p, 0.97 + 0.03 * w(k, 6)); p.head[1] = 0.12 * w(k, 2); } sway(p, k, 1, 0.2); });
  clip("laugh", 2.4, false, (k, p) => { const a = bump(k, 0, 0.12, 0.85, 1), n = w(k, 12) * a; p.neck[0] = -0.3 * a + 0.06 * n; p.head[0] = -0.2 * a + 0.12 * n; p.y = -l * (0.05 + 0.025 * n) * a; p.spine[0] = 0.05 * n; sway(p, k, 6, 0.3 * a); wings(p, { open: 0.3 * a, flap: 0.3 * n, swing: 0.5 * a, bend: 0.8 * a }); });
  clip("backflip", 1.3, false, (k, p) => { const down = bump(k, 0, 0.16, 0.2, 0.3) + bump(k, 0.8, 0.88, 0.9, 1), air = sin(PI * clamp((k - 0.2) / 0.62, 0, 1)); p.y = -l * 0.35 * down + (l * 1.5 + D * 1.3) * air; p.pitch = -TAU * ease(k, 0.22, 0.8); if (air > 0.02) tuck(p, min(1, air * 1.4) * 0.8); wings(p, { open: air, flap: 0.2 }); });
  clip("sideflip", 1.3, false, (k, p) => { const down = bump(k, 0, 0.16, 0.2, 0.3) + bump(k, 0.8, 0.88, 0.9, 1), air = sin(PI * clamp((k - 0.2) / 0.62, 0, 1)); p.y = -l * 0.35 * down + (l * 1.2 + D * 1.2) * air; p.roll = TAU * ease(k, 0.22, 0.8); if (air > 0.02) tuck(p, min(1, air * 1.4) * 0.6, 0.1); wings(p, { open: air * 0.6, flap: 0 }); });
  clip("cartwheel", 2, false, (k, p) => { const a = bump(k, 0.02, 0.24, 0.76, 0.98); p.y = (rig.D * 0.52 - rig.middle[1]) * a; p.roll = TAU * ease(k, 0.12, 0.88); for (const name of rig.names) p.legs[name] = { x: 0, y: l * 0.28 * a, z: l * 0.08 * a, bend: 0.8 * a + 0.3 * w(k, 4), toe: 0, local: true }; p.neck[1] = 0.3 * a; wings(p, { open: 0.3 * a, flap: 0 }); });
  clip("breakdance", 3, false, (k, p) => { const a = bump(k, 0, 0.12, 0.88, 1); p.roll = PI * a; p.y = (rig.D * 0.55 - rig.middle[1]) * a; p.yaw = TAU * 3 * ease(k, 0.1, 0.9); for (const name of rig.names) p.legs[name] = { x: sideOf(name) * l * 0.2 * a, y: l * (0.15 + 0.12 * w(k, 6, TROT[name] ?? 0)) * a, z: l * 0.12 * w(k, 6, 0.25) * a, bend: 0.5 * a, toe: 0, local: true }; p.neck[0] = -0.3 * a; wings(p, { open: a, flap: 0 }); });
  clip("handstand", 3, false, (k, p) => { const a = bump(k, 0, 0.2, 0.8, 1); if (two) { p.pitch = PI * a; p.y = (arms ? long(sub(rig.rest[id.hand_l], rig.rest[id.upperarm_l])) * 0.95 + l * 0.12 - 2 * rig.middle[1] + rig.rest[id.upperarm_l][1] : (rig.rest[id.head][1] - rig.middle[1] * 1.05) * 0.9) * a; for (const name of hind) p.legs[name] = { x: sideOf(name) * l * 0.2 * a, y: l * 0.1 * w(k, 6, sideOf(name) * 0.25) * a, z: 0, bend: 0.3 * a, toe: 0, local: true }; wings(p, { open: (arms ? 2.75 : 1) * a, flap: -0.2 }); } else { p.pivot = rig.shoulders; p.pitch = rad(82) * a; p.y = -l * 0.02 * a; p.neck[0] = -0.9 * a; p.head[0] = -0.3 * a; for (const name of hind) p.legs[name] = { x: 0, y: l * (0.12 + 0.14 * w(k, 5, sideOf(name) * 0.25)) * a, z: -l * 0.2 * a, bend: 0.5 * a, toe: 0, local: true }; p.legs.fl.z = l * 0.05 * w(k, 4) * a; } });
  clip("robot", 3, true, (k, p) => { const q = (n) => Math.round(n * 2) / 2; p.neck[1] = 0.45 * q(w(k, 1)); p.neck[0] = 0.25 * q(w(k, 2)); p.y = -l * 0.1 * abs(q(w(k, 2))); for (const [i, name] of rig.names.entries()) p.legs[name].y = l * 0.26 * max(0, q(w(k, 2, i * 0.25))); wings(p, { open: abs(q(w(k, 2))), flap: 0.5 * q(w(k, 1)), swing: 1, bend: q(w(k, 2)) }); });
  clip("hit_chest", 0.4, false, (k, p) => { const a = bump(k, 0, 0.2, 0.3, 1); p.z = -l * 0.1 * a; p.pitch = -0.12 * a; p.neck[0] = 0.35 * a; p.y = -l * 0.1 * a; });
  clip("hit_head", 0.45, false, (k, p) => { const a = bump(k, 0, 0.2, 0.3, 1); p.neck[1] = 0.6 * a; p.head[2] = 0.4 * a; p.neck[0] = -0.2 * a; });

  // People's movements that mean something else for an animal.
  const SAME = { chicken: "eat", macarena: "prance", russian: "bounce", windmill: "breakdance", charleston: "prance", twist: "wiggle", mickey: "bounce", lambada: "wiggle", walk_formal: "walk", idle_torch: "idle", driving: "sitting_idle", interact: "punch_cross", fixing_kneeling: "scratch", pickup_table: "punch_cross", pistol_aim_neutral: "idle", pistol_idle: "idle", pistol_shoot: "hit_chest", punch_enter: "punch_cross", punch_jab: "punch_cross", spell_enter: "punch_cross", spell_exit: "punch_cross", spell_idle: "beg", spell_shoot: "punch_cross" };
  let all = 0;
  for (const one of list) { one.at = all; all += one.frames; }
  const q = new Int16Array(all * BONES.length * 4), p = new Float32Array(all * 3);
  list.forEach((one, i) => { for (let n = 0; n < one.frames; n += 1) { const pose = rig.fresh(); poses[i](one.loop ? n / one.frames : n / (one.frames - 1), pose); rig.solve(pose); rig.write(q, p, one.at + n); } });
  for (const [name, like] of Object.entries(SAME)) list.push({ ...list.find((one) => one.name === like), name });
  return { fps: FPS, bones: BONES, parents: PARENTS, height: rig.rest[id.pelvis][1], list, q, p };
};
