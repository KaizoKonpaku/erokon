import { setControls, rumble } from "../controls.js";
import { playable } from "../loading.js";
import { holdStill, onQuiet, reducedMotion, setQuiet } from "../site.js";
import { Bits } from "../suck/bits.js";
import { Editor } from "../suck/editor.js";
import { buildLand, groundAt } from "../suck/land.js";
import * as THREE from "../suck/lib/three.js";
import { freshLook } from "../suck/looks.js";
import { loadThing } from "../suck/models.js";
import * as noise from "../suck/noise.js";
import { besides } from "../suck/opening.js";
import { Pace } from "../suck/pace.js";
import { button, choices, focusPanel, heading, make, note, recall, redraw, remember, row, slider, toggle } from "../suck/panel.js";
import { expect, loadKit } from "../suck/person.js";
import { QUALITY, Stage } from "../suck/stage.js";
import { lampLights } from "../suck/toys.js";
import { RAPIER, World } from "../suck/world.js";
import { AnimalEditor } from "./animal-editor.js";
import { animalLook, KINDS } from "./animals.js";
import { FLIES, Poser, SHAPES, shapeNamed, smooth } from "./flight.js";
import { Fork } from "./fork.js";
import { Guest } from "./guests.js";
import { Joints } from "./joints.js";
import { bundles, keptModels, library, pickFiles, TYPES } from "./library.js";
import { ALL, FORK_ONLY, IN_FLIGHT, Model, PAST_FORK } from "./people.js";
import { cleanCode } from "./net.js";
import { Replay } from "./replay.js";
import { launchSpeed, linesOf, makeBall, Path, SHOTS, TRAILS } from "./shots.js";
import { Show } from "./show.js";
import { fromModel, makeSorts, sortOf, surprise } from "./sorts.js";
import { LAYOUTS, Targets } from "./targets.js";
import { FigureEditor } from "./figure-editor.js";
import { ThingEditor } from "./thing-editor.js";
import { freshThing, KINDS_OF_THINGS, THINGS } from "./things.js";

const find = (selector) => document.querySelector(selector);
const V = THREE.Vector3;
const { clamp, lerp, degToRad } = THREE.MathUtils;
const canvas = find("canvas"), area = find(".stage"), panel = find(".panel"), hud = find(".hud"), status = find("[data-message]"), hint = find(".hud__hint"), intro = find("[data-intro]"), bar = find(".hud__tools"), shapesBar = find(".hud__shapes"), gauge = find(".hud__power"), again = find("[data-replay]");
const touch = matchMedia("(pointer: coarse)").matches;
const FORK = new V(0, 0, 13);
// Any closer and the slingshot is in the way.
const nearest = () => ((game.open === "models" && game.chosen) || game.open === "pose" ? 0.35 : 0.86);
const MOST = 8;
const tell = (text) => { status.textContent = text; };
let hintUntil = 0;
const say = (text, seconds = 3.5) => { hint.textContent = text; hint.hidden = false; hintUntil = performance.now() + seconds * 1000; };

// The two people who are always here. Both are free to use.
const PAIR = {
  one: { name: "the man", spot: { x: -1.1, z: 0, yaw: 0, size: 1, move: "idle" }, look: { ...freshLook("male"), face: [1, 0.1, 0.15], hair: "short04", hairColour: "#3a2113", browColour: "#2d1c12", stubble: 0.35, beardColour: "#3a2113", outfit: "male_casualsuit04", shirt: "#31465c", legsAmount: 0, shoes: "shoes02", eyes: "green", muscle: 0.6, height: 0.2, shape: { "jaw-bones": 0.25, "nose-width": 0.1, "cheek-bones": 0.2 } } },
  two: { name: "the woman", spot: { x: 1.1, z: 0, yaw: 0, size: 1, move: "idle" }, look: { ...freshLook("female"), skin: 3, face: [0.1, 1, 0.1], hair: "braid01", hairColour: "#1d120c", browColour: "#120b08", outfit: "female_casualsuit01", shirt: "#c2452d", shoes: "shoes05", eyes: "brown", lips: "#8a3a3a", lipsAmount: 0.35, shape: { "cheek-bones": 0.25, "lip-bottom": 0.2 } } },
};
const GUEST_FLIES = [["steady", "steady"], ["tumbling", "tumbling"], ["spinning", "spinning"]];
// Playing with others takes over the whole place.
let room = null;
// Done once everything that comes in later is there too.
let everything = null;
let stage, pace, land, world, kit, sorts, bits, fork, poser, film, targets, joints, replay, editor, editors, post, loaded, inPouch = null, shot = null;
// The editor turns its camera through this.
const desk = { orbit: null };
const models = [], balls = [];
const aim = { x: 0, y: 0, back: 0, on: false, by: "" };
const eye = { yaw: 0.05, pitch: 0.03, zoom: 1, yawNow: 0.05, pitchNow: 0.03, zoomNow: 1 };
const game = { begun: false, open: "", chosen: null, zoo: false, looking: false, shot: recall("shot", "stone"), ammo: recall("sling-ammo", recall("shot", "stone")), then: recall("sling-then", "next"), sky: recall("sling-sky", "day"), follow: recall("sling-follow", true), dodge: recall("sling-dodge", 0.18), put: recall("sling-put", "mix"), part: "" };
const score = { points: 0, shown: 0, row: 0, best: recall("sling-best", 0), far: recall("sling-far", 0) };

// ---- what flying things touch
// Everything in the air that can still knock someone over.
const flyers = new Set();
const setGroups = ({ model, thing }, groups) => { for (const collider of (thing?.gone ? null : thing?.colliders) ?? []) collider.setCollisionGroups(groups); if (model?.ragdoll && !model.thrown) for (const { collider } of model.ragdoll.parts) collider.setCollisionGroups(groups); };
const watchFlyers = (delta) => {
  for (const flyer of flyers) {
    const { model, thing } = flyer, body = (thing?.gone ? null : thing?.body) ?? (model?.isGuest ? null : model?.thing?.body ?? model?.trunk), v = body && new V().copy(body.linvel()), fast = v?.length() ?? 0;
    flyer.time += delta;
    if (thing && !flyer.past && flyer.time > 0.35) { flyer.past = true; setGroups(flyer, IN_FLIGHT); }
    // Too slow to hurt anyone.
    if (!body || flyer.time > 6 || (flyer.time > 0.2 && fast < 4.5)) { setGroups(flyer, ALL); flyers.delete(flyer); continue; }
    const step = v.clone().multiplyScalar(delta);
    for (const person of models) {
      if (person.isGuest || person === model || !person.standing || person.stayPut) continue;
      const touch = person.struckBy(linesOf(flyer), step);
      if (!touch) continue;
      person.hit({ was: v.clone(), mass: thing?.mass ?? model?.person?.mass ?? 72, body, spot: touch.at, limb: touch.name });
      if (model?.flight) model.flight.hit = true;
    }
  }
};

// ---- shooting
const keyOf = (model) => model.key ?? model.entry.id;
const fitPouch = (model) => fork.fits(clamp(model.radius * 0.32, 0.1, 0.24));
// Puts whatever is picked at the bottom into the pouch: a ball, a person or a model you brought.
const reload = () => {
  if (inPouch?.loaded) {
    if (keyOf(inPouch) === game.ammo) { renderBar(); return; }
    inPouch.place(true);
  }
  inPouch = null;
  loaded?.removeFromParent();
  loaded = null;
  const model = models.find((one) => keyOf(one) === game.ammo);
  if (model) { model.load(); inPouch = model; fitPouch(model); }
  else {
    if (!SHOTS[game.ammo]) game.ammo = SHOTS[game.shot] ? game.shot : "stone";
    game.shot = game.ammo;
    loaded = makeBall(game.shot);
    loaded.userData.age = 0;
    fork.fits(SHOTS[game.shot].size);
    fork.add(loaded);
  }
  renderBar();
};
const pick = (key) => { game.ammo = key; remember("sling-ammo", key); if (SHOTS[key]) remember("shot", key); reload(); };
const cycleAmmo = (by = 1) => { const keys = [...Object.keys(SHOTS), ...models.map(keyOf)], i = keys.indexOf(game.ammo); pick(keys[(i + by + keys.length) % keys.length]); };
const setShape = (model, name) => {
  if (model.isGuest) model.spot.flies = name;
  else { model.spot.shape = shapeNamed(name); if (model.loaded) { model.reshape(true); fitPouch(model); } }
  Promise.resolve(model.save()).catch(() => {});
  renderBar();
  if (game.open === "pose") renderPanel();
};
const cycleShape = () => {
  if (!inPouch) { say("Load someone first. Press L, or pick them at the bottom."); return; }
  const names = inPouch.isGuest ? GUEST_FLIES.map(([name]) => name) : Object.keys(SHAPES), now = inPouch.isGuest ? inPouch.spot.flies ?? "steady" : inPouch.spot.shape.name;
  const next = names[(names.indexOf(now) + 1) % names.length];
  setShape(inPouch, next);
  say(`${inPouch.name}: ${next}`, 2);
};
const renderBar = () => {
  if (room) { room.renderBar(); return; }
  bar.hidden = Boolean(game.open);
  bar.replaceChildren(...[...Object.keys(SHOTS).map((name) => [name, name]), ...models.map((model) => [keyOf(model), model.name])].map(([key, label]) => button(label, () => { pick(key); canvas.focus({ preventScroll: true }); }, { pressed: game.ammo === key, title: SHOTS[key] ? `shoot a ${label} ball` : `shoot ${label}` })));
  shapesBar.hidden = !inPouch || Boolean(game.open);
  hud.classList.toggle("has-shapes", !shapesBar.hidden);
  if (shapesBar.hidden) return;
  const guest = inPouch.isGuest, now = guest ? inPouch.spot.flies ?? "steady" : inPouch.spot.shape.name, model = inPouch;
  shapesBar.replaceChildren(...(guest ? GUEST_FLIES : Object.keys(SHAPES).map((name) => [name, name])).map(([name, label]) => button(label, () => { setShape(model, name); canvas.focus({ preventScroll: true }); }, { pressed: now === name })), ...(guest ? [] : [button("look…", () => edit(model))]), button("pose…", () => show("pose")));
};

const dots = new Path();
const showPath = () => {
  dots.visible = aim.on;
  gauge.classList.toggle("is-on", aim.on && aim.back > 0.05);
  const standing = models.filter((model) => !model.isGuest);
  for (const model of standing) model.aimedAt = false;
  if (!aim.on) return;
  const spot = fork.localToWorld(fork.pouchAt.clone()), speed = fork.way.multiplyScalar(launchSpeed(fork.pull));
  dots.show(spot, speed, (at, time) => {
    if (at.y < groundAt(at.x, at.z) || time > 1.3) return true;
    // Whoever is in the way gets nervous.
    for (const model of standing) if (model.standing && Math.hypot(at.x - model.at.x, at.z - model.at.z) < 0.75 && at.y < model.at.y + model.tall + 0.3) model.aimedAt = true;
    return false;
  });
  const { x, y } = spot.project(stage.camera), middle = ((x + 1) / 2) * area.clientWidth, side = clamp(x < 0 ? middle - 210 : middle + 76, 8, area.clientWidth - 145);
  gauge.style.transform = `translate(${side.toFixed(1)}px, ${clamp(((1 - y) / 2) * area.clientHeight, 70, area.clientHeight - 130).toFixed(1)}px)`;
  gauge.style.setProperty("--pull", fork.pull.toFixed(3));
  gauge.firstElementChild.textContent = `${Math.round(launchSpeed(fork.pull) * 3.6)} km/h`;
};

// ---- points
const showScore = () => { find("[data-points]").textContent = Math.round(score.shown); find("[data-row]").textContent = score.row > 1 ? `${score.row} in a row` : ""; find("[data-best]").textContent = score.best ? `best ${score.best}` : ""; };
const addPoints = (points) => {
  score.points += points;
  if (score.points > score.best) { score.best = score.points; remember("sling-best", score.best); }
  const box = find(".hud__score");
  box.classList.remove("is-up");
  void box.offsetWidth;
  box.classList.add("is-up");
};
const countUp = (real) => { if (score.shown === score.points) return; const gap = score.points - score.shown; score.shown = Math.abs(gap) < 1 ? score.points : score.shown + gap * Math.min(1, real * 7); showScore(); };

// ---- the shot in the air
const middleOf = (model) => (model.isGuest ? model.root.position.clone() : model.thing ? new V().copy(model.thing.body.translation()) : model.ragdoll || !model.state ? model.middle() : model.at.clone());
const follow = (what, from, speed) => {
  const { model, ball, thing } = what, body = () => ball?.body ?? thing?.body ?? model.thing?.body ?? model.trunk;
  shot = {
    ...what, time: 0, began: world.time, since: 0, from: from.clone(), way: speed.clone().setY(0).normalize(), hits: new Set(), knocked: 0, near: null, done: false, over: 0, seen: 0, side: 1, wide: model ? model.radius : ball.round,
    where: () => (ball ? ball.mesh.position : middleOf(model)), gone: () => Boolean((ball ?? thing)?.gone), speed: () => { const now = body(); return now ? new V().copy(now.linvel()) : new V(); },
  };
  const mine = shot, colour = ball ? TRAILS[game.shot] : "#ffffff";
  film.trail(() => (mine.gone() || (mine.time > 0.25 && mine.speed().length() < 3) || (mine.over > 0.5) ? null : mine.where()), { colour, wide: ball ? 0.09 : Math.min(0.5, mine.wide * 0.5), long: ball ? 0.32 : 0.45, strong: ball ? 0.7 : 0.4 });
  replay.begin(world.time);
  if (game.follow) film.go(goAlong(mine));
};
// The side with the fewest people standing in front of the camera.
const clearSide = (centre, way, skip = []) => { let sum = 0.01; for (const model of models) { if (skip.includes(model) || model === inPouch) continue; const at = middleOf(model).sub(centre), out = at.x * way.z - at.z * way.x; if (at.length() < 7) sum += Math.sign(out) / (0.5 + Math.abs(out)); } return sum > 0 ? -1 : 1; };
// The camera flies along behind it, then swings round to the side for the hit.
const goAlong = (mine) => (real) => {
  if (mine !== shot && mine.over < 1) return null;
  if (mine.over > 1 || aim.on || game.open) return null;
  const at = mine.where(), { way } = mine, side = new V(way.z, 0, -way.x).multiplyScalar(mine.side), big = Math.min(3, mine.wide);
  if (mine.near) {
    mine.seen += real;
    const centre = mine.near.at, turn = mine.seen * 0.28;
    return { at: centre.clone().addScaledVector(side, 3.7 + big * 0.7 + (mine.near.out ?? 0)).addScaledVector(way, -1.9 + turn * 2.4).setY(centre.y + 0.35 + turn * 0.7), look: centre.clone().lerp(at, mine.hits.size ? 0.45 : 0.3), quick: 7, fov: 40 };
  }
  // Balls are too quick to chase, so the camera only goes along with people and models.
  if (mine.ball) return null;
  return { at: at.clone().addScaledVector(way, -(2.4 + big * 1.5)).addScaledVector(side, 0.5).setY(at.y + 0.75 + big * 0.35), look: at.clone().addScaledVector(way, 2.5), quick: 9, fov: 50, rush: 0.55 };
};
const watchShot = (delta, real) => {
  world.watching = shot ? shot.where() : aim.on ? fork.localToWorld(fork.pouchAt.clone()) : null;
  world.quiet = !shot && !aim.on;
  if (!shot) return;
  const mine = shot, at = mine.where(), v = mine.speed(), fast = v.length();
  mine.time += delta;
  // Just before it reaches someone, everything slows down.
  if (!mine.near && !mine.done && fast > 7) for (const model of models) {
    if (model === mine.model || model.isGuest || !model.standing) continue;
    const centre = middleOf(model), to = centre.clone().sub(at), t = to.dot(v) / (fast * fast);
    if (t < 0 || t > 0.11) continue;
    const miss = to.addScaledVector(v, -t);
    if (Math.hypot(miss.x, miss.z) > 0.55 + mine.wide * 0.6 || Math.abs(miss.y) > model.tall * 0.6 + mine.wide * 0.5) continue;
    mine.near = { model, at: centre, time: mine.time };
    mine.side = clearSide(centre, mine.way, [model, mine.model]);
    if (game.follow) { film.slow(0.7); film.go(goAlong(mine)); }
  }
  if (mine.near?.model && !mine.missed && !mine.hits.size && mine.time - mine.near.time > 0.3) { mine.missed = true; film.pop("so close", middleOf(mine.near.model).setY(mine.near.model.at.y + mine.near.model.tall)); mine.near.model.cheer(); }
  mine.since = mine.hits.size ? mine.since + delta : 0;
  if (!mine.done && ((mine.time > 0.5 && fast < 1.4) || mine.since > 1.7 || mine.time > (mine.ball ? 3 : 5) || mine.gone())) endShot(mine);
  if (mine.done && (mine.over += real) > 1.1) putAway(mine);
};
const putAway = (mine) => {
  if (!mine.done) endShot(mine);
  mine.over = 9;
  replay.keep(mine.hit ?? (mine.near && { at: mine.near.at, time: mine.near.time + mine.began }), mine.near?.model);
  again.disabled = !replay.kept;
  shot = null;
};
const endShot = (mine) => {
  mine.done = true;
  if (!mine.hits.size && !mine.knocked) { score.row = 0; const others = models.filter((model) => !model.isGuest && model !== mine.model && model.standing); if (others.length && !mine.missed) others[Math.floor(Math.random() * others.length)].cheer(); }
  showScore();
  if (!mine.model || mine.gone()) return;
  const at = middleOf(mine.model), far = Math.hypot(at.x - mine.from.x, at.z - mine.from.z);
  if (far < 3) return;
  const best = far > score.far + 0.05;
  if (best) { score.far = far; remember("sling-far", Math.round(far * 10) / 10); }
  film.pop(best ? `${far.toFixed(1)} m, your furthest` : `${far.toFixed(1)} m`, at, { big: best });
};
const wasHit = (model, { spot, fast, head }) => {
  film.ring(spot, { size: 0.4 + Math.min(0.9, fast * 0.03), long: 0.32 });
  film.flash(spot, 3 + fast * 0.22, "#fff2dd");
  film.shake(0.28 + Math.min(0.4, fast * 0.014));
  if (!shot || model === shot.model || shot.hits.has(model)) return;
  if (game.follow) film.slow(0.5);
  if (!shot.near) { shot.near = { model, at: middleOf(model), time: shot.time }; shot.side = clearSide(shot.near.at, shot.way, [model, shot.model]); }
  shot.hit ??= { at: spot.clone(), time: world.time };
  shot.hits.add(model);
  if (shot.hits.size === 1) score.row += 1;
  const many = shot.hits.size, points = (head ? 150 : 100) * many + Math.min(5, score.row - 1) * 20;
  noise.ding(score.row - 1 + (many - 1) * 2);
  addPoints(points);
  film.pop(`${many > 1 ? `${["", "", "double", "triple"][many] ?? `${many} at once`} ` : head ? "headshot " : ""}+${points}`, spot, { big: head || many > 1 });
  film.pop(`${Math.round(fast * 3.6)} km/h`, spot);
  for (const other of models) if (!other.isGuest && other !== model && other !== shot.model) setTimeout(() => other.cheer(), 500 + Math.random() * 700);
};
const wasKnocked = (thing) => { if (!game.begun) return; addPoints(10); if (!shot) return; shot.knocked += 1; if (shot.knocked % 5 === 1) film.pop(shot.knocked > 1 ? `${shot.knocked} things` : "+10", new V().copy(thing.body.translation())); };
const wentBang = (at, people) => { film.pop("boom", at, { big: true }); if (game.follow) film.slow(0.35, 0.22); if (shot) { if (!shot.near || !shot.hits.size) { shot.near = { model: people[0], at: at.clone().setY(at.y + 0.6), time: shot.time, out: 5.5 }; shot.side = clearSide(at, shot.way); } shot.hit ??= { at: at.clone(), time: world.time }; if (game.follow) film.go(goAlong(shot)); } for (const person of people) wasHit(person, { spot: middleOf(person), fast: 14, head: false }); };
// Some of them jump out of the way, if there's time.
const warn = (from, speed) => {
  for (const model of models) if (model.aimedAt && model !== inPouch && Math.random() < game.dodge) {
    const time = Math.hypot(model.at.x - from.x, model.at.z - from.z) / Math.hypot(speed.x, speed.z);
    if (time > 0.38) model.dodgeIn = Math.max(0, time - 0.46);
  }
};

const fire = () => {
  if (!aim.on) return;
  aim.on = false;
  if (aim.back < 0.12) { fork.held = false; fork.goal = null; return; }
  if (!loaded && !inPouch) { fork.held = false; fork.goal = null; reload(); return; }
  const model = inPouch, mesh = loaded, from = fork.localToWorld(fork.pouchAt.clone());
  if (model) { model.settle(); model.holdAt(from.clone(), fork.way); }
  const { pull, way } = fork.release(), kind = SHOTS[game.shot], speed = way.multiplyScalar(launchSpeed(pull));
  warn(from, speed);
  film.kick(2 + pull * 9);
  film.shake(0.1 + pull * 0.22);
  bits.burst(from, 8 + Math.round(pull * 12), { speed: 1.5, up: 0.9, spread: 0.25, colour: [0.86, 0.8, 0.68], alpha: 0.35, size: 0.12, grow: 0.7, life: 0.5 });
  noise.boing(model ? 1.2 : 1.6);
  noise.swing();
  rumble(0.45 + pull * 0.55);
  if (model) {
    inPouch = null;
    const thing = model.launch(speed);
    if (thing) for (const collider of thing.colliders) collider.setCollisionGroups(PAST_FORK);
    flyers.add({ model, thing, time: 0 });
    follow({ model, thing }, from, speed);
    renderBar();
    setTimeout(() => nextUp(model), 700);
    return;
  }
  loaded = null;
  mesh.removeFromParent();
  mesh.scale.setScalar(1);
  const ball = world.addBody(mesh, [RAPIER.ColliderDesc.ball(kind.size)], from, { weight: kind.weight, bounce: kind.bounce ?? 0.25, stuff: kind.stuff ?? "wood", label: "ball" });
  ball.body.setLinvel(speed, true);
  ball.body.setAngvel({ x: -14, y: Math.random() * 4 - 2, z: 0 }, true);
  ball.radius = kind.size;
  for (const collider of ball.colliders) collider.setCollisionGroups(PAST_FORK);
  flyers.add({ thing: ball, time: 0 });
  balls.push(ball);
  if (balls.length > 25) world.remove(balls.shift());
  follow({ ball }, from, speed);
  setTimeout(() => { if (!loaded && !inPouch) reload(); }, 420);
};
// After someone is shot, the next one goes in, unless something else was picked in the meantime.
// They wait until whoever goes in next has stopped flying or falling, for up to five seconds.
const moving = (model) => model.state === "flying" || Boolean(model.ragdoll?.parts.some(({ body }) => new V().copy(body.linvel()).length() > 1.2)) || Boolean(model.isGuest && model.thing && !model.thing.fixed && new V().copy(model.thing.body.linvel()).length() > 0.6);
const nextUp = (fired, waited = 0) => {
  if (replay.playing) { setTimeout(() => nextUp(fired, waited), 300); return; }
  if (inPouch || loaded || game.ammo !== keyOf(fired) || !models.includes(fired)) return;
  const next = game.then === "next" && models.length > 1 ? models[(models.indexOf(fired) + 1) % models.length] : fired;
  if ((moving(fired) || (game.then !== "ball" && (moving(next) || next.ragdoll))) && waited < 6) { setTimeout(() => nextUp(fired, waited + 0.3), 300); return; }
  game.ammo = game.then === "ball" ? game.shot : keyOf(next);
  reload();
};

const pull = (x, y, back) => { Object.assign(aim, { x: clamp(x, -1, 1), y: clamp(y, -1, 1), back: clamp(back, 0, 1), on: true }); };

// ---- models
const choose = (model) => { game.chosen = model; if (game.open === "models") renderPanel(); };
const SPOTS = [0, -2.4, 1.9].flatMap((z) => [2.9, -2.9, 1.5, -1.5, 4.6, -4.6, 0].map((x) => ({ x, z })));
const freeSpot = () => SPOTS.find(({ x, z }) => !models.some(({ spot }) => Math.hypot(spot.x - x, spot.z - z) < 1.25)) ?? { x: Math.random() * 8 - 4, z: -9 };
const puff = (at) => bits.burst(at, 26, { speed: 1.8, up: 1.8, spread: 0.6, colour: [0.92, 0.9, 0.86], alpha: 0.5, size: 0.24, grow: 0.9, life: 0.7 });

// More people, animals and things, as many as fit. Everyone can be changed from head to toe.
const allSorts = (sort) => (sort === "thing" ? KINDS_OF_THINGS.map((list) => Object.entries(THINGS).filter(([, [, where]]) => where === list).map(([name, [label]]) => [label, () => freshThing(name)])) : [...new Set(Object.values(KINDS).map(([, list]) => list))].map((list) => Object.entries(KINDS).filter(([, [, where]]) => where === list).map(([name, [label]]) => [label, () => animalLook(name)])));
const keepPeople = () => remember("sling-people", models.filter(({ added }) => added).map(({ id, first, look }) => ({ id, first, kind: sortOf(look) })));
const newPerson = async (id, first, given, spot = {}) => {
  const sort = sorts.of(given), kept = recall(`sling-look-${id}`, null), look = kept ? sort.clean(kept) : given;
  const model = new Model(world, sort.kit(look), sort === sorts.person ? poser : null, id, { name: first, spot: { ...freeSpot(), yaw: 0, size: look.size ?? 1, move: "idle", ...spot }, look, added: true });
  await model.open();
  return model;
};
const addPerson = async (look = sorts.person.random(), spot = {}) => {
  const people = models.filter((model) => !model.isGuest), pet = sortOf(look) !== "person", word = sorts.of(look).word(look);
  if (people.length >= MOST) { say(`${MOST} is the most that fit. Send someone away first.`); return null; }
  say(pet ? `the ${word} is coming…` : "someone new is coming…", 20);
  let number = pet ? 1 : people.length + 1;
  const named = () => (pet && number === 1 ? `the ${word}` : `${word} ${number}`);
  while (people.some(({ first }) => first === named())) number += 1;
  const model = await newPerson(`p${Date.now().toString(36)}`, named(), look, spot).catch((problem) => { console.warn(problem); return null; });
  if (!model) { say("That didn’t load. Try again."); return null; }
  model.keepLook();
  game.zoo = "";
  if (pet) setTimeout(() => model.say(1, 0.7), 250);
  models.splice(people.length, 0, model);
  keepPeople();
  puff(model.middle());
  noise.place();
  choose(model);
  renderBar();
  say(`${model.name} is here.`);
  return model;
};
const sendAway = async (model) => {
  if (inPouch === model) inPouch = null;
  if (shot?.model === model) shot = null;
  models.splice(models.indexOf(model), 1);
  game.chosen = null;
  puff(model.isGuest ? model.root.position : model.middle());
  if (model.isGuest) await model.remove(); else { model.free(); model.forget(); model.leave(); keepPeople(); }
  renderPanel();
  renderBar();
  say(`${model.name} is gone.`);
};
const newId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
// A model you brought comes alive, or goes back to standing about as it is.
const TILTS = { 0: 0, 90: 90, 180: 180, "-90": 270 };
const wakeUp = async (guest) => {
  const { entry: { name, files }, spot } = guest;
  say(`waking ${name} up…`, 20);
  const model = await library.add(files, name), someone = await addPerson(await fromModel(model, name, { upright: TILTS[spot.tilt] ?? 0 }), { x: spot.x, z: spot.z, yaw: spot.yaw });
  if (!someone) return;
  await sendAway(guest);
  choose(someone);
  say(`${someone.name} is alive.`);
};
const putToSleep = async (model) => {
  const { files, name } = await library.get(model.look.model), { x, z, yaw } = model.spot, guest = await Guest.open(world, { id: newId(), when: Date.now(), name: name || model.name, files, spot: { x, z, yaw, size: 1, tilt: model.look.upright === 270 ? -90 : model.look.upright ?? 0, falls: true } });
  models.push(guest);
  await guest.save().catch(() => {});
  await sendAway(model);
  choose(guest);
  renderBar();
  say(`${guest.name} is a plain model again.`);
};

// Opens the big editor on one of them.
const edit = (model) => { if (game.open === "character") shut(); game.editing = model; editor = editors[sortOf(model.look)]; show("character"); };
class Dresser extends Editor {
  keepMine() { this.who.keepLook?.(); }
}

const bringIn = async (files) => {
  const all = await bundles(files);
  if (!all.length) { if (files.length) say(`I can open ${TYPES.join(", ")} files.`, 6); return; }
  for (const { file, name, files: parts } of all) {
    say(`opening ${file}…`, 60);
    const entry = { id: newId(), when: Date.now(), name, files: parts, spot: { ...freeSpot(), yaw: 0, size: 1, tilt: 0, falls: true } };
    let guest;
    try { guest = await Guest.open(world, entry); } catch (problem) { console.warn(problem); say(`I can’t open ${file}. If it came with other files, pick them all at once.`, 8); continue; }
    models.push(guest);
    choose(guest);
    renderBar();
    say(`${guest.name} is in.`);
    noise.place();
    await guest.save().catch(() => say("It’s in, but there’s no room to keep it on this device.", 6));
  }
  if (game.open !== "models") show("models");
};
const askForFiles = async () => bringIn(await pickFiles());

const resetAll = () => {
  if (replay.playing) replay.stop();
  const keyed = inPouch?.loaded && keyOf(inPouch) === game.ammo ? inPouch : null;
  shot = null;
  film.stop();
  for (const model of models) if (model !== keyed) model.place(true);
  if (!keyed) inPouch = null;
  for (const ball of balls.splice(0)) { bits.burst(ball.mesh.position, 5, { speed: 0.6, up: 0.6, colour: [0.9, 0.88, 0.84], alpha: 0.4, size: 0.1, grow: 0.5, life: 0.4 }); world.remove(ball); }
  targets.put(game.put);
  Object.assign(score, { points: 0, row: 0 });
  reload();
};

// ---- watching it again
const watchAgain = () => {
  if (!game.begun || replay.playing) return;
  if (models.some((model) => model.state === "flying") || (shot && shot.time < 1.2)) { say("Wait till it lands."); return; }
  if (shot) putAway(shot);
  if (!replay.ready) { say("Shoot something first."); return; }
  if (game.open) shut();
  aim.on = false;
  const { hit, frames } = replay.kept, centre = hit?.at ?? frames.at(-1).focus, first = frames[0].focus, way = centre.clone().sub(first).setY(0).normalize(), side = new V(way.z, 0, -way.x).multiplyScalar(clearSide(centre, way, [replay.kept.target]));
  if (loaded) loaded.visible = false;
  area.classList.add("is-film");
  replay.play(() => { area.classList.remove("is-film"); if (loaded) loaded.visible = true; film.stop(); });
  const { playing } = replay;
  film.trail(() => (replay.playing === playing ? playing.focus : null), { wide: 0.12, long: 0.4, strong: 0.45 });
  // From the side all the way, and slowly round whoever gets hit.
  film.go(() => {
    if (replay.playing !== playing) return null;
    const { focus } = playing, far = focus.distanceTo(centre), turn = smooth(clamp(playing.real / 7, 0, 1)) * 1.5 - 0.6, out = 3.4 + Math.min(7, far * 0.42);
    return { at: centre.clone().lerp(focus, 0.55).addScaledVector(side, Math.cos(turn) * out).addScaledVector(way, Math.sin(turn) * out * 0.8).setY(centre.y + 0.6 + far * 0.08), look: centre.clone().lerp(focus, 0.75), quick: 5, fov: 40 };
  }, { cut: true });
  noise.shutter();
};

// ---- panels
const PANELS = {
  models() {
    const { chosen } = game, parts = [
      row(button("[ add a person ]", () => addPerson(), { main: true }), ...[["animal", "[ add an animal ]"], ["thing", "[ add a thing ]"]].map(([sort, label]) => button(label, () => { game.zoo = game.zoo === sort ? "" : sort; renderPanel(); }, { main: true, pressed: game.zoo === sort })), button("[ import a model ]", askForFiles, { main: true }), button("stand everyone up", resetAll)),
      game.zoo && [note("Which one? You can change every part of them after that."), row(button("something made up", () => addPerson(sorts[game.zoo].random(true)))), ...allSorts(game.zoo).map((list) => make("div", { className: "chips" }, ...list.map(([label, look]) => button(label, () => addPerson(look())))))],
      note(`You can also drop model files on the picture. ${TYPES.join(", ")} all work. They stay on this device.`),
      choices("who", models.map((model, i) => [i, model.name]), models.indexOf(chosen), (i) => choose(models[i])),
    ];
    if (!chosen) return [...parts, note("Pick one to move it, or click on it.")];
    const { spot } = chosen, change = (part) => { Object.assign(spot, part); chosen.place(); }, done = () => Promise.resolve(chosen.save()).catch(() => {});
    parts.push(
      heading(chosen.name),
      !chosen.isGuest && row(button("[ change how they look ]", () => edit(chosen), { main: true }), button("surprise me", async () => { await chosen.dress({ ...surprise(sorts, chosen.look), name: chosen.look.name, size: spot.size }); chosen.keepLook(); puff(chosen.middle()); renderPanel(); }), button("back to how they were", async () => { await chosen.dress({ ...chosen.home, size: spot.size }); chosen.keepLook(); renderPanel(); })),
      slider("size", spot.size, { low: 0.2, high: 4, start: 1, show: (n) => `${n.toFixed(2)}×`, input: (size) => change({ size }), done }), slider("turn", spot.yaw, { low: -180, high: 180, start: 0, step: 1, show: (n) => `${n}°`, input: (yaw) => change({ yaw }), done }),
      slider("left and right", spot.x, { low: -15, high: 15, start: 0, step: 10, show: (n) => `${n.toFixed(1)} m`, input: (x) => change({ x }), done }), slider("near and far", -spot.z, { low: -9, high: 45, start: 4, step: 10, show: (n) => `${(n + FORK.z).toFixed(1)} m`, input: (z) => change({ z: -z }), done }),
    );
    if (chosen.isGuest) {
      parts.push(choices("which way is up", [[0, "fine as it is"], [-90, "lay it back"], [90, "lay it forward"], [180, "upside down"]], spot.tilt, (tilt) => { change({ tilt }); done(); }), row(toggle("falls over", spot.falls, (falls) => { change({ falls }); done(); })));
      if (chosen.clips.length) parts.push(choices("movement", [...chosen.clips.map((clip, i) => [i, clip.name || `no. ${i + 1}`]), [-1, "none"]], spot.clip, (clip) => { chosen.play(clip); done(); }));
      parts.push(row(button("[ turn it into a character ]", () => wakeUp(chosen), { main: true }), button("remove it", () => sendAway(chosen))), note("Models with bones like a person move like one. Anything else gets a face, arms and legs. Both can run about when you play with others."));
    } else parts.push(choices("doing", sorts.of(chosen.look).doing, spot.move, (move) => { change({ move }); done(); }), chosen.added && row(button("send them away", () => sendAway(chosen)), chosen.look.model && button("make it a plain model again", () => putToSleep(chosen).catch((problem) => { console.warn(problem); say("That didn’t work."); }))));
    return parts;
  },
  pose() {
    const model = inPouch;
    if (!model) return [note("Nobody is in the slingshot. Pick someone at the bottom, or drag them onto it.")];
    const done = () => Promise.resolve(model.save()).catch(() => {}), links = model.joints(), known = links.find(({ name }) => name === game.part) ?? links[0];
    // Every part can be turned with the dots or with these three.
    const parts = links.length ? [
      heading("one part at a time"), note("Drag the dots on the picture, or pick a part and turn it here."),
      choices("part", [...new Map(links.map(({ name, label }) => [name, label]))], known.name, (name) => { game.part = name; renderPanel(); }),
      ...["forwards and back", "twist", "in and out"].map((label, i) => slider(label, model.turnOf(known.name)[i], { low: -180, high: 180, start: 0, step: 1, show: (n) => `${Math.round(n)}°`, input: (n) => { const turn = [...model.turnOf(known.name)]; turn[i] = n; model.setTurn(known.name, turn); renderBar(); }, done })),
      row(button("straighten everything", () => { for (const { name } of links) model.setTurn(name, [0, 0, 0]); done(); renderPanel(); renderBar(); })),
    ] : [note("This model has no bones, so it can’t bend.")];
    if (model.isGuest) {
      const hold = model.spot.hold ?? [0, 0, 0];
      return [
        heading(model.name), choices("how it flies", GUEST_FLIES, model.spot.flies ?? "steady", (flies) => setShape(model, flies)),
        ...["tip", "turn", "lean"].map((label, i) => slider(label, hold[i], { low: -180, high: 180, start: 0, step: 1, show: (n) => `${n}°`, input: (n) => { hold[i] = n; model.spot.hold = hold; }, done })),
        ...parts, note("Models you bring fly as one solid piece and stay where they land. Reset puts them back."),
      ];
    }
    const { shape } = model.spot, tweak = (part) => { Object.assign(model.spot.shape, part, { name: "your own" }); model.reshape(true); fitPouch(model); renderBar(); };
    return [
      heading(model.name),
      choices("shape", Object.keys(SHAPES).map((name) => [name, name]), shape.name, (name) => setShape(model, name)),
      slider("arms", shape.arms, { start: 0, show: (n) => (n < 0.15 ? "down" : n > 0.85 ? "up" : "out"), input: (arms) => tweak({ arms }), done }),
      slider("legs", shape.legs, { start: 0, show: (n) => (n < 0.15 ? "together" : "apart"), input: (legs) => tweak({ legs }), done }),
      slider("curl up", shape.curl, { start: 0, show: (n) => (n < 0.15 ? "straight" : n > 0.85 ? "a ball" : "bent"), input: (curl) => tweak({ curl }), done }),
      choices("how they fly", FLIES, shape.flies, (flies) => { tweak({ flies }); done(); }),
      row(toggle("floppy", Boolean(shape.limp), (limp) => { tweak({ limp }); done(); }), toggle("keeps rolling", Boolean(shape.rolls), (rolls) => { tweak({ rolls }); done(); })),
      ...parts,
      note("Floppy people fly like a rag doll. Everyone else holds the shape until they hit something, then goes floppy."),
      row(button("[ change how they look ]", () => edit(model))),
    ];
  },
  place: () => [
    choices("time", [["day", "day"], ["sunset", "sunset"], ["cloudy", "cloudy"], ["night", "night"]], game.sky, (sky) => { game.sky = sky; remember("sling-sky", sky); stage.setSky(sky); }),
    choices("ball", Object.keys(SHOTS).map((name) => [name, name]), game.shot, (shot) => pick(shot)),
    choices("after someone is shot", [["next", "the next one goes in"], ["same", "they go in again"], ["ball", "back to balls"]], game.then, (then) => { game.then = then; remember("sling-then", then); }),
    choices("to knock over", LAYOUTS, game.put, (put) => { game.put = put; remember("sling-put", put); targets.put(put); }),
    choices("people jump out of the way", [[0, "never"], [0.18, "sometimes"], [0.55, "often"], [1, "always"]], game.dodge, (dodge) => { game.dodge = dodge; remember("sling-dodge", dodge); }),
    choices("camera", [[true, "goes with the shot"], [false, "stays put"]], game.follow, (follow) => { game.follow = follow; remember("sling-follow", follow); if (!follow) film.stop(); }),
    choices("picture", Object.keys(QUALITY).map((name) => [name, name]), stage.quality, (quality) => { remember("sling-quality", quality); stage.setQuality(quality); land.setGrass(stage.level.grass); land.sharpen(); layOut(); }),
    row(toggle("sound", !noise.isMuted(), (on) => setQuiet(!on)), button("clear the balls", () => { for (const ball of balls.splice(0)) world.remove(ball); })),
  ],
};
const renderPanel = () => {
  if (!game.open || game.open === "character") return;
  const scroll = panel.querySelector(".panel__body")?.scrollTop ?? 0, body = make("div", { className: "panel__body" }, ...PANELS[game.open]().flat(9));
  redraw(panel, make("div", { className: "panel__top" }, make("h2", {}, game.open), row(button("[ done ]", shut, { main: true }))), body);
  body.scrollTop = scroll;
};
// The picture slides over to make room for a panel, or for the page it all starts with.
const shift = { x: 0, y: 0, toX: 0, toY: 0 };
const layOut = () => {
  stage.resize();
  const h = area.clientHeight, wide = area.clientWidth > 760, open = Boolean(game.open), beside = besides(area, intro);
  shift.toX = stage.shiftX = !game.begun ? beside.x : open && wide ? panel.offsetWidth / 2 : 0;
  shift.toY = !game.begun ? beside.y : open && !wide ? h * 0.27 : 0;
  slide(shift.begun ? 0 : Infinity);
  shift.begun = true;
};
const slide = (real) => {
  const ease = 1 - Math.exp(-real * 9), w = area.clientWidth, h = area.clientHeight;
  shift.x = lerp(shift.x, shift.toX, ease);
  shift.y = lerp(shift.y, shift.toY, ease);
  if (Math.abs(shift.x) + Math.abs(shift.y) < 0.5 && !shift.toX && !shift.toY) { if (stage.camera.view?.enabled) stage.camera.clearViewOffset(); } else stage.camera.setViewOffset(w, h, shift.x, shift.y, w, h);
};
// What each panel changes on the way in, and puts back on the way out.
const enter = {
  pose() { game.yawBefore = eye.yaw; eye.yaw = 1.15; if (inPouch) { inPouch.still = true; joints.open(inPouch); } },
  character() {
    const model = game.editing;
    // Nobody can be changed while they hang in the slingshot, so they hop down first.
    if (inPouch === model) { inPouch = null; model.place(true); } else if (!model.standing) model.place(true);
    model.acting = model.dodging = null;
    model.animator.play(model.rest);
    editor.open(model, editor.tab);
  },
};
const leave = {
  pose() { eye.yaw = game.yawBefore; if (joints.model) joints.model.still = false; joints.shut(); },
  character() { editor.shut(); canvas.style.cursor = ""; },
};
const show = (name) => {
  if (game.open === name) { shut(); return; }
  if (replay.playing) replay.stop();
  hint.hidden = true;
  film.stop();
  film.change();
  leave[game.open]?.();
  game.open = name;
  enter[name]?.();
  renderBar();
  aim.on = false;
  fork.held = false;
  fork.goal = null;
  panel.hidden = false;
  renderPanel();
  layOut();
  noise.click();
  focusPanel(panel);
};
const shut = () => {
  if (!game.open) return;
  film.change();
  leave[game.open]?.();
  game.open = "";
  if (!room && !loaded && !inPouch) reload();
  renderBar();
  eye.zoom = Math.max(eye.zoom, nearest());
  panel.hidden = true;
  layOut();
  canvas.focus({ preventScroll: true });
};

// ---- mouse, fingers, keys and controllers
const wireUp = () => {
  addEventListener("pointerdown", noise.wake, { capture: true });
  addEventListener("keydown", noise.wake, { capture: true });
  const fingers = new Map(), ray = new THREE.Raycaster(), flat = new THREE.Plane(new V(0, 1, 0), 0);
  let drag = null;
  const pointTo = (event) => { const box = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), stage.camera); return ray.ray; };
  const modelUnder = (event) => { const { origin, direction } = pointTo(event), hit = world.look(origin, direction, 90), owner = hit?.owner; return owner?.person && models.includes(owner.person) ? owner.person : owner?.guest ?? owner?.model ?? null; };

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  // In a room only the editor still listens to this.
  const away = () => room && !desk.orbit;
  canvas.addEventListener("pointerdown", (event) => {
    if (away()) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!game.begun) return;
    if (replay.playing) { replay.stop(); return; }
    film.stop();
    if (fingers.size === 2) { if (drag?.kind === "pull") { aim.on = false; fork.held = false; fork.goal = null; } drag = { kind: "look", gap: 0 }; return; }
    const start = { x: event.clientX, y: event.clientY, id: event.pointerId }, box = canvas.getBoundingClientRect(), at2 = [event.clientX - box.left, event.clientY - box.top];
    if (game.open === "character") { drag = { kind: "orbit", ...start }; return; }
    if (game.open === "pose" && event.button === 0) { const link = joints.near(...at2, touch ? 44 : 26); if (link) { joints.over = link; game.part = link.name; drag = { kind: "joint", link, ...start }; canvas.style.cursor = "grabbing"; return; } }
    if (event.button !== 0 || game.looking) { drag = { kind: "look", ...start }; return; }
    if (!game.open) {
      const model = modelUnder(event), at = model && pointTo(event).intersectPlane(flat.set(new V(0, 1, 0), -groundAt(model.spot.x, model.spot.z)), new V());
      if (model && model !== inPouch && at) { drag = { kind: "carry", model, from: { x: model.spot.x, z: model.spot.z }, ...start }; return; }
    }
    if (game.open === "models") {
      const model = modelUnder(event);
      if (model) { choose(model); flat.constant = -groundAt(model.spot.x, model.spot.z); const at = pointTo(event).intersectPlane(flat, new V()); drag = { kind: "move", model, dx: at ? model.spot.x - at.x : 0, dz: at ? model.spot.z - at.z : 0, ...start }; return; }
    }
    drag = game.open ? { kind: "look", ...start } : { kind: "pull", ...start };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (away()) return;
    const was = fingers.get(event.pointerId);
    if (!was && event.pointerType === "mouse" && game.begun && !replay.playing) {
      // Shows what can be grabbed.
      const box = canvas.getBoundingClientRect();
      if (game.open === "pose") { joints.over = joints.near(event.clientX - box.left, event.clientY - box.top, 26); canvas.style.cursor = joints.over ? "grab" : ""; }
      else if (!game.open) { const model = game.looking ? null : modelUnder(event); canvas.style.cursor = model && model !== inPouch ? "grab" : ""; }
    }
    if (!was || !drag) return;
    const dx = event.clientX - was.x, dy = event.clientY - was.y;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (drag.kind === "joint") joints.drag(drag.link, pointTo(event));
    else if (drag.kind === "orbit" && desk.orbit) {
      const { orbit } = desk, part = 1 / fingers.size;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) drag.moved = true;
      orbit.yaw -= dx * 0.008 * part;
      orbit.pitch = clamp(orbit.pitch + dy * 0.005 * part, -0.5, 1.2);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], gap = Math.hypot(a.x - b.x, a.y - b.y); if (drag.gap) orbit.zoom = clamp((orbit.zoom * drag.gap) / gap, 0.35, 5); drag.gap = gap; drag.moved = true; }
    } else if (drag.kind === "look") {
      const part = 1 / fingers.size;
      eye.yaw -= dx * 0.0055 * part;
      eye.pitch = clamp(eye.pitch + dy * 0.004 * part, -0.12, 1.2);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], gap = Math.hypot(a.x - b.x, a.y - b.y); if (drag.gap) eye.zoom = clamp((eye.zoom * drag.gap) / gap, nearest(), 4); drag.gap = gap; }
    } else if (drag.kind === "pull") {
      const size = Math.min(area.clientHeight, 900) * 0.42, x = (event.clientX - drag.x) / size, y = (event.clientY - drag.y) / size;
      pull(x * 0.9, y * 0.62 - 0.12, Math.hypot(x, y));
    } else if (drag.kind === "carry") {
      const at = pointTo(event).intersectPlane(flat, new V());
      if (!at || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      Object.assign(drag.model.spot, { x: clamp(at.x, -15, 15), z: clamp(at.z, -45, 16) });
      drag.moved = true;
      drag.model.place();
      const near = Math.hypot(at.x - FORK.x, at.z - FORK.z) < 3.4;
      if (near !== drag.near) { drag.near = near; if (near) say(`Let go to put ${drag.model.name} in the slingshot.`, 30); else hint.hidden = true; }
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
    if (drag.kind === "joint") { Promise.resolve(joints.model?.save()).catch(() => {}); canvas.style.cursor = ""; renderPanel(); renderBar(); }
    // In the editor a click without dragging picks the part under it.
    if (drag.kind === "orbit" && !drag.moved && ending === "pointerup") { const box = canvas.getBoundingClientRect(); editor.tap(event.clientX - box.left, event.clientY - box.top); }
    if (drag.kind === "move" && drag.moved) { Promise.resolve(drag.model.save()).catch(() => {}); renderPanel(); }
    if (drag.kind === "carry") {
      // A tap, or a drag onto the slingshot, loads them. Anywhere else, they stay where they were put.
      if (ending === "pointerup" && (drag.near || !drag.moved)) { Object.assign(drag.model.spot, drag.from); pick(keyOf(drag.model)); say(`${drag.model.name} is in. Pull back to shoot.`); }
      else if (drag.moved) Promise.resolve(drag.model.save()).catch(() => {});
    }
    if (!fingers.size) drag = null;
  });
  canvas.addEventListener("wheel", (event) => { if (away()) return; event.preventDefault(); const by = 1 + clamp(event.deltaY / 100, -1, 1) * 0.12; if (desk.orbit) desk.orbit.zoom = clamp(desk.orbit.zoom * by, 0.35, 5); else eye.zoom = clamp(eye.zoom * by, nearest(), 4); }, { passive: false });

  const keys = new Set(), MOVE = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && replay.playing) { event.preventDefault(); replay.stop(); return; }
    if (event.key === "Escape" && game.open) { event.preventDefault(); shut(); return; }
    if (game.open === "character" && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) editor.step(editor.ahead, editor.past); else editor.step(editor.past, editor.ahead); return; }
    if (!game.begun || event.metaKey || event.ctrlKey || event.altKey || (event.target !== canvas && event.target !== document.body)) return;
    if (replay.playing) { replay.stop(); event.preventDefault(); return; }
    if (MOVE[event.code] || event.code === "Space") film.stop();
    if (room && !(MOVE[event.code] && desk.orbit)) return;
    if (MOVE[event.code] && desk.orbit) { desk.orbit.yaw += MOVE[event.code][0] * 0.2; desk.orbit.pitch = clamp(desk.orbit.pitch - MOVE[event.code][1] * 0.1, -0.5, 1.2); }
    else if (MOVE[event.code]) keys.add(event.code);
    else if (event.code === "Space" || event.code === "Enter") { if (!event.repeat) keys.add("fire"); }
    else if (event.code === "KeyR") resetAll();
    else if (event.code === "KeyV") watchAgain();
    else if (event.code === "KeyE") { const model = [inPouch, game.chosen, ...models].find((one) => one && !one.isGuest); if (model) edit(model); }
    else if (event.code === "KeyL") { if (!game.open) cycleAmmo(event.shiftKey ? -1 : 1); }
    else if (event.code === "KeyK") cycleShape();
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
    back: () => { if (replay.playing) replay.stop(); else if (game.open) shut(); else if (game.begun) find(".bar__home").focus({ focusVisible: true }); else find(".bar__home").click(); },
    aim: { isOn, usedPad() {}, move(x, y) { pad.x = clamp(pad.x + x * 1.2, -1, 1); pad.y = clamp(pad.y + y * 1.2, -1, 1); }, press() { if (replay.playing) { replay.stop(); return; } film.stop(); aim.by = "pad"; pad.force = 0; }, push(force) { pad.force = force; }, release() { if (aim.by === "pad") { fire(); aim.by = ""; } }, resize(by) { eye.zoom = clamp(eye.zoom * (1 - by * 0.02), nearest(), 4); }, leave() { find("[data-panel]").focus({ focusVisible: true }); } },
  });
  // Arrows and sticks keep their aim between shots.
  const steady = { x: 0, y: 0.05, back: 0 };
  wireUp.update = (delta) => {
    if (game.open || replay.playing) return;
    for (const key of keys) if (MOVE[key]) { steady.x = clamp(steady.x - MOVE[key][0] * delta * 0.55, -1, 1); steady.y = clamp(steady.y - MOVE[key][1] * delta * 0.45, -1, 1); }
    if (keys.has("fire")) { if (aim.by !== "keys") { aim.by = "keys"; steady.back = 0; } steady.back = Math.min(1, steady.back + delta * 0.9); }
    if (aim.by === "pad") { steady.back = lerp(steady.back, Math.max(0.15, pad.force), Math.min(1, delta * 4)); pull(-pad.x, -pad.y, steady.back); }
    else if (aim.by === "keys") pull(steady.x, steady.y, steady.back);
    else steady.back = 0;
  };

  for (const type of ["dragenter", "dragover"]) area.addEventListener(type, (event) => { event.preventDefault(); area.classList.add("is-over"); });
  for (const type of ["dragleave", "drop"]) area.addEventListener(type, () => area.classList.remove("is-over"));
  area.addEventListener("drop", (event) => { event.preventDefault(); if (room) { say("New models go in while you play alone. After that they can come along."); return; } if (!game.begun) begin(); bringIn(event.dataTransfer.files); });
  for (const element of document.querySelectorAll("[data-panel]")) element.addEventListener("click", () => show(element.dataset.panel));
  find("[data-look]").addEventListener("click", (event) => { game.looking = !game.looking; event.currentTarget.setAttribute("aria-pressed", String(game.looking)); canvas.focus({ preventScroll: true }); });
  find("[data-reset]").addEventListener("click", () => { resetAll(); canvas.focus({ preventScroll: true }); });
  again.addEventListener("click", () => { watchAgain(); canvas.focus({ preventScroll: true }); });
  addEventListener("pagehide", () => { if (game.open === "character") editor.keepMine(); });
  onQuiet((value) => noise.mute(value));
  holdStill(canvas, () => stage.render(0));
  new ResizeObserver(layOut).observe(area);
};

// ---- every frame
let last = 0;
// Round whoever is being changed.
const orbitCamera = (real) => {
    const { orbit } = desk, ease = 1 - Math.exp(-real * 9), { who } = orbit, tall = area.clientWidth < area.clientHeight;
    orbit.yawNow = lerp(orbit.yawNow ?? orbit.yaw, orbit.yaw, ease);
    orbit.high = lerp(orbit.high ?? orbit.toHigh, orbit.toHigh, ease);
    orbit.far = lerp(orbit.far ?? orbit.toFar, orbit.toFar, ease);
    const far = orbit.far * who.person.scale.x * orbit.zoom * (tall ? 1.9 : 1), look = orbit.follow ? orbit.follow() : who.at.clone().setY(who.at.y + who.tall * orbit.high), round = who.yaw + orbit.yawNow, c = Math.cos(orbit.pitch);
    if (orbit.follow) look.copy((orbit.look ??= look.clone()).lerp(look, ease));
    film.place(new V(look.x + Math.sin(round) * c * far, look.y + Math.sin(orbit.pitch) * far, look.z + Math.cos(round) * c * far), look, 32, real, (x, z) => groundAt(x, z) - 0.15);
};
const placeCamera = (real) => {
  const floor = groundAt(FORK.x, FORK.z), tall = area.clientWidth < area.clientHeight;
  slide(real);
  if (desk.orbit) { orbitCamera(real); return; }
  if (!game.begun) {
    // Next to the page it starts with, it sways a little in front of the people.
    const round = 0.5 + (reducedMotion.matches ? 0 : 0.2 * Math.sin(last / 4600)), far = tall ? 9.6 : 7.2;
    film.place(new V(Math.sin(round) * far, floor + (tall ? 2 : 1.6), Math.cos(round) * far), new V(tall ? 0 : 0.35, floor + (tall ? 0.6 : 1), 0), tall ? 50 : 32, real, groundAt);
    return;
  }
  const ease = 1 - Math.exp(-real * 9);
  eye.yawNow = lerp(eye.yawNow, eye.yaw - (aim.on ? aim.x * aim.back * 0.12 : 0), ease);
  eye.pitchNow = lerp(eye.pitchNow, eye.pitch, ease);
  eye.zoomNow = lerp(eye.zoomNow, eye.zoom * (aim.on ? 1 + aim.back * 0.08 : 1), ease);
  // Close up it looks at the people, far out it goes round the whole scene.
  const { chosen } = game, posing = game.open === "pose" && inPouch, focus = posing ? (inPouch.isGuest ? inPouch.holder.position : inPouch.at).clone() : game.open === "models" && chosen ? new V(chosen.spot.x, groundAt(chosen.spot.x, chosen.spot.z) + 1, chosen.spot.z) : new V(0, floor + 1.55, 5);
  placeCamera.at ??= focus.clone();
  placeCamera.at.lerp(focus, 1 - Math.exp(-real * 5));
  const wanted = posing ? 3.2 + inPouch.radius * 1.6 : game.open === "models" && chosen ? 6.5 : 13.2;
  placeCamera.far = lerp(placeCamera.far ?? wanted, wanted, 1 - Math.exp(-real * 5));
  const far = placeCamera.far * eye.zoomNow, c = Math.cos(eye.pitchNow), { at } = placeCamera;
  film.place(new V(at.x + Math.sin(eye.yawNow) * c * far, at.y + 0.5 + Math.sin(eye.pitchNow) * far, at.z + Math.cos(eye.yawNow) * c * far), at.clone(), tall ? 58 : 36, real, groundAt);
};
// What sits in the pouch drops in with a bounce.
const bounceIn = (delta) => {
  loaded.position.copy(fork.pouchAt);
  const { userData } = loaded;
  if (userData.age >= 1) return;
  userData.age = Math.min(1, userData.age + delta / 0.38);
  const t = userData.age - 1;
  loaded.scale.setScalar(1 + 2.7 * t ** 3 + 1.7 * t ** 2 + 0.001);
  loaded.position.y += t * t * 0.7;
  if (userData.age === 1) { fork.nudge(0, -1.3, 0.3); noise.step("stone", 0.7); }
};
const frame = (now) => {
  requestAnimationFrame(frame);
  if (document.hidden) { last = now; return; }
  // Until it starts, half as many pictures are plenty.
  if (!game.begun && now - last < 30) return;
  const real = clamp((now - last) / 1000, 0.001, 0.1);
  last = now;
  if (game.begun) pace.tick(real);
  if (now > hintUntil) hint.hidden = true;
  noise.keep("wind", 0.014, 320 + Math.sin(now / 3100) * 90);
  if (room) { room.frame(real); return; }
  stage.aimSun(new V(0, 3, 2));
  if (replay.playing) {
    const delta = replay.update(real);
    film.update(real, delta);
    bits.update(delta, stage.camera, canvas.height);
    placeCamera(real);
    stage.render(real);
    return;
  }
  const delta = Math.min(real, 0.045) * film.speed;
  wireUp.update(real);
  if (aim.on) fork.pullTo(aim.x, aim.y, aim.back);
  const before = fork.pull;
  fork.update(delta);
  // The bands creak while they stretch.
  noise.keep("band", aim.on ? Math.min(0.05, Math.abs(fork.pull - before) * 2.6) : 0, 500 + fork.pull * 900);
  if (loaded) bounceIn(delta);
  if (inPouch && !inPouch.loaded) { inPouch = null; renderBar(); }
  if (inPouch) inPouch.strain = aim.on ? fork.pull : 0;
  inPouch?.holdAt(fork.localToWorld(fork.pouchAt.clone()), fork.way, delta);
  showPath();
  for (const model of models) model.update(delta);
  watchFlyers(delta);
  world.step(delta);
  targets.update(delta);
  watchShot(delta, real);
  if (aim.on || shot) replay.record(models, shot ? shot.where() : fork.localToWorld(fork.pouchAt.clone()));
  countUp(real);
  film.update(real, delta);
  bits.update(delta, stage.camera, canvas.height);
  land.update(delta, new V(0, -99, 0));
  placeCamera(real);
  joints.update(real);
  stage.render(real);
};

// From where it was looking at the people, past them and back to behind the slingshot.
const sweep = () => {
  const floor = groundAt(0, 0), { at, look, fov } = film.now, spots = new THREE.CatmullRomCurve3([at.clone(), ...[[-0.4, 1.35, 5.2], [-3.4, 1.9, 8.6], [-2.6, 2.7, 13.5], [0.66, 2.5, 18.1]].map(([x, y, z]) => new V(x, floor + y, z))]), looks = new THREE.CatmullRomCurve3([look.clone(), ...[[0, 1.2, 0], [0, 1.3, 1], [0, 1.5, 4], [0, 1.55, 5]].map(([x, y, z]) => new V(x, floor + y, z))]);
  let time = 0;
  return (real) => { time += real / 3.6; if (time >= 1 || aim.on || game.open) return null; const t = smooth(time); return { at: spots.getPoint(t), look: looks.getPoint(t), quick: 60, fov: lerp(fov, area.clientWidth < area.clientHeight ? 58 : 36, t) }; };
};
const begin = () => {
  noise.wake();
  film.go(sweep(), { cut: true });
  game.begun = true;
  intro.hidden = true;
  hud.hidden = false;
  layOut();
  showScore();
  for (const model of models) if (!model.isGuest) model.act(["wave", 2.4]);
  canvas.focus({ preventScroll: true });
  say(touch ? "Drag down and let go to shoot. Tap a person to put them in the slingshot." : "Drag back and let go to shoot. Drag a person onto the slingshot to shoot them.", 9);
};

// ---- with others
// Everyone who was here packs up. They can come back as bots, or as something to shoot.
const takeOver = () => {
  if (game.open) shut();
  film.stop();
  targets.clear();
  targets.ticket += 1;
  flyers.clear();
  for (const ball of balls.splice(0)) world.remove(ball);
  for (const model of models.splice(0)) if (model.isGuest) { if (model.thing) world.remove(model.thing); model.holder?.removeFromParent(); } else { model.free(); model.leave(); }
  inPouch = shot = null;
  aim.on = dots.visible = false;
  fork.removeFromParent();
  if (post) world.physics.removeCollider(post, false);
  post = null;
};
const WHY = { nobody: "Nobody is in that room right now. Ask for a new link.", blocked: "I found the room, but your network and theirs won’t connect. Another Wi-Fi or a phone hotspot might.", full: "That room is full.", offline: "I can’t reach the server that connects people. Check your internet, then try again.", busy: "The server that connects people is busy. Try again in a moment.", slow: "That took too long. Try again." };
const meet = () => {
  const form = find("[data-meet]"), first = find("[data-start]"), go = find("[data-go]"), makeOne = find("[data-make]"), invited = cleanCode(location.hash), { name, code } = form.elements, all = [...intro.querySelectorAll("button, input")];
  const enter = async (how, text) => {
    noise.wake();
    tell(text);
    for (const element of all) element.disabled = true;
    try {
      remember("sling-name", name.value);
      await everything;
      const { RoomView } = await import("./room-view.js");
      const next = new RoomView({ stage, land, world, kit, poser, bits, film, area, hud, canvas, touch, game, desk, say, sorts, show, shut, renderPanel, edit, slide, layOut, orbitCamera, takeOver, nearby: new URLSearchParams(location.search).has("nearby"), crew: models.filter((model) => !model.isGuest).map((model) => ({ name: model.name, look: JSON.parse(JSON.stringify(model.look)), shape: model.spot.shape })) });
      Object.assign(PANELS, { room: () => next.panels.room(), me: () => next.panels.me(), closed: () => next.panels.closed() });
      await next.open(how);
      room = next;
      if (window.sling) window.sling.room = room;
    } catch (problem) {
      console.warn("room", problem);
      tell(WHY[problem.message] ?? "That didn’t work. Try again.");
      for (const element of all) element.disabled = false;
      return;
    }
    tell("");
    game.begun = true;
    layOut();
    if (room.net.code) history.replaceState(null, "", `#${room.net.code}`);
    intro.hidden = true;
    hud.hidden = false;
    renderBar();
    canvas.focus({ preventScroll: true });
    if (how.online) { show("room"); return; }
    if (!touch) canvas.requestPointerLock?.()?.catch?.(() => {});
    say(touch ? "Left side to run. Hold pull, drag to aim, let go to shoot." : "WASD to run, mouse to aim. Hold to pull, let go to shoot.", 9);
  };
  const swapTo = (friends) => { form.hidden = !friends; first.hidden = friends; tell(""); layOut(); };
  for (const element of all) element.disabled = false;
  name.value = recall("sling-name", "");
  code.value = invited;
  if (invited) { makeOne.parentElement.hidden = true; form.querySelector("[data-code-label]").textContent = "the room you’re invited to"; find(".detail__body").textContent = "Someone wants to play. Pick a name and jump in. Everyone runs about with their own slingshot and shoots at everyone else."; form.querySelector('[type="submit"]').classList.add("button--main"); form.querySelector('[type="submit"]').textContent = "[ jump in → ]"; }
  go.addEventListener("click", begin);
  find("[data-bots]").addEventListener("click", () => enter({ bots: { low: 2, medium: 3, high: 4, ultra: 5 }[stage.quality] }, "Getting everyone ready…"));
  find("[data-friends]").addEventListener("click", () => { swapTo(true); makeOne.focus({ preventScroll: true }); });
  find("[data-back]").addEventListener("click", () => { swapTo(false); go.focus({ preventScroll: true }); });
  makeOne.addEventListener("click", () => enter({ online: true, bots: 2 }, "Making a room…"));
  form.addEventListener("submit", (event) => { event.preventDefault(); const wanted = cleanCode(code.value); if (!wanted) { tell("That’s not a room code. It’s five letters and numbers."); code.focus(); return; } enter({ code: wanted }, `Looking for room ${wanted}…`); });
  addEventListener("hashchange", () => location.reload());
  if (!invited) return;
  swapTo(true);
  name.focus({ preventScroll: true });
};

const LAMPS = [[-13, -13], [13, -13], [-13, 9], [13, 9]];
const dressPlace = async () => {
  const on = (x, z, up = 0.02) => new V(x, groundAt(x, z) + up, z), lights = lampLights(stage, LAMPS, 30, 1.6, 70);
  await Promise.all([
    world.spawn("crate", on(3.4, 12.4), { yaw: 0.3 }), world.spawn("crate", on(3.5, 11.4), { yaw: -0.1 }), world.spawn("cask", on(-3.2, 12.2)), world.spawn("barrel", on(-8.4, -8)), world.spawn("barrel", on(-7.6, -8.6)), world.spawn("bench", on(8.6, -7), { yaw: -0.5 }),
    world.spawn("planter", on(-9.5, 2), { yaw: 1.5 }), world.spawn("planter", on(9.5, 2), { yaw: 1.6 }), world.spawn("table", on(-10.5, -4.5), { yaw: 0.9 }), world.spawn("cask", on(7.6, -10)),
  ]);
  const model = await loadThing("street_lamp_01"), box = new THREE.Box3().setFromObject(model), tall = box.max.y - box.min.y;
  for (const [i, [x, z]] of LAMPS.entries()) {
    const lamp = new THREE.Group().add(model.clone()), light = lights[i];
    lamp.children[0].position.y = -box.min.y;
    light.position.set(0, tall * 0.9, 0);
    lamp.add(light);
    world.addBody(lamp, [RAPIER.ColliderDesc.cylinder(tall / 2, 0.11).setTranslation(0, tall / 2, 0)], on(x, z, 0), { fixed: true, label: "lamp", stuff: "metal" });
  }
};

const start = async () => {
  tell("Loading the place…");
  stage = new Stage(canvas);
  stage.setQuality(recall("sling-quality", touch ? "medium" : "high"));
  // Whoever picked how it should look keeps it that way.
  const levels = Object.keys(QUALITY), best = levels.indexOf(stage.quality);
  pace = new Pace(stage, layOut, (by) => { const i = levels.indexOf(stage.quality) + by; if (i < 0 || i > best || recall("sling-quality", null)) return false; stage.setQuality(levels[i]); land.setGrass(stage.level.grass); return true; });
  bits = new Bits(stage.scene);
  // All of it at the same time: the first two, the sky and the place.
  const people = loadKit();
  people.catch(() => {});
  for (const [id, { look }] of Object.entries(PAIR)) expect(recall(`sling-look-${id}`, null) ?? look).catch(() => {});
  [land] = await Promise.all([buildLand(stage), stage.setSky(game.sky)]);
  kit = await people;
  poser = new Poser(kit.moves);
  sorts = makeSorts(kit, { quality: () => stage.quality, eye: stage.camera });
  world = await World.create(stage, land, bits);
  film = new Show({ stage, area, pops: find(".pops") });
  Object.assign(world, {
    onHit: wasHit,
    onLand: (model, v) => { const at = middleOf(model), floor = groundAt(at.x, at.z); if (at.y - floor > 1.6) return; at.y = floor + 0.04; film.ring(at, { size: 1.5, flat: true, long: 0.5, strong: 0.5 }); film.shake(Math.min(0.4, v.length() * 0.03 + 0.1)); bits.burst(at, 26, { speed: 2.6, up: 1.1, spread: 0.5, colour: [0.8, 0.74, 0.62], alpha: 0.45, size: 0.2, grow: 1, life: 0.8 }); },
    onArrive: () => { fork.nudge(0, -2.4, 0.9); noise.boing(0.7); film.shake(0.12); },
    onDodge: (model) => film.pop("nope", model.at.clone().setY(model.at.y + model.tall)),
  });
  targets = new Targets(world, film, { onKnock: wasKnocked, onBang: wentBang });
  joints = new Joints(stage);
  const tools = { player: desk, kit, panel, stage, close: () => shut() };
  editors = { person: new Dresser(tools), animal: new AnimalEditor(tools), thing: new ThingEditor(tools), figure: new FigureEditor(tools) };
  editor = editors.person;
  fork = new Fork();
  fork.position.copy(FORK).setY(groundAt(FORK.x, FORK.z));
  stage.scene.add(fork, dots);
  replay = new Replay({ world, fork });
  post = world.physics.createCollider(RAPIER.ColliderDesc.cylinder(0.6, 0.13).setTranslation(FORK.x, fork.position.y + 0.6, FORK.z));
  post.setCollisionGroups(FORK_ONLY);
  tell("Loading the models…");
  for (const [id, about] of Object.entries(PAIR)) { const model = new Model(world, kit, poser, id, about); await model.open(); models.push(model); }
  const { ammo } = game;
  everything = finish(ammo);
  reload();
  wireUp();
  frame(performance.now());
  tell("");
  meet();
  playable();
};
// Nobody has to wait for the rest: what stands around, and whoever else you made or brought.
const finish = async (ammo) => {
  await dressPlace();
  stage.setSky(game.sky);
  land.sharpen();
  targets.put(game.put).catch((problem) => console.warn("targets", problem));
  for (const { id, first, kind } of recall("sling-people", []).slice(0, MOST - 2)) await newPerson(id, first, (sorts[kind] ?? sorts.person).fresh()).then((model) => models.push(model)).catch((problem) => console.warn(first, problem));
  for (const entry of await keptModels()) await Guest.open(world, entry).then((guest) => models.push(guest)).catch((problem) => console.warn(entry.name, problem));
  // Whoever was in the slingshot last time goes back in, unless it's already being used.
  if (models.some((model) => keyOf(model) === ammo) && !aim.on && !shot && !inPouch) game.ammo = ammo;
  if (!aim.on && !shot) reload();
  // Models that nobody is made of any more are thrown out.
  library.tidy(new Set([recall("sling-me", null), ...recall("sling-people", []).map(({ id }) => recall(`sling-look-${id}`, null)), ...["things", "figures"].flatMap((shelf) => recall(shelf, []).map(({ look }) => look))].map((look) => look?.model).filter(Boolean))).catch(() => {});
};
if (new URLSearchParams(location.search).has("test")) window.sling = { models, balls, game, aim, eye, score, desk, reload, pick, setShape, keyOf, SHAPES, get shot() { return shot; }, get film() { return film; }, get replay() { return replay; }, get targets() { return targets; }, get joints() { return joints; }, get editor() { return editor; }, get inPouch() { return inPouch; }, get poser() { return poser; }, get fork() { return fork; }, get world() { return world; }, get stage() { return stage; }, get kit() { return kit; }, pull, fire, show, shut, edit, addPerson, watchAgain, bringIn, resetAll, THREE };
start().catch((problem) => {
  console.error(problem);
  playable();
  const canDraw = Boolean(document.createElement("canvas").getContext("webgl2"));
  tell(!canDraw || !window.DecompressionStream ? "This browser can’t run this one. Try a newer one." : "Something didn’t load. Check your internet, then try again.");
  if (canDraw) status.append(" ", button("[ try again ]", () => location.reload()));
});
