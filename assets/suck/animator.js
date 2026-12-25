// Plays movements on a person and blends between them.
const lerpTurn = (out, at, source, from, amount) => {
  let dot = 0;
  for (let k = 0; k < 4; k += 1) dot += out[at + k] * source[from + k];
  const sign = dot < 0 ? -amount : amount;
  for (let k = 0; k < 4; k += 1) out[at + k] += source[from + k] * sign;
};

export class Animator {
  constructor(moves) {
    this.playing = [];
    this.upper = null;
    this.use(moves);
    this.pose = new Float32Array(moves.bones.length * 4);
    this.place = new Float32Array(3);
    this.extra = new Float32Array(moves.bones.length * 4);
    const arms = moves.bones.map((name) => /^(spine_0[23]|clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(name));
    this.isUpper = arms;
  }

  // The same movements for a body that changed shape.
  use(moves) {
    this.moves = moves;
    this.clips = Object.fromEntries(moves.list.map((clip) => [clip.name, { ...clip, length: clip.loop ? clip.frames / moves.fps : (clip.frames - 1) / moves.fps }]));
    for (const entry of [...this.playing, this.upper]) if (entry) { entry.clip = this.clips[entry.clip.name]; entry.time = Math.min(entry.time, entry.clip.length); }
  }

  play(name, { fade = 0.22, speed = 1, from = 0, again = false, then = null } = {}) {
    const current = this.playing.at(-1);
    if (current?.clip.name === name && !again) {
      current.speed = speed;
      return current;
    }
    const clip = this.clips[name];
    const before = current && clip.loop && current.clip.loop ? (current.time / current.clip.length) * clip.length : from;
    const entry = { clip, time: again || !clip.loop ? from : before, weight: current ? 0 : 1, fade, speed, then, done: false };
    this.playing.push(entry);
    if (this.playing.length > 4) this.playing.shift();
    return entry;
  }

  get now() {
    return this.playing.at(-1)?.clip.name;
  }

  over(name, { fade = 0.15, speed = 1, hold = false } = {}) {
    if (!name) {
      if (this.upper) this.upper.leaving = true;
      return;
    }
    if (this.upper?.clip.name === name && !this.upper.leaving && this.upper.clip.loop) return;
    this.upper = { clip: this.clips[name], time: 0, weight: this.upper?.weight ?? 0, fade, speed, hold, leaving: false };
  }

  add(clip, time, amount, only) {
    const { fps, q, p, bones } = this.moves;
    const spot = Math.max(0, time * fps);
    const first = Math.floor(spot);
    const part = spot - first;
    const frame = (n) => clip.at + (clip.loop ? n % clip.frames : Math.min(n, clip.frames - 1));
    const a = frame(first), b = frame(first + 1), size = bones.length * 4;
    for (let i = 0; i < bones.length; i += 1) {
      if (only && !only[i]) continue;
      lerpTurn(this.pose, i * 4, q, a * size + i * 4, (amount * (1 - part)) / 32767);
      lerpTurn(this.pose, i * 4, q, b * size + i * 4, (amount * part) / 32767);
    }
    if (!only) for (let k = 0; k < 3; k += 1) this.place[k] += (p[a * 3 + k] * (1 - part) + p[b * 3 + k] * part) * amount;
  }

  update(delta) {
    const last = this.playing.at(-1);
    for (const entry of this.playing) {
      entry.time += delta * entry.speed;
      if (entry.clip.loop) entry.time = ((entry.time % entry.clip.length) + entry.clip.length) % entry.clip.length;
      else if (entry.time >= entry.clip.length) {
        entry.time = entry.clip.length;
        if (!entry.done && entry === last) {
          entry.done = true;
          entry.then?.();
        }
      }
    }
    const top = this.playing.at(-1);
    top.weight = Math.min(1, top.weight + delta / Math.max(0.001, top.fade));
    if (top.weight === 1) this.playing.splice(0, this.playing.length - 1);

    this.pose.fill(0);
    this.place.fill(0);
    let left = 1;
    for (let i = this.playing.length - 1; i >= 0; i -= 1) {
      const entry = this.playing[i];
      const eased = i === 0 ? 1 : entry.weight * entry.weight * (3 - 2 * entry.weight);
      const amount = left * eased;
      if (amount > 0.0005) this.add(entry.clip, entry.time, amount);
      left -= amount;
    }

    const { upper } = this;
    if (upper) {
      upper.time += delta * upper.speed;
      if (upper.clip.loop) upper.time %= upper.clip.length;
      else if (upper.time >= upper.clip.length - upper.fade && !upper.hold) upper.leaving = true;
      upper.weight = Math.max(0, Math.min(1, upper.weight + (upper.leaving ? -delta : delta) / upper.fade));
      if (upper.leaving && upper.weight === 0) this.upper = null;
      else {
        for (let i = 0; i < this.isUpper.length; i += 1) if (this.isUpper[i]) for (let k = 0; k < 4; k += 1) this.pose[i * 4 + k] *= 1 - upper.weight;
        this.add(upper.clip, Math.min(upper.time, upper.clip.length), upper.weight, this.isUpper);
      }
    }
    for (let i = 0; i < this.pose.length; i += 4) {
      const size = Math.hypot(this.pose[i], this.pose[i + 1], this.pose[i + 2], this.pose[i + 3]) || 1;
      for (let k = 0; k < 4; k += 1) this.pose[i + k] /= size;
    }
  }
}
