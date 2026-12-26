// What is already on the island when you get there, and the buggy.
import * as THREE from "./lib/three.js";
import { groundAt, PLAZA } from "./land.js";
import { loadThing } from "./models.js";
import * as noise from "./noise.js";
import { partGeometry, partShapes, RAPIER, stuffMaterial } from "./world.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const UP = new V(0, 1, 0);
const paint = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.5, ...options });
const steel = new THREE.MeshPhysicalMaterial({ color: "#b9bdc2", metalness: 1, roughness: 0.3 });
const mesh = (geometry, material, x = 0, y = 0, z = 0, turn = [0, 0, 0]) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.set(...turn); m.castShadow = m.receiveShadow = true; return m; };
const rod = (a, b, r, material) => { const from = new V(...a), to = new V(...b), m = mesh(new THREE.CylinderGeometry(r, r, from.distanceTo(to), 12), material); m.position.copy(from).lerp(to, 0.5); m.quaternion.setFromUnitVectors(UP, to.sub(from).normalize()); return m; };
const on = (x, z, up = 0) => new V(x, groundAt(x, z) + up, z);

const trampoline = (world, x, z, r = 2.1) => {
  const group = new THREE.Group(), h = 0.75, bed = mesh(new THREE.CircleGeometry(r * 0.88, 48).rotateX(-Math.PI / 2), paint("#15161a", { side: THREE.DoubleSide, roughness: 0.8 }), 0, h / 2, 0);
  group.add(bed, mesh(new THREE.TorusGeometry(r * 0.96, 0.1, 14, 64).rotateX(Math.PI / 2).scale(1, 0.6, 1), paint("#2f6fd0"), 0, h / 2, 0));
  for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2; group.add(rod([Math.cos(a) * r, -h / 2, Math.sin(a) * r], [Math.cos(a) * r * 0.98, h / 2, Math.sin(a) * r * 0.98], 0.03, steel)); }
  let dip = 0, rate = 0;
  world.updates.add((delta) => { rate += (-dip * 260 - rate * 7) * delta; dip += rate * delta; bed.position.y = h / 2 + dip; });
  world.addBody(group, [RAPIER.ColliderDesc.cylinder(h / 2, r)], on(x, z, h / 2), { fixed: true, stuck: true, bounce: 1.25, spring: 8.5, label: "trampoline", onBounce() { rate = -3.4; } });
};

const seesaw = async (world, x, z) => {
  const wood = await stuffMaterial("wood", "#e8c9a0"), base = on(x, z, 0.35);
  world.addBody(mesh(partGeometry("tin", [0.5, 0.7, 0.5]), paint("#c23b22")), partShapes("tin", [0.5, 0.7, 0.5]), base, { fixed: true, stuck: true, label: "seesaw" });
  const plank = new THREE.Group().add(mesh(partGeometry("box", [0.6, 0.09, 4.6]), wood));
  for (const side of [-1, 1]) plank.add(mesh(new THREE.TorusGeometry(0.14, 0.02, 10, 24), steel, 0, 0.15, side * 1.7));
  const thing = world.addBody(plank, [RAPIER.ColliderDesc.cuboid(0.3, 0.045, 2.3)], base.clone().setY(base.y + 0.42), { weight: 60, stuck: true, label: "seesaw", half: new V(0.3, 0.045, 2.3) });
  const anchor = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(base.x, base.y + 0.42, base.z));
  const data = RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  data.limitsEnabled = true;
  data.limits = [-0.34, 0.34];
  world.physics.createImpulseJoint(data, anchor, thing.body, true);
};

const wreckingBall = async (world, x, z) => {
  const tall = 8.5, yellow = paint("#e8a90c"), group = new THREE.Group(), foot = on(x, z);
  group.add(mesh(new THREE.BoxGeometry(0.5, tall, 0.5), yellow, 0, tall / 2, 0), mesh(new THREE.BoxGeometry(0.4, 0.4, 5.4), yellow, 0, tall - 0.2, 2.45), rod([0, tall - 2.4, 0.2], [0, tall - 0.4, 2.2], 0.09, steel), mesh(new THREE.BoxGeometry(2, 0.35, 2), await stuffMaterial("concrete", "#ffffff"), 0, 0.17, 0));
  world.addBody(group, [RAPIER.ColliderDesc.cuboid(0.25, tall / 2, 0.25).setTranslation(0, tall / 2, 0), RAPIER.ColliderDesc.cuboid(1, 0.17, 1).setTranslation(0, 0.17, 0)], foot, { fixed: true, stuck: true, label: "crane", stuff: "metal" });
  const top = foot.clone().add(new V(0, tall - 0.4, 4.9)), long = 5.7;
  const ball = world.addBody(mesh(new THREE.SphereGeometry(0.85, 48, 32), new THREE.MeshPhysicalMaterial({ color: "#26272b", metalness: 0.9, roughness: 0.35 })), [RAPIER.ColliderDesc.ball(0.85)], top.clone().add(new V(long * 0.98, 0.5 - long * 0.2, 0)), { weight: 700, stuck: true, stuff: "metal", label: "wrecking ball" });
  const hook = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(top.x, top.y, top.z));
  world.physics.createImpulseJoint(RAPIER.JointData.rope(long, { x: 0, y: 0, z: 0 }, { x: 0, y: 0.8, z: 0 }), hook, ball.body, true);
  ball.body.setLinearDamping(0.004);
  const chain = mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), steel);
  world.scene.add(chain);
  world.updates.add(() => { const end = new V(0, 0.8, 0).applyQuaternion(ball.mesh.quaternion).add(ball.mesh.position); chain.position.copy(top).lerp(end, 0.5); chain.scale.y = top.distanceTo(end); chain.quaternion.setFromUnitVectors(UP, end.sub(top).normalize()); });
  for (let row = 0; row < 7; row += 1) for (let i = 0; i < 5; i += 1) await world.build({ shape: "box", size: [0.4, 0.4, 0.78], stuff: "brick", at: [foot.x - 1.6, foot.y + 0.2 + row * 0.402, foot.z + 3.3 + i * 0.8 + (row % 2) * 0.4 - 0.2], loose: true });
};

const pins = async (world, x, z) => {
  const line = [[0, -0.19], [0.026, -0.19], [0.034, -0.13], [0.061, -0.04], [0.052, 0.03], [0.025, 0.09], [0.024, 0.12], [0.033, 0.155], [0.028, 0.18], [0, 0.19]].map(([r, y]) => new THREE.Vector2(r * 1.5, y * 1.5));
  const shape = new THREE.LatheGeometry(line, 28), white = paint("#f6f4ee", { roughness: 0.2, clearcoat: 1 }), red = paint("#c8202a");
  for (let row = 0; row < 4; row += 1) for (let i = 0; i <= row; i += 1) {
    const group = new THREE.Group().add(mesh(shape, white), mesh(new THREE.TorusGeometry(0.039, 0.006, 8, 24).rotateX(Math.PI / 2), red, 0, 0.15, 0));
    world.addBody(group, [RAPIER.ColliderDesc.cylinder(0.14, 0.07).setTranslation(0, -0.14, 0), RAPIER.ColliderDesc.ball(0.075).setTranslation(0, 0.2, 0)], on(x + row * 0.46, z + (i - row / 2) * 0.52, 0.29), { weight: 300, label: "bowling pin" });
  }
  for (const [i, c] of ["#7b3fd0", "#19a7a0", "#e0457b"].entries()) world.addBody(mesh(new THREE.SphereGeometry(0.17, 36, 24), paint(c, { roughness: 0.12, clearcoat: 1 })), [RAPIER.ColliderDesc.ball(0.17)], on(x - 8, z - 0.5 + i * 0.5, 0.18), { weight: 420, label: "bowling ball" });
};

const cannon = (world, x, z, yaw) => {
  const base = new THREE.Group(), barrel = new THREE.Group(), black = new THREE.MeshPhysicalMaterial({ color: "#1d1e22", metalness: 0.8, roughness: 0.4 }), red = paint("#c23b22");
  barrel.add(mesh(new THREE.LatheGeometry([[0, -0.9], [0.5, -0.85], [0.56, -0.4], [0.5, 0.9], [0.6, 1.5], [0.6, 1.62], [0.46, 1.62], [0.4, 0.4], [0, 0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateX(Math.PI / 2), black));
  barrel.position.y = 0.55;
  barrel.rotation.x = -0.75;
  base.add(barrel);
  for (const side of [-1, 1]) { base.add(mesh(new THREE.TorusGeometry(0.56, 0.09, 12, 36).rotateY(Math.PI / 2), red, side * 0.72, -0.05, 0)); for (let i = 0; i < 4; i += 1) { const a = (i / 4) * Math.PI; base.add(rod([side * 0.72, -0.05 + Math.sin(a) * 0.52, Math.cos(a) * 0.52], [side * 0.72, -0.05 - Math.sin(a) * 0.52, -Math.cos(a) * 0.52], 0.04, red)); } }
  const thing = world.addBody(base, [RAPIER.ColliderDesc.cuboid(0.8, 0.6, 0.9)], on(x, z, 0.62), { turn: new Q().setFromAxisAngle(UP, yaw), fixed: true, stuck: true, label: "cannon", useText: "climb in", reach: 2.4,
    use(player) {
      if (player.held) return;
      player.onFlop();
      player.held = "cannon";
      player.collider.setSensor(true);
      let time = 0;
      const { inputs } = player;
      player.onSay?.("aim, then jump to fire");
      player.heldUpdate = (delta) => {
        time += delta;
        thing.mesh.rotation.y += Math.atan2(Math.sin(player.eyeYaw - thing.mesh.rotation.y), Math.cos(player.eyeYaw - thing.mesh.rotation.y)) * Math.min(1, delta * 5);
        barrel.rotation.x = -THREE.MathUtils.clamp(0.35 + player.pitch * 1.2 + 0.35, 0.15, 1.35);
        thing.mesh.updateMatrixWorld(true);
        const way = new V(0, 0, 1).transformDirection(barrel.matrixWorld), tip = barrel.localToWorld(new V(0, 0, 0.7));
        player.at.copy(tip).setY(tip.y - player.tall * 0.55);
        player.yaw = thing.mesh.rotation.y;
        player.animator.play("idle");
        player.person.visible = false;
        player.speed.set(0, 0, 0);
        player.pose(delta);
        if (time > 0.4 && inputs.hit("use")) { player.held = null; player.person.visible = true; player.collider.setSensor(false); player.teleport(thing.mesh.position.clone().add(new V(-1.8, 0, 0)).setY(groundAt(x - 1.8, z) + 0.1)); return; }
        if (time < 0.4 || !(inputs.hit("jump") || inputs.hit("act"))) return;
        player.held = null;
        player.person.visible = true;
        player.collider.setSensor(false);
        player.teleport(tip.clone().addScaledVector(way, 1.5).setY(tip.y + way.y * 1.5 - player.tall * 0.5));
        player.pose(0);
        player.flop(way.clone().multiplyScalar(30), 2);
        player.onRumble?.(1);
        noise.boom();
        player.kick = 2;
        world.bits.burst(tip.clone().addScaledVector(way, 1.2), 60, { speed: 4, up: 3, spread: 0.5, colour: [0.75, 0.73, 0.7], alpha: 0.6, size: 0.35, grow: 1.6, life: 1.6 });
      };
    } });
};

// The light of each lamp is there before the lamp is. Another light later on would stop the picture for a moment.
export const lampLights = (stage, spots, far, fade, power) => spots.map(([x, z]) => {
  const light = new THREE.PointLight("#ffc98a", 0, far, fade);
  light.position.copy(on(x, z, 3.5));
  light.userData.power = power;
  stage.lamps.push(light);
  stage.scene.add(light);
  return light;
});

const lamps = async (world, stage) => {
  const spots = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.5; return [Math.cos(a) * (PLAZA - 1.5), Math.sin(a) * (PLAZA - 1.5)]; }), lights = lampLights(stage, spots, 26, 1.7, 42);
  const model = await loadThing("street_lamp_01"), box = new THREE.Box3().setFromObject(model), tall = box.max.y - box.min.y;
  for (const [i, [x, z]] of spots.entries()) {
    const lamp = model.clone(), group = new THREE.Group().add(lamp), light = lights[i];
    lamp.position.y = -box.min.y;
    light.position.set(0, tall * 0.9, 0);
    const glow = mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshBasicMaterial({ color: "#ffd9a0" }), 0, tall * 0.87, 0);
    glow.castShadow = false;
    group.add(light, glow);
    (stage.glows ??= []).push(glow);
    world.addBody(group, [RAPIER.ColliderDesc.cylinder(tall / 2, 0.11).setTranslation(0, tall / 2, 0)], on(x, z), { fixed: true, stuck: true, label: "lamp", stuff: "metal" });
  }
};

export class Buggy {
  constructor(world, x, z, yaw = 0) {
    Object.assign(this, { world, spin: 0 });
    const group = new THREE.Group(), red = paint("#d8322a", { clearcoat: 1, roughness: 0.25 }), black = paint("#17181b", { roughness: 0.7 }), tube = paint("#2a2c31", { metalness: 0.6, roughness: 0.35 });
    const frame = (points, r = 0.032) => group.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new V(...p)), false, "catmullrom", 0.15), 40, r, 10), tube));
    for (const s of [-1, 1]) {
      frame([[s * 0.62, -0.12, 1.55], [s * 0.7, -0.08, 0.6], [s * 0.72, -0.08, -0.8], [s * 0.6, 0.1, -1.5]]);
      frame([[s * 0.42, 0.2, 1.5], [s * 0.6, 0.48, 0.62], [s * 0.56, 1.32, 0.02], [s * 0.56, 1.34, -0.62], [s * 0.62, 0.35, -1.45]]);
      frame([[s * 0.68, -0.06, 0.55], [s * 0.64, 0.42, 0.1], [s * 0.64, 0.42, -0.7]]);
      group.add(mesh(new THREE.SphereGeometry(0.11, 24, 16).scale(1, 1, 0.6), new THREE.MeshPhysicalMaterial({ color: "#fff", emissive: "#fff2d0", emissiveIntensity: 1.2, roughness: 0.1 }), s * 0.36, 0.2, 1.62));
      group.add(mesh(new THREE.BoxGeometry(0.16, 0.07, 0.03), new THREE.MeshBasicMaterial({ color: "#c01010" }), s * 0.45, 0.34, -1.6));
      const seat = new THREE.Group();
      seat.add(mesh(new THREE.CapsuleGeometry(0.19, 0.2, 8, 20).rotateX(Math.PI / 2).scale(1, 0.4, 1), black, 0, 0.02, 0), mesh(new THREE.CapsuleGeometry(0.19, 0.42, 8, 20).scale(1, 1, 0.4), black, 0, 0.36, -0.27, [-0.22, 0, 0]));
      seat.position.set(s * 0.3, 0.05, -0.28);
      group.add(seat);
    }
    frame([[-0.56, 1.33, 0.02], [0.56, 1.33, 0.02]]); frame([[-0.56, 1.34, -0.62], [0.56, 1.34, -0.62]]);
    const nose = new THREE.SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.52, 0.34, 0.8);
    group.add(mesh(nose, red, 0, 0.02, 0.98), mesh(new THREE.BoxGeometry(1.32, 0.06, 2.5), black, 0, -0.14, 0), mesh(new THREE.BoxGeometry(0.72, 0.42, 0.6), steel, 0, 0.2, -1.15), mesh(new THREE.BoxGeometry(1.5, 0.05, 0.34), red, 0, 0.98, -1.5, [0.15, 0, 0]), rod([-0.5, 0.35, -1.45], [-0.55, 0.96, -1.5], 0.025, tube), rod([0.5, 0.35, -1.45], [0.55, 0.96, -1.5], 0.025, tube));
    for (const s of [-1, 1]) group.add(mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.5, 14).rotateX(1.9), steel, s * 0.2, 0.42, -1.6));
    this.wheel = mesh(new THREE.TorusGeometry(0.15, 0.018, 10, 32), black, 0.3, 0.5, 0.2, [-0.5, 0, 0]);
    group.add(this.wheel);

    const at = on(x, z, 1);
    this.thing = world.addBody(group, [RAPIER.ColliderDesc.cuboid(0.68, 0.22, 1.5).setTranslation(0, 0.1, 0), RAPIER.ColliderDesc.cuboid(0.55, 0.1, 0.4).setTranslation(0, 1.24, -0.3)], at, { turn: new Q().setFromAxisAngle(UP, yaw), weight: 340, slip: 0.4, label: "buggy", stuff: "metal", half: new V(0.75, 0.7, 1.6), reach: 2.8, useText: "drive", use: (player) => this.enter(player) });
    this.thing.body.setAdditionalMassProperties?.(60, { x: 0, y: -0.5, z: 0 }, { x: 20, y: 20, z: 20 }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.drive = world.physics.createVehicleController(this.thing.body);
    this.wheels = [];
    const tyre = new THREE.TorusGeometry(0.29, 0.125, 18, 40).rotateY(Math.PI / 2), rim = new THREE.CylinderGeometry(0.2, 0.2, 0.17, 24).rotateZ(Math.PI / 2), nub = new THREE.BoxGeometry(0.25, 0.035, 0.07);
    [[0.82, 1.18], [-0.82, 1.18], [0.82, -1.12], [-0.82, -1.12]].forEach(([wx, wz], i) => {
      this.drive.addWheel({ x: wx, y: 0.05, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.34, 0.41);
      this.drive.setWheelSuspensionStiffness(i, 32); this.drive.setWheelMaxSuspensionTravel(i, 0.3); this.drive.setWheelSuspensionCompression(i, 3.6); this.drive.setWheelSuspensionRelaxation(i, 4.4); this.drive.setWheelFrictionSlip(i, i < 2 ? 2.1 : 1.8); this.drive.setWheelSideFrictionStiffness(i, 0.9);
      const wheel = new THREE.Group().add(mesh(tyre, black), mesh(rim, red));
      for (let n = 0; n < 18; n += 1) { const a = (n / 18) * Math.PI * 2; wheel.add(mesh(nub, black, 0, Math.cos(a) * 0.41, Math.sin(a) * 0.41, [a, 0, 0])); }
      const turner = new THREE.Group().add(wheel);
      group.add(turner);
      this.wheels.push({ turner, wheel, x: wx, z: wz });
    });
    this.steer = 0;
    world.updates.add((delta) => this.update(delta));
  }

  enter(player) {
    if (player.busy) return;
    player.drop(); player.letGoSoft(); player.emoting = null;
    player.riding = this;
    this.player = player;
    player.vacuum.show(false);
    player.collider.setSensor(true);
    player.animator.over(null);
    player.animator.play("driving", { fade: 0.3 });
    player.onSay?.("WASD to drive, space to brake, X to flip it over");
  }

  exit(thrown) {
    const { player, thing } = this, out = new V(1.5, 0.2, 0).applyQuaternion(thing.mesh.quaternion).add(thing.mesh.position);
    this.player = null;
    player.riding = null;
    player.collider.setSensor(false);
    player.teleport(out.setY(Math.max(out.y - 0.6, groundAt(out.x, out.z) + 0.05)));
    player.speed.copy(thing.body.linvel()).multiplyScalar(0.5);
    player.vacuum.show(player.tool === "vacuum");
    noise.keep("engine", 0);
    if (thrown) player.flop(new V().copy(thing.body.linvel()).setY(4));
  }

  // Keeps the driver in the seat.
  carry(delta) {
    const { player, thing } = this, { inputs } = player, { body } = thing;
    if (inputs.on && inputs.hit("flop")) { const p = body.translation(); body.setTranslation({ x: p.x, y: p.y + 1.6, z: p.z }, true); body.setRotation(new Q().setFromAxisAngle(UP, player.eyeYaw), true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    thing.mesh.updateMatrixWorld(true);
    const rest = player.person.kit.moves.height * player.person.fit * player.size;
    const seat = thing.mesh.localToWorld(new V(0.3, 0.2, -0.22)), front = new V(0, 0, 1).applyQuaternion(thing.mesh.quaternion);
    player.yaw = Math.atan2(front.x, front.z);
    player.at.copy(seat).setY(seat.y - rest * 0.5);
    player.speed.copy(body.linvel());
    player.body.setNextKinematicTranslation({ x: player.at.x, y: player.at.y + player.tall / 2, z: player.at.z });
    player.pose(delta);
    player.person.position.copy(seat).addScaledVector(new V(0, -1, 0).applyQuaternion(thing.mesh.quaternion), rest * 0.5);
    player.person.quaternion.copy(thing.mesh.quaternion);
    if (performance.now() - inputs.lastLook > 1600 && player.speed.length() > 2) player.eyeYaw += Math.atan2(Math.sin(player.yaw - player.eyeYaw), Math.cos(player.yaw - player.eyeYaw)) * Math.min(1, delta * 2.2);
  }

  update(delta) {
    const { thing, drive, player } = this;
    if (thing.stored || thing.gone || delta <= 0) return;
    const { x = 0, y = 0 } = player?.inputs.move ?? {}, speed = drive.currentVehicleSpeed(), brake = player?.inputs.held("jump") ? 14 : player ? 0.35 : 3;
    this.steer += (-x * 0.55 * Math.max(0.35, 1 - Math.abs(speed) / 34) - this.steer) * Math.min(1, delta * 7);
    const boost = player?.inputs.held("run") ? 1.9 : 1, power = -y * 950 * boost * (Math.abs(speed) > (boost > 1 ? 32 : 19) ? 0 : 1);
    for (let i = 0; i < 4; i += 1) { if (i < 2) drive.setWheelSteering(i, this.steer); drive.setWheelEngineForce(i, power * (i < 2 ? 0.7 : 1)); drive.setWheelBrake(i, brake); }
    drive.updateVehicle(Math.min(delta, 1 / 25), undefined, undefined, (collider) => !this.world.owners.get(collider.handle)?.person);
    this.wheels.forEach(({ turner, wheel, x: wx, z: wz }, i) => {
      turner.position.set(wx, 0.05 - (drive.wheelSuspensionLength(i) ?? 0.3), wz);
      turner.rotation.y = i < 2 ? this.steer : 0;
      wheel.rotation.x = drive.wheelRotation(i) ?? 0;
      if (drive.wheelIsInContact(i) && Math.abs(speed) > 6 && Math.random() < 0.4) { const at = this.thing.mesh.localToWorld(turner.position.clone()); this.world.bits.add(at.x, at.y - 0.35, at.z, Math.random() - 0.5, 0.8, Math.random() - 0.5, { colour: [0.72, 0.64, 0.48], alpha: 0.28, size: 0.25, grow: 1.3, life: 0.8 }); }
    });
    this.wheel.rotation.z = -this.steer * 2;
    if (player) {
      noise.keep("engine", 0.14, 45 + Math.abs(speed) * 6 + Math.abs(y) * 22);
      if (Math.abs(speed) > 7) for (const person of [...this.world.people]) if (person !== player && !person.ragdoll && !person.held && person.at.distanceTo(thing.mesh.position) < 2.1) { person.flop(new V().copy(thing.body.linvel()).multiplyScalar(0.8).setY(5)); noise.punch(); }
    }
  }
}

// The buggy is there right away, and `out` is when everything else is too.
export const setUpToys = (world, stage) => {
  trampoline(world, -12.5, -5);
  cannon(world, -16, 6, 2.4);
  return { buggy: new Buggy(world, 17, 4, Math.PI / 2), out: putOut(world, stage) };
};

const putOut = async (world, stage) => {
  await Promise.all([
    seesaw(world, 11.5, -9), wreckingBall(world, 1, -19.5), pins(world, 12, 12.5), lamps(world, stage),
    world.spawn("table", on(-5.5, 3.4, 0.02), { yaw: 0.4 }), world.spawn("bench", on(6, -5.5, 0.02), { yaw: 0.5 }), world.spawn("bench", on(-7, -11, 0.02), { yaw: 0.6 }),
    world.spawn("sofa", on(6.5, 7.5, 0.02), { yaw: -2.2 }), world.spawn("armchair", on(3.4, 9, 0.02), { yaw: 2.8 }), world.spawn("chair", on(-3.4, 5.6, 0.02), { yaw: -2.4 }), world.spawn("chair", on(-8, 1.8, 0.02), { yaw: 1.2 }),
    world.spawn("hydrant", on(-19, -5, 0.02)), world.spawn("sign", on(-9.3, -8.5, 0.02)), world.spawn("barrel", on(9, -13, 0.02)), world.spawn("barrel", on(9.8, -12.4, 0.02)), world.spawn("cask", on(-17, -9.5, 0.02)),
    world.spawn("football", on(1.5, 3, 0.1)), world.spawn("rugby", on(2.6, 1.2, 0.2)), world.spawn("baseball", on(-2, 1.4, 0.1)), world.spawn("planter", on(14, 0, 0.02), { yaw: 1.57 }), world.spawn("planter", on(-18.4, 0, 0.02), { yaw: 1.57 }),
    ...[[0, 0], [0.75, 0.1], [0.3, 0.05]].map(([dx, dz], i) => world.spawn("crate", on(8.5 + dx, 2 + dz, i === 2 ? 0.75 : 0.02), { yaw: i * 0.3 })),
    ...[0, 1, 2, 3, 4, 5].map((i) => world.spawn("box", on(-11 + (i % 3) * 0.62, 10, 0.02 + Math.floor(i / 3) * 0.55), { yaw: i * 0.13 })),
    world.spawn("radio", on(-5.4, 3.4, 0.82), { yaw: 0.4 }).then((radio) => { world.radio = radio; }),
    ...Array.from({ length: 26 }, (_, i) => { const a = 0.4 + i * 0.085, r = 9.2, hue = new THREE.Color().setHSL(i / 26, 0.7, 0.5); return world.build({ shape: "box", size: [0.5, 1, 0.12], stuff: "plastic", colour: `#${hue.getHexString()}`, at: [Math.cos(a) * r - 1, groundAt(0, 0) + 0.5, Math.sin(a) * r + 3.2], turn: new Q().setFromAxisAngle(UP, -a).toArray(), loose: true }); }),
    world.build({ shape: "wedge", size: [4, 1.6, 6], stuff: "wood", at: on(42, 4, 0.7).toArray(), turn: new Q().setFromAxisAngle(UP, Math.PI / 2).toArray() }),
    world.build({ shape: "wedge", size: [5, 3, 9], stuff: "metal", colour: "#e8a90c", at: on(70, -4, 1.3).toArray(), turn: new Q().setFromAxisAngle(UP, Math.PI / 2).toArray() }),
  ]);
  world.addSoft({ shape: "bear", size: 8, colour: "#d83a30", at: on(-31, 16, 0.4).toArray(), softness: 0.6 });
  world.addSoft({ shape: "blob", size: 11, colour: "#e0457b", at: on(8, 43, 0.4).toArray(), softness: 0.75 });
  world.addSoft({ shape: "donut", size: 6, colour: "#f0a030", at: on(-13, 33, 0.4).toArray(), softness: 0.55 });
  world.addSoft({ shape: "cube", size: 3.2, colour: "#35b06a", at: on(27, 22, 0.4).toArray(), softness: 0.6 });
};
