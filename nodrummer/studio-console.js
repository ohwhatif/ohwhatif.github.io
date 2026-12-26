/* ============================================================================
 * PocketStudioConsole — 4-Lane Mixer, Swing/Room & Speed Trainer UI (v30.0)
 * ============================================================================
 * Cleanly extracted from app.js so mixer/feel controls and Speed Trainer
 * stay self-contained, testable, and decoupled from mic/AI orchestration:
 *   - 4-lane voice gains & mutes (kick / snare+tom / hat+crash / rim)
 *   - Swing slider (cleanly notes when odd-meter 3/4, 6/8, 7/8 ignores swing)
 *   - Studio room return slider + 1-click Reset Mix
 *   - Speed Trainer (`input` + `change` target sync, `pauseTrainer()` on song
 *     switch/Listen/Import, and `onTrainerBpmStep` hook for LiveSync reset!)
 * ============================================================================ */
(function (global) {
  "use strict";

  function create(deps) {
    var engine = deps.engine;
    var getSelectedGroove = deps.getSelectedGroove;
    var getLang = deps.getLang;
    var t = deps.t;
    var setStatus = deps.setStatus;
    var onMixChanged = deps.onMixChanged;
    var onBpmChanged = deps.onBpmChanged;
    var onTrainerBpmStep = deps.onTrainerBpmStep;

    var trainerActive = false;
    var trainerTargetBpm = 120;
    var trainerEveryBars = 4;
    var trainerStepBpm = 2;
    var trainerBarAccum = 0;

    function syncUI() {
      var lanes = ["kick", "snare", "hat", "rim"];
      for (var i = 0; i < lanes.length; i += 1) {
        var ln = lanes[i];
        var pct = Math.round(((engine.voiceGains && engine.voiceGains[ln] !== undefined) ? engine.voiceGains[ln] : 1) * 100);
        var sl = document.querySelector('[data-gain-lane="' + ln + '"]');
        if (sl && engine.voiceGains) {
          sl.value = String(pct);
        }
        var gv = document.querySelector('[data-gain-val="' + ln + '"]');
        if (gv) gv.textContent = pct + "%";
        var mb = document.querySelector('[data-mute-lane="' + ln + '"]');
        if (mb && engine.voiceMutes) {
          var muted = Boolean(engine.voiceMutes[ln]);
          mb.classList.toggle("is-muted", muted);
          mb.setAttribute("aria-pressed", muted ? "true" : "false");
        }
      }
      var g = getSelectedGroove ? getSelectedGroove() : engine.groove;
      var supportsSwing = !g || g.steps === 16 || g.steps === 20;
      var effSwing = (typeof engine.userSwing === "number" && isFinite(engine.userSwing))
        ? engine.userSwing
        : ((g && g.swing) || 0);
      var swSl = document.getElementById("mix-swing");
      var swVal = document.getElementById("mix-swing-val");
      if (swSl) {
        swSl.disabled = !supportsSwing;
        swSl.value = String(Math.round(effSwing * 100));
      }
      if (swVal) {
        swVal.textContent = supportsSwing ? (Math.round(effSwing * 100) + "%") : "—";
      }
      var rmSl = document.getElementById("mix-room");
      var rmVal = document.getElementById("mix-room-val");
      var rmPct = Math.round((typeof engine.roomScale === "number" ? engine.roomScale : 1) * 100);
      if (rmSl) rmSl.value = String(rmPct);
      if (rmVal) rmVal.textContent = rmPct + "%";
      updateTrainerUI();
    }

    function updateTrainerUI() {
      var tb = document.getElementById("btn-trainer-toggle");
      var sl = document.getElementById("studio-drawer-label");
      var isEn = getLang() === "en";
      if (tb) {
        tb.classList.toggle("is-active", trainerActive);
        tb.setAttribute("aria-pressed", trainerActive ? "true" : "false");
        tb.textContent = trainerActive
          ? ((isEn ? "Active → " : "漸快 → ") + trainerTargetBpm)
          : t("trainerToggle");
      }
      if (sl) {
        sl.textContent = trainerActive
          ? ((isEn ? "Trainer " : "漸快 ") + engine.bpm + "→" + trainerTargetBpm)
          : t("studioDrawerBtn");
      }
    }

    function resetBarAccum() {
      trainerBarAccum = 0;
    }

    function pauseTrainer() {
      trainerActive = false;
      trainerBarAccum = 0;
      updateTrainerUI();
    }

    function onBar() {
      if (!trainerActive || !engine.isPlaying) return;
      trainerBarAccum += 1;
      if (trainerBarAccum < trainerEveryBars) return;
      trainerBarAccum = 0;
      var cur = engine.bpm;
      if (cur === trainerTargetBpm) {
        trainerActive = false;
        updateTrainerUI();
        setStatus(t("statusTrainerDone", { bpm: cur }));
        return;
      }
      var dir = trainerTargetBpm > cur ? 1 : -1;
      var next = cur + dir * trainerStepBpm;
      if ((dir > 0 && next >= trainerTargetBpm) || (dir < 0 && next <= trainerTargetBpm)) {
        next = trainerTargetBpm;
        trainerActive = false;
      }
      engine.setBpm(next, { foldOctave: false });
      if (onTrainerBpmStep) onTrainerBpmStep(engine.bpm);
      if (onBpmChanged) onBpmChanged();
      updateTrainerUI();
      setStatus(trainerActive ? t("statusTrainerStep", { bpm: engine.bpm }) : t("statusTrainerDone", { bpm: engine.bpm }));
    }

    function bindUI() {
      var studioBtn = document.getElementById("btn-studio-drawer");
      var studioTray = document.getElementById("studio-tray");
      if (studioBtn && studioTray) {
        studioBtn.addEventListener("click", function () {
          var opening = studioTray.hidden;
          studioTray.hidden = !opening;
          studioBtn.setAttribute("aria-expanded", opening ? "true" : "false");
          if (opening) syncUI();
        });
      }

      var gainSliders = document.querySelectorAll("[data-gain-lane]");
      for (var gs = 0; gs < gainSliders.length; gs += 1) {
        gainSliders[gs].addEventListener("input", function (ev) {
          var ln = ev.currentTarget.getAttribute("data-gain-lane");
          var pct = Math.round(Number(ev.currentTarget.value) || 0);
          engine.setVoiceGain(ln, pct / 100);
          var gv = document.querySelector('[data-gain-val="' + ln + '"]');
          if (gv) gv.textContent = pct + "%";
          if (onMixChanged) onMixChanged(false);
        });
      }

      var muteBtns = document.querySelectorAll("[data-mute-lane]");
      for (var mb = 0; mb < muteBtns.length; mb += 1) {
        muteBtns[mb].addEventListener("click", function (ev) {
          var btn = ev.currentTarget;
          var ln = btn.getAttribute("data-mute-lane");
          var next = !(engine.voiceMutes && engine.voiceMutes[ln]);
          engine.setVoiceMute(ln, next);
          btn.classList.toggle("is-muted", next);
          btn.setAttribute("aria-pressed", next ? "true" : "false");
          if (onMixChanged) onMixChanged(true);
        });
      }

      var swSl = document.getElementById("mix-swing");
      var swVal = document.getElementById("mix-swing-val");
      if (swSl) {
        swSl.addEventListener("input", function () {
          var pct = Math.max(0, Math.min(45, Number(swSl.value) || 0));
          engine.setSwing(pct / 100);
          if (swVal) swVal.textContent = pct + "%";
          if (onMixChanged) onMixChanged(false);
        });
      }

      var rmSl = document.getElementById("mix-room");
      var rmVal = document.getElementById("mix-room-val");
      if (rmSl) {
        rmSl.addEventListener("input", function () {
          var pct = Math.max(0, Math.min(160, Number(rmSl.value) || 0));
          engine.setRoomAmount(pct / 100);
          if (rmVal) rmVal.textContent = pct + "%";
          if (onMixChanged) onMixChanged(false);
        });
      }

      var mixResetBtn = document.getElementById("btn-mix-reset");
      if (mixResetBtn) {
        mixResetBtn.addEventListener("click", function () {
          var lanes = ["kick", "snare", "hat", "rim"];
          for (var i = 0; i < lanes.length; i += 1) {
            engine.setVoiceGain(lanes[i], 1.0);
            engine.setVoiceMute(lanes[i], false);
          }
          engine.setSwing(null);
          engine.setRoomAmount(1.0);
          syncUI();
          if (onMixChanged) onMixChanged(true);
        });
      }

      var trToggle = document.getElementById("btn-trainer-toggle");
      var trTarget = document.getElementById("trainer-target");
      var trBars = document.getElementById("trainer-bars");
      var trStep = document.getElementById("trainer-step");

      function readTarget(clampInput) {
        if (!trTarget) return;
        var n = Number(trTarget.value);
        if (isFinite(n) && n >= 40 && n <= 220) {
          trainerTargetBpm = Math.round(n);
        } else if (clampInput) {
          trainerTargetBpm = Math.max(40, Math.min(220, Math.round(n) || 120));
          trTarget.value = String(trainerTargetBpm);
        }
        updateTrainerUI();
      }
      if (trTarget) {
        trTarget.addEventListener("input", function () { readTarget(false); });
        trTarget.addEventListener("change", function () { readTarget(true); });
      }
      if (trBars) trBars.addEventListener("change", function () { trainerEveryBars = Math.max(1, Math.min(32, Number(trBars.value) || 4)); });
      if (trStep) trStep.addEventListener("change", function () { trainerStepBpm = Math.max(1, Math.min(20, Number(trStep.value) || 2)); });
      if (trToggle) {
        trToggle.addEventListener("click", function () {
          trainerActive = !trainerActive;
          trainerBarAccum = 0;
          readTarget(true);
          if (trBars) trainerEveryBars = Math.max(1, Math.min(32, Number(trBars.value) || 4));
          if (trStep) trainerStepBpm = Math.max(1, Math.min(20, Number(trStep.value) || 2));
          updateTrainerUI();
        });
      }
    }

    return {
      bindUI: bindUI,
      syncUI: syncUI,
      updateTrainerUI: updateTrainerUI,
      onBar: onBar,
      resetBarAccum: resetBarAccum,
      pauseTrainer: pauseTrainer,
      isTrainerActive: function () { return trainerActive; }
    };
  }

  global.PocketStudioConsole = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
