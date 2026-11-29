(function () {
  "use strict";

  var SKY_PHASES = {
    "zh-Hant": ["極夜", "破曉", "高空", "黃昏"],
    en: ["Polar Night", "First Light", "High Sky", "Dusk"]
  };

  var COPY = {
    "zh-Hant": {
      skipLink: "跳至主要內容",
      langGroupLabel: "切換語言",
      heroTagline: "轉兩圈，放它自己飄。",
      heroStory:
        "這裡收集幾個生活裡冒出來的「如果⋯⋯」。不用急，幫這朵雲轉一下發條，慢慢看每個點子是怎麼長出來的。",
      windBtn: "幫雲轉一下發條",
      liveSectionLabel: "正在天上飄的作品",
      liveSectionHint: "點擊下方可收合這朵雲的起心動念",
      liveBadge: "已上線",
      auroraSummary: "看今晚北歐有沒有極光，值不值得出門吹風。",
      auroraCta: "開啟雷達",
      notePromptLive: "為什麼想做這個 What If",
      auroraOrigin:
        "在零下十度的北歐夜裡，開了五個氣象分頁還是拿不定主意要不要出門。後來才懂，追極光最關鍵的往往不是 Kp 指數，而是頭頂哪裡剛好開出雲洞。如果把晴空、黑夜和太陽風揉成三秒看懂的畫面呢？第一朵雲就是這樣飄起來的。",
      upcomingSectionLabel: "還在發條裡的四個念頭",
      upcomingSectionHint: "點開每一張卡片，讀讀背後的起心動念",
      statusNext: "即將上線",
      statusSoon: "醞釀中",
      notePrompt: "這個 What If 怎麼來的",
      lifeTitle: "生活成分表",
      lifeSummary:
        "日常背後的小字，查給你看——把公開帳本做成 90 秒互動頁。",
      lifeOrigin:
        "每天掏錢、簽約、看新聞，背後其實都有公開法規和統計帳本，只是字太小、表太長，沒人有空自己翻。如果有人先幫你把這些日常小字查乾淨，做成不用登入、沒廣告、滑完就懂的小刊物呢？第一批快整理好了，先留個位置。",
      psychTitle: "心理",
      psychSummary: "拆解那些「明知道，卻還是做了」的日常心理。",
      psychOrigin:
        "很多時候卡住不是因為不懂道理，而是腦袋同時開了太多視窗，連自己都講不清楚在煩什麼。如果有一個不給雞湯、也不急著教人怎麼做的頁面，單純幫你把一團念頭慢慢攤平來看呢？",
      musicTitle: "音樂",
      musicSummary: "原創曲子與聲音實驗，開著網頁就能直接放。",
      musicOrigin:
        "不一定要先背樂理，有時候隨手按到某兩個音碰在一起，心裡就會突然安靜下來。想把平常寫下的小旋律和聲音實驗收在這裡，當成一個開瀏覽器就能隨手試音的草稿本。",
      gameTitle: "小遊戲",
      gameSummary: "三分鐘就能開一局的網頁小遊戲，沒教學也能直接上手。",
      gameOrigin:
        "現在多數遊戲忙著發通知、逼人每日簽到，玩完反而更累。想做幾個反過來的小東西：不用登入、沒有廣告，等車或泡咖啡的三分鐘剛好玩完一局，關掉後心情比剛才輕一點。",
      footerNote: "© 2026 OhWhatIf · 零 Cookie · 不追蹤",
      metaDescription:
        "OhWhatIf — 轉兩圈，放它自己飄。收集生活中的「如果⋯⋯」：已上線 Nordic Aurora Radar｜極光即時雷達，即將推出生活成分表，以及心理、音樂與小遊戲的手記與實驗。"
    },
    en: {
      skipLink: "Skip to main content",
      langGroupLabel: "Switch language",
      heroTagline: "Wind it twice. Let it drift.",
      heroStory:
        "A quiet sky for stray \u201cwhat if\u201d thoughts from everyday life. Give the cloud a turn, and read how each little tool came to be.",
      windBtn: "Wind the cloud",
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
        "The fine print behind everyday life—90-second interactive public ledgers.",
      lifeOrigin:
        "Every everyday bill, label, and headline has public rules and real numbers behind it—just buried in fine print nobody has time to dig through. What if someone checked the public ledger first and turned it into a quiet, ad-free interactive read you can finish in 90 seconds? The first batch is nearly ready.",
      psychTitle: "Psychology",
      psychSummary: "Short notes on why our brains do what they do.",
      psychOrigin:
        "Most stuck moments aren't about lacking advice—your head just has too many tabs open at once. What if a page didn't preach or diagnose, and simply helped you lay a tangled thought flat on the table?",
      musicTitle: "Music",
      musicSummary:
        "Original tracks and sound experiments—hit play right in the browser.",
      musicOrigin:
        "You don't need music theory to feel two notes click into place and quiet a whole room. I wanted a browser-native sketchpad for small original loops and sound experiments—open a tab, press play, tinker by ear.",
      gameTitle: "Mini-Games",
      gameSummary:
        "Three-minute browser games you can figure out in ten seconds.",
      gameOrigin:
        "Too many modern games nag with streaks and pop-ups until playing feels like a chore. What if a tiny browser game asked for nothing—no login, no ads, three minutes while coffee brews, and you close the tab feeling lighter?",
      footerNote: "© 2026 OhWhatIf · No cookies · No trackers",
      metaDescription:
        "OhWhatIf — Wind it twice. Let it drift. Live: Nordic Aurora Radar. Coming soon: Life Ingredients, plus upcoming notes and web tools in psychology, music, and mini-games."
    }
  };

  var currentLang = "zh-Hant";
  var skyPhaseIndex = 0;
  var windTurns = 0;

  function detectInitialLanguage() {
    try {
      var params = new URLSearchParams(window.location.search);
      var q = (params.get("lang") || "").toLowerCase();
      if (q === "en") return "en";
      if (q === "zh" || q === "zh-hant" || q === "zh-tw") return "zh-Hant";
    } catch (_) {
      // Ignore malformed query string.
    }
    var navLang = (navigator.language || "").toLowerCase();
    return navLang && navLang.indexOf("zh") !== 0 ? "en" : "zh-Hant";
  }

  function updatePhaseReadout() {
    var labels = SKY_PHASES[currentLang] || SKY_PHASES["zh-Hant"];
    var labelEl = document.getElementById("sky-phase-label");
    if (labelEl) {
      labelEl.textContent = labels[skyPhaseIndex % labels.length];
    }
    var dots = document.querySelectorAll(".phase-dot");
    for (var i = 0; i < dots.length; i += 1) {
      dots[i].classList.toggle("is-active", i === skyPhaseIndex);
    }
  }

  function applyLanguage(lang) {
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

    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && dict.metaDescription) {
      metaDesc.setAttribute("content", dict.metaDescription);
    }

    var buttons = document.querySelectorAll("[data-lang]");
    for (var j = 0; j < buttons.length; j += 1) {
      var btnLang = buttons[j].getAttribute("data-lang");
      buttons[j].setAttribute("aria-pressed", btnLang === currentLang ? "true" : "false");
    }

    updatePhaseReadout();
  }

  /* ============================================================
     0-Raymarch Pure-GLSL Wind-Up Cloud Sky Engine
     Strict CSP (zero inline styles, zero third-party deps),
     DPR-capped, overdamped springs (zeta = 1.25), IGN dithering.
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
      "uniform vec2 u_ptr;" +
      "uniform float u_scroll;" +
      "uniform float u_wind;" +
      "uniform vec3 u_skyA;" +
      "uniform vec3 u_skyB;" +
      "uniform vec3 u_accent;" +
      "" +
      "float ign(vec2 xy){" +
      "  return fract(52.9829189 * fract(dot(xy, vec2(0.06711056, 0.00583715))));" +
      "}" +
      "float sdRBox(vec2 p, vec2 b, float r){" +
      "  vec2 d = abs(p) - b + r;" +
      "  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;" +
      "}" +
      "float smin(float a, float b, float k){" +
      "  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);" +
      "  return mix(b, a, h) - k * h * (1.0 - h);" +
      "}" +
      "float cloudSdf(vec2 p, float s){" +
      "  vec2 q = p / s;" +
      "  float c1 = length(q - vec2(-0.088, -0.016)) - 0.072;" +
      "  float c2 = length(q - vec2(-0.006, 0.036)) - 0.098;" +
      "  float c3 = length(q - vec2(0.094, -0.014)) - 0.066;" +
      "  float d = smin(smin(c1, c2, 0.032), c3, 0.032);" +
      "  d = max(d, -(q.y + 0.072));" +
      "  return d * s;" +
      "}" +
      "" +
      "void main(){" +
      "  vec2 uv = gl_FragCoord.xy / u_res;" +
      "  float asp = u_res.x / max(1.0, u_res.y);" +
      "  vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);" +
      "  vec2 m = vec2((u_ptr.x - 0.5) * asp, (1.0 - u_ptr.y) - 0.5);" +
      "  float t = u_time;" +
      "" +
      "  /* Serene twilight sky depth */" +
      "  vec3 col = mix(vec3(0.038, 0.049, 0.074), vec3(0.062, 0.080, 0.122), uv.y);" +
      "  col += u_skyA * exp(-length(p - vec2(0.46, 0.24) + m * 0.08) * 1.85) * 0.24;" +
      "  col += u_skyB * exp(-length(p - vec2(-0.54, 0.14) + m * 0.11) * 1.95) * 0.16;" +
      "  col += u_accent * exp(-length(p - vec2(0.24, -0.18) - m * 0.09) * 1.9) * 0.15;" +
      "" +
      "  /* Distant soft companion cloud wisps (far Z-layer for sky depth) */" +
      "  float driftFar = sin(t * 0.07) * 0.06;" +
      "  vec2 farA = vec2(-0.48 + driftFar, 0.26 + u_scroll * 0.06) - m * 0.03;" +
      "  float dFarA = cloudSdf(p - farA, 1.35);" +
      "  col += mix(u_skyB, vec3(0.75, 0.84, 0.96), 0.55) * exp(-max(0.0, dFarA) * 11.0) * 0.07;" +
      "" +
      "  vec2 farB = vec2(0.06 - driftFar * 0.8, -0.34 + u_scroll * 0.09) - m * 0.045;" +
      "  float dFarB = cloudSdf(p - farB, 1.55);" +
      "  col += mix(u_skyA, vec3(0.72, 0.84, 0.96), 0.5) * exp(-max(0.0, dFarB) * 10.0) * 0.06;" +
      "" +
      "  /* Main sculptural Wind-Up Cloud: framed cleanly on both desktop and mobile */" +
      "  float wide = smoothstep(0.62, 1.08, asp);" +
      "  float xAnchor = mix(asp * 0.16, 0.37, wide);" +
      "  float yAnchor = mix(0.355, 0.22, wide) + u_scroll * 0.16;" +
      "  float floatY = sin(t * 0.36) * 0.010 + sin(u_wind * 1.57) * 0.007;" +
      "  float driftX = cos(t * 0.21) * 0.009;" +
      "  vec2 cc = vec2(xAnchor + driftX, yAnchor + floatY) - m * (0.028 + wide * 0.025);" +
      "  float clScale = mix(0.50, 1.04, wide);" +
      "  vec2 cp = (p - cc) / clScale;" +
      "  float vis = mix(0.76, 0.94, wide);" +
      "" +
      "  /* Machined horizontal butterfly wind-up key with smooth cosine foreshortening */" +
      "  float angle = u_wind * 3.1415926 + t * 0.18;" +
      "  float kw = max(0.010, abs(cos(angle)) * 0.030);" +
      "  float stem = sdRBox(cp - vec2(0.155, -0.014), vec2(0.048, 0.013), 0.006);" +
      "  float wTop = sdRBox(cp - vec2(0.212, 0.032), vec2(kw, 0.042), 0.013);" +
      "  float wBot = sdRBox(cp - vec2(0.212, -0.058), vec2(kw, 0.042), 0.013);" +
      "  float keyD = min(stem, min(wTop, wBot)) * clScale;" +
      "" +
      "  /* Soft atmospheric backlight halo behind the cloud */" +
      "  float clD = cloudSdf(p - cc, clScale);" +
      "  col += mix(u_skyA, vec3(0.62, 0.80, 0.98), 0.45) * exp(-max(0.0, clD) * 7.8) * 0.26;" +
      "  col += vec3(0.95, 0.72, 0.38) * exp(-max(0.0, keyD) * 14.5) * 0.22;" +
      "" +
      "  /* Draw wind-up key behind cloud edge with crisp AA */" +
      "  float aa = 0.0018;" +
      "  vec3 keyColTop = mix(vec3(0.96, 0.76, 0.40), vec3(0.99, 0.90, 0.62), smoothstep(-0.02, 0.03, cp.y));" +
      "  vec3 keyColBot = vec3(0.94, 0.49, 0.39);" +
      "  col = mix(col, vec3(0.80, 0.54, 0.32), smoothstep(aa, -aa, stem * clScale) * 0.88 * vis);" +
      "  col = mix(col, keyColTop, smoothstep(aa, -aa, wTop * clScale) * 0.94 * vis);" +
      "  col = mix(col, keyColBot, smoothstep(aa, -aa, wBot * clScale) * 0.92 * vis);" +
      "" +
      "  /* Draw sculpted backlit frosted-pearl cloud with recessed key socket */" +
      "  float clMask = smoothstep(aa * 1.15, -aa * 1.15, clD);" +
      "  float rim = smoothstep(0.014, 0.0, abs(clD + 0.004)) * smoothstep(-0.06, 0.08, cp.y - cp.x * 0.4);" +
      "  vec2 sockP = (cp - vec2(0.146, -0.014)) / vec2(0.010, 0.022);" +
      "  float socket = smoothstep(1.15, 0.55, length(sockP));" +
      "  vec3 clShade = mix(vec3(0.46, 0.58, 0.74), vec3(0.93, 0.97, 1.0), clamp((cp.y + 0.08) * 5.2 - cp.x * 1.1, 0.0, 1.0));" +
      "  clShade = mix(clShade, u_skyA * 1.05, 0.14);" +
      "  clShade = mix(clShade, vec3(0.20, 0.27, 0.38), socket * 0.52);" +
      "  clShade += vec3(1.0) * rim * 0.24;" +
      "  col = mix(col, clShade * 0.88, clMask * vis);" +
      "" +
      "  /* Gentle tone curve + IGN anti-banding dither */" +
      "  col = col / (1.0 + col * 0.32);" +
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
      ptr: gl.getUniformLocation(prog, "u_ptr"),
      scroll: gl.getUniformLocation(prog, "u_scroll"),
      wind: gl.getUniformLocation(prog, "u_wind"),
      skyA: gl.getUniformLocation(prog, "u_skyA"),
      skyB: gl.getUniformLocation(prog, "u_skyB"),
      accent: gl.getUniformLocation(prog, "u_accent")
    };

    /* 4 Serene Twilight Sky Moods cycled gently by winding the cloud */
    var PHASE_PALETTES = [
      { a: [0.23, 0.84, 0.75], b: [0.33, 0.56, 0.96] }, /* Polar Night (Teal / Cobalt) */
      { a: [0.94, 0.52, 0.42], b: [0.94, 0.72, 0.36] }, /* First Light (Coral / Amber) */
      { a: [0.34, 0.60, 0.96], b: [0.26, 0.78, 0.74] }, /* High Sky (Cobalt / Aqua) */
      { a: [0.94, 0.72, 0.36], b: [0.88, 0.46, 0.44] }  /* Dusk (Amber / Rose) */
    ];

    var WORK_ACCENTS = [
      [0.23, 0.84, 0.75], /* Aurora (#3ad6be) */
      [0.66, 0.91, 0.53], /* 生活成分表 (#a9e886) */
      [0.94, 0.49, 0.39], /* Psychology (#f07c64) */
      [0.33, 0.56, 0.96], /* Music (#5590f5) */
      [0.94, 0.72, 0.35]  /* Mini-Games (#f0b758) */
    ];

    var prefersReduced =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var targetPtr = { x: 0.62, y: 0.34 };
    var ptr = { x: 0.62, y: 0.34, vx: 0, vy: 0 };
    var targetScroll = 0;
    var scrollVal = 0;
    var targetWind = 0;
    var windVal = 0;
    var windVel = 0;
    var focusWork = -1;

    var curA = PHASE_PALETTES[0].a.slice();
    var curB = PHASE_PALETTES[0].b.slice();
    var curAcc = [0.35, 0.62, 0.86];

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
      gl.uniform2f(locs.ptr, ptr.x, ptr.y);
      gl.uniform1f(locs.scroll, scrollVal);
      gl.uniform1f(locs.wind, windVal);
      gl.uniform3f(locs.skyA, curA[0], curA[1], curA[2]);
      gl.uniform3f(locs.skyB, curB[0], curB[1], curB[2]);
      gl.uniform3f(locs.accent, curAcc[0], curAcc[1], curAcc[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    window.addEventListener("pointermove", function (e) {
      targetPtr.x = Math.max(0, Math.min(1, e.clientX / Math.max(1, window.innerWidth)));
      targetPtr.y = Math.max(0, Math.min(1, e.clientY / Math.max(1, window.innerHeight)));
    }, { passive: true });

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

      /* Overdamped pointer & wind-up springs (zeta = 1.25, zero overshoot) */
      var w2 = 3.24;
      var z2w = 4.5;
      ptr.vx += (w2 * (targetPtr.x - ptr.x) - z2w * ptr.vx) * dt;
      ptr.vy += (w2 * (targetPtr.y - ptr.y) - z2w * ptr.vy) * dt;
      ptr.x += ptr.vx * dt;
      ptr.y += ptr.vy * dt;

      windVel += (4.8 * (targetWind - windVal) - 5.4 * windVel) * dt;
      windVal += windVel * dt;

      scrollVal += (targetScroll - scrollVal) * Math.min(1, dt * 4.0);

      var pal = PHASE_PALETTES[skyPhaseIndex % PHASE_PALETTES.length];
      var accTarget = focusWork >= 0 ? WORK_ACCENTS[focusWork] : pal.b;
      var lerpRate = Math.min(1, dt * 1.8);
      for (var c = 0; c < 3; c += 1) {
        curA[c] += (pal.a[c] - curA[c]) * lerpRate;
        curB[c] += (pal.b[c] - curB[c]) * lerpRate;
        curAcc[c] += (accTarget[c] - curAcc[c]) * lerpRate;
      }

      draw((now - t0) * 0.001);
      rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (prefersReduced) {
        var pal = PHASE_PALETTES[skyPhaseIndex % PHASE_PALETTES.length];
        curA = pal.a.slice();
        curB = pal.b.slice();
        curAcc = pal.b.slice();
        windVal = targetWind;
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
      windOnce: function () {
        targetWind += 1.0;
        if (prefersReduced) {
          startLoop();
        }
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
    applyLanguage(detectInitialLanguage());

    var langBtns = document.querySelectorAll("[data-lang]");
    for (var i = 0; i < langBtns.length; i += 1) {
      langBtns[i].addEventListener("click", function (event) {
        var nextLang = event.currentTarget.getAttribute("data-lang");
        if (nextLang && Object.prototype.hasOwnProperty.call(COPY, nextLang)) {
          applyLanguage(nextLang);
        }
      });
    }

    var skyCtrl = initWindUpSky();

    var windBtn = document.getElementById("wind-btn");
    if (windBtn) {
      windBtn.addEventListener("click", function () {
        windTurns = (windTurns + 1) % 4;
        skyPhaseIndex = (skyPhaseIndex + 1) % 4;

        windBtn.classList.remove("is-turn-1", "is-turn-2", "is-turn-3");
        if (windTurns === 1) windBtn.classList.add("is-turn-1");
        else if (windTurns === 2) windBtn.classList.add("is-turn-2");
        else if (windTurns === 3) windBtn.classList.add("is-turn-3");

        updatePhaseReadout();
        if (skyCtrl) skyCtrl.windOnce();
      });
    }

    trackProductionPageview();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
