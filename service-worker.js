const CACHE_NAME = "wallet-cache-v1";
const URLS_TO_CACHE = [
  "./",
  "./index.html",
  "./wallet.html",
  "./send.html",
  "./receive.html",
  "./history.html",
  "./assets/logo.png"
];

// İlk yüklemede cache yap
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(URLS_TO_CACHE))
  );
});

// Sayfa isteklerinde cache kullan
self.addEventListener("fetch", (event) => {
  event.respondWith(
    caches.match(event.request).then((response) => {
      return response || fetch(event.request);
    })
  );
});