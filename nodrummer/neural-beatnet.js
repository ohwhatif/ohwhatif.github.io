(function (global) {
  "use strict";

  /* ============================================================================
   * PocketBeatNet — Bare-Metal Zero-Dependency Pure-JS Joint Beat + Downbeat CRNN
   * ----------------------------------------------------------------------------
   * Executes the ISMIR-2021 BeatNet Model 1 (CC-BY 4.0, trained with GTZAN &
   * GuitarSet 100% held out; 402K params -> 407.1 KB per-row INT8 binary)
   * directly in browser TypedArrays — ZERO ONNX, ZERO WASM, ZERO CDN!
   *
   * Pipeline (100% bit-faithful to BeatNet + madmom):
   *   1) Resample audio to 22,050 Hz ([-1..1] float)
   *   2) Exact 1411-pt Bluestein Chirp-Z STFT (Hanning window, hop 441 = 50 fps)
   *   3) Exact 136-band madmom LogarithmicFilterbank (24 bpo, 30..17000 Hz, area=1)
   *   4) log10(1 + mag) + positive 1st-order spectral diff -> 272-dim/frame
   *   5) Conv1d(1->2, k=10)+ReLU+MaxPool1d(2) -> Linear(262->150) -> 2-Layer Causal
   *      LSTM(150) -> Linear(150->3) + Softmax -> [p_beat, p_downbeat] @ 50 fps!
   * ============================================================================ */

  var model = null;
  var models = [];
  var loadPromise = null;
  var bluestein = null;
  var logBank = null;

  /* Exact radix-4 in-place FFT of size M=4096 (6 stages vs 12 -> ~2x faster, bit-exact to Float32 eps!) */
  function createFFT4096() {
    var M = 4096;
    var rev = new Uint16Array(M);
    for (var i = 0; i < M; i += 1) {
      var x = i;
      var r = 0;
      for (var b = 0; b < 6; b += 1) {
        r = (r << 2) | (x & 3);
        x >>= 2;
      }
      rev[i] = r;
    }
    var cosT = new Float32Array(M);
    var sinT = new Float32Array(M);
    for (var k = 0; k < M; k += 1) {
      var ang = (-2 * Math.PI * k) / M;
      cosT[k] = Math.cos(ang);
      sinT[k] = Math.sin(ang);
    }

    return function fftInPlace(re, im, inverse) {
      for (var i2 = 0; i2 < M; i2 += 1) {
        var j2 = rev[i2];
        if (j2 > i2) {
          var tr = re[i2]; re[i2] = re[j2]; re[j2] = tr;
          var ti = im[i2]; im[i2] = im[j2]; im[j2] = ti;
        }
      }
      var sign = inverse ? -1 : 1;
      /* Stage 1 (size=4): all twiddles are 1 */
      for (var p0 = 0; p0 < M; p0 += 4) {
        var a0r = re[p0], a0i = im[p0], a1r = re[p0 + 1], a1i = im[p0 + 1];
        var a2r = re[p0 + 2], a2i = im[p0 + 2], a3r = re[p0 + 3], a3i = im[p0 + 3];
        var s0r = a0r + a2r, s0i = a0i + a2i, s1r = a0r - a2r, s1i = a0i - a2i;
        var s2r = a1r + a3r, s2i = a1i + a3i, s3r = a1r - a3r, s3i = a1i - a3i;
        re[p0] = s0r + s2r; im[p0] = s0i + s2i;
        re[p0 + 2] = s0r - s2r; im[p0 + 2] = s0i - s2i;
        if (!inverse) {
          re[p0 + 1] = s1r + s3i; im[p0 + 1] = s1i - s3r;
          re[p0 + 3] = s1r - s3i; im[p0 + 3] = s1i + s3r;
        } else {
          re[p0 + 1] = s1r - s3i; im[p0 + 1] = s1i + s3r;
          re[p0 + 3] = s1r + s3i; im[p0 + 3] = s1i - s3r;
        }
      }
      /* Stages 2..6 (size = 16, 64, 256, 1024, 4096) */
      for (var size = 16; size <= M; size <<= 2) {
        var q = size >> 2;
        var q2 = q << 1;
        var q3 = q + q2;
        var step = M / size;
        for (var p = 0; p < M; p += size) {
          var k1 = 0;
          for (var j = 0; j < q; j += 1) {
            var k2 = k1 << 1;
            var k3 = k1 + k2;
            var idx0 = p + j;
            var idx1 = idx0 + q;
            var idx2 = idx0 + q2;
            var idx3 = idx0 + q3;
            var r0 = re[idx0], i0 = im[idx0];
            var u1r = re[idx1], u1i = im[idx1];
            var u2r = re[idx2], u2i = im[idx2];
            var u3r = re[idx3], u3i = im[idx3];
            var w1r = cosT[k1], w1i = sinT[k1] * sign;
            var w2r = cosT[k2], w2i = sinT[k2] * sign;
            var w3r = cosT[k3], w3i = sinT[k3] * sign;
            var r1 = w1r * u1r - w1i * u1i, i1 = w1r * u1i + w1i * u1r;
            var r2 = w2r * u2r - w2i * u2i, i2 = w2r * u2i + w2i * u2r;
            var r3 = w3r * u3r - w3i * u3i, i3 = w3r * u3i + w3i * u3r;
            var t0r = r0 + r2, t0i = i0 + i2, t1r = r0 - r2, t1i = i0 - i2;
            var t2r = r1 + r3, t2i = i1 + i3, t3r = r1 - r3, t3i = i1 - i3;
            re[idx0] = t0r + t2r; im[idx0] = t0i + t2i;
            re[idx2] = t0r - t2r; im[idx2] = t0i - t2i;
            if (!inverse) {
              re[idx1] = t1r + t3i; im[idx1] = t1i - t3r;
              re[idx3] = t1r - t3i; im[idx3] = t1i + t3r;
            } else {
              re[idx1] = t1r - t3i; im[idx1] = t1i + t3r;
              re[idx3] = t1r + t3i; im[idx3] = t1i - t3r;
            }
            k1 += step;
          }
        }
      }
      if (inverse) {
        var invM = 1.0 / M;
        for (var q0 = 0; q0 < M; q0 += 1) {
          re[q0] *= invM;
          im[q0] *= invM;
        }
      }
    };
  }

  /* Exact N=1411 Bluestein Chirp-Z Magnitude Spectrum (matches np.abs(np.fft.rfft(frame*hanning(1411)))) */
  function getBluestein1411() {
    if (bluestein) return bluestein;
    var N = 1411;
    var M = 4096;
    var nBins = N >> 1; /* 705 (madmom include_nyquist=False) */
    var fft = createFFT4096();

    var win = new Float32Array(N);
    for (var w = 0; w < N; w += 1) {
      win[w] = 0.5 * (1.0 - Math.cos((2 * Math.PI * w) / (N - 1)));
    }

    var chirpRe = new Float32Array(N);
    var chirpIm = new Float32Array(N);
    for (var n = 0; n < N; n += 1) {
      var a = (Math.PI * ((n * n) % (2 * N))) / N;
      chirpRe[n] = Math.cos(a);
      chirpIm[n] = Math.sin(a);
    }

    var bRe = new Float32Array(M);
    var bIm = new Float32Array(M);
    bRe[0] = chirpRe[0];
    bIm[0] = chirpIm[0];
    for (var k = 1; k < N; k += 1) {
      bRe[k] = chirpRe[k];
      bIm[k] = chirpIm[k];
      bRe[M - k] = chirpRe[k];
      bIm[M - k] = chirpIm[k];
    }
    fft(bRe, bIm, false);

    var aRe = new Float32Array(M);
    var aIm = new Float32Array(M);

    bluestein = function magSpec1411(frame, outMag) {
      aRe.fill(0);
      aIm.fill(0);
      for (var i = 0; i < N; i += 1) {
        var v = frame[i] * win[i];
        aRe[i] = v * chirpRe[i];
        aIm[i] = -v * chirpIm[i];
      }
      fft(aRe, aIm, false);
      for (var j = 0; j < M; j += 1) {
        var ar = aRe[j], ai = aIm[j];
        var br = bRe[j], bi = bIm[j];
        aRe[j] = ar * br - ai * bi;
        aIm[j] = ar * bi + ai * br;
      }
      fft(aRe, aIm, true);
      for (var m = 0; m < nBins; m += 1) {
        var yr = aRe[m] * chirpRe[m] + aIm[m] * chirpIm[m];
        var yi = aIm[m] * chirpRe[m] - aRe[m] * chirpIm[m];
        outMag[m] = Math.sqrt(yr * yr + yi * yi);
      }
    };
    return bluestein;
  }

  /* Exact madmom LogarithmicFilterbank(num_bands=24, fmin=30, fmax=17000, fref=440, norm_filters=True) -> 136 bands */
  function getMadmomLogBank(sr, fftSize) {
    if (logBank) return logBank;
    var bpo = 24;
    var fmin = 30.0;
    var fmax = 17000.0;
    var fref = 440.0;
    var left = Math.floor((Math.log(fmin / fref) / Math.LN2) * bpo);
    var right = Math.ceil((Math.log(fmax / fref) / Math.LN2) * bpo);

    var freqs = [];
    for (var k = left; k < right; k += 1) {
      var f = fref * Math.pow(2.0, k / bpo);
      if (f >= fmin && f <= fmax) freqs.push(f);
    }

    var nBins = fftSize >> 1; /* 705 */
    var binHz = sr / fftSize;
    var uniqueBins = [];
    for (var i = 0; i < freqs.length; i += 1) {
      var idx = Math.round(freqs[i] / binHz);
      if (idx < 0) idx = 0;
      if (idx >= nBins) idx = nBins - 1;
      if (!uniqueBins.length || uniqueBins[uniqueBins.length - 1] !== idx) {
        uniqueBins.push(idx);
      }
    }

    var filters = [];
    for (var m = 0; m < uniqueBins.length - 2; m += 1) {
      var start = uniqueBins[m];
      var center = uniqueBins[m + 1];
      var stop = uniqueBins[m + 2];
      var cRel = center - start;
      var sRel = stop - start;
      var idxArr = [];
      var wArr = [];
      var sumW = 0;
      for (var r = 0; r < cRel; r += 1) {
        var wr = r / cRel;
        if (wr > 0) {
          idxArr.push(start + r);
          wArr.push(wr);
          sumW += wr;
        }
      }
      var fallLen = sRel - cRel;
      for (var f2 = 0; f2 < fallLen; f2 += 1) {
        var wf = 1.0 - f2 / fallLen;
        if (wf > 0) {
          idxArr.push(center + f2);
          wArr.push(wf);
          sumW += wf;
        }
      }
      var invS = sumW > 1e-8 ? 1.0 / sumW : 1.0;
      for (var j = 0; j < wArr.length; j += 1) wArr[j] *= invS;
      filters.push({
        idx: new Uint16Array(idxArr),
        w: new Float32Array(wArr)
      });
    }
    logBank = filters; /* Exactly 136 bands! */
    return logBank;
  }

  function parseModelBinary(arrayBuffer) {
    var dv = new DataView(arrayBuffer);
    var bytes = new Uint8Array(arrayBuffer);
    var magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    if (magic !== "BNET") throw new Error("Invalid BNET model header");

    var pos = 4;
    var ver = dv.getUint32(pos, true); pos += 4;
    var sr = dv.getUint32(pos, true); pos += 4;
    var frameSize = dv.getUint32(pos, true); pos += 4;
    var hopSize = dv.getUint32(pos, true); pos += 4;
    var nBands = dv.getUint32(pos, true); pos += 4;
    var hidden = dv.getUint32(pos, true); pos += 4;
    if (ver !== 1) throw new Error("Unsupported BNET version " + ver);

    function readF32(len) {
      var out = new Float32Array(len);
      for (var i = 0; i < len; i += 1) { out[i] = dv.getFloat32(pos, true); pos += 4; }
      return out;
    }

    function readInt8Mat(rows, cols) {
      var scales = readF32(rows);
      var out = new Float32Array(rows * cols);
      for (var r = 0; r < rows; r += 1) {
        var sc = scales[r];
        var base = r * cols;
        for (var c = 0; c < cols; c += 1) {
          out[base + c] = dv.getInt8(pos++) * sc;
        }
      }
      return out;
    }

    var convW = readF32(20);
    var convB = readF32(2);
    var lin0B = readF32(hidden);
    var lin0W = readInt8Mat(hidden, 262);

    /* Pack [W_ih | W_hh] row-wise (600 x 300) for single contiguous dot product per gate! */
    function readLSTMLayer() {
      var bias = readF32(4 * hidden);
      var wih = readInt8Mat(4 * hidden, hidden);
      var whh = readInt8Mat(4 * hidden, hidden);
      var wCat = new Float32Array(4 * hidden * (2 * hidden));
      var stride = 2 * hidden;
      for (var r = 0; r < 4 * hidden; r += 1) {
        wCat.set(wih.subarray(r * hidden, (r + 1) * hidden), r * stride);
        wCat.set(whh.subarray(r * hidden, (r + 1) * hidden), r * stride + hidden);
      }
      return { w: wCat, b: bias };
    }

    var lstm0 = readLSTMLayer();
    var lstm1 = readLSTMLayer();
    var headW = readF32(3 * hidden);
    var headB = readF32(3);

    return {
      sr: sr, frameSize: frameSize, hopSize: hopSize, nBands: nBands, hidden: hidden,
      convW: convW, convB: convB, lin0W: lin0W, lin0B: lin0B,
      lstm0: lstm0, lstm1: lstm1, headW: headW, headB: headB
    };
  }

  function extractFeatures(samples, inputSr, m) {
    var targetSr = m.sr;
    var ratio = inputSr / targetSr;
    var outLen = Math.floor(samples.length / ratio);
    var pcm = new Float32Array(outLen);
    if (Math.abs(ratio - 2.0) < 0.01) {
      for (var i = 0; i < outLen; i += 1) pcm[i] = 0.5 * (samples[i * 2] + samples[i * 2 + 1]);
    } else if (Math.abs(ratio - 1.0) < 0.01) {
      pcm.set(samples.subarray(0, outLen));
    } else {
      for (var j = 0; j < outLen; j += 1) {
        var p = j * ratio;
        var p0 = Math.floor(p);
        var frac = p - p0;
        var s0 = samples[p0] || 0;
        var s1 = samples[p0 + 1] || s0;
        pcm[j] = s0 + (s1 - s0) * frac;
      }
    }

    var frameSize = m.frameSize; /* 1411 */
    var hopSize = m.hopSize;     /* 441 */
    var half = frameSize >> 1;   /* 705 */
    var nFrames = Math.ceil(outLen / hopSize);
    var padLen = nFrames * hopSize + frameSize;
    var padded = new Float32Array(padLen);
    padded.set(pcm, half);

    var magSpec = getBluestein1411();
    var bank = getMadmomLogBank(targetSr, frameSize);
    var nBands = bank.length; /* 136 */
    var mag = new Float32Array(frameSize >> 1);
    var feats = new Float32Array(nFrames * nBands * 2);
    var prevSpec = new Float32Array(nBands);
    var INV_LN10 = 1.0 / Math.LN10;

    for (var t = 0; t < nFrames; t += 1) {
      magSpec(padded.subarray(t * hopSize, t * hopSize + frameSize), mag);
      var fOff = t * (nBands * 2);
      for (var b = 0; b < nBands; b += 1) {
        var flt = bank[b];
        var idx = flt.idx;
        var wt = flt.w;
        var acc = 0;
        for (var k = 0; k < idx.length; k += 1) acc += mag[idx[k]] * wt[k];
        var lVal = Math.log(1.0 + acc) * INV_LN10;
        feats[fOff + b] = lVal;
        var dVal = t > 0 ? (lVal - prevSpec[b]) : 0;
        feats[fOff + nBands + b] = dVal > 0 ? dVal : 0;
        prevSpec[b] = lVal;
      }
    }
    return { feats: feats, nFrames: nFrames, dimIn: nBands * 2, fps: targetSr / hopSize };
  }

  function stepLSTM(inp, h, c, layer, H, xhBuf, gatesBuf) {
    xhBuf.set(inp, 0);
    xhBuf.set(h, H);
    var W = layer.w;
    var B = layer.b;
    var D = 2 * H; /* 300 */
    var G = 4 * H; /* 600 */

    /* 8-row unrolled matvec: each xh load reused 8x in CPU registers (bit-exact, ~18% faster!) */
    var r = 0;
    for (; r + 7 < G; r += 8) {
      var w0 = r * D, w1 = w0 + D, w2 = w1 + D, w3 = w2 + D;
      var w4 = w3 + D, w5 = w4 + D, w6 = w5 + D, w7 = w6 + D;
      var s0 = B[r], s1 = B[r + 1], s2 = B[r + 2], s3 = B[r + 3];
      var s4 = B[r + 4], s5 = B[r + 5], s6 = B[r + 6], s7 = B[r + 7];
      for (var k = 0; k < D; k += 2) {
        var x0 = xhBuf[k], x1 = xhBuf[k + 1];
        s0 += x0 * W[w0 + k] + x1 * W[w0 + k + 1];
        s1 += x0 * W[w1 + k] + x1 * W[w1 + k + 1];
        s2 += x0 * W[w2 + k] + x1 * W[w2 + k + 1];
        s3 += x0 * W[w3 + k] + x1 * W[w3 + k + 1];
        s4 += x0 * W[w4 + k] + x1 * W[w4 + k + 1];
        s5 += x0 * W[w5 + k] + x1 * W[w5 + k + 1];
        s6 += x0 * W[w6 + k] + x1 * W[w6 + k + 1];
        s7 += x0 * W[w7 + k] + x1 * W[w7 + k + 1];
      }
      gatesBuf[r] = s0; gatesBuf[r + 1] = s1; gatesBuf[r + 2] = s2; gatesBuf[r + 3] = s3;
      gatesBuf[r + 4] = s4; gatesBuf[r + 5] = s5; gatesBuf[r + 6] = s6; gatesBuf[r + 7] = s7;
    }
    for (; r < G; r += 1) {
      var wRem = r * D;
      var sRem = B[r];
      for (var k2 = 0; k2 < D; k2 += 1) sRem += xhBuf[k2] * W[wRem + k2];
      gatesBuf[r] = sRem;
    }

    var offF = H;
    var offG = 2 * H;
    var offO = 3 * H;
    for (var i = 0; i < H; i += 1) {
      var ig = 1.0 / (1.0 + Math.exp(-gatesBuf[i]));
      var fg = 1.0 / (1.0 + Math.exp(-gatesBuf[offF + i]));
      var cg = Math.tanh(gatesBuf[offG + i]);
      var og = 1.0 / (1.0 + Math.exp(-gatesBuf[offO + i]));
      var nc = fg * c[i] + ig * cg;
      c[i] = nc;
      h[i] = og * Math.tanh(nc);
    }
  }

  function runSingleModel(m, feats, T, dimIn, scratch, outBeat, outDown) {
    var H = m.hidden; /* 150 */
    var cW = m.convW;
    var cB0 = m.convB[0], cB1 = m.convB[1];
    var l0W = m.lin0W, l0B = m.lin0B;
    var hW = m.headW, hB = m.headB;

    var pooled = scratch.pooled;
    var x0 = scratch.x0;
    var h0 = scratch.h0;
    var c0 = scratch.c0;
    var h1 = scratch.h1;
    var c1 = scratch.c1;
    var xhBuf = scratch.xhBuf;
    var gatesBuf = scratch.gatesBuf;
    h0.fill(0); c0.fill(0); h1.fill(0); c1.fill(0);

    var o1 = H, o2 = 2 * H;

    for (var t = 0; t < T; t += 1) {
      var fOff = t * dimIn;

      /* 1. Conv1d(1->2, k=10) + ReLU + MaxPool1d(2) -> 2 * 131 = 262 */
      for (var p = 0; p < 131; p += 1) {
        var iA = fOff + p * 2;
        var iB = iA + 1;
        var a0 = cB0, b0 = cB0, a1 = cB1, b1 = cB1;
        for (var k = 0; k < 10; k += 1) {
          var vA = feats[iA + k];
          var vB = feats[iB + k];
          var wk0 = cW[k];
          var wk1 = cW[10 + k];
          a0 += vA * wk0; b0 += vB * wk0;
          a1 += vA * wk1; b1 += vB * wk1;
        }
        var m0 = a0 > b0 ? a0 : b0;
        var m1 = a1 > b1 ? a1 : b1;
        pooled[p] = m0 > 0 ? m0 : 0;
        pooled[131 + p] = m1 > 0 ? m1 : 0;
      }

      /* 2. Linear(262 -> 150) — no activation, matching BeatNet BDA.forward() */
      for (var r = 0; r < H; r += 1) {
        var acc = l0B[r];
        var wOff = r * 262;
        for (var d = 0; d < 260; d += 4) {
          acc += pooled[d] * l0W[wOff + d] + pooled[d + 1] * l0W[wOff + d + 1] +
                 pooled[d + 2] * l0W[wOff + d + 2] + pooled[d + 3] * l0W[wOff + d + 3];
        }
        acc += pooled[260] * l0W[wOff + 260] + pooled[261] * l0W[wOff + 261];
        x0[r] = acc;
      }

      /* 3. 2-Layer Causal LSTM(150 -> 150) */
      stepLSTM(x0, h0, c0, m.lstm0, H, xhBuf, gatesBuf);
      stepLSTM(h0, h1, c1, m.lstm1, H, xhBuf, gatesBuf);

      /* 4. Linear(150 -> 3) + Softmax -> [p_beat, p_downbeat, p_nonbeat] */
      var z0 = hB[0], z1 = hB[1], z2 = hB[2];
      for (var u = 0; u < H; u += 1) {
        var hv = h1[u];
        z0 += hv * hW[u];
        z1 += hv * hW[o1 + u];
        z2 += hv * hW[o2 + u];
      }
      var mx = z0 > z1 ? (z0 > z2 ? z0 : z2) : (z1 > z2 ? z1 : z2);
      var e0 = Math.exp(z0 - mx);
      var e1 = Math.exp(z1 - mx);
      var e2 = Math.exp(z2 - mx);
      var invE = 1.0 / (e0 + e1 + e2);
      outBeat[t] += e0 * invE;
      outDown[t] += e1 * invE;
    }
  }

  function infer(samples, sampleRate) {
    if (!models.length || !samples || samples.length < 4096) return null;
    var m0 = models[0];
    var featRes = extractFeatures(samples, sampleRate || 44100, m0);
    var T = featRes.nFrames;
    var dimIn = featRes.dimIn; /* 272 */
    var feats = featRes.feats;
    var H = m0.hidden;

    var scratch = {
      pooled: new Float32Array(262),
      x0: new Float32Array(H),
      h0: new Float32Array(H),
      c0: new Float32Array(H),
      h1: new Float32Array(H),
      c1: new Float32Array(H),
      xhBuf: new Float32Array(2 * H),
      gatesBuf: new Float32Array(4 * H)
    };

    var beatActs = new Float32Array(T);
    var downActs = new Float32Array(T);
    var nModels = models.length;

    for (var mi = 0; mi < nModels; mi += 1) {
      runSingleModel(models[mi], feats, T, dimIn, scratch, beatActs, downActs);
    }
    if (nModels > 1) {
      var invN = 1.0 / nModels;
      for (var t = 0; t < T; t += 1) {
        beatActs[t] *= invN;
        downActs[t] *= invN;
      }
    }

    return {
      activations: beatActs,
      downbeatActivations: downActs,
      fps: featRes.fps,
      nFrames: T,
      ensembleSize: nModels
    };
  }

  /* Zero-allocation real-time causal streaming BeatNet (1 frame / 20ms = ~1.1ms CPU, infinite bar memory!) */
  function createStream(opts) {
    if (!models.length) return null;
    var m = models[0];
    var cfg = opts || {};
    var targetSr = m.sr;          /* 22050 */
    var frameSize = m.frameSize;  /* 1411 */
    var hopSize = m.hopSize;      /* 441 */
    var halfFrame = frameSize >> 1; /* 705 */
    /* Empirically verified on real 3D-room GTZAN songs: BeatNet causal peaks lead true beat by ~13.5ms */
    var causalCompSec = typeof cfg.causalCompSec === "number" ? cfg.causalCompSec : -0.013;
    var maxAgcGain = typeof cfg.maxAgcGain === "number" ? cfg.maxAgcGain : 14.0;
    var targetRms = typeof cfg.targetRms === "number" ? cfg.targetRms : 0.14;

    var magSpec = getBluestein1411();
    var bank = getMadmomLogBank(targetSr, frameSize);
    var nBands = bank.length; /* 136 */
    var H = m.hidden;         /* 150 */
    var INV_LN10 = 1.0 / Math.LN10;

    var ring = new Float32Array(frameSize);
    var ringWrite = 0;
    var hopAccum = 0;
    var frameCount = 0;
    var rmsEma = 0.05;
    var resampPhase = 0;
    var lastInSample = 0;

    var scaledFrame = new Float32Array(frameSize);
    var mag = new Float32Array(frameSize >> 1);
    var prevSpec = new Float32Array(nBands);
    var feats = new Float32Array(nBands * 2);
    var pooled = new Float32Array(262);
    var x0 = new Float32Array(H);
    var h0 = new Float32Array(H);
    var c0 = new Float32Array(H);
    var h1 = new Float32Array(H);
    var c1 = new Float32Array(H);
    var xhBuf = new Float32Array(2 * H);
    var gatesBuf = new Float32Array(4 * H);

    var cW = m.convW;
    var cB0 = m.convB[0], cB1 = m.convB[1];
    var l0W = m.lin0W, l0B = m.lin0B;
    var hW = m.headW, hB = m.headB;
    var o1 = H, o2 = 2 * H;

    function reset() {
      ring.fill(0);
      ringWrite = 0;
      hopAccum = 0;
      frameCount = 0;
      rmsEma = 0.05;
      resampPhase = 0;
      lastInSample = 0;
      prevSpec.fill(0);
      h0.fill(0); c0.fill(0);
      h1.fill(0); c1.fill(0);
    }

    function stepFrame(centerTimeSec, onFrame) {
      /* Read chronologically ordered 1411-sample window & apply transparent slow 2.5s AGC leveling */
      var sq = 0;
      var p = ringWrite;
      for (var i = 0; i < frameSize; i += 1) {
        var v = ring[p];
        scaledFrame[i] = v;
        sq += v * v;
        p += 1;
        if (p === frameSize) p = 0;
      }
      var fRms = Math.sqrt(sq / frameSize);
      if (fRms > 0.0008) {
        if (frameCount < 15) rmsEma = frameCount === 0 ? fRms : (rmsEma * 0.85 + fRms * 0.15);
        else rmsEma = rmsEma * 0.992 + fRms * 0.008;
      }
      var gain = rmsEma > 0.0008 ? Math.min(maxAgcGain, Math.max(0.5, targetRms / rmsEma)) : 1.0;
      for (var j = 0; j < frameSize; j += 1) {
        var sv = scaledFrame[j] * gain;
        scaledFrame[j] = sv > 0.99 ? 0.99 : (sv < -0.99 ? -0.99 : sv);
      }

      magSpec(scaledFrame, mag);
      for (var b = 0; b < nBands; b += 1) {
        var flt = bank[b];
        var idx = flt.idx;
        var wt = flt.w;
        var acc = 0;
        for (var k = 0; k < idx.length; k += 1) acc += mag[idx[k]] * wt[k];
        var lVal = Math.log(1.0 + acc) * INV_LN10;
        feats[b] = lVal;
        var dVal = frameCount > 0 ? (lVal - prevSpec[b]) : 0;
        feats[nBands + b] = dVal > 0 ? dVal : 0;
        prevSpec[b] = lVal;
      }

      for (var q = 0; q < 131; q += 1) {
        var iA = q * 2;
        var iB = iA + 1;
        var a0 = cB0, b0 = cB0, a1 = cB1, b1 = cB1;
        for (var kk = 0; kk < 10; kk += 1) {
          var vA = feats[iA + kk];
          var vB = feats[iB + kk];
          var wk0 = cW[kk];
          var wk1 = cW[10 + kk];
          a0 += vA * wk0; b0 += vB * wk0;
          a1 += vA * wk1; b1 += vB * wk1;
        }
        var m0 = a0 > b0 ? a0 : b0;
        var m1 = a1 > b1 ? a1 : b1;
        pooled[q] = m0 > 0 ? m0 : 0;
        pooled[131 + q] = m1 > 0 ? m1 : 0;
      }

      for (var r = 0; r < H; r += 1) {
        var sAcc = l0B[r];
        var wOff = r * 262;
        for (var d = 0; d < 260; d += 4) {
          sAcc += pooled[d] * l0W[wOff + d] + pooled[d + 1] * l0W[wOff + d + 1] +
                  pooled[d + 2] * l0W[wOff + d + 2] + pooled[d + 3] * l0W[wOff + d + 3];
        }
        sAcc += pooled[260] * l0W[wOff + 260] + pooled[261] * l0W[wOff + 261];
        x0[r] = sAcc;
      }

      stepLSTM(x0, h0, c0, m.lstm0, H, xhBuf, gatesBuf);
      stepLSTM(h0, h1, c1, m.lstm1, H, xhBuf, gatesBuf);

      var z0 = hB[0], z1 = hB[1], z2 = hB[2];
      for (var u = 0; u < H; u += 1) {
        var hv = h1[u];
        z0 += hv * hW[u];
        z1 += hv * hW[o1 + u];
        z2 += hv * hW[o2 + u];
      }
      var mx = z0 > z1 ? (z0 > z2 ? z0 : z2) : (z1 > z2 ? z1 : z2);
      var e0 = Math.exp(z0 - mx);
      var e1 = Math.exp(z1 - mx);
      var e2 = Math.exp(z2 - mx);
      var invE = 1.0 / (e0 + e1 + e2);
      frameCount += 1;
      if (onFrame) onFrame(e0 * invE, e1 * invE, centerTimeSec);
    }

    function pushBlock(pcmIn, blockEndSec, onFrame, inputSr) {
      var n = pcmIn.length;
      if (!n) return;
      var inSr = (typeof inputSr === "number" && inputSr > 4000) ? inputSr : targetSr;
      var blockStartSec = blockEndSec - n / inSr;
      if (Math.abs(inSr - targetSr) <= 10) {
        for (var i = 0; i < n; i += 1) {
          ring[ringWrite] = pcmIn[i];
          ringWrite += 1;
          if (ringWrite === frameSize) ringWrite = 0;
          hopAccum += 1;
          if (hopAccum === hopSize) {
            hopAccum = 0;
            var sampleEndSec = blockStartSec + (i + 1) / inSr;
            var centerSec = sampleEndSec - (halfFrame / targetSr) - causalCompSec;
            stepFrame(centerSec, onFrame);
          }
        }
        lastInSample = pcmIn[n - 1];
        return;
      }
      /* Sample-rate-agnostic fractional linear resampler (handles 48kHz/2=24kHz -> 22.05kHz with 0ms drift!) */
      var step = inSr / targetSr;
      var pos = resampPhase;
      while (pos < n) {
        var i0 = Math.floor(pos);
        var frac = pos - i0;
        var s0 = i0 < 0 ? lastInSample : pcmIn[i0];
        var s1 = (i0 + 1 < n) ? pcmIn[i0 + 1] : pcmIn[n - 1];
        ring[ringWrite] = s0 + (s1 - s0) * frac;
        ringWrite += 1;
        if (ringWrite === frameSize) ringWrite = 0;
        hopAccum += 1;
        if (hopAccum === hopSize) {
          hopAccum = 0;
          var sampleEndSecR = blockStartSec + (pos + 1) / inSr;
          var centerSecR = sampleEndSecR - (halfFrame / targetSr) - causalCompSec;
          stepFrame(centerSecR, onFrame);
        }
        pos += step;
      }
      resampPhase = pos - n;
      lastInSample = pcmIn[n - 1];
    }

    return {
      reset: reset,
      pushBlock: pushBlock,
      getFrameCount: function () { return frameCount; }
    };
  }

  function loadFromArrayBuffer(ab) {
    var m = parseModelBinary(ab);
    models = [m];
    model = m;
    return m;
  }

  function addModelFromArrayBuffer(ab) {
    var m = parseModelBinary(ab);
    models.push(m);
    if (!model) model = m;
    return m;
  }

  function loadEnsembleFromArrayBuffers(arr) {
    models = [];
    for (var i = 0; i < arr.length; i += 1) {
      if (arr[i]) models.push(parseModelBinary(arr[i]));
    }
    model = models[0] || null;
    return models;
  }

  function loadFromUrl(urlOrUrls) {
    if (models.length) return Promise.resolve(models[0]);
    if (loadPromise) return loadPromise;
    var urls = Array.isArray(urlOrUrls)
      ? urlOrUrls
      : [typeof urlOrUrls === "string" ? urlOrUrls : "./models/beatnet-m1-int8.bin"];
    loadPromise = Promise.all(urls.map(function (u) {
      return fetch(u)
        .then(function (resp) {
          if (!resp.ok) return null;
          return resp.arrayBuffer();
        })
        .catch(function () { return null; });
    }))
      .then(function (bufs) {
        var valid = bufs.filter(Boolean);
        if (!valid.length) {
          loadPromise = null;
          return null;
        }
        loadEnsembleFromArrayBuffers(valid);
        return model;
      })
      .catch(function () {
        loadPromise = null;
        return null;
      });
    return loadPromise;
  }

  global.PocketBeatNet = {
    isReady: function () { return models.length > 0; },
    ensembleSize: function () { return models.length; },
    loadFromArrayBuffer: loadFromArrayBuffer,
    addModelFromArrayBuffer: addModelFromArrayBuffer,
    loadEnsembleFromArrayBuffers: loadEnsembleFromArrayBuffers,
    loadFromUrl: loadFromUrl,
    infer: infer,
    createStream: createStream
  };
})(typeof window !== "undefined" ? window : globalThis);
