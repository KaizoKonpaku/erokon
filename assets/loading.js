// Starts a big game once its page is in place. Until it can be played, the logo stands in the
// middle of the free half and fills up.
import { startHere } from "./controls.js";

const stage = document.querySelector("[data-loading]");
const mark = stage?.querySelector(".mark");
// How long the last of the ink gets before the logo goes to its corner.
const FULL_MS = 420;
let sum = 0;
let watch = null;

const show = (part) => {
  stage.style.setProperty("--loaded", part.toFixed(3));
  mark.dataset.part = `${Math.round(100 * part)}%`;
};

export const load = async (path) => {
  const bytes = Number(stage.dataset.weight) * 1e6;
  show(0);
  if ("PerformanceObserver" in window) {
    watch = new PerformanceObserver((list) => {
      for (const { decodedBodySize } of list.getEntries()) sum += decodedBodySize;
      show(Math.min(0.99, sum / bytes));
    });
    watch.observe({ type: "resource", buffered: true });
  }
  await window.inPlace;
  await import(new URL(path, document.baseURI));
};

// The game says so itself, as soon as it can be played.
export const playable = () => {
  if (!stage || !("loading" in stage.dataset)) return;
  watch?.disconnect();
  show(1);
  setTimeout(() => {
    delete stage.dataset.loading;
    startHere();
  }, FULL_MS);
};
