/* ============================================================================
 * PocketSyncAec — Radix-2 512-pt Complex FFT & PBFDAF Helpers (v29.0)
 * ============================================================================
 * Extracted from live-sync.js so both the browser main thread and
 * sync-worker.js share a single clean, cached FFT primitive.
 * ============================================================================ */
(function (global) {
  "use strict";

  var fft512Cache = null;

  function getFFT512() {
    if (fft512Cache) return fft512Cache;
    var N = 512;
    var bitRev = new Int32Array(N);
    for (var i = 0; i < N; i += 1) {
      var r = 0, x = i;
      for (var b = 0; b < 9; b += 1) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      bitRev[i] = r;
    }
    var cosT = new Float32Array(N >> 1);
    var sinT = new Float32Array(N >> 1);
    for (var k = 0; k < (N >> 1); k += 1) {
      var a = (-2.0 * Math.PI * k) / N;
      cosT[k] = Math.cos(a);
      sinT[k] = Math.sin(a);
    }
    fft512Cache = {
      fft: function (re, im) {
        for (var i2 = 0; i2 < N; i2 += 1) {
          var j2 = bitRev[i2];
          if (j2 > i2) {
            var tr = re[i2]; re[i2] = re[j2]; re[j2] = tr;
            var ti = im[i2]; im[i2] = im[j2]; im[j2] = ti;
          }
        }
        for (var len = 2; len <= N; len <<= 1) {
          var half = len >> 1;
          var step = N / len;
          for (var p = 0; p < N; p += len) {
            for (var kk = 0; kk < half; kk += 1) {
              var idx = kk * step;
              var wr = cosT[idx], wi = sinT[idx];
              var uR = re[p + kk], uI = im[p + kk];
              var vR = re[p + kk + half] * wr - im[p + kk + half] * wi;
              var vI = re[p + kk + half] * wi + im[p + kk + half] * wr;
              re[p + kk] = uR + vR; im[p + kk] = uI + vI;
              re[p + kk + half] = uR - vR; im[p + kk + half] = uI - vI;
            }
          }
        }
      },
      ifft: function (re, im) {
        for (var i3 = 0; i3 < N; i3 += 1) im[i3] = -im[i3];
        this.fft(re, im);
        var inv = 1.0 / N;
        for (var i4 = 0; i4 < N; i4 += 1) {
          re[i4] *= inv;
          im[i4] = -im[i4] * inv;
        }
      }
    };
    return fft512Cache;
  }

  global.PocketSyncAec = {
    getFFT512: getFFT512
  };
})(typeof window !== "undefined" ? window : globalThis);
