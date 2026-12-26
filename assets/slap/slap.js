import { setUpBoard } from "../board.js";
import { rumble } from "../controls.js";
import { bots, level, people, setUpPlay } from "../play/play.js";
import { isQuiet, reducedMotion } from "../site.js";
import { clap, wakeSound } from "./clap.js";
import { Jelly } from "./jelly.js";

const find = (selector) => document.querySelector(selector);
const canvas = find(".board canvas");
const effects = find(".effects");

const WORDS = ["slap", "whap", "smack", "thwack", "splat", "pow"];
const FULL_SWING_MS = 900;
const SHORTEST_SWING_MS = 170;

// The hand comes from the right. For the left, the whole thing is mirrored.
const WAITING = { transform: "translateX(45%) rotate(8deg)", opacity: 0 };
const RAISED = { transform: "translateX(80%) rotate(24deg) scaleX(0.9)", opacity: 1, offset: 0.16 };
const PULLED_BACK = { transform: "translateX(125%) rotate(44deg) scaleX(0.72)", opacity: 1 };
const LANDED = { transform: "translateX(0) rotate(-6deg)", opacity: 1 };
const PRESSED_IN = { transform: "translateX(-5%) rotate(-10deg) scale(1.06, 0.97)", opacity: 1, offset: 0.3 };
const GONE = { transform: "translateX(-60%) rotate(-38deg)", opacity: 0 };

let jelly = null;
let frame = 0;
let slaps = 0;
// 1 when the next hand comes from the right, -1 from the left.
let side = 1;
// The hand that is pulled back, waiting for the press to end.
let raised = null;

const add = (kind) => {
  const copy = find(`#${kind}-template`).content.firstElementChild.cloneNode(true);
  effects.append(copy);
  return copy;
};

const place = (element, { x, y, radius }) => {
  element.style.left = `${x}px`;
  element.style.top = `${y}px`;
  element.style.setProperty("--radius", `${radius}px`);
};

const showLines = (spot) => {
  const lines = add("lines");
  // Behind the hand, so they burst out from under it.
  effects.prepend(lines);
  place(lines, spot);
  lines
    .animate(
      [
        { transform: "scale(0.55)", opacity: 1 },
        { transform: "scale(1.15)", opacity: 1, offset: 0.5 },
        { transform: "scale(1.35)", opacity: 0 },
      ],
      { duration: 380, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    )
    .finished.then(() => lines.remove());
};

const showWord = (spot) => {
  const word = add("word");
  word.textContent = `${WORDS[slaps % WORDS.length]}!`;
  place(word, spot);

  // Above the spot, or below it near the top, and never past the sides.
  const half = word.offsetWidth / 2 + 12;
  const above = spot.y - spot.radius * 1.5;
  word.style.left = `${Math.min(effects.clientWidth - half, Math.max(half, spot.x))}px`;
  word.style.top = `${above > word.offsetHeight / 2 + 12 ? above : spot.y + spot.radius * 1.25}px`;

  const tilt = `translate(-50%, -50%) rotate(${(slaps % 2 ? 1 : -1) * (4 + Math.random() * 6)}deg)`;
  const still = { transform: `${tilt} scale(1)`, opacity: 1 };
  const steps = reducedMotion.matches
    ? [still, still]
    : [
        { transform: `${tilt} scale(0.3)`, opacity: 1 },
        { transform: `${tilt} scale(1.18)`, opacity: 1, offset: 0.12 },
        { ...still, offset: 0.24 },
        { ...still, offset: 0.8 },
        { transform: `${tilt} scale(0.96)`, opacity: 0 },
      ];
  word.animate(steps, 900).finished.then(() => word.remove());
};

// The whole picture gets knocked, like something hung on a wall.
const knock = (push, strength) => {
  const lean = (amount) =>
    `translateX(${push * strength * amount}%) rotate(${push * strength * amount}deg)`;
  canvas.animate(
    [
      { transform: "none" },
      { transform: lean(1.1), offset: 0.12 },
      { transform: lean(-0.55), offset: 0.36 },
      { transform: lean(0.22), offset: 0.64 },
      { transform: "none" },
    ],
    { duration: 560, easing: "ease-out" },
  );
};

const tick = (now) => {
  frame = jelly.draw(now) ? requestAnimationFrame(tick) : 0;
};

// The paper gets slapped without a sound, unless somebody is there to do it.
const isLoud = (alone) => !isQuiet() && !alone;

const press = () => {
  if (raised) return;
  const { alone } = board;
  if (isLoud(alone)) wakeSound();
  const hand = add("hand");
  hand.style.setProperty("--side", side);
  place(hand, board.onScreen());
  const still = reducedMotion.matches;
  const pull = hand.firstElementChild.animate(
    still ? [LANDED, LANDED] : [WAITING, RAISED, PULLED_BACK],
    { duration: FULL_SWING_MS, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "both" },
  );
  raised = { hand, pull, push: -side, since: performance.now(), force: board.force, alone };
  side = -side;
};

const release = async () => {
  if (!raised) return;
  const { hand, pull, push, since, force, alone } = raised;
  raised = null;
  // Touch screens count the end of a press, not its start.
  if (isLoud(alone)) wakeSound();

  const held = Math.min(1, (performance.now() - since) / FULL_SWING_MS);
  const strength = (0.65 + 0.85 * held) * Math.min(1.3, Math.max(0.5, force));
  const spot = board.onScreen();
  const hit = { x: board.x, y: board.y, radius: board.radius, push, strength };
  const arm = hand.firstElementChild;
  const calm = reducedMotion.matches;

  if (!calm) {
    pull.pause();
    pull.currentTime = Math.max(pull.currentTime, SHORTEST_SWING_MS);
    await arm.animate(LANDED, {
      duration: 110,
      easing: "cubic-bezier(0.6, 0, 1, 0.7)",
      fill: "forwards",
    }).finished;
    // A new picture may have come in while the hand was on its way.
    if (!hand.isConnected) return;
  }

  if (isLoud(alone)) clap(strength);
  showWord(spot);
  slaps += 1;
  if (board.open) {
    rumble(strength);
    find("[data-foot]").textContent = slaps === 1 ? "1 slap" : `${slaps} slaps`;
  }

  if (!calm) {
    showLines(spot);
    knock(push, strength);
    jelly.hit(hit);
    frame ||= requestAnimationFrame(tick);
  }
  await arm.animate(calm ? [LANDED, LANDED] : [LANDED, PRESSED_IN, GONE], {
    duration: 420,
    easing: "ease-in",
    fill: "forwards",
  }).finished;
  hand.remove();
};

const board = setUpBoard({
  start: () => (jelly = new Jelly(canvas)),
  show: (picture) => {
    effects.replaceChildren();
    raised = null;
    slaps = 0;
    jelly.load(picture);
  },
  press,
  release,
  move: () => {
    if (!raised) return;
    place(raised.hand, board.onScreen());
    // The hardest moment counts, since a pen always eases off at the end.
    raised.force = Math.max(raised.force, board.force);
  },
});

const PACE = { key: "pace", label: "speed", options: { slow: "slow", normal: "normal", fast: "fast" }, first: "normal" };

setUpPlay({
  game: "slap",
  ways: {
    pile: {
      label: "the pile",
      about: "Cards land on a pile, faster and faster. Slap it when two in a row are the same, or when there’s a hand on the card. The quickest hand takes them all.",
      share: "Everybody sees the same cards at the same time, and the quickest hand takes the pile.",
      hint: (count, { usesTouch }) =>
        count > 1 && usesTouch ? "Tap your own side to slap." : count > 1 ? "Everybody has a key. It’s next to your name." : usesTouch ? "Tap anywhere to slap." : "Click, or press any key, to slap.",
      fields: [
        people(4),
        bots([0, 1, 2, 3, 5], 3),
        level,
        PACE,
        { key: "rule", label: "slap", options: { pairs: "the same twice", sevens: "and what makes 7" }, first: "pairs" },
      ],
      cast: 5,
      song: "sneaky",
      load: () => import("./pile.js"),
    },
    flies: {
      label: "flies",
      about: "They’re all over my paper. Slap as many as you can before the time is up. The gold ones are worth ten, the fat ones take three slaps, and leave the wasps alone.",
      share: "Everybody sees the same flies in the same places, and the quickest hand gets them.",
      hint: (count, { usesTouch }) =>
        count > 1 ? (usesTouch ? "Everybody has their own half." : "WASD and space on one side, arrows and enter on the other.") : "Don’t slap the wasps, the ones with stripes and a thin waist.",
      fields: [people(2), bots([0, 1, 2, 3, 5], 2), level, { key: "long", label: "time", options: { 45: "45 s", 60: "60 s", 90: "90 s" }, first: "60" }],
      isAlone: true,
      cast: 3,
      song: "bouncy",
      load: () => import("./flies.js"),
    },
  },
  toy: Object.assign(board, {
    name: "picture",
    about: "Pick a picture. Press anywhere on it and a big cartoon hand slaps that spot. Hold before you let go and it hits harder. Your picture never leaves this device.",
  }),
});
