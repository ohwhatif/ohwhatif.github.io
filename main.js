(function () {
  "use strict";

  var ALTITUDE_LAYERS = {
    "zh-Hant": ["低空靜止", "對流層", "雲海之上", "平流層邊緣"],
    en: ["Resting Low", "Troposphere", "Above Clouds", "Stratosphere"]
  };

  var COPY = {
    "zh-Hant": {
      skipLink: "跳至主要內容",
      langGroupLabel: "切換語言",
      windTriggerLabel: "幫天空裡的發條雲上發條",
      heroTagline: "轉兩圈，放它自己飄。",
      heroStory:
        "收集生活裡冒出來的「如果⋯⋯」。點一下天上那朵雲，幫它上兩圈發條。",
      liveSectionLabel: "正在天上飄的作品",
      liveSectionHint: "點擊下方可收合這朵雲的起心動念",
      liveBadge: "已上線",
      auroraSummary: "看今晚北歐有沒有極光，值不值得出門吹風。",
      auroraCta: "開啟雷達",
      notePromptLive: "為什麼想做這個 What If",
      auroraOrigin:
        "在零下十度的北歐夜裡，開了五個氣象分頁還是拿不定主意要不要出門。後來才懂，追極光最關鍵的往往不是 Kp 指數，而是頭頂哪裡剛好開出雲洞。如果把晴空、黑夜和太陽風揉成三秒看懂的畫面呢？第一朵雲就是這樣飄起來的。",
      upcomingSectionLabel: "正在上發條的四個點子",
      upcomingSectionHint: "點開每一張卡片，讀讀背後的起心動念",
      statusNext: "即將上線",
      statusSoon: "醞釀中",
      notePrompt: "這個 What If 怎麼來的",
      lifeTitle: "生活成分表",
      lifeSummary:
        "日常背後的小字，查給你看——90 秒就能滑完的互動小刊物。",
      lifeOrigin:
        "每天掏錢、簽約、看新聞，背後其實都有公開的法規和數字，只是字太小、表太長，沒人有空自己翻。如果有人先幫你把這些日常小字查乾淨，做成不用登入、沒廣告、滑完就懂的小刊物呢？第一批快整理好了，先留個位置。",
      psychTitle: "心理與關係",
      psychSummary: "不填量表、不貼標籤，30 秒把看不見的狀態變成畫面。",
      psychOrigin:
        "現在多數 App 忙著搶注意力、把人留在螢幕前。我們想反過來試試：如果一個非醫療、零紀錄的小實驗，只在腦袋太吵或兩個人話卡住的那 30 秒，幫你把看不見的狀態變成手摸得到的畫面，然後安靜送你放下手機回到生活呢？",
      musicTitle: "音樂",
      musicSummary: "手邊沒譜也沒鼓手時，替你的彈唱找到合拍的鼓點與節奏。",
      musicOrigin:
        "自彈自唱或隨手哼一段伴奏時，常常沒有譜，也說不上來這首歌到底該配哪一種鼓點；節拍器太乾，從幾百個鼓點清單裡硬找又太花時間。如果能直接讓網頁聽懂你的節奏與速度，幫你配出順耳的鼓點陪你唱呢？",
      gameTitle: "小遊戲",
      gameSummary: "三分鐘就能開一局的網頁小遊戲，沒教學也能直接上手。",
      gameOrigin:
        "現在多數遊戲忙著發通知、逼人每日簽到，玩完反而更累。想做幾個反過來的小東西：不用登入、沒有廣告，等車或泡咖啡的三分鐘剛好玩完一局，關掉後心情比剛才輕一點。",
      footerNote: "© 2026 OhWhatIf · 零 Cookie · 不追蹤",
      metaDescription:
        "OhWhatIf — 轉兩圈，放它自己飄。收集生活中的「如果⋯⋯」：已上線 Nordic Aurora Radar｜極光即時雷達，即將推出生活成分表，以及心理與關係、音樂與小遊戲的手記與實驗。"
    },
    en: {
      skipLink: "Skip to main content",
      langGroupLabel: "Switch language",
      windTriggerLabel: "Wind the cloud in the sky",
      heroTagline: "Wind it twice. Let it drift.",
      heroStory:
        "A quiet sky for stray \u201cwhat if\u201d thoughts from everyday life. Tap the cloud above to wind it twice, and let it drift.",
      liveSectionLabel: "Already in the sky",
      liveSectionHint: "Read the note behind how this started",
      liveBadge: "Live",
      auroraSummary:
        "Live Nordic aurora radar—so you know if it's worth going outside tonight.",
      auroraCta: "Open Radar",
      notePromptLive: "Why this what if",
      auroraOrigin:
        "Standing outside in -10°C Nordic wind with five weather tabs open, still guessing whether to head out. Turned out clear skies matter far more than the Kp number—so I asked what if one calm page answered the only question that counts: should I step outside tonight?",
      upcomingSectionLabel: "Four more winding up",
      upcomingSectionHint: "Open any card to read the thought behind it",
      statusNext: "Coming Soon",
      statusSoon: "Brewing",
      notePrompt: "How this what if started",
      lifeTitle: "Life Ingredients",
      lifeSummary:
        "The fine print behind everyday life—interactive 90-second reads.",
      lifeOrigin:
        "Every everyday bill, label, and headline has public rules and real numbers behind it—just buried in fine print nobody has time to dig through. What if someone checked the facts first and turned them into a quiet, ad-free interactive read you can finish in 90 seconds? The first batch is nearly ready.",
      psychTitle: "Psychology & Relations",
      psychSummary:
        "No quizzes or clinical labels—30 quiet seconds to make an unseen state tangible.",
      psychOrigin:
        "Most apps fight to keep you scrolling. What if a non-medical, zero-log tool did the opposite—stepping in only for the 30 seconds when your head gets loud or a conversation stalls, turning an unseen state into something your hands can feel, then quietly sending you back to real life?",
      musicTitle: "Music",
      musicSummary:
        "When there's no sheet music and no drummer—find a beat that fits your song.",
      musicOrigin:
        "When you're playing and singing without sheet music, a bare metronome feels stiff, and digging through hundreds of drum presets breaks the mood. What if a browser page could listen to your tempo and groove, and quietly match a beat that plays along with you?",
      gameTitle: "Mini-Games",
      gameSummary:
        "Three-minute browser games you can figure out in ten seconds.",
      gameOrigin:
        "Too many modern games nag with streaks and pop-ups until playing feels like a chore. What if a tiny browser game asked for nothing—no login, no ads, three minutes while coffee brews, and you close the tab feeling lighter?",
      footerNote: "© 2026 OhWhatIf · No cookies · No trackers",
      metaDescription:
        "OhWhatIf — Wind it twice. Let it drift. Live: Nordic Aurora Radar. Coming soon: Life Ingredients, Psychology & Relations, plus upcoming notes and web tools in music and mini-games."
    }
  };

  var currentLang = "zh-Hant";
  var meterLastText = "";
  var meterLastTicks = -1;
  var meterLastTurnClass = 0;
  var langFadeTimer = 0;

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
      if (code.indexOf("en") === 0) return "en";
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
      var readout = document.getElementById("altitude-readout");
      if (readout) readout.textContent = text;
    }

    var filledTicks = Math.min(3, Math.ceil(springEnergy - 0.08));
    if (filledTicks < 0) filledTicks = 0;
    if (forceRefresh || filledTicks !== meterLastTicks) {
      meterLastTicks = filledTicks;
      var ticks = document.querySelectorAll(".tension-tick");
      for (var i = 0; i < ticks.length; i += 1) {
        ticks[i].classList.toggle("is-filled", i < filledTicks);
      }
      var trigger = document.getElementById("wind-trigger");
      if (trigger) {
        trigger.classList.toggle("is-active", filledTicks > 0);
      }
    }
  }

  function commitLanguage(lang, skyCtrl) {
    currentLang = COPY[lang] ? lang : "zh-Hant";
    var dict = COPY[currentLang];
    document.documentElement.lang = currentLang;

    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i += 1) {
      var key = nodes[i].getAttribute("data-i18n");
      if (key && Object.prototype.hasOwnProperty.call(dict, key)) {
        nodes[i].textContent = dict[key];
      }
    }

    var langGroup = document.getElementById("lang-switch");
    if (langGroup) {
      langGroup.setAttribute("aria-label", dict.langGroupLabel);
    }

    var windTrigger = document.getElementById("wind-trigger");
    if (windTrigger && dict.windTriggerLabel) {
      windTrigger.setAttribute("aria-label", dict.windTriggerLabel);
    }

    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && dict.metaDescription) {
      metaDesc.setAttribute("content", dict.metaDescription);
    }

    var buttons = document.querySelectorAll("[data-lang]");
    for (var j = 0; j < buttons.length; j += 1) {
      var btnLang = buttons[j].getAttribute("data-lang");
      buttons[j].setAttribute("aria-pressed", btnLang === currentLang ? "true" : "false");
    }

    if (skyCtrl) {
      var st = skyCtrl.getState();
      updateAltitudeUI(st.altitude, st.energy, true);
    } else {
      updateAltitudeUI(0, 0, true);
    }
  }

  function switchLanguageSmooth(nextLang, skyCtrl, prefersReduced) {
    if (nextLang === currentLang) return;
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
     0-Raymarch Pure-GLSL 4-Plane Atmospheric Flight & Clockwork
     - Winding stores elastic potential energy (0..3 turns)
     - Releasing unwinds the key counter-clockwise via escapement
     - Aerodynamic pitch, dual-harmonic buoyant drift, silky wake
       streamlines, 4 parallax sky planes, & barometric click ripple
     - Real altitude Rayleigh + horizon optics, 22-deg ice halo,
       & stratospheric stars
     - Strict CSP: zero inline styles, zero third-party deps
     ============================================================ */
  function initWindUpSky() {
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

    var vSrc =
      "attribute vec2 a_pos;" +
      "void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }";

    var fSrc =
      "precision highp float;" +
      "uniform vec2 u_res;" +
      "uniform float u_time;" +
      "uniform float u_drift;" +
      "uniform vec2 u_ptr;" +
      "uniform float u_scroll;" +
      "uniform float u_alt;" +
      "uniform float u_energy;" +
      "uniform float u_keyAngle;" +
      "uniform float u_pitch;" +
      "uniform float u_speed;" +
      "uniform float u_pulse;" +
      "uniform float u_hover;" +
      "uniform vec3 u_accent;" +
      "" +
      "float ign(vec2 xy){" +
      "  return fract(52.9829189 * fract(dot(xy, vec2(0.06711056, 0.00583715))));" +
      "}" +
      "float hash21(vec2 p){" +
      "  p = fract(p * vec2(234.34, 435.345));" +
      "  p += dot(p, p + 34.23);" +
      "  return fract(p.x * p.y);" +
      "}" +
      "mat2 rot2(float a){" +
      "  float c = cos(a), s = sin(a);" +
      "  return mat2(c, -s, s, c);" +
      "}" +
      "float sdRBox(vec2 p, vec2 b, float r){" +
      "  vec2 d = abs(p) - b + r;" +
      "  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;" +
      "}" +
      "float smin(float a, float b, float k){" +
      "  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);" +
      "  return mix(b, a, h) - k * h * (1.0 - h);" +
      "}" +
      "float cloudLocal(vec2 q){" +
      "  float c1 = length(q - vec2(-0.088, -0.016)) - 0.072;" +
      "  float c2 = length(q - vec2(-0.006, 0.036)) - 0.098;" +
      "  float c3 = length(q - vec2(0.094, -0.014)) - 0.066;" +
      "  float d = smin(smin(c1, c2, 0.032), c3, 0.032);" +
      "  return max(d, -(q.y + 0.072));" +
      "}" +
      "float starLayer(vec2 p, float scale, float t){" +
      "  vec2 gv = fract(p * scale) - 0.5;" +
      "  vec2 id = floor(p * scale);" +
      "  float h = hash21(id);" +
      "  if (h < 0.86) return 0.0;" +
      "  vec2 offs = vec2(fract(h * 19.3) - 0.5, fract(h * 47.7) - 0.5) * 0.62;" +
      "  float d = length(gv - offs);" +
      "  float twinkle = 0.65 + 0.35 * sin(t * (1.4 + fract(h * 13.0) * 2.2) + h * 40.0);" +
      "  return smoothstep(0.055, 0.0, d) * twinkle * (h - 0.86) * 6.5;" +
      "}" +
      "float cirrusBand(vec2 p, float y0, float drift, float freq, float width){" +
      "  float x = p.x - drift;" +
      "  float wave = sin(x * freq) * 0.030 + sin(x * freq * 2.1 + 1.4) * 0.013;" +
      "  float band = exp(-pow((p.y - y0 - wave) / width, 2.0));" +
      "  float breakMask = 0.45 + 0.55 * sin(x * 1.45 + y0 * 9.0);" +
      "  return band * clamp(breakMask, 0.0, 1.0);" +
      "}" +
      "float moteLayer(vec2 p, float drift, float speed){" +
      "  vec2 q = p * 7.8 + vec2(-drift * 2.4, drift * 0.22);" +
      "  vec2 gv = fract(q) - 0.5;" +
      "  vec2 id = floor(q);" +
      "  float h = hash21(id);" +
      "  if (h < 0.84) return 0.0;" +
      "  vec2 offs = vec2(fract(h * 31.1) - 0.5, fract(h * 17.7) - 0.5) * 0.60;" +
      "  float d = length(gv - offs);" +
      "  return smoothstep(0.036, 0.0, d) * smoothstep(0.08, 0.55, speed) * 0.22;" +
      "}" +
      "" +
      "void main(){" +
      "  vec2 uv = gl_FragCoord.xy / u_res;" +
      "  float asp = u_res.x / max(1.0, u_res.y);" +
      "  vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);" +
      "  vec2 m = vec2((u_ptr.x - 0.5) * asp, (1.0 - u_ptr.y) - 0.5);" +
      "  float alt = clamp(u_alt, 0.0, 1.0);" +
      "  float en = clamp(u_energy, 0.0, 1.0);" +
      "  float spd = clamp(u_speed, 0.0, 1.0);" +
      "  float wide = smoothstep(0.62, 1.08, asp);" +
      "" +
      "  /* Plane 0: Physically-grounded Altitude Atmospheric Gradient */" +
      "  float a1 = smoothstep(0.0, 0.36, alt);" +
      "  float a2 = smoothstep(0.30, 0.70, alt);" +
      "  float a3 = smoothstep(0.64, 1.0, alt);" +
      "" +
      "  vec3 zen0 = vec3(0.036, 0.049, 0.082);" +
      "  vec3 zen1 = vec3(0.042, 0.105, 0.215);" +
      "  vec3 zen2 = vec3(0.035, 0.078, 0.175);" +
      "  vec3 zen3 = vec3(0.018, 0.028, 0.078);" +
      "  vec3 zenith = mix(mix(mix(zen0, zen1, a1), zen2, a2), zen3, a3);" +
      "" +
      "  vec3 hor0 = vec3(0.068, 0.105, 0.168);" +
      "  vec3 hor1 = vec3(0.105, 0.228, 0.368);" +
      "  vec3 hor2 = vec3(0.175, 0.238, 0.355);" +
      "  vec3 hor3 = vec3(0.085, 0.168, 0.285);" +
      "  vec3 horizon = mix(mix(mix(hor0, hor1, a1), hor2, a2), hor3, a3);" +
      "" +
      "  vec3 col = mix(horizon, zenith, smoothstep(0.02, 0.96, uv.y));" +
      "" +
      "  /* Sunlit scattering band emerging above the cloud deck (5,200m+) */" +
      "  float sunBand = exp(-pow((uv.y - (0.38 - alt * 0.14)) * 3.4, 2.0));" +
      "  float warmVis = a2 * (1.0 - a3 * 0.35);" +
      "  col += vec3(0.92, 0.62, 0.38) * sunBand * warmVis * 0.24;" +
      "  col += vec3(0.88, 0.44, 0.42) * exp(-pow((uv.y - 0.22) * 4.2, 2.0)) * warmVis * 0.12;" +
      "" +
      "  /* High-altitude subtle aurora / upper-atmosphere limb veil at stratosphere edge */" +
      "  float curtain = sin(p.x * 4.5 - u_drift * 0.45) * 0.045;" +
      "  float upperLimb = exp(-pow((uv.y - (0.76 + curtain)) * 3.6, 2.0)) * exp(-pow((p.x - 0.08) * 0.95, 2.0));" +
      "  col += mix(vec3(0.22, 0.84, 0.75), vec3(0.38, 0.62, 0.98), uv.y) * upperLimb * a3 * 0.22;" +
      "" +
      "  /* Subtle horizon refraction from hovered or opened work card */" +
      "  col += u_accent * exp(-length(p - vec2(0.08, -0.44) - m * 0.06) * 1.65) * 0.16;" +
      "" +
      "  /* Stratospheric Starfield (drifts subtly left -> right as cloud flies left) */" +
      "  float starMask = smoothstep(0.36, 0.92, alt) * smoothstep(0.24, 0.86, uv.y);" +
      "  if (starMask > 0.005) {" +
      "    float s1 = starLayer(p - vec2(u_drift * 0.025, 0.0), 11.5, u_time);" +
      "    float s2 = starLayer(p - vec2(u_drift * 0.012, -0.4), 19.5, u_time * 0.8);" +
      "    col += vec3(0.86, 0.92, 1.0) * (s1 * 0.78 + s2 * 0.46) * starMask;" +
      "  }" +
      "" +
      "  /* Plane 1: Silky High-Altitude Cirrus Wind Ribbons (streaming LEFT -> RIGHT) */" +
      "  vec3 cirrusTint = mix(vec3(0.56, 0.72, 0.90), vec3(0.96, 0.80, 0.62), warmVis * 0.7);" +
      "  float cir1 = cirrusBand(p - m * 0.015, 0.30 - alt * 0.10, u_drift * 0.42, 2.3, 0.055);" +
      "  float cir2 = cirrusBand(p - m * 0.022, 0.04 - alt * 0.16, u_drift * 0.58, 1.85, 0.070);" +
      "  col += cirrusTint * (cir1 * 0.048 + cir2 * 0.042) * (0.55 + spd * 0.75);" +
      "" +
      "  /* Plane 2: 3-Cloud Mid-Altitude Cloud Deck (streams LEFT -> RIGHT & sinks as you climb!) */" +
      "  vec3 deckCol = mix(vec3(0.46, 0.60, 0.78), vec3(0.94, 0.78, 0.62), warmVis * 0.66);" +
      "  float span = max(2.2, asp * 1.45 + 1.0);" +
      "" +
      "  float xA = -span * 0.5 + mod(u_drift * 0.52 + 0.35, span);" +
      "  vec2 farA = vec2(xA, 0.20 - alt * 0.27 + u_scroll * 0.06) - m * 0.024;" +
      "  float dFarA = cloudLocal((p - farA) / 1.38) * 1.38;" +
      "  col += deckCol * exp(-max(0.0, dFarA) * 11.5) * (0.11 + a1 * 0.04);" +
      "" +
      "  float xB = -span * 0.5 + mod(u_drift * 0.78 + 1.45, span);" +
      "  vec2 farB = vec2(xB, -0.04 - alt * 0.24 + u_scroll * 0.08) - m * 0.036;" +
      "  float dFarB = cloudLocal((p - farB) / 1.15) * 1.15;" +
      "  col += mix(deckCol, vec3(0.84, 0.90, 0.98), 0.25) * exp(-max(0.0, dFarB) * 12.0) * (0.095 + spd * 0.035);" +
      "" +
      "  float xC = -span * 0.5 + mod(u_drift * 0.96 + 2.25, span);" +
      "  vec2 farC = vec2(xC, -0.26 - alt * 0.22 + u_scroll * 0.10) - m * 0.048;" +
      "  float dFarC = cloudLocal((p - farC) / 1.68) * 1.68;" +
      "  col += mix(deckCol, u_accent, 0.16) * exp(-max(0.0, dFarC) * 10.0) * 0.085;" +
      "" +
      "  /* High-altitude pinpoint ice/air motes streaming LEFT -> RIGHT */" +
      "  col += vec3(0.88, 0.94, 1.0) * moteLayer(p, u_drift, spd);" +
      "" +
      "  /* Plane 3: Hero Sculpted Wind-Up Cloud (flies LEFT propelled by right-tail butterfly blades!) */" +
      "  float xAnchor = mix(asp * 0.14, 0.34, wide) - spd * 0.036;" +
      "  float yAnchor = mix(0.355, 0.215, wide) + u_scroll * 0.16 + alt * 0.048;" +
      "  float floatY = sin(u_time * 0.44) * (0.010 + alt * 0.005) + sin(u_time * 0.93 + 1.2) * (0.003 + spd * 0.002);" +
      "  float driftX = cos(u_time * 0.26) * 0.008 + sin(u_time * 0.61) * 0.003;" +
      "  vec2 cc = vec2(xAnchor + driftX, yAnchor + floatY) - m * (0.024 + wide * 0.024);" +
      "  float clScale = mix(0.50, 1.04, wide);" +
      "  vec2 cpRaw = (p - cc) / clScale;" +
      "  vec2 cp = rot2(u_pitch) * cpRaw;" +
      "  float vis = mix(0.84, 0.97, wide);" +
      "" +
      "  /* 3D Double-Helix Propeller Vortex Slipstream locked to exact Amber & Coral blade tips! */" +
      "  float wx = cp.x - 0.212;" +
      "  if (wx > -0.012 && spd > 0.025) {" +
      "    float wxPos = max(0.0, wx);" +
      "    float rad = 0.044 * (1.0 + wxPos * 1.12);" +
      "    float ph1 = u_keyAngle - wxPos * 23.0;" +
      "    float ph2 = ph1 + 3.1415926;" +
      "    float y1 = -0.014 + cos(ph1) * rad;" +
      "    float y2 = -0.014 + cos(ph2) * rad;" +
      "    float z1 = sin(ph1);" +
      "    float z2 = sin(ph2);" +
      "    float invW = 1.0 / (0.0075 + wxPos * 0.036);" +
      "    float h1 = exp(-pow((cp.y - y1) * invW, 2.0)) * (0.46 + 0.54 * max(-0.45, z1));" +
      "    float h2 = exp(-pow((cp.y - y2) * invW, 2.0)) * (0.46 + 0.54 * max(-0.45, z2));" +
      "    float tube = exp(-pow((cp.y + 0.014) / (rad * 1.22), 2.0)) * 0.14;" +
      "    float env = smoothstep(-0.010, 0.028, wx) * exp(-wxPos * 2.85) * smoothstep(0.025, 0.45, spd);" +
      "    vec3 colAmber = mix(vec3(0.98, 0.80, 0.48), vec3(0.84, 0.92, 1.0), smoothstep(0.0, 0.35, wxPos));" +
      "    vec3 colCoral = mix(vec3(0.96, 0.58, 0.46), vec3(0.72, 0.88, 1.0), smoothstep(0.0, 0.35, wxPos));" +
      "    vec3 colTube = mix(vec3(0.68, 0.84, 0.98), vec3(0.98, 0.84, 0.62), warmVis * 0.55);" +
      "    col += (colAmber * h1 * 0.36 + colCoral * h2 * 0.32 + colTube * tube) * env;" +
      "  }" +
      "" +
      "  /* Subtle translucent propeller-disc motion blur right behind the spinning blades */" +
      "  float propDisc = exp(-pow((cp.x - 0.212) * 52.0, 2.0)) * exp(-pow((cp.y + 0.014) * 16.5, 2.0));" +
      "  col += vec3(0.98, 0.78, 0.50) * propDisc * smoothstep(0.06, 0.75, spd) * 0.26;" +
      "" +
      "  /* Barometric Wind-Click Ripple expanding calmly from the key socket */" +
      "  if (u_pulse > 0.001 && u_pulse < 0.999) {" +
      "    float pr = length(cpRaw - vec2(0.16, -0.014));" +
      "    float targetR = 0.06 + u_pulse * 0.56;" +
      "    float ring = exp(-pow((pr - targetR) * 24.0, 2.0));" +
      "    float pFade = (1.0 - u_pulse) * (1.0 - u_pulse);" +
      "    col += mix(vec3(0.98, 0.78, 0.44), vec3(0.62, 0.86, 1.0), u_pulse) * ring * pFade * 0.34;" +
      "  }" +
      "" +
      "  /* 22-degree Ice-Crystal Atmospheric Corona Halo at High Altitude */" +
      "  float haloR = length(cpRaw - vec2(0.01, 0.01));" +
      "  float haloMask = smoothstep(0.45, 0.95, alt);" +
      "  float ringInner = exp(-pow((haloR - 0.265) * 20.0, 2.0));" +
      "  float ringOuter = exp(-pow((haloR - 0.285) * 15.0, 2.0));" +
      "  col += vec3(0.98, 0.80, 0.50) * ringInner * haloMask * 0.18;" +
      "  col += vec3(0.46, 0.86, 1.0) * ringOuter * haloMask * 0.17;" +
      "" +
      "  /* True 3D Clockwise Tail Propeller Blades (orbiting UP/DOWN around horizontal shaft!) */" +
      "  float ca = cos(u_keyAngle);" +
      "  float sa = sin(u_keyAngle);" +
      "  float yMid = -0.014;" +
      "  float b1y = yMid + ca * 0.044;" +
      "  float b2y = yMid - ca * 0.044;" +
      "  float b1h = max(0.015, abs(ca) * 0.041);" +
      "  float b2h = b1h;" +
      "  float b1w = 0.030 * (1.0 + 0.14 * sa);" +
      "  float b2w = 0.030 * (1.0 - 0.14 * sa);" +
      "  float b1r = min(0.013, b1h * 0.85);" +
      "  float stem = sdRBox(cp - vec2(0.158, yMid), vec2(0.052, 0.013), 0.006);" +
      "  float blade1 = sdRBox(cp - vec2(0.212, b1y), vec2(b1w, b1h), b1r);" +
      "  float blade2 = sdRBox(cp - vec2(0.212, b2y), vec2(b2w, b2h), b1r);" +
      "  float hub = length((cp - vec2(0.212, yMid)) * vec2(1.15, 1.0)) - 0.015;" +
      "  float keyD = min(stem, min(blade1, blade2)) * clScale;" +
      "" +
      "  /* Atmospheric cloud halo & stored spring-energy key radiance */" +
      "  float clLocalD = cloudLocal(cp);" +
      "  float clD = clLocalD * clScale;" +
      "  vec3 clBackGlow = mix(vec3(0.42, 0.68, 0.94), vec3(0.96, 0.76, 0.48), warmVis * 0.78);" +
      "  col += clBackGlow * exp(-max(0.0, clD) * 7.0) * (0.21 + alt * 0.16 + u_hover * 0.07);" +
      "  col += vec3(0.98, 0.74, 0.38) * exp(-max(0.0, keyD) * 14.0) * (0.16 + en * 0.24 + u_hover * 0.14);" +
      "" +
      "  /* Depth-sorted 3D blade rendering: far blade -> bronze shaft/hub -> near blade */" +
      "  float aa = 0.0017;" +
      "  vec3 stemCol = mix(vec3(0.70, 0.46, 0.27), vec3(0.94, 0.70, 0.44), smoothstep(-0.026, 0.0, cp.y));" +
      "  vec3 b1Col = mix(vec3(0.90, 0.66, 0.30), vec3(1.0, 0.92, 0.66), clamp(0.45 + 0.38 * sa + u_hover * 0.18, 0.0, 1.0)) * (0.86 + 0.14 * sa);" +
      "  vec3 b2Col = mix(vec3(0.84, 0.40, 0.32), vec3(0.99, 0.66, 0.48), clamp(0.45 - 0.38 * sa + u_hover * 0.18, 0.0, 1.0)) * (0.86 - 0.14 * sa);" +
      "  float m1 = smoothstep(aa, -aa, blade1 * clScale) * 0.96 * vis;" +
      "  float m2 = smoothstep(aa, -aa, blade2 * clScale) * 0.95 * vis;" +
      "  float mStem = smoothstep(aa, -aa, min(stem, hub) * clScale) * 0.92 * vis;" +
      "  if (sa >= 0.0) {" +
      "    col = mix(col, b2Col, m2);" +
      "    col = mix(col, stemCol, mStem);" +
      "    col = mix(col, b1Col, m1);" +
      "  } else {" +
      "    col = mix(col, b1Col, m1);" +
      "    col = mix(col, stemCol, mStem);" +
      "    col = mix(col, b2Col, m2);" +
      "  }" +
      "" +
      "  /* C-Infinity Smooth Gaussian Metaball 3D Studio Cloud Shading */" +
      "  vec2 d1 = cp - vec2(-0.084, -0.016);" +
      "  vec2 d2 = cp - vec2(-0.006, 0.032);" +
      "  vec2 d3 = cp - vec2(0.088, -0.014);" +
      "  float g1 = 0.78 * exp(-dot(d1, d1) / 0.0062);" +
      "  float g2 = 1.08 * exp(-dot(d2, d2) / 0.0108);" +
      "  float g3 = 0.70 * exp(-dot(d3, d3) / 0.0054);" +
      "  vec2 domeGrad = -(d1 * (g1 / 0.0031) + d2 * (g2 / 0.0054) + d3 * (g3 / 0.0027));" +
      "  float botRoll = smoothstep(-0.032, -0.074, cp.y);" +
      "  vec3 N = normalize(vec3(-domeGrad.x * 0.048, -domeGrad.y * 0.048 - botRoll * 0.45, 0.86));" +
      "  vec3 L = normalize(vec3(-0.46, 0.72, 0.54));" +
      "  float diff = clamp(dot(N, L), 0.0, 1.0);" +
      "  float fresnel = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.0);" +
      "" +
      "  vec3 shadowBase = mix(vec3(0.38, 0.49, 0.65), vec3(0.48, 0.54, 0.70), a1);" +
      "  shadowBase = mix(shadowBase, vec3(0.54, 0.50, 0.62), warmVis * 0.42);" +
      "  vec3 litBase = mix(vec3(0.90, 0.95, 1.0), vec3(1.0, 0.94, 0.84), warmVis * 0.76);" +
      "  vec3 clShade = mix(shadowBase, litBase, smoothstep(0.14, 0.94, diff));" +
      "" +
      "  float sss = exp(-max(0.0, -clLocalD) * 24.0) * smoothstep(-0.055, 0.08, cp.y - cp.x * 0.30);" +
      "  vec3 rimTint = mix(vec3(0.90, 0.96, 1.0), vec3(1.0, 0.87, 0.64), warmVis * 0.88);" +
      "  clShade += rimTint * (sss * 0.26 + fresnel * 0.14);" +
      "" +
      "  float coreDist = length((cp - vec2(0.115, -0.012)) * vec2(1.0, 1.15));" +
      "  float springPulse = 0.88 + 0.12 * sin(u_time * 2.6);" +
      "  clShade += vec3(0.99, 0.74, 0.38) * exp(-coreDist * 9.0) * en * springPulse * 0.36;" +
      "" +
      "  vec2 sockP = (cp - vec2(0.146, -0.014)) / vec2(0.010, 0.022);" +
      "  float socket = smoothstep(1.15, 0.52, length(sockP));" +
      "  clShade = mix(clShade, vec3(0.16, 0.22, 0.32), socket * 0.56);" +
      "" +
      "  float clMask = smoothstep(aa * 1.15, -aa * 1.15, clD);" +
      "  col = mix(col, clShade * (0.91 + alt * 0.06), clMask * vis);" +
      "" +
      "  /* Plane 4: Ultra-subtle Foreground Mist Filament streaming LEFT -> RIGHT */" +
      "  float fgWisp = cirrusBand(p - m * 0.075, 0.16 - alt * 0.06, u_drift * 1.52, 1.35, 0.042);" +
      "  col += mix(vec3(0.75, 0.86, 0.98), vec3(1.0, 0.88, 0.72), warmVis * 0.5) * fgWisp * smoothstep(0.15, 0.85, spd) * 0.042;" +
      "" +
      "  /* Filmic gentle tone curve + IGN anti-banding dither */" +
      "  col = col / (1.0 + col * 0.28);" +
      "  col += (ign(gl_FragCoord.xy) - 0.5) / 255.0 * 2.2;" +
      "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);" +
      "}";

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }

    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    var locs = {
      res: gl.getUniformLocation(prog, "u_res"),
      time: gl.getUniformLocation(prog, "u_time"),
      drift: gl.getUniformLocation(prog, "u_drift"),
      ptr: gl.getUniformLocation(prog, "u_ptr"),
      scroll: gl.getUniformLocation(prog, "u_scroll"),
      alt: gl.getUniformLocation(prog, "u_alt"),
      energy: gl.getUniformLocation(prog, "u_energy"),
      keyAngle: gl.getUniformLocation(prog, "u_keyAngle"),
      pitch: gl.getUniformLocation(prog, "u_pitch"),
      speed: gl.getUniformLocation(prog, "u_speed"),
      pulse: gl.getUniformLocation(prog, "u_pulse"),
      hover: gl.getUniformLocation(prog, "u_hover"),
      accent: gl.getUniformLocation(prog, "u_accent")
    };

    var WORK_ACCENTS = [
      [0.23, 0.84, 0.75], /* Aurora (#3ad6be) */
      [0.66, 0.91, 0.53], /* 生活成分表 (#a9e886) */
      [0.94, 0.49, 0.39], /* Psychology & Relations (#f07c64) */
      [0.33, 0.56, 0.96], /* Music (#5590f5) */
      [0.94, 0.72, 0.35]  /* Mini-Games (#f0b758) */
    ];
    var BASE_HORIZON_TINT = [0.22, 0.42, 0.68];

    var prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var targetPtr = { x: 0.62, y: 0.34 };
    var ptr = { x: 0.62, y: 0.34, vx: 0, vy: 0 };
    var targetScroll = 0;
    var scrollVal = 0;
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
    var airSpeed = 0.0;     /* 0..1 smooth gliding speed */
    var pitchVal = 0.0;
    var pulseProgress = 1.0; /* 0..1 expanding barometric ripple */
    var hoverTarget = 0.0;
    var hoverVal = 0.0;
    var isHoveringCloud = false;

    function smoothstep(e0, e1, x) {
      var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    }

    function mix(a, b, t) {
      return a + (b - a) * t;
    }

    function isInteractiveTarget(target) {
      if (!target || !target.closest) return false;
      return Boolean(
        target.closest("a, button, summary, details, .featured-cloud, .cloud-card, header, footer")
      );
    }

    function hitTestCloud(clientX, clientY) {
      var w = Math.max(1, window.innerWidth);
      var h = Math.max(1, window.innerHeight);
      var asp = w / h;
      var wide = smoothstep(0.62, 1.08, asp);
      var px = (clientX / w - 0.5) * asp;
      var py = 1.0 - clientY / h - 0.5;
      var mx = (ptr.x - 0.5) * asp;
      var my = 1.0 - ptr.y - 0.5;
      var xAnchor = mix(asp * 0.14, 0.34, wide) - airSpeed * 0.036;
      var yAnchor = mix(0.355, 0.215, wide) + scrollVal * 0.16 + altitude * 0.048;
      var ccx = xAnchor - mx * (0.024 + wide * 0.024);
      var ccy = yAnchor - my * (0.024 + wide * 0.024);
      var clScale = mix(0.50, 1.04, wide);
      var lx = (px - ccx) / clScale;
      var ly = (py - ccy) / clScale;
      return lx >= -0.20 && lx <= 0.28 && ly >= -0.13 && ly <= 0.18;
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 2.0);
      var w = Math.max(1, Math.floor(window.innerWidth * dpr));
      var h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    }

    function draw(elapsedSec) {
      resize();
      gl.uniform2f(locs.res, canvas.width, canvas.height);
      gl.uniform1f(locs.time, elapsedSec);
      gl.uniform1f(locs.drift, driftPhase);
      gl.uniform2f(locs.ptr, ptr.x, ptr.y);
      gl.uniform1f(locs.scroll, scrollVal);
      gl.uniform1f(locs.alt, altitude);
      gl.uniform1f(locs.energy, Math.min(1.0, springEnergy / 3.0));
      gl.uniform1f(locs.keyAngle, crankAngle + unwindAngle);
      gl.uniform1f(locs.pitch, pitchVal);
      gl.uniform1f(locs.speed, airSpeed);
      gl.uniform1f(locs.pulse, pulseProgress);
      gl.uniform1f(locs.hover, hoverVal);
      gl.uniform3f(locs.accent, curAcc[0], curAcc[1], curAcc[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function triggerBreeze() {
      pulseProgress = 0.002;
    }

    function pulseWork(idx) {
      if (idx >= 0 && idx < WORK_ACCENTS.length) {
        stickyWork = idx;
        stickyTimer = 2.6;
      }
    }

    function windOnce() {
      if (springEnergy < 2.92) {
        springEnergy = Math.min(3.0, springEnergy + 1.0);
      }
      holdTimer = 0.42;
      /* Wind counter-clockwise against the spring, then release clockwise to propel! */
      crankTarget -= Math.PI;
      pulseProgress = 0.002;

      meterLastTurnClass = (meterLastTurnClass + 1) % 4;
      var trigger = document.getElementById("wind-trigger");
      if (trigger) {
        trigger.classList.remove("is-turn-1", "is-turn-2", "is-turn-3");
        if (meterLastTurnClass === 1) trigger.classList.add("is-turn-1");
        else if (meterLastTurnClass === 2) trigger.classList.add("is-turn-2");
        else if (meterLastTurnClass === 3) trigger.classList.add("is-turn-3");
      }

      if (prefersReduced) {
        altitude = Math.pow(springEnergy / 3.0, 0.86);
        airSpeed = altitude * 0.8;
        crankAngle = crankTarget;
        pulseProgress = 1.0;
        updateAltitudeUI(altitude, springEnergy, false);
        draw(1.2);
      }
    }

    window.addEventListener("pointermove", function (e) {
      targetPtr.x = Math.max(0, Math.min(1, e.clientX / Math.max(1, window.innerWidth)));
      targetPtr.y = Math.max(0, Math.min(1, e.clientY / Math.max(1, window.innerHeight)));
      var over = !isInteractiveTarget(e.target) && hitTestCloud(e.clientX, e.clientY);
      hoverTarget = over ? 1.0 : 0.0;
      if (over !== isHoveringCloud) {
        isHoveringCloud = over;
        document.body.classList.toggle("is-cloud-hover", over);
      }
    }, { passive: true });

    window.addEventListener("click", function (e) {
      if (!isInteractiveTarget(e.target) && hitTestCloud(e.clientX, e.clientY)) {
        windOnce();
      }
    });

    window.addEventListener("scroll", function () {
      var maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScroll = Math.max(0, Math.min(1, window.scrollY / maxS));
    }, { passive: true });

    window.addEventListener("resize", function () {
      resize();
      if (prefersReduced) draw(1.2);
    }, { passive: true });

    var workCards = document.querySelectorAll("[data-work-focus]");
    for (var i = 0; i < workCards.length; i += 1) {
      (function (el) {
        var idx = Number(el.getAttribute("data-work-focus"));
        el.addEventListener("pointerenter", function () { focusWork = idx; });
        el.addEventListener("pointerleave", function () { focusWork = -1; });
      })(workCards[i]);
    }

    var t0 = performance.now();
    var last = t0;
    var rafId = 0;

    function tick(now) {
      if (document.visibilityState === "hidden") {
        rafId = 0;
        return;
      }

      var dt = Math.min(0.05, Math.max(0.001, (now - last) * 0.001));
      last = now;

      /* Overdamped pointer parallax spring (zeta = 1.25) */
      var w2 = 3.24;
      var z2w = 4.5;
      ptr.vx += (w2 * (targetPtr.x - ptr.x) - z2w * ptr.vx) * dt;
      ptr.vy += (w2 * (targetPtr.y - ptr.y) - z2w * ptr.vy) * dt;
      ptr.x += ptr.vx * dt;
      ptr.y += ptr.vy * dt;

      /* Mechanical winding crank spring (zero overshoot) */
      crankVel += (16.0 * (crankTarget - crankAngle) - 9.0 * crankVel) * dt;
      crankAngle += crankVel * dt;

      /* Physical escapement unwind: spins blades CLOCKWISE up & down, shedding rightward vortex wake */
      if (holdTimer > 0) {
        holdTimer = Math.max(0, holdTimer - dt);
      } else if (springEnergy > 0.0005) {
        var release = Math.min(springEnergy, (0.048 + 0.024 * springEnergy) * dt);
        springEnergy -= release;
        unwindAngle += (2.2 + 5.8 * (springEnergy / 3.0)) * dt;
      } else {
        springEnergy = 0;
      }

      /* Buoyancy & vertical lift spring */
      var targetAlt = Math.pow(springEnergy / 3.0, 0.86);
      altVel += (6.2 * (targetAlt - altitude) - 5.4 * altVel) * dt;
      altitude = Math.max(0, Math.min(1, altitude + altVel * dt));

      /* Smooth gliding airspeed & aerodynamic pitch (recoil on crank, nose-into-breeze on climb) */
      var targetSpeed = Math.min(1.0, altitude * 0.92 + Math.min(0.25, Math.abs(crankVel) * 0.08));
      airSpeed += (targetSpeed - airSpeed) * Math.min(1, dt * 2.6);

      var crankRecoil = -Math.min(0.052, Math.max(0, crankVel) * 0.014);
      var climbTilt = Math.max(-0.028, Math.min(0.045, altVel * 0.085)) + airSpeed * 0.024;
      var targetPitch = crankRecoil + climbTilt;
      pitchVal += (targetPitch - pitchVal) * Math.min(1, dt * 5.2);

      /* Continuous wind-speed integration across all 4 depth planes (zero phase jumps!) */
      var windSpeed = 0.065 + 0.68 * airSpeed + 0.06 * Math.min(1.0, Math.abs(crankVel));
      driftPhase += windSpeed * dt;

      /* Expanding barometric click ripple */
      if (pulseProgress < 1.0) {
        pulseProgress = Math.min(1.0, pulseProgress + dt * 0.72);
      }

      scrollVal += (targetScroll - scrollVal) * Math.min(1, dt * 4.0);
      hoverVal += (hoverTarget - hoverVal) * Math.min(1, dt * 7.5);

      if (stickyTimer > 0) {
        stickyTimer = Math.max(0, stickyTimer - dt);
        if (stickyTimer === 0) stickyWork = -1;
      }

      var activeWork = focusWork >= 0 ? focusWork : stickyWork;
      var accTarget = activeWork >= 0 ? WORK_ACCENTS[activeWork] : BASE_HORIZON_TINT;
      var lerpRate = Math.min(1, dt * 2.2);
      for (var c = 0; c < 3; c += 1) {
        curAcc[c] += (accTarget[c] - curAcc[c]) * lerpRate;
      }

      updateAltitudeUI(altitude, springEnergy, false);
      draw((now - t0) * 0.001);
      rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (prefersReduced) {
        updateAltitudeUI(altitude, springEnergy, true);
        draw(1.2);
        return;
      }
      if (!rafId && document.visibilityState !== "hidden") {
        last = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    }

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    });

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

  /* Cookieless 1x1 GoatCounter pixel — fires ONLY on production domain */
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

  function init() {
    var skyCtrl = initWindUpSky();
    var prefersReduced = Boolean(skyCtrl && skyCtrl.prefersReduced);
    commitLanguage(detectInitialLanguage(), skyCtrl);

    /* Smooth language switcher with ink-dissolve crossfade */
    var langBtns = document.querySelectorAll("[data-lang]");
    for (var i = 0; i < langBtns.length; i += 1) {
      langBtns[i].addEventListener("click", function (event) {
        var nextLang = event.currentTarget.getAttribute("data-lang");
        if (nextLang && Object.prototype.hasOwnProperty.call(COPY, nextLang)) {
          switchLanguageSmooth(nextLang, skyCtrl, prefersReduced);
        }
      });
    }

    /* Borderless altitude-meter wind trigger */
    var windTrigger = document.getElementById("wind-trigger");
    if (windTrigger) {
      windTrigger.addEventListener("click", function () {
        if (skyCtrl) skyCtrl.windOnce();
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
          if (willOpen && skyCtrl && !isNaN(workIdx)) {
            skyCtrl.pulseWork(workIdx);
          }
        });
      })(drawers[d]);
    }

    trackProductionPageview();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
