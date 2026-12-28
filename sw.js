// The app opens from the copy saved on the phone (no waiting for the network), and a new version is fetched in the background.
// Each version has its own complete cache: all files are downloaded first, then the new version takes over in one step,
// so the page never runs a mix of old and new files. The page reloads itself once when that happens (see init.js).
// Cross-origin requests (the Apps Script sync) are never touched.
var CACHE = "pocketledger-shell-v31";
var SHELL = ["./", "index.html", "js/i18n-en.js", "js/core.js", "js/records.js", "js/lock.js", "js/money.js", "js/counters.js", "js/workout.js", "js/body.js", "js/sleep.js", "js/progress.js", "js/quick.js", "js/receipt.js", "js/today.js", "js/timecard.js", "js/keypad.js", "js/island.js", "js/init.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/apple-touch-icon.png"];
// while developing on this computer the files change all the time: always take them from the server
var DEV = self.location.hostname === "localhost";
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return fetch(new Request(u, { cache: "reload" })).then(function (res) {
        if (!res.ok) throw new Error(u + " " + res.status);
        return c.put(u, res);
      });
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (DEV) {
    e.respondWith(fetch(r).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(r, copy); });
      return res;
    }).catch(function () { return caches.match(r).then(function (m) { return m || caches.match("index.html"); }); }));
    return;
  }
  var nav = r.mode === "navigate";
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(r, { ignoreSearch: nav }).then(function (m) {
      if (m) return m;
      return fetch(r).then(function (res) {
        if (res.ok) c.put(r, res.clone());
        return res;
      }).catch(function () { return nav ? c.match("index.html") : Response.error(); });
    });
  }));
});
