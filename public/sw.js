// Karios push service worker — push notifications only, no fetch caching.
self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_e) {
    payload = { title: "Karios", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "Karios";
  const options = {
    body: payload.body || "",
    icon: "/icon-512.png",
    badge: "/icon-512.png",
    tag: payload.tag || "karios",
    data: { url: payload.url || "/me" },
    vibrate: [200, 100, 200],
    requireInteraction: payload.requireInteraction === true,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/me";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of all) {
        try {
          await c.focus();
          if ("navigate" in c) await c.navigate(url);
          return;
        } catch (_) {}
      }
      await self.clients.openWindow(url);
    })(),
  );
});
