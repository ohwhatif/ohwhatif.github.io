/* ============================================================================
 * PocketBackingTrack — Pitch-Preserving Sync Backing Track & Mix Strip (v30.0)
 * ============================================================================
 * Plays imported MP3/WAV/M4A files in sync alongside PocketDrumEngine (routed
 * straight to destination, never into the AEC drum-reference tap!).
 * v30.0 Upgrades & Fixes:
 *   - Pitch-preserving slow-down (`keepPitch = true` default): uses a single
 *     reusable HTMLAudioElement (`preservesPitch = true`) routed via
 *     MediaElementAudioSourceNode whenever `rate !== 1.0` & a File/Blob exists,
 *     eliminating the -5 semitone pitch drop for tuned guitarists/vocalists!
 *   - Keeps sub-ms sample-accurate AudioBufferSourceNode at 1.0× speed (or when
 *     Keep Pitch is OFF / no File Blob).
 *   - Separates raw `pausedBufSec` from `offsetMs` (fixes Pause->Resume double
 *     offset drift) and exposes `getResumeSync(bpm, steps, bpb)` so drums start
 *     on the exact matching bar step on Resume!
 *   - Tracks explicit `isSeeking` pointer state instead of `activeElement` so
 *     the progress slider never freezes after dragging.
 *   - Strict `URL.revokeObjectURL` lifecycle on load() / clear().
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
    var fileUrl = null;
    var durationSec = 0;
    var fileName = "";
    var baseBpm = 120;
    var anchorSec = 0;       /* Detected downbeat time inside track */
    var offsetMs = 0;        /* User fine trim in ms (NEVER baked into pausedBufSec!) */
    var volume = 0.72;
    var muted = false;
    var lowCutOn = false;
    var followBpm = true;
    var keepPitch = true;

    var source = null;       /* Active AudioBufferSourceNode (buffer mode) */
    var audioEl = null;      /* Single reusable HTMLAudioElement (pitch-preserving mode) */
    var mediaElSrc = null;   /* Single MediaElementAudioSourceNode per ctx */
    var activeMode = "none"; /* "none" | "buffer" | "element" */
    var elDelayTimer = 0;
    var playGen = 0;

    var hpfNode = null;
    var gainNode = null;
    var outputNode = null;
    var busCtx = null;

    var playing = false;
    var startAudioSec = 0;   /* ctx.currentTime when playback began */
    var startPlayPos = 0;    /* actual playback position (including offsetMs) at startAudioSec */
    var pausedBufSec = 0;    /* raw un-offset musical position when stopped */
    var currentRate = 1.0;
    var isSeeking = false;
    var rafId = 0;

    function revokeFileUrl() {
      if (audioEl) {
        try { audioEl.pause(); } catch (_) {}
        try { audioEl.removeAttribute("src"); audioEl.load(); } catch (_) {}
      }
      if (fileUrl) {
        try { URL.revokeObjectURL(fileUrl); } catch (_) {}
        fileUrl = null;
      }
    }

    function ensureBus() {
      var ctx = engine && engine.ctx;
      if (!ctx) return false;
      if (busCtx === ctx && outputNode) return true;
      busCtx = ctx;
      mediaElSrc = null;
      hpfNode = ctx.createBiquadFilter();
      hpfNode.type = "highpass";
      hpfNode.frequency.value = lowCutOn ? 145 : 10;
      hpfNode.Q.value = 0.707;
      gainNode = ctx.createGain();
      gainNode.gain.value = muted ? 0 : volume;
      outputNode = ctx.createGain();
      outputNode.gain.value = 1.0;
      hpfNode.connect(gainNode);
      gainNode.connect(outputNode);
      outputNode.connect(ctx.destination);
      return true;
    }

    function ensureMediaElement() {
      if (!ensureBus() || !fileUrl) return false;
      var ctx = engine.ctx;
      if (!audioEl) {
        audioEl = document.createElement("audio");
        audioEl.preload = "auto";
        audioEl.crossOrigin = "anonymous";
        audioEl.addEventListener("ended", function () {
          if (activeMode !== "element") return;
          activeMode = "none";
          playing = false;
          pausedBufSec = anchorSec;
          if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
          updateProgressUI();
        });
      }
      if (!mediaElSrc && typeof ctx.createMediaElementSource === "function") {
        try {
          mediaElSrc = ctx.createMediaElementSource(audioEl);
          mediaElSrc.connect(hpfNode);
        } catch (_) {
          return false;
        }
      }
      if (!mediaElSrc) return false;
      if (audioEl.getAttribute("src") !== fileUrl) {
        audioEl.src = fileUrl;
      }
      audioEl.preservesPitch = keepPitch;
      if ("webkitPreservesPitch" in audioEl) audioEl.webkitPreservesPitch = keepPitch;
      if ("mozPreservesPitch" in audioEl) audioEl.mozPreservesPitch = keepPitch;
      return true;
    }

    function computeRate() {
      if (!followBpm || !baseBpm || baseBpm < 30 || !engine) return 1.0;
      var target = engine.exactBpm || engine.bpm || baseBpm;
      return clamp(target / baseBpm, 0.5, 1.5);
    }

    function shouldUseElementMode(rate) {
      return Boolean(keepPitch && fileUrl && Math.abs(rate - 1.0) > 0.005);
    }

    function stopSourceOnly() {
      playGen += 1;
      if (elDelayTimer) {
        window.clearTimeout(elDelayTimer);
        elDelayTimer = 0;
      }
      if (source) {
        try { source.onended = null; } catch (_) {}
        try { source.stop(); } catch (_) {}
        try { source.disconnect(); } catch (_) {}
        source = null;
      }
      if (audioEl) {
        try { audioEl.pause(); } catch (_) {}
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      activeMode = "none";
      playing = false;
    }

    /* Returns actual sounding track position (includes offsetMs) */
    function getSoundingPositionSec() {
      var dur = durationSec || (buffer ? buffer.duration : 0);
      if (!dur) return 0;
      if (!playing || !engine || !engine.ctx) {
        return clamp(pausedBufSec + offsetMs / 1000, 0, dur);
      }
      if (activeMode === "element" && audioEl && !audioEl.paused && isFinite(audioEl.currentTime)) {
        return clamp(audioEl.currentTime, 0, dur);
      }
      var elapsed = Math.max(0, engine.ctx.currentTime - startAudioSec);
      return clamp(startPlayPos + elapsed * currentRate, 0, dur);
    }

    /* Returns raw un-offset musical position (safe to store in pausedBufSec without double-offset!) */
    function getRawPositionSec() {
      var dur = durationSec || (buffer ? buffer.duration : 0);
      if (!dur) return 0;
      if (!playing) return clamp(pausedBufSec, 0, dur);
      return clamp(getSoundingPositionSec() - offsetMs / 1000, 0, dur);
    }

    /* Compute exact drum startStep + sub-step delay so Pause -> Resume stays 100% locked to the track! */
    function getResumeSync(bpm, steps, beatsPerBar) {
      if (!buffer && !fileUrl) return { startStep: 0, extraTrackPos: null };
      var dur = durationSec || (buffer ? buffer.duration : 0);
      var rawPos = clamp(pausedBufSec, 0, dur);
      if (rawPos >= dur - 0.08 || Math.abs(rawPos - anchorSec) < 0.025) {
        return { startStep: 0, rawPosSec: anchorSec, delayAdjustSec: 0 };
      }
      var effBpm = Math.max(40, Math.min(220, (followBpm ? baseBpm : (bpm || baseBpm)) || 120));
      var bpb = beatsPerBar || 4;
      var st = steps || 16;
      var stepSec = (60.0 / effBpm) / Math.max(1, st / bpb);
      var rel = rawPos - anchorSec;
      var barSec = stepSec * st;
      var modRel = ((rel % barSec) + barSec) % barSec;
      var stepIdx = Math.round(modRel / stepSec) % st;
      /* Snap track start cleanly onto that exact step boundary (within ±0.5 step) */
      var snappedBarStart = rawPos - modRel;
      var snappedPos = clamp(snappedBarStart + stepIdx * stepSec, 0, Math.max(0, dur - 0.05));
      return { startStep: stepIdx, rawPosSec: snappedPos, delayAdjustSec: 0 };
    }

    function startAt(audioWhenSec, rawPosSec) {
      if ((!buffer && !fileUrl) || !ensureBus()) return;
      stopSourceOnly();
      var myGen = playGen;
      var ctx = engine.ctx;
      var dur = durationSec || (buffer ? buffer.duration : 0);
      if (gainNode) {
        gainNode.gain.cancelScheduledValues(ctx.currentTime);
        gainNode.gain.setValueAtTime(volume, ctx.currentTime);
      }
      var when = (typeof audioWhenSec === "number" && isFinite(audioWhenSec))
        ? Math.max(ctx.currentTime + 0.005, audioWhenSec)
        : (ctx.currentTime + 0.04);
      var rawPos = (typeof rawPosSec === "number" && isFinite(rawPosSec))
        ? rawPosSec
        : pausedBufSec;
      if (rawPos >= dur - 0.06) rawPos = anchorSec;
      pausedBufSec = clamp(rawPos, 0, Math.max(0, dur - 0.02));

      /* Apply user offset trim ONCE on top of raw musical position */
      var playPos = clamp(pausedBufSec + offsetMs / 1000, 0, Math.max(0, dur - 0.02));
      currentRate = computeRate();

      if (shouldUseElementMode(currentRate) && ensureMediaElement()) {
        activeMode = "element";
        startAudioSec = when;
        startPlayPos = playPos;
        playing = true;
        audioEl.preservesPitch = keepPitch;
        if ("webkitPreservesPitch" in audioEl) audioEl.webkitPreservesPitch = keepPitch;
        if ("mozPreservesPitch" in audioEl) audioEl.mozPreservesPitch = keepPitch;
        audioEl.playbackRate = currentRate;
        var launchEl = function () {
          if (myGen !== playGen || activeMode !== "element") return;
          try {
            var lateSec = Math.max(0, ctx.currentTime - when);
            audioEl.currentTime = clamp(playPos + lateSec * currentRate, 0, Math.max(0, dur - 0.02));
          } catch (_) {}
          var p = audioEl.play();
          if (p && typeof p.catch === "function") p.catch(function () {});
        };
        var waitMs = Math.max(0, Math.round((when - ctx.currentTime) * 1000));
        if (waitMs > 10) elDelayTimer = window.setTimeout(launchEl, waitMs);
        else launchEl();
        scheduleProgressLoop();
        updateRateBadge();
        return;
      }

      if (!buffer) return;
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.setValueAtTime(currentRate, when);
      src.connect(hpfNode);
      src.onended = function () {
        if (source !== src) return;
        source = null;
        activeMode = "none";
        playing = false;
        pausedBufSec = anchorSec;
        if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
        updateProgressUI();
      };
      src.start(when, playPos);
      source = src;
      activeMode = "buffer";
      startAudioSec = when;
      startPlayPos = playPos;
      playing = true;
      scheduleProgressLoop();
      updateRateBadge();
    }

    function stop(resetToAnchor) {
      if (playing) {
        pausedBufSec = resetToAnchor ? anchorSec : getRawPositionSec();
      } else if (resetToAnchor) {
        pausedBufSec = anchorSec;
      }
      stopSourceOnly();
      updateProgressUI();
    }

    function fadeOutAndStop(fadeSec, resetToAnchor) {
      if (!playing || !gainNode || !engine || !engine.ctx) {
        stop(resetToAnchor);
        return;
      }
      var durFade = clamp(fadeSec || 0.045, 0.015, 0.25);
      var t = engine.ctx.currentTime;
      try {
        gainNode.gain.cancelScheduledValues(t);
        gainNode.gain.setValueAtTime(gainNode.gain.value, t);
        gainNode.gain.linearRampToValueAtTime(0.0001, t + durFade);
      } catch (_) {}
      window.setTimeout(function () {
        stop(resetToAnchor);
        if (gainNode && engine && engine.ctx) {
          gainNode.gain.setValueAtTime(volume, engine.ctx.currentTime);
        }
      }, Math.round(durFade * 1000) + 12);
    }

    function load(audioBuf, name, detectedBpm, detectedAnchorSec, fileBlob) {
      stopSourceOnly();
      revokeFileUrl();
      buffer = audioBuf || null;
      durationSec = buffer ? buffer.duration : 0;
      if (fileBlob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        try { fileUrl = URL.createObjectURL(fileBlob); } catch (_) { fileUrl = null; }
      }
      fileName = name || "";
      baseBpm = (typeof detectedBpm === "number" && isFinite(detectedBpm) && detectedBpm >= 40)
        ? detectedBpm
        : (engine ? engine.bpm : 120);
      anchorSec = (durationSec > 0 && typeof detectedAnchorSec === "number" && isFinite(detectedAnchorSec))
        ? clamp(detectedAnchorSec, 0, Math.max(0, durationSec - 0.5))
        : 0;
      offsetMs = 0;
      muted = false;
      pausedBufSec = anchorSec;
      if (buffer || fileUrl) {
        ensureBus();
        if (gainNode && engine && engine.ctx) gainNode.gain.setTargetAtTime(volume, engine.ctx.currentTime, 0.01);
      }
      updateUI();
      if (typeof onTrackChanged === "function") onTrackChanged(Boolean(buffer || fileUrl));
    }

    function clear() {
      stopSourceOnly();
      revokeFileUrl();
      buffer = null;
      durationSec = 0;
      fileName = "";
      anchorSec = 0;
      offsetMs = 0;
      muted = false;
      pausedBufSec = 0;
      updateUI();
      if (typeof onTrackChanged === "function") onTrackChanged(false);
    }

    function updateBpmSync() {
      updateRateBadge();
      if ((!buffer && !fileUrl) || !playing || !engine || !engine.ctx) return;
      var nextRate = computeRate();
      var wantElement = shouldUseElementMode(nextRate);

      /* Seamlessly switch between sample-accurate Buffer mode (1.0x) and Pitch-Preserving Element mode (!=1.0x) */
      if ((wantElement && activeMode !== "element") || (!wantElement && activeMode === "element")) {
        var curRaw = getRawPositionSec();
        startAt(engine.ctx.currentTime + 0.015, curRaw);
        return;
      }

      var now = engine.ctx.currentTime;
      if (activeMode === "element" && audioEl) {
        currentRate = nextRate;
        audioEl.preservesPitch = keepPitch;
        if ("webkitPreservesPitch" in audioEl) audioEl.webkitPreservesPitch = keepPitch;
        if ("mozPreservesPitch" in audioEl) audioEl.mozPreservesPitch = keepPitch;
        audioEl.playbackRate = currentRate;
        return;
      }
      if (activeMode === "buffer" && source) {
        if (now >= startAudioSec) {
          startPlayPos = getSoundingPositionSec();
          startAudioSec = now;
        }
        currentRate = nextRate;
        try {
          source.playbackRate.cancelScheduledValues(0);
          source.playbackRate.setValueAtTime(currentRate, Math.max(now, startAudioSec));
        } catch (_) {}
      }
    }

    function nudgeOffsetMs(deltaMs) {
      if (!buffer && !fileUrl) return;
      var curRaw = getRawPositionSec();
      offsetMs = clamp(offsetMs + deltaMs, -2000, 2000);
      if (playing && engine && engine.ctx) {
        startAt(engine.ctx.currentTime + 0.01, curRaw);
      }
      updateUI();
    }

    function updateRateBadge() {
      var rateBtn = document.getElementById("btn-backing-rate");
      var pitchBtn = document.getElementById("btn-backing-pitch");
      var isEn = getLang() === "en";
      var r = computeRate();
      if (rateBtn) {
        rateBtn.classList.toggle("is-active", followBpm);
        rateBtn.setAttribute("aria-pressed", followBpm ? "true" : "false");
        rateBtn.textContent = followBpm
          ? ((isEn ? "Sync " : "同步 ") + Math.round(r * 100) + "%")
          : (isEn ? "Orig 100%" : "原速 100%");
      }
      if (pitchBtn) {
        pitchBtn.classList.toggle("is-active", keepPitch);
        pitchBtn.setAttribute("aria-pressed", keepPitch ? "true" : "false");
        pitchBtn.textContent = (typeof t === "function" && t("backingPitchBtn"))
          || (isEn ? "Pitch Lock" : "鎖定音高");
      }
    }

    function updateProgressUI() {
      var seek = document.getElementById("backing-seek");
      var tm = document.getElementById("backing-time");
      var dur = durationSec || (buffer ? buffer.duration : 0);
      if (!dur) return;
      var pos = getRawPositionSec();
      if (seek && !isSeeking) {
        seek.value = String(Math.round((pos / Math.max(0.01, dur)) * 1000));
      }
      if (tm) tm.textContent = fmtTime(pos) + " / " + fmtTime(dur);
    }

    function scheduleProgressLoop() {
      if (rafId || !playing) return;
      function tick() {
        rafId = 0;
        if (!playing || (!buffer && !fileUrl)) return;
        updateProgressUI();
        rafId = window.requestAnimationFrame(tick);
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function updateUI() {
      var bar = document.getElementById("backing-bar");
      var hasAny = Boolean(buffer || fileUrl);
      if (bar) bar.hidden = !hasAny;
      if (!hasAny) return;
      var nm = document.getElementById("backing-name");
      if (nm) nm.textContent = fileName;
      var offEl = document.getElementById("backing-offset");
      if (offEl) offEl.textContent = (offsetMs >= 0 ? "+" : "") + offsetMs + "ms";
      var lpfBtn = document.getElementById("btn-backing-hpf");
      if (lpfBtn) {
        lpfBtn.classList.toggle("is-active", lowCutOn);
        lpfBtn.setAttribute("aria-pressed", lowCutOn ? "true" : "false");
      }
      var muteBtn = document.getElementById("btn-backing-mute");
      if (muteBtn) {
        var isEn = getLang() === "en";
        muteBtn.classList.toggle("is-active", muted);
        muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
        muteBtn.textContent = muted
          ? (isEn ? "Drums Solo" : "鼓組獨奏")
          : (isEn ? "Mute Track" : "靜音原曲");
      }
      updateRateBadge();
      updateProgressUI();
    }

    function bindUI() {
      var volEl = document.getElementById("backing-vol");
      if (volEl) {
        volEl.addEventListener("input", function () {
          volume = clamp((Number(volEl.value) || 0) / 100, 0, 1);
          if (volume > 0 && muted) {
            muted = false;
            updateUI();
          }
          if (gainNode && engine && engine.ctx) {
            gainNode.gain.setTargetAtTime(muted ? 0 : volume, engine.ctx.currentTime, 0.02);
          }
        });
      }
      var muteBtn = document.getElementById("btn-backing-mute");
      if (muteBtn) {
        muteBtn.addEventListener("click", function () {
          muted = !muted;
          if (gainNode && engine && engine.ctx) {
            gainNode.gain.setTargetAtTime(muted ? 0 : volume, engine.ctx.currentTime, 0.025);
          }
          updateUI();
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
        });
      }
      var pitchBtn = document.getElementById("btn-backing-pitch");
      if (pitchBtn) {
        pitchBtn.addEventListener("click", function () {
          keepPitch = !keepPitch;
          updateBpmSync();
        });
      }
      var seek = document.getElementById("backing-seek");
      if (seek) {
        var beginSeek = function () { isSeeking = true; };
        var endSeek = function () { isSeeking = false; };
        seek.addEventListener("pointerdown", beginSeek);
        seek.addEventListener("touchstart", beginSeek, { passive: true });
        seek.addEventListener("mousedown", beginSeek);
        seek.addEventListener("pointerup", endSeek);
        seek.addEventListener("touchend", endSeek);
        seek.addEventListener("mouseup", endSeek);
        seek.addEventListener("change", endSeek);
        seek.addEventListener("blur", endSeek);
        seek.addEventListener("input", function () {
          var dur = durationSec || (buffer ? buffer.duration : 0);
          if (!dur) return;
          var targetSec = (Number(seek.value) / 1000) * dur;
          pausedBufSec = clamp(targetSec, 0, dur);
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
      fadeOutAndStop: fadeOutAndStop,
      updateBpmSync: updateBpmSync,
      updateUI: updateUI,
      getResumeSync: getResumeSync,
      hasTrack: function () { return Boolean(buffer || fileUrl); },
      isPlaying: function () { return playing; },
      isKeepPitch: function () { return keepPitch; },
      getActiveMode: function () { return activeMode; },
      getAnchorSec: function () { return anchorSec; },
      getOutputNode: function () { return outputNode; },
      setAnchorSec: function (sec) {
        var dur = durationSec || (buffer ? buffer.duration : 0);
        if (isFinite(sec) && sec >= 0 && dur > 0) anchorSec = clamp(sec, 0, Math.max(0, dur - 0.5));
      },
      setBaseBpm: function (b) {
        if (isFinite(b) && b >= 40) {
          baseBpm = b;
          updateBpmSync();
        }
      }
    };
  }

  global.PocketBackingTrack = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
