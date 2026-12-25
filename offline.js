// Keeps a copy of everything the site has loaded. The internet always goes
// first, so the copy is only used when there is no answer or a very slow one.
const COPY = "erokon";
const PATIENCE_MS = 3000;
const FILES = [
  "./", "suss", "bulge", "slap", "squash", "suck", "slingshot", "whack", "icon.svg",
  "assets/site.css", "assets/board.css", "assets/suss/suss.css", "assets/slap/slap.css",
  "assets/suck/suck.css", "assets/slingshot/slingshot.css", "assets/whack/whack.css",
  "assets/site.js", "assets/home.js", "assets/controls.js", "assets/pictures.js",
  "assets/board.js", "assets/press.js", "assets/warp.js",
  "assets/bulge/bulge.js", "assets/squash/squash.js",
  "assets/slap/slap.js", "assets/slap/clap.js", "assets/slap/jelly.js",
  "assets/suss/suss.js", "assets/suss/game.json",
];

addEventListener("install", (event) => {
  skipWaiting();
  event.waitUntil(
    caches.open(COPY).then((copy) => Promise.allSettled(FILES.map((file) => copy.add(file)))),
  );
});

addEventListener("activate", (event) => event.waitUntil(clients.claim()));

addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(registration.scope)) return;
  if (request.headers.has("range")) return;

  const loading = fetch(request);
  event.waitUntil(
    loading
      .then(async (response) => {
        if (response.status !== 200) return;
        const kept = response.clone();
        await (await caches.open(COPY)).put(request, kept);
      })
      .catch(() => {}),
  );

  event.respondWith(
    (async () => {
      const slow = new Promise((done) => setTimeout(done, PATIENCE_MS));
      const working = loading.then((response) => (response.status < 500 ? response : null), () => null);
      const answer = await Promise.race([working, slow]);
      return answer ?? (await caches.match(request, { ignoreSearch: true })) ?? loading;
    })(),
  );
});
