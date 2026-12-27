/* ============================================================================
 * PocketChallengeHub — Dual-Mode Challenge Hub, Audio/Mic Mutex & Card Studio
 * ============================================================================
 * Coordinates Mode A (`PocketBlindBeat`) and Mode B (`PocketPitchRunner`) inside
 * the zero-scroll `#challenge-panel` and `#challenge-result-modal` shell.
 *
 * Guarantees:
 *   - Strict Audio / Mic Mutex (`deactivateAll()` & `onVisibilityHidden()`):
 *     0ms immediate stop of blind beat, pitch runner, MediaStreamTracks, and
 *     optional MediaRecorder; restores engine snapshot & audioSession="playback".
 *   - Precise In-App WebView Detection (Threads `Barcelona`, LINE, Instagram,
 *     Facebook, TikTok/Bytedance, WeChat) with zero-dead-end fallbacks.
 *   - Optional `MediaRecorder` clip capture (strictly hidden on iOS & WebView,
 *     capped at 35 seconds).
 *   - 9:16 (1080x1920) & 1:1 (1080x1080) Canvas 2D Battle Card PNG generator
 *     across all 5 physical instrument themes (strict CSP, layered vector glow,
 *     system fonts only, `data:image/png` long-press `<img>` overlay, Wordle
 *     copy + WebView textarea fallback, native file share / Blob download).
 *   - Deep-link landing (`enterFromChallengeParams` / `openFromUrl`) without
 *     overwriting `pd_last_state_v1`.
 * ============================================================================ */
(function (global) {
  "use strict";

  var FONT_UI =
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Hiragino Sans CNS", "Microsoft JhengHei UI", "Noto Sans TC", sans-serif';
  var FONT_DISPLAY =
    '"SF Pro Display", -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang TC", sans-serif';
  var FONT_MONO =
    'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';

  var SHARE_BASE_URL = "https://ohwhatif.com/nodrummer/";
  var DAILY_STORAGE_KEY = "pd_ch_daily_done_v1";
  var MAX_REC_CLIP_MS = 35000;

  /* P1-8: Comprehensive In-App WebView UA regex including Threads (Barcelona) & TikTok */
  var WEBVIEW_UA_RE = /Line\/|Instagram|Barcelona|Threads|FBAN|FBAV|MicroMessenger|BytedanceWebview|Musical_ly|TikTok/i;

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

  /* 5 Physical Instrument Theme Palettes for 9:16 & 1:1 Battle Cards (WCAG AA) */
  var CARD_THEMES = {
    calfskin: {
      id: "calfskin",
      polarity: "light",
      bgTop: "#F3EEE5",
      bgBot: "#E6DEC9",
      panel: "#FAF7F1",
      panelBorder: "rgba(26, 23, 20, 0.16)",
      ink: "#1A1714",
      inkMuted: "#4C453D",
      inkFaint: "#5F574C",
      accent: "#A42F11",
      accentInk: "#FFFBF5",
      stageBg: "#181512",
      stageRecessed: "#100E0C",
      stageLine: "rgba(245, 240, 230, 0.13)",
      stageInk: "#F5F0E6",
      stageMuted: "#BDB2A3",
      stageAccent: "#EA883C",
      stageLive: "#5CE0AE",
      stageRec: "#FF7B6B"
    },
    field808: {
      id: "field808",
      polarity: "light",
      bgTop: "#ECEAE5",
      bgBot: "#DFDDD6",
      panel: "#F5F4F0",
      panelBorder: "rgba(20, 21, 23, 0.18)",
      ink: "#141517",
      inkMuted: "#43464E",
      inkFaint: "#50535B",
      accent: "#A6260C",
      accentInk: "#FFFFFF",
      stageBg: "#131417",
      stageRecessed: "#0B0C0E",
      stageLine: "rgba(244, 243, 239, 0.14)",
      stageInk: "#F4F3EF",
      stageMuted: "#B5B7C0",
      stageAccent: "#F26830",
      stageLive: "#5CE0AE",
      stageRec: "#FF7868"
    },
    bluenote: {
      id: "bluenote",
      polarity: "dark",
      bgTop: "#111B2E",
      bgBot: "#09101C",
      panel: "#152136",
      panelBorder: "rgba(224, 172, 72, 0.28)",
      ink: "#EDF2FA",
      inkMuted: "#A9BAD6",
      inkFaint: "#8AA0C0",
      accent: "#E0AC48",
      accentInk: "#12100A",
      stageBg: "#080D18",
      stageRecessed: "#050911",
      stageLine: "rgba(214, 228, 255, 0.13)",
      stageInk: "#EDF2FA",
      stageMuted: "#A9BAD6",
      stageAccent: "#E8B95E",
      stageLive: "#4FE3A8",
      stageRec: "#FF7B6B"
    },
    console: {
      id: "console",
      polarity: "dark",
      bgTop: "#12201C",
      bgBot: "#09120F",
      panel: "#162722",
      panelBorder: "rgba(210, 178, 120, 0.26)",
      ink: "#E8DFC8",
      inkMuted: "#A6BBAE",
      inkFaint: "#87A397",
      accent: "#3FD6A0",
      accentInk: "#071912",
      stageBg: "#070E0C",
      stageRecessed: "#040908",
      stageLine: "rgba(210, 178, 120, 0.17)",
      stageInk: "#E8DFC8",
      stageMuted: "#A6BBAE",
      stageAccent: "#E8D5A3",
      stageLive: "#4EE3AD",
      stageRec: "#FF7E6E"
    },
    terracotta: {
      id: "terracotta",
      polarity: "dark",
      bgTop: "#1F1713",
      bgBot: "#110C0A",
      panel: "#261C17",
      panelBorder: "rgba(245, 236, 224, 0.18)",
      ink: "#F5ECE0",
      inkMuted: "#C2AF9F",
      inkFaint: "#AA9585",
      accent: "#E86A3B",
      accentInk: "#1A0B05",
      stageBg: "#110C0A",
      stageRecessed: "#0A0706",
      stageLine: "rgba(245, 236, 224, 0.13)",
      stageInk: "#F5ECE0",
      stageMuted: "#C2AF9F",
      stageAccent: "#F58649",
      stageLive: "#4EE0A5",
      stageRec: "#FF7E6B"
    }
  };

  /* Featured v37 Pitch Run stages (always ordered first, default "doremi") */
  var PITCH_FEATURED_ORDER = ["doremi", "song-twinkle", "song-ode", "song-birthday"];

  var SONG_META = {
    doremi: { "zh-Hant": "Do-Re-Mi 音階速通", en: "Do-Re-Mi Scale Rush" },
    "song-twinkle": { "zh-Hant": "小星星", en: "Twinkle Twinkle" },
    "song-ode": { "zh-Hant": "歡樂頌", en: "Ode to Joy" },
    "song-birthday": { "zh-Hant": "生日快樂", en: "Happy Birthday" }
  };

  /* Fallback Pitch stage metadata if PocketPitchRunner hasn't loaded yet */
  var FALLBACK_PITCH_STAGES = [
    { id: "doremi", shortName: { "zh-Hant": "Do-Re-Mi", en: "Do-Re-Mi" }, name: SONG_META.doremi },
    { id: "song-twinkle", shortName: { "zh-Hant": "小星星", en: "Twinkle" }, name: SONG_META["song-twinkle"] },
    { id: "song-ode", shortName: { "zh-Hant": "歡樂頌", en: "Ode to Joy" }, name: SONG_META["song-ode"] },
    { id: "song-birthday", shortName: { "zh-Hant": "生日快樂", en: "Birthday" }, name: SONG_META["song-birthday"] },
    { id: "daily", isDaily: true, name: { "zh-Hant": "每日同關", en: "Daily" } },
    { id: "lv1", name: { "zh-Hant": "Lv.1 暖身定音", en: "Lv.1 Steady Hold" } },
    { id: "lv2", name: { "zh-Hant": "Lv.2 五聲音階", en: "Lv.2 Pentatonic" } },
    { id: "lv3", name: { "zh-Hant": "Lv.3 副歌跳進", en: "Lv.3 Chorus Leaps" } },
    { id: "lv4", name: { "zh-Hant": "Lv.4 滑音彎道", en: "Lv.4 Glissando S" } },
    { id: "lv5", name: { "zh-Hant": "Lv.5 八度懸崖", en: "Lv.5 Octave Cliff" } },
    { id: "lv6", name: { "zh-Hant": "Lv.6 急速連跳", en: "Lv.6 Rapid Jumps" } },
    { id: "endless", name: { "zh-Hant": "無盡開嗓", en: "Endless" } }
  ];

  var KNOWN_BLIND_STAGE_IDS = {
    daily: true,
    "bb-pop": true,
    "bb-ukg": true,
    "bb-jersey": true,
    "bb-54": true
  };

  /* ---- Pure Utility Helpers ---- */
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function safeBlindStageId(rawId) {
    var key = String(rawId || "").toLowerCase();
    return KNOWN_BLIND_STAGE_IDS[key] ? key : "bb-pop";
  }

  function trackTelemetry(path, opts) {
    if (!path) return;
    try {
      var tel = (typeof window !== "undefined" && window.PocketTelemetry)
        ? window.PocketTelemetry
        : (global && global.PocketTelemetry);
      if (tel && typeof tel.track === "function") {
        tel.track(path, opts);
      }
    } catch (_) {}
  }

  function orderPitchStages(rawStages) {
    var list = Array.isArray(rawStages) && rawStages.length ? rawStages : FALLBACK_PITCH_STAGES;
    var byId = {};
    for (var i = 0; i < list.length; i += 1) {
      if (list[i] && list[i].id) byId[list[i].id] = list[i];
    }
    var out = [];
    var seen = {};

    /* 1. Featured v37 stages in canonical order first */
    for (var f = 0; f < PITCH_FEATURED_ORDER.length; f += 1) {
      var fid = PITCH_FEATURED_ORDER[f];
      if (byId[fid]) {
        out.push(byId[fid]);
        seen[fid] = true;
      }
    }
    /* 2. Daily right after featured songs */
    if (byId.daily && !seen.daily) {
      out.push(byId.daily);
      seen.daily = true;
    }
    /* 3. Remaining stages in original order */
    for (var r = 0; r < list.length; r += 1) {
      var st = list[r];
      if (!st || !st.id || seen[st.id]) continue;
      out.push(st);
      seen[st.id] = true;
    }
    return out;
  }

  function formatRushTimeSec(timeMs) {
    if (typeof timeMs !== "number" || !isFinite(timeMs) || timeMs <= 0) return "";
    var sec = timeMs / 1000;
    return (sec >= 100 ? sec.toFixed(1) : sec.toFixed(2)) + "s";
  }

  function resolvePitchSongName(res, lang) {
    if (!res) return "";
    var fromStageName = getLocalizedName(res.stageName, lang);
    if (fromStageName) return fromStageName;
    var sid = res.songId || res.stageId || "";
    if (sid && SONG_META[sid]) return getLocalizedName(SONG_META[sid], lang);
    var stages = (global.PocketPitchRunner && Array.isArray(global.PocketPitchRunner.STAGES))
      ? global.PocketPitchRunner.STAGES
      : FALLBACK_PITCH_STAGES;
    for (var i = 0; i < stages.length; i += 1) {
      if (stages[i] && stages[i].id === sid) {
        return getLocalizedName(stages[i].name || stages[i].shortName, lang) || sid;
      }
    }
    return sid || "Pitch Run";
  }

  function erfFallback(x) {
    var sign = x < 0 ? -1 : 1;
    var ax = Math.abs(x);
    var t = 1 / (1 + 0.3275911 * ax);
    var poly = (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    return sign * (1 - poly * Math.exp(-ax * ax));
  }

  function normalCdfFallback(z) {
    if (!isFinite(z)) return z > 0 ? 1 : 0;
    return 0.5 * (1 + erfFallback(z / Math.SQRT2));
  }

  function inverseNormalApprox(p) {
    /* Rational approximation (Beasley-Springer-Moro style) for plotting bell-curve marker */
    var pp = clamp(Number(p) || 0.5, 0.005, 0.995);
    var q = pp - 0.5;
    if (Math.abs(q) <= 0.42) {
      var r = q * q;
      return q * (((-25.44106049637 * r + 41.39119773534) * r - 18.61500062529) * r + 2.50662823884) /
        ((((3.13082909833 * r - 21.06224101826) * r + 23.08336743743) * r - 8.47351093090) * r + 1);
    }
    var tail = q < 0 ? pp : (1 - pp);
    var s = Math.sqrt(-2 * Math.log(tail));
    var z = (((0.010328 * s + 0.802853) * s + 2.515517) / (((0.001308 * s + 0.189269) * s + 1.432788) * s + 1));
    var val = s - z;
    return q < 0 ? -val : val;
  }

  function resolveResultPercentile(res) {
    if (!res) return null;
    if (res.mode === "pitch") {
      if ((res.cleared || 0) <= 0) return null;
      if (typeof res.percentile === "number" && isFinite(res.percentile)) {
        return clamp(Math.round(res.percentile), 1, 99);
      }
      if (typeof res.avgAbsCents === "number" && isFinite(res.avgAbsCents)) {
        var cents = Math.max(0.5, res.avgAbsCents);
        var zPitch = (Math.log(26) - Math.log(cents)) / 0.55;
        var rawP = normalCdfFallback(zPitch) * 100;
        var total = Math.max(1, res.totalGates || (res.gates && res.gates.length) || res.cleared);
        var ratio = clamp((res.cleared || 0) / total, 0, 1);
        if (!res.allCleared && ratio < 1) {
          rawP *= (0.30 + 0.65 * ratio);
        }
        return clamp(Math.round(rawP), 1, 99);
      }
      return null;
    }

    /* Blind Beat */
    if (!res.valid) return null;
    if (typeof res.percentile === "number" && isFinite(res.percentile)) {
      return clamp(Math.round(res.percentile), 1, 99);
    }
    if (typeof res.maeMs !== "number" || !isFinite(res.maeMs)) return null;
    if (global.PocketBlindBeat && typeof global.PocketBlindBeat.computePercentile === "function") {
      return global.PocketBlindBeat.computePercentile(res.maeMs, {
        stageId: res.stageId,
        bpm: res.bpm,
        meter: res.meter,
        beatsPerBar: res.beatsPerBar
      });
    }
    var mae = Math.max(0.5, res.maeMs);
    var z = (Math.log(28) - Math.log(mae)) / 0.56;
    return clamp(Math.round(normalCdfFallback(z) * 100), 1, 99);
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

  function detectIsIOS(uaOverride, platformOverride, touchPointsOverride) {
    var ua = (typeof uaOverride === "string")
      ? uaOverride
      : ((typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "");
    var plat = (typeof platformOverride === "string")
      ? platformOverride
      : ((typeof navigator !== "undefined" && navigator.platform) ? navigator.platform : "");
    var tp = (typeof touchPointsOverride === "number")
      ? touchPointsOverride
      : ((typeof navigator !== "undefined" && navigator.maxTouchPoints) ? navigator.maxTouchPoints : 0);
    return /iP(hone|ad|od)/i.test(ua) || (plat === "MacIntel" && tp > 1);
  }

  function detectInAppWebView(uaOverride) {
    var ua = (typeof uaOverride === "string")
      ? uaOverride
      : ((typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "");
    return WEBVIEW_UA_RE.test(ua);
  }

  function detectCanRecordClip(canvas, engine) {
    if (detectIsIOS() || detectInAppWebView()) return false;
    if (typeof window === "undefined" || typeof window.MediaRecorder !== "function") return false;
    if (typeof MediaStream !== "function") return false;
    var hasCanvasCap = Boolean(
      (canvas && typeof canvas.captureStream === "function") ||
      (typeof HTMLCanvasElement !== "undefined" && HTMLCanvasElement.prototype && typeof HTMLCanvasElement.prototype.captureStream === "function")
    );
    if (!hasCanvasCap) return false;
    if (engine && engine.ctx && typeof engine.ctx.createMediaStreamDestination !== "function") return false;
    return true;
  }

  function pickSupportedVideoMime() {
    if (typeof window === "undefined" || typeof window.MediaRecorder !== "function") return "";
    var candidates = [
      "video/mp4;codecs=avc1,mp4a",
      "video/mp4",
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      try {
        if (typeof window.MediaRecorder.isTypeSupported === "function" &&
            window.MediaRecorder.isTypeSupported(candidates[i])) {
          return candidates[i];
        }
      } catch (_) {}
    }
    return "";
  }

  function resolveThemePalette(themeId) {
    var id = THEME_ALIAS[String(themeId || "").toLowerCase()] || "calfskin";
    return CARD_THEMES[id] || CARD_THEMES.calfskin;
  }

  function getLocalizedName(obj, lang) {
    if (!obj) return "";
    if (typeof obj === "string") return obj;
    if (lang === "en") return obj.en || obj["zh-Hant"] || "";
    return obj["zh-Hant"] || obj.en || "";
  }

  function buildShareChallengeUrl(params, storage, lang) {
    var p = params || {};
    if (storage && typeof storage.buildChallengeUrl === "function") {
      try {
        var built = storage.buildChallengeUrl(Object.assign({}, p, { lang: lang }));
        if (built) return built;
      } catch (_) {}
    }
    var base = SHARE_BASE_URL;
    try {
      if (
        typeof window !== "undefined" &&
        window.location &&
        window.location.protocol === "https:" &&
        window.location.hostname !== "127.0.0.1" &&
        window.location.hostname !== "localhost"
      ) {
        base = window.location.origin + window.location.pathname;
      }
    } catch (_) {}
    var q = new URLSearchParams();
    q.set("mode", p.mode === "pitch" ? "pitch" : "blind");
    if (p.daily) {
      q.set("daily", formatDateKey(p.daily));
    } else if (p.stage) {
      q.set("stage", String(p.stage));
    }
    if (p.mode !== "pitch") {
      if (p.bpm && isFinite(Number(p.bpm))) q.set("bpm", String(Math.round(Number(p.bpm))));
      if (p.meter) q.set("meter", String(p.meter));
      if (p.groove) q.set("groove", String(p.groove));
    }
    if (p.target !== undefined && p.target !== null && isFinite(Number(p.target))) {
      q.set("target", String(Math.round(Number(p.target))));
    }
    if (lang === "en") q.set("lang", "en");
    return base + "?" + q.toString();
  }

  /* ---- Wordle-Style Share Text Builder (Zero Banned Terms) ---- */
  function buildBlindEmojiRow(beatErrorsMs) {
    if (!Array.isArray(beatErrorsMs) || !beatErrorsMs.length) return "🎯🎯🎯🎯";
    var out = "";
    for (var i = 0; i < beatErrorsMs.length; i += 1) {
      var e = beatErrorsMs[i];
      if (e === null || e === undefined) {
        out += "⬜";
      } else if (Math.abs(e) <= 15) {
        out += "🎯";
      } else if (e < -15) {
        out += "⚡";
      } else {
        out += "🐌";
      }
    }
    return out;
  }

  function buildPitchEmojiRow(res) {
    if (Array.isArray(res.gateOutcomes) && res.gateOutcomes.length) {
      var s = "";
      for (var i = 0; i < res.gateOutcomes.length; i += 1) {
        var g = res.gateOutcomes[i];
        var st = typeof g === "string" ? g : (g && g.status);
        if (st === "perfect" || st === "cleared" || st === "pass") s += "🟢";
        else if (st === "good" || st === "close") s += "🟡";
        else if (st === "crash" || st === "fail" || st === "missed") s += "🔴";
        else s += "⚪";
      }
      return s;
    }
    var total = Math.max(1, res.totalGates || (res.gates && res.gates.length) || 6);
    var cleared = clamp(res.cleared || 0, 0, total);
    var str = "";
    for (var j = 0; j < total; j += 1) {
      if (j < cleared) str += "🟢";
      else if (j === cleared && !res.allCleared) str += "🔴";
      else str += "⚪";
    }
    return str;
  }

  function buildWordleShareText(res, shareUrl, lang) {
    var en = (lang === "en");
    if (!res) return shareUrl;
    var pct = resolveResultPercentile(res);

    if (res.mode === "pitch") {
      var songTitle = resolvePitchSongName(res, lang);
      var dateTag = res.dateStr ? (res.dateStr + (en ? " Daily" : " 每日同關")) : songTitle;
      var emojiRow = buildPitchEmojiRow(res);
      var hasCents = (typeof res.avgAbsCents === "number" && isFinite(res.avgAbsCents));
      var avgC = hasCents ? Math.round(res.avgAbsCents) : null;
      var cleared = res.cleared || 0;
      var total = res.totalGates || (res.gates && res.gates.length) || cleared;
      var rankLabel = getLocalizedName(res.rankTitle, lang) || res.grade || (en ? "Pitch Runner" : "音準闖關者");
      var badge = res.verifiedVoice
        ? (en ? "🎙 Voice Verified" : "🎙 人聲認證")
        : (en ? "👆 Touch Practice" : "👆 觸控試玩");
      var rushTimeStr = (res.variant === "rush") ? formatRushTimeSec(res.timeMs) : "";

      if (en) {
        var enMetaParts = [];
        if (rushTimeStr) enMetaParts.push("⚡ " + rushTimeStr + " Speedrun");
        enMetaParts.push(hasCents ? ("Avg ±" + avgC + " cents") : "Avg N/A");
        if (pct !== null) enMetaParts.push("Beat " + pct + "% of challengers");
        enMetaParts.push("Rank: " + rankLabel);
        return [
          "🎙 Pocket Drummer Pitch Run · " + dateTag + " (" + badge + ")",
          emojiRow + " (" + cleared + "/" + total + " gates)",
          enMetaParts.join(" · "),
          "Try the exact same run 👉 " + shareUrl
        ].join("\n");
      }

      var crashLine = "";
      if (!res.allCleared && res.worstCrash && isFinite(res.worstCrash.errCents)) {
        var wc = Math.round(res.worstCrash.errCents);
        var dir = wc >= 0 ? ("偏高 +" + wc) : ("偏低 " + wc);
        crashLine = "｜走音急煞：" + dir + " cents";
      }
      var zhMetaParts = [];
      if (rushTimeStr) zhMetaParts.push("⚡ 速通 " + rushTimeStr);
      zhMetaParts.push((hasCents ? ("平均誤差 ±" + avgC + " cents") : "平均誤差 未偵測") + crashLine);
      if (pct !== null) zhMetaParts.push("超越 " + pct + "% 挑戰者");
      zhMetaParts.push("評級：" + rankLabel);
      return [
        "🎙 Pocket Drummer 音準闖關｜" + dateTag + "（" + badge + "）",
        emojiRow + "（過關 " + cleared + "/" + total + " 門）",
        zhMetaParts.join("｜"),
        "換你開口挑戰同一關 👉 " + shareUrl
      ].join("\n");
    }

    /* Blind Beat share text */
    var bbStage = getLocalizedName(res.stageName, lang) || (res.bpm + " BPM");
    var bbHeader = res.isDaily && res.dailyDate
      ? (res.dailyDate + (en ? " Daily" : " 每日同拍") + " · " + res.bpm + " BPM " + res.meter)
      : (res.bpm + " BPM " + res.meter + " (" + bbStage + ")");
    var bbRow = buildBlindEmojiRow(res.beatErrorsMs);
    var mae = Math.round(res.maeMs || 0);
    var sd = Math.round(res.sdMs || 0);
    var bias = Math.round(res.biasMs || 0);
    var bbRank = (res.rank && res.rank.title)
      ? getLocalizedName(res.rank.title, lang)
      : (en ? "Pocket Player" : "盲拍挑戰者");

    var dirText;
    if (!res.valid) {
      dirText = en ? "Incomplete run" : "未完成有效盲拍";
    } else if (Math.abs(bias) <= 8) {
      dirText = en ? "Dead On" : "穩在拍上";
    } else if (bias < 0) {
      dirText = en ? ("Rushing " + bias + "ms") : ("搶拍 " + bias + "ms");
    } else {
      dirText = en ? ("Dragging +" + bias + "ms") : ("拖拍 +" + bias + "ms");
    }

    if (en) {
      var bbEnRankLine = "Rank: " + bbRank + (pct !== null ? (" · Beat " + pct + "% of challengers") : "");
      return [
        "🥁 Pocket Drummer Blind Beat · " + bbHeader,
        "Silent bars: " + bbRow,
        "Avg ±" + mae + " ms · SD " + sd + " ms (" + dirText + ")",
        bbEnRankLine,
        "Mute the drums & beat my clock 👉 " + shareUrl
      ].join("\n");
    }
    var bbZhRankLine = "評級：" + bbRank + (pct !== null ? ("｜超越 " + pct + "% 挑戰者") : "");
    return [
      "🥁 Pocket Drummer 盲拍挑戰｜" + bbHeader,
      "黑屏盲拍：" + bbRow,
      "平均誤差 ±" + mae + " ms｜穩定度 " + sd + " ms（" + dirText + "）",
      bbZhRankLine,
      "關掉聲音默數兩小節試試看 👉 " + shareUrl
    ].join("\n");
  }

  /* ---- WebView-Safe Clipboard Copy Helper ---- */
  function copyTextRobust(text) {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return copyTextViaTextarea(text);
      });
    }
    return Promise.resolve(copyTextViaTextarea(text));
  }

  function copyTextViaTextarea(text) {
    if (typeof document === "undefined") return false;
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.className = "sr-only";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (typeof ta.setSelectionRange === "function") {
        ta.setSelectionRange(0, text.length);
      }
      var ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  /* ---- Canvas 2D Battle Card Renderer (9:16 Story & 1:1 Square, Layered Vector) ---- */
  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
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

  function drawDeterministicGrain(ctx, w, h, seed, isDark) {
    var rng = mulberry32(seed);
    ctx.save();
    ctx.fillStyle = isDark ? "rgba(255, 250, 240, 0.025)" : "rgba(20, 18, 15, 0.024)";
    var count = 650;
    for (var i = 0; i < count; i += 1) {
      var gx = rng() * w;
      var gy = rng() * h;
      var sz = 1 + rng() * 1.8;
      ctx.fillRect(gx, gy, sz, sz);
    }
    ctx.restore();
  }

  function drawPillBadge(ctx, text, cx, cy, bg, fg, borderColor, fontSpec, padX, h) {
    ctx.save();
    ctx.font = fontSpec;
    var tw = ctx.measureText(text).width;
    var bw = tw + padX * 2;
    var bx = cx - bw * 0.5;
    var by = cy - h * 0.5;
    drawRoundedRect(ctx, bx, by, bw, h, h * 0.5);
    ctx.fillStyle = bg;
    ctx.fill();
    if (borderColor) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, cx, cy + 1);
    ctx.restore();
    return bw;
  }

  var CARD_EARLY_COLOR = "#4CC9F0";
  var CARD_LATE_COLOR = "#FF8657";

  function drawBlindDeviationScope(ctx, box, res, pal, lang) {
    var en = (lang === "en");
    var x = box.x;
    var y = box.y;
    var w = box.w;
    var h = box.h;

    /* Recessed Dark Optical Stage Box */
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 26);
    ctx.fillStyle = pal.stageBg;
    ctx.fill();
    ctx.strokeStyle = pal.stageLine;
    ctx.lineWidth = 2;
    ctx.stroke();

    /* Scope hairline grid */
    ctx.strokeStyle = pal.stageLine;
    ctx.lineWidth = 1;
    var cols = 8;
    for (var c = 1; c < cols; c += 1) {
      var gx = x + (w * c) / cols;
      ctx.beginPath();
      ctx.moveTo(gx, y + 54);
      ctx.lineTo(gx, y + h - 42);
      ctx.stroke();
    }

    var padL = 96;
    var padR = 54;
    var innerW = w - padL - padR;
    var midX = x + padL + innerW * 0.5;
    var halfSpan = innerW * 0.5;
    var maxMs = 85;
    var chartTop = y + 74;
    var chartBot = y + h - 54;
    var chartH = chartBot - chartTop;

    /* Pocket ±12ms tolerance band */
    var pocketHalfW = (12 / maxMs) * halfSpan;
    ctx.fillStyle = pal.stageLive;
    ctx.globalAlpha = 0.08;
    ctx.fillRect(midX - pocketHalfW, chartTop - 8, pocketHalfW * 2, chartH + 16);
    ctx.globalAlpha = 1;

    /* Zero axis */
    ctx.strokeStyle = pal.stageMuted;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(midX, chartTop - 12);
    ctx.lineTo(midX, chartBot + 10);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    /* Axis headers (color-matched to Early / Pocket / Late bars) */
    ctx.font = "700 22px " + FONT_MONO;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = CARD_EARLY_COLOR;
    ctx.fillText(en ? "← EARLY" : "← 搶拍", x + padL, y + 36);
    ctx.textAlign = "center";
    ctx.fillStyle = pal.stageLive;
    ctx.fillText("0 ms", midX, y + 36);
    ctx.textAlign = "right";
    ctx.fillStyle = CARD_LATE_COLOR;
    ctx.fillText(en ? "LATE →" : "拖拍 →", x + w - padR, y + 36);

    var errs = Array.isArray(res.beatErrorsMs) ? res.beatErrorsMs : [];
    var n = Math.max(1, errs.length);
    var rowH = chartH / n;
    var barH = clamp(rowH * 0.48, 15, 34);

    for (var i = 0; i < n; i += 1) {
      var cy = chartTop + rowH * (i + 0.5);
      var e = errs[i];

      /* Beat label */
      ctx.font = "700 21px " + FONT_MONO;
      ctx.fillStyle = pal.stageMuted;
      ctx.textAlign = "right";
      ctx.fillText("B" + (i + 1), x + padL - 18, cy);

      /* Recessed track slot */
      drawRoundedRect(ctx, x + padL, cy - barH * 0.5, innerW, barH, barH * 0.5);
      ctx.fillStyle = pal.stageRecessed;
      ctx.fill();

      if (e === null || e === undefined) {
        ctx.font = "700 20px " + FONT_MONO;
        ctx.fillStyle = pal.stageRec;
        ctx.textAlign = "center";
        ctx.fillText(en ? "MISS" : "漏拍", midX, cy);
      } else {
        var norm = clamp(e / maxMs, -1, 1);
        var bw = Math.max(10, Math.abs(norm) * halfSpan);
        var bx = norm >= 0 ? midX : (midX - bw);
        var absE = Math.abs(e);
        var barCol = absE <= 12
          ? pal.stageLive
          : (e < 0 ? CARD_EARLY_COLOR : (absE > 38 ? pal.stageRec : CARD_LATE_COLOR));

        /* Crisp vector rounded bar */
        drawRoundedRect(ctx, bx, cy - barH * 0.5, bw, barH, barH * 0.5);
        ctx.fillStyle = barCol;
        ctx.fill();

        /* Exact signed ms readout */
        var valStr = (e > 0 ? "+" : "") + e + "ms";
        ctx.font = "700 19px " + FONT_MONO;
        ctx.fillStyle = pal.stageInk;
        if (norm >= 0) {
          ctx.textAlign = "left";
          var txR = Math.min(x + w - padR - 4, bx + bw + 10);
          if (bx + bw + 82 > x + w - padR) {
            ctx.textAlign = "right";
            ctx.fillText(valStr, midX - 12, cy);
          } else {
            ctx.fillText(valStr, txR, cy);
          }
        } else {
          ctx.textAlign = "right";
          if (bx - 82 < x + padL) {
            ctx.textAlign = "left";
            ctx.fillText(valStr, midX + 12, cy);
          } else {
            ctx.fillText(valStr, bx - 10, cy);
          }
        }
      }
    }

    /* Bottom Reveal Drop line */
    ctx.font = "700 19px " + FONT_MONO;
    ctx.fillStyle = pal.stageAccent;
    ctx.textAlign = "center";
    ctx.fillText(en ? "★ BAR 5 BEAT 1 · REVEAL DROP ★" : "★ 第 5 小節第 1 拍 · 鼓聲回歸揭曉 ★", x + w * 0.5, y + h - 22);
    ctx.restore();
  }

  function drawPercentileDistributionPanel(ctx, box, pct, pal, lang) {
    var en = (lang === "en");
    var x = box.x;
    var y = box.y;
    var w = box.w;
    var h = box.h;
    var pColor = pct >= 75 ? pal.stageLive : (pct >= 40 ? pal.stageAccent : pal.stageRec);

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 22);
    ctx.fillStyle = pal.stageBg;
    ctx.fill();
    ctx.strokeStyle = pal.stageLine;
    ctx.lineWidth = 2;
    ctx.stroke();

    /* Header row */
    ctx.textBaseline = "middle";
    ctx.font = "700 19px " + FONT_MONO;
    ctx.fillStyle = pal.stageMuted;
    ctx.textAlign = "left";
    ctx.fillText(en ? "CHALLENGER PERCENTILE" : "挑戰者百分位分布", x + 28, y + 30);

    ctx.font = "800 24px " + FONT_UI;
    ctx.fillStyle = pColor;
    ctx.textAlign = "right";
    ctx.fillText(
      en ? ("Beat " + pct + "% of challengers") : ("超越 " + pct + "% 挑戰者"),
      x + w - 28,
      y + 30
    );

    /* Normal bell-curve plot area */
    var plotX = x + 36;
    var plotW = w - 72;
    var baseY = y + h - 26;
    var curveH = Math.max(40, h - 84);
    var zMin = -2.8;
    var zMax = 2.8;
    var zVal = clamp(inverseNormalApprox(pct / 100), zMin + 0.12, zMax - 0.12);
    var zToX = function (z) {
      return plotX + ((z - zMin) / (zMax - zMin)) * plotW;
    };
    var pdfToY = function (z) {
      var dens = Math.exp(-0.5 * z * z);
      return baseY - dens * curveH;
    };

    var steps = 56;
    /* 1. Shaded area beaten (zMin -> zVal) */
    ctx.beginPath();
    ctx.moveTo(plotX, baseY);
    for (var i = 0; i <= steps; i += 1) {
      var zi = zMin + (zVal - zMin) * (i / steps);
      ctx.lineTo(zToX(zi), pdfToY(zi));
    }
    ctx.lineTo(zToX(zVal), baseY);
    ctx.closePath();
    ctx.fillStyle = pColor;
    ctx.globalAlpha = 0.28;
    ctx.fill();

    /* 2. Full bell-curve outline */
    ctx.beginPath();
    for (var j = 0; j <= steps; j += 1) {
      var zj = zMin + (zMax - zMin) * (j / steps);
      var px = zToX(zj);
      var py = pdfToY(zj);
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.stageMuted;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    /* 3. Baseline */
    ctx.strokeStyle = pal.stageLine;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(plotX, baseY);
    ctx.lineTo(plotX + plotW, baseY);
    ctx.stroke();

    /* 4. Player marker line + dot */
    var mx = zToX(zVal);
    var my = pdfToY(zVal);
    ctx.strokeStyle = pColor;
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mx, baseY);
    ctx.lineTo(mx, my);
    ctx.stroke();

    ctx.fillStyle = pColor;
    ctx.beginPath();
    ctx.arc(mx, my, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.stageInk;
    ctx.beginPath();
    ctx.arc(mx, my, 3, 0, Math.PI * 2);
    ctx.fill();

    /* Axis corner captions */
    ctx.font = "600 16px " + FONT_MONO;
    ctx.fillStyle = pal.stageMuted;
    ctx.globalAlpha = 0.80;
    ctx.textAlign = "left";
    ctx.fillText("1%", plotX, y + h - 11);
    ctx.textAlign = "center";
    ctx.fillText("50%", plotX + plotW * 0.5, y + h - 11);
    ctx.textAlign = "right";
    ctx.fillText("99%", plotX + plotW, y + h - 11);
    ctx.restore();
  }

  function drawPitchReplayScope(ctx, box, res, pal, lang) {
    var en = (lang === "en");
    var x = box.x;
    var y = box.y;
    var w = box.w;
    var h = box.h;

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 26);
    ctx.fillStyle = pal.stageBg;
    ctx.fill();
    ctx.strokeStyle = pal.stageLine;
    ctx.lineWidth = 2;
    ctx.stroke();

    var padL = 62;
    var padR = 38;
    var padT = 58;
    var padB = 54;
    var plotX = x + padL;
    var plotY = y + padT;
    var plotW = w - padL - padR;
    var plotH = h - padT - padB;

    /* Determine horizontal beat span & vertical semitone span */
    var gates = Array.isArray(res.gates) ? res.gates : [];
    var trace = Array.isArray(res.trace) ? res.trace : [];
    var minBeat = 0;
    var maxBeat = Math.max(8, res.totalBeats || 16);
    var minSemi = -3;
    var maxSemi = 13;

    if (gates.length) {
      var lastG = gates[gates.length - 1];
      maxBeat = Math.max(maxBeat, (lastG.beat || 0) + (lastG.len || 2) + 1);
      var loS = 0;
      var hiS = 8;
      for (var gi = 0; gi < gates.length; gi += 1) {
        var gs = gates[gi].semi || 0;
        var ge = (gates[gi].endSemi !== undefined) ? gates[gi].endSemi : gs;
        loS = Math.min(loS, gs, ge);
        hiS = Math.max(hiS, gs, ge);
      }
      minSemi = Math.min(-3, loS - 2.5);
      maxSemi = Math.max(10, hiS + 2.5);
    }

    var beatToX = function (b) {
      return plotX + clamp((b - minBeat) / Math.max(1, maxBeat - minBeat), 0, 1) * plotW;
    };
    var semiToY = function (s) {
      var u = (s - minSemi) / Math.max(1, maxSemi - minSemi);
      return plotY + (1 - clamp(u, 0, 1)) * plotH;
    };

    /* Scope header */
    ctx.font = "700 20px " + FONT_MONO;
    ctx.fillStyle = pal.stageMuted;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(en ? "PITCH TRACE vs. TARGET GATES" : "整局真實聲線 vs. 目標音準門", plotX, y + 30);
    if (res.tonicNote) {
      ctx.textAlign = "right";
      ctx.fillStyle = pal.stageAccent;
      ctx.fillText((en ? "BASE " : "基準音 ") + res.tonicNote, x + w - padR, y + 30);
    }

    /* Horizontal semitone reference lines */
    ctx.strokeStyle = pal.stageLine;
    ctx.lineWidth = 1;
    var refSemis = [0, 4, 7, 12];
    for (var rs = 0; rs < refSemis.length; rs += 1) {
      var sv = refSemis[rs];
      if (sv < minSemi || sv > maxSemi) continue;
      var gy = semiToY(sv);
      ctx.beginPath();
      ctx.moveTo(plotX, gy);
      ctx.lineTo(plotX + plotW, gy);
      ctx.stroke();
      ctx.font = "600 17px " + FONT_MONO;
      ctx.fillStyle = pal.stageMuted;
      ctx.textAlign = "right";
      ctx.fillText((sv === 0 ? "Do" : "+" + sv), plotX - 10, gy);
    }

    /* Draw Target Gates (straight & smoothstep glissando S-curves) */
    for (var k = 0; k < gates.length; k += 1) {
      var g = gates[k];
      var b0 = g.beat || 0;
      var b1 = b0 + (g.len || 1.5);
      var s0 = g.semi || 0;
      var s1 = (g.endSemi !== undefined) ? g.endSemi : s0;
      var halfTolSemi = ((g.tolCents || res.tolCents || 40) / 100);
      var steps = (s0 === s1) ? 2 : 16;

      var topPts = [];
      var botPts = [];
      for (var st = 0; st <= steps; st += 1) {
        var u = st / steps;
        var smoothU = u * u * (3 - 2 * u);
        var semiCur = s0 + (s1 - s0) * smoothU;
        var bx = beatToX(b0 + (b1 - b0) * u);
        topPts.push({ x: bx, y: semiToY(semiCur + halfTolSemi) });
        botPts.push({ x: bx, y: semiToY(semiCur - halfTolSemi) });
      }

      var isCrashGate = (g.status === "crash" || g.status === "fail" || g.status === "missed");
      var isClearGate = (g.status === "cleared" || g.status === "perfect" || g.status === "pass");
      var gColor = isCrashGate ? pal.stageRec : (isClearGate ? pal.stageLive : pal.stageAccent);

      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (var tp = 1; tp < topPts.length; tp += 1) ctx.lineTo(topPts[tp].x, topPts[tp].y);
      for (var bp = botPts.length - 1; bp >= 0; bp -= 1) ctx.lineTo(botPts[bp].x, botPts[bp].y);
      ctx.closePath();
      ctx.fillStyle = gColor;
      ctx.globalAlpha = 0.20;
      ctx.fill();
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = gColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    /* Draw Continuous Player Voice Trace (3-pass layered phosphor stroke) */
    if (trace.length >= 2) {
      var drawTracePass = function (width, alpha) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        for (var i = 1; i < trace.length; i += 1) {
          var p0 = trace[i - 1];
          var p1 = trace[i];
          if (!p0 || !p1 || p0.voiced === false || p1.voiced === false) continue;
          if ((p1.beat - p0.beat) > 1.2) continue;
          var segCol = pal.stageLive;
          if (p1.zone === "crash" || p1.zone === "off" || Math.abs(p1.errCents || 0) > (res.tolCents || 42)) {
            segCol = pal.stageRec;
          } else if (p1.zone === "good" || p1.zone === "warn" || Math.abs(p1.errCents || 0) > (res.tolCents || 42) * 0.55) {
            segCol = pal.stageAccent;
          }
          ctx.strokeStyle = segCol;
          ctx.beginPath();
          ctx.moveTo(beatToX(p0.beat), semiToY(p0.semi));
          ctx.lineTo(beatToX(p1.beat), semiToY(p1.semi));
          ctx.stroke();
        }
        ctx.restore();
      };
      drawTracePass(11, 0.16);
      drawTracePass(5.5, 0.42);
      drawTracePass(2.8, 0.98);
    }

    /* Highlight Worst Crash Point with dramatic X crosshair + callout pill */
    var crash = res.worstCrash || (Array.isArray(res.crashMarkers) && res.crashMarkers.length ? res.crashMarkers[0] : null);
    if (crash && typeof crash.beat === "number") {
      var cx = beatToX(crash.beat);
      var cy = semiToY(typeof crash.semi === "number" ? crash.semi : 0);
      ctx.save();
      ctx.strokeStyle = pal.stageRec;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 12); ctx.lineTo(cx + 12, cy + 12);
      ctx.moveTo(cx + 12, cy - 12); ctx.lineTo(cx - 12, cy + 12);
      ctx.stroke();

      var cVal = Math.round(crash.errCents || 0);
      var cLabel = isFinite(cVal) && cVal !== 0
        ? ((cVal > 0 ? "+" : "") + cVal + "c " + (cVal > 0 ? (en ? "SHARP" : "偏高") : (en ? "FLAT" : "偏低")))
        : (en ? "PITCH CRASH" : "走音急煞");
      var pillX = clamp(cx, plotX + 120, plotX + plotW - 120);
      var pillY = (cy - 36 < plotY + 24) ? (cy + 38) : (cy - 36);
      drawPillBadge(ctx, "✕ " + cLabel, pillX, pillY, pal.stageRec, "#140806", null, "800 21px " + FONT_MONO, 18, 38);
      ctx.restore();
    }

    /* Bottom Legend */
    ctx.font = "600 19px " + FONT_UI;
    ctx.fillStyle = pal.stageMuted;
    ctx.textAlign = "center";
    ctx.fillText(
      en ? "● Green: Locked   ● Amber: Close   ✕ Coral: Crash" : "● 翠綠：音準鎖定   ● 琥珀：微偏   ✕ 珊瑚紅：走音急煞",
      x + w * 0.5,
      y + h - 24
    );
    ctx.restore();
  }

  function renderBattleCard(canvas, res, opts) {
    if (!canvas || !res) return null;
    var cfg = opts || {};
    var format = cfg.format === "square" ? "square" : "story";
    var lang = cfg.lang === "en" ? "en" : "zh-Hant";
    var en = (lang === "en");
    var pal = resolveThemePalette(cfg.theme);

    var W = 1080;
    var H = format === "square" ? 1080 : 1920;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    var ctx = canvas.getContext("2d");
    if (!ctx) return null;

    /* 1. Physical Chassis Background Gradient + Micro-Grain */
    var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, pal.bgTop);
    bgGrad.addColorStop(1, pal.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);
    drawDeterministicGrain(ctx, W, H, fnv1a32(String(res.mode) + ":" + String(res.stageId) + ":" + String(res.maeMs || res.avgAbsCents || 0)), pal.polarity === "dark");

    /* Outer Instrument Hairline Frame */
    var margin = format === "story" ? 56 : 42;
    drawRoundedRect(ctx, margin, margin, W - margin * 2, H - margin * 2, 34);
    ctx.fillStyle = pal.panel;
    ctx.fill();
    ctx.strokeStyle = pal.panelBorder;
    ctx.lineWidth = 3;
    ctx.stroke();

    var pad = margin + (format === "story" ? 48 : 38);
    var contentW = W - pad * 2;
    var cx = W * 0.5;
    var isPitch = (res.mode === "pitch");
    var pct = resolveResultPercentile(res);
    var rushTimeStr = (isPitch && res.variant === "rush") ? formatRushTimeSec(res.timeMs) : "";

    /* 2. Header Brand & Verification Stamp */
    var headerY = pad + 24;
    ctx.font = "800 25px " + FONT_MONO;
    ctx.fillStyle = pal.inkMuted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(isPitch ? "POCKET DRUMMER · PITCH RUN" : "POCKET DRUMMER · BLIND BEAT", pad, headerY);

    var stampText;
    var stampBg;
    var stampFg;
    if (isPitch) {
      if (res.verifiedVoice) {
        stampText = en ? "🎙 VOICE VERIFIED" : "🎙 人聲認證";
        stampBg = pal.stageLive;
        stampFg = "#091811";
      } else {
        stampText = en ? "👆 TOUCH PRACTICE" : "👆 觸控試玩";
        stampBg = pal.stageAccent;
        stampFg = "#1A0D06";
      }
    } else {
      stampText = en ? "INTERNAL CLOCK" : "靜音兩小節實測";
      stampBg = pal.accent;
      stampFg = pal.accentInk;
    }
    ctx.save();
    ctx.font = "800 21px " + FONT_UI;
    var stW = ctx.measureText(stampText).width + 36;
    drawPillBadge(ctx, stampText, W - pad - stW * 0.5, headerY, stampBg, stampFg, null, "800 21px " + FONT_UI, 18, 42);
    ctx.restore();

    /* Divider rule */
    ctx.strokeStyle = pal.panelBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, headerY + 42);
    ctx.lineTo(W - pad, headerY + 42);
    ctx.stroke();

    /* Stage / Song Subtitle Line */
    var subY = headerY + (format === "story" ? 84 : 70);
    var stageLabel;
    if (isPitch) {
      var songLabel = resolvePitchSongName(res, lang);
      var variantSuffix = res.variant === "rush"
        ? (en ? " · Speedrun" : " · 推牆速通")
        : (res.variant === "survival" ? (en ? " · 3-Life" : " · 3 命生存") : "");
      stageLabel = songLabel + variantSuffix;
    } else {
      stageLabel = (res.isDaily && res.dailyDate ? (res.dailyDate + " · ") : "") +
        res.bpm + " BPM · " + res.meter + " · " + (getLocalizedName(res.stageName, lang) || "");
    }
    ctx.font = "700 " + (format === "story" ? 30 : 24) + "px " + FONT_UI;
    ctx.fillStyle = pal.inkMuted;
    ctx.textAlign = "center";
    ctx.fillText(stageLabel, cx, subY);

    /* 3. Hero Big Score + Rank Title */
    var heroY = subY + (format === "story" ? 104 : 74);
    var heroValue;
    var heroColor;
    var rankTitle;
    var rankComment;
    var hasPitchCents = Boolean(isPitch && typeof res.avgAbsCents === "number" && isFinite(res.avgAbsCents));
    if (isPitch) {
      var avgC = hasPitchCents ? Math.round(res.avgAbsCents) : null;
      if (rushTimeStr && res.allCleared) {
        heroValue = rushTimeStr;
        heroColor = pal.stageLive;
      } else {
        heroValue = hasPitchCents ? ("±" + avgC + (en ? " cents" : " 音分")) : (en ? "N/A" : "未偵測");
        heroColor = (hasPitchCents && res.allCleared && avgC <= 20)
          ? pal.stageLive
          : (res.allCleared ? pal.accent : pal.stageRec);
      }
      rankTitle = getLocalizedName(res.rankTitle, lang) || res.grade || (en ? "Pitch Runner" : "音準闖關");
      rankComment = getLocalizedName(res.rankComment, lang) || "";
    } else {
      var mae = Math.round(res.maeMs || 0);
      heroValue = res.valid ? ("±" + mae + " ms") : (en ? "INCOMPLETE" : "未完成");
      heroColor = !res.valid ? pal.stageRec : (mae <= 15 ? pal.stageLive : (mae <= 30 ? pal.accent : pal.stageRec));
      rankTitle = (res.rank && res.rank.title) ? getLocalizedName(res.rank.title, lang) : "";
      rankComment = (res.rank && res.rank.comment) ? getLocalizedName(res.rank.comment, lang) : "";
    }

    ctx.font = "800 " + (format === "story" ? 110 : 82) + "px " + FONT_MONO;
    ctx.fillStyle = heroColor;
    ctx.textAlign = "center";
    ctx.fillText(heroValue, cx, heroY);

    var rankY = heroY + (format === "story" ? 90 : 64);
    ctx.font = "800 " + (format === "story" ? 50 : 36) + "px " + FONT_DISPLAY;
    ctx.fillStyle = pal.ink;
    ctx.fillText(rankTitle, cx, rankY);

    if (rankComment && format === "story") {
      ctx.font = "500 26px " + FONT_UI;
      ctx.fillStyle = pal.inkMuted;
      ctx.fillText(rankComment, cx, rankY + 50);
    }

    /* 1:1 Square compact percentile pill right under rank title */
    if (format === "square" && pct !== null) {
      var sqPctLabel = en ? ("Beat " + pct + "% of challengers") : ("超越 " + pct + "% 挑戰者");
      var sqPctBg = pct >= 75 ? pal.stageLive : (pct >= 40 ? pal.stageAccent : pal.stageRec);
      drawPillBadge(ctx, sqPctLabel, cx, rankY + 46, sqPctBg, "#0B1210", null, "800 20px " + FONT_UI, 20, 34);
    }

    /* 4. Center Recessed Dark Oscilloscope Visualization */
    var scopeTop;
    var scopeH;
    if (format === "story") {
      scopeTop = rankY + 92;
      scopeH = (pct !== null) ? 610 : 720;
    } else {
      scopeTop = (pct !== null) ? (rankY + 78) : (rankY + 44);
      scopeH = (pct !== null) ? 344 : 384;
    }
    var scopeBox = { x: pad, y: scopeTop, w: contentW, h: scopeH };
    if (isPitch) {
      drawPitchReplayScope(ctx, scopeBox, res, pal, lang);
    } else {
      drawBlindDeviationScope(ctx, scopeBox, res, pal, lang);
    }

    /* 4b. Dedicated 9:16 Percentile Distribution Bell-Curve Panel */
    var afterScopeY = scopeTop + scopeH;
    if (format === "story" && pct !== null) {
      var pctTop = afterScopeY + 24;
      var pctH = 148;
      drawPercentileDistributionPanel(ctx, { x: pad, y: pctTop, w: contentW, h: pctH }, pct, pal, lang);
      afterScopeY = pctTop + pctH;
    }

    /* 5. 3-Column Studio Telemetry Strip */
    var statsTop = afterScopeY + (format === "story" ? 28 : 22);
    var statsH = format === "story" ? 142 : 104;
    var colW = (contentW - 28) / 3;

    var stats;
    if (isPitch) {
      var clearedStr = (res.cleared || 0) + "/" + (res.totalGates || (res.gates && res.gates.length) || 0);
      if (rushTimeStr && !res.allCleared) {
        stats = [
          { k: en ? "SPEEDRUN" : "速通時間", v: rushTimeStr },
          { k: en ? "AVG ERROR" : "平均誤差", v: hasPitchCents ? ("±" + Math.round(res.avgAbsCents) + "c") : "—" },
          { k: en ? "GATES CLEARED" : "過關數", v: clearedStr }
        ];
      } else {
        stats = [
          { k: en ? "AVG ERROR" : "平均誤差", v: hasPitchCents ? ("±" + Math.round(res.avgAbsCents) + "c") : "—" },
          { k: en ? "GATES CLEARED" : "過關數", v: clearedStr },
          { k: en ? "BEST COMBO" : "最高連擊", v: String(res.maxCombo || 0) + "×" }
        ];
      }
    } else {
      var bSigned = Math.round(res.biasMs || 0);
      var biasTxt = !res.valid
        ? "—"
        : (Math.abs(bSigned) <= 6
          ? (en ? "DEAD ON" : "鎖拍")
          : (bSigned < 0 ? ((en ? "RUSH " : "搶拍 ") + bSigned + "ms") : ((en ? "DRAG +" : "拖拍 +") + bSigned + "ms")));
      stats = [
        { k: en ? "MEAN ERROR" : "平均誤差", v: res.valid ? ("±" + Math.round(res.maeMs || 0) + " ms") : "—" },
        { k: en ? "DRIFT / BIAS" : "節奏傾向", v: biasTxt },
        { k: en ? "STEADINESS SD" : "穩定度 SD", v: res.valid ? (Math.round(res.sdMs || 0) + " ms") : "—" }
      ];
    }

    for (var si = 0; si < 3; si += 1) {
      var sx = pad + si * (colW + 14);
      drawRoundedRect(ctx, sx, statsTop, colW, statsH, 18);
      ctx.fillStyle = pal.polarity === "dark" ? "rgba(255,255,255,0.045)" : "rgba(26,23,20,0.045)";
      ctx.fill();
      ctx.strokeStyle = pal.panelBorder;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = "700 " + (format === "story" ? 21 : 17) + "px " + FONT_MONO;
      ctx.fillStyle = pal.inkFaint;
      ctx.fillText(stats[si].k, sx + colW * 0.5, statsTop + statsH * 0.33);

      ctx.font = "800 " + (format === "story" ? 34 : 26) + "px " + FONT_MONO;
      ctx.fillStyle = pal.ink;
      ctx.fillText(stats[si].v, sx + colW * 0.5, statsTop + statsH * 0.70);
    }

    /* 6. Hardware Honesty Line (Blind Beat Bluetooth Compensation > 45ms) */
    var footBaseY = H - margin - (format === "story" ? 72 : 44);
    if (!isPitch && res.compensated && res.anchorMs > 45) {
      var compText = en
        ? ("✓ Auto-compensated +" + res.anchorMs + " ms audio / Bluetooth latency")
        : ("✓ 已自動校正裝置／藍牙延遲 (+" + res.anchorMs + " ms)");
      ctx.font = "600 " + (format === "story" ? 24 : 19) + "px " + FONT_MONO;
      ctx.fillStyle = pal.inkMuted;
      ctx.textAlign = "center";
      ctx.fillText(compText, cx, statsTop + statsH + (format === "story" ? 50 : 28));
    } else if (isPitch && format === "story") {
      var noteHint = res.verifiedVoice
        ? (en ? "Pure-JS YIN pitch engine · 100% on-device" : "裝置端即時音高追蹤 · 音訊絕不上傳")
        : (en ? "Touch Practice mode · Open in Safari/Chrome for Voice" : "觸控試玩模式 · 改用 Safari／Chrome 開啟即可人聲認證");
      ctx.font = "600 23px " + FONT_UI;
      ctx.fillStyle = pal.inkMuted;
      ctx.textAlign = "center";
      ctx.fillText(noteHint, cx, statsTop + statsH + 50);
    }

    /* 7. Bottom Footer CTA & URL */
    ctx.strokeStyle = pal.panelBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pad, footBaseY - (format === "story" ? 42 : 28));
    ctx.lineTo(W - pad, footBaseY - (format === "story" ? 42 : 28));
    ctx.stroke();

    ctx.font = "700 " + (format === "story" ? 26 : 21) + "px " + FONT_UI;
    ctx.fillStyle = pal.ink;
    ctx.textAlign = "left";
    ctx.fillText(
      isPitch
        ? (en ? "Can you clear the same run?" : "來挑戰同一關，看誰先走音撞牆")
        : (en ? "Think your internal clock can beat this?" : "敢不敢關掉聲音比同一拍？"),
      pad,
      footBaseY
    );

    ctx.font = "700 " + (format === "story" ? 24 : 20) + "px " + FONT_MONO;
    ctx.fillStyle = pal.accent;
    ctx.textAlign = "right";
    ctx.fillText("ohwhatif.com/nodrummer", W - pad, footBaseY);

    return canvas;
  }

  function canvasToPngBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (!canvas) {
        reject(new Error("Missing canvas"));
        return;
      }
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(function (blob) {
          if (blob) {
            resolve(blob);
          } else {
            try {
              var b = dataUrlToBlob(canvas.toDataURL("image/png"));
              if (b) resolve(b);
              else reject(new Error("PNG blob failed"));
            } catch (e) {
              reject(e);
            }
          }
        }, "image/png");
        return;
      }
      try {
        var b2 = dataUrlToBlob(canvas.toDataURL("image/png"));
        if (b2) resolve(b2);
        else reject(new Error("PNG encoding unavailable"));
      } catch (e2) {
        reject(e2);
      }
    });
  }

  function dataUrlToBlob(dataUrl) {
    if (!dataUrl || typeof dataUrl !== "string") return null;
    var parts = dataUrl.split(",");
    if (parts.length < 2) return null;
    var mimeMatch = /^data:([^;]+);base64$/i.exec(parts[0]);
    var mime = mimeMatch ? mimeMatch[1] : "image/png";
    var bin = atob(parts[1]);
    var len = bin.length;
    var arr = new Uint8Array(len);
    for (var i = 0; i < len; i += 1) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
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
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 1200);
  }

  /* ---- Main Hub Controller (`PocketChallengeHub.create(deps)`) ---- */
  function create(deps) {
    var d = deps || {};
    var engine = d.engine || null;
    var storage = d.storage || global.PocketStorage || null;
    var tFn = (typeof d.t === "function") ? d.t : null;
    var getGrooves = (typeof d.getGrooves === "function")
      ? d.getGrooves
      : function () { return Array.isArray(d.grooves) ? d.grooves : (global.PocketGrooves || []); };
    var getLang = (typeof d.getLang === "function") ? d.getLang : function () { return "zh-Hant"; };
    var getResolvedTheme = (typeof d.getResolvedTheme === "function")
      ? d.getResolvedTheme
      : function () {
          try {
            return (document && document.body && document.body.getAttribute("data-visual-theme")) || "calfskin";
          } catch (_) {
            return "calfskin";
          }
        };
    var setAudioSessionType = (typeof d.setAudioSessionType === "function")
      ? d.setAudioSessionType
      : function () {};
    var bindAudioContextResilience = (typeof d.bindAudioContextResilience === "function")
      ? d.bindAudioContextResilience
      : function () {};
    var stopDrummerAndMic = (typeof d.stopDrummerAndMic === "function")
      ? d.stopDrummerAndMic
      : function () {};
    var exitToDrummer = (typeof d.exitToDrummer === "function")
      ? d.exitToDrummer
      : function () {};

    function byId(id) {
      return (typeof document !== "undefined") ? document.getElementById(id) : null;
    }

    var dom = {
      panel: byId("challenge-panel"),
      modeBlind: byId("ch-mode-blind"),
      modePitch: byId("ch-mode-pitch"),
      btnExit: byId("ch-btn-exit"),
      rivalBanner: byId("ch-rival-banner"),
      stageStrip: byId("ch-stage-strip"),
      canvasWrap: byId("ch-canvas-wrap"),
      canvas: byId("ch-canvas"),
      hudBadge: byId("ch-hud-badge"),
      hudMetric: byId("ch-hud-metric"),
      hudFeedback: byId("ch-hud-feedback"),
      blindControls: byId("ch-blind-controls"),
      blindPad: byId("ch-blind-pad"),
      blindStart: byId("ch-blind-start"),
      pitchControls: byId("ch-pitch-controls"),
      pitchStart: byId("ch-pitch-start"),
      pitchInputToggle: byId("ch-pitch-input-toggle"),
      pitchVariantToggle: byId("ch-pitch-variant-toggle"),
      pitchCamToggle: byId("ch-pitch-cam-toggle"),
      camVideo: byId("ch-cam-video"),
      pitchRangeLow: byId("ch-pitch-range-low"),
      pitchRangeMid: byId("ch-pitch-range-mid"),
      pitchRangeHigh: byId("ch-pitch-range-high"),
      pitchHpToggle: byId("ch-pitch-hp-toggle"),
      pitchRecBtn: byId("ch-pitch-rec-btn"),
      webviewHint: byId("ch-webview-hint"),
      resModal: byId("challenge-result-modal"),
      resTitle: byId("ch-res-title"),
      resSub: byId("ch-res-sub"),
      resPercentile: byId("ch-res-percentile"),
      resFmtStory: byId("ch-res-fmt-story"),
      resFmtSquare: byId("ch-res-fmt-square"),
      resCanvas: byId("ch-res-canvas"),
      resImg: byId("ch-res-img"),
      resCopy: byId("ch-res-copy"),
      resShare: byId("ch-res-share"),
      resDownload: byId("ch-res-download"),
      resDlVideo: byId("ch-res-dl-video"),
      resRetry: byId("ch-res-retry"),
      resClose: byId("ch-res-close")
    };

    var state = {
      active: false,
      mode: "blind", /* "blind" | "pitch" */
      blindStageId: "bb-pop",
      blindCustomParams: null,
      pitchStageId: "doremi",
      pitchVariant: "rush", /* "rush" | "survival" */
      pitchCamEnabled: false,
      pitchCamBusy: false,
      pitchDateStr: null,
      rivalParams: null,
      savedEngineSnap: null,
      savedEngineExtra: null,
      lastResult: null,
      cardFormat: "story", /* "story" (9:16) | "square" (1:1) */
      modalOpen: false,
      recSupported: detectCanRecordClip(dom.canvas, engine),
      recArmed: false,
      recorder: null,
      recChunks: [],
      recTimerId: 0,
      recStream: null,
      recDestNode: null,
      recDryTapConnected: false,
      lastVideoBlob: null,
      lastVideoExt: "webm",
      copyResetTimerId: 0
    };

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

    /* ---- Engine Snapshot & Clean Restore (P1-5) ---- */
    function captureEngineSnapshot() {
      if (!engine || state.savedEngineSnap) return;
      if (typeof engine.getSnapshot === "function") {
        try { state.savedEngineSnap = engine.getSnapshot(); } catch (_) { state.savedEngineSnap = {}; }
      } else {
        state.savedEngineSnap = {};
      }
      state.savedEngineExtra = {
        kit: engine.kit,
        bpm: engine.bpm,
        exactBpm: engine.exactBpm,
        groove: engine.groove,
        roomScale: engine.roomScale,
        section: engine.section,
        topperMode: engine.topperMode,
        autoFillEnabled: engine.autoFillEnabled,
        userVolume: engine.userVolume,
        voiceGains: engine.voiceGains ? Object.assign({}, engine.voiceGains) : null
      };
    }

    function restoreEngineSnapshot() {
      if (!engine || (!state.savedEngineSnap && !state.savedEngineExtra)) return;
      try {
        if (typeof engine.stop === "function") engine.stop();
        if (typeof engine.setStrictGrid === "function") engine.setStrictGrid(false);
        if (typeof engine.setOutputHighpass === "function") engine.setOutputHighpass(0);
        if (state.savedEngineSnap && typeof engine.restoreSnapshot === "function") {
          engine.restoreSnapshot(state.savedEngineSnap);
        }
        var ex = state.savedEngineExtra;
        if (ex) {
          if (ex.kit && typeof engine.setKit === "function") engine.setKit(ex.kit);
          if (ex.groove && typeof engine.setGroove === "function") engine.setGroove(ex.groove);
          if (ex.exactBpm && typeof engine.setBpm === "function") engine.setBpm(ex.exactBpm);
          if (typeof ex.roomScale === "number") engine.roomScale = ex.roomScale;
          if (ex.section && typeof engine.setSection === "function") engine.setSection(ex.section);
          if (typeof ex.topperMode === "boolean") engine.topperMode = ex.topperMode;
          if (typeof ex.autoFillEnabled === "boolean" && typeof engine.setAutoFill === "function") engine.setAutoFill(ex.autoFillEnabled);
          if (typeof ex.userVolume === "number") engine.userVolume = ex.userVolume;
          if (ex.voiceGains && engine.voiceGains) {
            engine.voiceGains.kick = ex.voiceGains.kick;
            engine.voiceGains.snare = ex.voiceGains.snare;
            engine.voiceGains.hat = ex.voiceGains.hat;
            engine.voiceGains.rim = ex.voiceGains.rim;
          }
          if (typeof engine.updateBusColor === "function") engine.updateBusColor(false);
        }
      } catch (_) {}
      state.savedEngineSnap = null;
      state.savedEngineExtra = null;
    }

    /* ---- Daily Completion Badge Tracking ---- */
    function markDailyCompleted(mode, dateStr) {
      try {
        var today = formatDateKey(dateStr);
        var raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
        var obj = raw ? JSON.parse(raw) : {};
        if (!obj || typeof obj !== "object") obj = {};
        obj[mode + ":" + today] = true;
        window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(obj));
      } catch (_) {}
    }

    function hasCompletedDailyToday() {
      try {
        var today = formatDateKey();
        var raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
        if (!raw) return false;
        var obj = JSON.parse(raw);
        return Boolean(obj && (obj["blind:" + today] || obj["pitch:" + today]));
      } catch (_) {
        return false;
      }
    }

    /* ---- Sub-Engine Instantiation (Blind Beat & Pitch Runner) ---- */
    var blindBeat = null;
    if (global.PocketBlindBeat && typeof global.PocketBlindBeat.create === "function") {
      blindBeat = global.PocketBlindBeat.create({
        engine: engine,
        canvas: dom.canvas,
        padBtn: dom.blindPad,
        startBtn: dom.blindStart,
        hudBadge: dom.hudBadge,
        hudMetric: dom.hudMetric,
        hudFeedback: dom.hudFeedback,
        getGrooves: getGrooves,
        getLang: getLang,
        t: tFn,
        setAudioSessionType: setAudioSessionType,
        onStart: function (cfg) {
          trackTelemetry("nd/blind/start/" + safeBlindStageId(cfg && cfg.id));
        },
        onComplete: function (res) {
          stopClipRecording(true);
          trackTelemetry("nd/blind/complete/" + safeBlindStageId(res && res.stageId));
          if (res && res.compensated) {
            trackTelemetry("nd/blind/bt_comp");
          }
          if (res && res.isDaily && res.valid) markDailyCompleted("blind", res.dailyDate);
          openResultModal(res);
        },
        onAbort: function () {
          stopClipRecording(false);
          trackTelemetry("nd/blind/abort");
        }
      });
    }

    var pitchRunner = null;
    function ensurePitchRunner() {
      if (pitchRunner) return pitchRunner;
      if (global.PocketPitchRunner && typeof global.PocketPitchRunner.create === "function") {
        pitchRunner = global.PocketPitchRunner.create({
          canvas: dom.canvas,
          camVideo: dom.camVideo,
          engine: engine,
          t: tFn,
          getLang: getLang,
          getResolvedTheme: getResolvedTheme,
          setAudioSessionType: setAudioSessionType,
          onTelemetry: function (p, opts) {
            trackTelemetry(p, opts);
          },
          onStateChange: function (pState) {
            syncPitchControlsUi(pState);
          },
          onHudUpdate: function () {
            /* Pitch Run renders its own self-contained optical oscilloscope HUD on canvas.
             * Keep DOM HUD pills cleared in pitch mode so zero double-layer overlap can occur. */
            if (state.mode === "pitch") clearDomHud();
          },
          onMicAlert: function (alertInfo) {
            renderWebViewOrMicBanner(alertInfo);
          },
          onRunComplete: function (res) {
            stopClipRecording(true);
            if (!res || res.aborted) return;
            if (res.stageId === "daily" && res.cleared > 0) markDailyCompleted("pitch", res.dateStr);
            openResultModal(res);
          }
        });
      }
      return pitchRunner;
    }

    /* ---- Optional MediaRecorder Clip Capture (Non-iOS & Non-WebView Only, Max 35s) ---- */
    function cleanupRecorderResources() {
      if (state.recTimerId) {
        clearTimeout(state.recTimerId);
        state.recTimerId = 0;
      }
      if (pitchRunner && typeof pitchRunner.setRecorderDestination === "function") {
        try { pitchRunner.setRecorderDestination(null); } catch (_) {}
      }
      if (state.recDryTapConnected && engine && typeof engine.getMasterDryBus === "function" && state.recDestNode) {
        try { engine.getMasterDryBus().disconnect(state.recDestNode); } catch (_) {}
      }
      state.recDryTapConnected = false;
      state.recDestNode = null;
      if (state.recStream) {
        try {
          var tracks = state.recStream.getTracks();
          for (var i = 0; i < tracks.length; i += 1) tracks[i].stop();
        } catch (_) {}
        state.recStream = null;
      }
      state.recorder = null;
    }

    function startClipRecordingIfArmed() {
      state.lastVideoBlob = null;
      if (dom.resDlVideo) dom.resDlVideo.hidden = true;
      if (!state.recSupported || !state.recArmed || !dom.canvas) return;
      try {
        var canvasStream = dom.canvas.captureStream(30);
        var tracks = canvasStream.getVideoTracks();
        if (engine && engine.ctx && typeof engine.ctx.createMediaStreamDestination === "function") {
          var dest = engine.ctx.createMediaStreamDestination();
          state.recDestNode = dest;
          if (typeof engine.getMasterDryBus === "function" && engine.getMasterDryBus()) {
            try {
              engine.getMasterDryBus().connect(dest);
              state.recDryTapConnected = true;
            } catch (_) {}
          }
          if (pitchRunner && typeof pitchRunner.setRecorderDestination === "function") {
            try { pitchRunner.setRecorderDestination(dest); } catch (_) {}
          }
          var aTracks = dest.stream.getAudioTracks();
          for (var ai = 0; ai < aTracks.length; ai += 1) tracks.push(aTracks[ai]);
        }

        var combined = new MediaStream(tracks);
        state.recStream = combined;
        state.recChunks = [];
        var mime = pickSupportedVideoMime();
        state.lastVideoExt = (mime && mime.indexOf("mp4") >= 0) ? "mp4" : "webm";
        var recOpts = mime ? { mimeType: mime } : undefined;
        var mr = new window.MediaRecorder(combined, recOpts);
        mr.ondataavailable = function (ev) {
          if (ev && ev.data && ev.data.size > 0) state.recChunks.push(ev.data);
        };
        mr.onstop = function () {
          if (state.recChunks.length) {
            state.lastVideoBlob = new Blob(state.recChunks, { type: mime || "video/webm" });
            if (dom.resDlVideo && state.modalOpen) dom.resDlVideo.hidden = false;
          }
          cleanupRecorderResources();
          updateRecButtonUi();
        };
        state.recorder = mr;
        mr.start();
        state.recTimerId = setTimeout(function () {
          stopClipRecording(true);
        }, MAX_REC_CLIP_MS);
        updateRecButtonUi();
      } catch (_) {
        cleanupRecorderResources();
      }
    }

    function stopClipRecording(keepBlob) {
      if (state.recTimerId) {
        clearTimeout(state.recTimerId);
        state.recTimerId = 0;
      }
      if (!keepBlob) {
        state.recChunks = [];
        state.lastVideoBlob = null;
      }
      if (state.recorder && state.recorder.state !== "inactive") {
        try { state.recorder.stop(); } catch (_) { cleanupRecorderResources(); }
      } else {
        cleanupRecorderResources();
      }
      updateRecButtonUi();
    }

    function updateRecButtonUi() {
      if (!dom.pitchRecBtn) return;
      state.recSupported = detectCanRecordClip(dom.canvas, engine);
      if (!state.recSupported) {
        dom.pitchRecBtn.hidden = true;
        return;
      }
      dom.pitchRecBtn.hidden = false;
      var isRec = Boolean(state.recorder && state.recorder.state === "recording");
      dom.pitchRecBtn.classList.toggle("is-active", state.recArmed || isRec);
      dom.pitchRecBtn.classList.toggle("is-recording", isRec);
      dom.pitchRecBtn.setAttribute("aria-pressed", state.recArmed ? "true" : "false");
      if (isRec) {
        dom.pitchRecBtn.textContent = tr("ch_pitch_rec_stop", "● 錄製中（停錄）", "● Recording…");
      } else if (state.recArmed) {
        dom.pitchRecBtn.textContent = tr("ch_pitch_rec_armed", "● 已開啟錄片", "● Clip Armed");
      } else {
        dom.pitchRecBtn.textContent = tr("ch_pitch_rec_btn", "錄製挑戰短片", "Record Clip");
      }
    }

    /* ---- WebView & Mic/Camera Fallback Zero-Dead-End Banner (Zero Inline Styles) ---- */
    function renderWebViewOrMicBanner(alertInfo) {
      var box = dom.webviewHint;
      if (!box) return;
      var isWV = detectInAppWebView();
      var hasMicApi = Boolean(typeof navigator !== "undefined" && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      var alertType = alertInfo && alertInfo.type ? alertInfo.type : "";
      var showForPitch = (state.mode === "pitch") && (isWV || !hasMicApi || Boolean(alertInfo));

      if (!showForPitch) {
        box.hidden = true;
        box.textContent = "";
        return;
      }

      box.hidden = false;
      box.textContent = "";

      var msgSpan = document.createElement("span");
      msgSpan.className = "ch-webview-msg";
      if (alertType === "cam_denied" || alertType === "cam_unavailable") {
        msgSpan.textContent = alertType === "cam_unavailable"
          ? tr(
              "ch_pr_cam_unavailable",
              "此瀏覽器不支援前置鏡頭自拍框，音準闖關不受影響。",
              "Front camera preview is unavailable in this browser. Pitch Run still works normally."
            )
          : tr(
              "ch_pitch_cam_denied",
              "無法開啟前鏡頭（未授權或裝置不支援），已關閉自拍框，音準闖關不受影響。",
              "Camera access denied or unavailable — selfie frame turned off. Pitch Run still works normally."
            );
      } else if (alertType === "dead_mic" || alertType === "muted") {
        msgSpan.textContent = tr(
          "ch_pitch_dead_mic",
          "偵測不到麥克風訊號（可能被系統靜音或藍牙切換中），可重連或先用觸控試玩。",
          "No mic signal detected (muted or Bluetooth switching). Reconnect or use Touch Practice."
        );
      } else if (alertType === "bluetooth") {
        msgSpan.textContent = tr(
          "ch_pitch_bt_hint",
          "藍牙耳機開啟麥克風會切至通話模式，建議拔掉耳機外放或改用有線耳機。",
          "Bluetooth headsets switch to call audio when mic is active. Speaker or wired headphones work best."
        );
      } else if (alertType === "noisy") {
        msgSpan.textContent = tr(
          "ch_pitch_noise_hint",
          "環境聲音偏大，靠近手機 15 公分發聲或戴耳機可大幅提升音準穩定度。",
          "Noisy room detected — sing closer to the mic or wear headphones for steadier tracking."
        );
      } else if (alertType === "feedback") {
        msgSpan.textContent = tr(
          "ch_pitch_feedback_hint",
          "偵測到喇叭回授，請調低手機音量一兩格或改戴有線耳機。",
          "Speaker bleed detected — lower volume slightly or use wired headphones."
        );
      } else {
        msgSpan.textContent = tr(
          "ch_webview_mic_guide",
          "此內建瀏覽器未開放麥克風，已切換為「觸控試玩」；點右上角「⋯」改用 Safari／Chrome 開啟即可開口唱。",
          "Mic unavailable in this in-app browser — switched to Touch Practice. Open in Safari or Chrome for Voice mode."
        );
      }
      box.appendChild(msgSpan);

      var actionsWrap = document.createElement("div");
      actionsWrap.className = "ch-webview-actions";

      if (alertType === "cam_denied" || alertType === "cam_unavailable") {
        var dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.className = "ch-webview-btn";
        dismissBtn.textContent = tr("ch_dismiss", "知道了", "Dismiss");
        dismissBtn.addEventListener("click", function () {
          renderWebViewOrMicBanner(null);
        });
        actionsWrap.appendChild(dismissBtn);
      } else if (alertType === "dead_mic" || alertType === "muted") {
        var reconBtn = document.createElement("button");
        reconBtn.type = "button";
        reconBtn.className = "ch-webview-btn";
        reconBtn.textContent = tr("ch_pitch_reconnect", "重新連線麥克風", "Reconnect Mic");
        reconBtn.addEventListener("click", function () {
          var pr = ensurePitchRunner();
          if (pr && typeof pr.reconnectMic === "function") pr.reconnectMic();
        });
        actionsWrap.appendChild(reconBtn);

        var touchBtn = document.createElement("button");
        touchBtn.type = "button";
        touchBtn.className = "ch-webview-btn";
        touchBtn.textContent = tr("ch_pitch_use_touch", "👆 改用觸控試玩", "👆 Touch Practice");
        touchBtn.addEventListener("click", function () {
          var pr = ensurePitchRunner();
          if (pr && typeof pr.setInputMode === "function") pr.setInputMode("touch");
          renderWebViewOrMicBanner(null);
        });
        actionsWrap.appendChild(touchBtn);
      } else if (isWV || !hasMicApi || alertType === "denied" || alertType === "unavailable") {
        var copyUrlBtn = document.createElement("button");
        copyUrlBtn.type = "button";
        copyUrlBtn.className = "ch-webview-btn";
        copyUrlBtn.textContent = tr("ch_webview_copy_url", "複製網址改用瀏覽器開", "Copy Link for Safari/Chrome");
        copyUrlBtn.addEventListener("click", function () {
          var url = buildCurrentStageUrl();
          copyTextRobust(url).then(function () {
            copyUrlBtn.textContent = tr("ch_copied_short", "✓ 已複製網址", "✓ Link Copied");
            setTimeout(function () {
              copyUrlBtn.textContent = tr("ch_webview_copy_url", "複製網址改用瀏覽器開", "Copy Link for Safari/Chrome");
            }, 2000);
          });
        });
        actionsWrap.appendChild(copyUrlBtn);

        var toBlindBtn = document.createElement("button");
        toBlindBtn.type = "button";
        toBlindBtn.className = "ch-webview-btn";
        toBlindBtn.textContent = tr("ch_webview_try_blind", "🥁 免麥克風玩盲拍", "🥁 Try Blind Beat");
        toBlindBtn.addEventListener("click", function () {
          setMode("blind");
        });
        actionsWrap.appendChild(toBlindBtn);
      }

      if (actionsWrap.childNodes.length) {
        box.appendChild(actionsWrap);
      }
    }

    /* ---- Stage Strip & Rival Banner Rendering ---- */
    function renderStageStrip() {
      if (!dom.stageStrip) return;
      dom.stageStrip.textContent = "";

      var items = [];
      var activeId = "";
      if (state.mode === "blind") {
        items = (global.PocketBlindBeat && typeof global.PocketBlindBeat.getStageList === "function")
          ? global.PocketBlindBeat.getStageList()
          : [];
        activeId = state.blindStageId;
      } else {
        var rawStages = (global.PocketPitchRunner && Array.isArray(global.PocketPitchRunner.STAGES) && global.PocketPitchRunner.STAGES.length)
          ? global.PocketPitchRunner.STAGES
          : FALLBACK_PITCH_STAGES;
        /* Canonical v37 order: doremi, song-twinkle, song-ode, song-birthday first, then daily, lv1..lv6, endless */
        items = orderPitchStages(rawStages);
        activeId = state.pitchStageId;
      }

      for (var i = 0; i < items.length; i += 1) {
        (function (st) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ch-stage-pill";
          btn.setAttribute("data-stage-id", st.id);
          var isAct = (st.id === activeId);
          btn.classList.toggle("is-active", isAct);
          btn.setAttribute("aria-pressed", isAct ? "true" : "false");
          var label = getLocalizedName(st.shortName || st.name, getLang()) || st.id;
          if (st.id === "daily" || st.isDaily) {
            label = "★ " + label;
          }
          btn.textContent = label;
          btn.addEventListener("click", function () {
            selectStage(st.id);
          });
          dom.stageStrip.appendChild(btn);
        })(items[i]);
      }
    }

    function clearDomHud() {
      if (dom.hudBadge) dom.hudBadge.textContent = "";
      if (dom.hudMetric) dom.hudMetric.textContent = "";
      if (dom.hudFeedback) dom.hudFeedback.textContent = "";
    }

    function sanitizeRivalName(raw) {
      if (typeof raw !== "string") return null;
      var cleaned = raw.replace(/[\u0000-\u001F\u007F<>"'`]/g, "").trim();
      if (!cleaned) return null;
      return cleaned.slice(0, 24);
    }

    function renderRivalBanner() {
      if (!dom.rivalBanner) return;
      var rp = state.rivalParams;
      if (!rp || rp.mode !== state.mode) {
        dom.rivalBanner.hidden = true;
        dom.rivalBanner.textContent = "";
        return;
      }
      var hasTarget = (rp.target !== undefined && rp.target !== null && isFinite(Number(rp.target)));
      var rivalName = sanitizeRivalName(rp.rival);
      if (!hasTarget && !rp.daily && !rp.bpm && !rp.stage && !rivalName) {
        dom.rivalBanner.hidden = true;
        return;
      }

      var text;
      if (state.mode === "pitch") {
        if (rivalName) {
          text = hasTarget
            ? (isEn()
              ? (rivalName + " scored ±" + Math.round(Number(rp.target)) + " cents on this course — beat their pitch!")
              : (rivalName + " 在這關跑出 ±" + Math.round(Number(rp.target)) + " cents — 換你開口唱看看！"))
            : (isEn()
              ? (rivalName + " challenged you to this exact Pitch Run stage!")
              : (rivalName + " 邀你挑戰同一關音準闖關 — 直接開始！"));
        } else {
          text = hasTarget
            ? tr(
                "ch_rival_pitch",
                "好友在這關跑出 ±{target} cents — 換你開口唱看看！",
                "Friend scored ±{target} cents on this course — beat their pitch!",
                { target: Math.round(Number(rp.target)) }
              )
            : tr(
                "ch_rival_pitch_join",
                "好友邀你挑戰同一關音準闖關 — 直接開始！",
                "You were challenged to this exact Pitch Run stage!"
              );
        }
      } else {
        var bpmShow = rp.bpm || (blindBeat ? blindBeat.getStageConfig().bpm : 108);
        if (rivalName) {
          text = hasTarget
            ? (isEn()
              ? (rivalName + " scored ±" + Math.round(Number(rp.target)) + " ms at " + bpmShow + " BPM — mute the drums and beat it!")
              : (rivalName + " 在 " + bpmShow + " BPM 盲拍跑出 ±" + Math.round(Number(rp.target)) + " ms — 關掉聲音試試看！"))
            : (isEn()
              ? (rivalName + " challenged you to this exact Blind Beat groove!")
              : (rivalName + " 邀你比同一拍盲拍挑戰 — 點下方開始！"));
        } else {
          text = hasTarget
            ? tr(
                "ch_rival_blind",
                "好友在 {bpm} BPM 盲拍跑出 ±{target} ms — 關掉聲音試試看！",
                "Friend scored ±{target} ms at {bpm} BPM — mute the drums and beat it!",
                { bpm: bpmShow, target: Math.round(Number(rp.target)) }
              )
            : tr(
                "ch_rival_blind_join",
                "好友邀你比同一拍盲拍挑戰 — 點下方開始！",
                "You were challenged to this exact Blind Beat groove!"
              );
        }
      }
      dom.rivalBanner.textContent = text;
      dom.rivalBanner.hidden = false;
    }

    function syncPitchControlsUi(pState) {
      var pr = pitchRunner;
      var st = pState || (pr && typeof pr.getState === "function" ? pr.getState() : null);

      /* Sync v37 variant & camera toggles safely even before runner initializes */
      if (dom.pitchVariantToggle) {
        var variant = (st && (st.variant === "survival" || st.variant === "rush"))
          ? st.variant
          : state.pitchVariant;
        state.pitchVariant = variant;
        var isRush = (variant !== "survival");
        dom.pitchVariantToggle.textContent = isRush
          ? tr("ch_pitch_variant_rush", "⚡ 推牆速通", "⚡ Speedrun")
          : tr("ch_pitch_variant_survival", "♥ 3 命生存", "♥ 3-Life");
        dom.pitchVariantToggle.classList.toggle("is-active", isRush);
        dom.pitchVariantToggle.setAttribute("aria-pressed", isRush ? "true" : "false");
      }

      if (dom.pitchCamToggle) {
        var camOn = (st && typeof st.camEnabled === "boolean")
          ? st.camEnabled
          : ((st && typeof st.cameraEnabled === "boolean")
            ? st.cameraEnabled
            : state.pitchCamEnabled);
        state.pitchCamEnabled = camOn;
        dom.pitchCamToggle.textContent = camOn
          ? tr("ch_pitch_cam_on", "📷 自拍框：開", "📷 Selfie: On")
          : tr("ch_pitch_cam_off", "📷 自拍框", "📷 Selfie");
        dom.pitchCamToggle.classList.toggle("is-active", camOn);
        dom.pitchCamToggle.setAttribute("aria-pressed", camOn ? "true" : "false");
      }

      if (!st) {
        updateRecButtonUi();
        return;
      }

      if (dom.pitchStart) {
        var running = Boolean(st.running || st.phase === "running" || st.phase === "countdown" || st.phase === "calibrating");
        dom.pitchStart.textContent = running
          ? tr("ch_pitch_retry_btn", "重來本關", "Restart")
          : (st.inputMode === "touch"
            ? tr("ch_pitch_start_touch", "開始觸控試玩", "Start Touch Run")
            : tr("ch_pitch_start_voice", "開口開始挑戰", "Start with Voice"));
      }
      if (dom.pitchInputToggle) {
        var isVoice = (st.inputMode !== "touch");
        dom.pitchInputToggle.textContent = isVoice
          ? tr("ch_pitch_badge_voice", "🎙 人聲認證", "🎙 Voice")
          : tr("ch_pitch_badge_touch", "👆 觸控試玩", "👆 Touch");
        dom.pitchInputToggle.classList.toggle("is-active", isVoice);
        dom.pitchInputToggle.setAttribute("aria-pressed", isVoice ? "true" : "false");
      }
      if (dom.pitchHpToggle) {
        var hpOn = Boolean(st.headphoneMode);
        dom.pitchHpToggle.textContent = hpOn
          ? tr("ch_pitch_hp_on", "🎧 耳機全頻", "🎧 Headphones")
          : tr("ch_pitch_hp_off", "🔊 喇叭防回授", "🔊 Speaker-Safe");
        dom.pitchHpToggle.classList.toggle("is-active", hpOn);
        dom.pitchHpToggle.setAttribute("aria-pressed", hpOn ? "true" : "false");
      }
      var preset = st.tonicPreset || "mid";
      if (dom.pitchRangeLow) {
        dom.pitchRangeLow.classList.toggle("is-active", preset === "low");
        dom.pitchRangeLow.setAttribute("aria-pressed", preset === "low" ? "true" : "false");
      }
      if (dom.pitchRangeMid) {
        dom.pitchRangeMid.classList.toggle("is-active", preset === "mid");
        dom.pitchRangeMid.setAttribute("aria-pressed", preset === "mid" ? "true" : "false");
      }
      if (dom.pitchRangeHigh) {
        dom.pitchRangeHigh.classList.toggle("is-active", preset === "high");
        dom.pitchRangeHigh.setAttribute("aria-pressed", preset === "high" ? "true" : "false");
      }
      updateRecButtonUi();
    }

    function syncModeToggleUi() {
      var isBlind = (state.mode === "blind");
      if (dom.modeBlind) {
        dom.modeBlind.classList.toggle("is-active", isBlind);
        dom.modeBlind.setAttribute("aria-pressed", isBlind ? "true" : "false");
      }
      if (dom.modePitch) {
        dom.modePitch.classList.toggle("is-active", !isBlind);
        dom.modePitch.setAttribute("aria-pressed", !isBlind ? "true" : "false");
      }
      if (dom.blindControls) dom.blindControls.hidden = !isBlind;
      if (dom.pitchControls) dom.pitchControls.hidden = isBlind;
      if (dom.panel) dom.panel.setAttribute("data-ch-mode", state.mode);
    }

    function disableCameraSafely() {
      state.pitchCamEnabled = false;
      state.pitchCamBusy = false;
      if (pitchRunner && typeof pitchRunner.setCameraEnabled === "function") {
        try {
          var p = pitchRunner.setCameraEnabled(false);
          if (p && typeof p.catch === "function") p.catch(function () {});
        } catch (_) {}
      }
    }

    function selectStage(stageId, extraOpts) {
      if (state.mode === "blind") {
        state.blindStageId = stageId;
        state.blindCustomParams = extraOpts || null;
        if (blindBeat) {
          blindBeat.setStage(extraOpts ? Object.assign({ stage: stageId }, extraOpts) : stageId);
        }
      } else {
        state.pitchStageId = stageId;
        state.pitchDateStr = (extraOpts && extraOpts.dateStr) ? extraOpts.dateStr : null;
        var pr = ensurePitchRunner();
        if (pr && typeof pr.setStage === "function") {
          pr.setStage(stageId, {
            dateStr: state.pitchDateStr || undefined,
            rivalTarget: (state.rivalParams && state.rivalParams.mode === "pitch") ? state.rivalParams.target : undefined
          });
        }
      }
      renderStageStrip();
      renderRivalBanner();
    }

    function setMode(nextMode) {
      var target = (nextMode === "pitch") ? "pitch" : "blind";
      /* Strict Mutex: stop active mode, release mic & camera in 0ms before switching */
      stopClipRecording(false);
      disableCameraSafely();
      if (blindBeat) blindBeat.deactivate();
      if (pitchRunner) {
        try { pitchRunner.stop({ releaseMic: true }); } catch (_) {}
        try { pitchRunner.deactivate(); } catch (_) {}
      }
      if (engine && typeof engine.setOutputHighpass === "function") {
        try { engine.setOutputHighpass(0); } catch (_) {}
      }
      if (engine && typeof engine.setStrictGrid === "function") {
        try { engine.setStrictGrid(false); } catch (_) {}
      }
      try { setAudioSessionType("playback", { forcePlayback: true }); } catch (_) {}

      state.mode = target;
      if (target === "pitch") {
        /* Clear Blind Beat DOM HUD pills immediately so zero stale text leaks onto Pitch Run */
        clearDomHud();
      }
      syncModeToggleUi();
      renderStageStrip();
      renderRivalBanner();

      if (!state.active) return;

      if (target === "blind") {
        renderWebViewOrMicBanner(null);
        if (blindBeat) {
          blindBeat.setStage(state.blindCustomParams || state.blindStageId);
          blindBeat.activate();
        }
      } else {
        clearDomHud();
        var pr = ensurePitchRunner();
        if (pr) {
          if (typeof pr.setVariant === "function") {
            try { pr.setVariant(state.pitchVariant); } catch (_) {}
          }
          if (typeof pr.setStage === "function") {
            pr.setStage(state.pitchStageId, {
              dateStr: state.pitchDateStr || undefined,
              rivalTarget: (state.rivalParams && state.rivalParams.mode === "pitch") ? state.rivalParams.target : undefined
            });
          }
          if (typeof pr.activate === "function") pr.activate();
          /* Auto-switch to Touch Practice with zero-dead-end guidance inside WebViews */
          var micOk = (typeof global.PocketPitchRunner.canUseMic === "function")
            ? global.PocketPitchRunner.canUseMic()
            : Boolean(navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
          if (detectInAppWebView() || !micOk) {
            if (typeof pr.setInputMode === "function") pr.setInputMode("touch");
            renderWebViewOrMicBanner({ type: "unavailable" });
          } else {
            renderWebViewOrMicBanner(null);
          }
          syncPitchControlsUi();
        }
      }
    }

    /* ---- Result Modal & 3-Way WebView Share Loop ---- */
    function buildCurrentStageUrl(res) {
      var r = res || state.lastResult;
      if (r && r.mode === "pitch") {
        var rStage = r.stageId || r.songId;
        return buildShareChallengeUrl({
          mode: "pitch",
          stage: rStage === "daily" ? undefined : rStage,
          daily: rStage === "daily" ? (r.dateStr || formatDateKey()) : undefined,
          target: (typeof r.avgAbsCents === "number" && isFinite(r.avgAbsCents)) ? Math.round(r.avgAbsCents) : undefined
        }, storage, getLang());
      }
      if (r && r.mode === "blind") {
        return buildShareChallengeUrl({
          mode: "blind",
          stage: r.isDaily ? undefined : r.stageId,
          daily: r.isDaily ? (r.dailyDate || formatDateKey()) : undefined,
          bpm: r.isDaily ? undefined : r.bpm,
          meter: r.isDaily ? undefined : r.meter,
          groove: r.isDaily ? undefined : r.grooveId,
          target: r.valid ? Math.round(r.maeMs) : undefined
        }, storage, getLang());
      }
      if (state.mode === "pitch") {
        return buildShareChallengeUrl({
          mode: "pitch",
          stage: state.pitchStageId === "daily" ? undefined : state.pitchStageId,
          daily: state.pitchStageId === "daily" ? (state.pitchDateStr || formatDateKey()) : undefined
        }, storage, getLang());
      }
      var cfg = blindBeat ? blindBeat.getStageConfig() : { id: state.blindStageId, bpm: 108, meter: "4/4" };
      return buildShareChallengeUrl({
        mode: "blind",
        stage: cfg.isDaily ? undefined : cfg.id,
        daily: cfg.isDaily ? (cfg.dailyDate || formatDateKey()) : undefined,
        bpm: cfg.isDaily ? undefined : cfg.bpm,
        meter: cfg.isDaily ? undefined : cfg.meter,
        groove: cfg.isDaily ? undefined : cfg.grooveId
      }, storage, getLang());
    }

    function renderResultCardAndPreview() {
      if (!state.lastResult || !dom.resCanvas) return;
      renderBattleCard(dom.resCanvas, state.lastResult, {
        format: state.cardFormat,
        lang: getLang(),
        theme: getResolvedTheme()
      });
      /* Channel 3: Sync data:image/png into transparent long-press <img> overlay (strict CSP safe) */
      if (dom.resImg) {
        try {
          dom.resImg.src = dom.resCanvas.toDataURL("image/png");
          dom.resImg.alt = tr("ch_res_img_alt", "長按儲存戰績卡", "Long-press to save result card");
        } catch (_) {}
      }
      if (dom.resFmtStory) {
        dom.resFmtStory.classList.toggle("is-active", state.cardFormat === "story");
        dom.resFmtStory.setAttribute("aria-pressed", state.cardFormat === "story" ? "true" : "false");
      }
      if (dom.resFmtSquare) {
        dom.resFmtSquare.classList.toggle("is-active", state.cardFormat === "square");
        dom.resFmtSquare.setAttribute("aria-pressed", state.cardFormat === "square" ? "true" : "false");
      }
    }

    function openResultModal(res) {
      if (!res) return;
      state.lastResult = res;
      state.modalOpen = true;
      var pct = resolveResultPercentile(res);

      if (dom.resTitle) {
        if (res.mode === "pitch") {
          dom.resTitle.textContent = getLocalizedName(res.rankTitle, getLang()) || tr("ch_res_pitch_title", "音準闖關結算", "Pitch Run Result");
        } else {
          dom.resTitle.textContent = (res.rank && res.rank.title)
            ? getLocalizedName(res.rank.title, getLang())
            : tr("ch_res_blind_title", "盲拍挑戰結算", "Blind Beat Result");
        }
      }
      if (dom.resSub) {
        if (res.mode === "pitch") {
          var badgeStr = res.verifiedVoice
            ? tr("ch_pitch_badge_voice", "🎙 人聲認證", "🎙 Voice Verified")
            : tr("ch_pitch_badge_touch", "👆 觸控試玩", "👆 Touch Practice");
          var hasCentsSub = (typeof res.avgAbsCents === "number" && isFinite(res.avgAbsCents));
          var centsSub = hasCentsSub
            ? ("±" + Math.round(res.avgAbsCents) + " cents")
            : (isEn() ? "N/A" : "未偵測");
          var songSub = resolvePitchSongName(res, getLang());
          var rushStr = (res.variant === "rush") ? formatRushTimeSec(res.timeMs) : "";
          var subParts = [];
          if (songSub) subParts.push(songSub);
          if (rushStr) {
            subParts.push(tr("ch_res_rush_time", "速通 {sec}", "Speedrun {sec}", { sec: rushStr }));
          }
          subParts.push(badgeStr);
          subParts.push(centsSub);
          subParts.push((res.cleared || 0) + "/" + (res.totalGates || 0));
          dom.resSub.textContent = subParts.join(" · ");
        } else {
          var baseSub = res.valid
            ? ("±" + Math.round(res.maeMs || 0) + " ms · SD " + Math.round(res.sdMs || 0) + " ms")
            : tr("ch_bb_incomplete_short", "未完成有效盲拍", "Incomplete Run");
          if (res.compensated && res.anchorMs > 45) {
            baseSub += isEn()
              ? (" · BT +" + res.anchorMs + "ms")
              : (" · 已校正藍牙 +" + res.anchorMs + "ms");
          }
          dom.resSub.textContent = baseSub;
        }
      }

      if (dom.resPercentile) {
        if (pct !== null) {
          dom.resPercentile.textContent = tr(
            "ch_res_percentile",
            "超越 {pct}% 挑戰者",
            "Beat {pct}% of challengers",
            { pct: pct }
          );
          dom.resPercentile.hidden = false;
        } else {
          dom.resPercentile.textContent = "";
          dom.resPercentile.hidden = true;
        }
      }

      if (dom.resDlVideo) {
        dom.resDlVideo.hidden = !state.lastVideoBlob;
      }

      renderResultCardAndPreview();
      if (dom.resModal) {
        dom.resModal.hidden = false;
      }
    }

    function closeResultModal() {
      state.modalOpen = false;
      if (dom.resModal) dom.resModal.hidden = true;
    }

    function buildCardFilename() {
      var r = state.lastResult || {};
      var modeTag = r.mode === "pitch" ? "pitch" : "blind";
      var fmtTag = state.cardFormat === "square" ? "1x1" : "9x16";
      var datePart = r.dailyDate || r.dateStr || formatDateKey();
      return "pocket-drummer-" + modeTag + "-" + datePart + "-" + fmtTag + ".png";
    }

    function handleCopyShare() {
      trackTelemetry("nd/share/copy_link");
      var url = buildCurrentStageUrl(state.lastResult);
      var copyText = buildWordleShareText(state.lastResult, url, getLang());
      copyTextRobust(copyText).then(function () {
        if (!dom.resCopy) return;
        if (state.copyResetTimerId) clearTimeout(state.copyResetTimerId);
        dom.resCopy.textContent = tr("ch_res_copied", "✓ 已複製戰績與連結", "✓ Copied Score & Link");
        state.copyResetTimerId = setTimeout(function () {
          if (dom.resCopy) dom.resCopy.textContent = tr("ch_res_copy_btn", "複製戰績與挑戰連結", "Copy Score & Link");
        }, 2200);
      });
    }

    function handleDownloadPng() {
      if (!dom.resCanvas) return;
      trackTelemetry("nd/share/png_download");
      var fname = buildCardFilename();
      canvasToPngBlob(dom.resCanvas).then(function (blob) {
        triggerBlobDownload(blob, fname);
      }).catch(function () {});
    }

    function handleNativeShare() {
      if (!dom.resCanvas) return;
      trackTelemetry("nd/share/native");
      var fname = buildCardFilename();
      var url = buildCurrentStageUrl(state.lastResult);
      var shareText = buildWordleShareText(state.lastResult, url, getLang());
      canvasToPngBlob(dom.resCanvas).then(function (blob) {
        if (
          typeof File === "function" &&
          typeof navigator !== "undefined" &&
          typeof navigator.canShare === "function" &&
          typeof navigator.share === "function"
        ) {
          var file = null;
          try { file = new File([blob], fname, { type: "image/png" }); } catch (_) {}
          if (file) {
            var ok = false;
            try { ok = Boolean(navigator.canShare({ files: [file] })); } catch (_) {}
            if (ok) {
              return navigator.share({
                files: [file],
                title: "Pocket Drummer",
                text: shareText
              }).catch(function (err) {
                if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) return;
                triggerBlobDownload(blob, fname);
              });
            }
          }
        }
        triggerBlobDownload(blob, fname);
      }).catch(function () {
        handleCopyShare();
      });
    }

    function handleDownloadVideo() {
      if (!state.lastVideoBlob) return;
      var datePart = formatDateKey();
      triggerBlobDownload(state.lastVideoBlob, "pocket-drummer-clip-" + datePart + "." + state.lastVideoExt);
    }

    function handleRetryFromModal() {
      trackTelemetry("nd/ch/retry");
      closeResultModal();
      if (state.mode === "blind" && blindBeat) {
        blindBeat.start();
      } else if (state.mode === "pitch") {
        startPitchRun();
      }
    }

    function startPitchRun() {
      var pr = ensurePitchRunner();
      if (!pr) return;
      bindAudioContextResilience();
      startClipRecordingIfArmed();
      var resP = (typeof pr.start === "function") ? pr.start() : null;
      if (resP && typeof resP.catch === "function") {
        resP.catch(function () {
          stopClipRecording(false);
        });
      }
    }

    /* ---- Public Lifecycle & Deep-Link Entry ---- */
    function onEnter(opts) {
      stopDrummerAndMic();
      captureEngineSnapshot();
      bindAudioContextResilience();
      state.active = true;
      trackTelemetry("nd/act/open_challenge");
      var targetMode = (opts && opts.mode) ? opts.mode : state.mode;
      setMode(targetMode);
      updateRecButtonUi();
    }

    function deactivateAll(opts) {
      var cfg = opts || {};
      stopClipRecording(false);
      disableCameraSafely();
      if (blindBeat) {
        try { blindBeat.deactivate(); } catch (_) {}
      }
      if (pitchRunner) {
        try { pitchRunner.stop({ releaseMic: true }); } catch (_) {}
        try { pitchRunner.deactivate(); } catch (_) {}
      }
      if (cfg.keepModal !== true) {
        closeResultModal();
      }
      state.active = false;
      restoreEngineSnapshot();
      try { setAudioSessionType("playback"); } catch (_) {}
    }

    /* P1-9: 0ms immediate abort & mic/camera track release on tab/app hide (NEVER 2s setTimeout) */
    function onVisibilityHidden() {
      stopClipRecording(false);
      disableCameraSafely();
      if (blindBeat && blindBeat.isRunning()) {
        try { blindBeat.abort("visibility_hidden"); } catch (_) {}
      }
      if (pitchRunner) {
        if (typeof pitchRunner.onVisibilityHidden === "function") {
          try { pitchRunner.onVisibilityHidden(); } catch (_) {}
        } else if (typeof pitchRunner.stop === "function") {
          try { pitchRunner.stop({ releaseMic: true }); } catch (_) {}
        }
      }
      try { setAudioSessionType("playback", { forcePlayback: true }); } catch (_) {}
      try {
        if (typeof navigator !== "undefined" && navigator.audioSession && "type" in navigator.audioSession) {
          navigator.audioSession.type = "playback";
        }
      } catch (_) {}
    }

    function enterFromChallengeParams(params) {
      var p = params || {};
      var mode = (p.mode === "pitch") ? "pitch" : "blind";
      state.rivalParams = {
        mode: mode,
        stage: p.stage || null,
        daily: p.daily || null,
        bpm: p.bpm || null,
        meter: p.meter || null,
        groove: p.groove || null,
        target: (p.target !== undefined && p.target !== null) ? Number(p.target) : null,
        rival: sanitizeRivalName(p.rival)
      };

      if (mode === "pitch") {
        if (p.variant === "rush" || p.variant === "survival") {
          state.pitchVariant = p.variant;
        }
        if (p.daily) {
          state.pitchStageId = "daily";
          state.pitchDateStr = (typeof p.daily === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.daily))
            ? p.daily
            : formatDateKey();
        } else if (p.stage) {
          var stNorm = String(p.stage).toLowerCase();
          if (/^[1-6]$/.test(stNorm)) stNorm = "lv" + stNorm;
          state.pitchStageId = stNorm;
          state.pitchDateStr = null;
        } else {
          state.pitchStageId = "doremi";
          state.pitchDateStr = null;
        }
      } else {
        if (p.daily) {
          state.blindStageId = "daily";
          state.blindCustomParams = {
            stage: "daily",
            daily: (typeof p.daily === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.daily))
              ? p.daily
              : formatDateKey()
          };
        } else {
          state.blindStageId = p.stage || "bb-pop";
          state.blindCustomParams = (p.bpm || p.meter || p.groove || p.stage)
            ? { stage: p.stage || "bb-pop", bpm: p.bpm, meter: p.meter, groove: p.groove }
            : null;
        }
      }

      onEnter({ mode: mode });
    }

    function handleKeyDown(ev) {
      if (!state.active && !state.modalOpen) return false;
      if (ev && ev._pdChHandled) return true;
      if (ev) ev._pdChHandled = true;
      var code = ev.code || "";
      if (state.modalOpen) {
        if (code === "Escape") {
          ev.preventDefault();
          closeResultModal();
          return true;
        }
        return true;
      }
      if (code === "Escape") {
        ev.preventDefault();
        if (state.mode === "blind" && blindBeat && blindBeat.isRunning()) {
          blindBeat.stop();
          return true;
        }
        if (state.mode === "pitch" && pitchRunner) {
          var pSt = (typeof pitchRunner.getState === "function") ? pitchRunner.getState() : null;
          if (pSt && (pSt.running || pSt.phase === "running" || pSt.phase === "calibrating")) {
            pitchRunner.stop({ releaseMic: false });
            return true;
          }
        }
        return true;
      }
      if (state.mode === "blind" && blindBeat) {
        return Boolean(blindBeat.handleKeyDown(ev));
      }
      if (state.mode === "pitch" && pitchRunner && typeof pitchRunner.handleKeyDown === "function") {
        return Boolean(pitchRunner.handleKeyDown(ev));
      }
      return false;
    }

    function refreshTheme() {
      if (blindBeat) blindBeat.refreshVisuals();
      if (pitchRunner && typeof pitchRunner.refreshTheme === "function") pitchRunner.refreshTheme();
      if (state.modalOpen && state.lastResult) renderResultCardAndPreview();
    }

    function refreshLanguage() {
      renderStageStrip();
      renderRivalBanner();
      if (blindBeat) blindBeat.refreshVisuals();
      syncPitchControlsUi();
      if (state.mode === "pitch") renderWebViewOrMicBanner(null);
      updateRecButtonUi();
      if (state.modalOpen && state.lastResult) openResultModal(state.lastResult);
    }

    function isAudioActive() {
      if (!state.active) return false;
      if (state.mode === "blind" && blindBeat && blindBeat.isRunning()) return true;
      if (state.mode === "pitch" && pitchRunner && typeof pitchRunner.getState === "function") {
        var st = pitchRunner.getState();
        return Boolean(st && (st.running || st.micActive || st.phase === "running" || st.phase === "calibrating"));
      }
      return false;
    }

    /* ---- Bind DOM Events ---- */
    var boundListeners = [];
    function listen(el, type, fn) {
      if (!el) return;
      el.addEventListener(type, fn);
      boundListeners.push({ el: el, type: type, fn: fn });
    }

    listen(dom.modeBlind, "click", function () { setMode("blind"); });
    listen(dom.modePitch, "click", function () { setMode("pitch"); });
    listen(dom.btnExit, "click", function () {
      deactivateAll();
      exitToDrummer();
    });

    listen(dom.blindStart, "click", function () {
      if (!blindBeat) return;
      var ph = blindBeat.getPhase();
      if (ph === "finished" || ph === "aborted" || blindBeat.isRunning()) {
        trackTelemetry("nd/ch/retry");
      }
      bindAudioContextResilience();
      blindBeat.start();
    });

    listen(dom.pitchStart, "click", function () {
      var pr = ensurePitchRunner();
      if (!pr) return;
      var st = (typeof pr.getState === "function") ? pr.getState() : null;
      if (st && (st.running || st.phase === "running" || st.phase === "countdown" || st.phase === "finished")) {
        trackTelemetry("nd/ch/retry");
      }
      if (st && (st.running || st.phase === "running" || st.phase === "countdown")) {
        stopClipRecording(false);
        if (typeof pr.retry === "function") {
          startClipRecordingIfArmed();
          pr.retry();
        } else {
          startPitchRun();
        }
      } else {
        startPitchRun();
      }
    });

    listen(dom.pitchInputToggle, "click", function () {
      var pr = ensurePitchRunner();
      if (!pr || typeof pr.toggleInputMode !== "function") return;
      pr.toggleInputMode();
      syncPitchControlsUi();
    });

    listen(dom.pitchVariantToggle, "click", function () {
      var pr = ensurePitchRunner();
      var curSt = (pr && typeof pr.getState === "function") ? pr.getState() : null;
      var curVariant = (curSt && (curSt.variant === "survival" || curSt.variant === "rush"))
        ? curSt.variant
        : state.pitchVariant;
      var nextVariant = (curVariant === "survival") ? "rush" : "survival";
      state.pitchVariant = nextVariant;
      if (pr && typeof pr.setVariant === "function") {
        try { pr.setVariant(nextVariant); } catch (_) {}
      }
      syncPitchControlsUi();
    });

    listen(dom.pitchCamToggle, "click", function () {
      if (state.pitchCamBusy) return;
      var pr = ensurePitchRunner();
      var curSt = (pr && typeof pr.getState === "function") ? pr.getState() : null;
      var curOn = (pr && typeof pr.isCameraEnabled === "function")
        ? Boolean(pr.isCameraEnabled())
        : ((curSt && typeof curSt.camEnabled === "boolean")
          ? curSt.camEnabled
          : ((curSt && typeof curSt.cameraEnabled === "boolean")
            ? curSt.cameraEnabled
            : state.pitchCamEnabled));
      var wantOn = !curOn;

      if (!pr || typeof pr.setCameraEnabled !== "function") {
        state.pitchCamEnabled = false;
        syncPitchControlsUi();
        if (wantOn) renderWebViewOrMicBanner({ type: "cam_denied" });
        return;
      }

      state.pitchCamBusy = true;
      Promise.resolve().then(function () {
        return pr.setCameraEnabled(wantOn);
      }).then(function (result) {
        var afterSt = (typeof pr.getState === "function") ? pr.getState() : null;
        var afterCam = (afterSt && typeof afterSt.camEnabled === "boolean")
          ? afterSt.camEnabled
          : (afterSt && typeof afterSt.cameraEnabled === "boolean" ? afterSt.cameraEnabled : null);
        if (wantOn) {
          var failed = (result === false) ||
            (result && typeof result === "object" && result.ok === false) ||
            (result === undefined && afterCam === false);
          if (failed) {
            state.pitchCamEnabled = false;
            if (!dom.webviewHint || dom.webviewHint.hidden) {
              renderWebViewOrMicBanner({ type: "cam_denied" });
            }
          } else {
            state.pitchCamEnabled = true;
            renderWebViewOrMicBanner(null);
          }
        } else {
          state.pitchCamEnabled = false;
        }
      }).catch(function () {
        state.pitchCamEnabled = false;
        if (wantOn && (!dom.webviewHint || dom.webviewHint.hidden)) {
          renderWebViewOrMicBanner({ type: "cam_denied" });
        }
      }).then(function () {
        state.pitchCamBusy = false;
        var cur = (typeof pr.getState === "function") ? pr.getState() : null;
        syncPitchControlsUi(cur
          ? Object.assign({}, cur, { camEnabled: state.pitchCamEnabled, cameraEnabled: state.pitchCamEnabled })
          : null);
      });
    });

    listen(dom.pitchRangeLow, "click", function () {
      var pr = ensurePitchRunner();
      if (pr && typeof pr.setTonicPreset === "function") pr.setTonicPreset("low");
      syncPitchControlsUi();
    });
    listen(dom.pitchRangeMid, "click", function () {
      var pr = ensurePitchRunner();
      if (pr && typeof pr.setTonicPreset === "function") pr.setTonicPreset("mid");
      syncPitchControlsUi();
    });
    listen(dom.pitchRangeHigh, "click", function () {
      var pr = ensurePitchRunner();
      if (pr && typeof pr.setTonicPreset === "function") pr.setTonicPreset("high");
      syncPitchControlsUi();
    });

    listen(dom.pitchHpToggle, "click", function () {
      var pr = ensurePitchRunner();
      if (pr && typeof pr.toggleHeadphoneMode === "function") pr.toggleHeadphoneMode();
      syncPitchControlsUi();
    });

    listen(dom.pitchRecBtn, "click", function () {
      if (!state.recSupported) return;
      if (state.recorder && state.recorder.state === "recording") {
        stopClipRecording(true);
        state.recArmed = false;
      } else {
        state.recArmed = !state.recArmed;
      }
      updateRecButtonUi();
    });

    listen(dom.resFmtStory, "click", function () {
      state.cardFormat = "story";
      renderResultCardAndPreview();
    });
    listen(dom.resFmtSquare, "click", function () {
      state.cardFormat = "square";
      renderResultCardAndPreview();
    });
    listen(dom.resCopy, "click", handleCopyShare);
    listen(dom.resShare, "click", handleNativeShare);
    listen(dom.resDownload, "click", handleDownloadPng);
    listen(dom.resDlVideo, "click", handleDownloadVideo);
    listen(dom.resRetry, "click", handleRetryFromModal);
    listen(dom.resClose, "click", closeResultModal);

    /* Close modal on backdrop click */
    listen(dom.resModal, "click", function (ev) {
      if (ev.target === dom.resModal) closeResultModal();
    });

    /* Handle viewport resize cleanly for both modes */
    var onWindowResize = function () {
      if (!state.active) return;
      if (state.mode === "blind" && blindBeat) blindBeat.refreshVisuals();
      if (state.mode === "pitch" && pitchRunner && typeof pitchRunner.resize === "function") pitchRunner.resize();
    };
    if (typeof window !== "undefined") {
      listen(window, "resize", onWindowResize);
      listen(window, "keydown", function (ev) {
        if (!state.active && !state.modalOpen) return;
        handleKeyDown(ev);
      });
    }

    /* Initial hidden state for unsupported MediaRecorder & v37 button labels */
    updateRecButtonUi();
    syncPitchControlsUi();
    syncModeToggleUi();

    function destroy() {
      deactivateAll();
      if (state.copyResetTimerId) clearTimeout(state.copyResetTimerId);
      for (var i = 0; i < boundListeners.length; i += 1) {
        var b = boundListeners[i];
        try { b.el.removeEventListener(b.type, b.fn); } catch (_) {}
      }
      boundListeners = [];
      if (blindBeat && typeof blindBeat.destroy === "function") blindBeat.destroy();
      if (pitchRunner && typeof pitchRunner.destroy === "function") pitchRunner.destroy();
    }

    return {
      onEnter: onEnter,
      deactivateAll: deactivateAll,
      onVisibilityHidden: onVisibilityHidden,
      isActive: function () { return state.active || state.modalOpen; },
      isAudioActive: isAudioActive,
      setMode: setMode,
      getMode: function () { return state.mode; },
      selectStage: selectStage,
      enterFromChallengeParams: enterFromChallengeParams,
      openFromUrl: enterFromChallengeParams,
      openResultModal: openResultModal,
      closeResultModal: closeResultModal,
      refreshTheme: refreshTheme,
      refreshLanguage: refreshLanguage,
      handleKeyDown: handleKeyDown,
      hasCompletedDailyToday: hasCompletedDailyToday,
      getBlindBeat: function () { return blindBeat; },
      getPitchRunner: function () { return pitchRunner; },
      destroy: destroy
    };
  }

  var api = {
    VERSION: "37.0",
    WEBVIEW_UA_RE: WEBVIEW_UA_RE,
    CARD_THEMES: CARD_THEMES,
    PITCH_FEATURED_ORDER: PITCH_FEATURED_ORDER,
    SONG_META: SONG_META,
    create: create,
    orderPitchStages: orderPitchStages,
    formatRushTimeSec: formatRushTimeSec,
    resolvePitchSongName: resolvePitchSongName,
    resolveResultPercentile: resolveResultPercentile,
    safeBlindStageId: safeBlindStageId,
    detectIsIOS: detectIsIOS,
    detectInAppWebView: detectInAppWebView,
    detectCanRecordClip: detectCanRecordClip,
    buildShareChallengeUrl: buildShareChallengeUrl,
    buildWordleShareText: buildWordleShareText,
    renderBattleCard: renderBattleCard,
    formatDateKey: formatDateKey,
    mulberry32: mulberry32,
    fnv1a32: fnv1a32
  };

  global.PocketChallengeHub = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
