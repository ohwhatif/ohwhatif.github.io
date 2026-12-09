(function () {
  "use strict";

  var COPY = {
    "zh-Hant": {
      protoTag: "OhWhatIf · 內測原型",
      heroTitle: "動態聽歌，自動配鼓",
      heroSub:
        "自彈自唱、隨口哼唱，或直接把手機靠近喇叭播音樂。引擎動態抓拍，穩了自動接鼓；音檔全程本地計算，絕不上傳。",
      localOnly: "LOCAL AUDIO · ZERO UPLOAD",
      listenStart: "動態聽歌配鼓（麥克風）",
      listenStop: "就現在，立即鎖定開打",
      fileBtn: "匯入音檔抓拍（MP3/WAV）",
      tapBtn: "或直接敲節拍（T）",
      statusIdle: "準備好了。按下開始後，照平常的速度彈唱或播歌即可（穩了最快 3 秒自動鎖定）。",
      statusWaiting: "待機收音中：偵測到吉他或音樂才開算，不浪費靜音時間…",
      statusTracking: "動態抓拍中（已聽 {sec}s）… 穩了自動開打，也可點上方按鈕提前鎖定",
      statusConverging: "節拍收斂中：{bpm} BPM（{meter}）· 穩定度 {pct}%…",
      statusLowSignal: "聲音有點太小，已先保留目前設定，也可以再試一次或靠喇叭近一點。",
      statusMatched: "動態鎖定 {bpm} BPM（{meter} · 把握度 {rel}% · 僅花 {sec}s），已選出最合拍的 3 組鼓點並開始試聽。",
      statusLiveRefined: "背景三核 Trinity 精修確認：{bpm} BPM（{meter} · 把握度 {rel}%），已無縫微調至最準拍點。",
      statusMatchedMedium: "已推測 {bpm} BPM（{meter} · 把握度 {rel}%，這段節奏較自由或可能有半／倍速，若不順耳可按 ½× / 2× 或敲拍）。",
      statusAbstain: "這段目前把握度僅 {rel}%，先不硬配鼓以免干擾你。建議直接敲 4 下定速，或點下方試聽推測結果。",
      statusFileLoading: "正在本機解析「{name}」並由 v20.0 Apex Trinity 引擎抓拍與自我檢核中（絕不上傳）…",
      statusFileExtending: "前段把握度偏低，正在自動展開完整三核精修確認「{name}」…",
      statusFileDone: "「{name}」解析完成：{bpm} BPM（{meter} · 把握度 {rel}% · 運算 {ms} ms），已挑出最合拍的 3 組鼓並開始試聽。",
      statusFileDoneMedium: "「{name}」解析完成：{bpm} BPM（{meter} · 把握度 {rel}%，節奏較自由，若感偏快或偏慢可按 ½× / 2×）。",
      statusFileError: "無法解碼這個音檔格式，請改用常見的 WAV / MP3 / M4A 試試看。",
      statusMicError: "無法開啟麥克風（請確認瀏覽器權限或 HTTPS 連線），可以先用旁邊的「匯入音檔」或「敲節拍」測試鼓點。",
      statusTapReady: "請照你心中的拍子連敲 4 下「敲節拍」按鈕（或按鍵盤 T）即可秒速開打。",
      statusTapHint: "繼續敲節拍（已敲 {count} 下）…",
      statusTapDone: "依你的敲拍抓到 {bpm} BPM，已自動換上最合拍的 3 組鼓。",
      statusMeterSwitched: "已切換為 {meter} 拍號（保留 {bpm} BPM），並更新最適合的鼓點。",
      statusPhaseFlipped: "已將第一拍與第三拍對調（1↔3），雷鬼／反拍直接對齊！",
      statusPhaseShifted: "已將重拍第一拍往後移一拍對齊。",
      statusSyncedOne: "已將第 1 拍即時對齊到剛剛那一下！",
      engineWarming: "AI 引擎暖機中（快速模式可用）",
      enginePartial: "本地 AI 就緒 · 三核載入中 ({n}/3)",
      engineReady: "三核 AI 就緒 · 背景防卡頓",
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
      consoleTitle: "彈唱伴奏台",
      playBtn: "播放鼓點（Space）",
      stopBtn: "停止播放（Space）",
      kitLabel: "鼓組音色",
      volLabel: "鼓聲",
      kitCajon: "木箱鼓 Cajon",
      kitBrush: "輕刷鼓 Brush",
      kitFolk: "民謠套鼓 Folk",
      kitTape: "復古茶巾鼓 Tape",
      countInBtn: "預備拍",
      liveSyncBtn: "動態跟拍",
      flipPhaseBtn: "1↔3",
      flipPhaseTriple: "移重拍",
      syncOneBtn: "對齊 1",
      dynamicsLabel: "彈唱段落切換（單手大鍵）",
      padVerse: "主歌・收斂",
      padVerseHint: "留白給歌聲與吉他",
      padChorus: "副歌・推起來",
      padChorusHint: "加重反拍與切分律動",
      padFill: "過門 Fill",
      padFillHint: "小節尾自動加過門接進下段",
      footNote: "OhWhatIf 音樂實驗 · 零 Cookie · 本地運算 · Beat This! (MIT) & BeatNet (CC BY 4.0)",
      kbdHint: "快捷鍵：Space 播放｜M 麥克風｜T 敲拍｜S 對齊第 1 拍｜P 對調 1↔3｜1 主歌｜2 副歌｜F 過門",
      rankBest: "最合拍",
      rankAlt: "候選 #{n}"
    },
    en: {
      protoTag: "OhWhatIf · Prototype",
      heroTitle: "Listen dynamically. Lock a drummer.",
      heroSub:
        "Play guitar, sing, or hold your mic near a speaker. Adaptive beat tracking locks in as soon as your groove stabilizes—100% local, zero uploads.",
      localOnly: "LOCAL AUDIO · ZERO UPLOAD",
      listenStart: "Dynamic Listen (Mic)",
      listenStop: "Lock & Play Now",
      fileBtn: "Analyze Audio File",
      tapBtn: "Or Tap Tempo (T)",
      statusIdle: "Ready. Hit listen and play, hum, or put your mic near a song (auto-locks in ~3s once steady).",
      statusWaiting: "Waiting for sound: starts counting only when you play or start music…",
      statusTracking: "Tracking live ({sec}s active)… auto-locks when steady, or tap above to play now",
      statusConverging: "Converging: {bpm} BPM ({meter}) · Stability {pct}%…",
      statusLowSignal: "Signal was very quiet—kept current defaults. Try holding the mic closer or tap tempo.",
      statusMatched: "Locked to {bpm} BPM ({meter} · {rel}% confidence in {sec}s). Top 3 grooves ready—use ½× / 2× anytime.",
      statusLiveRefined: "3-Seed Trinity background refinement: {bpm} BPM ({meter} · {rel}% confidence) seamlessly synced.",
      statusMatchedMedium: "Tentative lock: {bpm} BPM ({meter} · {rel}% confidence). Tempo feels loose or half/double—tap ½× / 2× or Tap Tempo anytime.",
      statusAbstain: "Confidence is too low ({rel}%), so I won't force an off-beat drum track. Tap 4 beats for an instant lock or preview my best guess below.",
      statusFileLoading: "Decoding “{name}” locally with v20.0 Apex Trinity (zero upload)…",
      statusFileExtending: "Low confidence on the opening excerpt—running full 3-Seed Trinity analysis for “{name}”…",
      statusFileDone: "Analyzed “{name}”: {bpm} BPM ({meter} · {rel}% confidence in {ms} ms). Top 3 grooves ready!",
      statusFileDoneMedium: "Analyzed “{name}”: {bpm} BPM ({meter} · {rel}% confidence, loose feel—use ½× / 2× if needed).",
      statusFileError: "Could not decode this audio file. Please try WAV, MP3, or M4A.",
      statusMicError: "Microphone unavailable (check permission or HTTPS). You can test right away with Audio File or Tap Tempo.",
      statusTapReady: "Tap the Tap Tempo button (or press T) 4 times on your beat to start right away.",
      statusTapHint: "Keep tapping ({count} taps)…",
      statusTapDone: "Locked to {bpm} BPM from your taps with 3 matching grooves.",
      statusMeterSwitched: "Switched to {meter} meter (keeping {bpm} BPM) with matching grooves.",
      statusPhaseFlipped: "Flipped Beat 1 ↔ Beat 3 for instant Reggae / off-beat alignment!",
      statusPhaseShifted: "Shifted Downbeat (Beat 1) forward by one beat.",
      statusSyncedOne: "Beat 1 re-anchored cleanly to your tap!",
      engineWarming: "Warming local AI (fast fallback ready)",
      enginePartial: "Local AI ready · Trinity ({n}/3)",
      engineReady: "3-Seed AI Ready · Worker",
      metaAbstained: "Pending · Tap or Preview",
      abstainBadge: "Low Confidence · {rel}%",
      abstainTitle: "I can't lock this groove reliably yet",
      abstainReasonRubato: "The tempo breathes too freely (expressive rubato), so a rigid drum grid would clash with your playing.",
      abstainReasonWeak: "No clear rhythmic pulse or percussion detected (melody-only, ambient sound, or distant mic).",
      abstainReasonSparse: "Sparse notes or heavy syncopated rests made the beat grid uncertain—holding drums back so I don't play off-beat.",
      abstainReasonSpeech: "This sounded like spoken voice rather than steady music, so drums stayed off.",
      abstainTapBtn: "Tap 4 Beats to Lock (Fastest)",
      abstainTryBtn: "Try Best Guess ~{bpm} BPM ({meter})",
      abstainRetryBtn: "Listen Again",
      matchesTitle: "Top 3 Matching Grooves",
      consoleTitle: "Play-Along Console",
      playBtn: "Play Beat (Space)",
      stopBtn: "Stop Beat (Space)",
      kitLabel: "Acoustic Kit",
      volLabel: "Drums",
      kitCajon: "Cajon",
      kitBrush: "Brush",
      kitFolk: "Folk Kit",
      kitTape: "Dead Tape",
      countInBtn: "Count-in",
      liveSyncBtn: "Live Sync",
      flipPhaseBtn: "1↔3",
      flipPhaseTriple: "Shift 1",
      syncOneBtn: "Sync 1",
      dynamicsLabel: "One-Hand Song Sections",
      padVerse: "Verse · Restrained",
      padVerseHint: "Leaves room for voice & guitar",
      padChorus: "Chorus · Lift",
      padChorusHint: "Fuller backbeat & subdivision",
      padFill: "Trigger Fill",
      padFillHint: "Musical fill into the next bar",
      footNote: "OhWhatIf Music Lab · No Cookies · Local Audio · Beat This! (MIT) & BeatNet (CC BY 4.0)",
      kbdHint: "Keys: Space Play | M Mic | T Tap | S Sync 1 | P Flip 1↔3 | 1 Verse | 2 Chorus | F Fill",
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
  var pendingAbstainResult = null;
  var refineGen = 0;
  var speechRetryCount = 0;
  var wakeLockSentinel = null;
  var lastEngineSnap = null;

  /* Adaptive streaming capture state */
  var isListening = false;
  var isStartingMic = false;
  var isRefining = false;
  var micStream = null;
  var micSource = null;
  var micProcessor = null;
  var micSilentGain = null;
  var micWorkletCtx = null;
  var usingAudioWorklet = false;
  var streamSession = null;
  var captureSampleRate = 44100;
  var lastChunkPerfMs = 0;
  var liveWaveData = new Float32Array(128);
  var waveRaf = 0;

  /* Tap-tempo state */
  var tapTimes = [];

  function detectLang() {
    try {
      var q = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase();
      if (q === "en") return "en";
      if (q === "zh" || q === "zh-hant" || q === "zh-tw") return "zh-Hant";
    } catch (_) {
      // Ignore malformed query string.
    }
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

  function setStatus(msg) {
    var el = document.getElementById("status-line");
    if (el) el.textContent = msg;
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

  function updateSyncPill(snap) {
    var pill = document.getElementById("sync-pill");
    if (!pill) return;
    if (!isLiveFollowing || !engine.isPlaying) {
      pill.hidden = true;
      pill.classList.remove("is-holding");
      return;
    }
    pill.hidden = false;
    if (!snap) {
      pill.classList.remove("is-holding");
      pill.textContent = currentLang === "en" ? "Live Sync · Listening" : "動態跟拍 · 消回音中";
      return;
    }
    if (snap.mode === "holding") {
      pill.classList.add("is-holding");
      pill.textContent = currentLang === "en" ? "Live Sync · Holding" : "動態跟拍 · 待機";
    } else if (snap.mode === "speaker-aec") {
      pill.classList.remove("is-holding");
      var sign = snap.phaseErrMs >= 0 ? "+" : "";
      pill.textContent = currentLang === "en"
        ? ("Live Sync · AEC " + snap.tauMs + "ms · " + sign + snap.phaseErrMs + "ms")
        : ("動態跟拍 · 消回音 " + snap.tauMs + "ms · " + sign + snap.phaseErrMs + "ms");
    } else {
      pill.classList.remove("is-holding");
      var signC = snap.phaseErrMs >= 0 ? "+" : "";
      pill.textContent = currentLang === "en"
        ? ("Live Sync · Clean · " + signC + snap.phaseErrMs + "ms")
        : ("動態跟拍 · 零回音 · " + signC + snap.phaseErrMs + "ms");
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

  function highlightBeat(stepIndex, totalSteps, fillActive) {
    var leds = document.querySelectorAll("[data-beat-led]");
    var beats = leds.length || 4;
    var stepsPerBeat = Math.max(1, Math.round(totalSteps / beats));
    var curBeat = Math.floor(stepIndex / stepsPerBeat) % beats;
    var isOnBeat = stepIndex % stepsPerBeat === 0;

    for (var i = 0; i < leds.length; i += 1) {
      leds[i].classList.toggle("is-lit", isOnBeat && i === curBeat);
    }

    var fillPad = document.getElementById("pad-fill");
    if (fillPad) {
      fillPad.classList.toggle("is-armed", Boolean(fillActive || engine.fillPending || engine.fillAtHalfBar));
    }
  }

  function selectGroove(groove, autoSwitchKit) {
    selectedGroove = groove;
    engine.setGroove(groove);
    if (autoSwitchKit && groove.defaultKit) {
      setKitUI(groove.defaultKit);
    }
    renderBeatStrip();
    updateBpmDisplay();
    renderMatchCards();
  }

  function setKitUI(kit) {
    engine.setKit(kit);
    var btns = document.querySelectorAll("[data-kit]");
    for (var i = 0; i < btns.length; i += 1) {
      var active = btns[i].getAttribute("data-kit") === kit;
      btns[i].classList.toggle("is-active", active);
      btns[i].setAttribute("aria-pressed", active ? "true" : "false");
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
  }

  function setPlayUI(playing) {
    var btn = document.getElementById("btn-play");
    var lbl = document.getElementById("play-label");
    if (btn) btn.setAttribute("aria-pressed", playing ? "true" : "false");
    if (lbl) lbl.textContent = playing ? t("stopBtn") : t("playBtn");
    if (!playing) {
      var leds = document.querySelectorAll("[data-beat-led]");
      for (var i = 0; i < leds.length; i += 1) leds[i].classList.remove("is-lit");
      var fillPad = document.getElementById("pad-fill");
      if (fillPad) fillPad.classList.remove("is-armed");
    }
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
        var rankRight = document.createElement("span");
        rankRight.textContent = g.meter;
        rank.appendChild(rankLeft);
        rank.appendChild(rankRight);

        var name = document.createElement("div");
        name.className = "match-name";
        name.textContent = (g.name && g.name[currentLang]) || g.id;

        var tag = document.createElement("div");
        tag.className = "match-tag";
        tag.textContent = (g.tag && g.tag[currentLang]) || "";

        btn.appendChild(rank);
        btn.appendChild(name);
        btn.appendChild(tag);

        btn.addEventListener("click", function () {
          /* Preserve detected BPM & chosen kit while A/B auditioning Top 3 grooves! */
          selectGroove(g, false);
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

  function drawWaveFrame() {
    var canvas = document.getElementById("wave-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    /* Center baseline */
    ctx.strokeStyle = "rgba(239, 236, 230, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    if (isListening) {
      var peakAbs = 0;
      for (var p = 0; p < liveWaveData.length; p += 1) {
        var av = liveWaveData[p] < 0 ? -liveWaveData[p] : liveWaveData[p];
        if (av > peakAbs) peakAbs = av;
      }
      var visGain = peakAbs > 0.0022 ? Math.min(8.0, 0.72 / Math.max(0.05, peakAbs)) : 1.0;
      ctx.strokeStyle = "#f07c64";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var i = 0; i < liveWaveData.length; i += 1) {
        var x = (i / (liveWaveData.length - 1)) * w;
        var scaled = Math.max(-0.98, Math.min(0.98, liveWaveData[i] * visGain));
        var y = h / 2 + scaled * (h * 0.44);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      waveRaf = window.requestAnimationFrame(drawWaveFrame);
    } else {
      waveRaf = 0;
    }
  }

  function cleanupMic() {
    if (waveRaf) {
      window.cancelAnimationFrame(waveRaf);
      waveRaf = 0;
    }
    if (micProcessor) {
      if (micProcessor.port) {
        try { micProcessor.port.onmessage = null; } catch (_) {}
      }
      try { micProcessor.disconnect(); } catch (_) {}
      micProcessor = null;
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
      for (var i = 0; i < tracks.length; i += 1) tracks[i].stop();
      micStream = null;
    }
    isListening = false;
    isStartingMic = false;
    isRefining = false;
    isLiveFollowing = false;
    streamSession = null;
    if (liveSync) liveSync.reset();

    var btn = document.getElementById("btn-listen");
    var lbl = document.getElementById("listen-label");
    if (btn) btn.classList.remove("is-recording");
    if (lbl) lbl.textContent = t("listenStart");
    updateLockMeter(false);
    updateSyncPill(null);
    drawWaveFrame();
    syncWakeLock();
  }

  /* Seamlessly hand off open microphone from initial lock into background full-duplex LiveSync */
  function transitionMicToLiveFollow(ioLatSec) {
    if (waveRaf) {
      window.cancelAnimationFrame(waveRaf);
      waveRaf = 0;
    }
    isListening = false;
    isStartingMic = false;
    isRefining = false;
    streamSession = null;
    isLiveFollowing = true;
    if (liveSync) liveSync.reset(ioLatSec);

    var btn = document.getElementById("btn-listen");
    var lbl = document.getElementById("listen-label");
    if (btn) btn.classList.remove("is-recording");
    if (lbl) lbl.textContent = t("listenStart");
    updateLockMeter(false);
    drawWaveFrame();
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
    var outLat = (engine && engine.ctx && typeof engine.ctx.outputLatency === "number" && isFinite(engine.ctx.outputLatency))
      ? engine.ctx.outputLatency
      : 0;
    var baseLat = (engine && engine.ctx && typeof engine.ctx.baseLatency === "number" && isFinite(engine.ctx.baseLatency))
      ? engine.ctx.baseLatency
      : 0.012;
    /* Account for half of the capture buffer plus OS audio output pipeline latency */
    var micBufSec = usingAudioWorklet ? 0.008 : (2048 / Math.max(16000, captureSampleRate || 44100));
    var total = outLat + baseLat + micBufSec;
    return Math.max(0.012, Math.min(0.16, total));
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
        /* Red Team P0-6: If LiveSync is already actively tracking & nudging live music, don't overwrite its phase/BPM! */
        if (isLiveFollowing && liveSync && liveSync.totalNudges > 0) return;

        var prevBpm = engine.bpm;
        var prevExact = engine.exactBpm || engine.bpm;
        engine.setBpm(aF.rawBpm || aF.bpm, { foldOctave: true });
        var bpmChanged = Math.abs(engine.bpm - prevBpm) >= 1;
        var subBpmChanged = Math.abs((engine.exactBpm || engine.bpm) - prevExact) >= 0.15;
        var meterChanged = selectedGroove && aF.meter !== selectedGroove.meter;

        /* Gently align running phase to 3-Seed Trinity's refined Beat-1 phase if off by 12..140ms */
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
          currentMatches = resFull.matches;
          if (meterChanged) selectGroove(currentMatches[0].groove, false);
          else { updateBpmDisplay(); renderMatchCards(); }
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
          /* Red Team P1-1 Fix: Cap speech-gate retries to 2 so solo Guzheng/Guitar/Piano NEVER loops forever! */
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

    /* Tier 3 — Honest Abstention: never blast off-beat drums when reliability is too low! */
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
    /* Preserve exact floating-point BPM (0.01 BPM precision) to eliminate integer-rounding drift! */
    engine.setBpm(a.rawBpm || a.bpm, { foldOctave: true });
    selectGroove(currentMatches[0].groove, true);
    var statusKey = tier === "medium" ? "statusMatchedMedium" : "statusMatched";
    setStatus(
      t(statusKey, {
        bpm: engine.bpm,
        meter: a.meter,
        rel: rel,
        sec: stateObj.activeSec.toFixed(1)
      })
    );

    /* Exact Bar-Step Phase-Locked Drop-In */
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
    /* Red Team P1-4 Fix: prevent double-click mic stream leak! */
    if (isStartingMic) return;
    if (isListening) {
      finishListeningAndMatch();
      return;
    }
    if (isLiveFollowing) {
      cleanupMic();
    }
    speechRetryCount = 0;
    hideAbstainCard();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus(t("statusMicError"));
      return;
    }

    /* Pause playback while listening so speaker drums don't bleed into the mic */
    if (engine.isPlaying) {
      engine.stop();
      setPlayUI(false);
    }

    isStartingMic = true;
    /* Start getUserMedia synchronously inside user gesture (required by strict iOS/macOS Safari) */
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
      if (engine.ctx && engine.ctx.audioWorklet && typeof AudioWorkletNode === "function") {
        if (micWorkletCtx === engine.ctx) return true;
        return engine.ctx.audioWorklet.addModule("./mic-worklet.js").then(function () {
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

      function handleMicChunk(chunk, hwEndTimeSec) {
        if (isLiveFollowing && liveSync && engine.isPlaying && engine.ctx) {
          /* Red Team P0-2: prefer AudioWorklet hardware clock over main-thread ctx.currentTime! */
          var nowAudio = (typeof hwEndTimeSec === "number" && isFinite(hwEndTimeSec))
            ? hwEndTimeSec
            : engine.ctx.currentTime;
          liveSync.pushMicChunk(chunk, captureSampleRate, nowAudio);
          var snap = liveSync.evaluate(engine, nowAudio);
          if (snap) {
            updateSyncPill(snap);
            if (snap.bpmAdjusted) updateBpmDisplay();
          }
          return;
        }
        if (!isListening || !streamSession) return;
        lastChunkPerfMs = performance.now();
        var step = Math.max(1, Math.floor(chunk.length / liveWaveData.length));
        for (var i = 0; i < liveWaveData.length; i += 1) {
          liveWaveData[i] = chunk[i * step] || 0;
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
      micSilentGain = engine.ctx.createGain();
      micSilentGain.gain.value = 0;

      if (useWorklet) {
        micProcessor = new AudioWorkletNode(engine.ctx, "nodrummer-mic-capture", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1
        });
        micProcessor.port.onmessage = function (ev) {
          var d = ev && ev.data;
          if (!d) return;
          if (d.pcm) handleMicChunk(d.pcm, d.endTime);
          else handleMicChunk(d, null);
        };
      } else {
        micProcessor = engine.ctx.createScriptProcessor(4096, 1, 1);
        micProcessor.onaudioprocess = function (ev) {
          handleMicChunk(new Float32Array(ev.inputBuffer.getChannelData(0)), null);
        };
      }

      micSource.connect(micProcessor);
      micProcessor.connect(micSilentGain);
      micSilentGain.connect(engine.ctx.destination);

      isStartingMic = false;
      isListening = true;
      var btn = document.getElementById("btn-listen");
      var lbl = document.getElementById("listen-label");
      if (btn) btn.classList.add("is-recording");
      if (lbl) lbl.textContent = t("listenStop");

      var initWait = t("statusWaiting");
      setStatus(initWait);
      updateLockMeter(true, initWait, "-- BPM · 0%", 0);
      drawWaveFrame();
      syncWakeLock();
    }).catch(function () {
      cleanupMic();
      setStatus(t("statusMicError"));
    });
  }

  function handleTap() {
    hideAbstainCard();
    var now = performance.now();
    if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2200) {
      tapTimes = [];
    }
    tapTimes.push(now);
    if (tapTimes.length > 8) tapTimes.shift();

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

    setPlayUI(engine.isPlaying);
    renderMatchCards();
    updateBpmDisplay();
    updateEngineStatusUI();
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
    drawWaveFrame();
    document.addEventListener("visibilitychange", function () {
      syncWakeLock();
      if (document.visibilityState === "visible" && engine.isPlaying && engine.ctx) {
        if (engine.ctx.state === "suspended" || engine.ctx.state === "interrupted") {
          engine.ctx.resume().catch(function () {});
        }
      }
    });

    /* Silent zero-block background warm-load (off-main-thread Web Worker for zero drum/UI stutter):
     * 1) 407.1 KB INT8 BeatNet CRNN (instant fallback in ~40ms)
     * 2) 4.55 MiB x 3 INT8 Beat This! Band-Split RoFormer Transformer (local WASM SIMD, zero COOP/COEP) */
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

    document.getElementById("btn-listen").addEventListener("click", startListening);
    document.getElementById("btn-tap").addEventListener("click", handleTap);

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
          /* Pass 1 (Instant Play <1s): analyze initial 9s musical excerpt */
          var startSec = dur > 15 ? 3.0 : 0;
          var startIdx = Math.floor(startSec * sr);
          var clipLen = Math.min(total - startIdx, Math.floor(9.0 * sr));
          var mono = new Float32Array(clipLen);
          for (var c = 0; c < nCh; c += 1) {
            var chData = audioBuf.getChannelData(c);
            for (var i = 0; i < clipLen; i += 1) mono[i] += chData[startIdx + i] / nCh;
          }
          /* Draw summary waveform */
          var stepW = Math.max(1, Math.floor(clipLen / liveWaveData.length));
          for (var w = 0; w < liveWaveData.length; w += 1) {
            liveWaveData[w] = mono[Math.min(clipLen - 1, w * stepW)];
          }
          drawWaveFrame();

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
              /* Hold drums back on low-confidence opening; wait for full 3-Seed Trinity confirmation! */
              setStatus(t("statusFileExtending", { name: f.name }));
            } else {
              startedFromPass1 = true;
              detectedStyle = res.analysis.style || null;
              currentMatches = res.matches;
              engine.setBpm(res.analysis.rawBpm || res.analysis.bpm, { foldOctave: true });
              selectGroove(currentMatches[0].groove, true);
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

            /* Pass 2 (Progressive Full-Song / 3-Seed Trinity Refinement): runs for >13s tracks AND short <=13s clips when Trinity is ready! */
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
      if (engine.isPlaying) {
        refineGen += 1;
        engine.stop();
        if (isLiveFollowing) cleanupMic();
        setPlayUI(false);
        updateSyncPill(null);
      } else {
        engine.start(0.04, { allowCountIn: true }).then(function () {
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
          ? (currentLang === "en" ? "Full-duplex Live Sync ON: drums keep syncing to live music with self-echo cancellation." : "已開啟動態跟拍：播鼓時會自動消除自身鼓聲回音並持續同步原曲拍點。")
          : (currentLang === "en" ? "Live Sync OFF: drums will hold steady tempo after locking." : "已關閉動態跟拍：鎖定拍子後將維持固定穩定速度。"));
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
        engine.syncDownbeatNow().then(function (info) {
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

    var nudgeEarlyBtn = document.getElementById("btn-nudge-early");
    if (nudgeEarlyBtn) {
      nudgeEarlyBtn.addEventListener("click", function () {
        engine.nudgePhase(-0.015);
        if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyManualPhaseOffset(-0.015, engine.ctx.currentTime);
        nudgeEarlyBtn.classList.add("is-active");
        window.setTimeout(function () { nudgeEarlyBtn.classList.remove("is-active"); }, 180);
        setStatus(currentLang === "en" ? "Nudged drums 15 ms earlier." : "已將鼓聲微調提前 15ms。");
      });
    }
    var nudgeLateBtn = document.getElementById("btn-nudge-late");
    if (nudgeLateBtn) {
      nudgeLateBtn.addEventListener("click", function () {
        engine.nudgePhase(0.015);
        if (isLiveFollowing && liveSync && engine.ctx) liveSync.notifyManualPhaseOffset(0.015, engine.ctx.currentTime);
        nudgeLateBtn.classList.add("is-active");
        window.setTimeout(function () { nudgeLateBtn.classList.remove("is-active"); }, 180);
        setStatus(currentLang === "en" ? "Nudged drums 15 ms later." : "已將鼓聲微調延後 15ms。");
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
        if (isLiveFollowing && liveSync && engine.ctx) {
          liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
        }
      });
    }

    var kitBtns = document.querySelectorAll("[data-kit]");
    for (var k = 0; k < kitBtns.length; k += 1) {
      kitBtns[k].addEventListener("click", function (ev) {
        setKitUI(ev.currentTarget.getAttribute("data-kit"));
        if (isLiveFollowing && liveSync && engine.ctx) {
          liveSync.notifyExternalReset(engine.ctx.currentTime, { clearEchoGain: true });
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
        engine.start().then(function () {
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
        document.getElementById("btn-play").click();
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
