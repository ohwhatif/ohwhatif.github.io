(function () {
  "use strict";

  /* ============================================================
     1. Content & i18n (Zero-Storage, URL-Synced Language Switch)
     ============================================================ */
  var ALTITUDE_LAYERS = {
    "zh-Hant": ["低空靜止", "對流層", "雲海之上", "平流層邊緣"],
    en: ["Resting Low", "Troposphere", "Above Clouds", "Stratosphere"]
  };

  var COPY = {
    "zh-Hant": {
      skipLink: "跳至主要內容",
      spectrumNavLabel: "作品快速導覽",
      langGroupLabel: "切換語言",
      windTriggerLabel: "幫天空裡的發條雲上發條",
      heroTagline: "轉兩圈，放它自己飄。",
      heroStory:
        "把生活裡冒出來的「如果⋯⋯」，做成不用登入的小工具。點一下天上那朵雲，幫它上兩圈發條。",
      liveSectionLabel: "正在天上飄的作品",
      liveSectionHint: "點擊下方可收合這朵雲的起心動念",
      liveBadge: "已上線",
      auroraTitle: "極光即時雷達",
      auroraSummary: "看今晚北歐有沒有極光，值不值得出門吹風。",
      auroraCta: "開啟雷達",
      spotTonight: "今晚 15 城排行",
      spotGuide: "預報攻略與 App 評比",
      spotCitiesToggle: "7 個熱門極光城市",
      spotTromso: "特羅姆瑟 Tromsø",
      spotLofoten: "羅浮敦 Lofoten",
      spotAbisko: "阿比斯庫 Abisko",
      spotRovaniemi: "羅瓦涅米 Rovaniemi",
      spotReykjavik: "雷克雅維克 Reykjavík",
      spotFairbanks: "費爾班克斯 Fairbanks",
      spotYellowknife: "黃刀鎮 Yellowknife",
      spotVerify: "每日儀器驗證",
      notePromptLive: "零下十度那一晚發生了什麼",
      auroraOrigin:
        "在零下十度的北歐夜裡，開了五個氣象分頁還是拿不定主意要不要出門。後來才懂，追極光最關鍵的往往不是 Kp 指數，而是頭頂哪裡剛好開出雲洞。如果把晴空、黑夜和太陽風揉成三秒看懂的畫面呢？第一朵雲就是這樣飄起來的。",
      upcomingSectionLabel: "正在上發條的三個點子",
      upcomingSectionHint: "點開每一張卡片，讀讀背後的起心動念",
      statusProgress: "整理中",
      statusProto: "原型設計中",
      statusBeta: "內測微調中",
      statusNext: "整理中",
      statusSoon: "醞釀中",
      notePromptLife: "為什麼想翻這些小字",
      notePromptPsych: "為什麼只留這 30 秒",
      notePromptMusic: "沒有鼓手時發生了什麼",
      notePromptGame: "為什麼想做反其道的小遊戲",
      lifeTitle: "生活成分表",
      lifeSummary:
        "日常背後的小字，查給你看——90 秒就能滑完的互動小刊物。",
      lifeOrigin:
        "每天掏錢、簽約、看新聞，背後其實都有公開的法規和數字，只是字太小、表太長，沒人有空自己翻。如果有人先幫你把這些日常小字查乾淨，做成不用登入、沒廣告、滑完就懂的小刊物呢？目前正在核對第一批公開資料。",
      psychTitle: "心理與關係",
      psychSummary: "不填量表、不貼標籤，30 秒把看不見的狀態變成畫面。",
      psychOrigin:
        "現在多數 App 忙著搶注意力、把人留在螢幕前。我們想反過來試試：如果一個非醫療、零紀錄的小實驗，只在腦袋太吵或兩個人話卡住的那 30 秒，幫你把看不見的狀態變成手摸得到的畫面，然後安靜送你放下手機回到生活呢？",
      musicTitle: "音樂 · Pocket Drummer",
      musicSummary: "開啟即可聽音對拍，內建 36 組現代與經典節奏、10 套鼓組，還有盲拍與音準雙挑戰。",
      musicCta: "開始演奏",
      drumBlindChallenge: "盲拍挑戰",
      drumPitchChallenge: "音準闖關",
      drumBpm: "聽音測 BPM",
      drumCajon: "木箱鼓吉他伴奏",
      drum54: "5/4 五拍爵士",
      drumMoreToggle: "更多 9 組免費節奏",
      drum78: "7/8 前衛奇數拍",
      drum68: "6/8 抒情慢歌",
      drum34: "3/4 民謠圓舞曲",
      drumBossa: "Bossa Nova",
      drumSwing: "爵士鼓刷 Swing",
      drumFunk: "City Pop / Funk",
      drumLofi: "Lo-Fi Boom-Bap",
      drumReggae: "雷鬼 One-Drop",
      drumJrock: "日搖 J-Rock",
      musicOrigin:
        "自彈自唱或隨手哼一段時，常常沒有譜，也說不上來該配哪一種鼓；節拍器太乾，從幾百個清單裡慢慢翻又很打斷興致。現在打開手機、平板或電腦就能直接演奏——節拍偵測、回音消除與鼓組伴奏全程於瀏覽器本機運算，內建 36 組現代與經典節奏、10 套鼓組音色、5 種外觀風格，以及「盲拍挑戰」與「音準闖關」雙核玩法，不用登入，音訊絕不上傳。",
      gameTitle: "小遊戲",
      gameSummary: "三分鐘就能開一局的網頁小遊戲，沒教學也能直接上手。",
      gameOrigin:
        "現在多數遊戲忙著發通知、逼人每日簽到，玩完反而更累。想做幾個反過來的小東西：不用登入、沒有廣告，等車或泡咖啡的三分鐘剛好玩完一局，關掉後心情比剛才輕一點。",
      footerNote: "© 2026 OhWhatIf · 零 Cookie · 僅匿名計次，不追蹤個人",
      pageTitle: "OhWhatIf｜極光即時雷達、Pocket Drummer 與零追蹤免費網頁工具",
      metaDescription:
        "OhWhatIf — 轉兩圈，放它自己飄。把生活中的「如果⋯⋯」做成不用登入的小工具：已上線極光即時雷達與 Pocket Drummer 離線即時鼓組伴奏（含盲拍與音準挑戰），持續醞釀生活成分表、心理與關係與小遊戲。"
    },
    en: {
      skipLink: "Skip to main content",
      spectrumNavLabel: "Jump to a project",
      langGroupLabel: "Switch language",
      windTriggerLabel: "Wind the cloud in the sky",
      heroTagline: "Wind it twice. Let it drift.",
      heroStory:
        "Tiny, ad-free web tools born from everyday \u201cwhat if\u201d moments. Tap the cloud above to wind it twice.",
      liveSectionLabel: "Already in the sky",
      liveSectionHint: "Read the note behind how this started",
      liveBadge: "Live",
      auroraTitle: "Nordic Aurora Radar",
      auroraSummary:
        "Live Nordic aurora radar, so you know if it's worth heading outside tonight.",
      auroraCta: "Open Radar",
      spotTonight: "Tonight 15-City Ranking",
      spotGuide: "2026 Guide & App Comparison",
      spotCitiesToggle: "7 Top Aurora Cities",
      spotTromso: "Tromsø",
      spotLofoten: "Lofoten",
      spotAbisko: "Abisko",
      spotRovaniemi: "Rovaniemi",
      spotReykjavik: "Reykjavík",
      spotFairbanks: "Fairbanks",
      spotYellowknife: "Yellowknife",
      spotVerify: "Daily Verification",
      notePromptLive: "The -10°C night behind this",
      auroraOrigin:
        "Standing outside in -10°C Nordic wind with five weather tabs open, still guessing whether to head out. Turned out clear skies matter far more than the Kp number, so I built one calm page to answer the only question that counts: should I step outside tonight?",
      upcomingSectionLabel: "Three more winding up",
      upcomingSectionHint: "Open any card to read the thought behind it",
      statusProgress: "In Progress",
      statusProto: "Prototyping",
      statusBeta: "Private Beta",
      statusNext: "In Progress",
      statusSoon: "Brewing",
      notePromptLife: "Why dig into fine print",
      notePromptPsych: "Why only 30 quiet seconds",
      notePromptMusic: "When there’s no drummer",
      notePromptGame: "Why games without streaks",
      lifeTitle: "Life Ingredients",
      lifeSummary:
        "The fine print behind everyday life, distilled into interactive 90-second reads.",
      lifeOrigin:
        "Every everyday bill, label, and headline has public rules and real numbers behind it, just buried in fine print nobody has time to dig through. What if someone checked the facts first and turned them into a quiet, ad-free interactive read you can finish in 90 seconds? Currently fact-checking the first set of public datasets.",
      psychTitle: "Psychology & Relations",
      psychSummary:
        "No quizzes or clinical labels. Just 30 quiet seconds to make an unseen state tangible.",
      psychOrigin:
        "Most apps fight to keep you scrolling. What if a non-medical, zero-log tool did the opposite: stepping in only for the 30 seconds when your head gets loud or a conversation stalls, turning an unseen state into something your hands can feel, then quietly sending you back to real life?",
      musicTitle: "Music · Pocket Drummer",
      musicSummary:
        "Open it for real-time beat detection, 36 modern & studio grooves, 10 drum kits, plus Blind Beat & Pitch Run challenges.",
      musicCta: "Start Playing",
      drumBlindChallenge: "Blind Beat",
      drumPitchChallenge: "Pitch Run",
      drumBpm: "Mic BPM Detector",
      drumCajon: "Cajon for Guitar",
      drum54: "5/4 Jazz Loop",
      drumMoreToggle: "9 More Free Presets",
      drum78: "7/8 Odd-Meter",
      drum68: "6/8 Acoustic Ballad",
      drum34: "3/4 Folk Waltz",
      drumBossa: "Bossa Nova",
      drumSwing: "Jazz Brushes Swing",
      drumFunk: "City Pop / Funk",
      drumLofi: "Lo-Fi Boom-Bap",
      drumReggae: "Reggae One-Drop",
      drumJrock: "Fast J-Rock / Punk",
      musicOrigin:
        "When you're playing and singing without sheet music, a click track feels stiff, and scrolling through hundreds of drum presets kills the mood. Open Pocket Drummer on phone, tablet, or desktop—beat detection, echo cancellation, 36 modern & studio grooves, 10 drum kits, 5 color themes, plus Blind Beat and Pitch Run challenges all run locally in your browser, with no login and no audio uploaded.",
      gameTitle: "Mini-Games",
      gameSummary:
        "Three-minute browser games you can figure out in ten seconds.",
      gameOrigin:
        "Too many modern games nag with streaks and pop-ups until playing feels like a chore. What if a tiny browser game asked for nothing? No login, no ads, three minutes while coffee brews, and you close the tab feeling lighter.",
      footerNote: "© 2026 OhWhatIf · Zero cookies · Cookieless aggregate counts only",
      pageTitle: "OhWhatIf — Nordic Aurora Radar, Pocket Drummer & Quiet Web Tools",
      metaDescription:
        "OhWhatIf: Wind it twice. Let it drift. Tiny, ad-free web tools born from everyday what-if moments. Live: Nordic Aurora Radar and Pocket Drummer (offline session drummer with Blind Beat & Pitch Run challenges). In progress: Life Ingredients, Psychology & Relations, and Mini-Games."
    }
  };

  var WORK_TITLE_KEYS = ["auroraTitle", "lifeTitle", "psychTitle", "musicTitle", "gameTitle"];
  var WORK_ACCENTS = [
    [0.23, 0.84, 0.75], /* Aurora (#3ad6be) */
    [0.66, 0.91, 0.53], /* 生活成分表 (#a9e886) */
    [0.94, 0.49, 0.39], /* Psychology & Relations (#f07c64) */
    [0.33, 0.56, 0.96], /* Music (#5590f5) */
    [0.94, 0.72, 0.35]  /* Mini-Games (#f0b758) */
  ];
  var BASE_HORIZON_TINT = [0.22, 0.42, 0.68];

  /* Cached DOM references — zero per-frame DOM queries */
  var dom = {
    readout: null,
    ticks: null,
    windTrigger: null,
    cloudStageBtn: null,
    spectrumNav: null,
    spectrumDots: null,
    langGroup: null,
    langBtns: null,
    metaDesc: null,
    i18nNodes: null
  };

  var currentLang = "zh-Hant";
  var meterLastText = "";
  var meterLastTicks = -1;
  var meterLastTurnClass = 0;
  var activeDotLast = -2;
  var langFadeTimer = 0;
  var audioCtx = null;

  function cacheDom() {
    dom.readout = document.getElementById("altitude-readout");
    dom.ticks = document.querySelectorAll(".tension-tick");
    dom.windTrigger = document.getElementById("wind-trigger");
    dom.cloudStageBtn = document.getElementById("cloud-stage-btn");
    dom.spectrumNav = document.getElementById("spectrum-dots");
    dom.spectrumDots = document.querySelectorAll("[data-dot-work]");
    dom.langGroup = document.getElementById("lang-switch");
    dom.langBtns = document.querySelectorAll("[data-lang]");
    dom.metaDesc = document.querySelector('meta[name="description"]');
    dom.i18nNodes = document.querySelectorAll("[data-i18n]");
  }

  function setActiveWorkDot(idx) {
    if (idx === activeDotLast || !dom.spectrumNav || !dom.spectrumDots) return;
    activeDotLast = idx;
    dom.spectrumNav.classList.toggle("has-active", idx >= 0);
    for (var i = 0; i < dom.spectrumDots.length; i += 1) {
      dom.spectrumDots[i].classList.toggle("is-active", i === idx);
    }
  }

  /* Whisper-quiet horological brass ratchet click (100% Web Audio, zero assets, user-gesture only) */
  function playWindTick(turnLevel) {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();

      var now = audioCtx.currentTime;
      var pitch = 1.0 + Math.min(2, Math.max(0, turnLevel)) * 0.13;

      var osc = audioCtx.createOscillator();
      var clickGain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(1680 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(620 * pitch, now + 0.022);
      clickGain.gain.setValueAtTime(0.0001, now);
      clickGain.gain.linearRampToValueAtTime(0.040, now + 0.002);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
      osc.connect(clickGain);
      clickGain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.028);

      var body = audioCtx.createOscillator();
      var bodyGain = audioCtx.createGain();
      body.type = "sine";
      body.frequency.setValueAtTime(420 * pitch, now);
      body.frequency.exponentialRampToValueAtTime(240 * pitch, now + 0.035);
      bodyGain.gain.setValueAtTime(0.0001, now);
      bodyGain.gain.linearRampToValueAtTime(0.020, now + 0.003);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.040);
      body.connect(bodyGain);
      bodyGain.connect(audioCtx.destination);
      body.start(now);
      body.stop(now + 0.042);
    } catch (_) {
      // Ignore Web Audio restrictions cleanly.
    }
  }

  function detectInitialLanguage() {
    try {
      var params = new URLSearchParams(window.location.search);
      var q = (params.get("lang") || "").toLowerCase();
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

    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz === "Asia/Taipei" || tz === "Asia/Hong_Kong" || tz === "Asia/Macau") {
        return "zh-Hant";
      }
    } catch (_) {
      // Ignore Intl errors.
    }
    return "en";
  }

  function formatMeters(m) {
    return m.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " m";
  }

  function updateAltitudeUI(altitude, springEnergy, forceRefresh) {
    var layers = ALTITUDE_LAYERS[currentLang] || ALTITUDE_LAYERS["zh-Hant"];
    var meters = Math.round((400 + altitude * 8100) / 50) * 50;
    var layerIdx = 0;
    if (altitude >= 0.78) layerIdx = 3;
    else if (altitude >= 0.44) layerIdx = 2;
    else if (altitude >= 0.14) layerIdx = 1;

    var text = formatMeters(meters) + " · " + layers[layerIdx];
    if (forceRefresh || text !== meterLastText) {
      meterLastText = text;
      if (dom.readout) dom.readout.textContent = text;
    }

    var filledTicks = Math.max(0, Math.min(3, Math.ceil(springEnergy - 0.08)));
    if (forceRefresh || filledTicks !== meterLastTicks) {
      meterLastTicks = filledTicks;
      if (dom.ticks) {
        for (var i = 0; i < dom.ticks.length; i += 1) {
          dom.ticks[i].classList.toggle("is-filled", i < filledTicks);
        }
      }
      if (dom.windTrigger) {
        dom.windTrigger.classList.toggle("is-active", filledTicks > 0);
      }
    }
  }

  function commitLanguage(lang, skyCtrl) {
    currentLang = COPY[lang] ? lang : "zh-Hant";
    var dict = COPY[currentLang];
    document.documentElement.lang = currentLang;

    if (dom.i18nNodes) {
      for (var i = 0; i < dom.i18nNodes.length; i += 1) {
        var key = dom.i18nNodes[i].getAttribute("data-i18n");
        if (key && Object.prototype.hasOwnProperty.call(dict, key)) {
          dom.i18nNodes[i].textContent = dict[key];
        }
      }
    }

    if (dom.langGroup) dom.langGroup.setAttribute("aria-label", dict.langGroupLabel);
    if (dom.spectrumNav && dict.spectrumNavLabel) {
      dom.spectrumNav.setAttribute("aria-label", dict.spectrumNavLabel);
    }
    if (dom.spectrumDots) {
      for (var k = 0; k < dom.spectrumDots.length; k += 1) {
        var tKey = WORK_TITLE_KEYS[k];
        if (tKey && dict[tKey]) {
          dom.spectrumDots[k].setAttribute("aria-label", dict[tKey]);
          dom.spectrumDots[k].setAttribute("title", dict[tKey]);
        }
      }
    }
    if (dom.windTrigger && dict.windTriggerLabel) {
      dom.windTrigger.setAttribute("aria-label", dict.windTriggerLabel);
    }
    if (dom.cloudStageBtn && dict.windTriggerLabel) {
      dom.cloudStageBtn.setAttribute("aria-label", dict.windTriggerLabel);
    }
    if (dict.pageTitle) {
      document.title = dict.pageTitle;
    }
    var tonightLink = document.getElementById("link-aurora-tonight");
    if (tonightLink) {
      tonightLink.setAttribute("href", currentLang === "en" ? "/aurora-tonight/" : "/zh/aurora-tonight/");
    }
    var guideLink = document.getElementById("link-aurora-guide");
    if (guideLink) {
      guideLink.setAttribute("href", currentLang === "en" ? "/aurora-guide/" : "/zh/aurora-guide/");
    }
    var spotLinks = document.querySelectorAll("[data-spot-slug]");
    for (var sIdx = 0; sIdx < spotLinks.length; sIdx += 1) {
      var slug = spotLinks[sIdx].getAttribute("data-spot-slug");
      if (slug) {
        spotLinks[sIdx].setAttribute(
          "href",
          (currentLang === "en" ? "/aurora-tonight/" : "/zh/aurora-tonight/") + slug + "/"
        );
      }
    }
    var drummerLink = document.getElementById("link-pocket-drummer");
    if (drummerLink) {
      drummerLink.setAttribute("href", currentLang === "en" ? "/nodrummer/?lang=en" : "/nodrummer/");
    }
    var blindLink = document.getElementById("link-pocket-blind");
    if (blindLink) {
      blindLink.setAttribute("href", currentLang === "en" ? "/nodrummer/?mode=blind&lang=en" : "/nodrummer/?mode=blind");
    }
    var pitchLink = document.getElementById("link-pocket-pitch");
    if (pitchLink) {
      pitchLink.setAttribute("href", currentLang === "en" ? "/nodrummer/?mode=pitch&lang=en" : "/nodrummer/?mode=pitch");
    }
    var drumLinks = document.querySelectorAll("[data-drum-slug]");
    for (var dIdx = 0; dIdx < drumLinks.length; dIdx += 1) {
      var dSlug = drumLinks[dIdx].getAttribute("data-drum-slug");
      if (dSlug) {
        drumLinks[dIdx].setAttribute(
          "href",
          (currentLang === "en" ? "/drum-beats/" : "/zh/drum-beats/") + dSlug + "/"
        );
      }
    }
    if (dom.metaDesc && dict.metaDescription) {
      dom.metaDesc.setAttribute("content", dict.metaDescription);
    }

    if (dom.langBtns) {
      for (var j = 0; j < dom.langBtns.length; j += 1) {
        var btnLang = dom.langBtns[j].getAttribute("data-lang");
        dom.langBtns[j].setAttribute("aria-pressed", btnLang === currentLang ? "true" : "false");
      }
    }

    if (skyCtrl) {
      var st = skyCtrl.getState();
      updateAltitudeUI(st.altitude, st.energy, true);
    } else {
      updateAltitudeUI(0, 0, true);
    }
  }

  function syncLanguageUrl(lang) {
    try {
      if (!window.history || typeof window.history.replaceState !== "function") return;
      var url = new URL(window.location.href);
      var param = lang === "en" ? "en" : "zh";
      if (url.searchParams.get("lang") === param) return;
      url.searchParams.set("lang", param);
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (_) {
      // Ignore restricted History API environments.
    }
  }

  function switchLanguageSmooth(nextLang, skyCtrl, prefersReduced) {
    if (nextLang === currentLang) return;
    syncLanguageUrl(nextLang);
    if (prefersReduced) {
      commitLanguage(nextLang, skyCtrl);
      return;
    }
    if (langFadeTimer) window.clearTimeout(langFadeTimer);
    document.body.classList.add("is-lang-fading");
    langFadeTimer = window.setTimeout(function () {
      commitLanguage(nextLang, skyCtrl);
      window.requestAnimationFrame(function () {
        document.body.classList.remove("is-lang-fading");
      });
    }, 135);
  }

  /* ============================================================
     2. Pure-GLSL 0-Raymarch Sky & HD-1 Wind-Up Cloud Pipeline
     - Early-out bounding box skips ~75% of heavy cloud SDF pixels
     - CPU-hoisted trig (u_pitchCS, u_keyCS, u_cloudPos)
     - Full scroll-fade early-out when u_cloudAlpha <= 0.002
     - WebGL ES 1.00 safe (zero pow() on signed expressions)
     ============================================================ */
  var VERTEX_SRC =
    "attribute vec2 a_pos;" +
    "void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }";

  var FRAGMENT_SRC = [
    "precision highp float;",
    "uniform vec2 u_res;",
    "uniform float u_time;",
    "uniform float u_drift;",
    "uniform vec2 u_ptr;",
    "uniform float u_scroll;",
    "uniform float u_alt;",
    "uniform float u_energy;",
    "uniform float u_keyAngle;",
    "uniform vec2 u_keyCS;",
    "uniform vec2 u_pitchCS;",
    "uniform float u_speed;",
    "uniform float u_pulse;",
    "uniform float u_hover;",
    "uniform float u_waveAmp;",
    "uniform float u_waveFreq;",
    "uniform vec3 u_accent;",
    "uniform vec2 u_cloudPos;",
    "uniform float u_cloudScale;",
    "uniform float u_wide;",
    "uniform float u_cloudDepth;",
    "uniform float u_meteor;",
    "",
    "float sq(float x){ return x * x; }",
    "float ign(vec2 xy){",
    "  return fract(52.9829189 * fract(dot(xy, vec2(0.06711056, 0.00583715))));",
    "}",
    "float hash21(vec2 p){",
    "  p = fract(p * vec2(234.34, 435.345));",
    "  p += dot(p, p + 34.23);",
    "  return fract(p.x * p.y);",
    "}",
    "float sdRBox(vec2 p, vec2 b, float r){",
    "  vec2 d = abs(p) - b + r;",
    "  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;",
    "}",
    "float smin(float a, float b, float k){",
    "  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);",
    "  return mix(b, a, h) - k * h * (1.0 - h);",
    "}",
    "float cloudLocal(vec2 q){",
    "  float c1 = length(q - vec2(-0.088, -0.016)) - 0.072;",
    "  float c2 = length(q - vec2(-0.006, 0.036)) - 0.098;",
    "  float c3 = length(q - vec2(0.094, -0.014)) - 0.066;",
    "  float belly = sdRBox(q - vec2(0.002, -0.046), vec2(0.094, 0.026), 0.022);",
    "  float d = smin(smin(c1, c2, 0.032), c3, 0.032);",
    "  d = smin(d, belly, 0.022);",
    "  return max(d, -(q.y + 0.072));",
    "}",
    "float starLayer(vec2 p, float scale, float t){",
    "  vec2 gv = fract(p * scale) - 0.5;",
    "  vec2 id = floor(p * scale);",
    "  float h = hash21(id);",
    "  if (h < 0.86) return 0.0;",
    "  vec2 offs = vec2(fract(h * 19.3) - 0.5, fract(h * 47.7) - 0.5) * 0.62;",
    "  float d = length(gv - offs);",
    "  float twinkle = 0.65 + 0.35 * sin(t * (1.4 + fract(h * 13.0) * 2.2) + h * 40.0);",
    "  return smoothstep(0.055, 0.0, d) * twinkle * (h - 0.86) * 6.5;",
    "}",
    "float cirrusBand(vec2 p, float y0, float drift, float freq, float width){",
    "  float x = p.x - drift;",
    "  float wave = sin(x * freq) * 0.030 + sin(x * freq * 2.1 + 1.4) * 0.013;",
    "  float band = exp(-sq((p.y - y0 - wave) / width));",
    "  float breakMask = 0.45 + 0.55 * sin(x * 1.45 + y0 * 9.0);",
    "  return band * clamp(breakMask, 0.0, 1.0);",
    "}",
    "float moteLayer(vec2 p, float drift, float speed){",
    "  vec2 q = p * 7.8 + vec2(-drift * 2.4, drift * 0.22);",
    "  vec2 gv = fract(q) - 0.5;",
    "  vec2 id = floor(q);",
    "  float h = hash21(id);",
    "  if (h < 0.84) return 0.0;",
    "  vec2 offs = vec2(fract(h * 31.1) - 0.5, fract(h * 17.7) - 0.5) * 0.60;",
    "  float d = length(gv - offs);",
    "  return smoothstep(0.036, 0.0, d) * smoothstep(0.08, 0.55, speed) * 0.20;",
    "}",
    "",
    "void main(){",
    "  vec2 uv = gl_FragCoord.xy / u_res;",
    "  float invH = 1.0 / max(1.0, u_res.y);",
    "  float asp = u_res.x * invH;",
    "  vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);",
    "  vec2 m = vec2((u_ptr.x - 0.5) * asp, (1.0 - u_ptr.y) - 0.5);",
    "  float alt = clamp(u_alt, 0.0, 1.0);",
    "  float en = clamp(u_energy, 0.0, 1.0);",
    "  float spd = clamp(u_speed, 0.0, 1.0);",
    "",
    "  /* Plane 0: Calm V4-A Mineral Altitude Atmospheric Gradient */",
    "  float a1 = smoothstep(0.0, 0.36, alt);",
    "  float a2 = smoothstep(0.30, 0.70, alt);",
    "  float a3 = smoothstep(0.64, 1.0, alt);",
    "  float warmVis = a2 * (1.0 - a3 * 0.35);",
    "",
    "  vec3 zenith = mix(mix(mix(vec3(0.034, 0.044, 0.068), vec3(0.044, 0.082, 0.155), a1), vec3(0.038, 0.068, 0.138), a2), vec3(0.020, 0.029, 0.064), a3);",
    "  vec3 horizon = mix(mix(mix(vec3(0.066, 0.090, 0.136), vec3(0.098, 0.165, 0.258), a1), vec3(0.155, 0.194, 0.278), a2), vec3(0.088, 0.136, 0.222), a3);",
    "  vec3 col = mix(horizon, zenith, smoothstep(0.02, 0.96, uv.y));",
    "",
    "  /* Mineral horizon warmth above the cloud deck (5,200m+) */",
    "  if (warmVis > 0.002) {",
    "    float sunBand = exp(-sq((uv.y - (0.38 - alt * 0.14)) * 3.4));",
    "    col += vec3(0.88, 0.64, 0.42) * sunBand * warmVis * 0.16;",
    "    col += vec3(0.82, 0.48, 0.42) * exp(-sq((uv.y - 0.22) * 4.2)) * warmVis * 0.07;",
    "  }",
    "",
    "  /* Quiet upper-atmosphere limb veil at stratosphere edge */",
    "  if (a3 > 0.002) {",
    "    float curtain = sin(p.x * 4.5 - u_drift * 0.45) * 0.045;",
    "    float upperLimb = exp(-sq((uv.y - (0.76 + curtain)) * 3.6)) * exp(-sq((p.x - 0.08) * 0.95));",
    "    col += mix(vec3(0.32, 0.72, 0.70), vec3(0.42, 0.58, 0.86), uv.y) * upperLimb * a3 * 0.12;",
    "  }",
    "",
    "  /* Subtle horizon refraction from hovered or opened work card */",
    "  col += u_accent * exp(-length(p - vec2(0.08, -0.44) - m * 0.06) * 1.75) * 0.12;",
    "",
    "  /* Stratospheric Starfield */",
    "  float starMask = smoothstep(0.36, 0.92, alt) * smoothstep(0.24, 0.86, uv.y);",
    "  if (starMask > 0.005) {",
    "    float s1 = starLayer(p - vec2(u_drift * 0.025, 0.0), 11.5, u_time);",
    "    float s2 = starLayer(p - vec2(u_drift * 0.012, -0.4), 19.5, u_time * 0.8);",
    "    col += vec3(0.92, 0.94, 0.98) * (s1 * 0.72 + s2 * 0.42) * starMask;",
    "  }",
    "",
    "  /* 8,500m Stratosphere Easter Egg: Quiet Silver Shooting Star */",
    "  if (u_meteor > 0.001 && u_meteor < 0.999) {",
    "    vec2 mStart = vec2(-0.52 * asp, 0.44);",
    "    vec2 mDir = vec2(0.9206, -0.3905);",
    "    vec2 mHead = mStart + mDir * (u_meteor * (0.78 * asp + 0.35));",
    "    vec2 mRel = p - mHead;",
    "    float along = dot(mRel, mDir);",
    "    float across = abs(dot(mRel, vec2(-mDir.y, mDir.x)));",
    "    float tailLen = 0.24;",
    "    float tailT = clamp(-along / tailLen, 0.0, 1.0);",
    "    float tailMask = step(along, 0.012) * smoothstep(tailLen, 0.0, -along);",
    "    float streak = exp(-sq(across / (0.0014 + tailT * 0.0030))) * tailMask * sq(1.0 - tailT);",
    "    float head = exp(-dot(mRel, mRel) / 0.000032);",
    "    float env = smoothstep(0.0, 0.14, u_meteor) * smoothstep(1.0, 0.55, u_meteor);",
    "    col += (vec3(0.99, 0.97, 0.92) * head * 1.15 + vec3(0.84, 0.90, 0.98) * streak * 0.72) * env;",
    "  }",
    "",
    "  /* Plane 1: Silky High-Altitude Cirrus Wind Ribbons */",
    "  vec3 cirrusTint = mix(vec3(0.62, 0.72, 0.84), vec3(0.92, 0.79, 0.64), warmVis * 0.65);",
    "  float cir1 = cirrusBand(p - m * 0.015, 0.30 - alt * 0.10, u_drift * 0.42, 2.3, 0.055);",
    "  float cir2 = cirrusBand(p - m * 0.022, 0.04 - alt * 0.16, u_drift * 0.58, 1.85, 0.070);",
    "  col += cirrusTint * (cir1 * 0.042 + cir2 * 0.036) * (0.55 + spd * 0.75);",
    "",
    "  /* Plane 2: 3-Cloud Mid-Altitude Cloud Deck (AABB culled per cloud) */",
    "  vec3 deckCol = mix(vec3(0.50, 0.60, 0.74), vec3(0.90, 0.78, 0.64), warmVis * 0.60);",
    "  float span = max(2.2, asp * 1.45 + 1.0);",
    "  vec2 qA = p - (vec2(-span * 0.5 + mod(u_drift * 0.52 + 0.35, span), 0.20 - alt * 0.27 + u_scroll * 0.06) - m * 0.024);",
    "  if (abs(qA.x) < 0.92 && abs(qA.y) < 0.72) {",
    "    float dFarA = cloudLocal(qA / 1.38) * 1.38;",
    "    col += deckCol * exp(-max(0.0, dFarA) * 11.5) * (0.095 + a1 * 0.03);",
    "  }",
    "",
    "  vec2 qB = p - (vec2(-span * 0.5 + mod(u_drift * 0.78 + 1.45, span), -0.04 - alt * 0.24 + u_scroll * 0.08) - m * 0.036);",
    "  if (abs(qB.x) < 0.80 && abs(qB.y) < 0.62) {",
    "    float dFarB = cloudLocal(qB / 1.15) * 1.15;",
    "    col += mix(deckCol, vec3(0.84, 0.88, 0.94), 0.25) * exp(-max(0.0, dFarB) * 12.0) * (0.082 + spd * 0.03);",
    "  }",
    "",
    "  vec2 qC = p - (vec2(-span * 0.5 + mod(u_drift * 0.96 + 2.25, span), -0.26 - alt * 0.22 + u_scroll * 0.10) - m * 0.048);",
    "  if (abs(qC.x) < 1.06 && abs(qC.y) < 0.82) {",
    "    float dFarC = cloudLocal(qC / 1.68) * 1.68;",
    "    col += mix(deckCol, u_accent, 0.14) * exp(-max(0.0, dFarC) * 10.0) * 0.072;",
    "  }",
    "",
    "  /* High-altitude pinpoint ice/air motes */",
    "  if (spd > 0.08) {",
    "    col += vec3(0.90, 0.93, 0.96) * moteLayer(p, u_drift, spd);",
    "  }",
    "  vec3 skyBeforeHero = col / (1.0 + col * 0.22);",
    "",
    "  /* Plane 3: Hero Wind-Up Cloud (3D perspective recession into deep twilight sky) */",
    "  if (u_cloudDepth < 0.995) {",
    "    vec2 cc = u_cloudPos - m * (0.014 + u_wide * 0.032);",
    "    float clScale = u_cloudScale;",
    "    vec2 cpRaw = (p - cc) / clScale;",
    "    mat2 pitchMat = mat2(u_pitchCS.x, -u_pitchCS.y, u_pitchCS.y, u_pitchCS.x);",
    "    vec2 cp = pitchMat * cpRaw;",
    "",
    "    /* M4 Curved 3D Wind-Tunnel Double-Helix Wake */",
    "    vec2 hubRaw = mat2(u_pitchCS.x, u_pitchCS.y, -u_pitchCS.y, u_pitchCS.x) * vec2(0.212, -0.014);",
    "    float wx = cpRaw.x - hubRaw.x;",
    "    if (wx > -0.012 && spd > 0.022 && abs(cpRaw.y) < 0.38) {",
    "      float wxPos = max(0.0, wx);",
    "      float wakeSpd = 0.26 + spd * 0.26;",
    "      float tau = wxPos / wakeSpd;",
    "      float curveY = ((sin((u_time - tau) * u_waveFreq) - sin(u_time * u_waveFreq)) * u_waveAmp) / clScale;",
    "      float yRef = hubRaw.y + curveY;",
    "      float rad = 0.044 * (1.0 + wxPos * 1.10);",
    "      float ph1 = u_keyAngle - wxPos * 22.0;",
    "      float ph2 = ph1 + 3.1415926;",
    "      float y1 = yRef + cos(ph1) * rad;",
    "      float y2 = yRef + cos(ph2) * rad;",
    "      float z1 = sin(ph1);",
    "      float z2 = sin(ph2);",
    "      float invW = 1.0 / (0.0034 + wxPos * 0.015);",
    "      float h1 = exp(-sq((cpRaw.y - y1) * invW)) * (0.44 + 0.56 * max(-0.45, z1));",
    "      float h2 = exp(-sq((cpRaw.y - y2) * invW)) * (0.44 + 0.56 * max(-0.45, z2));",
    "      float tube = exp(-sq((cpRaw.y - yRef) / (rad * 1.24))) * 0.055;",
    "      float env = smoothstep(-0.008, 0.022, wx) * exp(-wxPos * 2.35) * smoothstep(0.022, 0.42, spd);",
    "      vec3 colSilver = mix(vec3(0.96, 0.94, 0.90), vec3(0.88, 0.91, 0.95), smoothstep(0.0, 0.30, wxPos));",
    "      col += (colSilver * h1 * 0.42 + vec3(0.76, 0.81, 0.87) * h2 * 0.34 + vec3(0.90, 0.89, 0.86) * tube) * env;",
    "    }",
    "",
    "    /* Restrained swept-arc hairline around spinning blades at speed */",
    "    if (spd > 0.30 && cp.x > 0.16 && cp.x < 0.27 && abs(cp.y + 0.014) < 0.10) {",
    "      float arcD = abs(length((cp - vec2(0.212, -0.014)) * vec2(4.2, 1.0)) - 0.070);",
    "      float propArc = smoothstep(0.0040, 0.0, arcD) * smoothstep(0.30, 0.90, spd) * 0.14;",
    "      col += vec3(0.92, 0.88, 0.80) * propArc;",
    "    }",
    "",
    "    /* Barometric Wind-Click Ripple expanding calmly from the key socket */",
    "    if (u_pulse > 0.001 && u_pulse < 0.999) {",
    "      float pr = length(cpRaw - vec2(0.16, -0.014));",
    "      float targetR = 0.06 + u_pulse * 0.56;",
    "      float ring = exp(-sq((pr - targetR) * 34.0));",
    "      col += vec3(0.94, 0.91, 0.86) * ring * sq(1.0 - u_pulse) * 0.24;",
    "    }",
    "",
    "    /* Subtle 22-degree Ice-Crystal Atmospheric Halo at High Altitude */",
    "    if (alt > 0.50) {",
    "      float haloR = length(cpRaw - vec2(0.01, 0.01));",
    "      float haloMask = smoothstep(0.50, 0.95, alt);",
    "      col += vec3(0.95, 0.82, 0.60) * exp(-sq((haloR - 0.265) * 22.0)) * haloMask * 0.09;",
    "      col += vec3(0.68, 0.84, 0.94) * exp(-sq((haloR - 0.285) * 16.0)) * haloMask * 0.08;",
    "    }",
    "",
    "    /* Filmic sky curve BEFORE Hero Cloud so satin-ivory stays luminous & crisp */",
    "    col = col / (1.0 + col * 0.22);",
    "",
    "    /* Tight AABB early-out around HD-1 Cloud + Shadow + Propeller (~75% GPU fragment savings) */",
    "    if (cpRaw.x > -0.34 && cpRaw.x < 0.34 && cpRaw.y > -0.28 && cpRaw.y < 0.28) {",
    "      float breath = sin(u_time * (2.3 + spd * 2.1)) * (0.012 + spd * 0.018);",
    "      float stretchX = 1.0 + spd * 0.068 + breath;",
    "      float squashY = 1.0 - spd * 0.030 - breath * 0.75;",
    "      vec2 cpCloud = vec2((cp.x - cp.y * (spd * 0.072)) / stretchX, cp.y / squashY);",
    "",
    "      float ca = u_keyCS.x;",
    "      float sa = u_keyCS.y;",
    "      float yMid = -0.014;",
    "      float b1y = yMid + ca * 0.044;",
    "      float b2y = yMid - ca * 0.044;",
    "      float b1h = max(0.015, abs(ca) * 0.041);",
    "      float b1w = 0.030 * (1.0 + 0.14 * sa);",
    "      float b2w = 0.030 * (1.0 - 0.14 * sa);",
    "      float stem = sdRBox(cp - vec2(0.158, yMid), vec2(0.052, 0.012), 0.0055);",
    "      float collar = sdRBox(cp - vec2(0.190, yMid), vec2(0.0055, 0.0172), 0.0022);",
    "      float collarGroove = sdRBox(cp - vec2(0.1965, yMid), vec2(0.0018, 0.0155), 0.001);",
    "      float blade1 = sdRBox(cp - vec2(0.212, b1y), vec2(b1w, b1h), min(b1w, b1h) * 0.96);",
    "      float blade2 = sdRBox(cp - vec2(0.212, b2y), vec2(b2w, b1h), min(b2w, b1h) * 0.96);",
    "      float hub = length((cp - vec2(0.212, yMid)) * vec2(1.08, 1.0)) - 0.0148;",
    "      float rivet = length(cp - vec2(0.212, yMid)) - 0.0054;",
    "",
    "      float clLocalD = cloudLocal(cpCloud);",
    "      float clD = clLocalD * clScale;",
    "      float shD = cloudLocal(cpCloud - vec2(0.004, -0.016)) * clScale;",
    "      float shVis = 1.0 - smoothstep(0.0, 0.50, u_cloudDepth);",
    "      col *= 1.0 - 0.42 * shVis * exp(-max(0.0, shD) * 28.0);",
    "",
    "      float aa = invH * (0.95 + sq(u_cloudDepth) * 6.5);",
    "      float sY = clamp((cp.y - (yMid - 0.012)) / 0.024, 0.0, 1.0);",
    "      vec3 stemCol = mix(vec3(0.41, 0.27, 0.15), vec3(0.89, 0.73, 0.48), smoothstep(0.08, 0.78, sY)) + vec3(0.16) * exp(-sq((sY - 0.72) * 7.5));",
    "      vec3 collarCol = mix(vec3(0.46, 0.30, 0.16), vec3(0.95, 0.82, 0.58), smoothstep(0.08, 0.82, sY)) + vec3(0.18) * exp(-sq((sY - 0.74) * 8.0));",
    "      float hubR = length(cp - vec2(0.209, yMid + 0.003)) / 0.015;",
    "      vec3 hubCol = mix(vec3(0.96, 0.84, 0.59), vec3(0.48, 0.31, 0.17), clamp(hubR, 0.0, 1.0));",
    "      float b1Rim = smoothstep(-0.0045, 0.0, blade1) * smoothstep(0.001, -0.001, blade1) * 0.24;",
    "      float b2Rim = smoothstep(-0.0045, 0.0, blade2) * smoothstep(0.001, -0.001, blade2) * 0.24;",
    "      float b1Spec = exp(-sq((cp.x - (0.212 - b1w * 0.28)) / (b1w * 0.24))) * smoothstep(-0.15, 0.65, sa) * 0.20;",
    "      float b2Spec = exp(-sq((cp.x - (0.212 - b2w * 0.28)) / (b2w * 0.24))) * smoothstep(-0.15, 0.65, -sa) * 0.20;",
    "      float b1Grad = clamp((cp.y - (b1y - b1h)) / max(0.001, b1h * 2.0), 0.0, 1.0);",
    "      float b2Grad = clamp((cp.y - (b2y - b1h)) / max(0.001, b1h * 2.0), 0.0, 1.0);",
    "      vec3 b1Col = mix(vec3(0.76, 0.54, 0.26), vec3(0.96, 0.86, 0.63), b1Grad) * (0.86 + 0.14 * sa) + vec3(b1Spec + b1Rim + u_hover * 0.06);",
    "      vec3 b2Col = mix(vec3(0.70, 0.33, 0.26), vec3(0.91, 0.58, 0.50), b2Grad) * (0.86 - 0.14 * sa) + vec3(b2Spec + b2Rim + u_hover * 0.06);",
    "      float m1 = smoothstep(aa, -aa, blade1 * clScale);",
    "      float m2 = smoothstep(aa, -aa, blade2 * clScale);",
    "      float mStem = smoothstep(aa, -aa, stem * clScale);",
    "      float mHub = smoothstep(aa, -aa, hub * clScale);",
    "      float mCollar = smoothstep(aa, -aa, collar * clScale);",
    "      float mGroove = smoothstep(aa, -aa, collarGroove * clScale);",
    "      float mRivet = smoothstep(aa, -aa, rivet * clScale);",
    "      if (sa >= 0.0) {",
    "        col = mix(col, b2Col, m2);",
    "        col = mix(col, stemCol, mStem);",
    "        col = mix(col, collarCol, mCollar);",
    "        col = mix(col, vec3(0.25, 0.15, 0.08), mGroove * 0.70);",
    "        col = mix(col, hubCol, mHub);",
    "        col = mix(col, vec3(0.30, 0.19, 0.10), mRivet);",
    "        col = mix(col, b1Col, m1);",
    "      } else {",
    "        col = mix(col, b1Col, m1);",
    "        col = mix(col, stemCol, mStem);",
    "        col = mix(col, collarCol, mCollar);",
    "        col = mix(col, vec3(0.25, 0.15, 0.08), mGroove * 0.70);",
    "        col = mix(col, hubCol, mHub);",
    "        col = mix(col, vec3(0.30, 0.19, 0.10), mRivet);",
    "        col = mix(col, b2Col, m2);",
    "      }",
    "",
    "      /* HD-1 Apple Tactile Satin Cloud (C-Infinity metaball dome normal) */",
    "      float clMask = smoothstep(aa, -aa, clD);",
    "      if (clMask > 0.001) {",
    "        vec2 d1 = cpCloud - vec2(-0.084, -0.016);",
    "        vec2 d2 = cpCloud - vec2(-0.006, 0.032);",
    "        vec2 d3 = cpCloud - vec2(0.088, -0.014);",
    "        float g1 = 0.78 * exp(-dot(d1, d1) / 0.0062);",
    "        float g2 = 1.08 * exp(-dot(d2, d2) / 0.0108);",
    "        float g3 = 0.70 * exp(-dot(d3, d3) / 0.0054);",
    "        vec2 domeGrad = -(d1 * (g1 / 0.0031) + d2 * (g2 / 0.0054) + d3 * (g3 / 0.0027));",
    "        float botRoll = smoothstep(-0.024, -0.072, cpCloud.y);",
    "        vec3 N = normalize(vec3(-domeGrad.x * 0.052, -domeGrad.y * 0.052 - botRoll * 0.56, 0.84));",
    "        float diff = clamp(dot(N, vec3(-0.42118, 0.74208, 0.52146)), 0.0, 1.0);",
    "        vec3 shadowBase = mix(vec3(0.52, 0.58, 0.68), vec3(0.58, 0.58, 0.67), warmVis * 0.35);",
    "        vec3 litBase = mix(vec3(0.99, 0.985, 0.97), vec3(1.0, 0.97, 0.92), warmVis * 0.45);",
    "        vec3 clShade = mix(shadowBase, vec3(0.88, 0.90, 0.93), smoothstep(0.10, 0.56, diff));",
    "        clShade = mix(clShade, litBase, smoothstep(0.48, 0.92, diff));",
    "        clShade *= 1.0 - smoothstep(-0.030, -0.072, cpCloud.y) * 0.16;",
    "        float topRim = smoothstep(-0.0055, 0.0, clLocalD) * smoothstep(-0.02, 0.06, cpCloud.y - cpCloud.x * 0.25);",
    "        clShade += vec3(0.99, 0.98, 0.95) * topRim * 0.18;",
    "        float springPulse = 0.88 + 0.12 * sin(u_time * 2.6);",
    "        clShade += vec3(0.95, 0.76, 0.46) * exp(-length(cpCloud - vec2(0.135, -0.014)) * 12.0) * (0.08 + en * springPulse * 0.14);",
    "        vec2 sockP = (cpCloud - vec2(0.148, -0.014)) / vec2(0.012, 0.022);",
    "        clShade *= 1.0 - smoothstep(1.1, 0.35, length(sockP)) * 0.22;",
    "        col = mix(col, clShade, clMask);",
    "      }",
    "",
    "      /* Rayleigh aerial perspective veil strictly on the receding cloud + brass */",
    "      if (u_cloudDepth > 0.002) {",
    "        float objAlpha = max(max(max(m1, m2), max(mStem, mHub)), max(mCollar, clMask));",
    "        if (objAlpha > 0.001) {",
    "          float haze = smoothstep(0.04, 0.86, u_cloudDepth);",
    "          vec3 veilCol = mix(skyBeforeHero, vec3(0.34, 0.45, 0.62), 0.28 * (1.0 - smoothstep(0.42, 0.96, u_cloudDepth)));",
    "          col = mix(col, veilCol, objAlpha * haze * 0.88);",
    "        }",
    "      }",
    "    }",
    "    float farFade = 1.0 - smoothstep(0.46, 1.0, u_cloudDepth);",
    "    col = mix(skyBeforeHero, col, farFade);",
    "  } else {",
    "    col = skyBeforeHero;",
    "  }",
    "",
    "  /* Plane 4: Ultra-subtle Foreground Mist Filament */",
    "  if (spd > 0.15) {",
    "    float fgWisp = cirrusBand(p - m * 0.075, 0.16 - alt * 0.06, u_drift * 1.52, 1.35, 0.042);",
    "    col += mix(vec3(0.78, 0.85, 0.94), vec3(0.96, 0.88, 0.76), warmVis * 0.45) * fgWisp * smoothstep(0.15, 0.85, spd) * 0.032;",
    "  }",
    "",
    "  /* IGN anti-banding dither */",
    "  col += (ign(gl_FragCoord.xy) - 0.5) / 255.0 * 1.4;",
    "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  function createSkyPipeline(gl) {
    function compile(type, src) {
      var shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    }

    var vs = compile(gl.VERTEX_SHADER, VERTEX_SRC);
    var fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SRC);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }

    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    return {
      prog: prog,
      locs: {
        res: gl.getUniformLocation(prog, "u_res"),
        time: gl.getUniformLocation(prog, "u_time"),
        drift: gl.getUniformLocation(prog, "u_drift"),
        ptr: gl.getUniformLocation(prog, "u_ptr"),
        scroll: gl.getUniformLocation(prog, "u_scroll"),
        alt: gl.getUniformLocation(prog, "u_alt"),
        energy: gl.getUniformLocation(prog, "u_energy"),
        keyAngle: gl.getUniformLocation(prog, "u_keyAngle"),
        keyCS: gl.getUniformLocation(prog, "u_keyCS"),
        pitchCS: gl.getUniformLocation(prog, "u_pitchCS"),
        speed: gl.getUniformLocation(prog, "u_speed"),
        pulse: gl.getUniformLocation(prog, "u_pulse"),
        hover: gl.getUniformLocation(prog, "u_hover"),
        waveAmp: gl.getUniformLocation(prog, "u_waveAmp"),
        waveFreq: gl.getUniformLocation(prog, "u_waveFreq"),
        accent: gl.getUniformLocation(prog, "u_accent"),
        cloudPos: gl.getUniformLocation(prog, "u_cloudPos"),
        cloudScale: gl.getUniformLocation(prog, "u_cloudScale"),
        wide: gl.getUniformLocation(prog, "u_wide"),
        cloudDepth: gl.getUniformLocation(prog, "u_cloudDepth"),
        meteor: gl.getUniformLocation(prog, "u_meteor")
      }
    };
  }

  /* ============================================================
     3. 120Hz Frame-Rate-Independent Physics & VSync Sky Engine
     - Exact exponential damping (identical feel at 60/120/144Hz)
     - Sub-stepped 2nd-order springs (zero drift across refresh rates)
     - Zero per-frame DOM reads & zero per-frame heap allocations
     - Automatic WebGL contextlost / contextrestored recovery
     ============================================================ */
  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function damp(cur, target, lambda, dt) {
    return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
  }

  function getDocOffsetTop(el) {
    var y = 0;
    while (el) {
      y += el.offsetTop || 0;
      el = el.offsetParent;
    }
    return y;
  }

  function initWindUpSky(cardBadges) {
    var canvas = document.getElementById("sky-canvas");
    if (!canvas) return null;

    var gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power"
    });
    if (!gl) return null;

    var pipe = createSkyPipeline(gl);
    if (!pipe) return null;

    var motionMql = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var prefersReduced = Boolean(motionMql && motionMql.matches);
    var contextLost = false;

    /* Cached viewport & stage metrics (updated only on resize/load, never per-frame) */
    var viewW = Math.max(1, canvas.clientWidth || window.innerWidth);
    var viewH = Math.max(1, canvas.clientHeight || window.innerHeight);
    var scrollYNow = window.scrollY || 0;
    var maxScrollPx = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var stageCenterDocY = 154;
    var stageHeightPx = 158;
    var headerEl = document.querySelector(".masthead");
    var titleEl = document.getElementById("studio-title");

    /* Pre-allocated placement struct (zero GC allocations at 120Hz) */
    var placement = { x: 0.34, y: 0.215, scale: 1.04, wide: 1.0, depth: 0.0 };

    /* Input, scroll, & color state */
    var targetPtr = { x: 0.62, y: 0.34 };
    var ptr = { x: 0.62, y: 0.34, vx: 0, vy: 0 };
    var targetScroll = Math.max(0, Math.min(1, scrollYNow / maxScrollPx));
    var scrollVal = targetScroll;
    var focusWork = -1;
    var stickyWork = -1;
    var stickyTimer = 0;
    var curAcc = BASE_HORIZON_TINT.slice();

    /* Physical clockwork mainspring, buoyancy, pitch & ripple state */
    var springEnergy = 0.0; /* 0..3 turns */
    var holdTimer = 0.0;
    var altitude = 0.0;     /* 0..1 normalized (400m..8,500m) */
    var altVel = 0.0;
    var crankTarget = 0.0;
    var crankAngle = 0.0;
    var crankVel = 0.0;
    var unwindAngle = 0.0;
    var driftPhase = 0.0;
    var airSpeed = 0.0;
    var pitchVal = 0.0;
    var pulseProgress = 1.0;
    var hoverTarget = 0.0;
    var hoverVal = 0.0;
    var isHoveringCloud = false;
    var waveFreq = 0.96;
    var waveAmp = 0.012;
    var elapsedNow = 0.0;

    function isInteractiveTarget(target) {
      if (!target || !target.closest) return false;
      return Boolean(
        target.closest("a, button, summary, details, .featured-cloud, .cloud-card, header, footer")
      );
    }

    /* Hardware-tier & Dynamic Resolution Scaling (DRS) state */
    var isLowSpecDevice = Boolean(
      (navigator.connection && navigator.connection.saveData) ||
      (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 2) ||
      (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2)
    );
    var drsScale = 1.0;
    var emaFrameMs = 16.0;
    var slowFrames = 0;
    var fastFrames = 0;
    var lastActivityMs = performance.now();
    var lastPacedDrawMs = 0;

    function markActive() {
      lastActivityMs = performance.now();
    }

    function applyCanvasResolution() {
      if (contextLost) return;
      var baseCap = isLowSpecDevice ? 1.5 : (viewW < 768 ? 2.0 : 2.5);
      var nativeDpr = Math.min(window.devicePixelRatio || 1, baseCap);
      var effDpr = Math.max(1.0, nativeDpr * drsScale);
      var w = Math.max(1, Math.floor(viewW * effDpr));
      var h = Math.max(1, Math.floor(viewH * effDpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    }

    function measureLayout() {
      viewW = Math.max(1, canvas.clientWidth || window.innerWidth);
      viewH = Math.max(1, canvas.clientHeight || window.innerHeight);
      maxScrollPx = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

      if (dom.cloudStageBtn && dom.cloudStageBtn.offsetHeight > 60) {
        stageHeightPx = dom.cloudStageBtn.offsetHeight;
        stageCenterDocY = getDocOffsetTop(dom.cloudStageBtn) + stageHeightPx * 0.48;
      } else if (headerEl && titleEl) {
        var topEdge = getDocOffsetTop(headerEl) + headerEl.offsetHeight;
        var bottomEdge = getDocOffsetTop(titleEl);
        var gap = bottomEdge - topEdge;
        if (gap > 64) {
          stageHeightPx = gap;
          stageCenterDocY = topEdge + gap * 0.48;
        }
      }

      applyCanvasResolution();
    }

    function computeCloudPlacement(out) {
      var w = viewW;
      var h = viewH;
      var asp = w / h;
      var sy = scrollYNow;

      if (w <= 860) {
        var zM = smoothstep(4, 205, sy);
        var perspM = 1.0 / (1.0 + zM * 3.5);
        var baseH = Math.min(Math.max(w * 0.23, 80), Math.min(104, stageHeightPx * 0.58));
        var clScale = (baseH / (0.196 * h)) * perspM;
        var visualCenterViewY = stageCenterDocY - sy * 0.64 - zM * 14.0;
        var anchorViewY = visualCenterViewY + 0.020 * clScale * h;
        out.x = asp * 0.03 - 0.032 * clScale - zM * asp * 0.14 - airSpeed * 0.026;
        out.y = 0.5 - anchorViewY / h + altitude * 0.042;
        out.scale = clScale;
        out.wide = 0.0;
        out.depth = zM;
        return out;
      }

      var wide = smoothstep(860, 1140, w);
      var zD = smoothstep(20, 420, sy);
      var perspD = 1.0 / (1.0 + zD * 3.2);
      out.x = mix(0.28, 0.34, wide) - zD * 0.14 - airSpeed * 0.038;
      out.y = mix(0.23, 0.215, wide) + (sy / h) * 0.22 + zD * 0.09 + altitude * 0.048;
      out.scale = mix(0.84, 1.04, wide) * perspD;
      out.wide = wide;
      out.depth = zD;
      return out;
    }

    function hitTestCloud(clientX, clientY) {
      var asp = viewW / viewH;
      var px = (clientX / viewW - 0.5) * asp;
      var py = 1.0 - clientY / viewH - 0.5;
      var mx = (ptr.x - 0.5) * asp;
      var my = 1.0 - ptr.y - 0.5;
      var pl = computeCloudPlacement(placement);
      if (pl.depth > 0.65) return false;
      var ccx = pl.x + Math.cos(elapsedNow * 0.26) * 0.007 - mx * (0.014 + pl.wide * 0.032);
      var ccy = pl.y + Math.sin(elapsedNow * waveFreq) * waveAmp - my * (0.014 + pl.wide * 0.032);
      var lx = (px - ccx) / pl.scale;
      var ly = (py - ccy) / pl.scale;
      return lx >= -0.25 && lx <= 0.34 && ly >= -0.18 && ly <= 0.22;
    }

    var meteorProgress = 1.0;
    var meteorEarned = false;
    var hasUserWound = false;
    var autoTeaseDone = false;
    var inviteTwitchAngle = 0;
    var inviteGlow = 0;

    function draw(elapsedSec) {
      if (contextLost || !pipe) return;
      elapsedNow = elapsedSec;
      var locs = pipe.locs;
      var pl = computeCloudPlacement(placement);
      var keyAngle = crankAngle + unwindAngle + inviteTwitchAngle + pl.depth * 1.45;
      var totalPitch = pitchVal - pl.depth * 0.085;
      var cloudX = pl.x + Math.cos(elapsedSec * 0.26) * 0.007;
      var cloudY = pl.y + Math.sin(elapsedSec * waveFreq) * waveAmp;

      gl.uniform2f(locs.res, canvas.width, canvas.height);
      gl.uniform1f(locs.time, elapsedSec);
      gl.uniform1f(locs.drift, driftPhase);
      gl.uniform2f(locs.ptr, ptr.x, ptr.y);
      gl.uniform1f(locs.scroll, scrollVal);
      gl.uniform1f(locs.alt, altitude);
      gl.uniform1f(locs.energy, Math.min(1.0, Math.max(springEnergy / 3.0, inviteGlow * 0.85)));
      gl.uniform1f(locs.keyAngle, keyAngle);
      gl.uniform2f(locs.keyCS, Math.cos(keyAngle), Math.sin(keyAngle));
      gl.uniform2f(locs.pitchCS, Math.cos(totalPitch), Math.sin(totalPitch));
      gl.uniform1f(locs.speed, airSpeed);
      gl.uniform1f(locs.pulse, pulseProgress);
      gl.uniform1f(locs.hover, Math.min(1.0, hoverVal + inviteGlow * 0.55));
      gl.uniform1f(locs.waveAmp, waveAmp);
      gl.uniform1f(locs.waveFreq, waveFreq);
      gl.uniform3f(locs.accent, curAcc[0], curAcc[1], curAcc[2]);
      gl.uniform2f(locs.cloudPos, cloudX, cloudY);
      gl.uniform1f(locs.cloudScale, pl.scale);
      gl.uniform1f(locs.wide, pl.wide);
      gl.uniform1f(locs.cloudDepth, pl.depth);
      gl.uniform1f(locs.meteor, meteorProgress);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function stepPhysics(dt, elapsed) {
      /* A1 silent physical affordance: 0.8s welcome half-turn demo + subtle periodic ratchet twitch until user taps */
      var plNow = computeCloudPlacement(placement);
      if (!hasUserWound && !prefersReduced && plNow.depth < 0.25) {
        if (!autoTeaseDone && elapsed >= 0.80) {
          autoTeaseDone = true;
          springEnergy = Math.max(springEnergy, 0.72);
          holdTimer = 0.20;
          crankTarget -= Math.PI * 0.82;
          pulseProgress = 0.002;
        } else if (autoTeaseDone && springEnergy <= 0.002 && elapsed > 4.2) {
          var twitchCycle = (elapsed - 4.2) % 4.0;
          if (twitchCycle < 0.48) {
            var tu = twitchCycle / 0.48;
            inviteTwitchAngle = -Math.sin(tu * Math.PI) * 0.54;
            inviteGlow = Math.sin(tu * Math.PI) * 0.82;
          } else {
            inviteTwitchAngle = 0;
            inviteGlow = 0;
          }
        } else {
          inviteTwitchAngle = damp(inviteTwitchAngle, 0, 10, dt);
          inviteGlow = damp(inviteGlow, 0, 8, dt);
        }
      } else {
        inviteTwitchAngle = damp(inviteTwitchAngle, 0, 10, dt);
        inviteGlow = damp(inviteGlow, 0, 8, dt);
      }

      /* Sub-step 2nd-order springs to <= 1/120s so 60Hz & 120Hz trajectories match identically */
      var subSteps = dt > 0.009 ? Math.min(6, Math.ceil(dt * 120)) : 1;
      var h = dt / subSteps;
      var targetAlt = Math.pow(springEnergy / 3.0, 0.86);

      for (var s = 0; s < subSteps; s += 1) {
        /* Overdamped pointer parallax spring (zeta = 1.25) */
        ptr.vx += (3.24 * (targetPtr.x - ptr.x) - 4.5 * ptr.vx) * h;
        ptr.vy += (3.24 * (targetPtr.y - ptr.y) - 4.5 * ptr.vy) * h;
        ptr.x += ptr.vx * h;
        ptr.y += ptr.vy * h;

        /* Mechanical winding crank spring (zero overshoot) */
        crankVel += (16.0 * (crankTarget - crankAngle) - 9.0 * crankVel) * h;
        crankAngle += crankVel * h;

        /* Buoyancy & vertical lift spring */
        altVel += (6.2 * (targetAlt - altitude) - 5.4 * altVel) * h;
        altitude = Math.max(0, Math.min(1, altitude + altVel * h));
      }

      /* Physical escapement unwind: spins blades CLOCKWISE up & down */
      if (holdTimer > 0) {
        holdTimer = Math.max(0, holdTimer - dt);
      } else if (springEnergy > 0.0005) {
        var drainRate = hasUserWound
          ? (0.048 + 0.024 * springEnergy)
          : (0.22 + 0.16 * springEnergy);
        var release = Math.min(springEnergy, drainRate * dt);
        springEnergy -= release;
        unwindAngle += (2.2 + 5.8 * (springEnergy / 3.0)) * dt;
      } else {
        springEnergy = 0;
      }

      /* 8,500m stratosphere shooting star easter egg (once per full 3-turn wind-up) */
      if (springEnergy < 1.8) {
        meteorEarned = false;
      } else if (!meteorEarned && altitude >= 0.78 && springEnergy >= 2.75) {
        meteorEarned = true;
        meteorProgress = 0.002;
      }
      if (meteorProgress < 1.0) {
        meteorProgress = Math.min(1.0, meteorProgress + dt * 0.85);
      }

      /* Exact frame-rate-independent exponential smoothing */
      var targetSpeed = Math.min(1.0, altitude * 0.94 + Math.min(0.24, Math.abs(crankVel) * 0.08));
      airSpeed = damp(airSpeed, targetSpeed, 2.6, dt);

      waveAmp = damp(waveAmp, 0.012 + airSpeed * 0.026, 2.4, dt);
      var waveSlope = Math.cos(elapsed * waveFreq) * waveAmp * waveFreq;
      var wavePitch = Math.max(-0.10, Math.min(0.10, -waveSlope * 2.3));
      var crankRecoil = -Math.min(0.042, Math.max(0, crankVel) * 0.011);
      var climbTilt = -Math.max(-0.04, Math.min(0.04, altVel * 0.07));
      pitchVal = damp(pitchVal, crankRecoil + climbTilt + wavePitch, 5.2, dt);

      var windSpeed = 0.065 + 0.72 * airSpeed + 0.06 * Math.min(1.0, Math.abs(crankVel));
      driftPhase += windSpeed * dt;

      if (pulseProgress < 1.0) {
        pulseProgress = Math.min(1.0, pulseProgress + dt * 0.72);
      }

      scrollVal = damp(scrollVal, targetScroll, 4.0, dt);
      hoverVal = damp(hoverVal, hoverTarget, 7.5, dt);

      if (stickyTimer > 0) {
        stickyTimer = Math.max(0, stickyTimer - dt);
        if (stickyTimer === 0) stickyWork = -1;
      }

      var activeWork = focusWork >= 0 ? focusWork : stickyWork;
      setActiveWorkDot(activeWork);
      var accTarget = activeWork >= 0 ? WORK_ACCENTS[activeWork] : BASE_HORIZON_TINT;
      var accFactor = 1 - Math.exp(-2.2 * dt);
      for (var c = 0; c < 3; c += 1) {
        curAcc[c] += (accTarget[c] - curAcc[c]) * accFactor;
      }
    }

    function triggerBreeze() {
      markActive();
      pulseProgress = 0.002;
    }

    function pulseWork(idx) {
      if (idx >= 0 && idx < WORK_ACCENTS.length) {
        markActive();
        stickyWork = idx;
        stickyTimer = 2.6;
        setActiveWorkDot(idx);
      }
    }

    function windOnce() {
      hasUserWound = true;
      autoTeaseDone = true;
      markActive();
      var turnBefore = Math.floor(springEnergy);
      if (springEnergy < 2.92) {
        springEnergy = Math.min(3.0, springEnergy + 1.0);
      }
      holdTimer = 0.42;
      crankTarget -= Math.PI;
      pulseProgress = 0.002;
      if (!prefersReduced) playWindTick(turnBefore);

      meterLastTurnClass = (meterLastTurnClass + 1) % 4;
      if (dom.windTrigger) {
        dom.windTrigger.classList.remove("is-turn-1", "is-turn-2", "is-turn-3");
        if (meterLastTurnClass === 1) dom.windTrigger.classList.add("is-turn-1");
        else if (meterLastTurnClass === 2) dom.windTrigger.classList.add("is-turn-2");
        else if (meterLastTurnClass === 3) dom.windTrigger.classList.add("is-turn-3");
      }

      if (prefersReduced) {
        altitude = Math.pow(springEnergy / 3.0, 0.86);
        airSpeed = altitude * 0.8;
        waveAmp = 0.008;
        crankAngle = crankTarget;
        pulseProgress = 1.0;
        updateAltitudeUI(altitude, springEnergy, false);
        draw(1.2);
      } else {
        updateAltitudeUI(altitude, springEnergy, false);
      }
    }

    /* Event bindings (all passive where scroll/touch could block) */
    window.addEventListener("pointermove", function (e) {
      markActive();
      targetPtr.x = Math.max(0, Math.min(1, e.clientX / viewW));
      targetPtr.y = Math.max(0, Math.min(1, e.clientY / viewH));
      var over = !isInteractiveTarget(e.target) && hitTestCloud(e.clientX, e.clientY);
      hoverTarget = over ? 1.0 : 0.0;
      if (over !== isHoveringCloud) {
        isHoveringCloud = over;
        document.body.classList.toggle("is-cloud-hover", over);
      }
    }, { passive: true });

    var tapDown = null;
    document.addEventListener("pointerdown", function (e) {
      markActive();
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (isInteractiveTarget(e.target)) {
        tapDown = null;
        return;
      }
      tapDown = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    }, { passive: true });

    document.addEventListener("pointerup", function (e) {
      if (!tapDown || e.pointerId !== tapDown.id) return;
      var dx = e.clientX - tapDown.x;
      var dy = e.clientY - tapDown.y;
      var dtMs = performance.now() - tapDown.t;
      tapDown = null;
      if (dx * dx + dy * dy <= 196 && dtMs <= 500 && !isInteractiveTarget(e.target)) {
        if (hitTestCloud(e.clientX, e.clientY)) {
          windOnce();
        }
      }
    }, { passive: true });

    window.addEventListener("scroll", function () {
      markActive();
      scrollYNow = window.scrollY || 0;
      targetScroll = Math.max(0, Math.min(1, scrollYNow / maxScrollPx));
      if (prefersReduced) draw(1.2);
    }, { passive: true });

    function onViewportChange() {
      markActive();
      measureLayout();
      if (prefersReduced) draw(1.2);
    }

    window.addEventListener("resize", onViewportChange, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", onViewportChange, { passive: true });
    }
    window.addEventListener("load", onViewportChange, { once: true });

    var workCards = document.querySelectorAll("[data-work-focus]");
    for (var i = 0; i < workCards.length; i += 1) {
      (function (el) {
        var idx = Number(el.getAttribute("data-work-focus"));
        el.addEventListener("pointerenter", function () {
          markActive();
          focusWork = idx;
        });
        el.addEventListener("pointerleave", function () {
          markActive();
          focusWork = -1;
        });
      })(workCards[i]);
    }

    /* Native VSync rAF loop + DRS + off-screen idle battery pacing + bfcache */
    var t0 = performance.now();
    var last = t0;
    var rafId = 0;

    function stopLoop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function updateDynamicResolution(rawFrameMs) {
      if (rawFrameMs <= 1.0 || rawFrameMs > 100.0) return;
      emaFrameMs += (rawFrameMs - emaFrameMs) * 0.08;
      if (emaFrameMs > 25.0) {
        slowFrames += 1;
        fastFrames = 0;
        if (slowFrames >= 40 && drsScale > 0.72) {
          drsScale = drsScale > 0.86 ? 0.85 : 0.72;
          slowFrames = 0;
          applyCanvasResolution();
        }
      } else if (emaFrameMs < 13.5) {
        fastFrames += 1;
        slowFrames = 0;
        if (fastFrames >= 120 && drsScale < 1.0) {
          drsScale = drsScale < 0.84 ? 0.85 : 1.0;
          fastFrames = 0;
          applyCanvasResolution();
        }
      } else {
        slowFrames = 0;
      }
    }

    var lastBadgeMs = performance.now();

    function tick(now) {
      if (document.visibilityState === "hidden" || contextLost || prefersReduced) {
        rafId = 0;
        return;
      }

      var rawMs = now - last;
      var badgeDt = Math.min(0.05, Math.max(0.001, (now - lastBadgeMs) * 0.001));
      lastBadgeMs = now;
      var elapsedNowSec = (now - t0) * 0.001;

      if (cardBadges) {
        cardBadges.stepAndDraw(elapsedNowSec, badgeDt);
      }

      /* Battery-saver adaptive pacing when hero cloud is scrolled off-screen & idle */
      var pl = computeCloudPlacement(placement);
      var isOffscreenIdle =
        pl.depth >= 0.995 &&
        springEnergy <= 0.0005 &&
        pulseProgress >= 1.0 &&
        meteorProgress >= 1.0 &&
        stickyTimer <= 0 &&
        (now - lastActivityMs) > 600;

      if (isOffscreenIdle && (now - lastPacedDrawMs) < 33) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      var dt = Math.min(0.05, Math.max(0.001, rawMs * 0.001));
      last = now;
      lastPacedDrawMs = now;

      if (!isOffscreenIdle) {
        updateDynamicResolution(rawMs);
      }

      stepPhysics(dt, elapsedNowSec);
      updateAltitudeUI(altitude, springEnergy, false);
      draw(elapsedNowSec);
      rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (contextLost) return;
      if (prefersReduced) {
        stopLoop();
        updateAltitudeUI(altitude, springEnergy, true);
        draw(1.2);
        if (cardBadges) cardBadges.stepAndDraw(0.85, 0);
        return;
      }
      if (!rafId && document.visibilityState !== "hidden") {
        last = performance.now();
        lastBadgeMs = last;
        lastPacedDrawMs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") stopLoop();
      else startLoop();
    });

    /* Instant bfcache Back/Forward navigation support */
    window.addEventListener("pagehide", stopLoop);
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) {
        measureLayout();
        startLoop();
      }
    });

    canvas.addEventListener("webglcontextlost", function (event) {
      event.preventDefault();
      contextLost = true;
      stopLoop();
    });

    canvas.addEventListener("webglcontextrestored", function () {
      contextLost = false;
      pipe = createSkyPipeline(gl);
      measureLayout();
      startLoop();
    });

    if (motionMql && typeof motionMql.addEventListener === "function") {
      motionMql.addEventListener("change", function (event) {
        prefersReduced = Boolean(event.matches);
        startLoop();
      });
    }

    measureLayout();
    startLoop();

    return {
      windOnce: windOnce,
      triggerBreeze: triggerBreeze,
      pulseWork: pulseWork,
      prefersReduced: prefersReduced,
      getState: function () {
        return { altitude: altitude, energy: springEnergy };
      }
    };
  }

  /* ============================================================
     4. Card State Micro-Animations (F2 Cruising Cloud + K5 3D Axial Key)
     - Physically accurate 3D rotation around fixed horizontal X-axis
     - IntersectionObserver culling (zero CPU work for off-screen badges)
     - Zero backdrop-filter, unified into single 120Hz rAF loop
     ============================================================ */
  function createCardBadges() {
    var els = document.querySelectorAll("[data-badge-kind]");
    if (!els || !els.length) return null;

    var items = [];
    for (var i = 0; i < els.length; i += 1) {
      var canvas = els[i];
      var ctx = canvas.getContext("2d");
      if (!ctx) continue;
      var kind = canvas.getAttribute("data-badge-kind");
      var workIdx = Number(canvas.getAttribute("data-badge-work"));
      if (isNaN(workIdx)) workIdx = i;
      var cardEl = canvas.closest ? canvas.closest("article") : null;
      var item = {
        canvas: canvas,
        ctx: ctx,
        kind: kind,
        workIdx: workIdx,
        phase: kind === "key" ? Math.max(0, workIdx - 1) * 0.62 : 0,
        visible: true,
        burst: 0,
        burstSpin: 0
      };
      items.push(item);

      if (cardEl) {
        (function (entry) {
          cardEl.addEventListener("mouseenter", function () {
            entry.burst = 1.0;
          }, { passive: true });
        })(item);
      }
    }

    if (!items.length) return null;

    if (typeof window.IntersectionObserver === "function") {
      var observer = new window.IntersectionObserver(function (entries) {
        for (var e = 0; e < entries.length; e += 1) {
          var target = entries[e].target;
          for (var j = 0; j < items.length; j += 1) {
            if (items[j].canvas === target) {
              items[j].visible = entries[e].isIntersecting;
              break;
            }
          }
        }
      }, { rootMargin: "80px 0px" });

      for (var k = 0; k < items.length; k += 1) {
        observer.observe(items[k].canvas);
      }
    }

    function roundRectPath(ctx, x, y, w, h, r) {
      var rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    }

    /* Shared minimalist 3-lobe micro cloud silhouette (used by both live H1 and upcoming W1) */
    function traceMicroCloudPath(ctx, sx, sy) {
      ctx.save();
      ctx.scale(sx, sy);
      ctx.beginPath();
      ctx.moveTo(-7.2, 4.2);
      ctx.bezierCurveTo(-11.4, 4.2, -12.0, -1.6, -7.4, -2.1);
      ctx.bezierCurveTo(-6.2, -7.8, 2.2, -8.2, 3.6, -2.2);
      ctx.bezierCurveTo(8.6, -2.0, 8.8, 4.2, 4.2, 4.2);
      ctx.closePath();
      ctx.restore();
    }

    /* Monochrome machined brass propeller with fixed horizontal X-axis shaft & true 3D blade rotation */
    function drawMiniBrassProp(ctx, px, py, scale, angleRad, socketGlow) {
      var ca = Math.cos(angleRad);
      var sa = Math.sin(angleRad);
      var b1y = -ca * 7.2;
      var b2y = ca * 7.2;
      var bH = Math.max(2.3, Math.abs(ca) * 7.0);
      var b1w = 4.2 * (1 + 0.16 * sa);
      var b2w = 4.2 * (1 - 0.16 * sa);

      ctx.save();
      ctx.translate(px, py);
      ctx.scale(scale, scale);

      if (socketGlow > 0.01) {
        var sg = ctx.createRadialGradient(-4.5, 0, 0.8, -4.5, 0, 10.5);
        sg.addColorStop(0, "rgba(246, 200, 118, " + (0.62 * socketGlow).toFixed(3) + ")");
        sg.addColorStop(1, "rgba(246, 200, 118, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(-4.5, 0, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }

      function blade(yPos, bw, bh, depth) {
        var sh = 0.84 + 0.18 * depth;
        var g = ctx.createLinearGradient(0, yPos - bh, 0, yPos + bh);
        g.addColorStop(0, "rgb(" + Math.round(248 * sh) + "," + Math.round(220 * sh) + "," + Math.round(156 * sh) + ")");
        g.addColorStop(1, "rgb(" + Math.round(190 * sh) + "," + Math.round(134 * sh) + "," + Math.round(62 * sh) + ")");
        roundRectPath(ctx, 5.8 - bw, yPos - bh, bw * 2, bh * 2, Math.min(bw, bh) * 0.94);
        ctx.fillStyle = g;
        ctx.fill();
      }

      function stem() {
        var sg2 = ctx.createLinearGradient(0, -2.2, 0, 2.2);
        sg2.addColorStop(0, "#f4d79d");
        sg2.addColorStop(1, "#7c5328");
        roundRectPath(ctx, -6, -2.0, 12.2, 4.0, 1.8);
        ctx.fillStyle = sg2;
        ctx.fill();

        ctx.fillStyle = "#e8c47c";
        ctx.beginPath();
        ctx.arc(5.8, 0, 2.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#4d2f16";
        ctx.beginPath();
        ctx.arc(5.8, 0, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      if (sa >= 0) {
        blade(b2y, b2w, bH, -sa);
        stem();
        blade(b1y, b1w, bH, sa);
      } else {
        blade(b1y, b1w, bH, sa);
        stem();
        blade(b2y, b2w, bH, -sa);
      }

      ctx.restore();
    }

    /* H1: Minimalist satin micro cloud + monochrome 3D brass prop + leftward F1 double-helix wake */
    function drawMicroCloudHelixWake(ctx, w, h, t, burst) {
      var spd = 1 + burst * 1.45;
      var bobY = Math.sin(t * 2.2) * 1.3;
      var cloudX = -34;
      var cloudY = bobY;
      var startX = -18;
      var len = 64;
      var steps = 40;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w * 0.50, h * 0.52);
      ctx.scale(2.05, 2.05);

      /* Soft luminous slipstream core streaming leftward-flight wake to the right */
      var coreG = ctx.createLinearGradient(startX, 0, startX + len, 0);
      coreG.addColorStop(0, "rgba(216, 250, 246, 0.19)");
      coreG.addColorStop(0.32, "rgba(86, 224, 206, 0.10)");
      coreG.addColorStop(1, "rgba(58, 214, 190, 0)");
      ctx.strokeStyle = coreG;
      ctx.lineWidth = 4.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (var c = 0; c <= 14; c += 1) {
        var uc = c / 14;
        var xc = startX + uc * len;
        var yc = cloudY + 1.2 + Math.sin(uc * 3.6 - t * 2.2 * spd) * (0.7 + uc * 1.3);
        if (c === 0) ctx.moveTo(xc, yc);
        else ctx.lineTo(xc, yc);
      }
      ctx.stroke();

      /* F1 3D double-helix strands expanding backward to the right */
      for (var strand = 0; strand < 2; strand += 1) {
        var phaseOff = strand * Math.PI;
        var prevX = 0;
        var prevY = 0;

        for (var i = 0; i <= steps; i += 1) {
          var u = i / steps;
          var x = startX + u * len;
          var rad = (1.8 + u * 5.0) * 0.96;
          var ph = u * 11.4 - t * 5.2 * spd + phaseOff;
          var curveY = cloudY + 1.2 + Math.sin(u * 3.6 - t * 2.2 * spd) * (0.7 + u * 1.3);
          var y = curveY + Math.cos(ph) * rad * (0.24 + 0.76 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.88));
          var z = Math.sin(ph);

          if (i > 0) {
            var depth = 0.36 + 0.64 * Math.max(-0.35, z);
            var env = Math.min(1, u * 8.0) * Math.pow(1 - u, 1.32);
            var alpha = env * depth * (strand === 0 ? 0.94 : 0.66);
            if (alpha > 0.015) {
              ctx.beginPath();
              ctx.moveTo(prevX, prevY);
              ctx.lineTo(x, y);
              if (strand === 0) {
                var r0 = Math.round(236 - u * 140);
                var g0 = Math.round(248 - u * 26);
                var b0 = Math.round(252 - u * 54);
                ctx.strokeStyle = "rgba(" + r0 + "," + g0 + "," + b0 + "," + alpha.toFixed(3) + ")";
                ctx.lineWidth = (1.05 + depth * 0.58) * (1 - u * 0.28);
              } else {
                var r1 = Math.round(206 - u * 74);
                var g1 = Math.round(228 - u * 48);
                var b1 = Math.round(248 - u * 22);
                ctx.strokeStyle = "rgba(" + r1 + "," + g1 + "," + b1 + "," + alpha.toFixed(3) + ")";
                ctx.lineWidth = (0.78 + depth * 0.42) * (1 - u * 0.25);
              }
              ctx.lineCap = "round";
              ctx.stroke();
            }
          }
          prevX = x;
          prevY = y;
        }
      }

      /* Monochrome machined brass 3D X-axis propeller attached behind micro cloud */
      drawMiniBrassProp(ctx, cloudX + 9.2, cloudY + 1.1, 0.50, t * 7.8 * spd, 0);

      /* Ultra-clean minimalist satin micro cloud flying leftward */
      ctx.save();
      ctx.translate(cloudX, cloudY);
      traceMicroCloudPath(ctx, 0.82, 0.80);
      var cg = ctx.createLinearGradient(-8, -7, 4, 5);
      cg.addColorStop(0, "#fdfcf9");
      cg.addColorStop(0.65, "#dce4ef");
      cg.addColorStop(1, "#9aa9be");
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.restore();

      ctx.restore();
    }

    /* W1: Semi-translucent mist cloud embryo + monochrome K5 3D brass wind-up key */
    function drawWindingCloudEmbryo(ctx, w, h, tLocal, burst, burstSpin) {
      var cyc = (tLocal % 2.4) / 2.4;
      var turnPulse = cyc < 0.34 ? Math.sin((cyc / 0.34) * Math.PI) : 0;
      var half = cyc < 0.34 ? (0.5 - 0.5 * Math.cos((cyc / 0.34) * Math.PI)) * Math.PI : Math.PI;
      var baseTurns = Math.floor(tLocal / 2.4) * Math.PI;
      var angle = baseTurns + half + burstSpin;
      var sockGlow = cyc < 0.46 ? Math.sin((cyc / 0.46) * Math.PI) * 0.92 : 0.16;
      sockGlow = Math.min(1.0, sockGlow + burst * 0.55);
      var puff = 1 + turnPulse * 0.035 + burst * 0.04;
      var cloudX = -3.8;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w * 0.50, h * 0.52);
      ctx.scale(2.05, 2.05);

      drawMiniBrassProp(ctx, cloudX + 9.3, 1.1, 0.56, angle, sockGlow);

      ctx.save();
      ctx.translate(cloudX, 0);
      ctx.scale(puff, puff);

      var halo = ctx.createRadialGradient(-1, 0, 2, -1, 0, 12.5);
      halo.addColorStop(0, "rgba(220, 238, 255, " + (0.16 + sockGlow * 0.10).toFixed(3) + ")");
      halo.addColorStop(1, "rgba(220, 238, 255, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(-1, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();

      traceMicroCloudPath(ctx, 0.84, 0.82);
      var mg = ctx.createLinearGradient(0, -7, 0, 5);
      mg.addColorStop(0, "rgba(244, 249, 255, 0.64)");
      mg.addColorStop(0.62, "rgba(196, 218, 244, 0.30)");
      mg.addColorStop(1, "rgba(148, 178, 218, 0.13)");
      ctx.fillStyle = mg;
      ctx.fill();

      ctx.strokeStyle = "rgba(244, 250, 255, 0.44)";
      ctx.lineWidth = 0.72;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    function stepAndDraw(elapsed, dt) {
      var decay = dt > 0 ? Math.exp(-2.6 * dt) : 1;
      for (var i = 0; i < items.length; i += 1) {
        var it = items[i];
        if (it.burst > 0.002) {
          it.burstSpin += dt * (4.2 + it.burst * 6.5);
          it.burst *= decay;
        } else {
          it.burst = 0;
        }

        if (!it.visible) continue;

        if (it.kind === "fly") {
          drawMicroCloudHelixWake(it.ctx, it.canvas.width, it.canvas.height, elapsed, it.burst);
        } else {
          drawWindingCloudEmbryo(it.ctx, it.canvas.width, it.canvas.height, elapsed + it.phase, it.burst, it.burstSpin);
        }
      }
    }

    function pulse(workIdx) {
      for (var i = 0; i < items.length; i += 1) {
        if (items[i].workIdx === workIdx) {
          items[i].burst = 1.0;
          break;
        }
      }
    }

    function startFallbackLoop(prefersReduced) {
      if (prefersReduced) {
        stepAndDraw(0.85, 0);
        return;
      }
      var t0 = performance.now();
      var prev = t0;
      function loop(now) {
        if (document.visibilityState !== "hidden") {
          var dt = Math.min(0.05, Math.max(0.001, (now - prev) * 0.001));
          prev = now;
          stepAndDraw((now - t0) * 0.001, dt);
        } else {
          prev = now;
        }
        window.requestAnimationFrame(loop);
      }
      window.requestAnimationFrame(loop);
    }

    return {
      stepAndDraw: stepAndDraw,
      pulse: pulse,
      startFallbackLoop: startFallbackLoop
    };
  }

  /* ============================================================
     5. Cookieless Production Pageview & App Initialization
     ============================================================ */
  function trackProductionPageview() {
    var host = window.location.hostname;
    if (host !== "ohwhatif.com" && host !== "www.ohwhatif.com") {
      return;
    }
    var params = new URLSearchParams();
    params.set("p", window.location.pathname || "/");
    params.set("t", document.title || "OhWhatIf");
    params.set("rnd", Math.random().toString(36).slice(2, 10));

    var pixel = new Image(1, 1);
    pixel.referrerPolicy = "no-referrer";
    pixel.decoding = "async";
    pixel.alt = "";
    pixel.src = "https://ohwhatif.goatcounter.com/count?" + params.toString();
  }

  function scheduleIdleTask(fn) {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(fn, { timeout: 2500 });
    } else {
      window.setTimeout(fn, 1200);
    }
  }

  function init() {
    cacheDom();
    var cardBadges = createCardBadges();
    var skyCtrl = initWindUpSky(cardBadges);
    var prefersReduced = skyCtrl
      ? Boolean(skyCtrl.prefersReduced)
      : Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (!skyCtrl && cardBadges) {
      cardBadges.startFallbackLoop(prefersReduced);
    }
    commitLanguage(detectInitialLanguage(), skyCtrl);

    /* Smooth language switcher with ink-dissolve crossfade + ?lang= URL sync */
    if (dom.langBtns) {
      for (var i = 0; i < dom.langBtns.length; i += 1) {
        dom.langBtns[i].addEventListener("click", function (event) {
          var nextLang = event.currentTarget.getAttribute("data-lang");
          if (nextLang && Object.prototype.hasOwnProperty.call(COPY, nextLang)) {
            switchLanguageSmooth(nextLang, skyCtrl, prefersReduced);
          }
        });
      }
    }

    /* Borderless altitude-meter & mobile sky-stage wind triggers */
    if (dom.windTrigger) {
      dom.windTrigger.addEventListener("click", function () {
        if (skyCtrl) skyCtrl.windOnce();
      });
    }

    if (dom.cloudStageBtn) {
      dom.cloudStageBtn.addEventListener("click", function () {
        if (skyCtrl) skyCtrl.windOnce();
      });
      dom.cloudStageBtn.addEventListener("selectstart", function (event) {
        event.preventDefault();
      });
      dom.cloudStageBtn.addEventListener("contextmenu", function (event) {
        event.preventDefault();
      });
    }

    /* Brand mark gentle breeze + smooth scroll to top (no abrupt reload) */
    var brandHome = document.getElementById("brand-home");
    if (brandHome) {
      brandHome.addEventListener("click", function (event) {
        if (window.location.pathname === "/" || window.location.pathname === "/index.html") {
          event.preventDefault();
          window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
          brandHome.classList.add("is-breeze");
          window.setTimeout(function () {
            brandHome.classList.remove("is-breeze");
          }, 560);
          if (skyCtrl) skyCtrl.triggerBreeze();
        }
      });
    }

    /* Smooth bi-directional What-If origin note drawers + horizon color breath */
    var drawers = document.querySelectorAll("[data-note-drawer]");
    for (var d = 0; d < drawers.length; d += 1) {
      (function (drawer) {
        var btn = drawer.querySelector(".note-summary");
        var workIdx = Number(drawer.getAttribute("data-work-idx"));
        if (!btn) return;
        btn.addEventListener("click", function () {
          var willOpen = !drawer.classList.contains("is-open");
          drawer.classList.toggle("is-open", willOpen);
          btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
          if (willOpen && !isNaN(workIdx)) {
            if (skyCtrl) skyCtrl.pulseWork(workIdx);
            if (cardBadges) cardBadges.pulse(workIdx);
          }
        });
      })(drawers[d]);
    }

    /* Interactive 5-dot work constellation nav (scroll to work + horizon tint pulse) */
    if (dom.spectrumDots) {
      for (var sd = 0; sd < dom.spectrumDots.length; sd += 1) {
        (function (dot) {
          var workIdx = Number(dot.getAttribute("data-dot-work"));
          var targetId = dot.getAttribute("data-target");
          dot.addEventListener("click", function () {
            var targetEl = targetId ? document.getElementById(targetId) : null;
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "center" });
            }
            if (skyCtrl && !isNaN(workIdx)) {
              skyCtrl.pulseWork(workIdx);
            }
          });
        })(dom.spectrumDots[sd]);
      }
    }

    /* Desktop Spacebar wind-up shortcut (only when not focused on interactive controls) */
    document.addEventListener("keydown", function (event) {
      if (event.code !== "Space" || event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
      if (tag === "button" || tag === "a" || tag === "input" || tag === "textarea" || tag === "select") {
        return;
      }
      event.preventDefault();
      if (skyCtrl) skyCtrl.windOnce();
    });

    scheduleIdleTask(trackProductionPageview);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
