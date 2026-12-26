// The jar. Drop blobs into it, and two alike melt into the next one up. Everybody has their own, and
// big ones send stones to somebody else's.
import { recall, remember, make } from "../suck/panel.js";
import { dice, Way } from "../play/way.js";
import { Bot, Heap, HELD, LINE, SIZES, STONE, TALL, TOP } from "./heap.js";

// From the smallest to the largest. The last one is black and has the whole logo on it.
const COLOURS = ["#19c3d6", "#22b573", "#ffb800", "#ff5fb0", "#9a6bff", "#2f6bff", "#101010"];
const INK = "#101010";
const LIGHT = "#f4f4ef";
const ABOVE = 0.24;
const HUD = 48;
const SEND_S = 1 / 8;
const HOLD_S = 0.55;
// From here on somebody else gets stones for it.
const MEAN = 4;
const EMPTY_S = 1.7;
const HEAD = 8;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const nice = (number) => number.toLocaleString("en");

export default class Jar extends Way {
  hasCrowd = false;

  constructor(...given) {
    super(...given);
    this.canvas = make("canvas");
    this.pen = this.canvas.getContext("2d");
    this.box.append(this.canvas);
    this.jars = new Map();
    const look = () => {
      const page = getComputedStyle(document.documentElement);
      Object.assign(this, { ink: page.getPropertyValue("--ink"), sheet: page.getPropertyValue("--paper"), soft: page.getPropertyValue("--ink-soft") });
    };
    look();
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => requestAnimationFrame(look));
  }

  play(room, demo) {
    super.play(room, demo);
    for (const { button } of this.jars.values()) button?.remove();
    Object.assign(this, { jars: new Map(), rings: [], bits: [], thrown: [], isBest: false, best: 0, ticked: 0 });
    // It ends by itself, or when the time is up.
    this.long = this.rules.ends === "full" || this.rules.ends === undefined ? 0 : Number(this.rules.ends) * 60;
    this.jarAll();
  }
  get isSolo() {
    return this.room.everyone.length === 1;
  }

  // --- whose jars there are ---

  jarAll() {
    const { room } = this;
    for (const [id, jar] of this.jars) {
      if (room.players.has(id)) continue;
      jar.button?.remove();
      this.jars.delete(id);
    }
    for (const player of room.everyone) {
      if (this.jars.has(player.id)) continue;
      const isHere = player.seat !== null;
      const isMine = isHere || (room.host && player.bot);
      // The same blobs in the same order for everybody.
      const heap = isMine ? new Heap(dice(room.match.seed)) : null;
      const jar = { player, isHere, heap, bot: room.host && player.bot ? new Bot(heap, player.level) : null, far: null, points: 0, told: 0, toldAt: 0, sentAt: 0, isOut: false, emptyAt: 0, isAiming: false, heldAt: 0 };
      if (isHere) {
        const key = room.here.length > 1 ? ["E", "/"][player.seat] : "";
        jar.button = make("button", { type: "button", className: "button squasher", tabIndex: -1, on: { click: () => this.squash(jar) } }, "squash", ...(key ? [make("span", {}, ` (${key})`)] : []));
        jar.button.disabled = true;
        this.box.append(jar.button);
      }
      this.jars.set(player.id, jar);
    }
    if (this.view) this.fit();
  }
  changed() {
    this.jarAll();
  }
  jarOf(seat) {
    const player = this.sitting(seat);
    return player && this.jars.get(player.id);
  }

  // --- where they stand ---

  fit() {
    const { clientWidth: width, clientHeight: height } = this.box;
    if (width < 50 || height < 50) return;
    const sharp = Math.min(2, devicePixelRatio);
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    this.view = { width, height, sharp };
    const all = [...this.jars.values()];
    if (!all.length) return;
    const mine = all.filter(({ isHere }) => isHere);
    const big = mine.length ? mine : all.slice(0, 1);
    const small = all.filter((jar) => !big.includes(jar));
    const top = this.demo ? 10 : HUD;
    const place = (jar, x, y, scale, isBig) => Object.assign(jar, { x, y, scale, isBig });
    // Two on a phone: the button goes under everything else.
    const isNarrow = mine.length > 1 && width < 560;
    const below = mine.length ? (isNarrow ? 104 : 58) : 46;

    if (width > height * 1.05) {
      const scale = Math.min((height - top - below) / (TALL + ABOVE), (width * (small.length ? 0.72 : 0.94)) / big.length / 1.16);
      const wide = scale * 1.16 * big.length;
      big.forEach((jar, i) => place(jar, (width - wide) / 2 + scale * (0.08 + 1.16 * i), top + ABOVE * scale, scale, true));
      const side = (width - wide) / 2;
      const rows = Math.ceil(small.length / 2);
      const tall = (height - top - 12) / Math.max(rows, 2);
      const own = Math.min((tall - 38) / (TALL + 0.12), side * 0.74, scale * 0.5);
      small.forEach((jar, i) => {
        const isLeft = i % 2 === 0;
        const row = Math.floor(i / 2);
        const inRow = isLeft ? rows : Math.floor(small.length / 2);
        const from = top + (height - top - 12 - inRow * tall) / 2;
        place(jar, (isLeft ? side / 2 : width - side / 2) - own / 2, from + row * tall + 0.12 * own, own, false);
      });
    } else {
      const own = small.length ? Math.min((width / (small.length + 0.4)) * 0.8, 78, height * 0.13) : 0;
      const row = small.length ? own * (TALL + 0.1) + 34 : 0;
      const scale = Math.min((height - top - row - below) / (TALL + ABOVE), (width * 0.92) / big.length / 1.08);
      const wide = scale * 1.08 * big.length;
      const from = top + row + ABOVE * scale + Math.max(0, (height - top - row - below - scale * (TALL + ABOVE)) / 2);
      big.forEach((jar, i) => place(jar, (width - wide) / 2 + scale * (0.04 + 1.08 * i), from, scale, true));
      small.forEach((jar, i) => place(jar, (width * (i + 0.5)) / small.length - own / 2, top + 0.1 * own, own, false));
    }
    for (const jar of mine) {
      jar.isNarrow = isNarrow;
      // Small jars next to each other: everything under them moves closer together.
      jar.isTight = !isNarrow && jar.scale < 250;
      jar.button.classList.toggle("is-tight", jar.isTight);
      jar.button.style.left = `${jar.x + jar.scale}px`;
      jar.button.style.top = `${jar.y + jar.scale * TALL + (isNarrow ? 62 : 10)}px`;
    }
    if (this.room) this.draw(0);
  }
  seatAt(px) {
    const far = ({ x, scale }) => Math.abs(x + scale / 2 - px);
    const near = [...this.jars.values()].filter(({ isHere }) => isHere).sort((a, b) => far(a) - far(b))[0];
    return near?.player.seat ?? 0;
  }

  // --- hands ---

  point(seat, px) {
    const jar = this.jarOf(seat);
    jar?.heap.aim((px - jar.x) / jar.scale);
  }
  steer(seat, dx) {
    const jar = this.jarOf(seat);
    if (jar) jar.heap.aim(jar.heap.x + (dx * Math.max(this.view.width, this.view.height)) / jar.scale / 1.6);
  }
  // A finger aims first and drops when it's lifted. Everything else drops right away.
  press(seat, force, how) {
    const jar = this.jarOf(seat);
    if (!jar) return;
    if (how === "touch") jar.isAiming = true;
    else {
      this.drop(jar);
      jar.heldAt = this.room.time;
    }
  }
  lift(seat, isOff) {
    const jar = this.jarOf(seat);
    if (!jar) return;
    if (jar.isAiming && !isOff) this.drop(jar);
    jar.isAiming = false;
    jar.heldAt = 0;
  }
  second(seat) {
    const jar = this.jarOf(seat);
    if (jar) this.squash(jar);
  }
  drop(jar) {
    if (this.isDone || this.room.time < 0 || !jar.heap.drop()) return;
    if (jar.isHere) this.sound("swish");
  }
  squash(jar) {
    if (this.isDone || this.room.time < 0) return;
    if (jar.heap.squash()) {
      jar.heldAt = 0;
      if (jar.isHere) {
        this.later(0.24, () => {
          this.sound("squish", 1.6);
          this.rumble(1);
        });
      }
    } else if (jar.isHere) {
      this.sound("tick");
    }
    this.kit.arena.focus({ preventScroll: true });
  }

  // --- every frame ---

  step(seconds) {
    super.step();
    const { room } = this;
    const { time } = room;
    if (time >= 0) {
      for (const jar of this.jars.values()) if (jar.heap) this.run(jar, seconds, time);
      if (room.host && !this.isDone) this.lead(time);
      const left = this.long - time;
      if (this.long && left < 5.99 && left > 0 && Math.ceil(left) !== this.ticked) {
        this.ticked = Math.ceil(left);
        this.sound("tick", this.ticked === 1);
      }
    }
    this.draw(seconds);
  }
  run(jar, seconds, time) {
    const { heap, bot, isHere } = jar;
    if (bot && !this.isDone && bot.step(seconds)) this.squash(jar);
    if (jar.heldAt && time - jar.heldAt > HOLD_S && heap.canSquash) this.squash(jar);
    for (const seen of heap.step(seconds)) {
      if (seen.kind === "land" && isHere) this.sound(seen.blob.level === STONE ? "stone" : "plop", clamp(seen.speed / 2.4, 0.2, 1));
      if (seen.kind === "melt") this.melted(jar, seen);
      if (seen.kind === "full" && !this.isDone) this.full(jar);
    }
    if (jar.emptyAt && time > jar.emptyAt) {
      jar.emptyAt = 0;
      heap.empty();
    }
    // Points only go out a few times a second.
    if (jar.points !== jar.told && time - jar.toldAt > 0.2 && !this.isDone) {
      jar.told = jar.points;
      jar.toldAt = time;
      this.room.ask({ points: jar.points }, jar.player);
    }
    if (this.room.isOnline && time - jar.sentAt > SEND_S) this.send(jar, time);
    if (jar.button) {
      jar.button.disabled = !heap.canSquash;
      jar.button.style.setProperty("--part", heap.meter);
    }
  }
  melted(jar, { x, y, level, points, row, isTop }) {
    if (this.isDone) return;
    jar.points += points;
    const [px, py] = [jar.x + x * jar.scale, jar.y + y * jar.scale];
    const size = (isTop ? 0.6 : SIZES[level]) * jar.scale;
    if (jar.isBig && !this.calm) {
      this.rings.push({ x: px, y: py, size, age: 0, colour: COLOURS[level] });
      for (let i = 0; i < (isTop ? 50 : 5 + level); i += 1) {
        const turn = Math.random() * 2 * Math.PI;
        const fast = jar.scale * (0.3 + Math.random() * (isTop ? 1.6 : 0.6));
        this.bits.push({ x: px + Math.cos(turn) * size * 0.8, y: py + Math.sin(turn) * size * 0.8, vx: Math.cos(turn) * fast, vy: Math.sin(turn) * fast, age: 0, size: 2 + 3 * Math.random(), colour: isTop ? COLOURS[i % 6] : COLOURS[level] });
      }
    }
    if (jar.isHere) {
      this.sound("melt", level, row);
      if (row > 1 || level >= 3) this.pop(`+${nice(points)}${row > 1 ? ` ×${Math.min(6, row)}` : ""}`, px, py - size * 0.4, { colour: level === TOP ? "#101010" : COLOURS[level], big: row > 2 || level > 4 });
      this.rumble(Math.min(0.8, 0.12 + level * 0.09));
      if (isTop) {
        this.say("erokon!", "win");
        this.sound("coins");
      }
    }
    if (level >= MEAN && this.rules.stones === "on" && !this.isSolo) this.room.ask({ stones: isTop ? 5 : level - MEAN + 1 }, jar.player);
  }
  full(jar) {
    if (this.long) jar.emptyAt = this.room.time + EMPTY_S;
    else this.room.ask({ full: true, points: jar.points }, jar.player);
    if (!jar.isHere) return;
    this.sound("lose");
    this.rumble(1);
    if (this.isSolo) return;
    this.say(this.long ? "too full!" : "it’s full", "small");
  }

  // --- only for whoever made the room ---

  lead(time) {
    if (this.long) {
      if (time >= this.long + 0.25) this.room.finish();
      return;
    }
    const still = [...this.jars.values()].filter(({ isOut }) => !isOut);
    if (!still.length) this.room.finish();
    else if (still.length === 1 && this.jars.size > 1 && this.room.all[0] === still[0].player && this.room.all[1].points < still[0].player.points) this.room.finish();
  }
  asked(player, { points, stones, full }) {
    if (this.isDone) return;
    if (Number.isFinite(points) && points > player.points) this.room.give(player, Math.min(points, player.points + 6000));
    if (full && !this.long) this.room.tell({ out: player.id });
    if (stones && this.rules.stones === "on") {
      // Whoever has the most gets them.
      const others = this.room.all.filter((other) => other !== player && !this.jars.get(other.id)?.isOut);
      if (others.length) this.room.tell({ stones: clamp(Math.round(stones) || 1, 1, 5), from: player.id, to: others[0].id });
    }
  }

  // --- what everybody hears ---

  told({ out, stones, from, to }) {
    if (out) {
      const jar = this.jars.get(out);
      if (jar) jar.isOut = true;
      return;
    }
    const [giver, taker] = [this.jars.get(from), this.jars.get(to)];
    if (!stones || !giver || !taker) return;
    const many = clamp(Number(stones) || 1, 1, 5);
    for (let i = 0; i < many; i += 1) this.thrown.push({ from: giver, to: taker, age: -i * 0.09 });
    if (taker.heap) this.later(0.6, () => taker.heap.stones(many));
    if (taker.isHere) {
      this.say(`stones from ${giver.player.name}!`, "small");
      this.sound("nope");
    }
  }

  // --- over the line ---

  send(jar, time) {
    const { heap, player, isOut } = jar;
    jar.sentAt = time;
    const blobs = heap.blobs.slice(0, 80);
    const view = new DataView(new ArrayBuffer(HEAD + blobs.length * 3));
    const byte = (value) => clamp(Math.round(value * 255), 0, 255);
    [this.room.me.id, player.id, blobs.length, (isOut || heap.isFull ? 1 : 0) + (heap.press ? 2 : 0), byte(heap.over), heap.now, byte(heap.x), byte(heap.meter)].forEach((value, i) => view.setUint8(i, value));
    blobs.forEach(({ x, y, level }, i) => {
      view.setUint8(HEAD + i * 3, byte(x));
      view.setUint8(HEAD + i * 3 + 1, byte((y + 0.3) / 1.7));
      view.setUint8(HEAD + i * 3 + 2, level);
    });
    this.room.rush(view);
  }
  quick(player, view) {
    if (view.byteLength < HEAD || view.byteLength !== HEAD + view.getUint8(2) * 3) return;
    const jar = this.jars.get(view.getUint8(1));
    // Everybody only has a say about their own jar, and whoever made the room about the bots'.
    if (!jar || jar.heap || !(jar.player === player || (player.id === 1 && jar.player.bot))) return;
    const flags = view.getUint8(3);
    const blobs = [];
    for (let at = HEAD; at < view.byteLength; at += 3) {
      const level = view.getUint8(at + 2);
      if (level > TOP && level !== STONE) continue;
      const r = level === STONE ? 0.058 : SIZES[level];
      blobs.push({ x: view.getUint8(at) / 255, y: (view.getUint8(at + 1) / 255) * 1.7 - 0.3, level, r, turn: 0, faces: [] });
    }
    jar.far = { blobs, isFull: Boolean(flags & 1), press: null, over: view.getUint8(4) / 255, now: clamp(view.getUint8(5), 0, TOP), x: view.getUint8(6) / 255 };
  }

  // --- drawing ---

  draw(seconds) {
    if (!this.view) return;
    const { pen } = this;
    const { width, height, sharp } = this.view;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.lineJoin = pen.lineCap = "round";
    for (const jar of this.jars.values()) if (jar.scale) this.drawJar(pen, jar);
    this.drawRings(pen, seconds);
    this.drawThrown(pen, seconds);
  }
  text(pen, words, x, y, { size = 12, align = "center", colour = this.ink, weight = 600 } = {}) {
    pen.font = `${weight} ${size}px ui-monospace, Menlo, Consolas, monospace`;
    pen.textAlign = align;
    pen.textBaseline = "middle";
    pen.fillStyle = colour;
    pen.fillText(words, x, y);
  }
  drawJar(pen, jar) {
    const { x, y, scale, isBig, player } = jar;
    const state = jar.heap ?? jar.far ?? { blobs: [], over: 0, now: 0, x: 0.5 };
    const tall = TALL * scale;
    const thick = isBig ? Math.max(3, scale * 0.014) : 2;
    const isOut = jar.isOut || state.isFull;

    pen.save();
    pen.globalAlpha = 0.72;
    pen.fillStyle = this.sheet;
    pen.fillRect(x, y, scale, tall);
    pen.globalAlpha = 1;
    // It gets redder the closer it is to being too full.
    const line = y + LINE * scale;
    const isTight = state.over > 0.02;
    pen.strokeStyle = isTight ? "#ff4a30" : this.soft;
    pen.lineWidth = isTight ? 1 + 3 * state.over : 1;
    pen.setLineDash(isBig ? [7, 7] : [3, 3]);
    pen.beginPath();
    pen.moveTo(x, line);
    pen.lineTo(x + scale, line);
    pen.stroke();
    pen.setLineDash([]);
    if (isTight) {
      pen.globalAlpha = state.over * 0.3;
      pen.fillStyle = "#ff4a30";
      pen.fillRect(x, y, scale, LINE * scale);
      pen.globalAlpha = 1;
    }

    if (isBig && jar.heap && !isOut && !this.isDone) this.drawHeld(pen, jar);
    pen.save();
    pen.beginPath();
    pen.rect(x - thick, y - scale, scale + 2 * thick, tall + scale + thick);
    pen.clip();
    for (const blob of state.blobs) this.drawBlob(pen, blob, jar);
    if (state.press) this.drawPress(pen, jar, state.press.y);
    pen.restore();

    pen.strokeStyle = this.ink;
    pen.lineWidth = thick;
    const lip = isBig ? scale * 0.035 : scale * 0.05;
    const round = scale * 0.05;
    const out = thick / 2;
    pen.beginPath();
    pen.moveTo(x - out - lip, y);
    pen.lineTo(x - out, y);
    pen.lineTo(x - out, y + tall + out - round);
    pen.quadraticCurveTo(x - out, y + tall + out, x - out + round, y + tall + out);
    pen.lineTo(x + scale + out - round, y + tall + out);
    pen.quadraticCurveTo(x + scale + out, y + tall + out, x + scale + out, y + tall + out - round);
    pen.lineTo(x + scale + out, y);
    pen.lineTo(x + scale + out + lip, y);
    pen.stroke();
    if (isOut) {
      pen.globalAlpha = 0.6;
      pen.fillStyle = this.sheet;
      pen.fillRect(x, y, scale, tall);
      pen.globalAlpha = 1;
      const [words, size] = ["full", isBig ? 30 : 13];
      const half = size * 1.7;
      pen.fillStyle = this.ink;
      pen.fillRect(x + scale / 2 - half, y + tall / 2 - size * 0.8, half * 2, size * 1.6);
      this.text(pen, words, x + scale / 2, y + tall / 2 + 1, { size, colour: this.sheet });
    }

    const under = y + tall;
    const points = nice(jar.heap ? jar.points : player.points);
    if (jar.isHere) {
      this.text(pen, points, x, under + (jar.isTight ? 26 : 32), { size: jar.isTight ? 18 : 26, align: "left" });
      if (this.room.here.length > 1 || this.room.isOnline) this.text(pen, player.name, x, under + 53, { size: 11, align: "left", colour: this.soft });
    } else {
      pen.fillStyle = player.colour;
      pen.fillRect(x, under + 7, scale, 3);
      this.text(pen, player.name, x + scale / 2, under + 18, { size: isBig ? 12 : 10, colour: this.soft });
      this.text(pen, points, x + scale / 2, under + 31, { size: isBig ? 14 : 12 });
    }
    pen.restore();
  }
  // What's dropped next, where it would go, and the one after that.
  drawHeld(pen, jar) {
    const { heap, x, y, scale } = jar;
    const r = heap.size;
    const isReady = heap.canDrop;
    if (isReady && jar.isHere) {
      const { y: to } = heap.landing(heap.x, r);
      pen.strokeStyle = this.soft;
      pen.lineWidth = 1.5;
      pen.setLineDash([3, 7]);
      pen.beginPath();
      pen.moveTo(x + heap.x * scale, y + (HELD + r) * scale);
      pen.lineTo(x + heap.x * scale, y + Math.max(HELD + r, to - r) * scale);
      pen.stroke();
      pen.setLineDash([]);
    }
    pen.globalAlpha = isReady ? 1 : 0.35;
    this.drawBlob(pen, { x: heap.x, y: Math.min(HELD, 0.03 - r), r, level: heap.now, turn: 0, faces: [] }, jar);
    pen.globalAlpha = 1;
    if (!jar.isHere) return;
    const at = jar.isNarrow ? 0.96 : jar.isTight ? 82 / scale : 0.62;
    const under = TALL + (jar.isTight ? 26 : 32) / scale;
    if (!jar.isTight) this.text(pen, "next", x + at * scale - 18, y + under * scale + 1, { size: 11, align: "right", colour: this.soft });
    this.drawBlob(pen, { x: at, y: under, r: 11 / scale, level: heap.next, turn: 0, faces: [], isPlain: true }, jar);
  }
  // Round where nothing touches it and flat where something does.
  outline(pen, blob, px, py, r) {
    const { faces } = blob;
    pen.beginPath();
    if (!faces.length) {
      pen.arc(px, py, r, 0, 2 * Math.PI);
      return;
    }
    const lost = faces.reduce((sum, [, , at]) => sum + Math.max(0, 1 - at / blob.r) ** 1.5, 0);
    const wide = r * (1 + Math.min(0.12, lost * 0.32));
    const POINTS = 44;
    for (let i = 0; i <= POINTS; i += 1) {
      const turn = (i / POINTS) * 2 * Math.PI;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      let far = wide;
      for (const [nx, ny, at] of faces) {
        const along = cos * nx + sin * ny;
        if (along > 0.05) far = Math.min(far, (Math.max(0.2 * blob.r, at) * (r / blob.r)) / along);
      }
      // Corners get a bit softer that way.
      far = far * 0.86 + Math.min(far, wide) * 0.14;
      pen[i ? "lineTo" : "moveTo"](px + cos * far, py + sin * far);
    }
    pen.closePath();
  }
  drawBlob(pen, blob, { x, y, scale, isBig }) {
    const { level, turn } = blob;
    const [px, py] = [x + blob.x * scale, y + blob.y * scale];
    const r = blob.r * scale;
    const isStone = level === STONE;
    const isTop = level === TOP;
    this.outline(pen, blob, px, py, r);
    pen.fillStyle = isStone ? "#8a8a93" : COLOURS[level];
    pen.fill();
    const edge = isBig ? Math.max(1.5, scale * 0.0055) : 1;
    pen.lineWidth = edge * 2;
    pen.strokeStyle = isTop ? "#6b6b73" : INK;
    pen.save();
    pen.clip();
    pen.stroke();
    if (isBig && !blob.isPlain) {
      pen.strokeStyle = "rgba(255, 255, 255, 0.5)";
      pen.lineWidth = Math.max(2, r * 0.09);
      pen.beginPath();
      pen.arc(px, py, r * 0.8, -2.5, -1.75);
      pen.stroke();
    }
    pen.restore();
    if (!isBig || blob.isPlain) return;
    pen.save();
    pen.translate(px, py);
    pen.rotate(turn);
    if (isStone) {
      pen.strokeStyle = INK;
      pen.lineWidth = edge;
      pen.beginPath();
      for (const [ax, ay, bx, by] of [[-0.5, -0.1, -0.05, -0.35], [-0.05, -0.35, 0.1, 0.05], [0.1, 0.05, 0.5, 0.2], [0.1, 0.05, -0.1, 0.5]]) {
        pen.moveTo(ax * r, ay * r);
        pen.lineTo(bx * r, by * r);
      }
      pen.stroke();
    } else {
      // How many are filled says which one it is.
      const bar = r * 0.13;
      const high = r * (isTop ? 0.62 : 0.7);
      pen.fillStyle = pen.strokeStyle = isTop ? LIGHT : INK;
      pen.lineWidth = Math.max(1, r * 0.035);
      const lift = isTop ? r * 0.14 : 0;
      for (let i = 0; i < 6; i += 1) {
        const at = (i - 2.5) * bar * 1.62 - bar / 2;
        const isFull = isTop ? i > 2 : i >= 5 - level;
        if (isFull) pen.fillRect(at, -high / 2 - lift, bar, high);
        else pen.strokeRect(at + pen.lineWidth / 2, -high / 2 - lift + pen.lineWidth / 2, bar - pen.lineWidth, high - pen.lineWidth);
      }
      if (isTop) this.text(pen, "erokon", 0, r * 0.36, { size: Math.max(8, r * 0.25), colour: LIGHT });
    }
    pen.restore();
  }
  // A gloved hand from the front: the sleeve, the cuff, the back of the hand, a thumb and four fingers.
  drawPress(pen, { x, y, scale, player, isBig }, at) {
    const bottom = y + at * scale;
    const box = (left, top, wide, high, round, colour) => {
      pen.beginPath();
      pen.roundRect(x + left * scale, bottom + top * scale, wide * scale, high * scale, round * scale);
      pen.fillStyle = colour;
      pen.fill();
      pen.stroke();
    };
    pen.strokeStyle = INK;
    pen.lineWidth = isBig ? Math.max(2.5, scale * 0.013) : 1.5;
    box(0.3, -3, 0.42, 2.5, 0, INK);
    box(0.02, -0.3, 0.24, 0.13, 0.065, player.colour);
    box(0.16, -0.43, 0.7, 0.34, 0.12, player.colour);
    box(0.26, -0.58, 0.5, 0.16, 0.03, LIGHT);
    for (let i = 0; i < 4; i += 1) box(0.15 + i * 0.186, i % 3 ? -0.23 : -0.21, 0.174, i % 3 ? 0.23 : 0.21, 0.075, player.colour);
    if (!isBig) return;
    // Three seams, like on the back of a glove.
    pen.lineWidth *= 0.8;
    pen.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const to = x + (0.33 + i * 0.186) * scale;
      pen.moveTo(to, bottom - 0.37 * scale);
      pen.lineTo(to, bottom - 0.29 * scale);
    }
    pen.stroke();
  }
  drawRings(pen, seconds) {
    for (const ring of this.rings) {
      ring.age += seconds / 0.34;
      pen.globalAlpha = Math.max(0, 1 - ring.age);
      pen.strokeStyle = ring.colour;
      pen.lineWidth = 6 * Math.max(0, 1 - ring.age);
      pen.beginPath();
      pen.arc(ring.x, ring.y, ring.size * (1 + 0.55 * ring.age), 0, 2 * Math.PI);
      pen.stroke();
    }
    this.rings = this.rings.filter(({ age }) => age < 1);
    for (const bit of this.bits) {
      bit.age += seconds / 0.55;
      bit.x += bit.vx * seconds;
      bit.y += bit.vy * seconds;
      bit.vy += 500 * seconds;
      pen.globalAlpha = Math.max(0, 1 - bit.age);
      pen.fillStyle = bit.colour;
      pen.fillRect(bit.x - bit.size / 2, bit.y - bit.size / 2, bit.size, bit.size);
    }
    this.bits = this.bits.filter(({ age }) => age < 1);
    pen.globalAlpha = 1;
  }
  // Stones on their way to somebody else.
  drawThrown(pen, seconds) {
    for (const stone of this.thrown) {
      stone.age += seconds / 0.55;
      const { from, to, age } = stone;
      if (age < 0 || !from.scale || !to.scale) continue;
      const [ax, ay] = [from.x + from.scale / 2, from.y + from.scale * 0.5];
      const [bx, by] = [to.x + to.scale / 2, to.y - to.scale * 0.1];
      const at = Math.min(1, age);
      pen.fillStyle = "#8a8a93";
      pen.strokeStyle = this.ink;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.arc(ax + (bx - ax) * at, ay + (by - ay) * at - Math.sin(at * Math.PI) * 90, 9, 0, 2 * Math.PI);
      pen.fill();
      pen.stroke();
    }
    this.thrown = this.thrown.filter(({ age }) => age < 1);
  }

  // --- the clock, and how it went ---

  get clock() {
    if (!this.long) return "";
    const left = Math.max(0, Math.ceil(this.long - Math.max(0, this.room.time)));
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  }
  end(best) {
    super.end(best);
    if (!this.isSolo || this.demo) return;
    const [{ player, points }] = this.jars.values();
    player.points = Math.max(player.points, points);
    this.best = recall("jar-best", 0);
    this.isBest = player.points > this.best;
    if (this.isBest) remember("jar-best", player.points);
  }
  result() {
    if (!this.isSolo) return {};
    const { points } = this.room.everyone[0];
    return {
      title: this.isBest && this.best ? "new best!" : "it’s full",
      over: `${nice(points)} points`,
      told: this.isBest ? (this.best ? `Before that it was ${nice(this.best)}.` : "That’s the one to beat.") : `The best so far is ${nice(this.best)}.`,
    };
  }
  count({ points }) {
    return nice(points);
  }
}
