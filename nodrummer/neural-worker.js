/* ==========================================================================
   NoDrummer — Off-Main-Thread ONNX WASM Web Worker (v21.0-studio-ready)
   ==========================================================================
   Runs Beat This! 3-Seed Trinity Ensemble (small0/1/2 INT8) + Beat-SSM +
   Adaptive Speed-Zoom completely off the UI main thread so drum look-ahead
   scheduling (25 ms) and mobile touch controls NEVER stutter or freeze.
   100% same-origin local execution (zero external CDN, zero COOP/COEP).
   ========================================================================== */
/* global importScripts, self */
(function () {
  "use strict";

  var qs = (self.location && self.location.search) || "";
  var bootError = null;
  try {
    importScripts(
      "./vendor/ort.wasm.min.js",
      "./neural-beatthis.js" + qs,
      "./analyzer-dsp.js" + qs,
      "./analyzer-style.js" + qs,
      "./analyzer-viterbi.js" + qs,
      "./audio-analyzer.js" + qs
    );
  } catch (err) {
    bootError = err ? String(err.message || err) : "Worker importScripts failed";
  }

  function postErr(id, msg) {
    self.postMessage({ id: id, ok: false, error: msg });
  }

  self.onmessage = function (ev) {
    var msg = ev && ev.data;
    if (!msg || !msg.id) return;
    if (bootError || !self.PocketBeatThis) {
      postErr(msg.id, bootError || "PocketBeatThis unavailable in worker");
      return;
    }

    if (msg.type === "load") {
      self.PocketBeatThis.loadFromUrl(msg.modelUrl, msg.opts || {}).then(function (ok) {
        self.postMessage({
          id: msg.id,
          ok: Boolean(ok),
          count: self.PocketBeatThis.getEnsembleCount(),
          modelName: self.PocketBeatThis.getModelName(),
          error: ok ? null : String(self.PocketBeatThis.getLastError() || "load failed")
        });
      }).catch(function (err) {
        postErr(msg.id, String(err && err.message ? err.message : err));
      });
      return;
    }

    if (msg.type === "loadSeed") {
      self.PocketBeatThis.appendEnsembleUrl(msg.url).then(function (count) {
        self.postMessage({ id: msg.id, ok: true, count: count });
      }).catch(function (err) {
        postErr(msg.id, String(err && err.message ? err.message : err));
      });
      return;
    }

    if (msg.type === "infer") {
      var samples = msg.samples instanceof Float32Array
        ? msg.samples
        : new Float32Array(msg.samples || 0);
      self.PocketBeatThis.infer(samples, msg.sampleRate || 44100, msg.opts || {}).then(function (out) {
        if (!out) {
          self.postMessage({ id: msg.id, ok: true, result: null });
          return;
        }
        var transfer = [];
        var seen = [];
        function addBuf(arr) {
          if (arr && arr.buffer && seen.indexOf(arr.buffer) === -1) {
            seen.push(arr.buffer);
            transfer.push(arr.buffer);
          }
        }
        addBuf(out.activations);
        addBuf(out.downbeatActivations);
        addBuf(out.beatProbs);
        addBuf(out.beatLogits);
        addBuf(out.downbeatLogits);
        addBuf(out.mel);
        self.postMessage({ id: msg.id, ok: true, result: out }, transfer);
      }).catch(function (err) {
        postErr(msg.id, String(err && err.message ? err.message : err));
      });
    }
  };
})();
