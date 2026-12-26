// Which one's suss. Quick rounds with one thing on the board that doesn't belong, and whoever spots it
// first gets the most.
import { dice, Way } from "../play/way.js";
import { make, recall, remember } from "../suck/panel.js";
import { makeBoard, orderFor } from "./boards.js";

// Before each board, how long there is for it, how long the others still have after the first one, and
// how long the answer stays.
const PAUSE_S = 0.8;
const LONG_S = 12;
const REST_S = 4.5;
const SHOW_S = 1.5;
const LOCK_S = 1.6;
const POINTS = [5, 3, 2, 1];
// Seconds before they see it, more for every tile, how often they're wrong first and how often they don't
// see it at all.
const BOTS = {
  easy: { base: 2.4, each: 0.17, wrong: 0.26, blind: 0.2 },
  normal: { base: 1.5, each: 0.1, wrong: 0.13, blind: 0.08 },
  hard: { base: 0.85, each: 0.05, wrong: 0.05, blind: 0.02 },
};
const HARD_ONES = ["sums", "twin", "dots", "change"];
// How far a stick goes for one tile, and how long it takes until that starts over.
const STICK = 0.16;
const STICK_S = 0.16;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const seconds = (value) => `${value.toFixed(2)} s`;
const bars = (isFull, odd = "") => {
  const box = make("span", { className: "tile__bars" }, ...Array.from({ length: 6 }, (_, i) => make("i", { className: isFull(i) ? "is-full" : "" })));
  if (odd) box.dataset.odd = odd;
  return box;
};

export default class Odd extends Way {
  constructor(...given) {
    super(...given);
    this.desks = [];
    this.table = make("div", { className: "odd" });
    this.box.append(this.table);
  }

  play(room, demo) {
    super.play(room, demo);
    const many = Number(this.rules.rounds);
    const seats = demo ? [null] : room.here;
    this.desks = seats.map((player) => {
      const asks = make("p", { className: "desk__asks" });
      const left = make("i", { className: "desk__left" });
      const grid = make("div", { className: "desk__grid" });
      const box = make("div", { className: "desk" }, asks, left, make("div", { className: "desk__room" }, grid));
      if (player && seats.length > 1) box.append(make("p", { className: "desk__name" }, player.name));
      box.style.setProperty("--theirs", player?.colour ?? "");
      return { player, box, asks, left, grid, tiles: [], at: 0, isKeys: false, lockedUntil: 0, isDone: false, x: 0, y: 0, stickX: 0, stickY: 0, stuckAt: 0 };
    });
    this.table.replaceChildren(...this.desks.map(({ box }) => box));
    this.table.classList.toggle("is-split", seats.length > 1);
    this.table.classList.toggle("is-demo", demo);
    Object.assign(this, { order: orderFor(dice(room.match.seed), many), round: null, best: null, isBest: false, before: 0 });
    this.changed();
  }
  state() {
    return { nr: this.round?.nr ?? -1 };
  }
  // They join in with the next board.
  catchUp({ nr }) {
    this.round = { nr: Number(nr) || 0, at: this.room.time, got: new Map(), overAt: this.room.time, board: null };
    this.desks[0].asks.textContent = "the next one is mine";
  }
  changed() {
    this.box.style.setProperty("--people", this.room.everyone.length);
  }
  get isSolo() {
    return this.room.everyone.length === 1;
  }
  get clock() {
    return this.round ? `${this.round.nr + 1}/${this.order.length}` : "";
  }
  mark(player) {
    return this.round?.got.has(player.id) ? "✓" : "";
  }

  // --- the board ---

  fill(tile, what) {
    const { bars: odd, shade, text, glyph, isMirrored, spin, start, beat, count, cup, bits, dots } = what;
    let inside = "";
    if (odd !== undefined) inside = bars((i) => i > 2, odd);
    else if (count) inside = bars((i) => i >= 6 - count);
    else if (bits) inside = bars((i) => bits & (1 << i));
    else if (text) inside = make("span", { className: "tile__text" }, text);
    else if (glyph) inside = make("span", { className: `tile__glyph${isMirrored ? " is-mirrored" : ""}` }, glyph);
    else if (spin) inside = this.calm ? make("span", { className: "tile__glyph" }, spin > 0 ? "↻" : "↺") : make("span", { className: "tile__hand" });
    else if (beat !== undefined) inside = this.calm ? make("span", { className: "tile__glyph" }, beat ? "↓" : "↑") : make("span", { className: "tile__beat" });
    else if (cup !== undefined) inside = make("span", { className: "tile__cup" });
    else if (dots) {
      inside = make("span", { className: "tile__dots" }, ...dots.map(([x, y]) => {
        const dot = make("i");
        dot.style.left = `${x}%`;
        dot.style.top = `${y}%`;
        return dot;
      }));
    }
    if (shade) tile.style.setProperty("--shade", `hsl(${shade[0]} 62% ${shade[1]}%)`);
    tile.classList.toggle("is-shade", Boolean(shade));
    if (spin) {
      inside.style.setProperty("--start", `${start}deg`);
      inside.style.animationDirection = spin < 0 ? "reverse" : "";
    }
    if (beat) inside.style.animationDelay = "-450ms";
    tile.classList.toggle("is-marked", Boolean(cup));
    tile.replaceChildren(inside);
  }
  open(nr, at) {
    const kind = this.order[nr] ?? "bars";
    // It gets harder at the same pace, however many there are.
    const step = Math.round((nr * 14) / Math.max(10, this.order.length));
    const board = makeBoard(dice(this.room.match.seed + nr * 977), kind, step);
    const round = { nr, at, kind, board, got: new Map(), plans: null, overAt: 0, endsAt: at + (board.opens ?? 0) + (board.long ?? LONG_S), opens: at + (board.opens ?? 0) };
    this.round = round;
    for (const desk of this.desks) {
      const { grid, asks } = desk;
      Object.assign(desk, { at: Math.floor(board.many / 2), lockedUntil: 0, isDone: false });
      desk.box.classList.remove("is-over", "is-locked");
      asks.textContent = board.asks;
      grid.style.setProperty("--columns", board.columns);
      grid.style.setProperty("--rows", board.rows);
      grid.classList.toggle("is-flat", Boolean(board.isFlat));
      grid.classList.add("is-away");
      desk.tiles = board.tiles.map((what, i) => {
        const tile = make("div", { className: "tile" });
        tile.dataset.tile = i;
        tile.style.setProperty("--i", i);
        this.fill(tile, what);
        return tile;
      });
      // Where every tile lies. Only the ones to keep an eye on ever move.
      desk.slots = board.tiles.map((_, i) => i);
      grid.replaceChildren(...desk.tiles);
      this.showCursor(desk);
    }
    const wait = at - this.room.time;
    this.later(wait, () => {
      for (const { grid } of this.desks) grid.classList.remove("is-away");
      this.sound("card");
    });
    if (board.after) {
      this.later(wait + board.changesAt, () => this.eachGrid((grid) => grid.classList.add("is-blank")));
      this.later(wait + board.changesAt + 0.26, () => {
        for (const { tiles, grid } of this.desks) {
          tiles.forEach((tile, i) => this.fill(tile, board.after[i]));
          grid.classList.remove("is-blank");
        }
        this.sound("card");
      });
    }
    if (board.swaps) {
      this.later(wait + board.hidesAt, () => {
        for (const { tiles } of this.desks) for (const tile of tiles) tile.classList.remove("is-marked");
      });
      board.swaps.forEach(([a, b], i) => this.later(wait + board.hidesAt + 0.15 + i * board.each, () => this.swap(a, b, board.each)));
    }
  }
  eachGrid(run) {
    for (const { grid } of this.desks) run(grid);
  }
  swap(a, b, long) {
    for (const { tiles, slots } of this.desks) {
      const [one, other] = [slots.indexOf(a), slots.indexOf(b)];
      [slots[one], slots[other]] = [b, a];
      for (const i of [one, other]) {
        tiles[i].style.setProperty("--long", `${long * 0.86}s`);
        tiles[i].style.setProperty("--moved", slots[i] - i);
      }
    }
    this.sound("swish");
  }

  // --- picking ---

  deskOf(seat) {
    return this.desks[seat];
  }
  point(seat, x, y) {
    const desk = this.deskOf(seat);
    if (!desk) return;
    Object.assign(desk, { x, y });
    if (desk.isKeys) {
      desk.isKeys = false;
      this.showCursor(desk);
    }
  }
  seatAt(x, y) {
    const { clientWidth, clientHeight } = this.box;
    if (this.desks.length < 2) return 0;
    // On tall screens the first one sits at the bottom.
    return clientHeight > clientWidth ? (y > clientHeight / 2 ? 0 : 1) : x > clientWidth / 2 ? 1 : 0;
  }
  nudge(seat, dx, dy) {
    const desk = this.deskOf(seat);
    const board = this.round?.board;
    if (!desk || !board) return;
    desk.stuckAt = performance.now();
    desk.stickX = desk.stickY = 0;
    if (!desk.isKeys) desk.isKeys = true;
    else {
      const slot = board.swaps ? desk.slots[desk.at] : desk.at;
      const column = clamp((slot % board.columns) + dx, 0, board.columns - 1);
      const row = clamp(Math.floor(slot / board.columns) + dy, 0, board.rows - 1);
      const next = row * board.columns + column;
      desk.at = board.swaps ? desk.slots.indexOf(next) : next;
    }
    this.showCursor(desk);
  }
  // A stick or a key that's held goes on from tile to tile.
  steer(seat, dx, dy) {
    const desk = this.deskOf(seat);
    if (!desk) return;
    const now = performance.now();
    const isNew = now - desk.stuckAt > STICK_S * 1000 && now - (desk.movedAt ?? 0) > STICK_S * 1000;
    desk.movedAt = now;
    desk.stickX += dx;
    desk.stickY += dy;
    const isWide = Math.abs(desk.stickX) > Math.abs(desk.stickY);
    const far = isWide ? desk.stickX : desk.stickY;
    if (!isNew && Math.abs(far) < STICK) return;
    if (!far) return;
    this.nudge(seat, isWide ? Math.sign(far) : 0, isWide ? 0 : Math.sign(far));
  }
  showCursor({ tiles, at, isKeys }) {
    tiles.forEach((tile, i) => tile.classList.toggle("is-at", isKeys && i === at));
  }
  press(seat, force, how) {
    const desk = this.deskOf(seat);
    const { round, room } = this;
    if (!desk || !round?.board || this.isDone) return;
    let at = desk.at;
    if (how) {
      const box = this.kit.arena.getBoundingClientRect();
      const tile = document.elementFromPoint(box.left + desk.x, box.top + desk.y)?.closest("[data-tile]");
      if (!tile || !desk.box.contains(tile)) return;
      at = Number(tile.dataset.tile);
    } else if (!desk.isKeys) {
      this.nudge(seat, 0, 0);
      return;
    }
    const { time } = room;
    if (time < round.opens || round.overAt || desk.isDone || time < desk.lockedUntil) return;
    const took = time - round.opens;
    const tile = desk.tiles[at];
    if (at === round.board.answer) {
      desk.isDone = true;
      tile.classList.add("is-right");
      this.sound("good", 6);
      this.rumble(0.5);
    } else {
      desk.lockedUntil = time + LOCK_S;
      tile.classList.add("is-wrong");
      desk.box.classList.add("is-locked");
      this.later(LOCK_S, () => desk.box.classList.remove("is-locked"));
      this.sound("oops");
      this.rumble(0.25);
    }
    room.ask({ nr: round.nr, pick: at, took }, desk.player);
  }

  // --- every frame ---

  step(passed) {
    super.step(passed);
    const { room, round } = this;
    const { time } = room;
    if (time >= 0 && room.host && !this.isDone) this.lead(time);
    if (!round?.board) return;
    const part = clamp((round.endsAt - Math.max(time, round.opens)) / (round.board.long ?? LONG_S), 0, 1);
    for (const { left } of this.desks) left.style.scale = `${round.overAt ? 0 : part} 1`;
  }

  // --- only for whoever made the room ---

  lead(time) {
    const { round, room, order } = this;
    if (!round) {
      room.tell({ next: 0, at: time + 0.35 });
      return;
    }
    if (round.overAt) {
      if (time < round.overAt + SHOW_S) return;
      if (round.nr + 1 >= order.length) room.finish();
      else room.tell({ next: round.nr + 1, at: time + PAUSE_S });
      return;
    }
    if (!round.board) return;
    round.plans ??= new Map(room.bots.map((bot) => [bot.id, this.plan(bot)]));
    for (const bot of room.bots) {
      const plan = round.plans.get(bot.id);
      if (!plan || round.got.has(bot.id)) continue;
      const took = time - round.opens;
      if (plan.wrongAt && took > plan.wrongAt) {
        plan.wrongAt = 0;
        this.asked(bot, { nr: round.nr, pick: (round.board.answer + 1) % round.board.many, took });
      } else if (took > plan.at) this.asked(bot, { nr: round.nr, pick: round.board.answer, took });
    }
    const isAll = room.everyone.every(({ id }) => round.got.has(id));
    if (isAll || time > round.endsAt) room.tell({ over: round.nr, ends: true });
  }
  plan(bot) {
    const { base, each, wrong, blind } = BOTS[bot.level] ?? BOTS.normal;
    const { many } = this.round.board;
    const slow = HARD_ONES.includes(this.round.kind) ? 1.7 : 1;
    const isGuess = this.round.kind === "change" || this.round.kind === "follow";
    let at = (base + each * many * (0.4 + 1.2 * Math.random())) * slow * (0.75 + 0.6 * Math.random());
    // Either they saw it or they didn't.
    if (isGuess) at = 0.5 + base * 0.6 * Math.random();
    if (Math.random() < blind) at = Infinity;
    const isWrong = Math.random() < wrong * (isGuess ? 2 : 1);
    return { at: isWrong ? at + LOCK_S * 0.8 : at, wrongAt: isWrong ? Math.max(0.4, Math.min(at, 6) * 0.6) : 0 };
  }
  asked(player, { nr, pick, took }) {
    const { round, room } = this;
    const { time } = room;
    if (!round?.board || nr !== round.nr || round.got.has(player.id) || this.isDone) return;
    if (time < round.opens - 0.2 || (round.overAt && time > round.overAt + 0.3) || time < (round.locks?.get(player.id) ?? 0)) return;
    if (pick !== round.board.answer) {
      round.locks ??= new Map();
      round.locks.set(player.id, time + LOCK_S - 0.3);
      room.tell({ miss: player.id, nr });
      room.give(player, player.points - 1);
      return;
    }
    const now = time - round.opens;
    const at = clamp(Number(took) || now, Math.max(0, now - 0.6), now);
    const points = this.isSolo ? Math.max(1, 10 - Math.floor(at * 1.2)) : POINTS[Math.min(round.got.size, POINTS.length - 1)];
    room.tell({ got: player.id, nr, points, took: at });
    room.give(player, player.points + points);
  }

  // --- what everybody hears ---

  told({ next, at, got, miss, over, nr, points, took }) {
    if (next !== undefined) {
      this.open(Number(next) || 0, Number(at) || 0);
      return;
    }
    const { round, room } = this;
    if (!round) return;
    if (over !== undefined) {
      if (over === round.nr) this.reveal();
      return;
    }
    if (nr !== round.nr) return;
    const player = room.players.get(got ?? miss);
    if (!player) return;
    const desk = this.desks.find((one) => one.player === player);
    if (miss) {
      if (desk) this.popOn(desk, "−1", "#8a8a93");
      return;
    }
    if (!round.got.size) round.endsAt = Math.min(round.endsAt, room.time + REST_S);
    round.got.set(got, Number(took) || 0);
    if (!this.best || took < this.best.took) this.best = { name: player.name, took: Number(took) || 0 };
    if (desk) this.popOn(desk, `+${points}`, player.colour, true);
    else this.sound("tick");
    this.kit.crowd?.();
  }
  popOn(desk, words, colour, big = false) {
    const from = this.box.getBoundingClientRect();
    const box = desk.grid.getBoundingClientRect();
    this.pop(words, box.left + box.width / 2 - from.left, box.top - from.top + 6, { colour, big });
  }
  reveal() {
    const { round, room } = this;
    round.overAt = room.time;
    const [first] = [...round.got.keys()].map((id) => room.players.get(id)).filter(Boolean);
    for (const { box, tiles, asks, player } of this.desks) {
      box.classList.add("is-over");
      tiles[round.board?.answer]?.classList.add("is-answer");
      if (!round.board) continue;
      const took = round.got.get(first?.id);
      asks.textContent = !first ? "nobody saw it" : first === player && this.room.here.length === 1 ? `got it in ${seconds(took)}` : `${first.name} got it in ${seconds(took)}`;
    }
    if (!first) this.sound("nope");
  }

  // --- how it went ---

  end(best) {
    super.end(best);
    if (!this.isSolo || this.demo) return;
    const [{ points }] = this.room.everyone;
    const key = `odd-best-${this.order.length}`;
    this.before = recall(key, 0);
    this.isBest = points > this.before;
    if (this.isBest) remember(key, points);
  }
  result() {
    const quick = this.best ? `Quickest: ${this.room.here.length === 1 && this.best.name === this.room.me?.name ? "me" : this.best.name}, ${seconds(this.best.took)}.` : "";
    if (!this.isSolo) return { told: quick };
    const { points } = this.room.everyone[0];
    return {
      title: this.isBest && this.before ? "new best!" : `${points} points`,
      over: `${this.order.length} rounds`,
      told: `${quick} ${this.isBest ? (this.before ? `Before that it was ${this.before}.` : "That’s the one to beat.") : `The best so far is ${this.before}.`}`.trim(),
    };
  }
}
