/* ============================================================================
 * PocketStageView v38.0 — Hardware OLED Acoustic Stage, Adaptive Velocity Grid
 *                         & 5-Theme Instrument Micro-Rituals
 * ============================================================================
 * Pure Canvas 2D + DOM HUD rendering module:
 *  - Zero external fonts, zero external images, strict CSP safe
 *  - Zero per-frame canvas blur shadows (uses pre-baked offscreen glow sprites)
 *  - Zero per-frame object-pool GC churn & automatic 0%-CPU idle rAF sleep
 *  - Full prefers-reduced-motion: reduce degradation
 *  - Unified deep recessed stage polarity across all 5 visual themes
 *    (calfskin, field808, bluenote, console, terracotta + legacy fallbacks)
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

  var FONT_SANS = '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", sans-serif';
  var FONT_MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';

  /* Legacy theme migration fallback (amber -> calfskin, 808 -> field808, etc.) */
  var THEME_ALIAS = {
    calfskin:   "calfskin",
    amber:      "calfskin",
    field808:   "field808",
    "808":      "field808",
    bluenote:   "bluenote",
    console:    "console",
    emerald:    "console",
    terracotta: "terracotta",
    burgundy:   "terracotta"
  };

  /* Unified deep recessed stage palettes tuned for >= 5.5:1–16:1 WCAG contrast */
  var THEME_PALETTES = {
    calfskin: {
      bg:        [24, 21, 18],
      primary:   [234, 136, 60],
      accent:    [224, 102, 54],
      secondary: [245, 240, 230],
      brass:     [214, 170, 98],
      ink:       [245, 240, 230],
      muted:     [184, 171, 152],
      stamp:     [242, 146, 78],
      lanes: {
        hat:   [228, 196, 138],
        rim:   [212, 168, 108],
        snare: [245, 240, 230],
        kick:  [234, 136, 60]
      }
    },
    field808: {
      bg:        [19, 20, 23],
      primary:   [242, 92, 34],
      accent:    [235, 75, 52],
      secondary: [244, 243, 239],
      brass:     [240, 180, 41],
      ink:       [244, 243, 239],
      muted:     [162, 166, 174],
      stamp:     [242, 114, 48],
      lanes: {
        hat:   [240, 180, 41],
        rim:   [242, 109, 33],
        snare: [239, 236, 228],
        kick:  [235, 75, 52]
      }
    },
    bluenote: {
      bg:        [8, 13, 24],
      primary:   [224, 172, 72],
      accent:    [232, 185, 94],
      secondary: [108, 162, 255],
      brass:     [224, 172, 72],
      ink:       [237, 242, 250],
      muted:     [154, 172, 200],
      stamp:     [232, 185, 94],
      lanes: {
        hat:   [232, 185, 94],
        rim:   [198, 166, 112],
        snare: [237, 242, 250],
        kick:  [108, 162, 255]
      }
    },
    console: {
      bg:        [7, 14, 12],
      primary:   [63, 214, 160],
      accent:    [78, 227, 173],
      secondary: [232, 213, 163],
      brass:     [218, 194, 140],
      ink:       [232, 223, 200],
      muted:     [150, 174, 164],
      stamp:     [78, 227, 173],
      lanes: {
        hat:   [232, 213, 163],
        rim:   [118, 210, 178],
        snare: [234, 242, 238],
        kick:  [63, 214, 160]
      }
    },
    terracotta: {
      bg:        [17, 12, 10],
      primary:   [245, 134, 73],
      accent:    [232, 106, 59],
      secondary: [245, 236, 224],
      brass:     [234, 170, 98],
      ink:       [245, 236, 224],
      muted:     [186, 166, 152],
      stamp:     [245, 148, 86],
      lanes: {
        hat:   [236, 186, 124],
        rim:   [222, 150, 112],
        snare: [245, 236, 224],
        kick:  [238, 116, 66]
      }
    }
  };

  /* Iconic TR-808 4-band hardware colors (WCAG-tested on #131417) */
  var TR808_COLORS = [
    [235, 75, 52],   /* #EB4B34 Red */
    [242, 109, 33],  /* #F26D21 Signal Orange */
    [240, 180, 41],  /* #F0B429 Warm Amber Yellow */
    [239, 236, 228]  /* #EFECE4 Studio Ivory */
  ];

  /* Kit acoustic physics profiles (10 kits: 3 modern flagship + 7 classic/specialty) */
  var KIT_PHYSICS = {
    "modern-pop": { damp: 0.89, speed: 0.019, maxR: 0.27 },
    club:         { damp: 0.91, speed: 0.021, maxR: 0.29 },
    indie:        { damp: 0.80, speed: 0.013, maxR: 0.19 },
    cajon:        { damp: 0.88, speed: 0.015, maxR: 0.25 },
    brush:        { damp: 0.90, speed: 0.012, maxR: 0.24 },
    folk:         { damp: 0.85, speed: 0.016, maxR: 0.23 },
    tape:         { damp: 0.72, speed: 0.008, maxR: 0.11 },
    "808":        { damp: 0.91, speed: 0.017, maxR: 0.26 },
    arena:        { damp: 0.92, speed: 0.020, maxR: 0.30 },
    zen:          { damp: 0.94, speed: 0.009, maxR: 0.38 }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rgbaStr(rgb, a) {
    return "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + clamp(a, 0, 1).toFixed(3) + ")";
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, rad);
      return;
    }
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function normalizeTheme(raw) {
    if (!raw) return "calfskin";
    return THEME_ALIAS[raw] || "calfskin";
  }

  function getMeterSpec(groove) {
    var steps = (groove && groove.steps) ? groove.steps : 16;
    var bpb = (groove && groove.beatsPerBar) ? groove.beatsPerBar : 4;
    var meter = (groove && groove.meter) ? groove.meter : (bpb + "/4");

    if (meter === "5/4" || (steps === 20 && bpb === 5)) {
      return {
        meter: "5/4",
        steps: 20,
        bpb: 5,
        spb: 4,
        groups: [3, 2],
        stepGroups: [4, 4, 4, 4, 4],
        splitAfterBeat: [2],       /* breathing gap after beat index 2 (between 3 and 4) */
        splitAfterStep: [11],      /* divider after step index 11 (between 12 and 13) */
        leaders: [0, 3],
        label: "3+2"
      };
    }
    if (meter === "7/8" || (steps === 14 && bpb === 7)) {
      return {
        meter: "7/8",
        steps: 14,
        bpb: 7,
        spb: 2,
        groups: [2, 2, 3],
        stepGroups: [4, 4, 6],
        splitAfterBeat: [1, 3],    /* gaps after beat index 1 and 3 -> 2+2+3 */
        splitAfterStep: [3, 7],    /* dividers after step 3 and 7 -> 4+4+6 */
        leaders: [0, 2, 4],
        label: "2+2+3"
      };
    }
    if (meter === "6/8" || (steps === 12 && bpb === 2)) {
      return {
        meter: "6/8",
        steps: 12,
        bpb: 2,
        spb: 6,
        groups: [1, 1],
        stepGroups: [6, 6],
        splitAfterBeat: [0],
        splitAfterStep: [5],
        leaders: [0, 1],
        label: "3+3",
        isCompound68: true
      };
    }
    if (meter === "3/4" || (steps === 12 && bpb === 3)) {
      return {
        meter: "3/4",
        steps: 12,
        bpb: 3,
        spb: 4,
        groups: [3],
        stepGroups: [4, 4, 4],
        splitAfterBeat: [],
        splitAfterStep: [],
        leaders: [0],
        label: "",
        isWaltz34: true
      };
    }
    var spb4 = Math.max(1, Math.round(steps / Math.max(1, bpb)));
    var sg4 = [];
    for (var i = 0; i < bpb; i += 1) sg4.push(spb4);
    return {
      meter: meter || "4/4",
      steps: steps,
      bpb: bpb,
      spb: spb4,
      groups: [bpb],
      stepGroups: sg4,
      splitAfterBeat: [],
      splitAfterStep: [],
      leaders: [0],
      label: ""
    };
  }

  /* ==========================================================================
   * Offscreen Canvas Asset Caches (Zero per-frame canvas blur, strict CSP)
   * ========================================================================== */
  var glowCache = {};
  var glowCacheKeys = [];

  function getGlowSprite(r, g, b) {
    var key = r + "," + g + "," + b;
    if (glowCache[key]) return glowCache[key];
    if (typeof document === "undefined") return null;
    var c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    var gctx = c.getContext("2d");
    if (!gctx) return null;
    var grad = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(" + r + "," + g + "," + b + ", 1)");
    grad.addColorStop(0.28, "rgba(" + r + "," + g + "," + b + ", 0.56)");
    grad.addColorStop(0.62, "rgba(" + r + "," + g + "," + b + ", 0.16)");
    grad.addColorStop(1, "rgba(" + r + "," + g + "," + b + ", 0)");
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 64, 64);

    glowCache[key] = c;
    glowCacheKeys.push(key);
    if (glowCacheKeys.length > 20) {
      var oldKey = glowCacheKeys.shift();
      delete glowCache[oldKey];
    }
    return c;
  }

  var filamentSprites = null;
  function getFilamentSprites() {
    if (filamentSprites) return filamentSprites;
    if (typeof document === "undefined") return null;

    function makeEllipse(stops) {
      var c = document.createElement("canvas");
      c.width = 128;
      c.height = 64;
      var gc = c.getContext("2d");
      if (!gc) return null;
      gc.save();
      gc.translate(64, 64);
      gc.scale(1.0, 0.52);
      var gr = gc.createRadialGradient(0, 0, 2, 0, 0, 64);
      for (var i = 0; i < stops.length; i += 1) {
        gr.addColorStop(stops[i][0], stops[i][1]);
      }
      gc.fillStyle = gr;
      gc.fillRect(-64, -128, 128, 128);
      gc.restore();
      return c;
    }

    filamentSprites = {
      ember: makeEllipse([
        [0.0, "rgba(116, 30, 12, 1)"],
        [0.45, "rgba(90, 24, 8, 0.65)"],
        [1.0, "rgba(90, 24, 8, 0)"]
      ]),
      warm: makeEllipse([
        [0.0, "rgba(245, 164, 91, 1)"],
        [0.36, "rgba(232, 106, 59, 0.72)"],
        [0.72, "rgba(180, 62, 24, 0.24)"],
        [1.0, "rgba(180, 62, 24, 0)"]
      ])
    };
    return filamentSprites;
  }

  /* Deterministic kit surface micro-textures (128x128 tiles, generated once) */
  var kitTileCache = {};
  function getKitTextureTile(kit) {
    var id = kit || "cajon";
    if (kitTileCache[id]) return kitTileCache[id];
    if (typeof document === "undefined") return null;

    var c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    var g = c.getContext("2d");
    if (!g) return null;

    var rng = mulberry32(id.charCodeAt(0) * 19937 + id.length * 911);

    if (id === "cajon") {
      /* Subtle horizontal birch panel grain */
      for (var y = 0; y < 128; y += 2) {
        var a = 0.016 + rng() * 0.032;
        g.strokeStyle = "rgba(238, 198, 142, " + a.toFixed(3) + ")";
        g.lineWidth = rng() > 0.75 ? 1.2 : 0.7;
        g.beginPath();
        g.moveTo(0, y + 0.5);
        var bend = (rng() - 0.5) * 3.0;
        g.bezierCurveTo(42, y + bend, 86, y - bend, 128, y + 0.5);
        g.stroke();
      }
      for (var p = 0; p < 28; p += 1) {
        g.fillStyle = "rgba(255, 224, 178, 0.035)";
        g.fillRect(rng() * 120, rng() * 128, 4 + rng() * 10, 0.8);
      }
    } else if (id === "brush") {
      /* Coated-head fine frosted grit stipple */
      for (var bi = 0; bi < 420; bi += 1) {
        var ba = 0.02 + rng() * 0.038;
        g.fillStyle = "rgba(210, 224, 242, " + ba.toFixed(3) + ")";
        var sz = rng() > 0.8 ? 1.3 : 0.85;
        g.fillRect(rng() * 128, rng() * 128, sz, sz);
      }
    } else if (id === "folk") {
      /* Natural calfskin subtle organic mottle */
      for (var fi = 0; fi < 280; fi += 1) {
        g.fillStyle = "rgba(238, 218, 184, " + (0.018 + rng() * 0.032).toFixed(3) + ")";
        g.beginPath();
        g.arc(rng() * 128, rng() * 128, 0.7 + rng() * 1.4, 0, Math.PI * 2);
        g.fill();
      }
    } else if (id === "tape") {
      /* Vintage damped linen cross-weave micro-grid + analog dust */
      g.strokeStyle = "rgba(224, 206, 168, 0.038)";
      g.lineWidth = 0.75;
      for (var tx = 0; tx < 128; tx += 6) {
        g.beginPath();
        g.moveTo(tx + 0.5, 0);
        g.lineTo(tx + 0.5, 128);
        g.stroke();
      }
      for (var ty = 0; ty < 128; ty += 6) {
        g.beginPath();
        g.moveTo(0, ty + 0.5);
        g.lineTo(128, ty + 0.5);
        g.stroke();
      }
      for (var td = 0; td < 110; td += 1) {
        g.fillStyle = "rgba(242, 224, 186, 0.03)";
        g.fillRect(rng() * 128, rng() * 128, 1, 1);
      }
    } else if (id === "modern-pop") {
      /* Sleek studio anodized brushed sheen + micro dot matrix */
      for (var my = 0; my < 128; my += 4) {
        g.fillStyle = "rgba(244, 240, 246, " + (0.012 + rng() * 0.016).toFixed(3) + ")";
        g.fillRect(0, my, 128, 1);
      }
      g.fillStyle = "rgba(232, 74, 127, 0.055)";
      for (var mx = 8; mx < 128; mx += 16) {
        for (var md = 8; md < 128; md += 16) {
          g.fillRect(mx, md, 1.5, 1.5);
        }
      }
    } else if (id === "club") {
      /* Crisp dark club precision sub-grid + violet studio ticks */
      g.strokeStyle = "rgba(180, 168, 255, 0.038)";
      g.lineWidth = 0.85;
      for (var clx = 0; clx < 128; clx += 16) {
        g.beginPath();
        g.moveTo(clx + 0.5, 0);
        g.lineTo(clx + 0.5, 128);
        g.stroke();
      }
      for (var cly = 0; cly < 128; cly += 16) {
        g.beginPath();
        g.moveTo(0, cly + 0.5);
        g.lineTo(128, cly + 0.5);
        g.stroke();
      }
      g.fillStyle = "rgba(124, 92, 255, 0.065)";
      for (var ccx = 0; ccx < 128; ccx += 32) {
        for (var ccy = 0; ccy < 128; ccy += 32) {
          g.fillRect(ccx - 0.5, ccy - 0.5, 2, 2);
        }
      }
    } else if (id === "indie") {
      /* Tight dry analog studio room grain + subtle teal speckle */
      for (var ii = 0; ii < 300; ii += 1) {
        g.fillStyle = "rgba(220, 232, 224, " + (0.016 + rng() * 0.026).toFixed(3) + ")";
        g.fillRect(rng() * 128, rng() * 128, 1.1, 1.1);
      }
      for (var it = 0; it < 24; it += 1) {
        g.fillStyle = "rgba(46, 168, 178, 0.04)";
        g.fillRect(rng() * 120, rng() * 128, 6 + rng() * 12, 0.8);
      }
    } else if (id === "808") {
      /* Precision 1px oscilloscope graticule */
      g.strokeStyle = "rgba(244, 243, 239, 0.045)";
      g.lineWidth = 1;
      for (var ox = 0; ox < 128; ox += 16) {
        g.beginPath();
        g.moveTo(ox + 0.5, 0);
        g.lineTo(ox + 0.5, 128);
        g.stroke();
      }
      for (var oy = 0; oy < 128; oy += 16) {
        g.beginPath();
        g.moveTo(0, oy + 0.5);
        g.lineTo(128, oy + 0.5);
        g.stroke();
      }
      g.fillStyle = "rgba(244, 243, 239, 0.07)";
      for (var cx = 0; cx < 128; cx += 32) {
        for (var cy = 0; cy < 128; cy += 32) {
          g.fillRect(cx - 0.5, cy - 0.5, 2, 2);
        }
      }
    } else if (id === "zen") {
      /* Xuan paper & mineral bluestone fine fibers */
      for (var zi = 0; zi < 95; zi += 1) {
        var zx = rng() * 128;
        var zy = rng() * 128;
        var ang = rng() * Math.PI * 2;
        var len = 3 + rng() * 8;
        g.strokeStyle = "rgba(182, 218, 206, " + (0.018 + rng() * 0.026).toFixed(3) + ")";
        g.lineWidth = 0.65;
        g.beginPath();
        g.moveTo(zx, zy);
        g.lineTo(zx + Math.cos(ang) * len, zy + Math.sin(ang) * len);
        g.stroke();
      }
    } else {
      /* arena uses volumetric top haze rendered directly; keep minimal subtle grain */
      for (var ai = 0; ai < 120; ai += 1) {
        g.fillStyle = "rgba(245, 235, 225, 0.024)";
        g.fillRect(rng() * 128, rng() * 128, 1, 1);
      }
    }

    kitTileCache[id] = c;
    return c;
  }

  /* Deterministic letterpress ink-stamp micro-grain speckle list */
  var stampGrainPts = null;
  function getStampGrainPoints() {
    if (stampGrainPts) return stampGrainPts;
    var rng = mulberry32(19590817);
    stampGrainPts = [];
    for (var i = 0; i < 42; i += 1) {
      stampGrainPts.push({
        u: rng(),
        v: rng(),
        r: 0.45 + rng() * 0.95
      });
    }
    return stampGrainPts;
  }

  /* ==========================================================================
   * Main PocketStageView Factory
   * ========================================================================== */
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
    var lastFrameMs = 0;
    var beatThumpTimer = 0;
    var drumPulseTimer = 0;

    /* Reduced motion media query listener */
    var reducedMotion = false;
    var rmQuery = (typeof window !== "undefined" && typeof window.matchMedia === "function")
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    if (rmQuery) {
      reducedMotion = Boolean(rmQuery.matches);
      var onRmChange = function (e) { reducedMotion = Boolean(e.matches); };
      if (typeof rmQuery.addEventListener === "function") rmQuery.addEventListener("change", onRmChange);
      else if (typeof rmQuery.addListener === "function") rmQuery.addListener(onRmChange);
    }

    /* Public state object (backward-compatible with app.js!) */
    var state = {
      step: -1,
      totalSteps: 16,
      lastStepMs: 0,
      stepDurMs: 150,
      curStepDurMs: 150,
      fillActive: false,
      kickPulse: 0,
      snarePulse: 0,
      hatPulse: 0,
      rimPulse: 0,
      crashPulse: 0,
      barCount: 0,
      ripples: []
    };

    /* Zero-GC Per-Cell, Per-Pad & Per-Beat Strike Impulse Buffers (100% On-Hit Animation!) */
    var LANE_COUNT = 4;
    var MAX_STEPS = 20;
    var cellStrike = new Float32Array(LANE_COUNT * MAX_STEPS);
    var cellRingAge = new Float32Array(LANE_COUNT * MAX_STEPS);
    var padStrike = new Float32Array(LANE_COUNT);
    var beatStrike = new Float32Array(8);
    var beatRingAge = new Float32Array(8);
    var crashDotRing = 0;

    /* Tight Localized User-Tap Ripple Pool (ONLY for direct Tap-Tempo / Calibrator touch!) */
    var RIPPLE_CAP = 8;
    var ripplePool = [];
    for (var rpInit = 0; rpInit < RIPPLE_CAP; rpInit += 1) {
      ripplePool.push({
        active: false, nx: 0.5, ny: 0.5, r: 0.01, maxR: 0.09, speed: 0.011,
        alpha: 0, damp: 0.84, rgb: [234, 136, 60], kind: "ring", lineW: 1.4, layer: 0
      });
    }
    var rippleCursor = 0;

    /* Listening onset ticks fixed pool */
    var ONSET_CAP = 12;
    var onsetTicks = [];
    for (var otInit = 0; otInit < ONSET_CAP; otInit += 1) {
      onsetTicks.push({ active: false, xFrac: 0.92, age: 0, strength: 0 });
    }
    var onsetCursor = 0;
    var lastOnsetMs = 0;
    var prevListenPeak = 0;

    /* Internal state */
    var auditionState = { active: false, kit: "", age: 0, dur: 0.36, rgb: [234, 136, 60] };
    var localTapTimes = [];
    var localTapLastMs = 0;
    var isCountInActive = false;

    /* Grid left preview pad manual press animations */
    var padPress = [0, 0, 0, 0];

    /* Listening & Live Sync cached telemetry */
    var lockState = { visible: false, pct: 0, meter: "4/4" };
    var micState = { level: "good", peak: 0 };
    var latestSyncSnap = null;

    /* Theme 2 (field808): 280ms easeOutQuart 20-slot meter regrouping animator */
    var segFromX = new Float32Array(20);
    var segFromW = new Float32Array(20);
    var segToX = new Float32Array(20);
    var segToW = new Float32Array(20);
    var segCurX = new Float32Array(20);
    var segCurW = new Float32Array(20);
    var segAnim = {
      key: "",
      active: false,
      startMs: 0,
      durMs: 280,
      count: 16,
      badgeText: "",
      badgeStartMs: 0,
      badgeDurMs: 1400
    };

    /* Theme 3 (bluenote): offscreen concentric vinyl micro-groove cache */
    var vinylCache = { canvas: null, w: 0, h: 0 };

    /* Theme 4 (console): true analog VU ballistics (35ms rise / 280ms fall / 420ms peak hold) */
    var vuState = {
      display: 0,
      peakHold: 0,
      peakHoldTimer: 0,
      overloadGlow: 0
    };

    /* Theme 5 (terracotta): blackbody filament 0.55s warm-up / 1.1s cooldown */
    var filamentState = {
      level: 0,
      target: 0
    };

    /* Lock Stamp ("LOCKED · 96" / "TAPPED · 96") */
    var stampState = {
      active: false,
      mode: "locked",
      bpm: 96,
      meter: "4/4",
      startMs: 0,
      totalMs: 2600
    };

    /* Craftsman odd-meter highlight shimmer (Take Five 1959 & 7/8) */
    var meterHighlight = {
      active: false,
      label: "",
      startMs: 0,
      durMs: 1200
    };

    /* Transient Grid feedback pill when editing underlying Verse/Chorus steps during a Bar-8 Fill */
    var fillEditNotice = {
      active: false,
      text: "",
      startMs: 0,
      durMs: 1550
    };

    /* Kit CanvasPattern cache per context */
    var patternCache = { ctx: null, kit: "", pat: null };

    /* Zero-GC reusable buffers for 60fps Feel / Grid rendering */
    var feelLayoutBuf = {
      padLeft: 0,
      padRight: 0,
      innerW: 0,
      colW: 0,
      splitGap: 0,
      stepXs: new Float32Array(MAX_STEPS),
      beatXs: new Float32Array(8),
      baseR: 0,
      beatY: 0,
      scoreTop: 0,
      scoreBot: 0,
      scoreH: 0,
      laneH: 0,
      promptY: 0,
      hNorm: 0,
      wNorm: 0
    };
    var gridGeomBuf = {
      padLeft: 44,
      padRight: 10,
      headerH: 20,
      topOffset: 0,
      topY: 20,
      botY: 160,
      innerW: 260,
      innerH: 140,
      hNorm: 0,
      wNorm: 0
    };
    var TOPPER_HAT_RGB = [78, 227, 173];
    var TOPPER_RIM_RGB = [122, 224, 186];
    var laneDefsBuf = [
      { key: "hat",   label: "踏鈸", color: TOPPER_HAT_RGB, dimInPercOnly: false },
      { key: "rim",   label: "鼓框", color: TOPPER_RIM_RGB, dimInPercOnly: false },
      { key: "snare", label: "小鼓", color: TOPPER_HAT_RGB, dimInPercOnly: true },
      { key: "kick",  label: "大鼓", color: TOPPER_HAT_RGB, dimInPercOnly: true }
    ];
    var playheadGradCache = { ctx: null, key: "", grad: null };

    function fillLaneDefs(pal, isZh) {
      laneDefsBuf[0].label = isZh ? "踏鈸" : "HAT";
      laneDefsBuf[0].color = engine.topperMode ? TOPPER_HAT_RGB : pal.lanes.hat;
      laneDefsBuf[1].label = isZh ? "鼓框" : "RIM";
      laneDefsBuf[1].color = engine.topperMode ? TOPPER_RIM_RGB : pal.lanes.rim;
      laneDefsBuf[2].label = isZh ? "小鼓" : "SNR";
      laneDefsBuf[2].color = pal.lanes.snare;
      laneDefsBuf[3].label = isZh ? "大鼓" : "KCK";
      laneDefsBuf[3].color = pal.lanes.kick;
      return laneDefsBuf;
    }

    /* ------------------------------------------------------------------------
     * Strike & Tap Pool Spawners
     * ------------------------------------------------------------------------ */
    function triggerCellStrike(laneIdx, stepIdx, vel) {
      if (laneIdx < 0 || laneIdx >= LANE_COUNT || stepIdx < 0 || stepIdx >= MAX_STEPS) return;
      var v = clamp(typeof vel === "number" ? vel : 0, 0, 1);
      if (v <= 0.005) return;
      var idx = laneIdx * MAX_STEPS + stepIdx;
      cellStrike[idx] = Math.max(cellStrike[idx], v);
      cellRingAge[idx] = 0.001;
      padStrike[laneIdx] = Math.max(padStrike[laneIdx], v);
    }

    function clearStrikeBuffers() {
      var i;
      for (i = 0; i < cellStrike.length; i += 1) {
        cellStrike[i] = 0;
        cellRingAge[i] = 0;
      }
      for (i = 0; i < padStrike.length; i += 1) padStrike[i] = 0;
      for (i = 0; i < beatStrike.length; i += 1) {
        beatStrike[i] = 0;
        beatRingAge[i] = 0;
      }
      crashDotRing = 0;
    }

    function allocRipple(nx, ny, strength, rgb, opts) {
      var rp = ripplePool[rippleCursor];
      rippleCursor = (rippleCursor + 1) % RIPPLE_CAP;
      var cfg = opts || {};
      rp.active = true;
      rp.nx = nx;
      rp.ny = ny;
      rp.r = cfg.startR !== undefined ? cfg.startR : 0.012;
      rp.maxR = cfg.maxR !== undefined ? cfg.maxR : 0.088;
      rp.speed = cfg.speed !== undefined ? cfg.speed : 0.011;
      rp.alpha = Math.min(0.76, (cfg.alphaScale || 1) * (0.28 + strength * 0.44));
      rp.damp = cfg.damp !== undefined ? cfg.damp : 0.84;
      rp.rgb = rgb || i18n.getKitRgb(engine.kit);
      rp.kind = cfg.kind || "ring";
      rp.lineW = cfg.lineW !== undefined ? cfg.lineW : 1.35;
      rp.layer = cfg.layer || 0;
    }

    /* ------------------------------------------------------------------------
     * DOM HUD & Telemetry Updates (100% Backward Compatible with app.js)
     * ------------------------------------------------------------------------ */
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
          mEl.textContent = lang === "en" ? "BREAK" : "停拍";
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
      lockState.visible = Boolean(visible);
      lockState.pct = clamp(Number(pct) || 0, 0, 100);
      if (readoutText && typeof readoutText === "string") {
        var mMatch = readoutText.match(/\b(4\/4|3\/4|6\/8|5\/4|7\/8)\b/);
        if (mMatch) lockState.meter = mMatch[1];
      }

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
      var pk = isFinite(peak) ? peak : 0;
      var gNow = isFinite(gain) ? gain : 4.0;
      micState.peak = pk;

      var isTrulyQuiet = pk < METER_CFG.lowPeakDead || (pk < METER_CFG.lowPeakBoosted && gNow >= METER_CFG.lowBoostMinGain);
      if (isTrulyQuiet) micState.level = "low";
      else if (pk > METER_CFG.hotPeak) micState.level = "hot";
      else micState.level = "good";

      if (!row) return;
      row.classList.remove("is-low", "is-good", "is-hot");
      var pct = Math.max(4, Math.min(100, Math.round(Math.pow(Math.min(1, pk / 0.28), 0.46) * 100)));
      if (fill) fill.style.width = pct + "%";
      if (badge) badge.textContent = gNow.toFixed(1) + "×";

      if (micState.level === "low") {
        row.classList.add("is-low");
        if (lbl) lbl.textContent = t("micLow");
      } else if (micState.level === "hot") {
        row.classList.add("is-hot");
        if (lbl) lbl.textContent = t("micHot");
      } else {
        row.classList.add("is-good");
        if (lbl) lbl.textContent = t("micGood");
      }
    }

    function updateSyncScope(snap) {
      latestSyncSnap = snap || null;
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
        if (lbl) lbl.textContent = isEn ? "Calibrating AEC…" : "回音消除校準中…";
        return;
      }
      if (snap.mode === "holding") {
        if (dot) dot.style.left = "50%";
        if (lbl) lbl.textContent = isEn ? "Waiting for beat pulse…" : "未偵測到拍點（請靠近音源）";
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
        if (lbl) lbl.textContent = isEn ? ("Locked ±" + absMs + "ms") : ("已鎖定 ±" + absMs + "ms");
      } else if (absMs <= METER_CFG.nudgingBandMs) {
        scope.classList.add("is-nudging");
        if (lbl) {
          if (drumErrMs > 0) lbl.textContent = isEn ? ("Drum +" + absMs + "ms late · syncing") : ("鼓組偏慢 +" + absMs + "ms · 自動對齊中");
          else lbl.textContent = isEn ? ("Drum −" + absMs + "ms early · syncing") : ("鼓組偏快 −" + absMs + "ms · 自動對齊中");
        }
      } else {
        scope.classList.add("is-off");
        if (lbl) {
          if (drumErrMs > 0) lbl.textContent = isEn ? ("Late +" + absMs + "ms (tap −15ms)") : ("鼓組偏慢 +" + absMs + "ms（可點 −15ms）");
          else lbl.textContent = isEn ? ("Early −" + absMs + "ms (tap +15ms)") : ("鼓組偏快 −" + absMs + "ms（可點 +15ms）");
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
        pill.textContent = isEn ? "Live Sync · AEC" : "即時跟拍 · 回音消除中";
        return;
      }
      if (snap.mode === "holding") {
        pill.classList.add("is-holding");
        pill.textContent = isEn ? "Live Sync · Hold" : "即時跟拍 · 待機";
      } else {
        pill.classList.remove("is-holding");
        var drumErr = (typeof snap.drumErrMs === "number")
          ? snap.drumErrMs
          : -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
        var errStr = drumErr >= 0 ? ("+" + drumErr) : ("−" + Math.abs(drumErr));
        pill.textContent = isEn
          ? ("Live Sync · " + errStr + "ms")
          : ("即時跟拍 · " + errStr + "ms");
      }
    }

    /* Art Director Fix: Remove redundant 4 top-right beat LEDs cleanly without breaking legacy callers */
    function renderBeatStrip() {
      var strip = document.getElementById("beat-strip");
      if (!strip) return;
      while (strip.firstChild) strip.removeChild(strip.firstChild);
      strip.hidden = true;
    }

    function ensureLoop() {
      if (!waveRaf) {
        lastFrameMs = 0;
        waveRaf = window.requestAnimationFrame(drawFrame);
      }
    }

    /* Localized touch ring ONLY for direct Tap-Tempo / Calibrator feedback (never drum playback!) */
    function spawnRipple(nx, ny, strength, colorRgb, opts) {
      var kit = (opts && opts.kit) || engine.kit || "cajon";
      var rgb = colorRgb || i18n.getKitRgb(kit);
      var s = clamp(typeof strength === "number" ? strength : 0.70, 0.1, 1.0);
      allocRipple(nx, ny, s, rgb, {
        kit: kit,
        maxR: 0.088,
        speed: 0.011,
        damp: 0.84,
        kind: kit === "tape" ? "soft" : "ring",
        lineW: 1.35
      });
      ensureLoop();
    }

    function resetPlaybackVisuals() {
      state.step = -1;
      state.barCount = 0;
      state.fillActive = false;
      isCountInActive = false;
      filamentState.target = 0;
      clearStrikeBuffers();
      var fillPad = document.getElementById("pad-fill");
      if (fillPad) fillPad.classList.remove("is-armed");
      var outroPad = document.getElementById("pad-outro");
      if (outroPad) outroPad.classList.remove("is-armed");
      var pD = document.getElementById("pulse-drum");
      var pM = document.getElementById("pulse-music");
      if (pD) pD.classList.remove("is-lit");
      if (pM) pM.classList.remove("is-lit");
      updateSyncPill(null);
      ensureLoop();
    }

    /* Letterpress Lock / Tap Rubber Stamp in Canvas top-right safe zone */
    function triggerLockStamp(mode, bpm, meter) {
      var g = getSelectedGroove();
      var m = (mode === "tapped") ? "tapped" : "locked";
      var b = (typeof bpm === "number" && isFinite(bpm) && bpm > 0) ? Math.round(bpm) : Math.round(engine.bpm || 96);
      var mtr = (typeof meter === "string" && meter.length > 0)
        ? meter
        : ((g && g.meter) ? g.meter : "4/4");
      stampState.active = true;
      stampState.mode = m;
      stampState.bpm = b;
      stampState.meter = mtr;
      stampState.startMs = performance.now();
      stampState.totalMs = 2600;
      ensureLoop();
    }

    /* Antique Bronze-Gold Odd-Meter Grouping Shimmer (1.2s) */
    function triggerMeterHighlight(label) {
      var g = getSelectedGroove();
      var spec = getMeterSpec(g);
      meterHighlight.active = true;
      meterHighlight.label = (typeof label === "string" && label.length > 0) ? label : (spec.label || spec.meter);
      meterHighlight.startMs = performance.now();
      meterHighlight.durMs = 1200;
      ensureLoop();
    }

    /* Kit Audition: pulses strictly on the actual Kick & Snare hit spots (zero mid-screen clutter!) */
    function triggerKitAudition(kitId) {
      var kit = kitId || engine.kit || "cajon";
      var theme = getActiveTheme();
      var pal = THEME_PALETTES[theme] || THEME_PALETTES.calfskin;
      var g = getSelectedGroove();
      var spec = getMeterSpec(g);
      var beat2Step = Math.min(spec.steps - 1, spec.spb);

      auditionState.active = true;
      auditionState.kit = kit;
      auditionState.age = 0;
      auditionState.dur = kit === "zen" ? 0.42 : 0.28;
      auditionState.rgb = pal.primary;

      padPress[3] = 0.92;
      padPress[2] = 0.72;
      triggerCellStrike(3, 0, 0.88);
      triggerCellStrike(2, beat2Step, 0.72);
      beatStrike[0] = 0.82;
      beatRingAge[0] = 0.001;
      state.kickPulse = Math.max(state.kickPulse, 0.65);
      state.snarePulse = Math.max(state.snarePulse, 0.55);
      ensureLoop();
    }

    /* Compute real swung step duration matching drum-engine.js */
    function computeStepDurationMs(spec, swingInfo, stepIndex, baseMs) {
      var s = swingInfo.swing;
      var hasSwing = s > 0.005 && (spec.steps === 16 || spec.steps === 20);
      if (!hasSwing || spec.spb !== 4) return baseMs;
      var stepInBeat = stepIndex % 4;
      if (swingInfo.mode === "16th") {
        return (stepInBeat % 2 === 0) ? baseMs * (1 + s * 0.55) : baseMs * (1 - s * 0.55);
      }
      return (stepInBeat === 0 || stepInBeat === 1) ? baseMs * (1 + s * 0.5) : baseMs * (1 - s * 0.5);
    }

    /* ------------------------------------------------------------------------
     * Beat & Hit Callback from PocketDrumEngine (100% Strike-Locked!)
     * ------------------------------------------------------------------------ */
    function highlightBeat(stepIndex, totalSteps, fillActive, meta) {
      var g = getSelectedGroove();
      var spec = getMeterSpec(g);
      var beats = spec.bpb || 4;
      var steps = totalSteps || spec.steps || 16;
      var stepsPerBeat = Math.max(1, Math.round(steps / beats));
      var curBeat = Math.floor(stepIndex / stepsPerBeat) % beats;
      var isOnBeat = (stepIndex % stepsPerBeat) === 0;
      var isCountIn = Boolean(meta && meta.isCountIn);
      isCountInActive = isCountIn;

      if (isOnBeat && !isCountIn) {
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

      /* Restrained Beat-1 underline cue ONLY (keep header/theme/section buttons rock-steady!) */
      if (isOnBeat && curBeat === 0 && !isCountIn) {
        var dial = document.getElementById("bpm-dial");
        var beatBar = document.querySelector(".bpm-beat-bar");
        if (dial) dial.classList.add("is-beat-one");
        if (beatBar) beatBar.classList.add("is-beat-one");
        if (beatThumpTimer) window.clearTimeout(beatThumpTimer);
        beatThumpTimer = window.setTimeout(function () {
          if (dial) dial.classList.remove("is-beat-one");
          if (beatBar) beatBar.classList.remove("is-beat-one");
        }, 110);
      }

      var baseStepMs = Math.max(45, engine.getStepDurationSec() * 1000);
      var swingInfo = getEffectiveSwingInfo(g);
      state.step = stepIndex;
      state.totalSteps = steps;
      state.lastStepMs = performance.now();
      state.stepDurMs = baseStepMs;
      state.curStepDurMs = Math.max(30, computeStepDurationMs(spec, swingInfo, stepIndex, baseStepMs));
      state.fillActive = Boolean(fillActive);
      localTapTimes.length = 0;

      if (meta) {
        var prevBar = state.barCount;
        state.barCount = meta.barCount || state.barCount;
        if (stepIndex === 0 || state.barCount !== prevBar || fillActive) updateHud();

        var hatV = Math.max(meta.hat || 0, meta.crash || 0);
        var rimV = Math.max(meta.rim || 0, meta.tom || 0);
        var snareV = meta.snare || 0;
        var kickV = meta.kick || 0;

        /* Keep aggregate envelopes strictly for Console VU fallback & Terracotta heater sag */
        if (kickV > 0) state.kickPulse = Math.max(state.kickPulse, kickV);
        if (snareV > 0) state.snarePulse = Math.max(state.snarePulse, snareV);
        if (hatV > 0) state.hatPulse = Math.max(state.hatPulse, hatV);
        if (rimV > 0) state.rimPulse = Math.max(state.rimPulse, rimV);
        if (meta.crash > 0) state.crashPulse = Math.max(state.crashPulse, meta.crash);

        if (isCountIn) {
          beatStrike[curBeat] = 0.78;
          beatRingAge[curBeat] = 0.001;
          padStrike[1] = 0.70;
        } else {
          /* Fire strike impulses STRICTLY on the actual sounded drum cells! */
          if (hatV > 0) triggerCellStrike(0, stepIndex, hatV);
          if (rimV > 0) triggerCellStrike(1, stepIndex, rimV);
          if (snareV > 0) triggerCellStrike(2, stepIndex, snareV);
          if (kickV > 0) triggerCellStrike(3, stepIndex, kickV);
          if (meta.crash > 0 && stepIndex === 0) {
            crashDotRing = 0.001;
            if (!engine.isPlaying && meta.crash > 0.40) {
              filamentState.target = 0;
            }
          }
          /* Beat station pops ONLY when an actual drum strikes on that beat! */
          if (isOnBeat) {
            var beatHit = Math.max(kickV, snareV, rimV * 0.85, hatV * 0.55);
            if (beatHit > 0.05) {
              beatStrike[curBeat] = Math.max(beatStrike[curBeat], beatHit);
              beatRingAge[curBeat] = 0.001;
            }
          }
        }
      }
      ensureLoop();
    }

    /* ------------------------------------------------------------------------
     * Theme, Swing & Geometry Helpers (Shared by Renderer + Hit-Testing)
     * ------------------------------------------------------------------------ */
    function getActiveTheme() {
      var raw = (document.body && document.body.getAttribute("data-visual-theme")) || "calfskin";
      return normalizeTheme(raw);
    }

    function getEffectiveSwingInfo(groove) {
      if (engine && typeof engine.getEffectiveSwing === "function") {
        var res = engine.getEffectiveSwing(groove);
        if (res && typeof res.swing === "number" && isFinite(res.swing)) {
          return {
            swing: clamp(res.swing, 0, 0.45),
            mode: res.mode || ((groove && groove.swingMode) || "8th")
          };
        }
      }
      var s = (typeof engine.userSwing === "number" && isFinite(engine.userSwing))
        ? engine.userSwing
        : ((groove && typeof groove.swing === "number") ? groove.swing : 0);
      return {
        swing: clamp(s, 0, 0.45),
        mode: (groove && groove.swingMode) || "8th"
      };
    }

    /* Compute beat node X positions in normalized [0..1] horizontal span (with odd-meter gaps!) */
    function computeBeatLayout(spec, w, h, dpr) {
      var n = spec.bpb;
      var padX = Math.max(26 * dpr, Math.min(46 * dpr, w * 0.095));
      var span = Math.max(60 * dpr, w - padX * 2);
      var xs = new Array(n);
      var ys = new Array(n);
      var centerY = h * 0.435;

      if (spec.isCompound68) {
        /* 6/8: 2 large compound pulses on left-of-group with space for 2 triplet sub-pips each */
        var halfW = span * 0.5;
        xs[0] = padX + halfW * 0.24;
        xs[1] = padX + halfW + halfW * 0.24;
        ys[0] = centerY;
        ys[1] = centerY;
        var minGap68 = halfW * 0.5;
        var baseR68 = clamp(Math.min(minGap68 * 0.26, h * 0.14, 22 * dpr), 12 * dpr, 24 * dpr);
        return { xs: xs, ys: ys, baseR: baseR68, padX: padX, span: span, centerY: centerY, halfW: halfW };
      }

      /* Build relative gap units between consecutive beats */
      var gaps = [];
      var totalUnits = 0;
      for (var i = 0; i < n - 1; i += 1) {
        var isSplit = spec.splitAfterBeat.indexOf(i) >= 0;
        var u = isSplit ? 1.48 : 1.0;
        gaps.push(u);
        totalUnits += u;
      }
      if (totalUnits <= 0) totalUnits = 1;

      /* Keep nice side breathing margin inside padX..w-padX */
      var edgeInset = n <= 3 ? span * 0.12 : (n === 4 ? span * 0.06 : span * 0.03);
      var usableSpan = Math.max(40 * dpr, span - edgeInset * 2);
      var acc = 0;
      for (var b = 0; b < n; b += 1) {
        xs[b] = padX + edgeInset + (acc / totalUnits) * usableSpan;
        ys[b] = centerY;
        if (spec.isWaltz34) {
          /* Subtle waltz lift: Beat 1 grounded (+3px), Beats 2 & 3 slightly buoyant (-2px) */
          ys[b] = centerY + (b === 0 ? 3.0 * dpr : -2.0 * dpr);
        }
        if (b < gaps.length) acc += gaps[b];
      }

      var minDist = usableSpan / Math.max(1, n - 1);
      for (var k = 0; k < n - 1; k += 1) {
        var d = xs[k + 1] - xs[k];
        if (d < minDist) minDist = d;
      }
      var maxCap = n >= 7 ? 15 * dpr : (n >= 5 ? 18.5 * dpr : 21.5 * dpr);
      var baseR = clamp(Math.min(minDist * 0.34, h * 0.14, maxCap), 9.5 * dpr, 23 * dpr);
      return { xs: xs, ys: ys, baseR: baseR, padX: padX, span: span, centerY: centerY, halfW: 0 };
    }

    function getBeatNodeNormalizedX(spec, beatIdx) {
      var n = Math.max(1, spec.bpb);
      if (spec.isCompound68) return beatIdx === 0 ? 0.24 : 0.74;
      if (n === 1) return 0.5;
      var gaps = [];
      var total = 0;
      for (var i = 0; i < n - 1; i += 1) {
        var u = spec.splitAfterBeat.indexOf(i) >= 0 ? 1.48 : 1.0;
        gaps.push(u);
        total += u;
      }
      var acc = 0;
      for (var j = 0; j < Math.min(beatIdx, gaps.length); j += 1) acc += gaps[j];
      return 0.14 + (acc / total) * 0.72;
    }

    /* Shared height-adaptive Grid geometry (in CSS px) — guarantees 100% pixel-accurate touch/click mapping! */
    function computeGridGeometry(out, cssW, cssH, theme) {
      var wSafe = Math.max(120, cssW || 300);
      var hSafe = Math.max(96, cssH || 150);
      var hNorm = clamp((hSafe - 150) / 180, 0, 1);
      var wNorm = clamp((wSafe - 320) / 360, 0, 1);

      var padLeft = Math.round(lerp(44, 58, Math.max(hNorm * 0.65, wNorm * 0.85)));
      var padRight = Math.round(lerp(10, 14, wNorm));
      var innerW = Math.max(40, wSafe - padLeft - padRight);

      var headerH = Math.round(lerp(20, 28, hNorm));
      var baseBottom = (theme === "console" && hSafe >= 165)
        ? Math.round(lerp(18, 24, hNorm))
        : Math.round(lerp(11, 18, hNorm));
      var availH = Math.max(64, hSafe - headerH - baseBottom);

      /* Tactile hardware keycap proportion cap: keeps buttons crisp on tall phones & balanced on tablets */
      var refColW = innerW / 16;
      var maxLaneH = clamp(refColW * 1.9 + 7, 35, 56);
      var maxInnerH = maxLaneH * 4;

      var innerH = Math.min(availH, maxInnerH);
      var extraV = Math.max(0, availH - innerH);
      var topOffset = Math.round(extraV * 0.44);
      var topY = headerH + topOffset;
      var botY = topY + innerH;

      out.padLeft = padLeft;
      out.padRight = padRight;
      out.headerH = headerH;
      out.topOffset = topOffset;
      out.topY = topY;
      out.botY = botY;
      out.innerW = innerW;
      out.innerH = innerH;
      out.hNorm = hNorm;
      out.wNorm = wNorm;
      return out;
    }

    function getGridGeometry(cssW, cssH, theme) {
      return computeGridGeometry({
        padLeft: 44, padRight: 10, headerH: 20, topOffset: 0,
        topY: 20, botY: 160, innerW: 260, innerH: 140, hNorm: 0, wNorm: 0
      }, cssW, cssH, theme);
    }

    function hitTestGrid(xCss, yCss, cssW, cssH, theme, steps) {
      var geom = getGridGeometry(cssW, cssH, theme);
      if (yCss < geom.topY - 6 || yCss > geom.botY + 6) return null;
      if (xCss < 0 || xCss > cssW) return null;
      var ny = clamp((yCss - geom.topY) / geom.innerH, 0, 0.9999);
      var laneIdx = clamp(Math.floor(ny * 4), 0, 3);
      if (xCss < geom.padLeft) {
        return { kind: "pad", laneIdx: laneIdx, stepIdx: -1, geom: geom };
      }
      if (xCss > geom.padLeft + geom.innerW + 4) return null;
      var nSteps = Math.max(1, steps || 16);
      var nx = clamp((xCss - geom.padLeft) / geom.innerW, 0, 0.9999);
      var stepIdx = Math.floor(nx * nSteps);
      return { kind: "cell", laneIdx: laneIdx, stepIdx: stepIdx, geom: geom };
    }

    function resizeCanvasHiDPI(canvas) {
      var rect = canvas.getBoundingClientRect();
      var cssW = rect.width || 0;
      var cssH = rect.height || 0;
      if (cssW < 8 || cssH < 8) {
        return { hidden: true, w: canvas.width || 300, h: canvas.height || 150, cssW: cssW, cssH: cssH, dpr: 1 };
      }
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var tw = Math.max(240, Math.round(cssW * dpr));
      var th = Math.max(100, Math.round(cssH * dpr));
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      return { hidden: false, w: tw, h: th, cssW: cssW, cssH: cssH, dpr: dpr };
    }

    /* ------------------------------------------------------------------------
     * Shared Micro-Drawing Helpers
     * ------------------------------------------------------------------------ */
    function drawGlowAt(ctx, x, y, radius, rgb, alpha) {
      if (alpha <= 0.004 || radius <= 1) return;
      var spr = getGlowSprite(rgb[0], rgb[1], rgb[2]);
      if (!spr) return;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(spr, x - radius, y - radius, radius * 2, radius * 2);
      ctx.restore();
    }

    function drawKitSurfaceTexture(ctx, kit, w, h, dpr, pal) {
      if (kit === "arena") {
        /* Subtle single volumetric top stage spotlight haze (6% alpha) */
        var haze = ctx.createRadialGradient(w * 0.5, -h * 0.1, 4, w * 0.5, h * 0.16, w * 0.52);
        haze.addColorStop(0, rgbaStr(pal.secondary, 0.065));
        haze.addColorStop(0.55, rgbaStr(pal.primary, 0.028));
        haze.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = haze;
        ctx.fillRect(0, 0, w, h);
        return;
      }
      var tile = getKitTextureTile(kit);
      if (!tile) return;
      if (patternCache.ctx !== ctx || patternCache.kit !== kit) {
        patternCache.ctx = ctx;
        patternCache.kit = kit;
        patternCache.pat = ctx.createPattern(tile, "repeat");
      }
      if (patternCache.pat) {
        ctx.save();
        ctx.fillStyle = patternCache.pat;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    /* Theme 3 (bluenote) subtle static concentric vinyl micro-grooves (calm, zero distracting spin) */
    function drawBluenoteVinylBackdrop(ctx, w, h, dpr) {
      if (!vinylCache.canvas || vinylCache.w !== w || vinylCache.h !== h) {
        var vc = document.createElement("canvas");
        vc.width = w;
        vc.height = h;
        var vg = vc.getContext("2d");
        if (vg) {
          var vcx = w * 0.5;
          var vcy = h * 0.52;
          var maxR = Math.sqrt(vcx * vcx + vcy * vcy);
          vg.strokeStyle = "rgba(224, 172, 72, 0.028)";
          vg.lineWidth = Math.max(0.8, 0.65 * dpr);
          for (var r = 18 * dpr; r < maxR; r += 6.5 * dpr) {
            vg.beginPath();
            vg.arc(vcx, vcy, r, 0, Math.PI * 2);
            vg.stroke();
          }
        }
        vinylCache.canvas = vc;
        vinylCache.w = w;
        vinylCache.h = h;
      }
      if (vinylCache.canvas) {
        ctx.drawImage(vinylCache.canvas, 0, 0);
      }
    }

    /* Theme 5 (terracotta) 0.55s blackbody filament warm-up / 1.1s cooldown bottom glow */
    function drawTerracottaFilament(ctx, w, h, dpr) {
      var lvl = filamentState.level;
      if (lvl <= 0.008) return;
      var spr = getFilamentSprites();
      if (!spr) return;

      /* Power-supply sag breathing (±6% kick modulation) + 8% chorus lift */
      var sag = (engine.isPlaying && !reducedMotion) ? (1 - state.kickPulse * 0.06) : 1.0;
      var chorusLift = (engine.isPlaying && engine.section === "chorus") ? 1.08 : 1.0;
      var eff = clamp(lvl * sag * chorusLift, 0, 1.08);

      /* Peak opacity strictly <= 0.26 per blueprint */
      var emberWeight = clamp(eff * 1.4, 0, 1) * 0.16;
      var warmWeight = clamp((eff - 0.22) / 0.78, 0, 1) * 0.24;
      var totalCap = 0.26;
      if (emberWeight + warmWeight > totalCap) {
        var scale = totalCap / (emberWeight + warmWeight);
        emberWeight *= scale;
        warmWeight *= scale;
      }

      var glowW = w * 0.78;
      var glowH = Math.min(h * 0.56, 78 * dpr);
      var gx = (w - glowW) * 0.5;
      var gy = h - glowH;

      ctx.save();
      if (emberWeight > 0.004 && spr.ember) {
        ctx.globalAlpha = emberWeight;
        ctx.drawImage(spr.ember, gx, gy, glowW, glowH);
      }
      if (warmWeight > 0.004 && spr.warm) {
        ctx.globalAlpha = warmWeight;
        ctx.drawImage(spr.warm, gx + glowW * 0.08, gy + glowH * 0.14, glowW * 0.84, glowH * 0.86);
      }
      /* Subtle glowing heater filament hairline right at the bottom vent */
      var barCol = eff < 0.35
        ? [136, 40, 16]
        : (eff < 0.72 ? [232, 106, 59] : [245, 164, 91]);
      ctx.globalAlpha = Math.min(0.45, eff * 0.42);
      var ventW = w * (0.28 + eff * 0.28);
      var vx = (w - ventW) * 0.5;
      var ventGrad = ctx.createLinearGradient(vx, 0, vx + ventW, 0);
      ventGrad.addColorStop(0, "rgba(" + barCol[0] + "," + barCol[1] + "," + barCol[2] + ", 0)");
      ventGrad.addColorStop(0.5, "rgba(" + barCol[0] + "," + barCol[1] + "," + barCol[2] + ", 1)");
      ventGrad.addColorStop(1, "rgba(" + barCol[0] + "," + barCol[1] + "," + barCol[2] + ", 0)");
      ctx.fillStyle = ventGrad;
      ctx.fillRect(vx, h - 2.5 * dpr, ventW, 2 * dpr);
      ctx.restore();
    }

    /* ------------------------------------------------------------------------
     * Bottom 4-6px Safe-Band 5-Theme Micro-Rituals
     * ------------------------------------------------------------------------ */
    function computeField808TargetLayout(spec, x0, spanW, dpr) {
      var n = Math.min(20, spec.steps);
      var splits = spec.splitAfterStep || [];
      var splitGap = 4.5 * dpr;
      var unitGap = 1.8 * dpr;
      var totalGaps = Math.max(0, n - 1) * unitGap + splits.length * splitGap;
      var segW = Math.max(2 * dpr, (spanW - totalGaps) / Math.max(1, n));
      var curX = x0;
      for (var i = 0; i < n; i += 1) {
        segToX[i] = curX;
        segToW[i] = segW;
        curX += segW + unitGap;
        if (splits.indexOf(i) >= 0) curX += splitGap;
      }
      for (var j = n; j < 20; j += 1) {
        segToX[j] = x0 + spanW;
        segToW[j] = 0;
      }
    }

    function getField808StepColor(spec, stepIdx) {
      if (spec.meter === "5/4") {
        /* [4 Red, 4 Orange, 4 Yellow] | [4 Red, 4 Ivory] (3+2 formation) */
        var map54 = [0, 1, 2, 0, 3];
        return TR808_COLORS[map54[Math.floor(stepIdx / 4) % 5]];
      }
      if (spec.meter === "7/8") {
        /* [4 Red] | [4 Orange] | [4 Yellow + 2 Ivory] (2+2+3 formation) */
        if (stepIdx < 4) return TR808_COLORS[0];
        if (stepIdx < 8) return TR808_COLORS[1];
        if (stepIdx < 12) return TR808_COLORS[2];
        return TR808_COLORS[3];
      }
      if (spec.meter === "6/8") {
        /* [6 Red] | [6 Yellow] */
        return stepIdx < 6 ? TR808_COLORS[0] : TR808_COLORS[2];
      }
      if (spec.meter === "3/4") {
        /* [4 Red, 4 Orange, 4 Ivory] */
        var map34 = [0, 1, 3];
        return TR808_COLORS[map34[Math.floor(stepIdx / 4) % 3]];
      }
      return TR808_COLORS[Math.floor(stepIdx / Math.max(1, spec.spb)) % 4];
    }

    function drawField808Bar(ctx, spec, x0, spanW, yTop, barH, dpr, nowMs, showBadgeCorner) {
      var n = Math.min(20, spec.steps);
      var key = spec.meter + ":" + n + ":" + Math.round(spanW);

      if (segAnim.key !== key) {
        var wasInit = segAnim.key !== "";
        var prevMeter = segAnim.key ? segAnim.key.split(":")[0] : "";
        computeField808TargetLayout(spec, x0, spanW, dpr);
        if (wasInit && prevMeter !== spec.meter && !reducedMotion) {
          for (var ci = 0; ci < 20; ci += 1) {
            segFromX[ci] = segCurX[ci];
            segFromW[ci] = segCurW[ci];
          }
          segAnim.active = true;
          segAnim.startMs = nowMs;
          if (spec.meter === "5/4" || spec.meter === "7/8") {
            segAnim.badgeText = spec.label;
            segAnim.badgeStartMs = nowMs;
          } else {
            segAnim.badgeText = "";
          }
        } else {
          for (var si = 0; si < 20; si += 1) {
            segFromX[si] = segToX[si];
            segFromW[si] = segToW[si];
            segCurX[si] = segToX[si];
            segCurW[si] = segToW[si];
          }
          segAnim.active = false;
          if (spec.meter !== "5/4" && spec.meter !== "7/8") {
            segAnim.badgeText = "";
          }
        }
        segAnim.key = key;
        segAnim.count = n;
      }

      if (segAnim.active) {
        var rawT = clamp((nowMs - segAnim.startMs) / segAnim.durMs, 0, 1);
        /* easeOutQuart: 1 - (1 - t)^4 */
        var inv = 1 - rawT;
        var eased = 1 - inv * inv * inv * inv;
        for (var ai = 0; ai < 20; ai += 1) {
          segCurX[ai] = lerp(segFromX[ai], segToX[ai], eased);
          segCurW[ai] = lerp(segFromW[ai], segToW[ai], eased);
        }
        if (rawT >= 1) segAnim.active = false;
      }

      /* Meter Highlight golden shimmer factor */
      var hlAlpha = getMeterHighlightStrength(nowMs);

      for (var k = 0; k < n; k += 1) {
        var col = getField808StepColor(spec, k);
        var isCur = engine.isPlaying && state.step === k;
        var baseA = isCur ? 1.0 : (k % spec.spb === 0 ? 0.72 : 0.44);
        var sx = segCurX[k];
        var sw = segCurW[k];
        if (sw <= 0.5) continue;
        ctx.fillStyle = rgbaStr(col, baseA);
        roundRectPath(ctx, sx, yTop, sw, barH, Math.min(1.5 * dpr, barH * 0.45));
        ctx.fill();

        if (isCur) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
          ctx.fillRect(sx, yTop, sw, Math.max(1, barH * 0.34));
        }

        /* 6/8 locator pips on steps 0 & 6 */
        if (spec.isCompound68 && (k === 0 || k === 6)) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
          ctx.fillRect(sx + sw * 0.5 - 1 * dpr, yTop - 2.4 * dpr, 2 * dpr, 1.5 * dpr);
        }

        if (hlAlpha > 0.02) {
          ctx.fillStyle = "rgba(240, 200, 108, " + (hlAlpha * 0.55).toFixed(3) + ")";
          ctx.fillRect(sx, yTop, sw, barH);
        }
      }

      /* Odd-meter formation silkscreen badge in bottom-right safe corner (1.4s fade) */
      if (showBadgeCorner && segAnim.badgeText) {
        var bAge = nowMs - segAnim.badgeStartMs;
        if (bAge < 0) {
          segAnim.badgeStartMs = nowMs;
          bAge = 0;
        }
        if (bAge < segAnim.badgeDurMs) {
          var bAlpha = bAge < 160 ? (bAge / 160) : (bAge > 980 ? (1 - (bAge - 980) / 420) : 1);
          ctx.save();
          ctx.font = "600 " + Math.round(9.5 * dpr) + "px " + FONT_MONO;
          ctx.textAlign = "right";
          ctx.textBaseline = "bottom";
          ctx.fillStyle = "rgba(240, 180, 41, " + (clamp(bAlpha, 0, 1) * 0.88).toFixed(3) + ")";
          ctx.fillText(segAnim.badgeText, x0 + spanW, yTop - 3 * dpr);
          ctx.restore();
        } else {
          segAnim.badgeText = "";
        }
      }
    }

    function getMeterHighlightStrength(nowMs) {
      if (!meterHighlight.active) return 0;
      var age = nowMs - meterHighlight.startMs;
      if (age < 0) {
        meterHighlight.startMs = nowMs;
        age = 0;
      }
      if (age >= meterHighlight.durMs) {
        meterHighlight.active = false;
        return 0;
      }
      var frac = age / meterHighlight.durMs;
      return frac < 0.2 ? (0.22 + 0.78 * (frac / 0.2)) : Math.pow(1 - (frac - 0.2) / 0.8, 1.4);
    }

    /* Theme 4 (console): 24-segment Real RMS Analog Horizontal VU Meter + PEAK lamp */
    function updateAndDrawConsoleVu(ctx, x0, spanW, h, cssH, dpr, dtSec) {
      var targetNorm = 0;
      var isPeak = false;

      if (engine.isPlaying) {
        if (typeof engine.getMeterRms === "function") {
          var m = engine.getMeterRms();
          if (m && typeof m.norm === "number" && isFinite(m.norm)) {
            targetNorm = clamp(m.norm, 0, 1);
            isPeak = Boolean(m.peak || targetNorm >= 0.86);
          }
        } else {
          /* Safe fallback ONLY before engine-hooks lands: calibrated from live hit energy */
          var synthE = clamp(state.kickPulse * 0.56 + state.snarePulse * 0.44 + state.crashPulse * 0.52 + state.hatPulse * 0.16, 0, 1);
          if (engine.section === "chorus") synthE = clamp(synthE * 1.18, 0, 1);
          targetNorm = synthE;
          isPeak = synthE >= 0.86;
        }
      }

      /* Analog VU ballistics: 35ms rise / 280ms fall */
      var tau = targetNorm > vuState.display ? 0.035 : 0.280;
      var alpha = 1 - Math.exp(-dtSec / tau);
      vuState.display += (targetNorm - vuState.display) * alpha;
      if (vuState.display < 0.002 && targetNorm === 0) vuState.display = 0;

      /* Single-dot 420ms Peak Hold */
      if (vuState.display >= vuState.peakHold) {
        vuState.peakHold = vuState.display;
        vuState.peakHoldTimer = 0.42;
      } else if (vuState.peakHoldTimer > 0) {
        vuState.peakHoldTimer -= dtSec;
      } else {
        vuState.peakHold = Math.max(vuState.display, vuState.peakHold - dtSec * 0.85);
      }

      /* Red-zone PEAK lamp (360ms graceful decay) */
      if (isPeak || vuState.display >= 0.84) {
        vuState.overloadGlow = 1.0;
      } else if (vuState.overloadGlow > 0) {
        vuState.overloadGlow = Math.max(0, vuState.overloadGlow - dtSec / 0.36);
      }

      /* Geometry: 24 crisp segments + right-side 4px circular PEAK lamp */
      var lampSpace = 12 * dpr;
      var barW = Math.max(60 * dpr, spanW - lampSpace);
      var barH = 4.6 * dpr;
      var barY = h - 7.5 * dpr;
      var segs = 24;
      var gap = 1.6 * dpr;
      var segW = Math.max(1.5 * dpr, (barW - gap * (segs - 1)) / segs);
      var litCount = Math.round(vuState.display * segs);
      var peakIdx = vuState.peakHold > 0.03 ? Math.min(segs - 1, Math.floor(vuState.peakHold * segs)) : -1;

      for (var i = 0; i < segs; i += 1) {
        var sx = x0 + i * (segW + gap);
        var segCol = i < 15 ? [63, 214, 160] : (i < 20 ? [232, 185, 94] : [255, 90, 78]);
        var isLit = i < litCount;
        var isHoldDot = i === peakIdx && peakIdx >= litCount;
        var segAlpha = isLit ? 0.92 : (isHoldDot ? 0.88 : 0.13);
        ctx.fillStyle = rgbaStr(segCol, segAlpha);
        roundRectPath(ctx, sx, barY, segW, barH, 1.2 * dpr);
        ctx.fill();
      }

      /* Right-end 4px circular PEAK lamp */
      var lampCx = x0 + barW + 7 * dpr;
      var lampCy = barY + barH * 0.5;
      var lampR = 2.1 * dpr;
      if (vuState.overloadGlow > 0.04) {
        drawGlowAt(ctx, lampCx, lampCy, 8 * dpr, [255, 90, 78], vuState.overloadGlow * 0.58);
      }
      ctx.fillStyle = vuState.overloadGlow > 0.04
        ? rgbaStr([255, 96, 84], 0.35 + vuState.overloadGlow * 0.65)
        : "rgba(255, 90, 78, 0.16)";
      ctx.beginPath();
      ctx.arc(lampCx, lampCy, lampR, 0, Math.PI * 2);
      ctx.fill();

      /* Micro dB scale ticks (-20 · -10 · -5 · 0 · +3) — power on while playing (and hidden when cssH < 165px) */
      if (cssH >= 165 && engine.isPlaying) {
        ctx.save();
        ctx.font = "500 " + Math.round(7.5 * dpr) + "px " + FONT_MONO;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = "rgba(232, 213, 163, 0.36)";
        var marks = [
          { t: 0.12, txt: "-20" },
          { t: 0.44, txt: "-10" },
          { t: 0.63, txt: "-5" },
          { t: 0.77, txt: "0" },
          { t: 0.96, txt: "+3" }
        ];
        for (var mi = 0; mi < marks.length; mi += 1) {
          var mx = x0 + marks[mi].t * barW;
          if (marks[mi].txt === "+3") ctx.fillStyle = "rgba(255, 110, 96, 0.52)";
          else if (marks[mi].txt === "0") ctx.fillStyle = "rgba(232, 213, 163, 0.56)";
          ctx.fillText(marks[mi].txt, mx, barY - 1.5 * dpr);
        }
        ctx.restore();
      }
    }

    /* Theme 1 (calfskin): bottom 4px fine brass manuscript score rule */
    function drawCalfskinBottomRule(ctx, spec, x0, spanW, h, dpr, nowMs) {
      var y = h - 5 * dpr;
      var hl = getMeterHighlightStrength(nowMs);
      ctx.save();
      ctx.strokeStyle = rgbaStr([214, 170, 98], 0.24 + hl * 0.52);
      ctx.lineWidth = (0.9 + hl * 0.5) * dpr;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + spanW, y);
      ctx.stroke();

      var ticks = spec.bpb;
      for (var i = 0; i <= ticks; i += 1) {
        var tx = x0 + (i / Math.max(1, ticks)) * spanW;
        var isOne = i === 0;
        var th = isOne ? 4.2 * dpr : 2.6 * dpr;
        ctx.strokeStyle = rgbaStr([214, 170, 98], (isOne ? 0.55 : 0.28) + hl * 0.40);
        ctx.beginPath();
        ctx.moveTo(tx, y - th * 0.5);
        ctx.lineTo(tx, y + th * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* Draw universal bottom safe-band micro-ritual for active theme */
    function drawThemeBottomBand(ctx, theme, spec, x0, spanW, w, h, cssH, dpr, nowMs, dtSec, mode) {
      var hNorm = clamp(((cssH || (h / dpr)) - 150) / 180, 0, 1);
      if (theme === "calfskin") {
        drawCalfskinBottomRule(ctx, spec, x0, spanW, h, dpr, nowMs);
      } else if (theme === "field808") {
        if (mode === "feel") {
          var barH = lerp(4.0, 4.8, hNorm) * dpr;
          drawField808Bar(ctx, spec, x0, spanW, h - barH - 2.5 * dpr, barH, dpr, nowMs, true);
        }
      } else if (theme === "console") {
        updateAndDrawConsoleVu(ctx, x0, spanW, h, cssH, dpr, dtSec);
      }
      /* bluenote draws vinyl backdrop; terracotta draws vent filament */
      var field808BadgeBusy = theme === "field808" && mode === "feel" && segAnim.badgeText !== "";
      if (meterHighlight.active && !field808BadgeBusy) {
        var hlA = getMeterHighlightStrength(nowMs);
        if (hlA > 0.02 && meterHighlight.label) {
          ctx.save();
          ctx.font = "600 " + Math.round(9.5 * dpr) + "px " + FONT_MONO;
          ctx.textAlign = "right";
          ctx.textBaseline = "bottom";
          ctx.fillStyle = "rgba(232, 192, 104, " + (hlA * 0.92).toFixed(3) + ")";
          ctx.fillText(meterHighlight.label, w - 14 * dpr, h - 9 * dpr);
          ctx.restore();
        }
      }
    }

    /* ------------------------------------------------------------------------
     * Live Sync Phase Micro-Scope (Stage 3: 4px inline precision needle)
     * ------------------------------------------------------------------------ */
    function drawLiveSyncMicroScope(ctx, cx, y, spanW, dpr, pal) {
      if (!isLiveFollowing() || !engine.isPlaying) return;
      var snap = latestSyncSnap;
      if (!snap || snap.mode === "warming" || snap.mode === "holding") return;

      var drumErrMs = (typeof snap.drumErrMs === "number")
        ? snap.drumErrMs
        : -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
      var absMs = Math.abs(drumErrMs);
      var half = Math.min(48 * dpr, spanW * 0.22);
      var norm = clamp(drumErrMs / METER_CFG.scopeMaxMs, -1, 1);
      var drumX = cx + norm * half;

      ctx.save();
      /* Slim 4px scale rail */
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - half, y);
      ctx.lineTo(cx + half, y);
      ctx.stroke();

      /* Center zero tick */
      var zeroCol = absMs <= METER_CFG.lockedBandMs
        ? [66, 222, 159]
        : (absMs <= METER_CFG.nudgingBandMs ? [240, 180, 41] : [245, 110, 92]);
      ctx.strokeStyle = rgbaStr(zeroCol, 0.72);
      ctx.lineWidth = 1.2 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx, y - 3.2 * dpr);
      ctx.lineTo(cx, y + 3.2 * dpr);
      ctx.stroke();

      /* Elastic pull filament when nudging */
      if (absMs > METER_CFG.lockedBandMs) {
        ctx.strokeStyle = rgbaStr(zeroCol, 0.52);
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(drumX, y);
        ctx.stroke();
      }

      /* Music reference cyan pip at center */
      ctx.fillStyle = "rgba(76, 217, 192, 0.92)";
      ctx.beginPath();
      ctx.arc(cx, y, 2.2 * dpr, 0, Math.PI * 2);
      ctx.fill();

      /* Drummer phase pip */
      ctx.fillStyle = absMs <= METER_CFG.lockedBandMs
        ? "rgba(66, 222, 159, 0.98)"
        : rgbaStr(absMs <= METER_CFG.nudgingBandMs ? pal.primary : [245, 110, 92], 0.95);
      ctx.beginPath();
      ctx.arc(drumX, y, 2.4 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* ------------------------------------------------------------------------
     * Letterpress Lock / Tap Rubber Stamp (Top-Right Canvas Safe Zone)
     * ------------------------------------------------------------------------ */
    function drawLockStamp(ctx, w, dpr, nowMs, pal) {
      if (!stampState.active) return;
      var age = nowMs - stampState.startMs;
      if (age < 0) {
        stampState.startMs = nowMs;
        age = 0;
      }
      if (age >= stampState.totalMs) {
        stampState.active = false;
        return;
      }

      var scale = 1.0;
      var alpha = 1.0;
      var mistAlpha = 0;

      if (reducedMotion) {
        if (age < 200) alpha = 0.15 + (age / 200) * 0.85;
        else if (age > 1950) alpha = 1 - (age - 1950) / 650;
      } else {
        if (age < 90) {
          var t1 = age / 90;
          scale = lerp(1.28, 0.96, t1 * t1);
          alpha = clamp(0.28 + (age / 45) * 0.72, 0, 1);
          mistAlpha = (1 - t1) * 0.25;
        } else if (age < 140) {
          var t2 = (age - 90) / 50;
          scale = lerp(0.96, 1.0, t2);
          alpha = 1.0;
          mistAlpha = (1 - t2) * 0.18;
        } else if (age < 1950) {
          scale = 1.0;
          alpha = 1.0;
        } else {
          var t3 = (age - 1950) / 650;
          scale = 1.0;
          alpha = Math.pow(1 - clamp(t3, 0, 1), 1.45);
        }
      }

      var boxW = 104 * dpr;
      var boxH = 31 * dpr;
      var cx = w - 14 * dpr - boxW * 0.5;
      var cy = 12 * dpr + boxH * 0.5;
      var col = pal.stamp || pal.primary;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-2.2 * Math.PI / 180);
      ctx.scale(scale, scale);

      /* Subtle 2px ink impact mist on stamp drop */
      if (mistAlpha > 0.01) {
        ctx.strokeStyle = rgbaStr(col, mistAlpha);
        ctx.lineWidth = 2.4 * dpr;
        roundRectPath(ctx, -boxW * 0.5 - 2 * dpr, -boxH * 0.5 - 2 * dpr, boxW + 4 * dpr, boxH + 4 * dpr, 4 * dpr);
        ctx.stroke();
      }

      /* Subtle dark ink plate behind stamp so it never clashes with passing arcs */
      ctx.globalAlpha = alpha;
      ctx.fillStyle = rgbaStr(pal.bg, 0.72);
      roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 3 * dpr);
      ctx.fill();

      /* Outer 1.5px letterpress frame */
      ctx.strokeStyle = rgbaStr(col, 0.92);
      ctx.lineWidth = 1.5 * dpr;
      roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 3 * dpr);
      ctx.stroke();

      /* Inner 0.65px inset double rule */
      var inset = 2.6 * dpr;
      ctx.strokeStyle = rgbaStr(col, 0.55);
      ctx.lineWidth = 0.7 * dpr;
      roundRectPath(ctx, -boxW * 0.5 + inset, -boxH * 0.5 + inset, boxW - inset * 2, boxH - inset * 2, 1.5 * dpr);
      ctx.stroke();

      /* Main title: LOCKED · 96 / TAPPED · 96 */
      var headTxt = (stampState.mode === "tapped" ? "TAPPED · " : "LOCKED · ") + stampState.bpm;
      var subTxt = "BPM · " + stampState.meter;
      ctx.fillStyle = rgbaStr(col, 0.96);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 " + Math.round(10 * dpr) + "px " + FONT_MONO;
      ctx.fillText(headTxt, 0, -4.4 * dpr);

      ctx.fillStyle = rgbaStr(pal.ink, 0.76);
      ctx.font = "600 " + Math.round(7.6 * dpr) + "px " + FONT_MONO;
      ctx.fillText(subTxt, 0, 6.8 * dpr);

      /* Authentic 8% deterministic rubber-stamp ink speckles */
      var pts = getStampGrainPoints();
      ctx.fillStyle = rgbaStr(pal.bg, 0.42);
      for (var pi = 0; pi < pts.length; pi += 1) {
        var gx = (pts[pi].u - 0.5) * (boxW - 4 * dpr);
        var gy = (pts[pi].v - 0.5) * (boxH - 4 * dpr);
        ctx.fillRect(gx, gy, pts[pi].r * dpr, pts[pi].r * dpr);
      }

      ctx.restore();
    }

    /* ------------------------------------------------------------------------
     * Listening Mode (3-Stage Optical Focus Convergence + Dual Waveform)
     * ------------------------------------------------------------------------ */
    function drawListeningStage(ctx, w, h, dpr, nowMs, dtSec, theme, pal) {
      var peakAbs = 0;
      for (var p = 0; p < liveWaveData.length; p += 1) {
        var av = liveWaveData[p] < 0 ? -liveWaveData[p] : liveWaveData[p];
        if (av > peakAbs) peakAbs = av;
      }

      /* Detect live transients to spawn gliding onset ticks */
      if (peakAbs > prevListenPeak * 1.42 && peakAbs > 0.032 && (nowMs - lastOnsetMs) > 145) {
        var ot = onsetTicks[onsetCursor];
        onsetCursor = (onsetCursor + 1) % ONSET_CAP;
        ot.active = true;
        ot.xFrac = 0.90;
        ot.age = 0;
        ot.strength = clamp(peakAbs * 2.8, 0.35, 1.0);
        lastOnsetMs = nowMs;
      }
      prevListenPeak = prevListenPeak * 0.78 + peakAbs * 0.22;

      var visGain = peakAbs > 0.0008 ? Math.min(26.0, 0.78 / Math.max(0.014, peakAbs)) : 1.0;
      var cy = h * 0.50;
      var ampH = h * 0.28;
      var padX = 18 * dpr;
      var spanW = w - padX * 2;
      var conv = clamp(lockState.pct / 100, 0, 1);

      /* Stage 2: Optical-Focus Beat Station Rings behind the live waveform */
      var detectedGroove = {
        meter: lockState.meter || "4/4",
        beatsPerBar: lockState.meter === "3/4" ? 3 : (lockState.meter === "6/8" ? 2 : (lockState.meter === "5/4" ? 5 : (lockState.meter === "7/8" ? 7 : 4))),
        steps: lockState.meter === "3/4" || lockState.meter === "6/8" ? 12 : (lockState.meter === "5/4" ? 20 : (lockState.meter === "7/8" ? 14 : 16))
      };
      var lSpec = getMeterSpec(detectedGroove);
      var lLayout = computeBeatLayout(lSpec, w, h, dpr);
      var driftAmp = reducedMotion ? 0 : (1 - conv) * 6.5 * dpr;

      ctx.save();
      for (var lb = 0; lb < lSpec.bpb; lb += 1) {
        var driftX = Math.sin(nowMs * 0.0022 + lb * 1.7) * driftAmp;
        var driftY = Math.cos(nowMs * 0.0018 + lb * 2.1) * (driftAmp * 0.45);
        var bx = lLayout.xs[lb] + driftX;
        var by = cy + driftY;
        var br = lLayout.baseR * (lb === 0 ? 1.12 : 0.96) * (1.18 - conv * 0.18);
        var dashGap = Math.max(0, (1 - conv) * 6.5 * dpr);
        if (dashGap > 0.8 * dpr) ctx.setLineDash([4.5 * dpr, dashGap]);
        else ctx.setLineDash([]);
        ctx.strokeStyle = lb === 0
          ? rgbaStr(pal.primary, 0.16 + conv * 0.44)
          : rgbaStr(pal.ink, 0.10 + conv * 0.26);
        ctx.lineWidth = (1.1 + conv * 0.7) * dpr;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.font = "600 " + Math.round(11 * dpr) + "px " + FONT_MONO;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = rgbaStr(pal.ink, 0.14 + conv * 0.34);
        ctx.fillText(String(lb + 1), bx, by);
      }
      ctx.restore();

      /* Stage 1: Distance Boundary Cues (low = dashed center, good = emerald glow, hot = top/bottom coral edges) */
      ctx.save();
      if (micState.level === "low") {
        ctx.setLineDash([5 * dpr, 5 * dpr]);
        ctx.strokeStyle = "rgba(244, 236, 224, 0.16)";
        ctx.lineWidth = 1.1 * dpr;
        ctx.beginPath();
        ctx.moveTo(padX, cy);
        ctx.lineTo(w - padX, cy);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (micState.level === "good") {
        ctx.strokeStyle = "rgba(66, 222, 159, 0.34)";
        ctx.lineWidth = 1.2 * dpr;
        ctx.beginPath();
        ctx.moveTo(padX, cy);
        ctx.lineTo(w - padX, cy);
        ctx.stroke();
      } else {
        /* Hot overload edge lines */
        ctx.strokeStyle = "rgba(255, 96, 84, 0.56)";
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.moveTo(padX, 3 * dpr);
        ctx.lineTo(w - padX, 3 * dpr);
        ctx.moveTo(padX, h - 3 * dpr);
        ctx.lineTo(w - padX, h - 3 * dpr);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255, 118, 96, 0.22)";
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        ctx.moveTo(padX, cy);
        ctx.lineTo(w - padX, cy);
        ctx.stroke();
      }
      ctx.restore();

      /* Soft central energy bloom (pre-baked sprite, zero per-frame blur) */
      var energyGlow = Math.min(0.28, Math.tanh(peakAbs * visGain * 1.15) * 0.32);
      if (energyGlow > 0.01) {
        drawGlowAt(ctx, w * 0.5, cy, w * 0.34, pal.accent, energyGlow);
      }

      /* Dual-layer acoustic monitor: Layer 1 — smooth translucent energy envelope band */
      var len = liveWaveData.length;
      if (len > 4) {
        var stepSample = Math.max(1, Math.floor(len / 72));
        ctx.beginPath();
        ctx.moveTo(padX, cy);
        for (var ei = 0; ei < len; ei += stepSample) {
          var ex = padX + (ei / (len - 1)) * spanW;
          var eMag = Math.abs(Math.tanh(liveWaveData[ei] * visGain * 1.15)) * ampH * 0.88;
          ctx.lineTo(ex, cy - eMag);
        }
        for (var ej = len - 1; ej >= 0; ej -= stepSample) {
          var ex2 = padX + (ej / (len - 1)) * spanW;
          var eMag2 = Math.abs(Math.tanh(liveWaveData[ej] * visGain * 1.15)) * ampH * 0.88;
          ctx.lineTo(ex2, cy + eMag2);
        }
        ctx.closePath();
        ctx.fillStyle = rgbaStr(pal.accent, 0.16);
        ctx.fill();

        /* Layer 2 — crisp 1.8px live transient waveform line */
        ctx.beginPath();
        for (var wi = 0; wi < len; wi += 1) {
          var wx = padX + (wi / (len - 1)) * spanW;
          var sVal = Math.tanh(liveWaveData[wi] * visGain * 1.15) * 0.94;
          var wy = cy + sVal * ampH;
          if (wi === 0) {
            ctx.moveTo(wx, wy);
          } else {
            var pwx = padX + ((wi - 1) / (len - 1)) * spanW;
            var psVal = Math.tanh(liveWaveData[wi - 1] * visGain * 1.15) * 0.94;
            var pwy = cy + psVal * ampH;
            ctx.quadraticCurveTo(pwx, pwy, (pwx + wx) * 0.5, (pwy + wy) * 0.5);
          }
        }
        ctx.strokeStyle = rgbaStr(pal.accent, 0.92);
        ctx.lineWidth = 1.85 * dpr;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      /* Gliding Onset Ticks along center axis */
      for (var ti = 0; ti < ONSET_CAP; ti += 1) {
        var tick = onsetTicks[ti];
        if (!tick.active) continue;
        tick.age += dtSec;
        tick.xFrac -= dtSec * 0.28;
        if (tick.age > 2.2 || tick.xFrac < 0.06) {
          tick.active = false;
          continue;
        }
        var tFade = Math.min(1, tick.age * 10) * (1 - tick.age / 2.2);
        var tx = padX + tick.xFrac * spanW;
        var th = (9 + tick.strength * 14) * dpr;
        ctx.strokeStyle = rgbaStr(pal.secondary, tFade * 0.78);
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.moveTo(tx, cy - th * 0.5);
        ctx.lineTo(tx, cy + th * 0.5);
        ctx.stroke();
        ctx.fillStyle = rgbaStr(pal.primary, tFade * 0.92);
        ctx.beginPath();
        ctx.arc(tx, cy, 1.8 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }

      /* Lock stamp may still animate right as listening locks */
      drawLockStamp(ctx, w, dpr, nowMs, pal);
    }

    /* ------------------------------------------------------------------------
     * FEEL MODE — Hardware OLED Beat Anchors × 4-Voice Rhythmic Hit Score
     * (Every visual motion happens STRICTLY on real drum strikes — zero clutter!)
     * ------------------------------------------------------------------------ */
    function computeFeelMeasureLayout(spec, w, h, cssW, cssH, dpr, theme) {
      var steps = Math.max(1, Math.min(MAX_STEPS, spec.steps || 16));
      var splits = spec.splitAfterStep || [];
      var safeCssH = cssH || (h / dpr);
      var safeCssW = cssW || (w / dpr);
      var hNorm = clamp((safeCssH - 150) / 180, 0, 1);
      var wNorm = clamp((safeCssW - 320) / 360, 0, 1);

      var padLeft = Math.round(lerp(42, 54, Math.max(hNorm * 0.55, wNorm * 0.75))) * dpr;
      var padRight = Math.round(lerp(13, 18, wNorm)) * dpr;
      var innerW = Math.max(60 * dpr, w - padLeft - padRight);
      var splitGap = splits.length > 0 ? lerp(5.5, 9.0, wNorm) * dpr : 0;
      var colW = (innerW - splits.length * splitGap) / steps;

      var stepXs = feelLayoutBuf.stepXs;
      var curX = padLeft;
      for (var s = 0; s < steps; s += 1) {
        stepXs[s] = curX + colW * 0.5;
        curX += colW;
        if (splits.indexOf(s) >= 0) curX += splitGap;
      }

      var beatXs = feelLayoutBuf.beatXs;
      var bpb = Math.max(1, Math.min(8, spec.bpb || 4));
      for (var b = 0; b < bpb; b += 1) {
        var bStep = Math.min(steps - 1, b * spec.spb);
        beatXs[b] = stepXs[bStep];
      }

      var minBeatDist = spec.spb * colW;
      var maxBeatR = lerp(14.0, 21.0, hNorm) * dpr;
      var baseR = clamp(Math.min(minBeatDist * 0.30, maxBeatR), 9.5 * dpr, 21.5 * dpr);

      /* Consistent bottom reserve across idle & play prevents vertical jump on transport toggle
       * and guarantees generous breathing air between idle prompt and bottom 5-theme hardware band */
      var promptY = h - lerp(18.0, 25.0, hNorm) * dpr;
      var bottomSafe = lerp(31.0, 44.0, hNorm) * dpr;
      var topPad = lerp(9.0, 20.0, hNorm) * dpr;
      var beatToScoreGap = lerp(10.0, 22.0, hNorm) * dpr;
      var availForBlock = Math.max(88 * dpr, h - topPad - bottomSafe);
      var maxScoreH = lerp(84.0, 180.0, hNorm) * dpr;
      var rawScoreH = Math.max(56 * dpr, availForBlock - baseR * 2.16 - beatToScoreGap);
      var scoreH = Math.min(rawScoreH, maxScoreH);
      var extraV = Math.max(0, rawScoreH - scoreH);

      var beatY = topPad + baseR * 1.08 + extraV * 0.44;
      var scoreTop = beatY + baseR * 1.08 + beatToScoreGap;
      var scoreBot = scoreTop + scoreH;

      feelLayoutBuf.padLeft = padLeft;
      feelLayoutBuf.padRight = padRight;
      feelLayoutBuf.innerW = innerW;
      feelLayoutBuf.colW = colW;
      feelLayoutBuf.splitGap = splitGap;
      feelLayoutBuf.baseR = baseR;
      feelLayoutBuf.beatY = beatY;
      feelLayoutBuf.scoreTop = scoreTop;
      feelLayoutBuf.scoreBot = scoreBot;
      feelLayoutBuf.scoreH = scoreH;
      feelLayoutBuf.laneH = scoreH / 4;
      feelLayoutBuf.promptY = promptY;
      feelLayoutBuf.hNorm = hNorm;
      feelLayoutBuf.wNorm = wNorm;
      return feelLayoutBuf;
    }

    function getFeelPlayheadGrad(ctx, pal, phTop, phBot) {
      var key = pal.primary[0] + "," + pal.primary[1] + "," + pal.primary[2] + ":" + Math.round(phTop) + ":" + Math.round(phBot);
      if (playheadGradCache.ctx === ctx && playheadGradCache.key === key && playheadGradCache.grad) {
        return playheadGradCache.grad;
      }
      var grad = ctx.createLinearGradient(0, phTop, 0, phBot);
      grad.addColorStop(0, rgbaStr(pal.primary, 0.06));
      grad.addColorStop(0.14, rgbaStr(pal.primary, 0.82));
      grad.addColorStop(0.86, rgbaStr(pal.primary, 0.82));
      grad.addColorStop(1, rgbaStr(pal.primary, 0.06));
      playheadGradCache.ctx = ctx;
      playheadGradCache.key = key;
      playheadGradCache.grad = grad;
      return grad;
    }

    function drawFeelBeatNode(ctx, kit, theme, pal, cx, cy, baseR, beatIdx, isOne, isLeader, isCurBeat, strikeAmt, ringP, dpr) {
      var pop = reducedMotion ? 1.0 : (1 + strikeAmt * 0.09);
      var r = baseR * (isOne ? 1.08 : 0.96) * pop;
      var col = isOne ? pal.primary : pal.secondary;

      /* Crisp localized strike ring strictly around THIS beat station on actual drum hit */
      if (ringP > 0 && ringP < 1 && !reducedMotion) {
        var e = 1 - Math.pow(1 - ringP, 2.3);
        var ringAlpha = (1 - ringP) * (0.30 + strikeAmt * 0.56);
        var expand = (kit === "tape" ? 4.5 : 8.5) * dpr * e;
        ctx.strokeStyle = rgbaStr(col, ringAlpha);
        ctx.lineWidth = (1.35 * (1 - ringP * 0.45)) * dpr;
        if (kit === "808") {
          var rk = (r + expand) * 1.84;
          roundRectPath(ctx, cx - rk * 0.5, cy - rk * 0.5, rk, rk, Math.min(8 * dpr, rk * 0.24));
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, r + expand, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      /* Tight localized glow strictly when this beat is actually struck */
      if (strikeAmt > 0.04) {
        drawGlowAt(ctx, cx, cy, r * 1.9, col, strikeAmt * 0.36);
      }

      /* Odd-meter group leader subtle top calibration tick (beat 4 in 5/4; beats 3 & 5 in 7/8; beat 2 in 6/8) */
      if (isLeader && !isOne) {
        ctx.strokeStyle = rgbaStr(pal.brass, isCurBeat ? 0.92 : 0.56);
        ctx.lineWidth = 1.45 * dpr;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r - 5 * dpr);
        ctx.lineTo(cx, cy - r - 2 * dpr);
        ctx.stroke();
      }

      var fillA = strikeAmt > 0.05
        ? (0.22 + strikeAmt * 0.72)
        : (isCurBeat ? (isOne ? 0.28 : 0.16) : (isOne ? 0.16 : 0.085));
      var strokeA = strikeAmt > 0.05
        ? (0.68 + strikeAmt * 0.32)
        : (isCurBeat ? 0.82 : (isOne ? 0.78 : (isLeader ? 0.56 : 0.38)));

      if (kit === "808") {
        var kSize = r * 1.82;
        var kx = cx - kSize * 0.5;
        var ky = cy - kSize * 0.5;
        var kr = Math.min(7 * dpr, kSize * 0.24);
        var kCol = theme === "field808" ? TR808_COLORS[beatIdx % 4] : col;

        /* Recessed dark hardware backing plate */
        ctx.fillStyle = rgbaStr(pal.bg, 0.82);
        roundRectPath(ctx, kx, ky, kSize, kSize, kr);
        ctx.fill();

        ctx.fillStyle = rgbaStr(kCol, fillA);
        roundRectPath(ctx, kx, ky, kSize, kSize, kr);
        ctx.fill();
        ctx.strokeStyle = rgbaStr(kCol, strokeA);
        ctx.lineWidth = (isOne ? 1.55 : 1.15) * dpr;
        ctx.stroke();

        /* Fine hardware inner bezel hairline */
        var kInset = 2.6 * dpr;
        if (kSize - kInset * 2 > 8 * dpr) {
          ctx.strokeStyle = rgbaStr(kCol, isOne ? (isCurBeat ? 0.50 : 0.30) : (isCurBeat ? 0.30 : 0.15));
          ctx.lineWidth = 0.65 * dpr;
          roundRectPath(ctx, kx + kInset, ky + kInset, kSize - kInset * 2, kSize - kInset * 2, Math.max(1.5 * dpr, kr - kInset * 0.6));
          ctx.stroke();
        }
      } else {
        /* Recessed dark hardware disc backing */
        ctx.fillStyle = rgbaStr(pal.bg, 0.82);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = rgbaStr(col, fillA);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        var outerRingCol = isOne
          ? pal.brass
          : (strikeAmt > 0.05 ? pal.secondary : (isLeader ? pal.brass : pal.ink));
        ctx.strokeStyle = rgbaStr(outerRingCol, strokeA);
        ctx.lineWidth = (isOne ? 1.55 : 1.15) * dpr;
        ctx.stroke();

        /* Fine machined inner hardware hairline ring */
        var innerR = r - 2.6 * dpr;
        if (innerR > 4.5 * dpr) {
          ctx.strokeStyle = isOne
            ? rgbaStr(pal.brass, isCurBeat ? 0.52 : 0.30)
            : rgbaStr(isLeader ? pal.brass : pal.ink, isCurBeat ? 0.30 : 0.14);
          ctx.lineWidth = 0.65 * dpr;
          ctx.beginPath();
          ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      /* Crisp High-Contrast Beat Numeral */
      var numSize = Math.round(clamp(baseR * 0.74, 10 * dpr, 15.5 * dpr));
      ctx.font = "700 " + numSize + "px " + (kit === "808" ? FONT_MONO : FONT_SANS);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var darkInk = strikeAmt > 0.42;
      ctx.fillStyle = darkInk
        ? rgbaStr(pal.bg, 0.98)
        : rgbaStr(pal.ink, isCurBeat ? 1.0 : (isOne ? 0.96 : (isLeader ? 0.86 : 0.78)));
      ctx.fillText(String(beatIdx + 1), cx, cy + 0.5 * dpr);
    }

    function stepPools(dtSec) {
      var scaleDt = clamp(dtSec * 60, 0.2, 2.5);
      for (var ri = 0; ri < RIPPLE_CAP; ri += 1) {
        var rp = ripplePool[ri];
        if (!rp.active) continue;
        rp.r += rp.speed * scaleDt;
        rp.alpha *= Math.pow(rp.damp, scaleDt);
        if (rp.alpha < 0.018 || rp.r > rp.maxR) {
          rp.active = false;
        }
      }
      if (auditionState.active) {
        auditionState.age += dtSec;
        if (auditionState.age >= auditionState.dur || engine.isPlaying) {
          auditionState.active = false;
        }
      }
    }

    function drawRipples(ctx, w, h, dpr, padLeft, topY, innerW, innerH) {
      for (var i = 0; i < RIPPLE_CAP; i += 1) {
        var rp = ripplePool[i];
        if (!rp.active) continue;
        var rx = padLeft + rp.nx * innerW;
        var ry = topY + rp.ny * innerH;
        var rad = Math.max(0.5, rp.r * Math.min(w, h * 2.0));
        if (rp.kind === "soft") {
          drawGlowAt(ctx, rx, ry, rad * 1.25, rp.rgb, rp.alpha * 0.36);
        } else {
          ctx.strokeStyle = rgbaStr(rp.rgb, rp.alpha);
          ctx.lineWidth = rp.lineW * dpr;
          ctx.beginPath();
          ctx.arc(rx, ry, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    function drawFeelStage(ctx, w, h, cssW, cssH, dpr, nowMs, dtSec, theme, pal, kit, g, spec) {
      /* Calm static kit surface texture + static bluenote vinyl grooves + warm terracotta heater */
      drawKitSurfaceTexture(ctx, kit, w, h, dpr, pal);
      if (theme === "bluenote") drawBluenoteVinylBackdrop(ctx, w, h, dpr);
      if (theme === "terracotta") drawTerracottaFilament(ctx, w, h, dpr);

      var layout = computeFeelMeasureLayout(spec, w, h, cssW, cssH, dpr, theme);
      var steps = Math.max(1, Math.min(MAX_STEPS, spec.steps || 16));
      var curBeatIdx = (engine.isPlaying && state.step >= 0)
        ? (Math.floor(state.step / spec.spb) % spec.bpb)
        : -1;
      var activeKit = (auditionState.active && !engine.isPlaying && auditionState.kit) ? auditionState.kit : kit;

      /* Precision OLED Beat Compartments + Structural Vertical Beat Gridlines */
      var hlAlpha = getMeterHighlightStrength(nowMs);
      ctx.save();

      /* Subtle alternating beat-bank luminance bands so measure grouping reads immediately at rest */
      for (var bg = 0; bg < spec.bpb; bg += 1) {
        var sStart = bg * spec.spb;
        var sEnd = Math.min(steps - 1, sStart + spec.spb - 1);
        if (sStart >= steps) break;
        var bxL = layout.stepXs[sStart] - layout.colW * 0.5;
        var bxR = layout.stepXs[sEnd] + layout.colW * 0.5;
        ctx.fillStyle = (bg % 2 === 0) ? "rgba(255, 255, 255, 0.022)" : "rgba(0, 0, 0, 0.075)";
        ctx.fillRect(bxL, layout.scoreTop - 1 * dpr, Math.max(0, bxR - bxL), layout.scoreH + 2 * dpr);
      }

      /* Top & bottom OLED instrument score framing hairlines */
      ctx.strokeStyle = rgbaStr(pal.ink, 0.08);
      ctx.lineWidth = 0.85 * dpr;
      ctx.beginPath();
      ctx.moveTo(layout.padLeft, layout.scoreTop - 1 * dpr);
      ctx.lineTo(w - layout.padRight, layout.scoreTop - 1 * dpr);
      ctx.moveTo(layout.padLeft, layout.scoreBot + 1 * dpr);
      ctx.lineTo(w - layout.padRight, layout.scoreBot + 1 * dpr);
      ctx.stroke();

      /* Ultra-subtle sub-beat vertical hairlines (eighth-note "&" in 4/4, 3/4, 5/4; triplet pulses in 6/8) */
      if (spec.spb === 4 || spec.spb === 6) {
        ctx.strokeStyle = rgbaStr(pal.ink, spec.spb === 6 ? 0.068 : 0.052);
        ctx.lineWidth = 0.75 * dpr;
        ctx.beginPath();
        for (var subS = 0; subS < steps; subS += 1) {
          var isSubTick = (spec.spb === 4 && (subS % 4) === 2) ||
            (spec.spb === 6 && (subS % 2) === 0 && (subS % 6) !== 0);
          if (!isSubTick) continue;
          var subX = layout.stepXs[subS];
          ctx.moveTo(subX, layout.scoreTop);
          ctx.lineTo(subX, layout.scoreBot);
        }
        ctx.stroke();
      }

      /* Major Beat Structural Vertical Scale Lines (1/2/3/4, 3/4, 6/8, 5/4 3+2, 7/8 2+2+3) */
      for (var vb = 0; vb < spec.bpb; vb += 1) {
        var vbx = layout.beatXs[vb];
        var isVbOne = vb === 0;
        var isVbLeader = spec.leaders.indexOf(vb) >= 0;
        var isVbCur = curBeatIdx === vb;
        var beatStemTop = layout.beatY + layout.baseR * (isVbOne ? 1.08 : 0.96) + 3.5 * dpr;

        if (isVbOne) {
          ctx.strokeStyle = rgbaStr(pal.primary, isVbCur ? 0.42 : 0.25);
          ctx.lineWidth = 1.15 * dpr;
        } else if (isVbLeader) {
          ctx.strokeStyle = rgbaStr(pal.brass, isVbCur ? 0.38 : 0.24);
          ctx.lineWidth = 1.1 * dpr;
        } else {
          ctx.strokeStyle = rgbaStr(pal.ink, isVbCur ? 0.28 : 0.145);
          ctx.lineWidth = 0.95 * dpr;
        }
        ctx.beginPath();
        ctx.moveTo(vbx, beatStemTop);
        ctx.lineTo(vbx, layout.scoreBot + 3 * dpr);
        ctx.stroke();

        /* Engraved OLED calibration tick notches at score top & bottom */
        var tickCol = isVbOne ? pal.primary : (isVbLeader ? pal.brass : pal.ink);
        ctx.strokeStyle = rgbaStr(tickCol, isVbCur ? 0.72 : (isVbOne || isVbLeader ? 0.48 : 0.28));
        ctx.lineWidth = 1.25 * dpr;
        ctx.beginPath();
        ctx.moveTo(vbx, layout.scoreTop - 3.5 * dpr);
        ctx.lineTo(vbx, layout.scoreTop + 1.5 * dpr);
        ctx.moveTo(vbx, layout.scoreBot - 1.5 * dpr);
        ctx.lineTo(vbx, layout.scoreBot + 3.5 * dpr);
        ctx.stroke();
      }

      /* Odd-meter structural group divider (5/4 3+2, 7/8 2+2+3, 6/8 3+3) */
      if (spec.splitAfterStep && spec.splitAfterStep.length > 0) {
        ctx.setLineDash([3 * dpr, 2.5 * dpr]);
        for (var spI = 0; spI < spec.splitAfterStep.length; spI += 1) {
          var splitIdx = spec.splitAfterStep[spI];
          if (splitIdx >= 0 && splitIdx + 1 < steps) {
            var midX = (layout.stepXs[splitIdx] + layout.stepXs[splitIdx + 1]) * 0.5;
            ctx.strokeStyle = rgbaStr(pal.brass, 0.34 + hlAlpha * 0.50);
            ctx.lineWidth = 1.25 * dpr;
            ctx.beginPath();
            ctx.moveTo(midX, layout.scoreTop - 3 * dpr);
            ctx.lineTo(midX, layout.scoreBot + 3 * dpr);
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
      }
      ctx.restore();

      /* Beat Anchor Stations (aligned cleanly above their exact beat columns) */
      for (var fb = 0; fb < spec.bpb; fb += 1) {
        var isOne = fb === 0;
        var isLeader = spec.leaders.indexOf(fb) >= 0;
        var isCur = curBeatIdx === fb;
        drawFeelBeatNode(
          ctx, activeKit, theme, pal,
          layout.beatXs[fb], layout.beatY, layout.baseR,
          fb, isOne, isLeader, isCur, beatStrike[fb], beatRingAge[fb], dpr
        );
      }

      /* 4-Row Minimal Drum-Hit Dot Score (踏鈸 / 鼓框 / 小鼓 / 大鼓) — Animations fire STRICTLY ON struck dots! */
      var secKey = state.fillActive ? "fill" : (engine.section === "chorus" ? "chorus" : "verse");
      var bank = g ? g[secKey] : null;
      var isZh = getLang() !== "en";
      var laneDefs = fillLaneDefs(pal, isZh);
      var laneH = layout.laneH;

      /* Crisp Step-Locked Vertical Playhead Scan Beam (ONLY visible while playing, 100% hidden at rest) */
      if (engine.isPlaying && state.step >= 0 && state.step < steps) {
        var phX = layout.stepXs[state.step];
        var phTop = layout.scoreTop - 5 * dpr;
        var phBot = layout.scoreBot + 5 * dpr;
        var stepHitMax = 0;
        for (var sh = 0; sh < LANE_COUNT; sh += 1) {
          var shVal = cellStrike[sh * MAX_STEPS + state.step];
          if (shVal > stepHitMax) stepHitMax = shVal;
        }

        /* Soft narrow vertical light column aligned cleanly on current step */
        var colGlowW = Math.min(layout.colW * 0.88, 20 * dpr);
        var colGlowAlpha = reducedMotion ? 0.055 : (0.065 + stepHitMax * 0.065);
        var colGrad = ctx.createLinearGradient(phX - colGlowW * 0.5, 0, phX + colGlowW * 0.5, 0);
        colGrad.addColorStop(0, rgbaStr(pal.primary, 0));
        colGrad.addColorStop(0.5, rgbaStr(pal.primary, colGlowAlpha));
        colGrad.addColorStop(1, rgbaStr(pal.primary, 0));
        ctx.fillStyle = colGrad;
        ctx.fillRect(phX - colGlowW * 0.5, layout.scoreTop - 2 * dpr, colGlowW, layout.scoreH + 4 * dpr);

        /* Crisp 1.25 * dpr gradient laser scan line locked to current step */
        ctx.strokeStyle = getFeelPlayheadGrad(ctx, pal, phTop, phBot);
        ctx.lineWidth = 1.25 * dpr;
        ctx.beginPath();
        ctx.moveTo(phX, phTop);
        ctx.lineTo(phX, phBot);
        ctx.stroke();

        /* Precision top cursor pip */
        ctx.fillStyle = rgbaStr(pal.primary, 0.92);
        ctx.beginPath();
        ctx.moveTo(phX - 2.3 * dpr, layout.scoreTop - 6.2 * dpr);
        ctx.lineTo(phX + 2.3 * dpr, layout.scoreTop - 6.2 * dpr);
        ctx.lineTo(phX, layout.scoreTop - 2.6 * dpr);
        ctx.closePath();
        ctx.fill();
      }

      /* Height- and column-adaptive velocity dot radii (poised across 152px SE through 360px iPad!) */
      var laneScale = clamp((laneH / dpr - 17.5) / 26.5, 0, 1);
      var maxCellR = Math.min(laneH * 0.27, layout.colW * 0.34);
      var ghostBaseR = Math.min(maxCellR * 0.74, lerp(2.75, 4.2, laneScale) * dpr);
      var medBaseR = Math.min(maxCellR * 0.85, lerp(3.45, 5.2, laneScale) * dpr);
      var accBaseR = Math.min(maxCellR, lerp(4.35, 6.6, laneScale) * dpr);
      var hitPopMax = lerp(1.35, 2.0, laneScale) * dpr;
      var lblPx = Math.round(lerp(9.6, 11.4, layout.hNorm) * dpr);
      var lblCenterX = (9.5 * dpr + (layout.padLeft - 4.0 * dpr)) * 0.5;
      var pillH = clamp(laneH * 0.36, 6.0 * dpr, 11.5 * dpr);
      var pillW = 2.1 * dpr;

      for (var li = 0; li < 4; li += 1) {
        var ld = laneDefs[li];
        var ly = layout.scoreTop + (li + 0.5) * laneH;
        var userMuted = Boolean(engine.voiceMutes && engine.voiceMutes[ld.key]);
        var mutedLane = Boolean((engine.topperMode && ld.dimInPercOnly) || userMuted || (engine.breakMuted && engine.isPlaying));
        var voiceHit = mutedLane ? 0 : Math.max(padStrike[li], padPress[li]);

        /* Crisp horizontal track guide wire */
        ctx.strokeStyle = rgbaStr(pal.ink, mutedLane ? 0.035 : (0.085 + voiceHit * 0.08));
        ctx.lineWidth = 0.85 * dpr;
        ctx.beginPath();
        ctx.moveTo(layout.padLeft, ly);
        ctx.lineTo(w - layout.padRight, ly);
        ctx.stroke();

        /* Left voice color indicator bar (hardware OLED lane legend) */
        ctx.fillStyle = mutedLane
          ? rgbaStr(pal.ink, 0.16)
          : rgbaStr(ld.color, voiceHit > 0.06 ? clamp(0.75 + voiceHit * 0.25, 0, 1) : 0.64);
        roundRectPath(ctx, 5.0 * dpr, ly - pillH * 0.5, pillW, pillH, pillW * 0.5);
        ctx.fill();

        /* High-clarity left voice label (idle ~0.76 alpha, full 1.0 brightness on strike) */
        ctx.font = (isZh ? "600 " : "700 ") + lblPx + "px " + (isZh ? FONT_SANS : FONT_MONO);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = mutedLane
          ? rgbaStr(pal.ink, 0.24)
          : (voiceHit > 0.06
            ? rgbaStr(ld.color, clamp(0.80 + voiceHit * 0.20, 0, 1))
            : rgbaStr(pal.ink, 0.76));
        ctx.fillText(ld.label, lblCenterX, ly + 0.3 * dpr);

        /* Draw every actual drum hit dot along this voice lane */
        for (var si = 0; si < steps; si += 1) {
          var vel = 0;
          if (g && bank) {
            if (ld.key === "rim") {
              var bRim = engine.getEffectiveStepVel(g, secKey, "rim", si);
              var bTom = (bank.tom && bank.tom[si]) || 0;
              vel = Math.max(bRim, bTom);
              if (engine.topperMode) {
                var snV = engine.getEffectiveStepVel(g, secKey, "snare", si);
                if (snV > 0) vel = Math.max(vel, snV * 0.62);
              }
            } else {
              vel = engine.getEffectiveStepVel(g, secKey, ld.key, si);
            }
          }
          var sx = layout.stepXs[si];
          var hitIdx = li * MAX_STEPS + si;
          var hit = mutedLane ? 0 : cellStrike[hitIdx];
          var ringP = mutedLane ? 0 : cellRingAge[hitIdx];

          if (vel <= 0.01 && hit <= 0.01) continue;

          var dotCol = (theme === "field808" && vel >= 0.85) ? getField808StepColor(spec, si) : ld.color;
          var isGhost = vel > 0.01 && vel <= 0.44;
          var isAccent = vel >= 0.85;
          var baseDotR = isAccent ? accBaseR : (isGhost ? ghostBaseR : medBaseR);
          var dotR = baseDotR + (reducedMotion ? 0 : hit * hitPopMax);
          var muteA = mutedLane ? 0.22 : 1.0;

          /* Pre-baked subtle halo on Accent + tight localized strike glow on hit */
          if (!mutedLane && (hit > 0.02 || isAccent)) {
            var glowRad = (isAccent ? (dotR * 2.35) : (dotR * 2.15)) + hit * lerp(7.5, 11.5, laneScale) * dpr;
            var glowA = (isAccent ? 0.14 : 0) + hit * 0.46;
            drawGlowAt(ctx, sx, ly, glowRad, dotCol, clamp(glowA, 0, 0.60));
          }

          /* Crisp localized concentric strike ring strictly around THIS struck drum dot */
          if (ringP > 0 && ringP < 1 && !reducedMotion) {
            var re = 1 - Math.pow(1 - ringP, 2.4);
            var ringScale = lerp(1.0, 1.38, laneScale);
            var maxExpand = (activeKit === "tape" ? 6.0
              : (activeKit === "zen" ? 13.0 : (isAccent ? 11.5 : 8.5))) * ringScale * dpr;
            var rr = dotR + maxExpand * re;
            var rAlpha = (1 - ringP) * (0.36 + hit * 0.56);
            ctx.strokeStyle = rgbaStr(dotCol, rAlpha);
            ctx.lineWidth = (isAccent ? 1.45 : 1.15) * (1 - ringP * 0.4) * dpr;
            if (activeKit === "808") {
              var sq = rr * 1.9;
              roundRectPath(ctx, sx - sq * 0.5, ly - sq * 0.5, sq, sq, 2.4 * dpr);
              ctx.stroke();
            } else {
              ctx.beginPath();
              ctx.arc(sx, ly, rr, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          /* Beat-1 Crash localized bronze overtone ring strictly on top-left cymbal hit dot */
          if (li === 0 && si === 0 && crashDotRing > 0 && crashDotRing < 1 && !reducedMotion) {
            var ce = 1 - Math.pow(1 - crashDotRing, 2.2);
            ctx.strokeStyle = rgbaStr(pal.brass, (1 - crashDotRing) * 0.74);
            ctx.lineWidth = 1.25 * dpr;
            ctx.beginPath();
            ctx.arc(sx, ly, dotR + ce * lerp(13, 19, laneScale) * dpr, 0, Math.PI * 2);
            ctx.stroke();
          }

          /* 3-Tier Velocity Rendering: Ghost (hollow ring) | Medium (saturated solid) | Accent (larger + bright core) */
          if (isGhost) {
            var gStrokeW = (lerp(1.25, 1.6, laneScale) + hit * 0.4) * dpr;
            if (activeKit === "808") {
              var gSz = dotR * 1.82;
              var gRad = Math.min(2.4 * dpr, gSz * 0.28);
              ctx.fillStyle = rgbaStr(pal.bg, 0.88);
              roundRectPath(ctx, sx - gSz * 0.5, ly - gSz * 0.5, gSz, gSz, gRad);
              ctx.fill();
              if (hit > 0.02) {
                ctx.fillStyle = rgbaStr(dotCol, hit * 0.40 * muteA);
                roundRectPath(ctx, sx - gSz * 0.5, ly - gSz * 0.5, gSz, gSz, gRad);
                ctx.fill();
              }
              ctx.strokeStyle = rgbaStr(dotCol, (0.76 + hit * 0.24) * muteA);
              ctx.lineWidth = gStrokeW;
              roundRectPath(ctx, sx - gSz * 0.5, ly - gSz * 0.5, gSz, gSz, gRad);
              ctx.stroke();
            } else {
              /* Mask out horizontal hairline inside hollow ghost ring for razor-crisp OLED legibility */
              ctx.fillStyle = rgbaStr(pal.bg, 0.88);
              ctx.beginPath();
              ctx.arc(sx, ly, dotR, 0, Math.PI * 2);
              ctx.fill();
              if (hit > 0.02) {
                ctx.fillStyle = rgbaStr(dotCol, hit * 0.42 * muteA);
                ctx.beginPath();
                ctx.arc(sx, ly, dotR, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.strokeStyle = rgbaStr(dotCol, (0.76 + hit * 0.24) * muteA);
              ctx.lineWidth = gStrokeW;
              ctx.beginPath();
              ctx.arc(sx, ly, dotR, 0, Math.PI * 2);
              ctx.stroke();
            }
          } else if (activeKit === "808") {
            var dSz = dotR * 1.86;
            var dRad = Math.min(2.6 * dpr, dSz * 0.28);
            var fillAlpha808 = clamp((isAccent ? 0.94 : 0.80) + hit * 0.20, 0, 1) * muteA;
            ctx.fillStyle = rgbaStr(dotCol, fillAlpha808);
            roundRectPath(ctx, sx - dSz * 0.5, ly - dSz * 0.5, dSz, dSz, dRad);
            ctx.fill();
            if (isAccent) {
              var cSz = dSz * (0.42 + hit * 0.14);
              ctx.fillStyle = "rgba(255, 255, 255, " + ((0.76 + hit * 0.24) * muteA).toFixed(3) + ")";
              roundRectPath(ctx, sx - cSz * 0.5, ly - cSz * 0.5, cSz, cSz, Math.max(1 * dpr, cSz * 0.25));
              ctx.fill();
            } else if (hit > 0.14) {
              ctx.fillStyle = "rgba(255, 255, 255, " + (hit * 0.50 * muteA).toFixed(3) + ")";
              roundRectPath(ctx, sx - dSz * 0.5, ly - dSz * 0.5, dSz, dSz, dRad);
              ctx.fill();
            }
          } else {
            var fillAlpha = clamp((isAccent ? 0.94 : 0.80) + hit * 0.20, 0, 1) * muteA;
            ctx.fillStyle = rgbaStr(dotCol, fillAlpha);
            ctx.beginPath();
            ctx.arc(sx, ly, dotR, 0, Math.PI * 2);
            ctx.fill();
            if (isAccent) {
              /* Luminous micro-center core makes Accent unmistakably distinct from Medium even at rest */
              var coreR = dotR * (0.36 + hit * 0.16);
              ctx.fillStyle = "rgba(255, 255, 255, " + ((0.78 + hit * 0.22) * muteA).toFixed(3) + ")";
              ctx.beginPath();
              ctx.arc(sx, ly, coreR, 0, Math.PI * 2);
              ctx.fill();
            } else if (hit > 0.14) {
              ctx.fillStyle = "rgba(255, 255, 255, " + (hit * 0.54 * muteA).toFixed(3) + ")";
              ctx.beginPath();
              ctx.arc(sx, ly, dotR * 0.54, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      /* Direct user Tap-Tempo touch ripples ONLY (never playback clutter!) */
      drawRipples(ctx, w, h, dpr, 0, 0, w, h);

      /* Live Sync 4px inline Phase Micro-Scope (centered cleanly between beat stations & score) */
      if (isLiveFollowing() && engine.isPlaying) {
        var beatBotY = layout.beatY + layout.baseR * 1.08;
        var scopeY = beatBotY + (layout.scoreTop - beatBotY) * 0.5;
        drawLiveSyncMicroScope(ctx, layout.padLeft + layout.innerW * 0.5, scopeY, layout.innerW, dpr, pal);
      }

      /* Idle Tap Tempo invitation OR active 4-tap progress pips (● ● ○ ○) with airy margin above bottom band */
      var tapAge = Math.max(0, nowMs - localTapLastMs);
      var tapActive = !engine.isPlaying && localTapTimes.length > 0 && tapAge < 2200;
      var promptY = layout.promptY;
      if (tapActive) {
        var count = Math.min(4, localTapTimes.length);
        var pipGap = lerp(11, 13.5, layout.hNorm) * dpr;
        var pipR = lerp(3.0, 3.6, layout.hNorm) * dpr;
        var pStartX = w * 0.5 - 1.5 * pipGap;
        for (var tp = 0; tp < 4; tp += 1) {
          var lit = tp < count;
          ctx.beginPath();
          ctx.arc(pStartX + tp * pipGap, promptY, pipR, 0, Math.PI * 2);
          if (lit) {
            ctx.fillStyle = rgbaStr(pal.primary, 0.95);
            ctx.fill();
          } else {
            ctx.strokeStyle = rgbaStr(pal.ink, 0.58);
            ctx.lineWidth = 1.2 * dpr;
            ctx.stroke();
          }
        }
      } else if (!engine.isPlaying) {
        /* WCAG AA (>= 8:1 contrast across all 5 dark recessed themes) */
        var hintPx = Math.round(lerp(9.8, 11.2, layout.hNorm) * dpr);
        ctx.font = "600 " + hintPx + "px " + FONT_SANS;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = rgbaStr(pal.ink, 0.72);
        var feelHint = getLang() === "en" ? "Tap 4 beats here for Tap Tempo" : "輕點舞台 4 下敲拍測速";
        ctx.fillText(feelHint, w * 0.5, promptY);
      }

      /* 5-Theme Bottom 4-6px Safe-Band Micro-Ritual */
      drawThemeBottomBand(ctx, theme, spec, layout.padLeft, layout.innerW, w, h, cssH, dpr, nowMs, dtSec, "feel");

      /* Top-Right Safe Zone Letterpress Lock Stamp */
      drawLockStamp(ctx, w, dpr, nowMs, pal);
    }

    /* ------------------------------------------------------------------------
     * GRID MODE — Strictly Colorblind-Friendly Hardware Drum Machine Keycaps
     * ------------------------------------------------------------------------ */
    function drawLaneIcon(c, key, cx, cy, scale, strokeCol, fillCol) {
      c.save();
      c.strokeStyle = strokeCol;
      c.fillStyle = fillCol || strokeCol;
      c.lineWidth = 1.35 * scale;
      c.lineCap = "round";
      c.lineJoin = "round";
      if (key === "hat") {
        c.beginPath();
        c.moveTo(cx - 7 * scale, cy + 0.5 * scale);
        c.quadraticCurveTo(cx, cy - 3.2 * scale, cx + 7 * scale, cy + 0.5 * scale);
        c.stroke();
        c.beginPath();
        c.moveTo(cx - 4.8 * scale, cy + 1.8 * scale);
        c.lineTo(cx + 4.8 * scale, cy + 1.8 * scale);
        c.moveTo(cx, cy - 4.2 * scale);
        c.lineTo(cx, cy + 4.8 * scale);
        c.stroke();
      } else if (key === "rim") {
        /* Cross-stick / drum rim hoop with angled drumstick resting across edge */
        c.lineWidth = 1.15 * scale;
        c.beginPath();
        c.ellipse(cx - 0.3 * scale, cy + 1.1 * scale, 5.2 * scale, 2.7 * scale, 0, 0, Math.PI * 2);
        c.stroke();
        c.lineWidth = 1.65 * scale;
        c.beginPath();
        c.moveTo(cx - 5.4 * scale, cy + 3.8 * scale);
        c.lineTo(cx + 5.2 * scale, cy - 3.6 * scale);
        c.stroke();
        c.beginPath();
        c.arc(cx + 5.2 * scale, cy - 3.6 * scale, 1.15 * scale, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = 1.1 * scale;
        c.beginPath();
        c.moveTo(cx + 0.8 * scale, cy - 4.4 * scale);
        c.lineTo(cx + 1.5 * scale, cy - 2.9 * scale);
        c.stroke();
      } else if (key === "snare") {
        c.beginPath();
        c.ellipse(cx, cy - 2.2 * scale, 5.6 * scale, 2.2 * scale, 0, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(cx - 5.6 * scale, cy - 2.2 * scale);
        c.lineTo(cx - 5.6 * scale, cy + 2.8 * scale);
        c.quadraticCurveTo(cx, cy + 5.2 * scale, cx + 5.6 * scale, cy + 2.8 * scale);
        c.lineTo(cx + 5.6 * scale, cy - 2.2 * scale);
        c.stroke();
      } else {
        c.beginPath();
        c.arc(cx, cy - 0.3 * scale, 5.2 * scale, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(cx, cy - 0.3 * scale, 1.3 * scale, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.moveTo(cx - 3.9 * scale, cy + 4.0 * scale);
        c.lineTo(cx - 5.6 * scale, cy + 5.8 * scale);
        c.moveTo(cx + 3.9 * scale, cy + 4.0 * scale);
        c.lineTo(cx + 5.6 * scale, cy + 5.8 * scale);
        c.stroke();
      }
      c.restore();
    }

    function drawMutedHatch(ctx, x, y, w, h, dpr) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
      ctx.lineWidth = 1 * dpr;
      var step = 7 * dpr;
      ctx.beginPath();
      for (var d = -h; d < w + h; d += step) {
        ctx.moveTo(x + d, y);
        ctx.lineTo(x + d - h, y + h);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawGridStage(ctx, w, h, cssW, cssH, dpr, nowMs, dtSec, theme, pal, kit, g, spec) {
      drawKitSurfaceTexture(ctx, kit, w, h, dpr, pal);
      if (theme === "terracotta") drawTerracottaFilament(ctx, w, h, dpr);

      var geom = computeGridGeometry(gridGeomBuf, cssW, cssH, theme);
      var padLeft = geom.padLeft * dpr;
      var topY = geom.topY * dpr;
      var botY = geom.botY * dpr;
      var innerW = geom.innerW * dpr;
      var innerH = geom.innerH * dpr;
      var steps = Math.max(1, Math.min(MAX_STEPS, spec.steps || 16));
      var colW = innerW / steps;
      var laneH = innerH / 4;

      /* Top precision meter grouping strip anchored right above the centered Grid deck */
      var stripH = lerp(3.0, 3.8, geom.hNorm) * dpr;
      var stripY = Math.max(2.5 * dpr, topY - (geom.headerH - 2.5) * dpr);
      var rulerY = stripY + stripH + (topY - (stripY + stripH)) * 0.52;
      var hlAlpha = getMeterHighlightStrength(nowMs);
      if (theme === "field808") {
        drawField808Bar(ctx, spec, padLeft, innerW, stripY, stripH, dpr, nowMs, false);
      } else {
        var accStep = 0;
        for (var sg = 0; sg < spec.stepGroups.length; sg += 1) {
          var gLen = spec.stepGroups[sg];
          var gx1 = padLeft + accStep * colW + 1 * dpr;
          var gw = gLen * colW - 2 * dpr;
          var isFirst = sg === 0;
          ctx.fillStyle = isFirst
            ? rgbaStr(pal.primary, 0.82)
            : rgbaStr(pal.ink, (sg % 2 === 0 ? 0.26 : 0.15) + hlAlpha * 0.45);
          roundRectPath(ctx, gx1, stripY, Math.max(2 * dpr, gw), stripH, 1.2 * dpr);
          ctx.fill();
          accStep += gLen;
        }
        if (hlAlpha > 0.02) {
          ctx.fillStyle = "rgba(232, 192, 104, " + (hlAlpha * 0.55).toFixed(3) + ")";
          ctx.fillRect(padLeft, stripY, innerW, stripH);
        }
      }

      /* Crisp monospace beat ruler numbers (1  2  3  4 ...) right under top meter bar */
      ctx.save();
      ctx.font = "600 " + Math.round(lerp(9.2, 11.4, geom.hNorm) * dpr) + "px " + FONT_MONO;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (var bIdx = 0; bIdx < spec.bpb; bIdx += 1) {
        var stepOfBeat = Math.min(steps - 1, bIdx * spec.spb);
        var beatCx = padLeft + (stepOfBeat + 0.5) * colW;
        var isCurBeat = engine.isPlaying && state.step >= 0 && Math.floor(state.step / spec.spb) === bIdx;
        var isLeaderBeat = spec.leaders.indexOf(bIdx) >= 0;
        ctx.fillStyle = isCurBeat
          ? rgbaStr(pal.primary, 1.0)
          : (bIdx === 0 ? rgbaStr(pal.brass, 0.95) : (isLeaderBeat ? rgbaStr(pal.brass, 0.74) : rgbaStr(pal.ink, 0.68)));
        ctx.fillText(String(bIdx + 1), beatCx, rulerY);
      }
      ctx.restore();

      /* Live Sync micro-scope on top ruler when active */
      drawLiveSyncMicroScope(ctx, padLeft + innerW * 0.5, rulerY, innerW, dpr, pal);

      /* 4% Alternating Beat-Bank Luminance Compartments + Odd-Meter Structural Dividers */
      var bankStart = 0;
      for (var bi = 0; bi < spec.stepGroups.length; bi += 1) {
        var bCount = spec.stepGroups[bi];
        var bx0 = padLeft + bankStart * colW;
        var bw = bCount * colW;
        if (bi % 2 === 0) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.036)";
          ctx.fillRect(bx0, topY, bw, innerH);
        } else {
          ctx.fillStyle = "rgba(0, 0, 0, 0.10)";
          ctx.fillRect(bx0, topY, bw, innerH);
        }
        bankStart += bCount;
      }

      /* Subtle OLED deck top/bottom framing hairlines */
      ctx.strokeStyle = rgbaStr(pal.ink, 0.08);
      ctx.lineWidth = 0.85 * dpr;
      ctx.beginPath();
      ctx.moveTo(padLeft, topY);
      ctx.lineTo(padLeft + innerW, topY);
      ctx.moveTo(padLeft, botY);
      ctx.lineTo(padLeft + innerW, botY);
      ctx.stroke();

      /* Crisp beat hairlines & odd-meter 2px group split dividers */
      for (var ds = 1; ds < steps; ds += 1) {
        var isSplitLine = spec.splitAfterStep.indexOf(ds - 1) >= 0;
        var isBeatLine = (ds % spec.spb) === 0;
        if (!isSplitLine && !isBeatLine) continue;
        var lx = padLeft + ds * colW;
        ctx.strokeStyle = isSplitLine
          ? rgbaStr(pal.brass, 0.38 + hlAlpha * 0.50)
          : "rgba(255, 255, 255, 0.09)";
        ctx.lineWidth = (isSplitLine ? 1.6 : 0.95) * dpr;
        ctx.beginPath();
        ctx.moveTo(lx, topY);
        ctx.lineTo(lx, botY);
        ctx.stroke();
      }

      var secKey = state.fillActive ? "fill" : (engine.section === "chorus" ? "chorus" : "verse");
      var bank = g ? g[secKey] : null;
      var isZhGrid = getLang() !== "en";
      var laneDefs = fillLaneDefs(pal, isZhGrid);

      /* Adaptive keycap spacing: crisp on 20-step narrow phones, generously sculpted on tablets */
      var isNarrow = colW < 17 * dpr;
      var gapX = isNarrow ? 1.6 * dpr : Math.min(lerp(3.2, 4.4, geom.wNorm) * dpr, colW * 0.14);
      var gapY = Math.min(lerp(4.2, 6.0, geom.hNorm) * dpr, laneH * 0.15);
      var slotW = Math.max(4 * dpr, colW - gapX * 2);
      var slotH = Math.max(12 * dpr, laneH - gapY * 2);
      var slotR = isNarrow ? 2.4 * dpr : Math.min(lerp(4.2, 5.8, geom.wNorm) * dpr, slotW * 0.24, slotH * 0.24);
      var restDotR = lerp(1.3, 1.75, geom.hNorm) * dpr;

      for (var li = 0; li < 4; li += 1) {
        var ld = laneDefs[li];
        var laneTop = topY + li * laneH;
        var ly = laneTop + laneH * 0.5;
        var userMuted = Boolean(engine.voiceMutes && engine.voiceMutes[ld.key]);
        var mutedLane = Boolean((engine.topperMode && ld.dimInPercOnly) || userMuted || (engine.breakMuted && engine.isPlaying));

        /* ---- Left Tactile 3D Drum Pad Button (Reacts directly on every real drum hit!) ---- */
        var activePad = mutedLane ? 0 : Math.max(padPress[li], padStrike[li]);
        var pSink = reducedMotion ? 0 : (activePad * 1.0 * dpr);
        var pX = 3.5 * dpr;
        var pY = laneTop + Math.min(3.0 * dpr, laneH * 0.065) + pSink;
        var pW = padLeft - 8.5 * dpr;
        var pH = laneH - Math.min(6.0 * dpr, laneH * 0.13);
        var pR = Math.min(6.0 * dpr, pH * 0.22);

        /* Recessed chassis shadow under pad */
        ctx.fillStyle = "rgba(0, 0, 0, 0.44)";
        roundRectPath(ctx, pX, pY + 1.2 * dpr, pW, pH, pR);
        ctx.fill();

        /* Tactile keycap body */
        ctx.fillStyle = mutedLane
          ? "rgba(255, 255, 255, 0.03)"
          : (activePad > 0.04 ? rgbaStr(ld.color, 0.10 + activePad * 0.26) : "rgba(255, 255, 255, 0.075)");
        roundRectPath(ctx, pX, pY, pW, pH, pR);
        ctx.fill();

        /* Crisp border illuminates right on THAT voice's drum strike */
        ctx.strokeStyle = activePad > 0.04
          ? rgbaStr(ld.color, 0.34 + activePad * 0.64)
          : (mutedLane ? "rgba(255, 255, 255, 0.05)" : "rgba(255, 255, 255, 0.15)");
        ctx.lineWidth = (activePad > 0.15 ? 1.25 : 1.0) * dpr;
        ctx.stroke();

        /* Mini status LED in top-right corner of pad */
        ctx.fillStyle = mutedLane
          ? "rgba(255, 255, 255, 0.10)"
          : rgbaStr(ld.color, activePad > 0.08 ? clamp(0.55 + activePad * 0.45, 0, 1) : 0.42);
        ctx.beginPath();
        ctx.arc(pX + pW - 4.4 * dpr, pY + 4.4 * dpr, (activePad > 0.18 ? 1.9 : 1.5) * dpr, 0, Math.PI * 2);
        ctx.fill();

        /* Height-adaptive drum icon + crisp canonical label */
        var iconScale = clamp(laneH / (34 * dpr), 0.62, 1.16) * dpr;
        var icoCol = mutedLane
          ? "rgba(242, 240, 236, 0.22)"
          : (activePad > 0.16 ? rgbaStr(ld.color, 1.0) : rgbaStr(pal.ink, 0.86));
        var gridLblFont = isZhGrid ? FONT_SANS : FONT_MONO;
        var padLblPx = Math.round(clamp(laneH * 0.22, 8.6 * dpr, 11.2 * dpr));
        if (laneH >= 28 * dpr) {
          drawLaneIcon(ctx, ld.key, pX + pW * 0.46, pY + pH * 0.36, iconScale, icoCol, icoCol);
          ctx.font = (isZhGrid ? "600 " : "700 ") + padLblPx + "px " + gridLblFont;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = mutedLane
            ? "rgba(242, 240, 236, 0.22)"
            : (activePad > 0.16 ? rgbaStr(pal.ink, 1.0) : rgbaStr(pal.ink, 0.82));
          ctx.fillText(ld.label, pX + pW * 0.48, pY + pH * 0.76);
        } else {
          ctx.font = "700 " + Math.round(8.8 * dpr) + "px " + gridLblFont;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = icoCol;
          ctx.fillText(ld.label, pX + pW * 0.48, pY + pH * 0.52);
        }

        /* ---- 4-Level Colorblind Hardware Step Keycaps (Animation strictly ON struck cells!) ---- */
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

          var sx = padLeft + si * colW + gapX;
          var sy = laneTop + gapY;
          var cx = sx + slotW * 0.5;
          var hitIdx = li * MAX_STEPS + si;
          var hit = mutedLane ? 0 : cellStrike[hitIdx];
          var ringP = mutedLane ? 0 : cellRingAge[hitIdx];

          /* Recessed empty key-well housing */
          ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
          roundRectPath(ctx, sx, sy, slotW, slotH, slotR);
          ctx.fill();

          ctx.strokeStyle = "rgba(255, 255, 255, 0.065)";
          ctx.lineWidth = 0.85 * dpr;
          ctx.stroke();

          var capRgb = (theme === "field808" && vel >= 0.85)
            ? getField808StepColor(spec, si)
            : ld.color;

          /* LEVEL 0: REST (vel <= 0.01) — Completely quiet empty well + tiny dimple dot */
          if (vel <= 0.01) {
            ctx.fillStyle = mutedLane ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0.16)";
            ctx.beginPath();
            ctx.arc(cx, ly, restDotR, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }

          var muteScale = mutedLane ? 0.24 : 1.0;
          var swell = reducedMotion ? 1.0 : (1 + hit * 0.055);

          /* LEVEL 1: GHOST (0.01 < vel <= 0.44) — HOLLOW thin-frame outline keycap (88% height) */
          if (vel <= 0.44) {
            var gScale = reducedMotion ? 1.0 : (1 + hit * 0.04);
            var gH = Math.min(slotH, slotH * 0.88 * gScale);
            var gW = Math.min(colW - 1 * dpr, slotW * 0.94 * gScale);
            var gx = cx - gW * 0.5;
            var gy = sy + (slotH - gH) * 0.5;
            var gr = Math.max(2 * dpr, slotR - 0.5 * dpr);

            if (hit > 0.03) {
              drawGlowAt(ctx, cx, ly, Math.max(gW, gH) * 0.80, capRgb, hit * 0.34);
            }
            ctx.fillStyle = rgbaStr(capRgb, (0.10 + hit * 0.32) * muteScale);
            roundRectPath(ctx, gx, gy, gW, gH, gr);
            ctx.fill();

            ctx.strokeStyle = rgbaStr(capRgb, (0.76 + hit * 0.24) * muteScale);
            ctx.lineWidth = (1.35 + hit * 0.45) * dpr;
            ctx.stroke();

            ctx.fillStyle = hit > 0.25 ? "rgba(255, 255, 255, 0.94)" : rgbaStr(capRgb, 0.62 * muteScale);
            ctx.beginPath();
            ctx.arc(cx, ly, (lerp(1.4, 1.9, geom.hNorm) + hit * 0.55) * dpr, 0, Math.PI * 2);
            ctx.fill();

            if (ringP > 0 && ringP < 1 && !reducedMotion) {
              var ge = (1 - Math.pow(1 - ringP, 2.4)) * 2.8 * dpr;
              ctx.strokeStyle = rgbaStr(capRgb, (1 - ringP) * 0.68);
              ctx.lineWidth = 1.1 * dpr;
              roundRectPath(ctx, gx - ge, gy - ge, gW + ge * 2, gH + ge * 2, gr + ge * 0.4);
              ctx.stroke();
            }
            continue;
          }

          /* LEVEL 2: MEDIUM (0.44 < vel < 0.85) — 76% HEIGHT SOLID MATTE KEYCAP, ZERO PERMANENT WHITE BAR! */
          if (vel < 0.85) {
            var nW = Math.min(colW - 1 * dpr, slotW * swell);
            var nH = Math.min(slotH, Math.max(7 * dpr, slotH * 0.76 * swell));
            var nx = cx - nW * 0.5;
            var ny = sy + slotH - nH;

            if (hit > 0.03) {
              drawGlowAt(ctx, cx, ny + nH * 0.5, Math.max(nW, nH) * 0.86, capRgb, hit * 0.40);
            }

            ctx.fillStyle = rgbaStr(capRgb, clamp(0.74 + hit * 0.26, 0, 1) * muteScale);
            roundRectPath(ctx, nx, ny, nW, nH, slotR);
            ctx.fill();

            /* Transient impact sheen clipped strictly inside the struck keycap */
            if (hit > 0.08) {
              ctx.fillStyle = "rgba(255, 255, 255, " + (hit * 0.28).toFixed(3) + ")";
              roundRectPath(ctx, nx, ny, nW, nH, slotR);
              ctx.fill();
            }

            ctx.strokeStyle = rgbaStr(capRgb, clamp(0.38 + hit * 0.62, 0, 1) * muteScale);
            ctx.lineWidth = (0.95 + hit * 0.4) * dpr;
            ctx.stroke();

            /* Tight localized strike outline hugging THIS exact struck keycap */
            if (ringP > 0 && ringP < 1 && !reducedMotion) {
              var ne = (1 - Math.pow(1 - ringP, 2.4)) * 3.4 * dpr;
              ctx.strokeStyle = rgbaStr(capRgb, (1 - ringP) * 0.78);
              ctx.lineWidth = 1.2 * dpr;
              roundRectPath(ctx, nx - ne, ny - ne, nW + ne * 2, nH + ne * 2, slotR + ne * 0.4);
              ctx.stroke();
            }
            continue;
          }

          /* LEVEL 3: ACCENT (vel >= 0.85) — 96% FULL-HEIGHT BRIGHT KEYCAP + PURE WHITE TOP LED CROWN BAR! */
          var aW = Math.min(colW - 0.8 * dpr, slotW * (reducedMotion ? 1.0 : (1 + hit * 0.065)));
          var aH = Math.min(slotH + 1 * dpr, Math.max(10 * dpr, slotH * 0.96 * (reducedMotion ? 1.0 : (1 + hit * 0.04))));
          var ax = cx - aW * 0.5;
          var ay = sy + slotH - aH;

          if (!mutedLane) {
            drawGlowAt(ctx, cx, ay + aH * 0.5, Math.max(aW, aH) * 0.95, capRgb, 0.14 + hit * 0.44);
          }

          ctx.fillStyle = rgbaStr(capRgb, clamp(0.94 + hit * 0.06, 0, 1) * muteScale);
          roundRectPath(ctx, ax, ay, aW, aH, slotR);
          ctx.fill();

          if (hit > 0.08) {
            ctx.fillStyle = "rgba(255, 255, 255, " + (hit * 0.34).toFixed(3) + ")";
            roundRectPath(ctx, ax, ay, aW, aH, slotR);
            ctx.fill();
          }

          /* Independent pure-white (#FFFFFF) top LED crown bar (strictly Accent-only!) */
          var pipInset = Math.max(1.4 * dpr, aW * 0.14);
          var pipW = Math.max(2.5 * dpr, aW - pipInset * 2);
          var pipH = clamp(aH * 0.11, 2.0 * dpr, 3.4 * dpr);
          ctx.fillStyle = mutedLane ? "rgba(255, 255, 255, 0.24)" : "#FFFFFF";
          roundRectPath(ctx, ax + pipInset, ay + Math.max(1.8 * dpr, aH * 0.06), pipW, pipH, pipH * 0.5);
          ctx.fill();

          /* Tight localized strike outline hugging THIS exact struck accent keycap */
          if (ringP > 0 && ringP < 1 && !reducedMotion) {
            var ae = (1 - Math.pow(1 - ringP, 2.4)) * 4.2 * dpr;
            ctx.strokeStyle = rgbaStr([255, 255, 255], (1 - ringP) * 0.72);
            ctx.lineWidth = 1.3 * dpr;
            roundRectPath(ctx, ax - ae, ay - ae, aW + ae * 2, aH + ae * 2, slotR + ae * 0.4);
            ctx.stroke();
          }
        }

        /* Muted / Perc Only / Break 45° subtle diagonal hatch across lane slots */
        if (mutedLane) {
          drawMutedHatch(ctx, padLeft, laneTop + 1 * dpr, innerW, laneH - 2 * dpr, dpr);
        }
      }

      /* Clean Vertical Playhead Hairline synced to exact swung step time (step-locked under reducedMotion) */
      if (engine.isPlaying && state.step >= 0 && state.step < steps) {
        var px;
        if (reducedMotion) {
          px = padLeft + (state.step + 0.5) * colW;
        } else {
          var sinceStep = Math.max(0, nowMs - state.lastStepMs);
          var subFrac = clamp(sinceStep / Math.max(30, state.curStepDurMs || state.stepDurMs), 0, 0.995);
          var playheadFrac = ((state.step + subFrac) % steps) / steps;
          px = padLeft + playheadFrac * innerW;

          var trailW = 10 * dpr;
          var beamLeft = Math.max(padLeft, px - trailW);
          var beamGrad = ctx.createLinearGradient(px - trailW, 0, px + 2 * dpr, 0);
          beamGrad.addColorStop(0, rgbaStr(pal.primary, 0));
          beamGrad.addColorStop(0.85, rgbaStr(pal.primary, 0.10));
          beamGrad.addColorStop(1, rgbaStr(pal.primary, 0.02));
          ctx.fillStyle = beamGrad;
          ctx.fillRect(beamLeft, topY - 2 * dpr, Math.max(0, px + 2 * dpr - beamLeft), innerH + 4 * dpr);
        }

        ctx.strokeStyle = rgbaStr(pal.primary, 0.88);
        ctx.lineWidth = (theme === "field808" ? 1.7 : 1.4) * dpr;
        ctx.beginPath();
        ctx.moveTo(px, topY - 2 * dpr);
        ctx.lineTo(px, botY + 2 * dpr);
        ctx.stroke();
      }

      /* Bottom Safe-Band 5-Theme Micro-Ritual */
      drawThemeBottomBand(ctx, theme, spec, padLeft, innerW, w, h, cssH, dpr, nowMs, dtSec, "grid");

      /* Top-Right Safe Zone Letterpress Lock Stamp */
      drawLockStamp(ctx, w, dpr, nowMs, pal);

      /* P1-7: Transient feedback pill when editing Verse/Chorus steps during Bar-8 Fill */
      drawFillEditNotice(ctx, w, dpr, nowMs, pal);
    }

    function drawFillEditNotice(ctx, w, dpr, nowMs, pal) {
      if (!fillEditNotice.active || !fillEditNotice.text) return;
      var age = nowMs - fillEditNotice.startMs;
      if (age < 0) {
        fillEditNotice.startMs = nowMs;
        age = 0;
      }
      if (age >= fillEditNotice.durMs) {
        fillEditNotice.active = false;
        return;
      }
      var alpha = age < 120 ? (age / 120) : (age > fillEditNotice.durMs - 340 ? Math.max(0, (fillEditNotice.durMs - age) / 340) : 1);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = "600 " + Math.round(9.5 * dpr) + "px " + FONT_SANS;
      var textW = ctx.measureText(fillEditNotice.text).width;
      var padX = 9 * dpr;
      var pillW = Math.min(w - 20 * dpr, textW + padX * 2);
      var pillH = 20 * dpr;
      var px = w - 10 * dpr - pillW;
      var py = 6 * dpr;
      ctx.fillStyle = rgbaStr(pal.bg, 0.90);
      roundRectPath(ctx, px, py, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.strokeStyle = rgbaStr(pal.primary, 0.78);
      ctx.lineWidth = 1.1 * dpr;
      ctx.stroke();
      ctx.fillStyle = rgbaStr(pal.ink, 0.96);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fillEditNotice.text, px + pillW * 0.5, py + pillH * 0.5 + 0.5 * dpr, pillW - 10 * dpr);
      ctx.restore();
    }

    /* ------------------------------------------------------------------------
     * Main 60fps Animation Frame Loop (Auto-Sleeps to 0% CPU when Idle)
     * ------------------------------------------------------------------------ */
    function drawFrame(rafTs) {
      var nowMs = typeof rafTs === "number" && rafTs > 0 ? rafTs : performance.now();
      var dtSec = lastFrameMs > 0 ? clamp((nowMs - lastFrameMs) / 1000, 0.004, 0.05) : (1 / 60);
      lastFrameMs = nowMs;

      /* Decay aggregate envelopes (for Console VU fallback & Terracotta filament sag) */
      var decay60 = dtSec * 60;
      var curKit = (auditionState.active && !engine.isPlaying && auditionState.kit) ? auditionState.kit : (engine.kit || "cajon");
      var kickDamp = curKit === "808" ? 0.90
        : (curKit === "tape" ? 0.78 : (curKit === "indie" ? 0.81 : (curKit === "club" ? 0.88 : (curKit === "zen" ? 0.89 : 0.86))));
      state.kickPulse *= Math.pow(kickDamp, decay60);
      state.snarePulse *= Math.pow(curKit === "tape" ? 0.76 : (curKit === "indie" ? 0.80 : 0.84), decay60);
      state.hatPulse *= Math.pow(0.82, decay60);
      state.rimPulse *= Math.pow(0.84, decay60);
      state.crashPulse *= Math.pow(0.93, decay60);
      if (state.kickPulse < 0.004) state.kickPulse = 0;
      if (state.snarePulse < 0.004) state.snarePulse = 0;
      if (state.hatPulse < 0.004) state.hatPulse = 0;
      if (state.rimPulse < 0.004) state.rimPulse = 0;
      if (state.crashPulse < 0.004) state.crashPulse = 0;

      /* Advance per-cell, per-pad & per-beat strike impulses (snappy, kit-aware decay!) */
      var ringDur = curKit === "tape" ? 0.11
        : (curKit === "indie" ? 0.13 : (curKit === "club" || curKit === "modern-pop" ? 0.145 : (curKit === "zen" ? 0.22 : 0.16)));
      var ringStep = dtSec / ringDur;
      var hasStrikeTail = false;
      for (var li = 0; li < LANE_COUNT; li += 1) {
        var laneTau = curKit === "tape" ? 0.075 : (curKit === "indie" ? 0.088 : (li === 3 ? 0.13 : (li === 2 ? 0.115 : 0.095)));
        var laneDecay = Math.exp(-dtSec / laneTau);
        if (padStrike[li] > 0) {
          padStrike[li] *= laneDecay;
          if (padStrike[li] < 0.008) padStrike[li] = 0;
          else hasStrikeTail = true;
        }
        var rowOff = li * MAX_STEPS;
        for (var si = 0; si < MAX_STEPS; si += 1) {
          var ci = rowOff + si;
          if (cellStrike[ci] > 0) {
            cellStrike[ci] *= laneDecay;
            if (cellStrike[ci] < 0.008) cellStrike[ci] = 0;
            else hasStrikeTail = true;
          }
          if (cellRingAge[ci] > 0) {
            cellRingAge[ci] += ringStep;
            if (cellRingAge[ci] >= 1) cellRingAge[ci] = 0;
            else hasStrikeTail = true;
          }
        }
      }
      var beatDecay = Math.exp(-dtSec / (curKit === "tape" ? 0.08 : 0.125));
      for (var bi = 0; bi < 8; bi += 1) {
        if (beatStrike[bi] > 0) {
          beatStrike[bi] *= beatDecay;
          if (beatStrike[bi] < 0.008) beatStrike[bi] = 0;
          else hasStrikeTail = true;
        }
        if (beatRingAge[bi] > 0) {
          beatRingAge[bi] += ringStep;
          if (beatRingAge[bi] >= 1) beatRingAge[bi] = 0;
          else hasStrikeTail = true;
        }
      }
      if (crashDotRing > 0) {
        crashDotRing += dtSec / 0.36;
        if (crashDotRing >= 1) crashDotRing = 0;
        else hasStrikeTail = true;
      }

      /* Advance user-tap ripple pool & audition timer */
      stepPools(dtSec);

      for (var pi = 0; pi < 4; pi += 1) {
        if (padPress[pi] > 0) {
          padPress[pi] = Math.max(0, padPress[pi] - dtSec * 7.5);
        }
      }

      /* Theme 5 (terracotta) 0.55s warm-up (tau=0.18s) / 1.1s cooldown (tau=0.36s) */
      var theme = getActiveTheme();
      filamentState.target = engine.isPlaying ? 1 : 0;
      if (theme === "terracotta" || filamentState.level > 0.004) {
        var fTau = filamentState.target > filamentState.level ? 0.18 : 0.36;
        filamentState.level += (filamentState.target - filamentState.level) * (1 - Math.exp(-dtSec / fTau));
        if (filamentState.target === 0 && filamentState.level < 0.006) filamentState.level = 0;
        if (filamentState.target === 1 && filamentState.level > 0.996) filamentState.level = 1;
      }

      /* LiveSync music beat LED DOM sync (runs even if canvas off-tab) */
      if (isLiveFollowing() && engine.isPlaying) {
        var tel = (typeof getTelemetry === "function")
          ? getTelemetry()
          : ((liveSync && typeof liveSync.getVisualTelemetry === "function") ? liveSync.getVisualTelemetry() : null);
        var musicLed = document.getElementById("pulse-music");
        if (musicLed) {
          musicLed.classList.toggle("is-lit", Boolean(tel && tel.mode !== "holding" && tel.musicPulse >= 0.25));
        }
      } else {
        var musicLedOff = document.getElementById("pulse-music");
        if (musicLedOff) musicLedOff.classList.remove("is-lit");
      }

      var canvas = document.getElementById("wave-canvas");
      if (!canvas) {
        waveRaf = 0;
        lastFrameMs = 0;
        return;
      }

      var dim = resizeCanvasHiDPI(canvas);
      if (!dim.hidden) {
        var ctx = canvas.getContext("2d");
        if (ctx) {
          var w = dim.w, h = dim.h, dpr = dim.dpr;
          var pal = THEME_PALETTES[theme] || THEME_PALETTES.calfskin;
          ctx.clearRect(0, 0, w, h);

          if (isListening()) {
            drawListeningStage(ctx, w, h, dpr, nowMs, dtSec, theme, pal);
          } else {
            var stageViewMode = (document.body && document.body.getAttribute("data-stage-view")) || "feel";
            var grooves = getGrooves();
            var g = getSelectedGroove() || (grooves && grooves[0]) || null;
            var spec = getMeterSpec(g);
            var kit = engine.kit || "cajon";

            if (stageViewMode === "grid") {
              drawGridStage(ctx, w, h, dim.cssW, dim.cssH, dpr, nowMs, dtSec, theme, pal, kit, g, spec);
            } else {
              drawFeelStage(ctx, w, h, dim.cssW, dim.cssH, dpr, nowMs, dtSec, theme, pal, kit, g, spec);
            }
          }
        }
      }

      /* Decide if another rAF frame is genuinely needed (0% CPU idle sleep guarantee!) */
      var hasActivePool = false;
      for (var rCheck = 0; rCheck < RIPPLE_CAP; rCheck += 1) {
        if (ripplePool[rCheck].active) { hasActivePool = true; break; }
      }
      var hasPadPress = padPress[0] > 0.005 || padPress[1] > 0.005 || padPress[2] > 0.005 || padPress[3] > 0.005;
      var hasTerracottaTail = theme === "terracotta" && (filamentState.level > 0.006 || Math.abs(filamentState.level - filamentState.target) > 0.006);
      var hasVuTail = theme === "console" && (vuState.display > 0.005 || vuState.peakHold > 0.005 || vuState.overloadGlow > 0.005);
      var hasBadgeTail = theme === "field808" && (segAnim.active || (segAnim.badgeText !== "" && Math.max(0, nowMs - segAnim.badgeStartMs) < segAnim.badgeDurMs));
      var hasTapExpiry = !engine.isPlaying && localTapTimes.length > 0 && Math.max(0, nowMs - localTapLastMs) < 2250;

      var stillAlive = isListening() || engine.isPlaying || hasActivePool || hasPadPress || hasStrikeTail ||
        hasTerracottaTail || hasVuTail || hasBadgeTail || hasTapExpiry ||
        stampState.active || meterHighlight.active || fillEditNotice.active || auditionState.active ||
        state.kickPulse > 0.01 || state.snarePulse > 0.01 || state.hatPulse > 0.01 ||
        state.rimPulse > 0.01 || state.crashPulse > 0.01;

      if (stillAlive) {
        waveRaf = window.requestAnimationFrame(drawFrame);
      } else {
        waveRaf = 0;
        lastFrameMs = 0;
      }
    }

    /* ------------------------------------------------------------------------
     * Interactive Pointer Handling (Feel Tap-Tempo + Pixel-Exact Grid Editing)
     * ------------------------------------------------------------------------ */
    var stageResizeObserver = null;
    function bindCanvasInteraction() {
      var stageCanvas = document.getElementById("wave-canvas");
      if (!stageCanvas) return;

      /* Keep HiDPI buffer crisp immediately whenever flex stage height changes (still 0% CPU at rest) */
      if (typeof ResizeObserver === "function" && !stageResizeObserver) {
        stageResizeObserver = new ResizeObserver(function () {
          ensureLoop();
        });
        stageResizeObserver.observe(stageCanvas);
      }

      stageCanvas.addEventListener("pointerdown", function (ev) {
        if (isListening()) return;
        var rect = stageCanvas.getBoundingClientRect();
        var cssW = Math.max(1, rect.width);
        var cssH = Math.max(1, rect.height);
        var xCss = ev.clientX - rect.left;
        var yCss = ev.clientY - rect.top;

        var theme = getActiveTheme();
        var pal = THEME_PALETTES[theme] || THEME_PALETTES.calfskin;
        var viewMode = (document.body && document.body.getAttribute("data-stage-view")) || "feel";

        if (viewMode === "feel") {
          var feelNx = clamp(xCss / cssW, 0.04, 0.96);
          var feelNy = clamp(yCss / cssH, 0.08, 0.92);
          var nowTap = performance.now();
          if (!engine.isPlaying) {
            if (localTapTimes.length && nowTap - localTapTimes[localTapTimes.length - 1] > 2200) {
              localTapTimes.length = 0;
            }
            localTapTimes.push(nowTap);
            if (localTapTimes.length > 4) localTapTimes.shift();
            localTapLastMs = nowTap;
          }
          spawnRipple(feelNx, feelNy, 0.80, pal.primary, { kit: engine.kit });
          if (typeof onFeelStageTap === "function") onFeelStageTap();
          ensureLoop();
          return;
        }

        /* Grid Mode: exact shared geometry matching drawGridStage() 100% pixel-for-pixel */
        var grooves = getGrooves();
        var g = getSelectedGroove() || (grooves && grooves[0]) || null;
        var steps = (g && g.steps) ? g.steps : 16;
        var hitRes = hitTestGrid(xCss, yCss, cssW, cssH, theme, steps);
        if (!hitRes) return;

        var laneIdx = hitRes.laneIdx;
        var laneKeys = ["hat", "rim", "snare", "kick"];
        var bestKey = laneKeys[laneIdx];

        /* Left tactile preview pad hit (strictly animates THAT pad!) */
        if (hitRes.kind === "pad") {
          padPress[laneIdx] = 1.0;
          if (engine && typeof engine.previewVoice === "function") {
            engine.previewVoice(bestKey).catch(function () {});
          }
          ensureLoop();
          return;
        }

        var stepIdx = hitRes.stepIdx;

        /* P1-7: Always write step override to underlying Verse/Chorus even during Bar-8 Auto-Fill */
        var duringFill = Boolean(engine.fillActive || state.fillActive);
        var newVel = engine.toggleStepOverride(bestKey, stepIdx);
        if (newVel > 0) {
          if (engine && typeof engine.previewVoice === "function") {
            engine.previewVoice(bestKey, newVel).catch(function () {});
          }
          triggerCellStrike(laneIdx, stepIdx, Math.max(0.48, newVel));
        } else {
          var clearIdx = laneIdx * MAX_STEPS + stepIdx;
          cellStrike[clearIdx] = 0;
          cellRingAge[clearIdx] = 0;
          if (duringFill) padPress[laneIdx] = 0.55;
        }
        if (duringFill) {
          var isEnFill = getLang() === "en";
          var isChorusSec = engine.section === "chorus";
          var secLabel = isEnFill ? (isChorusSec ? "Chorus" : "Verse") : (isChorusSec ? "副歌" : "主歌");
          var tierLabel = newVel <= 0.02
            ? (isEnFill ? "Rest" : "休止")
            : (newVel <= 0.44 ? (isEnFill ? "Ghost" : "鬼音") : (newVel < 0.85 ? (isEnFill ? "Medium" : "中強") : (isEnFill ? "Accent" : "重音")));
          fillEditNotice.active = true;
          fillEditNotice.startMs = performance.now();
          fillEditNotice.text = isEnFill
            ? (secLabel + " step → " + tierLabel + " · next bar")
            : (secLabel + "已設為" + tierLabel + " · 過門後套用");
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
      updateBeatStrip: renderBeatStrip,
      ensureLoop: ensureLoop,
      spawnRipple: spawnRipple,
      resetPlaybackVisuals: resetPlaybackVisuals,
      highlightBeat: highlightBeat,
      bindCanvasInteraction: bindCanvasInteraction,
      triggerLockStamp: triggerLockStamp,
      triggerMeterHighlight: triggerMeterHighlight,
      triggerKitAudition: triggerKitAudition,
      getGridGeometry: getGridGeometry,
      hitTestGrid: hitTestGrid
    };
  }

  global.PocketStageView = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
