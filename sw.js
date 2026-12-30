// Petal Planner service worker.
// Caches the static app shell for offline use and fast loads. It never caches
// cross-origin requests (GitHub API, Google), so data stays live and private.
// Bump this version whenever the app shell (HTML/CSS/JS/icons) changes so
// clients install a fresh service worker and re-cache the updated files.
const CACHE = "petal-v3";

const APP_SHELL = [
  "./",
  "index.html",
  "planner.html",
  "study.html",
  "countdowns.html",
  "css/styles.css",
  "js/config.js",
  "js/github-store.js",
  "js/gcal.js",
  "js/study.js",
  "js/common.js",
  "js/home.js",
  "js/planner.js",
  "js/countdowns-page.js",
  "js/study-page.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-512-maskable.png",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(
          // Use cache: "reload" so install always fetches a fresh shell from
          // the server instead of reusing a possibly-stale HTTP-cached copy.
          APP_SHELL.map((url) =>
            fetch(new Request(url, { cache: "reload" }))
              .then((res) => (res && res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Only handle our own origin; let API/auth calls go straight to the network.
  if (url.origin !== self.location.origin) return;

  // Stale-while-revalidate: serve cache fast, refresh in the background.
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const network = fetch(new Request(req, { cache: "no-cache" }))
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            cache.put(req, res.clone());
          }
          return res;
        })
        .catch(() => null);

      if (cached) {
        // Keep the worker alive until the background refresh finishes, so the
        // cached copy actually gets updated for the next load.
        event.waitUntil(network);
        return cached;
      }
      const res = await network;
      if (res) return res;
      // Offline and uncached: fall back to the app's home page for navigations.
      if (req.mode === "navigate") {
        const fallback = await cache.match("index.html");
        if (fallback) return fallback;
      }
      return new Response("Offline", { status: 503, statusText: "Offline" });
    })
  );
});
