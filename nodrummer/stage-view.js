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
    var onFeelStageTap = deps.onFeelStageTap;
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

      function getActiveTheme() {
        return (document.body && document.body.getAttribute("data-visual-theme")) || "amber";
      }

      function getStageGeometry(cssW, cssH, theme) {
        var padLeftCss = 40;
        var padRightCss = 12;
        var topYCss = theme === "emerald" ? 24 : 14;
        var hasWaveRibbon = (theme === "bluenote" || theme === "burgundy");
        var botYCss = hasWaveRibbon ? Math.max(topYCss + 68, cssH - 32) : (cssH - 14);
        return {
          padLeft: padLeftCss,
          padRight: padRightCss,
          topY: topYCss,
          botY: botYCss,
          hasWaveRibbon: hasWaveRibbon
        };
      }

      function drawLaneIcon(c, key, cx, cy, scale, strokeCol, fillCol) {
        c.save();
        c.strokeStyle = strokeCol;
        c.fillStyle = fillCol || strokeCol;
        c.lineWidth = 1.45 * scale;
        c.lineCap = "round";
        c.lineJoin = "round";
        if (key === "hat") {
          /* Hi-Hat Cymbal */
          c.beginPath();
          c.moveTo(cx - 8 * scale, cy + 0.5 * scale);
          c.quadraticCurveTo(cx, cy - 3.6 * scale, cx + 8 * scale, cy + 0.5 * scale);
          c.stroke();
          c.beginPath();
          c.moveTo(cx - 5.5 * scale, cy + 1.8 * scale);
          c.lineTo(cx + 5.5 * scale, cy + 1.8 * scale);
          c.moveTo(cx, cy - 4.8 * scale);
          c.lineTo(cx, cy + 5.5 * scale);
          c.stroke();
        } else if (key === "rim") {
          /* Tambourine / Percussion Ring */
          c.beginPath();
          c.ellipse(cx, cy, 6.2 * scale, 4.4 * scale, -0.35, 0, Math.PI * 2);
          c.stroke();
          var jPts = [[-4.2, -1.8], [0.6, -4.1], [4.5, -0.4]];
          for (var ji = 0; ji < jPts.length; ji += 1) {
            c.beginPath();
            c.arc(cx + jPts[ji][0] * scale, cy + jPts[ji][1] * scale, 1.15 * scale, 0, Math.PI * 2);
            c.fill();
          }
        } else if (key === "snare") {
          /* Snare Drum Cylinder */
          c.beginPath();
          c.ellipse(cx, cy - 2.6 * scale, 6.5 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
          c.stroke();
          c.beginPath();
          c.moveTo(cx - 6.5 * scale, cy - 2.6 * scale);
          c.lineTo(cx - 6.5 * scale, cy + 3.2 * scale);
          c.quadraticCurveTo(cx, cy + 6.0 * scale, cx + 6.5 * scale, cy + 3.2 * scale);
          c.lineTo(cx + 6.5 * scale, cy - 2.6 * scale);
          c.stroke();
          c.beginPath();
          c.moveTo(cx - 2.2 * scale, cy - 0.1 * scale);
          c.lineTo(cx - 2.2 * scale, cy + 4.3 * scale);
          c.moveTo(cx + 2.2 * scale, cy - 0.1 * scale);
          c.lineTo(cx + 2.2 * scale, cy + 4.3 * scale);
          c.stroke();
        } else {
          /* Kick Drum + Spurs */
          c.beginPath();
          c.arc(cx, cy - 0.4 * scale, 6.0 * scale, 0, Math.PI * 2);
          c.stroke();
          c.beginPath();
          c.arc(cx, cy - 0.4 * scale, 1.45 * scale, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.moveTo(cx - 4.5 * scale, cy + 4.6 * scale);
          c.lineTo(cx - 6.5 * scale, cy + 6.6 * scale);
          c.moveTo(cx + 4.5 * scale, cy + 4.6 * scale);
          c.lineTo(cx + 6.5 * scale, cy + 6.6 * scale);
          c.stroke();
        }
        c.restore();
      }

      var theme = getActiveTheme();
      var stageViewMode = (document.body && document.body.getAttribute("data-stage-view")) || "feel";
      var grooves = getGrooves();
      var g = getSelectedGroove() || grooves[0];
      var steps = (g && g.steps) ? g.steps : 16;
      var bpb = (g && g.beatsPerBar) ? g.beatsPerBar : 4;
      var spb = Math.max(1, Math.round(steps / bpb));
      var secKey = state.fillActive ? "fill" : (engine.section === "chorus" ? "chorus" : "verse");
      var bank = g ? g[secKey] : null;

      var themePrimary = {
        amber:    [242, 159, 56],
        bluenote: [232, 184, 92],
        "808":    [255, 87, 34],
        emerald:  [50, 224, 156],
        burgundy: [242, 106, 82]
      }[theme] || rgb;

      /* ======================================================================
       * MODE A: BEGINNER-FIRST LIVING MUSICAL PULSE STAGE ("feel" — Default!)
       * Large unmistakable 1-2-3-4 beat stations + theme-unique audio motion.
       * Tapping anywhere on the Feel stage acts as an instant Tap Tempo pad!
       * ====================================================================== */
      if (stageViewMode === "feel") {
        var curBeatIdx = (engine.isPlaying && state.step >= 0)
          ? (Math.floor(state.step / spb) % bpb)
          : -1;
        var fBloom = Math.min(0.28, state.kickPulse * 0.22 + state.snarePulse * 0.14 + state.crashPulse * 0.14);
        if (fBloom > 0.008) {
          var fGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, 8, w * 0.5, h * 0.48, w * 0.48);
          fGrad.addColorStop(0, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + "," + fBloom.toFixed(3) + ")");
          fGrad.addColorStop(1, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + ",0)");
          ctx.fillStyle = fGrad;
          ctx.fillRect(0, 0, w, h);
        }

        var triadFeel = [
          [255, 87, 34],
          [255, 179, 0],
          [245, 242, 234],
          [255, 112, 67]
        ];
        var padXFeel = Math.max(22 * dpr, w * 0.08);
        var spanFeel = w - padXFeel * 2;
        var cellWFeel = spanFeel / bpb;
        var centerYFeel = h * 0.43;

        /* Connective musical rail behind beat stations */
        if (theme === "burgundy" || theme === "amber") {
          ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
          ctx.lineWidth = 1.5 * dpr;
          ctx.beginPath();
          ctx.moveTo(padXFeel + cellWFeel * 0.5, centerYFeel);
          ctx.lineTo(w - padXFeel - cellWFeel * 0.5, centerYFeel);
          ctx.stroke();
        }

        for (var fb = 0; fb < bpb; fb += 1) {
          var fcx = padXFeel + (fb + 0.5) * cellWFeel;
          var isOne = fb === 0;
          var isLit = curBeatIdx === fb;
          var pulseBoost = isLit ? (0.14 + state.kickPulse * 0.16 + state.snarePulse * 0.12) : 0;

          if (theme === "808") {
            /* Iconic TR-808 oversized backlit square keys */
            var kCol = triadFeel[fb % 4];
            var kSize = Math.min(cellWFeel * 0.72, 54 * dpr) * (1 + pulseBoost * 0.45);
            var kx0 = fcx - kSize * 0.5;
            var ky0 = centerYFeel - kSize * 0.5;
            ctx.fillStyle = "rgba(" + kCol[0] + "," + kCol[1] + "," + kCol[2] + "," + (isLit ? "0.96" : (isOne ? "0.28" : "0.15")) + ")";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(kx0, ky0, kSize, kSize, 11 * dpr);
            else ctx.rect(kx0, ky0, kSize, kSize);
            ctx.fill();
            /* Bottom LED bar inside keycap */
            ctx.fillStyle = isLit ? "#ffffff" : ("rgba(" + kCol[0] + "," + kCol[1] + "," + kCol[2] + ", 0.85)");
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(kx0 + kSize * 0.22, ky0 + kSize - 9 * dpr, kSize * 0.56, 4 * dpr, 2 * dpr);
            else ctx.rect(kx0 + kSize * 0.22, ky0 + kSize - 9 * dpr, kSize * 0.56, 4 * dpr);
            ctx.fill();
            ctx.font = "700 " + Math.round(14 * dpr) + "px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = isLit ? "#0b0b0e" : "rgba(255,255,255,0.72)";
            ctx.fillText(String(fb + 1), fcx, centerYFeel - 2 * dpr);
          } else if (theme === "emerald") {
            /* Analog Studio VU Vertical Meter Columns */
            var vuW = Math.min(cellWFeel * 0.50, 34 * dpr);
            var vuMaxH = 62 * dpr;
            var vuCol = isOne ? [244, 184, 64] : [50, 224, 156];
            var segs = 6;
            var segGap = 3.2 * dpr;
            var segH = (vuMaxH - segGap * (segs - 1)) / segs;
            var litSegs = isLit ? 6 : (isOne ? 2 : 1);
            for (var sv = 0; sv < segs; sv += 1) {
              var sy = centerYFeel + vuMaxH * 0.5 - (sv + 1) * segH - sv * segGap;
              var segOn = sv < litSegs;
              ctx.fillStyle = segOn
                ? ("rgba(" + vuCol[0] + "," + vuCol[1] + "," + vuCol[2] + "," + (isLit ? "0.95" : "0.45") + ")")
                : "rgba(232, 245, 239, 0.09)";
              ctx.beginPath();
              if (typeof ctx.roundRect === "function") ctx.roundRect(fcx - vuW * 0.5, sy, vuW, segH, 3 * dpr);
              else ctx.rect(fcx - vuW * 0.5, sy, vuW, segH);
              ctx.fill();
            }
            ctx.font = "600 " + Math.round(11 * dpr) + "px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = isLit ? "#ffffff" : "rgba(232, 245, 239, 0.55)";
            ctx.fillText(String(fb + 1), fcx, centerYFeel + vuMaxH * 0.5 + 14 * dpr);
          } else {
            /* Tube Amber, Blue Note, Velvet Burgundy: Sculpted Acoustic Beat Orbs */
            var orbCol = theme === "bluenote"
              ? (isOne ? [232, 184, 92] : [74, 144, 255])
              : (isOne ? themePrimary : (theme === "burgundy" ? [247, 239, 226] : [246, 241, 231]));
            var baseR = Math.min(cellWFeel * 0.30, (isOne ? 24 : 20) * dpr);
            var drawR = baseR * (1 + pulseBoost);
            if (isLit || isOne) {
              ctx.strokeStyle = "rgba(" + orbCol[0] + "," + orbCol[1] + "," + orbCol[2] + "," + (isLit ? "0.48" : "0.22") + ")";
              ctx.lineWidth = (isLit ? 2.0 : 1.3) * dpr;
              ctx.beginPath();
              ctx.arc(fcx, centerYFeel, drawR + (isLit ? 8 : 5) * dpr, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.fillStyle = "rgba(" + orbCol[0] + "," + orbCol[1] + "," + orbCol[2] + "," + (isLit ? "0.96" : (isOne ? "0.28" : "0.14")) + ")";
            ctx.beginPath();
            ctx.arc(fcx, centerYFeel, drawR, 0, Math.PI * 2);
            ctx.fill();

            ctx.font = "700 " + Math.round(14 * dpr) + "px -apple-system, BlinkMacSystemFont, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = isLit ? (theme === "bluenote" && !isOne ? "#ffffff" : "#12100e") : "rgba(246, 241, 231, 0.72)";
            ctx.fillText(String(fb + 1), fcx, centerYFeel + 0.5 * dpr);
          }
        }

        /* Acoustic live waveform ribbon underneath the beat stations */
        var fRibY = h * 0.78;
        var fRibMaxH = 12 * dpr;
        var fBars = 48;
        var fSpan = w - 40 * dpr;
        var fGap = fSpan / fBars;
        var fWaveCol = theme === "bluenote" ? [74, 144, 255] : themePrimary;
        var fEnergy = engine.isPlaying
          ? (0.30 + Math.min(0.70, state.kickPulse * 0.65 + state.snarePulse * 0.50 + state.hatPulse * 0.25))
          : 0.22;
        var fPhase = engine.isPlaying ? (performance.now() * 0.005) : 0.8;
        for (var fbi = 0; fbi < fBars; fbi += 1) {
          var fbf = fbi / (fBars - 1);
          var fEnv = Math.sin(fbf * Math.PI);
          var fWv = Math.abs(Math.sin(fbf * 16.0 + fPhase) * Math.cos(fbf * 6.5 - fPhase * 0.5));
          var fBh = Math.max(1.8 * dpr, (0.12 + fWv * fEnergy * fEnv) * fRibMaxH);
          var fRx = 20 * dpr + fbi * fGap + fGap * 0.25;
          var fRw = Math.max(1.6 * dpr, fGap * 0.48);
          ctx.fillStyle = "rgba(" + fWaveCol[0] + "," + fWaveCol[1] + "," + fWaveCol[2] + "," + (0.20 + fEnv * (engine.isPlaying ? 0.55 : 0.30)).toFixed(2) + ")";
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") ctx.roundRect(fRx, fRibY - fBh, fRw, fBh * 2, fRw * 0.5);
          else ctx.rect(fRx, fRibY - fBh, fRw, fBh * 2);
          ctx.fill();
        }

        /* Gentle idle tap-tempo invite at bottom (disappears while playing!) */
        if (!engine.isPlaying) {
          ctx.font = "500 " + Math.round(11 * dpr) + "px -apple-system, BlinkMacSystemFont, PingFang TC, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "rgba(246, 241, 231, 0.42)";
          var feelHint = getLang() === "en" ? "Tap anywhere here to set tempo" : "輕點這裡跟著拍子敲 4 下定速";
          ctx.fillText(feelHint, w * 0.5, h - 14 * dpr);
        }

        /* Expanding acoustic ripples on tap or beat */
        for (var fri = state.ripples.length - 1; fri >= 0; fri -= 1) {
          var frp = state.ripples[fri];
          frp.r += 0.015;
          frp.alpha *= 0.89;
          if (frp.alpha < 0.025 || frp.r > 0.26) {
            state.ripples.splice(fri, 1);
            continue;
          }
          ctx.strokeStyle = "rgba(" + frp.rgb[0] + "," + frp.rgb[1] + "," + frp.rgb[2] + "," + frp.alpha.toFixed(3) + ")";
          ctx.lineWidth = 1.6 * dpr;
          ctx.beginPath();
          ctx.arc(frp.nx * w, frp.ny * h, frp.r * Math.min(w, h * 2.0), 0, Math.PI * 2);
          ctx.stroke();
        }

        var feelAlive = isListening() || engine.isPlaying || state.ripples.length > 0 ||
          state.kickPulse > 0.02 || state.snarePulse > 0.02 || state.crashPulse > 0.02;
        if (feelAlive) waveRaf = window.requestAnimationFrame(drawFrame);
        else waveRaf = 0;
        return;
      }

      /* ======================================================================
       * MODE B: PRO INTERACTIVE 4-LANE SEQUENCER ("grid")
       * ====================================================================== */
      var geom = getStageGeometry(w / dpr, h / dpr, theme);
      var padLeft = geom.padLeft * dpr;
      var padRight = geom.padRight * dpr;
      var topY = geom.topY * dpr;
      var botY = geom.botY * dpr;
      var innerW = w - padLeft - padRight;
      var innerH = Math.max(48, botY - topY);
      var colW = innerW / steps;
      var laneH = innerH / 4;

      /* Subtle acoustic breathing bloom on kick/crash */
      var bloomAmt = Math.min(0.24, state.kickPulse * 0.16 + state.crashPulse * 0.12);
      if (bloomAmt > 0.006) {
        var bgBloom = ctx.createRadialGradient(w * 0.5, botY, 6, w * 0.5, h * 0.58, w * 0.52);
        bgBloom.addColorStop(0, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + "," + bloomAmt.toFixed(3) + ")");
        bgBloom.addColorStop(1, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + ",0)");
        ctx.fillStyle = bgBloom;
        ctx.fillRect(0, 0, w, h);
      }

      /* Studio Emerald: crisp bar-beat ruler ticks (1 2 3 4 ...) along top */
      if (theme === "emerald") {
        ctx.font = "600 " + Math.round(10 * dpr) + "px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (var bIdx = 0; bIdx < bpb; bIdx += 1) {
          var stepOfBeat = Math.min(steps - 1, bIdx * spb);
          var beatCenterX = padLeft + (stepOfBeat + 0.5) * colW;
          ctx.fillStyle = bIdx === 0 ? "rgba(244, 184, 64, 0.92)" : "rgba(235, 244, 240, 0.55)";
          ctx.fillText(String(bIdx + 1), beatCenterX, 11 * dpr);
        }
      }

      /* Vertical beat guides (subtle, theme-tailored) */
      if (theme !== "burgundy") {
        for (var s0 = 0; s0 < steps; s0 += 1) {
          if (s0 % spb === 0) {
            var bx = padLeft + s0 * colW;
            ctx.strokeStyle = s0 === 0
              ? "rgba(255, 255, 255, 0.14)"
              : "rgba(255, 255, 255, 0.055)";
            ctx.lineWidth = dpr;
            ctx.beginPath();
            ctx.moveTo(bx, topY);
            ctx.lineTo(bx, botY);
            ctx.stroke();
          }
        }
      }

      /* Theme-curated lane palettes */
      var lanePalettes = {
        amber: {
          hat:   [228, 198, 142],
          rim:   [208, 178, 132],
          snare: [246, 241, 231],
          kick:  [242, 159, 56]
        },
        bluenote: {
          hat:   [232, 184, 92],
          rim:   [232, 184, 92],
          snare: [246, 248, 252],
          kick:  [74, 144, 255]
        },
        "808": {
          hat:   [245, 242, 234],
          rim:   [255, 179, 0],
          snare: [245, 242, 234],
          kick:  [255, 87, 34]
        },
        emerald: {
          hat:   [228, 238, 234],
          rim:   [50, 224, 156],
          snare: [242, 247, 244],
          kick:  [50, 224, 156]
        },
        burgundy: {
          hat:   [242, 106, 82],
          rim:   [247, 239, 226],
          snare: [247, 239, 226],
          kick:  [242, 106, 82]
        }
      }[theme] || {
        hat: [208, 201, 190], rim: [180, 174, 165], snare: [244, 239, 230], kick: rgb
      };

      var triad808 = [
        [255, 87, 34],   /* Beat 1: TR-808 International Orange */
        [255, 179, 0],   /* Beat 2: TR-808 Warm Amber */
        [245, 242, 234], /* Beat 3: TR-808 Studio Cream */
        [255, 112, 67]   /* Beat 4: TR-808 Vermilion */
      ];

      var isZhGrid = getLang() !== "en";
      var laneDefs = [
        { key: "hat",   label: isZhGrid ? "鈸" : "HAT", yFrac: 0.125, color: engine.topperMode ? [72, 209, 160] : lanePalettes.hat,   dimInTopper: false },
        { key: "rim",   label: isZhGrid ? "邊" : "RIM", yFrac: 0.375, color: engine.topperMode ? [116, 226, 186] : lanePalettes.rim,  dimInTopper: false },
        { key: "snare", label: isZhGrid ? "小" : "SNR", yFrac: 0.625, color: lanePalettes.snare, dimInTopper: true },
        { key: "kick",  label: isZhGrid ? "大" : "KIK", yFrac: 0.875, color: lanePalettes.kick,  dimInTopper: true }
      ];

      for (var li = 0; li < laneDefs.length; li += 1) {
        var ld = laneDefs[li];
        var ly = topY + ld.yFrac * innerH;
        var lr = ld.color[0], lg = ld.color[1], lb = ld.color[2];
        var userMuted = Boolean(engine.voiceMutes && engine.voiceMutes[ld.key]);
        var mutedLane = Boolean((engine.topperMode && ld.dimInTopper) || userMuted || (engine.breakMuted && engine.isPlaying));

        /* Crisp Minimal Drum Vector Icon + Micro-Label so beginners & pros both read it instantly */
        var icoAlpha = mutedLane ? 0.22 : (ld.key === "hat" && theme === "bluenote" ? 0.92 : 0.72);
        var icoColor = (ld.key === "hat" && theme === "bluenote" && !mutedLane)
          ? "rgba(232, 184, 92, 0.92)"
          : ("rgba(242, 240, 236, " + icoAlpha + ")");
        drawLaneIcon(ctx, ld.key, padLeft * 0.48, ly - 5 * dpr, dpr * 0.86, icoColor, icoColor);
        ctx.font = "600 " + Math.round(8.5 * dpr) + "px -apple-system, BlinkMacSystemFont, PingFang TC, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = mutedLane ? "rgba(242, 240, 236, 0.20)" : "rgba(242, 240, 236, 0.52)";
        ctx.fillText(ld.label, padLeft * 0.48, ly + 8.5 * dpr);

        /* Lane rail line */
        if (theme === "burgundy") {
          /* Velvet track groove */
          var railH = 5.2 * dpr;
          ctx.fillStyle = mutedLane ? "rgba(255, 242, 236, 0.03)" : "rgba(255, 242, 236, 0.075)";
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") ctx.roundRect(padLeft, ly - railH * 0.5, innerW, railH, railH * 0.5);
          else ctx.rect(padLeft, ly - railH * 0.5, innerW, railH);
          ctx.fill();
        } else if (theme !== "808" && theme !== "bluenote") {
          ctx.strokeStyle = mutedLane ? "rgba(255, 255, 255, 0.03)" : "rgba(255, 255, 255, 0.055)";
          ctx.lineWidth = dpr;
          ctx.beginPath();
          ctx.moveTo(padLeft, ly);
          ctx.lineTo(w - padRight, ly);
          ctx.stroke();
        }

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
          var isBeatOne = si === 0;
          var isGhost = vel > 0.01 && vel <= 0.42;
          var isAccent = vel >= 0.88;

          /* ---- THEME 1: TR-808 Backlit Translucent Drum Keys ---- */
          if (theme === "808") {
            var beatGroup = Math.floor(si / spb) % 4;
            var tc = triad808[beatGroup];
            var keyW = Math.max(4 * dpr, colW * 0.72);
            var keyH = Math.max(12 * dpr, laneH * 0.70);
            var kx = cx - keyW * 0.5;
            var ky = ly - keyH * 0.5;
            var kr = Math.min(4 * dpr, keyW * 0.28);

            /* Translucent housing */
            ctx.fillStyle = "rgba(" + tc[0] + "," + tc[1] + "," + tc[2] + "," + (mutedLane ? "0.04" : "0.12") + ")";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(kx, ky, keyW, keyH, kr);
            else ctx.rect(kx, ky, keyW, keyH);
            ctx.fill();

            if (vel > 0.01 && !mutedLane) {
              var litH = ld.key === "kick"
                ? keyH * (0.55 + vel * 0.45)
                : Math.max(4.5 * dpr, keyH * (0.28 + vel * 0.58));
              var litAlpha = isCurStep ? 1.0 : (0.52 + vel * 0.46);
              ctx.fillStyle = "rgba(" + tc[0] + "," + tc[1] + "," + tc[2] + "," + litAlpha.toFixed(3) + ")";
              ctx.beginPath();
              if (typeof ctx.roundRect === "function") ctx.roundRect(kx, ky + keyH - litH, keyW, litH, kr);
              else ctx.rect(kx, ky + keyH - litH, keyW, litH);
              ctx.fill();
              if (isCurStep) {
                ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
                ctx.lineWidth = 1.2 * dpr;
                ctx.stroke();
              }
            }
            continue;
          }

          /* ---- THEME 2: Blue Note Tall Vertical Jazz Bars ---- */
          if (theme === "bluenote") {
            var slotW = Math.max(4 * dpr, colW * 0.56);
            var slotH = Math.max(12 * dpr, laneH * 0.68);
            ctx.fillStyle = "rgba(180, 204, 240, 0.08)";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(cx - slotW * 0.5, ly - slotH * 0.5, slotW, slotH, slotW * 0.5);
            else ctx.rect(cx - slotW * 0.5, ly - slotH * 0.5, slotW, slotH);
            ctx.fill();

            if (vel > 0.01) {
              var bnCol = (ld.key === "hat" && si % spb === 0 && si > 0 && si % (spb * 2) === 0)
                ? [74, 144, 255]
                : ld.color;
              var barH = Math.max(slotW, slotH * (0.36 + vel * 0.64));
              if (isCurStep && !mutedLane) barH = Math.min(laneH * 0.86, barH * 1.16);
              var bnAlpha = mutedLane ? 0.14 : (isCurStep ? 1.0 : (0.45 + vel * 0.52));
              ctx.fillStyle = "rgba(" + bnCol[0] + "," + bnCol[1] + "," + bnCol[2] + "," + bnAlpha.toFixed(3) + ")";
              ctx.beginPath();
              if (typeof ctx.roundRect === "function") ctx.roundRect(cx - slotW * 0.5, ly - barH * 0.5, slotW, barH, slotW * 0.5);
              else ctx.rect(cx - slotW * 0.5, ly - barH * 0.5, slotW, barH);
              ctx.fill();
            }
            continue;
          }

          /* ---- THEME 3: Studio Console VU Emerald Horizontal Pills ---- */
          if (theme === "emerald") {
            if (vel <= 0.01) {
              ctx.fillStyle = "rgba(235, 245, 240, 0.12)";
              ctx.beginPath();
              ctx.arc(cx, ly, 2.2 * dpr, 0, Math.PI * 2);
              ctx.fill();
              continue;
            }
            var emCol = (isBeatOne && !mutedLane) ? [244, 184, 64] : ld.color;
            var pillW = Math.min(colW * 0.78, (isGhost ? 6.5 : (8.5 + vel * 6.5)) * dpr);
            var pillH = (isGhost ? 4.4 : 7.0) * dpr;
            if (isCurStep && !mutedLane) { pillW *= 1.15; pillH *= 1.22; }
            var emAlpha = mutedLane ? 0.14 : (isCurStep ? 1.0 : (0.48 + vel * 0.50));
            ctx.fillStyle = "rgba(" + emCol[0] + "," + emCol[1] + "," + emCol[2] + "," + emAlpha.toFixed(3) + ")";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(cx - pillW * 0.5, ly - pillH * 0.5, pillW, pillH, pillH * 0.5);
            else ctx.rect(cx - pillW * 0.5, ly - pillH * 0.5, pillW, pillH);
            ctx.fill();
            continue;
          }

          /* ---- THEME 4: Velvet Burgundy Wide Track Sliders + Concentric Glow ---- */
          if (theme === "burgundy") {
            if (vel <= 0.01) continue;
            var bgCol = (si % (spb * 2) === 0) ? [242, 106, 82] : [247, 239, 226];
            var slW = Math.min(colW * 0.86, (9.5 + vel * 7.5) * dpr);
            var slH = (6.2 + vel * 2.4) * dpr;
            if (isCurStep && !mutedLane) { slW *= 1.16; slH *= 1.2; }
            var bgAlpha = mutedLane ? 0.14 : (isCurStep ? 1.0 : (0.50 + vel * 0.48));
            if ((isAccent || isCurStep) && !mutedLane) {
              ctx.strokeStyle = "rgba(" + bgCol[0] + "," + bgCol[1] + "," + bgCol[2] + ", 0.28)";
              ctx.lineWidth = 1.2 * dpr;
              ctx.beginPath();
              ctx.arc(cx, ly, slH * 1.45, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.fillStyle = "rgba(" + bgCol[0] + "," + bgCol[1] + "," + bgCol[2] + "," + bgAlpha.toFixed(3) + ")";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(cx - slW * 0.5, ly - slH * 0.5, slW, slH, slH * 0.5);
            else ctx.rect(cx - slW * 0.5, ly - slH * 0.5, slW, slH);
            ctx.fill();
            continue;
          }

          /* ---- THEME 5 (Default): Tube Amber Acoustic Sculpted Sequencer ---- */
          if (vel <= 0.01) {
            ctx.fillStyle = "rgba(246, 241, 231, 0.10)";
            ctx.beginPath();
            ctx.arc(cx, ly, 1.7 * dpr, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }
          var ambAlpha = mutedLane ? 0.14 : (isCurStep ? 1.0 : (0.50 + vel * 0.48));
          if (ld.key === "hat") {
            /* Crisp Brushed-Brass '+' Hi-Hat Ticks */
            var tickR = (isAccent ? 4.8 : 3.9) * dpr * (isCurStep && !mutedLane ? 1.28 : 1);
            ctx.strokeStyle = "rgba(" + lr + "," + lg + "," + lb + "," + ambAlpha.toFixed(3) + ")";
            ctx.lineWidth = (isAccent ? 2.0 : 1.5) * dpr;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(cx - tickR, ly);
            ctx.lineTo(cx + tickR, ly);
            ctx.moveTo(cx, ly - tickR);
            ctx.lineTo(cx, ly + tickR);
            ctx.stroke();
          } else if (ld.key === "kick") {
            /* Sculpted Vacuum-Tube Vertical Amber Capsules + Double Acoustic Halo */
            var capW = Math.min(colW * 0.58, (5.8 + vel * 4.4) * dpr);
            var capH = Math.min(laneH * 0.76, (9.2 + vel * 7.2) * dpr);
            if (isCurStep && !mutedLane) { capW *= 1.16; capH *= 1.14; }
            if ((vel >= 0.72 || isCurStep) && !mutedLane) {
              ctx.strokeStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.34)";
              ctx.lineWidth = 1.25 * dpr;
              ctx.beginPath();
              if (typeof ctx.roundRect === "function") ctx.roundRect(cx - capW * 0.5 - 3.2 * dpr, ly - capH * 0.5 - 3.2 * dpr, capW + 6.4 * dpr, capH + 6.4 * dpr, (capW + 6.4 * dpr) * 0.5);
              else ctx.rect(cx - capW * 0.5 - 3.2 * dpr, ly - capH * 0.5 - 3.2 * dpr, capW + 6.4 * dpr, capH + 6.4 * dpr);
              ctx.stroke();
            }
            ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + "," + ambAlpha.toFixed(3) + ")";
            ctx.beginPath();
            if (typeof ctx.roundRect === "function") ctx.roundRect(cx - capW * 0.5, ly - capH * 0.5, capW, capH, capW * 0.5);
            else ctx.rect(cx - capW * 0.5, ly - capH * 0.5, capW, capH);
            ctx.fill();
          } else {
            /* Warm Ivory Snare / Rim Dots */
            var dotR = (3.1 + vel * 3.4) * dpr * (isCurStep && !mutedLane ? 1.24 : 1);
            ctx.beginPath();
            ctx.arc(cx, ly, dotR, 0, Math.PI * 2);
            if (isGhost && !mutedLane) {
              ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.24)";
              ctx.fill();
              ctx.strokeStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.78)";
              ctx.lineWidth = 1.2 * dpr;
              ctx.stroke();
            } else {
              ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + "," + ambAlpha.toFixed(3) + ")";
              ctx.fill();
            }
          }
        }
      }

      /* Vertical Playhead Beam */
      if (engine.isPlaying && state.step >= 0) {
        var sinceStep = Math.max(0, performance.now() - state.lastStepMs);
        var subFrac = Math.min(0.99, sinceStep / Math.max(40, state.stepDurMs));
        var playheadFrac = ((state.step + subFrac) % steps) / steps;
        var px = padLeft + playheadFrac * innerW;

        var beamGrad = ctx.createLinearGradient(px - 24 * dpr, 0, px + 6 * dpr, 0);
        beamGrad.addColorStop(0, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + ", 0)");
        beamGrad.addColorStop(0.86, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + ", 0.16)");
        beamGrad.addColorStop(1, "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + ", 0.03)");
        ctx.fillStyle = beamGrad;
        ctx.fillRect(Math.max(padLeft, px - 24 * dpr), topY - 4 * dpr, 30 * dpr, innerH + 8 * dpr);

        ctx.strokeStyle = "rgba(" + themePrimary[0] + "," + themePrimary[1] + "," + themePrimary[2] + ", 0.88)";
        ctx.lineWidth = (theme === "808" ? 2.0 : 1.6) * dpr;
        ctx.beginPath();
        ctx.moveTo(px, topY - 4 * dpr);
        ctx.lineTo(px, botY + 4 * dpr);
        ctx.stroke();
      }

      /* Acoustic Ripple Rings */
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
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.arc(rx, ry, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      /* Blue Note & Velvet Burgundy: Expressive Bottom Acoustic Spectrum Ribbon */
      if (geom.hasWaveRibbon) {
        var ribY = botY + (h - botY) * 0.52;
        var ribMaxH = Math.max(6 * dpr, (h - botY) * 0.40);
        var ribBars = 52;
        var ribGap = innerW / ribBars;
        var ribCol = theme === "bluenote" ? [74, 144, 255] : [247, 239, 226];
        var energy = 0.28 + Math.min(0.72, state.kickPulse * 0.65 + state.snarePulse * 0.45 + state.hatPulse * 0.2);
        var phaseT = engine.isPlaying ? (performance.now() * 0.0045) : 0.6;
        for (var bi = 0; bi < ribBars; bi += 1) {
          var bf = bi / (ribBars - 1);
          var env = Math.sin(bf * Math.PI);
          var wave = Math.abs(Math.sin(bf * 19.0 + phaseT) * Math.cos(bf * 7.5 - phaseT * 0.6));
          var liveMod = (isLiveFollowing() && engine.isPlaying && liveWaveData.length > 8)
            ? Math.min(1, Math.abs(liveWaveData[Math.floor(bf * (liveWaveData.length - 1))]) * 6.5)
            : 0;
          var bh = Math.max(2 * dpr, (0.14 + (wave * energy + liveMod * 0.6) * env) * ribMaxH);
          var rxPos = padLeft + bi * ribGap + ribGap * 0.25;
          var rw = Math.max(1.5 * dpr, ribGap * 0.46);
          ctx.fillStyle = "rgba(" + ribCol[0] + "," + ribCol[1] + "," + ribCol[2] + "," + (0.24 + env * 0.52).toFixed(2) + ")";
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") ctx.roundRect(rxPos, ribY - bh, rw, bh * 2, rw * 0.5);
          else ctx.rect(rxPos, ribY - bh, rw, bh * 2);
          ctx.fill();
        }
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
        if (!geom.hasWaveRibbon) {
          var mBoost = tel && tel.musicPulse > 0.2 ? (0.36 + tel.musicPulse * 0.48) : 0.36;
          ctx.strokeStyle = "rgba(76, 217, 192, " + Math.min(0.85, mBoost).toFixed(2) + ")";
          ctx.lineWidth = (tel && tel.musicPulse > 0.25 ? 2.0 : 1.3) * dpr;
          ctx.beginPath();
          var baseY = h - 7 * dpr;
          for (var mi = 0; mi < liveWaveData.length; mi += 2) {
            var mx = padLeft + (mi / (liveWaveData.length - 1)) * innerW;
            var my = baseY + Math.tanh(liveWaveData[mi] * 9.0) * (5.0 * dpr);
            if (mi === 0) ctx.moveTo(mx, my);
            else ctx.lineTo(mx, my);
          }
          ctx.stroke();
        }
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

        var viewMode = (document.body && document.body.getAttribute("data-stage-view")) || "feel";
        if (viewMode === "feel") {
          var feelNx = Math.max(0.05, Math.min(0.95, xCss / cssW));
          var feelNy = Math.max(0.08, Math.min(0.92, yCss / cssH));
          spawnRipple(feelNx, feelNy, 0.92, i18n.getKitRgb(engine.kit));
          if (typeof onFeelStageTap === "function") onFeelStageTap();
          ensureLoop();
          return;
        }

        var theme = (document.body && document.body.getAttribute("data-visual-theme")) || "amber";
        var padLeftCss = 40, padRightCss = 12;
        var topYCss = theme === "emerald" ? 24 : 14;
        var hasWaveRibbon = (theme === "bluenote" || theme === "burgundy");
        var botYCss = hasWaveRibbon ? Math.max(topYCss + 68, cssH - 32) : (cssH - 14);
        var innerW = Math.max(1, cssW - padLeftCss - padRightCss);
        var innerH = Math.max(20, botYCss - topYCss);
        var ny = Math.max(0, Math.min(1, (yCss - topYCss) / innerH));

        var kitRgb = i18n.getKitRgb(engine.kit);
        var lanes = [
          { key: "hat",   yFrac: 0.125, rgb: [228, 198, 142] },
          { key: "rim",   yFrac: 0.375, rgb: kitRgb },
          { key: "snare", yFrac: 0.625, rgb: [246, 241, 231] },
          { key: "kick",  yFrac: 0.875, rgb: kitRgb }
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
