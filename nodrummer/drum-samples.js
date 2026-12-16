/* ============================================================================
 * PocketDrumSamples — Kit Constants, Procedural Beds & CC0 Hybrid Transients
 * ============================================================================
 * Extracted from drum-engine.js (v29.0) + lazy-loaded hybrid micro-transients:
 *   - 18 trimmed studio-recorded mono 32 kHz 16-bit PCM WAV one-shots (~354 KB)
 *     from Versilian Community Sample Library (VCSL, CC0 1.0 Universal;
 *     see ./samples/LICENSES.md).
 *   - Procedural synthesis always plays immediately at frame 0 (zero wait).
 *   - Once the background bank decodes, subtle velocity-layered round-robin
 *     transients blend over acoustic kits (`folk`, `arena`, `cajon`, `brush`,
 *     `tape`) for authentic snare-wire crack, bronze hi-hat air, and wood slap.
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

  var KIT_MASTER = {
    cajon: { roomLPF: 4600, roomGain: 0.40, warmDb: 1.6, airType: "highshelf", airHz: 9500, airDb: -2.6, drive: 1.05 },
    brush: { roomLPF: 5400, roomGain: 0.48, warmDb: 1.4, airType: "highshelf", airHz: 9800, airDb: -2.2, drive: 0.95 },
    folk:  { roomLPF: 5000, roomGain: 0.42, warmDb: 1.7, airType: "highshelf", airHz: 9600, airDb: -2.4, drive: 1.15 },
    tape:  { roomLPF: 3200, roomGain: 0.30, warmDb: 2.8, airType: "lowpass",   airHz: 6800, airDb:  0.0, drive: 1.52 },
    "808": { roomLPF: 5200, roomGain: 0.24, warmDb: 2.8, airType: "highshelf", airHz: 9500, airDb:  1.4, drive: 1.28 },
    arena: { roomLPF: 6800, roomGain: 0.56, warmDb: 2.2, airType: "highshelf", airHz: 8500, airDb:  1.2, drive: 1.32 },
    zen:   { roomLPF: 4400, roomGain: 0.54, warmDb: 2.0, airType: "highshelf", airHz: 9000, airDb: -1.8, drive: 0.96 }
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
      var v = (met / 4.2) * shimmer * 0.72 + (rng() * 2 - 1) * 0.28;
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

  /* ---- Lazy-Loaded Versilian VCSL CC0 1.0 Hybrid Micro-Transient Bank ---- */
  var SAMPLE_MANIFEST = {
    snare_soft: ["snare_soft_1.wav", "snare_soft_2.wav"],
    snare_med:  ["snare_med_1.wav", "snare_med_2.wav"],
    snare_hard: ["snare_hard_1.wav", "snare_hard_2.wav"],
    hat_soft:   ["hat_c_soft_1.wav", "hat_c_soft_2.wav"],
    hat_hard:   ["hat_c_hard_1.wav", "hat_c_hard_2.wav"],
    hat_open:   ["hat_open_1.wav"],
    ride:       ["ride_stick_1.wav"],
    crash:      ["crash_1.wav"],
    cajon_slap: ["cajon_slap_1.wav"],
    cajon_bass: ["cajon_bass_1.wav"],
    shaker:     ["shaker_1.wav", "shaker_2.wav"],
    rim:        ["rim_1.wav"]
  };

  /* Hybrid blend weights & optional tone shaping per kit (0 = 100% pure synth) */
  var HYBRID_MAP = {
    folk:  { snare: { gain: 0.42, hpf: 190 }, hat: { gain: 0.36, hpf: 1800 }, crash: { gain: 0.46, hpf: 420 }, rim: { gain: 0.40, hpf: 300 } },
    arena: { snare: { gain: 0.48, hpf: 160, rate: 0.94 }, hat: { gain: 0.34, hpf: 2200 }, crash: { gain: 0.52, hpf: 340 }, rim: { gain: 0.36, hpf: 280 } },
    tape:  { snare: { gain: 0.30, hpf: 240, lpf: 5200, rate: 0.88 }, hat: { gain: 0.24, hpf: 1600, lpf: 6200 }, crash: { gain: 0.28, lpf: 5800 }, rim: { gain: 0.28, lpf: 4800 } },
    brush: { hat: { bank: "ride", gain: 0.26, hpf: 900, lpf: 8500 }, crash: { gain: 0.30, hpf: 500 }, rim: { gain: 0.26, hpf: 380 } },
    cajon: { kick: { bank: "cajon_bass", gain: 0.32, lpf: 900 }, snare: { bank: "cajon_slap", gain: 0.38, hpf: 180 }, hat: { bank: "shaker", gain: 0.34, hpf: 1400 }, rim: { bank: "cajon_slap", gain: 0.24, hpf: 650, rate: 1.18 } }
  };

  function createHybridBank() {
    var buffers = {};
    var rrIndex = {};
    var loadedCount = 0;
    var startedCtx = null;

    function loadOne(ctx, bankKey, filename) {
      if (typeof fetch !== "function") return Promise.resolve();
      return fetch("./samples/" + filename).then(function (res) {
        if (!res || !res.ok) return null;
        return res.arrayBuffer();
      }).then(function (ab) {
        if (!ab) return null;
        return ctx.decodeAudioData(ab);
      }).then(function (decoded) {
        if (!decoded) return;
        if (!buffers[bankKey]) buffers[bankKey] = [];
        buffers[bankKey].push(decoded);
        loadedCount += 1;
      }).catch(function () {});
    }

    function preload(ctx) {
      if (!ctx || startedCtx === ctx || typeof ctx.startRendering === "function") return;
      if (typeof window !== "undefined" && window.location && window.location.protocol === "file:") return;
      startedCtx = ctx;
      var keys = Object.keys(SAMPLE_MANIFEST);
      var idx = 0;
      function next() {
        if (idx >= keys.length) return;
        var k = keys[idx++];
        var files = SAMPLE_MANIFEST[k];
        Promise.all(files.map(function (fn) { return loadOne(ctx, k, fn); })).then(next);
      }
      if (typeof window !== "undefined" && window.setTimeout) window.setTimeout(next, 260);
      else next();
    }

    function pick(bankKey) {
      var list = buffers[bankKey];
      if (!list || !list.length) return null;
      var i = (rrIndex[bankKey] || 0) % list.length;
      rrIndex[bankKey] = i + 1;
      return list[i];
    }

    function playOverlay(ctx, dest, time, kit, voice, vel, opts) {
      if (!loadedCount || !ctx || !dest || vel <= 0.02) return;
      var km = HYBRID_MAP[kit];
      if (!km || !km[voice]) return;
      var cfg = km[voice];
      var bankKey = cfg.bank;
      if (!bankKey) {
        if (voice === "snare") bankKey = vel < 0.45 ? "snare_soft" : (vel < 0.78 ? "snare_med" : "snare_hard");
        else if (voice === "hat") bankKey = (opts && opts.open) ? "hat_open" : (vel < 0.52 ? "hat_soft" : "hat_hard");
        else bankKey = voice;
      }
      var buf = pick(bankKey);
      if (!buf) return;
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var baseRate = cfg.rate || 1.0;
      src.playbackRate.value = baseRate * (0.985 + Math.random() * 0.03);
      var node = src;
      if (cfg.hpf) {
        var hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = cfg.hpf;
        hp.Q.value = 0.7;
        node.connect(hp);
        node = hp;
      }
      if (cfg.lpf) {
        var lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = cfg.lpf;
        lp.Q.value = 0.7;
        node.connect(lp);
        node = lp;
      }
      var g = ctx.createGain();
      g.gain.value = clamp(vel * cfg.gain, 0.01, 0.65);
      node.connect(g);
      g.connect(dest);
      src.start(Math.max(ctx.currentTime + 0.001, time));
    }

    return {
      preload: preload,
      playOverlay: playOverlay,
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
