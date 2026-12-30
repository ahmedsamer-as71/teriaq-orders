/* ترياق العود · الأوردرات والشحن — بيخلي البرنامج يفتح من غير نت */
const CACHE = "tq-orders-v1";
const SHELL = ["./", "./index.html", "./app.js", "./manifest.webmanifest", "./logo.jpg", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;              /* السحابة بتروح للنت مباشرة */
  if (e.request.method !== "GET") return;
  /* الشبكة الأول: أي تحديث للبرنامج بيوصل على طول، ولو مفيش نت بيرجع للنسخة المحفوظة */
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match("./index.html")))
  );
});
