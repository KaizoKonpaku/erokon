// What a bot thinks about: walking about, being silly, getting out of the way, and shooting back.
import * as THREE from "../suck/lib/three.js";
import { launchSpeed } from "./shots.js";

const V = THREE.Vector3;
const { clamp } = THREE.MathUtils;
export const any = (list) => list[Math.floor(Math.random() * list.length)];
export const NAMES = ["biscuit", "noodle", "waffle", "pickle", "tofu", "bean", "mochi", "pepper", "crumb", "dumpling", "radish", "toast"];
const SILLY = ["wave", "dance", "laugh", "jacks", "backflip", "spin", "wiggle", "breakdance", "handstand", "bounce", "howl"];
const WORDS = { hit: ["ha", "got you", "bye", "nice", "again"], hurt: ["ouch", "hey", "rude", "my back"], miss: ["nope", "so close", "try again"], bored: ["hello", "come here", "I’m over here", "la la la"] };

// How to pull a slingshot so that whatever is in it comes down on a spot.
export const solve = (from, to, back) => {
  const fast = launchSpeed(back), flat = Math.hypot(to.x - from.x, to.z - from.z), high = to.y - from.y, g = 9.81, inside = fast ** 4 - g * (g * flat * flat + 2 * high * fast * fast);
  if (inside < 0) return null;
  const angle = Math.atan((fast * fast - Math.sqrt(inside)) / (g * flat));
  // The pouch goes the other way, and only so far up and down.
  return { y: clamp((0.05 + Math.tan(angle)) / (0.5 * back), -1, 1.6), yaw: Math.atan2(to.x - from.x, to.z - from.z) };
};

export class Brain {
  constructor(room, player) { Object.assign(this, { room, player, plan: "wait", left: 0.6 + Math.random() * 2, goal: null, good: 0.35 + Math.random() * 0.5, shots: 0, calm: 3 }); }

  get runner() { return this.player.runner; }
  say(kind, odds = 0.3) { if (Math.random() < odds) this.room.chat(this.player.id, any(WORDS[kind])); }
  // Somewhere to go, with a bit of room around it.
  spot() {
    let best = null;
    for (let i = 0; i < 7; i += 1) {
      const a = Math.random() * Math.PI * 2, far = 4 + Math.random() * 10.5, spot = new V(Math.sin(a) * far, 0, Math.cos(a) * far - 1), room = Math.min(...[...this.room.players.values()].filter((one) => one !== this.player && !one.out && one.runner).map(({ runner: { at } }) => Math.hypot(at.x - spot.x, at.z - spot.z)), 9);
      if (!best || room > best.room) best = { spot, room };
      if (room > 4.5) break;
    }
    return best.spot;
  }
  next() {
    const { room, player } = this, dice = Math.random();
    player.runner.letGo();
    this.goal = null;
    if (dice < 0.62 && room.canShoot(player)) { this.plan = "set"; this.goal = this.spot(); this.left = 2.6; this.shots = 1 + Math.floor(Math.random() * 3); }
    else if (dice < 0.86) { this.plan = "walk"; this.goal = this.spot(); this.left = 5; this.runs = Math.random() < 0.55; }
    else { this.plan = "wait"; this.left = 1.5 + Math.random() * 2; this.runner.emote(any(SILLY)); this.say("bored", 0.25); }
  }
  pickTarget() { const { room, player } = this, near = [...room.players.values()].filter((one) => one !== player && !one.out && one.runner?.standing && !one.runner.stayPut).map((one) => ({ one, far: one.runner.at.distanceTo(this.runner.at) })).filter(({ far }) => far > 4 && far < 30); return near.length ? near.sort((a, b) => a.far * (0.6 + Math.random()) - b.far * (0.6 + Math.random()))[0].one : null; }

  // Someone points their slingshot this way.
  worry(delta) {
    this.calm -= delta;
    if (this.calm > 0 || this.runner.using) return;
    this.calm = 0.9 + Math.random() * 1.6;
    if (Math.random() < this.good * 0.7) { const { wish, yaw } = this.runner, side = Math.random() < 0.5 ? 1 : -1; wish.way.set(Math.cos(yaw) * side, 0, -Math.sin(yaw) * side); this.runner.roll(); }
    else if (Math.random() < 0.3) this.runner.wish.jump = true;
  }

  think(delta) {
    const { room, player, runner } = this, { wish, at } = runner, { sling } = player;
    wish.way.set(0, 0, 0);
    wish.run = false;
    this.left -= delta;
    if (!runner.standing) { if (runner.lying && !this.hurt) { this.hurt = true; this.say("hurt", 0.3); } this.plan = "wait"; this.left = 0.8 + Math.random(); return; }
    this.hurt = false;
    if (this.plan === "wait") { if (this.left <= 0) this.next(); return; }
    if (this.plan === "walk" || this.plan === "set") {
      const dx = this.goal.x - at.x, dz = this.goal.z - at.z, gap = Math.hypot(dx, dz);
      if (gap < 0.8 || this.left <= 0) {
        if (this.plan === "walk") { this.plan = "wait"; this.left = 0.3 + Math.random() * 1.6; return; }
        this.target = this.pickTarget();
        if (!this.target) { this.plan = "wait"; this.left = 1; return; }
        const to = this.target.runner.at;
        room.putSling(player, Math.atan2(to.x - at.x, to.z - at.z));
        this.plan = "aim";
        this.time = 0;
        this.long = 0.9 + Math.random() * 0.9;
        this.off = [(Math.random() - 0.5) * 0.16 * (1.2 - this.good), (Math.random() - 0.5) * 0.5 * (1.2 - this.good)];
        return;
      }
      wish.way.set(dx / gap, 0, dz / gap);
      wish.run = this.plan === "walk" ? this.runs : gap > 4;
      // Stuck against something: jump, then go somewhere else.
      this.stuck = runner.speed.length() < 0.7 ? (this.stuck ?? 0) + delta : 0;
      if (this.stuck > 0.5) { wish.jump = true; if (this.stuck > 1.2) { this.stuck = 0; this.goal = this.spot(); } }
      return;
    }
    // ---- aiming: turn towards them, pull back, a little ahead of where they are going
    const { target } = this;
    if (!runner.using || !target?.runner.look || target.out) { sling.rest(); this.plan = "wait"; this.left = 0.5; return; }
    this.time += delta;
    const from = sling.pouch, body = target.runner, far = body.at.distanceTo(from), back = clamp(0.42 + far * 0.018, 0.5, 0.95), aim = body.at.clone().setY(body.at.y + body.tall * 0.55).addScaledVector(new V(body.speed.x, 0, body.speed.z), (far / launchSpeed(back)) * this.good), answer = solve(from, aim, back);
    if (!answer) { sling.rest(); this.plan = "wait"; this.left = 0.4; return; }
    sling.face(sling.yaw + Math.atan2(Math.sin(answer.yaw + this.off[0] - sling.yaw), Math.cos(answer.yaw + this.off[0] - sling.yaw)) * Math.min(1, delta * 5));
    if (sling.put && !sling.busy) sling.pull(0, answer.y + this.off[1] * 0.3, back * clamp((this.time - 0.25) / this.long, 0.02, 1));
    if (this.time > this.long + 0.35 + (sling.put ? 0 : 2.5)) {
      if (sling.put && sling.aim.on) room.fire(player); else sling.rest();
      this.shots -= 1;
      this.time = -0.6 - Math.random() * 0.5;
      this.off = [(Math.random() - 0.5) * 0.16 * (1.2 - this.good), (Math.random() - 0.5) * 0.5 * (1.2 - this.good)];
      if (this.shots <= 0) { this.plan = "wait"; this.left = 0.7; } else this.target = this.pickTarget() ?? target;
    }
  }
}
