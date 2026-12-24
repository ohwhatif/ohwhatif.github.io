/* ============================================================================
 * PocketStageView — 60fps Smoked-Glass Rhythm Stage, Mic Meter & Sync Scope
 * ============================================================================
 * Pure visual rendering & HUD module: zero audio capture, zero calibration math.
 * Reads explicit `drumErrMs` (+ = drum late / right, - = drum early / left)
 * directly from PocketLiveSync telemetry.
 * ============================================================================ */
(function (global) {
  "use strict";

  var METER_CFG = {
    lowPeakDead: 0.0016,     /* Always too quiet below this peak */
    lowPeakBoosted: 0.0045,  /* Too quiet if still below this even after >=12x preamp boost */
    lowBoostMinGain: 12.0,
    hotPeak: 0.78,
    scopeMaxMs: 120,         /* ±120ms full scale on visual phase radar */
    lockedBandMs: 20,        /* Emerald locked zone: |drumErrMs| <= 20ms */
    nudgingBandMs: 50        /* Amber auto-pulling zone: 21..50ms */
  };

  function create(deps) {
    var engine = deps.engine;
    var liveSync = deps.liveSync;
    var getTelemetry = deps.getTelemetry;
    var onStepEdited = deps.onStepEdited;
    var i18n = deps.i18n;
    var getLang = deps.getLang;
    var t = deps.t;
    var getSelectedGroove = deps.getSelectedGroove;
    var getGrooves = deps.getGrooves;
    var isListening = deps.isListening;
    var isLiveFollowing = deps.isLiveFollowing;
    var liveWaveData = deps.liveWaveData;

    var waveRaf = 0;
    var beatThumpTimer = 0;
    var drumPulseTimer = 0;

    var state = {
      step: -1,
      totalSteps: 16,
      lastStepMs: 0,
      stepDurMs: 150,
      fillActive: false,
      kickPulse: 0,
      snarePulse: 0,
      hatPulse: 0,
      rimPulse: 0,
      crashPulse: 0,
      barCount: 0,
      ripples: []
    };

    function updateHud() {
      var groove = getSelectedGroove();
      var lang = getLang();
      var gEl = document.getElementById("stage-groove-name");
      var kEl = document.getElementById("stage-kit-chip");
      var mEl = document.getElementById("stage-mode-chip");
      var bEl = document.getElementById("stage-bar-chip");
      var rEl = document.getElementById("btn-reset-edits");

      if (gEl && groove) gEl.textContent = (groove.name && groove.name[lang]) || groove.id;
      if (kEl) kEl.textContent = i18n.getKitLabel(engine.kit, lang);
      var miniG = document.getElementById("mini-groove");
      if (miniG && groove) miniG.textContent = (groove.name && groove.name[lang]) || groove.id;
      var miniMeta = document.getElementById("mini-meta");
      if (miniMeta && groove) {
        miniMeta.textContent = i18n.getKitLabel(engine.kit, lang) + " · " + engine.bpm + " BPM";
      }
      if (mEl) {
        if (engine.breakMuted && engine.isPlaying) {
          mEl.hidden = false;
          mEl.textContent = getLang() === "en" ? "BREAK" : "留白";
        } else {
          mEl.hidden = !engine.topperMode;
          mEl.textContent = t("topperBtn");
        }
      }
      if (bEl) {
        if (engine.isPlaying && state.barCount > 0) {
          var mod8 = ((state.barCount - 1) % 8) + 1;
          var isFillBar = Boolean(state.fillActive || (engine.autoFillEnabled && mod8 === 8));
          bEl.hidden = false;
          bEl.classList.toggle("is-fill-bar", isFillBar);
          bEl.textContent = isFillBar ? ("BAR " + mod8 + "/8 · FILL") : ("BAR " + mod8 + "/8");
        } else {
          bEl.hidden = true;
          bEl.classList.remove("is-fill-bar");
        }
      }
      if (rEl) rEl.hidden = !(engine.hasStepOverrides && engine.hasStepOverrides());
    }

    function updateLockMeter(visible, stageText, readoutText, pct) {
      var meter = document.getElementById("lock-meter");
      var stage = document.getElementById("lock-stage");
      var readout = document.getElementById("lock-live-readout");
      var fill = document.getElementById("lock-fill");
      var track = document.getElementById("lock-track");
      if (!meter) return;
      meter.hidden = !visible;
      if (!visible) return;
      if (stage) stage.textContent = stageText;
      if (readout) readout.textContent = readoutText;
      var clamped = Math.max(0, Math.min(100, Math.round(pct || 0)));
      if (fill) fill.style.width = clamped + "%";
      if (track) track.setAttribute("aria-valuenow", String(clamped));
    }

    function updateMicMeter(peak, gain) {
      var row = document.getElementById("mic-level-row");
      var lbl = document.getElementById("mic-level-label");
      var fill = document.getElementById("mic-level-fill");
      var badge = document.getElementById("mic-gain-badge");
      if (!row) return;
      row.classList.remove("is-low", "is-good", "is-hot");
      var pk = isFinite(peak) ? peak : 0;
      var gNow = isFinite(gain) ? gain : 4.0;
      var pct = Math.max(4, Math.min(100, Math.round(Math.pow(Math.min(1, pk / 0.28), 0.46) * 100)));
      if (fill) fill.style.width = pct + "%";
      if (badge) badge.textContent = gNow.toFixed(1) + "×";

      var isTrulyQuiet = pk < METER_CFG.lowPeakDead || (pk < METER_CFG.lowPeakBoosted && gNow >= METER_CFG.lowBoostMinGain);
      if (isTrulyQuiet) {
        row.classList.add("is-low");
        if (lbl) lbl.textContent = t("micLow");
      } else if (pk > METER_CFG.hotPeak) {
        row.classList.add("is-hot");
        if (lbl) lbl.textContent = t("micHot");
      } else {
        row.classList.add("is-good");
        if (lbl) lbl.textContent = t("micGood");
      }
    }

    function updateSyncScope(snap) {
      var scope = document.getElementById("sync-scope");
      var dot = document.getElementById("sync-meter-dot");
      var lbl = document.getElementById("sync-scope-label");
      if (!scope) return;
      if (!isLiveFollowing() || !engine.isPlaying) {
        scope.hidden = true;
        scope.classList.remove("is-locked", "is-nudging", "is-off");
        return;
      }
      scope.hidden = false;
      scope.classList.remove("is-locked", "is-nudging", "is-off");

      var isEn = getLang() === "en";
      if (!snap || snap.mode === "warming") {
        if (dot) dot.style.left = "50%";
        if (lbl) lbl.textContent = isEn ? "Calibrating echo…" : "消回音校準中…";
        return;
      }
      if (snap.mode === "holding") {
        if (dot) dot.style.left = "50%";
        if (lbl) lbl.textContent = isEn ? "Waiting for song beat…" : "聽不到原曲拍點（請靠近音樂）";
        return;
      }

      /* Explicit drumErrMs: + means drum is LATE (right), - means drum is EARLY (left) */
      var drumErrMs = (typeof snap.drumErrMs === "number")
        ? snap.drumErrMs
        : -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
      var absMs = Math.abs(drumErrMs);
      var clamped = Math.max(-METER_CFG.scopeMaxMs, Math.min(METER_CFG.scopeMaxMs, drumErrMs));
      var pct = 50 + (clamped / METER_CFG.scopeMaxMs) * 44;
      if (dot) dot.style.left = pct.toFixed(1) + "%";

      if (absMs <= METER_CFG.lockedBandMs) {
        scope.classList.add("is-locked");
        if (lbl) lbl.textContent = isEn ? ("Locked ±" + absMs + "ms") : ("已貼齊 ±" + absMs + "ms");
      } else if (absMs <= METER_CFG.nudgingBandMs) {
        scope.classList.add("is-nudging");
        if (lbl) {
          if (drumErrMs > 0) lbl.textContent = isEn ? ("Drum +" + absMs + "ms late · pulling") : ("鼓偏慢 +" + absMs + "ms · 自動拉齊中");
          else lbl.textContent = isEn ? ("Drum -" + absMs + "ms early · pulling") : ("鼓偏快 −" + absMs + "ms · 自動拉齊中");
        }
      } else {
        scope.classList.add("is-off");
        if (lbl) {
          if (drumErrMs > 0) lbl.textContent = isEn ? ("Late +" + absMs + "ms (tap -15ms)") : ("鼓偏慢 +" + absMs + "ms（可點 −15ms）");
          else lbl.textContent = isEn ? ("Early -" + absMs + "ms (tap +15ms)") : ("鼓偏快 −" + absMs + "ms（可點 +15ms）");
        }
      }
    }

    function updateSyncPill(snap) {
      var pill = document.getElementById("sync-pill");
      updateSyncScope(snap);
      if (!pill) return;
      if (!isLiveFollowing() || !engine.isPlaying) {
        pill.hidden = true;
        pill.classList.remove("is-holding");
        return;
      }
      pill.hidden = false;
      var isEn = getLang() === "en";
      if (!snap || snap.mode === "warming") {
        pill.classList.remove("is-holding");
        pill.textContent = isEn ? "Live Sync · AEC" : "動態跟拍 · 消回音中";
        return;
      }
      if (snap.mode === "holding") {
        pill.classList.add("is-holding");
        pill.textContent = isEn ? "Live Sync · Hold" : "動態跟拍 · 待機";
      } else {
        pill.classList.remove("is-holding");
        var drumErr = (typeof snap.drumErrMs === "number")
          ? snap.drumErrMs
          : -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
        var sign = drumErr >= 0 ? "+" : "";
        pill.textContent = isEn
          ? ("Live Sync · " + sign + drumErr + "ms")
          : ("動態跟拍 · " + sign + drumErr + "ms");
      }
    }

    function renderBeatStrip() {
      var strip = document.getElementById("beat-strip");
      var groove = getSelectedGroove();
      if (!strip || !groove) return;
      while (strip.firstChild) strip.removeChild(strip.firstChild);
      var beats = groove.beatsPerBar || 4;
      for (var i = 0; i < beats; i += 1) {
        var led = document.createElement("span");
        led.className = "beat-led" + (i === 0 ? " is-one" : "");
        led.setAttribute("data-beat-led", String(i));
        strip.appendChild(led);
      }
    }

    function ensureLoop() {
      if (!waveRaf) waveRaf = window.requestAnimationFrame(drawFrame);
    }

    function spawnRipple(nx, ny, strength, colorRgb) {
      state.ripples.push({
        nx: nx,
        ny: ny,
        r: 0.015,
        alpha: Math.min(0.95, 0.35 + strength * 0.6),
        rgb: colorRgb || i18n.getKitRgb(engine.kit)
      });
      if (state.ripples.length > 18) state.ripples.shift();
      ensureLoop();
    }

    function resetPlaybackVisuals() {
      state.step = -1;
      state.barCount = 0;
      state.fillActive = false;
      var leds = document.querySelectorAll("[data-beat-led]");
      for (var i = 0; i < leds.length; i += 1) leds[i].classList.remove("is-lit");
      var fillPad = document.getElementById("pad-fill");
      if (fillPad) fillPad.classList.remove("is-armed");
      var outroPad = document.getElementById("pad-outro");
      if (outroPad) outroPad.classList.remove("is-armed");
      var pD = document.getElementById("pulse-drum");
      var pM = document.getElementById("pulse-music");
      if (pD) pD.classList.remove("is-lit");
      if (pM) pM.classList.remove("is-lit");
      updateSyncPill(null);
    }

    function highlightBeat(stepIndex, totalSteps, fillActive, meta) {
      var leds = document.querySelectorAll("[data-beat-led]");
      var beats = leds.length || 4;
      var stepsPerBeat = Math.max(1, Math.round(totalSteps / beats));
      var curBeat = Math.floor(stepIndex / stepsPerBeat) % beats;
      var isOnBeat = stepIndex % stepsPerBeat === 0;

      for (var i = 0; i < leds.length; i += 1) {
        leds[i].classList.toggle("is-lit", isOnBeat && i === curBeat);
      }

      if (isOnBeat && !(meta && meta.isCountIn)) {
        var drumLed = document.getElementById("pulse-drum");
        if (drumLed) {
          drumLed.classList.add("is-lit");
          if (drumPulseTimer) window.clearTimeout(drumPulseTimer);
          drumPulseTimer = window.setTimeout(function () {
            if (drumLed) drumLed.classList.remove("is-lit");
          }, 105);
        }
      }

      var fillPad = document.getElementById("pad-fill");
      if (fillPad) {
        fillPad.classList.toggle("is-armed", Boolean(fillActive || engine.fillPending || engine.fillAtHalfBar));
      }
      var outroPad = document.getElementById("pad-outro");
      if (outroPad) {
        outroPad.classList.toggle("is-armed", Boolean(engine.outroPending));
      }

      if (isOnBeat && curBeat === 0 && !(meta && meta.isCountIn)) {
        var dial = document.getElementById("bpm-dial");
        var activePad = document.querySelector(".live-pad.is-active");
        if (dial) dial.classList.add("is-beat-one");
        if (activePad) activePad.classList.add("is-beat-thump");
        if (beatThumpTimer) window.clearTimeout(beatThumpTimer);
        beatThumpTimer = window.setTimeout(function () {
          if (dial) dial.classList.remove("is-beat-one");
          if (activePad) activePad.classList.remove("is-beat-thump");
        }, 115);
      }

      state.step = stepIndex;
      state.totalSteps = totalSteps || 16;
      state.lastStepMs = performance.now();
      state.stepDurMs = Math.max(45, engine.getStepDurationSec() * 1000);
      state.fillActive = Boolean(fillActive);
      if (meta) {
        var prevBar = state.barCount;
        state.barCount = meta.barCount || state.barCount;
        if (stepIndex === 0 || state.barCount !== prevBar || fillActive) updateHud();
        var nx = (stepIndex + 0.5) / state.totalSteps;
        var kitRgb = i18n.getKitRgb(engine.kit);
        if (meta.kick > 0) {
          state.kickPulse = Math.max(state.kickPulse, meta.kick);
          spawnRipple(nx, 0.89, meta.kick, kitRgb);
        }
        if (meta.snare > 0) {
          state.snarePulse = Math.max(state.snarePulse, meta.snare);
          spawnRipple(nx, 0.64, meta.snare, [244, 239, 230]);
        }
        if (meta.rim > 0 || meta.tom > 0) {
          var rVal = Math.max(meta.rim || 0, meta.tom || 0);
          state.rimPulse = Math.max(state.rimPulse, rVal);
          if (rVal > 0.35) spawnRipple(nx, 0.39, rVal, engine.topperMode ? [87, 203, 152] : kitRgb);
        }
        if (meta.hat > 0) state.hatPulse = Math.max(state.hatPulse, meta.hat);
        if (meta.crash > 0) state.crashPulse = Math.max(state.crashPulse, meta.crash);
      }
      ensureLoop();
    }

    function resizeCanvasHiDPI(canvas) {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var tw = Math.max(300, Math.round((rect.width || 920) * dpr));
      var th = Math.max(120, Math.round((rect.height || 172) * dpr));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      return { w: tw, h: th, dpr: dpr };
    }

    function drawFrame() {
      var canvas = document.getElementById("wave-canvas");
      if (!canvas) { waveRaf = 0; return; }
      var dim = resizeCanvasHiDPI(canvas);
      var ctx = canvas.getContext("2d");
      var w = dim.w, h = dim.h, dpr = dim.dpr;
      var rgb = i18n.getKitRgb(engine.kit);
      var rC = rgb[0], gC = rgb[1], bC = rgb[2];

      ctx.clearRect(0, 0, w, h);
      state.kickPulse *= 0.86;
      state.snarePulse *= 0.84;
      state.hatPulse *= 0.82;
      state.rimPulse *= 0.84;
      state.crashPulse *= 0.92;

      if (isListening()) {
        var peakAbs = 0;
        for (var p = 0; p < liveWaveData.length; p += 1) {
          var av = liveWaveData[p] < 0 ? -liveWaveData[p] : liveWaveData[p];
          if (av > peakAbs) peakAbs = av;
        }
        var visGain = peakAbs > 0.0008 ? Math.min(28.0, 0.80 / Math.max(0.012, peakAbs)) : 1.0;
        var cy = h * 0.36;
        var ampH = h * 0.23;

        ctx.strokeStyle = "rgba(244, 236, 224, 0.08)";
        ctx.lineWidth = dpr;
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(w, cy);
        ctx.stroke();

        var glowGrad = ctx.createRadialGradient(w * 0.5, cy, 4, w * 0.5, cy, w * 0.45);
        glowGrad.addColorStop(0, "rgba(238, 116, 89, " + Math.min(0.32, Math.tanh(peakAbs * visGain * 1.15) * 0.36).toFixed(3) + ")");
        glowGrad.addColorStop(1, "rgba(238, 116, 89, 0)");
        ctx.fillStyle = glowGrad;
        ctx.fillRect(0, 0, w, h);

        var padX = 18 * dpr;
        var spanW = w - padX * 2;
        ctx.beginPath();
        for (var i = 0; i < liveWaveData.length; i += 1) {
          var x = padX + (i / (liveWaveData.length - 1)) * spanW;
          var sVal = Math.tanh(liveWaveData[i] * visGain * 1.15) * 0.96;
          var y = cy + sVal * ampH;
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            var prevX = padX + ((i - 1) / (liveWaveData.length - 1)) * spanW;
            var prevS = Math.tanh(liveWaveData[i - 1] * visGain * 1.15) * 0.96;
            var prevY = cy + prevS * ampH;
            ctx.quadraticCurveTo(prevX, prevY, (prevX + x) * 0.5, (prevY + y) * 0.5);
          }
        }
        ctx.strokeStyle = "#ee7459";
        ctx.lineWidth = 2.4 * dpr;
        ctx.lineCap = "round";
        ctx.stroke();

        ctx.strokeStyle = "rgba(" + rC + "," + gC + "," + bC + ", 0.32)";
        ctx.lineWidth = 5 * dpr;
        ctx.stroke();

        waveRaf = window.requestAnimationFrame(drawFrame);
        return;
      }

      var grooves = getGrooves();
      var g = getSelectedGroove() || grooves[0];
      var steps = (g && g.steps) ? g.steps : 16;
      var bpb = (g && g.beatsPerBar) ? g.beatsPerBar : 4;
      var spb = Math.max(1, Math.round(steps / bpb));
      var secKey = state.fillActive ? "fill" : (engine.section === "chorus" ? "chorus" : "verse");
      var bank = g ? g[secKey] : null;

      var padLeft = 44 * dpr, padRight = 14 * dpr;
      var topY = 14 * dpr, botY = h - 14 * dpr;
      var innerW = w - padLeft - padRight;
      var innerH = Math.max(40, botY - topY);
      var colW = innerW / steps;

      var bloomAmt = Math.min(0.32, state.kickPulse * 0.22 + state.crashPulse * 0.16);
      if (bloomAmt > 0.005) {
        var bgBloom = ctx.createRadialGradient(w * 0.5, botY, 6, w * 0.5, h * 0.65, w * 0.55);
        bgBloom.addColorStop(0, "rgba(" + rC + "," + gC + "," + bC + "," + bloomAmt.toFixed(3) + ")");
        bgBloom.addColorStop(1, "rgba(" + rC + "," + gC + "," + bC + ",0)");
        ctx.fillStyle = bgBloom;
        ctx.fillRect(0, 0, w, h);
      }

      for (var s0 = 0; s0 < steps; s0 += 1) {
        if (s0 % spb === 0) {
          var bx = padLeft + s0 * colW;
          ctx.strokeStyle = s0 === 0 ? "rgba(244, 236, 224, 0.16)" : "rgba(244, 236, 224, 0.065)";
          ctx.lineWidth = dpr;
          ctx.beginPath();
          ctx.moveTo(bx, topY);
          ctx.lineTo(bx, botY);
          ctx.stroke();
        }
      }

      if (engine.isPlaying && state.step >= 0) {
        var sinceStep = Math.max(0, performance.now() - state.lastStepMs);
        var subFrac = Math.min(0.99, sinceStep / Math.max(40, state.stepDurMs));
        var playheadFrac = ((state.step + subFrac) % steps) / steps;
        var px = padLeft + playheadFrac * innerW;

        var beamGrad = ctx.createLinearGradient(px - 28 * dpr, 0, px + 6 * dpr, 0);
        beamGrad.addColorStop(0, "rgba(" + rC + "," + gC + "," + bC + ", 0)");
        beamGrad.addColorStop(0.85, "rgba(" + rC + "," + gC + "," + bC + ", 0.18)");
        beamGrad.addColorStop(1, "rgba(" + rC + "," + gC + "," + bC + ", 0.04)");
        ctx.fillStyle = beamGrad;
        ctx.fillRect(Math.max(padLeft, px - 28 * dpr), topY - 4 * dpr, 34 * dpr, innerH + 8 * dpr);

        ctx.strokeStyle = "rgba(" + rC + "," + gC + "," + bC + ", 0.78)";
        ctx.lineWidth = 1.6 * dpr;
        ctx.beginPath();
        ctx.moveTo(px, topY - 4 * dpr);
        ctx.lineTo(px, botY + 4 * dpr);
        ctx.stroke();
      }

      var isZh = getLang() !== "en";
      var laneDefs = [
        { key: "hat",   label: isZh ? "鈸" : "HAT", yFrac: 0.14, color: engine.topperMode ? [87, 203, 152] : [208, 201, 190], dimInTopper: false },
        { key: "rim",   label: isZh ? "邊" : "RIM", yFrac: 0.39, color: engine.topperMode ? [126, 227, 180] : [180, 174, 165], dimInTopper: false },
        { key: "snare", label: isZh ? "小" : "SNR", yFrac: 0.64, color: [244, 239, 230], dimInTopper: true },
        { key: "kick",  label: isZh ? "大" : "KIK", yFrac: 0.89, color: rgb, dimInTopper: true }
      ];

      ctx.font = "600 " + Math.round(10.5 * dpr) + "px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";

      for (var li = 0; li < laneDefs.length; li += 1) {
        var ld = laneDefs[li];
        var ly = topY + ld.yFrac * innerH;
        var lr = ld.color[0], lg = ld.color[1], lb = ld.color[2];
        var userMuted = Boolean(engine.voiceMutes && engine.voiceMutes[ld.key]);
        var mutedLane = Boolean((engine.topperMode && ld.dimInTopper) || userMuted || (engine.breakMuted && engine.isPlaying));

        ctx.fillStyle = mutedLane ? "rgba(244, 236, 224, 0.28)" : "rgba(244, 236, 224, 0.72)";
        ctx.fillText(ld.label, padLeft - 10 * dpr, ly + 0.5 * dpr);

        ctx.strokeStyle = mutedLane ? "rgba(244, 236, 224, 0.04)" : "rgba(244, 236, 224, 0.07)";
        ctx.lineWidth = dpr;
        ctx.beginPath();
        ctx.moveTo(padLeft, ly);
        ctx.lineTo(w - padRight, ly);
        ctx.stroke();

        for (var si = 0; si < steps; si += 1) {
          var vel = 0;
          if (g && bank) {
            if (ld.key === "rim") {
              var baseRim = engine.getEffectiveStepVel(g, secKey, "rim", si);
              var baseTom = (bank.tom && bank.tom[si]) || 0;
              vel = Math.max(baseRim, baseTom);
              if (engine.topperMode) {
                var snV = engine.getEffectiveStepVel(g, secKey, "snare", si);
                if (snV > 0) vel = Math.max(vel, snV * 0.62);
              }
            } else {
              vel = engine.getEffectiveStepVel(g, secKey, ld.key, si);
            }
          }
          var cx = padLeft + (si + 0.5) * colW;
          var isCurStep = engine.isPlaying && state.step === si;

          if (vel <= 0.01) {
            ctx.fillStyle = "rgba(244, 236, 224, 0.09)";
            ctx.beginPath();
            ctx.arc(cx, ly, 1.5 * dpr, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }

          var alpha = mutedLane ? 0.12 : (isCurStep ? 1.0 : (0.30 + vel * 0.54));
          var radX = Math.min(colW * 0.34, (3.6 + vel * 4.6) * dpr);
          var radY = (ld.key === "kick" ? (3.2 + vel * 3.8) : (2.2 + vel * 2.8)) * dpr;
          if (isCurStep && !mutedLane) { radX *= 1.24; radY *= 1.28; }

          var isGhost = vel <= 0.42;
          var isAccent = vel >= 0.90;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") ctx.roundRect(cx - radX, ly - radY, radX * 2, radY * 2, radY);
          else ctx.rect(cx - radX, ly - radY, radX * 2, radY * 2);
          if (isGhost && !mutedLane) {
            ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.22)";
            ctx.fill();
            ctx.strokeStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.72)";
            ctx.lineWidth = 1.2 * dpr;
            ctx.stroke();
          } else {
            ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + "," + alpha.toFixed(3) + ")";
            ctx.fill();
            if (isAccent && !mutedLane) {
              ctx.strokeStyle = "rgba(255, 250, 240, 0.82)";
              ctx.lineWidth = 1.3 * dpr;
              ctx.stroke();
            }
          }

          if (isCurStep && !mutedLane) {
            ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.24)";
            ctx.beginPath();
            ctx.arc(cx, ly, radX * 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      for (var ri = state.ripples.length - 1; ri >= 0; ri -= 1) {
        var rp = state.ripples[ri];
        rp.r += 0.014;
        rp.alpha *= 0.89;
        if (rp.alpha < 0.025 || rp.r > 0.22) {
          state.ripples.splice(ri, 1);
          continue;
        }
        var rx = padLeft + rp.nx * innerW;
        var ry = topY + rp.ny * innerH;
        var rad = rp.r * Math.min(w, h * 2.2);
        ctx.strokeStyle = "rgba(" + rp.rgb[0] + "," + rp.rgb[1] + "," + rp.rgb[2] + "," + rp.alpha.toFixed(3) + ")";
        ctx.lineWidth = 1.6 * dpr;
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      /* LiveSync Full-Duplex Mic Whisper + Cyan Live Music Beat LED */
      if (isLiveFollowing() && engine.isPlaying) {
        var tel = (typeof getTelemetry === "function")
          ? getTelemetry()
          : ((liveSync && typeof liveSync.getVisualTelemetry === "function") ? liveSync.getVisualTelemetry() : null);
        var musicLed = document.getElementById("pulse-music");
        if (musicLed) {
          musicLed.classList.toggle("is-lit", Boolean(tel && tel.mode !== "holding" && tel.musicPulse >= 0.25));
        }
        var mBoost = tel && tel.musicPulse > 0.2 ? (0.36 + tel.musicPulse * 0.48) : 0.36;
        ctx.strokeStyle = "rgba(76, 217, 192, " + Math.min(0.85, mBoost).toFixed(2) + ")";
        ctx.lineWidth = (tel && tel.musicPulse > 0.25 ? 2.0 : 1.3) * dpr;
        ctx.beginPath();
        var baseY = h - 8 * dpr;
        for (var mi = 0; mi < liveWaveData.length; mi += 2) {
          var mx = padLeft + (mi / (liveWaveData.length - 1)) * innerW;
          var my = baseY + Math.tanh(liveWaveData[mi] * 9.0) * (5.5 * dpr);
          if (mi === 0) ctx.moveTo(mx, my);
          else ctx.lineTo(mx, my);
        }
        ctx.stroke();
      } else {
        var musicLedOff = document.getElementById("pulse-music");
        if (musicLedOff) musicLedOff.classList.remove("is-lit");
      }

      var stillAlive = isListening() || engine.isPlaying || state.ripples.length > 0 ||
        state.kickPulse > 0.02 || state.snarePulse > 0.02 || state.crashPulse > 0.02;
      if (stillAlive) waveRaf = window.requestAnimationFrame(drawFrame);
      else waveRaf = 0;
    }

    function bindCanvasInteraction() {
      var stageCanvas = document.getElementById("wave-canvas");
      if (!stageCanvas) return;
      stageCanvas.addEventListener("pointerdown", function (ev) {
        if (isListening()) return;
        var rect = stageCanvas.getBoundingClientRect();
        var cssW = Math.max(1, rect.width);
        var cssH = Math.max(1, rect.height);
        var xCss = ev.clientX - rect.left;
        var yCss = ev.clientY - rect.top;

        var padLeftCss = 44, padRightCss = 14, topYCss = 14, botYCss = cssH - 14;
        var innerW = Math.max(1, cssW - padLeftCss - padRightCss);
        var innerH = Math.max(20, botYCss - topYCss);
        var ny = Math.max(0, Math.min(1, (yCss - topYCss) / innerH));

        var kitRgb = i18n.getKitRgb(engine.kit);
        var lanes = [
          { key: "hat",   yFrac: 0.14, rgb: [208, 201, 190] },
          { key: "rim",   yFrac: 0.39, rgb: kitRgb },
          { key: "snare", yFrac: 0.64, rgb: [244, 239, 230] },
          { key: "kick",  yFrac: 0.89, rgb: kitRgb }
        ];
        var bestLane = lanes[3], bestDist = 99;
        for (var li = 0; li < lanes.length; li += 1) {
          var d = Math.abs(ny - lanes[li].yFrac);
          if (d < bestDist) { bestDist = d; bestLane = lanes[li]; }
        }

        if (xCss < padLeftCss) {
          engine.previewVoice(bestLane.key).catch(function () {});
          spawnRipple(0.02, bestLane.yFrac, 0.85, bestLane.rgb);
          return;
        }

        var g = getSelectedGroove() || getGrooves()[0];
        var steps = (g && g.steps) ? g.steps : 16;
        var nx = Math.max(0, Math.min(0.999, (xCss - padLeftCss) / innerW));
        var stepIdx = Math.floor(nx * steps);
        if (engine.fillActive) {
          engine.previewVoice(bestLane.key).catch(function () {});
          spawnRipple((stepIdx + 0.5) / steps, bestLane.yFrac, 0.72, bestLane.rgb);
          return;
        }
        var newVel = engine.toggleStepOverride(bestLane.key, stepIdx);
        var cellNx = (stepIdx + 0.5) / steps;
        if (newVel > 0) {
          engine.previewVoice(bestLane.key, newVel).catch(function () {});
          spawnRipple(cellNx, bestLane.yFrac, 0.4 + newVel * 0.6, bestLane.rgb);
        } else {
          spawnRipple(cellNx, bestLane.yFrac, 0.32, [166, 159, 149]);
        }
        if (typeof onStepEdited === "function") onStepEdited(newVel);
        updateHud();
        ensureLoop();
      });
    }

    return {
      state: state,
      updateHud: updateHud,
      updateLockMeter: updateLockMeter,
      updateMicMeter: updateMicMeter,
      updateSyncPill: updateSyncPill,
      renderBeatStrip: renderBeatStrip,
      ensureLoop: ensureLoop,
      spawnRipple: spawnRipple,
      resetPlaybackVisuals: resetPlaybackVisuals,
      highlightBeat: highlightBeat,
      bindCanvasInteraction: bindCanvasInteraction
    };
  }

  global.PocketStageView = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
