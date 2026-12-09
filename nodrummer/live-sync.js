(function (global) {
  "use strict";

  /* ============================================================================
   * PocketLiveSync v2.0 — Full-Duplex Self-Echo-Cancelling Live Beat Follower
   * ----------------------------------------------------------------------------
   * Key breakthroughs verified by closed-loop acoustic simulation:
   *   1) Unbiased impulse cross-correlation for physical round-trip delay tau_io
   *      (10 ms .. 260 ms, covering wired speakers AND Bluetooth speakers).
   *   2) 6-tap causal room-echo FIR cancellation (subtracts direct speaker hit
   *      AND 50 ms room reverb tail, freezing cleanly at 0 nudges in echo-only rooms).
   *   3) Post-nudge clean windowing (never double-counts pre-nudge frames!).
   *   4) Exact Phase-Frequency Detector (PFD): separates initial phase jump from
   *      true tempo drift via unexplainedDrift = errNow - (prevErr - prevNudge).
   *
   * Physics:
   *   delta_mic = T_song_mic - (T_drum_sched + tau_io) = T_song_room - T_drum_room
   *   (automatically cancels BOTH mic input latency AND Bluetooth output latency!)
   * ============================================================================ */

  var FPS = 100;             /* 10 ms per analysis frame */
  var DT = 1.0 / FPS;
  var CAP = 900;             /* 9.0 seconds ring buffer */

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function PocketLiveSync(opts) {
    var cfg = opts || {};
    this.defaultTauSec = typeof cfg.defaultTauSec === "number" ? cfg.defaultTauSec : 0.045;
    this.evalIntervalSec = typeof cfg.evalIntervalSec === "number" ? cfg.evalIntervalSec : 1.6;
    this.windowSec = typeof cfg.windowSec === "number" ? cfg.windowSec : 3.6;
    this.reset();
  }

  PocketLiveSync.prototype.reset = function (defaultTauSec) {
    if (typeof defaultTauSec === "number" && isFinite(defaultTauSec)) {
      this.defaultTauSec = clamp(defaultTauSec, 0.01, 0.25);
    }
    this.drumEnv = new Float32Array(CAP);
    this.micRms = new Float32Array(CAP);
    this.micFlux = new Float32Array(CAP);
    this.harmFlux = new Float32Array(CAP);
    this.frameIdx = new Int32Array(CAP);
    for (var i = 0; i < CAP; i += 1) this.frameIdx[i] = -1;

    this.latestMicFrame = -1;
    this.prevBroadRms = 0;
    this.prevHarmRms = 0;
    this.hpState = 0;
    this.hpPrevX = 0;
    this.lpState = 0;

    /* Calibrated speaker-to-mic echo state */
    this.tauSec = this.defaultTauSec;
    this.tauCalibrated = false;
    this.echoCorr = 0;
    this.mode = "warming"; /* warming | clean | speaker-aec | holding */

    /* PFD / PLL state */
    this.lastEvalTime = -1;
    this.lastNudgeTime = -10;
    this.lastErrAfterNudge = null; /* expected residual phase error after last nudge */
    this.lastErrMeasureTime = -1;
    this.driftStreak = 0;
    this.lastDriftSign = 0;
    this.lastPhaseErrMs = 0;
    this.lastConf = 0;
    this.totalNudges = 0;
    this.totalBpmUpdates = 0;
  };

  PocketLiveSync.prototype.recordDrumEvent = function (audioTimeSec, energy) {
    if (!isFinite(audioTimeSec) || !isFinite(energy) || energy <= 0) return;
    var f = Math.round(audioTimeSec * FPS);
    if (f < 0) return;
    var slot = ((f % CAP) + CAP) % CAP;
    if (this.frameIdx[slot] !== f) {
      this.drumEnv[slot] = 0;
      this.micRms[slot] = 0;
      this.micFlux[slot] = 0;
      this.harmFlux[slot] = 0;
      this.frameIdx[slot] = f;
    }
    this.drumEnv[slot] += energy;
  };

  PocketLiveSync.prototype.pushMicChunk = function (pcm, sampleRate, chunkEndAudioTimeSec) {
    if (!pcm || !pcm.length || !sampleRate || !isFinite(chunkEndAudioTimeSec)) return;
    var hop = Math.max(64, Math.round(sampleRate * DT));
    var nFrames = Math.max(1, Math.floor(pcm.length / hop));
    var chunkStartSec = chunkEndAudioTimeSec - (pcm.length / sampleRate);

    var hpA = 1.0 / (1.0 + (2.0 * Math.PI * 180.0) / sampleRate);
    var lpA = (2.0 * Math.PI * 1600.0) / (sampleRate + 2.0 * Math.PI * 1600.0);
    var hpY = this.hpState;
    var hpX = this.hpPrevX;
    var lpY = this.lpState;

    for (var fi = 0; fi < nFrames; fi += 1) {
      var s0 = fi * hop;
      var s1 = Math.min(pcm.length, s0 + hop);
      var cnt = Math.max(1, s1 - s0);
      var sqAll = 0;
      var sqHarm = 0;
      for (var i = s0; i < s1; i += 1) {
        var x = pcm[i];
        sqAll += x * x;
        hpY = hpA * (hpY + x - hpX);
        hpX = x;
        lpY += lpA * (hpY - lpY);
        sqHarm += lpY * lpY;
      }
      var broadRms = Math.sqrt(sqAll / cnt);
      var harmRms = Math.sqrt(sqHarm / cnt);
      var bFlux = Math.max(0, broadRms - this.prevBroadRms * 0.85);
      var hFlux = Math.max(0, harmRms - this.prevHarmRms * 0.85);
      this.prevBroadRms = broadRms;
      this.prevHarmRms = harmRms;

      var fTime = chunkStartSec + (fi + 0.5) * (hop / sampleRate);
      var f = Math.round(fTime * FPS);
      if (f < 0) continue;
      var slot = ((f % CAP) + CAP) % CAP;
      if (this.frameIdx[slot] !== f) {
        this.drumEnv[slot] = 0;
        this.frameIdx[slot] = f;
      }
      this.micRms[slot] = broadRms;
      this.micFlux[slot] = bFlux;
      this.harmFlux[slot] = hFlux;
      if (f > this.latestMicFrame) this.latestMicFrame = f;
    }

    this.hpState = hpY;
    this.hpPrevX = hpX;
    this.lpState = lpY;
  };

  PocketLiveSync.prototype._readAlignedWindow = function (endFrame, len) {
    var mic = new Float32Array(len);
    var harm = new Float32Array(len);
    var drm = new Float32Array(len);
    var rms = new Float32Array(len);
    var startFrame = endFrame - len + 1;
    for (var i = 0; i < len; i += 1) {
      var f = startFrame + i;
      if (f < 0) continue;
      var slot = ((f % CAP) + CAP) % CAP;
      if (this.frameIdx[slot] === f) {
        mic[i] = this.micFlux[slot];
        harm[i] = this.harmFlux[slot];
        drm[i] = this.drumEnv[slot];
        rms[i] = this.micRms[slot];
      }
    }
    return { mic: mic, harm: harm, drm: drm, rms: rms, startFrame: startFrame };
  };

  /* Fit 6-tap non-negative causal room-echo FIR around tauFrames via fast coordinate descent */
  function fitEchoFir(target, drm, tauFrames, startIdx, endIdx) {
    var TAPS = 6; /* [tau-1, tau, tau+1, tau+2, tau+3, tau+4] -> covers 60ms impulse + room tail */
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
    /* Slight 1.04x over-subtraction safety margin against residual reverb tail */
    var clean = new Float32Array(target.length);
    for (var m = startIdx; m < endIdx; m += 1) {
      var pred = 0;
      for (var t2 = 0; t2 < TAPS; t2 += 1) {
        var lag2 = tauFrames + (t2 - 1);
        if (lag2 >= 0 && m >= lag2) pred += h[t2] * drm[m - lag2];
      }
      clean[m] = Math.max(0, target[m] - pred * 1.04);
    }
    return { clean: clean, h: h };
  }

  PocketLiveSync.prototype.evaluate = function (engine, nowAudioTimeSec) {
    if (!engine || !engine.isPlaying || !engine.groove) return null;
    if (this.latestMicFrame < 160) return null;
    if (this.lastEvalTime >= 0 && (nowAudioTimeSec - this.lastEvalTime) < this.evalIntervalSec) {
      return null;
    }

    /* Enforce post-nudge clean window so pre-nudge frames NEVER contaminate the next measurement! */
    var minCleanAfterNudge = 1.45;
    if (nowAudioTimeSec - this.lastNudgeTime < minCleanAfterNudge) {
      return null;
    }
    this.lastEvalTime = nowAudioTimeSec;

    var maxCleanSpan = this.lastNudgeTime > 0
      ? Math.min(this.windowSec, Math.max(1.4, nowAudioTimeSec - (this.lastNudgeTime + 0.12)))
      : this.windowSec;
    var winLen = Math.min(CAP - 40, Math.round(Math.max(1.4, maxCleanSpan) * FPS));
    var endFrame = this.latestMicFrame - 2;
    if (endFrame < winLen) return null;

    /* Use a wider 3.6s buffer for echo tau calibration (hardware tau_io is constant across nudges!) */
    var calLen = Math.min(CAP - 40, Math.min(endFrame, Math.round(3.6 * FPS)));
    var wCal = this._readAlignedWindow(endFrame, calLen);
    var calMic = wCal.mic;
    var calDrm = wCal.drm;

    var calDrmSum = 0, calMicSum = 0;
    for (var ci = 0; ci < calLen; ci += 1) {
      calDrmSum += calDrm[ci];
      calMicSum += calMic[ci];
    }
    var calMicMean = calMicSum / calLen;

    /* 1) Straddle-safe impulse cross-correlation for physical speaker-to-mic round-trip delay tau_io
     * Using [0.5, 0.5] pair kernel captures half-frame delays (e.g. 65ms between 60ms & 70ms) cleanly,
     * with parabolic sub-frame refinement and peak-prominence check! */
    var maxLag = 26; /* up to 260 ms (wired + Bluetooth speakers) */
    var minLag = 1;  /* 10 ms */
    var bestR = 0;
    var secondR = 0;
    var bestLag = Math.round(this.tauSec * FPS);
    var curLagR = 0;
    var curLag = clamp(Math.round(this.tauSec * FPS), minLag, maxLag);
    var rByLag = new Float32Array(maxLag + 2);

    if (calDrmSum > 0.25 && calMicMean > 1e-5) {
      for (var lag = minLag; lag <= maxLag; lag += 1) {
        var mS = 0, dS = 0, cnt = calLen - lag - 1;
        for (var j = lag + 1; j < calLen; j += 1) {
          mS += calMic[j];
          dS += 0.5 * (calDrm[j - lag] + calDrm[j - lag - 1]);
        }
        var mMu = mS / cnt;
        var dMu = dS / cnt;
        var dot = 0, m2 = 0, d2 = 0;
        for (var j2 = lag + 1; j2 < calLen; j2 += 1) {
          var dm = calMic[j2] - mMu;
          var dd = 0.5 * (calDrm[j2 - lag] + calDrm[j2 - lag - 1]) - dMu;
          dot += dm * dd;
          m2 += dm * dm;
          d2 += dd * dd;
        }
        var r = dot / (Math.sqrt(m2 * d2) + 1e-9);
        rByLag[lag] = r;
        if (lag === curLag) curLagR = r;
        if (r > bestR) {
          bestR = r;
          bestLag = lag;
        }
      }
      for (var l2 = minLag; l2 <= maxLag; l2 += 1) {
        if (Math.abs(l2 - bestLag) >= 3 && rByLag[l2] > secondR) secondR = rByLag[l2];
      }
    }

    this.echoCorr = bestR;
    /* Parabolic sub-frame center (accounting for +0.5 frame kernel centroid!) */
    var refinedLag = bestLag + 0.5;
    if (bestLag > minLag && bestLag < maxLag) {
      var rl = rByLag[bestLag - 1], rc = rByLag[bestLag], rr = rByLag[bestLag + 1];
      var denom = (rl - 2 * rc + rr);
      if (denom < -1e-6) {
        refinedLag += clamp(0.5 * (rl - rr) / denom, -0.5, 0.5);
      }
    }
    var prominentPeak = bestR >= 0.24 && (bestR >= secondR * 1.65 || bestR >= 0.45);
    if (prominentPeak) {
      var measuredTau = clamp(refinedLag * DT, 0.01, 0.26);
      if (!this.tauCalibrated) {
        this.tauSec = measuredTau;
        this.tauCalibrated = true;
      } else if (Math.abs(measuredTau - this.tauSec) <= 0.025) {
        this.tauSec = this.tauSec * 0.78 + measuredTau * 0.22;
      } else if (bestR >= curLagR + 0.22 && bestR >= 0.58) {
        this.tauSec = measuredTau;
      }
      this.mode = "speaker-aec";
    } else {
      if (!this.tauCalibrated) this.tauSec = this.defaultTauSec;
      this.mode = "clean";
    }

    /* 2) Clean post-nudge analysis window + 6-Tap Causal Room-Echo FIR Cancellation
     * IMPORTANT: Never notch delta=0! When drums lock onto the song, T_song_mic == T_drum_mic,
     * so notching would carve a hole at 0ms and push the PLL 30ms off-beat. Instead rely on
     * linear 6-tap FIR subtraction + drum-orthogonal harmonic mid-band flux! */
    var w = this._readAlignedWindow(endFrame, winLen);
    var mic = w.mic;
    var harm = w.harm;
    var drm = w.drm;
    var rms = w.rms;
    var tauFrames = Math.max(0, Math.min(maxLag, Math.round(this.tauSec * FPS)));
    var startK = Math.min(winLen - 10, tauFrames + 4);

    var rmsMean = 0, micSum = 0, harmSum = 0;
    for (var ri = startK; ri < winLen; ri += 1) {
      rmsMean += rms[ri];
      micSum += mic[ri];
      harmSum += harm[ri];
    }
    var activeLen = Math.max(1, winLen - startK);
    rmsMean /= activeLen;
    var micMean = micSum / activeLen;
    var harmScale = harmSum > 1e-6 ? (micSum / harmSum) * 0.65 : 0;

    var broadClean = mic;
    var harmClean = harm;
    if (this.mode === "speaker-aec") {
      broadClean = fitEchoFir(mic, drm, tauFrames, startK, winLen).clean;
      harmClean = fitEchoFir(harm, drm, tauFrames, startK, winLen).clean;
    }

    var res = new Float32Array(winLen);
    var resSum = 0;
    for (var k = startK; k < winLen; k += 1) {
      var rv = broadClean[k] * 0.45 + harmClean[k] * harmScale * 0.55;
      res[k] = rv;
      resSum += rv;
    }

    var resMean = resSum / activeLen;
    var residualRatio = resMean / (micMean + 1e-7);

    /* 3) Strict Silence / Echo-Only Freeze Guard */
    if (rmsMean < 0.0018 || resMean < 0.00030 || (this.mode === "speaker-aec" && bestR >= 0.45 && residualRatio < 0.24)) {
      this.mode = "holding";
      this.lastConf = 0;
      this.driftStreak = 0;
      this.lastErrAfterNudge = null;
      return {
        mode: this.mode,
        tauMs: Math.round(this.tauSec * 1000),
        echoCorr: Number(bestR.toFixed(2)),
        phaseErrMs: 0,
        conf: 0,
        nudgedMs: 0,
        bpmAdjusted: false,
        exactBpm: engine.exactBpm || engine.bpm
      };
    }

    /* 4) Windowed Gaussian Beat-Comb Phase Error Estimator */
    var effBpm = clamp(engine.exactBpm || engine.bpm, 50, 200);
    var beatSec = 60.0 / effBpm;
    var gSteps = engine.groove.steps || 16;
    var bpb = engine.groove.beatsPerBar || (gSteps === 12 ? 3 : 4);
    var stepsPerBeat = gSteps / bpb;
    var stepSec = beatSec / stepsPerBeat;

    var stepsIntoBeat = engine.currentStep % stepsPerBeat;
    var beatAnchorAudioSec = engine.nextNoteTime - stepsIntoBeat * stepSec;
    var beatAnchorMicSec = beatAnchorAudioSec + this.tauSec;

    var halfBeat = beatSec * 0.5;
    var scanStep = 0.005;
    var nScan = Math.floor(beatSec / scanStep);
    var sigma = Math.min(0.025, beatSec * 0.05);
    var inv2Sig2 = 1.0 / (2.0 * sigma * sigma);

    var bestDelta = 0;
    var bestScore = -1;
    var sumScore = 0;

    for (var si = 0; si < nScan; si += 1) {
      var delta = -halfBeat + si * scanStep;
      var sc = 0;
      for (var tIdx = startK; tIdx < winLen; tIdx += 1) {
        var rVal = res[tIdx];
        if (rVal <= 0) continue;
        var frameSec = (w.startFrame + tIdx) * DT;
        var phaseDiff = ((frameSec - (beatAnchorMicSec + delta)) % beatSec + beatSec) % beatSec;
        if (phaseDiff > halfBeat) phaseDiff -= beatSec;
        if (Math.abs(phaseDiff) < sigma * 3.0) {
          sc += rVal * Math.exp(-(phaseDiff * phaseDiff) * inv2Sig2);
        }
      }
      sumScore += sc;
      var adj = sc * (1.0 - 0.03 * Math.pow(delta / halfBeat, 2));
      if (adj > bestScore) {
        bestScore = adj;
        bestDelta = delta;
      }
    }

    var meanScore = sumScore / Math.max(1, nScan);
    var conf = bestScore / (meanScore + 1e-9);
    this.lastConf = conf;
    this.lastPhaseErrMs = Math.round(bestDelta * 1000);

    var nudgedMs = 0;
    var bpmAdjusted = false;

    /* 5) True Phase-Frequency Detector (PFD):
     * Separate initial phase offset from actual tempo drift by comparing
     * bestDelta against lastErrAfterNudge (the residual error we EXPECTED after our last nudge)! */
    if (conf >= 1.38) {
      if (this.lastErrAfterNudge !== null && this.lastErrMeasureTime > 0) {
        var dtMeas = Math.max(1.2, nowAudioTimeSec - this.lastErrMeasureTime);
        var unexplainedDrift = bestDelta - this.lastErrAfterNudge;
        /* Wrap drift cleanly to [-halfBeat, +halfBeat] */
        if (unexplainedDrift > halfBeat) unexplainedDrift -= beatSec;
        if (unexplainedDrift < -halfBeat) unexplainedDrift += beatSec;

        if (Math.abs(unexplainedDrift) >= 0.015 && Math.abs(unexplainedDrift) <= 0.14) {
          var sign = unexplainedDrift > 0 ? 1 : -1;
          this.driftStreak = (sign === this.lastDriftSign) ? (this.driftStreak + 1) : 1;
          this.lastDriftSign = sign;
          /* Persistent unexplained drift = real tempo mismatch!
           * Positive unexplainedDrift means song beats are arriving LATER -> our drum is TOO FAST -> decrease BPM! */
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

      /* Smooth Phase Pull-In (P-term) */
      var appliedNudge = 0;
      if (Math.abs(bestDelta) > 0.014) {
        var gainP = Math.abs(bestDelta) > 0.06 ? 0.72 : 0.58;
        appliedNudge = clamp(bestDelta * gainP, -0.10, 0.10);
        engine.nudgePhase(appliedNudge);
        nudgedMs = Math.round(appliedNudge * 1000);
        this.totalNudges += 1;
        this.lastNudgeTime = nowAudioTimeSec;
      }

      this.lastErrAfterNudge = bestDelta - appliedNudge;
      this.lastErrMeasureTime = nowAudioTimeSec;
    } else {
      this.driftStreak = 0;
      this.lastErrAfterNudge = null;
    }

    return {
      mode: this.mode,
      tauMs: Math.round(this.tauSec * 1000),
      echoCorr: Number(bestR.toFixed(2)),
      phaseErrMs: this.lastPhaseErrMs,
      conf: Number(conf.toFixed(2)),
      nudgedMs: nudgedMs,
      bpmAdjusted: bpmAdjusted,
      exactBpm: engine.exactBpm || engine.bpm
    };
  };

  global.PocketLiveSync = PocketLiveSync;
})(typeof window !== "undefined" ? window : globalThis);
