/* ============================================================================
 * Pocket Drummer — Offline-First Service Worker (v29.0)
 * ============================================================================
 * Strategy:
 *   - App shell (HTML/CSS/JS/icons/manifest): network-first for HTML navigations
 *     so new deployments arrive immediately online; cache-first for versioned
 *     assets (?v=29.0) with offline fallback.
 *   - Heavy immutable assets (./models/, ./vendor/, ./samples/): cache-first in
 *     a persistent `pd-assets-v1` bucket so the ~30 MB ONNX/WASM runtime and
 *     354 KB VCSL CC0 drum transients never re-download after GitHub Pages'
 *     10-minute default HTTP max-age expires.
 *   - Strictly same-origin GET only; zero external requests.
 * ============================================================================ */
"use strict";

var SHELL_CACHE = "pd-shell-v29.0";
var ASSET_CACHE = "pd-assets-v1";
var KEEP_CACHES = [SHELL_CACHE, ASSET_CACHE];
var VER = "29.0";

var SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./styles.css?v=" + VER,
  "./grooves.js?v=" + VER,
  "./i18n.js?v=" + VER,
  "./storage-share.js?v=" + VER,
  "./analyzer-dsp.js?v=" + VER,
  "./analyzer-style.js?v=" + VER,
  "./analyzer-viterbi.js?v=" + VER,
  "./neural-beatthis.js?v=" + VER,
  "./neural-beatnet.js?v=" + VER,
  "./audio-analyzer.js?v=" + VER,
  "./drum-samples.js?v=" + VER,
  "./drum-engine.js?v=" + VER,
  "./sync-aec.js?v=" + VER,
  "./live-sync.js?v=" + VER,
  "./calibrator.js?v=" + VER,
  "./stage-view.js?v=" + VER,
  "./backing-track.js?v=" + VER,
  "./setlist.js?v=" + VER,
  "./recorder-export.js?v=" + VER,
  "./app.js?v=" + VER,
  "./mic-worklet.js?v=" + VER,
  "./clock-worker.js?v=" + VER,
  "./neural-worker.js?v=" + VER,
  "./sync-worker.js?v=" + VER,
  "./vendor/ort.wasm.min.js"
];

function isHeavyAsset(pathname) {
  return pathname.indexOf("/models/") !== -1 ||
    pathname.indexOf("/vendor/ort-wasm") !== -1 ||
    pathname.indexOf("/samples/") !== -1;
}

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      /* Fetch individually so one transient hiccup does not block install */
      return Promise.all(SHELL_URLS.map(function (u) {
        return cache.add(u).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (KEEP_CACHES.indexOf(k) === -1) return caches.delete(k);
        return Promise.resolve();
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (ev) {
  var req = ev.request;
  if (!req || req.method !== "GET") return;

  var url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  /* 1. Heavy ONNX / WASM / CC0 WAV assets: Cache-First (ignore search query) */
  if (isHeavyAsset(url.pathname)) {
    ev.respondWith(
      caches.open(ASSET_CACHE).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok) {
              try { cache.put(req, res.clone()); } catch (_) {}
            }
            return res;
          });
        });
      })
    );
    return;
  }

  /* 2. HTML navigations (including share URLs ?g=...&bpm=...): Network-First */
  if (req.mode === "navigate" || (req.headers.get("accept") || "").indexOf("text/html") !== -1) {
    ev.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          caches.open(SHELL_CACHE).then(function (c) {
            try { c.put("./index.html", res.clone()); } catch (_) {}
          });
        }
        return res;
      }).catch(function () {
        return caches.match("./index.html").then(function (hit) {
          return hit || caches.match("./");
        });
      })
    );
    return;
  }

  /* 3. Versioned app-shell static files: Cache-First, populate on miss */
  ev.respondWith(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (res && res.ok && url.pathname.indexOf("nocache") === -1) {
            try { cache.put(req, res.clone()); } catch (_) {}
          }
          return res;
        }).catch(function () {
          return cache.match(req, { ignoreSearch: true });
        });
      });
    })
  );
});
