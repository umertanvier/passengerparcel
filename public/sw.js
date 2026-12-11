/*
 * PassengerParcel service worker: keeps Travel Help pages available offline
 * (PLAN.md §7, idea 6), so emergency numbers still open without signal.
 *
 * It only touches Travel Help pages (/help and below) and the static files
 * they need. Everything else goes straight to the network as usual.
 * - Help pages: network first; the latest copy is saved, and served when offline.
 * - /_next/static files: cache first (their names change whenever they change).
 */
const VERSION = "v2";
const PAGES = `help-pages-${VERSION}`;
const ASSETS = `help-assets-${VERSION}`;
const MAX_PAGES = 60;
// Registered as /sw.js?dev=1 by `next dev`, where static file names can be reused
// for changed code: only pages are saved there.
const DEV = new URL(self.location.href).searchParams.has("dev");

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS]);
      for (const key of await caches.keys()) {
        if (key.startsWith("help-") && !keep.has(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

function isHelpPage(url) {
  return url.pathname === "/help" || url.pathname.startsWith("/help/");
}

async function trim(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_PAGES))) await cache.delete(key);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate" && isHelpPage(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(PAGES);
        const key = url.origin + url.pathname; // ignore query strings and #anchors
        try {
          const res = await fetch(req);
          if (res.ok && !res.redirected && res.type === "basic") {
            await cache.put(key, res.clone());
            event.waitUntil(trim(cache));
          }
          return res;
        } catch (err) {
          const cached = (await cache.match(key)) || (await cache.match(url.origin + "/help"));
          if (cached) return cached;
          throw err;
        }
      })(),
    );
    return;
  }

  if (!DEV && url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const cached = await cache.match(req);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) await cache.put(req, res.clone());
        return res;
      })(),
    );
  }
});

/*
 * A help page asks to be saved (its first load happens before this worker is
 * in control), then gets the list of saved pages to show "available offline".
 */
self.addEventListener("message", (event) => {
  if (event.data?.type !== "save-page") return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES);
      const url = new URL(String(event.data.path), self.location.origin);
      if (isHelpPage(url)) {
        const key = url.origin + url.pathname;
        if (!(await cache.match(key))) {
          try {
            const res = await fetch(key, {
              headers: { accept: "text/html" },
              credentials: "same-origin",
            });
            if (res.ok && !res.redirected) await cache.put(key, res);
          } catch {
            // Offline: nothing to save right now.
          }
        }
      }
      const paths = (await cache.keys()).map((r) => new URL(r.url).pathname);
      event.source?.postMessage({ type: "saved-pages", paths });
    })(),
  );
});
