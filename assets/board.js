// Shared by the games where you bring a picture and press on it. Takes the picture
// in, shows it, and keeps track of where the next press will land. Until there is one, a sheet of
// paper shows what happens.
// Positions run from 0 to 1 along the picture's longest side.
import { focusOn, go, setControls } from "./controls.js";
import { drawPaper } from "./paper.js";
import { cantOpen, onPictures, readPicture } from "./pictures.js";
import { holdStill, reducedMotion, rollIn } from "./site.js";

const find = (selector) => document.querySelector(selector);

const KEYS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};
const DIRECTIONS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const SMALLER = new Set(["BracketLeft", "Minus", "NumpadSubtract"]);
const BIGGER = new Set(["BracketRight", "Equal", "NumpadAdd"]);
// How far one tap of an arrow key goes, and how far a held one goes in a second.
const NUDGE = 0.02;
const GLIDE = 0.6;
const GLIDE_AFTER_MS = 180;
// How much scrolling changes the size by one. One notch of a mouse wheel is about 100.
const SCROLL_PER_SIZE = 50;
const MOST_FINGERS = 5;

const PAPER = { name: "paper.png", type: "image/png" };
// Where the paper gets pressed when nobody does it, as parts of its width and height. The logo
// stands in the corner that's missing.
const SPOTS = [
  [0.36, 0.36],
  [0.7, 0.3],
  [0.5, 0.6],
  [0.26, 0.7],
];
// How long it waits after somebody pressed on it themselves.
const REST_MS = 1500;

// `start` makes the thing that draws the picture. It runs once, on the first picture.
// With `pinch`, a second finger turns the press into one between all the fingers.
// `tugs` is how far the paper gets pulled when nobody is there to do it.
export const setUpBoard = ({ start, show, press, release, move = () => {}, pinch = false, tugs = 0 }) => {
  const canvas = find(".board canvas");
  const ring = find(".ring");
  const size = find("[data-size]");
  const hint = find(".tools__hint").textContent;
  const input = find("#picture");
  // Where each finger is and where it started, for pinching.
  const fingers = new Map();
  // The mouse, pen or finger that is pressing. The latest one wins.
  let holder = null;
  let showedPadHint = false;
  let painter = null;

  const board = {
    open: false,
    // Whether there's only the paper so far. It always springs back.
    demo: false,
    // Whether it's being pressed without anybody there.
    alone: false,
    // Where the fingers started and where they are now, while there are two or more.
    pinch: null,
    // How hard the press is. Pens and triggers can tell, everything else counts as 1.
    force: 1,
    x: 0.5,
    y: 0.5,
    width: 1,
    height: 1,
    get radius() {
      return Number(size.value) / 100;
    },
    // The same spot in pixels, measured inside the box around the picture.
    onScreen() {
      const scale = canvas.clientWidth / board.width;
      return {
        x: canvas.offsetLeft + board.x * scale,
        y: canvas.offsetTop + board.y * scale,
        radius: board.radius * scale,
      };
    },
    // The message line lives on the opening page, the hint takes over once a picture is up.
    say(text) {
      find(board.open ? ".tools__hint" : "[data-message]").textContent = text;
    },
  };

  const placeRing = () => {
    const { x, y, radius } = board.onScreen();
    ring.style.width = `${2 * radius}px`;
    ring.style.height = ring.style.width;
    ring.style.transform = `translate(${x - radius}px, ${y - radius}px)`;
    move();
  };

  const showRing = (shown) => ring.classList.toggle("is-shown", shown);

  const moveTo = (x, y) => {
    board.x = Math.min(board.width, Math.max(0, x));
    board.y = Math.min(board.height, Math.max(0, y));
    placeRing();
  };

  const placeOf = (event) => {
    const box = canvas.parentElement.getBoundingClientRect();
    const scale = canvas.clientWidth / board.width;
    return {
      x: (event.clientX - box.left - canvas.offsetLeft) / scale,
      y: (event.clientY - box.top - canvas.offsetTop) / scale,
    };
  };

  const follow = (event) => {
    const { x, y } = placeOf(event);
    moveTo(x, y);
  };

  const getReady = () => {
    try {
      painter ??= start(canvas);
      return true;
    } catch {
      board.say("This browser can’t run this one. Try a different browser.");
      return false;
    }
  };

  const put = (picture, file) => {
    const longest = Math.max(picture.width, picture.height);
    board.width = picture.width / longest;
    board.height = picture.height / longest;
    canvas.style.setProperty("--ratio", picture.width / picture.height);
    show(picture, file);
    find(".board").dataset.live = "";
  };

  const open = (picture, file) => {
    const isFirst = !board.open;
    if (board.demo) release();
    board.demo = board.alone = false;
    board.open = true;
    find("[data-intro]").hidden = true;
    find("[data-another]").hidden = false;
    find("[data-foot]").textContent = "stays on this device";
    find(".tools").hidden = false;
    find(".board").removeAttribute("aria-hidden");
    canvas.tabIndex = 0;
    showRing(false);
    put(picture ?? layPaper(), file);
    if (!reducedMotion.matches) canvas.animate({ opacity: [0, 1] }, { duration: 420, easing: "ease-out" });
    if (isFirst) rollIn(find(".tools"), "top");
    board.say(hint);
    moveTo(board.width / 2, board.height / 2);
    canvas.focus({ preventScroll: true });
  };

  const take = async ([file]) => {
    // Dropped while something else is going on.
    if (!board.open && find("[data-intro]").hidden) return;
    if (!getReady()) return;
    let picture;
    try {
      picture = await readPicture(file, painter.longestSide);
    } catch {
      board.say(cantOpen(file.name));
      return;
    }
    board.arrive?.();
    open(picture, file);
  };

  holdStill(canvas, () => painter?.draw(performance.now()));

  // --- without a picture ---

  // As much paper as there's room for: next to the text, or everywhere once the text is gone.
  const layPaper = () => {
    const box = find(".board");
    const { paddingLeft, paddingTop } = getComputedStyle(box);
    const room = board.open ? find(".stage") : box;
    const width = room.clientWidth - 2 * parseFloat(paddingLeft);
    const height = room.clientHeight - 2 * parseFloat(paddingTop);
    return drawPaper(Math.max(1, width), Math.max(1, height), painter.longestSide);
  };
  const showPaper = () => {
    const x = board.x / board.width;
    const y = board.y / board.height;
    if (board.alone) release();
    board.alone = false;
    put(layPaper(), PAPER);
    moveTo(x * board.width, y * board.height);
  };

  // Whoever is there goes first.
  let isOver = false;
  let touchedAt = -Infinity;
  const isTaken = () => isOver || holder !== null || performance.now() - touchedAt < REST_MS;
  const takeOver = () => {
    touchedAt = performance.now();
    if (!board.alone) return;
    release();
    board.alone = false;
    showRing(false);
  };

  const seconds = (count) => new Promise((done) => setTimeout(done, count * 1000));
  const nextFrame = () => new Promise(requestAnimationFrame);
  // The ring goes over to a spot in its own time. Says whether it got there.
  const glideTo = async (x, y, time) => {
    const from = { x: board.x, y: board.y };
    const startedAt = performance.now();
    for (let t = 0; t < 1; ) {
      const now = await nextFrame();
      if (!board.demo || isTaken()) return false;
      t = Math.min(1, Math.max(0, (now - startedAt) / (time * 1000)));
      const part = t * t * (3 - 2 * t);
      moveTo(from.x + (x - from.x) * part, from.y + (y - from.y) * part);
    }
    return true;
  };
  // Counts every time it wakes up, so there's never more than one of these.
  let turn = 0;
  const showOff = async (mine) => {
    for (let i = 0; board.demo && mine === turn; ) {
      if (isTaken()) {
        await seconds(0.3);
        continue;
      }
      const [across, down] = SPOTS[i % SPOTS.length];
      const x = across * board.width;
      const y = down * board.height;
      i += 1;
      showRing(true);
      if (!(await glideTo(x, y, 0.8))) continue;
      board.alone = true;
      board.force = 1;
      press();
      if (!(await glideTo(x + (across < 0.5 ? tugs : -tugs), y + 0.4 * tugs, 0.9))) continue;
      release();
      board.alone = false;
      showRing(false);
      await seconds(1.5);
    }
  };
  board.wake = async () => {
    const mine = (turn += 1);
    find(".board").hidden = false;
    await window.inPlace;
    if (board.open || mine !== turn || !getReady()) return;
    board.demo = true;
    showPaper();
    if (reducedMotion.matches) return;
    await seconds(0.6);
    showOff(mine);
  };
  // There's something else to look at.
  board.sleep = () => {
    turn += 1;
    if (board.alone) release();
    board.demo = board.alone = false;
    find(".board").hidden = true;
  };
  // Back to the page it started with.
  board.leave = () => {
    release();
    board.open = false;
    find(".tools").hidden = true;
    find("[data-intro]").hidden = false;
    find("[data-another]").hidden = true;
    find("[data-foot]").textContent = "made by kon";
    find(".board").setAttribute("aria-hidden", "true");
    canvas.tabIndex = -1;
    showRing(false);
    board.wake();
    find("[data-choose]:not([data-another])").focus({ preventScroll: true });
  };
  find("[data-leave]").addEventListener("click", board.leave);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => board.demo && showPaper());
  find("[data-paper]").addEventListener("click", () => getReady() && open(null, PAPER));

  const measureForce = ({ pointerType, pressure }) => {
    // A pen that can't feel pressure always says 0.5.
    board.force = pointerType === "pen" ? 0.4 + 1.2 * pressure : 1;
  };

  const endPinch = () => {
    if (!board.pinch) return;
    release();
    board.pinch = null;
    holder = null;
  };

  canvas.addEventListener("pointerdown", (event) => {
    // Other buttons, the eraser end and the side button of a pen do nothing.
    if (event.button !== 0) return;
    if (board.demo) takeOver();
    if (!fingers.size) endPinch();
    if (event.pointerType === "touch") {
      const { x, y } = placeOf(event);
      fingers.set(event.pointerId, { startX: x, startY: y, x, y });
    }
    if (pinch && fingers.size > MOST_FINGERS) return;

    canvas.setPointerCapture(event.pointerId);
    measureForce(event);
    if (pinch && fingers.size > 1) {
      if (!board.pinch) {
        for (const finger of fingers.values()) Object.assign(finger, { startX: finger.x, startY: finger.y });
        press();
        showRing(false);
      }
      board.pinch = [...fingers.values()];
      return;
    }
    if (holder !== null) release();
    holder = event.pointerId;
    follow(event);
    showRing(true);
    press();
  });
  canvas.addEventListener("pointerenter", ({ pointerType }) => {
    isOver = pointerType !== "touch";
    if (board.demo) takeOver();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (fingers.has(event.pointerId)) Object.assign(fingers.get(event.pointerId), placeOf(event));
    if (board.pinch) return;
    // Only a mouse or a pen can move over the picture without pressing.
    const isHolding = event.pointerId === holder;
    if (!isHolding && (holder !== null || event.pointerType === "touch")) return;
    if (isHolding) measureForce(event);
    follow(event);
    showRing(true);
  });
  for (const ending of ["pointerup", "pointercancel"]) {
    canvas.addEventListener(ending, (event) => {
      const wasFinger = fingers.delete(event.pointerId);
      touchedAt = performance.now();
      if (board.pinch && wasFinger) {
        endPinch();
        return;
      }
      if (event.pointerId !== holder) return;
      holder = null;
      release();
      if (wasFinger) showRing(false);
    });
  }
  canvas.addEventListener("pointerleave", () => {
    isOver = false;
    touchedAt = performance.now();
    showRing(false);
  });
  // Pressing on the paper doesn't take the keyboard away from the buttons.
  canvas.addEventListener("mousedown", (event) => board.demo && event.preventDefault());
  // A long press would otherwise open the browser's picture menu.
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  // Sizes are whole numbers, so keep what's left over for the next bit of scrolling.
  let leftOver = 0;
  const resize = (by) => {
    leftOver += by;
    const whole = Math.trunc(leftOver);
    leftOver -= whole;
    if (!whole) return;
    size.value = Number(size.value) + whole;
    placeRing();
    showRing(true);
  };

  // Pinching on a trackpad. It only says how far, not where the fingers are or when they lift.
  let spread = 1;
  let spreadEnds = 0;
  const pinchBy = (factor) => {
    if (!pinch) {
      resize((factor - 1) * Number(size.value));
      return;
    }
    if (holder !== null || fingers.size) return;
    const { x, y, radius } = board;
    if (!board.pinch) {
      spread = 1;
      board.force = 1;
      press();
    }
    spread = Math.min(2.5, Math.max(0.3, spread * factor));
    board.pinch = [-radius, radius].map((side) => ({ startX: x + side, startY: y, x: x + side * spread, y }));
    clearTimeout(spreadEnds);
    spreadEnds = setTimeout(endPinch, 350);
  };

  canvas.addEventListener(
    "wheel",
    (event) => {
      if (!board.open) return;
      event.preventDefault();
      // Scrolling is measured in pixels, lines or pages. Holding shift turns it sideways.
      const unit = [1, 33, 300][event.deltaMode];
      const distance = (event.deltaY || event.deltaX) * unit;
      // Browsers report a trackpad pinch as scrolling with ctrl held.
      if (event.ctrlKey) pinchBy(Math.exp(-Math.max(-25, Math.min(25, distance)) / 100));
      else resize(-distance / SCROLL_PER_SIZE);
    },
    { passive: false },
  );

  // Safari has its own events for a trackpad pinch. On iPhones they come with every touch too.
  let lastScale = 1;
  canvas.addEventListener("gesturestart", (event) => {
    event.preventDefault();
    lastScale = 1;
  });
  canvas.addEventListener("gesturechange", (event) => {
    event.preventDefault();
    if (fingers.size || !board.open) return;
    pinchBy(event.scale / lastScale);
    lastScale = event.scale;
  });
  canvas.addEventListener("gestureend", (event) => {
    event.preventDefault();
    if (!fingers.size) endPinch();
  });

  // --- keyboard ---

  const isAiming = () =>
    board.open && (document.activeElement === canvas || document.activeElement === document.body);

  const heldKeys = new Set();
  let glideFrame = 0;
  const glide = (startedAt) => {
    let last = startedAt;
    const step = (now) => {
      if (!heldKeys.size) {
        glideFrame = 0;
        return;
      }
      const seconds = Math.min(50, now - last) / 1000;
      last = now;
      if (now - startedAt > GLIDE_AFTER_MS) {
        let x = 0;
        let y = 0;
        for (const key of heldKeys) {
          x += KEYS[key][0];
          y += KEYS[key][1];
        }
        moveTo(board.x + x * GLIDE * seconds, board.y + y * GLIDE * seconds);
      }
      glideFrame = requestAnimationFrame(step);
    };
    glideFrame = requestAnimationFrame(step);
  };

  // Keys that press: space, and enter for remotes that only have an OK button.
  const isPressKey = ({ key }) => key === " " || key === "Enter";
  let keyIsDown = false;

  const dropKeys = () => {
    heldKeys.clear();
    if (keyIsDown) release();
    keyIsDown = false;
  };

  addEventListener("keydown", (event) => {
    // Macs don't say when a key is let go while cmd is down.
    if (event.metaKey) heldKeys.clear();
    if (event.defaultPrevented || !isAiming()) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const way = KEYS[event.code];
    if (way) {
      const atEdge =
        (way[0] < 0 && board.x <= 0) ||
        (way[0] > 0 && board.x >= board.width) ||
        (way[1] < 0 && board.y <= 0) ||
        (way[1] > 0 && board.y >= board.height);
      if (!event.repeat && atEdge && !keyIsDown && DIRECTIONS[event.code]) {
        // A remote has no tab key, so another press at the edge leaves the picture.
        go(DIRECTIONS[event.code]);
      } else if (!event.repeat) {
        heldKeys.add(event.code);
        moveTo(board.x + way[0] * NUDGE, board.y + way[1] * NUDGE);
        if (!glideFrame) glide(performance.now());
      }
    } else if (isPressKey(event)) {
      if (!event.repeat && !keyIsDown) {
        keyIsDown = true;
        board.force = 1;
        press();
      }
    } else if (SMALLER.has(event.code)) {
      resize(-1);
    } else if (BIGGER.has(event.code)) {
      resize(1);
    } else {
      return;
    }
    event.preventDefault();
    if (isAiming()) showRing(true);
  });
  addEventListener("keyup", (event) => {
    heldKeys.delete(event.code);
    if (!isPressKey(event) || !keyIsDown) return;
    keyIsDown = false;
    release();
  });

  canvas.addEventListener("focus", () => {
    if (canvas.matches(":focus-visible")) showRing(true);
  });
  canvas.addEventListener("blur", () => {
    dropKeys();
    showRing(false);
  });
  // Switching to another window hides the end of a press from this one.
  addEventListener("blur", () => {
    dropKeys();
    endPinch();
    holder = null;
    fingers.clear();
    release();
  });

  // --- game controllers ---

  setControls({
    aim: {
      isOn: isAiming,
      move(x, y) {
        moveTo(board.x + x, board.y + y);
        showRing(true);
      },
      press(force) {
        board.force = force;
        press();
        showRing(true);
      },
      push(force) {
        board.force = force;
      },
      release,
      resize,
      leave: () => focusOn(find(".tools button:enabled, .bar--end button:not([hidden])")),
      usedPad() {
        if (board.open && !showedPadHint) {
          showedPadHint = true;
          board.say("Stick aims, bottom button presses.");
        }
      },
    },
    back() {
      if (board.open) focusOn(canvas);
      else find(".bar__home").click();
    },
  });

  // Show the new size in the middle of the picture while the slider moves.
  size.addEventListener("input", () => {
    moveTo(board.width / 2, board.height / 2);
    showRing(true);
  });
  size.addEventListener("change", () => showRing(false));
  // The window or the tools above can change how big the picture is shown.
  new ResizeObserver(() => board.open && placeRing()).observe(canvas);
  let relaying = 0;
  new ResizeObserver(() => {
    clearTimeout(relaying);
    relaying = setTimeout(() => board.demo && showPaper(), 150);
  }).observe(find(".board"));

  for (const button of document.querySelectorAll("[data-choose]")) {
    button.addEventListener("click", () => {
      // Browsers don't open the file window for a game controller.
      if (navigator.userActivation?.isActive === false) {
        board.say("Use a mouse, keyboard or touch screen to pick the picture.");
        return;
      }
      input.click();
    });
  }
  onPictures(input, find(".stage"), take);
  return board;
};
