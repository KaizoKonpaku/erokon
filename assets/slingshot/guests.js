// Models you bring yourself, standing about just as they are.
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import { RAPIER } from "../suck/world.js";
import { hop, smooth, turned } from "./flight.js";
import { forget, keep, readModel } from "./library.js";

const V = THREE.Vector3;

export class Guest {
  constructor(world, entry) { Object.assign(this, { world, entry, clips: [], isGuest: true, bones: new Map(), unbent: new Map() }); }
  get name() { return this.entry.name; }
  get spot() { return this.entry.spot; }

  static async open(world, entry) {
    const guest = new Guest(world, entry), { scene, clips } = await readModel(entry.files);
    guest.inner = new THREE.Group().add(scene);
    guest.clips = clips.filter((clip) => clip.tracks.length);
    guest.mixer = new THREE.AnimationMixer(scene);
    scene.traverse((node) => { if (node.isSkinnedMesh) for (const bone of node.skeleton.bones) if (bone.parent) guest.bones.set(bone.name, bone); });
    // Files use metres, centimetres or anything else, so odd sizes become person sized.
    scene.updateMatrixWorld(true);
    // Standing still looks better than the first movement, which is often arms straight out.
    if (entry.spot.clip === undefined) { const best = [/idle/i, /stand|breath/i, /walk/i].map((word) => guest.clips.filter(({ name }) => word.test(name)).sort((a, b) => a.name.length - b.name.length)[0]).find(Boolean); entry.spot.clip = Math.max(0, guest.clips.indexOf(best)); }
    guest.play(entry.spot.clip);
    const size = guest.measure().getSize(new V()), tall = Math.max(size.x, size.y, size.z);
    if (!(tall > 0)) throw new Error("empty");
    guest.base = tall > 5 || tall < 0.25 ? 1.75 / tall : 1;
    guest.place();
    return guest;
  }

  measure() {
    const box = new THREE.Box3();
    this.inner.updateMatrixWorld(true);
    this.inner.traverse((node) => { if (!node.isMesh) return; if (node.isSkinnedMesh) { node.skeleton.update(); node.computeBoundingBox(); box.union(node.boundingBox.clone().applyMatrix4(node.matrixWorld)); } else box.expandByObject(node, true); });
    return box;
  }

  play(number) {
    this.unbend();
    this.mixer.stopAllAction();
    this.spot.clip = number;
    const clip = this.clips[number];
    if (clip) { this.mixer.clipAction(clip).play(); this.mixer.update(0); }
  }

  // Sizes, tips and centres the model, and says how big it came out.
  shapeUp() {
    const { spot, inner } = this;
    inner.removeFromParent();
    inner.position.set(0, 0, 0);
    inner.rotation.set(THREE.MathUtils.degToRad(spot.tilt ?? 0), 0, 0);
    inner.scale.setScalar(this.base * spot.size);
    this.bend();
    const box = this.measure(), centre = box.getCenter(new V());
    this.half = box.getSize(new V()).multiplyScalar(0.5).max(new V(0.02, 0.02, 0.02));
    inner.position.sub(centre);
    this.innerAt = inner.position.clone();
    this.landing = null;
    return this.half;
  }

  makeBody(at, turn, fixed) {
    const { half, world } = this;
    // Arms stick out of the box, so the part that gets hit is a little slimmer.
    const shape = RAPIER.ColliderDesc.cuboid(half.x * (half.x > half.z * 2.5 ? 0.6 : 0.92), half.y, half.z * 0.92);
    this.thing = world.addBody(new THREE.Group().add(this.inner), [shape], at, { turn, fixed, weight: Math.min(900, Math.max(12, 45 / (half.x * half.y * half.z * 8))), slip: 0.9, label: this.name, half });
    this.thing.guest = this;
    this.thing.mesh.userData.guest = this;
    return this.thing;
  }

  get root() { return this.loaded ? this.holder : this.thing?.mesh; }
  // Puts it on the ground at its spot, with a body of the right size. With jump, it flies there.
  place(jump = false) {
    const { spot, world } = this, was = jump && this.root ? { at: this.root.position.clone(), turn: this.root.quaternion.clone(), time: 0 } : null;
    if (this.thing) world.remove(this.thing);
    this.holder?.removeFromParent();
    this.loaded = false;
    const half = this.shapeUp(), turn = new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), (spot.yaw * Math.PI) / 180);
    this.makeBody(new V(spot.x, groundAt(spot.x, spot.z) + half.y + 0.01, spot.z), turn, !spot.falls);
    this.thing.body.sleep?.();
    if (was && was.at.distanceTo(this.thing.mesh.position) > 0.35) { this.landing = { ...was, long: 0.65 }; this.comeBack(0); }
  }
  comeBack(delta) {
    const { landing, inner, thing } = this;
    if (!thing || (landing.time += delta / landing.long) >= 1) { inner.position.copy(this.innerAt); this.landing = null; return; }
    const { position, quaternion } = thing.mesh, off = hop(landing.at, position, landing.time, 1.9).sub(position).applyQuaternion(quaternion.clone().invert());
    inner.position.copy(this.innerAt).add(off);
  }

  // Into the slingshot.
  load() {
    const root = this.root;
    this.enter = root ? { at: root.position.clone(), turn: root.quaternion.clone(), time: 0 } : null;
    if (this.thing) this.world.remove(this.thing);
    this.holder?.removeFromParent();
    this.thing = null;
    this.shapeUp();
    this.holder = new THREE.Group().add(this.inner);
    this.world.scene.add(this.holder);
    this.loaded = true;
  }

  get radius() { return Math.max(this.half.x, this.half.y, this.half.z); }

  settle() { this.enter = null; }
  holdAt(centre, way, delta = 0) {
    const { holder, enter } = this;
    holder.position.copy(centre).addScaledVector(way, Math.min(this.half.z, 0.5) * 0.5);
    holder.quaternion.setFromAxisAngle(new V(0, 1, 0), Math.atan2(way.x, way.z)).multiply(turned(this.spot.hold ?? []));
    if (!enter) return;
    enter.time += delta / 0.6;
    if (enter.time >= 1) { this.enter = null; this.world.onArrive?.(this); return; }
    holder.position.copy(hop(enter.at, holder.position, enter.time, 1.5));
    holder.quaternion.copy(enter.turn.clone().slerp(holder.quaternion, smooth(enter.time)));
  }

  // ---- posing by hand. Any model with bones can be bent.
  joints() {
    const links = [], from = new V(), to = new V();
    for (const bone of this.bones.values()) {
      const { parent } = bone;
      if (!this.bones.has(parent.name)) continue;
      links.push({ name: parent.name, label: parent.name.replace(/^mixamorig:?/, "").replaceAll("_", " "), bone: parent, at: (out) => bone.getWorldPosition(out), long: parent.getWorldPosition(from).distanceTo(bone.getWorldPosition(to)) });
    }
    // Fingers and other tiny bones would only be in the way.
    return links.sort((a, b) => b.long - a.long).filter(({ long }) => long > this.radius * 0.07).slice(0, 26);
  }
  turnOf(name) { return this.spot.turns?.[name] ?? [0, 0, 0]; }
  setTurn(name, turn) {
    const turns = { ...this.spot.turns, [name]: turn };
    if (!turn.some((n) => Math.abs(n) > 0.05)) delete turns[name];
    this.spot.turns = turns;
    this.bend();
  }
  // The turns go on top of whatever its own movement does.
  bend() {
    this.unbend();
    for (const [name, turn] of Object.entries(this.spot.turns ?? {})) { const bone = this.bones.get(name); if (!bone) continue; this.unbent.set(bone, bone.quaternion.clone()); bone.quaternion.premultiply(turned(turn)); }
  }
  unbend() { for (const [bone, turn] of this.unbent) bone.quaternion.copy(turn); this.unbent.clear(); }

  launch(speed) {
    const { position, quaternion } = this.holder, way = speed.clone().normalize();
    this.holder.removeFromParent();
    this.loaded = false;
    const thing = this.makeBody(position.clone(), quaternion.clone(), false), flies = this.spot.flies ?? "steady";
    thing.body.setLinvel(speed, true);
    if (flies === "tumbling") { const side = new V(0, 1, 0).cross(way).normalize().multiplyScalar(-9); thing.body.setAngvel(side, true); }
    else if (flies === "spinning") thing.body.setAngvel({ x: 0, y: 14, z: 0 }, true);
    return thing;
  }

  update(delta) {
    this.unbend();
    if (this.clips.length) this.mixer.update(delta);
    this.bend();
    if (this.landing) this.comeBack(delta);
  }
  save() { return keep(this.entry); }
  remove() { if (this.thing) this.world.remove(this.thing); this.holder?.removeFromParent(); return forget(this.entry.id); }
}
