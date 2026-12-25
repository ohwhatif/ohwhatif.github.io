/* ============================================================================
 * PocketStageView v35.0 — Acoustic Membrane Stage, Colorblind Hardware Grid
 *                         & 5-Theme Instrument Micro-Rituals
 * ============================================================================
 * Pure Canvas 2D + DOM HUD rendering module:
 *  - Zero external fonts, zero external images, strict CSP safe
 *  - Zero per-frame ctx.shadowBlur (uses pre-baked offscreen glow sprites)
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

  /* Kit acoustic physics profiles (from 03_stage_art_direction.md) */
  var KIT_PHYSICS = {
    cajon: { damp: 0.88, speed: 0.015, maxR: 0.25 },
    brush: { damp: 0.90, speed: 0.012, maxR: 0.24 },
    folk:  { damp: 0.85, speed: 0.016, maxR: 0.23 },
    tape:  { damp: 0.72, speed: 0.008, maxR: 0.11 },
    "808": { damp: 0.91, speed: 0.017, maxR: 0.26 },
    arena: { damp: 0.92, speed: 0.020, maxR: 0.30 },
    zen:   { damp: 0.94, speed: 0.009, maxR: 0.38 }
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
   * Offscreen Canvas Asset Caches (Zero per-frame shadowBlur, strict CSP)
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
      /* Tea-towel linen cross-weave micro-grid + analog dust */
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
    var brandNodTimer = 0;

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
      fillActive: false,
      kickPulse: 0,
      snarePulse: 0,
      hatPulse: 0,
      rimPulse: 0,
      crashPulse: 0,
      barCount: 0,
      ripples: []
    };

    /* Zero-GC fixed-capacity pools */
    var RIPPLE_CAP = 16;
    var ripplePool = [];
    for (var rpInit = 0; rpInit < RIPPLE_CAP; rpInit += 1) {
      ripplePool.push({
        active: false, nx: 0.5, ny: 0.5, r: 0.01, maxR: 0.25, speed: 0.015,
        alpha: 0, damp: 0.88, rgb: [234, 136, 60], kind: "ring", lineW: 1.5, layer: 0
      });
    }
    var rippleCursor = 0;

    var FX_CAP = 16;
    var fxPool = [];
    for (var fxInit = 0; fxInit < FX_CAP; fxInit += 1) {
      fxPool.push({
        active: false, kind: "", nx: 0.5, ny: 0.44, age: 0, dur: 0.25,
        strength: 0, dir: 1, rgb: [245, 240, 230], seed: 0
      });
    }
    var fxCursor = 0;

    /* Listening onset ticks fixed pool */
    var ONSET_CAP = 12;
    var onsetTicks = [];
    for (var otInit = 0; otInit < ONSET_CAP; otInit += 1) {
      onsetTicks.push({ active: false, xFrac: 0.92, age: 0, strength: 0 });
    }
    var onsetCursor = 0;
    var lastOnsetMs = 0;
    var prevListenPeak = 0;

    /* Internal visual dynamics state */
    var brushDirToggle = 1;
    var lastHitNx = 0.5;
    var lastBeatX = 0.5;
    var chorusAperture = 0;
    var fillTension = 0;
    var crashSweep = 0;
    var outroHalo = { active: false, age: 0, dur: 1.45, rgb: [234, 136, 60] };
    var auditionState = { active: false, kit: "", age: 0, dur: 0.46, rgb: [234, 136, 60] };
    var tapeSquash = 0;
    var tapDeflect = 0;
    var tapDeflectNx = 0.5;
    var localTapTimes = [];
    var localTapLastMs = 0;
    var isCountInActive = false;

    /* Grid left preview pad press animations */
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

    /* Kit CanvasPattern cache per context */
    var patternCache = { ctx: null, kit: "", pat: null };

    /* ------------------------------------------------------------------------
     * Pool Spawners
     * ------------------------------------------------------------------------ */
    function allocRipple(nx, ny, strength, rgb, opts) {
      var rp = ripplePool[rippleCursor];
      rippleCursor = (rippleCursor + 1) % RIPPLE_CAP;
      var cfg = opts || {};
      var phys = KIT_PHYSICS[cfg.kit || engine.kit] || KIT_PHYSICS.folk;
      rp.active = true;
      rp.nx = nx;
      rp.ny = ny;
      rp.r = cfg.startR !== undefined ? cfg.startR : 0.016;
      rp.maxR = cfg.maxR !== undefined ? cfg.maxR : phys.maxR;
      rp.speed = cfg.speed !== undefined ? cfg.speed : phys.speed;
      rp.alpha = Math.min(0.92, (cfg.alphaScale || 1) * (0.34 + strength * 0.54));
      rp.damp = cfg.damp !== undefined ? cfg.damp : phys.damp;
      rp.rgb = rgb || i18n.getKitRgb(engine.kit);
      rp.kind = cfg.kind || "ring";
      rp.lineW = cfg.lineW !== undefined ? cfg.lineW : 1.5;
      rp.layer = cfg.layer || 0;
    }

    function allocFx(kind, nx, ny, dur, strength, rgb, dir) {
      var fx = fxPool[fxCursor];
      fxCursor = (fxCursor + 1) % FX_CAP;
      fx.active = true;
      fx.kind = kind;
      fx.nx = nx;
      fx.ny = ny;
      fx.age = 0;
      fx.dur = dur;
      fx.strength = strength;
      fx.dir = dir || 1;
      fx.rgb = rgb || [245, 240, 230];
      fx.seed = (fxCursor * 73 + Math.round(nx * 1000)) & 1023;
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
          mEl.textContent = lang === "en" ? "BREAK" : "留白";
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
        if (lbl) lbl.textContent = isEn ? "Calibrating echo…" : "消回音校準中…";
        return;
      }
      if (snap.mode === "holding") {
        if (dot) dot.style.left = "50%";
        if (lbl) lbl.textContent = isEn ? "Waiting for song beat…" : "聽不到原曲拍點（請靠近音樂）";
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
        if (lbl) lbl.textContent = isEn ? ("Locked ±" + absMs + "ms") : ("已貼齊 ±" + absMs + "ms");
      } else if (absMs <= METER_CFG.nudgingBandMs) {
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
      if (!isLiveFollowing() || !engine.isPlaying) {
        pill.hidden = true;
        pill.classList.remove("is-holding");
        return;
      }
      pill.hidden = false;
      var isEn = getLang() === "en";
      if (!snap || snap.mode === "warming") {
        pill.classList.remove("is-holding");
        pill.textContent = isEn ? "Live Sync · AEC" : "動態跟拍 · 消回音中";
        return;
      }
      if (snap.mode === "holding") {
        pill.classList.add("is-holding");
        pill.textContent = isEn ? "Live Sync · Hold" : "動態跟拍 · 待機";
      } else {
        pill.classList.remove("is-holding");
        var drumErr = (typeof snap.drumErrMs === "number")
          ? snap.drumErrMs
          : -(typeof snap.phaseErrMs === "number" ? snap.phaseErrMs : 0);
        var sign = drumErr >= 0 ? "+" : "";
        pill.textContent = isEn
          ? ("Live Sync · " + sign + drumErr + "ms")
          : ("動態跟拍 · " + sign + drumErr + "ms");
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

    function spawnRipple(nx, ny, strength, colorRgb, opts) {
      var kit = (opts && opts.kit) || engine.kit || "cajon";
      var rgb = colorRgb || i18n.getKitRgb(kit);
      var s = clamp(typeof strength === "number" ? strength : 0.72, 0.1, 1.0);
      if (kit === "tape") {
        /* Overdamped tape: short tight glow, no wide spreading rings */
        allocRipple(nx, ny, s * 0.75, rgb, { kit: kit, maxR: 0.095, speed: 0.008, damp: 0.72, kind: "soft" });
      } else if (kit === "zen") {
        /* 3 concentric slow ink-wash ripples */
        allocRipple(nx, ny, s, rgb, { kit: kit, maxR: 0.36, speed: 0.009, damp: 0.94, kind: "ink", lineW: 1.9, layer: 0 });
        if (!reducedMotion && s >= 0.45) {
          allocRipple(nx, ny, s * 0.68, rgb, { kit: kit, startR: 0.006, maxR: 0.30, speed: 0.0068, damp: 0.94, kind: "ink", lineW: 1.25, layer: 1 });
          allocRipple(nx, ny, s * 0.42, rgb, { kit: kit, startR: 0.002, maxR: 0.24, speed: 0.0052, damp: 0.935, kind: "ink", lineW: 0.9, layer: 2 });
        }
      } else if (kit === "arena") {
        /* High-velocity double shockwave */
        allocRipple(nx, ny, s, rgb, { kit: kit, maxR: 0.30, speed: 0.020, damp: 0.915, kind: "ring", lineW: 1.9 });
        if (!reducedMotion && s >= 0.50) {
          allocRipple(nx, ny, s * 0.65, [245, 236, 224], { kit: kit, startR: 0.008, maxR: 0.24, speed: 0.0145, damp: 0.90, kind: "ring", lineW: 1.1 });
        }
      } else if (kit === "cajon") {
        /* Warm double wooden wave */
        allocRipple(nx, ny, s, rgb, { kit: kit, maxR: 0.25, speed: 0.015, damp: 0.88, kind: "ring", lineW: 1.8 });
        if (!reducedMotion && s >= 0.55) {
          allocRipple(nx, ny, s * 0.55, rgb, { kit: kit, startR: 0.006, maxR: 0.19, speed: 0.0105, damp: 0.86, kind: "ring", lineW: 1.1 });
        }
      } else if (kit === "brush") {
        allocRipple(nx, ny, s * 0.72, rgb, { kit: kit, maxR: 0.22, speed: 0.012, damp: 0.90, kind: "soft", lineW: 1.1 });
      } else {
        allocRipple(nx, ny, s, rgb, { kit: kit, kind: "ring", lineW: 1.5 });
      }
      ensureLoop();
    }

    function resetPlaybackVisuals() {
      state.step = -1;
      state.barCount = 0;
      state.fillActive = false;
      isCountInActive = false;
      filamentState.target = 0;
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

    /* New v35.0 Public API: Letterpress Lock / Tap Rubber Stamp in Canvas top-right safe zone */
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

    /* New v35.0 Public API: Antique Bronze-Gold Odd-Meter Grouping Shimmer (1.2s) */
    function triggerMeterHighlight(label) {
      var g = getSelectedGroove();
      var spec = getMeterSpec(g);
      meterHighlight.active = true;
      meterHighlight.label = (typeof label === "string" && label.length > 0) ? label : (spec.label || spec.meter);
      meterHighlight.startMs = performance.now();
      meterHighlight.durMs = 1200;
      ensureLoop();
    }

    /* New v35.0 Public API: Kit-exclusive acoustic visual audition (syncs 1:1 with engine.playKitAudition) */
    function triggerKitAudition(kitId) {
      var kit = kitId || engine.kit || "cajon";
      var theme = getActiveTheme();
      var pal = THEME_PALETTES[theme] || THEME_PALETTES.calfskin;
      var cx = 0.5;
      var cy = 0.435;
      var filY = 0.745;

      lastHitNx = cx;
      lastBeatX = cx;
      auditionState.active = true;
      auditionState.kit = kit;
      auditionState.age = 0;
      auditionState.dur = kit === "zen" ? 0.68 : (kit === "tape" ? 0.28 : 0.46);
      auditionState.rgb = pal.primary;

      if (kit === "cajon") {
        /* Warm birch wood double ripple + crisp top-right palm slap rays + light shaker flecks */
        spawnRipple(cx, cy, 0.84, pal.primary, { kit: "cajon" });
        allocFx("cajon_slap", cx, cy, 0.16, 0.88, pal.brass, 1);
        if (!reducedMotion) allocFx("cajon_shaker", cx, filY, 0.24, 0.58, pal.brass, 1);
        state.kickPulse = Math.max(state.kickPulse, 0.62);
        state.snarePulse = Math.max(state.snarePulse, 0.52);
      } else if (kit === "brush") {
        /* Soft breathing coated-head glow + 3 staggered wire-brush sweep arcs */
        spawnRipple(cx, cy, 0.66, pal.secondary, { kit: "brush" });
        brushDirToggle = -brushDirToggle;
        allocFx("brush_sweep", cx, cy, 0.42, 0.92, pal.secondary, brushDirToggle);
        state.snarePulse = Math.max(state.snarePulse, 0.58);
        state.hatPulse = Math.max(state.hatPulse, 0.36);
      } else if (kit === "folk") {
        /* Crisp natural double acoustic rings + snare-wire buzz + brass filament glint */
        allocRipple(cx, cy, 0.82, pal.primary, { kit: "folk", maxR: 0.24, speed: 0.016, damp: 0.86, lineW: 1.6 });
        if (!reducedMotion) {
          allocRipple(cx, cy, 0.56, pal.brass, { kit: "folk", startR: 0.006, maxR: 0.18, speed: 0.011, damp: 0.84, lineW: 1.1 });
        }
        allocFx("folk_wire", cx, cy, 0.15, 0.82, pal.secondary, 1);
        allocFx("folk_glint", cx, filY, 0.24, 0.76, pal.brass, 1);
        state.kickPulse = Math.max(state.kickPulse, 0.54);
        state.snarePulse = Math.max(state.snarePulse, 0.58);
      } else if (kit === "tape") {
        /* Overdamped tea-towel dry squash (no long ripple tail) + tight warm caramel halo */
        tapeSquash = Math.max(tapeSquash, 0.94);
        spawnRipple(cx, cy, 0.78, pal.primary, { kit: "tape" });
        state.kickPulse = Math.max(state.kickPulse, 0.56);
        state.snarePulse = Math.max(state.snarePulse, 0.46);
      } else if (kit === "808") {
        /* Crisp sub-bass pulse + sharp clap/rim transient spike + vertical precision tick */
        spawnRipple(cx, cy, 0.82, pal.primary, { kit: "808" });
        allocFx("clap_spike", cx, filY, 0.10, 0.88, pal.secondary, 1);
        allocFx("hat_tick", cx, filY, 0.15, 0.84, pal.brass, 1);
        state.kickPulse = Math.max(state.kickPulse, 0.78);
      } else if (kit === "arena") {
        /* High-velocity stadium double shockwave + horizontal rimshot light flare */
        spawnRipple(cx, cy, 0.88, pal.primary, { kit: "arena" });
        if (!reducedMotion) allocFx("arena_flare", cx, cy, 0.26, 0.80, pal.secondary, 1);
        state.kickPulse = Math.max(state.kickPulse, 0.76);
        state.snarePulse = Math.max(state.snarePulse, 0.64);
      } else if (kit === "zen") {
        /* 3 slow concentric ink-wash ripples + clear celadon woodblock droplet */
        spawnRipple(cx, cy, 0.86, pal.primary, { kit: "zen" });
        allocFx("zen_drop", cx, filY, 0.48, 0.92, [118, 224, 188], 1);
        state.kickPulse = Math.max(state.kickPulse, 0.46);
        state.rimPulse = Math.max(state.rimPulse, 0.68);
      } else {
        spawnRipple(cx, cy, 0.76, pal.primary, { kit: kit });
        state.kickPulse = Math.max(state.kickPulse, 0.58);
      }
      ensureLoop();
    }

    /* ------------------------------------------------------------------------
     * Beat & Hit Callback from PocketDrumEngine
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

      /* Beat 1 physical pulse: BPM baseline bar + active pad + header theme orb + subtle brand-nod */
      if (isOnBeat && curBeat === 0 && !isCountIn) {
        var dial = document.getElementById("bpm-dial");
        var beatBar = document.querySelector(".bpm-beat-bar");
        var themeOrb = document.querySelector(".theme-orb");
        var activePad = document.querySelector(".live-pad.is-active");
        var brandNod = document.querySelector(".brand-nod");
        if (dial) dial.classList.add("is-beat-one");
        if (beatBar) beatBar.classList.add("is-beat-one");
        if (themeOrb) themeOrb.classList.add("is-beat-pulse");
        if (activePad) activePad.classList.add("is-beat-thump");
        if (brandNod) brandNod.classList.add("is-beat-nod");
        if (beatThumpTimer) window.clearTimeout(beatThumpTimer);
        beatThumpTimer = window.setTimeout(function () {
          if (dial) dial.classList.remove("is-beat-one");
          if (beatBar) beatBar.classList.remove("is-beat-one");
          if (themeOrb) themeOrb.classList.remove("is-beat-pulse");
          if (activePad) activePad.classList.remove("is-beat-thump");
        }, 120);
        if (brandNod) {
          if (brandNodTimer) window.clearTimeout(brandNodTimer);
          brandNodTimer = window.setTimeout(function () {
            if (brandNod) brandNod.classList.remove("is-beat-nod");
          }, 150);
        }
      }

      state.step = stepIndex;
      state.totalSteps = steps;
      state.lastStepMs = performance.now();
      state.stepDurMs = Math.max(45, engine.getStepDurationSec() * 1000);
      state.fillActive = Boolean(fillActive);
      localTapTimes.length = 0;

      if (meta) {
        var prevBar = state.barCount;
        state.barCount = meta.barCount || state.barCount;
        if (stepIndex === 0 || state.barCount !== prevBar || fillActive) updateHud();

        var kit = meta.kit || engine.kit || "cajon";
        var theme = getActiveTheme();
        var pal = THEME_PALETTES[theme] || THEME_PALETTES.calfskin;
        var nx = (stepIndex + 0.5) / steps;
        var beatNx = getBeatNodeNormalizedX(spec, curBeat);
        lastHitNx = nx;
        lastBeatX = beatNx;

        if (meta.kick > 0) {
          state.kickPulse = Math.max(state.kickPulse, meta.kick);
          if (kit === "tape") {
            tapeSquash = Math.max(tapeSquash, 0.72 + meta.kick * 0.28);
          }
          spawnRipple(beatNx, 0.44, meta.kick, pal.primary, { kit: kit });
        }

        if (meta.snare > 0) {
          state.snarePulse = Math.max(state.snarePulse, meta.snare);
          if (kit === "cajon") {
            allocFx("cajon_slap", beatNx, 0.44, 0.11, meta.snare, pal.brass, 1);
          } else if (kit === "brush") {
            brushDirToggle = -brushDirToggle;
            allocFx("brush_sweep", beatNx, 0.44, 0.34, meta.snare, pal.secondary, brushDirToggle);
          } else if (kit === "folk") {
            allocFx("folk_wire", beatNx, 0.44, 0.115, meta.snare, pal.secondary, 1);
          } else if (kit === "tape") {
            tapeSquash = Math.max(tapeSquash, 0.62 + meta.snare * 0.28);
            allocRipple(beatNx, 0.44, meta.snare * 0.65, pal.brass, { kit: "tape", maxR: 0.085, speed: 0.007, damp: 0.72, kind: "soft" });
          } else if (kit === "808") {
            allocFx("clap_spike", nx, 0.78, 0.065, meta.snare, pal.secondary, 1);
          } else if (kit === "arena") {
            if (meta.snare >= 0.80 && !reducedMotion) {
              allocFx("arena_flare", beatNx, 0.44, 0.22, meta.snare, pal.secondary, 1);
            } else {
              allocRipple(beatNx, 0.44, meta.snare * 0.72, pal.secondary, { kit: "arena", maxR: 0.22, speed: 0.016, damp: 0.89 });
            }
          } else if (kit === "zen") {
            allocRipple(beatNx, 0.44, meta.snare * 0.75, pal.secondary, { kit: "zen", maxR: 0.26, speed: 0.0085, damp: 0.93, kind: "ink" });
          }
        }

        if (meta.rim > 0 || meta.tom > 0) {
          var rVal = Math.max(meta.rim || 0, meta.tom || 0);
          state.rimPulse = Math.max(state.rimPulse, rVal);
          if (kit === "zen" && !isCountIn) {
            allocFx("zen_drop", nx, 0.78, 0.38, rVal, [118, 224, 188], 1);
          } else if (rVal > 0.35 && !isCountIn) {
            allocRipple(beatNx, 0.44, rVal * 0.68, engine.topperMode ? [78, 227, 173] : pal.brass, { kit: kit, maxR: 0.16 });
          }
        }

        if (meta.hat > 0) {
          state.hatPulse = Math.max(state.hatPulse, meta.hat);
          if (kit === "cajon" && !reducedMotion && meta.hat >= 0.32) {
            allocFx("cajon_shaker", nx, 0.78, 0.18, meta.hat, pal.brass, 1);
          } else if (kit === "brush" && meta.hat >= 0.55) {
            brushDirToggle = -brushDirToggle;
            allocFx("brush_sweep", beatNx, 0.44, 0.30, meta.hat * 0.72, pal.secondary, brushDirToggle);
          } else if (kit === "folk" && meta.hat >= 0.68) {
            allocFx("folk_glint", nx, 0.78, 0.16, meta.hat, pal.brass, 1);
          } else if (kit === "808" && meta.hat >= 0.38) {
            allocFx("hat_tick", nx, 0.78, 0.09, meta.hat, pal.brass, 1);
          }
        }

        if (meta.crash > 0) {
          state.crashPulse = Math.max(state.crashPulse, meta.crash);
          if (!reducedMotion) crashSweep = Math.max(crashSweep, meta.crash);
          if (kit === "zen") {
            allocFx("zen_gong", 0.5, 0.46, 1.25, meta.crash, pal.brass, 1);
          }
          /* Final Outro Crash Ceremony (engine stops scheduling immediately before final beat-1 crash) */
          if (!engine.isPlaying && meta.crash > 0.40) {
            outroHalo.active = true;
            outroHalo.age = 0;
            outroHalo.dur = 1.45;
            outroHalo.rgb = pal.primary;
            filamentState.target = 0;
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

    /* Shared Grid geometry (in CSS px) — guarantees 100% pixel-accurate touch/click mapping! */
    function getGridGeometry(cssW, cssH, theme) {
      var padLeft = 44;
      var padRight = 10;
      var topY = 19;
      var bottomSafe = (theme === "console" && cssH >= 165) ? 17 : 10;
      var botY = Math.max(topY + 64, cssH - bottomSafe);
      return {
        padLeft: padLeft,
        padRight: padRight,
        topY: topY,
        botY: botY,
        innerW: Math.max(40, cssW - padLeft - padRight),
        innerH: Math.max(48, botY - topY)
      };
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

    /* Theme 3 (bluenote) subtle concentric vinyl micro-grooves + 33⅓ RPM satin sheen */
    function drawBluenoteVinylBackdrop(ctx, w, h, dpr, nowMs) {
      if (!vinylCache.canvas || vinylCache.w !== w || vinylCache.h !== h) {
        var vc = document.createElement("canvas");
        vc.width = w;
        vc.height = h;
        var vg = vc.getContext("2d");
        if (vg) {
          var vcx = w * 0.5;
          var vcy = h * 0.52;
          var maxR = Math.sqrt(vcx * vcx + vcy * vcy);
          vg.strokeStyle = "rgba(224, 172, 72, 0.032)";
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

      /* 33⅓ RPM (1800ms / rev) dual opposite satin sheen wedges (only brightens softly while playing) */
      var sheenAlpha = engine.isPlaying ? 0.042 : 0.016;
      var angle = (engine.isPlaying && !reducedMotion)
        ? ((((nowMs % 1800) + 1800) % 1800) / 1800) * Math.PI * 2
        : (Math.PI * 0.25);
      var cx = w * 0.5;
      var cy = h * 0.52;
      var rad = Math.max(w, h) * 0.62;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      var wedgeSpread = 0.26;
      for (var s = 0; s < 2; s += 1) {
        ctx.save();
        ctx.rotate(s * Math.PI);
        var grad = ctx.createRadialGradient(0, 0, 12 * dpr, 0, 0, rad);
        grad.addColorStop(0, "rgba(232, 185, 94, 0)");
        grad.addColorStop(0.45, "rgba(232, 185, 94, " + sheenAlpha.toFixed(3) + ")");
        grad.addColorStop(1, "rgba(232, 185, 94, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rad, -wedgeSpread, wedgeSpread);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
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
          }
        } else {
          for (var si = 0; si < 20; si += 1) {
            segFromX[si] = segToX[si];
            segFromW[si] = segToW[si];
            segCurX[si] = segToX[si];
            segCurW[si] = segToW[si];
          }
          segAnim.active = false;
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
      if (theme === "calfskin") {
        drawCalfskinBottomRule(ctx, spec, x0, spanW, h, dpr, nowMs);
      } else if (theme === "field808") {
        if (mode === "feel") {
          drawField808Bar(ctx, spec, x0, spanW, h - 6.5 * dpr, 4 * dpr, dpr, nowMs, true);
        }
      } else if (theme === "console") {
        updateAndDrawConsoleVu(ctx, x0, spanW, h, cssH, dpr, dtSec);
      }
      /* bluenote draws Swing offbeat pips on node baseline + vinyl backdrop; terracotta draws vent filament */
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

      /* Soft central energy bloom (pre-baked sprite, zero shadowBlur) */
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
     * FEEL MODE — Acoustic Membrane × Standing-Wave Beat Stations
     * ------------------------------------------------------------------------ */
    function drawFeelBeatNode(ctx, kit, theme, pal, cx, cy, baseR, beatIdx, isOne, isLeader, isBackbeat, isLit, pulseBoost, outroDim, dpr) {
      var squash = (kit === "tape" && isLit) ? (1 + tapeSquash * 0.085) : 1.0;
      var scale = (isOne ? 1.16 : 1.0) * (1 + pulseBoost * 0.14) * squash;
      var r = baseR * scale;
      var col = isOne ? pal.primary : pal.secondary;
      var dimFactor = 1 - outroDim;

      /* Theme 1 (calfskin) Beat-1 double caramel breathing halo */
      if (isOne && isLit && theme === "calfskin") {
        drawGlowAt(ctx, cx, cy, r * 2.55, [234, 136, 60], 0.34 * dimFactor);
        drawGlowAt(ctx, cx, cy, r * 1.65, [245, 178, 98], 0.28 * dimFactor);
      } else if (isLit) {
        drawGlowAt(ctx, cx, cy, r * 2.1, col, (kit === "brush" ? 0.24 : 0.28) * dimFactor);
      }

      /* Odd-meter group leader crisp top accent tick (beats 1, 3, 5 in 7/8; beat 4 in 5/4) */
      if (isLeader && !isOne) {
        ctx.strokeStyle = rgbaStr(pal.brass, (isLit ? 0.92 : 0.45) * dimFactor);
        ctx.lineWidth = 1.6 * dpr;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r - 6.5 * dpr);
        ctx.lineTo(cx, cy - r - 2.5 * dpr);
        ctx.stroke();
      }

      if (kit === "808") {
        /* Rounded-square hardware keycap + bottom LED bar */
        var kSize = r * 1.88;
        var kx = cx - kSize * 0.5;
        var ky = cy - kSize * 0.5;
        var kr = Math.min(9 * dpr, kSize * 0.24);
        var kCol = theme === "field808" ? TR808_COLORS[beatIdx % 4] : col;

        ctx.fillStyle = rgbaStr(kCol, (isLit ? 0.92 : (isOne ? 0.20 : 0.10)) * dimFactor);
        roundRectPath(ctx, kx, ky, kSize, kSize, kr);
        ctx.fill();

        ctx.strokeStyle = rgbaStr(kCol, (isLit ? 0.96 : (isOne ? 0.52 : 0.26)) * dimFactor);
        ctx.lineWidth = (isOne ? 1.5 : 1.1) * dpr;
        ctx.stroke();

        /* Bottom embedded LED bar */
        var ledW = kSize * 0.54;
        var ledH = Math.max(2.4 * dpr, kSize * 0.09);
        ctx.fillStyle = isLit
          ? "rgba(255, 255, 255, 0.96)"
          : rgbaStr(kCol, (isOne ? 0.85 : 0.52) * dimFactor);
        roundRectPath(ctx, cx - ledW * 0.5, ky + kSize - ledH - 4.2 * dpr, ledW, ledH, ledH * 0.5);
        ctx.fill();
      } else if (kit === "brush") {
        /* Airy open dual concentric thin arcs */
        ctx.fillStyle = rgbaStr(col, (isLit ? 0.24 : (isOne ? 0.09 : 0.04)) * dimFactor);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rgbaStr(col, (isLit ? 0.94 : (isOne ? 0.54 : 0.26)) * dimFactor);
        ctx.lineWidth = (isLit ? 1.7 : 1.15) * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI * 0.82, Math.PI * 0.68);
        ctx.stroke();

        ctx.strokeStyle = rgbaStr(pal.ink, (isLit ? 0.56 : 0.20) * dimFactor);
        ctx.lineWidth = 0.9 * dpr;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.78, Math.PI * 0.12, Math.PI * 1.55);
        ctx.stroke();
      } else if (kit === "tape") {
        /* Matte damped circular soft pad (no sharp glare) */
        ctx.fillStyle = rgbaStr(col, (isLit ? 0.84 : (isOne ? 0.22 : 0.11)) * dimFactor);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rgbaStr(pal.brass, (isLit ? 0.72 : (isOne ? 0.36 : 0.16)) * dimFactor);
        ctx.lineWidth = 1.4 * dpr;
        ctx.stroke();
      } else if (kit === "zen") {
        /* Calligraphic ink-brush Enso circle ring */
        ctx.fillStyle = rgbaStr(col, (isLit ? 0.20 : 0.035) * dimFactor);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = rgbaStr(col, (isLit ? 0.95 : (isOne ? 0.56 : 0.28)) * dimFactor);
        ctx.lineWidth = (isLit ? 2.3 : 1.5) * dpr;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI * 0.65, Math.PI * 1.18);
        ctx.stroke();

        ctx.strokeStyle = rgbaStr(col, (isLit ? 0.45 : 0.16) * dimFactor);
        ctx.lineWidth = 0.9 * dpr;
        ctx.beginPath();
        ctx.arc(cx + 0.6 * dpr, cy + 0.4 * dpr, r * 0.93, Math.PI * 0.2, Math.PI * 1.85);
        ctx.stroke();
      } else {
        /* cajon, folk, arena: sculpted acoustic resonance bezel */
        var outerR = r + (isOne ? 4.8 : 3.4) * dpr + chorusAperture * 1.5 * dpr;
        if (isOne || isLit || kit === "arena") {
          ctx.strokeStyle = rgbaStr(col, (isLit ? 0.48 : (isOne ? 0.26 : 0.12)) * dimFactor);
          ctx.lineWidth = (kit === "arena" ? 1.8 : 1.15) * dpr;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.stroke();
        }

        /* Recessed drumhead fill */
        ctx.fillStyle = rgbaStr(col, (isLit ? 0.92 : (isOne ? 0.22 : 0.10)) * dimFactor);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        /* Rim ring (beats 2 & 4 subtly stronger backbeat rim in 4/4) */
        ctx.strokeStyle = rgbaStr(isOne ? pal.brass : col, (isLit ? 0.98 : (isBackbeat ? 0.44 : (isOne ? 0.56 : 0.26))) * dimFactor);
        ctx.lineWidth = (kit === "arena" ? 2.0 : (isOne ? 1.65 : 1.25)) * dpr;
        ctx.stroke();

        /* Cajon subtle inner brass lathe ring */
        if (kit === "cajon" && r >= 13 * dpr) {
          ctx.strokeStyle = rgbaStr(pal.brass, (isLit ? 0.46 : 0.20) * dimFactor);
          ctx.lineWidth = 0.85 * dpr;
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
          ctx.stroke();
        }

        /* Folk kit: 4 tiny drum-shell lug dots at 12, 3, 6, 9 o'clock */
        if (kit === "folk") {
          ctx.fillStyle = rgbaStr(pal.brass, (isLit ? 0.88 : 0.44) * dimFactor);
          var lugR = r + 2.4 * dpr;
          for (var la = 0; la < 4; la += 1) {
            var ang = la * Math.PI * 0.5;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ang) * lugR, cy + Math.sin(ang) * lugR, 1.15 * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      /* Beat Numeral */
      var numSize = Math.round(clamp(baseR * 0.68, 10 * dpr, 15 * dpr));
      ctx.font = "700 " + numSize + "px " + (kit === "808" ? FONT_MONO : FONT_SANS);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var darkOnLit = isLit && kit !== "brush" && kit !== "zen";
      ctx.fillStyle = darkOnLit
        ? rgbaStr(pal.bg, 0.95)
        : rgbaStr(isLit ? [255, 255, 255] : pal.ink, (isLit ? 0.98 : (isOne ? 0.88 : 0.62)) * dimFactor);
      ctx.fillText(String(beatIdx + 1), cx, cy + (kit === "808" ? -1.5 * dpr : 0.5 * dpr));
    }

    /* Compute exact swung normalized beat progress u in [0..1] + swung apex uPeak */
    function computeBeatProgress(spec, swingInfo, nowMs) {
      var steps = spec.steps;
      var spb = spec.spb;
      var curBeat = Math.floor(state.step / spb) % spec.bpb;
      var stepInBeat = state.step % spb;
      var s = swingInfo.swing;
      var hasSwing = s > 0.005 && (steps === 16 || steps === 20);
      var is16th = swingInfo.mode === "16th";

      /* Compute real duration of current step matching drum-engine.js L1427-1440 */
      var baseMs = Math.max(40, state.stepDurMs);
      var curDurMs = baseMs;
      var startU = stepInBeat / spb;
      var endU = (stepInBeat + 1) / spb;

      if (hasSwing && spb === 4) {
        if (is16th) {
          var pts16 = [0, 0.25 + 0.1375 * s, 0.5, 0.75 + 0.1375 * s, 1.0];
          startU = pts16[stepInBeat];
          endU = pts16[stepInBeat + 1];
          curDurMs = (stepInBeat % 2 === 0) ? baseMs * (1 + s * 0.55) : baseMs * (1 - s * 0.55);
        } else {
          var pts8 = [0, 0.25 + 0.125 * s, 0.5 + 0.25 * s, 0.75 + 0.125 * s, 1.0];
          startU = pts8[stepInBeat];
          endU = pts8[stepInBeat + 1];
          curDurMs = (stepInBeat === 0 || stepInBeat === 1) ? baseMs * (1 + s * 0.5) : baseMs * (1 - s * 0.5);
        }
      }

      var sub = clamp((nowMs - state.lastStepMs) / Math.max(30, curDurMs), 0, 0.995);
      var u = clamp(lerp(startU, endU, sub), 0, 0.999);
      var uPeak = hasSwing ? (0.5 + (is16th ? 0.275 : 0.25) * s) : 0.5;
      return { curBeat: curBeat, u: u, uPeak: clamp(uPeak, 0.5, 0.65) };
    }

    /* Parabolic Impulse Arc soaring between beat stations (deforms naturally with Swing!) */
    function drawParabolicArc(ctx, layout, spec, prog, h, dpr, pal) {
      if (!engine.isPlaying || state.step < 0 || spec.bpb < 2) return;
      var cur = prog.curBeat;
      var next = (cur + 1) % spec.bpb;
      var x0 = layout.xs[cur];
      var y0 = layout.ys[cur] - layout.baseR * 0.92;
      var x1 = layout.xs[next];
      var y1 = layout.ys[next] - layout.baseR * 0.92;
      var isWrap = next === 0;

      /* Reserve safe headroom above nodes (never clips top edge on SE 152px) */
      var maxLift = Math.max(12 * dpr, Math.min(28 * dpr, y0 - 11 * dpr));
      var arcH = isWrap ? maxLift * 0.72 : maxLift;
      var uPeak = prog.uPeak;
      var skewPow = Math.log(0.5) / Math.log(uPeak);

      function samplePoint(uVal) {
        var wv = Math.pow(clamp(uVal, 0, 1), skewPow);
        var lift = 4 * wv * (1 - wv);
        return {
          x: lerp(x0, x1, uVal),
          y: lerp(y0, y1, uVal) - lift * arcH
        };
      }

      /* Ghost full predicted parabola trajectory (very subtle guide) */
      ctx.save();
      ctx.strokeStyle = rgbaStr(pal.ink, isWrap ? 0.06 : 0.11);
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      for (var gi = 0; gi <= 16; gi += 1) {
        var gp = samplePoint(gi / 16);
        if (gi === 0) ctx.moveTo(gp.x, gp.y);
        else ctx.lineTo(gp.x, gp.y);
      }
      ctx.stroke();

      /* Glowing comet tail behind current position */
      var tailSpan = reducedMotion ? 0.12 : 0.34;
      var uHead = prog.u;
      var uStart = Math.max(0, uHead - tailSpan);
      var segs = 12;
      for (var si = 0; si < segs; si += 1) {
        var ua = lerp(uStart, uHead, si / segs);
        var ub = lerp(uStart, uHead, (si + 1) / segs);
        var pa = samplePoint(ua);
        var pb = samplePoint(ub);
        var frac = (si + 1) / segs;
        ctx.strokeStyle = rgbaStr(pal.primary, (isWrap ? 0.45 : 0.82) * frac * frac);
        ctx.lineWidth = (0.9 + frac * 1.4) * dpr;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      /* Glowing impulse head */
      var head = samplePoint(uHead);
      drawGlowAt(ctx, head.x, head.y, (isWrap ? 8 : 11) * dpr, pal.primary, isWrap ? 0.48 : 0.78);
      ctx.fillStyle = "rgba(255, 252, 245, " + (isWrap ? "0.78" : "0.96") + ")";
      ctx.beginPath();
      ctx.arc(head.x, head.y, (isWrap ? 2.1 : 2.7) * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* Real-Signal Acoustic Tension Filament + 16th Vernier Ticks + Odd-Meter Grouping Brackets */
    function drawTensionFilament(ctx, kit, spec, layout, x0, spanW, stringY, w, dpr, nowMs, pal) {
      var apertureScale = lerp(0.78, 1.08, chorusAperture);
      var isFill = Boolean(state.fillActive || engine.fillPending || engine.fillAtHalfBar);
      var fillArch = -4.6 * dpr * fillTension;
      var hitX = x0 + lastHitNx * spanW;
      var deflectX = x0 + tapDeflectNx * spanW;

      var kickA = state.kickPulse * apertureScale;
      var snareA = state.snarePulse * apertureScale;
      var hatA = state.hatPulse * apertureScale;
      var activeEnergy = kickA + snareA + hatA + tapDeflect;

      var samples = 72;
      ctx.save();
      ctx.beginPath();
      for (var i = 0; i <= samples; i += 1) {
        var frac = i / samples;
        var px = x0 + frac * spanW;
        var edgePin = Math.sin(frac * Math.PI); /* Zero displacement at string anchors */
        var dy = fillArch * edgePin;

        if (activeEnergy > 0.005) {
          var distHit = (px - hitX) / Math.max(24 * dpr, spanW * 0.24);
          var envHit = Math.exp(-distHit * distHit);

          if (kit === "808") {
            /* Crisp precision oscilloscope sub-bass damped sine/square wave */
            var subWave = Math.sin((frac - lastHitNx) * 28.0 - nowMs * 0.025);
            var shaped = Math.tanh(subWave * 2.2) * kickA * 10.5 * dpr * Math.exp(-Math.abs(distHit) * 0.75);
            dy += shaped * edgePin;
          } else if (kit === "tape") {
            /* Warm soft-clipped wave + gentle analog wow/flutter */
            var wow = (!reducedMotion && engine.isPlaying) ? Math.sin(nowMs * 0.0032 + frac * 4.5) * 0.8 * dpr : 0;
            var rawT = (kickA * 10.0 * envHit + snareA * 3.8 * Math.sin(frac * 36)) * dpr;
            dy += (Math.tanh(rawT / (8 * dpr)) * 7.5 * dpr + wow) * edgePin;
          } else if (kit === "brush") {
            /* Silky low-amplitude gentle ribbon wave */
            var silk = Math.sin(frac * Math.PI * 3 + nowMs * 0.006) * (kickA * 4.5 + snareA * 2.6) * dpr;
            dy += silk * edgePin;
          } else if (kit === "arena") {
            /* Deep stadium standing wave */
            var stand = Math.sin(frac * Math.PI * 2) * kickA * 11.5 * dpr + envHit * kickA * 7.0 * dpr;
            var buzzA = snareA * Math.sin(frac * 54 + nowMs * 0.04) * 3.4 * dpr * envHit;
            dy += (stand + buzzA) * edgePin;
          } else if (kit === "zen") {
            /* Long slow meditative wave */
            var zenW = Math.sin(frac * Math.PI * 2 - nowMs * 0.004) * kickA * 6.5 * dpr;
            dy += zenW * edgePin;
          } else {
            /* cajon & folk: Gaussian palm/kick depression + high-freq snare shimmer */
            var dip = kickA * (kit === "cajon" ? 11.5 : 8.5) * dpr * envHit;
            var hf = snareA * Math.sin(frac * 46 + nowMs * 0.045) * 2.8 * dpr * envHit;
            var shimmer = hatA * Math.sin(frac * 78 - nowMs * 0.06) * 1.1 * dpr;
            dy += (dip + hf + shimmer) * edgePin;
          }

          /* Tap Tempo direct pluck depression */
          if (tapDeflect > 0.01) {
            var td = (px - deflectX) / Math.max(20 * dpr, spanW * 0.16);
            dy += tapDeflect * 11.0 * dpr * Math.exp(-td * td) * edgePin;
          }
        }

        var py = stringY + dy;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      /* Filament stroke: calm warm wire at rest, illuminated by real drum hits & crash */
      var lineAlpha = engine.isPlaying
        ? clamp(0.28 + kickA * 0.42 + snareA * 0.28 + state.crashPulse * 0.4, 0.28, 0.92)
        : (0.20 + tapDeflect * 0.55);
      var filamentRgb = (state.crashPulse > 0.25 || isFill) ? pal.brass : pal.primary;
      ctx.strokeStyle = rgbaStr(filamentRgb, lineAlpha);
      ctx.lineWidth = (1.25 + kickA * 0.65) * dpr;
      ctx.stroke();

      /* Fill Crescendo left-to-right tension light sweep along filament */
      if (isFill && engine.isPlaying && state.step >= 0) {
        var fProg = (state.step + 0.5) / Math.max(1, spec.steps);
        var fX = x0 + fProg * spanW;
        drawGlowAt(ctx, fX, stringY + fillArch * 0.7, 16 * dpr, pal.brass, 0.55);
      }

      /* Precision step vernier ticks directly below filament */
      var steps = spec.steps;
      for (var s = 0; s < steps; s += 1) {
        var sx = x0 + (s / Math.max(1, steps - 1)) * spanW;
        var isBeat = (s % spec.spb) === 0;
        var isCur = engine.isPlaying && state.step === s;
        var tickH = isCur ? 6.5 * dpr : (isBeat ? 4.4 * dpr : 2.1 * dpr);
        ctx.strokeStyle = isCur
          ? rgbaStr(pal.primary, 0.95)
          : (s === 0 ? rgbaStr(pal.brass, 0.60) : rgbaStr(pal.ink, isBeat ? 0.26 : 0.11));
        ctx.lineWidth = (isCur ? 1.6 : 0.9) * dpr;
        ctx.beginPath();
        ctx.moveTo(sx, stringY + 4 * dpr);
        ctx.lineTo(sx, stringY + 4 * dpr + tickH);
        ctx.stroke();
      }

      /* Odd-meter subtle brass grouping brackets below vernier ticks (5/4 3+2, 7/8 2+2+3) */
      if (spec.meter === "5/4" || spec.meter === "7/8") {
        var hl = getMeterHighlightStrength(nowMs);
        var bY = stringY + 12.5 * dpr;
        var groupIdx = 0;
        for (var gi = 0; gi < spec.groups.length; gi += 1) {
          var gSize = spec.groups[gi];
          var firstB = groupIdx;
          var lastB = groupIdx + gSize - 1;
          groupIdx += gSize;
          var bx1 = layout.xs[firstB] - layout.baseR * 0.65;
          var bx2 = layout.xs[lastB] + layout.baseR * 0.65;
          ctx.strokeStyle = rgbaStr(pal.brass, 0.26 + hl * 0.68);
          ctx.lineWidth = (1.0 + hl * 0.7) * dpr;
          ctx.beginPath();
          ctx.moveTo(bx1, bY - 2.5 * dpr);
          ctx.lineTo(bx1, bY);
          ctx.lineTo(bx2, bY);
          ctx.lineTo(bx2, bY - 2.5 * dpr);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    /* Theme 3 (bluenote) engine-true Swing Offbeat Pips between beat stations */
    function drawBluenoteSwingPips(ctx, layout, spec, swingInfo, dpr, pal) {
      if (spec.isCompound68 || spec.bpb < 2) return;
      var s = swingInfo.swing;
      var is16th = swingInfo.mode === "16th";
      var hasSwing = s > 0.005 && (spec.steps === 16 || spec.steps === 20);
      var offU = hasSwing ? (0.5 + (is16th ? 0.275 : 0.25) * s) : 0.5;
      var inGoldenZone = hasSwing && s >= 0.28 && s <= 0.36;
      var lineY = layout.centerY + layout.baseR + 10 * dpr;

      ctx.save();
      for (var i = 0; i < spec.bpb - 1; i += 1) {
        if (spec.splitAfterBeat.indexOf(i) >= 0) continue;
        var xA = layout.xs[i];
        var xB = layout.xs[i + 1];
        var midX = lerp(xA, xB, 0.5);
        var pipX = lerp(xA, xB, offU);
        var goldenX = lerp(xA, xB, 0.5 + (is16th ? 0.275 : 0.25) * 0.333);

        /* Subtle straight 50% reference tick */
        ctx.strokeStyle = "rgba(237, 242, 250, 0.18)";
        ctx.lineWidth = 0.9 * dpr;
        ctx.beginPath();
        ctx.moveTo(midX, lineY - 2.6 * dpr);
        ctx.lineTo(midX, lineY + 2.6 * dpr);
        ctx.stroke();

        /* Subtle 2:1 jazz reference mark when swung */
        if (hasSwing) {
          ctx.strokeStyle = rgbaStr(pal.brass, inGoldenZone ? 0.55 : 0.16);
          ctx.beginPath();
          ctx.moveTo(goldenX, lineY - 2 * dpr);
          ctx.lineTo(goldenX, lineY + 2 * dpr);
          ctx.stroke();

          /* Fine antique-gold deflection wire from 50% to swung offbeat */
          ctx.strokeStyle = rgbaStr(pal.brass, inGoldenZone ? 0.72 : 0.44);
          ctx.lineWidth = 1.1 * dpr;
          ctx.beginPath();
          ctx.moveTo(midX, lineY);
          ctx.lineTo(pipX, lineY);
          ctx.stroke();
        }

        /* Offbeat pip */
        if (inGoldenZone) {
          drawGlowAt(ctx, pipX, lineY, 7 * dpr, pal.accent, 0.42);
        }
        ctx.fillStyle = rgbaStr(pal.accent, inGoldenZone ? 0.96 : (hasSwing ? 0.80 : 0.34));
        ctx.beginPath();
        ctx.arc(pipX, lineY, (inGoldenZone ? 2.4 : 1.9) * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    /* Advance all fixed-capacity simulation pools uniformly every frame (mode- and tab-independent!) */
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
      for (var fi = 0; fi < FX_CAP; fi += 1) {
        var fx = fxPool[fi];
        if (!fx.active) continue;
        fx.age += dtSec;
        if (fx.age >= fx.dur) {
          fx.active = false;
        }
      }
      if (outroHalo.active) {
        outroHalo.age += dtSec;
        if (outroHalo.age >= outroHalo.dur) {
          outroHalo.active = false;
        }
      }
      if (auditionState.active) {
        auditionState.age += dtSec;
        if (auditionState.age >= auditionState.dur || engine.isPlaying) {
          auditionState.active = false;
        }
      }
    }

    /* Draw kit-specific transient FX from fixed-capacity fxPool */
    function drawFxPool(ctx, w, h, dpr, dtSec, layout) {
      for (var i = 0; i < FX_CAP; i += 1) {
        var fx = fxPool[i];
        if (!fx.active) continue;
        var p = clamp(fx.age / Math.max(0.01, fx.dur), 0, 1);
        var inv = 1 - p;
        var x = fx.nx * w;
        var y = fx.ny * h;
        var baseR = layout ? layout.baseR : 18 * dpr;

        ctx.save();
        if (fx.kind === "cajon_slap") {
          /* 3 crisp diagonal top-right wooden palm slap rays (90-110ms) */
          var angles = [-0.95, -0.58, -0.22];
          ctx.strokeStyle = rgbaStr(fx.rgb, inv * 0.88 * fx.strength);
          ctx.lineWidth = 1.6 * dpr;
          ctx.lineCap = "round";
          for (var a = 0; a < angles.length; a += 1) {
            var ang = angles[a];
            var r1 = baseR * (1.05 + p * 0.35);
            var r2 = baseR * (1.42 + p * 0.65);
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1);
            ctx.lineTo(x + Math.cos(ang) * r2, y + Math.sin(ang) * r2);
            ctx.stroke();
          }
        } else if (fx.kind === "cajon_shaker") {
          /* 6 fine warm sand flecks fluttering lightly above filament */
          ctx.fillStyle = rgbaStr(fx.rgb, inv * 0.68);
          for (var sf = 0; sf < 6; sf += 1) {
            var sAng = ((fx.seed + sf * 53) % 360) * Math.PI / 180;
            var dist = (4 + (sf % 3) * 4 + p * 10) * dpr;
            ctx.fillRect(x + Math.cos(sAng) * dist, y - Math.abs(Math.sin(sAng)) * dist * 0.7 - 2 * dpr, 1.3 * dpr, 1.3 * dpr);
          }
        } else if (fx.kind === "brush_sweep") {
          /* 3 staggered thin concentric wire-brush arcs sweeping 65° */
          var sweepSpan = 1.14; /* ~65 deg */
          var startAng = fx.dir > 0 ? (-Math.PI * 0.72 + p * 0.36) : (Math.PI * 0.18 - p * 0.36);
          ctx.lineCap = "round";
          for (var bi = 0; bi < 3; bi += 1) {
            var br = baseR * (1.16 + bi * 0.12) + bi * 0.7 * dpr;
            ctx.strokeStyle = rgbaStr(fx.rgb, inv * (0.64 - bi * 0.16) * fx.strength);
            ctx.lineWidth = (1.15 - bi * 0.2) * dpr;
            ctx.beginPath();
            ctx.arc(x, y, br, startAng + bi * 0.06, startAng + sweepSpan + bi * 0.06);
            ctx.stroke();
          }
        } else if (fx.kind === "folk_wire") {
          /* 3 ultra-fine horizontal snare-wire buzz lines vibrating across node core */
          ctx.strokeStyle = rgbaStr(fx.rgb, inv * 0.72 * fx.strength);
          ctx.lineWidth = 0.85 * dpr;
          var hw = baseR * 0.72;
          for (var wi = -1; wi <= 1; wi += 1) {
            var wy = y + wi * 3.4 * dpr + Math.sin(fx.age * 240 + wi * 2) * 0.9 * dpr;
            ctx.beginPath();
            ctx.moveTo(x - hw, wy);
            ctx.lineTo(x + hw, wy);
            ctx.stroke();
          }
        } else if (fx.kind === "folk_glint") {
          /* Fine brass glint sliding horizontally along filament */
          var gSpan = (12 + p * 28) * dpr;
          var glGrad = ctx.createLinearGradient(x - gSpan, y, x + gSpan, y);
          glGrad.addColorStop(0, "rgba(214, 170, 98, 0)");
          glGrad.addColorStop(0.5, rgbaStr(fx.rgb, inv * 0.72));
          glGrad.addColorStop(1, "rgba(214, 170, 98, 0)");
          ctx.strokeStyle = glGrad;
          ctx.lineWidth = 1.6 * dpr;
          ctx.beginPath();
          ctx.moveTo(x - gSpan, y);
          ctx.lineTo(x + gSpan, y);
          ctx.stroke();
        } else if (fx.kind === "clap_spike") {
          /* 2-frame sharp analog 808 clap sawtooth spike */
          ctx.strokeStyle = rgbaStr(fx.rgb, inv * 0.9);
          ctx.lineWidth = 1.4 * dpr;
          ctx.beginPath();
          ctx.moveTo(x - 9 * dpr, y);
          ctx.lineTo(x - 4 * dpr, y - 7 * dpr * inv);
          ctx.lineTo(x, y + 6 * dpr * inv);
          ctx.lineTo(x + 4 * dpr, y - 8 * dpr * inv);
          ctx.lineTo(x + 9 * dpr, y);
          ctx.stroke();
        } else if (fx.kind === "hat_tick") {
          /* 808 crisp 2px vertical precision pulse needle */
          var hh = (5 + fx.strength * 6) * dpr * inv;
          ctx.fillStyle = rgbaStr(fx.rgb, inv * 0.88);
          ctx.fillRect(x - 1 * dpr, y - hh, 2 * dpr, hh);
        } else if (fx.kind === "arena_flare") {
          /* Anamorphic horizontal rimshot light flare */
          var fw = w * (0.18 + p * 0.24) * fx.strength;
          var fGrad = ctx.createLinearGradient(x - fw, y, x + fw, y);
          fGrad.addColorStop(0, rgbaStr(fx.rgb, 0));
          fGrad.addColorStop(0.5, rgbaStr(fx.rgb, inv * 0.82));
          fGrad.addColorStop(1, rgbaStr(fx.rgb, 0));
          ctx.strokeStyle = fGrad;
          ctx.lineWidth = (2.2 * inv + 0.6) * dpr;
          ctx.beginPath();
          ctx.moveTo(x - fw, y);
          ctx.lineTo(x + fw, y);
          ctx.stroke();
        } else if (fx.kind === "zen_drop") {
          /* Clear celadon woodblock droplet & tight ripple on filament */
          var dr = (3 + p * 13) * dpr;
          ctx.strokeStyle = rgbaStr(fx.rgb, inv * 0.78);
          ctx.lineWidth = 1.15 * dpr;
          ctx.beginPath();
          ctx.arc(x, y, dr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = rgbaStr(fx.rgb, inv * 0.92);
          ctx.beginPath();
          ctx.arc(x, y, 2.0 * dpr * inv, 0, Math.PI * 2);
          ctx.fill();
        } else if (fx.kind === "zen_gong") {
          /* Slow breathing bronze gong mist over 1.2s */
          var breathe = Math.sin(p * Math.PI);
          drawGlowAt(ctx, x, y, w * 0.34, fx.rgb, breathe * 0.22 * fx.strength);
        }
        ctx.restore();
      }
    }

    function drawRipples(ctx, w, h, dpr, dtSec, padLeft, topY, innerW, innerH) {
      for (var i = 0; i < RIPPLE_CAP; i += 1) {
        var rp = ripplePool[i];
        if (!rp.active) continue;
        var rx = padLeft + rp.nx * innerW;
        var ry = topY + rp.ny * innerH;
        var rad = Math.max(0.5, rp.r * Math.min(w, h * 2.0));

        if (rp.kind === "soft") {
          drawGlowAt(ctx, rx, ry, rad * 1.4, rp.rgb, rp.alpha * 0.42);
        } else {
          var lw = rp.kind === "ink"
            ? Math.max(0.55 * dpr, rp.lineW * dpr * (1 - rp.r / rp.maxR * 0.65))
            : rp.lineW * dpr;
          ctx.strokeStyle = rgbaStr(rp.rgb, rp.alpha);
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.arc(rx, ry, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    function drawFeelStage(ctx, w, h, cssH, dpr, nowMs, dtSec, theme, pal, kit, g, spec) {
      /* Kit surface texture + bluenote vinyl grooves + terracotta bottom vent glow */
      drawKitSurfaceTexture(ctx, kit, w, h, dpr, pal);
      if (theme === "bluenote") drawBluenoteVinylBackdrop(ctx, w, h, dpr, nowMs);
      if (theme === "terracotta") drawTerracottaFilament(ctx, w, h, dpr);

      /* Chorus open aperture subtle side warmth (smoothly interpolated) */
      if (chorusAperture > 0.02) {
        var edgeR = w * 0.28;
        drawGlowAt(ctx, 0, h * 0.45, edgeR, pal.primary, chorusAperture * 0.10);
        drawGlowAt(ctx, w, h * 0.45, edgeR, pal.primary, chorusAperture * 0.10);
      }

      /* Crash landing horizontal bronze/gold shimmer across stage */
      if (crashSweep > 0.02) {
        var sweepY = h * 0.22;
        var cGrad = ctx.createLinearGradient(0, sweepY, w, sweepY);
        cGrad.addColorStop(0, rgbaStr(pal.brass, 0));
        cGrad.addColorStop(0.5, rgbaStr(pal.brass, crashSweep * 0.44));
        cGrad.addColorStop(1, rgbaStr(pal.brass, 0));
        ctx.fillStyle = cGrad;
        ctx.fillRect(0, 0, w, h * 0.34);
      }

      /* Outro farewell slow concentric brass resonance halo (1.45s acoustic B20 cymbal decay curve) */
      if (outroHalo.active) {
        var op = clamp(outroHalo.age / outroHalo.dur, 0, 1);
        var oAttack = clamp(outroHalo.age / 0.11, 0, 1);
        var oTail = Math.exp(-op * 2.85) * (1 - op);
        var oInv = oAttack * oTail;
        var oEaseR = 1 - Math.pow(1 - op, 2.1);
        var oRad = (0.055 + oEaseR * 0.43) * Math.min(w, h * 2.1);
        drawGlowAt(ctx, w * 0.5, h * 0.44, oRad * 1.18, outroHalo.rgb, oInv * 0.30);
        ctx.strokeStyle = rgbaStr(pal.brass, oInv * 0.72);
        ctx.lineWidth = (1.9 * oInv + 0.45) * dpr;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.44, oRad, 0, Math.PI * 2);
        ctx.stroke();
        /* Delicate inner bronze shimmer overtone ring */
        if (!reducedMotion && op > 0.04) {
          var oRad2 = (0.03 + oEaseR * 0.28) * Math.min(w, h * 2.1);
          ctx.strokeStyle = rgbaStr(pal.secondary, oInv * 0.34);
          ctx.lineWidth = (1.0 * oInv + 0.35) * dpr;
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.44, oRad2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      var layout = computeBeatLayout(spec, w, h, dpr);
      var swingInfo = getEffectiveSwingInfo(g);
      var curBeatIdx = (engine.isPlaying && state.step >= 0)
        ? (Math.floor(state.step / spec.spb) % spec.bpb)
        : -1;

      /* Kit Audition acoustic bloom (idle kit preview synchronized with engine.playKitAudition) */
      var audEnv = 0;
      if (auditionState.active && !engine.isPlaying) {
        var audP = clamp(auditionState.age / Math.max(0.12, auditionState.dur), 0, 1);
        var audAtk = clamp(auditionState.age / 0.028, 0, 1);
        audEnv = audAtk * Math.pow(1 - audP, 1.75);
        if (audEnv > 0.01) {
          drawGlowAt(ctx, w * 0.5, layout.centerY, layout.baseR * 2.9, auditionState.rgb, audEnv * 0.30);
        }
      }

      /* Connective subtle baseline behind beat nodes */
      ctx.strokeStyle = rgbaStr(pal.ink, 0.075);
      ctx.lineWidth = 1.1 * dpr;
      ctx.beginPath();
      ctx.moveTo(layout.xs[0], layout.centerY);
      ctx.lineTo(layout.xs[spec.bpb - 1], layout.centerY);
      ctx.stroke();

      /* Parabolic Gravity Impulse Arc (drawn cleanly behind/above active nodes) */
      if (engine.isPlaying && state.step >= 0) {
        var prog = computeBeatProgress(spec, swingInfo, nowMs);
        drawParabolicArc(ctx, layout, spec, prog, h, dpr, pal);
      }

      /* Ripples & Kit-Specific FX */
      drawRipples(ctx, w, h, dpr, dtSec, 0, 0, w, h);
      drawFxPool(ctx, w, h, dpr, dtSec, layout);

      /* Beat Nodes */
      var activeKit = (auditionState.active && !engine.isPlaying && auditionState.kit) ? auditionState.kit : kit;
      var midLo = Math.floor((spec.bpb - 1) / 2);
      var midHi = Math.floor(spec.bpb / 2);
      for (var fb = 0; fb < spec.bpb; fb += 1) {
        var isOne = fb === 0;
        var isAudCenter = audEnv > 0.02 && (fb === midLo || fb === midHi);
        var isLit = curBeatIdx === fb;
        var isLeader = spec.leaders.indexOf(fb) >= 0;
        var isBackbeat = spec.meter === "4/4" && (fb === 1 || fb === 3);
        var pulseBoost = isLit
          ? clamp(0.18 + state.kickPulse * 0.42 + state.snarePulse * 0.28 + state.rimPulse * 0.22, 0, 0.9)
          : (isAudCenter ? audEnv * 0.36 : 0);
        var outroDim = (engine.outroPending && engine.isPlaying && state.fillActive)
          ? clamp((fb / Math.max(1, spec.bpb)) * 0.45, 0, 0.45)
          : 0;

        drawFeelBeatNode(
          ctx, activeKit, theme, pal,
          layout.xs[fb], layout.ys[fb], layout.baseR,
          fb, isOne, isLeader, isBackbeat, isLit || (isAudCenter && audEnv > 0.42), pulseBoost, outroDim, dpr
        );

        /* 6/8 compound meter: 2 refined eighth-note sub-pips right of each main node (● · ·  ● · ·) */
        if (spec.isCompound68) {
          for (var sub = 1; sub <= 2; sub += 1) {
            var sx = layout.xs[fb] + layout.halfW * (sub === 1 ? 0.34 : 0.60);
            var targetStep = fb * 6 + sub * 2;
            var subLit = engine.isPlaying && (state.step === targetStep || state.step === targetStep + 1);
            if (subLit) drawGlowAt(ctx, sx, layout.ys[fb], 9 * dpr, pal.secondary, 0.35);
            ctx.fillStyle = subLit ? rgbaStr(pal.secondary, 0.92) : rgbaStr(pal.ink, 0.24);
            ctx.beginPath();
            ctx.arc(sx, layout.ys[fb], (subLit ? 3.8 : 2.8) * dpr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      /* Theme 3 (bluenote) Engine-True Swing Offbeat Pips */
      if (theme === "bluenote") {
        drawBluenoteSwingPips(ctx, layout, spec, swingInfo, dpr, pal);
      }

      /* Real-Signal Tension Filament + 16th Vernier Ticks + Odd-Meter Brackets */
      var railPad = Math.max(18 * dpr, w * 0.055);
      var railSpan = w - railPad * 2;
      var stringY = cssH < 135 ? (h * 0.71) : (h * 0.745);
      drawTensionFilament(ctx, activeKit, spec, layout, railPad, railSpan, stringY, w, dpr, nowMs, pal);

      /* Live Sync 4px inline Phase Micro-Scope centered along filament */
      drawLiveSyncMicroScope(ctx, w * 0.5, stringY, railSpan, dpr, pal);

      /* Idle Tap Tempo invitation OR active 4-tap progress pips (● ● ○ ○) */
      var tapAge = Math.max(0, nowMs - localTapLastMs);
      var tapActive = !engine.isPlaying && localTapTimes.length > 0 && tapAge < 2200;
      var promptY = h - 15.5 * dpr;
      if (tapActive) {
        var count = Math.min(4, localTapTimes.length);
        var pipGap = 11 * dpr;
        var pStartX = w * 0.5 - 1.5 * pipGap;
        for (var tp = 0; tp < 4; tp += 1) {
          var lit = tp < count;
          ctx.beginPath();
          ctx.arc(pStartX + tp * pipGap, promptY, 3.0 * dpr, 0, Math.PI * 2);
          if (lit) {
            ctx.fillStyle = rgbaStr(pal.primary, 0.95);
            ctx.fill();
          } else {
            ctx.strokeStyle = rgbaStr(pal.ink, 0.36);
            ctx.lineWidth = 1.1 * dpr;
            ctx.stroke();
          }
        }
      } else if (!engine.isPlaying) {
        ctx.font = "500 " + Math.round(10.5 * dpr) + "px " + FONT_SANS;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = rgbaStr(pal.ink, 0.36);
        var feelHint = getLang() === "en" ? "Tap anywhere here to set tempo" : "輕點這裡跟著拍子敲 4 下定速";
        ctx.fillText(feelHint, w * 0.5, promptY);
      }

      /* 5-Theme Bottom 4-6px Safe-Band Micro-Ritual */
      drawThemeBottomBand(ctx, theme, spec, railPad, railSpan, w, h, cssH, dpr, nowMs, dtSec, "feel");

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
        c.beginPath();
        c.ellipse(cx, cy, 5.4 * scale, 3.8 * scale, -0.35, 0, Math.PI * 2);
        c.stroke();
        var jPts = [[-3.6, -1.5], [0.5, -3.5], [3.9, -0.3]];
        for (var ji = 0; ji < jPts.length; ji += 1) {
          c.beginPath();
          c.arc(cx + jPts[ji][0] * scale, cy + jPts[ji][1] * scale, 1.0 * scale, 0, Math.PI * 2);
          c.fill();
        }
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

      var geom = getGridGeometry(cssW, cssH, theme);
      var padLeft = geom.padLeft * dpr;
      var padRight = geom.padRight * dpr;
      var topY = geom.topY * dpr;
      var botY = geom.botY * dpr;
      var innerW = geom.innerW * dpr;
      var innerH = geom.innerH * dpr;
      var steps = spec.steps;
      var colW = innerW / steps;
      var laneH = innerH / 4;

      /* Subtle kick breathing bloom (cached sprite, zero shadowBlur) */
      var bloomAmt = Math.min(0.18, state.kickPulse * 0.14 + state.crashPulse * 0.10);
      if (bloomAmt > 0.01) {
        drawGlowAt(ctx, padLeft + innerW * 0.5, botY, innerW * 0.45, pal.primary, bloomAmt);
      }

      /* Top 3px precision meter grouping strip */
      var stripY = 2.5 * dpr;
      var stripH = 3 * dpr;
      var hlAlpha = getMeterHighlightStrength(nowMs);
      if (theme === "field808") {
        drawField808Bar(ctx, spec, padLeft, innerW, stripY, stripH, dpr, nowMs, false);
      } else {
        /* Clean meter-grouped beat bar for non-808 themes */
        var accStep = 0;
        for (var sg = 0; sg < spec.stepGroups.length; sg += 1) {
          var gLen = spec.stepGroups[sg];
          var gx1 = padLeft + accStep * colW + 1 * dpr;
          var gw = gLen * colW - 2 * dpr;
          var isFirst = sg === 0;
          ctx.fillStyle = isFirst
            ? rgbaStr(pal.primary, 0.78)
            : rgbaStr(pal.ink, (sg % 2 === 0 ? 0.24 : 0.14) + hlAlpha * 0.45);
          roundRectPath(ctx, gx1, stripY, Math.max(2 * dpr, gw), stripH, 1.2 * dpr);
          ctx.fill();
          accStep += gLen;
        }
        if (hlAlpha > 0.02) {
          ctx.fillStyle = "rgba(232, 192, 104, " + (hlAlpha * 0.55).toFixed(3) + ")";
          ctx.fillRect(padLeft, stripY, innerW, stripH);
        }
      }

      /* Compact monospace beat ruler numbers (1  2  3  4 ...) right under top 3px bar */
      ctx.save();
      ctx.font = "600 " + Math.round(9 * dpr) + "px " + FONT_MONO;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (var bIdx = 0; bIdx < spec.bpb; bIdx += 1) {
        var stepOfBeat = Math.min(steps - 1, bIdx * spec.spb);
        var beatCx = padLeft + (stepOfBeat + 0.5) * colW;
        var isCurBeat = engine.isPlaying && state.step >= 0 && Math.floor(state.step / spec.spb) === bIdx;
        ctx.fillStyle = isCurBeat
          ? rgbaStr(pal.primary, 0.98)
          : (bIdx === 0 ? rgbaStr(pal.brass, 0.88) : rgbaStr(pal.ink, 0.44));
        ctx.fillText(String(bIdx + 1), beatCx, 12.2 * dpr);
      }
      ctx.restore();

      /* Live Sync micro-scope on top-right ruler when active */
      drawLiveSyncMicroScope(ctx, padLeft + innerW * 0.5, 12.2 * dpr, innerW, dpr, pal);

      /* 4% Alternating Beat-Bank Luminance Compartments + Odd-Meter Structural Dividers */
      var bankStart = 0;
      for (var bi = 0; bi < spec.stepGroups.length; bi += 1) {
        var bCount = spec.stepGroups[bi];
        var bx0 = padLeft + bankStart * colW;
        var bw = bCount * colW;
        if (bi % 2 === 0) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.038)";
          ctx.fillRect(bx0, topY, bw, innerH);
        } else {
          ctx.fillStyle = "rgba(0, 0, 0, 0.10)";
          ctx.fillRect(bx0, topY, bw, innerH);
        }
        bankStart += bCount;
      }

      /* Crisp beat hairlines & odd-meter 2px group split dividers (5/4 3+2, 7/8 2+2+3, 6/8 3+3) */
      for (var ds = 1; ds < steps; ds += 1) {
        var isSplitLine = spec.splitAfterStep.indexOf(ds - 1) >= 0;
        var isBeatLine = (ds % spec.spb) === 0;
        if (!isSplitLine && !isBeatLine) continue;
        var lx = padLeft + ds * colW;
        ctx.strokeStyle = isSplitLine
          ? rgbaStr(pal.brass, 0.34 + hlAlpha * 0.52)
          : "rgba(255, 255, 255, 0.065)";
        ctx.lineWidth = (isSplitLine ? 1.6 : 0.9) * dpr;
        ctx.beginPath();
        ctx.moveTo(lx, topY);
        ctx.lineTo(lx, botY);
        ctx.stroke();
      }

      var secKey = state.fillActive ? "fill" : (engine.section === "chorus" ? "chorus" : "verse");
      var bank = g ? g[secKey] : null;
      var isZhGrid = getLang() !== "en";
      var laneDefs = [
        { key: "hat",   label: isZhGrid ? "鈸" : "HAT", color: engine.topperMode ? [78, 227, 173] : pal.lanes.hat,   dimInTopper: false, pulse: state.hatPulse },
        { key: "rim",   label: isZhGrid ? "邊" : "RIM", color: engine.topperMode ? [122, 224, 186] : pal.lanes.rim,  dimInTopper: false, pulse: state.rimPulse },
        { key: "snare", label: isZhGrid ? "小" : "SNR", color: pal.lanes.snare, dimInTopper: true,  pulse: state.snarePulse },
        { key: "kick",  label: isZhGrid ? "大" : "KIK", color: pal.lanes.kick,  dimInTopper: true,  pulse: state.kickPulse }
      ];

      /* Tight narrow-screen slot margins when 5/4 (20 steps) runs on 360px phone */
      var isNarrow = colW < 17 * dpr;
      var gapX = isNarrow ? 1.6 * dpr : Math.min(3.2 * dpr, colW * 0.14);
      var gapY = Math.min(4.2 * dpr, laneH * 0.15);
      var slotW = Math.max(4 * dpr, colW - gapX * 2);
      var slotH = Math.max(12 * dpr, laneH - gapY * 2);
      var slotR = isNarrow ? 2.4 * dpr : Math.min(4.2 * dpr, slotW * 0.24);

      for (var li = 0; li < 4; li += 1) {
        var ld = laneDefs[li];
        var laneTop = topY + li * laneH;
        var ly = laneTop + laneH * 0.5;
        var userMuted = Boolean(engine.voiceMutes && engine.voiceMutes[ld.key]);
        var mutedLane = Boolean((engine.topperMode && ld.dimInTopper) || userMuted || (engine.breakMuted && engine.isPlaying));

        /* ---- Left Tactile 3D Preview Pad Button ---- */
        var press = padPress[li];
        var pSink = press * 1.2 * dpr;
        var pX = 3.5 * dpr;
        var pY = laneTop + 2.2 * dpr + pSink;
        var pW = padLeft - 8.5 * dpr;
        var pH = laneH - 4.4 * dpr;
        var pR = Math.min(5.5 * dpr, pH * 0.24);

        /* Recessed chassis shadow under pad */
        ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
        roundRectPath(ctx, pX, pY + 1.2 * dpr, pW, pH, pR);
        ctx.fill();

        /* Tactile keycap body */
        ctx.fillStyle = mutedLane
          ? "rgba(255, 255, 255, 0.03)"
          : (press > 0.05 ? rgbaStr(ld.color, 0.24) : "rgba(255, 255, 255, 0.075)");
        roundRectPath(ctx, pX, pY, pW, pH, pR);
        ctx.fill();

        /* Top 1px bevel highlight + crisp border */
        ctx.strokeStyle = press > 0.05
          ? rgbaStr(ld.color, 0.72)
          : (mutedLane ? "rgba(255, 255, 255, 0.05)" : "rgba(255, 255, 255, 0.13)");
        ctx.lineWidth = 1 * dpr;
        ctx.stroke();

        /* Mini status LED in top-right corner of pad */
        var ledLit = !mutedLane && (ld.pulse > 0.18 || press > 0.1);
        ctx.fillStyle = mutedLane
          ? "rgba(255, 255, 255, 0.10)"
          : rgbaStr(ld.color, ledLit ? 0.98 : 0.32);
        ctx.beginPath();
        ctx.arc(pX + pW - 4.2 * dpr, pY + 4.2 * dpr, 1.5 * dpr, 0, Math.PI * 2);
        ctx.fill();

        /* Compact drum icon + label */
        var iconScale = clamp(laneH / (34 * dpr), 0.62, 0.88) * dpr;
        var icoCol = mutedLane ? "rgba(242, 240, 236, 0.22)" : rgbaStr(pal.ink, 0.82);
        if (laneH >= 28 * dpr) {
          drawLaneIcon(ctx, ld.key, pX + pW * 0.46, pY + pH * 0.36, iconScale, icoCol, icoCol);
          ctx.font = "600 " + Math.round(clamp(8.5 * dpr, 7.5 * dpr, 9.5 * dpr)) + "px " + FONT_SANS;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = mutedLane ? "rgba(242, 240, 236, 0.22)" : rgbaStr(pal.ink, 0.66);
          ctx.fillText(ld.label, pX + pW * 0.48, pY + pH * 0.76);
        } else {
          /* Ultra-compact landscape height: crisp label centered */
          ctx.font = "700 " + Math.round(9 * dpr) + "px " + FONT_SANS;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = icoCol;
          ctx.fillText(ld.label, pX + pW * 0.48, pY + pH * 0.52);
        }

        /* ---- 4-Level Colorblind-Friendly Hardware Step Keycaps ---- */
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
          var isCurStep = engine.isPlaying && state.step === si;

          /* Recessed empty key-well housing (always drawn as hardware chassis cavity) */
          ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
          roundRectPath(ctx, sx, sy, slotW, slotH, slotR);
          ctx.fill();

          /* Subtle top inner shadow + bottom catchlight lip */
          ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
          ctx.lineWidth = 0.8 * dpr;
          ctx.stroke();

          /* Pick keycap color (field808 tints beat-bank accents cleanly while keeping lane identity) */
          var capRgb = (theme === "field808" && vel >= 0.85)
            ? getField808StepColor(spec, si)
            : ld.color;

          /* LEVEL 0: REST (vel <= 0.01) — Recessed empty well + tiny center dimple dot */
          if (vel <= 0.01) {
            ctx.fillStyle = mutedLane ? "rgba(255, 255, 255, 0.04)" : "rgba(255, 255, 255, 0.14)";
            ctx.beginPath();
            ctx.arc(cx, ly, 1.3 * dpr, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }

          var muteScale = mutedLane ? 0.24 : 1.0;
          var swell = (isCurStep && !mutedLane) ? 1.05 : 1.0;

          /* LEVEL 1: GHOST (0.01 < vel <= 0.44) — HOLLOW thin-frame outline keycap (88% height) */
          if (vel <= 0.44) {
            var gH = slotH * 0.88;
            var gW = slotW * 0.94;
            var gx = cx - gW * 0.5;
            var gy = sy + (slotH - gH) * 0.5;
            ctx.fillStyle = rgbaStr(capRgb, (isCurStep ? 0.24 : 0.10) * muteScale);
            roundRectPath(ctx, gx, gy, gW, gH, Math.max(2 * dpr, slotR - 0.5 * dpr));
            ctx.fill();

            ctx.strokeStyle = rgbaStr(capRgb, (isCurStep ? 0.98 : 0.72) * muteScale);
            ctx.lineWidth = Math.max(1.2 * dpr, 1.35 * dpr);
            ctx.stroke();

            /* Tiny center pin so Ghost is doubly distinguishable from Normal */
            ctx.fillStyle = rgbaStr(capRgb, (isCurStep ? 0.95 : 0.55) * muteScale);
            ctx.beginPath();
            ctx.arc(cx, ly, 1.35 * dpr, 0, Math.PI * 2);
            ctx.fill();
            continue;
          }

          /* LEVEL 2: NORMAL (0.44 < vel < 0.85) — 76% HEIGHT SOLID MATTE KEYCAP, ZERO WHITE TOP BAR! */
          if (vel < 0.85) {
            var nW = Math.min(colW - 1 * dpr, slotW * swell);
            var nH = Math.max(7 * dpr, slotH * 0.76 * swell);
            var nx = cx - nW * 0.5;
            var ny = sy + slotH - nH; /* Bottom-anchored inside well so 76% height clearly reads shorter than 96% Accent! */

            ctx.fillStyle = rgbaStr(capRgb, (isCurStep ? 0.90 : 0.68) * muteScale);
            roundRectPath(ctx, nx, ny, nW, nH, slotR);
            ctx.fill();

            /* Subtle matte bevel outline only — STRICTLY NO WHITE LED BAR on Normal! */
            ctx.strokeStyle = rgbaStr(capRgb, (isCurStep ? 0.96 : 0.34) * muteScale);
            ctx.lineWidth = 0.9 * dpr;
            ctx.stroke();
            continue;
          }

          /* LEVEL 3: ACCENT (vel >= 0.85) — 96% FULL-HEIGHT BRIGHT KEYCAP + PURE WHITE TOP LED CROWN BAR! */
          var aW = Math.min(colW - 0.8 * dpr, slotW * swell);
          var aH = Math.max(10 * dpr, slotH * 0.96 * swell);
          var ax = cx - aW * 0.5;
          var ay = sy + slotH - aH;

          if (!mutedLane) {
            drawGlowAt(ctx, cx, ly, Math.max(aW, aH) * 0.95, capRgb, isCurStep ? 0.42 : 0.22);
          }

          ctx.fillStyle = rgbaStr(capRgb, (isCurStep ? 1.0 : 0.94) * muteScale);
          roundRectPath(ctx, ax, ay, aW, aH, slotR);
          ctx.fill();

          /* Independent pure-white (#FFFFFF) top LED crown bar (strictly Accent-only!) */
          var pipInset = Math.max(1.4 * dpr, aW * 0.14);
          var pipW = Math.max(2.5 * dpr, aW - pipInset * 2);
          var pipH = Math.max(2.0 * dpr, Math.min(2.8 * dpr, aH * 0.14));
          ctx.fillStyle = mutedLane ? "rgba(255, 255, 255, 0.24)" : "#FFFFFF";
          roundRectPath(ctx, ax + pipInset, ay + 1.8 * dpr, pipW, pipH, pipH * 0.5);
          ctx.fill();
        }

        /* Muted / Topper / Break 45° subtle diagonal hatch across lane slots */
        if (mutedLane) {
          drawMutedHatch(ctx, padLeft, laneTop + 1 * dpr, innerW, laneH - 2 * dpr, dpr);
        }
      }

      /* Vertical Playhead Light-Guide Scanner (1.5px needle + 22px soft left wash) */
      if (engine.isPlaying && state.step >= 0) {
        var sinceStep = Math.max(0, nowMs - state.lastStepMs);
        var subFrac = Math.min(0.99, sinceStep / Math.max(40, state.stepDurMs));
        var playheadFrac = ((state.step + subFrac) % steps) / steps;
        var px = padLeft + playheadFrac * innerW;

        var trailW = 22 * dpr;
        var beamLeft = Math.max(padLeft, px - trailW);
        var beamGrad = ctx.createLinearGradient(px - trailW, 0, px + 3 * dpr, 0);
        beamGrad.addColorStop(0, rgbaStr(pal.primary, 0));
        beamGrad.addColorStop(0.84, rgbaStr(pal.primary, 0.16));
        beamGrad.addColorStop(1, rgbaStr(pal.primary, 0.04));
        ctx.fillStyle = beamGrad;
        ctx.fillRect(beamLeft, topY - 2 * dpr, Math.max(0, px + 3 * dpr - beamLeft), innerH + 4 * dpr);

        ctx.strokeStyle = rgbaStr(pal.primary, 0.92);
        ctx.lineWidth = (theme === "field808" ? 1.8 : 1.5) * dpr;
        ctx.beginPath();
        ctx.moveTo(px, topY - 2 * dpr);
        ctx.lineTo(px, botY + 2 * dpr);
        ctx.stroke();
      }

      /* Acoustic Ripples & idle Kit Audition FX inside Grid area */
      drawRipples(ctx, w, h, dpr, dtSec, padLeft, topY, innerW, innerH);
      if (auditionState.active && !engine.isPlaying) {
        drawFxPool(ctx, w, h, dpr, dtSec, null);
      }

      /* Bottom Safe-Band 5-Theme Micro-Ritual */
      drawThemeBottomBand(ctx, theme, spec, padLeft, innerW, w, h, cssH, dpr, nowMs, dtSec, "grid");

      /* Top-Right Safe Zone Letterpress Lock Stamp */
      drawLockStamp(ctx, w, dpr, nowMs, pal);
    }

    /* ------------------------------------------------------------------------
     * Main 60fps Animation Frame Loop (Auto-Sleeps to 0% CPU when Idle)
     * ------------------------------------------------------------------------ */
    function drawFrame(rafTs) {
      var nowMs = typeof rafTs === "number" && rafTs > 0 ? rafTs : performance.now();
      var dtSec = lastFrameMs > 0 ? clamp((nowMs - lastFrameMs) / 1000, 0.004, 0.05) : (1 / 60);
      lastFrameMs = nowMs;

      /* Decay frame-rate-independent pulse states (kit-aware acoustic sustain harmony) */
      var decay60 = dtSec * 60;
      var curKit = (auditionState.active && !engine.isPlaying && auditionState.kit) ? auditionState.kit : (engine.kit || "cajon");
      var kickDamp = curKit === "808" ? 0.90 : (curKit === "tape" ? 0.78 : (curKit === "zen" ? 0.89 : 0.86));
      state.kickPulse *= Math.pow(kickDamp, decay60);
      state.snarePulse *= Math.pow(curKit === "tape" ? 0.76 : 0.84, decay60);
      state.hatPulse *= Math.pow(0.82, decay60);
      state.rimPulse *= Math.pow(0.84, decay60);
      state.crashPulse *= Math.pow(0.93, decay60);
      tapeSquash *= Math.pow(0.70, decay60);
      tapDeflect *= Math.pow(0.84, decay60);
      crashSweep *= Math.pow(0.935, decay60);
      if (state.kickPulse < 0.004) state.kickPulse = 0;
      if (state.snarePulse < 0.004) state.snarePulse = 0;
      if (state.hatPulse < 0.004) state.hatPulse = 0;
      if (state.rimPulse < 0.004) state.rimPulse = 0;
      if (state.crashPulse < 0.004) state.crashPulse = 0;
      if (tapeSquash < 0.004) tapeSquash = 0;
      if (tapDeflect < 0.004) tapDeflect = 0;
      if (crashSweep < 0.004) crashSweep = 0;

      /* Advance all fixed-capacity pools & timers uniformly regardless of view mode or tab visibility */
      stepPools(dtSec);

      for (var pi = 0; pi < 4; pi += 1) {
        if (padPress[pi] > 0) {
          padPress[pi] = Math.max(0, padPress[pi] - dtSec * 7.5);
        }
      }

      /* Smooth Chorus vs Verse stage aperture (0.20s open / 0.34s gentle exhale) */
      var targetAperture = (engine.isPlaying && engine.section === "chorus") ? 1 : 0;
      var apTau = targetAperture > chorusAperture ? 0.20 : 0.34;
      chorusAperture += (targetAperture - chorusAperture) * (1 - Math.exp(-dtSec / apTau));
      if (Math.abs(chorusAperture - targetAperture) < 0.005) chorusAperture = targetAperture;

      /* Smooth Fill crescendo tension (0.14s build / 0.08s elastic release into Beat 1 crash) */
      var isFillNow = Boolean(engine.isPlaying && (state.fillActive || engine.fillPending || engine.fillAtHalfBar));
      var targetFill = isFillNow ? clamp((state.step + 1) / Math.max(1, state.totalSteps || 16), 0.12, 1.0) : 0;
      var fillTau = targetFill > fillTension ? 0.14 : 0.08;
      fillTension += (targetFill - fillTension) * (1 - Math.exp(-dtSec / fillTau));
      if (Math.abs(fillTension - targetFill) < 0.005) fillTension = targetFill;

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
              drawFeelStage(ctx, w, h, dim.cssH, dpr, nowMs, dtSec, theme, pal, kit, g, spec);
            }
          }
        }
      }

      /* Decide if another rAF frame is genuinely needed (0% CPU idle sleep guarantee!) */
      var hasActivePool = false;
      for (var rCheck = 0; rCheck < RIPPLE_CAP; rCheck += 1) {
        if (ripplePool[rCheck].active) { hasActivePool = true; break; }
      }
      if (!hasActivePool) {
        for (var fCheck = 0; fCheck < FX_CAP; fCheck += 1) {
          if (fxPool[fCheck].active) { hasActivePool = true; break; }
        }
      }
      var hasPadPress = padPress[0] > 0.005 || padPress[1] > 0.005 || padPress[2] > 0.005 || padPress[3] > 0.005;
      var hasTerracottaTail = theme === "terracotta" && (filamentState.level > 0.006 || Math.abs(filamentState.level - filamentState.target) > 0.006);
      var hasVuTail = theme === "console" && (vuState.display > 0.005 || vuState.peakHold > 0.005 || vuState.overloadGlow > 0.005);
      var hasBadgeTail = theme === "field808" && (segAnim.active || (segAnim.badgeText !== "" && Math.max(0, nowMs - segAnim.badgeStartMs) < segAnim.badgeDurMs));
      var hasTapExpiry = !engine.isPlaying && localTapTimes.length > 0 && Math.max(0, nowMs - localTapLastMs) < 2250;

      var stillAlive = isListening() || engine.isPlaying || hasActivePool || hasPadPress ||
        hasTerracottaTail || hasVuTail || hasBadgeTail || hasTapExpiry ||
        stampState.active || meterHighlight.active || outroHalo.active || auditionState.active ||
        state.kickPulse > 0.01 || state.snarePulse > 0.01 || state.hatPulse > 0.01 ||
        state.rimPulse > 0.01 || state.crashPulse > 0.01 ||
        tapeSquash > 0.01 || tapDeflect > 0.01 || crashSweep > 0.01 ||
        fillTension > 0.01 || Math.abs(chorusAperture - targetAperture) > 0.01;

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
    function bindCanvasInteraction() {
      var stageCanvas = document.getElementById("wave-canvas");
      if (!stageCanvas) return;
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
          tapDeflect = 0.95;
          tapDeflectNx = feelNx;
          spawnRipple(feelNx, feelNy, 0.92, pal.primary, { kit: engine.kit });
          if (typeof onFeelStageTap === "function") onFeelStageTap();
          ensureLoop();
          return;
        }

        /* Grid Mode: exact shared geometry matching drawGridStage() */
        var geom = getGridGeometry(cssW, cssH, theme);
        var ny = clamp((yCss - geom.topY) / geom.innerH, 0, 0.9999);
        var laneIdx = clamp(Math.floor(ny * 4), 0, 3);
        var lanes = [
          { key: "hat",   yFrac: 0.125, rgb: pal.lanes.hat },
          { key: "rim",   yFrac: 0.375, rgb: pal.lanes.rim },
          { key: "snare", yFrac: 0.625, rgb: pal.lanes.snare },
          { key: "kick",  yFrac: 0.875, rgb: pal.lanes.kick }
        ];
        var bestLane = lanes[laneIdx];

        /* Left tactile preview pad hit */
        if (xCss < geom.padLeft) {
          padPress[laneIdx] = 1.0;
          if (engine && typeof engine.previewVoice === "function") {
            engine.previewVoice(bestLane.key).catch(function () {});
          }
          spawnRipple(0.02, bestLane.yFrac, 0.82, bestLane.rgb, { kit: engine.kit });
          ensureLoop();
          return;
        }

        var grooves = getGrooves();
        var g = getSelectedGroove() || (grooves && grooves[0]) || null;
        var steps = (g && g.steps) ? g.steps : 16;
        var nx = clamp((xCss - geom.padLeft) / geom.innerW, 0, 0.999);
        var stepIdx = Math.floor(nx * steps);

        if (engine.fillActive) {
          if (engine && typeof engine.previewVoice === "function") {
            engine.previewVoice(bestLane.key).catch(function () {});
          }
          spawnRipple((stepIdx + 0.5) / steps, bestLane.yFrac, 0.72, bestLane.rgb, { kit: engine.kit });
          ensureLoop();
          return;
        }

        var newVel = engine.toggleStepOverride(bestLane.key, stepIdx);
        var cellNx = (stepIdx + 0.5) / steps;
        if (newVel > 0) {
          if (engine && typeof engine.previewVoice === "function") {
            engine.previewVoice(bestLane.key, newVel).catch(function () {});
          }
          spawnRipple(cellNx, bestLane.yFrac, 0.4 + newVel * 0.6, bestLane.rgb, { kit: engine.kit });
        } else {
          spawnRipple(cellNx, bestLane.yFrac, 0.32, [166, 159, 149], { kit: engine.kit });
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
      triggerKitAudition: triggerKitAudition
    };
  }

  global.PocketStageView = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
