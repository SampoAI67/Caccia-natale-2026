// Cache: app sempre disponibile anche con poca rete; tessere mappa salvate quando viste.
const APP = "caccia-app-v3"; const LEAF = ["https://unpkg.com/leaflet@1.9.4/dist/leaflet.js", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"], TILES = "caccia-tiles-v2";
const SHELL = ["./", "index.html", "style.css", "app.js", "data.js", "icon.svg", "manifest.json"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL).then(() => c.addAll(LEAF.map((u) => new Request(u, { mode: "cors" })))).catch(() => {}))); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.hostname === "tile.openstreetmap.org" || u.hostname === "unpkg.com") {
    e.respondWith(caches.open(TILES).then(async (c) => {
      const hit = await caches.match(e.request); if (hit) return hit;
      const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r;
    }));
  } else if (u.origin === location.origin) {
    // prima la rete (per gli aggiornamenti), poi la cache
    e.respondWith(fetch(e.request).then((r) => { const cl = r.clone(); caches.open(APP).then((c) => c.put(e.request, cl)); return r; })
      .catch(() => caches.match(e.request)));
  }
});
