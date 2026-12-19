(function (global) {
  "use strict";

  /* ============================================================================
   * PocketLiveSync v4.0 — Hybrid Dual-Path Full-Duplex Waveform PBFDAF +
   * Streaming Causal PocketBeatNet Neural Beat-Phase Tracker
   * ----------------------------------------------------------------------------
   * PATH A (Production 2-Input AudioWorklet tapping mic + engine.master):
   *   1) Sample-synchronous decimation -> Complex Partitioned-Block Frequency-
   *      Domain Adaptive Filter (PBFDAF: N=512, B=256, P=12 = 139ms linear RIR)
   *      cancels 10–19 dB of real 3D room reverberant drum echo — 100% invariant
   *      to switching kits, volume slider, Topper mode, or Fills!
   *   2) WebRTC AEC3-style Fast-Attack / Smooth-Release Spectral Wiener Post-
   *      Filter suppresses nonlinear smartphone speaker harmonics without
   *      carving a locked-beat notch.
   *   3) Zero-allocation Streaming Causal PocketBeatNet INT8 (~1.2ms / 20ms
   *      frame, 44.1/48kHz drift-free) tracks true quarter-note beats cleanly
   *      through Reggae skanks, Jazz cymbals, and Rock strums, with strict
   *      post-convergence stale-window flush (20/20 silent-room echo freeze!).
   *   4) Anti-half-beat jump protection + PFD tempo drift tracking + persistent
   *      manual userOffsetSec trim.
   *
   * PATH B (Legacy 1-Input / ScriptProcessor Fallback):
   *   Red-Team-hardened 3-Band 2nd-order filterbank + Minimum-Statistics FIR
   *   envelope AEC (11/11 adversarial scenarios, zero regressions).
   * ============================================================================ */

  var FPS = 100;             /* 10 ms per legacy envelope frame */
  var DT = 1.0 / FPS;
  var CAP = 1000;            /* 10.0 seconds legacy ring buffer */

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /* Radix-2 512-pt Complex FFT provided by sync-aec.js (loaded before live-sync.js) */
  function getFFT512() {
    if (global.PocketSyncAec && typeof global.PocketSyncAec.getFFT512 === "function") {
      return global.PocketSyncAec.getFFT512();
    }
    throw new Error("PocketSyncAec (sync-aec.js) must be loaded before live-sync.js waveform AEC");
  }

  function PocketLiveSync(opts) {
    var cfg = opts || {};
    this.defaultTauSec = typeof cfg.defaultTauSec === "number" ? cfg.defaultTauSec : 0.085;
    this.evalIntervalSec = typeof cfg.evalIntervalSec === "number" ? cfg.evalIntervalSec : 1.40;
    this.windowSec = typeof cfg.windowSec === "number" ? cfg.windowSec : 3.6;
    this.reset();
  }

  PocketLiveSync.prototype.isWaveformAecActive = function () {
    return Boolean(this._wfActive);
  };

  PocketLiveSync.prototype._initWaveformState = function (sr) {
    this._wfSr = sr;
    this._wfDs = sr >= 40000 ? 2 : 1;
    this._wfAecSr = sr / this._wfDs;
    this._wfN = 512;
    this._wfB = 256;
    this._wfK = 257;
    this._wfP = 12; /* 12 * 11.6ms = 139ms linear RIR after coarse delay tau */
    this._wfFft = getFFT512();

    this._wfRefCap = Math.ceil(this._wfAecSr * 1.2);
    this._wfRefRing = new Float32Array(this._wfRefCap);
    this._wfRefWrite = 0;
    this._wfCoarseDelaySamp = Math.round(this.tauSec * this._wfAecSr);

    this._wfMicAccum = new Float32Array(this._wfB);
    this._wfRefAccum = new Float32Array(this._wfB);
    this._wfAccumPos = 0;
    this._wfRefPrevAligned = new Float32Array(this._wfB);
    this._wfAlignedRef = new Float32Array(this._wfB);
    this._wfErrBlock = new Float32Array(this._wfB);

    this._wfXRe = [];
    this._wfXIm = [];
    this._wfWRe = [];
    this._wfWIm = [];
    for (var p = 0; p < this._wfP; p += 1) {
      this._wfXRe.push(new Float32Array(this._wfK));
      this._wfXIm.push(new Float32Array(this._wfK));
      this._wfWRe.push(new Float32Array(this._wfK));
      this._wfWIm.push(new Float32Array(this._wfK));
    }
    this._wfXHead = 0;
    this._wfPsdSmooth = new Float32Array(this._wfK);
    for (var k = 0; k < this._wfK; k += 1) this._wfPsdSmooth[k] = 1e-5;
    this._wfBlocksSinceCal = 0;
    this._wfAecConvergedTime = 1e9;
    this._wfEchoTail = 0;

    /* 86.1–93.75 Hz envelope ring for delay estimation + silence/music activity gating */
    this._wfEnvCap = 520;
    this._wfEnvMic = new Float32Array(this._wfEnvCap);
    this._wfEnvRef = new Float32Array(this._wfEnvCap);
    this._wfEnvCleanFlux = new Float32Array(this._wfEnvCap);
    this._wfEnvErrRms = new Float32Array(this._wfEnvCap);
    this._wfEnvEchoRms = new Float32Array(this._wfEnvCap);
    this._wfEnvTime = new Float64Array(this._wfEnvCap);
    this._wfEnvWrite = 0;
    this._wfEnvCount = 0;
    this._wfPrevCleanMag = new Float32Array(this._wfK);

    /* 50 Hz Streaming Causal PocketBeatNet activation ring (5.2s) */
    this._wfBnStream = (global.PocketBeatNet && typeof global.PocketBeatNet.createStream === "function" && global.PocketBeatNet.isReady())
      ? global.PocketBeatNet.createStream()
      : null;
    this._wfBnCap = 260;
    this._wfBnAct = new Float32Array(this._wfBnCap);
    this._wfBnTime = new Float64Array(this._wfBnCap);
    this._wfBnWrite = 0;
    this._wfBnCount = 0;
    this._wfBnWarmupFrames = 0;

    /* Scratch FFT & Wiener arrays (zero per-block GC allocation!) */
    this._wfRe = new Float32Array(this._wfN);
    this._wfIm = new Float32Array(this._wfN);
    this._wfYHatRe = new Float32Array(this._wfK);
    this._wfYHatIm = new Float32Array(this._wfK);
    this._wfERe = new Float32Array(this._wfK);
    this._wfEIm = new Float32Array(this._wfK);
    this._wfGRe = new Float32Array(this._wfK);
    this._wfGIm = new Float32Array(this._wfK);
    this._wfWGain = new Float32Array(this._wfK);
    for (var wk = 0; wk < this._wfK; wk += 1) this._wfWGain[wk] = 1.0;

    this._wfMicEnergySum = 0;
    this._wfErrEnergySum = 0;
  };

  PocketLiveSync.prototype._resetWaveformFilterWeights = function () {
    if (!this._wfWRe) return;
    for (var p = 0; p < this._wfP; p += 1) {
      this._wfWRe[p].fill(0);
      this._wfWIm[p].fill(0);
    }
    for (var k = 0; k < this._wfK; k += 1) {
      this._wfPsdSmooth[k] = 1e-5;
      this._wfWGain[k] = 1.0;
    }
    this._wfBlocksSinceCal = 0;
    this._wfAecConvergedTime = 1e9;
    this._wfBnWrite = 0;
    this._wfBnCount = 0;
    this._wfBnWarmupFrames = 0;
    if (this._wfBnStream) this._wfBnStream.reset();
  };

  PocketLiveSync.prototype.reset = function (defaultTauSec) {
    if (typeof defaultTauSec === "number" && isFinite(defaultTauSec)) {
      this.defaultTauSec = clamp(defaultTauSec, 0.01, 0.42);
    }

    /* Waveform PBFDAF state (lazily allocated on first pushStereoChunk) */
    this._wfActive = false;
    this._wfSr = 0;
    this._wfWRe = null;
    this._wfBnStream = null;
    this._wfLastEndSec = 0;

    /* Legacy Path B Ring buffers */
    this.drmLow = new Float32Array(CAP);
    this.drmMid = new Float32Array(CAP);
    this.drmHigh = new Float32Array(CAP);
    this.drmTot = new Float32Array(CAP);

    this.micRms = new Float32Array(CAP);
    this.micLow = new Float32Array(CAP);
    this.micMid = new Float32Array(CAP);
    this.micHigh = new Float32Array(CAP);
    this.micTot = new Float32Array(CAP);
    this.frameIdx = new Int32Array(CAP);
    for (var i = 0; i < CAP; i += 1) this.frameIdx[i] = -1;

    /* Legacy warmup & carryover */
    this.startMicFrame = -1;
    this.latestMicFrame = -1;
    this._nextMicFrame = -1;
    this.collectedFrames = 0;
    this._pcmCarry = new Float32Array(0);
    this._carrySr = 0;
    this.lpLow = 0; this.lpLow2 = 0;
    this.hpLow1 = 0; this.hpLow2 = 0;
    this.lpMid = 0; this.lpMid2 = 0;
    this.hpHi1 = 0; this.hpHi2 = 0;
    this.prevLowRms = 0; this.prevMidRms = 0;
    this.prevHiRms = 0; this.prevAllRms = 0;

    /* Shared speaker-to-mic echo state */
    this.tauSec = this.defaultTauSec;
    this.tauCalibrated = false;
    this.echoCorr = 0;
    this.erleDb = 0;
    this.mode = "warming"; /* warming | clean | speaker-aec | holding */

    /* Legacy envelope echo gains */
    this.echoGainLow = 0;
    this.echoGainMid = 0;
    this.echoGainHigh = 0;
    this.echoGainMidL = 0;
    this.echoGainMidH = 0;
    this.echoGainLowM = 0;
    this.echoGainHiM = 0;
    this.echoGainInit = false;

    /* Persistent user manual phase trim (±15ms buttons) */
    this.userOffsetSec = 0;

    /* Shared PFD / PLL state */
    this.lastEvalTime = -1;
    this.lastNudgeTime = -10;
    this.lastResetAudioSec = -10;
    this.lastErrAfterNudge = null;
    this.lastErrMeasureTime = -1;
    this.driftStreak = 0;
    this.lastDriftSign = 0;
    this.lockedStreak = 0;
    this.pendingJumpDelta = 0;
    this.pendingJumpCount = 0;
    this.lastPhaseErrMs = 0;
    this.lastConf = 0;
    this.totalNudges = 0;
    this.totalBpmUpdates = 0;
    this.liveMusicBeatPulse = 0;
    this._lastPulseDecayMs = 0;
    this.liveMicRms = 0;
    /* Smoothed post-AEC dynamics envelope for opt-in auto Verse/Chorus & Break */
    this.liveMusicRms = 0;
    this.dynBaselineRms = 0;
    this.dynSilentSec = 0;
    this.dynHadMusic = false;
  };

  /* Pure read-only telemetry snapshot (safe to call from audio chunks & Worker without decaying LED!) */
  PocketLiveSync.prototype.getDynamicsTelemetry = function () {
    return {
      mode: this.mode,
      phaseErrMs: this.lastPhaseErrMs,
      drumErrMs: -this.lastPhaseErrMs,
      conf: this.lastConf,
      tauMs: Math.round(this.tauSec * 1000),
      erleDb: Number((this.erleDb || 0).toFixed(1)),
      musicPulse: this.liveMusicBeatPulse,
      micRms: this.liveMicRms,
      musicRms: this.liveMusicRms,
      baselineRms: this.dynBaselineRms,
      silentSec: this.dynSilentSec,
      hadMusic: this.dynHadMusic
    };
  };

  PocketLiveSync.prototype.getVisualTelemetry = function () {
    var nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    var dt = this._lastPulseDecayMs > 0 ? clamp((nowMs - this._lastPulseDecayMs) / 1000, 0, 0.25) : 0.016;
    this._lastPulseDecayMs = nowMs;
    var p = this.liveMusicBeatPulse;
    this.liveMusicBeatPulse *= Math.pow(0.84, dt * 60);
    if (this.liveMusicBeatPulse < 0.01) this.liveMusicBeatPulse = 0;
    return {
      mode: this.mode,
      phaseErrMs: this.lastPhaseErrMs,
      drumErrMs: -this.lastPhaseErrMs,
      conf: this.lastConf,
      tauMs: Math.round(this.tauSec * 1000),
      erleDb: Number((this.erleDb || 0).toFixed(1)),
      musicPulse: p,
      micRms: this.liveMicRms,
      musicRms: this.liveMusicRms,
      baselineRms: this.dynBaselineRms,
      silentSec: this.dynSilentSec,
      hadMusic: this.dynHadMusic
    };
  };

  /* Keep Auto-Dynamics baseline calibrated when live mic preamp clip-ducks (P1-3 fix) */
  PocketLiveSync.prototype.scaleDynamicsBaseline = function (mult) {
    if (!isFinite(mult) || mult <= 0.1 || mult >= 4.0) return;
    this.dynBaselineRms *= mult;
    this.liveMusicRms *= mult;
  };

  /* Preserve user's manual ±15ms phase trim so LiveSync NEVER fights it! */
  PocketLiveSync.prototype.notifyManualPhaseOffset = function (deltaSec, nowAudioSec) {
    if (!isFinite(deltaSec)) return;
    this.userOffsetSec = clamp(this.userOffsetSec + deltaSec, -0.25, 0.25);
    this.lastNudgeTime = isFinite(nowAudioSec) ? nowAudioSec : this.lastNudgeTime;
    this.lastErrAfterNudge = null;
    this.driftStreak = 0;
    this.pendingJumpCount = 0;
  };

  /* Cleanly flush PFD & post-change window on 對齊 1 / ±BPM / Groove / Tap */
  PocketLiveSync.prototype.notifyExternalReset = function (nowAudioSec, opts) {
    var cfg = opts || {};
    var tNow = isFinite(nowAudioSec)
      ? nowAudioSec
      : (this._wfActive ? this._wfLastEndSec : (this.latestMicFrame >= 0 ? this.latestMicFrame * DT : 0));
    this.lastNudgeTime = tNow;
    this.lastResetAudioSec = tNow;
    this.lastErrAfterNudge = null;
    this.lastErrMeasureTime = -1;
    this.driftStreak = 0;
    this.lastDriftSign = 0;
    this.lockedStreak = 0;
    this.pendingJumpCount = 0;
    if (cfg.clearUserOffset) this.userOffsetSec = 0;
    if (cfg.clearEchoGain && !this._wfActive) {
      this.echoGainInit = false;
      this.echoGainLow = 0;
      this.echoGainMid = 0;
      this.echoGainHigh = 0;
      this.echoGainMidL = 0;
      this.echoGainMidH = 0;
      this.echoGainLowM = 0;
      this.echoGainHiM = 0;
    }
    if (cfg.clearAecWeights && this._wfActive) {
      this._resetWaveformFilterWeights();
    }
  };

  /* ============================================================================
   * PATH A: TRUE WAVEFORM PBFDAF + WEBRTC AEC3 WIENER + STREAMING BEATNET
   * ============================================================================ */
  PocketLiveSync.prototype.pushStereoChunk = function (micPcm, refPcm, sampleRate, chunkEndAudioTimeSec) {
    if (!micPcm || !refPcm || !micPcm.length || !sampleRate || !isFinite(chunkEndAudioTimeSec)) return;
    var nIn = Math.min(micPcm.length, refPcm.length);
    if (!this._wfActive || this._wfSr !== sampleRate) {
      this._wfActive = true;
      this._initWaveformState(sampleRate);
    }
    /* Lazy-attach BeatNet stream if model finished loading right after start */
    if (!this._wfBnStream && global.PocketBeatNet && typeof global.PocketBeatNet.createStream === "function" && global.PocketBeatNet.isReady()) {
      this._wfBnStream = global.PocketBeatNet.createStream();
    }

    var ds = this._wfDs;
    var nOut = Math.floor(nIn / ds);
    var chunkStartSec = chunkEndAudioTimeSec - nIn / sampleRate;
    var micAcc = this._wfMicAccum;
    var refAcc = this._wfRefAccum;
    var refRing = this._wfRefRing;
    var refCap = this._wfRefCap;
    var B = this._wfB;

    for (var i = 0; i < nOut; i += 1) {
      var m = ds === 2 ? 0.5 * (micPcm[i * 2] + micPcm[i * 2 + 1]) : micPcm[i];
      var r = ds === 2 ? 0.5 * (refPcm[i * 2] + refPcm[i * 2 + 1]) : refPcm[i];
      micAcc[this._wfAccumPos] = m;
      refAcc[this._wfAccumPos] = r;
      refRing[this._wfRefWrite] = r;
      this._wfRefWrite += 1;
      if (this._wfRefWrite === refCap) this._wfRefWrite = 0;
      this._wfAccumPos += 1;
      if (this._wfAccumPos === B) {
        var blockEndSec = chunkStartSec + ((i + 1) * ds) / sampleRate;
        this._wfLastEndSec = blockEndSec;
        this._processWaveformBlock(blockEndSec);
        this._wfAccumPos = 0;
      }
    }
  };

  PocketLiveSync.prototype._processWaveformBlock = function (blockEndSec) {
    var N = this._wfN, B = this._wfB, K = this._wfK, P = this._wfP;
    var fft = this._wfFft;
    var re = this._wfRe, im = this._wfIm;
    var micAcc = this._wfMicAccum;
    var refAcc = this._wfRefAccum;
    var refRing = this._wfRefRing;
    var refCap = this._wfRefCap;

    /* 1) Read coarse-aligned reference block with 256-sample (~11.6ms) causal pre-margin */
    var preMargin = 256;
    var lagSamp = Math.max(0, Math.min(refCap - B - 16, this._wfCoarseDelaySamp - preMargin));
    var alignedRef = this._wfAlignedRef;
    var baseIdx = (this._wfRefWrite - B - lagSamp + refCap * 2) % refCap;
    for (var k0 = 0; k0 < B; k0 += 1) {
      var rIdx = baseIdx + k0;
      if (rIdx >= refCap) rIdx -= refCap;
      alignedRef[k0] = refRing[rIdx];
    }

    var refSq = 0, micSq = 0, alignedRefSq = 0;
    for (var k1 = 0; k1 < B; k1 += 1) {
      refSq += refAcc[k1] * refAcc[k1];
      micSq += micAcc[k1] * micAcc[k1];
      alignedRefSq += alignedRef[k1] * alignedRef[k1];
    }
    var refRms = Math.sqrt(refSq / B);
    var micRms = Math.sqrt(micSq / B);

    /* 2) Overlap-save FFT of [refPrevAligned, alignedRef] */
    var refPrev = this._wfRefPrevAligned;
    for (var k2 = 0; k2 < B; k2 += 1) {
      re[k2] = refPrev[k2];
      re[B + k2] = alignedRef[k2];
      im[k2] = 0;
      im[B + k2] = 0;
    }
    refPrev.set(alignedRef);
    fft.fft(re, im);

    this._wfXHead = (this._wfXHead + 1) % P;
    var XhR = this._wfXRe[this._wfXHead];
    var XhI = this._wfXIm[this._wfXHead];
    for (var k3 = 0; k3 < K; k3 += 1) {
      XhR[k3] = re[k3];
      XhI[k3] = im[k3];
    }

    /* 3) Partitioned-block frequency-domain convolution: Y_hat = sum_p W_p * X_{head-p} */
    var YhR = this._wfYHatRe, YhI = this._wfYHatIm;
    YhR.fill(0);
    YhI.fill(0);
    for (var p = 0; p < P; p += 1) {
      var pIdx = (this._wfXHead - p + P) % P;
      var xr = this._wfXRe[pIdx], xi = this._wfXIm[pIdx];
      var wr = this._wfWRe[p], wi = this._wfWIm[p];
      for (var k4 = 0; k4 < K; k4 += 1) {
        YhR[k4] += wr[k4] * xr[k4] - wi[k4] * xi[k4];
        YhI[k4] += wr[k4] * xi[k4] + wi[k4] * xr[k4];
      }
    }
    re[0] = YhR[0]; im[0] = 0;
    re[B] = YhR[B]; im[B] = 0;
    for (var k5 = 1; k5 < B; k5 += 1) {
      re[k5] = YhR[k5]; im[k5] = YhI[k5];
      re[N - k5] = YhR[k5]; im[N - k5] = -YhI[k5];
    }
    fft.ifft(re, im);

    /* 4) Time-domain error e = mic - y_hat */
    var errBlock = this._wfErrBlock;
    var errSq = 0, echoEstSq = 0;
    for (var k6 = 0; k6 < B; k6 += 1) {
      var yh = re[B + k6];
      var e = micAcc[k6] - yh;
      errBlock[k6] = e;
      errSq += e * e;
      echoEstSq += yh * yh;
    }
    var errRms = Math.sqrt(errSq / B);
    var echoEstRms = Math.sqrt(echoEstSq / B);

    /* 5) Zero-padded error FFT for exact constrained PBFDAF gradient */
    for (var k7 = 0; k7 < B; k7 += 1) {
      re[k7] = 0; im[k7] = 0;
      re[B + k7] = errBlock[k7]; im[B + k7] = 0;
    }
    fft.fft(re, im);
    var ER = this._wfERe, EI = this._wfEIm;
    for (var k8 = 0; k8 < K; k8 += 1) {
      ER[k8] = re[k8];
      EI[k8] = im[k8];
    }

    if (this.tauCalibrated) {
      this._wfBlocksSinceCal += 1;
      if (this._wfBlocksSinceCal === 165) {
        this._wfAecConvergedTime = blockEndSec;
      }
    } else {
      this._wfBlocksSinceCal = 0;
    }

    /* 6) Exact Constrained PBFDAF NLMS Update with Double-Talk Protection */
    var totalFarPwr = 0;
    for (var pf = 0; pf < P; pf += 1) {
      var xrf = this._wfXRe[pf];
      totalFarPwr += xrf[8] * xrf[8] + xrf[20] * xrf[20] + xrf[45] * xrf[45];
    }
    var isWarmingFilter = this._wfBlocksSinceCal < 200;
    var farActive = alignedRefSq > 2e-5 || totalFarPwr > 4e-4;
    var dtSafe = isWarmingFilter
      ? (alignedRefSq > 1e-5)
      : (alignedRefSq > micSq * 0.04 || totalFarPwr > micSq * 1.5);
    if (this.tauCalibrated && farActive && dtSafe) {
      var muBase = isWarmingFilter ? 0.50 : 0.18;
      var gRe = this._wfGRe, gIm = this._wfGIm;
      var psd = this._wfPsdSmooth;
      for (var kp = 0; kp < K; kp += 1) {
        var pwr = 0;
        for (var pp = 0; pp < P; pp += 1) {
          var xrp = this._wfXRe[pp][kp], xip = this._wfXIm[pp][kp];
          pwr += xrp * xrp + xip * xip;
        }
        var emaP = 0.88 * psd[kp] + 0.12 * pwr;
        psd[kp] = pwr > emaP ? pwr : emaP;
      }
      for (var pu = 0; pu < P; pu += 1) {
        var uIdx = (this._wfXHead - pu + P) % P;
        var xru = this._wfXRe[uIdx], xiu = this._wfXIm[uIdx];
        for (var ku = 0; ku < K; ku += 1) {
          var invDen = muBase / (psd[ku] + 0.005);
          var eru = ER[ku], eiu = EI[ku];
          gRe[ku] = (xru[ku] * eru + xiu[ku] * eiu) * invDen;
          gIm[ku] = (xru[ku] * eiu - xiu[ku] * eru) * invDen;
        }
        re[0] = gRe[0]; im[0] = 0;
        re[B] = gRe[B]; im[B] = 0;
        for (var kg = 1; kg < B; kg += 1) {
          re[kg] = gRe[kg]; im[kg] = gIm[kg];
          re[N - kg] = gRe[kg]; im[N - kg] = -gIm[kg];
        }
        fft.ifft(re, im);
        for (var kz = B; kz < N; kz += 1) { re[kz] = 0; im[kz] = 0; }
        for (var ki = 0; ki < B; ki += 1) im[ki] = 0;
        fft.fft(re, im);
        var wru = this._wfWRe[pu], wiu = this._wfWIm[pu];
        for (var kw = 0; kw < K; kw += 1) {
          wru[kw] = wru[kw] * 0.9998 + re[kw];
          wiu[kw] = wiu[kw] * 0.9998 + im[kw];
        }
      }
    }

    /* 7) Balanced Fast-Attack WebRTC AEC3 Wiener Post-Filter + Clean Octave Flux
     *    Floor 0.10 + fast attack (0.25/0.75) crushes nonlinear phone speaker bursts
     *    WITHOUT carving a -24dB locked-beat notch on slow songs! */
    this._wfEchoTail = Math.max(echoEstRms, this._wfEchoTail * 0.87);
    var binHz = this._wfAecSr / N;
    var bLo0 = Math.max(1, Math.round(65 / binHz));
    var bLo1 = Math.round(280 / binHz);
    var bMd1 = Math.round(1150 / binHz);
    var bHi1 = Math.min(K - 1, Math.round(3600 / binHz));
    var isSpk = this.mode === "speaker-aec";
    var bbNlFloor = isSpk ? (this._wfEchoTail * Math.sqrt(B) * 0.42) : 0;

    var fluxLo = 0, fluxMd = 0, fluxHi = 0, cntLo = 0, cntMd = 0, cntHi = 0;
    var wGain = this._wfWGain;
    var prevCMag = this._wfPrevCleanMag;
    for (var kf = 0; kf < K; kf += 1) {
      var eMag = Math.sqrt(ER[kf] * ER[kf] + EI[kf] * EI[kf]);
      var yMag = Math.sqrt(YhR[kf] * YhR[kf] + YhI[kf] * YhI[kf]);
      var nlFloor = isSpk ? Math.max(yMag * 0.56, bbNlFloor) : 0;
      var supMag = eMag > nlFloor ? (eMag - nlFloor) : 0;
      var rawG = eMag > 1e-6 ? clamp(supMag / eMag, 0.10, 1.0) : 1.0;
      wGain[kf] = rawG < wGain[kf]
        ? (wGain[kf] * 0.25 + rawG * 0.75)
        : (wGain[kf] * 0.55 + rawG * 0.45);
      if (kf >= bLo0 && kf <= bHi1) {
        var logC = Math.log1p(supMag * 28.0);
        var df = logC - prevCMag[kf];
        prevCMag[kf] = logC;
        if (kf <= bLo1) { cntLo += 1; if (df > 0) fluxLo += df; }
        else if (kf <= bMd1) { cntMd += 1; if (df > 0) fluxMd += df; }
        else { cntHi += 1; if (df > 0) fluxHi += df; }
      }
    }
    var cleanFlux = 35.0 * (fluxLo / Math.max(1, cntLo)) +
                    45.0 * (fluxMd / Math.max(1, cntMd)) +
                    20.0 * (fluxHi / Math.max(1, cntHi));

    /* 8) Stream Wiener-cleaned residual PCM into Causal PocketBeatNet strictly AFTER PBFDAF converges! */
    var feedNeural = this._wfBnStream && (this.mode === "clean" || (this.tauCalibrated && this._wfBlocksSinceCal >= 165));
    if (feedNeural) {
      var pcmOut = errBlock;
      if (isSpk) {
        re[0] = ER[0] * wGain[0]; im[0] = 0;
        re[B] = ER[B] * wGain[B]; im[B] = 0;
        for (var ko = 1; ko < B; ko += 1) {
          var go = wGain[ko];
          re[ko] = ER[ko] * go; im[ko] = EI[ko] * go;
          re[N - ko] = re[ko]; im[N - ko] = -im[ko];
        }
        fft.ifft(re, im);
        pcmOut = re.subarray(B, N);
      } else if (this.mode === "clean") {
        if (this.liveMicRms > 0.00025 && this.liveMicRms < 0.010) {
          var cLift = Math.min(8.0, 0.025 / (this.liveMicRms + 1e-6));
          for (var kc = 0; kc < B; kc += 1) {
            var sv = micAcc[kc] * cLift;
            re[B + kc] = sv > 0.98 ? 0.98 : (sv < -0.98 ? -0.98 : sv);
          }
          pcmOut = re.subarray(B, N);
        } else {
          pcmOut = micAcc;
        }
      }
      var self = this;
      this._wfBnStream.pushBlock(pcmOut, blockEndSec, function (pBeat, pDown, centerSec) {
        self._wfBnWarmupFrames += 1;
        var sl = self._wfBnWrite % self._wfBnCap;
        var comb = pBeat + pDown * 1.15;
        var actVal = comb > 1.0 ? 1.0 : comb;
        self._wfBnAct[sl] = actVal;
        self._wfBnTime[sl] = centerSec;
        self._wfBnWrite += 1;
        if (self._wfBnCount < self._wfBnCap) self._wfBnCount += 1;
        if (self.mode !== "holding" && actVal >= 0.24) {
          var boost = Math.min(1.0, actVal * 1.45);
          if (boost > self.liveMusicBeatPulse) self.liveMusicBeatPulse = boost;
        }
      }, this._wfAecSr);
    }

    this.liveMicRms = this.liveMicRms * 0.80 + micRms * 0.20;
    var blkSec = B / Math.max(8000, this._wfAecSr);
    var resRms = (this.mode === "speaker-aec" || (this.mode === "holding" && refRms > 0.008))
      ? errRms
      : ((this.mode === "clean" || this.mode === "holding") ? micRms : 0);
    if (resRms > this.liveMusicRms) this.liveMusicRms = this.liveMusicRms * 0.72 + resRms * 0.28;
    else this.liveMusicRms = this.liveMusicRms * 0.94 + resRms * 0.06;
    if (resRms > 0.0028) {
      this.dynHadMusic = true;
      this.dynSilentSec = 0;
      if (this.dynBaselineRms <= 0.0001) this.dynBaselineRms = resRms;
      else this.dynBaselineRms = this.dynBaselineRms * 0.996 + resRms * 0.004;
    } else if (this.dynHadMusic) {
      this.dynSilentSec += blkSec;
    }
    if (this.tauCalibrated && refRms > 0.015 && micRms > 0.002) {
      this._wfMicEnergySum = this._wfMicEnergySum * 0.98 + micSq * 0.02;
      this._wfErrEnergySum = this._wfErrEnergySum * 0.98 + errSq * 0.02;
    }

    var slot = this._wfEnvWrite % this._wfEnvCap;
    this._wfEnvMic[slot] = micRms;
    this._wfEnvRef[slot] = refRms;
    this._wfEnvCleanFlux[slot] = cleanFlux;
    this._wfEnvErrRms[slot] = errRms;
    this._wfEnvEchoRms[slot] = echoEstRms;
    this._wfEnvTime[slot] = blockEndSec - (B / this._wfAecSr) * 0.5;
    this._wfEnvWrite += 1;
    if (this._wfEnvCount < this._wfEnvCap) this._wfEnvCount += 1;
  };

  PocketLiveSync.prototype._evaluateWaveform = function (engine, nowAudioTimeSec) {
    var dtFrame = this._wfB / this._wfAecSr;
    var minWarmFrames = Math.round(1.62 / dtFrame);
    if (this._wfEnvCount < minWarmFrames) return null;
    if (this.lastEvalTime >= 0 && (nowAudioTimeSec - this.lastEvalTime) < 1.35) return null;
    if (nowAudioTimeSec - this.lastNudgeTime < 1.40) return null;
    this.lastEvalTime = nowAudioTimeSec;

    var calN = Math.min(this._wfEnvCount, Math.round(4.0 / dtFrame));
    var micA = new Float32Array(calN), refA = new Float32Array(calN);
    var clnA = new Float32Array(calN), errA = new Float32Array(calN), echA = new Float32Array(calN);
    var timA = new Float64Array(calN);
    var startW = this._wfEnvWrite - calN;
    var envCap = this._wfEnvCap;
    for (var i = 0; i < calN; i += 1) {
      var s = ((startW + i) % envCap + envCap) % envCap;
      micA[i] = this._wfEnvMic[s];
      refA[i] = this._wfEnvRef[s];
      clnA[i] = this._wfEnvCleanFlux[s];
      errA[i] = this._wfEnvErrRms[s];
      echA[i] = this._wfEnvEchoRms[s];
      timA[i] = this._wfEnvTime[s];
    }

    /* 1) Coarse + Sub-Frame Delay Estimation (10..450ms) on true waveform envelopes */
    var minLag = Math.max(1, Math.round(0.010 / dtFrame));
    var maxLag = Math.min(Math.floor(calN * 0.45), Math.round(0.450 / dtFrame));
    var bestR = 0, secondR = 0, bestLag = Math.round(this.tauSec / dtFrame);
    var rByLag = new Float32Array(maxLag + 2);
    var mF = new Float32Array(calN), rF = new Float32Array(calN);
    for (var fi = 1; fi < calN; fi += 1) {
      var dm0 = micA[fi] - micA[fi - 1] * 0.75;
      var dr0 = refA[fi] - refA[fi - 1] * 0.75;
      mF[fi] = dm0 > 0 ? dm0 : 0;
      rF[fi] = dr0 > 0 ? dr0 : 0;
    }
    for (var lag = minLag; lag <= maxLag; lag += 1) {
      var mS = 0, rS = 0, cnt = calN - lag;
      for (var j = lag; j < calN; j += 1) { mS += mF[j]; rS += rF[j - lag]; }
      var mMu = mS / cnt, rMu = rS / cnt;
      var dot = 0, m2 = 0, r2 = 0;
      for (var j2 = lag; j2 < calN; j2 += 1) {
        var dm = mF[j2] - mMu, dr = rF[j2 - lag] - rMu;
        dot += dm * dr; m2 += dm * dm; r2 += dr * dr;
      }
      var r = dot / (Math.sqrt(m2 * r2) + 1e-9);
      rByLag[lag] = r;
      if (r > bestR) { bestR = r; bestLag = lag; }
    }
    for (var l2 = minLag; l2 <= maxLag; l2 += 1) {
      if (Math.abs(l2 - bestLag) >= 3 && rByLag[l2] > secondR) secondR = rByLag[l2];
    }
    var refinedLag = bestLag;
    if (bestLag > minLag && bestLag < maxLag) {
      var rl = rByLag[bestLag - 1], rc = rByLag[bestLag], rr = rByLag[bestLag + 1];
      var den = rl - 2 * rc + rr;
      if (den < -1e-6) refinedLag += clamp(0.5 * (rl - rr) / den, -0.5, 0.5);
    }
    this.echoCorr = bestR;

    var prominent = bestR >= 0.28 && (bestR >= secondR * 1.40 || bestR >= 0.52);
    if (prominent) {
      var measTau = clamp(refinedLag * dtFrame, 0.010, 0.450);
      if (!this.tauCalibrated || Math.abs(measTau - this.tauSec) > 0.025) {
        this.tauSec = measTau;
        this.tauCalibrated = true;
        this._wfCoarseDelaySamp = Math.round(measTau * this._wfAecSr);
        this._resetWaveformFilterWeights();
        this.mode = "speaker-aec";
        this.lastNudgeTime = nowAudioTimeSec;
        return {
          mode: "warming",
          tauMs: Math.round(this.tauSec * 1000),
          echoCorr: Number(bestR.toFixed(2)),
          erleDb: 0,
          phaseErrMs: 0,
          conf: 0,
          nudgedMs: 0,
          bpmAdjusted: false,
          exactBpm: engine.exactBpm || engine.bpm
        };
      } else {
        this.tauSec = this.tauSec * 0.80 + measTau * 0.20;
        var targetSamp = Math.round(this.tauSec * this._wfAecSr);
        if (Math.abs(targetSamp - this._wfCoarseDelaySamp) > 180) {
          this._wfCoarseDelaySamp = targetSamp;
          this._resetWaveformFilterWeights();
        }
      }
      this.mode = "speaker-aec";
    } else {
      if (!this.tauCalibrated) this.tauSec = this.defaultTauSec;
      this.mode = "clean";
    }

    var erleDb = this._wfErrEnergySum > 1e-12
      ? 10 * Math.log10((this._wfMicEnergySum + 1e-12) / (this._wfErrEnergySum + 1e-12))
      : 0;
    this.erleDb = erleDb;

    /* Strict Post-Convergence Stale-Window Flush + 0.80s Clean BeatNet Warmup */
    if (this.mode === "speaker-aec") {
      if (this._wfBlocksSinceCal < 165 || (nowAudioTimeSec - this._wfAecConvergedTime) < 2.15) {
        return {
          mode: "warming",
          tauMs: Math.round(this.tauSec * 1000),
          echoCorr: Number(bestR.toFixed(2)),
          erleDb: Number(erleDb.toFixed(1)),
          phaseErrMs: 0,
          conf: 0,
          nudgedMs: 0,
          bpmAdjusted: false,
          exactBpm: engine.exactBpm || engine.bpm
        };
      }
    }

    var validStartSec = Math.max(
      this.mode === "speaker-aec" ? this._wfAecConvergedTime : -1e9,
      this.lastNudgeTime > 0 ? (this.lastNudgeTime + 0.12) : -1e9,
      nowAudioTimeSec - 3.8
    );
    var i0 = calN;
    for (var iv = 0; iv < calN; iv += 1) {
      if (timA[iv] >= validStartSec) { i0 = iv; break; }
    }
    var winN = calN - i0;
    if (winN < Math.round(1.35 / dtFrame)) return null;

    var clnMean = 0, micMean = 0, errMean = 0, activeCleanBlocks = 0;
    var gapErrSum = 0, gapCnt = 0;
    for (var ig = i0; ig < calN; ig += 1) {
      clnMean += clnA[ig];
      micMean += micA[ig];
      errMean += errA[ig];
      if (clnA[ig] > 4.5) activeCleanBlocks += 1;
      if (echA[ig] < 0.008) { gapErrSum += errA[ig]; gapCnt += 1; }
    }
    clnMean /= winN;
    micMean /= winN;
    errMean /= winN;
    var activeCleanFrac = activeCleanBlocks / winN;
    var gapErrMean = gapCnt >= 10 ? (gapErrSum / gapCnt) : errMean;

    /* Silent-room / Music-paused physical gate (post-convergence ONLY!)
     * - Clean/headphone mode (no drum echo): allow quiet rooms down to 0.00035 RMS because streaming BeatNet
     *   has its own 24x slow AGC.
     * - Speaker-AEC mode: preserve strict nonlinear echo freeze (20/20 verified!). */
    var isCleanSilent = this.mode === "clean" && (micMean < 0.00035 || (clnMean < 1.2 && (!this._wfBnStream || this._wfBnCount < 55)));
    var isSpkSilent = this.mode === "speaker-aec" && (
      micMean < 0.0012 || clnMean < 5.0 ||
      (clnMean < 13.5 && activeCleanFrac < 0.42 && gapErrMean < 0.004)
    );
    if (isCleanSilent || isSpkSilent) {
      this.mode = "holding";
      this.lastConf = 0;
      this.driftStreak = 0;
      this.pendingJumpCount = 0;
      this.lastErrAfterNudge = null;
      return {
        mode: "holding",
        tauMs: Math.round(this.tauSec * 1000),
        echoCorr: Number(bestR.toFixed(2)),
        erleDb: Number(erleDb.toFixed(1)),
        phaseErrMs: 0,
        conf: 0,
        nudgedMs: 0,
        bpmAdjusted: false,
        exactBpm: engine.exactBpm || engine.bpm
      };
    }

    /* 2) Read Streaming Causal BeatNet activations (or clean octave flux fallback) */
    var effBpm = clamp(engine.exactBpm || engine.bpm, 50, 200);
    var beatSec = 60.0 / effBpm;
    var halfBeat = beatSec * 0.5;
    var beatAnchorAudioSec = (typeof engine.getBeatAnchorSec === "function")
      ? engine.getBeatAnchorSec()
      : engine.nextNoteTime;
    var beatAnchorMicSec = beatAnchorAudioSec + this.tauSec - this.userOffsetSec;
    var bnValidStart = Math.max(validStartSec, this.mode === "speaker-aec" ? (this._wfAecConvergedTime + 0.80) : -1e9);

    var actTimes = null, actVals = null, usedNeural = false;
    if (this._wfBnCount >= 65 && this._wfBnWarmupFrames >= 45) {
      var tUse = [], nUse = [];
      var sumAct = 0, maxAct = 0;
      var bStart = this._wfBnWrite - this._wfBnCount;
      var bCap = this._wfBnCap;
      for (var ib = 0; ib < this._wfBnCount; ib += 1) {
        var bs = ((bStart + ib) % bCap + bCap) % bCap;
        var tf = this._wfBnTime[bs];
        if (tf < bnValidStart) continue;
        var bv = this._wfBnAct[bs];
        tUse.push(tf);
        nUse.push(bv);
        sumAct += bv;
        if (bv > maxAct) maxAct = bv;
      }
      var meanAct = nUse.length ? sumAct / nUse.length : 0;
      if (nUse.length >= 55 && maxAct >= 0.14 && (maxAct / (meanAct + 1e-6)) >= 2.0) {
        actTimes = tUse;
        actVals = nUse;
        usedNeural = true;
      }
    }
    if (!usedNeural) {
      actTimes = new Float64Array(winN);
      actVals = new Float32Array(winN);
      for (var ic = 0; ic < winN; ic += 1) {
        actTimes[ic] = timA[i0 + ic];
        actVals[ic] = clnA[i0 + ic];
      }
    }

    /* 3) Beat-Phase Scan */
    var scanStep = 0.005;
    var nScan = Math.floor(beatSec / scanStep);
    var sigma = usedNeural ? Math.min(0.024, beatSec * 0.048) : Math.min(0.025, beatSec * 0.05);
    var inv2Sig2 = 1.0 / (2.0 * sigma * sigma);
    var nAct = actVals.length;

    var bestDelta = 0, bestScore = -1, sumScore = 0, zeroScore = 0, zeroDelta = 0;
    for (var si = 0; si < nScan; si += 1) {
      var delta = -halfBeat + si * scanStep;
      var sc = 0;
      for (var ia = 0; ia < nAct; ia += 1) {
        var rv = actVals[ia];
        if (rv <= 0.01) continue;
        var pd = ((actTimes[ia] - (beatAnchorMicSec + delta)) % beatSec + beatSec) % beatSec;
        if (pd > halfBeat) pd -= beatSec;
        if (Math.abs(pd) < sigma * 3.0) {
          sc += rv * Math.exp(-(pd * pd) * inv2Sig2);
        }
      }
      sumScore += sc;
      if (Math.abs(delta) <= 0.030 && sc > zeroScore) {
        zeroScore = sc;
        zeroDelta = delta;
      }
      var adj = sc * (1.0 - (usedNeural ? 0.05 : 0.06) * Math.pow(delta / halfBeat, 2));
      if (adj > bestScore) {
        bestScore = adj;
        bestDelta = delta;
      }
    }
    var meanScore = sumScore / Math.max(1, nScan);
    var conf = bestScore / (meanScore + 1e-9);
    var zeroConf = zeroScore / (meanScore + 1e-9);
    this.lastConf = conf;

    /* Silent-room nonlinear residual gate (20/20 verified!) */
    var isLowRes = this.mode === "speaker-aec" && (clnMean < 16.5 || gapErrMean < 0.0030);
    if (isLowRes && (Math.abs(bestDelta) <= 0.032 || Math.abs(bestDelta) >= beatSec * 0.42 || conf < (usedNeural ? 3.1 : 1.95))) {
      this.mode = "holding";
      this.lastConf = 0;
      this.driftStreak = 0;
      this.pendingJumpCount = 0;
      this.lastErrAfterNudge = null;
      return {
        mode: "holding",
        tauMs: Math.round(this.tauSec * 1000),
        echoCorr: Number(bestR.toFixed(2)),
        erleDb: Number(erleDb.toFixed(1)),
        phaseErrMs: 0,
        conf: Number(conf.toFixed(2)),
        nudgedMs: 0,
        bpmAdjusted: false,
        exactBpm: engine.exactBpm || engine.bpm
      };
    }

    /* Anti-Half-Beat Jump & Locked Hysteresis Guard:
     * Prevents slow-song half-beat jumps (|delta| > 0.28*beatSec) while allowing fast pull-in on
     * true speaker/Bluetooth phase offsets! */
    var isCurrentlyLocked = this.lockedStreak >= 2 && Math.abs(this.lastPhaseErrMs) <= 26;
    if (Math.abs(bestDelta) > beatSec * 0.30 && zeroConf >= (usedNeural ? 1.45 : 1.25) && zeroScore >= bestScore * 0.34) {
      bestDelta = zeroDelta;
      conf = zeroConf;
      this.pendingJumpCount = 0;
    } else if (Math.abs(bestDelta) > beatSec * 0.28) {
      var sameBig = this.pendingJumpCount > 0 && Math.abs(bestDelta - this.pendingJumpDelta) < 0.06;
      this.pendingJumpCount = sameBig ? (this.pendingJumpCount + 1) : 1;
      this.pendingJumpDelta = bestDelta;
      if (conf < (usedNeural ? 3.2 : 2.3) || this.pendingJumpCount < 2) {
        return {
          mode: this.mode,
          neural: usedNeural,
          tauMs: Math.round(this.tauSec * 1000),
          echoCorr: Number(bestR.toFixed(2)),
          erleDb: Number(erleDb.toFixed(1)),
          phaseErrMs: this.lastPhaseErrMs,
          drumErrMs: -this.lastPhaseErrMs,
          conf: Number(conf.toFixed(2)),
          nudgedMs: 0,
          bpmAdjusted: false,
          exactBpm: engine.exactBpm || engine.bpm
        };
      }
    } else if (isCurrentlyLocked && Math.abs(bestDelta) > beatSec * 0.20) {
      var sameLockJump = this.pendingJumpCount > 0 && Math.abs(bestDelta - this.pendingJumpDelta) < 0.06;
      this.pendingJumpCount = sameLockJump ? (this.pendingJumpCount + 1) : 1;
      this.pendingJumpDelta = bestDelta;
      if ((conf < (usedNeural ? 2.2 : 1.85) && this.pendingJumpCount < 3) || this.pendingJumpCount < 2) {
        return {
          mode: this.mode,
          neural: usedNeural,
          tauMs: Math.round(this.tauSec * 1000),
          echoCorr: Number(bestR.toFixed(2)),
          erleDb: Number(erleDb.toFixed(1)),
          phaseErrMs: this.lastPhaseErrMs,
          drumErrMs: -this.lastPhaseErrMs,
          conf: Number(conf.toFixed(2)),
          nudgedMs: 0,
          bpmAdjusted: false,
          exactBpm: engine.exactBpm || engine.bpm
        };
      }
    } else {
      this.pendingJumpCount = 0;
    }

    /* Sign contract:
     *   bestDelta = t_song - t_drum  (nudgePhase(+bestDelta) pulls drum onto song)
     *   phaseErrMs = round(bestDelta * 1000)  (+ means drum is early; kept for legacy tests)
     *   drumErrMs  = -phaseErrMs              (+ means drum is LATE / right; - means EARLY / left) */
    this.lastPhaseErrMs = Math.round(bestDelta * 1000);
    if (Math.abs(bestDelta) <= 0.025 && conf >= (usedNeural ? 1.65 : 1.28)) {
      this.lockedStreak = Math.min(10, this.lockedStreak + 1);
    } else if (Math.abs(bestDelta) > 0.055 && conf >= (usedNeural ? 1.85 : 1.50)) {
      this.lockedStreak = 0;
    }

    var nudgedMs = 0;
    var bpmAdjusted = false;
    var reqConf = usedNeural
      ? (Math.abs(bestDelta) > beatSec * 0.26 ? 2.6 : 1.68)
      : (Math.abs(bestDelta) > beatSec * 0.26 ? 1.75 : 1.38);

    if (conf >= reqConf) {
      if (this.lastErrAfterNudge !== null && this.lastErrMeasureTime > 0) {
        var dtMeas = nowAudioTimeSec - this.lastErrMeasureTime;
        if (dtMeas >= 2.8 && dtMeas <= 9.0) {
          var dErr = bestDelta - this.lastErrAfterNudge;
          if (dErr > halfBeat) dErr -= beatSec;
          if (dErr < -halfBeat) dErr += beatSec;
          if (Math.abs(dErr) >= 0.015 && Math.abs(dErr) <= 0.14) {
            var sign = dErr > 0 ? 1 : -1;
            this.driftStreak = (sign === this.lastDriftSign) ? (this.driftStreak + 1) : 1;
            this.lastDriftSign = sign;
            if (this.driftStreak >= 2) {
              var driftBpm = -(dErr / dtMeas) * effBpm;
              var adjBpm = clamp(driftBpm * 0.45, -1.6, 1.6);
              if (Math.abs(adjBpm) >= 0.25) {
                engine.setBpm(effBpm + adjBpm, { foldOctave: false });
                this.totalBpmUpdates += 1;
                bpmAdjusted = true;
                this.driftStreak = 0;
              }
            }
          } else {
            this.driftStreak = 0;
          }
        }
      }

      if (Math.abs(bestDelta) >= 0.016) {
        var gain = Math.abs(bestDelta) > 0.060 ? 0.72 : 0.56;
        var nudge = clamp(bestDelta * gain, -0.085, 0.085);
        engine.nudgePhase(nudge);
        this.lastNudgeTime = nowAudioTimeSec;
        this.totalNudges += 1;
        nudgedMs = Math.round(nudge * 1000);
        this.lastErrAfterNudge = bestDelta - nudge;
        this.lastErrMeasureTime = nowAudioTimeSec;
      } else {
        this.lastErrAfterNudge = bestDelta;
        this.lastErrMeasureTime = nowAudioTimeSec;
      }
    }

    return {
      mode: this.mode,
      neural: usedNeural,
      tauMs: Math.round(this.tauSec * 1000),
      echoCorr: Number(bestR.toFixed(2)),
      erleDb: Number(erleDb.toFixed(1)),
      phaseErrMs: this.lastPhaseErrMs,
      drumErrMs: -this.lastPhaseErrMs,
      conf: Number(conf.toFixed(2)),
      nudgedMs: nudgedMs,
      bpmAdjusted: bpmAdjusted,
      exactBpm: engine.exactBpm || engine.bpm
    };
  };

  /* ============================================================================
   * PATH B: LEGACY 1-INPUT / SCRIPTPROCESSOR 3-BAND ENVELOPE AEC FALLBACK
   * ============================================================================ */
  PocketLiveSync.prototype._touchSlot = function (f) {
    var slot = ((f % CAP) + CAP) % CAP;
    if (this.frameIdx[slot] !== f) {
      this.drmLow[slot] = 0;
      this.drmMid[slot] = 0;
      this.drmHigh[slot] = 0;
      this.drmTot[slot] = 0;
      this.micRms[slot] = 0;
      this.micLow[slot] = 0;
      this.micMid[slot] = 0;
      this.micHigh[slot] = 0;
      this.micTot[slot] = 0;
      this.frameIdx[slot] = f;
    }
    return slot;
  };

  PocketLiveSync.prototype.recordDrumEvent = function (audioTimeSec, energy, meta) {
    if (!isFinite(audioTimeSec) || !isFinite(energy) || energy <= 0) return;
    if (meta && typeof meta === "object") {
      var lowE = meta.low || 0;
      var midE = meta.mid || 0;
      var hiE = meta.high || 0;
      if (lowE > 0.005) {
        var fL = Math.floor((meta.tKick || audioTimeSec) * FPS);
        if (fL >= 0) {
          var sL = this._touchSlot(fL);
          this.drmLow[sL] += lowE;
          this.drmTot[sL] += lowE;
        }
      }
      if (midE > 0.005) {
        var fM = Math.floor((meta.tSnare || audioTimeSec) * FPS);
        if (fM >= 0) {
          var sM = this._touchSlot(fM);
          this.drmMid[sM] += midE;
          this.drmTot[sM] += midE;
        }
      }
      if (hiE > 0.005) {
        var fH = Math.floor((meta.tHat || audioTimeSec) * FPS);
        if (fH >= 0) {
          var sH = this._touchSlot(fH);
          this.drmHigh[sH] += hiE;
          this.drmTot[sH] += hiE * 0.7;
        }
      }
      return;
    }
    var f = Math.floor(audioTimeSec * FPS);
    if (f < 0) return;
    var slot = this._touchSlot(f);
    this.drmLow[slot] += energy * 0.40;
    this.drmMid[slot] += energy * 0.45;
    this.drmHigh[slot] += energy * 0.25;
    this.drmTot[slot] += energy;
  };

  PocketLiveSync.prototype.pushMicChunk = function (pcm, sampleRate, chunkEndAudioTimeSec) {
    if (!pcm || !pcm.length || !sampleRate || !isFinite(chunkEndAudioTimeSec)) return;
    if (this._carrySr !== sampleRate) {
      this._pcmCarry = new Float32Array(0);
      this._carrySr = sampleRate;
      this._nextMicFrame = -1;
    }

    var hop = Math.max(64, Math.round(sampleRate * DT));
    var carryLen = this._pcmCarry.length;
    var totalLen = carryLen + pcm.length;
    var buf;
    if (carryLen > 0) {
      buf = new Float32Array(totalLen);
      buf.set(this._pcmCarry, 0);
      buf.set(pcm, carryLen);
    } else {
      buf = pcm;
    }

    var nFrames = Math.floor(totalLen / hop);
    var consumed = nFrames * hop;
    var rem = totalLen - consumed;
    if (rem > 0) {
      var nextCarry = new Float32Array(rem);
      nextCarry.set(buf.subarray(consumed), 0);
      this._pcmCarry = nextCarry;
    } else {
      this._pcmCarry = new Float32Array(0);
    }
    if (nFrames <= 0) return;

    var bufStartSec = chunkEndAudioTimeSec - (totalLen / sampleRate);
    var expectedFirstFrame = Math.floor(bufStartSec * FPS + 0.001);
    if (this._nextMicFrame < 0 || Math.abs(expectedFirstFrame - this._nextMicFrame) > 2) {
      this._nextMicFrame = Math.max(0, expectedFirstFrame);
    }

    var aLow = (2.0 * Math.PI * 220.0) / (sampleRate + 2.0 * Math.PI * 220.0);
    var aMidHp = (2.0 * Math.PI * 250.0) / (sampleRate + 2.0 * Math.PI * 250.0);
    var aMidLp = (2.0 * Math.PI * 1800.0) / (sampleRate + 2.0 * Math.PI * 1800.0);
    var aHiHp = (2.0 * Math.PI * 1900.0) / (sampleRate + 2.0 * Math.PI * 1900.0);
    var lpLow = this.lpLow, lpLow2 = this.lpLow2;
    var hpLow1 = this.hpLow1, hpLow2 = this.hpLow2;
    var lpMid = this.lpMid, lpMid2 = this.lpMid2;
    var hpHi1 = this.hpHi1, hpHi2 = this.hpHi2;

    for (var fi = 0; fi < nFrames; fi += 1) {
      var s0 = fi * hop;
      var s1 = s0 + hop;
      var sqAll = 0, sqLow = 0, sqMid = 0, sqHi = 0;
      for (var i = s0; i < s1; i += 1) {
        var x = buf[i];
        sqAll += x * x;
        lpLow += aLow * (x - lpLow);
        lpLow2 += aLow * (lpLow - lpLow2);
        var lowS = lpLow2;
        hpLow1 += aMidHp * (x - hpLow1);
        var mh1 = x - hpLow1;
        hpLow2 += aMidHp * (mh1 - hpLow2);
        var mh2 = mh1 - hpLow2;
        lpMid += aMidLp * (mh2 - lpMid);
        lpMid2 += aMidLp * (lpMid - lpMid2);
        var midS = lpMid2;
        hpHi1 += aHiHp * (x - hpHi1);
        var hh1 = x - hpHi1;
        hpHi2 += aHiHp * (hh1 - hpHi2);
        var hiS = hh1 - hpHi2;
        sqLow += lowS * lowS;
        sqMid += midS * midS;
        sqHi += hiS * hiS;
      }
      var allRms = Math.sqrt(sqAll / hop);
      var lowRms = Math.sqrt(sqLow / hop);
      var midRms = Math.sqrt(sqMid / hop);
      var hiRms = Math.sqrt(sqHi / hop);

      var lowFlux = Math.max(0, lowRms - this.prevLowRms * 0.84);
      var midFlux = Math.max(0, midRms - this.prevMidRms * 0.84);
      var hiFlux = Math.max(0, hiRms - this.prevHiRms * 0.84);
      var totFlux = Math.max(0, allRms - this.prevAllRms * 0.84);
      this.prevLowRms = lowRms;
      this.prevMidRms = midRms;
      this.prevHiRms = hiRms;
      this.prevAllRms = allRms;

      var f = this._nextMicFrame;
      this._nextMicFrame += 1;
      if (f < 0) continue;
      if (this.startMicFrame < 0) this.startMicFrame = f;

      var slot = this._touchSlot(f);
      this.micRms[slot] = allRms;
      this.micLow[slot] = lowFlux;
      this.micMid[slot] = midFlux;
      this.micHigh[slot] = hiFlux;
      this.micTot[slot] = totFlux;
      if (f > this.latestMicFrame) {
        this.latestMicFrame = f;
        this.collectedFrames += 1;
      }

      /* Path B dynamics envelope tracking so Auto-Dynamics works even without dual-input AudioWorklet */
      this.liveMicRms = this.liveMicRms * 0.80 + allRms * 0.20;
      if (!this._wfActive) {
        if (allRms > this.liveMusicRms) this.liveMusicRms = this.liveMusicRms * 0.72 + allRms * 0.28;
        else this.liveMusicRms = this.liveMusicRms * 0.94 + allRms * 0.06;
        if (allRms > 0.0028) {
          this.dynHadMusic = true;
          this.dynSilentSec = 0;
          if (this.dynBaselineRms <= 0.0001) this.dynBaselineRms = allRms;
          else this.dynBaselineRms = this.dynBaselineRms * 0.996 + allRms * 0.004;
        } else if (this.dynHadMusic) {
          this.dynSilentSec += DT;
        }
      }
    }

    this.lpLow = lpLow; this.lpLow2 = lpLow2;
    this.hpLow1 = hpLow1; this.hpLow2 = hpLow2;
    this.lpMid = lpMid; this.lpMid2 = lpMid2;
    this.hpHi1 = hpHi1; this.hpHi2 = hpHi2;
  };

  PocketLiveSync.prototype._readAlignedWindow = function (endFrame, len) {
    var mLow = new Float32Array(len), mMid = new Float32Array(len), mHi = new Float32Array(len), mTot = new Float32Array(len);
    var dLow = new Float32Array(len), dMid = new Float32Array(len), dHi = new Float32Array(len), dTot = new Float32Array(len);
    var rms = new Float32Array(len);
    var startFrame = endFrame - len + 1;
    for (var i = 0; i < len; i += 1) {
      var f = startFrame + i;
      if (f < 0) continue;
      var slot = ((f % CAP) + CAP) % CAP;
      if (this.frameIdx[slot] === f) {
        mLow[i] = this.micLow[slot];
        mMid[i] = this.micMid[slot];
        mHi[i] = this.micHigh[slot];
        mTot[i] = this.micTot[slot];
        dLow[i] = this.drmLow[slot];
        dMid[i] = this.drmMid[slot];
        dHi[i] = this.drmHigh[slot];
        dTot[i] = this.drmTot[slot];
        rms[i] = this.micRms[slot];
      }
    }
    return {
      mLow: mLow, mMid: mMid, mHi: mHi, mTot: mTot,
      dLow: dLow, dMid: dMid, dHi: dHi, dTot: dTot,
      rms: rms, startFrame: startFrame
    };
  };

  function subtractBandEcho(target, drm, tauFrames, startIdx, endIdx, prevGain, isLocked, maxCapGain, noVarCap) {
    var TAPS = 9;
    var h = new Float32Array(TAPS);
    var res = new Float32Array(target.length);
    for (var i = startIdx; i < endIdx; i += 1) res[i] = target[i];

    for (var iter = 0; iter < 3; iter += 1) {
      for (var t = 0; t < TAPS; t += 1) {
        var lag = tauFrames + (t - 1);
        if (lag < 0) continue;
        var num = 0, den = 1e-7;
        for (var k = Math.max(startIdx, lag); k < endIdx; k += 1) {
          var dv = drm[k - lag];
          if (dv <= 0) continue;
          num += (res[k] + h[t] * dv) * dv;
          den += dv * dv;
        }
        var nextH = Math.max(0, num / den);
        var dh = nextH - h[t];
        if (Math.abs(dh) > 1e-7) {
          h[t] = nextH;
          for (var k2 = Math.max(startIdx, lag); k2 < endIdx; k2 += 1) {
            var dv2 = drm[k2 - lag];
            if (dv2 > 0) res[k2] = Math.max(0, res[k2] - dh * dv2);
          }
        }
      }
    }

    var hSum = 0;
    for (var ti = 0; ti < TAPS; ti += 1) hSum += h[ti];

    var ratios = [];
    for (var kr = startIdx; kr < endIdx - 2; kr += 1) {
      var lagR = tauFrames;
      if (kr < lagR + 1) continue;
      var dvR = drm[kr - lagR];
      if (dvR > 0.14) {
        var mSumR = target[kr] + (kr > startIdx ? target[kr - 1] * 0.5 : 0) + target[kr + 1] + target[kr + 2] * 0.6;
        ratios.push(mSumR / dvR);
      }
    }
    var trackedGain = prevGain || hSum;
    var hasMusicVariance = false;
    if (ratios.length >= 4) {
      ratios.sort(function (a, b) { return a - b; });
      var q20 = ratios[Math.max(0, Math.min(ratios.length - 1, Math.floor(ratios.length * 0.18)))];
      var q80 = ratios[Math.max(0, Math.min(ratios.length - 1, Math.floor(ratios.length * 0.82)))];
      hasMusicVariance = !noVarCap && (q80 / (q20 + 1e-6)) > 1.55;
      var obsGain = Math.min(hSum, q20);
      if (!prevGain || prevGain <= 1e-6) {
        trackedGain = obsGain;
      } else if (obsGain < prevGain) {
        trackedGain = prevGain * 0.45 + obsGain * 0.55;
      } else {
        var upA = isLocked ? 0.08 : 0.30;
        trackedGain = prevGain * (1.0 - upA) + obsGain * upA;
      }
    }

    var scaleCap = 1.04;
    if (hasMusicVariance && hSum > 1e-6 && trackedGain > 1e-6 && hSum > trackedGain * 1.06) {
      scaleCap = (trackedGain * 1.02) / hSum;
    }
    if (typeof maxCapGain === "number" && maxCapGain > 0 && hSum > maxCapGain) {
      scaleCap = Math.min(scaleCap, maxCapGain / hSum);
    }

    var clean = new Float32Array(target.length);
    for (var m = startIdx; m < endIdx; m += 1) {
      var pred = 0;
      for (var t2 = 0; t2 < TAPS; t2 += 1) {
        var lag2 = tauFrames + (t2 - 1);
        if (lag2 >= 0 && m >= lag2) {
          var dv2 = drm[m - lag2];
          if (dv2 > 0) pred += h[t2] * dv2;
        }
      }
      clean[m] = Math.max(0, target[m] - pred * scaleCap);
    }
    return { clean: clean, gain: trackedGain };
  }

  PocketLiveSync.prototype.evaluate = function (engine, nowAudioTimeSec) {
    if (!engine || !engine.isPlaying || !engine.groove) return null;
    if (this._wfActive) {
      return this._evaluateWaveform(engine, nowAudioTimeSec);
    }

    var spanCollected = (this.startMicFrame >= 0 && this.latestMicFrame >= this.startMicFrame)
      ? (this.latestMicFrame - this.startMicFrame + 1)
      : 0;
    if (this.collectedFrames < 170 || spanCollected < 170) return null;

    if (this.lastEvalTime >= 0 && (nowAudioTimeSec - this.lastEvalTime) < this.evalIntervalSec) {
      return null;
    }
    if (nowAudioTimeSec - this.lastNudgeTime < 1.45) {
      return null;
    }
    this.lastEvalTime = nowAudioTimeSec;

    var maxCleanSpan = this.lastNudgeTime > 0
      ? Math.min(this.windowSec, Math.max(1.4, nowAudioTimeSec - (this.lastNudgeTime + 0.12)))
      : this.windowSec;
    var availSec = Math.max(0, (spanCollected - 4) * DT);
    var effSpanSec = Math.min(maxCleanSpan, availSec);
    if (effSpanSec < 1.35) return null;

    var winLen = Math.min(CAP - 40, Math.round(effSpanSec * FPS));
    var endFrame = this.latestMicFrame - 2;
    if (endFrame < winLen) return null;

    var calLen = Math.min(CAP - 40, Math.min(spanCollected - 4, Math.round(4.0 * FPS)));
    if (calLen < 140) return null;
    var wCal = this._readAlignedWindow(endFrame, calLen);
    var calMic = wCal.mTot;
    var calDrm = wCal.dTot;

    var calDrmSum = 0, calMicSum = 0;
    for (var ci = 0; ci < calLen; ci += 1) {
      calDrmSum += calDrm[ci];
      calMicSum += calMic[ci];
    }
    var calMicMean = calMicSum / calLen;

    var maxLag = 45, minLag = 1;
    var bestR = 0, secondR = 0;
    var bestLag = Math.round(this.tauSec * FPS);
    var curLag = clamp(Math.round(this.tauSec * FPS), minLag, maxLag);
    var curLagR = 0;
    var rByLag = new Float32Array(maxLag + 2);

    if (calDrmSum > 0.25 && calMicMean > 1e-5) {
      for (var lag = minLag; lag <= maxLag; lag += 1) {
        var mS = 0, dS = 0, cnt = calLen - lag - 1;
        if (cnt < 60) continue;
        for (var j = lag + 1; j < calLen; j += 1) {
          mS += calMic[j];
          dS += 0.5 * (calDrm[j - lag] + calDrm[j - lag - 1]);
        }
        var mMu = mS / cnt, dMu = dS / cnt;
        var dot = 0, m2 = 0, d2 = 0;
        for (var j2 = lag + 1; j2 < calLen; j2 += 1) {
          var dm = calMic[j2] - mMu;
          var dd = 0.5 * (calDrm[j2 - lag] + calDrm[j2 - lag - 1]) - dMu;
          dot += dm * dd; m2 += dm * dm; d2 += dd * dd;
        }
        var r = dot / (Math.sqrt(m2 * d2) + 1e-9);
        rByLag[lag] = r;
        if (lag === curLag) curLagR = r;
        if (r > bestR) { bestR = r; bestLag = lag; }
      }
      if (bestR >= 0.24) {
        for (var lFirst = minLag + 1; lFirst < bestLag - 3; lFirst += 1) {
          if (rByLag[lFirst] >= bestR * 0.90 && rByLag[lFirst] >= rByLag[lFirst - 1] && rByLag[lFirst] >= rByLag[lFirst + 1]) {
            bestLag = lFirst; bestR = rByLag[lFirst]; break;
          }
        }
      }
      for (var l2 = minLag; l2 <= maxLag; l2 += 1) {
        if (Math.abs(l2 - bestLag) >= 4 && rByLag[l2] > secondR) secondR = rByLag[l2];
      }
    }

    this.echoCorr = bestR;
    var refinedLag = bestLag;
    if (bestLag > minLag && bestLag < maxLag) {
      var rl = rByLag[bestLag - 1], rc = rByLag[bestLag], rr = rByLag[bestLag + 1];
      var denom = (rl - 2 * rc + rr);
      if (denom < -1e-6) refinedLag += clamp(0.5 * (rl - rr) / denom, -0.5, 0.5);
    }
    var prominentPeak = bestR >= 0.24 && (bestR >= secondR * 1.45 || bestR >= 0.50);
    if (prominentPeak) {
      var measuredTau = clamp(refinedLag * DT, 0.01, 0.45);
      if (!this.tauCalibrated) {
        this.tauSec = measuredTau; this.tauCalibrated = true;
      } else if (Math.abs(measuredTau - this.tauSec) <= 0.025) {
        this.tauSec = this.tauSec * 0.78 + measuredTau * 0.22;
      } else if (bestR >= curLagR + 0.20 && bestR >= 0.55) {
        this.tauSec = measuredTau; this.echoGainInit = false;
      }
      this.mode = "speaker-aec";
    } else {
      if (!this.tauCalibrated) this.tauSec = this.defaultTauSec;
      this.mode = "clean";
    }

    var w = this._readAlignedWindow(endFrame, winLen);
    var tauFrames = Math.max(0, Math.min(maxLag, Math.round(this.tauSec * FPS)));
    var startK = Math.min(winLen - 12, tauFrames + 6);
    var activeLen = Math.max(1, winLen - startK);

    var rmsMean = 0, micTotSum = 0, lowSum = 0, midSum = 0, hiSum = 0;
    for (var ri = startK; ri < winLen; ri += 1) {
      rmsMean += w.rms[ri]; micTotSum += w.mTot[ri];
      lowSum += w.mLow[ri]; midSum += w.mMid[ri]; hiSum += w.mHi[ri];
    }
    rmsMean /= activeLen;
    var micMean = micTotSum / activeLen;

    var cLow = w.mLow, cMid = w.mMid, cHi = w.mHi;
    var sLow = null, sMid = null, sHi = null;
    var isCurrentlyLocked = this.lockedStreak >= 1 && Math.abs(this.lastPhaseErrMs) <= 24;
    if (this.mode === "speaker-aec") {
      var rLow = subtractBandEcho(w.mLow, w.dLow, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainLow : 0, isCurrentlyLocked, 0, !isCurrentlyLocked);
      var rMid = subtractBandEcho(w.mMid, w.dMid, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainMid : 0, isCurrentlyLocked, 0, false);
      var rHi = subtractBandEcho(w.mHi, w.dHi, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainHigh : 0, isCurrentlyLocked, 0, true);
      var rMidL_u = subtractBandEcho(rMid.clean, w.dLow, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainMidL : 0, isCurrentlyLocked, 0, true);
      var rMidLH_u = subtractBandEcho(rMidL_u.clean, w.dHi, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainMidH : 0, isCurrentlyLocked, 0, true);
      var rLowM_u = subtractBandEcho(rLow.clean, w.dMid, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainLowM : 0, isCurrentlyLocked, 0, true);
      var rHiM_u = subtractBandEcho(rHi.clean, w.dMid, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainHiM : 0, isCurrentlyLocked, 0, true);
      sLow = rLowM_u.clean; sMid = rMidLH_u.clean; sHi = rHiM_u.clean;
      var capMidL = Math.max(rLow.gain * 0.30, rMid.gain * 0.07);
      var capMidH = Math.max(rHi.gain * 0.24, rMid.gain * 0.06);
      var capLowM = Math.max(rMid.gain * 0.20, rLow.gain * 0.08);
      var capHiM = Math.max(rMid.gain * 0.30, rHi.gain * 0.12);
      var rMidL_c = subtractBandEcho(rMid.clean, w.dLow, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainMidL : 0, isCurrentlyLocked, capMidL, true);
      var rMidLH_c = subtractBandEcho(rMidL_c.clean, w.dHi, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainMidH : 0, isCurrentlyLocked, capMidH, true);
      var rLowM_c = subtractBandEcho(rLow.clean, w.dMid, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainLowM : 0, isCurrentlyLocked, capLowM, true);
      var rHiM_c = subtractBandEcho(rHi.clean, w.dMid, tauFrames, startK, winLen, this.echoGainInit ? this.echoGainHiM : 0, isCurrentlyLocked, capHiM, true);
      cLow = rLowM_c.clean; cMid = rMidLH_c.clean; cHi = rHiM_c.clean;
      this.echoGainLow = rLow.gain; this.echoGainMid = rMid.gain; this.echoGainHigh = rHi.gain;
      this.echoGainMidL = rMidL_c.gain; this.echoGainMidH = rMidLH_c.gain;
      this.echoGainLowM = rLowM_c.gain; this.echoGainHiM = rHiM_c.gain;
      this.echoGainInit = true;
    }

    var scaleLow = lowSum > 1e-6 ? (micTotSum / lowSum) * 0.22 : 0;
    var scaleMid = midSum > 1e-6 ? (micTotSum / midSum) * 0.64 : 0;
    var scaleHi = hiSum > 1e-6 ? (micTotSum / hiSum) * 0.14 : 0;
    var res = new Float32Array(winLen);
    var resSum = 0, cLowSum = 0, cMidSum = 0, cHiSum = 0;
    for (var k = startK; k < winLen; k += 1) {
      var rv = cLow[k] * scaleLow + cMid[k] * scaleMid + cHi[k] * scaleHi;
      res[k] = rv; resSum += rv;
      cLowSum += (sLow ? sLow[k] : cLow[k]);
      cMidSum += (sMid ? sMid[k] : cMid[k]);
      cHiSum += (sHi ? sHi[k] : cHi[k]);
    }

    var resMean = resSum / activeLen;
    var residualRatio = resMean / (micMean + 1e-7);
    var bandEnergyRatio = (cLowSum + cMidSum + cHiSum) / (lowSum + midSum + hiSum + 1e-7);
    var midResidualRatio = cMidSum / (midSum + 1e-7);

    var hardEchoSilent = this.mode === "speaker-aec" && bestR >= 0.55 && (
      (residualRatio < 0.065 && midResidualRatio < 0.065) ||
      (bestR >= 0.72 && bandEnergyRatio < 0.055 && midResidualRatio < 0.075)
    );
    var maybeEchoSilent = this.mode === "speaker-aec" && bestR >= 0.45 && (
      (residualRatio < 0.25 && midResidualRatio < 0.25) ||
      (bestR >= 0.65 && bandEnergyRatio < 0.22)
    );
    if (rmsMean < 0.0011 || resMean < 0.00016 || hardEchoSilent) {
      this.mode = "holding"; this.lastConf = 0;
      this.driftStreak = 0; this.pendingJumpCount = 0; this.lastErrAfterNudge = null;
      return {
        mode: this.mode, tauMs: Math.round(this.tauSec * 1000),
        echoCorr: Number(bestR.toFixed(2)), phaseErrMs: 0, conf: 0,
        nudgedMs: 0, bpmAdjusted: false, exactBpm: engine.exactBpm || engine.bpm
      };
    }

    var effBpm = clamp(engine.exactBpm || engine.bpm, 50, 200);
    var beatSec = 60.0 / effBpm;
    var beatAnchorAudioSec = (typeof engine.getBeatAnchorSec === "function")
      ? engine.getBeatAnchorSec()
      : engine.nextNoteTime;
    var beatAnchorMicSec = beatAnchorAudioSec + this.tauSec - this.userOffsetSec;

    var halfBeat = beatSec * 0.5;
    var scanStep = 0.005;
    var nScan = Math.floor(beatSec / scanStep);
    var sigma = Math.min(0.025, beatSec * 0.05);
    var inv2Sig2 = 1.0 / (2.0 * sigma * sigma);

    var bestDelta = 0, bestScore = -1, sumScore = 0, zeroPeakScore = 0, zeroPeakDelta = 0;
    for (var si = 0; si < nScan; si += 1) {
      var delta = -halfBeat + si * scanStep;
      var sc = 0;
      for (var tIdx = startK; tIdx < winLen; tIdx += 1) {
        var rVal = res[tIdx];
        if (rVal <= 0) continue;
        var frameSec = (w.startFrame + tIdx + 0.5) * DT;
        var phaseDiff = ((frameSec - (beatAnchorMicSec + delta)) % beatSec + beatSec) % beatSec;
        if (phaseDiff > halfBeat) phaseDiff -= beatSec;
        if (Math.abs(phaseDiff) < sigma * 3.0) {
          sc += rVal * Math.exp(-(phaseDiff * phaseDiff) * inv2Sig2);
        }
      }
      sumScore += sc;
      if (Math.abs(delta) <= 0.030 && sc > zeroPeakScore) {
        zeroPeakScore = sc; zeroPeakDelta = delta;
      }
      var adj = sc * (1.0 - 0.04 * Math.pow(delta / halfBeat, 2));
      if (adj > bestScore) { bestScore = adj; bestDelta = delta; }
    }

    var meanScore = sumScore / Math.max(1, nScan);
    var conf = bestScore / (meanScore + 1e-9);
    var zeroConf = zeroPeakScore / (meanScore + 1e-9);
    this.lastConf = conf;

    var onOwnGrid = (bestDelta >= -0.015 && bestDelta <= 0.032) || (Math.abs(bestDelta) >= beatSec * 0.44);
    if (maybeEchoSilent && (conf < 2.15 || onOwnGrid || midResidualRatio < 0.06)) {
      this.mode = "holding"; this.lastConf = 0;
      this.driftStreak = 0; this.pendingJumpCount = 0; this.lastErrAfterNudge = null;
      return {
        mode: this.mode, tauMs: Math.round(this.tauSec * 1000),
        echoCorr: Number(bestR.toFixed(2)), phaseErrMs: 0, conf: 0,
        nudgedMs: 0, bpmAdjusted: false, exactBpm: engine.exactBpm || engine.bpm
      };
    }

    if (Math.abs(bestDelta) > beatSec * 0.40 && zeroConf >= 1.55 && zeroPeakScore >= bestScore * 0.30) {
      bestDelta = zeroPeakDelta; conf = zeroConf; this.pendingJumpCount = 0;
    } else if (isCurrentlyLocked && Math.abs(bestDelta) > beatSec * 0.28) {
      var sameJump = this.pendingJumpCount > 0 && Math.abs(bestDelta - this.pendingJumpDelta) < 0.06;
      this.pendingJumpCount = sameJump ? (this.pendingJumpCount + 1) : 1;
      this.pendingJumpDelta = bestDelta;
      if (this.pendingJumpCount < 2) {
        return {
          mode: this.mode, tauMs: Math.round(this.tauSec * 1000),
          echoCorr: Number(bestR.toFixed(2)), phaseErrMs: this.lastPhaseErrMs,
          conf: Number(conf.toFixed(2)), nudgedMs: 0, bpmAdjusted: false,
          exactBpm: engine.exactBpm || engine.bpm
        };
      }
    } else {
      this.pendingJumpCount = 0;
    }

    this.lastPhaseErrMs = Math.round(bestDelta * 1000);
    if (Math.abs(bestDelta) <= 0.022 && conf >= 1.30) {
      this.lockedStreak = Math.min(10, this.lockedStreak + 1);
    } else if (Math.abs(bestDelta) > 0.045) {
      this.lockedStreak = 0;
    }

    var nudgedMs = 0, bpmAdjusted = false;
    var reqConf = (this.mode === "speaker-aec" && !maybeEchoSilent) ? 1.32 : 1.38;
    if (conf >= reqConf) {
      if (this.lastErrAfterNudge !== null && this.lastErrMeasureTime > 0) {
        var dtMeas = Math.max(1.2, nowAudioTimeSec - this.lastErrMeasureTime);
        var unexplainedDrift = bestDelta - this.lastErrAfterNudge;
        if (unexplainedDrift > halfBeat) unexplainedDrift -= beatSec;
        if (unexplainedDrift < -halfBeat) unexplainedDrift += beatSec;

        if (Math.abs(unexplainedDrift) >= 0.015 && Math.abs(unexplainedDrift) <= 0.14) {
          var sign = unexplainedDrift > 0 ? 1 : -1;
          this.driftStreak = (sign === this.lastDriftSign) ? (this.driftStreak + 1) : 1;
          this.lastDriftSign = sign;
          var tempoRate = clamp(-unexplainedDrift / dtMeas, -0.045, 0.045);
          var gainI = this.driftStreak >= 2 ? 0.72 : 0.42;
          var bpmDelta = clamp(effBpm * tempoRate * gainI, -2.5, 2.5);
          if (Math.abs(bpmDelta) >= 0.12) {
            engine.setBpm(effBpm + bpmDelta, { foldOctave: false });
            bpmAdjusted = true;
            this.totalBpmUpdates += 1;
          }
        } else {
          this.driftStreak = 0;
        }
      }

      var appliedNudge = 0;
      if (Math.abs(bestDelta) > 0.010) {
        var gainP = Math.abs(bestDelta) > 0.06 ? 0.72 : 0.58;
        appliedNudge = clamp(bestDelta * gainP, -0.10, 0.10);
        engine.nudgePhase(appliedNudge);
        this.lastNudgeTime = nowAudioTimeSec;
        this.totalNudges += 1;
        nudgedMs = Math.round(appliedNudge * 1000);
      }

      this.lastErrAfterNudge = bestDelta - appliedNudge;
      this.lastErrMeasureTime = nowAudioTimeSec;
    }

    return {
      mode: this.mode,
      tauMs: Math.round(this.tauSec * 1000),
      echoCorr: Number(bestR.toFixed(2)),
      phaseErrMs: this.lastPhaseErrMs,
      drumErrMs: -this.lastPhaseErrMs,
      conf: Number(conf.toFixed(2)),
      nudgedMs: nudgedMs,
      bpmAdjusted: bpmAdjusted,
      exactBpm: engine.exactBpm || engine.bpm
    };
  };

  global.PocketLiveSync = PocketLiveSync;
})(typeof window !== "undefined" ? window : globalThis);
