import { setControls } from "./controls.js";
import { greet, reducedMotion } from "./site.js";

const frame = document.querySelector(".frame");
const stage = document.querySelector(".stage");
const greeting = document.querySelector(".greeting");
const hovers = matchMedia("(hover: hover) and (pointer: fine)");
let openCell = null;
let shutting = false;

const close = () => {
  if (!openCell) return;
  openCell.classList.remove("is-open");
  openCell.querySelector(".detail").hidden = true;
  openCell.querySelector(".cell__title a").setAttribute("aria-expanded", "false");
  delete stage.dataset.open;
  openCell = null;
};

const open = (cell) => {
  if (openCell === cell || greeting.open) return;
  close();
  openCell = cell;
  cell.classList.add("is-open");
  cell.querySelector(".detail").hidden = false;
  cell.querySelector(".cell__title a").setAttribute("aria-expanded", "true");
  stage.dataset.open = cell.dataset.slot;
};

// The frame grows to the size of the game's frame, then the game loads into it.
const leaveFor = async (url) => {
  frame.classList.add("is-leaving");
  await Promise.allSettled(frame.getAnimations().map((animation) => animation.finished));
  location.assign(url);
};

const isPlainClick = (event) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

for (const cell of document.querySelectorAll(".cell[data-game]")) {
  const title = cell.querySelector(".cell__title a");

  cell.addEventListener("pointerenter", (event) => {
    if (hovers.matches && event.pointerType !== "touch") open(cell);
  });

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
    } else if (link && !reducedMotion.matches) {
      event.preventDefault();
      leaveFor(link.href);
    }
  });

  title.addEventListener("focus", () => {
    const steering = "steering" in document.documentElement.dataset;
    if (!shutting && (steering || title.matches(":focus-visible"))) open(cell);
  });
}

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
});

// Coming back with the browser's back button restores the page mid-exit.
addEventListener("pageshow", (event) => {
  if (event.persisted) frame.classList.remove("is-leaving");
});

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

try {
  const { pictures } = await (await fetch(new URL("suss/game.json", import.meta.url))).json();
  const count = pictures.length;
  document.querySelector("[data-suss-count]").textContent =
    count === 0 ? "no pictures yet" : count === 1 ? "1 picture" : `${count} pictures`;
} catch {
  // The count is a nicety; the game page reports loading problems itself.
}
