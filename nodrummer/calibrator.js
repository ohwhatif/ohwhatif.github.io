/* ============================================================================
 * PocketCalibrator — Hardware Latency Persistence, 3-Ping Acoustic Calibrator
 *                    & 8-Tap Rhythm-Game Headphone/Bluetooth Calibrator
 * ============================================================================
 * Clean, self-contained calibration module with:
 *   - Monotonic generation token (calGen) so cancelled async mic calls NEVER leak
 *   - Dedicated master GainNode for 8-Tap clicks so cancel() silences audio immediately
 *   - Audible visual latency helper (syncVisualLatency) for LED/playhead lockstep
 * ============================================================================ */
(function (global) {
  "use strict";

  var OUTPUT_PRESETS = {
    speaker: 85,     /* Built-in phone/laptop speaker round-trip default (ms) */
    wired: 45,       /* Wired headphones/aux default (ms) */
    bluetooth: 215   /* Bluetooth A2DP headphones/speaker default (ms) */
  };

  var LATENCY_BOUNDS = { minMs: 15, maxMs: 420 };
  var PING_CFG = {
    leadSec: 0.38,
    spacingSec: 0.42,
    recordMs: 1680,
    minLagSec: 0.015,
    maxLagSec: 0.400,
    minSnr: 4.2
  };
  var TAP_CFG = {
    beatSec: 0.60,       /* Crisp 100 BPM */
    leadSec: 0.45,
    count: 8,
    minTapGapSec: 0.22,  /* Ignore accidental double-bounce <220ms */
    minDiffSec: -0.090,
    maxDiffSec: 0.460
  };

  function create(deps) {
    var engine = deps.engine;
    var getLang = deps.getLang;
    var t = deps.t;
    var setStatus = deps.setStatus;
    var setAudioSessionType = deps.setAudioSessionType;
    var bindAudioContextResilience = deps.bindAudioContextResilience;
    var ensureWorkletLoaded = deps.ensureWorkletLoaded;
    var stopAllBeforeCal = deps.stopAllBeforeCal;
    var isMicStarting = deps.isMicStarting;
    var getMicCaptureInfo = deps.getMicCaptureInfo;
    var onTapRipple = deps.onTapRipple;
    var onOutputModeLiveShift = deps.onOutputModeLiveShift;

    var outputMode = "speaker";
    var calibratedLatencyMs = null;
    var sessionMeasuredTauSec = null;
    var autoTauSamples = [];

    var pingActive = false;
    var pingGen = 0;
    var pingCleanupFn = null;

    var tapState = null;
    var tapGen = 0;

    function latencyKeyFor(mode) {
      return "pd_latency_" + (OUTPUT_PRESETS[mode] ? mode : "speaker");
    }

    function readSavedLatencyFor(mode) {
      try {
        var raw = window.localStorage.getItem(latencyKeyFor(mode));
        if (raw !== null && raw !== "") {
          var n = Number(raw);
          if (isFinite(n) && n >= LATENCY_BOUNDS.minMs && n <= LATENCY_BOUNDS.maxMs) {
            return Math.round(n);
          }
        }
      } catch (_) {}
      return null;
    }

    /* Load remembered hardware calibration from localStorage (per output mode!) */
    try {
      var savedMode = window.localStorage.getItem("pd_output_mode");
      if (savedMode && OUTPUT_PRESETS[savedMode]) outputMode = savedMode;
      calibratedLatencyMs = readSavedLatencyFor(outputMode);
      /* One-time migration from legacy single-slot pd_latency_ms key */
      if (calibratedLatencyMs === null) {
        var legacyMs = window.localStorage.getItem("pd_latency_ms");
        if (legacyMs !== null && legacyMs !== "") {
          var ln = Number(legacyMs);
          if (isFinite(ln) && ln >= LATENCY_BOUNDS.minMs && ln <= LATENCY_BOUNDS.maxMs) {
            calibratedLatencyMs = Math.round(ln);
            window.localStorage.setItem(latencyKeyFor(outputMode), String(calibratedLatencyMs));
          }
        }
      }
    } catch (_) {}

    function clampMs(ms) {
      return Math.max(LATENCY_BOUNDS.minMs, Math.min(LATENCY_BOUNDS.maxMs, Math.round(ms)));
    }

    function getEffectiveLatencyMs() {
      if (typeof calibratedLatencyMs === "number" && isFinite(calibratedLatencyMs)) {
        return clampMs(calibratedLatencyMs);
      }
      if (outputMode === "speaker" && typeof sessionMeasuredTauSec === "number" && isFinite(sessionMeasuredTauSec)) {
        return Math.max(25, Math.min(260, Math.round(sessionMeasuredTauSec * 1000)));
      }
      var presetMs = OUTPUT_PRESETS[outputMode] || OUTPUT_PRESETS.speaker;
      var outLat = (engine && engine.ctx && typeof engine.ctx.outputLatency === "number" && isFinite(engine.ctx.outputLatency))
        ? engine.ctx.outputLatency
        : 0;
      var baseLat = (engine && engine.ctx && typeof engine.ctx.baseLatency === "number" && isFinite(engine.ctx.baseLatency))
        ? engine.ctx.baseLatency
        : 0.012;
      var micInfo = getMicCaptureInfo ? getMicCaptureInfo() : { usingWorklet: true, sampleRate: 44100 };
      var micBufSec = (micInfo.usingWorklet ? 512 : 4096) / Math.max(16000, micInfo.sampleRate || 44100);
      if (outLat > 0.015) {
        var hwMs = Math.round((outLat + baseLat + micBufSec) * 1000);
        var floorMs = outputMode === "bluetooth" ? 185 : (outputMode === "wired" ? 30 : 65);
        return Math.max(floorMs, Math.min(LATENCY_BOUNDS.maxMs, hwMs));
      }
      return presetMs;
    }

    function estimateIoLatencySec() {
      return Math.max(0.015, Math.min(0.42, getEffectiveLatencyMs() / 1000));
    }

    function syncVisualLatency() {
      if (!engine || typeof engine.setVisualLatencySec !== "function") return;
      var totalMs = getEffectiveLatencyMs();
      /* Round-trip = tau_in + tau_out; visuals only wait for output-side speaker/BT delay minus ~14ms frame */
      var outFrac = outputMode === "bluetooth" ? 0.88 : (outputMode === "wired" ? 0.45 : 0.65);
      var visSec = Math.max(0, (totalMs * outFrac - 14) / 1000);
      engine.setVisualLatencySec(visSec);
    }

    function updateUI() {
      var ms = getEffectiveLatencyMs();
      syncVisualLatency();
      var isEn = getLang() === "en";
      var pill = document.getElementById("tune-ms-pill");
      if (pill) pill.textContent = ms + "ms";
      var readout = document.getElementById("tune-latency-readout");
      if (readout) readout.textContent = isEn ? ("Offset " + ms + "ms") : ("補償 " + ms + "ms");

      var btns = document.querySelectorAll(".out-mode-btn[data-outmode]");
      for (var i = 0; i < btns.length; i += 1) {
        var active = btns[i].getAttribute("data-outmode") === outputMode;
        btns[i].classList.toggle("is-active", active);
        btns[i].setAttribute("aria-pressed", active ? "true" : "false");
      }

      var pingBtn = document.getElementById("btn-ping-cal");
      if (pingBtn) {
        pingBtn.classList.toggle("is-calibrating", pingActive);
        pingBtn.textContent = pingActive ? t("pingCalRunning") : t("pingCalBtn");
      }

      var tapBtn = document.getElementById("btn-tap-cal");
      if (tapBtn) {
        var activeTap = Boolean(tapState && tapState.active);
        tapBtn.classList.toggle("is-tapping", activeTap);
        tapBtn.textContent = activeTap
          ? t("tapCalRunning", { n: tapState.taps.length })
          : t("tapCalBtn");
      }
    }

    function persistLatencyMs(ms) {
      var key = latencyKeyFor(outputMode);
      if (ms === null) {
        calibratedLatencyMs = null;
        try { window.localStorage.removeItem(key); } catch (_) {}
      } else {
        calibratedLatencyMs = clampMs(ms);
        try { window.localStorage.setItem(key, String(calibratedLatencyMs)); } catch (_) {}
      }
      updateUI();
    }

    function setOutputMode(mode, applyLive) {
      if (!OUTPUT_PRESETS[mode]) return;
      var oldMs = getEffectiveLatencyMs();
      outputMode = mode;
      /* Restore this device mode's saved calibration (never wipe other modes!) */
      calibratedLatencyMs = readSavedLatencyFor(mode);
      sessionMeasuredTauSec = null;
      autoTauSamples = [];
      try {
        window.localStorage.setItem("pd_output_mode", mode);
      } catch (_) {}
      var newMs = getEffectiveLatencyMs();
      updateUI();
      if (applyLive && onOutputModeLiveShift && Math.abs(newMs - oldMs) >= 5) {
        onOutputModeLiveShift(-(newMs - oldMs) / 1000);
      }
      if (applyLive) {
        var nameZh = mode === "bluetooth" ? "藍牙" : (mode === "wired" ? "有線耳機" : "內建喇叭");
        var nameEn = mode === "bluetooth" ? "Bluetooth" : (mode === "wired" ? "Wired Headphones" : "Speaker");
        var remembered = calibratedLatencyMs !== null;
        setStatus(getLang() === "en"
          ? ("Switched output to " + nameEn + " (" + newMs + "ms" + (remembered ? " saved" : " default") + ").")
          : ("輸出已切換為" + nameZh + "（延遲補償 " + newMs + "ms" + (remembered ? "，沿用上次校準" : "，預設值") + "）。"));
      }
    }

    /* CUJ-10 Auto-Persist: once 3 high-confidence LiveSync echo measurements agree within ±10ms, remember it */
    function recordLiveSyncTau(tauMs, echoCorr) {
      if (echoCorr < 0.48 || tauMs < 20 || tauMs > 420) return;
      sessionMeasuredTauSec = tauMs / 1000;
      if (calibratedLatencyMs === null && outputMode === "speaker") {
        updateUI();
        if (echoCorr >= 0.55) {
          autoTauSamples.push(tauMs);
          if (autoTauSamples.length > 3) autoTauSamples.shift();
          if (autoTauSamples.length === 3) {
            var sorted = autoTauSamples.slice().sort(function (a, b) { return a - b; });
            if (sorted[2] - sorted[0] <= 10) persistLatencyMs(sorted[1]);
          }
        }
      }
    }

    function resetSessionSamples() {
      autoTauSamples = [];
    }

    /* ---- 3-Ping Acoustic Round-Trip Calibrator ---- */
    function cancelPingCalibration() {
      pingGen += 1;
      if (pingCleanupFn) {
        var fn = pingCleanupFn;
        pingCleanupFn = null;
        fn();
      }
      if (pingActive) {
        pingActive = false;
        updateUI();
      }
    }

    function runPingCalibration() {
      if (pingActive || (isMicStarting && isMicStarting())) return;
      cancelTapCalibration(false);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus(t("statusMicError"));
        return;
      }
      if (stopAllBeforeCal) stopAllBeforeCal();
      var myGen = ++pingGen;
      pingActive = true;
      updateUI();
      setStatus(getLang() === "en"
        ? "Measuring speaker-to-mic latency (3 calibration clicks, ~1.4s)…"
        : "正在播放 3 聲校準點擊音，實測本機喇叭延遲（約 1.4 秒，請保持安靜）…");

      setAudioSessionType("play-and-record");
      var streamP = navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      }).catch(function (err) {
        if (err && (err.name === "NotAllowedError" || err.name === "SecurityError" || err.name === "NotFoundError")) throw err;
        return navigator.mediaDevices.getUserMedia({ audio: true });
      });

      var ctxP = engine.ensureContext().then(function () {
        bindAudioContextResilience();
        return ensureWorkletLoaded();
      });

      Promise.all([ctxP, streamP]).then(function (pair) {
        var useWorklet = pair[0];
        var stream = pair[1];
        if (myGen !== pingGen) {
          /* Aborted while waiting for mic permission: immediately close stream! */
          var abortedTracks = stream.getTracks();
          for (var at = 0; at < abortedTracks.length; at += 1) abortedTracks[at].stop();
          return;
        }
        /* P0-2 iOS Safari fix: permission modal interrupts AudioContext; resume explicitly after getUserMedia resolves! */
        var resumeP = (engine.ctx && engine.ctx.state !== "running")
          ? engine.ctx.resume().catch(function () {})
          : Promise.resolve();
        return resumeP.then(function () {
          if (myGen !== pingGen) {
            var aborted2 = stream.getTracks();
            for (var at2 = 0; at2 < aborted2.length; at2 += 1) aborted2[at2].stop();
            return;
          }

          var ctx = engine.ctx;
          var sr = ctx.sampleRate || 44100;
          var chunks = [];
          var totalSamp = 0;
          var firstStartSec = null;

          var src = ctx.createMediaStreamSource(stream);
          var silent = ctx.createGain();
          silent.gain.value = 0;
          var pingBus = ctx.createGain();
          pingBus.gain.value = 1.0;
          pingBus.connect(ctx.destination);
          var proc;

          function pushRec(pcm, endTime) {
            if (firstStartSec === null) {
              var tEnd = (typeof endTime === "number" && isFinite(endTime)) ? endTime : ctx.currentTime;
              firstStartSec = tEnd - pcm.length / sr;
            }
            chunks.push(new Float32Array(pcm));
            totalSamp += pcm.length;
          }

          if (useWorklet) {
            proc = new AudioWorkletNode(ctx, "nodrummer-mic-capture", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
            proc.port.onmessage = function (ev) {
              var d = ev && ev.data;
              if (!d) return;
              if (d.pcm) pushRec(d.pcm, d.endTime);
              else pushRec(d, null);
            };
          } else {
            proc = ctx.createScriptProcessor(2048, 1, 1);
            proc.onaudioprocess = function (ev) {
              pushRec(new Float32Array(ev.inputBuffer.getChannelData(0)), ctx.currentTime);
            };
          }

          src.connect(proc);
          proc.connect(silent);
          silent.connect(ctx.destination);

          var t0 = ctx.currentTime + PING_CFG.leadSec;
          var pingTimes = [t0, t0 + PING_CFG.spacingSec, t0 + PING_CFG.spacingSec * 2];
          for (var pi = 0; pi < pingTimes.length; pi += 1) {
            var tp = pingTimes[pi];
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(2200, tp);
            osc.frequency.exponentialRampToValueAtTime(1250, tp + 0.006);
            g.gain.setValueAtTime(0.0001, tp);
            g.gain.linearRampToValueAtTime(0.55, tp + 0.001);
            g.gain.exponentialRampToValueAtTime(0.0001, tp + 0.012);
            osc.connect(g);
            g.connect(pingBus);
            osc.start(tp);
            osc.stop(tp + 0.018);
          }

          var doneTimer = 0;
          function teardownPingAudio() {
            if (doneTimer) { window.clearTimeout(doneTimer); doneTimer = 0; }
            try { pingBus.disconnect(); } catch (_) {}
            try {
              if (proc.port) {
                proc.port.postMessage({ stop: true });
                proc.port.onmessage = null;
              }
            } catch (_) {}
            try { proc.disconnect(); } catch (_) {}
            try { src.disconnect(); } catch (_) {}
            try { silent.disconnect(); } catch (_) {}
            var tracks = stream.getTracks();
            for (var ti = 0; ti < tracks.length; ti += 1) tracks[ti].stop();
            setAudioSessionType("playback");
          }
          pingCleanupFn = teardownPingAudio;

          doneTimer = window.setTimeout(function () {
            doneTimer = 0;
            pingCleanupFn = null;
            teardownPingAudio();
            pingActive = false;
            if (myGen !== pingGen) return;

            if (firstStartSec === null || totalSamp < sr * 0.8) {
              updateUI();
              setStatus(t("statusMicError"));
              return;
            }

            var rec = new Float32Array(totalSamp);
            var pos = 0;
            for (var ci = 0; ci < chunks.length; ci += 1) {
              rec.set(chunks[ci], pos);
              pos += chunks[ci].length;
            }

            /* 2ms high-pass onset envelope (500Hz = 2ms precision) */
            var hop = Math.max(32, Math.round(sr * 0.002));
            var nEnv = Math.floor((totalSamp - 1) / hop);
            var env = new Float32Array(nEnv);
            for (var f = 0; f < nEnv; f += 1) {
              var s0 = f * hop + 1;
              var sq = 0;
              for (var j = 0; j < hop; j += 1) {
                var d = rec[s0 + j] - rec[s0 + j - 1];
                sq += d * d;
              }
              env[f] = Math.sqrt(sq / hop);
            }

            var minLagF = Math.round(PING_CFG.minLagSec / (hop / sr));
            var maxLagF = Math.round(PING_CFG.maxLagSec / (hop / sr));
            var span = maxLagF - minLagF + 1;
            var stack = new Float32Array(span);
            var validPings = 0;
            for (var p2 = 0; p2 < pingTimes.length; p2 += 1) {
              var fBase = Math.round((pingTimes[p2] - firstStartSec) / (hop / sr));
              if (fBase < 0 || fBase + maxLagF >= nEnv) continue;
              validPings += 1;
              for (var li = 0; li < span; li += 1) stack[li] += env[fBase + minLagF + li];
            }

            var bestIdx = 0, bestVal = -1;
            var sorted = Array.prototype.slice.call(stack).sort(function (a, b) { return a - b; });
            var med = sorted[Math.floor(sorted.length * 0.5)] || 1e-6;
            for (var si = 0; si < span; si += 1) {
              if (stack[si] > bestVal) { bestVal = stack[si]; bestIdx = si; }
            }
            var onsetIdx = bestIdx;
            for (var bk = Math.max(0, bestIdx - 4); bk <= bestIdx; bk += 1) {
              if (stack[bk] >= bestVal * 0.45) { onsetIdx = bk; break; }
            }

            var snr = bestVal / (med + 1e-7);
            var consistentHits = 0;
            for (var p3 = 0; p3 < pingTimes.length; p3 += 1) {
              var fB = Math.round((pingTimes[p3] - firstStartSec) / (hop / sr));
              if (fB < 0 || fB + maxLagF >= nEnv) continue;
              var pSlice = [];
              for (var l3 = 0; l3 < span; l3 += 1) pSlice.push(env[fB + minLagF + l3]);
              pSlice.sort(function (a, b) { return a - b; });
              var pMed = pSlice[Math.floor(pSlice.length * 0.5)] || 1e-6;
              var localMax = 0;
              for (var w = Math.max(0, bestIdx - 4); w <= Math.min(span - 1, bestIdx + 4); w += 1) {
                var v = env[fB + minLagF + w];
                if (v > localMax) localMax = v;
              }
              if (localMax >= pMed * 3.0) consistentHits += 1;
            }

            if (validPings >= 2 && snr >= PING_CFG.minSnr && consistentHits >= 2) {
              var measuredMs = clampMs((minLagF + onsetIdx) * (hop / sr) * 1000);
              /* P1-6 fix: ALWAYS preserve the user's selected outputMode slot instead of hijacking it! */
              persistLatencyMs(measuredMs);
              var modeName = outputMode === "bluetooth" ? "Bluetooth" : (outputMode === "wired" ? "Wired Headphones" : "Speaker");
              setStatus(getLang() === "en"
                ? ("Measured " + modeName + " latency: " + measuredMs + "ms (saved for future sessions).")
                : ("量測完成：此輸出延遲為 " + measuredMs + "ms，已儲存並自動補償。"));
            } else {
              updateUI();
              setStatus(getLang() === "en"
                ? "Couldn't detect the calibration clicks (wearing headphones?). Use 'Tap Cal' next to it—works great on AirPods and Bluetooth."
                : "未偵測到校準點擊音（若正配戴耳機，請改用「聽拍校準」進行手動對拍）。");
            }
          }, PING_CFG.recordMs);
        });
      }).catch(function () {
        if (myGen !== pingGen) return;
        setAudioSessionType("playback");
        pingActive = false;
        updateUI();
        setStatus(t("statusMicError"));
      });
    }

    /* ---- 8-Tap Rhythm-Game Headphone/Bluetooth Calibrator ---- */
    function cancelTapCalibration(announce) {
      tapGen += 1;
      if (!tapState) return;
      if (tapState.timers) {
        for (var i = 0; i < tapState.timers.length; i += 1) window.clearTimeout(tapState.timers[i]);
      }
      if (tapState.endTimer) window.clearTimeout(tapState.endTimer);
      /* Immediately silence all scheduled click oscillators on cancel! */
      if (tapState.busGain) {
        try {
          if (engine.ctx) tapState.busGain.gain.setValueAtTime(0, engine.ctx.currentTime);
          tapState.busGain.disconnect();
        } catch (_) {}
      }
      if (tapState.oscs) {
        for (var oi = 0; oi < tapState.oscs.length; oi += 1) {
          try { tapState.oscs[oi].stop(); } catch (_) {}
        }
      }
      tapState = null;
      var tapBtn = document.getElementById("btn-tap-cal");
      if (tapBtn) tapBtn.classList.remove("is-tapping", "is-pulse");
      updateUI();
      if (announce) {
        setStatus(getLang() === "en" ? "Tap calibration canceled." : "已取消聽拍校準。");
      }
    }

    function finishTapCalibration() {
      var st = tapState;
      if (!st) return;
      var clicks = st.clickTimes;
      var taps = st.taps.slice();
      cancelTapCalibration(false);

      var diffs = [];
      for (var i = 0; i < taps.length; i += 1) {
        var tt = taps[i];
        var bestD = null;
        for (var c = 0; c < clicks.length; c += 1) {
          var d = tt - clicks[c];
          if (d >= TAP_CFG.minDiffSec && d <= TAP_CFG.maxDiffSec) {
            if (bestD === null || Math.abs(d - 0.14) < Math.abs(bestD - 0.14)) bestD = d;
          }
        }
        if (bestD !== null) diffs.push(bestD * 1000);
      }

      if (diffs.length >= 5) diffs.shift(); /* Drop 1st warmup tap */
      if (diffs.length >= 4) {
        diffs.sort(function (a, b) { return a - b; });
        var mid = diffs.length >> 1;
        var medMs = (diffs.length % 2 === 1) ? diffs[mid] : 0.5 * (diffs[mid - 1] + diffs[mid]);
        var measuredMs = clampMs(medMs);
        /* P1-6 fix: save into the user's chosen outputMode slot without silently flipping modes */
        persistLatencyMs(measuredMs);
        var modeName = outputMode === "bluetooth" ? "Bluetooth" : (outputMode === "wired" ? "Wired Headphones" : "Speaker");
        setStatus(getLang() === "en"
          ? ("Saved " + measuredMs + "ms latency offset for " + modeName + ".")
          : ("校準完成：已為此輸出儲存 " + measuredMs + "ms 延遲補償。"));
      } else {
        setStatus(getLang() === "en"
          ? "Need at least 4 taps on the beat—run 'Tap Cal' again and tap along with the clicks."
          : "有效敲擊不足 4 下，請再次點選「聽拍校準」並隨點擊音敲擊。");
      }
    }

    function handleTapPress() {
      if (!tapState || !tapState.active || !engine.ctx) return false;
      var tNow = engine.ctx.currentTime;
      if (tapState.taps.length && (tNow - tapState.taps[tapState.taps.length - 1]) < TAP_CFG.minTapGapSec) {
        return true;
      }
      tapState.taps.push(tNow);
      if (onTapRipple) onTapRipple();
      updateUI();
      if (tapState.taps.length >= TAP_CFG.count) finishTapCalibration();
      return true;
    }

    function runTapCalibration() {
      if (tapState && tapState.active) {
        handleTapPress();
        return;
      }
      if (pingActive || (isMicStarting && isMicStarting())) return;
      if (stopAllBeforeCal) stopAllBeforeCal();
      var myTapGen = ++tapGen;
      setAudioSessionType("playback");

      engine.ensureContext().then(function () {
        if (myTapGen !== tapGen) return;
        bindAudioContextResilience();
        var ctx = engine.ctx;
        var t0 = ctx.currentTime + TAP_CFG.leadSec;
        var clicks = [];
        var timers = [];
        var oscs = [];
        var busGain = ctx.createGain();
        busGain.gain.value = 1.0;
        busGain.connect(ctx.destination);
        var tapBtn = document.getElementById("btn-tap-cal");

        for (var k = 0; k < TAP_CFG.count; k += 1) {
          var tk = t0 + k * TAP_CFG.beatSec;
          clicks.push(tk);
          var osc = ctx.createOscillator();
          var g = ctx.createGain();
          var isAccent = (k % 4 === 0);
          osc.type = "triangle";
          osc.frequency.setValueAtTime(isAccent ? 1850 : 1280, tk);
          osc.frequency.exponentialRampToValueAtTime(isAccent ? 1100 : 820, tk + 0.012);
          g.gain.setValueAtTime(0.0001, tk);
          g.gain.linearRampToValueAtTime(isAccent ? 0.58 : 0.40, tk + 0.0015);
          g.gain.exponentialRampToValueAtTime(0.0001, tk + 0.022);
          osc.connect(g);
          g.connect(busGain);
          osc.start(tk);
          osc.stop(tk + 0.028);
          oscs.push(osc);

          (function (delayMs) {
            timers.push(window.setTimeout(function () {
              if (!tapState || !tapState.active || !tapBtn) return;
              tapBtn.classList.add("is-pulse");
              window.setTimeout(function () {
                if (tapBtn) tapBtn.classList.remove("is-pulse");
              }, 130);
            }, Math.max(0, delayMs)));
          })(Math.round((tk - ctx.currentTime) * 1000));
        }

        var endTimer = window.setTimeout(function () {
          finishTapCalibration();
        }, Math.round(((t0 + TAP_CFG.count * TAP_CFG.beatSec + 0.55) - ctx.currentTime) * 1000));

        tapState = {
          active: true,
          clickTimes: clicks,
          taps: [],
          timers: timers,
          oscs: oscs,
          busGain: busGain,
          endTimer: endTimer
        };
        updateUI();
        setStatus(getLang() === "en"
          ? "Listen to the 8 calibration clicks and tap this button (or press Space) on each beat."
          : "請聆聽 8 聲校準點擊音，隨拍連點「隨拍敲擊」（或按空白鍵）8 下。");
      }).catch(function () {});
    }

    return {
      getOutputMode: function () { return outputMode; },
      setOutputMode: setOutputMode,
      getEffectiveLatencyMs: getEffectiveLatencyMs,
      estimateIoLatencySec: estimateIoLatencySec,
      persistLatencyMs: persistLatencyMs,
      recordLiveSyncTau: recordLiveSyncTau,
      resetSessionSamples: resetSessionSamples,
      updateUI: updateUI,
      isPingActive: function () { return pingActive; },
      isTapActive: function () { return Boolean(tapState && tapState.active); },
      runPingCalibration: runPingCalibration,
      cancelPingCalibration: cancelPingCalibration,
      runTapCalibration: runTapCalibration,
      handleTapPress: handleTapPress,
      cancelTapCalibration: cancelTapCalibration
    };
  }

  global.PocketCalibrator = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
