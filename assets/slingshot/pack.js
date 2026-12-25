// Squeezes how someone looks right now into a few bytes, twenty times a second.
export const FOOT = 0, LOADED = 1, FLYING = 2, LIMP = 3;
// Every movement both sides know, always in this order.
export const CLIPS = ["idle", "walk", "jog", "sprint", "jump", "crouch_idle", "crouch", "swim", "swim_idle", "roll", "cartwheel", "sideflip", "backflip", "jump_land", "wave", "dance", "laugh", "idle_talking", "jacks", "robot", "breakdance", "handstand", "kick", "punch_cross", "death01", "push", "macarena", "chicken", "twist", "charleston", "russian", "lambada", "mickey", "windmill", "bow", "zombie", "drunk", "moonwalk", "walk_formal", "sitting_idle", "lie", "sleep", "eat", "beg", "howl", "scratch", "shake", "stretch", "pounce", "wiggle", "spin", "bounce", "prance", "hit_chest", "hit_head", "spell_idle", "pistol_idle", "punch_jab", "sitting_enter"];
const M = 160, HEAD = 6, TURN = 32767 / Math.PI, Q = 32767;
const small = (n, most) => Math.max(-most, Math.min(most, Math.round(n)));

// one: { id, state, time, at, yaw, clip, rate, upper, lean, pace, using, aim: { x, y, back }, home, turn, limbs: [quaternions] }
export const pack = (one) => {
  const { state, at, limbs = [] } = one, view = new DataView(new ArrayBuffer(HEAD + 6 + (state === LIMP ? limbs.length * 6 + 1 : state === FLYING ? 8 : 12)));
  view.setUint8(0, one.id);
  view.setUint8(1, state | (one.using ? 8 : 0) | (one.ground === false ? 16 : 0) | (one.busy ? 32 : 0));
  view.setUint32(2, Math.max(0, Math.round(one.time)) >>> 0);
  [at.x, at.y, at.z].forEach((n, i) => view.setInt16(HEAD + i * 2, small(n * M, 32767)));
  let i = HEAD + 6;
  const turn = ({ x, y, z, w }) => { const s = w < 0 ? -1 : 1; for (const n of [x, y, z]) { view.setInt16(i, small(n * s * Q, Q)); i += 2; } };
  if (state === LIMP) { view.setUint8(i, limbs.length); i += 1; for (const limb of limbs) turn(limb); }
  else if (state === FLYING) { turn(one.turn); }
  else {
    const { aim = { x: 0, y: 0, back: 0 } } = one;
    view.setInt16(i, small(Math.atan2(Math.sin(one.yaw), Math.cos(one.yaw)) * TURN, 32767));
    view.setUint8(i + 2, Math.max(0, CLIPS.indexOf(one.clip)));
    view.setInt8(i + 3, small((one.rate ?? 1) * 32, 127));
    view.setUint8(i + 4, CLIPS.indexOf(one.upper) + 1);
    view.setUint8(i + 5, Math.min(255, Math.round((one.pace ?? 0) * 12)));
    view.setInt8(i + 6, small(aim.x * 127, 127));
    view.setInt8(i + 7, small(aim.y * 63, 127));
    view.setUint8(i + 8, Math.round(Math.max(0, Math.min(1, aim.back)) * 255));
    view.setUint8(i + 9, one.home ?? 0);
  }
  return view.buffer;
};

export const unpack = (buffer) => {
  const view = new DataView(buffer), flags = view.getUint8(1), state = flags & 7, long = view.byteLength;
  const one = { id: view.getUint8(0), state, using: Boolean(flags & 8), ground: !(flags & 16), busy: Boolean(flags & 32), time: view.getUint32(2), at: [0, 2, 4].map((n) => view.getInt16(HEAD + n) / M) };
  let i = HEAD + 6;
  const turn = () => { const [x, y, z] = [0, 2, 4].map((n) => view.getInt16(i + n) / Q); i += 6; const w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z)), size = Math.hypot(x, y, z, w) || 1; return [x / size, y / size, z / size, w / size]; };
  if (state === LIMP) { const count = view.getUint8(i); i += 1; if (long < i + count * 6) return null; one.limbs = Array.from({ length: count }, turn); }
  else if (state === FLYING) one.turn = turn();
  else if (state <= LOADED) Object.assign(one, { yaw: view.getInt16(i) / TURN, clip: CLIPS[view.getUint8(i + 2)] ?? "idle", rate: view.getInt8(i + 3) / 32, upper: CLIPS[view.getUint8(i + 4) - 1] ?? null, pace: view.getUint8(i + 5) / 12, aim: { x: view.getInt8(i + 6) / 127, y: view.getInt8(i + 7) / 63, back: view.getUint8(i + 8) / 255 }, home: view.getUint8(i + 9) });
  else return null;
  return one;
};
