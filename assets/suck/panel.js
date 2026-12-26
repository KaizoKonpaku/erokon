// The small pieces every panel is made of.
export const make = (tag, options = {}, ...inside) => {
  const { on = {}, data = {}, ...rest } = options, element = Object.assign(document.createElement(tag), rest);
  for (const [name, run] of Object.entries(on)) element.addEventListener(name, run);
  Object.assign(element.dataset, data);
  element.append(...inside.filter((part) => part !== null && part !== undefined && part !== false));
  return element;
};
export const button = (text, run, { main = false, pressed, title = "" } = {}) => {
  const element = make("button", { type: "button", className: `button${main ? " button--main" : ""}`, title, on: { click: run } }, text);
  if (pressed !== undefined) element.setAttribute("aria-pressed", String(pressed));
  return element;
};
export const heading = (text) => make("h3", { className: "panel__heading" }, text);
export const note = (text) => make("p", { className: "panel__note" }, text);
export const row = (...parts) => make("div", { className: "buttons" }, ...parts);
// The buttons a page ends with. The one you most likely want comes first, like on every other page.
export const ending = (...parts) => {
  const all = parts.filter(Boolean), isMain = (part) => part.matches(".button--main");
  return make("div", { className: "buttons buttons--end" }, ...all.filter(isMain), ...all.filter((part) => !isMain(part)));
};

// Drawn again, a panel keeps the same button chosen, so keys and controllers don't have to start over.
const PARTS = "a[href], button, input, textarea";
const called = (part) => [part.tagName, part.type, part.getAttribute("aria-label"), part.ariaLabel, part.placeholder, part.closest("label")?.textContent, part.matches("button") && part.textContent].join(" ");
// Keys and controllers start on what a page is for, or on "done" while that's out of sight.
export const focusPanel = (panel) => {
  const main = panel.querySelector(".buttons--end .button--main:enabled"), isInSight = main && main.getBoundingClientRect().bottom <= Math.min(innerHeight, panel.getBoundingClientRect().bottom);
  (isInSight ? main : panel.querySelector(".panel__top .button--main:enabled"))?.focus({ preventScroll: true });
};
export const redraw = (panel, ...inside) => {
  const had = document.activeElement, was = panel.contains(had) && had.matches(PARTS) && called(had), alike = () => [...panel.querySelectorAll(PARTS)].filter((part) => called(part) === was), place = was ? alike().indexOf(had) : 0;
  panel.replaceChildren(...inside);
  if (!was) return;
  const next = alike();
  (next[place] ?? next[0])?.focus({ preventScroll: true });
  if (!panel.contains(document.activeElement)) focusPanel(panel);
};

// Runs in whole numbers, so a controller can move it one at a time.
export const slider = (label, value, { low = 0, high = 1, start = low, step = 100, show = (n) => Math.round(n * 100), input, done }) => {
  const output = make("output", {}, String(show(value)));
  const bar = make("input", { type: "range", min: Math.round(low * step), max: Math.round(high * step), value: Math.round(value * step) });
  const tell = () => { const now = Number(bar.value) / step; output.textContent = show(now); input?.(now); };
  bar.addEventListener("input", tell);
  bar.addEventListener("change", () => done?.());
  const reset = make("button", { type: "button", className: "dial__reset", title: "put it back", ariaLabel: `reset ${label}`, tabIndex: -1, on: { click: (event) => { event.preventDefault(); bar.value = Math.round(start * step); tell(); done?.(); } } }, "×");
  return make("label", { className: "dial" }, make("span", {}, label), output, reset, bar);
};

export const choices = (label, options, value, pick) => {
  const group = make("div", { className: "chips", role: "group", ariaLabel: label });
  for (const [name, text] of options) {
    const chip = button(text, () => { for (const other of group.children) other.setAttribute("aria-pressed", String(other === chip)); pick(name); }, { pressed: name === value });
    group.append(chip);
  }
  return make("div", { className: "field" }, label && make("span", { className: "field__label" }, label), group);
};

export const swatches = (label, value, { colours = [], input, done }) => {
  const well = make("input", { type: "color", value, ariaLabel: label });
  well.addEventListener("input", () => input(well.value));
  well.addEventListener("change", () => done?.());
  const dots = colours.map((colour) => { const dot = make("button", { type: "button", className: "swatch", ariaLabel: `${label} ${colour}`, on: { click: () => { well.value = colour; input(colour); done?.(); } } }); dot.style.setProperty("--dot", colour); return dot; });
  return make("div", { className: "field" }, make("span", { className: "field__label" }, label), make("div", { className: "swatches" }, well, ...dots));
};

export const toggle = (label, value, change) => {
  const element = button(`${label}: ${value ? "on" : "off"}`, () => { value = !value; element.textContent = `${label}: ${value ? "on" : "off"}`; element.setAttribute("aria-pressed", String(value)); change(value); }, { pressed: value });
  return element;
};

export const pickFile = (accept) => new Promise((done) => {
  const input = make("input", { type: "file", accept });
  input.addEventListener("change", () => done(input.files[0] ?? null));
  input.addEventListener("cancel", () => done(null));
  input.click();
});
export const download = (blob, name) => {
  const url = URL.createObjectURL(blob);
  make("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};
// Makes a picture small enough to keep.
export const smallPicture = async (file, most = 320) => {
  const bitmap = await createImageBitmap(file), fit = Math.min(1, most / Math.max(bitmap.width, bitmap.height));
  const canvas = make("canvas", { width: Math.max(1, Math.round(bitmap.width * fit)), height: Math.max(1, Math.round(bitmap.height * fit)) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL("image/webp", 0.85);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
};
export const remember = (key, value) => { try { localStorage.setItem(`suck.${key}`, JSON.stringify(value)); return true; } catch { return false; } };
export const recall = (key, otherwise) => { try { return JSON.parse(localStorage.getItem(`suck.${key}`)) ?? otherwise; } catch { return otherwise; } };
