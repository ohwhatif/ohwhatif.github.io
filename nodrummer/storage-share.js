/* ============================================================================
 * PocketStorage — Last-Session Persistence & Share / Challenge URLs (v37.0)
 * ============================================================================
 * Single source of truth for:
 *   - APP_VERSION ("37.0") propagated to scripts, workers, and AudioWorklet
 *   - Debounced `pd_last_state_v1` auto-save & validated restore on reload
 *   - Strict numeric validation (`isNum`, never coercing `null`/`""` to `0`!)
 *   - Compact validated URL share encoder/decoder (?g=&bpm=&k=&t=&s=&sw=&e=)
 *     including custom 4-level step overrides (0, 1=ghost, 2=medium, 3=accent)
 *   - Dual-Mode Challenge Hub URL parser/builder (?mode=blind|pitch&daily=...)
 * ============================================================================ */
(function (global) {
  "use strict";

  var APP_VERSION = "37.0";
  var LAST_STATE_KEY = "pd_last_state_v1";
  var SHARE_BASE = "https://ohwhatif.com/nodrummer/";
  var VALID_KITS = {
    "modern-pop": true,
    club: true,
    indie: true,
    "808": true,
    folk: true,
    tape: true,
    arena: true,
    cajon: true,
    brush: true,
    zen: true
  };
  var VALID_METERS = { "4/4": true, "3/4": true, "6/8": true, "5/4": true, "7/8": true };
  var LANE_CODE = { kick: "k", snare: "s", hat: "h", rim: "r" };
  var CODE_LANE = { k: "kick", s: "snare", h: "hat", r: "rim" };
  var VEL_LEVELS = [0, 0.34, 0.70, 0.98];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /* Strict numeric check: rejects null, undefined, "", booleans, NaN, Infinity */
  function isNum(v) {
    return v !== null && v !== undefined && v !== "" && typeof v !== "boolean" && isFinite(Number(v));
  }

  function resolveShareBase() {
    var base = SHARE_BASE;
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
    return base;
  }

  function formatLocalDateKey(input) {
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

  function velToLevel(v) {
    var n = Number(v) || 0;
    if (n <= 0.02) return 0;
    if (n <= 0.50) return 1;
    if (n <= 0.84) return 2;
    return 3;
  }

  function levelToVel(lvl) {
    var i = parseInt(lvl, 10);
    if (!isFinite(i) || i < 0 || i > 3) return 0;
    return VEL_LEVELS[i];
  }

  /* Encode stepOverrides for a single groove into compact token: `vk0-3.cs4-1` */
  function encodeOverrides(grooveId, overrides) {
    if (!grooveId || !overrides || typeof overrides !== "object") return "";
    var prefix = grooveId + ":";
    var parts = [];
    for (var key in overrides) {
      if (!Object.prototype.hasOwnProperty.call(overrides, key)) continue;
      if (key.indexOf(prefix) !== 0) continue;
      var segs = key.slice(prefix.length).split(":");
      if (segs.length !== 3) continue;
      var sc = segs[0] === "chorus" ? "c" : (segs[0] === "verse" ? "v" : "");
      var lc = LANE_CODE[segs[1]] || "";
      var st = parseInt(segs[2], 10);
      if (!sc || !lc || !isFinite(st) || st < 0 || st >= 32) continue;
      parts.push(sc + lc + st + "-" + velToLevel(overrides[key]));
    }
    return parts.slice(0, 64).join(".");
  }

  function decodeOverrides(grooveId, token, maxSteps) {
    var out = {};
    if (!grooveId || !token || typeof token !== "string") return out;
    var limit = Math.max(8, Math.min(32, maxSteps || 20));
    var parts = token.split(".");
    for (var i = 0; i < parts.length && i < 64; i += 1) {
      var m = /^([vc])([kshr])(\d{1,2})-([0-3])$/.exec(parts[i]);
      if (!m) continue;
      var sec = m[1] === "c" ? "chorus" : "verse";
      var lane = CODE_LANE[m[2]];
      var st = parseInt(m[3], 10);
      var vel = levelToVel(m[4]);
      if (!lane || st < 0 || st >= limit) continue;
      out[grooveId + ":" + sec + ":" + lane + ":" + st] = vel;
    }
    return out;
  }

  function sanitizeOverrides(raw, grooves) {
    var out = {};
    if (!raw || typeof raw !== "object") return out;
    var validIds = {};
    for (var i = 0; i < grooves.length; i += 1) validIds[grooves[i].id] = grooves[i].steps || 16;
    var count = 0;
    for (var k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
      if (count >= 256) break;
      var p = k.split(":");
      if (p.length !== 4) continue;
      var maxSt = validIds[p[0]];
      var st = parseInt(p[3], 10);
      if (!maxSt || (p[1] !== "verse" && p[1] !== "chorus")) continue;
      if (!LANE_CODE[p[2]] || !isFinite(st) || st < 0 || st >= maxSt) continue;
      if (!isNum(raw[k])) continue;
      var vel = Number(raw[k]);
      out[k] = clamp(Number(vel.toFixed(2)), 0, 1);
      count += 1;
    }
    return out;
  }

  function sanitizeVoiceMix(raw) {
    var lanes = ["kick", "snare", "hat", "rim"];
    var out = { gains: {}, mutes: {} };
    if (!raw || typeof raw !== "object") return out;
    for (var i = 0; i < lanes.length; i += 1) {
      var l = lanes[i];
      if (raw.gains && isNum(raw.gains[l])) {
        out.gains[l] = clamp(Number(raw.gains[l]), 0, 1.5);
      }
      if (raw.mutes && typeof raw.mutes[l] === "boolean") {
        out.mutes[l] = raw.mutes[l];
      }
    }
    return out;
  }

  function saveLastState(state) {
    try {
      window.localStorage.setItem(LAST_STATE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function loadLastState(grooves) {
    try {
      var raw = window.localStorage.getItem(LAST_STATE_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return null;
      var hasGroove = Array.isArray(grooves) && grooves.some(function (g) { return g.id === d.grooveId; });
      return {
        grooveId: hasGroove ? d.grooveId : null,
        bpm: isNum(d.bpm) ? clamp(Math.round(Number(d.bpm)), 40, 220) : null,
        kit: VALID_KITS[d.kit] ? d.kit : null,
        volume: isNum(d.volume) ? clamp(Number(d.volume), 0.0, 1.0) : null,
        topper: typeof d.topper === "boolean" ? d.topper : null,
        autoFill: typeof d.autoFill === "boolean" ? d.autoFill : null,
        countIn: typeof d.countIn === "boolean" ? d.countIn : null,
        liveSync: typeof d.liveSync === "boolean" ? d.liveSync : null,
        autoDynamics: typeof d.autoDynamics === "boolean" ? d.autoDynamics : null,
        section: d.section === "chorus" ? "chorus" : (d.section === "verse" ? "verse" : null),
        lang: (d.lang === "en" || d.lang === "zh-Hant") ? d.lang : null,
        swing: isNum(d.swing) ? clamp(Number(d.swing), 0, 0.45) : null,
        room: isNum(d.room) ? clamp(Number(d.room), 0, 1.6) : null,
        voiceMix: sanitizeVoiceMix(d.voiceMix),
        stepOverrides: sanitizeOverrides(d.stepOverrides, grooves || [])
      };
    } catch (_) {
      return null;
    }
  }

  function buildShareUrl(snapshot) {
    var base = resolveShareBase();
    var q = new URLSearchParams();
    if (snapshot.grooveId) q.set("g", snapshot.grooveId);
    if (isNum(snapshot.bpm)) q.set("bpm", String(Math.round(clamp(Number(snapshot.bpm), 40, 220))));
    if (snapshot.kit && VALID_KITS[snapshot.kit]) q.set("k", snapshot.kit);
    if (snapshot.topper) q.set("t", "1");
    if (snapshot.section === "chorus") q.set("s", "c");
    if (isNum(snapshot.swing)) {
      q.set("sw", String(Math.round(clamp(Number(snapshot.swing), 0, 0.45) * 100)));
    }
    var ov = encodeOverrides(snapshot.grooveId, snapshot.stepOverrides);
    if (ov) q.set("e", ov);
    if (snapshot.lang === "en") q.set("lang", "en");
    return base + "?" + q.toString();
  }

  function parseShareUrl(searchStr, grooves) {
    try {
      var rawSearch = (typeof searchStr === "string")
        ? searchStr
        : ((typeof window !== "undefined" && window.location) ? (window.location.search || "") : "");
      var q = new URLSearchParams(rawSearch);
      var modeParam = (q.get("mode") || "").toLowerCase();
      if (modeParam === "blind" || modeParam === "pitch" || q.get("challenge") || q.get("daily")) {
        return null;
      }
      var gid = q.get("g");
      var bpmStr = q.get("bpm");
      var kit = q.get("k");
      if (!gid && !bpmStr && !kit && !q.get("e")) return null;
      var groove = null;
      var list = Array.isArray(grooves) ? grooves : [];
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === gid) { groove = list[i]; break; }
      }
      var bpm = isNum(bpmStr) ? clamp(Math.round(Number(bpmStr)), 40, 220) : null;
      var swStr = q.get("sw");
      var swing = isNum(swStr) ? clamp(Number(swStr) / 100, 0, 0.45) : null;
      return {
        grooveId: groove ? groove.id : null,
        bpm: bpm,
        kit: VALID_KITS[kit] ? kit : null,
        topper: q.get("t") === "1",
        section: q.get("s") === "c" ? "chorus" : "verse",
        swing: swing,
        stepOverrides: groove ? decodeOverrides(groove.id, q.get("e") || "", groove.steps) : {}
      };
    } catch (_) {
      return null;
    }
  }

  function sanitizeRival(raw) {
    if (typeof raw !== "string") return null;
    var cleaned = raw.replace(/[\u0000-\u001F\u007F<>"'`]/g, "").trim();
    return cleaned ? cleaned.slice(0, 32) : null;
  }

  function parseChallengeUrl(searchStr) {
    try {
      var rawSearch = (typeof searchStr === "string")
        ? searchStr
        : ((typeof window !== "undefined" && window.location) ? (window.location.search || "") : "");
      var q = new URLSearchParams(rawSearch);
      var modeRaw = (q.get("mode") || "").trim().toLowerCase();
      var chRaw = (q.get("challenge") || "").trim().toLowerCase();
      var dailyRaw = q.get("daily");
      var hasMode = (modeRaw === "blind" || modeRaw === "pitch");
      var hasChallenge = Boolean(chRaw && chRaw !== "0" && chRaw !== "false");
      var hasDaily = Boolean(dailyRaw !== null && dailyRaw.trim() !== "" && dailyRaw.trim() !== "0" && dailyRaw.trim().toLowerCase() !== "false");

      if (!hasMode && !hasChallenge && !hasDaily) return null;

      var mode = (modeRaw === "pitch" || chRaw === "pitch") ? "pitch" : "blind";

      var daily = null;
      if (hasDaily) {
        var dTrim = dailyRaw.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(dTrim)) {
          daily = dTrim;
        } else {
          daily = formatLocalDateKey();
        }
      }

      /* Allows v37 hyphenated stage IDs (doremi, song-twinkle, song-ode, song-birthday, bb-pop, lv1..lv6, etc.) */
      var stageRaw = (q.get("stage") || "").trim();
      var stage = /^[a-z0-9][a-z0-9_-]{0,31}$/i.test(stageRaw) ? stageRaw.toLowerCase() : null;

      var variantRaw = (q.get("variant") || "").trim().toLowerCase();
      var variant = (variantRaw === "rush" || variantRaw === "survival") ? variantRaw : null;

      var bpmRaw = q.get("bpm");
      var bpm = isNum(bpmRaw) ? clamp(Math.round(Number(bpmRaw)), 40, 220) : null;

      var meterRaw = (q.get("meter") || "").trim();
      var meter = VALID_METERS[meterRaw] ? meterRaw : null;

      var grooveRaw = (q.get("groove") || q.get("g") || "").trim();
      var groove = /^[a-z0-9_-]{1,40}$/i.test(grooveRaw) ? grooveRaw.toLowerCase() : null;

      var targetRaw = q.get("target");
      if (targetRaw === null || targetRaw === "") targetRaw = q.get("targetMs");
      if (targetRaw === null || targetRaw === "") targetRaw = q.get("targetCents");
      var target = isNum(targetRaw) ? clamp(Math.round(Number(targetRaw)), 0, 999) : null;

      var rival = sanitizeRival(q.get("rival") || "");

      var langRaw = (q.get("lang") || "").trim().toLowerCase();
      var lang = langRaw === "en" ? "en" : (langRaw.indexOf("zh") === 0 ? "zh-Hant" : null);

      return {
        mode: mode,
        daily: daily,
        stage: stage,
        variant: variant,
        bpm: bpm,
        meter: meter,
        groove: groove,
        target: target,
        rival: rival,
        lang: lang
      };
    } catch (_) {
      return null;
    }
  }

  function buildChallengeUrl(opts) {
    var p = opts || {};
    var base = resolveShareBase();
    var q = new URLSearchParams();
    var mode = p.mode === "pitch" ? "pitch" : "blind";
    q.set("mode", mode);

    if (p.daily) {
      q.set("daily", formatLocalDateKey(p.daily === true || p.daily === "1" ? undefined : p.daily));
    } else if (p.stage && /^[a-z0-9][a-z0-9_-]{0,31}$/i.test(String(p.stage).trim())) {
      q.set("stage", String(p.stage).trim().toLowerCase());
    }

    if (mode === "pitch") {
      if (p.variant === "rush" || p.variant === "survival") {
        q.set("variant", p.variant);
      }
    } else {
      if (isNum(p.bpm)) q.set("bpm", String(Math.round(clamp(Number(p.bpm), 40, 220))));
      if (p.meter && VALID_METERS[String(p.meter)]) q.set("meter", String(p.meter));
      if (p.groove && /^[a-z0-9_-]{1,40}$/i.test(String(p.groove))) {
        q.set("groove", String(p.groove).toLowerCase());
      }
    }

    if (isNum(p.target)) {
      q.set("target", String(Math.round(clamp(Number(p.target), 0, 999))));
    }
    var safeRival = sanitizeRival(p.rival);
    if (safeRival) {
      q.set("rival", safeRival);
    }
    if (p.lang === "en") {
      q.set("lang", "en");
    }
    return base + "?" + q.toString();
  }

  var api = {
    APP_VERSION: APP_VERSION,
    VALID_KITS: VALID_KITS,
    isNum: isNum,
    saveLastState: saveLastState,
    loadLastState: loadLastState,
    buildShareUrl: buildShareUrl,
    parseShareUrl: parseShareUrl,
    parseChallengeUrl: parseChallengeUrl,
    buildChallengeUrl: buildChallengeUrl,
    encodeOverrides: encodeOverrides,
    decodeOverrides: decodeOverrides,
    sanitizeOverrides: sanitizeOverrides,
    sanitizeVoiceMix: sanitizeVoiceMix
  };

  global.PocketStorage = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
