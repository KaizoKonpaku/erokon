import { setUpPress } from "../press.js";

setUpPress({
  game: "bulge",
  shape: ({ x, y, radius }, along) => {
    const swell = Math.min(0.92, 0.8 * along);
    return { x, y, radius, across: swell, down: swell };
  },
});
