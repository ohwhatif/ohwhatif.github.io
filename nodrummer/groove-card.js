/* ============================================================================
 * PocketGrooveCard — 7-Inch Vinyl Center Label & Rhythm Card Exporter
 * ============================================================================
 * Standalone, zero-dependency HTML5 Canvas 2D renderer & exporter for
 * OhWhatIf Pocket Drummer (NoDrummer).
 *
 * Strict CSP guarantees:
 *   - Zero external fonts (4-track system font stacks + tracked glyph layout)
 *   - Zero external images (deterministic Mulberry32 offscreen material grain)
 *   - Zero network requests, zero inline styles, data:/blob: local export only
 *
 * Public API (`window.PocketGrooveCard`):
 *   - buildCatNo(state, opts)
 *   - renderCard(canvas, state, opts)
 *   - exportCard(canvas, state, opts)
 *   - toPreviewDataUrl(canvas)
 * ============================================================================ */
(function (global) {
  "use strict";

  /* ---- Four-Track Local System Font Stacks (Zero External CDN) ---- */
  var FONT_UI =
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Hiragino Sans CNS", "Microsoft JhengHei UI", "Noto Sans TC", sans-serif';
  var FONT_DISPLAY =
    '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang TC", sans-serif';
  var FONT_MONO =
    'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
  var FONT_EDITORIAL =
    '"New York", "Iowan Old Style", Georgia, "Songti TC", "Noto Serif TC", "PMingLiU", serif';

  /* ---- Bilingual Copy & Fallback Metadata ---- */
  var BRAND_TAGLINE = {
    "zh-Hant": "敲四下，它就跟上你。",
    en: "Tap four times. It falls right into your pocket."
  };
  var BRAND_URL = "Pocket Drummer · ohwhatif.com/nodrummer";

  var KIT_LABELS = {
    "modern-pop": { "zh-Hant": "現代流行", en: "Modern Pop" },
    club:         { "zh-Hant": "現代舞曲", en: "Club / UKG" },
    indie:        { "zh-Hant": "獨立類比", en: "Indie Dry" },
    "808":        { "zh-Hant": "808 鼓機", en: "808 Kit" },
    folk:         { "zh-Hant": "原聲套鼓", en: "Studio Kit" },
    tape:         { "zh-Hant": "復古悶音", en: "Vintage Tape" },
    arena:        { "zh-Hant": "現場搖滾", en: "Arena Rock" },
    cajon:        { "zh-Hant": "木箱鼓",   en: "Cajon" },
    brush:        { "zh-Hant": "鼓刷",     en: "Brushes" },
    zen:          { "zh-Hant": "東方打擊", en: "Eastern Perc" }
  };

  /* Legacy theme ID migration (matches Conflict 7 of art director review) */
  var THEME_ALIAS = {
    calfskin: "calfskin",
    amber: "calfskin",
    field808: "field808",
    "808": "field808",
    bluenote: "bluenote",
    console: "console",
    emerald: "console",
    terracotta: "terracotta",
    burgundy: "terracotta"
  };

  /* TR-808 classic 4-step band palette */
  var TR808_COLORS = ["#EB4B34", "#F26D21", "#F0B429", "#EFECE4"];

  /* ---- 5 Theme Physical Center-Label Palettes (Corrected WCAG AA) ---- */
  var THEMES = {
    calfskin: {
      id: "calfskin",
      polarity: "light",
      sleeveBgTop: "#EFE9DD",
      sleeveBgBot: "#E6DEC9",
      sleeveLine: "rgba(26, 23, 20, 0.16)",
      sleeveHighlight: "rgba(255, 251, 245, 0.65)",
      vinylBase: "#181512",
      vinylMid: "#241F1A",
      vinylSheen: "rgba(245, 240, 230, 0.14)",
      vinylRim: "rgba(255, 248, 236, 0.16)",
      labelTop: "#F6F1E8",
      labelBot: "#ECE4D6",
      labelRule: "rgba(26, 23, 20, 0.15)",
      labelRuleLight: "rgba(255, 251, 245, 0.72)",
      ink: "#1A1714",
      inkMuted: "#564F45",
      inkFaint: "#5F574C",
      accent: "#A42F11",
      accentAlt: "#C96D24",
      accentInk: "#FFFBF5",
      ringGuide: "rgba(26, 23, 20, 0.08)",
      beatRay: "rgba(26, 23, 20, 0.11)",
      beatRayOne: "rgba(164, 47, 17, 0.34)",
      mutedTrack: "rgba(26, 23, 20, 0.12)",
      ghostBack: "#1A1714",
      kick: { normal: "#1A1714", accent: "#A42F11", accentRim: "#C96D24", ghost: "rgba(26, 23, 20, 0.34)" },
      snare: { normal: "#3E372F", accent: "#A42F11", highlight: "#FFFBF5", ghost: "rgba(86, 79, 69, 0.36)" },
      rim: { normal: "#8E521C", accent: "#A42F11", ghost: "rgba(142, 82, 28, 0.36)" },
      hat: { normal: "#564F45", accent: "#A42F11", ghost: "rgba(95, 87, 76, 0.36)" },
      collarStops: ["#E5C384", "#B38047", "#6B4723"],
      holeFill: "#E8E0D1",
      obiBg: "#F7F3EA",
      obiBorder: "rgba(26, 23, 20, 0.18)",
      obiRule: "rgba(26, 23, 20, 0.12)",
      obiStripe: "#A42F11",
      titleFont: FONT_UI,
      subFont: FONT_EDITORIAL,
      bpmFont: FONT_DISPLAY,
      markHole: "#D9AF6B"
    },

    field808: {
      id: "field808",
      polarity: "light",
      sleeveBgTop: "#ECEAE5",
      sleeveBgBot: "#E0DED7",
      sleeveLine: "rgba(20, 21, 23, 0.17)",
      sleeveHighlight: "rgba(255, 255, 255, 0.60)",
      vinylBase: "#141517",
      vinylMid: "#1E2024",
      vinylSheen: "rgba(244, 243, 239, 0.13)",
      vinylRim: "rgba(244, 243, 239, 0.16)",
      labelTop: "#ECEAE5",
      labelBot: "#E1DFD8",
      labelRule: "rgba(20, 21, 23, 0.16)",
      labelRuleLight: "rgba(255, 255, 255, 0.55)",
      ink: "#141517",
      inkMuted: "#4B4E54",
      inkFaint: "#50535B",
      accent: "#A6260C",
      accentAlt: "#F26D21",
      accentInk: "#FFFFFF",
      ringGuide: "rgba(20, 21, 23, 0.08)",
      beatRay: "rgba(20, 21, 23, 0.11)",
      beatRayOne: "rgba(166, 38, 12, 0.34)",
      mutedTrack: "rgba(20, 21, 23, 0.12)",
      ghostBack: "#141517",
      kick: { normal: "#141517", accent: "#A6260C", accentRim: "#F26D21", ghost: "rgba(20, 21, 23, 0.34)" },
      snare: { normal: "#33363C", accent: "#EB4B34", highlight: "#FFFFFF", ghost: "rgba(75, 78, 84, 0.36)" },
      rim: { normal: "#B85614", accent: "#A6260C", ghost: "rgba(75, 78, 84, 0.38)" },
      hat: { normal: "#4B4E54", accent: "#A6260C", ghost: "rgba(80, 83, 91, 0.36)" },
      collarStops: ["#DCDAD4", "#92959B", "#474A50"],
      holeFill: "#E3E1DA",
      obiBg: "#F2F1EC",
      obiBorder: "rgba(20, 21, 23, 0.20)",
      obiRule: "rgba(20, 21, 23, 0.13)",
      obiStripe: "#A6260C",
      titleFont: FONT_DISPLAY,
      subFont: FONT_MONO,
      bpmFont: FONT_MONO,
      markHole: "#F0B429"
    },

    bluenote: {
      id: "bluenote",
      polarity: "dark",
      sleeveBgTop: "#0F1829",
      sleeveBgBot: "#09101C",
      sleeveLine: "rgba(214, 228, 255, 0.16)",
      sleeveHighlight: "rgba(237, 242, 250, 0.08)",
      vinylBase: "#060B14",
      vinylMid: "#0E1728",
      vinylSheen: "rgba(224, 172, 72, 0.15)",
      vinylRim: "rgba(214, 228, 255, 0.15)",
      labelTop: "#17243B",
      labelBot: "#0D1524",
      labelRule: "rgba(224, 172, 72, 0.28)",
      labelRuleLight: "rgba(237, 242, 250, 0.10)",
      ink: "#EDF2FA",
      inkMuted: "#9AACC8",
      inkFaint: "#8AA0C0",
      accent: "#E0AC48",
      accentAlt: "#E8B95E",
      accentInk: "#130E05",
      ringGuide: "rgba(214, 228, 255, 0.08)",
      beatRay: "rgba(214, 228, 255, 0.10)",
      beatRayOne: "rgba(232, 185, 94, 0.38)",
      mutedTrack: "rgba(237, 242, 250, 0.12)",
      ghostBack: "#EDF2FA",
      kick: { normal: "#C49134", accent: "#E8B95E", accentRim: "#FFF2CE", ghost: "rgba(224, 172, 72, 0.36)" },
      snare: { normal: "#B2C7E4", accent: "#E8B95E", highlight: "#FFF8E4", ghost: "rgba(154, 172, 200, 0.38)" },
      rim: { normal: "#E0AC48", accent: "#F5D07A", ghost: "rgba(224, 172, 72, 0.36)" },
      hat: { normal: "#9AACC8", accent: "#E8B95E", ghost: "rgba(138, 160, 192, 0.36)" },
      collarStops: ["#F3CE78", "#C89235", "#684814"],
      holeFill: "#0A111E",
      obiBg: "#131F33",
      obiBorder: "rgba(224, 172, 72, 0.34)",
      obiRule: "rgba(214, 228, 255, 0.13)",
      obiStripe: "#E0AC48",
      titleFont: FONT_DISPLAY,
      subFont: FONT_EDITORIAL,
      bpmFont: FONT_DISPLAY,
      markHole: "#0D1524"
    },

    console: {
      id: "console",
      polarity: "dark",
      sleeveBgTop: "#101B18",
      sleeveBgBot: "#0A1210",
      sleeveLine: "rgba(232, 213, 163, 0.20)",
      sleeveHighlight: "rgba(234, 242, 238, 0.07)",
      vinylBase: "#070D0B",
      vinylMid: "#0E1A16",
      vinylSheen: "rgba(63, 214, 160, 0.12)",
      vinylRim: "rgba(232, 213, 163, 0.16)",
      labelTop: "#172621",
      labelBot: "#0E1815",
      labelRule: "rgba(232, 213, 163, 0.30)",
      labelRuleLight: "rgba(63, 214, 160, 0.14)",
      ink: "#EAF2EE",
      inkMuted: "#94ADA3",
      inkFaint: "#87A397",
      accent: "#3FD6A0",
      accentAlt: "#E8DFC8",
      accentInk: "#071A13",
      ringGuide: "rgba(232, 213, 163, 0.08)",
      beatRay: "rgba(232, 213, 163, 0.11)",
      beatRayOne: "rgba(63, 214, 160, 0.40)",
      mutedTrack: "rgba(234, 242, 238, 0.12)",
      ghostBack: "#E8DFC8",
      kick: { normal: "#2EB082", accent: "#4EE3AD", accentRim: "#E8DFC8", ghost: "rgba(63, 214, 160, 0.36)" },
      snare: { normal: "#D5CAB0", accent: "#4EE3AD", highlight: "#FFFDF5", ghost: "rgba(232, 223, 200, 0.36)" },
      rim: { normal: "#E8D5A3", accent: "#4EE3AD", ghost: "rgba(232, 213, 163, 0.36)" },
      hat: { normal: "#87A397", accent: "#3FD6A0", ghost: "rgba(135, 163, 151, 0.36)" },
      collarStops: ["#EFE1BC", "#B59C68", "#5B4D30"],
      holeFill: "#0B1311",
      obiBg: "#14211D",
      obiBorder: "rgba(232, 213, 163, 0.32)",
      obiRule: "rgba(232, 213, 163, 0.16)",
      obiStripe: "#3FD6A0",
      titleFont: FONT_UI,
      subFont: FONT_MONO,
      bpmFont: FONT_MONO,
      markHole: "#0E1815"
    },

    terracotta: {
      id: "terracotta",
      polarity: "dark",
      sleeveBgTop: "#1A1310",
      sleeveBgBot: "#110C0A",
      sleeveLine: "rgba(245, 236, 224, 0.16)",
      sleeveHighlight: "rgba(245, 134, 73, 0.10)",
      vinylBase: "#0C0806",
      vinylMid: "#18110D",
      vinylSheen: "rgba(245, 134, 73, 0.14)",
      vinylRim: "rgba(245, 236, 224, 0.15)",
      labelTop: "#251C17",
      labelBot: "#17110E",
      labelRule: "rgba(245, 236, 224, 0.18)",
      labelRuleLight: "rgba(245, 134, 73, 0.18)",
      ink: "#F5ECE0",
      inkMuted: "#B7A394",
      inkFaint: "#AA9585",
      accent: "#E86A3B",
      accentAlt: "#F58649",
      accentInk: "#180C06",
      ringGuide: "rgba(245, 236, 224, 0.08)",
      beatRay: "rgba(245, 236, 224, 0.10)",
      beatRayOne: "rgba(245, 134, 73, 0.42)",
      mutedTrack: "rgba(245, 236, 224, 0.12)",
      ghostBack: "#F5ECE0",
      kick: { normal: "#C4542B", accent: "#F58649", accentRim: "#F5ECE0", ghost: "rgba(232, 106, 59, 0.36)" },
      snare: { normal: "#DECBB8", accent: "#F58649", highlight: "#FFF7EE", ghost: "rgba(183, 163, 148, 0.38)" },
      rim: { normal: "#E8925A", accent: "#F5A45B", ghost: "rgba(232, 146, 90, 0.36)" },
      hat: { normal: "#B7A394", accent: "#E86A3B", ghost: "rgba(170, 149, 133, 0.36)" },
      collarStops: ["#E69F71", "#A35832", "#4C2512"],
      holeFill: "#120D0A",
      obiBg: "#1F1713",
      obiBorder: "rgba(245, 134, 73, 0.30)",
      obiRule: "rgba(245, 236, 224, 0.13)",
      obiStripe: "#E86A3B",
      titleFont: FONT_EDITORIAL,
      subFont: FONT_EDITORIAL,
      bpmFont: FONT_DISPLAY,
      markHole: "#17110E"
    }
  };

  /* ---- Deterministic Math, Hash & PRNG Utilities ---- */
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function imul32(a, b) {
    if (Math.imul) return Math.imul(a, b);
    var ah = (a >>> 16) & 0xffff;
    var al = a & 0xffff;
    var bh = (b >>> 16) & 0xffff;
    var bl = b & 0xffff;
    return (al * bl + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
  }

  /* Pure 32-bit FNV-1a hash */
  function fnv1a32(str) {
    var h = 0x811c9dc5;
    var s = String(str || "");
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = imul32(h, 0x01000193);
    }
    return h >>> 0;
  }

  /* Deterministic 3-char uppercase Base36 code from FNV-1a 32-bit digest */
  function fnv1aBase36Code(str) {
    var h = fnv1a32(str);
    var mixed = (h ^ (h >>> 16)) >>> 0;
    var code = (mixed % 46656).toString(36).toUpperCase();
    while (code.length < 3) code = "0" + code;
    return code;
  }

  /* Mulberry32 deterministic PRNG for procedural paper/metal/lacquer grain */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = imul32(a ^ (a >>> 15), 1 | a);
      t = (t + imul32(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pad3(n) {
    var v = Math.max(0, Math.min(999, Math.round(n)));
    return v < 10 ? "00" + v : (v < 100 ? "0" + v : String(v));
  }

  function normalizeThemeId(raw) {
    if (!raw || typeof raw !== "string") return "calfskin";
    return THEME_ALIAS[raw.toLowerCase()] || "calfskin";
  }

  function normalizeSide(state, opts) {
    var raw = (opts && opts.side) || (state && (state.side || state.section)) || "verse";
    var s = String(raw).toLowerCase();
    return (s === "chorus" || s === "b" || s === "sideb") ? "chorus" : "verse";
  }

  function normalizeLang(state, opts) {
    var raw = (opts && opts.lang) || (state && state.lang) || "zh-Hant";
    return raw === "en" ? "en" : "zh-Hant";
  }

  function getNumericBpm(state) {
    var raw = state && state.bpm;
    if (raw !== null && raw !== undefined && raw !== "" && typeof raw !== "boolean") {
      var n = Number(raw);
      if (isFinite(n) && n > 0) return n;
    }
    return 96;
  }

  function getMeterString(state) {
    var m = (state && state.groove && state.groove.meter) || (state && state.meter) || "4/4";
    return String(m);
  }

  function getMeterCode(meterStr) {
    var digits = String(meterStr || "4/4").replace(/[^0-9]/g, "");
    if (digits.length >= 2) return digits.slice(0, 2);
    return "44";
  }

  function isTakeFive1959(state) {
    if (!state || !state.groove || state.groove.id !== "take-five-54") return false;
    var bpm = getNumericBpm(state);
    return Math.abs(bpm - 174) <= 1;
  }

  function getEffectiveSwing(state) {
    var g = state && state.groove;
    var steps = (g && g.steps) || 16;
    if (steps !== 16 && steps !== 20) return 0;
    var sw = (state && typeof state.swing === "number" && isFinite(state.swing))
      ? state.swing
      : ((g && typeof g.swing === "number" && isFinite(g.swing)) ? g.swing : 0);
    return clamp(sw, 0, 0.45);
  }

  function getEffectiveSwingMode(state) {
    var m = (state && state.swingMode) || (state && state.groove && state.groove.swingMode) || "8th";
    return m === "16th" ? "16th" : "8th";
  }

  function getGrooveTitle(groove, lang) {
    if (!groove) return lang === "en" ? "Pocket Groove" : "隨身律動";
    if (typeof groove.name === "string") return groove.name;
    if (groove.name && typeof groove.name === "object") {
      return groove.name[lang] || groove.name["zh-Hant"] || groove.name.en || groove.id || "";
    }
    return groove.id || "";
  }

  function getGrooveTag(groove, lang) {
    if (!groove || !groove.tag) return "";
    if (typeof groove.tag === "string") return groove.tag;
    return groove.tag[lang] || groove.tag["zh-Hant"] || groove.tag.en || "";
  }

  function getKitDisplayLabel(state, lang) {
    if (state && typeof state.kitLabel === "string" && state.kitLabel.trim()) {
      return state.kitLabel.trim();
    }
    var k = (state && state.kit) || (state && state.groove && state.groove.defaultKit) || "modern-pop";
    if (global.PocketI18n && typeof global.PocketI18n.getKitLabel === "function" && global.PocketI18n.KIT_META && global.PocketI18n.KIT_META[k]) {
      return global.PocketI18n.getKitLabel(k, lang);
    }
    var entry = KIT_LABELS[k] || KIT_LABELS["modern-pop"] || KIT_LABELS.cajon;
    return entry[lang] || entry["zh-Hant"];
  }

  function readRawStepVel(state, secKey, lane, stepIdx) {
    if (state && typeof state.getStepVel === "function") {
      var v = state.getStepVel(secKey, lane, stepIdx);
      return (typeof v === "number" && isFinite(v)) ? clamp(v, 0, 1) : 0;
    }
    var g = state && state.groove;
    var bank = g && g[secKey];
    var arr = bank && bank[lane];
    if (!arr || stepIdx < 0 || stepIdx >= arr.length) return 0;
    var val = Number(arr[stepIdx]);
    return isFinite(val) ? clamp(val, 0, 1) : 0;
  }

  /* Match drum-engine.js topperMode acoustics faithfully */
  function getMusicalStepVel(state, secKey, lane, stepIdx, steps) {
    var mutes = (state && state.voiceMutes) || {};
    var topper = Boolean(state && state.topperMode);
    if (mutes[lane]) return 0;
    if (topper) {
      if (lane === "kick" || lane === "snare") return 0;
      if (lane === "rim") {
        var r = readRawStepVel(state, secKey, "rim", stepIdx);
        var sn = readRawStepVel(state, secKey, "snare", stepIdx);
        return sn > 0 ? Math.max(r, Math.min(0.88, sn * 0.62)) : r;
      }
      if (lane === "hat") {
        var h = readRawStepVel(state, secKey, "hat", stepIdx);
        if (h > 0) return Math.min(1.0, h * 1.18);
        if (stepIdx % 2 === 0) {
          var isBackbeat = (steps === 16 && (stepIdx === 4 || stepIdx === 12)) || (steps === 12 && stepIdx === 6);
          return isBackbeat ? 0.34 : 0.22;
        }
        return 0;
      }
    }
    return readRawStepVel(state, secKey, lane, stepIdx);
  }

  function isLaneSilenced(state, lane) {
    var mutes = (state && state.voiceMutes) || {};
    if (mutes[lane]) return true;
    if (state && state.topperMode && (lane === "kick" || lane === "snare")) return true;
    return false;
  }

  /* 4-tier velocity classification (0=rest, 1=ghost, 2=normal, 3=accent >=0.85) */
  function velTier(v) {
    if (v <= 0.02) return 0;
    if (v <= 0.36) return 1;
    if (v < 0.85) return 2;
    return 3;
  }

  /* Fallback deterministic edit fingerprint if caller sets hasEdits without editHashInput */
  function buildFallbackEditHashInput(state) {
    var g = (state && state.groove) || {};
    var gid = g.id || "custom";
    var kit = (state && state.kit) || g.defaultKit || "cajon";
    var swPct = Math.round(getEffectiveSwing(state) * 100);
    if (state && state.stepOverrides && global.PocketStorage && typeof global.PocketStorage.encodeOverrides === "function") {
      return gid + "|" + kit + "|" + swPct + "|" + global.PocketStorage.encodeOverrides(gid, state.stepOverrides);
    }
    var steps = g.steps || 16;
    var lanes = ["kick", "snare", "rim", "hat"];
    var secs = ["verse", "chorus"];
    var buf = [];
    for (var si = 0; si < secs.length; si += 1) {
      for (var li = 0; li < lanes.length; li += 1) {
        var row = "";
        for (var st = 0; st < steps; st += 1) {
          row += String(velTier(readRawStepVel(state, secs[si], lanes[li], st)));
        }
        buf.push(row);
      }
    }
    return gid + "|" + kit + "|" + swPct + "|" + buf.join(",");
  }

  /* ---- Public API 1: Deterministic Pressing Catalog Number ---- */
  function buildCatNo(state, opts) {
    var st = state || {};
    var bpmNum = getNumericBpm(st);
    var bpm3 = pad3(bpmNum);
    var meter2 = getMeterCode(getMeterString(st));
    var sideLetter = normalizeSide(st, opts) === "chorus" ? "B" : "A";
    var cat = "OWI-" + bpm3 + "-" + meter2 + sideLetter;

    if (st.hasEdits) {
      var hashSrc = (typeof st.editHashInput === "string" && st.editHashInput.length > 0)
        ? st.editHashInput
        : buildFallbackEditHashInput(st);
      cat += "·" + fnv1aBase36Code(hashSrc);
    }

    if (isTakeFive1959(st)) {
      cat += "·1959";
    }

    return cat;
  }

  /* ---- Swing-Faithful Polar Step Angles (100% drum-engine.js Parity) ---- */
  function computeStepGeometry(steps, swing, swingMode) {
    var n = Math.max(4, steps || 16);
    var durUnits = [];
    var totalUnits = 0;
    var applySwing = swing > 0 && (n === 16 || n === 20);

    for (var i = 0; i < n; i += 1) {
      var u = 1.0;
      if (applySwing) {
        if (swingMode === "16th") {
          /* Matches drum-engine.js: even * (1 + 0.55s), odd * (1 - 0.55s) => odd lands at 0.5 + 0.275s */
          u = (i % 2 === 0) ? (1 + swing * 0.55) : (1 - swing * 0.55);
        } else {
          /* Matches drum-engine.js: pos 0,1 * (1 + 0.5s), pos 2,3 * (1 - 0.5s) => offbeat 8th lands at 0.5 + 0.25s */
          var pos = i % 4;
          u = (pos === 0 || pos === 1) ? (1 + swing * 0.5) : (1 - swing * 0.5);
        }
      }
      durUnits.push(u);
      totalUnits += u;
    }

    var angles = [];
    var spans = [];
    var accum = 0;
    var twoPi = Math.PI * 2;
    for (var j = 0; j < n; j += 1) {
      angles.push(-Math.PI / 2 + (accum / totalUnits) * twoPi);
      spans.push((durUnits[j] / totalUnits) * twoPi);
      accum += durUnits[j];
    }

    /* Local safe symmetric span around each onset so arcs never collide even at 45% swing */
    var safeSpans = [];
    for (var k = 0; k < n; k += 1) {
      var prevSpan = spans[(k - 1 + n) % n];
      var nextSpan = spans[k];
      safeSpans.push(Math.min(prevSpan, nextSpan));
    }

    return {
      steps: n,
      angles: angles,
      spans: spans,
      safeSpans: safeSpans
    };
  }

  /* ---- Canvas Drawing Primitives (No shadowBlur, Safari-safe) ---- */
  function roundedRectPath(ctx, x, y, w, h, r) {
    var rr = Math.max(0, Math.min(r || 0, Math.min(w, h) * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }

  function splitChars(str) {
    var s = String(str === null || str === undefined ? "" : str);
    return typeof Array.from === "function" ? Array.from(s) : s.split("");
  }

  function measureTrackedText(ctx, str, trackingPx) {
    var chars = splitChars(str);
    if (!chars.length) return 0;
    var tr = trackingPx || 0;
    var total = 0;
    for (var i = 0; i < chars.length; i += 1) {
      total += ctx.measureText(chars[i]).width;
      if (i < chars.length - 1) total += tr;
    }
    return total;
  }

  /* Precision letter-spacing renderer for silkscreen caps & zh-Hant breathing room */
  function fillTrackedText(ctx, str, x, y, trackingPx, align) {
    var chars = splitChars(str);
    if (!chars.length) return 0;
    var tr = trackingPx || 0;
    var effAlign = align || ctx.textAlign || "left";
    var totalW = measureTrackedText(ctx, str, tr);
    var startX = x;
    if (effAlign === "center") startX = x - totalW * 0.5;
    else if (effAlign === "right" || effAlign === "end") startX = x - totalW;

    var prevAlign = ctx.textAlign;
    ctx.textAlign = "left";
    var cursor = startX;
    for (var i = 0; i < chars.length; i += 1) {
      ctx.fillText(chars[i], cursor, y);
      cursor += ctx.measureText(chars[i]).width + tr;
    }
    ctx.textAlign = prevAlign;
    return totalW;
  }

  function fitTrackedFont(ctx, text, maxSize, minSize, maxWidth, weight, family, trackingRatio) {
    var sz = maxSize;
    while (sz > minSize) {
      ctx.font = weight + " " + sz + "px " + family;
      var w = measureTrackedText(ctx, text, sz * trackingRatio);
      if (w <= maxWidth) break;
      sz -= 1;
    }
    ctx.font = weight + " " + sz + "px " + family;
    return sz;
  }

  /* ---- Procedural Offscreen Micro-Grain Material Tile (Mulberry32) ---- */
  function createOffscreenTile(size) {
    try {
      if (typeof document !== "undefined" && document.createElement) {
        var c = document.createElement("canvas");
        c.width = size;
        c.height = size;
        return c;
      }
      if (typeof OffscreenCanvas !== "undefined") {
        return new OffscreenCanvas(size, size);
      }
    } catch (_) {}
    return null;
  }

  function createMaterialPattern(ctx, themeId, seed) {
    if (!ctx || typeof ctx.createPattern !== "function") return null;
    var tile = createOffscreenTile(128);
    if (!tile) return null;
    var tctx = tile.getContext("2d");
    if (!tctx) return null;

    var rng = mulberry32(seed);
    var S = 128;
    tctx.clearRect(0, 0, S, S);

    if (themeId === "calfskin") {
      /* Unbleached cotton rag paper specks & micro-fibers */
      for (var i = 0; i < 620; i += 1) {
        var x = rng() * S;
        var y = rng() * S;
        var dark = rng() < 0.62;
        tctx.fillStyle = dark
          ? "rgba(86, 70, 52, " + (0.018 + rng() * 0.032).toFixed(3) + ")"
          : "rgba(255, 252, 244, " + (0.04 + rng() * 0.05).toFixed(3) + ")";
        tctx.fillRect(x, y, 1 + rng() * 1.4, 1 + rng() * 1.4);
      }
      tctx.lineWidth = 0.7;
      for (var f = 0; f < 46; f += 1) {
        var fx = rng() * S;
        var fy = rng() * S;
        var ang = rng() * Math.PI * 2;
        var len = 3 + rng() * 8;
        tctx.strokeStyle = "rgba(96, 78, 56, " + (0.022 + rng() * 0.032).toFixed(3) + ")";
        tctx.beginPath();
        tctx.moveTo(fx, fy);
        tctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
        tctx.stroke();
      }
    } else if (themeId === "field808") {
      /* Sandblasted anodized aluminum micro-beads & crisp fine brushing */
      for (var a = 0; a < 760; a += 1) {
        var ax = rng() * S;
        var ay = rng() * S;
        var light = rng() < 0.5;
        tctx.fillStyle = light
          ? "rgba(255, 255, 255, " + (0.035 + rng() * 0.045).toFixed(3) + ")"
          : "rgba(20, 21, 23, " + (0.016 + rng() * 0.028).toFixed(3) + ")";
        tctx.fillRect(ax, ay, 1.2, 1.2);
      }
      for (var b = 0; b < 32; b += 1) {
        var by = rng() * S;
        tctx.fillStyle = "rgba(20, 21, 23, " + (0.010 + rng() * 0.015).toFixed(3) + ")";
        tctx.fillRect(0, by, S, 0.7);
      }
    } else if (themeId === "console") {
      /* British studio console hammer-tone pine lacquer mottle */
      for (var c = 0; c < 48; c += 1) {
        var cx = rng() * S;
        var cy = rng() * S;
        var cr = 4 + rng() * 10;
        var g = tctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
        g.addColorStop(0, "rgba(232, 213, 163, 0.028)");
        g.addColorStop(1, "rgba(10, 18, 16, 0)");
        tctx.fillStyle = g;
        tctx.beginPath();
        tctx.arc(cx, cy, cr, 0, Math.PI * 2);
        tctx.fill();
      }
      for (var m = 0; m < 480; m += 1) {
        tctx.fillStyle = rng() < 0.5
          ? "rgba(232, 223, 200, 0.028)"
          : "rgba(0, 0, 0, 0.045)";
        tctx.fillRect(rng() * S, rng() * S, 1.2, 1.2);
      }
    } else if (themeId === "terracotta") {
      /* Roasted walnut micro woodgrain pores & warm charcoal stipple */
      tctx.lineWidth = 0.85;
      for (var w = 0; w < 38; w += 1) {
        var wy = (w / 38) * S + (rng() - 0.5) * 2.5;
        tctx.strokeStyle = rng() < 0.55
          ? "rgba(245, 210, 178, " + (0.018 + rng() * 0.022).toFixed(3) + ")"
          : "rgba(0, 0, 0, " + (0.04 + rng() * 0.04).toFixed(3) + ")";
        tctx.beginPath();
        tctx.moveTo(0, wy);
        tctx.bezierCurveTo(S * 0.33, wy + (rng() - 0.5) * 3.2, S * 0.66, wy + (rng() - 0.5) * 3.2, S, wy);
        tctx.stroke();
      }
      for (var t = 0; t < 440; t += 1) {
        tctx.fillStyle = rng() < 0.45
          ? "rgba(245, 180, 130, 0.024)"
          : "rgba(0, 0, 0, 0.04)";
        tctx.fillRect(rng() * S, rng() * S, 1.3, 1.1);
      }
    } else {
      /* bluenote: fine midnight sleeve stipple */
      for (var n = 0; n < 560; n += 1) {
        tctx.fillStyle = rng() < 0.52
          ? "rgba(214, 228, 255, " + (0.016 + rng() * 0.024).toFixed(3) + ")"
          : "rgba(0, 0, 0, " + (0.032 + rng() * 0.04).toFixed(3) + ")";
        tctx.fillRect(rng() * S, rng() * S, 1.2, 1.2);
      }
    }

    try {
      return ctx.createPattern(tile, "repeat");
    } catch (_) {
      return null;
    }
  }

  /* ---- Direction C《四拍聲紋印》Minimal 4-Beat Geometric Brand Emblem ---- */
  function drawQuartetMark(ctx, x, y, scale, pal, bgFill) {
    var u = scale || 1;
    var span = 62 * u;
    var p1 = x + 9 * u;
    var p2 = x + 28 * u;
    var p3 = x + 44 * u;
    var p4 = x + 57 * u;

    ctx.save();
    /* Hairline horizontal reference axis */
    ctx.strokeStyle = pal.polarity === "light" ? "rgba(26, 23, 20, 0.34)" : "rgba(245, 240, 230, 0.34)";
    ctx.lineWidth = Math.max(1, 1.35 * u);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + span, y);
    ctx.stroke();

    /* Beat 1: Strong accent disc with turned brass/contrast center spindle hole */
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(p1, y, 8.6 * u, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.markHole || pal.accentAlt;
    ctx.beginPath();
    ctx.arc(p1, y, 3.0 * u, 0, Math.PI * 2);
    ctx.fill();

    /* Beat 2: Solid primary-ink disc */
    ctx.fillStyle = pal.ink;
    ctx.beginPath();
    ctx.arc(p2, y, 5.8 * u, 0, Math.PI * 2);
    ctx.fill();

    /* Beat 3: Hollow open-hat ring (punched cleanly with local background) */
    ctx.fillStyle = bgFill || pal.sleeveBgTop;
    ctx.beginPath();
    ctx.arc(p3, y, 4.7 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = Math.max(1.2, 1.85 * u);
    ctx.beginPath();
    ctx.arc(p3, y, 4.7 * u, 0, Math.PI * 2);
    ctx.stroke();

    /* Beat 4: Micro ghost dot */
    ctx.fillStyle = pal.inkMuted;
    ctx.beginPath();
    ctx.arc(p4, y, 2.8 * u, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return span;
  }

  /* ---- Matte Outer Record Sleeve Backdrop ---- */
  function drawSleeveBackground(ctx, W, H, pal, grainPattern, format) {
    var grad = ctx.createLinearGradient(0, 0, W * 0.25, H);
    grad.addColorStop(0, pal.sleeveBgTop);
    grad.addColorStop(1, pal.sleeveBgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    /* Subtle radial studio vignette on outer sleeve */
    var vig = ctx.createRadialGradient(W * 0.5, H * 0.44, W * 0.18, W * 0.5, H * 0.48, Math.max(W, H) * 0.78);
    vig.addColorStop(0, pal.polarity === "light" ? "rgba(255, 253, 248, 0.24)" : "rgba(255, 255, 255, 0.04)");
    vig.addColorStop(1, pal.polarity === "light" ? "rgba(26, 23, 20, 0.07)" : "rgba(0, 0, 0, 0.28)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    if (grainPattern) {
      ctx.save();
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    /* Fine debossed outer sleeve crease frame */
    if (format === "square") {
      var pad = 28;
      ctx.save();
      roundedRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 10);
      ctx.strokeStyle = pal.sleeveLine;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      /* Subtle light catch on bottom-right deboss crease */
      roundedRectPath(ctx, pad + 1, pad + 1, W - pad * 2 - 2, H - pad * 2 - 2, 9);
      ctx.strokeStyle = pal.sleeveHighlight;
      ctx.lineWidth = 0.75;
      ctx.stroke();

      /* Swiss structural corner ticks for field808 or master ticks for console */
      if (pal.id === "field808" || pal.id === "console") {
        var tick = 10;
        ctx.strokeStyle = pal.id === "console" ? "rgba(232, 213, 163, 0.34)" : "rgba(20, 21, 23, 0.26)";
        ctx.lineWidth = 1.2;
        var corners = [
          [pad, pad, 1, 1],
          [W - pad, pad, -1, 1],
          [pad, H - pad, 1, -1],
          [W - pad, H - pad, -1, -1]
        ];
        for (var c = 0; c < corners.length; c += 1) {
          var cx = corners[c][0];
          var cy = corners[c][1];
          var dx = corners[c][2];
          var dy = corners[c][3];
          ctx.beginPath();
          ctx.moveTo(cx + dx * 6, cy + dy * 14);
          ctx.lineTo(cx + dx * 6, cy + dy * 6);
          ctx.lineTo(cx + dx * 14, cy + dy * 6);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else {
      /* Story mode: delicate vertical side margin rules strictly inside 240..1640 safe band */
      ctx.save();
      ctx.strokeStyle = pal.sleeveLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(42, 240);
      ctx.lineTo(42, 1640);
      ctx.moveTo(W - 42, 240);
      ctx.lineTo(W - 42, 1640);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ---- Vinyl Disc Rim, Micro-Grooves & Deadwax Etching ---- */
  function drawVinylDisc(ctx, cx, cy, vinylR, labelR, pal, catNo, subtle) {
    ctx.save();

    /* Grounded ambient drop shadow (gradient-based, zero shadowBlur) */
    var sh = ctx.createRadialGradient(cx, cy + 12, vinylR * 0.82, cx, cy + 16, vinylR * 1.075);
    sh.addColorStop(0, subtle ? "rgba(0, 0, 0, 0.24)" : "rgba(0, 0, 0, 0.34)");
    sh.addColorStop(0.7, subtle ? "rgba(0, 0, 0, 0.10)" : "rgba(0, 0, 0, 0.16)");
    sh.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(cx, cy + 14, vinylR * 1.075, 0, Math.PI * 2);
    ctx.fill();

    /* Main vinyl body */
    var bodyGrad = ctx.createRadialGradient(cx - vinylR * 0.25, cy - vinylR * 0.28, labelR * 0.5, cx, cy, vinylR);
    bodyGrad.addColorStop(0, pal.vinylMid);
    bodyGrad.addColorStop(1, pal.vinylBase);
    ctx.fillStyle = bodyGrad;
    ctx.globalAlpha = subtle ? 0.82 : 1.0;
    ctx.beginPath();
    ctx.arc(cx, cy, vinylR, 0, Math.PI * 2);
    ctx.fill();

    /* Clip to vinyl groove annulus */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, vinylR - 1, 0, Math.PI * 2);
    ctx.arc(cx, cy, labelR, 0, Math.PI * 2, true);
    ctx.clip();

    /* Smoothly feathered dual diagonal satin light reflection (authentic vinyl specular) */
    var wedges = [-0.68, Math.PI - 0.68];
    var layers = [
      { half: 0.50, alpha: 0.22 },
      { half: 0.34, alpha: 0.32 },
      { half: 0.20, alpha: 0.42 },
      { half: 0.09, alpha: 0.34 }
    ];
    for (var w = 0; w < wedges.length; w += 1) {
      for (var ly = 0; ly < layers.length; ly += 1) {
        var a0 = wedges[w] - layers[ly].half;
        var a1 = wedges[w] + layers[ly].half;
        var wg = ctx.createRadialGradient(cx, cy, labelR, cx, cy, vinylR);
        wg.addColorStop(0, "rgba(255, 255, 255, 0)");
        wg.addColorStop(0.52, pal.vinylSheen);
        wg.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.save();
        ctx.globalAlpha = layers[ly].alpha;
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, vinylR, a0, a1);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    /* Fine concentric vinyl sound grooves */
    var grooveStart = labelR + 18;
    var grooveEnd = vinylR - 7;
    var step = 2.6;
    for (var r = grooveStart; r <= grooveEnd; r += step) {
      var bandMod = Math.sin(r * 0.23) * 0.5 + 0.5;
      ctx.strokeStyle = "rgba(255, 255, 255, " + (0.022 + bandMod * 0.032).toFixed(3) + ")";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    /* Subtle lead-out deadwax ring */
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, labelR + 14, 0, Math.PI * 2);
    ctx.stroke();

    /* Whisper-faint matrix catalog etching in the deadwax at 6 o'clock (square mode) */
    if (!subtle && catNo) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.font = "500 10.5px " + FONT_MONO;
      fillTrackedText(ctx, catNo, cx, cy + labelR + 12, 2.2, "center");
    }

    ctx.restore();

    /* Outer beveled rim highlight */
    ctx.strokeStyle = pal.vinylRim;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, vinylR - 0.75, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /* ---- TR-808 Odd-Meter Regrouping Perimeter Color Ring (`field808`) ---- */
  function get808RingSegments(meterStr, steps) {
    var m = String(meterStr || "4/4");
    var cRed = TR808_COLORS[0];
    var cOrg = TR808_COLORS[1];
    var cYel = TR808_COLORS[2];
    var cIvo = TR808_COLORS[3];
    var segs = [];

    if (m === "5/4" || steps === 20) {
      /* [4 red · 4 orange · 4 yellow] | [4 red · 4 ivory] (3+2 formation) */
      for (var i = 0; i < 20; i += 1) {
        var col = i < 4 ? cRed : (i < 8 ? cOrg : (i < 12 ? cYel : (i < 16 ? cRed : cIvo)));
        segs.push({ step: i, color: col, isGroupStart: i === 0 || i === 12, isIvory: col === cIvo });
      }
      return segs;
    }

    if (m === "7/8" || steps === 14) {
      /* [4 red] | [4 orange] | [3 yellow · 3 ivory] (2+2+3 formation) */
      for (var j = 0; j < 14; j += 1) {
        var col7 = j < 4 ? cRed : (j < 8 ? cOrg : (j < 11 ? cYel : cIvo));
        segs.push({ step: j, color: col7, isGroupStart: j === 0 || j === 4 || j === 8, isIvory: col7 === cIvo });
      }
      return segs;
    }

    if (m === "6/8") {
      /* [6 red] | [6 yellow] with beat-1 & beat-7 white positioning dots */
      for (var k = 0; k < 12; k += 1) {
        var col6 = k < 6 ? cRed : cYel;
        segs.push({ step: k, color: col6, isGroupStart: k === 0 || k === 6, dot: k === 0 || k === 6, isIvory: false });
      }
      return segs;
    }

    if (m === "3/4" || steps === 12) {
      /* [4 red · 4 orange · 4 ivory] */
      for (var t = 0; t < 12; t += 1) {
        var col3 = t < 4 ? cRed : (t < 8 ? cOrg : cIvo);
        segs.push({ step: t, color: col3, isGroupStart: t === 0 || t === 4 || t === 8, isIvory: col3 === cIvo });
      }
      return segs;
    }

    /* Default 4/4 (16 steps): 4 red · 4 orange · 4 yellow · 4 ivory */
    var n = steps || 16;
    for (var s = 0; s < n; s += 1) {
      var q = Math.floor((s / n) * 4);
      var col4 = TR808_COLORS[clamp(q, 0, 3)];
      segs.push({ step: s, color: col4, isGroupStart: s % 4 === 0, isIvory: col4 === cIvo });
    }
    return segs;
  }

  function drawField808OuterRing(ctx, cx, cy, labelR, meterStr, stepGeo) {
    var S = labelR / 365;
    var rIn = labelR - 18 * S;
    var rOut = labelR - 6 * S;
    var rMid = (rIn + rOut) * 0.5;
    var segs = get808RingSegments(meterStr, stepGeo.steps);
    var n = segs.length;
    var twoPi = Math.PI * 2;
    var baseStepA = twoPi / n;
    var gapA = 0.014;

    ctx.save();
    /* Crisp dark hairline track underneath for Swiss precision */
    ctx.strokeStyle = "rgba(20, 21, 23, 0.14)";
    ctx.lineWidth = (rOut - rIn) + 2 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, rMid, 0, twoPi);
    ctx.stroke();

    for (var i = 0; i < n; i += 1) {
      var seg = segs[i];
      var extraLead = seg.isGroupStart ? 0.018 : 0;
      var nextIsGroup = segs[(i + 1) % n].isGroupStart;
      var extraTrail = nextIsGroup ? 0.018 : 0;

      var a0 = -Math.PI / 2 + i * baseStepA + gapA * 0.5 + extraLead;
      var a1 = -Math.PI / 2 + (i + 1) * baseStepA - gapA * 0.5 - extraTrail;
      if (a1 <= a0) continue;

      ctx.beginPath();
      ctx.arc(cx, cy, rOut, a0, a1, false);
      ctx.arc(cx, cy, rIn, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();

      if (seg.isIvory) {
        ctx.strokeStyle = "rgba(20, 21, 23, 0.22)";
        ctx.lineWidth = 0.85 * S;
        ctx.stroke();
      }

      if (seg.dot) {
        var am = (a0 + a1) * 0.5;
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(cx + Math.cos(am) * rMid, cy + Math.sin(am) * rMid, 2.3 * S, 0, twoPi);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ---- 7-Inch Physical Center Label Disc + Theme Material Craft ---- */
  function drawCenterLabelBase(ctx, cx, cy, labelR, pal, grainPattern, meterStr, stepGeo, seed) {
    var S = labelR / 365;
    ctx.save();

    /* Subtle rim shadow where the paper/metal label sits pressed into vinyl */
    ctx.strokeStyle = "rgba(0, 0, 0, 0.42)";
    ctx.lineWidth = 3 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, labelR + 0.5 * S, 0, Math.PI * 2);
    ctx.stroke();

    /* Clip inside the 7-inch center label disc */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, labelR, 0, Math.PI * 2);
    ctx.clip();

    /* Base directional gradient */
    var bg = ctx.createLinearGradient(cx - labelR * 0.4, cy - labelR, cx + labelR * 0.5, cy + labelR);
    bg.addColorStop(0, pal.labelTop);
    bg.addColorStop(1, pal.labelBot);
    ctx.fillStyle = bg;
    ctx.fillRect(cx - labelR, cy - labelR, labelR * 2, labelR * 2);

    /* Procedural material grain overlay */
    if (grainPattern) {
      ctx.fillStyle = grainPattern;
      ctx.fillRect(cx - labelR, cy - labelR, labelR * 2, labelR * 2);
    }

    /* ---- Theme-Specific Physical Material Textures Inside Label ---- */
    if (pal.id === "calfskin") {
      /* Blind-deboss double concentric rim lines */
      var debossRadii = [labelR - 10 * S, labelR - 17 * S];
      for (var d = 0; d < debossRadii.length; d += 1) {
        ctx.strokeStyle = pal.labelRule;
        ctx.lineWidth = 1.25 * S;
        ctx.beginPath();
        ctx.arc(cx, cy, debossRadii[d], 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = pal.labelRuleLight;
        ctx.lineWidth = 0.9 * S;
        ctx.beginPath();
        ctx.arc(cx + 0.8 * S, cy + 0.8 * S, debossRadii[d], 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (pal.id === "field808") {
      /* Brushed anodized aluminum concentric fine turning lines */
      for (var br = 60 * S; br < labelR - 22 * S; br += 4.5 * S) {
        ctx.strokeStyle = (Math.floor(br) % 2 === 0)
          ? "rgba(255, 255, 255, 0.16)"
          : "rgba(20, 21, 23, 0.032)";
        ctx.lineWidth = 0.7 * S;
        ctx.beginPath();
        ctx.arc(cx, cy, br, 0, Math.PI * 2);
        ctx.stroke();
      }
      /* 1px Swiss crosshairs (outside spindle collar to inner edge of 808 ring) */
      ctx.strokeStyle = "rgba(20, 21, 23, 0.12)";
      ctx.lineWidth = 1.0 * S;
      ctx.beginPath();
      ctx.moveTo(cx - (labelR - 24 * S), cy);
      ctx.lineTo(cx - 56 * S, cy);
      ctx.moveTo(cx + 56 * S, cy);
      ctx.lineTo(cx + (labelR - 24 * S), cy);
      ctx.moveTo(cx, cy - (labelR - 24 * S));
      ctx.lineTo(cx, cy - 56 * S);
      ctx.moveTo(cx, cy + 56 * S);
      ctx.lineTo(cx, cy + (labelR - 24 * S));
      ctx.stroke();

      /* Full TR-808 4-color segmented perimeter ring (odd-meter aware) */
      drawField808OuterRing(ctx, cx, cy, labelR, meterStr, stepGeo);
    } else if (pal.id === "bluenote") {
      /* Satin midnight vinyl concentric micro-grooves + twin silk sheen wedges */
      for (var bn = 58 * S; bn < labelR - 8 * S; bn += 3.8 * S) {
        ctx.strokeStyle = "rgba(224, 172, 72, 0.036)";
        ctx.lineWidth = 0.75 * S;
        ctx.beginPath();
        ctx.arc(cx, cy, bn, 0, Math.PI * 2);
        ctx.stroke();
      }
      var sheenAngs = [-0.72, Math.PI - 0.72];
      var bnLayers = [
        { half: 0.56, alpha: 0.24 },
        { half: 0.36, alpha: 0.38 },
        { half: 0.18, alpha: 0.44 }
      ];
      for (var sw = 0; sw < sheenAngs.length; sw += 1) {
        for (var bl = 0; bl < bnLayers.length; bl += 1) {
          var sg = ctx.createRadialGradient(cx, cy, 48 * S, cx, cy, labelR);
          sg.addColorStop(0, "rgba(224, 172, 72, 0)");
          sg.addColorStop(0.54, "rgba(224, 172, 72, 0.085)");
          sg.addColorStop(1, "rgba(224, 172, 72, 0)");
          ctx.save();
          ctx.globalAlpha = bnLayers[bl].alpha;
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, labelR, sheenAngs[sw] - bnLayers[bl].half, sheenAngs[sw] + bnLayers[bl].half);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      /* Antique gold foil outer rim ring */
      ctx.strokeStyle = "rgba(224, 172, 72, 0.42)";
      ctx.lineWidth = 1.6 * S;
      ctx.beginPath();
      ctx.arc(cx, cy, labelR - 11 * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(224, 172, 72, 0.18)";
      ctx.lineWidth = 0.8 * S;
      ctx.beginPath();
      ctx.arc(cx, cy, labelR - 17 * S, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pal.id === "console") {
      /* Champagne copper double concentric hairlines */
      ctx.strokeStyle = "rgba(232, 213, 163, 0.36)";
      ctx.lineWidth = 1.4 * S;
      ctx.beginPath();
      ctx.arc(cx, cy, labelR - 10 * S, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(232, 213, 163, 0.20)";
      ctx.lineWidth = 0.9 * S;
      ctx.beginPath();
      ctx.arc(cx, cy, labelR - 17 * S, 0, Math.PI * 2);
      ctx.stroke();

      /* 12-position British rotary studio azimuth dial ticks */
      for (var t12 = 0; t12 < 12; t12 += 1) {
        var ta = -Math.PI / 2 + (t12 / 12) * Math.PI * 2;
        var isCard = t12 % 3 === 0;
        var tr0 = labelR - (isCard ? 22 : 18) * S;
        var tr1 = labelR - 10.5 * S;
        ctx.strokeStyle = isCard ? "rgba(232, 213, 163, 0.52)" : "rgba(232, 213, 163, 0.26)";
        ctx.lineWidth = (isCard ? 1.55 : 1.0) * S;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ta) * tr0, cy + Math.sin(ta) * tr0);
        ctx.lineTo(cx + Math.cos(ta) * tr1, cy + Math.sin(ta) * tr1);
        ctx.stroke();
      }

      /* British master reel-tape horizontal ledger rules across top/bottom label bands */
      ctx.strokeStyle = "rgba(232, 213, 163, 0.22)";
      ctx.lineWidth = 0.95 * S;
      ctx.beginPath();
      ctx.moveTo(cx - 175 * S, cy - 252 * S);
      ctx.lineTo(cx + 175 * S, cy - 252 * S);
      ctx.moveTo(cx - 175 * S, cy + 252 * S);
      ctx.lineTo(cx + 175 * S, cy + 252 * S);
      ctx.stroke();
    } else if (pal.id === "terracotta") {
      /* Subtle concentric roasted walnut woodgrain arcs */
      var wrng = mulberry32(seed ^ 0x51a9d3);
      for (var wr = 62 * S; wr < labelR - 12 * S; wr += 8.5 * S) {
        var startA = wrng() * Math.PI * 2;
        var spanA = 0.8 + wrng() * 2.4;
        ctx.strokeStyle = "rgba(245, 204, 170, " + (0.024 + wrng() * 0.032).toFixed(3) + ")";
        ctx.lineWidth = (0.9 + wrng() * 0.8) * S;
        ctx.beginPath();
        ctx.arc(cx, cy, wr, startA, startA + spanA);
        ctx.stroke();
      }
      /* Warm inner vacuum-tube filament halo radiating softly around the spindle */
      var fg = ctx.createRadialGradient(cx, cy, 42 * S, cx, cy, 185 * S);
      fg.addColorStop(0, "rgba(245, 134, 73, 0.20)");
      fg.addColorStop(0.55, "rgba(232, 106, 59, 0.08)");
      fg.addColorStop(1, "rgba(23, 17, 14, 0)");
      ctx.fillStyle = fg;
      ctx.fillRect(cx - labelR, cy - labelR, labelR * 2, labelR * 2);

      /* Warm copper outer double hairline */
      ctx.strokeStyle = "rgba(245, 134, 73, 0.34)";
      ctx.lineWidth = 1.5 * S;
      ctx.beginPath();
      ctx.arc(cx, cy, labelR - 11 * S, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(245, 236, 224, 0.14)";
      ctx.lineWidth = 0.8 * S;
      ctx.beginPath();
      ctx.arc(cx, cy, labelR - 17 * S, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore(); /* End clip */

    /* Crisp label outer cut edge */
    ctx.strokeStyle = pal.polarity === "light" ? "rgba(255, 251, 245, 0.45)" : "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1.0 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, labelR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /* ---- Meter Beat Rays & Odd-Meter Grouping Brackets ---- */
  function drawMeterGuidesAndBrackets(ctx, cx, cy, labelR, meterStr, stepGeo, pal) {
    var S = labelR / 365;
    var n = stepGeo.steps;
    var angles = stepGeo.angles;
    var rRayIn = 62 * S;
    var rRayOut = 225 * S;
    var m = String(meterStr || "4/4");

    ctx.save();

    /* Subtle concentric ring bed guide circles */
    var bedRadii = [91, 134, 170, 202];
    ctx.strokeStyle = pal.ringGuide;
    ctx.lineWidth = 0.9 * S;
    for (var b = 0; b < bedRadii.length; b += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, bedRadii[b] * S, 0, Math.PI * 2);
      ctx.stroke();
    }

    /* Beat boundary radial rays */
    var beatSteps = [];
    if (m === "5/4" || n === 20) beatSteps = [0, 4, 8, 12, 16];
    else if (m === "7/8" || n === 14) beatSteps = [0, 4, 8];
    else if (m === "6/8") beatSteps = [0, 6];
    else if (m === "3/4" || n === 12) beatSteps = [0, 4, 8];
    else beatSteps = [0, 4, 8, 12];

    for (var i = 0; i < beatSteps.length; i += 1) {
      var stIdx = beatSteps[i];
      if (stIdx >= n) continue;
      var ang = angles[stIdx];
      var isOne = stIdx === 0;
      ctx.strokeStyle = isOne ? pal.beatRayOne : pal.beatRay;
      ctx.lineWidth = (isOne ? 1.5 : 0.95) * S;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rRayIn, cy + Math.sin(ang) * rRayIn);
      ctx.lineTo(cx + Math.cos(ang) * rRayOut, cy + Math.sin(ang) * rRayOut);
      ctx.stroke();
    }

    /* Grouping brackets at outer perimeter of the acoustic ring (r = 239 * S) */
    var groups = null;
    if (m === "5/4" || n === 20) {
      groups = [
        { start: 0, end: 11, label: "3" },
        { start: 12, end: 19, label: "2" }
      ];
    } else if (m === "7/8" || n === 14) {
      groups = [
        { start: 0, end: 3, label: "2" },
        { start: 4, end: 7, label: "2" },
        { start: 8, end: 13, label: "3" }
      ];
    } else if (m === "6/8") {
      groups = [
        { start: 0, end: 5, label: "3" },
        { start: 6, end: 11, label: "3" }
      ];
    } else if (m === "3/4" || n === 12) {
      groups = [
        { start: 0, end: 3, label: "" },
        { start: 4, end: 7, label: "" },
        { start: 8, end: 11, label: "" }
      ];
    }

    if (groups) {
      var rBr = 239 * S;
      var tickLen = 5.5 * S;
      var padAng = 0.042;
      ctx.strokeStyle = pal.polarity === "light" ? "rgba(26, 23, 20, 0.34)" : "rgba(245, 240, 230, 0.34)";
      ctx.lineWidth = 1.35 * S;
      ctx.fillStyle = pal.inkMuted;
      ctx.font = "600 " + Math.round(11 * S) + "px " + FONT_MONO;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (var gIdx = 0; gIdx < groups.length; gIdx += 1) {
        var grp = groups[gIdx];
        var aStart = angles[grp.start];
        var nextGroupStart = (grp.end + 1) % n;
        var aEnd = nextGroupStart === 0 ? (Math.PI * 1.5) : angles[nextGroupStart];
        if (aEnd <= aStart) aEnd += Math.PI * 2;
        /* Keep slight breathing margin around 12 o'clock Beat-1 triangle notch */
        var leadPad = grp.start === 0 ? 0.075 : padAng;
        var trailPad = nextGroupStart === 0 ? 0.075 : padAng;
        var ba0 = aStart + leadPad;
        var ba1 = aEnd - trailPad;
        if (ba1 <= ba0) continue;

        var aMid = (ba0 + ba1) * 0.5;
        if (grp.label && (ba1 - ba0) > 0.24) {
          /* Architectural dimension-line gap around numeral on rBr (prevents any collision with flanks!) */
          var labelGap = 0.056;
          ctx.beginPath();
          ctx.arc(cx, cy, rBr, ba0, aMid - labelGap, false);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, rBr, aMid + labelGap, ba1, false);
          ctx.stroke();
          ctx.fillText(grp.label, cx + Math.cos(aMid) * rBr, cy + Math.sin(aMid) * rBr);
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, rBr, ba0, ba1, false);
          ctx.stroke();
          if (grp.label) {
            ctx.fillText(grp.label, cx + Math.cos(aMid) * (rBr + 10 * S), cy + Math.sin(aMid) * (rBr + 10 * S));
          }
        }

        /* Crisp inward bracket end ticks */
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ba0) * rBr, cy + Math.sin(ba0) * rBr);
        ctx.lineTo(cx + Math.cos(ba0) * (rBr - tickLen), cy + Math.sin(ba0) * (rBr - tickLen));
        ctx.moveTo(cx + Math.cos(ba1) * rBr, cy + Math.sin(ba1) * rBr);
        ctx.lineTo(cx + Math.cos(ba1) * (rBr - tickLen), cy + Math.sin(ba1) * (rBr - tickLen));
        ctx.stroke();
      }
    }

    /* 12 o'clock Beat-1 positioning triangle notch */
    var triTipY = cy - 236 * S;
    var triBaseY = cy - 247 * S;
    var triHalfW = 5.8 * S;
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(cx, triTipY);
    ctx.lineTo(cx - triHalfW, triBaseY);
    ctx.lineTo(cx + triHalfW, triBaseY);
    ctx.closePath();
    ctx.fill();

    /* Subtle inner 12 o'clock pip right above the metal center collar */
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(cx, cy - 61 * S, 2.5 * S, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* ---- Dashed Silenced Track (for Perc-Only / Voice Mutes) ---- */
  function drawSilencedTrack(ctx, cx, cy, rMid, S, pal) {
    ctx.save();
    ctx.strokeStyle = pal.mutedTrack;
    ctx.lineWidth = 1.6 * S;
    if (typeof ctx.setLineDash === "function") {
      ctx.setLineDash([4.5 * S, 6.5 * S]);
    }
    ctx.beginPath();
    ctx.arc(cx, cy, rMid, 0, Math.PI * 2);
    ctx.stroke();
    if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);
    ctx.restore();
  }

  /* ---- Core 4-Ring Concentric Radial Acoustic Groove Ring ---- */
  function drawAcousticGrooveRings(ctx, cx, cy, labelR, state, side, stepGeo, pal) {
    var S = labelR / 365;
    var n = stepGeo.steps;
    var angles = stepGeo.angles;
    var safeSpans = stepGeo.safeSpans;

    /* Blue Note signature antique two-stop gold foil gradient for accent fills */
    var accentFillGrad = null;
    if (pal.id === "bluenote") {
      accentFillGrad = ctx.createLinearGradient(cx - 210 * S, cy - 210 * S, cx + 210 * S, cy + 210 * S);
      accentFillGrad.addColorStop(0, "#E0AC48");
      accentFillGrad.addColorStop(0.5, "#F2CA74");
      accentFillGrad.addColorStop(1, "#D69C35");
    } else if (pal.id === "terracotta") {
      accentFillGrad = ctx.createLinearGradient(cx - 200 * S, cy - 200 * S, cx + 200 * S, cy + 200 * S);
      accentFillGrad.addColorStop(0, "#E86A3B");
      accentFillGrad.addColorStop(1, "#F58649");
    }

    /* -------- Ring 1: Kick (r = 72..110 * S, fan arc 72% angular width) -------- */
    if (isLaneSilenced(state, "kick")) {
      drawSilencedTrack(ctx, cx, cy, 91 * S, S, pal);
    } else {
      for (var k = 0; k < n; k += 1) {
        var vk = getMusicalStepVel(state, side, "kick", k, n);
        var tk = velTier(vk);
        if (tk === 0) continue;
        var ak = angles[k];
        var halfK = safeSpans[k] * 0.36; /* 72% step angular width */

        if (tk === 1) {
          /* Ghost: inset rounded dot */
          ctx.fillStyle = pal.kick.ghost;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ak) * (91 * S), cy + Math.sin(ak) * (91 * S), 5.4 * S, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var rInK = (tk === 3 ? 72 : 76) * S;
          var rOutK = (tk === 3 ? 110 : 105) * S;
          ctx.beginPath();
          ctx.arc(cx, cy, rOutK, ak - halfK, ak + halfK, false);
          ctx.arc(cx, cy, rInK, ak + halfK, ak - halfK, true);
          ctx.closePath();
          ctx.fillStyle = tk === 3 ? (accentFillGrad || pal.kick.accent) : pal.kick.normal;
          ctx.fill();

          if (tk === 3) {
            /* Outer fine accent rim arc */
            ctx.strokeStyle = pal.kick.accentRim;
            ctx.lineWidth = 1.75 * S;
            ctx.beginPath();
            ctx.arc(cx, cy, 113.2 * S, ak - halfK, ak + halfK, false);
            ctx.stroke();
          }
        }
      }
    }

    /* -------- Ring 2: Snare (r = 118..150 * S, sleek rounded arc 58% width) -------- */
    if (isLaneSilenced(state, "snare")) {
      drawSilencedTrack(ctx, cx, cy, 134 * S, S, pal);
    } else {
      for (var s = 0; s < n; s += 1) {
        var vs = getMusicalStepVel(state, side, "snare", s, n);
        var ts = velTier(vs);
        if (ts === 0) continue;
        var as = angles[s];
        var halfS = safeSpans[s] * 0.29; /* 58% step angular width */
        var rMidS = 134 * S;

        if (ts === 1) {
          /* Ghost: crisp inset ring/dot */
          ctx.fillStyle = pal.snare.ghost;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(as) * rMidS, cy + Math.sin(as) * rMidS, 4.4 * S, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var lwS = (ts === 3 ? 27 : 20) * S;
          /* Subtract minimal cap radius so rounded snare arcs show graceful circular curvature */
          var capAng = Math.min(halfS * 0.34, (lwS * 0.34) / rMidS);
          var sa0 = as - Math.max(0.022, halfS - capAng);
          var sa1 = as + Math.max(0.022, halfS - capAng);

          ctx.save();
          ctx.strokeStyle = ts === 3 ? (accentFillGrad || pal.snare.accent) : pal.snare.normal;
          ctx.lineWidth = lwS;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(cx, cy, rMidS, sa0, sa1, false);
          ctx.stroke();

          if (ts === 3) {
            /* Miniature chamfer highlight notches at both ends of accent snare arc */
            ctx.strokeStyle = pal.snare.highlight;
            ctx.lineWidth = 2.0 * S;
            ctx.lineCap = "round";
            var endAngles = [sa0, sa1];
            for (var e = 0; e < 2; e += 1) {
              var ea = endAngles[e];
              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(ea) * (rMidS - 5.2 * S), cy + Math.sin(ea) * (rMidS - 5.2 * S));
              ctx.lineTo(cx + Math.cos(ea) * (rMidS + 5.2 * S), cy + Math.sin(ea) * (rMidS + 5.2 * S));
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
    }

    /* -------- Ring 3: Rim (r = 158..182 * S, radial slim bar + solid micro-dot) -------- */
    if (isLaneSilenced(state, "rim")) {
      drawSilencedTrack(ctx, cx, cy, 170 * S, S, pal);
    } else {
      for (var r = 0; r < n; r += 1) {
        var vr = getMusicalStepVel(state, side, "rim", r, n);
        var tr = velTier(vr);
        if (tr === 0) continue;
        var ar = angles[r];
        var cosR = Math.cos(ar);
        var sinR = Math.sin(ar);

        if (tr === 1) {
          ctx.fillStyle = pal.rim.ghost;
          ctx.beginPath();
          ctx.arc(cx + cosR * (170 * S), cy + sinR * (170 * S), 3.4 * S, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var r0 = (tr === 3 ? 158 : 161) * S;
          var r1 = (tr === 3 ? 178 : 175) * S;
          ctx.save();
          ctx.strokeStyle = tr === 3 ? (accentFillGrad || pal.rim.accent) : pal.rim.normal;
          ctx.lineWidth = (tr === 3 ? 4.3 : 3.2) * S;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cx + cosR * r0, cy + sinR * r0);
          ctx.lineTo(cx + cosR * r1, cy + sinR * r1);
          ctx.stroke();

          /* Delicate solid micro-dot cap */
          ctx.fillStyle = tr === 3 ? pal.rim.accent : pal.rim.normal;
          ctx.beginPath();
          ctx.arc(cx + cosR * ((tr === 3 ? 183 : 180.5) * S), cy + sinR * ((tr === 3 ? 183 : 180.5) * S), (tr === 3 ? 3.2 : 2.4) * S, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    /* -------- Ring 4: Hat (r = 190..218 * S, precision gear needles; accent 1.45x + tip dot) -------- */
    if (isLaneSilenced(state, "hat")) {
      drawSilencedTrack(ctx, cx, cy, 202 * S, S, pal);
    } else {
      for (var h = 0; h < n; h += 1) {
        var vh = getMusicalStepVel(state, side, "hat", h, n);
        var th = velTier(vh);
        if (th === 0) continue;
        var ah = angles[h];
        var cosH = Math.cos(ah);
        var sinH = Math.sin(ah);

        ctx.save();
        ctx.lineCap = "round";
        if (th === 1) {
          /* Ghost tick */
          ctx.strokeStyle = pal.hat.ghost;
          ctx.lineWidth = 2.0 * S;
          ctx.beginPath();
          ctx.moveTo(cx + cosH * (194 * S), cy + sinH * (194 * S));
          ctx.lineTo(cx + cosH * (204.5 * S), cy + sinH * (204.5 * S));
          ctx.stroke();
        } else if (th === 2) {
          /* Normal needle (length = 20 * S) */
          ctx.strokeStyle = pal.hat.normal;
          ctx.lineWidth = 2.9 * S;
          ctx.beginPath();
          ctx.moveTo(cx + cosH * (190 * S), cy + sinH * (190 * S));
          ctx.lineTo(cx + cosH * (210 * S), cy + sinH * (210 * S));
          ctx.stroke();
        } else {
          /* Accent needle: extends 1.45x outward (29 * S) + micro tip dot */
          ctx.strokeStyle = accentFillGrad || pal.hat.accent;
          ctx.lineWidth = 3.5 * S;
          ctx.beginPath();
          ctx.moveTo(cx + cosH * (190 * S), cy + sinH * (190 * S));
          ctx.lineTo(cx + cosH * (219 * S), cy + sinH * (219 * S));
          ctx.stroke();

          ctx.fillStyle = pal.hat.accent;
          ctx.beginPath();
          ctx.arc(cx + cosH * (224 * S), cy + sinH * (224 * S), 2.6 * S, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    /* -------- Opposite Side 14% Opacity Ghosted Outer Dot Matrix (r = 229.5 * S) -------- */
    var flipSide = side === "chorus" ? "verse" : "chorus";
    var rBack = 229.5 * S;
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = pal.ghostBack;
    ctx.strokeStyle = pal.ghostBack;
    for (var f = 0; f < n; f += 1) {
      var vMax = Math.max(
        getMusicalStepVel(state, flipSide, "kick", f, n),
        getMusicalStepVel(state, flipSide, "snare", f, n),
        getMusicalStepVel(state, flipSide, "rim", f, n) * 0.85,
        getMusicalStepVel(state, flipSide, "hat", f, n) * 0.85
      );
      var tf = velTier(vMax);
      if (tf === 0) continue;
      var af = angles[f];
      var bx = cx + Math.cos(af) * rBack;
      var by = cy + Math.sin(af) * rBack;
      var dr = (tf === 3 ? 3.5 : (tf === 2 ? 2.4 : 1.5)) * S;
      ctx.beginPath();
      ctx.arc(bx, by, dr, 0, Math.PI * 2);
      ctx.fill();
      if (tf === 3) {
        ctx.lineWidth = 0.9 * S;
        ctx.beginPath();
        ctx.arc(bx, by, dr + 2.2 * S, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ---- 7-Inch Large Center Spindle Hole (r = 0..42 * S) + Metal Collar ---- */
  function drawCenterSpindleHole(ctx, cx, cy, labelR, pal) {
    var S = labelR / 365;
    var rHole = 42 * S;
    var rCollarOut = 53.5 * S;

    ctx.save();

    /* Outer turned metal collar ring */
    var cg = ctx.createLinearGradient(cx - rCollarOut, cy - rCollarOut, cx + rCollarOut, cy + rCollarOut);
    cg.addColorStop(0, pal.collarStops[0]);
    cg.addColorStop(0.52, pal.collarStops[1]);
    cg.addColorStop(1, pal.collarStops[2]);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, rCollarOut, 0, Math.PI * 2);
    ctx.fill();

    /* Fine machined lathe turning highlight inside collar */
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 1.0 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, rCollarOut - 3.2 * S, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
    ctx.lineWidth = 1.1 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, rCollarOut, 0, Math.PI * 2);
    ctx.stroke();

    /* Die-cut 7-inch center hole filled with sleeve surface tone */
    ctx.fillStyle = pal.holeFill;
    ctx.beginPath();
    ctx.arc(cx, cy, rHole, 0, Math.PI * 2);
    ctx.fill();

    /* 2px physical inner spindle drop shadow (clipped to hole) */
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rHole, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = "rgba(0, 0, 0, 0.44)";
    ctx.lineWidth = 4.2 * S;
    ctx.beginPath();
    ctx.arc(cx + 1.8 * S, cy + 2.2 * S, rHole, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.lineWidth = 1.5 * S;
    ctx.beginPath();
    ctx.arc(cx - 1.2 * S, cy - 1.4 * S, rHole, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    /* Crisp inner hole edge */
    ctx.strokeStyle = "rgba(0, 0, 0, 0.32)";
    ctx.lineWidth = 1.1 * S;
    ctx.beginPath();
    ctx.arc(cx, cy, rHole, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /* ---- Micro Boxed Badge Helper (`CUSTOM CUT`, `PERC ONLY`, etc.) ---- */
  function drawMicroBadge(ctx, text, cx, cy, S, color, fillBg, fontPx) {
    var fpx = Math.round((fontPx || 10.5) * S);
    ctx.save();
    ctx.font = "700 " + fpx + "px " + FONT_MONO;
    var tr = 1.5 * S;
    var tw = measureTrackedText(ctx, text, tr);
    var bw = tw + 13 * S;
    var bh = fpx + 9 * S;
    roundedRectPath(ctx, cx - bw * 0.5, cy - bh * 0.5, bw, bh, 3 * S);
    if (fillBg) {
      ctx.fillStyle = fillBg;
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2 * S;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    fillTrackedText(ctx, text, cx, cy + 0.5 * S, tr, "center");
    ctx.restore();
  }

  /* ---- Calfskin -3° Vermilion Letterpress Inspection Stamp `HAND-TAPPED` ---- */
  function drawCalfskinStamp(ctx, cx, cy, labelR, pal, seed) {
    var S = labelR / 365;
    var sx = cx + 216 * S;
    var sy = cy + 178 * S;
    var bw = 108 * S;
    var bh = 23 * S;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((-3 * Math.PI) / 180);

    /* Outer letterpress frame */
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.6 * S;
    roundedRectPath(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 2.2 * S);
    ctx.stroke();

    /* Inner hairline frame */
    ctx.lineWidth = 0.65 * S;
    roundedRectPath(ctx, -bw * 0.5 + 2.6 * S, -bh * 0.5 + 2.6 * S, bw - 5.2 * S, bh - 5.2 * S, 1.4 * S);
    ctx.stroke();

    /* Stamp inscription */
    ctx.fillStyle = pal.accent;
    ctx.font = "700 " + Math.round(10.2 * S) + "px " + FONT_MONO;
    ctx.textBaseline = "middle";
    fillTrackedText(ctx, "HAND-TAPPED", 0, 0.5 * S, 1.25 * S, "center");

    /* Subtle deterministic dry-ink micro-gaps for real rubber stamp texture */
    var rng = mulberry32(seed ^ 0x9e3779b9);
    ctx.fillStyle = pal.labelBot;
    for (var i = 0; i < 24; i += 1) {
      var gx = (rng() - 0.5) * bw;
      var gy = (rng() - 0.5) * bh;
      ctx.fillRect(gx, gy, 1.2 * S, 1.1 * S);
    }

    ctx.restore();
  }

  /* ---- Center Label Typography & Side A/B + Theme Stamps ---- */
  function drawCenterLabelTypography(ctx, cx, cy, labelR, state, opts, pal, catNo, seed) {
    var S = labelR / 365;
    var lang = normalizeLang(state, opts);
    var side = normalizeSide(state, opts);
    var format = (opts && opts.format === "story") ? "story" : "square";
    var bpm = Math.round(getNumericBpm(state));
    var meter = getMeterString(state);
    var swingPct = Math.round(getEffectiveSwing(state) * 100);
    var roomVal = (state && typeof state.room === "number" && isFinite(state.room))
      ? state.room
      : ((state && typeof state.roomScale === "number" && isFinite(state.roomScale)) ? state.roomScale : 1);
    var roomPct = Math.round(clamp(roomVal, 0, 2) * 100);
    var title = getGrooveTitle(state && state.groove, lang);
    var kitLabel = getKitDisplayLabel(state, lang);
    var sideMain = side === "chorus" ? "SIDE B" : "SIDE A";
    var sideSub = side === "chorus"
      ? (lang === "en" ? "CHORUS" : "副歌")
      : (lang === "en" ? "VERSE" : "主歌");

    ctx.save();
    ctx.textBaseline = "middle";

    /* ---- Top Crown of 7-Inch Label ---- */
    if (format === "square") {
      ctx.fillStyle = pal.inkFaint;
      ctx.font = "600 " + Math.round(11.5 * S) + "px " + FONT_MONO;
      fillTrackedText(ctx, "OHWHATIF PRESSING", cx, cy - 309 * S, 2.6 * S, "center");

      /* Groove Title prominently anchored inside upper label crown */
      var titleTrRatio = lang === "zh-Hant" ? 0.045 : -0.012;
      var tSize = fitTrackedFont(ctx, title, Math.round(28 * S), Math.round(17 * S), 385 * S, "700", pal.titleFont, titleTrRatio);
      ctx.fillStyle = pal.ink;
      fillTrackedText(ctx, title, cx, cy - 274 * S, tSize * titleTrRatio, "center");
    } else {
      /* Story mode: Obi Strip carries the giant title below, so label crown stays crisp & archival */
      ctx.fillStyle = pal.inkFaint;
      ctx.font = "600 " + Math.round(12 * S) + "px " + FONT_MONO;
      fillTrackedText(ctx, "OHWHATIF PRESSING", cx, cy - 308 * S, 2.8 * S, "center");

      var crownSub = pal.id === "bluenote"
        ? "33⅓ RPM · STEREO"
        : (pal.id === "console"
          ? ("MASTER · ROOM " + roomPct + "%")
          : (pal.id === "terracotta"
            ? "TUBE WARMTH · LIVE CUT"
            : (pal.id === "field808" ? "PRECISION 808 SYNC" : "7-INCH ACOUSTIC SINGLE")));
      ctx.fillStyle = pal.inkMuted;
      ctx.font = "500 " + Math.round(13.2 * S) + "px " + (pal.id === "calfskin" || pal.id === "bluenote" || pal.id === "terracotta" ? FONT_EDITORIAL : FONT_MONO);
      fillTrackedText(ctx, crownSub, cx, cy - 278 * S, (pal.id === "field808" || pal.id === "console" ? 1.9 : 1.0) * S, "center");
    }

    /* ---- Right Flank (3 o'clock): SIDE A/B · 主歌/副歌 + CUSTOM CUT ---- */
    var rx = cx + 298 * S;
    ctx.fillStyle = pal.ink;
    ctx.font = "700 " + Math.round(13.5 * S) + "px " + FONT_MONO;
    fillTrackedText(ctx, sideMain, rx, cy - 16 * S, 1.8 * S, "center");

    /* Small divider rule on flank */
    ctx.strokeStyle = pal.labelRule;
    ctx.lineWidth = 1.1 * S;
    ctx.beginPath();
    ctx.moveTo(rx - 22 * S, cy);
    ctx.lineTo(rx + 22 * S, cy);
    ctx.stroke();

    ctx.fillStyle = pal.accent;
    ctx.font = "600 " + Math.round(13.5 * S) + "px " + (lang === "zh-Hant" ? FONT_UI : FONT_MONO);
    fillTrackedText(ctx, sideSub, rx, cy + 16 * S, (lang === "zh-Hant" ? 2.6 : 1.5) * S, "center");

    if (state && state.hasEdits) {
      drawMicroBadge(ctx, "CUSTOM CUT", rx, cy + 45 * S, S, pal.accent, null, 8.8);
    }

    /* ---- Left Flank (9 o'clock): Theme Technical Stamp + PERC ONLY ---- */
    var lx = cx - 298 * S;
    var leftLine1 = "33⅓ RPM";
    var leftLine2 = meter;
    if (pal.id === "bluenote") {
      leftLine1 = "33⅓ RPM";
      leftLine2 = swingPct > 0 ? ("SWING " + swingPct + "%") : "STRAIGHT";
    } else if (pal.id === "console") {
      leftLine1 = "MASTER";
      leftLine2 = "ROOM " + roomPct + "%";
    } else if (pal.id === "field808") {
      leftLine1 = String((state && state.groove && state.groove.steps) || 16) + " STEP";
      leftLine2 = swingPct > 0 ? ("SWG " + swingPct + "%") : "SYNC LOCK";
    } else if (pal.id === "terracotta") {
      leftLine1 = "TUBE";
      leftLine2 = "LIVE CUT";
    } else {
      leftLine1 = '7" SINGLE';
      leftLine2 = swingPct > 0 ? ("SWING " + swingPct + "%") : "ACOUSTIC";
    }

    ctx.fillStyle = pal.ink;
    ctx.font = "700 " + Math.round(12.2 * S) + "px " + FONT_MONO;
    fillTrackedText(ctx, leftLine1, lx, cy - 15 * S, 1.4 * S, "center");

    ctx.strokeStyle = pal.labelRule;
    ctx.lineWidth = 1.1 * S;
    ctx.beginPath();
    ctx.moveTo(lx - 22 * S, cy);
    ctx.lineTo(lx + 22 * S, cy);
    ctx.stroke();

    ctx.fillStyle = pal.inkMuted;
    ctx.font = "600 " + Math.round(11 * S) + "px " + FONT_MONO;
    fillTrackedText(ctx, leftLine2, lx, cy + 15 * S, 1.1 * S, "center");

    if (state && state.topperMode) {
      drawMicroBadge(ctx, "PERC ONLY", lx, cy + 45 * S, S, pal.accent, null, 8.6);
    }

    /* ---- Bottom Belly of 7-Inch Label ---- */
    if (format === "square") {
      /* Large crisp BPM · Meter readout */
      var bpmLine = bpm + " BPM · " + meter;
      ctx.fillStyle = pal.ink;
      ctx.font = "600 " + Math.round(30 * S) + "px " + pal.bpmFont;
      fillTrackedText(ctx, bpmLine, cx, cy + 271 * S, 0.8 * S, "center");

      /* Kit + Swing + Perc-Only spec strip */
      var specParts = [kitLabel];
      if (swingPct > 0) specParts.push("SWING " + swingPct + "%");
      if (state && state.topperMode) specParts.push("PERC ONLY");
      var specLine = specParts.join(" · ");
      var specSize = fitTrackedFont(ctx, specLine, Math.round(14.5 * S), Math.round(11 * S), 316 * S, "500", pal.subFont, 0.035);
      ctx.fillStyle = pal.inkMuted;
      fillTrackedText(ctx, specLine, cx, cy + 299 * S, specSize * 0.035, "center");

      /* Theme signature micro-inscription safely inside inner label radius */
      var sigLine = "";
      if (pal.id === "bluenote") sigLine = "33⅓ RPM · BLUE NOTE";
      else if (pal.id === "console") sigLine = "MASTER · ROOM " + roomPct + "%";
      else if (pal.id === "terracotta") sigLine = "TUBE WARMTH · LIVE CUT";
      else if (pal.id === "field808") sigLine = "FIELD · 808 MATRIX";
      else sigLine = isTakeFive1959(state) ? "1959 · 30TH ST. STUDIO" : "CALFSKIN LETTERPRESS";

      ctx.fillStyle = pal.inkFaint;
      ctx.font = "600 " + Math.round(9.8 * S) + "px " + FONT_MONO;
      fillTrackedText(ctx, sigLine, cx, cy + 320 * S, 1.5 * S, "center");
    } else {
      /* Story mode label bottom belly: compact catalog & groove-ring seal */
      ctx.fillStyle = pal.inkMuted;
      ctx.font = "600 " + Math.round(13 * S) + "px " + FONT_MONO;
      fillTrackedText(ctx, catNo, cx, cy + 283 * S, 2.2 * S, "center");

      var ringSub = isTakeFive1959(state)
        ? "1959 · 30TH ST. STUDIO TRIBUTE"
        : (lang === "en" ? "RADIAL ACOUSTIC GROOVE PRINT" : "同心聲紋壓片實錄");
      ctx.fillStyle = pal.inkFaint;
      ctx.font = "500 " + Math.round(11.2 * S) + "px " + (lang === "zh-Hant" ? FONT_UI : FONT_MONO);
      fillTrackedText(ctx, ringSub, cx, cy + 310 * S, (lang === "zh-Hant" ? 2.2 : 1.6) * S, "center");
    }

    /* Calfskin exclusive tilted -3° HAND-TAPPED vermilion letterpress stamp */
    if (pal.id === "calfskin") {
      drawCalfskinStamp(ctx, cx, cy, labelR, pal, seed);
    }

    ctx.restore();
  }

  /* ---- Square (1080×1080) Outer Sleeve Header & Footer ---- */
  function drawSquareSleeveChrome(ctx, W, H, state, opts, pal, catNo) {
    var lang = normalizeLang(state, opts);
    ctx.save();
    ctx.textBaseline = "middle";

    /* Top-left: Direction C《四拍聲紋印》+ POCKET DRUMMER */
    var markW = drawQuartetMark(ctx, 56, 56, 0.88, pal, pal.sleeveBgTop);
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "600 13px " + FONT_MONO;
    fillTrackedText(ctx, "POCKET DRUMMER", 56 + markW + 14, 56.5, 2.4, "left");

    /* Top-right: Pressing Catalog Number */
    ctx.fillStyle = pal.ink;
    ctx.font = "700 14.5px " + FONT_MONO;
    fillTrackedText(ctx, catNo, W - 56, 56.5, 2.0, "right");

    /* Bottom-left: Brand Tagline */
    var tagline = BRAND_TAGLINE[lang] || BRAND_TAGLINE["zh-Hant"];
    ctx.fillStyle = pal.ink;
    ctx.font = (lang === "zh-Hant" ? "500 19px " : "500 16.5px ") + (pal.id === "calfskin" || pal.id === "bluenote" || pal.id === "terracotta" ? FONT_EDITORIAL : FONT_UI);
    fillTrackedText(ctx, tagline, 56, H - 56, lang === "zh-Hant" ? 1.1 : 0.1, "left");

    /* Bottom-right: Brand URL */
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "600 13.5px " + FONT_MONO;
    fillTrackedText(ctx, BRAND_URL, W - 56, H - 55.5, 0.9, "right");

    ctx.restore();
  }

  /* ---- Story (1080×1920) Header + Japanese Vinyl Obi Strip Info Panel ---- */
  function drawStoryPosterChrome(ctx, W, H, state, opts, pal, catNo, grainPattern) {
    var lang = normalizeLang(state, opts);
    var side = normalizeSide(state, opts);
    var bpm = Math.round(getNumericBpm(state));
    var meter = getMeterString(state);
    var swingPct = Math.round(getEffectiveSwing(state) * 100);
    var swingMode = getEffectiveSwingMode(state);
    var roomVal = (state && typeof state.room === "number" && isFinite(state.room))
      ? state.room
      : ((state && typeof state.roomScale === "number" && isFinite(state.roomScale)) ? state.roomScale : 1);
    var roomPct = Math.round(clamp(roomVal, 0, 2) * 100);
    var title = getGrooveTitle(state && state.groove, lang);
    var tag = getGrooveTag(state && state.groove, lang);
    var kitLabel = getKitDisplayLabel(state, lang);
    var sideFull = side === "chorus"
      ? (lang === "en" ? "SIDE B · CHORUS" : "SIDE B · 副歌")
      : (lang === "en" ? "SIDE A · VERSE" : "SIDE A · 主歌");

    ctx.save();
    ctx.textBaseline = "middle";

    /* ---- Top Header strictly below 240px IG/Threads Safe Zone ---- */
    var hdrY = 272;
    var markW = drawQuartetMark(ctx, 74, hdrY, 0.96, pal, pal.sleeveBgTop);
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "600 15px " + FONT_MONO;
    fillTrackedText(ctx, "POCKET DRUMMER", 74 + markW + 16, hdrY + 0.5, 2.8, "left");

    ctx.fillStyle = pal.ink;
    ctx.font = "700 16px " + FONT_MONO;
    fillTrackedText(ctx, catNo, W - 74, hdrY + 0.5, 2.0, "right");

    ctx.strokeStyle = pal.sleeveLine;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(74, 304);
    ctx.lineTo(W - 74, 304);
    ctx.stroke();

    /* ---- Japanese Record Obi Strip Info Panel (y = 1152 .. 1592; >= 280px above bottom!) ---- */
    var ox = 68;
    var oy = 1150;
    var ow = W - ox * 2; /* 944px */
    var oh = 442;        /* bottom = 1592 <= 1640 (strictly inside 280px bottom safe zone) */
    var rObi = pal.id === "field808" ? 6 : 12;

    /* Subtle edge lift shadow above Obi Strip where it overlaps the vinyl bottom */
    var topSh = ctx.createLinearGradient(0, oy - 24, 0, oy);
    topSh.addColorStop(0, "rgba(0, 0, 0, 0)");
    topSh.addColorStop(1, "rgba(0, 0, 0, 0.22)");
    ctx.fillStyle = topSh;
    ctx.fillRect(ox + 8, oy - 24, ow - 16, 24);

    /* Obi Strip Card Body */
    ctx.save();
    roundedRectPath(ctx, ox, oy, ow, oh, rObi);
    ctx.fillStyle = pal.obiBg;
    ctx.fill();
    ctx.clip();

    if (grainPattern) {
      ctx.fillStyle = grainPattern;
      ctx.fillRect(ox, oy, ow, oh);
    }

    /* Theme-signature Obi accent bar */
    if (pal.id === "field808") {
      /* 4-color TR-808 stripe across top edge of Obi Strip */
      var qW = ow / 4;
      for (var c = 0; c < 4; c += 1) {
        ctx.fillStyle = TR808_COLORS[c];
        ctx.fillRect(ox + c * qW, oy, qW + 1, 7);
      }
    } else {
      /* Classic Japanese Obi vertical left accent band */
      ctx.fillStyle = pal.obiStripe;
      ctx.fillRect(ox, oy, 8, oh);
    }

    /* Console master-sheet inner double hairline frame */
    if (pal.id === "console") {
      ctx.strokeStyle = "rgba(232, 213, 163, 0.24)";
      ctx.lineWidth = 1;
      roundedRectPath(ctx, ox + 14, oy + 10, ow - 24, oh - 20, 6);
      ctx.stroke();
    }

    ctx.restore();

    /* Outer Obi Strip border */
    roundedRectPath(ctx, ox, oy, ow, oh, rObi);
    ctx.strokeStyle = pal.obiBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    var padL = ox + 36;
    var padR = ox + ow - 34;

    /* ---- Obi Row 1: Side A/B + Badges (left) | Cat. No. (right) ---- */
    var r1Y = oy + 42;
    ctx.fillStyle = pal.accent;
    ctx.font = "700 16px " + FONT_MONO;
    var sideW = fillTrackedText(ctx, sideFull, padL, r1Y, 2.0, "left");

    var badgeX = padL + sideW + 20;
    if (state && state.hasEdits) {
      drawMicroBadge(ctx, "CUSTOM CUT", badgeX + 52, r1Y, 1.15, pal.accent, null, 10.5);
      badgeX += 118;
    }
    if (state && state.topperMode) {
      drawMicroBadge(ctx, "PERC ONLY", badgeX + 50, r1Y, 1.15, pal.inkMuted, null, 10.5);
    }

    ctx.fillStyle = pal.inkFaint;
    ctx.font = "600 14.5px " + FONT_MONO;
    fillTrackedText(ctx, "CAT. " + catNo, padR, r1Y, 1.6, "right");

    /* ---- Obi Row 2: Hero Groove Name + Tag Subtitle ---- */
    var titleTr = lang === "zh-Hant" ? 0.035 : -0.014;
    var titleSz = fitTrackedFont(ctx, title, 48, 30, padR - padL - 12, "700", pal.titleFont, titleTr);
    ctx.fillStyle = pal.ink;
    fillTrackedText(ctx, title, padL, oy + 106, titleSz * titleTr, "left");

    if (tag) {
      ctx.fillStyle = pal.inkMuted;
      var tagTr = lang === "zh-Hant" ? 0.04 : 0.01;
      var tagSz = fitTrackedFont(ctx, tag, 19, 14, padR - padL - 12, "500", pal.subFont, tagTr);
      fillTrackedText(ctx, tag, padL, oy + 148, tagSz * tagTr, "left");
    }

    /* Divider rule 1 */
    ctx.strokeStyle = pal.obiRule;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, oy + 178);
    ctx.lineTo(padR, oy + 178);
    ctx.stroke();

    /* ---- Obi Row 3: Oversized Monospace BPM · Meter Dial (left) + Kit & Swing Specs (right) ---- */
    var r3Y = oy + 248;
    ctx.fillStyle = pal.ink;
    ctx.font = "600 84px " + pal.bpmFont;
    var bpmW = fillTrackedText(ctx, String(bpm), padL, r3Y, -2.2, "left");

    /* Two-line instrument dial readout beside giant BPM (meter over BPM) */
    var dialX = padL + bpmW + 18;
    ctx.fillStyle = pal.accent;
    ctx.font = "700 28px " + FONT_MONO;
    fillTrackedText(ctx, meter, dialX, r3Y - 17, 1.4, "left");

    ctx.fillStyle = pal.inkMuted;
    ctx.font = "600 16px " + FONT_MONO;
    fillTrackedText(ctx, "BPM", dialX + 1, r3Y + 18, 3.2, "left");

    /* Right column: Kit material + Swing / Theme spec */
    ctx.fillStyle = pal.ink;
    var kitSz = fitTrackedFont(ctx, kitLabel, 24, 17, 360, "600", FONT_UI, lang === "zh-Hant" ? 0.03 : 0.01);
    fillTrackedText(ctx, kitLabel, padR, r3Y - 17, kitSz * (lang === "zh-Hant" ? 0.03 : 0.01), "right");

    var techParts = [];
    if (swingPct > 0) {
      techParts.push("SWING " + swingPct + "% · " + (swingMode === "16th" ? "16TH" : "8TH"));
    } else {
      techParts.push("STRAIGHT · " + ((state && state.groove && state.groove.steps) || 16) + " STEP");
    }
    if (pal.id === "console") techParts.push("ROOM " + roomPct + "%");
    else if (pal.id === "bluenote") techParts.push("33⅓ RPM");
    else if (pal.id === "terracotta") techParts.push("TUBE");

    var techLine = techParts.join(" · ");
    var techSz = fitTrackedFont(ctx, techLine, 15.5, 12.5, 390, "600", FONT_MONO, 0.08);
    ctx.fillStyle = pal.inkMuted;
    fillTrackedText(ctx, techLine, padR, r3Y + 19, techSz * 0.08, "right");

    /* Divider rule 2 */
    ctx.strokeStyle = pal.obiRule;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, oy + 314);
    ctx.lineTo(padR, oy + 314);
    ctx.stroke();

    /* ---- Obi Row 4: Quartet Brand Mark + Tagline + URL ---- */
    var footY1 = oy + 356;
    var footY2 = oy + 398;
    var smMarkW = drawQuartetMark(ctx, padL, footY1, 0.82, pal, pal.obiBg);

    var tagline = BRAND_TAGLINE[lang] || BRAND_TAGLINE["zh-Hant"];
    ctx.fillStyle = pal.ink;
    var tagLineTr = lang === "zh-Hant" ? 0.045 : 0.005;
    var tagLineSz = fitTrackedFont(
      ctx,
      tagline,
      lang === "zh-Hant" ? 21 : 18.5,
      14,
      padR - (padL + smMarkW + 16),
      "500",
      pal.id === "calfskin" || pal.id === "bluenote" || pal.id === "terracotta" ? FONT_EDITORIAL : FONT_UI,
      tagLineTr
    );
    fillTrackedText(ctx, tagline, padL + smMarkW + 16, footY1 + 0.5, tagLineSz * tagLineTr, "left");

    ctx.fillStyle = pal.inkMuted;
    ctx.font = "600 15px " + FONT_MONO;
    fillTrackedText(ctx, BRAND_URL, padL, footY2, 1.0, "left");

    var rightFoot = isTakeFive1959(state)
      ? "1959 · 30TH ST."
      : (pal.id === "bluenote"
        ? "BLUE NOTE EDITION"
        : (pal.id === "console"
          ? "ANALOG MASTER"
          : (pal.id === "terracotta"
            ? "TUBE WARMTH"
            : (pal.id === "field808" ? "FIELD 808" : "HAND-TAPPED"))));
    ctx.fillStyle = pal.inkFaint;
    ctx.font = "600 13px " + FONT_MONO;
    fillTrackedText(ctx, rightFoot, padR, footY2, 1.6, "right");

    ctx.restore();
  }

  /* ---- Public API 2: Render 7-Inch Vinyl Rhythm Card ---- */
  function renderCard(canvas, state, opts) {
    if (!canvas || typeof canvas.getContext !== "function") {
      throw new Error("PocketGrooveCard.renderCard requires a valid HTMLCanvasElement.");
    }
    var st = state || {};
    var cfg = opts || {};
    var format = cfg.format === "story" ? "story" : "square";
    var side = normalizeSide(st, cfg);
    var lang = normalizeLang(st, cfg);
    var themeId = normalizeThemeId(st.theme);
    var pal = THEMES[themeId] || THEMES.calfskin;

    var W = 1080;
    var H = format === "story" ? 1920 : 1080;
    canvas.width = W;
    canvas.height = H;

    var ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.save();
    if (typeof ctx.setTransform === "function") ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (typeof ctx.setLineDash === "function") ctx.setLineDash([]);

    var catNo = buildCatNo(st, { side: side });
    var seed = fnv1a32(catNo + "|" + themeId);
    var grainPattern = createMaterialPattern(ctx, themeId, seed);

    var meter = getMeterString(st);
    var steps = (st.groove && st.groove.steps) || 16;
    var swing = getEffectiveSwing(st);
    var swingMode = getEffectiveSwingMode(st);
    var stepGeo = computeStepGeometry(steps, swing, swingMode);

    /* 1. Matte outer sleeve background + procedural micro-grain */
    drawSleeveBackground(ctx, W, H, pal, grainPattern, format);

    /* 2. Center vinyl disc & 7-inch center label geometry */
    var cx = W * 0.5;
    var cy = format === "story" ? 726 : 532;
    var vinylR = format === "story" ? 464 : 460; /* square: 920px diameter vinyl */
    var labelR = format === "story" ? 390 : 365; /* square: 730px; story: 780px */

    drawVinylDisc(ctx, cx, cy, vinylR, labelR, pal, catNo, format === "story");
    drawCenterLabelBase(ctx, cx, cy, labelR, pal, grainPattern, meter, stepGeo, seed);
    drawMeterGuidesAndBrackets(ctx, cx, cy, labelR, meter, stepGeo, pal);
    drawAcousticGrooveRings(ctx, cx, cy, labelR, st, side, stepGeo, pal);
    drawCenterSpindleHole(ctx, cx, cy, labelR, pal);
    drawCenterLabelTypography(ctx, cx, cy, labelR, st, { format: format, side: side, lang: lang }, pal, catNo, seed);

    /* 3. Format-specific outer sleeve chrome / Japanese Obi Strip */
    if (format === "story") {
      drawStoryPosterChrome(ctx, W, H, st, { format: format, side: side, lang: lang }, pal, catNo, grainPattern);
    } else {
      drawSquareSleeveChrome(ctx, W, H, st, { format: format, side: side, lang: lang }, pal, catNo);
    }

    ctx.restore();

    return {
      catNo: catNo,
      width: W,
      height: H,
      format: format,
      side: side,
      lang: lang,
      theme: themeId
    };
  }

  /* ---- Public API 3: Strict-CSP Preview Data URL (iOS Long-Press Save) ---- */
  function toPreviewDataUrl(canvas) {
    if (!canvas || typeof canvas.toDataURL !== "function") return "";
    return canvas.toDataURL("image/png");
  }

  /* ---- Blob Helper & Native Share / Download Export ---- */
  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl || "").split(",");
    if (parts.length < 2) return null;
    var binStr = atob(parts[1]);
    var len = binStr.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i += 1) bytes[i] = binStr.charCodeAt(i);
    return new Blob([bytes], { type: "image/png" });
  }

  function canvasToPngBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (!canvas) {
        reject(new Error("Missing canvas element."));
        return;
      }
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(function (blob) {
          if (blob) {
            resolve(blob);
            return;
          }
          try {
            var fb = dataUrlToBlob(canvas.toDataURL("image/png"));
            if (fb) resolve(fb);
            else reject(new Error("Failed to encode PNG blob."));
          } catch (err) {
            reject(err);
          }
        }, "image/png");
        return;
      }
      try {
        var b = dataUrlToBlob(canvas.toDataURL("image/png"));
        if (b) resolve(b);
        else reject(new Error("Canvas PNG encoding unavailable."));
      } catch (err2) {
        reject(err2);
      }
    });
  }

  function isMobileShareEnvironment() {
    if (typeof navigator === "undefined") return false;
    var ua = navigator.userAgent || "";
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
    /* iPadOS desktop-class Safari detection */
    if (navigator.maxTouchPoints > 1 && typeof window !== "undefined" && window.innerWidth <= 1024) {
      return true;
    }
    return false;
  }

  function triggerBlobDownload(blob, filename) {
    if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    if (a.parentNode) a.parentNode.removeChild(a);
    setTimeout(function () {
      try {
        URL.revokeObjectURL(url);
      } catch (_) {}
    }, 1000);
  }

  /* ---- Public API 4: Export PNG (Mobile Native File Share / Desktop Download) ---- */
  function exportCard(canvas, state, opts) {
    var st = state || {};
    var cfg = opts || {};
    var lang = normalizeLang(st, cfg);
    var catNo = buildCatNo(st, cfg);
    var safeCat = catNo.replace(/[\\/:*?"<>|]/g, "-");
    var filename = "pocket-drummer-" + safeCat + ".png";

    return canvasToPngBlob(canvas).then(function (blob) {
      var allowShare = cfg.preferDownload ? false : (cfg.preferShare ? true : isMobileShareEnvironment());
      if (
        allowShare &&
        typeof File === "function" &&
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        typeof navigator.share === "function"
      ) {
        var file = null;
        try {
          file = new File([blob], filename, { type: "image/png" });
        } catch (_) {
          file = null;
        }
        if (file) {
          var canShareFiles = false;
          try {
            canShareFiles = Boolean(navigator.canShare({ files: [file] }));
          } catch (_) {
            canShareFiles = false;
          }
          if (canShareFiles) {
            var title = getGrooveTitle(st.groove, lang);
            var shareTitle = "Pocket Drummer · " + (title || catNo);
            var shareText = (BRAND_TAGLINE[lang] || BRAND_TAGLINE["zh-Hant"]) + " (" + catNo + ")";
            return navigator.share({
              files: [file],
              title: shareTitle,
              text: shareText
            }).then(function () {
              return { method: "share", filename: filename, catNo: catNo };
            }).catch(function (err) {
              /* User cancelled native share sheet: resolve silently without throwing */
              if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) {
                return { method: "cancelled", filename: filename, catNo: catNo };
              }
              /* Unexpected share failure: fall back cleanly to blob download */
              triggerBlobDownload(blob, filename);
              return { method: "download", filename: filename, catNo: catNo };
            });
          }
        }
      }

      triggerBlobDownload(blob, filename);
      return { method: "download", filename: filename, catNo: catNo };
    });
  }

  /* ---- Register Public Global Namespace ---- */
  global.PocketGrooveCard = {
    buildCatNo: buildCatNo,
    renderCard: renderCard,
    exportCard: exportCard,
    toPreviewDataUrl: toPreviewDataUrl
  };
})(typeof window !== "undefined" ? window : globalThis);
