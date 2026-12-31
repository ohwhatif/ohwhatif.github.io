/* ============================================================================
 * PocketDrumSamples — Kit Constants, Procedural Beds & 25 CC0 Hybrid Samples
 * ============================================================================
 * Studio-grade modern & acoustic drum palette (v40.1, 44 grooves):
 *   - 10 loudness-matched kits (±1.5 dB RMS):
 *       * 3 new flagship modern kits: modern-pop, club, indie
 *       * 7 upgraded classic & specialty kits: 808, folk, tape, arena, cajon, brush, zen
 *   - 25 phase-aligned mono 32 kHz 16-bit PCM WAV one-shots (~522 KB total)
 *     from Versilian Community Sample Library (VCSL, CC0 1.0 Universal;
 *     see ./samples/LICENSES.md), shaped via per-kit decaySec envelope gates
 *     and parametric peaking EQ for zero-muddiness modern transients.
 *   - Dedicated band-limited electronic hi-hat buffer (createElectronicHatBuffer)
 *     with zero 23 Hz shimmer modulation for 808, club, and modern-pop.
 *   - Raw ArrayBuffers are cached in memory once fetched so OfflineAudioContext
 *     WAV exports (`renderOfflineLoop`) sound 100% identical to live playback!
 *   - `808` and `zen` intentionally remain 100% pure synthesis.
 * ============================================================================ */
(function (global) {
  "use strict";

  /* Micro-timing pocket & phrasing sets across all 44 grooves (v40.1) */
  var GENTLE_GROOVES = {
    "quiet-ballad": true,
    "bossa-breeze": true,
    "waltz-34": true,
    "slow-68": true,
    "zen-minimal-pulse": true,
    "jazz-ride-swing": true,
    "take-five-54": true,
    "classical-march": true,
    "chamber-barcarolle-68": true,
    "minimalist-pulse-54": true,
    "classical-nocturne-34": true,
    "midnight-rain-lofi": true
  };

  var PUSH_HAT_GROOVES = {
    "synth-nu-disco": true,
    "modern-pop-stomp": true,
    "ukg-2step": true,
    "jersey-club-bounce": true,
    "liquid-dnb": true,
    "jpop-synco-drive": true,
    "indie-drive": true,
    "fast-jrock-punk": true,
    "city-pop-funk": true,
    "classic-rock": true,
    "latin-samba-groove": true,
    "kpop-house-2step": true,
    "power-68": true,
    "pop-waltz-34": true,
    "prog-pulse-78": true,
    "bboy-breakbeat": true,
    "locking-funk": true
  };

  var LAZY_POCKET_GROOVES = {
    "afro-amapiano": true,
    "alt-rnb-trap": true,
    "taipei-indie-groove": true,
    "lofi-boombap": true,
    "midnight-rain-lofi": true,
    "warm-rnb-pocket": true,
    "reggae-onedrop": true,
    "modern-trap-808": true,
    "reggaeton-dembow": true,
    "popping-gfunk": true
  };

  /* Loudness-matched studio console colors (kitGain keeps all 10 kits within ±1.5 dB RMS!) */
  var KIT_MASTER = {
    /* ---- 3 Flagship Modern Kits ---- */
    "modern-pop": { roomLPF: 7800, roomGain: 0.30, roomPreDelay: 0.014, subDb: 2.2, presDb: 1.8, airType: "highshelf", airHz: 10500, airDb:  2.2, drive: 1.12, parallelMix: 0.22, kitGain: 0.94 },
    club:         { roomLPF: 6400, roomGain: 0.22, roomPreDelay: 0.008, subDb: 2.8, presDb: 1.4, airType: "highshelf", airHz: 10500, airDb:  2.0, drive: 1.18, parallelMix: 0.18, kitGain: 0.92 },
    indie:        { roomLPF: 4800, roomGain: 0.24, roomPreDelay: 0.006, subDb: 1.6, presDb: 0.9, airType: "highshelf", airHz:  9800, airDb:  0.6, drive: 1.32, parallelMix: 0.18, kitGain: 1.08 },
    /* ---- 7 Upgraded Classic & Specialty Kits ---- */
    "808":        { roomLPF: 5800, roomGain: 0.24, roomPreDelay: 0.006, subDb: 3.0, presDb: 1.6, airType: "highshelf", airHz: 10500, airDb:  2.4, drive: 1.22, parallelMix: 0.16, kitGain: 0.92 },
    folk:         { roomLPF: 6800, roomGain: 0.36, roomPreDelay: 0.010, subDb: 1.4, presDb: 1.0, airType: "highshelf", airHz: 10500, airDb:  1.2, drive: 1.12, parallelMix: 0.14, kitGain: 1.04 },
    tape:         { roomLPF: 3400, roomGain: 0.24, roomPreDelay: 0.004, subDb: 2.2, presDb: 0.2, airType: "lowpass",   airHz:  7400, airDb:  0.0, drive: 1.44, parallelMix: 0.14, kitGain: 1.20 },
    arena:        { roomLPF: 7600, roomGain: 0.50, roomPreDelay: 0.018, subDb: 2.4, presDb: 1.6, airType: "highshelf", airHz:  9500, airDb:  1.8, drive: 1.26, parallelMix: 0.24, kitGain: 0.86 },
    cajon:        { roomLPF: 5400, roomGain: 0.36, roomPreDelay: 0.008, subDb: 1.2, presDb: 0.8, airType: "highshelf", airHz: 10500, airDb:  0.6, drive: 1.04, parallelMix: 0.06, kitGain: 1.32 },
    brush:        { roomLPF: 5800, roomGain: 0.44, roomPreDelay: 0.008, subDb: 1.2, presDb: 0.4, airType: "highshelf", airHz: 10200, airDb:  0.0, drive: 0.96, parallelMix: 0.00, kitGain: 1.40 },
    zen:          { roomLPF: 5000, roomGain: 0.52, roomPreDelay: 0.012, subDb: 1.5, presDb: 0.0, airType: "highshelf", airHz:  9800, airDb: -0.6, drive: 0.96, parallelMix: 0.00, kitGain: 1.28 }
  };

  var ROOM_SENDS = {
    kick:  { "modern-pop": 0.05, club: 0.03, indie: 0.06, "808": 0.03, folk: 0.08, tape: 0.05, arena: 0.12, cajon: 0.09, brush: 0.13, zen: 0.20 },
    snare: { "modern-pop": 0.26, club: 0.18, indie: 0.16, "808": 0.18, folk: 0.26, tape: 0.14, arena: 0.40, cajon: 0.22, brush: 0.30, zen: 0.30 },
    hat:   { "modern-pop": 0.12, club: 0.08, indie: 0.09, "808": 0.08, folk: 0.14, tape: 0.08, arena: 0.20, cajon: 0.12, brush: 0.24, zen: 0.32 },
    rim:   { "modern-pop": 0.20, club: 0.16, indie: 0.14, "808": 0.15, folk: 0.22, tape: 0.12, arena: 0.28, cajon: 0.20, brush: 0.26, zen: 0.34 },
    tom:   { "modern-pop": 0.26, club: 0.16, indie: 0.18, "808": 0.14, folk: 0.28, tape: 0.16, arena: 0.38, cajon: 0.24, brush: 0.30, zen: 0.28 },
    crash: { "modern-pop": 0.34, club: 0.24, indie: 0.28, "808": 0.24, folk: 0.38, tape: 0.24, arena: 0.50, cajon: 0.34, brush: 0.42, zen: 0.50 }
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

  /* Band-limited TR-808 / Modern Club metallic hi-hat buffer (zero aliasing, zero 23 Hz shimmer!) */
  function createElectronicHatBuffer(ctx, durationSec) {
    var sr = ctx.sampleRate;
    var len = Math.max(1, Math.floor(sr * (durationSec || 0.55)));
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var baseFreqs = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];
    var nyqLimit = sr * 0.46;
    var freqs = [];
    var phases = [];
    var hasH3 = [];
    var phases3 = [];
    var rng = mulberry32(20263608);
    for (var k = 0; k < baseFreqs.length; k += 1) {
      var f1 = baseFreqs[k] * 12.5;
      if (f1 < nyqLimit) {
        freqs.push(f1);
        phases.push(rng() * Math.PI * 2);
        hasH3.push(f1 * 3 < nyqLimit);
        phases3.push(rng() * Math.PI * 2);
      }
    }
    var nF = Math.max(1, freqs.length);
    var twoPi = Math.PI * 2;
    var prevW = 0;
    var pk = 0.001;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      var met = 0;
      for (var p = 0; p < freqs.length; p += 1) {
        var ph = twoPi * freqs[p] * t;
        met += Math.sin(ph + phases[p]);
        if (hasH3[p]) {
          met += 0.33 * Math.sin(3 * ph + phases3[p]);
        }
      }
      var metNorm = met / (nF * 0.85);
      var w = rng() * 2 - 1;
      /* 1-pole high-pass white noise for airy electronic top fizz */
      var hpNoise = (w - prevW) * 0.5;
      prevW = w;
      var v = metNorm * 0.42 + hpNoise * 0.58;
      d[i] = v;
      var av = v < 0 ? -v : v;
      if (av > pk) pk = av;
    }
    var sc = 0.90 / pk;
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

  /* v36.0 expanded dynamic headroom limiter (knee=0.72, ceil=0.95) preserving punchy transients */
  function createLimiterCurve() {
    var N = 2048, curve = new Float32Array(N), knee = 0.72, ceil = 0.95, room = ceil - knee;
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

  /* 0ms Parallel NY-Glue soft-knee compression saturation curve: tanh(2.2x) */
  function createParallelGlueCurve() {
    var N = 2048, curve = new Float32Array(N), k = 2.2, norm = Math.tanh(k);
    for (var i = 0; i < N; i += 1) {
      var x = (i * 2) / (N - 1) - 1;
      curve[i] = Math.tanh(k * x) / norm;
    }
    return curve;
  }

  /* Warm per-voice sub-bass saturation curve (generates clean 2nd/3rd harmonics for phone speakers, 0 DC) */
  function createSubDriveCurve() {
    var N = 1024, curve = new Float32Array(N), k = 1.55, asym = 0.05, bias = Math.tanh(k * asym), maxAbs = 0.001;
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

  /* Acoustic & modern hybrid blend weights, decay gates & tonal EQ per kit (808 & zen stay 100% pure synth) */
  var HYBRID_MAP = {
    "modern-pop": {
      kick:  { bank: "kick_ac", gain: 0.30, hpf: 220, lpf: 4800, decaySec: 0.065, rate: 1.06 },
      snare: { gain: 0.54, hpf: 220, peakHz: 4800, peakDb: 3.5, peakQ: 1.1, decaySec: 0.155, rate: 1.05, rimshotThresh: 0.90 },
      hat:   { gain: 0.44, hpf: 2400, peakHz: 10500, peakDb: 2.5, peakQ: 0.9, decaySec: 0.060, rate: 1.04 },
      tom:   { gain: 0.60, hpf: 85, peakHz: 3200, peakDb: 2.2, decaySec: 0.220, rate: 1.02 },
      crash: { gain: 0.58, hpf: 480, peakHz: 9500, peakDb: 2.0 },
      rim:   { gain: 0.56, hpf: 360, peakHz: 2600, peakDb: 2.5, decaySec: 0.080, rate: 1.08 }
    },
    club: {
      rim:   { bank: "rim", gain: 0.28, hpf: 520, peakHz: 1850, peakDb: 3.0, decaySec: 0.055, rate: 1.18 },
      crash: { gain: 0.34, hpf: 1200, decaySec: 0.95, rate: 1.10 }
    },
    indie: {
      kick:  { bank: "kick_ac", gain: 0.34, hpf: 185, lpf: 3200, decaySec: 0.085, rate: 0.96 },
      snare: { gain: 0.62, hpf: 165, lpf: 7800, peakHz: 380, peakDb: -3.2, peakQ: 1.4, decaySec: 0.145, rate: 0.93, rimshotThresh: 0.92 },
      hat:   { gain: 0.56, hpf: 1800, lpf: 10500, decaySec: 0.058, rate: 0.98 },
      tom:   { gain: 0.66, hpf: 75, lpf: 4200, decaySec: 0.210, rate: 0.94 },
      crash: { gain: 0.52, hpf: 420, lpf: 8800, decaySec: 1.05, rate: 0.95 },
      rim:   { gain: 0.64, hpf: 260, lpf: 6200, decaySec: 0.075, rate: 0.96 }
    },
    folk: {
      kick:  { bank: "kick_ac", gain: 0.34, hpf: 190, lpf: 3800, decaySec: 0.095 },
      snare: { gain: 0.64, hpf: 155, peakHz: 3400, peakDb: 1.8, peakQ: 1.1, decaySec: 0.210 },
      hat:   { gain: 0.54, hpf: 1600, peakHz: 9500, peakDb: 1.8, peakQ: 1.0, decaySec: 0.085 },
      tom:   { gain: 0.68, hpf: 70, decaySec: 0.280 },
      crash: { gain: 0.64, hpf: 360, peakHz: 9500, peakDb: 1.5 },
      rim:   { gain: 0.62, hpf: 240, decaySec: 0.090 }
    },
    arena: {
      kick:  { bank: "kick_ac", gain: 0.38, hpf: 210, peakHz: 3500, peakDb: 3.2, peakQ: 1.2, decaySec: 0.095, rate: 0.96 },
      snare: { gain: 0.72, hpf: 145, peakHz: 3600, peakDb: 2.5, peakQ: 1.0, decaySec: 0.250, rate: 0.95, rimshotThresh: 0.84 },
      hat:   { gain: 0.54, hpf: 1700, peakHz: 9200, peakDb: 2.0, decaySec: 0.095 },
      tom:   { gain: 0.72, hpf: 60, rate: 0.92, decaySec: 0.340 },
      crash: { gain: 0.70, hpf: 280, rate: 0.95 },
      rim:   { gain: 0.56, hpf: 220, decaySec: 0.095 }
    },
    tape: {
      kick:  { bank: "kick_ac", gain: 0.28, hpf: 175, lpf: 1650, decaySec: 0.080, rate: 0.86 },
      snare: { gain: 0.50, hpf: 180, lpf: 4400, decaySec: 0.135, rate: 0.86, maxTier: "med" },
      hat:   { gain: 0.44, hpf: 1500, lpf: 5600, decaySec: 0.065, rate: 0.92 },
      tom:   { gain: 0.54, lpf: 2800, decaySec: 0.185, rate: 0.86 },
      crash: { gain: 0.42, lpf: 4800, decaySec: 0.95, rate: 0.90 },
      rim:   { gain: 0.44, lpf: 4200, decaySec: 0.075, rate: 0.90 }
    },
    brush: {
      snare: { bank: "snare_soft", gain: 0.10, hpf: 1400, lpf: 5400, decaySec: 0.140 },
      hat:   { mode: "ride", gain: 0.64, hpf: 620, peakHz: 4200, peakDb: 1.5, lpf: 9200 },
      tom:   { gain: 0.48, lpf: 3600, decaySec: 0.240 },
      crash: { gain: 0.45, hpf: 420, lpf: 8000 },
      rim:   { gain: 0.44, hpf: 320, decaySec: 0.085 }
    },
    cajon: {
      kick:  { bank: "cajon_bass", gain: 0.50, hpf: 165, lpf: 1100, peakHz: 260, peakDb: -2.4, peakQ: 1.6, decaySec: 0.140 },
      snare: { bank: "cajon_slap", gain: 0.58, hpf: 160, peakHz: 260, peakDb: -2.0, peakQ: 1.5, decaySec: 0.130 },
      hat:   { bank: "shaker", gain: 0.54, hpf: 1400, peakHz: 6200, peakDb: 1.8, decaySec: 0.085 },
      crash: { gain: 0.30, hpf: 600, lpf: 7600 },
      rim:   { bank: "rim", gain: 0.54, hpf: 280, decaySec: 0.080, rate: 1.02 }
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
      var strictGrid = Boolean(opts && opts.strictGrid);
      var pitchMult = (opts && typeof opts.pitchMult === "number" && isFinite(opts.pitchMult) && opts.pitchMult > 0.25) ? opts.pitchMult : 1.0;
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
      var baseRate = (cfg.rate || 1.0) * extraRate * pitchMult;
      src.playbackRate.value = strictGrid ? baseRate : (baseRate * (0.986 + Math.random() * 0.028));
      var hp = null;
      var pk = null;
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
      if (cfg.peakHz && typeof cfg.peakDb === "number" && cfg.peakDb !== 0) {
        pk = ctx.createBiquadFilter();
        pk.type = "peaking";
        pk.frequency.value = cfg.peakHz;
        pk.Q.value = cfg.peakQ || 1.0;
        pk.gain.value = cfg.peakDb;
        node.connect(pk);
        node = pk;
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
      var peakGain = clamp(vel * cfg.gain, 0.01, 0.78);
      g.gain.setValueAtTime(peakGain, startAt);

      /* Precision envelope decay gate (never trims intentional open hi-hats with closed-hat decaySec) */
      var effDecay = 0;
      if (opts && typeof opts.decaySec === "number" && opts.decaySec > 0.015) {
        effDecay = opts.decaySec;
      } else if (!(voice === "hat" && isOpen) && typeof cfg.decaySec === "number" && cfg.decaySec > 0.015) {
        effDecay = cfg.decaySec;
      }
      if (effDecay > 0.015) {
        var fadeStart = startAt + effDecay * 0.42;
        var fadeEnd = startAt + effDecay;
        g.gain.setValueAtTime(peakGain, fadeStart);
        g.gain.exponentialRampToValueAtTime(0.0008, fadeEnd);
      }

      node.connect(g);
      g.connect(dest);
      src.onended = function () {
        if (activeOpenSrc === src) { activeOpenSrc = null; activeOpenGain = null; }
        try { src.disconnect(); } catch (_) {}
        if (hp) { try { hp.disconnect(); } catch (_) {} }
        if (pk) { try { pk.disconnect(); } catch (_) {} }
        if (lp) { try { lp.disconnect(); } catch (_) {} }
        try { g.disconnect(); } catch (_) {}
      };
      src.start(startAt);
      if (effDecay > 0.015) {
        try { src.stop(startAt + effDecay + 0.02); } catch (_) {}
      }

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
    HYBRID_MAP: HYBRID_MAP,
    clamp: clamp,
    createPinkBuffer: createPinkBuffer,
    createWhiteBuffer: createWhiteBuffer,
    createBronzeHatBuffer: createBronzeHatBuffer,
    createElectronicHatBuffer: createElectronicHatBuffer,
    createBronzeCrashBuffer: createBronzeCrashBuffer,
    createStudioRoomIR: createStudioRoomIR,
    createLimiterCurve: createLimiterCurve,
    createTapeCurve: createTapeCurve,
    createParallelGlueCurve: createParallelGlueCurve,
    createSubDriveCurve: createSubDriveCurve,
    createHybridBank: createHybridBank
  };
})(typeof window !== "undefined" ? window : globalThis);
