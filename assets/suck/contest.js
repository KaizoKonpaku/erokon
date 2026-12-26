// The clean-up, or everything around it: picking the time and the bots, friends in a room, counting in,
// the list with the points and how it went. What happens on the island is in cleanup.js.
import { closedPage, lobbyPage, meetPage } from "../play/friends.js";
import { Room } from "../play/room.js";
import * as sounds from "../play/sounds.js";
import * as music from "../whack/music.js";
import { Cleanup, PERSON } from "./cleanup.js";
import { button, choices, ending, make, note, recall, remember } from "./panel.js";

const FIELDS = {
  long: { label: "time", options: { 90: "90 s", 120: "2 min", 180: "3 min" }, first: "120" },
  bots: { label: "bots", options: { 0: "none", 1: "1", 2: "2", 3: "3" }, first: "2", isHome: true },
  level: { label: "level", options: { easy: "easy", normal: "normal", hard: "hard" }, first: "normal" },
};
const ABOUT = "Rubbish keeps falling on my island. Suck it up, run to the yellow skip in the middle and shoot it in. Whoever gets the most in there wins.";
const POINTS = `Small things are worth 1, big ones 2, gold 5 and people ${PERSON}. Eight things fit into your tank.`;
const SHARE = "Everybody cleans up their own copy of the island at the same time, and the list says who’s ahead.";
const OVER_MS = 1900;

const text = (name, words) => make("p", { className: `detail__${name}` }, words);
// Whatever comes from somewhere else may be anything.
const checkRules = (given) => Object.fromEntries(Object.entries(FIELDS).map(([key, { options, first }]) => [key, Object.hasOwn(options, String(given?.[key])) ? String(given[key]) : first]));

export class Contest {
  // open() shows the panel, refresh() draws it again if it's open, shut() closes it, and how() says which
  // buttons suck and shoot.
  constructor({ hud, open, refresh, shut, say, how, ...island }) {
    Object.assign(this, { open, refresh, shut, say, how, state: "menu", room: null, joining: null, page: null, best: [], counted: 0, pops: [] });
    this.clock = make("p", { className: "tally__clock" });
    this.crowd = make("ol", { className: "tally__crowd" });
    this.big = make("p", { className: "tally__big", role: "status" });
    this.box = make("div", { className: "tally", hidden: true }, this.clock, this.crowd);
    hud.append(this.box, this.big);
    this.lines = new Map();
    this.cleanup = new Cleanup({ ...island, say: (words) => say(words, 2.4), hit: (...what) => this.hit(...what) });
    document.addEventListener("visibilitychange", () => {
      if (this.state !== "on") return;
      if (this.room.isOnline) this.room.hold(document.hidden);
      else if (document.hidden) this.open();
    });
  }

  get isOn() { return this.state === "on"; }
  // While it's standing still, so does the island.
  get isHeld() { return this.isOn && Boolean(this.room.stoppedAt); }
  get rules() { return checkRules(recall("contest", {})); }

  // --- the panel ---

  parts() {
    const { state, room } = this;
    if (state === "meet" || state === "closed") return [text("over", this.page.over), ...this.page.parts];
    if (state === "room") return this.lobby();
    if (state === "table") return this.table();
    if (state === "on") {
      const { isOnline } = room;
      return [text("body", isOnline ? "The others can’t wait, so it goes on while you’re here." : `It waits for you. ${POINTS}`), ending(button("[ carry on → ]", () => this.shut(), { main: true }), button(isOnline ? "[ leave the room ]" : "[ stop ]", () => this.leave()))];
    }
    const { rules } = this, best = recall(`clean-best-${rules.long}`, 0);
    return [
      text("body", ABOUT), note(POINTS),
      ...this.fields(rules, (more) => { remember("contest", { ...rules, ...more }); this.refresh(); }),
      best ? note(`The most I’ve got in ${FIELDS.long.options[rules.long]} is ${best}.`) : null,
      ending(button("[ start → ]", () => this.start(), { main: true }), button("[ with friends ]", () => this.meet())),
    ];
  }
  fields(rules, pick, inRoom = false) {
    return Object.entries(FIELDS).filter(([, { isHome }]) => !inRoom || !isHome).map(([key, { label, options }]) => choices(label, Object.entries(options), rules[key], (value) => pick({ [key]: value })));
  }
  lobby() {
    const { room } = this, { rules, host } = room;
    const page = lobbyPage({ room, fields: host ? this.fields(rules, (more) => room.setRules(more), true) : [], about: `${ABOUT} ${SHARE}`, start: () => room.start(), leave: () => this.leave() });
    return [text("over", `${page.title}, ${page.over}`), ...page.parts];
  }
  table() {
    const { room, best } = this, { host, all, me, isOnline, boss } = room;
    const line = (player) => {
      const own = make("li", { className: player === me ? "is-me" : "" }, make("span", {}, player === me ? "you" : player.name), player.wins && all.length > 1 ? make("small", {}, `${player.wins} ${player.wins === 1 ? "win" : "wins"}`) : null, make("b", {}, String(player.points)));
      own.style.setProperty("--theirs", player.colour);
      return own;
    };
    return [
      make("h1", { className: "sheet__title" }, this.title(best)),
      make("ol", { className: "crowd crowd--table" }, ...all.map(line)),
      this.told ? text("body", this.told) : null,
      host ? null : text("aside", `${boss?.name ?? "Whoever made the room"} can start another one.`),
      ending(host && button("[ again → ]", () => room.start(), { main: true }), button("[ change it ]", () => (isOnline ? this.goTo("room") : this.leave())), isOnline && button("[ leave ]", () => this.leave())),
    ];
  }
  title(best) {
    if (this.room.everyone.length === 1) return this.isBest ? "new best!" : `${this.room.me.points} points`;
    if (!best.length) return "nobody wins";
    if (best.length > 1) return "a draw";
    return best[0] === this.room.me ? "you win" : `${best[0].name} wins`;
  }
  goTo(state) {
    if (state !== "on" && state !== "table") this.stopIt();
    this.state = state;
    this.refresh();
  }
  // Somebody closed the panel after it was over, and wants to go on playing.
  wasShut() { if (this.state === "table") this.goTo(this.room.isOnline ? "room" : "menu"); else if (this.state === "closed") this.goTo("menu"); }

  // --- starting ---

  start() {
    sounds.wake();
    const { rules } = this, room = new Room(null, { game: "suck", name: "you", rules });
    this.use(room);
    room.alone(["you"]);
    for (let i = 0; i < Number(rules.bots); i += 1) room.addBot();
    room.start();
  }
  use(room) {
    this.room = room;
    room.on = this.hears(room);
  }
  hears(room) {
    const mine = (run) => (...what) => (this.room === room || this.joining === room ? run(...what) : undefined);
    return {
      go: mine((match) => this.begin(match)),
      over: mine((best) => this.over(best)),
      home: mine(() => this.goTo("room")),
      hold: mine((on) => room.isOnline && this.say(on ? `waiting for ${room.boss?.name ?? "the others"}` : "and on it goes", on ? 600 : 1.5)),
      changed: mine(() => { this.drawTally(); if (this.state === "room") this.refresh(); }),
      tell: mine((words) => this.say(words, 2.2)),
      closed: mine((why) => this.closed(why)),
      rules: checkRules,
      asked: mine((player, { points }) => room.give(player, player.points + Math.min(5, Math.max(0, Math.round(Number(points)) || 0)))),
      told() {},
      shown() {},
      quick() {},
      state: () => ({}),
    };
  }
  begin(match) {
    const { room } = this;
    Object.assign(this, { state: "on", counted: 0, ticked: 0, told: "", isBest: false, long: Number(match.rules.long) });
    this.shut();
    this.box.hidden = false;
    this.lines.clear();
    this.crowd.replaceChildren();
    this.cleanup.begin(room, this.long);
    this.drawTally();
    this.say(this.how(), 7);
    music.pace(1);
    music.muffle(false);
    music.push(1);
    music.start("bouncy");
  }
  // From the island: something went in.
  hit(player, points, at) {
    const { room } = this;
    if (!this.isOn) return;
    if (room.host) room.give(player, player.points + points);
    else room.ask({ points });
    const isMine = player === room.me;
    if (isMine) { if (points > 4) sounds.coins(); else sounds.good(points * 2); } else sounds.tick();
    const spot = at.clone();
    this.pops.push({ words: { text: `+${points}` }, colour: player.colour, until: performance.now() + 900, headAt: (out) => out.copy(spot), person: { scale: { x: 2 } } });
  }
  over(best) {
    const { room } = this, { me, everyone } = room;
    this.best = best;
    this.state = "table";
    this.cleanup.isOver = true;
    for (const job of this.cleanup.jobs) job.isBest = best.includes(job.player);
    const key = `clean-best-${this.long}`, before = recall(key, 0);
    this.isBest = me.points > before;
    if (this.isBest) remember(key, me.points);
    if (me.points) this.told = this.isBest ? (before ? `That’s my best so far. Before that it was ${before}.` : "That’s the one to beat.") : `My best is ${before}.`;
    music.stop();
    sounds.whistle(true);
    if (best.includes(me) || everyone.length === 1) sounds.finish(); else sounds.lose();
    this.shout(this.title(best), OVER_MS);
    setTimeout(() => { if (this.room === room && this.state === "table") { this.box.hidden = true; this.open(); } }, OVER_MS);
  }
  stopIt() {
    this.cleanup.end();
    this.box.hidden = true;
    this.shout("");
    music.stop();
  }
  leave() {
    const { room, joining } = this;
    joining?.stop();
    this.joining = this.room = null;
    room?.leave();
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    this.goTo("menu");
  }
  // A panel is open, or not any more.
  pause(on) { if (this.isOn && !this.room.isOnline) { this.room.hold(on); music.muffle(on); } }

  // --- friends ---

  meet(invited = "") {
    this.page = meetPage({ invited, about: SHARE, enter: (...what) => this.enter(...what), leave: () => this.leave() });
    this.goTo("meet");
  }
  async enter(code, name, says) {
    this.joining?.stop();
    const room = new Room(null, { game: "suck", name, rules: this.rules }), isNearby = new URLSearchParams(location.search).has("nearby");
    this.joining = room;
    room.on = this.hears(room);
    if (code) await room.join(code, isNearby, says); else await room.make(isNearby);
    if (this.joining !== room) { room.leave(); return; }
    this.joining = null;
    this.room = room;
    history.replaceState(null, "", `${location.pathname}${location.search}#${room.code}`);
    if (room.match) this.begin(room.match); else this.goTo("room");
  }
  closed(why) {
    this.room = null;
    this.page = closedPage({ why, leave: () => this.leave() });
    this.goTo("closed");
    this.open();
  }

  // --- on top of it ---

  shout(words, ms = 850) {
    clearTimeout(this.shouting);
    this.big.replaceChildren(words ? make("span", {}, words) : "");
    if (words) this.shouting = setTimeout(() => this.big.replaceChildren(), ms);
  }
  // Whoever has the most is on top.
  drawTally() {
    const { room, lines, crowd } = this;
    if (!room?.match || !this.isOn) return;
    const { all } = room;
    for (const [id, line] of lines) if (!room.players.has(id)) { line.remove(); lines.delete(id); }
    all.forEach((player, place) => {
      let line = lines.get(player.id);
      if (!line) { line = make("li", {}, make("span", {}, player.name), make("b")); lines.set(player.id, line); crowd.append(line); }
      line.lastChild.textContent = player.points;
      line.classList.toggle("is-me", player === room.me);
      line.style.setProperty("--theirs", player.colour);
      line.style.setProperty("--place", place);
    });
    crowd.style.setProperty("--rows", all.length);
  }
  step(delta) {
    const { room, cleanup } = this, now = performance.now();
    this.pops = this.pops.filter(({ until, label }) => until > now || label?.remove());
    cleanup.update(delta);
    if (!this.isOn || room.stoppedAt) return;
    const { time } = room, left = Math.ceil(this.long - time);
    if (time < 0) {
      const count = Math.ceil(-time);
      if (count !== this.counted && count <= 3) { this.counted = count; this.shout(String(count)); sounds.count(false); }
    } else if (this.counted) { this.counted = 0; this.shout("go!", 650); sounds.count(true); }
    const shown = Math.min(this.long, Math.max(0, left)), clock = `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, "0")}`;
    if (this.clock.textContent !== clock) this.clock.textContent = clock;
    if (left <= 5 && left > 0 && left !== this.ticked) { this.ticked = left; sounds.tick(left === 1); }
    if (time > this.long && room.host) room.finish();
  }
}
