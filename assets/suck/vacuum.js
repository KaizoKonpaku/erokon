// The vacuum. It pulls in anything loose, shrinks it into the tank on your back and shoots it out again.
import * as THREE from "./lib/three.js";
import * as noise from "./noise.js";
import { partGeometry } from "./world.js";

const V = THREE.Vector3;
const paint = (color, options = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.7, ...options });
const part = (geometry, material, x = 0, y = 0, z = 0, rx = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.castShadow = true; return mesh; };

export class Vacuum {
  // Somebody else's is another colour and doesn't make a noise. most is how much fits into the tank, far is
  // how far it pulls at most, only says what it takes, and owner is who gets the points for what it shoots.
  constructor(world, player, { isMine = true, colour = "#d8322a", most = Infinity, far = Infinity, only = null, owner = null } = {}) {
    Object.assign(this, { world, player, isMine, most, far, only, owner, tank: [], going: new Set(), power: 1, wait: 0, drag: new Map(), out: false, strength: 0 });
    const red = paint(colour), dark = paint("#1b1c1f", { roughness: 0.6 }), steel = new THREE.MeshPhysicalMaterial({ color: "#c9ccd0", metalness: 1, roughness: 0.25 });
    this.gun = new THREE.Group();
    const flare = new THREE.LatheGeometry([[0.028, 0], [0.032, 0.1], [0.05, 0.2], [0.095, 0.29], [0.1, 0.3], [0.09, 0.295], [0.044, 0.2], [0.024, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateX(Math.PI / 2);
    this.gun.add(part(new THREE.CapsuleGeometry(0.042, 0.16, 8, 24).rotateX(Math.PI / 2), red, 0, 0.02, 0.02), part(flare, dark, 0, 0.02, 0.12), part(new THREE.TorusGeometry(0.097, 0.008, 12, 40), steel, 0, 0.02, 0.418), part(new THREE.BoxGeometry(0.026, 0.1, 0.035), dark, 0, -0.04, 0, 0.25), part(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 20).rotateX(Math.PI / 2), steel, 0, 0.02, -0.13));
    this.mouth = new THREE.Object3D();
    this.mouth.position.set(0, 0.02, 0.43);
    this.gun.add(this.mouth);

    this.pack = new THREE.Group();
    this.glass = part(new THREE.CylinderGeometry(0.135, 0.135, 0.36, 40, 1, true), new THREE.MeshPhysicalMaterial({ color: "#dff2ff", transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), 0, -0.06, -0.27);
    this.glass.castShadow = false;
    this.pack.add(this.glass, part(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 40), red, 0, 0.14, -0.27), part(new THREE.CylinderGeometry(0.145, 0.15, 0.07, 40), red, 0, -0.275, -0.27), part(new THREE.SphereGeometry(0.1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), dark, 0, 0.165, -0.27), part(new THREE.BoxGeometry(0.2, 0.36, 0.03), dark, 0, -0.06, -0.135));
    this.shelf = new THREE.Group();
    this.shelf.position.set(0, -0.235, -0.27);
    this.pack.add(this.shelf);
    this.hose = part(new THREE.BufferGeometry(), dark);
    this.hose.frustumCulled = false;
    this.way = new V(0, 0, 1);
    this.from = new V();
  }

  // Takes it out or puts it away.
  show(shown) {
    if (shown === this.out) return;
    this.out = shown;
    const { scene } = this.world;
    if (shown) { scene.add(this.gun, this.hose); this.player.person.bone.spine_03.add(this.pack); }
    else { this.gun.removeFromParent(); this.hose.removeFromParent(); this.pack.removeFromParent(); this.stop(); }
  }

  stop() { this.strength = 0; if (this.isMine) { noise.keep("suck", 0); noise.keep("air", 0); } }
  get isFull() { return this.tank.length + this.going.size >= this.most; }

  // Holds the gun in the hand and points it at the target.
  aim(target) {
    const { person } = this.player, hand = person.bone.hand_r, size = person.scale.x * (0.85 + this.power * 0.3);
    hand.getWorldPosition(this.gun.position);
    this.way.copy(target).sub(this.gun.position).normalize();
    this.gun.position.addScaledVector(this.way, 0.05 * size);
    this.gun.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(target, this.gun.position, new V(0, 1, 0)));
    this.gun.scale.setScalar(size);
    this.gun.updateMatrixWorld(true);
    this.mouth.getWorldPosition(this.from);
    const bottom = this.pack.localToWorld(new V(0.09, -0.3, -0.27)), back = this.gun.localToWorld(new V(0, 0.02, -0.16));
    const low = bottom.clone().lerp(back, 0.4); low.y -= 0.22 * size;
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([bottom, low, back.clone().addScaledVector(this.way, -0.12 * size), back]), 20, 0.022 * size, 8);
    this.hose.geometry.dispose();
    this.hose.geometry = tube;
  }

  get reach() { return Math.min(this.far, 9 + this.power * 7); }

  inCone(spot, wide = 0.83) {
    const to = spot.clone().sub(this.from), far = to.length();
    return far < this.reach && (far < 1.6 * this.power || to.dot(this.way) / far > wide) ? far : 0;
  }

  suck(delta) {
    if (this.isFull) { if (this.strength) this.stop(); this.onFull?.(); return; }
    const { world, from, way, reach, player, only } = this, { bits } = world;
    this.strength = Math.min(1, this.strength + delta * 3);
    if (this.isMine) noise.keep("suck", 0.16 * this.strength, 900 + this.going.size * 300 + this.power * 60);
    const pull = (body, mass, far) => {
      const p = body.translation(), v = body.linvel(), to = from.clone().sub(p).normalize(), along = v.x * to.x + v.y * to.y + v.z * to.z;
      const force = (26 + 70 * (1 - far / reach)) * Math.sqrt(this.power) * this.strength * delta, calm = Math.min(1, delta * 5);
      const want = Math.min(force, Math.max(0, 20 - along));
      body.applyImpulse({ x: (to.x * want - (v.x - to.x * along) * calm) * mass, y: (to.y * want - (v.y - to.y * along) * calm + world.gravity * delta * 0.8) * mass, z: (to.z * want - (v.z - to.z * along) * calm) * mass }, true);
    };
    for (const thing of [...world.things]) {
      if (thing.stored || thing.swallowing || thing === player.riding || thing.stuck) continue;
      if (only && !only(thing)) continue;
      if (thing.fixed && !(thing.yours && this.power > 2)) continue;
      const far = this.inCone(new V().copy(thing.body.translation()));
      if (!far) continue;
      if (thing.fixed) { thing.fixed = false; thing.body.setBodyType(0, true); }
      pull(thing.body, thing.mass, far);
      // Only shooting it somewhere counts, not dragging it there.
      thing.by = null;
      if (far < 0.75 + thing.round * 0.75 + this.power * 0.2 && !this.isFull) this.swallow(thing);
    }
    for (const person of only ? [] : [...world.people]) {
      if (person === player || person.held) continue;
      const middle = person.middle(), far = this.inCone(middle);
      if (!far) { this.drag.delete(person); continue; }
      const time = (this.drag.get(person) ?? 0) + delta;
      this.drag.set(person, time);
      if (!person.ragdoll) { if (time > 0.22) person.flop(from.clone().sub(middle).normalize().multiplyScalar(3).setY(2)); continue; }
      person.ragdoll.time = 0;
      for (const { body } of person.ragdoll.parts) pull(body, body.mass(), far);
      if (far < 1.25 + this.power * 0.25) this.swallowPerson(person);
    }
    for (const soft of only ? [] : [...world.softs]) {
      const near = soft.pull(from, way, reach * 1.2, 75 * this.power, delta);
      const time = near > 0.86 ? (this.drag.get(soft) ?? 0) + delta * this.power : Math.max(0, (this.drag.get(soft) ?? 0) - delta);
      this.drag.set(soft, time);
      if (time > 0.5 + soft.size * 0.18) this.swallowSoft(soft);
    }
    for (let i = 0; i < 4; i += 1) {
      const far = 1.5 + Math.random() * Math.min(9, reach * 0.6), side = new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(far * 0.9), spot = from.clone().addScaledVector(way, far).add(side);
      const speed = from.clone().sub(spot).multiplyScalar(1 / (0.25 + far * 0.035));
      bits.add(spot.x, spot.y, spot.z, speed.x, speed.y, speed.z, { colour: Math.random() < 0.3 ? [0.4, 0.5, 0.2] : [0.95, 0.95, 0.9], alpha: 0.5, size: 0.03 + Math.random() * 0.035, life: 0.25 + far * 0.035 });
    }
  }

  // Shrinks into the nozzle first, then lands in the tank.
  shrink(object, done) {
    const start = object.position.clone(), size = object.scale.clone(), job = { time: 0 };
    if (this.isMine) { noise.gulp(); this.player.kick = 0.5; }
    job.step = (delta) => {
      job.time += delta / 0.2;
      const t = Math.min(1, job.time);
      object.position.copy(start).lerp(this.from, t * t);
      object.scale.copy(size).multiplyScalar(Math.max(0.02, 1 - t));
      if (t >= 1) { this.going.delete(job); object.scale.copy(size); done(); this.fillShelf(); this.onTank?.(this.tank.length); }
    };
    this.going.add(job);
  }

  swallow(thing) {
    thing.swallowing = true;
    thing.stored = true;
    thing.body.setEnabled(false);
    this.shrink(thing.mesh, () => { thing.mesh.removeFromParent(); this.tank.push({ thing, mini: thing.mesh.clone(), wide: thing.round * 2 }); });
  }

  swallowPerson(person) {
    this.drag.delete(person);
    person.held = "tank";
    person.ragdoll?.remove();
    person.ragdoll = null;
    person.collider.setSensor(true);
    person.body.setEnabled(false);
    this.shrink(person.person, () => { person.person.removeFromParent(); person.animator.play(["jacks", "idle_talking", "wave", "swim_idle", "dance"][Math.floor(Math.random() * 5)], { again: true }); this.tank.push({ person, size: person.person.scale.x }); });
    noise.talk(person.look.voice, 3);
  }

  swallowSoft(soft) {
    this.drag.delete(soft);
    this.world.softs.delete(soft);
    const start = Float32Array.from(soft.now), job = { time: 0 };
    noise.gulp();
    noise.squish(1.4);
    job.step = (delta) => {
      job.time += delta / 0.4;
      const t = Math.min(1, job.time), e = t * t;
      for (let i = 0; i < soft.now.length; i += 3) { soft.now[i] = start[i] + (this.from.x - start[i]) * e; soft.now[i + 1] = start[i + 1] + (this.from.y - start[i + 1]) * e; soft.now[i + 2] = start[i + 2] + (this.from.z - start[i + 2]) * e; }
      soft.draw();
      if (t >= 1) {
        this.going.delete(job);
        soft.mesh.removeFromParent();
        soft.put([0, 0, 0]);
        const mini = new THREE.Group().add(new THREE.Mesh(soft.mesh.geometry.clone(), soft.mesh.material));
        this.tank.push({ soft, mini, wide: soft.size });
        this.fillShelf();
        this.onTank?.(this.tank.length);
      }
    };
    this.going.add(job);
  }

  // The last few things you can see in the tank.
  fillShelf() {
    this.shelf.clear();
    this.tank.slice(-9).forEach((item, i) => {
      const a = i * 2.4, r = i ? 0.06 : 0, y = Math.floor(i / 3) * 0.095;
      let shown = item.mini;
      if (item.person) { shown = item.person.person; shown.scale.setScalar((item.size * 0.17) / item.person.tall); item.person.yaw = a; }
      else { shown.scale.setScalar(1); const size = 0.095 / item.wide; shown.scale.multiplyScalar(size * (item.thing?.mesh.scale.x ?? 1)); }
      shown.position.set(Math.cos(a) * r, y + (item.person || item.soft ? 0 : 0.045), Math.sin(a) * r);
      shown.rotation.set(0, a, 0);
      item.spot = shown.position.clone();
      this.shelf.add(shown);
    });
  }

  spit() {
    const item = this.tank.pop(), { world, way, from } = this;
    if (!item) return false;
    const fast = way.clone().multiplyScalar(15 + this.power * 6).add(this.player.speed);
    if (this.isMine) { noise.spit(); this.player.kick = 1; }
    if (item.thing) {
      const { thing } = item, at = from.clone().addScaledVector(way, thing.round + 0.25);
      Object.assign(thing, { stored: false, swallowing: false, by: this.owner });
      world.scene.add(thing.mesh);
      thing.body.setEnabled(true);
      thing.body.setTranslation(at, true);
      thing.body.setLinvel(fast, true);
      thing.body.setAngvel({ x: Math.random() * 8 - 4, y: Math.random() * 8 - 4, z: Math.random() * 8 - 4 }, true);
    } else if (item.person) {
      const { person } = item;
      person.person.scale.setScalar(item.size);
      person.held = null;
      person.by = this.owner;
      person.fromTank = true;
      person.body.setEnabled(true);
      person.collider.setSensor(false);
      person.teleport(from.clone().addScaledVector(way, 1).setY(from.y + way.y - person.tall * 0.5));
      world.scene.add(person.person);
      person.pose(0);
      person.flop(fast, 1.8);
      person.fromTank = false;
      noise.talk(person.look.voice, 2);
    } else {
      const { soft } = item;
      soft.put(from.clone().addScaledVector(way, soft.size * 0.62 + 0.3).setY(from.y + way.y * soft.size * 0.5 - soft.size * 0.25).toArray());
      for (let i = 0; i < soft.speed.length; i += 3) { soft.speed[i] = fast.x * 0.7; soft.speed[i + 1] = fast.y * 0.7 + 2; soft.speed[i + 2] = fast.z * 0.7; }
      world.scene.add(soft.mesh);
      world.softs.add(soft);
      noise.squish(1.4);
    }
    this.fillShelf();
    this.onTank?.(this.tank.length);
    return true;
  }

  blow(delta) {
    this.wait -= delta;
    if (this.tank.length) { if (this.wait <= 0) { this.spit(); this.wait = 0.2; } return; }
    const { world, from, way, reach } = this;
    this.strength = 1;
    noise.keep("air", 0.2, 900);
    for (const thing of world.things) {
      if (thing.fixed || thing.stored || thing === this.player.riding) continue;
      const far = this.inCone(new V().copy(thing.body.translation()));
      if (far) thing.body.applyImpulse(way.clone().multiplyScalar(thing.mass * delta * 60 * this.power * (1 - far / reach)), true);
    }
    for (const person of world.people) { if (person === this.player || person.held) continue; const far = this.inCone(person.middle()); if (far && far < reach * 0.6) person.flop(way.clone().multiplyScalar(person.ragdoll ? delta * 50 * this.power : 5 * this.power).setY(person.ragdoll ? way.y * delta * 50 : 2)); }
    for (const soft of world.softs) if (soft.centre.distanceTo(from) < reach) soft.kick(from.clone().addScaledVector(way, 2), way.clone().multiplyScalar(delta * 70 * this.power), 5);
    this.player.speed.addScaledVector(way, -delta * (12 + 9 * this.power));
    for (let i = 0; i < 3; i += 1) world.bits.add(from.x, from.y, from.z, way.x * 14 + Math.random() * 3 - 1.5, way.y * 14 + Math.random() * 3 - 1.5, way.z * 14 + Math.random() * 3 - 1.5, { alpha: 0.2, size: 0.08, grow: 0.7, life: 0.45 });
  }

  update(delta) {
    for (const job of [...this.going]) job.step(delta);
    for (const { person, mini, spot } of this.tank.slice(-9)) {
      if (person) { person.animator.update(delta); person.person.wear(person.animator.pose, person.animator.place); person.person.live(delta, this.world.time); }
      else if (mini && spot && this.strength > 0.1) mini.rotation.y += delta * 6 * this.strength;
    }
  }
}
