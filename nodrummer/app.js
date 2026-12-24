/* ============================================================================
 * Pocket Drummer — Main Application Controller (v30.0)
 * ============================================================================
 * Architecture (clean, single-responsibility modules):
 *   - storage-share.js  : APP_VERSION, validated localStorage & compact share URL
 *   - i18n.js           : Bilingual copy (zh-Hant / en), kit colors, crate tabs
 *   - drum-samples.js   : 25 phase-aligned VCSL CC0 samples & loudness matching
 *   - drum-engine.js    : Zero-latency hybrid acoustic/synth engine & scheduler
 *   - live-sync.js      : Hybrid PBFDAF + Wiener + Streaming BeatNet live tracker
 *   - sync-bridge.js    : Off-main-thread sync-worker bridge & Auto-Dynamics
 *   - studio-console.js : 4-lane mixer, Swing/Room controls & Speed Trainer
 *   - backing-track.js  : Pitch-preserving sync backing track & bar-step resume
 *   - setlist.js        : Personal 100-song local setlist manager
 *   - recorder-export.js: Jam Recorder + Take Preview, GM MIDI & Hybrid WAV export
 *   - calibrator.js     : Per-device latency storage, 3-Ping & 8-Tap calibrators
 *   - stage-view.js     : 60fps canvas stage, mic meter & Live Phase-Sync Scope
 *   - audio-analyzer.js : Stage-1 VAD + Beat This! / BeatNet tempo & meter engine
 *   - app.js (this)     : State coordination, mic capture lifecycle & UI wiring
 * ============================================================================ */
(function () {
  "use strict";

  var STORAGE = window.PocketStorage || {};
  var APP_VER = STORAGE.APP_VERSION || "30.0";
  var WORKLET_URL = "./mic-worklet.js?v=" + APP_VER;
  var SYNC_WORKER_URL = "./sync-worker.js?v=" + APP_VER;
  var NEURAL_WORKER_URL = "./neural-worker.js?v=" + APP_VER;

  var AUDIO_CFG = {
    preampInit: 4.0,          /* Initial Stage-1 linear preamp gain (for raw OS mic) */
    preampMax: 18.0,          /* +25 dB max Stage-1 lift for quiet rooms */
    preampTargetPeak: 0.11,   /* Desired Stage-1 musical peak */
    preampMinActive: 0.00018, /* Ignore dead-zero silence below this peak */
    preampDuckPeak: 0.68,     /* Fast-duck Stage-1 gain if input exceeds this */
    preampTickMs: 120,
    peakReleaseSec: 1.40,     /* Musical slow-release envelope (sample-rate invariant) */
    liveCapSpeaker: 4.5,      /* Max LiveSync preamp on speaker (protects headroom) */
    liveCapHeadphone: 10.0,   /* Max LiveSync preamp on headphones (zero echo) */
    liveClipPeak: 0.88,       /* Step down gain if speaker burst clips >0.88 */
    liveClipStreakNeed: 2,
    liveClipStepMult: 0.62
  };

  /* ---- Core Services & Application State ---- */
  var I18N = window.PocketI18n;
  var engine = new window.PocketDrumEngine();
  var grooves = window.PocketGrooves || [];

  var currentLang = "zh-Hant";
  var liveSyncEnabled = true;
  var bgMixEnabled = true;
  try {
    var savedBgMix = window.localStorage.getItem("pd_bg_mix_v1");
    if (savedBgMix === "0") bgMixEnabled = false;
  } catch (_) {}
  var visualThemeMode = "auto";
  try {
    var savedTheme = window.localStorage.getItem("pd_theme_mode_v1");
    if (savedTheme && { auto: 1, amber: 1, bluenote: 1, "808": 1, emerald: 1, burgundy: 1 }[savedTheme]) {
      visualThemeMode = savedTheme;
    }
  } catch (_) {}
  var THEME_ORDER = ["auto", "amber", "bluenote", "808", "emerald", "burgundy"];
  var THEME_META_HEX = {
    amber: "#0c0b0a",
    bluenote: "#080c15",
    "808": "#09090b",
    emerald: "#0a0d0c",
    burgundy: "#110a0c"
  };
  var saveStateTimer = 0;
  var isRestoringState = false;
  var extraSeedsRequested = false;
  var ensureExtraSeedsLoaded = null;

  var selectedGroove = grooves[0];
  var currentMatches = [];
  var detectedStyle = null;
  var activeCrateCat = "all";
  var pendingAbstainResult = null;
  var lastEngineSnap = null;
  var wakeLockSentinel = null;
  var audioCtxStateBound = false;

  /* Generation counters prevent stale async Promises from hijacking newer actions */
  var refineGen = 0;
  var micSessionGen = 0;
  var speechRetryCount = 0;

  /* Mic capture & LiveSync runtime state */
  var isStartingMic = false;
  var isListening = false;
  var isRefining = false;
  var isLiveFollowing = false;
  var isTabAudioSession = false;
  var micStream = null;
  var micSource = null;
  var micPreampNode = null;
  var micProcessor = null;
  var micSilentGain = null;
  var micRefConnected = false;
  var micWorkletCtx = null;
  var usingAudioWorklet = false;
  var captureSampleRate = 44100;
  var micPreampGain = AUDIO_CFG.preampInit;
  var micSmoothPeak = 0;
  var lastAgcPerfMs = 0;
  var liveClipStreak = 0;
  var lastChunkPerfMs = 0;
  var streamSession = null;
  var liveWaveData = new Float32Array(128);
  var tapTimes = [];

  function t(key, vars) {
    return I18N.t(currentLang, key, vars);
  }

  function setStatus(msg) {
    var el = document.getElementById("status-line");
    if (el) el.textContent = msg;
  }

  function resolveVisualTheme() {
    if (visualThemeMode !== "auto") return visualThemeMode;
    var kit = (engine && engine.kit) || "cajon";
    if (kit === "brush") return "bluenote";
    if (kit === "808") return "808";
    if (kit === "zen") return "emerald";
    if (kit === "arena") return "burgundy";
    var gId = selectedGroove && selectedGroove.id;
    var cat = (gId && I18N && I18N.GROOVE_CATEGORY && I18N.GROOVE_CATEGORY[gId]) || "";
    if (cat === "jazzlatin") return "bluenote";
    if (cat === "electro") return "808";
    if (cat === "zenmeter") return "emerald";
    return "amber";
  }

  function applyVisualTheme(mode, announce) {
    if (mode && { auto: 1, amber: 1, bluenote: 1, "808": 1, emerald: 1, burgundy: 1 }[mode]) {
      visualThemeMode = mode;
      try { window.localStorage.setItem("pd_theme_mode_v1", visualThemeMode); } catch (_) {}
    }
    var resolved = resolveVisualTheme();
    document.body.setAttribute("data-visual-theme", resolved);
    document.body.setAttribute("data-theme-mode", visualThemeMode);
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && THEME_META_HEX[resolved]) {
      metaTheme.setAttribute("content", THEME_META_HEX[resolved]);
    }
    var swBtns = document.querySelectorAll("[data-theme-opt]");
    for (var i = 0; i < swBtns.length; i += 1) {
      var active = swBtns[i].getAttribute("data-theme-opt") === visualThemeMode;
      swBtns[i].classList.toggle("is-active", active);
      swBtns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
    var quickLbl = document.getElementById("theme-quick-label");
    if (quickLbl) {
      var shortKeyMap = {
        auto: "themeShortAuto",
        amber: "themeShortAmber",
        bluenote: "themeShortBluenote",
        "808": "themeShort808",
        emerald: "themeShortEmerald",
        burgundy: "themeShortBurgundy"
      };
      quickLbl.textContent = t(shortKeyMap[visualThemeMode] || "themeShortAuto");
    }
    if (stageView && stageView.ensureLoop) stageView.ensureLoop();
    if (announce) {
      var keyMap = {
        auto: "themeAuto",
        amber: "themeAmber",
        bluenote: "themeBluenote",
        "808": "theme808",
        emerald: "themeEmerald",
        burgundy: "themeBurgundy"
      };
      var lbl = t(keyMap[visualThemeMode] || "themeAuto");
      var resolvedLbl = t(keyMap[resolved] || "themeAmber");
      setStatus(visualThemeMode === "auto"
        ? (lbl + " · " + resolvedLbl)
        : lbl);
    }
  }

  function setAudioSessionType(mode) {
    try {
      if (navigator && navigator.audioSession && "type" in navigator.audioSession) {
        var effective = (mode === "playback" && bgMixEnabled) ? "ambient" : mode;
        navigator.audioSession.type = effective;
      }
    } catch (_) {}
  }

  function isAudioNeededNow() {
    return Boolean(
      engine.isPlaying ||
      isListening ||
      isStartingMic ||
      (calibrator && (calibrator.isPingActive() || calibrator.isTapActive()))
    );
  }

  function bindAudioContextResilience() {
    if (audioCtxStateBound || !engine || !engine.ctx) return;
    audioCtxStateBound = true;
    try {
      engine.ctx.addEventListener("statechange", function () {
        if (!engine.ctx) return;
        if (engine.ctx.state === "interrupted" || engine.ctx.state === "suspended") {
          if (document.visibilityState === "visible" && isAudioNeededNow()) {
            engine.ctx.resume().catch(function () {});
          }
        }
      });
    } catch (_) {}
  }

  function ensureWorkletLoaded() {
    if (engine.ctx && engine.ctx.audioWorklet && typeof AudioWorkletNode === "function") {
      if (micWorkletCtx === engine.ctx) return Promise.resolve(true);
      return engine.ctx.audioWorklet.addModule(WORKLET_URL).then(function () {
        micWorkletCtx = engine.ctx;
        return true;
      }).catch(function () {
        return false;
      });
    }
    return Promise.resolve(false);
  }

  function syncWakeLock() {
    var needLock = Boolean(engine.isPlaying || isListening);
    if (!navigator.wakeLock || typeof navigator.wakeLock.request !== "function") return;
    if (needLock && !wakeLockSentinel && document.visibilityState === "visible") {
      navigator.wakeLock.request("screen").then(function (sentinel) {
        wakeLockSentinel = sentinel;
        sentinel.addEventListener("release", function () {
          if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
        });
      }).catch(function () {});
    } else if (!needLock && wakeLockSentinel) {
      var prev = wakeLockSentinel;
      wakeLockSentinel = null;
      try { prev.release(); } catch (_) {}
    }
  }

  function recycleWorkletBuffers(bufs) {
    if (!usingAudioWorklet || !micProcessor || !micProcessor.port || !bufs || !bufs.length) return;
    var valid = [];
    for (var i = 0; i < bufs.length; i += 1) {
      if (bufs[i] && bufs[i].byteLength === 2048) valid.push(bufs[i]);
    }
    if (!valid.length) return;
    try { micProcessor.port.postMessage({ recycle: valid }, valid); } catch (_) {}
  }

  /* ---- Instantiate Modular Subsystems ---- */
  var liveSync = window.PocketSyncBridge.create({
    engine: engine,
    workerUrl: SYNC_WORKER_URL,
    getMicSessionGen: function () { return micSessionGen; },
    isLiveFollowing: function () { return isLiveFollowing; },
    getSelectedGroove: function () { return selectedGroove; },
    recycleWorkletBuffers: recycleWorkletBuffers,
    onSnap: function (snap) {
      stageView.updateSyncPill(snap);
      if (snap.bpmAdjusted) updateBpmDisplay();
      if (snap.mode === "speaker-aec") calibrator.recordLiveSyncTau(snap.tauMs, snap.echoCorr);
    },
    onAutoSection: function (sec) {
      setSectionUI(sec, false);
    },
    onBreakChanged: function () {
      stageView.updateHud();
      stageView.ensureLoop();
    }
  });

  var studioConsole = window.PocketStudioConsole.create({
    engine: engine,
    getSelectedGroove: function () { return selectedGroove; },
    getLang: function () { return currentLang; },
    t: t,
    setStatus: setStatus,
    onMixChanged: function (redrawStage) {
      if (redrawStage) stageView.ensureLoop();
      scheduleSaveState();
    },
    onBpmChanged: function () { updateBpmDisplay(); },
    onTrainerBpmStep: function () {
      if (isLiveFollowing && liveSync && engine.ctx) {
        liveSync.notifyExternalReset(engine.ctx.currentTime);
      }
    }
  });

  function captureJamSnapshot() {
    return {
      grooveId: selectedGroove ? selectedGroove.id : (grooves[0] && grooves[0].id),
      bpm: engine.bpm,
      kit: engine.kit,
      volume: engine.userVolume,
      topper: Boolean(engine.topperMode),
      autoFill: Boolean(engine.autoFillEnabled),
      countIn: Boolean(engine.countInEnabled),
      liveSync: Boolean(liveSyncEnabled),
      autoDynamics: Boolean(liveSync && liveSync.isAutoDynamicsEnabled()),
      section: engine.section === "chorus" ? "chorus" : "verse",
      lang: currentLang,
      swing: engine.userSwing,
      room: engine.roomScale,
      voiceMix: {
        gains: Object.assign({}, engine.voiceGains || {}),
        mutes: Object.assign({}, engine.voiceMutes || {})
      },
      stepOverrides: Object.assign({}, engine.stepOverrides || {})
    };
  }

  function scheduleSaveState() {
    if (isRestoringState || !STORAGE.saveLastState) return;
    if (saveStateTimer) window.clearTimeout(saveStateTimer);
    saveStateTimer = window.setTimeout(function () {
      saveStateTimer = 0;
      STORAGE.saveLastState(captureJamSnapshot());
    }, 320);
  }

  function applyJamSnapshot(snap, opts) {
    if (!snap) return;
    var cfg = opts || {};
    if (cfg.fromSetlist) {
      refineGen += 1;
      hideAbstainCard();
      stopActiveListeningOrCal();
      studioConsole.pauseTrainer();
      engine.outroPending = false;
      engine.setBreakMute(false);
      var outroPadEl = document.getElementById("pad-outro");
      if (outroPadEl) outroPadEl.classList.remove("is-armed");
      if (backingTrack && backingTrack.isPlaying()) backingTrack.stop(false);
      if (isLiveFollowing && liveSync && engine.ctx) {
        liveSync.notifyExternalReset(engine.ctx.currentTime, { clearUserOffset: true });
      }
    }
    isRestoringState = true;
    try {
      if (typeof snap.bpm === "number" && isFinite(snap.bpm)) engine.setBpm(snap.bpm, { foldOctave: false });
      if (snap.grooveId) {
        for (var i = 0; i < grooves.length; i += 1) {
          if (grooves[i].id === snap.grooveId) {
            if (!currentMatches.some(function (m) { return m.groove.id === grooves[i].id; })) {
              currentMatches = [
                { groove: grooves[i], score: 1 },
                currentMatches[0] || { groove: grooves[0], score: 0.9 },
                currentMatches[1] || { groove: grooves[1], score: 0.85 }
              ];
            }
            selectGroove(grooves[i], false);
            break;
          }
        }
      }
      if (snap.kit) setKitUI(snap.kit, false);
      if (typeof snap.volume === "number" && isFinite(snap.volume)) {
        engine.setVolume(snap.volume);
        var vs = document.getElementById("drum-vol");
        var vr = document.getElementById("vol-readout");
        var pct = Math.round(snap.volume * 100);
        if (vs) vs.value = String(pct);
        if (vr) vr.textContent = pct + "%";
      }
      if (typeof snap.topper === "boolean") setTopperUI(snap.topper, false);
      if (typeof snap.autoFill === "boolean") setAutoFillUI(snap.autoFill, false);
      if (typeof snap.countIn === "boolean") {
        engine.setCountIn(snap.countIn);
        var cb = document.getElementById("btn-countin");
        if (cb) { cb.classList.toggle("is-active", snap.countIn); cb.setAttribute("aria-pressed", snap.countIn ? "true" : "false"); }
      }
      if (typeof snap.liveSync === "boolean") {
        liveSyncEnabled = snap.liveSync;
        var lb = document.getElementById("btn-live-sync");
        if (lb) { lb.classList.toggle("is-active", liveSyncEnabled); lb.setAttribute("aria-pressed", liveSyncEnabled ? "true" : "false"); }
      }
      if (typeof snap.autoDynamics === "boolean" && liveSync) {
        liveSync.setAutoDynamics(snap.autoDynamics);
        var ab = document.getElementById("btn-autodym");
        if (ab) { ab.classList.toggle("is-active", snap.autoDynamics); ab.setAttribute("aria-pressed", snap.autoDynamics ? "true" : "false"); }
      }
      if (snap.section === "chorus" || snap.section === "verse") setSectionUI(snap.section, false);
      /* P1-5 fix: always apply swing (including null to clear previous song's swing!) and reset room/mix when absent */
      engine.setSwing(snap.swing !== undefined ? snap.swing : null);
      engine.setRoomAmount((typeof snap.room === "number" && isFinite(snap.room)) ? snap.room : 1.0);
      var lanes = ["kick", "snare", "hat", "rim"];
      for (var li = 0; li < lanes.length; li += 1) {
        var ln = lanes[li];
        var gVal = (snap.voiceMix && snap.voiceMix.gains && typeof snap.voiceMix.gains[ln] === "number")
          ? snap.voiceMix.gains[ln]
          : 1.0;
        var mVal = Boolean(snap.voiceMix && snap.voiceMix.mutes && snap.voiceMix.mutes[ln] === true);
        engine.setVoiceGain(ln, gVal);
        engine.setVoiceMute(ln, mVal);
      }
      if (snap.stepOverrides && typeof snap.stepOverrides === "object") {
        engine.stepOverrides = STORAGE.sanitizeOverrides
          ? STORAGE.sanitizeOverrides(snap.stepOverrides, grooves)
          : Object.assign({}, snap.stepOverrides);
      } else if (cfg.fromSetlist) {
        engine.stepOverrides = {};
      }
      studioConsole.syncUI();
      updateBpmDisplay();
      stageView.updateHud();
      stageView.ensureLoop();
      if (backingTrack && !cfg.fromSetlist) backingTrack.updateBpmSync();
    } finally {
      isRestoringState = false;
    }
  }

  /* ---- Instantiate Stage View, Calibrator, Backing Track, Setlist & Exporter ---- */
  var backingTrack = null;
  var setlist = null;
  var exporter = null;

  var stageView = window.PocketStageView.create({
    engine: engine,
    liveSync: liveSync,
    getTelemetry: function () { return liveSync ? liveSync.getVisualTelemetry() : null; },
    onStepEdited: function () { scheduleSaveState(); },
    onFeelStageTap: function () { handleTap(); },
    i18n: I18N,
    getLang: function () { return currentLang; },
    t: t,
    getSelectedGroove: function () { return selectedGroove; },
    getGrooves: function () { return grooves; },
    isListening: function () { return isListening; },
    isLiveFollowing: function () { return isLiveFollowing; },
    liveWaveData: liveWaveData
  });

  if (window.PocketBackingTrack) {
    backingTrack = window.PocketBackingTrack.create({
      engine: engine,
      getLang: function () { return currentLang; },
      onTrackChanged: function (hasTrack) {
        if (hasTrack && exporter && exporter.isRecording() && backingTrack.getOutputNode()) {
          exporter.attachExtraNode(backingTrack.getOutputNode(), false);
        }
        stageView.ensureLoop();
      }
    });
  }
  if (window.PocketSetlist) {
    setlist = window.PocketSetlist.create({
      getSnapshot: captureJamSnapshot,
      applySnapshot: function (snap) {
        applyJamSnapshot(snap, { fromSetlist: true });
        scheduleSaveState();
      },
      getGrooves: function () { return grooves; },
      getLang: function () { return currentLang; },
      i18n: I18N,
      t: t,
      setStatus: setStatus
    });
  }
  if (window.PocketExport) {
    exporter = window.PocketExport.create({
      engine: engine,
      getGroove: function () { return selectedGroove; },
      getRawMicNode: function () { return micSource; },
      getBackingNode: function () { return backingTrack ? backingTrack.getOutputNode() : null; },
      isSpeakerAec: function () { return Boolean(calibrator && calibrator.getOutputMode() === "speaker" && isLiveFollowing); },
      getLang: function () { return currentLang; },
      t: t,
      setStatus: setStatus
    });
  }

  var calibrator = window.PocketCalibrator.create({
    engine: engine,
    getLang: function () { return currentLang; },
    t: t,
    setStatus: setStatus,
    setAudioSessionType: setAudioSessionType,
    bindAudioContextResilience: bindAudioContextResilience,
    ensureWorkletLoaded: ensureWorkletLoaded,
    stopAllBeforeCal: function () {
      if (engine.isPlaying) {
        engine.stop();
        setPlayUI(false);
      }
      if (backingTrack) backingTrack.stop(false);
      if (exporter) exporter.stopPreview();
      cleanupMic();
    },
    isMicStarting: function () { return isStartingMic; },
    getMicCaptureInfo: function () {
      return { usingWorklet: usingAudioWorklet, sampleRate: captureSampleRate };
    },
    onTapRipple: function () {
      stageView.spawnRipple(0.5, 0.5, 0.72, I18N.getKitRgb(engine.kit));
    },
    onOutputModeLiveShift: function (deltaSec) {
      if (!engine.isPlaying) return;
      engine.nudgePhase(deltaSec);
      if (isLiveFollowing && liveSync && engine.ctx) {
        liveSync.notifyExternalReset(engine.ctx.currentTime, { clearUserOffset: true });
      }
    }
  });

  /* ---- Single-Entry State Transitions (Prevents Overlapping Illegal Modes!) ---- */
  function stopActiveListeningOrCal() {
    calibrator.cancelTapCalibration(false);
    calibrator.cancelPingCalibration();
    if (isListening || isStartingMic || isRefining) {
      cleanupMic();
    }
  }

  function cleanupMic() {
    micSessionGen += 1;
    if (micRefConnected && engine && engine.master && micProcessor) {
      try { engine.master.disconnect(micProcessor); } catch (_) {}
    }
    micRefConnected = false;
    if (micProcessor) {
      if (micProcessor.port) {
        try { micProcessor.port.postMessage({ stop: true }); } catch (_) {}
        try { micProcessor.port.onmessage = null; } catch (_) {}
      }
      try { micProcessor.disconnect(); } catch (_) {}
      micProcessor = null;
    }
    if (micPreampNode) {
      try { micPreampNode.disconnect(); } catch (_) {}
      micPreampNode = null;
    }
    if (micSource) {
      try { micSource.disconnect(); } catch (_) {}
      micSource = null;
    }
    if (micSilentGain) {
      try { micSilentGain.disconnect(); } catch (_) {}
      micSilentGain = null;
    }
    if (micStream) {
      var tracks = micStream.getTracks();
      for (var i = 0; i < tracks.length; i += 1) {
        try { tracks[i].onended = null; } catch (_) {}
        tracks[i].stop();
      }
      micStream = null;
    }
    isListening = false;
    isStartingMic = false;
    isRefining = false;
    isLiveFollowing = false;
    micSmoothPeak = 0;
    liveClipStreak = 0;
    streamSession = null;
    calibrator.resetSessionSamples();
    document.body.classList.remove("is-listening");
    if (engine && engine.breakMuted) engine.setBreakMute(false);
    if (liveSync) liveSync.reset();

    setAudioSessionType("playback");

    var btn = document.getElementById("btn-listen");
    var lbl = document.getElementById("listen-label");
    if (btn) btn.classList.remove("is-recording");
    if (lbl) lbl.textContent = t("listenStart");
    stageView.updateLockMeter(false);
    stageView.updateSyncPill(null);
    stageView.ensureLoop();
    syncWakeLock();
  }

  function transitionMicToLiveFollow(ioLatSec) {
    var liveCap = calibrator.getOutputMode() === "speaker"
      ? AUDIO_CFG.liveCapSpeaker
      : AUDIO_CFG.liveCapHeadphone;
    var safeLiveGain = Math.max(1.0, Math.min(micPreampGain, liveCap));
    micPreampGain = safeLiveGain;
    liveClipStreak = 0;
    if (micPreampNode && engine.ctx) {
      try {
        var nowT = engine.ctx.currentTime;
        micPreampNode.gain.cancelScheduledValues(nowT);
        micPreampNode.gain.setValueAtTime(micPreampNode.gain.value, nowT);
        micPreampNode.gain.linearRampToValueAtTime(safeLiveGain, nowT + 0.055);
      } catch (_) {}
    }
    isListening = false;
    isStartingMic = false;
    isRefining = false;
    streamSession = null;
    isLiveFollowing = true;
    calibrator.resetSessionSamples();
    document.body.classList.remove("is-listening");
    if (liveSync) liveSync.reset(ioLatSec);

    var btn = document.getElementById("btn-listen");
    var lbl = document.getElementById("listen-label");
    if (btn) btn.classList.remove("is-recording");
    if (lbl) lbl.textContent = t("listenStart");
    stageView.updateLockMeter(false);
    stageView.ensureLoop();
    stageView.updateSyncPill(null);
  }

  /* ---- UI State Helpers ---- */
  function updateEngineStatusUI(snap) {
    if (snap) lastEngineSnap = snap;
    var pill = document.getElementById("engine-pill");
    var lbl = document.getElementById("engine-label");
    if (!pill || !lbl) return;
    var s = lastEngineSnap || { isReady: false, ensembleCount: 0 };
    pill.classList.remove("is-partial", "is-ready");
    if (s.isReady && s.ensembleCount >= 3) {
      pill.classList.add("is-ready");
      lbl.textContent = t("engineReady");
    } else if (s.isReady) {
      pill.classList.add("is-partial");
      lbl.textContent = t("enginePartial", { n: Math.max(1, s.ensembleCount || 1) });
    } else {
      lbl.textContent = t("engineWarming");
    }
  }

  function updateTopperHint() {
    var chip = document.getElementById("topper-hint");
    if (!chip) return;
    chip.hidden = !Boolean(detectedStyle && detectedStyle.hasHeavyDrums && !engine.topperMode && !pendingAbstainResult);
  }

  function setAbstainedDecks(abstained) {
    var md = document.getElementById("matches-deck");
    var cd = document.getElementById("console-deck");
    if (md) md.classList.toggle("is-abstained", Boolean(abstained));
    if (cd) cd.classList.toggle("is-abstained", Boolean(abstained));
  }

  function hideAbstainCard() {
    pendingAbstainResult = null;
    var card = document.getElementById("abstain-card");
    if (card) card.hidden = true;
    setAbstainedDecks(false);
    updateBpmDisplay();
    updateTopperHint();
  }

  function showAbstainCard(result) {
    pendingAbstainResult = result || null;
    var card = document.getElementById("abstain-card");
    if (!card || !result || !result.analysis) return;
    var a = result.analysis;
    var rel = typeof a.reliability === "number" ? a.reliability : 25;
    var reasonKey = "abstainReasonSparse";
    if (a.abstainReason === "speech") reasonKey = "abstainReasonSpeech";
    else if (a.abstainReason === "rubato") reasonKey = "abstainReasonRubato";
    else if (a.abstainReason === "weak-pulse") reasonKey = "abstainReasonWeak";

    var badgeEl = document.getElementById("abstain-badge");
    var titleEl = document.getElementById("abstain-title");
    var descEl = document.getElementById("abstain-desc");
    var tryBtn = document.getElementById("btn-abstain-try");
    var metaEl = document.getElementById("analysis-meta");
    if (badgeEl) badgeEl.textContent = t("abstainBadge", { rel: rel });
    if (titleEl) titleEl.textContent = t("abstainTitle");
    if (descEl) descEl.textContent = t(reasonKey);
    if (tryBtn) {
      tryBtn.hidden = Boolean(a.abstainReason === "speech" || a.lowSignal);
      tryBtn.textContent = t("abstainTryBtn", { bpm: a.bpm, meter: a.meter });
    }
    if (metaEl) metaEl.textContent = t("metaAbstained");
    setAbstainedDecks(true);
    card.hidden = false;
    updateTopperHint();
    setStatus(t("statusAbstain", { rel: rel }));
  }

  function updateBpmDisplay() {
    var bpmEl = document.getElementById("bpm-num");
    if (bpmEl) bpmEl.textContent = String(engine.bpm);
    var metaEl = document.getElementById("analysis-meta");
    if (metaEl && selectedGroove && !pendingAbstainResult) {
      var styleTag = "";
      if (detectedStyle) {
        var lbl = currentLang === "en" ? detectedStyle.labelEn : detectedStyle.labelZh;
        if (lbl) styleTag = " · " + lbl;
      }
      metaEl.textContent = selectedGroove.meter + " · " + engine.bpm + " BPM" + styleTag;
    }
    var meterBtn = document.getElementById("btn-meter");
    if (meterBtn && selectedGroove) {
      meterBtn.textContent = selectedGroove.meter;
      meterBtn.classList.toggle("is-active", selectedGroove.meter !== "4/4");
    }
    var flipBtn = document.getElementById("btn-flip-phase");
    if (flipBtn && selectedGroove) {
      flipBtn.textContent = selectedGroove.steps === 16 ? t("flipPhaseBtn") : t("flipPhaseTriple");
    }
    stageView.state.stepDurMs = Math.max(45, engine.getStepDurationSec() * 1000);
    stageView.updateHud();
    if (backingTrack) backingTrack.updateBpmSync();
    studioConsole.updateTrainerUI();
    scheduleSaveState();
  }

  function startPlaybackWithBacking(opts) {
    var cfg = opts || {};
    if (exporter) exporter.stopPreview();
    if (!isLiveFollowing) setAudioSessionType("playback");
    var hasBacking = Boolean(backingTrack && backingTrack.hasTrack());
    var rSync = (hasBacking && backingTrack.getResumeSync && selectedGroove)
      ? backingTrack.getResumeSync(engine.exactBpm || engine.bpm, selectedGroove.steps, selectedGroove.beatsPerBar)
      : null;
    var lead = typeof cfg.leadSec === "number" ? cfg.leadSec : 0.04;
    var allowCountIn = hasBacking ? false : Boolean(cfg.allowCountIn && engine.countInEnabled);
    var startStep = (typeof cfg.startStep === "number") ? cfg.startStep : (rSync ? rSync.startStep : 0);
    return engine.start(lead, { allowCountIn: allowCountIn, startStep: startStep }).then(function () {
      bindAudioContextResilience();
      if (hasBacking && engine.isPlaying && engine.ctx) {
        var trackWhen = engine.nextNoteTime > engine.ctx.currentTime ? engine.nextNoteTime : (engine.ctx.currentTime + lead);
        backingTrack.startAt(trackWhen, rSync ? rSync.rawPosSec : undefined);
      }
      if (engine.isPlaying) setPlayUI(true);
    });
  }

  function setPlayUI(playing) {
    var btn = document.getElementById("btn-play");
    var lbl = document.getElementById("play-label");
    var miniBtn = document.getElementById("btn-mini-play");
    var outroPad = document.getElementById("pad-outro");
    var syncQuickBtn = document.getElementById("btn-sync-one-quick");
    document.body.classList.toggle("is-playing", Boolean(playing));
    if (btn) btn.setAttribute("aria-pressed", playing ? "true" : "false");
    if (miniBtn) miniBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    if (lbl) lbl.textContent = playing ? t("stopBtn") : t("playBtn");
    if (outroPad) outroPad.disabled = !playing;
    if (syncQuickBtn) syncQuickBtn.hidden = !playing;
    if (!playing) stageView.resetPlaybackVisuals();
    stageView.updateHud();
    stageView.ensureLoop();
    syncWakeLock();
  }

  function setKitUI(kit, previewTap) {
    engine.setKit(kit);
    document.body.setAttribute("data-theme-kit", engine.kit);
    var btns = document.querySelectorAll("button[data-kit]");
    var activeBtn = null;
    for (var i = 0; i < btns.length; i += 1) {
      var active = btns[i].getAttribute("data-kit") === engine.kit;
      btns[i].classList.toggle("is-active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
      if (active) activeBtn = btns[i];
    }
    if (activeBtn && activeBtn.parentElement && activeBtn.parentElement.scrollWidth > activeBtn.parentElement.clientWidth + 4) {
      try { activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); } catch (_) {}
    }
    applyVisualTheme();
    stageView.updateHud();
    stageView.ensureLoop();
    if (previewTap && !engine.isPlaying) {
      engine.previewVoice("snare").catch(function () {});
      stageView.spawnRipple(0.5, 0.64, 0.8, I18N.getKitRgb(engine.kit));
    }
    scheduleSaveState();
  }

  function setSectionUI(section, isUserAction) {
    if (isUserAction !== false && !isRestoringState && liveSync) liveSync.markManualSectionHold();
    engine.setSection(section);
    var pads = document.querySelectorAll("[data-section]");
    for (var i = 0; i < pads.length; i += 1) {
      var active = pads[i].getAttribute("data-section") === section;
      pads[i].classList.toggle("is-active", active);
      pads[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
    stageView.updateHud();
    stageView.ensureLoop();
    scheduleSaveState();
  }

  function setTopperUI(enabled, announce) {
    engine.setTopperMode(enabled);
    var btn = document.getElementById("btn-topper");
    if (btn) {
      btn.classList.toggle("is-active", engine.topperMode);
      btn.setAttribute("aria-pressed", engine.topperMode ? "true" : "false");
    }
    stageView.updateHud();
    updateTopperHint();
    stageView.ensureLoop();
    if (isLiveFollowing && liveSync && engine.ctx) {
      var wfAec = typeof liveSync.isWaveformAecActive === "function" && liveSync.isWaveformAecActive();
      if (!wfAec) liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
    }
    if (announce) setStatus(t(engine.topperMode ? "statusTopperOn" : "statusTopperOff"));
    scheduleSaveState();
  }

  function setAutoFillUI(enabled, announce) {
    engine.setAutoFill(enabled);
    var btn = document.getElementById("btn-autofill");
    if (btn) {
      btn.classList.toggle("is-active", engine.autoFillEnabled);
      btn.setAttribute("aria-pressed", engine.autoFillEnabled ? "true" : "false");
    }
    stageView.updateHud();
    if (announce) setStatus(t(engine.autoFillEnabled ? "statusAutoFillOn" : "statusAutoFillOff"));
    scheduleSaveState();
  }

  function buildDnaStrip(groove) {
    var wrap = document.createElement("div");
    wrap.className = "dna-strip";
    wrap.setAttribute("aria-hidden", "true");
    var sig = (groove && groove.signature && groove.signature.length) ? groove.signature : [1, 0, 0.4, 0, 0.8, 0, 0.4, 0];
    for (var i = 0; i < sig.length; i += 1) {
      var bar = document.createElement("span");
      var v = Math.max(0.15, Math.min(1, sig[i] || 0));
      bar.className = "dna-bar" + (v >= 0.72 ? " is-accent" : "");
      bar.style.height = Math.round(v * 100) + "%";
      wrap.appendChild(bar);
    }
    return wrap;
  }

  function selectGroove(groove, autoSwitchKit) {
    selectedGroove = groove;
    engine.setGroove(groove);
    if (autoSwitchKit && groove.defaultKit) setKitUI(groove.defaultKit, false);
    applyVisualTheme();
    stageView.renderBeatStrip();
    updateBpmDisplay();
    stageView.updateHud();
    renderMatchCards();
    renderCrateGrid();
    if (!isRestoringState) {
      engine.setSwing(null);
      studioConsole.syncUI();
    }
    stageView.ensureLoop();
    scheduleSaveState();
  }

  function renderMatchCards() {
    var list = document.getElementById("match-list");
    if (!list) return;
    while (list.firstChild) list.removeChild(list.firstChild);
    for (var i = 0; i < currentMatches.length; i += 1) {
      (function (item, idx) {
        var g = item.groove;
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "match-card" + (selectedGroove && selectedGroove.id === g.id ? " is-selected" : "");
        btn.setAttribute("role", "radio");
        btn.setAttribute("aria-checked", selectedGroove && selectedGroove.id === g.id ? "true" : "false");

        var rank = document.createElement("div");
        rank.className = "match-rank";
        var rankLeft = document.createElement("span");
        rankLeft.textContent = idx === 0 ? t("rankBest") : t("rankAlt", { n: idx + 1 });

        var badges = document.createElement("span");
        badges.className = "match-badges";
        var kitPill = document.createElement("span");
        kitPill.className = "match-kit-pill";
        kitPill.textContent = I18N.getKitLabel(g.defaultKit, currentLang);
        var meterSpan = document.createElement("span");
        meterSpan.textContent = g.meter;
        badges.appendChild(kitPill);
        badges.appendChild(meterSpan);
        rank.appendChild(rankLeft);
        rank.appendChild(badges);

        var name = document.createElement("div");
        name.className = "match-name";
        name.textContent = (g.name && g.name[currentLang]) || g.id;
        var tag = document.createElement("div");
        tag.className = "match-tag";
        tag.textContent = (g.tag && g.tag[currentLang]) || "";

        btn.appendChild(rank);
        btn.appendChild(name);
        btn.appendChild(tag);
        btn.appendChild(buildDnaStrip(g));

        btn.addEventListener("click", function () {
          stopActiveListeningOrCal();
          selectGroove(g, true);
          if (!engine.isPlaying) {
            startPlaybackWithBacking({ leadSec: 0.04, allowCountIn: false });
          }
        });
        list.appendChild(btn);
      })(currentMatches[i], i);
    }
  }

  function renderCrateFilters() {
    var bar = document.getElementById("crate-filters");
    if (!bar) return;
    while (bar.firstChild) bar.removeChild(bar.firstChild);
    for (var i = 0; i < I18N.CRATE_TABS.length; i += 1) {
      (function (tab) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "crate-tab" + (activeCrateCat === tab.id ? " is-active" : "");
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", activeCrateCat === tab.id ? "true" : "false");
        b.textContent = currentLang === "en" ? tab.en : tab.zh;
        b.addEventListener("click", function () {
          activeCrateCat = tab.id;
          renderCrateFilters();
          renderCrateGrid();
        });
        bar.appendChild(b);
      })(I18N.CRATE_TABS[i]);
    }
  }

  function renderCrateGrid() {
    var grid = document.getElementById("crate-grid");
    if (!grid) return;
    while (grid.firstChild) grid.removeChild(grid.firstChild);

    for (var i = 0; i < grooves.length; i += 1) {
      (function (g) {
        var cat = I18N.GROOVE_CATEGORY[g.id] || "acoustic";
        if (activeCrateCat !== "all" && cat !== activeCrateCat) return;
        var card = document.createElement("button");
        card.type = "button";
        card.className = "crate-item" + (selectedGroove && selectedGroove.id === g.id ? " is-selected" : "");
        card.setAttribute("data-groove-id", g.id);

        var top = document.createElement("div");
        top.className = "crate-item-top";
        var left = document.createElement("span");
        left.textContent = I18N.getKitLabel(g.defaultKit, currentLang);
        var right = document.createElement("span");
        right.textContent = g.meter + " · " + g.bpmRange[0] + "–" + g.bpmRange[1];
        top.appendChild(left);
        top.appendChild(right);

        var nm = document.createElement("div");
        nm.className = "crate-item-name";
        nm.textContent = (g.name && g.name[currentLang]) || g.id;
        var tg = document.createElement("div");
        tg.className = "crate-item-tag";
        tg.textContent = (g.tag && g.tag[currentLang]) || "";

        card.appendChild(top);
        card.appendChild(nm);
        card.appendChild(tg);
        card.appendChild(buildDnaStrip(g));

        card.addEventListener("click", function () {
          refineGen += 1;
          hideAbstainCard();
          stopActiveListeningOrCal();
          if (!currentMatches.some(function (m) { return m.groove.id === g.id; })) {
            currentMatches = [{ groove: g, score: 1 }, currentMatches[0] || { groove: grooves[0], score: 0.9 }, currentMatches[1] || { groove: grooves[1], score: 0.85 }];
          }
          selectGroove(g, true);
          if (!engine.isPlaying) {
            startPlaybackWithBacking({ leadSec: 0.03, allowCountIn: false });
          }
        });
        grid.appendChild(card);
      })(grooves[i]);
    }
  }

  /* ---- Stage-1 Lock-In & Stage-2 Beat This! Refinement ---- */
  function analyzeWithBestEngineAsync(samples, sr, maxSec, mode) {
    var horizonSec = maxSec || 9.0;
    if (window.PocketBeatThis && window.PocketBeatThis.isReady() && samples && samples.length > sr * 0.8) {
      var maxSamples = Math.floor(sr * horizonSec);
      var slice = samples.length > maxSamples ? samples.subarray(samples.length - maxSamples) : samples;
      return window.PocketBeatThis.infer(slice, sr, { mode: mode || "fast" }).then(function (btOut) {
        if (btOut && btOut.activations && btOut.activations.length > 30) {
          return window.PocketAnalyzer.analyzeAudioBuffer(samples, sr, grooves, {
            useNeural: true,
            neuralRes: btOut,
            maxNeuroSec: horizonSec
          });
        }
        return window.PocketAnalyzer.analyzeAudioBuffer(samples, sr, grooves, { useNeural: true });
      }).catch(function () {
        return window.PocketAnalyzer.analyzeAudioBuffer(samples, sr, grooves, { useNeural: true });
      });
    }
    return Promise.resolve(window.PocketAnalyzer.analyzeAudioBuffer(samples, sr, grooves, { useNeural: true }));
  }

  function scheduleLiveTrinityRefinement(tailBuf, sr, myGen, tailCapturedPerfMs) {
    if (!tailBuf || tailBuf.length < sr * 2.5) return;
    if (!window.PocketBeatThis || !window.PocketBeatThis.isEnsembleReady || !window.PocketBeatThis.isEnsembleReady()) return;
    window.setTimeout(function () {
      if (myGen !== refineGen || isListening || !engine.isPlaying) return;
      analyzeWithBestEngineAsync(tailBuf, sr, 28.0, "full").then(function (resFull) {
        if (myGen !== refineGen || isListening || !engine.isPlaying) return;
        if (!resFull || !resFull.analysis || resFull.analysis.lowSignal) return;
        var aF = resFull.analysis;
        if (aF.engine !== "beat-this-trinity-viterbi" && aF.engine !== "beat-this-rubato-viterbi") return;
        if (aF.reliabilityTier === "low") {
          cleanupMic();
          engine.stop();
          setPlayUI(false);
          showAbstainCard(resFull);
          return;
        }
        if (isLiveFollowing && liveSync && liveSync.totalNudges > 0) return;

        var prevBpm = engine.bpm;
        var prevExact = engine.exactBpm || engine.bpm;
        engine.setBpm(aF.rawBpm || aF.bpm, { foldOctave: true });
        var bpmChanged = Math.abs(engine.bpm - prevBpm) >= 1;
        var subBpmChanged = Math.abs((engine.exactBpm || engine.bpm) - prevExact) >= 0.15;
        var meterChanged = selectedGroove && aF.meter !== selectedGroove.meter;

        if (tailCapturedPerfMs > 0 && engine.ctx && engine.groove && typeof aF.nextDownbeatDelaySec === "number") {
          var bpbF = (selectedGroove && selectedGroove.beatsPerBar) ? selectedGroove.beatsPerBar : (aF.meter === "6/8" ? 2 : (aF.meter === "3/4" ? 3 : 4));
          var beatSecF = 60.0 / Math.max(50, engine.exactBpm || engine.bpm);
          var barSecF = beatSecF * bpbF;
          var elapsedF = Math.max(0, (performance.now() - tailCapturedPerfMs) / 1000) + calibrator.estimateIoLatencySec();
          var targetNextDown = barSecF > 0 ? (((aF.nextDownbeatDelaySec - elapsedF) % barSecF) + barSecF) % barSecF : 0;
          var stepSecF = beatSecF / (engine.groove.steps / bpbF);
          var stepsLeftF = (engine.groove.steps - engine.currentStep) % engine.groove.steps;
          var engineNextDown = Math.max(0, engine.nextNoteTime - engine.ctx.currentTime) + stepsLeftF * stepSecF;
          var phaseErr = ((targetNextDown - engineNextDown + barSecF * 1.5) % barSecF) - barSecF * 0.5;
          if (Math.abs(phaseErr) >= 0.012 && Math.abs(phaseErr) <= 0.14) {
            engine.nudgePhase(phaseErr);
            if (isLiveFollowing && liveSync) liveSync.notifyExternalReset(engine.ctx.currentTime);
          }
        }

        if (bpmChanged || meterChanged || subBpmChanged) {
          if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
          detectedStyle = aF.style || detectedStyle;
          currentMatches = resFull.matches;
          if (meterChanged) selectGroove(currentMatches[0].groove, false);
          else { updateBpmDisplay(); renderMatchCards(); updateTopperHint(); }
          if (bpmChanged || meterChanged) {
            setStatus(t("statusLiveRefined", {
              bpm: engine.bpm,
              meter: aF.meter,
              rel: typeof aF.reliability === "number" ? aF.reliability : 85
            }));
          }
        }
      });
    }, 80);
  }

  function applyLockedResult(stateObj, computeLagSec, tailCapturedPerfMs) {
    var myGen = ++refineGen;
    var ioLatSec = calibrator.estimateIoLatencySec();
    var canKeepMicForSync = Boolean(liveSyncEnabled && liveSync && micStream && micProcessor);
    if (!stateObj || !stateObj.result || stateObj.result.analysis.lowSignal) {
      cleanupMic();
      hideAbstainCard();
      setStatus(t("statusLowSignal"));
      return 0;
    }

    var result = stateObj.result;
    var a = result.analysis;
    var rel = typeof a.reliability === "number" ? a.reliability : 80;
    var tier = a.reliabilityTier || "high";
    if (tier === "low") {
      cleanupMic();
      showAbstainCard(result);
      return 0;
    }

    if (canKeepMicForSync) transitionMicToLiveFollow(ioLatSec);
    else cleanupMic();

    hideAbstainCard();
    detectedStyle = a.style || null;
    currentMatches = result.matches;
    engine.setBpm(a.rawBpm || a.bpm, { foldOctave: true });
    selectGroove(currentMatches[0].groove, true);
    updateTopperHint();
    setStatus(t(tier === "medium" ? "statusMatchedMedium" : "statusMatched", {
      bpm: engine.bpm,
      meter: a.meter,
      rel: rel,
      sec: stateObj.activeSec.toFixed(1)
    }));

    var rawNextDown = typeof a.nextDownbeatDelaySec === "number" ? a.nextDownbeatDelaySec : 0;
    var effBpm = Math.max(50, engine.exactBpm || engine.bpm);
    var beatSec = 60.0 / effBpm;
    var gSteps = (selectedGroove && selectedGroove.steps) ? selectedGroove.steps : 16;
    var bpb = (selectedGroove && selectedGroove.beatsPerBar) ? selectedGroove.beatsPerBar : (a.meter === "6/8" ? 2 : (a.meter === "3/4" ? 3 : 4));
    var barSec = beatSec * bpb;
    var exactLagSec = (tailCapturedPerfMs && tailCapturedPerfMs > 0)
      ? Math.max(0, (performance.now() - tailCapturedPerfMs) / 1000)
      : Math.max(0, computeLagSec || 0);
    var nextDown = barSec > 0 ? (((rawNextDown - exactLagSec - ioLatSec) % barSec) + barSec) % barSec : 0;
    var beatsUntilOne = Math.floor(nextDown / beatSec);
    var delayToNextBeat = nextDown - beatsUntilOne * beatSec;
    if (delayToNextBeat < 0.055) {
      delayToNextBeat += beatSec;
      beatsUntilOne = (beatsUntilOne - 1 + bpb) % bpb;
    }
    var startBeatIdx = (bpb - (beatsUntilOne % bpb)) % bpb;
    var startStep = Math.round(startBeatIdx * (gSteps / bpb)) % gSteps;

    engine.start(delayToNextBeat, { startStep: startStep, allowCountIn: false }).then(function () {
      setPlayUI(true);
      stageView.updateSyncPill(null);
    });
    return myGen;
  }

  function refineAndApplyLocked(stateObj, sessionRef, initialLagSec, isManualForce, tailCapturedPerfMs, myMicGen) {
    var capMs = tailCapturedPerfMs || lastChunkPerfMs || performance.now();
    if (!stateObj || !stateObj.result || stateObj.result.analysis.lowSignal) {
      applyLockedResult(stateObj, initialLagSec, capMs);
      return;
    }
    var tailBuf = (sessionRef && sessionRef.getCleanAudioTail) ? sessionRef.getCleanAudioTail(28.0) : null;
    if (tailBuf && tailBuf.length > captureSampleRate * 1.2 && window.PocketBeatThis && window.PocketBeatThis.isReady()) {
      isRefining = true;
      var tRef = performance.now();
      var liveMode = (tailBuf.length > captureSampleRate * 7.5 && window.PocketBeatThis.isEnsembleReady && window.PocketBeatThis.isEnsembleReady())
        ? "full"
        : "fast";
      var cleanTailCopy = liveMode === "fast" ? new Float32Array(tailBuf) : null;
      var cleanTailSr = captureSampleRate;
      analyzeWithBestEngineAsync(tailBuf, captureSampleRate, 28.0, liveMode).then(function (btRes) {
        if (myMicGen !== micSessionGen) return; /* Canceled while Beat This! was inferring */
        var totalLagSec = (initialLagSec || 0) + (performance.now() - tRef) / 1000;
        if (!isManualForce && btRes && btRes.analysis && btRes.analysis.isLikelySpeech && speechRetryCount < 2) {
          speechRetryCount += 1;
          isRefining = false;
          if (sessionRef && sessionRef.continueListening) sessionRef.continueListening(4.0, true);
          if (isListening) {
            var waitMsg = t("statusWaiting");
            setStatus(waitMsg);
            stageView.updateLockMeter(true, waitMsg, "-- BPM · 0%", 0);
          }
          return;
        }
        if (btRes && btRes.analysis && !btRes.analysis.lowSignal) {
          var a = btRes.analysis;
          var isBT = a.engine === "beat-this-trinity-viterbi" || a.engine === "beat-this-rubato-viterbi";
          var nBeats = (a.beatsSec && a.beatsSec.length) ? a.beatsSec.length : 1;
          var nBars = (a.downbeatsSec && a.downbeatsSec.length) ? a.downbeatsSec.length : 0;
          var spb = (isBT && a.speechMetrics && typeof a.speechMetrics.btScore === "number")
            ? (a.speechMetrics.btScore / nBeats)
            : -1.0;
          if (!isManualForce && (stateObj.activeSec || 0) < 9.5 && (!isBT || spb < 1.15 || nBars < 2)) {
            isRefining = false;
            if (sessionRef && sessionRef.continueListening) sessionRef.continueListening(5.0, !usingAudioWorklet);
            if (isListening) {
              var bpmEl = document.getElementById("bpm-num");
              if (bpmEl) bpmEl.textContent = String(a.bpm);
              var pctCal = Math.min(92, Math.max(55, Math.round(50 + Math.max(0, spb) * 15)));
              var calMsg = t("statusConverging", { bpm: a.bpm, meter: a.meter, pct: pctCal });
              setStatus(calMsg);
              stageView.updateLockMeter(true, calMsg, "~" + a.bpm + " BPM (" + a.meter + ") · " + pctCal + "%", pctCal);
            }
            return;
          }
          if (isBT) stateObj.result = btRes;
        }
        isRefining = false;
        var myGen = applyLockedResult(stateObj, totalLagSec, capMs);
        if (cleanTailCopy && myGen) scheduleLiveTrinityRefinement(cleanTailCopy, cleanTailSr, myGen, capMs);
      }).catch(function () {
        if (myMicGen !== micSessionGen) return;
        isRefining = false;
        applyLockedResult(stateObj, initialLagSec, capMs);
      });
      return;
    }
    applyLockedResult(stateObj, initialLagSec, capMs);
  }

  /* ---- Live Microphone Capture & Full-Duplex LiveSync ---- */
  function finishListeningAndMatch() {
    if (isRefining) return;
    var session = streamSession;
    if (!session) { cleanupMic(); return; }
    var t0 = performance.now();
    var capMs = lastChunkPerfMs || t0;
    var finalState = session.forceFinalize();
    refineAndApplyLocked(finalState, session, (performance.now() - t0) / 1000, true, capMs, micSessionGen);
  }

  function startListening(opts) {
    var wantTabAudio = Boolean(opts && opts.tabAudio);
    if (isStartingMic) return;
    if (isListening) {
      finishListeningAndMatch();
      return;
    }
    calibrator.cancelTapCalibration(false);
    calibrator.cancelPingCalibration();
    studioConsole.pauseTrainer();
    if (backingTrack) backingTrack.stop(false);
    if (exporter) exporter.stopPreview();
    if (typeof ensureExtraSeedsLoaded === "function") ensureExtraSeedsLoaded();
    if (isLiveFollowing) cleanupMic();
    speechRetryCount = 0;
    hideAbstainCard();
    if (wantTabAudio) {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== "function") {
        setStatus(t("statusTabAudioError"));
        return;
      }
    } else if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus(t("statusMicError"));
      return;
    }
    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }

    var myMicGen = ++micSessionGen;
    isStartingMic = true;
    isTabAudioSession = wantTabAudio;
    setAudioSessionType(wantTabAudio ? "playback" : "play-and-record");

    var streamPromise = wantTabAudio
      ? navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        }).then(function (stream) {
          var aTracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
          if (!aTracks.length) {
            var allT = stream.getTracks();
            for (var ti = 0; ti < allT.length; ti += 1) allT[ti].stop();
            throw new Error("no-tab-audio");
          }
          return stream;
        })
      : navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        }).catch(function (err) {
          if (err && (err.name === "NotAllowedError" || err.name === "SecurityError" || err.name === "NotFoundError")) throw err;
          return navigator.mediaDevices.getUserMedia({ audio: true });
        });

    var ctxWorkletPromise = engine.ensureContext().then(function () {
      bindAudioContextResilience();
      return ensureWorkletLoaded();
    });

    Promise.all([ctxWorkletPromise, streamPromise]).then(function (pair) {
      var useWorklet = pair[0];
      var stream = pair[1];
      if (myMicGen !== micSessionGen) {
        /* User canceled or started another action while mic permission was pending: never leak stream! */
        var staleTracks = stream.getTracks();
        for (var st = 0; st < staleTracks.length; st += 1) staleTracks[st].stop();
        return;
      }

      /* P0-2 iOS Safari fix: native mic permission modal suspends AudioContext; resume explicitly! */
      var resumeP = (engine.ctx && engine.ctx.state !== "running")
        ? engine.ctx.resume().catch(function () {})
        : Promise.resolve();
      return resumeP.then(function () {
        if (myMicGen !== micSessionGen) {
          var stale2 = stream.getTracks();
          for (var st2 = 0; st2 < stale2.length; st2 += 1) stale2[st2].stop();
          return;
        }

        usingAudioWorklet = Boolean(useWorklet);
        micStream = stream;
        captureSampleRate = engine.ctx.sampleRate || 44100;
        lastChunkPerfMs = performance.now();
        streamSession = window.PocketAnalyzer.createStreamSession(captureSampleRate, grooves);

        var audioTracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
        if (audioTracks.length && audioTracks[0]) {
          audioTracks[0].onended = function () {
            if (micStream !== stream) return;
            var wasPlaying = Boolean(isLiveFollowing && engine.isPlaying);
            cleanupMic();
            setStatus(t(wasPlaying ? "statusMicEndedPlaying" : "statusMicEndedListening"));
          };
        }

        micPreampGain = wantTabAudio ? 1.2 : AUDIO_CFG.preampInit;
        micSmoothPeak = 0;
        liveClipStreak = 0;
        lastAgcPerfMs = performance.now();

        function handleMicChunk(chunk, refChunk, hwEndTimeSec) {
          if (myMicGen !== micSessionGen) return false;
          var step = Math.max(1, Math.floor(chunk.length / liveWaveData.length));
          var chunkPeak = 0;
          for (var c = 0; c < chunk.length; c += 1) {
            var av = chunk[c] < 0 ? -chunk[c] : chunk[c];
            if (av > chunkPeak) chunkPeak = av;
          }
          for (var i = 0; i < liveWaveData.length; i += 1) liveWaveData[i] = chunk[i * step] || 0;

          /* Sample-rate-invariant fast-attack / 1.4s slow-release peak envelope */
          var chunkDurSec = chunk.length / Math.max(8000, captureSampleRate || 44100);
          if (chunkPeak > micSmoothPeak) {
            micSmoothPeak = micSmoothPeak * 0.45 + chunkPeak * 0.55;
          } else {
            var relA = Math.exp(-chunkDurSec / AUDIO_CFG.peakReleaseSec);
            micSmoothPeak = micSmoothPeak * relA + chunkPeak * (1.0 - relA);
          }

          if (isLiveFollowing && liveSync && engine.isPlaying && engine.ctx) {
            var nowAudio = (typeof hwEndTimeSec === "number" && isFinite(hwEndTimeSec))
              ? hwEndTimeSec
              : engine.ctx.currentTime;
            if (chunkPeak > AUDIO_CFG.liveClipPeak && micPreampNode && micPreampGain > 1.05) {
              liveClipStreak += 1;
              if (liveClipStreak >= AUDIO_CFG.liveClipStreakNeed) {
                liveClipStreak = 0;
                var prevG = micPreampGain;
                micPreampGain = Math.max(1.0, micPreampGain * AUDIO_CFG.liveClipStepMult);
                var mult = micPreampGain / Math.max(0.1, prevG);
                try {
                  var tc = engine.ctx.currentTime;
                  micPreampNode.gain.cancelScheduledValues(tc);
                  micPreampNode.gain.setValueAtTime(micPreampNode.gain.value, tc);
                  micPreampNode.gain.linearRampToValueAtTime(micPreampGain, tc + 0.035);
                } catch (_) {}
                if (liveSync.scaleDynamicsBaseline) liveSync.scaleDynamicsBaseline(mult);
                liveSync.notifyExternalReset(nowAudio, { clearAecWeights: true });
              }
            } else {
              liveClipStreak = 0;
            }

            var transferred = liveSync.processChunk(chunk, refChunk, captureSampleRate, nowAudio, myMicGen);
            return transferred;
          }

          if (!isListening || !streamSession) return false;
          lastChunkPerfMs = performance.now();

          if (micPreampNode && engine.ctx && (lastChunkPerfMs - lastAgcPerfMs) >= AUDIO_CFG.preampTickMs) {
            lastAgcPerfMs = lastChunkPerfMs;
            var nextG = micPreampGain;
            if (micSmoothPeak > AUDIO_CFG.preampMinActive && micSmoothPeak < AUDIO_CFG.preampTargetPeak && micPreampGain < AUDIO_CFG.preampMax) {
              nextG = Math.min(AUDIO_CFG.preampMax, micPreampGain * 1.28);
            } else if (chunkPeak > AUDIO_CFG.preampDuckPeak && micPreampGain > 1.0) {
              nextG = Math.max(1.0, micPreampGain * 0.72);
            }
            if (Math.abs(nextG - micPreampGain) > 0.04) {
              micPreampGain = nextG;
              try { micPreampNode.gain.setTargetAtTime(micPreampGain, engine.ctx.currentTime, 0.035); } catch (_) {}
            }
            stageView.updateMicMeter(micSmoothPeak, micPreampGain);
          }

          if (isRefining) {
            streamSession.pushChunk(chunk, { bufferOnly: true });
            return false;
          }

          var t0 = performance.now();
          var capMs = lastChunkPerfMs;
          var upd = streamSession.pushChunk(chunk);
          var computeLagSec = (performance.now() - t0) / 1000;
          if (!upd) return false;

          if (upd.phase === "waiting") {
            var waitMsg = t("statusWaiting");
            setStatus(waitMsg);
            stageView.updateLockMeter(true, waitMsg, "-- BPM · 0%", 0);
          } else if (upd.shouldAutoLock) {
            refineAndApplyLocked(upd, streamSession, computeLagSec, false, capMs, myMicGen);
          } else if (upd.phase === "converging" && upd.liveBpm) {
            var liveBpmEl = document.getElementById("bpm-num");
            if (liveBpmEl) liveBpmEl.textContent = String(upd.liveBpm);
            var convMsg = t("statusConverging", { bpm: upd.liveBpm, meter: upd.liveMeter || "4/4", pct: upd.stabilityPct });
            setStatus(convMsg);
            stageView.updateLockMeter(true, convMsg, upd.liveBpm + " BPM (" + (upd.liveMeter || "4/4") + ") · " + upd.stabilityPct + "%", upd.stabilityPct);
          } else {
            var trackMsg = t("statusTracking", { sec: upd.activeSec.toFixed(1) });
            setStatus(trackMsg);
            stageView.updateLockMeter(true, trackMsg, (upd.liveBpm ? ("~" + upd.liveBpm + " BPM") : "-- BPM") + " · " + upd.stabilityPct + "%", upd.stabilityPct);
          }
          return false;
        }

        micSource = engine.ctx.createMediaStreamSource(stream);
        micPreampNode = engine.ctx.createGain();
        micPreampNode.gain.value = micPreampGain;
        micSilentGain = engine.ctx.createGain();
        micSilentGain.gain.value = 0;

        if (useWorklet) {
          micProcessor = new AudioWorkletNode(engine.ctx, "nodrummer-mic-capture", {
            numberOfInputs: 2,
            numberOfOutputs: 1,
            channelCount: 1,
            channelCountMode: "explicit",
            channelInterpretation: "speakers"
          });
          micProcessor.port.onmessage = function (ev) {
            var d = ev && ev.data;
            if (!d) return;
            if (d.pcm) {
              var transferred = handleMicChunk(d.pcm, d.ref || null, d.endTime);
              if (!transferred) {
                var back = [d.pcm.buffer];
                if (d.ref && d.ref.buffer) back.push(d.ref.buffer);
                recycleWorkletBuffers(back);
              }
            } else {
              handleMicChunk(d, null, null);
              if (d.buffer) recycleWorkletBuffers([d.buffer]);
            }
          };
        } else {
          micProcessor = engine.ctx.createScriptProcessor(4096, 1, 1);
          micProcessor.onaudioprocess = function (ev) {
            handleMicChunk(new Float32Array(ev.inputBuffer.getChannelData(0)), null, null);
          };
        }

        micSource.connect(micPreampNode);
        micPreampNode.connect(micProcessor, 0, 0);
        if (exporter && exporter.isRecording()) exporter.attachExtraNode(micSource, true);
        if (useWorklet && engine.master && !wantTabAudio) {
          try {
            engine.master.connect(micProcessor, 0, 1);
            micRefConnected = true;
          } catch (_) {
            micRefConnected = false;
          }
        }
        micProcessor.connect(micSilentGain);
        micSilentGain.connect(engine.ctx.destination);

        isStartingMic = false;
        isListening = true;
        document.body.classList.add("is-listening");
        var btn = document.getElementById("btn-listen");
        var lbl = document.getElementById("listen-label");
        if (btn) btn.classList.add("is-recording");
        if (lbl) lbl.textContent = t("listenStop");

        var initWait = t(wantTabAudio ? "statusTabAudioListening" : "statusWaiting");
        setStatus(initWait);
        stageView.updateLockMeter(true, initWait, "-- BPM · 0%", 0);
        stageView.updateMicMeter(0.02, micPreampGain);
        stageView.ensureLoop();
        syncWakeLock();
      });
    }).catch(function () {
      if (myMicGen !== micSessionGen) return;
      cleanupMic();
      setStatus(t(wantTabAudio ? "statusTabAudioError" : "statusMicError"));
    });
  }

  /* ---- Tap Tempo, Share & Language Switching ---- */
  function handleTap() {
    hideAbstainCard();
    stopActiveListeningOrCal();
    var now = performance.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2200) tapTimes = [];
    tapTimes.push(now);
    if (tapTimes.length > 8) tapTimes.shift();

    stageView.spawnRipple(0.5, 0.5, 0.78, I18N.getKitRgb(engine.kit));
    if (tapTimes.length < 4) {
      if (!engine.isPlaying) {
        engine.previewVoice("rim", 0.72).catch(function () {});
      }
      setStatus(t("statusTapHint", { count: tapTimes.length }));
      return;
    }

    var res = window.PocketAnalyzer.analyzeTapTimestamps(tapTimes, grooves);
    if (!res) return;
    refineGen += 1;
    if (isLiveFollowing && liveSync && engine.ctx) {
      liveSync.notifyExternalReset(engine.ctx.currentTime, { clearUserOffset: true });
    }
    currentMatches = res.matches;
    engine.setBpm(res.analysis.bpm, { foldOctave: true });
    selectGroove(currentMatches[0].groove, false);
    setStatus(t("statusTapDone", { bpm: engine.bpm }));
    if (!engine.isPlaying) {
      startPlaybackWithBacking({ leadSec: 0.03, allowCountIn: false });
    }
  }

  function shareCurrentJam() {
    var gName = (selectedGroove && selectedGroove.name && selectedGroove.name[currentLang]) || "Groove";
    var kName = I18N.getKitLabel(engine.kit, currentLang);
    var url = STORAGE.buildShareUrl ? STORAGE.buildShareUrl(captureJamSnapshot()) : "https://ohwhatif.com/nodrummer/";
    var body = currentLang === "en"
      ? ("Jamming with Pocket Drummer (NoDrummer — free browser drum machine, no login): " + engine.bpm + " BPM · " + gName + " (" + kName + (engine.topperMode ? " · Topper" : "") + ") 🥁")
      : ("我用《Pocket Drummer》配出這組鼓點（免登入網頁直接聽）：" + engine.bpm + " BPM · " + gName + "（" + kName + (engine.topperMode ? " · 加味模式" : "") + "）🥁");
    var fullText = body + " " + url;
    function copyFallback() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(fullText).then(function () { setStatus(t("statusShareCopied")); }).catch(function () { setStatus(fullText); });
      } else {
        setStatus(fullText);
      }
    }
    if (navigator.share) {
      navigator.share({ title: "Pocket Drummer", text: body, url: url }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        copyFallback();
      });
      return;
    }
    copyFallback();
  }

  function applyLang(lang) {
    currentLang = I18N.COPY[lang] ? lang : "zh-Hant";
    document.documentElement.lang = currentLang;
    if (I18N.COPY[currentLang].pageTitle) document.title = I18N.COPY[currentLang].pageTitle;

    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i += 1) {
      var k = nodes[i].getAttribute("data-i18n");
      if (k && I18N.COPY[currentLang][k]) nodes[i].textContent = I18N.COPY[currentLang][k];
    }
    var ariaNodes = document.querySelectorAll("[data-i18n-aria]");
    for (var ai = 0; ai < ariaNodes.length; ai += 1) {
      var ak = ariaNodes[ai].getAttribute("data-i18n-aria");
      if (ak && I18N.COPY[currentLang][ak]) ariaNodes[ai].setAttribute("aria-label", I18N.COPY[currentLang][ak]);
    }
    var titleNodes = document.querySelectorAll("[data-i18n-title]");
    for (var ti = 0; ti < titleNodes.length; ti += 1) {
      var tk = titleNodes[ti].getAttribute("data-i18n-title");
      if (tk && I18N.COPY[currentLang][tk]) titleNodes[ti].setAttribute("title", I18N.COPY[currentLang][tk]);
    }
    var btns = document.querySelectorAll("[data-lang]");
    for (var j = 0; j < btns.length; j += 1) {
      btns[j].setAttribute("aria-pressed", btns[j].getAttribute("data-lang") === currentLang ? "true" : "false");
    }
    var drawer = document.getElementById("all-grooves-drawer");
    var crateToggle = document.getElementById("btn-all-grooves");
    if (crateToggle && drawer) {
      var sp = crateToggle.querySelector("[data-i18n]");
      if (sp) sp.textContent = drawer.hidden ? t("allGroovesBtn") : t("allGroovesClose");
    }

    setPlayUI(engine.isPlaying);
    applyVisualTheme();
    stageView.updateHud();
    renderMatchCards();
    renderCrateFilters();
    renderCrateGrid();
    updateBpmDisplay();
    updateEngineStatusUI();
    calibrator.updateUI();
    if (backingTrack) backingTrack.updateUI();
    if (setlist) setlist.render();
    if (exporter) exporter.updateRecUI();
    var slIn = document.getElementById("setlist-name-input");
    if (slIn) slIn.placeholder = currentLang === "en" ? "Song name (blank = auto)…" : "輸入歌名（留空自動命名）…";
    if (pendingAbstainResult) showAbstainCard(pendingAbstainResult);
    scheduleSaveState();
  }

  /* ---- Local Audio File Import (Zero Upload) ---- */
  function handleAudioFileImport(f) {
    if (!f) return;
    var fileGen = ++refineGen;
    hideAbstainCard();
    calibrator.cancelTapCalibration(false);
    calibrator.cancelPingCalibration();
    studioConsole.pauseTrainer();
    if (backingTrack) backingTrack.stop(false);
    if (exporter) exporter.stopPreview();
    if (typeof ensureExtraSeedsLoaded === "function") ensureExtraSeedsLoaded();
    if (isListening || isLiveFollowing || isStartingMic) cleanupMic();
    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }
    setStatus(t("statusFileLoading", { name: f.name }));

    engine.ensureContext().then(function () {
      bindAudioContextResilience();
      return f.arrayBuffer();
    }).then(function (ab) {
      return engine.ctx.decodeAudioData(ab);
    }).then(function (audioBuf) {
      if (fileGen !== refineGen) return;
      var sr = audioBuf.sampleRate;
      var nCh = audioBuf.numberOfChannels;
      var total = audioBuf.length;
      var dur = total / sr;
      var startIdx = Math.floor((dur > 15 ? 3.0 : 0) * sr);
      var clipLen = Math.min(total - startIdx, Math.floor(9.0 * sr));
      var mono = new Float32Array(clipLen);
      for (var c = 0; c < nCh; c += 1) {
        var chData = audioBuf.getChannelData(c);
        for (var i = 0; i < clipLen; i += 1) mono[i] += chData[startIdx + i] / nCh;
      }
      var stepW = Math.max(1, Math.floor(clipLen / liveWaveData.length));
      for (var w = 0; w < liveWaveData.length; w += 1) liveWaveData[w] = mono[Math.min(clipLen - 1, w * stepW)];
      stageView.ensureLoop();

      var t0 = performance.now();
      return analyzeWithBestEngineAsync(mono, sr, 9.0).then(function (res) {
        if (fileGen !== refineGen) return;
        var elapsedMs = Math.round(performance.now() - t0);
        if (!res || res.analysis.lowSignal) {
          setStatus(t("statusLowSignal"));
          return;
        }
        var hasEnsemble = Boolean(window.PocketBeatThis && window.PocketBeatThis.isEnsembleReady && window.PocketBeatThis.isEnsembleReady());
        var canRefinePass2 = Boolean(window.PocketBeatThis && window.PocketBeatThis.isReady() && (dur > 13.0 || (hasEnsemble && dur >= 2.5)));
        var pass1Tier = res.analysis.reliabilityTier || "high";
        var pass1Rel = typeof res.analysis.reliability === "number" ? res.analysis.reliability : 80;
        var startedFromPass1 = false;

        if (pass1Tier === "low") {
          if (!canRefinePass2) { showAbstainCard(res); return; }
          setStatus(t("statusFileExtending", { name: f.name }));
        } else {
          startedFromPass1 = true;
          detectedStyle = res.analysis.style || null;
          currentMatches = res.matches;
          engine.setBpm(res.analysis.rawBpm || res.analysis.bpm, { foldOctave: true });
          selectGroove(currentMatches[0].groove, true);
          updateTopperHint();
          setStatus(t(pass1Tier === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
            name: f.name, bpm: engine.bpm, meter: res.analysis.meter, rel: pass1Rel, ms: elapsedMs
          }));
          var clipOffsetSec = startIdx / sr;
          var dbSec = (res.analysis && typeof res.analysis.downbeatSec === "number" && isFinite(res.analysis.downbeatSec))
            ? res.analysis.downbeatSec
            : 0;
          var anchorSec = Math.max(0, clipOffsetSec + dbSec);
          if (backingTrack) backingTrack.load(audioBuf, f.name, engine.exactBpm || engine.bpm, anchorSec, f);
          setAudioSessionType("playback");
          engine.start(0.05, { allowCountIn: false }).then(function () {
            bindAudioContextResilience();
            if (backingTrack && backingTrack.hasTrack() && engine.isPlaying && engine.ctx) {
              var whenT = engine.nextNoteTime > engine.ctx.currentTime ? engine.nextNoteTime : (engine.ctx.currentTime + 0.05);
              backingTrack.startAt(whenT, anchorSec);
            }
            if (engine.isPlaying) setPlayUI(true);
          });
        }

        if (canRefinePass2) {
          var fullLen = Math.min(total, Math.floor(28.0 * sr));
          var fullMono = new Float32Array(fullLen);
          for (var c2 = 0; c2 < nCh; c2 += 1) {
            var chData2 = audioBuf.getChannelData(c2);
            for (var i2 = 0; i2 < fullLen; i2 += 1) fullMono[i2] += chData2[i2] / nCh;
          }
          var pass2Tag = dur > 13.0 ? "28s Trinity" : "Trinity";
          setTimeout(function () {
            if (fileGen !== refineGen || isListening) return;
            analyzeWithBestEngineAsync(fullMono, sr, 28.0, "full").then(function (res28) {
              if (fileGen !== refineGen || isListening || !res28 || !res28.analysis || res28.analysis.lowSignal) return;
              var a28 = res28.analysis;
              var tier28 = a28.reliabilityTier || "high";
              var rel28 = typeof a28.reliability === "number" ? a28.reliability : 80;
              if (!startedFromPass1) {
                if (tier28 === "low") { showAbstainCard(res28); return; }
                detectedStyle = a28.style || detectedStyle;
                currentMatches = res28.matches;
                engine.setBpm(a28.rawBpm || a28.bpm, { foldOctave: true });
                selectGroove(currentMatches[0].groove, true);
                updateTopperHint();
                setStatus(t(tier28 === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
                  name: f.name + " · " + pass2Tag, bpm: engine.bpm, meter: a28.meter, rel: rel28, ms: Math.round(performance.now() - t0)
                }));
                var db28 = (typeof a28.downbeatSec === "number" && isFinite(a28.downbeatSec)) ? a28.downbeatSec : 0;
                if (backingTrack) backingTrack.load(audioBuf, f.name, engine.exactBpm || engine.bpm, db28, f);
                setAudioSessionType("playback");
                engine.start(0.05, { allowCountIn: false }).then(function () {
                  bindAudioContextResilience();
                  if (backingTrack && backingTrack.hasTrack() && engine.isPlaying && engine.ctx) {
                    var when28 = engine.nextNoteTime > engine.ctx.currentTime ? engine.nextNoteTime : (engine.ctx.currentTime + 0.05);
                    backingTrack.startAt(when28, db28);
                  }
                  if (engine.isPlaying) setPlayUI(true);
                });
                return;
              }
              if (tier28 === "low") {
                engine.stop();
                if (backingTrack) backingTrack.stop(false);
                setPlayUI(false);
                showAbstainCard(res28);
                return;
              }
              if (a28.engine !== "beat-this-trinity-viterbi" && a28.engine !== "beat-this-rubato-viterbi") return;
              var prevBpm28 = engine.bpm;
              detectedStyle = a28.style || detectedStyle;
              updateTopperHint();
              engine.setBpm(a28.rawBpm || a28.bpm, { foldOctave: true });
              if (backingTrack && backingTrack.hasTrack()) {
                if (typeof a28.downbeatSec === "number" && isFinite(a28.downbeatSec) && backingTrack.setAnchorSec) {
                  backingTrack.setAnchorSec(a28.downbeatSec);
                }
                backingTrack.setBaseBpm(engine.exactBpm || engine.bpm);
              }
              var bpmChanged = Math.abs(engine.bpm - prevBpm28) >= 1;
              var meterChanged = selectedGroove && a28.meter !== selectedGroove.meter;
              if (bpmChanged || meterChanged) {
                currentMatches = res28.matches;
                if (meterChanged) selectGroove(currentMatches[0].groove, false);
                else { updateBpmDisplay(); renderMatchCards(); }
                setStatus(t(tier28 === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
                  name: f.name + " · " + pass2Tag, bpm: engine.bpm, meter: a28.meter, rel: rel28, ms: Math.round(performance.now() - t0)
                }));
              }
            });
          }, 80);
        }
      });
    }).catch(function () {
      setStatus(t("statusFileError"));
    });
  }

  /* ---- DOM Wiring & Background Model Boot ---- */
  function init() {
    currentMatches = [
      { groove: grooves[0], score: 1 },
      { groove: grooves[1], score: 0.9 },
      { groove: grooves[2], score: 0.85 }
    ];

    engine.onStepCallback = stageView.highlightBeat;
    engine.onHitCallback = function (audioTimeSec, energy, meta) {
      if (isLiveFollowing && liveSync) liveSync.recordDrumEvent(audioTimeSec, energy, meta);
    };
    engine.onBarCallback = function () {
      studioConsole.onBar();
    };
    engine.onOutroDoneCallback = function () {
      if (backingTrack) backingTrack.fadeOutAndStop(0.045, true);
      if (isLiveFollowing) cleanupMic();
      setPlayUI(false);
      stageView.updateSyncPill(null);
      setStatus(t("statusOutroDone"));
    };

    /* P1-7 fix: wrap initial groove boot in isRestoringState so opening a Share URL never clobbers localStorage! */
    isRestoringState = true;
    selectGroove(grooves[0], true);
    var urlLang = "";
    try { urlLang = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase(); } catch (_) {}
    var sharedSnap = STORAGE.parseShareUrl ? STORAGE.parseShareUrl(window.location.search, grooves) : null;
    var savedSnap = (!sharedSnap && STORAGE.loadLastState) ? STORAGE.loadLastState(grooves) : null;
    var initLang = urlLang ? I18N.detectLang() : ((savedSnap && savedSnap.lang) ? savedSnap.lang : I18N.detectLang());
    applyLang(initLang);
    isRestoringState = false;
    if (sharedSnap) {
      applyJamSnapshot(sharedSnap);
      var sgName = (selectedGroove && selectedGroove.name && selectedGroove.name[currentLang]) || "";
      setStatus(t("statusShareLoaded", { bpm: engine.bpm, groove: sgName }));
    } else if (savedSnap) {
      applyJamSnapshot(savedSnap);
    } else {
      studioConsole.syncUI();
    }
    if (backingTrack) backingTrack.bindUI();
    if (setlist) setlist.bindUI();
    if (exporter) exporter.bindUI();
    studioConsole.bindUI();
    stageView.bindCanvasInteraction();
    stageView.ensureLoop();

    /* Register Offline-First Service Worker + warm Visit-1 offline assets once idle (P0-3 fix!) */
    if ("serviceWorker" in navigator && window.location && (window.location.protocol === "https:" || window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost")) {
      var skipSw = false;
      try { skipSw = window.location.search.indexOf("nosw=1") !== -1; } catch (_) {}
      if (!skipSw) {
        window.setTimeout(function () {
          navigator.serviceWorker.register("./sw.js").then(function () {
            return navigator.serviceWorker.ready;
          }).then(function (reg) {
            if (!reg || !reg.active) return;
            window.setTimeout(function () {
              try { reg.active.postMessage({ type: "warm-assets" }); } catch (_) {}
            }, 1800);
          }).catch(function () {});
        }, 400);
      }
    }

    window.addEventListener("resize", stageView.ensureLoop);
    document.addEventListener("visibilitychange", function () {
      syncWakeLock();
      if (document.visibilityState === "visible" && isAudioNeededNow() && engine.ctx) {
        if (engine.ctx.state === "suspended" || engine.ctx.state === "interrupted") {
          engine.ctx.resume().catch(function () {});
        }
      }
    });

    /* Reset sculpted step overrides */
    var resetEditsBtn = document.getElementById("btn-reset-edits");
    if (resetEditsBtn) {
      resetEditsBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        engine.clearStepOverrides();
        stageView.updateHud();
        stageView.ensureLoop();
        scheduleSaveState();
      });
    }

    /* Pointer-drag Tempo Encoder (#bpm-dial) */
    var bpmDial = document.getElementById("bpm-dial");
    if (bpmDial) {
      var dragStartX = 0, dragStartY = 0, dragStartBpm = 96, draggingBpm = false;
      bpmDial.addEventListener("pointerdown", function (ev) {
        draggingBpm = true;
        dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        dragStartBpm = engine.bpm;
        try { bpmDial.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      bpmDial.addEventListener("pointermove", function (ev) {
        if (!draggingBpm) return;
        var nextBpm = Math.round(dragStartBpm + ((ev.clientX - dragStartX) - (ev.clientY - dragStartY)) / 4);
        if (nextBpm !== engine.bpm) {
          refineGen += 1;
          engine.setBpm(nextBpm);
          if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
          updateBpmDisplay();
        }
      });
      var endDrag = function () { draggingBpm = false; };
      bpmDial.addEventListener("pointerup", endDrag);
      bpmDial.addEventListener("pointercancel", endDrag);
    }

    /* Silent background warm-load of INT8 BeatNet + 3-Seed Beat This! */
    if (window.PocketBeatNet && window.PocketBeatNet.loadFromUrl) {
      window.PocketBeatNet.loadFromUrl("./models/beatnet-m1-int8.bin");
    }
    if (window.PocketBeatThis && window.PocketBeatThis.onStatusChange) {
      window.PocketBeatThis.onStatusChange(updateEngineStatusUI);
    }
    function triggerExtraSeeds() {
      if (extraSeedsRequested || !window.PocketBeatThis || !window.PocketBeatThis.loadEnsembleUrls) return;
      extraSeedsRequested = true;
      var lowMem = (typeof navigator !== "undefined" && navigator.deviceMemory && navigator.deviceMemory <= 4);
      var extraSeeds = lowMem
        ? ["./models/beat-this-small1-int8.onnx"]
        : ["./models/beat-this-small1-int8.onnx", "./models/beat-this-small2-int8.onnx"];
      window.PocketBeatThis.loadEnsembleUrls(extraSeeds, {
        shouldPause: function () { return isListening || isStartingMic || isRefining; }
      });
    }
    ensureExtraSeedsLoaded = triggerExtraSeeds;

    if (window.PocketBeatThis && window.PocketBeatThis.loadFromUrl) {
      window.PocketBeatThis.loadFromUrl("./models/beat-this-small0-int8.onnx", {
        wasmPaths: "./vendor/",
        workerUrl: NEURAL_WORKER_URL,
        modelName: "beat-this-small0-int8"
      });
    }

    /* Topbar & Transport */
    var langBtns = document.querySelectorAll("[data-lang]");
    for (var i = 0; i < langBtns.length; i += 1) {
      langBtns[i].addEventListener("click", function (ev) { applyLang(ev.currentTarget.getAttribute("data-lang")); });
    }
    var shareBtn = document.getElementById("btn-share");
    if (shareBtn) shareBtn.addEventListener("click", shareCurrentJam);
    document.getElementById("btn-listen").addEventListener("click", function () { startListening(); });
    document.getElementById("btn-tap").addEventListener("click", handleTap);

    /* Native 1P More Action Sheet & Quick Theme Switcher */
    var moreBackdrop = document.getElementById("more-sheet-backdrop");
    var moreBtn = document.getElementById("btn-more");
    var moreCloseBtn = document.getElementById("btn-more-close");
    var quickKitsBtn = document.getElementById("btn-quick-kits");
    function setMoreSheetOpen(open) {
      if (!moreBackdrop) return;
      moreBackdrop.hidden = !open;
      document.body.classList.toggle("is-sheet-open", Boolean(open));
      if (moreBtn) moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
    if (moreBtn && moreBackdrop) {
      moreBtn.addEventListener("click", function () { setMoreSheetOpen(moreBackdrop.hidden); });
      moreBackdrop.addEventListener("click", function (ev) {
        if (ev.target === moreBackdrop) setMoreSheetOpen(false);
      });
    }
    if (quickKitsBtn && moreBackdrop) {
      quickKitsBtn.addEventListener("click", function () { setMoreSheetOpen(true); });
    }
    if (moreCloseBtn) {
      moreCloseBtn.addEventListener("click", function () { setMoreSheetOpen(false); });
    }
    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && moreBackdrop && !moreBackdrop.hidden) setMoreSheetOpen(false);
    });

    /* Stage Display Mode Toggle: Beginner-First Pulse ("feel") vs Pro Sequencer ("grid") */
    function setStageViewMode(mode) {
      var next = mode === "grid" ? "grid" : "feel";
      document.body.setAttribute("data-stage-view", next);
      try { window.localStorage.setItem("pd_stage_view_v1", next); } catch (_) {}
      var viewBtns = document.querySelectorAll("[data-stage-view-btn]");
      for (var vi = 0; vi < viewBtns.length; vi += 1) {
        var active = viewBtns[vi].getAttribute("data-stage-view-btn") === next;
        viewBtns[vi].classList.toggle("is-active", active);
        viewBtns[vi].setAttribute("aria-pressed", active ? "true" : "false");
      }
      stageView.ensureLoop();
    }
    var savedStageView = "feel";
    try {
      var sv = window.localStorage.getItem("pd_stage_view_v1");
      if (sv === "grid" || sv === "feel") savedStageView = sv;
    } catch (_) {}
    setStageViewMode(savedStageView);
    var stageViewBtns = document.querySelectorAll("[data-stage-view-btn]");
    for (var svbi = 0; svbi < stageViewBtns.length; svbi += 1) {
      stageViewBtns[svbi].addEventListener("click", function (ev) {
        setStageViewMode(ev.currentTarget.getAttribute("data-stage-view-btn"));
      });
    }

    var syncOneQuickBtn = document.getElementById("btn-sync-one-quick");
    if (syncOneQuickBtn) {
      syncOneQuickBtn.addEventListener("click", function () {
        var mainSync = document.getElementById("btn-sync-one");
        if (mainSync) mainSync.click();
      });
    }

    /* Auto-close sheet after picking file, tab audio, or share */
    var sheetCloseTriggers = document.querySelectorAll("[data-close-sheet]");
    for (var sct = 0; sct < sheetCloseTriggers.length; sct += 1) {
      sheetCloseTriggers[sct].addEventListener("click", function () { setMoreSheetOpen(false); });
    }

    /* Musical Visual Theme Swatches & 1-Tap Quick Cycle */
    var themeBtns = document.querySelectorAll("[data-theme-opt]");
    for (var thi = 0; thi < themeBtns.length; thi += 1) {
      themeBtns[thi].addEventListener("click", function (ev) {
        applyVisualTheme(ev.currentTarget.getAttribute("data-theme-opt"), true);
      });
    }
    var themeQuickBtn = document.getElementById("btn-theme-quick");
    if (themeQuickBtn) {
      themeQuickBtn.addEventListener("click", function () {
        var curIdx = THEME_ORDER.indexOf(visualThemeMode);
        var nextMode = THEME_ORDER[(curIdx + 1) % THEME_ORDER.length];
        applyVisualTheme(nextMode, true);
      });
    }
    applyVisualTheme();

    /* Background Music Mixing (iOS/Android Ambient AudioSession) */
    var bgMixBtn = document.getElementById("btn-bg-mix");
    if (bgMixBtn) {
      bgMixBtn.classList.toggle("is-active", bgMixEnabled);
      bgMixBtn.setAttribute("aria-pressed", bgMixEnabled ? "true" : "false");
      bgMixBtn.addEventListener("click", function () {
        bgMixEnabled = !bgMixEnabled;
        try { window.localStorage.setItem("pd_bg_mix_v1", bgMixEnabled ? "1" : "0"); } catch (_) {}
        bgMixBtn.classList.toggle("is-active", bgMixEnabled);
        bgMixBtn.setAttribute("aria-pressed", bgMixEnabled ? "true" : "false");
        if (!isListening && !isLiveFollowing) setAudioSessionType("playback");
        setStatus(t(bgMixEnabled ? "statusBgMixOn" : "statusBgMixOff"));
      });
    }

    /* Desktop Tab Audio Follow (Chrome / Edge getDisplayMedia) */
    var tabAudioBtn = document.getElementById("btn-tab-audio");
    var isTouchMobile = /Android|iPhone|iPad|iPod/i.test((navigator && navigator.userAgent) || "");
    var supportsTabAudio = Boolean(!isTouchMobile && navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
    if (tabAudioBtn) {
      tabAudioBtn.hidden = !supportsTabAudio;
      if (supportsTabAudio) {
        tabAudioBtn.addEventListener("click", function () {
          setMoreSheetOpen(false);
          startListening({ tabAudio: true });
        });
      }
    }

    /* Crate & Tune Drawers */
    var crateBtn = document.getElementById("btn-all-grooves");
    var crateDrawer = document.getElementById("all-grooves-drawer");
    if (crateBtn && crateDrawer) {
      crateBtn.addEventListener("click", function () {
        var opening = crateDrawer.hidden;
        crateDrawer.hidden = !opening;
        crateBtn.setAttribute("aria-expanded", opening ? "true" : "false");
        var lbl = crateBtn.querySelector("[data-i18n]");
        if (lbl) lbl.textContent = opening ? t("allGroovesClose") : t("allGroovesBtn");
        if (opening) { renderCrateFilters(); renderCrateGrid(); }
      });
    }
    var tuneBtn = document.getElementById("btn-tune-drawer");
    var tuneTray = document.getElementById("tune-tray");
    if (tuneBtn && tuneTray) {
      tuneBtn.addEventListener("click", function () {
        var opening = tuneTray.hidden;
        tuneTray.hidden = !opening;
        tuneBtn.setAttribute("aria-expanded", opening ? "true" : "false");
      });
    }

    /* 1P iOS / Android Tab Bar, Grooves Segmented Control & Desktop Inspector */
    function setAppTab(tab) {
      var next = (tab === "grooves" || tab === "studio") ? tab : "play";
      document.body.setAttribute("data-app-tab", next);
      var navBtns = document.querySelectorAll("[data-nav-tab]");
      for (var ni = 0; ni < navBtns.length; ni += 1) {
        var active = navBtns[ni].getAttribute("data-nav-tab") === next;
        navBtns[ni].classList.toggle("is-active", active);
        navBtns[ni].setAttribute("aria-selected", active ? "true" : "false");
      }
      if (next === "play") {
        window.requestAnimationFrame(function () { stageView.ensureLoop(); });
      } else if (next === "grooves") {
        renderCrateFilters();
        renderCrateGrid();
        if (setlist) setlist.render();
      } else if (next === "studio") {
        if (studioConsole) studioConsole.syncUI();
        if (calibrator) calibrator.updateUI();
      }
      if (window.innerWidth < 1024) {
        try { window.scrollTo({ top: 0, behavior: "instant" }); } catch (_) { window.scrollTo(0, 0); }
      }
    }

    function setGrooveSub(sub) {
      var next = (sub === "all" || sub === "setlist") ? sub : "recommended";
      document.body.setAttribute("data-groove-sub", next);
      var subBtns = document.querySelectorAll("[data-groove-sub-btn]");
      for (var si = 0; si < subBtns.length; si += 1) {
        var active = subBtns[si].getAttribute("data-groove-sub-btn") === next;
        subBtns[si].classList.toggle("is-active", active);
        subBtns[si].setAttribute("aria-selected", active ? "true" : "false");
      }
      if (next === "all") { renderCrateFilters(); renderCrateGrid(); }
      if (next === "setlist" && setlist) setlist.render();
    }

    function setInspectorTab(tab) {
      var next = (tab === "setlist" || tab === "studio") ? tab : "grooves";
      document.body.setAttribute("data-inspector-tab", next);
      var insBtns = document.querySelectorAll("[data-inspector-btn]");
      for (var ii = 0; ii < insBtns.length; ii += 1) {
        var active = insBtns[ii].getAttribute("data-inspector-btn") === next;
        insBtns[ii].classList.toggle("is-active", active);
        insBtns[ii].setAttribute("aria-selected", active ? "true" : "false");
      }
      if (next === "grooves") { renderCrateFilters(); renderCrateGrid(); }
      if (next === "setlist" && setlist) setlist.render();
      if (next === "studio") {
        if (studioConsole) studioConsole.syncUI();
        if (calibrator) calibrator.updateUI();
      }
    }

    var navTabBtns = document.querySelectorAll("[data-nav-tab]");
    for (var nbi = 0; nbi < navTabBtns.length; nbi += 1) {
      navTabBtns[nbi].addEventListener("click", function (ev) {
        setAppTab(ev.currentTarget.getAttribute("data-nav-tab"));
      });
    }
    var grooveSubBtns = document.querySelectorAll("[data-groove-sub-btn]");
    for (var gbi = 0; gbi < grooveSubBtns.length; gbi += 1) {
      grooveSubBtns[gbi].addEventListener("click", function (ev) {
        setGrooveSub(ev.currentTarget.getAttribute("data-groove-sub-btn"));
      });
    }
    var inspectorBtns = document.querySelectorAll("[data-inspector-btn]");
    for (var ibi = 0; ibi < inspectorBtns.length; ibi += 1) {
      inspectorBtns[ibi].addEventListener("click", function (ev) {
        setInspectorTab(ev.currentTarget.getAttribute("data-inspector-btn"));
      });
    }
    var stageGrooveBtn = document.getElementById("stage-groove-btn");
    if (stageGrooveBtn) {
      stageGrooveBtn.addEventListener("click", function () {
        if (window.innerWidth < 1024) setAppTab("grooves");
        else setInspectorTab("grooves");
      });
    }
    var miniPlayerInfo = document.getElementById("mini-player-info");
    if (miniPlayerInfo) {
      miniPlayerInfo.addEventListener("click", function () { setAppTab("play"); });
    }
    var miniPlayBtn = document.getElementById("btn-mini-play");
    if (miniPlayBtn) {
      miniPlayBtn.addEventListener("click", function () {
        var playBtn = document.getElementById("btn-play");
        if (playBtn) playBtn.click();
      });
    }
    renderCrateFilters();
    renderCrateGrid();
    if (studioConsole) studioConsole.syncUI();
    if (setlist) setlist.render();

    /* Topper Hint & Abstain Card */
    var topperHint = document.getElementById("topper-hint");
    if (topperHint) topperHint.addEventListener("click", function () { setTopperUI(true, true); });
    var btnAbstainTap = document.getElementById("btn-abstain-tap");
    if (btnAbstainTap) {
      btnAbstainTap.addEventListener("click", function () {
        hideAbstainCard();
        tapTimes = [];
        setStatus(t("statusTapReady"));
        var tapBtn = document.getElementById("btn-tap");
        if (tapBtn) tapBtn.focus();
      });
    }
    var btnAbstainTry = document.getElementById("btn-abstain-try");
    if (btnAbstainTry) {
      btnAbstainTry.addEventListener("click", function () {
        var res = pendingAbstainResult;
        hideAbstainCard();
        if (!res || !res.analysis) return;
        stopActiveListeningOrCal();
        refineGen += 1;
        currentMatches = res.matches;
        engine.setBpm(res.analysis.bpm, { foldOctave: true });
        selectGroove(currentMatches[0].groove, true);
        setStatus(t("statusMatchedMedium", { bpm: engine.bpm, meter: res.analysis.meter, rel: typeof res.analysis.reliability === "number" ? res.analysis.reliability : 30 }));
        setAudioSessionType("playback");
        engine.start(0.05, { allowCountIn: false }).then(function () {
          bindAudioContextResilience();
          if (engine.isPlaying) setPlayUI(true);
        });
      });
    }
    var btnAbstainRetry = document.getElementById("btn-abstain-retry");
    if (btnAbstainRetry) btnAbstainRetry.addEventListener("click", function () { hideAbstainCard(); startListening(); });

    /* File Import */
    var fileBtn = document.getElementById("btn-file");
    var fileInput = document.getElementById("audio-file-input");
    if (fileBtn && fileInput) {
      fileBtn.addEventListener("click", function () { fileInput.value = ""; fileInput.click(); });
      fileInput.addEventListener("change", function (ev) {
        var f = ev.target && ev.target.files && ev.target.files[0];
        if (f) handleAudioFileImport(f);
      });
    }

    /* Play / Stop (Guaranteed never to play over an active Stage-1 listening stream!) */
    document.getElementById("btn-play").addEventListener("click", function () {
      hideAbstainCard();
      if (engine.isPlaying) {
        refineGen += 1;
        engine.stop();
        if (backingTrack) backingTrack.stop(false);
        if (isLiveFollowing) cleanupMic();
        setPlayUI(false);
        stageView.updateSyncPill(null);
      } else {
        stopActiveListeningOrCal();
        studioConsole.resetBarAccum();
        startPlaybackWithBacking({ leadSec: 0.04, allowCountIn: true });
      }
    });

    /* Console Mode Pills */
    var liveSyncBtn = document.getElementById("btn-live-sync");
    if (liveSyncBtn) {
      liveSyncBtn.addEventListener("click", function () {
        liveSyncEnabled = !liveSyncEnabled;
        liveSyncBtn.classList.toggle("is-active", liveSyncEnabled);
        liveSyncBtn.setAttribute("aria-pressed", liveSyncEnabled ? "true" : "false");
        if (!liveSyncEnabled && isLiveFollowing) cleanupMic();
        scheduleSaveState();
        setStatus(liveSyncEnabled
          ? (currentLang === "en" ? "Full-duplex Live Sync ON: auto-cancels drum echo and tracks live music." : "已開啟動態跟拍：播鼓時會自動消除自身鼓聲回音並持續同步原曲拍點。")
          : (currentLang === "en" ? "Clean-Lock Mode ON: closes mic after lock for full speaker volume & steady tempo." : "已切為純淨鎖拍：鎖定後自動關閉麥克風，釋放全音量喇叭並維持穩定定速。"));
      });
    }
    var topperBtn = document.getElementById("btn-topper");
    if (topperBtn) topperBtn.addEventListener("click", function () { setTopperUI(!engine.topperMode, true); });
    var autoFillBtn = document.getElementById("btn-autofill");
    if (autoFillBtn) autoFillBtn.addEventListener("click", function () { setAutoFillUI(!engine.autoFillEnabled, true); });
    var countInBtn = document.getElementById("btn-countin");
    if (countInBtn) {
      countInBtn.addEventListener("click", function () {
        var next = !engine.countInEnabled;
        engine.setCountIn(next);
        countInBtn.classList.toggle("is-active", next);
        countInBtn.setAttribute("aria-pressed", next ? "true" : "false");
        scheduleSaveState();
      });
    }
    var meterBtn = document.getElementById("btn-meter");
    if (meterBtn) {
      meterBtn.addEventListener("click", function () {
        refineGen += 1;
        var cycle = ["4/4", "3/4", "6/8", "5/4", "7/8"];
        var curMeter = (selectedGroove && selectedGroove.meter) || "4/4";
        var nextIdx = (cycle.indexOf(curMeter) + 1) % cycle.length;
        var targetMeter = cycle[nextIdx];
        var curBpm = engine.bpm;
        var pool = grooves.filter(function (g) { return g.meter === targetMeter; });
        pool.sort(function (a, b) {
          var midA = 0.5 * (a.bpmRange[0] + a.bpmRange[1]), midB = 0.5 * (b.bpmRange[0] + b.bpmRange[1]);
          return Math.abs(curBpm - midA) - Math.abs(curBpm - midB);
        });
        var top3 = [];
        for (var pi = 0; pi < pool.length && top3.length < 3; pi += 1) top3.push({ groove: pool[pi], score: 1 - pi * 0.08 });
        for (var gi = 0; gi < grooves.length && top3.length < 3; gi += 1) {
          if (!top3.some(function (x) { return x.groove.id === grooves[gi].id; })) top3.push({ groove: grooves[gi], score: 0.72 });
        }
        if (top3.length) {
          currentMatches = top3;
          selectGroove(top3[0].groove, false);
          setStatus(t("statusMeterSwitched", { meter: top3[0].groove.meter || targetMeter, bpm: engine.bpm }));
        }
      });
    }

    /* Phase Sync & Calibration Tray */
    var flipBtn = document.getElementById("btn-flip-phase");
    if (flipBtn) {
      flipBtn.addEventListener("click", function () {
        var shift = engine.flipPhase();
        if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
        flipBtn.classList.add("is-active");
        window.setTimeout(function () { flipBtn.classList.remove("is-active"); }, 220);
        setStatus(t(shift === 8 ? "statusPhaseFlipped" : "statusPhaseShifted"));
      });
    }
    var syncOneBtn = document.getElementById("btn-sync-one");
    if (syncOneBtn) {
      syncOneBtn.addEventListener("click", function () {
        hideAbstainCard();
        stopActiveListeningOrCal();
        if (exporter) exporter.stopPreview();
        engine.syncDownbeatNow(calibrator.estimateIoLatencySec()).then(function (info) {
          bindAudioContextResilience();
          setPlayUI(true);
          if (isLiveFollowing && liveSync && engine.ctx) {
            liveSync.notifyExternalReset(engine.ctx.currentTime, { clearUserOffset: true });
          }
          if (info && info.bpmAdjusted) {
            updateBpmDisplay();
            setStatus(currentLang === "en"
              ? ("Beat 1 & tempo fine-locked to " + info.exactBpm.toFixed(1) + " BPM.")
              : ("已對齊第一拍並同步微調速度至 " + info.exactBpm.toFixed(1) + " BPM。"));
          } else {
            setStatus(t("statusSyncedOne"));
          }
        });
        syncOneBtn.classList.add("is-active");
        window.setTimeout(function () { syncOneBtn.classList.remove("is-active"); }, 220);
      });
    }

    var outModeBtns = document.querySelectorAll(".out-mode-btn[data-outmode]");
    for (var om = 0; om < outModeBtns.length; om += 1) {
      outModeBtns[om].addEventListener("click", function (ev) {
        calibrator.setOutputMode(ev.currentTarget.getAttribute("data-outmode"), true);
      });
    }
    var pingCalBtn = document.getElementById("btn-ping-cal");
    if (pingCalBtn) pingCalBtn.addEventListener("click", calibrator.runPingCalibration);
    var tapCalBtn = document.getElementById("btn-tap-cal");
    if (tapCalBtn) tapCalBtn.addEventListener("click", calibrator.runTapCalibration);

    function applyManualNudge(deltaSec, isEarlier) {
      engine.nudgePhase(deltaSec);
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyManualPhaseOffset(deltaSec, engine.ctx.currentTime);
      calibrator.persistLatencyMs(calibrator.getEffectiveLatencyMs() + (isEarlier ? 15 : -15));
      var curMs = calibrator.getEffectiveLatencyMs();
      setStatus(currentLang === "en"
        ? ("Nudged drums 15ms " + (isEarlier ? "earlier" : "later") + " (saved " + curMs + "ms latency offset).")
        : ("已將鼓聲" + (isEarlier ? "提前" : "延後") + " 15ms（延遲補償 " + curMs + "ms，已記憶）。"));
    }
    var nudgeEarlyBtn = document.getElementById("btn-nudge-early");
    if (nudgeEarlyBtn) {
      nudgeEarlyBtn.addEventListener("click", function () {
        applyManualNudge(-0.015, true);
        nudgeEarlyBtn.classList.add("is-active");
        window.setTimeout(function () { nudgeEarlyBtn.classList.remove("is-active"); }, 180);
      });
    }
    var nudgeLateBtn = document.getElementById("btn-nudge-late");
    if (nudgeLateBtn) {
      nudgeLateBtn.addEventListener("click", function () {
        applyManualNudge(0.015, false);
        nudgeLateBtn.classList.add("is-active");
        window.setTimeout(function () { nudgeLateBtn.classList.remove("is-active"); }, 180);
      });
    }

    /* Tempo, Volume, Kits & Performance Pads */
    function stepTempo(nextBpm) {
      refineGen += 1;
      engine.setBpm(nextBpm);
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
      updateBpmDisplay();
    }
    document.getElementById("btn-half").addEventListener("click", function () { stepTempo(Math.round(engine.bpm / 2)); });
    document.getElementById("btn-double").addEventListener("click", function () { stepTempo(Math.round(engine.bpm * 2)); });
    document.getElementById("btn-bpm-down").addEventListener("click", function () { stepTempo(engine.bpm - 1); });
    document.getElementById("btn-bpm-up").addEventListener("click", function () { stepTempo(engine.bpm + 1); });

    var volSlider = document.getElementById("drum-vol");
    var volReadout = document.getElementById("vol-readout");
    if (volSlider) {
      volSlider.addEventListener("input", function () {
        var pct = Math.max(15, Math.min(100, Number(volSlider.value) || 78));
        engine.setVolume(pct / 100);
        if (volReadout) volReadout.textContent = pct + "%";
        scheduleSaveState();
        if (isLiveFollowing && liveSync && engine.ctx) {
          var wfAec = typeof liveSync.isWaveformAecActive === "function" && liveSync.isWaveformAecActive();
          if (!wfAec) liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
        }
      });
    }

    var kitBtns = document.querySelectorAll("button[data-kit]");
    for (var k = 0; k < kitBtns.length; k += 1) {
      kitBtns[k].addEventListener("click", function (ev) {
        setKitUI(ev.currentTarget.getAttribute("data-kit"), true);
        if (isLiveFollowing && liveSync && engine.ctx) {
          var wfAec = typeof liveSync.isWaveformAecActive === "function" && liveSync.isWaveformAecActive();
          if (!wfAec) liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
        }
      });
    }

    /* Auto-Dynamics Toggle */
    var autoDynBtn = document.getElementById("btn-autodym");
    if (autoDynBtn) {
      autoDynBtn.addEventListener("click", function () {
        var next = !(liveSync && liveSync.isAutoDynamicsEnabled());
        if (liveSync) liveSync.setAutoDynamics(next);
        autoDynBtn.classList.toggle("is-active", next);
        autoDynBtn.setAttribute("aria-pressed", next ? "true" : "false");
        if (!next && engine.breakMuted) {
          engine.setBreakMute(false);
          stageView.updateHud();
        }
        setStatus(t(next ? "statusAutoDynOn" : "statusAutoDynOff"));
        scheduleSaveState();
      });
    }

    var secPads = document.querySelectorAll("[data-section]");
    for (var s = 0; s < secPads.length; s += 1) {
      secPads[s].addEventListener("click", function (ev) { setSectionUI(ev.currentTarget.getAttribute("data-section"), true); });
    }
    document.getElementById("pad-fill").addEventListener("click", function () {
      if (!engine.isPlaying) {
        stopActiveListeningOrCal();
        startPlaybackWithBacking({ leadSec: 0.04, allowCountIn: false }).then(function () {
          if (engine.isPlaying) engine.queueFill();
        });
      } else {
        engine.queueFill();
        document.getElementById("pad-fill").classList.add("is-armed");
      }
    });
    var outroPad = document.getElementById("pad-outro");
    if (outroPad) {
      outroPad.addEventListener("click", function () {
        if (!engine.isPlaying) return;
        if (engine.queueOutro()) {
          outroPad.classList.add("is-armed");
          setStatus(t("statusOutroArmed"));
        }
      });
    }

    /* Keyboard & Bluetooth Foot-Pedal Shortcuts (AirTurn / PageFlip / Donner) */
    window.addEventListener("keydown", function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var tag = ev.target && ev.target.tagName;
      var inType = (ev.target && ev.target.type) ? String(ev.target.type).toLowerCase() : "";
      if (tag === "TEXTAREA" || tag === "SELECT") return;
      if (tag === "INPUT" && inType !== "range") return;
      if (tag === "INPUT" && inType === "range" && (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "ArrowUp" || ev.key === "ArrowDown")) return;

      if (ev.code === "Space") {
        ev.preventDefault();
        if (calibrator.isTapActive()) calibrator.handleTapPress();
        else document.getElementById("btn-play").click();
      } else if (ev.key === "Escape" && calibrator.isTapActive()) {
        calibrator.cancelTapCalibration(true);
      } else if (ev.key === "m" || ev.key === "M") {
        startListening();
      } else if (ev.key === "t" || ev.key === "T") {
        handleTap();
      } else if (ev.key === "s" || ev.key === "S") {
        if (syncOneBtn) syncOneBtn.click();
      } else if (ev.key === "[") {
        if (nudgeEarlyBtn) nudgeEarlyBtn.click();
      } else if (ev.key === "]") {
        if (nudgeLateBtn) nudgeLateBtn.click();
      } else if (ev.key === "p" || ev.key === "P") {
        if (flipBtn) flipBtn.click();
      } else if (ev.key === "1") {
        setSectionUI("verse");
      } else if (ev.key === "2") {
        setSectionUI("chorus");
      } else if (ev.key === "f" || ev.key === "F") {
        document.getElementById("pad-fill").click();
      } else if (ev.key === "e" || ev.key === "E") {
        if (outroPad) outroPad.click();
      } else if (ev.key === "PageUp" || ev.key === "ArrowLeft") {
        ev.preventDefault();
        setSectionUI(engine.section === "chorus" ? "verse" : "chorus", true);
      } else if (ev.key === "PageDown" || ev.key === "ArrowRight") {
        ev.preventDefault();
        if (engine.isPlaying) document.getElementById("pad-fill").click();
        else document.getElementById("btn-play").click();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
