// Someone in a room: you, a friend on another screen, or a bot. They run about, hold slingshots, get shot and get back up.
import { limbsOf, wearLimbs } from "../suck/actor.js";
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import * as noise from "../suck/noise.js";
import { shapeNamed } from "./flight.js";
import { CLIPS, FLYING, FOOT, LIMP, LOADED } from "./pack.js";
import { Model } from "./people.js";

const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0);
const { clamp, lerp } = THREE.MathUtils;
const round = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const towards = (from, to, rate) => from + round(from, to) * Math.min(1, rate);

// Bends an arm so its hand gets to a spot. out is where the elbow points.
const reach = (upper, lower, hand, to, out, amount) => {
  const a = new V().setFromMatrixPosition(upper.matrixWorld), b = new V().setFromMatrixPosition(lower.matrixWorld), c = new V().setFromMatrixPosition(hand.matrixWorld), one = a.distanceTo(b), two = b.distanceTo(c), way = to.clone().sub(a), far = clamp(way.length(), Math.abs(one - two) + 0.01, (one + two) * 0.995);
  way.normalize();
  const along = (one * one - two * two + far * far) / (2 * far), off = Math.sqrt(Math.max(0, one * one - along * along)), elbow = a.clone().addScaledVector(way, along).addScaledVector(out.clone().addScaledVector(way, -out.dot(way)).normalize(), off), end = a.clone().addScaledVector(way, far);
  const turn = (bone, from, goal) => {
    const outer = bone.parent.getWorldQuaternion(new Q()), by = new Q().setFromUnitVectors(from.normalize(), goal.normalize());
    bone.quaternion.slerp(outer.clone().invert().multiply(by).multiply(outer).multiply(bone.quaternion), amount);
    bone.updateWorldMatrix(false, true);
  };
  turn(upper, b.sub(a), elbow.clone().sub(a));
  const bend = new V().setFromMatrixPosition(lower.matrixWorld);
  turn(lower, new V().setFromMatrixPosition(hand.matrixWorld).sub(bend), end.sub(bend));
};

export class Runner extends Model {
  constructor(world, kit, poser, { id, name, here }) {
    super(world, kit, poser, `room${id}`, { name, look: null, spot: { x: 0, z: 0, yaw: 0, size: 1, move: "idle", shape: shapeNamed("dive") } });
    Object.assign(this, { number: id, called: name, here, wish: { way: new V(), run: false, jump: false }, emoting: null, dash: null, tired: 0, safe: 0, coyote: 0, using: false, sling: null, swimming: false, snaps: [], late: 40, behind: 120, seen: FOOT, limp: null, out: false });
  }
  get name() { return this.called; }
  get standing() { return !this.state && !this.ragdoll && !this.limp && !this.out; }
  get lying() { return Boolean(this.ragdoll || this.limp); }
  // Long legs are quicker, but nobody is hopelessly slow.
  get quick() { const { person } = this, size = person.scale.x; return person.isAnimal ? clamp(Math.sqrt(((person.legs ?? this.look.shape.legs) * size) / 0.75), 0.75, 1.35) : clamp(Math.sqrt(size * (person.grown ?? 1)), 0.65, 1.7); }
  // Nothing about a room is kept in the settings of the game you play alone.
  save() {}
  forget() {}
  keepLook() { this.spot.size = this.look.size; this.onLook?.(this.look); }
  middle() { return this.limp || this.state === "flying" ? this.at.clone() : super.middle(); }
  headAt(out = new V()) { return this.lying || this.state ? this.person.bone.head.getWorldPosition(out) : super.headAt(out); }
  onStand() { this.safe = 0.7; }
  flop(speed, time) { if (!this.here || this.out) return; Object.assign(this, { using: false, dash: null, emoting: null }); this.animator.over(null); super.flop(speed, time); }
  hit(thing) { if (!this.here || this.out || this.stayPut) return; if (this.safe > 0) { if (thing.limb) this.onMiss?.(); return; } super.hit(thing); }

  // ---- doing things
  emote(name) {
    if (!this.standing || this.using || !this.animator.clips[name]) return;
    const { loop } = this.animator.clips[name];
    this.emoting = { name, loop };
    this.animator.play(name, { again: true, then: loop || name === "death01" ? null : () => { this.emoting = null; } });
    if (name === "laugh" || name === "wave") this.say(3, 0.5);
    else if (name === "howl") this.say(1, 0.9);
  }
  // Out of the way, quickly. Nothing can touch you for a moment.
  roll() {
    if (!this.standing || this.using || this.tired > 0 || !this.ground || this.swimming) return;
    const { way } = this.wish, moving = way.length() > 0.2, dir = moving ? way.clone().normalize() : new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), side = moving ? round(this.yaw, Math.atan2(dir.x, dir.z)) : 0;
    const name = Math.abs(side) < 0.8 ? "roll" : Math.random() < 0.5 ? "cartwheel" : "sideflip";
    Object.assign(this, { dash: { way: dir, left: 0.56, name }, tired: 1.15, safe: 0.42, emoting: null });
    this.animator.play(name, { again: true, fade: 0.08, speed: this.animator.clips[name].length / 0.62 });
    noise.jump();
  }
  punch() {
    if (!this.standing || this.using || this.swimming || this.swung > 0) return false;
    this.swung = 0.42;
    this.emoting = null;
    if (this.person.isAnimal) { this.emoting = { name: "punch_cross" }; this.animator.play("punch_cross", { again: true, fade: 0.08, speed: 1.5, then: () => { this.emoting = null; } }); } else this.animator.over(Math.random() < 0.5 ? "punch_jab" : "punch_cross", { fade: 0.07, speed: 1.35 });
    noise.swing();
    return true;
  }
  takeHold(sling) { Object.assign(this, { using: true, sling, emoting: null, dash: null }); if (!this.person.isAnimal) this.animator.over("push", { hold: true, speed: 0 }); }
  letGo() { if (!this.using) return; this.using = false; this.animator.over(null); }
  // Both hands on the pouch, as far as their arms reach.
  pose(delta) { super.pose(delta); this.grasp(delta); }
  grasp(delta) {
    const { person, sling } = this, able = !person.isAnimal || person.hands, holds = this.using && sling?.visible && able && !this.lying && !this.state;
    this.grip = lerp(this.grip ?? 0, holds ? 1 : 0, 1 - Math.exp(-delta * 11));
    if (this.grip < 0.02 || !sling || !able || this.lying || this.state) return;
    const { bone } = person, { pouch, big, front } = sling, across = new V(front.z, 0, -front.x);
    person.updateWorldMatrix(true, true);
    for (const [side, sign] of [["l", 1], ["r", -1]]) reach(bone[`upperarm_${side}`], bone[`lowerarm_${side}`], bone[`hand_${side}`], pouch.clone().addScaledVector(across, sign * 0.13 * big).addScaledVector(front, -0.09 * big).setY(pouch.y - 0.05 * big), across.clone().multiplyScalar(sign).setY(-0.55), this.grip);
  }

  // ---- on their own feet
  standAbout(delta) {
    this.safe = Math.max(0, this.safe - delta);
    this.tired = Math.max(0, this.tired - delta);
    this.swung = Math.max(0, (this.swung ?? 0) - delta);
    if (this.using && this.sling) this.behindSling(delta); else this.roam(delta);
  }
  behindSling(delta) {
    const { sling, animator } = this, spot = sling.standAt(), dx = spot.x - this.at.x, dz = spot.z - this.at.z, gap = Math.hypot(dx, dz), pace = Math.min(6, gap * 9), part = gap > 0.001 ? pace / gap : 0;
    this.speed.set(dx * part, this.speed.y - 9.81 * delta, dz * part);
    this.move(delta);
    this.yaw = towards(this.yaw, sling.yaw, delta * 12);
    if (pace > 0.35) { const [name, rate] = this.gaitFor(pace); animator.play(name, { speed: rate * (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz < 0 ? -1 : 1) }); } else animator.play("idle");
  }
  roam(delta) {
    const { wish, world, animator, quick } = this, push = this.stayPut ? 0 : Math.min(1, wish.way.length()), sea = this.sea(), deep = sea - this.at.y, wet = this.swimming;
    let name = this.rest, rate = 1, fade = 0.22;
    this.swimming = groundAt(this.at.x, this.at.z) < sea && deep > this.tall * (wet ? 0.6 : 0.72);
    if (this.swimming && !wet && this.speed.y < -3) { noise.splash(1); world.bits.burst(new V(this.at.x, sea, this.at.z), 40, { speed: 3, up: 5, spread: 0.6, colour: [0.85, 0.93, 0.96], size: 0.13, fall: 9, life: 1 }); }
    if (push > 0.1 || wish.jump || this.swimming) this.emoting = null;
    if (this.dash) {
      const { dash } = this, fast = 8.2 * quick * Math.min(1, dash.left * 5);
      dash.left -= delta;
      this.speed.set(dash.way.x * fast, this.speed.y - 9.81 * delta, dash.way.z * fast);
      this.move(delta);
      if (dash.name === "roll") this.yaw = towards(this.yaw, Math.atan2(dash.way.x, dash.way.z), delta * 16);
      if (dash.left <= 0) this.dash = null;
      wish.jump = false;
      return;
    }
    if (this.swimming) {
      const fast = (wish.run ? 4.2 : 2.7) * quick, float = deep - this.tall * 0.8;
      this.speed.lerp(new V(wish.way.x * fast, clamp(float * 4, -1, 3) + (wish.jump && float < 0.25 ? 5.5 : 0), wish.way.z * fast), Math.min(1, delta * 3));
      this.move(delta);
      const pace = Math.hypot(this.speed.x, this.speed.z);
      name = pace > 0.6 ? "swim" : "swim_idle";
      rate = clamp(pace / 2, 0.7, 1.8);
    } else {
      const top = (push < 0.5 ? 1.5 : wish.run ? 6.7 : 4.2) * quick * (deep > 0.4 ? 0.65 : 1), grip = Math.min(1, delta * (this.ground ? 11 : 2.6)), way = push > 0.02 ? wish.way.clone().normalize() : new V();
      this.speed.x = lerp(this.speed.x, push > 0.02 ? way.x * top : 0, grip);
      this.speed.z = lerp(this.speed.z, push > 0.02 ? way.z * top : 0, grip);
      this.speed.y -= world.gravity * delta * (this.speed.y < 0 ? 1.25 : 1);
      this.coyote = this.ground ? 0.12 : this.coyote - delta;
      if (wish.jump && this.coyote > 0 && !this.stayPut) { this.speed.y = 5.3 * Math.max(0.85, quick); this.coyote = 0; this.ground = false; noise.jump(); }
      const falling = this.move(delta), pace = Math.hypot(this.speed.x, this.speed.z);
      if (this.ground && falling < -15) { noise.thud(8); this.flop(new V(this.speed.x, 1, this.speed.z)); return; }
      if (this.ground && falling < -5) { noise.step("stone", 2); if (!this.person.isAnimal) animator.over("jump_land", { fade: 0.08, speed: 1.6 }); }
      if (push > 0.1) this.yaw = towards(this.yaw, Math.atan2(way.x, way.z), delta * 11);
      else if (wish.face !== undefined && wish.face !== null) this.yaw = towards(this.yaw, wish.face, delta * 8);
      if (!this.ground && this.airTime > 0.14) { name = "jump"; fade = 0.12; } else if (pace > 0.3) [name, rate] = this.gaitFor(pace);
      this.steps(delta, pace, (wish.run ? 1.4 : 1) * this.near);
    }
    wish.jump = false;
    if (!this.emoting) animator.play(name, { speed: rate, fade });
  }
  // How loud their feet are from where the camera is.
  get near() { return clamp(5 / Math.max(1, this.at.distanceTo(this.world.stage.camera.position)), 0, 1); }
  gaitFor(pace) {
    if (this.person.isAnimal) return super.gaitFor(pace);
    const shown = pace / (this.person.scale.x * (this.person.grown ?? 1)), { walk } = this.look;
    if (!["walk", "walk_formal"].includes(walk) && shown < 5) return [walk, clamp(shown / Math.max(0.6, this.animator.clips[walk]?.speed ?? 1), 0.6, 2.6)];
    if (shown < 2.3) return [walk === "walk_formal" ? walk : "walk", clamp(shown / 1.15, 0.6, 2)];
    return shown < 5.2 ? ["jog", clamp(shown / 3.1, 0.7, 1.7)] : ["sprint", clamp(shown / 5, 0.8, 1.7)];
  }
  // In the air you can steer a little.
  fly(delta) {
    const { thing, flight, wish } = this;
    if (flight.time > 0.12 && !flight.hit && wish.way.lengthSq() > 0.01) { const v = thing.body.linvel(); thing.body.setLinvel({ x: v.x + wish.way.x * 10 * delta, y: v.y, z: v.z + wish.way.z * 10 * delta }, true); }
    super.fly(delta);
  }

  update(delta, now) {
    if (!this.look || !this.collider) return;
    this.person.visible = !this.out || this.lying;
    if (this.here) super.update(delta); else this.mirror(delta, now);
  }

  // ---- what the others need to know
  tell(time) {
    const { ragdoll, state, thing, animator, number: id } = this;
    if (ragdoll) return { id, state: LIMP, time, at: ragdoll.parts[0].body.translation(), limbs: ragdoll.parts.map(({ body }) => body.rotation()) };
    if (state === "flying" && thing) return { id, state: FLYING, time, at: thing.body.translation(), turn: thing.body.rotation() };
    // Behind their own slingshot, or sitting in it.
    const top = animator.playing.at(-1), own = Boolean(this.sling) && (this.using || (state === "loaded" && this.inside === id));
    return { id, state: state === "loaded" ? LOADED : FOOT, time, at: this.at, yaw: own ? this.sling.yaw : this.yaw, clip: CLIPS.includes(top?.clip.name) ? top.clip.name : "idle", rate: top?.speed, upper: animator.upper?.leaving ? null : animator.upper?.clip.name, pace: Math.hypot(this.speed.x, this.speed.z), using: own, aim: own && this.sling.aim.on ? this.sling.aim : undefined, home: this.inside ?? 0, ground: this.ground, busy: this.stayPut };
  }

  // ---- someone on another screen, as they were a moment ago
  hear(snap, now) {
    const last = this.snaps.at(-1);
    if (!snap || (last && snap.time <= last.time) || Math.abs(now - snap.time) > 20000) return;
    this.snaps.push(snap);
    if (this.snaps.length > 40) this.snaps.shift();
    const late = Math.max(0, now - snap.time);
    this.late = late > this.late ? lerp(this.late, late, 0.5) : lerp(this.late, late, 0.05);
  }
  mirror(delta, now) {
    const { snaps, person, animator } = this;
    this.behind = lerp(this.behind, clamp(this.late + 72, 90, 500), Math.min(1, delta * 2));
    if (!snaps.length) { this.pose(delta); person.live(delta, this.world.time, 0); return; }
    // Always a little late, so there is a next moment to move towards.
    const time = now - this.behind;
    while (snaps.length > 1 && snaps[1].time <= time) snaps.shift();
    const a = snaps[0], next = snaps[1], same = next && next.state === a.state && Math.hypot(...a.at.map((n, i) => n - next.at[i])) < 5, b = same ? next : a, k = same ? clamp((time - a.time) / (b.time - a.time), 0, 1) : 0;
    this.moment = a;
    this.stayPut = a.busy;
    if (a.state !== this.seen) this.turnInto(a);
    const at = new V(...a.at).lerp(new V(...b.at), k);
    if (same) this.speed.set(...a.at.map((n, i) => ((b.at[i] - n) / Math.max(1, b.time - a.time)) * 1000)); else this.speed.multiplyScalar(0.8);
    if (a.state === FOOT) {
      this.at.copy(at);
      this.yaw = a.yaw + round(a.yaw, b.yaw) * k;
      this.using = a.using;
      this.ground = a.ground;
      const name = animator.clips[a.clip] ? a.clip : "idle";
      if (animator.now !== name) animator.play(name, { speed: a.rate, fade: name === "jump" ? 0.12 : 0.2 }); else animator.playing.at(-1).speed = a.rate;
      if (a.upper !== this.upperWas) { this.upperWas = a.upper; if (animator.clips[a.upper]) animator.over(a.upper, a.upper === "push" ? { hold: true, speed: 0 } : { fade: 0.08, speed: 1.35 }); else animator.over(null); }
      this.body.setNextKinematicTranslation({ x: at.x, y: at.y + this.tall / 2, z: at.z });
      if (!this.swimming) this.steps(delta, a.pace, this.near);
      this.pose(delta);
    } else if (a.state === LIMP) {
      this.at.copy(at);
      const { limp } = this, from = new Q(), to = new Q();
      a.limbs.forEach((limb, i) => { limp.turns[i]?.copy(from.fromArray(limb)).slerp(to.fromArray(b.limbs[i] ?? limb), k); });
      wearLimbs(person, at, (i) => limp.turns[limp.order.indexOf(i)], limp.worlds);
    } else if (a.state === FLYING) {
      const turn = new Q(...a.turn).slerp(new Q(...b.turn), k);
      this.at.copy(at);
      super.pose(delta);
      person.quaternion.copy(turn);
      person.position.copy(at).sub(this.box.centre.clone().applyQuaternion(turn));
    } else super.pose(delta);
    person.live(delta, this.world.time, a.pace ?? this.speed.length());
  }
  turnInto({ state, yaw, at }) {
    const { person } = this, wasLimp = this.limp;
    this.seen = state;
    this.limp = null;
    if (state === LIMP) {
      const { bones } = person.kit.moves, order = limbsOf(person).map(([name]) => bones.indexOf(name));
      this.free();
      this.limp = { order, turns: order.map(() => new Q()), worlds: person.bones.map(() => new Q()) };
      person.mood.open = 0.7;
    } else if (state === LOADED) { if (this.state !== "loaded") this.load(); }
    else if (state === FLYING) { if (!this.box || this.state !== "loaded") this.reshape(); this.settle(); this.state = "flying"; this.flight = { time: 1, hit: false, slow: 0 }; Object.assign(person.mood, { open: 1, up: 0.8, sad: 0 }); }
    else {
      this.free();
      Object.assign(person.mood, { open: 0, up: 0, sad: 0 });
      if (wasLimp) {
        // Getting up starts from however they were lying.
        this.spin.setFromAxisAngle(UP, yaw);
        person.bones.forEach((bone, i) => bone.quaternion.toArray(this.before, i * 4));
        person.bone.pelvis.quaternion.clone().premultiply(this.spin.clone().invert()).toArray(this.before, 4 * person.kit.moves.bones.indexOf("pelvis"));
        this.hipsFrom = Math.max(0.05, this.at.y - at[1]);
        this.getting = 1;
        this.animator.play("idle", { fade: 0.01, again: true });
      }
    }
    this.collider.setSensor(state !== FOOT);
  }
}
