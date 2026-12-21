// Everything solid: the island, the things lying about, building blocks, toys and squishy bodies.
import * as THREE from "./lib/three.js";
import RAPIER from "./lib/rapier.js";
import { loadPicture } from "./files.js";
import { CELLS, groundAt, heights, seaAt, SIZE } from "./land.js";
import { loadThing } from "./models.js";
import * as noise from "./noise.js";
import { Soft } from "./soft.js";

const V = THREE.Vector3;
export const { QueryFilterFlags } = RAPIER;
export { RAPIER };

// [model, name, shape, how heavy, extras]
export const THINGS = {
  crate: ["wooden_crate_01", "wooden crate", "box", 110], box: ["cardboard_box_01", "cardboard box", "box", 30], barrel: ["Barrel_01", "metal barrel", "tin", 120, { stuff: "metal" }],
  cask: ["wine_barrel_01", "wine barrel", "tin", 130], football: ["football", "football", "ball", 70, { bounce: 0.78 }], baseball: ["baseball_01", "baseball", "ball", 500, { bounce: 0.5 }],
  rugby: ["american_football", "american football", "hull", 90, { bounce: 0.6 }], chair: ["plastic_monobloc_chair_01", "plastic chair", "seat", 30, { seat: 0.43 }], bench: ["painted_wooden_bench", "bench", "seat", 90, { seat: 0.45 }],
  sofa: ["Sofa_01", "sofa", "seat", 60, { seat: 0.42 }], armchair: ["ArmChair_01", "armchair", "seat", 60, { seat: 0.42 }], table: ["wooden_picnic_table", "picnic table", "table", 80], planter: ["planter_box_01", "planter", "box", 120],
  hydrant: ["fire_hydrant", "fire hydrant", "tin", 500, { stuff: "metal" }], sign: ["WetFloorSign_01", "wet floor sign", "hull", 60], radio: ["portable_cassette_player", "radio", "box", 200, { radio: true }], rock: ["namaqualand_boulder_03", "rock", "hull", 900, { stuff: "stone" }],
};
export const PARTS = { box: "block", wedge: "ramp", stairs: "stairs", tin: "pillar", ball: "ball", cone: "cone", ring: "ring" };
export const STUFFS = {
  wood: { label: "wood", weight: 110, picture: "wood" }, brick: { label: "brick", weight: 260, picture: "brick", stuff: "stone" }, concrete: { label: "concrete", weight: 300, picture: "concrete", stuff: "stone" },
  metal: { label: "metal", weight: 330, picture: "metal", stuff: "metal", metalness: 0.85 }, plastic: { label: "plastic", weight: 60, roughness: 0.35, clearcoat: 0.6 }, rubber: { label: "bouncy rubber", weight: 80, picture: "rubber", bounce: 0.95 },
  glass: { label: "glass", weight: 200, roughness: 0.03, clear: 0.28, stuff: "metal" }, ice: { label: "ice", weight: 90, roughness: 0.05, clear: 0.7, slip: 0.02 }, gold: { label: "gold", weight: 900, roughness: 0.2, metalness: 1, stuff: "metal" }, neon: { label: "neon", weight: 60, glow: 2.4 },
};

const scaleUv = (geometry, across, up) => {
  const { uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * across, uv.getY(i) * up);
  return geometry;
};
const sliced = (points, deep) => {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false }).translate(0, 0, -deep / 2).rotateY(-Math.PI / 2);
};
export const partGeometry = (shape, [x, y, z]) => {
  if (shape === "ball") return scaleUv(new THREE.SphereGeometry(x / 2, 40, 28), x * 3, x * 1.5);
  if (shape === "tin") return scaleUv(new THREE.CylinderGeometry(x / 2, x / 2, y, 40), x * 3, y);
  if (shape === "cone") return scaleUv(new THREE.ConeGeometry(x / 2, y, 40), x * 3, y);
  if (shape === "ring") return scaleUv(new THREE.TorusGeometry(x / 2 - y / 4, y / 4, 18, 48).rotateX(Math.PI / 2), x * 3, y);
  if (shape === "wedge") return sliced([[-z / 2, -y / 2], [z / 2, -y / 2], [z / 2, y / 2]], x);
  if (shape === "stairs") {
    const steps = Math.max(2, Math.round(y / 0.22)), line = [[-z / 2, -y / 2]];
    for (let i = 0; i < steps; i += 1) line.push([-z / 2 + (i * z) / steps, -y / 2 + ((i + 1) * y) / steps], [-z / 2 + ((i + 1) * z) / steps, -y / 2 + ((i + 1) * y) / steps]);
    line.push([z / 2, -y / 2]);
    return sliced(line.filter((p, i) => i === 0 || p[0] !== line[i - 1][0] || p[1] !== line[i - 1][1]), x);
  }
  const geometry = new THREE.BoxGeometry(x, y, z), { uv } = geometry.attributes, sizes = [[z, y], [z, y], [x, z], [x, z], [x, y], [x, y]];
  for (let i = 0; i < 24; i += 1) uv.setXY(i, uv.getX(i) * sizes[Math.floor(i / 4)][0], uv.getY(i) * sizes[Math.floor(i / 4)][1]);
  return geometry;
};
export const partShapes = (shape, [x, y, z]) => {
  const D = RAPIER.ColliderDesc;
  if (shape === "ball") return [D.ball(x / 2)];
  if (shape === "tin") return [D.cylinder(y / 2, x / 2)];
  if (shape === "cone") return [D.cone(y / 2, x / 2)];
  if (shape === "wedge") return [D.convexHull(new Float32Array([-x / 2, -y / 2, -z / 2, x / 2, -y / 2, -z / 2, -x / 2, -y / 2, z / 2, x / 2, -y / 2, z / 2, -x / 2, y / 2, z / 2, x / 2, y / 2, z / 2]))];
  if (shape === "stairs") {
    const steps = Math.max(2, Math.round(y / 0.22));
    return Array.from({ length: steps }, (_, i) => { const tall = ((i + 1) * y) / steps; return D.cuboid(x / 2, tall / 2, z / steps / 2).setTranslation(0, -y / 2 + tall / 2, -z / 2 + ((i + 0.5) * z) / steps); });
  }
  if (shape === "ring") return Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, r = x / 2 - y / 4; return D.ball(y / 4).setTranslation(Math.cos(a) * r, 0, Math.sin(a) * r); });
  return [D.cuboid(x / 2, y / 2, z / 2)];
};

const stuffKept = new Map();
export const stuffMaterial = async (stuff, colour) => {
  const key = `${stuff} ${colour}`;
  if (!stuffKept.has(key)) {
    const s = STUFFS[stuff], options = { color: colour, roughness: s.roughness ?? 0.8, metalness: s.metalness ?? 0, clearcoat: s.clearcoat ?? 0 };
    if (s.clear) Object.assign(options, { transparent: true, opacity: s.clear, clearcoat: 1 });
    if (s.glow) Object.assign(options, { emissive: colour, emissiveIntensity: s.glow, color: "#111" });
    if (s.picture) {
      const [map, normalMap] = await Promise.all([loadPicture(`ground/${s.picture}-colour.webp`, { repeat: 0.8 }), loadPicture(`ground/${s.picture}-bumps.webp`, { colour: false, repeat: 0.8 })]);
      Object.assign(options, { map, normalMap });
    }
    stuffKept.set(key, new THREE.MeshPhysicalMaterial(options));
  }
  return stuffKept.get(key);
};

const pointsOf = (object, most = 160) => {
  const points = [], spot = new V();
  object.updateMatrixWorld(true);
  object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { position } = mesh.geometry.attributes;
    const each = Math.max(1, Math.floor(position.count / most));
    for (let i = 0; i < position.count; i += each) points.push(...spot.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray());
  });
  return new Float32Array(points);
};

export class World {
  static async create(stage, land, bits) {
    await RAPIER.init();
    return new World(stage, land, bits);
  }

  constructor(stage, land, bits) {
    Object.assign(this, { stage, scene: stage.scene, land, bits, things: new Set(), softs: new Set(), owners: new Map(), updates: new Set(), time: 0, gravity: 9.81 });
    this.physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.events = new RAPIER.EventQueue(true);
    const D = RAPIER.ColliderDesc, N = CELLS + 1, columns = new Float32Array(N * N);
    for (let i = 0; i < N; i += 1) for (let j = 0; j < N; j += 1) columns[i * N + j] = heights[j * N + i];
    this.ground = this.physics.createCollider(D.heightfield(CELLS, CELLS, columns, { x: SIZE, y: 1, z: SIZE }).setFriction(0.9));
    for (const solid of land.solids) {
      if (solid.kind === "post") this.physics.createCollider(D.cylinder(solid.h / 2, solid.r).setTranslation(solid.x, solid.y + solid.h / 2, solid.z));
      else this.rocks(solid);
    }
  }

  async rocks({ name, all }) {
    const model = await loadThing(name), points = pointsOf(model, 120), spot = new V();
    for (const { matrix } of all) {
      const moved = new Float32Array(points.length);
      for (let i = 0; i < points.length; i += 3) spot.set(points[i], points[i + 1], points[i + 2]).applyMatrix4(matrix).toArray(moved, i);
      const hull = RAPIER.ColliderDesc.convexHull(moved);
      if (hull) this.physics.createCollider(hull.setFriction(0.9));
    }
  }

  // Puts one object in the world. fixed ones never move.
  addBody(mesh, shapes, at, { turn = new THREE.Quaternion(), fixed = false, weight = 100, bounce = 0.15, slip = 0.75, stuff = "wood", ...rest } = {}) {
    const desc = (fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()).setTranslation(at.x, at.y, at.z).setRotation(turn).setCcdEnabled(!fixed).setAngularDamping(0.25).setLinearDamping(0.03);
    const body = this.physics.createRigidBody(desc);
    const thing = { mesh, body, fixed, stuff, size: 1, colliders: [], was: new V(), ...rest };
    for (const shape of shapes) {
      const collider = this.physics.createCollider(shape.setDensity(weight).setRestitution(bounce).setFriction(slip).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(60), body);
      thing.colliders.push(collider);
      this.owners.set(collider.handle, thing);
    }
    thing.mass = body.mass();
    const box = new THREE.Box3().setFromObject(mesh);
    thing.round = box.getSize(new V()).length() / 2;
    mesh.position.copy(at);
    mesh.quaternion.copy(turn);
    mesh.traverse((node) => { if (node.isMesh) { node.castShadow = node.receiveShadow = true; } });
    this.scene.add(mesh);
    this.things.add(thing);
    return thing;
  }

  async spawn(kind, at, { yaw = 0, size = 1, speed, ...rest } = {}) {
    const [model, label, shape, weight, extra = {}] = THINGS[kind];
    const source = await loadThing(model), inner = source.clone();
    const box = new THREE.Box3().setFromObject(inner), span = box.getSize(new V()), centre = box.getCenter(new V());
    inner.position.sub(centre);
    const mesh = new THREE.Group().add(inner);
    mesh.scale.setScalar(size);
    const D = RAPIER.ColliderDesc, [x, y, z] = span.clone().multiplyScalar(size / 2).toArray();
    let shapes;
    if (shape === "ball") shapes = [D.ball((x + y + z) / 3)];
    else if (shape === "tin") shapes = [D.cylinder(y, (x + z) / 2)];
    else if (shape === "hull") shapes = [D.convexHull(pointsOf(mesh))];
    else if (shape === "seat") { const h = (extra.seat * size) / 2; shapes = [D.cuboid(x, h, z).setTranslation(0, -y + h, 0), D.cuboid(x, y - h, z * 0.16).setTranslation(0, h, -z * 0.84)]; }
    else if (shape === "table") shapes = [D.cuboid(x, y * 0.06, z * 0.5).setTranslation(0, y * 0.92, 0), D.cuboid(x * 0.8, y * 0.95, z * 0.2), D.cuboid(x, y * 0.06, z * 0.17).setTranslation(0, y * 0.18, z * 0.83), D.cuboid(x, y * 0.06, z * 0.17).setTranslation(0, y * 0.18, -z * 0.83), D.cuboid(x * 0.08, y * 0.1, z * 0.95).setTranslation(x * 0.7, -y * 0.9, 0), D.cuboid(x * 0.08, y * 0.1, z * 0.95).setTranslation(-x * 0.7, -y * 0.9, 0)];
    else shapes = [D.cuboid(x, y, z)];
    const thing = this.addBody(mesh, shapes, at.clone().setY(at.y + y), { turn: new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw), weight, label, kind, half: new V(x, y, z), size, ...extra, seatHeight: extra.seat ? extra.seat * size - y : 0, ...rest });
    if (speed) thing.body.setLinvel(speed, true);
    return thing;
  }

  async build({ shape = "box", size = [1, 1, 1], stuff = "wood", colour = "#ffffff", at, turn = [0, 0, 0, 1], loose = false, ...rest }) {
    const s = STUFFS[stuff], mesh = new THREE.Mesh(partGeometry(shape, size), await stuffMaterial(stuff, colour));
    const thing = this.addBody(mesh, partShapes(shape, size), new V(...at), { turn: new THREE.Quaternion(...turn), fixed: !loose, weight: s.weight, bounce: s.bounce ?? 0.15, slip: s.slip ?? 0.8, stuff: s.stuff ?? "wood", label: PARTS[shape], half: new V(...size).multiplyScalar(0.5), ...rest });
    thing.part = { shape, size, stuff, colour, loose };
    return thing;
  }

  addSoft(options) {
    const soft = new Soft({ ground: groundAt, ...options });
    soft.options = { shape: soft.shape, size: soft.size, colour: soft.colour, softness: soft.softness, wobble: soft.wobble };
    this.scene.add(soft.mesh);
    this.softs.add(soft);
    return soft;
  }

  remove(thing) {
    if (thing.count) { this.softs.delete(thing); thing.dispose(); return; }
    for (const collider of thing.colliders) this.owners.delete(collider.handle);
    this.physics.removeRigidBody(thing.body);
    thing.mesh.removeFromParent();
    this.things.delete(thing);
    thing.gone = true;
    thing.onGone?.();
  }

  // What a line from here hits first.
  look(from, way, far, skip, solid = true) {
    const hit = this.physics.castRayAndGetNormal(new RAPIER.Ray(from, way), far, solid, QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, undefined, skip ? (collider) => !skip(collider) : undefined);
    if (!hit) return null;
    return { far: hit.timeOfImpact, at: new V().copy(from).addScaledVector(way, hit.timeOfImpact), normal: new V().copy(hit.normal), collider: hit.collider, owner: this.owners.get(hit.collider.handle) };
  }

  blast(at, reach, power, skip) {
    for (const thing of this.things) {
      if (thing.fixed || thing.stored || thing === skip) continue;
      const away = new V().copy(thing.body.translation()).sub(at), far = away.length();
      if (far > reach) continue;
      away.normalize().setY(away.y * 0.5 + 0.5).multiplyScalar(thing.mass * power * (1 - far / reach));
      thing.body.applyImpulse(away, true);
      thing.body.applyTorqueImpulse(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(thing.mass * power * 0.1), true);
    }
    for (const soft of this.softs) if (soft.centre.distanceTo(at) < reach + soft.size) soft.kick(at, soft.centre.clone().sub(at).normalize().multiplyScalar(power * 0.7), reach);
    for (const person of this.people ?? []) {
      const away = person.middle().sub(at), far = away.length();
      if (far < reach && person !== skip) person.flop(away.normalize().setY(0.6).multiplyScalar(power * (1 - far / reach)));
    }
  }

  step(delta) {
    this.time += delta;
    const { physics } = this;
    if (delta > 0) {
      physics.timestep = Math.min(1 / 25, Math.max(1 / 480, delta));
      physics.gravity.y = -this.gravity;
      // Remembered, because by the time a hit is reported the thing has already bounced off.
      for (const thing of this.things) if (!thing.fixed && !thing.stored && !thing.body.isSleeping()) thing.was.copy(thing.body.linvel());
      physics.step(this.events);
      // Very fast things aren't always reported, so a sudden change of speed counts as a hit too.
      for (const thing of this.things) {
        if (thing.fixed || thing.stored || thing.mass < 4 || thing.was.lengthSq() < 16) continue;
        const v = thing.body.linvel();
        if (Math.hypot(v.x - thing.was.x, v.y - thing.was.y, v.z - thing.was.z) < 4) continue;
        for (const collider of thing.colliders) physics.contactPairsWith(collider, (other) => { const person = this.owners.get(other.handle)?.person; if (person) (this.struck ??= new Map()).set(person, thing); });
      }
      for (const [person, thing] of this.struck ?? []) person.hit?.(thing);
      this.struck?.clear();
    }
    this.events.drainContactForceEvents((event) => {
      const one = this.owners.get(event.collider1()), two = this.owners.get(event.collider2());
      const thing = one?.fixed !== false ? two ?? one : one;
      if (!thing || thing.fixed) return;
      const hard = event.totalForceMagnitude() / (thing.mass * 60);
      if (hard > 2.2 && this.near(thing)) noise.thud(Math.min(9, hard), thing.stuff);
      if (thing.bounce > 0.7 && hard > 3 && this.near(thing)) noise.boing(0.8);
      const person = one?.person ?? two?.person;
      const other = one?.person ? two : one;
      if (person && other && !other.person && !other.fixed && hard > 5 && other.mass > 4) person.hit?.(other);
    });
    for (const thing of this.things) {
      const { mesh, body } = thing;
      if (thing.fixed || thing.stored) continue;
      const p = body.translation();
      mesh.position.copy(p);
      mesh.quaternion.copy(body.rotation());
      const sea = seaAt(p.x, p.z, this.land.shared.time.value), deep = sea - p.y + thing.round * 0.4;
      if (p.y < 4 && deep > 0 && groundAt(p.x, p.z) < sea) {
        const v = body.linvel(), lift = Math.min(1.8, deep / thing.round) * 9.81 * (thing.mass / (thing.half ? thing.half.x * thing.half.y * thing.half.z * 8 : 0.5) > 600 ? 0.5 : 1.25);
        body.applyImpulse({ x: -v.x * thing.mass * delta * 0.9, y: (lift - v.y * 2.2) * thing.mass * delta, z: -v.z * thing.mass * delta * 0.9 }, true);
        const w = body.angvel();
        body.setAngvel({ x: w.x * (1 - delta), y: w.y * (1 - delta), z: w.z * (1 - delta) }, true);
        if (!thing.wet && v.y < -2) { noise.splash(Math.min(1, thing.round)); this.bits.burst(new V(p.x, sea, p.z), 26, { speed: 2.5, up: 4.5, spread: thing.round, colour: [0.8, 0.9, 0.95], size: 0.12, fall: 9, life: 0.9 }); }
        thing.wet = true;
      } else thing.wet = false;
      if (p.y < -30) body.setTranslation({ x: p.x * 0.5, y: 12, z: p.z * 0.5 }, true);
    }
    this.stepSofts(delta);
    for (const update of this.updates) update(delta);
  }

  stepSofts(delta) {
    for (const soft of this.softs) {
      const solids = [], movers = [];
      const reach = soft.size * 1.1;
      for (const thing of this.things) {
        const p = thing.body.translation();
        if (thing.stored || Math.hypot(p.x - soft.centre.x, p.y - soft.centre.y, p.z - soft.centre.z) > reach + thing.round) continue;
        const push = new V(), at = new V().copy(p);
        solids.push(thing.half && thing.label !== "ball" ? { at, turn: new THREE.Quaternion().copy(thing.body.rotation()), half: thing.half, push } : { a: at, b: at, r: thing.round * 0.6, push });
        if (!thing.fixed) movers.push([thing, push]);
      }
      for (const person of this.people ?? []) {
        if (person.held || person.at.distanceTo(soft.centre) > reach + 1.5) continue;
        const push = new V(), { r, tall } = person;
        if (person.ragdoll) { for (const { body, r: thick } of person.ragdoll.parts) { const spot = new V().copy(body.translation()), shove = new V(); solids.push({ a: spot, b: spot, r: thick * 1.7, push: shove }); movers.push([{ body, mass: body.mass() }, shove]); } continue; }
        solids.push({ a: person.at.clone().setY(person.at.y + r), b: person.at.clone().setY(person.at.y + tall - r), r: r * 1.15, push });
        movers.push([{ person, mass: 75 }, push]);
      }
      for (const other of this.softs) if (other !== soft && other.centre.distanceTo(soft.centre) < (other.size + soft.size) * 0.5) solids.push({ a: other.centre, b: other.centre, r: other.size * 0.36 });
      if (movers.length || soft.held || soft.gravity !== -this.gravity) soft.wake();
      soft.gravity = -this.gravity;
      if (!soft.asleep) soft.update(delta, solids);
      for (const [{ body, person, mass }, push] of movers) {
        const size = push.length();
        if (size < 0.001) { if (person) person.onSoft = null; continue; }
        const give = Math.min(size / mass, 52 * delta);
        push.multiplyScalar(give / size);
        if (person) { person.speed.add(push); if (push.y > 0.2 * give) { if (!person.onSoft && person.speed.y < -1.5) noise.squish(1); person.onSoft = soft; } }
        else { body.applyImpulse(push.multiplyScalar(mass), true); const v = body.linvel(); body.setLinvel({ x: v.x * (1 - delta), y: v.y * (1 - delta * 0.6), z: v.z * (1 - delta) }, true); }
      }
      if (soft.centre.y < -20) soft.put([soft.centre.x * 0.6, 8, soft.centre.z * 0.6]);
    }
  }

  near(thing) {
    return this.stage.camera.position.distanceToSquared(thing.mesh.position) < 900;
  }

  // Only what was built by hand is kept.
  save() {
    const built = [];
    for (const { part, body, yours } of this.things) {
      if (!part || !yours) continue;
      const p = body.translation(), q = body.rotation();
      built.push({ ...part, at: [p.x, p.y, p.z].map((n) => Math.round(n * 1000) / 1000), turn: [q.x, q.y, q.z, q.w].map((n) => Math.round(n * 10000) / 10000) });
    }
    return built;
  }
}
