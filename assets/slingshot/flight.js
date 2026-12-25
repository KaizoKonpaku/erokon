// Shapes people hold while they fly, made by blending frames of their own movements.
import { Animator } from "../suck/animator.js";
import * as THREE from "../suck/lib/three.js";

const V = THREE.Vector3, Q = THREE.Quaternion;

export const SHAPES = {
  limp: { arms: 0.3, legs: 0.2, curl: 0.25, flies: "tumbling", limp: true },
  ball: { arms: 0, legs: 0, curl: 1, flies: "tumbling", rolls: true },
  star: { arms: 1, legs: 1, curl: 0, flies: "belly" },
  arrow: { arms: 0, legs: 0, curl: 0, flies: "head" },
  dive: { arms: 1, legs: 0, curl: 0, flies: "head" },
};
export const FLIES = [["head", "head first"], ["feet", "feet first"], ["belly", "belly first"], ["back", "back first"], ["tumbling", "tumbling"]];
export const shapeNamed = (name) => ({ name, ...SHAPES[name] });

const { degToRad, lerp } = THREE.MathUtils;
export const smooth = (t) => t * t * (3 - 2 * t);
export const turned = ([x = 0, y = 0, z = 0]) => new Q().setFromEuler(new THREE.Euler(degToRad(x), degToRad(y), degToRad(z)));
// Somewhere along a jump from one place to another.
export const hop = (from, to, t, high = 1.6) => { const s = smooth(t); return from.clone().lerp(to, s).setY(lerp(from.y, to.y, s) + Math.sin(Math.PI * t) * high); };

export class Poser {
  constructor(moves) {
    const animator = new Animator(moves);
    const frame = (name, part) => {
      const clip = animator.clips[name];
      animator.playing.length = 0;
      animator.upper = null;
      animator.play(name, { fade: 1e-6, from: clip.length * part, again: true }).speed = 0;
      animator.update(1e-4);
      return { pose: animator.pose.slice(), place: animator.place.slice() };
    };
    // Standing, arms and legs out from jumping jacks, and curled up from halfway through a roll.
    this.base = frame(animator.clips.arrow ? "arrow" : "idle", 0);
    this.open = frame("jacks", 0.15);
    this.tuck = frame("roll", 0.35);
    this.arm = moves.bones.map((name) => /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(name));
    this.leg = moves.bones.map((name) => /^(thigh|calf|foot|ball)/.test(name));
    this.pelvis = moves.bones.indexOf("pelvis");
    this.bones = moves.bones;
  }

  // turns are extra turns for single parts, in degrees, on top of the shape.
  make({ arms = 0, legs = 0, curl = 0, turns = {} }) {
    const pose = this.base.pose.slice(), a = new Q(), b = new Q();
    const mix = (from, amount, only) => {
      if (amount <= 0) return;
      for (let i = 1; i < this.arm.length; i += 1) {
        // The hips keep their own turn, so the shape doesn't tip the whole body.
        if (i === this.pelvis || (only && !only[i])) continue;
        a.fromArray(pose, i * 4).slerp(b.fromArray(from, i * 4), amount).toArray(pose, i * 4);
      }
    };
    mix(this.open.pose, arms, this.arm);
    mix(this.open.pose, legs, this.leg);
    mix(this.tuck.pose, curl, null);
    for (const [name, turn] of Object.entries(turns)) {
      const i = this.bones.indexOf(name);
      if (i > 0) a.copy(turned(turn)).multiply(b.fromArray(pose, i * 4)).toArray(pose, i * 4);
    }
    return { pose, place: this.base.place.slice() };
  }
}

// Every limb as a line with a thickness, where it is right now. table: [bone, a bone or a spot where it ends, how thick, how far off the bone].
export const limbLines = (person, table = person.limbs) => {
  const { bone, scale: { x: size } } = person;
  return table.map(([name, end, thick, off]) => {
    const a = off ? bone[name].localToWorld(new V(...off)) : bone[name].getWorldPosition(new V()), b = Array.isArray(end) ? bone[name].localToWorld(new V(...end)) : end ? bone[end].getWorldPosition(new V()) : bone.head.localToWorld(new V(0, 0.13, 0.02));
    if (off && !Array.isArray(end)) b.copy(bone[end].localToWorld(new V(...off)));
    return { name, a, b, thick: thick * size };
  });
};

// The box round a posed person, measured from their bones, in metres from where they stand.
export const shapeBox = (person) => {
  person.updateMatrixWorld(true);
  const size = person.scale.x, box = new THREE.Box3(), spot = new V();
  if (person.limbs) {
    for (const { a, b, thick } of limbLines(person)) for (const end of [a, b]) { person.worldToLocal(spot.copy(end)).multiplyScalar(size); box.expandByPoint(spot.clone().addScalar(thick * 0.85)); box.expandByPoint(spot.addScalar(-thick * 0.85)); }
    return { centre: box.getCenter(new V()), half: box.getSize(new V()).multiplyScalar(0.5) };
  }
  const at = (bone) => person.worldToLocal(bone.getWorldPosition(new V())).multiplyScalar(size);
  person.bones.forEach((bone, i) => { if (i) box.expandByPoint(at(bone)); });
  const { bone } = person, head = at(bone.head), neck = at(bone.neck_01);
  box.expandByPoint(spot.copy(head).sub(neck).normalize().multiplyScalar(0.24 * size).add(head));
  for (const s of ["l", "r"]) { const toe = at(bone[`ball_${s}`]), foot = at(bone[`foot_${s}`]); box.expandByPoint(spot.copy(toe).sub(foot).normalize().multiplyScalar(0.08 * size).add(toe)); }
  box.expandByScalar(0.08 * size);
  return { centre: box.getCenter(new V()), half: box.getSize(new V()).multiplyScalar(0.5) };
};

// Turns someone so they fly the way they were asked to: head first, belly first and so on.
const across = (a, b) => { const out = b.clone().addScaledVector(a, -b.dot(a)); return out.lengthSq() < 1e-6 ? new V(1, 0, 0).addScaledVector(a, -a.x).normalize() : out.normalize(); };
export const facing = (flies, way) => {
  const w = way.clone().normalize(), up = new V(0, 1, 0);
  let head, front;
  if (flies === "head") { head = w; front = across(w, new V(0, -1, 0)); }
  else if (flies === "feet") { head = w.clone().negate(); front = across(head, up); }
  else if (flies === "back") { front = w.clone().negate(); head = across(front, up); }
  else { front = w; head = across(w, up); }
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V().crossVectors(head, front), head, front));
};
