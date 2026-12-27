/* ============================================================================
 * PocketBlindBeat — 4-Phase Internal-Clock Rhythm Challenge Engine (v36.0)
 * ============================================================================
 * Zero-dependency Web Audio + Canvas 2D blind-beat rhythm challenge module.
 * Supports both browser (`window.PocketBlindBeat`) and Node.js (`module.exports`)
 * deterministic unit testing.
 *
 * Scientific Timing & Hardware Compensation Architecture:
 *   - Phase 1 (Bar 1 — Listen): Forces iOS `audioSession="playback"`, >=180ms
 *     DAC warm-up pre-roll, 0.0ms jitter strict-grid scheduling, and bridges
 *     `performance.now()` / `ev.timeStamp` to `AudioContext` via
 *     `ctx.getOutputTimestamp()`.
 *   - Phase 2 (Bar 2 — Lock-In Tap-Along): Keeps drums playing while capturing
 *     taps to compute `anchorSec = median(tap_i - beatSched_i)` after filtering
 *     outliers. Algebraically cancels constant Bluetooth A2DP (+215ms), HAL,
 *     and touch-digitizer latency. Automatically extends 1 bar if < 2 valid
 *     lock-in taps are captured.
 *   - Phase 3 (Bars 3-4 — Blackout): 100% drum mute + zero visual beat cues.
 *     Measures each tap against `beatSched_k + anchorSec` with anti-spam
 *     debounce (`max(160ms, 0.38 * beatSec)`) and missed-beat penalties.
 *   - Phase 4 (Bar 5 Beat 1 — Reveal Drop): Full modern kit + Crash returns
 *     on Beat 1 so the player immediately hears their exact drift.
 *
 * Strict CSP & Performance:
 *   - Zero external assets, zero inline styles, zero Canvas blur filters in 60fps loop.
 * ============================================================================ */
(function (global) {
  "use strict";

  var FONT_UI =
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Hiragino Sans CNS", "Microsoft JhengHei UI", "Noto Sans TC", sans-serif';
  var FONT_MONO =
    'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';

  var PRE_ROLL_SEC = 0.19;
  var SCHED_INTERVAL_MS = 20;
  var SCHED_LOOKAHEAD_SEC = 0.105;
  var ANCHOR_MIN_SEC = -0.120;
  var ANCHOR_MAX_SEC = 0.380;
  var COMPENSATION_BADGE_MS = 45;
  var BLACKOUT_MATCH_RATIO = 0.42;

  /* ---- Curated Modern Blind Beat Stages (Aligned with v36_modern_grooves_sound.md §5.1) ---- */
  var STAGES = [
    {
      id: "daily",
      isDaily: true,
      name: { "zh-Hant": "每日同拍挑戰", en: "Daily Blind Beat" },
      shortName: { "zh-Hant": "每日同拍", en: "Daily" },
      tag: { "zh-Hant": "全球同速同拍・每日更新", en: "Global daily seed · resets daily" },
      grooveId: "synth-nu-disco",
      fallbackGrooves: ["four-on-floor", "kpop-house-2step", "syncopated-strum", "campfire-folk"],
      preferredKits: ["modern-pop", "club", "indie", "folk"],
      bpm: 108,
      meter: "4/4",
      beatsPerBar: 4,
      steps: 16
    },
    {
      id: "bb-pop",
      aliases: ["lv1", "synth-nu-disco", "modern-pop-96", "modern-pop-108"],
      name: { "zh-Hant": "霓虹四拍 108", en: "Pop Pulse 108" },
      shortName: { "zh-Hant": "霓虹四拍 108", en: "Pop 108" },
      tag: { "zh-Hant": "現代流行・四拍入門", en: "Modern Pop · 4/4 Pulse" },
      grooveId: "synth-nu-disco",
      fallbackGrooves: ["four-on-floor", "kpop-house-2step", "syncopated-strum", "campfire-folk"],
      preferredKits: ["modern-pop", "folk", "cajon"],
      bpm: 108,
      meter: "4/4",
      beatsPerBar: 4,
      steps: 16
    },
    {
      id: "bb-ukg",
      aliases: ["lv2", "ukg-2step", "bb-club", "ukg-club-128"],
      name: { "zh-Hant": "碎拍浮空 128", en: "2-Step Skip 128" },
      shortName: { "zh-Hant": "碎拍浮空 128", en: "UKG 128" },
      tag: { "zh-Hant": "UKG 舞曲・16 分搖擺切分", en: "UKG / Club · Swung 2-Step" },
      grooveId: "ukg-2step",
      fallbackGrooves: ["kpop-house-2step", "four-on-floor", "city-pop-funk"],
      preferredKits: ["club", "808", "modern-pop", "folk"],
      bpm: 128,
      meter: "4/4",
      beatsPerBar: 4,
      steps: 16
    },
    {
      id: "bb-jersey",
      aliases: ["lv3", "jersey-club-bounce", "club-rush-140"],
      name: { "zh-Hant": "五連重踏 140", en: "Club Rush 140" },
      shortName: { "zh-Hant": "五連重踏 140", en: "Jersey 140" },
      tag: { "zh-Hant": "Jersey Club・高速五連大鼓", en: "Jersey Club · 140 BPM Bounce" },
      grooveId: "jersey-club-bounce",
      fallbackGrooves: ["modern-trap-808", "four-on-floor", "fast-jrock-punk"],
      preferredKits: ["club", "808", "modern-pop", "arena"],
      bpm: 140,
      meter: "4/4",
      beatsPerBar: 4,
      steps: 16
    },
    {
      id: "bb-54",
      aliases: ["lv4", "take-five-54", "boss-54-118", "boss-54-120"],
      name: { "zh-Hant": "五拍魔王 118", en: "Odd-Meter Boss 5/4" },
      shortName: { "zh-Hant": "Boss 5/4", en: "Boss 5/4" },
      tag: { "zh-Hant": "Boss 奇數拍・3+2 盲數考驗", en: "Odd-Meter 5/4 · 3+2 Boss" },
      grooveId: "take-five-54",
      fallbackGrooves: [],
      preferredKits: ["indie", "folk", "brush"],
      bpm: 118,
      meter: "5/4",
      beatsPerBar: 5,
      steps: 20
    }
  ];

  /* Daily Seed Archetypes (deterministic pool across weekdays & weekends) */
  var DAILY_WEEKDAY_POOL = [
    {
      grooveId: "synth-nu-disco",
      fallbackGrooves: ["four-on-floor", "syncopated-strum"],
      preferredKits: ["modern-pop", "folk"],
      meter: "4/4", beatsPerBar: 4, steps: 16,
      bpmMin: 96, bpmMax: 122,
      labelZh: "現代流行四拍", labelEn: "Modern Pop 4/4"
    },
    {
      grooveId: "ukg-2step",
      fallbackGrooves: ["kpop-house-2step", "four-on-floor"],
      preferredKits: ["club", "808", "folk"],
      meter: "4/4", beatsPerBar: 4, steps: 16,
      bpmMin: 122, bpmMax: 136,
      labelZh: "UKG 碎拍", labelEn: "UKG 2-Step"
    },
    {
      grooveId: "taipei-indie-groove",
      fallbackGrooves: ["indie-drive", "city-pop-funk", "syncopated-strum"],
      preferredKits: ["indie", "folk", "tape"],
      meter: "4/4", beatsPerBar: 4, steps: 16,
      bpmMin: 92, bpmMax: 116,
      labelZh: "當代獨立律動", labelEn: "Modern Indie"
    },
    {
      grooveId: "afro-amapiano",
      fallbackGrooves: ["reggaeton-dembow", "syncopated-strum"],
      preferredKits: ["club", "modern-pop", "folk"],
      meter: "4/4", beatsPerBar: 4, steps: 16,
      bpmMin: 102, bpmMax: 120,
      labelZh: "Afrobeats 切分", labelEn: "Afrobeats Bounce"
    },
    {
      grooveId: "lofi-boombap",
      fallbackGrooves: ["warm-rnb-pocket", "campfire-folk"],
      preferredKits: ["tape", "indie", "folk"],
      meter: "4/4", beatsPerBar: 4, steps: 16,
      bpmMin: 76, bpmMax: 92,
      labelZh: "慢板搖擺陷阱", labelEn: "Slow Pocket Trap"
    },
    {
      grooveId: "waltz-34",
      fallbackGrooves: ["pop-waltz-34"],
      preferredKits: ["indie", "folk", "brush"],
      meter: "3/4", beatsPerBar: 3, steps: 12,
      bpmMin: 92, bpmMax: 124,
      labelZh: "三拍圓舞盲數", labelEn: "3/4 Waltz Pulse"
    },
    {
      grooveId: "jersey-club-bounce",
      fallbackGrooves: ["modern-trap-808", "four-on-floor"],
      preferredKits: ["club", "808", "modern-pop"],
      meter: "4/4", beatsPerBar: 4, steps: 16,
      bpmMin: 130, bpmMax: 138,
      labelZh: "五連重踏舞曲", labelEn: "Jersey Club Rush"
    }
  ];

  var DAILY_WEEKEND_BOSS = {
    grooveId: "take-five-54",
    fallbackGrooves: [],
    preferredKits: ["indie", "folk", "brush"],
    meter: "5/4", beatsPerBar: 5, steps: 20,
    bpmMin: 108, bpmMax: 124,
    labelZh: "週末 5/4 奇數拍", labelEn: "Weekend 5/4 Odd Meter"
  };

  /* Built-in fallback groove patterns so Blind Beat plays cleanly even without external grooves */
  var FALLBACK_PATTERNS = {
    "4/4": {
      id: "bb-fallback-44",
      name: { "zh-Hant": "現代流行四拍", en: "Modern Pop 4/4" },
      meter: "4/4",
      beatsPerBar: 4,
      steps: 16,
      swing: 0,
      defaultKit: "modern-pop",
      chorus: {
        kick:    [0.98, 0, 0, 0, 0.90, 0, 0, 0, 0.96, 0, 0, 0, 0.90, 0, 0.42, 0],
        snare:   [0, 0, 0, 0, 0.94, 0, 0, 0, 0, 0, 0, 0, 0.96, 0, 0, 0.24],
        hat:     [0.58, 0.24, 0.80, 0.24, 0.56, 0.24, 0.80, 0.24, 0.58, 0.24, 0.80, 0.24, 0.56, 0.24, 0.84, 0.26],
        rim:     [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.24, 0, 0, 0, 0.28],
        openHat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]
      }
    },
    "3/4": {
      id: "bb-fallback-34",
      name: { "zh-Hant": "三拍節奏 3/4", en: "3/4 Pulse" },
      meter: "3/4",
      beatsPerBar: 3,
      steps: 12,
      swing: 0,
      defaultKit: "indie",
      chorus: {
        kick:  [0.96, 0, 0, 0, 0, 0, 0, 0, 0.52, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.84, 0, 0, 0, 0.78, 0, 0, 0],
        hat:   [0.64, 0, 0.42, 0, 0.58, 0, 0.42, 0, 0.58, 0, 0.46, 0],
        rim:   [0, 0, 0, 0, 0.34, 0, 0, 0, 0.34, 0, 0, 0]
      }
    },
    "5/4": {
      id: "bb-fallback-54",
      name: { "zh-Hant": "五四拍 3+2", en: "5/4 Odd Meter" },
      meter: "5/4",
      beatsPerBar: 5,
      steps: 20,
      swing: 0,
      defaultKit: "indie",
      chorus: {
        kick:  [0.98, 0, 0, 0, 0, 0, 0.44, 0, 0, 0, 0, 0, 0.90, 0, 0, 0, 0, 0, 0.48, 0],
        snare: [0, 0, 0, 0, 0, 0, 0, 0, 0.86, 0, 0, 0, 0, 0, 0, 0, 0.90, 0, 0, 0],
        hat:   [0.68, 0, 0.44, 0, 0.58, 0, 0.44, 0, 0.62, 0, 0.44, 0, 0.66, 0, 0.44, 0, 0.60, 0, 0.48, 0],
        rim:   [0, 0, 0, 0, 0.42, 0, 0, 0, 0, 0, 0, 0, 0.46, 0, 0, 0, 0, 0, 0, 0]
      }
    }
  };

  /* 6-Tier Taiwanese Bandroom Ranks (v36_lexicon_bible.md §6.2 C) */
  var RANKS = {
    "S+": {
      tier: "S+",
      title: { "zh-Hant": "人形節拍器", en: "Human Metronome" },
      comment: {
        "zh-Hant": "「鼓手今天真的可以不用來了。」",
        en: "“Tell the drummer to stay home.”"
      }
    },
    S: {
      tier: "S",
      title: { "zh-Hant": "錄音室等級", en: "Studio Pocket" },
      comment: {
        "zh-Hant": "「進錄音室直接 One Take 收工。」",
        en: "“One-take ready for the studio.”"
      }
    },
    A: {
      tier: "A",
      title: { "zh-Hant": "穩健樂團手", en: "Tight Bandmate" },
      comment: {
        "zh-Hant": "「主歌副歌都接得住，團長很放心。」",
        en: "“Solid pocket—the band trusts you.”"
      }
    },
    "B-RUSH": {
      tier: "B",
      title: { "zh-Hant": "熱血搶拍王", en: "Eager Rusher" },
      comment: {
        "zh-Hant": "「越打越趕，副歌比原曲快了半條街。」",
        en: "“Too hyped—you arrived before Beat 1.”"
      }
    },
    "B-DRAG": {
      tier: "B",
      title: { "zh-Hant": "佛系拖拍手", en: "Laid-Back Dragger" },
      comment: {
        "zh-Hant": "「你說這叫 Lay Back，團友說你掉拍了。」",
        en: "“You call it laid-back; the band calls it late.”"
      }
    },
    C: {
      tier: "C",
      title: { "zh-Hant": "自由拍大師", en: "Rubato Maverick" },
      comment: {
        "zh-Hant": "「拍子只是參考，你活在自己的時區。」",
        en: "“Tempo is merely a suggestion to you.”"
      }
    },
    INCOMPLETE: {
      tier: "—",
      title: { "zh-Hant": "未完成盲拍", en: "Incomplete Run" },
      comment: {
        "zh-Hant": "「偵測到漏拍或連續誤觸，請依單拍穩定敲擊再試一次。」",
        en: "“Missed beats or rapid spamming detected—tap once per beat and try again.”"
      }
    }
  };

  /* ---- Deterministic Math, Hash & Seed Helpers ---- */
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function fnv1a32(str) {
    var s = String(str || "");
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function formatDateKey(input) {
    if (typeof input === "string") {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
      if (m) return m[1] + "-" + m[2] + "-" + m[3];
    }
    var d = input instanceof Date ? input : new Date();
    var y = d.getFullYear();
    var mo = String(d.getMonth() + 1);
    var da = String(d.getDate());
    return y + "-" + (mo.length < 2 ? "0" + mo : mo) + "-" + (da.length < 2 ? "0" + da : da);
  }

  function getUtcDayOfWeek(dateKey) {
    var parts = String(dateKey || "").split("-");
    if (parts.length !== 3) return 1;
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (!isFinite(y) || !isFinite(m) || !isFinite(d)) return 1;
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  }

  function computeMedian(values) {
    if (!values || !values.length) return 0;
    var arr = values.slice().sort(function (a, b) { return a - b; });
    var mid = arr.length >> 1;
    if (arr.length % 2 === 1) return arr[mid];
    return (arr[mid - 1] + arr[mid]) * 0.5;
  }

  function round1(v) {
    return Math.round(v * 10) / 10;
  }

  /* ---- Deterministic Daily Blind Beat Seed Generator ---- */
  function generateDailyBlindConfig(dateStr) {
    var dateKey = formatDateKey(dateStr);
    var seed = fnv1a32("pd-blind:" + dateKey);
    var rng = mulberry32(seed);
    var dow = getUtcDayOfWeek(dateKey);
    var isWeekend = (dow === 0 || dow === 5 || dow === 6);

    var pick;
    if (isWeekend && rng() < 0.42) {
      pick = DAILY_WEEKEND_BOSS;
    } else {
      var idx = Math.floor(rng() * DAILY_WEEKDAY_POOL.length);
      pick = DAILY_WEEKDAY_POOL[idx] || DAILY_WEEKDAY_POOL[0];
    }

    var span = Math.max(0, pick.bpmMax - pick.bpmMin);
    /* Pick clean even BPM values for musical readability */
    var rawBpm = pick.bpmMin + Math.floor(rng() * (span + 1));
    var bpm = clamp(Math.round(rawBpm / 2) * 2, 76, 138);

    return {
      id: "daily",
      isDaily: true,
      dailyDate: dateKey,
      seed: seed,
      grooveId: pick.grooveId,
      fallbackGrooves: pick.fallbackGrooves.slice(),
      preferredKits: pick.preferredKits.slice(),
      bpm: bpm,
      meter: pick.meter,
      beatsPerBar: pick.beatsPerBar,
      steps: pick.steps,
      name: {
        "zh-Hant": "每日同拍 · " + bpm + " BPM",
        en: "Daily Beat · " + bpm + " BPM"
      },
      shortName: {
        "zh-Hant": "每日同拍",
        en: "Daily"
      },
      tag: {
        "zh-Hant": dateKey + " · " + pick.labelZh + " · " + pick.meter,
        en: dateKey + " · " + pick.labelEn + " · " + pick.meter
      }
    };
  }

  /* ---- Kit & Groove Safe Resolvers ---- */
  function resolveChallengeKit(preferredIds, fallbackId) {
    var kitsMap = (global.PocketDrumSamples && global.PocketDrumSamples.KIT_MASTER)
      ? global.PocketDrumSamples.KIT_MASTER
      : null;
    var list = Array.isArray(preferredIds) ? preferredIds : [];
    for (var i = 0; i < list.length; i += 1) {
      var id = list[i];
      if (!kitsMap || kitsMap[id]) return id;
    }
    if (fallbackId && (!kitsMap || kitsMap[fallbackId])) return fallbackId;
    if (kitsMap && kitsMap.folk) return "folk";
    return fallbackId || "folk";
  }

  function meterToBeatsPerBar(meter) {
    if (meter === "5/4") return 5;
    if (meter === "3/4") return 3;
    if (meter === "6/8") return 2;
    return 4;
  }

  function meterToSteps(meter) {
    if (meter === "5/4") return 20;
    if (meter === "3/4") return 12;
    if (meter === "6/8") return 12;
    return 16;
  }

  function findGrooveById(groovesList, id) {
    if (!Array.isArray(groovesList) || !id) return null;
    for (var i = 0; i < groovesList.length; i += 1) {
      if (groovesList[i] && groovesList[i].id === id) return groovesList[i];
    }
    return null;
  }

  function findStageDef(stageId) {
    if (!stageId) return STAGES[1];
    var key = String(stageId).toLowerCase();
    for (var i = 0; i < STAGES.length; i += 1) {
      var st = STAGES[i];
      if (st.id === key) return st;
      if (st.aliases && st.aliases.indexOf(key) >= 0) return st;
    }
    return null;
  }

  function resolveStageConfig(stageOrParams, groovesList) {
    var params = (typeof stageOrParams === "string")
      ? { stage: stageOrParams }
      : (stageOrParams && typeof stageOrParams === "object" ? stageOrParams : {});

    var base;
    if (params.daily || params.stage === "daily") {
      var dateInput = (typeof params.daily === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.daily))
        ? params.daily
        : undefined;
      base = generateDailyBlindConfig(dateInput);
    } else {
      var found = findStageDef(params.stage || params.groove);
      base = found ? Object.assign({}, found) : Object.assign({}, STAGES[1]);
    }

    /* Apply explicit custom overrides from deep links (?bpm=&meter=&groove=) */
    var grooveObj = null;
    var requestedGrooveId = params.groove || base.grooveId;
    if (requestedGrooveId) {
      grooveObj = findGrooveById(groovesList, requestedGrooveId);
    }
    if (!grooveObj && base.fallbackGrooves) {
      for (var fi = 0; fi < base.fallbackGrooves.length; fi += 1) {
        grooveObj = findGrooveById(groovesList, base.fallbackGrooves[fi]);
        if (grooveObj) break;
      }
    }

    var meter = (params.meter === "3/4" || params.meter === "4/4" || params.meter === "5/4")
      ? params.meter
      : (grooveObj && (grooveObj.meter === "3/4" || grooveObj.meter === "4/4" || grooveObj.meter === "5/4")
        ? grooveObj.meter
        : (base.meter || "4/4"));

    /* If explicit meter conflicts with matched groove, pick a matching groove or fallback pattern */
    if (grooveObj && grooveObj.meter !== meter) {
      grooveObj = null;
      if (Array.isArray(groovesList)) {
        for (var gi = 0; gi < groovesList.length; gi += 1) {
          if (groovesList[gi] && groovesList[gi].meter === meter) {
            grooveObj = groovesList[gi];
            break;
          }
        }
      }
    }

    if (!grooveObj) {
      grooveObj = FALLBACK_PATTERNS[meter] || FALLBACK_PATTERNS["4/4"];
    }

    var bpm = (typeof params.bpm === "number" && isFinite(params.bpm) && params.bpm >= 50 && params.bpm <= 200)
      ? Math.round(params.bpm)
      : (params.bpm && isFinite(Number(params.bpm))
        ? clamp(Math.round(Number(params.bpm)), 50, 200)
        : base.bpm);

    var beatsPerBar = grooveObj.beatsPerBar || meterToBeatsPerBar(meter);
    var steps = grooveObj.steps || meterToSteps(meter);
    var kitPrefs = [];
    if (params.kit) kitPrefs.push(params.kit);
    if (base.preferredKits) {
      for (var k = 0; k < base.preferredKits.length; k += 1) kitPrefs.push(base.preferredKits[k]);
    }
    if (grooveObj.defaultKit) kitPrefs.push(grooveObj.defaultKit);
    var kit = resolveChallengeKit(kitPrefs, "folk");

    var isCustomOverride = Boolean(
      !base.isDaily && (
        (params.bpm && Math.round(Number(params.bpm)) !== base.bpm) ||
        (params.groove && params.groove !== base.grooveId)
      )
    );

    var nameObj = isCustomOverride
      ? {
          "zh-Hant": ((grooveObj.name && grooveObj.name["zh-Hant"]) || "盲拍挑戰") + " " + bpm,
          en: ((grooveObj.name && grooveObj.name.en) || "Blind Beat") + " " + bpm
        }
      : base.name;

    var tagObj = isCustomOverride
      ? {
          "zh-Hant": bpm + " BPM · " + meter + " 好友同關",
          en: bpm + " BPM · " + meter + " Match"
        }
      : base.tag;

    return {
      id: base.id,
      isDaily: Boolean(base.isDaily),
      dailyDate: base.dailyDate || null,
      name: nameObj,
      shortName: base.shortName || nameObj,
      tag: tagObj,
      bpm: bpm,
      meter: meter,
      beatsPerBar: beatsPerBar,
      steps: steps,
      grooveId: grooveObj.id || requestedGrooveId,
      groove: grooveObj,
      kit: kit
    };
  }

  function getStageList(dateStr) {
    var dailyCfg = generateDailyBlindConfig(dateStr);
    var out = [dailyCfg];
    for (var i = 1; i < STAGES.length; i += 1) {
      out.push(Object.assign({}, STAGES[i]));
    }
    return out;
  }

  /* ---- Pure Deterministic Timing & Scoring Core (Node-Testable) ---- */

  function buildBeatGridSec(t0Sec, bpm, totalBeats) {
    var beatSec = 60.0 / clamp(Number(bpm) || 108, 40, 220);
    var grid = [];
    for (var i = 0; i < totalBeats; i += 1) {
      grid.push(t0Sec + i * beatSec);
    }
    return grid;
  }

  function filterTapDebounce(tapsSec, beatSec) {
    if (!Array.isArray(tapsSec) || !tapsSec.length) {
      return { accepted: [], debouncedCount: 0 };
    }
    var sorted = tapsSec.filter(function (v) {
      return typeof v === "number" && isFinite(v);
    }).sort(function (a, b) { return a - b; });
    var minGap = Math.max(0.160, (beatSec || 0.5) * 0.38);
    var accepted = [];
    var debouncedCount = 0;
    for (var i = 0; i < sorted.length; i += 1) {
      if (!accepted.length) {
        accepted.push(sorted[i]);
      } else if (sorted[i] - accepted[accepted.length - 1] < minGap) {
        debouncedCount += 1;
      } else {
        accepted.push(sorted[i]);
      }
    }
    return { accepted: accepted, debouncedCount: debouncedCount };
  }

  /**
   * Computes hardware/Bluetooth + touch anchor offset from Bar 2 lock-in taps.
   * Disjoint causal window guarantees AirPods +215ms compensation works up to 140+ BPM
   * while rejecting outliers > ±0.45 beat from beat/cluster.
   */
  function computeAnchorSec(lockInTapsSec, lockInBeatsSec, beatSec) {
    var bSec = (typeof beatSec === "number" && beatSec > 0.15) ? beatSec : 0.555;
    var filtered = filterTapDebounce(lockInTapsSec, bSec);
    var taps = filtered.accepted;
    var beats = Array.isArray(lockInBeatsSec) ? lockInBeatsSec : [];
    if (!taps.length || !beats.length) {
      return {
        anchorSec: 0,
        anchorMs: 0,
        validCount: 0,
        matchedDiffsMs: [],
        compensated: false
      };
    }

    /* Causal disjoint window: humans don't tap >135ms early, whereas BT A2DP can lag up to +380ms */
    var negLim = -Math.min(0.135, bSec * 0.35);
    var posLim = Math.min(ANCHOR_MAX_SEC, Math.max(bSec * 0.45, bSec - 0.145));
    var used = {};
    var rawDiffs = [];

    for (var bi = 0; bi < beats.length; bi += 1) {
      var bTime = beats[bi];
      var bestIdx = -1;
      var bestScore = Infinity;
      var bestDiff = 0;
      for (var ti = 0; ti < taps.length; ti += 1) {
        if (used[ti]) continue;
        var d = taps[ti] - bTime;
        if (d < negLim || d > posLim) continue;
        /* Prefer smallest absolute deviation from a modest positive latency prior (+30ms) */
        var score = Math.abs(d - 0.03);
        if (score < bestScore) {
          bestScore = score;
          bestIdx = ti;
          bestDiff = d;
        }
      }
      if (bestIdx >= 0) {
        used[bestIdx] = true;
        rawDiffs.push(bestDiff);
      }
    }

    if (!rawDiffs.length) {
      return {
        anchorSec: 0,
        anchorMs: 0,
        validCount: 0,
        matchedDiffsMs: [],
        compensated: false
      };
    }

    /* Outlier rejection around median (±0.45 beat, capped at 140ms spread) */
    var med0 = computeMedian(rawDiffs);
    var spreadMax = Math.min(0.140, bSec * 0.45);
    var clean = [];
    for (var ri = 0; ri < rawDiffs.length; ri += 1) {
      if (Math.abs(rawDiffs[ri] - med0) <= spreadMax) {
        clean.push(rawDiffs[ri]);
      }
    }

    var finalSet = clean.length ? clean : rawDiffs;
    var anchorSec = clamp(computeMedian(finalSet), ANCHOR_MIN_SEC, ANCHOR_MAX_SEC);
    var anchorMs = Math.round(anchorSec * 1000);

    return {
      anchorSec: anchorSec,
      anchorMs: anchorMs,
      validCount: finalSet.length,
      matchedDiffsMs: finalSet.map(function (d) { return round1(d * 1000); }),
      compensated: anchorMs > COMPENSATION_BADGE_MS
    };
  }

  /**
   * Evaluates Bars 3-4 blackout taps against `beatSched_k + anchorSec` with
   * strict anti-cheese guards (debounce, spam detection, missed-beat penalties).
   */
  function evaluateBlackoutRun(rawTapsSec, blackoutBeatsSec, anchorSec, beatSec) {
    var bSec = (typeof beatSec === "number" && beatSec > 0.15) ? beatSec : 0.555;
    var bMs = bSec * 1000;
    var beats = Array.isArray(blackoutBeatsSec) ? blackoutBeatsSec : [];
    var n = beats.length;
    var aSec = (typeof anchorSec === "number" && isFinite(anchorSec)) ? anchorSec : 0;
    var matchWin = bSec * BLACKOUT_MATCH_RATIO;
    var missPenaltyMs = Math.round(bMs * BLACKOUT_MATCH_RATIO);

    if (n === 0) {
      return {
        valid: false,
        invalidReason: "empty",
        totalBeats: 0,
        hitCount: 0,
        missCount: 0,
        spamCount: 0,
        debouncedCount: 0,
        extraTapCount: 0,
        maeMs: 0,
        biasMs: 0,
        sdMs: 0,
        ioiSdMs: 0,
        driftSlopeMsPerBeat: 0,
        beatErrorsMs: [],
        beatStates: [],
        diagCode: "incomplete"
      };
    }

    var spanStart = beats[0] + aSec - bSec * 0.45;
    var spanEnd = beats[n - 1] + aSec + bSec * 0.45;
    var inSpan = (Array.isArray(rawTapsSec) ? rawTapsSec : []).filter(function (t) {
      return typeof t === "number" && isFinite(t) && t >= spanStart && t <= spanEnd;
    });

    var filtered = filterTapDebounce(inSpan, bSec);
    var accepted = filtered.accepted;
    var debouncedCount = filtered.debouncedCount;

    /* Global closest-pair assignment within ±0.42 beat */
    var pairs = [];
    for (var bi = 0; bi < n; bi += 1) {
      var expected = beats[bi] + aSec;
      for (var ti = 0; ti < accepted.length; ti += 1) {
        var diff = accepted[ti] - expected;
        if (Math.abs(diff) <= matchWin) {
          pairs.push({ bi: bi, ti: ti, diff: diff, absDiff: Math.abs(diff) });
        }
      }
    }
    pairs.sort(function (a, b) { return a.absDiff - b.absDiff; });

    var matchedBeat = new Array(n);
    var usedTap = {};
    for (var pi = 0; pi < pairs.length; pi += 1) {
      var p = pairs[pi];
      if (matchedBeat[p.bi] !== undefined || usedTap[p.ti]) continue;
      matchedBeat[p.bi] = {
        ti: p.ti,
        tapSec: accepted[p.ti],
        errMsExact: p.diff * 1000
      };
      usedTap[p.ti] = true;
    }

    var beatErrorsMs = [];
    var beatStates = [];
    var hitExactErrs = [];
    var hitIndices = [];
    var hitTapTimes = [];
    var absSum = 0;
    var hitCount = 0;

    for (var k = 0; k < n; k += 1) {
      var m = matchedBeat[k];
      if (m) {
        hitCount += 1;
        hitExactErrs.push(m.errMsExact);
        hitIndices.push(k);
        hitTapTimes.push(m.tapSec);
        beatErrorsMs.push(Math.round(m.errMsExact));
        beatStates.push("hit");
        absSum += Math.abs(m.errMsExact);
      } else {
        beatErrorsMs.push(null);
        beatStates.push("miss");
        absSum += missPenaltyMs;
      }
    }

    var usedCount = Object.keys(usedTap).length;
    var extraTapCount = Math.max(0, accepted.length - usedCount);
    var spamCount = debouncedCount + extraTapCount;
    var missCount = n - hitCount;
    var hitRate = hitCount / n;

    var isSpamCheating = (spamCount > 2) || (debouncedCount >= 3) || (inSpan.length > n + 2);
    var isIncomplete = (hitRate < 0.75);
    var valid = !isSpamCheating && !isIncomplete;
    var invalidReason = isSpamCheating ? "spam" : (isIncomplete ? "incomplete" : null);

    var maeMs = round1(absSum / n);
    var biasSum = 0;
    for (var hi = 0; hi < hitExactErrs.length; hi += 1) biasSum += hitExactErrs[hi];
    var biasExact = hitExactErrs.length ? (biasSum / hitExactErrs.length) : 0;
    var biasMs = round1(biasExact);

    var varSum = 0;
    for (var si = 0; si < hitExactErrs.length; si += 1) {
      var dErr = hitExactErrs[si] - biasExact;
      varSum += dErr * dErr;
    }
    var sdMs = hitExactErrs.length ? round1(Math.sqrt(varSum / hitExactErrs.length)) : missPenaltyMs;

    /* Inter-onset interval steadiness (ms SD relative to beatSec) */
    var ioiErrs = [];
    for (var ii = 1; ii < hitIndices.length; ii += 1) {
      var stepDelta = hitIndices[ii] - hitIndices[ii - 1];
      if (stepDelta === 1) {
        ioiErrs.push((hitTapTimes[ii] - hitTapTimes[ii - 1]) * 1000 - bMs);
      }
    }
    var ioiSdMs = 0;
    if (ioiErrs.length >= 2) {
      var ioiMean = 0;
      for (var im = 0; im < ioiErrs.length; im += 1) ioiMean += ioiErrs[im];
      ioiMean /= ioiErrs.length;
      var ioiVar = 0;
      for (var iv = 0; iv < ioiErrs.length; iv += 1) {
        var idiff = ioiErrs[iv] - ioiMean;
        ioiVar += idiff * idiff;
      }
      ioiSdMs = round1(Math.sqrt(ioiVar / ioiErrs.length));
    }

    /* Drift slope across matched blackout beats (ms per beat) */
    var driftSlopeMsPerBeat = 0;
    if (hitExactErrs.length >= 2) {
      var meanX = 0;
      for (var xi = 0; xi < hitIndices.length; xi += 1) meanX += hitIndices[xi];
      meanX /= hitIndices.length;
      var num = 0;
      var den = 0;
      for (var li = 0; li < hitIndices.length; li += 1) {
        var dx = hitIndices[li] - meanX;
        num += dx * (hitExactErrs[li] - biasExact);
        den += dx * dx;
      }
      if (den > 1e-6) driftSlopeMsPerBeat = round1(num / den);
    }

    var diagCode = "pocket";
    if (!valid) {
      diagCode = "incomplete";
    } else if (maeMs <= 8 && sdMs <= 10) {
      diagCode = "deadOn";
    } else if (sdMs > 28 && Math.abs(biasMs) < 15) {
      diagCode = "drift";
    } else if (maeMs <= 20 && Math.abs(biasMs) <= 10) {
      diagCode = "pocket";
    } else if (biasMs < -8) {
      diagCode = "rush";
    } else if (biasMs > 8) {
      diagCode = "drag";
    }

    var lastBeatErrMs = null;
    for (var lb = n - 1; lb >= 0; lb -= 1) {
      if (beatErrorsMs[lb] !== null) {
        lastBeatErrMs = beatErrorsMs[lb];
        break;
      }
    }

    return {
      valid: valid,
      invalidReason: invalidReason,
      totalBeats: n,
      hitCount: hitCount,
      missCount: missCount,
      hitRate: round1(hitRate * 100),
      spamCount: spamCount,
      debouncedCount: debouncedCount,
      extraTapCount: extraTapCount,
      missPenaltyMs: missPenaltyMs,
      maeMs: maeMs,
      biasMs: biasMs,
      sdMs: sdMs,
      ioiSdMs: ioiSdMs,
      driftSlopeMsPerBeat: driftSlopeMsPerBeat,
      lastBeatErrMs: lastBeatErrMs,
      beatErrorsMs: beatErrorsMs,
      beatStates: beatStates,
      diagCode: diagCode
    };
  }

  function classifyRank(metrics) {
    if (!metrics || !metrics.valid) {
      return Object.assign({ code: "INCOMPLETE" }, RANKS.INCOMPLETE);
    }
    var mae = metrics.maeMs;
    var sd = metrics.sdMs;
    var bias = metrics.biasMs;

    if (mae <= 8 && sd <= 10) return Object.assign({ code: "S+" }, RANKS["S+"]);
    if (mae <= 15 && sd <= 18) return Object.assign({ code: "S" }, RANKS.S);
    if (mae <= 28 && sd <= 30) return Object.assign({ code: "A" }, RANKS.A);
    if (mae <= 45 && sd <= 38) {
      if (bias < 0) return Object.assign({ code: "B-RUSH" }, RANKS["B-RUSH"]);
      return Object.assign({ code: "B-DRAG" }, RANKS["B-DRAG"]);
    }
    return Object.assign({ code: "C" }, RANKS.C);
  }

  /* ---- Log-Normal CDF Percentile Model (Stage-Calibrated, Strictly Monotonic) ---- */
  var PERCENTILE_STAGE_PARAMS = {
    "bb-pop":    { medianMs: 28, sigma: 0.56 },
    "bb-ukg":    { medianMs: 31, sigma: 0.58 },
    "bb-jersey": { medianMs: 33, sigma: 0.60 },
    "bb-54":     { medianMs: 40, sigma: 0.62 }
  };

  function erfApprox(x) {
    /* Abramowitz & Stegun 7.1.26 (max error < 1.5e-7, strictly monotonic on R) */
    var sign = x < 0 ? -1 : 1;
    var ax = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * ax);
    var poly = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    return sign * (1 - poly * Math.exp(-ax * ax));
  }

  function normalCdf(z) {
    if (!isFinite(z)) return z > 0 ? 1 : 0;
    return 0.5 * (1 + erfApprox(z / Math.SQRT2));
  }

  function getPercentileParams(stageOrOpts) {
    var opts = (typeof stageOrOpts === "string")
      ? { stageId: stageOrOpts }
      : (stageOrOpts && typeof stageOrOpts === "object" ? stageOrOpts : {});
    var sid = opts.stageId || opts.stage || "";
    if (sid && sid !== "daily") {
      var found = findStageDef(sid);
      if (found && PERCENTILE_STAGE_PARAMS[found.id]) {
        return {
          medianMs: PERCENTILE_STAGE_PARAMS[found.id].medianMs,
          sigma: PERCENTILE_STAGE_PARAMS[found.id].sigma
        };
      }
      if (PERCENTILE_STAGE_PARAMS[sid]) {
        return {
          medianMs: PERCENTILE_STAGE_PARAMS[sid].medianMs,
          sigma: PERCENTILE_STAGE_PARAMS[sid].sigma
        };
      }
    }

    var bpm = clamp(Number(opts.bpm) || 108, 50, 200);
    var meter = opts.meter || (opts.beatsPerBar === 5 ? "5/4" : (opts.beatsPerBar === 3 ? "3/4" : "4/4"));
    var medianMs = 28;
    var sigma = 0.56;

    if (meter === "5/4") {
      medianMs *= 1.40;
      sigma += 0.05;
    } else if (meter === "3/4") {
      medianMs *= 1.12;
      sigma += 0.02;
    }

    if (bpm < 96) {
      medianMs += (96 - bpm) * 0.35;
      if (bpm <= 88) sigma += 0.02;
    } else if (bpm > 122) {
      medianMs += (bpm - 122) * 0.22;
      if (bpm >= 128) sigma += 0.02;
    }

    return {
      medianMs: round1(clamp(medianMs, 24, 52)),
      sigma: Math.round(clamp(sigma, 0.45, 0.72) * 100) / 100
    };
  }

  /**
   * Computes integer percentile 1..99 ("Beat X% of challengers") from MAE (ms)
   * using a difficulty-calibrated Log-Normal survival function:
   *   P(MAE_pop > maeMs) = Phi((ln(medianMs) - ln(maeMs)) / sigma)
   * Strictly non-increasing with respect to maeMs.
   */
  function computePercentile(maeMs, stageOrOpts) {
    if (typeof maeMs !== "number" || isNaN(maeMs)) return 1;
    if (maeMs <= 0) return 99;
    if (!isFinite(maeMs)) return 1;
    var p = getPercentileParams(stageOrOpts);
    var mu = Math.log(p.medianMs);
    var z = (mu - Math.log(maeMs)) / p.sigma;
    var pct = normalCdf(z) * 100;
    return clamp(Math.round(pct), 1, 99);
  }

  /**
   * End-to-end pure scoring pipeline (used by both live engine and Node unit tests).
   */
  function scoreBlindBeatRun(opts) {
    var cfg = opts || {};
    var bpm = clamp(Number(cfg.bpm) || 108, 40, 220);
    var bpb = cfg.beatsPerBar || meterToBeatsPerBar(cfg.meter || "4/4");
    var beatSec = 60.0 / bpm;
    var t0Sec = (typeof cfg.t0Sec === "number" && isFinite(cfg.t0Sec)) ? cfg.t0Sec : 0;
    var anchorBars = (cfg.anchorBars === 2) ? 2 : 1;
    var meterStr = cfg.meter || (bpb === 5 ? "5/4" : (bpb === 3 ? "3/4" : "4/4"));

    var lockInStart = bpb;
    var lockInCount = bpb * anchorBars;
    var blackoutStart = lockInStart + lockInCount;
    var blackoutCount = bpb * 2;
    var totalGridBeats = blackoutStart + blackoutCount + bpb;

    var grid = buildBeatGridSec(t0Sec, bpm, totalGridBeats);
    var lockInBeats = grid.slice(lockInStart, lockInStart + lockInCount);
    var blackoutBeats = grid.slice(blackoutStart, blackoutStart + blackoutCount);

    var lockInput = Array.isArray(cfg.lockInTapsSec) ? cfg.lockInTapsSec : (Array.isArray(cfg.allTapsSec) ? cfg.allTapsSec : []);
    var blindInput = Array.isArray(cfg.blackoutTapsSec) ? cfg.blackoutTapsSec : (Array.isArray(cfg.allTapsSec) ? cfg.allTapsSec : []);

    var anchor = computeAnchorSec(lockInput, lockInBeats, beatSec);
    var evalRes = evaluateBlackoutRun(blindInput, blackoutBeats, anchor.anchorSec, beatSec);

    /* If fewer than 2 valid lock-in taps existed, mark invalid cleanly */
    if (anchor.validCount < 2 && evalRes.valid) {
      evalRes.valid = false;
      evalRes.invalidReason = "no_anchor";
      evalRes.diagCode = "incomplete";
    }

    var rank = classifyRank(evalRes);
    var pctOpts = {
      stageId: cfg.stageId || cfg.stage || null,
      bpm: bpm,
      meter: meterStr,
      beatsPerBar: bpb
    };
    var percentile = evalRes.valid ? computePercentile(evalRes.maeMs, pctOpts) : null;
    var percentileParams = getPercentileParams(pctOpts);

    return Object.assign({}, evalRes, {
      mode: "blind",
      bpm: bpm,
      beatsPerBar: bpb,
      meter: meterStr,
      anchorSec: anchor.anchorSec,
      anchorMs: anchor.anchorMs,
      anchorValidCount: anchor.validCount,
      compensated: anchor.compensated,
      anchorExtended: anchorBars > 1,
      percentile: percentile,
      percentileParams: percentileParams,
      rank: rank
    });
  }

  /* ---- Runtime Interactive Controller (`PocketBlindBeat.create(deps)`) ---- */

  function create(deps) {
    var d = deps || {};
    var engine = d.engine || null;
    var canvas = d.canvas || null;
    var padBtn = d.padBtn || null;
    var startBtn = d.startBtn || null;
    var hudBadge = d.hudBadge || null;
    var hudMetric = d.hudMetric || null;
    var hudFeedback = d.hudFeedback || null;
    var getGrooves = (typeof d.getGrooves === "function")
      ? d.getGrooves
      : function () { return Array.isArray(d.grooves) ? d.grooves : []; };
    var getLang = (typeof d.getLang === "function")
      ? d.getLang
      : function () { return "zh-Hant"; };
    var tFn = (typeof d.t === "function") ? d.t : null;
    var setAudioSessionType = (typeof d.setAudioSessionType === "function")
      ? d.setAudioSessionType
      : function () {};
    var onStart = (typeof d.onStart === "function") ? d.onStart : function () {};
    var onComplete = (typeof d.onComplete === "function") ? d.onComplete : function () {};
    var onPhaseChange = (typeof d.onPhaseChange === "function") ? d.onPhaseChange : function () {};
    var onAbort = (typeof d.onAbort === "function") ? d.onAbort : function () {};

    var state = {
      active: false,
      phase: "idle", /* idle | listen | anchor | blackout | reveal | finished | aborted */
      runGen: 0,
      stageConfig: resolveStageConfig("bb-pop", getGrooves()),
      t0Sec: 0,
      beatSec: 60 / 108,
      stepSec: 60 / 108 / 4,
      anchorBars: 1,
      anchorExtended: false,
      nextStepIdx: 0,
      nextStepAudioSec: 0,
      revealTriggered: false,
      revealAudioSec: 0,
      finishAudioSec: 0,
      blackoutStartAudioSec: 0,
      blackoutChoked: false,
      clockOffsetSec: 0,
      clockSamples: [],
      allTapsSec: [],
      lastAcceptedTapSec: -10,
      liveAnchorMs: 0,
      liveAnchorCount: 0,
      lastResult: null,
      abortReason: null,
      ripples: [],
      blackoutPulses: [],
      scheduledHits: [],
      beatFlashAge: 10,
      lastBeatVisualIdx: -1,
      revealFlashAge: 10,
      schedTimerId: 0,
      rafId: 0,
      lastFrameMs: 0,
      ctxStateHandler: null,
      boundCtx: null
    };

    var palette = {
      bg: "#181512",
      recessed: "#100E0C",
      surface: "#25201B",
      surface2: "#322C25",
      line: "rgba(245, 240, 230, 0.12)",
      ink: "#F5F0E6",
      inkMuted: "#BDB2A3",
      inkFaint: "#A39686",
      accent: "#EA883C",
      accentRgb: "234, 136, 60",
      live: "#5CE0AE",
      liveRgb: "92, 224, 174",
      rec: "#FF7B6B"
    };

    var reducedMotion = false;
    try {
      if (typeof window !== "undefined" && window.matchMedia) {
        reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      }
    } catch (_) {}

    function isEn() {
      return getLang() === "en";
    }

    function tr(key, zhFallback, enFallback, vars) {
      var text = null;
      if (tFn && key) {
        try {
          var v = tFn(key, vars);
          if (v && v !== key) text = v;
        } catch (_) {}
      }
      if (!text) text = isEn() ? enFallback : zhFallback;
      if (vars && text) {
        for (var k in vars) {
          if (Object.prototype.hasOwnProperty.call(vars, k)) {
            text = text.replace(new RegExp("\\{" + k + "\\}", "g"), String(vars[k]));
          }
        }
      }
      return text;
    }

    function readPalette() {
      if (typeof window === "undefined" || typeof document === "undefined" || !window.getComputedStyle) return;
      try {
        var cs = window.getComputedStyle(document.body);
        var getVar = function (name, fb) {
          var val = cs.getPropertyValue(name);
          return (val && val.trim()) ? val.trim() : fb;
        };
        palette.bg = getVar("--stage-bg", palette.bg);
        palette.recessed = getVar("--stage-recessed", palette.recessed);
        palette.surface = getVar("--stage-surface", palette.surface);
        palette.surface2 = getVar("--stage-surface-2", palette.surface2);
        palette.line = getVar("--stage-line", palette.line);
        palette.ink = getVar("--stage-ink", palette.ink);
        palette.inkMuted = getVar("--stage-ink-muted", palette.inkMuted);
        palette.inkFaint = getVar("--stage-ink-faint", palette.inkFaint);
        palette.accent = getVar("--stage-accent", palette.accent);
        palette.accentRgb = getVar("--stage-accent-rgb", palette.accentRgb);
        palette.live = getVar("--stage-live", palette.live);
        palette.liveRgb = getVar("--stage-live-rgb", palette.liveRgb);
        palette.rec = getVar("--stage-rec", palette.rec);
      } catch (_) {}
    }

    function sampleClockBridge() {
      if (!engine || !engine.ctx) return;
      var ctx = engine.ctx;
      var off = null;
      if (typeof ctx.getOutputTimestamp === "function") {
        try {
          var ts = ctx.getOutputTimestamp();
          if (ts && ts.contextTime > 0 && ts.performanceTime > 0) {
            off = ts.contextTime - ts.performanceTime / 1000;
          }
        } catch (_) {}
      }
      if (off === null || !isFinite(off)) {
        off = ctx.currentTime - performance.now() / 1000;
      }
      if (isFinite(off)) {
        state.clockSamples.push(off);
        if (state.clockSamples.length > 7) state.clockSamples.shift();
        state.clockOffsetSec = computeMedian(state.clockSamples);
      }
    }

    function getTapAudioSec(ev) {
      var perfNow = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      var tapPerfMs = perfNow;
      if (ev && typeof ev.timeStamp === "number" && isFinite(ev.timeStamp)) {
        if (Math.abs(ev.timeStamp - perfNow) < 500) {
          tapPerfMs = ev.timeStamp;
        }
      }
      if (!state.clockSamples.length) sampleClockBridge();
      return state.clockOffsetSec + tapPerfMs / 1000;
    }

    function detachCtxListener() {
      if (state.boundCtx && state.ctxStateHandler) {
        try {
          state.boundCtx.removeEventListener("statechange", state.ctxStateHandler);
        } catch (_) {}
      }
      state.boundCtx = null;
      state.ctxStateHandler = null;
    }

    function attachCtxListener() {
      detachCtxListener();
      if (!engine || !engine.ctx) return;
      state.boundCtx = engine.ctx;
      state.ctxStateHandler = function () {
        if (!state.active || !engine || !engine.ctx) return;
        if (state.phase === "idle" || state.phase === "finished" || state.phase === "aborted") return;
        if (engine.ctx.state === "interrupted" || engine.ctx.state === "suspended") {
          abort("audio_interrupted");
        }
      };
      try {
        engine.ctx.addEventListener("statechange", state.ctxStateHandler);
      } catch (_) {}
    }

    function clearTimers() {
      if (state.schedTimerId) {
        clearInterval(state.schedTimerId);
        state.schedTimerId = 0;
      }
      if (state.rafId && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
    }

    function chokeActiveAudio() {
      if (!engine || !engine.ctx) return;
      var t = engine.ctx.currentTime;
      if (engine.activeOpenHatGain) {
        try {
          engine.activeOpenHatGain.gain.cancelScheduledValues(t);
          engine.activeOpenHatGain.gain.setTargetAtTime(0.0004, t, 0.006);
        } catch (_) {}
        engine.activeOpenHatGain = null;
      }
      if (engine.sampleBank && typeof engine.sampleBank.chokeOpenHat === "function") {
        try { engine.sampleBank.chokeOpenHat(t); } catch (_) {}
      }
    }

    function updateHud() {
      var cfg = state.stageConfig;
      var bpb = cfg.beatsPerBar || 4;
      if (hudBadge) {
        if (state.phase === "listen") {
          hudBadge.textContent = tr("ch_bb_phase_listen", "第 1 小節 · 先聽律動", "BAR 1 · FEEL THE GROOVE");
        } else if (state.phase === "anchor") {
          hudBadge.textContent = state.anchorExtended
            ? tr("ch_bb_phase_anchor_ext", "延長跟打 · 對準延遲", "EXTRA BAR · LOCKING LAG")
            : tr("ch_bb_phase_anchor", "第 2 小節 · 跟鼓敲 " + bpb + " 拍", "BAR 2 · TAP ALONG (" + bpb + ")");
        } else if (state.phase === "blackout") {
          hudBadge.textContent = tr("ch_bb_phase_blind", "靜音盲拍 · 靠心裡數", "DRUMS MUTED · TRUST YOUR CLOCK");
        } else if (state.phase === "reveal") {
          hudBadge.textContent = tr("ch_bb_phase_reveal", "鼓聲回歸揭曉！", "REVEAL DROP!");
        } else if (state.phase === "aborted") {
          hudBadge.textContent = tr("ch_bb_aborted", "本局已中斷", "RUN INTERRUPTED");
        } else {
          hudBadge.textContent = (isEn() ? cfg.name.en : cfg.name["zh-Hant"]) + " · " + cfg.meter;
        }
      }

      if (hudMetric) {
        if (state.phase === "blackout") {
          hudMetric.textContent = "— ms";
        } else if ((state.phase === "reveal" || state.phase === "finished") && state.lastResult) {
          hudMetric.textContent = state.lastResult.valid
            ? ("±" + Math.round(state.lastResult.maeMs) + " ms")
            : tr("ch_bb_incomplete_short", "未完成", "INCOMPLETE");
        } else {
          hudMetric.textContent = cfg.bpm + " BPM";
        }
      }

      if (hudFeedback) {
        if (state.phase === "listen") {
          hudFeedback.textContent = tr("ch_bb_hint_listen", "先聽 1 小節記住拍速，下一小節開始跟敲", "Listen 1 bar to lock into the pulse");
        } else if (state.phase === "anchor") {
          hudFeedback.textContent = state.anchorExtended
            ? tr("ch_bb_hint_anchor_ext", "再跟打 1 小節對準裝置與藍牙延遲…", "Tap 1 more bar to anchor device lag…")
            : tr("ch_bb_hint_anchor", "跟著鼓點敲 " + bpb + " 下，自動抵消藍牙與觸控延遲", "Tap on each beat to auto-anchor Bluetooth & touch lag");
        } else if (state.phase === "blackout") {
          hudFeedback.textContent = tr("ch_bb_hint_blind", "鼓聲已靜音、畫面無提示，照原速敲完 " + (bpb * 2) + " 拍", "No sound, no visual cues — keep tapping " + (bpb * 2) + " beats");
        } else if (state.phase === "reveal" && state.lastResult) {
          var r = state.lastResult;
          if (!r.valid) {
            hudFeedback.textContent = isEn() ? r.rank.comment.en : r.rank.comment["zh-Hant"];
          } else {
            var dirStr = formatDirectionLabel(r);
            hudFeedback.textContent = (isEn() ? r.rank.title.en : r.rank.title["zh-Hant"]) + " · " + dirStr;
          }
        } else if (state.phase === "aborted") {
          hudFeedback.textContent = tr(
            "ch_bb_abort_msg",
            "畫面曾切換或音訊中斷，請重新開始本局",
            "Tab switched or audio interrupted — start a fresh run"
          );
        } else {
          hudFeedback.textContent = isEn() ? cfg.tag.en : cfg.tag["zh-Hant"];
        }
      }

      if (padBtn) {
        var canTap = (state.phase === "anchor" || state.phase === "blackout");
        padBtn.disabled = false;
        if (state.phase === "idle" || state.phase === "finished" || state.phase === "aborted") {
          padBtn.textContent = tr("ch_bb_pad_ready", "按「開始盲拍」或空白鍵準備", "Press Start Blind Beat to begin");
        } else if (state.phase === "listen") {
          padBtn.textContent = tr("ch_bb_pad_listen", "先聽第 1 小節…", "Listen Bar 1…");
        } else if (state.phase === "anchor") {
          padBtn.textContent = tr("ch_bb_pad_anchor", "跟鼓敲拍（TAP）", "TAP ALONG");
        } else if (state.phase === "blackout") {
          padBtn.textContent = tr("ch_bb_pad_blind", "黑屏盲拍（TAP）", "TAP IN THE DARK");
        } else if (state.phase === "reveal") {
          padBtn.textContent = tr("ch_bb_pad_reveal", "鼓聲回歸！", "REVEAL DROP!");
        }
        padBtn.classList.toggle("is-armed", canTap);
        padBtn.classList.toggle("is-blackout", state.phase === "blackout");
      }

      if (startBtn) {
        var isRunning = (state.phase === "listen" || state.phase === "anchor" || state.phase === "blackout" || state.phase === "reveal");
        startBtn.textContent = isRunning
          ? tr("ch_bb_restart_btn", "重來本局", "Restart")
          : (state.phase === "finished"
            ? tr("ch_bb_retry_btn", "再拚一次", "Try Again")
            : tr("ch_bb_start_btn", "開始盲拍", "Start Blind Beat"));
      }
    }

    function formatDirectionLabel(res) {
      if (!res || !res.valid) return tr("ch_bb_incomplete_short", "未完成", "Incomplete");
      if (res.diagCode === "deadOn") return tr("ch_bb_diag_deadon", "神準鎖拍", "DEAD ON");
      if (res.diagCode === "drift") return tr("ch_bb_diag_drift", "忽快忽慢", "DRIFTING");
      if (res.diagCode === "rush") {
        return tr("ch_bb_diag_rush", "搶拍 −{ms}ms", "RUSHING −{ms}ms", { ms: Math.abs(Math.round(res.biasMs)) });
      }
      if (res.diagCode === "drag") {
        return tr("ch_bb_diag_drag", "拖拍 +{ms}ms", "DRAGGING +{ms}ms", { ms: Math.abs(Math.round(res.biasMs)) });
      }
      return tr("ch_bb_diag_pocket", "穩在拍上", "IN THE POCKET");
    }

    function setPhase(nextPhase) {
      if (state.phase === nextPhase) return;
      state.phase = nextPhase;
      updateHud();
      try {
        onPhaseChange(nextPhase, state.stageConfig, state.lastResult);
      } catch (_) {}
    }

    /* ---- Exact 0.0ms-Jitter Step Scheduler ---- */
    function getStepDurationForGroove(groove, stepInBar, baseStepSec) {
      var sw = (groove && typeof groove.swing === "number" && isFinite(groove.swing))
        ? clamp(groove.swing, 0, 0.36)
        : 0;
      if (sw <= 0 || (groove.steps !== 16 && groove.steps !== 20)) return baseStepSec;
      var mode = groove.swingMode === "16th" ? "16th" : "8th";
      if (mode === "16th") {
        return (stepInBar % 2 === 0) ? baseStepSec * (1 + sw * 0.55) : baseStepSec * (1 - sw * 0.55);
      }
      var pos = stepInBar % 4;
      return (pos === 0 || pos === 1) ? baseStepSec * (1 + sw * 0.5) : baseStepSec * (1 - sw * 0.5);
    }

    function triggerGrooveStepExact(groove, stepInBar, tAudio, isRevealDownbeat) {
      if (!engine || !engine.ctx || !groove) return;
      var bank = groove.chorus || groove.verse;
      if (!bank) return;
      var steps = groove.steps || 16;
      var t = Math.max(engine.ctx.currentTime + 0.002, tAudio);

      if (isRevealDownbeat && typeof engine.triggerCrash === "function") {
        engine.triggerCrash(t, 0.80);
      }

      var vKick = (bank.kick && bank.kick[stepInBar]) || 0;
      if (stepInBar === 0 && vKick < 0.90) vKick = 0.96;
      if (isRevealDownbeat) vKick = 1.0;

      var vSnare = (bank.snare && bank.snare[stepInBar]) || 0;
      var vHat = (bank.hat && bank.hat[stepInBar]) || 0;
      var vRim = (bank.rim && bank.rim[stepInBar]) || 0;
      var isOpen = Boolean(bank.openHat && bank.openHat[stepInBar]);

      if (vKick > 0 && typeof engine.triggerKick === "function") {
        engine.triggerKick(t, vKick);
      }
      if (vSnare > 0 && typeof engine.triggerSnare === "function") {
        engine.triggerSnare(t, vSnare, (stepInBar % 2) === 1);
      }
      if (vHat > 0 && typeof engine.triggerHat === "function") {
        engine.triggerHat(t, vHat, stepInBar, steps, isOpen, 1.0);
      }
      if (vRim > 0 && typeof engine.triggerRim === "function") {
        engine.triggerRim(t, vRim, 1.0);
      }

      /* Record actual Web Audio drum strike timestamps for strike-locked canvas motion */
      if (vKick > 0 || vSnare > 0 || isRevealDownbeat) {
        state.scheduledHits.push({
          timeSec: t,
          kick: vKick,
          snare: vSnare,
          isDownbeat: stepInBar === 0,
          isReveal: Boolean(isRevealDownbeat)
        });
        if (state.scheduledHits.length > 48) {
          state.scheduledHits.splice(0, state.scheduledHits.length - 48);
        }
      }
    }

    function computeTimelineLayout() {
      var bpb = state.stageConfig.beatsPerBar || 4;
      var stepsPerBar = state.stageConfig.steps || 16;
      var anchorBars = state.anchorBars;
      var blackoutStartBar = 1 + anchorBars; /* 2 normally, 3 if extended */
      var revealBar = blackoutStartBar + 2;  /* 4 normally, 5 if extended */
      var endBar = revealBar + 1;            /* 5 normally, 6 if extended */
      return {
        bpb: bpb,
        stepsPerBar: stepsPerBar,
        blackoutStartBar: blackoutStartBar,
        revealBar: revealBar,
        endBar: endBar,
        lockInStartBeat: bpb,
        lockInCount: bpb * anchorBars,
        blackoutStartBeat: blackoutStartBar * bpb,
        blackoutCount: bpb * 2,
        revealBeat: revealBar * bpb
      };
    }

    function evaluateLockInProgress() {
      var tl = computeTimelineLayout();
      var grid = buildBeatGridSec(state.t0Sec, state.stageConfig.bpm, tl.lockInStartBeat + tl.lockInCount);
      var lockInBeats = grid.slice(tl.lockInStartBeat, tl.lockInStartBeat + tl.lockInCount);
      return computeAnchorSec(state.allTapsSec, lockInBeats, state.beatSec);
    }

    function finalizeRun() {
      if (!state.active || state.phase === "aborted") return state.lastResult;
      var cfg = state.stageConfig;
      var scored = scoreBlindBeatRun({
        stageId: cfg.id,
        bpm: cfg.bpm,
        beatsPerBar: cfg.beatsPerBar,
        meter: cfg.meter,
        t0Sec: state.t0Sec,
        anchorBars: state.anchorBars,
        allTapsSec: state.allTapsSec
      });
      scored.stageId = cfg.id;
      scored.isDaily = cfg.isDaily;
      scored.dailyDate = cfg.dailyDate;
      scored.stageName = cfg.name;
      scored.grooveId = cfg.grooveId;
      scored.kit = cfg.kit;
      state.lastResult = scored;
      return scored;
    }

    function schedulerTick() {
      if (!state.active || !engine || !engine.ctx) return;
      if (state.phase === "idle" || state.phase === "finished" || state.phase === "aborted") return;

      var ctx = engine.ctx;
      var now = ctx.currentTime;
      var tl = computeTimelineLayout();
      var g = state.stageConfig.groove;

      /* Keep refreshing sub-ms clock bridge while in Bar 1 / Bar 2 */
      if (state.phase === "listen" || state.phase === "anchor") {
        sampleClockBridge();
      }

      /* Update live phase transitions aligned to AudioContext clock */
      var elapsedBeats = (now - state.t0Sec) / state.beatSec;

      if (elapsedBeats >= tl.revealBeat) {
        if (!state.revealTriggered) {
          state.revealTriggered = true;
          state.revealAudioSec = state.t0Sec + tl.revealBeat * state.beatSec;
          state.revealFlashAge = Math.max(0, now - state.revealAudioSec);
          finalizeRun();
          setPhase("reveal");
        }
      } else if (elapsedBeats >= tl.blackoutStartBeat) {
        if (!state.blackoutChoked) {
          state.blackoutChoked = true;
          state.blackoutStartAudioSec = state.t0Sec + tl.blackoutStartBeat * state.beatSec;
          chokeActiveAudio();
        }
        if (state.phase !== "blackout") {
          setPhase("blackout");
        }
      } else if (elapsedBeats >= tl.lockInStartBeat) {
        if (state.phase !== "anchor") {
          setPhase("anchor");
        }
      }

      /* Schedule upcoming drum steps strictly within Lookahead window */
      while (state.nextStepAudioSec < now + SCHED_LOOKAHEAD_SEC) {
        var barIdx = Math.floor(state.nextStepIdx / tl.stepsPerBar);
        var stepInBar = state.nextStepIdx % tl.stepsPerBar;

        /* Decide whether Bar 2 needs 1-bar extension right before entering blackout Bar 3 */
        if (barIdx === tl.blackoutStartBar && stepInBar === 0 && !state.anchorExtended) {
          var prog = evaluateLockInProgress();
          state.liveAnchorCount = prog.validCount;
          state.liveAnchorMs = prog.anchorMs;
          if (prog.validCount < 2) {
            state.anchorExtended = true;
            state.anchorBars = 2;
            tl = computeTimelineLayout();
            updateHud();
          }
        }

        if (barIdx >= tl.endBar) {
          break;
        }

        /* Play drums ONLY during Listen (bar 0), Anchor (bar 1..anchorBars), and Reveal (revealBar) */
        var isSilentBar = (barIdx >= tl.blackoutStartBar && barIdx < tl.revealBar);
        if (!isSilentBar) {
          var isRevealOne = (barIdx === tl.revealBar && stepInBar === 0);
          triggerGrooveStepExact(g, stepInBar, state.nextStepAudioSec, isRevealOne);
        }

        var dur = getStepDurationForGroove(g, stepInBar, state.stepSec);
        state.nextStepAudioSec += dur;
        state.nextStepIdx += 1;
      }

      /* Complete after Reveal Drop finishes (~1 bar after Bar 5 Beat 1); re-score to catch late BT final tap */
      var endAudioSec = state.t0Sec + tl.endBar * tl.bpb * state.beatSec;
      if (now >= endAudioSec) {
        var finalRes = finalizeRun();
        clearTimers();
        detachCtxListener();
        if (engine && typeof engine.setStrictGrid === "function") {
          try { engine.setStrictGrid(false); } catch (_) {}
        }
        setPhase("finished");
        drawFrame(performance.now());
        try {
          onComplete(finalRes);
        } catch (_) {}
      }
    }

    /* ---- Tap Input Handler (pointerdown & keydown) ---- */
    function handleTap(ev) {
      if (!state.active) return;
      if (state.phase === "idle" || state.phase === "finished" || state.phase === "aborted") return;
      if (state.phase === "listen") {
        /* Gentle hint ripple if tapped during Bar 1 listen phase */
        state.ripples.push({ age: 0, kind: "listen" });
        return;
      }
      if (state.phase !== "anchor" && state.phase !== "blackout" && state.phase !== "reveal") return;

      var tapAudioSec = getTapAudioSec(ev);
      var tl = computeTimelineLayout();

      /* During early Reveal (<0.55 beat after Bar 5 Beat 1), still accept a BT-lagged final blackout tap */
      if (state.phase === "reveal") {
        var lateCutoff = state.t0Sec + (tl.revealBeat + 0.55) * state.beatSec;
        if (tapAudioSec <= lateCutoff) {
          state.allTapsSec.push(tapAudioSec);
          finalizeRun();
          updateHud();
        }
        return;
      }

      state.allTapsSec.push(tapAudioSec);
      if (state.phase === "anchor") {
        var prog = evaluateLockInProgress();
        state.liveAnchorCount = prog.validCount;
        state.liveAnchorMs = prog.anchorMs;
        state.ripples.push({ age: 0, kind: "anchor" });
      } else {
        state.ripples.push({ age: 0, kind: "blackout" });
        state.blackoutPulses.push({ age: 0 });
        if (state.blackoutPulses.length > 12) state.blackoutPulses.shift();
      }
    }

    function handleKeyDown(ev) {
      if (!state.active) return false;
      var code = ev.code || "";
      if (code === "Space" || code === "Enter" || code === "KeyJ" || code === "KeyK") {
        if (ev.repeat) {
          ev.preventDefault();
          return true;
        }
        if (state.phase === "anchor" || state.phase === "blackout" || state.phase === "listen") {
          ev.preventDefault();
          handleTap(ev);
          return true;
        }
        if ((code === "Space" || code === "Enter") && (state.phase === "idle" || state.phase === "aborted")) {
          ev.preventDefault();
          start();
          return true;
        }
      }
      if (code === "KeyR" && !ev.repeat) {
        ev.preventDefault();
        start();
        return true;
      }
      return false;
    }

    /* ---- 60fps Studio Oscilloscope Canvas Renderer (Layered Vector, Zero Blur) ---- */
    var EARLY_BAR_COLOR = "#4CC9F0";
    var LATE_BAR_COLOR = "#FF8657";

    function safeRgbTriplet(raw, fallback) {
      var s = String(raw || "").trim();
      if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(s)) return s;
      return fallback;
    }

    function sampleDrumStrikeEnergy(nowAudioSec) {
      var kickE = 0;
      var snareE = 0;
      var hits = state.scheduledHits;
      for (var i = hits.length - 1; i >= 0; i -= 1) {
        var age = nowAudioSec - hits[i].timeSec;
        if (age < 0) continue;
        if (age > 0.24) break;
        if (hits[i].kick > 0) {
          var ke = hits[i].kick * Math.exp(-age * 16);
          if (ke > kickE) kickE = ke;
        }
        if (hits[i].snare > 0) {
          var se = hits[i].snare * Math.exp(-age * 20);
          if (se > snareE) snareE = se;
        }
      }
      return { kick: clamp(kickE, 0, 1), snare: clamp(snareE, 0, 1) };
    }

    function resizeCanvasIfNeeded() {
      if (!canvas) return { w: 360, h: 360, dpr: 1 };
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      var cssW = (rect && rect.width > 10) ? rect.width : (canvas.clientWidth || 360);
      var cssH = (rect && rect.height > 10) ? rect.height : (canvas.clientHeight || 360);
      var dpr = Math.min(2, (typeof window !== "undefined" && window.devicePixelRatio) ? window.devicePixelRatio : 1);
      var targetW = Math.max(1, Math.round(cssW * dpr));
      var targetH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      return { w: cssW, h: cssH, dpr: dpr };
    }

    function strokeGlowCircle(ctx, cx, cy, r, color, coreWidth, alpha) {
      if (r <= 0 || alpha <= 0.004) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.16;
      ctx.lineWidth = coreWidth + 9;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.38;
      ctx.lineWidth = coreWidth + 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.lineWidth = coreWidth;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawScopeGrid(ctx, w, h, alphaScale) {
      ctx.save();
      ctx.strokeStyle = palette.line;
      ctx.globalAlpha = alphaScale;
      ctx.lineWidth = 1;
      var cols = 8;
      var rows = 6;
      for (var c = 1; c < cols; c += 1) {
        var gx = Math.round((w * c) / cols) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (var r = 1; r < rows; r += 1) {
        var gy = Math.round((h * r) / rows) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBlackoutHeartbeatLine(ctx, w, traceY, cx, minDim, breath) {
      var tracePad = clamp(w * 0.085, 22, 56);
      var leftX = tracePad;
      var rightX = w - tracePad;
      var halfSpan = Math.max(40, (rightX - leftX) * 0.5);
      var spikeAmp = clamp(minDim * 0.072, 13, 24);
      var pulses = state.blackoutPulses;

      ctx.save();
      /* Subtle center hairline baseline */
      ctx.strokeStyle = palette.line;
      ctx.globalAlpha = 0.24 + breath * 0.16;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX, traceY);
      ctx.lineTo(rightX, traceY);
      ctx.stroke();

      /* Reduced-motion fallback: static baseline + brief center confirmation tick on user tap */
      if (reducedMotion) {
        var recentTap = 0;
        for (var rm = 0; rm < pulses.length; rm += 1) {
          if (pulses[rm].age < 0.26) {
            var a = 1 - pulses[rm].age / 0.26;
            if (a > recentTap) recentTap = a;
          }
        }
        ctx.fillStyle = recentTap > 0 ? palette.accent : palette.inkMuted;
        ctx.globalAlpha = 0.35 + recentTap * 0.6;
        ctx.beginPath();
        ctx.arc(cx, traceY, 2.8 + recentTap * 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      /* User-tap driven symmetric ECG heartbeat trace (0% beat-grid leakage!) */
      var samples = 96;
      var ptsX = new Array(samples + 1);
      var ptsY = new Array(samples + 1);
      var peakEnergy = 0;

      for (var i = 0; i <= samples; i += 1) {
        var u = i / samples;
        var x = leftX + (rightX - leftX) * u;
        var distFromCenter = Math.abs(x - cx);
        var dy = 0;

        for (var p = 0; p < pulses.length; p += 1) {
          var age = pulses[p].age;
          if (age > 1.15) continue;
          var front = (age / 1.15) * halfSpan;
          var s = (distFromCenter - front) / 13.5;
          if (s > -3.2 && s < 3.2) {
            var env = Math.exp(-s * s * 0.85);
            var qrs = (Math.sin(s * 2.4) * 0.36 - Math.cos(s * 1.9) * 0.94) * env;
            var fade = 1 - age / 1.15;
            dy += qrs * spikeAmp * fade * fade;
          }
          if (age < 0.24) {
            var cBoost = 1 - age / 0.24;
            if (cBoost > peakEnergy) peakEnergy = cBoost;
          }
        }

        ptsX[i] = x;
        ptsY[i] = traceY + dy;
      }

      /* Outer soft phosphor trace (no blur filter) */
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = palette.accent;
      ctx.globalAlpha = 0.16 + breath * 0.10 + peakEnergy * 0.16;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(ptsX[0], ptsY[0]);
      for (var k1 = 1; k1 <= samples; k1 += 1) ctx.lineTo(ptsX[k1], ptsY[k1]);
      ctx.stroke();

      /* Razor core cardiac line */
      ctx.strokeStyle = palette.ink;
      ctx.globalAlpha = 0.52 + breath * 0.18 + peakEnergy * 0.26;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ptsX[0], ptsY[0]);
      for (var k2 = 1; k2 <= samples; k2 += 1) ctx.lineTo(ptsX[k2], ptsY[k2]);
      ctx.stroke();

      /* Center origin node (pulses ONLY on user tap) */
      ctx.fillStyle = peakEnergy > 0.05 ? palette.accent : palette.inkMuted;
      ctx.globalAlpha = 0.45 + peakEnergy * 0.55;
      ctx.beginPath();
      ctx.arc(cx, traceY, 2.5 + peakEnergy * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawRevealDropBurst(ctx, w, h, cx, cy, minDim, verdictColor, revealAge) {
      if (reducedMotion || revealAge < 0 || revealAge > 0.60) return;
      ctx.save();

      /* 1. Full-canvas expanding radial flash wash */
      if (revealAge < 0.42) {
        var washU = revealAge / 0.42;
        var washAlpha = (1 - washU) * (1 - washU) * 0.26;
        var maxR = Math.max(w, h) * (0.35 + washU * 0.65);
        var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
        grad.addColorStop(0, verdictColor);
        grad.addColorStop(0.55, verdictColor);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.globalAlpha = washAlpha;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      /* 2. Dual shockwave rings (layered vector glow, 0 blur) */
      if (revealAge < 0.52) {
        var u1 = revealAge / 0.52;
        var e1 = 1 - Math.pow(1 - u1, 3);
        var r1 = 20 + e1 * Math.max(w, h) * 0.62;
        strokeGlowCircle(ctx, cx, cy, r1, verdictColor, 2.6, (1 - u1) * 0.85);
      }
      if (revealAge > 0.06 && revealAge < 0.58) {
        var u2 = (revealAge - 0.06) / 0.52;
        var e2 = 1 - Math.pow(1 - u2, 3);
        var r2 = 14 + e2 * Math.max(w, h) * 0.48;
        strokeGlowCircle(ctx, cx, cy, r2, palette.ink, 1.6, (1 - u2) * 0.48);
      }

      /* 3. 16 deterministic precision radial burst rays */
      if (revealAge < 0.40) {
        var ur = revealAge / 0.40;
        var er = 1 - Math.pow(1 - ur, 3);
        var innerR = minDim * (0.14 + er * 0.26);
        var outerR = minDim * (0.24 + er * 0.44);
        ctx.strokeStyle = verdictColor;
        ctx.lineCap = "round";
        ctx.lineWidth = 2.0;
        ctx.globalAlpha = (1 - ur) * 0.72;
        for (var i = 0; i < 16; i += 1) {
          var ang = (i * Math.PI * 2) / 16;
          var cosA = Math.cos(ang);
          var sinA = Math.sin(ang);
          ctx.beginPath();
          ctx.moveTo(cx + cosA * innerR, cy + sinA * innerR);
          ctx.lineTo(cx + cosA * outerR, cy + sinA * outerR);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    function drawDeviationBarsOnStage(ctx, w, h, res, revealAge, barTop, barAreaH) {
      var padX = clamp(w * 0.105, 32, 58);
      var midX = w * 0.5;
      var halfSpan = Math.max(40, (w - padX * 2) * 0.5);
      var maxMs = 90;
      var errs = Array.isArray(res.beatErrorsMs) ? res.beatErrorsMs : [];
      var n = errs.length || 8;
      var rowH = barAreaH / n;
      var bpb = state.stageConfig.beatsPerBar || 4;
      var barDur = Math.max(1.2, bpb * state.beatSec);
      var stagger = Math.min(0.072, (barDur * 0.46) / Math.max(1, n));
      var growDur = 0.20;
      var instant = Boolean(reducedMotion || state.phase === "finished");

      ctx.save();

      /* Pocket ±12ms reference corridor */
      var pocketW = (12 / maxMs) * halfSpan;
      ctx.fillStyle = palette.live;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(midX - pocketW, barTop - 4, pocketW * 2, barAreaH + 8);

      /* Center zero-error axis */
      ctx.strokeStyle = palette.inkFaint;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(midX, barTop - 12);
      ctx.lineTo(midX, barTop + barAreaH + 4);
      ctx.stroke();
      ctx.setLineDash([]);

      /* Early (cyan) / Pocket (mint) / Late (coral-orange) axis captions */
      ctx.font = "700 10.5px " + FONT_MONO;
      ctx.globalAlpha = 0.90;
      ctx.textAlign = "left";
      ctx.fillStyle = EARLY_BAR_COLOR;
      ctx.fillText(tr("ch_bb_axis_early", "← 搶拍", "← EARLY"), padX, barTop - 12);
      ctx.textAlign = "center";
      ctx.fillStyle = palette.live;
      ctx.fillText("0 ms", midX, barTop - 12);
      ctx.textAlign = "right";
      ctx.fillStyle = LATE_BAR_COLOR;
      ctx.fillText(tr("ch_bb_axis_late", "拖拍 →", "LATE →"), w - padX, barTop - 12);

      var valFontPx = rowH < 17 ? 9.5 : 10.5;
      var trackH = clamp(rowH * 0.50, 7, 15);
      var barH = clamp(rowH * 0.48, 6, 14);

      for (var i = 0; i < n; i += 1) {
        var cy = barTop + rowH * (i + 0.5);
        var err = errs[i];
        var rawG = instant ? 1 : clamp((revealAge - (0.06 + i * stagger)) / growDur, 0, 1);
        var easeG = 1 - Math.pow(1 - rawG, 3);

        /* Beat index on left margin */
        ctx.fillStyle = palette.inkFaint;
        ctx.globalAlpha = 0.78;
        ctx.font = "600 10px " + FONT_MONO;
        ctx.textAlign = "right";
        ctx.fillText("#" + (i + 1), padX - 6, cy + 3.5);

        /* Track baseline */
        ctx.fillStyle = palette.surface;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(padX, cy - trackH * 0.5, w - padX * 2, trackH);

        if (err === null || err === undefined) {
          if (rawG > 0.25) {
            ctx.fillStyle = palette.rec;
            ctx.globalAlpha = clamp((rawG - 0.25) / 0.75, 0, 1) * 0.92;
            ctx.font = "700 " + valFontPx + "px " + FONT_MONO;
            ctx.textAlign = "center";
            ctx.fillText(tr("ch_bb_miss", "漏拍", "MISS"), midX, cy + 3.5);
          }
          continue;
        }

        if (easeG <= 0.005) continue;

        var norm = clamp(err / maxMs, -1, 1);
        var fullBarW = Math.max(4, Math.abs(norm) * halfSpan);
        var curBarW = Math.max(2, fullBarW * easeG);
        var bx = norm >= 0 ? midX : (midX - curBarW);
        var absE = Math.abs(err);
        /* Distinct Early (cyan) vs Pocket (mint) vs Late (warm coral) color coding */
        var barCol = absE <= 12
          ? palette.live
          : (err < 0 ? EARLY_BAR_COLOR : (absE > 38 ? palette.rec : LATE_BAR_COLOR));

        ctx.fillStyle = barCol;
        ctx.globalAlpha = 0.92;
        ctx.fillRect(bx, cy - barH * 0.5, curBarW, barH);

        /* Crisp leading-edge tip accent while growing */
        if (!instant && rawG > 0.04 && rawG < 0.98) {
          var tipX = norm >= 0 ? (bx + curBarW - 2) : bx;
          ctx.fillStyle = palette.ink;
          ctx.globalAlpha = 0.85;
          ctx.fillRect(tipX, cy - barH * 0.5, 2, barH);
        }

        /* Exact signed ms readout beside each bar */
        if (rawG > 0.35) {
          var lblAlpha = clamp((rawG - 0.35) / 0.55, 0, 1);
          var msStr = (err > 0 ? "+" : "") + err + "ms";
          ctx.font = "700 " + valFontPx + "px " + FONT_MONO;
          ctx.fillStyle = palette.ink;
          ctx.globalAlpha = lblAlpha * 0.94;
          var estW = msStr.length * (valFontPx * 0.62) + 6;
          if (norm >= 0) {
            if (midX + fullBarW + estW > w - padX) {
              ctx.textAlign = "right";
              ctx.fillText(msStr, midX - 6, cy + 3.5);
            } else {
              ctx.textAlign = "left";
              ctx.fillText(msStr, bx + curBarW + 5, cy + 3.5);
            }
          } else {
            if (midX - fullBarW - estW < padX) {
              ctx.textAlign = "left";
              ctx.fillText(msStr, midX + 6, cy + 3.5);
            } else {
              ctx.textAlign = "right";
              ctx.fillText(msStr, bx - 5, cy + 3.5);
            }
          }
        }
      }
      ctx.restore();
    }

    function drawFrame(nowMs) {
      if (!canvas) return;
      var ctx = canvas.getContext("2d");
      if (!ctx) return;

      var dt = state.lastFrameMs ? clamp((nowMs - state.lastFrameMs) / 1000, 0.004, 0.1) : 0.016;
      state.lastFrameMs = nowMs;

      var dim = resizeCanvasIfNeeded();
      var w = dim.w;
      var h = dim.h;
      ctx.save();
      ctx.scale(dim.dpr, dim.dpr);

      /* Advance ripples, tap heartbeat pulses & decay timers */
      for (var ri = state.ripples.length - 1; ri >= 0; ri -= 1) {
        state.ripples[ri].age += dt;
        if (state.ripples[ri].age > 0.48) state.ripples.splice(ri, 1);
      }
      for (var bp = state.blackoutPulses.length - 1; bp >= 0; bp -= 1) {
        state.blackoutPulses[bp].age += dt;
        if (state.blackoutPulses[bp].age > 1.35) state.blackoutPulses.splice(bp, 1);
      }
      state.beatFlashAge += dt;

      /* Lock reveal animation age directly to Web Audio Bar 5 Beat 1 timestamp */
      var revealAge = state.revealFlashAge + dt;
      if (state.phase === "reveal" && engine && engine.ctx && state.revealAudioSec > 0) {
        revealAge = Math.max(0, engine.ctx.currentTime - state.revealAudioSec);
      }
      state.revealFlashAge = revealAge;

      /* Subtle horizontal impact shake on Reveal Drop (disabled under reduced-motion) */
      if (!reducedMotion && state.phase === "reveal" && revealAge >= 0 && revealAge < 0.22) {
        var decay = 1 - revealAge / 0.22;
        var sx = Math.sin(revealAge * 85) * 4 * decay;
        ctx.translate(sx, 0);
      }

      /* 1. Background — Blackout uses deepest matte recessed shade */
      ctx.fillStyle = (state.phase === "blackout") ? palette.recessed : palette.bg;
      ctx.fillRect(0, 0, w, h);

      var cx = w * 0.5;
      var cy = h * 0.5;
      var minDim = Math.min(w, h);
      var ringR = clamp(minDim * 0.26, 48, 118);

      /* 2. BLACKOUT PHASE — BREATHING TENSION + USER-TAP HEARTBEAT LINE (0% BEAT LEAKAGE!) */
      if (state.phase === "blackout") {
        /* Slow ambient luminance breathing — fixed 4.39s wall-clock period, NEVER tied to BPM */
        var wallSec = nowMs * 0.001;
        var breath = reducedMotion ? 0.45 : (0.5 + 0.5 * Math.sin(wallSec * 1.43));
        var accentTriplet = safeRgbTriplet(palette.accentRgb, "234, 136, 60");

        var chamberGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.64);
        chamberGrad.addColorStop(0, "rgba(" + accentTriplet + ", " + (0.032 + breath * 0.072).toFixed(3) + ")");
        chamberGrad.addColorStop(0.54, "rgba(" + accentTriplet + ", " + (0.010 + breath * 0.024).toFixed(3) + ")");
        chamberGrad.addColorStop(1, "rgba(0, 0, 0, 0.30)");
        ctx.fillStyle = chamberGrad;
        ctx.fillRect(0, 0, w, h);

        /* One-shot visual convergence right when drums mute (locked to blackoutStartAudioSec) */
        if (!reducedMotion && engine && engine.ctx && state.blackoutStartAudioSec > 0) {
          var enterAge = engine.ctx.currentTime - state.blackoutStartAudioSec;
          if (enterAge >= 0 && enterAge < 0.38) {
            var eu = enterAge / 0.38;
            var eEase = 1 - Math.pow(1 - eu, 3);
            var shrinkR = Math.max(8, ringR * (1 - eEase * 0.78));
            strokeGlowCircle(ctx, cx, cy, shrinkR, palette.accent, 2.0, (1 - eEase) * 0.58);
          }
        }

        /* Gently breathing corner optical framing brackets */
        ctx.save();
        ctx.strokeStyle = palette.line;
        ctx.globalAlpha = reducedMotion ? 0.55 : (0.36 + breath * 0.46);
        ctx.lineWidth = 1.6;
        var m = 18;
        var bl = 15;
        ctx.beginPath();
        ctx.moveTo(m, m + bl); ctx.lineTo(m, m); ctx.lineTo(m + bl, m);
        ctx.moveTo(w - m - bl, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + bl);
        ctx.moveTo(m, h - m - bl); ctx.lineTo(m, h - m); ctx.lineTo(m + bl, h - m);
        ctx.moveTo(w - m - bl, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - bl);
        ctx.stroke();
        ctx.restore();

        /* Silent tactile confirmation ripples ONLY when user physically taps */
        if (!reducedMotion) {
          for (var bk = 0; bk < state.ripples.length; bk += 1) {
            var rp = state.ripples[bk];
            var prog = rp.age / 0.48;
            var rRad = ringR * (0.42 + prog * 0.62);
            strokeGlowCircle(ctx, cx, cy, rRad, palette.inkMuted, 1.8, (1 - prog) * 0.42);
          }
        }

        /* Center blindfold caption (positioned cleanly above heartbeat line) */
        var titleY = cy - clamp(minDim * 0.11, 18, 32);
        var subY = cy + clamp(minDim * 0.015, 2, 7);
        ctx.textAlign = "center";
        ctx.fillStyle = palette.ink;
        ctx.font = "700 " + Math.round(clamp(minDim * 0.064, 16, 25)) + "px " + FONT_UI;
        ctx.fillText(tr("ch_bb_canvas_blind_title", "黑屏靜音盲拍", "BLACKOUT · NO CUES"), cx, titleY);

        ctx.fillStyle = palette.inkMuted;
        ctx.font = "500 " + Math.round(clamp(minDim * 0.040, 11.5, 14.5)) + "px " + FONT_UI;
        ctx.fillText(
          tr("ch_bb_canvas_blind_sub", "照心裡默數繼續敲，第 5 小節鼓聲回歸", "Keep tapping from your internal clock"),
          cx,
          subY,
          Math.max(140, w - 36)
        );

        /* Thin user-tap ECG heartbeat line (zero hidden beat-grid leakage) */
        var traceY = Math.min(h - 46, cy + clamp(minDim * 0.19, 30, 56));
        drawBlackoutHeartbeatLine(ctx, w, traceY, cx, minDim, breath);

        ctx.restore();
        return;
      }

      /* 3. Studio Scope Grid for non-blackout states */
      drawScopeGrid(ctx, w, h, 0.55);

      /* 4. REVEAL / FINISHED PHASE — Full-Canvas Burst + Staggered Early/Late Deviation Bars */
      if ((state.phase === "reveal" || state.phase === "finished") && state.lastResult) {
        var res = state.lastResult;
        var verdictColor = res.valid
          ? (res.maeMs <= 15 ? palette.live : (res.maeMs <= 30 ? palette.accent : palette.rec))
          : palette.rec;

        /* Full-canvas Reveal Drop burst locked to Bar 5 Beat 1 */
        if (state.phase === "reveal") {
          drawRevealDropBurst(ctx, w, h, cx, cy, minDim, verdictColor, revealAge);
          /* Subsequent real drum hits in Bar 5 gently illuminate frame border */
          if (!reducedMotion && engine && engine.ctx) {
            var revHit = sampleDrumStrikeEnergy(engine.ctx.currentTime);
            if (revHit.kick > 0.05) {
              ctx.save();
              ctx.strokeStyle = verdictColor;
              ctx.globalAlpha = revHit.kick * 0.35;
              ctx.lineWidth = 3;
              ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
              ctx.restore();
            }
          }
        }

        var revTopSafe = 36;
        var revBotSafe = 38;
        var revAvailH = Math.max(140, h - revTopSafe - revBotSafe);
        var heroY = revTopSafe + clamp(revAvailH * 0.13, 18, 44);
        var rankY = heroY + clamp(revAvailH * 0.105, 18, 30);
        var subLineY = rankY + clamp(revAvailH * 0.075, 14, 22);

        ctx.textAlign = "center";
        ctx.fillStyle = verdictColor;
        ctx.font = "800 " + Math.round(clamp(minDim * 0.115, 24, 46)) + "px " + FONT_MONO;
        ctx.fillText(
          res.valid ? ("±" + Math.round(res.maeMs) + " ms") : tr("ch_bb_incomplete_short", "未完成", "INCOMPLETE"),
          cx,
          heroY
        );

        var rankTitleTxt = isEn() ? res.rank.title.en : res.rank.title["zh-Hant"];
        var pctBadgeTxt = (res.valid && typeof res.percentile === "number")
          ? tr("ch_bb_percentile", "超越 {pct}% 挑戰者", "Beat {pct}% of challengers", { pct: res.percentile })
          : "";

        ctx.fillStyle = palette.ink;
        ctx.font = "700 " + Math.round(clamp(minDim * 0.050, 13.5, 20)) + "px " + FONT_UI;
        ctx.fillText(
          pctBadgeTxt ? (rankTitleTxt + " · " + pctBadgeTxt) : rankTitleTxt,
          cx,
          rankY,
          Math.max(160, w - 32)
        );

        ctx.fillStyle = palette.inkMuted;
        ctx.font = "500 " + Math.round(clamp(minDim * 0.034, 10.5, 13)) + "px " + FONT_MONO;
        var subLine = res.valid
          ? (formatDirectionLabel(res) + " · SD " + Math.round(res.sdMs) + " ms" +
            (res.compensated ? (" · BT +" + res.anchorMs + "ms") : ""))
          : (isEn() ? res.rank.comment.en : res.rank.comment["zh-Hant"]);
        ctx.fillText(subLine, cx, subLineY, Math.max(160, w - 32));

        var barTop = subLineY + clamp(revAvailH * 0.09, 20, 30);
        var barAreaH = clamp((h - revBotSafe - 4) - barTop, 92, 226);
        drawDeviationBarsOnStage(ctx, w, h, res, revealAge, barTop, barAreaH);
        ctx.restore();
        return;
      }

      /* 5. LISTEN & ANCHOR PHASES — Strike-Locked Optical Radar Ring (Actual Drum Hits) */
      var topSafe = 44;
      var botSafe = 48;
      var availH = Math.max(92, h - topSafe - botSafe);
      var bpb = state.stageConfig.beatsPerBar || 4;
      if ((state.phase === "listen" || state.phase === "anchor") && engine && engine.ctx) {
        var nowAudio = engine.ctx.currentTime;
        var elapsedBeats = (nowAudio - state.t0Sec) / state.beatSec;
        var beatIdx = Math.floor(elapsedBeats);
        var beatFrac = elapsedBeats - beatIdx;
        if (beatIdx >= 0 && beatIdx !== state.lastBeatVisualIdx) {
          state.lastBeatVisualIdx = beatIdx;
          state.beatFlashAge = 0;
        }
        var beatInBar = beatIdx >= 0 ? (beatIdx % bpb) : -1;
        /* Lock ring expansion directly to real scheduled kick/snare strikes from AudioContext */
        var strike = sampleDrumStrikeEnergy(nowAudio);
        var strikePulse = reducedMotion ? 0 : Math.max(strike.kick, strike.snare * 0.55);
        var ringColor = (state.phase === "anchor") ? palette.live : palette.accent;
        var liveR = (h < 260) ? clamp(availH * 0.34, 34, 62) : clamp(Math.min(w, availH) * 0.27, 46, 110);
        var liveCy = topSafe + (availH - 22) * 0.5;

        /* Outer base ring */
        ctx.strokeStyle = palette.line;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, liveCy, liveR, 0, Math.PI * 2);
        ctx.stroke();

        /* Active strike-locked phosphor ring */
        strokeGlowCircle(ctx, cx, liveCy, liveR + strikePulse * 7.5, ringColor, 2.5, 0.55 + strikePulse * 0.45);

        /* Sweep arc for beat fraction (Listen & Anchor ONLY, never in Blackout) */
        if (elapsedBeats >= 0) {
          var startAng = -Math.PI * 0.5;
          var endAng = startAng + clamp(beatFrac, 0, 1) * Math.PI * 2;
          ctx.strokeStyle = palette.ink;
          ctx.lineWidth = 2.2;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(cx, liveCy, Math.max(12, liveR - 9), startAng, endAng);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        /* Tap ripples */
        if (!reducedMotion) {
          for (var ar = 0; ar < state.ripples.length; ar += 1) {
            var rObj = state.ripples[ar];
            var p = rObj.age / 0.48;
            strokeGlowCircle(ctx, cx, liveCy, liveR * (0.65 + p * 0.55), palette.live, 2, (1 - p) * 0.7);
          }
        }

        /* Beat number inside ring */
        ctx.textAlign = "center";
        ctx.fillStyle = palette.ink;
        ctx.font = "800 " + Math.round(clamp(liveR * 0.58, 22, 54)) + "px " + FONT_MONO;
        ctx.fillText(beatInBar >= 0 ? String(beatInBar + 1) : "•", cx, liveCy + Math.round(liveR * 0.14));

        /* Phase sub-label inside ring */
        ctx.fillStyle = ringColor;
        ctx.font = "700 " + (liveR < 48 ? 10 : 12) + "px " + FONT_UI;
        ctx.fillText(
          state.phase === "listen"
            ? tr("ch_bb_ring_listen", "先聽律動", "LISTEN")
            : tr("ch_bb_ring_anchor", "跟著敲拍", "TAP ALONG"),
          cx,
          liveCy + Math.round(liveR * 0.50)
        );

        /* Bottom beat dots row (strictly above bottom HUD pill safe zone) */
        var dotY = Math.min(h - botSafe - 6, liveCy + liveR + 18);
        var dotGap = 24;
        var startDotX = cx - ((bpb - 1) * dotGap) * 0.5;
        for (var bi = 0; bi < bpb; bi += 1) {
          var dx = startDotX + bi * dotGap;
          var isCur = (bi === beatInBar);
          ctx.beginPath();
          ctx.arc(dx, dotY, isCur ? 6.5 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle = isCur ? ringColor : palette.surface2;
          ctx.fill();
          ctx.strokeStyle = isCur ? palette.ink : palette.line;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        ctx.restore();
        return;
      }

      /* 6. IDLE / ABORTED STATE (safe-zone aware for 375x667 compact & narrow EN viewports) */
      var idleR = (h < 260) ? clamp(availH * 0.34, 34, 62) : clamp(Math.min(w, availH) * 0.26, 46, 108);
      var idleCy = topSafe + (availH - 22) * 0.5;

      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, idleCy, idleR, 0, Math.PI * 2);
      ctx.stroke();
      strokeGlowCircle(ctx, cx, idleCy, idleR * 0.84, state.phase === "aborted" ? palette.rec : palette.accent, 1.8, 0.55);

      ctx.textAlign = "center";
      ctx.fillStyle = palette.ink;
      ctx.font = "800 " + Math.round(clamp(idleR * 0.56, 20, 42)) + "px " + FONT_MONO;
      ctx.fillText(String(state.stageConfig.bpm), cx, idleCy + Math.round(idleR * 0.08));

      ctx.fillStyle = palette.inkMuted;
      ctx.font = "600 " + (idleR < 48 ? 10.5 : 12) + "px " + FONT_MONO;
      ctx.fillText("BPM · " + state.stageConfig.meter, cx, idleCy + Math.round(idleR * 0.44));

      ctx.fillStyle = state.phase === "aborted" ? palette.rec : palette.ink;
      var msgFontPx = (w < 360) ? 11.5 : Math.round(clamp(minDim * 0.040, 12, 15));
      ctx.font = "600 " + msgFontPx + "px " + FONT_UI;
      var msg = (state.phase === "aborted")
        ? tr("ch_bb_abort_msg", "畫面曾切換或音訊中斷，請重新開始本局", "Interrupted — press Start to try again")
        : tr("ch_bb_idle_guide", "1 聽鼓點 → 2 跟鼓敲 → 3 黑屏盲拍 → 4 鼓聲揭曉", "1 Listen → 2 Lock-In → 3 Blackout → 4 Reveal Drop");
      var msgY = Math.min(h - botSafe - 6, idleCy + idleR + 20);
      ctx.fillText(msg, cx, msgY, Math.max(120, w - 24));

      ctx.restore();
    }

    function rafLoop(ts) {
      if (!state.active) return;
      drawFrame(ts);
      if (state.phase === "listen" || state.phase === "anchor" || state.phase === "blackout" || state.phase === "reveal") {
        state.rafId = requestAnimationFrame(rafLoop);
      } else {
        state.rafId = 0;
      }
    }

    /* ---- Lifecycle Control Methods ---- */
    function setStage(stageOrParams) {
      var wasRunning = (state.phase === "listen" || state.phase === "anchor" || state.phase === "blackout" || state.phase === "reveal");
      if (wasRunning) stop();
      state.stageConfig = resolveStageConfig(stageOrParams, getGrooves());
      state.lastResult = null;
      state.phase = "idle";
      readPalette();
      updateHud();
      drawFrame(typeof performance !== "undefined" ? performance.now() : 0);
      return state.stageConfig;
    }

    function start() {
      if (!engine) return Promise.resolve(false);
      state.runGen += 1;
      var myGen = state.runGen;

      clearTimers();
      chokeActiveAudio();
      readPalette();

      /* Gate B1: Always force iOS audioSession = "playback" (ignores silent switch!) */
      try { setAudioSessionType("playback", { forcePlayback: true }); } catch (_) {}
      try {
        if (typeof navigator !== "undefined" && navigator.audioSession && "type" in navigator.audioSession) {
          navigator.audioSession.type = "playback";
        }
      } catch (_) {}

      /* Synchronous AudioContext wake inside user gesture */
      var ensurePromise = (typeof engine.ensureContext === "function")
        ? engine.ensureContext()
        : Promise.resolve();

      state.active = true;
      state.phase = "listen";
      state.anchorBars = 1;
      state.anchorExtended = false;
      state.nextStepIdx = 0;
      state.revealTriggered = false;
      state.revealAudioSec = 0;
      state.blackoutStartAudioSec = 0;
      state.blackoutChoked = false;
      state.clockSamples = [];
      state.allTapsSec = [];
      state.lastAcceptedTapSec = -10;
      state.liveAnchorMs = 0;
      state.liveAnchorCount = 0;
      state.lastResult = null;
      state.abortReason = null;
      state.ripples = [];
      state.blackoutPulses = [];
      state.scheduledHits = [];
      state.lastBeatVisualIdx = -1;
      state.beatFlashAge = 10;
      state.revealFlashAge = 10;
      updateHud();

      return Promise.resolve(ensurePromise).then(function () {
        if (myGen !== state.runGen || !state.active) return false;
        var ctx = engine.ctx;
        if (!ctx) return false;

        var resumeP = (ctx.state !== "running" && typeof ctx.resume === "function")
          ? ctx.resume().catch(function () {})
          : Promise.resolve();

        return resumeP.then(function () {
          if (myGen !== state.runGen || !state.active) return false;
          var cfg = state.stageConfig;

          /* Configure engine for tight dry studio sound without touching saved state */
          if (typeof engine.stop === "function") engine.stop();
          if (typeof engine.setStrictGrid === "function") engine.setStrictGrid(true);
          if (typeof engine.setOutputHighpass === "function") engine.setOutputHighpass(0);
          if (typeof engine.setKit === "function") engine.setKit(cfg.kit);
          engine.roomScale = 0.28;
          if (typeof engine.updateBusColor === "function") engine.updateBusColor(false);

          state.beatSec = 60.0 / cfg.bpm;
          var spb = Math.max(1, (cfg.steps || 16) / (cfg.beatsPerBar || 4));
          state.stepSec = state.beatSec / spb;
          /* Gate C3: >= 180ms DAC pre-roll */
          state.t0Sec = ctx.currentTime + PRE_ROLL_SEC;
          state.nextStepAudioSec = state.t0Sec;
          state.nextStepIdx = 0;

          sampleClockBridge();
          attachCtxListener();
          schedulerTick();
          state.schedTimerId = setInterval(schedulerTick, SCHED_INTERVAL_MS);
          if (typeof requestAnimationFrame === "function") {
            state.rafId = requestAnimationFrame(rafLoop);
          }
          try {
            onStart(cfg);
          } catch (_) {}
          try {
            onPhaseChange("listen", cfg, null);
          } catch (_) {}
          return true;
        });
      });
    }

    function stop() {
      state.runGen += 1;
      clearTimers();
      detachCtxListener();
      chokeActiveAudio();
      if (engine && typeof engine.setStrictGrid === "function") {
        try { engine.setStrictGrid(false); } catch (_) {}
      }
      state.active = false;
      state.phase = "idle";
      state.ripples = [];
      state.blackoutPulses = [];
      state.scheduledHits = [];
      updateHud();
      drawFrame(typeof performance !== "undefined" ? performance.now() : 0);
    }

    function abort(reason) {
      var wasRunning = (state.phase === "listen" || state.phase === "anchor" || state.phase === "blackout" || state.phase === "reveal");
      state.runGen += 1;
      clearTimers();
      detachCtxListener();
      chokeActiveAudio();
      if (engine && typeof engine.setStrictGrid === "function") {
        try { engine.setStrictGrid(false); } catch (_) {}
      }
      if (!wasRunning) return;
      state.abortReason = reason || "interrupted";
      state.phase = "aborted";
      state.blackoutPulses = [];
      state.scheduledHits = [];
      updateHud();
      drawFrame(typeof performance !== "undefined" ? performance.now() : 0);
      try {
        onAbort(state.abortReason);
      } catch (_) {}
    }

    function activate() {
      state.active = true;
      readPalette();
      updateHud();
      drawFrame(typeof performance !== "undefined" ? performance.now() : 0);
    }

    function deactivate() {
      stop();
    }

    function refreshVisuals() {
      readPalette();
      updateHud();
      drawFrame(typeof performance !== "undefined" ? performance.now() : 0);
    }

    /* Bind pointerdown directly on Tap Pad & Canvas (never click — eliminates release jitter!) */
    var onPadPointerDown = function (ev) {
      if (!state.active) return;
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === "mouse") return;
      ev.preventDefault();
      if (state.phase === "idle" || state.phase === "aborted") {
        start();
        return;
      }
      handleTap(ev);
    };

    var onCanvasPointerDown = function (ev) {
      if (!state.active) return;
      if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === "mouse") return;
      if (state.phase === "anchor" || state.phase === "blackout" || state.phase === "listen") {
        ev.preventDefault();
        handleTap(ev);
      }
    };

    if (padBtn) {
      padBtn.addEventListener("pointerdown", onPadPointerDown);
    }
    if (canvas) {
      canvas.addEventListener("pointerdown", onCanvasPointerDown);
    }

    function destroy() {
      stop();
      if (padBtn) padBtn.removeEventListener("pointerdown", onPadPointerDown);
      if (canvas) canvas.removeEventListener("pointerdown", onCanvasPointerDown);
    }

    return {
      activate: activate,
      deactivate: deactivate,
      start: start,
      stop: stop,
      abort: abort,
      destroy: destroy,
      setStage: setStage,
      getStageConfig: function () { return state.stageConfig; },
      getPhase: function () { return state.phase; },
      getLastResult: function () { return state.lastResult; },
      isRunning: function () {
        return state.phase === "listen" || state.phase === "anchor" || state.phase === "blackout" || state.phase === "reveal";
      },
      handleTap: handleTap,
      handleKeyDown: handleKeyDown,
      refreshVisuals: refreshVisuals,
      formatDirectionLabel: formatDirectionLabel
    };
  }

  var api = {
    VERSION: "37.0",
    STAGES: STAGES,
    RANKS: RANKS,
    PERCENTILE_STAGE_PARAMS: PERCENTILE_STAGE_PARAMS,
    create: create,
    getStageList: getStageList,
    generateDailyBlindConfig: generateDailyBlindConfig,
    resolveStageConfig: resolveStageConfig,
    resolveChallengeKit: resolveChallengeKit,
    computeMedian: computeMedian,
    computeAnchorSec: computeAnchorSec,
    evaluateBlackoutRun: evaluateBlackoutRun,
    scoreBlindBeatRun: scoreBlindBeatRun,
    classifyRank: classifyRank,
    erfApprox: erfApprox,
    normalCdf: normalCdf,
    getPercentileParams: getPercentileParams,
    computePercentile: computePercentile,
    buildBeatGridSec: buildBeatGridSec,
    filterTapDebounce: filterTapDebounce,
    formatDateKey: formatDateKey,
    mulberry32: mulberry32,
    fnv1a32: fnv1a32
  };

  global.PocketBlindBeat = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
