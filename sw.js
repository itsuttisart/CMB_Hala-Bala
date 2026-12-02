self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// ปล่อยผ่าน request ตามปกติ (รองรับ PWA install โดยไม่แคชทับโค้ดใหม่ และไม่ทำ API ภายนอกพัง)
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(fetch(event.request));
});

// กดที่แถบแจ้งเตือน → เปิดแอปและพาไปยังหน้าที่เกี่ยวข้อง
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const section = data.section || "";
  const targetUrl = section ? `./index.html#${section}` : "./index.html";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          await client.focus();
          if (section) client.postMessage({ type: "open-section", section });
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
