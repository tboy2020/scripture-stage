/* Scripture Stage — service worker.
   Makes the app installable and fully offline. The whole app is one big index.html
   (scripture + songs bundled), so we pre-cache the core and serve it cache-first with a
   background refresh (stale-while-revalidate). Bump CACHE on every deploy to roll updates. */
const CACHE = "scripture-stage-v0_2_0";
const CORE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // addAll fails the whole install if any file 404s; add individually so one miss can't break install
      Promise.all(CORE.map((u) => c.add(u).catch(() => null)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  if (url.origin !== location.origin) return; // let cross-origin (CDNs, etc.) pass through

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const fromNet = fetch(req).then((res) => {
      if (res && res.ok && (res.type === "basic" || res.type === "default")) {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    }).catch(() => null);
    // serve cache instantly if present; otherwise wait for the network; final fallback = the app shell
    return cached || (await fromNet) || (await cache.match("./index.html", { ignoreSearch: true }));
  })());
});
