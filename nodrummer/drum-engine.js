(function (global) {
  "use strict";

  /*
   * PocketDrumEngine v2.0 — Studio-Grade Procedural Acoustic Drum Engine
   * 4 warm sing-along kits (zero external samples, strict CSP & mobile safe):
   *  - cajon: Birch wooden box bass + palm edge slap + delayed wire buzz + dual-stroke egg shaker
   *  - brush: Velvety coated-head wire-brush sweep + damped jazz kick + dark B20 brushed ride
   *  - folk:  Punchy dry indie studio kit + dual-modal maple snare + B20 bronze hi-hat & crash
   *  - tape:  70s tea-towel dead snare + pillowy felt kick + dark wooly hat + warm tape saturation
   *
   * Acoustic architecture:
   *  - Pre-baked B20 bronze inharmonic beds (hat + frequency-damped crash) & pink/white noise
   *  - Synthesized 280ms stereo hardwood studio room ConvolverNode IR (normalize=false)
   *  - Warm console master bus: 32Hz sub-HPF -> 130Hz warmth -> 430Hz guitar/vocal scoop ->
   *    high-air rolloff -> asymmetric analog tape WaveShaper -> 16ms-attack SSL-style bus glue
   *  - Velocity-to-timbre dynamics, anti-machine-gun micro-variation, L/R hand bias,
   *    auto-descending 3-tom fill cascade, per-voice pocket micro-timing, true 8th/16th swing,
   *    responsive 2-beat tail fills, and optional 1-bar cross-stick count-in.
   */

  var GENTLE_GROOVES = {
    "quiet-ballad": true,
    "bossa-breeze": true,
    "waltz-34": true,
    "slow-68": true,
    "zen-minimal-pulse": true,
    "jazz-ride-swing": true
  };

  var PUSH_HAT_GROOVES = {
    "indie-drive": true,
    "fast-jrock-punk": true,
    "city-pop-funk": true,
    "classic-rock": true,
    "latin-samba-groove": true
  };

  var LAZY_POCKET_GROOVES = {
    "lofi-boombap": true,
    "warm-rnb-pocket": true,
    "reggae-onedrop": true,
    "modern-trap-808": true
  };

  var KIT_MASTER = {
    cajon: { roomLPF: 4600, roomGain: 0.40, warmDb: 1.6, airType: "highshelf", airHz: 9500, airDb: -2.6, drive: 1.05 },
    brush: { roomLPF: 5400, roomGain: 0.48, warmDb: 1.4, airType: "highshelf", airHz: 9800, airDb: -2.2, drive: 0.95 },
    folk:  { roomLPF: 5000, roomGain: 0.42, warmDb: 1.7, airType: "highshelf", airHz: 9600, airDb: -2.4, drive: 1.15 },
    tape:  { roomLPF: 3200, roomGain: 0.30, warmDb: 2.8, airType: "lowpass",   airHz: 6800, airDb:  0.0, drive: 1.52 }
  };

  var ROOM_SENDS = {
    kick:  { cajon: 0.10, brush: 0.14, folk: 0.09, tape: 0.06 },
    snare: { cajon: 0.24, brush: 0.32, folk: 0.28, tape: 0.18 },
    hat:   { cajon: 0.14, brush: 0.26, folk: 0.16, tape: 0.10 },
    rim:   { cajon: 0.22, brush: 0.28, folk: 0.24, tape: 0.15 },
    tom:   { cajon: 0.26, brush: 0.32, folk: 0.30, tape: 0.20 },
    crash: { cajon: 0.36, brush: 0.45, folk: 0.40, tape: 0.28 }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /* Deterministic fast PRNG for reproducible studio room IR */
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

  /* Pre-baked B20 bronze inharmonic partial bed for zero-oscillator hi-hat & brushed ride */
  function createBronzeHatBuffer(ctx, durationSec) {
    var sr = ctx.sampleRate;
    var len = Math.max(1, Math.floor(sr * durationSec));
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var freqs = [3120, 3890, 4610, 5430, 6280, 7190, 8140, 9320, 10680];
    var phases = [];
    var weights = [];
    var rng = mulberry32(20261202);
    for (var k = 0; k < freqs.length; k += 1) {
      phases.push(rng() * Math.PI * 2);
      weights.push(1.0 / (1.0 + 0.14 * k));
    }
    var twoPi = Math.PI * 2;
    var pk = 0.001;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      var shimmer = 1.0 + 0.12 * Math.sin(twoPi * 23 * t);
      var met = 0;
      for (var p = 0; p < freqs.length; p += 1) {
        met += Math.sin(twoPi * freqs[p] * t + phases[p]) * weights[p];
      }
      var noise = rng() * 2 - 1;
      var v = (met / 4.2) * shimmer * 0.72 + noise * 0.28;
      d[i] = v;
      var av = v < 0 ? -v : v;
      if (av > pk) pk = av;
    }
    var sc = 0.9 / pk;
    for (var j = 0; j < len; j += 1) d[j] *= sc;
    return buf;
  }

  /* Pre-baked 14-partial B20 bronze crash with realistic frequency-dependent natural damping */
  function createBronzeCrashBuffer(ctx, durationSec) {
    var sr = ctx.sampleRate;
    var len = Math.max(1, Math.floor(sr * durationSec));
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var freqs = [580, 840, 1190, 1680, 2240, 2910, 3680, 4420, 5310, 6190, 7350, 8620, 9940, 11400];
    var nP = freqs.length;
    var phases = [];
    var taus = [];
    var weights = [];
    var rng = mulberry32(991731);
    for (var k = 0; k < nP; k += 1) {
      phases.push(rng() * Math.PI * 2);
      var frac = k / (nP - 1);
      taus.push(1.65 - frac * 1.27); /* 1.65s warm bronze body -> 0.38s upper sizzle */
      weights.push(1.0 / (1.0 + 0.12 * k));
    }
    var twoPi = Math.PI * 2;
    var pk = 0.001;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      var met = 0;
      for (var p = 0; p < nP; p += 1) {
        met += Math.sin(twoPi * freqs[p] * t + phases[p]) * weights[p] * Math.exp(-t / taus[p]);
      }
      var wash = (rng() * 2 - 1) * Math.exp(-t / 0.75);
      var v = (met / 4.8) * 0.78 + wash * 0.22;
      d[i] = v;
      var av = v < 0 ? -v : v;
      if (av > pk) pk = av;
    }
    var sc = 0.9 / pk;
    for (var j = 0; j < len; j += 1) d[j] *= sc;
    return buf;
  }

  /* Synthesized 280ms stereo warm hardwood studio room IR (early wood reflections + damped diffuse tail) */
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

    var rngL = mulberry32(41101);
    var rngR = mulberry32(82207);
    var lpL = 0, lpR = 0;
    var sumSq = 0;
    for (var i = 0; i < len; i += 1) {
      var t = i / sr;
      if (t >= 0.014) {
        var env = t < 0.026
          ? (t - 0.014) / 0.012
          : Math.exp(-(t - 0.026) / 0.088);
        var alpha = 0.52 - 0.36 * (t / dur);
        var rawL = (rngL() * 2 - 1) * env * 0.42;
        var rawR = (rngR() * 2 - 1) * env * 0.42;
        lpL += alpha * (rawL - lpL);
        lpR += alpha * (rawR - lpR);
        chL[i] += lpL;
        chR[i] += lpR;
      }
      sumSq += chL[i] * chL[i] + chR[i] * chR[i];
    }
    var rms = Math.sqrt(sumSq / (2 * len));
    var gain = rms > 1e-5 ? 0.18 / rms : 1.0;
    for (var j = 0; j < len; j += 1) {
      chL[j] = clamp(chL[j] * gain, -0.95, 0.95);
      chR[j] = clamp(chR[j] * gain, -0.95, 0.95);
    }
    return buf;
  }

  /* Warm asymmetric analog tape saturation curve (2nd + 3rd harmonics) */
  function createTapeCurve() {
    var N = 2048;
    var curve = new Float32Array(N);
    var k = 1.55;
    var asym = 0.08;
    var bias = Math.tanh(k * asym);
    var maxAbs = 0.001;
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

  function PocketDrumEngine() {
    this.ctx = null;
    this.dryBus = null;
    this.roomSend = null;
    this.roomLPF = null;
    this.roomReturn = null;
    this.warmLow = null;
    this.airRoll = null;
    this.tapeDrive = null;
    this.tapeMakeup = null;
    this.limiter = null;
    this.master = null;
    this.voiceStrips = null;

    this.pinkBuf = null;
    this.whiteBuf = null;
    this.bronzeHatBuf = null;
    this.bronzeCrashBuf = null;

    this.isPlaying = false;
    this.bpm = 96;
    this.exactBpm = 96;
    this.userVolume = 0.78;
    this.lastSyncOnePerfMs = 0;
    this.kit = "cajon";      /* cajon | brush | folk | tape */
    this.section = "verse";  /* verse | chorus */
    this.fillPending = false;
    this.fillActive = false;
    this.fillAtHalfBar = false;
    this.crashOnNextOne = false;
    this.countInEnabled = false;
    this.countInRemaining = 0;
    this.groove = null;

    this.currentStep = 0;
    this.barCount = 0;
    this.nextNoteTime = 0;
    this.lastBeatAudioSec = -1;
    this.timerId = 0;
    this.clockWorker = null;
    this.stepTimerIds = [];
    this.activeOpenHatGain = null;
    this.onStepCallback = null;
    this.onHitCallback = null;

    /* Auto-descending 3-tom cascade state */
    this.tomCascadeIdx = 0;
    this.lastTomTime = -10;
  }

  PocketDrumEngine.prototype.ensureContext = function () {
    if (!this.ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      var ctx = new AC();
      this.ctx = ctx;

      /* Pre-bake procedural acoustic buffers once (~350 KB total) */
      this.pinkBuf = createPinkBuffer(ctx, 2.0);
      this.whiteBuf = createWhiteBuffer(ctx, 1.5);
      this.bronzeHatBuf = createBronzeHatBuffer(ctx, 0.70);
      this.bronzeCrashBuf = createBronzeCrashBuffer(ctx, 2.20);
      var roomIr = createStudioRoomIR(ctx);

      /* Dry + Warm Studio Room Send Bus */
      var dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;

      var roomSend = ctx.createGain();
      roomSend.gain.value = 1.0;

      var roomSendHPF = ctx.createBiquadFilter();
      roomSendHPF.type = "highpass";
      roomSendHPF.frequency.value = 185;
      roomSendHPF.Q.value = 0.707;

      var roomConv = ctx.createConvolver();
      roomConv.normalize = false;
      roomConv.buffer = roomIr;

      var roomLPF = ctx.createBiquadFilter();
      roomLPF.type = "lowpass";
      roomLPF.frequency.value = 4600;
      roomLPF.Q.value = 0.7;

      var roomReturn = ctx.createGain();
      roomReturn.gain.value = 0.40;

      roomSend.connect(roomSendHPF);
      roomSendHPF.connect(roomConv);
      roomConv.connect(roomLPF);
      roomLPF.connect(roomReturn);

      /* Console Master EQ + Analog Tape Saturation + Bus Glue + Brickwall Safety Limiter */
      var subHPF = ctx.createBiquadFilter();
      subHPF.type = "highpass";
      subHPF.frequency.value = 32;
      subHPF.Q.value = 0.707;

      var warmLow = ctx.createBiquadFilter();
      warmLow.type = "lowshelf";
      warmLow.frequency.value = 130;
      warmLow.gain.value = 1.6;

      var boxDip = ctx.createBiquadFilter();
      boxDip.type = "peaking";
      boxDip.frequency.value = 430;
      boxDip.Q.value = 1.15;
      boxDip.gain.value = -2.0;

      var airRoll = ctx.createBiquadFilter();
      airRoll.type = "highshelf";
      airRoll.frequency.value = 9500;
      airRoll.gain.value = -2.6;

      var tapeDrive = ctx.createGain();
      tapeDrive.gain.value = 1.05;

      var tapeShaper = ctx.createWaveShaper();
      tapeShaper.curve = createTapeCurve();
      tapeShaper.oversample = "2x";

      var tapeMakeup = ctx.createGain();
      tapeMakeup.gain.value = 1 / Math.tanh(1.05);

      var busComp = ctx.createDynamicsCompressor();
      busComp.threshold.value = -15;
      busComp.knee.value = 16;
      busComp.ratio.value = 2.5;
      busComp.attack.value = 0.016;
      busComp.release.value = 0.11;

      /* Fast brickwall safety limiter prevents Beat-1 Kick+Crash clipping (Red Team P2-1) */
      var limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -1.5;
      limiter.knee.value = 2.0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.045;

      var masterOut = ctx.createGain();
      masterOut.gain.value = 0.90 * this.userVolume;

      dryBus.connect(subHPF);
      roomReturn.connect(subHPF);
      subHPF.connect(warmLow);
      warmLow.connect(boxDip);
      boxDip.connect(airRoll);
      airRoll.connect(tapeDrive);
      tapeDrive.connect(tapeShaper);
      tapeShaper.connect(tapeMakeup);
      tapeMakeup.connect(busComp);
      busComp.connect(limiter);
      limiter.connect(masterOut);
      masterOut.connect(ctx.destination);

      this.dryBus = dryBus;
      this.roomSend = roomSend;
      this.roomLPF = roomLPF;
      this.roomReturn = roomReturn;
      this.warmLow = warmLow;
      this.airRoll = airRoll;
      this.tapeDrive = tapeDrive;
      this.tapeMakeup = tapeMakeup;
      this.limiter = limiter;
      this.master = masterOut;

      /* Pre-allocate 6 persistent voice strips (eliminates ~600 AudioNode/sec GC churn, Red Team P2-2) */
      var defaultPans = { kick: 0.0, snare: -0.06, hat: 0.18, rim: -0.12, tom: 0.0, crash: -0.22 };
      this.voiceStrips = {};
      var vNames = ["kick", "snare", "hat", "rim", "tom", "crash"];
      for (var vi = 0; vi < vNames.length; vi += 1) {
        var vn = vNames[vi];
        var vIn = ctx.createGain();
        vIn.gain.value = 1.0;
        var vPan = null;
        if (typeof ctx.createStereoPanner === "function") {
          vPan = ctx.createStereoPanner();
          vPan.pan.value = defaultPans[vn] || 0;
          vIn.connect(vPan);
          vPan.connect(dryBus);
        } else {
          vIn.connect(dryBus);
        }
        var vSend = ctx.createGain();
        vSend.gain.value = (ROOM_SENDS[vn] && ROOM_SENDS[vn][this.kit]) || 0.15;
        vIn.connect(vSend);
        vSend.connect(roomSend);
        this.voiceStrips[vn] = { input: vIn, pan: vPan, send: vSend };
      }

      this.updateBusColor(false);
    }
    if ((this.ctx.state === "suspended" || this.ctx.state === "interrupted") && typeof this.ctx.startRendering !== "function") {
      return this.ctx.resume();
    }
    return Promise.resolve();
  };

  /* Smoothly morph console color, room air, tape warmth & persistent voice room sends */
  PocketDrumEngine.prototype.updateBusColor = function (smooth) {
    if (!this.ctx || !this.roomLPF) return;
    var p = KIT_MASTER[this.kit] || KIT_MASTER.cajon;
    var isChorus = this.section === "chorus";
    var now = this.ctx.currentTime;
    var tau = smooth ? 0.09 : 0.005;

    var targetRoomGain = p.roomGain * (isChorus ? 1.22 : 1.0);
    var targetDrive = p.drive + (isChorus ? 0.12 : 0.0);
    var targetMakeup = 0.92 / Math.tanh(targetDrive);

    this.roomLPF.frequency.setTargetAtTime(p.roomLPF, now, tau);
    this.roomReturn.gain.setTargetAtTime(targetRoomGain, now, tau);
    this.warmLow.gain.setTargetAtTime(p.warmDb, now, tau);
    this.airRoll.type = p.airType;
    this.airRoll.frequency.setTargetAtTime(p.airHz, now, tau);
    if (p.airType === "highshelf") {
      this.airRoll.gain.setTargetAtTime(p.airDb, now, tau);
    } else {
      this.airRoll.Q.setTargetAtTime(0.65, now, tau);
    }
    this.tapeDrive.gain.setTargetAtTime(targetDrive, now, tau);
    this.tapeMakeup.gain.setTargetAtTime(targetMakeup, now, tau);
    if (this.voiceStrips) {
      for (var vn in this.voiceStrips) {
        if (Object.prototype.hasOwnProperty.call(this.voiceStrips, vn)) {
          var sm = ROOM_SENDS[vn];
          var sa = sm ? (sm[this.kit] || 0.15) : 0.15;
          this.voiceStrips[vn].send.gain.setTargetAtTime(sa, now, tau);
        }
      }
    }
  };

  PocketDrumEngine.prototype.setVolume = function (vol) {
    var v = clamp(Number(vol), 0.0, 1.25);
    if (!isFinite(v)) return;
    this.userVolume = v;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0.90 * v, this.ctx.currentTime, 0.02);
    }
  };

  /* Route a voice node into persistent stereo strip (zero per-hit panner/send allocation!) */
  PocketDrumEngine.prototype.connectVoice = function (voiceNode, voiceName, panVal) {
    var strip = this.voiceStrips && this.voiceStrips[voiceName];
    if (strip) {
      if (voiceName === "tom" && strip.pan && typeof panVal === "number" && this.ctx) {
        strip.pan.pan.setValueAtTime(clamp(panVal, -1, 1), this.ctx.currentTime);
      }
      voiceNode.connect(strip.input);
      return;
    }
    voiceNode.connect(this.dryBus);
  };

  PocketDrumEngine.prototype.triggerKick = function (time, vel) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.08, 1.0);
    var vT = Math.pow(v, 1.35);
    var drift = 1 + (Math.random() - 0.5) * 0.008;

    var out = ctx.createGain();
    out.gain.value = 1.0;
    this.connectVoice(out, "kick", 0);

    var kit = this.kit;
    var startHz, endHz, sweepSec, decaySec, fundGain;
    var bodyStart, bodyEnd, bodySweep, bodyBpHz, bodyBpQ, bodyGainAmt;
    var trBuf, trHz, trQ, trAtk, trDec, trGainAmt;

    if (kit === "cajon") {
      startHz = 128 * (1 + 0.06 * v); endHz = 58; sweepSec = 0.042; decaySec = 0.175; fundGain = 0.90;
      bodyStart = 210; bodyEnd = 108; bodySweep = 0.028; bodyBpHz = 260; bodyBpQ = 1.8; bodyGainAmt = 0.28;
      trBuf = this.pinkBuf; trHz = 520; trQ = 1.1; trAtk = 0.0015; trDec = 0.022; trGainAmt = 0.24;
    } else if (kit === "brush") {
      startHz = 104; endHz = 49; sweepSec = 0.052; decaySec = 0.220; fundGain = 0.72;
      bodyStart = 155; bodyEnd = 84; bodySweep = 0.035; bodyBpHz = 190; bodyBpQ = 1.6; bodyGainAmt = 0.18;
      trBuf = this.pinkBuf; trHz = 380; trQ = 0.9; trAtk = 0.003; trDec = 0.026; trGainAmt = 0.14;
    } else if (kit === "tape") {
      startHz = 118; endHz = 50; sweepSec = 0.038; decaySec = 0.145; fundGain = 0.92;
      bodyStart = 165; bodyEnd = 88; bodySweep = 0.026; bodyBpHz = 200; bodyBpQ = 1.8; bodyGainAmt = 0.24;
      trBuf = this.pinkBuf; trHz = 780; trQ = 1.0; trAtk = 0.002; trDec = 0.016; trGainAmt = 0.20;
    } else {
      /* folk */
      startHz = 142 * (1 + 0.08 * v); endHz = 46; sweepSec = 0.048; decaySec = 0.245; fundGain = 0.94;
      bodyStart = 185; bodyEnd = 92; bodySweep = 0.030; bodyBpHz = 230; bodyBpQ = 1.5; bodyGainAmt = 0.20;
      trBuf = this.whiteBuf; trHz = 2400; trQ = 1.4; trAtk = 0.001; trDec = 0.012; trGainAmt = 0.19;
    }

    /* Layer 1: Fundamental pitch body */
    var osc = ctx.createOscillator();
    var g1 = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(startHz * drift, time);
    osc.frequency.exponentialRampToValueAtTime(endHz * drift, time + sweepSec);
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(v * fundGain, time + 0.003);
    g1.gain.exponentialRampToValueAtTime(0.0008, time + decaySec);
    osc.connect(g1);
    g1.connect(out);
    osc.start(time);
    osc.stop(time + decaySec + 0.02);

    /* Layer 2: Bandpassed woody shell / port resonance */
    var body = ctx.createOscillator();
    var bodyBp = ctx.createBiquadFilter();
    var g2 = ctx.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(bodyStart * drift, time);
    body.frequency.exponentialRampToValueAtTime(bodyEnd * drift, time + bodySweep);
    bodyBp.type = "bandpass";
    bodyBp.frequency.value = bodyBpHz;
    bodyBp.Q.value = bodyBpQ;
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(v * bodyGainAmt, time + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0008, time + bodySweep + 0.035);
    body.connect(bodyBp);
    bodyBp.connect(g2);
    g2.connect(out);
    body.start(time);
    body.stop(time + bodySweep + 0.055);

    /* Layer 3: Velocity-mapped felt beater / palm impact transient */
    var trSrc = ctx.createBufferSource();
    trSrc.buffer = trBuf;
    var trBp = ctx.createBiquadFilter();
    trBp.type = "bandpass";
    trBp.frequency.value = trHz * (0.75 + 0.40 * v);
    trBp.Q.value = trQ;
    var g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, time);
    g3.gain.linearRampToValueAtTime(vT * trGainAmt, time + trAtk);
    g3.gain.exponentialRampToValueAtTime(0.0008, time + trAtk + trDec);
    trSrc.connect(trBp);
    trBp.connect(g3);
    g3.connect(out);
    trSrc.start(time, Math.random() * 0.45, trAtk + trDec + 0.02);
  };

  PocketDrumEngine.prototype.triggerSnare = function (time, vel, isWeakHand) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.08, 1.0);
    var isGhost = v < 0.45;
    var drift = 1 + (Math.random() - 0.5) * 0.016;
    var handDark = isWeakHand ? 0.88 : 1.0;

    var out = ctx.createGain();
    out.gain.value = 1.0;
    this.connectVoice(out, "snare", -0.07);

    var kit = this.kit;

    if (kit === "brush") {
      /* Velvety coated-head warmth + sweeping wire-bristle stroke */
      var hum = ctx.createOscillator();
      var hGain = ctx.createGain();
      hum.type = "sine";
      hum.frequency.setValueAtTime(195 * drift, time);
      hum.frequency.exponentialRampToValueAtTime(168 * drift, time + 0.035);
      hGain.gain.setValueAtTime(0.0001, time);
      hGain.gain.linearRampToValueAtTime(v * (isGhost ? 0.08 : 0.15), time + 0.006);
      hGain.gain.exponentialRampToValueAtTime(0.0008, time + 0.095);
      hum.connect(hGain);
      hGain.connect(out);
      hum.start(time);
      hum.stop(time + 0.115);

      var brSrc = ctx.createBufferSource();
      brSrc.buffer = this.pinkBuf;
      var brBp = ctx.createBiquadFilter();
      brBp.type = "bandpass";
      brBp.Q.value = 0.75;
      var fBase = 2100 * handDark;
      brBp.frequency.setValueAtTime(fBase, time);
      brBp.frequency.linearRampToValueAtTime(3800 * handDark, time + 0.055);
      brBp.frequency.exponentialRampToValueAtTime(2400 * handDark, time + 0.19);
      var brGain = ctx.createGain();
      var brAtk = isGhost ? 0.024 : (v > 0.78 ? 0.012 : 0.020);
      var brDec = isGhost ? 0.15 : 0.23;
      brGain.gain.setValueAtTime(0.0001, time);
      brGain.gain.linearRampToValueAtTime(v * 0.48, time + brAtk);
      brGain.gain.exponentialRampToValueAtTime(0.0008, time + brDec);
      brSrc.connect(brBp);
      brBp.connect(brGain);
      brGain.connect(out);
      brSrc.start(time, Math.random() * 0.5, brDec + 0.03);

      if (v >= 0.55) {
        var tapSrc = ctx.createBufferSource();
        tapSrc.buffer = this.whiteBuf;
        var tapBp = ctx.createBiquadFilter();
        tapBp.type = "bandpass";
        tapBp.frequency.value = 3200 * handDark;
        tapBp.Q.value = 1.2;
        var tapG = ctx.createGain();
        tapG.gain.setValueAtTime(0.0001, time);
        tapG.gain.linearRampToValueAtTime(v * v * 0.12, time + 0.002);
        tapG.gain.exponentialRampToValueAtTime(0.0008, time + 0.020);
        tapSrc.connect(tapBp);
        tapBp.connect(tapG);
        tapG.connect(out);
        tapSrc.start(time, Math.random() * 0.45, 0.03);
      }
      return;
    }

    if (kit === "cajon") {
      /* Dual-mode birch tapa slap + delayed internal snare wire rattle (+4ms) + palm edge crack */
      var m1 = ctx.createOscillator();
      var m2 = ctx.createOscillator();
      var mGain = ctx.createGain();
      m1.type = "triangle";
      m2.type = "sine";
      m1.frequency.setValueAtTime(275 * drift, time);
      m1.frequency.exponentialRampToValueAtTime(198 * drift, time + 0.028);
      m2.frequency.setValueAtTime(435 * drift, time);
      m2.frequency.exponentialRampToValueAtTime(320 * drift, time + 0.026);
      mGain.gain.setValueAtTime(0.0001, time);
      mGain.gain.linearRampToValueAtTime(v * (isGhost ? 0.20 : 0.36), time + 0.0015);
      mGain.gain.exponentialRampToValueAtTime(0.0008, time + 0.058);
      var m2g = ctx.createGain();
      m2g.gain.value = 0.45;
      m1.connect(mGain);
      m2.connect(m2g);
      m2g.connect(mGain);
      mGain.connect(out);
      m1.start(time); m1.stop(time + 0.075);
      m2.start(time); m2.stop(time + 0.075);

      /* Delayed (+4ms) internal snare-wire buzz */
      var wTime = time + 0.004;
      var wSrc = ctx.createBufferSource();
      wSrc.buffer = this.pinkBuf;
      var wHp = ctx.createBiquadFilter();
      wHp.type = "highpass";
      wHp.frequency.value = 950;
      var wBp = ctx.createBiquadFilter();
      wBp.type = "bandpass";
      wBp.frequency.value = (isGhost ? 1750 : 2300) * handDark;
      wBp.Q.value = 0.85;
      var wGain = ctx.createGain();
      var wDec = isGhost ? 0.072 : 0.115;
      wGain.gain.setValueAtTime(0.0001, wTime);
      wGain.gain.linearRampToValueAtTime(v * 0.50, wTime + 0.003);
      wGain.gain.exponentialRampToValueAtTime(0.0008, wTime + wDec);
      wSrc.connect(wHp);
      wHp.connect(wBp);
      wBp.connect(wGain);
      wGain.connect(out);
      wSrc.start(wTime, Math.random() * 0.5, wDec + 0.025);

      if (!isGhost) {
        var cSrc = ctx.createBufferSource();
        cSrc.buffer = this.whiteBuf;
        var cBp = ctx.createBiquadFilter();
        cBp.type = "bandpass";
        cBp.frequency.value = 1350 * handDark;
        cBp.Q.value = 1.5;
        var cG = ctx.createGain();
        cG.gain.setValueAtTime(0.0001, time);
        cG.gain.linearRampToValueAtTime(Math.pow(v, 1.6) * 0.34, time + 0.001);
        cG.gain.exponentialRampToValueAtTime(0.0008, time + 0.015);
        cSrc.connect(cBp);
        cBp.connect(cG);
        cG.connect(out);
        cSrc.start(time, Math.random() * 0.45, 0.025);
      }
      return;
    }

    if (kit === "tape") {
      /* 70s tea-towel dead snare: tight low-tuned shell + muffled crisp wires */
      var t1 = ctx.createOscillator();
      var t2 = ctx.createOscillator();
      var tg1 = ctx.createGain();
      var tg2 = ctx.createGain();
      t1.type = "sine";
      t2.type = "sine";
      t1.frequency.setValueAtTime(158 * drift, time);
      t1.frequency.exponentialRampToValueAtTime(136 * drift, time + 0.028);
      t2.frequency.setValueAtTime(248 * drift, time);
      t2.frequency.exponentialRampToValueAtTime(216 * drift, time + 0.024);
      var shellScale = isGhost ? 0.55 : 1.0;
      tg1.gain.setValueAtTime(0.0001, time);
      tg1.gain.linearRampToValueAtTime(v * 0.46 * shellScale, time + 0.0015);
      tg1.gain.exponentialRampToValueAtTime(0.0008, time + 0.072);
      tg2.gain.setValueAtTime(0.0001, time);
      tg2.gain.linearRampToValueAtTime(v * 0.14 * shellScale, time + 0.0015);
      tg2.gain.exponentialRampToValueAtTime(0.0008, time + 0.056);
      t1.connect(tg1); tg1.connect(out);
      t2.connect(tg2); tg2.connect(out);
      t1.start(time); t1.stop(time + 0.09);
      t2.start(time); t2.stop(time + 0.075);

      var twSrc = ctx.createBufferSource();
      twSrc.buffer = this.pinkBuf;
      var twBp = ctx.createBiquadFilter();
      twBp.type = "bandpass";
      twBp.frequency.value = 1650 * handDark;
      twBp.Q.value = 0.75;
      var twLp = ctx.createBiquadFilter();
      twLp.type = "lowpass";
      twLp.frequency.value = (isGhost ? 3000 : 4800) * handDark;
      var twG = ctx.createGain();
      var twDec = isGhost ? 0.060 : 0.098;
      twG.gain.setValueAtTime(0.0001, time);
      twG.gain.linearRampToValueAtTime(v * 0.44, time + 0.002);
      twG.gain.exponentialRampToValueAtTime(0.0008, time + twDec);
      twSrc.connect(twBp); twBp.connect(twLp); twLp.connect(twG); twG.connect(out);
      twSrc.start(time, Math.random() * 0.5, twDec + 0.02);

      if (!isGhost) {
        var tcSrc = ctx.createBufferSource();
        tcSrc.buffer = this.whiteBuf;
        var tcBp = ctx.createBiquadFilter();
        tcBp.type = "bandpass";
        tcBp.frequency.value = 1150 * handDark;
        tcBp.Q.value = 1.1;
        var tcG = ctx.createGain();
        tcG.gain.setValueAtTime(0.0001, time);
        tcG.gain.linearRampToValueAtTime(Math.pow(v, 1.5) * 0.26, time + 0.0012);
        tcG.gain.exponentialRampToValueAtTime(0.0008, time + 0.014);
        tcSrc.connect(tcBp); tcBp.connect(tcG); tcG.connect(out);
        tcSrc.start(time, Math.random() * 0.45, 0.025);
      }
      return;
    }

    /* Folk: 14" maple studio snare (dual-modal 1.00x + 1.58x membrane + crisp snare wires + stick crack) */
    var f1 = ctx.createOscillator();
    var f2 = ctx.createOscillator();
    var fg1 = ctx.createGain();
    var fg2 = ctx.createGain();
    f1.type = "sine";
    f2.type = "triangle";
    f1.frequency.setValueAtTime(208 * drift, time);
    f1.frequency.exponentialRampToValueAtTime(172 * drift, time + 0.028);
    f2.frequency.setValueAtTime(330 * drift, time);
    f2.frequency.exponentialRampToValueAtTime(276 * drift, time + 0.025);
    var fScale = isGhost ? 0.55 : 1.0;
    fg1.gain.setValueAtTime(0.0001, time);
    fg1.gain.linearRampToValueAtTime(v * 0.38 * fScale, time + 0.0015);
    fg1.gain.exponentialRampToValueAtTime(0.0008, time + 0.092);
    fg2.gain.setValueAtTime(0.0001, time);
    fg2.gain.linearRampToValueAtTime(v * 0.16 * fScale, time + 0.0015);
    fg2.gain.exponentialRampToValueAtTime(0.0008, time + 0.068);
    f1.connect(fg1); fg1.connect(out);
    f2.connect(fg2); fg2.connect(out);
    f1.start(time); f1.stop(time + 0.11);
    f2.start(time); f2.stop(time + 0.085);

    var fwSrc = ctx.createBufferSource();
    fwSrc.buffer = this.whiteBuf;
    var fwHp = ctx.createBiquadFilter();
    fwHp.type = "highpass";
    fwHp.frequency.value = 1350;
    var fwPk = ctx.createBiquadFilter();
    fwPk.type = "peaking";
    fwPk.frequency.value = 3600 * handDark;
    fwPk.Q.value = 1.0;
    fwPk.gain.value = 4.0;
    var fwLp = ctx.createBiquadFilter();
    fwLp.type = "lowpass";
    fwLp.frequency.value = (isGhost ? 7000 : 9200) * handDark;
    var fwG = ctx.createGain();
    var fwDec = isGhost ? 0.090 : 0.155;
    fwG.gain.setValueAtTime(0.0001, time);
    fwG.gain.linearRampToValueAtTime(v * 0.46, time + 0.0015);
    fwG.gain.exponentialRampToValueAtTime(0.0008, time + fwDec);
    fwSrc.connect(fwHp); fwHp.connect(fwPk); fwPk.connect(fwLp); fwLp.connect(fwG); fwG.connect(out);
    fwSrc.start(time, Math.random() * 0.5, fwDec + 0.025);

    if (!isGhost) {
      var fcSrc = ctx.createBufferSource();
      fcSrc.buffer = this.whiteBuf;
      var fcBp = ctx.createBiquadFilter();
      fcBp.type = "bandpass";
      fcBp.frequency.value = 2900 * handDark;
      fcBp.Q.value = 1.3;
      var fcG = ctx.createGain();
      fcG.gain.setValueAtTime(0.0001, time);
      fcG.gain.linearRampToValueAtTime(Math.pow(v, 1.7) * 0.32, time + 0.001);
      fcG.gain.exponentialRampToValueAtTime(0.0008, time + 0.012);
      fcSrc.connect(fcBp); fcBp.connect(fcG); fcG.connect(out);
      fcSrc.start(time, Math.random() * 0.45, 0.022);
    }
  };

  PocketDrumEngine.prototype.triggerHat = function (time, vel, stepIndex, totalSteps) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.06, 1.0);
    var isChorus = this.section === "chorus";
    var isOddSub = (stepIndex % 2) === 1;
    var isQuarter = (stepIndex % 4) === 0;
    var isBarEndOpen = isChorus && totalSteps >= 12 && stepIndex === totalSteps - 2;
    var kit = this.kit;

    var out = ctx.createGain();
    out.gain.value = 1.0;
    this.connectVoice(out, "hat", kit === "brush" ? 0.28 : 0.22);

    if (kit === "cajon") {
      /* Physical egg-shaker: alternating forward/back stroke + double-bump bead acceleration envelope */
      var shSrc = ctx.createBufferSource();
      shSrc.buffer = this.whiteBuf;
      var shHp = ctx.createBiquadFilter();
      shHp.type = "highpass";
      shHp.frequency.value = 3200;
      var shBp = ctx.createBiquadFilter();
      shBp.type = "bandpass";
      shBp.frequency.value = isOddSub ? 5100 : 5800;
      shBp.Q.value = isOddSub ? 1.5 : 1.8;
      var shG = ctx.createGain();
      var peak = v * 0.27 * (isOddSub ? 0.82 : 1.0) * (isChorus ? 1.15 : 1.0);
      var shDec = isChorus ? 0.078 : 0.068;
      shG.gain.setValueAtTime(0.0001, time);
      shG.gain.linearRampToValueAtTime(peak * 0.45, time + 0.007);
      shG.gain.linearRampToValueAtTime(peak, time + 0.018);
      shG.gain.exponentialRampToValueAtTime(0.0008, time + shDec);
      shSrc.connect(shHp); shHp.connect(shBp); shBp.connect(shG); shG.connect(out);
      shSrc.start(time, Math.random() * 0.5, shDec + 0.02);
      return;
    }

    if (kit === "brush") {
      /* Dark B20 brushed ride wash + subtle wood-tip ping on quarter beats */
      var rSrc = ctx.createBufferSource();
      rSrc.buffer = this.bronzeHatBuf;
      var rBp = ctx.createBiquadFilter();
      rBp.type = "bandpass";
      rBp.frequency.value = 3400 * (isOddSub ? 0.90 : 1.0);
      rBp.Q.value = 1.1;
      var rLp = ctx.createBiquadFilter();
      rLp.type = "lowpass";
      rLp.frequency.value = 7600;
      var rG = ctx.createGain();
      var rDec = isChorus ? 0.30 : (isOddSub ? 0.25 : 0.21);
      rG.gain.setValueAtTime(0.0001, time);
      rG.gain.linearRampToValueAtTime(v * 0.23, time + 0.012);
      rG.gain.exponentialRampToValueAtTime(0.0008, time + rDec);
      rSrc.connect(rBp); rBp.connect(rLp); rLp.connect(rG); rG.connect(out);
      rSrc.start(time, Math.random() * 0.32, rDec + 0.025);

      if (isQuarter) {
        var p1 = ctx.createOscillator();
        var p2 = ctx.createOscillator();
        var pG = ctx.createGain();
        p1.type = "sine"; p2.type = "sine";
        p1.frequency.value = 1180;
        p2.frequency.value = 2640;
        pG.gain.setValueAtTime(0.0001, time);
        pG.gain.linearRampToValueAtTime(v * (isChorus ? 0.085 : 0.065), time + 0.002);
        pG.gain.exponentialRampToValueAtTime(0.0008, time + 0.024);
        p1.connect(pG); p2.connect(pG); pG.connect(out);
        p1.start(time); p1.stop(time + 0.035);
        p2.start(time); p2.stop(time + 0.035);
      }
      return;
    }

    if (kit === "tape") {
      /* Dark wooly vintage hat (zero shrill >7kHz fizz) */
      var thSrc = ctx.createBufferSource();
      thSrc.buffer = this.bronzeHatBuf;
      var thBp = ctx.createBiquadFilter();
      thBp.type = "bandpass";
      thBp.frequency.value = (isChorus ? 3600 : 4200) * (isOddSub ? 0.88 : 1.0);
      thBp.Q.value = 0.9;
      var thLp = ctx.createBiquadFilter();
      thLp.type = "lowpass";
      thLp.frequency.value = isOddSub ? 5800 : 6800;
      var thG = ctx.createGain();
      var thDec = (0.042 + 0.024 * v) * (isChorus ? 1.35 : 1.0);
      if (isBarEndOpen) thDec = 0.14;
      thG.gain.setValueAtTime(0.0001, time);
      thG.gain.linearRampToValueAtTime(v * 0.24 * (isOddSub ? 0.85 : 1.0), time + 0.002);
      thG.gain.exponentialRampToValueAtTime(0.0008, time + thDec);
      thSrc.connect(thBp); thBp.connect(thLp); thLp.connect(thG); thG.connect(out);
      thSrc.start(time, Math.random() * 0.35, thDec + 0.02);
      return;
    }

    /* Folk: 14" B20 bronze hi-hat with chorus open-up and bar-end half-open slosh */
    var fhSrc = ctx.createBufferSource();
    fhSrc.buffer = this.bronzeHatBuf;
    var fhHp = ctx.createBiquadFilter();
    fhHp.type = "highpass";
    fhHp.frequency.value = isBarEndOpen ? 3400 : (isChorus ? 4100 : 4800);
    fhHp.Q.value = 0.7;
    var fhPk = ctx.createBiquadFilter();
    fhPk.type = "peaking";
    fhPk.frequency.value = 7800;
    fhPk.Q.value = 1.4;
    fhPk.gain.value = 3.5;
    var fhLp = ctx.createBiquadFilter();
    fhLp.type = "lowpass";
    fhLp.frequency.value = isOddSub ? 11300 : 12500;
    var fhG = ctx.createGain();
    var fhDec = isBarEndOpen ? 0.195 : ((0.048 + 0.032 * v) * (isChorus ? 1.45 : 1.0));
    if (!isBarEndOpen && this.activeOpenHatGain) {
      try {
        this.activeOpenHatGain.gain.cancelScheduledValues(time);
        this.activeOpenHatGain.gain.setTargetAtTime(0.0005, time, 0.006);
      } catch (_) {}
      this.activeOpenHatGain = null;
    }
    if (isBarEndOpen) this.activeOpenHatGain = fhG;
    fhG.gain.setValueAtTime(0.0001, time);
    fhG.gain.linearRampToValueAtTime(v * 0.25 * (isOddSub ? 0.84 : 1.0), time + 0.0015);
    fhG.gain.exponentialRampToValueAtTime(0.0008, time + fhDec);
    fhSrc.connect(fhHp); fhHp.connect(fhPk); fhPk.connect(fhLp); fhLp.connect(fhG); fhG.connect(out);
    fhSrc.start(time, Math.random() * 0.35, fhDec + 0.025);
  };

  /* Fixed-pitch multi-modal woody cross-stick / birch finger tap (zero synth pitch chirp!) */
  PocketDrumEngine.prototype.triggerRim = function (time, vel, pitchMult) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.08, 1.0);
    var pm = (pitchMult || 1.0) * (1 + (Math.random() - 0.5) * 0.016);
    var kit = this.kit;

    var out = ctx.createGain();
    out.gain.value = 1.0;
    this.connectVoice(out, "rim", -0.12);

    var f1 = 920, q1 = 11, g1a = 0.38, f2 = 2180, q2 = 8, g2a = 0.28, sinHz = 440, sinDec = 0.026, sinG = 0.15;
    if (kit === "cajon") {
      f1 = 680; q1 = 9; g1a = 0.42; f2 = 1580; q2 = 7; g2a = 0.26; sinHz = 490; sinDec = 0.022; sinG = 0.18;
    } else if (kit === "tape") {
      f1 = 760; q1 = 9; g1a = 0.40; f2 = 1720; q2 = 6; g2a = 0.22; sinHz = 410; sinDec = 0.020; sinG = 0.14;
    }

    var src = ctx.createBufferSource();
    src.buffer = this.whiteBuf;
    var burstG = ctx.createGain();
    burstG.gain.setValueAtTime(0.0001, time);
    burstG.gain.linearRampToValueAtTime(1.0, time + 0.0008);
    burstG.gain.exponentialRampToValueAtTime(0.001, time + 0.009);
    src.connect(burstG);

    var bp1 = ctx.createBiquadFilter();
    bp1.type = "bandpass"; bp1.frequency.value = f1 * pm; bp1.Q.value = q1;
    var mg1 = ctx.createGain(); mg1.gain.value = v * g1a * 2.2;
    burstG.connect(bp1); bp1.connect(mg1); mg1.connect(out);

    var bp2 = ctx.createBiquadFilter();
    bp2.type = "bandpass"; bp2.frequency.value = f2 * pm; bp2.Q.value = q2;
    var mg2 = ctx.createGain(); mg2.gain.value = v * g2a * 2.2;
    burstG.connect(bp2); bp2.connect(mg2); mg2.connect(out);

    src.start(time, Math.random() * 0.45, 0.03);

    var wood = ctx.createOscillator();
    var wg = ctx.createGain();
    wood.type = "sine";
    wood.frequency.value = sinHz * pm;
    wg.gain.setValueAtTime(0.0001, time);
    wg.gain.linearRampToValueAtTime(v * sinG, time + 0.0012);
    wg.gain.exponentialRampToValueAtTime(0.0008, time + sinDec);
    wood.connect(wg); wg.connect(out);
    wood.start(time); wood.stop(time + sinDec + 0.015);
  };

  /* Auto-descending 3-tom cascade (High Rack -> Mid -> Floor) with skin slap + membrane overtone */
  PocketDrumEngine.prototype.triggerTom = function (time, vel) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.1, 1.0);
    if (time - this.lastTomTime > 0.42) {
      this.tomCascadeIdx = 0;
    }
    var idx = Math.min(2, this.tomCascadeIdx);
    this.tomCascadeIdx = Math.min(2, this.tomCascadeIdx + 1);
    this.lastTomTime = time;

    var mults = [1.26, 1.00, 0.78];
    var pans = [-0.24, 0.04, 0.26];
    var mult = mults[idx];
    var drift = 1 + (Math.random() - 0.5) * 0.014;

    var kit = this.kit;
    var baseHz = kit === "cajon" ? 145 : (kit === "brush" ? 132 : (kit === "tape" ? 118 : 138));
    var decSec = kit === "cajon" ? 0.15 : (kit === "tape" ? 0.165 : 0.24);
    var fund = baseHz * mult * drift;

    var out = ctx.createGain();
    out.gain.value = 1.0;
    this.connectVoice(out, "tom", pans[idx]);

    /* Fundamental membrane */
    var o1 = ctx.createOscillator();
    var g1 = ctx.createGain();
    o1.type = "sine";
    o1.frequency.setValueAtTime(fund * 1.24, time);
    o1.frequency.exponentialRampToValueAtTime(fund, time + 0.065);
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(v * 0.52, time + 0.002);
    g1.gain.exponentialRampToValueAtTime(0.0008, time + decSec);
    o1.connect(g1); g1.connect(out);
    o1.start(time); o1.stop(time + decSec + 0.02);

    /* Second harmonic membrane mode (1.56x, low-passed) */
    var o2 = ctx.createOscillator();
    var lp2 = ctx.createBiquadFilter();
    var g2 = ctx.createGain();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(fund * 1.56 * 1.16, time);
    o2.frequency.exponentialRampToValueAtTime(fund * 1.56, time + 0.045);
    lp2.type = "lowpass"; lp2.frequency.value = 900;
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(v * 0.18, time + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0008, time + 0.115);
    o2.connect(lp2); lp2.connect(g2); g2.connect(out);
    o2.start(time); o2.stop(time + 0.135);

    /* Stick / mallet skin slap */
    var slSrc = ctx.createBufferSource();
    slSrc.buffer = this.pinkBuf;
    var slBp = ctx.createBiquadFilter();
    slBp.type = "bandpass"; slBp.frequency.value = 950; slBp.Q.value = 1.3;
    var slG = ctx.createGain();
    slG.gain.setValueAtTime(0.0001, time);
    slG.gain.linearRampToValueAtTime(Math.pow(v, 1.4) * 0.22, time + 0.0015);
    slG.gain.exponentialRampToValueAtTime(0.0008, time + 0.016);
    slSrc.connect(slBp); slBp.connect(slG); slG.connect(out);
    slSrc.start(time, Math.random() * 0.45, 0.028);
  };

  /* Bronze crash / ride swell / cajon shaker-splash landing on Beat 1 after fills */
  PocketDrumEngine.prototype.triggerCrash = function (time, vel) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.1, 1.0);
    var kit = this.kit;

    var out = ctx.createGain();
    out.gain.value = 1.0;
    this.connectVoice(out, "crash", 0.18);

    if (kit === "cajon") {
      /* Organic cajon shaker-splash + warm bass accent (zero harsh rock crash!) */
      var csSrc = ctx.createBufferSource();
      csSrc.buffer = this.bronzeHatBuf;
      var csBp = ctx.createBiquadFilter();
      csBp.type = "bandpass"; csBp.frequency.value = 4800; csBp.Q.value = 0.8;
      var csG = ctx.createGain();
      csG.gain.setValueAtTime(0.0001, time);
      csG.gain.linearRampToValueAtTime(v * 0.20, time + 0.018);
      csG.gain.exponentialRampToValueAtTime(0.0008, time + 0.55);
      csSrc.connect(csBp); csBp.connect(csG); csG.connect(out);
      csSrc.start(time, Math.random() * 0.15, 0.58);
      return;
    }

    var hpHz = 1400, lpStart = 11500, lpEnd = 3600, atk = 0.012, dec = 1.45, gainAmt = 0.30;
    if (kit === "brush") {
      hpHz = 900; lpStart = 7800; lpEnd = 2600; atk = 0.038; dec = 1.65; gainAmt = 0.24;
    } else if (kit === "tape") {
      hpHz = 1100; lpStart = 6200; lpEnd = 2100; atk = 0.015; dec = 1.15; gainAmt = 0.26;
    }

    var src = ctx.createBufferSource();
    src.buffer = this.bronzeCrashBuf;
    var hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = hpHz;
    var lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(lpStart, time);
    lp.frequency.exponentialRampToValueAtTime(lpEnd, time + dec * 0.92);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(v * gainAmt, time + atk);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dec);

    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out);
    src.start(time, 0, dec + 0.05);
  };

  PocketDrumEngine.prototype.scheduleStep = function (stepIndex, time) {
    var g = this.groove;
    if (!g) return;

    /* Optional 1-bar cross-stick count-in (manual play only, never after mic auto-lock) */
    if (this.countInRemaining > 0) {
      var beats = g.beatsPerBar || 4;
      var stepsPerBeat = Math.max(1, Math.round(g.steps / beats));
      if (stepIndex % stepsPerBeat === 0) {
        var beatNum = Math.floor(stepIndex / stepsPerBeat) % beats;
        var velClick = beatNum === 0 ? 0.85 : (beatNum === 1 ? 0.56 : 0.64);
        this.triggerRim(Math.max(this.ctx.currentTime + 0.002, time), velClick, beatNum === 0 ? 1.12 : 1.0);
      }
      if (typeof this.onStepCallback === "function") {
        var delayC = Math.max(0, (time - this.ctx.currentTime) * 1000);
        var cbC = this.onStepCallback;
        window.setTimeout(function () {
          cbC(stepIndex, g.steps, false, { kick: 0, snare: 0, isCountIn: true });
        }, delayC);
      }
      this.countInRemaining -= 1;
      return;
    }

    /* Bar boundary & smart half-bar fill transitions */
    if (stepIndex === 0) {
      this.barCount += 1;
      this.tomCascadeIdx = 0;
      if (this.fillActive) {
        this.fillActive = false;
        this.crashOnNextOne = true;
      }
      if (this.fillPending) {
        this.fillPending = false;
        this.fillActive = true;
      }
    } else if (this.fillAtHalfBar && stepIndex === Math.floor(g.steps / 2)) {
      this.fillAtHalfBar = false;
      this.fillActive = true;
    }

    var bank = this.fillActive ? g.fill : (this.section === "chorus" ? g.chorus : g.verse);
    var now = this.ctx.currentTime;

    /* 4-bar musical macro-phrasing */
    var barMod = (this.barCount - 1) % 4;
    var phraseBoost = (barMod === 3 && stepIndex >= g.steps - 4) ? 1.05 : 1.0;
    var oneAnchor = (barMod === 0 && stepIndex === 0) ? 1.04 : 1.0;

    /* Record exact unswung beat boundary for PocketLiveSync (Red Team P0-4 fix: zero swing jitter!) */
    var bpb = g.beatsPerBar || (g.steps === 12 ? 3 : 4);
    var stepsPerBeat = Math.max(1, g.steps / bpb);
    if ((stepIndex % stepsPerBeat) === 0) {
      this.lastBeatAudioSec = time;
    }

    /* Voice-specific micro-timing pocket (anchor kick, laid-back snare, groove-aware hat, brush attack pre-comp) */
    var isLazyGroove = Boolean(LAZY_POCKET_GROOVES[g.id]);
    var isPushGroove = Boolean(PUSH_HAT_GROOVES[g.id]);
    var isBackbeat = (g.steps === 16 && (stepIndex === 4 || stepIndex === 12)) || (g.steps === 12 && stepIndex === 6);

    var kickOff = (Math.random() - 0.5) * 0.0024;
    /* Pre-compensate brush sweep 22ms linear attack by -0.006s so brush backbeats sit in pocket (Red Team P2-3) */
    var snareBias = (this.kit === "tape" || isLazyGroove) ? 0.008 : (this.kit === "brush" ? -0.004 : 0.003);
    var snareOff = (isBackbeat ? snareBias : 0.002) + (Math.random() - 0.5) * 0.0032;
    var hatBias = isPushGroove ? -0.0015 : ((isLazyGroove || GENTLE_GROOVES[g.id]) ? 0.0020 : 0.0);
    var hatOff = hatBias + (Math.random() - 0.5) * 0.0030;

    var tKick = Math.max(now + 0.002, time + kickOff);
    var tSnare = Math.max(now + 0.002, time + snareOff);
    var tHat = Math.max(now + 0.002, time + hatOff);

    var vCrash = 0;
    if (stepIndex === 0 && this.crashOnNextOne) {
      this.crashOnNextOne = false;
      var gentle = Boolean(GENTLE_GROOVES[g.id]);
      vCrash = gentle ? 0.38 : 0.76;
      this.triggerCrash(tKick, vCrash);
    }

    var vKick = bank.kick ? bank.kick[stepIndex] : 0;
    var vSnare = bank.snare ? bank.snare[stepIndex] : 0;
    var vHat = bank.hat ? bank.hat[stepIndex] : 0;
    var vRim = bank.rim ? bank.rim[stepIndex] : 0;
    var vTom = bank.tom ? bank.tom[stepIndex] : 0;
    var isWeakHand = (stepIndex % 2) === 1;

    /* Subtle bar-4 musical variation so loops feel alive without breaking pocket (Red Team P2-3) */
    if (!this.fillActive && barMod === 3 && g.steps === 16 && stepIndex === 14 && vKick === 0 && vSnare === 0 && !GENTLE_GROOVES[g.id]) {
      if (this.section === "chorus" && Math.random() < 0.45) vKick = 0.34;
    }

    if (vKick > 0) this.triggerKick(tKick, vKick * oneAnchor * (0.95 + Math.random() * 0.09));
    if (vSnare > 0) {
      var snHand = (this.fillActive && isWeakHand) ? 0.88 : 1.0;
      this.triggerSnare(tSnare, vSnare * phraseBoost * snHand * (0.93 + Math.random() * 0.11), isWeakHand);
    }
    if (vHat > 0) this.triggerHat(tHat, vHat * phraseBoost * (0.90 + Math.random() * 0.15), stepIndex, g.steps);
    if (vRim > 0) this.triggerRim(tSnare, vRim * (0.92 + Math.random() * 0.12), 1.0);
    if (vTom > 0) this.triggerTom(tSnare, vTom * (0.93 + Math.random() * 0.11));

    /* Exact multi-band, voice-timestamped echo telemetry for PocketLiveSync v3.0 (Red Team P0-3 fix!) */
    if (typeof this.onHitCallback === "function") {
      var volScale = this.userVolume || 0.78;
      var lowE = (vKick * 1.0 + vTom * 0.35) * volScale;
      var midE = (vSnare * 1.0 + vTom * 0.65 + vRim * 0.55 + vCrash * 0.35) * volScale;
      var hiE = (vHat * 0.60 + vSnare * 0.45 + vCrash * 0.85 + vRim * 0.25) * volScale;
      var totalE = lowE + midE + hiE;
      if (totalE > 0.02) {
        this.onHitCallback(time, totalE, {
          tKick: tKick,
          tSnare: tSnare,
          tHat: tHat,
          low: lowE,
          mid: midE,
          high: hiE,
          kit: this.kit,
          vol: volScale
        });
      }
    }

    if (typeof this.onStepCallback === "function") {
      var delayMs = Math.max(0, (time - now) * 1000);
      var fillState = this.fillActive;
      var cb = this.onStepCallback;
      var energyMeta = { kick: vKick, snare: vSnare, isCountIn: false };
      var selfEng = this;
      var tid = window.setTimeout(function () {
        var idx = selfEng.stepTimerIds.indexOf(tid);
        if (idx >= 0) selfEng.stepTimerIds.splice(idx, 1);
        if (!selfEng.isPlaying) return;
        cb(stepIndex, g.steps, fillState, energyMeta);
      }, delayMs);
      this.stepTimerIds.push(tid);
    }
  };

  PocketDrumEngine.prototype.getStepDurationSec = function () {
    var g = this.groove;
    var effBpm = clamp(this.exactBpm || this.bpm, 40, 220);
    if (!g) return 60.0 / effBpm / 4.0;
    var bpb = g.beatsPerBar || (g.steps === 12 ? 3 : 4);
    var spb = Math.max(1, (g.steps || 16) / bpb);
    return (60.0 / effBpm) / spb;
  };

  /* Exact swing-free beat boundary anchor for PocketLiveSync v3.0 (Red Team P0-4) */
  PocketDrumEngine.prototype.getBeatAnchorSec = function () {
    var g = this.groove;
    if (!g) return this.nextNoteTime;
    if (this.lastBeatAudioSec > 0) return this.lastBeatAudioSec;
    var bpb = g.beatsPerBar || (g.steps === 12 ? 3 : 4);
    var spb = Math.max(1, (g.steps || 16) / bpb);
    var stepSec = this.getStepDurationSec();
    return this.nextNoteTime - (this.currentStep % spb) * stepSec;
  };

  PocketDrumEngine.prototype.advanceStep = function () {
    var g = this.groove;
    if (!g) return;
    /* Exact meter-aware step duration (fixes 6/8 playing 50% too slow, Red Team P0-5!) */
    var baseStepSec = this.getStepDurationSec();
    var swing = g.swing || 0;

    var dur = baseStepSec;
    if (swing > 0 && g.steps === 16) {
      if (g.swingMode === "16th") {
        /* Authentic Neo-Soul / Lo-Fi / Reggae 16th-note swing (delays odd 16ths) */
        dur = (this.currentStep % 2 === 0)
          ? baseStepSec * (1 + swing * 0.55)
          : baseStepSec * (1 - swing * 0.55);
      } else {
        /* Classic 8th-note shuffle / jazz swing (delays odd 8th pairs) */
        var posInBeat = this.currentStep % 4;
        dur = (posInBeat === 0 || posInBeat === 1)
          ? baseStepSec * (1 + swing * 0.5)
          : baseStepSec * (1 - swing * 0.5);
      }
    }

    this.nextNoteTime += dur;
    this.currentStep = (this.currentStep + 1) % g.steps;
  };

  PocketDrumEngine.prototype.scheduler = function () {
    if (!this.isPlaying || !this.ctx || !this.groove) return;
    var now = this.ctx.currentTime;
    /* Background-tab catch-up guard: NEVER fire 50 missed hits simultaneously on tab return (Red Team P0-7!) */
    if (now - this.nextNoteTime > 0.25) {
      var stepSec = this.getStepDurationSec();
      var barSec = stepSec * (this.groove.steps || 16);
      if (barSec > 0.2) {
        var skippedBars = Math.floor((now - this.nextNoteTime) / barSec);
        if (skippedBars > 0) this.nextNoteTime += skippedBars * barSec;
      }
      var guard = 0;
      while (this.nextNoteTime < now + 0.015 && guard < 32) {
        this.advanceStep();
        guard += 1;
      }
    }
    var lookahead = this.clockWorker ? 0.075 : 0.11;
    while (this.nextNoteTime < now + lookahead) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      this.advanceStep();
    }
  };

  PocketDrumEngine.prototype.start = function (startDelaySec, opts) {
    var self = this;
    var cfg = opts || {};
    var lead = typeof startDelaySec === "number" && isFinite(startDelaySec)
      ? clamp(startDelaySec, 0.02, 1.80)
      : 0.04;
    return this.ensureContext().then(function () {
      if (self.isPlaying) return;
      self.isPlaying = true;
      var steps = (self.groove && self.groove.steps) ? self.groove.steps : 16;
      var startStep = (typeof cfg.startStep === "number" && isFinite(cfg.startStep))
        ? (((Math.round(cfg.startStep) % steps) + steps) % steps)
        : 0;
      self.currentStep = startStep;
      self.barCount = 0;
      self.tomCascadeIdx = 0;
      self.fillActive = false;
      self.fillPending = false;
      self.fillAtHalfBar = false;
      self.crashOnNextOne = false;
      self.lastBeatAudioSec = -1;
      self.lastSyncOnePerfMs = 0;
      var wantCountIn = Boolean(self.countInEnabled && cfg.allowCountIn);
      self.countInRemaining = (wantCountIn && self.groove) ? self.groove.steps : 0;
      self.updateBusColor(false);
      self.nextNoteTime = self.ctx.currentTime + lead;
      self.scheduler();
      /* Use background-safe Web Worker ticker when available (immune to 1000ms tab throttling, Red Team P0-7) */
      if (!self.clockWorker && typeof Worker === "function" && window.location && window.location.protocol !== "file:") {
        try {
          self.clockWorker = new Worker("./clock-worker.js");
          self.clockWorker.onmessage = function () {
            self.scheduler();
          };
          self.clockWorker.onerror = function () {
            if (self.clockWorker) {
              try { self.clockWorker.terminate(); } catch (_) {}
              self.clockWorker = null;
            }
            if (self.isPlaying && !self.timerId) {
              self.timerId = window.setInterval(function () { self.scheduler(); }, 25);
            }
          };
        } catch (_) {
          self.clockWorker = null;
        }
      }
      if (self.clockWorker) {
        self.clockWorker.postMessage({ cmd: "start", intervalMs: 20 });
      } else {
        self.timerId = window.setInterval(function () {
          self.scheduler();
        }, 25);
      }
    });
  };

  PocketDrumEngine.prototype.stop = function () {
    this.isPlaying = false;
    this.fillActive = false;
    this.fillPending = false;
    this.fillAtHalfBar = false;
    this.countInRemaining = 0;
    this.lastBeatAudioSec = -1;
    this.lastSyncOnePerfMs = 0;
    if (this.clockWorker) {
      try { this.clockWorker.postMessage({ cmd: "stop" }); } catch (_) {}
    }
    if (this.timerId) {
      window.clearInterval(this.timerId);
      this.timerId = 0;
    }
    /* Cancel any pending UI beat-LED callbacks so LEDs never flash after Stop (Red Team P2-2) */
    if (this.stepTimerIds && this.stepTimerIds.length) {
      for (var i = 0; i < this.stepTimerIds.length; i += 1) {
        window.clearTimeout(this.stepTimerIds[i]);
      }
      this.stepTimerIds = [];
    }
  };

  /* Responsive 2-beat tail fill: hits cleanly at half-bar, immediate pickup in 3rd quarter, or next bar if past 75% */
  PocketDrumEngine.prototype.queueFill = function () {
    if (!this.isPlaying || !this.groove) return;
    var frac = this.currentStep / this.groove.steps;
    if (frac < 0.48) {
      this.fillAtHalfBar = true;
      this.fillPending = false;
    } else if (frac < 0.76) {
      this.fillActive = true;
      this.fillAtHalfBar = false;
      this.fillPending = false;
    } else {
      this.fillPending = true;
      this.fillAtHalfBar = false;
    }
  };

  PocketDrumEngine.prototype.setGroove = function (groove) {
    this.groove = groove;
    this.lastBeatAudioSec = -1;
    if (groove && this.currentStep >= groove.steps) {
      this.currentStep = 0;
    }
  };

  PocketDrumEngine.prototype.setBpm = function (bpm, opts) {
    var v = Number(bpm);
    if (!isFinite(v) || v <= 0) return;
    if (opts && opts.foldOctave) {
      while (v > 200) v *= 0.5;
      while (v < 50) v *= 2.0;
    }
    this.exactBpm = clamp(v, 50, 200);
    this.bpm = clamp(Math.round(this.exactBpm), 50, 200);
  };

  PocketDrumEngine.prototype.setKit = function (kit) {
    this.kit = KIT_MASTER[kit] ? kit : "cajon";
    this.updateBusColor(true);
  };

  PocketDrumEngine.prototype.setSection = function (section) {
    this.section = section === "chorus" ? "chorus" : "verse";
    this.updateBusColor(true);
  };

  PocketDrumEngine.prototype.setCountIn = function (enabled) {
    this.countInEnabled = Boolean(enabled);
  };

  /* Smooth live phase micro-nudge (e.g. ±15ms for Bluetooth/speaker delay or LiveSync) */
  PocketDrumEngine.prototype.nudgePhase = function (deltaSec) {
    if (!this.isPlaying || !this.ctx || !isFinite(deltaSec) || !this.groove) return;
    var shifted = this.nextNoteTime + deltaSec;
    if (this.lastBeatAudioSec > 0) this.lastBeatAudioSec += deltaSec;
    var floorT = this.ctx.currentTime + 0.008;
    var stepSec = this.getStepDurationSec();
    var guard = 0;
    while (shifted < floorT && guard < 16) {
      shifted += stepSec;
      this.currentStep = (this.currentStep + 1) % this.groove.steps;
      guard += 1;
    }
    this.nextNoteTime = shifted;
  };

  /* Instant 1-tap bar-phase correction (flips Beat 1<->3 in 4/4 for Reggae One-Drop, or nudges Beat 1 in 3/4) */
  PocketDrumEngine.prototype.flipPhase = function () {
    var g = this.groove;
    if (!g || !g.steps) return 0;
    var shift = g.steps === 16 ? 8 : Math.max(1, Math.round(g.steps / (g.beatsPerBar || 3)));
    this.currentStep = (this.currentStep + shift) % g.steps;
    return shift;
  };

  /* DJ-grade Beat-1 Sync:
   * - 1st tap: snaps Beat 1 cleanly to NOW immediately.
   * - 2nd tap (1..4 bars later): snaps Beat 1 AND fine-tunes exactBpm to lock drifting live recordings! */
  PocketDrumEngine.prototype.syncDownbeatNow = function () {
    var nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this.isPlaying || !this.ctx || !this.groove) {
      this.lastSyncOnePerfMs = nowMs;
      return this.start(0.02, { allowCountIn: false }).then(function () {
        return { bpmAdjusted: false };
      });
    }
    var bpmAdjusted = false;
    var bpb = this.groove.beatsPerBar || (this.groove.steps === 12 ? 3 : 4);
    var curBarSec = (60.0 / clamp(this.exactBpm || this.bpm, 40, 220)) * bpb;
    if (this.lastSyncOnePerfMs > 0) {
      var dtSec = (nowMs - this.lastSyncOnePerfMs) / 1000;
      var estBars = Math.round(dtSec / Math.max(0.5, curBarSec));
      if (estBars >= 1 && estBars <= 4) {
        var measuredBarSec = dtSec / estBars;
        var relErr = Math.abs(measuredBarSec - curBarSec) / Math.max(0.5, curBarSec);
        if (relErr <= 0.08) {
          var newBpm = (60.0 * bpb) / measuredBarSec;
          this.setBpm(newBpm, { foldOctave: false });
          bpmAdjusted = true;
        }
      }
    }
    this.lastSyncOnePerfMs = nowMs;
    this.currentStep = 0;
    this.countInRemaining = 0;
    this.fillActive = false;
    this.fillPending = false;
    this.fillAtHalfBar = false;
    this.nextNoteTime = this.ctx.currentTime + 0.015;
    this.lastBeatAudioSec = this.nextNoteTime;
    this.scheduler();
    return Promise.resolve({ bpmAdjusted: bpmAdjusted, exactBpm: this.exactBpm });
  };

  global.PocketDrumEngine = PocketDrumEngine;
})(window);
