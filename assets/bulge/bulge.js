import { bots, level, people, setUpPlay } from "../play/play.js";
import { setUpPress } from "../press.js";

const board = setUpPress({
  game: "bulge",
  shape: ({ x, y, radius }, along) => {
    const swell = Math.min(0.92, 0.8 * along);
    return {
      left: x - radius,
      top: y - radius,
      right: x + radius,
      bottom: y + radius,
      // The middle shows what is closer to the middle, so it looks bigger.
      from(atX, atY, spot) {
        const dx = atX - x;
        const dy = atY - y;
        const inside = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
        const kept = 1 - swell * inside * inside;
        spot[0] = x + dx * kept;
        spot[1] = y + dy * kept;
      },
    };
  },
});

// Where my own goal is, on wide screens and on tall ones.
const home = () => (innerHeight > innerWidth ? "at the bottom" : "on the left");

setUpPlay({
  game: "bulge",
  ways: {
    football: {
      label: "paper football",
      about: "The pitch is a sheet of paper. Push it up right behind the ball and the ball rolls off. A rested hand kicks harder.",
      share: "Everybody pushes up the same sheet of paper, and the ball goes wherever that sends it. Two teams, and the bots fill up the rest.",
      hint: (count, { usesTouch }) =>
        count < 2
          ? `Press right behind the ball. My goal is ${home()}.`
          : usesTouch
            ? "Everybody presses on their own half."
            : "WASD and space on one side, arrows and enter on the other.",
      fields: [
        people(2),
        { key: "teams", label: "teams", options: { 1: "1 v 1", 2: "2 v 2", 3: "3 v 3", 4: "4 v 4" }, first: "1", isHome: true },
        level,
        { key: "goals", label: "first to", options: { 3: "3", 5: "5", 10: "10" }, first: "5" },
        { key: "extras", label: "surprises", options: { on: "on", off: "off" }, first: "on" },
      ],
      bots: ({ here, teams }) => 2 * Number(teams) - Number(here),
      cast: 4,
      song: "bouncy",
      load: () => import("./football.js"),
    },
    pop: {
      label: "don’t pop it",
      about: "The paper swells, and it’s worth more every second. Press to take what it’s worth. Whoever’s still in when it pops gets nothing.",
      share: "Everybody holds on to the same bit of paper. Get out in time, but not before the others.",
      hint: (count, { usesTouch }) =>
        count > 1 && usesTouch ? "Tap your own corner to get out." : count > 1 ? "Everybody has a key. It’s next to your name." : usesTouch ? "Tap anywhere to take it." : "Click, or press any key, to take it.",
      fields: [people(4), bots([0, 1, 2, 3, 5], 3), level, { key: "rounds", label: "rounds", options: { 5: "5", 7: "7", 10: "10" }, first: "7" }],
      cast: 5,
      song: "sneaky",
      load: () => import("./pop.js"),
    },
  },
  toy: Object.assign(board, {
    name: "picture",
    about: "Pick a picture. Press and hold on any part of it, and that part swells up. Drag to move it around before you let go. Your picture never leaves this device.",
  }),
});
