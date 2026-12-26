// Paper football without anything to look at: where the balls and the hands are and what they do to
// each other. The pitch is 1 high and LONG long, and side 0 has its goal at the left end.
export const LONG = 1.6;
export const BALL = 0.05;
export const REACH = 0.24;
export const MOUTH = 0.17;
export const DEEP = 0.1;
// Hands can go a bit past the lines, or nobody would get the ball out of a corner.
const OUTSIDE = 0.07;
const POST = 0.013;
const PUSH = 14;
// While the paper still goes up it kicks more than it does afterwards.
const KICK = 1.9;
const RISE = 9;
const SINK = 7;
const HOLD_S = 1.5;
const REST_S = 1.3;
const TAP = 0.12;
const FRICTION = 0.5;
const BOUNCE = 0.78;
const FASTEST = 2.9;
const STEP_S = 1 / 120;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// What can change for a while. `mouth`, `reach` and `ball` are times as large as they usually are.
export const TWISTS = {
  two: { says: "two balls!" },
  wide: { says: "wide goals!", mouth: 1.75 },
  hands: { says: "big hands!", reach: 1.5 },
  big: { says: "big ball!", ball: 1.8 },
  small: { says: "tiny ball!", ball: 0.62 },
  ice: { says: "it’s icy!", friction: 0.08, bounce: 0.95 },
};

export class Pitch {
  constructor() {
    this.hands = new Map();
    this.balls = [];
    this.twist = null;
    this.rest = 0;
  }
  get radius() {
    return BALL * (this.twist?.ball ?? 1);
  }
  get mouth() {
    return MOUTH * (this.twist?.mouth ?? 1);
  }
  get reach() {
    return REACH * (this.twist?.reach ?? 1);
  }

  addHand(id, side, place = 0.5) {
    const hand = { id, side, x: side ? LONG - 0.34 : 0.34, y: place, isDown: false, up: 0, air: 1, strong: 1 };
    this.hands.set(id, hand);
    return hand;
  }
  addBall({ x = LONG / 2, y = 0.5, vx = 0, vy = 0 } = {}) {
    const ball = { x, y, vx, vy, by: [0, 0], last: 0, isIn: false };
    this.balls.push(ball);
    return ball;
  }
  put(hand, x, y) {
    hand.x = clamp(x, -OUTSIDE, LONG + OUTSIDE);
    hand.y = clamp(y, -OUTSIDE, 1 + OUTSIDE);
  }
  press(hand) {
    if (hand.isDown || hand.air < TAP) return false;
    hand.isDown = true;
    // Somebody who rested pushes harder.
    hand.strong = 0.55 + 0.45 * hand.air;
    hand.air -= TAP;
    return true;
  }
  lift(hand) {
    hand.isDown = false;
  }

  // Returns what happened: goals, and balls that hit something.
  step(seconds) {
    const seen = [];
    this.rest = Math.min(0.1, this.rest + seconds);
    while (this.rest >= STEP_S) {
      this.rest -= STEP_S;
      for (const hand of this.hands.values()) this.breathe(hand, STEP_S);
      for (const ball of this.balls) this.roll(ball, STEP_S, seen);
    }
    return seen;
  }
  breathe(hand, seconds) {
    if (hand.isDown) {
      hand.air = Math.max(0, hand.air - seconds / HOLD_S);
      if (!hand.air) hand.isDown = false;
    } else {
      hand.air = Math.min(1, hand.air + seconds / REST_S);
    }
    const before = hand.up;
    hand.up = hand.isDown ? Math.min(hand.strong, hand.up + RISE * seconds) : Math.max(0, hand.up - SINK * seconds);
    hand.rises = hand.up > before;
  }
  // How high the paper is there.
  heightAt(x, y) {
    let high = 0;
    for (const hand of this.hands.values()) {
      const part = Math.hypot(x - hand.x, y - hand.y) / this.reach;
      if (part < 1) high += hand.up * (1 - part * part) ** 2;
    }
    return Math.min(1.2, high);
  }

  roll(ball, seconds, seen = []) {
    const { reach, radius, twist } = this;
    for (const hand of this.hands.values()) {
      if (hand.up < 0.02) continue;
      const dx = ball.x - hand.x;
      const dy = ball.y - hand.y;
      const far = Math.max(1e-4, Math.hypot(dx, dy));
      if (far >= reach) continue;
      const part = far / reach;
      const push = PUSH * hand.up * part * (1 - part * part) * (hand.rises ? KICK : 1) * seconds;
      ball.vx += (dx / far) * push;
      ball.vy += (dy / far) * push;
      ball.by[hand.side] = hand.id;
      ball.last = hand.side;
      if (hand.rises) seen.push({ kind: "kick", ball, hand, push });
    }
    const kept = Math.exp(-(twist?.friction ?? FRICTION) * seconds);
    const fast = Math.hypot(ball.vx, ball.vy);
    const most = Math.min(1, FASTEST / Math.max(fast, 1e-6)) * kept;
    ball.vx *= most;
    ball.vy *= most;
    ball.x += ball.vx * seconds;
    ball.y += ball.vy * seconds;
    this.bump(ball, radius, seen);
  }
  // Walls, posts and nets.
  bump(ball, radius, seen) {
    const bounce = this.twist?.bounce ?? BOUNCE;
    const { mouth } = this;
    const hit = (kind, speed) => speed > 0.12 && seen.push({ kind, ball, speed });
    const isOut = ball.x < 0 || ball.x > LONG;
    if (isOut) {
      // In the net, where it soon lies still.
      const end = ball.x < 0 ? -DEEP + radius * 0.6 : LONG + DEEP - radius * 0.6;
      if (ball.x < 0 ? ball.x < end : ball.x > end) {
        ball.x = end;
        ball.vx *= -0.2;
        ball.vy *= 0.5;
      }
      const side = mouth - radius * 0.7;
      if (Math.abs(ball.y - 0.5) > side) {
        ball.y = 0.5 + Math.sign(ball.y - 0.5) * side;
        ball.vy *= -0.2;
      }
      if (!ball.isIn && (ball.x < -radius * 0.4 || ball.x > LONG + radius * 0.4)) {
        ball.isIn = true;
        seen.push({ kind: "goal", ball, side: ball.x < 0 ? 1 : 0 });
      }
      return;
    }
    if (ball.y < radius || ball.y > 1 - radius) {
      hit("wall", Math.abs(ball.vy));
      ball.vy = Math.abs(ball.vy) * bounce * (ball.y < 0.5 ? 1 : -1);
      ball.y = clamp(ball.y, radius, 1 - radius);
    }
    if (Math.abs(ball.y - 0.5) > mouth) {
      if (ball.x < radius || ball.x > LONG - radius) {
        hit("wall", Math.abs(ball.vx));
        ball.vx = Math.abs(ball.vx) * bounce * (ball.x < LONG / 2 ? 1 : -1);
        ball.x = clamp(ball.x, radius, LONG - radius);
      }
      return;
    }
    // Between the posts there's only the posts to hit.
    if (ball.x > radius && ball.x < LONG - radius) return;
    for (const y of [0.5 - mouth, 0.5 + mouth]) {
      const x = ball.x < LONG / 2 ? 0 : LONG;
      const dx = ball.x - x;
      const dy = ball.y - y;
      const far = Math.max(1e-4, Math.hypot(dx, dy));
      if (far > radius + POST) continue;
      const [nx, ny] = [dx / far, dy / far];
      const into = ball.vx * nx + ball.vy * ny;
      ball.x = x + nx * (radius + POST);
      ball.y = y + ny * (radius + POST);
      if (into >= 0) continue;
      hit("post", -into);
      ball.vx -= (1 + bounce) * into * nx;
      ball.vy -= (1 + bounce) * into * ny;
    }
  }
}

// --- whoever plays when nobody's there ---

// How quickly the hand moves, how long it takes to look again, how far off it aims, how sure it
// wants to be, how long it rests in between and how long it leaves the ball alone after a kick-off.
const LEVELS = {
  easy: { speed: 0.62, look: 0.34, miss: 0.6, sure: 0.35, rest: 0.75, polite: 2 },
  normal: { speed: 1.05, look: 0.18, miss: 0.32, sure: 0.55, rest: 0.4, polite: 1.3 },
  hard: { speed: 1.75, look: 0.08, miss: 0.12, sure: 0.72, rest: 0.2, polite: 0.5 },
};
const BEHIND = 0.1;

export class Bot {
  constructor(hand, level) {
    Object.assign(this, { hand, level: LEVELS[level] ?? LEVELS.normal, wait: Math.random() * 0.3, rest: 0, long: 0, stuck: 0, skew: 0, polite: 0, to: { x: hand.x, y: hand.y } });
  }
  // Somebody else may have the first touch.
  kickOff(more = 0) {
    this.polite = this.level.polite + more;
  }
  step(pitch, seconds, isKeeper) {
    const { hand, level } = this;
    const { side } = hand;
    const home = side ? LONG : 0;
    const out = side ? -1 : 1;
    this.wait -= seconds;
    this.rest -= seconds;
    this.polite -= seconds;
    const balls = pitch.balls.filter(({ isIn }) => !isIn);
    if (!balls.length) {
      if (hand.isDown) pitch.lift(hand);
      this.go(pitch, home + out * 0.36, 0.5, seconds * 0.6);
      return;
    }
    if (this.wait <= 0 || !balls.includes(this.ball)) {
      this.wait = level.look * (0.7 + 0.6 * Math.random());
      const near = (ball) => Math.hypot(ball.x - hand.x, ball.y - hand.y) + (isKeeper ? 1.5 * Math.abs(ball.x - home) : 0);
      this.ball = [...balls].sort((a, b) => near(a) - near(b))[0];
      this.look(pitch, isKeeper);
    }
    this.go(pitch, this.to.x, this.to.y, seconds);

    const { ball } = this;
    // Two of them can push against each other forever, so one tries it from somewhere else.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0.5) this.polite = 0;
    this.stuck = speed < 0.1 && this.polite <= 0 ? this.stuck + seconds : 0;
    if (this.stuck > 0.8) {
      this.stuck = Math.random() * 0.4;
      this.skew = (Math.random() < 0.5 ? -1 : 1) * (0.7 + 0.8 * Math.random());
      if (hand.isDown) pitch.lift(hand);
      this.rest = 0.1 + 0.5 * Math.random();
    }
    const dx = ball.x - hand.x;
    const dy = ball.y - hand.y;
    const far = Math.hypot(dx, dy);
    const { reach } = pitch;
    if (hand.isDown) {
      this.long -= seconds;
      if (this.long > 0 && far < reach) return;
      pitch.lift(hand);
      this.rest = level.rest * (0.6 + 0.8 * Math.random());
      this.skew = (Math.random() - 0.5) * 2 * level.miss;
      return;
    }
    if (this.rest > 0 || this.polite > 0 || far > reach * 0.72 || far < 0.02) return;
    const [gx, gy] = this.aim(ball);
    const good = (dx * gx + dy * gy) / far;
    // It's about to go in, so anywhere else will do.
    const isClose = Math.abs(ball.x - home) < 0.42 && ball.vx * out < -0.25;
    if (good > level.sure || (isClose && (dx * out) / far > 0.25)) {
      if (pitch.press(hand)) this.long = 0.16 + 0.16 * Math.random();
    }
  }
  // Which way the ball should go from where it is: at their goal, and a bit off.
  aim({ x, y }) {
    const { side } = this.hand;
    const turn = Math.atan2(0.5 - y, (side ? -0.05 : LONG + 0.05) - x) + this.skew;
    return [Math.cos(turn), Math.sin(turn)];
  }
  look(pitch, isKeeper) {
    const { hand, ball, level } = this;
    const home = hand.side ? LONG : 0;
    const out = hand.side ? -1 : 1;
    // Whoever keeps the goal stays there while the ball is far away.
    if (isKeeper && Math.abs(ball.x - home) > LONG * 0.52) {
      this.to = { x: home + out * 0.16, y: 0.5 + (ball.y - 0.5) * 0.4 };
      return;
    }
    const far = Math.hypot(ball.x - hand.x, ball.y - hand.y);
    // Somebody else of the team is closer, so this one waits a bit further back.
    const team = [...pitch.hands.values()].filter((other) => other.side === hand.side && other !== hand);
    const first = team.find((other) => Math.hypot(ball.x - other.x, ball.y - other.y) < far - 0.04);
    if (first && !isKeeper) {
      const half = first.y > ball.y ? -1 : 1;
      this.to = { x: clamp(ball.x - out * 0.34, 0.1, LONG - 0.1), y: clamp(ball.y + half * 0.24, 0.12, 0.88) };
      return;
    }
    const ahead = Math.min(0.55, (far / level.speed) * 0.7);
    const spot = {
      x: clamp(ball.x + ball.vx * ahead, 0.02, LONG - 0.02),
      y: clamp(ball.y + ball.vy * ahead, 0.02, 0.98),
    };
    const [gx, gy] = this.aim(spot);
    this.to = { x: spot.x - gx * BEHIND, y: spot.y - gy * BEHIND };
  }
  go(pitch, x, y, seconds) {
    const { hand, level } = this;
    const dx = x - hand.x;
    const dy = y - hand.y;
    const far = Math.hypot(dx, dy);
    if (far < 1e-4) return;
    // Slower while it pushes, and it doesn't stop dead.
    const most = level.speed * (hand.isDown ? 0.45 : 1) * seconds;
    const part = Math.min(1, most / far, seconds * 14);
    pitch.put(hand, hand.x + dx * part, hand.y + dy * part);
  }
}

// In a team with more than one bot, the last of them stays at the back.
export const keepers = (hands) => {
  const back = new Set();
  for (const side of [0, 1]) {
    const team = [...hands].filter((hand) => hand.side === side);
    const bot = team.filter(({ bot }) => bot).at(-1);
    if (bot && team.length > 1) back.add(bot);
  }
  return back;
};
