/* ============================================================================
 * Pocket Drummer — Offline-First Service Worker (v37.0)
 * ============================================================================
 * Strategy:
 *   - App shell (HTML/CSS/JS/icons/manifest): network-first for HTML navigations
 *     so new deployments arrive immediately online; cache-first for versioned
 *     assets (?v=37.0) with strict HTTP 200 caching (never 206 Partial Content!).
 *   - Heavy immutable assets (./models/, ./vendor/ort-wasm*, ./samples/):
 *     cache-first in versioned `pd-assets-v37.0` bucket so updated phase-aligned
 *     CC0 WAVs and on-demand neural weights cache cleanly once requested.
 *   - Supports `{ type: "warm-assets" }` from main app after first load to warm
 *     only the lightweight 25 CC0 drum WAVs (~580 KB) — NEVER pre-fetching
 *     20 MB WASM/ONNX models on cold boot (Gate B2).
 *   - Strictly same-origin GET only; zero external requests.
 * ============================================================================ */
"use strict";

var VER = "37.0";
var ASSET_VER = "37.0";
var SHELL_CACHE = "pd-shell-v" + VER;
var ASSET_CACHE = "pd-assets-v" + ASSET_VER;
var KEEP_CACHES = [SHELL_CACHE, ASSET_CACHE];

var SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.webmanifest?v=" + ASSET_VER,
  "./favicon.svg?v=" + ASSET_VER,
  "./icon-192.png?v=" + ASSET_VER,
  "./icon-512.png?v=" + ASSET_VER,
  "./grain-paper.png",
  "./grain-dark.png",
  "./styles.css?v=" + VER,
  "./theme-boot.js?v=" + VER,
  "./storage-share.js?v=" + VER,
  "./telemetry.js?v=" + VER,
  "./grooves.js?v=" + VER,
  "./i18n.js?v=" + VER,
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
  "./sync-bridge.js?v=" + VER,
  "./studio-console.js?v=" + VER,
  "./calibrator.js?v=" + VER,
  "./stage-view.js?v=" + VER,
  "./backing-track.js?v=" + VER,
  "./setlist.js?v=" + VER,
  "./recorder-export.js?v=" + VER,
  "./groove-card.js?v=" + VER,
  "./blind-beat.js?v=" + VER,
  "./pitch-runner.js?v=" + VER,
  "./challenge-hub.js?v=" + VER,
  "./app.js?v=" + VER,
  "./mic-worklet.js?v=" + VER,
  "./clock-worker.js?v=" + VER,
  "./neural-worker.js?v=" + VER,
  "./sync-worker.js?v=" + VER,
  "./vendor/ort.wasm.min.js"
];

/* Lightweight CC0 drum samples only (strictly zero .wasm or .onnx on cold boot) */
var WARM_ASSETS = [
  "./samples/snare_soft_1.wav", "./samples/snare_soft_2.wav",
  "./samples/snare_med_1.wav", "./samples/snare_med_2.wav",
  "./samples/snare_hard_1.wav", "./samples/snare_hard_2.wav",
  "./samples/snare_rimshot_1.wav",
  "./samples/hat_c_soft_1.wav", "./samples/hat_c_soft_2.wav",
  "./samples/hat_c_hard_1.wav", "./samples/hat_c_hard_2.wav",
  "./samples/hat_open_1.wav",
  "./samples/ride_soft_1.wav", "./samples/ride_stick_1.wav",
  "./samples/crash_1.wav",
  "./samples/cajon_slap_1.wav", "./samples/cajon_bass_1.wav",
  "./samples/shaker_1.wav", "./samples/shaker_2.wav",
  "./samples/rim_1.wav",
  "./samples/tom_hi_1.wav", "./samples/tom_hi_2.wav",
  "./samples/tom_lo_1.wav", "./samples/tom_lo_2.wav",
  "./samples/kick_ac_1.wav"
];

function isHeavyAsset(pathname) {
  return pathname.indexOf("/models/") !== -1 ||
    pathname.indexOf("/vendor/ort-wasm") !== -1 ||
    pathname.indexOf("/samples/") !== -1;
}

function isWorkerScript(pathname) {
  return pathname.indexOf("worker.js") !== -1 || pathname.indexOf("worklet.js") !== -1;
}

function safeCachePut(cache, req, res) {
  /* NEVER call cache.put on HTTP 206 Partial Content (Safari audio Range requests reject!) */
  if (!res || res.status !== 200 || (res.type && res.type !== "basic" && res.type !== "default")) return;
  try {
    var p = cache.put(req, res.clone());
    if (p && typeof p.catch === "function") p.catch(function () {});
  } catch (_) {}
}

self.addEventListener("install", function (ev) {
  ev.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return Promise.all(SHELL_URLS.map(function (u) {
        return fetch(u).then(function (res) {
          if (res && res.status === 200) return cache.put(u, res);
        }).catch(function () {});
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

self.addEventListener("message", function (ev) {
  var d = ev && ev.data;
  if (!d || d.type !== "warm-assets") return;
  var extra = Array.isArray(d.urls) ? d.urls : [];
  var list = WARM_ASSETS.concat(extra);
  ev.waitUntil(
    caches.open(ASSET_CACHE).then(function (cache) {
      return Promise.all(list.map(function (u) {
        return cache.match(u, { ignoreSearch: true }).then(function (hit) {
          if (hit) return;
          return fetch(u).then(function (res) {
            if (res && res.status === 200) return cache.put(u, res);
          }).catch(function () {});
        });
      }));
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
            safeCachePut(cache, req, res);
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
        if (res && res.status === 200) {
          caches.open(SHELL_CACHE).then(function (c) {
            safeCachePut(c, "./index.html", res);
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

  /* 3. Versioned app-shell static files: Cache-First, exact-match for workers to prevent version skew */
  ev.respondWith(
    caches.open(SHELL_CACHE).then(function (cache) {
      return cache.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) {
          if (url.pathname.indexOf("nocache") === -1) safeCachePut(cache, req, res);
          return res;
        }).catch(function () {
          if (isWorkerScript(url.pathname)) return cache.match(req);
          return cache.match(req, { ignoreSearch: true });
        });
      });
    })
  );
});
