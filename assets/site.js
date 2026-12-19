// Shared by every page: the background follows the pointer a little, and greetings open and close.
const root = document.documentElement;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const target = { x: 0, y: 0 };
const current = { x: 0, y: 0 };
let frame = 0;
let last = 0;

const step = (now) => {
  const elapsed = last ? Math.min(now - last, 50) : 16.67;
  const ease = 1 - 0.88 ** (elapsed / 16.67);
  last = now;

  let moving = false;
  for (const axis of ["x", "y"]) {
    const gap = target[axis] - current[axis];
    current[axis] = Math.abs(gap) < 0.02 ? target[axis] : current[axis] + gap * ease;
    moving ||= current[axis] !== target[axis];
    root.style.setProperty(`--push-${axis}`, `${current[axis].toFixed(2)}px`);
  }

  frame = moving ? requestAnimationFrame(step) : 0;
  if (!moving) last = 0;
};

const pushTo = (x, y) => {
  target.x = x;
  target.y = y;
  frame ||= requestAnimationFrame(step);
};

addEventListener(
  "pointermove",
  (event) => {
    if (!finePointer.matches || reducedMotion.matches) return;
    pushTo((event.clientX / innerWidth - 0.5) * 64, (event.clientY / innerHeight - 0.5) * 48);
  },
  { passive: true },
);
root.addEventListener("pointerleave", () => pushTo(0, 0));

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

// Keeps a copy of the site, so it still opens with bad internet or none.
if (location.protocol === "https:") {
  navigator.serviceWorker?.register(new URL("../offline.js", import.meta.url)).catch(() => {});
}
