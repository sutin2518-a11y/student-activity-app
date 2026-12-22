/* SA51: static assets only. Never store pages, RSC payloads, API responses or student records. */
const assets="ckw-activity-static-sa51-v1";
const icon=/^\/ckw-activity\/(icon-192|icon-512|maskable-512|apple-touch-icon)\.png$/;
async function asset(request,event){
  let cache,hit;
  try{cache=await caches.open(assets);hit=await cache.match(request);}catch{/* storage disabled */}
  if(hit)return hit;
  const response=await fetch(request);
  const policy=response.headers.get("cache-control")||"";
  const type=response.headers.get("content-type")||"";
  const isIcon=icon.test(new URL(request.url).pathname);
  if(cache&&response.status===200&&response.type==="basic"&&!response.redirected&&
    !/no-store|private|no-cache/i.test(policy)&&
    (isIcon?/^image\/png/i.test(type):/immutable/i.test(policy)&&/^(text\/css|text\/javascript|application\/javascript|font\/woff2)/i.test(type))){
    const copy=response.clone();
    event.waitUntil((async()=>{
      await cache.put(request,copy);
      const keys=await cache.keys();
      await Promise.all(keys.slice(0,Math.max(0,keys.length-96)).map(k=>cache.delete(k)));
    })().catch(()=>{}));
  }
  return response;
}
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  try{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k.startsWith("ckw-activity-static-")&&k!==assets).map(k=>caches.delete(k)));
  }catch{/* no cache storage */}
  await self.clients.claim();
})()));
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if(request.mode!=="navigate"){
    if(!url.search&&!request.headers.has("authorization")&&!request.headers.has("range")&&
      (icon.test(url.pathname)||(/^\/_next\/static\/.+\.(js|css|woff2)$/.test(url.pathname)&&
        ["script","style","font"].includes(request.destination)))){
      event.respondWith(asset(request,event));
    }
    return;
  }
  if (url.pathname !== "/ckw-activity" && !url.pathname.startsWith("/ckw-activity/")) return;
  event.respondWith(
    fetch(request).catch(() => new Response(
      "<!doctype html><html lang=th><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>CKW Activity</title><main style='font-family:system-ui,sans-serif;max-width:28rem;margin:20vh auto;padding:2rem;text-align:center'><h1 style='color:#9f0713'>CKW Activity</h1><p>ขณะนี้ไม่ได้เชื่อมต่ออินเทอร์เน็ต</p><p>กรุณาเชื่อมต่อเครือข่ายแล้วเปิดแอปอีกครั้ง เพื่อเช็กชื่อและบันทึกข้อมูลอย่างถูกต้อง</p><button onclick='location.reload()' style='background:#9f0713;border:0;color:white;padding:1rem;border-radius:12px'>ลองใหม่</button></main></html>",
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
    ))
  );
});
