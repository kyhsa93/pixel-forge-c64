const scope = self.registration.scope;
const allowed = new Set(files.map((f) => new URL(f, scope).href));
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(
          files.map((f) => new Request(new URL(f, scope), { cache: "reload" })),
        ),
      ),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("forge-c64-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !u.href.startsWith(scope)) return;
  u.search = "";
  if (u.pathname.endsWith("/")) u.pathname += "index.html";
  if (allowed.has(u.href))
    e.respondWith(
      caches
        .open(version)
        .then((c) => c.match(u.href))
        .then((r) => r || fetch(e.request)),
    );
});
