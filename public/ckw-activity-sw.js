/* CKW Activity PWA v1 — privacy-first, network-only; never cache authenticated pages or APIs. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname !== "/ckw-activity" && !url.pathname.startsWith("/ckw-activity/")) return;
  event.respondWith(
    fetch(request).catch(() => new Response(
      "<!doctype html><html lang=th><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>CKW Activity</title><main style='font-family:system-ui,sans-serif;max-width:28rem;margin:20vh auto;padding:2rem;text-align:center'><h1 style='color:#9f0713'>CKW Activity</h1><p>ขณะนี้ไม่ได้เชื่อมต่ออินเทอร์เน็ต</p><p>กรุณาเชื่อมต่อเครือข่ายแล้วเปิดแอปอีกครั้ง เพื่อเช็กชื่อและบันทึกข้อมูลอย่างถูกต้อง</p><button onclick='location.reload()' style='background:#9f0713;border:0;color:white;padding:1rem;border-radius:12px'>ลองใหม่</button></main></html>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
    ))
  );
});
