// Shared by every page: the background follows the pointer a little, the buttons in the bars work
// the same everywhere, and greetings open and close.
import { startHere } from "./controls.js";

const root = document.documentElement;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

// --- the background ---

const PUSH_EVERY_MS = 120;
let push = null;
let pushedAt = 0;

// It eases over from wherever it is, and the page itself has nothing to do for it.
const pushTo = (x, y) => {
  push = [x, y].map((part) => part.toFixed(1));
  document.body.animate(
    { translate: push.map((part) => `${part}px`).join(" ") },
    { duration: 900, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards", pseudoElement: "::before" },
  );
};

addEventListener(
  "pointermove",
  ({ clientX, clientY, timeStamp }) => {
    if (!finePointer.matches || reducedMotion.matches || timeStamp - pushedAt < PUSH_EVERY_MS) return;
    pushedAt = timeStamp;
    pushTo((clientX / innerWidth - 0.5) * 64, (clientY / innerHeight - 0.5) * 48);
  },
  { passive: true },
);
root.addEventListener("pointerleave", () => push && pushTo(0, 0));

// The next page goes on from here.
addEventListener("pagehide", () => {
  try {
    if (push) sessionStorage.setItem("push", push.join(" "));
  } catch {
    // Then it starts in the middle again.
  }
});

// The browser doesn't always get hold of what a game drew for the last look at a page, and shows
// white instead. So `draw` draws it once more, and a plain copy of that takes its place.
export const holdStill = (canvas, draw) => {
  let copy = null;
  addEventListener("pageswap", ({ viewTransition }) => {
    if (!viewTransition || !canvas.getClientRects().length) return;
    draw();
    copy = canvas.cloneNode();
    copy.getContext("2d", { willReadFrequently: true }).drawImage(canvas, 0, 0);
    canvas.after(copy);
    canvas.style.visibility = "hidden";
  });
  // Coming back can bring the whole page back as it was.
  addEventListener("pageshow", () => {
    if (!copy) return;
    copy.remove();
    copy = null;
    canvas.style.visibility = "";
  });
};

// --- sound, on or off for all games at once ---

const QUIET = "suck.quiet";
const listeners = new Set();
let quiet = false;
try {
  quiet = localStorage.getItem(QUIET) === "true";
} catch {
  // Not every browser lets a page keep things.
}

const soundButtons = document.querySelectorAll(".bar [data-sound]");
const showQuiet = () => {
  for (const button of soundButtons) button.textContent = quiet ? "[ sound off ]" : "[ sound on ]";
};

export const isQuiet = () => quiet;
export const setQuiet = (value) => {
  quiet = value;
  try {
    localStorage.setItem(QUIET, String(quiet));
  } catch {
    // It still counts for now.
  }
  showQuiet();
  for (const listen of listeners) listen(quiet);
};
// Runs right away with how it is now, and again whenever it changes.
export const onQuiet = (listen) => {
  listeners.add(listen);
  listen(quiet);
};
for (const button of soundButtons) button.addEventListener("click", () => setQuiet(!quiet));
showQuiet();

// --- full screen ---

const frame = document.querySelector(".frame");
const grow = frame?.requestFullscreen ?? frame?.webkitRequestFullscreen;
const isFull = () => Boolean(document.fullscreenElement ?? document.webkitFullscreenElement);

for (const button of document.querySelectorAll("[data-full]")) {
  // iPhones only do this for films.
  button.hidden = !grow;
  button.addEventListener("click", () => {
    if (isFull()) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
    else grow.call(frame)?.catch?.(() => {});
    // Back to the game, so its keys work again.
    if (!document.querySelector(".sheet:not([hidden])")) (document.querySelector(".arena:not([hidden])") ?? document.querySelector(".stage canvas"))?.focus({ preventScroll: true });
  });
  for (const change of ["fullscreenchange", "webkitfullscreenchange"]) {
    document.addEventListener(change, () => (button.textContent = isFull() ? "[ small again ]" : "[ full screen ]"));
  }
}

// --- coming and going ---

// Rolls a row in from the edge it sits at, and what's next to it moves over.
export const rollIn = (row, edge) => {
  if (reducedMotion.matches) return;
  const timing = { duration: 520, easing: "cubic-bezier(0.7, 0, 0.2, 1)" };
  // On a phone held sideways the row stands next to the picture, and has nothing to roll out of.
  if (getComputedStyle(row.parentElement).display === "grid") {
    row.animate({ opacity: [0, 1] }, timing);
    return;
  }
  const high = `-${row.offsetHeight}px`;
  row.animate(
    edge === "top"
      ? { marginBottom: [high, "0px"], translate: ["0 -100%", "0 0"], clipPath: ["inset(100% 0 0)", "inset(0 0 0)"] }
      : { marginTop: [high, "0px"], translate: ["0 100%", "0 0"], clipPath: ["inset(0 0 100%)", "inset(0 0 0)"] },
    timing,
  );
};

// --- greetings ---

export const greet = (dialog) => {
  dialog.classList.remove("is-closing");
  dialog.showModal();
  dialog.querySelector("h2").focus({ preventScroll: true });
};

for (const dialog of document.querySelectorAll(".greeting")) {
  dialog.querySelector(".greeting__go").addEventListener("click", () => {
    dialog.classList.add("is-closing");
    setTimeout(() => dialog.close(), reducedMotion.matches ? 0 : 180);
  });
}

// --- once the page is in place ---

// From here on, sheets slide in and out.
Promise.resolve(window.inPlace).then(() => {
  root.dataset.awake = "";
  if (!document.querySelector("[data-loading]")) startHere();
});

// Keeps a copy of the site, so it still opens with bad internet or none.
if (location.protocol === "https:") {
  navigator.serviceWorker?.register(new URL("../offline.js", import.meta.url)).catch(() => {});
}
