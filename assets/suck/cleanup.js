// The clean-up, or what happens of it on the island. Rubbish falls out of the sky, there's a skip in the
// middle, and whoever gets the most in there wins. The pages and the friends are in contest.js.
import { dice } from "../play/way.js";
import { groundAt, slopeAt } from "./land.js";
import * as THREE from "./lib/three.js";
import * as noise from "./noise.js";
import { Vacuum } from "./vacuum.js";
import { RAPIER } from "./world.js";

const V = THREE.Vector3;
// Where the skip is, how large, and how high the frame on top of it goes.
const SKIP = { x: 0, z: -4, wide: 4.8, deep: 3, high: 1.05, top: 2.7 };
const RUBBISH = ["box", "box", "box", "football", "rugby", "chair", "chair", "sign", "barrel", "crate"];
const MANY = 26;
const GOLD_S = 17;
export const TANK = 8;
// How far everybody's vacuum pulls, so nobody can just stay where they are.
const FAR = 10;
const BOTS = {
  // greedy is how much of what's around it they take along.
  easy: { pace: 2.2, most: 3, off: 2.1, think: 1.8, greedy: 0 },
  normal: { pace: 2.9, most: 4, off: 1.5, think: 1, greedy: 0.1 },
  hard: { pace: 4.4, most: 7, off: 0.7, think: 0.2, greedy: 0.6 },
};
const LINES = ["mine", "out of my way", "I’ve got a system", "this one’s heavy", "neat", "who left this here?", "nearly full"];

const any = (list) => list[Math.floor(Math.random() * list.length)];
const gapTo = (at, x, z) => Math.hypot(x - at.x, z - at.z);
// Small things, big ones, and what's really big or gold.
export const worth = (thing) => (thing.part?.stuff === "gold" || thing.round > 1.3 ? 5 : thing.round > 0.58 ? 2 : 1);
export const PERSON = 3;

// One of the people on the island, with a vacuum and something to do.
class Job {
  constructor(one, player, cleanup) {
    const { pace, most, off, think, greedy } = BOTS[player.level] ?? BOTS.normal;
    Object.assign(this, { one, player, cleanup, pace, off, slow: think, wait: think, target: null, since: 0, aside: 0, isEmptying: false, tired: new Set() });
    this.vacuum = new Vacuum(cleanup.world, one, { isMine: false, colour: player.colour, most, owner: player, only: (thing) => (thing === this.target || Math.random() < greedy) && cleanup.isLoose(thing) });
    this.vacuum.show(true);
    one.job = this;
    one.runs = true;
    one.words = null;
  }
  leave() {
    const { one, vacuum, cleanup } = this;
    cleanup.empty(vacuum);
    vacuum.show(false);
    Object.assign(one, { job: null, runs: false, left: 0 });
    one.animator.over(null);
    cleanup.jobs.delete(this);
  }

  walk(x, z) {
    const { one } = this;
    one.doing = "walk";
    one.goal.set(x, 0, z);
  }
  stand(x, z, delta) {
    const { one } = this, turn = Math.atan2(x - one.at.x, z - one.at.z);
    one.doing = "stand";
    one.yaw += Math.atan2(Math.sin(turn - one.yaw), Math.cos(turn - one.yaw)) * Math.min(1, delta * 8);
    one.animator.play(one.look.idle);
  }
  // Something's in the way, so it goes around that.
  blocked() {
    const { one } = this, side = Math.random() < 0.5 ? 1 : -1;
    this.aside = 0.9;
    this.walk(one.at.x + Math.cos(one.yaw) * 4 * side, one.at.z - Math.sin(one.yaw) * 4 * side);
  }

  // Points it at whatever they're after, or straight ahead.
  hold() {
    const { one, vacuum } = this;
    vacuum.aim(this.aimAt ?? new V(one.at.x + Math.sin(one.yaw) * 6, one.at.y + one.tall * 0.7, one.at.z + Math.cos(one.yaw) * 6));
  }

  // Only while they're on their feet.
  think(delta) {
    const { one, vacuum, cleanup } = this, { at } = one, { left, isOver } = cleanup;
    this.aimAt = null;
    one.left = 5;
    if (isOver) { one.doing = "stand"; one.animator.over(null); one.animator.play(this.isBest ? "dance" : one.look.idle); return; }
    one.animator.over("pistol_aim_neutral", { hold: true });
    if (cleanup.time < 0) { this.stand(SKIP.x, SKIP.z, delta); return; }
    if (this.aside > 0) { this.aside -= delta; return; }

    this.isEmptying = vacuum.tank.length > 0 && (this.isEmptying || vacuum.isFull || left < 7);
    if (this.isEmptying) {
      const far = gapTo(at, SKIP.x, SKIP.z);
      this.target = null;
      if (far > 5.4) { this.walk(SKIP.x + ((at.x - SKIP.x) / far) * 4.6, SKIP.z + ((at.z - SKIP.z) / far) * 4.6); this.wait = 0.35 + this.slow * 0.5; return; }
      this.stand(SKIP.x, SKIP.z, delta);
      this.aimAt = (this.throw ??= new V(SKIP.x + (Math.random() - 0.5) * 2 * this.off, cleanup.floor + 1.6 + (Math.random() - 0.5) * this.off * 0.7, SKIP.z + (Math.random() - 0.5) * 2 * this.off));
      this.wait -= delta;
      if (this.wait <= 0) { vacuum.spit(); this.throw = null; this.wait = 0.26 + this.slow * 0.2; }
      return;
    }

    if (!this.target || !cleanup.isLoose(this.target)) {
      this.wait -= delta;
      if (this.wait > 0) { if (vacuum.strength) vacuum.stop(); this.stand(at.x + Math.sin(one.yaw), at.z + Math.cos(one.yaw), delta); return; }
      if (this.target && Math.random() < 0.12) one.say(any(LINES), 1.8);
      this.target = cleanup.pick(this);
      this.wait = this.slow * Math.random();
      this.since = 0;
      if (!this.target) return;
    }
    this.since += delta;
    if (this.since > 10) { this.tired.add(this.target); this.target = null; return; }
    const spot = new V().copy(this.target.body.translation()), far = gapTo(at, spot.x, spot.z);
    this.aimAt = spot;
    if (far > 4.5) this.walk(spot.x, spot.z); else this.stand(spot.x, spot.z, delta);
    if (far < 8) vacuum.suck(delta); else if (vacuum.strength) vacuum.stop();
  }
}

export class Cleanup {
  // hit(player, points, at) hears about everything that goes in, and say(words) is for whoever plays.
  constructor({ world, player, crowd, bits, say, hit }) {
    Object.assign(this, { world, player, crowd, bits, say, hit, isOn: false, isOver: false, jobs: new Set(), queue: [], before: new Map(), golds: new Set() });
  }

  get time() { return this.room?.match ? this.room.time : -1; }
  get left() { return this.long - this.time; }

  begin(room, long) {
    this.end();
    const { world, player } = this, { vacuum } = player, roll = dice(room.match.seed);
    // Whatever is in the tank already comes out first.
    while (vacuum.tank.length) vacuum.spit();
    Object.assign(this, { room, long, isOn: true, isOver: false, match: room.match });
    this.before = new Map([...world.things].filter(({ fixed }) => !fixed).map((thing) => [thing, { at: { ...thing.body.translation() }, turn: { ...thing.body.rotation() } }]));
    this.putUp();
    for (const one of this.crowd.list) if (!one.held && !one.ragdoll && this.isAt(one.at, 1)) one.teleport(new V(one.at.x, one.at.y, SKIP.z + 5));

    if (player.riding) player.riding.exit();
    player.leaveSeat();
    player.drop();
    player.teleport(new V(SKIP.x + (Math.random() - 0.5) * 3, groundAt(0, 5) + 0.05, 5));
    player.speed.set(0, 0, 0);
    Object.assign(player, { yaw: Math.PI, eyeYaw: Math.PI, pitch: -0.12 });
    player.setTool("vacuum");
    this.power = vacuum.power;
    Object.assign(vacuum, { power: 1, most: 0, far: FAR, owner: room.me });
    vacuum.onFull = () => {
      if (!vacuum.most || this.time - (this.toldAt ?? -9) < 2.5) return;
      this.toldAt = this.time;
      this.say("full. Off to the skip with it");
    };

    const spot = () => {
      for (let tries = 0; tries < 30; tries += 1) {
        const turn = roll() * 2 * Math.PI, far = 9 + 24 * Math.sqrt(roll()), x = Math.cos(turn) * far, z = Math.sin(turn) * far;
        if (groundAt(x, z) > 1.2 && slopeAt(x, z) < 0.45) return { x, z };
      }
      return { x: 12, z: 6 };
    };
    this.queue = Array.from({ length: MANY }, (_, i) => ({ at: -2.8 + (i / MANY) * 2.4, kind: RUBBISH[Math.floor(roll() * RUBBISH.length)], ...spot() }));
    for (let at = 7; at < long - 8; at += GOLD_S) this.queue.push({ at, isGold: true, ...spot() });
    this.queue.sort((a, b) => a.at - b.at);
  }

  // It's all as it was, and whoever was in a tank gets out.
  end() {
    if (!this.isOn) return;
    const { world, player, before } = this, { vacuum } = player;
    Object.assign(this, { isOn: false, isOver: false, match: null, queue: [], before: new Map() });
    for (const job of [...this.jobs]) job.leave();
    this.empty(vacuum);
    Object.assign(vacuum, { power: this.power, most: Infinity, far: Infinity, owner: null, onFull: null });
    for (const thing of [...world.things]) if (thing.rubbish) world.remove(thing);
    for (const [thing, { at, turn }] of before) {
      if (thing.gone || !thing.stored) continue;
      Object.assign(thing, { stored: false, swallowing: false, by: null });
      world.scene.add(thing.mesh);
      thing.body.setEnabled(true);
      thing.body.setTranslation(at, true);
      thing.body.setRotation(turn, true);
      thing.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      thing.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.golds.clear();
    world.remove(this.skip);
    this.skip = null;
  }
  empty(vacuum) {
    for (const job of [...vacuum.going]) job.step(1);
    vacuum.tank = vacuum.tank.filter(({ thing }) => !thing);
    while (vacuum.tank.length) vacuum.spit();
    vacuum.fillShelf();
    vacuum.onTank?.(0);
  }

  // --- the skip ---

  putUp() {
    const { world } = this, { x, z, wide, deep, high, top } = SKIP, group = new THREE.Group(), thick = 0.09;
    this.floor = groundAt(x, z);
    const yellow = new THREE.MeshPhysicalMaterial({ color: "#ffc93c", roughness: 0.5, clearcoat: 0.4 }), dark = new THREE.MeshPhysicalMaterial({ color: "#17181a", roughness: 0.6 }), light = new THREE.MeshPhysicalMaterial({ color: "#f4f4ef", roughness: 0.5 });
    const piece = (material, w, h, d, px, py, pz) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); mesh.position.set(px, py, pz); group.add(mesh); };
    const solid = [];
    const wall = (w, h, d, px, py, pz) => { piece(yellow, w, h, d, px, py, pz); solid.push(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(px, py, pz)); };
    wall(wide, 0.08, deep, 0, 0.04, 0);
    for (const side of [-1, 1]) {
      wall(wide, high, thick, 0, high / 2, (side * deep) / 2);
      wall(thick, high, deep, (side * wide) / 2, high / 2, 0);
      piece(dark, wide + 0.16, 0.08, 0.16, 0, high, (side * deep) / 2);
      piece(dark, 0.16, 0.08, deep + 0.16, (side * wide) / 2, high, 0);
      // The frame says where to aim, in black and white like a road block.
      for (const end of [-1, 1]) piece(dark, 0.07, top - high, 0.07, (side * wide) / 2, (top + high) / 2, (end * deep) / 2);
      for (let i = 0; i < 12; i += 1) piece(i % 2 ? dark : light, wide / 12, 0.1, 0.1, -wide / 2 + ((i + 0.5) * wide) / 12, top, (side * deep) / 2);
      for (let i = 0; i < 8; i += 1) piece(i % 2 ? dark : light, 0.1, 0.1, deep / 8, (side * wide) / 2, top, -deep / 2 + ((i + 0.5) * deep) / 8);
      // The six bars, three of them hollow.
      for (let i = 0; i < 6; i += 1) {
        const px = side * (i - 2.5) * 0.24, pz = side * (deep / 2 + thick / 2 + 0.006);
        piece(dark, 0.15, 0.56, 0.012, px, high * 0.52, pz);
        if (i < 3) piece(yellow, 0.1, 0.51, 0.02, px, high * 0.52, pz);
      }
    }
    this.skip = world.addBody(group, solid, new V(x, this.floor, z), { fixed: true, weight: 500, stuff: "metal", label: "skip" });
  }
  isAt({ x, z }, more = 0) { return Math.abs(x - SKIP.x) < SKIP.wide / 2 + more && Math.abs(z - SKIP.z) < SKIP.deep / 2 + more; }
  isIn(spot) { return this.isAt(spot) && spot.y > this.floor && spot.y < this.floor + SKIP.top + 0.3; }

  // --- the rubbish ---

  async drop({ kind, x, z, isGold }) {
    const { world, match } = this, at = new V(x, groundAt(x, z) + 9 + Math.random() * 7, z);
    const thing = isGold ? await world.build({ shape: "ball", size: [0.72, 0.72, 0.72], stuff: "gold", colour: "#ffc93c", at: at.toArray(), loose: true }) : await world.spawn(kind, at, { yaw: Math.random() * 7 });
    thing.rubbish = true;
    if (this.match !== match) { world.remove(thing); return; }
    thing.body.setAngvel({ x: Math.random() * 4 - 2, y: Math.random() * 4 - 2, z: Math.random() * 4 - 2 }, true);
    if (isGold) { this.golds.add(thing); this.say("a golden one, worth five"); }
  }
  isLoose(thing) {
    const { player } = this;
    return !thing.fixed && !thing.stored && !thing.swallowing && !thing.gone && thing.round < 1.2 && thing !== player.riding && thing !== player.carrying && !this.isAt(thing.mesh.position);
  }
  // The closest one that nobody else is after, more or less.
  pick(job) {
    const { at } = job.one, wanted = new Set([...this.jobs].filter((other) => other !== job).map(({ target }) => target));
    let best = null, least = Infinity;
    for (const thing of this.world.things) {
      if (!this.isLoose(thing) || job.tired.has(thing)) continue;
      const { x, y, z } = thing.mesh.position;
      if (Math.hypot(x, z) > 45 || y > groundAt(x, z) + 2.5) continue;
      const far = gapTo(at, x, z) + (wanted.has(thing) ? 14 : 0) + Math.random() * 6 - worth(thing) * 1.5;
      if (far < least) [best, least] = [thing, far];
    }
    return best;
  }
  // Whatever only got dragged in there hops out again.
  hop(thing) {
    const now = performance.now(), { player } = this;
    if (now - (thing.hopped ?? 0) < 700) return;
    thing.hopped = now;
    const { x, z } = thing.mesh.position, side = z > SKIP.z ? 1 : -1;
    thing.body.setLinvel({ x: (x - SKIP.x) * 0.6, y: 6.2, z: side * 3.4 }, true);
    if (now - (this.hopped ?? 0) < 400 || gapTo(player.at, SKIP.x, SKIP.z) > 14) return;
    this.hopped = now;
    noise.boing(1.4);
    if (!player.vacuum.strength || now - (this.toldHop ?? 0) < 9000) return;
    this.toldHop = now;
    this.say("dragging doesn’t count, shoot it in");
  }
  take(thing) {
    const { by } = thing, points = worth(thing), at = thing.mesh.position.clone();
    this.cheer(at, points);
    if (thing.rubbish) this.world.remove(thing);
    else { Object.assign(thing, { stored: true, by: null }); thing.body.setEnabled(false); thing.mesh.removeFromParent(); }
    this.hit(by, points, at);
    if (this.left < 10) return;
    // Something else comes down for it.
    const turn = Math.random() * 2 * Math.PI, far = 9 + 22 * Math.sqrt(Math.random()), x = Math.cos(turn) * far, z = Math.sin(turn) * far;
    if (thing.part?.stuff !== "gold" && groundAt(x, z) > 1.2) this.queue.push({ at: this.time + 1 + Math.random() * 3, kind: any(RUBBISH), x, z });
  }
  cheer(at, points) {
    this.bits.burst(at, 14 + points * 6, { speed: 2 + points * 0.5, up: 4, spread: 0.4, colour: points > 4 ? [1, 0.8, 0.2] : [0.95, 0.95, 0.9], alpha: 0.8, size: 0.09, fall: 9, life: 0.8 });
  }

  // --- every frame ---

  update(delta) {
    if (!this.isOn) return;
    const { time, room, crowd, player } = this, { vacuum } = player;
    for (const job of this.jobs) {
      const { one } = job;
      job.vacuum.update(delta);
      if (one.gone || !room.players.has(job.player.id)) { job.leave(); continue; }
      const isUp = !one.held && !one.ragdoll;
      if (job.vacuum.out !== (isUp && !this.isOver)) job.vacuum.show(isUp && !this.isOver);
      if (!isUp) { job.target = null; job.vacuum.strength = 0; } else if (!this.isOver) job.hold();
    }
    // Every bot is one of the people here, as soon as there's one that's free.
    const busy = new Set([...this.jobs].map((job) => job.player));
    for (const bot of room.host && !this.isOver ? room.bots : []) {
      if (busy.has(bot)) continue;
      const one = crowd.list.filter((other) => !other.job && !other.held && !other.ragdoll && other.look && other.collider).sort((a, b) => a.at.length() - b.at.length())[0];
      if (!one) { if (crowd.want <= this.jobs.size) crowd.setCount(this.jobs.size + 1); break; }
      this.jobs.add(new Job(one, bot, this));
    }

    if (this.isOver) return;
    vacuum.power = 1;
    vacuum.most = time < 0 ? 0 : TANK;
    this.queue.sort((a, b) => a.at - b.at);
    while (this.queue[0]?.at <= time) this.drop(this.queue.shift());
    for (const thing of [...this.world.things]) if (!thing.fixed && !thing.stored && !thing.swallowing && thing !== player.riding && this.isIn(thing.mesh.position)) { if (thing.by) this.take(thing); else this.hop(thing); }
    for (const thing of this.golds) {
      if (thing.gone || thing.stored) { if (thing.gone) this.golds.delete(thing); continue; }
      const { x, y, z } = thing.mesh.position;
      if (Math.random() < delta * 40) this.bits.add(x + Math.random() * 0.5 - 0.25, y + 0.3, z + Math.random() * 0.5 - 0.25, 0, 2.6, 0, { colour: [1, 0.8, 0.25], alpha: 0.9, size: 0.12, life: 1.3 });
    }
    // People count too. They don't stay in there.
    for (const one of crowd.list) {
      if (!one.by) continue;
      if (!one.ragdoll && !one.held) one.by = null;
      else if (one.ragdoll && this.isIn(one.middle())) {
        const { by } = one, at = one.middle();
        one.by = null;
        this.cheer(at, PERSON);
        this.hit(by, PERSON, at);
        one.ragdoll.remove();
        one.ragdoll = null;
        one.collider.setSensor(false);
        one.teleport(new V(SKIP.x + (Math.random() - 0.5) * 3, this.floor + 1.4, SKIP.z - SKIP.deep / 2 - 1.2));
        one.flop(new V(Math.random() * 2 - 1, 4.5, -3.5));
      }
    }
  }
}
