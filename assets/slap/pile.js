// Cards land on a pile, faster and faster. When two in a row are the same, or there's a hand on one,
// the quickest hand takes them all.
import { Table } from "../play/table.js";
import { dice } from "../play/way.js";
import { make } from "../suck/panel.js";

const CARDS = 60;
const NUMBERS = 6;
// Seconds between two cards, at the start and at the end.
const PACES = { slow: [1.55, 1.05], normal: [1.2, 0.68], fast: [0.9, 0.46] };
// How long before it lands a card is announced, and how long it's in the air.
const AHEAD_S = 0.36;
const FLY_S = 0.26;
// After somebody took the pile, the next card waits a moment.
const BREATH_S = 1.2;
// Whoever only just missed the card before did nothing wrong.
const LATE_S = 0.3;
const STUCK_S = 1.4;
const FINE = 3;
const REST_S = 0.3;
// How long bots need, how much that changes, how often they see it and how often they're fooled.
const BOTS = {
  easy: { quick: 0.6, more: 0.5, sees: 0.7, fooled: 0.06 },
  normal: { quick: 0.45, more: 0.36, sees: 0.85, fooled: 0.035 },
  hard: { quick: 0.33, more: 0.22, sees: 0.95, fooled: 0.015 },
};
const LEAN = 9;

const isNumber = (card) => typeof card === "number";

// The same cards for everybody.
const shuffle = (seed) => {
  const roll = dice(seed);
  const cards = [];
  for (let i = 0; i < CARDS; i += 1) {
    const luck = roll();
    const face = 1 + Math.floor(roll() * NUMBERS);
    const below = cards.at(-1);
    if (i > 1 && luck < 0.07) cards.push("hand");
    else if (i > 1 && luck < 0.13) cards.push("trap");
    else if (isNumber(below) && luck < 0.23) cards.push(below);
    else cards.push(face);
  }
  return cards;
};

const glove = () => find("#hand-template").content.firstElementChild.cloneNode(true);
const find = (selector) => document.querySelector(selector);

export default class Pile extends Table {
  constructor(...given) {
    super(...given);
    this.table = make("div", { className: "pile" });
    this.box.append(this.table);
  }

  play(room, demo) {
    super.play(room, demo);
    Object.assign(this, {
      cards: shuffle(room.match.seed),
      // The first card of the pile on the table, and the last one that landed.
      from: 0,
      top: -1,
      topAt: 0,
      coming: [],
      // Fines go on the pile as well.
      extra: 0,
      claim: null,
      led: 0,
      dealt: 0,
      nextAt: 0.2,
    });
    this.table.replaceChildren();
    for (const hand of this.box.querySelectorAll(":scope > .hand")) hand.remove();
  }
  fresh() {
    return { stuckUntil: 0, slappedAt: -1, hand: null };
  }
  gone({ hand }) {
    hand?.remove();
  }
  state() {
    const { from, top, extra } = this;
    return { from, top, extra };
  }
  catchUp({ from, top, extra }) {
    Object.assign(this, { from, top, extra });
    for (let i = Math.max(from, top - 5); i <= top; i += 1) this.lay(i, 0);
  }

  // --- the cards ---

  isGood(i) {
    const card = this.cards[i];
    const below = this.cards[i - 1];
    if (card === "hand") return true;
    if (i <= this.from || !isNumber(card) || !isNumber(below)) return false;
    return card === below || (this.rules.rule === "sevens" && card + below === 7);
  }
  // Some cards only look as if they counted.
  isTempting(i) {
    const card = this.cards[i];
    return card === "trap" || Math.abs(card - this.cards[i - 1]) === 1;
  }

  makeCard(i) {
    const card = this.cards[i];
    const bars = () => Array.from({ length: NUMBERS }, (_, n) => make("i", { className: n >= NUMBERS - card ? "is-full" : "" }));
    const face = isNumber(card)
      ? make("div", { className: "card__face" }, make("b", {}, String(card)), make("span", { className: "card__bars" }, ...bars()), make("b", {}, String(card)))
      : make("div", { className: `card__face card__face--${card}` });
    if (!isNumber(card)) face.append(glove().firstElementChild);
    return make("div", { className: "card" }, face, make("div", { className: "card__back" }));
  }
  // Puts a card on the pile. Everybody takes turns throwing one.
  lay(i, seconds) {
    const roll = dice(this.room.match.seed + i * 977);
    const element = this.makeCard(i);
    const lies = `translate(${(roll() - 0.5) * 12}%, ${(roll() - 0.5) * 9}%) rotate(${(roll() - 0.5) * 2 * LEAN}deg)`;
    element.dataset.card = i;
    element.style.transform = lies;
    this.table.append(element);
    // The ones far below can't be seen any more.
    while (this.table.children.length > 9) this.table.firstElementChild.remove();
    if (!seconds || this.calm) return;
    const { everyone } = this.room;
    const [dx, dy] = this.wayTo(this.seats.get(everyone[i % everyone.length].id));
    element.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(${(roll() - 0.5) * 220}deg) rotateY(180deg) scale(0.7)` },
        { transform: `translate(${dx * 0.3}px, ${dy * 0.3}px) rotate(${(roll() - 0.5) * 60}deg) rotateY(100deg) scale(1.12)`, offset: 0.62 },
        { transform: lies },
      ],
      { duration: seconds * 1000, easing: "cubic-bezier(0.3, 0.1, 0.4, 1)" },
    );
  }
  step() {
    super.step();
    const { time } = this.room;
    while (this.coming.length && time >= this.coming[0].at - FLY_S) {
      const { i, at } = this.coming[0];
      if (this.dealt <= i) {
        this.dealt = i + 1;
        this.lay(i, Math.max(0.05, at - time));
      }
      if (time < at) break;
      this.coming.shift();
      this.land(i, at);
    }
    if (this.room.host && !this.isDone) this.lead(time);
  }
  land(i, at) {
    this.top = i;
    this.topAt = at;
    this.sound("card");
    if (this.room.host) for (const bot of this.room.bots) this.think(bot, i);
  }

  // --- slapping ---

  press(seat) {
    const player = this.sitting(seat);
    if (player && !this.isDone) this.slap(player);
  }
  slap(player) {
    const { room, top } = this;
    const { time } = room;
    const seat = this.seats.get(player.id);
    if (time < 0 || time < seat.stuckUntil || time - seat.slappedAt < REST_S) return;
    seat.slappedAt = time;
    this.swing(player);
    room.show({ slap: true }, player);
    const took = time - this.topAt;
    // Somebody else has it already.
    if (top < this.from) return;
    if (this.isGood(top)) room.ask({ slap: top, took }, player);
    else if (took > LATE_S || !this.isGood(top - 1)) room.ask({ oops: true }, player);
  }
  // The hand comes from where they sit.
  swing(player) {
    const seat = this.seats.get(player.id);
    if (!seat) return;
    seat.hand?.remove();
    const hand = glove();
    const [dx, dy] = this.wayTo(seat);
    const turn = (Math.atan2(-dx, dy) * 180) / Math.PI;
    const [x, y] = [dx * 0.1 + (Math.random() - 0.5) * 26, dy * 0.1 + (Math.random() - 0.5) * 20];
    const down = `translate(${x}px, ${y}px) rotate(${turn}deg)`;
    const away = `translate(${dx * 1.15}px, ${dy * 1.15}px) rotate(${turn}deg) scale(1.3)`;
    hand.style.setProperty("--glove", player.colour);
    hand.style.transform = down;
    this.box.append(hand);
    seat.hand = hand;
    if (this.calm) {
      setTimeout(() => hand.remove(), 500);
    } else {
      hand.animate([{ transform: away, opacity: 0.4 }, { transform: down, opacity: 1 }], { duration: 90, easing: "cubic-bezier(0.5, 0, 1, 0.6)" });
      hand
        .animate([{ transform: down }, { transform: `${down} scale(0.94)`, offset: 0.2 }, { transform: down, offset: 0.55 }, { transform: away, opacity: 0 }], {
          delay: 90,
          duration: 520,
          easing: "ease-in",
        })
        .finished.then(() => hand.remove(), () => {});
      this.table.animate(
        [{ transform: "none" }, { transform: "scale(0.95)", offset: 0.25 }, { transform: "scale(1.02)", offset: 0.6 }, { transform: "none" }],
        { delay: 80, duration: 260 },
      );
    }
    this.sound("slap", player.seat === null ? 0.5 : 1);
    if (player.seat !== null) this.rumble(0.7);
  }
  shown(player, { slap }) {
    if (slap) this.swing(player);
  }

  // --- only for whoever made the room ---

  lead(time) {
    const next = this.led;
    if (this.claim || time < this.nextAt - AHEAD_S) return;
    if (next >= CARDS) {
      if (time > this.nextAt + 0.4) this.room.finish();
      return;
    }
    const at = Math.max(this.nextAt, time + AHEAD_S);
    const [slow, fast] = PACES[this.rules.pace];
    this.led = next + 1;
    this.nextAt = at + slow + (fast - slow) * (next / CARDS);
    this.room.tell({ card: next, at });
  }
  asked(player, { slap, took, oops }) {
    const seat = this.seats.get(player.id);
    if (this.isDone || !seat || this.room.time < seat.stuckUntil) return;
    if (oops) {
      const fine = Math.min(FINE, player.points);
      this.room.give(player, player.points - fine);
      this.room.tell({ oops: player.id, extra: this.extra + fine });
      return;
    }
    if (!Number.isInteger(slap) || slap < this.from || !this.isGood(slap) || !(took >= 0)) return;
    if (!this.claim) {
      this.claim = { i: slap, player, took };
      this.later(this.room.patience(player) / 1000, () => this.settle());
    } else if (this.claim.i === slap && took < this.claim.took) {
      Object.assign(this.claim, { player, took });
    }
  }
  settle() {
    const { player, took } = this.claim;
    this.claim = null;
    // A card that's still in the air starts the next pile.
    const from = this.coming.length ? this.coming[0].i : this.top + 1;
    const many = from - this.from + this.extra;
    this.nextAt = Math.max(this.nextAt, this.room.time + BREATH_S);
    this.room.tell({ took: player.id, from, many, quick: Math.round(took * 1000) });
    this.room.give(player, player.points + many);
  }
  think(bot, i) {
    const { quick, more, sees, fooled } = BOTS[bot.level];
    const isGood = this.isGood(i);
    if (Math.random() > (isGood ? sees : this.isTempting(i) ? fooled * 1.6 : fooled * 0.3)) return;
    this.later(quick + more * Math.random() ** 1.4, () => {
      if (this.top === i && i >= this.from && !this.claim && !this.isDone) this.slap(bot);
    });
  }

  // --- how it went ---

  told({ card, at, took, from, many, quick, oops, extra }) {
    if (card !== undefined) {
      this.coming.push({ i: card, at });
      return;
    }
    if (oops) {
      this.extra = extra;
      this.stuck(this.seats.get(oops));
      return;
    }
    if (!took) return;
    const seat = this.seats.get(took);
    this.from = from;
    this.extra = 0;
    if (!seat) return;
    const isMine = seat.player.seat !== null;
    const [dx, dy] = this.wayTo(seat);
    const cards = [...this.table.children].filter(({ dataset }) => Number(dataset.card) < from);
    cards.forEach((card, i) => {
      if (this.calm) {
        card.remove();
        return;
      }
      card
        .animate({ transform: [card.style.transform, `translate(${dx}px, ${dy}px) rotate(${(Math.random() - 0.5) * 90}deg) scale(0.3)`], opacity: [1, 1, 0] }, { delay: 190 + i * 22, duration: 330, easing: "cubic-bezier(0.6, 0, 0.6, 1)", fill: "forwards" })
        .finished.then(() => card.remove(), () => {});
    });
    this.sound("slide");
    if (isMine) this.sound("good", Math.min(10, many));
    this.popAt(seat, `+${many}`, { colour: seat.player.colour, big: isMine });
    seat.tag.animate({ scale: [1, 1.18, 1] }, { delay: 420, duration: 320 });
    if (isMine && quick < 420) this.pop(`${(quick / 1000).toFixed(2)} s`, this.box.clientWidth / 2, this.box.clientHeight * 0.32);
  }
  // That was the wrong one, so the hand sticks for a moment.
  stuck(seat) {
    if (!seat) return;
    seat.stuckUntil = this.room.time + STUCK_S;
    seat.tag.classList.add("is-stuck");
    this.later(STUCK_S, () => seat.tag.classList.remove("is-stuck"));
    this.popAt(seat, `−${FINE}`, { colour: "#8a8a93" });
    if (seat.player.seat === null) return;
    this.sound("oops");
    this.rumble(0.3);
  }

  // --- the clock counts cards ---

  get clock() {
    return String(Math.max(0, CARDS - 1 - this.top));
  }
  count({ points }) {
    return `${points} ${points === 1 ? "card" : "cards"}`;
  }
}
