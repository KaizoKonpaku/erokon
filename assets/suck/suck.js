import { setControls } from "../controls.js";
import { playable } from "../loading.js";
import { holdStill, onQuiet, reducedMotion, setQuiet } from "../site.js";
import { Bits } from "./bits.js";
import { Builder } from "./builder.js";
import { TANK } from "./cleanup.js";
import { Contest } from "./contest.js";
import { cleanLook, Editor } from "./editor.js";
import { Crowd } from "./folk.js";
import { Inputs } from "./inputs.js";
import { buildLand, groundAt } from "./land.js";
import * as THREE from "./lib/three.js";
import { EMOTES, freshLook } from "./looks.js";
import * as noise from "./noise.js";
import { besides } from "./opening.js";
import { Pace } from "./pace.js";
import { button, choices, download, focusPanel, heading, make, note, recall, redraw, remember, row, slider, swatches, toggle } from "./panel.js";
import { expect, loadKit } from "./person.js";
import { Player } from "./player.js";
import { SHAPES } from "./soft.js";
import { QUALITY, Stage } from "./stage.js";
import { setUpToys } from "./toys.js";
import { PARTS, STUFFS, THINGS, World } from "./world.js";

const find = (selector) => document.querySelector(selector);
const V = THREE.Vector3;
const canvas = find("canvas"), area = find(".stage"), panel = find(".panel"), hud = find(".hud"), intro = find("[data-intro]"), status = find("[data-message]"), hint = find(".hud__hint"), labels = find(".labels");
const touch = matchMedia("(pointer: coarse)").matches;
const game = { playing: false, open: "", time: 1, slow: false, sky: recall("sky", "day") };
const options = { quality: recall("quality", ""), people: recall("people-count", null), look: recall("look-speed", 1), vacuum: recall("vacuum-size", 1), wind: 1, gravity: 9.81 };

const tell = (text) => { status.textContent = text; };
let toldUntil = 0;
const say = (text, seconds = 3) => { hint.textContent = text; hint.hidden = false; toldUntil = performance.now() + seconds * 1000; };

// ---- getting everything ready
let stage, pace, land, world, kit, inputs, player, crowd, builder, editor, bits, buggy, contest;

const start = async () => {
  tell("Loading the island…");
  stage = new Stage(canvas);
  stage.setQuality(options.quality || (touch ? "medium" : "high"));
  // Whoever picked how it should look keeps it that way.
  const levels = Object.keys(QUALITY), best = levels.indexOf(stage.quality);
  pace = new Pace(stage, layOut, (by) => { const i = levels.indexOf(stage.quality) + by; if (i < 0 || i > best || options.quality) return false; stage.setQuality(levels[i]); land.setGrass(stage.level.grass); if (crowd.want > stage.level.people && options.people === null) crowd.setCount(stage.level.people); return true; });
  bits = new Bits(stage.scene);
  stage.onSky = (name, look) => {
    bits.light.value = { day: 1, sunset: 0.75, cloudy: 0.8, night: 0.16 }[name];
    for (const glow of stage.glows ?? []) glow.material.color.set(look.lamps ? "#fff0cf" : "#8a8478");
    if (world) world.sky = name;
  };
  // All of it at the same time: who you are, the sky and the island.
  const me = recall("me", null) ?? freshLook("male"), people = loadKit();
  people.catch(() => {});
  expect(me).catch(() => {});
  [land] = await Promise.all([buildLand(stage), stage.setSky(game.sky)]);
  tell("Loading people…");
  kit = await people;
  world = await World.create(stage, land, bits);
  world.sky = game.sky;
  inputs = new Inputs(canvas);
  inputs.usesTouch = touch;
  inputs.speed = options.look;
  player = new Player(world, kit, inputs, stage.camera);
  player.vacuum.power = options.vacuum;
  player.teleport(new V(0, groundAt(0, 8) + 0.05, 8));
  player.yaw = Math.PI;
  await player.dress(cleanLook(me, kit.sliders.list));
  const toys = setUpToys(world, stage);
  ({ buggy } = toys);
  for (const part of recall("built", []).slice(0, 1500)) world.build({ ...part, yours: true }).catch(() => {});
  crowd = new Crowd(world, kit, player);
  builder = new Builder(world, player);
  editor = new Editor({ player, kit, panel, stage, close: () => shut() });
  contest = new Contest({ world, player, crowd, bits, say, hud, how: () => (inputs.usesPad ? "hold the right trigger to suck, the left one to shoot it out" : touch || inputs.usesTouch ? "hold act to suck, 2nd to shoot it out" : "hold the left button to suck, the right one to shoot it out"), open: () => { if (game.open !== "clean-up") show("clean-up"); }, refresh: () => { if (game.open === "clean-up") draw("clean-up"); }, shut: () => shut() });
  for (const person of world.people) person.person.floorAt = groundAt;
  player.person.floorAt = groundAt;
  wireUp();
  player.pose(0.016);
  player.orbit = { yaw: 0.4, pitch: 0.07, zoom: 1, toHigh: 0.55, toFar: 5.2, aside: 0, fov: 34 };
  frame(performance.now());
  tell("");
  for (const element of document.querySelectorAll("[data-go]")) element.disabled = false;
  playable();
  // Somebody sent a link to their room.
  const invitedTo = () => location.hash.slice(1);
  const goThere = () => { if (!invitedTo() || invitedTo() === contest.room?.code) return; if (!game.begun) find('[data-go="clean-up"]').click(); contest.meet(invitedTo()); if (game.open !== "clean-up") show("clean-up"); };
  goThere();
  addEventListener("hashchange", goThere);
  // Nobody has to wait for the rest.
  crowd.setCount(options.people ?? stage.level.people);
  await toys.out;
  stage.setSky(game.sky);
  land.sharpen();
};

// ---- panels
const PANELS = {
  "clean-up": () => contest.parts(),
  things: () => {
    const front = (up = 1.2, far = 2.6) => player.at.clone().add(new V(Math.sin(player.eyeYaw) * far, up, Math.cos(player.eyeYaw) * far));
    const soft = (game.softly ??= { shape: "blob", size: 5, softness: 0.6, wobble: 0.7, colour: "#e0457b" });
    const last = () => [...world.softs].findLast((one) => one.yours);
    const live = (part) => { Object.assign(soft, part); const one = last(); if (one && !("size" in part) && !("shape" in part)) { one.feel(soft.softness, soft.wobble); one.mesh.material.color.set(soft.colour); one.mesh.material.sheenColor.set(soft.colour); one.mesh.material.emissive.set(soft.colour); Object.assign(one.options, part); } };
    return [
      heading("squishy things"), note("Jump on them, or hold one with your hands and pull."),
      choices("shape", Object.keys(SHAPES).map((name) => [name, name]), soft.shape, (shape) => live({ shape })),
      slider("size", soft.size, { low: 1, high: 16, start: 5, step: 2, show: (n) => `${n} m`, input: (size) => live({ size }) }), slider("softness", soft.softness, { start: 0.6, input: (softness) => live({ softness }) }), slider("wobble", soft.wobble, { start: 0.7, input: (wobble) => live({ wobble }) }),
      swatches("colour", soft.colour, { colours: ["#e0457b", "#d83a30", "#f0a030", "#35b06a", "#2f6fd0", "#7b3fd0", "#f4f4ef"], input: (colour) => live({ colour }) }),
      row(button("[ drop one in ]", () => {
        const mine = [...world.softs].filter((one) => one.yours);
        if (mine.length >= 8) world.remove(mine[0]);
        const one = world.addSoft({ ...soft, detail: touch ? 9 : soft.size > 9 ? 13 : 11, at: front(2, soft.size * 0.65 + 1.5).toArray() });
        one.yours = true;
        noise.squish(1.2);
      }, { main: true })),
      heading("objects"), make("div", { className: "chips" }, ...Object.entries(THINGS).map(([kind, [, label]]) => button(label, async () => { const extra = [...world.things].filter((thing) => thing.spawned); if (extra.length > 160) world.remove(extra[0]); const thing = await world.spawn(kind, front()); thing.spawned = true; noise.place(); }))),
      heading("tidy up"), row(button("clear what I added", () => { for (const thing of [...world.things]) if (thing.spawned && !thing.stored) world.remove(thing); for (const one of [...world.softs]) if (one.yours) world.remove(one); say("Tidy again."); }), button("bring the buggy here", () => { if (buggy.thing.stored) return; buggy.thing.body.setTranslation(front(1.4, 4), true); buggy.thing.body.setLinvel({ x: 0, y: 0, z: 0 }, true); buggy.thing.body.setAngvel({ x: 0, y: 0, z: 0 }, true); buggy.thing.body.setRotation(new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), player.eyeYaw + 1.57), true); })),
    ];
  },
  moves: () => [
    note("Pick one and the panel closes. G does the last one again."),
    make("div", { className: "chips" }, ...EMOTES.map(([name, label]) => button(label, () => { shut(); player.emote(name); }))),
    heading("silly"), make("div", { className: "chips" }, button("fall over", () => { shut(); player.flop(new V(Math.sin(player.yaw) * 4, 4, Math.cos(player.yaw) * 4)); }), button("everyone dance", () => { shut(); for (const one of crowd.list) if (!one.held && !one.ragdoll) { one.doing = "dance"; one.left = 14; one.animator.play(["dance", "macarena", "twist", "chicken"][Math.floor(Math.random() * 4)]); } }), button("everyone fall over", () => { shut(); for (const one of crowd.list) one.flop(new V(Math.random() * 6 - 3, 4, Math.random() * 6 - 3)); }), button("big bang", () => { shut(); noise.boom(); player.kick = 2; world.blast(player.at.clone().addScaledVector(new V(Math.sin(player.eyeYaw), 0, Math.cos(player.eyeYaw)), 4), 14, 15, player); })),
  ],
  world: () => [
    choices("time", [["day", "day"], ["sunset", "sunset"], ["cloudy", "cloudy"], ["night", "night"]], game.sky, async (sky) => { game.sky = sky; remember("sky", sky); await stage.setSky(sky); }),
    row(toggle("rain", bits.rain.visible, (on) => { bits.rain.visible = on; world.rainy = on; if (on && game.sky === "day") stage.setSky((game.sky = "cloudy")); })),
    slider("wind", options.wind, { high: 3, start: 1, input: (wind) => { options.wind = wind; } }), slider("gravity", options.gravity, { high: 20, start: 9.81, show: (n) => (n < 0.3 ? "none" : n < 2.4 ? `${n.toFixed(1)} moon` : n.toFixed(1)), input: (gravity) => { options.gravity = gravity; world.gravity = gravity; } }),
    slider("speed of time", game.time, { low: 0.05, high: 2, start: 1, show: (n) => `${n.toFixed(2)}×`, input: (time) => { game.time = time; } }),
    slider("people", crowd.want, { high: 30, step: 1, start: stage.level.people, show: (n) => n, input: (n) => { options.people = n; }, done: () => { remember("people-count", options.people); crowd.setCount(options.people); } }),
    slider("vacuum size", player.vacuum.power, { low: 1, high: 5, start: 1, step: 10, show: (n) => `${n.toFixed(1)}×`, input: (power) => { player.vacuum.power = power; remember("vacuum-size", power); } }), note("Above 2 it can pull up what you’ve built, too."),
    heading("settings"), choices("picture", [...Object.keys(QUALITY).map((name) => [name, name])], stage.quality, (quality) => { options.quality = quality; remember("quality", quality); stage.setQuality(quality); land.setGrass(stage.level.grass); land.sharpen(); layOut(); }),
    slider("look speed", options.look, { low: 0.2, high: 3, start: 1, show: (n) => `${n.toFixed(1)}×`, input: (speed) => { options.look = inputs.speed = speed; remember("look-speed", speed); } }),
    row(toggle("sound", !noise.isMuted(), (on) => setQuiet(!on)), button("take me to the middle", () => { shut(); if (player.riding) player.riding.exit(); player.leaveSeat(); player.teleport(new V(0, groundAt(0, 8) + 0.1, 8)); player.speed.set(0, 0, 0); })),
  ],
  build: () => [
    choices("shape", Object.entries(PARTS), builder.shape, (shape) => { builder.shape = shape; builder.reshape(); }),
    ...["width", "height", "length"].map((label, i) => slider(label, builder.size[i], { low: 0.25, high: 10, start: 1, step: 4, show: (n) => `${n} m`, input: (n) => { builder.size[i] = n; builder.reshape(); } })),
    choices("made of", Object.entries(STUFFS).map(([name, { label }]) => [name, label]), builder.stuff, (stuff) => { builder.stuff = stuff; }),
    swatches("colour", builder.colour, { colours: ["#ffffff", "#1c1c1e", "#c23b22", "#e8a90c", "#35b06a", "#19a7a0", "#2f6fd0", "#7b3fd0", "#e0457b", "#8a5a2c"], input: (colour) => { builder.colour = colour; } }),
    row(toggle("stays put", !builder.loose, (on) => { builder.loose = !on; }), toggle("line it up", builder.snap, (on) => { builder.snap = on; })),
    slider("tilt", Math.round((builder.tip * 180) / Math.PI), { low: -90, high: 90, start: 0, step: 1, show: (n) => `${n}°`, input: (n) => { builder.tip = (n * Math.PI) / 180; } }),
    row(button("[ start building ]", () => { player.setTool("build"); shut(); }, { main: true })),
    heading("my build"), note("It’s saved on this device by itself."),
    row(button("save as file", () => download(new Blob([JSON.stringify(world.save())], { type: "application/json" }), "build.json")), button("remove everything I built", () => {
      const before = world.save();
      for (const thing of [...world.things]) if (thing.yours) world.remove(thing);
      builder.save();
      const line = make("p", { className: "panel__note" }, "All gone. ", button("[ bring it back ]", async () => { for (const part of before) await world.build({ ...part, yours: true }); builder.save(); line.remove(); }));
      panel.querySelector(".panel__body").append(line);
    })),
  ],
  photo: () => {
    const { orbit } = player, face = player.person.mood, feel = (label, key) => slider(label, face[key], { start: 0, input: (n) => { face[key] = n; } });
    return [
      note("Drag to turn, scroll to zoom."), row(button("[ take it ]", () => takePhoto(), { main: true })),
      slider("lens", orbit.fov ?? 32, { low: 12, high: 90, step: 1, start: 32, show: (n) => `${n}°`, input: (n) => { orbit.fov = n; } }), slider("height", orbit.toHigh, { low: 0, high: 1.6, start: 0.55, input: (n) => { orbit.toHigh = n; } }),
      slider("freeze time", 1 - game.time, { high: 1, start: 0, input: (n) => { game.time = Math.max(0.0001, 1 - n); } }),
      heading("face"), feel("smile", "smile"), feel("open mouth", "open"), feel("kiss", "kiss"), feel("sad", "sad"), feel("eyebrows up", "up"), feel("frown", "down"), feel("eyes closed", "blink"),
      heading("pose"), make("div", { className: "chips" }, ...EMOTES.map(([name, label]) => button(label, () => player.emote(name)))),
    ];
  },
  help: () => {
    const keys = [["move", "WASD, arrows", "left stick"], ["look", "mouse", "right stick"], ["run", "shift", "press left stick"], ["jump, swim up", "space", "bottom button"], ["punch, grab, suck, build", "left click, enter", "right trigger"], ["drop, shoot out, remove", "right click", "left trigger"], ["use what’s near", "E", "left button"], ["change tool", "Q, or 1 2 3", "top button"], ["fly", "F", "left shoulder"], ["dance", "G", "right shoulder"], ["fall over", "X", "right button"], ["duck, go down", "Z", ""], ["turn a piece", "R", "press right stick"], ["slow motion", "T", "d-pad left"], ["camera", "V, scroll", "view"], ["character", "C", "d-pad up"], ["things", "tab", "d-pad down"], ["photo", "P", "d-pad right"], ["this list", "H, esc", "menu"]];
    return [make("table", { className: "keys" }, make("thead", {}, make("tr", {}, ...["", "keys", "controller"].map((text) => make("th", {}, text)))), make("tbody", {}, ...keys.map((line) => make("tr", {}, ...line.map((text) => make("td", {}, text)))))), note("On a phone, the left side of the picture walks and the right side looks around."), row(button("[ keep playing ]", () => shut(), { main: true }), button("my character", () => show("character")), button("the clean-up", () => show("clean-up")))];
  },
};
const draw = (name) => redraw(panel, make("div", { className: "panel__top" }, make("h2", {}, name), row(button("[ done ]", () => shut(), { main: true }))), make("div", { className: "panel__body" }, ...PANELS[name]().flat(9).filter(Boolean)));

// The picture slides over to make room for a panel, or for the page it all starts with.
const shift = { x: 0, y: 0, zoom: 1, toX: 0, toY: 0, toZoom: 1 };
const layOut = () => {
  stage.resize();
  const open = Boolean(game.open), wide = area.clientWidth > 760, beside = besides(area, intro);
  shift.toX = stage.shiftX = !game.begun ? beside.x : open && wide ? panel.offsetWidth / 2 : 0;
  shift.toY = !game.begun ? beside.y : open && !wide ? area.clientHeight * 0.27 : 0;
  // On a phone that takes the bottom half, so the person gets smaller to fit above it.
  shift.toZoom = game.begun ? (game.open === "character" && !wide ? 0.54 : 1) : beside.isBelow ? 0.6 : 1;
  slide(shift.begun ? 0 : Infinity);
  shift.begun = true;
};
const slide = (real) => {
  const { camera } = stage, ease = 1 - Math.exp(-real * 8), w = area.clientWidth, h = area.clientHeight;
  for (const [now, to] of [["x", "toX"], ["y", "toY"], ["zoom", "toZoom"]]) shift[now] = THREE.MathUtils.lerp(shift[now], shift[to], ease);
  camera.zoom = shift.zoom;
  if (Math.abs(shift.x) + Math.abs(shift.y) < 0.5 && !shift.toX && !shift.toY) camera.clearViewOffset(); else camera.setViewOffset(w, h, shift.x, shift.y, w, h);
};

// From in front of you round to behind you, where you play from.
let flight = null;
const takeOff = () => {
  const { camera } = stage, way = camera.getWorldDirection(new V());
  flight = { time: 0, side: 0, from: seenFrom(camera, way) };
};
const seenFrom = ({ position }, way) => {
  const x = position.x - player.at.x, z = position.z - player.at.z, far = Math.hypot(x, z);
  return { round: Math.atan2(x, z), far, high: position.y - player.at.y, look: position.clone().addScaledVector(way, far).sub(player.at) };
};
const fly = (real) => {
  flight.time += real / 1.6;
  if (flight.time >= 1) { flight = null; return; }
  const { camera } = stage, { from } = flight, to = seenFrom(camera, camera.getWorldDirection(new V())), t = THREE.MathUtils.smootherstep(flight.time, 0, 1), { lerp } = THREE.MathUtils;
  let turn = to.round - from.round;
  // It keeps going the way it started, even when both ways are as long.
  flight.side ||= Math.atan2(Math.sin(turn), Math.cos(turn)) < 0 ? -1 : 1;
  while (turn * flight.side < 0) turn += Math.PI * 2 * flight.side;
  while (Math.abs(turn) > Math.PI * 2) turn -= Math.PI * 2 * flight.side;
  const round = from.round + turn * t, far = lerp(from.far, to.far, t), x = player.at.x + Math.sin(round) * far, z = player.at.z + Math.cos(round) * far;
  camera.position.set(x, Math.max(groundAt(x, z) + 0.3, player.at.y + lerp(from.high, to.high, t) + Math.sin(Math.PI * t) * 0.9), z);
  camera.lookAt(from.look.clone().lerp(to.look, t).add(player.at));
};

const show = (name, who) => {
  if (game.open === name && !who) { shut(); return; }
  if (game.open) shut(true);
  if (name === "character" && (player.ragdoll || player.held || player.riding)) { say("Get up first."); return; }
  game.open = name;
  game.playing = false;
  contest.pause(true);
  inputs.on = false;
  inputs.clear();
  document.exitPointerLock?.();
  player.letGoSoft();
  panel.hidden = false;
  area.dataset.panel = name;
  hud.inert = true;
  hint.hidden = true;
  if (name === "character") {
    player.leaveSeat();
    player.emoting = null;
    player.vacuum.show(false);
    if (!who) player.animator.play(player.look.idle);
    editor.open(who ?? player);
  } else {
    if (name === "photo") { game.wasTime = game.time; player.orbit = { yaw: 0.3, pitch: 0.05, zoom: 1, toHigh: 0.55, toFar: 4, aside: 0 }; }
    draw(name);
  }
  layOut();
  focusPanel(panel);
  noise.click();
};

const shut = (switching = false) => {
  if (!game.open) return;
  if (game.open === "character") { editor.shut(); player.vacuum.show(player.tool === "vacuum"); }
  if (game.open === "photo") { player.orbit = null; game.time = game.wasTime ?? 1; for (const key of Object.keys(player.person.mood)) player.person.mood[key] = 0; }
  const was = game.open;
  game.open = "";
  if (was === "clean-up") contest.wasShut();
  if (switching !== true) contest.pause(false);
  delete area.dataset.panel;
  panel.hidden = true;
  hud.inert = false;
  layOut();
  if (switching === true) return;
  game.playing = true;
  inputs.on = true;
  canvas.focus({ preventScroll: true });
};

const takePhoto = () => {
  stage.render(0);
  canvas.toBlob((blob) => { if (blob) download(blob, "suck.png"); }, "image/png");
  noise.shutter();
  area.classList.remove("is-flashing");
  void area.offsetWidth;
  area.classList.add("is-flashing");
};

// ---- buttons, fingers and controllers
const wireUp = () => {
  addEventListener("pointerdown", noise.wake, { capture: true });
  addEventListener("keydown", noise.wake, { capture: true });
  for (const element of document.querySelectorAll("[data-panel]")) element.addEventListener("click", () => show(element.dataset.panel));
  for (const element of document.querySelectorAll("[data-tool]")) element.addEventListener("click", () => { if (element.dataset.tool === "build" && player.tool === "build") show("build"); else { player.setTool(element.dataset.tool); noise.click(); } canvas.focus({ preventScroll: true }); });
  const showTool = () => { for (const element of document.querySelectorAll("[data-tool]")) element.setAttribute("aria-pressed", String(element.dataset.tool === player.tool)); area.dataset.tool = player.tool; };
  player.onTool = showTool;
  player.onSay = say;
  player.onEdit = (person) => show("character", person);
  player.onRumble = (strength) => { for (const pad of navigator.getGamepads?.() ?? []) pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: 160, strongMagnitude: strength, weakMagnitude: strength * 0.6 })?.catch(() => {}); };
  player.vacuum.onTank = (count) => { find("[data-tank]").textContent = contest.isOn ? ` (${count}/${TANK})` : count ? ` (${count})` : ""; };
  showTool();

  for (const element of document.querySelectorAll("[data-hold]")) {
    const name = element.dataset.hold;
    element.addEventListener("pointerdown", (event) => { event.preventDefault(); element.setPointerCapture(event.pointerId); inputs.press(name, "finger"); });
    for (const ending of ["pointerup", "pointercancel", "lostpointercapture"]) element.addEventListener(ending, () => inputs.release(name, "finger"));
    element.addEventListener("contextmenu", (event) => event.preventDefault());
  }
  const stick = find(".stick");
  inputs.onStick = (spot) => {
    stick.hidden = !spot;
    if (!spot) return;
    const box = area.getBoundingClientRect(), far = Math.min(1, 52 / (Math.hypot(spot.x - spot.fromX, spot.y - spot.fromY) || 1));
    stick.style.transform = `translate(${spot.fromX - box.left}px, ${spot.fromY - box.top}px)`;
    stick.firstElementChild.style.transform = `translate(${(spot.x - spot.fromX) * far}px, ${(spot.y - spot.fromY) * far}px)`;
  };
  if (touch) area.dataset.touch = "";
  canvas.addEventListener("pointerdown", (event) => { if (event.pointerType !== "mouse") area.dataset.touch = ""; else delete area.dataset.touch; });

  // In the editor a click without dragging picks the part under it.
  let pressed = null;
  canvas.addEventListener("pointerdown", (event) => { pressed = { x: event.clientX, y: event.clientY, time: performance.now() }; });
  canvas.addEventListener("pointerup", (event) => {
    if (game.open !== "character" || !pressed || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 6 || performance.now() - pressed.time > 400) return;
    const box = canvas.getBoundingClientRect();
    editor.tap(event.clientX - box.left, event.clientY - box.top);
  });
  canvas.addEventListener("wheel", (event) => { if (game.playing && player.tool === "build" && event.shiftKey) builder.nextStuff(); }, { passive: true });

  for (const element of document.querySelectorAll("[data-go]")) element.addEventListener("click", () => {
    noise.wake();
    if (!reducedMotion.matches) takeOff();
    player.orbit = null;
    intro.hidden = true;
    hud.hidden = false;
    game.begun = true;
    layOut();
    if (element.dataset.go !== "play") show(element.dataset.go);
    else { game.playing = inputs.on = true; canvas.focus({ preventScroll: true }); say(touch ? "left side to walk, right side to look" : "click the picture to look around with the mouse", 6); }
  });
  onQuiet((value) => noise.mute(value));

  const closing = () => { if (game.open) shut(); else if (game.begun) find(".bar__home").focus({ focusVisible: true }); else find(".bar__home").click(); };
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && game.open) { event.preventDefault(); shut(); }
    if (event.target.matches?.("input")) return;
    if (game.open === "character" && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) editor.step(editor.ahead, editor.past); else editor.step(editor.past, editor.ahead); }
  });
  const nothing = () => {};
  setControls({ back: closing, aim: { isOn: () => game.playing, move: nothing, press: nothing, push: nothing, release: nothing, resize: nothing, leave: nothing, usedPad: nothing } });
  new ResizeObserver(layOut).observe(area);
  addEventListener("pagehide", () => { editor.keepMine(); });
  holdStill(canvas, () => stage.render(0));
};

const shortcuts = () => {
  const { hit } = { hit: (name) => inputs.hit(name) };
  if (hit("character")) show("character");
  else if (hit("things")) show(player.tool === "build" ? "build" : "things");
  else if (hit("photo")) show("photo");
  else if (hit("menu") || hit("help")) show("help");
  if (hit("hands")) player.setTool("hands");
  if (hit("vacuum")) player.setTool("vacuum");
  if (hit("build")) player.setTool("build");
  if (hit("tool")) player.setTool({ hands: "vacuum", vacuum: "build", build: "hands" }[player.tool]);
  if (hit("slow") && !contest.isOn) { game.slow = !game.slow; say(game.slow ? "slow motion" : "normal speed", 1.2); }
  if (hit("quiet")) setQuiet(!noise.isMuted());
  if (hit("use") && player.tool !== "build") player.use();
  if (hit("turn") && player.tool !== "build" && !player.carrying) player.use(true);
};

// What E would do right now, and what people are saying.
let nextHint = 0;
const showHints = (now) => {
  if (now > toldUntil && now > nextHint) {
    nextHint = now + 120;
    let text = "";
    if (game.playing && !player.ragdoll) {
      const key = inputs.usesPad ? "left button" : inputs.usesTouch ? "use" : "E", other = inputs.usesPad ? "right stick" : "R";
      if (player.held === "cannon") text = "jump to fire";
      else if (player.riding) text = `${key} to get out`;
      else if (player.seat) text = `${key} to stand up`;
      else if (player.carrying) text = inputs.usesTouch ? "tap act to throw it" : `click to throw it, ${key} to drop it`;
      else if (player.tool === "build") text = `${PARTS[builder.shape]}, ${STUFFS[builder.stuff].label}. click to place, right click to remove, E for the next shape, R to turn, tab for more`;
      else { const near = player.findNear(); if (near) text = `${key} to ${near.text}${near.more ? `, ${other} to ${near.more}` : ""}`; }
    }
    hint.textContent = text;
    hint.hidden = !text;
  }
  const spot = new V(), w = area.clientWidth, h = area.clientHeight, seen = new Set();
  for (const one of [...(crowd?.list ?? []), ...contest.pops]) {
    if (!one.words || one.held) continue;
    one.headAt(spot);
    spot.y += 0.32 * one.person.scale.x;
    const far = spot.distanceTo(stage.camera.position);
    spot.project(stage.camera);
    if (spot.z > 1 || far > 26) continue;
    one.label ??= make("p", { className: "label", style: one.colour ? `background: ${one.colour}; color: #fff; font-weight: 700` : "" });
    if (one.label.textContent !== one.words.text) one.label.textContent = one.words.text;
    if (!one.label.parentElement) labels.append(one.label);
    one.label.style.transform = `translate(-50%, -100%) translate(${((spot.x + 1) / 2) * w}px, ${((1 - spot.y) / 2) * h}px)`;
    seen.add(one.label);
  }
  for (const label of [...labels.children]) if (!seen.has(label)) label.remove();
};

// ---- every frame
let last = 0, nextBird = 4000;
const frame = (now) => {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  // Next to the page it starts with, half as many pictures are plenty.
  if (!game.begun && now - last < 30) return;
  const real = Math.min(0.1, Math.max(0.001, (now - last) / 1000)), delta = Math.min(0.045, real) * (contest.isHeld ? 0.0001 : contest.isOn ? 1 : game.time * (game.slow ? 0.2 : 1));
  last = now;
  if (game.begun) pace.tick(real);
  inputs.read(real);
  if (game.playing) shortcuts();
  for (const person of world.people) { person.person.wind = options.wind * (bits.rain.visible ? 1.6 : 1); person.person.floorAt ??= groundAt; }
  if (!game.begun && !reducedMotion.matches) player.orbit.yaw += Math.cos(now / 4200) * 0.075 * real;
  player.update(delta, real);
  if (flight) fly(real);
  slide(real);
  crowd?.update(delta);
  builder?.update(inputs);
  world.step(delta);
  contest.step(delta);
  bits.update(delta, stage.camera, canvas.height);
  land.shared.wind.value = options.wind;
  land.update(delta, player.at);
  stage.aimSun(player.orbit?.who ? player.orbit.who.at : player.at);
  const height = stage.camera.position.y, shore = Math.max(0, 1 - Math.max(0, height) / 30);
  noise.keep("sea", 0.05 + 0.1 * shore * Math.min(1, Math.hypot(player.at.x, player.at.z) / 110), 420 + Math.sin(now / 2400) * 160);
  noise.keep("wind", 0.012 * options.wind + Math.min(0.12, player.speed.length() * 0.0045), 320 + Math.sin(now / 3100) * 90 + player.speed.length() * 14);
  noise.keep("rain", bits.rain.visible ? 0.07 : 0);
  if (world.radio) noise.musicFrom(world.radio.stored ? 3 : world.radio.mesh.position.distanceTo(stage.camera.position));
  if (now > nextBird) { nextBird = now + 2500 + Math.random() * 9000; if (game.sky === "night") noise.cricket(); else if (!bits.rain.visible) noise.bird(); }
  stage.render(real);
  showHints(now);
  inputs.end();
};

if (new URLSearchParams(location.search).has("test")) window.suck = { game, get stage() { return stage; }, get world() { return world; }, get player() { return player; }, get crowd() { return crowd; }, get editor() { return editor; }, get builder() { return builder; }, get inputs() { return inputs; }, get buggy() { return buggy; }, get land() { return land; }, get contest() { return contest; }, kit: () => kit, show, shut, THREE, noise, groundAt, freshLook, options };

const trouble = (problem) => {
  console.error(problem);
  playable();
  const canDraw = Boolean(document.createElement("canvas").getContext("webgl2"));
  tell(!canDraw || !window.DecompressionStream ? "This browser can’t run this one. Try a newer one." : "Something didn’t load. Check your internet, then try again.");
  if (canDraw) status.append(" ", button("[ try again ]", () => location.reload()));
};
start().catch(trouble);
