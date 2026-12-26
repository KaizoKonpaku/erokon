// You: walking, swimming, flying, carrying, sitting, driving, and the camera that follows.
import * as THREE from "./lib/three.js";
import { Actor } from "./actor.js";
import { groundAt } from "./land.js";
import * as noise from "./noise.js";
import { Vacuum } from "./vacuum.js";

const V = THREE.Vector3;
const { clamp, lerp } = THREE.MathUtils;
const DOWN = new V(0, -1, 0);
const towards = (from, to, rate) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, rate);

export class Player extends Actor {
  constructor(world, kit, inputs, camera) {
    super(world, kit);
    Object.assign(this, { inputs, camera, isPlayer: true, look0: 0, eyeYaw: Math.PI, pitch: -0.12, zoom: 3.6, zoomNow: 3.6, tool: "hands", flying: false, swimming: false, seat: null, emoting: null, carrying: null, riding: null, kick: 0, coyote: 0, orbit: null, focus: new V(), hand: 0, lastEmote: "dance", pokeOnly: false });
    this.speeds = Object.fromEntries(kit.moves.list.map(({ name, speed }) => [name, speed]));
    this.vacuum = new Vacuum(world, this);
  }

  get eyeWay() { const c = Math.cos(this.pitch); return new V(Math.sin(this.eyeYaw) * c, Math.sin(this.pitch), Math.cos(this.eyeYaw) * c); }
  get size() { return this.person.scale.x; }
  get busy() { return Boolean(this.seat || this.riding || this.held); }

  setTool(tool) {
    this.tool = tool;
    if (tool !== "hands") this.drop();
    this.letGoSoft();
    this.vacuum.show(tool === "vacuum" && !this.busy);
    this.onTool?.(tool);
  }

  emote(name) {
    if (this.ragdoll || this.riding || this.held) return;
    this.leaveSeat();
    this.lastEmote = name;
    this.emoting = name;
    const { loop } = this.animator.clips[name];
    this.animator.play(name, { again: true, then: loop || name === "death01" ? null : () => { this.emoting = null; } });
    if (name === "laugh") noise.talk(this.look.voice, 5);
  }

  stopEmote() { this.emoting = null; }
  onFlop() { this.leaveSeat(); this.drop(); this.letGoSoft(); this.flying = false; this.emoting = null; this.vacuum.stop(); }

  // ---- things in reach
  findNear() {
    const { world } = this, front = new V(Math.sin(this.eyeYaw), 0, Math.cos(this.eyeYaw)), middle = this.middle();
    let best = null, least = Infinity;
    const offer = (spot, reach, what) => {
      const to = spot.clone().sub(middle), far = to.length();
      if (far > reach + this.r) return;
      const score = far - to.setY(0).normalize().dot(front) * 0.9 + (what.later ?? 0);
      if (score < least) { least = score; best = what; }
    };
    for (const person of world.people) if (person !== this && !person.held && !person.ragdoll) offer(person.middle(), 2.2, { person, text: "talk", more: "edit them" });
    for (const thing of world.things) {
      if (thing.stored || thing.swallowing) continue;
      const spot = new V().copy(thing.body.translation());
      if (thing.use) offer(spot, thing.reach ?? 2.4, { thing, text: thing.useText });
      else if (thing.radio) offer(spot, 2, { thing, text: "next song" });
      else if (thing.seat) offer(spot, 1.7 + (thing.half?.x ?? 0) * 0.5, { thing, text: "sit", more: "pick it up" });
      else if (!thing.fixed) offer(spot, 1.5 + thing.round, { thing, text: "pick it up", carry: true, later: 0.5 });
    }
    return best;
  }

  use(more = false) {
    if (this.riding) { this.riding.exit(); return; }
    if (this.seat) { this.leaveSeat(); return; }
    if (this.carrying) { this.drop(); return; }
    const near = this.findNear();
    if (!near) return;
    if (near.person) { if (more) this.onEdit?.(near.person); else near.person.talk(this); return; }
    const { thing } = near;
    if (thing.use) thing.use(this);
    else if (thing.radio) { noise.nextTune(); this.onSay?.(noise.musicOn() ? "music on" : "music off"); }
    else if (thing.seat && !more) this.sit(thing);
    else this.carry(thing);
  }

  carry(thing) { this.setTool("hands"); this.carrying = thing; thing.body.setGravityScale(0, true); noise.click(); this.animator.over("push", { hold: true, speed: 0 }); }
  drop(speed) {
    const thing = this.carrying;
    if (!thing) return;
    this.carrying = null;
    this.animator.over(null);
    if (thing.gone || thing.stored) return;
    thing.body.setGravityScale(1, true);
    if (speed) { thing.body.setLinvel(speed, true); thing.by = this.vacuum.owner; }
  }

  sit(thing) {
    this.drop();
    this.emoting = null;
    this.seat = thing;
    this.vacuum.show(false);
    this.collider.setSensor(true);
    this.animator.play("sitting_enter", { then: () => this.animator.play("sitting_idle") });
  }
  leaveSeat() {
    const thing = this.seat;
    if (!thing) return;
    this.seat = null;
    this.collider.setSensor(false);
    const turn = new THREE.Quaternion().copy(thing.body.rotation()), out = new V(0, 0, (thing.half?.z ?? 0.3) + 0.4).applyQuaternion(turn);
    this.teleport(this.at.clone().add(out).setY(Math.max(this.at.y + 0.1, groundAt(this.at.x + out.x, this.at.z + out.z))));
    this.vacuum.show(this.tool === "vacuum");
  }

  // ---- hands
  punch() {
    this.hand += 1;
    this.animator.over(this.hand % 2 ? "punch_jab" : "punch_cross", { fade: 0.07, speed: 1.35 });
    this.emoting = null;
    noise.swing();
    this.yaw = this.eyeYaw;
    const way = this.eyeWay, from = this.middle();
    this.later = { in: 0.16, run: () => {
      const power = 5 * this.size;
      let landed = false;
      for (const person of [...this.world.people]) {
        if (person === this || person.held) continue;
        const to = person.middle().sub(from);
        if (to.length() < 1.5 * this.size + person.r && to.normalize().dot(way) > 0.45) { person.flop(way.clone().multiplyScalar(power).setY(2.4 * this.size)); landed = true; }
      }
      for (const thing of this.world.things) {
        if (thing.fixed || thing.stored) continue;
        const spot = new V().copy(thing.body.translation()), to = spot.clone().sub(from);
        if (to.length() < 1.4 * this.size + thing.round && to.normalize().dot(way) > 0.35) { thing.body.applyImpulseAtPoint(way.clone().setY(way.y + 0.25).multiplyScalar(Math.min(thing.mass, 60 * this.size) * power * 1.3), spot.addScaledVector(way, -thing.round * 0.5), true); thing.by = this.vacuum.owner; landed = true; }
      }
      for (const soft of this.world.softs) if (soft.centre.distanceTo(from) < soft.size * 0.7 + 1.2) { soft.kick(from.clone().addScaledVector(way, 1), way.clone().multiplyScalar(13), soft.size * 0.45); noise.squish(); landed = true; }
      if (landed) { noise.punch(); this.kick = 0.6; this.onRumble?.(0.6); }
    } };
  }

  // Takes hold of a squishy thing, to pull it about.
  grabSoft() {
    const from = this.camera.position, way = this.eyeWay, ray = new THREE.Raycaster(from, way, 0, this.zoomNow + 9 * this.size);
    for (const soft of this.world.softs) soft.mesh.geometry.computeBoundingSphere();
    const [hit] = ray.intersectObjects([...this.world.softs].map((soft) => soft.mesh), false);
    if (!hit) return false;
    const { soft } = hit.object.userData;
    if (!soft.grab(hit.point)) return false;
    this.softHold = { soft, far: hit.distance };
    noise.squish(0.8);
    this.animator.over("push", { hold: true, speed: 0 });
    return true;
  }
  letGoSoft() {
    if (!this.softHold) return;
    this.softHold.soft.held = null;
    this.softHold.soft.wake();
    this.softHold = null;
    this.animator.over(null);
    noise.squish(1.2);
  }

  // Where the middle of the screen points.
  target(far = 70) {
    const way = this.eyeWay, from = this.camera.position.clone().addScaledVector(way, this.zoomNow * 0.9);
    const hit = this.world.look(from, way, far, (collider) => { const owner = this.world.owners.get(collider.handle); return owner?.person === this || owner === this.carrying; });
    return hit?.at ?? from.addScaledVector(way, far);
  }

  update(delta, real) {
    const { inputs, world } = this;
    if (this.later) { this.later.in -= delta; if (this.later.in <= 0) { this.later.run(); this.later = null; } }
    this.kick = Math.max(0, this.kick - real * 4);
    this.turnEyes(real);
    this.person.flying = this.flying;

    if (this.updateRagdoll(delta)) {
      if (inputs.on && inputs.hit("jump") && this.ragdoll.time > 0.5) this.stand();
      this.pose(delta);
    } else if (this.held) this.heldUpdate?.(delta);
    else if (this.riding) this.riding.carry(delta);
    else if (this.seat) this.sitStill(delta);
    else this.act(delta, real);

    this.person.live(delta, world.time, Math.hypot(this.speed.x, this.speed.z));
    if (this.tool === "vacuum" && this.vacuum.out) {
      this.person.updateMatrixWorld(true);
      this.vacuum.aim(this.target());
      const pulling = inputs.on && inputs.held("act") && !this.ragdoll, blowing = inputs.on && inputs.held("second") && !this.ragdoll;
      if (pulling) this.vacuum.suck(delta); else if (blowing) this.vacuum.blow(delta); else { this.vacuum.wait = 0; if (this.vacuum.strength) this.vacuum.stop(); }
      const { pull } = world.land.shared;
      pull.value.set(this.vacuum.from.x, this.vacuum.from.y, this.vacuum.from.z, pulling ? this.vacuum.strength : blowing ? -1 : 0);
    } else world.land.shared.pull.value.w = 0;
    this.vacuum.update(delta);
    this.placeCamera(real);
  }

  turnEyes(real) {
    const { inputs } = this;
    if (this.orbit) return;
    this.eyeYaw -= inputs.look.x;
    this.pitch = clamp(this.pitch - inputs.look.y, -1.45, 1.35);
    this.zoom = clamp(this.zoom * (1 + inputs.zoom * 0.14), 0.35, 16);
    if (inputs.hit("camera")) this.zoom = this.zoom < 0.6 ? 3.6 : this.zoom < 5 ? 8 : 0.35;
    // With only arrows or a remote, the camera swings round behind you by itself.
    const { x } = inputs.move;
    if (x && performance.now() - inputs.lastLook > 1400) this.eyeYaw -= x * real * 1.5;
  }

  sitStill(delta) {
    const { inputs, seat } = this;
    if (seat.gone || seat.stored || (inputs.on && (inputs.hit("jump") || Math.hypot(inputs.move.x, inputs.move.y) > 0.5))) { this.leaveSeat(); return; }
    const turn = new THREE.Quaternion().copy(seat.body.rotation()), front = new V(0, 0, 1).applyQuaternion(turn);
    this.yaw = Math.atan2(front.x, front.z);
    const hips = this.person.kit.moves.height * this.person.fit * this.size * 0.5;
    this.at.copy(seat.body.translation()).addScaledVector(new V(0, 1, 0).applyQuaternion(turn), seat.seatHeight).addScaledVector(front, 0.32 * this.size);
    this.at.y -= hips * 1.0;
    this.body.setNextKinematicTranslation({ x: this.at.x, y: this.at.y + this.tall / 2, z: this.at.z });
    this.pose(delta);
  }

  act(delta, real) {
    const { inputs, world, size } = this, going = Math.sqrt(size);
    const { x, y } = inputs.move, push = Math.hypot(x, y), sin = Math.sin(this.eyeYaw), cos = Math.cos(this.eyeYaw);
    const way = new V(-cos * x - sin * y, 0, sin * x - cos * y);
    const sea = this.sea(), deep = sea - this.at.y;
    const floor = groundAt(this.at.x, this.at.z);
    const wasSwimming = this.swimming;
    this.swimming = !this.flying && floor < sea && deep > this.tall * (wasSwimming ? 0.6 : 0.72);
    if (this.swimming && !wasSwimming && this.speed.y < -3) { noise.splash(1); world.bits.burst(new V(this.at.x, sea, this.at.z), 40, { speed: 3, up: 5, spread: 0.6, colour: [0.85, 0.93, 0.96], size: 0.13, fall: 9, life: 1 }); }

    if (inputs.hit("fly")) { this.flying = !this.flying; this.emoting = null; if (this.flying) { this.speed.y = 3; noise.jump(); } }
    if (inputs.hit("flop")) { this.flop(this.speed.clone().add(new V(Math.sin(this.yaw) * 2, 2.5, Math.cos(this.yaw) * 2))); this.pose(delta); return; }
    if (inputs.hit("dance")) { if (this.emoting) this.stopEmote(); else this.emote(this.lastEmote); }
    if (push > 0.1 || inputs.hit("jump")) this.emoting = this.emoting && this.animator.clips[this.emoting].loop === false && push < 0.1 ? this.emoting : null;

    const running = inputs.held("run"), slow = inputs.held("slowly") || push < 0.5, crouched = inputs.held("down") && this.ground;
    const acting = this.tool === "vacuum" || Boolean(this.carrying) || Boolean(this.softHold);
    let animation = this.look.idle, rate = 1;

    if (this.flying || this.swimming) {
      const fast = (this.flying ? (running ? 26 : 11) : running ? 4.4 : 2.6) * going, eye = this.eyeWay;
      const want = new V(eye.x * -y - cos * x, eye.y * -y, eye.z * -y + sin * x).multiplyScalar(fast);
      if (inputs.held("jump")) want.y += fast * 0.7;
      if (inputs.held("down")) want.y -= fast * 0.7;
      if (this.swimming) { const float = deep - this.tall * 0.8; if (!inputs.held("down") && want.y > -0.5) want.y = clamp(float * 4, -1, 3) + (inputs.held("jump") && float < 0.25 ? 5.5 : 0); }
      this.speed.lerp(want, Math.min(1, delta * (this.flying ? 3.5 : 3)));
      const pace = this.speed.length();
      animation = pace > 1 ? "swim" : "swim_idle";
      rate = this.flying ? 0.25 : clamp(pace / 2, 0.7, 1.8);
      if (push > 0.1) this.yaw = towards(this.yaw, Math.atan2(want.x, want.z), delta * 6);
      else if (acting) this.yaw = towards(this.yaw, this.eyeYaw, delta * 8);
      const tilt = this.flying && pace > 2 ? clamp(-this.speed.y / Math.max(3, pace), -0.8, 0.8) * 0.7 : 0;
      this.lean = lerp(this.lean, tilt, Math.min(1, delta * 5));
      if (this.flying && this.look.back === "jetpack") { noise.keep("air", 0.12, 500); const back = this.person.bone.spine_03.getWorldPosition(new V()); world.bits.add(back.x, back.y - 0.4, back.z, 0, -4, 0, { colour: [0.7, 0.7, 0.7], alpha: 0.25, size: 0.15, grow: 0.8, life: 0.6 }); }
      this.move(delta);
      if (this.flying && this.ground && this.speed.y < 0 && !inputs.held("jump") && inputs.held("down")) this.flying = false;
    } else {
      this.lean = lerp(this.lean, 0, Math.min(1, delta * 10));
      const top = (crouched ? 1.4 : slow ? 1.5 : running ? 6.8 : 3.9) * going * (this.carrying ? clamp(120 / this.carrying.mass, 0.45, 1) : 1) * (deep > 0.4 ? 0.65 : 1);
      const grip = this.ground ? 11 : 2.2, want = way.clone().multiplyScalar(top);
      this.speed.x = lerp(this.speed.x, want.x, Math.min(1, delta * grip));
      this.speed.z = lerp(this.speed.z, want.z, Math.min(1, delta * grip));
      this.speed.y -= world.gravity * delta * (this.speed.y < 0 ? 1.25 : 1);
      this.coyote = this.ground || this.onSoft ? 0.12 : this.coyote - delta;
      if (inputs.hit("jump") && this.coyote > 0) { this.speed.y = (this.onSoft ? 9.5 : 5.3) * going; this.coyote = 0; this.ground = false; noise.jump(); if (this.onSoft) noise.boing(0.7); this.emoting = null; }
      const falling = this.move(delta);
      const spring = this.ground && this.standingOn()?.spring;
      if (spring) { this.speed.y = Math.max(spring, Math.min(17, -falling * 1.04 + 1.2)); this.ground = false; noise.boing(1); spring.onBounce?.(); }
      else if (this.ground && falling < -14.5 * going && !this.onSoft) { noise.thud(8); this.flop(new V(this.speed.x, 1, this.speed.z)); this.pose(delta); return; }
      else if (this.ground && falling < -5) { noise.step("stone", 2.2); this.animator.over("jump_land", { fade: 0.08, speed: 1.6 }); }

      const pace = Math.hypot(this.speed.x, this.speed.z), shown = pace / size;
      if (acting || this.punching) this.yaw = towards(this.yaw, this.eyeYaw, delta * 14);
      else if (push > 0.1) this.yaw = towards(this.yaw, Math.atan2(way.x, way.z), delta * 11);
      if (!this.ground && this.airTime > 0.14 && !this.onSoft) { animation = "jump"; }
      else if (shown > 0.25) {
        const { walk } = this.look, special = !["walk", "walk_formal"].includes(walk);
        if (crouched) { animation = "crouch"; rate = shown / 1.1; }
        else if (special && !running) { animation = walk; rate = clamp(shown / Math.max(0.6, this.speeds[walk] ?? 1), 0.6, 2.4); }
        else if (shown < 2.3) { animation = walk === "walk_formal" ? walk : "walk"; rate = clamp(shown / 1.15, 0.6, 2); }
        else if (shown < 5) { animation = "jog"; rate = clamp(shown / 3.1, 0.7, 1.6); }
        else { animation = "sprint"; rate = clamp(shown / 5, 0.8, 1.7); }
        // Walking backwards while looking ahead.
        if (acting && way.dot(new V(Math.sin(this.yaw), 0, Math.cos(this.yaw))) < -0.3) rate *= -1;
      } else if (crouched) animation = "crouch_idle";
      this.steps(delta, pace, running ? 1.4 : 1);
    }

    if (this.emoting) animation = null;
    if (animation) this.animator.play(animation, { speed: rate, fade: animation === "jump" ? 0.12 : 0.22 });
    this.aimPitch = acting ? -this.pitch : 0;
    if (this.tool === "vacuum" && !this.emoting) this.animator.over("pistol_aim_neutral", { hold: true }); else if (this.animator.upper?.clip.name === "pistol_aim_neutral") this.animator.over(null);
    this.pose(delta);
    if (this.carrying) this.holdThing(delta);
    if (this.tool === "hands" && inputs.on) this.handsWork();
  }

  handsWork() {
    const { inputs } = this;
    if (this.softHold) {
      if (!inputs.held("act")) { this.letGoSoft(); return; }
      this.softHold.soft.held?.target.copy(this.camera.position).addScaledVector(this.eyeWay, this.softHold.far);
    } else if (inputs.hit("act")) {
      if (this.carrying) { const way = this.eyeWay; noise.swing(); const heavy = clamp(60 / this.carrying.mass, 0.4, 1); this.drop(way.multiplyScalar(17 * heavy * Math.sqrt(this.size)).setY(way.y + 2.5)); this.animator.over("punch_cross", { fade: 0.07, speed: 1.4 }); }
      else if (!this.grabSoft()) this.punch();
    }
    if (inputs.hit("second") && this.carrying) this.drop();
  }

  holdThing(delta) {
    const thing = this.carrying;
    if (thing.gone || thing.stored) { this.carrying = null; this.animator.over(null); return; }
    const way = this.eyeWay, to = this.at.clone().setY(this.at.y + this.tall * 0.62).addScaledVector(way, 0.75 * this.size + thing.round), { body } = thing;
    to.sub(body.translation()).multiplyScalar(13);
    if (to.length() > 60) { this.drop(); return; }
    body.setLinvel(to.clampLength(0, 22).add(this.speed), true);
    const spin = body.angvel(), hold = Math.max(0, 1 - delta * 9);
    body.setAngvel({ x: spin.x * hold, y: spin.y * hold, z: spin.z * hold }, true);
    if (this.inputs.held("turn")) body.setAngvel({ x: 0, y: 2.4, z: 0.6 }, true);
  }

  standingOn() {
    const hit = this.world.look(this.at.clone().setY(this.at.y + 0.2), DOWN, 0.5, (collider) => this.world.owners.get(collider.handle)?.person === this);
    return hit?.owner;
  }

  placeCamera(real) {
    const { camera, world } = this, ease = (rate) => 1 - Math.exp(-real * rate);
    if (this.orbit) { this.orbitCamera(real); return; }
    const zoom = this.riding ? Math.max(this.zoom, 4.5) : this.zoom, first = zoom < 0.6 && !this.ragdoll;
    this.zoomNow = lerp(this.zoomNow, first ? 0 : zoom * Math.max(0.7, this.size), ease(10));
    const head = this.riding ? this.at.clone().setY(this.at.y + this.tall * 0.75) : this.headAt();
    this.focus.x = lerp(this.focus.x, head.x, ease(26)); this.focus.z = lerp(this.focus.z, head.z, ease(26)); this.focus.y = lerp(this.focus.y, head.y, ease(this.ground ? 12 : 22));
    if (this.focus.distanceTo(head) > 6) this.focus.copy(head);
    const way = this.eyeWay, side = new V(-Math.cos(this.eyeYaw), 0, Math.sin(this.eyeYaw));
    const from = (first ? head : this.focus).clone();
    if (first) { this.person.bone.head.getWorldPosition(from); from.y += 0.075 * this.size; from.addScaledVector(new V(Math.sin(this.eyeYaw), 0, Math.cos(this.eyeYaw)), 0.1 * this.size); }
    else if (this.tool !== "hands" && !this.riding) from.addScaledVector(side, 0.42 * this.size);
    this.person.bone.head.scale.setScalar(first ? 0.001 : 1);
    let far = this.zoomNow;
    if (far > 0.1) {
      const hit = world.look(from, way.clone().negate(), far + 0.25, (collider) => { const owner = world.owners.get(collider.handle); return Boolean(owner && (owner.person || owner === this.carrying || owner === this.riding?.thing || owner === this.seat || !owner.fixed)); });
      if (hit) { far = Math.max(0.15, hit.far - 0.22); this.zoomNow = Math.min(this.zoomNow, far + 0.6); }
    }
    camera.position.copy(from).addScaledVector(way, -far);
    const floor = groundAt(camera.position.x, camera.position.z) + 0.18;
    if (camera.position.y < floor) camera.position.y = floor;
    const shake = this.kick * 0.02 + (this.vacuum.strength > 0 && this.inputs.held("act") && this.tool === "vacuum" ? 0.0035 : 0);
    const look = camera.position.clone().add(way);
    if (shake) look.add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake));
    camera.lookAt(look);
    const fast = clamp((this.speed.length() - 6) / 22, 0, 1), fov = 58 + fast * 20;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, ease(6)); camera.updateProjectionMatrix(); }
    world.stage.grade.uniforms.streak.value = fast;
  }

  // Used while editing and taking photos: the camera goes round one person.
  orbitCamera(real) {
    const { orbit, inputs, camera } = this, ease = 1 - Math.exp(-real * 9), who = orbit.who ?? this;
    orbit.yaw -= inputs.look.x * 1.6;
    orbit.pitch = clamp(orbit.pitch + inputs.look.y * 1.3, -0.5, 1.2);
    orbit.zoom = clamp(orbit.zoom * (1 + inputs.zoom * 0.12), 0.35, 5);
    orbit.high = lerp(orbit.high ?? orbit.toHigh, orbit.toHigh, ease);
    orbit.far = lerp(orbit.far ?? orbit.toFar, orbit.toFar, ease);
    const size = who.person.scale.x, rest = who.tall * orbit.high, far = orbit.far * size * orbit.zoom;
    const at = who.at.clone().setY(who.at.y + rest);
    if (orbit.follow) at.copy(who.person.bone.head.getWorldPosition(new V()));
    const around = who.yaw + orbit.yaw, c = Math.cos(orbit.pitch);
    camera.position.set(at.x + Math.sin(around) * c * far, at.y + Math.sin(orbit.pitch) * far, at.z + Math.cos(around) * c * far);
    camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.15);
    const aside = new V(-Math.cos(around), 0, Math.sin(around)).multiplyScalar(orbit.aside * far * -0.5);
    camera.lookAt(at.x + aside.x, at.y + (orbit.up ?? 0) * far, at.z + aside.z);
    camera.position.y += (orbit.up ?? 0) * far * 0;
    const fov = orbit.fov ?? 32;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, ease); camera.updateProjectionMatrix(); }
    this.person.bone.head.scale.setScalar(1);
    this.world.stage.grade.uniforms.streak.value = 0;
  }
}
