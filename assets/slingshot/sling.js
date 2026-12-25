// A slingshot that belongs to someone. It can stand anywhere and turn any way.
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import * as noise from "../suck/noise.js";
import { RAPIER } from "../suck/world.js";
import { Fork } from "./fork.js";
import { FORK_ONLY } from "./people.js";
import { makeBall, SHOTS } from "./shots.js";

const V = THREE.Vector3, UP = new V(0, 1, 0);
const { clamp } = THREE.MathUtils;
// Grows a bit too big and settles, like everything that pops up here.
export const spring = (t) => { const back = Math.min(1, t) - 1; return Math.max(0.001, 1 + 2.7 * back ** 3 + 1.7 * back ** 2); };

export class Sling extends THREE.Group {
  constructor(world) {
    super();
    Object.assign(this, { world, yaw: 0, big: 1, shown: 0, busy: 0, quiet: 0, holds: "", ball: null, fresh: 0, visible: false, aim: { x: 0, y: 0, back: 0, on: false } });
    this.fork = new Fork();
    this.add(this.fork);
    world.scene.add(this);
  }

  get put() { return this.visible && this.shown >= 1; }
  get front() { return new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  get pouch() { return this.fork.localToWorld(this.fork.pouchAt.clone()); }
  get way() { return this.fork.way.applyAxisAngle(UP, this.rotation.y); }
  // How far in front of somebody it goes up, and where they stand to use it: right behind the pouch.
  get reach() { return 0.8 * this.big; }
  standAt() { const at = this.pouch.addScaledVector(this.front, -0.42 * this.big); return at.setY(groundAt(at.x, at.z)); }

  // Small ones get a small one.
  place(x, z, yaw, tall = 1.75) {
    const { physics } = this.world;
    this.big = clamp(tall / 1.75, 0.42, 2.2) * 0.8;
    this.position.set(x, groundAt(x, z), z);
    this.face(yaw);
    Object.assign(this, { visible: true, shown: 0 });
    if (this.post) physics.removeCollider(this.post, false);
    this.post = physics.createCollider(RAPIER.ColliderDesc.cylinder(0.6 * this.big, 0.13 * this.big).setTranslation(x, this.position.y + 0.6 * this.big, z));
    this.post.setCollisionGroups(FORK_ONLY);
    this.dust();
  }
  dust() { this.world.bits.burst(this.position.clone().setY(this.position.y + 0.1), 12, { speed: 1.4, up: 0.8, spread: 0.3, colour: [0.8, 0.74, 0.62], alpha: 0.4, size: 0.16, grow: 0.8, life: 0.6 }); }
  away() {
    if (!this.visible) return;
    this.dust();
    this.rest();
    this.visible = false;
    if (this.post) this.world.physics.removeCollider(this.post, false);
    this.post = null;
  }
  face(yaw) { this.yaw = yaw; this.rotation.y = yaw + Math.PI; }

  pull(x, y, back) { Object.assign(this.aim, { x: clamp(x, -1, 1), y: clamp(y, -1, 1.6), back: clamp(back, 0, 1), on: true }); }
  rest() { this.aim.on = this.fork.held = false; this.fork.goal = null; }
  // Lets go, and says where the shot starts and which way it goes.
  release() {
    const from = this.pouch, { way } = this, { pull } = this.fork.release();
    Object.assign(this, { busy: 0.55, quiet: 0.4 });
    this.aim.on = false;
    this.fill("");
    return { from, way, pull };
  }

  // What's in the pouch: one of the balls, or nothing because someone sits there.
  fill(name) {
    if (this.holds === name) return;
    this.holds = name;
    this.ball?.removeFromParent();
    this.ball = SHOTS[name] ? makeBall(name) : null;
    if (!this.ball) return;
    this.fresh = 0;
    this.fork.fits(SHOTS[name].size / this.big);
    this.fork.add(this.ball);
  }

  update(delta) {
    if (!this.visible) return;
    this.busy = Math.max(0, this.busy - delta);
    this.quiet = Math.max(0, this.quiet - delta);
    if (this.shown < 1) { this.shown = Math.min(1, this.shown + delta / 0.28); this.scale.setScalar(this.big * spring(this.shown)); if (this.shown === 1) { this.fork.nudge(0, -1.4, 0.5); noise.place(); } }
    if (this.aim.on) this.fork.pullTo(this.aim.x, this.aim.y, this.aim.back);
    this.fork.update(delta);
    if (!this.ball) return;
    this.ball.position.copy(this.fork.pouchAt);
    if (this.fresh < 1) { this.fresh = Math.min(1, this.fresh + delta / 0.3); this.ball.position.y += (1 - this.fresh) ** 2 * 0.6; }
    this.ball.scale.setScalar(spring(this.fresh) / this.big);
  }
  leave() { this.away(); this.removeFromParent(); }
}
