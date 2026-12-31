(function (global) {
  "use strict";

  /*
   * PocketDrumEngine v36.0 — Modern Studio & Acoustic Hybrid Drum Engine
   * 10 loudness-matched kits (25 VCSL CC0 transients with decay gates/EQ + pure Web Audio beds):
   *  - modern-pop: Tight 2-stage punch kick + 3-burst layered clap snare + silky hybrid hi-hat (default)
   *  - club:       Ultra-tight mono-choke sub kick + high-tuned UKG/DnB rim-snare + Amapiano log-perc rim
   *  - indie:      Dry close-mic studio shells + gated maple snare + tight thin bronze hi-hat
   *  - 808:        2-stage harmonic-saturated sub kick + crisp Trap snap snare + TR-808 electronic hi-hat
   *  - folk:       Bright studio maple kit + high-passed acoustic kick transient + gated hi-hat
   *  - tape:       70s towel-damped tight snare (135ms) + pillowy kick + warm 2x-oversampled tape glue
   *  - arena:      Stadium punchy kick + pre-delayed wide snare reverb + big bronze crash
   *  - cajon:      Birch wooden box bass + palm edge slap + real wooden cross-stick rim + bright shaker
   *  - brush:      Silky dual-bandpass wire-brush sweep + warm felt jazz kick + clear jazz ride
   *  - zen:        Elastic Tanggu hall drum + warm hollow woodblock + singing bronze gong
   *
   * Zero-latency master console architecture (0ms lookahead):
   *  - Room send HPF (210 Hz) -> Kit-tuned Pre-Delay (4-18 ms) -> 280ms Stereo Hardwood IR -> LPF
   *  - Master EQ: 30 Hz sub-HPF (adjustable via setOutputHighpass) -> 62 Hz chest punch ->
   *    320 Hz mud dip -> 3.6 kHz presence -> 10.5 kHz air shelf (or tape LPF)
   *  - Phase-aligned Path A (Warm Console Tape, 2x oversample) + Path B (0ms Parallel NY-Glue, 2x oversample)
   *    -> Expanded-headroom soft limiter (knee=0.72, ceil=0.95, 2x oversample) -> Master fader
   */

  var _S = global.PocketDrumSamples || {};
  var GENTLE_GROOVES = _S.GENTLE_GROOVES || {};
  var PUSH_HAT_GROOVES = _S.PUSH_HAT_GROOVES || {};
  var LAZY_POCKET_GROOVES = _S.LAZY_POCKET_GROOVES || {};
  var KIT_MASTER = _S.KIT_MASTER || {};
  var ROOM_SENDS = _S.ROOM_SENDS || {};
  var clamp = _S.clamp || function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  var createPinkBuffer = _S.createPinkBuffer;
  var createWhiteBuffer = _S.createWhiteBuffer;
  var createBronzeHatBuffer = _S.createBronzeHatBuffer;
  var createElectronicHatBuffer = _S.createElectronicHatBuffer || _S.createBronzeHatBuffer;
  var createBronzeCrashBuffer = _S.createBronzeCrashBuffer;
  var createStudioRoomIR = _S.createStudioRoomIR;
  var createLimiterCurve = _S.createLimiterCurve;
  var createTapeCurve = _S.createTapeCurve;
  var createParallelGlueCurve = _S.createParallelGlueCurve || _S.createTapeCurve;
  var createSubDriveCurve = _S.createSubDriveCurve || _S.createTapeCurve;

  function PocketDrumEngine() {
    this.ctx = null;
    this.dryBus = null;
    this.roomSend = null;
    this.roomPreDelay = null;
    this.roomLPF = null;
    this.roomReturn = null;
    this.subHPF = null;
    this.subPunch = null;
    this.mudDip = null;
    this.presence = null;
    this.warmLow = null; /* legacy alias to subPunch */
    this.airRoll = null;
    this.tapeDrive = null;
    this.tapeMakeup = null;
    this.parDrive = null;
    this.parReturn = null;
    this.busSum = null;
    this.limiter = null;
    this.master = null;
    this.meterAnalyser = null;
    this._meterBuf = null;
    this._meterByteBuf = null;
    this.voiceStrips = null;

    this.pinkBuf = null;
    this.whiteBuf = null;
    this.bronzeHatBuf = null;
    this.electronicHatBuf = null;
    this.bronzeCrashBuf = null;
    this.subDriveCurve = null;

    this.isPlaying = false;
    this.bpm = 116;
    this.exactBpm = 116;
    this.userVolume = 0.78;
    this.lastSyncOnePerfMs = 0;
    this.kit = "modern-pop"; /* modern-pop | club | indie | 808 | folk | tape | arena | cajon | brush | zen */
    this.section = "verse";  /* verse | chorus */
    this.topperMode = false; /* Percussion-only overlay for songs that already have full drums */
    this.autoFillEnabled = true; /* Human 8-bar natural phrasing & soft fill */
    this.dynamicsScale = 1.0; /* Mood-level velocity restraint (0.45..1.0) for calm/classical play */
    this.fillPending = false;
    this.fillActive = false;
    this.fillAtHalfBar = false;
    this.crashOnNextOne = false;
    this.countInEnabled = false;
    this.countInRemaining = 0;
    this.groove = null;
    this.stepOverrides = {};

    this.currentStep = 0;
    this.barCount = 0;
    this.nextNoteTime = 0;
    this.lastBeatAudioSec = -1;
    this.timerId = 0;
    this.clockWorker = null;
    this.stepTimerIds = [];
    this.outroTimerId = 0;
    this.startGen = 0;
    this.visualGen = 0;
    this.activeOpenHatGain = null;
    this.activeKickGain = null;
    this.onStepCallback = null;
    this.onHitCallback = null;
    this.onBarCallback = null;
    this.onOutroDoneCallback = null;
    this.visualLatencySec = 0;

    /* v30.0-v36.0 user mixer, feel, high-pass, strict grid, break & outro state */
    this.sampleBank = (_S.createHybridBank) ? _S.createHybridBank() : null;
    this.userSwing = null;      /* null = use groove default; else 0..0.45 */
    this.roomScale = 1.0;       /* 0..1.6 multiplier on KIT_MASTER.roomGain */
    this.outputHighpassHz = 30; /* 30 Hz default; 190 Hz during speaker Pitch Run */
    this.strictGrid = false;    /* true = 0ms random jitter & 0ms snare lag (Blind Beat test) */
    this.voiceGains = { kick: 1.0, snare: 1.0, hat: 1.0, rim: 1.0 };
    this.voiceMutes = { kick: false, snare: false, hat: false, rim: false };
    this.outroPending = false;
    this.breakMuted = false;

    /* Auto-descending 3-tom cascade state */
    this.tomCascadeIdx = 0;
    this.lastTomTime = -10;
  }

  PocketDrumEngine.prototype.ensureContext = function (externalCtx) {
    if (this.ctx && this.ctx.state === "closed") {
      this.ctx = null;
      this.dryBus = null;
      this.subHPF = null;
      this.roomPreDelay = null;
      this.parReturn = null;
      this.busSum = null;
      this.master = null;
      this.meterAnalyser = null;
      this._meterBuf = null;
      this._meterByteBuf = null;
      this.voiceStrips = null;
      this.activeKickGain = null;
      this.activeOpenHatGain = null;
    }
    if (!this.ctx) {
      var ctx = externalCtx || null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        try {
          ctx = new AC({ latencyHint: "interactive" });
        } catch (_) {
          ctx = new AC();
        }
      }
      this.ctx = ctx;

      /* Pre-bake procedural acoustic & electronic buffers once (~400 KB total) */
      this.pinkBuf = createPinkBuffer(ctx, 2.0);
      this.whiteBuf = createWhiteBuffer(ctx, 1.5);
      this.bronzeHatBuf = createBronzeHatBuffer(ctx, 0.70);
      this.electronicHatBuf = createElectronicHatBuffer ? createElectronicHatBuffer(ctx, 0.55) : this.bronzeHatBuf;
      this.bronzeCrashBuf = createBronzeCrashBuffer(ctx, 2.20);
      this.subDriveCurve = createSubDriveCurve ? createSubDriveCurve() : createTapeCurve();
      var roomIr = createStudioRoomIR(ctx);

      /* Dry + Pre-Delayed Studio Room Send Bus */
      var dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;

      var roomSend = ctx.createGain();
      roomSend.gain.value = 1.0;

      var roomSendHPF = ctx.createBiquadFilter();
      roomSendHPF.type = "highpass";
      roomSendHPF.frequency.value = 210;
      roomSendHPF.Q.value = 0.707;

      var roomPreDelay = null;
      if (typeof ctx.createDelay === "function") {
        roomPreDelay = ctx.createDelay(0.04);
        roomPreDelay.delayTime.value = 0.014;
      }

      var roomConv = ctx.createConvolver();
      roomConv.normalize = false;
      roomConv.buffer = roomIr;

      var roomLPF = ctx.createBiquadFilter();
      roomLPF.type = "lowpass";
      roomLPF.frequency.value = 7800;
      roomLPF.Q.value = 0.7;

      var roomReturn = ctx.createGain();
      roomReturn.gain.value = 0.30;

      roomSend.connect(roomSendHPF);
      if (roomPreDelay) {
        roomSendHPF.connect(roomPreDelay);
        roomPreDelay.connect(roomConv);
      } else {
        roomSendHPF.connect(roomConv);
      }
      roomConv.connect(roomLPF);
      roomLPF.connect(roomReturn);

      /* 4-Band Modern Studio Master EQ */
      var subHPF = ctx.createBiquadFilter();
      subHPF.type = "highpass";
      subHPF.frequency.value = clamp(this.outputHighpassHz || 30, 20, 600);
      subHPF.Q.value = 0.707;

      var subPunch = ctx.createBiquadFilter();
      subPunch.type = "peaking";
      subPunch.frequency.value = 62;
      subPunch.Q.value = 1.1;
      subPunch.gain.value = 2.2;

      var mudDip = ctx.createBiquadFilter();
      mudDip.type = "peaking";
      mudDip.frequency.value = 320;
      mudDip.Q.value = 1.25;
      mudDip.gain.value = -2.2;

      var presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 3600;
      presence.Q.value = 0.95;
      presence.gain.value = 1.8;

      var airRoll = ctx.createBiquadFilter();
      airRoll.type = "highshelf";
      airRoll.frequency.value = 10500;
      airRoll.gain.value = 2.2;

      /* Path A: Warm Console Main (0ms, 2x oversample) */
      var tapeDrive = ctx.createGain();
      tapeDrive.gain.value = 1.12;

      var tapeShaper = ctx.createWaveShaper();
      tapeShaper.curve = createTapeCurve();
      tapeShaper.oversample = "2x";

      var tapeMakeup = ctx.createGain();
      tapeMakeup.gain.value = (0.92 / Math.tanh(1.12)) * 0.94;

      /* Path B: 0ms Parallel NY-Glue Punch (2x oversample matches Path A phase!) */
      var parDrive = ctx.createGain();
      parDrive.gain.value = 2.45;

      var parShaper = ctx.createWaveShaper();
      parShaper.curve = createParallelGlueCurve ? createParallelGlueCurve() : createTapeCurve();
      parShaper.oversample = "2x";

      var parReturn = ctx.createGain();
      parReturn.gain.value = 0.22 * 0.94;

      var busSum = ctx.createGain();
      busSum.gain.value = 1.0;

      /* Zero-latency expanded-headroom soft limiter (knee=0.72, ceil=0.95, 2x oversample) */
      var limiter = ctx.createWaveShaper();
      limiter.curve = createLimiterCurve();
      limiter.oversample = "2x";

      var masterOut = ctx.createGain();
      masterOut.gain.value = 0.90 * this.userVolume;

      dryBus.connect(subHPF);
      roomReturn.connect(subHPF);
      subHPF.connect(subPunch);
      subPunch.connect(mudDip);
      mudDip.connect(presence);
      presence.connect(airRoll);

      airRoll.connect(tapeDrive);
      tapeDrive.connect(tapeShaper);
      tapeShaper.connect(tapeMakeup);
      tapeMakeup.connect(busSum);

      airRoll.connect(parDrive);
      parDrive.connect(parShaper);
      parShaper.connect(parReturn);
      parReturn.connect(busSum);

      busSum.connect(limiter);
      limiter.connect(masterOut);
      masterOut.connect(ctx.destination);

      /* Side-chain pre-fader RMS analyser off busSum (0ms added latency, skipped on OfflineAudioContext) */
      var meterAnalyser = null;
      var meterBuf = null;
      if (typeof ctx.createAnalyser === "function" && typeof ctx.startRendering !== "function") {
        meterAnalyser = ctx.createAnalyser();
        meterAnalyser.fftSize = 256;
        meterAnalyser.smoothingTimeConstant = 0;
        busSum.connect(meterAnalyser);
        meterBuf = new Float32Array(meterAnalyser.fftSize);
      }

      this.dryBus = dryBus;
      this.roomSend = roomSend;
      this.roomPreDelay = roomPreDelay;
      this.roomLPF = roomLPF;
      this.roomReturn = roomReturn;
      this.subHPF = subHPF;
      this.subPunch = subPunch;
      this.mudDip = mudDip;
      this.presence = presence;
      this.warmLow = subPunch;
      this.airRoll = airRoll;
      this.tapeDrive = tapeDrive;
      this.tapeMakeup = tapeMakeup;
      this.parDrive = parDrive;
      this.parReturn = parReturn;
      this.busSum = busSum;
      this.limiter = limiter;
      this.master = masterOut;
      this.meterAnalyser = meterAnalyser;
      this._meterBuf = meterBuf;
      this._meterByteBuf = null;

      /* Pre-allocate 6 persistent voice strips (eliminates ~600 AudioNode/sec GC churn) */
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
      this.applyVoiceMix(false);
      if (this.sampleBank) this.sampleBank.preload(ctx);
    }
    if ((this.ctx.state === "suspended" || this.ctx.state === "interrupted") && typeof this.ctx.startRendering !== "function") {
      return this.ctx.resume();
    }
    return Promise.resolve();
  };

  /* Smoothly morph console color, room pre-delay & air, 4-band EQ, parallel NY-Glue & voice room sends */
  PocketDrumEngine.prototype.updateBusColor = function (smooth) {
    if (!this.ctx || !this.roomLPF) return;
    var p = KIT_MASTER[this.kit] || KIT_MASTER["modern-pop"] || KIT_MASTER.cajon;
    var isChorus = this.section === "chorus";
    var now = this.ctx.currentTime;
    var tau = smooth ? 0.09 : 0.005;

    var targetRoomGain = p.roomGain * (isChorus ? 1.22 : 1.0) * clamp(this.roomScale, 0, 1.6);
    var targetDrive = p.drive + (isChorus ? 0.12 : 0.0);
    var kitGain = (typeof p.kitGain === "number" && isFinite(p.kitGain)) ? p.kitGain : 1.0;
    var targetMakeup = (0.92 / Math.tanh(targetDrive)) * kitGain;
    var targetPar = (typeof p.parallelMix === "number" ? p.parallelMix : 0) * (isChorus ? 1.15 : 1.0) * kitGain;
    var targetSubDb = typeof p.subDb === "number" ? p.subDb : (p.warmDb || 1.5);
    var targetPresDb = typeof p.presDb === "number" ? p.presDb : 0.8;
    var targetPreDelay = clamp(typeof p.roomPreDelay === "number" ? p.roomPreDelay : 0.008, 0, 0.038);

    if (this.roomPreDelay) {
      this.roomPreDelay.delayTime.setTargetAtTime(targetPreDelay, now, tau);
    }
    this.roomLPF.frequency.setTargetAtTime(p.roomLPF, now, tau);
    this.roomReturn.gain.setTargetAtTime(targetRoomGain, now, tau);
    if (this.subPunch) this.subPunch.gain.setTargetAtTime(targetSubDb, now, tau);
    if (this.presence) this.presence.gain.setTargetAtTime(targetPresDb, now, tau);
    this.airRoll.type = p.airType;
    this.airRoll.frequency.setTargetAtTime(p.airHz, now, tau);
    if (p.airType === "highshelf") {
      this.airRoll.gain.setTargetAtTime(p.airDb, now, tau);
    } else {
      this.airRoll.Q.setTargetAtTime(0.65, now, tau);
    }
    this.tapeDrive.gain.setTargetAtTime(targetDrive, now, tau);
    this.tapeMakeup.gain.setTargetAtTime(targetMakeup, now, tau);
    if (this.parReturn) {
      this.parReturn.gain.setTargetAtTime(targetPar, now, tau);
    }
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

  /* v36.0 Pitch Run speaker anti-bleed high-pass control (0 or <=20 restores default 30 Hz) */
  PocketDrumEngine.prototype.setOutputHighpass = function (hz) {
    var num = Number(hz);
    var targetHz = (!isFinite(num) || num <= 20) ? 30 : clamp(num, 20, 600);
    this.outputHighpassHz = targetHz;
    if (this.subHPF && this.ctx) {
      this.subHPF.frequency.setTargetAtTime(targetHz, this.ctx.currentTime, 0.025);
    }
    return targetHz;
  };

  /* Exposes master dry bus for ChallengeHub / Pitch Run guide tones & MediaRecorder taps */
  PocketDrumEngine.prototype.getMasterDryBus = function () {
    return this.dryBus;
  };

  PocketDrumEngine.prototype.setVolume = function (vol) {
    var v = clamp(Number(vol), 0.0, 1.25);
    if (!isFinite(v)) return;
    this.userVolume = v;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0.90 * v, this.ctx.currentTime, 0.02);
    }
  };

  /* True pre-fader RMS bus meter (side-chained off busSum, 0ms latency, zero per-frame typed-array GC) */
  PocketDrumEngine.prototype.getMeterRms = function () {
    var analyser = this.meterAnalyser;
    if (!analyser || !this.ctx || this.ctx.state !== "running") {
      return { rms: 0, dbfs: -60, norm: 0, peak: false };
    }
    var buf = this._meterBuf;
    if (!buf || buf.length !== analyser.fftSize) {
      buf = new Float32Array(analyser.fftSize);
      this._meterBuf = buf;
    }
    var sumSq = 0;
    if (typeof analyser.getFloatTimeDomainData === "function") {
      analyser.getFloatTimeDomainData(buf);
      for (var i = 0; i < buf.length; i += 1) {
        var s = buf[i];
        sumSq += s * s;
      }
    } else if (typeof analyser.getByteTimeDomainData === "function") {
      if (!this._meterByteBuf || this._meterByteBuf.length !== analyser.fftSize) {
        this._meterByteBuf = new Uint8Array(analyser.fftSize);
      }
      var bbuf = this._meterByteBuf;
      analyser.getByteTimeDomainData(bbuf);
      for (var bi = 0; bi < bbuf.length; bi += 1) {
        var bs = (bbuf[bi] - 128) / 128;
        sumSq += bs * bs;
      }
    } else {
      return { rms: 0, dbfs: -60, norm: 0, peak: false };
    }
    var rms = Math.sqrt(sumSq / buf.length);
    if (!isFinite(rms)) {
      return { rms: 0, dbfs: -60, norm: 0, peak: false };
    }
    var dbfs = 20 * (Math.log10 ? Math.log10(rms + 1e-6) : (Math.log(rms + 1e-6) / Math.LN10));
    var norm = clamp((dbfs + 24) / 21.5, 0, 1);
    return {
      rms: rms,
      dbfs: dbfs,
      norm: norm,
      peak: dbfs >= -3.0
    };
  };

  /* Route a voice node into persistent stereo strip (zero per-hit panner/send allocation!) */
  PocketDrumEngine.prototype.connectVoice = function (voiceNode, voiceName, panVal, time) {
    var strip = this.voiceStrips && this.voiceStrips[voiceName];
    if (strip) {
      if (voiceName === "tom" && strip.pan && typeof panVal === "number" && this.ctx) {
        var tPan = (typeof time === "number" && isFinite(time)) ? Math.max(this.ctx.currentTime, time) : this.ctx.currentTime;
        strip.pan.pan.setValueAtTime(clamp(panVal, -1, 1), tPan);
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
    var drift = this.strictGrid ? 1.0 : (1 + (Math.random() - 0.5) * 0.008);
    var kit = this.kit;

    /* Kick Mono-Choke for modern tight & 808 sub kits (zero low-end phase mud on rapid kicks!) */
    var isMonoChoke = (kit === "808" || kit === "club" || kit === "modern-pop");
    if (isMonoChoke && this.activeKickGain) {
      try {
        this.activeKickGain.gain.cancelScheduledValues(time);
        this.activeKickGain.gain.setTargetAtTime(0.0005, time, 0.004);
      } catch (_) {}
      this.activeKickGain = null;
    }

    var out = ctx.createGain();
    out.gain.setValueAtTime(1.0, time);
    this.connectVoice(out, "kick", 0);
    if (isMonoChoke) this.activeKickGain = out;

    if (this.sampleBank) {
      this.sampleBank.playOverlay(this.ctx, out, time, this.kit, "kick", v, { strictGrid: this.strictGrid });
    }

    var startHz, midHz = 0, midSec = 0, endHz, sweepSec, decaySec, fundGain;
    var subDriveAmt = 0, subLpfHz = 400;
    var bodyStart, bodyEnd, bodySweep, bodyBpHz, bodyBpQ, bodyGainAmt;
    var trBuf, trHz, trQ, trAtk, trDec, trGainAmt;

    if (kit === "modern-pop") {
      /* Billboard / Nu-Disco 2-stage punch kick + warm sub harmonics for mobile translation */
      startHz = 235 * (1 + 0.06 * v); midHz = 76; midSec = 0.011; endHz = 52; sweepSec = 0.042;
      decaySec = 0.205; fundGain = 0.94; subDriveAmt = 1.35; subLpfHz = 420;
      bodyStart = 215; bodyEnd = 96; bodySweep = 0.022; bodyBpHz = 240; bodyBpQ = 1.5; bodyGainAmt = 0.22;
      trBuf = this.whiteBuf; trHz = 3400; trQ = 1.4; trAtk = 0.0005; trDec = 0.009; trGainAmt = 0.26;
    } else if (kit === "club") {
      /* Ultra-tight UKG / Jersey Club / Liquid DnB impact sub kick */
      startHz = 280 * (1 + 0.06 * v); midHz = 82; midSec = 0.009; endHz = 48; sweepSec = 0.036;
      decaySec = 0.195; fundGain = 0.96; subDriveAmt = 1.55; subLpfHz = 400;
      bodyStart = 240; bodyEnd = 95; bodySweep = 0.012; bodyBpHz = 260; bodyBpQ = 1.3; bodyGainAmt = 0.28;
      trBuf = this.whiteBuf; trHz = 4200; trQ = 1.6; trAtk = 0.0005; trDec = 0.006; trGainAmt = 0.26;
    } else if (kit === "indie") {
      /* Dry close-mic indie studio kick: tight 165ms decay + warm papery beater */
      startHz = 150 * (1 + 0.06 * v); endHz = 50; sweepSec = 0.034; decaySec = 0.165; fundGain = 0.92;
      bodyStart = 190; bodyEnd = 90; bodySweep = 0.024; bodyBpHz = 190; bodyBpQ = 1.6; bodyGainAmt = 0.24;
      trBuf = this.pinkBuf; trHz = 1450; trQ = 1.2; trAtk = 0.001; trDec = 0.012; trGainAmt = 0.22;
    } else if (kit === "808") {
      /* 2026 Billboard Trap 808: 2-stage pitch drop + warm 2nd/3rd harmonic saturation + Mono-Choke */
      startHz = 240 * (1 + 0.06 * v); midHz = 72; midSec = 0.012; endHz = 44; sweepSec = 0.048;
      decaySec = this.section === "chorus" ? 0.440 : 0.390; fundGain = 0.94; subDriveAmt = 1.65; subLpfHz = 380;
      bodyStart = 195; bodyEnd = 88; bodySweep = 0.045; bodyBpHz = 145; bodyBpQ = 1.2; bodyGainAmt = 0.26;
      trBuf = this.whiteBuf; trHz = 3400; trQ = 1.5; trAtk = 0.0006; trDec = 0.008; trGainAmt = 0.24;
    } else if (kit === "cajon") {
      startHz = 128 * (1 + 0.06 * v); endHz = 58; sweepSec = 0.042; decaySec = 0.175; fundGain = 0.90;
      bodyStart = 210; bodyEnd = 108; bodySweep = 0.028; bodyBpHz = 260; bodyBpQ = 1.8; bodyGainAmt = 0.26;
      trBuf = this.pinkBuf; trHz = 520; trQ = 1.1; trAtk = 0.0015; trDec = 0.022; trGainAmt = 0.24;
    } else if (kit === "brush") {
      /* Warmer felt jazz kick with stronger 60-65 Hz presence on phone speakers */
      startHz = 122; endHz = 54; sweepSec = 0.044; decaySec = 0.215; fundGain = 0.80;
      bodyStart = 172; bodyEnd = 90; bodySweep = 0.030; bodyBpHz = 190; bodyBpQ = 1.4; bodyGainAmt = 0.24;
      trBuf = this.pinkBuf; trHz = 460; trQ = 0.95; trAtk = 0.0014; trDec = 0.018; trGainAmt = 0.25;
    } else if (kit === "tape") {
      startHz = 120; endHz = 50; sweepSec = 0.036; decaySec = 0.142; fundGain = 0.92;
      bodyStart = 165; bodyEnd = 88; bodySweep = 0.025; bodyBpHz = 200; bodyBpQ = 1.8; bodyGainAmt = 0.24;
      trBuf = this.pinkBuf; trHz = 780; trQ = 1.0; trAtk = 0.002; trDec = 0.015; trGainAmt = 0.20;
    } else if (kit === "arena") {
      /* Modern Rock / Arena punch kick: chesty 52Hz drop + 3.5kHz beater cut */
      startHz = 185 * (1 + 0.09 * v); endHz = 50; sweepSec = 0.038; decaySec = 0.245; fundGain = 0.96;
      bodyStart = 235; bodyEnd = 106; bodySweep = 0.026; bodyBpHz = 280; bodyBpQ = 1.4; bodyGainAmt = 0.24;
      trBuf = this.whiteBuf; trHz = 3500; trQ = 1.4; trAtk = 0.0008; trDec = 0.012; trGainAmt = 0.32;
    } else if (kit === "zen") {
      /* Tanggu / Taiko cowhide bass drum: elastic 124->60 Hz sweep, soft felt mallet */
      startHz = 124 * (1 + 0.05 * v); endHz = 60; sweepSec = 0.064; decaySec = 0.370; fundGain = 0.88;
      bodyStart = 178; bodyEnd = 110; bodySweep = 0.048; bodyBpHz = 210; bodyBpQ = 1.9; bodyGainAmt = 0.26;
      trBuf = this.pinkBuf; trHz = 280; trQ = 0.85; trAtk = 0.0055; trDec = 0.036; trGainAmt = 0.18;
    } else {
      /* folk (Studio Kit): punchy maple kick aligned with 190Hz HPF acoustic beater transient */
      startHz = 148 * (1 + 0.08 * v); endHz = 48; sweepSec = 0.044; decaySec = 0.225; fundGain = 0.94;
      bodyStart = 190; bodyEnd = 94; bodySweep = 0.028; bodyBpHz = 230; bodyBpQ = 1.5; bodyGainAmt = 0.20;
      trBuf = this.whiteBuf; trHz = 2500; trQ = 1.4; trAtk = 0.001; trDec = 0.011; trGainAmt = 0.21;
    }

    /* Layer 1: Fundamental pitch body (with optional 2-stage sweep + per-voice harmonic saturation) */
    var osc = ctx.createOscillator();
    var g1 = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(startHz * drift, time);
    if (midHz > 0 && midSec > 0 && midSec < sweepSec) {
      osc.frequency.exponentialRampToValueAtTime(midHz * drift, time + midSec);
    }
    osc.frequency.exponentialRampToValueAtTime(endHz * drift, time + sweepSec);
    var atk1 = kit === "zen" ? 0.0065 : (isMonoChoke ? 0.0018 : 0.003);
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(v * fundGain, time + atk1);
    g1.gain.exponentialRampToValueAtTime(0.0008, time + decaySec);
    if (subDriveAmt > 1.0 && this.subDriveCurve) {
      var subDrv = ctx.createGain();
      subDrv.gain.value = subDriveAmt;
      var subClip = ctx.createWaveShaper();
      subClip.curve = this.subDriveCurve;
      subClip.oversample = "none";
      var subLp = ctx.createBiquadFilter();
      subLp.type = "lowpass";
      subLp.frequency.value = subLpfHz;
      subLp.Q.value = 0.7;
      osc.connect(subDrv);
      subDrv.connect(subClip);
      subClip.connect(subLp);
      subLp.connect(g1);
    } else {
      osc.connect(g1);
    }
    g1.connect(out);
    osc.start(time);
    osc.stop(time + decaySec + 0.025);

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
    g2.gain.linearRampToValueAtTime(v * bodyGainAmt, time + 0.0018);
    g2.gain.exponentialRampToValueAtTime(0.0008, time + bodySweep + (kit === "808" ? 0.14 : 0.032));
    body.connect(bodyBp);
    bodyBp.connect(g2);
    g2.connect(out);
    body.start(time);
    body.stop(time + bodySweep + (kit === "808" ? 0.16 : 0.052));

    /* Layer 3: Velocity-mapped beater / palm impact transient */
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
    trSrc.start(time, this.strictGrid ? 0.05 : Math.random() * 0.45, trAtk + trDec + 0.02);
  };

  PocketDrumEngine.prototype.triggerSnare = function (time, vel, isWeakHand) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.08, 1.0);
    var isGhost = v < 0.45;
    var drift = this.strictGrid ? 1.0 : (1 + (Math.random() - 0.5) * 0.016);
    var handDark = isWeakHand ? 0.88 : 1.0;
    var kit = this.kit;

    var voiceOut = ctx.createGain();
    voiceOut.gain.value = 1.0;
    this.connectVoice(voiceOut, "snare", -0.07);
    var hasSnSample = Boolean(this.sampleBank && this.sampleBank.playOverlay(this.ctx, voiceOut, time, kit, "snare", v, { strictGrid: this.strictGrid }));
    var out = ctx.createGain();
    if (hasSnSample) {
      out.gain.value = kit === "brush" ? 0.86 : (kit === "modern-pop" ? 0.62 : (kit === "indie" ? 0.50 : 0.48));
    } else {
      out.gain.value = 1.0;
    }
    out.connect(voiceOut);

    if (kit === "modern-pop") {
      /* Billboard Modern Pop Snare: tight 200Hz body + 3-burst glossy layered clap + silky 8kHz air snap */
      var mp1 = ctx.createOscillator();
      var mpg1 = ctx.createGain();
      mp1.type = "sine";
      mp1.frequency.setValueAtTime(250 * drift, time);
      mp1.frequency.exponentialRampToValueAtTime(196 * drift, time + 0.018);
      mpg1.gain.setValueAtTime(0.0001, time);
      mpg1.gain.linearRampToValueAtTime(v * (isGhost ? 0.20 : 0.40), time + 0.001);
      mpg1.gain.exponentialRampToValueAtTime(0.0008, time + 0.088);
      mp1.connect(mpg1); mpg1.connect(out);
      mp1.start(time); mp1.stop(time + 0.105);

      /* Layered 3-micro-burst Pop Clap on non-ghosts (v >= 0.48) */
      if (v >= 0.48) {
        var popBursts = [0, 0.007, 0.015];
        for (var pbi = 0; pbi < popBursts.length; pbi += 1) {
          var pbt = time + popBursts[pbi];
          var isLastP = pbi === popBursts.length - 1;
          var pSrc = ctx.createBufferSource();
          pSrc.buffer = this.whiteBuf;
          var pHp = ctx.createBiquadFilter();
          pHp.type = "highpass"; pHp.frequency.value = 950;
          var pPk = ctx.createBiquadFilter();
          pPk.type = "peaking"; pPk.frequency.value = 2400 * handDark; pPk.Q.value = 1.1; pPk.gain.value = 4.0;
          var pLp = ctx.createBiquadFilter();
          pLp.type = "lowpass"; pLp.frequency.value = 12500 * handDark;
          var pG = ctx.createGain();
          var pDec = isLastP ? 0.140 : 0.014;
          var pAmp = isLastP ? (v * 0.50) : (v * 0.30);
          pG.gain.setValueAtTime(0.0001, pbt);
          pG.gain.linearRampToValueAtTime(pAmp, pbt + 0.0008);
          pG.gain.exponentialRampToValueAtTime(0.0008, pbt + pDec);
          pSrc.connect(pHp); pHp.connect(pPk); pPk.connect(pLp); pLp.connect(pG); pG.connect(out);
          pSrc.start(pbt, this.strictGrid ? 0.08 * (pbi + 1) : Math.random() * 0.5, pDec + 0.02);
        }
      }

      /* Top Air Snap */
      var mpAir = ctx.createBufferSource();
      mpAir.buffer = this.whiteBuf;
      var mpAirHp = ctx.createBiquadFilter();
      mpAirHp.type = "highpass"; mpAirHp.frequency.value = 4800;
      var mpAirLp = ctx.createBiquadFilter();
      mpAirLp.type = "lowpass"; mpAirLp.frequency.value = 13500 * handDark;
      var mpAirG = ctx.createGain();
      var mpAirDec = isGhost ? 0.055 : 0.095;
      mpAirG.gain.setValueAtTime(0.0001, time);
      mpAirG.gain.linearRampToValueAtTime(v * 0.28, time + 0.0008);
      mpAirG.gain.exponentialRampToValueAtTime(0.0008, time + mpAirDec);
      mpAir.connect(mpAirHp); mpAirHp.connect(mpAirLp); mpAirLp.connect(mpAirG); mpAirG.connect(out);
      mpAir.start(time, this.strictGrid ? 0.12 : Math.random() * 0.5, mpAirDec + 0.02);
      return;
    }

    if (kit === "club") {
      /* High-tuned UKG / Liquid DnB / Jersey Club Rim-Snare + crisp 2-burst snap */
      var cl1 = ctx.createOscillator();
      var clg1 = ctx.createGain();
      cl1.type = "sine";
      cl1.frequency.setValueAtTime(340 * drift, time);
      cl1.frequency.exponentialRampToValueAtTime(238 * drift, time + 0.014);
      clg1.gain.setValueAtTime(0.0001, time);
      clg1.gain.linearRampToValueAtTime(v * (isGhost ? 0.20 : 0.44), time + 0.0008);
      clg1.gain.exponentialRampToValueAtTime(0.0008, time + (isGhost ? 0.044 : 0.068));
      cl1.connect(clg1); clg1.connect(out);
      cl1.start(time); cl1.stop(time + 0.085);

      var cl2 = ctx.createOscillator();
      var clg2 = ctx.createGain();
      cl2.type = "triangle";
      cl2.frequency.setValueAtTime(520 * drift, time);
      cl2.frequency.exponentialRampToValueAtTime(390 * drift, time + 0.010);
      clg2.gain.setValueAtTime(0.0001, time);
      clg2.gain.linearRampToValueAtTime(v * (isGhost ? 0.10 : 0.22), time + 0.0008);
      clg2.gain.exponentialRampToValueAtTime(0.0008, time + 0.038);
      cl2.connect(clg2); clg2.connect(out);
      cl2.start(time); cl2.stop(time + 0.052);

      var clBursts = isGhost ? [0] : [0, 0.008];
      for (var cbi = 0; cbi < clBursts.length; cbi += 1) {
        var cbt = time + clBursts[cbi];
        var isLastC = cbi === clBursts.length - 1;
        var clSrc = ctx.createBufferSource();
        clSrc.buffer = this.whiteBuf;
        var clHp = ctx.createBiquadFilter();
        clHp.type = "highpass"; clHp.frequency.value = 1400;
        var clPk = ctx.createBiquadFilter();
        clPk.type = "peaking"; clPk.frequency.value = 5200 * handDark; clPk.Q.value = 1.1; clPk.gain.value = 4.5;
        var clLp = ctx.createBiquadFilter();
        clLp.type = "lowpass"; clLp.frequency.value = 13500 * handDark;
        var clG = ctx.createGain();
        var clDec = isLastC ? (isGhost ? 0.048 : 0.105) : 0.012;
        var clAmp = isLastC ? (v * (isGhost ? 0.42 : 0.56)) : (v * 0.34);
        clG.gain.setValueAtTime(0.0001, cbt);
        clG.gain.linearRampToValueAtTime(clAmp, cbt + 0.0007);
        clG.gain.exponentialRampToValueAtTime(0.0008, cbt + clDec);
        clSrc.connect(clHp); clHp.connect(clPk); clPk.connect(clLp); clLp.connect(clG); clG.connect(out);
        clSrc.start(cbt, this.strictGrid ? 0.1 * (cbi + 1) : Math.random() * 0.5, clDec + 0.02);
      }
      return;
    }

    if (kit === "indie") {
      /* Dry close-mic Indie Maple Snare: tight mid-low shell + crisp controlled wires */
      var in1 = ctx.createOscillator();
      var in2 = ctx.createOscillator();
      var ing1 = ctx.createGain();
      var ing2 = ctx.createGain();
      in1.type = "sine";
      in2.type = "triangle";
      in1.frequency.setValueAtTime(186 * drift, time);
      in1.frequency.exponentialRampToValueAtTime(158 * drift, time + 0.022);
      in2.frequency.setValueAtTime(302 * drift, time);
      in2.frequency.exponentialRampToValueAtTime(252 * drift, time + 0.020);
      var inScale = isGhost ? 0.55 : 1.0;
      ing1.gain.setValueAtTime(0.0001, time);
      ing1.gain.linearRampToValueAtTime(v * 0.42 * inScale, time + 0.0012);
      ing1.gain.exponentialRampToValueAtTime(0.0008, time + 0.078);
      ing2.gain.setValueAtTime(0.0001, time);
      ing2.gain.linearRampToValueAtTime(v * 0.15 * inScale, time + 0.0012);
      ing2.gain.exponentialRampToValueAtTime(0.0008, time + 0.058);
      in1.connect(ing1); ing1.connect(out);
      in2.connect(ing2); ing2.connect(out);
      in1.start(time); in1.stop(time + 0.095);
      in2.start(time); in2.stop(time + 0.075);

      var inWire = ctx.createBufferSource();
      inWire.buffer = this.whiteBuf;
      var inHp = ctx.createBiquadFilter();
      inHp.type = "highpass"; inHp.frequency.value = 1200;
      var inPk = ctx.createBiquadFilter();
      inPk.type = "peaking"; inPk.frequency.value = 2900 * handDark; inPk.Q.value = 1.1; inPk.gain.value = 3.0;
      var inLp = ctx.createBiquadFilter();
      inLp.type = "lowpass"; inLp.frequency.value = (isGhost ? 5600 : 7600) * handDark;
      var inWg = ctx.createGain();
      var inDec = isGhost ? 0.062 : 0.118;
      inWg.gain.setValueAtTime(0.0001, time);
      inWg.gain.linearRampToValueAtTime(v * 0.44, time + 0.0012);
      inWg.gain.exponentialRampToValueAtTime(0.0008, time + inDec);
      inWire.connect(inHp); inHp.connect(inPk); inPk.connect(inLp); inLp.connect(inWg); inWg.connect(out);
      inWire.start(time, this.strictGrid ? 0.15 : Math.random() * 0.5, inDec + 0.02);

      if (!isGhost) {
        var inCk = ctx.createBufferSource();
        inCk.buffer = this.pinkBuf;
        var inBp = ctx.createBiquadFilter();
        inBp.type = "bandpass"; inBp.frequency.value = 2200 * handDark; inBp.Q.value = 1.3;
        var inCg = ctx.createGain();
        inCg.gain.setValueAtTime(0.0001, time);
        inCg.gain.linearRampToValueAtTime(Math.pow(v, 1.5) * 0.28, time + 0.001);
        inCg.gain.exponentialRampToValueAtTime(0.0008, time + 0.012);
        inCk.connect(inBp); inBp.connect(inCg); inCg.connect(out);
        inCk.start(time, this.strictGrid ? 0.18 : Math.random() * 0.45, 0.022);
      }
      return;
    }

    if (kit === "808") {
      /* 2026 Billboard Trap 808 Snare: 245->178Hz body + brighter 3-burst clap + crisp 4.2-7.5kHz Trap Snap */
      var e1 = ctx.createOscillator();
      var eg1 = ctx.createGain();
      e1.type = "sine";
      e1.frequency.setValueAtTime(245 * drift, time);
      e1.frequency.exponentialRampToValueAtTime(178 * drift, time + 0.020);
      eg1.gain.setValueAtTime(0.0001, time);
      eg1.gain.linearRampToValueAtTime(v * (isGhost ? 0.18 : 0.36), time + 0.001);
      eg1.gain.exponentialRampToValueAtTime(0.0008, time + 0.078);
      e1.connect(eg1); eg1.connect(out);
      e1.start(time); e1.stop(time + 0.095);

      /* 3-micro-burst clap shifted up to 1650/2150 Hz (eliminates boxy 1320 Hz honk) */
      var bursts = isGhost ? [0] : [0, 0.008, 0.017];
      for (var bi = 0; bi < bursts.length; bi += 1) {
        var bt = time + bursts[bi];
        var isLastB = bi === bursts.length - 1;
        var cSrc = ctx.createBufferSource();
        cSrc.buffer = this.whiteBuf;
        var cHp = ctx.createBiquadFilter();
        cHp.type = "highpass";
        cHp.frequency.value = 900;
        var cBp = ctx.createBiquadFilter();
        cBp.type = "bandpass";
        cBp.frequency.value = (isLastB ? 2150 : 1650) * handDark;
        cBp.Q.value = isLastB ? 0.95 : 1.5;
        var cG = ctx.createGain();
        var cDec = isLastB ? (isGhost ? 0.068 : 0.145) : 0.015;
        var cAmp = isLastB ? (v * 0.50) : (v * 0.34);
        cG.gain.setValueAtTime(0.0001, bt);
        cG.gain.linearRampToValueAtTime(cAmp, bt + 0.0008);
        cG.gain.exponentialRampToValueAtTime(0.0008, bt + cDec);
        cSrc.connect(cHp); cHp.connect(cBp); cBp.connect(cG); cG.connect(out);
        cSrc.start(bt, this.strictGrid ? 0.07 * (bi + 1) : Math.random() * 0.5, cDec + 0.02);
      }

      /* High-frequency Trap Snap layer (3.8-13.5 kHz, peaking +4 dB @ 6.4 kHz) */
      var trSn = ctx.createBufferSource();
      trSn.buffer = this.whiteBuf;
      var trHp = ctx.createBiquadFilter();
      trHp.type = "highpass"; trHp.frequency.value = 3800;
      var trPk = ctx.createBiquadFilter();
      trPk.type = "peaking"; trPk.frequency.value = 6400 * handDark; trPk.Q.value = 1.1; trPk.gain.value = 4.0;
      var trLp = ctx.createBiquadFilter();
      trLp.type = "lowpass"; trLp.frequency.value = 13500 * handDark;
      var trG = ctx.createGain();
      var trDec = isGhost ? 0.055 : 0.115;
      trG.gain.setValueAtTime(0.0001, time);
      trG.gain.linearRampToValueAtTime(v * 0.46, time + 0.0008);
      trG.gain.exponentialRampToValueAtTime(0.0008, time + trDec);
      trSn.connect(trHp); trHp.connect(trPk); trPk.connect(trLp); trLp.connect(trG); trG.connect(out);
      trSn.start(time, this.strictGrid ? 0.22 : Math.random() * 0.5, trDec + 0.02);
      return;
    }

    if (kit === "zen") {
      /* Hollow Woodblock / Muyu + Warm Wooden Frame Tap (3rd harmonic trimmed -2 dB for warmth) */
      var zModes = [
        { hz: 540 * drift, g: 0.38, dec: 0.072 },
        { hz: 925 * drift, g: 0.24, dec: 0.052 },
        { hz: 1490 * drift, g: 0.095, dec: 0.030 }
      ];
      for (var zi = 0; zi < zModes.length; zi += 1) {
        var zo = ctx.createOscillator();
        var zg = ctx.createGain();
        zo.type = "sine";
        zo.frequency.setValueAtTime(zModes[zi].hz * 1.03, time);
        zo.frequency.exponentialRampToValueAtTime(zModes[zi].hz, time + 0.012);
        zg.gain.setValueAtTime(0.0001, time);
        zg.gain.linearRampToValueAtTime(v * zModes[zi].g * (isGhost ? 0.65 : 1.0), time + 0.0018);
        zg.gain.exponentialRampToValueAtTime(0.0008, time + zModes[zi].dec);
        zo.connect(zg); zg.connect(out);
        zo.start(time); zo.stop(time + zModes[zi].dec + 0.015);
      }
      var zmSrc = ctx.createBufferSource();
      zmSrc.buffer = this.pinkBuf;
      var zmBp = ctx.createBiquadFilter();
      zmBp.type = "bandpass"; zmBp.frequency.value = 1150 * handDark; zmBp.Q.value = 2.6;
      var zmG = ctx.createGain();
      zmG.gain.setValueAtTime(0.0001, time);
      zmG.gain.linearRampToValueAtTime(v * 0.26, time + 0.0015);
      zmG.gain.exponentialRampToValueAtTime(0.0008, time + 0.024);
      zmSrc.connect(zmBp); zmBp.connect(zmG); zmG.connect(out);
      zmSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.4, 0.035);
      return;
    }

    if (kit === "brush") {
      /* Velvety coated-head warmth + dual-bandpass silky wire-bristle sweep */
      var hum = ctx.createOscillator();
      var hGain = ctx.createGain();
      hum.type = "sine";
      hum.frequency.setValueAtTime(195 * drift, time);
      hum.frequency.exponentialRampToValueAtTime(168 * drift, time + 0.035);
      hGain.gain.setValueAtTime(0.0001, time);
      hGain.gain.linearRampToValueAtTime(v * (isGhost ? 0.08 : 0.16), time + 0.006);
      hGain.gain.exponentialRampToValueAtTime(0.0008, time + 0.095);
      hum.connect(hGain);
      hGain.connect(out);
      hum.start(time);
      hum.stop(time + 0.115);

      /* Primary coated-head brush body sweep */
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
      brGain.gain.linearRampToValueAtTime(v * 0.50, time + brAtk);
      brGain.gain.exponentialRampToValueAtTime(0.0008, time + brDec);
      brSrc.connect(brBp);
      brBp.connect(brGain);
      brGain.connect(out);
      brSrc.start(time, this.strictGrid ? 0.12 : Math.random() * 0.5, brDec + 0.03);

      /* Secondary high-silk wire bristle air sweep */
      var brSilk = ctx.createBufferSource();
      brSilk.buffer = this.whiteBuf;
      var brSHp = ctx.createBiquadFilter();
      brSHp.type = "bandpass"; brSHp.frequency.value = 5400 * handDark; brSHp.Q.value = 0.85;
      var brSG = ctx.createGain();
      brSG.gain.setValueAtTime(0.0001, time);
      brSG.gain.linearRampToValueAtTime(v * 0.16, time + brAtk * 1.15);
      brSG.gain.exponentialRampToValueAtTime(0.0008, time + brDec * 0.88);
      brSilk.connect(brSHp); brSHp.connect(brSG); brSG.connect(out);
      brSilk.start(time, this.strictGrid ? 0.28 : Math.random() * 0.5, brDec + 0.02);

      if (v >= 0.55) {
        var tapSrc = ctx.createBufferSource();
        tapSrc.buffer = this.whiteBuf;
        var tapBp = ctx.createBiquadFilter();
        tapBp.type = "bandpass";
        tapBp.frequency.value = 3200 * handDark;
        tapBp.Q.value = 1.2;
        var tapG = ctx.createGain();
        tapG.gain.setValueAtTime(0.0001, time);
        tapG.gain.linearRampToValueAtTime(v * v * 0.11, time + 0.002);
        tapG.gain.exponentialRampToValueAtTime(0.0008, time + 0.020);
        tapSrc.connect(tapBp);
        tapBp.connect(tapG);
        tapG.connect(out);
        tapSrc.start(time, this.strictGrid ? 0.05 : Math.random() * 0.45, 0.03);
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
      wSrc.start(wTime, this.strictGrid ? 0.15 : Math.random() * 0.5, wDec + 0.025);

      if (!isGhost) {
        var cSrc2 = ctx.createBufferSource();
        cSrc2.buffer = this.whiteBuf;
        var cBp2 = ctx.createBiquadFilter();
        cBp2.type = "bandpass";
        cBp2.frequency.value = 1350 * handDark;
        cBp2.Q.value = 1.5;
        var cG2 = ctx.createGain();
        cG2.gain.setValueAtTime(0.0001, time);
        cG2.gain.linearRampToValueAtTime(Math.pow(v, 1.6) * 0.34, time + 0.001);
        cG2.gain.exponentialRampToValueAtTime(0.0008, time + 0.015);
        cSrc2.connect(cBp2);
        cBp2.connect(cG2);
        cG2.connect(out);
        cSrc2.start(time, this.strictGrid ? 0.2 : Math.random() * 0.45, 0.025);
      }
      return;
    }

    if (kit === "tape") {
      /* 70s towel-damped vintage snare: tight low-tuned shell + dry crisp wires */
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
      var twDec = isGhost ? 0.055 : 0.092;
      twG.gain.setValueAtTime(0.0001, time);
      twG.gain.linearRampToValueAtTime(v * 0.44, time + 0.002);
      twG.gain.exponentialRampToValueAtTime(0.0008, time + twDec);
      twSrc.connect(twBp); twBp.connect(twLp); twLp.connect(twG); twG.connect(out);
      twSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.5, twDec + 0.02);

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
        tcSrc.start(time, this.strictGrid ? 0.2 : Math.random() * 0.45, 0.025);
      }
      return;
    }

    /* Folk (Studio Kit) & Arena Rock: 14" maple/brass studio snare */
    var isArena = kit === "arena";
    var f1 = ctx.createOscillator();
    var f2 = ctx.createOscillator();
    var fg1 = ctx.createGain();
    var fg2 = ctx.createGain();
    f1.type = "sine";
    f2.type = "triangle";
    f1.frequency.setValueAtTime((isArena ? 232 : 208) * drift, time);
    f1.frequency.exponentialRampToValueAtTime((isArena ? 182 : 172) * drift, time + 0.028);
    f2.frequency.setValueAtTime((isArena ? 368 : 330) * drift, time);
    f2.frequency.exponentialRampToValueAtTime((isArena ? 296 : 276) * drift, time + 0.025);
    var fScale = isGhost ? 0.55 : 1.0;
    fg1.gain.setValueAtTime(0.0001, time);
    fg1.gain.linearRampToValueAtTime(v * (isArena ? 0.44 : 0.38) * fScale, time + 0.0012);
    fg1.gain.exponentialRampToValueAtTime(0.0008, time + (isArena ? 0.115 : 0.092));
    fg2.gain.setValueAtTime(0.0001, time);
    fg2.gain.linearRampToValueAtTime(v * (isArena ? 0.20 : 0.16) * fScale, time + 0.0012);
    fg2.gain.exponentialRampToValueAtTime(0.0008, time + (isArena ? 0.082 : 0.068));
    f1.connect(fg1); fg1.connect(out);
    f2.connect(fg2); fg2.connect(out);
    f1.start(time); f1.stop(time + 0.13);
    f2.start(time); f2.stop(time + 0.10);

    var fwSrc = ctx.createBufferSource();
    fwSrc.buffer = this.whiteBuf;
    var fwHp = ctx.createBiquadFilter();
    fwHp.type = "highpass";
    fwHp.frequency.value = isArena ? 1550 : 1350;
    var fwPk = ctx.createBiquadFilter();
    fwPk.type = "peaking";
    fwPk.frequency.value = (isArena ? 4200 : 3600) * handDark;
    fwPk.Q.value = 1.0;
    fwPk.gain.value = isArena ? 5.5 : 4.0;
    var fwLp = ctx.createBiquadFilter();
    fwLp.type = "lowpass";
    fwLp.frequency.value = (isGhost ? 7000 : (isArena ? 11500 : 9200)) * handDark;
    var fwG = ctx.createGain();
    var fwDec = isGhost ? 0.090 : (isArena ? 0.205 : 0.155);
    fwG.gain.setValueAtTime(0.0001, time);
    fwG.gain.linearRampToValueAtTime(v * (isArena ? 0.56 : 0.46), time + 0.0012);
    fwG.gain.exponentialRampToValueAtTime(0.0008, time + fwDec);
    fwSrc.connect(fwHp); fwHp.connect(fwPk); fwPk.connect(fwLp); fwLp.connect(fwG); fwG.connect(out);
    fwSrc.start(time, this.strictGrid ? 0.15 : Math.random() * 0.5, fwDec + 0.025);

    if (!isGhost) {
      var fcSrc = ctx.createBufferSource();
      fcSrc.buffer = this.whiteBuf;
      var fcBp = ctx.createBiquadFilter();
      fcBp.type = "bandpass";
      fcBp.frequency.value = (isArena ? 3400 : 2900) * handDark;
      fcBp.Q.value = 1.3;
      var fcG = ctx.createGain();
      fcG.gain.setValueAtTime(0.0001, time);
      fcG.gain.linearRampToValueAtTime(Math.pow(v, 1.7) * (isArena ? 0.42 : 0.32), time + 0.0008);
      fcG.gain.exponentialRampToValueAtTime(0.0008, time + 0.013);
      fcSrc.connect(fcBp); fcBp.connect(fcG); fcG.connect(out);
      fcSrc.start(time, this.strictGrid ? 0.2 : Math.random() * 0.45, 0.022);
    }
  };

  PocketDrumEngine.prototype.triggerHat = function (time, vel, stepIndex, totalSteps, openOverride, pitchMult) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.06, 1.0);
    var isChorus = this.section === "chorus";
    var isOddSub = (stepIndex % 2) === 1;
    var isQuarter = (stepIndex % 4) === 0;
    var isOpen = (typeof openOverride === "boolean")
      ? openOverride
      : (isChorus && totalSteps >= 12 && stepIndex === totalSteps - 2);
    var pm = (typeof pitchMult === "number" && isFinite(pitchMult) && pitchMult > 0.25) ? pitchMult : 1.0;
    var kit = this.kit;

    var voiceOut = ctx.createGain();
    voiceOut.gain.value = 1.0;
    this.connectVoice(voiceOut, "hat", kit === "brush" || kit === "zen" ? 0.28 : 0.22);
    var hasHatSample = Boolean(this.sampleBank && this.sampleBank.playOverlay(
      this.ctx, voiceOut, time, kit, "hat", v, { open: isOpen, pitchMult: pm, strictGrid: this.strictGrid }
    ));
    var out = ctx.createGain();
    out.gain.value = hasHatSample ? (kit === "modern-pop" ? 0.62 : 0.40) : 1.0;
    out.connect(voiceOut);

    var chokeSynthOpen = function (self, t) {
      if (self.activeOpenHatGain) {
        try {
          self.activeOpenHatGain.gain.cancelScheduledValues(t);
          self.activeOpenHatGain.gain.setTargetAtTime(0.0005, t, 0.006);
        } catch (_) {}
        self.activeOpenHatGain = null;
      }
    };

    if (kit === "modern-pop") {
      /* Silky modern pop hi-hat: band-limited electronic air layer blended over gated VCSL acoustic hat */
      var mpSrc = ctx.createBufferSource();
      mpSrc.buffer = this.electronicHatBuf || this.bronzeHatBuf;
      mpSrc.playbackRate.value = pm;
      var mpHp = ctx.createBiquadFilter();
      mpHp.type = "highpass";
      mpHp.frequency.value = isOpen ? 4600 : 6200;
      var mpPk = ctx.createBiquadFilter();
      mpPk.type = "peaking"; mpPk.frequency.value = 10800; mpPk.Q.value = 1.1; mpPk.gain.value = 3.0;
      var mpLp = ctx.createBiquadFilter();
      mpLp.type = "lowpass"; mpLp.frequency.value = 14500;
      var mpG = ctx.createGain();
      var mpDec = isOpen ? 0.210 : (isOddSub ? 0.028 : 0.036);
      if (!isOpen) chokeSynthOpen(this, time);
      else this.activeOpenHatGain = mpG;
      mpG.gain.setValueAtTime(0.0001, time);
      mpG.gain.linearRampToValueAtTime(v * (hasHatSample ? 0.24 : 0.30) * (isOddSub ? 0.84 : 1.0), time + 0.0008);
      mpG.gain.exponentialRampToValueAtTime(0.0008, time + mpDec);
      mpSrc.connect(mpHp); mpHp.connect(mpPk); mpPk.connect(mpLp); mpLp.connect(mpG); mpG.connect(out);
      mpSrc.start(time, this.strictGrid ? 0.05 : Math.random() * 0.28, mpDec + 0.025);
      return;
    }

    if (kit === "club") {
      /* Razor-tight 100% electronic UKG / Jersey Club / Liquid DnB hi-hat with instant choke */
      var clSrc = ctx.createBufferSource();
      clSrc.buffer = this.electronicHatBuf || this.bronzeHatBuf;
      clSrc.playbackRate.value = pm;
      var clHp = ctx.createBiquadFilter();
      clHp.type = "highpass";
      clHp.frequency.value = isOpen ? 5200 : 6800;
      var clPk = ctx.createBiquadFilter();
      clPk.type = "peaking"; clPk.frequency.value = 10400; clPk.Q.value = 1.2; clPk.gain.value = isOpen ? 3.2 : 2.6;
      var clG = ctx.createGain();
      var clDec = isOpen ? 0.190 : (isOddSub ? 0.022 : 0.028);
      if (!isOpen) chokeSynthOpen(this, time);
      else this.activeOpenHatGain = clG;
      clG.gain.setValueAtTime(0.0001, time);
      clG.gain.linearRampToValueAtTime(v * 0.28 * (isOddSub ? 0.82 : 1.0), time + 0.0006);
      clG.gain.exponentialRampToValueAtTime(0.0008, time + clDec);
      clSrc.connect(clHp); clHp.connect(clPk); clPk.connect(clG); clG.connect(out);
      clSrc.start(time, this.strictGrid ? 0.04 : Math.random() * 0.28, clDec + 0.02);
      return;
    }

    if (kit === "indie") {
      /* Dry close-mic 14" thin bronze hi-hat: super articulate 16th pocket */
      var inSrc = ctx.createBufferSource();
      inSrc.buffer = this.bronzeHatBuf;
      inSrc.playbackRate.value = pm;
      var inHp = ctx.createBiquadFilter();
      inHp.type = "highpass";
      inHp.frequency.value = isOpen ? 3600 : 4800;
      var inLp = ctx.createBiquadFilter();
      inLp.type = "lowpass";
      inLp.frequency.value = isOddSub ? 9800 : 10800;
      var inG = ctx.createGain();
      var inDec = isOpen ? 0.175 : (isOddSub ? 0.030 : 0.038);
      if (!isOpen) chokeSynthOpen(this, time);
      else this.activeOpenHatGain = inG;
      inG.gain.setValueAtTime(0.0001, time);
      inG.gain.linearRampToValueAtTime(v * 0.25 * (isOddSub ? 0.85 : 1.0), time + 0.0012);
      inG.gain.exponentialRampToValueAtTime(0.0008, time + inDec);
      inSrc.connect(inHp); inHp.connect(inLp); inLp.connect(inG); inG.connect(out);
      inSrc.start(time, this.strictGrid ? 0.05 : Math.random() * 0.35, inDec + 0.02);
      return;
    }

    if (kit === "808") {
      /* Upgraded TR-808 / Trap metallic hi-hat: dedicated electronicHatBuf + pitch-drop roll support */
      var eSrc = ctx.createBufferSource();
      eSrc.buffer = this.electronicHatBuf || this.bronzeHatBuf;
      eSrc.playbackRate.value = pm;
      var eHp = ctx.createBiquadFilter();
      eHp.type = "highpass";
      eHp.frequency.value = isOpen ? 5000 : 6600;
      var ePk = ctx.createBiquadFilter();
      ePk.type = "peaking"; ePk.frequency.value = 10200; ePk.Q.value = 1.3; ePk.gain.value = 3.6;
      var eG = ctx.createGain();
      var eDec = isOpen ? 0.220 : (isOddSub ? 0.026 : 0.036);
      if (!isOpen) chokeSynthOpen(this, time);
      else this.activeOpenHatGain = eG;
      eG.gain.setValueAtTime(0.0001, time);
      eG.gain.linearRampToValueAtTime(v * 0.27 * (isOddSub ? 0.80 : 1.0), time + 0.0007);
      eG.gain.exponentialRampToValueAtTime(0.0008, time + eDec);
      eSrc.connect(eHp); eHp.connect(ePk); ePk.connect(eG); eG.connect(out);
      eSrc.start(time, this.strictGrid ? 0.05 : Math.random() * 0.28, eDec + 0.02);
      return;
    }

    if (kit === "zen") {
      /* Silky fine Eastern shaker + soft pentatonic wind-bell shimmer on Beat 1 / Beat 3 */
      var zSrc = ctx.createBufferSource();
      zSrc.buffer = this.whiteBuf;
      var zBp = ctx.createBiquadFilter();
      zBp.type = "bandpass";
      zBp.frequency.value = (isOddSub ? 4600 : 5400) * pm;
      zBp.Q.value = 2.0;
      var zG = ctx.createGain();
      zG.gain.setValueAtTime(0.0001, time);
      zG.gain.linearRampToValueAtTime(v * 0.16 * (isOddSub ? 0.78 : 1.0), time + 0.014);
      zG.gain.exponentialRampToValueAtTime(0.0008, time + 0.072);
      zSrc.connect(zBp); zBp.connect(zG); zG.connect(out);
      zSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.45, 0.09);

      if (stepIndex === 0 || (isChorus && stepIndex === Math.floor(totalSteps / 2))) {
        var b1 = ctx.createOscillator();
        var b2 = ctx.createOscillator();
        var bG = ctx.createGain();
        b1.type = "sine"; b2.type = "sine";
        var bellHz = stepIndex === 0 ? 2637 : 3136; /* E7 / G7 pentatonic shimmer */
        b1.frequency.value = bellHz;
        b2.frequency.value = bellHz * 2.01;
        bG.gain.setValueAtTime(0.0001, time);
        bG.gain.linearRampToValueAtTime(v * 0.045, time + 0.004);
        bG.gain.exponentialRampToValueAtTime(0.0006, time + 0.34);
        b1.connect(bG); b2.connect(bG); bG.connect(out);
        b1.start(time); b1.stop(time + 0.36);
        b2.start(time); b2.stop(time + 0.36);
      }
      return;
    }

    if (kit === "cajon") {
      /* Physical egg-shaker: alternating forward/back stroke + crisp bead acceleration envelope */
      var shSrc = ctx.createBufferSource();
      shSrc.buffer = this.whiteBuf;
      var shHp = ctx.createBiquadFilter();
      shHp.type = "highpass";
      shHp.frequency.value = 3400;
      var shBp = ctx.createBiquadFilter();
      shBp.type = "bandpass";
      shBp.frequency.value = (isOddSub ? 5200 : 6000) * pm;
      shBp.Q.value = isOddSub ? 1.5 : 1.8;
      var shG = ctx.createGain();
      var peak = v * 0.27 * (isOddSub ? 0.82 : 1.0) * (isChorus ? 1.15 : 1.0);
      var shDec = isChorus ? 0.076 : 0.066;
      shG.gain.setValueAtTime(0.0001, time);
      shG.gain.linearRampToValueAtTime(peak * 0.45, time + 0.007);
      shG.gain.linearRampToValueAtTime(peak, time + 0.017);
      shG.gain.exponentialRampToValueAtTime(0.0008, time + shDec);
      shSrc.connect(shHp); shHp.connect(shBp); shBp.connect(shG); shG.connect(out);
      shSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.5, shDec + 0.02);
      return;
    }

    if (kit === "brush") {
      /* Warm dark B20 jazz ride wash (soft pink silk + clear jazz ride definition) */
      var rSrc = ctx.createBufferSource();
      rSrc.buffer = this.pinkBuf;
      var rHp = ctx.createBiquadFilter();
      rHp.type = "highpass";
      rHp.frequency.value = 2400;
      var rLp = ctx.createBiquadFilter();
      rLp.type = "lowpass";
      rLp.frequency.value = isOddSub ? 7000 : 8400;
      var rG = ctx.createGain();
      var rDec = isChorus ? 0.28 : (isOddSub ? 0.22 : 0.19);
      rG.gain.setValueAtTime(0.0001, time);
      rG.gain.linearRampToValueAtTime(v * 0.24, time + 0.008);
      rG.gain.exponentialRampToValueAtTime(0.0008, time + rDec);
      rSrc.connect(rHp); rHp.connect(rLp); rLp.connect(rG); rG.connect(out);
      rSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.45, rDec + 0.025);

      var rbSrc = ctx.createBufferSource();
      rbSrc.buffer = this.bronzeHatBuf;
      rbSrc.playbackRate.value = pm;
      var rbBp = ctx.createBiquadFilter();
      rbBp.type = "bandpass";
      rbBp.frequency.value = 4100 * (isOddSub ? 0.92 : 1.0);
      rbBp.Q.value = 0.65;
      var rbG = ctx.createGain();
      rbG.gain.setValueAtTime(0.0001, time);
      rbG.gain.linearRampToValueAtTime(v * 0.11, time + 0.004);
      rbG.gain.exponentialRampToValueAtTime(0.0008, time + rDec * 0.85);
      rbSrc.connect(rbBp); rbBp.connect(rbG); rbG.connect(out);
      rbSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.32, rDec);

      if (isQuarter) {
        var p1 = ctx.createOscillator();
        var pG = ctx.createGain();
        p1.type = "sine";
        p1.frequency.value = 1420;
        pG.gain.setValueAtTime(0.0001, time);
        pG.gain.linearRampToValueAtTime(v * 0.026, time + 0.0018);
        pG.gain.exponentialRampToValueAtTime(0.0008, time + 0.018);
        p1.connect(pG); pG.connect(out);
        p1.start(time); p1.stop(time + 0.025);
      }
      return;
    }

    if (kit === "tape") {
      /* Dark tight vintage hat (zero shrill >7kHz fizz) */
      var thSrc = ctx.createBufferSource();
      thSrc.buffer = this.bronzeHatBuf;
      thSrc.playbackRate.value = pm;
      var thBp = ctx.createBiquadFilter();
      thBp.type = "bandpass";
      thBp.frequency.value = (isChorus ? 3800 : 4400) * (isOddSub ? 0.88 : 1.0);
      thBp.Q.value = 0.9;
      var thLp = ctx.createBiquadFilter();
      thLp.type = "lowpass";
      thLp.frequency.value = isOddSub ? 6000 : 7200;
      var thG = ctx.createGain();
      var thDec = isOpen ? 0.145 : ((0.036 + 0.022 * v) * (isChorus ? 1.25 : 1.0));
      if (!isOpen) chokeSynthOpen(this, time);
      else this.activeOpenHatGain = thG;
      thG.gain.setValueAtTime(0.0001, time);
      thG.gain.linearRampToValueAtTime(v * 0.24 * (isOddSub ? 0.85 : 1.0), time + 0.002);
      thG.gain.exponentialRampToValueAtTime(0.0008, time + thDec);
      thSrc.connect(thBp); thBp.connect(thLp); thLp.connect(thG); thG.connect(out);
      thSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.35, thDec + 0.02);
      return;
    }

    /* Folk (Studio Kit) & Arena Rock: 14" B20 bronze hi-hat with dynamic open-hat choke */
    var isArenaH = kit === "arena";
    var fhSrc = ctx.createBufferSource();
    fhSrc.buffer = this.bronzeHatBuf;
    fhSrc.playbackRate.value = pm;
    var fhHp = ctx.createBiquadFilter();
    fhHp.type = "highpass";
    fhHp.frequency.value = isOpen ? 3200 : (isChorus ? (isArenaH ? 3600 : 4200) : 4900);
    fhHp.Q.value = 0.7;
    var fhPk = ctx.createBiquadFilter();
    fhPk.type = "peaking";
    fhPk.frequency.value = isArenaH ? 8600 : 8000;
    fhPk.Q.value = 1.4;
    fhPk.gain.value = isArenaH ? 4.8 : 3.6;
    var fhLp = ctx.createBiquadFilter();
    fhLp.type = "lowpass";
    fhLp.frequency.value = isOddSub ? (isArenaH ? 12400 : 11500) : (isArenaH ? 13800 : 12800);
    var fhG = ctx.createGain();
    var fhDec = isOpen ? (isArenaH ? 0.23 : 0.195) : ((0.044 + 0.028 * v) * (isChorus ? (isArenaH ? 1.50 : 1.35) : 1.0));
    if (!isOpen) chokeSynthOpen(this, time);
    else this.activeOpenHatGain = fhG;
    fhG.gain.setValueAtTime(0.0001, time);
    fhG.gain.linearRampToValueAtTime(v * (isArenaH ? 0.29 : 0.25) * (isOddSub ? 0.84 : 1.0), time + 0.0015);
    fhG.gain.exponentialRampToValueAtTime(0.0008, time + fhDec);
    fhSrc.connect(fhHp); fhHp.connect(fhPk); fhPk.connect(fhLp); fhLp.connect(fhG); fhG.connect(out);
    fhSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.35, fhDec + 0.025);
  };

  /* Fixed-pitch multi-modal woody cross-stick / pop rim / Amapiano log-perc / bamboo clack / 808 rimshot */
  PocketDrumEngine.prototype.triggerRim = function (time, vel, pitchMult) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.08, 1.0);
    var pm = (pitchMult || 1.0) * (this.strictGrid ? 1.0 : (1 + (Math.random() - 0.5) * 0.016));
    var kit = this.kit;

    var voiceOut = ctx.createGain();
    voiceOut.gain.value = 1.0;
    this.connectVoice(voiceOut, "rim", -0.12);
    var hasRimSample = Boolean(this.sampleBank && this.sampleBank.playOverlay(this.ctx, voiceOut, time, kit, "rim", v, { strictGrid: this.strictGrid }));
    var out = ctx.createGain();
    out.gain.value = hasRimSample ? (kit === "club" ? 0.72 : 0.44) : 1.0;
    out.connect(voiceOut);

    var f1 = 920, q1 = 11, g1a = 0.38, f2 = 2180, q2 = 8, g2a = 0.28, sinHz = 440, sinDec = 0.026, sinG = 0.15;
    if (kit === "modern-pop") {
      f1 = 1280; q1 = 12; g1a = 0.42; f2 = 2950; q2 = 9; g2a = 0.30; sinHz = 540; sinDec = 0.022; sinG = 0.18;
    } else if (kit === "club") {
      f1 = 880; q1 = 14; g1a = 0.44; f2 = 2150; q2 = 10; g2a = 0.28; sinHz = 310; sinDec = 0.062; sinG = 0.28;
    } else if (kit === "indie") {
      f1 = 860; q1 = 11; g1a = 0.40; f2 = 2020; q2 = 8; g2a = 0.26; sinHz = 420; sinDec = 0.024; sinG = 0.16;
    } else if (kit === "cajon") {
      f1 = 760; q1 = 10; g1a = 0.42; f2 = 1760; q2 = 8; g2a = 0.26; sinHz = 470; sinDec = 0.022; sinG = 0.17;
    } else if (kit === "tape") {
      f1 = 760; q1 = 9; g1a = 0.40; f2 = 1720; q2 = 6; g2a = 0.22; sinHz = 410; sinDec = 0.020; sinG = 0.14;
    } else if (kit === "808") {
      f1 = 1820; q1 = 14; g1a = 0.44; f2 = 3400; q2 = 9; g2a = 0.26; sinHz = 510; sinDec = 0.018; sinG = 0.22;
    } else if (kit === "zen") {
      /* Hollow bamboo clack (竹板清敲) */
      f1 = 1180; q1 = 16; g1a = 0.44; f2 = 2480; q2 = 12; g2a = 0.22; sinHz = 680; sinDec = 0.032; sinG = 0.20;
    } else if (kit === "arena") {
      f1 = 1040; q1 = 10; g1a = 0.44; f2 = 2620; q2 = 8; g2a = 0.32; sinHz = 470; sinDec = 0.024; sinG = 0.16;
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

    src.start(time, this.strictGrid ? 0.08 : Math.random() * 0.45, 0.03);

    var wood = ctx.createOscillator();
    var wg = ctx.createGain();
    wood.type = "sine";
    if (kit === "club") {
      /* Signature UKG / Amapiano Log-Drum pitch-drop core (310 -> 192 Hz in 24ms) */
      wood.frequency.setValueAtTime(310 * pm, time);
      wood.frequency.exponentialRampToValueAtTime(192 * pm, time + 0.024);
    } else {
      wood.frequency.setValueAtTime(sinHz * pm, time);
    }
    wg.gain.setValueAtTime(0.0001, time);
    wg.gain.linearRampToValueAtTime(v * sinG, time + 0.0012);
    wg.gain.exponentialRampToValueAtTime(0.0008, time + sinDec);
    wood.connect(wg); wg.connect(out);
    wood.start(time); wood.stop(time + sinDec + 0.015);

    if (kit === "modern-pop") {
      /* Subtle crisp pop clap-tick layer on modern-pop rim */
      var prSrc = ctx.createBufferSource();
      prSrc.buffer = this.whiteBuf;
      var prBp = ctx.createBiquadFilter();
      prBp.type = "bandpass"; prBp.frequency.value = 2600 * pm; prBp.Q.value = 1.4;
      var prG = ctx.createGain();
      prG.gain.setValueAtTime(0.0001, time);
      prG.gain.linearRampToValueAtTime(v * 0.16, time + 0.0008);
      prG.gain.exponentialRampToValueAtTime(0.0008, time + 0.018);
      prSrc.connect(prBp); prBp.connect(prG); prG.connect(out);
      prSrc.start(time, this.strictGrid ? 0.12 : Math.random() * 0.45, 0.028);
    }
  };

  /* Auto-descending 3-tom cascade (High Rack -> Mid -> Floor / Paigu) with skin slap + membrane overtone */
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
    var drift = this.strictGrid ? 1.0 : (1 + (Math.random() - 0.5) * 0.014);

    var kit = this.kit;
    var baseHz = kit === "modern-pop" ? 148
      : (kit === "club" ? 136
      : (kit === "indie" ? 128
      : (kit === "cajon" ? 145
      : (kit === "brush" ? 132
      : (kit === "tape" ? 118
      : (kit === "808" ? 128
      : (kit === "arena" ? 142
      : (kit === "zen" ? 162 : 138))))))));
    var decSec = kit === "modern-pop" ? 0.21
      : (kit === "club" ? 0.16
      : (kit === "indie" ? 0.18
      : (kit === "cajon" ? 0.15
      : (kit === "tape" ? 0.165
      : (kit === "arena" ? 0.30
      : (kit === "zen" ? 0.28 : 0.24))))));
    var fund = baseHz * mult * drift;

    var voiceOut = ctx.createGain();
    voiceOut.gain.value = 1.0;
    this.connectVoice(voiceOut, "tom", pans[idx], time);
    var hasTomSample = Boolean(this.sampleBank && this.sampleBank.playOverlay(
      this.ctx, voiceOut, time, kit, "tom", v, { tomIdx: idx, strictGrid: this.strictGrid }
    ));
    var out = ctx.createGain();
    out.gain.value = hasTomSample ? 0.46 : 1.0;
    out.connect(voiceOut);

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
    slBp.type = "bandpass"; slBp.frequency.value = kit === "zen" ? 640 : 950; slBp.Q.value = 1.3;
    var slG = ctx.createGain();
    slG.gain.setValueAtTime(0.0001, time);
    slG.gain.linearRampToValueAtTime(Math.pow(v, 1.4) * (kit === "zen" ? 0.16 : 0.22), time + 0.0015);
    slG.gain.exponentialRampToValueAtTime(0.0008, time + 0.016);
    slSrc.connect(slBp); slBp.connect(slG); slG.connect(out);
    slSrc.start(time, this.strictGrid ? 0.1 : Math.random() * 0.45, 0.028);
  };

  /* Bronze crash / ride swell / cajon splash / Eastern singing-gong landing on Beat 1 after fills */
  PocketDrumEngine.prototype.triggerCrash = function (time, vel) {
    var ctx = this.ctx;
    var v = clamp(vel, 0.1, 1.0);
    var kit = this.kit;

    var voiceOut = ctx.createGain();
    voiceOut.gain.value = 1.0;
    this.connectVoice(voiceOut, "crash", 0.18);
    var hasCrashSample = Boolean(this.sampleBank && this.sampleBank.playOverlay(
      this.ctx, voiceOut, time, kit, "crash", v, { strictGrid: this.strictGrid }
    ));
    var out = ctx.createGain();
    out.gain.value = hasCrashSample ? 0.42 : 1.0;
    out.connect(voiceOut);

    if (kit === "cajon") {
      var csSrc = ctx.createBufferSource();
      csSrc.buffer = this.bronzeHatBuf;
      var csBp = ctx.createBiquadFilter();
      csBp.type = "bandpass"; csBp.frequency.value = 4800; csBp.Q.value = 0.8;
      var csG = ctx.createGain();
      csG.gain.setValueAtTime(0.0001, time);
      csG.gain.linearRampToValueAtTime(v * 0.20, time + 0.018);
      csG.gain.exponentialRampToValueAtTime(0.0008, time + 0.55);
      csSrc.connect(csBp); csBp.connect(csG); csG.connect(out);
      csSrc.start(time, this.strictGrid ? 0.05 : Math.random() * 0.15, 0.58);
      return;
    }

    if (kit === "zen") {
      /* Ethereal singing bell / warm temple gong swell */
      var gFreqs = [528, 1058, 1592];
      var gAmps = [0.16, 0.08, 0.04];
      for (var gi = 0; gi < gFreqs.length; gi += 1) {
        var go = ctx.createOscillator();
        var gg = ctx.createGain();
        go.type = "sine";
        go.frequency.value = gFreqs[gi];
        gg.gain.setValueAtTime(0.0001, time);
        gg.gain.linearRampToValueAtTime(v * gAmps[gi], time + 0.045);
        gg.gain.exponentialRampToValueAtTime(0.0006, time + 1.55 - gi * 0.25);
        go.connect(gg); gg.connect(out);
        go.start(time); go.stop(time + 1.65);
      }
      return;
    }

    var hpHz = 1400, lpStart = 11800, lpEnd = 3600, atk = 0.012, dec = 1.45, gainAmt = 0.30;
    if (kit === "modern-pop") {
      hpHz = 1800; lpStart = 13200; lpEnd = 4400; atk = 0.008; dec = 1.35; gainAmt = 0.30;
    } else if (kit === "club") {
      hpHz = 2400; lpStart = 13600; lpEnd = 4800; atk = 0.006; dec = 1.05; gainAmt = 0.28;
    } else if (kit === "indie") {
      hpHz = 1300; lpStart = 9600; lpEnd = 3000; atk = 0.014; dec = 1.15; gainAmt = 0.26;
    } else if (kit === "brush") {
      hpHz = 900; lpStart = 7800; lpEnd = 2600; atk = 0.038; dec = 1.65; gainAmt = 0.24;
    } else if (kit === "tape") {
      hpHz = 1100; lpStart = 6200; lpEnd = 2100; atk = 0.015; dec = 1.15; gainAmt = 0.26;
    } else if (kit === "808") {
      hpHz = 2800; lpStart = 13500; lpEnd = 5200; atk = 0.006; dec = 1.05; gainAmt = 0.28;
    } else if (kit === "arena") {
      hpHz = 1200; lpStart = 13200; lpEnd = 4200; atk = 0.008; dec = 1.85; gainAmt = 0.36;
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
      var tClick = Math.max(this.ctx.currentTime + 0.002, time);
      if (stepIndex % stepsPerBeat === 0) {
        var beatNum = Math.floor(stepIndex / stepsPerBeat) % beats;
        var velClick = beatNum === 0 ? 0.85 : (beatNum === 1 ? 0.56 : 0.64);
        this.triggerRim(tClick, velClick, beatNum === 0 ? 1.12 : 1.0);
      }
      if (typeof this.onStepCallback === "function") {
        var delayC = this.getVisualDelayMs(tClick);
        var cbC = this.onStepCallback;
        var kitC = this.kit;
        var secC = this.section;
        var topC = this.topperMode;
        var selfC = this;
        var visGenC = this.visualGen;
        var tidC = window.setTimeout(function () {
          var ci = selfC.stepTimerIds.indexOf(tidC);
          if (ci >= 0) selfC.stepTimerIds.splice(ci, 1);
          if (!selfC.isPlaying || selfC.visualGen !== visGenC) return;
          cbC(stepIndex, g.steps, false, {
            kick: 0, snare: 0, hat: 0, rim: (stepIndex % stepsPerBeat === 0) ? 0.8 : 0, tom: 0, crash: 0,
            barCount: 0, kit: kitC, section: secC, topper: topC, isCountIn: true
          });
        }, delayC);
        this.stepTimerIds.push(tidC);
      }
      this.countInRemaining -= 1;
      return;
    }

    /* Bar boundary, smart half-bar fill transitions, & human 8-bar auto-fill breathing */
    if (stepIndex === 0) {
      if (this.outroPending && !this.fillPending && this.barCount > 0) {
        this.outroPending = false;
        this.fillActive = false;
        this.fillAtHalfBar = false;
        this.crashOnNextOne = false;
        var tEnd = Math.max(this.ctx.currentTime + 0.004, time);
        this.triggerCrash(tEnd, this.topperMode ? 0.62 : 0.92);
        if (!this.topperMode) this.triggerKick(tEnd, 0.96);
        /* Stop scheduling any further steps immediately WITHOUT wiping final fill/crash visual LEDs (P0-1 fix) */
        this.isPlaying = false;
        this.startGen += 1;
        var endStartGen = this.startGen;
        var endVisGen = this.visualGen;
        this.breakMuted = false;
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
        /* Schedule final Beat-1 visual crash ripple so LEDs land right on the ending crash */
        var endStepDelay = this.getVisualDelayMs(tEnd);
        if (typeof this.onStepCallback === "function") {
          var cbEnd = this.onStepCallback;
          var gStepsEnd = g.steps;
          var kitEnd = this.kit;
          var secEnd = this.section;
          var topEnd = this.topperMode;
          var barEnd = this.barCount + 1;
          var endVgK = this.voiceMutes.kick ? 0 : clamp(this.voiceGains.kick !== undefined ? this.voiceGains.kick : 1, 0, 1.5);
          var endVgH = this.voiceMutes.hat ? 0 : clamp(this.voiceGains.hat !== undefined ? this.voiceGains.hat : 1, 0, 1.5);
          var selfEnd = this;
          var tidEnd = window.setTimeout(function () {
            var ei = selfEnd.stepTimerIds.indexOf(tidEnd);
            if (ei >= 0) selfEnd.stepTimerIds.splice(ei, 1);
            if (selfEnd.visualGen !== endVisGen || selfEnd.startGen !== endStartGen) return;
            cbEnd(0, gStepsEnd, false, {
              kick: topEnd ? 0 : clamp(0.96 * endVgK, 0, 1),
              snare: 0,
              hat: 0,
              rim: 0,
              tom: 0,
              crash: clamp((topEnd ? 0.62 : 0.92) * endVgH, 0, 1),
              barCount: barEnd,
              kit: kitEnd,
              section: secEnd,
              topper: topEnd,
              isCountIn: false,
              isBreak: false,
              isOutro: true
            });
          }, endStepDelay);
          this.stepTimerIds.push(tidEnd);
        }
        var selfOut = this;
        var doneDelay = Math.max(40, endStepDelay + 140);
        if (this.outroTimerId) {
          window.clearTimeout(this.outroTimerId);
          this.outroTimerId = 0;
        }
        this.outroTimerId = window.setTimeout(function () {
          selfOut.outroTimerId = 0;
          if (selfOut.startGen !== endStartGen) return;
          selfOut.clearStepTimers();
          if (typeof selfOut.onOutroDoneCallback === "function") {
            selfOut.onOutroDoneCallback();
          }
        }, doneDelay);
        return;
      }
      this.barCount += 1;
      this.tomCascadeIdx = 0;
      if (typeof this.onBarCallback === "function" && this.barCount > 1) {
        this.onBarCallback(this.barCount);
      }
      if (this.fillActive) {
        this.fillActive = false;
        this.crashOnNextOne = true;
      }
      if (this.fillPending) {
        this.fillPending = false;
        this.fillActive = true;
      } else if (this.autoFillEnabled && this.barCount > 0 && (this.barCount % 8 === 0) && !this.fillActive && !this.fillAtHalfBar) {
        /* Every 8th bar: add a natural 2-beat drummer turnaround fill into Bar 9 Beat 1 */
        this.fillAtHalfBar = true;
      }
    } else if (this.fillAtHalfBar && stepIndex === Math.floor(g.steps / 2)) {
      this.fillAtHalfBar = false;
      this.fillActive = true;
    }

    var bank = this.fillActive ? g.fill : (this.section === "chorus" ? g.chorus : g.verse);
    var now = this.ctx.currentTime;

    /* 4-bar musical macro-phrasing */
    var barMod = (this.barCount - 1) % 4;
    var phraseBoost = (!this.strictGrid && barMod === 3 && stepIndex >= g.steps - 4) ? 1.05 : 1.0;
    var oneAnchor = (!this.strictGrid && barMod === 0 && stepIndex === 0) ? 1.04 : 1.0;

    /* Record exact unswung beat boundary for PocketLiveSync (Red Team P0-4 fix: zero swing jitter!) */
    var bpb = g.beatsPerBar || (g.steps === 12 ? 3 : 4);
    var stepsPerBeat = Math.max(1, g.steps / bpb);
    if ((stepIndex % stepsPerBeat) === 0) {
      this.lastBeatAudioSec = time;
    }

    /* Voice-specific micro-timing pocket (strictGrid disables all jitter & snare lag for Blind Beat) */
    var isLazyGroove = Boolean(LAZY_POCKET_GROOVES[g.id]);
    var isPushGroove = Boolean(PUSH_HAT_GROOVES[g.id]);
    var isBackbeat = (g.steps === 16 && (stepIndex === 4 || stepIndex === 12)) || (g.steps === 12 && stepIndex === 6);

    var kickOff = this.strictGrid ? 0 : (Math.random() - 0.5) * 0.0024;
    /* Pre-compensate brush sweep 22ms linear attack by -0.004s so brush backbeats sit in pocket */
    var snareBias = (this.kit === "tape" || isLazyGroove) ? 0.008 : (this.kit === "brush" ? -0.004 : 0.003);
    var snareOff = this.strictGrid ? 0 : ((isBackbeat ? snareBias : 0.002) + (Math.random() - 0.5) * 0.0032);
    var hatBias = isPushGroove ? -0.0015 : ((isLazyGroove || GENTLE_GROOVES[g.id]) ? 0.0020 : 0.0);
    var hatOff = this.strictGrid ? 0 : (hatBias + (Math.random() - 0.5) * 0.0030);

    var tKick = Math.max(now + 0.002, time + kickOff);
    var tSnare = Math.max(now + 0.002, time + snareOff);
    var tHat = Math.max(now + 0.002, time + hatOff);

    var dyn = (typeof this.dynamicsScale === "number" && isFinite(this.dynamicsScale))
      ? clamp(this.dynamicsScale, 0.45, 1.0)
      : 1.0;

    var vCrash = 0;
    if (stepIndex === 0 && this.crashOnNextOne) {
      this.crashOnNextOne = false;
      var gentle = Boolean(GENTLE_GROOVES[g.id]);
      vCrash = (gentle ? 0.38 : 0.76) * (this.topperMode ? 0.45 : 1.0) * dyn;
      this.triggerCrash(tKick, vCrash);
    }

    var secKey = this.fillActive ? "fill" : this.section;
    var vKick = this.getEffectiveStepVel(g, secKey, "kick", stepIndex);
    var vSnare = this.getEffectiveStepVel(g, secKey, "snare", stepIndex);
    var vHat = this.getEffectiveStepVel(g, secKey, "hat", stepIndex);
    var vRim = this.getEffectiveStepVel(g, secKey, "rim", stepIndex);
    var vTom = bank.tom ? bank.tom[stepIndex] : 0;
    var isWeakHand = (stepIndex % 2) === 1;

    /* Subtle bar-4 musical variation so loops feel alive without breaking pocket (skipped in strictGrid) */
    if (!this.strictGrid && !this.fillActive && barMod === 3 && g.steps === 16 && stepIndex === 14 && vKick === 0 && vSnare === 0 && !GENTLE_GROOVES[g.id]) {
      if (this.section === "chorus" && Math.random() < 0.45) vKick = 0.34;
    }

    /* Percussion-Only Mode (v25.0): zero kick/snare/tom clash when jamming over mastered songs! */
    if (this.topperMode) {
      if (vSnare > 0) {
        vRim = Math.max(vRim, Math.min(0.88, vSnare * 0.62));
      }
      if (vHat > 0) {
        vHat = Math.min(1.0, vHat * 1.18);
      } else if (stepIndex % 2 === 0 && !this.fillActive) {
        vHat = isBackbeat ? 0.34 : 0.22;
      }
      vKick = 0;
      vSnare = 0;
      vTom = 0;
    }

    if (this.breakMuted) {
      vKick = 0; vSnare = 0; vHat = 0; vRim = 0; vTom = 0;
    }

    if (dyn < 0.999) {
      vKick *= dyn;
      vSnare *= dyn;
      vHat *= dyn;
      vRim *= dyn;
      vTom *= dyn;
    }

    var jitK = this.strictGrid ? 1.0 : (0.95 + Math.random() * 0.09);
    var jitS = this.strictGrid ? 1.0 : (0.93 + Math.random() * 0.11);
    var jitH = this.strictGrid ? 1.0 : (0.90 + Math.random() * 0.15);
    var jitR = this.strictGrid ? 1.0 : (0.92 + Math.random() * 0.12);
    var jitT = this.strictGrid ? 1.0 : (0.93 + Math.random() * 0.11);

    if (vKick > 0) this.triggerKick(tKick, vKick * oneAnchor * jitK);
    if (vSnare > 0) {
      var snHand = (this.fillActive && isWeakHand) ? 0.88 : 1.0;
      this.triggerSnare(tSnare, vSnare * phraseBoost * snHand * jitS, isWeakHand);
    }
    if (vHat > 0) {
      var hasOpenHatArr = Boolean(bank && bank.openHat && bank.openHat.length === g.steps);
      var isOpenHat = hasOpenHatArr
        ? Boolean(bank.openHat[stepIndex])
        : (this.section === "chorus" && g.steps >= 12 && stepIndex === g.steps - 2);
      var rollCount = (!this.fillActive && !this.strictGrid && bank && bank.hatRoll && bank.hatRoll[stepIndex] >= 2)
        ? Math.min(4, Math.floor(bank.hatRoll[stepIndex]))
        : 1;
      if (rollCount >= 2) {
        var rollStepSec = this.getStepDurationSec();
        var subDt = rollStepSec / rollCount;
        for (var ri = 0; ri < rollCount; ri += 1) {
          var rt = tHat + ri * subDt;
          var rVel = vHat * phraseBoost * (ri === 0 ? 0.92 : (0.72 + 0.14 * (ri / (rollCount - 1))));
          var rPitch = 1.0 - ri * 0.045;
          this.triggerHat(rt, rVel, stepIndex, g.steps, false, rPitch);
        }
      } else {
        this.triggerHat(tHat, vHat * phraseBoost * jitH, stepIndex, g.steps, isOpenHat, 1.0);
      }
    }
    if (vRim > 0) this.triggerRim(tSnare, vRim * jitR, 1.0);
    if (vTom > 0) this.triggerTom(tSnare, vTom * jitT);

    /* Exact multi-band, voice-timestamped echo telemetry for PocketLiveSync v3.0 (honors 4-lane mixer!) */
    if (typeof this.onHitCallback === "function") {
      var volScale = this.userVolume || 0.78;
      var gk = this.voiceMutes.kick ? 0 : (this.voiceGains.kick !== undefined ? this.voiceGains.kick : 1);
      var gs = this.voiceMutes.snare ? 0 : (this.voiceGains.snare !== undefined ? this.voiceGains.snare : 1);
      var gh = this.voiceMutes.hat ? 0 : (this.voiceGains.hat !== undefined ? this.voiceGains.hat : 1);
      var gr = this.voiceMutes.rim ? 0 : (this.voiceGains.rim !== undefined ? this.voiceGains.rim : 1);
      var lowE = (vKick * gk * 1.0 + vTom * gs * 0.35) * volScale;
      var midE = (vSnare * gs * 1.0 + vTom * gs * 0.65 + vRim * gr * 0.55 + vCrash * gh * 0.35) * volScale;
      var hiE = (vHat * gh * 0.70 + vCrash * gh * 0.90) * volScale;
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
      var tVis = Math.max(now + 0.002, time);
      var delayMs = this.getVisualDelayMs(tVis);
      var fillState = this.fillActive;
      var cb = this.onStepCallback;
      var vgK = this.voiceMutes.kick ? 0 : clamp(this.voiceGains.kick !== undefined ? this.voiceGains.kick : 1, 0, 1.5);
      var vgS = this.voiceMutes.snare ? 0 : clamp(this.voiceGains.snare !== undefined ? this.voiceGains.snare : 1, 0, 1.5);
      var vgH = this.voiceMutes.hat ? 0 : clamp(this.voiceGains.hat !== undefined ? this.voiceGains.hat : 1, 0, 1.5);
      var vgR = this.voiceMutes.rim ? 0 : clamp(this.voiceGains.rim !== undefined ? this.voiceGains.rim : 1, 0, 1.5);
      var energyMeta = {
        kick: clamp(vKick * vgK, 0, 1),
        snare: clamp(vSnare * vgS, 0, 1),
        hat: clamp(vHat * vgH, 0, 1),
        rim: clamp(vRim * vgR, 0, 1),
        tom: clamp(vTom * vgS, 0, 1),
        crash: clamp(vCrash * vgH, 0, 1),
        barCount: this.barCount,
        kit: this.kit,
        section: this.section,
        topper: this.topperMode,
        isCountIn: false,
        isBreak: this.breakMuted
      };
      var selfEng = this;
      var visGen = this.visualGen;
      var tid = window.setTimeout(function () {
        var idx = selfEng.stepTimerIds.indexOf(tid);
        if (idx >= 0) selfEng.stepTimerIds.splice(idx, 1);
        if ((!selfEng.isPlaying && !selfEng.outroTimerId) || selfEng.visualGen !== visGen) return;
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

  /* Read-only effective swing state (single source of truth shared by scheduler, stage & groove card) */
  PocketDrumEngine.prototype.getEffectiveSwing = function (groove) {
    var g = groove || this.groove;
    var mode = (g && g.swingMode === "16th") ? "16th" : "8th";
    if (!g || (g.steps !== 16 && g.steps !== 20)) return { swing: 0, mode: mode };
    var raw = (typeof this.userSwing === "number" && isFinite(this.userSwing)) ? this.userSwing : (g.swing || 0);
    return { swing: clamp(raw, 0, 0.45), mode: mode };
  };

  PocketDrumEngine.prototype.advanceStep = function () {
    var g = this.groove;
    if (!g) return;
    /* Exact meter-aware step duration (fixes 6/8 playing 50% too slow, Red Team P0-5!) */
    var baseStepSec = this.getStepDurationSec();
    var eff = this.getEffectiveSwing(g);
    var swing = eff.swing;

    var dur = baseStepSec;
    if (swing > 0) {
      if (eff.mode === "16th") {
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
    while (this.isPlaying && this.nextNoteTime < now + lookahead) {
      this.scheduleStep(this.currentStep, this.nextNoteTime);
      if (!this.isPlaying) break;
      this.advanceStep();
    }
  };

  PocketDrumEngine.prototype.start = function (startDelaySec, opts) {
    var self = this;
    var cfg = opts || {};
    var lead = typeof startDelaySec === "number" && isFinite(startDelaySec)
      ? clamp(startDelaySec, 0.02, 1.80)
      : 0.04;
    if (this.outroTimerId) {
      window.clearTimeout(this.outroTimerId);
      this.outroTimerId = 0;
    }
    var myStartGen = ++this.startGen;
    return this.ensureContext().then(function () {
      if (myStartGen !== self.startGen || self.isPlaying) return;
      self.clearStepTimers();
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
      self.outroPending = false;
      self.breakMuted = false;
      self.crashOnNextOne = false;
      self.activeKickGain = null;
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
          var cwVer = (global.PocketStorage && global.PocketStorage.APP_VERSION) ? ("?v=" + global.PocketStorage.APP_VERSION) : "";
          self.clockWorker = new Worker("./clock-worker.js" + cwVer);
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

  PocketDrumEngine.prototype.clearStepTimers = function () {
    this.visualGen += 1;
    if (this.stepTimerIds && this.stepTimerIds.length) {
      for (var i = 0; i < this.stepTimerIds.length; i += 1) {
        window.clearTimeout(this.stepTimerIds[i]);
      }
      this.stepTimerIds = [];
    }
  };

  PocketDrumEngine.prototype.stop = function () {
    this.startGen += 1;
    this.isPlaying = false;
    this.fillActive = false;
    this.fillPending = false;
    this.fillAtHalfBar = false;
    this.outroPending = false;
    this.breakMuted = false;
    this.crashOnNextOne = false;
    this.countInRemaining = 0;
    this.lastBeatAudioSec = -1;
    this.lastSyncOnePerfMs = 0;
    if (this.outroTimerId) {
      window.clearTimeout(this.outroTimerId);
      this.outroTimerId = 0;
    }
    if (this.ctx) {
      var tStop = this.ctx.currentTime;
      if (this.activeKickGain) {
        try {
          this.activeKickGain.gain.cancelScheduledValues(tStop);
          this.activeKickGain.gain.setTargetAtTime(0.0004, tStop, 0.006);
        } catch (_) {}
        this.activeKickGain = null;
      }
      if (this.activeOpenHatGain) {
        try {
          this.activeOpenHatGain.gain.cancelScheduledValues(tStop);
          this.activeOpenHatGain.gain.setTargetAtTime(0.0004, tStop, 0.008);
        } catch (_) {}
        this.activeOpenHatGain = null;
      }
      if (this.sampleBank && typeof this.sampleBank.chokeOpenHat === "function") {
        this.sampleBank.chokeOpenHat(tStop);
      }
    } else {
      this.activeKickGain = null;
      this.activeOpenHatGain = null;
    }
    if (this.clockWorker) {
      try { this.clockWorker.postMessage({ cmd: "stop" }); } catch (_) {}
    }
    if (this.timerId) {
      window.clearInterval(this.timerId);
      this.timerId = 0;
    }
    /* Cancel any pending UI beat-LED callbacks so LEDs never flash after Stop (Red Team P2-2) */
    this.clearStepTimers();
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
      while (v > 220) v *= 0.5;
      while (v < 40) v *= 2.0;
    }
    this.exactBpm = clamp(v, 40, 220);
    this.bpm = clamp(Math.round(this.exactBpm), 40, 220);
  };

  PocketDrumEngine.prototype.setKit = function (kit) {
    this.kit = KIT_MASTER[kit] ? kit : (KIT_MASTER["modern-pop"] ? "modern-pop" : "cajon");
    this.updateBusColor(this.isPlaying);
  };

  PocketDrumEngine.prototype.setSection = function (section) {
    this.section = section === "chorus" ? "chorus" : "verse";
    this.updateBusColor(this.isPlaying);
  };

  PocketDrumEngine.prototype.setCountIn = function (enabled) {
    this.countInEnabled = Boolean(enabled);
  };

  PocketDrumEngine.prototype.setTopperMode = function (enabled) {
    this.topperMode = Boolean(enabled);
  };

  PocketDrumEngine.prototype.setAutoFill = function (enabled) {
    this.autoFillEnabled = Boolean(enabled);
  };

  PocketDrumEngine.prototype.setDynamicsScale = function (scale) {
    var v = Number(scale);
    if (!isFinite(v)) {
      this.dynamicsScale = 1.0;
      return;
    }
    this.dynamicsScale = clamp(v, 0.45, 1.0);
  };

  /* v36.0 strict mathematical grid (0ms random jitter & 0ms snare lag for Blind Beat accuracy) */
  PocketDrumEngine.prototype.setStrictGrid = function (enabled) {
    this.strictGrid = Boolean(enabled);
  };

  /* v36.0 state snapshot/restore for ChallengeHub so entering/exiting challenges never pollutes drum deck */
  PocketDrumEngine.prototype.getSnapshot = function () {
    return {
      kit: this.kit,
      groove: this.groove,
      bpm: this.bpm,
      exactBpm: this.exactBpm,
      section: this.section,
      userVolume: this.userVolume,
      roomScale: this.roomScale,
      subHPF: this.outputHighpassHz,
      autoFillEnabled: this.autoFillEnabled,
      dynamicsScale: this.dynamicsScale,
      topperMode: this.topperMode,
      countInEnabled: this.countInEnabled,
      userSwing: this.userSwing,
      strictGrid: this.strictGrid,
      breakMuted: this.breakMuted,
      voiceGains: {
        kick: this.voiceGains.kick,
        snare: this.voiceGains.snare,
        hat: this.voiceGains.hat,
        rim: this.voiceGains.rim
      },
      voiceMutes: {
        kick: this.voiceMutes.kick,
        snare: this.voiceMutes.snare,
        hat: this.voiceMutes.hat,
        rim: this.voiceMutes.rim
      }
    };
  };

  PocketDrumEngine.prototype.restoreSnapshot = function (snap) {
    if (!snap || typeof snap !== "object") return;
    if (snap.groove !== undefined) this.setGroove(snap.groove);
    if (snap.kit) this.setKit(snap.kit);
    if (typeof snap.exactBpm === "number" && isFinite(snap.exactBpm)) {
      this.setBpm(snap.exactBpm, { foldOctave: false });
    } else if (typeof snap.bpm === "number" && isFinite(snap.bpm)) {
      this.setBpm(snap.bpm, { foldOctave: false });
    }
    if (snap.section) this.setSection(snap.section);
    if (typeof snap.userVolume === "number" && isFinite(snap.userVolume)) this.setVolume(snap.userVolume);
    if (typeof snap.roomScale === "number" && isFinite(snap.roomScale)) this.setRoomAmount(snap.roomScale);
    if (typeof snap.subHPF === "number" && isFinite(snap.subHPF)) this.setOutputHighpass(snap.subHPF);
    if (typeof snap.autoFillEnabled === "boolean") this.setAutoFill(snap.autoFillEnabled);
    if (typeof snap.dynamicsScale === "number" && isFinite(snap.dynamicsScale)) this.setDynamicsScale(snap.dynamicsScale);
    if (typeof snap.topperMode === "boolean") this.setTopperMode(snap.topperMode);
    if (typeof snap.countInEnabled === "boolean") this.setCountIn(snap.countInEnabled);
    if (snap.userSwing !== undefined) this.setSwing(snap.userSwing);
    if (typeof snap.strictGrid === "boolean") this.setStrictGrid(snap.strictGrid);
    if (typeof snap.breakMuted === "boolean") this.setBreakMute(snap.breakMuted);
    var lanes = ["kick", "snare", "hat", "rim"];
    if (snap.voiceGains && typeof snap.voiceGains === "object") {
      for (var gi = 0; gi < lanes.length; gi += 1) {
        var lnG = lanes[gi];
        if (typeof snap.voiceGains[lnG] === "number" && isFinite(snap.voiceGains[lnG])) {
          this.voiceGains[lnG] = clamp(snap.voiceGains[lnG], 0, 1.5);
        }
      }
    }
    if (snap.voiceMutes && typeof snap.voiceMutes === "object") {
      for (var mi = 0; mi < lanes.length; mi += 1) {
        var lnM = lanes[mi];
        if (typeof snap.voiceMutes[lnM] === "boolean") {
          this.voiceMutes[lnM] = snap.voiceMutes[lnM];
        }
      }
    }
    this.applyVoiceMix(true);
    this.updateBusColor(true);
  };

  PocketDrumEngine.prototype.setVisualLatencySec = function (sec) {
    this.visualLatencySec = (typeof sec === "number" && isFinite(sec)) ? clamp(sec, 0, 0.40) : 0;
  };

  /* Exact audio-to-visual alignment delay in ms (keeps stage pulses locked to audible Web Audio onset) */
  PocketDrumEngine.prototype.getVisualDelayMs = function (targetAudioSec) {
    var nowSec = this.ctx ? this.ctx.currentTime : 0;
    var visLag = (typeof this.visualLatencySec === "number" && isFinite(this.visualLatencySec)) ? this.visualLatencySec : 0;
    return Math.max(0, (targetAudioSec - nowSec + visLag) * 1000);
  };

  /* Interactive stage audition tap: lets users physically play any voice of the active kit! */
  PocketDrumEngine.prototype.previewVoice = function (voice, vel) {
    var self = this;
    var v = (typeof vel === "number" && isFinite(vel)) ? clamp(vel, 0.14, 1.0) : null;
    return this.ensureContext().then(function () {
      var t = self.ctx.currentTime + 0.01;
      if (voice === "kick") self.triggerKick(t, v !== null ? v : 0.88);
      else if (voice === "snare") self.triggerSnare(t, v !== null ? v : 0.84, false);
      else if (voice === "hat") self.triggerHat(t, v !== null ? v : 0.72, 0, 16);
      else if (voice === "rim") self.triggerRim(t, v !== null ? v : 0.78, 1.0);
      else if (voice === "tom") self.triggerTom(t, v !== null ? v : 0.84);
      else if (voice === "crash") self.triggerCrash(t, v !== null ? v : 0.68);
    });
  };

  /* Standby kit audition (~ -8 dB): lets switching kits sound & feel like touching the actual instrument */
  PocketDrumEngine.prototype.playKitAudition = function (kitId) {
    if (this.isPlaying) return Promise.resolve();
    var self = this;
    var targetKit = (kitId && KIT_MASTER[kitId]) ? kitId : this.kit;
    return this.ensureContext().then(function () {
      if (!self.ctx || self.ctx.state !== "running" || !self.dryBus || self.isPlaying) return;
      if (targetKit === self.kit) self.updateBusColor(false);
      var t = self.ctx.currentTime + 0.006;
      var prevKit = self.kit;
      self.kit = targetKit;
      try {
        if (targetKit === "modern-pop") {
          self.triggerSnare(t, 0.56, false);
          self.triggerKick(t, 0.26);
        } else if (targetKit === "club") {
          self.triggerRim(t, 0.62, 1.0);
          self.triggerKick(t, 0.34);
        } else if (targetKit === "indie") {
          self.triggerSnare(t, 0.52, false);
        } else if (targetKit === "cajon") {
          self.triggerSnare(t, 0.36, false);
          self.triggerKick(t, 0.20);
        } else if (targetKit === "brush") {
          self.triggerSnare(t, 0.45, false);
        } else if (targetKit === "folk") {
          self.triggerSnare(t, 0.45, false);
        } else if (targetKit === "tape") {
          self.triggerSnare(t, 0.45, false);
        } else if (targetKit === "808") {
          self.triggerSnare(t, 0.46, false);
          self.triggerKick(t, 0.30);
        } else if (targetKit === "arena") {
          self.triggerSnare(t, 0.46, false);
        } else if (targetKit === "zen") {
          self.triggerSnare(t, 0.45, false);
        } else {
          self.triggerSnare(t, 0.42, false);
        }
      } finally {
        self.kit = prevKit;
      }
    }, function () {});
  };

  /* Standby tap-tempo acoustic pulse (taps 1..3): ultra-dry kit-matched stick/wood tick; tap 4 hands to real Beat 1 */
  PocketDrumEngine.prototype.playTapPulse = function (tapCount) {
    if (this.isPlaying) return Promise.resolve();
    var n = (tapCount === undefined || tapCount === null) ? 1 : Math.floor(Number(tapCount));
    if (!isFinite(n) || n < 1 || n > 3) return Promise.resolve();
    var self = this;
    var idx = n - 1;
    var pitches = [0.97, 1.00, 1.04];
    var vels = [0.34, 0.37, 0.41];
    var pitch = pitches[idx];
    var vel = vels[idx];
    return this.ensureContext().then(function () {
      if (!self.ctx || self.ctx.state !== "running" || !self.whiteBuf || !self.dryBus || self.isPlaying) return;
      var ctx = self.ctx;
      var t = ctx.currentTime + 0.004;
      var kit = self.kit;

      var f1 = 1020, q1 = 13, f2 = 2380, q2 = 10, sinHz = 480, sinDec = 0.014;
      if (kit === "modern-pop") {
        f1 = 1320; q1 = 14; f2 = 3020; q2 = 11; sinHz = 560; sinDec = 0.012;
      } else if (kit === "club") {
        f1 = 940; q1 = 15; f2 = 2280; q2 = 11; sinHz = 360; sinDec = 0.015;
      } else if (kit === "indie") {
        f1 = 900; q1 = 12; f2 = 2100; q2 = 9; sinHz = 440; sinDec = 0.013;
      } else if (kit === "cajon") {
        f1 = 720; q1 = 11; f2 = 1680; q2 = 9; sinHz = 490; sinDec = 0.014;
      } else if (kit === "brush") {
        f1 = 1120; q1 = 14; f2 = 2520; q2 = 12; sinHz = 560; sinDec = 0.012;
      } else if (kit === "tape") {
        f1 = 800; q1 = 11; f2 = 1780; q2 = 8; sinHz = 420; sinDec = 0.013;
      } else if (kit === "808") {
        f1 = 1840; q1 = 15; f2 = 3420; q2 = 11; sinHz = 520; sinDec = 0.012;
      } else if (kit === "arena") {
        f1 = 1180; q1 = 12; f2 = 2760; q2 = 10; sinHz = 510; sinDec = 0.014;
      } else if (kit === "zen") {
        f1 = 1220; q1 = 17; f2 = 2560; q2 = 14; sinHz = 690; sinDec = 0.018;
      }

      var out = ctx.createGain();
      out.gain.value = 1.0;
      out.connect(self.dryBus);

      var src = ctx.createBufferSource();
      src.buffer = self.whiteBuf;
      var burstG = ctx.createGain();
      burstG.gain.setValueAtTime(0.0001, t);
      burstG.gain.linearRampToValueAtTime(1.0, t + 0.0006);
      burstG.gain.exponentialRampToValueAtTime(0.001, t + 0.006);
      src.connect(burstG);

      var bp1 = ctx.createBiquadFilter();
      bp1.type = "bandpass";
      bp1.frequency.value = f1 * pitch;
      bp1.Q.value = q1;
      var g1 = ctx.createGain();
      g1.gain.value = vel * 1.45;
      burstG.connect(bp1);
      bp1.connect(g1);
      g1.connect(out);

      var bp2 = ctx.createBiquadFilter();
      bp2.type = "bandpass";
      bp2.frequency.value = f2 * pitch;
      bp2.Q.value = q2;
      var g2 = ctx.createGain();
      g2.gain.value = vel * 1.05;
      burstG.connect(bp2);
      bp2.connect(g2);
      g2.connect(out);

      src.start(t, Math.random() * 0.45, 0.024);

      var wood = ctx.createOscillator();
      var wg = ctx.createGain();
      wood.type = "sine";
      wood.frequency.setValueAtTime(sinHz * pitch, t);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(vel * 0.22, t + 0.0008);
      wg.gain.exponentialRampToValueAtTime(0.0008, t + sinDec);
      wood.connect(wg);
      wg.connect(out);
      wood.start(t);
      wood.stop(t + sinDec + 0.008);
    }, function () {});
  };

  /* Easter egg: dry maple drumsticks 1-2-3-4 count click (pure synth, muted while playing) */
  PocketDrumEngine.prototype.playStickClick = function (stepIdx) {
    if (this.isPlaying) return Promise.resolve();
    var self = this;
    var idx = clamp(Math.floor(Number(stepIdx) || 0), 0, 3);
    var pitches = [0.96, 0.98, 1.02, 1.08];
    var pitch = pitches[idx];
    var isFourth = idx === 3;
    return this.ensureContext().then(function () {
      if (!self.ctx || self.ctx.state !== "running" || !self.whiteBuf || !self.dryBus || self.isPlaying) return;
      var ctx = self.ctx;
      var t = ctx.currentTime + 0.008;
      var level = isFourth ? 0.54 : 0.44;

      var out = ctx.createGain();
      out.gain.value = 1.0;
      out.connect(self.dryBus);
      if (isFourth && self.roomSend) {
        var rm = ctx.createGain();
        rm.gain.value = 0.24;
        out.connect(rm);
        rm.connect(self.roomSend);
      }

      /* 6ms impulse burst exciting dual narrow maple-stick resonant modes */
      var src = ctx.createBufferSource();
      src.buffer = self.whiteBuf;
      var burstG = ctx.createGain();
      burstG.gain.setValueAtTime(0.0001, t);
      burstG.gain.linearRampToValueAtTime(1.0, t + 0.0006);
      burstG.gain.exponentialRampToValueAtTime(0.001, t + 0.006);
      src.connect(burstG);

      var bp1 = ctx.createBiquadFilter();
      bp1.type = "bandpass";
      bp1.frequency.value = 2450 * pitch;
      bp1.Q.value = 18;
      var g1 = ctx.createGain();
      g1.gain.value = level * 1.85;
      burstG.connect(bp1);
      bp1.connect(g1);
      g1.connect(out);

      var bp2 = ctx.createBiquadFilter();
      bp2.type = "bandpass";
      bp2.frequency.value = 3850 * pitch;
      bp2.Q.value = 16;
      var g2 = ctx.createGain();
      g2.gain.value = level * (isFourth ? 1.55 : 1.15);
      burstG.connect(bp2);
      bp2.connect(g2);
      g2.connect(out);

      src.start(t, Math.random() * 0.45, 0.028);

      /* 14ms 1180Hz short wooden cavity resonance */
      var wood = ctx.createOscillator();
      var wg = ctx.createGain();
      wood.type = "sine";
      wood.frequency.setValueAtTime(1180 * pitch, t);
      wg.gain.setValueAtTime(0.0001, t);
      wg.gain.linearRampToValueAtTime(level * 0.24, t + 0.0008);
      wg.gain.exponentialRampToValueAtTime(0.0006, t + 0.014);
      wood.connect(wg);
      wg.connect(out);
      wood.start(t);
      wood.stop(t + 0.020);
    }, function () {});
  };

  /* Easter egg: ultra-soft 22ms vinyl stylus drop for standby groove-card export (muted while playing) */
  PocketDrumEngine.prototype.playNeedleDrop = function () {
    if (this.isPlaying) return Promise.resolve();
    var self = this;
    return this.ensureContext().then(function () {
      if (!self.ctx || self.ctx.state !== "running" || !self.whiteBuf || !self.dryBus || self.isPlaying) return;
      var ctx = self.ctx;
      var t = ctx.currentTime + 0.008;

      var out = ctx.createGain();
      out.gain.value = 0.11;
      out.connect(self.dryBus);

      /* Short 2600Hz bandpassed vinyl groove grain */
      var src = ctx.createBufferSource();
      src.buffer = self.whiteBuf;
      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 2600;
      bp.Q.value = 2.4;
      var grainG = ctx.createGain();
      grainG.gain.setValueAtTime(0.0001, t);
      grainG.gain.linearRampToValueAtTime(1.0, t + 0.0015);
      grainG.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);
      src.connect(bp);
      bp.connect(grainG);
      grainG.connect(out);
      src.start(t, Math.random() * 0.45, 0.032);

      /* Delicate low-frequency wooden turntable plinth touch */
      var body = ctx.createOscillator();
      var bodyG = ctx.createGain();
      body.type = "sine";
      body.frequency.setValueAtTime(132, t);
      body.frequency.exponentialRampToValueAtTime(72, t + 0.018);
      bodyG.gain.setValueAtTime(0.0001, t);
      bodyG.gain.linearRampToValueAtTime(0.52, t + 0.002);
      bodyG.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);
      body.connect(bodyG);
      bodyG.connect(out);
      body.start(t);
      body.stop(t + 0.028);
    }, function () {});
  };

  PocketDrumEngine.prototype.getEffectiveStepVel = function (groove, secKey, lane, stepIndex) {
    if (!groove) return 0;
    var bank = groove[secKey];
    var base = (bank && bank[lane] && bank[lane][stepIndex]) ? bank[lane][stepIndex] : 0;
    if (secKey === "fill") return base;
    var key = groove.id + ":" + secKey + ":" + lane + ":" + stepIndex;
    if (Object.prototype.hasOwnProperty.call(this.stepOverrides, key)) {
      return this.stepOverrides[key];
    }
    return base;
  };

  PocketDrumEngine.prototype.toggleStepOverride = function (lane, stepIndex) {
    var g = this.groove;
    if (!g || stepIndex < 0 || stepIndex >= (g.steps || 16)) return 0;
    var secKey = this.section === "chorus" ? "chorus" : "verse";
    var cur = this.getEffectiveStepVel(g, secKey, lane, stepIndex);
    /* 4-level velocity sculpting: Rest (0) -> Ghost (0.34) -> Normal (0.70) -> Accent (0.98) */
    var next = cur <= 0.02 ? 0.34 : (cur <= 0.50 ? 0.70 : (cur <= 0.84 ? 0.98 : 0));
    var bank = g[secKey];
    var base = (bank && bank[lane] && bank[lane][stepIndex]) ? bank[lane][stepIndex] : 0;
    var key = g.id + ":" + secKey + ":" + lane + ":" + stepIndex;
    if (Math.abs(base - next) < 0.025) {
      delete this.stepOverrides[key];
    } else {
      this.stepOverrides[key] = next;
    }
    return next;
  };

  PocketDrumEngine.prototype.hasStepOverrides = function (secKey) {
    var g = this.groove;
    if (!g) return false;
    var prefix = secKey === "any"
      ? (g.id + ":")
      : (g.id + ":" + ((secKey === "chorus" || secKey === "verse") ? secKey : (this.section === "chorus" ? "chorus" : "verse")) + ":");
    for (var k in this.stepOverrides) {
      if (Object.prototype.hasOwnProperty.call(this.stepOverrides, k) && k.indexOf(prefix) === 0) {
        return true;
      }
    }
    return false;
  };

  PocketDrumEngine.prototype.clearStepOverrides = function () {
    var g = this.groove;
    if (!g) { this.stepOverrides = {}; return; }
    var prefix = g.id + ":";
    for (var k in this.stepOverrides) {
      if (Object.prototype.hasOwnProperty.call(this.stepOverrides, k) && k.indexOf(prefix) === 0) {
        delete this.stepOverrides[k];
      }
    }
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

  /* DJ-grade Beat-1 Sync (latency-aware for Bluetooth/Speakers!):
   * - 1st tap: snaps Beat-1 grid cleanly to NOW (advancing k beats by -ioLatSec on Bluetooth/speakers so
   *   every audible beat lands at 0ms error in the user's ears!).
   * - 2nd tap (1..4 bars later): snaps Beat-1 grid AND fine-tunes exactBpm to lock drifting live recordings! */
  PocketDrumEngine.prototype.syncDownbeatNow = function (ioLatSec) {
    var nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!this.isPlaying || !this.ctx || !this.groove) {
      this.lastSyncOnePerfMs = nowMs;
      return this.start(0.02, { allowCountIn: false }).then(function () {
        return { bpmAdjusted: false };
      });
    }
    var bpmAdjusted = false;
    var bpb = this.groove.beatsPerBar || (this.groove.steps === 12 ? 3 : 4);
    var spb = Math.max(1, Math.round(this.groove.steps / bpb));
    var curBeatSec = 60.0 / clamp(this.exactBpm || this.bpm, 40, 220);
    var curBarSec = curBeatSec * bpb;
    if (this.lastSyncOnePerfMs > 0) {
      var dtSec = (nowMs - this.lastSyncOnePerfMs) / 1000;
      var estBars = Math.round(dtSec / Math.max(0.5, curBarSec));
      if (estBars >= 1 && estBars <= 4) {
        var measuredBarSec = dtSec / estBars;
        var relErr = Math.abs(measuredBarSec - curBarSec) / Math.max(0.5, curBarSec);
        if (relErr <= 0.08) {
          var newBpm = (60.0 * bpb) / measuredBarSec;
          this.setBpm(newBpm, { foldOctave: false });
          curBeatSec = 60.0 / clamp(this.exactBpm || this.bpm, 40, 220);
          bpmAdjusted = true;
        }
      }
    }
    this.lastSyncOnePerfMs = nowMs;
    this.countInRemaining = 0;
    this.fillActive = false;
    this.fillPending = false;
    this.fillAtHalfBar = false;
    this.clearStepTimers();

    var lat = (typeof ioLatSec === "number" && isFinite(ioLatSec)) ? clamp(ioLatSec, 0, 0.42) : 0;
    if (lat > 0.055) {
      var kBeats = Math.max(1, Math.ceil((lat + 0.022) / curBeatSec));
      this.currentStep = (kBeats * spb) % this.groove.steps;
      this.nextNoteTime = this.ctx.currentTime + (kBeats * curBeatSec - lat);
    } else {
      this.currentStep = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.015;
    }
    this.lastBeatAudioSec = this.nextNoteTime;
    this.scheduler();
    return Promise.resolve({ bpmAdjusted: bpmAdjusted, exactBpm: this.exactBpm });
  };


  /* Musical ending: plays a turnaround fill, strikes final Beat-1 Crash+Kick, then stops cleanly */
  PocketDrumEngine.prototype.queueOutro = function () {
    if (!this.isPlaying || !this.groove) return false;
    this.outroPending = true;
    this.breakMuted = false;
    this.queueFill();
    return true;
  };

  PocketDrumEngine.prototype.setBreakMute = function (muted) {
    this.breakMuted = Boolean(muted);
  };

  PocketDrumEngine.prototype.setSwing = function (val) {
    if (val === null || val === undefined || val === "") this.userSwing = null;
    else if (isFinite(Number(val))) this.userSwing = clamp(Number(val), 0, 0.45);
  };

  PocketDrumEngine.prototype.setRoomAmount = function (scale) {
    if (!isFinite(Number(scale))) return;
    this.roomScale = clamp(Number(scale), 0, 1.6);
    this.updateBusColor(true);
  };

  PocketDrumEngine.prototype.applyVoiceMix = function (smooth) {
    if (!this.voiceStrips || !this.ctx) return;
    var now = this.ctx.currentTime;
    var tau = smooth ? 0.025 : 0.002;
    var lanes = ["kick", "snare", "hat", "rim"];
    for (var i = 0; i < lanes.length; i += 1) {
      var ln = lanes[i];
      var strip = this.voiceStrips[ln];
      if (!strip || !strip.input) continue;
      var g = this.voiceMutes[ln] ? 0 : clamp(this.voiceGains[ln], 0, 1.5);
      if (smooth) strip.input.gain.setTargetAtTime(g, now, tau);
      else strip.input.gain.setValueAtTime(g, now);
    }
    if (this.voiceStrips.tom && this.voiceStrips.tom.input) {
      var tg = this.voiceMutes.snare ? 0 : clamp(this.voiceGains.snare, 0, 1.5);
      if (smooth) this.voiceStrips.tom.input.gain.setTargetAtTime(tg, now, tau);
      else this.voiceStrips.tom.input.gain.setValueAtTime(tg, now);
    }
    if (this.voiceStrips.crash && this.voiceStrips.crash.input) {
      var cg = this.voiceMutes.hat ? 0 : clamp(this.voiceGains.hat, 0, 1.5);
      if (smooth) this.voiceStrips.crash.input.gain.setTargetAtTime(cg, now, tau);
      else this.voiceStrips.crash.input.gain.setValueAtTime(cg, now);
    }
  };

  PocketDrumEngine.prototype.setVoiceGain = function (lane, val) {
    if (!Object.prototype.hasOwnProperty.call(this.voiceGains, lane)) return;
    if (!isFinite(Number(val))) return;
    this.voiceGains[lane] = clamp(Number(val), 0, 1.5);
    this.applyVoiceMix(true);
  };

  PocketDrumEngine.prototype.setVoiceMute = function (lane, muted) {
    if (!Object.prototype.hasOwnProperty.call(this.voiceMutes, lane)) return;
    this.voiceMutes[lane] = Boolean(muted);
    this.applyVoiceMix(true);
  };

  /* Stereo offline render (bars + 1.1s reverb tail) with full 25-sample hybrid kit for .WAV export */
  PocketDrumEngine.prototype.renderOfflineLoop = function (bars) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var g = this.groove;
    if (!OAC || !g) return Promise.resolve(null);
    var nBars = Math.max(1, Math.min(8, bars || 2));
    var sr = 44100;
    var stepSec = this.getStepDurationSec();
    var barSec = stepSec * (g.steps || 16);
    var totalSec = nBars * barSec + 1.1;
    var offCtx = new OAC(2, Math.ceil(totalSec * sr), sr);
    var temp = new PocketDrumEngine();
    temp.userVolume = this.userVolume;
    temp.outputHighpassHz = this.outputHighpassHz;
    temp.setStrictGrid(this.strictGrid);
    temp.kit = KIT_MASTER[this.kit] ? this.kit : (KIT_MASTER["modern-pop"] ? "modern-pop" : "cajon");
    temp.ensureContext(offCtx);
    temp.setGroove(g);
    temp.setBpm(this.exactBpm || this.bpm, { foldOctave: false });
    temp.setKit(this.kit);
    temp.setSection(this.section);
    temp.setTopperMode(this.topperMode);
    temp.setAutoFill(false);
    temp.setDynamicsScale(this.dynamicsScale);
    temp.setSwing(this.userSwing);
    temp.setRoomAmount(this.roomScale);
    temp.voiceGains = Object.assign({}, this.voiceGains);
    temp.voiceMutes = Object.assign({}, this.voiceMutes);
    temp.stepOverrides = Object.assign({}, this.stepOverrides);
    if (temp.master) temp.master.gain.setValueAtTime(0.90 * temp.userVolume, 0);
    temp.applyVoiceMix(false);
    temp.updateBusColor(false);
    var loadP = (temp.sampleBank && typeof temp.sampleBank.preloadInto === "function")
      ? temp.sampleBank.preloadInto(offCtx).catch(function () { return 0; })
      : Promise.resolve(0);
    return loadP.then(function () {
      temp.nextNoteTime = 0.02;
      temp.currentStep = 0;
      temp.barCount = 0;
      var totalSteps = nBars * (g.steps || 16);
      for (var i = 0; i < totalSteps; i += 1) {
        temp.scheduleStep(temp.currentStep, temp.nextNoteTime);
        temp.advanceStep();
      }
      var renderRes = offCtx.startRendering();
      if (renderRes && typeof renderRes.then === "function") return renderRes;
      return new Promise(function (resolve, reject) {
        offCtx.oncomplete = function (ev) { resolve(ev && ev.renderedBuffer ? ev.renderedBuffer : null); };
        offCtx.onerror = function (err) { reject(err); };
      });
    });
  };

  global.PocketDrumEngine = PocketDrumEngine;
})(typeof window !== "undefined" ? window : globalThis);
