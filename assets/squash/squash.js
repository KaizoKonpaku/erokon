import { setUpPress } from "../press.js";

const afterButtons = [...document.querySelectorAll("[data-after]")];
let after = "back";

for (const button of afterButtons) {
  button.addEventListener("click", () => {
    after = button.dataset.after;
    for (const other of afterButtons) other.setAttribute("aria-pressed", String(other === button));
  });
}

// One press gathers the part up. Dragging takes it along, and it gets narrower the further
// it is pulled, like rubber.
const drag = ({ startX, startY, x, y, radius }, along) => {
  const far = Math.hypot(x - startX, y - startY);
  const most = 1.6 * radius;
  const pull = most * (1 - Math.exp(-far / most)) * along;
  const turn = Math.atan2(y - startY, x - startX);
  const pullX = Math.cos(turn) * pull;
  const pullY = Math.sin(turn) * pull;
  // A long pull has to reach wider, or the picture would fold over itself.
  const reach = Math.max(radius, 2.2 * Math.abs(pull));
  const stretched = Math.abs(pull) / reach / 0.46;
  return {
    x: startX + pullX,
    y: startY + pullY,
    radius: reach,
    turn,
    across: -0.6 * along * (1 - stretched),
    down: -(0.6 + 0.2 * stretched) * along,
    pullX,
    pullY,
  };
};

// Two fingers squeeze what is between them, or pull it apart.
const squeeze = ({ pinch }, along) => {
  const { startX, startY, startGap, gap, turn } = pinch;
  const pullX = (pinch.x - startX) * along;
  const pullY = (pinch.y - startY) * along;
  const tight = Math.max(-0.8, Math.min(1.1, startGap / gap - 1)) * along;
  return {
    x: startX + pullX,
    y: startY + pullY,
    radius: Math.max(0.85 * startGap, 2.2 * Math.hypot(pullX, pullY)),
    turn,
    across: -tight,
    down: 0.35 * tight,
    spill: tight > 0 ? 4.5 : 0,
    pullX,
    pullY,
  };
};

setUpPress({
  game: "squash",
  reachMs: 160,
  shape: (grip, along) => (grip.pinch ? squeeze : drag)(grip, along),
  stays: () => after === "stay",
  pinch: true,
});
