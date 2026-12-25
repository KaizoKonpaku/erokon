// Things to knock over, and barrels that blow up.
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import { loadThing } from "../suck/models.js";
import * as noise from "../suck/noise.js";
import { THINGS } from "../suck/world.js";

const V = THREE.Vector3;
export const LAYOUTS = [["mix", "a bit of each"], ["crates", "a pile of crates"], ["boxes", "a wall of boxes"], ["barrels", "barrels that blow up"], ["nothing", "nothing"]];

const sizeOf = async (kind) => new THREE.Box3().setFromObject(await loadThing(THINGS[kind][0])).getSize(new V());
// [what, x, how high up in the stack, z, turn, blows up]
const pile = ([w, h], rows, x, z) => Array.from({ length: rows }, (_, row) => Array.from({ length: rows - row }, (_, i) => ["crate", x + (i - (rows - row - 1) / 2) * w * 1.06, row * h, z, (Math.sin(row * 7 + i * 3) * 0.06)])).flat();
const wall = ([w, h], wide, high, x, z) => Array.from({ length: high }, (_, row) => Array.from({ length: wide - (row % 2) }, (_, i) => ["box", x + (i - (wide - (row % 2) - 1) / 2) * w * 1.04, row * h, z, 0])).flat();
const bang = (x, z) => ["barrel", x, 0, z, x, true];

export class Targets {
  // follows: somebody else decides when a barrel blows up.
  constructor(world, show, { onKnock, onBang, onFuse, follows = false }) { Object.assign(this, { world, show, onKnock, onBang, onFuse, follows, all: [], ticket: 0 }); }

  clear() { for (const { thing } of this.all) if (!thing.gone) this.world.remove(thing); this.all = []; }

  async put(name) {
    const ticket = (this.ticket += 1);
    this.clear();
    if (name === "nothing" || !LAYOUTS.some(([one]) => one === name)) return;
    const crate = await sizeOf("crate"), box = await sizeOf("box"), c = [Math.max(crate.x, crate.z), crate.y], b = [box.x, box.y];
    const list = {
      crates: () => pile(c, 5, 0, -5),
      boxes: () => wall(b, 9, 6, 0, -4.4),
      barrels: () => [bang(-3.4, -1.6), bang(3.4, -1.6), bang(0, -3.4), bang(-5, -4.6), bang(5, -4.6), bang(-0.9, -7), bang(0.9, -7)],
      mix: () => [...pile(c, 3, 4.6, -5), ...wall(b, 5, 4, -4.6, -4.6), bang(-3, -1.8), bang(3.2, -2), bang(0, -5.6)],
    }[name]();
    let i = 0;
    for (const [kind, x, up, z, yaw, blows] of list) {
      const thing = await this.world.spawn(kind, new V(x, groundAt(x, z) + up + 0.005, z), { yaw });
      if (this.ticket !== ticket) { this.world.remove(thing); return; }
      if (blows) thing.mesh.traverse((node) => { if (node.isMesh) { node.material = node.material.clone(); node.material.color.set("#ff4a30"); } });
      thing.body.sleep();
      this.all.push({ thing, blows, home: new V().copy(thing.body.translation()), show: -i * 0.03, fuse: null, down: false });
      thing.mesh.scale.setScalar(0.001);
      i += 1;
    }
  }

  update(delta) {
    for (const one of [...this.all]) {
      const { thing } = one;
      if (thing.gone) continue;
      // They pop up one after another.
      if (one.show < 1) { one.show = Math.min(1, one.show + delta * 3); const t = Math.max(0, one.show) - 1; thing.mesh.scale.setScalar(Math.max(0.001, 1 + 2.7 * t ** 3 + 1.7 * t ** 2)); }
      if (thing.body.isSleeping()) continue;
      const v = thing.body.linvel(), jolt = Math.hypot(v.x - thing.was.x, v.y - thing.was.y, v.z - thing.was.z);
      if (!one.down && one.home.distanceTo(thing.body.translation()) > 0.5) { one.down = true; this.onKnock?.(thing); }
      if (!one.blows || this.follows) continue;
      if (one.fuse === null && jolt > 3.2) one.fuse = 0.06;
      if (one.fuse !== null && (one.fuse -= delta) <= 0) this.bang(one);
    }
  }

  bang(one) {
    const { world, show } = this, at = new V().copy(one.thing.body.translation());
    this.onFuse?.(this.all.indexOf(one));
    one.blows = false;
    world.remove(one.thing);
    noise.boom();
    show.flash(at.clone().setY(at.y + 0.6), 420);
    show.shake(0.75);
    show.ring(at, { size: 4.2, flat: true, colour: "#ffd9a0", long: 0.5 });
    show.ring(at, { size: 2.6, colour: "#ffffff", long: 0.3 });
    const { bits } = world;
    bits.burst(at, 46, { speed: 7, up: 7, spread: 0.7, colour: [1, 0.62, 0.18], alpha: 0.95, size: 0.5, grow: 1.4, life: 0.42 });
    bits.burst(at, 34, { speed: 4, up: 5, spread: 0.9, colour: [0.9, 0.24, 0.06], alpha: 0.9, size: 0.6, grow: 1.6, life: 0.6 });
    bits.burst(at, 40, { speed: 2.6, up: 4, spread: 1, colour: [0.2, 0.19, 0.18], alpha: 0.55, size: 0.7, grow: 1.5, life: 1.7 });
    bits.burst(at, 30, { speed: 9, up: 9, spread: 0.3, colour: [1, 0.85, 0.5], alpha: 1, size: 0.07, fall: 12, life: 0.9 });
    // A little later for the ones next to it, one after another.
    for (const other of this.all) if (other.blows && !other.thing.gone && other.fuse === null) { const far = at.distanceTo(other.thing.body.translation()); if (far < 4.4) other.fuse = 0.1 + far * 0.04; }
    const before = [...(world.people ?? [])].filter(({ ragdoll }) => !ragdoll);
    world.blast(at, 5.5, 9);
    this.onBang?.(at, before.filter(({ ragdoll }) => ragdoll));
  }
}
