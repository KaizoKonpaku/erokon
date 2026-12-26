// For games where everybody sits around a table: who sits where, their names and what they have.
import { make } from "../suck/panel.js";
import { BUTTON_KEYS } from "./hands.js";
import { Way } from "./way.js";

export class Table extends Way {
  kind = "button";
  hasCrowd = false;
  // How far from the top seats have to stay, in pixels, when something stands on them.
  above = 0;

  constructor(...given) {
    super(...given);
    this.places = make("div", { className: "seats" });
    this.box.append(this.places);
  }
  play(room, demo) {
    super.play(room, demo);
    this.seats = new Map();
    this.places.replaceChildren();
    this.seatAll();
  }

  // What a game wants to know about everybody.
  fresh() {
    return {};
  }
  seatAll() {
    const { everyone, here, players } = this.room;
    for (const [id, seat] of this.seats) {
      if (players.has(id)) continue;
      seat.tag.remove();
      this.gone?.(seat);
      this.seats.delete(id);
    }
    const others = everyone.filter(({ seat }) => seat === null);
    const { clientHeight } = this.box;
    const highest = clientHeight ? this.above / clientHeight : 0;
    for (const player of everyone) {
      let seat = this.seats.get(player.id);
      if (!seat) {
        const key = here.length > 1 && player.seat !== null ? BUTTON_KEYS[player.seat].slice(3) : "";
        const tag = make("div", { className: "seat" }, key && make("kbd", {}, key), make("span", {}, player.name), make("b", {}, String(player.points)));
        tag.style.setProperty("--theirs", player.colour);
        tag.classList.toggle("is-me", player.seat !== null);
        this.places.append(tag);
        seat = { player, tag, points: player.points, ...this.fresh() };
        this.seats.set(player.id, seat);
      }
      Object.assign(seat, player.seat === null ? this.spotFor(others.indexOf(player), others.length) : this.mySpot(player.seat));
      seat.y = Math.max(seat.y, highest);
      seat.tag.style.left = `${seat.x * 100}%`;
      seat.tag.style.top = `${seat.y * 100}%`;
      // Whoever sits across the table reads it from there.
      seat.tag.style.rotate = seat.y < 0.2 && player.seat !== null && here.length === 2 ? "180deg" : "";
    }
  }
  changed() {
    this.seatAll();
  }

  // Everybody else sits round the far side.
  spotFor(i, count) {
    const { isTall } = this;
    if (this.room.here.length > 2) return { x: 0.5 + (i - (count - 1) / 2) * 0.17, y: isTall ? 0.14 : 0.1 };
    const wide = this.room.here.length > 1 ? 130 : 220;
    const angle = ((90 + wide / 2 - (wide * (i + 1)) / (count + 1)) * Math.PI) / 180;
    return { x: 0.5 + Math.cos(angle) * (isTall ? 0.37 : 0.4), y: 0.5 - Math.sin(angle) * (isTall ? 0.36 : 0.4) };
  }
  mySpot(seat) {
    const { isTall } = this;
    const count = this.room.here.length;
    if (count === 1) return { x: 0.5, y: 0.92 };
    if (count === 2) return isTall ? { x: 0.5, y: seat ? 0.08 : 0.92 } : { x: seat ? 0.86 : 0.14, y: 0.78 };
    return { x: seat % 2 ? 0.84 : 0.16, y: seat < 2 ? 0.12 : 0.9 };
  }
  // Whoever sits closest to there.
  seatAt(x, y) {
    const { clientWidth, clientHeight } = this.box;
    const far = ({ seat }) => {
      const spot = this.mySpot(seat);
      return Math.hypot(x / clientWidth - spot.x, y / clientHeight - spot.y);
    };
    return [...this.room.here].sort((a, b) => far(a) - far(b))[0].seat;
  }
  fit() {
    const { clientWidth, clientHeight } = this.box;
    this.isTall = clientHeight > clientWidth;
    if (this.room) this.seatAll();
  }
  // From the middle of the table to a seat, in pixels.
  wayTo({ x, y }) {
    return [(x - 0.5) * this.box.clientWidth, (y - 0.5) * this.box.clientHeight];
  }

  step() {
    super.step();
    for (const seat of this.seats.values()) {
      if (seat.points === seat.player.points) continue;
      seat.points = seat.player.points;
      seat.tag.querySelector("b").textContent = seat.points;
    }
  }
  // Something short right next to a seat.
  popAt({ x, y }, words, how) {
    const { clientWidth, clientHeight } = this.box;
    this.pop(words, x * clientWidth, y * clientHeight + (y > 0.5 ? -54 : 54), how);
  }
}
