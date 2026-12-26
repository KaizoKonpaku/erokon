// What a room looks like on the screen: names over heads, points, buttons and panels.
import * as THREE from "../suck/lib/three.js";
import { setQuiet } from "../site.js";
import * as noise from "../suck/noise.js";
import { button, choices, heading, make, note, recall, remember, row, toggle } from "../suck/panel.js";
import { QUALITY } from "../suck/stage.js";
import { animalLook, KINDS } from "./animals.js";
import { SHAPES } from "./flight.js";
import { bundles, library, pickFiles, readModel, TYPES } from "./library.js";
import { MOST } from "./net.js";
import { launchSpeed, SHOTS } from "./shots.js";
import { LAYOUTS } from "./targets.js";
import { fromModel, surprise } from "./sorts.js";
import { freshThing, KINDS_OF_THINGS, THINGS } from "./things.js";
import { cleanName, Room, SKIES, WAYS } from "./together.js";

const { clamp } = THREE.MathUtils;
const QUICK = ["hi", "ha ha", "nice shot", "over here", "again", "sorry"];
const HOME = /^(localhost$|127\.|\[::1\]$)/.test(location.hostname);
const KEYS = [["run about", "WASD, arrows", "left stick"], ["look and aim", "mouse", "right stick"], ["pull, let go to shoot", "hold the mouse or enter", "right trigger"], ["stop pulling", "right click", "left trigger"], ["shove someone", "F, right click", "left trigger"], ["jump", "space", "bottom button"], ["run fast", "shift", "press left stick"], ["roll out of the way", "Z", "left shoulder"], ["climb in, load someone", "E", "left button"], ["next thing to shoot", "Q, or 1 to 9", "top button"], ["next shape", "R", "press right stick"], ["say something", "T", ""], ["dance", "G", "right shoulder"], ["fall over", "X", "right button"], ["who I am", "C", "d-pad up"], ["this room", "tab, esc", "menu"]];

export class RoomView extends Room {
  build() {
    super.build();
    const { hud, area, inputs } = this;
    this.bars = { tools: hud.querySelector(".hud__tools"), shapes: hud.querySelector(".hud__shapes"), gauge: hud.querySelector(".hud__power") };
    hud.querySelector(".hud__menu").replaceChildren(...[["room", "room"], ["me", "me"]].map(([name, label]) => button(label, () => this.show(name))), button("say", () => this.openTalk()), button("leave", () => this.leave()));
    this.time = make("p", { className: "board__time", hidden: true });
    this.list = make("ol", { className: "board__list" });
    this.lines = make("div", { className: "board__lines", role: "log", ariaLabel: "What just happened" });
    hud.querySelector(".hud__score").replaceWith(make("div", { className: "board" }, this.time, this.list, this.lines));
    this.huge = make("p", { className: "hud__big", role: "status", hidden: true });
    this.cross = make("span", { className: "hud__cross", ariaHidden: "true" });
    this.use = make("p", { className: "hud__use", hidden: true });
    this.names = make("div", { className: "labels" });
    this.tags = new Map();
    this.makeTalk();
    this.makeFingers();
    hud.append(this.cross, this.use, this.huge, this.talk, this.fingers);
    hud.before(this.names, this.stick);
    area.classList.add("is-room");
    this.panels = { room: () => this.roomPanel(), me: () => this.mePanel(), closed: () => [note(this.why), row(button("[ back to the start ]", () => this.leave(), { main: true }))] };
    this.onLost = (why) => { if (this.why) return; this.huge.hidden = true; this.why = why === "gone" ? "Whoever made this room left, so it’s closed." : why === "away" ? "Whoever made this room sent you away." : "The connection to the room was lost."; this.show("closed"); };
    inputs.onUnlock = () => { if (!this.game.open && !this.typing && !this.touch) this.say("Click the picture to look around again.", 3); };
  }

  // ---- buttons for fingers
  makeFingers() {
    const { inputs, canvas, area } = this;
    this.stick = make("div", { className: "stick", hidden: true, ariaHidden: "true" }, make("span"));
    inputs.onStick = (spot) => {
      this.stick.hidden = !spot;
      if (!spot) return;
      const box = canvas.getBoundingClientRect(), dx = spot.x - spot.fromX, dy = spot.y - spot.fromY, far = Math.min(1, 52 / Math.max(1, Math.hypot(dx, dy)));
      this.stick.style.transform = `translate(${spot.fromX - box.left}px, ${spot.fromY - box.top}px)`;
      this.stick.firstElementChild.style.transform = `translate(${dx * far}px, ${dy * far}px)`;
    };
    // Every button works while it's held. Dragging from the big one aims at the same time.
    const finger = (name, text, extra = "") => {
      const element = make("button", { type: "button", className: `button ${extra}`, tabIndex: -1 }, text);
      let last = null;
      element.addEventListener("pointerdown", (event) => { event.preventDefault(); element.setPointerCapture(event.pointerId); inputs.press(name, "finger"); inputs.usesTouch = true; last = { x: event.clientX, y: event.clientY }; });
      element.addEventListener("pointermove", (event) => { if (!last || name !== "act") return; inputs.turn((event.clientX - last.x) * 1.5, (event.clientY - last.y) * 1.5); last = { x: event.clientX, y: event.clientY }; });
      for (const ending of ["pointerup", "pointercancel", "lostpointercapture"]) element.addEventListener(ending, () => { last = null; inputs.release(name, "finger"); });
      element.addEventListener("contextmenu", (event) => event.preventDefault());
      return element;
    };
    this.useButton = finger("use", "get in", "fingers__use");
    this.fingers = make("div", { className: "fingers fingers--room" }, this.useButton, finger("second", "shove"), finger("roll", "roll"), finger("jump", "jump"), finger("act", "pull", "fingers__pull"));
    if (this.touch) { area.dataset.touch = ""; inputs.usesTouch = true; }
    canvas.addEventListener("pointerdown", (event) => { if (event.pointerType === "mouse") delete area.dataset.touch; else area.dataset.touch = ""; });
  }

  // ---- talking
  makeTalk() {
    const input = make("input", { type: "text", className: "input", maxLength: 80, placeholder: "say something", ariaLabel: "say something", autocomplete: "off", enterKeyHint: "send" });
    const send = (text) => { this.chat(this.me.id, text); this.closeTalk(); };
    this.talk = make("form", { className: "hud__say", hidden: true, on: { submit: (event) => { event.preventDefault(); send(input.value); }, keydown: (event) => { if (event.key === "Escape") { event.preventDefault(); this.closeTalk(); } event.stopPropagation(); } } },
      make("div", { className: "chips" }, ...QUICK.map((text) => button(text, () => send(text)))), make("div", { className: "joined" }, input, make("button", { type: "submit", className: "button button--main" }, "[ say it ]")));
    this.talk.input = input;
  }
  openTalk() { if (this.game.open) this.shut(); this.typing = true; this.talk.hidden = false; this.talk.input.value = ""; this.talk.input.focus({ preventScroll: true }); }
  closeTalk() { this.typing = false; this.talk.hidden = true; this.canvas.focus({ preventScroll: true }); }

  // ---- points, and what just happened
  tell(text) {
    const line = make("p", {}, text);
    this.lines.append(line);
    while (this.lines.children.length > 4) this.lines.firstElementChild.remove();
    setTimeout(() => line.remove(), 6500);
  }
  big(text, seconds) {
    this.huge.replaceChildren(make("span", {}, text));
    this.huge.hidden = false;
    clearTimeout(this.hugeTimer);
    this.hugeTimer = setTimeout(() => { this.huge.hidden = true; }, seconds * 1000);
  }
  changed() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame(() => {
      this.waiting = false;
      const { round, me } = this, hearts = round.on && round.mode === "last", all = [...this.players.values()].sort((a, b) => (hearts ? b.hearts - a.hearts : 0) || b.points - a.points || a.id - b.id);
      this.list.replaceChildren(...all.map((player) => make("li", { className: `${player === me ? "is-me" : ""}${player.out ? " is-out" : ""}` }, make("span", {}, player.name), make("b", {}, hearts ? "♥".repeat(player.hearts) || "out" : String(player.points)))));
      if (this.game.open === "room") this.renderPanel();
    });
  }

  renderBar() {
    const { bars: { tools, shapes }, me, hud } = this, open = Boolean(this.game.open), look = () => this.canvas.focus({ preventScroll: true });
    if (!me) return;
    tools.hidden = open || me.out;
    tools.replaceChildren(...this.ammoKeys.map((key) => { const label = key === "me" ? "me" : key.startsWith("crew") ? this.crew[Number(key.slice(4))].name : key; return button(label, () => { this.pick(key); look(); }, { pressed: this.ammo === key, title: `shoot ${this.nameOf(key)}` }); }));
    const on = tools.querySelector('[aria-pressed="true"]');
    if (on) tools.scrollLeft = on.offsetLeft - (tools.clientWidth - on.offsetWidth) / 2;
    shapes.hidden = tools.hidden || !["me", "model"].includes(me.load);
    hud.classList.toggle("has-shapes", !shapes.hidden);
    if (!shapes.hidden) shapes.replaceChildren(...Object.keys(SHAPES).map((name) => button(name, () => { this.setShape(name); look(); }, { pressed: me.shape.name === name })));
  }

  // ---- every frame
  draw() {
    const { stage: { camera }, area, me, inputs, round, bars: { gauge } } = this, w = area.clientWidth, h = area.clientHeight, now = performance.now(), used = new Set(), { sling } = me;
    for (const player of this.all) {
      const { runner } = player, talking = now < player.wordsTill;
      if (player.out && !runner.lying) continue;
      if (player === me && !talking) continue;
      const head = runner.headAt(), far = head.distanceTo(camera.position), spot = head.setY(head.y + 0.36 * clamp(runner.tall / 1.75, 0.4, 2)).project(camera);
      if (spot.z > 1 || Math.abs(spot.x) > 1.15 || Math.abs(spot.y) > 1.2 || far > 60) continue;
      let tag = this.tags.get(player.id);
      if (!tag) { tag = make("p", { className: "tag" }, make("span", { className: "tag__words" }), make("b")); this.tags.set(player.id, tag); this.names.append(tag); }
      const [said, name] = tag.children, text = `${player.name}${round.on && round.mode === "last" ? ` ${"♥".repeat(player.hearts)}` : ""}`;
      if (said.textContent !== player.words) said.textContent = player.words;
      if (name.textContent !== text) name.textContent = text;
      said.hidden = !talking;
      name.hidden = player === me;
      tag.classList.toggle("is-far", far > 20);
      tag.style.transform = `translate(${(((spot.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - spot.y) / 2) * h).toFixed(1)}px) translate(-50%, -100%)`;
      used.add(player.id);
    }
    for (const [id, tag] of this.tags) if (!used.has(id)) { tag.remove(); this.tags.delete(id); }

    if (me.out !== this.wasOut) { this.wasOut = me.out; this.renderBar(); }
    const pulling = sling.aim.on && sling.fork.pull > 0.17, open = Boolean(this.game.open);
    gauge.classList.toggle("is-on", pulling);
    if (pulling) { gauge.style.transform = `translate(${(w / 2 + 46).toFixed(0)}px, ${(h / 2 + 20).toFixed(0)}px)`; gauge.style.setProperty("--pull", sling.fork.pull.toFixed(3)); gauge.firstElementChild.textContent = `${Math.round(launchSpeed(sling.fork.pull) * 3.6)} km/h`; }
    this.cross.hidden = open || me.out;
    const offer = open || sling.aim.on ? null : this.offer(), key = inputs.usesPad ? "left button" : "E";
    this.useButton.disabled = !offer;
    this.use.hidden = !offer || inputs.usesTouch;
    if (offer) { const text = `${key} ${offer.text}`; if (this.use.textContent !== text) this.use.textContent = text; const short = offer.text.includes("get out") ? "get out" : offer.text.includes("put") ? "load" : "get in"; if (this.useButton.textContent !== short) this.useButton.textContent = short; }
    const left = round.on && round.mode === "time" ? Math.max(0, Math.ceil((round.ends - this.net.now) / 1000)) : 0, clock = left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : round.on ? WAYS[round.mode] : "";
    this.time.hidden = !clock;
    if (this.time.textContent !== clock) this.time.textContent = clock;
  }

  // ---- panels
  get link() { return `${location.origin}${location.pathname}${this.nearby ? "?nearby" : ""}#${this.net.code}`; }
  async copyLink(element) { try { await navigator.clipboard.writeText(this.link); element.textContent = "[ copied ]"; } catch { this.say(this.link, 20); } }
  async letFriendsIn(element) {
    element.disabled = true;
    element.textContent = "[ making a room… ]";
    try { await this.letIn(); history.replaceState(null, "", `#${this.net.code}`); this.renderPanel(); } catch (problem) { console.warn(problem); element.disabled = false; element.textContent = "[ try again ]"; this.say("I can’t reach the server that connects people right now.", 5); }
  }
  leave() { this.close(); location.replace(location.pathname + location.search); location.reload?.(); }

  roomPanel() {
    const { net, host, me, round, put } = this, online = Boolean(net.code), bots = [...this.players.values()].filter(({ bot }) => bot).length;
    return [
      online && heading(`room ${net.code}`),
      online ? row(button("[ copy the link ]", (event) => this.copyLink(event.currentTarget), { main: true }), navigator.share && button("send it", () => navigator.share({ title: "slingshot", url: this.link }).catch(() => {}))) : host && row(button("[ let friends in ]", (event) => this.letFriendsIn(event.currentTarget), { main: true })),
      host && note(HOME ? "This is the copy on my own computer, so a link to it only works here." : online ? "Anyone with the link drops right in, whatever they play on." : "That makes a link. Anyone who opens it drops right in."),
      host && note("Screens in a room connect straight to each other, so people in it can find out each other’s internet address. Only send the link to friends."),
      heading("who’s here"),
      make("ul", { className: "roll" }, ...[...this.players.values()].map((player) => make("li", {}, make("span", {}, `${player.name}${player === me ? ", that’s me" : player.bot ? ", a bot" : ""}`), host && player !== me && button("send away", () => { if (player.bot) this.away(player.id); else net.kick(player.id); })))),
      host && row(button("add a bot", () => this.addBot(), {}), bots > 0 && button("send the bots away", () => { while (this.dropBot()); })),
      host && this.players.size >= MOST && note(`${MOST} is the most that fit. When a friend comes in, a bot goes.`),
      heading("the game"),
      host ? choices("how to play", Object.entries(WAYS), round.on ? round.mode : this.next ?? "time", (way) => { this.next = way; }) : note("Whoever made the room picks what you play."),
      host && row(button(round.on ? "[ start again ]" : "[ start ]", () => { this.startRound(this.next ?? "time"); this.shut(); }, { main: true }), round.on && button("stop", () => this.startRound("free"))),
      host && choices("time", SKIES.map((name) => [name, name]), this.game.sky, (sky) => this.setPlace({ sky })),
      host && choices("to knock over", LAYOUTS, put, (next) => this.setPlace({ put: next })),
      host && row(toggle("models people bring", this.brought, (brought) => this.setPlace({ brought }))),
      heading("this screen"),
      choices("picture", Object.keys(QUALITY).map((name) => [name, name]), this.stage.quality, (quality) => { remember("sling-quality", quality); this.stage.setQuality(quality); this.land.setGrass(this.stage.level.grass); this.layOut(); }),
      row(toggle("sound", !noise.isMuted(), (on) => setQuiet(!on))),
      make("table", { className: "keys" }, ...KEYS.map(([what, keys, pad]) => make("tr", {}, make("td", {}, what), make("td", {}, keys), make("td", {}, pad)))),
    ];
  }
  // Somebody else from now on.
  async become(look) { const { me } = this; if (!me.runner.standing) { this.say("Wait till you’re back on your feet."); return; } me.runner.letGo(); this.puff(me.runner.middle()); await this.dress(me, look); this.newLook(me, me.look); noise.place(); this.renderPanel(); }
  async bringModel() {
    const [one] = await bundles(await pickFiles());
    if (!one) return;
    this.say(`opening ${one.file}…`, 30);
    try { await readModel(one.files); } catch (problem) { console.warn(problem); this.say(`I can’t open ${one.file}. If it came with other files, pick them all at once.`, 8); return; }
    await this.become(await fromModel(await library.add(one.files, one.name), one.name));
    this.say("");
  }
  mePanel() {
    const { me, crew, round } = this, { runner } = me, name = make("input", { type: "text", className: "input", maxLength: 16, value: me.name, ariaLabel: "my name", autocomplete: "off" }), { sorts } = this, sort = sorts.of(runner.look);
    name.addEventListener("change", () => { const next = cleanName(name.value) || me.name; name.value = me.name = next; remember("sling-name", next); this.net.say({ t: "name", id: me.id, name: next }); this.changed(); });
    return [
      make("label", { className: "field" }, make("span", { className: "field__label" }, "my name"), name),
      row(button("[ change how I look ]", () => { if (round.on) this.say("After this round."); else if (!runner.standing) this.say("Wait till you’re back on your feet."); else { runner.letGo(); this.edit(runner); } }, { main: true }), button("surprise me", () => this.become(surprise(sorts, runner.look)))),
      heading("be someone else"),
      make("div", { className: "chips" }, ...crew.map((one) => button(one.name, () => this.become(one.look))), button("someone new", () => this.become(sorts.person.random())), button("a made up animal", () => this.become(sorts.animal.random(true))), button("a made up thing", () => this.become(sorts.thing.random(true)))),
      make("div", { className: "chips" }, ...Object.entries(KINDS).map(([kind, [label]]) => button(label, () => this.become(animalLook(kind))))),
      ...KINDS_OF_THINGS.map((list) => make("div", { className: "chips" }, ...Object.entries(THINGS).filter(([, [, where]]) => where === list).map(([thing, [label]]) => button(label, () => this.become(freshThing(thing)))))),
      row(button("[ use a model of mine ]", () => this.bringModel(), { main: true })), note(`With bones like a person it moves like one. Anything else gets a face, arms and legs. ${TYPES.join(", ")} all work. Everyone in the room gets a copy, or they couldn’t see you.`),
      heading("do something"),
      make("div", { className: "chips" }, ...sort.tricks.map(([trick, label]) => button(label, () => { remember("sling-emote", trick); this.shut(); runner.letGo(); runner.emote(trick); }))),
    ];
  }
}
