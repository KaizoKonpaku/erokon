// Shared by bulge and squash: hold to change a part of the picture, let go and it
// wobbles into place or back to how it was. Also undo, starting over and saving.
import { setUpBoard } from "./board.js";
import { reducedMotion } from "./site.js";
import { Warp } from "./warp.js";

const find = (selector) => document.querySelector(selector);
const canvas = find(".board canvas");
const undoButton = find("[data-undo]");
const resetButton = find("[data-reset]");

const MOST_UNDOS = 50;
const WOBBLE_MS = 900;

// A grip is where the press started, where it is now and how big it is, or the fingers of a
// `pinch`. `shape` turns a grip into how the warp bends, given how far along it is: 0 is untouched,
// 1 is all the way. Wobbles go a little past both ends, less so when it isn't very `springy`.
// It also hears whether the press is still held. `stays` is asked when letting go.
export const setUpPress = ({ game, reachMs = 800, springy = 1, shape, stays: asked = () => true, pinch = false, tugs = 0 }) => {
  // Paper that's only there to try it on always springs back.
  const stays = () => !board.demo && asked();
  let warp = null;
  let name = "picture";
  let type = "image/png";
  let untouched = null;
  let past = [];
  // The press going on: `along` grows while held, then wobbles and settles at `end`.
  let live = null;
  let frame = 0;

  const syncButtons = () => {
    undoButton.disabled = !past.length;
    resetButton.disabled = !past.length;
  };

  const remember = (before) => {
    past.push(before);
    if (past.length > MOST_UNDOS) past.shift();
    syncButtons();
  };

  const apply = (along) => warp.bend(shape(live.grip, along, live.releasedAt === null));

  const finish = () => {
    if (!live) return;
    cancelAnimationFrame(frame);
    const keep = live.releasedAt === null ? stays() : live.end > 0;
    live.releasedAt ??= 0;
    if (keep) {
      apply(live.end ?? live.along);
      remember(warp.settle());
    } else {
      warp.restore(warp.settled);
    }
    live = null;
  };

  const step = (now) => {
    frame = requestAnimationFrame(step);
    if (live.releasedAt === null) {
      // A frame's time can be a touch earlier than the press that asked for it.
      const passed = Math.max(0, now - live.lastAt);
      live.lastAt = now;
      // The hardest moment counts, since a pen or a trigger always eases off at the end.
      live.force = Math.min(1.15, Math.max(live.force, board.force));
      // Fingers show exactly how far to go, one press has to build up.
      if (board.pinch) live.along = 1;
      else live.along += (live.force - live.along) * (1 - Math.exp(-passed / reachMs));
      live.grip.x = board.x;
      live.grip.y = board.y;
      live.grip.pinch = board.pinch?.map((finger) => ({ ...finger }));
      apply(live.along);
      return;
    }

    const since = Math.max(0, now - live.releasedAt);
    if (since >= WOBBLE_MS || reducedMotion.matches) {
      finish();
      return;
    }
    const t = since / 1000;
    if (live.end > 0) {
      const catchUp = (live.end - live.along) * Math.exp(-14 * t);
      apply(live.end - catchUp + 0.35 * springy * live.end * Math.sin(26 * t) * Math.exp((-5 * t) / springy));
    } else {
      apply(live.along * Math.cos(24 * t) * Math.exp((-5.5 * t) / springy));
    }
  };

  const press = () => {
    // A second finger takes over from the first one's press.
    if (live?.releasedAt === null) {
      cancelAnimationFrame(frame);
      live = null;
    }
    finish();
    const { x, y, radius } = board;
    live = {
      grip: { startX: x, startY: y, x, y, radius, pinch: null },
      along: 0,
      end: null,
      force: 0.3,
      lastAt: performance.now(),
      releasedAt: null,
    };
    frame = requestAnimationFrame(step);
  };

  const release = () => {
    if (!live || live.releasedAt !== null) return;
    live.releasedAt = performance.now();
    // A fast flick can be over before a single frame has seen it.
    live.grip.x = board.x;
    live.grip.y = board.y;
    // A quick tap still does something.
    const reached = Math.max(0.3, live.along);
    if (stays()) {
      live.end = reached;
    } else {
      live.along = reached;
      live.end = 0;
    }
  };

  const show = (picture, file) => {
    cancelAnimationFrame(frame);
    live = null;
    past = [];
    name = file.name.replace(/\.[^.]+$/, "") || "picture";
    type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
    warp.load(picture);
    untouched = warp.settled;
    syncButtons();
  };

  const board = setUpBoard({
    start: () => (warp = new Warp(canvas)),
    show,
    press,
    release,
    pinch,
    tugs,
  });

  const undo = () => {
    finish();
    if (!past.length) return;
    warp.restore(past.pop());
    syncButtons();
  };

  addEventListener("keydown", (event) => {
    if (board.open && (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key === "z") {
      event.preventDefault();
      undo();
    }
  });

  undoButton.addEventListener("click", undo);
  resetButton.addEventListener("click", () => {
    finish();
    remember(warp.settled);
    warp.restore(untouched);
  });

  find("[data-save]").addEventListener("click", () => {
    finish();
    // The browser clears the canvas between frames, so draw and read it in one go.
    warp.draw();
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          board.say("That didn’t save. Try again.");
          return;
        }
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `${name}-${game}.${type === "image/jpeg" ? "jpg" : "png"}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      },
      type,
      0.92,
    );
  });
  return board;
};
