// Someone who stands, walks, falls over and gets back up. The player and everyone else are one of these.
import * as THREE from "./lib/three.js";
import { Animator } from "./animator.js";
import { groundAt, seaAt } from "./land.js";
import * as noise from "./noise.js";
import { Person } from "./person.js";
import { QueryFilterFlags, RAPIER } from "./world.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const UP = new V(0, 1, 0);

// [bone, joined to, where it ends, how thick, how heavy, bends one way only]
const LIMBS = [
  ["pelvis", null, "spine_02", 0.125, 13], ["spine_02", "pelvis", "neck_01", 0.135, 24], ["head", "spine_02", null, 0.1, 5],
  ...["l", "r"].flatMap((s) => [
    [`upperarm_${s}`, "spine_02", `lowerarm_${s}`, 0.048, 2.6], [`lowerarm_${s}`, `upperarm_${s}`, `hand_${s}`, 0.042, 2.2, "elbow"],
    [`thigh_${s}`, "pelvis", `calf_${s}`, 0.075, 9], [`calf_${s}`, `thigh_${s}`, `foot_${s}`, 0.055, 5, "knee"],
  ]),
];

export const limbsOf = (person) => person.floppy ?? LIMBS;
// Moves the bones to where the limbs ended up. turnOf gives the turn of a limb, by the number of its bone.
export const wearLimbs = (person, hips, turnOf, worlds) => {
  const { parents, bones } = person.kit.moves, back = new Q(), rest = person.joints[bones.indexOf("pelvis")];
  person.quaternion.identity();
  person.position.set(hips.x - rest.x * person.scale.x, hips.y - rest.y * person.scale.x, hips.z - rest.z * person.scale.x);
  person.bones.forEach((bone, i) => {
    const parent = parents[i] < 0 ? null : worlds[parents[i]], turn = turnOf(i);
    if (turn) {
      worlds[i].copy(turn);
      bone.quaternion.copy(worlds[i]);
      if (parent) bone.quaternion.premultiply(back.copy(parent).invert());
    } else {
      worlds[i].copy(bone.quaternion);
      if (parent) worlds[i].premultiply(parent);
    }
  });
  person.bone.pelvis.position.copy(rest);
};

class Ragdoll {
  constructor(actor, speed) {
    const { person, world } = actor, { physics } = world, size = person.scale.x, names = person.kit.moves.bones;
    this.actor = actor;
    this.time = 0;
    this.still = 0;
    person.updateMatrixWorld(true);
    this.worlds = person.bones.map(() => new Q());
    this.parts = [];
    const byBone = new Map(), spot = new V(), turn = new Q(), stretch = new V();
    const joint = (name) => person.joints[names.indexOf(name)];
    for (const limb of limbsOf(person)) {
      const [name, parent, end, thick, heavy, bend, off = [0, 0, 0]] = limb;
      const i = names.indexOf(name);
      person.bone[name].matrixWorld.decompose(spot, turn, stretch);
      const body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(spot.x, spot.y, spot.z).setRotation(turn).setLinvel(speed.x, speed.y, speed.z).setAngularDamping(3.2).setLinearDamping(0.12).setCcdEnabled(true));
      const along = end ? (Array.isArray(end) ? new V(...end) : joint(end).clone().sub(joint(name))).multiplyScalar(size) : new V(0, 0.1 * size, 0.01);
      const long = along.length(), r = thick * size;
      // Solid things tumble on their own corners.
      const lump = limb.hull && RAPIER.ColliderDesc.convexHull(limb.hull.map((n) => n * size));
      const shape = lump ? lump : end ? RAPIER.ColliderDesc.capsule(Math.max(0.01, long / 2 - r * 0.6), r).setRotation(new Q().setFromUnitVectors(UP, along.clone().normalize())) : RAPIER.ColliderDesc.ball(r);
      const collider = physics.createCollider((lump ? shape : shape.setTranslation(along.x / 2 + off[0] * size, along.y / 2 + off[1] * size, along.z / 2 + off[2] * size)).setMass(heavy * size).setFriction(0.8).setRestitution(0.05), body);
      const part = { i, body, collider, r, name };
      this.parts.push(part);
      byBone.set(name, { part, at: spot.clone(), turn: turn.clone() });
      world.owners.set(collider.handle, { person: actor, limb: part, mass: heavy, fixed: false, stuff: "wood", mesh: person, body });
      if (parent) {
        const from = byBone.get(parent), anchor = spot.clone().sub(from.at).applyQuaternion(from.turn.clone().invert());
        let data;
        if (bend) {
          const axis = bend.axis ? new V(...bend.axis) : bend === "knee" ? new V(1, 0, 0) : along.clone().cross(new V(0, 0, 1)).normalize();
          data = RAPIER.JointData.revolute(anchor, { x: 0, y: 0, z: 0 }, axis);
          data.limitsEnabled = true;
          data.limits = bend.limits ?? [-0.05, 2.3];
        } else data = RAPIER.JointData.spherical(anchor, { x: 0, y: 0, z: 0 });
        physics.createImpulseJoint(data, from.part.body, body, true).setContactsEnabled(false);
      }
    }
    this.bodyOf = new Map(this.parts.map((part) => [part.i, part.body]));
  }

  part(name) { return this.parts.find((part) => part.name === name) ?? this.parts[0]; }

  wear() { wearLimbs(this.actor.person, this.parts[0].body.translation(), (i) => this.bodyOf.get(i)?.rotation(), this.worlds); }

  remove() {
    const { world } = this.actor;
    for (const { body, collider } of this.parts) { world.owners.delete(collider.handle); world.physics.removeRigidBody(body); }
  }
}

export class Actor {
  constructor(world, kit) {
    Object.assign(this, { world, person: kit.Form ? new kit.Form(kit) : new Person(kit), animator: new Animator(kit.moves), at: new V(), speed: new V(), yaw: 0, lean: 0, tall: 1.75, r: 0.26, ground: true, airTime: 0, ragdoll: null, getting: 0, stride: 0, held: null });
    this.animator.play("idle");
    const { physics } = world;
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.mover = physics.createCharacterController(0.02);
    this.mover.setMaxSlopeClimbAngle(0.95);
    this.mover.setMinSlopeSlideAngle(1.05);
    this.mover.enableAutostep(0.36, 0.12, true);
    this.mover.enableSnapToGround(0.32);
    this.mover.setApplyImpulsesToDynamicBodies(true);
    this.mover.setCharacterMass(75);
    this.before = new Float32Array(kit.moves.bones.length * 4);
    this.spin = new Q();
    (world.people ??= new Set()).add(this);
  }

  get look() { return this.person.look; }

  async dress(look) {
    const done = await this.person.dress(look);
    if (!done) return done;
    this.fitCapsule();
    const { world, person } = this, wanted = () => !person.parent && !this.gone && !this.held;
    if (wanted()) { await world.stage?.warm(person); if (wanted()) world.scene.add(person); }
    return done;
  }

  fitCapsule() {
    const { world, person } = this;
    const r = person.round ? Math.min(person.tall * 0.46, person.round * person.scale.x) : Math.min(person.tall * 0.3, 0.25 * person.scale.x);
    if (Math.abs(this.tall - person.tall) < 0.02 && Math.abs(this.r - r) < 0.01 && this.collider) return;
    this.tall = person.tall;
    this.r = r;
    if (this.collider) { world.owners.delete(this.collider.handle); world.physics.removeCollider(this.collider, false); }
    this.collider = world.physics.createCollider(RAPIER.ColliderDesc.capsule(this.tall / 2 - this.r, this.r).setFriction(0.2).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(200).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT), this.body);
    world.owners.set(this.collider.handle, { person: this, mass: person.mass ?? 75, fixed: true, stuff: "wood", mesh: person, body: this.body });
    this.teleport(this.at);
  }

  teleport(at) {
    this.at.copy(at);
    this.body.setTranslation({ x: at.x, y: at.y + this.tall / 2, z: at.z }, true);
  }

  // The heaviest part of someone who has fallen over.
  get trunk() { const { ragdoll, person } = this; return ragdoll ? ragdoll.parts[person.core ? 0 : 1].body : null; }
  middle() {
    const { trunk, person: { core, scale } } = this;
    if (trunk && core) return new V(...core).multiplyScalar(scale.x).applyQuaternion(trunk.rotation()).add(trunk.translation());
    return trunk ? new V().copy(trunk.translation()) : this.at.clone().setY(this.at.y + this.tall * 0.6);
  }

  headAt(out = new V()) {
    if (this.person.isAnimal) return this.person.bone.head.getWorldPosition(out);
    if (!this.ragdoll) return out.copy(this.at).setY(this.at.y + this.tall * 0.9);
    return out.copy(this.ragdoll.part("head").body.translation());
  }

  sea() { return seaAt(this.at.x, this.at.z, this.world.land.shared.time.value); }

  // Walks by speed, sliding along walls and up steps.
  move(delta) {
    const step = this.speed.clone().multiplyScalar(delta);
    const far = Math.hypot(this.at.x, this.at.z);
    if (far > 178) { step.x -= (this.at.x / far) * (far - 178) * delta * 4; step.z -= (this.at.z / far) * (far - 178) * delta * 4; }
    this.mover.computeColliderMovement(this.collider, step, QueryFilterFlags.EXCLUDE_SENSORS, this.groups, (other) => { const owner = this.world.owners.get(other.handle); return !owner || (owner.person ? !owner.limb && owner.person !== this && !this.ghost : owner !== this.carrying && !owner.swallowing); });
    const done = this.mover.computedMovement(), falling = this.speed.y;
    this.at.add(done);
    this.ground = this.mover.computedGrounded();
    const floor = groundAt(this.at.x, this.at.z);
    if (this.at.y < floor - 0.02) { this.at.y = floor; this.ground = true; }
    if (this.ground && this.speed.y < 0) this.speed.y = -0.5;
    if (step.y > 0 && done.y < step.y * 0.4) this.speed.y = Math.min(this.speed.y, 0.2);
    this.airTime = this.ground ? 0 : this.airTime + delta;
    this.body.setNextKinematicTranslation({ x: this.at.x, y: this.at.y + this.tall / 2, z: this.at.z });
    return falling;
  }

  flop(speed = new V(), time = 1.6) {
    if (this.held || this.gone || !this.collider) return;
    if (this.ragdoll) { for (const { body } of this.ragdoll.parts) { const v = body.linvel(); body.setLinvel({ x: v.x + speed.x * 0.6, y: v.y + speed.y * 0.6, z: v.z + speed.z * 0.6 }, true); } this.ragdoll.time = 0; return; }
    this.onFlop?.();
    this.pose(0);
    this.ragdoll = new Ragdoll(this, speed.clone().add(this.speed));
    this.ragdoll.least = time;
    this.collider.setSensor(true);
    this.person.mood.open = 0.7;
    this.speed.set(0, 0, 0);
    if (Math.random() < 0.7) this.say(1);
  }

  // People talk, animals do whatever animals do.
  say(words = 4, loud = 0.6) { if (this.look?.call) noise.call(this.look.call, this.look.voice, loud); else noise.talk(this.look?.voice, words); }

  hit(thing) {
    if (this.ragdoll) return;
    const v = thing.was.clone();
    if (v.length() > 3.5) this.flop(v.multiplyScalar(Math.min(1, thing.mass / 40)).setY(2));
  }

  stand() {
    const hips = this.ragdoll.parts[0].body, at = new V().copy(hips.translation());
    const facing = new V(0, 0, 1).applyQuaternion(hips.rotation()), up = new V(0, 1, 0).applyQuaternion(hips.rotation());
    this.yaw = Math.abs(facing.y) > 0.6 ? Math.atan2(up.x, up.z) * 1 + (facing.y > 0 ? Math.PI : 0) : Math.atan2(facing.x, facing.z);
    this.spin.setFromAxisAngle(UP, this.yaw);
    this.person.bones.forEach((bone, i) => bone.quaternion.toArray(this.before, i * 4));
    this.person.bone.pelvis.quaternion.clone().premultiply(this.spin.clone().invert()).toArray(this.before, 4 * this.person.kit.moves.bones.indexOf("pelvis"));
    const hit = this.world.look(at.clone().setY(at.y + 0.2), new V(0, -1, 0), 3, (collider) => this.world.owners.get(collider.handle)?.person === this);
    const floor = Math.max(groundAt(at.x, at.z), hit ? hit.at.y : -99);
    this.hipsFrom = at.y - floor;
    this.ragdoll.remove();
    this.ragdoll = null;
    this.collider.setSensor(false);
    this.teleport(at.setY(floor + 0.02));
    this.getting = 1;
    this.person.mood.open = 0;
    this.animator.play("idle", { fade: 0.01, again: true });
    this.onStand?.();
  }

  // Puts the current movement on the bones.
  pose(delta) {
    const { person, animator } = this;
    if (this.ragdoll) { this.ragdoll.wear(); return; }
    animator.update(delta);
    if (this.aimPitch) {
      // Bends the back, so the arms point where the camera looks.
      const s = Math.sin(this.aimPitch / 4), c = Math.cos(this.aimPitch / 4);
      for (const name of ["spine_02", "spine_03"]) {
        const i = person.kit.moves.bones.indexOf(name) * 4, [x, y, z, w] = animator.pose.subarray(i, i + 4);
        animator.pose.set([c * x + s * w, c * y - s * z, c * z + s * y, c * w - s * x], i);
      }
    }
    person.wear(animator.pose, animator.place);
    person.position.copy(this.at);
    person.quaternion.setFromAxisAngle(UP, this.yaw);
    if (this.lean) person.quaternion.multiply(this.spin.setFromAxisAngle(new V(1, 0, 0), this.lean));
    if (this.getting > 0) {
      this.getting = Math.max(0, this.getting - delta / 0.75);
      const t = this.getting * this.getting * (3 - 2 * this.getting), from = new Q();
      person.bones.forEach((bone, i) => bone.quaternion.slerp(from.fromArray(this.before, i * 4), t));
      person.bone.pelvis.position.y += (this.hipsFrom / person.scale.x - person.bone.pelvis.position.y) * t;
    }
  }

  updateRagdoll(delta) {
    const { ragdoll, world } = this;
    if (!ragdoll) return false;
    ragdoll.time += delta;
    let fastest = 0;
    for (const { body } of ragdoll.parts) {
      const v = body.linvel(), p = body.translation(), sea = seaAt(p.x, p.z, world.land.shared.time.value);
      fastest = Math.max(fastest, Math.hypot(v.x, v.y, v.z));
      if (p.y < sea && groundAt(p.x, p.z) < sea) body.applyImpulse({ x: -v.x * body.mass() * delta, y: (12.5 - v.y * 2) * body.mass() * delta, z: -v.z * body.mass() * delta }, true);
      if (p.y < groundAt(p.x, p.z) - 0.6) body.setTranslation({ x: p.x, y: groundAt(p.x, p.z) + 0.3, z: p.z }, true);
    }
    ragdoll.still = fastest < 0.9 ? ragdoll.still + delta : 0;
    const p = ragdoll.parts[0].body.translation();
    this.at.set(p.x, p.y - 0.1, p.z);
    if (!this.stayDown && ragdoll.time > ragdoll.least && (ragdoll.still > 0.35 || ragdoll.time > 7)) this.stand();
    return true;
  }

  // Footsteps in time with the feet.
  steps(delta, pace, loud = 1) {
    if (!this.ground || pace < 0.3) { this.stride = 0.5; return; }
    this.stride += (delta * pace) / (pace > 3 ? 1.35 : 0.78) / this.person.scale.x;
    if (this.stride < 1) return;
    this.stride = 0;
    const { x, y, z } = this.at, wet = y < 0.35;
    noise.step(wet ? "wet" : Math.hypot(x, z) < 22 || y > groundAt(x, z) + 0.15 ? "stone" : y < 2.1 ? "sand" : "grass", loud);
    if (wet && y < 0.1) this.world.bits.burst(new V(x, 0.05, z), 7, { speed: 1, up: 1.6, colour: [0.85, 0.93, 0.96], size: 0.05, fall: 8, life: 0.5 });
    else if (pace > 5) this.world.bits.burst(new V(x, y + 0.05, z), 3, { speed: 0.5, up: 0.5, colour: [0.75, 0.68, 0.52], alpha: 0.25, size: 0.18, grow: 0.5, life: 0.6 });
  }

  leave() {
    this.gone = true;
    this.ragdoll?.remove();
    this.ragdoll = null;
    this.world.people.delete(this);
    if (this.collider) this.world.owners.delete(this.collider.handle);
    this.world.physics.removeRigidBody(this.body);
    this.world.physics.removeCharacterController(this.mover);
    this.person.dispose();
  }
}
