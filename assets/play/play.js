// Runs the games that somebody can win: choosing what to play, counting in, the score, stopping in
// between, and how it went. Against bots, around one screen or with friends in a room.
import { setControls, steered } from "../controls.js";
import { onQuiet } from "../site.js";
import { mute } from "../suck/noise.js";
import { button, choices, ending, make, recall, redraw, remember } from "../suck/panel.js";
import * as music from "../whack/music.js";
import { Hands } from "./hands.js";
import { cleanName, Room } from "./room.js";
import * as sounds from "./sounds.js";

const find = (selector) => document.querySelector(selector);
const asked = new URLSearchParams(location.search);

const PLAYING = ["count", "ready", "on"];
const READY_MS = 900;
const OVER_MS = 1900;
const HINT_MS = 5000;

// --- what can be picked ---

const PEOPLE = { 1: "just me", 2: "2 of us", 3: "3", 4: "4" };
export const people = (most) => ({
  key: "here",
  label: "here",
  options: Object.fromEntries(Object.entries(PEOPLE).slice(0, most)),
  first: "1",
  isHome: true,
});
export const bots = (counts, first) => ({
  key: "bots",
  label: "bots",
  options: Object.fromEntries(counts.map((count) => [count, count ? String(count) : "none"])),
  first: String(first),
  isHome: true,
});
export const level = {
  key: "level",
  label: "level",
  options: { easy: "easy", normal: "normal", hard: "hard" },
  first: "normal",
};

// `ways` are the games on this page: a label, what they're about, the fields that can be picked, and
// how to load them. `toy` is the one nobody can win, a board with a name and what it's about.
export const setUpPlay = ({ game, ways, toy }) => {
  const stage = find(".stage");
  const intro = find("[data-intro]");
  const options = find("[data-options]");

  const arena = make("div", { className: "arena", tabIndex: -1 });
  const clock = make("p", { className: "hud__clock" });
  const crowd = make("ol", { className: "hud__crowd" });
  const big = make("p", { className: "hud__big", role: "status" });
  const hint = make("p", { className: "hud__hint", hidden: true });
  const pause = button("pause", () => stop());
  const hud = make("div", { className: "hud" }, crowd, clock, make("div", { className: "hud__menu" }, pause), big, hint);
  // Sheets come before what they stand next to, so it can hold on to them.
  const page = make("section", { className: "sheet", hidden: true });
  intro.after(page, arena, hud);

  // What was picked last time.
  const kept = recall(`play-${game}`, {});
  const names = recall("play-names", []);
  const isWay = (name) => Object.hasOwn(ways, name);
  let way = isWay(kept.way) || kept.way === toy?.name ? kept.way : Object.keys(ways)[0];

  // What's in the arena, the match that counts, and the one that only shows what it's like.
  let mode = null;
  let room = null;
  let show = null;
  let state = "menu";
  const setState = (next) => {
    state = next;
    stage.dataset.state = next;
  };
  const isPlaying = () => PLAYING.includes(state);

  const hands = new Hands(arena, { isOn: () => state === "on" || state === "count", menu: () => stop() });
  onQuiet((quiet) => {
    mute(quiet);
    music.hush(quiet);
  });

  // --- the rules ---

  // Whatever comes from somewhere else may be anything.
  const checkRules = (given) => {
    const name = isWay(given?.way) ? given.way : Object.keys(ways)[0];
    const rules = { way: name, level: "normal" };
    for (const { key, options: all, first } of ways[name].fields) {
      const value = String(given?.[key] ?? "");
      rules[key] = Object.hasOwn(all, value) ? value : first;
    }
    // Nobody plays against nobody, unless it's made for that.
    if (!ways[name].isAlone && rules.here === "1" && rules.bots === "0") rules.bots = "1";
    return rules;
  };
  const rulesNow = () => checkRules({ way, ...kept[way] });
  const keep = (more) => {
    kept[way] = { ...kept[way], ...more };
    remember(`play-${game}`, kept);
  };
  const fieldsFor = (rules, pick, inRoom = false) =>
    ways[rules.way].fields
      .filter(({ isHome }) => !inRoom || !isHome)
      .map(({ key, label, options: all }) => choices(label, Object.entries(all), rules[key], (value) => pick({ [key]: value })));

  // --- pages ---

  const showSheet = (sheet) => {
    intro.hidden = sheet !== intro;
    page.hidden = sheet !== page;
  };
  // A title, what's on it, and the button you'd press next.
  const fill = ({ title, over, parts, main }) => {
    const isNew = page.hidden || page.dataset.title !== title;
    const inside = [
      make("h1", { className: "sheet__title" }, title),
      make("div", { className: "detail" }, make("p", { className: "detail__over" }, over), ...parts),
    ];
    page.dataset.title = title;
    if (isNew) page.replaceChildren(...inside);
    else redraw(page, ...inside);
    showSheet(page);
    if (isNew) main?.focus({ preventScroll: true });
  };
  const words = (name, text) => make("p", { className: `detail__${name}` }, text);

  const nameFields = (count) => {
    const inputs = Array.from({ length: count }, (_, i) =>
      make("input", {
        type: "text",
        className: "input",
        maxLength: 14,
        autocomplete: "off",
        spellcheck: false,
        value: names[i] ?? "",
        placeholder: `player ${i + 1}`,
        ariaLabel: `player ${i + 1}`,
        on: {
          input({ target }) {
            names[i] = target.value;
            remember("play-names", names);
          },
        },
      }),
    );
    return make(
      "div",
      { className: "field" },
      make("span", { className: "field__label" }, "who’s who"),
      make("div", { className: "names" }, ...inputs),
    );
  };

  const drawIntro = () => {
    const isToy = way === toy?.name;
    for (const chip of document.querySelectorAll("[data-way]")) {
      chip.setAttribute("aria-pressed", String(chip.dataset.way === way));
    }
    find("[data-about]").textContent = isToy ? toy.about : ways[way].about;
    for (const part of document.querySelectorAll("[data-match]")) part.hidden = isToy;
    for (const part of document.querySelectorAll("[data-toy]")) part.hidden = !isToy;
    if (isToy) {
      options.replaceChildren();
      return;
    }
    const rules = rulesNow();
    const pick = (more) => {
      keep(more);
      drawIntro();
    };
    redraw(options, ...fieldsFor(rules, pick), Number(rules.here) > 1 ? nameFields(Number(rules.here)) : "");
  };

  const choose = (name) => {
    way = name;
    kept.way = name;
    remember(`play-${game}`, kept);
    drawIntro();
    showOff();
  };

  // --- what it looks like ---

  const made = new Map();
  const kit = { arena, hands, say: (...what) => say(...what), crowd: () => drawCrowd() };
  const load = async (name) => {
    if (!made.has(name)) made.set(name, ways[name].load().then(({ default: Way }) => new Way(kit, name)));
    return made.get(name);
  };

  const use = (next, its, demo) => {
    if (mode && mode !== next) mode.box.hidden = true;
    mode = next;
    mode.box.hidden = false;
    hud.hidden = demo;
    crowd.hidden = !mode.hasCrowd;
    clock.textContent = "";
    mode.play(its, demo);
    mode.fit();
    hands.use(mode, { kind: mode.kind, seats: Math.max(1, its.here.length) });
    drawCrowd();
  };

  // Behind the menu, bots play by themselves.
  let turn = 0;
  const showOff = async (name = way) => {
    const mine = (turn += 1);
    const isToy = name === toy?.name;
    stage.dataset.way = name;
    arena.hidden = isToy;
    if (isToy) {
      show = null;
      if (mode) mode.box.hidden = true;
      mode = null;
      hud.hidden = true;
      toy.wake();
      return;
    }
    toy?.sleep();
    const next = await load(name);
    await window.inPlace;
    if (mine !== turn || isPlaying()) return;
    const rules = { ...(name === way ? rulesNow() : checkRules({ way: name })), level: "normal" };
    const its = (show = new Room(null, { game, name: "kon", rules }));
    its.on = {
      ...hears(its),
      go(match) {
        match.at = performance.now() + 600;
        use(next, its, true);
      },
      over() {
        mode.end();
        setTimeout(() => show === its && its.start(), 1400);
      },
      changed() {},
    };
    its.alone();
    Object.assign(its.me, { bot: true, seat: null });
    for (let i = 1; i < (ways[name].cast ?? 4); i += 1) its.addBot("normal");
    its.start();
  };

  // --- on top of it ---

  let sayTimer = 0;
  const say = (text, tone = "", ms = 900) => {
    clearTimeout(sayTimer);
    big.replaceChildren(text ? make("span", {}, text) : "");
    big.dataset.tone = tone;
    if (text) sayTimer = setTimeout(() => big.replaceChildren(), ms);
  };
  let hintTimer = 0;
  const tellHint = (text, ms = HINT_MS) => {
    clearTimeout(hintTimer);
    hint.hidden = !text;
    if (!text) return;
    hint.textContent = text;
    hintTimer = setTimeout(() => (hint.hidden = true), ms);
  };

  // Everybody, whoever has the most on top. They swap places when somebody gets past somebody.
  const lines = new Map();
  const drawCrowd = () => {
    if (!room || !mode?.hasCrowd) return;
    const { all } = room;
    for (const [id, line] of lines) {
      if (all.some((player) => player.id === id)) continue;
      line.remove();
      lines.delete(id);
    }
    all.forEach((player, place) => {
      let line = lines.get(player.id);
      if (!line) {
        line = make("li", {}, make("span"), make("b"));
        lines.set(player.id, line);
        crowd.append(line);
      }
      const [name, points] = line.children;
      const called = `${player.name} ${mode.mark?.(player) ?? ""}`.trim();
      if (name.textContent !== called) name.textContent = called;
      if (points.textContent !== String(player.points)) points.textContent = player.points;
      line.classList.toggle("is-me", player.seat !== null);
      line.style.setProperty("--theirs", player.colour);
      line.style.setProperty("--place", place);
    });
    crowd.style.setProperty("--rows", all.length);
  };

  // --- the match ---

  let counted = 0;
  const countIn = (time) => {
    const left = Math.ceil(-time);
    if (time >= 0) {
      say("go!", "go", 600);
      sounds.count(true);
      setState("on");
      mode.begin();
    } else if (left !== counted && left <= 3) {
      counted = left;
      say(String(left), "count", 850);
      sounds.count(false);
    }
  };

  const begin = async (its, match, late) => {
    const next = await load(match.rules.way);
    if (room !== its || its.match !== match) return;
    turn += 1;
    show = null;
    toy?.sleep();
    arena.hidden = false;
    stage.dataset.way = match.rules.way;
    counted = 0;
    setState("count");
    showSheet(null);
    say("");
    use(next, its, false);
    if (late) next.catchUp?.(late);
    arena.focus({ preventScroll: true });
    tellHint(ways[match.rules.way].hint(its.here.length, hands));
    music.pace(1);
    music.muffle(false);
    music.push(1);
    music.start(ways[match.rules.way].song ?? "bouncy");
  };

  const hears = (its) => ({
    go: (match, late) => begin(its, match, late),
    over: (best) => room === its && over(best),
    home: () => room === its && lobby(),
    hold(on) {
      if (room !== its) return;
      say(on ? `waiting for ${its.boss?.name ?? "the others"}` : "", "wait", 1e6);
    },
    changed() {
      if (mode?.room === its) mode.changed?.();
      if (room !== its) return;
      drawCrowd();
      if (state === "room") lobby();
    },
    tell: (text) => room === its && isPlaying() && tellHint(text, 2200),
    closed: (why) => room === its && closed(why),
    rules: checkRules,
    asked: (player, what) => mode?.room === its && mode.asked?.(player, what),
    told: (what) => mode?.room === its && mode.told?.(what),
    shown: (player, what) => mode?.room === its && mode.shown?.(player, what),
    quick: (player, view) => mode?.room === its && mode.quick?.(player, view),
    state: () => (mode?.room === its ? (mode.state?.() ?? {}) : null),
  });

  const start = () => {
    sounds.wake();
    const rules = rulesNow();
    const count = Number(rules.here ?? 1);
    const its = (room = new Room(null, { game, name: "you", rules }));
    its.on = hears(its);
    its.alone(count > 1 ? Array.from({ length: count }, (_, i) => cleanName(names[i]) || `player ${i + 1}`) : ["you"]);
    const many = ways[way].bots?.(rules) ?? Number(rules.bots ?? 0);
    for (let i = 0; i < many; i += 1) its.addBot();
    its.start();
  };

  const over = (best) => {
    const its = room;
    setState("over");
    mode.end(best);
    hands.letGo();
    const isMine = best.some(({ seat }) => seat !== null);
    say(mode.result?.(best)?.title ?? nameWinner(best), isMine ? "win" : "", OVER_MS);
    if (isMine) sounds.finish();
    else sounds.lose();
    music.push(0);
    music.muffle(true);
    setTimeout(() => room === its && state === "over" && showTable(best), OVER_MS);
  };
  const nameWinner = (best) => {
    if (!best.length) return "nobody wins";
    if (best.length > 1) return "a draw";
    return best[0] === room.me && room.here.length === 1 ? "you win" : `${best[0].name} wins`;
  };

  const showTable = (best) => {
    const { host, all, me, isOnline, boss } = room;
    const result = mode.result?.(best) ?? {};
    const again = host && button("[ again → ]", () => room.start(), { main: true });
    const change = button("[ change it ]", isOnline ? lobby : toMenu);
    const out = isOnline && button("[ leave ]", toMenu, { main: !host });
    const line = (player) => {
      const own = make(
        "li",
        { className: player.seat !== null ? "is-me" : "" },
        make("span", {}, player === me && room.here.length === 1 ? "you" : player.name),
        player.wins && all.length > 1 ? make("small", {}, `${player.wins} ${player.wins === 1 ? "win" : "wins"}`) : null,
        make("b", {}, mode.count?.(player) ?? String(player.points)),
      );
      own.style.setProperty("--theirs", mode.colour?.(player) ?? player.colour);
      return own;
    };
    setState("table");
    music.stop();
    fill({
      title: result.title ?? nameWinner(best),
      over: result.over ?? "that’s it",
      main: again || out,
      parts: [
        make("ol", { className: "crowd crowd--table" }, ...all.map(line)),
        result.told ? words("body", result.told) : null,
        host ? null : words("aside", `${boss?.name ?? "Whoever made the room"} can start another one.`),
        ending(again, host && change, out),
      ].filter(Boolean),
    });
  };

  // --- stopping in between ---

  let before = "on";
  const stop = () => {
    if (!isPlaying()) return;
    before = state === "count" ? "count" : "on";
    hands.letGo();
    say("");
    tellHint("");
    clearTimeout(readyTimer);
    setState("paused");
    if (!room.isOnline) {
      room.hold(true);
      music.muffle(true);
    }
    const stay = button("[ carry on → ]", goOn, { main: true });
    fill({
      title: room.isOnline ? "still going" : "paused",
      over: ways[room.match.rules.way].label,
      main: stay,
      parts: [
        words(
          "body",
          room.isOnline
            ? "The others can’t wait, so it goes on while you’re here."
            : ways[room.match.rules.way].about,
        ),
        ending(
          stay,
          room.isOnline ? null : button("[ start again ]", () => room.start()),
          button(room.isOnline ? "[ leave the room ]" : "[ stop ]", toMenu),
        ),
      ],
    });
  };
  let readyTimer = 0;
  const goOn = () => {
    if (state !== "paused") return;
    showSheet(null);
    arena.focus({ preventScroll: true });
    music.muffle(false);
    if (room.isOnline || before === "count") {
      setState(room.time < 0 ? "count" : "on");
      room.hold(false);
      return;
    }
    setState("ready");
    say("ready?", "", READY_MS);
    readyTimer = setTimeout(() => {
      if (state !== "ready") return;
      setState("on");
      room.hold(false);
      if (document.hidden) stop();
    }, READY_MS);
  };
  document.addEventListener("visibilitychange", () => {
    if (!room?.isOnline) {
      if (document.hidden) stop();
    } else if (room.host) {
      room.hold(document.hidden);
    }
  });
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.repeat || event.defaultPrevented) return;
    if (isPlaying()) stop();
    else if (state === "paused") goOn();
    else if (toy?.open) toy.leave();
  });

  const toMenu = () => {
    const its = room;
    room = null;
    joining?.stop();
    joining = null;
    its?.leave();
    music.stop();
    music.muffle(false);
    say("");
    tellHint("");
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    setState("menu");
    lines.clear();
    crowd.replaceChildren();
    showSheet(intro);
    if (steered() || page.contains(document.activeElement) || document.activeElement === arena) {
      find("[data-go]")?.focus({ preventScroll: true });
    }
    showOff();
  };

  // --- friends. What it takes is only loaded when somebody wants it. ---

  let joining = null;
  const friends = () => import("./friends.js");
  const enter = async (code, name, says) => {
    joining?.stop();
    const its = (joining = new Room(null, { game, name, rules: rulesNow() }));
    its.on = hears(its);
    const nearby = asked.has("nearby");
    if (code) await its.join(code, nearby, says);
    else await its.make(nearby);
    if (joining !== its) {
      its.leave();
      return;
    }
    joining = null;
    room = its;
    history.replaceState(null, "", `${location.pathname}${location.search}#${room.code}`);
    if (room.match) begin(room, room.match, room.late);
    else lobby();
  };
  const meet = async (invited = "") => {
    sounds.wake();
    const { meetPage } = await friends();
    setState("meet");
    fill(meetPage({ invited, about: ways[isWay(way) ? way : Object.keys(ways)[0]].share, enter, leave: toMenu }));
  };
  const lobby = async () => {
    const its = room;
    const { lobbyPage } = await friends();
    if (room !== its || !["meet", "room", "table"].includes(state)) return;
    const isNew = state !== "room";
    setState("room");
    const { rules, host } = its;
    const pickWay = (name) => {
      if (isWay(way)) choose(name);
      its.setRules(checkRules({ way: name, ...kept[name] }));
      showOff(name);
    };
    const several = Object.keys(ways).length > 1;
    const fields = host
      ? [
          several && choices("what to play", Object.entries(ways).map(([name, { label }]) => [name, label]), rules.way, pickWay),
          ...fieldsFor(rules, (more) => its.setRules(more), true),
        ]
      : [];
    const { label, about } = ways[rules.way];
    fill(
      lobbyPage({
        room: its,
        fields,
        about: host ? about : `You’re playing “${label}”. ${about}`,
        start: () => its.start(),
        leave: toMenu,
      }),
    );
    if (isNew || stage.dataset.way !== rules.way) showOff(rules.way);
  };
  const closed = async (why) => {
    const { closedPage } = await friends();
    room = null;
    music.stop();
    setState("closed");
    fill(closedPage({ why, leave: toMenu }));
    showOff();
  };

  // --- every frame ---

  let last = 0;
  const tick = (now) => {
    requestAnimationFrame(tick);
    const seconds = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const its = mode?.room;
    if (!its?.match || its.stoppedAt || its.closed) return;
    if (its === room) {
      if (state === "count") countIn(its.time);
      if (state === "on" || state === "count") hands.step(seconds);
    }
    mode.step(seconds);
    const time = mode.clock;
    if (clock.textContent !== time) clock.textContent = time;
  };
  requestAnimationFrame(tick);
  new ResizeObserver(() => mode && !arena.hidden && mode.fit()).observe(arena);

  // --- the first page ---

  for (const chip of document.querySelectorAll("[data-way]")) {
    chip.addEventListener("click", () => chip.dataset.way !== way && choose(chip.dataset.way));
  }
  find("[data-go]").addEventListener("click", start);
  find("[data-friends]").addEventListener("click", () => meet());
  setControls({
    back() {
      if (state === "paused") goOn();
      else if (state !== "menu") toMenu();
      else if (toy?.open) toy.leave();
      else find(".bar__home").click();
    },
  });

  // A picture that's dropped on the page goes to where pictures go.
  if (toy) toy.arrive = () => way !== toy.name && choose(toy.name);

  setState("menu");
  drawIntro();
  const invitedTo = () => location.hash.slice(1);
  if (invitedTo()) meet(invitedTo());
  addEventListener("hashchange", () => invitedTo() && invitedTo() !== room?.code && meet(invitedTo()));
  showOff();

  if (asked.has("test")) window.play = { ways, kit, start, stop, goOn, toMenu, meet, lobby, choose, get state() { return state; }, get mode() { return mode; }, get room() { return room ?? show; } };
};
