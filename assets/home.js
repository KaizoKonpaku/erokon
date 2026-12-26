import { focusOn, setControls, steered } from "./controls.js";
import { greet, reducedMotion } from "./site.js";

const PER_PAGE = 4;
const SWIPE_PX = 48;
const SLOW_PX_PER_MS = 0.3;
const REST_MS = 80;

const frame = document.querySelector(".frame");
const stage = document.querySelector(".stage");
const greeting = document.querySelector(".greeting");
const hovers = matchMedia("(hover: hover) and (pointer: fine)");
// These browsers glide from one page to the next by themselves.
const glides = "onpagereveal" in window && CSS.supports("view-transition-name: a");
let openCell = null;
let shutting = false;
let resting = 0;

// --- opening a game ---

const close = () => {
  clearTimeout(resting);
  if (!openCell) return;
  openCell.classList.remove("is-open");
  openCell.querySelector(".detail").hidden = true;
  openCell.querySelector(".cell__title a").setAttribute("aria-expanded", "false");
  delete stage.dataset.open;
  openCell = null;
};

// A big game already starts loading while you read about it.
const warmed = new Set();
const warmUp = async (cell) => {
  if (!cell.dataset.warm || navigator.connection?.saveData) return;
  for (const file of cell.dataset.warm.split(" ").filter((name) => !warmed.has(name))) {
    warmed.add(file);
    fetch(file, { priority: "low" }).then((response) => response.arrayBuffer()).catch(() => warmed.delete(file));
  }
};

const open = (cell) => {
  if (openCell === cell || cell.inert || greeting.open) return;
  close();
  warmUp(cell);
  openCell = cell;
  cell.classList.add("is-open");
  cell.querySelector(".detail").hidden = false;
  cell.querySelector(".cell__title a").setAttribute("aria-expanded", "true");
  stage.dataset.open = cell.dataset.slot;
};

// --- pages ---

const cells = [...stage.querySelectorAll(".cell")];
const pages = Math.ceil(cells.length / PER_PAGE);
let page = 0;
let sliding = [];

const wrap = (number) => (number + pages) % pages;
const cellsOn = (number) => cells.slice(wrap(number) * PER_PAGE, (wrap(number) + 1) * PER_PAGE);

const show = (number) => {
  page = wrap(number);
  const here = cellsOn(page);
  for (const cell of cells) cell.inert = !here.includes(cell);
  document.querySelector("[data-count]").textContent = `${page + 1}/${pages}`;
};

const settle = () => {
  for (const animation of sliding) animation.cancel();
  sliding = [];
  for (const cell of cells) {
    cell.hidden = cell.inert;
    cell.firstElementChild.style.translate = "";
  }
};

// Every name slides inside its own corner, so the lines and the mark stay where they are.
// A side is -1 for left of the corner, 0 for in it and 1 for right of it.
const at = (side, x = 0) => `calc(${100 * side}% + ${x}px)`;

const slide = (names, from, to, wait) =>
  names.map((cell, i) => {
    cell.hidden = false;
    return cell.firstElementChild.animate(
      { translate: [from, to] },
      { duration: 560, delay: wait * i, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" },
    );
  });

// Goes one page on or back. A finger may have pulled the names `x` pixels along already, and if
// that wasn't far enough they go back to where they were.
const turn = (step, x = 0, far = true) => {
  if (greeting.open) return;
  close();
  settle();
  const old = cellsOn(page);
  const next = cellsOn(page + step);
  if (far) {
    show(page + step);
    sessionStorage.setItem("page", page);
    const names = next.map((cell) => cell.querySelector("a")?.textContent).filter(Boolean);
    document.querySelector("[data-shown]").textContent = `page ${page + 1}: ${names.join(", ")}`;
  }
  if (reducedMotion.matches) return settle();

  const wait = x ? 0 : 30;
  sliding = [
    ...slide(old, at(0, x), at(far ? -step : 0), wait),
    ...slide(next, at(step, x), at(far ? 0 : step), wait),
  ];
  Promise.all(sliding.map((animation) => animation.finished)).then(settle, () => {});
};

for (const button of document.querySelectorAll(".pager [data-turn]")) {
  button.addEventListener("click", () => turn(Number(button.dataset.turn)));
}

// On a touch screen the names come along with the finger.
let pull = null;

stage.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse" && event.isPrimary) pull = { id: event.pointerId, from: event.clientX, x: 0 };
});

stage.addEventListener("pointermove", (event) => {
  if (pull?.id !== event.pointerId) return;
  const x = event.clientX - pull.from;
  if (!pull.x) {
    if (Math.abs(x) < 8) return;
    stage.setPointerCapture(event.pointerId);
    close();
    settle();
  }
  const width = stage.clientWidth / 2;
  pull.x = Math.max(-width, Math.min(width, x)) || 1;
  const step = pull.x < 0 ? 1 : -1;
  const next = cellsOn(page + step);
  for (const cell of cells) {
    if (cell.inert) cell.hidden = !next.includes(cell);
    cell.firstElementChild.style.translate = at(cell.inert ? step : 0, pull.x);
  }
});

const letGo = (event) => {
  if (pull?.id !== event.pointerId) return;
  const { x } = pull;
  pull = null;
  if (x) turn(x < 0 ? 1 : -1, x, event.type === "pointerup" && Math.abs(x) > SWIPE_PX);
};
stage.addEventListener("pointerup", letGo);
stage.addEventListener("pointercancel", letGo);

// Coming home from a game, the page is the one with that game on it.
const land = () => {
  close();
  show(Number(sessionStorage.getItem("page")) || 0);
  settle();
};
land();

// --- leaving for a game ---

// Where pages can't glide, the frame grows to the size of the game's frame, then the game loads into it.
const leaveFor = async (url) => {
  frame.classList.add("is-leaving");
  await Promise.allSettled(frame.getAnimations().map((animation) => animation.finished));
  location.assign(url);
};

const isPlainClick = (event) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

for (const cell of document.querySelectorAll(".cell[data-game]")) {
  const title = cell.querySelector(".cell__title a");

  cell.addEventListener("click", (event) => {
    if (event.target.closest("[data-shut]")) {
      shutting = true;
      title.focus({ preventScroll: true });
      shutting = false;
      close();
      return;
    }

    const link = event.target.closest("a");
    if (link && !isPlainClick(event)) return;

    if (!openCell) {
      event.preventDefault();
      open(cell);
    } else if (link && !glides && !reducedMotion.matches) {
      event.preventDefault();
      leaveFor(link.href);
    }
  });

  title.addEventListener("focus", () => {
    const steering = "steering" in document.documentElement.dataset;
    if (!shutting && (steering || title.matches(":focus-visible"))) open(cell);
  });
}

// A game opens once the mouse slows down on it, so others can be crossed on the way there.
let mouse = { x: 0, y: 0, time: 0 };

addEventListener("pointermove", (event) => {
  if (!hovers.matches || event.pointerType === "touch") return;
  const { clientX: x, clientY: y, timeStamp: time } = event;
  const moved = Math.hypot(x - mouse.x, y - mouse.y);
  const speed = moved / Math.max(1, time - mouse.time);
  mouse = { x, y, time };
  if (!moved) return;
  clearTimeout(resting);
  const cell = event.target.closest?.(".cell[data-game]");
  if (!cell) return;
  if (speed < SLOW_PX_PER_MS) open(cell);
  else resting = setTimeout(open, REST_MS, cell);
});

frame.addEventListener("pointerleave", () => {
  if (hovers.matches && !openCell?.contains(document.activeElement)) close();
});

addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !greeting.open) close();
});

setControls({
  back() {
    const title = openCell?.querySelector(".cell__title a");
    shutting = true;
    title?.focus({ preventScroll: true });
    shutting = false;
    close();
  },
  turn,
});

// Coming back with the browser's back button restores the page as it was left.
addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  frame.classList.remove("is-leaving");
  land();
});

// With a remote or a controller, the game you come from is where you go on.
if (steered() && !greeting.open) {
  const from = sessionStorage.getItem("left")?.split("/").pop().replace(".html", "");
  const title = stage.querySelector(`.cell__title a[href="${from || "none"}"]`);
  if (title && !title.closest("[inert]")) Promise.resolve(window.inPlace).then(() => focusOn(title));
}

for (const button of document.querySelectorAll("[data-greet]")) {
  button.addEventListener("click", () => {
    close();
    greet(greeting);
  });
}

if (!sessionStorage.getItem("greeted")) {
  greet(greeting);
  sessionStorage.setItem("greeted", "yes");
}
