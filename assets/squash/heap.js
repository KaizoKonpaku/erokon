// A jar full of soft blobs, without anything to look at. Two alike that touch melt into the next one
// up. The jar is 1 wide and TALL high, and 0 is its rim.
export const TALL = 1.3;
// Above this line it's too full.
export const LINE = 0.14;
export const HELD = -0.1;
export const SIZES = [0.06, 0.082, 0.108, 0.138, 0.172, 0.21, 0.252];
export const TOP = SIZES.length - 1;
// Stones don't melt. Something has to melt right next to them.
export const STONE = 9;
const STONE_SIZE = 0.058;
const WORTH = [0, 2, 5, 11, 20, 34, 60];
const GONE_WORTH = 150;
// How often the small ones come.
const LUCK = [0.34, 0.63, 0.85, 1];

const STEPS = 4;
const GRAVITY = 3.4;
const SOFT = 0.93;
const REST_S = 0.42;
const GROW_S = 0.16;
const FULL_S = 1.9;
const ROW_S = 1.15;
const PRESS_S = 1.15;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export class Heap {
  // `roll` gives the same numbers to everybody.
  constructor(roll) {
    Object.assign(this, { roll, blobs: [], time: 0, wait: 0, over: 0, row: 0, rowAt: -9, meter: 0, press: null, x: 0.5, isFull: false, count: 0 });
    this.now = this.pick();
    this.next = this.pick();
  }
  pick() {
    const luck = this.roll();
    return LUCK.findIndex((most) => luck < most);
  }
  get size() {
    return SIZES[this.now];
  }
  get canDrop() {
    return this.wait <= 0 && !this.isFull && !this.press;
  }
  get canSquash() {
    return this.meter >= 1 && !this.press && !this.isFull;
  }
  aim(x) {
    this.x = clamp(x, this.size, 1 - this.size);
  }

  add(level, x, y, more = {}) {
    const size = level === STONE ? STONE_SIZE : SIZES[level];
    const blob = { level, x, y, vx: 0, vy: 0, size, r: size, born: this.time, turn: 0, faces: [], id: (this.count += 1), ...more };
    this.blobs.push(blob);
    return blob;
  }
  drop() {
    if (!this.canDrop) return null;
    this.aim(this.x);
    const blob = this.add(this.now, this.x + (this.roll() - 0.5) * 0.002, HELD, { vy: 0.7, isFalling: true });
    this.now = this.next;
    this.next = this.pick();
    this.wait = REST_S;
    this.aim(this.x);
    return blob;
  }
  stones(many) {
    for (let i = 0; i < many; i += 1) {
      this.add(STONE, 0.1 + 0.8 * Math.random(), HELD - 0.12 * i, { vy: 0.4, turn: Math.random() * 3 });
    }
  }
  // A hand comes down on all of it.
  squash() {
    if (!this.canSquash) return false;
    this.meter = 0;
    const top = this.blobs.reduce((high, { y, r }) => Math.min(high, y - r), TALL);
    this.press = { age: 0, from: Math.min(top, TALL - 0.2), y: -0.4 };
    return true;
  }
  empty() {
    Object.assign(this, { blobs: [], over: 0, isFull: false, wait: 0.6 });
  }

  // Returns what happened: what melted, landed and got too full.
  step(seconds) {
    const seen = [];
    this.time += seconds;
    this.wait -= seconds;
    if (this.press) this.push(seconds);
    const part = seconds / STEPS;
    for (let i = 0; i < STEPS; i += 1) this.settle(part, i === STEPS - 1, seen);
    this.melt(seen);
    this.watch(seconds, seen);
    return seen;
  }
  push(seconds) {
    const { press } = this;
    press.age += seconds;
    const { age, from } = press;
    const deep = from + (TALL - from) * 0.42;
    if (age < 0.22) press.y = -0.4 + (from + 0.4) * (age / 0.22) ** 2;
    else if (age < 0.5) press.y = from + (deep - from) * Math.sin(((age - 0.22) / 0.28) * (Math.PI / 2));
    else if (age < 0.8) press.y = deep;
    else press.y = deep - (deep + 0.6) * ((age - 0.8) / (PRESS_S - 0.8)) ** 2;
    if (age > PRESS_S) this.press = null;
  }

  settle(h, isLast, seen) {
    const { blobs, press } = this;
    // Under the hand they give way more.
    const isPressed = press && press.age > 0.2 && press.age < 0.85;
    const soft = isPressed ? 0.76 : SOFT;
    for (const blob of blobs) {
      const age = this.time - blob.born;
      if (blob.isNew) blob.r = blob.size * (age < GROW_S ? 0.74 + 0.26 * (age / GROW_S) : 1);
      blob.vy += GRAVITY * h;
      blob.px = blob.x;
      blob.py = blob.y;
      blob.x += clamp(blob.vx, -3, 3) * h;
      blob.y += clamp(blob.vy, -3, 3.4) * h;
      if (isLast) blob.faces.length = 0;
    }
    for (let round = 0; round < 2; round += 1) {
      for (let i = 0; i < blobs.length; i += 1) {
        const a = blobs[i];
        for (let j = i + 1; j < blobs.length; j += 1) {
          const b = blobs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const full = a.r + b.r;
          if (Math.abs(dx) > full || Math.abs(dy) > full) continue;
          const far = Math.hypot(dx, dy) || 1e-5;
          if (far > full) continue;
          const nx = dx / far;
          const ny = dy / far;
          const close = full * soft;
          if (far < close) {
            const [wa, wb] = [1 / (a.r * a.r), 1 / (b.r * b.r)];
            const move = (Math.min(close - far, 0.02) * 0.7) / (wa + wb);
            a.x -= nx * move * wa;
            a.y -= ny * move * wa;
            b.x += nx * move * wb;
            b.y += ny * move * wb;
            // They don't slide past each other for free.
            const slip = ((b.x - b.px - (a.x - a.px)) * -ny + (b.y - b.py - (a.y - a.py)) * nx) * 0.1;
            a.x += -ny * slip * 0.5;
            a.y += nx * slip * 0.5;
            b.x -= -ny * slip * 0.5;
            b.y -= nx * slip * 0.5;
          }
          if (!isLast || round) continue;
          const face = (far * far + a.r * a.r - b.r * b.r) / (2 * far);
          a.faces.push([nx, ny, face]);
          b.faces.push([-nx, -ny, far - face]);
        }
      }
      for (const blob of blobs) {
        const { r } = blob;
        const inside = r * soft;
        const isDone = isLast && !round;
        if (blob.x < inside) blob.x = inside;
        if (blob.x > 1 - inside) blob.x = 1 - inside;
        if (blob.y > TALL - inside) {
          blob.y = TALL - inside;
          blob.x -= (blob.x - blob.px) * 0.12;
        }
        if (press && blob.y - inside < press.y) blob.y = Math.min(TALL - r * 0.5, press.y + inside);
        if (!isDone) continue;
        if (blob.x < r) blob.faces.push([-1, 0, blob.x]);
        if (blob.x > 1 - r) blob.faces.push([1, 0, 1 - blob.x]);
        if (blob.y > TALL - r) blob.faces.push([0, 1, TALL - blob.y]);
        if (press && blob.y - r < press.y) blob.faces.push([0, -1, blob.y - press.y]);
      }
    }
    for (const blob of blobs) {
      // Whatever hardly moves any more comes to rest sooner.
      const isSlow = blob.faces.length && Math.hypot(blob.x - blob.px, blob.y - blob.py) < 0.05 * h;
      const kept = isSlow ? 0.92 : Math.exp(-1.3 * h);
      const vy = ((blob.y - blob.py) / h) * kept;
      if (blob.isFalling && blob.faces.length) {
        blob.isFalling = false;
        seen.push({ kind: "land", blob, speed: Math.max(0, blob.vy) });
      }
      blob.vx = ((blob.x - blob.px) / h) * kept;
      blob.vy = vy;
      // They roll, but come to rest so what's on them can be read.
      blob.turn = (blob.turn + (blob.faces.length ? (blob.vx * h) / blob.r : 0)) * Math.exp(-1.6 * h);
    }
  }

  melt(seen) {
    const { blobs, press } = this;
    const near = press ? 1.1 : 1.01;
    for (let i = 0; i < blobs.length; i += 1) {
      const a = blobs[i];
      if (a.isGone || a.level === STONE) continue;
      for (let j = i + 1; j < blobs.length; j += 1) {
        const b = blobs[j];
        if (b.isGone || b.level !== a.level) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) > (a.r + b.r) * near) continue;
        if (this.time - a.born < 0.09 || this.time - b.born < 0.09) continue;
        a.isGone = b.isGone = true;
        this.join(a, b, seen);
        break;
      }
    }
    if (seen.some(({ kind }) => kind === "melt")) this.blobs = this.blobs.filter(({ isGone }) => !isGone);
  }
  join(a, b, seen) {
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const isTop = a.level === TOP;
    const level = isTop ? TOP : a.level + 1;
    this.row = this.time - this.rowAt < ROW_S ? this.row + 1 : 1;
    this.rowAt = this.time;
    const points = (isTop ? GONE_WORTH : WORTH[level]) * Math.min(6, this.row);
    this.meter = Math.min(1, this.meter + 0.055 + 0.018 * level);
    const reach = isTop ? 0.55 : SIZES[level] + STONE_SIZE * 1.5;
    let crushed = 0;
    for (const blob of this.blobs) {
      const far = Math.hypot(blob.x - x, blob.y - y);
      if (blob.level === STONE && far < reach + 0.02) {
        blob.isGone = true;
        crushed += 1;
      } else if (isTop && far < reach) {
        blob.vx += ((blob.x - x) / Math.max(far, 0.05)) * 1.6;
        blob.vy += ((blob.y - y) / Math.max(far, 0.05)) * 1.6;
      }
    }
    if (!isTop) this.add(level, clamp(x, SIZES[level] * SOFT, 1 - SIZES[level] * SOFT), y, { vx: (a.vx + b.vx) / 2, vy: (a.vy + b.vy) / 2 - 0.25, isNew: true });
    seen.push({ kind: "melt", x, y, level, points: points + crushed * 3, row: this.row, isTop, crushed });
  }

  // Too high for too long, and that's it.
  watch(seconds, seen) {
    if (this.isFull) return;
    const isHigh = !this.press && this.blobs.some(({ y, r, born, isFalling }) => !isFalling && this.time - born > 0.9 && y - r < LINE);
    this.over = clamp(this.over + (isHigh ? seconds / FULL_S : -seconds * 1.5), 0, 1);
    if (this.over < 1) return;
    this.isFull = true;
    seen.push({ kind: "full" });
  }

  // Where one that's dropped there would come to rest, and what it touches.
  landing(x, r) {
    let y = TALL - r;
    let on = null;
    for (const blob of this.blobs) {
      const full = (r + blob.r) * 0.97;
      const dx = Math.abs(blob.x - x);
      if (dx >= full) continue;
      const top = blob.y - Math.sqrt(full * full - dx * dx);
      if (top < y) [y, on] = [top, blob];
    }
    return { y, on };
  }
}

// --- whoever plays when nobody's there ---

// Seconds between two, how fast it aims, and how much it gets wrong.
const LEVELS = {
  easy: { pace: 1.75, fast: 0.9, miss: 2.6 },
  normal: { pace: 1.2, fast: 1.5, miss: 1.1 },
  hard: { pace: 0.78, fast: 2.6, miss: 0.25 },
};

export class Bot {
  constructor(heap, level) {
    Object.assign(this, { heap, level: LEVELS[level] ?? LEVELS.normal, wait: 0.4 + Math.random(), to: null });
  }
  // True when it wants the hand to come down.
  step(seconds) {
    const { heap, level } = this;
    if (heap.isFull) return false;
    this.wait -= seconds;
    if (this.to === null) this.to = this.look();
    const dx = this.to - heap.x;
    heap.aim(heap.x + Math.sign(dx) * Math.min(Math.abs(dx), level.fast * seconds));
    if (this.wait > 0 || !heap.canDrop || Math.abs(dx) > 0.004) return false;
    if (heap.canSquash && (this.heap.over > 0 || Math.random() < 0.35)) {
      this.wait = 1.3;
      return true;
    }
    heap.drop();
    this.to = null;
    this.wait = level.pace * (0.75 + 0.5 * Math.random());
    return false;
  }
  look() {
    const { heap, level } = this;
    const r = heap.size;
    let best = { x: 0.5, score: -Infinity };
    for (let i = 0; i <= 26; i += 1) {
      const x = r + ((1 - 2 * r) * i) / 26;
      const { y, on } = heap.landing(x, r);
      let score = y * 4 + (Math.random() - 0.5) * 2 * level.miss;
      for (const blob of heap.blobs) {
        if (blob.level !== heap.now) continue;
        if (Math.hypot(blob.x - x, blob.y - y) < (blob.r + r) * 1.05) score += 3.2;
      }
      if (on && on.level === heap.now + 1) score += 0.7;
      if (on && on.level < heap.now) score -= 0.9;
      if (score > best.score) best = { x, score };
    }
    return best.x;
  }
}
