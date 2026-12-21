const prefix = "chakraece-pocket-";
const version = prefix + "1.3.0";
const resources = [
  "./",
  "./studio.js",
  "./vlsi.html",
  "./vlsi.js",
  "./signals.html",
  "./signals.js",
  "./manifest.webmanifest",
  "./icon192.png",
  "./icon512.png",
];
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        resources.map(
          (path) =>
            new Request(new URL(path, self.registration.scope), {
              cache: "reload",
            }),
        ),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== version) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const root = self.registration.scope;
  if (!url.href.startsWith(root)) return;
  const path = url.pathname.slice(new URL(root).pathname.length);
  const key = path === "index.html" ? "./" : "./" + path;
  if (!resources.includes(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(version);
      try {
        const response = await fetch(req);
        if (response.ok) await cache.put(key, response.clone());
        if (response.status < 500) return response;
      } catch {}
      return (await cache.match(key)) || Response.error();
    })(),
  );
});
