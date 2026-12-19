/* ============================================================================
 * PocketDrumSamples — Kit Constants, Procedural Beds & 25 CC0 Hybrid Samples
 * ============================================================================
 * Studio-grade acoustic drum palette (v30.0):
 *   - 25 phase-aligned mono 32 kHz 16-bit PCM WAV one-shots (~522 KB total)
 *     from Versilian Community Sample Library (VCSL, CC0 1.0 Universal;
 *     see ./samples/LICENSES.md):
 *       * Multi-velocity round-robin acoustic snare + rimshot
 *       * Closed hi-hat (2 vel × 2 RR), Open hi-hat (with real choke group!)
 *       * Soft & hard jazz ride stick, Crash cymbal, Modern cross-stick
 *       * High rack tom & low floor tom (2 RR each)
 *       * Acoustic kick beater transient, Cajon bass & slap, Large shaker (2 RR)
 *   - Raw ArrayBuffers are cached in memory once fetched so OfflineAudioContext
 *     WAV exports (`renderOfflineLoop`) sound 100% identical to live playback!
 *   - Procedural synthesis always plays at frame 0 (zero wait); once the bank
 *     decodes, `playOverlay()` returns `true` so `drum-engine.js` smoothly
 *     crossfades redundant synthetic top-end for crisp, zero-flam realism.
 *   - `808` and `zen` intentionally remain 100% pure synthesis.
 * ============================================================================ */
(function (global) {
  "use strict";

  var GENTLE_GROOVES = {
    "quiet-ballad": true,
    "bossa-breeze": true,
    "waltz-34": true,
    "slow-68": true,
    "zen-minimal-pulse": true,
    "jazz-ride-swing": true,
    "take-five-54": true
  };

  var PUSH_HAT_GROOVES = {
    "indie-drive": true,
    "fast-jrock-punk": true,
    "city-pop-funk": true,
    "classic-rock": true,
    "latin-samba-groove": true,
    "kpop-house-2step": true,
    "power-68": true,
    "pop-waltz-34": true,
    "prog-pulse-78": true
  };

  var LAZY_POCKET_GROOVES = {
    "lofi-boombap": true,
    "warm-rnb-pocket": true,
    "reggae-onedrop": true,
    "modern-trap-808": true,
    "reggaeton-dembow": true
  };

  /* Loudness-matched studio console colors (kitGain keeps all 7 kits within ±2 dB RMS!) */
  var KIT_MASTER = {
    cajon: { roomLPF: 4600, roomGain: 0.40, warmDb: 1.6, airType: "highshelf", airHz: 9500, airDb: -2.2, drive: 1.06, kitGain: 1.36 },
    brush: { roomLPF: 5200, roomGain: 0.48, warmDb: 1.5, airType: "highshelf", airHz: 9600, airDb: -1.8, drive: 0.96, kitGain: 1.44 },
    folk:  { roomLPF: 5200, roomGain: 0.42, warmDb: 1.7, airType: "highshelf", airHz: 9600, airDb: -2.0, drive: 1.14, kitGain: 1.06 },
    tape:  { roomLPF: 3200, roomGain: 0.30, warmDb: 2.8, airType: "lowpass",   airHz: 6800, airDb:  0.0, drive: 1.50, kitGain: 1.24 },
    "808": { roomLPF: 5200, roomGain: 0.33, warmDb: 2.8, airType: "highshelf", airHz: 9500, airDb:  1.4, drive: 1.26, kitGain: 0.96 },
    arena: { roomLPF: 6800, roomGain: 0.54, warmDb: 2.2, airType: "highshelf", airHz: 8500, airDb:  1.0, drive: 1.28, kitGain: 0.88 },
    zen:   { roomLPF: 4400, roomGain: 0.54, warmDb: 2.0, airType: "highshelf", airHz: 9000, airDb: -1.6, drive: 0.96, kitGain: 1.30 }
  };

  var ROOM_SENDS = {
    kick:  { cajon: 0.10, brush: 0.14, folk: 0.09, tape: 0.06, "808": 0.04, arena: 0.14, zen: 0.22 },
    snare: { cajon: 0.24, brush: 0.32, folk: 0.28, tape: 0.18, "808": 0.16, arena: 0.42, zen: 0.32 },
    hat:   { cajon: 0.14, brush: 0.26, folk: 0.16, tape: 0.10, "808": 0.10, arena: 0.22, zen: 0.34 },
    rim:   { cajon: 0.22, brush: 0.28, folk: 0.24, tape: 0.15, "808": 0.14, arena: 0.30, zen: 0.36 },
    tom:   { cajon: 0.26, brush: 0.32, folk: 0.30, tape: 0.20, "808": 0.16, arena: 0.40, zen: 0.30 },
    crash: { cajon: 0.36, brush: 0.45, folk: 0.40, tape: 0.28, "808": 0.24, arena: 0.52, zen: 0.52 }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createPinkBuffer(ctx, durationSec) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, pk = 0.001;
    for (var i = 0; i < len; i += 1) {
      var w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      var v = b0 + b1 + b2 + w * 0.18;
      d[i] = v;
      var av = v < 0 ? -v : v;
      if (av > pk) pk = av;
    }
    var sc = 0.85 / pk;
    for (var j = 0; j < len; j += 1) d[j] *= sc;
    return buf;
  }

  function createWhiteBuffer(ctx, durationSec) {
    var len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * 0.9;
    return buf;
  }

  function createBronzeHatBuffer(ctx, durationSec) {
    var sr = ctx.sampleRate;
    var len = Math.max(1, Math.floor(sr * durationSec));
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var freqs = [3120, 3890, 4610, 5430, 6280, 7190, 8140, 9320, 10680];
    var phases = [], weights = [];
    var rng = mulberry32(20261202);
    for (var k = 0; k < freqs.length; k += 1) {
      phases.push(rng() * Math.PI * 2);
      weights.push(1.0 / (1.0 + 0.14 * k));
    }
    var twoPi = Math.PI * 2, pk = 0.001;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      var shimmer = 1.0 + 0.12 * Math.sin(twoPi * 23 * t);
      var met = 0;
      for (var p = 0; p < freqs.length; p += 1) met += Math.sin(twoPi * freqs[p] * t + phases[p]) * weights[p];
      var v = (met / 4.2) * shimmer * 0.64 + (rng() * 2 - 1) * 0.36;
      d[i] = v;
      var av = v < 0 ? -v : v;
      if (av > pk) pk = av;
    }
    var sc = 0.9 / pk;
    for (var j = 0; j < len; j += 1) d[j] *= sc;
    return buf;
  }

  function createBronzeCrashBuffer(ctx, durationSec) {
    var sr = ctx.sampleRate;
    var len = Math.max(1, Math.floor(sr * durationSec));
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var freqs = [580, 840, 1190, 1680, 2240, 2910, 3680, 4420, 5310, 6190, 7350, 8620, 9940, 11400];
    var nP = freqs.length, phases = [], taus = [], weights = [];
    var rng = mulberry32(991731);
    for (var k = 0; k < nP; k += 1) {
      phases.push(rng() * Math.PI * 2);
      var frac = k / (nP - 1);
      taus.push(1.65 - frac * 1.27);
      weights.push(1.0 / (1.0 + 0.12 * k));
    }
    var twoPi = Math.PI * 2, pk = 0.001;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      var met = 0;
      for (var p = 0; p < nP; p += 1) met += Math.sin(twoPi * freqs[p] * t + phases[p]) * weights[p] * Math.exp(-t / taus[p]);
      var v = (met / 4.8) * 0.78 + (rng() * 2 - 1) * Math.exp(-t / 0.75) * 0.22;
      d[i] = v;
      var av = v < 0 ? -v : v;
      if (av > pk) pk = av;
    }
    var sc = 0.9 / pk;
    for (var j = 0; j < len; j += 1) d[j] *= sc;
    return buf;
  }

  function createStudioRoomIR(ctx) {
    var sr = ctx.sampleRate;
    var dur = 0.28;
    var len = Math.max(1, Math.floor(sr * dur));
    var buf = ctx.createBuffer(2, len, sr);
    var chL = buf.getChannelData(0);
    var chR = buf.getChannelData(1);
    var tapsL = [[4.2, 0.42], [9.7, -0.31], [15.1, 0.25], [22.8, -0.18]];
    var tapsR = [[5.6, 0.40], [11.3, -0.29], [17.9, 0.23], [25.4, -0.17]];
    function placeWoodTap(arr, ms, amp) {
      var idx = Math.floor((ms / 1000) * sr);
      if (idx > 0 && idx + 1 < len) {
        arr[idx - 1] += amp * 0.25;
        arr[idx]     += amp * 0.50;
        arr[idx + 1] += amp * 0.25;
      }
    }
    for (var tL = 0; tL < tapsL.length; tL += 1) placeWoodTap(chL, tapsL[tL][0], tapsL[tL][1]);
    for (var tR = 0; tR < tapsR.length; tR += 1) placeWoodTap(chR, tapsR[tR][0], tapsR[tR][1]);
    var rngL = mulberry32(41101), rngR = mulberry32(82207);
    var lpL = 0, lpR = 0, sumSq = 0;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      if (t >= 0.014) {
        var env = t < 0.026 ? (t - 0.014) / 0.012 : Math.exp(-(t - 0.026) / 0.088);
        var alpha = 0.52 - 0.36 * (t / dur);
        lpL += alpha * ((rngL() * 2 - 1) * env * 0.42 - lpL);
        lpR += alpha * ((rngR() * 2 - 1) * env * 0.42 - lpR);
        chL[i] += lpL;
        chR[i] += lpR;
      }
      sumSq += chL[i] * chL[i] + chR[i] * chR[i];
    }
    var l2Norm = Math.sqrt(sumSq / 2);
    var gain = l2Norm > 1e-5 ? 1.15 / l2Norm : 1.0;
    for (var j = 0; j < len; j += 1) {
      chL[j] = clamp(chL[j] * gain, -0.95, 0.95);
      chR[j] = clamp(chR[j] * gain, -0.95, 0.95);
    }
    return buf;
  }

  function createLimiterCurve() {
    var N = 2048, curve = new Float32Array(N), knee = 0.62, ceil = 0.90, room = ceil - knee;
    for (var i = 0; i < N; i += 1) {
      var x = (i * 2) / (N - 1) - 1;
      var ax = x < 0 ? -x : x;
      curve[i] = ax <= knee ? x : (x < 0 ? -1 : 1) * (knee + room * Math.tanh((ax - knee) / room));
    }
    return curve;
  }

  function createTapeCurve() {
    var N = 2048, curve = new Float32Array(N), k = 1.55, asym = 0.08, bias = Math.tanh(k * asym), maxAbs = 0.001;
    for (var i = 0; i < N; i += 1) {
      var x = (i * 2) / (N - 1) - 1;
      var y = Math.tanh(k * (x + asym)) - bias;
      curve[i] = y;
      var ay = y < 0 ? -y : y;
      if (ay > maxAbs) maxAbs = ay;
    }
    for (var j = 0; j < N; j += 1) curve[j] /= maxAbs;
    return curve;
  }

  /* ---- 25 Phase-Aligned Versilian VCSL CC0 1.0 Studio Transients (~522 KB) ---- */
  var SAMPLE_MANIFEST = {
    snare_soft:    ["snare_soft_1.wav", "snare_soft_2.wav"],
    snare_med:     ["snare_med_1.wav", "snare_med_2.wav"],
    snare_hard:    ["snare_hard_1.wav", "snare_hard_2.wav"],
    snare_rimshot: ["snare_rimshot_1.wav"],
    hat_soft:      ["hat_c_soft_1.wav", "hat_c_soft_2.wav"],
    hat_hard:      ["hat_c_hard_1.wav", "hat_c_hard_2.wav"],
    hat_open:      ["hat_open_1.wav"],
    ride_soft:     ["ride_soft_1.wav"],
    ride:          ["ride_stick_1.wav"],
    crash:         ["crash_1.wav"],
    cajon_slap:    ["cajon_slap_1.wav"],
    cajon_bass:    ["cajon_bass_1.wav"],
    shaker:        ["shaker_1.wav", "shaker_2.wav"],
    rim:           ["rim_1.wav"],
    tom_hi:        ["tom_hi_1.wav", "tom_hi_2.wav"],
    tom_lo:        ["tom_lo_1.wav", "tom_lo_2.wav"],
    kick_ac:       ["kick_ac_1.wav"]
  };

  /* Shared raw WAV ArrayBuffer cache so OfflineAudioContext WAV exports need zero extra fetches */
  var rawWavCache = {};

  /* Acoustic hybrid blend weights & tonal shaping per kit (808 & zen stay 100% pure synth) */
  var HYBRID_MAP = {
    folk: {
      kick:  { bank: "kick_ac", gain: 0.34, hpf: 55, lpf: 3600 },
      snare: { gain: 0.66, hpf: 140 },
      hat:   { gain: 0.56, hpf: 1200 },
      tom:   { gain: 0.68, hpf: 65 },
      crash: { gain: 0.64, hpf: 320 },
      rim:   { gain: 0.62, hpf: 240 }
    },
    arena: {
      kick:  { bank: "kick_ac", gain: 0.38, hpf: 55, rate: 0.94 },
      snare: { gain: 0.72, hpf: 130, rate: 0.95, rimshotThresh: 0.84 },
      hat:   { gain: 0.54, hpf: 1500 },
      tom:   { gain: 0.72, hpf: 55, rate: 0.92 },
      crash: { gain: 0.70, hpf: 260, rate: 0.95 },
      rim:   { gain: 0.56, hpf: 220 }
    },
    tape: {
      kick:  { bank: "kick_ac", gain: 0.28, lpf: 1500, rate: 0.86 },
      snare: { gain: 0.48, hpf: 170, lpf: 4300, rate: 0.86, maxTier: "med" },
      hat:   { gain: 0.44, hpf: 1350, lpf: 5200, rate: 0.92 },
      tom:   { gain: 0.54, lpf: 2800, rate: 0.86 },
      crash: { gain: 0.42, lpf: 4800, rate: 0.90 },
      rim:   { gain: 0.44, lpf: 4200, rate: 0.90 }
    },
    brush: {
      snare: { bank: "snare_soft", gain: 0.28, hpf: 320, lpf: 5000 },
      hat:   { mode: "ride", gain: 0.62, hpf: 620, lpf: 8600 },
      tom:   { gain: 0.48, lpf: 3600 },
      crash: { gain: 0.45, hpf: 420, lpf: 7800 },
      rim:   { gain: 0.44, hpf: 320 }
    },
    cajon: {
      kick:  { bank: "cajon_bass", gain: 0.50, hpf: 165, lpf: 1100 },
      snare: { bank: "cajon_slap", gain: 0.58, hpf: 150 },
      hat:   { bank: "shaker", gain: 0.52, hpf: 1200 },
      crash: { gain: 0.30, hpf: 600, lpf: 7200 },
      rim:   { bank: "cajon_slap", gain: 0.36, hpf: 620, rate: 1.18 }
    }
  };

  function fetchRawWav(filename) {
    if (rawWavCache[filename]) return Promise.resolve(rawWavCache[filename]);
    if (typeof fetch !== "function") return Promise.resolve(null);
    return fetch("./samples/" + filename).then(function (res) {
      if (!res || !res.ok) return null;
      return res.arrayBuffer();
    }).then(function (ab) {
      if (ab) rawWavCache[filename] = ab;
      return ab;
    }).catch(function () { return null; });
  }

  function createHybridBank() {
    var buffers = {};
    var rrIndex = {};
    var loadedCount = 0;
    var startedCtx = null;
    var activeOpenGain = null;
    var activeOpenSrc = null;

    function decodeOne(ctx, bankKey, filename) {
      return fetchRawWav(filename).then(function (ab) {
        if (!ab) return null;
        return ctx.decodeAudioData(ab.slice(0));
      }).then(function (decoded) {
        if (!decoded || startedCtx !== ctx) return;
        if (!buffers[bankKey]) buffers[bankKey] = [];
        buffers[bankKey].push(decoded);
        loadedCount += 1;
      }).catch(function () {});
    }

    function preloadInto(ctx) {
      if (!ctx) return Promise.resolve(0);
      if (typeof window !== "undefined" && window.location && window.location.protocol === "file:") return Promise.resolve(0);
      if (startedCtx && startedCtx !== ctx) {
        buffers = {};
        rrIndex = {};
        loadedCount = 0;
        activeOpenGain = null;
        activeOpenSrc = null;
      }
      startedCtx = ctx;
      var keys = Object.keys(SAMPLE_MANIFEST);
      var chain = Promise.resolve();
      for (var i = 0; i < keys.length; i += 1) {
        (function (k) {
          chain = chain.then(function () {
            var files = SAMPLE_MANIFEST[k];
            return Promise.all(files.map(function (fn) { return decodeOne(ctx, k, fn); }));
          });
        })(keys[i]);
      }
      return chain.then(function () { return loadedCount; });
    }

    function preload(ctx) {
      if (!ctx || startedCtx === ctx || typeof ctx.startRendering === "function") return;
      if (typeof window !== "undefined" && window.location && window.location.protocol === "file:") return;
      if (startedCtx && startedCtx !== ctx) {
        buffers = {};
        rrIndex = {};
        loadedCount = 0;
        activeOpenGain = null;
        activeOpenSrc = null;
      }
      startedCtx = ctx;
      var run = function () { preloadInto(ctx); };
      if (typeof window !== "undefined" && window.setTimeout) window.setTimeout(run, 180);
      else run();
    }

    function pick(bankKey) {
      var list = buffers[bankKey];
      if (!list || !list.length) return null;
      var i = (rrIndex[bankKey] || 0) % list.length;
      rrIndex[bankKey] = i + 1;
      return list[i];
    }

    function chokeOpenHat(time) {
      if (activeOpenGain) {
        try {
          activeOpenGain.gain.cancelScheduledValues(time);
          activeOpenGain.gain.setTargetAtTime(0.0004, time, 0.006);
        } catch (_) {}
        activeOpenGain = null;
      }
      if (activeOpenSrc) {
        try { activeOpenSrc.stop(time + 0.045); } catch (_) {}
        activeOpenSrc = null;
      }
    }

    /* Returns true when a real CC0 sample played (lets engine gently crossfade synth top-end) */
    function playOverlay(ctx, dest, time, kit, voice, vel, opts) {
      if (!loadedCount || !ctx || !dest || vel <= 0.02) return false;
      var km = HYBRID_MAP[kit];
      if (!km || !km[voice]) return false;
      var cfg = km[voice];
      var isOpen = Boolean(opts && opts.open);
      var bankKey = cfg.bank;
      var extraRate = 1.0;

      if (!bankKey) {
        if (voice === "snare") {
          var rimTh = cfg.rimshotThresh || 0.93;
          if (cfg.maxTier === "med") bankKey = vel < 0.48 ? "snare_soft" : "snare_med";
          else if (vel >= rimTh) bankKey = "snare_rimshot";
          else if (vel >= 0.78) bankKey = "snare_hard";
          else if (vel >= 0.44) bankKey = "snare_med";
          else bankKey = "snare_soft";
        } else if (voice === "hat") {
          if (cfg.mode === "ride") bankKey = vel < 0.62 ? "ride_soft" : "ride";
          else bankKey = isOpen ? "hat_open" : (vel < 0.52 ? "hat_soft" : "hat_hard");
        } else if (voice === "tom") {
          var tIdx = (opts && typeof opts.tomIdx === "number") ? opts.tomIdx : 1;
          if (tIdx === 0) { bankKey = "tom_hi"; extraRate = 1.08; }
          else if (tIdx === 1) { bankKey = "tom_hi"; extraRate = 0.88; }
          else { bankKey = "tom_lo"; extraRate = 0.96; }
        } else {
          bankKey = voice;
        }
      }

      var buf = pick(bankKey);
      if (!buf) return false;
      var startAt = Math.max(ctx.currentTime + 0.001, time);

      if (voice === "hat" && !isOpen && cfg.mode !== "ride") {
        chokeOpenHat(startAt);
      }

      var src = ctx.createBufferSource();
      src.buffer = buf;
      var baseRate = (cfg.rate || 1.0) * extraRate;
      src.playbackRate.value = baseRate * (0.986 + Math.random() * 0.028);
      var hp = null;
      var lp = null;
      var node = src;
      if (cfg.hpf) {
        hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = cfg.hpf;
        hp.Q.value = 0.7;
        node.connect(hp);
        node = hp;
      }
      if (cfg.lpf) {
        lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = cfg.lpf;
        lp.Q.value = 0.7;
        node.connect(lp);
        node = lp;
      }
      var g = ctx.createGain();
      g.gain.setValueAtTime(clamp(vel * cfg.gain, 0.01, 0.78), startAt);
      node.connect(g);
      g.connect(dest);
      src.onended = function () {
        if (activeOpenSrc === src) { activeOpenSrc = null; activeOpenGain = null; }
        try { src.disconnect(); } catch (_) {}
        if (hp) { try { hp.disconnect(); } catch (_) {} }
        if (lp) { try { lp.disconnect(); } catch (_) {} }
        try { g.disconnect(); } catch (_) {}
      };
      src.start(startAt);

      if (voice === "hat" && isOpen) {
        activeOpenGain = g;
        activeOpenSrc = src;
      }
      return true;
    }

    return {
      preload: preload,
      preloadInto: preloadInto,
      playOverlay: playOverlay,
      chokeOpenHat: chokeOpenHat,
      getLoadedCount: function () { return loadedCount; }
    };
  }

  global.PocketDrumSamples = {
    GENTLE_GROOVES: GENTLE_GROOVES,
    PUSH_HAT_GROOVES: PUSH_HAT_GROOVES,
    LAZY_POCKET_GROOVES: LAZY_POCKET_GROOVES,
    KIT_MASTER: KIT_MASTER,
    ROOM_SENDS: ROOM_SENDS,
    clamp: clamp,
    createPinkBuffer: createPinkBuffer,
    createWhiteBuffer: createWhiteBuffer,
    createBronzeHatBuffer: createBronzeHatBuffer,
    createBronzeCrashBuffer: createBronzeCrashBuffer,
    createStudioRoomIR: createStudioRoomIR,
    createLimiterCurve: createLimiterCurve,
    createTapeCurve: createTapeCurve,
    createHybridBank: createHybridBank
  };
})(typeof window !== "undefined" ? window : globalThis);
