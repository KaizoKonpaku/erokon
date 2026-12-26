import { bots, level, people, setUpPlay } from "../play/play.js";
import { reducedMotion, rollIn } from "../site.js";

const find = (selector) => document.querySelector(selector);

const ask = find(".ask");
const question = find(".ask__question");
const reply = find(".ask__reply");
const next = find("[data-next]");
const stage = find(".stage");
const shown = find(".shown");
const optionRow = find(".options");
const setup = find("[data-setup]");
const message = find("[data-message]");
const demo = find(".demo");
const progress = find("[data-progress]");
const score = find("[data-score]");

const MOST_PLAYERS = 8;
const LONGEST_NAME = 16;
// Long enough that a double tap doesn't also guess for the next player.
const BETWEEN_GUESSES_MS = 400;
const REMEMBERED = "suss-players";
const mine = ["localhost", "127.0.0.1"].includes(location.hostname);

let game = null;
let count = 1;
let names = [];
let players = [];
let deck = [];
let turn = 0;
// The option each player picked for this picture, in playing order.
let guesses = [];
let guessedAt = 0;
// Whether the quiz is what's chosen on the first page.
let isAwake = false;

const plural = (amount, word) => `${amount} ${word}${amount === 1 ? "" : "s"}`;
const together = (list) => new Intl.ListFormat("en").format(list);
const pictureUrl = ({ image }) => new URL(`images/${image}`, import.meta.url).href;
const rightOnes = ({ hits }) => hits.filter(Boolean).length;
const bestFirst = (list) => [...list].sort((a, b) => rightOnes(b) - rightOnes(a));

const make = (tag, className = "", text = "") => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

const shuffled = (items) => {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

const showScreen = (screen) => {
  const wasPlaying = !ask.hidden;
  const isPlaying = screen === "playing";
  for (const part of document.querySelectorAll("[data-playing]")) part.hidden = !isPlaying;
  setup.hidden = screen !== "setup";
  message.hidden = screen !== "message";
  demo.hidden = screen !== "setup" || !isAwake;
  if (isPlaying && !wasPlaying) {
    rollIn(ask, "top");
    rollIn(optionRow, "bottom");
  }
};

// Next to the start, the game plays itself. What's wrong with the picture, and whether it's guessed.
const ROUNDS = [
  { odd: "lean", right: true },
  { odd: "", right: true },
  { odd: "gone", right: false },
  { odd: "full", right: true },
  { odd: "", right: false },
  { odd: "low", right: true },
];
const showOff = async () => {
  const text = demo.querySelector("p");
  const asked = text.textContent;
  const picture = demo.querySelector(".demo__picture");
  const [suss, fine] = demo.querySelectorAll(".option");
  const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
  for (let i = 0; ; i += 1) {
    const { odd, right } = ROUNDS[i % ROUNDS.length];
    const answer = odd ? suss : fine;
    const other = odd ? fine : suss;
    picture.dataset.odd = odd;
    if (i) picture.animate({ opacity: [0, 1], scale: [0.975, 1] }, { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
    await wait(2);
    while (demo.hidden || document.hidden) await wait(1);
    text.textContent = `${right ? "yes, it’s" : "no, it’s"} ${answer.textContent}.`;
    answer.dataset.result = "answer";
    other.dataset.result = right ? "other" : "missed";
    await wait(2.2);
    text.textContent = asked;
    delete answer.dataset.result;
    delete other.dataset.result;
  }
};
if (!reducedMotion.matches) showOff();

// --- who's playing ---

const recallPlayers = () => {
  names = Array.from({ length: MOST_PLAYERS }, (_, i) => `Player ${i + 1}`);
  try {
    const saved = JSON.parse(localStorage.getItem(REMEMBERED));
    names = names.map((name, i) => String(saved.names[i] || name).slice(0, LONGEST_NAME));
    count = Math.min(MOST_PLAYERS, Math.max(1, Math.round(saved.count) || 1));
  } catch {
    // Nobody has played here before, or the browser doesn't keep things.
  }
};

const rememberPlayers = () => {
  try {
    localStorage.setItem(REMEMBERED, JSON.stringify({ count, names }));
  } catch {
    // The names are only kept to save typing them again.
  }
};

const drawNames = () => {
  find("[data-count]").textContent = plural(count, "player");
  find("[data-fewer]").disabled = count === 1;
  find("[data-more]").disabled = count === MOST_PLAYERS;
  find("[data-how]").textContent =
    count === 1 ? "type over the name to change it" : "type over a name to change it. everyone guesses on every picture";

  find("[data-names]").replaceChildren(
    ...names.slice(0, count).map((name, i) => {
      const row = make("li");
      const input = make("input", "input");
      input.type = "text";
      input.value = name;
      input.maxLength = LONGEST_NAME;
      input.autocomplete = "off";
      input.spellcheck = false;
      input.enterKeyHint = i + 1 < count ? "next" : "go";
      input.setAttribute("aria-label", `Name of player ${i + 1}`);
      input.addEventListener("focus", () => input.select());
      input.addEventListener("input", () => (names[i] = input.value));
      input.addEventListener("blur", () => {
        names[i] = input.value.trim() || `Player ${i + 1}`;
        input.value = names[i];
      });
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || i + 1 === count) return;
        event.preventDefault();
        row.nextElementSibling.firstElementChild.focus();
      });
      row.append(input);
      return row;
    }),
  );
};

const changeCount = (by) => {
  count = Math.min(MOST_PLAYERS, Math.max(1, count + by));
  drawNames();
};

const showSetup = () => {
  showScreen("setup");
  progress.textContent = "made by kon";
  score.textContent = "";
  drawNames();
};

// --- playing ---

const showScore = () => {
  progress.replaceChildren(make("span", "progress__word", "picture"), `${turn + 1} of ${deck.length}`);
  score.textContent =
    players.length === 1
      ? `${rightOnes(players[0])} right`
      : bestFirst(players).map((player) => `${player.name} ${rightOnes(player)}`).join(", ");
};

const askPlayer = () => {
  if (players.length === 1) {
    reply.textContent = "Pick an answer.";
    return;
  }
  reply.replaceChildren(make("strong", "", players[guesses.length].name), ", pick an answer.");
};

const verdict = () => {
  const { answer, note } = deck[turn];
  const text = `“${game.options[answer]}”`;
  const got = players.filter((_, i) => guesses[i] === answer).map(({ name }) => name);

  let line;
  if (players.length === 1) line = got.length ? `Yes, ${text}.` : `No, it was ${text}.`;
  else if (!got.length) line = `It was ${text}. Nobody got it.`;
  else if (got.length === players.length) line = `It was ${text}. Everybody got it.`;
  else line = `It was ${text}. ${together(got)} got it.`;
  return note ? `${line} ${note}` : line;
};

const reveal = () => {
  const { answer } = deck[turn];
  players.forEach((player, i) => player.hits.push(guesses[i] === answer));

  [...optionRow.children].forEach((option, i) => {
    const pickedBy = players.filter((_, p) => guesses[p] === i).map(({ name }) => name);
    option.disabled = true;
    option.dataset.result = i === answer ? "answer" : pickedBy.length ? "missed" : "other";
    if (pickedBy.length) {
      option.querySelector(".option__who").textContent =
        players.length === 1 ? "your guess" : together(pickedBy);
    }
  });

  reply.textContent = verdict();
  next.textContent = turn + 1 < deck.length ? "[ next → ]" : "[ see the score → ]";
  next.hidden = false;
  // With a long list the answer may be scrolled out of sight.
  optionRow.children[answer].scrollIntoView({ block: "nearest" });
  showScore();
  next.focus({ preventScroll: true });
};

const guess = (i) => {
  if (guesses.length === players.length) return;
  if (performance.now() - guessedAt < BETWEEN_GUESSES_MS) return;
  guessedAt = performance.now();
  guesses.push(i);
  if (guesses.length === players.length) {
    reveal();
    return;
  }
  askPlayer();
  // Don't show the next player where the last one picked.
  optionRow.scrollTop = 0;
  question.focus({ preventScroll: true });
};

const showPicture = () => {
  guesses = [];
  showScreen("playing");
  next.hidden = true;
  question.textContent = game.question;
  // Clear the old picture first, so it never shows under the new one's question.
  shown.removeAttribute("src");
  shown.src = pictureUrl(deck[turn]);
  if (!reducedMotion.matches) {
    shown.animate({ opacity: [0, 1], scale: [0.975, 1] }, { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  }
  shown.alt = `Picture ${turn + 1}`;

  optionRow.replaceChildren(
    ...game.options.map((text, i) => {
      const option = make("button", "option");
      option.type = "button";
      option.style.setProperty("--i", Math.min(i, 8));
      option.append(
        make("span", "option__key", i < 9 ? String(i + 1) : ""),
        make("span", "", text),
        make("span", "option__who"),
      );
      option.firstElementChild.setAttribute("aria-hidden", "true");
      option.addEventListener("click", () => guess(i));
      return option;
    }),
  );

  optionRow.scrollTop = 0;
  askPlayer();
  showScore();
  question.focus({ preventScroll: true });
  if (deck[turn + 1]) new Image().src = pictureUrl(deck[turn + 1]);
};

const start = () => {
  players = names.slice(0, count).map((name, i) => ({ name: name.trim() || `Player ${i + 1}`, hits: [] }));
  rememberPlayers();
  deck = shuffled(game.pictures);
  turn = 0;
  showPicture();
};

// --- the end ---

const showMessage = ({ title, over, body, aside }) => {
  showScreen("message");
  message.querySelector(".sheet__title").textContent = title;
  message.querySelector(".detail__over").textContent = over;
  message.querySelector(".detail__body").replaceChildren(body);
  message.querySelector(".detail__aside").textContent = aside;
  message.querySelector(".sheet__title").focus({ preventScroll: true });
};

const makeTally = ({ hits }) => {
  const tally = make("div", "tally");
  tally.setAttribute("aria-hidden", "true");
  tally.append(...hits.map((hit) => make("span", hit ? "is-right" : "")));
  return tally;
};

const showEnd = () => {
  const aside = "filled in: right. hollow: wrong";
  const over = plural(deck.length, "picture");
  if (players.length === 1) {
    const title = `${rightOnes(players[0])} of ${deck.length}`;
    showMessage({ title, over: "your score", body: makeTally(players[0]), aside });
    return;
  }

  const best = Math.max(...players.map(rightOnes));
  const winners = players.filter((player) => rightOnes(player) === best);
  let title = `${winners[0].name} wins`;
  if (best === 0) title = "nobody wins";
  else if (winners.length === players.length) title = "it’s a tie";
  else if (winners.length > 1) title = `${together(winners.map(({ name }) => name))} tie`;

  const table = make("ol", "scores");
  table.append(
    ...bestFirst(players).map((player) => {
      const row = make("li", best > 0 && winners.includes(player) ? "is-winner" : "");
      row.append(make("span", "", player.name), makeTally(player), make("span", "", String(rightOnes(player))));
      return row;
    }),
  );
  showMessage({ title, over, body: table, aside });
};

setup.addEventListener("submit", (event) => {
  event.preventDefault();
  if (isAwake) start();
  else find("[data-go]").click();
});
find("[data-fewer]").addEventListener("click", () => changeCount(-1));
find("[data-more]").addEventListener("click", () => changeCount(1));
find("[data-players]").addEventListener("click", showSetup);
find("[data-again]").addEventListener("click", start);
next.addEventListener("click", () => {
  turn += 1;
  if (turn < deck.length) showPicture();
  else showEnd();
});

addEventListener("keydown", (event) => {
  // Holding Enter would otherwise run through several pictures.
  if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
  if (ask.hidden || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (/^[1-9]$/.test(event.key) && event.key <= game.options.length) guess(Number(event.key) - 1);
});

setUpPlay({
  game: "suss",
  ways: {
    odd: {
      label: "which one’s suss",
      about: "One thing on the board doesn’t belong. Spot it first and you get the most, but a wrong guess costs a point and a moment.",
      share: "Everybody gets the same boards at the same time. One thing on each is suss, and the quickest eye gets the most.",
      hint: (count, { usesTouch }) =>
        count > 1 ? (usesTouch ? "Everybody taps on their own board." : "A, S, D, W and space on the left, arrows and enter on the right.") : usesTouch ? "Tap the one that doesn’t belong." : "Click the one that doesn’t belong.",
      fields: [people(2), bots([0, 1, 2, 3, 5], 3), level, { key: "rounds", label: "rounds", options: { 10: "10", 15: "15", 25: "25" }, first: "10" }],
      isAlone: true,
      cast: 4,
      song: "chip",
      load: () => import("./odd.js"),
    },
  },
  toy: {
    name: "quiz",
    about: "One question, a few answers to choose from and a pile of pictures. Everybody guesses the right answer for each one.",
    wake() {
      isAwake = true;
      demo.hidden = false;
    },
    sleep() {
      isAwake = false;
      demo.hidden = true;
    },
    get open() {
      return !ask.hidden || !message.hidden;
    },
    leave: showSetup,
  },
});

try {
  const response = await fetch(new URL("game.json", import.meta.url), { cache: "no-cache" });
  if (!response.ok) throw new Error(`game.json: ${response.status}`);
  game = await response.json();

  if (game.pictures.length) {
    recallPlayers();
    drawNames();
    find("[data-who]").hidden = false;
    find("[data-start]").disabled = false;
    if (mine) find("[data-ready]").hidden = false;
  } else {
    find("[data-start]").hidden = true;
    find("[data-empty]").hidden = false;
    find("[data-note]").textContent = "No pictures yet. Add a question, some answers and your pictures.";
  }
  // Without any pictures it's only there for whoever can add some. One thing to play is nothing to choose.
  const hasQuiz = mine || game.pictures.length > 0;
  find("[data-ways]").hidden = !hasQuiz;
  if (!hasQuiz) find('[data-way="odd"]').click();
} catch (error) {
  console.error(error);
  find("[data-note]").textContent = "That didn’t load. Check your connection, then reload the page.";
  find("[data-ways]").hidden = false;
}
