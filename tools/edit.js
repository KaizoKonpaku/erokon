import "/assets/site.js";
import { cantOpen, onPictures, readPicture } from "/assets/pictures.js";

const find = (selector) => document.querySelector(selector);
const form = find("[data-form]");
const question = find("#question");
const optionList = find("[data-options]");
const addButton = find("[data-add-option]");
const cards = find("[data-pictures]");
const message = find("[data-message]");
const save = find("[data-save]");

const FEWEST_OPTIONS = 2;
const MOST_OPTIONS = 50;
const MOST_PICTURES = 200;
const LONGEST_SIDE = 1800;
const EXAMPLES = ["Suss", "Not suss"];

let version = "";
let unsaved = false;
// Each option is { text }. A picture points at its option, so renaming one keeps every answer.
let options = [];
// Each picture is { url, blob } when new or { url, name } when saved, with { answer, note }.
let pictures = [];

const plural = (amount, word) => `${amount} ${word}${amount === 1 ? "" : "s"}`;

const make = (tag, className = "", text = "") => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

const makeButton = (label, onClick, className = "") => {
  const button = make("button", className, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
};

const say = (text) => {
  message.textContent = text;
};

const changed = () => {
  unsaved = true;
  say("Not saved yet.");
};

const call = async (path, options) => {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error("The editor isn’t running. Start it with: python3 tools/serve.py");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? "This page only works through: python3 tools/serve.py");
  }
  return body;
};

const prepare = async (file) => {
  const canvas = await readPicture(file, LONGEST_SIDE);
  const write = (type) => new Promise((done) => canvas.toBlob(done, type, 0.88));
  let blob = await write("image/webp");
  // Safari can’t write WebP and hands back a PNG, which is far too big for a photo.
  if (blob?.type === "image/png" && file.type !== "image/png") blob = await write("image/jpeg");
  if (!blob) throw new Error("empty picture");
  return { url: URL.createObjectURL(blob), blob, answer: null, note: "" };
};

const drawAnswers = (picture, answers) => {
  const choices = options.filter((option) => option.text.trim() || option === picture.answer);
  if (!choices.length) {
    answers.replaceChildren(make("p", "", "Write the options first."));
    return;
  }
  answers.replaceChildren(
    ...choices.map((option) => {
      const label = option.text.trim() || `option ${options.indexOf(option) + 1}`;
      const button = makeButton(label, () => {
        picture.answer = option;
        for (const other of answers.children) other.setAttribute("aria-pressed", String(other === button));
        answers.closest(".card").classList.remove("is-missing");
        changed();
      });
      button.setAttribute("aria-pressed", String(option === picture.answer));
      return button;
    }),
  );
};

const drawAllAnswers = () => {
  [...cards.children].forEach((card, i) => drawAnswers(pictures[i], card.querySelector(".card__answers")));
};

const makeCard = (picture, i) => {
  const card = make("article", "card");
  const image = make("img");
  image.src = picture.url;
  image.alt = `Picture ${i + 1}`;
  image.loading = "lazy";

  const answers = make("div", "card__answers");
  answers.setAttribute("role", "group");
  answers.setAttribute("aria-label", `Answer for picture ${i + 1}`);

  const note = make("input", "input");
  note.type = "text";
  note.maxLength = 200;
  note.autocomplete = "off";
  note.value = picture.note;
  note.placeholder = "Add a note (optional)";
  note.setAttribute("aria-label", `Shown after the guess on picture ${i + 1}, optional`);
  note.addEventListener("input", () => {
    picture.note = note.value;
    changed();
  });

  const remove = makeButton("×", () => {
    pictures = pictures.filter((other) => other !== picture);
    drawPictures();
    changed();
  }, "remove");
  remove.setAttribute("aria-label", `Remove picture ${i + 1}`);

  card.append(image, answers, note, remove);
  drawAnswers(picture, answers);
  return card;
};

const drawPictures = () => {
  cards.replaceChildren(...pictures.map(makeCard));
  find("[data-picture-count]").textContent = String(pictures.length);
};

const drawOptions = () => {
  optionList.replaceChildren(
    ...options.map((option, i) => {
      const row = make("div", "choice");
      const input = make("input", "input");
      input.type = "text";
      input.maxLength = 40;
      input.autocomplete = "off";
      input.value = option.text;
      input.placeholder = EXAMPLES[i] ?? "";
      input.setAttribute("aria-label", `Option ${i + 1}`);
      input.addEventListener("input", () => {
        option.text = input.value;
        drawAllAnswers();
        changed();
      });
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        if (row.nextElementSibling) row.nextElementSibling.firstElementChild.focus();
        else if (input.value.trim()) addOption();
      });

      // Pasting a list makes one option out of each line.
      input.addEventListener("paste", (event) => {
        const lines = event.clipboardData
          .getData("text")
          .split(/\r?\n/)
          .map((line) => line.trim().slice(0, input.maxLength))
          .filter(Boolean);
        if (lines.length < 2) return;
        event.preventDefault();
        const empty = options.filter((other, j) => j >= i && !other.text.trim());
        for (const text of lines) {
          const spare = empty.shift();
          if (spare) spare.text = text;
          else if (options.length < MOST_OPTIONS) options.push({ text });
        }
        drawOptions();
        drawAllAnswers();
        changed();
      });

      const remove = makeButton("×", () => {
        options = options.filter((other) => other !== option);
        for (const picture of pictures) if (picture.answer === option) picture.answer = null;
        drawOptions();
        drawAllAnswers();
        changed();
      }, "remove");
      remove.disabled = options.length <= FEWEST_OPTIONS;
      remove.setAttribute("aria-label", `Remove option ${i + 1}`);

      row.append(input, remove);
      return row;
    }),
  );
  addButton.disabled = options.length >= MOST_OPTIONS;
  find("[data-option-count]").textContent = String(options.length);
};

const addOption = () => {
  if (options.length >= MOST_OPTIONS) return;
  options.push({ text: "" });
  drawOptions();
  optionList.lastElementChild.firstElementChild.focus();
};

const addFiles = async (files) => {
  say("Opening…");
  const unreadable = [];
  const room = MOST_PICTURES - pictures.length;
  for (const file of files.slice(0, room)) {
    try {
      pictures.push(await prepare(file));
    } catch {
      unreadable.push(file.name);
    }
  }
  drawPictures();

  if (files.length > unreadable.length) changed();
  const notes = [];
  if (files.length > room) notes.push(`The game fits ${MOST_PICTURES} pictures, so I left out ${files.length - room}.`);
  if (unreadable.length) notes.push(cantOpen(unreadable.join(", ")));
  if (notes.length) say(notes.join(" "));
};

// Returns what is still missing, after taking you there.
const findProblem = () => {
  if (!question.value.trim()) {
    question.focus();
    return "Write the question first.";
  }

  const texts = options.map(({ text }) => text.trim());
  const fieldOf = (i) => optionList.children[i].firstElementChild;
  const blank = options.findIndex((option, i) => !texts[i] && pictures.some(({ answer }) => answer === option));
  if (blank >= 0) {
    fieldOf(blank).focus();
    return `Option ${blank + 1} is the answer to a picture, but it’s empty.`;
  }
  if (texts.filter(Boolean).length < FEWEST_OPTIONS) {
    fieldOf(texts.indexOf("")).focus();
    return `Write at least ${FEWEST_OPTIONS} options.`;
  }
  const same = texts.findIndex(
    (text, i) => text && texts.findIndex((other) => other.toLowerCase() === text.toLowerCase()) < i,
  );
  if (same >= 0) {
    fieldOf(same).focus();
    return `“${texts[same]}” is in the options twice.`;
  }

  const missing = pictures.filter(({ answer }) => !answer).length;
  [...cards.children].forEach((card, i) => card.classList.toggle("is-missing", !pictures[i].answer));
  if (missing) {
    const first = cards.querySelector(".is-missing");
    first.scrollIntoView({ block: "center" });
    first.querySelector("button").focus({ preventScroll: true });
    return `${plural(missing, "picture")} still ${missing === 1 ? "needs" : "need"} an answer.`;
  }
  return "";
};

const store = async () => {
  for (const picture of pictures) {
    picture.name ??= (await call("/api/suss/images", { method: "POST", body: picture.blob })).image;
  }
  const kept = options.filter(({ text }) => text.trim());
  const saved = await call("/api/suss/game", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      version,
      game: {
        question: question.value,
        options: kept.map(({ text }) => text),
        pictures: pictures.map(({ name, answer, note }) => ({ image: name, answer: kept.indexOf(answer), note })),
      },
    }),
  });
  version = saved.version;
};

save.addEventListener("click", async () => {
  const problem = findProblem();
  if (problem) {
    say(problem);
    return;
  }

  // Nothing can change underneath while it saves.
  form.inert = true;
  save.disabled = true;
  say("Saving…");
  try {
    await store();
    unsaved = false;
    say(pictures.length ? `Saved. ${plural(pictures.length, "picture")} to play.` : "Saved. Add some pictures next.");
  } catch (error) {
    say(error.message);
  } finally {
    form.inert = false;
    save.disabled = false;
  }
});

// Enter moves along or does nothing. Only the button saves.
form.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches('input[type="text"]')) event.preventDefault();
});
question.addEventListener("input", changed);
question.addEventListener("keydown", (event) => {
  if (event.key === "Enter") optionList.firstElementChild.firstElementChild.focus();
});
addButton.addEventListener("click", addOption);
onPictures(find("[data-files]"), find("[data-drop]"), addFiles);
addEventListener("beforeunload", (event) => {
  if (unsaved) event.preventDefault();
});

try {
  const loaded = await call("/api/suss/game");
  version = loaded.version;
  question.value = loaded.game.question;
  options = loaded.game.options.map((text) => ({ text }));
  while (options.length < FEWEST_OPTIONS) options.push({ text: "" });
  pictures = loaded.game.pictures.map(({ image, answer, note }) => ({
    name: image,
    url: `/assets/suss/images/${image}`,
    answer: options[answer],
    note,
  }));
  drawOptions();
  drawPictures();
} catch (error) {
  form.inert = true;
  save.disabled = true;
  say(error.message);
}
