/* ============================================================================
 * PocketSyncWorker — Off-Main-Thread LiveSync + BeatNet Worker (v30.0)
 * ============================================================================
 * Runs PBFDAF + Wiener AEC, streaming causal PocketBeatNet, and dynamics
 * tracking completely off the UI main thread so scrolling, BPM dragging, and
 * 60fps Canvas repaints never collide with real-time echo cancellation.
 * Propagates `epoch` to prevent stale in-flight BPM/phase actions from
 * overwriting manual user edits, and recycles 512-sample ArrayBuffers back
 * to the AudioWorklet for zero-allocation steady-state operation.
 * ============================================================================ */
/* global importScripts, self */
(function () {
  "use strict";

  var qs = (self.location && self.location.search) || "";
  var bootError = null;
  try {
    importScripts(
      "./sync-aec.js" + qs,
      "./neural-beatnet.js" + qs,
      "./live-sync.js" + qs
    );
  } catch (err) {
    bootError = err ? String(err.message || err) : "sync-worker importScripts failed";
  }

  var liveSync = (!bootError && typeof self.PocketLiveSync === "function")
    ? new self.PocketLiveSync()
    : null;

  var lastTelemetrySentMs = 0;

  self.onmessage = function (ev) {
    var msg = ev && ev.data;
    if (!msg || !msg.type) return;

    if (msg.type === "init") {
      if (bootError || !liveSync) {
        self.postMessage({ type: "ready", ok: false, error: bootError || "PocketLiveSync unavailable" });
        return;
      }
      var p = (self.PocketBeatNet && self.PocketBeatNet.loadFromUrl && msg.modelUrl)
        ? self.PocketBeatNet.loadFromUrl(msg.modelUrl).catch(function () { return false; })
        : Promise.resolve(false);
      p.then(function () {
        self.postMessage({ type: "ready", ok: true, beatNet: Boolean(self.PocketBeatNet && self.PocketBeatNet.isReady()) });
      });
      return;
    }

    if (!liveSync) return;

    if (msg.type === "reset") {
      liveSync.reset(msg.defaultTauSec);
      return;
    }
    if (msg.type === "notifyExternalReset") {
      liveSync.notifyExternalReset(msg.nowAudioSec, msg.opts);
      return;
    }
    if (msg.type === "notifyManualPhaseOffset") {
      liveSync.notifyManualPhaseOffset(msg.deltaSec, msg.nowAudioSec);
      return;
    }
    if (msg.type === "scaleDynamicsBaseline") {
      if (typeof liveSync.scaleDynamicsBaseline === "function") {
        liveSync.scaleDynamicsBaseline(msg.mult);
      }
      return;
    }
    if (msg.type === "recordDrumEvent") {
      liveSync.recordDrumEvent(msg.audioTimeSec, msg.energy, msg.meta);
      return;
    }

    if (msg.type === "chunk") {
      var pcm = msg.pcm;
      var ref = msg.ref || null;
      if (ref && typeof liveSync.pushStereoChunk === "function") {
        liveSync.pushStereoChunk(pcm, ref, msg.sampleRate || 44100, msg.endTime);
      } else if (pcm) {
        liveSync.pushMicChunk(pcm, msg.sampleRate || 44100, msg.endTime);
      }

      var es = msg.engineState || {};
      var actions = null;
      var proxyEngine = {
        isPlaying: Boolean(es.isPlaying),
        groove: es.hasGroove ? { id: es.grooveId || "g" } : null,
        bpm: es.bpm || 96,
        exactBpm: es.exactBpm || es.bpm || 96,
        nextNoteTime: es.beatAnchorAudioSec || 0,
        getBeatAnchorSec: function () { return es.beatAnchorAudioSec || 0; },
        setBpm: function (nextBpm) {
          proxyEngine.exactBpm = nextBpm;
          proxyEngine.bpm = Math.round(nextBpm);
          if (!actions) actions = {};
          actions.setBpm = nextBpm;
        },
        nudgePhase: function (deltaSec) {
          if (!actions) actions = {};
          actions.nudgePhase = (actions.nudgePhase || 0) + deltaSec;
        }
      };

      var snap = liveSync.evaluate(proxyEngine, msg.endTime);
      var nowMs = Date.now();
      var telemetry = null;
      if (snap || (nowMs - lastTelemetrySentMs) >= 45) {
        lastTelemetrySentMs = nowMs;
        telemetry = (typeof liveSync.getDynamicsTelemetry === "function")
          ? liveSync.getDynamicsTelemetry()
          : liveSync.getVisualTelemetry();
      }

      var recycle = [];
      var transfer = [];
      if (pcm && pcm.buffer) { recycle.push(pcm.buffer); transfer.push(pcm.buffer); }
      if (ref && ref.buffer) { recycle.push(ref.buffer); transfer.push(ref.buffer); }

      self.postMessage({
        type: "result",
        gen: msg.gen,
        epoch: msg.epoch,
        snap: snap || null,
        actions: actions,
        telemetry: telemetry,
        wfActive: liveSync.isWaveformAecActive(),
        recycle: recycle
      }, transfer);
    }
  };
})();
