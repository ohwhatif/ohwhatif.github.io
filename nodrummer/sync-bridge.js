/* ============================================================================
 * PocketSyncBridge — Off-Main-Thread LiveSync Worker Bridge & Auto-Dynamics (v30.0)
 * ============================================================================
 * Cleanly extracted from app.js with P0-4 & P1-3 hardening:
 *   - `syncEpoch` counter discards stale in-flight Worker BPM/phase nudges
 *     after user Sync-1, BPM drag, ±15ms trim, Setlist switch, or Speed Trainer.
 *   - Latches worker vs fallback cleanly per session on `reset()` (never
 *     abruptly switches mid-song with unconverged PBFDAF weights or wrong tau!).
 *   - Strict backpressure (`MAX_IN_FLIGHT = 2`): if worker falls behind on a
 *     slow phone, immediately returns buffers to the AudioWorklet pool.
 *   - Hardened Auto-Dynamics (`handleAutoDynamics`): supports `holding` mode
 *     for Break mute, hysteresis + 1.2s minimum Break hold to eliminate
 *     speaker-AEC flapping, preamp clip-duck baseline scaling, and 8s manual
 *     section override hold.
 * ============================================================================ */
(function (global) {
  "use strict";

  var MAX_IN_FLIGHT = 2;

  function create(deps) {
    var engine = deps.engine;
    var workerUrl = deps.workerUrl;
    var getMicSessionGen = deps.getMicSessionGen;
    var isLiveFollowing = deps.isLiveFollowing;
    var getSelectedGroove = deps.getSelectedGroove;
    var recycleWorkletBuffers = deps.recycleWorkletBuffers;
    var onSnap = deps.onSnap;
    var onAutoSection = deps.onAutoSection;
    var onBreakChanged = deps.onBreakChanged;

    var fallback = (typeof global.PocketLiveSync === "function") ? new global.PocketLiveSync() : null;
    var worker = null;
    var workerReady = false;
    var sessionUsesWorker = false;
    var wfActiveCache = false;
    var totalNudgesCache = 0;
    var cachedTel = null;
    var syncEpoch = 0;
    var inFlightChunks = 0;
    var lastResetTauSec = undefined;

    /* Opt-in Auto-Dynamics state */
    var autoDynamicsEnabled = false;
    var dynLoudSinceMs = 0;
    var dynQuietSinceMs = 0;
    var dynManualHoldUntil = 0;
    var breakMutedSinceMs = 0;

    function handleAutoDynamics(tel, nowOverrideMs) {
      if (!autoDynamicsEnabled || !tel || !engine.isPlaying || !isLiveFollowing()) return;
      if (tel.mode !== "speaker-aec" && tel.mode !== "clean" && tel.mode !== "holding") return;
      var nowMs = (typeof nowOverrideMs === "number" && isFinite(nowOverrideMs)) ? nowOverrideMs : Date.now();
      var g = getSelectedGroove ? getSelectedGroove() : engine.groove;
      var barSec = engine.getStepDurationSec() * ((g && g.steps) || 16);
      var stopThreshSec = Math.max(1.8, barSec * 1.1);

      /* 1. Break Mute when player stops (works cleanly even when LiveSync enters `holding`!) */
      if (tel.hadMusic && tel.silentSec >= stopThreshSec) {
        if (!engine.breakMuted) {
          engine.setBreakMute(true);
          breakMutedSinceMs = nowMs;
          if (onBreakChanged) onBreakChanged(true);
        }
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
        return;
      }

      /* 2. Resume from Break with hysteresis (0.0085 threshold + 1.2s min hold stops speaker flapping!) */
      if (engine.breakMuted) {
        var heldLongEnough = (nowMs - breakMutedSinceMs) >= 1200;
        if (heldLongEnough && tel.musicRms >= 0.0085 && tel.silentSec < 0.25) {
          engine.setBreakMute(false);
          breakMutedSinceMs = 0;
          if (onBreakChanged) onBreakChanged(false);
        }
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
        return;
      }

      /* 3. Sustained loud/soft Verse <-> Chorus transitions (only when actively tracking music, not holding) */
      if (tel.mode === "holding") {
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
        return;
      }
      if (nowMs < dynManualHoldUntil || !tel.baselineRms || tel.baselineRms < 0.001) return;

      var ratio = tel.musicRms / tel.baselineRms;
      if (ratio >= 1.65 && tel.musicRms >= 0.006 && engine.section !== "chorus") {
        if (!dynLoudSinceMs) dynLoudSinceMs = nowMs;
        if (nowMs - dynLoudSinceMs >= 2200) {
          dynLoudSinceMs = 0;
          engine.queueFill();
          if (onAutoSection) onAutoSection("chorus");
        }
        dynQuietSinceMs = 0;
      } else if (ratio <= 0.62 && tel.musicRms >= 0.002 && engine.section !== "verse") {
        if (!dynQuietSinceMs) dynQuietSinceMs = nowMs;
        if (nowMs - dynQuietSinceMs >= 2800) {
          dynQuietSinceMs = 0;
          if (onAutoSection) onAutoSection("verse");
        }
        dynLoudSinceMs = 0;
      } else {
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
      }
    }

    if (typeof Worker === "function" && global.location && global.location.protocol !== "file:") {
      try {
        worker = new Worker(workerUrl);
        worker.onmessage = function (ev) {
          var d = ev && ev.data;
          if (!d) return;
          if (d.type === "ready") {
            workerReady = Boolean(d.ok);
            /* Prime worker with latest reset tau so the NEXT session starts cleanly on the worker */
            if (workerReady && worker && !isLiveFollowing() && lastResetTauSec !== undefined) {
              worker.postMessage({ type: "reset", defaultTauSec: lastResetTauSec });
            }
            return;
          }
          if (d.type === "result") {
            if (inFlightChunks > 0) inFlightChunks -= 1;
            if (Array.isArray(d.recycle) && d.recycle.length) recycleWorkletBuffers(d.recycle);
            if (!sessionUsesWorker || d.gen !== getMicSessionGen() || !isLiveFollowing() || !engine.isPlaying) return;
            wfActiveCache = Boolean(d.wfActive);
            if (d.telemetry) {
              cachedTel = d.telemetry;
              handleAutoDynamics(cachedTel);
            }
            /* P0-4 fix: drop stale in-flight BPM/phase nudges if user touched Sync-1/BPM/Setlist since send! */
            if (d.epoch === syncEpoch) {
              if (d.actions) {
                if (typeof d.actions.setBpm === "number" && isFinite(d.actions.setBpm)) {
                  engine.setBpm(d.actions.setBpm, { foldOctave: false });
                }
                if (typeof d.actions.nudgePhase === "number" && isFinite(d.actions.nudgePhase) && Math.abs(d.actions.nudgePhase) > 1e-5) {
                  engine.nudgePhase(d.actions.nudgePhase);
                  totalNudgesCache += 1;
                }
              }
              if (d.snap && onSnap) onSnap(d.snap);
            }
          }
        };
        worker.onerror = function () {
          workerReady = false;
          sessionUsesWorker = false;
          inFlightChunks = 0;
          try { worker.terminate(); } catch (_) {}
          worker = null;
        };
        worker.postMessage({ type: "init", modelUrl: "./models/beatnet-m1-int8.bin" });
      } catch (_) {
        worker = null;
        workerReady = false;
      }
    }

    return {
      get totalNudges() { return sessionUsesWorker ? totalNudgesCache : (fallback ? fallback.totalNudges : 0); },
      isUsingWorker: function () { return sessionUsesWorker || workerReady; },
      isWaveformAecActive: function () { return sessionUsesWorker ? wfActiveCache : Boolean(fallback && fallback.isWaveformAecActive()); },
      getSyncEpoch: function () { return syncEpoch; },
      getInFlightCount: function () { return inFlightChunks; },
      setAutoDynamics: function (enabled) {
        autoDynamicsEnabled = Boolean(enabled);
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
        if (!autoDynamicsEnabled) breakMutedSinceMs = 0;
      },
      isAutoDynamicsEnabled: function () { return autoDynamicsEnabled; },
      markManualSectionHold: function () {
        dynManualHoldUntil = Date.now() + 8000;
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
      },
      handleAutoDynamics: handleAutoDynamics,
      reset: function (defaultTauSec) {
        syncEpoch += 1;
        inFlightChunks = 0;
        totalNudgesCache = 0;
        wfActiveCache = false;
        cachedTel = null;
        dynLoudSinceMs = 0;
        dynQuietSinceMs = 0;
        breakMutedSinceMs = 0;
        lastResetTauSec = defaultTauSec;
        /* Latch worker vs fallback cleanly ONLY at session start (never mid-song!) */
        sessionUsesWorker = Boolean(workerReady && worker);
        if (workerReady && worker) worker.postMessage({ type: "reset", defaultTauSec: defaultTauSec });
        if (fallback) fallback.reset(defaultTauSec);
      },
      notifyExternalReset: function (nowAudioSec, opts) {
        syncEpoch += 1;
        if (sessionUsesWorker && worker) worker.postMessage({ type: "notifyExternalReset", nowAudioSec: nowAudioSec, opts: opts });
        else if (fallback) fallback.notifyExternalReset(nowAudioSec, opts);
      },
      notifyManualPhaseOffset: function (deltaSec, nowAudioSec) {
        syncEpoch += 1;
        if (sessionUsesWorker && worker) worker.postMessage({ type: "notifyManualPhaseOffset", deltaSec: deltaSec, nowAudioSec: nowAudioSec });
        else if (fallback) fallback.notifyManualPhaseOffset(deltaSec, nowAudioSec);
      },
      scaleDynamicsBaseline: function (mult) {
        if (sessionUsesWorker && worker) worker.postMessage({ type: "scaleDynamicsBaseline", mult: mult });
        else if (fallback && typeof fallback.scaleDynamicsBaseline === "function") fallback.scaleDynamicsBaseline(mult);
      },
      recordDrumEvent: function (audioTimeSec, energy, meta) {
        if (sessionUsesWorker && worker) worker.postMessage({ type: "recordDrumEvent", audioTimeSec: audioTimeSec, energy: energy, meta: meta });
        else if (fallback) fallback.recordDrumEvent(audioTimeSec, energy, meta);
      },
      getVisualTelemetry: function () {
        if (sessionUsesWorker) {
          if (!cachedTel) return null;
          var p = cachedTel.musicPulse || 0;
          cachedTel.musicPulse = p * 0.84 < 0.01 ? 0 : p * 0.84;
          return cachedTel;
        }
        return fallback ? fallback.getVisualTelemetry() : null;
      },
      /* Returns true if chunk buffers were transferred away to the worker (caller must NOT recycle them). */
      processChunk: function (chunk, refChunk, sr, nowAudio, myGen) {
        if (sessionUsesWorker && worker && chunk && chunk.buffer && chunk.buffer.byteLength > 0) {
          /* P0-4 backpressure guard: never pile up unbounded queue on slow devices! */
          if (inFlightChunks >= MAX_IN_FLIGHT) return false;
          inFlightChunks += 1;
          var transfer = [chunk.buffer];
          if (refChunk && refChunk.buffer && refChunk.buffer.byteLength > 0) transfer.push(refChunk.buffer);
          worker.postMessage({
            type: "chunk",
            gen: myGen,
            epoch: syncEpoch,
            pcm: chunk,
            ref: refChunk || null,
            sampleRate: sr,
            endTime: nowAudio,
            engineState: {
              isPlaying: Boolean(engine.isPlaying),
              hasGroove: Boolean(engine.groove),
              grooveId: engine.groove ? engine.groove.id : "",
              bpm: engine.bpm,
              exactBpm: engine.exactBpm || engine.bpm,
              beatAnchorAudioSec: engine.getBeatAnchorSec ? engine.getBeatAnchorSec() : engine.nextNoteTime
            }
          }, transfer);
          return true;
        }
        if (!fallback) return false;
        if (refChunk && typeof fallback.pushStereoChunk === "function") {
          fallback.pushStereoChunk(chunk, refChunk, sr, nowAudio);
        } else {
          fallback.pushMicChunk(chunk, sr, nowAudio);
        }
        var snap = fallback.evaluate(engine, nowAudio);
        if (autoDynamicsEnabled) {
          var dynTel = (typeof fallback.getDynamicsTelemetry === "function")
            ? fallback.getDynamicsTelemetry()
            : fallback.getVisualTelemetry();
          handleAutoDynamics(dynTel);
        }
        if (snap && onSnap) onSnap(snap);
        return false;
      }
    };
  }

  global.PocketSyncBridge = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
