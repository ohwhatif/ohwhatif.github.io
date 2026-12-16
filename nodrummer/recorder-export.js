/* ============================================================================
 * PocketExport — Jam Recorder, Standard MIDI (.mid) & WAV Loop Export (v29.0)
 * ============================================================================
 * 100% client-side, zero dependencies, strict CSP safe:
 *   1) Jam Recorder: MediaRecorder tapping engine.master + optional backing
 *      track + optional live mic into a single downloadable WebM/Ogg/MP4 clip.
 *   2) MIDI Export: Pure Standard MIDI File Type 0 (GM Drum Channel 10) for
 *      the active groove (Verse 4 bars + Chorus 4 bars) honoring BPM, meter,
 *      swing, topper mode, and 4-level custom step overrides.
 *   3) WAV Export: Renders 2 crisp stereo bars + 1.2s reverb tail via
 *      OfflineAudioContext into 16-bit PCM WAV.
 * ============================================================================ */
(function (global) {
  "use strict";

  var PPQ = 480;
  var GM_NOTE = { kick: 36, snare: 38, hat: 42, rim: 37, tom: 45, crash: 49 };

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
    /* Quarter-note length of the entire bar in ticks */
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
    return { ticks: ticks, barTicks: Math.round(barQuarters * PPQ) };
  }

  function buildMidiBytes(engine, groove) {
    var g = groove || engine.groove;
    if (!g) return new Uint8Array(0);
    var bpm = Math.max(40, Math.min(220, engine.exactBpm || engine.bpm || 96));
    var usPerQuarter = Math.round(60000000 / bpm);
    var steps = g.steps || 16;
    var bpb = g.beatsPerBar || 4;
    var meter = parseMeter(g.meter, steps, bpb);
    var denPow = Math.max(0, Math.round(Math.log(meter.den) / Math.LN2));
    var layout = buildBarStepTicks(g, engine.userSwing);

    var events = [];
    function addMeta(tick, bytes) { events.push({ tick: tick, order: 0, bytes: bytes }); }
    function addNote(tick, note, vel, dur) {
      var v = Math.max(1, Math.min(127, Math.round(vel * 127)));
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
      if (b === 4) addNote(barBase, GM_NOTE.crash, 0.72, 180);
      for (var s = 0; s < steps; s += 1) {
        var useFill = isFillBar && s >= Math.floor(steps / 2);
        var activeKey = useFill ? "fill" : secKey;
        var t = barBase + layout.ticks[s];
        for (var li = 0; li < lanes.length; li += 1) {
          var ln = lanes[li];
          var vel = engine.getEffectiveStepVel(g, activeKey, ln, s);
          if (engine.topperMode && (ln === "kick" || ln === "snare")) vel = 0;
          if (vel > 0.01) addNote(t, GM_NOTE[ln], vel, 80);
        }
        if (useFill && g.fill && g.fill.tom && g.fill.tom[s] > 0.01 && !engine.topperMode) {
          addNote(t, GM_NOTE.tom, g.fill.tom[s], 90);
        }
      }
    }
    var endTick = sections.length * layout.barTicks;
    addNote(endTick, GM_NOTE.crash, 0.80, 240);
    if (!engine.topperMode) addNote(endTick, GM_NOTE.kick, 0.90, 120);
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
    window.setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 6000);
  }

  function fmtSec(sec) {
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function create(deps) {
    var engine = deps.engine;
    var getGroove = deps.getGroove;
    var getMicNode = deps.getMicNode;
    var getBackingNode = deps.getBackingNode;
    var getLang = deps.getLang;
    var t = deps.t;
    var setStatus = deps.setStatus;

    var recorder = null;
    var mixDest = null;
    var tappedNodes = [];
    var chunks = [];
    var isRecording = false;
    var recStartMs = 0;
    var recTimerId = 0;

    function updateRecUI() {
      var btn = document.getElementById("btn-record");
      var lbl = document.getElementById("record-label");
      if (!btn) return;
      btn.classList.toggle("is-recording", isRecording);
      btn.setAttribute("aria-pressed", isRecording ? "true" : "false");
      if (lbl) {
        if (isRecording) {
          var elapsed = Math.floor((Date.now() - recStartMs) / 1000);
          lbl.textContent = fmtSec(elapsed);
        } else {
          lbl.textContent = t("recordBtn");
        }
      }
    }

    function detachTaps() {
      if (mixDest) {
        for (var i = 0; i < tappedNodes.length; i += 1) {
          try { tappedNodes[i].disconnect(mixDest); } catch (_) {}
        }
      }
      tappedNodes = [];
      mixDest = null;
    }

    function startRecording() {
      if (typeof MediaRecorder !== "function") {
        setStatus(t("statusRecUnsupported"));
        return Promise.resolve(false);
      }
      return engine.ensureContext().then(function () {
        var ctx = engine.ctx;
        if (!ctx || typeof ctx.createMediaStreamDestination !== "function") {
          setStatus(t("statusRecUnsupported"));
          return false;
        }
        mixDest = ctx.createMediaStreamDestination();
        tappedNodes = [];
        if (engine.master) {
          engine.master.connect(mixDest);
          tappedNodes.push(engine.master);
        }
        var bNode = getBackingNode ? getBackingNode() : null;
        if (bNode) {
          try { bNode.connect(mixDest); tappedNodes.push(bNode); } catch (_) {}
        }
        var mNode = getMicNode ? getMicNode() : null;
        if (mNode) {
          try { mNode.connect(mixDest); tappedNodes.push(mNode); } catch (_) {}
        }

        var mimes = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
        var chosen = "";
        for (var i = 0; i < mimes.length; i += 1) {
          if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mimes[i])) {
            chosen = mimes[i];
            break;
          }
        }
        chunks = [];
        recorder = chosen
          ? new MediaRecorder(mixDest.stream, { mimeType: chosen })
          : new MediaRecorder(mixDest.stream);
        recorder.ondataavailable = function (ev) {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = function () {
          var mime = chosen || (chunks[0] && chunks[0].type) || "audio/webm";
          var ext = mime.indexOf("mp4") !== -1 ? "m4a" : (mime.indexOf("ogg") !== -1 ? "ogg" : "webm");
          var blob = new Blob(chunks, { type: mime });
          var g = getGroove();
          var fname = "pocket-drummer-" + (g ? g.id : "jam") + "-" + engine.bpm + "bpm." + ext;
          detachTaps();
          if (blob.size > 0) {
            triggerDownload(blob, fname);
            setStatus(t("statusRecSaved", { name: fname }));
          }
          recorder = null;
          chunks = [];
        };
        recorder.start(250);
        isRecording = true;
        recStartMs = Date.now();
        updateRecUI();
        recTimerId = window.setInterval(updateRecUI, 500);
        setStatus(t("statusRecStarted"));
        return true;
      }).catch(function () {
        detachTaps();
        setStatus(t("statusRecUnsupported"));
        return false;
      });
    }

    function stopRecording() {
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
      var midiBtn = document.getElementById("btn-export-midi");
      if (midiBtn) midiBtn.addEventListener("click", exportMidi);
      var wavBtn = document.getElementById("btn-export-wav");
      if (wavBtn) wavBtn.addEventListener("click", function () { exportWav(2); });
    }

    return {
      bindUI: bindUI,
      startRecording: startRecording,
      stopRecording: stopRecording,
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
