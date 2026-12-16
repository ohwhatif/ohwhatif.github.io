/* ============================================================================
 * PocketBackingTrack — Sync-Played Imported Audio & Mix Strip (v29.0)
 * ============================================================================
 * Retains the decoded AudioBuffer from imported MP3/WAV/M4A files and plays it
 * sample-accurately alongside PocketDrumEngine (routed straight to destination,
 * never into the AEC drum-reference tap!).
 * Features:
 *   - Beat-1 anchor from analyzer downbeatSec + live ±15ms / ±100ms offset trim
 *   - Song volume slider (0–100%)
 *   - Optional 140 Hz low-cut HPF so original kick never fights the added drums
 *   - Optional BPM playbackRate sync (clamped 0.5–1.5×) for slow-down practice
 *   - Seekable progress bar + optional recorder mix output node (`getOutputNode`)
 * ============================================================================ */
(function (global) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ":" + (r < 10 ? "0" : "") + r;
  }

  function create(deps) {
    var engine = deps.engine;
    var getLang = deps.getLang;
    var onTrackChanged = deps.onTrackChanged;

    var buffer = null;
    var fileName = "";
    var baseBpm = 120;
    var anchorSec = 0;       /* Detected downbeat time inside buffer */
    var offsetMs = 0;        /* User fine trim in ms */
    var volume = 0.72;
    var lowCutOn = false;
    var followBpm = true;

    var source = null;
    var hpfNode = null;
    var gainNode = null;
    var outputNode = null;
    var busCtx = null;

    var playing = false;
    var startAudioSec = 0;   /* ctx.currentTime when playback began */
    var startBufSec = 0;     /* buffer position at startAudioSec */
    var pausedBufSec = 0;    /* remembered seek position when stopped */
    var currentRate = 1.0;
    var rafId = 0;

    function ensureBus() {
      var ctx = engine && engine.ctx;
      if (!ctx) return false;
      if (busCtx === ctx && outputNode) return true;
      busCtx = ctx;
      hpfNode = ctx.createBiquadFilter();
      hpfNode.type = "highpass";
      hpfNode.frequency.value = lowCutOn ? 145 : 10;
      hpfNode.Q.value = 0.707;
      gainNode = ctx.createGain();
      gainNode.gain.value = volume;
      outputNode = ctx.createGain();
      outputNode.gain.value = 1.0;
      hpfNode.connect(gainNode);
      gainNode.connect(outputNode);
      outputNode.connect(ctx.destination);
      return true;
    }

    function computeRate() {
      if (!followBpm || !baseBpm || baseBpm < 30 || !engine) return 1.0;
      var target = engine.exactBpm || engine.bpm || baseBpm;
      return clamp(target / baseBpm, 0.5, 1.5);
    }

    function stopSourceOnly() {
      if (source) {
        try { source.onended = null; } catch (_) {}
        try { source.stop(); } catch (_) {}
        try { source.disconnect(); } catch (_) {}
        source = null;
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      playing = false;
    }

    function getPositionSec() {
      if (!buffer) return 0;
      if (!playing || !engine || !engine.ctx) return clamp(pausedBufSec, 0, buffer.duration);
      var elapsed = Math.max(0, engine.ctx.currentTime - startAudioSec);
      return clamp(startBufSec + elapsed * currentRate, 0, buffer.duration);
    }

    function startAt(audioWhenSec, bufPosSec) {
      if (!buffer || !ensureBus()) return;
      stopSourceOnly();
      var ctx = engine.ctx;
      var when = (typeof audioWhenSec === "number" && isFinite(audioWhenSec))
        ? Math.max(ctx.currentTime + 0.005, audioWhenSec)
        : (ctx.currentTime + 0.04);
      var pos = (typeof bufPosSec === "number" && isFinite(bufPosSec))
        ? bufPosSec
        : pausedBufSec;
      /* Apply user offset trim relative to drum Beat-1 */
      pos = clamp(pos + offsetMs / 1000, 0, Math.max(0, buffer.duration - 0.02));
      if (pos >= buffer.duration - 0.05) pos = clamp(anchorSec + offsetMs / 1000, 0, buffer.duration - 0.02);

      var src = ctx.createBufferSource();
      src.buffer = buffer;
      currentRate = computeRate();
      src.playbackRate.setValueAtTime(currentRate, when);
      src.connect(hpfNode);
      src.onended = function () {
        if (source !== src) return;
        source = null;
        playing = false;
        pausedBufSec = anchorSec;
        if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
        updateProgressUI();
      };
      src.start(when, pos);
      source = src;
      startAudioSec = when;
      startBufSec = pos;
      playing = true;
      scheduleProgressLoop();
    }

    function stop(resetToAnchor) {
      if (playing) {
        pausedBufSec = resetToAnchor ? anchorSec : getPositionSec();
      } else if (resetToAnchor) {
        pausedBufSec = anchorSec;
      }
      stopSourceOnly();
      updateProgressUI();
    }

    function load(audioBuf, name, detectedBpm, detectedAnchorSec) {
      stopSourceOnly();
      buffer = audioBuf || null;
      fileName = name || "";
      baseBpm = (typeof detectedBpm === "number" && isFinite(detectedBpm) && detectedBpm >= 40) ? detectedBpm : (engine ? engine.bpm : 120);
      anchorSec = (buffer && typeof detectedAnchorSec === "number" && isFinite(detectedAnchorSec))
        ? clamp(detectedAnchorSec, 0, Math.max(0, buffer.duration - 0.5))
        : 0;
      offsetMs = 0;
      pausedBufSec = anchorSec;
      if (buffer) ensureBus();
      updateUI();
      if (typeof onTrackChanged === "function") onTrackChanged(Boolean(buffer));
    }

    function clear() {
      stopSourceOnly();
      buffer = null;
      fileName = "";
      anchorSec = 0;
      offsetMs = 0;
      pausedBufSec = 0;
      updateUI();
      if (typeof onTrackChanged === "function") onTrackChanged(false);
    }

    function updateBpmSync() {
      if (!buffer || !playing || !source || !engine || !engine.ctx) return;
      var now = engine.ctx.currentTime;
      startBufSec = getPositionSec();
      startAudioSec = now;
      currentRate = computeRate();
      try { source.playbackRate.setTargetAtTime(currentRate, now, 0.025); } catch (_) {}
      updateRateBadge();
    }

    function nudgeOffsetMs(deltaMs) {
      if (!buffer) return;
      offsetMs = clamp(offsetMs + deltaMs, -2000, 2000);
      if (playing && engine && engine.ctx) {
        var cur = getPositionSec() - (offsetMs - deltaMs) / 1000;
        startAt(engine.ctx.currentTime + 0.01, cur);
      }
      updateUI();
    }

    function updateRateBadge() {
      var rateBtn = document.getElementById("btn-backing-rate");
      if (!rateBtn) return;
      var isEn = getLang() === "en";
      var r = computeRate();
      rateBtn.classList.toggle("is-active", followBpm);
      rateBtn.setAttribute("aria-pressed", followBpm ? "true" : "false");
      rateBtn.textContent = followBpm
        ? ((isEn ? "Sync " : "跟速 ") + Math.round(r * 100) + "%")
        : (isEn ? "Orig 100%" : "原速");
    }

    function updateProgressUI() {
      var seek = document.getElementById("backing-seek");
      var tm = document.getElementById("backing-time");
      if (!buffer) return;
      var pos = getPositionSec();
      if (seek && document.activeElement !== seek) {
        seek.value = String(Math.round((pos / Math.max(0.01, buffer.duration)) * 1000));
      }
      if (tm) tm.textContent = fmtTime(pos) + " / " + fmtTime(buffer.duration);
    }

    function scheduleProgressLoop() {
      if (rafId || !playing) return;
      function tick() {
        rafId = 0;
        if (!playing || !buffer) return;
        updateProgressUI();
        rafId = window.requestAnimationFrame(tick);
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function updateUI() {
      var bar = document.getElementById("backing-bar");
      if (bar) bar.hidden = !Boolean(buffer);
      if (!buffer) return;
      var nm = document.getElementById("backing-name");
      if (nm) nm.textContent = fileName;
      var offEl = document.getElementById("backing-offset");
      if (offEl) offEl.textContent = (offsetMs >= 0 ? "+" : "") + offsetMs + "ms";
      var lpfBtn = document.getElementById("btn-backing-hpf");
      if (lpfBtn) {
        lpfBtn.classList.toggle("is-active", lowCutOn);
        lpfBtn.setAttribute("aria-pressed", lowCutOn ? "true" : "false");
      }
      updateRateBadge();
      updateProgressUI();
    }

    function bindUI() {
      var volEl = document.getElementById("backing-vol");
      if (volEl) {
        volEl.addEventListener("input", function () {
          volume = clamp((Number(volEl.value) || 0) / 100, 0, 1);
          if (gainNode && engine && engine.ctx) {
            gainNode.gain.setTargetAtTime(volume, engine.ctx.currentTime, 0.02);
          }
        });
      }
      var hpfBtn = document.getElementById("btn-backing-hpf");
      if (hpfBtn) {
        hpfBtn.addEventListener("click", function () {
          lowCutOn = !lowCutOn;
          if (hpfNode && engine && engine.ctx) {
            hpfNode.frequency.setTargetAtTime(lowCutOn ? 145 : 10, engine.ctx.currentTime, 0.025);
          }
          updateUI();
        });
      }
      var rateBtn = document.getElementById("btn-backing-rate");
      if (rateBtn) {
        rateBtn.addEventListener("click", function () {
          followBpm = !followBpm;
          updateBpmSync();
          updateRateBadge();
        });
      }
      var seek = document.getElementById("backing-seek");
      if (seek) {
        seek.addEventListener("input", function () {
          if (!buffer) return;
          var targetSec = (Number(seek.value) / 1000) * buffer.duration;
          pausedBufSec = clamp(targetSec, 0, buffer.duration);
          if (playing && engine && engine.ctx) {
            startAt(engine.ctx.currentTime + 0.01, pausedBufSec);
          }
          updateProgressUI();
        });
      }
      var binds = [
        ["btn-backing-off-m100", -100],
        ["btn-backing-off-m15", -15],
        ["btn-backing-off-p15", 15],
        ["btn-backing-off-p100", 100]
      ];
      for (var i = 0; i < binds.length; i += 1) {
        (function (id, d) {
          var el = document.getElementById(id);
          if (el) el.addEventListener("click", function () { nudgeOffsetMs(d); });
        })(binds[i][0], binds[i][1]);
      }
      var closeBtn = document.getElementById("btn-backing-clear");
      if (closeBtn) closeBtn.addEventListener("click", clear);
    }

    return {
      bindUI: bindUI,
      load: load,
      clear: clear,
      startAt: startAt,
      stop: stop,
      updateBpmSync: updateBpmSync,
      updateUI: updateUI,
      hasTrack: function () { return Boolean(buffer); },
      isPlaying: function () { return playing; },
      getAnchorSec: function () { return anchorSec; },
      getOutputNode: function () { return outputNode; },
      setBaseBpm: function (b) { if (isFinite(b) && b >= 40) { baseBpm = b; updateRateBadge(); } }
    };
  }

  global.PocketBackingTrack = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
