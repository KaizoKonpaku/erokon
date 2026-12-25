// Where everything about the look can be changed, with the keyboard next to it showing what it does.
import { button, choices, download, heading, make, note, pickFile, row, slider, smallPicture, swatches, toggle } from "../suck/panel.js";
import { CHOICES, keepShelf, PLAIN, READY, SETS, shelf, surprise, toLink } from "./looks.js";
import { NAMES } from "./music.js";

const TABS = [["ready", "looks"], ["keyboard", "keys"], ["hammer", "hammer"], ["them", "them"], ["place", "place"], ["play", "rules"], ["sound", "sound"]];
const PAINTS = ["#ff4a30", "#ffc93c", "#22b573", "#2f6bff", "#7c5cff", "#ff6fb1", "#101010", "#f4f4ef"];

export class Workshop {
  constructor(more) { Object.assign(this, more, { tab: "ready", shares: Boolean(navigator.share) && matchMedia("(pointer: coarse)").matches }); }

  open(tab = this.tab) {
    const { box } = this;
    this.said = note("");
    this.inside = make("div", { className: "panel__body" });
    this.tabs = make("div", { className: "tabs", role: "group", ariaLabel: "What to change" }, ...TABS.map(([name, text]) => button(text, () => this.show(name), { pressed: false })));
    box.replaceChildren(
      make("div", { className: "panel__top" }, make("h2", {}, "make it yours"), row(button("surprise me", () => { this.change(surprise(this.getLook()), true); this.say("How about this?"); }), button("[ done ]", () => this.close(), { main: true }))),
      this.tabs, this.inside, this.said,
    );
    this.show(tab);
    this.tabs.children[TABS.findIndex(([name]) => name === tab)]?.focus({ preventScroll: true, focusVisible: false });
  }
  say(text) { this.said.textContent = text; clearTimeout(this.quiet); this.quiet = setTimeout(() => { this.said.textContent = ""; }, 3500); }
  change(more, all = false) { this.setLook(all ? more : { ...this.getLook(), ...more }); if (all) this.draw(); }
  show(name) {
    this.tab = name;
    TABS.forEach(([one], i) => this.tabs.children[i].setAttribute("aria-pressed", String(one === name)));
    this.onTab(name);
    this.draw();
    this.inside.scrollTop = 0;
  }
  draw() { const at = this.inside.scrollTop; this.inside.replaceChildren(...this[this.tab]()); this.inside.scrollTop = at; }

  // ---- the pieces
  pick(name, label, redraw = false) { return choices(label, CHOICES[name], this.getLook()[name], (value) => { this.change({ [name]: value }); if (redraw) this.draw(); }); }
  colour(name, label, colours = PAINTS) { return swatches(label, this.getLook()[name], { colours, input: (value) => this.change({ [name]: value }) }); }
  dial(name, label, low, high, show = (n) => `${Math.round(n * 100)}%`) { return slider(label, this.getLook()[name], { low, high, start: PLAIN[name], step: 100, show, input: (value) => this.change({ [name]: value }) }); }

  // ---- the tabs
  ready() {
    const mine = shelf(), wear = (look) => this.change({ ...PLAIN, ...look }, true);
    return [
      note("Whole looks at once. Take one and change what you don’t like."),
      make("div", { className: "looks" }, ...Object.values(READY).map(({ name, look }) => { const all = { ...PLAIN, ...look }, made = make("button", { type: "button", className: "look", on: { click: () => wear(look) } }, make("span", { className: "look__keys", ariaHidden: "true" }, ...["body", "caps", "side", "enter", "tint", "paint"].map((part) => { const dot = make("i"); dot.style.background = all[part]; return dot; })), name); return made; })),
      heading("yours"),
      mine.length ? make("div", { className: "looks" }, ...mine.map((look, i) => make("div", { className: "look__own" }, make("button", { type: "button", className: "look", on: { click: () => this.change(look, true) } }, make("span", { className: "look__keys", ariaHidden: "true" }, ...["body", "caps", "side", "enter", "tint", "paint"].map((part) => { const dot = make("i"); dot.style.background = look[part]; return dot; })), look.name || `look ${i + 1}`), make("button", { type: "button", className: "dial__reset", ariaLabel: `Forget ${look.name || `look ${i + 1}`}`, on: { click: () => { keepShelf(mine.filter((_, k) => k !== i)); this.draw(); } } }, "×")))) : note("Nothing kept yet."),
      row(
        button("keep this one", () => { if (mine.length >= 12) { this.say("That’s twelve already. Forget one first."); return; } keepShelf([...mine, this.getLook()]); this.draw(); this.say("Kept."); }),
        this.isDesk ? null : button(this.shares ? "send it to somebody" : "copy a link to it", () => {
          const link = toLink(this.getLook()), copy = () => navigator.clipboard?.writeText(link).then(() => this.say("Copied. Whoever opens it gets your look."), () => this.say(link));
          if (this.shares) navigator.share({ title: "whack", url: link }).catch((error) => { if (error.name !== "AbortError") copy(); }); else copy();
        }),
        button(this.isDesk ? "copy a picture" : "take a picture", async () => {
          const picture = await this.takePicture(), shot = picture && new File([picture], "whack.png", { type: "image/png" });
          if (!shot) return;
          if (this.isDesk) { this.copyPicture(picture); this.say("Copied. Paste it wherever you like."); return; }
          // Phones have a sheet for this, where it can go to your photos.
          if (this.shares && navigator.canShare?.({ files: [shot] })) navigator.share({ files: [shot] }).catch(() => {}); else { download(picture, "whack.png"); this.say("It’s in your downloads."); }
        }),
        button("start over", () => { wear({}); this.say("Back to how I made it."); }),
      ),
    ];
  }
  keyboard() {
    const { name, ink, many } = this.getLook(), typed = make("input", { type: "text", className: "input", value: name, maxLength: 18, ariaLabel: "What it says on the keyboard" });
    typed.addEventListener("input", () => this.change({ name: typed.value }));
    return [
      make("div", { className: "field" }, make("span", { className: "field__label" }, "colours"), make("div", { className: "looks looks--small" }, ...Object.values(SETS).map(({ name: called, ...set }) => make("button", { type: "button", className: "look", on: { click: () => { this.change({ ink: "auto", many: false, ...set }); this.draw(); } } }, make("span", { className: "look__keys", ariaHidden: "true" }, ...["body", "caps", "side", "enter"].map((part) => { const dot = make("i"); dot.style.background = set[part]; return dot; })), called)))),
      choices("which keyboard", [["auto", "by itself"], ["full", "the whole one"], ["pocket", "small, with big keys"]], this.prefs.size, (value) => { this.setPrefs({ size: value }); this.onTab(this.tab); }),
      this.pick("shape", "shape of the keys"), this.pick("finish", "what they’re made of"),
      this.colour("caps", "letter keys", ["#efece2", "#2c2d36", "#ffe0ef", "#dff1fb", "#e9f6ee", "#ffe3c2", "#18221c"]), this.colour("side", "the others", ["#46464b", "#191a20", "#a9dcff", "#1f5f8b", "#5fae8c", "#d9573f"]), this.colour("enter", "the big one"),
      row(toggle("every key another colour", many, (value) => this.change({ many: value })), toggle("letters in their own colour", ink !== "auto", (value) => { this.change({ ink: value ? "#39ff88" : "auto" }); this.draw(); })),
      ink !== "auto" ? swatches("letters", ink, { colours: ["#39ff88", "#ff4a30", "#ffc93c", "#39d6ff", "#ff6fb1", "#ffffff"], input: (value) => this.change({ ink: value }) }) : null,
      heading("the case"),
      this.pick("stuff", "made of"), this.colour("body", "case", ["#34343a", "#f5f3ea", "#101116", "#b98a5a", "#8b90a6", "#12324a", "#4a1f3a"]), this.colour("wire", "cable"),
      make("div", { className: "field" }, make("span", { className: "field__label" }, "what it says"), typed),
      heading("light under the keys"),
      this.pick("glow", "how it moves"), this.colour("tint", "colour", ["#ff4a30", "#ffc93c", "#39ff88", "#39d6ff", "#7c5cff", "#ff3fd0", "#ffffff"]), this.dial("bright", "how bright", 0, 1.6),
      heading("how they sound"), this.pick("click", ""),
    ].filter(Boolean);
  }
  hammer() { return [this.pick("tool", "what you hit them with"), this.colour("paint", "colour"), this.colour("grip", "handle", ["#c9935a", "#6b4a32", "#26262b", "#f4f4ef", "#ff4a30"]), this.dial("big", "how big", 0.6, 1.7), this.pick("bits", "what flies off")]; }
  them() { const { fur } = this.getLook(); return [this.pick("who", "who lives there"), this.pick("fur", "their colours", true), fur === "own" ? this.colour("coat", "my colour", ["#ff9ecb", "#8fd0ff", "#b79bff", "#8fe3b0", "#ffc27a", "#fff08a", "#ff4a30", "#2a2a2e"]) : null, this.pick("wear", "what they wear"), this.dial("eyes", "eyes", 0.7, 1.5), this.dial("fat", "how round", 0.8, 1.35), this.dial("voice", "voice", 0, 1, (n) => (n < 0.25 ? "deep" : n < 0.6 ? "normal" : n < 0.85 ? "high" : "tiny"))].filter(Boolean); }
  place() {
    const { place } = this.getLook(), own = this.isDesk ? "my wallpaper" : "a picture";
    return [
      choices("where it is", CHOICES.place.map(([name, text]) => [name, name === "picture" ? own : text]), place, async (name) => { this.change({ place: name }); this.draw(); }),
      place === "picture" && !this.isDesk ? row(button("choose a picture", async () => { const file = await pickFile("image/*"); if (!file) return; try { this.setPicture(await smallPicture(file, 1600)); this.say("Only you can see it. It stays in this browser."); } catch { this.say("I can’t open that one. Try a jpg or png."); } })) : null,
      this.pick("light", "light"), this.pick("weather", "weather"),
      slider("camera", this.getLook().view, { low: 32, high: 72, start: PLAIN.view, step: 1, show: (n) => (n < 42 ? "low" : n < 55 ? "normal" : n < 65 ? "high" : "from above"), input: (value) => this.change({ view: value }) }),
    ].filter(Boolean);
  }
  play() {
    const { prefs, somebody } = this, words = make("textarea", { className: "input", rows: 3, value: prefs.words, placeholder: "kon, keyboard, whatever you like", ariaLabel: "Your own words" });
    words.addEventListener("input", () => this.setPrefs({ words: words.value.slice(0, 2000) }));
    return [
      note("Who is allowed to come up. The tour doesn’t listen to this, it has its own rules."),
      make("div", { className: "chips" }, ...Object.entries(somebody).map(([name, text]) => { const chip = button(text, () => { const off = prefs.off.includes(name); this.setPrefs({ off: off ? prefs.off.filter((one) => one !== name) : [...prefs.off, name] }); chip.setAttribute("aria-pressed", String(off)); }, { pressed: !prefs.off.includes(name) }); return chip; })),
      heading("your own words"), note("For “spell words”. Leave it empty and you get mine."), words,
      heading("how wild it gets"), slider("shaking", prefs.shake, { low: 0, high: 1, start: 1, step: 100, show: (n) => (n === 0 ? "off" : `${Math.round(n * 100)}%`), input: (value) => this.setPrefs({ shake: value }) }),
      choices("how good it looks", [["auto", "by itself"], ["light", "light"], ["normal", "normal"], ["best", "best"]], prefs.quality, (value) => this.setPrefs({ quality: value })), note("“By itself” leaves things out when it gets slow."),
    ];
  }
  sound() {
    const { prefs } = this;
    return [choices("music", NAMES, prefs.song, (value) => this.setPrefs({ song: value })), note("“By itself” goes with the place. It gets busier when you’re doing well."), slider("music", prefs.music, { start: 0.45, input: (value) => this.setPrefs({ music: value }) }), slider("everything else", prefs.loud, { start: 0.9, input: (value) => this.setPrefs({ loud: value }) }), this.pick("click", "keys")];
  }
}
