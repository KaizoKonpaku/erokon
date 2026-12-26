// Flies on my paper. Everybody sees the same ones in the same places, and the quickest hand gets them.
import { drawGlove } from "../play/glove.js";
import { dice, Way } from "../play/way.js";
import { make } from "../suck/panel.js";

// How large they are, how fast, how long they sit, and what they're worth. The size is a part of the
// shorter side.
const KINDS = {
  fly: { size: 0.03, fast: 0.42, sit: [0.7, 1.5], points: 1, hits: 1 },
  quick: { size: 0.023, fast: 0.85, sit: [0.35, 0.8], points: 3, hits: 1 },
  fat: { size: 0.05, fast: 0.24, sit: [0.9, 1.6], points: 2, hits: 3 },
  gold: { size: 0.028, fast: 1.05, sit: [0.3, 0.6], points: 10, hits: 1 },
  wasp: { size: 0.036, fast: 0.5, sit: [0.8, 1.7], points: -3, hits: 1 },
};
const HAND = 0.085;
const REST_S = 0.2;
const STUNG_S = 1.5;
const LEAVE_S = 0.8;
const BLOT_S = 5;
// Somebody else can have been quicker and only heard later.
const LATE_S = 0.5;
// How fast a bot's hand is, how long it takes in between, how far off it aims and how often it doesn't
// see that it's a wasp.
const BOTS = {
  easy: { fast: 0.45, rest: [1.2, 2.2], miss: 0.16, blind: 0.4 },
  normal: { fast: 0.75, rest: [0.75, 1.4], miss: 0.125, blind: 0.18 },
  hard: { fast: 1.3, rest: [0.4, 0.8], miss: 0.1, blind: 0.05 },
};

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (roll, [low, high]) => low + (high - low) * roll();

// All the flies of a match, and where each of them goes.
const breed = (seed, long, people) => {
  const roll = dice(seed);
  const flies = [];
  let at = 0.3;
  let since = 0;
  while (at < long - 1.2) {
    const part = at / long;
    const luck = roll();
    let kind = "fly";
    if (since > 13 + 4 * roll()) kind = "gold";
    else if (luck < 0.17 + part * 0.08) kind = "wasp";
    else if (luck < 0.33) kind = "fat";
    else if (luck < 0.5 + part * 0.1) kind = "quick";
    since = kind === "gold" ? 0 : since + 1;
    const { fast, sit } = KINDS[kind];
    // In from one side, a few stops, and out again.
    const edge = () => {
      const along = roll();
      return [[-0.1, along], [1.1, along], [along, -0.1], [along, 1.1]][Math.floor(roll() * 4)];
    };
    const legs = [];
    let [x, y] = edge();
    let time = at;
    const stops = kind === "gold" ? 3 : 3 + Math.floor(roll() * 3);
    for (let i = 0; i <= stops; i += 1) {
      const [toX, toY] = i === stops ? edge() : [0.08 + roll() * 0.84, 0.12 + roll() * 0.78];
      const takes = Math.max(0.22, Math.hypot(toX - x, toY - y) / fast);
      const sits = i === stops ? 0 : mix(roll, sit);
      legs.push({ x, y, toX, toY, from: time, takes, sits, sway: (roll() - 0.5) * 0.16, turns: 1 + Math.floor(roll() * 3) });
      time += takes + sits;
      [x, y] = [toX, toY];
    }
    flies.push({ id: flies.length + 1, kind, at, until: time, legs, spin: roll() * 6 });
    at += (1.15 - 0.62 * part) * (0.6 + 0.8 * roll()) / (0.75 + 0.22 * people);
  }
  return flies;
};
// Where one is, and which way it looks.
const whereIs = (fly, time) => {
  const leg = fly.legs.findLast(({ from }) => from <= time) ?? fly.legs[0];
  const part = clamp((time - leg.from) / leg.takes, 0, 1);
  const [dx, dy] = [leg.toX - leg.x, leg.toY - leg.y];
  const far = Math.max(1e-4, Math.hypot(dx, dy));
  const along = part * part * (3 - 2 * part);
  const sway = Math.sin(part * Math.PI * leg.turns) * leg.sway;
  return { x: leg.x + dx * along - (dy / far) * sway, y: leg.y + dy * along + (dx / far) * sway, turn: Math.atan2(dy, dx), isFlying: part < 1 };
};

export default class Flies extends Way {
  constructor(...given) {
    super(...given);
    this.canvas = make("canvas");
    this.pen = this.canvas.getContext("2d");
    this.box.append(this.canvas);
  }

  play(room, demo) {
    super.play(room, demo);
    this.long = Number(this.rules.long) || 60;
    Object.assign(this, { flies: breed(room.match.seed, this.long, room.everyone.length), gone: new Map(), hurt: new Map(), blots: [], hands: new Map(), ticked: 0 });
    this.handAll();
  }
  state() {
    return { gone: [...this.gone.keys()] };
  }
  catchUp({ gone }) {
    for (const id of Array.isArray(gone) ? gone : []) this.gone.set(id, -9);
  }
  handAll() {
    const { room } = this;
    for (const id of this.hands.keys()) if (!room.players.has(id)) this.hands.delete(id);
    const { here } = room;
    for (const player of room.everyone) {
      if (this.hands.has(player.id)) continue;
      const x = here.length > 1 && player.seat !== null ? (player.seat ? 0.72 : 0.28) : 0.2 + 0.6 * Math.random();
      this.hands.set(player.id, { player, x, y: 0.6, downAt: -9, stungUntil: 0, row: 0, brain: room.host && player.bot ? { rest: 0.5 + Math.random(), fly: null } : null });
    }
  }
  changed() {
    this.handAll();
  }
  get clock() {
    return String(clamp(Math.ceil(this.long - Math.max(0, this.room.time)), 0, 999));
  }

  // --- sizes ---

  fit() {
    const { clientWidth: width, clientHeight: height } = this.box;
    if (width < 50 || height < 50) return;
    const sharp = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    this.view = { width, height, sharp, side: Math.min(width, height) * 0.85 + Math.max(width, height) * 0.15 };
    if (this.room) this.draw();
  }

  // --- hands ---

  handOf(seat) {
    const player = this.sitting(seat);
    return player && this.hands.get(player.id);
  }
  point(seat, px, py) {
    const hand = this.handOf(seat);
    if (hand) Object.assign(hand, { x: px / this.view.width, y: py / this.view.height, isSeen: true });
  }
  steer(seat, dx, dy) {
    const hand = this.handOf(seat);
    if (!hand) return;
    const { width, height } = this.view;
    const most = Math.max(width, height);
    Object.assign(hand, { x: clamp(hand.x + (dx * most) / width, 0, 1), y: clamp(hand.y + (dy * most) / height, 0, 1), isSeen: true });
  }
  // Around one screen everybody has their own half for their fingers.
  seatAt(px, py) {
    const { width, height } = this.view;
    return (height > width ? py < height / 2 : px > width / 2) ? 1 : 0;
  }
  press(seat) {
    const hand = this.handOf(seat);
    if (hand) this.slap(hand);
  }

  // What's under a hand there. The one closest to its middle counts.
  under({ x, y }, time) {
    const { width, height, side } = this.view;
    let best = null;
    for (const fly of this.flies) {
      if (fly.at > time) break;
      if (fly.until < time || this.gone.has(fly.id)) continue;
      const spot = whereIs(fly, time);
      const far = Math.hypot((spot.x - x) * width, (spot.y - y) * height);
      if (far < (HAND + KINDS[fly.kind].size) * side && (!best || far < best.far)) best = { fly, far };
    }
    return best?.fly ?? null;
  }
  slap(hand) {
    const { time } = this.room;
    if (this.isDone || time < 0 || time < hand.stungUntil || time - hand.downAt < REST_S) return;
    const isHere = hand.player.seat !== null;
    hand.downAt = time;
    const fly = this.under(hand, time);
    this.sound("slap", isHere ? 0.8 : 0.3);
    if (isHere) this.rumble(fly ? 0.6 : 0.2);
    const what = { x: Math.round(hand.x * 1e4) / 1e4, y: Math.round(hand.y * 1e4) / 1e4 };
    this.room.show({ slap: what }, hand.player);
    this.room.ask({ ...what, fly: fly?.id ?? 0, at: time }, hand.player);
  }
  shown(player, { slap }) {
    const hand = this.hands.get(player.id);
    if (!hand || !slap) return;
    Object.assign(hand, { x: clamp(Number(slap.x) || 0, 0, 1), y: clamp(Number(slap.y) || 0, 0, 1), downAt: this.room.time, isSeen: true });
    this.sound("slap", 0.3);
  }

  // --- only for whoever made the room ---

  step(seconds) {
    super.step();
    const { room } = this;
    const { time } = room;
    if (time >= 0) {
      if (room.host && !this.isDone) {
        for (const hand of this.hands.values()) if (hand.brain) this.think(hand, seconds, time);
        if (time > this.long + 0.2) room.finish();
      }
      const left = Math.ceil(this.long - time);
      if (left <= 5 && left > 0 && left !== this.ticked) {
        this.ticked = left;
        this.sound("tick", left === 1);
      }
    }
    if (this.view) this.draw();
  }
  think(hand, seconds, time) {
    const { brain, player } = hand;
    const { fast, rest, miss, blind } = BOTS[player.level] ?? BOTS.normal;
    brain.rest -= seconds;
    if (time < hand.stungUntil) return;
    const { width, height, side } = this.view ?? { width: 1, height: 1, side: 1 };
    if (!brain.fly || this.gone.has(brain.fly.id) || brain.fly.until < time + 0.2) {
      const all = this.flies.filter((fly) => fly.at < time && fly.until > time + 0.5 && !this.gone.has(fly.id) && (fly.kind !== "wasp" || Math.random() < blind * 0.1));
      const near = (fly) => {
        const { x, y } = whereIs(fly, time);
        return Math.hypot(x - hand.x, y - hand.y) - KINDS[fly.kind].points * 0.05 + Math.random() * 0.25;
      };
      brain.fly = all.map((fly) => [near(fly), fly]).sort(([a], [b]) => a - b)[0]?.[1] ?? null;
      brain.off = [(Math.random() - 0.5) * 2 * miss, (Math.random() - 0.5) * 2 * miss];
    }
    if (!brain.fly) return;
    const spot = whereIs(brain.fly, time + 0.12);
    const [toX, toY] = [spot.x + (brain.off[0] * side) / width, spot.y + (brain.off[1] * side) / height];
    const far = Math.hypot(toX - hand.x, toY - hand.y);
    const part = far ? Math.min(1, (fast * seconds) / far) : 1;
    hand.x += (toX - hand.x) * part;
    hand.y += (toY - hand.y) * part;
    hand.isSeen = true;
    if (brain.rest > 0 || far > 0.035) return;
    // A wasp in the way makes most of them wait.
    if (this.under(hand, time)?.kind === "wasp" && Math.random() > blind * 0.2) return;
    brain.rest = rest[0] + (rest[1] - rest[0]) * Math.random();
    brain.off = [(Math.random() - 0.5) * 2 * miss, (Math.random() - 0.5) * 2 * miss];
    if (Math.random() < 0.5) brain.fly = null;
    this.slap(hand);
  }
  asked(player, { fly: id, at, x, y }) {
    const { room } = this;
    const hand = this.hands.get(player.id);
    if (!hand || this.isDone) return;
    const time = clamp(Number(at) || 0, room.time - LATE_S, room.time);
    const fly = this.flies[id - 1];
    if (!fly || this.gone.has(fly.id) || fly.at > time || fly.until < time - 0.2) {
      hand.row = 0;
      return;
    }
    const { points, hits } = KINDS[fly.kind];
    const spot = { x: clamp(Number(x) || 0, 0, 1), y: clamp(Number(y) || 0, 0, 1) };
    const hurt = (this.hurt.get(fly.id) ?? 0) + 1;
    this.hurt.set(fly.id, hurt);
    hand.row = points > 0 ? hand.row + 1 : 0;
    // Five in a row without a miss, and they count double.
    const times = hand.row >= 10 ? 3 : hand.row >= 5 ? 2 : 1;
    const isGone = hurt >= hits;
    const worth = points < 0 ? points : (isGone && hits > 1 ? points * 2 : points) * times;
    room.tell({ hit: fly.id, by: player.id, worth, times, isGone, ...spot });
    room.give(player, player.points + worth);
  }

  // --- what everybody sees ---

  told({ hit, by, worth, times, isGone, x, y }) {
    const fly = this.flies[hit - 1];
    const hand = this.hands.get(by);
    if (!fly || !hand || !this.view) return;
    const { time } = this.room;
    const { width, height } = this.view;
    const isHere = hand.player.seat !== null;
    const isWasp = fly.kind === "wasp";
    const spot = whereIs(fly, time);
    if (isGone) {
      this.gone.set(fly.id, time);
      if (!isWasp) this.blots.push({ x: spot.x, y: spot.y, at: time, kind: fly.kind, seed: fly.id });
    } else {
      this.hurt.set(fly.id, (this.hurt.get(fly.id) ?? 0) + (this.room.host ? 0 : 1));
    }
    const words = worth < 0 ? "ouch −3" : `+${worth}${times > 1 ? ` ×${times}` : ""}`;
    this.pop(words, clamp(Number(x) || 0, 0.06, 0.94) * width, clamp((Number(y) || 0) * height - 46, 30, height - 20), { colour: hand.player.colour, big: isHere && (worth > 4 || worth < 0) });
    if (isWasp) hand.stungUntil = time + STUNG_S;
    if (!isHere) return;
    if (isWasp) {
      this.sound("sting");
      this.rumble(1);
    } else {
      this.sound("splat");
      this.sound("good", Math.min(10, times * 2 + (fly.kind === "gold" ? 6 : 0)));
      if (fly.kind === "gold") this.sound("coins");
    }
    if (!this.calm) this.canvas.animate({ transform: ["none", "translate(3px, 4px)", "translate(-2px, -2px)", "none"] }, 140);
  }

  // --- drawing ---

  draw() {
    const { pen, room } = this;
    const { width, height, sharp, side } = this.view;
    const { time } = room;
    const page = getComputedStyle(document.documentElement);
    if (!this.ink || this.inkAt !== Math.floor(time)) {
      this.ink = page.getPropertyValue("--ink");
      this.sheet = page.getPropertyValue("--paper");
      this.inkAt = Math.floor(time);
    }
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.lineCap = pen.lineJoin = "round";
    this.blots = this.blots.filter(({ at }) => time - at < BLOT_S);
    for (const blot of this.blots) this.drawBlot(pen, blot, time);
    for (const fly of this.flies) {
      if (fly.at > time) break;
      const goneAt = this.gone.get(fly.id);
      if (fly.until < time || (goneAt !== undefined && (fly.kind !== "wasp" || time - goneAt > LEAVE_S))) continue;
      this.drawFly(pen, fly, time, goneAt);
    }
    for (const hand of this.hands.values()) this.drawHand(pen, hand, time, side);
  }
  drawFly(pen, fly, time, goneAt) {
    const { width, height, side } = this.view;
    const spot = whereIs(fly, goneAt ?? time);
    const size = KINDS[fly.kind].size * side;
    const isUp = spot.isFlying && !this.calm;
    const high = isUp ? size * 0.7 : 0;
    // Whoever slapped a wasp only made it angry.
    const away = goneAt === undefined ? 0 : (time - goneAt) / LEAVE_S;
    const [x, y] = [spot.x * width, spot.y * height - away * height * 0.7];
    const squeezed = (this.hurt.get(fly.id) ?? 0) * 0.14;
    pen.save();
    pen.globalAlpha = 0.16;
    pen.fillStyle = "#000";
    pen.beginPath();
    pen.ellipse(x + high * 0.8, y + high * 1.4 + size * 0.2, size * 0.8, size * 0.5, spot.turn, 0, 2 * Math.PI);
    pen.fill();
    pen.globalAlpha = 1;
    pen.translate(x, y);
    pen.rotate(spot.turn + (isUp ? Math.sin(time * 23 + fly.spin) * 0.12 : 0) + away * 9);
    pen.scale(1 + squeezed, 1 - squeezed * 0.6);
    const isStriped = fly.kind === "wasp" || fly.kind === "fat";
    const body = fly.kind === "gold" ? "#ffb800" : fly.kind === "wasp" ? "#ffd21f" : fly.kind === "fat" ? "#d98a1f" : "#101010";
    const edge = fly.kind === "fly" || fly.kind === "quick" ? this.sheet : "#101010";

    // Six legs, only when it sits.
    pen.strokeStyle = this.ink;
    pen.lineWidth = Math.max(1, size * 0.07);
    if (!spot.isFlying) {
      pen.beginPath();
      for (const half of [-1, 1]) {
        for (const [at, to] of [[0.35, 0.75], [0.05, 0], [-0.25, -0.7]]) {
          pen.moveTo(at * size, half * size * 0.3);
          pen.lineTo((at + to * 0.5) * size, half * size * 0.75);
          pen.lineTo((at + to) * size, half * size * 1.02);
        }
      }
      pen.stroke();
    }
    const long = fly.kind === "wasp" ? 1.15 : 0.92;
    const wide = fly.kind === "wasp" ? 0.36 : 0.48;
    pen.fillStyle = body;
    pen.strokeStyle = edge;
    pen.lineWidth = Math.max(1, size * 0.06);
    pen.beginPath();
    pen.ellipse(-size * 0.28, 0, size * long * 0.72, size * wide, 0, 0, 2 * Math.PI);
    pen.fill();
    pen.stroke();
    if (isStriped) {
      pen.save();
      pen.clip();
      pen.fillStyle = "#101010";
      for (let i = 0; i < 4; i += 1) pen.fillRect(-size * (0.95 - i * 0.36), -size, size * 0.16, size * 2);
      pen.restore();
    }
    pen.fillStyle = fly.kind === "gold" ? "#e09a00" : "#101010";
    pen.beginPath();
    pen.arc(size * 0.42, 0, size * 0.34, 0, 2 * Math.PI);
    pen.fill();
    pen.stroke();
    pen.fillStyle = fly.kind === "wasp" ? "#101010" : "#d93a22";
    for (const half of [-1, 1]) {
      pen.beginPath();
      pen.ellipse(size * 0.66, half * size * 0.2, size * 0.17, size * 0.14, half * 0.5, 0, 2 * Math.PI);
      pen.fill();
    }
    // Wings: closed over its back, or too quick to see.
    const beat = isUp ? Math.sin(time * 95 + fly.spin) * 0.3 : 0;
    pen.globalAlpha = isUp ? 0.42 : 0.6;
    pen.fillStyle = "#c9dfe8";
    pen.strokeStyle = this.ink;
    pen.lineWidth = Math.max(0.8, size * 0.035);
    for (const half of [-1, 1]) {
      pen.save();
      pen.translate(size * 0.12, half * size * 0.16);
      pen.rotate(half * (spot.isFlying ? 1.15 + beat : 0.36) + Math.PI);
      pen.scale(1, half);
      pen.beginPath();
      pen.ellipse(size * 0.68, 0, size * 0.72, size * 0.28, 0, 0, 2 * Math.PI);
      pen.fill();
      pen.stroke();
      pen.restore();
    }
    pen.restore();
  }
  drawBlot(pen, { x, y, at, kind, seed }, time) {
    const { width, height, side } = this.view;
    const roll = dice(seed * 77);
    const size = KINDS[kind].size * side;
    const [px, py] = [x * width, y * height];
    pen.save();
    pen.globalAlpha = 0.75 * clamp((BLOT_S - (time - at)) / 1.4, 0, 1);
    pen.fillStyle = kind === "gold" ? "#ffb800" : this.ink;
    pen.beginPath();
    for (let i = 0; i <= 18; i += 1) {
      const turn = (i / 18) * 2 * Math.PI;
      const far = size * (i % 18 ? 0.65 + 0.5 * roll() : 0.9);
      pen[i ? "lineTo" : "moveTo"](px + Math.cos(turn) * far, py + Math.sin(turn) * far * 0.85);
    }
    pen.fill();
    for (let i = 0; i < 7; i += 1) {
      const turn = roll() * 2 * Math.PI;
      const far = size * (1.2 + 1.3 * roll());
      pen.beginPath();
      pen.arc(px + Math.cos(turn) * far, py + Math.sin(turn) * far, size * (0.06 + 0.12 * roll()), 0, 2 * Math.PI);
      pen.fill();
    }
    pen.restore();
  }
  // Raised a bit until it comes down.
  drawHand(pen, hand, time, side) {
    if (!hand.isSeen) return;
    const { width, height } = this.view;
    const { player } = hand;
    const isHere = player.seat !== null;
    const since = time - hand.downAt;
    const isStung = time < hand.stungUntil;
    const isLocal = isHere || hand.brain;
    // Somebody else's only shows when it slaps.
    if (!isLocal && since > 0.7) return;
    const down = since < 0.05 ? since / 0.05 : since < 0.16 ? 1 : Math.max(0, 1 - (since - 0.16) / 0.16);
    const [x, y] = [hand.x * width, hand.y * height];
    const wide = HAND * side * 2.1;
    const lift = (1 - down) * wide * 0.32;
    pen.save();
    pen.globalAlpha = (isHere ? 0.4 : 0.16) + down * (isHere ? 0.6 : 0.5);
    if (isStung) pen.globalAlpha = 0.75;
    const shake = isStung && !this.calm ? Math.sin(time * 60) * 4 : 0;
    drawGlove(pen, { x: x + shake, y: y + wide * 0.18 - lift, width: wide * (1 + (1 - down) * 0.14), turn: isStung ? 0.2 : 0, colour: isStung ? "#ff9a8a" : player.colour });
    pen.restore();
    if (isHere && !isStung) {
      // What it would hit.
      pen.globalAlpha = 0.7;
      pen.strokeStyle = player.colour;
      pen.lineWidth = 2;
      pen.setLineDash([4, 5]);
      pen.beginPath();
      pen.arc(x, y, HAND * side, 0, 2 * Math.PI);
      pen.stroke();
      pen.setLineDash([]);
      pen.globalAlpha = 1;
    }
  }
}
