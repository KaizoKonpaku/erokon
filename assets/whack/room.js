// Playing with friends. Everybody has their own keyboard with the same ones under it. Whoever made the room
// is in the middle: they say who comes up where, and who was the quickest.
import { MOST, Net } from "../slingshot/net.js";
import { KINDS, times } from "./pals.js";

const COLOURS = ["#ff4a30", "#2f6bff", "#22b573", "#ffb800", "#9a6bff", "#ff5fb0", "#19c3d6", "#8a8a93"];
const BOTS = ["mo", "pip", "dot", "gus", "tofu", "biscuit", "noodle"];
// For whoever doesn't say what they're called.
const NAMELESS = ["pepper", "waffle", "pixel", "mango", "clover", "ziggy", "olive", "pickle"];
// How quick bots are, and how often they look.
const QUICK = { slow: [0.8, 0.5], normal: [0.55, 0.6], fast: [0.4, 0.68] };
// Everybody gets this long to put their fingers on the keys.
const READY_MS = 4300;
// How long to look for a room that isn't there yet, or any more.
const PATIENCE_MS = 90000;

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const num = (value, low, high, otherwise = low) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : otherwise);
// Without anything that can't be seen.
export const cleanName = (text) => String(text ?? "").replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim().slice(0, 14);

export class Room {
  // on: go, up, swing, got, word, won, needWord, others, over, home, changed, tell, hold, closed. The game does what they say.
  constructor(on, { name, rules, nearby = false }) {
    // Whoever loses the line and comes back gets their points back with this.
    const secret = Array.from(crypto.getRandomValues(new Uint8Array(9)), (n) => n.toString(36)).join("");
    Object.assign(this, { on, name: cleanName(name) || NAMELESS[Math.floor(Math.random() * NAMELESS.length)], rules, nearby, secret, host: false, players: new Map(), old: new Map(), moles: new Map(), game: null, word: null, count: 0, rounds: 0, away: 0, closed: false, told: "" });
  }
  get me() { return this.players.get(this.net?.me); }
  get boss() { return this.players.get(1); }
  get code() { return this.net?.code ?? ""; }
  get clock() { return this.net.now; }
  get all() { return [...this.players.values()].sort((a, b) => b.points - a.points || a.id - b.id); }
  get people() { return [...this.players.values()].filter(({ bot }) => !bot).length; }
  get sum() { return this.all.reduce((sum, { points }) => sum + points, 0); }
  // How long until it starts, and how long is left.
  get startsIn() { return (this.game.at - this.clock) / 1000; }
  get left() { return (this.game.ends - (this.away || this.clock)) / 1000; }

  // ---- getting in
  connect() {
    this.net?.close();
    this.net = new Net({ join() {}, leave: (id) => this.gone(id), message: (from, message) => this.hear(from, message), quick() {}, lost: () => this.lost() }, { alone: this.nearby, rooms: "whack1-" });
    // Nobody yet, until the one who made the room says who I am.
    if (!this.host) this.net.me = 0;
  }
  async make() {
    this.host = true;
    this.connect();
    try { await this.net.host(); } catch (problem) { this.stop(); this.net.close(); throw problem; }
    this.players.set(1, { id: 1, name: this.name, colour: COLOURS[0], points: 0, row: 0, wins: 0, typed: 0 });
  }
  // Whoever sent the link is often still busy sending it, so it doesn't give up right away.
  async join(code, says = () => {}) {
    const from = performance.now();
    for (let tries = 0; ; tries += 1) {
      this.connect();
      try { await this.net.join(code); break; } catch (problem) {
        if (this.closed) throw problem;
        if (!["nobody", "slow", "offline"].includes(problem.message) || performance.now() - from > PATIENCE_MS) { this.net.close(); throw problem; }
        says(problem.message);
        await wait(2500);
        if (this.closed) throw problem;
      }
    }
    const welcome = new Promise((done, fail) => { this.welcomed = done; setTimeout(() => fail(new Error("slow")), 9000); });
    this.net.say({ t: "hello", name: this.name, secret: this.secret }, 1);
    await welcome;
    // The clocks have to agree first.
    for (let i = 0; i < 40 && this.net.links.get(1)?.ahead === undefined; i += 1) await wait(50);
  }
  async lost() {
    if (this.closed || this.host || !this.me || this.back) return;
    this.back = true;
    this.on.hold(true);
    try { await this.join(this.net.code); this.on.hold(false); if (this.game && this.left > 1) this.on.go(this.game); else this.on.home(); } catch (problem) { this.shut(problem.message === "nobody" ? "gone" : "lost"); }
    this.back = false;
  }
  leave() { if (this.host) this.net?.say({ t: "shut" }); const { net } = this; this.stop(); setTimeout(() => net?.close(), 300); }
  stop() { this.closed = true; for (const { timer } of this.moles.values()) clearTimeout(timer); clearTimeout(this.word?.timer); }
  shut(why) { if (this.closed) return; this.stop(); this.net.close(); this.on.closed(why); }

  // ---- who is here
  about({ id, name, colour, points, row, wins, bot }) { return { id, name, colour, points, row, wins, bot: Boolean(bot) }; }
  add({ id, name, colour, points, row, wins, bot }) {
    if (!Number.isInteger(id) || id < 1 || id > 250 || this.players.size > MOST + 2) return;
    this.players.set(id, { id, name: cleanName(name) || "somebody", colour: COLOURS.includes(colour) ? colour : COLOURS[id % COLOURS.length], points: num(points, 0, 1e7), row: num(row, 0, 1e4), wins: num(wins, 0, 1e4), bot: Boolean(bot), typed: 0 });
  }
  freeColour() { const used = [...this.players.values()].map(({ colour }) => colour); return COLOURS.find((colour) => !used.includes(colour)) ?? COLOURS[this.players.size % COLOURS.length]; }
  freeName(wanted) { const used = [...this.players.values()].map(({ name }) => name), name = cleanName(wanted) || "somebody"; for (let i = 1; ; i += 1) { const next = i === 1 ? name : `${name.slice(0, 11)} ${i}`; if (!used.includes(next)) return next; } }
  welcome(id, { name, secret }) {
    if (this.players.has(id)) return;
    while (this.players.size >= MOST) if (!this.dropBot()) { this.net.kick(id); return; }
    const before = this.old.get(secret), again = before && before.nr === this.game?.nr;
    const player = { id, name: this.freeName(name), colour: this.freeColour(), points: again ? before.points : 0, row: 0, wins: before?.wins ?? 0, typed: 0, secret: String(secret).slice(0, 40) };
    this.old.delete(secret);
    this.players.set(id, player);
    this.net.say({ t: "enter", ...this.about(player) });
    this.net.say({ t: "welcome", all: [...this.players.values()].map((one) => this.about(one)), rules: this.rules, game: this.game }, id);
    this.on.tell(`${player.name} is here`);
    this.on.changed();
  }
  gone(id) {
    const player = this.players.get(id);
    if (!player || id === 1) return;
    if (player.secret) this.old.set(player.secret, { points: player.points, wins: player.wins, nr: this.game?.nr });
    this.players.delete(id);
    if (this.host) this.net.say({ t: "away", id });
    this.on.tell(`${player.name} left`);
    this.on.changed();
  }
  rename(name) { const { me } = this, next = cleanName(name); if (!me || !next || next === me.name) return; this.name = me.name = next; this.net.say({ t: "name", name: next }); this.on.changed(); }
  addBot() {
    if (this.players.size >= MOST) return;
    let id = 101;
    while (this.players.has(id)) id += 1;
    const bot = { id, name: this.freeName(BOTS[(id - 101) % BOTS.length]), colour: this.freeColour(), points: 0, row: 0, wins: 0, typed: 0, bot: true, skill: 0.85 + Math.random() * 0.4 };
    this.players.set(id, bot);
    this.net.say({ t: "enter", ...this.about(bot) });
    this.on.changed();
  }
  dropBot() { const bot = [...this.players.values()].reverse().find(({ bot: is }) => is); if (bot) this.gone(bot.id); return Boolean(bot); }
  sendAway(id) { if (this.players.get(id)?.bot) this.gone(id); else this.net.kick(id); }
  setRules(more) { Object.assign(this.rules, more); this.net.say({ t: "rules", rules: this.rules }); this.on.changed(); }

  // ---- what they say
  // To everyone, and that includes whoever says it.
  tellAll(message) { this.net.say(message); this.hear(1, message); }
  hear(from, message) {
    const top = from === 1, { t } = message;
    if (this.closed) return;
    if (t === "welcome" && top && !this.host) { this.players.clear(); for (const one of (Array.isArray(message.all) ? message.all : []).slice(0, MOST + 2)) this.add(one); this.takeRules(message.rules); this.game = this.cleanGame(message.game); this.welcomed?.(); return; }
    const player = this.players.get(top && Number.isInteger(message.id) ? message.id : from);
    if (this.host) {
      if (t === "hello") { this.welcome(from, message); return; }
      if (t === "hit") { this.claim(from, message); return; }
      if (t === "done") { this.finished(from, message); return; }
    }
    if (!this.me) return;
    if (top) {
      if (t === "enter") { if (message.id !== this.net.me && !this.players.has(message.id)) { this.add(message); this.on.tell(`${this.players.get(message.id)?.name} is here`); this.on.changed(); } return; }
      if (t === "away") { this.gone(message.id); return; }
      if (t === "rules") { this.takeRules(message.rules); this.on.changed(); return; }
      if (t === "shut") { this.shut(message.why === "away" ? "away" : "gone"); return; }
      if (t === "go") { this.game = this.cleanGame(message.game); if (!this.game) return; this.away = 0; this.moles.clear(); this.word = null; for (const one of this.players.values()) Object.assign(one, { points: 0, row: 0, typed: 0 }); this.on.go(this.game); return; }
      if (t === "hold") { if (!this.host && this.game) { if (message.on) this.away = this.clock; else { this.away = 0; this.game.ends = num(message.ends, 0, 1e13); } this.on.hold(Boolean(message.on)); } return; }
      if (t === "table") { this.game = null; for (const { id, points, wins } of Array.isArray(message.all) ? message.all : []) { const one = this.players.get(id); if (one) Object.assign(one, { points: num(points, 0, 1e7), wins: num(wins, 0, 1e4) }); } this.on.over(); return; }
      if (!this.game) return;
      if (t === "up") { this.on.up(message); return; }
      if (t === "got") { if (message.more) this.game.ends += 5000; this.on.got(message); return; }
      if (t === "word") { for (const one of this.players.values()) one.typed = 0; this.on.word({ i: message.i, word: String(message.word ?? "").slice(0, 14) }); this.on.changed(); return; }
      if (t === "won") { this.on.won({ i: message.i, player: this.players.get(message.id) ?? null }); return; }
    }
    if (!player) return;
    if (t === "name") { player.name = cleanName(message.name) || player.name; this.on.changed(); }
    else if (t === "points") { player.points = num(message.points, 0, 1e7); player.row = num(message.row, 0, 1e4); this.on.changed(); }
    else if (t === "typed") { player.typed = num(message.typed, 0, 14); this.on.changed(); }
    else if (t === "swing" && this.game && player !== this.me) this.on.swing(player, { key: String(message.key), x: num(message.x, -9, 9, null), n: message.n, took: num(message.took, 0, 60) });
  }
  takeRules(rules) { if (rules && typeof rules === "object") this.rules = this.on.cleanRules(rules); }
  cleanGame(game) { if (!game || typeof game !== "object" || !Number.isFinite(game.at) || !Number.isFinite(game.ends)) return null; return { nr: num(game.nr, 0, 1e6), at: game.at, ends: game.ends, rules: this.on.cleanRules(game.rules ?? {}) }; }

  // ---- what I do
  swing({ key, x, guest }) {
    const hit = guest ? { n: guest.n, took: Math.round(guest.took * 1000) / 1000 } : {};
    this.net.say({ t: "swing", key: key.code, ...(key.code === "Space" ? { x: Math.round(x * 100) / 100 } : {}), ...hit });
    if (!guest) return;
    const claim = { ...hit, hops: guest.hops };
    if (this.host) this.claim(1, claim); else this.net.say({ t: "hit", ...claim }, 1);
  }
  // Not more often than anybody can read.
  points(points, row) {
    const { me } = this;
    if (!me) return;
    Object.assign(me, { points, row });
    this.on.changed();
    this.waiting ??= setTimeout(() => { this.waiting = null; const now = `${me.points} ${me.row}`; if (now !== this.told && !this.closed) { this.told = now; this.net.say({ t: "points", points: me.points, row: me.row }); } }, 120);
  }
  typed(typed) { if (!this.me) return; this.me.typed = typed; this.net.say({ t: "typed", typed }); this.on.changed(); }
  done(i, took) { if (this.host) this.finished(1, { i, took }); else this.net.say({ t: "done", i, took }, 1); }

  // ---- only for whoever made the room
  start() {
    const { rules } = this, at = this.clock + READY_MS;
    this.rounds += 1;
    this.tellAll({ t: "go", game: { nr: this.rounds, at, ends: at + Number(rules.long) * 1000, rules: { ...rules } } });
  }
  // While they look away everything waits for them.
  hold(on) {
    if (!this.host || !this.game || Boolean(this.away) === on) return;
    if (on) this.away = this.clock; else { this.game.ends += this.clock - this.away; this.away = 0; }
    this.net.say({ t: "hold", on, ends: this.game.ends });
  }
  bring({ key, kind, stay, rise, soon, trip }) {
    const n = (this.count += 1), mole = { n, key: key.code, kind, left: KINDS[kind].hits, best: null, by: 0 };
    this.moles.set(n, mole);
    if (this.moles.size > 200) this.moles.delete(this.moles.keys().next().value);
    this.net.say({ t: "up", n, key: key.code, kind, stay, rise, soon, trip });
    for (const bot of this.players.values()) if (bot.bot) this.think(bot, mole, soon, stay * KINDS[kind].stay);
    return n;
  }
  // A better time can still be on its way over a slower line, so this waits exactly that long.
  patience(id) { const lines = [...this.net.links.keys()].map((one) => this.net.line(one)); return num((Math.max(0, ...lines) - this.net.line(id)) * 1000 + 30, 30, 400); }
  claim(id, { n, took, hops }) {
    const mole = this.moles.get(n), time = num(took, 0, 60, 60), turn = num(hops, 0, 9);
    if (!mole || mole.by || !this.players.has(id)) return;
    if (mole.left > 1) { mole.left -= 1; return; }
    if (!mole.best || turn > mole.best.turn || (turn === mole.best.turn && time < mole.best.time)) mole.best = { id, time, turn };
    mole.timer ??= setTimeout(() => this.settle(mole), this.patience(id));
  }
  settle(mole) {
    const { id, time } = mole.best;
    if (mole.by || this.closed || !this.game) return;
    mole.by = id;
    // Lightning gets everybody else who is up as well.
    const also = mole.kind === "bolt" ? this.on.others(mole.n).filter((n) => { const other = this.moles.get(n); if (!other || other.by || other.best) return false; other.by = id; return true; }) : [];
    this.tellAll({ t: "got", n: mole.n, id, also, more: mole.kind === "clock" });
    const bot = this.players.get(id);
    if (!bot?.bot) return;
    bot.row = mole.kind === "bomb" ? 0 : bot.row + 1;
    this.botGets(bot, (KINDS[mole.kind].points + (time < 0.55 && mole.kind !== "bomb" ? 5 : 0)) * (mole.kind === "bomb" ? 1 : times(bot.row)) + also.length * 10);
  }
  botGets(bot, points) { bot.points = Math.max(0, bot.points + points); this.net.say({ t: "points", id: bot.id, points: bot.points, row: bot.row }); this.on.changed(); }
  think(bot, mole, soon, stay) {
    const [least, looks] = QUICK[this.rules.speed] ?? QUICK.normal, took = (least + Math.random() ** 1.6 * 0.9) / bot.skill;
    if (Math.random() > (mole.kind === "bomb" ? 0.06 : looks * bot.skill) || took > stay * 0.95) return;
    const { game } = this, hits = Math.min(mole.left, 3), run = (i) => setTimeout(() => {
      if (this.closed || this.game !== game || this.away || mole.by || !this.players.has(bot.id)) return;
      this.tellAll({ t: "swing", id: bot.id, key: mole.key, n: mole.n, took: took + i * 0.3 });
      this.claim(bot.id, { n: mole.n, took: took + i * 0.3, hops: KINDS[mole.kind].hops ?? 0 });
      if (i + 1 < hits) run(i + 1);
    }, i ? 260 : (soon + took) * 1000);
    run(0);
  }

  // The same word for everybody.
  nextWord(word) {
    const now = (this.word = { i: (this.count += 1), word, best: null, over: false, timer: 0 });
    this.tellAll({ t: "word", i: now.i, word });
    const { game } = this, letters = [...word].length;
    now.timer = setTimeout(() => this.settleWord(now), 3500 + letters * 1700);
    for (const bot of this.players.values()) if (bot.bot) {
      const [least] = QUICK[this.rules.speed] ?? QUICK.normal, each = (least * 0.85 + Math.random() * 0.25) / bot.skill;
      for (let i = 1; i <= letters; i += 1) setTimeout(() => {
        if (this.closed || this.game !== game || now.over || this.away || !this.players.has(bot.id)) return;
        this.tellAll({ t: "typed", id: bot.id, typed: i });
        if (i < letters) this.botGets(bot, 10); else this.finished(bot.id, { i: now.i, took: 0.5 + each * letters });
      }, (0.5 + each * i) * 1000);
    }
  }
  finished(id, { i, took }) {
    const { word: now } = this, time = num(took, 0, 120, 120);
    if (!now || now.i !== i || now.over || !this.players.has(id)) return;
    if (!now.best || time < now.best.time) now.best = { id, time };
    if (!now.first) { now.first = true; clearTimeout(now.timer); now.timer = setTimeout(() => this.settleWord(now), this.patience(id)); }
  }
  settleWord(now) {
    if (now.over || this.closed || !this.game) return;
    if (this.away) { now.timer = setTimeout(() => this.settleWord(now), 1000); return; }
    now.over = true;
    const winner = this.players.get(now.best?.id);
    this.tellAll({ t: "won", i: now.i, id: winner?.id ?? 0 });
    if (winner?.bot) this.botGets(winner, [...now.word].length * 10);
    setTimeout(() => { if (!this.closed && this.game && this.word === now) this.on.needWord(); }, 1100);
  }
  // Everything that was still on its way has arrived by now.
  finish() {
    if (!this.host || !this.game) return;
    const { all } = this, best = all[0]?.points ?? 0;
    if (this.rules.mode !== "team" && best > 0) for (const player of all) if (player.points === best) player.wins += 1;
    this.tellAll({ t: "table", all: all.map(({ id, points, wins }) => ({ id, points, wins })) });
  }
}
