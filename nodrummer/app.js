/* ============================================================================
 * Pocket Drummer — Main Application Controller (v37.0)
 * ============================================================================
 * Architecture (clean, single-responsibility modules):
 *   - storage-share.js  : APP_VERSION, validated localStorage & share/challenge URLs
 *   - telemetry.js      : Zero-cookie GoatCounter funnel telemetry & ?debug=metrics panel
 *   - i18n.js           : Bilingual copy (zh-Hant / en), 10 kit colors, crate tabs
 *   - drum-samples.js   : 25 phase-aligned VCSL CC0 samples & loudness matching
 *   - drum-engine.js    : Zero-latency hybrid acoustic/synth engine & scheduler
 *   - live-sync.js      : Hybrid PBFDAF + Wiener + Streaming BeatNet live tracker
 *   - sync-bridge.js    : Off-main-thread sync-worker bridge & Auto-Dynamics (lazy)
 *   - studio-console.js : 4-track mixer, Swing/Room controls & Speed Trainer
 *   - backing-track.js  : Pitch-preserving sync backing track & bar-step resume
 *   - setlist.js        : Personal 100-song local setlist manager
 *   - recorder-export.js: Jam Recorder + Take Preview, GM MIDI & Hybrid WAV export
 *   - calibrator.js     : Per-device latency storage, 3-Ping & 8-Tap calibrators
 *   - stage-view.js     : 60fps canvas stage, mic meter & Live Phase-Sync Scope
 *   - audio-analyzer.js : Stage-1 VAD + on-demand Beat This! / BeatNet engine
 *   - blind-beat.js     : 4-phase internal-clock rhythm challenge engine
 *   - pitch-runner.js   : Pure-JS YIN pitch engine & Voice Pitch Run challenge
 *   - challenge-hub.js  : Dual-mode Challenge Hub, mic mutex & 9:16/1:1 battle cards
 *   - app.js (this)     : State coordination, mic capture lifecycle & UI wiring
 * ============================================================================ */
(function () {
  "use strict";

  var STORAGE = window.PocketStorage || {};
  var APP_VER = STORAGE.APP_VERSION || "37.0";
  var WORKLET_URL = "./mic-worklet.js?v=" + APP_VER;
  var SYNC_WORKER_URL = "./sync-worker.js?v=" + APP_VER;
  var NEURAL_WORKER_URL = "./neural-worker.js?v=" + APP_VER;

  var TELEMETRY_ID_RE = /^[a-z0-9_-]+$/;
  var WEBVIEW_UA_RE = /Line\/|Instagram|Barcelona|Threads|FBAN|FBAV|MicroMessenger|BytedanceWebview|Musical_ly|TikTok|WebView/i;

  function trackMetric(path, opts) {
    if (window.PocketTelemetry && typeof window.PocketTelemetry.track === "function") {
      window.PocketTelemetry.track(path, opts);
    }
  }

  function trackMetricOnce(path, opts) {
    if (window.PocketTelemetry && typeof window.PocketTelemetry.trackOnce === "function") {
      window.PocketTelemetry.trackOnce(path, opts);
    }
  }

  function startMetricDwell(key, path, minMs) {
    if (window.PocketTelemetry && typeof window.PocketTelemetry.startDwell === "function") {
      window.PocketTelemetry.startDwell(key, path, minMs);
    }
  }

  function stopMetricDwell(key) {
    if (window.PocketTelemetry && typeof window.PocketTelemetry.stopDwell === "function") {
      window.PocketTelemetry.stopDwell(key);
    }
  }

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

  function findGrooveById(id) {
    if (!id) return null;
    for (var i = 0; i < grooves.length; i += 1) {
      if (grooves[i] && grooves[i].id === id) return grooves[i];
    }
    return null;
  }

  var currentLang = "zh-Hant";
  var liveSyncEnabled = true;
  /* P0-1: Default to false ("playback" ignores iPhone physical silent switch); opt-in only */
  var bgMixEnabled = false;
  try {
    if (window.localStorage.getItem("pd_bg_mix_v1") === "1") bgMixEnabled = true;
  } catch (_) {}

  var VALID_THEMES = { auto: 1, calfskin: 1, field808: 1, bluenote: 1, console: 1, terracotta: 1 };
  var LEGACY_THEME_MAP = { amber: "calfskin", "808": "field808", emerald: "console", burgundy: "terracotta" };
  var DARK_THEMES = { bluenote: true, console: true, terracotta: true };
  var THEME_ORDER = ["auto", "calfskin", "field808", "bluenote", "console", "terracotta"];
  var THEME_META_HEX = {
    calfskin: "#F3EEE5",
    field808: "#EAE8E3",
    bluenote: "#0D1524",
    console: "#0E1815",
    terracotta: "#17110E"
  };
  var THEME_FAVICON_PALETTE = {
    calfskin:   { bg: "#141210", rim: "#CFA45D", head: "#F3EEE5", tip: "#B83513", dot: "#E05024" },
    field808:   { bg: "#141517", rim: "#B8B6B0", head: "#EAE8E3", tip: "#A6260C", dot: "#EB4B34" },
    bluenote:   { bg: "#0D1524", rim: "#E0AC48", head: "#E8EEF8", tip: "#D89E36", dot: "#F2C864" },
    console:    { bg: "#0E1815", rim: "#C9A86A", head: "#E6ECE8", tip: "#2DB887", dot: "#3FD6A0" },
    terracotta: { bg: "#17110E", rim: "#C9925B", head: "#F4EAD9", tip: "#E86A3B", dot: "#FF7D4D" }
  };

  var visualThemeMode = "auto";
  var hasSavedThemePref = false;
  var softNightTheme = null;
  var pendingNightSoftHint = false;
  var lastResolvedTheme = "field808";
  var lastFaviconKey = "";
  try {
    var rawSavedTheme = window.localStorage.getItem("pd_theme_mode_v1");
    if (rawSavedTheme) {
      var migratedTheme = LEGACY_THEME_MAP[rawSavedTheme] || rawSavedTheme;
      if (VALID_THEMES[migratedTheme]) {
        visualThemeMode = migratedTheme;
        hasSavedThemePref = true;
        if (migratedTheme !== rawSavedTheme) {
          try { window.localStorage.setItem("pd_theme_mode_v1", migratedTheme); } catch (_) {}
        }
      }
    }
  } catch (_) {}

  /* Late-night soft start (22:00-05:59 + OS dark mode) ONLY for first-time visitors without saved pref */
  if (!hasSavedThemePref) {
    try {
      var bootHour = new Date().getHours();
      var isLateNight = bootHour >= 22 || bootHour < 6;
      var prefersDark = Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (isLateNight && prefersDark) {
        softNightTheme = "terracotta";
        pendingNightSoftHint = true;
      }
    } catch (_) {}
  }

  var linerNoteTimer = 0;
  var lastStandardStatus = "";
  var takeFiveEasterShown = false;
  var sevenEightEasterShown = false;
  var activeNoteItem = null;
  var activeNoteFinale = false;
  var vinylFormat = "square";
  var vinylSide = "verse";
  var renderVinylCardPreviewFn = null;

  var saveStateTimer = 0;
  var isRestoringState = false;
  var userLockedTempoManually = false;
  var neuralEnginesRequested = false;
  var extraSeedsRequested = false;
  var autoDynamicsPref = false;
  var liveSync = null;
  var challengeHub = null;

  var selectedGroove = findGrooveById("synth-nu-disco") || grooves[0];
  var currentMatches = [];
  var detectedStyle = null;
  var activeCrateCat = "modern";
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

  function setStatus(msg, opts) {
    var el = document.getElementById("status-line");
    if (!el) return;
    if (linerNoteTimer) {
      window.clearTimeout(linerNoteTimer);
      linerNoteTimer = 0;
    }
    var cfg = opts || {};
    if (cfg.liner) {
      el.classList.remove("is-liner-note");
      el.textContent = msg;
      void el.offsetWidth;
      el.classList.add("is-liner-note");
      if (!cfg.persist) {
        var dur = typeof cfg.durationMs === "number" ? cfg.durationMs : 1800;
        var expected = msg;
        linerNoteTimer = window.setTimeout(function () {
          linerNoteTimer = 0;
          el.classList.remove("is-liner-note");
          if (el.textContent === expected) {
            el.textContent = lastStandardStatus || t("statusIdle");
          }
        }, dur);
      }
      return;
    }
    el.classList.remove("is-liner-note");
    lastStandardStatus = msg;
    el.textContent = msg;
  }

  function updateDynamicFavicon(resolvedTheme, playing) {
    var themeId = THEME_FAVICON_PALETTE[resolvedTheme] ? resolvedTheme : "calfskin";
    var isLive = Boolean(playing);
    var key = themeId + ":" + (isLive ? "1" : "0");
    if (key === lastFaviconKey) return;
    lastFaviconKey = key;
    var link = document.getElementById("dynamic-favicon") || document.querySelector('link[rel="icon"]');
    if (!link) return;
    var p = THEME_FAVICON_PALETTE[themeId];
    var dotOpacity = isLive ? "1" : "0.46";
    var liveRing = isLive
      ? '<circle cx="256" cy="260" r="144" fill="none" stroke="' + p.dot + '" stroke-opacity="0.58" stroke-width="10"/>'
      : "";
    var dotCore = isLive
      ? '<circle cx="256" cy="65" r="7" fill="#FFF8EE"/>'
      : "";
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">' +
      '<rect x="12" y="12" width="488" height="488" rx="116" fill="' + p.bg + '"/>' +
      '<rect x="222" y="42" width="68" height="54" rx="13" fill="' + p.rim + '"/>' +
      '<circle cx="256" cy="260" r="180" fill="' + p.rim + '"/>' +
      '<circle cx="256" cy="260" r="140" fill="' + p.head + '"/>' +
      liveRing +
      '<circle cx="256" cy="65" r="18" fill="' + p.dot + '" fill-opacity="' + dotOpacity + '"/>' +
      dotCore +
      '<circle cx="294" cy="290" r="56" fill="none" stroke="#B7AA94" stroke-width="10"/>' +
      '<path d="M306 284L500 426L468 470L292 306Z" fill="#6E4629"/>' +
      '<circle cx="294" cy="290" r="35" fill="' + p.tip + '"/>' +
      '</svg>';
    try {
      link.setAttribute("href", "data:image/svg+xml," + encodeURIComponent(svg));
    } catch (_) {}
  }

  function resolveVisualTheme() {
    if (visualThemeMode !== "auto") return visualThemeMode;
    var kit = (engine && engine.kit) || "modern-pop";
    var gId = selectedGroove && selectedGroove.id;
    var natural = "calfskin";
    if (kit === "808" || kit === "modern-pop") natural = "field808";
    else if (kit === "brush" || kit === "club") natural = "bluenote";
    else if (kit === "zen" || kit === "tape" || kit === "indie") natural = "console";
    else if (kit === "arena") natural = "terracotta";
    else if (gId === "city-pop-funk" || gId === "prog-pulse-78") natural = "field808";
    else if (gId === "fast-jrock-punk") natural = "terracotta";
    else if (gId === "quiet-ballad" || gId === "jazz-ride-swing" || gId === "acoustic-shuffle" || gId === "take-five-54") natural = "bluenote";
    if (softNightTheme && !DARK_THEMES[natural]) return softNightTheme;
    return natural;
  }

  function syncSystemChromeColor(resolved) {
    var hex = THEME_META_HEX[resolved];
    if (!hex) return;
    document.documentElement.setAttribute("data-visual-theme", resolved);
    try { window.localStorage.setItem("pd_theme_resolved_v1", resolved); } catch (_) {}
    try {
      var head = document.head || document.getElementsByTagName("head")[0];
      if (!head) return;
      var existing = head.querySelectorAll('meta[name="theme-color"]');
      for (var m = 0; m < existing.length; m += 1) {
        if (existing[m].parentNode) existing[m].parentNode.removeChild(existing[m]);
      }
      var fresh = document.createElement("meta");
      fresh.setAttribute("name", "theme-color");
      fresh.setAttribute("content", hex);
      head.appendChild(fresh);
    } catch (_) {}
  }

  function applyVisualTheme(mode, announce) {
    var normalized = mode ? (LEGACY_THEME_MAP[mode] || mode) : "";
    if (normalized && VALID_THEMES[normalized]) {
      softNightTheme = null;
      visualThemeMode = normalized;
      hasSavedThemePref = true;
      try { window.localStorage.setItem("pd_theme_mode_v1", visualThemeMode); } catch (_) {}
    }
    var resolved = resolveVisualTheme();
    /* Never auto-jump across light/dark polarity while actively listening to live audio */
    if (!normalized && isListening && lastResolvedTheme && Boolean(DARK_THEMES[resolved]) !== Boolean(DARK_THEMES[lastResolvedTheme])) {
      resolved = lastResolvedTheme;
    }
    lastResolvedTheme = resolved;
    document.body.setAttribute("data-visual-theme", resolved);
    document.body.setAttribute("data-theme-mode", visualThemeMode);
    syncSystemChromeColor(resolved);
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
        calfskin: "themeShortCalfskin",
        field808: "themeShortField808",
        bluenote: "themeShortBluenote",
        console: "themeShortConsole",
        terracotta: "themeShortTerracotta"
      };
      quickLbl.textContent = t(shortKeyMap[visualThemeMode] || "themeShortAuto");
    }
    updateDynamicFavicon(resolved, Boolean(engine && engine.isPlaying));
    if (stageView && stageView.ensureLoop) stageView.ensureLoop();
    if (challengeHub && typeof challengeHub.refreshTheme === "function") {
      challengeHub.refreshTheme();
    }
    if (renderVinylCardPreviewFn) {
      var vm = document.getElementById("vinyl-card-modal");
      if (vm && !vm.hidden) renderVinylCardPreviewFn();
    }
    if (announce) {
      var linerKeyMap = {
        calfskin: "linerCalfskin",
        field808: "linerField808",
        bluenote: "linerBluenote",
        console: "linerConsole",
        terracotta: "linerTerracotta"
      };
      var linerMsg = t(linerKeyMap[resolved] || "linerCalfskin");
      if (visualThemeMode === "auto") {
        linerMsg = t("themeAuto") + " · " + linerMsg;
      }
      setStatus(linerMsg, { liner: true, durationMs: 1800 });
    }
  }

  /* P0-1: Always honor { forcePlayback: true } to bypass iPhone physical silent switch */
  function setAudioSessionType(mode, opts) {
    try {
      if (navigator && navigator.audioSession && "type" in navigator.audioSession) {
        var forcePlayback = Boolean(opts && opts.forcePlayback);
        var effective = (mode === "playback" && bgMixEnabled && !forcePlayback) ? "ambient" : mode;
        navigator.audioSession.type = effective;
      }
    } catch (_) {}
  }

  function isAudioNeededNow() {
    return Boolean(
      engine.isPlaying ||
      isListening ||
      isStartingMic ||
      (calibrator && (calibrator.isPingActive() || calibrator.isTapActive())) ||
      (challengeHub && typeof challengeHub.isAudioActive === "function" && challengeHub.isAudioActive())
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

  /* ---- P0-2: On-Demand Neural Engine & LiveSync Worker Loader (0 MB Cold Boot!) ---- */
  function ensureLiveSyncReady() {
    if (liveSync || !window.PocketSyncBridge) return liveSync;
    liveSync = window.PocketSyncBridge.create({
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
    if (liveSync && typeof liveSync.setAutoDynamics === "function") {
      liveSync.setAutoDynamics(autoDynamicsPref);
    }
    return liveSync;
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

  function ensureNeuralEnginesLoaded() {
    ensureLiveSyncReady();
    if (neuralEnginesRequested) {
      triggerExtraSeeds();
      return;
    }
    neuralEnginesRequested = true;
    updateEngineStatusUI();
    if (window.PocketBeatNet && window.PocketBeatNet.loadFromUrl) {
      window.PocketBeatNet.loadFromUrl("./models/beatnet-m1-int8.bin");
    }
    if (window.PocketBeatThis && window.PocketBeatThis.onStatusChange) {
      window.PocketBeatThis.onStatusChange(updateEngineStatusUI);
    }
    if (window.PocketBeatThis && window.PocketBeatThis.loadFromUrl) {
      window.PocketBeatThis.loadFromUrl("./models/beat-this-small0-int8.onnx", {
        wasmPaths: "./vendor/",
        workerUrl: NEURAL_WORKER_URL,
        modelName: "beat-this-small0-int8"
      });
    }
    triggerExtraSeeds();
  }

  /* ---- Instantiate Modular Subsystems ---- */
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
    onBpmChanged: function () {
      userLockedTempoManually = true;
      updateBpmDisplay();
    },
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
      autoDynamics: Boolean(liveSync ? liveSync.isAutoDynamicsEnabled() : autoDynamicsPref),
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
      if (typeof snap.autoDynamics === "boolean") {
        autoDynamicsPref = snap.autoDynamics;
        if (liveSync) liveSync.setAutoDynamics(snap.autoDynamics);
        var ab = document.getElementById("btn-autodym");
        if (ab) { ab.classList.toggle("is-active", snap.autoDynamics); ab.setAttribute("aria-pressed", snap.autoDynamics ? "true" : "false"); }
      }
      if (snap.section === "chorus" || snap.section === "verse") setSectionUI(snap.section, false);
      /* Always apply swing (including null to clear previous song's swing!) and reset room/mix when absent */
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
    liveSync: null,
    getTelemetry: function () { return liveSync ? liveSync.getVisualTelemetry() : null; },
    onStepEdited: function () {
      scheduleSaveState();
      checkSevenEightEaster();
    },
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

  function syncPlaybackDwell(playing) {
    var inChallenge = document.body && document.body.getAttribute("data-app-tab") === "challenge";
    if (!playing || inChallenge) {
      stopMetricDwell("groove");
      stopMetricDwell("kit");
      return;
    }
    var gid = (selectedGroove && typeof selectedGroove.id === "string") ? selectedGroove.id : "";
    if (gid && TELEMETRY_ID_RE.test(gid) && findGrooveById(gid)) {
      startMetricDwell("groove", "nd/groove/top/" + gid, 8000);
    } else {
      stopMetricDwell("groove");
    }
    var kid = (engine && typeof engine.kit === "string") ? engine.kit : "";
    var validKits = STORAGE && STORAGE.VALID_KITS;
    if (kid && TELEMETRY_ID_RE.test(kid) && (!validKits || validKits[kid])) {
      startMetricDwell("kit", "nd/kit/top/" + kid, 8000);
    } else {
      stopMetricDwell("kit");
    }
  }

  function stopDrummerForChallenge() {
    refineGen += 1;
    hideAbstainCard();
    stopActiveListeningOrCal();
    if (studioConsole) studioConsole.pauseTrainer();
    if (backingTrack && backingTrack.isPlaying && backingTrack.isPlaying()) backingTrack.stop(false);
    if (exporter) exporter.stopPreview();
    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }
    syncPlaybackDwell(false);
    stageView.updateSyncPill(null);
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
    } else if (!neuralEnginesRequested) {
      pill.classList.add("is-partial");
      lbl.textContent = currentLang === "en"
        ? "Beat detector standby (loads on Listen)"
        : "節拍偵測待命（聽音／匯入時載入）";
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

  function updateVernierPosition() {
    var dial = document.getElementById("bpm-dial");
    if (!dial) return;
    var vernier = document.getElementById("bpm-vernier");
    var halfW = (vernier && vernier.clientWidth) ? (vernier.clientWidth * 0.5) : 88;
    var offsetPx = Math.round(halfW - engine.bpm * 6);
    dial.style.setProperty("--bpm-vernier-x", offsetPx + "px");
  }

  function checkTakeFiveEaster() {
    if (takeFiveEasterShown || isRestoringState) return;
    if (selectedGroove && selectedGroove.id === "take-five-54" && Math.abs(engine.bpm - 174) <= 1) {
      takeFiveEasterShown = true;
      setStatus(t("easterTakeFive"), { liner: true, durationMs: 4500 });
      if (stageView && stageView.triggerMeterHighlight) {
        stageView.triggerMeterHighlight("3+2");
      }
    }
  }

  function checkSevenEightEaster() {
    if (sevenEightEasterShown || isRestoringState) return;
    if (selectedGroove && selectedGroove.id === "prog-pulse-78") {
      sevenEightEasterShown = true;
      setStatus(t("easterSevenEight"), { liner: true, durationMs: 4000 });
      if (stageView && stageView.triggerMeterHighlight) {
        stageView.triggerMeterHighlight("2+2+3");
      }
    }
  }

  function updateBpmDisplay() {
    var bpmEl = document.getElementById("bpm-num");
    if (bpmEl) bpmEl.textContent = String(engine.bpm);
    var meterTag = document.getElementById("bpm-meter-tag");
    if (meterTag && selectedGroove) {
      meterTag.textContent = selectedGroove.meter || "4/4";
    }
    var unitTag = document.getElementById("bpm-unit-tag");
    if (unitTag && selectedGroove) {
      var mtr = selectedGroove.meter || "4/4";
      unitTag.textContent = mtr === "6/8" ? "♩." : (mtr === "7/8" ? "♪" : "");
    }
    updateVernierPosition();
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
    updateDynamicFavicon(lastResolvedTheme || resolveVisualTheme(), Boolean(playing));
    stageView.updateHud();
    stageView.ensureLoop();
    syncWakeLock();
    var inChallengeTab = document.body && document.body.getAttribute("data-app-tab") === "challenge";
    if (playing && !inChallengeTab) {
      trackMetricOnce("nd/act/play_drum");
      syncPlaybackDwell(true);
    } else {
      syncPlaybackDwell(false);
    }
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
    if (previewTap && !engine.isPlaying && !isListening) {
      if (typeof engine.playKitAudition === "function") {
        var audP = engine.playKitAudition(engine.kit);
        if (audP && typeof audP.catch === "function") audP.catch(function () {});
      } else {
        engine.previewVoice("snare").catch(function () {});
      }
      if (stageView && typeof stageView.triggerKitAudition === "function") {
        stageView.triggerKitAudition(engine.kit);
      } else {
        stageView.spawnRipple(0.5, 0.64, 0.8, I18N.getKitRgb(engine.kit));
      }
    }
    if (engine.isPlaying) syncPlaybackDwell(true);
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
    if (section === "chorus" && isUserAction !== false) {
      checkSevenEightEaster();
    }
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

  function applySmartGrooveBpm(g, isShowcaseMatch) {
    if (!g || !g.defaultBpm) return;
    var hasLockedSource = isLiveFollowing || Boolean(backingTrack && backingTrack.hasTrack && backingTrack.hasTrack());
    if (hasLockedSource) return;
    if (isShowcaseMatch && detectedStyle) return;
    var outOfRange = !g.bpmRange || engine.bpm < g.bpmRange[0] || engine.bpm > g.bpmRange[1];
    if (outOfRange || !userLockedTempoManually) {
      engine.setBpm(g.defaultBpm, { foldOctave: false });
    }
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
      checkTakeFiveEaster();
    }
    stageView.ensureLoop();
    if (engine.isPlaying) syncPlaybackDwell(true);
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
          applySmartGrooveBpm(g, true);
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
        if (activeCrateCat === "modern") {
          if (!g.modern) return;
        } else if (activeCrateCat !== "all") {
          var cat = I18N.GROOVE_CATEGORY[g.id] || "acoustic";
          if (cat !== activeCrateCat) return;
        }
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
          applySmartGrooveBpm(g, false);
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
          var beatSecF = 60.0 / Math.max(40, engine.exactBpm || engine.bpm);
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
    userLockedTempoManually = true;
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
    var effBpm = Math.max(40, engine.exactBpm || engine.bpm);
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
      if (stageView && stageView.triggerLockStamp) {
        stageView.triggerLockStamp("locked", engine.bpm, (selectedGroove && selectedGroove.meter) || a.meter || "4/4");
      }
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
    ensureNeuralEnginesLoaded();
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
    trackMetricOnce("nd/act/listen_mic");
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
  function handleTap(ev) {
    trackMetricOnce("nd/act/tap_tempo");
    hideAbstainCard();
    stopActiveListeningOrCal();
    var perfNow = performance.now();
    var now = (ev && typeof ev.timeStamp === "number" && Math.abs(ev.timeStamp - perfNow) < 500)
      ? ev.timeStamp
      : perfNow;
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2200) tapTimes = [];
    tapTimes.push(now);
    if (tapTimes.length > 8) tapTimes.shift();

    stageView.spawnRipple(0.5, 0.5, 0.78, I18N.getKitRgb(engine.kit));
    if (tapTimes.length < 4) {
      if (!engine.isPlaying && !isListening) {
        if (typeof engine.playTapPulse === "function") {
          var tapP = engine.playTapPulse(tapTimes.length);
          if (tapP && typeof tapP.catch === "function") tapP.catch(function () {});
        } else {
          engine.previewVoice("rim", 0.72).catch(function () {});
        }
      }
      setStatus(t("statusTapHint", { count: tapTimes.length }));
      return;
    }

    /* P0-3: Preserve current groove & odd meter on Tap Tempo (never overwrite to 4/4!) */
    var activeMeter = (selectedGroove && selectedGroove.meter) || "4/4";
    var res = window.PocketAnalyzer.analyzeTapTimestamps(tapTimes, grooves, { activeMeter: activeMeter });
    if (!res) return;
    var prevTapBpm = engine.bpm;
    refineGen += 1;
    userLockedTempoManually = true;
    if (isLiveFollowing && liveSync && engine.ctx) {
      liveSync.notifyExternalReset(engine.ctx.currentTime, { clearUserOffset: true });
    }
    engine.setBpm(res.analysis.exactBpm || res.analysis.bpm, { foldOctave: false });
    if (res.matches && res.matches.length) {
      if (selectedGroove && !res.matches.some(function (m) { return m.groove && m.groove.id === selectedGroove.id; })) {
        currentMatches = [{ groove: selectedGroove, score: 1 }].concat(res.matches.slice(0, 2));
      } else {
        currentMatches = res.matches;
      }
    }
    updateBpmDisplay();
    renderMatchCards();
    setStatus(t("statusTapDone", { bpm: engine.bpm }));
    if (stageView && stageView.triggerLockStamp && (tapTimes.length === 4 || engine.bpm !== prevTapBpm)) {
      stageView.triggerLockStamp("tapped", engine.bpm, activeMeter);
    }
    if (!engine.isPlaying) {
      /* Musical Beat-1 entry one full beat after tap #4 (1-2-3-4 -> BOOM), compensated by outputLatency */
      var medianSec = (res.analysis && typeof res.analysis.medianMs === "number" && res.analysis.medianMs > 0)
        ? (res.analysis.medianMs / 1000)
        : (60.0 / Math.max(40, engine.exactBpm || engine.bpm));
      var outLatSec = (engine.ctx && typeof engine.ctx.outputLatency === "number" && isFinite(engine.ctx.outputLatency) && engine.ctx.outputLatency > 0 && engine.ctx.outputLatency < 0.25)
        ? engine.ctx.outputLatency
        : 0;
      var nextBeatLead = Math.max(0.04, Math.min(1.5, medianSec - outLatSec));
      startPlaybackWithBacking({ leadSec: nextBeatLead, allowCountIn: false });
    }
  }

  function shareCurrentJam() {
    var gName = (selectedGroove && selectedGroove.name && selectedGroove.name[currentLang]) || "Groove";
    var kName = I18N.getKitLabel(engine.kit, currentLang);
    var url = STORAGE.buildShareUrl ? STORAGE.buildShareUrl(captureJamSnapshot()) : "https://ohwhatif.com/nodrummer/";
    var body = currentLang === "en"
      ? ("Check out this drum groove on Pocket Drummer: " + engine.bpm + " BPM · " + gName + " (" + kName + (engine.topperMode ? " · Perc Only" : "") + ") 🥁")
      : ("這組 Pocket Drummer 鼓組節奏分享給你（點開即播）：" + engine.bpm + " BPM · " + gName + "（" + kName + (engine.topperMode ? " · 純打擊" : "") + "）🥁");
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
    if (challengeHub && typeof challengeHub.refreshLanguage === "function") {
      challengeHub.refreshLanguage();
    }
    var slIn = document.getElementById("setlist-name-input");
    if (slIn) slIn.placeholder = currentLang === "en" ? "Song name (blank = auto)…" : "輸入歌名（留空自動命名）…";
    if (pendingAbstainResult) showAbstainCard(pendingAbstainResult);
    if (activeNoteItem) {
      var nt = document.getElementById("rehearsal-note-text");
      var nf = document.getElementById("rehearsal-note-foot");
      if (nt) nt.textContent = currentLang === "en" ? activeNoteItem.en : activeNoteItem.zh;
      if (nf && activeNoteFinale) {
        nf.textContent = currentLang === "en"
          ? ("(" + t("rehearsalNoteFinale") + ")")
          : ("（" + t("rehearsalNoteFinale") + "）");
      }
    }
    lastStandardStatus = "";
    if (renderVinylCardPreviewFn) {
      var vm = document.getElementById("vinyl-card-modal");
      if (vm && !vm.hidden) renderVinylCardPreviewFn();
    }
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
    ensureNeuralEnginesLoaded();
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
          userLockedTempoManually = true;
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
            if (engine.isPlaying) {
              setPlayUI(true);
              if (stageView && stageView.triggerLockStamp) {
                stageView.triggerLockStamp("locked", engine.bpm, (selectedGroove && selectedGroove.meter) || res.analysis.meter || "4/4");
              }
            }
          });
        }

        if (canRefinePass2) {
          var fullLen = Math.min(total, Math.floor(28.0 * sr));
          var fullMono = new Float32Array(fullLen);
          for (var c2 = 0; c2 < nCh; c2 += 1) {
            var chData2 = audioBuf.getChannelData(c2);
            for (var i2 = 0; i2 < fullLen; i2 += 1) fullMono[i2] += chData2[i2] / nCh;
          }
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
                userLockedTempoManually = true;
                engine.setBpm(a28.rawBpm || a28.bpm, { foldOctave: true });
                selectGroove(currentMatches[0].groove, true);
                updateTopperHint();
                setStatus(t(tier28 === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
                  name: f.name, bpm: engine.bpm, meter: a28.meter, rel: rel28, ms: Math.round(performance.now() - t0)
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
                  if (engine.isPlaying) {
                    setPlayUI(true);
                    if (stageView && stageView.triggerLockStamp) {
                      stageView.triggerLockStamp("locked", engine.bpm, (selectedGroove && selectedGroove.meter) || a28.meter || "4/4");
                    }
                  }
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
                  name: f.name, bpm: engine.bpm, meter: a28.meter, rel: rel28, ms: Math.round(performance.now() - t0)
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

  /* ---- DOM Wiring & Lazy Model Boot ---- */
  function init() {
    var defaultG1 = findGrooveById("synth-nu-disco") || grooves[0];
    var defaultG2 = findGrooveById("ukg-2step") || grooves[1] || grooves[0];
    var defaultG3 = findGrooveById("taipei-indie-groove") || grooves[2] || grooves[0];
    currentMatches = [
      { groove: defaultG1, score: 1 },
      { groove: defaultG2, score: 0.92 },
      { groove: defaultG3, score: 0.88 }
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

    var visitedBefore = false;
    try {
      visitedBefore = window.localStorage.getItem("pd_visited_v1") === "1";
      window.localStorage.setItem("pd_visited_v1", "1");
    } catch (_) {}

    /* Wrap initial groove boot in isRestoringState so Share or Challenge URLs never clobber localStorage! */
    isRestoringState = true;
    if (defaultG1 && defaultG1.defaultBpm) {
      engine.setBpm(defaultG1.defaultBpm, { foldOctave: false });
    }
    selectGroove(defaultG1, true);
    var urlLang = "";
    var urlParams = null;
    try {
      urlParams = new URLSearchParams(window.location.search);
      urlLang = (urlParams.get("lang") || "").toLowerCase();
    } catch (_) {}
    var challengeParams = STORAGE.parseChallengeUrl ? STORAGE.parseChallengeUrl(window.location.search) : null;
    var uaStr = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    if (WEBVIEW_UA_RE.test(uaStr)) {
      trackMetricOnce("nd/visit/webview");
    }
    var hasRivalParam = Boolean(
      (challengeParams && (challengeParams.rival || challengeParams.target !== null)) ||
      (urlParams && (
        (urlParams.get("rival") || "").trim() ||
        (urlParams.get("target") || "").trim() ||
        (urlParams.get("targetMs") || "").trim() ||
        (urlParams.get("targetCents") || "").trim()
      ))
    );
    if (hasRivalParam) {
      trackMetricOnce("nd/visit/rival");
    }
    var modeQuery = urlParams ? (urlParams.get("mode") || "").trim().toLowerCase() : "";
    if (modeQuery === "blind" || (challengeParams && challengeParams.mode === "blind")) {
      trackMetricOnce("nd/visit/blind");
    } else if (modeQuery === "pitch" || (challengeParams && challengeParams.mode === "pitch")) {
      trackMetricOnce("nd/visit/pitch");
    } else {
      trackMetricOnce("nd/visit/direct");
    }
    var sharedSnap = (!challengeParams && STORAGE.parseShareUrl) ? STORAGE.parseShareUrl(window.location.search, grooves) : null;
    var savedSnap = (!sharedSnap && STORAGE.loadLastState) ? STORAGE.loadLastState(grooves) : null;
    var isReturningVisitor = Boolean(savedSnap || hasSavedThemePref || visitedBefore);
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

    /* Register Offline-First Service Worker + warm lightweight CC0 drum samples (zero WASM/ONNX!) */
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

    window.addEventListener("resize", function () {
      stageView.ensureLoop();
      updateVernierPosition();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") {
        /* P1-9: 0ms synchronous abort & mic track release when app/tab hides */
        if (challengeHub && typeof challengeHub.onVisibilityHidden === "function") {
          challengeHub.onVisibilityHidden();
        }
      }
      syncWakeLock();
      if (document.visibilityState === "visible") {
        syncSystemChromeColor(lastResolvedTheme || resolveVisualTheme());
        if (isAudioNeededNow() && engine.ctx) {
          if (engine.ctx.state === "suspended" || engine.ctx.state === "interrupted") {
            engine.ctx.resume().catch(function () {});
          }
        }
      }
    });
    window.addEventListener("pageshow", function () {
      syncSystemChromeColor(lastResolvedTheme || resolveVisualTheme());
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

    /* Pointer-drag Tempo Encoder (#bpm-dial) with >=8px deadzone + Field808 10-BPM Detent Haptic */
    var bpmDial = document.getElementById("bpm-dial");
    if (bpmDial) {
      var dragStartX = 0, dragStartY = 0, dragStartBpm = 116, dragArmed = false, draggingBpm = false, dragPointerId = null;
      bpmDial.addEventListener("pointerdown", function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest("#bpm-meter-tag")) return;
        dragArmed = true;
        draggingBpm = false;
        dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        dragStartBpm = engine.bpm;
        dragPointerId = ev.pointerId;
      });
      bpmDial.addEventListener("pointermove", function (ev) {
        if (!dragArmed) return;
        var dx = ev.clientX - dragStartX;
        var dy = ev.clientY - dragStartY;
        if (!draggingBpm) {
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 8) return;
          if (ev.pointerType === "touch" && Math.abs(dy) > Math.abs(dx) * 1.35) {
            dragArmed = false;
            return;
          }
          draggingBpm = true;
          bpmDial.classList.add("is-scrubbing");
          updateVernierPosition();
          try { bpmDial.setPointerCapture(dragPointerId); } catch (_) {}
        }
        var deltaPx = (ev.pointerType === "touch") ? dx : (dx - dy);
        var nextBpm = Math.max(40, Math.min(220, Math.round(dragStartBpm + deltaPx / 4)));
        var prevBpm = engine.bpm;
        if (nextBpm !== prevBpm) {
          refineGen += 1;
          userLockedTempoManually = true;
          engine.setBpm(nextBpm, { foldOctave: false });
          if (resolveVisualTheme() === "field808" && Math.floor(prevBpm / 10) !== Math.floor(engine.bpm / 10)) {
            if (navigator && typeof navigator.vibrate === "function") {
              try { navigator.vibrate(6); } catch (_) {}
            }
          }
          if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
          updateBpmDisplay();
          checkTakeFiveEaster();
        }
      });
      var endDrag = function () {
        dragArmed = false;
        draggingBpm = false;
        dragPointerId = null;
        bpmDial.classList.remove("is-scrubbing");
      };
      bpmDial.addEventListener("pointerup", endDrag);
      bpmDial.addEventListener("pointercancel", endDrag);
    }

    /* Topbar & Transport */
    var langBtns = document.querySelectorAll("[data-lang]");
    for (var i = 0; i < langBtns.length; i += 1) {
      langBtns[i].addEventListener("click", function (ev) { applyLang(ev.currentTarget.getAttribute("data-lang")); });
    }
    document.getElementById("btn-listen").addEventListener("click", function () { startListening(); });
    /* P0-3: Capture Tap Tempo on pointerdown (zero click-release jitter!) + keyboard fallback */
    var tapBtnEl = document.getElementById("btn-tap");
    if (tapBtnEl) {
      tapBtnEl.addEventListener("pointerdown", function (ev) {
        if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === "mouse") return;
        ev.preventDefault();
        handleTap(ev);
      });
      tapBtnEl.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          ev.stopPropagation();
          if (!ev.repeat) handleTap(ev);
        }
      });
    }

    /* Native 1P More Action Sheet, Expandable Share Choices & 7-Inch Vinyl Card Modal */
    var moreBackdrop = document.getElementById("more-sheet-backdrop");
    var moreBtn = document.getElementById("btn-more");
    var moreCloseBtn = document.getElementById("btn-more-close");
    var quickKitsBtn = document.getElementById("btn-quick-kits");
    var shareBtn = document.getElementById("btn-share");
    var shareChoices = document.getElementById("share-choices");
    var shareLinkBtn = document.getElementById("btn-share-link");
    var shareVinylBtn = document.getElementById("btn-share-vinyl");
    var vinylModal = document.getElementById("vinyl-card-modal");
    var vinylCloseBtn = document.getElementById("btn-vinyl-close");
    var vinylCanvas = document.getElementById("vinyl-preview-canvas");
    var vinylImg = document.getElementById("vinyl-preview-img");
    var vinylCatEl = document.getElementById("vinyl-card-cat");
    var vinylPreviewWrap = document.getElementById("vinyl-card-preview");
    var vinylPreviewFrame = document.getElementById("vinyl-preview-frame");
    var vinylDownloadBtn = document.getElementById("btn-vinyl-download");
    var vinylShareBtn = document.getElementById("btn-vinyl-share");

    function collapseShareChoices() {
      if (shareChoices) shareChoices.hidden = true;
      if (shareBtn) {
        shareBtn.setAttribute("aria-expanded", "false");
        shareBtn.classList.remove("is-active");
      }
    }

    function setMoreSheetOpen(open) {
      if (!moreBackdrop) return;
      moreBackdrop.hidden = !open;
      if (!open) collapseShareChoices();
      var modalOpen = Boolean(vinylModal && !vinylModal.hidden);
      document.body.classList.toggle("is-sheet-open", Boolean(open || modalOpen));
      if (moreBtn) moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function buildVinylCardState() {
      var g = selectedGroove || grooves[0];
      var effSwing = (typeof engine.getEffectiveSwing === "function")
        ? engine.getEffectiveSwing(g)
        : {
            swing: typeof engine.userSwing === "number" ? engine.userSwing : ((g && g.swing) || 0),
            mode: (g && g.swingMode) || "8th"
          };
      var hasEdits = Boolean(typeof engine.hasStepOverrides === "function" && engine.hasStepOverrides("any"));
      var encodedOv = (STORAGE && STORAGE.encodeOverrides && g)
        ? STORAGE.encodeOverrides(g.id, engine.stepOverrides)
        : "";
      var editHashInput = g
        ? (g.id + "|" + engine.kit + "|" + Math.round((effSwing.swing || 0) * 100) + "|" + encodedOv)
        : "";
      return {
        groove: g,
        bpm: engine.bpm,
        kit: engine.kit,
        kitLabel: I18N.getKitLabel(engine.kit, currentLang),
        theme: lastResolvedTheme || resolveVisualTheme(),
        swing: effSwing.swing,
        swingMode: effSwing.mode,
        roomScale: engine.roomScale,
        topperMode: Boolean(engine.topperMode),
        voiceMutes: Object.assign({}, engine.voiceMutes || {}),
        hasEdits: hasEdits,
        editHashInput: editHashInput,
        getStepVel: function (secKey, lane, stepIdx) {
          return engine.getEffectiveStepVel(g, secKey, lane, stepIdx);
        }
      };
    }

    function syncVinylControlButtons() {
      var fmtBtns = document.querySelectorAll("[data-vinyl-fmt]");
      for (var fi = 0; fi < fmtBtns.length; fi += 1) {
        var fAct = fmtBtns[fi].getAttribute("data-vinyl-fmt") === vinylFormat;
        fmtBtns[fi].classList.toggle("is-active", fAct);
        fmtBtns[fi].setAttribute("aria-pressed", fAct ? "true" : "false");
      }
      var sideBtns = document.querySelectorAll("[data-vinyl-side]");
      for (var si = 0; si < sideBtns.length; si += 1) {
        var sAct = sideBtns[si].getAttribute("data-vinyl-side") === vinylSide;
        sideBtns[si].classList.toggle("is-active", sAct);
        sideBtns[si].setAttribute("aria-pressed", sAct ? "true" : "false");
      }
      var isStory = vinylFormat === "story";
      if (vinylPreviewWrap) vinylPreviewWrap.classList.toggle("is-story", isStory);
      if (vinylPreviewFrame) vinylPreviewFrame.classList.toggle("is-story", isStory);
    }

    function renderVinylCardPreview() {
      if (!vinylCanvas || !window.PocketGrooveCard || !window.PocketGrooveCard.renderCard) return;
      syncVinylControlButtons();
      try {
        var st = buildVinylCardState();
        var info = window.PocketGrooveCard.renderCard(vinylCanvas, st, {
          format: vinylFormat,
          side: vinylSide,
          lang: currentLang
        });
        if (vinylCatEl && info && info.catNo) vinylCatEl.textContent = info.catNo;
        if (vinylImg && window.PocketGrooveCard.toPreviewDataUrl) {
          var dataUrl = window.PocketGrooveCard.toPreviewDataUrl(vinylCanvas);
          if (dataUrl) {
            vinylImg.setAttribute("src", dataUrl);
            vinylImg.setAttribute("alt", (info && info.catNo) ? ("Pocket Drummer " + info.catNo) : "Pocket Drummer");
          }
        }
      } catch (_) {}
    }
    renderVinylCardPreviewFn = renderVinylCardPreview;

    function setVinylModalOpen(open) {
      if (!vinylModal) return;
      vinylModal.hidden = !open;
      var sheetOpen = Boolean(moreBackdrop && !moreBackdrop.hidden);
      document.body.classList.toggle("is-sheet-open", Boolean(open || sheetOpen));
      if (open) {
        vinylFormat = "square";
        vinylSide = engine.section === "chorus" ? "chorus" : "verse";
        if (!engine.isPlaying && !isListening && typeof engine.playNeedleDrop === "function") {
          engine.playNeedleDrop();
        }
        renderVinylCardPreview();
      }
    }

    if (shareBtn && shareChoices) {
      shareBtn.addEventListener("click", function () {
        var opening = shareChoices.hidden;
        shareChoices.hidden = !opening;
        shareBtn.setAttribute("aria-expanded", opening ? "true" : "false");
        shareBtn.classList.toggle("is-active", opening);
      });
    } else if (shareBtn) {
      shareBtn.addEventListener("click", shareCurrentJam);
    }
    if (shareLinkBtn) {
      shareLinkBtn.addEventListener("click", function () {
        setMoreSheetOpen(false);
        shareCurrentJam();
      });
    }
    if (shareVinylBtn) {
      shareVinylBtn.addEventListener("click", function () {
        setMoreSheetOpen(false);
        setVinylModalOpen(true);
      });
    }
    if (vinylModal) {
      vinylModal.addEventListener("click", function (ev) {
        if (ev.target === vinylModal) setVinylModalOpen(false);
      });
    }
    if (vinylCloseBtn) {
      vinylCloseBtn.addEventListener("click", function () { setVinylModalOpen(false); });
    }
    var vinylFmtBtns = document.querySelectorAll("[data-vinyl-fmt]");
    for (var vfi = 0; vfi < vinylFmtBtns.length; vfi += 1) {
      vinylFmtBtns[vfi].addEventListener("click", function (ev) {
        vinylFormat = ev.currentTarget.getAttribute("data-vinyl-fmt") === "story" ? "story" : "square";
        renderVinylCardPreview();
      });
    }
    var vinylSideBtns = document.querySelectorAll("[data-vinyl-side]");
    for (var vsi = 0; vsi < vinylSideBtns.length; vsi += 1) {
      vinylSideBtns[vsi].addEventListener("click", function (ev) {
        vinylSide = ev.currentTarget.getAttribute("data-vinyl-side") === "chorus" ? "chorus" : "verse";
        renderVinylCardPreview();
      });
    }
    function runVinylExport(opts) {
      if (!vinylCanvas || !window.PocketGrooveCard || !window.PocketGrooveCard.exportCard) return;
      var st = buildVinylCardState();
      var cfg = Object.assign({
        format: vinylFormat,
        side: vinylSide,
        lang: currentLang
      }, opts || {});
      window.PocketGrooveCard.exportCard(vinylCanvas, st, cfg).then(function (res) {
        if (res && res.method !== "cancelled") {
          trackMetric("nd/share/vinyl_card");
          setStatus(t("vinylExported", { name: res.filename || (res.catNo + ".png") }));
        }
      }).catch(function () {});
    }
    if (vinylDownloadBtn) {
      vinylDownloadBtn.addEventListener("click", function () { runVinylExport({ preferDownload: true }); });
    }
    if (vinylShareBtn) {
      vinylShareBtn.addEventListener("click", function () { runVinylExport({ preferShare: true }); });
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
      if (challengeHub && typeof challengeHub.isActive === "function" && challengeHub.isActive()) return;
      if (ev.key === "Escape") {
        if (vinylModal && !vinylModal.hidden) {
          setVinylModalOpen(false);
          return;
        }
        if (moreBackdrop && !moreBackdrop.hidden) setMoreSheetOpen(false);
      }
    });

    /* Hidden Easter Egg: 4-Tap Brand Mark -> Stick Clicks + Taiwan Rehearsal-Room Shuffle Bag */
    var noteWrap = document.getElementById("rehearsal-note");
    var noteCard = document.getElementById("rehearsal-note-card");
    var noteNumEl = document.getElementById("rehearsal-note-num");
    var noteTextEl = document.getElementById("rehearsal-note-text");
    var noteFootEl = document.getElementById("rehearsal-note-foot");
    var brandTapCount = 0;
    var brandLastTapMs = 0;
    var noteBag = [];
    var lastNoteId = -1;
    var noteDrawnCount = 0;
    var noteAutoHideTimer = 0;
    var noteHideDoneTimer = 0;

    function refillNoteBag(total) {
      var arr = [];
      for (var ni = 0; ni < total; ni += 1) arr.push(ni);
      for (var s = arr.length - 1; s > 0; s -= 1) {
        var r = Math.floor(Math.random() * (s + 1));
        var tmp = arr[s];
        arr[s] = arr[r];
        arr[r] = tmp;
      }
      if (arr.length > 1 && arr[0] === lastNoteId) {
        var sw = arr[0];
        arr[0] = arr[arr.length - 1];
        arr[arr.length - 1] = sw;
      }
      return arr;
    }

    function hideRehearsalNote() {
      if (noteAutoHideTimer) {
        window.clearTimeout(noteAutoHideTimer);
        noteAutoHideTimer = 0;
      }
      if (!noteWrap) return;
      noteWrap.classList.remove("is-open");
      if (noteHideDoneTimer) window.clearTimeout(noteHideDoneTimer);
      noteHideDoneTimer = window.setTimeout(function () {
        noteHideDoneTimer = 0;
        if (noteWrap && !noteWrap.classList.contains("is-open")) {
          noteWrap.hidden = true;
          activeNoteItem = null;
          activeNoteFinale = false;
        }
      }, 290);
    }

    function showNextRehearsalNote() {
      var notes = (I18N && I18N.REHEARSAL_NOTES) || [];
      if (!notes.length || !noteWrap) return;
      if (!noteBag.length) noteBag = refillNoteBag(notes.length);
      var idx = noteBag.shift();
      lastNoteId = idx;
      var item = notes[idx];
      if (!item) return;
      noteDrawnCount += 1;
      var showFinale = noteDrawnCount >= notes.length && (noteDrawnCount % notes.length === 0);
      activeNoteItem = item;
      activeNoteFinale = showFinale;

      if (noteHideDoneTimer) {
        window.clearTimeout(noteHideDoneTimer);
        noteHideDoneTimer = 0;
      }
      if (noteAutoHideTimer) {
        window.clearTimeout(noteAutoHideTimer);
        noteAutoHideTimer = 0;
      }
      var padId = item.id < 10 ? ("0" + item.id) : String(item.id);
      if (noteNumEl) noteNumEl.textContent = "#" + padId + " / " + notes.length;
      if (noteTextEl) noteTextEl.textContent = currentLang === "en" ? item.en : item.zh;
      if (noteFootEl) {
        noteFootEl.hidden = !showFinale;
        if (showFinale) {
          noteFootEl.textContent = currentLang === "en"
            ? ("(" + t("rehearsalNoteFinale") + ")")
            : ("（" + t("rehearsalNoteFinale") + "）");
        }
      }
      noteWrap.hidden = false;
      void noteWrap.offsetWidth;
      noteWrap.classList.add("is-open");
      noteAutoHideTimer = window.setTimeout(hideRehearsalNote, 5500);
    }

    if (noteCard) {
      noteCard.addEventListener("click", hideRehearsalNote);
      noteCard.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          hideRehearsalNote();
        }
      });
    }

    var brandEasterBtns = document.querySelectorAll("[data-brand-easter]");
    for (var bei = 0; bei < brandEasterBtns.length; bei += 1) {
      brandEasterBtns[bei].addEventListener("click", function () {
        var now = performance.now();
        if (brandLastTapMs && (now - brandLastTapMs) > 900) brandTapCount = 0;
        brandLastTapMs = now;
        var tapIdx = brandTapCount;
        brandTapCount += 1;
        if (!engine.isPlaying && !isListening && typeof engine.playStickClick === "function") {
          engine.playStickClick(tapIdx);
        }
        if (brandTapCount >= 4) {
          brandTapCount = 0;
          brandLastTapMs = 0;
          if (moreBackdrop && !moreBackdrop.hidden) setMoreSheetOpen(false);
          showNextRehearsalNote();
        }
      });
    }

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
    window.requestAnimationFrame(updateVernierPosition);

    /* P1-9: Late-Night Soft Hint & Standby Whisper — NEVER overwrite first-time visitor onboarding! */
    if (!sharedSnap && !challengeParams && !engine.isPlaying && !isListening) {
      var nowDate = new Date();
      var minsOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();
      var inWhisperWindow = minsOfDay >= 30 && minsOfDay <= 270;
      var whisperSeen = false;
      try { whisperSeen = Boolean(window.sessionStorage.getItem("pd_night_whisper_v1")); } catch (_) {}
      if (pendingNightSoftHint) {
        pendingNightSoftHint = false;
        setStatus(t("nightAutoSoftHint"), { liner: true, durationMs: 3600 });
      } else if (isReturningVisitor && inWhisperWindow && !whisperSeen) {
        try { window.sessionStorage.setItem("pd_night_whisper_v1", "1"); } catch (_) {}
        var isDarkInit = Boolean(DARK_THEMES[lastResolvedTheme || resolveVisualTheme()]);
        setStatus(t(isDarkInit ? "nightWhisperDark" : "nightWhisperLight"), { liner: true, durationMs: 4200 });
      }
    }

    /* Background Music Mixing (iOS/Android Ambient AudioSession — opt-in only) */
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

    /* 1P iOS / Android 4-Tab Bar, Challenge Hub Switcher & Desktop Inspector */
    var desktopChallengeBtn = document.getElementById("btn-desktop-challenge");
    var quickChallengeBtn = document.getElementById("btn-quick-challenge");
    var tabDailyDot = document.getElementById("tab-daily-dot");

    function syncDailyBadge() {
      if (!tabDailyDot) return;
      var done = Boolean(challengeHub && typeof challengeHub.hasCompletedDailyToday === "function" && challengeHub.hasCompletedDailyToday());
      tabDailyDot.hidden = done;
    }

    function setAppTab(tab, opts) {
      var prevTab = document.body.getAttribute("data-app-tab") || "play";
      var next = (tab === "challenge" || tab === "grooves" || tab === "studio") ? tab : "play";

      if (prevTab === "challenge" && next !== "challenge") {
        /* 0ms synchronous cleanup of Challenge Hub (mic tracks, timers, engine snapshot restore) */
        if (challengeHub && typeof challengeHub.deactivateAll === "function") {
          challengeHub.deactivateAll();
        }
        syncDailyBadge();
        isRestoringState = true;
        try {
          updateBpmDisplay();
          stageView.updateHud();
          if (studioConsole) studioConsole.syncUI();
        } finally {
          isRestoringState = false;
        }
      }

      document.body.setAttribute("data-app-tab", next);
      var navBtns = document.querySelectorAll("[data-nav-tab]");
      for (var ni = 0; ni < navBtns.length; ni += 1) {
        var active = navBtns[ni].getAttribute("data-nav-tab") === next;
        navBtns[ni].classList.toggle("is-active", active);
        navBtns[ni].setAttribute("aria-selected", active ? "true" : "false");
      }
      if (desktopChallengeBtn) {
        var isCh = next === "challenge";
        desktopChallengeBtn.classList.toggle("is-active", isCh);
        desktopChallengeBtn.setAttribute("aria-pressed", isCh ? "true" : "false");
      }

      if (next === "challenge") {
        setMoreSheetOpen(false);
        setVinylModalOpen(false);
        stopDrummerForChallenge();
        trackMetricOnce("nd/act/open_challenge");
        if (!(opts && opts.skipAutoEnter) && challengeHub && typeof challengeHub.onEnter === "function") {
          challengeHub.onEnter();
        }
      } else if (next === "play") {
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

    /* Instantiate Dual-Mode Challenge Hub (Blind Beat + Voice Pitch Run) */
    if (window.PocketChallengeHub && typeof window.PocketChallengeHub.create === "function") {
      challengeHub = window.PocketChallengeHub.create({
        engine: engine,
        grooves: grooves,
        getGrooves: function () { return grooves; },
        storage: STORAGE,
        t: t,
        getLang: function () { return currentLang; },
        getResolvedTheme: resolveVisualTheme,
        setAudioSessionType: setAudioSessionType,
        bindAudioContextResilience: bindAudioContextResilience,
        stopDrummerAndMic: stopDrummerForChallenge,
        exitToDrummer: function () { setAppTab("play"); }
      });
    }
    syncDailyBadge();

    if (desktopChallengeBtn) {
      desktopChallengeBtn.addEventListener("click", function () {
        var cur = document.body.getAttribute("data-app-tab") || "play";
        setAppTab(cur === "challenge" ? "play" : "challenge");
      });
    }
    if (quickChallengeBtn) {
      quickChallengeBtn.addEventListener("click", function () {
        setAppTab("challenge");
      });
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
        else {
          if (document.body.getAttribute("data-app-tab") === "challenge") setAppTab("play");
          setInspectorTab("grooves");
        }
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

    /* Gate C7: Direct Challenge Deep-Link Landing (?mode=blind|pitch, ?daily=..., ?challenge=...) */
    if (challengeParams && challengeHub && typeof challengeHub.enterFromChallengeParams === "function") {
      isRestoringState = true;
      try {
        setAppTab("challenge", { skipAutoEnter: true });
        challengeHub.enterFromChallengeParams(challengeParams);
      } finally {
        isRestoringState = false;
      }
    }

    /* Perc-Only Hint & Abstain Card */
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
        if (liveSyncEnabled) {
          var liveNow = Boolean(isListening || isLiveFollowing);
          setStatus(currentLang === "en"
            ? (liveNow
                ? "Live Sync on: runs echo cancellation and tracks the external beat continuously."
                : "Live Sync on: activates automatically next time you use Listen & Sync.")
            : (liveNow
                ? "即時跟拍已開啟：播放時持續進行回音消除並追蹤原曲拍點。"
                : "即時跟拍已開啟：下次使用「聽音對拍」鎖定後，將持續進行回音消除並追蹤原曲拍點。"));
        } else {
          setStatus(currentLang === "en"
            ? "Live Sync off: closes the mic once locked so drums hold a steady tempo."
            : "即時跟拍已關閉：鎖定速度後即釋放麥克風，維持穩定定速播放。");
        }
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
    /* P1-1: Shared meter cycler wired to both Studio #btn-meter and Play-deck #bpm-meter-tag */
    function cycleMeter() {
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
    }
    var meterBtn = document.getElementById("btn-meter");
    if (meterBtn) {
      meterBtn.addEventListener("click", cycleMeter);
    }
    var bpmMeterTagBtn = document.getElementById("bpm-meter-tag");
    if (bpmMeterTagBtn) {
      bpmMeterTagBtn.addEventListener("pointerdown", function (ev) { ev.stopPropagation(); });
      bpmMeterTagBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        cycleMeter();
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
            userLockedTempoManually = true;
            updateBpmDisplay();
            setStatus(currentLang === "en"
              ? ("Set Beat 1 and adjusted tempo to " + info.exactBpm.toFixed(1) + " BPM.")
              : ("已對齊第 1 拍，並同步微調速度至 " + info.exactBpm.toFixed(1) + " BPM。"));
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
        ? ("Shifted drums 15ms " + (isEarlier ? "earlier" : "later") + " (" + curMs + "ms saved).")
        : ("鼓組已" + (isEarlier ? "提前" : "延後") + " 15ms（目前補償 " + curMs + "ms，已儲存）。"));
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
      userLockedTempoManually = true;
      engine.setBpm(nextBpm, { foldOctave: false });
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
      updateBpmDisplay();
      checkTakeFiveEaster();
    }
    document.getElementById("btn-half").addEventListener("click", function () { stepTempo(Math.round(engine.bpm / 2)); });
    document.getElementById("btn-double").addEventListener("click", function () { stepTempo(Math.round(engine.bpm * 2)); });
    document.getElementById("btn-bpm-down").addEventListener("click", function () { stepTempo(engine.bpm - 1); });
    document.getElementById("btn-bpm-up").addEventListener("click", function () { stepTempo(engine.bpm + 1); });

    /* P1-8: Master volume supports full 0%..100% range (never treats 0 as falsy 78!) */
    var volSlider = document.getElementById("drum-vol");
    var volReadout = document.getElementById("vol-readout");
    if (volSlider) {
      volSlider.addEventListener("input", function () {
        var rawV = Number(volSlider.value);
        var pct = isFinite(rawV) ? Math.max(0, Math.min(100, Math.round(rawV))) : 78;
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

    /* Auto-Dynamics Toggle (P1-4: clarifies Listen & Sync requirement when standalone) */
    var autoDynBtn = document.getElementById("btn-autodym");
    if (autoDynBtn) {
      autoDynBtn.addEventListener("click", function () {
        var next = !(liveSync ? liveSync.isAutoDynamicsEnabled() : autoDynamicsPref);
        autoDynamicsPref = next;
        if (liveSync) liveSync.setAutoDynamics(next);
        autoDynBtn.classList.toggle("is-active", next);
        autoDynBtn.setAttribute("aria-pressed", next ? "true" : "false");
        if (!next && engine.breakMuted) {
          engine.setBreakMute(false);
          stageView.updateHud();
        }
        var msg = t(next ? "statusAutoDynOn" : "statusAutoDynOff");
        if (next && !isListening && !isLiveFollowing) {
          msg += currentLang === "en" ? " (Requires Listen & Sync.)" : "（需搭配「聽音對拍」使用）";
        }
        setStatus(msg);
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
      /* Gate C8: Complete keyboard isolation while Dual-Mode Challenge Hub is active! */
      if (challengeHub && typeof challengeHub.isActive === "function" && challengeHub.isActive()) return;
      if (vinylModal && !vinylModal.hidden) return;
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
        if (!ev.repeat) handleTap(ev);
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
