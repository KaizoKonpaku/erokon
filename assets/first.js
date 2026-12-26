// Runs before anything is drawn, so it stays small. It decides how one page turns into the next.
// Between home and a game the name and the logo glide to their new place. Between two games the
// six bars of the logo go across. Browsers that can't do this simply open the page.
(() => {
  const GAMES = ["suss", "bulge", "slap", "squash", "suck", "slingshot", "whack"];
  const PER_PAGE = 4;
  const BARS = 6;
  // How long the bars take to cover the old game, and then to open onto the new one.
  const COVER_MS = 300;
  const OPEN_MS = 360;
  // How much later each bar goes than the one before it, as part of its own time.
  const LATER = 0.22;
  const STEPS = 18;

  const root = document.documentElement;
  const gameAt = (url) => {
    const path = new URL(url, location.href).pathname.replace(/\.html$/, "");
    return GAMES.find((game) => path.endsWith(`/${game}`)) ?? "";
  };
  const here = gameAt(location.href);
  const isHome = () => Boolean(document.querySelector(".home"));

  const keep = (key, value) => {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // Without it everything still works, it just starts from the first page again.
    }
  };
  const kept = (key) => {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  };

  // The background goes on where it was on the page before.
  root.style.setProperty("--since", `${-(Date.now() % 18000)}ms`);
  const [pushX, pushY] = (kept("push") ?? "0 0").split(" ").map(Number);
  root.style.setProperty("--push", `${pushX || 0}px ${pushY || 0}px`);

  // The shortest way round, since the next one after the last is the first.
  const wayTo = (from, to) => {
    if (!from || !to) return to ? "in" : "out";
    const ahead = (GAMES.indexOf(to) - GAMES.indexOf(from) + GAMES.length) % GAMES.length;
    return ahead <= GAMES.length / 2 ? "on" : "back";
  };

  // On the home page it's the game you go to, or come from, that glides.
  const nameCell = (game) => {
    for (const cell of document.querySelectorAll(".cell[data-game]")) {
      const link = cell.querySelector(".cell__title a");
      const isIt = link.getAttribute("href") === game;
      link.style.viewTransitionName = isIt ? "title" : "";
      cell.querySelector(".detail").style.viewTransitionName = isIt ? "about" : "";
    }
  };
  const showPage = () => {
    const page = Number(kept("page")) || 0;
    document.querySelectorAll(".cell").forEach((cell, i) => {
      cell.hidden = Math.floor(i / PER_PAGE) !== page;
    });
  };

  const ease = (time) => {
    const t = Math.min(1, Math.max(0, time));
    return t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
  };
  // Six bars next to each other, each as high as its part. They stand on the floor or hang from the top.
  const comb = (parts, hanging) => {
    const floor = hanging ? 0 : 100;
    const points = parts.flatMap((part, i) => {
      const left = (100 * i) / BARS;
      const right = (100 * (i + 1)) / BARS;
      const end = hanging ? 100 * part : 100 - 100 * part;
      return [[left, floor], [left, end], [right, end], [right, floor]];
    });
    return `polygon(${points.map(([x, y]) => `${x.toFixed(3)}% ${y.toFixed(2)}%`).join(", ")})`;
  };
  // Going on, the bars rise from the left. Going back, they fall from the right.
  const sweep = (way) => {
    const rising = way === "on";
    const cover = [];
    const open = [];
    for (let i = 0; i <= STEPS; i += 1) {
      const time = (i / STEPS) * (1 + LATER * (BARS - 1));
      const parts = Array.from({ length: BARS }, (_, bar) => ease(time - LATER * (rising ? bar : BARS - 1 - bar)));
      cover.push(comb(parts.map((part) => 1 - part), rising));
      open.push(comb(parts, !rising));
    }
    root.animate({ clipPath: cover }, { duration: COVER_MS, fill: "both", pseudoElement: "::view-transition-old(stage)" });
    root.animate(
      { clipPath: open },
      { duration: OPEN_MS, delay: COVER_MS, fill: "both", pseudoElement: "::view-transition-new(stage)" },
    );
  };

  addEventListener("pageswap", (event) => {
    const to = event.activation?.entry?.url;
    if (!event.viewTransition || !to) return;
    root.dataset.turn = wayTo(here, gameAt(to));
    if (isHome()) nameCell(gameAt(to));
  });

  addEventListener("pagereveal", (event) => {
    if (isHome()) showPage();
    const turn = event.viewTransition;
    if (!turn) return;
    const from = gameAt(window.navigation?.activation?.from?.url ?? kept("left") ?? "/");
    const way = wayTo(from, here);
    root.dataset.turn = way;
    if (isHome()) nameCell(from);
    if (from && here) turn.ready.then(() => sweep(way)).catch(() => {});
  });

  addEventListener("pagehide", () => {
    keep("left", location.pathname);
    // Home opens on the page with this game on it.
    if (here) keep("page", Math.floor(GAMES.indexOf(here) / PER_PAGE));
  });

  // Big games only start once the page is in place, so nothing stutters on the way there.
  window.inPlace = new Promise((done) => {
    if ("onpagereveal" in window) {
      addEventListener("pagereveal", ({ viewTransition }) => Promise.resolve(viewTransition?.finished).then(done, done), { once: true });
      // A page that opens in the background isn't revealed until someone looks at it. One that is
      // only being prepared has to wait.
      const soon = () => setTimeout(done, 1500);
      if (document.prerendering) document.addEventListener("prerenderingchange", soon, { once: true });
      else soon();
    } else {
      done();
    }
  });
})();
