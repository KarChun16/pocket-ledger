// Network-first for the app shell so updates arrive; cache is only the offline fallback.
// Cross-origin requests (the Apps Script sync) are never touched.
var CACHE = "pocketledger-shell-v21";
var SHELL = ["./", "index.html", "js/i18n-en.js", "js/core.js", "js/records.js", "js/lock.js", "js/money.js", "js/counters.js", "js/workout.js", "js/body.js", "js/sleep.js", "js/progress.js", "js/quick.js", "js/timecard.js", "js/keypad.js", "js/init.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(r, copy); });
    return res;
  }).catch(function () { return caches.match(r).then(function (m) { return m || caches.match("index.html"); }); }));
});
