// What all the games that somebody can win have in common. Each one has a layer of its own in the arena.
import { rumble } from "../controls.js";
import { reducedMotion } from "../site.js";
import { make } from "../suck/panel.js";
import * as sounds from "./sounds.js";

export class Way {
  // What the hands do: "aim", "button" or "none".
  kind = "aim";
  // Whether the list with everybody's points is shown.
  hasCrowd = true;

  constructor(kit, name) {
    this.kit = kit;
    // Out of sight until there's something in it.
    this.box = make("div", { className: `layer layer--${name}`, hidden: true });
    this.plans = [];
    kit.arena.append(this.box);
  }

  // A new match. With `demo` it only shows what it's like, and nobody is there.
  play(room, demo) {
    Object.assign(this, { room, demo, plans: [], rules: room.match.rules, isDone: false });
  }
  // It's about to start, everybody can go now.
  begin() {}
  // Every frame.
  step() {
    const { time } = this.room;
    const due = this.plans.filter(({ at }) => at <= time);
    if (!due.length) return;
    this.plans = this.plans.filter(({ at }) => at > time);
    for (const { run } of due) run();
  }
  // Does something in a while. It waits as well when everything else does.
  later(seconds, run) {
    this.plans.push({ at: this.room.time + seconds, run });
  }
  // The room for it has changed.
  fit() {}
  // It's over, and nothing counts any more.
  end() {
    this.isDone = true;
  }
  // What goes on the clock.
  get clock() {
    return "";
  }

  // The player who sits there.
  sitting(seat) {
    return this.room.here[seat];
  }
  get calm() {
    return reducedMotion.matches;
  }
  sound(name, ...rest) {
    if (!this.demo) sounds[name](...rest);
  }
  rumble(strength) {
    if (!this.demo) rumble(strength);
  }
  say(words, tone) {
    if (!this.demo) this.kit.say(words, tone);
  }
  // Something short that comes up at a spot, in pixels, and goes again.
  pop(words, x, y, { colour = "", big = false } = {}) {
    const pop = make("p", { className: `pop${big ? " pop--big" : ""}` }, make("span", {}, words));
    pop.style.translate = `${x}px ${y}px`;
    if (colour) pop.style.setProperty("--theirs", colour);
    this.box.append(pop);
    pop.firstChild.addEventListener("animationend", () => pop.remove());
  }
}

// The same numbers for everybody, from the same start.
export const dice = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};
