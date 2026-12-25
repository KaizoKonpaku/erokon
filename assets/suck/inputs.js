// Turns keys, mouse, fingers, pens and controllers into the same few actions.
const KEYS = {
  Space: "jump", ShiftLeft: "run", ShiftRight: "run", ControlLeft: "down", KeyZ: "down", AltLeft: "slowly", KeyE: "use", Enter: "act", NumpadEnter: "act", KeyF: "fly", KeyX: "flop", KeyG: "dance", KeyV: "camera", KeyT: "slow", KeyC: "character",
  KeyB: "build", KeyP: "photo", Tab: "things", KeyR: "turn", Backspace: "remove", Delete: "remove", KeyQ: "tool", Digit1: "hands", Digit2: "vacuum", Digit3: "build", KeyM: "quiet", Escape: "menu", KeyH: "help",
};
const MOVES = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const PAD = ["jump", "flop", "use", "tool", "fly", "dance", "second", "act", "camera", "menu", "run", "turn", "character", "things", "slow", "photo"];
const past = (value = 0) => (Math.abs(value) < 0.16 ? 0 : (value - Math.sign(value) * 0.16) / 0.84);

export class Inputs {
  // keys: what other keys do, for a game that needs different ones.
  constructor(canvas, keys = {}) {
    const names = { ...KEYS, ...keys };
    Object.assign(this, { canvas, on: false, move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, zoom: 0, speed: 1, lastLook: 0, down: new Map(), fresh: new Set(), keys: new Set(), stick: null, eye: null, padWas: [], usesTouch: false, usesPad: false });

    addEventListener("keydown", (event) => {
      if (!this.on || event.metaKey || (event.ctrlKey && event.code !== "ControlLeft") || event.target.matches?.("input, textarea")) return;
      if (MOVES[event.code]) this.keys.add(event.code);
      else if (names[event.code]) this.press(names[event.code], event.code, event.repeat);
      else return;
      this.usesTouch = this.usesPad = false;
      event.preventDefault();
    });
    addEventListener("keyup", (event) => { this.keys.delete(event.code); if (names[event.code]) this.release(names[event.code], event.code); });
    addEventListener("blur", () => this.clear());

    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("pointerdown", (event) => {
      canvas.focus({ preventScroll: true });
      if (event.pointerType === "mouse") { this.usesTouch = this.usesPad = false; this.mouseDown(event); return; }
      this.usesTouch = true;
      canvas.setPointerCapture(event.pointerId);
      const box = canvas.getBoundingClientRect(), spot = { id: event.pointerId, x: event.clientX, y: event.clientY, fromX: event.clientX, fromY: event.clientY };
      if (this.on && !this.stick && event.clientX - box.left < box.width * 0.42) this.stick = spot; else this.eye ??= spot;
      this.onStick?.(this.stick);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse") { this.mouseMove(event); return; }
      if (this.stick?.id === event.pointerId) { this.stick.x = event.clientX; this.stick.y = event.clientY; this.onStick?.(this.stick); }
      if (this.eye?.id === event.pointerId) { this.turn((event.clientX - this.eye.x) * 1.5, (event.clientY - this.eye.y) * 1.5); this.eye.x = event.clientX; this.eye.y = event.clientY; }
    });
    for (const ending of ["pointerup", "pointercancel"]) addEventListener(ending, (event) => {
      if (event.pointerType === "mouse") { this.release("act", "mouse"); this.release("second", "mouse2"); this.dragging = false; return; }
      if (this.stick?.id === event.pointerId) { this.stick = null; this.onStick?.(null); }
      if (this.eye?.id === event.pointerId) this.eye = null;
    });
    canvas.addEventListener("wheel", (event) => { event.preventDefault(); this.zoom += Math.max(-1, Math.min(1, event.deltaY / 100)); }, { passive: false });
    document.addEventListener("pointerlockchange", () => { if (!this.locked) { this.release("act", "mouse"); this.release("second", "mouse2"); this.onUnlock?.(); } });
  }

  get locked() { return document.pointerLockElement === this.canvas; }

  mouseDown(event) {
    if (!this.on) { this.dragging = true; return; }
    if (!this.locked && !this.noLock) {
      const asked = this.canvas.requestPointerLock?.();
      if (!this.canvas.requestPointerLock) this.noLock = true;
      asked?.catch?.(() => { this.noLock = true; });
      return;
    }
    if (!this.locked) this.dragging = true;
    if (event.button === 0) this.press("act", "mouse");
    if (event.button === 2) this.press("second", "mouse2");
    if (event.button === 1) this.press("turn", "mouse3");
  }

  mouseMove(event) {
    if (this.locked || this.dragging) this.turn(event.movementX, event.movementY);
  }

  turn(x, y) {
    this.look.x += x * 0.0023 * this.speed;
    this.look.y += y * 0.0023 * this.speed;
    this.lastLook = performance.now();
  }

  press(name, by = name, again = false) {
    if (!again) this.fresh.add(name);
    if (!this.down.has(name)) this.down.set(name, new Set());
    this.down.get(name).add(by);
  }
  release(name, by = name) { this.down.get(name)?.delete(by); }
  held(name) { return (this.down.get(name)?.size ?? 0) > 0; }
  hit(name) { return this.fresh.has(name); }
  clear() { this.keys.clear(); this.down.clear(); this.fresh.clear(); this.stick = this.eye = null; this.dragging = false; this.onStick?.(null); }

  read(delta) {
    let x = 0, y = 0;
    for (const key of this.keys) { x += MOVES[key][0]; y += MOVES[key][1]; }
    const size = Math.hypot(x, y);
    if (size > 1) { x /= size; y /= size; }
    if (this.stick) {
      const dx = (this.stick.x - this.stick.fromX) / 52, dy = (this.stick.y - this.stick.fromY) / 52, far = Math.hypot(dx, dy), part = far > 1 ? 1 / far : 1;
      x += dx * part; y += dy * part;
      if (far > 1.7) this.press("run", "stick", true); else this.release("run", "stick");
    } else this.release("run", "stick");
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad?.connected) continue;
      const mx = past(pad.axes[0]), my = past(pad.axes[1]), lx = past(pad.axes[2]), ly = past(pad.axes[3]);
      x += mx; y += my;
      if (lx || ly) { this.look.x += lx * Math.abs(lx) * 3.4 * delta * this.speed; this.look.y += ly * Math.abs(ly) * 2.4 * delta * this.speed; this.lastLook = performance.now(); }
      if (mx || my || lx || ly || pad.buttons.some((b) => b.pressed)) { this.usesPad = true; this.usesTouch = false; }
      pad.buttons.forEach(({ pressed, value }, i) => {
        const now = pressed || value > 0.35, was = this.padWas[i];
        // The press that closed a menu isn't meant for the game any more.
        if (PAD[i] && this.on) { if (now && !was && this.wasOn) this.press(PAD[i], "pad"); else if (!now && was) this.release(PAD[i], "pad"); }
        this.padWas[i] = now;
      });
    }
    this.wasOn = this.on;
    this.move.x = this.on ? Math.max(-1, Math.min(1, x)) : 0;
    this.move.y = this.on ? Math.max(-1, Math.min(1, y)) : 0;
  }

  end() { this.look.x = this.look.y = this.zoom = 0; this.fresh.clear(); }
}
