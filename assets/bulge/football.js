// Paper football for up to eight. The paper goes up where somebody presses, and the ball rolls off.
import { drawPaper } from "../paper.js";
import { Way } from "../play/way.js";
import { make } from "../suck/panel.js";
import { Roller } from "./ball.js";
import { Hills } from "./hills.js";
import { Bot, DEEP, keepers, LONG, MOUTH, Pitch, TWISTS } from "./pitch.js";

export const TEAMS = ["#ff4a30", "#2f6bff"];
const NAMES = ["red", "blue"];
// Room for the score, and what's left around the pitch.
const TOP = 46;
const AROUND = 0.045;
const SEND_S = 1 / 30;
const KICK_OFF_S = 1.9;
// How quickly the ball rolls to whoever has the kick-off.
const KICK_OFF_PACE = 0.22;
// At the very start people still read what to do.
const READING_S = 1.6;
const TWIST_S = 13;
const HAND = 0.05;
const TRAIL = 9;
// Places in what's sent are whole numbers.
const FINE = 8000;
const HAND_BYTES = 7;
const BALL_BYTES = 17;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const any = (list) => list[Math.floor(Math.random() * list.length)];

export default class Football extends Way {
  hasCrowd = false;

  constructor(...given) {
    super(...given);
    this.paper = make("canvas");
    this.over = make("canvas");
    this.pen = this.over.getContext("2d");
    this.marks = [make("b", {}, "0"), make("b", {}, "0")];
    this.twistTag = make("span", { className: "score__twist" });
    this.board = make("p", { className: "score" }, this.marks[0], this.marks[1], this.twistTag);
    this.box.append(this.paper, this.over, this.board);
    this.hills = new Hills(this.paper);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => !this.box.hidden && this.redraw());
  }

  play(room, demo) {
    super.play(room, demo);
    const { sides } = room.match;
    const { here } = room;
    // Whoever plays alone on this screen always has their goal on the left, or at the bottom.
    const isTurned = here.length === 1 && sides[here[0].id] === 1;
    const isNewWay = this.isTurned !== isTurned;
    Object.assign(this, {
      isTurned,
      pitch: new Pitch(),
      score: [0, 0],
      looks: new Map(),
      waves: [],
      bits: [],
      kickAt: 0,
      twistAt: 9 + 5 * Math.random(),
      twistEnds: 0,
      sentAt: -1,
      kicked: 0,
      isWon: false,
      scored: null,
    });
    this.marks.forEach((mark, i) => mark.style.setProperty("--theirs", TEAMS[isTurned ? 1 - i : i]));
    this.twistTag.textContent = "";
    this.seatAll();
    this.showScore();
    if (isNewWay && this.view) this.fit();
  }
  begin() {
    this.sound("whistle");
  }
  end() {
    super.end();
    this.sound("whistle");
  }
  state() {
    const { score, pitch, twistEnds } = this;
    return { score, twist: pitch.twist?.name ?? "", until: twistEnds };
  }
  catchUp({ score, twist, until }) {
    if (Array.isArray(score)) this.score = score.slice(0, 2).map((n) => clamp(Number(n) || 0, 0, 99));
    this.setTwist(twist, Number(until) || 0);
    this.kickAt = null;
    this.showScore();
  }

  // --- who plays ---

  sideOf(player) {
    return this.room.match.sides[player.id] ? 1 : 0;
  }
  seatAll() {
    const { room, pitch } = this;
    for (const id of pitch.hands.keys()) if (!room.players.has(id)) pitch.hands.delete(id);
    for (const player of room.everyone) {
      if (pitch.hands.has(player.id)) continue;
      const side = this.sideOf(player);
      const team = room.everyone.filter((other) => this.sideOf(other) === side);
      const hand = pitch.addHand(player.id, side, (team.indexOf(player) + 1) / (team.length + 1));
      hand.player = player;
      hand.isMine = player.seat !== null || (room.host && player.bot);
      hand.bot = room.host && player.bot ? new Bot(hand, player.level) : null;
      Object.assign(hand, { toX: hand.x, toY: hand.y, wasDown: false });
    }
    this.back = keepers(pitch.hands.values());
  }
  changed() {
    this.seatAll();
  }
  handOf(seat) {
    const player = this.sitting(seat);
    return player && this.pitch.hands.get(player.id);
  }
  // What to call them, and in which colour.
  colour(player) {
    return TEAMS[this.sideOf(player)];
  }

  // --- where things are on the page ---

  fit() {
    const { clientWidth: width, clientHeight: height } = this.box;
    if (width < 50 || height < 50) return;
    const isTall = height - TOP > width;
    const long = LONG + 2 * (DEEP + 0.025);
    const wide = 1 + 2 * AROUND;
    const [across, down] = isTall ? [wide, long] : [long, wide];
    const scale = Math.min(width / across, (height - TOP) / down);
    this.view = { width, height, isTall, scale, x: width / 2, y: TOP + (height - TOP) / 2 };
    // Painting it again takes a moment on small devices. They stretch the old one until it's still.
    clearTimeout(this.waiting);
    if (!this.painted || this.took < 9) this.redraw();
    else this.waiting = setTimeout(() => this.redraw(), 120);
  }
  toPage(x, y) {
    const { isTall, scale, x: cx, y: cy } = this.view;
    const turn = this.isTurned ? -scale : scale;
    const [u, v] = [(x - LONG / 2) * turn, (y - 0.5) * turn];
    return isTall ? [cx + v, cy - u] : [cx + u, cy + v];
  }
  toPitch(px, py) {
    const { isTall, scale, x: cx, y: cy } = this.view;
    const turn = this.isTurned ? -scale : scale;
    const [u, v] = isTall ? [cy - py, px - cx] : [px - cx, py - cy];
    return [u / turn + LONG / 2, v / turn + 0.5];
  }

  // The pitch, printed on graph paper.
  redraw() {
    const from = performance.now();
    const { width, height, scale } = this.view;
    const paper = drawPaper(width, height, Math.min(this.hills.longestSide, Math.max(width, height) * 2));
    const pen = paper.getContext("2d");
    const page = getComputedStyle(document.documentElement);
    this.ink = page.getPropertyValue("--ink");
    this.page = page.getPropertyValue("--paper");
    const line = (...points) => {
      pen.beginPath();
      points.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](...this.toPage(x, y)));
    };
    const box = (x, y, long, wide) => line([x, y], [x + long, y], [x + long, y + wide], [x, y + wide], [x, y]);
    const thin = Math.max(1.5, scale * 0.0035);

    // The goals are nets in the colours of whoever has to keep them.
    for (const side of [0, 1]) {
      const [end, deep] = side ? [LONG, DEEP] : [0, -DEEP];
      pen.save();
      box(end, 0.5 - MOUTH, deep, 2 * MOUTH);
      pen.closePath();
      pen.globalAlpha = 0.16;
      pen.fillStyle = TEAMS[side];
      pen.fill();
      pen.globalAlpha = 0.8;
      pen.clip();
      pen.strokeStyle = TEAMS[side];
      pen.lineWidth = 1;
      for (let i = -8; i <= 24; i += 1) {
        const at = 0.5 - MOUTH + i * 0.025;
        line([end, at], [end + deep, at + DEEP]);
        pen.stroke();
        line([end, at + DEEP], [end + deep, at]);
        pen.stroke();
      }
      pen.restore();
      line([end, 0.5 - MOUTH], [end + deep, 0.5 - MOUTH], [end + deep, 0.5 + MOUTH], [end, 0.5 + MOUTH]);
      pen.strokeStyle = TEAMS[side];
      pen.lineWidth = Math.max(3, scale * 0.009);
      pen.stroke();
    }

    pen.strokeStyle = this.ink;
    pen.fillStyle = this.ink;
    pen.lineWidth = thin * 1.6;
    pen.lineJoin = "miter";
    for (const half of [-1, 1]) {
      const y = 0.5 + half * 0.5;
      line([0, 0.5 + half * MOUTH], [0, y], [LONG, y], [LONG, 0.5 + half * MOUTH]);
      pen.stroke();
    }
    pen.lineWidth = thin;
    line([LONG / 2, 0], [LONG / 2, 0.34]);
    pen.stroke();
    line([LONG / 2, 0.66], [LONG / 2, 1]);
    pen.stroke();
    pen.beginPath();
    pen.arc(...this.toPage(LONG / 2, 0.5), 0.16 * scale, 0, 2 * Math.PI);
    pen.stroke();
    for (const [x, long] of [[0, 0.24], [LONG, -0.24]]) {
      line([x, 0.2], [x + long, 0.2], [x + long, 0.8], [x, 0.8]);
      pen.stroke();
      line([x, 0.5 - MOUTH], [x, 0.5 + MOUTH]);
      pen.stroke();
      for (const y of [0.5 - MOUTH, 0.5 + MOUTH]) {
        pen.beginPath();
        pen.arc(...this.toPage(x, y), Math.max(3, scale * 0.013), 0, 2 * Math.PI);
        pen.fill();
      }
    }
    // Three hollow and three solid, right in the middle.
    const [cx, cy] = this.toPage(LONG / 2, 0.5);
    const bar = scale * 0.02;
    for (let i = 0; i < 6; i += 1) {
      const x = cx + (i - 2.5) * bar * 1.6 - bar / 2;
      if (i < 3) pen.strokeRect(x, cy - bar * 2, bar, bar * 4);
      else pen.fillRect(x - thin / 2, cy - bar * 2 - thin / 2, bar + thin, bar * 4 + thin);
    }

    this.hills.show(paper, width, height);
    if (this.over.width !== paper.width || this.over.height !== paper.height) {
      this.over.width = paper.width;
      this.over.height = paper.height;
    }
    this.sharp = paper.width / width;
    this.painted = { ...this.view };
    this.took = performance.now() - from;
    if (this.room) this.draw(0);
  }

  // --- hands ---

  point(seat, px, py) {
    const hand = this.handOf(seat);
    if (hand) this.pitch.put(hand, ...this.toPitch(px, py));
  }
  // Keys and sticks say how much of the longest side they want to go.
  steer(seat, dx, dy) {
    const hand = this.handOf(seat);
    if (!hand) return;
    const { width, height, isTall, scale } = this.view;
    const far = (Math.max(width, height) / scale) * (this.isTurned ? -1 : 1) * 0.8;
    const [x, y] = isTall ? [-dy, dx] : [dx, dy];
    this.pitch.put(hand, hand.x + x * far, hand.y + y * far);
  }
  press(seat) {
    const hand = this.handOf(seat);
    if (!hand || this.room.time < 0) return;
    if (this.pitch.press(hand)) {
      this.sound("paper");
      this.rumble(0.15);
    } else {
      this.sound("tick");
    }
  }
  lift(seat) {
    const hand = this.handOf(seat);
    if (hand) this.pitch.lift(hand);
  }
  // Everybody on this screen has their own half for their fingers.
  seatAt(px, py) {
    const [x] = this.toPitch(px, py);
    const side = x > LONG / 2 ? 1 : 0;
    const own = this.room.here.find((player) => this.sideOf(player) === side);
    return own?.seat ?? 0;
  }

  // --- every frame ---

  step(seconds) {
    super.step();
    const { room, pitch } = this;
    const { time } = room;
    if (time >= 0) {
      for (const hand of pitch.hands.values()) {
        if (hand.isMine) hand.bot?.step(pitch, seconds, this.back.has(hand));
        else pitch.put(hand, hand.x + (hand.toX - hand.x) * Math.min(1, seconds * 28), hand.y + (hand.toY - hand.y) * Math.min(1, seconds * 28));
      }
      if (room.host && !this.isDone) this.lead(time);
      for (const seen of pitch.step(seconds)) this.notice(seen, time);
      if (room.isOnline && time - this.sentAt > SEND_S) this.send(time);
    }
    this.draw(seconds);
  }
  notice({ kind, ball, hand, push, side, speed }, time) {
    if (kind === "goal") {
      if (this.room.host && !this.isDone && !this.isWon) this.goal(side, ball);
      return;
    }
    if (kind === "kick") {
      // It only makes a sound once for every push.
      hand.given = (hand.up > 0.25 ? (hand.given ?? 0) : 0) + push;
      if (hand.given < 0.35 || time - this.kicked < 0.14) return;
      this.kicked = time;
      hand.given = -9;
      this.sound("kick", hand.player.seat === null ? 0.55 : 1);
      if (hand.player.seat !== null) this.rumble(0.5);
      return;
    }
    if (kind === "post") this.sound("post");
    else this.sound("bounce", Math.min(1, speed));
    if (speed > 0.7) this.wave(...this.toPage(ball.x, ball.y), Math.min(0.5, speed * 0.22));
  }
  wave(x, y, high) {
    if (!this.calm) this.waves.push({ x, y, high, far: 0 });
  }

  // --- only for whoever made the room ---

  lead(time) {
    if (this.kickAt !== null && time >= this.kickAt) {
      this.kickAt = null;
      this.room.tell({ kick: true, vx: (this.starts() ? 1 : -1) * KICK_OFF_PACE, vy: (Math.random() - 0.5) * 0.24 });
    }
    if (this.rules.extras === "off" || this.isWon) return;
    if (this.pitch.twist && time > this.twistEnds) {
      this.twistAt = time + 6 + 7 * Math.random();
      this.room.tell({ twist: "" });
    } else if (!this.pitch.twist && time > this.twistAt && this.kickAt === null) {
      const twist = any(Object.keys(TWISTS).filter((name) => name !== this.lastTwist));
      this.lastTwist = twist;
      this.room.tell({ twist, until: time + TWIST_S });
    }
  }
  // The side that has the kick-off: whoever let the last one in, and people before bots.
  starts() {
    if (this.scored !== null) return this.scored ? 0 : 1;
    const sides = new Set(this.room.everyone.filter(({ bot }) => !bot).map((player) => this.sideOf(player)));
    return sides.size === 1 ? [...sides][0] : any([0, 1]);
  }
  goal(side, ball) {
    const { room, score, pitch } = this;
    const scorer = room.players.get(ball.by[side]);
    const next = score.map((n, i) => n + (i === side ? 1 : 0));
    const others = pitch.balls.filter((one) => one !== ball && !one.isIn);
    const most = Number(this.rules.goals);
    this.isWon = next[side] >= most;
    this.scored = side;
    room.tell({ goal: side, by: scorer?.id ?? 0, score: next, y: ball.y });
    if (scorer) room.give(scorer, scorer.points + 1);
    if (this.isWon) {
      this.later(1.3, () => room.finish(room.everyone.filter((player) => this.sideOf(player) === side)));
    } else if (others.length) {
      this.later(0.8, () => (pitch.balls = pitch.balls.filter((one) => one !== ball)));
    } else {
      this.kickAt = room.time + KICK_OFF_S;
    }
  }

  // --- what everybody sees ---

  told({ kick, vx, vy, goal, by, score, y, twist, until }) {
    if (kick) {
      this.pitch.balls = [];
      this.addBall({ vx: Number(vx) || 0, vy: Number(vy) || 0 });
      const isFirst = !this.demo && !(this.score[0] + this.score[1]);
      for (const { bot } of this.pitch.hands.values()) bot?.kickOff(isFirst ? READING_S : 0);
      if (this.score[0] + this.score[1]) this.sound("whistle");
    }
    if (twist !== undefined) this.setTwist(twist, Number(until) || 0, true);
    if (goal === undefined || !Array.isArray(score)) return;
    const side = goal ? 1 : 0;
    this.score = score.slice(0, 2).map((n) => clamp(Number(n) || 0, 0, 99));
    this.showScore(side);
    const scorer = this.room.players.get(by);
    const [px, py] = this.toPage(side ? -0.04 : LONG + 0.04, clamp(Number(y) || 0.5, 0.35, 0.65));
    this.wave(px, py, 1);
    this.confetti(px, py, TEAMS[side]);
    const here = this.room.here;
    const isOurs = here.some((player) => this.sideOf(player) === side);
    this.say("goal!", isOurs ? "win" : "");
    this.sound("cheer", isOurs ? 1 : 0.6);
    if (isOurs) this.sound("coins");
    this.rumble(1);
    const { width, height, isTall, scale } = this.view;
    this.pop(scorer?.name ?? "own goal", clamp(px, 70, width - 70), isTall ? clamp(py, 90, height - 50) : py - 0.24 * scale, { colour: TEAMS[side], big: true });
    if (!this.calm) this.box.animate({ transform: ["none", "translate(5px, -4px)", "translate(-5px, 3px)", "translate(3px, 2px)", "none"] }, 260);
  }
  setTwist(name, until, isNew = false) {
    const twist = Object.hasOwn(TWISTS, name ?? "") ? { ...TWISTS[name], name } : null;
    this.pitch.twist = twist;
    this.twistEnds = until;
    this.twistTag.textContent = twist ? twist.says.replace("!", "") : "";
    if (twist && isNew) {
      this.say(twist.says, "small");
      this.sound("good", 5);
      if (name === "two" && this.room.host) this.addBall({ y: Math.random() < 0.5 ? 0.12 : 0.88 });
    } else if (!twist && this.room.host) {
      // The one that has been there longest stays.
      this.pitch.balls = this.pitch.balls.slice(0, 1);
    }
  }
  addBall(where) {
    const ball = this.pitch.addBall(where);
    this.looksOf(ball).born = this.room.time;
    return ball;
  }
  showScore(side) {
    const order = this.isTurned ? [1, 0] : [0, 1];
    order.forEach((team, i) => {
      const mark = this.marks[i];
      mark.textContent = this.score[team];
      if (team === side && !this.calm) mark.animate({ scale: [1, 1.5, 1] }, { duration: 420, easing: "ease-out" });
    });
  }
  confetti(x, y, colour) {
    if (this.calm) return;
    const colours = [colour, colour, this.ink, "#ffc93c"];
    const { width, height, scale } = this.view;
    const [toX, toY] = [width / 2 - x, height / 2 - y];
    for (let i = 0; i < 70; i += 1) {
      const fast = scale * (0.4 + 1.5 * Math.random());
      const turn = Math.atan2(toY, toX) + (Math.random() - 0.5) * 1.9;
      this.bits.push({
        x,
        y,
        vx: Math.cos(turn) * fast,
        vy: Math.sin(turn) * fast - scale * 0.3,
        turn: Math.random() * 6,
        spin: (Math.random() - 0.5) * 16,
        long: 0.9 + 0.9 * Math.random(),
        size: 5 + 6 * Math.random(),
        colour: any(colours),
      });
    }
  }

  // --- over the line ---

  // Everybody sends where their own hand is, and whoever made the room sends the bots and the balls too.
  send(time) {
    const { room, pitch } = this;
    this.sentAt = time;
    const mine = [...pitch.hands.values()].filter(({ isMine }) => isMine);
    const balls = room.host ? pitch.balls.slice(0, 4) : [];
    const view = new DataView(new ArrayBuffer(8 + mine.length * HAND_BYTES + balls.length * BALL_BYTES));
    view.setUint8(0, room.me.id);
    view.setFloat32(1, time);
    view.setUint8(5, mine.length);
    view.setUint8(6, balls.length);
    view.setUint8(7, room.host ? 1 : 0);
    let at = 8;
    for (const hand of mine) {
      view.setUint8(at, hand.id);
      view.setUint8(at + 1, hand.isDown ? 1 : 0);
      view.setUint8(at + 2, Math.round(hand.air * 255));
      view.setInt16(at + 3, Math.round(hand.x * FINE));
      view.setInt16(at + 5, Math.round(hand.y * FINE));
      at += HAND_BYTES;
    }
    for (const { x, y, vx, vy, isIn } of balls) {
      view.setUint8(at, isIn ? 1 : 0);
      [x, y, vx, vy].forEach((value, i) => view.setFloat32(at + 1 + i * 4, value));
      at += BALL_BYTES;
    }
    room.rush(view);
  }
  quick(player, view) {
    const { room, pitch } = this;
    if (view.byteLength < 8) return;
    const time = view.getFloat32(1);
    const hands = view.getUint8(5);
    const balls = view.getUint8(6);
    if (view.byteLength !== 8 + hands * HAND_BYTES + balls * BALL_BYTES || !Number.isFinite(time)) return;
    const isBoss = player.id === 1;
    // An old one came late.
    if (time < (player.heardAt ?? -1) && time > player.heardAt - 5) return;
    player.heardAt = time;
    let at = 8;
    for (let i = 0; i < hands; i += 1, at += HAND_BYTES) {
      const hand = pitch.hands.get(view.getUint8(at));
      // Nobody moves somebody else's hand.
      if (!hand || hand.isMine || (hand.id !== player.id && !(isBoss && hand.player.bot))) continue;
      const isDown = view.getUint8(at + 1) === 1;
      hand.toX = view.getInt16(at + 3) / FINE;
      hand.toY = view.getInt16(at + 5) / FINE;
      if (isDown && !hand.wasDown) {
        hand.air = Math.min(1, view.getUint8(at + 2) / 255 + 0.12);
        // It went up exactly there.
        pitch.put(hand, hand.toX, hand.toY);
        pitch.press(hand);
      } else if (!isDown) {
        pitch.lift(hand);
        hand.air = view.getUint8(at + 2) / 255;
      }
      hand.wasDown = isDown;
    }
    if (!isBoss || room.host || view.getUint8(7) !== 1) return;
    this.correct(view, at, balls, clamp(room.time - time, 0, 0.25));
  }
  // The balls are where whoever made the room says. What that changes is spread over a moment, so
  // nothing jumps.
  correct(view, at, count, behind) {
    const { pitch } = this;
    while (pitch.balls.length > count) pitch.balls.pop();
    for (let i = 0; i < count; i += 1, at += BALL_BYTES) {
      const [x, y, vx, vy] = [1, 5, 9, 13].map((to) => view.getFloat32(at + to));
      if (![x, y, vx, vy].every(Number.isFinite)) return;
      const ball = pitch.balls[i] ?? this.addBall({ x, y });
      const look = this.looksOf(ball);
      const [seenX, seenY] = [ball.x + look.offX, ball.y + look.offY];
      Object.assign(ball, { x: clamp(x, -1, 3), y: clamp(y, -1, 2), vx: clamp(vx, -5, 5), vy: clamp(vy, -5, 5), isIn: view.getUint8(at) === 1 });
      for (let left = behind; left > 0; left -= 1 / 120) pitch.roll(ball, Math.min(left, 1 / 120));
      [look.offX, look.offY] = [seenX - ball.x, seenY - ball.y];
      if (Math.hypot(look.offX, look.offY) > 0.3) look.offX = look.offY = 0;
    }
  }

  // --- drawing ---

  looksOf(ball) {
    let look = this.looks.get(ball);
    if (!look) {
      look = { roller: new Roller(), offX: 0, offY: 0, trail: [], born: -9, last: null };
      this.looks.set(ball, look);
    }
    return look;
  }
  draw(seconds) {
    if (!this.painted) return;
    const { pen, pitch, waves } = this;
    const now = this.view;
    // Everything is drawn where the paper is, also while that's still stretched.
    this.view = this.painted;
    const { width, height, scale } = this.view;
    const reach = pitch.reach * scale;
    const hands = [...pitch.hands.values()];
    for (const wave of waves) {
      wave.far += seconds * scale * 1.5;
      wave.high *= Math.exp(-2.6 * seconds);
    }
    this.waves = waves.filter(({ high }) => high > 0.03);
    this.hills.draw(
      hands.filter(({ up }) => up > 0.01).map((hand) => [...this.toPage(hand.x, hand.y), reach, hand.up]),
      this.waves.map(({ x, y, far, high }) => [x, y, far, high]),
    );

    pen.setTransform(this.sharp, 0, 0, this.sharp, 0, 0);
    pen.clearRect(0, 0, width, height);
    if (pitch.twist?.name === "wide") this.drawWide(pen);
    for (const hand of hands) this.drawHand(pen, hand, reach);
    for (const ball of pitch.balls) this.drawBall(pen, ball, seconds);
    for (const ball of [...this.looks.keys()]) if (!pitch.balls.includes(ball)) this.looks.delete(ball);
    this.drawBits(pen, seconds);
    this.view = now;
  }
  drawWide(pen) {
    const { mouth } = this.pitch;
    for (const side of [0, 1]) {
      const end = side ? LONG : 0;
      const deep = side ? DEEP : -DEEP;
      pen.beginPath();
      [[end, 0.5 - mouth], [end + deep, 0.5 - mouth], [end + deep, 0.5 + mouth], [end, 0.5 + mouth]].forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](...this.toPage(x, y)));
      pen.closePath();
      pen.globalAlpha = 0.28;
      pen.fillStyle = TEAMS[side];
      pen.fill();
      pen.globalAlpha = 1;
      pen.lineWidth = 3;
      pen.strokeStyle = TEAMS[side];
      pen.stroke();
    }
  }
  drawHand(pen, hand, reach) {
    const [x, y] = this.toPage(hand.x, hand.y);
    const { scale, width, height } = this.view;
    const colour = TEAMS[hand.side];
    const isHere = hand.player.seat !== null;
    if (hand.up > 0.02) {
      const glow = pen.createRadialGradient(x, y, 0, x, y, reach);
      glow.addColorStop(0, `${colour}66`);
      glow.addColorStop(1, `${colour}00`);
      pen.globalAlpha = Math.min(1, hand.up);
      pen.fillStyle = glow;
      pen.beginPath();
      pen.arc(x, y, reach, 0, 2 * Math.PI);
      pen.fill();
    }
    const size = Math.max(11, HAND * scale * (isHere ? 0.62 : 0.5)) * (1 + 0.5 * hand.up);
    if (isHere) {
      pen.globalAlpha = 0.45;
      pen.strokeStyle = colour;
      pen.lineWidth = 1.5;
      pen.setLineDash([5, 6]);
      pen.beginPath();
      pen.arc(x, y, reach, 0, 2 * Math.PI);
      pen.stroke();
      pen.setLineDash([]);
    }
    // The ring shows how much air is left.
    pen.globalAlpha = isHere ? 1 : 0.75;
    pen.lineWidth = isHere ? 7 : 5;
    pen.strokeStyle = this.page;
    pen.beginPath();
    pen.arc(x, y, size, 0, 2 * Math.PI);
    pen.stroke();
    pen.lineWidth = isHere ? 4 : 3;
    pen.globalAlpha *= 0.3;
    pen.strokeStyle = colour;
    pen.stroke();
    pen.globalAlpha = isHere ? 1 : 0.75;
    pen.beginPath();
    pen.arc(x, y, size, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * hand.air);
    pen.stroke();
    pen.beginPath();
    pen.arc(x, y, isHere ? 3.5 : 2.5, 0, 2 * Math.PI);
    pen.fillStyle = colour;
    pen.fill();

    pen.font = "600 11px ui-monospace, Menlo, Consolas, monospace";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    const { name } = hand.player;
    const half = pen.measureText(name).width / 2 + 4;
    const tx = clamp(x, half, width - half);
    const ty = y + size + 14 > height - 8 ? y - size - 14 : y + size + 14;
    pen.globalAlpha = isHere ? 1 : 0.85;
    pen.fillRect(tx - half, ty - 8, 2 * half, 16);
    pen.fillStyle = "#fff";
    pen.fillText(name, tx, ty + 0.5);
    pen.globalAlpha = 1;
  }
  drawBall(pen, ball, seconds) {
    const look = this.looksOf(ball);
    const { scale } = this.view;
    const calmer = Math.exp(-11 * seconds);
    look.offX *= calmer;
    look.offY *= calmer;
    const [wx, wy] = [ball.x + look.offX, ball.y + look.offY];
    const [x, y] = this.toPage(wx, wy);
    const radius = this.pitch.radius * scale;
    if (look.last && seconds) look.roller.roll((x - look.last[0]) / radius, (y - look.last[1]) / radius);
    look.last = [x, y];

    // It drops in from above.
    const age = clamp((this.room.time - look.born) / 0.42, 0, 1);
    const fall = this.calm ? 0 : (1 - age) ** 2;
    const high = this.pitch.heightAt(wx, wy) + fall * 2.4;
    const size = radius * (1 + 0.2 * Math.min(1, this.pitch.heightAt(wx, wy)) + fall * 1.6);

    if (seconds) {
      look.trail.push([x, y]);
      if (look.trail.length > TRAIL) look.trail.shift();
    }
    const fast = Math.hypot(ball.vx, ball.vy);
    if (fast > 0.8 && !this.calm) {
      pen.fillStyle = ball.by[ball.last] ? TEAMS[ball.last] : this.ink;
      look.trail.forEach(([tx, ty], i) => {
        pen.globalAlpha = (0.2 * (i + 1) * Math.min(1, fast - 0.8)) / TRAIL;
        pen.beginPath();
        pen.arc(tx, ty, radius * (0.4 + (0.55 * i) / TRAIL), 0, 2 * Math.PI);
        pen.fill();
      });
      pen.globalAlpha = 1;
    }
    pen.fillStyle = `rgba(0, 0, 0, ${0.26 / (1 + high)})`;
    pen.beginPath();
    pen.ellipse(x + radius * (0.16 + 0.3 * high), y + radius * (0.28 + 0.6 * high), size, size * 0.94, 0, 0, 2 * Math.PI);
    pen.fill();
    look.roller.draw(pen, x, y - fall * radius * 3, size);
  }
  drawBits(pen, seconds) {
    const { scale } = this.view;
    for (const bit of this.bits) {
      bit.long -= seconds;
      bit.vx *= Math.exp(-1.6 * seconds);
      bit.vy = bit.vy * Math.exp(-1.6 * seconds) + scale * 1.1 * seconds;
      bit.x += bit.vx * seconds;
      bit.y += bit.vy * seconds;
      bit.turn += bit.spin * seconds;
      pen.save();
      pen.translate(bit.x, bit.y);
      pen.rotate(bit.turn);
      pen.globalAlpha = clamp(bit.long * 2.5, 0, 1);
      pen.fillStyle = bit.colour;
      pen.fillRect(-bit.size / 2, -bit.size / 5, bit.size, bit.size / 2.5);
      pen.restore();
    }
    this.bits = this.bits.filter(({ long }) => long > 0);
  }

  // --- how it went ---

  result(best) {
    const { here } = this.room;
    const order = this.isTurned ? [1, 0] : [0, 1];
    const over = order.map((side) => this.score[side]).join(" : ");
    if (best.length < 2) return { over };
    const won = this.sideOf(best[0]);
    const ours = new Set(here.map((player) => this.sideOf(player)));
    if (ours.size !== 1) return { over, title: `${NAMES[won]} wins` };
    return { over, title: ours.has(won) ? "we win" : "they win" };
  }
  count({ points }) {
    return `${points} ${points === 1 ? "goal" : "goals"}`;
  }
}
