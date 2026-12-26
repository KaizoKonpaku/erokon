// Who presses what. Everybody around one screen has a seat: the mouse and fingers go to whoever's
// side they're on, the keys are shared out, and so are the controllers.
import { setControls } from "../controls.js";

// Two people can share a keyboard. Alone, both halves work.
const AIM_KEYS = [
  { left: ["KeyA"], right: ["KeyD"], up: ["KeyW"], down: ["KeyS"], press: ["Space", "ShiftLeft"], second: ["KeyE"] },
  {
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
    up: ["ArrowUp"],
    down: ["ArrowDown"],
    press: ["Enter", "NumpadEnter", "ShiftRight"],
    second: ["Slash", "Numpad0"],
  },
];
// In games with one button, one key each will do. They're in the four corners.
export const BUTTON_KEYS = ["KeyQ", "KeyP", "KeyZ", "KeyM"];
const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
// How far a held key goes in a second, as part of the longest side. It starts slower, so small
// steps are easy.
const SLOW = 0.45;
const FAST = 1.15;
const SPEED_UP_S = 0.22;

const keyFor = (code, kind, seats) => {
  if (kind === "button") {
    if (seats === 1) return /^(Key|Digit|Space|Enter|Numpad|Arrow|Shift)/.test(code) ? { seat: 0, does: "press" } : null;
    const seat = BUTTON_KEYS.slice(0, seats).indexOf(code);
    return seat < 0 ? null : { seat, does: "press" };
  }
  for (const [half, keys] of AIM_KEYS.entries()) {
    for (const [does, codes] of Object.entries(keys)) {
      if (codes.includes(code)) return { seat: seats > 1 ? half : 0, does };
    }
  }
  return null;
};

export class Hands {
  // `area` is what gets pressed, and `isOn` says whether anybody is playing.
  constructor(area, { isOn, menu }) {
    Object.assign(this, { area, isOn, game: null, kind: "aim", seats: 1, fingers: new Map(), keys: new Map(), usesTouch: matchMedia("(pointer: coarse)").matches });

    area.addEventListener("pointerdown", (event) => this.down(event));
    area.addEventListener("pointermove", (event) => this.move(event));
    for (const ending of ["pointerup", "pointercancel"]) area.addEventListener(ending, (event) => this.up(event));
    // A long press would otherwise open a menu, or pick some text.
    area.addEventListener("contextmenu", (event) => event.preventDefault());
    addEventListener("keydown", (event) => this.keyDown(event));
    addEventListener("keyup", (event) => this.keyUp(event));
    addEventListener("blur", () => this.letGo());

    const seatOf = (place) => (this.seats === 1 ? 0 : this.padSeat(place));
    setControls({
      aim: {
        isOn: () => isOn() && this.kind !== "none",
        move: (x, y, place) => this.game.steer?.(seatOf(place), x, y),
        press: (force, place) => this.game.press(seatOf(place), force),
        push: (force, place) => this.game.push?.(seatOf(place), force),
        release: (place) => this.game.lift?.(seatOf(place)),
        second: (place) => this.game.second?.(seatOf(place)),
        leave: (place) => this.game.second?.(seatOf(place)),
        resize() {},
        usedPad() {},
        menu,
      },
    });
  }

  // `kind` is "aim", "button", or "none" for games made of buttons.
  use(game, { kind, seats }) {
    this.letGo();
    Object.assign(this, { game, kind, seats });
  }
  // With fewer controllers than people, whoever sits first has the keys or the mouse.
  padSeat(place) {
    const pads = [...navigator.getGamepads()].filter((pad) => pad?.connected).length;
    return Math.min(this.seats - 1, place + Math.max(0, this.seats - pads));
  }

  // --- mouse, pen and fingers ---

  placeOf({ clientX, clientY }) {
    const box = this.area.getBoundingClientRect();
    return [clientX - box.left, clientY - box.top];
  }
  // Pens can tell how hard they press.
  forceOf({ pointerType, pressure }) {
    return pointerType === "pen" ? 0.4 + 1.2 * pressure : 1;
  }
  down(event) {
    if (event.button !== 0 || !this.isOn() || this.kind === "none" || event.target.closest("button")) return;
    event.preventDefault();
    this.usesTouch = event.pointerType === "touch";
    this.area.setPointerCapture(event.pointerId);
    const [x, y] = this.placeOf(event);
    const seat = this.seats === 1 || (!this.usesTouch && this.kind === "aim") ? 0 : this.game.seatAt(x, y);
    // The newest finger of everybody counts.
    for (const [id, taken] of this.fingers) if (taken === seat) this.fingers.delete(id);
    this.fingers.set(event.pointerId, seat);
    this.game.point?.(seat, x, y);
    this.game.press(seat, this.forceOf(event), event.pointerType);
  }
  move(event) {
    if (!this.isOn() || this.kind !== "aim") return;
    const seat = this.fingers.get(event.pointerId);
    // Only a mouse or a pen can move without pressing.
    if (seat === undefined && event.pointerType === "touch") return;
    this.game.point?.(seat ?? 0, ...this.placeOf(event));
    if (seat !== undefined) this.game.push?.(seat, this.forceOf(event));
  }
  up(event) {
    const seat = this.fingers.get(event.pointerId);
    if (seat === undefined) return;
    this.fingers.delete(event.pointerId);
    this.game.lift?.(seat);
  }

  // --- keys ---

  keyDown(event) {
    if (!this.isOn() || event.metaKey || event.ctrlKey || event.altKey) return;
    if (this.kind === "none" || document.activeElement?.matches("input, button, a")) return;
    const key = keyFor(event.code, this.kind, this.seats);
    if (!key) return;
    event.preventDefault();
    if (event.repeat || this.keys.has(event.code)) return;
    this.keys.set(event.code, { ...key, since: performance.now() });
    if (key.does === "press") this.game.press(key.seat, 1);
    else if (key.does === "second") this.game.second?.(key.seat);
    else this.game.nudge?.(key.seat, ...WAYS[key.does]);
  }
  keyUp({ code }) {
    const key = this.keys.get(code);
    if (!key) return;
    this.keys.delete(code);
    const isStillHeld = [...this.keys.values()].some(({ seat, does }) => seat === key.seat && does === "press");
    if (key.does === "press" && !isStillHeld) this.game.lift?.(key.seat);
  }
  letGo() {
    const seats = new Set([...this.fingers.values(), ...[...this.keys.values()].map(({ seat }) => seat)]);
    this.fingers.clear();
    this.keys.clear();
    for (const seat of seats) this.game?.lift?.(seat, true);
  }

  // Held arrows keep going.
  step(seconds) {
    if (!this.keys.size) return;
    const now = performance.now();
    for (let seat = 0; seat < this.seats; seat += 1) {
      let x = 0;
      let y = 0;
      let long = 0;
      for (const key of this.keys.values()) {
        if (key.seat !== seat || !WAYS[key.does]) continue;
        x += WAYS[key.does][0];
        y += WAYS[key.does][1];
        long = Math.max(long, (now - key.since) / 1000);
      }
      if (!x && !y) continue;
      const far = ((SLOW + (FAST - SLOW) * Math.min(1, long / SPEED_UP_S)) * seconds) / Math.hypot(x, y);
      this.game.steer?.(seat, x * far, y * far);
    }
  }
}
