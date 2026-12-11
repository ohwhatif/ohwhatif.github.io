(function () {
  "use strict";

  var KIT_META = {
    cajon: { rgb: [232, 167, 84],  zh: "木箱 Cajon", en: "Cajon" },
    brush: { rgb: [110, 169, 236], zh: "輕刷 Brush", en: "Brush" },
    folk:  { rgb: [221, 184, 98],  zh: "民謠 Folk",  en: "Folk Kit" },
    tape:  { rgb: [200, 182, 111], zh: "茶巾 Tape",  en: "Dead Tape" },
    "808": { rgb: [243, 118, 64],  zh: "電音 808",   en: "808 Modern" },
    arena: { rgb: [234, 98, 84],   zh: "現場 Arena", en: "Arena Rock" },
    zen:   { rgb: [101, 196, 162], zh: "東方 Zen",   en: "Zen Oriental" }
  };

  var GROOVE_CATEGORY = {
    "campfire-folk": "acoustic",
    "syncopated-strum": "acoustic",
    "quiet-ballad": "acoustic",
    "boom-chick": "acoustic",
    "classic-rock": "poprock",
    "indie-drive": "poprock",
    "halftime-anthem": "poprock",
    "fast-jrock-punk": "poprock",
    "kpop-house-2step": "poprock",
    "city-pop-funk": "poprock",
    "acoustic-shuffle": "jazzlatin",
    "jazz-ride-swing": "jazzlatin",
    "bossa-breeze": "jazzlatin",
    "latin-samba-groove": "jazzlatin",
    "reggaeton-dembow": "jazzlatin",
    "reggae-onedrop": "jazzlatin",
    "four-on-floor": "electro",
    "warm-rnb-pocket": "electro",
    "modern-trap-808": "electro",
    "lofi-boombap": "electro",
    "zen-minimal-pulse": "zenmeter",
    "waltz-34": "zenmeter",
    "pop-waltz-34": "zenmeter",
    "slow-68": "zenmeter",
    "power-68": "zenmeter"
  };

  var CRATE_TABS = [
    { id: "all",       zh: "全部 25",    en: "All 25" },
    { id: "acoustic",  zh: "原聲彈唱",   en: "Acoustic" },
    { id: "poprock",   zh: "流行搖滾",   en: "Pop & Rock" },
    { id: "jazzlatin", zh: "爵士拉丁",   en: "Jazz & Latin" },
    { id: "electro",   zh: "電音嘻哈",   en: "808 & Hip-Hop" },
    { id: "zenmeter",  zh: "東方・三拍", en: "Zen & 3/4 · 6/8" }
  ];

  var COPY = {
    "zh-Hant": {
      protoTag: "OhWhatIf · 本地即時鼓手",
      heroTitle: "你只管彈，鼓手馬上跟上",
      heroSub: "彈吉他、哼唱，或直接把手機靠近喇叭播歌。引擎本地抓拍、自動消回音跟拍，零上傳。",
      shareBtn: "分享",
      resetEditsBtn: "↺ 還原鼓點",
      stageTapHint: "點擊舞台任一格，即可即時編修並試敲鼓點",
      listenStart: "聽歌配鼓",
      listenStop: "立即鎖定開打",
      fileBtn: "匯入音檔",
      tapBtn: "敲拍",
      topperSuggest: "原曲已有重鼓 · 點此切「加味」不打架",
      statusIdle: "準備好了。按下「聽歌配鼓」後直接彈唱或播歌，最快 3 秒自動鎖定。",
      statusWaiting: "待機收音中：偵測到吉他或音樂才開算，不浪費靜音時間…",
      statusTracking: "動態抓拍中（已聽 {sec}s）… 穩了自動開打，也可點按鈕提前鎖定",
      statusConverging: "節拍收斂中：{bpm} BPM（{meter}）· 穩定度 {pct}%…",
      statusLowSignal: "聲音有點太小，已先保留目前設定，也可以再試一次或靠喇叭近一點。",
      statusMatched: "動態鎖定 {bpm} BPM（{meter} · 把握度 {rel}% · {sec}s），已選出最合拍的 3 組鼓點並開始伴奏。",
      statusLiveRefined: "背景三核 Trinity 精修確認：{bpm} BPM（{meter} · 把握度 {rel}%），已無縫微調至最準拍點。",
      statusMatchedMedium: "已推測 {bpm} BPM（{meter} · 把握度 {rel}%，這段節奏較自由，可按 ½× / 2× 或敲拍微調）。",
      statusAbstain: "這段目前把握度僅 {rel}%，先不硬配鼓以免干擾你。建議直接敲 4 下定速，或點下方試聽推測結果。",
      statusFileLoading: "正在本機解析「{name}」（絕不上傳）…",
      statusFileExtending: "前段把握度偏低，正在自動展開完整三核精修確認「{name}」…",
      statusFileDone: "「{name}」解析完成：{bpm} BPM（{meter} · 把握度 {rel}% · {ms} ms），已挑出最合拍的 3 組鼓並開始試聽。",
      statusFileDoneMedium: "「{name}」解析完成：{bpm} BPM（{meter} · 把握度 {rel}%，節奏較自由，可按 ½× / 2× 微調）。",
      statusFileError: "無法解碼這個音檔格式，請改用常見的 WAV / MP3 / M4A 試試看。",
      statusMicError: "無法開啟麥克風（請確認瀏覽器權限或 HTTPS 連線），可以先用旁邊的「匯入音檔」或「敲拍」測試鼓點。",
      statusTapReady: "請照你心中的拍子連敲 4 下「敲拍」按鈕（或按鍵盤 T）即可秒速開打。",
      statusTapHint: "繼續敲節拍（已敲 {count} 下）…",
      statusTapDone: "依你的敲拍抓到 {bpm} BPM，已自動換上最合拍的 3 組鼓。",
      statusMeterSwitched: "已切換為 {meter} 拍號（保留 {bpm} BPM），並更新最適合的鼓點。",
      statusPhaseFlipped: "已將第一拍與第三拍對調（1↔3），雷鬼／反拍直接對齊！",
      statusPhaseShifted: "已將重拍第一拍往後移一拍對齊。",
      statusSyncedOne: "已將第 1 拍即時對齊到剛剛那一下！",
      statusTopperOn: "加味模式 ON：已靜音大鼓小鼓，保留沙鈴、鈸與清脆邊擊，跟著 YouTube / Spotify 原曲合奏絕不打架！",
      statusTopperOff: "已切回完整套鼓模式。",
      statusAutoFillOn: "自動過門 ON：每 8 小節尾自動加入真人過門銜接。",
      statusAutoFillOff: "自動過門 OFF：維持純淨穩定循環（隨時可手動按過門 Fill）。",
      statusShareCopied: "已複製這組鼓點設定到剪貼簿，貼給團友一起玩吧！",
      engineWarming: "AI 引擎暖機中…",
      enginePartial: "本地 AI 就緒 ({n}/3)",
      engineReady: "三核 AI 就緒",
      metaAbstained: "待確認 · 可敲拍或試聽",
      abstainBadge: "把握度不足 · {rel}%",
      abstainTitle: "這段我目前抓不準，先不硬配鼓",
      abstainReasonRubato: "偵測到這段速度自由度較高（彈性漸快／漸慢），固定拍點容易跟你的節奏打架。",
      abstainReasonWeak: "這段沒有明顯的鼓點或重音脈衝（可能是純旋律、環境聲或收音較遠），目前無法可靠鎖定拍子。",
      abstainReasonSparse: "這段的休止符或切分較多，拍點把握度不夠高，為避免亂打鼓先暫停自動開打。",
      abstainReasonSpeech: "聽起來像人聲說話而非穩定音樂節奏，已自動略過不配鼓。",
      abstainTapBtn: "直接敲 4 下定速（最準）",
      abstainTryBtn: "仍用推測 ~{bpm} BPM（{meter}）試聽",
      abstainRetryBtn: "重新再聽一次",
      matchesTitle: "為這段節奏挑出的 3 組鼓手",
      allGroovesBtn: "探索全部 25 曲風",
      allGroovesClose: "收起曲風庫",
      consoleTitle: "手感伴奏台",
      playBtn: "播放",
      stopBtn: "停止",
      volLabel: "鼓聲",
      kitCajon: "木箱 Cajon",
      kitCajonSub: "溫暖原木",
      kitBrush: "輕刷 Brush",
      kitBrushSub: "爵士絲刷",
      kitFolk: "民謠 Folk",
      kitFolkSub: "原聲套鼓",
      kitTape: "茶巾 Tape",
      kitTapeSub: "復古暖乾",
      kit808: "電音 808",
      kit808Sub: "次低頻拍",
      kitArena: "現場 Arena",
      kitArenaSub: "搖滾炸場",
      kitZen: "東方 Zen",
      kitZenSub: "堂鼓木魚",
      liveSyncBtn: "動態跟拍",
      topperBtn: "加味",
      autoFillBtn: "自動過門",
      countInBtn: "預備拍",
      syncOneBtn: "對齊 1",
      tuneDrawerBtn: "延遲校準",
      tuneOutLabel: "輸出：",
      outSpeaker: "喇叭",
      outWired: "有線",
      outBluetooth: "藍牙",
      pingCalBtn: "自動測延遲",
      pingCalRunning: "量測中…",
      tapCalBtn: "聽拍敲 8 下",
      tapCalRunning: "跟著拍敲 ({n}/8)",
      tuneTrayLabel: "微調：",
      micLow: "收音偏小，請靠近喇叭",
      micGood: "收音良好",
      micHot: "音量偏大",
      micDetect: "收音檢測中…",
      pulseDrum: "鼓",
      pulseMusic: "曲",
      syncEarly: "早",
      syncLate: "慢",
      statusMicEndedPlaying: "麥克風連線中斷（耳機切換或來電），已自動切為穩定定速繼續伴奏。",
      statusMicEndedListening: "麥克風連線中斷，請再按一次「聽歌配鼓」重新開始。",
      flipPhaseBtn: "1↔3",
      flipPhaseTriple: "移重拍",
      padVerse: "主歌・收斂",
      padVerseHint: "留白給歌聲與吉他",
      padChorus: "副歌・推起來",
      padChorusHint: "加重反拍與切分律動",
      padFill: "過門 Fill",
      padFillHint: "小節尾順接進下一段",
      footNote: "OhWhatIf 音樂實驗 · 100% 本地運算零上傳 · Beat This! (MIT) & BeatNet (CC BY 4.0)",
      kbdHint: "Space 播放 · M 聽歌 · T 敲拍 · S 對齊 1 · P 對調 1↔3 · 1/2/F 段落",
      rankBest: "最合拍",
      rankAlt: "候選 #{n}"
    },
    en: {
      protoTag: "OhWhatIf · Local Live Drummer",
      heroTitle: "Just play. Your drummer locks right in.",
      heroSub: "Play guitar, sing, or hold your mic near a speaker. Local beat tracking with self-echo cancellation, zero uploads.",
      shareBtn: "Share",
      resetEditsBtn: "↺ Reset",
      stageTapHint: "Tap any cell on the stage to sculpt & audition beats live",
      listenStart: "Listen & Lock",
      listenStop: "Lock & Play Now",
      fileBtn: "Audio File",
      tapBtn: "Tap (T)",
      topperSuggest: "Heavy drums detected · Tap for Percussion-Only Topper",
      statusIdle: "Ready. Hit Listen & Lock and play, sing, or play a song—auto-locks in ~3s once steady.",
      statusWaiting: "Waiting for sound: starts counting only when you play or start music…",
      statusTracking: "Tracking live ({sec}s)… auto-locks when steady, or tap button to play now",
      statusConverging: "Converging: {bpm} BPM ({meter}) · Stability {pct}%…",
      statusLowSignal: "Signal was very quiet—kept current defaults. Try holding the mic closer or tap tempo.",
      statusMatched: "Locked to {bpm} BPM ({meter} · {rel}% confidence in {sec}s). Top 3 grooves ready.",
      statusLiveRefined: "3-Seed Trinity refined: {bpm} BPM ({meter} · {rel}% confidence) seamlessly synced.",
      statusMatchedMedium: "Tentative lock: {bpm} BPM ({meter} · {rel}%). Use ½× / 2× or Tap Tempo anytime.",
      statusAbstain: "Confidence is too low ({rel}%), holding drums back. Tap 4 beats to lock or preview below.",
      statusFileLoading: "Analyzing “{name}” locally (zero upload)…",
      statusFileExtending: "Low confidence on opening—running full 3-Seed Trinity on “{name}”…",
      statusFileDone: "Analyzed “{name}”: {bpm} BPM ({meter} · {rel}% · {ms} ms). Top 3 grooves ready!",
      statusFileDoneMedium: "Analyzed “{name}”: {bpm} BPM ({meter} · {rel}%, loose feel—use ½× / 2× if needed).",
      statusFileError: "Could not decode this audio file. Please try WAV, MP3, or M4A.",
      statusMicError: "Microphone unavailable (check permission or HTTPS). Try Audio File or Tap Tempo.",
      statusTapReady: "Tap the Tap button (or press T) 4 times on your beat to start right away.",
      statusTapHint: "Keep tapping ({count} taps)…",
      statusTapDone: "Locked to {bpm} BPM from your taps with 3 matching grooves.",
      statusMeterSwitched: "Switched to {meter} meter (keeping {bpm} BPM) with matching grooves.",
      statusPhaseFlipped: "Flipped Beat 1 ↔ Beat 3 for instant Reggae / off-beat alignment!",
      statusPhaseShifted: "Shifted Downbeat (Beat 1) forward by one beat.",
      statusSyncedOne: "Beat 1 re-anchored cleanly to your tap!",
      statusTopperOn: "Topper Mode ON: Kick & snare muted, keeping crisp shaker, hat & rim to jam over mastered tracks!",
      statusTopperOff: "Full Drum Kit restored.",
      statusAutoFillOn: "Auto-Fill ON: musical turnaround fill every 8 bars.",
      statusAutoFillOff: "Auto-Fill OFF: steady continuous pocket (tap Fill anytime).",
      statusShareCopied: "Jam setup copied to clipboard—share with your bandmates!",
      engineWarming: "Warming AI…",
      enginePartial: "Local AI Ready ({n}/3)",
      engineReady: "3-Seed AI Ready",
      metaAbstained: "Pending · Tap or Preview",
      abstainBadge: "Low Confidence · {rel}%",
      abstainTitle: "I can't lock this groove reliably yet",
      abstainReasonRubato: "The tempo breathes too freely (expressive rubato), so a rigid drum grid would clash.",
      abstainReasonWeak: "No clear rhythmic pulse detected (melody-only, ambient sound, or distant mic).",
      abstainReasonSparse: "Sparse notes or heavy rests made the beat grid uncertain—holding drums back.",
      abstainReasonSpeech: "Sounded like spoken voice rather than steady music, so drums stayed off.",
      abstainTapBtn: "Tap 4 Beats to Lock (Fastest)",
      abstainTryBtn: "Try Best Guess ~{bpm} BPM ({meter})",
      abstainRetryBtn: "Listen Again",
      matchesTitle: "Top 3 Matching Grooves",
      allGroovesBtn: "Explore All 25 Grooves",
      allGroovesClose: "Hide Groove Crate",
      consoleTitle: "Performance Console",
      playBtn: "Play",
      stopBtn: "Stop",
      volLabel: "Drums",
      kitCajon: "Cajon",
      kitCajonSub: "Warm Wood",
      kitBrush: "Brush",
      kitBrushSub: "Jazz Sweep",
      kitFolk: "Folk Kit",
      kitFolkSub: "Studio Shells",
      kitTape: "Dead Tape",
      kitTapeSub: "Warm Lo-Fi",
      kit808: "808 Modern",
      kit808Sub: "Sub & Clap",
      kitArena: "Arena Rock",
      kitArenaSub: "Live Punch",
      kitZen: "Zen Oriental",
      kitZenSub: "Tanggu & Wood",
      liveSyncBtn: "Live Sync",
      topperBtn: "Topper",
      autoFillBtn: "Auto-Fill",
      countInBtn: "Count-in",
      syncOneBtn: "Sync 1",
      tuneDrawerBtn: "Latency Cal",
      tuneOutLabel: "Output:",
      outSpeaker: "Speaker",
      outWired: "Wired",
      outBluetooth: "Bluetooth",
      pingCalBtn: "Auto-Cal",
      pingCalRunning: "Pinging…",
      tapCalBtn: "8-Tap Cal",
      tapCalRunning: "Tap Beat ({n}/8)",
      tuneTrayLabel: "Trim:",
      micLow: "Quiet mic — move closer",
      micGood: "Mic level good",
      micHot: "Mic hot",
      micDetect: "Checking mic…",
      pulseDrum: "DRUM",
      pulseMusic: "SONG",
      syncEarly: "Early",
      syncLate: "Late",
      statusMicEndedPlaying: "Microphone disconnected (headset switch or call) — drums kept playing steadily.",
      statusMicEndedListening: "Microphone disconnected — tap Listen & Lock to try again.",
      flipPhaseBtn: "1↔3",
      flipPhaseTriple: "Shift 1",
      padVerse: "Verse · Restrained",
      padVerseHint: "Leaves room for voice & guitar",
      padChorus: "Chorus · Lift",
      padChorusHint: "Fuller backbeat & subdivision",
      padFill: "Trigger Fill",
      padFillHint: "Musical fill into the next bar",
      footNote: "OhWhatIf Music Lab · 100% Local Audio · Beat This! (MIT) & BeatNet (CC BY 4.0)",
      kbdHint: "Space Play · M Listen · T Tap · S Sync 1 · P Flip 1↔3 · 1/2/F Sections",
      rankBest: "BEST FIT",
      rankAlt: "ALT #{n}"
    }
  };

  var currentLang = "zh-Hant";
  var engine = new window.PocketDrumEngine();
  var liveSync = (typeof window.PocketLiveSync === "function") ? new window.PocketLiveSync() : null;
  var liveSyncEnabled = true;
  var isLiveFollowing = false;
  var detectedStyle = null;
  var grooves = window.PocketGrooves || [];
  var currentMatches = [];
  var selectedGroove = grooves[0];
  var activeCrateCat = "all";
  var pendingAbstainResult = null;
  var refineGen = 0;
  var speechRetryCount = 0;
  var wakeLockSentinel = null;
  var lastEngineSnap = null;

  /* Persistent Hardware Latency Calibration + Output Presets */
  var OUTPUT_PRESETS = { speaker: 85, wired: 45, bluetooth: 215 };
  var outputMode = "speaker";
  var calibratedLatencyMs = null;
  var sessionMeasuredTauSec = null;
  var autoTauSamples = [];
  var isPingCalibrating = false;
  var tapCalState = null;
  var audioCtxStateBound = false;
  (function loadSavedCalibration() {
    try {
      var savedMode = window.localStorage.getItem("pd_output_mode");
      if (savedMode && OUTPUT_PRESETS[savedMode]) outputMode = savedMode;
      var savedMs = window.localStorage.getItem("pd_latency_ms");
      if (savedMs !== null && savedMs !== "") {
        var n = Number(savedMs);
        if (isFinite(n) && n >= 15 && n <= 420) calibratedLatencyMs = Math.round(n);
      }
    } catch (_) {}
  })();

  /* Adaptive streaming capture state */
  var isListening = false;
  var isStartingMic = false;
  var isRefining = false;
  var micStream = null;
  var micSource = null;
  var micPreampNode = null;
  var micPreampGain = 4.0;
  var micSmoothPeak = 0;
  var lastAgcPerfMs = 0;
  var liveClipStreak = 0;
  var drumPulseTimer = 0;
  var micProcessor = null;
  var micRefConnected = false;
  var micSilentGain = null;
  var micWorkletCtx = null;
  var usingAudioWorklet = false;
  var streamSession = null;
  var captureSampleRate = 44100;
  var lastChunkPerfMs = 0;
  var liveWaveData = new Float32Array(128);
  var waveRaf = 0;

  /* Living 60fps Stage Visualizer state */
  var stageState = {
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
  var beatThumpTimer = 0;

  /* Tap-tempo state */
  var tapTimes = [];

  function detectLang() {
    try {
      var q = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase();
      if (q === "en") return "en";
      if (q === "zh" || q === "zh-hant" || q === "zh-tw") return "zh-Hant";
    } catch (_) {}
    var langs = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : (navigator.language ? [navigator.language] : []);
    for (var i = 0; i < langs.length; i += 1) {
      var code = String(langs[i] || "").toLowerCase();
      if (!code) continue;
      if (code.indexOf("zh") === 0) return "zh-Hant";
      return "en";
    }
    return "en";
  }

  function t(key, vars) {
    var dict = COPY[currentLang] || COPY["zh-Hant"];
    var str = dict[key] || key;
    if (vars) {
      for (var k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) {
          str = str.replace("{" + k + "}", String(vars[k]));
        }
      }
    }
    return str;
  }

  function getKitLabel(kitId) {
    var m = KIT_META[kitId] || KIT_META.cajon;
    return currentLang === "en" ? m.en : m.zh;
  }

  function getKitRgb(kitId) {
    var m = KIT_META[kitId] || KIT_META.cajon;
    return m.rgb;
  }

  function setStatus(msg) {
    var el = document.getElementById("status-line");
    if (el) el.textContent = msg;
  }

  function updateStageHud() {
    var gEl = document.getElementById("stage-groove-name");
    var kEl = document.getElementById("stage-kit-chip");
    var mEl = document.getElementById("stage-mode-chip");
    var bEl = document.getElementById("stage-bar-chip");
    var rEl = document.getElementById("btn-reset-edits");
    if (gEl && selectedGroove) {
      gEl.textContent = (selectedGroove.name && selectedGroove.name[currentLang]) || selectedGroove.id;
    }
    if (kEl) {
      kEl.textContent = getKitLabel(engine.kit);
    }
    if (mEl) {
      mEl.hidden = !engine.topperMode;
      mEl.textContent = t("topperBtn");
    }
    if (bEl) {
      if (engine.isPlaying && stageState.barCount > 0) {
        var mod8 = ((stageState.barCount - 1) % 8) + 1;
        var isFillBar = Boolean(stageState.fillActive || (engine.autoFillEnabled && mod8 === 8));
        bEl.hidden = false;
        bEl.classList.toggle("is-fill-bar", isFillBar);
        bEl.textContent = isFillBar
          ? ("BAR " + mod8 + "/8 · FILL")
          : ("BAR " + mod8 + "/8");
      } else {
        bEl.hidden = true;
        bEl.classList.remove("is-fill-bar");
      }
    }
    if (rEl) {
      rEl.hidden = !(engine.hasStepOverrides && engine.hasStepOverrides());
    }
  }

  function updateTopperHint() {
    var chip = document.getElementById("topper-hint");
    if (!chip) return;
    var show = Boolean(detectedStyle && detectedStyle.hasHeavyDrums && !engine.topperMode && !pendingAbstainResult);
    chip.hidden = !show;
  }

  function setAudioSessionType(mode) {
    try {
      if (navigator && navigator.audioSession && "type" in navigator.audioSession) {
        navigator.audioSession.type = mode;
      }
    } catch (_) {}
  }

  function bindAudioContextResilience() {
    if (audioCtxStateBound || !engine || !engine.ctx) return;
    audioCtxStateBound = true;
    try {
      engine.ctx.addEventListener("statechange", function () {
        if (!engine.ctx) return;
        if (engine.ctx.state === "interrupted" || engine.ctx.state === "suspended") {
          if (document.visibilityState === "visible" && (engine.isPlaying || isListening)) {
            engine.ctx.resume().catch(function () {});
          }
        }
      });
    } catch (_) {}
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

  function updateEngineStatusUI(snap) {
    if (snap) lastEngineSnap = snap;
    var pill = document.getElementById("engine-pill");
    var lbl = document.getElementById("engine-label");
    if (!pill || !lbl) return;
    var s = lastEngineSnap || { isReady: false, ensembleCount: 0, usingWorker: false };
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
    var badgeEl = document.getElementById("abstain-badge");
    var titleEl = document.getElementById("abstain-title");
    var descEl = document.getElementById("abstain-desc");
    var tryBtn = document.getElementById("btn-abstain-try");
    var metaEl = document.getElementById("analysis-meta");
    var reasonKey = "abstainReasonSparse";
    if (a.abstainReason === "speech") reasonKey = "abstainReasonSpeech";
    else if (a.abstainReason === "rubato") reasonKey = "abstainReasonRubato";
    else if (a.abstainReason === "weak-pulse") reasonKey = "abstainReasonWeak";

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
    var gNow = isFinite(gain) ? gain : micPreampGain;
    var pct = Math.max(4, Math.min(100, Math.round(Math.pow(Math.min(1, pk / 0.28), 0.46) * 100)));
    if (fill) fill.style.width = pct + "%";
    if (badge) badge.textContent = gNow.toFixed(1) + "×";
    /* Only warn 'quiet mic' when truly near-silent (<0.0016) OR still <0.0045 even after +22dB preamp boost! */
    var isTrulyQuiet = pk < 0.0016 || (pk < 0.0045 && gNow >= 12.0);
    if (isTrulyQuiet) {
      row.classList.add("is-low");
      if (lbl) lbl.textContent = t("micLow");
    } else if (pk > 0.78) {
      row.classList.add("is-hot");
      if (lbl) lbl.textContent = t("micHot");
    } else {
      row.classList.add("is-good");
      if (lbl) lbl.textContent = t("micGood");
    }
  }

  function getEffectiveLatencyMs() {
    if (typeof calibratedLatencyMs === "number" && isFinite(calibratedLatencyMs)) {
      return Math.max(15, Math.min(420, Math.round(calibratedLatencyMs)));
    }
    if (outputMode === "speaker" && typeof sessionMeasuredTauSec === "number" && isFinite(sessionMeasuredTauSec)) {
      return Math.max(25, Math.min(260, Math.round(sessionMeasuredTauSec * 1000)));
    }
    var presetMs = OUTPUT_PRESETS[outputMode] || 85;
    var outLat = (engine && engine.ctx && typeof engine.ctx.outputLatency === "number" && isFinite(engine.ctx.outputLatency))
      ? engine.ctx.outputLatency
      : 0;
    var baseLat = (engine && engine.ctx && typeof engine.ctx.baseLatency === "number" && isFinite(engine.ctx.baseLatency))
      ? engine.ctx.baseLatency
      : 0.012;
    var micBufSec = usingAudioWorklet ? (512 / Math.max(16000, captureSampleRate || 44100)) : (4096 / Math.max(16000, captureSampleRate || 44100));
    if (outLat > 0.015) {
      var hwMs = Math.round((outLat + baseLat + micBufSec) * 1000);
      var floorMs = outputMode === "bluetooth" ? 185 : (outputMode === "wired" ? 30 : 65);
      return Math.max(floorMs, Math.min(420, hwMs));
    }
    return presetMs;
  }

  function syncVisualLatency() {
    if (!engine || typeof engine.setVisualLatencySec !== "function") return;
    var totalMs = getEffectiveLatencyMs();
    /* Round-trip latency = tau_in + tau_out; visuals only need to wait for output-side speaker/Bluetooth delay
     * minus ~14ms screen refresh so LEDs & playhead hit at the exact audible instant! */
    var outFrac = outputMode === "bluetooth" ? 0.88 : (outputMode === "wired" ? 0.45 : 0.65);
    var visSec = Math.max(0, (totalMs * outFrac - 14) / 1000);
    engine.setVisualLatencySec(visSec);
  }

  function persistCalibratedLatencyMs(ms) {
    if (ms === null) {
      calibratedLatencyMs = null;
      try { window.localStorage.removeItem("pd_latency_ms"); } catch (_) {}
    } else {
      calibratedLatencyMs = Math.max(15, Math.min(420, Math.round(ms)));
      try { window.localStorage.setItem("pd_latency_ms", String(calibratedLatencyMs)); } catch (_) {}
    }
    updateCalibrationUI();
  }

  function updateCalibrationUI() {
    var ms = getEffectiveLatencyMs();
    syncVisualLatency();
    var pill = document.getElementById("tune-ms-pill");
    if (pill) pill.textContent = ms + "ms";
    var readout = document.getElementById("tune-latency-readout");
    if (readout) {
      readout.textContent = currentLang === "en" ? ("Offset " + ms + "ms") : ("補償 " + ms + "ms");
    }
    var btns = document.querySelectorAll(".out-mode-btn[data-outmode]");
    for (var i = 0; i < btns.length; i += 1) {
      var active = btns[i].getAttribute("data-outmode") === outputMode;
      btns[i].classList.toggle("is-active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
    var pingBtn = document.getElementById("btn-ping-cal");
    if (pingBtn) {
      pingBtn.classList.toggle("is-calibrating", isPingCalibrating);
      pingBtn.textContent = isPingCalibrating ? t("pingCalRunning") : t("pingCalBtn");
    }
    var tapBtn = document.getElementById("btn-tap-cal");
    if (tapBtn) {
      var activeTap = Boolean(tapCalState && tapCalState.active);
      tapBtn.classList.toggle("is-tapping", activeTap);
      tapBtn.textContent = activeTap
        ? t("tapCalRunning", { n: tapCalState.taps.length })
        : t("tapCalBtn");
    }
  }

  function setOutputMode(mode, applyLive) {
    if (!OUTPUT_PRESETS[mode]) return;
    var oldMs = getEffectiveLatencyMs();
    outputMode = mode;
    calibratedLatencyMs = null;
    sessionMeasuredTauSec = null;
    autoTauSamples = [];
    try {
      window.localStorage.setItem("pd_output_mode", mode);
      window.localStorage.removeItem("pd_latency_ms");
    } catch (_) {}
    var newMs = getEffectiveLatencyMs();
    updateCalibrationUI();
    if (applyLive && engine.isPlaying && Math.abs(newMs - oldMs) >= 5) {
      var deltaSec = -(newMs - oldMs) / 1000;
      engine.nudgePhase(deltaSec);
      if (isLiveFollowing && liveSync && engine.ctx) {
        liveSync.notifyExternalReset(engine.ctx.currentTime, { clearUserOffset: true });
      }
    }
    if (applyLive) {
      var nameZh = mode === "bluetooth" ? "藍牙" : (mode === "wired" ? "有線耳機" : "內建喇叭");
      var nameEn = mode === "bluetooth" ? "Bluetooth" : (mode === "wired" ? "Wired" : "Speaker");
      setStatus(currentLang === "en"
        ? ("Output set to " + nameEn + " (" + newMs + "ms latency offset saved).")
        : ("已切換為「" + nameZh + "」模式（延遲補償 " + newMs + "ms，已記憶）。"));
    }
  }

  function updateSyncScope(snap) {
    var scope = document.getElementById("sync-scope");
    var dot = document.getElementById("sync-meter-dot");
    var lbl = document.getElementById("sync-scope-label");
    if (!scope) return;
    if (!isLiveFollowing || !engine.isPlaying) {
      scope.hidden = true;
      scope.classList.remove("is-locked", "is-nudging", "is-off");
      return;
    }
    scope.hidden = false;
    scope.classList.remove("is-locked", "is-nudging", "is-off");

    var isEn = currentLang === "en";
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

    /* Sign physics: phaseErrMs = t_song - t_drum, so drumErrMs = -phaseErrMs (+ = drum LATE / right, - = drum EARLY / left) */
    var drumErrMs = -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
    var absMs = Math.abs(drumErrMs);
    var clamped = Math.max(-120, Math.min(120, drumErrMs));
    var pct = 50 + (clamped / 120) * 44; /* 6% .. 94% track span */
    if (dot) dot.style.left = pct.toFixed(1) + "%";

    if (absMs <= 20) {
      scope.classList.add("is-locked");
      if (lbl) lbl.textContent = isEn ? ("Locked ±" + absMs + "ms") : ("已貼齊 ±" + absMs + "ms");
    } else if (absMs <= 50) {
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
    if (!isLiveFollowing || !engine.isPlaying) {
      pill.hidden = true;
      pill.classList.remove("is-holding");
      return;
    }
    pill.hidden = false;
    if (!snap || snap.mode === "warming") {
      pill.classList.remove("is-holding");
      pill.textContent = currentLang === "en" ? "Live Sync · AEC" : "動態跟拍 · 消回音中";
      return;
    }
    if (snap.mode === "holding") {
      pill.classList.add("is-holding");
      pill.textContent = currentLang === "en" ? "Live Sync · Hold" : "動態跟拍 · 待機";
    } else {
      pill.classList.remove("is-holding");
      var drumErr = -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
      var sign = drumErr >= 0 ? "+" : "";
      pill.textContent = currentLang === "en"
        ? ("Live Sync · " + sign + drumErr + "ms")
        : ("動態跟拍 · " + sign + drumErr + "ms");
    }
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
    stageState.stepDurMs = Math.max(45, engine.getStepDurationSec() * 1000);
  }

  function renderBeatStrip() {
    var strip = document.getElementById("beat-strip");
    if (!strip || !selectedGroove) return;
    while (strip.firstChild) strip.removeChild(strip.firstChild);
    var beats = selectedGroove.beatsPerBar || 4;
    for (var i = 0; i < beats; i += 1) {
      var led = document.createElement("span");
      led.className = "beat-led" + (i === 0 ? " is-one" : "");
      led.setAttribute("data-beat-led", String(i));
      strip.appendChild(led);
    }
  }

  function ensureStageLoop() {
    if (!waveRaf) {
      waveRaf = window.requestAnimationFrame(drawStageFrame);
    }
  }

  function spawnStageRipple(nx, ny, strength, colorRgb) {
    stageState.ripples.push({
      nx: nx,
      ny: ny,
      r: 0.015,
      alpha: Math.min(0.95, 0.35 + strength * 0.6),
      rgb: colorRgb || getKitRgb(engine.kit)
    });
    if (stageState.ripples.length > 18) stageState.ripples.shift();
    ensureStageLoop();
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

    /* Live Phase-Sync Scope: flash amber DRUM LED strictly on audible drum beats! */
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

    /* Sculptural Beat-1 micro-thump on Tempo Dial & Active Section Pad */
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

    /* Feed Living 60fps Rhythm Stage */
    stageState.step = stepIndex;
    stageState.totalSteps = totalSteps || 16;
    stageState.lastStepMs = performance.now();
    stageState.stepDurMs = Math.max(45, engine.getStepDurationSec() * 1000);
    stageState.fillActive = Boolean(fillActive);
    if (meta) {
      var prevBar = stageState.barCount;
      stageState.barCount = meta.barCount || stageState.barCount;
      if (stepIndex === 0 || stageState.barCount !== prevBar || fillActive) {
        updateStageHud();
      }
      var nx = (stepIndex + 0.5) / stageState.totalSteps;
      if (meta.kick > 0) {
        stageState.kickPulse = Math.max(stageState.kickPulse, meta.kick);
        spawnStageRipple(nx, 0.89, meta.kick, getKitRgb(engine.kit));
      }
      if (meta.snare > 0) {
        stageState.snarePulse = Math.max(stageState.snarePulse, meta.snare);
        spawnStageRipple(nx, 0.64, meta.snare, [244, 239, 230]);
      }
      if (meta.rim > 0 || meta.tom > 0) {
        var rVal = Math.max(meta.rim || 0, meta.tom || 0);
        stageState.rimPulse = Math.max(stageState.rimPulse, rVal);
        if (rVal > 0.35) spawnStageRipple(nx, 0.39, rVal, engine.topperMode ? [87, 203, 152] : getKitRgb(engine.kit));
      }
      if (meta.hat > 0) {
        stageState.hatPulse = Math.max(stageState.hatPulse, meta.hat);
      }
      if (meta.crash > 0) {
        stageState.crashPulse = Math.max(stageState.crashPulse, meta.crash);
      }
    }
    ensureStageLoop();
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
    if (autoSwitchKit && groove.defaultKit) {
      setKitUI(groove.defaultKit, false);
    }
    renderBeatStrip();
    updateBpmDisplay();
    updateStageHud();
    renderMatchCards();
    renderCrateGrid();
    ensureStageLoop();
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
    updateStageHud();
    ensureStageLoop();
    if (previewTap && !engine.isPlaying) {
      engine.previewVoice("snare").catch(function () {});
      spawnStageRipple(0.5, 0.64, 0.8, getKitRgb(engine.kit));
    }
  }

  function setSectionUI(section) {
    engine.setSection(section);
    var pads = document.querySelectorAll("[data-section]");
    for (var i = 0; i < pads.length; i += 1) {
      var active = pads[i].getAttribute("data-section") === section;
      pads[i].classList.toggle("is-active", active);
      pads[i].setAttribute("aria-pressed", active ? "true" : "false");
    }
    updateStageHud();
    ensureStageLoop();
  }

  function setTopperUI(enabled, announce) {
    engine.setTopperMode(enabled);
    var btn = document.getElementById("btn-topper");
    if (btn) {
      btn.classList.toggle("is-active", engine.topperMode);
      btn.setAttribute("aria-pressed", engine.topperMode ? "true" : "false");
    }
    updateStageHud();
    updateTopperHint();
    ensureStageLoop();
    if (isLiveFollowing && liveSync && engine.ctx) {
      var wfAec = typeof liveSync.isWaveformAecActive === "function" && liveSync.isWaveformAecActive();
      if (!wfAec) liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
    }
    if (announce) {
      setStatus(t(engine.topperMode ? "statusTopperOn" : "statusTopperOff"));
    }
  }

  function setAutoFillUI(enabled, announce) {
    engine.setAutoFill(enabled);
    var btn = document.getElementById("btn-autofill");
    if (btn) {
      btn.classList.toggle("is-active", engine.autoFillEnabled);
      btn.setAttribute("aria-pressed", engine.autoFillEnabled ? "true" : "false");
    }
    updateStageHud();
    if (announce) {
      setStatus(t(engine.autoFillEnabled ? "statusAutoFillOn" : "statusAutoFillOff"));
    }
  }

  function setPlayUI(playing) {
    var btn = document.getElementById("btn-play");
    var lbl = document.getElementById("play-label");
    document.body.classList.toggle("is-playing", Boolean(playing));
    if (btn) btn.setAttribute("aria-pressed", playing ? "true" : "false");
    if (lbl) lbl.textContent = playing ? t("stopBtn") : t("playBtn");
    if (!playing) {
      stageState.step = -1;
      stageState.barCount = 0;
      stageState.fillActive = false;
      var leds = document.querySelectorAll("[data-beat-led]");
      for (var i = 0; i < leds.length; i += 1) leds[i].classList.remove("is-lit");
      var fillPad = document.getElementById("pad-fill");
      if (fillPad) fillPad.classList.remove("is-armed");
      var pD = document.getElementById("pulse-drum");
      var pM = document.getElementById("pulse-music");
      if (pD) pD.classList.remove("is-lit");
      if (pM) pM.classList.remove("is-lit");
      updateSyncPill(null);
    }
    updateStageHud();
    ensureStageLoop();
    syncWakeLock();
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
        kitPill.textContent = getKitLabel(g.defaultKit);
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
          /* Switch groove & showcase its signature kit if user hasn't manually overridden, or audition smoothly */
          selectGroove(g, true);
          if (!engine.isPlaying) {
            engine.start().then(function () {
              setPlayUI(true);
            });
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
    for (var i = 0; i < CRATE_TABS.length; i += 1) {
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
      })(CRATE_TABS[i]);
    }
  }

  function renderCrateGrid() {
    var grid = document.getElementById("crate-grid");
    var drawer = document.getElementById("all-grooves-drawer");
    if (!grid || !drawer || drawer.hidden) return;
    while (grid.firstChild) grid.removeChild(grid.firstChild);

    for (var i = 0; i < grooves.length; i += 1) {
      (function (g) {
        var cat = GROOVE_CATEGORY[g.id] || "acoustic";
        if (activeCrateCat !== "all" && cat !== activeCrateCat) return;
        var card = document.createElement("button");
        card.type = "button";
        card.className = "crate-item" + (selectedGroove && selectedGroove.id === g.id ? " is-selected" : "");
        card.setAttribute("data-groove-id", g.id);

        var top = document.createElement("div");
        top.className = "crate-item-top";
        var left = document.createElement("span");
        left.textContent = getKitLabel(g.defaultKit);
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
          /* Ensure groove appears in Top-3 if picked from crate, and audition with its dream kit! */
          var already = currentMatches.some(function (m) { return m.groove.id === g.id; });
          if (!already) {
            currentMatches = [{ groove: g, score: 1 }, currentMatches[0] || { groove: grooves[0], score: 0.9 }, currentMatches[1] || { groove: grooves[1], score: 0.85 }];
          }
          selectGroove(g, true);
          if (!engine.isPlaying) {
            engine.start(0.03, { allowCountIn: false }).then(function () {
              setPlayUI(true);
            });
          }
        });

        grid.appendChild(card);
      })(grooves[i]);
    }
  }

  /* ========================================================
   * LIVING 60FPS TACTILE RHYTHM STAGE RENDERER
   * ======================================================== */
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

  function drawStageFrame() {
    var canvas = document.getElementById("wave-canvas");
    if (!canvas) { waveRaf = 0; return; }
    var dim = resizeCanvasHiDPI(canvas);
    var ctx = canvas.getContext("2d");
    var w = dim.w;
    var h = dim.h;
    var dpr = dim.dpr;
    var rgb = getKitRgb(engine.kit);
    var rC = rgb[0], gC = rgb[1], bC = rgb[2];

    ctx.clearRect(0, 0, w, h);

    /* Decay live impulse envelopes smoothly */
    stageState.kickPulse *= 0.86;
    stageState.snarePulse *= 0.84;
    stageState.hatPulse *= 0.82;
    stageState.rimPulse *= 0.84;
    stageState.crashPulse *= 0.92;

    if (isListening) {
      /* === MODE 1: ORGANIC ACOUSTIC LISTENING RIBBON === */
      var peakAbs = 0;
      for (var p = 0; p < liveWaveData.length; p += 1) {
        var av = liveWaveData[p] < 0 ? -liveWaveData[p] : liveWaveData[p];
        if (av > peakAbs) peakAbs = av;
      }
      var visGain = peakAbs > 0.0008 ? Math.min(28.0, 0.80 / Math.max(0.012, peakAbs)) : 1.0;

      var cy = h * 0.36;
      var ampH = h * 0.23;

      /* Subtle horizon center line */
      ctx.strokeStyle = "rgba(244, 236, 224, 0.08)";
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(w, cy);
      ctx.stroke();

      /* Soft ambient bloom proportional to mic energy */
      var glowGrad = ctx.createRadialGradient(w * 0.5, cy, 4, w * 0.5, cy, w * 0.45);
      glowGrad.addColorStop(0, "rgba(238, 116, 89, " + Math.min(0.32, Math.tanh(peakAbs * visGain * 1.15) * 0.36).toFixed(3) + ")");
      glowGrad.addColorStop(1, "rgba(238, 116, 89, 0)");
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, w, h);

      /* Smooth quadratic ribbon waveform + translucent mirrored fill */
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

      /* Soft shadow echo curve */
      ctx.strokeStyle = "rgba(" + rC + "," + gC + "," + bC + ", 0.32)";
      ctx.lineWidth = 5 * dpr;
      ctx.stroke();

      waveRaf = window.requestAnimationFrame(drawStageFrame);
      return;
    }

    /* === MODE 2 & 3: LIVING 4-LANE STUDIO RHYTHM STAGE (PLAYING & STANDBY) === */
    var g = selectedGroove || grooves[0];
    var steps = (g && g.steps) ? g.steps : 16;
    var bpb = (g && g.beatsPerBar) ? g.beatsPerBar : 4;
    var spb = Math.max(1, Math.round(steps / bpb));
    var secKey = stageState.fillActive ? "fill" : (engine.section === "chorus" ? "chorus" : "verse");
    var bank = g ? g[secKey] : null;

    var padLeft = 42 * dpr;
    var padRight = 16 * dpr;
    var topY = 16 * dpr;
    var botY = h - 18 * dpr;
    var innerW = w - padLeft - padRight;
    var innerH = Math.max(40, botY - topY);
    var colW = innerW / steps;

    /* Ambient Kick + Crash Studio Bloom behind lanes */
    var bloomAmt = Math.min(0.32, stageState.kickPulse * 0.22 + stageState.crashPulse * 0.16);
    if (bloomAmt > 0.005) {
      var bgBloom = ctx.createRadialGradient(w * 0.5, botY, 6, w * 0.5, h * 0.65, w * 0.55);
      bgBloom.addColorStop(0, "rgba(" + rC + "," + gC + "," + bC + "," + bloomAmt.toFixed(3) + ")");
      bgBloom.addColorStop(1, "rgba(" + rC + "," + gC + "," + bC + ",0)");
      ctx.fillStyle = bgBloom;
      ctx.fillRect(0, 0, w, h);
    }

    /* Subtle beat column dividers */
    for (var s0 = 0; s0 < steps; s0 += 1) {
      if (s0 % spb === 0) {
        var bx = padLeft + s0 * colW;
        ctx.strokeStyle = s0 === 0 ? "rgba(244, 236, 224, 0.14)" : "rgba(244, 236, 224, 0.055)";
        ctx.lineWidth = dpr;
        ctx.beginPath();
        ctx.moveTo(bx, topY);
        ctx.lineTo(bx, botY);
        ctx.stroke();
      }
    }

    /* Smooth 60fps interpolated playhead sweep while playing */
    var playheadFrac = -1;
    if (engine.isPlaying && stageState.step >= 0) {
      var sinceStep = Math.max(0, performance.now() - stageState.lastStepMs);
      var subFrac = Math.min(0.99, sinceStep / Math.max(40, stageState.stepDurMs));
      playheadFrac = ((stageState.step + subFrac) % steps) / steps;
      var px = padLeft + playheadFrac * innerW;

      var beamGrad = ctx.createLinearGradient(px - 28 * dpr, 0, px + 6 * dpr, 0);
      beamGrad.addColorStop(0, "rgba(" + rC + "," + gC + "," + bC + ", 0)");
      beamGrad.addColorStop(0.85, "rgba(" + rC + "," + gC + "," + bC + ", 0.18)");
      beamGrad.addColorStop(1, "rgba(" + rC + "," + gC + "," + bC + ", 0.04)");
      ctx.fillStyle = beamGrad;
      ctx.fillRect(Math.max(padLeft, px - 28 * dpr), topY - 4 * dpr, 34 * dpr, innerH + 8 * dpr);

      ctx.strokeStyle = "rgba(" + rC + "," + gC + "," + bC + ", 0.72)";
      ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath();
      ctx.moveTo(px, topY - 4 * dpr);
      ctx.lineTo(px, botY + 4 * dpr);
      ctx.stroke();
    }

    /* 4 Tactile Percussion Lanes: Hat (top), Rim/Tom, Snare, Kick (bottom) */
    var isZh = currentLang !== "en";
    var laneDefs = [
      { key: "hat",   label: isZh ? "鈸" : "HAT", yFrac: 0.14, color: engine.topperMode ? [87, 203, 152] : [208, 201, 190], dimInTopper: false },
      { key: "rim",   label: isZh ? "邊" : "RIM", yFrac: 0.39, color: engine.topperMode ? [126, 227, 180] : [180, 174, 165], dimInTopper: false },
      { key: "snare", label: isZh ? "小" : "SNR", yFrac: 0.64, color: [244, 239, 230], dimInTopper: true },
      { key: "kick",  label: isZh ? "大" : "KIK", yFrac: 0.89, color: rgb, dimInTopper: true }
    ];

    ctx.font = "600 " + Math.round(9.5 * dpr) + "px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";

    for (var li = 0; li < laneDefs.length; li += 1) {
      var ld = laneDefs[li];
      var ly = topY + ld.yFrac * innerH;
      var lr = ld.color[0], lg = ld.color[1], lb = ld.color[2];
      var mutedLane = Boolean(engine.topperMode && ld.dimInTopper);

      /* Whisper-quiet hardware lane label on left margin */
      ctx.fillStyle = mutedLane ? "rgba(244, 236, 224, 0.14)" : "rgba(244, 236, 224, 0.34)";
      ctx.fillText(ld.label, padLeft - 10 * dpr, ly + 0.5 * dpr);

      /* Hairline lane guide */
      ctx.strokeStyle = mutedLane ? "rgba(244, 236, 224, 0.03)" : "rgba(244, 236, 224, 0.055)";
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
        var isCurStep = engine.isPlaying && stageState.step === si;

        if (vel <= 0.01) {
          /* Minimalist recessed step tick */
          ctx.fillStyle = "rgba(244, 236, 224, 0.09)";
          ctx.beginPath();
          ctx.arc(cx, ly, 1.5 * dpr, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        var alpha = mutedLane ? 0.12 : (isCurStep ? 1.0 : (0.30 + vel * 0.54));
        var radX = Math.min(colW * 0.34, (3.6 + vel * 4.6) * dpr);
        var radY = (ld.key === "kick" ? (3.2 + vel * 3.8) : (2.2 + vel * 2.8)) * dpr;
        if (isCurStep && !mutedLane) {
          radX *= 1.24;
          radY *= 1.28;
        }

        /* Sculpted rounded capsule note */
        ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + "," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(cx - radX, ly - radY, radX * 2, radY * 2, radY);
        } else {
          ctx.rect(cx - radX, ly - radY, radX * 2, radY * 2);
        }
        ctx.fill();

        if (isCurStep && !mutedLane) {
          ctx.fillStyle = "rgba(" + lr + "," + lg + "," + lb + ", 0.24)";
          ctx.beginPath();
          ctx.arc(cx, ly, radX * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    /* Expanding Acoustic Ripples (from hits & user stage taps) */
    for (var ri = stageState.ripples.length - 1; ri >= 0; ri -= 1) {
      var rp = stageState.ripples[ri];
      rp.r += 0.014;
      rp.alpha *= 0.89;
      if (rp.alpha < 0.025 || rp.r > 0.22) {
        stageState.ripples.splice(ri, 1);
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

    /* LiveSync Full-Duplex Mic Whisper + Real-Time Live Music Beat LED */
    if (isLiveFollowing && engine.isPlaying) {
      var tel = (liveSync && typeof liveSync.getVisualTelemetry === "function")
        ? liveSync.getVisualTelemetry()
        : null;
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

    var stillAlive = isListening || engine.isPlaying || stageState.ripples.length > 0 ||
      stageState.kickPulse > 0.02 || stageState.snarePulse > 0.02 || stageState.crashPulse > 0.02;
    if (stillAlive) {
      waveRaf = window.requestAnimationFrame(drawStageFrame);
    } else {
      waveRaf = 0;
    }
  }

  function cleanupMic() {
    if (micRefConnected && engine && engine.master && micProcessor) {
      try { engine.master.disconnect(micProcessor); } catch (_) {}
    }
    micRefConnected = false;
    if (micProcessor) {
      if (micProcessor.port) {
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
    autoTauSamples = [];
    streamSession = null;
    document.body.classList.remove("is-listening");
    if (liveSync) liveSync.reset();

    /* Restore iOS Safari AVAudioSession to full-volume playback (cures WebKit Bug #218012 earpiece ducking!) */
    setAudioSessionType("playback");

    var btn = document.getElementById("btn-listen");
    var lbl = document.getElementById("listen-label");
    if (btn) btn.classList.remove("is-recording");
    if (lbl) lbl.textContent = t("listenStart");
    updateLockMeter(false);
    updateSyncPill(null);
    ensureStageLoop();
    syncWakeLock();
  }

  function transitionMicToLiveFollow(ioLatSec) {
    /* Preserve quiet-room sensitivity (4.5x speaker / 10x headphones) instead of slashing to 1.35x;
     * live anti-clipping step-down in handleMicChunk protects PBFDAF if a loud speaker clips >0.88! */
    var liveCap = outputMode === "speaker" ? 4.5 : 10.0;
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
    autoTauSamples = [];
    document.body.classList.remove("is-listening");
    if (liveSync) liveSync.reset(ioLatSec);

    var btn = document.getElementById("btn-listen");
    var lbl = document.getElementById("listen-label");
    if (btn) btn.classList.remove("is-recording");
    if (lbl) lbl.textContent = t("listenStart");
    updateLockMeter(false);
    ensureStageLoop();
    updateSyncPill(null);
  }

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

  function estimateIoLatencySec() {
    var ms = getEffectiveLatencyMs();
    return Math.max(0.015, Math.min(0.42, ms / 1000));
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
        var engF = aF.engine;
        if (engF !== "beat-this-trinity-viterbi" && engF !== "beat-this-rubato-viterbi") return;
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
          var elapsedF = Math.max(0, (performance.now() - tailCapturedPerfMs) / 1000) + estimateIoLatencySec();
          var targetNextDown = barSecF > 0
            ? (((aF.nextDownbeatDelaySec - elapsedF) % barSecF) + barSecF) % barSecF
            : 0;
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

  function refineAndApplyLocked(stateObj, sessionRef, initialLagSec, isManualForce, tailCapturedPerfMs) {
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
        var totalLagSec = (initialLagSec || 0) + (performance.now() - tRef) / 1000;
        if (!isManualForce && btRes && btRes.analysis && btRes.analysis.isLikelySpeech && speechRetryCount < 2) {
          speechRetryCount += 1;
          isRefining = false;
          if (sessionRef && sessionRef.continueListening) sessionRef.continueListening(4.0, true);
          if (isListening) {
            var waitMsg = t("statusWaiting");
            setStatus(waitMsg);
            updateLockMeter(true, waitMsg, "-- BPM · 0%", 0);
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
          var activeSecNow = stateObj.activeSec || 0;
          if (!isManualForce && activeSecNow < 9.5 && (!isBT || spb < 1.15 || nBars < 2)) {
            isRefining = false;
            if (sessionRef && sessionRef.continueListening) sessionRef.continueListening(5.0, !usingAudioWorklet);
            if (isListening) {
              var bpmEl = document.getElementById("bpm-num");
              if (bpmEl) bpmEl.textContent = String(a.bpm);
              var pctCal = Math.min(92, Math.max(55, Math.round(50 + Math.max(0, spb) * 15)));
              var calMsg = t("statusConverging", { bpm: a.bpm, meter: a.meter, pct: pctCal });
              setStatus(calMsg);
              updateLockMeter(true, calMsg, "~" + a.bpm + " BPM (" + a.meter + ") · " + pctCal + "%", pctCal);
            }
            return;
          }
          if (isBT) stateObj.result = btRes;
        }
        isRefining = false;
        var myGen = applyLockedResult(stateObj, totalLagSec, capMs);
        if (cleanTailCopy && myGen) {
          scheduleLiveTrinityRefinement(cleanTailCopy, cleanTailSr, myGen, capMs);
        }
      }).catch(function () {
        isRefining = false;
        applyLockedResult(stateObj, initialLagSec, capMs);
      });
      return;
    }
    applyLockedResult(stateObj, initialLagSec, capMs);
  }

  function applyLockedResult(stateObj, computeLagSec, tailCapturedPerfMs) {
    var myGen = ++refineGen;
    var ioLatSec = estimateIoLatencySec();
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

    if (canKeepMicForSync) {
      transitionMicToLiveFollow(ioLatSec);
    } else {
      cleanupMic();
    }

    hideAbstainCard();
    detectedStyle = a.style || null;
    currentMatches = result.matches;
    engine.setBpm(a.rawBpm || a.bpm, { foldOctave: true });
    selectGroove(currentMatches[0].groove, true);
    updateTopperHint();
    var statusKey = tier === "medium" ? "statusMatchedMedium" : "statusMatched";
    setStatus(
      t(statusKey, {
        bpm: engine.bpm,
        meter: a.meter,
        rel: rel,
        sec: stateObj.activeSec.toFixed(1)
      })
    );

    var rawNextDown = typeof a.nextDownbeatDelaySec === "number" ? a.nextDownbeatDelaySec : 0;
    var effBpm = Math.max(50, engine.exactBpm || engine.bpm);
    var beatSec = 60.0 / effBpm;
    var gSteps = (selectedGroove && selectedGroove.steps) ? selectedGroove.steps : 16;
    var bpb = (selectedGroove && selectedGroove.beatsPerBar) ? selectedGroove.beatsPerBar : (a.meter === "6/8" ? 2 : (a.meter === "3/4" ? 3 : 4));
    var barSec = beatSec * bpb;
    var exactLagSec = (tailCapturedPerfMs && tailCapturedPerfMs > 0)
      ? Math.max(0, (performance.now() - tailCapturedPerfMs) / 1000)
      : Math.max(0, computeLagSec || 0);
    var nextDown = barSec > 0
      ? (((rawNextDown - exactLagSec - ioLatSec) % barSec) + barSec) % barSec
      : 0;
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
      updateSyncPill(null);
    });
    return myGen;
  }

  function finishListeningAndMatch() {
    if (isRefining) return;
    var session = streamSession;
    if (!session) {
      cleanupMic();
      return;
    }
    var t0 = performance.now();
    var capMs = lastChunkPerfMs || t0;
    var finalState = session.forceFinalize();
    refineAndApplyLocked(finalState, session, (performance.now() - t0) / 1000, true, capMs);
  }

  function startListening() {
    if (isStartingMic) return;
    if (isListening) {
      finishListeningAndMatch();
      return;
    }
    cancelTapCalibration(false);
    if (isLiveFollowing) {
      cleanupMic();
    }
    speechRetryCount = 0;
    hideAbstainCard();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus(t("statusMicError"));
      return;
    }

    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }

    isStartingMic = true;
    setAudioSessionType("play-and-record");
    var streamPromise = navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    }).catch(function (err) {
      if (err && (err.name === "NotAllowedError" || err.name === "SecurityError" || err.name === "NotFoundError")) {
        throw err;
      }
      return navigator.mediaDevices.getUserMedia({ audio: true });
    });

    var ctxWorkletPromise = engine.ensureContext().then(function () {
      bindAudioContextResilience();
      if (engine.ctx && engine.ctx.audioWorklet && typeof AudioWorkletNode === "function") {
        if (micWorkletCtx === engine.ctx) return true;
        return engine.ctx.audioWorklet.addModule("./mic-worklet.js?v=26.1").then(function () {
          micWorkletCtx = engine.ctx;
          return true;
        }).catch(function () {
          return false;
        });
      }
      return false;
    });

    Promise.all([ctxWorkletPromise, streamPromise]).then(function (pair) {
      var useWorklet = pair[0];
      var stream = pair[1];
      usingAudioWorklet = Boolean(useWorklet);
      micStream = stream;
      captureSampleRate = engine.ctx.sampleRate || 44100;
      lastChunkPerfMs = performance.now();
      streamSession = window.PocketAnalyzer.createStreamSession(captureSampleRate, grooves);

      /* CUJ-9 Resilience: handle OS mic track death (AirPods disconnect / phone call / app switch) gracefully! */
      var audioTracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
      if (audioTracks.length && audioTracks[0]) {
        audioTracks[0].onended = function () {
          if (micStream !== stream) return;
          var wasPlaying = Boolean(isLiveFollowing && engine.isPlaying);
          cleanupMic();
          setStatus(t(wasPlaying ? "statusMicEndedPlaying" : "statusMicEndedListening"));
        };
      }

      micPreampGain = 4.0;
      micSmoothPeak = 0;
      liveClipStreak = 0;
      lastAgcPerfMs = performance.now();

      function handleMicChunk(chunk, refChunk, hwEndTimeSec) {
        var step = Math.max(1, Math.floor(chunk.length / liveWaveData.length));
        var chunkPeak = 0;
        for (var c = 0; c < chunk.length; c += 1) {
          var av = chunk[c] < 0 ? -chunk[c] : chunk[c];
          if (av > chunkPeak) chunkPeak = av;
        }
        for (var i = 0; i < liveWaveData.length; i += 1) {
          liveWaveData[i] = chunk[i * step] || 0;
        }
        /* Sample-rate & chunk-size-invariant fast-attack / 1.4s musical slow-release peak envelope:
         * prevents 512-sample (11.6ms) AudioWorklet chunks from collapsing to 0 between beats and
         * falsely triggering '收音偏小' or pumping micPreampGain! */
        var chunkDurSec = chunk.length / Math.max(8000, captureSampleRate || 44100);
        if (chunkPeak > micSmoothPeak) {
          micSmoothPeak = micSmoothPeak * 0.45 + chunkPeak * 0.55;
        } else {
          var relA = Math.exp(-chunkDurSec / 1.40);
          micSmoothPeak = micSmoothPeak * relA + chunkPeak * (1.0 - relA);
        }

        if (isLiveFollowing && liveSync && engine.isPlaying && engine.ctx) {
          var nowAudio = (typeof hwEndTimeSec === "number" && isFinite(hwEndTimeSec))
            ? hwEndTimeSec
            : engine.ctx.currentTime;
          /* Automatic anti-clipping step-down: protects PBFDAF ERLE if loud speaker bursts clip >0.88,
           * while keeping full quiet-room sensitivity whenever the mic is NOT clipping! */
          if (chunkPeak > 0.88 && micPreampNode && micPreampGain > 1.05) {
            liveClipStreak += 1;
            if (liveClipStreak >= 2) {
              liveClipStreak = 0;
              micPreampGain = Math.max(1.0, micPreampGain * 0.62);
              try {
                var tc = engine.ctx.currentTime;
                micPreampNode.gain.cancelScheduledValues(tc);
                micPreampNode.gain.setValueAtTime(micPreampNode.gain.value, tc);
                micPreampNode.gain.linearRampToValueAtTime(micPreampGain, tc + 0.035);
              } catch (_) {}
              liveSync.notifyExternalReset(nowAudio, { clearAecWeights: true });
            }
          } else {
            liveClipStreak = 0;
          }
          if (refChunk && typeof liveSync.pushStereoChunk === "function") {
            liveSync.pushStereoChunk(chunk, refChunk, captureSampleRate, nowAudio);
          } else {
            liveSync.pushMicChunk(chunk, captureSampleRate, nowAudio);
          }
          var snap = liveSync.evaluate(engine, nowAudio);
          if (snap) {
            updateSyncPill(snap);
            if (snap.bpmAdjusted) updateBpmDisplay();
            if (snap.mode === "speaker-aec" && snap.echoCorr >= 0.48 && snap.tauMs >= 20 && snap.tauMs <= 420) {
              sessionMeasuredTauSec = snap.tauMs / 1000;
              if (calibratedLatencyMs === null && outputMode === "speaker") {
                updateCalibrationUI();
                /* CUJ-10 Auto-Persist: once 3 high-confidence LiveSync measurements agree within ±10ms,
                 * remember this device's true speaker latency so future songs land dead-on from Beat 1! */
                if (snap.echoCorr >= 0.55) {
                  autoTauSamples.push(snap.tauMs);
                  if (autoTauSamples.length > 3) autoTauSamples.shift();
                  if (autoTauSamples.length === 3) {
                    var sSorted = autoTauSamples.slice().sort(function (a, b) { return a - b; });
                    if (sSorted[2] - sSorted[0] <= 10) {
                      persistCalibratedLatencyMs(sSorted[1]);
                    }
                  }
                }
              }
            }
          }
          return;
        }
        if (!isListening || !streamSession) return;
        lastChunkPerfMs = performance.now();

        /* Responsive quiet-room linear preamp auto-lift while listening (4.0x..18.0x -> +25dB for raw OS mics!) */
        if (micPreampNode && engine.ctx && (lastChunkPerfMs - lastAgcPerfMs) >= 120) {
          lastAgcPerfMs = lastChunkPerfMs;
          var nextG = micPreampGain;
          if (micSmoothPeak > 0.00018 && micSmoothPeak < 0.11 && micPreampGain < 18.0) {
            nextG = Math.min(18.0, micPreampGain * 1.28);
          } else if (chunkPeak > 0.68 && micPreampGain > 1.0) {
            nextG = Math.max(1.0, micPreampGain * 0.72);
          }
          if (Math.abs(nextG - micPreampGain) > 0.04) {
            micPreampGain = nextG;
            try { micPreampNode.gain.setTargetAtTime(micPreampGain, engine.ctx.currentTime, 0.035); } catch (_) {}
          }
          updateMicMeter(micSmoothPeak, micPreampGain);
        }

        if (isRefining) {
          streamSession.pushChunk(chunk, { bufferOnly: true });
          return;
        }

        var t0 = performance.now();
        var capMs = lastChunkPerfMs;
        var upd = streamSession.pushChunk(chunk);
        var computeLagSec = (performance.now() - t0) / 1000;
        if (!upd) return;

        if (upd.phase === "waiting") {
          var waitMsg = t("statusWaiting");
          setStatus(waitMsg);
          updateLockMeter(true, waitMsg, "-- BPM · 0%", 0);
        } else if (upd.shouldAutoLock) {
          refineAndApplyLocked(upd, streamSession, computeLagSec, false, capMs);
        } else if (upd.phase === "converging" && upd.liveBpm) {
          var liveBpmEl = document.getElementById("bpm-num");
          if (liveBpmEl) liveBpmEl.textContent = String(upd.liveBpm);
          var convMsg = t("statusConverging", {
            bpm: upd.liveBpm,
            meter: upd.liveMeter || "4/4",
            pct: upd.stabilityPct
          });
          setStatus(convMsg);
          updateLockMeter(
            true,
            convMsg,
            upd.liveBpm + " BPM (" + (upd.liveMeter || "4/4") + ") · " + upd.stabilityPct + "%",
            upd.stabilityPct
          );
        } else {
          var trackMsg = t("statusTracking", { sec: upd.activeSec.toFixed(1) });
          setStatus(trackMsg);
          updateLockMeter(
            true,
            trackMsg,
            (upd.liveBpm ? ("~" + upd.liveBpm + " BPM") : "-- BPM") + " · " + upd.stabilityPct + "%",
            upd.stabilityPct
          );
        }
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
          if (d.pcm) handleMicChunk(d.pcm, d.ref || null, d.endTime);
          else handleMicChunk(d, null, null);
        };
      } else {
        micProcessor = engine.ctx.createScriptProcessor(4096, 1, 1);
        micProcessor.onaudioprocess = function (ev) {
          handleMicChunk(new Float32Array(ev.inputBuffer.getChannelData(0)), null, null);
        };
      }

      micSource.connect(micPreampNode);
      micPreampNode.connect(micProcessor, 0, 0);
      if (useWorklet && engine.master) {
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

      var initWait = t("statusWaiting");
      setStatus(initWait);
      updateLockMeter(true, initWait, "-- BPM · 0%", 0);
      updateMicMeter(0.02, micPreampGain);
      ensureStageLoop();
      syncWakeLock();
    }).catch(function () {
      cleanupMic();
      setStatus(t("statusMicError"));
    });
  }

  function runAcousticPingCalibration() {
    if (isPingCalibrating || isStartingMic) return;
    cancelTapCalibration(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus(t("statusMicError"));
      return;
    }
    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }
    cleanupMic();
    isPingCalibrating = true;
    updateCalibrationUI();
    setStatus(currentLang === "en"
      ? "Measuring speaker-to-mic latency (3 crisp woodblock pings, ~1.4s)…"
      : "正在發出 3 聲清脆木魚聲實測本機喇叭延遲（約 1.4 秒，請保持安靜）…");

    setAudioSessionType("play-and-record");
    var streamP = navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    }).catch(function (err) {
      if (err && (err.name === "NotAllowedError" || err.name === "SecurityError" || err.name === "NotFoundError")) throw err;
      return navigator.mediaDevices.getUserMedia({ audio: true });
    });

    var ctxP = engine.ensureContext().then(function () {
      bindAudioContextResilience();
      if (engine.ctx && engine.ctx.audioWorklet && typeof AudioWorkletNode === "function") {
        if (micWorkletCtx === engine.ctx) return true;
        return engine.ctx.audioWorklet.addModule("./mic-worklet.js?v=26.1").then(function () {
          micWorkletCtx = engine.ctx;
          return true;
        }).catch(function () { return false; });
      }
      return false;
    });

    Promise.all([ctxP, streamP]).then(function (pair) {
      var useWorklet = pair[0];
      var stream = pair[1];
      var ctx = engine.ctx;
      var sr = ctx.sampleRate || 44100;
      var chunks = [];
      var totalSamp = 0;
      var firstStartSec = null;

      var src = ctx.createMediaStreamSource(stream);
      var silent = ctx.createGain();
      silent.gain.value = 0;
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

      /* Schedule 3 short crisp woodblock pings spaced 420ms apart (zero overlap up to 400ms Bluetooth!) */
      var t0 = ctx.currentTime + 0.14;
      var pingTimes = [t0, t0 + 0.42, t0 + 0.84];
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
        g.connect(ctx.destination);
        osc.start(tp);
        osc.stop(tp + 0.018);
      }

      window.setTimeout(function () {
        try { if (proc.port) proc.port.onmessage = null; } catch (_) {}
        try { proc.disconnect(); } catch (_) {}
        try { src.disconnect(); } catch (_) {}
        try { silent.disconnect(); } catch (_) {}
        var tracks = stream.getTracks();
        for (var ti = 0; ti < tracks.length; ti += 1) tracks[ti].stop();
        setAudioSessionType("playback");

        isPingCalibrating = false;

        if (firstStartSec === null || totalSamp < sr * 0.8) {
          updateCalibrationUI();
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

        var minLagF = Math.round(0.015 / (hop / sr));
        var maxLagF = Math.round(0.400 / (hop / sr));
        var span = maxLagF - minLagF + 1;
        var stack = new Float32Array(span);
        var validPings = 0;
        for (var p2 = 0; p2 < pingTimes.length; p2 += 1) {
          var fBase = Math.round((pingTimes[p2] - firstStartSec) / (hop / sr));
          if (fBase < 0 || fBase + maxLagF >= nEnv) continue;
          validPings += 1;
          for (var li = 0; li < span; li += 1) {
            stack[li] += env[fBase + minLagF + li];
          }
        }

        var bestIdx = 0;
        var bestVal = -1;
        var sorted = Array.prototype.slice.call(stack).sort(function (a, b) { return a - b; });
        var med = sorted[Math.floor(sorted.length * 0.5)] || 1e-6;
        for (var si = 0; si < span; si += 1) {
          if (stack[si] > bestVal) {
            bestVal = stack[si];
            bestIdx = si;
          }
        }
        /* Walk back to the sharp leading edge of the click (first frame >= 45% of peak within -8ms) */
        var onsetIdx = bestIdx;
        for (var bk = Math.max(0, bestIdx - 4); bk <= bestIdx; bk += 1) {
          if (stack[bk] >= bestVal * 0.45) {
            onsetIdx = bk;
            break;
          }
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

        if (validPings >= 2 && snr >= 4.2 && consistentHits >= 2) {
          var measuredMs = Math.max(15, Math.min(420, Math.round((minLagF + onsetIdx) * (hop / sr) * 1000)));
          outputMode = measuredMs >= 155 ? "bluetooth" : "speaker";
          try { window.localStorage.setItem("pd_output_mode", outputMode); } catch (_) {}
          persistCalibratedLatencyMs(measuredMs);
          setStatus(currentLang === "en"
            ? ("Calibrated true round-trip latency: " + measuredMs + "ms (saved for all future songs!).")
            : ("實測完成！本機真實延遲為 " + measuredMs + "ms（已記憶，之後每首歌開打直接對準拍點！）"));
        } else {
          updateCalibrationUI();
          setStatus(currentLang === "en"
            ? "Mic couldn't hear the pings (wearing headphones?). Try '8-Tap Cal' next to it — works on AirPods & Bluetooth!"
            : "麥克風聽不到測試音（可能正戴著耳機）。改點旁邊「聽拍敲 8 下」，戴藍牙／AirPods 一樣精準校準！");
        }
      }, 1420);
    }).catch(function () {
      setAudioSessionType("playback");
      isPingCalibrating = false;
      updateCalibrationUI();
      setStatus(t("statusMicError"));
    });
  }

  /* CUJ-2 Industry-Standard Rhythm-Game 8-Tap Headphone/Bluetooth Latency Calibrator:
   * Plays 8 steady clicks at 100 BPM; user taps on the beat -> trimmed median(t_tap - t_click)
   * directly measures Bluetooth/AirPods/wired headphone output latency (±10ms) without needing mic echo! */
  function cancelTapCalibration(announce) {
    if (!tapCalState) return;
    if (tapCalState.timers) {
      for (var i = 0; i < tapCalState.timers.length; i += 1) window.clearTimeout(tapCalState.timers[i]);
    }
    if (tapCalState.endTimer) window.clearTimeout(tapCalState.endTimer);
    tapCalState = null;
    var tapBtn = document.getElementById("btn-tap-cal");
    if (tapBtn) tapBtn.classList.remove("is-tapping", "is-pulse");
    updateCalibrationUI();
    if (announce) {
      setStatus(currentLang === "en" ? "8-Tap calibration canceled." : "已取消聽拍校準。");
    }
  }

  function finishTapCalibration() {
    var st = tapCalState;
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
        /* Valid headphone/Bluetooth output latency spans -90ms (anticipation) to +460ms (heavy BT) */
        if (d >= -0.090 && d <= 0.460) {
          if (bestD === null || Math.abs(d - 0.14) < Math.abs(bestD - 0.14)) {
            bestD = d;
          }
        }
      }
      if (bestD !== null) diffs.push(bestD * 1000);
    }

    /* Drop first warmup tap when >= 5 valid taps collected */
    if (diffs.length >= 5) diffs.shift();
    if (diffs.length >= 4) {
      diffs.sort(function (a, b) { return a - b; });
      /* Trimmed median (average middle 2 if even) */
      var mid = diffs.length >> 1;
      var medMs = (diffs.length % 2 === 1) ? diffs[mid] : 0.5 * (diffs[mid - 1] + diffs[mid]);
      var measuredMs = Math.max(15, Math.min(420, Math.round(medMs)));
      outputMode = measuredMs >= 150 ? "bluetooth" : (measuredMs <= 65 ? "wired" : "speaker");
      try { window.localStorage.setItem("pd_output_mode", outputMode); } catch (_) {}
      persistCalibratedLatencyMs(measuredMs);
      setStatus(currentLang === "en"
        ? ("8-Tap calibration locked: " + measuredMs + "ms (" + outputMode + ", saved for all future songs!).")
        : ("聽拍校準完成！已測得延遲 " + measuredMs + "ms（已自動套用並記憶，戴耳機／藍牙開打直接對拍！）"));
    } else {
      setStatus(currentLang === "en"
        ? "Need at least 4 taps on the beat — tap '8-Tap Cal' again and tap along with the clicks!"
        : "有效敲擊不足 4 下，請再按一次「聽拍敲 8 下」並跟著木魚聲連敲 8 下。");
    }
  }

  function handleTapCalPress() {
    if (!tapCalState || !tapCalState.active || !engine.ctx) return false;
    var tNow = engine.ctx.currentTime;
    /* Ignore accidental ultra-fast double-clicks (<220ms) */
    if (tapCalState.taps.length && (tNow - tapCalState.taps[tapCalState.taps.length - 1]) < 0.22) {
      return true;
    }
    tapCalState.taps.push(tNow);
    spawnStageRipple(0.5, 0.5, 0.72, getKitRgb(engine.kit));
    updateCalibrationUI();
    if (tapCalState.taps.length >= 8) {
      finishTapCalibration();
    }
    return true;
  }

  function runTapCalibration() {
    if (tapCalState && tapCalState.active) {
      handleTapCalPress();
      return;
    }
    if (isPingCalibrating || isStartingMic) return;
    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }
    cleanupMic();
    setAudioSessionType("playback");

    engine.ensureContext().then(function () {
      bindAudioContextResilience();
      var ctx = engine.ctx;
      var beatSec = 0.60; /* Crisp steady 100 BPM */
      var t0 = ctx.currentTime + 0.45;
      var clicks = [];
      var timers = [];
      var tapBtn = document.getElementById("btn-tap-cal");

      for (var k = 0; k < 8; k += 1) {
        var tk = t0 + k * beatSec;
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
        g.connect(ctx.destination);
        osc.start(tk);
        osc.stop(tk + 0.028);

        (function (delayMs) {
          timers.push(window.setTimeout(function () {
            if (!tapCalState || !tapCalState.active || !tapBtn) return;
            tapBtn.classList.add("is-pulse");
            window.setTimeout(function () {
              if (tapBtn) tapBtn.classList.remove("is-pulse");
            }, 130);
          }, Math.max(0, delayMs)));
        })(Math.round((tk - ctx.currentTime) * 1000));
      }

      var endTimer = window.setTimeout(function () {
        finishTapCalibration();
      }, Math.round(((t0 + 8 * beatSec + 0.55) - ctx.currentTime) * 1000));

      tapCalState = {
        active: true,
        clickTimes: clicks,
        taps: [],
        timers: timers,
        endTimer: endTimer
      };
      updateCalibrationUI();
      setStatus(currentLang === "en"
        ? "Listen to the 8 clicks and tap this button (or press Space) right on each beat!"
        : "請聽耳機裡的 8 聲木魚拍，跟著拍子連點「跟著拍敲」按鈕（或按空白鍵）8 下！");
    }).catch(function () {});
  }

  function handleTap() {
    hideAbstainCard();
    var now = performance.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2200) {
      tapTimes = [];
    }
    tapTimes.push(now);
    if (tapTimes.length > 8) tapTimes.shift();

    spawnStageRipple(0.5, 0.6, 0.7, getKitRgb(engine.kit));

    if (tapTimes.length < 4) {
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
  }

  function shareCurrentJam() {
    var gName = (selectedGroove && selectedGroove.name && selectedGroove.name[currentLang]) || "Groove";
    var kName = getKitLabel(engine.kit);
    var url = "https://ohwhatif.com/nodrummer/";
    var text = currentLang === "en"
      ? ("Jamming with Pocket Drummer: " + engine.bpm + " BPM · " + gName + " (" + kName + (engine.topperMode ? " · Topper" : "") + ") 🥁 " + url)
      : ("我用《Pocket Drummer》配出這組鼓點：" + engine.bpm + " BPM · " + gName + "（" + kName + (engine.topperMode ? " · 加味模式" : "") + "）🥁 " + url);
    if (navigator.share) {
      navigator.share({ title: "Pocket Drummer", text: text, url: url }).catch(function () {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        setStatus(t("statusShareCopied"));
      }).catch(function () {
        setStatus(text);
      });
    } else {
      setStatus(text);
    }
  }

  function applyLang(lang) {
    currentLang = COPY[lang] ? lang : "zh-Hant";
    document.documentElement.lang = currentLang;

    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i += 1) {
      var k = nodes[i].getAttribute("data-i18n");
      if (k && COPY[currentLang][k]) {
        nodes[i].textContent = COPY[currentLang][k];
      }
    }

    var btns = document.querySelectorAll("[data-lang]");
    for (var j = 0; j < btns.length; j += 1) {
      btns[j].setAttribute(
        "aria-pressed",
        btns[j].getAttribute("data-lang") === currentLang ? "true" : "false"
      );
    }

    var drawer = document.getElementById("all-grooves-drawer");
    var crateToggle = document.getElementById("btn-all-grooves");
    if (crateToggle && drawer) {
      var sp = crateToggle.querySelector("[data-i18n]");
      if (sp) sp.textContent = drawer.hidden ? t("allGroovesBtn") : t("allGroovesClose");
    }

    setPlayUI(engine.isPlaying);
    updateStageHud();
    renderMatchCards();
    renderCrateFilters();
    renderCrateGrid();
    updateBpmDisplay();
    updateEngineStatusUI();
    updateCalibrationUI();
    if (pendingAbstainResult) {
      showAbstainCard(pendingAbstainResult);
    }
  }

  function init() {
    currentMatches = [
      { groove: grooves[0], score: 1 },
      { groove: grooves[1], score: 0.9 },
      { groove: grooves[2], score: 0.85 }
    ];

    engine.onStepCallback = highlightBeat;
    engine.onHitCallback = function (audioTimeSec, energy, meta) {
      if (isLiveFollowing && liveSync) liveSync.recordDrumEvent(audioTimeSec, energy, meta);
    };
    selectGroove(grooves[0], true);
    applyLang(detectLang());
    ensureStageLoop();

    window.addEventListener("resize", ensureStageLoop);

    document.addEventListener("visibilitychange", function () {
      syncWakeLock();
      if (document.visibilityState === "visible" && engine.isPlaying && engine.ctx) {
        if (engine.ctx.state === "suspended" || engine.ctx.state === "interrupted") {
          engine.ctx.resume().catch(function () {});
        }
      }
    });

    /* Interactive Stage Canvas: Tap ANY step cell to sculpt & audition beats live! */
    var stageCanvas = document.getElementById("wave-canvas");
    if (stageCanvas) {
      stageCanvas.addEventListener("pointerdown", function (ev) {
        if (isListening) return;
        var rect = stageCanvas.getBoundingClientRect();
        var cssW = Math.max(1, rect.width);
        var cssH = Math.max(1, rect.height);
        var xCss = ev.clientX - rect.left;
        var yCss = ev.clientY - rect.top;

        var padLeftCss = 42;
        var padRightCss = 16;
        var topYCss = 16;
        var botYCss = cssH - 18;
        var innerW = Math.max(1, cssW - padLeftCss - padRightCss);
        var innerH = Math.max(20, botYCss - topYCss);

        var ny = Math.max(0, Math.min(1, (yCss - topYCss) / innerH));
        var lanes = [
          { key: "hat",   yFrac: 0.14, rgb: [208, 201, 190] },
          { key: "rim",   yFrac: 0.39, rgb: getKitRgb(engine.kit) },
          { key: "snare", yFrac: 0.64, rgb: [244, 239, 230] },
          { key: "kick",  yFrac: 0.89, rgb: getKitRgb(engine.kit) }
        ];
        var bestLane = lanes[3];
        var bestDist = 99;
        for (var li = 0; li < lanes.length; li += 1) {
          var d = Math.abs(ny - lanes[li].yFrac);
          if (d < bestDist) { bestDist = d; bestLane = lanes[li]; }
        }

        if (xCss < padLeftCss) {
          /* Left label column tap: pure voice audition! */
          engine.previewVoice(bestLane.key).catch(function () {});
          spawnStageRipple(0.02, bestLane.yFrac, 0.85, bestLane.rgb);
          return;
        }

        var g = selectedGroove || grooves[0];
        var steps = (g && g.steps) ? g.steps : 16;
        var nx = Math.max(0, Math.min(0.999, (xCss - padLeftCss) / innerW));
        var stepIdx = Math.floor(nx * steps);
        var newVel = engine.toggleStepOverride(bestLane.key, stepIdx);
        var cellNx = (stepIdx + 0.5) / steps;
        if (newVel > 0) {
          engine.previewVoice(bestLane.key).catch(function () {});
          spawnStageRipple(cellNx, bestLane.yFrac, 0.9, bestLane.rgb);
        } else {
          spawnStageRipple(cellNx, bestLane.yFrac, 0.32, [166, 159, 149]);
        }
        updateStageHud();
        ensureStageLoop();
      });
    }

    var resetEditsBtn = document.getElementById("btn-reset-edits");
    if (resetEditsBtn) {
      resetEditsBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        engine.clearStepOverrides();
        updateStageHud();
        ensureStageLoop();
      });
    }

    /* Sculptural Pointer-Drag Tempo Encoder (#bpm-dial) */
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
        var delta = (ev.clientX - dragStartX) - (ev.clientY - dragStartY);
        var nextBpm = Math.round(dragStartBpm + delta / 4);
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
    if (window.PocketBeatThis && window.PocketBeatThis.loadFromUrl) {
      window.PocketBeatThis.loadFromUrl("./models/beat-this-small0-int8.onnx", {
        wasmPaths: "./vendor/",
        modelName: "beat-this-small0-int8"
      }).then(function (ok) {
        if (ok && window.PocketBeatThis.loadEnsembleUrls) {
          var lowMem = (typeof navigator !== "undefined" && navigator.deviceMemory && navigator.deviceMemory <= 4);
          var extraSeeds = lowMem
            ? ["./models/beat-this-small1-int8.onnx"]
            : ["./models/beat-this-small1-int8.onnx", "./models/beat-this-small2-int8.onnx"];
          setTimeout(function () {
            window.PocketBeatThis.loadEnsembleUrls(extraSeeds, {
              shouldPause: function () { return isListening || isStartingMic || isRefining; }
            });
          }, 1200);
        }
      });
    }

    var langBtns = document.querySelectorAll("[data-lang]");
    for (var i = 0; i < langBtns.length; i += 1) {
      langBtns[i].addEventListener("click", function (ev) {
        applyLang(ev.currentTarget.getAttribute("data-lang"));
      });
    }

    var shareBtn = document.getElementById("btn-share");
    if (shareBtn) shareBtn.addEventListener("click", shareCurrentJam);

    document.getElementById("btn-listen").addEventListener("click", startListening);
    document.getElementById("btn-tap").addEventListener("click", handleTap);

    /* Collapsible 25-Groove Studio Crate toggle */
    var crateBtn = document.getElementById("btn-all-grooves");
    var crateDrawer = document.getElementById("all-grooves-drawer");
    if (crateBtn && crateDrawer) {
      crateBtn.addEventListener("click", function () {
        var opening = crateDrawer.hidden;
        crateDrawer.hidden = !opening;
        crateBtn.setAttribute("aria-expanded", opening ? "true" : "false");
        var lbl = crateBtn.querySelector("[data-i18n]");
        if (lbl) lbl.textContent = opening ? t("allGroovesClose") : t("allGroovesBtn");
        if (opening) {
          renderCrateFilters();
          renderCrateGrid();
        }
      });
    }

    /* Progressive Timing & Phase Calibration Tray toggle */
    var tuneBtn = document.getElementById("btn-tune-drawer");
    var tuneTray = document.getElementById("tune-tray");
    if (tuneBtn && tuneTray) {
      tuneBtn.addEventListener("click", function () {
        var opening = tuneTray.hidden;
        tuneTray.hidden = !opening;
        tuneBtn.setAttribute("aria-expanded", opening ? "true" : "false");
      });
    }

    /* Contextual Topper Suggest Chip */
    var topperHint = document.getElementById("topper-hint");
    if (topperHint) {
      topperHint.addEventListener("click", function () {
        setTopperUI(true, true);
      });
    }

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
        refineGen += 1;
        currentMatches = res.matches;
        engine.setBpm(res.analysis.bpm, { foldOctave: true });
        selectGroove(currentMatches[0].groove, true);
        setStatus(t("statusMatchedMedium", {
          bpm: engine.bpm,
          meter: res.analysis.meter,
          rel: typeof res.analysis.reliability === "number" ? res.analysis.reliability : 30
        }));
        engine.start(0.05, { allowCountIn: false }).then(function () {
          setPlayUI(true);
        });
      });
    }
    var btnAbstainRetry = document.getElementById("btn-abstain-retry");
    if (btnAbstainRetry) {
      btnAbstainRetry.addEventListener("click", function () {
        hideAbstainCard();
        startListening();
      });
    }

    var fileBtn = document.getElementById("btn-file");
    var fileInput = document.getElementById("audio-file-input");
    if (fileBtn && fileInput) {
      fileBtn.addEventListener("click", function () {
        fileInput.value = "";
        fileInput.click();
      });
      fileInput.addEventListener("change", function (ev) {
        var f = ev.target && ev.target.files && ev.target.files[0];
        if (!f) return;
        var fileGen = ++refineGen;
        hideAbstainCard();
        if (isListening || isLiveFollowing || isStartingMic) cleanupMic();
        if (engine.isPlaying) {
          engine.stop();
          setPlayUI(false);
        }
        setStatus(t("statusFileLoading", { name: f.name }));
        engine.ensureContext().then(function () {
          return f.arrayBuffer();
        }).then(function (ab) {
          return engine.ctx.decodeAudioData(ab.slice(0));
        }).then(function (audioBuf) {
          if (fileGen !== refineGen) return;
          var sr = audioBuf.sampleRate;
          var nCh = audioBuf.numberOfChannels;
          var total = audioBuf.length;
          var dur = total / sr;
          var startSec = dur > 15 ? 3.0 : 0;
          var startIdx = Math.floor(startSec * sr);
          var clipLen = Math.min(total - startIdx, Math.floor(9.0 * sr));
          var mono = new Float32Array(clipLen);
          for (var c = 0; c < nCh; c += 1) {
            var chData = audioBuf.getChannelData(c);
            for (var i = 0; i < clipLen; i += 1) mono[i] += chData[startIdx + i] / nCh;
          }
          var stepW = Math.max(1, Math.floor(clipLen / liveWaveData.length));
          for (var w = 0; w < liveWaveData.length; w += 1) {
            liveWaveData[w] = mono[Math.min(clipLen - 1, w * stepW)];
          }
          ensureStageLoop();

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
              if (!canRefinePass2) {
                showAbstainCard(res);
                return;
              }
              setStatus(t("statusFileExtending", { name: f.name }));
            } else {
              startedFromPass1 = true;
              detectedStyle = res.analysis.style || null;
              currentMatches = res.matches;
              engine.setBpm(res.analysis.rawBpm || res.analysis.bpm, { foldOctave: true });
              selectGroove(currentMatches[0].groove, true);
              updateTopperHint();
              setStatus(t(pass1Tier === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
                name: f.name,
                bpm: engine.bpm,
                meter: res.analysis.meter,
                rel: pass1Rel,
                ms: elapsedMs
              }));
              engine.start(0.05, { allowCountIn: false }).then(function () {
                setPlayUI(true);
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
                    if (tier28 === "low") {
                      showAbstainCard(res28);
                      return;
                    }
                    detectedStyle = a28.style || detectedStyle;
                    currentMatches = res28.matches;
                    engine.setBpm(a28.rawBpm || a28.bpm, { foldOctave: true });
                    selectGroove(currentMatches[0].groove, true);
                    updateTopperHint();
                    setStatus(t(tier28 === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
                      name: f.name + " · " + pass2Tag,
                      bpm: engine.bpm,
                      meter: a28.meter,
                      rel: rel28,
                      ms: Math.round(performance.now() - t0)
                    }));
                    engine.start(0.05, { allowCountIn: false }).then(function () {
                      setPlayUI(true);
                    });
                    return;
                  }
                  if (tier28 === "low") {
                    engine.stop();
                    setPlayUI(false);
                    showAbstainCard(res28);
                    return;
                  }
                  var eng28 = a28.engine;
                  if (eng28 !== "beat-this-trinity-viterbi" && eng28 !== "beat-this-rubato-viterbi") return;
                  var prevBpm28 = engine.bpm;
                  detectedStyle = a28.style || detectedStyle;
                  updateTopperHint();
                  engine.setBpm(a28.rawBpm || a28.bpm, { foldOctave: true });
                  var bpmChanged = Math.abs(engine.bpm - prevBpm28) >= 1;
                  var meterChanged = selectedGroove && a28.meter !== selectedGroove.meter;
                  if (bpmChanged || meterChanged) {
                    currentMatches = res28.matches;
                    if (meterChanged) selectGroove(currentMatches[0].groove, false);
                    else { updateBpmDisplay(); renderMatchCards(); }
                    setStatus(t(tier28 === "medium" ? "statusFileDoneMedium" : "statusFileDone", {
                      name: f.name + " · " + pass2Tag,
                      bpm: engine.bpm,
                      meter: a28.meter,
                      rel: rel28,
                      ms: Math.round(performance.now() - t0)
                    }));
                  }
                });
              }, 80);
            }
          });
        }).catch(function () {
          setStatus(t("statusFileError"));
        });
      });
    }

    document.getElementById("btn-play").addEventListener("click", function () {
      hideAbstainCard();
      cancelTapCalibration(false);
      if (engine.isPlaying) {
        refineGen += 1;
        engine.stop();
        if (isLiveFollowing) cleanupMic();
        setPlayUI(false);
        updateSyncPill(null);
      } else {
        if (!isLiveFollowing) setAudioSessionType("playback");
        engine.start(0.04, { allowCountIn: true }).then(function () {
          bindAudioContextResilience();
          setPlayUI(true);
        });
      }
    });

    var liveSyncBtn = document.getElementById("btn-live-sync");
    if (liveSyncBtn) {
      liveSyncBtn.addEventListener("click", function () {
        liveSyncEnabled = !liveSyncEnabled;
        liveSyncBtn.classList.toggle("is-active", liveSyncEnabled);
        liveSyncBtn.setAttribute("aria-pressed", liveSyncEnabled ? "true" : "false");
        if (!liveSyncEnabled && isLiveFollowing) {
          cleanupMic();
        }
        setStatus(liveSyncEnabled
          ? (currentLang === "en" ? "Full-duplex Live Sync ON: auto-cancels drum echo and tracks live music." : "已開啟動態跟拍：播鼓時會自動消除自身鼓聲回音並持續同步原曲拍點。")
          : (currentLang === "en" ? "Clean-Lock Mode ON: closes mic after lock for full speaker volume & steady tempo." : "已切為純淨鎖拍：鎖定後自動關閉麥克風，釋放全音量喇叭並維持穩定定速。"));
      });
    }

    var topperBtn = document.getElementById("btn-topper");
    if (topperBtn) {
      topperBtn.addEventListener("click", function () {
        setTopperUI(!engine.topperMode, true);
      });
    }

    var autoFillBtn = document.getElementById("btn-autofill");
    if (autoFillBtn) {
      autoFillBtn.addEventListener("click", function () {
        setAutoFillUI(!engine.autoFillEnabled, true);
      });
    }

    var countInBtn = document.getElementById("btn-countin");
    if (countInBtn) {
      countInBtn.addEventListener("click", function () {
        var next = !engine.countInEnabled;
        engine.setCountIn(next);
        countInBtn.classList.toggle("is-active", next);
        countInBtn.setAttribute("aria-pressed", next ? "true" : "false");
      });
    }

    var meterBtn = document.getElementById("btn-meter");
    if (meterBtn) {
      meterBtn.addEventListener("click", function () {
        refineGen += 1;
        var wantTriple = !selectedGroove || selectedGroove.meter === "4/4";
        var targetMeter = wantTriple ? "3/4" : "4/4";
        var curBpm = engine.bpm;
        var pool = grooves.filter(function (g) {
          return wantTriple ? (g.meter === "3/4" || g.meter === "6/8") : g.meter === "4/4";
        });
        pool.sort(function (a, b) {
          var midA = 0.5 * (a.bpmRange[0] + a.bpmRange[1]);
          var midB = 0.5 * (b.bpmRange[0] + b.bpmRange[1]);
          var penA = (wantTriple && a.meter === "3/4") ? -12 : 0;
          var penB = (wantTriple && b.meter === "3/4") ? -12 : 0;
          return (Math.abs(curBpm - midA) + penA) - (Math.abs(curBpm - midB) + penB);
        });
        var top3 = [];
        for (var pi = 0; pi < pool.length && top3.length < 3; pi += 1) {
          top3.push({ groove: pool[pi], score: 1 - pi * 0.08 });
        }
        if (top3.length < 3) {
          for (var gi = 0; gi < grooves.length && top3.length < 3; gi += 1) {
            if (!top3.some(function (x) { return x.groove.id === grooves[gi].id; })) {
              top3.push({ groove: grooves[gi], score: 0.72 });
            }
          }
        }
        if (top3.length) {
          currentMatches = top3;
          selectGroove(top3[0].groove, false);
          setStatus(t("statusMeterSwitched", { meter: top3[0].groove.meter || targetMeter, bpm: engine.bpm }));
        }
      });
    }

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
        cancelTapCalibration(false);
        engine.syncDownbeatNow(estimateIoLatencySec()).then(function (info) {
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
        setOutputMode(ev.currentTarget.getAttribute("data-outmode"), true);
      });
    }

    var pingCalBtn = document.getElementById("btn-ping-cal");
    if (pingCalBtn) {
      pingCalBtn.addEventListener("click", runAcousticPingCalibration);
    }

    var tapCalBtn = document.getElementById("btn-tap-cal");
    if (tapCalBtn) {
      tapCalBtn.addEventListener("click", runTapCalibration);
    }

    var nudgeEarlyBtn = document.getElementById("btn-nudge-early");
    if (nudgeEarlyBtn) {
      nudgeEarlyBtn.addEventListener("click", function () {
        engine.nudgePhase(-0.015);
        if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyManualPhaseOffset(-0.015, engine.ctx.currentTime);
        /* Moving drum 15ms earlier = hardware latency is +15ms larger -> persist for next songs! */
        persistCalibratedLatencyMs(getEffectiveLatencyMs() + 15);
        nudgeEarlyBtn.classList.add("is-active");
        window.setTimeout(function () { nudgeEarlyBtn.classList.remove("is-active"); }, 180);
        var curMs = getEffectiveLatencyMs();
        setStatus(currentLang === "en"
          ? ("Nudged drums 15ms earlier (saved " + curMs + "ms latency offset).")
          : ("已將鼓聲提前 15ms（延遲補償 " + curMs + "ms，已記憶）。"));
      });
    }
    var nudgeLateBtn = document.getElementById("btn-nudge-late");
    if (nudgeLateBtn) {
      nudgeLateBtn.addEventListener("click", function () {
        engine.nudgePhase(0.015);
        if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyManualPhaseOffset(0.015, engine.ctx.currentTime);
        /* Moving drum 15ms later = hardware latency is 15ms smaller -> persist for next songs! */
        persistCalibratedLatencyMs(getEffectiveLatencyMs() - 15);
        nudgeLateBtn.classList.add("is-active");
        window.setTimeout(function () { nudgeLateBtn.classList.remove("is-active"); }, 180);
        var curMs2 = getEffectiveLatencyMs();
        setStatus(currentLang === "en"
          ? ("Nudged drums 15ms later (saved " + curMs2 + "ms latency offset).")
          : ("已將鼓聲延後 15ms（延遲補償 " + curMs2 + "ms，已記憶）。"));
      });
    }

    document.getElementById("btn-half").addEventListener("click", function () {
      refineGen += 1;
      engine.setBpm(Math.round(engine.bpm / 2));
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
      updateBpmDisplay();
    });
    document.getElementById("btn-double").addEventListener("click", function () {
      refineGen += 1;
      engine.setBpm(Math.round(engine.bpm * 2));
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
      updateBpmDisplay();
    });
    document.getElementById("btn-bpm-down").addEventListener("click", function () {
      refineGen += 1;
      engine.setBpm(engine.bpm - 1);
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
      updateBpmDisplay();
    });
    document.getElementById("btn-bpm-up").addEventListener("click", function () {
      refineGen += 1;
      engine.setBpm(engine.bpm + 1);
      if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyExternalReset(engine.ctx.currentTime);
      updateBpmDisplay();
    });

    var volSlider = document.getElementById("drum-vol");
    var volReadout = document.getElementById("vol-readout");
    if (volSlider) {
      volSlider.addEventListener("input", function () {
        var pct = Math.max(15, Math.min(100, Number(volSlider.value) || 78));
        engine.setVolume(pct / 100);
        if (volReadout) volReadout.textContent = pct + "%";
        /* CUJ-8: PBFDAF taps engine.master post-volume, so H(z) is 100% invariant to volume changes! */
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
        /* CUJ-8: PBFDAF taps engine.master post-kit, so switching any of the 7 kits NEVER breaks AEC! */
        if (isLiveFollowing && liveSync && engine.ctx) {
          var wfAec = typeof liveSync.isWaveformAecActive === "function" && liveSync.isWaveformAecActive();
          if (!wfAec) liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
        }
      });
    }

    var secPads = document.querySelectorAll("[data-section]");
    for (var s = 0; s < secPads.length; s += 1) {
      secPads[s].addEventListener("click", function (ev) {
        setSectionUI(ev.currentTarget.getAttribute("data-section"));
      });
    }

    document.getElementById("pad-fill").addEventListener("click", function () {
      if (!engine.isPlaying) {
        if (!isLiveFollowing) setAudioSessionType("playback");
        engine.start().then(function () {
          bindAudioContextResilience();
          setPlayUI(true);
          engine.queueFill();
        });
      } else {
        engine.queueFill();
        document.getElementById("pad-fill").classList.add("is-armed");
      }
    });

    window.addEventListener("keydown", function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var tag = ev.target && ev.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      if (ev.code === "Space") {
        ev.preventDefault();
        if (tapCalState && tapCalState.active) {
          handleTapCalPress();
        } else {
          document.getElementById("btn-play").click();
        }
      } else if (ev.key === "Escape" && tapCalState && tapCalState.active) {
        cancelTapCalibration(true);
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
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
