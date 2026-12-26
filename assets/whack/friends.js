// The pages for playing with friends: getting in, who is here, and how it went. And everybody's points in the picture.
import { button, choices, ending, make, recall, remember } from "../suck/panel.js";
import { cleanCode, MOST } from "../slingshot/net.js";
import { cleanName, Room } from "./room.js";

const HOME = /^(localhost$|127\.|\[::1\]$)/.test(location.hostname);
const WHY = {
  nobody: "Nobody is in that room right now. Ask for a new link.", blocked: "I found the room, but your network and theirs won’t connect. Another Wi-Fi or a phone hotspot might.", full: "That room is full.",
  offline: "I can’t reach the server that connects people. Check your internet, then try again.", busy: "The server that connects people is busy. Try again in a moment.", slow: "That took too long. Try again.",
};
const CLOSED = { gone: "Whoever made this room left, so it’s closed.", away: "Whoever made this room sent you away.", lost: "The connection to the room was lost." };
const wins = (n) => `${n} ${n === 1 ? "win" : "wins"}`;

const text = (name, words) => make("p", { className: `detail__${name}` }, words);
const row = (...all) => make("div", { className: "buttons" }, ...all);
const field = (label, inside) => make("label", { className: "field" }, make("span", { className: "field__label" }, label), inside);
const input = (more) => make("input", { type: "text", className: "input", autocomplete: "off", spellcheck: false, ...more });
const tinted = (element, colour) => { element.style.setProperty("--theirs", colour); return element; };

export class Friends {
  // names: how everything is called that can be picked. do: what the game does when somebody presses something.
  constructor(names, run) { Object.assign(this, { names, run, rows: new Map() }); }
  makeRoom(on, options) { return new Room(on, options); }

  // Every page is a title, what's on it, and the button you'd press next.
  meet(invited) {
    const { run } = this, message = make("p", { className: "message", role: "status" });
    const name = input({ name: "name", maxLength: 14, value: cleanName(recall("sling-name", "")), placeholder: "anything you like" }), code = input({ name: "code", maxLength: 8, value: invited, placeholder: "five letters and numbers", autocapitalize: "characters" });
    const go = make("button", { type: "submit", className: `button${invited ? " button--main" : ""}` }, invited ? "[ jump in → ]" : "[ join ]"), fresh = button(invited ? "[ make my own room ]" : "[ make a room → ]", () => enter(""), { main: !invited });
    const enter = async (wanted) => {
      const parts = [...form.elements, fresh], had = document.activeElement;
      name.value = cleanName(name.value);
      remember("sling-name", name.value);
      message.textContent = wanted ? `Looking for room ${wanted}…` : "Making a room…";
      for (const part of parts) part.disabled = true;
      try { await run.enter(wanted, name.value, (why) => { message.textContent = why === "nobody" ? "Nobody’s there yet. I’ll keep looking for a bit." : WHY[why]; }); } catch (problem) {
        console.warn("room", problem);
        message.textContent = WHY[problem.message] ?? "That didn’t work. Try again.";
        for (const part of parts) part.disabled = false;
        if (parts.includes(had)) had.focus({ preventScroll: true });
      }
    };
    const form = make("form", { className: "meet", on: { submit(event) {
      event.preventDefault();
      const wanted = cleanCode(code.value);
      if (wanted) enter(wanted); else if (!code.value.trim()) enter(""); else { message.textContent = "That’s not a room code. It’s five letters and numbers."; code.focus(); }
    } } }, field("my name", name), invited ? null : row(fresh), field(invited ? "the room you’re invited to" : "or a code from a friend", make("span", { className: "joined" }, code, go)), message);
    return {
      title: "friends", main: invited ? go : fresh,
      parts: [
        text("over", invited ? "somebody wants to play" : "everybody on their own screen"),
        text("body", invited ? "Pick a name and jump in. Everybody gets the same moles at the same time, and the quickest hammer gets them." : "Make a room and send your friends the link. Everybody gets the same moles at the same time, on whatever they have: a computer, a phone or a tablet."),
        form, text("aside", "Screens in a room connect straight to each other, so people in it can find out each other’s internet address. Only play with people you know."),
        ending(button("[ ← back ]", run.leave), invited ? fresh : null),
      ],
    };
  }

  lobby(room) {
    const { names, run } = this, { host, me, boss, rules, players } = room, everyone = [...players.values()], link = `${location.origin}${location.pathname}${room.nearby ? "?nearby" : ""}#${room.code}`;
    const copy = button("[ copy the link ]", async () => { try { await navigator.clipboard.writeText(link); copy.textContent = "[ copied ]"; } catch { where.textContent = link; } }, { main: host && everyone.length < 2 }), where = text("aside", HOME ? "This is the copy on my own computer, so a link to it only works here." : "Anyone with the link drops right in, also in the middle of a game.");
    const start = host && button("[ start → ]", run.start, { main: everyone.length > 1 }), leave = button("[ leave ]", run.leave);
    leave.dataset.leave = "";
    return {
      title: `room ${room.code}`, main: start && everyone.length > 1 ? start : host ? copy : leave,
      parts: [
        text("over", host ? "send the link, then start" : `${boss?.name ?? "somebody"} starts it`),
        row(copy, navigator.share ? button("[ send it ]", () => navigator.share({ title: "whack", url: link }).catch(() => {})) : null), where,
        make("ul", { className: "crowd", ariaLabel: "who’s here" }, ...everyone.map((player) => tinted(make("li", {}, make("span", {}, `${player.name}${player === me ? ", that’s me" : player.bot ? ", a bot" : ""}`), player.wins ? make("b", {}, wins(player.wins)) : null, host && player !== me ? button("send away", () => room.sendAway(player.id), { title: `send ${player.name} away` }) : null), player.colour))),
        host ? row(button("[ add a bot ]", () => room.addBot())) : null,
        host && everyone.length >= MOST ? text("aside", `${MOST} is the most that fit. When a friend comes in, a bot goes.`) : null,
        host ? choices("how you play", Object.entries(names.ways), rules.mode, (mode) => { remember("whack-way", mode); room.setRules({ mode }); }) : null,
        text("body", host ? names.about[rules.mode] : `You’re playing “${names.ways[rules.mode]}”. ${names.about[rules.mode]}`),
        ...(host ? [choices("which keys", Object.entries(names.keys), rules.keys, (keys) => room.setRules({ keys })), choices("how fast", Object.entries(names.speeds), rules.speed, (speed) => room.setRules({ speed })), choices("how long", Object.entries(names.longs), rules.long, (long) => room.setRules({ long }))] : []),
        ending(leave, start || null),
      ],
    };
  }

  table(room, { mode, told }) {
    const { run } = this, { all, me, host, boss, sum } = room, team = mode === "team", best = all[0]?.points ?? 0, first = all.filter(({ points }) => points === best);
    const again = host && button("[ again → ]", run.start, { main: true }), leave = button("[ leave ]", run.leave);
    leave.dataset.leave = "";
    return {
      title: team ? `${sum} points` : !best ? "nobody got any" : first.length > 1 ? "a draw" : first[0] === me ? "you win" : `${first[0].name} wins`, main: again || leave,
      parts: [
        text("over", team ? "that’s all of you together" : "time’s up"),
        make("ol", { className: "crowd crowd--table" }, ...all.map((player) => tinted(make("li", { className: player === me ? "is-me" : "" }, make("span", {}, player.name), player.wins && !team ? make("small", {}, wins(player.wins)) : null, make("b", {}, String(player.points))), player.colour))),
        text("body", told), host ? null : text("aside", `${boss?.name ?? "Whoever made the room"} can start another one.`),
        ending(leave, host && button("[ change it ]", run.lobby), again || null),
      ],
    };
  }

  closed(why) {
    const back = button("[ ← back ]", this.run.leave, { main: true });
    return { title: "the room is closed", main: back, parts: [text("over", "that’s it"), text("body", CLOSED[why] ?? CLOSED.lost), ending(back)] };
  }

  // Everybody in the picture, the one with the most on top. They swap places when somebody gets past somebody.
  list(box, room, mode, letters) {
    const { all, me, players } = room, shown = mode === "team" ? [{ id: 0, name: "together", points: room.sum, colour: "transparent" }, ...all] : all;
    for (const [id, line] of this.rows) if (!shown.some((one) => one.id === id)) { line.remove(); this.rows.delete(id); }
    shown.forEach((player, place) => {
      let line = this.rows.get(player.id);
      if (!line) { line = make("li", {}, make("span"), make("b"), make("i")); this.rows.set(player.id, line); box.append(line); }
      const [name, points] = line.children, now = String(player.points);
      if (name.textContent !== player.name) name.textContent = player.name;
      if (points.textContent !== now) points.textContent = now;
      line.classList.toggle("is-me", player === me);
      tinted(line, player.colour).style.setProperty("--place", place);
      line.style.setProperty("--part", mode === "race" && letters ? Math.min(1, player.typed / letters) : 0);
    });
    box.style.setProperty("--rows", shown.length);
    box.hidden = !players.size;
  }
  empty(box) { this.rows.clear(); box.replaceChildren(); box.hidden = true; }
}
