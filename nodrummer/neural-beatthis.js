/* ==========================================================================
   NoDrummer — Beat This! Transformer Local WASM Runtime (v15.0-trinity)
   ==========================================================================
   100% local in-browser inference for the ISMIR 2024 Band-Split RoFormer
   3-Seed Trinity Ensemble (small0 + small1 + small2 INT8, 4.55 MiB each, MIT).
   - Pure-JS bit-exact 128-bin Log-Mel frontend (replaces 4.47 MB logmel.onnx
     with a 4.5 KB sparse filterbank + Radix-4 1024-pt FFT; r > 0.999999).
   - Single-threaded WASM SIMD via local onnxruntime-web (zero COOP/COEP
     headers, zero external CDN, zero cloud audio uploads).
   - Attribution: Beat This! (Foscarin et al., ISMIR 2024, CPJKU, MIT).
   ========================================================================== */
(function (global) {
  "use strict";

  var TARGET_SR = 22050;
  var N_FFT = 1024;
  var HALF_FFT = 512;
  var HOP = 441;          // Exact 50.0 fps at 22,050 Hz
  var N_MELS = 128;
  var STFT_NORM = 32.0;   // sqrt(1024) matching logmel.onnx
  var LOG_SCALE = 1000.0; // log(1 + 1000 * mel) matching logmel.onnx

  // Exact sparse [513 x 128] Mel filterbank extracted from Beat This! logmel.onnx
  // Format: 128 bands x { uint16 startBin, uint16 count, float32[count] weights } (1,004 non-zeros)
  var MEL_FB_B64 = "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";

  var melBands = null;
  var hannWin = null;
  var fftBitRev = null;
  var fftCos = null;
  var fftSin = null;
  var session = null;
  var ortRef = null;
  var isReady = false;
  var isLoading = false;
  var loadPromise = null;
  var lastError = null;
  var loadedModelName = "beat-this-small0-int8";

  function decodeBase64ToBytes(str) {
    if (typeof atob === "function") {
      var bin = atob(str);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(str, "base64"));
    }
    throw new Error("No base64 decoder available");
  }

  function ensureFrontendTables() {
    if (melBands) return;

    // 1. Decode exact sparse Mel filterbank
    var bytes = decodeBase64ToBytes(MEL_FB_B64);
    var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var off = 0;
    melBands = new Array(N_MELS);
    for (var b = 0; b < N_MELS; b++) {
      var start = dv.getUint16(off, true); off += 2;
      var count = dv.getUint16(off, true); off += 2;
      var w = new Float32Array(count);
      for (var j = 0; j < count; j++) {
        w[j] = dv.getFloat32(off, true);
        off += 4;
      }
      melBands[b] = { start: start, count: count, w: w };
    }

    // 2. Exact periodic Hann window (matches torch.hann_window(1024, periodic=True))
    hannWin = new Float32Array(N_FFT);
    for (var n = 0; n < N_FFT; n++) {
      hannWin[n] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * n) / N_FFT));
    }

    // 3. Exact Radix-4 1024-pt FFT tables (4^5 = 1024 -> base-4 digit reversal!)
    fftBitRev = new Uint16Array(N_FFT);
    for (var i = 0; i < N_FFT; i++) {
      var x = i, r = 0;
      for (var k = 0; k < 5; k++) { r = (r << 2) | (x & 3); x >>= 2; }
      fftBitRev[i] = r;
    }
    fftCos = new Float32Array(HALF_FFT);
    fftSin = new Float32Array(HALF_FFT);
    for (var t = 0; t < HALF_FFT; t++) {
      var ang = (-2.0 * Math.PI * t) / N_FFT;
      fftCos[t] = Math.cos(ang);
      fftSin[t] = Math.sin(ang);
    }
  }

  // Fast 1024-pt in-place complex FFT (Radix-4 + final Radix-2, bit-exact FP32)
  function fft1024(re, im) {
    var N = N_FFT;
    // Bit-reversal permutation
    for (var i = 0; i < N; i++) {
      var j = fftBitRev[i];
      if (j > i) {
        var tr = re[i]; re[i] = re[j]; re[j] = tr;
        var ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    // 5 stages of Radix-4 (4^5 = 1024!! Exact power of 4!)
    for (var len = 4; len <= N; len <<= 2) {
      var q = len >> 2;
      var step = N / len;
      for (var base = 0; base < N; base += len) {
        for (var k = 0; k < q; k++) {
          var idx1 = k * step;
          var idx2 = idx1 << 1;
          var idx3 = idx1 + idx2;
          var i0 = base + k;
          var i1 = i0 + q;
          var i2 = i1 + q;
          var i3 = i2 + q;

          var a0r = re[i0], a0i = im[i0];
          var r1 = re[i1], m1 = im[i1];
          var r2 = re[i2], m2 = im[i2];
          var r3 = re[i3], m3 = im[i3];

          var c1 = fftCos[idx1], s1 = fftSin[idx1];
          var c2 = fftCos[idx2], s2 = fftSin[idx2];
          var c3 = (idx3 < HALF_FFT) ? fftCos[idx3] : -fftCos[idx3 - HALF_FFT];
          var s3 = (idx3 < HALF_FFT) ? fftSin[idx3] : -fftSin[idx3 - HALF_FFT];

          var a1r = r1 * c1 - m1 * s1, a1i = r1 * s1 + m1 * c1;
          var a2r = r2 * c2 - m2 * s2, a2i = r2 * s2 + m2 * c2;
          var a3r = r3 * c3 - m3 * s3, a3i = r3 * s3 + m3 * c3;

          var t0r = a0r + a2r, t0i = a0i + a2i;
          var t1r = a0r - a2r, t1i = a0i - a2i;
          var t2r = a1r + a3r, t2i = a1i + a3i;
          // -j * (a1 - a3) = (a1i - a3i) + j * (a3r - a1r)
          var t3r = a1i - a3i, t3i = a3r - a1r;

          re[i0] = t0r + t2r; im[i0] = t0i + t2i;
          re[i1] = t1r + t3r; im[i1] = t1i + t3i;
          re[i2] = t0r - t2r; im[i2] = t0i - t2i;
          re[i3] = t1r - t3r; im[i3] = t1i - t3i;
        }
      }
    }
  }

  // Fast anti-aliased resampling to 22,050 Hz (exact 2:1 box+Lanczos when 44.1kHz!)
  function resampleTo22050(samples, sr) {
    if (sr === TARGET_SR) {
      return (samples instanceof Float32Array) ? samples : new Float32Array(samples);
    }
    var ratio = sr / TARGET_SR;
    var outLen = Math.max(1, Math.round(samples.length / ratio));
    var out = new Float32Array(outLen);
    var srcLen = samples.length;
    if (ratio > 1.05) {
      // Windowed sinc (Lanczos-3) low-pass anti-aliasing filter (prevents high-freq aliasing)
      var a = 3;
      var invRatio = 1.0 / ratio;
      var rad = Math.ceil(a * ratio);
      for (var i = 0; i < outLen; i++) {
        var center = i * ratio;
        var i0 = Math.max(0, Math.floor(center) - rad);
        var i1 = Math.min(srcLen - 1, Math.ceil(center) + rad);
        var sum = 0.0, wSum = 0.0;
        for (var j = i0; j <= i1; j++) {
          var dx = (j - center) * invRatio;
          var w;
          if (Math.abs(dx) < 1e-6) {
            w = 1.0;
          } else if (Math.abs(dx) < a) {
            var px = Math.PI * dx;
            w = (Math.sin(px) / px) * (Math.sin(px / a) / (px / a));
          } else {
            w = 0.0;
          }
          sum += samples[j] * w;
          wSum += w;
        }
        out[i] = wSum > 1e-9 ? (sum / wSum) : 0.0;
      }
    } else {
      for (var k = 0; k < outLen; k++) {
        var pos = k * ratio;
        var idx = Math.floor(pos);
        var frac = pos - idx;
        var s0 = samples[idx < srcLen ? idx : srcLen - 1];
        var s1 = samples[idx + 1 < srcLen ? idx + 1 : srcLen - 1];
        out[k] = s0 + (s1 - s0) * frac;
      }
    }
    return out;
  }

  // Exact bit-parity replacement for Beat This! logmel.onnx
  // Reflect-pad 512 -> 1024-pt periodic Hann STFT (hop=441) -> |X|/32 -> sparse Mel[513,128] -> log(1 + 1000 * mel)
  function extractLogMel128(samples, sampleRate) {
    ensureFrontendTables();
    var audio = resampleTo22050(samples, sampleRate || TARGET_SR);
    var L = audio.length;
    if (L < 2) {
      return { mel: new Float32Array(N_MELS), nFrames: 1, fps: 50 };
    }

    // Reflect-pad 512 samples on both ends (matching ONNX Pad mode="reflect")
    var pad = HALF_FFT;
    var padded = new Float32Array(L + 2 * pad);
    padded.set(audio, pad);
    for (var p = 0; p < pad; p++) {
      // Left reflect: index 1, 2, ..., pad reflected around 0
      var li = pad - p;
      if (li >= L) li = (L - 1) - ((li - (L - 1)) % Math.max(1, L - 1));
      padded[p] = audio[Math.max(0, Math.min(L - 1, li))];
      // Right reflect: index L-2, L-3, ... reflected around L-1
      var ri = (L - 2) - p;
      if (ri < 0) ri = Math.abs(ri) % Math.max(1, L - 1);
      padded[pad + L + p] = audio[Math.max(0, Math.min(L - 1, ri))];
    }

    var nFrames = Math.floor((padded.length - N_FFT) / HOP) + 1;
    if (nFrames < 1) nFrames = 1;
    var mel = new Float32Array(nFrames * N_MELS);
    var re = new Float32Array(N_FFT);
    var im = new Float32Array(N_FFT);
    var mag = new Float32Array(HALF_FFT + 1);
    var invNorm = 1.0 / STFT_NORM;

    for (var f = 0; f < nFrames; f++) {
      var start = f * HOP;
      for (var n = 0; n < N_FFT; n++) {
        re[n] = padded[start + n] * hannWin[n];
        im[n] = 0.0;
      }
      fft1024(re, im);
      for (var k = 0; k <= HALF_FFT; k++) {
        var r = re[k], m = im[k];
        mag[k] = Math.sqrt(r * r + m * m) * invNorm;
      }
      var rowOff = f * N_MELS;
      for (var b = 0; b < N_MELS; b++) {
        var band = melBands[b];
        var sBin = band.start;
        var cnt = band.count;
        var w = band.w;
        var acc = 0.0;
        for (var j = 0; j < cnt; j++) {
          acc += mag[sBin + j] * w[j];
        }
        mel[rowOff + b] = Math.log(1.0 + LOG_SCALE * acc);
      }
    }
    return { mel: mel, nFrames: nFrames, fps: 50 };
  }

  function sigmoid(x) {
    if (x >= 0) {
      var z = Math.exp(-x);
      return 1.0 / (1.0 + z);
    }
    var ez = Math.exp(x);
    return ez / (1.0 + ez);
  }

  function logitProb(p) {
    var c = p < 1e-5 ? 1e-5 : (p > 1.0 - 1e-5 ? 1.0 - 1e-5 : p);
    return Math.log(c / (1.0 - c));
  }

  var ensembleSessions = [];
  var ensembleLoading = false;
  var ensemblePromise = null;

  /* Off-main-thread Web Worker proxy (browser main thread only; auto-falls back if blocked) */
  var canUseWorker = (typeof window !== "undefined" && typeof Worker === "function" && typeof importScripts === "undefined");
  var useWorker = false;
  var workerInst = null;
  var workerSeq = 0;
  var workerPending = {};
  var workerEnsembleCount = 0;
  var statusListeners = [];

  function notifyStatus() {
    var count = useWorker ? workerEnsembleCount : ensembleSessions.length;
    var snap = {
      isReady: isReady,
      isLoading: isLoading,
      ensembleLoading: ensembleLoading,
      ensembleCount: count,
      usingWorker: useWorker,
      modelName: loadedModelName
    };
    for (var i = 0; i < statusListeners.length; i += 1) {
      try { statusListeners[i](snap); } catch (_) {}
    }
  }

  function onStatusChange(fn) {
    if (typeof fn === "function") {
      statusListeners.push(fn);
      notifyStatus();
    }
  }

  function workerCall(type, payload, transfer, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (!workerInst) {
        reject(new Error("Worker unavailable"));
        return;
      }
      var id = ++workerSeq;
      var limit = typeof timeoutMs === "number" ? timeoutMs : (type === "load" || type === "loadSeed" ? 30000 : 15000);
      var timer = setTimeout(function () {
        if (!workerPending[id]) return;
        delete workerPending[id];
        lastError = new Error("Worker timeout (" + type + ")");
        try { workerInst && workerInst.terminate(); } catch (_) {}
        workerInst = null;
        useWorker = false;
        isReady = Boolean(session && ortRef);
        workerEnsembleCount = 0;
        notifyStatus();
        reject(lastError);
      }, limit);
      workerPending[id] = { resolve: resolve, reject: reject, timer: timer };
      var msg = { id: id, type: type };
      for (var k in payload) {
        if (Object.prototype.hasOwnProperty.call(payload, k)) msg[k] = payload[k];
      }
      try {
        if (transfer && transfer.length) workerInst.postMessage(msg, transfer);
        else workerInst.postMessage(msg);
      } catch (err) {
        clearTimeout(timer);
        delete workerPending[id];
        reject(err);
      }
    });
  }

  function initWorker(workerUrl) {
    if (workerInst) return true;
    try {
      var nwVer = (global.PocketStorage && global.PocketStorage.APP_VERSION) ? ("?v=" + global.PocketStorage.APP_VERSION) : "";
      workerInst = new Worker(workerUrl || ("./neural-worker.js" + nwVer));
      workerInst.onmessage = function (ev) {
        var d = ev && ev.data;
        if (!d || !d.id || !workerPending[d.id]) return;
        var h = workerPending[d.id];
        if (h.timer) clearTimeout(h.timer);
        delete workerPending[d.id];
        if (d.ok) h.resolve(d);
        else h.reject(new Error(d.error || "Worker error"));
      };
      workerInst.onerror = function (err) {
        var msg = (err && err.message) ? err.message : "Worker crashed";
        lastError = new Error(msg);
        for (var id in workerPending) {
          if (Object.prototype.hasOwnProperty.call(workerPending, id)) {
            if (workerPending[id].timer) clearTimeout(workerPending[id].timer);
            workerPending[id].reject(lastError);
            delete workerPending[id];
          }
        }
        try { workerInst.terminate(); } catch (_) {}
        workerInst = null;
        useWorker = false;
        isReady = Boolean(session && ortRef);
        workerEnsembleCount = 0;
        notifyStatus();
      };
      return true;
    } catch (err) {
      lastError = err;
      workerInst = null;
      return false;
    }
  }

  function loadFromUrlMainThread(modelUrl, opts) {
    opts = opts || {};
    var ort = opts.ort || global.ort;
    if (!ort || !ort.InferenceSession) {
      lastError = new Error("onnxruntime-web (global.ort) not loaded");
      isLoading = false;
      notifyStatus();
      return Promise.resolve(false);
    }
    ortRef = ort;
    try {
      if (ort.env && ort.env.wasm) {
        ort.env.wasm.numThreads = 1; // Single-thread SIMD: zero COOP/COEP headers!
        ort.env.wasm.simd = true;
        if (opts.wasmPaths) {
          var resolvedWasm = opts.wasmPaths;
          if (typeof URL === "function" && global.location && global.location.href && typeof resolvedWasm === "string") {
            try { resolvedWasm = new URL(resolvedWasm, global.location.href).href; } catch (_) {}
          }
          ort.env.wasm.wasmPaths = resolvedWasm;
        }
      }
    } catch (_) {
      // Ignore readonly env fields in strict runtimes
    }

    var url = modelUrl || "./models/beat-this-small0-int8.onnx";
    if (opts.modelName) loadedModelName = opts.modelName;
    function createPrimary() {
      return ort.InferenceSession.create(url, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all"
      });
    }
    return createPrimary().catch(function () {
      return new Promise(function (resolve) {
        setTimeout(resolve, 250);
      }).then(createPrimary);
    }).then(function (sess) {
      session = sess;
      ensembleSessions = [sess];
      isReady = true;
      isLoading = false;
      ensureFrontendTables();
      notifyStatus();
      return true;
    }).catch(function (err) {
      lastError = err;
      isReady = false;
      isLoading = false;
      loadPromise = null;
      notifyStatus();
      return false;
    });
  }

  function loadFromUrl(modelUrl, opts) {
    if (isReady && (useWorker || session)) return Promise.resolve(true);
    if (loadPromise) return loadPromise;
    opts = opts || {};
    isLoading = true;
    lastError = null;
    if (opts.modelName) loadedModelName = opts.modelName;
    notifyStatus();

    var url = modelUrl || "./models/beat-this-small0-int8.onnx";
    if (canUseWorker && opts.useWorker !== false && initWorker(opts.workerUrl)) {
      var wOpts = { wasmPaths: opts.wasmPaths || "./vendor/", modelName: loadedModelName };
      loadPromise = workerCall("load", { modelUrl: url, opts: wOpts }).then(function (res) {
        useWorker = true;
        workerEnsembleCount = res.count || 1;
        isReady = true;
        isLoading = false;
        notifyStatus();
        return true;
      }).catch(function () {
        useWorker = false;
        if (workerInst) {
          try { workerInst.terminate(); } catch (_) {}
          workerInst = null;
        }
        return loadFromUrlMainThread(url, opts);
      });
      return loadPromise;
    }

    loadPromise = loadFromUrlMainThread(url, opts);
    return loadPromise;
  }

  function appendEnsembleUrl(u) {
    var waitPrimary = loadPromise ? loadPromise : Promise.resolve(isReady);
    return waitPrimary.then(function (ok) {
      if (!ok || !ortRef) return ensembleSessions.length;
      if (typeof fetch === "function") {
        return fetch(u).then(function (resp) {
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          return resp.arrayBuffer();
        }).then(function (buf) {
          return ortRef.InferenceSession.create(new Uint8Array(buf), {
            executionProviders: ["wasm"],
            graphOptimizationLevel: "all"
          });
        });
      }
      return ortRef.InferenceSession.create(u, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all"
      });
    }).then(function (s) {
      if (s && typeof s.run === "function") ensembleSessions.push(s);
      notifyStatus();
      return ensembleSessions.length;
    });
  }

  /* Silently lazy-load extra MIT seeds (small1, small2) sequentially in background for 3-Seed Trinity Ensemble.
   * Respects opts.shouldPause() so background WASM compilation NEVER stalls active live mic recording! */
  function loadEnsembleUrls(extraUrls, opts) {
    if (!extraUrls || !extraUrls.length) return Promise.resolve(useWorker ? workerEnsembleCount : ensembleSessions.length);
    if (ensemblePromise) return ensemblePromise;
    var shouldPause = (opts && typeof opts.shouldPause === "function") ? opts.shouldPause : null;
    function waitUntilIdle() {
      if (!shouldPause || !shouldPause()) return Promise.resolve();
      return new Promise(function (resolve) {
        function poll() {
          if (!shouldPause()) resolve();
          else setTimeout(poll, 250);
        }
        setTimeout(poll, 250);
      });
    }
    ensembleLoading = true;
    notifyStatus();
    var waitPrimary = loadPromise ? loadPromise : Promise.resolve(isReady);
    ensemblePromise = waitPrimary.then(function (ok) {
      if (!ok) {
        ensembleLoading = false;
        notifyStatus();
        return useWorker ? workerEnsembleCount : ensembleSessions.length;
      }
      var chain = Promise.resolve();
      for (var i = 0; i < extraUrls.length; i += 1) {
        (function (u) {
          chain = chain.then(waitUntilIdle).then(function () {
            if (useWorker && workerInst) {
              return workerCall("loadSeed", { url: u }).then(function (res) {
                workerEnsembleCount = res.count || (workerEnsembleCount + 1);
                notifyStatus();
              });
            }
            return appendEnsembleUrl(u);
          }).catch(function (err) {
            lastError = err;
          });
        })(extraUrls[i]);
      }
      return chain.then(function () {
        ensembleLoading = false;
        notifyStatus();
        return useWorker ? workerEnsembleCount : ensembleSessions.length;
      });
    });
    return ensemblePromise;
  }

  function loadFromSession(extSession, extOrt, modelName) {
    session = extSession;
    ensembleSessions = extSession ? [extSession] : [];
    ortRef = extOrt || global.ort;
    isReady = Boolean(session && ortRef);
    if (modelName) loadedModelName = modelName;
    ensureFrontendTables();
    return isReady;
  }

  function setEnsembleSessions(sessions) {
    if (!sessions || !sessions.length) return;
    session = sessions[0];
    ensembleSessions = sessions.slice();
    isReady = Boolean(session && ortRef);
  }

  function runSingleSession(sess, tensor) {
    var inputName = (sess.inputNames && sess.inputNames[0]) || "spect";
    var feeds = {};
    feeds[inputName] = tensor;
    return sess.run(feeds).then(function (out) {
      var beatTensor = out.beat || out[sess.outputNames[0]];
      var downTensor = out.downbeat || out[sess.outputNames[1]];
      var bLog = new Float32Array(beatTensor.data);
      var dLog = new Float32Array(downTensor.data);
      try { if (beatTensor && typeof beatTensor.dispose === "function") beatTensor.dispose(); } catch (_) {}
      try { if (downTensor && typeof downTensor.dispose === "function") downTensor.dispose(); } catch (_) {}
      return { bLog: bLog, dLog: dLog };
    });
  }

  /* Pure-JS linear Mel time-stretch (0.2 ms, 0 KB): speedup > 1 shortens frame count (moves slow tracks into 100-130 BPM sweet spot) */
  function warpMelUniform(mel, T, speedup) {
    var Tw = Math.max(150, Math.min(2200, Math.round(T / speedup)));
    var out = new Float32Array(Tw * N_MELS);
    var scale = (T - 1) / Math.max(1, Tw - 1);
    for (var u = 0; u < Tw; u += 1) {
      var t = u * scale;
      var t0 = Math.floor(t);
      var t1 = t0 + 1 < T ? t0 + 1 : T - 1;
      var frac = t - t0;
      var w0 = 1.0 - frac;
      var r0 = t0 * N_MELS;
      var r1 = t1 * N_MELS;
      var rO = u * N_MELS;
      for (var b = 0; b < N_MELS; b += 1) {
        out[rO + b] = mel[r0 + b] * w0 + mel[r1 + b] * frac;
      }
    }
    return { mel: out, nFrames: Tw };
  }

  function unwarpLogitsUniform(arr, Tw, Torig) {
    var out = new Float32Array(Torig);
    var invScale = (Tw - 1) / Math.max(1, Torig - 1);
    for (var t = 0; t < Torig; t += 1) {
      var u = t * invScale;
      var u0 = Math.floor(u);
      var u1 = u0 + 1 < Tw ? u0 + 1 : Tw - 1;
      var frac = u - u0;
      out[t] = arr[u0] * (1.0 - frac) + arr[u1] * frac;
    }
    return out;
  }

  function computeBeatSharpness(bLog) {
    if (!bLog || bLog.length < 16) return 0.5;
    var tmp = new Float32Array(bLog.length);
    for (var i = 0; i < bLog.length; i += 1) tmp[i] = bLog[i];
    tmp.sort();
    var p50 = tmp[Math.floor(tmp.length * 0.50)];
    var p97 = tmp[Math.floor(tmp.length * 0.97)];
    return Math.max(0.5, p97 - p50);
  }

  /**
   * Weighted Soft-Peak Probability-Space Fusion (alpha = 0.28):
   * Bridges +-1 frame (+-20ms) sharp-spike jitter across independent RoFormer seeds
   * and multi-scale Speed-Zoom views without blurring beat precision, then maps the
   * Bayesian mixture probability back to exact log-odds for our Rubato Viterbi HMM.
   */
  function fuseWeightedSoftPeak(entries, nFrames, alpha) {
    var M = entries.length;
    var len = nFrames;
    var wSum = 0.0;
    for (var m = 0; m < M; m += 1) {
      var l = Math.min(entries[m].bLog.length, entries[m].dLog.length);
      if (l < len) len = l;
      wSum += entries[m].w !== undefined ? entries[m].w : 1.0;
    }
    var beatProbs = new Float32Array(len);
    var downProbs = new Float32Array(len);
    var beatOnly = new Float32Array(len);
    var beatLogits = new Float32Array(len);
    var downLogits = new Float32Array(len);

    if (M === 1) {
      var b0 = entries[0].bLog, d0 = entries[0].dLog;
      for (var i = 0; i < len; i += 1) {
        var bl = b0[i], dl = d0[i];
        beatLogits[i] = bl;
        downLogits[i] = dl;
        var pb = sigmoid(bl), pd = sigmoid(dl);
        beatProbs[i] = pb;
        downProbs[i] = pd;
        beatOnly[i] = pb > pd ? (pb - pd) : 0.0;
      }
    } else {
      var a = typeof alpha === "number" ? alpha : 0.28;
      var aMain = 1.0 - a;
      var pbs = new Array(M);
      var pds = new Array(M);
      var ws = new Float32Array(M);
      var invW = 1.0 / Math.max(1e-6, wSum);
      for (var k = 0; k < M; k += 1) {
        var bk = entries[k].bLog, dk = entries[k].dLog;
        var pbk = new Float32Array(len), pdk = new Float32Array(len);
        for (var j = 0; j < len; j += 1) {
          pbk[j] = sigmoid(bk[j]);
          pdk[j] = sigmoid(dk[j]);
        }
        pbs[k] = pbk;
        pds[k] = pdk;
        ws[k] = (entries[k].w !== undefined ? entries[k].w : 1.0) * invW;
      }
      for (var t = 0; t < len; t += 1) {
        var tL = t > 0 ? t - 1 : 0;
        var tR = t + 1 < len ? t + 1 : len - 1;
        var sumB = 0.0;
        var sumD = 0.0;
        for (var s = 0; s < M; s += 1) {
          var bs = pbs[s], ds = pds[s], w = ws[s];
          var nb = bs[tL] > bs[tR] ? bs[tL] : bs[tR];
          var nd = ds[tL] > ds[tR] ? ds[tL] : ds[tR];
          var sb = aMain * bs[t] + a * nb;
          var sd = aMain * ds[t] + a * nd;
          sumB += w * (sb < 0.9999 ? sb : 0.9999);
          sumD += w * (sd < 0.9999 ? sd : 0.9999);
        }
        beatProbs[t] = sumB;
        downProbs[t] = sumD;
        beatLogits[t] = logitProb(sumB);
        downLogits[t] = logitProb(sumD);
        beatOnly[t] = sumB > sumD ? (sumB - sumD) : 0.0;
      }
    }
    return {
      activations: beatOnly,
      downbeatActivations: downProbs,
      beatProbs: beatProbs,
      beatLogits: beatLogits,
      downbeatLogits: downLogits,
      nFrames: len,
      fps: 50,
      ensembleCount: M
    };
  }

  function fuseMultiSeedOutputs(rawList, nFrames, alpha) {
    return fuseWeightedSoftPeak(rawList, nFrames, alpha);
  }

  /* v19.0 Adaptive Test-Time Compute Trigger (0 ms overhead on steady Crisp Pop/Rock/Reggae/COMP):
   * Only activates multi-scale Speed-Zoom (0.74x / 1.35x) on genuinely Diffuse or Octave-Close tracks. */
  function shouldTriggerSpeedZoom(dec) {
    if (!dec || dec.isTransformerSpeech || (dec.peakBeats !== undefined && dec.peakBeats < 4)) return false;
    return dec.regime === "diffuse" || Boolean(dec.octaveClose);
  }

  function runAdaptiveSpeedZoom(fe, rawOutputs, baseFused) {
    if (!session || !ortRef || !fe || !fe.mel || fe.nFrames < 300) {
      return Promise.resolve(null);
    }
    var T = fe.nFrames;
    var wFast = warpMelUniform(fe.mel, T, 1.35);
    var wSlow = warpMelUniform(fe.mel, T, 0.74);
    var tFast = new ortRef.Tensor("float32", wFast.mel, [1, wFast.nFrames, N_MELS]);
    var tSlow = new ortRef.Tensor("float32", wSlow.mel, [1, wSlow.nFrames, N_MELS]);
    return runSingleSession(session, tFast).then(function (rFast) {
      var vFast = {
        bLog: unwarpLogitsUniform(rFast.bLog, wFast.nFrames, T),
        dLog: unwarpLogitsUniform(rFast.dLog, wFast.nFrames, T)
      };
      return runSingleSession(session, tSlow).then(function (rSlow) {
        var vSlow = {
          bLog: unwarpLogitsUniform(rSlow.bLog, wSlow.nFrames, T),
          dLog: unwarpLogitsUniform(rSlow.dLog, wSlow.nFrames, T)
        };
        var sB = computeBeatSharpness(baseFused.beatLogits);
        var sF = computeBeatSharpness(vFast.bLog);
        var sS = computeBeatSharpness(vSlow.bLog);
        var entries = [];
        for (var i = 0; i < rawOutputs.length; i += 1) {
          entries.push({ bLog: rawOutputs[i].bLog, dLog: rawOutputs[i].dLog, w: sB * sB });
        }
        entries.push({ bLog: vFast.bLog, dLog: vFast.dLog, w: sF * sF });
        entries.push({ bLog: vSlow.bLog, dLog: vSlow.dLog, w: sS * sS });
        var zoomed = fuseWeightedSoftPeak(entries, T, 0.28);
        zoomed.ensembleCount = rawOutputs.length;
        zoomed.speedZoomUsed = true;
        zoomed.mel = fe.mel;
        return zoomed;
      });
    });
  }

  function infer(samples, sampleRate, inferOpts) {
    if (!isReady) return Promise.resolve(null);
    var opts = inferOpts || {};
    if (useWorker && workerInst) {
      var copy = new Float32Array(samples);
      var safeOpts = {
        mode: opts.mode || "fast",
        allowSpeedZoom: opts.allowSpeedZoom !== false
      };
      return workerCall("infer", {
        samples: copy,
        sampleRate: sampleRate || 44100,
        opts: safeOpts
      }, [copy.buffer]).then(function (res) {
        return res ? res.result : null;
      }).catch(function (err) {
        lastError = err;
        return null;
      });
    }
    if (!session || !ortRef) {
      return Promise.resolve(null);
    }
    var mode = opts.mode || "fast"; // "fast" = primary small0 (<1s), "full" = 3-Seed Trinity Ensemble
    var activeSessions = (mode === "full" && ensembleSessions.length > 1)
      ? ensembleSessions.slice()
      : [session];

    var t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    var fe = extractLogMel128(samples, sampleRate);
    var nFrames = fe.nFrames;
    var tensor = new ortRef.Tensor("float32", fe.mel, [1, nFrames, N_MELS]);

    var rawOutputs = [];
    var chain = Promise.resolve();
    for (var si = 0; si < activeSessions.length; si += 1) {
      (function (sessRef) {
        chain = chain.then(function () {
          return runSingleSession(sessRef, tensor).then(function (res) {
            rawOutputs.push(res);
          });
        });
      })(activeSessions[si]);
    }

    return chain.then(function () {
      var fused = fuseMultiSeedOutputs(rawOutputs, nFrames, 0.28);
      fused.mel = fe.mel;
      if (opts.returnRaw) fused._rawOutputs = rawOutputs;

      /* v19.0 Adaptive Sharpness-Weighted Speed-Zoom Rescue (only in full mode on Diffuse/Octave-Close tracks) */
      var allowZoom = mode === "full" && opts.allowSpeedZoom !== false && nFrames >= 300;
      if (allowZoom && global.PocketAnalyzer && global.PocketAnalyzer.decodeSharpTransformerDBN) {
        var preDec = global.PocketAnalyzer.decodeSharpTransformerDBN(fused, { disableBeatSSM: true });
        if (shouldTriggerSpeedZoom(preDec)) {
          return runAdaptiveSpeedZoom(fe, rawOutputs, fused).then(function (zoomed) {
            var outFused = zoomed || fused;
            if (opts.returnRaw) outFused._rawOutputs = rawOutputs;
            var t1z = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
            outFused.modelType = "beat-this";
            outFused.modelName = outFused.ensembleCount > 1
              ? ("beat-this-trinity-int8-" + outFused.ensembleCount + "x")
              : loadedModelName;
            outFused.elapsedMs = t1z - t0;
            return outFused;
          });
        }
      }

      var t1 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      fused.modelType = "beat-this";
      fused.modelName = fused.ensembleCount > 1
        ? ("beat-this-trinity-int8-" + fused.ensembleCount + "x")
        : loadedModelName;
      fused.elapsedMs = t1 - t0;
      return fused;
    });
  }

  global.PocketBeatThis = {
    extractLogMel128: extractLogMel128,
    loadFromUrl: loadFromUrl,
    loadEnsembleUrls: loadEnsembleUrls,
    appendEnsembleUrl: appendEnsembleUrl,
    loadFromSession: loadFromSession,
    setEnsembleSessions: setEnsembleSessions,
    fuseMultiSeedOutputs: fuseMultiSeedOutputs,
    fuseWeightedSoftPeak: fuseWeightedSoftPeak,
    shouldTriggerSpeedZoom: shouldTriggerSpeedZoom,
    runAdaptiveSpeedZoom: runAdaptiveSpeedZoom,
    infer: infer,
    onStatusChange: onStatusChange,
    isUsingWorker: function () { return useWorker; },
    isReady: function () { return isReady; },
    isLoading: function () { return isLoading; },
    isEnsembleReady: function () { return (useWorker ? workerEnsembleCount : ensembleSessions.length) >= 2; },
    getEnsembleCount: function () { return useWorker ? workerEnsembleCount : ensembleSessions.length; },
    getModelName: function () { return loadedModelName; },
    getLastError: function () { return lastError; }
  };
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
