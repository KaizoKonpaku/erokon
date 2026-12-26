// The phone's own keyboard. A field nobody sees brings it up, and everything typed there is a key that
// gets hit. While it's up, the game moves into what is left of the screen.

// Phones like to turn these into nicer looking ones.
const PLAIN = { "‘": "'", "’": "'", "–": "-", "—": "-", "…": "." };
// Browsers also hide and show their own bars, but those are never this tall.
const KEYBOARD = 120;
const seen = window.visualViewport;

export class Typing {
  constructor({ field, frame, hit, change }) {
    Object.assign(this, { field, frame, change, on: false, up: false, real: false, tallest: 0 });
    let before = "";
    field.addEventListener("input", (event) => {
      const now = field.value;
      // Some keyboards hand over whole words, and two spaces can turn into a full stop and a space.
      const typed = now.startsWith(before) ? now.slice(before.length) : now.length === before.length + 1 ? now.at(-1) : "";
      before = now;
      // Emptying it in the middle of a word confuses the ones that finish words for you.
      if (!event.isComposing) field.value = before = "";
      for (const letter of typed) hit(PLAIN[letter] ?? letter);
    });
    field.addEventListener("focus", () => { field.value = before = ""; });
    for (const name of ["focus", "blur"]) field.addEventListener(name, () => this.fit());
    for (const name of ["resize", "scroll"]) seen?.addEventListener(name, () => this.fit());
    this.fit();
  }

  // Phones only listen to this while they answer a tap.
  open() {
    this.fit();
    this.on = true;
    this.real = false;
    // It can be gone while the field still thinks it's typing, after the back button for example.
    if (document.activeElement === this.field && !this.up) this.field.blur();
    this.field.focus({ preventScroll: true });
    this.fit();
  }
  close() {
    if (!this.on) return;
    this.on = false;
    this.field.blur();
    this.fit();
  }

  fit() {
    if (!seen) return;
    const typing = document.activeElement === this.field, high = seen.height * seen.scale;
    if (!typing) this.tallest = high;
    const up = this.on && typing && high < this.tallest - KEYBOARD;
    this.frame.classList.toggle("is-typing", up);
    this.frame.style.setProperty("--seen-top", `${seen.offsetTop}px`);
    this.frame.style.setProperty("--seen-high", `${seen.height}px`);
    if (up !== this.up) { this.up = up; this.change(); }
  }
}
