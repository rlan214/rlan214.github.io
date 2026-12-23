/* Shred Coach service worker: lets the Home Screen app open and log with no internet.
   - App pages and same-origin files: network first (updates arrive when online), cache fallback.
   - Cross-origin scripts, styles, fonts (Firebase SDK on gstatic, Google Fonts, CDNs): stale-while-revalidate.
   - Never cached: Firestore / Firebase auth API traffic (*.googleapis.com except Google Fonts) and anything that isn't GET. */
// Version comes from the registration URL (sw.js?v=APP_VER in index.html): a new app version = a new cache.
const VERSION = new URL(location.href).searchParams.get("v") || "0";
const CACHE = "shred-coach-v" + VERSION;
const PRECACHE = ["./", "./index.html", "./apple-touch-icon.png", "./icon-512.png"];
const NAV_TIMEOUT = 5000;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("shred-coach-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function neverCache(url) {
  const h = url.hostname;
  if (h === "fonts.googleapis.com") return false;
  return /(^|\.)googleapis\.com$/.test(h) || /firebaseio\.com$/.test(h) || h === "firebaseinstallations.googleapis.com";
}
function isAsset(req, url) {
  return ["script", "style", "font"].includes(req.destination) ||
    /^(fonts\.gstatic\.com|www\.gstatic\.com|fonts\.googleapis\.com)$/.test(url.hostname) ||
    /\.(m?js|css|woff2?|ttf|otf)(\?|$)/.test(url.pathname);
}
const inScope = url => url.origin === location.origin && url.pathname.startsWith(new URL(self.registration.scope).pathname);

async function networkFirst(req, isNav) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res && res.ok && !res.redirected) cache.put(req, res.clone());
    return res;
  });
  try {
    return await (isNav ? Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), NAV_TIMEOUT))]) : net);
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: isNav }) ||
      (isNav && (await cache.match("./") || await cache.match("./index.html")));
    if (hit) return hit;
    return net; // nothing cached: surface the real network result/error
  }
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => {
    if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (hit) { event.waitUntil(net); return hit; }
  return (await net) || Response.error();
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!/^https?:$/.test(url.protocol)) return;
  if (neverCache(url)) return;
  if (url.origin === location.origin) {
    if (!inScope(url)) return;
    e.respondWith(networkFirst(req, req.mode === "navigate"));
    return;
  }
  if (isAsset(req, url)) e.respondWith(staleWhileRevalidate(req, e));
});

/* The page sends the URLs it already loaded (first visit happens before this worker controls it). */
self.addEventListener("message", e => {
  const d = e.data || {};
  if (d.type !== "cache" || !Array.isArray(d.urls)) return;
  e.waitUntil(caches.open(CACHE).then(cache => Promise.all(d.urls.map(async u => {
    try {
      const url = new URL(u);
      if (neverCache(url)) return;
      const same = url.origin === location.origin;
      if (same ? !inScope(url) : !isAsset({ destination: "" }, url)) return;
      if (await cache.match(u)) return;
      const res = await fetch(u, same ? {} : { mode: "cors", credentials: "omit" });
      if (res.ok) await cache.put(u, res);
    } catch (err) {}
  }))));
});
