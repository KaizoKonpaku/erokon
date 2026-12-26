// Don't pop it. The paper swells, and it's worth more the longer it does. Everybody can get out
// whenever they like, and whoever is still in when it pops gets nothing.
import { drawPaper } from "../paper.js";
import { Table } from "../play/table.js";
import { make } from "../suck/panel.js";
import { Hills } from "./hills.js";

// Before each one, and to see how it went.
const WAIT_S = 1.5;
const AFTER_S = 2.3;
// It never pops before the first, and always before the second.
const SAFE_S = 1.3;
const MOST_S = 9.4;
const BLOW_S = 0.34;
// Somebody who got out just in time may be heard a bit later.
const LATE_S = 0.4;
const LAST = 1.5;
// When bots have had enough, and how much that changes.
const BOTS = { easy: [1.2, 3.4], normal: [2.4, 4], hard: [4.1, 2.9] };

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const worth = (time) => Math.round(4 * time ** 1.7 + 3 * time);

export default class Pop extends Table {
  above = 52;

  constructor(...given) {
    super(...given);
    this.paper = make("canvas");
    this.over = make("canvas");
    this.pen = this.over.getContext("2d");
    this.number = make("b", {}, "");
    this.under = make("small", {}, "");
    this.worth = make("p", { className: "worth" }, this.number, this.under);
    this.box.prepend(this.paper, this.over);
    this.box.append(this.worth);
    this.hills = new Hills(this.paper);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => !this.box.hidden && this.redraw());
  }

  play(room, demo) {
    super.play(room, demo);
    Object.assign(this, { round: null, waves: [], bits: [], hole: null, blown: 0, startAt: 0 });
    this.number.textContent = this.under.textContent = "";
  }
  fresh() {
    return { note: null, string: 0 };
  }
  state() {
    const { round } = this;
    return round ? { nr: round.nr, at: round.at, isPopped: Boolean(round.poppedAt) } : {};
  }
  // Whoever comes in late watches this one first.
  catchUp({ nr, at, isPopped }) {
    if (!Number.isFinite(at)) return;
    this.round = { nr: Number(nr) || 1, at, in: new Set(), outs: new Map(), poppedAt: isPopped ? at : 0 };
  }
  get rounds() {
    return Number(this.rules.rounds);
  }
  get isLastRound() {
    return this.round?.nr === this.rounds;
  }
  get clock() {
    return this.round ? `${this.round.nr}/${this.rounds}` : "";
  }

  // --- how large it is ---

  fit() {
    super.fit();
    clearTimeout(this.waiting);
    if (!this.painted || this.took < 9) this.redraw();
    else this.waiting = setTimeout(() => this.redraw(), 120);
  }
  redraw() {
    const from = performance.now();
    const { clientWidth: width, clientHeight: height } = this.box;
    if (width < 50 || height < 50) return;
    const paper = drawPaper(width, height, Math.min(this.hills.longestSide, Math.max(width, height) * 2));
    const page = getComputedStyle(document.documentElement);
    this.ink = page.getPropertyValue("--ink");
    this.sheet = page.getPropertyValue("--paper");
    const base = Math.min(width, height);
    const pen = paper.getContext("2d");
    pen.strokeStyle = this.ink;
    for (const [part, thick] of [[0.05, 2], [0.1, 3], [0.15, 2]]) {
      pen.lineWidth = thick;
      pen.beginPath();
      pen.arc(width / 2, height / 2, base * part, 0, 2 * Math.PI);
      pen.stroke();
    }
    this.hills.show(paper, width, height);
    if (this.over.width !== paper.width || this.over.height !== paper.height) {
      this.over.width = paper.width;
      this.over.height = paper.height;
    }
    this.painted = { width, height, base, sharp: paper.width / width };
    this.took = performance.now() - from;
    if (this.room) this.draw(0);
  }

  // --- in or out ---

  press(seat) {
    const player = this.sitting(seat);
    const { round, room } = this;
    if (!player || !round || !round.in.has(player.id) || round.poppedAt || room.time < round.at) {
      if (player) this.sound("tick");
      return;
    }
    room.ask({ out: room.time - round.at }, player);
  }
  note(seat, words, tone = "") {
    seat.note?.remove();
    seat.note = words ? make("small", { className: tone && `is-${tone}` }, words) : null;
    if (seat.note) seat.tag.append(seat.note);
  }

  step(seconds) {
    super.step();
    const { room, round } = this;
    const { time } = room;
    if (room.host && !this.isDone && time >= 0) this.lead(time);
    if (round && !round.poppedAt && time >= round.at) {
      const long = time - round.at;
      if (this.number.textContent !== String(worth(long))) this.number.textContent = worth(long);
      const blows = Math.floor(long / BLOW_S);
      if (blows !== this.blown) {
        this.blown = blows;
        this.sound("blow", Math.min(1, long / MOST_S));
        if (Math.random() < long * 0.05) this.sound("creak");
        if (room.here.some(({ id }) => round.in.has(id))) this.rumble(Math.min(0.5, long * 0.05));
      }
    }
    this.draw(seconds);
  }

  // --- only for whoever made the room ---

  lead(time) {
    const { round, room } = this;
    if (!round || (round.poppedAt && time > round.poppedAt + AFTER_S)) {
      const nr = (round?.nr ?? 0) + 1;
      if (nr > this.rounds) {
        room.finish();
        return;
      }
      this.popsAfter = SAFE_S + (MOST_S - SAFE_S) * Math.random();
      room.tell({ round: nr, at: time + WAIT_S });
      return;
    }
    if (round.poppedAt || time < round.at) return;
    // When everybody's out there's no need to wait for it.
    const end = Math.min(round.at + this.popsAfter, round.emptyAt ? round.emptyAt + 0.7 : Infinity);
    if (time >= end) {
      room.tell({ pop: worth(this.popsAfter), nr: round.nr });
      return;
    }
    for (const bot of room.bots) {
      if (round.in.has(bot.id) && time - round.at > this.enough(bot)) this.asked(bot, { out: time - round.at });
    }
  }
  // How long a bot stays in. Whoever is behind waits longer, and the last one in soon takes it.
  enough(bot) {
    const { round, room } = this;
    round.plans ??= new Map();
    if (!round.plans.has(bot.id)) {
      const [early, more] = BOTS[bot.level] ?? BOTS.normal;
      const behind = clamp((room.all[0].points - bot.points) / 150, 0, 1);
      round.plans.set(bot.id, early + more * Math.random() + behind * 1.1);
    }
    if (round.in.size === 1 && round.many > 1 && !round.alone) round.alone = room.time - round.at + 0.25 + 0.9 * Math.random();
    return Math.min(round.plans.get(bot.id), round.alone ?? Infinity);
  }
  asked(player, { out }) {
    const { round, room } = this;
    if (!round?.in.has(player.id) || !Number.isFinite(out) || this.isDone) return;
    const now = room.time - round.at;
    const at = clamp(out, now - LATE_S, now);
    if (at < 0.15 || at >= this.popsAfter || (round.poppedAt && room.time > round.poppedAt + LATE_S)) return;
    const isLast = round.in.size === 1 && round.many > 1;
    const points = Math.round(worth(at) * (isLast ? LAST : 1)) * (this.isLastRound ? 2 : 1);
    room.tell({ out: player.id, points, isLast, nr: round.nr });
    room.give(player, player.points + points);
  }

  // --- what everybody sees ---

  told({ round: nr, at, out, points, isLast, pop, nr: of }) {
    if (nr !== undefined) this.next(nr, at);
    const { round } = this;
    if (!round || (of !== undefined && of !== round.nr)) return;
    if (out !== undefined) this.leave(this.seats.get(out), Number(points) || 0, isLast);
    if (pop !== undefined) this.burst(Number(pop) || 0);
  }
  next(nr, at) {
    const ids = this.room.everyone.map(({ id }) => id);
    this.round = { nr, at, in: new Set(ids), many: ids.length, outs: new Map(), poppedAt: 0 };
    // The paper is whole again for the next one.
    if (this.hole) this.hole.closes = this.hole.age;
    this.blown = 0;
    this.number.textContent = "";
    this.under.textContent = this.isLastRound ? "counts double" : "";
    this.worth.classList.remove("is-popped");
    for (const seat of this.seats.values()) {
      this.note(seat, "in", "in");
      seat.string = 1;
    }
    this.say(this.isLastRound ? "last one, counts double" : `round ${nr}`, "small");
    this.sound("count", this.isLastRound);
  }
  leave(seat, points, isLast) {
    const { round } = this;
    if (!seat) return;
    const { id, colour } = seat.player;
    const isHere = seat.player.seat !== null;
    round.in.delete(id);
    round.outs.set(id, points);
    if (!round.in.size) round.emptyAt = this.room.time;
    this.note(seat, `+${points}`, "out");
    this.popAt(seat, isLast ? `+${points}, last one out` : `+${points}`, { colour, big: isHere });
    if (!this.calm) seat.tag.animate({ scale: [1, 1.16, 1] }, 280);
    if (isHere) {
      this.sound("good", Math.min(10, Math.floor(points / 12)));
      this.rumble(0.3);
    } else {
      this.sound("tick");
    }
    if (round.in.size === 1 && round.many > 1) {
      const left = this.seats.get([...round.in][0]);
      this.under.textContent = left?.player.seat === null ? `only ${left.player.name} is in` : "last one in, ×1.5";
    }
  }
  burst(would) {
    const { round, room } = this;
    round.poppedAt = room.time;
    const { width, height, base } = this.painted;
    const radius = this.radiusAt(room.time - round.at) * 0.86;
    const spikes = 11 + Math.floor(Math.random() * 5);
    this.hole = {
      age: 0,
      points: Array.from({ length: spikes * 2 }, (_, i) => {
        const turn = (i / spikes) * Math.PI + (Math.random() - 0.5) * 0.16;
        const far = radius * (i % 2 ? 0.5 + 0.12 * Math.random() : 0.85 + 0.3 * Math.random());
        return [Math.cos(turn) * far, Math.sin(turn) * far];
      }),
    };
    let isMine = false;
    for (const id of round.in) {
      const seat = this.seats.get(id);
      if (!seat) continue;
      this.note(seat, "popped", "popped");
      if (seat.player.seat !== null) isMine = true;
    }
    // Everybody was out already, so this only shows how far it would have gone.
    const nobody = !round.in.size;
    this.number.textContent = nobody ? would : "pop!";
    this.under.textContent = nobody ? "is where it pops" : "";
    this.worth.classList.toggle("is-popped", !nobody);
    this.sound("burst");
    if (isMine) {
      this.sound("oops");
      this.rumble(1);
    }
    if (this.calm) return;
    this.waves.push({ x: width / 2, y: height / 2, far: radius * 0.5, high: 1 });
    for (let i = 0; i < 64; i += 1) {
      const turn = Math.random() * 2 * Math.PI;
      const fast = base * (0.5 + 1.7 * Math.random());
      this.bits.push({
        x: width / 2 + Math.cos(turn) * radius * 0.4 * Math.random(),
        y: height / 2 + Math.sin(turn) * radius * 0.4 * Math.random(),
        vx: Math.cos(turn) * fast,
        vy: Math.sin(turn) * fast - base * 0.25,
        turn,
        spin: (Math.random() - 0.5) * 18,
        long: 0.7 + 0.9 * Math.random(),
        size: 7 + 13 * Math.random(),
        corner: Math.random(),
      });
    }
    this.box.animate({ transform: ["none", "translate(7px, -6px)", "translate(-8px, 4px)", "translate(4px, 3px)", "none"] }, 300);
  }

  // --- drawing ---

  radiusAt(long) {
    return this.painted.base * (0.17 + 0.3 * (1 - Math.exp(-Math.max(0, long) / 4.5)));
  }
  draw(seconds) {
    if (!this.painted) return;
    const { pen, painted, round, waves, room } = this;
    const { width, height, base, sharp } = painted;
    const [cx, cy] = [width / 2, height / 2];
    for (const wave of waves) {
      wave.far += seconds * base * 1.9;
      wave.high *= Math.exp(-2.4 * seconds);
    }
    this.waves = waves.filter(({ high }) => high > 0.03);

    const long = round ? room.time - round.at : -1;
    const isUp = round && !round.poppedAt && long > 0;
    const shake = isUp && !this.calm ? Math.sin(long * (9 + long * 2.4)) * Math.min(0.05, long * 0.006) : 0;
    const high = isUp ? 0.3 + 0.66 * (1 - Math.exp(-long / 2.6)) + shake : 0;
    const radius = isUp ? this.radiusAt(long) * (1 + shake * 0.6) : 0;
    this.hills.draw(isUp ? [[cx, cy, radius, high]] : [], this.waves.map(({ x, y, far, high: up }) => [x, y, far, up]));
    this.worth.style.scale = isUp ? 0.8 + 1.1 * (1 - Math.exp(-long / 4)) + shake : "";

    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    if (round) this.drawStrings(pen, cx, cy, radius || base * 0.15, long, seconds);
    if (this.hole) this.drawHole(pen, cx, cy, seconds);
    this.drawBits(pen, seconds);
  }
  // Everybody who's in holds on to it.
  drawStrings(pen, cx, cy, radius, long, seconds) {
    const { round, painted } = this;
    pen.lineWidth = 2.5;
    pen.lineCap = "round";
    for (const seat of this.seats.values()) {
      const holds = round.in.has(seat.player.id) && !round.poppedAt;
      if (!holds) seat.string = Math.max(0, seat.string - seconds * 4.5);
      if (!seat.string) continue;
      const [sx, sy] = [seat.x * painted.width, seat.y * painted.height];
      const [dx, dy] = [cx - sx, cy - sy];
      const far = Math.max(1, Math.hypot(dx, dy));
      const part = Math.max(0, (far - radius * 0.82) / far) * seat.string;
      const sway = this.calm ? 0 : Math.sin(this.room.time * 5 + seat.player.id) * Math.max(2, 14 - long * 1.6);
      pen.strokeStyle = seat.player.colour;
      pen.beginPath();
      pen.moveTo(sx, sy);
      pen.quadraticCurveTo(sx + dx * part * 0.5 - (dy / far) * sway, sy + dy * part * 0.5 + (dx / far) * sway, sx + dx * part, sy + dy * part);
      pen.stroke();
      pen.fillStyle = seat.player.colour;
      pen.beginPath();
      pen.arc(sx + dx * part, sy + dy * part, 5, 0, 2 * Math.PI);
      pen.fill();
    }
  }
  // Torn paper. It closes again before the next one.
  drawHole(pen, cx, cy, seconds) {
    const { hole } = this;
    hole.age += seconds;
    const shut = hole.closes === undefined ? 0 : clamp((hole.age - hole.closes) / 0.45, 0, 1);
    const open = Math.min(1, hole.age / 0.07) * (1 - shut ** 2);
    if (open <= 0) return;
    const spots = hole.points.map(([x, y]) => [cx + x * open, cy + y * open]);
    pen.fillStyle = this.ink;
    pen.beginPath();
    spots.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](x, y));
    pen.closePath();
    pen.fill();
    // The corners bend up and away.
    pen.fillStyle = this.sheet;
    pen.strokeStyle = this.ink;
    pen.lineWidth = 1.5;
    pen.lineJoin = "round";
    for (let i = 1; i < spots.length; i += 2) {
      const [a, tip, b] = [spots[i - 1], spots[i], spots[(i + 1) % spots.length]];
      const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      pen.beginPath();
      pen.moveTo(...a);
      pen.lineTo(middle[0] + (middle[0] - tip[0]) * 0.55, middle[1] + (middle[1] - tip[1]) * 0.55);
      pen.lineTo(...b);
      pen.closePath();
      pen.fill();
      pen.stroke();
    }
  }
  drawBits(pen, seconds) {
    const { base } = this.painted;
    pen.lineWidth = 1.2;
    for (const bit of this.bits) {
      bit.long -= seconds;
      bit.vx *= Math.exp(-2 * seconds);
      bit.vy = bit.vy * Math.exp(-2 * seconds) + base * 1.1 * seconds;
      bit.x += bit.vx * seconds;
      bit.y += bit.vy * seconds;
      bit.turn += bit.spin * seconds;
      const { size, corner } = bit;
      pen.save();
      pen.translate(bit.x, bit.y);
      pen.rotate(bit.turn);
      pen.globalAlpha = clamp(bit.long * 3, 0, 1);
      pen.beginPath();
      pen.moveTo(-size / 2, -size / 3);
      pen.lineTo(size * (0.2 + corner * 0.3), -size / 2);
      pen.lineTo(size / 2, size / 4);
      pen.lineTo(-size * corner * 0.4, size / 2);
      pen.closePath();
      pen.fillStyle = this.sheet;
      pen.fill();
      pen.strokeStyle = this.ink;
      pen.stroke();
      pen.restore();
    }
    this.bits = this.bits.filter(({ long }) => long > 0);
  }
}
