// Gets around every page with arrow keys, a TV remote or a game controller, and from one game to
// the next. The games with a picture hand over `aim`, so a controller can also move over the
// picture and press on it.
const root = document.documentElement;
const FOCUSABLE = "a[href], button:enabled, input:enabled, canvas[tabindex]";
const ARROWS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

// Where things sit on a standard controller.
const BOTTOM = 0;
const RIGHT = 1;
const LEFT = 2;
const SHOULDERS = [4, 5];
const TRIGGERS = [6, 7];
const START = 9;
const PAD = { up: 12, down: 13, left: 14, right: 15 };

const DEAD_ZONE = 0.18;
const AIM_SPEED = 0.75;
const SIZE_SPEED = 22;
const FIRST_REPEAT_MS = 380;
const NEXT_REPEAT_MS = 140;

const SWIPE_PX = 56;

// Everything on this page that can be aimed at. Whatever is being played is what counts.
const aims = [];
const aimedAt = () => aims.find((aim) => aim.isOn());
let back = () => document.querySelector(".bar__home")?.click();
// The game before or after this one, but not in the middle of playing.
let turn = (step) => {
  if (atStart()) document.querySelector(`.pager a[data-turn="${step}"]`)?.click();
};
const atStart = () => Boolean(document.querySelector("[data-intro]:not([hidden])"));

// `back` is what the controller's back button does on this page, and `turn` the shoulder buttons.
// With several controllers, `aim` also hears which one it is.
export const setControls = (given) => {
  if (given.aim) aims.unshift(given.aim);
  back = given.back ?? back;
  turn = given.turn ?? turn;
};

// --- moving between buttons ---

export const focusOn = (element) => {
  // Show where the focus is, even if the mouse was used last.
  root.dataset.steering = "";
  element?.focus({ focusVisible: true });
};
addEventListener("pointerdown", () => delete root.dataset.steering, { capture: true });

const reachable = () => {
  const area = document.querySelector("dialog[open]") ?? document.body;
  return [...area.querySelectorAll(FOCUSABLE)].filter(
    (element) => element.tabIndex >= 0 && element.getClientRects().length && !element.closest("[inert]"),
  );
};

const isMain = (element) => element.matches(".button--main, .greeting__go");
const first = (options) =>
  options.find(isMain) ?? options.find((element) => element.closest(".stage")) ?? options[0];

// Text without buttons in it, or below the last one, can still be read.
const isFar = (element, body, down) => {
  if (!body.contains(element)) return false;
  const box = element.getBoundingClientRect();
  const view = body.getBoundingClientRect();
  return (down ? box.top - view.bottom : view.top - box.bottom) > view.height * 0.4;
};
const scroll = (element, down) => {
  const left = down ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
  if (left < 3) return false;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollBy({ top: (down ? 0.6 : -0.6) * element.clientHeight, behavior: calm ? "auto" : "smooth" });
  return true;
};

// Up or down into a row, it's the button that matters most there, or the one that's on already.
const inRow = (element, from, options) => {
  const row = element.closest(".buttons, .chips");
  if (!row || row.contains(from)) return element;
  const known = options.filter((option) => row.contains(option));
  return known.find((option) => option.matches('.button--main, .chips > [aria-pressed="true"]')) ?? element;
};

// Goes to the closest thing in that direction, and strongly prefers staying in line.
export const go = (direction) => {
  let options = reachable().filter((element) => element !== document.activeElement);
  const active = document.activeElement;
  if (!active || active === document.body) {
    focusOn(first(options));
    return;
  }

  // The bars are above and below everything, so left and right don't go into them or out of them.
  const sideways = direction === "left" || direction === "right";
  const inBar = (element) => Boolean(element.closest(".bar"));
  if (sideways) options = options.filter((element) => inBar(element) === inBar(active));

  const from = active.getBoundingClientRect();
  const forwards = direction === "right" || direction === "down";
  const [start, end, crossStart, crossEnd] = sideways
    ? ["left", "right", "top", "bottom"]
    : ["top", "bottom", "left", "right"];
  const middle = (box, a, b) => (box[a] + box[b]) / 2;

  const closest = (elements) => {
    let best = null;
    let bestScore = Infinity;
    for (const element of elements) {
      const box = element.getBoundingClientRect();
      const ahead = (middle(box, start, end) - middle(from, start, end)) * (forwards ? 1 : -1);
      if (ahead < 4) continue;
      const gap = Math.max(0, forwards ? box[start] - from[end] : from[start] - box[end]);
      const aside = Math.max(0, box[crossStart] - from[crossEnd], from[crossStart] - box[crossEnd]);
      const drift = Math.abs(middle(box, crossStart, crossEnd) - middle(from, crossStart, crossEnd));
      const score = gap + 3 * aside + 0.1 * drift + 0.1 * ahead;
      if (score < bestScore) [best, bestScore] = [element, score];
    }
    return best;
  };
  // A panel can be longer than the screen, so everything in it comes before what's around it.
  const panel = active.closest(".panel");
  const body = panel?.querySelector(".panel__body") ?? panel;
  const inside = panel && closest(options.filter((element) => panel.contains(element)));
  if (panel && !sideways && (!inside || isFar(inside, body, forwards)) && scroll(body, forwards)) return;
  const best = inside ?? closest(options);
  if (best) focusOn(sideways ? best : inRow(best, active, options));
};

// Whoever gets here with a remote, a controller or the arrow keys can go on right away, or on to
// the next game with the same button.
const STEERED = "steered";
addEventListener("pagehide", () => {
  const { dataset } = document.activeElement ?? {};
  try {
    sessionStorage.setItem(STEERED, "steering" in root.dataset ? (dataset?.turn ?? "yes") : "");
  } catch {
    // Then they start at the first button.
  }
});
export const steered = () => {
  try {
    return sessionStorage.getItem(STEERED) ?? "";
  } catch {
    return "";
  }
};
export const startHere = () => {
  if (!steered() || document.querySelector("dialog[open], .home")) return;
  const options = reachable();
  focusOn(options.find((element) => element.dataset.turn === steered()) ?? first(options));
};

const isSlider = (element) => element?.matches?.('input[type="range"]');

addEventListener("keydown", (event) => {
  const step = { PageUp: -1, PageDown: 1 }[event.key];
  if (!step || event.defaultPrevented || aimedAt() || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  turn(step);
});

// On a touch screen, a swipe does the same on the page a game starts with.
let swipe = null;
addEventListener("pointerdown", (event) => {
  const isFinger = event.pointerType === "touch" && event.isPrimary;
  swipe = isFinger && atStart() && !event.target.closest("input, .bar") ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
});
addEventListener("pointermove", (event) => {
  if (swipe?.id !== event.pointerId) return;
  const x = event.clientX - swipe.x;
  const y = event.clientY - swipe.y;
  if (Math.abs(x) < SWIPE_PX) return;
  swipe = null;
  if (Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
});

addEventListener("keydown", (event) => {
  const direction = ARROWS[event.key];
  if (!direction || event.defaultPrevented || aimedAt()) return;
  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  // Left and right still move the cursor in a text field, and a slider.
  const sideways = direction === "left" || direction === "right";
  if (sideways && document.activeElement?.matches("input")) return;
  event.preventDefault();
  go(direction);
});

// --- game controllers ---

// What each controller was doing a moment ago.
const before = new Map();
// The controllers that are pressing, and on what.
const pressing = new Map();
let lastPad = null;
let frame = 0;
let last = 0;

const pastDeadZone = (value = 0) => {
  const size = Math.abs(value);
  return size < DEAD_ZONE ? 0 : (Math.sign(value) * (size - DEAD_ZONE)) / (1 - DEAD_ZONE);
};

const letGo = (index) => {
  const press = pressing.get(index);
  if (!press) return;
  pressing.delete(index);
  press.aim.release(press.place);
};

const directionOf = ({ x, y }) => {
  const strongest = Math.abs(x) > Math.abs(y) ? x : y;
  if (Math.abs(strongest) <= 0.5) return null;
  if (strongest === x) return x > 0 ? "right" : "left";
  return y > 0 ? "down" : "up";
};

const aimWith = (aim, pad, place, now, seconds) => {
  const { x, y, hit, held, trigger, was } = now;
  if (x || y) {
    // Gentle near the middle, so small corrections are easy.
    const speed = AIM_SPEED * Math.min(1, Math.hypot(x, y)) * seconds;
    aim.move(x * speed, y * speed, place);
  }
  if (trigger > 0.15 && was.trigger <= 0.15 && !pressing.has(pad.index)) {
    pressing.set(pad.index, { aim, place });
    aim.press(trigger, place);
  } else if (pressing.has(pad.index)) {
    if (trigger < 0.08) letGo(pad.index);
    else aim.push(trigger, place);
  }
  const size = held(SHOULDERS[1]) - held(SHOULDERS[0]);
  if (size) aim.resize(size * SIZE_SPEED * seconds);
  if (hit(LEFT)) {
    if (aim.second) aim.second(place);
    else document.querySelector("[data-undo]:enabled")?.click();
  }
  if (hit(START)) aim.menu?.();
  if (hit(RIGHT)) {
    letGo(pad.index);
    aim.leave(place);
  }
};

const steerWith = (pad, now, time) => {
  const { hit, was } = now;
  const direction = directionOf(now);
  now.direction = direction;
  now.repeatAt = was.repeatAt;
  now.sliding = was.sliding;
  if (now.sliding && direction !== was.direction) {
    now.sliding.dispatchEvent(new Event("change", { bubbles: true }));
    now.sliding = null;
  }
  if (direction && (direction !== was.direction || time >= was.repeatAt)) {
    now.repeatAt = time + (direction === was.direction ? NEXT_REPEAT_MS : FIRST_REPEAT_MS);
    const slider = document.activeElement;
    if (isSlider(slider) && (direction === "left" || direction === "right")) {
      // One step at a time, and faster while it's held.
      const step = direction === was.direction ? Math.max(1, Math.round((slider.max - slider.min) / 40)) : 1;
      slider.value = Number(slider.value) + (direction === "right" ? step : -step);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      now.sliding = slider;
    } else {
      go(direction);
    }
  }

  if (hit(BOTTOM)) {
    const active = document.activeElement;
    if (active?.matches("a, button")) active.click();
    else if (!active?.matches("input")) focusOn(first(reachable()));
  } else if (hit(START)) {
    reachable().find(isMain)?.click();
  } else if (hit(RIGHT)) {
    back();
  } else if (hit(SHOULDERS[0])) {
    turn?.(-1);
  } else if (hit(SHOULDERS[1])) {
    turn?.(1);
  }
};

const read = (pad, place, time, seconds) => {
  const was = before.get(pad.index) ?? { buttons: pad.buttons.map(() => true), trigger: 1, repeatAt: 0 };
  const buttons = pad.buttons.map(({ pressed, value }) => pressed || value > 0.5);
  const held = (i) => Number(buttons[i] ?? false);
  const now = {
    was,
    buttons,
    held,
    hit: (i) => buttons[i] && !was.buttons[i],
    trigger: Math.max(held(BOTTOM), ...TRIGGERS.map((i) => pad.buttons[i]?.value ?? 0)),
    x: Math.max(-1, Math.min(1, pastDeadZone(pad.axes[0]) + held(PAD.right) - held(PAD.left))),
    y: Math.max(-1, Math.min(1, pastDeadZone(pad.axes[1]) + held(PAD.down) - held(PAD.up))),
  };

  if (now.x || now.y || buttons.some(Boolean)) {
    lastPad = pad.index;
    for (const aim of aims) aim.usedPad();
  }
  const aim = aimedAt();
  now.aiming = Boolean(aim);
  if (aim) {
    aimWith(aim, pad, place, now, seconds);
  } else {
    letGo(pad.index);
    if (was.aiming) {
      // The press that opened a menu shouldn't choose something in it as well.
      now.direction = directionOf(now);
      now.repeatAt = Infinity;
    } else {
      steerWith(pad, now, time);
    }
  }
  delete now.was;
  before.set(pad.index, now);
};

const tick = (time) => {
  const pads = [...navigator.getGamepads()].filter((pad) => pad?.connected);
  for (const index of before.keys()) {
    if (pads.some((pad) => pad.index === index)) continue;
    // Unplugged, maybe in the middle of a press.
    before.delete(index);
    letGo(index);
  }
  const seconds = Math.min(50, time - last) / 1000;
  last = time;
  pads.forEach((pad, place) => read(pad, place, time, seconds));
  frame = pads.length ? requestAnimationFrame(tick) : 0;
};

const startReading = () => {
  if (frame || !navigator.getGamepads) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
};
addEventListener("gamepadconnected", startReading);
// Moving to another page, the controller may be there already.
startReading();

// Shakes the controller, if that's what is being played with.
export const rumble = (strength) => {
  if (lastPad === null) return;
  navigator
    .getGamepads()
    [lastPad]?.vibrationActuator?.playEffect?.("dual-rumble", {
      duration: 90 + 90 * strength,
      strongMagnitude: Math.min(1, 0.65 * strength),
      weakMagnitude: Math.min(1, 0.4 * strength),
    })
    ?.catch(() => {});
};
addEventListener("pointerdown", () => (lastPad = null), { capture: true });
