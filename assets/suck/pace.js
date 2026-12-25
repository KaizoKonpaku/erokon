// Keeps things smooth. The picture gets a little softer when there's too much to draw, and sharp again when there's time to spare.
export class Pace {
  // changed() lays the picture out again. step(by) goes one whole step down or up in how much there is to see, and says false when there's none left.
  constructor(stage, changed, step) { Object.assign(this, { stage, changed, step, times: [], spent: 0, good: 0, slow: 0, wait: 2, rest: 2, since: 9, tried: "" }); }

  tick(real) {
    if (document.hidden || real > 0.25) return;
    this.times.push(real);
    this.spent += real;
    if (this.spent < 1.5) return;
    // Single hitches don't count, like when someone new turns up.
    const list = this.times.sort((a, b) => a - b), most = list.slice(0, Math.ceil(list.length * 0.85)), each = (most.reduce((sum, time) => sum + time, 0) / most.length) * 1000;
    this.times = [];
    this.spent = 0;
    // The first moments are always busy.
    if (this.rest > 0) { this.rest -= 1; return; }
    this.since += 1;
    if (each > 23) this.ease(each);
    else if (each < 17.8 && (this.good += 1) >= this.wait) this.add();
  }

  ease(each) {
    const { stage } = this, { scale } = stage, early = this.since < 5 ? this.tried : "";
    this.good = 0;
    this.tried = "";
    // That was one too many. It takes longer until the next try.
    if (early) this.wait = Math.min(40, this.wait * 2);
    if (early === "step") { if (this.step(-1)) this.changed(); return; }
    if (scale > 0.55) { stage.scale = Math.max(0.55, scale - 0.12); this.changed(); return; }
    if (each > 30 && (this.slow += 1) > 1 && this.step(-1)) { this.slow = 0; this.rest = 1; this.changed(); }
  }

  add() {
    const { stage } = this;
    this.good = 0;
    if (stage.scale < 1) { stage.scale = Math.min(1, stage.scale + 0.06); this.tried = "scale"; } else if (this.step(1)) { stage.scale = 0.76; this.tried = "step"; this.rest = 1; } else return;
    this.since = 0;
    this.changed();
  }
}
