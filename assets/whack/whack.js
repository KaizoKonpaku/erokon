import { rumble, setControls } from "../controls.js";
import "../site.js";
import * as THREE from "../suck/lib/three.js";
import { button, choices, make, recall, remember } from "../suck/panel.js";
import { Board, bombGlow, CAP, polishCaps, REST, SETS } from "./board.js";
import { Boss } from "./boss.js";
import { Effects } from "./effects.js";
import { Hammers } from "./hammer.js";
import { clean, fromLink, keepLook, kept } from "./looks.js";
import * as music from "./music.js";
import { Guest, KINDS, Pal, polish, setPals } from "./pals.js";
import { Places } from "./places.js";
import { Scene } from "./scene.js";
import * as sound from "./sounds.js";
import { BADGES, LEVELS, WORDS, WORLDS } from "./tour.js";
import { Workshop } from "./workshop.js";

const V = THREE.Vector3;
const { clamp, lerp } = THREE.MathUtils;
const find = (name, where = document) => where.querySelector(name);
const area = find(".stage"), canvas = find("canvas", area), hud = find(".hud"), intro = find("[data-intro]"), over = find("[data-over]"), panel = find("[data-yours]"), hint = find(".hud__hint"), big = find(".hud__big");
const asked = new URLSearchParams(location.search);
// The desktop version has no menus over the picture, and they keep coming up while nobody plays.
const wallpaper = asked.has("wallpaper");
const touch = matchMedia("(pointer: coarse)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)");
const any = (list) => list[Math.floor(Math.random() * list.length)];
const shuffled = (list) => list.map((one) => [Math.random(), one]).sort((a, b) => a[0] - b[0]).map(([, one]) => one);

const MODES = { minute: "against the clock", lives: "three lives", words: "spell words", copy: "copy me", boss: "the big one", two: "two players", calm: "no rush" };
const ABOUT = {
  minute: "Hit as many as you can before the time is up.", lives: "Three can get away, then it’s over.", words: "They come up as a word. Type it.", copy: "They show you some keys. Press the same ones.",
  boss: "He took my esc key. Get it back.", two: "Left half against right half, on one keyboard.", calm: "No clock and no lives. Stop when you’ve had enough.",
};
const KEYS = { middle: "middle row", letters: "letters", numbers: "letters and numbers", everything: "everything" };
const SPEEDS = {
  slow: { name: "slow", stay: [3, 1.7], gap: [1.35, 0.7], most: [2, 4], letter: [1.5, 1.05], soon: 0.2 },
  normal: { name: "normal", stay: [2.1, 1.05], gap: [1, 0.44], most: [2, 5], letter: [1, 0.68], soon: 0.14 },
  fast: { name: "fast", stay: [1.35, 0.7], gap: [0.7, 0.3], most: [3, 6], letter: [0.66, 0.45], soon: 0.08 },
};
const LONG = { 30: "30 seconds", 60: "a minute", 120: "two minutes" };
const HANDS = { left: "#ff4a30", right: "#2f6bff" };
const TIPS = {
  bomb: "Don’t hit the bomb.", tin: "The tin ones need two hits.", gold: "Gold! Quick!", ice: "Hit the blue one and everything slows down.", crew: touch ? "Tap the space bar, a lot!" : "Hammer the space bar!",
  clock: "The clock gives you five more seconds.", heart: "That one gives you a life back.", bolt: "The purple one hits all the others.", strong: "The orange one makes your hammer huge.", runner: "The green ones run to another key.", mum: "",
};
// What the workshop can switch off.
export const SOMEBODY = { tin: "tin ones", gold: "gold ones", ice: "ice ones", bomb: "bombs", crew: "the three on the space bar", clock: "clocks and hearts", bolt: "lightning", strong: "big hammers", runner: "runners", mum: "families" };
const SONGS = { paper: "bouncy", desk: "sneaky", garden: "bouncy", beach: "lazy", snow: "lazy", space: "chip", neon: "party", picture: "bouncy" };

const valid = (value, among, otherwise) => (Object.hasOwn(among, value) ? value : otherwise);
const saved = recall("whack-options", {});
const options = { mode: valid(saved.mode, MODES, "minute"), keys: valid(saved.keys, KEYS, "letters"), speed: valid(saved.speed, SPEEDS, "normal"), long: valid(saved.long, LONG, "60") };
const number = (value, otherwise) => (Number.isFinite(value) ? clamp(value, 0, 1) : otherwise), wishes = recall("whack-wishes", {});
const prefs = { music: number(wishes.music, 0.45), loud: number(wishes.loud, 0.9), song: typeof wishes.song === "string" ? wishes.song : "auto", shake: number(wishes.shake, 1), size: ["auto", "full", "pocket"].includes(wishes.size) ? wishes.size : "auto", quality: ["auto", "light", "normal", "best"].includes(wishes.quality) ? wishes.quality : "auto", words: typeof wishes.words === "string" ? wishes.words : "", off: Array.isArray(wishes.off) ? wishes.off.filter((one) => Object.hasOwn(SOMEBODY, one)) : [] };
const times = (row) => (row >= 25 ? 4 : row >= 12 ? 3 : row >= 5 ? 2 : 1);
const seconds = (value) => `${value.toFixed(2)} seconds`;
const count = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

// ---- the picture
const scene = new Scene(canvas);
polish(scene.scene.environment);
polishCaps(scene.scene.environment);
const board = new Board(scene.scene);
const hammers = new Hammers(board.group);
const effects = new Effects(scene.scene, scene.camera, find(".pops"));
const places = new Places(scene, board);
const pals = Array.from({ length: 12 }, () => new Pal(board.group));
const guests = new Set();
const dark = matchMedia("(prefers-color-scheme: dark)");
board.onLand = () => { if (game.state !== "idle") sound.tap(0.5); };

// Phones held upright get the small keyboard with the big keys, unless you'd rather have the other one.
const upright = () => area.clientWidth / Math.max(1, area.clientHeight) < 0.95;
const pocket = () => board.size === "pocket";
const fitBoard = () => {
  const size = prefs.size !== "auto" ? prefs.size : touch && !wallpaper && upright() ? "pocket" : "full";
  if (size === board.size) return;
  if (game.state === "on" || game.state === "count") pause();
  for (const guest of [...guests]) guest.finish(0);
  for (const key of board.list) { key.held = false; key.rattle = 0; }
  board.layout(size);
  scene.setSize(board.half, board.deep);
  boss?.moved();
  hud.dataset.size = size;
  marker.key = board.keys.get("KeyG");
  if (dressed) { if (dressed.place === "picture") places.setPlace("picture").then(() => showPicture(ownPicture ?? recall("whack-picture", null))); else places.setPlace(dressed.place).then(() => setLight(lightFor(worn()))); }
};

// ---- how it looks. A level of the tour brings its own place, on top of your keyboard.
let look = fromLink() ?? kept(), level = null, ownPicture = null;
const worn = () => (level ? { ...look, ...level.look } : look);
const lightFor = ({ light, place }) => (light !== "auto" ? light : place === "space" ? "night" : place === "neon" ? "party" : dark.matches ? "night" : "day");
const setLight = (name) => { scene.setLight(name); board.glow = scene.glow; };
const showPicture = (from) => { if (!from) { scene.setPicture(null); return; } new THREE.TextureLoader().load(from, (texture) => { if (worn().place === "picture" || wallpaper) scene.setPicture(texture); }, undefined, () => scene.setPicture(null)); };
let dressed = null;
const dress = () => {
  const now = worn(), moved = now.place !== dressed?.place;
  board.setLook(now);
  hammers.setLook(now);
  effects.setKind(now.bits);
  setPals(now);
  sound.setClick(now.click);
  scene.view = now.view;
  dressed = { ...now };
  places.setWeather(now.weather);
  if (moved) { if (now.place === "picture") { places.setPlace("picture").then(() => showPicture(ownPicture ?? recall("whack-picture", null))); } else places.setPlace(now.place).then(() => setLight(lightFor(worn()))); }
  setLight(lightFor(now));
  tune();
  game.wake = 1;
};
const setLook = (next) => { look = clean(next); keepLook(look); dress(); tell(); };
dark.addEventListener("change", () => setLight(lightFor(worn())));

// The square that shows which key arrows and controllers are on.
const marker = (() => {
  const path = (made, s) => { made.moveTo(-s, -s); made.lineTo(s, -s); made.lineTo(s, s); made.lineTo(-s, s); made.closePath(); return made; };
  const shape = path(new THREE.Shape(), 0.56);
  shape.holes.push(path(new THREE.Path(), 0.48));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff4a30", side: THREE.DoubleSide, depthTest: false, transparent: true }));
  mesh.renderOrder = 9;
  mesh.visible = false;
  board.group.add(mesh);
  return Object.assign(mesh, { key: board.keys.get("KeyG"), at: { x: 0.5, y: 0.5 }, left: 0 });
})();

// ---- the game
const game = { state: "menu", wake: 0, sheet: "intro", tab: "", best: 0 };
const newRound = (rules) => ({
  rules, play: null, time: 0, left: rules?.long ?? 60, lives: 3, slow: 0, strong: 0, fever: 0, heat: { all: 0, left: 0, right: 0 }, points: { all: 0, left: 0, right: 0 }, row: { all: 0, left: 0, right: 0 }, wait: { all: 0.3, left: 0.3, right: 0.3 },
  hits: 0, away: 0, wrong: 0, bombs: 0, sawBombs: 0, longest: 0, fastest: Infinity, slowest: { time: 0, key: null }, sum: 0, crew: 13, last: null, ticked: 11, times: new Map(), words: 0, copied: 0, won: false, news: [],
});
const rulesNow = () => (level ? { size: null, health: 26, off: [], ...level.rules } : { mode: options.mode, keys: options.keys, speed: options.speed, long: options.mode === "boss" ? 90 : Number(options.long), mix: null, off: prefs.off, health: 44, size: null });
let round = newRound();
let plans = [];
const later = (wait, run) => plans.push({ wait, run });
const mode = () => round.rules?.mode ?? options.mode;
const keysNow = () => round.rules?.keys ?? options.keys;
const sides = () => (mode() === "two" ? ["left", "right"] : ["all"]);
const sideOf = (key) => (mode() === "two" && game.state !== "idle" && game.state !== "menu" ? key.side : "all");
// Somebody is always around, also while you're only looking at the menu.
const resting = () => game.state === "idle" || game.state === "menu";
const live = () => game.state === "on" || resting() || game.state === "yours";
const timed = () => ["minute", "two", "words", "boss"].includes(mode());
const seen = new Map();
let hintLeft = 0;
const say = (text, long = 2.6) => { hint.textContent = text; hint.hidden = !text; hintLeft = long; };
const shout = (text, tone = "") => { big.dataset.tone = tone; big.replaceChildren(text ? make("span", {}, text) : ""); };
const bestName = () => `${options.mode}-${options.keys}-${options.speed}${options.long === "60" || !["minute", "two", "words"].includes(options.mode) ? "" : `-${options.long}`}`;
const bestSoFar = () => (level ? recall("whack-tour", {})[level.id]?.points : recall("whack-best", {})[bestName()]) ?? 0;

// Time can run slower, or stop for a blink when something big lands.
const flow = { now: 1, hold: 0, stop: 0, fast: 1, each: null };
const slowMotion = (speed, hold) => { if (!calm.matches) Object.assign(flow, { now: speed, hold }); };
const freeze = (time) => { if (!calm.matches && prefs.shake > 0) flow.stop = Math.max(flow.stop, time); };

// ---- music
const tune = () => {
  if (wallpaper && game.state === "idle") { music.stop(); return; }
  const song = prefs.song === "off" ? "off" : prefs.song !== "auto" ? prefs.song : round.rules && game.state !== "menu" && game.state !== "over" ? (mode() === "boss" ? "boss" : mode() === "copy" ? "off" : SONGS[worn().place]) : SONGS[worn().place];
  if (song === "off" || !song) music.stop(); else music.start(song);
};
const setPrefs = (more) => {
  Object.assign(prefs, more);
  remember("whack-wishes", prefs);
  music.setLoud(prefs.music);
  sound.setLoud(prefs.loud);
  scene.calmer = prefs.shake;
  scene.setQuality(prefs.quality);
  if (more.size) { fitBoard(); fitFields(); frameIt(); }
  tune();
  tell();
};

// ---- badges and everything I count
const has = new Set(recall("whack-badges", []));
const earn = (id) => {
  if (has.has(id) || resting()) return;
  const [, name] = BADGES.find(([one]) => one === id);
  has.add(id);
  remember("whack-badges", [...has]);
  round.news.push(name);
  sound.badge();
  const note = make("p", { className: "toast" }, make("b", {}, "■ "), name);
  find(".toasts").append(note);
  setTimeout(() => note.remove(), 3600);
};
const total = () => ({ rounds: 0, hits: 0, points: 0, keys: {}, ...recall("whack-total", {}) });

// ---- who comes up
const sayAt = (guest, up = 1) => board.spot(guest.key, guest.key.cap.position.y + up);
const invite = (key, kind, stay, more = {}) => {
  const need = kind === "crew" ? 3 : 1, free = pals.filter(({ busy }) => !busy).slice(0, need);
  if (free.length < need || key.resident) return null;
  key.hop = null;
  const guest = new Guest(board, key, kind, free, stay, more), quietly = resting() || game.state === "yours";
  guest.counts = more.counts ?? true;
  guest.cold = round.slow > 0;
  guest.onTaunt = () => { if (game.state === "on" && !guest.safe) sound.giggle(free[0].voice); };
  guest.onEscape = () => gotAway(guest);
  guest.onHop = () => { const near = freeKeys(sideOf(guest.key)).filter((one) => { const far = Math.hypot(one.x - guest.key.x, one.z - guest.key.z); return far > 1.1 && far < 3.6; }); if (near.length && !quietly) sound.swish(); return near.length ? any(near) : null; };
  guest.onArrive = () => { if (!quietly) sound.tock(); effects.dust(board.spot(guest.key, 0.2), { count: 3, size: 0.5, strong: 0.4 }); };
  guest.onLaunch = () => { if (!quietly || performance.now() - busyAt < 1500) (guest.bye === "rocket" ? sound.launch : sound.deflate)(); };
  guest.onTrail = (_, at) => { if (Math.random() < 0.3) effects.dust(board.group.localToWorld(at.clone()), { count: 1, size: guest.bye === "rocket" ? 0.7 : 0.4, strong: 0.5, speed: 0.4, long: 0.4 }); };
  guest.onVanish = (_, at) => { const spot = board.group.localToWorld(at.clone()); effects.burst(spot, { count: 5, colour: "#ffffff", speed: 2, up: 2, size: 0.1 }); if (!quietly) sound.twinkle(); };
  // Resting on the desktop they keep quiet, only your own hits make a sound.
  guest.onGone = () => { guests.delete(guest); if (!quietly && !guest.loose) sound.tap(); };
  guests.add(guest);
  if (!quietly && !more.from) later(more.soon ?? 0, () => { if (!guest.gone) sound.pop(free[0].voice); });
  if (!more.from) later(more.soon ?? 0, () => effects.dust(board.spot(key, 0.1), { count: 3, size: 0.5, strong: 0.28, colour: scene.light === "night" || scene.light === "party" ? "#b9b9c8" : "#ffffff" }));
  if (KINDS[kind].skin) board.wave(key, KINDS[kind].colour, 0.7);
  if (kind === "bomb") round.sawBombs += 1;
  if (game.state === "on" && TIPS[kind] && (seen.get(kind) ?? 0) < 2) { seen.set(kind, (seen.get(kind) ?? 0) + 1); say(TIPS[kind]); }
  return guest;
};

// How likely everybody is. p goes from 0 at the start of a round to 1 at the end.
const chancesAt = (p) => {
  const { mix, off, mode: how } = round.rules, clocks = timed() && round.left < 40 ? 0.05 : 0, hearts = how === "lives" && round.lives < 3 ? 0.05 : 0;
  const own = mix ? { ...mix, crew: 0 } : { tin: p > 0.12 ? 0.1 + p * 0.14 : 0, bomb: p > 0.05 ? 0.09 + p * 0.15 : 0, gold: 0.07, ice: p > 0.25 ? 0.045 : 0, clock: how === "two" ? 0 : clocks, heart: hearts, bolt: p > 0.3 ? 0.05 : 0, strong: p > 0.2 ? 0.04 : 0, runner: p > 0.15 ? 0.07 + p * 0.06 : 0, mum: p > 0.35 ? 0.06 : 0 };
  for (const kind of off) { own[kind] = 0; if (kind === "clock") own.heart = 0; }
  if (round.slow > 0) own.ice = 0;
  if (round.strong > 0) own.strong = 0;
  if (round.fever > 0) { own.bomb = 0; own.gold = (own.gold ?? 0) + 0.25; }
  return { mole: 1, ...own };
};
const pickKind = (p) => {
  const chances = chancesAt(p);
  let roll = Math.random() * Object.values(chances).reduce((a, b) => a + b, 0);
  for (const [kind, chance] of Object.entries(chances)) if ((roll -= chance) < 0) return kind;
  return "mole";
};
const freeKeys = (side = "all") => {
  const free = board.list.filter((key) => SETS[keysNow()](key) && !key.resident && key !== round.last && (side === "all" || key.side === side));
  // Not right in front of or behind another one, where they would hide each other.
  const clear = free.filter((key) => ![...guests].some((guest) => !guest.loose && Math.abs(guest.key.x - key.x) < 0.9 && Math.abs(guest.key.z - key.z) < 1.5));
  return clear.length ? clear : free;
};
const howTheyRise = (p) => { const roll = Math.random(); return roll < 0.5 ? "pop" : roll < 0.68 ? "jump" : roll < 0.84 ? "spin" : p < 0.55 ? "peek" : "pop"; };
const bringSomeone = (side, p, speed) => {
  const key = any(freeKeys(side));
  if (!key) return;
  round.last = key;
  const kind = pickKind(p);
  invite(key, kind, lerp(...speed.stay, p) * (0.88 + Math.random() * 0.24), { rise: kind === "gold" ? "pop" : howTheyRise(p), soon: speed.soon });
};

const gotAway = (guest) => {
  if (game.state !== "on" || guest.safe || guest.round !== round || !guest.counts) return;
  round.away += 1;
  if (guest.kind !== "mole" && guest.kind !== "tin" && guest.kind !== "runner") return;
  breakRow(sideOf(guest.key));
  if (mode() === "lives") loseLife(guest.key);
  show();
};
const loseLife = (key) => {
  round.lives -= 1;
  sound.lose();
  scene.shake(0.45);
  bump("clock");
  effects.pop(round.lives > 0 ? `${count(round.lives, "life", "lives")} left` : "that was the last one", board.spot(key, 1.2), { tone: "bad" });
  board.wave(key, "#ff2200", 1.3);
  if (round.lives <= 0) end();
};

const addPoints = (points, side) => { round.points[side] = Math.max(0, round.points[side] + points); if (points > 0) bump(side === "all" ? "points" : side); show(); };
const breakRow = (side) => { round.row[side] = 0; round.heat[side] = Math.max(0, round.heat[side] - 0.15); };

const wrong = (key) => {
  const side = sideOf(key), at = board.spot(key, 0.7);
  sound.wrong();
  effects.pop(round.row[side] >= 5 ? "row over" : "miss", at, { tone: "bad" });
  breakRow(side);
  round.wrong += 1;
  addPoints(-5, side);
};

const explode = (key, at) => {
  sound.boom();
  freeze(0.06);
  scene.shake(1);
  scene.flash(at, 70);
  buzz(1.4);
  effects.dust(at, { count: 9, size: 2.1, colour: "#2b2523", strong: 0.75, speed: 5, long: 1, up: 2.6 });
  effects.dust(at, { count: 7, size: 1.4, colour: "#ff8a2b", strong: 0.95, speed: 3.4, long: 0.42, up: 2 });
  effects.burst(at, { count: 14, colour: "#ff6a1f", speed: 8, up: 8 });
  effects.ring(at, { size: 5, colour: "#ff9a4a", long: 0.5 });
  board.wave(key, "#ff5a10", 2.6);
  board.knock(key, 3.4);
  for (const guest of guests) guest.scare();
  board.scatter(key, 9);
};

// The bar fills with every hit. Full means a few seconds where everything counts double.
const heatUp = (side, much) => {
  if (round.fever > 0 || mode() === "copy" || mode() === "words" && much < 0.02) return;
  round.heat[side] = Math.min(1, round.heat[side] + much);
  if (round.heat[side] < 1) return;
  round.fever = 8;
  for (const one of sides()) round.heat[one] = 0;
  earn("fever");
  sound.fever();
  shout("double!", "hot");
  later(1, () => shout(""));
  slowMotion(0.35, 0.35);
  scene.party = 1;
  board.scatter({ x: 0, z: 0 }, 5);
  for (const x of corners()) effects.confetti(board.group.localToWorld(new V(x, 0.6, 0)), 50);
};
const corners = () => [1.6 - board.half, board.half - 1.6];

let handed = "left";
const paintFor = (side) => (side === "all" ? worn().paint : HANDS[side]);
const strike = (key, x = key.x) => {
  if (!live()) return;
  const { play } = round, now = round, playing = game.state === "on";
  if (playing && play?.press) { play.press(key); return; }
  const side = sideOf(key), from = key.code === "Space" ? (handed = handed === "left" ? "right" : "left") : key.hand, colour = paintFor(side), size = round.strong > 0 && playing ? 1.75 : 1;
  scene.leanTo = clamp(key.x / 7, -1, 1);
  // He's lying on the keyboard, so every key hits him.
  if (playing && boss?.dizzy) {
    const { x: hx, y, z } = boss.head;
    hammers.swing({ x: hx, z, from, colour, big: Math.max(1.5, size), height: () => y, land: (tool) => { sound.TOOLS[tool](); sound.bonk(4 + Math.floor(Math.random() * 5)); board.push(key); board.knock({ x: hx, z: -2 }, 0.8); scene.shake(0.3); const at = board.group.localToWorld(new V(hx, y, z)); effects.ring(at, { size: 1.5, colour: "#ffd23e" }); boss?.hurt(0.5, at); round.hits += 1; addPoints(10, side); } });
    return;
  }
  const guest = key.resident, open = Boolean(guest?.open), good = open && (!playing || !play?.allows || play.allows(guest, key));
  if (key.code === "Space" && x === key.x) x += key.wide * (from === "left" ? -0.26 : 0.26);
  if (good) { guest.held = true; guest.took ??= play?.took?.() ?? Math.max(0, guest.shown); }
  hammers.swing({ x, z: key.z, from, colour, big: size, height: () => key.cap.position.y + CAP - 0.02, land: (tool) => land({ key, guest, good, open, side, x, now, tool }) });
};

const land = ({ key, guest, good, open, side, x, now, tool }) => {
  const scoring = game.state === "on" && now === round, at = board.spot(key, key.cap.position.y + CAP, x), strong = scoring && round.strong > 0;
  board.push(key);
  board.knock(key, (good ? 1 : 0.6) * (strong ? 2.2 : 1), x);
  sound.TOOLS[tool]();
  if (strong) { effects.ring(at, { size: 2.6, colour: "#ff9b2f" }); scene.shake(0.3); }
  if (good && !guest.gone) struck(guest, { side, x, at, scoring, strong }); else {
    sound.tock();
    effects.dust(at, { count: 3, size: 0.45, strong: 0.35 });
    board.wave(key, "#8f8f99", 0.5);
    // Space is where thumbs rest, and hitting somebody twice is only being sure.
    if (scoring && open && round.play?.refuse) round.play.refuse(key); else if (scoring && !guest && key.code !== "Space" && !strong) wrong(key);
  }
  // A huge hammer also gets whoever is next to it.
  if (strong) for (const other of [...guests]) if (other !== guest && other.open && !other.safe && other.key.code !== "Space" && Math.hypot(other.key.x - key.x, other.key.z - key.z) < 1.5) { other.held = true; other.took ??= other.shown; struck(other, { side, x: other.key.x, at: sayAt(other, CAP), scoring }); }
};

const goodbye = (guest, quick, row, strong) => {
  if (guest.kind === "ice") return "flat";
  const roll = Math.random();
  if (strong) return roll < 0.6 ? "rocket" : "flat";
  if (quick || times(row) >= 3) return roll < 0.4 ? "rocket" : roll < 0.55 ? "balloon" : roll < 0.75 ? "screw" : "bye";
  return roll < 0.46 ? "bye" : roll < 0.66 ? "flat" : roll < 0.84 ? "screw" : roll < 0.93 ? "balloon" : "rocket";
};

// Somebody got hit, by you or by something you set off.
const struck = (guest, { side, x, at, scoring, strong = false, chain = false }) => {
  const { kind, rule, key } = guest, quick = guest.took < 0.55 && kind !== "crew" && kind !== "toe" && !chain, bye = goodbye(guest, quick, round.row[side], strong), last = guest.hit(x, bye);
  if (kind === "bomb") {
    guest.finish();
    key.hop = { y: 0.4, v: 12, spin: 9, nod: 7, wait: 0, a: 0, b: 0, times: 0, loud: true };
    explode(key, at);
    if (!scoring) return;
    breakRow(side);
    round.bombs += 1;
    if (round.bombs === 5) earn("boom");
    effects.pop("boom", at, { big: true, tone: "bad" });
    addPoints(rule.points, side);
    if (mode() === "lives") loseLife(key);
    if (mode() === "boss") { round.left = Math.max(1, round.left - 5); effects.pop("5 seconds less", at, { tone: "bad" }); }
    return;
  }
  buzz(last ? 0.6 : 0.35);
  effects.ring(at, { size: last ? 1.5 : 0.9, colour: rule.colour });
  if (scoring) round.play?.struck?.(guest, last);
  if (!last) {
    if (kind === "tin") { sound.clang(); effects.burst(at, { count: 5, colour: "#dfe6f2", speed: 5 }); scene.shake(0.3); } else { sound.bonk(rule.hits - guest.left + 2); effects.burst(at, { count: 4 }); scene.shake(0.25); }
    if (kind === "crew") effects.pop(String(guest.left), at);
    board.wave(key, rule.colour, 0.9, x);
    return;
  }

  const special = kind === "gold" || kind === "crew" || kind === "bolt";
  freeze(special ? 0.055 : quick ? 0.03 : 0.018);
  sound.bonk(scoring ? round.row[side] : 2);
  if (guest.pals.length) sound.squeak(guest.pals[0].voice);
  if (bye === "screw") sound.spin();
  scene.shake(kind === "crew" ? 0.7 : 0.34);
  effects.burst(at, { count: special ? 12 : 7, colour: kind === "ice" ? "#9fe6ff" : any(["#ffd23e", "#ffd23e", worn().paint]) });
  effects.dust(at, { count: 4, size: 0.7, strong: 0.45 });
  if (kind === "gold") { sound.coins(); effects.burst(at, { count: 12, colour: "#ffb800", up: 7, speed: 3 }); scene.flash(at.clone().setY(at.y + 1), 40, "#ffcf5a"); }
  if (kind === "crew") { sound.coins(); effects.confetti(at, 50); board.scatter(key, 5); }
  if (kind === "ice") { sound.freeze(); if (game.state === "on") round.slow = 4.5; effects.burst(at, { count: 10, colour: "#d8f6ff", speed: 6 }); for (const other of guests) other.cold = true; }
  if (kind === "bolt") lightning(guest, side, at, scoring);
  if (kind === "mum") later(0.12, () => bringBabies(key));
  if (kind === "strong") { sound.grow(); if (scoring) round.strong = 7; }
  const colours = ["#ffffff", "#ffe08a", "#ffae3d", "#ff5fb0"];
  board.wave(key, KINDS[kind]?.skin ? rule.colour : colours[times(round.row[side]) - 1], KINDS[kind]?.skin ? 1.9 : 1, x);
  if (!scoring) return;

  if (kind === "clock") { round.left += 5; round.ticked = 11; sound.extra(); bump("clock"); }
  if (kind === "heart") { round.lives = Math.min(3, round.lives + 1); sound.extra(); bump("clock"); }
  const before = times(round.row[side]), row = (round.row[side] += 1), now = times(row), much = now * (round.fever > 0 ? 2 : 1);
  round.longest = Math.max(round.longest, row);
  round.hits += 1;
  if (!chain && kind !== "toe") {
    round.sum += guest.took;
    if (guest.took < round.fastest) round.fastest = guest.took;
    if (guest.took > round.slowest.time && kind !== "crew") round.slowest = { time: guest.took, key };
    if (key.wide === 1) round.times.set(key, round.times.has(key) ? (round.times.get(key) + guest.took) / 2 : guest.took);
    if (guest.took < 0.3 && mode() !== "words") earn("quick");
  }
  const points = (rule.points + (quick ? 5 : 0)) * much;
  const words = { crew: `all three! +${points}`, gold: `gold! +${points}`, ice: "brrr", clock: "+5 seconds", heart: "+1 life", bolt: `zap! +${points}`, strong: "huge hammer!", mum: `+${points}` };
  effects.pop(words[kind] ?? (quick ? `quick! +${points}` : `+${points}`), at, { big: special || kind === "strong" || kind === "clock" || kind === "heart" });
  if (now > before) { sound.level(now); effects.pop(`everything ×${now}`, at, { big: true }); effects.ring(at, { size: 4.5, colour: "#ffd23e", long: 0.6 }); bump("row"); }
  heatUp(side, 0.034 + (quick ? 0.016 : 0) + (special ? 0.05 : 0));
  addPoints(points, side);
  earn("first");
  if (row >= 10) earn("ten");
  if (row >= 30) earn("thirty");
  if (kind === "runner" && guest.hops === 0) earn("runner");
  if (kind === "baby") { guest.family.hit += 1; if (guest.family.hit === 2) earn("family"); }
};
const lightning = (from, side, at, scoring) => {
  sound.zap();
  scene.flash(at.clone().setY(at.y + 1), 60, "#a98bff");
  const others = [...guests].filter((guest) => guest !== from && guest.open && !guest.safe && guest.kind !== "toe");
  if (scoring && others.length >= 4) earn("storm");
  others.forEach((guest, i) => {
    guest.held = true;
    guest.took ??= guest.shown;
    later(0.06 + i * 0.05, () => { if (guest.gone) return; const spot = sayAt(guest, CAP); effects.zap(at, spot); guest.left = 1; struck(guest, { side: sideOf(guest.key), x: guest.key.x, at: spot, scoring: scoring && game.state === "on", chain: true }); });
  });
};
const bringBabies = (key) => {
  const near = board.list.filter((one) => one.wide === 1 && !one.resident && (resting() || SETS[keysNow()](one)) && Math.hypot(one.x - key.x, one.z - key.z) < 2.3 && one !== key), family = { hit: 0 };
  for (const one of shuffled(near).slice(0, 2)) { const baby = invite(one, "baby", 1.7, { rise: "jump", counts: false }); if (baby) Object.assign(baby, { family }); }
};

// ---- the different ways to play. Each one says what happens in between.
const crowdStep = (delta, p) => {
  const speed = SPEEDS[round.rules.speed], pace = (round.slow > 0 ? 0.35 : 1) * (round.fever > 0 ? 1.7 : 1);
  for (const side of sides()) {
    const here = [...guests].filter((guest) => !guest.loose && guest.state !== "out" && (side === "all" || guest.key.side === side)).length, most = Math.round(lerp(...speed.most, p) * (side === "all" ? 1 : 0.7)) + (round.fever > 0 ? 1 : 0);
    round.wait[side] -= delta * pace;
    if (round.wait[side] <= 0 && here < Math.max(1, most)) { bringSomeone(side, p, speed); round.wait[side] = lerp(...speed.gap, p) * (0.75 + Math.random() * 0.5) * (side === "all" ? 1 : 1.35); }
    // Never an empty board for long.
    if (here === 0) round.wait[side] = Math.min(round.wait[side], 0.22);
  }
  const { mix, off } = round.rules;
  if (mode() !== "two" && (mix ? mix.crew : !off.includes("crew")) && (round.crew -= delta) < 0) { if (invite(board.keys.get("Space"), "crew", lerp(...speed.stay, p))) round.crew = 17 + Math.random() * 6; else round.crew = 1; }
};
const wordList = () => {
  const own = prefs.words.toLowerCase().match(/\p{L}{2,12}/gu) ?? [], { size } = round.rules, keys = SETS[keysNow()], all = !level && own.length ? own : WORDS;
  const fits = all.filter((word) => (!size || word.length >= size[0] && word.length <= size[1]) && [...word].every((letter) => board.byLegend(letter)) && (all === own || keysNow() !== "middle" || [...word].every((letter) => keys(board.byLegend(letter)))));
  return shuffled(fits.length ? fits : ["ask", "dash", "flag", "glad", "hall", "salad", "flash", "glass"]);
};
const PLAYS = {
  minute: () => ({ step: crowdStep }), two: () => ({ step: crowdStep }), lives: () => ({ step: crowdStep }), calm: () => ({ step: (delta) => crowdStep(delta, 0.4) }),
  words: () => {
    const list = wordList();
    let n = 0, at = 0, word = "", keys = [], here = [], left = 0, all = 1, since = 0, pause = 0.2;
    const draw = (lost = false) => { find("[data-word]").replaceChildren(...[...word].map((letter, i) => make("span", { className: i < at ? "is-done" : i === at && !lost ? "is-next" : "" }, letter))); find("[data-word]").classList.toggle("is-lost", lost); find("[data-word]").style.setProperty("--long", word.length); };
    const next = () => {
      word = list[n++ % list.length];
      keys = [...word].map((letter) => board.byLegend(letter));
      at = 0;
      const p = clamp(round.time / 55, 0, 1);
      left = all = 1.4 + word.length * lerp(...SPEEDS[round.rules.speed].letter, p);
      since = round.time;
      here = [...new Set(keys)].map((key, i) => { key.resident?.finish(); const guest = invite(key, "mole", 99, { rise: any(["pop", "jump"]), soon: i * 0.05, calm: true, counts: false }); if (guest) guest.left = keys.filter((one) => one === key).length; return guest; });
      draw();
    };
    return {
      step(delta) {
        if (pause > 0) { if ((pause -= delta) <= 0) next(); return; }
        if (!word) return;
        left -= delta * (round.slow > 0 ? 0.35 : 1);
        board.bar = clamp(left / all, 0, 1);
        if (left > 0) return;
        for (const guest of here) if (guest && !guest.gone) { guest.calm = false; guest.stay = 0; guest.extra = 0; }
        breakRow("all");
        round.away += 1;
        sound.nope();
        draw(true);
        word = "";
        pause = 1;
      },
      took: () => round.time - since,
      allows: (guest, key) => key === keys[at],
      refuse: (key) => { sound.nope(); effects.pop("not yet", board.spot(key, 1.2), { tone: "bad" }); breakRow("all"); round.wrong += 1; addPoints(-5, "all"); },
      struck: (guest) => {
        if (guest.left > 0) { guest.took = undefined; addPoints(5, "all"); }
        at += 1;
        since = round.time;
        draw();
        if (at < keys.length) return;
        round.words += 1;
        if (round.words === 10) earn("words");
        const bonus = word.length * 10 * times(round.row.all);
        later(0.08, () => { sound.coins(); effects.pop(`${[...word].join("")}! +${bonus}`, board.spot({ x: 0, z: -0.5 }, 1), { big: true }); word = ""; });
        addPoints(bonus, "all");
        heatUp("all", 0.14);
        pause = 0.42;
      },
    };
  },
  copy: () => {
    const seq = [];
    let at = 0, mine = false, shown = 0;
    const visit = (key, wrongOne = false) => {
      key.resident?.finish();
      const guest = invite(key, wrongOne ? "gold" : "mole", 0.42, { rise: "pop", counts: false });
      if (guest) guest.held = false;
      sound.sing((key.x + 7) / 14);
      board.wave(key, wrongOne ? "#ffc93c" : "#ffffff", 1.5);
      return guest;
    };
    const showAll = (more) => {
      mine = false;
      at = 0;
      const free = freeKeys(), each = Math.max(0.34, { slow: 0.75, normal: 0.6, fast: 0.44 }[round.rules.speed] - seq.length * 0.012);
      for (let i = 0; i < more; i += 1) { const pick = any(free.filter((key) => key !== seq.at(-1))); if (pick) seq.push(pick); }
      shown = seq.length;
      say("Watch…", 60);
      seq.forEach((key, i) => later(0.5 + i * each, () => visit(key)));
      later(0.5 + seq.length * each + 0.35, () => { mine = true; say("Now you.", 60); });
    };
    later(0, () => showAll(3));
    return {
      step() { board.bar = shown ? at / shown : 0; },
      press(key) {
        if (!mine) { sound.tap(); return; }
        if (key === seq[at]) {
          const guest = visit(key);
          guest?.pals[0].do("clap");
          at += 1;
          round.hits += 1;
          addPoints(5 * at, "all");
          round.copied = Math.max(round.copied, at);
          if (at === 8) earn("memory");
          if (at < seq.length) return;
          mine = false;
          sound.coins();
          effects.pop(`right! +${seq.length * 10}`, board.spot(key, 1.4), { big: true });
          effects.confetti(board.spot(key, 1), 40);
          addPoints(seq.length * 10, "all");
          later(1.1, () => showAll(1));
        } else {
          mine = false;
          round.wrong += 1;
          sound.nope();
          board.knock(key, 1.2);
          const right = seq[at];
          loseLife(key);
          if (game.state !== "on") return;
          say("It was the gold one. Once more.", 60);
          later(0.3, () => visit(right, true));
          later(1.5, () => showAll(0));
        }
      },
    };
  },
  boss: () => {
    boss ??= new Boss({ scene, board, effects, invite: (key, kind, stay, more) => { const guest = invite(key, kind, stay, more); if (guest) guest.round = round; return guest; }, addGuest: (toe) => { guests.add(toe); toe.onGone = () => guests.delete(toe); }, keys: () => freeKeys(), cheer: (text) => { if (text) say(text, 3); } });
    boss.onBeaten = () => { round.won = true; slowMotion(0.18, 0.9); scene.zoom(new V(0, 2.4, -board.deep - 2), 1.3); scene.flash(new V(0, 4, -board.deep), 90, "#ffffff"); shout("got him!", "hot"); later(1.6, () => shout("")); later(3.4, end); };
    boss.begin({ animal: worn().who === "mix" ? undefined : worn().who, health: round.rules.health });
    return { step() { board.bar = boss.part; } };
  },
};
let boss = null;

// ---- what the picture says
const shown = {};
const put = (name, text) => { if (shown[name] === text) return; shown[name] = text; find(`[data-${name}]`, hud).textContent = text; };
const bump = (name) => { const element = find(`[data-${name}]`, hud); if (!element || calm.matches) return; element.getAnimations().forEach((one) => one.cancel()); element.animate([{ scale: 1.28 }, { scale: 1 }], { duration: 260, easing: "cubic-bezier(.16,1.4,.3,1)" }); };
let rolling = 0;
const show = () => {
  const how = mode(), two = how === "two", row = round.row.all;
  put("row", !two && row > 1 ? `${row} in a row${times(row) > 1 ? ` ×${times(row)}` : ""}` : "");
  put("best", !two && game.best ? `best ${game.best}` : "");
  put("left", String(round.points.left));
  put("right", String(round.points.right));
  const lives = how === "lives" || how === "copy";
  put("clock", lives ? "■".repeat(Math.max(0, round.lives)) + "□".repeat(3 - Math.max(0, round.lives)) : how === "calm" ? "∞" : String(Math.max(0, Math.ceil(round.left))));
  put("extra", [round.fever > 0 ? `double ${Math.ceil(round.fever)}` : "", round.strong > 0 ? `huge hammer ${Math.ceil(round.strong)}` : "", round.slow > 0 ? `slow ${Math.ceil(round.slow)}` : ""].filter(Boolean).join("   "));
  const heat = round.fever > 0 ? round.fever / 8 : round.heat.all;
  hud.style.setProperty("--heat", heat.toFixed(3));
  if (level?.stars) hud.style.setProperty("--goal", clamp(round.points.all / level.stars[2], 0, 1).toFixed(3));
  if (how === "boss" && boss) hud.style.setProperty("--boss", boss.part.toFixed(3));
};
// The desktop app shows some of this in its menu, and hands all of it to your other screens.
let hushed = false;
const tell = (more = {}) => {
  area.dataset.state = game.state;
  if (wallpaper && !hushed) window.webkit?.messageHandlers?.desk?.postMessage({ state: game.state, mine: JSON.stringify({ look, prefs, options, quiet: sound.isMuted() }), ...more });
};
const go = (state, more) => { game.state = state; tell(more); tune(); };

// ---- what the camera sees
const outer = { top: 0, bottom: 0 };
const VIEWS = {
  full: { ready: { x: [-8.4, 8.4], z: [-4.6, 3.2] }, keyboard: { x: [-7.9, 7.9], z: [-3, 3.1], up: 50, side: -0.12 }, hammer: { x: [-3.6, 3.6], z: [-2.1, 2.1], up: 38, side: 0.16 }, them: { x: [-3.5, 3.1], z: [-1.2, 1.4], up: 36, near: 6 }, place: { x: [-9.5, 9.5], z: [-6.5, 3.4], up: 34 }, play: { x: [-7.9, 7.9], z: [-3, 3.1] }, sound: { x: [-7.9, 7.9], z: [-3, 3.1], up: 44, side: 0.1 } },
  // A long keyboard in a wide picture: from lower down, and only the front of it.
  pocket: { ready: { x: [-3, 3], z: [-3.4, 4.9], up: 35, side: 0.2 }, keyboard: { x: [-2.9, 2.9], z: [-2.4, 4.9], up: 42, side: -0.2 }, hammer: { x: [-2.8, 2.8], z: [-0.4, 3.6], up: 36, side: 0.16 }, them: { x: [-2.8, 2.8], z: [1, 3], up: 33, near: 6 }, place: { x: [-3.6, 3.6], z: [-8.4, 5], up: 31, side: 0.14 }, play: { x: [-3, 3], z: [-3.4, 4.9], up: 36, side: 0.1 }, sound: { x: [-3, 3], z: [-3.4, 4.9], up: 36, side: -0.16 } },
};
// Pages come from below on phones, and on tablets that are held upright. The styles use the same rule.
const fromBelow = matchMedia("(max-width: 760px), (max-width: 1100px) and (orientation: portrait)"), narrow = () => fromBelow.matches && !wallpaper, short = () => area.clientHeight < 480;
const range = () => {
  const { state } = game, { size, half: w, deep: d } = board, small = size === "pocket", close = narrow() || short(), air = close ? [18, 14] : [40, 40], beside = close || wallpaper ? air : [24, 158];
  if (state === "yours") return { air, ...(VIEWS[size][game.tab] ?? VIEWS[size].keyboard) };
  if (state === "idle") return { x: [-w - 3.9, w + 3.9], z: [-3, 3.1] };
  if (state === "menu") return small ? { x: [-2.9, 2.9], z: [-3.2, 4.9], up: 35, side: 0.26, air } : { x: [-8, 8], z: [-3.2, 3.2], up: 41, side: 0.24, air: beside };
  if (state === "over") return small ? { x: [-2.9, 2.9], z: [-3.2, 4.9], up: 42, side: -0.14, air } : { x: [-7.9, 7.9], z: [-3, 3.1], up: 52, side: -0.1, air: beside };
  const back = -d - 3, also = mode() === "boss" ? [new V(-2.4, 5, back), new V(2.4, 5, back), new V(0, 6.9, back)] : [], up = look.view + (small ? 13 : short() ? 9 : 0);
  // As close as it gets with every key you need still in the picture. Fingers need them even bigger.
  if (!touch && !upright() && !small) return { x: keysNow() === "everything" ? [-8.15, 8.15] : [-7.35, 6.05], z: [-2.9, 3.1], also };
  const all = board.list.filter((key) => SETS[keysNow()](key)), xs = all.map(({ x }) => x), zs = all.map(({ z }) => z);
  return { x: [Math.min(...xs) - 0.7, Math.max(...xs) + 0.7], z: [Math.min(...zs) - 0.6, d - 0.05], up, also, air: short() ? [30, 6] : small ? [66, 22] : close ? [74, 40] : [66, 40] };
};
// Panels take their part of the picture, and the keyboard moves to what is left.
const frameIt = (smoothly = true) => {
  const slim = narrow(), sheet = !intro.hidden ? intro : !over.hidden && game.state !== "paused" ? over : null, { edges } = scene;
  Object.assign(edges, { left: 0, right: 0, top: outer.top, bottom: outer.bottom });
  if (!wallpaper && sheet) { if (slim) edges.bottom = sheet.offsetHeight; else edges.left = sheet.offsetWidth; }
  if (!panel.hidden) { if (slim) edges.bottom = Math.max(edges.bottom, panel.offsetHeight); else edges.right = panel.offsetWidth; }
  scene.fit(range(), smoothly);
};

const clearAll = () => {
  plans = [];
  for (const guest of [...guests]) guest.finish(0);
  guests.clear();
  boss?.end();
  effects.clear();
  shout("");
  say("");
  board.hideHeat();
  for (const key of board.list) { key.held = false; key.rattle = 0; }
  Object.assign(flow, { now: 1, hold: 0, stop: 0 });
  scene.party = 0;
  scene.close = 0;
  scene.turnTo = 0;
  board.groove = 0;
  area.classList.remove("is-cold", "is-last", "is-hot");
  find("[data-word]").replaceChildren();
  music.pace(1);
  music.muffle(false);
};

// Squares cover the picture in a wave, something changes behind them, and they leave again.
let wiping = null;
const wipe = (run) => {
  if (calm.matches || wallpaper) { run(); return Promise.resolve(); }
  // Somebody was quicker than the squares, so only the last thing they wanted counts.
  if (wiping) { if (wiping.run) { wiping.run = run; return wiping.done; } return wiping.done.then(() => wipe(run)); }
  const now = (wiping = { run });
  now.done = cover(() => { const what = now.run; now.run = null; what(); }).then(() => { wiping = null; });
  return now.done;
};
const cover = (run) => new Promise((done) => {
  const box = find(".wipe"), across = 12, down = Math.max(4, Math.round((area.clientHeight / area.clientWidth) * across));
  box.style.setProperty("--across", across);
  box.replaceChildren(...Array.from({ length: across * down }, (_, i) => { const square = make("i"); square.style.setProperty("--late", `${((i % across) + Math.floor(i / across)) * 16}ms`); return square; }));
  box.dataset.go = "in";
  sound.swish();
  const long = (across + down) * 16 + 240;
  setTimeout(() => { run(); setTimeout(() => { box.dataset.go = "out"; setTimeout(() => { box.replaceChildren(); delete box.dataset.go; done(); }, long); }, 90); }, long);
});

let first = true;
const start = async (which = null) => {
  sound.wake();
  const next = which && which.id ? which : null, moves = next && next.look.place !== places.name || level && !next;
  if (moves || wiping) { game.wake = 9; await wipe(() => { level = next; begin(); }); return; }
  level = next;
  begin();
};
const begin = () => {
  clearAll();
  fitBoard();
  round = newRound(rulesNow());
  game.best = bestSoFar();
  rolling = 0;
  dress();
  hud.hidden = false;
  Object.assign(hud.dataset, { mode: round.rules.mode, tour: level?.stars ? "yes" : "no" });
  intro.hidden = over.hidden = panel.hidden = true;
  over.inert = panel.inert = true;
  document.activeElement?.blur?.();
  canvas.focus({ preventScroll: true });
  go("count");
  frameIt(!first || wallpaper);
  show();
  put("points", "0");
  board.bar = 1;
  if (level?.stars) for (const [i, mark] of find(".hud__goal").querySelectorAll("b").entries()) { mark.style.left = `${(level.stars[i] / level.stars[2]) * 100}%`; mark.textContent = "☆"; }
  let wait = 0.5;
  if (first && !wallpaper && !level) { scene.sweep(); wait = 1.6; }
  first = false;
  if (level) { shout(`${level.id}  ${level.name}`, "card"); say(level.note, 4.4); later(1.7, () => shout("")); wait = 2.1; } else say(mode() === "two" ? (pocket() ? "Top half against bottom half." : "Left hand side against right hand side.") : mode() === "words" ? "Type the word at the top." : mode() === "copy" ? "Watch who comes up." : mode() === "boss" ? "Hit whoever he throws at you." : touch ? "Tap the ones that come up." : "Hit the key they’re wearing.", wait + 2.6);
  for (const n of [3, 2, 1]) {
    const from = board.keys.get(pocket() ? { 3: "KeyT", 2: "KeyG", 1: "KeyB" }[n] : `Digit${n}`);
    later(wait, () => { invite(from, "mole", 0.24, { counts: false, rise: "jump" }); shout(String(n)); sound.count(); board.wave(from, "#ff4a30", 1.2); });
    wait += 0.62;
  }
  later(wait, () => { shout("whack!"); sound.count(true); board.wave(board.keys.get("KeyH"), "#ffd23e", 2); go("on"); round.play = PLAYS[round.rules.mode](); });
  later(wait + 0.7, () => shout(""));
};

const end = () => {
  if (game.state !== "on") return;
  go("ending");
  const how = mode(), two = how === "two", won = round.won, points = (round.points.all += won ? Math.round(round.left) * 10 : 0), record = !two && points > 0 && points > game.best;
  if (how === "boss" && !won) boss.laugh();
  if (level) finishLevel(points, won); else if (record) remember("whack-best", { ...recall("whack-best", {}), [bestName()]: points });
  const sum = total();
  Object.assign(sum, { rounds: sum.rounds + 1, hits: sum.hits + round.hits, points: sum.points + points });
  for (const [key, time] of round.times) sum.keys[key.code] = sum.keys[key.code] ? sum.keys[key.code] * 0.7 + time * 0.3 : time;
  remember("whack-total", sum);
  if (points >= 1000) earn("thousand");
  if (points >= 3000) earn("many");
  if (round.hits >= 20 && !round.wrong) earn("clean");
  if (round.sawBombs >= 5 && !round.bombs) earn("brave");
  if (how === "minute" && round.rules.long >= 60 && round.hits >= 20 && !round.away) earn("home");
  if (won) earn("boss");
  sound.fizz(false);
  if (!won || how !== "boss") sound.finish();
  music.push(0.4);
  area.classList.remove("is-cold", "is-last", "is-hot");
  Object.assign(round, { slow: 0, strong: 0, fever: 0 });
  scene.party = 0;
  for (const guest of guests) guest.scare();
  shout(won ? "you got it back" : how === "lives" || how === "copy" ? "game over" : how === "calm" ? "enough" : how === "boss" ? "too late" : "time!");
  // Everybody comes up to celebrate, whoever won.
  later(0.9, () => {
    shout("");
    celebrate();
    if (record) { shout("new best"); for (const x of [...corners(), 0]) effects.confetti(board.group.localToWorld(new V(x, 0.6, 0)), 70); }
  });
  later(wallpaper ? 2.6 : 2.5, () => showResults(record));
};
const celebrate = () => {
  const spots = [];
  for (const key of shuffled(board.list.filter((one) => one.wide === 1 && !one.resident))) if (spots.length < 8 && !spots.some((one) => Math.abs(one.x - key.x) < 1.6 && Math.abs(one.z - key.z) < 1.5)) spots.push(key);
  board.groove = 1;
  spots.forEach((key, i) => later(i * 0.07, () => { const guest = invite(key, "mole", 999, { rise: "jump", counts: false, calm: true }); if (guest) for (const pal of guest.pals) { pal.dance = 1; pal.want.gape = 0.8; } }));
};

// ---- the tour
const starsFor = (points, won) => (level.stars ? level.stars.filter((need) => points >= need).length : won ? 1 + (round.left > 20) + (round.left > 40) : 0);
const finishLevel = (points, won) => {
  const all = recall("whack-tour", {}), before = all[level.id] ?? { stars: 0, points: 0 }, stars = starsFor(points, won);
  round.stars = stars;
  remember("whack-tour", { ...all, [level.id]: { stars: Math.max(stars, before.stars), points: Math.max(points, before.points) } });
  if (stars && level.id === LEVELS.at(-1).id) earn("tour");
  const now = recall("whack-tour", {});
  if (LEVELS.every(({ id }) => now[id]?.stars === 3)) earn("stars");
};
const isOpen = (i) => i === 0 || (recall("whack-tour", {})[LEVELS[i - 1].id]?.stars ?? 0) > 0;

// ---- pages at the side
const fill = (sheet, title, ...parts) => { sheet.replaceChildren(make("h1", { className: "sheet__title", tabIndex: -1 }, title), make("div", { className: "detail" }, ...parts)); sheet.scrollTop = 0; };
const over2 = (text) => make("p", { className: "detail__over" }, text), body = (text) => make("p", { className: "detail__body" }, text), aside = (text) => make("p", { className: "detail__aside" }, text), buttons = (...all) => make("div", { className: "buttons" }, ...all.filter(Boolean));
const showResults = (record) => {
  const how = mode(), two = how === "two", { left, right, all: points } = round.points, now = round;
  shout("");
  board.groove = 0.6;
  if (round.times.size > 3 && !two) board.showHeat(round.times);
  const next = level && round.stars ? LEVELS[LEVELS.findIndex(({ id }) => id === level.id) + 1] : null, here = level;
  const [one, other] = pocket() ? ["top", "bottom"] : ["left", "right"], title = two ? (left === right ? "a draw" : left > right ? `${one} wins` : `${other} wins`) : level ? level.name : `${points} points`;
  const again = button("[ again → ]", () => start(here), { main: !next }), change = button(wallpaper ? "[ done ]" : level ? "[ the tour ]" : "[ change it ]", level && !wallpaper ? () => { over.hidden = true; showTour(); } : back);
  const told = [
    two ? (pocket() ? `${left} for the top half and ${right} for the bottom.` : `${left} for the left side and ${right} for the right.`) : how === "copy" ? `You copied ${round.copied} in a row.` : how === "boss" ? (round.won ? `You got the esc key back with ${Math.round(round.left)} seconds left.` : "He still has the esc key.") : how === "words" ? `You typed ${count(round.words, "word")}, and ${round.away} got away.` : `You hit ${round.hits} and ${round.away} got away.`,
    round.bombs ? `You set off ${count(round.bombs, "bomb")}.` : "",
  ].filter(Boolean).join(" ");
  const pressed = round.hits + round.wrong, rows = [
    ["right keys", pressed ? `${Math.round((round.hits / pressed) * 100)}%` : "", pressed > 0], ["fastest", seconds(round.fastest), Number.isFinite(round.fastest)], ["usually", seconds(round.sum / Math.max(1, round.hits)), round.sum > 0 && round.hits > 4], ["longest row", String(round.longest), round.longest > 1], ["slowest key", `${round.slowest.key?.legend.toLowerCase()}, ${seconds(round.slowest.time)}`, round.slowest.key && round.hits > 4],
  ].filter(([, , on]) => on && !two);
  const stars = level ? make("p", { className: "stars", ariaLabel: `${count(round.stars, "star")} out of three` }, ...[0, 1, 2].map((i) => make("span", { className: i < round.stars ? "is-on" : "" }, i < round.stars ? "★" : "☆"))) : null;
  const goal = level && round.stars < 3 ? (level.stars ? `${level.stars[round.stars]} points for ${round.stars ? "the next star" : "a star"}` : round.won ? "beat him faster for more stars" : "beat him to go on") : "";
  fill(over, title,
    over2(two ? "time’s up" : record ? "that’s a new best" : game.best ? `your best is ${Math.max(game.best, points)}` : level ? `${level.id} ${level.world.name}` : "that’s it"), stars, level && !two ? make("p", { className: "sum" }, `${points} points`) : null, body(told),
    rows.length ? make("table", { className: "stats" }, make("tbody", {}, ...rows.map(([name, value]) => make("tr", {}, make("td", {}, name), make("td", {}, value))))) : null,
    round.news.length ? body(`New: ${round.news.join(", ")}.`) : null,
    buttons(change, again, next ? button("[ next → ]", () => start(next), { main: true }) : null),
    aside(goal || (round.times.size > 3 && !two ? "the keys show how quick you were, green is quick and red isn’t" : `${MODES[how]}, ${KEYS[keysNow()]}, ${SPEEDS[round.rules.speed].name}`)),
  );
  over.hidden = false;
  go("over", { points });
  openSheet(over, next ? over.querySelector(".buttons .button:last-child") : again);
  frameIt();
  if (stars) for (let i = 0; i < round.stars; i += 1) setTimeout(() => { if (round === now && !over.hidden) { stars.children[i].classList.add("is-in"); sound.star(i); scene.shake(0.25); } }, 420 + i * 330);
  // The number counts up.
  const sum = level ? find(".sum", over) : two ? null : find(".sheet__title", over), startAt = performance.now();
  if (sum && points && !calm.matches) { const tick = () => { if (!sum.isConnected) return; const k = Math.min(1, (performance.now() - startAt) / 900); sum.textContent = `${Math.round(points * (1 - (1 - k) ** 3))} points`; if (k < 1) requestAnimationFrame(tick); }; tick(); }
};
// Fingers are still flying, so the buttons wait a moment before they work.
const openSheet = (sheet, main, wait = 750) => {
  sheet.hidden = false;
  sheet.inert = true;
  setTimeout(() => { if (sheet.hidden) return; sheet.inert = false; main?.focus({ preventScroll: true, focusVisible: false }); }, wait);
  game.wake = 0.9;
};
const showTour = () => {
  const all = recall("whack-tour", {}), got = LEVELS.reduce((sum, { id }) => sum + (all[id]?.stars ?? 0), 0);
  let main = null;
  fill(over, "the tour",
    over2(`${got} of ${LEVELS.length * 3} stars`), body("Six places, and at the end of each one somebody big who took my esc key. One star opens the next level."),
    ...WORLDS.map((world, w) => make("section", { className: "world" }, make("h2", {}, world.name), make("div", { className: "levels" }, ...world.levels.map((_, l) => {
      const i = LEVELS.findIndex(({ id }) => id === `${w + 1}-${l + 1}`), one = LEVELS[i], stars = all[one.id]?.stars ?? 0, open = isOpen(i);
      const made = make("button", { type: "button", className: "level", disabled: !open, title: open ? one.note : "", on: { click: () => start(one) } }, make("b", {}, one.rules.mode === "boss" ? "esc" : one.id), make("span", {}, one.name), make("small", { ariaLabel: `${count(stars, "star")}` }, "★".repeat(stars) + "☆".repeat(3 - stars)));
      if (open && !stars) main ??= made;
      return made;
    })))),
    buttons(button("[ ← back ]", back)),
  );
  intro.hidden = panel.hidden = panel.inert = true;
  over.hidden = false;
  if (level) { level = null; clearAll(); dress(); }
  if (game.state !== "menu") { round = newRound(); go(wallpaper ? "yours" : "menu"); }
  hud.hidden = true;
  openSheet(over, main, 120);
  frameIt();
};
const showBadges = () => {
  const sum = total(), slow = Object.entries(sum.keys).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code]) => board.keys.get(code)?.legend.toLowerCase()).filter(Boolean);
  fill(over, "badges",
    over2(`${has.size} of ${BADGES.length}`), body(sum.rounds ? `You played ${count(sum.rounds, "round")} and hit ${sum.hits} of them. That’s ${sum.points} points.${slow.length === 3 ? ` Your slowest keys are ${slow[0]}, ${slow[1]} and ${slow[2]}.` : ""}` : "You haven’t played yet, so there’s nothing here."),
    make("ul", { className: "badges" }, ...BADGES.map(([id, name, how]) => make("li", { className: has.has(id) ? "is-on" : "" }, make("b", {}, `${has.has(id) ? "■" : "□"} ${name}`), make("span", {}, how)))), buttons(button("[ ← back ]", back)),
  );
  intro.hidden = true;
  if (Object.keys(sum.keys).length > 5) board.showHeat(new Map(Object.entries(sum.keys).map(([code, time]) => [board.keys.get(code), time]).filter(([key]) => key)));
  openSheet(over, over.querySelector(".buttons .button"), 120);
  frameIt();
};

const back = () => {
  const leave = () => {
    level = null;
    clearAll();
    over.hidden = panel.hidden = true;
    over.inert = panel.inert = true;
    hud.hidden = !wallpaper;
    round = newRound();
    if (wallpaper) { idle(); return; }
    intro.hidden = false;
    go("menu");
    dress();
    frameIt();
    find("[data-go]").focus({ preventScroll: true, focusVisible: false });
  };
  if (level && !wallpaper && level.look.place !== look.place) wipe(leave); else leave();
};

const pauseSwitches = () => {
  const loud = button("", () => { setQuiet(!sound.isMuted()); name(); }), name = () => { loud.textContent = sound.isMuted() ? "sound off" : "sound on"; loud.setAttribute("aria-pressed", String(!sound.isMuted())); };
  name();
  return make("div", { className: "chips chips--pause" }, loud, button("lights", () => { nextLight(); game.wake = 0.6; }));
};
let pausedFrom = null;
const pause = () => {
  if (game.state !== "on" && game.state !== "count") return;
  pausedFrom = game.state;
  sound.fizz(false);
  go("paused");
  music.muffle(true);
  const carryOn = button("[ carry on → ]", resume, { main: true }), here = level;
  fill(over, "paused", over2(level ? `${level.id} ${level.name}` : MODES[mode()]), body(level ? level.note : "They’re waiting under there."), pauseSwitches(), buttons(button("[ stop ]", mode() === "calm" && round.hits ? () => { over.hidden = true; game.state = "on"; music.muffle(false); end(); } : back), button("[ start again ]", () => start(here)), carryOn));
  openSheet(over, carryOn);
};
const resume = () => {
  if (game.state !== "paused") return;
  over.hidden = true;
  over.inert = true;
  canvas.focus({ preventScroll: true });
  frameIt(false);
  shout("ready?");
  // A second to get your fingers back on the keys.
  setTimeout(() => { if (game.state === "paused" && over.hidden) { shout(""); music.muffle(false); go(pausedFrom); } }, 900);
  game.wake = 1;
};

let started = false;
// Nobody is playing: they look around, and you can still hit them.
const idle = () => {
  clearAll();
  round = newRound();
  round.wait.all = 1.2;
  hud.hidden = false;
  hud.dataset.mode = "idle";
  go("idle");
  dress();
  frameIt(started);
  started = true;
};

// ---- making it yours
const workshop = new Workshop({
  box: panel, prefs, setPrefs, isDesk: wallpaper, somebody: SOMEBODY,
  getLook: () => look,
  setLook(next) { setLook(next); earnQuietly("yours"); },
  setPicture(from) { ownPicture = from; remember("whack-picture", from); if (look.place === "picture") showPicture(from); },
  onTab(name) { game.tab = name; for (const guest of [...guests]) guest.scare(); demo.wait = 0.25; frameIt(); },
  takePicture() { scene.update(0); scene.composer.render(0); return new Promise((done) => canvas.toBlob(done, "image/png")); },
  copyPicture(picture) { const reader = new FileReader(); reader.onload = () => tell({ picture: reader.result }); reader.readAsDataURL(picture); },
  close: () => back(),
});
const earnQuietly = (id) => { if (!has.has(id)) { has.add(id); remember("whack-badges", [...has]); } };
const showYours = (tab) => {
  clearAll();
  level = null;
  round = newRound();
  intro.hidden = over.hidden = true;
  over.inert = true;
  hud.hidden = true;
  panel.hidden = false;
  panel.inert = false;
  go("yours");
  dress();
  workshop.open(tab);
  frameIt();
};
// While you change things, somebody shows you what it does.
const demo = { wait: 0, turn: 0 };
const demoStep = (delta) => {
  if ((demo.wait -= delta) > 0) return;
  demo.turn += 1;
  if (game.tab === "them") {
    demo.wait = 0.5;
    for (const code of pocket() ? ["KeyZ", "KeyC", "KeyB"] : ["KeyD", "KeyG", "KeyJ"]) { const key = board.keys.get(code); if (!key.resident && Math.random() < 0.8) invite(key, "mole", 2.4 + Math.random() * 1.6, { rise: any(["pop", "jump", "spin", "peek"]) }); }
  } else if (game.tab === "hammer" || game.tab === "sound") {
    demo.wait = 1.05;
    const key = board.keys.get(any(["KeyF", "KeyG", "KeyH", "KeyJ", "KeyC", "KeyN"])), guest = invite(key, "mole", 2, { rise: "pop" });
    if (guest) later(0.5, () => { if (guest.open) { busyAt = performance.now(); strike(key); } });
  } else if (game.tab === "keyboard" || game.tab === "ready") {
    demo.wait = game.tab === "ready" ? 0.9 : 0.42;
    const key = any(board.list.filter((one) => one.wide === 1 && !one.resident));
    if (game.tab === "ready" && guests.size < 5) invite(key, any(["mole", "mole", "mole", "gold", "runner", "tin"]), 2.6, { rise: howTheyRise(0) });
    else { key.held = true; sound.tap((key.x + 7) / 14); board.wave(key, look.tint, 0.8); later(0.12, () => { key.held = false; }); }
  } else { demo.wait = 0.9; if (guests.size < 4) invite(any(freeKeys()), any(["mole", "mole", "runner", "gold"]), 2.8, { rise: howTheyRise(0) }); }
};
// The menu plays by itself.
const showOff = (delta) => {
  if ((demo.wait -= delta) > 0) return;
  demo.wait = 0.75 + Math.random() * 0.7;
  if (performance.now() - busyAt < 4000) return;
  const target = [...guests].find((guest) => guest.open && !guest.safe && guest.shown > 0.7);
  if (target) strike(target.key);
};

// ---- every frame
const step = (delta) => {
  if (game.state === "on") {
    const how = mode(), p = how === "lives" || how === "calm" ? 1 - Math.exp(-round.time / 55) : clamp(round.time / (round.rules.long * 0.92), 0, 1);
    round.time += delta;
    for (const power of ["slow", "strong", "fever"]) if (round[power] > 0 && (round[power] -= delta) <= 0) { round[power] = 0; if (power === "strong") sound.shrink(); if (power === "fever") scene.party = 0; if (power === "slow") for (const guest of guests) guest.cold = false; }
    if (timed() && !round.won) {
      round.left -= delta;
      const whole = Math.ceil(round.left);
      if (whole < round.ticked && whole > 0 && whole <= 10) { round.ticked = whole; sound.tick(whole <= 3); }
      if (round.left <= 0) { round.left = 0; show(); end(); return; }
    }
    if (how !== "words" && how !== "copy" && how !== "boss") board.bar = how === "calm" ? 1 : how === "lives" ? round.lives / 3 : Math.min(1, round.left / round.rules.long);
    round.play?.step(delta, p);
    for (const guest of guests) guest.round ??= round;
  } else if (resting()) {
    round.wait.all -= delta;
    const crowd = game.state === "menu" ? 4 : 3;
    if (round.wait.all < 0) { round.wait.all = ((game.state === "menu" ? 0.7 : 1.6) + Math.random() * (game.state === "menu" ? 1.3 : 4)) * (wallpaper && performance.now() - seenAt > 60000 ? 3 : 1); if (guests.size < crowd) { const key = any(freeKeys()), roll = Math.random(); if (key) { round.last = key; invite(key, roll < 0.05 ? "gold" : roll < 0.1 ? "tin" : roll < 0.18 ? "runner" : roll < 0.21 ? "mum" : "mole", 3.4 + Math.random() * 3, { rise: any(["pop", "peek", "spin", "jump", "slow"]) }); } } }
    if (game.state === "menu") showOff(delta);
    board.bar = 0.5 + 0.5 * Math.sin(board.clock * 0.5);
  } else if (game.state === "yours") { demoStep(delta); board.bar = 0.5 + 0.5 * Math.sin(board.clock * 0.8); }
  const pace = round.slow > 0 && game.state === "on" ? 0.35 : 1, beat = music.beat();
  for (const guest of [...guests]) guest.update(delta, pace, game.eye ?? round.last, beat);
  boss?.update(delta, beat);
  hammers.update(delta);
  board.beat = beat;
  board.update(delta);
  flow.each?.(delta);
};

// When the mouse last moved over the desktop. With nobody there to see them, they come up less.
let seenAt = performance.now();
let last = 0, spare = 0, bombs = false;
const frame = (now) => {
  requestAnimationFrame(frame);
  const real = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (document.hidden) return;
  if (game.state === "paused") { if ((game.wake -= real) <= 0) return; }
  // It takes it easy while nobody is around.
  const lazy = game.state === "idle" ? now - busyAt > 3000 : (game.state === "menu" || game.state === "over") && now - busyAt > 25000;
  const still = game.state === "idle" && !guests.size && !places.moves;
  if (lazy) { spare += real; if (spare < (still ? 0.1 : guests.size || game.state !== "idle" ? 0.03 : 0.048)) return; }
  const real2 = Math.min(still ? 0.12 : 0.06, lazy ? spare : real);
  spare = 0;
  if (flow.stop > 0) flow.stop -= real2;
  if (flow.hold > 0) flow.hold -= real2; else flow.now = Math.min(1, lerp(flow.now, 1, 1 - Math.exp(-real2 * 5)) + 0.002);
  const passed = real2 * flow.fast * (flow.stop > 0 ? 0.05 : flow.now);

  if (game.state !== "paused") {
    for (const plan of [...plans]) if ((plan.wait -= passed) <= 0) { const at = plans.indexOf(plan); if (at < 0) continue; plans.splice(at, 1); plan.run(); }
    const steps = Math.max(1, Math.ceil(passed * 110));
    for (let i = 0; i < steps; i += 1) step(passed / steps);
    if (hintLeft > 0 && (hintLeft -= real2) <= 0) hint.hidden = true;
  }
  const beat = music.beat(), top = Math.max(...sides().map((side) => times(round.row[side])));
  if (game.state === "on") {
    // The number runs after the real one.
    const goal = round.points.all;
    rolling = Math.abs(goal - rolling) < 1 ? goal : lerp(rolling, goal, 1 - Math.exp(-real2 * 14));
    put("points", String(Math.round(rolling)));
    if (level?.stars) find(".hud__goal").querySelectorAll("b").forEach((mark, i) => { if (goal >= level.stars[i] && mark.textContent === "☆") { mark.textContent = "★"; sound.star(i); bump("points"); } });
    show();
    area.classList.toggle("is-cold", round.slow > 0);
    area.classList.toggle("is-hot", round.fever > 0);
    area.classList.toggle("is-last", timed() && round.left < 10);
    board.mood = lerp(board.mood, round.fever > 0 ? 1.25 : (top - 1) / 3, 1 - Math.exp(-passed * 5));
    board.groove = lerp(board.groove, round.fever > 0 ? 1 : 0, 1 - Math.exp(-passed * 4));
    board.barColour.set(mode() === "boss" ? "#ff3b6b" : round.fever > 0 ? "#ffd23e" : round.slow > 0 ? "#6fd6ff" : timed() && round.left < 10 && round.left % 0.5 < 0.25 ? "#ffffff" : "#ff4a30");
    music.push(round.fever > 0 ? 3 : Math.min(2.4, 0.9 + (top - 1) * 0.6));
    music.pace(round.slow > 0 ? 0.72 : timed() && round.left < 10 ? 1.14 : 1);
    music.muffle(round.slow > 0);
    scene.turnTo = 0;
  } else {
    const party = game.state === "ending" || game.state === "over";
    board.mood = lerp(board.mood, party ? 1 : game.state === "idle" || game.state === "menu" ? 0.55 : game.state === "yours" ? 0.7 : 0, 1 - Math.exp(-passed * 3));
    if (game.state === "count") music.push(0.95); else if (!party) music.push(0.35);
    scene.turnTo = game.state === "menu" ? Math.sin(scene.clock * 0.21) * 0.3 : game.state === "over" ? Math.sin(scene.clock * 0.26) * 0.14 : game.state === "yours" ? Math.sin(scene.clock * 0.3) * (game.tab === "place" ? 0.2 : 0.12) : 0;
  }
  scene.beat = beat;

  // Bombs spark and glow, faster and faster.
  const burning = [...guests].filter(({ kind, state }) => kind === "bomb" && state !== "drop" && state !== "soon");
  if (Boolean(burning.length) !== bombs) { bombs = Boolean(burning.length); sound.fizz(bombs && game.state === "on"); }
  if (bombs) {
    bombGlow(0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.02)));
    for (const { pals: [bomb] } of burning) if (Math.random() < 0.6) effects.spark(bomb.spark.getWorldPosition(new V()), 1);
  }
  for (const guest of guests) { if (guest.loose) continue; if (guest.kind === "gold" && Math.random() < 0.16) effects.spark(board.spot(guest.key, 0.6 + Math.random() * 0.9, guest.key.x + Math.random() - 0.5), 1, "#ffd95a"); if (guest.kind === "bolt" && Math.random() < 0.12) effects.spark(board.spot(guest.key, 0.5 + Math.random(), guest.key.x + Math.random() - 0.5), 2, "#b79bff"); }

  marker.left -= passed;
  marker.visible = marker.left > 0 && live();
  if (marker.visible) { const { key } = marker; marker.position.set(key.x, key.cap.position.y + CAP + 0.04, key.z); marker.scale.x = lerp(marker.scale.x, key.wide > 1 ? 5.4 : 1, 0.4); marker.material.opacity = 0.75 + 0.25 * Math.sin(now * 0.012); }

  scene.leanTo *= Math.exp(-passed * 0.8);
  places.update(passed, beat);
  scene.update(real2);
  effects.update(passed, scene.w, scene.h);
  scene.render(real2);
};

// ---- fingers, mice, keys and controllers
let busyAt = performance.now();
const ray = new THREE.Raycaster();
const underPointer = (x, y) => {
  const box = canvas.getBoundingClientRect(), px = x - box.left, py = y - box.top, spot = new V();
  const flat = (key, up, dx = 0) => { spot.set(key.x + dx, up, key.z); board.group.localToWorld(spot).project(scene.camera); return { x: ((spot.x + 1) / 2) * box.width, y: ((1 - spot.y) / 2) * box.height }; };
  // Whoever is up is taller than their key, so look at them first.
  let best = null, least = Infinity;
  for (const { key, open } of guests) {
    if (!open || key.code === "Space") continue;
    const top = flat(key, key.cap.position.y + CAP), low = flat(key, 0), wide = Math.abs(flat(key, 0.5, 0.5).x - flat(key, 0.5, -0.5).x), reach = wide * (touch ? 0.72 : 0.58);
    const away = Math.abs(px - (top.x + low.x) / 2), up = Math.max(0, top.y - wide * 0.4 - py, py - low.y - wide * 0.35);
    if (away < reach && up < wide * 0.1 && away + up < least) [best, least] = [key, away + up];
  }
  if (best) return { key: best };
  ray.setFromCamera({ x: (px / box.width) * 2 - 1, y: 1 - (py / box.height) * 2 }, scene.camera);
  const back2 = board.group.matrixWorld.clone().invert(), local = ray.ray.clone().applyMatrix4(back2), t = (REST + CAP * 0.7 - local.origin.y) / local.direction.y, at = local.at(t, new V());
  const key = board.list.find((one) => Math.abs(at.x - one.x) <= one.wide / 2 && Math.abs(at.z - one.z) <= 0.5);
  return key ? { key, x: key.code === "Space" ? clamp(at.x, key.x - key.wide / 2 + 0.5, key.x + key.wide / 2 - 0.5) : key.x } : null;
};
const isPlayable = (key) => key.wide === 1 || key.code === "Space";
const awake = () => { sound.wake(); busyAt = performance.now(); if (!music.playing()) { tune(); setTimeout(() => { if (!music.playing()) tune(); }, 300); } };
for (const name of ["pointerdown", "pointerup"]) addEventListener(name, awake, true);
let lastTouch = -1e9;
addEventListener("pointerdown", (event) => { if (event.pointerType === "touch") lastTouch = performance.now(); }, true);
// The controller shakes, or the phone does.
const buzz = (strength) => { rumble(strength); if (prefs.shake > 0 && performance.now() - lastTouch < 4000) navigator.vibrate?.(Math.round(8 + strength * 22)); };
const fingers = new Map();
canvas.addEventListener("pointerdown", (event) => {
  if (event.button > 0) return;
  marker.left = 0;
  // While he's down, anywhere on the picture counts.
  const found = underPointer(event.clientX, event.clientY) ?? (game.state === "on" && boss?.dizzy ? { key: board.keys.get("KeyG") } : null);
  if (!found) return;
  found.key.held = true;
  fingers.set(event.pointerId, found.key);
  if (isPlayable(found.key)) strike(found.key, found.x); else if (live()) sound.tap();
});
for (const name of ["pointerup", "pointercancel"]) addEventListener(name, (event) => { const key = fingers.get(event.pointerId); if (key) key.held = false; fingers.delete(event.pointerId); });
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
if (!wallpaper) addEventListener("pointermove", (event) => { if (!resting() && game.state !== "yours") { game.eye = null; return; } if (now2() - busyAt > 1000) busyAt = now2(); game.eye = { x: ((event.clientX - scene.edges.left) / Math.max(1, scene.free.w) - 0.5) * 17, y: (event.clientY / scene.h - 0.5) * -2 }; });
const now2 = () => performance.now();

// With arrows or a remote you go straight to whoever is up in that direction, not key by key.
const jump = (dx, dz) => {
  const from = marker.key;
  let best = null, least = Infinity;
  for (const guest of guests) {
    const { key } = guest;
    if (!guest.open || guest.safe || key === from) continue;
    const x = key.x - from.x, z = key.z - from.z, ahead = x * dx + z * dz, aside = Math.abs(x * dz) + Math.abs(z * dx);
    if (ahead < 0.4 || aside > ahead * 1.6 + 0.6) continue;
    if (ahead + aside * 1.5 < least) [best, least] = [key, ahead + aside * 1.5];
  }
  marker.key = best ?? board.next(from, dx, dz);
};
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
addEventListener("keydown", (event) => {
  if (event.target.matches?.("input[type=text], textarea")) { if (event.key === "Escape") event.target.blur(); return; }
  awake();
  const aside2 = event.target.closest?.(".sheet, .panel, .hud, .bar"), menuKey = event.key === "Enter" || event.key === " " || event.key === "Tab" || ARROWS[event.key];
  if (event.key === "Escape") {
    if (game.state === "on" || game.state === "count") { event.preventDefault(); pause(); } else if (game.state === "paused") resume(); else if (game.state === "yours" || !over.hidden && game.state === "menu") back();
    return;
  }
  if (!["on", "count", "ending", "idle", "menu", "yours"].includes(game.state) || event.metaKey || event.ctrlKey && !event.code.startsWith("Control") || aside2 && menuKey) return;
  if (ARROWS[event.key]) { event.preventDefault(); jump(...ARROWS[event.key]); marker.left = 5; return; }
  const key = board.keys.get(event.code);
  if ((event.key === "Enter" || !key && event.key === " ") && marker.left > 0) { event.preventDefault(); if (!event.repeat) { marker.left = 5; strike(marker.key); } return; }
  if (!key || resting() && menuKey) return;
  event.preventDefault();
  if (event.repeat) return;
  key.held = true;
  marker.left = 0;
  if (!event.shiftKey && !event.altKey && !event.getModifierState?.("CapsLock") && board.learn(event.code, event.key)) remember("whack-legends", Object.fromEntries(board.list.filter((one) => one.wide === 1).map((one) => [one.code, one.legend])));
  if (isPlayable(key)) strike(key); else sound.tap();
});
addEventListener("keyup", (event) => {
  const key = board.keys.get(event.code);
  if (key) key.held = false;
  // Letting go of anything while cmd is down is never reported.
  if (event.key === "Meta") for (const one of board.list) one.held = false;
});
// The desktop app decides for itself when you've left.
addEventListener("blur", () => { for (const key of board.list) key.held = false; if (!wallpaper) pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); music.hush(true); } else music.hush(sound.isMuted()); });

setControls({
  aim: {
    isOn: () => game.state === "on" || game.state === "count" || game.state === "idle",
    usedPad() { busyAt = performance.now(); if (live()) marker.left = 5; },
    move(x, y) { marker.at.x = clamp(marker.at.x + x * 1.25, 0, 1); marker.at.y = clamp(marker.at.y + y * 1.5, 0, 1); 
      const box = canvas.getBoundingClientRect(), found = underPointer(box.left + marker.at.x * box.width, box.top + marker.at.y * box.height);
      if (found && isPlayable(found.key)) marker.key = found.key;
      // Close is good enough with a stick.
      const here = marker.key.resident?.open ? null : [...guests].filter((guest) => guest.open && !guest.safe && Math.hypot(guest.key.x - marker.key.x, guest.key.z - marker.key.z) < 1.5)[0];
      if (here) marker.key = here.key;
      marker.left = 5;
    },
    press() { sound.wake(); marker.left = 5; strike(marker.key); },
    push() {}, release() {}, resize() {},
    leave: pause,
    menu: pause,
  },
  back() { if (["paused", "over", "yours"].includes(game.state) || !over.hidden) back(); else find('.bar a[href="./"]')?.click(); },
});

// ---- buttons
find("[data-pause]").addEventListener("click", pause);
const quiet = find("[data-sound]"), setQuiet = (value) => { sound.mute(value); quiet.setAttribute("aria-pressed", String(!value)); quiet.textContent = value ? "sound off" : "sound on"; remember("whack-quiet", value); tell(); };
quiet.addEventListener("click", () => { sound.wake(); setQuiet(!sound.isMuted()); canvas.focus({ preventScroll: true }); });
setQuiet(recall("whack-quiet", false));
const lamps = find("[data-light]"), nextLight = () => { const all = ["day", "evening", "night", "party"], now = scene.light; setLook({ ...look, light: all[(all.indexOf(now) + 1) % 4] }); if (level) setLight(look.light); };
lamps.addEventListener("click", () => { nextLight(); canvas.focus({ preventScroll: true }); });
find("[data-play]").addEventListener("click", () => start());
find("[data-tour]").addEventListener("click", showTour);
find("[data-make]").addEventListener("click", () => showYours());
find("[data-badges]").addEventListener("click", showBadges);
const full = find("[data-full]"), whole = find(".frame");
if (whole.requestFullscreen ?? whole.webkitRequestFullscreen) full.addEventListener("click", () => { if (document.fullscreenElement ?? document.webkitFullscreenElement) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document); else (whole.requestFullscreen ?? whole.webkitRequestFullscreen).call(whole)?.catch?.(() => {}); });
else full.hidden = true;

const fields = {}, aboutIt = make("p", { className: "about" }, ABOUT[options.mode]);
const fitFields = () => { const { mode: how } = options; aboutIt.textContent = how === "two" && pocket() ? "Top half against bottom half, with the phone between you." : ABOUT[how]; fields.keys.hidden = false; fields.speed.hidden = how === "boss"; fields.long.hidden = !["minute", "two", "words"].includes(how); };
const keep = (name) => (value) => { options[name] = value; remember("whack-options", options); if (fields.keys) fitFields(); tell(); };
Object.assign(fields, { mode: choices("how you play", Object.entries(MODES), options.mode, keep("mode")), keys: choices("which keys", Object.entries(KEYS), options.keys, keep("keys")), speed: choices("how fast", Object.entries(SPEEDS).map(([name, speed]) => [name, speed.name]), options.speed, keep("speed")), long: choices("how long", Object.entries(LONG), options.long, keep("long")) });
fields.mode.append(aboutIt);
find("[data-options]").replaceChildren(...Object.values(fields));
fitFields();

let resized = 0;
new ResizeObserver(() => { cancelAnimationFrame(resized); resized = requestAnimationFrame(() => { scene.resize(); fitBoard(); fitFields(); frameIt(false); game.wake = Math.max(game.wake, 0.1); }); }).observe(area);

// ---- ready
const learnt = recall("whack-legends", {});
for (const [code, legend] of Object.entries(learnt)) if (typeof legend === "string") board.learn(code, legend);
navigator.keyboard?.getLayoutMap?.().then((map) => { for (const [code, typed] of map) board.learn(code, typed); }).catch(() => {});
canvas.addEventListener("webglcontextlost", () => { pause(); find("[data-message]").textContent = "The picture stopped working. Reload the page to go on."; });

// Everything that can ever come up is in the picture once, before anybody sees it.
const prepare = async () => {
  const message = find("[data-message]"), slow = setTimeout(() => { message.textContent = "Loading… the first time takes a bit longer."; }, 1600);
  const now = worn();
  hud.dataset.size = board.size;
  fitBoard();
  board.setLook(now);
  hammers.setLook(now);
  effects.setKind(now.bits);
  setPals({ ...now, who: "mix", wear: "mix" });
  scene.view = now.view;
  setPrefs({});
  // The light first, because every place takes its colours from it.
  setLight(lightFor(now));
  await places.setPlace(now.place).catch(() => places.setPlace("paper"));
  places.setWeather(now.weather);
  dressed = { ...now };
  if (now.place === "picture") showPicture(recall("whack-picture", null));
  setLight(lightFor(now));
  const crowd = [["mole", "Q"], ["tin", "R"], ["gold", "U"], ["ice", "P"], ["bomb", "G"], ["clock", "Z"], ["bolt", "V"]].map(([kind, letter], i) => { const guest = new Guest(board, board.keys.get(`Key${letter}`), kind, [pals[i]], 9, { animal: i === 0 ? "robot" : i === 1 ? "mole" : undefined }); pals[i].dizzyFor = 1; guest.update(0.3, 1); return guest; });
  const at = new V(0, 1, 0);
  for (const tool of ["mallet", "light"]) hammers.swing({ x: 0, z: 0, height: () => 0.5, from: "left", colour: now.paint, tool, land() {} });
  effects.burst(at);
  effects.confetti(at, 5);
  effects.spark(at);
  effects.ring(at);
  effects.dust(at);
  effects.zap(at, new V(2, 1, 0));
  effects.update(0.01, scene.w, scene.h);
  marker.visible = true;
  scene.update(0.01);
  await scene.prepare().catch(() => {});
  if (wallpaper) { const { material } = scene.desk; scene.desk.material = scene.shade ??= new THREE.ShadowMaterial({ opacity: 0.42 }); await scene.prepare().catch(() => {}); scene.desk.material = material; }
  for (const guest of crowd) guest.finish();
  for (const key of board.list) key.hop = null;
  effects.update(9, scene.w, scene.h);
  hammers.update(9);
  setPals(now);
  marker.visible = false;
  clearTimeout(slow);
  message.textContent = "";
};
await prepare();

const begin2 = find("[data-go]");
begin2.addEventListener("click", () => start());
begin2.disabled = false;
area.dataset.state = "menu";
if (!calm.matches) board.assemble(wallpaper ? 1.4 : 1);
round.wait.all = 1.6;
demo.wait = 3;
if (wallpaper) {
  document.documentElement.classList.add("is-wallpaper");
  intro.hidden = true;
  const change = (more) => {
    for (const [name, among] of [["mode", MODES], ["keys", KEYS], ["speed", SPEEDS], ["long", LONG]]) if (more[name]) keep(name)(valid(String(more[name]), among, options[name]));
    if ("quiet" in more) setQuiet(Boolean(more.quiet));
    if ("music" in more) setPrefs({ song: more.music ? (prefs.song === "off" ? "auto" : prefs.song) : "off" });
    const next = { ...look };
    for (const name of ["light", "place", "weather"]) if (more[name]) next[name] = more[name];
    if (["light", "place", "weather"].some((name) => next[name] !== look[name])) setLook(next);
  };
  // What the desktop app can ask for.
  window.desk = {
    play: (more = {}) => { change(more); start(); },
    yours: () => showYours(),
    tour: () => { game.tab = "play"; clearAll(); go("yours"); showTour(); },
    stop: () => back(),
    pause,
    set: change,
    tell: () => tell(),
    // Something was changed on another screen.
    copy(all) {
      hushed = true;
      look = clean(all.look);
      keepLook(look);
      Object.assign(options, all.options);
      setPrefs(all.prefs);
      setQuiet(Boolean(all.quiet));
      dress();
      hushed = false;
    },
    // Clicks that landed on the desktop behind the icons.
    tap(x, y) {
      if (game.state !== "idle") return "";
      if (document.elementFromPoint(x, y)?.closest("[data-play]")) return "play";
      const found = underPointer(x, y);
      if (!found?.key.resident?.open) return "";
      busyAt = performance.now();
      sound.wake();
      strike(found.key, found.x);
      return "hit";
    },
    // Where the mouse is, so they can keep an eye on it.
    look(x, y) { seenAt = performance.now(); game.eye = { x: (x / scene.w - 0.5) * 23, y: (y / scene.h - 0.5) * -2 }; },
    edges(top, bottom) { Object.assign(outer, { top, bottom }); area.style.setProperty("--above", `${top}px`); area.style.setProperty("--below", `${bottom}px`); frameIt(true); },
    picture(from) { ownPicture = from; if (!from) { if (look.place === "picture") setLook({ ...look, place: "paper" }); return; } if (look.place !== "picture") setLook({ ...look, place: "picture" }); else showPicture(from); },
    now: () => ({ ...options, quiet: sound.isMuted(), light: look.light, place: look.place, weather: look.weather, state: game.state, best: bestSoFar() }),
  };
  idle();
} else { dress(); frameIt(false); }
if (fromLink()) { keepLook(look); history.replaceState(null, "", location.pathname + location.search); }
requestAnimationFrame(frame);
if (asked.has("test")) window.whack = { THREE, scene, board, hammers, effects, pals, guests, places, music, workshop, game, options, prefs, LEVELS, start, end, strike, invite, pause, resume, back, idle, underPointer, setLight, setLook, showYours, showTour, showBadges, showResults, earn, demo, flow, get look() { return look; }, get level() { return level; }, get boss() { return boss; }, get round() { return round; }, marker };
