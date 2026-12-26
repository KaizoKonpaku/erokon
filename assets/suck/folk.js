// The other people on the island. They wander, sit down, chat, dance to the radio and fall over.
import * as THREE from "./lib/three.js";
import { Actor } from "./actor.js";
import { groundAt, slopeAt } from "./land.js";
import { randomLook } from "./looks.js";
import * as noise from "./noise.js";

const V = THREE.Vector3;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const NAMES = ["mo", "pip", "juno", "ravi", "bea", "otto", "nia", "finn", "suki", "theo", "ada", "leo", "maya", "gus", "ines", "kofi", "lena", "omar", "tess", "hugo", "yuki", "sam", "rosa", "ben"];
const LINES = {
  hello: ["hi", "oh, hello", "nice day for it", "you again", "hey, good timing", "I was just thinking about you", "lovely island this"],
  more: ["I came here for the sand", "have you tried the cannon?", "the bear is softer than it looks", "I can do a cartwheel, want to see?", "somebody left a buggy over there", "I once walked all the way round. Took ages", "don’t tell anyone, but I can’t swim", "the radio has three songs", "you can build things here, you know", "my legs are tired", "I like your shoes"],
  vacuum: ["please don’t point that at me", "is that thing on?", "I’m not going in the tank", "careful with that"],
  up: ["ow", "I meant to do that", "who did that?", "that was rude", "again!", "my back"],
  tank: ["it was dark in there", "it’s roomy, actually", "never again", "ok that was fun"],
  night: ["it’s getting late", "look at the stars"], rain: ["I’m soaked", "I like the rain"],
};

export class Folk extends Actor {
  constructor(world, kit, player) {
    super(world, kit);
    Object.assign(this, { player, name: pick(NAMES), doing: "stand", left: Math.random() * 3, goal: new V(), stuck: 0, frame: Math.floor(Math.random() * 4), wait: 0, words: null });
  }

  say(text, seconds = 2.6) {
    // Without any words it's only a sound.
    if (typeof text === "number") { super.say(text); return; }
    this.words = { text, left: seconds };
    noise.talk(this.look?.voice ?? 0.5, Math.min(9, Math.ceil(text.length / 4)));
  }

  talk(player) {
    this.doing = "talk";
    this.left = 5;
    this.faces = player;
    const { sky, rainy } = this.world;
    const first = !this.met;
    this.met = true;
    this.say(first ? pick(LINES.hello) : player.tool === "vacuum" && Math.random() < 0.6 ? pick(LINES.vacuum) : rainy && Math.random() < 0.4 ? pick(LINES.rain) : sky === "night" && Math.random() < 0.4 ? pick(LINES.night) : pick(LINES.more));
    this.animator.play(first ? "wave" : "idle_talking", { again: true, then: () => this.animator.play("idle_talking") });
    this.person.mood.smile = 0.5;
  }

  onFlop() { this.wasTank = Boolean(this.fromTank); }
  onStand() { this.doing = "stand"; this.left = 1.5; if (Math.random() < 0.7) this.say(pick(this.wasTank ? LINES.tank : LINES.up), 2); this.wasTank = false; }

  choose() {
    const { world, at } = this, radio = noise.musicOn() && world.radio && !world.radio.stored && world.radio.mesh.position;
    this.person.mood.smile = 0;
    if (radio && radio.distanceTo(at) < 11) { this.doing = "dance"; this.left = 6 + Math.random() * 8; this.animator.play(pick(["dance", "macarena", "twist", "charleston", "chicken", "mickey", "lambada", "russian"])); return; }
    const roll = Math.random();
    if (roll < 0.22) { this.doing = "stand"; this.left = 2 + Math.random() * 4; this.animator.play(this.look.idle); return; }
    if (roll < 0.3) { this.doing = "stand"; const move = pick(["wave", "laugh", "cartwheel", "jacks", "bow", "kick", "backflip", "dance"]); this.left = Math.min(5, this.animator.clips[move].length); this.animator.play(move, { again: true }); return; }
    this.doing = "walk";
    this.left = 24;
    this.runs = Math.random() < 0.2;
    for (let tries = 0; tries < 12; tries += 1) {
      const a = Math.random() * 7, r = radio && Math.random() < 0.6 ? 0 : 5 + Math.random() * 26;
      this.goal.set((radio && !r ? radio.x : at.x) + Math.cos(a) * (r || 4), 0, (radio && !r ? radio.z : at.z) + Math.sin(a) * (r || 4));
      if (Math.hypot(this.goal.x, this.goal.z) < 95 && groundAt(this.goal.x, this.goal.z) > 0.7 && slopeAt(this.goal.x, this.goal.z) < 0.5) break;
    }
  }

  update(delta) {
    if (this.held || !this.look || !this.collider) return;
    const { person, world } = this, eye = world.stage.camera.position, far = eye.distanceTo(this.at);
    if (this.words) { this.words.left -= delta; person.mood.open = this.words.left > 0.8 ? 0.15 + 0.35 * Math.abs(Math.sin(world.time * 14)) : 0; if (this.words.left <= 0) { this.words = null; person.mood.open = 0; } }
    if (this.updateRagdoll(delta)) { this.pose(delta); person.live(delta, world.time); return; }

    this.left -= delta;
    // Whoever has a job does that, and the others do whatever they like.
    if (this.job) this.job.think(delta);
    else if (this.left <= 0) this.choose();
    let want = 0;
    if (this.doing === "walk") {
      const dx = this.goal.x - this.at.x, dz = this.goal.z - this.at.z, gap = Math.hypot(dx, dz);
      if (gap < 0.7) this.left = 0;
      want = this.job?.pace ?? (this.runs ? 3.2 : 1.25);
      const turn = Math.atan2(dx, dz);
      this.yaw += Math.atan2(Math.sin(turn - this.yaw), Math.cos(turn - this.yaw)) * Math.min(1, delta * 4);
      if (groundAt(this.at.x + Math.sin(this.yaw) * 1.5, this.at.z + Math.cos(this.yaw) * 1.5) < 0.2) this.left = 0;
    } else if (this.doing === "talk" && this.faces) {
      const turn = Math.atan2(this.faces.at.x - this.at.x, this.faces.at.z - this.at.z);
      this.yaw += Math.atan2(Math.sin(turn - this.yaw), Math.cos(turn - this.yaw)) * Math.min(1, delta * 6);
    }
    const ease = Math.min(1, delta * 7), size = person.scale.x;
    want *= Math.sqrt(size);
    this.speed.x += (Math.sin(this.yaw) * want - this.speed.x) * ease;
    this.speed.z += (Math.cos(this.yaw) * want - this.speed.z) * ease;
    this.speed.y = Math.max(-30, this.speed.y - world.gravity * delta);
    const before = this.at.clone(), falling = this.move(delta);
    if (this.ground && falling < -15) { this.flop(new V(0, 1, 0)); this.pose(delta); return; }
    const pace = Math.hypot(this.at.x - before.x, this.at.z - before.z) / Math.max(0.001, delta);
    if (this.doing === "walk") {
      this.stuck = pace < want * 0.3 ? this.stuck + delta : 0;
      if (this.stuck > 0.8) { this.left = 0; this.stuck = 0; this.job?.blocked(); }
      const { walk } = this.look, special = walk !== "walk" && !this.runs;
      this.animator.play(this.runs ? "jog" : walk, { speed: (this.runs ? want / 2.8 : want / Math.max(0.6, special ? this.player.speeds[walk] ?? 1 : 1.12)) / Math.sqrt(size) });
      if (far < 14) this.steps(delta, pace, 0.35);
    }
    if (this.sea() - this.at.y > this.tall * 0.7) { this.speed.y = 2; this.animator.play("swim_idle"); if (this.doing !== "walk" && !this.job) this.choose(); }

    // People far away move at half the pace, which nobody can tell from there.
    this.frame += 1;
    this.wait += delta;
    if (far > 45 && this.frame % 3) { person.position.copy(this.at); return; }
    this.pose(this.wait);
    person.live(this.wait, world.time, pace);
    this.wait = 0;
    for (const name of ["wisps", "lashes", "fur", "beard"]) { const mesh = person.parts.get(name); if (mesh) mesh.visible = far < (name === "fur" || name === "beard" ? 40 : 18); }
  }
}

export class Crowd {
  constructor(world, kit, player) { Object.assign(this, { world, kit, player, list: [], want: 0, busy: false }); }

  async setCount(count) {
    this.want = count;
    if (this.busy) return;
    this.busy = true;
    while (this.list.length > this.want) this.remove(this.list.findLast((one) => !one.held) ?? this.list.at(-1));
    while (this.list.length < this.want) {
      const a = Math.random() * 7, r = 7 + Math.random() * 20;
      // eslint-disable-next-line no-await-in-loop
      await this.add(randomLook(this.kit.sliders.list), new V(this.player.at.x * 0.5 + Math.cos(a) * r, 0, this.player.at.z * 0.5 + Math.sin(a) * r));
      await new Promise((done) => setTimeout(done, 60));
    }
    this.busy = false;
  }

  async add(look, at) {
    const one = new Folk(this.world, this.kit, this.player);
    at.y = groundAt(at.x, at.z) + 0.05;
    if (at.y < 0.6) at.set(6, groundAt(6, 10) + 0.05, 10);
    one.teleport(at);
    one.yaw = Math.random() * 7;
    this.list.push(one);
    await one.dress(look);
    return one;
  }

  remove(one) {
    this.list.splice(this.list.indexOf(one), 1);
    one.job?.leave();
    const { tank } = this.player.vacuum, i = tank.findIndex((item) => item.person === one);
    if (i >= 0) { tank.splice(i, 1); this.player.vacuum.fillShelf(); }
    one.leave();
  }

  update(delta) { for (const one of this.list) one.update(delta); }
}
