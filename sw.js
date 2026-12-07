var CACHE = "forthref-shell-v6";
var SHELL = [
  "./",
  "./index.html",
  "./css/app.css",
  "./js/app.js",
  "./data/reference.json",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }));
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) {
      return caches.delete(key);
    }));
  }));
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.method !== "GET") return;
  if (/\/sw\.js$/.test(url.pathname)) return;
  var networkFirst = event.request.mode === "navigate";
  event.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(event.request).then(function (cached) {
      var fresh = fetch(event.request).then(function (response) {
        if (response && response.ok) cache.put(event.request, response.clone());
        return response;
      }).catch(function () { return cached; });
      if (networkFirst) return fresh.then(function (response) { return response || cached; });
      return cached || fresh;
    });
  }));
});
