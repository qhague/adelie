// Petal Planner service worker.
// Caches the static app shell for offline use and fast loads. It never caches
// cross-origin requests (GitHub API, Google), so data stays live and private.
const CACHE = "petal-v1";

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
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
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
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === "basic") {
            cache.put(req, res.clone());
          }
          return res;
        })
        .catch(() => null);

      if (cached) return cached;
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
