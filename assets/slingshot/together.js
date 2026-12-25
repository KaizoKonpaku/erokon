// Playing together: everyone in a room runs about, puts up a slingshot and shoots at everyone else.
import { rumble, setControls } from "../controls.js";
import { Inputs } from "../suck/inputs.js";
import { groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import * as noise from "../suck/noise.js";
import { recall, remember } from "../suck/panel.js";
import { RAPIER } from "../suck/world.js";
import { any, Brain, NAMES, solve } from "./bots.js";
import { FLIES, SHAPES, shapeNamed } from "./flight.js";
import { library, MOST_SHARED } from "./library.js";
import { MOST, Net } from "./net.js";
import { FLYING, FOOT, LOADED, pack, unpack } from "./pack.js";
import { IN_FLIGHT, Model, PAST_FORK } from "./people.js";
import { Runner } from "./runner.js";
import { launchSpeed, linesOf, makeBall, Path, SHOTS, TRAILS } from "./shots.js";
import { Sling } from "./sling.js";
import { boxed, sortOf } from "./sorts.js";
import { LAYOUTS, Targets } from "./targets.js";

const V = THREE.Vector3, Q = THREE.Quaternion;
const { clamp, lerp, degToRad, radToDeg } = THREE.MathUtils;
const round = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const ahead = (yaw, far = 1) => new V(Math.sin(yaw) * far, 0, Math.cos(yaw) * far);
export const SKIES = ["day", "sunset", "cloudy", "night"];
export const WAYS = { free: "just mess about", time: "most hits in 3 minutes", last: "last one standing" };
const LONG = 180000, READY = 3300, HEARTS = 3, BEAT = 0.05, FIRST_BOT = 200;
// Nobody else is there yet.
const ALONE = { me: 1, isHost: true, code: "", get now() { return performance.now(); }, say() {}, rush() {}, line: () => 0, kick() {}, close() {} };

// ---- everything that comes from someone else is checked first
const num = (value, low, high, otherwise = 0) => (Number.isFinite(value) ? clamp(value, low, high) : otherwise);
const spotOf = (list) => new V(num(list?.[0], -200, 200), num(list?.[1], -20, 80), num(list?.[2], -200, 200));
const speedOf = (list) => new V(...[0, 1, 2].map((i) => num(list?.[i], -60, 60))).clampLength(0, 60);
const words = (text, most) => String(text ?? "").replace(/[\p{C}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, most);
export const cleanName = (text) => words(text, 16);
const neat = (v) => v.toArray().map((n) => Math.round(n * 1000) / 1000);
const cleanShape = (given) => {
  if (typeof given === "string") return shapeNamed(SHAPES[given] ? given : "dive");
  const shape = { name: "your own", arms: num(given?.arms, 0, 1), legs: num(given?.legs, 0, 1), curl: num(given?.curl, 0, 1), flies: FLIES.some(([name]) => name === given?.flies) ? given.flies : "head", limp: Boolean(given?.limp), rolls: Boolean(given?.rolls), turns: {} };
  for (const [bone, turn] of Object.entries(given?.turns ?? {}).slice(0, 40)) if (/^[a-z_0-9]{1,20}$/.test(bone) && Array.isArray(turn)) shape.turns[bone] = [0, 1, 2].map((i) => num(turn[i], -180, 180));
  return shape;
};

export class Room {
  // tools: everything the game already has, see slingshot.js.
  constructor(tools) {
    Object.assign(this, tools, {
      players: new Map(), flyers: new Set(), balls: [], net: ALONE, me: null, targets: null, round: { mode: "free", on: false, starts: 0, ends: 0 }, put: "mix", feed: [], clock: 0, sendIn: 0, thingsIn: 0, tellAll: 0, blame: null, last: null, force: 0, wants: false, bot: FIRST_BOT, brought: true, wanted: new Map(), gave: new Map(),
      name: cleanName(recall("sling-name", "")) || any(NAMES), ammo: recall("sling-room-ammo", "stone"), eye: { yaw: 0, pitch: -0.14, zoom: 1 }, cam: { at: new V(), far: 4, side: 0, fov: 55, quick: 30, way: "" }, path: new Path(46),
    });
    this.wires = { join: () => {}, leave: (id) => this.away(id), message: (from, message) => { try { this.hear(from, message); } catch (problem) { console.warn("room", problem); } }, quick: (buffer) => { try { this.quick(buffer); } catch { /* not for us */ } }, wants: (name) => this.wanted.has(name.slice(6)), file: (from, name, bytes) => this.takeModel(name.slice(6), bytes), lost: (why) => this.onLost?.(why) };
  }
  // From here on the whole place belongs to the room.
  build() {
    this.takeOver();
    this.stage.scene.add(this.path);
    library.ask = (id) => this.askFor(id);
    this.inputs = new Inputs(this.canvas, { KeyZ: "roll", ControlLeft: "roll", KeyF: "second", KeyQ: "tool", KeyL: "tool", KeyK: "turn", KeyR: "turn", KeyT: "talk", KeyC: "character", Tab: "things", KeyP: "things", KeyB: "", KeyM: "", Backspace: "", Delete: "", AltLeft: "", ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`Digit${i + 1}`, `ammo${i}`])) });
    Object.assign(this.world, { onHit: (who, how) => this.wasHit(who, how), onLand: (who, v) => this.landed(who, v), onArrive: (who) => this.arrived(who), onDodge: null, quiet: false });
    const on = () => this.inputs.on;
    addEventListener("pagehide", () => this.close());
    setControls({ back: () => { if (this.game.open) this.shut(); else this.show("room"); }, aim: { isOn: on, usedPad() {}, move() {}, press() {}, push() {}, release() {}, resize() {}, leave() {} } });
  }

  get host() { return this.net.isHost; }
  get all() { return [...this.players.values()].filter(({ runner }) => runner); }
  get playing() { return this.all.filter(({ out }) => !out); }
  clean(look) { return this.sorts.clean(look); }

  // How you look yourself. The first time you're somebody new.
  mine() {
    const kept = recall("sling-me", null), look = this.clean(kept ?? { ...this.sorts.person.random(), name: "" });
    if (!kept) remember("sling-me", look);
    return look;
  }

  // ---- coming in and going out
  // bots: how many. code: someone else's room. online: a new room that friends can come into.
  async open({ bots = 0, code = "", online = false }) {
    const look = this.mine();
    if (code) {
      this.net = new Net(this.wires, { alone: this.nearby });
      await this.net.join(code);
      this.build();
      const welcome = new Promise((done, fail) => { this.welcomed = done; setTimeout(() => fail(new Error("slow")), 20000); });
      this.net.say({ t: "hello", name: this.name, look }, 1);
      await welcome;
    } else {
      if (online) await this.letIn();
      this.build();
      this.setTargets();
      this.me = await this.add({ id: 1, name: this.name, look, here: true });
      this.putDown(this.me);
    }
    this.pick(this.ammo);
    for (let i = 0; i < bots; i += 1) await this.addBot();
  }
  async letIn() {
    if (this.net !== ALONE) return this.net.code;
    const net = new Net(this.wires, { alone: this.nearby });
    try { await net.host(); } catch (problem) { net.close(); throw problem; }
    this.net = net;
    return net.code;
  }
  close() { if (this.host) this.net.say({ t: "shut" }); this.net.close(); }

  async add({ id, name, look, bot = false, here = false, points = 0, hearts = HEARTS, out = false }) {
    const player = { id, name: cleanName(name) || any(NAMES), bot, here, look: null, runner: null, sling: new Sling(this.world), points, hearts, out, load: "stone", dummy: null, shape: shapeNamed("dive"), words: "", wordsTill: 0, fired: 0, spoke: 0, gone: false };
    this.players.set(id, player);
    if (bot && here) player.brain = new Brain(this, player);
    await this.dress(player, look);
    this.changed();
    return player;
  }
  // The same kind of body changes clothes. Another kind of body takes its place.
  async dress(player, given) {
    const wanted = this.clean(given), still = () => !player.gone && player.look === wanted;
    player.look = wanted;
    const look = await this.shownAs(wanted, player.here, () => { if (still()) this.putOn(player, wanted, wanted).catch((problem) => console.warn("room", problem)); });
    if (still()) await this.putOn(player, wanted, look);
  }
  async putOn(player, wanted, look) {
    const kind = sortOf(look), sort = this.sorts[kind], old = player.runner;
    if (old?.kin === kind) { await old.dress(look); old.spot.size = look.size; old.animator.play(old.rest); return; }
    const runner = new Runner(this.world, sort.kit(look), kind === "person" ? this.poser : null, { id: player.id, name: player.name, here: player.here });
    Object.assign(runner, { kin: kind, sling: player.sling, inside: 0, out: player.out });
    runner.onLook = (next) => this.newLook(player, next);
    runner.onMiss = () => this.film.pop("nope", runner.at.clone().setY(runner.at.y + runner.tall));
    await runner.dress(look);
    if (player.gone || player.look !== wanted) { runner.leave(); return; }
    runner.spot.size = look.size;
    if (old) { runner.teleport(old.at.clone()); runner.yaw = old.yaw; this.unload(player, false); old.free(); old.leave(); }
    player.runner = runner;
    this.puff(runner.middle());
  }
  // Models people bring come from whoever has them. Until then, and if whoever made the room doesn't want them, there's a cardboard box.
  async shownAs(look, here, then) {
    if (!look.model) return look;
    if (!here && !this.brought) return boxed(look);
    if (await library.mine(look.model)) return look;
    library.get(look.model).then(then).catch((problem) => console.warn("room", problem.message));
    return boxed(look);
  }
  hasModel(id, player) { return player.look?.model === id || player.dummyLook?.model === id; }
  askFor(id) {
    const { wanted } = this, from = this.host ? [...this.players.values()].find((one) => !one.here && this.hasModel(id, one))?.id : 1;
    if (wanted.has(id)) return wanted.get(id).promise;
    if (!from || this.net === ALONE) throw new Error("nobody has that model");
    const one = {};
    one.promise = new Promise((done, fail) => { Object.assign(one, { done, fail }); });
    one.timer = setTimeout(() => { wanted.delete(id); one.fail(new Error("that model didn’t come")); }, 90000);
    wanted.set(id, one);
    this.net.say({ t: "want", model: id }, from);
    return one.promise;
  }
  takeModel(id, bytes) {
    const one = this.wanted.get(id);
    if (!one) return;
    clearTimeout(one.timer);
    this.wanted.delete(id);
    library.take(id, bytes).then(one.done, one.fail);
  }
  // Only what somebody in this room is made of gets sent, and only now and then.
  async giveModel(to, id) {
    if (typeof id !== "string" || ![...this.players.values()].some((one) => (this.host || one.here) && this.hasModel(id, one))) return;
    const key = `${to} ${id}`, now = performance.now();
    if (now - (this.gave.get(key) ?? -1e9) < 15000) return;
    this.gave.set(key, now);
    const bytes = await library.bytes(id);
    if (bytes.byteLength > MOST_SHARED) { if (this.hasModel(id, this.me)) this.tell("your model is too big to send, so the others see a box"); return; }
    this.net.file(`model ${id}`, bytes, to);
  }
  newLook(player, look) {
    player.look = structured(look);
    if (player === this.me) remember("sling-me", look);
    clearTimeout(this.lookTimer);
    this.lookTimer = setTimeout(() => this.net.say({ t: "look", id: player.id, look }), 350);
  }
  away(id) {
    const player = this.players.get(id);
    if (!player) return;
    player.gone = true;
    this.players.delete(id);
    if (player.runner) { this.puff(player.runner.middle()); player.runner.free(); player.runner.leave(); }
    player.dummy?.leave();
    player.sling.leave();
    for (const flyer of this.flyers) if (flyer.model === player.runner || flyer.model === player.dummy) this.flyers.delete(flyer);
    if (this.host) this.net.say({ t: "left", id });
    if (!player.bot) this.tell(`${player.name} left`);
    this.changed();
  }
  puff(at) { this.bits.burst(at, 24, { speed: 1.8, up: 1.8, spread: 0.6, colour: [0.92, 0.9, 0.86], alpha: 0.5, size: 0.24, grow: 0.9, life: 0.7 }); }

  // ---- bots, only on the screen of whoever made the room
  async addBot(look = null) {
    if (!this.host || this.players.size >= MOST) return;
    const taken = new Set([...this.players.values()].map(({ name }) => name)), used = [...this.players.values()].filter(({ bot }) => bot).length, mine = this.crew.filter(({ name }) => !taken.has(name));
    // First the ones you already have, then new ones.
    const pick = look ? { look, name: any(NAMES.filter((name) => !taken.has(name))) } : mine[0] && used < 2 ? mine[0] : { look: this.sorts[any(["person", "animal", "thing"])].random(), name: any(NAMES.filter((name) => !taken.has(name))) };
    this.bot = this.bot >= 250 ? FIRST_BOT : this.bot + 1;
    const id = this.bot, bot = await this.add({ id, name: pick.name, look: { ...pick.look, name: "" }, bot: true, here: true });
    this.putDown(bot);
    bot.load = any(Object.keys(SHOTS));
    this.net.say({ t: "enter", ...this.about(bot) });
    this.sendBoard();
  }
  dropBot() { const bot = [...this.players.values()].filter((one) => one.bot).at(-1); if (bot) this.away(bot.id); return Boolean(bot); }

  // ---- where everyone starts
  spotFor(player) {
    const others = this.all.filter((one) => one !== player && !one.out).map(({ runner }) => runner.at), blocked = [...this.world.things].map(({ body, round: size }) => ({ at: body.translation(), size }));
    let best = null;
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2, x = Math.sin(a) * 10.4, z = Math.cos(a) * 10.4 - 1.5, gap = Math.min(30, ...others.map((at) => Math.hypot(at.x - x, at.z - z))) - (blocked.some(({ at, size }) => Math.hypot(at.x - x, at.z - z) < size + 0.8) ? 40 : 0) + Math.random() * 0.5;
      if (!best || gap > best.gap) best = { gap, x, z, yaw: Math.atan2(-x, -1.5 - z) };
    }
    return best;
  }
  putDown(player, spot = this.spotFor(player)) {
    const { runner } = player;
    if (!runner) return;
    this.unload(player, false);
    runner.letGo();
    runner.free();
    if (runner.ragdoll) runner.stand();
    Object.assign(runner, { inside: 0, getting: 0, emoting: null, dash: null, safe: 1, yaw: spot.yaw });
    runner.collider.setSensor(false);
    runner.speed.set(0, 0, 0);
    runner.teleport(new V(spot.x, groundAt(spot.x, spot.z) + 0.03, spot.z));
    Object.assign(runner.person.mood, { open: 0, up: 0, sad: 0 });
    this.puff(runner.middle());
    if (player === this.me) Object.assign(this.eye, { yaw: spot.yaw, pitch: -0.14 });
  }

  // ---- what everyone says to each other
  hear(from, message) {
    if (message.t === "want") { this.giveModel(from, message.model).catch((problem) => console.warn("room", problem.message)); return; }
    const { t } = message, boss = from === 1 && !this.host, id = message.id ?? from, player = this.players.get(id), theirs = player && (id === from || (boss && player.bot));
    if (this.host) {
      if (t === "hello") { this.welcome(from, message); return; }
    } else if (boss) {
      if (t === "welcome") { this.arriveIn(message); return; }
      if (t === "enter") { if (!this.players.has(message.id) && message.id !== this.net.me) this.enter(message); return; }
      if (t === "left") { this.away(message.id); return; }
      if (t === "board") { this.takeBoard(message.all); return; }
      if (t === "round") { this.takeRound(message); return; }
      if (t === "place") { this.takePlace(message); return; }
      if (t === "boom") { const one = this.targets?.all[message.i]; if (one && !one.thing.gone) this.targets.bang(one); return; }
      if (t === "shut") { this.onLost?.(message.why === "away" ? "away" : "gone"); return; }
    }
    if (!theirs || player.here) { if (t === "hit" && player?.here) return; if (!["shove", "grab"].includes(t)) return; }
    if (t === "name") { player.name = cleanName(message.name) || player.name; this.changed(); }
    else if (t === "look") { if (performance.now() - (player.lookAt ?? -9999) < 200) return; player.lookAt = performance.now(); this.dress(player, message.look).catch(() => {}); }
    else if (t === "sling") { if (message.at) player.sling.place(num(message.at[0], -200, 200), num(message.at[1], -200, 200), num(message.yaw, -9, 9), player.runner?.tall); else player.sling.away(); }
    else if (t === "load") this.fill(player, message);
    else if (t === "fire") this.shoot(player, message, clamp((this.net.now - num(message.time, 0, 1e13)) / 1000, 0, 0.12));
    else if (t === "hit") { this.showHit(message); this.count(message); }
    else if (t === "say") this.speak(player, message.text);
    else if (t === "shove") this.shoved(this.players.get(message.who), this.players.get(from), message.way);
    else if (t === "grab") this.grabbed(this.players.get(message.who), this.players.get(from));
  }
  quick(buffer) {
    if (buffer.byteLength < 8) return;
    if (new Uint8Array(buffer)[0] === 0) { if (!this.host) this.takeThings(buffer); return; }
    const one = unpack(buffer), player = one && this.players.get(one.id);
    if (player?.runner && !player.here) player.runner.hear(one, this.net.now);
  }
  about({ id, name, look, bot, points, hearts, out, sling, load, dummy, dummyLook, shape }) { return { id, name, look, bot, points, hearts, out, sling: sling.visible ? { at: [sling.position.x, sling.position.z], yaw: sling.yaw } : null, load: { what: load, shape, ...(dummy ? { look: dummyLook } : {}) } }; }
  async welcome(from, { name, look }) {
    if (this.players.has(from)) return;
    while (this.players.size >= MOST) if (!this.dropBot()) { this.net.kick(from); return; }
    const taken = [...this.players.values()].map((one) => one.name);
    let called = cleanName(name) || any(NAMES);
    for (let i = 2; taken.includes(called); i += 1) called = `${cleanName(name).slice(0, 13)} ${i}`;
    // In the middle of the last one standing, new people watch first.
    const out = this.round.on && this.round.mode === "last", everyone = [...this.players.values()].map((one) => this.about(one));
    const player = await this.add({ id: from, name: called, look, out });
    if (!player.runner) return;
    this.net.say({ t: "enter", ...this.about(player) });
    this.net.say({ t: "welcome", all: everyone, name: called, out, round: { ...this.round, now: this.net.now }, sky: this.game.sky, put: this.put, brought: this.brought, spot: this.spotFor(player) }, from);
    this.tellAll = 4;
    this.sendBoard();
    this.tell(`${called} is here`);
    noise.ding(3);
  }
  async arriveIn({ all, name, out, round: now, sky, put, brought, spot }) {
    if (this.me) return;
    this.name = cleanName(name);
    this.takePlace({ sky, put, brought });
    this.takeRound(now);
    this.me = await this.add({ id: this.net.me, name: this.name, look: this.mine(), here: true, out: Boolean(out) });
    this.putDown(this.me, { x: num(spot?.x, -60, 60), z: num(spot?.z, -60, 60), yaw: num(spot?.yaw, -7, 7) });
    this.welcomed();
    for (const one of (Array.isArray(all) ? all : []).slice(0, MOST + 2)) await this.enter(one);
  }
  async enter({ id, name, look, bot, points, hearts, out, sling, load }) {
    if (!Number.isInteger(id) || id < 1 || id > 255 || this.players.size > MOST + 1) return;
    const player = await this.add({ id, name, look, bot: Boolean(bot), points: num(points, 0, 1e6), hearts: num(hearts, 0, HEARTS, HEARTS), out: Boolean(out) });
    if (sling?.at) player.sling.place(num(sling.at[0], -200, 200), num(sling.at[1], -200, 200), num(sling.yaw, -9, 9), player.runner?.tall);
    if (load) this.fill(player, load);
    if (!bot) { this.tell(`${player.name} is here`); noise.ding(3); }
  }

  // ---- the place itself
  setTargets() {
    this.targets?.clear();
    this.targets = new Targets(this.world, this.film, { follows: !this.host, onKnock: () => {}, onBang: (at) => this.film.pop("boom", at, { big: true }), onFuse: (i) => { if (this.host) this.net.say({ t: "boom", i }); } });
    this.targets.put(this.put).catch((problem) => console.warn("targets", problem));
  }
  setPlace({ sky = this.game.sky, put = this.put, brought = this.brought }) { this.takePlace({ sky, put, brought }); this.net.say({ t: "place", sky, put, brought }); }
  takePlace({ sky, put, brought = true }) {
    if (Boolean(brought) !== this.brought) { this.brought = Boolean(brought); for (const player of this.all) if (player.look.model && !player.here) this.dress(player, player.look).catch(() => {}); }
    if (SKIES.includes(sky) && sky !== this.stage.sky) { this.game.sky = sky; this.stage.setSky(sky); }
    if ((LAYOUTS.some(([name]) => name === put) && put !== this.put) || !this.targets) { this.put = put; this.setTargets(); }
  }
  // Whoever made the room now and then says where the knocked over things really are.
  tellThings(real) {
    this.thingsIn -= real;
    this.tellAll = Math.max(0, this.tellAll - real);
    if (this.thingsIn > 0 || !this.targets) return;
    this.thingsIn = 0.125;
    const moving = this.targets.all.map((one, i) => ({ ...one, i, one })).filter(({ thing, down, one }) => { if (thing.gone) return false; if (!thing.body.isSleeping()) one.told = 6; return (one.told = (one.told ?? 0) - 1) > 0 || (this.tellAll && down); }).slice(0, 60);
    if (!moving.length) return;
    const view = new DataView(new ArrayBuffer(8 + moving.length * 13));
    view.setUint8(1, moving.length);
    moving.forEach(({ i, thing: { body } }, n) => { const p = body.translation(), q = body.rotation(), s = q.w < 0 ? -1 : 1, at = 8 + n * 13; view.setUint8(at, i); [p.x, p.y, p.z].forEach((v, k) => view.setInt16(at + 1 + k * 2, clamp(Math.round(v * 160), -32767, 32767))); [q.x, q.y, q.z].forEach((v, k) => view.setInt16(at + 7 + k * 2, Math.round(clamp(v * s, -1, 1) * 32767))); });
    this.net.rush(view.buffer);
  }
  takeThings(buffer) {
    const view = new DataView(buffer), count = view.getUint8(1);
    if (buffer.byteLength < 8 + count * 13) return;
    for (let n = 0; n < count; n += 1) {
      const at = 8 + n * 13, one = this.targets?.all[view.getUint8(at)];
      if (!one || one.thing.gone) continue;
      const { body } = one.thing, p = new V(...[0, 1, 2].map((k) => view.getInt16(at + 1 + k * 2) / 160)), [x, y, z] = [0, 1, 2].map((k) => view.getInt16(at + 7 + k * 2) / 32767), q = new Q(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))).normalize(), off = p.clone().sub(body.translation());
      if (off.length() > 0.7) { body.setTranslation(p, true); body.setRotation(q, true); } else if (off.length() > 0.04) { body.setTranslation(new V().copy(body.translation()).addScaledVector(off, 0.35), true); body.setRotation(new Q().copy(body.rotation()).slerp(q, 0.35), true); }
    }
  }

  // ---- slingshots
  canShoot({ runner, out }) { return Boolean(runner?.standing && runner.ground && !runner.swimming && !runner.stayPut && !runner.dash && !out && !(runner.getting > 0.3)); }
  // Right in front of them, or the one that already stands there.
  putSling(player, yaw) {
    const { runner, sling } = player;
    if (!sling.visible || Math.hypot(runner.at.x - sling.standAt().x, runner.at.z - sling.standAt().z) > 1.3 * sling.big) {
      const { at } = runner, big = clamp(runner.tall / 1.75, 0.42, 2.2), spot = at.clone().add(ahead(yaw, 0.8 * big));
      sling.place(spot.x, spot.z, yaw, runner.tall);
      this.net.say({ t: "sling", id: player.id, at: [sling.position.x, sling.position.z].map((n) => Math.round(n * 100) / 100), yaw: Math.round(yaw * 1000) / 1000 });
    }
    runner.takeHold(sling);
  }
  // Whoever sits in the pouch of this one.
  riderOf(player) { return this.all.find(({ runner }) => runner.state === "loaded" && (runner.here ? runner.inside : runner.moment?.home) === player.id) ?? null; }
  climb(player, owner) {
    const { runner } = player;
    if (!runner.standing || !owner?.sling.visible || (player !== owner && this.riderOf(owner))) return false;
    runner.letGo();
    runner.inside = owner.id;
    runner.rode = 0;
    runner.spot.shape = player.shape;
    runner.load();
    noise.jump();
    return true;
  }
  // Out of the pouch again, next to the slingshot.
  unload(player, hop = true) {
    const { runner } = player;
    if (!runner?.here || runner.state !== "loaded") return;
    const owner = this.players.get(runner.inside), from = owner?.sling.position ?? runner.at, side = ahead((owner?.sling.yaw ?? 0) + Math.PI / 2, 1.3 * (owner?.sling.big ?? 1));
    runner.inside = 0;
    Object.assign(runner.spot, { x: from.x + side.x, z: from.z + side.z, yaw: radToDeg(owner?.sling.yaw ?? 0) });
    if (hop) runner.place(true);
  }

  // what: a ball, "model" for one of their own models, or "me" for themselves.
  fill(player, { what, look, shape }) {
    player.load = SHOTS[what] || what === "model" || what === "me" ? what : "stone";
    player.shape = cleanShape(shape ?? "dive");
    if (player.runner) player.runner.spot.shape = player.shape;
    if (player.load !== "model") { if (player.dummy) { this.puff(player.dummy.middle()); player.dummy.free(); player.dummy.leave(); player.dummy = null; } return; }
    this.makeDummy(player, this.clean(look)).catch((problem) => console.warn("room", problem));
  }
  async makeDummy(player, wanted, here = player.here) {
    player.dummyLook = wanted;
    const look = await this.shownAs(wanted, here, () => { if (!player.gone && player.dummyLook === wanted) this.makeDummy(player, wanted).catch((problem) => console.warn("room", problem)); });
    if (player.gone || player.dummyLook !== wanted) return;
    const kind = sortOf(look), sort = this.sorts[kind], old = player.dummy, { sling } = player, size = Math.min(look.size ?? 1, 2.5);
    if (old && old.kin === kind) { await old.dress({ ...look, size }); old.spot.size = size; old.spot.shape = player.shape; if (old.loaded) old.reshape(); return; }
    const dummy = new Model(this.world, sort.kit(look), kind === "person" ? this.poser : null, `dummy${player.id}`, { name: "", look, spot: { x: sling.position.x, z: sling.position.z, yaw: 0, size, move: "idle", shape: player.shape } });
    Object.assign(dummy, { kin: kind, rested: 9 });
    dummy.save = dummy.forget = dummy.keepLook = () => {};
    dummy.hit = () => {};
    await dummy.dress({ ...look, size });
    if (player.gone || player.dummyLook !== wanted || player.load !== "model") { dummy.leave(); return; }
    old?.leave();
    dummy.person.visible = false;
    dummy.collider.setSensor(true);
    player.dummy = dummy;
  }

  // ---- shooting
  fire(player) {
    const { sling, runner } = player, { aim } = sling;
    if (!aim.on) return;
    const rider = this.riderOf(player), body = rider ?? (player.load === "model" ? player.dummy : null);
    // Nothing in it yet, or hardly pulled.
    if (aim.back < 0.1 || sling.busy || !sling.put || (player.load === "me" && !rider) || (player.load === "model" && !rider && !player.dummy?.loaded) || body?.enter || rider?.runner.enter) { sling.rest(); return; }
    const { from, way, pull } = sling.release(), speed = way.clone().multiplyScalar(launchSpeed(pull));
    const shot = { t: "fire", id: player.id, what: rider ? "rider" : player.load, who: rider?.id ?? 0, at: neat(from), speed: neat(speed), pull: Math.round(pull * 100) / 100, time: Math.round(this.net.now) };
    this.net.say(shot);
    this.shoot(player, shot, 0);
    if (player === this.me) { this.film.kick(2 + pull * 8); this.film.shake(0.08 + pull * 0.16); rumble(0.45 + pull * 0.55); }
    if (runner && !runner.person.isAnimal) runner.animator.over("punch_cross", { fade: 0.05, speed: 1.6 });
  }
  // The same on every screen.
  shoot(player, { what, who, at, speed: way, pull = 0.5 }, age) {
    const now = performance.now(), from = spotOf(at), speed = speedOf(way), { sling } = player, mine = player === this.me, near = clamp(1.4 - from.distanceTo(this.stage.camera.position) / 30, 0, 1);
    if (now - player.fired < 220) return;
    player.fired = now;
    if (!player.here) { sling.pull(0, 0, num(pull, 0, 1)); sling.release(); }
    this.bits.burst(from, 8 + Math.round(num(pull, 0, 1) * 12), { speed: 1.5, up: 0.9, spread: 0.25, colour: [0.86, 0.8, 0.68], alpha: 0.35, size: 0.12, grow: 0.7, life: 0.5 });
    if (near > 0.3 || mine) { noise.boing(what === "rider" || what === "model" ? 1.2 : 1.6); noise.swing(); }
    this.last = { by: player.id, time: now };
    if (what === "rider") {
      const rider = this.players.get(who), { runner } = rider ?? {};
      if (!runner) return;
      if (runner.here && runner.state === "loaded") { runner.settle(); runner.holdAt(from.clone(), speed.clone().normalize()); runner.inside = 0; const thing = runner.launch(speed); for (const collider of thing?.colliders ?? []) collider.setCollisionGroups(PAST_FORK); if (rider === this.me) { this.film.kick(8); this.eye.pitch = -0.22; } }
      this.flyers.add({ by: player.id, who, model: runner, time: 0, touched: new Set(), from });
      this.streak(() => (runner.state === "flying" || runner.lying ? runner.middle() : runner.state === "loaded" ? runner.at.clone() : null), runner.radius * 0.5);
    } else if (what === "model") {
      const { dummy } = player;
      if (!dummy) return;
      if (!dummy.loaded) { dummy.load(); dummy.person.visible = true; }
      dummy.settle();
      dummy.holdAt(from.clone().addScaledVector(speed, age), speed.clone().normalize());
      const thing = dummy.launch(speed);
      for (const collider of thing?.colliders ?? []) collider.setCollisionGroups(PAST_FORK);
      dummy.rested = 0;
      this.flyers.add({ by: player.id, model: dummy, thing, time: 0, touched: new Set(), from });
      this.streak(() => (dummy.rested > 1.2 ? null : dummy.thing ? new V().copy(dummy.thing.body.translation()) : dummy.middle()), dummy.radius * 0.5);
    } else if (SHOTS[what]) this.throwBall(player, what, from, speed, age);
  }
  streak(from, wide, colour = "#ffffff", long = 0.4) { const born = performance.now(); this.film.trail(() => (performance.now() - born > 1600 ? null : from()), { colour, wide: Math.min(0.5, wide), long, strong: 0.5 }); }
  throwBall(player, what, from, speed, age) {
    const kind = SHOTS[what], at = from.clone().addScaledVector(speed, age).setY(from.y + speed.y * age - 4.905 * age * age), v = speed.clone().setY(speed.y - 9.81 * age), side = new V(speed.z, 0, -speed.x).normalize();
    const ball = this.world.addBody(makeBall(what), [RAPIER.ColliderDesc.ball(kind.size)], at, { weight: kind.weight, bounce: kind.bounce ?? 0.25, stuff: kind.stuff ?? "wood", label: "ball" });
    ball.body.setLinvel(v, true);
    ball.body.setAngvel(side.multiplyScalar(14), true);
    ball.radius = kind.size;
    for (const collider of ball.colliders) collider.setCollisionGroups(PAST_FORK);
    const flyer = { by: player.id, thing: ball, time: age, touched: new Set(), from };
    this.flyers.add(flyer);
    if (age > 0.01) this.strike(flyer, [{ a: from.clone(), b: from.clone(), thick: kind.size }], at.clone().sub(from), v, ball.body);
    this.balls.push({ ball, age: 0 });
    this.streak(() => (ball.gone || new V().copy(ball.body.linvel()).length() < 3 ? null : ball.mesh.position), 0.09, TRAILS[what], 0.32);
  }

  // ---- hitting. Everybody decides for themselves whether something hit them, because only they know exactly where they are.
  strike(flyer, lines, step, v, body) {
    const { model } = flyer, fast = v.length();
    for (const player of this.playing) {
      const { runner } = player;
      if (runner === model || flyer.touched.has(player) || !runner.standing || runner.stayPut || (player.id === flyer.by && flyer.time < 0.7)) continue;
      const touch = runner.struckBy(lines, step);
      if (!touch) continue;
      flyer.touched.add(player);
      if (runner.here) {
        this.blame = flyer;
        runner.hit({ was: v.clone(), mass: flyer.thing?.mass ?? model?.person.mass ?? 72, body, spot: touch.at, limb: touch.name });
        this.blame = null;
        if (runner.standing) continue;
      } else {
        // On their own screen they may have jumped away, so here it only bounces off.
        this.bits.burst(touch.at, 10, { speed: 2, up: 1.4, spread: 0.12, colour: [0.85, 0.8, 0.72], size: 0.12, grow: 0.8, life: 0.4 });
        noise.thud(Math.min(6, fast * 0.25));
        if (!model && body) { body.setLinvel({ x: v.x * -0.22, y: Math.abs(v.y) * 0.3 + 1.5, z: v.z * -0.22 }, true); }
      }
      if (model?.flight) model.flight.hit = true;
    }
  }
  watch(delta) {
    for (const flyer of this.flyers) {
      const { model, thing } = flyer, theirs = model instanceof Runner && !model.here, body = theirs ? null : (thing?.gone ? null : thing?.body) ?? model?.thing?.body ?? model?.trunk, v = body ? new V().copy(body.linvel()) : theirs ? model.speed.clone() : null, fast = v?.length() ?? 0;
      flyer.time += delta;
      const groups = (what) => { for (const collider of (thing?.gone ? null : thing?.colliders) ?? []) collider.setCollisionGroups(what); };
      if (thing && !flyer.past && flyer.time > 0.35) { flyer.past = true; groups(IN_FLIGHT); }
      if ((!v && !theirs) || flyer.time > 6 || (flyer.time > (theirs ? 0.7 : 0.2) && fast < 4.5) || (theirs && flyer.time > 0.7 && model.seen === FOOT)) { this.flyers.delete(flyer); if (!model) groups(0xffffffff); this.settled(flyer); continue; }
      if (theirs && model.seen !== FLYING && model.seen !== 3) continue;
      this.strike(flyer, linesOf(flyer), v.clone().multiplyScalar(delta), v, body);
    }
    for (const one of [...this.balls]) if ((one.age += delta) > 9 || this.balls.length > 34) { this.balls.splice(this.balls.indexOf(one), 1); if (!one.ball.gone) { this.bits.burst(one.ball.mesh.position, 5, { speed: 0.6, up: 0.6, colour: [0.9, 0.88, 0.84], alpha: 0.4, size: 0.1, grow: 0.5, life: 0.4 }); this.world.remove(one.ball); } }
  }
  // How far somebody flew.
  settled({ model, from, who }) { if (!who || model !== this.me?.runner) return; const { at } = model, far = Math.hypot(at.x - from.x, at.z - from.z); if (far > 3) this.film.pop(`${far.toFixed(1)} m`, model.middle()); }

  // One of the ones on this screen was hit.
  wasHit(runner, { spot, fast, head }) {
    const flyer = this.blame, recent = performance.now() - (this.last?.time ?? -9999) < 2500 ? this.last.by : 0, by = flyer?.by ?? recent;
    const note = { t: "hit", id: runner.number, by, who: flyer?.model instanceof Runner ? flyer.model.number : 0, head: Boolean(head), at: neat(spot), fast: Math.round(fast) };
    this.net.say(note);
    this.showHit(note);
    this.count(note);
  }
  showHit({ id, by, who, head, at, fast }) {
    const spot = spotOf(at), quick = num(fast, 0, 80), victim = this.players.get(id), shooter = this.players.get(by), mine = by === this.me?.id || who === this.me?.id, hurt = id === this.me?.id, rider = this.players.get(who);
    if (!victim) return;
    this.film.ring(spot, { size: 0.4 + Math.min(0.9, quick * 0.03), long: 0.32 });
    this.film.flash(spot, 3 + quick * 0.2, "#fff2dd");
    if (hurt) this.film.shake(0.5);
    if (rider?.runner.here && rider.runner.flight) rider.runner.flight.hit = true;
    if (mine && !hurt) { noise.ding(this.streakOf = Math.min(7, (performance.now() - (this.hitAt ?? -9999) < 9000 ? this.streakOf ?? 0 : -1) + 1)); this.hitAt = performance.now(); this.film.pop(head ? "headshot +150" : by === this.me.id ? "+100" : "+50", spot, { big: true }); rumble(0.6); }
    if (!shooter) { if (hurt) this.tell("you got knocked over"); return; }
    if (shooter === victim) this.tell(`${victim.name} hit ${hurt ? "yourself" : "themselves"}`.replace(/^.* hit yourself/, "you hit yourself"));
    else this.tell(`${shooter === this.me ? "you" : shooter.name} → ${hurt ? "you" : victim.name}`);
  }
  // Points are only counted on the screen of whoever made the room.
  count({ id, by, who, head }) {
    if (!this.host) return;
    const victim = this.players.get(id), shooter = this.players.get(by), rider = this.players.get(who), { round: now } = this, going = now.on && this.net.now > now.starts;
    if (!victim || victim.out || (now.on && !going)) return;
    if (shooter && shooter !== victim) { shooter.points += head ? 150 : 100; if (rider && rider !== shooter && rider !== victim) rider.points += 50; }
    if (going && now.mode === "last" && shooter) {
      victim.hearts = Math.max(0, victim.hearts - 1);
      if (!victim.hearts) { victim.out = true; this.tell(`${victim.name} is out`); }
    }
    this.sendBoard();
    this.judge();
  }
  sendBoard() { const all = [...this.players.values()].map(({ id, points, hearts, out }) => [id, points, hearts, Number(out)]); this.net.say({ t: "board", all }); this.takeBoard(all); }
  takeBoard(all) {
    for (const [id, points, hearts, out] of Array.isArray(all) ? all : []) {
      const player = this.players.get(id);
      if (!player) continue;
      Object.assign(player, { points: num(points, 0, 1e7), hearts: num(hearts, 0, 9), out: Boolean(out) });
      if (player.runner && player.runner.out !== player.out) { player.runner.out = player.out; if (player.out) { player.sling.rest(); player.sling.away(); if (player === this.me) this.say("You’re out. Watch the others till the next round.", 7); } else if (player.runner.collider) player.runner.collider.setSensor(false); }
    }
    this.changed();
  }

  // ---- shoving, and putting someone who lies there into your slingshot
  shove() {
    const { me } = this;
    if (!me.runner.punch()) return;
    setTimeout(() => {
      const { runner } = me, front = ahead(runner.yaw);
      for (const other of this.playing) {
        if (other === me || !other.runner.standing) continue;
        const to = other.runner.middle().sub(runner.middle()), reach = 1.15 + runner.r + other.runner.r;
        if (to.length() > reach || to.setY(0).normalize().dot(front) < 0.35) continue;
        const way = neat(front.clone().multiplyScalar(5 + runner.quick).setY(2.6));
        if (other.runner.here) this.shoved(other, me, way); else this.net.say({ t: "shove", who: other.id, way }, this.net.isHost ? other.id : other.bot ? 1 : other.id);
        noise.punch();
        rumble(0.5);
      }
    }, 150);
  }
  shoved(player, from, way) {
    if (!player?.runner?.here || !from?.runner || player.out || !player.runner.standing || player.runner.stayPut || player.runner.safe > 0) return;
    if (player.runner.at.distanceTo(from.runner.at) > 4) return;
    player.runner.flop(speedOf(way).clampLength(0, 9), 1.1);
    noise.punch();
  }
  grab(other) {
    const { me } = this;
    if (!this.canShoot(me) || this.riderOf(me)) return;
    this.putSling(me, this.eye.yaw);
    if (other.runner.here) this.grabbed(other, me); else this.net.say({ t: "grab", who: other.id }, this.net.isHost ? other.id : other.bot ? 1 : other.id);
  }
  grabbed(player, owner) {
    const runner = player?.runner;
    if (!runner?.here || !runner.ragdoll || player.out || !owner?.sling.visible || this.riderOf(owner) || runner.at.distanceTo(owner.sling.position) > 7) return;
    runner.free();
    runner.stand();
    runner.getting = 0;
    if (this.climb(player, owner) && player === this.me) this.say(`${owner.name} put you in their slingshot. Jump to get out.`, 5);
  }

  // ---- rounds
  startRound(mode) {
    if (!this.host) return;
    for (const player of this.players.values()) Object.assign(player, { points: 0, hearts: HEARTS, out: false });
    const now = this.net.now;
    this.sendBoard();
    const next = { mode, on: mode !== "free", starts: now + READY, ends: mode === "time" ? now + READY + LONG : 0, fresh: true };
    this.net.say({ t: "round", ...next });
    this.takeRound(next);
    this.net.say({ t: "place", sky: this.game.sky, put: this.put });
    this.setTargets();
  }
  takeRound({ mode, on, starts, ends, winner, fresh }) {
    const was = this.round;
    this.round = { mode: WAYS[mode] ? mode : "free", on: Boolean(on), starts: num(starts, 0, 1e13), ends: num(ends, 0, 1e13), counted: 9 };
    if (fresh) for (const player of this.all) if (player.runner.here) this.putDown(player, this.placeInRing(player));
    if (winner !== undefined && was.on) {
      const best = this.players.get(winner);
      this.big(best ? `${best === this.me ? "you win" : `${best.name} wins`}` : "nobody wins", 5);
      noise.ding(7);
      if (best?.runner?.here) setTimeout(() => best.runner.emote("dance"), 400);
    }
    this.changed();
  }
  placeInRing(player) { const ids = [...this.players.keys()].sort((a, b) => a - b), a = (ids.indexOf(player.id) / ids.length) * Math.PI * 2 + 0.4, x = Math.sin(a) * 10.4, z = Math.cos(a) * 10.4 - 1.5; return { x, z, yaw: Math.atan2(-x, -1.5 - z) }; }
  judge() {
    const { round: now } = this;
    if (!this.host || !now.on || this.net.now < now.starts) return;
    const standing = [...this.players.values()].filter(({ out }) => !out);
    if (now.mode === "last" ? standing.length > 1 : this.net.now < now.ends) return;
    const best = now.mode === "last" ? standing[0] : [...this.players.values()].sort((a, b) => b.points - a.points)[0], next = { mode: "free", on: false, starts: 0, ends: 0, winner: best && (now.mode === "last" || best.points) ? best.id : 0 };
    this.net.say({ t: "round", ...next });
    this.takeRound(next);
    setTimeout(() => { if (this.round.on) return; for (const player of this.players.values()) player.out = false; this.sendBoard(); for (const player of this.all) if (player.here && !player.runner.standing && !player.runner.lying && !player.runner.state) this.putDown(player); }, 4500);
  }
  tickRound() {
    const { round: now } = this, left = now.starts - this.net.now, ready = now.on && left > 0;
    for (const { runner } of this.all) if (runner.here && !this.isEditing(runner)) runner.stayPut = ready;
    if (!now.on) return;
    const count = left > 0 ? Math.ceil(left / 1000) : 0;
    if (count !== now.counted && count < 4) { if (count || now.counted !== 9) { this.big(count ? String(count) : "go", 0.9); noise.ding(count ? 0 : 5); } now.counted = count; }
    this.judge();
  }
  isEditing(runner) { return this.game.open === "character" && this.game.editing === runner; }

  // ---- talking
  chat(id, text) { const player = this.players.get(id), said = words(text, 80); if (!said || !player?.here) return; this.net.say({ t: "say", id, text: said }); this.speak(player, said); }
  speak(player, text) {
    const said = words(text, 80), now = performance.now();
    if (!said || now - player.spoke < 500) return;
    Object.assign(player, { spoke: now, words: said, wordsTill: now + 2600 + said.length * 70 });
    const near = player.runner ? clamp(1.3 - player.runner.at.distanceTo(this.stage.camera.position) / 22, 0, 1) : 0;
    if (near > 0.2) player.runner.say(clamp(Math.ceil(said.length / 4), 1, 8), 0.5 * near);
  }

  // ---- what you do
  pick(key) {
    const { me } = this, one = this.crew[Number(key.slice(4))], what = SHOTS[key] ? key : key === "me" ? "me" : key.startsWith("crew") && one ? "model" : "stone";
    this.ammo = what === "stone" ? "stone" : key;
    remember("sling-room-ammo", this.ammo);
    if (!me) return;
    if (what !== "me" && me.runner?.inside === me.id) this.unload(me);
    const load = { what, shape: what === "me" ? recall("sling-room-shape", "dive") : one?.shape ?? "dive", ...(what === "model" ? { look: one.look } : {}) };
    this.fill(me, load);
    this.net.say({ t: "load", id: me.id, ...load });
    this.renderBar();
  }
  get ammoKeys() { return [...Object.keys(SHOTS), "me", ...this.crew.map((_, i) => `crew${i}`)]; }
  nextAmmo(by = 1) { const keys = this.ammoKeys, i = keys.indexOf(this.ammo); this.pick(keys[(i + by + keys.length) % keys.length]); this.say(`${this.nameOf(this.ammo)} in the slingshot`, 1.6); }
  nameOf(key) { return key === "me" ? "yourself" : key.startsWith("crew") ? this.crew[Number(key.slice(4))]?.name ?? key : `${key} balls`; }
  setShape(name) {
    const { me } = this, load = { what: me.load, shape: name, ...(me.load === "model" ? { look: me.dummyLook } : {}) };
    if (me.load === "me") remember("sling-room-shape", name); else if (this.crew[Number(this.ammo.slice(4))]) this.crew[Number(this.ammo.slice(4))].shape = name;
    me.shape = cleanShape(name);
    if (me.runner) { me.runner.spot.shape = me.shape; if (me.runner.state === "loaded") me.runner.reshape(true); }
    if (me.dummy) { me.dummy.spot.shape = me.shape; if (me.dummy.loaded) me.dummy.reshape(true); }
    this.net.say({ t: "load", id: me.id, ...load });
    this.renderBar();
  }
  nextShape() { const names = Object.keys(SHAPES), now = names.indexOf(this.me.shape.name); if (!["me", "model"].includes(this.me.load)) { this.say("Pick yourself or one of your models first.", 2.5); return; } this.setShape(names[(now + 1) % names.length]); this.say(this.me.shape.name, 1.4); }

  // What the use button would do right now.
  offer() {
    const { me } = this, { runner } = me;
    if (me.out || !runner) return null;
    if (runner.state === "loaded") return { text: "to get out", run: () => this.unload(me) };
    if (!runner.standing) return null;
    let best = null;
    for (const other of this.playing) {
      if (other === me) continue;
      const lies = other.runner.lying && !(other.runner.here && other.runner.ragdoll?.time < 0.5), far = other.runner.at.distanceTo(runner.at);
      if (lies && far < 2.6 && (!best || far < best.far)) best = { far, text: `to put ${other.name} in your slingshot`, run: () => this.grab(other) };
      const { sling } = other;
      if (!sling.put || this.riderOf(other)) continue;
      const gap = Math.hypot(sling.position.x - runner.at.x, sling.position.z - runner.at.z) - 0.5;
      if (gap < 1.9 * Math.max(1, sling.big) && (!best || gap < best.far)) best = { far: gap, text: `to climb into ${other.name}’s slingshot`, run: () => this.climb(me, other) };
    }
    return best;
  }

  get eyeWay() { const { yaw, pitch } = this.eye, c = Math.cos(pitch); return new V(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c); }
  steer(real) {
    const { inputs, me, eye } = this, { runner, sling } = me, hit = (...names) => names.some((name) => inputs.hit(name)), { x, y } = inputs.move, push = Math.hypot(x, y);
    if (inputs.on) {
      eye.yaw -= inputs.look.x;
      eye.pitch = clamp(eye.pitch - inputs.look.y, -1.2, 0.85);
      eye.zoom = clamp(eye.zoom * (1 + inputs.zoom * 0.12), 0.45, 3.5);
    }
    if (!runner) return;
    const { wish } = runner, own = runner.state === "loaded" && runner.inside === me.id, aiming = runner.using || own;
    wish.way.set(0, 0, 0);
    wish.run = false;
    if (inputs.on) {
      if (hit("camera")) eye.zoom = eye.zoom < 0.8 ? 1 : eye.zoom < 1.5 ? 2 : 0.6;
      if (hit("menu", "help", "things")) { this.show("room"); return; }
      if (hit("character")) { this.show("me"); return; }
      if (hit("talk")) { this.openTalk(); return; }
      if (hit("tool")) this.nextAmmo();
      if (hit("turn", "photo")) this.nextShape();
      this.ammoKeys.slice(0, 9).forEach((key, i) => { if (hit(`ammo${i}`)) this.pick(key); });
    }
    if (me.out) { if (hit("act", "jump")) this.follow = (this.follow ?? 0) + 1; return; }

    // Hold to pull, let go to shoot.
    if (hit("act")) this.wants = true;
    if (!inputs.held("act")) this.wants = false;
    if (sling.aim.on) {
      if (!aiming) sling.rest();
      else if (hit("second", "flop")) { sling.rest(); this.wants = false; }
      else if (!inputs.held("act")) this.fire(me);
      else {
        if (x || y) this.keep = null;
        eye.yaw -= x * real * 0.8;
        eye.pitch = clamp(eye.pitch - y * real * 0.45, -1.2, 0.85);
        const pad = inputs.usesPad ? this.trigger() : 0;
        this.force = pad ? lerp(this.force, pad, Math.min(1, real * 9)) : Math.min(1, this.force + real / 1.05);
        this.aimAt(me, real);
      }
    } else if (this.wants && !sling.busy && (own || this.canShoot(me))) {
      // Whatever the middle of the picture points at stays there while the camera moves behind the slingshot.
      if (!aiming) this.keep = { at: this.lookingAt(3), left: 0.8 };
      if (!own) this.putSling(me, eye.yaw);
      if (me.load === "me" && !own && !this.riderOf(me)) this.climb(me, me);
      if (sling.visible) { this.force = 0; sling.pull(0, 0, 0.02); }
    }
    if (hit("use")) this.offer()?.run();
    if (hit("jump") && runner.state === "loaded" && !sling.aim.on) { this.unload(me); return; }
    if (sling.aim.on || own) return;
    if (runner.using) { if (push > 0.35 || hit("jump", "roll", "fly")) runner.letGo(); else { sling.face(sling.yaw + round(sling.yaw, eye.yaw) * Math.min(1, real * 12)); return; } }

    // With only arrows or a remote, the camera swings round by itself.
    if (x && performance.now() - inputs.lastLook > 1400) eye.yaw -= x * real * 1.5;
    const sin = Math.sin(eye.yaw), cos = Math.cos(eye.yaw);
    wish.way.set(-cos * x - sin * y, 0, sin * x - cos * y);
    wish.run = inputs.held("run");
    if (hit("jump")) { if (runner.lying && runner.ragdoll?.time > 0.5) runner.stand(); else wish.jump = true; }
    else if (runner.swimming && inputs.held("jump")) wish.jump = true;
    if (hit("roll", "fly", "down")) runner.roll();
    if (hit("second")) this.shove();
    if (hit("flop") && runner.standing) runner.flop(runner.speed.clone().add(ahead(runner.yaw, 2)).setY(2.5), 0.8);
    if (hit("dance")) { if (runner.emoting) runner.emoting = null; else runner.emote(recall("sling-emote", "dance")); }
  }
  trigger() { let most = 0; for (const pad of navigator.getGamepads?.() ?? []) if (pad?.connected) most = Math.max(most, pad.buttons[7]?.value ?? 0); return most; }
  // The shot comes down wherever the middle of the picture points, if it's pulled far enough.
  lookingAt(past) {
    const way = this.eyeWay, { owners } = this.world, { me } = this, from = this.stage.camera.position.clone().addScaledVector(way, this.cam.far + past);
    const hit = this.world.look(from, way, 70, (collider) => { const owner = owners.get(collider.handle); return Boolean(owner?.person && (owner.person === me.runner || owner.person === me.dummy)); }), at = hit?.at ?? from.addScaledVector(way, 38);
    if (hit?.owner?.person?.tall && !hit.owner.limb) at.y = Math.max(at.y, hit.owner.person.at.y + hit.owner.person.tall * 0.35);
    return at;
  }
  aimAt(player, real) {
    const { sling } = player, target = this.keep?.at ?? this.lookingAt(1.4 * sling.big), back = Math.max(0.12, this.force);
    const answer = solve(sling.pouch, target, back) ?? { y: clamp(1.05 / (0.5 * back), -1, 1.6), yaw: Math.atan2(target.x - sling.position.x, target.z - sling.position.z) }, ease = Math.min(1, real * 16);
    sling.face(sling.yaw + round(sling.yaw, answer.yaw) * ease);
    sling.pull(0, lerp(sling.aim.y, answer.y, ease), back);
  }
  showPath() {
    const { me, path } = this, { sling } = me;
    path.visible = false;
    if (!sling.aim.on || sling.fork.pull < 0.17) return;
    const speed = sling.way.multiplyScalar(launchSpeed(sling.fork.pull));
    path.show(sling.pouch, speed, (at, time) => time < 0.05 || at.y < groundAt(at.x, at.z) ? time > 0.05 : false, { step: 0.036, small: 0, grow: 0.075 });
  }

  // ---- every frame
  frame(real) {
    const delta = Math.min(real, 0.045), { net, inputs, me, world, film, stage } = this, { now } = net;
    this.clock += real;
    inputs.on = !this.game.open && !this.typing;
    if (!inputs.on && inputs.locked) document.exitPointerLock();
    inputs.read(real);
    this.steer(real);
    inputs.end();
    for (const player of this.all) player.brain?.think(delta);
    this.scare(delta);
    for (const player of this.all) this.runSling(player, delta);
    let close = null;
    for (const { model, thing } of this.flyers) { const at = thing && !thing.gone ? thing.mesh.position : model && model !== me.runner ? model.middle() : null; if (at && (!close || at.distanceTo(me.runner.at) < close.distanceTo(me.runner.at))) close = at; }
    world.watching = close;
    for (const { runner, dummy } of this.all) { runner.update(delta, now); if (dummy) this.runDummy(dummy, delta); }
    this.watch(delta);
    world.step(delta);
    this.targets?.update(delta);
    this.tickRound();
    this.send(real, now);
    film.update(real, delta);
    this.bits.update(delta, stage.camera, this.canvas.height);
    this.land.update(delta, new V(0, -99, 0));
    this.placeCamera(real);
    this.showPath();
    this.draw?.(real);
    stage.aimSun(new V(this.cam.at.x, 2, this.cam.at.z));
    stage.render(real);
  }
  send(real, now) {
    if (net0(this.net)) return;
    this.sendIn -= real;
    if (this.sendIn > 0) return;
    this.sendIn = Math.max(0, this.sendIn + BEAT);
    for (const { runner, here } of this.all) if (here && runner.collider) this.net.rush(pack(runner.tell(now)));
    if (this.host) this.tellThings(BEAT);
  }
  runSling(player, delta) {
    const { runner, sling, dummy } = player, moment = runner.moment;
    if (player.out) { sling.rest(); return; }
    if (!player.here && moment) {
      // Their slingshot does what it did on their screen a moment ago.
      const own = moment.using && moment.state <= LOADED;
      if (own && sling.visible) { const yaw = moment.state === FOOT ? runner.yaw : moment.yaw; sling.face(yaw); if (moment.aim.back > 0.01 && !sling.quiet) sling.pull(moment.aim.x, moment.aim.y, moment.aim.back); else if (!sling.quiet && sling.aim.on) sling.rest(); }
      else if (sling.aim.on && !sling.quiet) sling.rest();
    }
    // Knocked over while pulling, or gone for a walk.
    if (player.here && sling.aim.on && !runner.using && !(runner.state === "loaded" && runner.inside === player.id)) sling.rest();
    sling.update(delta);
    if (!sling.visible) { const lost = this.riderOf(player); if (lost?.here) this.unload(lost); if (dummy?.loaded) { dummy.person.visible = false; } return; }
    const rider = this.riderOf(player);
    if (rider) {
      const body = rider.runner;
      sling.fill("");
      body.strain = sling.aim.on ? sling.fork.pull : 0;
      body.holdAt(sling.pouch, sling.way, delta);
      if (rider.here) { body.rode = (body.rode ?? 0) + delta; if (rider !== player && (rider.bot ? body.rode > 7 : body.rode > 45)) this.unload(rider); }
    } else if (player.load === "model" && dummy) {
      sling.fill("");
      if (!dummy.loaded && !dummy.thing && dummy.rested > 2.4 && !sling.busy) { dummy.load(); dummy.person.visible = true; }
      if (dummy.loaded) { dummy.strain = sling.aim.on ? sling.fork.pull : 0; dummy.holdAt(sling.pouch, sling.way, delta); }
    } else if (!sling.busy) sling.fill(player.load === "me" || player.load === "model" ? "" : player.load);
    if (rider || (player.load === "model" && dummy?.loaded)) sling.fork.fits(clamp((rider?.runner ?? dummy).radius * 0.32, 0.1, 0.24) / sling.big);
  }
  runDummy(dummy, delta) { dummy.rested = Math.min(9, dummy.rested + delta); if (dummy.loaded || dummy.rested < 9) dummy.update(delta); if (!dummy.loaded && dummy.rested > 8) dummy.person.visible = false; }
  arrived(who) { for (const { sling, runner, dummy } of this.all) if (runner === who || dummy === who) { const at = this.all.find((one) => one.dummy === who || one.id === (runner.here ? runner.inside : runner.moment?.home)); (at?.sling ?? sling).fork.nudge(0, -2.4, 0.9); noise.boing(0.7); return; } }
  landed(who, v) { const at = who.middle(), floor = groundAt(at.x, at.z); if (at.y - floor > 1.6) return; at.y = floor + 0.04; this.film.ring(at, { size: 1.5, flat: true, long: 0.5, strong: 0.5 }); if (who === this.me?.runner) this.film.shake(Math.min(0.4, v.length() * 0.03 + 0.1)); this.bits.burst(at, 20, { speed: 2.6, up: 1.1, spread: 0.5, colour: [0.8, 0.74, 0.62], alpha: 0.45, size: 0.2, grow: 1, life: 0.8 }); }
  // Bots notice when someone points a slingshot at them.
  scare(delta) {
    const bots = this.playing.filter(({ brain }) => brain);
    if (!bots.length) return;
    for (const { id, sling } of this.playing) {
      if (!sling.aim.on || sling.fork.pull < 0.35) continue;
      for (const bot of bots) { if (bot.id === id || !bot.runner.standing) continue; const dx = bot.runner.at.x - sling.position.x, dz = bot.runner.at.z - sling.position.z, far = Math.hypot(dx, dz); if (far < 28 && Math.abs(round(sling.yaw, Math.atan2(dx, dz))) < 0.6 / Math.max(2, far)) bot.brain.worry(delta); }
    }
  }

  // ---- the camera
  watched() { const list = this.playing.filter((one) => one !== this.me); return list.length ? list[(this.follow ?? 0) % list.length] : this.me; }
  placeCamera(real) {
    const { eye, me, film, area, world, cam, inputs, desk } = this;
    this.slide(real);
    if (desk.orbit) { this.orbitCamera(real); cam.way = "edit"; return; }
    const tall = area.clientWidth < area.clientHeight, ease = (rate) => 1 - Math.exp(-real * rate), { runner, out } = me.out ? this.watched() : me, size = clamp(runner.tall / 1.75, 0.3, 3.5), quiet = performance.now() - inputs.lastLook > 600;
    const home = runner.here ? runner.inside : runner.moment?.home, sling = runner.using ? runner.sling : runner.state === "loaded" ? this.players.get(home)?.sling ?? null : null;
    let way = "foot", focus, far = 3.9 * size, side = 0, fov = tall ? 70 : 56;
    if (sling) { const g = sling.big / 0.8; way = "sling"; focus = sling.fork.getWorldPosition(new V()).addScaledVector(sling.front, -0.8 * g).setY(sling.position.y + 1.9 * g); far = 3.3 * g; side = (tall ? 0.5 : 1) * g; if (sling.aim.on) { fov -= sling.fork.pull * 7; far += sling.fork.pull * (runner.state === "loaded" ? 2.2 : 0.6) * g; } }
    else if (runner.state === "flying") { way = "air"; focus = runner.at.clone().setY(runner.at.y + 0.5 * size); far = 4 * size + runner.radius; fov += 9; const v = runner.speed.lengthSq() > 1 ? runner.speed : new V().copy(runner.thing?.body.linvel() ?? runner.speed); if (quiet && Math.hypot(v.x, v.z) > 2) eye.yaw += round(eye.yaw, Math.atan2(v.x, v.z)) * ease(3); }
    else if (runner.lying) { way = "down"; focus = runner.middle().setY(runner.middle().y + 0.45); far = 4.3 * size; }
    else focus = runner.at.clone().setY(runner.at.y + runner.tall * 0.95 + 0.12);
    // A new way of looking slides in, and after that it keeps up.
    if (way !== cam.way) { cam.quick = cam.way ? 5 : 400; cam.way = way; }
    cam.quick = lerp(cam.quick, way === "down" ? 9 : 34, ease(3));
    if (cam.at.distanceTo(focus) > 14) cam.at.copy(focus);
    cam.at.lerp(focus, ease(cam.quick));
    cam.far = lerp(cam.far, far * eye.zoom * (tall ? 1.15 : 1), ease(6));
    cam.side = lerp(cam.side, side, ease(6));
    cam.fov = lerp(cam.fov, fov, ease(6));
    const right = new V(-Math.cos(eye.yaw), 0, Math.sin(eye.yaw)), from = cam.at.clone().addScaledVector(right, cam.side), { keep } = this;
    if (keep) {
      const to = keep.at.clone().sub(from);
      if (way !== "sling" || (keep.left -= real) <= 0 || inputs.lastLook > performance.now() - 30 || to.length() < 2.5) this.keep = null;
      else { eye.yaw += round(eye.yaw, Math.atan2(to.x, to.z)); eye.pitch = clamp(Math.asin(to.y / to.length()), -1.2, 0.85); }
    }
    // In someone else's slingshot you look where they aim.
    if (way === "sling" && runner.state === "loaded" && !me.out && runner.inside !== me.id && quiet) eye.yaw += round(eye.yaw, sling.yaw) * ease(3);
    const look = this.eyeWay;
    const wall = world.look(from, look.clone().negate(), cam.far + 0.25, (collider) => { const owner = world.owners.get(collider.handle); return Boolean(owner && (owner.person || !owner.fixed)); }), back = wall ? Math.max(0.4, wall.far - 0.2) : cam.far, at = from.addScaledVector(look, -back);
    film.place(at, at.clone().addScaledVector(look, 10), cam.fov, real, (x, z) => groundAt(x, z) - 0.05);
    this.stage.grade.uniforms.streak.value += runner.state === "flying" ? clamp((runner.speed.length() - 8) / 40, 0, 0.6) : 0;
  }
}

const net0 = (net) => net === ALONE;
const structured = (look) => JSON.parse(JSON.stringify(look));
