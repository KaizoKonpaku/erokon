// Keeps a copy of everything the site has loaded. The internet always goes first, so the copy is
// only used when there is no answer or a very slow one. A file that's here already is only asked
// about, and if it's still the same it isn't loaded again.
const COPY = "erokon";
const PATIENCE_MS = 3000;
const FILES = [
  "./", "suss", "bulge", "slap", "squash", "suck", "slingshot", "whack", "icon.svg", "erokon.webmanifest",
  "assets/site.css", "assets/board.css", "assets/play/play.css", "assets/suss/suss.css", "assets/bulge/bulge.css",
  "assets/slap/slap.css", "assets/squash/squash.css",
  "assets/suck/suck.css", "assets/slingshot/slingshot.css", "assets/whack/whack.css",
  "assets/first.js", "assets/site.js", "assets/home.js", "assets/controls.js", "assets/loading.js",
  "assets/pictures.js", "assets/paper.js",
  "assets/board.js", "assets/press.js", "assets/warp.js",
  "assets/play/play.js", "assets/play/room.js", "assets/play/friends.js", "assets/play/hands.js", "assets/play/way.js",
  "assets/play/table.js", "assets/play/sounds.js", "assets/play/glove.js",
  "assets/suck/noise.js", "assets/suck/panel.js", "assets/whack/music.js", "assets/whack/sounds.js",
  "assets/slingshot/net.js",
  "assets/bulge/bulge.js", "assets/bulge/football.js", "assets/bulge/pitch.js", "assets/bulge/hills.js", "assets/bulge/ball.js",
  "assets/bulge/pop.js", "assets/squash/squash.js", "assets/squash/skin.js", "assets/squash/jar.js", "assets/squash/heap.js",
  "assets/slap/slap.js", "assets/slap/clap.js", "assets/slap/jelly.js", "assets/slap/pile.js", "assets/slap/flies.js",
  "assets/suss/suss.js", "assets/suss/odd.js", "assets/suss/boards.js", "assets/suss/game.json",
];

addEventListener("install", (event) => {
  skipWaiting();
  event.waitUntil(
    caches.open(COPY).then((copy) =>
      Promise.allSettled(FILES.map((file) => copy.add(new Request(file, { cache: "no-cache" })))),
    ),
  );
});

addEventListener("activate", (event) => event.waitUntil(clients.claim()));

// The newest version of a file, which can turn out to be the copy.
const newest = async (request, kept) => {
  if (request.mode === "navigate") return fetch(request.url, { cache: "no-cache", redirect: "manual" });
  const tag = kept?.headers.get("etag");
  if (!tag) return fetch(request, { cache: "no-cache" });
  const response = await fetch(request.url, { headers: { "If-None-Match": tag }, signal: request.signal });
  return response.status === 304 ? kept : response;
};

addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(registration.scope)) return;
  if (request.headers.has("range")) return;

  let kept;
  const loading = caches.match(request).then((found) => newest(request, (kept = found)));
  const saving = loading.then(async (response) => {
    if (response.status !== 200 || response === kept) return;
    const copy = response.clone();
    await (await caches.open(COPY)).put(request, copy);
  });
  event.waitUntil(saving.catch(() => {}));

  event.respondWith(
    (async () => {
      const slow = new Promise((done) => setTimeout(done, PATIENCE_MS));
      const working = loading.then((response) => (response.status < 500 ? response : null), () => null);
      const answer = await Promise.race([working, slow]);
      if (answer) return answer;
      return kept ?? (await caches.match(request, { ignoreSearch: true })) ?? loading;
    })(),
  );
});
