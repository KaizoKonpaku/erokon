// Bends a picture the way skin gives way under fingertips: it goes along with each of them, less and
// less further away, and what gets pushed together comes out at the sides. That's how something soft
// that keeps its volume moves, after "Regularized Kelvinlets" by de Goes and James.

// How much one fingertip's push moves a point `dx` and `dy` away from it: `same` goes the way of the
// push, `away` goes straight away from the fingertip. This runs for every point of the grid, so it
// fills in the same object every time.
const moved = { same: 0, away: 0 };
const spread = ({ size, reach }, dx, dy) => {
  const far = dx * dx + dy * dy;
  const fade = Math.max(0, 1 - far / (reach * reach));
  const near = 1 / Math.sqrt(far + size * size);
  const share = 0.5 * fade * fade * near;
  moved.away = share * near * near;
  moved.same = share + size * size * moved.away;
  return moved;
};

// Solves a few equations at once, by getting rid of one unknown after the other.
const solve = (rows) => {
  const n = rows.length;
  for (let i = 0; i < n; i += 1) {
    let best = i;
    for (let j = i + 1; j < n; j += 1) if (Math.abs(rows[j][i]) > Math.abs(rows[best][i])) best = j;
    [rows[i], rows[best]] = [rows[best], rows[i]];
    for (let j = 0; j < n; j += 1) {
      if (j === i) continue;
      const times = rows[j][i] / rows[i][i];
      for (let k = i; k <= n; k += 1) rows[j][k] -= times * rows[i][k];
    }
  }
  return rows.map((row, i) => row[n] / row[i]);
};

// Each tip has a place it took hold (`fromX`, `fromY`), where it is now (`x`, `y`), a `size`, how far
// it `reach`es and how `deep` it presses in. The skin under every tip ends up exactly where that is.
export const bendUnder = (tips, relief) => {
  // Every tip also moves the skin under the others, so they have to be worked out together.
  const rows = [];
  for (const one of tips) {
    const across = [];
    const down = [];
    for (const other of tips) {
      const dx = one.x - other.x;
      const dy = one.y - other.y;
      const { same, away } = spread(other, dx, dy);
      across.push(same + away * dx * dx, away * dx * dy);
      down.push(away * dx * dy, same + away * dy * dy);
    }
    rows.push([...across, one.x - one.fromX], [...down, one.y - one.fromY]);
  }
  const push = solve(rows);

  return {
    left: Math.min(...tips.map(({ x, reach }) => x - reach)),
    top: Math.min(...tips.map(({ y, reach }) => y - reach)),
    right: Math.max(...tips.map(({ x, reach }) => x + reach)),
    bottom: Math.max(...tips.map(({ y, reach }) => y + reach)),
    relief,
    from(x, y, spot) {
      let movedX = 0;
      let movedY = 0;
      let deep = 0;
      for (let i = 0; i < tips.length; i += 1) {
        const tip = tips[i];
        const dx = x - tip.x;
        const dy = y - tip.y;
        const { same, away } = spread(tip, dx, dy);
        const pushX = push[2 * i];
        const pushY = push[2 * i + 1];
        const out = away * (dx * pushX + dy * pushY);
        movedX += same * pushX + out * dx;
        movedY += same * pushY + out * dy;
        deep += tip.deep * Math.exp((-1.6 * (dx * dx + dy * dy)) / (tip.size * tip.size));
      }
      spot[0] = x - movedX;
      spot[1] = y - movedY;
      spot[2] = deep;
    },
  };
};
