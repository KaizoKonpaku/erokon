// What gets asked in "which one's suss". The same seed gives everybody the same boards.
const BARS = 6;
// What can be wrong with the six bars.
const WRONG = ["lean", "gone", "full", "low", "hollow", "swap"];
const WORDS = [
  ["erokon", ["erokun", "eroken", "erakon", "erokom", "evokon"]],
  ["squash", ["sqaush", "squach", "spuash"]],
  ["bulge", ["bulgc", "buldge", "bugle"]],
  ["slap", ["slab", "slop", "slqp"]],
  ["whack", ["whakc", "whaek", "vhack"]],
  ["sling", ["slign", "sliug", "sting"]],
  ["suss", ["suus", "snss", "susz"]],
];
const GLYPHS = ["k", "e", "R", "4", "7", "F", "G", "J", "2", "a"];

export const makeBoard = (roll, kind, step) => {
  const whole = (most) => Math.floor(roll() * most);
  const pick = (list) => list[whole(list.length)];
  // Bigger the further it gets.
  const grow = (from, to, over = 9) => Math.min(to, from + Math.floor(((to - from + 1) * step) / over));
  const grid = (columns, rows = columns) => ({ columns, rows, many: columns * rows, answer: whole(columns * rows) });
  const fill = ({ many, answer }, same, odd) => Array.from({ length: many }, (_, i) => (i === answer ? odd(i) : same(i)));

  if (kind === "bars") {
    const board = grid(grow(2, 6));
    const odd = pick(WRONG);
    return { ...board, asks: "which one is suss?", tiles: fill(board, () => ({ bars: "" }), () => ({ bars: odd })) };
  }
  if (kind === "shade") {
    const board = grid(grow(3, 7));
    const hue = whole(360);
    const by = Math.max(5, 15 - step * 1.1) * (roll() < 0.5 ? -1 : 1);
    return { ...board, asks: "which one has another colour?", tiles: fill(board, () => ({ shade: [hue, 52] }), () => ({ shade: [hue, 52 + by] })) };
  }
  if (kind === "words") {
    const board = grid(grow(2, 4), grow(3, 7));
    const [word, wrong] = pick(WORDS);
    const odd = pick(wrong);
    return { ...board, asks: "which one is spelt wrong?", isFlat: true, tiles: fill(board, () => ({ text: word }), () => ({ text: odd })) };
  }
  if (kind === "sums") {
    const board = grid(grow(2, 3), grow(2, 5));
    const most = 6 + step * 2;
    const sum = (off) => {
      const [a, b] = [2 + whole(most), 2 + whole(most)];
      return roll() < 0.65 ? `${a}+${b}=${a + b + off}` : `${a + b}−${b}=${a + off}`;
    };
    const off = pick([-1, 1, 2, -2, 10].slice(0, step > 5 ? 5 : 4));
    return { ...board, asks: "which sum is lying?", isFlat: true, tiles: fill(board, () => ({ text: sum(0) }), () => ({ text: sum(off) })), long: 16 };
  }
  if (kind === "mirror") {
    const board = grid(grow(3, 6));
    const glyph = pick(GLYPHS);
    return { ...board, asks: "which one is back to front?", tiles: fill(board, () => ({ glyph }), () => ({ glyph, isMirrored: true })) };
  }
  if (kind === "spin") {
    const board = grid(grow(2, 5));
    return { ...board, asks: "which one turns the wrong way?", tiles: fill(board, () => ({ spin: 1, start: whole(360) }), () => ({ spin: -1, start: whole(360) })) };
  }
  if (kind === "beat") {
    const board = grid(grow(2, 5));
    return { ...board, asks: "which one is out of step?", tiles: fill(board, () => ({ beat: 0 }), () => ({ beat: 1 })) };
  }
  if (kind === "change") {
    const board = grid(grow(2, 4), grow(2, 3));
    const before = Array.from({ length: board.many }, () => 1 + whole(BARS - 1));
    const after = [...before];
    after[board.answer] = ((before[board.answer] + 1 + whole(3)) % BARS) + 1;
    if (after[board.answer] === before[board.answer]) after[board.answer] = before[board.answer] === BARS ? 1 : before[board.answer] + 1;
    const shown = 1.5 + board.many * 0.09;
    return { ...board, asks: "which one changes?", tiles: before.map((count) => ({ count })), after: after.map((count) => ({ count })), changesAt: shown, opens: shown + 0.3 };
  }
  if (kind === "follow") {
    const many = grow(3, 5);
    const answer = whole(many);
    const swaps = [];
    let last = -1;
    for (let i = 0; i < 4 + Math.min(6, step); i += 1) {
      let a = whole(many);
      let b = whole(many - 1);
      if (b >= a) b += 1;
      if (Math.min(a, b) * 10 + Math.max(a, b) === last) [a, b] = [b, (b + 1) % many];
      last = Math.min(a, b) * 10 + Math.max(a, b);
      swaps.push([a, b]);
    }
    const each = Math.max(0.26, 0.5 - step * 0.022);
    return { columns: many, rows: 1, many, answer, asks: "keep an eye on it", tiles: Array.from({ length: many }, (_, i) => ({ cup: i === answer })), swaps, each, hidesAt: 1, opens: 1.15 + swaps.length * each };
  }
  if (kind === "twin") {
    const size = grow(3, 5, 12) === 4 ? 5 : grow(3, 5, 12);
    const board = grid(size, step > 6 ? 5 : 3);
    if (board.many % 2 === 0) board.rows += 1;
    board.many = board.columns * board.rows;
    const kinds = [];
    while (kinds.length < (board.many + 1) / 2) {
      const bits = 1 + whole(62);
      if (!kinds.includes(bits)) kinds.push(bits);
    }
    const all = kinds.flatMap((bits, i) => (i ? [bits, bits] : [bits]));
    for (let i = all.length - 1; i > 0; i -= 1) {
      const j = whole(i + 1);
      [all[i], all[j]] = [all[j], all[i]];
    }
    return { ...board, answer: all.indexOf(kinds[0]), asks: "which one has no twin?", tiles: all.map((bits) => ({ bits })), long: 18 };
  }
  // The one with the most dots.
  const board = grid(grow(2, 3), grow(2, 3));
  const most = 6 + Math.min(9, step) + whole(3);
  const dots = (count) => {
    const spots = [];
    for (let tries = 0; spots.length < count && tries < 4000; tries += 1) {
      const [x, y] = [10 + roll() * 80, 10 + roll() * 80];
      if (spots.every(([ox, oy]) => Math.hypot(ox - x, oy - y) > (tries > 2000 ? 9 : 14))) spots.push([x, y]);
    }
    return spots;
  };
  return { ...board, asks: "which one has the most?", tiles: fill(board, () => ({ dots: dots(most - 1 - whole(3)) }), () => ({ dots: dots(most) })), long: 16 };
};

const KINDS = ["bars", "shade", "words", "mirror", "spin", "change", "sums", "follow", "beat", "twin", "dots"];

// Every kind once before any of them comes again.
export const orderFor = (roll, many) => {
  const order = [];
  while (order.length < many) {
    const kinds = [...KINDS];
    for (let i = kinds.length - 1; i > 0; i -= 1) {
      const j = Math.floor(roll() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    // Something easy to understand comes first.
    if (!order.length) kinds.sort((a, b) => (b === "bars") - (a === "bars"));
    if (order.at(-1) === kinds[0]) kinds.push(kinds.shift());
    order.push(...kinds);
  }
  return order.slice(0, many);
};
