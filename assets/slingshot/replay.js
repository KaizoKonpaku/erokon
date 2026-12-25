// Remembers the last shot, so it can be watched again from the side, slower.
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const MOST = 900;
const rootOf = (model) => (model.isGuest ? model.thing?.mesh ?? model.holder : model.person);

export class Replay {
  constructor({ world, fork }) { Object.assign(this, { world, fork, frames: [], kept: null, playing: null }); }

  get ready() { return Boolean(this.kept) && !this.playing; }
  begin(time) { this.frames = this.frames.filter((frame) => frame.time > time - 0.45); this.moved = new Set(); }
  keep(hit, target) { if (this.frames.length > 12) this.kept = { frames: this.frames, target, hit: hit ? { at: hit.at.clone(), time: hit.time } : null }; this.frames = []; }

  record(models, focus) {
    const { world, fork, frames } = this, spot = new V(), turn = new Q(), size = new V();
    const where = (node) => { node.updateWorldMatrix(true, false); node.matrixWorld.decompose(spot, turn, size); return { spot: spot.clone(), turn: turn.clone() }; };
    const people = models.map((model) => {
      const root = rootOf(model);
      if (!root) return null;
      const pose = model.isGuest ? null : new Float32Array(model.person.bones.length * 4);
      if (pose) model.person.bones.forEach((bone, i) => bone.quaternion.toArray(pose, i * 4));
      return { model, ...where(root), pose, pelvis: pose && model.person.bone.pelvis.position.clone() };
    }).filter(Boolean);
    const things = new Map();
    for (const thing of world.things) if (!thing.fixed && !thing.model && !thing.guest && (this.moved?.has(thing) || !thing.body.isSleeping())) { this.moved?.add(thing); things.set(thing, { spot: thing.mesh.position.clone(), turn: thing.mesh.quaternion.clone() }); }
    frames.push({ time: world.time, focus: focus.clone(), pouch: fork.pouchAt.clone(), held: fork.held, lean: fork.lean, people, things });
    if (frames.length > MOST) frames.shift();
  }

  play(done) {
    const { frames, hit } = this.kept, first = new Map();
    // Things that hadn't moved yet start where they were first seen.
    for (const frame of frames) for (const [thing, where] of frame.things) if (!first.has(thing)) first.set(thing, where);
    for (const [thing, { spot, turn }] of first) { thing.mesh.position.copy(spot); thing.mesh.quaternion.copy(turn); }
    this.playing = { time: frames[0].time, end: frames.at(-1).time, i: 0, hit: hit ?? null, done, real: 0, focus: frames[0].focus.clone() };
  }
  stop() { const { playing } = this; this.playing = null; playing?.done(); }

  // Puts everything where it was. Gives back how much time went by.
  update(real) {
    const { playing, kept: { frames }, fork } = this, close = playing.hit ? Math.abs(playing.time - playing.hit.time) : 9, delta = real * (close < 0.3 ? 0.14 + close * 0.9 : 0.55);
    playing.time += delta;
    playing.real += real;
    while (playing.i < frames.length - 2 && frames[playing.i + 1].time <= playing.time) playing.i += 1;
    const a = frames[playing.i], b = frames[Math.min(frames.length - 1, playing.i + 1)], t = THREE.MathUtils.clamp((playing.time - a.time) / Math.max(1e-5, b.time - a.time), 0, 1);
    playing.focus.copy(a.focus).lerp(b.focus, t);
    fork.pouchAt.copy(a.pouch).lerp(b.pouch, t);
    fork.held = a.held;
    fork.rotation.x = THREE.MathUtils.lerp(a.lean, b.lean, t);
    fork.stretch();
    const mix = new Float32Array(4);
    a.people.forEach((one) => {
      const next = b.people.find(({ model }) => model === one.model) ?? one, root = rootOf(one.model);
      if (!root?.parent) return;
      root.position.copy(one.spot).lerp(next.spot, t);
      root.quaternion.copy(one.turn).slerp(next.turn, t);
      if (!one.pose) return;
      const { person } = one.model;
      person.bones.forEach((bone, i) => { Q.slerpFlat(mix, 0, one.pose, i * 4, next.pose, i * 4, t); bone.quaternion.fromArray(mix); });
      person.bone.pelvis.position.copy(one.pelvis).lerp(next.pelvis, t);
    });
    for (const [thing, one] of a.things) { const next = b.things.get(thing) ?? one; thing.mesh.position.copy(one.spot).lerp(next.spot, t); thing.mesh.quaternion.copy(one.turn).slerp(next.turn, t); }
    if (playing.time >= playing.end) this.stop();
    return delta;
  }
}
