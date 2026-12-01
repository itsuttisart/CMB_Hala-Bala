self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// จำเป็นเพื่อให้เบราว์เซอร์รองรับการติดตั้งลงหน้าจอหลัก (PWA) โดยไม่แคชทับโค้ดใหม่
self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});

// กดที่แถบแจ้งเตือน → เปิดแอปและพาไปยังหน้าที่เกี่ยวข้อง
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const section = data.section || "";
  const targetUrl = section ? `./index.html#${section}` : "./index.html";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.focus();
          if (section) client.postMessage({ type: "open-section", section });
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
