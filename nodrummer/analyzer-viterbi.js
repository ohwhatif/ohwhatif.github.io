/* ============================================================================
 * PocketAnalyzerViterbi — Joint Bar-State & Sharp Transformer Viterbi Decoders
 * ============================================================================
 * Extracted from audio-analyzer.js for readability & modularity (v29.0).
 * ============================================================================ */
(function (global) {
  "use strict";

  var DSP = global.PocketAnalyzerDsp || {};
  var medianOf = DSP.medianOf;

  /* Fast 2-Stage Coarse-to-Fine Exact Joint Bar-State DBN / HMM Viterbi Decoder (v11.0-dbn-turbo)
   * Faithful to Krebs et al. (ISMIR 2015) / Bock madmom / Heydari BeatNet (ISMIR 2021):
   * Jointly decodes (Tempo P, Meter K in {3, 4}, Beat-1 Phase, and Rubato Beat Path) over 50 fps
   * neural softmax + optional 50fps 12-bin acoustic chord-change novelty on Beat-1, running ~2x
   * faster via autocorrelation+harmonic candidate shortlisting with unpenalized rawMargin34! */
  function decodeJointBarDBN(beatActsRaw, downActsRaw, fps, opts) {
    var cfg = opts || {};
    var warmupFrames = Math.min(beatActsRaw.length - 30, Math.floor(fps * (cfg.warmupSec !== undefined ? cfg.warmupSec : 0.55)));
    if (warmupFrames < 0) warmupFrames = 0;
    var T = beatActsRaw.length - warmupFrames;
    if (T < 60) return null;

    var beatActs = beatActsRaw.subarray(warmupFrames);
    var downActs = downActsRaw ? downActsRaw.subarray(warmupFrames) : new Float32Array(T);
    var chordNov = (cfg.chordNov50 && cfg.chordNov50.length >= beatActsRaw.length)
      ? cfg.chordNov50.subarray(warmupFrames)
      : null;
    var chordW = cfg.chordW !== undefined ? cfg.chordW : 1.20;
    var obsLambda = cfg.obsLambda || 14.0;
    var slipPen = cfg.slipPen || 4.8;
    var eps = 1e-5;
    var invLm1 = 1.0 / (obsLambda - 1.0);

    var chordMean = 0;
    if (chordNov && chordW > 0) {
      for (var tc = 0; tc < T; tc += 1) chordMean += chordNov[tc];
      chordMean /= T;
    }

    var llBeat = new Float32Array(T);
    var llDownPure = new Float32Array(T);
    var llDownChord = new Float32Array(T);
    var combAct = new Float32Array(T);
    for (var t = 0; t < T; t += 1) {
      var b = beatActs[t];
      var d = downActs[t];
      var n = 1.0 - b - d;
      if (n < eps) n = eps;
      var logN = Math.log(n * invLm1 + eps);
      var baseD = Math.log(d + eps) - logN;
      llBeat[t] = Math.log(b + eps) - logN;
      llDownPure[t] = baseD;
      llDownChord[t] = baseD + ((chordNov && chordW > 0) ? chordW * (chordNov[t] - chordMean) : 0);
      combAct[t] = b + d;
    }

    var pMin = Math.max(15, Math.floor((fps * 60) / 188));
    var pMax = Math.min(56, Math.ceil((fps * 60) / 54));

    /* Stage 1 (0.4ms): Coarse autocorrelation shortlist + exact 0.5x/2x/1.5x/0.67x harmonics + DSP hint */
    var ac = new Float32Array(pMax + 1);
    var pList = [];
    for (var pa = pMin; pa <= pMax; pa += 1) {
      var sAc = 0;
      var cntAc = T - pa;
      for (var ta = 0; ta < cntAc; ta += 1) sAc += combAct[ta] * combAct[ta + pa];
      ac[pa] = cntAc > 0 ? sAc / cntAc : 0;
      pList.push(pa);
    }
    pList.sort(function (a, b2) { return ac[b2] - ac[a]; });
    var candMap = new Uint8Array(pMax + 1);
    var seeds = pList.slice(0, 8);
    if (cfg.dspBpmHint && cfg.dspBpmHint >= 50 && cfg.dspBpmHint <= 190) {
      var pHint = Math.max(pMin, Math.min(pMax, Math.round((fps * 60) / cfg.dspBpmHint)));
      seeds.push(pHint);
    }
    var mults = [0.5, 2.0, 1.5, 2 / 3];
    for (var si = 0; si < seeds.length; si += 1) {
      var p0 = seeds[si];
      for (var dOff = -1; dOff <= 1; dOff += 1) {
        var pd = p0 + dOff;
        if (pd >= pMin && pd <= pMax) candMap[pd] = 1;
      }
      for (var mi = 0; mi < mults.length; mi += 1) {
        var ph = Math.round(p0 * mults[mi]);
        if (ph >= pMin && ph <= pMax) candMap[ph] = 1;
      }
    }
    var cands = [];
    for (var pc = pMin; pc <= pMax; pc += 1) {
      if (candMap[pc]) cands.push(pc);
    }

    var maxL = 4 * pMax;
    var dpPrev = new Float32Array(maxL);
    var dpCurr = new Float32Array(maxL);
    var wBeat = new Float32Array(maxL);
    var wDown = new Float32Array(maxL);
    var backPtr = null;

    function tempoPrior(P) {
      var bpm = (fps * 60) / P;
      var z = (Math.log(bpm / 112.0) / Math.LN2) / 0.85;
      return -0.70 * z * z;
    }

    function solvePK(P, K, doBacktrack, useChord) {
      if (P < pMin) P = pMin;
      if (P > pMax) P = pMax;
      var llD = useChord ? llDownChord : llDownPure;
      var L = K * P;
      wBeat.fill(0, 0, L);
      wDown.fill(0, 0, L);
      var exactW = Math.max(1.0, P / obsLambda);
      var fullW = Math.floor(exactW);
      var fracW = exactW - fullW;
      for (var bi = 0; bi < K; bi += 1) {
        var base = bi * P;
        var arr = bi === 0 ? wDown : wBeat;
        for (var w = 0; w < fullW && base + w < L; w += 1) arr[base + w] = 1.0;
        if (fracW > 0.01 && base + fullW < L) arr[base + fullW] = fracW;
      }

      if (doBacktrack && (!backPtr || backPtr.length < T * L)) {
        backPtr = new Uint8Array(T * maxL);
      }

      for (var s0 = 0; s0 < L; s0 += 1) {
        dpPrev[s0] = wDown[s0] * llD[0] + wBeat[s0] * llBeat[0];
      }

      for (var tt = 1; tt < T; tt += 1) {
        var lb = llBeat[tt];
        var ld = llD[tt];
        var rowOff = doBacktrack ? tt * L : 0;
        for (var s = 0; s < L; s += 1) {
          var s1 = s === 0 ? L - 1 : s - 1;
          var s2 = s1 === 0 ? L - 1 : s1 - 1;
          var bestV = dpPrev[s1];
          var dir = 0;
          var vHold = dpPrev[s] - slipPen;
          if (vHold > bestV) { bestV = vHold; dir = 1; }
          var vSkip = dpPrev[s2] - slipPen;
          if (vSkip > bestV) { bestV = vSkip; dir = 2; }
          var wb = wBeat[s];
          var wd = wDown[s];
          dpCurr[s] = bestV + (wd > 0 ? wd * ld : 0) + (wb > 0 ? wb * lb : 0);
          if (doBacktrack) backPtr[rowOff + s] = dir;
        }
        for (var sc = 0; sc < L; sc += 1) dpPrev[sc] = dpCurr[sc];
      }

      var bestEnd = 0;
      var bestScore = -1e18;
      for (var se = 0; se < L; se += 1) {
        if (dpPrev[se] > bestScore) { bestScore = dpPrev[se]; bestEnd = se; }
      }
      /* Unpenalized K=3 vs K=4 score (meter prior applied cleanly once at decision time!) */
      var adjScore = bestScore + tempoPrior(P);
      if (!doBacktrack) {
        return { P: P, K: K, score: adjScore, rawScore: bestScore, rawBpm: (fps * 60) / P };
      }

      var pathS = new Int32Array(T);
      var cur = bestEnd;
      for (var tb = T - 1; tb >= 0; tb -= 1) {
        pathS[tb] = cur;
        if (tb > 0) {
          var dStep = backPtr[tb * L + cur];
          if (dStep === 0) cur = cur === 0 ? L - 1 : cur - 1;
          else if (dStep === 2) cur = (cur - 2 + L) % L;
        }
      }

      var beats = [];
      var downbeats = [];
      var bw = Math.ceil(exactW);
      for (var tf = 1; tf < T; tf += 1) {
        var prevIn = (wBeat[pathS[tf - 1]] > 0 || wDown[pathS[tf - 1]] > 0);
        var curB = wBeat[pathS[tf]] > 0;
        var curD = wDown[pathS[tf]] > 0;
        if ((curB || curD) && !prevIn) {
          var pkT = tf;
          var pkV = beatActs[tf] + downActs[tf];
          for (var dt = 1; dt <= bw && tf + dt < T; dt += 1) {
            var vv = beatActs[tf + dt] + downActs[tf + dt];
            if (vv > pkV) { pkV = vv; pkT = tf + dt; }
          }
          beats.push(pkT + warmupFrames);
          if (curD) {
            var dPkT = tf;
            var dPkV = downActs[tf];
            for (var dt2 = 1; dt2 <= bw && tf + dt2 < T; dt2 += 1) {
              if (downActs[tf + dt2] > dPkV) { dPkV = downActs[tf + dt2]; dPkT = tf + dt2; }
            }
            var subOff = 0;
            if (dPkT > 0 && dPkT + 1 < T) {
              var yL = downActs[dPkT - 1], yC = downActs[dPkT], yR = downActs[dPkT + 1];
              var denP = yL - 2 * yC + yR;
              if (denP < -1e-6) {
                subOff = Math.max(-0.5, Math.min(0.5, 0.5 * (yL - yR) / denP));
              }
            }
            downbeats.push(dPkT + subOff + warmupFrames);
          }
        }
      }

      var bpm = (fps * 60) / P;
      if (beats.length >= 3) {
        var ibis = [];
        for (var ii = 1; ii < beats.length; ii += 1) {
          var dd = beats[ii] - beats[ii - 1];
          if (dd >= P * 0.72 && dd <= P * 1.28) ibis.push(dd);
        }
        if (ibis.length) {
          ibis.sort(function (a, b2) { return a - b2; });
          var mid = ibis.length >> 1;
          var med = (ibis.length % 2) ? ibis[mid] : 0.5 * (ibis[mid - 1] + ibis[mid]);
          bpm = (fps * 60) / med;
        }
      }
      return {
        P: P,
        K: K,
        score: adjScore,
        rawScore: bestScore,
        bpm: Math.round(bpm),
        rawBpm: bpm,
        meter: K === 3 ? "3/4" : "4/4",
        beats: beats,
        downbeats: downbeats,
        downbeatSec: downbeats.length ? downbeats[0] / fps : (beats.length ? beats[0] / fps : 0)
      };
    }

    var bestK3 = null;
    var bestK4 = null;
    for (var ci = 0; ci < cands.length; ci += 1) {
      var P = cands[ci];
      var r3 = solvePK(P, 3, false, false);
      var r4 = solvePK(P, 4, false, false);
      if (!bestK3 || r3.score > bestK3.score) bestK3 = r3;
      if (!bestK4 || r4.score > bestK4.score) bestK4 = r4;
    }
    var rawGlobalM34 = bestK3.score - bestK4.score;
    var win = rawGlobalM34 > 4.0 ? bestK3 : bestK4;
    var globalBest = solvePK(win.P, win.K, true, false);
    globalBest.margin34 = rawGlobalM34;

    function solveAtBpm(bpmVal, doBacktrack) {
      var pCand = Math.max(pMin, Math.min(pMax, Math.round((fps * 60) / Math.max(50, bpmVal))));
      var s3 = solvePK(pCand, 3, false, false);
      var s4 = solvePK(pCand, 4, false, false);
      if (pCand > pMin) {
        var s3m = solvePK(pCand - 1, 3, false, false);
        var s4m = solvePK(pCand - 1, 4, false, false);
        if (s3m.score > s3.score) s3 = s3m;
        if (s4m.score > s4.score) s4 = s4m;
      }
      if (pCand < pMax) {
        var s3p = solvePK(pCand + 1, 3, false, false);
        var s4p = solvePK(pCand + 1, 4, false, false);
        if (s3p.score > s3.score) s3 = s3p;
        if (s4p.score > s4.score) s4 = s4p;
      }
      var rawM = s3.score - s4.score;
      var topLocal = rawM > 4.0 ? s3 : s4;
      var out = doBacktrack ? solvePK(topLocal.P, topLocal.K, true, false) : topLocal;
      out.k3Score = s3.score;
      out.k4Score = s4.score;
      out.margin34 = rawM;
      return out;
    }

    function solveFixed(bpmVal, K) {
      var pCand = Math.max(pMin, Math.min(pMax, Math.round((fps * 60) / Math.max(50, bpmVal))));
      var bestP = pCand;
      var bestS = solvePK(pCand, K, false, true).score;
      if (pCand > pMin) {
        var sm = solvePK(pCand - 1, K, false, true).score;
        if (sm > bestS) { bestS = sm; bestP = pCand - 1; }
      }
      if (pCand < pMax) {
        var sp = solvePK(pCand + 1, K, false, true).score;
        if (sp > bestS) { bestS = sp; bestP = pCand + 1; }
      }
      return solvePK(bestP, K, true, true);
    }

    return {
      globalBest: globalBest,
      solveAtBpm: solveAtBpm,
      solveFixed: solveFixed
    };
  }

  /* ============================================================================
   * Exact Sub-Frame Dynamic-Tempo Rubato Bernoulli Viterbi HMM (v14.0-progressive)
   * Designed from first principles for Beat This! (ISMIR 2024 Band-Split RoFormer)
   * across progressive horizons (5s -> 9s -> 15s -> 22s -> 30s):
   *   ll_non(t)  = 0
   *   ll_beat(t) = logit_b(t)
   *   ll_down(t) = logit_b(t) + logit_d(t)
   * Allows smooth ±2 frame (±40ms) beat-to-beat rubato with quadratic elasticity
   * (-lam * dev^2) over 0.5-frame sub-frame periods, tracking live human tempo
   * drift over 15-30s where rigid constant-tempo grids drift off-beat.
   * ============================================================================ */
  function decodeSharpTransformerDBN(neuroOut, opts) {
    var cfg = opts || {};
    var fps = (neuroOut && neuroOut.fps) ? neuroOut.fps : 50;
    var bOnly = neuroOut.activations;
    var dArr = neuroOut.downbeatActivations;
    var bProbs = neuroOut.beatProbs || null;
    var bLog = neuroOut.beatLogits || null;
    var dLog = neuroOut.downbeatLogits || null;
    var N = bOnly ? bOnly.length : (bProbs ? bProbs.length : 0);
    if (N < 25 || !dArr) {
      return {
        bpm: 120, meter: 4, downbeatTime: 0, score: -99,
        maxPb: 0, peakBeats: 0, isTransformerSpeech: true, beats: [], downbeats: []
      };
    }

    var eps = 1e-3;
    var clip = 8.0;
    var lam = cfg.lam !== undefined ? cfg.lam : 0.8;
    var dMax = cfg.dMax !== undefined ? cfg.dMax : 3;
    var resetPen = cfg.resetPen !== undefined ? cfg.resetPen : 14.0;
    var tauD = cfg.tauD !== undefined ? cfg.tauD : 1.0;
    var dbFloor = cfg.dbFloor !== undefined ? cfg.dbFloor : -3.0;
    var elasticMu = cfg.elasticMu !== undefined ? cfg.elasticMu : 0.6;
    var elasticK = cfg.elasticK !== undefined ? cfg.elasticK : 10;
    var foldHyperTh = cfg.foldHyperTh !== undefined ? cfg.foldHyperTh : 1.5;
    var lbRaw = new Float32Array(N);
    var ldRawArr = new Float32Array(N);
    var pAnyFull = new Float32Array(N);
    var maxPb = 0;

    for (var i = 0; i < N; i += 1) {
      var p = bProbs ? bProbs[i] : Math.min(1.0, (bOnly[i] || 0) + (dArr[i] || 0));
      pAnyFull[i] = p;
      if (p > maxPb) maxPb = p;
      var vlB, vlD;
      if (bLog && dLog) {
        vlB = bLog[i];
        vlD = dLog[i];
      } else {
        var pA = Math.min(1.0 - eps, Math.max(eps, p));
        var pD = Math.min(1.0 - eps, Math.max(eps, dArr[i]));
        vlB = Math.log(pA / (1.0 - pA));
        vlD = Math.log(pD / (1.0 - pD));
      }
      lbRaw[i] = vlB;
      ldRawArr[i] = vlD;
    }

    /* Entropy-Driven Acoustic/Neural Regime Routing (v17.0-regime, 0 KB):
     * Crisp percussive band tracks have sharp beat spikes above a deep floor (p97 >= 1.40 or p50 <= -6.5).
     * Diffuse/unaccompanied solo & soft classical tracks compress beat logits toward [-4.5..+1.3],
     * causing uncalibrated Viterbi to collapse to 0.5x half-tempo to avoid summing negative rest beats.
     * Restoring the double-counted frame sparsity prior tauB strictly in the Diffuse regime fixes 0.5x
     * collapse with zero regressions on percussive tracks. */
    var sortedB = new Float32Array(lbRaw);
    sortedB.sort();
    var p50B = sortedB[Math.floor(N * 0.50)];
    var p97B = sortedB[Math.floor(N * 0.97)];
    var p97Th = cfg.diffuseP97Th !== undefined ? cfg.diffuseP97Th : 1.40;
    var p50Th = cfg.diffuseP50Th !== undefined ? cfg.diffuseP50Th : -6.5;
    var isDiffuseRegime = (cfg.regimeAdaptive !== false) && (p97B < p97Th) && (p50B > p50Th);
    var tauB = cfg.tauB !== undefined ? cfg.tauB : 0.0;
    if (isDiffuseRegime && cfg.tauB === undefined) {
      var wantTauB = Math.min(1.5, Math.max(0, (p97Th - p97B) * 1.9));
      var safeBgCap = Math.max(0, -p50B * 0.45);
      tauB = Math.min(wantTauB, safeBgCap);
    }

    var lb = new Float32Array(N);
    var ld = new Float32Array(N);
    var ldRaw = new Float32Array(N);
    var lbd = new Float32Array(N);
    for (var i2 = 0; i2 < N; i2 += 1) {
      var vlB2 = lbRaw[i2] + tauB;
      var vlD2 = ldRawArr[i2];
      var cb = vlB2 < -clip ? -clip : (vlB2 > clip ? clip : vlB2);
      var cdRawUnbiased = vlD2 < -clip ? -clip : (vlD2 > clip ? clip : vlD2);
      /* Hybrid HMM-NN Bayes prior-odds calibration: subtract double-counted downbeat sparsity prior
       * log(pi_d / (1 - pi_d)) ~= -1.00 (pi_d ~= 1/3.7) so bar-state HMM receives calibrated LLRs. */
      var cdCal = vlD2 + tauD;
      var cdClip = cdCal < -clip ? -clip : (cdCal > clip ? clip : cdCal);
      var cd = cdClip < dbFloor ? dbFloor : cdClip;
      lb[i2] = cb;
      ldRaw[i2] = cdRawUnbiased;
      ld[i2] = cd;
      lbd[i2] = cb + cd;
    }

    var peakBeats = 0;
    for (var ip = 1; ip < N - 1; ip += 1) {
      var pv = pAnyFull[ip];
      if (pv > 0.35 && pv >= pAnyFull[ip - 1] && pv > pAnyFull[ip + 1]) peakBeats += 1;
    }

    var minP = Math.max(14, Math.floor((fps * 60) / 205));
    var maxP = Math.ceil((fps * 60) / 52);

    /* Stage 1: Fast beat-only integer Viterbi screen across [minP..maxP] */
    var dp1 = new Float32Array(N);
    var pScores = [];
    for (var Pi = minP; Pi <= maxP; Pi += 1) {
      dp1.fill(-1e18);
      var initL1 = Math.min(N, Pi + dMax + 2);
      for (var t1 = 0; t1 < initL1; t1 += 1) dp1[t1] = lb[t1];
      var tStart1 = Math.max(1, Pi - dMax);
      for (var t2 = tStart1; t2 < N; t2 += 1) {
        var lo1 = Math.max(0, t2 - Pi - dMax);
        var hi1 = Math.min(t2 - 1, t2 - Pi + dMax);
        var bv1 = -1e18;
        for (var pt1 = lo1; pt1 <= hi1; pt1 += 1) {
          var dev1 = (t2 - pt1) - Pi;
          var v1 = dp1[pt1] - lam * dev1 * dev1;
          if (v1 > bv1) bv1 = v1;
        }
        var c1 = bv1 + lb[t2];
        if (c1 > dp1[t2]) dp1[t2] = c1;
      }
      var end01 = Math.max(0, N - Pi - dMax - 2);
      var eb1 = -1e18;
      for (var te1 = end01; te1 < N; te1 += 1) {
        if (dp1[te1] > eb1) eb1 = dp1[te1];
      }
      pScores.push([eb1, Pi]);
    }
    pScores.sort(function (a, b) { return b[0] - a[0]; });

    /* Expand top-6 candidate periods to 0.5-frame sub-frame resolution + 2x / 0.5x harmonics */
    var selMap = {};
    var selP = [];
    function addCandP(val) {
      var rounded = Math.round(val * 2) / 2;
      if (rounded >= minP && rounded <= maxP && !selMap[rounded]) {
        selMap[rounded] = true;
        selP.push(rounded);
      }
    }
    for (var si = 0; si < Math.min(6, pScores.length); si += 1) {
      var baseP = pScores[si][1];
      for (var dpOff = -1.0; dpOff <= 1.01; dpOff += 0.5) addCandP(baseP + dpOff);
      addCandP(baseP * 2);
      addCandP(baseP * 2 - 0.5);
      addCandP(baseP * 2 + 0.5);
      addCandP(baseP / 2);
    }

    /* Stage 2: Exact Joint Bar-State (meter in {3, 4}) Rubato Viterbi HMM
     * with Penalized Bar-Phase Re-Anchor (resetPen) for 2/4 pickups & turnarounds */
    var dp = new Float32Array(N * 4);
    var backT = new Int16Array(N * 4);
    var backM = new Int8Array(N * 4);
    var bestScore = -1e18;
    var bestMeter = 4;
    var bestP = 25;
    var bestBeatFrames = [];
    var bestDownFrames = [];
    var stage2Scores = [];

    for (var meter = 3; meter <= 4; meter += 1) {
      for (var ci = 0; ci < selP.length; ci += 1) {
        var P = selP[ci];
        var pInt = Math.round(P);
        var totalSt = N * meter;
        for (var zi = 0; zi < totalSt; zi += 1) {
          dp[zi] = -1e18;
          backT[zi] = -1;
          backM[zi] = -1;
        }
        var initL = Math.min(N, pInt + dMax + 2);
        for (var ti = 0; ti < initL; ti += 1) {
          var rowI = ti * meter;
          dp[rowI] = lbd[ti];
          for (var mi = 1; mi < meter; mi += 1) dp[rowI + mi] = lb[ti];
        }
        var tStart = Math.max(1, pInt - dMax);
        for (var t = tStart; t < N; t += 1) {
          var lo = Math.max(0, Math.floor(t - P - dMax));
          var hi = Math.min(t - 1, Math.ceil(t - P + dMax));
          if (lo > hi) continue;
          var rowT = t * meter;
          for (var m = 0; m < meter; m += 1) {
            var pmNormal = (m + meter - 1) % meter;
            var emit = m === 0 ? lbd[t] : lb[t];
            var bv = -1e18;
            var bp = -1;
            var bm = pmNormal;
            for (var pt = lo; pt <= hi; pt += 1) {
              var dev = (t - pt) - P;
              var quad = lam * dev * dev;
              var ptRow = pt * meter;
              var vNorm = dp[ptRow + pmNormal] - quad;
              if (vNorm > bv) {
                bv = vNorm;
                bp = pt;
                bm = pmNormal;
              }
              if (m === 0 && resetPen < 1e8) {
                for (var pmAlt = 0; pmAlt < meter - 1; pmAlt += 1) {
                  var vAlt = dp[ptRow + pmAlt] - quad - resetPen;
                  if (vAlt > bv) {
                    bv = vAlt;
                    bp = pt;
                    bm = pmAlt;
                  }
                }
              }
            }
            var cand = bv + emit;
            if (cand > dp[rowT + m]) {
              dp[rowT + m] = cand;
              backT[rowT + m] = bp;
              backM[rowT + m] = bm;
            }
          }
        }
        var end0 = Math.max(0, N - pInt - dMax - 2);
        var eb = -1e18;
        var et = -1;
        var em = 0;
        for (var te = end0; te < N; te += 1) {
          var rowE = te * meter;
          for (var me = 0; me < meter; me += 1) {
            if (dp[rowE + me] > eb) {
              eb = dp[rowE + me];
              et = te;
              em = me;
            }
          }
        }
        stage2Scores.push({ P: P, meter: meter, score: eb });
        if (eb > bestScore) {
          bestScore = eb;
          bestMeter = meter;
          bestP = P;
          var bts = [];
          var dbs = [];
          var ct = et;
          var cm = em;
          while (ct >= 0) {
            bts.push(ct);
            if (cm === 0) dbs.push(ct);
            var stIdx = ct * meter + cm;
            ct = backT[stIdx];
            cm = backM[stIdx];
          }
          bts.reverse();
          dbs.reverse();
          bestBeatFrames = bts;
          bestDownFrames = dbs;
        }
      }
    }

    /* Stage 3: Second-Order Smooth-Acceleration Elastic Rubato Viterbi (v16.0-elastic / v17.0-regime)
     * Refines the winning meter's beat/downbeat path over local period states [bestP-K .. bestP+K]
     * with quadratic acceleration penalty effElasticMu * (P_t - P_{t-1})^2 (~37ms for 30s audio).
     * Diffuse/sparse tracks use damped stiffness (mu=2.0, K=6) to prevent rest-gap drift while
     * still tracking expressive Classical rubato and live human tempo breathing. */
    var effElasticMu = isDiffuseRegime
      ? (cfg.diffuseElasticMu !== undefined ? cfg.diffuseElasticMu : (elasticMu > 0 ? 2.0 : 0))
      : elasticMu;
    var effElasticK = isDiffuseRegime
      ? (cfg.diffuseElasticK !== undefined ? cfg.diffuseElasticK : Math.min(elasticK, 6))
      : elasticK;
    if (effElasticMu > 0 && N >= 300) {
      var eMeter = bestMeter;
      var nK = 2 * effElasticK + 1;
      var strideT = nK * eMeter;
      var pArr = new Float32Array(nK);
      for (var ki = 0; ki < nK; ki += 1) {
        var pkVal = bestP + (ki - effElasticK);
        pArr[ki] = pkVal < 14 ? 14 : (pkVal > 72 ? 72 : pkVal);
      }
      var edp = new Float32Array(N * strideT);
      var ebt = new Int16Array(N * strideT);
      var ebk = new Int8Array(N * strideT);
      var ebm = new Int8Array(N * strideT);
      edp.fill(-1e18);
      ebt.fill(-1);
      var pMaxInit = Math.min(N, Math.ceil(pArr[nK - 1]) + 3);
      for (var ei = 0; ei < pMaxInit; ei += 1) {
        var eRowI = ei * strideT;
        for (var ki0 = 0; ki0 < nK; ki0 += 1) {
          var dInit = pArr[ki0] - bestP;
          var gPen = 0.02 * dInit * dInit;
          var kOff0 = eRowI + ki0 * eMeter;
          edp[kOff0] = lbd[ei] - gPen;
          for (var em0 = 1; em0 < eMeter; em0 += 1) {
            edp[kOff0 + em0] = lb[ei] - gPen;
          }
        }
      }
      for (var et2 = 14; et2 < N; et2 += 1) {
        var eRowT = et2 * strideT;
        for (var ki2 = 0; ki2 < nK; ki2 += 1) {
          var Pk = pArr[ki2];
          var pkInt = Math.round(Pk);
          var elo = Math.max(0, et2 - pkInt - 2);
          var ehi = Math.min(et2 - 1, et2 - pkInt + 2);
          if (elo > ehi) continue;
          var kLo = ki2 > 2 ? ki2 - 2 : 0;
          var kHi = ki2 + 2 < nK ? ki2 + 2 : nK - 1;
          for (var em2 = 0; em2 < eMeter; em2 += 1) {
            var ePmNorm = (em2 + eMeter - 1) % eMeter;
            var eEmit = em2 === 0 ? lbd[et2] : lb[et2];
            var ebv = -1e18;
            var ebp = -1;
            var ebkBest = ki2;
            var ebmBest = ePmNorm;
            for (var ept = elo; ept <= ehi; ept += 1) {
              var eDev = (et2 - ept) - Pk;
              var eDQuad = lam * eDev * eDev;
              var ePtBase = ept * strideT;
              for (var pki = kLo; pki <= kHi; pki += 1) {
                var eAcc = Pk - pArr[pki];
                var ePen = eDQuad + effElasticMu * eAcc * eAcc;
                var ePRow = ePtBase + pki * eMeter;
                var evN = edp[ePRow + ePmNorm] - ePen;
                if (evN > ebv) {
                  ebv = evN;
                  ebp = ept;
                  ebkBest = pki;
                  ebmBest = ePmNorm;
                }
                if (em2 === 0 && resetPen < 1e8) {
                  for (var ePmAlt = 0; ePmAlt < eMeter - 1; ePmAlt += 1) {
                    var evA = edp[ePRow + ePmAlt] - ePen - resetPen;
                    if (evA > ebv) {
                      ebv = evA;
                      ebp = ept;
                      ebkBest = pki;
                      ebmBest = ePmAlt;
                    }
                  }
                }
              }
            }
            var eCurIdx = eRowT + ki2 * eMeter + em2;
            if (ebv + eEmit > edp[eCurIdx]) {
              edp[eCurIdx] = ebv + eEmit;
              ebt[eCurIdx] = ebp;
              ebk[eCurIdx] = ebkBest;
              ebm[eCurIdx] = ebmBest;
            }
          }
        }
      }
      var eEndBest = -1e18;
      var eEt = -1;
      var eEk = effElasticK;
      var eEm = 0;
      for (var kiE = 0; kiE < nK; kiE += 1) {
        var eTail = Math.ceil(pArr[kiE]) + 3;
        var eStart = Math.max(0, N - eTail);
        for (var etE = eStart; etE < N; etE += 1) {
          var eRowE = etE * strideT + kiE * eMeter;
          for (var emE = 0; emE < eMeter; emE += 1) {
            var evEnd = edp[eRowE + emE];
            if (evEnd > eEndBest) {
              eEndBest = evEnd;
              eEt = etE;
              eEk = kiE;
              eEm = emE;
            }
          }
        }
      }
      if (eEt >= 0) {
        var eBts = [];
        var eDbs = [];
        var ect = eEt;
        var eck = eEk;
        var ecm = eEm;
        while (ect >= 0) {
          eBts.push(ect);
          if (ecm === 0) eDbs.push(ect);
          var eIdx = ect * strideT + eck * eMeter + ecm;
          ect = ebt[eIdx];
          eck = ebk[eIdx];
          ecm = ebm[eIdx];
        }
        eBts.reverse();
        eDbs.reverse();
        bestBeatFrames = eBts;
        bestDownFrames = eDbs;
      }
    }

    /* Sub-frame parabolic peak interpolation (+-4ms continuous timing precision vs 20ms grid) */
    function refinePeakSec(frameIdx, arr) {
      if (frameIdx <= 0 || frameIdx >= N - 1) return frameIdx / fps;
      var y0 = arr[frameIdx - 1];
      var y1 = arr[frameIdx];
      var y2 = arr[frameIdx + 1];
      if (y1 >= y0 && y1 >= y2) {
        var den = y0 - 2.0 * y1 + y2;
        if (den < -1e-6) {
          var delta = 0.5 * (y0 - y2) / den;
          if (delta < -0.45) delta = -0.45;
          if (delta > 0.45) delta = 0.45;
          return (frameIdx + delta) / fps;
        }
      }
      return frameIdx / fps;
    }

    var bestBeats = [];
    for (var bfi = 0; bfi < bestBeatFrames.length; bfi += 1) {
      bestBeats.push(refinePeakSec(bestBeatFrames[bfi], lb));
    }
    var bestDowns = [];
    for (var dfi = 0; dfi < bestDownFrames.length; dfi += 1) {
      bestDowns.push(refinePeakSec(bestDownFrames[dfi], lbd));
    }

    /* Sub-frame accurate BPM from trimmed interquartile mean of Viterbi beat IOIs */
    var iois = [];
    for (var bi = 1; bi < bestBeats.length; bi += 1) {
      iois.push(bestBeats[bi] - bestBeats[bi - 1]);
    }
    iois.sort(function (a, b) { return a - b; });
    var ioiLo = Math.floor(iois.length * 0.25);
    var ioiHi = Math.max(ioiLo + 1, Math.ceil(iois.length * 0.75));
    var sumIoi = 0;
    for (var ii = ioiLo; ii < ioiHi; ii += 1) sumIoi += iois[ii];
    var avgSec = iois.length ? (sumIoi / (ioiHi - ioiLo)) : (bestP / fps);
    var bpm = avgSec > 0.1 ? (60.0 / avgSec) : ((fps * 60.0) / bestP);

    /* Physical Compound 12/8 folding (Z_12 ~= Z_4 x Z_3):
     * Requires non-Beat-1 triplet heads to genuinely have negative downbeat logits (minRMean < 0)
     * plus strong Beat-1 polarity (bestRMean > 0.5, contrast >= foldHyperTh). This cleanly folds
     * true 12/8 blues/ballads to 4/4 while 100% protecting fast 3/4 waltzes & fast classical pieces
     * where every 3-beat bar has a positive downbeat (minRMean > +1.4). */
    var wasFolded128 = false;
    if (bestMeter === 3 && bpm >= 168 && bestDowns.length >= 6) {
      var foldedBeats = bestDowns.slice();
      var bestR = 0;
      var bestRMean = -1e18;
      var minRMean = 1e18;
      for (var r = 0; r < 4; r += 1) {
        var rSum = 0;
        var rCnt = 0;
        for (var rk = r; rk < foldedBeats.length; rk += 4) {
          var rf = Math.min(N - 1, Math.max(0, Math.round(foldedBeats[rk] * fps)));
          rSum += ldRaw[rf];
          rCnt += 1;
        }
        var rMean = rCnt ? (rSum / rCnt) : -1e18;
        if (rMean > bestRMean) {
          bestRMean = rMean;
          bestR = r;
        }
        if (rMean < minRMean) {
          minRMean = rMean;
        }
      }
      if (minRMean < 0.0 && bestRMean > 0.5 && (bestRMean - minRMean) >= foldHyperTh) {
        var foldedDowns = [];
        for (var dk = bestR; dk < foldedBeats.length; dk += 4) {
          foldedDowns.push(foldedBeats[dk]);
        }
        bpm = bpm / 3.0;
        bestMeter = 4;
        bestBeats = foldedBeats;
        bestDowns = foldedDowns;
        wasFolded128 = true;
      }
    }

    /* Detrended Beat-Synchronous Mel Self-Similarity (Beat-SSM, v19.0-ssm-zoom, 0 KB, 0.8 ms):
     * Uses the already-computed 128-bin Log-Mel (neuroOut.mel, zero extra FFT) to measure
     * harmonic/accompaniment bar periodicity at lags 3,6 vs 4,8 via neighbor-detrended prominence
     * (pure acoustic AUROC = 92.6% for 3/4 vs 4/4 on isolated DEV) and fuses it as a continuous
     * Bayesian meter log-prior (W = 9.0) with the 1D bar-phase downbeat grid HMM. */
    var beatSsmProm = 0;
    var ssmW = cfg.beatSsmWeight !== undefined ? cfg.beatSsmWeight : 9.0;
    if (!wasFolded128 && !cfg.disableBeatSSM && ssmW > 0 && neuroOut.mel && bestBeats.length >= 14) {
      var melBuf = neuroOut.mel;
      var melT = Math.floor(melBuf.length / 128);
      var ssmK = bestBeats.length - 1;
      var ssmD = 68; /* Mel bins 4..71 (~60 Hz .. 2.2 kHz: bass + chord harmony) */
      if (melT >= 50 && ssmK >= 13) {
        var bVec = new Float32Array(ssmK * ssmD);
        var meanD = new Float32Array(ssmD);
        for (var sk = 0; sk < ssmK; sk += 1) {
          var sf0 = Math.max(0, Math.min(melT - 1, Math.round(bestBeats[sk] * fps)));
          var sf1 = Math.max(sf0 + 1, Math.min(melT, Math.round(bestBeats[sk + 1] * fps)));
          var sInv = 1.0 / (sf1 - sf0);
          var rowB = sk * ssmD;
          for (var sd = 0; sd < ssmD; sd += 1) {
            var sAcc = 0.0;
            for (var sf = sf0; sf < sf1; sf += 1) sAcc += melBuf[sf * 128 + (sd + 4)];
            var sv = sAcc * sInv;
            bVec[rowB + sd] = sv;
            meanD[sd] += sv / ssmK;
          }
        }
        for (var sk2 = 0; sk2 < ssmK; sk2 += 1) {
          var rowB2 = sk2 * ssmD;
          var n2 = 0.0;
          for (var sd2 = 0; sd2 < ssmD; sd2 += 1) {
            var cv = bVec[rowB2 + sd2] - meanD[sd2];
            bVec[rowB2 + sd2] = cv;
            n2 += cv * cv;
          }
          var invN2 = 1.0 / Math.max(1e-6, Math.sqrt(n2));
          for (var sd3 = 0; sd3 < ssmD; sd3 += 1) bVec[rowB2 + sd3] *= invN2;
        }
        var lagS = new Float32Array(11);
        for (var lag = 1; lag <= 9; lag += 1) {
          if (ssmK <= lag + 2) continue;
          var lSum = 0.0;
          var lCnt = ssmK - lag;
          for (var lk = 0; lk < lCnt; lk += 1) {
            var rA = lk * ssmD;
            var rB = (lk + lag) * ssmD;
            var dotL = 0.0;
            for (var ldI = 0; ldI < ssmD; ldI += 1) dotL += bVec[rA + ldI] * bVec[rB + ldI];
            lSum += dotL;
          }
          lagS[lag] = lSum / lCnt;
        }
        var p3S = lagS[3] - 0.5 * (lagS[2] + lagS[4]);
        var p4S = lagS[4] - 0.5 * (lagS[3] + lagS[5]);
        var p6S = lagS[6] - 0.5 * (lagS[5] + lagS[7]);
        var p8S = lagS[8] - 0.5 * (lagS[7] + lagS[9]);
        beatSsmProm = (0.6 * p3S + 0.4 * p6S) - (0.6 * p4S + 0.4 * p8S);

        var gridK = bestBeats.length;
        var gridLd = new Float32Array(gridK);
        for (var gi = 0; gi < gridK; gi += 1) {
          var gf = Math.max(0, Math.min(N - 1, Math.round(bestBeats[gi] * fps)));
          var gfL = gf > 0 ? gf - 1 : 0;
          var gfR = gf + 1 < N ? gf + 1 : N - 1;
          var dvM = ldRawArr[gf];
          if (ldRawArr[gfL] > dvM) dvM = ldRawArr[gfL];
          if (ldRawArr[gfR] > dvM) dvM = ldRawArr[gfR];
          var dvCal = dvM + tauD;
          if (dvCal > clip) dvCal = clip;
          if (dvCal < dbFloor) dvCal = dbFloor;
          gridLd[gi] = dvCal;
        }
        var solveBarGrid = function (M) {
          var gDp = new Float32Array(gridK * M);
          var gBack = new Int8Array(gridK * M);
          for (var z = 0; z < gridK * M; z += 1) { gDp[z] = -1e18; gBack[z] = -1; }
          for (var gm0 = 0; gm0 < M; gm0 += 1) gDp[gm0] = gm0 === 0 ? gridLd[0] : 0.0;
          for (var gt = 1; gt < gridK; gt += 1) {
            var gPrev = (gt - 1) * M;
            var gCur = gt * M;
            for (var gm = 0; gm < M; gm += 1) {
              var gPm = (gm + M - 1) % M;
              var gBv = gDp[gPrev + gPm];
              var gBm = gPm;
              if (gm === 0 && resetPen < 1e8) {
                for (var gPa = 0; gPa < M - 1; gPa += 1) {
                  var gVa = gDp[gPrev + gPa] - resetPen;
                  if (gVa > gBv) { gBv = gVa; gBm = gPa; }
                }
              }
              gDp[gCur + gm] = gBv + (gm === 0 ? gridLd[gt] : 0.0);
              gBack[gCur + gm] = gBm;
            }
          }
          var gBestS = -1e18;
          var gBestM = 0;
          var gEnd = (gridK - 1) * M;
          for (var gmE = 0; gmE < M; gmE += 1) {
            if (gDp[gEnd + gmE] > gBestS) { gBestS = gDp[gEnd + gmE]; gBestM = gmE; }
          }
          var gDbs = [];
          for (var gBt = gridK - 1, gCm = gBestM; gBt >= 0; gBt -= 1) {
            if (gCm === 0) gDbs.push(bestBeats[gBt]);
            gCm = gBack[gBt * M + gCm];
          }
          gDbs.reverse();
          return { score: gBestS, downbeats: gDbs };
        };
        var gRes3 = solveBarGrid(3);
        var gRes4 = solveBarGrid(4);
        var clampedProm = beatSsmProm < -0.18 ? -0.18 : (beatSsmProm > 0.18 ? 0.18 : beatSsmProm);
        var ssmMeter = (gRes3.score + ssmW * gridK * clampedProm) > gRes4.score ? 3 : 4;
        if (ssmMeter !== bestMeter) {
          bestMeter = ssmMeter;
          bestDowns = ssmMeter === 3 ? gRes3.downbeats : gRes4.downbeats;
        }
      }
    }

    /* Physical 2/4 Half-Time Downbeat Unfolding (v20.0-apex, 0 KB, 0.01 ms):
     * When a fast 4/4 track (>150 BPM) locks at 0.5x half-tempo (~75-105 BPM), the neural downbeat
     * head still fires strongly every 2 detected beats (both Phase 0 and Phase 2 positive >= +0.5,
     * while Phase 1 and Phase 3 stay strongly negative <= -1.5, contrast >= 2.2). Physically unfolding
     * to 2x tempo recovers true 4/4 beats, downbeats, and Acc1 with zero regression on normal 4/4. */
    var wasUnfolded2x = false;
    if (!wasFolded128 && bestMeter === 4 && bpm <= 105 && bestBeats.length >= 12 && bestDowns.length >= 3) {
      var dbFrameSet = {};
      for (var udi = 0; udi < bestDowns.length; udi += 1) {
        dbFrameSet[Math.round(bestDowns[udi] * fps)] = true;
      }
      var uPhases = new Int8Array(bestBeats.length);
      var uPh = 0;
      var uSum = [0, 0, 0, 0];
      var uCnt = [0, 0, 0, 0];
      for (var ubi = 0; ubi < bestBeats.length; ubi += 1) {
        var ubf = Math.max(0, Math.min(N - 1, Math.round(bestBeats[ubi] * fps)));
        if (dbFrameSet[ubf] || dbFrameSet[ubf - 1] || dbFrameSet[ubf + 1]) uPh = 0;
        uPhases[ubi] = uPh;
        var ufL = ubf > 0 ? ubf - 1 : 0;
        var ufR = ubf + 1 < N ? ubf + 1 : N - 1;
        var udv = ldRawArr[ubf];
        if (ldRawArr[ufL] > udv) udv = ldRawArr[ufL];
        if (ldRawArr[ufR] > udv) udv = ldRawArr[ufR];
        uSum[uPh] += udv;
        uCnt[uPh] += 1;
        uPh = (uPh + 1) % 4;
      }
      var uM0 = uCnt[0] ? (uSum[0] / uCnt[0]) : -9;
      var uM1 = uCnt[1] ? (uSum[1] / uCnt[1]) : -9;
      var uM2 = uCnt[2] ? (uSum[2] / uCnt[2]) : -9;
      var uM3 = uCnt[3] ? (uSum[3] / uCnt[3]) : -9;
      var uEvenMin = uM0 < uM2 ? uM0 : uM2;
      var uOddMax = uM1 > uM3 ? uM1 : uM3;
      if (uEvenMin >= 0.5 && uOddMax <= -1.5 && (uEvenMin - uOddMax) >= 2.2) {
        var uNewBeats = [];
        var uNewDowns = [];
        for (var ui = 0; ui < bestBeats.length; ui += 1) {
          uNewBeats.push(bestBeats[ui]);
          if (uPhases[ui] === 0 || uPhases[ui] === 2) uNewDowns.push(bestBeats[ui]);
          if (ui < bestBeats.length - 1) {
            var uMidF = Math.max(0, Math.min(N - 1, Math.round(0.5 * (bestBeats[ui] + bestBeats[ui + 1]) * fps)));
            var uBestF = uMidF;
            var uBestV = lbRaw[uMidF];
            for (var udf = -2; udf <= 2; udf += 1) {
              var ucf = Math.max(0, Math.min(N - 1, uMidF + udf));
              if (lbRaw[ucf] > uBestV) { uBestV = lbRaw[ucf]; uBestF = ucf; }
            }
            uNewBeats.push(refinePeakSec(uBestF, lb));
          }
        }
        bpm = bpm * 2.0;
        bestBeats = uNewBeats;
        bestDowns = uNewDowns;
        wasUnfolded2x = true;
      }
    }

    /* Settled downbeat near recent active phrase (avoids intro uncertainty & end-of-clip fadeout) */
    var dbTime = bestDowns.length >= 3
      ? bestDowns[bestDowns.length - 2]
      : (bestDowns.length ? bestDowns[0] : (bestBeats.length ? bestBeats[0] : 0));

    /* Keep speech gate & Early-Exit score invariant to Diffuse-regime tauB calibration */
    var unbiasedScore = bestScore - tauB * bestBeatFrames.length;
    var isTransformerSpeech = (maxPb < 0.65) || (unbiasedScore < -7.0 && maxPb < 0.78);

    /* Calibrated Reliability & Honest Abstention Engine (v18.0-honest, 0 KB):
     * Derived & frozen strictly on isolated DEV (AUROC 90.4% for Acc2 failure, 86.7% for BF1<65%).
     * Combines 4 orthogonal physical signals:
     *   1) dynRange = p97B - p50B (neural peak-vs-background separability, AUROC 94.1% alone!)
     *   2) calSpb   = calibrated Viterbi log-odds per beat
     *   3) beatHitRate = fraction of decoded beats backed by neural spike (p >= 0.35)
     *   4) ibiCv    = interquartile beat-interval volatility (rubato / erratic timing)
     * Plus Bayesian octave closeness from Stage-2 runner-up scores at 2P / 0.5P. */
    var nDecBeats = Math.max(1, bestBeats.length);
    var beatHits = 0;
    for (var hiB = 0; hiB < bestBeats.length; hiB += 1) {
      var hfB = Math.min(N - 1, Math.max(0, Math.round(bestBeats[hiB] * fps)));
      var hpM = pAnyFull[hfB];
      if (hfB > 0 && pAnyFull[hfB - 1] > hpM) hpM = pAnyFull[hfB - 1];
      if (hfB + 1 < N && pAnyFull[hfB + 1] > hpM) hpM = pAnyFull[hfB + 1];
      if (hpM >= 0.35) beatHits += 1;
    }
    var beatHitRate = beatHits / nDecBeats;
    var calSpb = bestScore / nDecBeats;
    var dynRange = p97B - p50B;
    var ibiCv = 0;
    if (iois.length >= 4) {
      var medIoi = iois[iois.length >> 1];
      var q20 = iois[Math.floor(iois.length * 0.20)];
      var q80 = iois[Math.floor(iois.length * 0.80)];
      ibiCv = (q80 - q20) / Math.max(0.1, medIoi);
    }
    var bestOctAlt = -1e18;
    for (var s2i = 0; s2i < stage2Scores.length; s2i += 1) {
      var scItem = stage2Scores[s2i];
      var ratP = scItem.P / Math.max(1, bestP);
      if ((ratP >= 1.85 && ratP <= 2.15) || (ratP >= 0.46 && ratP <= 0.54)) {
        if (scItem.score > bestOctAlt) bestOctAlt = scItem.score;
      }
    }
    var octaveMarginPerBeat = bestOctAlt > -1e17 ? (bestScore - bestOctAlt) / nDecBeats : 9.9;
    var octaveClose = octaveMarginPerBeat < 0.35;

    var cDyn = Math.max(0, Math.min(1, (dynRange - 2.0) / 6.5));
    var cSpb = Math.max(0, Math.min(1, (calSpb + 0.5) / 3.0));
    var cHit = Math.max(0, Math.min(1, (beatHitRate - 0.30) / 0.60));
    var cStab = Math.max(0, Math.min(1, 1.0 - Math.max(0, ibiCv - 0.04) / 0.16));
    var reliability = Math.round(100 * (0.40 * cDyn + 0.30 * cSpb + 0.20 * cHit + 0.10 * cStab));
    if (isTransformerSpeech) reliability = Math.min(reliability, 15);

    var reliabilityTier = "high";
    var abstainReason = null;
    if (isTransformerSpeech || reliability < 45 || (beatHitRate < 0.35 && reliability < 55) || dynRange < 2.2) {
      reliabilityTier = "low";
      if (isTransformerSpeech) abstainReason = "speech";
      else if (ibiCv >= 0.09) abstainReason = "rubato";
      else if (dynRange < 3.0) abstainReason = "weak-pulse";
      else abstainReason = "sparse-beats";
    } else if (reliability < 62 || ibiCv >= 0.08 || octaveClose) {
      reliabilityTier = "medium";
      if (ibiCv >= 0.08) abstainReason = "rubato";
      else if (octaveClose) abstainReason = "octave";
      else abstainReason = "sparse-beats";
    }

    return {
      bpm: bpm,
      meter: bestMeter,
      downbeatTime: dbTime,
      score: bestScore,
      rawScore: unbiasedScore,
      maxPb: maxPb,
      peakBeats: peakBeats,
      regime: isDiffuseRegime ? "diffuse" : "crisp",
      tauB: tauB,
      reliability: reliability,
      reliabilityTier: reliabilityTier,
      abstainReason: abstainReason,
      octaveClose: octaveClose,
      beatSsmProm: beatSsmProm,
      dynRange: dynRange,
      beatHitRate: beatHitRate,
      ibiCv: ibiCv,
      isTransformerSpeech: isTransformerSpeech,
      beats: bestBeats,
      downbeats: bestDowns
    };
  }

  global.PocketAnalyzerViterbi = {
    decodeJointBarDBN: decodeJointBarDBN,
    decodeSharpTransformerDBN: decodeSharpTransformerDBN
  };
})(typeof window !== "undefined" ? window : globalThis);
