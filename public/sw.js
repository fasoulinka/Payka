// Oioi service worker: only job is to catch a receipt photo shared into the app from the phone's share sheet.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === "POST" && url.pathname === "/share-target") {
    event.respondWith(
      (async () => {
        try {
          const form = await event.request.formData();
          const file = form.get("receipt");
          if (file && typeof file !== "string") {
            const cache = await caches.open("oioi-share");
            await cache.put("/shared-receipt", new Response(file, { headers: { "Content-Type": file.type || "image/jpeg" } }));
          }
        } catch (e) {
          /* fall through to the app */
        }
        return Response.redirect("/?shared=1", 303);
      })()
    );
  }
});
