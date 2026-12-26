// A match and everybody in it: friends in a room, people around one screen, and bots. Whoever made
// it is in the middle and has the last word. Playing at home works the same way, only without a
// connection.
export const MOST = 8;
export const COLOURS = ["#ff4a30", "#2f6bff", "#22b573", "#ffb800", "#9a6bff", "#ff5fb0", "#19c3d6", "#8a8a93"];
const BOTS = ["mo", "pip", "dot", "gus", "tofu", "biscuit", "noodle"];
// For whoever doesn't say what they're called.
const NAMELESS = ["pepper", "waffle", "pixel", "mango", "clover", "ziggy", "olive", "pickle"];
export const LEVELS = ["easy", "normal", "hard"];
// Whoever made the room is 1, and friends count on from there.
const FIRST_SEAT = 51;
const FIRST_BOT = 101;
// Everybody gets this long to get ready.
const READY_MS = 3000;
// How long to look for a room that isn't there yet, or any more.
const PATIENCE_MS = 90000;

const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const any = (list) => list[Math.floor(Math.random() * list.length)];
export const num = (value, low, high, otherwise = low) =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : otherwise;
// Without anything that can't be seen.
export const cleanName = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .replace(/\p{C}/gu, "")
    .trim()
    .slice(0, 14);

// What a connection looks like when there's nobody to connect to.
const NOBODY_ELSE = {
  me: 1,
  links: new Map(),
  get now() {
    return performance.now();
  },
  line: () => 0,
  say() {},
  rush() {},
  kick() {},
  close() {},
};

export class Room {
  // `on` is what happens then: go(match), over(best), home(), hold(on), changed(), tell(text), closed(why).
  // rules(rules) checks what somebody else sent. The game itself hears asked(player, what), which only
  // whoever made the room does, told(what) by them, shown(player, what) by anybody and quick(player, view).
  // state() and catchUp(state) are for whoever comes in late.
  constructor(on, { game, name, rules }) {
    // Whoever loses the line and comes back gets their points back with this.
    const secret = Array.from(crypto.getRandomValues(new Uint8Array(9)), (n) => n.toString(36)).join("");
    Object.assign(this, {
      on,
      game,
      rules,
      secret,
      name: cleanName(name) || any(NAMELESS),
      net: null,
      host: false,
      players: new Map(),
      old: new Map(),
      match: null,
      stoppedAt: 0,
      rounds: 0,
      closed: false,
    });
  }

  get me() {
    return this.players.get(this.net?.me);
  }
  get boss() {
    return this.players.get(1);
  }
  get code() {
    return this.net?.code ?? "";
  }
  get isOnline() {
    return this.net !== NOBODY_ELSE;
  }
  get everyone() {
    return [...this.players.values()];
  }
  // The one with the most first.
  get all() {
    return this.everyone.sort((a, b) => b.points - a.points || a.id - b.id);
  }
  get bots() {
    return this.everyone.filter(({ bot }) => bot);
  }
  // Everybody around this screen, in the order they sit.
  get here() {
    return this.everyone.filter((player) => player.seat !== null).sort((a, b) => a.seat - b.seat);
  }
  get isOn() {
    return Boolean(this.match && !this.match.isOver);
  }
  // Seconds since it started, and below zero while it's counting in. It stands still while whoever
  // made the room looks away.
  get time() {
    return ((this.stoppedAt || this.net.now) - this.match.at) / 1000;
  }

  // --- getting in ---

  // Only the people around this screen, and as many bots as you like.
  alone(names = [this.name]) {
    this.host = true;
    this.net = NOBODY_ELSE;
    names.forEach((name, seat) => this.add({ id: seat ? FIRST_SEAT + seat - 1 : 1, name, seat }));
  }

  async connect(nearby) {
    const { Net } = await import("../slingshot/net.js");
    this.net?.close();
    this.nearby = nearby;
    this.net = new Net(
      {
        join() {},
        leave: (id) => this.gone(id),
        message: (from, message) => this.hear(from, message),
        quick: (buffer) => this.hearQuick(buffer),
        lost: () => this.lost(),
      },
      { alone: nearby, rooms: `${this.game}1-` },
    );
    // Nobody yet, until the one who made the room says who I am.
    if (!this.host) this.net.me = 0;
  }
  async make(nearby = false) {
    this.host = true;
    await this.connect(nearby);
    try {
      await this.net.host();
    } catch (problem) {
      this.stop();
      this.net.close();
      throw problem;
    }
    this.add({ id: 1, name: this.name, seat: 0 });
  }
  // Whoever sent the link is often still busy sending it, so it doesn't give up right away.
  async join(code, nearby = false, says = () => {}) {
    const from = performance.now();
    for (;;) {
      await this.connect(nearby);
      try {
        await this.net.join(code);
        break;
      } catch (problem) {
        const isLate = performance.now() - from > PATIENCE_MS;
        if (this.closed || isLate || !["nobody", "slow", "offline"].includes(problem.message)) {
          this.net.close();
          throw problem;
        }
        says(problem.message);
        await wait(2500);
        if (this.closed) throw problem;
      }
    }
    const welcome = new Promise((done, fail) => {
      this.welcomed = done;
      setTimeout(() => fail(new Error("slow")), 9000);
    });
    this.net.say({ t: "hello", name: this.name, secret: this.secret }, 1);
    await welcome;
    // The clocks have to agree first.
    for (let i = 0; i < 40 && this.net.links.get(1)?.ahead === undefined; i += 1) await wait(50);
  }
  async lost() {
    if (this.closed || this.host || !this.me || this.isBack) return;
    this.isBack = true;
    this.on.hold(true);
    try {
      await this.join(this.net.code, this.nearby);
      this.on.hold(false);
      if (this.isOn) this.on.go(this.match, this.late);
      else this.on.home();
    } catch (problem) {
      this.shut(problem.message === "nobody" ? "gone" : "lost");
    }
    this.isBack = false;
  }
  leave() {
    const { net } = this;
    if (this.host) net?.say({ t: "shut" });
    this.stop();
    setTimeout(() => net?.close(), 300);
  }
  stop() {
    this.closed = true;
  }
  shut(why) {
    if (this.closed) return;
    this.stop();
    this.net.close();
    this.on.closed(why);
  }

  // --- who is here ---

  about({ id, name, colour, points, wins, bot, level }) {
    return { id, name, colour, points, wins, bot, level };
  }
  add({ id, name, colour, points, wins, bot, level, seat = null, secret = "" }) {
    if (!Number.isInteger(id) || id < 1 || id > 250 || this.players.size > MOST + 2) return null;
    const player = {
      id,
      name: this.freeName(name),
      colour: COLOURS.includes(colour) ? colour : this.freeColour(),
      points: num(points, 0, 1e7),
      wins: num(wins, 0, 1e4),
      bot: Boolean(bot),
      level: LEVELS.includes(level) ? level : "normal",
      seat,
      secret: String(secret).slice(0, 40),
    };
    this.players.set(id, player);
    return player;
  }
  freeColour() {
    const used = this.everyone.map(({ colour }) => colour);
    return COLOURS.find((colour) => !used.includes(colour)) ?? COLOURS[this.players.size % COLOURS.length];
  }
  freeName(wanted) {
    const used = this.everyone.map(({ name }) => name);
    const name = cleanName(wanted) || "somebody";
    for (let i = 1; ; i += 1) {
      const next = i === 1 ? name : `${name.slice(0, 11)} ${i}`;
      if (!used.includes(next)) return next;
    }
  }
  welcome(id, { name, secret }) {
    if (this.players.has(id)) return;
    while (this.players.size >= MOST) {
      if (!this.dropBot()) {
        this.net.kick(id);
        return;
      }
    }
    const before = this.old.get(secret);
    const isAgain = before && before.nr === this.match?.nr;
    const player = this.add({ id, name, secret, points: isAgain ? before.points : 0, wins: before?.wins });
    this.old.delete(secret);
    this.net.say({ t: "enter", ...this.about(player) });
    const all = this.everyone.map((one) => this.about(one));
    const { isOn } = this;
    if (isOn) this.match.sides[id] ??= this.emptierSide();
    this.net.say({ t: "welcome", all, rules: this.rules, match: isOn ? this.match : null, late: isOn ? this.on.state() : null }, id);
    this.on.tell(`${player.name} is here`);
    this.on.changed();
  }
  gone(id) {
    const player = this.players.get(id);
    if (!player || id === 1) return;
    if (player.secret) {
      this.old.set(player.secret, { points: player.points, wins: player.wins, nr: this.match?.nr });
    }
    this.players.delete(id);
    if (this.host) this.net.say({ t: "away", id });
    this.on.tell(`${player.name} left`);
    this.on.changed();
  }
  addBot(level = this.rules.level) {
    if (this.players.size >= MOST) return;
    let id = FIRST_BOT;
    while (this.players.has(id)) id += 1;
    const bot = this.add({ id, name: BOTS[(id - FIRST_BOT) % BOTS.length], bot: true, level });
    this.net.say({ t: "enter", ...this.about(bot) });
    this.on.changed();
  }
  dropBot() {
    const bot = this.bots.at(-1);
    if (bot) this.gone(bot.id);
    return Boolean(bot);
  }
  sendAway(id) {
    if (this.players.get(id)?.bot) this.gone(id);
    else this.net.kick(id);
  }
  setRules(more) {
    Object.assign(this.rules, more);
    if (more.level) for (const bot of this.bots) bot.level = more.level;
    this.net.say({ t: "rules", rules: this.rules });
    this.on.changed();
  }

  // --- what they say ---

  // To everyone, and that includes whoever says it.
  tellAll(message) {
    this.net.say(message);
    this.hear(1, message);
  }
  // Something for whoever has the last word, and that can be me.
  ask(what, player = this.me) {
    if (this.host) this.on.asked(player, what);
    else this.net.say({ t: "ask", what }, 1);
  }
  // Only whoever made the room says this, and it's how it is.
  tell(what) {
    this.net.say({ t: "tell", what });
    this.on.told(what);
  }
  // Anybody to everyone else. It's nothing that counts.
  show(what, player = this.me) {
    this.net.say({ t: "show", id: player.id, what });
  }
  // Many times a second. Some of these get lost, and that's fine. The first byte says who it's from.
  rush(view) {
    this.net.rush(view.buffer);
  }

  hear(from, message) {
    if (this.closed) return;
    const isBoss = from === 1;
    const { t } = message;
    if (this.host) {
      if (t === "hello") {
        this.welcome(from, message);
        return;
      }
      if (t === "ask") {
        const player = this.players.get(from);
        if (player && this.isOn) this.on.asked(player, message.what ?? {});
        return;
      }
    }
    if (t === "show") {
      const player = this.players.get(isBoss && Number.isInteger(message.id) ? message.id : from);
      if (player && this.isOn) this.on.shown(player, message.what ?? {});
      return;
    }
    if (isBoss) this.hearBoss(message);
  }
  hearBoss(message) {
    const { t } = message;
    if (t === "welcome" && !this.host) {
      this.players.clear();
      for (const one of (Array.isArray(message.all) ? message.all : []).slice(0, MOST + 2)) {
        this.add({ ...one, seat: one.id === this.net.me ? 0 : null });
      }
      this.rules = this.on.rules(message.rules);
      this.match = this.cleanMatch(message.match);
      this.late = message.late ?? null;
      this.welcomed?.();
      return;
    }
    if (!this.me) return;
    if (t === "enter") {
      if (message.id === this.net.me || this.players.has(message.id)) return;
      const player = this.add(message);
      if (this.isOn && player) this.match.sides[player.id] ??= this.emptierSide();
      if (player) this.on.tell(`${player.name} is here`);
      this.on.changed();
    } else if (t === "away") {
      this.gone(message.id);
    } else if (t === "rules") {
      this.rules = this.on.rules(message.rules);
      this.on.changed();
    } else if (t === "shut") {
      this.shut(message.why === "away" ? "away" : "gone");
    } else if (t === "go") {
      const match = this.cleanMatch(message.match);
      if (!match) return;
      this.match = match;
      this.stoppedAt = 0;
      for (const player of this.players.values()) player.points = 0;
      this.on.go(match, null);
    } else if (t === "hold") {
      if (this.host || !this.isOn) return;
      if (message.on) this.stoppedAt = this.net.now;
      else {
        this.stoppedAt = 0;
        this.match.at = num(message.at, 0, 1e13);
      }
      this.on.hold(Boolean(message.on));
    } else if (t === "table") {
      if (!this.isOn) return;
      this.match.isOver = true;
      for (const { id, points, wins } of Array.isArray(message.all) ? message.all : []) {
        const player = this.players.get(id);
        if (player) Object.assign(player, { points: num(points, 0, 1e7), wins: num(wins, 0, 1e4) });
      }
      const best = (Array.isArray(message.best) ? message.best : []).map((id) => this.players.get(id)).filter(Boolean);
      this.on.over(best);
    } else if (this.isOn && t === "points") {
      const player = this.players.get(message.id);
      if (player) player.points = num(message.points, 0, 1e7);
      this.on.changed();
    } else if (this.isOn && t === "tell" && !this.host) {
      this.on.told(message.what ?? {});
    }
  }
  hearQuick(buffer) {
    const view = new DataView(buffer);
    const player = this.players.get(view.getUint8(0));
    if (player && this.isOn && !this.closed) this.on.quick(player, view);
  }
  cleanMatch(match) {
    if (!match || typeof match !== "object" || !Number.isFinite(match.at)) return null;
    const sides = {};
    for (const [id, side] of Object.entries(match.sides ?? {})) sides[id] = side ? 1 : 0;
    return { nr: num(match.nr, 0, 1e6), at: match.at, seed: num(match.seed, 0, 2 ** 31), rules: this.on.rules(match.rules), sides };
  }

  // --- only for whoever made it ---

  start() {
    this.rounds += 1;
    const seed = Math.floor(Math.random() * 2 ** 31);
    const at = this.net.now + READY_MS;
    this.tellAll({ t: "go", match: { nr: this.rounds, at, seed, rules: { ...this.rules }, sides: this.twoSides() } });
  }
  // As even as it gets. People are spread first, and bots fill up the rest.
  twoSides() {
    const order = [...this.everyone.filter(({ bot }) => !bot), ...this.bots];
    return Object.fromEntries(order.map(({ id }, i) => [id, i % 2]));
  }
  emptierSide() {
    const { sides } = this.match;
    const count = (side) => this.everyone.filter(({ id }) => sides[id] === side).length;
    return count(1) < count(0) ? 1 : 0;
  }
  // While they look away everything waits for them.
  hold(on) {
    if (!this.host || !this.isOn || Boolean(this.stoppedAt) === on) return;
    if (on) this.stoppedAt = this.net.now;
    else {
      this.match.at += this.net.now - this.stoppedAt;
      this.stoppedAt = 0;
    }
    this.net.say({ t: "hold", on, at: this.match.at });
  }
  give(player, points) {
    if (!this.players.has(player.id)) return;
    this.tellAll({ t: "points", id: player.id, points: Math.max(0, Math.round(points)) });
  }
  // A better time can still be on its way over a slower line, so this waits exactly that long.
  patience(player) {
    const lines = [...this.net.links.keys()].map((id) => this.net.line(id));
    if (!lines.length) return 0;
    return num((Math.max(...lines) - this.net.line(player.id)) * 1000 + 30, 30, 400);
  }
  // Without anybody named, whoever has the most points wins.
  finish(best) {
    if (!this.host || !this.isOn) return;
    const { all } = this;
    const most = all[0]?.points ?? 0;
    const winners = best ?? all.filter(({ points }) => most > 0 && points === most);
    for (const player of winners) player.wins += 1;
    this.tellAll({
      t: "table",
      all: all.map(({ id, points, wins }) => ({ id, points, wins })),
      best: winners.map(({ id }) => id),
    });
  }
}
