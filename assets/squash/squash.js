import { bots, level, people, setUpPlay } from "../play/play.js";
import { setUpPress } from "../press.js";
import { bendUnder } from "./skin.js";

const hard = document.querySelector("[data-hard]");
const ring = document.querySelector(".ring");
const afterButtons = [...document.querySelectorAll("[data-after]")];
let after = "back";

for (const button of afterButtons) {
  button.addEventListener("click", () => {
    after = button.dataset.after;
    for (const other of afterButtons) other.setAttribute("aria-pressed", String(other === button));
  });
}

// Skin goes along with a hand at first, then less and less, and never further than `most`.
const giveWay = (x, y, most) => {
  const far = Math.hypot(x, y);
  const part = far ? (most * (1 - Math.exp(-far / most))) / far : 1;
  return { x: x * part, y: y * part };
};

// Where a thumb and four fingers hold on, seen from the middle of the hand.
const HAND = [
  [-0.84, 0.2],
  [0.3, -0.8],
  [0.68, -0.48],
  [0.85, -0.04],
  [0.7, 0.42],
];

for (const [across, down] of HAND) {
  const tip = document.createElement("i");
  tip.style.cssText = `--across: ${across}; --down: ${down}`;
  ring.append(tip);
}

// One press is a whole hand that closes a bit. Dragging takes the skin along.
const hand = ({ startX, startY, x, y, radius }, along, held) => {
  const grip = hard.value / 100;
  const pull = giveWay(x - startX, y - startY, radius * (0.1 + grip));
  const closed = 0.75 * grip * along;
  ring.style.setProperty("--closed", held ? closed : 0);
  return bendUnder(
    HAND.map(([across, down]) => {
      const fromX = startX + across * radius;
      const fromY = startY + down * radius;
      return {
        fromX,
        fromY,
        x: fromX + pull.x * along - closed * across * radius,
        y: fromY + pull.y * along - closed * down * radius,
        size: 0.36 * radius,
        reach: 1.9 * radius,
        deep: 0.1 * radius * along,
      };
    }),
    0.3 * radius,
  );
};

// Two fingers or more hold on to the spots they're on.
const fingers = ({ pinch }, along) => {
  const grip = hard.value / 100;
  const middle = (across, down) => ({
    x: pinch.reduce((sum, finger) => sum + finger[across], 0) / pinch.length,
    y: pinch.reduce((sum, finger) => sum + finger[down], 0) / pinch.length,
  });
  const start = middle("startX", "startY");
  const now = middle("x", "y");
  const size = Math.max(
    0.03,
    pinch.reduce((sum, { startX, startY }) => sum + Math.hypot(startX - start.x, startY - start.y), 0) / pinch.length,
  );
  const pull = giveWay(now.x - start.x, now.y - start.y, size * (0.2 + 1.5 * grip));
  return bendUnder(
    pinch.map(({ startX, startY, x, y }) => {
      const closer = giveWay(x - now.x - (startX - start.x), y - now.y - (startY - start.y), size * (0.05 + 0.95 * grip));
      return {
        fromX: startX,
        fromY: startY,
        x: startX + (pull.x + closer.x) * along,
        y: startY + (pull.y + closer.y) * along,
        size: 0.55 * size,
        reach: 2.6 * size,
        deep: 0.08 * size * along,
      };
    }),
    0.3 * size,
  );
};

const board = setUpPress({
  game: "squash",
  reachMs: 140,
  springy: 0.55,
  shape: (grip, ...rest) => (grip.pinch ? fingers : hand)(grip, ...rest),
  stays: () => after === "stay",
  pinch: true,
  tugs: 0.07,
});

setUpPlay({
  game: "squash",
  ways: {
    jar: {
      label: "the jar",
      about: "Drop them into the jar. Two alike melt into the next one up, and the last one is an erokon. When it gets too full, a big hand squashes all of it.",
      share: "Everybody has a jar of their own and gets the same blobs. Big ones throw stones into somebody else’s.",
      hint: (count, { usesTouch }) =>
        usesTouch
          ? "Drag to aim, and let go to drop."
          : count > 1
            ? "A and D and space on the left, arrows and enter on the right."
            : "Click to drop. Hold it down for the hand, once the button is full.",
      fields: [
        people(2),
        bots([0, 1, 2, 3, 5], 3),
        level,
        { key: "ends", label: "until", options: { full: "it’s full", 1: "1 min", 2: "2 min", 4: "4 min" }, first: "2" },
        { key: "stones", label: "stones", options: { on: "on", off: "off" }, first: "on" },
      ],
      isAlone: true,
      cast: 3,
      song: "lazy",
      load: () => import("./jar.js"),
    },
  },
  toy: Object.assign(board, {
    name: "picture",
    about: "Pick a picture and squeeze any part of it, like with your hand. Press and drag, or use all your fingers on a touch screen. Your picture never leaves this device.",
  }),
});
