/* ============================================================================
 * PocketExport — Jam Recorder + Take Preview, GM MIDI (.mid) & WAV Export (v30.0)
 * ============================================================================
 * 100% client-side, zero dependencies, strict CSP safe:
 *   1) Jam Recorder + In-Page Take Preview Bar (#rec-preview-bar):
 *      - Taps engine.master + optional backing track + padded raw mic (never
 *        4.5x-18x preamp!) with dynamic mid-recording node attachment.
 *      - Safari audio/mp4 compatible (omits 250ms timeslice), re-entrancy safe
 *        (`isStartingRec` + closure-checked `onstop` + `onerror`).
 *      - Opens compact Take Preview bar on stop: Play/Pause, Download (60s URL),
 *        Re-record, and Discard (immediate URL.revokeObjectURL).
 *   2) Standard MIDI File Type 0 (GM Channel 10):
 *      - Meter-exact tempo math (`quarterBpm = bpm * (barQuarters / bpb)`) so
 *        6/8 and 7/8 export at exact DAW playback speed!
 *      - Honors 4-lane voiceMutes/voiceGains & emits GM 46 Open Hi-Hat on bar-end.
 *   3) Offline Hybrid Stereo WAV Export:
 *      - Renders 2 crisp bars + 1.1s reverb tail with all 25 CC0 studio samples.
 * ============================================================================ */
(function (global) {
  "use strict";

  var PPQ = 480;
  var GM_NOTE = { kick: 36, snare: 38, hat: 42, hatOpen: 46, rim: 37, tom: 45, crash: 49 };

  function pushU16(arr, v) { arr.push((v >> 8) & 255, v & 255); }
  function pushU32(arr, v) { arr.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
  function pushStr(arr, s) { for (var i = 0; i < s.length; i += 1) arr.push(s.charCodeAt(i) & 127); }
  function pushVlq(arr, v) {
    var val = Math.max(0, Math.round(v));
    var bytes = [val & 0x7f];
    while ((val >>= 7) > 0) bytes.unshift((val & 0x7f) | 0x80);
    for (var i = 0; i < bytes.length; i += 1) arr.push(bytes[i]);
  }

  function parseMeter(meterStr, steps, bpb) {
    var m = /^(\d+)\/(\d+)$/.exec(String(meterStr || ""));
    if (m) return { num: parseInt(m[1], 10), den: parseInt(m[2], 10) };
    return { num: bpb || 4, den: steps === 14 ? 8 : 4 };
  }

  /* Compute exact MIDI tick offsets for each step inside one bar */
  function buildBarStepTicks(groove, swingOverride) {
    var steps = groove.steps || 16;
    var bpb = groove.beatsPerBar || 4;
    var meter = parseMeter(groove.meter, steps, bpb);
    var barQuarters = meter.num * (4 / meter.den);
    var baseStepTicks = (barQuarters * PPQ) / steps;
    var swing = (typeof swingOverride === "number" && isFinite(swingOverride)) ? swingOverride : (groove.swing || 0);
    var ticks = [];
    var acc = 0;
    for (var s = 0; s < steps; s += 1) {
      ticks.push(Math.round(acc));
      var dur = baseStepTicks;
      if (swing > 0 && (steps === 16 || steps === 20)) {
        if (groove.swingMode === "16th") {
          dur = (s % 2 === 0) ? baseStepTicks * (1 + swing * 0.55) : baseStepTicks * (1 - swing * 0.55);
        } else {
          var pos = s % 4;
          dur = (pos === 0 || pos === 1) ? baseStepTicks * (1 + swing * 0.5) : baseStepTicks * (1 - swing * 0.5);
        }
      }
      acc += dur;
    }
    return { ticks: ticks, barTicks: Math.round(barQuarters * PPQ), barQuarters: barQuarters };
  }

  function buildMidiBytes(engine, groove) {
    var g = groove || engine.groove;
    if (!g) return new Uint8Array(0);
    var bpm = Math.max(40, Math.min(220, engine.exactBpm || engine.bpm || 96));
    var steps = g.steps || 16;
    var bpb = g.beatsPerBar || (steps === 12 ? 3 : 4);
    var meter = parseMeter(g.meter, steps, bpb);
    var denPow = Math.max(0, Math.round(Math.log(meter.den) / Math.LN2));
    var layout = buildBarStepTicks(g, engine.userSwing);

    /* Convert PocketDrumEngine beat-based BPM into standard MIDI quarter-note BPM (P1-2 fix: exact 6/8 & 7/8 speed!) */
    var quarterBpm = bpm * (layout.barQuarters / Math.max(1, bpb));
    var usPerQuarter = Math.round(60000000 / Math.max(20, quarterBpm));

    var mutes = engine.voiceMutes || {};
    var gains = engine.voiceGains || {};
    function laneGain(ln) {
      if (mutes[ln]) return 0;
      var gv = gains[ln];
      return (typeof gv === "number" && isFinite(gv)) ? Math.max(0, Math.min(1.5, gv)) : 1.0;
    }

    var events = [];
    function addMeta(tick, bytes) { events.push({ tick: tick, order: 0, bytes: bytes }); }
    function addNote(tick, note, vel, dur) {
      var v = Math.max(1, Math.min(127, Math.round(Math.min(1.0, vel) * 127)));
      events.push({ tick: tick, order: 1, bytes: [0x99, note & 127, v] });
      events.push({ tick: tick + Math.max(20, dur), order: 2, bytes: [0x89, note & 127, 0] });
    }

    var title = "Pocket Drummer - " + (g.id || "groove");
    var titleBytes = [0xff, 0x03, title.length];
    pushStr(titleBytes, title);
    addMeta(0, titleBytes);
    addMeta(0, [0xff, 0x51, 0x03, (usPerQuarter >> 16) & 255, (usPerQuarter >> 8) & 255, usPerQuarter & 255]);
    addMeta(0, [0xff, 0x58, 0x04, meter.num & 255, denPow & 255, 24, 8]);

    var sections = ["verse", "verse", "verse", "verse", "chorus", "chorus", "chorus", "chorus"];
    var lanes = ["kick", "snare", "hat", "rim"];
    for (var b = 0; b < sections.length; b += 1) {
      var isFillBar = (b === 3 || b === 7);
      var secKey = sections[b];
      var barBase = b * layout.barTicks;
      var crashScale = laneGain("hat");
      if (b === 4 && crashScale > 0.01) addNote(barBase, GM_NOTE.crash, 0.72 * crashScale, 180);
      for (var s = 0; s < steps; s += 1) {
        var useFill = isFillBar && s >= Math.floor(steps / 2);
        var activeKey = useFill ? "fill" : secKey;
        var t = barBase + layout.ticks[s];
        var isBarEndOpen = (secKey === "chorus" && !useFill && (s === steps - 2 || s === steps - 1));
        for (var li = 0; li < lanes.length; li += 1) {
          var ln = lanes[li];
          var lg = laneGain(ln);
          if (lg <= 0.01) continue;
          var vel = engine.getEffectiveStepVel(g, activeKey, ln, s) * lg;
          if (engine.topperMode && (ln === "kick" || ln === "snare")) vel = 0;
          if (vel > 0.01) {
            var note = (ln === "hat" && isBarEndOpen) ? GM_NOTE.hatOpen : GM_NOTE[ln];
            addNote(t, note, vel, (ln === "hat" && isBarEndOpen) ? 160 : 80);
          }
        }
        var tomScale = laneGain("snare");
        if (useFill && tomScale > 0.01 && g.fill && g.fill.tom && g.fill.tom[s] > 0.01 && !engine.topperMode) {
          addNote(t, GM_NOTE.tom, g.fill.tom[s] * tomScale, 90);
        }
      }
    }
    var endTick = sections.length * layout.barTicks;
    if (laneGain("hat") > 0.01) addNote(endTick, GM_NOTE.crash, 0.80 * laneGain("hat"), 240);
    if (!engine.topperMode && laneGain("kick") > 0.01) addNote(endTick, GM_NOTE.kick, 0.90 * laneGain("kick"), 120);
    addMeta(endTick + 240, [0xff, 0x2f, 0x00]);

    events.sort(function (a, b2) { return (a.tick - b2.tick) || (a.order - b2.order); });

    var track = [];
    var prevTick = 0;
    for (var ei = 0; ei < events.length; ei += 1) {
      pushVlq(track, events[ei].tick - prevTick);
      prevTick = events[ei].tick;
      for (var bi = 0; bi < events[ei].bytes.length; bi += 1) track.push(events[ei].bytes[bi]);
    }

    var file = [];
    pushStr(file, "MThd"); pushU32(file, 6); pushU16(file, 0); pushU16(file, 1); pushU16(file, PPQ);
    pushStr(file, "MTrk"); pushU32(file, track.length);
    var out = new Uint8Array(file.length + track.length);
    out.set(file, 0);
    out.set(track, file.length);
    return out;
  }

  function encodeWavStereo(audioBuffer) {
    var sr = audioBuffer.sampleRate;
    var n = audioBuffer.length;
    var chL = audioBuffer.getChannelData(0);
    var chR = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : chL;
    var dataBytes = n * 4;
    var ab = new ArrayBuffer(44 + dataBytes);
    var dv = new DataView(ab);
    function ws(off, str) { for (var i = 0; i < str.length; i += 1) dv.setUint8(off + i, str.charCodeAt(i)); }
    ws(0, "RIFF"); dv.setUint32(4, 36 + dataBytes, true); ws(8, "WAVE");
    ws(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
    dv.setUint16(22, 2, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 4, true);
    dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
    ws(36, "data"); dv.setUint32(40, dataBytes, true);
    var pos = 44;
    for (var i = 0; i < n; i += 1) {
      var l = Math.max(-1, Math.min(1, chL[i]));
      var r = Math.max(-1, Math.min(1, chR[i]));
      dv.setInt16(pos, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      dv.setInt16(pos + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      pos += 4;
    }
    return new Blob([ab], { type: "audio/wav" });
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    /* 60s lifetime so iOS Safari's "Do you want to download?" sheet never sees a revoked URL */
    window.setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 60000);
  }

  function fmtSec(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
  }

  function create(deps) {
    var engine = deps.engine;
    var getGroove = deps.getGroove;
    var getRawMicNode = deps.getRawMicNode || deps.getMicNode;
    var getBackingNode = deps.getBackingNode;
    var isSpeakerAec = deps.isSpeakerAec;
    var getLang = deps.getLang;
    var t = deps.t;
    var setStatus = deps.setStatus;

    var recorder = null;
    var mixDest = null;
    var recMicPad = null;
    var tappedNodes = [];
    var isRecording = false;
    var isStartingRec = false;
    var recStartMs = 0;
    var recTimerId = 0;

    /* In-page Take Preview state */
    var lastTake = null; /* { blob, url, filename, durationSec } */
    var previewAudio = null;
    var previewPlaying = false;

    function updateRecUI() {
      var btn = document.getElementById("btn-record");
      var lbl = document.getElementById("record-label");
      if (btn) {
        btn.classList.toggle("is-recording", isRecording);
        btn.setAttribute("aria-pressed", isRecording ? "true" : "false");
      }
      if (lbl) {
        if (isRecording) {
          var elapsed = Math.floor((Date.now() - recStartMs) / 1000);
          lbl.textContent = fmtSec(elapsed);
        } else {
          lbl.textContent = t("recordBtn");
        }
      }
      updatePreviewUI();
    }

    function updatePreviewUI() {
      var bar = document.getElementById("rec-preview-bar");
      if (!bar) return;
      bar.hidden = !lastTake;
      if (!lastTake) return;
      var playBtn = document.getElementById("btn-rec-play");
      var metaEl = document.getElementById("rec-preview-meta");
      var dlBtn = document.getElementById("btn-rec-dl");
      var reBtn = document.getElementById("btn-rec-redo");
      var isEn = getLang() === "en";
      if (playBtn) {
        playBtn.classList.toggle("is-active", previewPlaying);
        playBtn.setAttribute("aria-pressed", previewPlaying ? "true" : "false");
        playBtn.textContent = previewPlaying
          ? (isEn ? "■ Stop" : "■ 停止")
          : (isEn ? ("▶ Preview " + fmtSec(lastTake.durationSec)) : ("▶ 試聽 " + fmtSec(lastTake.durationSec)));
      }
      if (metaEl) metaEl.textContent = lastTake.filename;
      if (dlBtn) dlBtn.textContent = isEn ? "Download" : "下載";
      if (reBtn) reBtn.textContent = isEn ? "Re-rec" : "重錄";
    }

    function stopPreview() {
      if (previewAudio) {
        try { previewAudio.pause(); previewAudio.currentTime = 0; } catch (_) {}
      }
      previewPlaying = false;
      updatePreviewUI();
    }

    function discardTake() {
      stopPreview();
      if (previewAudio) {
        try { previewAudio.removeAttribute("src"); previewAudio.load(); } catch (_) {}
      }
      if (lastTake && lastTake.url) {
        try { URL.revokeObjectURL(lastTake.url); } catch (_) {}
      }
      lastTake = null;
      updatePreviewUI();
    }

    function togglePreviewPlay() {
      if (!lastTake || !lastTake.url) return;
      if (previewPlaying) {
        stopPreview();
        return;
      }
      if (!previewAudio) {
        previewAudio = document.createElement("audio");
        previewAudio.addEventListener("ended", function () {
          previewPlaying = false;
          updatePreviewUI();
        });
      }
      if (previewAudio.getAttribute("src") !== lastTake.url) {
        previewAudio.src = lastTake.url;
      }
      previewAudio.currentTime = 0;
      previewPlaying = true;
      updatePreviewUI();
      var p = previewAudio.play();
      if (p && typeof p.catch === "function") {
        p.catch(function () {
          previewPlaying = false;
          updatePreviewUI();
        });
      }
    }

    function detachTaps(targetDest, nodesList, padNode) {
      var dest = targetDest || mixDest;
      var list = nodesList || tappedNodes;
      var pad = padNode || recMicPad;
      if (dest && list) {
        for (var i = 0; i < list.length; i += 1) {
          try { list[i].disconnect(dest); } catch (_) {}
        }
      }
      if (pad) {
        try { pad.disconnect(); } catch (_) {}
      }
      if (!targetDest || targetDest === mixDest) {
        tappedNodes = [];
        mixDest = null;
        recMicPad = null;
      }
    }

    /* Allows app.js to tap a mic or backing node started mid-recording! */
    function attachExtraNode(node, isMic) {
      if (!isRecording || !mixDest || !node || !engine || !engine.ctx) return;
      if (isMic) {
        try {
          if (!recMicPad) {
            recMicPad = engine.ctx.createGain();
            recMicPad.gain.value = (isSpeakerAec && isSpeakerAec()) ? 0.08 : 0.55;
            recMicPad.connect(mixDest);
          }
          node.connect(recMicPad);
          tappedNodes.push(node);
        } catch (_) {}
        return;
      }
      if (tappedNodes.indexOf(node) === -1) {
        try {
          node.connect(mixDest);
          tappedNodes.push(node);
        } catch (_) {}
      }
    }

    function startRecording() {
      if (isRecording || isStartingRec) return Promise.resolve(false);
      if (typeof MediaRecorder !== "function") {
        setStatus(t("statusRecUnsupported"));
        return Promise.resolve(false);
      }
      stopPreview();
      isStartingRec = true;
      return engine.ensureContext().then(function () {
        if (!isStartingRec) return false;
        var ctx = engine.ctx;
        if (!ctx || typeof ctx.createMediaStreamDestination !== "function") {
          isStartingRec = false;
          setStatus(t("statusRecUnsupported"));
          return false;
        }
        var myDest = ctx.createMediaStreamDestination();
        var myNodes = [];
        var myPad = null;
        if (engine.master) {
          engine.master.connect(myDest);
          myNodes.push(engine.master);
        }
        var bNode = getBackingNode ? getBackingNode() : null;
        if (bNode) {
          try { bNode.connect(myDest); myNodes.push(bNode); } catch (_) {}
        }
        /* Tap raw micSource with safe unity/pad gain (0.55 on headphones, 0.08 on speakers to avoid 4.5x echo clipping!) */
        var mNode = getRawMicNode ? getRawMicNode() : null;
        if (mNode) {
          try {
            myPad = ctx.createGain();
            myPad.gain.value = (isSpeakerAec && isSpeakerAec()) ? 0.08 : 0.55;
            mNode.connect(myPad);
            myPad.connect(myDest);
            myNodes.push(mNode);
          } catch (_) {}
        }

        var mimes = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
        var chosen = "";
        for (var i = 0; i < mimes.length; i += 1) {
          if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mimes[i])) {
            chosen = mimes[i];
            break;
          }
        }
        var myChunks = [];
        var myRec = chosen
          ? new MediaRecorder(myDest.stream, { mimeType: chosen })
          : new MediaRecorder(myDest.stream);

        mixDest = myDest;
        tappedNodes = myNodes;
        recMicPad = myPad;
        recorder = myRec;

        var startTs = Date.now();
        myRec.ondataavailable = function (ev) {
          if (ev.data && ev.data.size > 0) myChunks.push(ev.data);
        };
        myRec.onerror = function () {
          detachTaps(myDest, myNodes, myPad);
          if (recorder === myRec) {
            isRecording = false;
            isStartingRec = false;
            if (recTimerId) { window.clearInterval(recTimerId); recTimerId = 0; }
            recorder = null;
            updateRecUI();
            setStatus(t("statusRecUnsupported"));
          }
        };
        myRec.onstop = function () {
          var mime = chosen || (myChunks[0] && myChunks[0].type) || "audio/webm";
          var ext = mime.indexOf("mp4") !== -1 ? "m4a" : (mime.indexOf("ogg") !== -1 ? "ogg" : "webm");
          var blob = new Blob(myChunks, { type: mime });
          var g = getGroove();
          var fname = "pocket-drummer-" + (g ? g.id : "jam") + "-" + engine.bpm + "bpm." + ext;
          var durSec = Math.max(1, Math.round((Date.now() - startTs) / 1000));
          detachTaps(myDest, myNodes, myPad);
          if (recorder === myRec) recorder = null;
          if (blob.size > 0) {
            discardTake();
            lastTake = {
              blob: blob,
              url: URL.createObjectURL(blob),
              filename: fname,
              durationSec: durSec
            };
            updatePreviewUI();
            setStatus(t("statusRecReady", { sec: fmtSec(durSec) }));
          }
        };

        /* Safari audio/mp4 produces corrupt fragments with timeslice; omit timeslice for mp4! */
        if (chosen && chosen.indexOf("mp4") !== -1) {
          myRec.start();
        } else {
          myRec.start(250);
        }
        isStartingRec = false;
        isRecording = true;
        recStartMs = startTs;
        updateRecUI();
        recTimerId = window.setInterval(updateRecUI, 500);
        setStatus(t("statusRecStarted"));
        return true;
      }).catch(function () {
        isStartingRec = false;
        detachTaps();
        setStatus(t("statusRecUnsupported"));
        return false;
      });
    }

    function stopRecording() {
      isStartingRec = false;
      if (!isRecording) return;
      isRecording = false;
      if (recTimerId) { window.clearInterval(recTimerId); recTimerId = 0; }
      updateRecUI();
      if (recorder && recorder.state !== "inactive") {
        try { recorder.stop(); } catch (_) { detachTaps(); recorder = null; }
      } else {
        detachTaps();
      }
    }

    function exportMidi() {
      var g = getGroove() || engine.groove;
      if (!g) return null;
      var bytes = buildMidiBytes(engine, g);
      var blob = new Blob([bytes], { type: "audio/midi" });
      var fname = "pocket-drummer-" + g.id + "-" + engine.bpm + "bpm.mid";
      triggerDownload(blob, fname);
      setStatus(t("statusMidiExported", { name: fname }));
      return bytes;
    }

    function exportWav(bars) {
      var g = getGroove() || engine.groove;
      if (!g || typeof engine.renderOfflineLoop !== "function") return Promise.resolve(null);
      var nBars = bars || 2;
      setStatus(t("statusWavRendering"));
      return engine.renderOfflineLoop(nBars).then(function (rendered) {
        if (!rendered) return null;
        var blob = encodeWavStereo(rendered);
        var fname = "pocket-drummer-" + g.id + "-" + engine.bpm + "bpm-" + nBars + "bars.wav";
        triggerDownload(blob, fname);
        setStatus(t("statusWavExported", { name: fname }));
        return blob;
      }).catch(function () {
        setStatus(getLang() === "en" ? "WAV render failed on this browser." : "此瀏覽器無法匯出 WAV。");
        return null;
      });
    }

    function bindUI() {
      var recBtn = document.getElementById("btn-record");
      if (recBtn) {
        recBtn.addEventListener("click", function () {
          if (isRecording) stopRecording();
          else startRecording();
        });
      }
      var playBtn = document.getElementById("btn-rec-play");
      if (playBtn) playBtn.addEventListener("click", togglePreviewPlay);
      var dlBtn = document.getElementById("btn-rec-dl");
      if (dlBtn) {
        dlBtn.addEventListener("click", function () {
          if (!lastTake) return;
          triggerDownload(lastTake.blob, lastTake.filename);
          setStatus(t("statusRecSaved", { name: lastTake.filename }));
        });
      }
      var reBtn = document.getElementById("btn-rec-redo");
      if (reBtn) {
        reBtn.addEventListener("click", function () {
          discardTake();
          startRecording();
        });
      }
      var clearBtn = document.getElementById("btn-rec-discard");
      if (clearBtn) clearBtn.addEventListener("click", discardTake);

      var midiBtn = document.getElementById("btn-export-midi");
      if (midiBtn) midiBtn.addEventListener("click", exportMidi);
      var wavBtn = document.getElementById("btn-export-wav");
      if (wavBtn) wavBtn.addEventListener("click", function () { exportWav(2); });
    }

    return {
      bindUI: bindUI,
      startRecording: startRecording,
      stopRecording: stopRecording,
      attachExtraNode: attachExtraNode,
      stopPreview: stopPreview,
      discardTake: discardTake,
      hasTake: function () { return Boolean(lastTake); },
      exportMidi: exportMidi,
      exportWav: exportWav,
      updateRecUI: updateRecUI,
      isRecording: function () { return isRecording; }
    };
  }

  global.PocketExport = {
    create: create,
    buildMidiBytes: buildMidiBytes,
    encodeWavStereo: encodeWavStereo
  };
})(typeof window !== "undefined" ? window : globalThis);
