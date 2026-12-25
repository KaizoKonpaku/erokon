// The people. They stand about, get nervous, get shot, fly through the air and get back up.
import { rumble } from "../controls.js";
import { Actor } from "../suck/actor.js";
import { cleanLook } from "../suck/editor.js";
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import * as noise from "../suck/noise.js";
import { recall, remember } from "../suck/panel.js";
import { RAPIER } from "../suck/world.js";
import { facing, hop, limbLines, Poser, shapeBox, shapeNamed, smooth } from "./flight.js";

const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), ACROSS = new V(1, 0, 0);
const { clamp, degToRad, lerp } = THREE.MathUtils;
// Whatever was shot slips past the slingshot's own handle for a moment.
export const ALL = 0xffffffff, FORK_ONLY = 0x0002ffff;
// What was shot also goes through the round shape people walk about in, because their real arms, legs and heads are checked instead.
export const PAST_FORK = 0x0001fff5, IN_FLIGHT = 0xfffffff7;
const WALKING = 0x0008ffff;
export const any = (list) => list[Math.floor(Math.random() * list.length)];

// What they do when nobody tells them to: [movement, seconds, or 0 for once through].
const BORED = [["wave", 2.4], ["idle_talking", 4], ["laugh", 2.4], ["twist", 3.4], ["mickey", 3], ["chicken", 3.4], ["kick", 0]];
const AIMED_AT = [["laugh", 30], ["mickey", 30], ["idle_talking", 30], ["wave", 30]];
const CHEERS = [["laugh", 2.6], ["wave", 2.2], ["jacks", 2.2], ["mickey", 2.4]];
const SORE = [["punch_jab", 0], ["hit_head", 0], ["kick", 0], ["idle_talking", 2.5]];
const LOOSE = [["upperarm_l", 1, 1], ["upperarm_r", 1, 1], ["lowerarm_l", 0.7, 0.7], ["lowerarm_r", 0.7, 0.7], ["thigh_l", 0.7, 0.3], ["thigh_r", 0.7, 0.3], ["calf_l", 0.8, 0], ["calf_r", 0.8, 0], ["head", 0.5, 0.5]];
// The parts that can be turned by hand, and the joint that is dragged to do it.
export const PARTS = [
  ["head", "head", null], ["neck_01", "neck", "head"], ["spine_01", "back", "neck_01"],
  ["upperarm_l", "left arm", "lowerarm_l"], ["lowerarm_l", "left elbow", "hand_l"], ["hand_l", "left hand", "middle_02_l"],
  ["upperarm_r", "right arm", "lowerarm_r"], ["lowerarm_r", "right elbow", "hand_r"], ["hand_r", "right hand", "middle_02_r"],
  ["thigh_l", "left leg", "calf_l"], ["calf_l", "left knee", "foot_l"], ["foot_l", "left foot", "ball_l"],
  ["thigh_r", "right leg", "calf_r"], ["calf_r", "right knee", "foot_r"], ["foot_r", "right foot", "ball_r"],
];

// Every limb as a line and how thick it is round it.
const LIMBS = [["pelvis", "spine_02", 0.125], ["spine_02", "neck_01", 0.14], ["head", null, 0.115], ...["l", "r"].flatMap((s) => [[`upperarm_${s}`, `lowerarm_${s}`, 0.055], [`lowerarm_${s}`, `hand_${s}`, 0.05], [`thigh_${s}`, `calf_${s}`, 0.08], [`calf_${s}`, `foot_${s}`, 0.06]])];
// The closest two points of two lines.
const closest = (a, b, c, d) => {
  const u = b.clone().sub(a), v = d.clone().sub(c), w = a.clone().sub(c), uu = Math.max(1e-9, u.dot(u)), vv = Math.max(1e-9, v.dot(v)), uv = u.dot(v), wu = w.dot(u), wv = w.dot(v), flat = uu * vv - uv * uv;
  let s = flat > 1e-9 ? clamp((uv * wv - vv * wu) / flat, 0, 1) : 0;
  const t = clamp((uv * s + wv) / vv, 0, 1);
  s = clamp((uv * t - wu) / uu, 0, 1);
  const one = u.multiplyScalar(s).add(a), two = v.multiplyScalar(t).add(c);
  return { far: one.distanceTo(two), one, two };
};

const touching = (world, collider, other) => { let yes = false; world.physics.contactPair(collider, other, (manifold) => { yes ||= manifold.numContacts() > 0; }); return yes; };
// Whether a flying thing is really touching something right now.
const touched = (world, colliders) => { let any = false; for (const collider of colliders) world.physics.contactPairsWith(collider, (other) => { any ||= touching(world, collider, other); }); return any; };

export class Model extends Actor {
  constructor(world, kit, poser, id, { name, spot, look, added = false }) {
    super(world, kit);
    // Somebody whose shape can change gets new movements along with it.
    if (kit.Form) kit.onMoves = (moves) => { this.animator.use(moves); this.poser = new Poser(moves); };
    this.habits = kit.habits ?? { bored: BORED, aimed: AIMED_AT, cheers: CHEERS, sore: SORE };
    Object.assign(this, { id, poser: poser ?? new Poser(kit.moves), first: name, home: look, added, state: "", strain: 0, fear: 0, gaze: { x: 0, y: 0 }, boredIn: 4 + Math.random() * 9, spot: { ...spot, ...recall(`sling-${id}`, {}) } });
    this.spot.shape = { ...shapeNamed("limp"), ...this.spot.shape };
  }
  get groups() { return WALKING; }
  fitCapsule() { super.fitCapsule(); this.collider.setCollisionGroups(WALKING); }

  // ---- where they really are
  limbs() { return limbLines(this.person, this.person.limbs ?? LIMBS); }
  // Which part of them something touches on its way, if any. lines are what flew, moving by step.
  struckBy(lines, step) {
    const middle = this.middle();
    let best = null;
    if (!lines.some(({ a }) => a.distanceTo(middle) < this.tall + step.length() + 1.5)) return null;
    const mine = this.limbs(), high = this.person.isAnimal ? Infinity : mine.find(({ name }) => name === "head").a.y, pieces = Math.max(1, Math.ceil(step.length() / 0.12));
    for (let i = 0; i < pieces && !best; i += 1) for (const line of lines) {
      const off = step.clone().multiplyScalar(i / pieces), a = line.a.clone().add(off), b = line.b.clone().add(off);
      for (const limb of mine) { const gap = closest(a, b, limb.a, limb.b), deep = limb.thick + line.thick - gap.far; if (deep > 0 && (!best || deep > best.deep)) best = { deep, name: limb.name === "spine_02" && Math.max(a.y, b.y) > high ? "head" : limb.name, at: gap.two.lerp(gap.one, limb.thick / Math.max(limb.thick, gap.far)) }; }
    }
    return best;
  }

  get key() { return this.id; }
  get name() { return this.look?.name || this.first; }
  get loaded() { return this.state === "loaded"; }
  get radius() { return this.box ? Math.max(this.box.half.x, this.box.half.y, this.box.half.z) : 0.5; }
  get busy() { return Boolean(this.state || this.ragdoll || this.walking || this.landing || this.dodging || this.getting > 0 || this.stayPut); }
  get standing() { return !this.state && !this.ragdoll; }

  async open() {
    const kept = recall(`sling-look-${this.id}`, null);
    await this.dress({ ...(kept ? this.clean(kept) : this.home), size: this.spot.size });
    this.place();
  }
  clean(look) { const { kit } = this.person; return kit.clean ? kit.clean(look) : cleanLook(look, kit.sliders.list); }
  save() { remember(`sling-${this.id}`, this.spot); }
  keepLook() { this.spot.size = this.look.size; this.save(); return remember(`sling-look-${this.id}`, this.look); }
  forget() { remember(`sling-${this.id}`, null); remember(`sling-look-${this.id}`, null); }

  // ---- in and out of the slingshot
  // How they look this very moment, so the next thing they do can start from here.
  now() {
    const { person } = this, pose = new Float32Array(person.bones.length * 4);
    person.bones.forEach((bone, i) => bone.quaternion.toArray(pose, i * 4));
    return { at: person.getWorldPosition(new V()), turn: person.getWorldQuaternion(new Q()), pose, pelvis: person.bone.pelvis.position.clone(), time: 0 };
  }
  // Lets go of whatever the slingshot was doing with them.
  free() {
    if (this.thing) { this.world.scene.attach(this.person); this.world.remove(this.thing); this.thing = null; }
    Object.assign(this, { state: "", thrown: null, enter: null, blend: null, landing: null, dodging: null, dodgeIn: undefined, acting: null, nervous: false, sore: false, fear: 0, strain: 0 });
  }
  resize() { if (this.look.size !== this.spot.size) { this.person.reshape({ size: this.spot.size }); this.fitCapsule(); } }
  // Back to their spot. With jump, they fly there with a flip.
  place(jump = false) {
    const was = jump && this.person.parent ? this.now() : null;
    this.free();
    if (this.ragdoll) this.stand();
    this.collider.setSensor(false);
    this.getting = 0;
    this.walking = this.sore = false;
    this.resize();
    this.teleport(new V(this.spot.x, groundAt(this.spot.x, this.spot.z) + 0.02, this.spot.z));
    this.speed.set(0, 0, 0);
    this.yaw = degToRad(this.spot.yaw);
    this.animator.play(this.rest);
    Object.assign(this.person.mood, { open: 0, up: 0, sad: 0 });
    if (was && was.at.distanceTo(this.at) > 0.35) this.landing = { ...was, long: clamp(0.45 + was.at.distanceTo(this.at) * 0.022, 0.5, 0.95) };
  }
  get rest() { return this.spot.move === "idle" ? this.look.idle ?? "idle" : this.spot.move; }

  // Into the slingshot, holding their shape.
  load() {
    const was = this.now();
    this.free();
    if (this.ragdoll) { this.ragdoll.remove(); this.ragdoll = null; }
    this.resize();
    this.collider.setSensor(true);
    Object.assign(this, { state: "loaded", getting: 0, walking: false });
    this.speed.set(0, 0, 0);
    this.reshape();
    this.enter = { turn: was.turn, middle: this.box.centre.clone().applyQuaternion(was.turn).add(was.at), time: 0 };
    this.blend = { ...was, long: 0.5 };
  }
  reshape(gently = false) {
    const was = gently ? this.now() : null;
    this.made = this.poser.make(this.spot.shape);
    this.person.wear(this.made.pose, this.made.place);
    this.box = shapeBox(this.person);
    if (was) this.blend = { ...was, long: 0.28 };
  }
  settle() { this.enter = this.blend = null; }
  // Animals lie along the way they face, people stand up in it.
  towards(flies, way) { const turn = facing(flies, way); return this.person.tilt ? turn.multiply(this.person.tilt) : turn; }
  holdAt(centre, way, delta = 0) {
    const { shape } = this.spot, turn = this.towards(shape.flies === "tumbling" ? "belly" : shape.flies, way), middle = centre.clone().addScaledVector(way, Math.min(this.radius, 0.6) * 0.45);
    if (this.enter) {
      this.enter.time += delta / 0.6;
      const t = this.enter.time;
      if (t >= 1) { this.enter = null; this.world.onArrive?.(this); }
      else {
        middle.copy(hop(this.enter.middle, middle, t, 1.5));
        turn.copy(this.enter.turn.clone().slerp(turn, smooth(t))).multiply(new Q().setFromAxisAngle(ACROSS, smooth(t) * Math.PI * 2));
      }
    }
    this.person.quaternion.copy(turn);
    this.person.position.copy(middle).sub(this.box.centre.clone().applyQuaternion(turn));
    this.at.copy(middle);
  }

  // ---- posing by hand
  joints() {
    const { bone, links } = this.person;
    return (links ?? PARTS).map(([name, label, end]) => ({ name, label, bone: bone[name], at: (out) => (Array.isArray(end) ? bone[name].localToWorld(out.set(...end)) : end ? bone[end].getWorldPosition(out) : bone.head.localToWorld(out.set(0, 0.2, 0.02))) }));
  }
  turnOf(name) { return this.spot.shape.turns?.[name] ?? [0, 0, 0]; }
  setTurn(name, turn) {
    const turns = { ...this.spot.shape.turns, [name]: turn };
    if (!turn.some((n) => Math.abs(n) > 0.05)) delete turns[name];
    Object.assign(this.spot.shape, { turns, name: "your own" });
    this.blend = null;
    this.reshape();
  }

  // ---- flying
  launch(speed) {
    const { shape } = this.spot, { world } = this, way = speed.clone().normalize(), side = UP.clone().cross(way).normalize();
    Object.assign(this.person.mood, { open: 1, up: 0.8, sad: 0 });
    if (this.look.call) noise.call(this.look.call, this.look.voice, 1); else noise.scream(this.look.voice, 0.55 + speed.length() * 0.018);
    if (shape.limp) {
      super.flop(speed, 2);
      this.state = "";
      for (const { collider } of this.ragdoll.parts) collider.setCollisionGroups(PAST_FORK);
      this.thrown = { time: 0 };
      return;
    }
    // Flies as one solid shape, then goes floppy when it lands.
    const { half, centre } = this.box, round = shape.curl >= 0.7 ? (half.x + half.y + half.z) / 3 : 0, D = RAPIER.ColliderDesc;
    const body = round ? D.ball(round) : D.roundCuboid(Math.max(0.03, half.x - 0.06), Math.max(0.03, half.y - 0.06), Math.max(0.03, half.z - 0.06), 0.06);
    const room = round ? (4 / 3) * Math.PI * round ** 3 : 8 * half.x * half.y * half.z, holder = new THREE.Group();
    const at = this.person.position.clone().add(centre.clone().applyQuaternion(this.person.quaternion));
    this.thing = world.addBody(holder, [body], at, { turn: this.person.quaternion.clone(), weight: (this.person.mass ?? 72 * this.spot.size ** 3) / room, bounce: shape.rolls ? 0.35 : 0.08, slip: 0.7, label: this.name, half });
    Object.assign(this.thing, { model: this, round: round || half.length() });
    holder.add(this.person);
    this.person.position.copy(centre).negate();
    this.person.quaternion.identity();
    for (const collider of this.thing.colliders) collider.setCollisionGroups(PAST_FORK);
    this.thing.body.setLinvel(speed, true);
    if (shape.flies === "tumbling") this.thing.body.setAngvel(side.multiplyScalar(shape.rolls ? -11 : -7), true);
    this.state = "flying";
    this.flight = { time: 0, hit: false, slow: 0 };
  }
  fly(delta) {
    const { thing, flight, world } = this, { body } = thing, { shape } = this.spot, v = new V().copy(body.linvel()), fast = v.length();
    flight.time += delta;
    if (flight.time > 0.35) for (const collider of thing.colliders) collider.setCollisionGroups(IN_FLIGHT);
    if (flight.time > 0.04 && touched(world, thing.colliders)) flight.hit = true;
    if (flight.time > 0.03 && v.distanceTo(thing.was) > 2.5) flight.hit = true;
    // Until it hits something it stays pointed along its path, like a dart.
    if (!flight.hit && shape.flies !== "tumbling" && fast > 2) { body.setRotation(this.towards(shape.flies, v), true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    flight.slow = fast < 1.2 ? flight.slow + delta : 0;
    this.at.copy(body.translation());
    if (shape.rolls ? flight.slow > 0.35 || flight.time > 5 : flight.hit || flight.time > 6) this.land(v);
  }
  // Goes floppy, wherever they are.
  land(v) {
    const { thing, world } = this;
    thing.mesh.updateMatrixWorld(true);
    world.scene.attach(this.person);
    world.remove(thing);
    this.thing = null;
    super.flop(v, 1.6);
    this.state = "";
    this.thrown = { time: 0.35 };
    for (const { collider } of this.ragdoll.parts) collider.setCollisionGroups(IN_FLIGHT);
    world.onLand?.(this, v);
  }
  // Once they're through the slingshot, floppy people bump into it like anything else.
  tumble(delta) {
    const { thrown, ragdoll } = this;
    thrown.time += delta;
    if (!ragdoll || thrown.time > 4) { this.thrown = null; if (ragdoll) for (const { collider } of ragdoll.parts) collider.setCollisionGroups(ALL); return; }
    if (thrown.time > 0.35 && !thrown.free) { thrown.free = true; for (const { collider } of ragdoll.parts) collider.setCollisionGroups(IN_FLIGHT); }
  }
  flop(speed = new V(), time) {
    if (this.state === "loaded") return;
    if (this.thing) { this.land(new V().copy(this.thing.body.linvel()).add(speed)); return; }
    this.landing = this.dodging = this.acting = null;
    super.flop(speed, time);
  }
  hit(thing) {
    const v = thing.was.clone(), fast = v.length();
    if (this.ragdoll || this.state || fast < 5) return;
    const { world } = this, spot = thing.spot ?? new V().copy(thing.body.translation()), head = thing.limb ? thing.limb === "head" : !this.person.isAnimal && spot.y > this.at.y + this.tall * 0.86;
    // Light ones fly further than heavy ones.
    const light = clamp(Math.sqrt(72 / (this.person.mass ?? 72)), 0.5, 2.2);
    this.flop(v.clone().multiplyScalar(Math.min(0.3 * light, (thing.mass / 30) * light, 0.75)).add(new V(0, 1.6, 0)), 2);
    // The part that got hit goes first, and the rest follows.
    const first = this.ragdoll.parts.find(({ name }) => name === thing.limb) ?? [...this.ragdoll.parts].sort((a, b) => spot.distanceTo(a.body.translation()) - spot.distanceTo(b.body.translation()))[0], now = first.body.linvel();
    first.body.setLinvel({ x: now.x + v.x * 0.3, y: now.y + v.y * 0.3 + 1, z: now.z + v.z * 0.3 }, true);
    this.sore = true;
    world.bits.burst(spot, 16, { speed: 2.4, up: 1.6, spread: 0.15, colour: [0.85, 0.8, 0.72], size: 0.14, grow: 0.8, life: 0.5 });
    noise.punch();
    if (this.look.call) noise.call(this.look.call, Math.min(1, this.look.voice + 0.15), 0.9);
    rumble(0.8);
    world.onHit?.(this, { spot, fast, head });
  }
  onStand() { this.yawGoal = degToRad(this.spot.yaw); this.walking = this.at.distanceTo(new V(this.spot.x, this.at.y, this.spot.z)) > 0.5; }

  // ---- standing about
  // Plays a movement once, or for some seconds, then goes back to what they were doing.
  act([name, seconds]) {
    if (this.busy) return;
    this.acting = { name, left: seconds || this.animator.clips[name].length - 0.1 };
    this.animator.play(name, { again: true });
  }
  cheer() { if (this.nervous) return; this.act(any(this.habits.cheers)); if (this.look?.call && Math.random() < 0.5) this.say(1, 0.35); }
  // Out of the way, if there's time.
  dodge(side) {
    if (this.busy) return;
    this.acting = null;
    this.dodging = { side, left: 0.6 };
    const name = any(["cartwheel", "sideflip"]);
    this.animator.play(name, { again: true, speed: this.animator.clips[name].length / 0.85 });
    this.world.onDodge?.(this);
  }
  standAbout(delta) {
    const { spot, person: { mood }, animator } = this, dx = spot.x - this.at.x, dz = spot.z - this.at.z, gap = Math.hypot(dx, dz);
    const aimed = this.aimedAt && !this.stayPut;
    this.fear = clamp(this.fear + (aimed ? 2.4 : -1.7) * delta, 0, 1);
    Object.assign(mood, { sad: this.fear * 0.7, open: this.fear * 0.25, up: this.fear * 0.5 });
    if (aimed && this.fear > 0.5 && !this.nervous && !this.busy) { this.nervous = true; if (Math.random() < 0.65) this.act(any(this.habits.aimed)); }
    if (this.nervous && this.fear < 0.2) { this.nervous = false; this.acting = null; }
    if (this.dodgeIn !== undefined && (this.dodgeIn -= delta) <= 0) { this.dodgeIn = undefined; this.dodge(Math.random() < 0.5 ? -1 : 1); }
    if (this.dodging) {
      this.dodging.left -= delta;
      this.speed.set(this.dodging.side * 3.4, this.speed.y - 9.81 * delta, 0);
      this.move(delta);
      if (this.dodging.left <= 0) { this.dodging = null; this.walking = true; }
      return;
    }
    // Knocked away, they walk back to where you put them.
    if (this.walking && gap < 0.15) this.walking = false;
    const pace = this.walking && this.getting === 0 ? Math.min(1.35, gap * 2 + 0.3) * Math.sqrt(spot.size) : 0, goal = this.walking ? Math.atan2(dx, dz) : degToRad(spot.yaw);
    this.yaw += Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw)) * Math.min(1, delta * 5);
    this.speed.set(Math.sin(this.yaw) * pace, this.speed.y - 9.81 * delta, Math.cos(this.yaw) * pace);
    this.move(delta);
    if (this.stayPut) return;
    if (this.sore && !this.busy) { this.sore = false; this.act(any(this.habits.sore)); }
    if (this.acting && (this.acting.left -= delta) <= 0) this.acting = null;
    if (spot.move === "idle" && !this.acting && !this.busy && !this.fear && this.world.quiet && (this.boredIn -= delta) <= 0) { this.boredIn = 7 + Math.random() * 14; this.act(any(this.habits.bored)); }
    if (pace > 0.1) { const [name, speed] = this.gaitFor(pace); animator.play(name, { speed }); } else animator.play(this.acting?.name ?? this.rest);
  }

  // Which way of walking goes with a speed, and how fast to play it.
  gaitFor(pace) {
    const { animator: { clips }, person, spot: { size } } = this;
    if (!person.isAnimal) return [this.look.walk ?? "walk", pace / 1.15 / Math.sqrt(size * (person.grown ?? 1))];
    const at = (name) => pace / Math.max(0.05, clips[name].speed * size), name = at("walk") < 1.7 ? "walk" : at("jog") < 1.6 ? "jog" : "sprint";
    return [name, Math.min(2.6, at(name))];
  }

  // ---- how they look right now
  pose(delta) {
    if (this.state && !this.ragdoll) { this.hold(delta); return; }
    super.pose(delta);
    if (this.ragdoll) return;
    if (this.landing) { this.comeBack(delta); return; }
    this.watch(delta);
    if (this.fear > 0.3) this.fidget(this.fear * 0.03, 40);
  }
  hold(delta) {
    const { person, made, blend, spot: { shape } } = this;
    person.wear(made.pose, made.place);
    if (blend) {
      blend.time += delta / blend.long;
      if (blend.time >= 1) this.blend = null;
      else { const t = 1 - smooth(blend.time), from = new Q(); person.bones.forEach((bone, i) => { if (i) bone.quaternion.slerp(from.fromArray(blend.pose, i * 4), t); }); person.bone.pelvis.position.lerp(blend.pelvis, t); }
    }
    if (this.still) return;
    if (this.state === "flying") this.fidget(shape.curl > 0.6 ? 0.03 : shape.flies === "head" ? 0.05 : 0.2, 17);
    else { this.fidget(0.02 + this.strain * 0.05, 4 + this.strain * 22); Object.assign(person.mood, { sad: this.strain * 0.6, open: this.strain > 0.6 ? (this.strain - 0.6) * 1.5 : 0, up: this.strain * 0.6 }); }
  }
  // Small movements, so nobody is ever frozen.
  fidget(amount, quick) {
    const { bone } = this.person, { time } = this.world, turn = new Q(), by = new THREE.Euler();
    LOOSE.forEach(([name, x, z], i) => bone[name].quaternion.premultiply(turn.setFromEuler(by.set(Math.sin(time * quick + i * 1.7) * amount * x, 0, Math.cos(time * quick * 0.83 + i * 2.3) * amount * z))));
  }
  // Their eyes and heads follow whatever is coming.
  watch(delta) {
    const to = this.stayPut || this.walking ? null : this.world.watching, head = this.headAt();
    let x = 0, y = 0;
    if (to) {
      const dx = to.x - head.x, dz = to.z - head.z, side = Math.atan2(dx, dz) - this.yaw;
      y = Math.atan2(Math.sin(side), Math.cos(side));
      x = Math.abs(y) > 2.2 ? 0 : clamp(-Math.atan2(to.y - head.y, Math.hypot(dx, dz)), -0.75, 0.6);
      y = Math.abs(y) > 2.2 ? 0 : clamp(y, -1.15, 1.15);
    }
    const ease = 1 - Math.exp(-delta * 8), { gaze, person } = this, turn = new Q(), by = new THREE.Euler();
    gaze.x = lerp(gaze.x, x, ease);
    gaze.y = lerp(gaze.y, y, ease);
    for (const [name, share] of [["neck_01", 0.4], ["head", 0.6]]) person.bone[name].quaternion.premultiply(turn.setFromEuler(by.set(gaze.x * share, gaze.y * share, 0, "YXZ")));
  }
  // The jump back to their spot. They are already there, it only has to look like it.
  comeBack(delta) {
    const { landing, person } = this;
    landing.time += delta / landing.long;
    if (landing.time >= 1) {
      this.landing = null;
      this.world.bits.burst(this.at, 14, { speed: 1.6, up: 0.7, spread: 0.3, colour: [0.8, 0.74, 0.62], alpha: 0.4, size: 0.16, grow: 0.8, life: 0.6 });
      noise.step("stone", 1.6);
      return;
    }
    const t = landing.time, s = smooth(t), turn = landing.turn.clone().slerp(person.quaternion, s), flip = turn.clone().multiply(new Q().setFromAxisAngle(ACROSS, -s * Math.PI * 2)), middle = new V(0, this.tall / 2, 0), from = new Q();
    person.position.copy(hop(landing.at, person.position, t, 1.9)).add(middle.clone().applyQuaternion(turn)).sub(middle.applyQuaternion(flip));
    person.quaternion.copy(flip);
    person.bones.forEach((bone, i) => { if (i) bone.quaternion.slerp(from.fromArray(landing.pose, i * 4), 1 - s); });
    person.bone.pelvis.position.lerp(landing.pelvis, 1 - s);
  }

  update(delta) {
    if (!this.look || !this.collider) return;
    if (this.state === "flying") this.fly(delta);
    else if (this.state === "loaded") this.speed.set(0, 0, 0);
    else if (!this.updateRagdoll(delta)) this.standAbout(delta);
    if (this.thrown) this.tumble(delta);
    this.pose(delta);
    this.person.live(delta, this.world.time, this.speed.length());
  }
}
