import { setControls, rumble } from "../controls.js";
import "../site.js";
import { Actor } from "../suck/actor.js";
import { Bits } from "../suck/bits.js";
import { buildLand, groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import { freshLook } from "../suck/looks.js";
import { loadThing } from "../suck/models.js";
import * as noise from "../suck/noise.js";
import { button, choices, heading, make, note, recall, remember, row, slider, toggle } from "../suck/panel.js";
import { loadKit } from "../suck/person.js";
import { QUALITY, Stage } from "../suck/stage.js";
import { RAPIER, World } from "../suck/world.js";
import { Fork } from "./fork.js";
import { Guest, keptModels, TYPES } from "./guests.js";

const find = (selector) => document.querySelector(selector);
const V = THREE.Vector3;
const { clamp, lerp, degToRad } = THREE.MathUtils;
const canvas = find("canvas"), area = find(".stage"), panel = find(".panel"), hud = find(".hud"), status = find("[data-message]"), hint = find(".hud__hint");
const touch = matchMedia("(pointer: coarse)").matches;
const FORK = new V(0, 0, 13);
// Any closer and the slingshot is in the way.
const nearest = () => (game.open === "models" && game.chosen ? 0.35 : 0.86);
const tell = (text) => { status.textContent = text; };
let hintUntil = 0;
const say = (text, seconds = 3.5) => { hint.textContent = text; hint.hidden = false; hintUntil = performance.now() + seconds * 1000; };

// The two people who are always here. Both are free to use.
const PAIR = {
  one: { name: "the man", spot: { x: -1.1, z: 0, yaw: 0, size: 1, move: "idle" }, look: { ...freshLook("male"), face: [1, 0.1, 0.15], hair: "short04", hairColour: "#3a2113", browColour: "#2d1c12", stubble: 0.35, beardColour: "#3a2113", outfit: "male_casualsuit04", shirt: "#31465c", legsAmount: 0, shoes: "shoes02", eyes: "green", muscle: 0.6, height: 0.2, shape: { "jaw-bones": 0.25, "nose-width": 0.1, "cheek-bones": 0.2 } } },
  two: { name: "the woman", spot: { x: 1.1, z: 0, yaw: 0, size: 1, move: "idle" }, look: { ...freshLook("female"), skin: 3, face: [0.1, 1, 0.1], hair: "braid01", hairColour: "#1d120c", browColour: "#120b08", outfit: "female_casualsuit01", shirt: "#c2452d", shoes: "shoes05", eyes: "brown", lips: "#8a3a3a", lipsAmount: 0.35, shape: { "cheek-bones": 0.25, "lip-bottom": 0.2 } } },
};
const MOVES = [["idle", "stand"], ["idle_talking", "talk"], ["wave", "wave"], ["dance", "dance"], ["laugh", "laugh"], ["jacks", "jumping jacks"], ["mickey", "bounce"], ["robot", "robot"]];
const SHOTS = { stone: { size: 0.1, weight: 1300, stuff: "stone", colour: "#8b877e" }, rubber: { size: 0.14, weight: 420, bounce: 0.85, colour: "#c23b22" }, steel: { size: 0.085, weight: 3200, stuff: "metal", colour: "#d5d8dc", metal: 1 } };

let stage, land, world, kit, bits, fork, loaded;
const models = [], balls = [];
const aim = { x: 0, y: 0, back: 0, on: false, by: "" };
const eye = { yaw: 0.05, pitch: 0.03, zoom: 1, yawNow: 0.05, pitchNow: 0.03, zoomNow: 1 };
const game = { begun: false, open: "", chosen: null, looking: false, shot: recall("shot", "stone"), sky: recall("sling-sky", "day") };

// ---- the two people
class Model extends Actor {
  constructor(world, kit, id, { name, spot, look }) {
    super(world, kit);
    Object.assign(this, { id, name, home: look, spot: { ...spot, ...recall(`sling-${id}`, {}) } });
  }
  async open() { await this.dress({ ...this.home, size: this.spot.size }); this.place(); }
  place() {
    if (this.ragdoll) this.stand();
    this.getting = 0;
    if (this.look.size !== this.spot.size) { this.person.reshape({ size: this.spot.size }); this.fitCapsule(); }
    this.teleport(new V(this.spot.x, groundAt(this.spot.x, this.spot.z) + 0.02, this.spot.z));
    this.speed.set(0, 0, 0);
    this.yaw = degToRad(this.spot.yaw);
    this.animator.play(this.spot.move);
  }
  hit(thing) {
    const v = thing.was.clone(), fast = v.length();
    if (this.ragdoll || fast < 5) return;
    const spot = new V().copy(thing.body.translation());
    this.flop(v.clone().multiplyScalar(Math.min(0.3, thing.mass / 30)).add(new V(0, 1.6, 0)), 2);
    // The part that got hit goes first, and the rest follows.
    const [first] = [...this.ragdoll.parts].sort((a, b) => spot.distanceTo(a.body.translation()) - spot.distanceTo(b.body.translation()));
    const now = first.body.linvel();
    first.body.setLinvel({ x: now.x + v.x * 0.3, y: now.y + v.y * 0.3 + 1, z: now.z + v.z * 0.3 }, true);
    world.bits.burst(spot, 16, { speed: 2.4, up: 1.6, spread: 0.15, colour: [0.85, 0.8, 0.72], size: 0.14, grow: 0.8, life: 0.5 });
    noise.punch?.();
    rumble(0.8);
  }
  onStand() { this.yawGoal = degToRad(this.spot.yaw); this.walking = this.at.distanceTo(new V(this.spot.x, this.at.y, this.spot.z)) > 0.5; }
  save() { remember(`sling-${this.id}`, this.spot); }
  update(delta) {
    if (!this.look || !this.collider) return;
    if (!this.updateRagdoll(delta)) {
      const dx = this.spot.x - this.at.x, dz = this.spot.z - this.at.z, gap = Math.hypot(dx, dz);
      // Knocked away, they walk back to where you put them.
      if (this.walking && gap < 0.15) this.walking = false;
      const goal = this.walking ? Math.atan2(dx, dz) : degToRad(this.spot.yaw), pace = this.walking && this.getting === 0 ? Math.min(1.35, gap * 2 + 0.3) * Math.sqrt(this.spot.size) : 0;
      this.yaw += Math.atan2(Math.sin(goal - this.yaw), Math.cos(goal - this.yaw)) * Math.min(1, delta * 5);
      this.speed.x = Math.sin(this.yaw) * pace;
      this.speed.z = Math.cos(this.yaw) * pace;
      this.speed.y -= 9.81 * delta;
      this.move(delta);
      this.animator.play(pace > 0.1 ? "walk" : this.spot.move, { speed: pace > 0.1 ? pace / 1.15 / Math.sqrt(this.spot.size) : 1 });
    }
    this.pose(delta);
    this.person.live(delta, world.time, this.speed.length());
  }
}

// ---- shooting
const makeBall = () => {
  const kind = SHOTS[game.shot], mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(kind.size, 5), new THREE.MeshPhysicalMaterial({ color: kind.colour, roughness: kind.metal ? 0.18 : 0.75, metalness: kind.metal ?? 0, clearcoat: game.shot === "rubber" ? 0.4 : 0 }));
  if (game.shot === "stone") { const p = mesh.geometry.attributes.position, v = new V(); for (let i = 0; i < p.count; i += 1) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); v.multiplyScalar(1 + 0.07 * Math.sin(n.x * 5 + 1) * Math.cos(n.y * 4) + 0.04 * Math.sin(n.z * 11 + n.x * 7)); p.setXYZ(i, v.x, v.y, v.z); } mesh.geometry.computeVertexNormals(); }
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};
const loadBall = () => { loaded?.removeFromParent(); loaded = makeBall(); fork.fits(SHOTS[game.shot].size); fork.add(loaded); };
const launchSpeed = (pull) => 7 + pull * 31;

const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }), 40);
dots.frustumCulled = false;
dots.visible = false;
const showPath = () => {
  dots.visible = aim.on;
  if (!aim.on) return;
  const spot = fork.localToWorld(fork.pouchAt.clone()), speed = fork.way.multiplyScalar(launchSpeed(fork.pull)), matrix = new THREE.Matrix4(), step = 0.035;
  let count = 0, time = 0;
  // Dots move along the path, so it's clear which way it goes.
  const shift = (performance.now() / 500) % 1;
  for (let i = 0; i < 40; i += 1) {
    time = (i + shift) * step;
    const at = spot.clone().addScaledVector(speed, time).setY(spot.y + speed.y * time - 4.905 * time * time);
    if (at.y < groundAt(at.x, at.z) || time > 1.3) break;
    const size = 1 - (i / 40) * 0.65;
    matrix.makeScale(size, size, size).setPosition(at);
    dots.setMatrixAt(count, matrix);
    count += 1;
  }
  dots.count = count;
  dots.instanceMatrix.needsUpdate = true;
};

const fire = () => {
  if (!aim.on) return;
  aim.on = false;
  if (aim.back < 0.12) { fork.held = false; fork.goal = null; return; }
  const from = fork.localToWorld(fork.pouchAt.clone()), { pull, way } = fork.release(), kind = SHOTS[game.shot], mesh = loaded;
  loaded = null;
  mesh.removeFromParent();
  const ball = world.addBody(mesh, [RAPIER.ColliderDesc.ball(kind.size)], from, { weight: kind.weight, bounce: kind.bounce ?? 0.25, stuff: kind.stuff ?? "wood", label: "ball" });
  ball.body.setLinvel(way.multiplyScalar(launchSpeed(pull)), true);
  ball.body.setAngvel({ x: -14, y: Math.random() * 4 - 2, z: 0 }, true);
  balls.push(ball);
  if (balls.length > 25) world.remove(balls.shift());
  noise.boing(1.6);
  noise.swing();
  rumble(0.4 + pull * 0.6);
  setTimeout(loadBall, 420);
};

const pull = (x, y, back) => { Object.assign(aim, { x: clamp(x, -1, 1), y: clamp(y, -1, 1), back: clamp(back, 0, 1), on: true }); };

// ---- models
const everyone = () => [...models];
const choose = (model) => { game.chosen = model; if (game.open === "models") renderPanel(); };
const freeSpot = () => { for (let i = 0; i < 24; i += 1) { const x = ((i % 7) - 3) * 1.7 * (i % 2 ? 1 : -1), z = -4 - Math.floor(i / 7) * 2.4; if (!models.some(({ spot }) => Math.hypot(spot.x - x, spot.z - z) < 1.3)) return { x, z }; } return { x: 0, z: -12 }; };

const bringIn = async (files) => {
  const list = [...files], mains = list.filter(({ name }) => TYPES.includes(name.toLowerCase().split(".").pop()));
  if (!mains.length) { say(`I can open ${TYPES.join(", ")} files.`, 6); return; }
  for (const main of mains) {
    say(`opening ${main.name}…`, 60);
    const parts = [main, ...list.filter((file) => !mains.includes(file))], entry = { id: crypto.randomUUID(), when: Date.now(), name: main.name.replace(/\.[^.]+$/, "").slice(0, 40), files: await Promise.all(parts.map(async (file) => ({ name: file.name, data: await file.arrayBuffer() }))), spot: { ...freeSpot(), yaw: 0, size: 1, tilt: 0, falls: true } };
    let guest;
    try { guest = await Guest.open(world, entry); } catch (problem) { console.warn(problem); say(`I can’t open ${main.name}. If it came with other files, pick them all at once.`, 8); continue; }
    models.push(guest);
    choose(guest);
    say(`${guest.name} is in.`);
    noise.place();
    await guest.save().catch(() => say("It’s in, but there’s no room to keep it on this device.", 6));
  }
  if (game.open !== "models") show("models");
};
const askForFiles = () => { const input = make("input", { type: "file", multiple: true, accept: [...TYPES, "bin", "mtl", "png", "jpg", "jpeg", "webp", "tga"].map((type) => `.${type}`).join(",") }); input.addEventListener("change", () => bringIn(input.files)); input.click(); };

const resetAll = () => { for (const model of models) model.place(); for (const ball of balls.splice(0)) world.remove(ball); };

// ---- panels
const PANELS = {
  models() {
    const { chosen } = game, parts = [
      row(button("[ import a model ]", askForFiles, { main: true }), button("stand everyone up", resetAll)),
      note(`You can also drop files on the picture. ${TYPES.join(", ")} all work. They stay on this device.`),
      choices("who", models.map((model, i) => [i, model.name]), models.indexOf(chosen), (i) => choose(models[i])),
    ];
    if (!chosen) return [...parts, note("Pick one to move it, or click on it.")];
    const { spot } = chosen, change = (part) => { Object.assign(spot, part); chosen.place(); }, done = () => Promise.resolve(chosen.save()).catch(() => {});
    parts.push(
      heading(chosen.name), slider("size", spot.size, { low: 0.2, high: 4, start: 1, show: (n) => `${n.toFixed(2)}×`, input: (size) => change({ size }), done }), slider("turn", spot.yaw, { low: -180, high: 180, start: 0, step: 1, show: (n) => `${n}°`, input: (yaw) => change({ yaw }), done }),
      slider("left and right", spot.x, { low: -15, high: 15, start: 0, step: 10, show: (n) => `${n.toFixed(1)} m`, input: (x) => change({ x }), done }), slider("near and far", -spot.z, { low: -9, high: 45, start: 4, step: 10, show: (n) => `${(n + FORK.z).toFixed(1)} m`, input: (z) => change({ z: -z }), done }),
    );
    if (chosen.isGuest) {
      parts.push(choices("which way is up", [[0, "fine as it is"], [-90, "lay it back"], [90, "lay it forward"], [180, "upside down"]], spot.tilt, (tilt) => { change({ tilt }); done(); }), row(toggle("falls over", spot.falls, (falls) => { change({ falls }); done(); })));
      if (chosen.clips.length) parts.push(choices("movement", [...chosen.clips.map((clip, i) => [i, clip.name || `no. ${i + 1}`]), [-1, "none"]], spot.clip, (clip) => { chosen.play(clip); done(); }));
      parts.push(row(button("remove it", async () => { models.splice(models.indexOf(chosen), 1); game.chosen = null; await chosen.remove(); renderPanel(); say("Removed."); })));
    } else parts.push(choices("doing", MOVES, spot.move, (move) => { change({ move }); done(); }));
    return parts;
  },
  place: () => [
    choices("time", [["day", "day"], ["sunset", "sunset"], ["cloudy", "cloudy"], ["night", "night"]], game.sky, (sky) => { game.sky = sky; remember("sling-sky", sky); stage.setSky(sky); }),
    choices("ball", Object.keys(SHOTS).map((name) => [name, name]), game.shot, (shot) => { game.shot = shot; remember("shot", shot); loadBall(); }),
    choices("picture", Object.keys(QUALITY).map((name) => [name, name]), stage.quality, (quality) => { remember("sling-quality", quality); stage.setQuality(quality); land.setGrass(stage.level.grass); layOut(); }),
    row(toggle("sound", !noise.isMuted(), (on) => noise.mute(!on)), button("clear the balls", () => { for (const ball of balls.splice(0)) world.remove(ball); })),
  ],
};
const renderPanel = () => {
  const scroll = panel.querySelector(".panel__body")?.scrollTop ?? 0, body = make("div", { className: "panel__body" }, ...PANELS[game.open]().flat(9));
  panel.replaceChildren(make("div", { className: "panel__top" }, make("h2", {}, game.open), row(button("[ done ]", shut, { main: true }))), body);
  body.scrollTop = scroll;
};
const layOut = () => {
  stage.resize();
  const w = area.clientWidth, h = area.clientHeight, wide = w > 760;
  if (game.open) stage.camera.setViewOffset(w, h, wide ? panel.offsetWidth / 2 : 0, wide ? 0 : h * 0.27, w, h); else stage.camera.clearViewOffset();
};
const show = (name) => { if (game.open === name) { shut(); return; } game.open = name; aim.on = false; fork.held = false; fork.goal = null; panel.hidden = false; renderPanel(); layOut(); noise.click(); panel.querySelector("button").focus({ preventScroll: true }); };
const shut = () => { if (!game.open) return; game.open = ""; eye.zoom = Math.max(eye.zoom, nearest()); panel.hidden = true; layOut(); canvas.focus({ preventScroll: true }); };

// ---- mouse, fingers, keys and controllers
const wireUp = () => {
  addEventListener("pointerdown", noise.wake, { capture: true });
  addEventListener("keydown", noise.wake, { capture: true });
  const fingers = new Map(), ray = new THREE.Raycaster(), flat = new THREE.Plane(new V(0, 1, 0), 0);
  let drag = null;
  const pointTo = (event) => { const box = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), stage.camera); return ray.ray; };
  const modelUnder = (event) => { const { origin, direction } = pointTo(event), hit = world.look(origin, direction, 90), owner = hit?.owner; return owner?.person && models.includes(owner.person) ? owner.person : owner?.guest ?? null; };

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => {
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!game.begun) return;
    if (fingers.size === 2) { if (drag?.kind === "pull") { aim.on = false; fork.held = false; fork.goal = null; } drag = { kind: "look", gap: 0 }; return; }
    const start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    if (event.button !== 0 || game.looking) { drag = { kind: "look", ...start }; return; }
    if (game.open === "models") {
      const model = modelUnder(event);
      if (model) { choose(model); flat.constant = -groundAt(model.spot.x, model.spot.z); const at = pointTo(event).intersectPlane(flat, new V()); drag = { kind: "move", model, dx: at ? model.spot.x - at.x : 0, dz: at ? model.spot.z - at.z : 0, ...start }; return; }
    }
    drag = game.open ? { kind: "look", ...start } : { kind: "pull", ...start };
  });
  canvas.addEventListener("pointermove", (event) => {
    const was = fingers.get(event.pointerId);
    if (!was || !drag) return;
    const dx = event.clientX - was.x, dy = event.clientY - was.y;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (drag.kind === "look") {
      const part = 1 / fingers.size;
      eye.yaw -= dx * 0.0055 * part;
      eye.pitch = clamp(eye.pitch + dy * 0.004 * part, -0.12, 1.2);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], gap = Math.hypot(a.x - b.x, a.y - b.y); if (drag.gap) eye.zoom = clamp((eye.zoom * drag.gap) / gap, nearest(), 4); drag.gap = gap; }
    } else if (drag.kind === "pull") {
      const size = Math.min(area.clientHeight, 900) * 0.42, x = (event.clientX - drag.x) / size, y = (event.clientY - drag.y) / size;
      pull(x * 0.9, y * 0.62 - 0.12, Math.hypot(x, y));
    } else if (drag.kind === "move") {
      const at = pointTo(event).intersectPlane(flat, new V());
      if (!at) return;
      Object.assign(drag.model.spot, { x: clamp(at.x + drag.dx, -15, 15), z: clamp(at.z + drag.dz, -45, 9) });
      drag.moved = true;
      drag.model.place();
    }
  });
  for (const ending of ["pointerup", "pointercancel"]) canvas.addEventListener(ending, (event) => {
    fingers.delete(event.pointerId);
    if (!drag || (drag.id !== undefined && drag.id !== event.pointerId)) return;
    if (drag.kind === "pull") { if (ending === "pointerup") fire(); else { aim.on = false; fork.held = false; fork.goal = null; } }
    if (drag.kind === "move" && drag.moved) { Promise.resolve(drag.model.save()).catch(() => {}); renderPanel(); }
    if (!fingers.size) drag = null;
  });
  canvas.addEventListener("wheel", (event) => { event.preventDefault(); eye.zoom = clamp(eye.zoom * (1 + clamp(event.deltaY / 100, -1, 1) * 0.12), nearest(), 4); }, { passive: false });

  const keys = new Set(), MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && game.open) { event.preventDefault(); shut(); return; }
    if (!game.begun || event.metaKey || event.ctrlKey || event.altKey || (event.target !== canvas && event.target !== document.body)) return;
    if (MOVE[event.code]) keys.add(event.code);
    else if (event.code === "Space" || event.code === "Enter") { if (!event.repeat) keys.add("fire"); }
    else if (event.code === "KeyR") resetAll();
    else if (event.code === "KeyM") show("models");
    else if (event.code === "KeyP") show("place");
    else return;
    event.preventDefault();
  });
  addEventListener("keyup", (event) => { keys.delete(event.code); if ((event.code === "Space" || event.code === "Enter") && keys.delete("fire") && aim.by === "keys") { fire(); aim.by = ""; } });
  addEventListener("blur", () => { keys.clear(); if (aim.by === "keys") { aim.on = false; aim.by = ""; fork.held = false; fork.goal = null; } });

  const pad = { x: 0, y: 0, force: 0 };
  const isOn = () => game.begun && !game.open;
  setControls({
    back: () => { if (game.open) shut(); else find('.bar a[href="./"]').focus({ focusVisible: true }); },
    aim: { isOn, usedPad() {}, move(x, y) { pad.x = clamp(pad.x + x * 1.2, -1, 1); pad.y = clamp(pad.y + y * 1.2, -1, 1); }, press() { aim.by = "pad"; pad.force = 0; }, push(force) { pad.force = force; }, release() { if (aim.by === "pad") { fire(); aim.by = ""; } }, resize(by) { eye.zoom = clamp(eye.zoom * (1 - by * 0.02), nearest(), 4); }, leave() { find("[data-panel]").focus({ focusVisible: true }); } },
  });
  // Arrows and sticks keep their aim between shots.
  const steady = { x: 0, y: 0.05, back: 0 };
  wireUp.update = (delta) => {
    if (game.open) return;
    for (const key of keys) if (MOVE[key]) { steady.x = clamp(steady.x - MOVE[key][0] * delta * 0.55, -1, 1); steady.y = clamp(steady.y - MOVE[key][1] * delta * 0.45, -1, 1); }
    if (keys.has("fire")) { if (aim.by !== "keys") { aim.by = "keys"; steady.back = 0; } steady.back = Math.min(1, steady.back + delta * 0.9); }
    if (aim.by === "pad") { steady.back = lerp(steady.back, Math.max(0.15, pad.force), Math.min(1, delta * 4)); pull(-pad.x, -pad.y, steady.back); }
    else if (aim.by === "keys") pull(steady.x, steady.y, steady.back);
    else steady.back = 0;
  };

  for (const type of ["dragenter", "dragover"]) area.addEventListener(type, (event) => { event.preventDefault(); area.classList.add("is-over"); });
  for (const type of ["dragleave", "drop"]) area.addEventListener(type, () => area.classList.remove("is-over"));
  area.addEventListener("drop", (event) => { event.preventDefault(); if (!game.begun) begin(); bringIn(event.dataTransfer.files); });
  for (const element of document.querySelectorAll("[data-panel]")) element.addEventListener("click", () => show(element.dataset.panel));
  find("[data-look]").addEventListener("click", (event) => { game.looking = !game.looking; event.currentTarget.setAttribute("aria-pressed", String(game.looking)); canvas.focus({ preventScroll: true }); });
  find("[data-reset]").addEventListener("click", () => { resetAll(); canvas.focus({ preventScroll: true }); });
  find("[data-full]").addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else find(".frame").requestFullscreen?.().catch(() => {}); });
  new ResizeObserver(layOut).observe(area);
};

// ---- every frame
let last = 0, frames = 0, spent = 0;
const placeCamera = (real) => {
  const ease = 1 - Math.exp(-real * 9);
  eye.yawNow = lerp(eye.yawNow, eye.yaw - (aim.on ? aim.x * aim.back * 0.12 : 0), ease);
  eye.pitchNow = lerp(eye.pitchNow, eye.pitch, ease);
  eye.zoomNow = lerp(eye.zoomNow, eye.zoom * (aim.on ? 1 + aim.back * 0.08 : 1), ease);
  const { camera } = stage, floor = groundAt(FORK.x, FORK.z);
  // Close up it looks at the people, far out it goes round the whole scene.
  const { chosen } = game, focus = game.open === "models" && chosen ? new V(chosen.spot.x, groundAt(chosen.spot.x, chosen.spot.z) + 1, chosen.spot.z) : new V(0, floor + 1.55, 5);
  placeCamera.at ??= focus.clone();
  placeCamera.at.lerp(focus, 1 - Math.exp(-real * 5));
  const wanted = game.open === "models" && chosen ? 6.5 : 13.2;
  placeCamera.far = lerp(placeCamera.far ?? wanted, wanted, 1 - Math.exp(-real * 5));
  const far = placeCamera.far * eye.zoomNow, c = Math.cos(eye.pitchNow);
  camera.position.set(placeCamera.at.x + Math.sin(eye.yawNow) * c * far, placeCamera.at.y + 0.5 + Math.sin(eye.pitchNow) * far, placeCamera.at.z + Math.cos(eye.yawNow) * c * far);
  camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.3);
  camera.lookAt(placeCamera.at);
  const fov = area.clientWidth < area.clientHeight ? 58 : 36;
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
};
const frame = (now) => {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  const real = clamp((now - last) / 1000, 0.001, 0.1), delta = Math.min(real, 0.045);
  last = now;
  frames += 1; spent += real;
  if (spent > 1.5 && game.begun) { const each = (spent / frames) * 1000; frames = spent = 0; const { scale } = stage; if (each > 24 && scale > 0.55) stage.scale = Math.max(0.55, scale - 0.12); else if (each < 14 && scale < 1) stage.scale = Math.min(1, scale + 0.06); if (stage.scale !== scale) layOut(); }
  wireUp.update(real);
  if (aim.on) fork.pullTo(aim.x, aim.y, aim.back);
  fork.update(delta);
  loaded?.position.copy(fork.pouchAt);
  showPath();
  for (const model of models) model.update(delta);
  world.step(delta);
  bits.update(delta, stage.camera, canvas.height);
  land.update(delta, new V(0, -99, 0));
  placeCamera(real);
  stage.aimSun(new V(0, 3, 2));
  noise.keep("wind", 0.014, 320 + Math.sin(now / 3100) * 90);
  stage.render(real);
  if (now > hintUntil) hint.hidden = true;
};

const begin = () => {
  noise.wake();
  game.begun = true;
  find("[data-intro]").hidden = true;
  find(".mark").hidden = true;
  hud.hidden = false;
  canvas.focus({ preventScroll: true });
  say(touch ? "Drag down and let go to shoot. Two fingers look around." : "Drag back and let go to shoot. Right drag looks around.", 7);
};

const dressPlace = async () => {
  const on = (x, z, up = 0.02) => new V(x, groundAt(x, z) + up, z);
  await Promise.all([
    world.spawn("crate", on(3.4, 12.4), { yaw: 0.3 }), world.spawn("crate", on(3.5, 11.4), { yaw: -0.1 }), world.spawn("cask", on(-3.2, 12.2)), world.spawn("barrel", on(-8.4, -8)), world.spawn("barrel", on(-7.6, -8.6)), world.spawn("bench", on(8.6, -7), { yaw: -0.5 }),
    world.spawn("planter", on(-9.5, 2), { yaw: 1.5 }), world.spawn("planter", on(9.5, 2), { yaw: 1.6 }), world.spawn("table", on(-10.5, -4.5), { yaw: 0.9 }), world.spawn("cask", on(7.6, -10)),
  ]);
  const model = await loadThing("street_lamp_01"), box = new THREE.Box3().setFromObject(model), tall = box.max.y - box.min.y;
  for (const [x, z] of [[-13, -13], [13, -13], [-13, 9], [13, 9]]) {
    const lamp = new THREE.Group().add(model.clone()), light = new THREE.PointLight("#ffc98a", 0, 30, 1.6);
    lamp.children[0].position.y = -box.min.y;
    light.position.y = tall * 0.9;
    light.userData.power = 70;
    stage.lamps.push(light);
    lamp.add(light);
    world.addBody(lamp, [RAPIER.ColliderDesc.cylinder(tall / 2, 0.11).setTranslation(0, tall / 2, 0)], on(x, z, 0), { fixed: true, label: "lamp", stuff: "metal" });
  }
};

const start = async () => {
  tell("Loading the place…");
  stage = new Stage(canvas);
  stage.setQuality(recall("sling-quality", touch ? "medium" : "high"));
  bits = new Bits(stage.scene);
  const people = loadKit();
  people.catch(() => {});
  await stage.setSky(game.sky);
  land = await buildLand(stage);
  kit = await people;
  world = await World.create(stage, land, bits);
  fork = new Fork();
  fork.position.copy(FORK).setY(groundAt(FORK.x, FORK.z));
  stage.scene.add(fork, dots);
  world.physics.createCollider(RAPIER.ColliderDesc.cylinder(0.6, 0.13).setTranslation(FORK.x, fork.position.y + 0.6, FORK.z));
  loadBall();
  tell("Loading the models…");
  for (const [id, about] of Object.entries(PAIR)) { const model = new Model(world, kit, id, about); await model.open(); models.push(model); }
  await dressPlace();
  stage.setSky(game.sky);
  for (const entry of await keptModels()) await Guest.open(world, entry).then((guest) => models.push(guest)).catch((problem) => console.warn(entry.name, problem));
  wireUp();
  frame(performance.now());
  tell("");
  const go = find("[data-go]");
  go.disabled = false;
  go.addEventListener("click", begin);
  go.focus({ preventScroll: true });
};
if (new URLSearchParams(location.search).has("test")) window.sling = { models, balls, game, aim, eye, get fork() { return fork; }, get world() { return world; }, get stage() { return stage; }, get kit() { return kit; }, pull, fire, show, shut, bringIn, resetAll, THREE };
start().catch((problem) => {
  console.error(problem);
  const canDraw = Boolean(document.createElement("canvas").getContext("webgl2"));
  tell(!canDraw || !window.DecompressionStream ? "This browser can’t run this one. Try a newer one." : "Something didn’t load. Check your internet, then try again.");
  if (canDraw) status.append(" ", button("[ try again ]", () => location.reload()));
});
