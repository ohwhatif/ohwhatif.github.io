/* ============================================================================
 * PocketAnalyzerDsp — Core Spectral, Median & Adaptive Normalization Primitives
 * ============================================================================
 * Extracted from audio-analyzer.js for readability & modularity (v29.0).
 * ============================================================================ */
(function (global) {
  "use strict";

  var fftCache = {};
  var medScratch = new Float32Array(7);

  function getFFT(N) {
    if (fftCache[N]) return fftCache[N];
    var rev = new Uint16Array(N);
    var bits = Math.round(Math.log(N) / Math.LN2);
    for (var i = 0; i < N; i += 1) {
      var x = i;
      var r = 0;
      for (var b = 0; b < bits; b += 1) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      rev[i] = r;
    }
    var halfN = N >> 1;
    var cosT = new Float32Array(halfN);
    var sinT = new Float32Array(halfN);
    for (var k = 0; k < halfN; k += 1) {
      var a = (-2 * Math.PI * k) / N;
      cosT[k] = Math.cos(a);
      sinT[k] = Math.sin(a);
    }
    var win = new Float32Array(N);
    for (var w = 0; w < N; w += 1) {
      win[w] = 0.5 * (1 - Math.cos((2 * Math.PI * w) / (N - 1)));
    }
    var re = new Float32Array(N);
    var im = new Float32Array(N);

    var fn = function magSpec(samples, offset, outMag) {
      for (var idx = 0; idx < N; idx += 1) {
        re[rev[idx]] = (samples[offset + idx] || 0) * win[idx];
        im[rev[idx]] = 0;
      }
      for (var size = 2; size <= N; size <<= 1) {
        var half = size >> 1;
        var step = N / size;
        for (var p = 0; p < N; p += size) {
          var tw = 0;
          for (var j = p; j < p + half; j += 1) {
            var wr = cosT[tw];
            var wi = sinT[tw];
            var tr = wr * re[j + half] - wi * im[j + half];
            var ti = wr * im[j + half] + wi * re[j + half];
            re[j + half] = re[j] - tr;
            im[j + half] = im[j] - ti;
            re[j] += tr;
            im[j] += ti;
            tw += step;
          }
        }
      }
      for (var m = 0; m < halfN; m += 1) {
        outMag[m] = Math.sqrt(re[m] * re[m] + im[m] * im[m]);
      }
    };
    fftCache[N] = fn;
    return fn;
  }

  /* Fast 5-element sorting network median (zero loops, ~3x faster HPSS!) */
  function median5(a, b, c, d, e) {
    var t;
    if (a > b) { t = a; a = b; b = t; }
    if (c > d) { t = c; c = d; d = t; }
    if (a > c) { t = a; a = c; c = t; t = b; b = d; d = t; }
    if (b > e) { t = b; b = e; e = t; }
    if (c > b) { return b > d ? b : (c < d ? c : d); }
    return c > e ? c : (b < e ? b : e);
  }

  function medianOf(arr, len) {
    for (var i = 1; i < len; i += 1) {
      var v = arr[i];
      var j = i - 1;
      while (j >= 0 && arr[j] > v) {
        arr[j + 1] = arr[j];
        j -= 1;
      }
      arr[j + 1] = v;
    }
    return arr[len >> 1];
  }

  function max3(arr, idx, len) {
    var lo = idx > 0 ? idx - 1 : 0;
    var hi = idx + 1 < len ? idx + 1 : len - 1;
    var v = arr[idx];
    if (arr[lo] > v) v = arr[lo];
    if (arr[hi] > v) v = arr[hi];
    return v;
  }

  /* +/-2 frame (~23ms) local max for human-jitter-proof subdivision & swing profiling */
  function max5(arr, idx, len) {
    var lo = idx > 1 ? idx - 2 : 0;
    var hi = idx + 2 < len ? idx + 2 : len - 1;
    var v = arr[lo];
    for (var i = lo + 1; i <= hi; i += 1) {
      if (arr[i] > v) v = arr[i];
    }
    return v;
  }

  function normalizeAdaptive(raw, envRate, winSec, mult) {
    var N = raw.length;
    var winR = Math.max(5, Math.round(envRate * winSec));
    var out = new Float32Array(N);
    var pref = new Float32Array(N + 1);
    for (var i = 0; i < N; i += 1) pref[i + 1] = pref[i] + raw[i];
    var mx = 0;
    for (var n = 0; n < N; n += 1) {
      var s = n - winR > 0 ? n - winR : 0;
      var e = n + winR + 1 < N ? n + winR + 1 : N;
      var mean = (pref[e] - pref[s]) / (e - s);
      var v = raw[n] - mean * mult;
      if (v < 0) v = 0;
      out[n] = v;
      if (v > mx) mx = v;
    }
    if (mx > 1e-6) {
      var inv = 1 / mx;
      for (var k = 0; k < N; k += 1) out[k] *= inv;
    }
    return out;
  }

  function smooth3(src) {
    var N = src.length;
    var dst = new Float32Array(N);
    if (N < 3) {
      dst.set(src);
      return dst;
    }
    dst[0] = src[0];
    dst[N - 1] = src[N - 1];
    for (var i = 1; i < N - 1; i += 1) {
      dst[i] = src[i - 1] * 0.22 + src[i] * 0.56 + src[i + 1] * 0.22;
    }
    return dst;
  }

  function cosineSim(a, b) {
    var dot = 0;
    var na = 0;
    var nb = 0;
    var len = Math.min(a.length, b.length);
    for (var i = 0; i < len; i += 1) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    if (na < 1e-9 || nb < 1e-9) return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
  }

  function extractBeatAlignedProfile(onset, beats, bestDownMod, beatsPerBar, steps) {
    var profile = new Float32Array(steps);
    var counts = new Float32Array(steps);
    var N = onset.length;
    var M = beats.length;
    if (M < 2) return profile;

    var stepsPerBeat = steps / beatsPerBar;
    for (var i = 0; i < M - 1; i += 1) {
      var f0 = beats[i];
      var f1 = beats[i + 1];
      var span = f1 - f0;
      if (span <= 2) continue;
      var beatInBar = ((i - bestDownMod) % beatsPerBar + beatsPerBar) % beatsPerBar;
      var baseStep = beatInBar * stepsPerBeat;
      for (var s = 0; s < stepsPerBeat; s += 1) {
        var frac = s / stepsPerBeat;
        var pos = Math.min(N - 1, Math.round(f0 + span * frac));
        var v = max3(onset, pos, N);
        var idx = Math.floor(baseStep + s) % steps;
        profile[idx] += v;
        counts[idx] += 1;
      }
    }

    var mx = 0;
    for (var b = 0; b < steps; b += 1) {
      if (counts[b] > 0) profile[b] /= counts[b];
      if (profile[b] > mx) mx = profile[b];
    }
    if (mx > 1e-6) {
      for (var k = 0; k < steps; k += 1) profile[k] /= mx;
    }
    return profile;
  }

  global.PocketAnalyzerDsp = {
    getFFT: getFFT,
    median5: median5,
    medianOf: medianOf,
    max3: max3,
    max5: max5,
    normalizeAdaptive: normalizeAdaptive,
    smooth3: smooth3,
    cosineSim: cosineSim,
    extractBeatAlignedProfile: extractBeatAlignedProfile
  };
})(typeof window !== "undefined" ? window : globalThis);
