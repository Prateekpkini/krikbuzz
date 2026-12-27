const version = "krikbuzz-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      const page = await fetch("/");
      const assets = [
        ...(await page.clone().text()).matchAll(
          /(?:src|href)="(\/assets\/[^"]+)"/g,
        ),
      ].map((x) => x[1]);
      await cache.addAll([
        ...assets,
        "/stadium.webp",
        "/au.svg",
        "/in.svg",
        "/icon.svg", "/icon-192.png", "/icon-512.png",
        "/manifest.webmanifest",
      ]);
      await cache.put("/", page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/") ||
    e.request.method !== "GET"
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(version);
      try {
        const r = await fetch(e.request);
        if (r.ok) await cache.put(e.request, r.clone());
        return r;
      } catch {
        return (await cache.match(e.request)) || Response.error();
      }
    })(),
  );
});
self.addEventListener("push", (e) => {
  const { seq, text } = e.data.json();
  e.waitUntil(
    self.registration.showNotification("Wicket! · Krikbuzz Live", {
      body: text,
      tag: "wicket-" + seq,
      icon: "/icon.svg", "/icon-192.png", "/icon-512.png",
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/"));
});

