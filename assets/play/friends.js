// The pages for playing with friends: getting in, who is here, and what happened when it's over.
import { cleanCode } from "../slingshot/net.js";
import { button, ending, make, recall, remember } from "../suck/panel.js";
import { cleanName, MOST } from "./room.js";

const IS_AT_HOME = /^(localhost$|127\.|\[::1\]$)/.test(location.hostname);
const WHY = {
  nobody: "Nobody is in that room right now. Ask for a new link.",
  blocked: "I found the room, but your network and theirs won’t connect. Another Wi-Fi or a phone hotspot might.",
  full: "That room is full.",
  offline: "I can’t reach the server that connects people. Check your internet, then try again.",
  busy: "The server that connects people is busy. Try again in a moment.",
  slow: "That took too long. Try again.",
};
const CLOSED = {
  gone: "Whoever made this room left, so it’s closed.",
  away: "Whoever made this room sent you away.",
  lost: "The connection to the room was lost.",
};

export const text = (name, words) => make("p", { className: `detail__${name}` }, words);
export const tinted = (element, colour) => {
  element.style.setProperty("--theirs", colour);
  return element;
};
export const wins = (count) => `${count} ${count === 1 ? "win" : "wins"}`;
const row = (...all) => make("div", { className: "buttons" }, ...all);
const input = (more) =>
  make("input", { type: "text", className: "input", autocomplete: "off", spellcheck: false, ...more });
const field = (label, inside) =>
  make("label", { className: "field" }, make("span", { className: "field__label" }, label), inside);

// `enter(code, name, says)` goes into a room, or makes one without a code. `about` says what's shared in it.
export const meetPage = ({ invited, about, enter, leave }) => {
  const message = make("p", { className: "message", role: "status" });
  const name = input({
    name: "name",
    maxLength: 14,
    value: cleanName(recall("sling-name", "")),
    placeholder: "anything you like",
  });
  const code = input({ name: "code", maxLength: 8, value: invited, placeholder: "five letters and numbers", autocapitalize: "characters" });
  const go = make(
    "button",
    { type: "submit", className: `button${invited ? " button--main" : ""}` },
    invited ? "[ jump in → ]" : "[ join ]",
  );
  const fresh = button(invited ? "[ make my own room ]" : "[ make a room → ]", () => tryIt(""), { main: !invited });

  const tryIt = async (wanted) => {
    const parts = [...form.elements, fresh];
    const had = document.activeElement;
    name.value = cleanName(name.value);
    remember("sling-name", name.value);
    message.textContent = wanted ? `Looking for room ${wanted}…` : "Making a room…";
    for (const part of parts) part.disabled = true;
    try {
      await enter(wanted, name.value, (why) => {
        message.textContent = why === "nobody" ? "Nobody’s there yet. I’ll keep looking for a bit." : WHY[why];
      });
    } catch (problem) {
      console.warn("room", problem);
      message.textContent = WHY[problem.message] ?? "That didn’t work. Try again.";
      for (const part of parts) part.disabled = false;
      if (parts.includes(had)) had.focus({ preventScroll: true });
    }
  };
  const submit = (event) => {
    event.preventDefault();
    const wanted = cleanCode(code.value);
    if (wanted) {
      tryIt(wanted);
    } else if (!code.value.trim()) {
      tryIt("");
    } else {
      message.textContent = "That’s not a room code. It’s five letters and numbers.";
      code.focus();
    }
  };
  const form = make(
    "form",
    { className: "meet", on: { submit } },
    field("my name", name),
    invited ? null : row(fresh),
    field(
      invited ? "the room you’re invited to" : "or a code from a friend",
      make("span", { className: "joined" }, code, go),
    ),
    message,
  );
  return {
    title: "friends",
    over: invited ? "somebody wants to play" : "everybody on their own screen",
    main: invited ? go : fresh,
    parts: [
      text(
        "body",
        invited
          ? `Pick a name and jump in. ${about}`
          : `Make a room and send your friends the link. ${about} It works on whatever they have: a computer, a phone or a tablet.`,
      ),
      form,
      text(
        "aside",
        "Screens in a room connect straight to each other, so people in it can find out each other’s internet address. Only play with people you know.",
      ),
      ending(button("[ ← back ]", leave), invited ? fresh : null),
    ],
  };
};

const linkTo = (room) => `${location.origin}${location.pathname}${room.nearby ? "?nearby" : ""}#${room.code}`;

// `fields` are the things only whoever made the room can pick, and `about` says what it is.
export const lobbyPage = ({ room, fields, about, start, leave }) => {
  const { host, me, boss, everyone } = room;
  const link = linkTo(room);
  const isAlone = everyone.length < 2;
  const where = text(
    "aside",
    IS_AT_HOME
      ? "This is the copy on my own computer, so a link to it only works here."
      : "Anyone with the link drops right in, also in the middle of a game.",
  );
  const copy = button(
    "[ copy the link ]",
    async () => {
      try {
        await navigator.clipboard.writeText(link);
        copy.textContent = "[ copied ]";
      } catch {
        where.textContent = link;
      }
    },
    { main: host && isAlone },
  );
  const send = navigator.share && button("[ send it ]", () => navigator.share({ title: room.game, url: link }).catch(() => {}));
  const go = host && button("[ start → ]", start, { main: !isAlone });
  const out = button("[ leave ]", leave);

  const line = (player) => {
    const what = player === me ? ", that’s me" : player.bot ? ", a bot" : "";
    return tinted(
      make(
        "li",
        {},
        make("span", {}, player.name + what),
        player.wins ? make("b", {}, wins(player.wins)) : null,
        host && player !== me
          ? button("send away", () => room.sendAway(player.id), { title: `send ${player.name} away` })
          : null,
      ),
      player.colour,
    );
  };
  return {
    title: `room ${room.code}`,
    over: host ? "send the link, then start" : `${boss?.name ?? "somebody"} starts it`,
    main: go && !isAlone ? go : host ? copy : out,
    parts: [
      row(copy, send),
      where,
      make("ul", { className: "crowd", ariaLabel: "who’s here" }, ...everyone.map(line)),
      host && row(button("[ add a bot ]", () => room.addBot())),
      host && everyone.length >= MOST
        ? text("aside", `${MOST} is the most that fit. When a friend comes in, a bot goes.`)
        : null,
      ...fields,
      text("body", about),
      ending(out, go || null),
    ],
  };
};

export const closedPage = ({ why, leave }) => {
  const back = button("[ ← back ]", leave, { main: true });
  return { title: "the room is closed", over: "that’s it", main: back, parts: [text("body", CLOSED[why] ?? CLOSED.lost), ending(back)] };
};
