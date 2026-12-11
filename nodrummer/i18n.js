/* ============================================================================
 * PocketI18n — Bilingual Copy (zh-Hant / en), Kit Metadata & Groove Crate Tabs
 * ============================================================================
 * Pure data & formatting module: zero DOM side-effects, zero audio logic.
 * ============================================================================ */
(function (global) {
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
    return "zh-Hant";
  }

  function t(lang, key, vars) {
    var dict = COPY[lang] || COPY["zh-Hant"];
    var str = dict[key] || COPY["zh-Hant"][key] || "";
    if (!vars) return str;
    return str.replace(/\{(\w+)\}/g, function (_, k) {
      return vars[k] !== undefined ? String(vars[k]) : "";
    });
  }

  function getKitLabel(kitId, lang) {
    var m = KIT_META[kitId] || KIT_META.cajon;
    return lang === "en" ? m.en : m.zh;
  }

  function getKitRgb(kitId) {
    var m = KIT_META[kitId] || KIT_META.cajon;
    return m.rgb;
  }

  global.PocketI18n = {
    KIT_META: KIT_META,
    GROOVE_CATEGORY: GROOVE_CATEGORY,
    CRATE_TABS: CRATE_TABS,
    COPY: COPY,
    detectLang: detectLang,
    t: t,
    getKitLabel: getKitLabel,
    getKitRgb: getKitRgb
  };
})(typeof window !== "undefined" ? window : globalThis);
