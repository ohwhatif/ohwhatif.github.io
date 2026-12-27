/* ============================================================================
 * PocketPitchRunner v37.0 — Pure-JS Zero-GC YIN Pitch Engine, Rush Mode & PIP
 * ============================================================================
 * Exports:
 *   - window.PocketPitchYIN    (also module.exports.PocketPitchYIN in Node.js)
 *   - window.PocketPitchRunner (also module.exports.PocketPitchRunner in Node.js)
 *
 * Engineering invariants (v36 P0/P1 & v37 Rush / Song / Camera / Telemetry):
 *   - Zero external dependencies, strict CSP safe (zero inline styles, zero eval)
 *   - Zero canvas blur filters (layered gradients & concentric rings for 60fps)
 *   - Zero per-frame typed-array or particle allocation in steady-state loops
 *   - P0-1: Mic constraints disable WebRTC EC/NS/AGC so sustained singing holds
 *   - P0-2: Strict ascending-tau first-valley YIN (<0.15) with guarded 2*tau
 *           subharmonic rescue (prevents soprano/whistle octave drops & rescues
 *           weak-fundamental male bass)
 *   - P0-3: Sample-rate adaptive buffer: sr>60k->4096, sr<=24k->1024, else 2048
 *   - P0-4: Guide tone ducking strictly within [prevGateEnd+0.02, nextStart-0.14]
 *           in survival mode, plus acoustic chime gate in rush mode
 *   - P1-5: Speaker-safe mode applies engine.setOutputHighpass(190) + dry hits
 *           + engine.getMeterRms() double-talk protection; headphone mode unlocks
 *           full-range modern groove accompaniment
 *   - P1-6: Safe tonicMidi range 43..69 (G2..A4), LPF 1600 Hz, YIN fMax 1150 Hz
 *   - P1-7: Framerate-independent dt-normalized median/EMA (60Hz & 120Hz parity)
 *           + 180ms vibrato-center forgiveness window
 *   - P1-8: WebView UA detection includes Threads (Barcelona), LINE, IG, TikTok
 *   - P1-9: 0ms synchronous MediaStreamTrack.stop() on deactivate/visibilitychange
 *           for both microphone and optional on-device camera PIP
 * ============================================================================ */
(function (global) {
  "use strict";

  /* --------------------------------------------------------------------------
   * 1. CONSTANTS, MUSIC MATH, 7-COLOR SOLFEGE PALETTE & ENVIRONMENT HELPERS
   * -------------------------------------------------------------------------- */

  var NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  var SOLFEGE_MAP = {
    "-4": "Sol#-", "-3": "La-", "-2": "Si♭-", "-1": "Si-",
    "0": "Do", "1": "Do#", "2": "Re", "3": "Mi♭", "4": "Mi",
    "5": "Fa", "6": "Fa#", "7": "Sol", "8": "Sol#", "9": "La",
    "10": "Si♭", "11": "Si", "12": "Do+"
  };

  /* 7 Solfege Wall Colors (Do Re Mi Fa Sol La Si) — high-contrast across all 5 themes */
  var SOLFEGE_COLORS = [
    { degree: 0, label: "Do",  hex: "#FF5A5F", glow: "#FF9B9E", dark: "#6B191E" },
    { degree: 1, label: "Re",  hex: "#FF9F38", glow: "#FFD093", dark: "#6E3A08" },
    { degree: 2, label: "Mi",  hex: "#F2D03B", glow: "#FAF0A5", dark: "#615006" },
    { degree: 3, label: "Fa",  hex: "#39D98A", glow: "#9DF4C9", dark: "#0D5432" },
    { degree: 4, label: "Sol", hex: "#38BDF8", glow: "#A2E3FE", dark: "#0C4866" },
    { degree: 5, label: "La",  hex: "#6E8BFF", glow: "#B8C7FF", dark: "#1F2F73" },
    { degree: 6, label: "Si",  hex: "#C97BFF", glow: "#E8C4FF", dark: "#4E1B70" }
  ];

  /* Map chromatic semitone (0..11) -> diatonic solfege color index (0..6) */
  var SEMI_TO_SOLFEGE_IDX = [0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6];

  var RUSH_LOCK_HOLD_SEC = 0.35;       /* ~350ms steady lock-on to break a wall */
  var RUSH_WALL_TRANSITION_SEC = 0.24; /* Smooth slide-in between walls */
  var RUSH_CHIME_DUR_SEC = 0.16;       /* Short low-volume pre-wall guide chime */
  var RUSH_CHIME_TAIL_SEC = 0.11;      /* Acoustic tail gate after chime in speaker mode */
  var PARTICLE_POOL_CAP = 120;         /* Preallocated zero-GC particle pool ceiling */

  var TONIC_MIN_MIDI = 43;       /* G2 (~98.0 Hz)  — P1-6 safe lower bound */
  var TONIC_MAX_MIDI = 69;       /* A4 (440.0 Hz)  — P1-6 safe upper bound (+12 = A5 880Hz) */
  var TONIC_DEFAULT_MIDI = 55;   /* G3 (~196.0 Hz) — comfortable universal midpoint */
  var TONIC_STORAGE_KEY = "pd_pitch_tonic_v1";

  var TONIC_PRESETS = {
    low: 48,   /* C3 (130.8 Hz) */
    mid: 55,   /* G3 (196.0 Hz) */
    high: 60   /* C4 (261.6 Hz) */
  };

  var YIN_F_MIN_HZ = 70;         /* Rejects 60Hz mains hum, covers E2 (82.4 Hz) */
  var YIN_F_MAX_HZ = 1150;       /* P1-6: covers C6 (1046.5 Hz) with headroom */
  var MIC_HPF_HZ = 70;           /* Hardware pre-filter HPF */
  var MIC_LPF_HZ = 1600;         /* P1-6: preserves high vocal harmonics */

  /* P0-1: Preserve sustained vocal fundamentals & avoid Android VOICE_CALL routing */
  var PRIMARY_MIC_CONSTRAINTS = {
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1
    }
  };

  /* Low-resolution front camera constraints (video-only, never collides with mic) */
  var CAM_VIDEO_CONSTRAINTS = {
    video: {
      facingMode: "user",
      width: { ideal: 320 },
      height: { ideal: 240 }
    },
    audio: false
  };

  /* P1-8: In-app WebView regex including Threads (Barcelona) & TikTok */
  var WEBVIEW_UA_RE = /Line\/|Instagram|Barcelona|Threads|FBAN|FBAV|MicroMessenger|BytedanceWebview|Musical_ly|TikTok/i;

  var FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Noto Sans TC", sans-serif';
  var FONT_MONO = 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';

  var THEME_FALLBACKS = {
    calfskin: {
      bg: "#181512", surface: "#25201B", recessed: "#100E0C",
      line: "rgba(245, 240, 230, 0.12)", ink: "#F5F0E6",
      inkMuted: "#BDB2A3", inkFaint: "#A39686",
      accent: "#EA883C", live: "#5CE0AE", rec: "#FF7B6B"
    },
    field808: {
      bg: "#131417", surface: "#1E2025", recessed: "#0C0D10",
      line: "rgba(244, 243, 239, 0.12)", ink: "#F4F3EF",
      inkMuted: "#B0B4BC", inkFaint: "#8C9099",
      accent: "#F25C22", live: "#4AE0A8", rec: "#EB4B34"
    },
    bluenote: {
      bg: "#080D18", surface: "#121B2E", recessed: "#050912",
      line: "rgba(237, 242, 250, 0.13)", ink: "#EDF2FA",
      inkMuted: "#9AACC8", inkFaint: "#788CA8",
      accent: "#E0AC48", live: "#5CE0AE", rec: "#FF7268"
    },
    console: {
      bg: "#070E0C", surface: "#111E19", recessed: "#040908",
      line: "rgba(232, 223, 200, 0.13)", ink: "#E8DFC8",
      inkMuted: "#96AEA4", inkFaint: "#748C82",
      accent: "#E8D5A3", live: "#3FD6A0", rec: "#FF7A6A"
    },
    terracotta: {
      bg: "#110C0A", surface: "#201714", recessed: "#0A0706",
      line: "rgba(245, 236, 224, 0.12)", ink: "#F5ECE0",
      inkMuted: "#BAA698", inkFaint: "#948073",
      accent: "#F58649", live: "#5CE0AE", rec: "#FF7362"
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function log2Compat(x) {
    return Math.log2 ? Math.log2(x) : (Math.log(x) / Math.LN2);
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function freqToMidi(hz) {
    if (!hz || hz <= 0 || !isFinite(hz)) return 0;
    return 69 + 12 * log2Compat(hz / 440);
  }

  function midiToNoteName(midi) {
    var rounded = Math.round(midi);
    var idx = ((rounded % 12) + 12) % 12;
    var oct = Math.floor(rounded / 12) - 1;
    return NOTE_NAMES[idx] + oct;
  }

  function getSolfegeIndex(semi, keyOffset) {
    var rel = Math.round(semi - (keyOffset || 0));
    var pc = ((rel % 12) + 12) % 12;
    return SEMI_TO_SOLFEGE_IDX[pc];
  }

  function getSolfegeColor(semi, keyOffset) {
    return SOLFEGE_COLORS[getSolfegeIndex(semi, keyOffset)] || SOLFEGE_COLORS[0];
  }

  function semiToSolfege(semi, keyOffset) {
    var offset = keyOffset || 0;
    var rel = Math.round(semi - offset);
    if (offset === 0) {
      var key = String(rel);
      if (SOLFEGE_MAP[key]) return SOLFEGE_MAP[key];
    }
    var pc = ((rel % 12) + 12) % 12;
    var base = SOLFEGE_MAP[String(pc)] || "Do";
    if (rel >= 12) return base + "+";
    if (rel < 0) return base + "-";
    return base;
  }

  function foldMidiToTonicRange(midi) {
    var m = midi;
    if (!isFinite(m) || m <= 0) return TONIC_DEFAULT_MIDI;
    while (m > TONIC_MAX_MIDI) m -= 12;
    while (m < TONIC_MIN_MIDI) m += 12;
    return clamp(Math.round(m), TONIC_MIN_MIDI, TONIC_MAX_MIDI);
  }

  /**
   * Octave-agnostic folding: shifts userMidi by an integer multiple of 12 semitones
   * to the octave closest to targetMidi (within [-6, +6] semitones).
   */
  function foldMidiNearTarget(userMidi, targetMidi) {
    if (!isFinite(userMidi) || !isFinite(targetMidi)) return userMidi;
    var octShift = Math.round((targetMidi - userMidi) / 12);
    return userMidi + octShift * 12;
  }

  /**
   * Signed pitch error in cents; when octaveFold is true, wraps modulo 1200 cents
   * into [-600, +600] so any vocal register / octave matches the target pitch class.
   */
  function computePitchErrorCents(userMidi, targetMidi, octaveFold) {
    if (!isFinite(userMidi) || !isFinite(targetMidi)) return 0;
    var eff = octaveFold ? foldMidiNearTarget(userMidi, targetMidi) : userMidi;
    return (eff - targetMidi) * 100;
  }

  function formatSpeedrunMs(ms) {
    var totalMs = Math.max(0, Math.round(ms || 0));
    var totalSec = totalMs / 1000;
    if (totalSec < 60) {
      return totalSec.toFixed(2) + "s";
    }
    var mins = Math.floor(totalSec / 60);
    var rem = totalSec - mins * 60;
    return mins + ":" + (rem < 10 ? "0" : "") + rem.toFixed(2);
  }

  function isInAppWebView(ua) {
    var s = typeof ua === "string"
      ? ua
      : (typeof navigator !== "undefined" && navigator.userAgent ? navigator.userAgent : "");
    return WEBVIEW_UA_RE.test(s);
  }

  function canUseMic() {
    return typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
  }

  function canUseCamera() {
    return typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function");
  }

  function getLocalDateStr(now) {
    var d = now instanceof Date ? now : new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function getBufferSizeForSampleRate(sr) {
    if (sr > 60000) return 4096;
    if (sr <= 24000) return 1024;
    return 2048;
  }

  function readSavedTonic() {
    try {
      if (typeof localStorage !== "undefined") {
        var raw = localStorage.getItem(TONIC_STORAGE_KEY);
        if (raw !== null) {
          var n = Number(raw);
          if (isFinite(n) && n >= TONIC_MIN_MIDI && n <= TONIC_MAX_MIDI) {
            return Math.round(n);
          }
        }
      }
    } catch (_) {}
    return TONIC_DEFAULT_MIDI;
  }

  function writeSavedTonic(midi) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(TONIC_STORAGE_KEY, String(Math.round(midi)));
      }
    } catch (_) {}
  }

  /* --------------------------------------------------------------------------
   * 2. BILINGUAL LEXICON FALLBACK (100% ALIGNED WITH v36_lexicon_bible.md §6.3)
   * -------------------------------------------------------------------------- */

  var FALLBACK_COPY = {
    "zh-Hant": {
      ch_pr_badge_voice: "🎙 人聲認證",
      ch_pr_badge_touch: "👆 觸控試玩",
      ch_pr_start_voice: "開口開始挑戰",
      ch_pr_cal_title: "1 秒鎖定個人基準音",
      ch_pr_cal_prompt: "輕鬆「啊——」或哼 1 秒，以你的舒適音高開局",
      ch_pr_cal_locked: "基準音已鎖定：{note}（{hz} Hz）",
      ch_pr_cal_listening: "收音校正中，請保持穩定發聲…",
      ch_pr_recal: "重測基準音",
      ch_pr_guide_listen: "先聽導音…",
      ch_pr_guide_sing: "開口跟唱！",
      ch_pr_preview: "先聽整句預覽…",
      ch_pr_hud_in_tune: "音準鎖定 ±{c} cents",
      ch_pr_hud_vibrato: "顫音控場 ±{c} cents",
      ch_pr_hud_sharp: "偏高 +{c} cents ♯",
      ch_pr_hud_flat: "偏低 −{c} cents ♭",
      ch_pr_hud_silent: "發聲控制聲線高度",
      ch_pr_hud_touch: "上下拖曳畫布控制音高",
      ch_pr_hud_combo: "連擊 ×{n}",
      ch_pr_hud_avg: "誤差 ±{c} cents",
      ch_pr_locked_hit: "準！",
      ch_pr_streak_3: "×3 連準！開嗓完成，進入狀態",
      ch_pr_streak_5: "×5 連擊！KTV 麥霸實力藏不住",
      ch_pr_streak_10: "×10 全準！錄音師宣布今天不用修音",
      ch_pr_crash_sharp: "走音急煞！偏高 +{c} cents",
      ch_pr_crash_flat: "走音急煞！偏低 −{c} cents",
      ch_pr_crash_crack: "破音翻車！",
      ch_pr_crash_silent: "氣斷了！沒收到聲音",
      ch_pr_stage_cleared: "全數通關！",
      ch_pr_mic_fallback: "此瀏覽器未開放麥克風，已切換為「觸控試玩」；改用 Safari 或 Chrome 開啟即可開口人聲挑戰。",
      ch_pr_mic_dead: "偵測不到麥克風訊號（可能被系統靜音或藍牙切換中），請重新連線或改用觸控試玩。",
      ch_pr_bt_hint: "藍牙耳機開麥克風會切換通話模式，建議拔掉耳機直接唱或改用有線耳機。",
      ch_pr_noise_hint: "環境較吵雜，戴上耳機或靠近麥克風 15 公分發聲可提升音準穩定度。",
      ch_pr_bleed_hint: "偵測到喇叭聲回授，把手機音量調小一兩格或戴耳機更準。",
      ch_pr_interrupted: "畫面曾切換或音訊中斷，請重新開始本局。",
      ch_pr_rival: "好友在這關跑出 ±{c} cents — 換你開口挑戰",
      /* v37 Rush, Songs & On-Device Camera PIP */
      ch_pr_stage_doremi: "Do-Re-Mi 音階速通",
      ch_pr_stage_doremi_sub: "唱準七色音階・推牆拚秒數",
      ch_pr_stage_song_twinkle: "名曲・小星星",
      ch_pr_stage_song_twinkle_sub: "經典旋律闖關・過關旋律回放",
      ch_pr_stage_song_ode: "名曲・歡樂頌",
      ch_pr_stage_song_ode_sub: "貝多芬經典樂句・穩鎖音高",
      ch_pr_stage_song_birthday: "名曲・生日快樂",
      ch_pr_stage_song_birthday_sub: "完整唱完送祝福・自動回放",
      ch_pr_variant_rush: "速通推牆",
      ch_pr_variant_survival: "三命生存",
      ch_pr_rush_push: "鎖音推牆中…",
      ch_pr_rush_break: "破牆！",
      ch_pr_rush_listen: "聽導音…",
      ch_pr_rush_aim_up: "再唱高一點 ▲",
      ch_pr_rush_aim_down: "再唱低一點 ▼",
      ch_pr_rush_cleared: "速通破關！{sec} 秒",
      ch_pr_rush_replay: "正在回放過關旋律…",
      ch_pr_rush_touch_hint: "上下拖曳對準瞄準環・穩住 0.35 秒推破音牆",
      ch_pr_cam_on: "自拍框已開啟（僅裝置端顯示）",
      ch_pr_cam_denied: "未取得鏡頭權限，自拍框未開啟；不影響音準闖關。",
      ch_pr_cam_unavailable: "此瀏覽器不支援前置鏡頭自拍框。",
      ch_pr_cam_local_tag: "本機自拍"
    },
    en: {
      ch_pr_badge_voice: "🎙 Voice Verified",
      ch_pr_badge_touch: "👆 Touch Practice",
      ch_pr_start_voice: "Start with Voice",
      ch_pr_cal_title: "1-Second Base Pitch",
      ch_pr_cal_prompt: "Hum or sing a relaxed “Ahhh” for 1s to anchor your range",
      ch_pr_cal_locked: "Base Pitch Locked: {note} ({hz} Hz)",
      ch_pr_cal_listening: "Calibrating — hold a steady note…",
      ch_pr_recal: "Recalibrate",
      ch_pr_guide_listen: "Listen…",
      ch_pr_guide_sing: "Sing Now!",
      ch_pr_preview: "Phrase preview…",
      ch_pr_hud_in_tune: "In Tune ±{c}¢",
      ch_pr_hud_vibrato: "Vibrato Lock ±{c}¢",
      ch_pr_hud_sharp: "+{c}¢ Sharp ♯",
      ch_pr_hud_flat: "−{c}¢ Flat ♭",
      ch_pr_hud_silent: "Sing or hum to steer",
      ch_pr_hud_touch: "Drag vertically to steer pitch",
      ch_pr_hud_combo: "Combo ×{n}",
      ch_pr_hud_avg: "Avg ±{c}¢",
      ch_pr_locked_hit: "LOCKED!",
      ch_pr_streak_3: "×3 STREAK! Warmed up and rolling!",
      ch_pr_streak_5: "×5 COMBO! Serious vocal control!",
      ch_pr_streak_10: "×10 PERFECT! Zero Auto-Tune required.",
      ch_pr_crash_sharp: "BONK! +{c}¢ SHARP",
      ch_pr_crash_flat: "BONK! −{c}¢ FLAT",
      ch_pr_crash_crack: "VOICE CRACK!",
      ch_pr_crash_silent: "OUT OF BREATH! No voice detected",
      ch_pr_stage_cleared: "STAGE CLEARED!",
      ch_pr_mic_fallback: "Mic unavailable in this browser—switched to Touch Practice. Open in Safari or Chrome for Voice Verified mode.",
      ch_pr_mic_dead: "No mic signal detected (system mute or Bluetooth switch). Reconnect mic or switch to Touch Practice.",
      ch_pr_bt_hint: "Bluetooth mic switches to low-rate call mode. Unplug or use wired headphones for studio quality.",
      ch_pr_noise_hint: "Noisy room detected—headphones or singing closer to the mic improves pitch tracking.",
      ch_pr_bleed_hint: "Speaker feedback detected—lower speaker volume slightly or wear headphones.",
      ch_pr_interrupted: "Tab switched or audio interrupted—please restart this run.",
      ch_pr_rival: "Friend hit ±{c}¢ on this stage — your turn!",
      /* v37 Rush, Songs & On-Device Camera PIP */
      ch_pr_stage_doremi: "Do-Re-Mi Scale Rush",
      ch_pr_stage_doremi_sub: "Lock all 7 solfege walls as fast as you can",
      ch_pr_stage_song_twinkle: "Song · Twinkle Star",
      ch_pr_stage_song_twinkle_sub: "Classic melody rush · full playback on clear",
      ch_pr_stage_song_ode: "Song · Ode to Joy",
      ch_pr_stage_song_ode_sub: "Beethoven melody · lock every note",
      ch_pr_stage_song_birthday: "Song · Happy Birthday",
      ch_pr_stage_song_birthday_sub: "Sing the full song · replay on clear",
      ch_pr_variant_rush: "Rush",
      ch_pr_variant_survival: "Survival",
      ch_pr_rush_push: "Locking wall…",
      ch_pr_rush_break: "BREAK!",
      ch_pr_rush_listen: "Listen…",
      ch_pr_rush_aim_up: "Sing higher ▲",
      ch_pr_rush_aim_down: "Sing lower ▼",
      ch_pr_rush_cleared: "CLEARED IN {sec}s!",
      ch_pr_rush_replay: "Replaying cleared melody…",
      ch_pr_rush_touch_hint: "Drag vertically onto the ring & hold 0.35s to break",
      ch_pr_cam_on: "Selfie frame on (on-device only)",
      ch_pr_cam_denied: "Camera permission denied — selfie frame off. Pitch Run still works normally.",
      ch_pr_cam_unavailable: "Front camera preview is unavailable in this browser.",
      ch_pr_cam_local_tag: "LOCAL CAM"
    }
  };

  var FEEDBACK_POOLS = {
    perfect: {
      "zh-Hant": ["穩到像修過音", "這顆音好甜", "音準雷達全開"],
      en: ["Studio-tuned!", "Dead center!", "Pure pitch!"]
    },
    rushBreak: {
      "zh-Hant": ["秒鎖破牆！", "穩準推破！", "這音準太俐落"],
      en: ["Clean break!", "Locked & shattered!", "Right on pitch!"]
    },
    sharp: {
      "zh-Hant": ["太嗨唱高了，屋頂被你頂破。", "先別急著飆高音！"],
      en: ["Too hyped—straight through the ceiling.", "Save the high note for the encore!"]
    },
    flat: {
      "zh-Hant": ["氣有點撐不住，音高直接滑下樓。", "丹田再撐一下！"],
      en: ["Out of breath—pitch slid downstairs.", "Give it a little more air!"]
    },
    cracked: {
      "zh-Hant": ["剛剛那一聲很精彩，但牆壁沒讓你過。", "聲帶抗議中，喝口溫水再來！"],
      en: ["Bold vocal choice—zero mercy from the wall.", "Vocal cords filed a complaint—sip water and retry!"]
    },
    silent: {
      "zh-Hant": ["唱到一半斷氣，通道直接關門！", "記得持續發聲穿過發光門！"],
      en: ["Breath dropped mid-gate!", "Keep your voice going through the corridor!"]
    },
    cleared: {
      "zh-Hant": ["從頭穩到尾，這段直接能發 Reels！"],
      en: ["Clean from start to finish—clip-worthy!"]
    }
  };

  var RANK_TIERS = {
    "S+": {
      title: { "zh-Hant": "音準雷達", en: "Pitch Radar" },
      comment: { "zh-Hant": "耳朵跟喉嚨裝了數位調音器。", en: "Built-in chromatic tuner." }
    },
    S: {
      title: { "zh-Hant": "零修音唱將", en: "Zero Auto-Tune" },
      comment: { "zh-Hant": "混音師最愛合作的對象。", en: "Every vocal producer's dream." }
    },
    A: {
      title: { "zh-Hant": "KTV 穩健麥霸", en: "KTV Ace" },
      comment: { "zh-Hant": "點歌不用降 Key，副歌穩穩過。", en: "Chorus locked without dropping the key." }
    },
    B: {
      title: { "zh-Hant": "靈魂轉音派", en: "Soulful Freelancer" },
      comment: { "zh-Hant": "你把那段走音稱作即興轉音。", en: "You call that pitch bend an intentional riff." }
    },
    C: {
      title: { "zh-Hant": "走音急煞王", en: "Pitch Crash Legend" },
      comment: { "zh-Hant": "沒關係，這段撞牆比全過更好笑。", en: "Honestly, the crash clip is funnier anyway." }
    }
  };

  function formatCopy(template, vars) {
    if (!vars) return template;
    return template.replace(/\{(\w+)\}/g, function (_, k) {
      return vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : "";
    });
  }

  function makeTranslator(externalT, getLangFn) {
    return function tr(key, vars) {
      if (typeof externalT === "function") {
        try {
          var res = externalT(key, vars);
          if (typeof res === "string" && res.length > 0 && res !== key) {
            return formatCopy(res, vars);
          }
        } catch (_) {}
      }
      var lang = typeof getLangFn === "function" ? getLangFn() : "zh-Hant";
      var dict = FALLBACK_COPY[lang] || FALLBACK_COPY["zh-Hant"];
      var tpl = dict[key] || FALLBACK_COPY["zh-Hant"][key] || key;
      return formatCopy(tpl, vars);
    };
  }

  /* --------------------------------------------------------------------------
   * 3. PocketPitchYIN — PURE-JS ZERO-GC YIN ENGINE & TRACKING FILTER
   * -------------------------------------------------------------------------- */

  var PocketPitchYIN = (function () {
    var MAX_PREALLOC_TAU = 2049;
    var RING_CAP = 12;

    /**
     * Pure-JS 2nd-order Butterworth Biquad helper (for offline/Node DSP tests).
     */
    function createBiquadFilter(type, freqHz, sr, Q) {
      var q = Q || 0.70710678;
      var w0 = 2 * Math.PI * freqHz / sr;
      var cosW = Math.cos(w0);
      var sinW = Math.sin(w0);
      var alpha = sinW / (2 * q);
      var b0, b1, b2, a0, a1, a2;
      if (type === "highpass") {
        b0 = (1 + cosW) * 0.5;
        b1 = -(1 + cosW);
        b2 = (1 + cosW) * 0.5;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
      } else {
        b0 = (1 - cosW) * 0.5;
        b1 = 1 - cosW;
        b2 = (1 - cosW) * 0.5;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
      }
      return {
        b0: b0 / a0, b1: b1 / a0, b2: b2 / a0,
        a1: a1 / a0, a2: a2 / a0,
        x1: 0, x2: 0, y1: 0, y2: 0
      };
    }

    function applyBiquad(flt, src, dst) {
      var out = dst || new Float32Array(src.length);
      var b0 = flt.b0, b1 = flt.b1, b2 = flt.b2, a1 = flt.a1, a2 = flt.a2;
      var x1 = flt.x1, x2 = flt.x2, y1 = flt.y1, y2 = flt.y2;
      for (var i = 0; i < src.length; i += 1) {
        var x0 = src[i];
        var y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        out[i] = y0;
        x2 = x1; x1 = x0;
        y2 = y1; y1 = y0;
      }
      flt.x1 = x1; flt.x2 = x2; flt.y1 = y1; flt.y2 = y2;
      return out;
    }

    function createState(opts) {
      var o = opts || {};
      return {
        diff: new Float32Array(MAX_PREALLOC_TAU),
        cmndf: new Float32Array(MAX_PREALLOC_TAU),
        ringMidi: new Float32Array(RING_CAP),
        ringTime: new Float64Array(RING_CAP),
        sortTmp: new Float32Array(RING_CAP),
        ringHead: 0,
        ringCount: 0,
        clockSec: 0,
        noiseFloorRms: typeof o.noiseFloorRms === "number" ? clamp(o.noiseFloorRms, 0.004, 0.045) : 0.006,
        autoNoiseFloor: o.autoNoiseFloor !== false,
        tonicMidi: typeof o.tonicMidi === "number" ? o.tonicMidi : null,
        zeroAlloc: Boolean(o.zeroAlloc),
        wasVoiced: false,
        prevMidi: null,
        smoothMidi: 0,
        hasSmooth: false,
        unvoicedSec: 1.0,
        crackedSec: 0,
        pendingJumpMidi: 0,
        pendingJumpSec: 0,
        _out: {
          voiced: false,
          cracked: false,
          coasting: false,
          freqHz: 0,
          midi: 0,
          rawMidi: 0,
          smoothMidi: 0,
          confidence: 0,
          rms: 0,
          maxAbs: 0,
          zcrHz: 0,
          cmndfMin: 1
        }
      };
    }

    function resetState(state) {
      state.ringHead = 0;
      state.ringCount = 0;
      state.clockSec = 0;
      state.wasVoiced = false;
      state.prevMidi = null;
      state.smoothMidi = 0;
      state.hasSmooth = false;
      state.unvoicedSec = 1.0;
      state.crackedSec = 0;
      state.pendingJumpMidi = 0;
      state.pendingJumpSec = 0;
      return state;
    }

    function calibrateNoiseFloor(state, rmsSamples) {
      if (!rmsSamples || !rmsSamples.length) return state.noiseFloorRms;
      var copy = new Float32Array(rmsSamples.length);
      for (var i = 0; i < rmsSamples.length; i += 1) copy[i] = rmsSamples[i];
      copy.sort();
      var p75 = copy[Math.min(copy.length - 1, Math.floor(copy.length * 0.75))];
      state.noiseFloorRms = clamp(p75, 0.004, 0.045);
      return state.noiseFloorRms;
    }

    function computeTimeWindowMedian(state, windowSec) {
      var count = state.ringCount;
      if (count === 0) return state.hasSmooth ? state.smoothMidi : 0;
      var tmp = state.sortTmp;
      var now = state.clockSec;
      var n = 0;
      for (var i = 0; i < count; i += 1) {
        var idx = (state.ringHead - 1 - i + RING_CAP) % RING_CAP;
        if (i === 0 || (now - state.ringTime[idx]) <= windowSec) {
          tmp[n] = state.ringMidi[idx];
          n += 1;
        }
      }
      /* In-place insertion sort (n <= 12, zero GC) */
      for (var a = 1; a < n; a += 1) {
        var key = tmp[a];
        var b = a - 1;
        while (b >= 0 && tmp[b] > key) {
          tmp[b + 1] = tmp[b];
          b -= 1;
        }
        tmp[b + 1] = key;
      }
      var mid = n >> 1;
      return (n & 1) ? tmp[mid] : 0.5 * (tmp[mid - 1] + tmp[mid]);
    }

    function pushRingSample(state, midi) {
      state.ringMidi[state.ringHead] = midi;
      state.ringTime[state.ringHead] = state.clockSec;
      state.ringHead = (state.ringHead + 1) % RING_CAP;
      if (state.ringCount < RING_CAP) state.ringCount += 1;
    }

    /**
     * Framerate-independent pitch tracker (P1-7, Gate P2-1, Gate P2-4):
     * - 50ms octave/crack spike confirmation guard (rejects 1-2 frame spikes at 60fps)
     * - ~52ms time-window median filter (zero-GC ring buffer)
     * - Continuous-time dt-normalized adaptive EMA (60Hz & 120Hz mathematically invariant)
     * - 95ms silence hold before unvoiced coasting
     */
    function filterPitch(state, rawMidi, voiced, dtSec) {
      var dt = (typeof dtSec === "number" && dtSec > 0 && dtSec < 0.25) ? dtSec : (1 / 60);
      state.clockSec += dt;

      if (!voiced || !isFinite(rawMidi) || rawMidi <= 0) {
        state.unvoicedSec += dt;
        state.pendingJumpSec = 0;
        var coasting = state.unvoicedSec > 0.095;
        if (coasting) {
          state.wasVoiced = false;
        }
        return {
          voiced: false,
          coasting: coasting,
          midi: state.hasSmooth ? state.smoothMidi : 0
        };
      }

      /* Reset ring after a true silence gap (> 240ms) so new phrase starts cleanly */
      if (state.unvoicedSec > 0.24) {
        state.ringHead = 0;
        state.ringCount = 0;
        state.hasSmooth = false;
        state.pendingJumpSec = 0;
      }
      state.unvoicedSec = 0;

      /* Spike / Octave-jump guard: large jumps (>5.5 semitones) must persist >= 50ms */
      if (state.hasSmooth && state.ringCount >= 2) {
        var recentMed = computeTimeWindowMedian(state, 0.080);
        if (Math.abs(rawMidi - recentMed) > 5.5) {
          if (state.pendingJumpSec === 0 || Math.abs(rawMidi - state.pendingJumpMidi) <= 2.5) {
            state.pendingJumpSec += dt;
            state.pendingJumpMidi = rawMidi;
          } else {
            state.pendingJumpSec = dt;
            state.pendingJumpMidi = rawMidi;
          }
          if (state.pendingJumpSec < 0.050) {
            /* Hold steady pitch through transient 1-2 frame voice crack spike */
            state.wasVoiced = true;
            return {
              voiced: true,
              coasting: false,
              midi: state.smoothMidi
            };
          }
          /* Genuine sustained leap (e.g. Lv.5 Octave Cliff): flush ring and commit */
          state.ringHead = 0;
          state.ringCount = 0;
          state.pendingJumpSec = 0;
        } else {
          state.pendingJumpSec = 0;
        }
      }

      pushRingSample(state, rawMidi);
      var medMidi = computeTimeWindowMedian(state, 0.052);

      if (!state.hasSmooth) {
        state.smoothMidi = medMidi;
        state.hasSmooth = true;
      } else {
        var deltaSemi = Math.abs(medMidi - state.smoothMidi);
        var tauSec = deltaSemi > 1.0 ? 0.022 : 0.055;
        var alpha = 1 - Math.exp(-dt / tauSec);
        state.smoothMidi += alpha * (medMidi - state.smoothMidi);
      }

      state.prevMidi = state.smoothMidi;
      state.wasVoiced = true;
      return {
        voiced: true,
        coasting: false,
        midi: state.smoothMidi
      };
    }

    function writeResult(state, voiced, cracked, coasting, freqHz, midi, rawMidi, smoothMidi, confidence, rms, maxAbs, zcrHz, cmndfMin) {
      var target = state.zeroAlloc ? state._out : {};
      target.voiced = voiced;
      target.cracked = cracked;
      target.coasting = coasting;
      target.freqHz = freqHz;
      target.midi = midi;
      target.rawMidi = rawMidi;
      target.smoothMidi = smoothMidi;
      target.confidence = confidence;
      target.rms = rms;
      target.maxAbs = maxAbs;
      target.zcrHz = zcrHz;
      target.cmndfMin = cmndfMin;
      return target;
    }

    /**
     * Core Pure-JS YIN Fundamental Frequency Detector (CMNDF + Parabolic Interpolation).
     * @param {Float32Array} buf    Time-domain audio frame (length 1024/2048/4096)
     * @param {number} sr           AudioContext sampleRate (16k/44.1k/48k/96k)
     * @param {object} [state]      Persistent detector state from createState()
     * @param {object} [opts]       { dtSec, doubleTalk, outDrumRms, bleedRatio }
     */
    function detect(buf, sr, state, opts) {
      var st = state || createState({ zeroAlloc: false });
      var o = opts || {};
      var dtSec = (typeof o.dtSec === "number" && o.dtSec > 0) ? o.dtSec : (1 / 60);

      if (!buf || !buf.length || !sr || sr < 8000) {
        return writeResult(st, false, false, true, 0, 0, 0, st.smoothMidi, 0, 0, 0, 0, 1);
      }

      var N = buf.length;
      var W = Math.min(N >> 1, 2048);
      var tauMin = Math.max(2, Math.floor(sr / YIN_F_MAX_HZ));
      var tauMax = Math.min(N - W - 2, Math.ceil(sr / YIN_F_MIN_HZ));
      if (tauMax <= tauMin + 2 || W < 64) {
        return writeResult(st, false, false, true, 0, 0, 0, st.smoothMidi, 0, 0, 0, 0, 1);
      }

      /* Ensure scratch buffers cover tauMax + 1 (only grows if non-standard sr > 140k) */
      if (st.diff.length <= tauMax + 1) {
        st.diff = new Float32Array(tauMax + 2);
        st.cmndf = new Float32Array(tauMax + 2);
      }

      /* Step 1: DC mean, RMS, peak & sample-rate-independent ZCR over W */
      var mean = 0;
      for (var i = 0; i < W; i += 1) mean += buf[i];
      mean /= W;

      var sumSq = 0;
      var maxAbs = 0;
      var zeroCross = 0;
      var prevSample = buf[0] - mean;
      for (var j = 0; j < W; j += 1) {
        var s = buf[j] - mean;
        sumSq += s * s;
        var a = s < 0 ? -s : s;
        if (a > maxAbs) maxAbs = a;
        if (j > 0 && ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0))) {
          zeroCross += 1;
        }
        prevSample = s;
      }
      var rms = Math.sqrt(sumSq / W);
      var zcrHz = 0.5 * (zeroCross / Math.max(1, W - 1)) * sr;

      /* Step 2: Hysteresis VAD + high-frequency noise / cymbal rejection */
      var rmsEnter = clamp(st.noiseFloorRms * 3.0, 0.012, 0.075);
      var rmsExit = rmsEnter * 0.62;
      var rmsThresh = (st.wasVoiced && st.unvoicedSec < 0.14) ? rmsExit : rmsEnter;

      if (maxAbs < 1e-6 || rms < rmsThresh || (sr >= 16000 && zcrHz > 3400)) {
        if (st.autoNoiseFloor && rms > 1e-5 && rms < rmsEnter) {
          st.noiseFloorRms = clamp(0.96 * st.noiseFloorRms + 0.04 * Math.min(rms, st.noiseFloorRms * 1.4), 0.004, 0.045);
        }
        st.crackedSec = 0;
        var unv = filterPitch(st, 0, false, dtSec);
        return writeResult(st, false, false, unv.coasting, 0, unv.midi, 0, st.smoothMidi, 0, rms, maxAbs, zcrHz, 1);
      }

      /* Step 3: YIN Difference Function d(tau) & CMNDF d'(tau) */
      var diff = st.diff;
      var cmndf = st.cmndf;
      diff[0] = 0;
      cmndf[0] = 1;
      var runningSum = 0;
      var tauLimit = tauMax + 1;

      var W4 = W - 3;
      for (var tau = 1; tau <= tauLimit; tau += 1) {
        var acc = 0;
        var k = 0;
        for (; k < W4; k += 4) {
          var d0 = buf[k] - buf[k + tau];
          var d1 = buf[k + 1] - buf[k + 1 + tau];
          var d2 = buf[k + 2] - buf[k + 2 + tau];
          var d3 = buf[k + 3] - buf[k + 3 + tau];
          acc += d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3;
        }
        for (; k < W; k += 1) {
          var delta = buf[k] - buf[k + tau];
          acc += delta * delta;
        }
        diff[tau] = acc;
        runningSum += acc;
        cmndf[tau] = runningSum > 1e-12 ? (acc * tau) / runningSum : 1;
      }

      /* Step 4 (P0-2): Strict ascending-tau scan for FIRST local valley < thresh */
      var doubleTalk = Boolean(o.doubleTalk);
      var absThresh = doubleTalk ? 0.11 : 0.15;
      var sustainThresh = doubleTalk ? 0.15 : 0.21;
      var thresh = (st.wasVoiced && st.unvoicedSec < 0.14) ? sustainThresh : absThresh;

      var bestTau = -1;
      var globalMinVal = 1.0;

      for (var t = tauMin; t <= tauMax; t += 1) {
        var val = cmndf[t];
        if (val < globalMinVal) globalMinVal = val;
        if (bestTau < 0 && val < thresh) {
          /* Walk to exact bottom of this first valley */
          while (t + 1 <= tauMax && cmndf[t + 1] < cmndf[t]) {
            t += 1;
            if (cmndf[t] < globalMinVal) globalMinVal = cmndf[t];
          }
          /* Must be a strict interior local minimum (rejects 60Hz falling tail at tauMax) */
          if (cmndf[t] <= cmndf[t - 1] && cmndf[t] < cmndf[t + 1]) {
            bestTau = t;
            break;
          }
        }
      }

      if (bestTau < 0) {
        /* Update slow noise floor on non-periodic frames */
        if (st.autoNoiseFloor && globalMinVal > 0.42) {
          st.noiseFloorRms = clamp(0.96 * st.noiseFloorRms + 0.04 * Math.min(rms, st.noiseFloorRms * 1.4), 0.004, 0.045);
        }
        /* Cracked voice detection (high energy + aperiodic vocal break >= 60ms) */
        var cracked = false;
        if (rms >= Math.max(0.018, st.noiseFloorRms * 2.8) && globalMinVal > 0.34 && zcrHz < 3400) {
          st.crackedSec += dtSec;
          cracked = st.crackedSec >= 0.060;
        } else {
          st.crackedSec = 0;
        }
        var u2 = filterPitch(st, 0, false, dtSec);
        return writeResult(st, false, cracked, u2.coasting, 0, u2.midi, 0, st.smoothMidi, 0, rms, maxAbs, zcrHz, globalMinVal);
      }

      st.crackedSec = 0;

      /* Step 5 (P0-2): Guarded 2*tau subharmonic check
       * - Never drops pure soprano/whistle (where cmndf[2*tau] ~= cmndf[tau])
       * - Rescues weak-fundamental male bass when 2*tau is strictly deeper
       *   (cmndf[2*tau] < cmndf[tau] - 0.015) OR matches continuity / calibrated range prior */
      var approxSub = bestTau * 2;
      if (approxSub <= tauMax) {
        var subRadius = Math.max(4, Math.round(bestTau * 0.04));
        var lo = Math.max(tauMin, approxSub - subRadius);
        var hi = Math.min(tauMax, approxSub + subRadius);
        var subTau = -1;
        var subVal = 1.0;
        for (var sIdx = lo; sIdx <= hi; sIdx += 1) {
          if (cmndf[sIdx] <= cmndf[sIdx - 1] && cmndf[sIdx] < cmndf[sIdx + 1] && cmndf[sIdx] < subVal) {
            subVal = cmndf[sIdx];
            subTau = sIdx;
          }
        }
        if (subTau > 0) {
          var v0 = cmndf[bestTau];
          var midi0 = freqToMidi(sr / bestTau);
          var midiSub = freqToMidi(sr / subTau);
          var strongerSubharmonic = (subVal < v0 - 0.015) && (subVal < 0.20);
          var continuityPrior = (subVal < 0.20) && (subVal <= v0 + 0.055) &&
            st.prevMidi !== null && st.unvoicedSec < 0.24 &&
            Math.abs(midiSub - st.prevMidi) <= 3.0 && Math.abs(midi0 - st.prevMidi) >= 9.0;
          var rangePrior = (subVal < 0.18) && (subVal <= v0 + 0.055) &&
            st.tonicMidi !== null &&
            midi0 > st.tonicMidi + 14 &&
            midiSub >= st.tonicMidi - 4 && midiSub <= st.tonicMidi + 14;
          if (strongerSubharmonic || continuityPrior || rangePrior) {
            bestTau = subTau;
          }
        }
      }

      var bestVal = cmndf[bestTau];

      /* Step 6: Parabolic Interpolation on d(tau) (de Cheveigne Step 5, <±0.5c accuracy) */
      var s0, s1, s2;
      if (diff[bestTau] <= diff[bestTau - 1] && diff[bestTau] <= diff[bestTau + 1]) {
        s0 = diff[bestTau - 1];
        s1 = diff[bestTau];
        s2 = diff[bestTau + 1];
      } else {
        s0 = cmndf[bestTau - 1];
        s1 = cmndf[bestTau];
        s2 = cmndf[bestTau + 1];
      }
      var denom = 2 * (s0 - 2 * s1 + s2);
      var shift = Math.abs(denom) > 1e-12 ? clamp((s0 - s2) / denom, -0.5, 0.5) : 0;
      var tauHat = bestTau + shift;
      var freqHz = sr / tauHat;

      if (freqHz < 65 || freqHz > 1200 || !isFinite(freqHz)) {
        var u3 = filterPitch(st, 0, false, dtSec);
        return writeResult(st, false, false, u3.coasting, 0, u3.midi, 0, st.smoothMidi, 0, rms, maxAbs, zcrHz, bestVal);
      }

      var rawMidi = freqToMidi(freqHz);

      /* Step 7: Double-talk speaker-bleed single-frame jump protection */
      if (doubleTalk && typeof o.outDrumRms === "number" && o.outDrumRms > 0.10) {
        var bleedRatio = typeof o.bleedRatio === "number" ? o.bleedRatio : 0.45;
        if (st.prevMidi !== null && Math.abs(rawMidi - st.prevMidi) > 3.0 && rms < o.outDrumRms * bleedRatio) {
          var uBleed = filterPitch(st, 0, false, dtSec);
          return writeResult(st, false, false, uBleed.coasting, 0, uBleed.midi, 0, st.smoothMidi, 0, rms, maxAbs, zcrHz, bestVal);
        }
      }

      /* Step 8: Framerate-independent median + EMA tracking */
      var tracked = filterPitch(st, rawMidi, true, dtSec);
      var conf = clamp(1 - bestVal, 0, 1);

      return writeResult(
        st,
        true,
        false,
        false,
        freqHz,
        tracked.midi,
        rawMidi,
        st.smoothMidi,
        conf,
        rms,
        maxAbs,
        zcrHz,
        bestVal
      );
    }

    /**
     * 1-second Personal Base Pitch Calibrator (P1-6 & Gate P3-3):
     * - Rejects brief coughs/taps (<350ms continuous stability)
     * - Requires cmndfMin < 0.14 and interquartile range < 0.90 semitones
     * - Folds whistles/high notes cleanly into safe [43, 69] range
     */
    function createTonicCalibrator(opts) {
      var o = opts || {};
      var minStableSec = typeof o.minStableSec === "number" ? o.minStableSec : 0.35;
      var maxCmndf = typeof o.maxCmndf === "number" ? o.maxCmndf : 0.14;
      var maxIqrSemi = typeof o.maxIqrSemi === "number" ? o.maxIqrSemi : 0.90;
      var samples = [];
      var stableSec = 0;
      var lockedMidi = null;

      function reset() {
        samples.length = 0;
        stableSec = 0;
        lockedMidi = null;
      }

      function push(det, dtSec) {
        var dt = (typeof dtSec === "number" && dtSec > 0) ? dtSec : (1 / 60);
        if (lockedMidi !== null) {
          return { locked: true, progress: 1, tonicMidi: lockedMidi };
        }
        if (!det || !det.voiced || det.cmndfMin > maxCmndf || !isFinite(det.rawMidi) || det.rawMidi <= 0) {
          /* Reset window if interrupted by >1 unvoiced frame (rejects coughs/taps) */
          samples.length = 0;
          stableSec = 0;
          return { locked: false, progress: 0, tonicMidi: null };
        }
        samples.push(det.rawMidi);
        stableSec += dt;

        if (stableSec >= minStableSec && samples.length >= 4) {
          var sorted = samples.slice().sort(function (a, b) { return a - b; });
          var q1 = sorted[Math.floor(sorted.length * 0.25)];
          var q3 = sorted[Math.floor(sorted.length * 0.75)];
          var med = sorted[Math.floor(sorted.length * 0.5)];
          if ((q3 - q1) <= maxIqrSemi) {
            lockedMidi = foldMidiToTonicRange(med);
            return { locked: true, progress: 1, tonicMidi: lockedMidi, rawMedianMidi: med };
          }
          /* Sliding trim if user slid into their comfortable note */
          if (samples.length > 36) {
            samples.shift();
            stableSec = Math.max(0, stableSec - dt);
          }
        }
        return {
          locked: false,
          progress: clamp(stableSec / minStableSec, 0, 0.98),
          tonicMidi: null
        };
      }

      return { push: push, reset: reset };
    }

    return {
      F_MIN_HZ: YIN_F_MIN_HZ,
      F_MAX_HZ: YIN_F_MAX_HZ,
      TONIC_MIN_MIDI: TONIC_MIN_MIDI,
      TONIC_MAX_MIDI: TONIC_MAX_MIDI,
      getBufferSizeForSampleRate: getBufferSizeForSampleRate,
      createBiquadFilter: createBiquadFilter,
      applyBiquad: applyBiquad,
      createState: createState,
      resetState: resetState,
      calibrateNoiseFloor: calibrateNoiseFloor,
      filterPitch: filterPitch,
      detect: detect,
      createTonicCalibrator: createTonicCalibrator,
      midiToFreq: midiToFreq,
      freqToMidi: freqToMidi,
      midiToNoteName: midiToNoteName,
      foldMidiToTonicRange: foldMidiToTonicRange,
      foldMidiNearTarget: foldMidiNearTarget,
      computePitchErrorCents: computePitchErrorCents
    };
  })();

  /* --------------------------------------------------------------------------
   * 4. STAGE DEFINITIONS, DETERMINISTIC DAILY SEED & P0-4 GUIDE SCHEDULER
   * -------------------------------------------------------------------------- */

  function fnv1a32(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildSequentialGates(leadInBeats, specs) {
    var gates = [];
    var cursor = leadInBeats;
    for (var i = 0; i < specs.length; i += 1) {
      var sp = specs[i];
      var semi = sp[0];
      var endSemi = sp.length >= 4 && sp[3] !== null && sp[3] !== undefined ? sp[3] : semi;
      var len = sp[1];
      var gapAfter = sp[2];
      gates.push({
        index: i,
        beat: Math.round(cursor * 1000) / 1000,
        len: len,
        semi: semi,
        endSemi: endSemi,
        gliss: endSemi !== semi
      });
      cursor += len + gapAfter;
    }
    return gates;
  }

  /**
   * Build both survival gates (P0-4 & P3-2 compliant) and canonical MIDI melody
   * from a public-domain melody specification [[midi, durBeats], ...].
   */
  function buildMelodyStageData(baseMidi, notePairs, leadInBeats, gateLen, gapAfter) {
    var melody = [];
    var specs = [];
    for (var i = 0; i < notePairs.length; i += 1) {
      var midi = notePairs[i][0];
      var durBeats = notePairs[i][1];
      var semi = midi - baseMidi;
      melody.push({ midi: midi, durBeats: durBeats });
      var gLen = Math.max(gateLen || 1.25, Math.min(2.25, durBeats * 1.15));
      var gGap = (i === notePairs.length - 1) ? 1.25 : (gapAfter || 0.85);
      specs.push([semi, Math.round(gLen * 100) / 100, gGap]);
    }
    return {
      melody: melody,
      gates: buildSequentialGates(leadInBeats || 4.0, specs)
    };
  }

  /* Public-domain melody data (concert pitch C4 = 60 base, auto-transposed to user tonic + octave-folded) */
  var DOREMI_DATA = buildMelodyStageData(60, [
    [60, 1], [62, 1], [64, 1], [65, 1],
    [67, 1], [69, 1], [71, 1], [72, 2]
  ], 4.0, 1.4, 0.90);

  /* Twinkle Twinkle Little Star (Traditional / Mozart, public domain) */
  var TWINKLE_DATA = buildMelodyStageData(60, [
    [60, 1], [60, 1], [67, 1], [67, 1], [69, 1], [69, 1], [67, 2],
    [65, 1], [65, 1], [64, 1], [64, 1], [62, 1], [62, 1], [60, 2]
  ], 4.0, 1.25, 0.85);

  /* Ode to Joy (Beethoven Symphony No. 9, 1824, public domain — full cadence resolution) */
  var ODE_DATA = buildMelodyStageData(60, [
    [64, 1], [64, 1], [65, 1], [67, 1],
    [67, 1], [65, 1], [64, 1], [62, 1],
    [60, 1], [60, 1], [62, 1], [64, 1],
    [62, 1.5], [60, 0.5], [60, 2]
  ], 4.0, 1.25, 0.85);

  /* Happy Birthday to You (Public domain, in F major with C4=60 base & keyOffset=5 so Solfege is movable-Do) */
  var BIRTHDAY_DATA = buildMelodyStageData(60, [
    [60, 0.75], [60, 0.25], [62, 1], [60, 1], [65, 1], [64, 2],
    [60, 0.75], [60, 0.25], [62, 1], [60, 1], [67, 1], [65, 2],
    [60, 0.75], [60, 0.25], [72, 1], [69, 1], [65, 1], [64, 1], [62, 2],
    [70, 0.75], [70, 0.25], [69, 1], [65, 1], [67, 1], [65, 2]
  ], 4.0, 1.15, 0.80);

  /* v37 Viral Scale & Song Stages + 6 Progressive Stages strictly adhering to Gate P3-2 & P0-4:
   * - Lv.1-Lv.4 semitones strictly in [-3, +9] (no falsetto wall for beginners)
   * - Lv.5-Lv.6 semitones in [-4, +12]
   * - Every pre-gate gap >= 0.75 beats
   * - Monotonic tolerance: 55 -> 48 -> 42 -> 38 -> 32 -> 25 cents */
  var STAGE_PRESETS = {
    doremi: {
      id: "doremi",
      songId: "doremi",
      isSong: true,
      octaveFold: true,
      baseMidi: 60,
      keyOffset: 0,
      shortName: { "zh-Hant": "Do-Re-Mi", en: "Do-Re-Mi" },
      name: { "zh-Hant": "Do-Re-Mi 音階速通", en: "Do-Re-Mi Scale Rush" },
      sub: { "zh-Hant": "唱準七色音階・推牆拚秒數", en: "Lock all 7 solfege walls as fast as you can" },
      bpm: 108,
      tolCents: 48,
      beatsVisible: 5.5,
      kit: "modern-pop",
      fallbackKit: "folk",
      grooveId: "synth-nu-disco",
      phrasePreview: false,
      melody: DOREMI_DATA.melody,
      gates: DOREMI_DATA.gates
    },
    "song-twinkle": {
      id: "song-twinkle",
      songId: "song-twinkle",
      isSong: true,
      octaveFold: true,
      baseMidi: 60,
      keyOffset: 0,
      shortName: { "zh-Hant": "小星星", en: "Twinkle" },
      name: { "zh-Hant": "名曲・小星星", en: "Song · Twinkle Star" },
      sub: { "zh-Hant": "經典旋律闖關・過關旋律回放", en: "Classic melody rush · full playback on clear" },
      bpm: 104,
      tolCents: 46,
      beatsVisible: 5.5,
      kit: "indie",
      fallbackKit: "folk",
      grooveId: "taipei-indie-groove",
      phrasePreview: false,
      melody: TWINKLE_DATA.melody,
      gates: TWINKLE_DATA.gates
    },
    "song-ode": {
      id: "song-ode",
      songId: "song-ode",
      isSong: true,
      octaveFold: true,
      baseMidi: 60,
      keyOffset: 0,
      shortName: { "zh-Hant": "歡樂頌", en: "Ode to Joy" },
      name: { "zh-Hant": "名曲・歡樂頌", en: "Song · Ode to Joy" },
      sub: { "zh-Hant": "貝多芬經典樂句・穩鎖音高", en: "Beethoven melody · lock every note" },
      bpm: 112,
      tolCents: 44,
      beatsVisible: 5.5,
      kit: "modern-pop",
      fallbackKit: "folk",
      grooveId: "synth-nu-disco",
      phrasePreview: false,
      melody: ODE_DATA.melody,
      gates: ODE_DATA.gates
    },
    "song-birthday": {
      id: "song-birthday",
      songId: "song-birthday",
      isSong: true,
      octaveFold: true,
      baseMidi: 60,
      keyOffset: 5, /* F major: 60=Sol, 62=La, 64=Si, 65=Do, 67=Re, 69=Mi, 70=Fa */
      shortName: { "zh-Hant": "生日快樂", en: "Birthday" },
      name: { "zh-Hant": "名曲・生日快樂", en: "Song · Happy Birthday" },
      sub: { "zh-Hant": "完整唱完送祝福・自動回放", en: "Sing the full song · replay on clear" },
      bpm: 116,
      tolCents: 44,
      beatsVisible: 5.2,
      kit: "modern-pop",
      fallbackKit: "folk",
      grooveId: "synth-nu-disco",
      phrasePreview: false,
      melody: BIRTHDAY_DATA.melody,
      gates: BIRTHDAY_DATA.gates
    },
    lv1: {
      id: "lv1",
      name: { "zh-Hant": "Lv.1 暖身定音", en: "Lv.1 · Steady Hold" },
      sub: { "zh-Hant": "長音穩穿通道", en: "Hold a steady note through the gate" },
      bpm: 92,
      tolCents: 55,
      beatsVisible: 6.0,
      kit: "indie",
      fallbackKit: "folk",
      grooveId: "taipei-indie-groove",
      phrasePreview: false,
      gates: buildSequentialGates(4.0, [
        [0, 2.0, 1.5],
        [0, 2.0, 1.5],
        [2, 2.0, 1.5],
        [4, 2.0, 1.5],
        [2, 2.0, 1.5],
        [0, 2.5, 1.5]
      ])
    },
    lv2: {
      id: "lv2",
      name: { "zh-Hant": "Lv.2 五聲音階階梯", en: "Lv.2 · Pentatonic Steps" },
      sub: { "zh-Hant": "相對五聲音階爬梯", en: "Step up & down the pentatonic scale" },
      bpm: 98,
      tolCents: 48,
      beatsVisible: 6.0,
      kit: "indie",
      fallbackKit: "folk",
      grooveId: "taipei-indie-groove",
      phrasePreview: false,
      gates: buildSequentialGates(4.0, [
        [0, 1.5, 1.0],
        [2, 1.5, 1.0],
        [4, 1.5, 1.0],
        [7, 2.0, 1.0],
        [9, 2.0, 1.0],
        [7, 1.5, 1.0],
        [4, 1.5, 1.0],
        [0, 2.0, 1.25]
      ])
    },
    lv3: {
      id: "lv3",
      name: { "zh-Hant": "Lv.3 流行副歌跳進", en: "Lv.3 · Chorus Leaps" },
      sub: { "zh-Hant": "三度與五度副歌音程", en: "Pop chorus 3rd & 5th intervals" },
      bpm: 108,
      tolCents: 42,
      beatsVisible: 5.5,
      kit: "modern-pop",
      fallbackKit: "folk",
      grooveId: "synth-nu-disco",
      phrasePreview: false,
      gates: buildSequentialGates(4.0, [
        [0, 1.5, 1.0],
        [4, 1.5, 1.0],
        [7, 2.0, 1.0],
        [4, 1.5, 1.0],
        [9, 2.0, 1.0],
        [7, 1.5, 1.0],
        [5, 1.5, 1.0],
        [9, 2.0, 1.0],
        [4, 2.0, 1.25]
      ])
    },
    lv4: {
      id: "lv4",
      name: { "zh-Hant": "Lv.4 滑音 S 彎道", en: "Lv.4 · Glissando S-Curve" },
      sub: { "zh-Hant": "連續滑音貼線過彎", en: "Smooth vocal slides through S-curves" },
      bpm: 96,
      tolCents: 38,
      beatsVisible: 5.5,
      kit: "club",
      fallbackKit: "tape",
      grooveId: "afro-amapiano",
      phrasePreview: false,
      gates: buildSequentialGates(4.0, [
        [0, 2.5, 0.9, 4],
        [4, 1.5, 0.9, 2],
        [2, 2.5, 0.9, 7],
        [7, 2.0, 0.9, 4],
        [4, 2.5, 0.9, 9],
        [9, 2.0, 0.9, 5],
        [5, 2.5, 1.25, 0]
      ])
    },
    lv5: {
      id: "lv5",
      name: { "zh-Hant": "Lv.5 八度懸崖", en: "Lv.5 · Octave Cliff" },
      sub: { "zh-Hant": "真假音轉換・八度大跳", en: "Clean octave leaps across registers" },
      bpm: 120,
      tolCents: 32,
      beatsVisible: 5.0,
      kit: "club",
      fallbackKit: "808",
      grooveId: "ukg-2step",
      phrasePreview: false,
      gates: buildSequentialGates(4.0, [
        [0, 1.5, 0.85],
        [12, 1.5, 0.85],
        [0, 1.5, 0.85],
        [7, 1.5, 0.85],
        [12, 1.5, 0.85],
        [5, 1.5, 0.85],
        [12, 1.5, 0.85],
        [4, 1.5, 0.85],
        [7, 1.5, 0.85],
        [12, 2.0, 1.25]
      ])
    },
    lv6: {
      id: "lv6",
      name: { "zh-Hant": "Lv.6 急速節奏連跳", en: "Lv.6 · Rapid Groove Jumps" },
      sub: { "zh-Hant": "高速鼓點切分音準挑戰", en: "Fast rhythmic intervals on the groove" },
      bpm: 132,
      tolCents: 25,
      beatsVisible: 4.5,
      kit: "modern-pop",
      fallbackKit: "arena",
      grooveId: "jpop-synco-drive",
      phrasePreview: true, /* P0-4: Pre-phrase arpeggio preview before rapid run */
      gates: buildSequentialGates(5.0, [
        [0, 1.0, 0.75],
        [2, 1.0, 0.75],
        [4, 1.0, 0.75],
        [7, 1.25, 0.75],
        [9, 1.0, 0.75],
        [12, 1.5, 0.75],
        [11, 1.25, 0.75],
        [9, 1.0, 0.75],
        [7, 1.0, 0.75],
        [4, 1.0, 0.75],
        [5, 1.25, 0.75],
        [12, 2.0, 1.25]
      ])
    }
  };

  function generateDailyPitchStage(dateStr) {
    var cleanDate = (typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr))
      ? dateStr
      : getLocalDateStr();
    var rng = mulberry32(fnv1a32("pd-pitch:" + cleanDate));

    var kits = [
      { kit: "modern-pop", fallbackKit: "folk", grooveId: "synth-nu-disco" },
      { kit: "club", fallbackKit: "808", grooveId: "ukg-2step" },
      { kit: "indie", fallbackKit: "folk", grooveId: "taipei-indie-groove" },
      { kit: "club", fallbackKit: "tape", grooveId: "afro-amapiano" }
    ];
    var pick = kits[Math.floor(rng() * kits.length)];
    var bpm = 96 + Math.floor(rng() * 15) * 2; /* 96..124 BPM */
    var pentatonic = [0, 2, 4, 5, 7, 9];
    var specs = [];
    var prevSemi = 0;

    /* 10 deterministic gates: includes 2 glissando S-curves (idx 3, 7) & 1 octave peak (idx 8) */
    for (var i = 0; i < 10; i += 1) {
      var semi, endSemi, len;
      var gap = 0.90;
      if (i === 0) {
        semi = 0;
        endSemi = 0;
        len = 1.75;
      } else if (i === 3 || i === 7) {
        semi = prevSemi;
        var candidates = pentatonic.filter(function (s) { return Math.abs(s - semi) >= 2 && Math.abs(s - semi) <= 7; });
        endSemi = candidates[Math.floor(rng() * candidates.length)];
        len = 2.25;
      } else if (i === 8) {
        semi = 12;
        endSemi = 12;
        len = 1.75;
      } else if (i === 9) {
        semi = rng() < 0.5 ? 7 : 0;
        endSemi = semi;
        len = 2.25;
        gap = 1.25;
      } else {
        var nextPool = pentatonic.filter(function (s) { return s !== prevSemi; });
        semi = nextPool[Math.floor(rng() * nextPool.length)];
        endSemi = semi;
        len = rng() < 0.45 ? 1.5 : 1.75;
      }
      specs.push([semi, len, gap, endSemi]);
      prevSemi = endSemi;
    }

    return {
      id: "daily",
      dateStr: cleanDate,
      name: { "zh-Hant": "每日同關挑戰", en: "Daily Pitch Run" },
      sub: { "zh-Hant": cleanDate + " · 全球同譜", en: cleanDate + " · Same course worldwide" },
      bpm: bpm,
      tolCents: 36,
      beatsVisible: 5.2,
      kit: pick.kit,
      fallbackKit: pick.fallbackKit,
      grooveId: pick.grooveId,
      phrasePreview: false,
      gates: buildSequentialGates(4.0, specs)
    };
  }

  function createEndlessStage() {
    return {
      id: "endless",
      endless: true,
      name: { "zh-Hant": "無盡開嗓模式", en: "Endless Warmup" },
      sub: { "zh-Hant": "自由練習・越唱越精準", en: "Progressive warmup & pitch trainer" },
      bpm: 96,
      tolCents: 50,
      beatsVisible: 5.5,
      kit: "indie",
      fallbackKit: "folk",
      grooveId: "taipei-indie-groove",
      phrasePreview: false,
      gates: buildSequentialGates(4.0, [
        [0, 2.0, 1.1],
        [2, 1.75, 1.0],
        [4, 1.75, 1.0],
        [7, 2.0, 1.1]
      ])
    };
  }

  function appendEndlessPhrase(gates, phraseIndex, currentBpm) {
    var last = gates[gates.length - 1];
    var cursor = last ? (last.beat + last.len + 1.1) : 4.0;
    var rng = mulberry32(fnv1a32("pd-endless:" + phraseIndex + ":" + Math.round(currentBpm)));
    var allowOctave = phraseIndex >= 2;
    var pool = allowOctave ? [0, 2, 4, 5, 7, 9, 12] : [0, 2, 4, 5, 7, 9];
    var prev = last ? last.endSemi : 0;

    for (var i = 0; i < 4; i += 1) {
      var isGliss = (phraseIndex >= 1 && i === 2);
      var semi, endSemi;
      if (isGliss) {
        semi = clamp(prev, 0, 9);
        var glissTargets = [0, 2, 4, 7, 9].filter(function (s) { return Math.abs(s - semi) >= 2 && Math.abs(s - semi) <= 5; });
        endSemi = glissTargets[Math.floor(rng() * glissTargets.length)];
      } else {
        var opts = pool.filter(function (s) { return s !== prev && Math.abs(s - prev) <= (allowOctave ? 12 : 7); });
        semi = opts[Math.floor(rng() * opts.length)];
        endSemi = semi;
      }
      var len = isGliss ? 2.25 : (phraseIndex >= 3 ? 1.5 : 1.75);
      var gap = phraseIndex >= 3 ? 0.9 : 1.0;
      gates.push({
        index: gates.length,
        beat: Math.round(cursor * 1000) / 1000,
        len: len,
        semi: semi,
        endSemi: endSemi,
        gliss: endSemi !== semi
      });
      cursor += len + gap;
      prev = endSemi;
    }
  }

  function cloneStage(stage) {
    var gatesCopy = [];
    for (var i = 0; i < stage.gates.length; i += 1) {
      var g = stage.gates[i];
      gatesCopy.push({
        index: i,
        beat: g.beat,
        len: g.len,
        semi: g.semi,
        endSemi: g.endSemi,
        gliss: Boolean(g.gliss)
      });
    }
    var melodyCopy = null;
    if (Array.isArray(stage.melody)) {
      melodyCopy = [];
      for (var m = 0; m < stage.melody.length; m += 1) {
        melodyCopy.push({
          midi: stage.melody[m].midi,
          durBeats: stage.melody[m].durBeats
        });
      }
    }
    return {
      id: stage.id,
      songId: stage.songId || null,
      isSong: Boolean(stage.isSong),
      octaveFold: Boolean(stage.octaveFold),
      baseMidi: typeof stage.baseMidi === "number" ? stage.baseMidi : 60,
      keyOffset: typeof stage.keyOffset === "number" ? stage.keyOffset : 0,
      dateStr: stage.dateStr || null,
      endless: Boolean(stage.endless),
      shortName: stage.shortName || null,
      name: stage.name,
      sub: stage.sub,
      bpm: stage.bpm,
      tolCents: stage.tolCents,
      beatsVisible: stage.beatsVisible,
      kit: stage.kit,
      fallbackKit: stage.fallbackKit,
      grooveId: stage.grooveId,
      phrasePreview: Boolean(stage.phrasePreview),
      melody: melodyCopy,
      gates: gatesCopy
    };
  }

  function buildRunMelody(stage, tonicMidi) {
    var tonic = typeof tonicMidi === "number" && isFinite(tonicMidi) ? tonicMidi : TONIC_DEFAULT_MIDI;
    var out = [];
    if (stage && Array.isArray(stage.melody) && stage.melody.length > 0) {
      var base = typeof stage.baseMidi === "number" ? stage.baseMidi : 60;
      for (var i = 0; i < stage.melody.length; i += 1) {
        out.push({
          midi: tonic + (stage.melody[i].midi - base),
          durBeats: stage.melody[i].durBeats
        });
      }
      return out;
    }
    var gates = (stage && stage.gates) ? stage.gates : [];
    for (var j = 0; j < gates.length; j += 1) {
      out.push({
        midi: tonic + gates[j].semi,
        durBeats: Math.max(0.5, Math.min(2.0, gates[j].len || 1.0))
      });
    }
    return out;
  }

  function getStage(stageId, dateStr) {
    var id = String(stageId || "doremi").toLowerCase();
    if (id === "doremi") return cloneStage(STAGE_PRESETS.doremi);
    if (id === "song-twinkle" || id === "twinkle") return cloneStage(STAGE_PRESETS["song-twinkle"]);
    if (id === "song-ode" || id === "ode") return cloneStage(STAGE_PRESETS["song-ode"]);
    if (id === "song-birthday" || id === "birthday") return cloneStage(STAGE_PRESETS["song-birthday"]);
    if (id === "1" || id === "lv1") return cloneStage(STAGE_PRESETS.lv1);
    if (id === "2" || id === "lv2") return cloneStage(STAGE_PRESETS.lv2);
    if (id === "3" || id === "lv3") return cloneStage(STAGE_PRESETS.lv3);
    if (id === "4" || id === "lv4") return cloneStage(STAGE_PRESETS.lv4);
    if (id === "5" || id === "lv5") return cloneStage(STAGE_PRESETS.lv5);
    if (id === "6" || id === "lv6") return cloneStage(STAGE_PRESETS.lv6);
    if (id === "daily") return generateDailyPitchStage(dateStr);
    if (id === "endless") return createEndlessStage();
    return cloneStage(STAGE_PRESETS.doremi);
  }

  var STAGES_META = [
    {
      id: "doremi", songId: "doremi", isSong: true, octaveFold: true, badge: "RUSH",
      shortName: STAGE_PRESETS.doremi.shortName, name: STAGE_PRESETS.doremi.name,
      sub: STAGE_PRESETS.doremi.sub, bpm: STAGE_PRESETS.doremi.bpm, tolCents: STAGE_PRESETS.doremi.tolCents
    },
    {
      id: "song-twinkle", songId: "song-twinkle", isSong: true, octaveFold: true, badge: "SONG",
      shortName: STAGE_PRESETS["song-twinkle"].shortName, name: STAGE_PRESETS["song-twinkle"].name,
      sub: STAGE_PRESETS["song-twinkle"].sub, bpm: STAGE_PRESETS["song-twinkle"].bpm, tolCents: STAGE_PRESETS["song-twinkle"].tolCents
    },
    {
      id: "song-ode", songId: "song-ode", isSong: true, octaveFold: true, badge: "SONG",
      shortName: STAGE_PRESETS["song-ode"].shortName, name: STAGE_PRESETS["song-ode"].name,
      sub: STAGE_PRESETS["song-ode"].sub, bpm: STAGE_PRESETS["song-ode"].bpm, tolCents: STAGE_PRESETS["song-ode"].tolCents
    },
    {
      id: "song-birthday", songId: "song-birthday", isSong: true, octaveFold: true, badge: "SONG",
      shortName: STAGE_PRESETS["song-birthday"].shortName, name: STAGE_PRESETS["song-birthday"].name,
      sub: STAGE_PRESETS["song-birthday"].sub, bpm: STAGE_PRESETS["song-birthday"].bpm, tolCents: STAGE_PRESETS["song-birthday"].tolCents
    },
    { id: "daily", name: { "zh-Hant": "每日同關", en: "Daily" }, sub: { "zh-Hant": "全球同譜・每日更新", en: "Daily global seed" }, bpm: 108, tolCents: 36, badge: "DAILY" },
    { id: "lv1", name: STAGE_PRESETS.lv1.name, sub: STAGE_PRESETS.lv1.sub, bpm: STAGE_PRESETS.lv1.bpm, tolCents: STAGE_PRESETS.lv1.tolCents },
    { id: "lv2", name: STAGE_PRESETS.lv2.name, sub: STAGE_PRESETS.lv2.sub, bpm: STAGE_PRESETS.lv2.bpm, tolCents: STAGE_PRESETS.lv2.tolCents },
    { id: "lv3", name: STAGE_PRESETS.lv3.name, sub: STAGE_PRESETS.lv3.sub, bpm: STAGE_PRESETS.lv3.bpm, tolCents: STAGE_PRESETS.lv3.tolCents },
    { id: "lv4", name: STAGE_PRESETS.lv4.name, sub: STAGE_PRESETS.lv4.sub, bpm: STAGE_PRESETS.lv4.bpm, tolCents: STAGE_PRESETS.lv4.tolCents },
    { id: "lv5", name: STAGE_PRESETS.lv5.name, sub: STAGE_PRESETS.lv5.sub, bpm: STAGE_PRESETS.lv5.bpm, tolCents: STAGE_PRESETS.lv5.tolCents },
    { id: "lv6", name: STAGE_PRESETS.lv6.name, sub: STAGE_PRESETS.lv6.sub, bpm: STAGE_PRESETS.lv6.bpm, tolCents: STAGE_PRESETS.lv6.tolCents },
    { id: "endless", name: { "zh-Hant": "無盡開嗓", en: "Endless" }, sub: { "zh-Hant": "自由練習・越唱越準", en: "Progressive warmup" }, bpm: 96, tolCents: 50 }
  ];

  var ALLOWED_STAGE_IDS = {};
  for (var _si = 0; _si < STAGES_META.length; _si += 1) {
    ALLOWED_STAGE_IDS[STAGES_META[_si].id] = true;
  }

  function sanitizeStageIdForTelemetry(id) {
    var clean = String(id || "doremi").toLowerCase();
    return ALLOWED_STAGE_IDS[clean] ? clean : "doremi";
  }

  /**
   * Exact smoothstep interpolation shared identically by collision engine & canvas renderer.
   */
  function evaluateGateTargetSemi(gate, runBeat) {
    if (!gate) return 0;
    var startSemi = (typeof gate.semi === "number" && isFinite(gate.semi)) ? gate.semi : 0;
    var endSemi = (typeof gate.endSemi === "number" && isFinite(gate.endSemi)) ? gate.endSemi : startSemi;
    if (endSemi === startSemi) return startSemi;
    var u = clamp((runBeat - gate.beat) / Math.max(0.001, gate.len), 0, 1);
    var s = u * u * (3 - 2 * u);
    return startSemi + (endSemi - startSemi) * s;
  }

  /**
   * P0-4 Strict Guide Tone Schedule Builder (exported for Gate P4-1 verification):
   * - Individual pre-gate guide plays ONLY when gapSec >= 0.34s
   * - Strictly satisfies: guideStart >= prevGateEnd + 0.02 AND guideEnd <= nextGateStart - 0.14
   * - Stages with phrasePreview (Lv.6) play a crisp pre-phrase preview during intro lead-in
   *   ending strictly <= gate[0].startSec - 0.20s, and suppress mid-phrase speaker guides
   */
  function computeGuideSchedule(stage, tonicMidi, opts) {
    var o = opts || {};
    var speakerSafe = o.speakerSafe !== false;
    var beatSec = 60 / Math.max(40, stage.bpm || 96);
    var tonic = typeof tonicMidi === "number" ? tonicMidi : TONIC_DEFAULT_MIDI;
    var gates = stage.gates || [];
    var events = [];

    if (!gates.length) return events;

    /* Pre-phrase arpeggio preview (e.g. Lv.6 rapid jumps) inside intro lead-in */
    if (stage.phrasePreview) {
      var firstStartSec = gates[0].beat * beatSec;
      var previewCount = Math.min(4, gates.length);
      var noteDur = 0.20;
      var stepGap = 0.28;
      var totalPreviewSpan = (previewCount - 1) * stepGap + noteDur;
      var previewStart = Math.max(0.18, firstStartSec - 0.24 - totalPreviewSpan);
      if (previewStart + totalPreviewSpan <= firstStartSec - 0.18) {
        for (var p = 0; p < previewCount; p += 1) {
          var ps = previewStart + p * stepGap;
          var pe = Math.min(ps + noteDur, firstStartSec - 0.18);
          events.push({
            type: "preview",
            gateIndex: p,
            startSec: ps,
            endSec: pe,
            startBeat: ps / beatSec,
            endBeat: pe / beatSec,
            midi: tonic + gates[p].semi,
            freqHz: midiToFreq(tonic + gates[p].semi)
          });
        }
      }
      if (speakerSafe) return events;
    }

    for (var i = 0; i < gates.length; i += 1) {
      var g = gates[i];
      var prevEndSec = i > 0 ? (gates[i - 1].beat + gates[i - 1].len) * beatSec : 0;
      var nextStartSec = g.beat * beatSec;
      var gapSec = nextStartSec - prevEndSec;

      if (gapSec < 0.34) continue; /* P0-4: never risk bleeding into adjacent gate */

      var maxDur = Math.min(0.24, gapSec - 0.16);
      if (maxDur < 0.10) continue;

      var guideEndSec = nextStartSec - 0.14;
      var guideStartSec = Math.max(prevEndSec + 0.02, guideEndSec - maxDur);
      if (i === 0 && guideStartSec < 0.18) {
        /* Respect >=160ms DAC warm-up before first audio event */
        guideStartSec = Math.min(0.18, guideEndSec - 0.10);
      }
      if (guideEndSec - guideStartSec < 0.08) continue;

      events.push({
        type: "guide",
        gateIndex: i,
        startSec: guideStartSec,
        endSec: guideEndSec,
        startBeat: guideStartSec / beatSec,
        endBeat: guideEndSec / beatSec,
        midi: tonic + g.semi,
        freqHz: midiToFreq(tonic + g.semi)
      });
    }

    return events;
  }

  /* --------------------------------------------------------------------------
   * 5. HEADLESS COLLISION, RUSH LOCK-ON, VIBRATO FORGIVENESS & SCORING CORE
   *    (Directly testable in Node for Gate P2-2, P2-3 & v37 Rush/Octave tests)
   * -------------------------------------------------------------------------- */

  var VIB_CAP = 24;
  var HIT_STOP_SEC = 0.42;       /* 420ms "走音急煞 / BONK!" freeze-frame */
  var POST_HIT_GRACE_SEC = 0.90; /* 900ms recovery grace after a crash */
  var WALL_CRASH_SEC = 0.145;    /* Sustained off-pitch duration to trigger crash */
  var SILENT_MISS_SEC = 0.150;   /* Sustained silence inside active scoring zone */

  function computeGrade(cleared, totalGates, avgAbsCents, allCleared) {
    var ratio = totalGates > 0 ? cleared / totalGates : 0;
    var hasAvg = (typeof avgAbsCents === "number" && isFinite(avgAbsCents));
    if (allCleared && hasAvg && avgAbsCents <= 12) return "S+";
    if (allCleared && hasAvg && avgAbsCents <= 20) return "S";
    if (ratio >= 0.80 || (allCleared && hasAvg && avgAbsCents <= 30)) return "A";
    if (ratio >= 0.50) return "B";
    return "C";
  }

  function computeRushGrade(cleared, totalWalls, avgAbsCents, timeMs, allCleared) {
    if (!allCleared) {
      return computeGrade(cleared, totalWalls, avgAbsCents, false);
    }
    var hasAvg = (typeof avgAbsCents === "number" && isFinite(avgAbsCents));
    var secPerWall = (Math.max(1, timeMs || 1) / 1000) / Math.max(1, totalWalls);
    if (hasAvg && (avgAbsCents <= 12 || (avgAbsCents <= 18 && secPerWall <= 1.25))) return "S+";
    if (hasAvg && (avgAbsCents <= 22 || (avgAbsCents <= 26 && secPerWall <= 1.85))) return "S";
    if (hasAvg && (avgAbsCents <= 34 || secPerWall <= 2.6)) return "A";
    return "B";
  }

  function createPitchGameCore(stageInput, opts) {
    var o = opts || {};
    var stage = cloneStage(stageInput);
    var variant = o.variant === "rush" ? "rush" : "survival";
    var tonicMidi = foldMidiToTonicRange(typeof o.tonicMidi === "number" ? o.tonicMidi : TONIC_DEFAULT_MIDI);
    var maxLives = o.suddenDeath ? 1 : (typeof o.maxLives === "number" ? o.maxLives : 3);
    var inputMode = o.inputMode === "touch" ? "touch" : "voice";
    var octaveFold = typeof o.octaveFold === "boolean" ? o.octaveFold : Boolean(stage.octaveFold);
    var lockHoldSec = (typeof o.lockHoldSec === "number" && o.lockHoldSec > 0.05) ? o.lockHoldSec : RUSH_LOCK_HOLD_SEC;
    var transitionDurSec = (typeof o.transitionDurSec === "number" && o.transitionDurSec >= 0) ? o.transitionDurSec : RUSH_WALL_TRANSITION_SEC;

    var state = {
      variant: variant,
      stage: stage,
      tonicMidi: tonicMidi,
      octaveFold: octaveFold,
      bpm: stage.bpm,
      tolCents: stage.tolCents,
      beatsVisible: stage.beatsVisible,
      maxLives: maxLives,
      lives: maxLives,
      inputMode: inputMode,
      runUsedTouch: inputMode === "touch",
      voiceFrames: 0,
      runBeat: 0,
      elapsedSec: 0,
      timeMs: 0,
      hitStopRemaining: 0,
      invulnRemaining: 0,
      combo: 0,
      maxCombo: 0,
      cleared: 0,
      score: 0,
      finished: false,
      aborted: false,
      abortReason: null,
      activeGateIdx: variant === "rush" && stage.gates.length > 0 ? 0 : -1,
      activeWallIdx: 0,
      lastEnteredGateIdx: variant === "rush" && stage.gates.length > 0 ? 0 : -1,
      /* Rush mode wall-pushing state */
      lockHoldSec: lockHoldSec,
      transitionDurSec: transitionDurSec,
      lockSec: 0,
      lockProgress: 0,
      wallTransitionSec: 0,
      wallAbsErrSum: 0,
      wallAbsErrCount: 0,
      offPitchBounces: 0,
      wallStartElapsedSec: 0,
      /* Survival mode gate-collision state */
      wallContactSec: 0,
      gateSilentSec: 0,
      gateElapsedSec: 0,
      gateScoredSec: 0,
      gateVoicedSec: 0,
      gateAbsErrSum: 0,
      gateAbsErrCount: 0,
      totalAbsErrSum: 0,
      totalAbsErrCount: 0,
      endlessPhraseIdx: 1,
      currentZone: "idle",
      currentErrCents: 0,
      lastCrash: null,
      crashMarkers: [],
      gateStates: [],
      rawTrace: [],
      lastTraceBeat: -99,
      /* 180ms vibrato moving-average ring buffer (zero GC) */
      vibErr: new Float32Array(VIB_CAP),
      vibTime: new Float64Array(VIB_CAP),
      vibHead: 0,
      vibCount: 0
    };

    function initGateStateEntry(idx) {
      return {
        index: idx,
        status: "pending", /* pending | active | perfect | good | crash */
        crashed: false,
        meanAbsCents: 0,
        wallTimeMs: 0
      };
    }

    for (var gi = 0; gi < stage.gates.length; gi += 1) {
      state.gateStates.push(initGateStateEntry(gi));
    }
    if (variant === "rush" && state.gateStates.length > 0) {
      state.gateStates[0].status = "active";
    }

    function resetVibratoRing() {
      state.vibHead = 0;
      state.vibCount = 0;
    }

    function pushVibratoSample(errCents, timeSec) {
      state.vibErr[state.vibHead] = errCents;
      state.vibTime[state.vibHead] = timeSec;
      state.vibHead = (state.vibHead + 1) % VIB_CAP;
      if (state.vibCount < VIB_CAP) state.vibCount += 1;
    }

    function getVibrato180Mean(nowSec) {
      var sum = 0;
      var cnt = 0;
      for (var i = 0; i < state.vibCount; i += 1) {
        var idx = (state.vibHead - 1 - i + VIB_CAP) % VIB_CAP;
        if ((nowSec - state.vibTime[idx]) <= 0.180) {
          sum += state.vibErr[idx];
          cnt += 1;
        }
      }
      return { mean: cnt > 0 ? (sum / cnt) : 0, count: cnt };
    }

    function findActiveGateIndex(beat) {
      var gates = state.stage.gates;
      for (var i = 0; i < gates.length; i += 1) {
        var g = gates[i];
        if (beat >= g.beat && beat <= g.beat + g.len) return i;
      }
      return -1;
    }

    function recordTracePoint(beat, userMidi, targetSemi, errCents, zone, voiced) {
      if (beat - state.lastTraceBeat < 0.08) return;
      state.lastTraceBeat = beat;
      var cardZone = (zone === "cracked" || zone === "silent") ? "crash" : zone;
      var displaySemi = null;
      if (voiced) {
        if (state.octaveFold && targetSemi !== null && isFinite(targetSemi)) {
          displaySemi = Math.round((targetSemi + (errCents || 0) / 100) * 100) / 100;
        } else {
          displaySemi = Math.round((userMidi - state.tonicMidi) * 100) / 100;
        }
      }
      state.rawTrace.push({
        beat: Math.round(beat * 100) / 100,
        semi: displaySemi,
        targetSemi: targetSemi !== null ? Math.round(targetSemi * 100) / 100 : null,
        errCents: voiced && errCents !== null ? Math.round(errCents) : null,
        zone: cardZone,
        voiced: Boolean(voiced)
      });
    }

    function finalizeGate(idx, events) {
      if (idx < 0 || idx >= state.gateStates.length) return;
      var gs = state.gateStates[idx];
      if (gs.status !== "pending" && gs.status !== "active") return;
      if (gs.crashed) {
        gs.status = "crash";
        return;
      }
      var coverage = state.gateScoredSec > 0.02
        ? (state.gateVoicedSec / state.gateScoredSec)
        : (state.gateVoicedSec > 0 ? 1 : 0);
      var gateAvg = state.gateAbsErrCount > 0 ? (state.gateAbsErrSum / state.gateAbsErrCount) : 999;
      gs.meanAbsCents = Math.round(gateAvg);

      if (coverage >= 0.58 && gateAvg <= state.tolCents + 15) {
        var isPerfect = gateAvg <= state.tolCents * 0.55;
        gs.status = isPerfect ? "perfect" : "good";
        state.cleared += 1;
        state.combo += 1;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        state.score += Math.round((isPerfect ? 140 : 100) + Math.min(state.combo, 12) * 15);
        events.push({
          type: "gate-pass",
          gateIndex: idx,
          perfect: isPerfect,
          combo: state.combo,
          meanAbsCents: gs.meanAbsCents
        });

        /* Endless mode progression: every 4 cleared gates, tighten tolerance & speed up */
        if (state.stage.endless && state.cleared % 4 === 0) {
          state.tolCents = Math.max(22, state.tolCents - 2);
          state.bpm = Math.min(136, state.bpm + 4);
          state.beatsVisible = Math.max(4.2, state.beatsVisible - 0.15);
          events.push({ type: "endless-levelup", bpm: state.bpm, tolCents: state.tolCents });
        }
      } else {
        /* Anti-cheat fallback: insufficient voiced coverage through short gate */
        gs.status = "crash";
        gs.crashed = true;
        state.combo = 0;
      }
    }

    function triggerCrash(idx, gate, userMidi, targetSemi, errCents, reason, events) {
      var gs = state.gateStates[idx];
      gs.crashed = true;
      gs.status = "crash";
      state.lives = Math.max(0, state.lives - 1);
      state.combo = 0;
      state.hitStopRemaining = HIT_STOP_SEC;
      state.invulnRemaining = POST_HIT_GRACE_SEC;
      state.wallContactSec = 0;
      state.gateSilentSec = 0;

      var crashSemi = (reason !== "silent" && userMidi)
        ? Math.round((state.octaveFold ? (targetSemi + errCents / 100) : (userMidi - state.tonicMidi)) * 100) / 100
        : Math.round(targetSemi * 100) / 100;
      var crashRec = {
        gateIndex: idx,
        beat: Math.round(state.runBeat * 100) / 100,
        semi: crashSemi,
        targetSemi: Math.round(targetSemi * 100) / 100,
        userMidi: userMidi ? Math.round(userMidi * 100) / 100 : null,
        errCents: reason === "silent" ? 0 : Math.round(errCents),
        reason: reason
      };
      state.lastCrash = crashRec;
      state.crashMarkers.push(crashRec);
      events.push({ type: "crash", crash: crashRec, livesLeft: state.lives });
    }

    function downsampleTrace(raw, maxPts) {
      if (raw.length <= maxPts) return raw.slice();
      var out = [];
      var step = (raw.length - 1) / (maxPts - 1);
      for (var i = 0; i < maxPts; i += 1) {
        out.push(raw[Math.round(i * step)]);
      }
      return out;
    }

    function buildResult(aborted, abortReason) {
      var gates = state.stage.gates;
      var evaluatedCount = state.stage.endless
        ? Math.max(state.cleared + state.crashMarkers.length, 1)
        : gates.length;
      var avgAbs = state.totalAbsErrCount > 0
        ? Math.round(state.totalAbsErrSum / state.totalAbsErrCount)
        : null;
      var timeMs = Math.round(state.elapsedSec * 1000);
      var allCleared = state.variant === "rush"
        ? (!state.stage.endless && !aborted && state.cleared === gates.length)
        : (!state.stage.endless && !aborted && state.lives > 0 && state.cleared === gates.length);
      var grade = state.variant === "rush"
        ? computeRushGrade(state.cleared, evaluatedCount, avgAbs, timeMs, allCleared)
        : computeGrade(state.cleared, evaluatedCount, avgAbs, allCleared);
      var tier = RANK_TIERS[grade] || RANK_TIERS.C;

      var gateOutcomes = [];
      var gatesExport = [];
      var exportLimit = state.stage.endless
        ? Math.min(gates.length, Math.max(state.activeGateIdx + 2, state.cleared + state.crashMarkers.length + 1))
        : gates.length;

      for (var i = 0; i < exportLimit; i += 1) {
        var g = gates[i];
        var gs = state.gateStates[i];
        gateOutcomes.push(gs ? gs.status : "pending");
        gatesExport.push({
          beat: g.beat,
          len: g.len,
          semi: g.semi,
          endSemi: g.endSemi,
          tolCents: state.tolCents,
          status: gs ? gs.status : "pending"
        });
      }

      var worstCrash = null;
      for (var c = 0; c < state.crashMarkers.length; c += 1) {
        var cm = state.crashMarkers[c];
        if (!worstCrash || Math.abs(cm.errCents) >= Math.abs(worstCrash.errCents)) {
          worstCrash = cm;
        }
      }

      var lastGate = gatesExport[gatesExport.length - 1];
      var totalBeats = lastGate ? (lastGate.beat + lastGate.len + 1.0) : Math.max(8, state.runBeat);

      return {
        mode: "pitch",
        variant: state.variant,
        timeMs: timeMs,
        songId: state.stage.songId || null,
        melody: buildRunMelody(state.stage, state.tonicMidi),
        stageId: state.stage.id,
        stageName: state.stage.name,
        dateStr: state.stage.dateStr || null,
        bpm: Math.round(state.bpm),
        tolCents: Math.round(state.tolCents),
        tonicMidi: state.tonicMidi,
        tonicNote: midiToNoteName(state.tonicMidi),
        cleared: state.cleared,
        totalGates: evaluatedCount,
        allCleared: allCleared,
        livesLeft: state.lives,
        maxLives: state.maxLives,
        maxCombo: state.maxCombo,
        avgAbsCents: avgAbs,
        score: state.score,
        verifiedVoice: !state.runUsedTouch && state.voiceFrames > 0,
        inputMode: state.runUsedTouch ? "touch" : "voice",
        grade: grade,
        rankTitle: tier.title,
        rankComment: tier.comment,
        gateOutcomes: gateOutcomes,
        worstCrash: worstCrash,
        crashMarkers: state.crashMarkers.slice(),
        gates: gatesExport,
        trace: downsampleTrace(state.rawTrace, 160),
        totalBeats: Math.round(totalBeats * 100) / 100,
        aborted: Boolean(aborted),
        abortReason: abortReason || null
      };
    }

    function setInputMode(mode) {
      state.inputMode = mode === "touch" ? "touch" : "voice";
      if (state.inputMode === "touch") {
        state.runUsedTouch = true; /* Gate P6-2: anti-spoof permanent flag for this run */
      }
    }

    /**
     * Rush mode simulation step:
     * - One note per colored wall; no instant death on off-pitch
     * - Sustained on-pitch (~350ms, dt-normalized, vibrato-forgiving, octave-foldable)
     *   builds lockProgress 0->1 and shatters the wall
     * - guideMuted pauses lock accumulation while pre-wall chime decays (anti-bleed)
     */
    function stepRush(dt, voiced, cracked, userMidi, guideMuted, events) {
      state.elapsedSec += dt;
      state.timeMs = Math.round(state.elapsedSec * 1000);

      var gates = state.stage.gates;
      if (!gates.length || state.activeWallIdx >= gates.length) {
        state.finished = true;
        events.push({ type: "run-complete", result: buildResult(false, null) });
        return events;
      }

      var idx = state.activeWallIdx;
      var gate = gates[idx];
      var gs = state.gateStates[idx];
      state.activeGateIdx = idx;

      /* Smooth camera scroll into next wall after shattering previous wall */
      if (state.wallTransitionSec > 0) {
        state.wallTransitionSec = Math.max(0, state.wallTransitionSec - dt);
        state.currentZone = "grace";
        state.currentErrCents = 0;
        if (state.wallTransitionSec === 0) {
          state.wallStartElapsedSec = state.elapsedSec;
          var readyMidi = state.tonicMidi + gate.semi;
          events.push({
            type: "wall-ready",
            wallIndex: idx,
            targetSemi: gate.semi,
            targetMidi: readyMidi,
            solfege: semiToSolfege(gate.semi, state.stage.keyOffset),
            color: getSolfegeColor(gate.semi, state.stage.keyOffset)
          });
        }
        return events;
      }

      var targetSemi = gate.gliss
        ? (gate.semi + (gate.endSemi - gate.semi) * clamp(state.lockProgress, 0, 1))
        : gate.semi;
      var targetMidi = state.tonicMidi + targetSemi;
      var errCents = voiced ? computePitchErrorCents(userMidi, targetMidi, state.octaveFold) : 0;
      var absErr = Math.abs(errCents);
      var tol = state.tolCents;

      state.currentErrCents = errCents;

      if (voiced && !cracked) {
        pushVibratoSample(errCents, state.elapsedSec);
      }

      if (guideMuted) {
        /* P0-4 Rush acoustic gate: never allow guide chime bleed to charge lock-on */
        state.currentZone = "grace";
      } else if (!voiced) {
        state.lockSec = Math.max(0, state.lockSec - dt * 0.9);
        state.lockProgress = clamp(state.lockSec / state.lockHoldSec, 0, 1);
        state.currentZone = "idle";
      } else if (cracked) {
        state.lockSec = Math.max(0, state.lockSec - dt * 1.8);
        state.lockProgress = clamp(state.lockSec / state.lockHoldSec, 0, 1);
        state.currentZone = "cracked";
        state.offPitchBounces += 1;
      } else {
        var inTol = absErr <= tol;
        var vib = getVibrato180Mean(state.elapsedSec);
        var isVibSafe = !inTol && (absErr <= tol + 35) && vib.count >= 2 && Math.abs(vib.mean) <= tol * 0.85;

        if (inTol || isVibSafe) {
          state.lockSec += dt;
          state.lockProgress = clamp(state.lockSec / state.lockHoldSec, 0, 1);
          state.wallAbsErrSum += absErr;
          state.wallAbsErrCount += 1;
          state.totalAbsErrSum += absErr;
          state.totalAbsErrCount += 1;
          state.currentZone = absErr <= tol * 0.55 ? "perfect" : (inTol ? "good" : "vibrato");
        } else {
          state.lockSec = Math.max(0, state.lockSec - dt * 1.4);
          state.lockProgress = clamp(state.lockSec / state.lockHoldSec, 0, 1);
          state.currentZone = errCents > 0 ? "sharp" : "flat";
          state.offPitchBounces += 1;
        }
      }

      /* Map logical runBeat across gate interval so 9:16/1:1 battle card waveform renders cleanly */
      var mappedBeat = gate.beat + state.lockProgress * gate.len;
      if (mappedBeat > state.runBeat) state.runBeat = mappedBeat;
      recordTracePoint(mappedBeat, userMidi, targetSemi, errCents, state.currentZone, voiced && !guideMuted);

      /* Check wall shatter (~350ms continuous lock) */
      if (state.lockSec >= state.lockHoldSec) {
        var wallAvg = state.wallAbsErrCount > 0 ? (state.wallAbsErrSum / state.wallAbsErrCount) : 0;
        var isPerfect = wallAvg <= tol * 0.55;
        gs.status = isPerfect ? "perfect" : "good";
        gs.meanAbsCents = Math.round(wallAvg);
        gs.wallTimeMs = Math.round((state.elapsedSec - state.wallStartElapsedSec) * 1000);

        state.cleared += 1;
        state.combo += 1;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        state.score += Math.round((isPerfect ? 150 : 110) + Math.min(state.combo, 16) * 15);

        events.push({
          type: "wall-break",
          wallIndex: idx,
          gateIndex: idx,
          perfect: isPerfect,
          combo: state.combo,
          meanAbsCents: gs.meanAbsCents,
          targetSemi: gate.endSemi,
          targetMidi: state.tonicMidi + gate.endSemi,
          solfege: semiToSolfege(gate.semi, state.stage.keyOffset),
          color: getSolfegeColor(gate.semi, state.stage.keyOffset)
        });

        state.lockSec = 0;
        state.lockProgress = 0;
        state.wallAbsErrSum = 0;
        state.wallAbsErrCount = 0;
        resetVibratoRing();

        if (state.stage.endless) {
          state.activeWallIdx += 1;
          if (state.stage.gates.length - state.activeWallIdx < 4) {
            var prevLen = state.stage.gates.length;
            appendEndlessPhrase(state.stage.gates, state.endlessPhraseIdx, state.bpm);
            state.endlessPhraseIdx += 1;
            for (var ni = prevLen; ni < state.stage.gates.length; ni += 1) {
              state.gateStates.push(initGateStateEntry(ni));
            }
            events.push({ type: "endless-phrase", fromIndex: prevLen });
          }
          if (state.cleared % 4 === 0) {
            state.tolCents = Math.max(22, state.tolCents - 2);
            events.push({ type: "endless-levelup", bpm: state.bpm, tolCents: state.tolCents });
          }
          state.gateStates[state.activeWallIdx].status = "active";
          state.wallTransitionSec = state.transitionDurSec;
          if (state.wallTransitionSec === 0) {
            var nextEndGate = state.stage.gates[state.activeWallIdx];
            events.push({
              type: "wall-ready",
              wallIndex: state.activeWallIdx,
              targetSemi: nextEndGate.semi,
              targetMidi: state.tonicMidi + nextEndGate.semi,
              solfege: semiToSolfege(nextEndGate.semi, state.stage.keyOffset),
              color: getSolfegeColor(nextEndGate.semi, state.stage.keyOffset)
            });
          }
        } else if (state.activeWallIdx + 1 < gates.length) {
          state.activeWallIdx += 1;
          state.activeGateIdx = state.activeWallIdx;
          state.gateStates[state.activeWallIdx].status = "active";
          state.wallTransitionSec = state.transitionDurSec;
          if (state.wallTransitionSec === 0) {
            var nextGate = gates[state.activeWallIdx];
            events.push({
              type: "wall-ready",
              wallIndex: state.activeWallIdx,
              targetSemi: nextGate.semi,
              targetMidi: state.tonicMidi + nextGate.semi,
              solfege: semiToSolfege(nextGate.semi, state.stage.keyOffset),
              color: getSolfegeColor(nextGate.semi, state.stage.keyOffset)
            });
          }
        } else {
          state.activeGateIdx = -1;
          state.finished = true;
          events.push({ type: "run-complete", result: buildResult(false, null) });
        }
      }

      return events;
    }

    /**
     * Advance one simulation step.
     * @param {number} dtSec
     * @param {{ voiced: boolean, midi: number, cracked?: boolean, guideMuted?: boolean }} sample
     */
    function step(dtSec, sample) {
      var events = [];
      if (state.finished) return events;

      var dt = clamp(dtSec || (1 / 60), 0.001, 0.10);
      var voiced = Boolean(sample && sample.voiced);
      var cracked = Boolean(sample && sample.cracked);
      var userMidi = (sample && isFinite(sample.midi)) ? sample.midi : 0;
      var guideMuted = Boolean(sample && sample.guideMuted);

      if (voiced && state.inputMode === "voice") {
        state.voiceFrames += 1;
      }

      if (state.variant === "rush") {
        return stepRush(dt, voiced, cracked, userMidi, guideMuted, events);
      }

      /* ---- SURVIVAL VARIANT (v36 3-lives scrolling behavior 100% preserved) ---- */

      /* 420ms Hit-Stop freeze-frame */
      if (state.hitStopRemaining > 0) {
        state.hitStopRemaining = Math.max(0, state.hitStopRemaining - dt);
        if (state.hitStopRemaining === 0 && state.lives <= 0) {
          state.finished = true;
          events.push({ type: "run-complete", result: buildResult(false, null) });
        }
        return events;
      }

      if (state.invulnRemaining > 0) {
        state.invulnRemaining = Math.max(0, state.invulnRemaining - dt);
      }

      var beatSec = 60 / Math.max(40, state.bpm);
      state.elapsedSec += dt;
      state.timeMs = Math.round(state.elapsedSec * 1000);
      state.runBeat += dt / beatSec;

      /* Endless mode: keep at least 3 future gates buffered ahead of playhead */
      if (state.stage.endless) {
        var lastG = state.stage.gates[state.stage.gates.length - 1];
        if (!lastG || (lastG.beat - state.runBeat) < state.beatsVisible + 4) {
          var prevLen = state.stage.gates.length;
          appendEndlessPhrase(state.stage.gates, state.endlessPhraseIdx, state.bpm);
          state.endlessPhraseIdx += 1;
          for (var ni = prevLen; ni < state.stage.gates.length; ni += 1) {
            state.gateStates.push(initGateStateEntry(ni));
          }
          events.push({ type: "endless-phrase", fromIndex: prevLen });
        }
      }

      var prevActive = state.activeGateIdx;
      var curActive = findActiveGateIndex(state.runBeat);

      /* Exited previous gate */
      if (prevActive !== -1 && prevActive !== curActive) {
        finalizeGate(prevActive, events);
        state.wallContactSec = 0;
        state.gateSilentSec = 0;
        state.gateElapsedSec = 0;
        state.gateScoredSec = 0;
        state.gateVoicedSec = 0;
        state.gateAbsErrSum = 0;
        state.gateAbsErrCount = 0;
        resetVibratoRing();
      }

      /* Entered new gate */
      if (curActive !== -1 && curActive !== prevActive) {
        state.lastEnteredGateIdx = curActive;
        if (state.gateStates[curActive].status === "pending") {
          state.gateStates[curActive].status = "active";
        }
        state.wallContactSec = 0;
        state.gateSilentSec = 0;
        state.gateElapsedSec = 0;
        state.gateScoredSec = 0;
        state.gateVoicedSec = 0;
        state.gateAbsErrSum = 0;
        state.gateAbsErrCount = 0;
        resetVibratoRing();
        events.push({ type: "gate-enter", gateIndex: curActive });
      }
      state.activeGateIdx = curActive;

      if (curActive === -1) {
        /* Safe breath corridor between gates (Gate P2-3: 0 damage!) */
        state.wallContactSec = 0;
        state.gateSilentSec = 0;
        state.currentZone = voiced ? "free" : "idle";
        state.currentErrCents = 0;
        recordTracePoint(state.runBeat, userMidi, null, null, state.currentZone, voiced);
      } else {
        var gate = state.stage.gates[curActive];
        var gs = state.gateStates[curActive];
        var gateDurSec = gate.len * beatSec;
        var entryGraceSec = Math.min(0.120, gateDurSec * 0.18);
        var targetSemi = evaluateGateTargetSemi(gate, state.runBeat);
        var targetMidi = state.tonicMidi + targetSemi;
        var errCents = voiced ? computePitchErrorCents(userMidi, targetMidi, state.octaveFold) : 0;
        var absErr = Math.abs(errCents);
        var tol = state.tolCents;

        state.gateElapsedSec += dt;
        state.currentErrCents = errCents;

        /* Feed vibrato 180ms ring even during entry grace so singer's natural vibrato is known immediately */
        if (voiced) {
          pushVibratoSample(errCents, state.elapsedSec);
        }

        var inScoringWindow = !gs.crashed && !guideMuted &&
          state.invulnRemaining <= 0 &&
          state.gateElapsedSec >= entryGraceSec;

        if (!inScoringWindow) {
          /* Entry grace or post-hit invulnerability */
          state.currentZone = voiced
            ? (absErr <= tol ? "perfect" : (errCents > 0 ? "sharp" : "flat"))
            : "grace";
        } else {
          state.gateScoredSec += dt;

          if (!voiced || cracked) {
            if (cracked) {
              state.currentZone = "cracked";
              state.wallContactSec += dt;
              if (state.wallContactSec >= WALL_CRASH_SEC) {
                triggerCrash(curActive, gate, userMidi, targetSemi, errCents, "cracked", events);
              }
            } else {
              state.currentZone = "silent";
              state.gateSilentSec += dt;
              if (state.gateSilentSec >= SILENT_MISS_SEC) {
                triggerCrash(curActive, gate, userMidi, targetSemi, 0, "silent", events);
              }
            }
          } else {
            state.gateSilentSec = Math.max(0, state.gateSilentSec - dt * 3.0);
            state.gateVoicedSec += dt;
            state.gateAbsErrSum += absErr;
            state.gateAbsErrCount += 1;
            state.totalAbsErrSum += absErr;
            state.totalAbsErrCount += 1;

            if (absErr <= tol * 0.55) {
              state.currentZone = "perfect";
              state.wallContactSec = Math.max(0, state.wallContactSec - dt * 2.2);
            } else if (absErr <= tol) {
              state.currentZone = "good";
              state.wallContactSec = Math.max(0, state.wallContactSec - dt * 1.8);
            } else {
              /* P1-7 & Gate P2-2: 180ms Vibrato-Center Forgiveness */
              var vib = getVibrato180Mean(state.elapsedSec);
              var isVibratoSafe = (absErr <= tol + 35) &&
                vib.count >= 2 &&
                Math.abs(vib.mean) <= tol * 0.85;
              if (isVibratoSafe) {
                state.currentZone = "vibrato";
                state.wallContactSec = Math.max(0, state.wallContactSec - dt * 0.6);
              } else {
                state.currentZone = errCents > 0 ? "sharp" : "flat";
                state.wallContactSec += dt;
                if (state.wallContactSec >= WALL_CRASH_SEC) {
                  triggerCrash(curActive, gate, userMidi, targetSemi, errCents, errCents > 0 ? "sharp" : "flat", events);
                }
              }
            }
          }
        }

        recordTracePoint(state.runBeat, userMidi, targetSemi, errCents, state.currentZone, voiced);
      }

      /* Check stage completion (non-endless) */
      if (!state.stage.endless && state.stage.gates.length > 0) {
        var finalGate = state.stage.gates[state.stage.gates.length - 1];
        if (state.runBeat >= finalGate.beat + finalGate.len + 0.65) {
          if (state.activeGateIdx !== -1) {
            finalizeGate(state.activeGateIdx, events);
            state.activeGateIdx = -1;
          }
          state.finished = true;
          events.push({ type: "run-complete", result: buildResult(false, null) });
        }
      }

      return events;
    }

    return {
      state: state,
      step: step,
      setInputMode: setInputMode,
      buildResult: buildResult
    };
  }

  function createRushGameCore(stageInput, opts) {
    var merged = {};
    var o = opts || {};
    for (var k in o) {
      if (Object.prototype.hasOwnProperty.call(o, k)) merged[k] = o[k];
    }
    merged.variant = "rush";
    return createPitchGameCore(stageInput, merged);
  }

  /* --------------------------------------------------------------------------
   * 6. PocketPitchRunner — FULL BROWSER ENGINE, MIC LIFECYCLE & 60FPS CANVAS
   * -------------------------------------------------------------------------- */

  function createRunner(deps) {
    var d = deps || {};
    var canvas = d.canvas || null;
    var engine = d.engine || null;
    var tr = makeTranslator(d.t, d.getLang);
    var getLang = typeof d.getLang === "function" ? d.getLang : function () { return "zh-Hant"; };
    var getResolvedTheme = typeof d.getResolvedTheme === "function" ? d.getResolvedTheme : function () { return "calfskin"; };
    var setAudioSessionType = typeof d.setAudioSessionType === "function"
      ? d.setAudioSessionType
      : function (mode) {
        try {
          if (typeof navigator !== "undefined" && navigator.audioSession) {
            navigator.audioSession.type = mode;
          }
        } catch (_) {}
      };

    var active = false;
    var modeState = "idle"; /* idle | calibrating | running | finished */
    var variant = "rush";   /* "rush" (default v37 lock-on speedrun) | "survival" (v36 3-lives scrolling) */
    var inputMode = canUseMic() && !isInAppWebView() ? "voice" : "touch";
    var headphoneMode = false;
    var suddenDeath = false;
    var stageId = "doremi";
    var stageDateStr = null;
    var rivalTarget = null;
    var currentStage = getStage(stageId, stageDateStr);
    var tonicMidi = readSavedTonic();
    var runOutcomeTracked = false;

    /* YIN detector & calibration state (zeroAlloc: true for 0 GC per frame!) */
    var yinState = PocketPitchYIN.createState({ zeroAlloc: true, tonicMidi: tonicMidi });
    var calibrator = PocketPitchYIN.createTonicCalibrator();
    var noiseCalibSamples = [];
    var noiseCalibRemaining = 0;

    /* Web Audio mic chain & watchdog state */
    var micStream = null;
    var micSource = null;
    var micHpf = null;
    var micLpf = null;
    var micAnalyser = null;
    var micTimeBuf = null;
    var micByteBuf = null;
    var micWarmupRemaining = 0;
    var deadMicSec = 0;
    var deadMicAlerted = false;
    var bleedBeatCount = 0;
    var bleedAlerted = false;
    var noisyRoomAlerted = false;
    var recorderDest = null;
    var micRecGain = null;
    var guideBus = null;
    var activeSynthNodes = [];

    /* On-device Selfie Camera PIP state (never uploaded, 0ms track stop on disable/deactivate) */
    var camEnabled = false;
    var camStream = null;
    var camVideoEl = null;
    var camReqSeq = 0;

    /* Game loop & lookahead scheduler state */
    var gameCore = null;
    var rafId = 0;
    var schedTimerId = 0;
    var lastFramePerfMs = 0;
    var runStartAudioSec = 0;
    var lastTickAudioSec = 0;
    var runPausedAudioSec = 0;
    var boundCtx = null;
    var nextStepIndex = 0;
    var nextStepAudioSec = 0;
    var guideSchedule = [];
    var guideSchedIdx = 0;
    var lastGuideEndAudioSec = -10;
    var lastDrumHitAudioSec = -10;
    var rushChimeGateSec = 0;

    /* Touch steering state */
    var touchActive = false;
    var touchPointerId = null;
    var touchMidi = tonicMidi;

    /* Live visual telemetry, elastic ball & zero-GC particle pool (cap = 120) */
    var liveVoice = { voiced: false, midi: tonicMidi, rawMidi: tonicMidi, errCents: 0, zone: "idle", rms: 0, cracked: false, coasting: false };
    var trailRing = [];
    var maxTrailPts = 140;
    var flashBanner = null; /* { title, sub, tone, remainingSec, totalSec } */
    var gatePulseFx = [];   /* { x, y, beat, semi, age, maxAge, color, tone, isRush } */
    var animClockSec = 0;
    var breakLungeSec = 0;
    var lastBrokenWallFx = null; /* { semi, color, age } */
    var particles = [];
    for (var _pi = 0; _pi < PARTICLE_POOL_CAP; _pi += 1) {
      particles.push({
        active: false,
        x: 0, y: 0,
        vx: 0, vy: 0,
        size: 3,
        life: 0, maxLife: 0.5,
        color: "#FFFFFF",
        rot: 0, vrot: 0,
        shape: 0 /* 0: circle, 1: shard rect */
      });
    }
    var activeParticleCount = 0;

    var reducedMotion = false;
    var palette = THEME_FALLBACKS.calfskin;
    var canvasCssW = 360;
    var canvasCssH = 420;
    var canvasDpr = 1;
    var resizeObserver = null;
    var destroyed = false;

    function emitTelemetry(path) {
      if (typeof d.onTelemetry !== "function" || typeof path !== "string" || !path) return;
      try { d.onTelemetry(path); } catch (_) {}
    }

    function detectReducedMotion() {
      try {
        if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
          reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        }
      } catch (_) {
        reducedMotion = false;
      }
    }

    function refreshTheme() {
      var themeId = String(getResolvedTheme() || "calfskin");
      var fb = THEME_FALLBACKS[themeId] || THEME_FALLBACKS.calfskin;
      var next = {
        bg: fb.bg, surface: fb.surface, recessed: fb.recessed,
        line: fb.line, ink: fb.ink, inkMuted: fb.inkMuted, inkFaint: fb.inkFaint,
        accent: fb.accent, live: fb.live, rec: fb.rec,
        fontMono: FONT_MONO, fontSans: FONT_SANS
      };
      try {
        if (typeof window !== "undefined" && typeof document !== "undefined" && document.body && window.getComputedStyle) {
          var cs = window.getComputedStyle(document.body);
          var readVar = function (name, fallback) {
            var v = cs.getPropertyValue(name);
            return (v && v.trim()) ? v.trim() : fallback;
          };
          next.bg = readVar("--stage-bg", next.bg);
          next.surface = readVar("--stage-surface", next.surface);
          next.recessed = readVar("--stage-recessed", next.recessed);
          next.line = readVar("--stage-line", next.line);
          next.ink = readVar("--stage-ink", next.ink);
          next.inkMuted = readVar("--stage-ink-muted", next.inkMuted);
          next.inkFaint = readVar("--stage-ink-faint", next.inkFaint);
          next.accent = readVar("--stage-accent", next.accent);
          next.live = readVar("--stage-live", next.live);
          next.rec = readVar("--stage-rec", next.rec);
          next.fontMono = readVar("--font-mono", FONT_MONO);
          next.fontSans = readVar("--font-sans", FONT_SANS);
        }
      } catch (_) {}
      palette = next;
      if (active && modeState === "idle") renderFrame(0);
    }

    function emitState() {
      if (typeof d.onStateChange !== "function") return;
      var st = gameCore ? gameCore.state : null;
      try {
        d.onStateChange({
          state: modeState,
          variant: variant,
          camEnabled: camEnabled,
          inputMode: inputMode,
          headphoneMode: headphoneMode,
          stageId: stageId,
          songId: currentStage.songId || null,
          stageName: currentStage.name,
          dateStr: currentStage.dateStr || stageDateStr,
          tonicMidi: tonicMidi,
          tonicPreset: tonicMidi <= 51 ? "low" : (tonicMidi >= 58 ? "high" : "mid"),
          tonicNote: midiToNoteName(tonicMidi),
          tonicHz: Math.round(midiToFreq(tonicMidi)),
          lives: st ? st.lives : (suddenDeath ? 1 : 3),
          maxLives: st ? st.maxLives : (suddenDeath ? 1 : 3),
          combo: st ? st.combo : 0,
          cleared: st ? st.cleared : 0,
          totalGates: st ? st.stage.gates.length : currentStage.gates.length,
          timeMs: st ? st.timeMs : 0,
          lockProgress: st ? st.lockProgress : 0,
          avgAbsCents: st && st.totalAbsErrCount > 0 ? Math.round(st.totalAbsErrSum / st.totalAbsErrCount) : null,
          running: modeState === "running",
          calibrating: modeState === "calibrating",
          micActive: Boolean(micStream),
          verifiedVoice: st ? !st.runUsedTouch : (inputMode === "voice"),
          suddenDeath: suddenDeath
        });
      } catch (_) {}
    }

    function emitHud(badge, metric, feedback, tone, errCents, noteName) {
      if (typeof d.onHudUpdate !== "function") return;
      try {
        d.onHudUpdate({
          badge: badge || "",
          metric: metric || "",
          feedback: feedback || "",
          tone: tone || "idle",
          errCents: typeof errCents === "number" ? Math.round(errCents) : 0,
          noteName: noteName || ""
        });
      } catch (_) {}
    }

    function emitMicAlert(type, message, switchedToTouch) {
      if (typeof d.onMicAlert !== "function") return;
      try {
        d.onMicAlert({
          type: type,
          message: message,
          switchedToTouch: Boolean(switchedToTouch)
        });
      } catch (_) {}
    }

    function setBanner(title, sub, tone, durSec) {
      flashBanner = {
        title: title,
        sub: sub || "",
        tone: tone || "live",
        remainingSec: durSec || 1.1,
        totalSec: durSec || 1.1
      };
    }

    function pickPool(poolKey) {
      var lang = getLang();
      var pool = FEEDBACK_POOLS[poolKey];
      if (!pool) return "";
      var arr = pool[lang] || pool["zh-Hant"] || [];
      if (!arr.length) return "";
      return arr[Math.floor(Math.random() * arr.length)];
    }

    /* ----- Audio Bus, Guide Tone Synth, Rush Chimes & Melody Playback ----- */

    function ensureGuideBus() {
      if (!engine || !engine.ctx) return null;
      var ctx = engine.ctx;
      if (guideBus && guideBus.context === ctx) return guideBus;
      guideBus = ctx.createGain();
      guideBus.gain.value = 1.0;
      guideBus.connect(ctx.destination);
      if (recorderDest && recorderDest.context === ctx) {
        try { guideBus.connect(recorderDest); } catch (_) {}
      }
      return guideBus;
    }

    function stopAllSynthNodes() {
      var now = (engine && engine.ctx) ? engine.ctx.currentTime : 0;
      for (var i = 0; i < activeSynthNodes.length; i += 1) {
        var entry = activeSynthNodes[i];
        try {
          if (entry.gain) {
            entry.gain.gain.cancelScheduledValues(now);
            entry.gain.gain.setValueAtTime(0.0001, now);
          }
          if (entry.osc1) entry.osc1.stop(now + 0.01);
          if (entry.osc2) entry.osc2.stop(now + 0.01);
        } catch (_) {}
      }
      activeSynthNodes.length = 0;
    }

    function cleanupEndedSynthNodes(nowSec) {
      for (var i = activeSynthNodes.length - 1; i >= 0; i -= 1) {
        if (activeSynthNodes[i].endSec < nowSec - 0.05) {
          activeSynthNodes.splice(i, 1);
        }
      }
    }

    /**
     * Warm Electric Piano / Marimba Guide Tone (P0-4 strict hard cut at endAudioSec).
     */
    function scheduleGuideTone(freqHz, startAudioSec, endAudioSec, gainScale) {
      var bus = ensureGuideBus();
      if (!bus || !engine || !engine.ctx) return;
      var ctx = engine.ctx;
      var dur = endAudioSec - startAudioSec;
      if (dur < 0.05 || !isFinite(freqHz)) return;

      var baseGain = (inputMode === "voice" && !headphoneMode) ? 0.10 : 0.145;
      var peakGain = baseGain * (typeof gainScale === "number" ? gainScale : 1.0);
      var g = ctx.createGain();
      var lpf = ctx.createBiquadFilter();
      lpf.type = "lowpass";
      lpf.frequency.value = 1800;
      lpf.Q.value = 0.7;

      var osc1 = ctx.createOscillator();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(freqHz, startAudioSec);

      var osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(freqHz * 2, startAudioSec);
      var harmGain = ctx.createGain();
      harmGain.gain.value = 0.22;

      var atk = Math.min(0.014, dur * 0.2);
      var fadeStart = Math.max(startAudioSec + atk, endAudioSec - 0.032);
      g.gain.setValueAtTime(0.0001, startAudioSec);
      g.gain.linearRampToValueAtTime(peakGain, startAudioSec + atk);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain * 0.45), fadeStart);
      g.gain.linearRampToValueAtTime(0.0001, endAudioSec);

      osc1.connect(lpf);
      osc2.connect(harmGain);
      harmGain.connect(lpf);
      lpf.connect(g);
      g.connect(bus);

      osc1.start(startAudioSec);
      osc2.start(startAudioSec);
      osc1.stop(endAudioSec + 0.005);
      osc2.stop(endAudioSec + 0.005);

      if (endAudioSec > lastGuideEndAudioSec) lastGuideEndAudioSec = endAudioSec;
      activeSynthNodes.push({ osc1: osc1, osc2: osc2, gain: g, endSec: endAudioSec });
    }

    /**
     * Short low-volume pre-wall chime for Rush mode; activates speaker-safe acoustic gate
     * during chime + decay tail so speaker bleed cannot trigger lock-on.
     */
    function scheduleRushGuideChime(targetMidi, delaySec) {
      var speakerSafe = (inputMode === "voice" && !headphoneMode);
      var offset = typeof delaySec === "number" && delaySec > 0 ? delaySec : 0.008;
      if (speakerSafe) {
        rushChimeGateSec = Math.max(rushChimeGateSec, offset + RUSH_CHIME_DUR_SEC + RUSH_CHIME_TAIL_SEC);
      }
      if (!engine || !engine.ctx) return;
      var ctx = engine.ctx;
      if (ctx.state !== "running" && typeof ctx.resume === "function") {
        try { ctx.resume(); } catch (_) {}
      }
      var startAt = ctx.currentTime + offset;
      var endAt = startAt + RUSH_CHIME_DUR_SEC;
      scheduleGuideTone(midiToFreq(targetMidi), startAt, endAt, speakerSafe ? 0.82 : 0.95);
    }

    /**
     * Crisp celebratory pop + harmonic sparkle when shattering a Rush wall.
     */
    function playWallBreakSfx(targetMidi, isPerfect) {
      var bus = ensureGuideBus();
      if (!bus || !engine || !engine.ctx) return;
      var ctx = engine.ctx;
      var now = ctx.currentTime + 0.003;
      var dur = 0.12;
      var speakerSafe = (inputMode === "voice" && !headphoneMode);
      var peak = speakerSafe ? 0.055 : 0.095;
      var f1 = midiToFreq(targetMidi + (isPerfect ? 12 : 7));
      var f2 = midiToFreq(targetMidi + 19);

      var osc1 = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var g = ctx.createGain();
      osc1.type = "sine";
      osc2.type = "triangle";
      osc1.frequency.setValueAtTime(f1, now);
      osc2.frequency.setValueAtTime(f2, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc1.connect(g);
      osc2.connect(g);
      g.connect(bus);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.008);
      osc2.stop(now + dur + 0.008);
      activeSynthNodes.push({ osc1: osc1, osc2: osc2, gain: g, endSec: now + dur });
    }

    /**
     * Full cleared melody playback reward (uses [{ midi, durBeats }]).
     * Cancelled immediately by stopAllSynthNodes() on retry/stop/deactivate.
     */
    function playMelodyPlayback(melody, bpm) {
      if (!Array.isArray(melody) || !melody.length) return;
      if (engine && typeof engine.ensureContext === "function") {
        engine.ensureContext();
      }
      var bus = ensureGuideBus();
      if (!bus || !engine || !engine.ctx) return;
      var ctx = engine.ctx;
      if (ctx.state !== "running" && typeof ctx.resume === "function") {
        try { ctx.resume(); } catch (_) {}
      }
      var playBpm = clamp((bpm || 112) * 1.18, 116, 152);
      var beatSec = 60 / playBpm;
      var cursor = ctx.currentTime + 0.16;
      for (var i = 0; i < melody.length; i += 1) {
        var note = melody[i];
        if (!note || !isFinite(note.midi)) continue;
        var durBeats = (typeof note.durBeats === "number" && note.durBeats > 0) ? note.durBeats : 1;
        var stepSec = durBeats * beatSec;
        var noteDur = Math.max(0.10, stepSec * 0.86);
        scheduleGuideTone(midiToFreq(note.midi), cursor, cursor + noteDur, 1.12);
        cursor += stepSec;
      }
    }

    /**
     * Playful 180ms Vinyl Pitch-Drop Brake SFX on crash ("走音急煞 / BONK!").
     */
    function playCrashBrakeSfx(baseFreqHz) {
      var bus = ensureGuideBus();
      if (!bus || !engine || !engine.ctx) return;
      var ctx = engine.ctx;
      var now = ctx.currentTime + 0.005;
      var dur = 0.18;
      var f0 = clamp(baseFreqHz || 280, 140, 720);

      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.42, now + dur);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(g);
      g.connect(bus);
      osc.start(now);
      osc.stop(now + dur + 0.01);
      activeSynthNodes.push({ osc1: osc, osc2: null, gain: g, endSec: now + dur });
    }

    /**
     * Subtle 140ms harmonic chime on gate clear (only if safely clear of next gate).
     */
    function playGatePassChime(targetMidi) {
      var bus = ensureGuideBus();
      if (!bus || !engine || !engine.ctx) return;
      var ctx = engine.ctx;
      var now = ctx.currentTime + 0.004;
      var dur = 0.14;
      var f5 = midiToFreq(targetMidi + 7);
      var f8 = midiToFreq(targetMidi + 12);

      var osc1 = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var g = ctx.createGain();
      osc1.type = "sine";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(f5, now);
      osc2.frequency.setValueAtTime(f8, now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc1.connect(g);
      osc2.connect(g);
      g.connect(bus);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.01);
      osc2.stop(now + dur + 0.01);
      activeSynthNodes.push({ osc1: osc1, osc2: osc2, gain: g, endSec: now + dur });
    }

    function applyAccompanimentMixPolicy() {
      if (!engine) return;
      var speakerSafe = (inputMode === "voice" && !headphoneMode);
      if (typeof engine.setOutputHighpass === "function") {
        engine.setOutputHighpass(speakerSafe ? 190 : 30);
      }
      if (typeof engine.setRoomAmount === "function") {
        engine.setRoomAmount(speakerSafe ? 0.14 : 0.32);
      }
      if (typeof engine.setKit === "function") {
        var desired = currentStage.kit || "modern-pop";
        var fb = currentStage.fallbackKit || "folk";
        var kitsMap = (global.PocketDrumSamples && global.PocketDrumSamples.KIT_MASTER) || null;
        var chosen = (!kitsMap || kitsMap[desired]) ? desired : fb;
        try { engine.setKit(chosen); } catch (_) {
          try { engine.setKit(fb); } catch (_2) {}
        }
      }
    }

    function scheduleAccompanimentStep(stepIdx, timeSec) {
      if (!engine || !engine.ctx) return;
      var speakerSafe = (inputMode === "voice" && !headphoneMode);
      var s = stepIdx % 16;

      if (speakerSafe) {
        /* P1-5 & Gate P4-3: Ultra-dry, crisp, high-passed modern pulse (zero pitched sub/tom bleed) */
        if (s % 2 === 0 && typeof engine.triggerHat === "function") {
          engine.triggerHat(timeSec, s % 4 === 0 ? 0.42 : 0.24, s, 16);
        }
        if ((s === 4 || s === 12) && typeof engine.triggerRim === "function") {
          engine.triggerRim(timeSec, 0.48, 1.0);
          lastDrumHitAudioSec = timeSec;
        } else if ((s === 7 || s === 14) && typeof engine.triggerRim === "function") {
          engine.triggerRim(timeSec, 0.26, 1.12);
        }
        /* Minimal high-passed transient click on beat 1 & 3 so pulse feels grounded without sub rumble */
        if ((s === 0 || s === 8) && typeof engine.triggerKick === "function") {
          engine.triggerKick(timeSec, 0.28);
          lastDrumHitAudioSec = timeSec;
        }
      } else {
        /* Headphone or Touch mode: full-range modern groove accompaniment! */
        if (typeof engine.triggerKick === "function") {
          if (s === 0 || s === 8) engine.triggerKick(timeSec, 0.84);
          else if (currentStage.id === "lv5" && s === 10) engine.triggerKick(timeSec, 0.68);
          else if ((currentStage.id === "lv3" || currentStage.id === "lv6") && s === 14) engine.triggerKick(timeSec, 0.60);
        }
        if ((s === 4 || s === 12) && typeof engine.triggerSnare === "function") {
          engine.triggerSnare(timeSec, 0.78, false);
        }
        if (typeof engine.triggerHat === "function") {
          var hatVel = (s % 4 === 2) ? 0.62 : (s % 2 === 0 ? 0.46 : 0.22);
          engine.triggerHat(timeSec, hatVel, s, 16);
        }
        if ((s === 11 || s === 15) && typeof engine.triggerRim === "function") {
          engine.triggerRim(timeSec, 0.34, 1.05);
        }
      }
    }

    function runLookaheadScheduler() {
      if (modeState !== "running" || !gameCore || !engine || !engine.ctx) return;
      var ctx = engine.ctx;
      var now = ctx.currentTime;

      /* Rush mode relies on crisp per-wall guide chimes without competing drum bleed */
      if (gameCore.state.variant === "rush") {
        cleanupEndedSynthNodes(now);
        return;
      }

      if (gameCore.state.hitStopRemaining > 0) return;

      var horizon = now + 0.12;
      var beatSec = 60 / Math.max(40, gameCore.state.bpm);
      var stepSec = beatSec / 4;

      /* Schedule modern drum steps */
      while (nextStepAudioSec < horizon) {
        if (nextStepAudioSec >= now - 0.01) {
          scheduleAccompanimentStep(nextStepIndex, nextStepAudioSec);
        }
        nextStepIndex += 1;
        nextStepAudioSec += stepSec;
      }

      /* Schedule P0-4 guide tones strictly aligned with runBeat clock */
      var curBeat = gameCore.state.runBeat;
      while (guideSchedIdx < guideSchedule.length) {
        var ev = guideSchedule[guideSchedIdx];
        var evStartAudio = now + (ev.startBeat - curBeat) * beatSec;
        var evEndAudio = now + (ev.endBeat - curBeat) * beatSec;
        if (evStartAudio > horizon) break;
        if (evEndAudio > now + 0.02) {
          var safeStart = Math.max(now + 0.005, evStartAudio);
          if (evEndAudio - safeStart >= 0.06) {
            scheduleGuideTone(ev.freqHz, safeStart, evEndAudio);
          }
        }
        guideSchedIdx += 1;
      }

      cleanupEndedSynthNodes(now);
    }

    /* ----- On-Device Selfie Camera PIP Lifecycle (0ms Stop, Zero Upload) ----- */

    function resolveCamVideoEl() {
      if (d.camVideo) {
        camVideoEl = d.camVideo;
        return camVideoEl;
      }
      if (typeof document !== "undefined" && typeof document.getElementById === "function") {
        var domVid = document.getElementById("ch-cam-video");
        if (domVid) {
          camVideoEl = domVid;
          return camVideoEl;
        }
      }
      if (!camVideoEl && typeof document !== "undefined" && typeof document.createElement === "function") {
        var v = document.createElement("video");
        v.playsInline = true;
        v.muted = true;
        camVideoEl = v;
      }
      return camVideoEl;
    }

    function releaseCameraImmediate() {
      camReqSeq += 1;
      camEnabled = false;
      if (camStream) {
        try {
          var vTracks = camStream.getTracks();
          for (var i = 0; i < vTracks.length; i += 1) {
            vTracks[i].onended = null;
            vTracks[i].stop(); /* 0ms synchronous video track kill */
          }
        } catch (_) {}
        camStream = null;
      }
      if (camVideoEl) {
        try {
          if (typeof camVideoEl.pause === "function") camVideoEl.pause();
          camVideoEl.srcObject = null;
        } catch (_) {}
      }
    }

    function setCameraEnabled(enabled) {
      var want = Boolean(enabled);
      if (!want) {
        releaseCameraImmediate();
        if (active && modeState === "idle") renderFrame(0);
        emitState();
        return Promise.resolve(false);
      }

      if (destroyed) return Promise.resolve(false);

      /* Reuse live camera stream if already active */
      if (camEnabled && camStream) {
        var liveVidTracks = camStream.getVideoTracks ? camStream.getVideoTracks() : camStream.getTracks();
        if (liveVidTracks.length && liveVidTracks[0].readyState === "live") {
          ensureLoopRunning();
          return Promise.resolve(true);
        }
        releaseCameraImmediate();
      }

      if (!canUseCamera()) {
        camEnabled = false;
        emitMicAlert("cam_unavailable", tr("ch_pr_cam_unavailable"), false);
        emitState();
        return Promise.resolve(false);
      }

      var myReq = ++camReqSeq;
      var requestCam = function () {
        return navigator.mediaDevices.getUserMedia(CAM_VIDEO_CONSTRAINTS).catch(function (err) {
          var name = err && err.name ? err.name : "";
          if (name === "OverconstrainedError" || name === "TypeError") {
            return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          }
          throw err;
        });
      };

      return requestCam().then(function (stream) {
        if (destroyed || myReq !== camReqSeq) {
          try {
            var stale = stream.getTracks();
            for (var k = 0; k < stale.length; k += 1) stale[k].stop();
          } catch (_) {}
          return false;
        }

        camStream = stream;
        camEnabled = true;
        var vid = resolveCamVideoEl();
        if (vid) {
          try {
            vid.muted = true;
            vid.playsInline = true;
            vid.srcObject = stream;
            if (typeof vid.play === "function") {
              var p = vid.play();
              if (p && typeof p.catch === "function") p.catch(function () {});
            }
          } catch (_) {}
        }

        var tracks = stream.getVideoTracks ? stream.getVideoTracks() : stream.getTracks();
        if (tracks.length) {
          tracks[0].onended = function () {
            if (camStream === stream) {
              releaseCameraImmediate();
              emitState();
            }
          };
        }

        emitTelemetry("nd/pitch/cam_on");
        emitState();
        ensureLoopRunning();
        return true;
      }).catch(function () {
        if (myReq === camReqSeq) {
          releaseCameraImmediate();
          emitMicAlert("cam_denied", tr("ch_pr_cam_denied"), false);
          emitState();
        }
        return false;
      });
    }

    function toggleCameraEnabled() {
      return setCameraEnabled(!camEnabled);
    }

    function isCameraEnabled() {
      return camEnabled;
    }

    /* ----- Microphone Chain Lifecycle (P0-1, P0-3, P1-6, P1-9, Gate P5) ----- */

    function releaseMicImmediate() {
      if (micStream) {
        try {
          var tracks = micStream.getTracks();
          for (var i = 0; i < tracks.length; i += 1) {
            tracks[i].onended = null;
            tracks[i].onmute = null;
            tracks[i].stop(); /* P1-9: 0ms synchronous red/orange dot extinguish */
          }
        } catch (_) {}
        micStream = null;
      }
      if (micRecGain) {
        try { micRecGain.disconnect(); } catch (_) {}
        micRecGain = null;
      }
      if (micSource) {
        try { micSource.disconnect(); } catch (_) {}
        micSource = null;
      }
      if (micHpf) {
        try { micHpf.disconnect(); } catch (_) {}
        micHpf = null;
      }
      if (micLpf) {
        try { micLpf.disconnect(); } catch (_) {}
        micLpf = null;
      }
      if (micAnalyser) {
        try { micAnalyser.disconnect(); } catch (_) {}
        micAnalyser = null;
      }
      deadMicSec = 0;
      deadMicAlerted = false;
      setAudioSessionType("playback", { forcePlayback: true });
    }

    function openMicrophone() {
      if (!canUseMic()) {
        inputMode = "touch";
        emitTelemetry("nd/pitch/mic_deny");
        emitTelemetry("nd/pitch/touch_fallback");
        emitMicAlert(isInAppWebView() ? "webview" : "unavailable", tr("ch_pr_mic_fallback"), true);
        emitState();
        return Promise.resolve(false);
      }

      if (engine && typeof engine.ensureContext === "function") {
        engine.ensureContext();
      }
      var ctx = engine && engine.ctx ? engine.ctx : null;
      if (!ctx) {
        inputMode = "touch";
        emitTelemetry("nd/pitch/mic_deny");
        emitTelemetry("nd/pitch/touch_fallback");
        emitMicAlert("unavailable", tr("ch_pr_mic_fallback"), true);
        emitState();
        return Promise.resolve(false);
      }

      if (micStream && micAnalyser) {
        var liveTracks = micStream.getAudioTracks ? micStream.getAudioTracks() : [];
        if (liveTracks.length && liveTracks[0].readyState === "live") {
          if (ctx.state !== "running") {
            try { ctx.resume(); } catch (_) {}
          }
          return Promise.resolve(true);
        }
        releaseMicImmediate();
      }

      /* Gate P5-1: Set audioSession to play-and-record BEFORE getUserMedia */
      setAudioSessionType("play-and-record");

      var requestStream = function () {
        return navigator.mediaDevices.getUserMedia(PRIMARY_MIC_CONSTRAINTS).catch(function (err) {
          var name = err && err.name ? err.name : "";
          if (name === "OverconstrainedError" || name === "TypeError") {
            return navigator.mediaDevices.getUserMedia({ audio: true });
          }
          throw err;
        });
      };

      return requestStream().then(function (stream) {
        if (destroyed || !active || inputMode !== "voice") {
          /* Component deactivated while awaiting permission: 0ms kill */
          try {
            var trks = stream.getTracks();
            for (var k = 0; k < trks.length; k += 1) trks[k].stop();
          } catch (_) {}
          setAudioSessionType("playback", { forcePlayback: true });
          return false;
        }

        micStream = stream;
        var resumePromise = (ctx.state !== "running" && typeof ctx.resume === "function")
          ? ctx.resume().catch(function () {})
          : Promise.resolve();

        return resumePromise.then(function () {
          if (!micStream || destroyed || !active) return false;
          var sr = ctx.sampleRate || 48000;
          var fftSize = getBufferSizeForSampleRate(sr);

          micSource = ctx.createMediaStreamSource(micStream);

          /* Hardware Biquad Pre-Filter Chain: HPF 70Hz + LPF 1600Hz (P1-6) */
          micHpf = ctx.createBiquadFilter();
          micHpf.type = "highpass";
          micHpf.frequency.value = MIC_HPF_HZ;
          micHpf.Q.value = 0.7071;

          micLpf = ctx.createBiquadFilter();
          micLpf.type = "lowpass";
          micLpf.frequency.value = MIC_LPF_HZ;
          micLpf.Q.value = 0.7071;

          micAnalyser = ctx.createAnalyser();
          micAnalyser.fftSize = fftSize;
          micAnalyser.smoothingTimeConstant = 0;

          /* STRICT: Never connect mic chain to ctx.destination! */
          micSource.connect(micHpf);
          micHpf.connect(micLpf);
          micLpf.connect(micAnalyser);

          if (recorderDest && recorderDest.context === ctx) {
            micRecGain = ctx.createGain();
            micRecGain.gain.value = 0.9;
            micSource.connect(micRecGain);
            micRecGain.connect(recorderDest);
          }

          if (!micTimeBuf || micTimeBuf.length !== fftSize) {
            micTimeBuf = new Float32Array(fftSize);
          }
          if (!micByteBuf || micByteBuf.length !== fftSize) {
            micByteBuf = new Uint8Array(fftSize);
          }

          micWarmupRemaining = 0.25; /* Discard first 250ms hardware pop / BT HFP settle */
          noiseCalibSamples.length = 0;
          noiseCalibRemaining = 0.38;
          deadMicSec = 0;
          deadMicAlerted = false;
          bleedBeatCount = 0;
          bleedAlerted = false;
          noisyRoomAlerted = false;

          var audioTracks = micStream.getAudioTracks ? micStream.getAudioTracks() : [];
          if (audioTracks.length) {
            audioTracks[0].onended = function () {
              if (active && inputMode === "voice") {
                deadMicAlerted = true;
                emitMicAlert("dead_mic", tr("ch_pr_mic_dead"), false);
                emitState();
              }
            };
            audioTracks[0].onmute = function () {
              if (active && inputMode === "voice") {
                deadMicSec = Math.max(deadMicSec, 1.2);
              }
            };
          }

          if (sr <= 16000) {
            emitMicAlert("bluetooth", tr("ch_pr_bt_hint"), false);
          }

          emitTelemetry("nd/pitch/mic_ok");
          emitState();
          return true;
        });
      }).catch(function () {
        /* Gate P6-1: Zero uncaught errors, instant graceful switch to Touch Practice */
        releaseMicImmediate();
        inputMode = "touch";
        emitTelemetry("nd/pitch/mic_deny");
        emitTelemetry("nd/pitch/touch_fallback");
        emitMicAlert(isInAppWebView() ? "webview" : "denied", tr("ch_pr_mic_fallback"), true);
        emitState();
        return false;
      });
    }

    /* ----- Per-Frame Pitch Acquisition & Watchdogs ----- */

    function sampleCurrentInput(dtSec) {
      if (inputMode === "touch") {
        liveVoice.voiced = touchActive;
        liveVoice.cracked = false;
        liveVoice.coasting = !touchActive;
        liveVoice.midi = touchMidi;
        liveVoice.rawMidi = touchMidi;
        liveVoice.rms = touchActive ? 0.25 : 0;
        return liveVoice;
      }

      if (!micAnalyser || !micTimeBuf || !engine || !engine.ctx) {
        liveVoice.voiced = false;
        liveVoice.cracked = false;
        liveVoice.coasting = true;
        return liveVoice;
      }

      var ctx = engine.ctx;
      var sr = ctx.sampleRate || 48000;

      /* Read time-domain samples (fallback to byte data on legacy WebViews) */
      if (typeof micAnalyser.getFloatTimeDomainData === "function") {
        micAnalyser.getFloatTimeDomainData(micTimeBuf);
      } else if (typeof micAnalyser.getByteTimeDomainData === "function") {
        micAnalyser.getByteTimeDomainData(micByteBuf);
        for (var i = 0; i < micByteBuf.length; i += 1) {
          micTimeBuf[i] = (micByteBuf[i] - 128) / 128;
        }
      }

      /* 250ms hardware warm-up discard */
      if (micWarmupRemaining > 0) {
        micWarmupRemaining = Math.max(0, micWarmupRemaining - dtSec);
        liveVoice.voiced = false;
        liveVoice.cracked = false;
        liveVoice.coasting = true;
        return liveVoice;
      }

      /* Double-talk check via engine.getMeterRms() */
      var outDrumRms = 0;
      if (inputMode === "voice" && !headphoneMode && engine) {
        if (typeof engine.getMeterRms === "function") {
          var m = engine.getMeterRms();
          outDrumRms = (m && typeof m.rms === "number" ? m.rms : 0) * (engine.userVolume || 0.78);
        }
      }
      var doubleTalk = (inputMode === "voice" && !headphoneMode) &&
        (outDrumRms > 0.10 || (ctx.currentTime - lastDrumHitAudioSec) < 0.080);

      yinState.tonicMidi = tonicMidi;
      var det = PocketPitchYIN.detect(micTimeBuf, sr, yinState, {
        dtSec: dtSec,
        doubleTalk: doubleTalk,
        outDrumRms: outDrumRms,
        bleedRatio: 0.45
      });

      /* Gate P5-4: 1.5-second Dead-Mic Watchdog */
      var audioTrack = (micStream && micStream.getAudioTracks) ? micStream.getAudioTracks()[0] : null;
      var isTrackMuted = Boolean(audioTrack && (audioTrack.muted || audioTrack.readyState !== "live"));
      if (det.maxAbs < 1e-6 || isTrackMuted) {
        deadMicSec += dtSec;
        if (deadMicSec >= 1.5 && !deadMicAlerted) {
          deadMicAlerted = true;
          emitMicAlert("dead_mic", tr("ch_pr_mic_dead"), false);
        }
      } else {
        deadMicSec = 0;
        deadMicAlerted = false;
      }

      /* Initial 380ms ambient noise-floor calibration */
      if (noiseCalibRemaining > 0) {
        noiseCalibRemaining = Math.max(0, noiseCalibRemaining - dtSec);
        if (det.rms > 1e-5) noiseCalibSamples.push(det.rms);
        if (noiseCalibRemaining === 0 && noiseCalibSamples.length >= 4) {
          var nf = PocketPitchYIN.calibrateNoiseFloor(yinState, noiseCalibSamples);
          if (nf >= 0.042 && !noisyRoomAlerted) {
            noisyRoomAlerted = true;
            emitMicAlert("noisy", tr("ch_pr_noise_hint"), false);
          }
        }
      }

      /* Speaker-bleed self-check during idle readiness */
      if (modeState === "idle" && doubleTalk && det.rms > 0.02 && !det.voiced) {
        bleedBeatCount += 1;
        if (bleedBeatCount >= 3 && !bleedAlerted) {
          bleedAlerted = true;
          emitMicAlert("feedback", tr("ch_pr_bleed_hint"), false);
        }
      }

      liveVoice.voiced = det.voiced;
      liveVoice.cracked = det.cracked;
      liveVoice.coasting = det.coasting;
      liveVoice.midi = det.midi;
      liveVoice.rawMidi = det.rawMidi;
      liveVoice.rms = det.rms;
      return liveVoice;
    }

    /* ----- 60FPS RECESSED DARK OPTICAL OSCILLOSCOPE CANVAS RENDERER -----
     * ZERO canvas blur filters (uses triple-stroke optical phosphor glow!).
     * Zero inline CSS mutations (uses canvas.width/height + DPR transform). */

    function resize() {
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      var w = rect && rect.width > 10 ? rect.width : (canvas.parentElement ? canvas.parentElement.clientWidth : 360);
      var h = rect && rect.height > 10 ? rect.height : (canvas.parentElement ? canvas.parentElement.clientHeight : 420);
      if (w < 40 || h < 40) return;
      var dpr = Math.min((typeof window !== "undefined" && window.devicePixelRatio) || 1, 2);
      var tw = Math.round(w * dpr);
      var th = Math.round(h * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      canvasCssW = w;
      canvasCssH = h;
      canvasDpr = dpr;
      if (active && modeState === "idle") renderFrame(0);
    }

    function strokePhosphorPath(ctx, color, coreWidth, drawPathFn) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = color;

      /* Outer optical halo */
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = coreWidth * 4.6;
      drawPathFn();
      ctx.stroke();

      /* Mid phosphor glow */
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = coreWidth * 2.1;
      drawPathFn();
      ctx.stroke();

      /* Crisp core beam */
      ctx.globalAlpha = 1.0;
      ctx.lineWidth = coreWidth;
      drawPathFn();
      ctx.stroke();
      ctx.restore();
    }

    function drawRoundRect(ctx, x, y, w, h, r) {
      var rad = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }

    function semiToY(semi, topPad, plotH) {
      /* Viewport spans [tonicMidi - 4, tonicMidi + 14] = 18 semitones */
      var norm = (semi - (-4)) / 18;
      return topPad + plotH * (1 - clamp(norm, -0.08, 1.08));
    }

    function yToTouchMidi(clientY) {
      if (!canvas) return tonicMidi;
      var rect = canvas.getBoundingClientRect();
      var activeVar = (gameCore && gameCore.state) ? gameCore.state.variant : variant;
      var topPad = activeVar === "rush" ? 50 : 46;
      var botPad = 28;
      var plotH = Math.max(100, rect.height - topPad - botPad);
      var rel = clamp((clientY - rect.top - topPad) / plotH, 0, 1);
      var semi = -4 + (1 - rel) * 18;
      return tonicMidi + semi;
    }

    function zoneColor(zone) {
      if (zone === "perfect" || zone === "vibrato") return palette.live;
      if (zone === "good" || zone === "free" || zone === "grace") return palette.accent;
      if (zone === "sharp" || zone === "flat" || zone === "cracked" || zone === "silent") return palette.rec;
      return palette.inkMuted;
    }

    /* ----- Zero-GC Break Particle Pool (Cap = 120, zero canvas blur) ----- */

    function clearParticles() {
      for (var i = 0; i < PARTICLE_POOL_CAP; i += 1) {
        particles[i].active = false;
      }
      activeParticleCount = 0;
    }

    function spawnBreakParticles(x, y, wallColor, isPerfect) {
      var hex = (wallColor && wallColor.hex) ? wallColor.hex : palette.accent;
      var glow = (wallColor && wallColor.glow) ? wallColor.glow : palette.live;
      var count = reducedMotion ? 8 : (isPerfect ? 42 : 30);
      var spawned = 0;
      for (var i = 0; i < PARTICLE_POOL_CAP && spawned < count; i += 1) {
        var p = particles[i];
        if (p.active) continue;
        var angle = -Math.PI * 0.68 + Math.random() * Math.PI * 1.36;
        var speed = reducedMotion ? (38 + Math.random() * 55) : (110 + Math.random() * 260);
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 14;
        p.y = y + (Math.random() - 0.5) * 34;
        p.vx = Math.cos(angle) * speed + (reducedMotion ? 10 : 45);
        p.vy = Math.sin(angle) * speed - (reducedMotion ? 10 : 55);
        p.size = (spawned % 3 === 0) ? (4.5 + Math.random() * 4.5) : (2.2 + Math.random() * 3.0);
        p.life = 0;
        p.maxLife = reducedMotion ? 0.34 : (0.42 + Math.random() * 0.34);
        p.color = (spawned % 5 === 0) ? palette.ink : ((spawned % 2 === 0) ? hex : glow);
        p.rot = Math.random() * Math.PI * 2;
        p.vrot = (Math.random() - 0.5) * 12;
        p.shape = (spawned % 3 === 0) ? 1 : 0;
        spawned += 1;
      }
    }

    function updateAndDrawParticles(ctx, dtSec) {
      var alive = 0;
      var drag = dtSec > 0 ? Math.pow(0.24, dtSec) : 1;
      for (var i = 0; i < PARTICLE_POOL_CAP; i += 1) {
        var p = particles[i];
        if (!p.active) continue;
        if (dtSec > 0) {
          p.life += dtSec;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          p.x += p.vx * dtSec;
          p.y += p.vy * dtSec;
          p.vx *= drag;
          p.vy += (reducedMotion ? 60 : 340) * dtSec;
          p.rot += p.vrot * dtSec;
        }
        alive += 1;
        var alpha = clamp(1 - (p.life / p.maxLife), 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha * alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 1) {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size * 0.65, -p.size * 0.4, p.size * 1.3, p.size * 0.8);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      activeParticleCount = alive;
    }

    /**
     * Elastic Glowing Vocal Ball using radial gradient + layered concentric rings (0 blur).
     */
    function drawGlowingBall(ctx, cx, cy, baseR, coreColor, glowColor, scaleX, scaleY, voiced, lockProg) {
      var sx = reducedMotion ? 1 : scaleX;
      var sy = reducedMotion ? 1 : scaleY;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);

      /* Outer soft halo ring (0 blur) */
      ctx.beginPath();
      ctx.arc(0, 0, baseR * (2.35 + lockProg * 0.45), 0, Math.PI * 2);
      ctx.fillStyle = glowColor;
      ctx.globalAlpha = voiced ? (0.12 + lockProg * 0.10) : 0.06;
      ctx.fill();

      /* Mid glow ring */
      ctx.beginPath();
      ctx.arc(0, 0, baseR * (1.52 + lockProg * 0.22), 0, Math.PI * 2);
      ctx.fillStyle = coreColor;
      ctx.globalAlpha = voiced ? (0.28 + lockProg * 0.16) : 0.14;
      ctx.fill();

      /* Radial gradient tactile sphere body */
      ctx.globalAlpha = 1.0;
      var grad = ctx.createRadialGradient(-baseR * 0.30, -baseR * 0.30, baseR * 0.12, 0, 0, baseR);
      grad.addColorStop(0, palette.ink);
      grad.addColorStop(0.32, glowColor);
      grad.addColorStop(1, coreColor);
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      /* Crisp rim stroke */
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = palette.ink;
      ctx.globalAlpha = voiced ? 0.82 : 0.42;
      ctx.stroke();

      /* Subtle specular crescent highlight */
      ctx.beginPath();
      ctx.arc(-baseR * 0.30, -baseR * 0.28, baseR * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = "#FFFFFF";
      ctx.globalAlpha = voiced ? 0.68 : 0.32;
      ctx.fill();

      /* Charge halo arc when locking a wall */
      if (lockProg > 0.04) {
        ctx.beginPath();
        ctx.arc(0, 0, baseR + 4.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * lockProg);
        ctx.strokeStyle = palette.live;
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.95;
        ctx.stroke();
      }

      ctx.restore();
    }

    /**
     * Rounded mirrored on-device Selfie Camera PIP drawn into canvas (never uploaded, 0 blur).
     */
    function drawCameraPip(ctx, w, h, topPad, botPad, isLocked) {
      if (!camEnabled || !camVideoEl) return;
      var vw = camVideoEl.videoWidth || 0;
      var vh = camVideoEl.videoHeight || 0;
      if (vw < 16 || vh < 16 || camVideoEl.readyState < 2) return;

      var pipW = clamp(Math.round(w * 0.24), 76, 118);
      var pipH = Math.round(pipW * 0.75);
      var pipX = 10;
      var pipY = Math.max(topPad + 8, h - botPad - pipH - 10);
      var pipR = 12;

      /* Cover-fit source crop */
      var srcAspect = vw / vh;
      var dstAspect = pipW / pipH;
      var sx = 0, sy = 0, sw = vw, sh = vh;
      if (srcAspect > dstAspect) {
        sw = vh * dstAspect;
        sx = (vw - sw) * 0.5;
      } else {
        sh = vw / dstAspect;
        sy = (vh - sh) * 0.5;
      }

      ctx.save();
      drawRoundRect(ctx, pipX, pipY, pipW, pipH, pipR);
      ctx.clip();
      ctx.translate(pipX + pipW, pipY);
      ctx.scale(-1, 1); /* Natural selfie mirror */
      try {
        ctx.drawImage(camVideoEl, sx, sy, sw, sh, 0, 0, pipW, pipH);
      } catch (_) {}
      ctx.restore();

      /* Subtle recessed frame + lock accent border */
      ctx.save();
      drawRoundRect(ctx, pipX, pipY, pipW, pipH, pipR);
      ctx.strokeStyle = palette.recessed;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      drawRoundRect(ctx, pipX + 0.5, pipY + 0.5, pipW - 1, pipH - 1, pipR);
      ctx.strokeStyle = isLocked ? palette.live : palette.accent;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.92;
      ctx.stroke();

      /* Tiny on-device privacy pill */
      var tagH = 14;
      drawRoundRect(ctx, pipX + 5, pipY + pipH - tagH - 4, pipW - 10, tagH, 5);
      ctx.fillStyle = palette.recessed;
      ctx.globalAlpha = 0.76;
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.font = '700 8px ' + palette.fontMono;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = palette.ink;
      ctx.fillText(tr("ch_pr_cam_local_tag"), pipX + pipW * 0.5, pipY + pipH - tagH * 0.5 - 4, pipW - 14);
      ctx.restore();
    }

    function drawSharedHudAndOverlays(ctx, w, h, topPad, plotH, st, inHitStop, isRush, curZone) {
      var hudH = 36;
      var hudPadX = 14;
      ctx.fillStyle = palette.recessed;
      ctx.globalAlpha = 0.92;
      ctx.fillRect(0, 0, w, hudH);
      ctx.globalAlpha = 1.0;

      ctx.beginPath();
      ctx.moveTo(0, hudH - 0.5);
      ctx.lineTo(w, hudH - 0.5);
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 1;
      ctx.stroke();

      var hudFontPx = w < 350 ? 10 : 11;
      ctx.font = '700 ' + hudFontPx + 'px ' + palette.fontMono;
      ctx.textBaseline = "middle";

      /* Left HUD */
      ctx.textAlign = "left";
      ctx.fillStyle = palette.ink;
      if (isRush) {
        var modeGlyph = inputMode === "voice" ? "🎙" : "👆";
        var leftRush = w < 340
          ? ("⚡ " + midiToNoteName(tonicMidi))
          : ("⚡ " + tr("ch_pr_variant_rush") + " · " + midiToNoteName(tonicMidi) + " " + modeGlyph);
        ctx.fillText(leftRush, hudPadX, hudH * 0.5, Math.max(82, w * 0.36));
      } else {
        var hearts = "";
        var lCount = st ? st.lives : (suddenDeath ? 1 : 3);
        var lMax = st ? st.maxLives : (suddenDeath ? 1 : 3);
        for (var hi = 0; hi < lMax; hi += 1) hearts += (hi < lCount ? "♥" : "♡");
        var leftMeta = w < 340
          ? (hearts + " " + midiToNoteName(tonicMidi))
          : (hearts + "  " + midiToNoteName(tonicMidi) + " (" + Math.round(midiToFreq(tonicMidi)) + "Hz)");
        ctx.fillText(leftMeta, hudPadX, hudH * 0.5, Math.max(72, w * 0.36));
      }

      /* Center HUD: Speedrun stopwatch in Rush | Live pitch in Survival | Badge when idle */
      ctx.textAlign = "center";
      var centerText = "";
      var centerCol = palette.inkMuted;
      if (isRush) {
        if ((modeState === "running" || modeState === "finished") && st) {
          centerText = "⏱ " + formatSpeedrunMs(st.timeMs);
          centerCol = (st.lockProgress > 0.05 || modeState === "finished") ? palette.live : palette.ink;
        } else {
          centerText = inputMode === "voice" ? tr("ch_pr_badge_voice") : tr("ch_pr_badge_touch");
          centerCol = inputMode === "voice" ? palette.live : palette.accent;
        }
      } else if (modeState === "running" && st) {
        if (liveVoice.voiced) {
          var liveNote = midiToNoteName(liveVoice.midi);
          if (st.activeGateIdx !== -1) {
            var eInt = Math.round(st.currentErrCents);
            var eSign = eInt > 0 ? "+" : (eInt < 0 ? "−" : "±");
            centerText = liveNote + " · " + eSign + Math.abs(eInt) + "¢";
            centerCol = (curZone === "perfect" || curZone === "vibrato") ? palette.live
              : ((curZone === "sharp" || curZone === "flat" || curZone === "cracked") ? palette.rec : palette.accent);
          } else {
            centerText = liveNote;
            centerCol = palette.accent;
          }
        } else {
          centerText = inputMode === "voice" ? tr("ch_pr_badge_voice") : tr("ch_pr_badge_touch");
          centerCol = palette.inkFaint;
        }
      } else {
        centerText = inputMode === "voice" ? tr("ch_pr_badge_voice") : tr("ch_pr_badge_touch");
        centerCol = inputMode === "voice" ? palette.live : palette.accent;
      }
      ctx.fillStyle = centerCol;
      ctx.fillText(centerText, w * 0.5, hudH * 0.5, Math.max(78, w * 0.32));

      /* Right HUD: Wall/Gate progress + combo */
      ctx.textAlign = "right";
      var totalLen = st ? (st.stage.endless ? "∞" : st.stage.gates.length) : (currentStage.endless ? "∞" : currentStage.gates.length);
      var rightMeta = st
        ? (st.cleared + "/" + totalLen + "  ×" + st.combo)
        : (isRush ? (totalLen + " · ±" + currentStage.tolCents + "¢") : ("±" + currentStage.tolCents + "¢  " + currentStage.bpm + " BPM"));
      ctx.fillStyle = (st && st.combo >= 3) ? palette.live : palette.inkMuted;
      ctx.fillText(rightMeta, w - hudPadX, hudH * 0.5, Math.max(72, w * 0.30));

      /* Rush 7-Color Wall Progress Strip just beneath HUD */
      if (isRush) {
        var rGates = st ? st.stage.gates : currentStage.gates;
        var rStates = st ? st.gateStates : null;
        var rKeyOff = (st ? st.stage.keyOffset : currentStage.keyOffset) || 0;
        var maxDots = Math.min(rGates.length, 28);
        if (maxDots > 0) {
          var stripPad = 14;
          var gap = maxDots > 16 ? 3 : 4;
          var segW = Math.max(4, (w - stripPad * 2 - gap * (maxDots - 1)) / maxDots);
          var stripY = hudH + 4;
          var startIdx = (st && st.stage.endless && st.activeWallIdx >= maxDots) ? (st.activeWallIdx - maxDots + 1) : 0;
          for (var di = 0; di < maxDots; di += 1) {
            var gIdx = startIdx + di;
            if (gIdx >= rGates.length) break;
            var sCol = getSolfegeColor(rGates[gIdx].semi, rKeyOff);
            var gSt = rStates && rStates[gIdx] ? rStates[gIdx].status : "pending";
            var isCurDot = Boolean(st && st.activeWallIdx === gIdx && !st.finished);
            var dx = stripPad + di * (segW + gap);
            drawRoundRect(ctx, dx, stripY, segW, 4, 2);
            ctx.fillStyle = sCol.hex;
            ctx.globalAlpha = (gSt === "perfect" || gSt === "good") ? 1.0 : (isCurDot ? 0.90 : 0.24);
            ctx.fill();
            if (isCurDot) {
              ctx.strokeStyle = palette.ink;
              ctx.lineWidth = 1;
              ctx.globalAlpha = 0.9;
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1.0;
        }
      }

      /* 1-Second Calibration Breathing Ring Overlay */
      if (modeState === "calibrating") {
        var cx = w * 0.5;
        var cy = topPad + plotH * 0.5;
        var ringR = Math.min(w, plotH) * 0.22;
        var calProg = calibrator ? (calibrator._lastProg || 0) : 0;
        var calBoxW = Math.min(w - 28, 284);
        var calBoxH = Math.min(plotH - 20, 164);

        ctx.fillStyle = palette.recessed;
        ctx.globalAlpha = 0.82;
        drawRoundRect(ctx, cx - calBoxW * 0.5, cy - calBoxH * 0.5, calBoxW, calBoxH, 14);
        ctx.fill();
        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy - 16, ringR * 0.65, 0, Math.PI * 2);
        ctx.strokeStyle = palette.line;
        ctx.lineWidth = 4;
        ctx.stroke();

        if (calProg > 0.01) {
          ctx.beginPath();
          ctx.arc(cx, cy - 16, ringR * 0.65, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * calProg);
          ctx.strokeStyle = palette.live;
          ctx.lineWidth = 4.5;
          ctx.stroke();
        }

        ctx.font = '700 14px ' + palette.fontMono;
        ctx.textAlign = "center";
        ctx.fillStyle = liveVoice.voiced ? palette.live : palette.ink;
        ctx.fillText(liveVoice.voiced ? midiToNoteName(liveVoice.rawMidi) : "♪", cx, cy - 16, calBoxW - 24);

        ctx.font = '600 12px ' + palette.fontSans;
        ctx.fillStyle = palette.ink;
        ctx.fillText(tr("ch_pr_cal_title"), cx, cy + 32, calBoxW - 24);

        ctx.font = '500 11px ' + palette.fontSans;
        ctx.fillStyle = palette.inkMuted;
        ctx.fillText(tr("ch_pr_cal_prompt"), cx, cy + 54, calBoxW - 24);
      }

      /* Flash Callout / Combo / Wall Break / Crash Banner */
      if (flashBanner && flashBanner.remainingSec > 0) {
        var bCol = flashBanner.tone === "rec" ? palette.rec : (flashBanner.tone === "live" ? palette.live : palette.accent);
        var bAlpha = clamp(flashBanner.remainingSec / Math.min(0.25, flashBanner.totalSec), 0, 1);
        var bw = Math.min(w - 28, 300);
        var bh = flashBanner.sub ? 52 : 34;
        var bx0 = (w - bw) * 0.5;
        var by0 = topPad + (isRush ? 10 : 14);

        ctx.save();
        ctx.globalAlpha = 0.94 * bAlpha;
        drawRoundRect(ctx, bx0, by0, bw, bh, 10);
        ctx.fillStyle = palette.recessed;
        ctx.fill();
        ctx.strokeStyle = bCol;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = '800 14px ' + palette.fontMono;
        ctx.fillStyle = bCol;
        ctx.fillText(flashBanner.title, w * 0.5, by0 + (flashBanner.sub ? 18 : bh * 0.5), bw - 20);

        if (flashBanner.sub) {
          ctx.font = '500 11px ' + palette.fontSans;
          ctx.fillStyle = palette.ink;
          ctx.fillText(flashBanner.sub, w * 0.5, by0 + 38, bw - 20);
        }
        ctx.restore();
      }

      /* Red border flash during survival hit-stop */
      if (inHitStop && st) {
        ctx.strokeStyle = palette.rec;
        ctx.lineWidth = 4;
        ctx.globalAlpha = clamp(st.hitStopRemaining / HIT_STOP_SEC, 0.25, 0.95);
        ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.globalAlpha = 1.0;
      }

      /* Touch Practice bottom subtle rail prompt */
      if (inputMode === "touch" && modeState !== "calibrating") {
        ctx.font = '500 11px ' + palette.fontSans;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = palette.inkFaint;
        ctx.fillText(
          isRush ? tr("ch_pr_rush_touch_hint") : tr("ch_pr_hud_touch"),
          w * 0.5,
          h - 13,
          Math.max(140, w - 28)
        );
      }
    }

    /* ----- Rush Mode 7-Color Wall Push Renderer (zero canvas blur, 60fps) ----- */

    function renderRushScene(ctx, w, h, topPad, botPad, plotH, dtSec, st) {
      var pxPerSemi = plotH / 18;
      var gates = st ? st.stage.gates : currentStage.gates;
      var keyOffset = (st ? st.stage.keyOffset : currentStage.keyOffset) || 0;
      var octaveFold = st ? st.octaveFold : Boolean(currentStage.octaveFold);
      var tolSemi = (st ? st.tolCents : currentStage.tolCents) / 100;
      var activeIdx = st ? clamp(st.activeWallIdx, 0, Math.max(0, gates.length - 1)) : 0;
      var activeGate = gates[activeIdx] || { semi: 0, endSemi: 0, gliss: false };
      var lockProg = st ? st.lockProgress : 0;
      var curZone = st ? st.currentZone : (liveVoice.voiced ? "free" : "idle");

      /* 1. 7-Solfege Horizontal Graticule (Do Re Mi Fa Sol La Si Do+) */
      var scaleSemis = [0, 2, 4, 5, 7, 9, 11, 12];
      ctx.font = '600 10px ' + palette.fontMono;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      for (var si = 0; si < scaleSemis.length; si += 1) {
        var rs = scaleSemis[si];
        var gy = semiToY(rs, topPad, plotH);
        var sc = getSolfegeColor(rs, keyOffset);

        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.strokeStyle = palette.line;
        ctx.globalAlpha = (rs === 0 || rs === 12) ? 0.52 : 0.22;
        ctx.lineWidth = (rs === 0 || rs === 12) ? 1.2 : 1;
        ctx.stroke();

        /* Colored solfege dot on left scale rail */
        ctx.beginPath();
        ctx.arc(10, gy, 3.0, 0, Math.PI * 2);
        ctx.fillStyle = sc.hex;
        ctx.globalAlpha = (activeGate.semi === rs) ? 1.0 : 0.45;
        ctx.fill();

        ctx.globalAlpha = (activeGate.semi === rs) ? 0.96 : 0.50;
        ctx.fillStyle = (activeGate.semi === rs) ? palette.ink : palette.inkFaint;
        ctx.fillText(semiToSolfege(rs, keyOffset), 17, gy);
      }
      ctx.globalAlpha = 1.0;

      /* 2. Wall Geometry & Smooth Slide-In Transition */
      var wallBaseX = Math.round(w * 0.58);
      var wallW = clamp(Math.round(w * 0.125), 38, 56);
      var transFrac = (st && st.transitionDurSec > 0 && st.wallTransitionSec > 0)
        ? clamp(st.wallTransitionSec / st.transitionDurSec, 0, 1)
        : 0;
      var slideOffsetPx = reducedMotion ? 0 : (transFrac * transFrac * (w * 0.34));
      var halfGapPx = Math.max(19, tolSemi * pxPerSemi);

      /* Draw upcoming preview walls behind active wall (depth stack!) */
      for (var ahead = 2; ahead >= 1; ahead -= 1) {
        var uIdx = activeIdx + ahead;
        if (uIdx >= gates.length) continue;
        var ug = gates[uIdx];
        var uCol = getSolfegeColor(ug.semi, keyOffset);
        var ux = wallBaseX + ahead * (wallW + 24) + slideOffsetPx;
        if (ux > w + 20) continue;
        var uy = semiToY(ug.semi, topPad, plotH);
        var uW = Math.round(wallW * (ahead === 1 ? 0.84 : 0.72));
        var uAlpha = ahead === 1 ? 0.46 : 0.22;

        ctx.save();
        ctx.globalAlpha = uAlpha;
        ctx.fillStyle = uCol.dark;
        ctx.fillRect(ux, topPad, uW, Math.max(0, uy - halfGapPx - topPad));
        ctx.fillRect(ux, uy + halfGapPx, uW, Math.max(0, (h - botPad) - (uy + halfGapPx)));
        ctx.fillStyle = uCol.hex;
        ctx.fillRect(ux, topPad, 3, Math.max(0, uy - halfGapPx - topPad));
        ctx.fillRect(ux, uy + halfGapPx, 3, Math.max(0, (h - botPad) - (uy + halfGapPx)));
        ctx.font = '700 10px ' + palette.fontMono;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = uCol.glow;
        ctx.fillText(semiToSolfege(ug.semi, keyOffset), ux + uW * 0.5, uy);
        ctx.restore();
      }

      /* 3. Active 7-Color Solfege Wall + Fracture Lines + Aiming Ring */
      var activeTargetSemi = activeGate.gliss
        ? (activeGate.semi + (activeGate.endSemi - activeGate.semi) * lockProg)
        : activeGate.semi;
      var targetMidi = tonicMidi + activeTargetSemi;
      var wallColor = getSolfegeColor(activeGate.semi, keyOffset);
      var wallTremorX = (lockProg > 0.12 && !reducedMotion)
        ? Math.sin(animClockSec * 62) * (1.2 + lockProg * 2.8)
        : 0;
      var wallX = wallBaseX + slideOffsetPx + wallTremorX;
      var targetY = semiToY(activeTargetSemi, topPad, plotH);
      var gapTop = clamp(targetY - halfGapPx, topPad + 4, h - botPad - 24);
      var gapBot = clamp(targetY + halfGapPx, topPad + 24, h - botPad - 4);
      var showWall = !(st && st.finished);

      if (showWall) {
        /* Upper colored wall column */
        var upH = Math.max(0, gapTop - topPad);
        if (upH > 1) {
          var upGrad = ctx.createLinearGradient(wallX, topPad, wallX + wallW, topPad);
          upGrad.addColorStop(0, wallColor.hex);
          upGrad.addColorStop(0.35, wallColor.dark);
          upGrad.addColorStop(1, palette.surface);
          drawRoundRect(ctx, wallX, topPad, wallW, upH, 6);
          ctx.fillStyle = upGrad;
          ctx.globalAlpha = 0.90;
          ctx.fill();
          ctx.globalAlpha = 1.0;
          ctx.strokeStyle = wallColor.glow;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        /* Lower colored wall column */
        var loH = Math.max(0, (h - botPad) - gapBot);
        if (loH > 1) {
          var loGrad = ctx.createLinearGradient(wallX, gapBot, wallX + wallW, gapBot);
          loGrad.addColorStop(0, wallColor.hex);
          loGrad.addColorStop(0.35, wallColor.dark);
          loGrad.addColorStop(1, palette.surface);
          drawRoundRect(ctx, wallX, gapBot, wallW, loH, 6);
          ctx.fillStyle = loGrad;
          ctx.globalAlpha = 0.90;
          ctx.fill();
          ctx.globalAlpha = 1.0;
          ctx.strokeStyle = wallColor.glow;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        /* Translucent force-field gate inside the wall opening that fractures as lockProg -> 1 */
        ctx.save();
        ctx.fillStyle = lockProg > 0.05 ? palette.live : wallColor.hex;
        ctx.globalAlpha = 0.16 + lockProg * 0.28;
        ctx.fillRect(wallX + 2, gapTop, wallW - 4, gapBot - gapTop);
        ctx.restore();

        /* Crisp white fracture cracks radiating from center as push force builds */
        if (lockProg > 0.16) {
          var crackAlpha = clamp((lockProg - 0.16) / 0.84, 0, 1);
          var cxCrack = wallX + wallW * 0.5;
          ctx.save();
          ctx.strokeStyle = palette.ink;
          ctx.lineWidth = 1.5 + crackAlpha * 1.2;
          ctx.globalAlpha = 0.35 + crackAlpha * 0.65;
          ctx.beginPath();
          var reach = 10 + crackAlpha * 28;
          ctx.moveTo(cxCrack, targetY);
          ctx.lineTo(cxCrack - reach * 0.55, targetY - reach * 0.72);
          ctx.moveTo(cxCrack, targetY);
          ctx.lineTo(cxCrack + reach * 0.45, targetY - reach * 0.58);
          ctx.moveTo(cxCrack, targetY);
          ctx.lineTo(cxCrack - reach * 0.40, targetY + reach * 0.80);
          ctx.moveTo(cxCrack, targetY);
          ctx.lineTo(cxCrack + reach * 0.62, targetY + reach * 0.48);
          ctx.stroke();
          ctx.restore();
        }

        /* Wall-Mounted Aiming Ring (Real-time Pitch vs Target Gap) */
        var ringCx = wallX + wallW * 0.5;
        var ringCy = targetY;
        var ringR = clamp(halfGapPx * 1.02, 22, 32);

        /* Subtle horizontal target laser guide toward ball */
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(w * 0.22, targetY);
        ctx.lineTo(wallX - 2, targetY);
        ctx.strokeStyle = lockProg > 0.05 ? palette.live : wallColor.hex;
        ctx.globalAlpha = lockProg > 0.05 ? 0.62 : 0.32;
        ctx.lineWidth = lockProg > 0.05 ? 1.8 : 1.1;
        ctx.stroke();
        ctx.restore();

        /* Outer aiming halo ring (0 blur) */
        ctx.beginPath();
        ctx.arc(ringCx, ringCy, ringR + 5, 0, Math.PI * 2);
        ctx.strokeStyle = lockProg > 0.05 ? palette.live : wallColor.glow;
        ctx.globalAlpha = 0.22 + lockProg * 0.25;
        ctx.lineWidth = 4;
        ctx.stroke();

        /* Main aiming ring */
        ctx.beginPath();
        ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = lockProg > 0.05 ? palette.live : wallColor.hex;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        /* 4 cardinal reticle ticks */
        ctx.beginPath();
        ctx.moveTo(ringCx - ringR - 5, ringCy); ctx.lineTo(ringCx - ringR + 3, ringCy);
        ctx.moveTo(ringCx + ringR - 3, ringCy); ctx.lineTo(ringCx + ringR + 5, ringCy);
        ctx.moveTo(ringCx, ringCy - ringR - 5); ctx.lineTo(ringCx, ringCy - ringR + 3);
        ctx.moveTo(ringCx, ringCy + ringR - 3); ctx.lineTo(ringCx, ringCy + ringR + 5);
        ctx.strokeStyle = palette.ink;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        /* Radial Lock-On Progress Arc (0 -> 350ms fill) */
        if (lockProg > 0.01) {
          strokePhosphorPath(ctx, palette.live, 3.0, function () {
            ctx.beginPath();
            ctx.arc(ringCx, ringCy, ringR + 1, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * lockProg);
          });
        }

        /* High-contrast Solfege + Note Pill right on the wall face */
        var solText = semiToSolfege(activeGate.semi, keyOffset);
        var noteText = midiToNoteName(tonicMidi + activeGate.semi);
        var badgeW = Math.max(wallW + 14, 62);
        var badgeH = 34;
        var badgeX = ringCx - badgeW * 0.5;
        var badgeY = (targetY > topPad + 56) ? (gapTop - badgeH - 8) : (gapBot + 8);
        badgeY = clamp(badgeY, topPad + 6, h - botPad - badgeH - 6);

        drawRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 9);
        ctx.fillStyle = palette.recessed;
        ctx.globalAlpha = 0.94;
        ctx.fill();
        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = wallColor.hex;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = '800 13px ' + palette.fontMono;
        ctx.fillStyle = wallColor.glow;
        ctx.fillText(solText, ringCx, badgeY + 12, badgeW - 8);
        ctx.font = '600 9px ' + palette.fontMono;
        ctx.fillStyle = palette.inkMuted;
        ctx.fillText(noteText, ringCx, badgeY + 25, badgeW - 8);
      }

      /* 4. Bouncy Glowing Ball + Real-Time Pitch Gap Indicator */
      var ballRestX = Math.round(w * 0.30);
      var displaySemi;
      if (liveVoice.voiced) {
        var effMidi = octaveFold ? foldMidiNearTarget(liveVoice.midi, targetMidi) : liveVoice.midi;
        displaySemi = effMidi - tonicMidi;
      } else {
        displaySemi = (modeState === "running") ? activeTargetSemi : 0;
      }
      var ballY = semiToY(displaySemi, topPad, plotH);
      var ballBaseR = liveVoice.voiced ? (11 + clamp(liveVoice.rms * 16, 0, 4.5)) : 10;

      var ballX = ballRestX;
      var scaleX = 1.0;
      var scaleY = 1.0;
      var ballCore = wallColor.hex;
      var ballGlow = wallColor.glow;

      if (breakLungeSec > 0 && !reducedMotion) {
        var lungeFrac = clamp(breakLungeSec / 0.22, 0, 1);
        ballX = ballRestX + lungeFrac * 44;
        scaleX = 1 + 0.28 * lungeFrac;
        scaleY = 1 - 0.18 * lungeFrac;
        ballCore = palette.live;
        ballGlow = palette.ink;
      } else if (modeState === "running" && liveVoice.voiced) {
        if (lockProg > 0.02 || curZone === "perfect" || curZone === "good" || curZone === "vibrato") {
          /* Pushing forward into the wall with elastic compression! */
          var pressTargetX = Math.max(ballRestX, wallX - ballBaseR - 2);
          ballX = ballRestX + (pressTargetX - ballRestX) * (0.28 + 0.72 * lockProg);
          scaleX = 1 - 0.16 * lockProg;
          scaleY = 1 + 0.16 * lockProg;
          ballCore = palette.live;
          ballGlow = wallColor.glow;
        } else if (curZone === "sharp" || curZone === "flat" || curZone === "cracked") {
          /* Comical off-pitch elastic bounce outside the wall! */
          var bounce = Math.abs(Math.sin(animClockSec * 12.5));
          var wallFront = Math.max(ballRestX + 8, wallX - ballBaseR - 14);
          ballX = ballRestX + (wallFront - ballRestX) * (0.35 + 0.35 * (1 - bounce));
          scaleX = 1 - 0.12 * (1 - bounce);
          scaleY = 1 + 0.12 * (1 - bounce);
          ballCore = palette.rec;
          ballGlow = "#FFB5AB";
        }
      } else if (!liveVoice.voiced) {
        /* Gentle idle breathing hover */
        if (!reducedMotion) {
          ballY += Math.sin(animClockSec * 3.2) * 3.0;
        }
        ballCore = palette.inkMuted;
        ballGlow = palette.ink;
      }

      /* Vertical pitch-gap beam on wall aiming ring showing exact delta */
      if (showWall && modeState === "running" && liveVoice.voiced && st && st.wallTransitionSec === 0) {
        var deltaY = ballY - targetY;
        var gapCol = (curZone === "perfect" || curZone === "good" || curZone === "vibrato") ? palette.live : palette.rec;
        if (Math.abs(deltaY) > 3) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(wallX - 6, targetY);
          ctx.lineTo(wallX - 6, ballY);
          ctx.strokeStyle = gapCol;
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.78;
          ctx.stroke();

          /* Live ball height tick dot on the aiming rail */
          ctx.beginPath();
          ctx.arc(wallX - 6, ballY, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = gapCol;
          ctx.globalAlpha = 1.0;
          ctx.fill();
          ctx.restore();
        }

        /* Crisp cents / aim readout next to ball */
        var errInt = Math.round(st.currentErrCents);
        var aimLabel = "";
        if (curZone === "perfect" || curZone === "good" || curZone === "vibrato") {
          aimLabel = "✓ ±" + Math.abs(errInt) + "¢";
        } else if (curZone === "sharp") {
          aimLabel = "▼ +" + Math.abs(errInt) + "¢";
        } else if (curZone === "flat") {
          aimLabel = "▲ −" + Math.abs(errInt) + "¢";
        }
        if (aimLabel) {
          ctx.font = '700 11px ' + palette.fontMono;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = gapCol;
          var labelYOff = (curZone === "sharp") ? -24 : (curZone === "flat" ? 24 : -24);
          ctx.fillText(aimLabel, ballX, clamp(ballY + labelYOff, topPad + 14, h - botPad - 14));
        }
      }

      /* Short luminous comet trail behind the ball */
      if (trailRing.length >= 2) {
        var trailStart = Math.max(1, trailRing.length - 28);
        for (var ti = trailStart; ti < trailRing.length; ti += 1) {
          var tp0 = trailRing[ti - 1];
          var tp1 = trailRing[ti];
          if (!tp0.voiced && !tp1.voiced) continue;
          var frac0 = (ti - trailStart) / Math.max(1, trailRing.length - trailStart);
          var tx0 = ballX - (trailRing.length - ti) * 3.4;
          var tx1 = ballX - (trailRing.length - 1 - ti) * 3.4;
          var s0 = octaveFold ? (foldMidiNearTarget(tp0.midi, targetMidi) - tonicMidi) : (tp0.midi - tonicMidi);
          var s1 = octaveFold ? (foldMidiNearTarget(tp1.midi, targetMidi) - tonicMidi) : (tp1.midi - tonicMidi);
          var ty0 = semiToY(s0, topPad, plotH);
          var ty1 = semiToY(s1, topPad, plotH);
          ctx.save();
          ctx.lineCap = "round";
          ctx.strokeStyle = zoneColor(tp1.zone);
          ctx.globalAlpha = 0.42 * frac0;
          ctx.lineWidth = 2.0 + 4.0 * frac0;
          ctx.beginPath();
          ctx.moveTo(tx0, ty0);
          ctx.lineTo(tx1, ty1);
          ctx.stroke();
          ctx.restore();
        }
      }

      /* Draw elastic glowing ball (0 blur) */
      drawGlowingBall(ctx, ballX, ballY, ballBaseR, ballCore, ballGlow, scaleX, scaleY, liveVoice.voiced, lockProg);

      /* 5. Sonic Shockwave Rings & Pooled Break Particles */
      for (var fx = gatePulseFx.length - 1; fx >= 0; fx -= 1) {
        var pfx = gatePulseFx[fx];
        pfx.age += dtSec;
        var maxAge = pfx.maxAge || 0.48;
        if (pfx.age > maxAge) {
          gatePulseFx.splice(fx, 1);
          continue;
        }
        var prog = pfx.age / maxAge;
        var px = pfx.x || wallBaseX;
        var py = pfx.y || targetY;
        ctx.beginPath();
        ctx.arc(px, py, 16 + prog * (reducedMotion ? 26 : 58), 0, Math.PI * 2);
        ctx.strokeStyle = pfx.color || palette.live;
        ctx.globalAlpha = (1 - prog) * 0.78;
        ctx.lineWidth = 3.2 * (1 - prog) + 0.6;
        ctx.stroke();
        ctx.globalAlpha = 1.0;
      }

      updateAndDrawParticles(ctx, dtSec);
    }

    function renderFrame(dtSec) {
      if (!canvas) return;
      var ctx = canvas.getContext("2d");
      if (!ctx) return;

      var w = canvasCssW;
      var h = canvasCssH;
      if (w < 40 || h < 40) return;

      ctx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);

      var st = gameCore ? gameCore.state : null;
      var activeVariant = st ? st.variant : variant;
      var isRush = activeVariant === "rush";
      var topPad = isRush ? 50 : 46;
      var botPad = 28;
      var plotH = Math.max(100, h - topPad - botPad);

      /* 420ms Hit-Stop micro-shake in survival mode (disabled for prefers-reduced-motion) */
      var shakeX = 0;
      var shakeY = 0;
      var inHitStop = Boolean(!isRush && st && st.hitStopRemaining > 0);
      if (inHitStop && !reducedMotion) {
        var frac = st.hitStopRemaining / HIT_STOP_SEC;
        var mag = 4.2 * frac;
        shakeX = Math.sin(st.hitStopRemaining * 110) * mag;
        shakeY = Math.cos(st.hitStopRemaining * 92) * mag * 0.6;
      }

      ctx.save();
      ctx.translate(shakeX, shakeY);

      /* 1. Recessed Dark Optical Stage Backdrop */
      ctx.fillStyle = palette.bg;
      ctx.fillRect(-10, -10, w + 20, h + 20);

      /* Subtle recessed bezel inner shadow line */
      ctx.strokeStyle = palette.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

      var curZone = st ? st.currentZone : (liveVoice.voiced ? "free" : "idle");

      if (isRush) {
        renderRushScene(ctx, w, h, topPad, botPad, plotH, dtSec, st);
      } else {
        /* ---- SURVIVAL MODE RENDERER (v36 scrolling corridors + 7-color solfege accents + glowing ball) ---- */
        var runBeat = st ? st.runBeat : 0;
        var beatsVis = st ? st.beatsVisible : currentStage.beatsVisible;
        var tolSemi = (st ? st.tolCents : currentStage.tolCents) / 100;
        var playheadX = Math.round(w * 0.28);
        var pxPerBeat = (w - playheadX) / Math.max(2.5, beatsVis * 0.72);
        var pxPerSemi = plotH / 18;
        var keyOff = (st ? st.stage.keyOffset : currentStage.keyOffset) || 0;

        /* 2. Oscilloscope Graticule (Semitone Ticks + Beat Grid + Solfege Scale) */
        var refSemis = [0, 2, 4, 7, 9, 12];
        ctx.font = '600 10px ' + palette.fontMono;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        for (var si = 0; si < refSemis.length; si += 1) {
          var rs = refSemis[si];
          var gy = semiToY(rs, topPad, plotH);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.strokeStyle = palette.line;
          ctx.globalAlpha = (rs === 0 || rs === 12) ? 0.55 : 0.25;
          ctx.lineWidth = (rs === 0 || rs === 12) ? 1.2 : 1;
          ctx.stroke();

          ctx.globalAlpha = (rs === 0 || rs === 12) ? 0.85 : 0.50;
          ctx.fillStyle = (rs === 0 || rs === 12) ? palette.ink : palette.inkFaint;
          ctx.fillText(semiToSolfege(rs, keyOff) + " " + midiToNoteName(tonicMidi + rs), 8, gy - 7);
        }
        ctx.globalAlpha = 1.0;

        /* Vertical scrolling beat lines */
        var minBeatVis = Math.floor(runBeat - playheadX / pxPerBeat);
        var maxBeatVis = Math.ceil(runBeat + (w - playheadX) / pxPerBeat);
        for (var b = minBeatVis; b <= maxBeatVis; b += 1) {
          if (b < 0) continue;
          var bx = playheadX + (b - runBeat) * pxPerBeat;
          ctx.beginPath();
          ctx.moveTo(bx, topPad);
          ctx.lineTo(bx, h - botPad);
          ctx.strokeStyle = palette.line;
          ctx.globalAlpha = (b % 4 === 0) ? 0.48 : 0.18;
          ctx.lineWidth = (b % 4 === 0) ? 1.2 : 1;
          ctx.stroke();
        }
        ctx.globalAlpha = 1.0;

        /* 3. Approaching Pitch Gate Corridors & 7-Color Accented Obstacle Walls */
        var gates = st ? st.stage.gates : currentStage.gates;
        var gateStates = st ? st.gateStates : null;
        var halfGapPx = Math.max(12, tolSemi * pxPerSemi);

        for (var gi = 0; gi < gates.length; gi += 1) {
          var g = gates[gi];
          var gx0 = playheadX + (g.beat - runBeat) * pxPerBeat;
          var gx1 = playheadX + (g.beat + g.len - runBeat) * pxPerBeat;
          if (gx1 < -40 || gx0 > w + 40) continue;

          var gs = gateStates ? gateStates[gi] : null;
          var status = gs ? gs.status : "pending";
          var isCur = Boolean(st && st.activeGateIdx === gi);
          var solCol = getSolfegeColor(g.semi, keyOff);
          var borderCol = solCol.hex;
          var fillAlpha = 0.15;
          if (status === "perfect" || (isCur && (st.currentZone === "perfect" || st.currentZone === "vibrato"))) {
            borderCol = palette.live;
            fillAlpha = 0.24;
          } else if (status === "good") {
            borderCol = palette.live;
            fillAlpha = 0.18;
          } else if (status === "crash" || (isCur && (st.currentZone === "sharp" || st.currentZone === "flat" || st.currentZone === "cracked" || st.currentZone === "silent"))) {
            borderCol = palette.rec;
            fillAlpha = 0.24;
          }

          /* Sample smoothstep corridor curve (18 slices for S-curves, 2 for flat gates) */
          var segs = g.gliss ? 18 : 2;
          var topPts = [];
          var botPts = [];
          for (var k = 0; k <= segs; k += 1) {
            var u = k / segs;
            var sampleBeat = g.beat + u * g.len;
            var px = playheadX + (sampleBeat - runBeat) * pxPerBeat;
            var py = semiToY(evaluateGateTargetSemi(g, sampleBeat), topPad, plotH);
            topPts.push([px, py - halfGapPx]);
            botPts.push([px, py + halfGapPx]);
          }

          /* Upper solid obstacle wall */
          ctx.beginPath();
          ctx.moveTo(topPts[0][0], topPad);
          for (var t1 = 0; t1 < topPts.length; t1 += 1) ctx.lineTo(topPts[t1][0], Math.max(topPad, topPts[t1][1]));
          ctx.lineTo(topPts[topPts.length - 1][0], topPad);
          ctx.closePath();
          ctx.fillStyle = palette.surface;
          ctx.globalAlpha = 0.88;
          ctx.fill();

          /* Lower solid obstacle wall */
          ctx.beginPath();
          ctx.moveTo(botPts[0][0], h - botPad);
          for (var b1 = 0; b1 < botPts.length; b1 += 1) ctx.lineTo(botPts[b1][0], Math.min(h - botPad, botPts[b1][1]));
          ctx.lineTo(botPts[botPts.length - 1][0], h - botPad);
          ctx.closePath();
          ctx.fill();

          /* Glowing corridor interior */
          ctx.beginPath();
          ctx.moveTo(topPts[0][0], topPts[0][1]);
          for (var ci = 1; ci < topPts.length; ci += 1) ctx.lineTo(topPts[ci][0], topPts[ci][1]);
          for (var cj = botPts.length - 1; cj >= 0; cj -= 1) ctx.lineTo(botPts[cj][0], botPts[cj][1]);
          ctx.closePath();
          ctx.fillStyle = borderCol;
          ctx.globalAlpha = fillAlpha;
          ctx.fill();
          ctx.globalAlpha = 1.0;

          /* Crisp corridor edge rails */
          var drawEdges = function () {
            ctx.beginPath();
            ctx.moveTo(topPts[0][0], topPts[0][1]);
            for (var e1 = 1; e1 < topPts.length; e1 += 1) ctx.lineTo(topPts[e1][0], topPts[e1][1]);
            ctx.moveTo(botPts[0][0], botPts[0][1]);
            for (var e2 = 1; e2 < botPts.length; e2 += 1) ctx.lineTo(botPts[e2][0], botPts[e2][1]);
          };
          if (isCur || status === "perfect") {
            strokePhosphorPath(ctx, borderCol, 2.2, drawEdges);
          } else {
            ctx.strokeStyle = borderCol;
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.88;
            drawEdges();
            ctx.stroke();
            ctx.globalAlpha = 1.0;
          }

          /* Center target dashed guideline */
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          for (var m1 = 0; m1 <= segs; m1 += 1) {
            var mx = topPts[m1][0];
            var my = 0.5 * (topPts[m1][1] + botPts[m1][1]);
            if (m1 === 0) ctx.moveTo(mx, my);
            else ctx.lineTo(mx, my);
          }
          ctx.strokeStyle = palette.ink;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();

          /* Solfege + Note badge */
          var labelX = Math.max(gx0 + 8, Math.min(gx1 - 36, gx0 + 10));
          var labelY = 0.5 * (topPts[0][1] + botPts[0][1]);
          if (labelX > 10 && labelX < w - 20) {
            ctx.font = '700 11px ' + palette.fontMono;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillStyle = palette.ink;
            ctx.globalAlpha = 0.92;
            var badgeText = g.gliss
              ? (semiToSolfege(g.semi, keyOff) + "→" + semiToSolfege(g.endSemi, keyOff))
              : (semiToSolfege(g.semi, keyOff) + " · " + midiToNoteName(tonicMidi + g.semi));
            ctx.fillText(badgeText, labelX, labelY);
            if (status === "perfect" || status === "good") {
              ctx.fillStyle = palette.live;
              ctx.fillText("✓", Math.min(gx1 - 14, labelX + 58), labelY);
            } else if (status === "crash") {
              ctx.fillStyle = palette.rec;
              ctx.fillText("✕", Math.min(gx1 - 14, labelX + 58), labelY);
            }
            ctx.globalAlpha = 1.0;
          }
        }

        /* Gate clear burst waves */
        for (var fx2 = gatePulseFx.length - 1; fx2 >= 0; fx2 -= 1) {
          var pfx2 = gatePulseFx[fx2];
          pfx2.age += dtSec;
          if (pfx2.age > 0.45) {
            gatePulseFx.splice(fx2, 1);
            continue;
          }
          var prog2 = pfx2.age / 0.45;
          var pfxX2 = playheadX + (pfx2.beat - runBeat) * pxPerBeat;
          var pfxY2 = semiToY(pfx2.semi, topPad, plotH);
          ctx.beginPath();
          ctx.arc(pfxX2, pfxY2, 12 + prog2 * 34, 0, Math.PI * 2);
          ctx.strokeStyle = pfx2.tone === "rec" ? palette.rec : palette.live;
          ctx.globalAlpha = (1 - prog2) * 0.7;
          ctx.lineWidth = 2.5 * (1 - prog2) + 0.5;
          ctx.stroke();
          ctx.globalAlpha = 1.0;
        }

        /* 4. Fixed Playhead Vertical Hairline (x = 28%) */
        ctx.beginPath();
        ctx.moveTo(playheadX, topPad - 8);
        ctx.lineTo(playheadX, h - botPad + 6);
        ctx.strokeStyle = palette.ink;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = 1.0;

        /* 5. Glowing Vocal Ribbon Trail */
        if (trailRing.length >= 2) {
          for (var ti2 = 1; ti2 < trailRing.length; ti2 += 1) {
            var pPrev = trailRing[ti2 - 1];
            var pCur = trailRing[ti2];
            if (!pPrev.voiced && !pCur.voiced) continue;
            var x0 = modeState === "running"
              ? (playheadX + (pPrev.beat - runBeat) * pxPerBeat)
              : (playheadX - (trailRing.length - ti2) * 2.4);
            var x1 = modeState === "running"
              ? (playheadX + (pCur.beat - runBeat) * pxPerBeat)
              : (playheadX - (trailRing.length - 1 - ti2) * 2.4);
            if (x1 < -10 || x0 > w + 10) continue;

            var y0 = semiToY(pPrev.midi - tonicMidi, topPad, plotH);
            var y1 = semiToY(pCur.midi - tonicMidi, topPad, plotH);
            var col = zoneColor(pCur.zone);
            var segAlpha = clamp((x1 / Math.max(1, playheadX)), 0.15, 1.0);

            ctx.save();
            ctx.lineCap = "round";
            if (!pCur.voiced || pCur.coasting) {
              ctx.setLineDash([4, 4]);
              ctx.strokeStyle = palette.inkFaint;
              ctx.globalAlpha = 0.35 * segAlpha;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.stroke();
            } else {
              var jitter = (pCur.zone === "cracked" || pCur.zone === "sharp" || pCur.zone === "flat") && !reducedMotion
                ? Math.sin(ti2 * 13.7) * 2.4
                : 0;
              ctx.strokeStyle = col;
              ctx.globalAlpha = 0.16 * segAlpha;
              ctx.lineWidth = 10;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1 + jitter);
              ctx.stroke();
              ctx.globalAlpha = 0.95 * segAlpha;
              ctx.lineWidth = (pCur.zone === "perfect" || pCur.zone === "vibrato") ? 3.2 : 2.4;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1 + jitter);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        /* 6. Playhead Glowing Vocal Ball + Directional Chevron (0 blur) */
        var curSemi = liveVoice.midi - tonicMidi;
        if (st && st.octaveFold && st.activeGateIdx !== -1 && liveVoice.voiced) {
          var ag = st.stage.gates[st.activeGateIdx];
          var tMid = tonicMidi + evaluateGateTargetSemi(ag, runBeat);
          curSemi = foldMidiNearTarget(liveVoice.midi, tMid) - tonicMidi;
        }
        var cursorY = semiToY(curSemi, topPad, plotH);
        var orbCol = liveVoice.voiced ? zoneColor(curZone) : palette.inkMuted;
        var orbR = liveVoice.voiced ? (7.5 + clamp(liveVoice.rms * 14, 0, 4.5)) : 6.0;
        drawGlowingBall(ctx, playheadX, cursorY, orbR, orbCol, palette.ink, 1, 1, liveVoice.voiced, 0);

        if (modeState === "running" && liveVoice.voiced && st && st.activeGateIdx !== -1) {
          if (curZone === "sharp" || curZone === "flat") {
            ctx.font = '700 11px ' + palette.fontMono;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = palette.rec;
            var arrowTxt = curZone === "sharp"
              ? ("▲ +" + Math.round(st.currentErrCents) + "¢")
              : ("▼ " + Math.round(st.currentErrCents) + "¢");
            ctx.fillText(arrowTxt, playheadX, curZone === "sharp" ? cursorY - 20 : cursorY + 20);
          }
        }

        updateAndDrawParticles(ctx, dtSec);
      }

      /* Optional On-Device Selfie Camera PIP */
      var isLockedVisual = Boolean(st && (st.lockProgress > 0.05 || curZone === "perfect" || curZone === "vibrato"));
      drawCameraPip(ctx, w, h, topPad, botPad, isLockedVisual);

      /* Shared Top Telemetry HUD + Calibration Ring + Callout Banners */
      drawSharedHudAndOverlays(ctx, w, h, topPad, plotH, st, inHitStop, isRush, curZone);

      ctx.restore();
    }

    /* ----- Main 60fps / 120fps Loop ----- */

    function tickLoop(perfNow) {
      if (!active || destroyed) {
        rafId = 0;
        return;
      }
      var hasFx = activeParticleCount > 0 || gatePulseFx.length > 0 || Boolean(flashBanner && flashBanner.remainingSec > 0);
      if ((modeState === "idle" || modeState === "finished") && !micStream && !touchActive && !camEnabled && !hasFx) {
        /* 0%-CPU idle sleep when nothing is live */
        rafId = 0;
        renderFrame(0);
        return;
      }

      var dtSec = lastFramePerfMs > 0 ? clamp((perfNow - lastFramePerfMs) / 1000, 0.002, 0.08) : (1 / 60);
      lastFramePerfMs = perfNow;
      animClockSec += dtSec;
      if (breakLungeSec > 0) breakLungeSec = Math.max(0, breakLungeSec - dtSec);
      if (rushChimeGateSec > 0) rushChimeGateSec = Math.max(0, rushChimeGateSec - dtSec);

      var sample = sampleCurrentInput(dtSec);

      /* Calibration mode */
      if (modeState === "calibrating") {
        var calRes = calibrator.push({
          voiced: sample.voiced,
          rawMidi: sample.rawMidi,
          cmndfMin: yinState._out.cmndfMin
        }, dtSec);
        calibrator._lastProg = calRes.progress;
        emitHud(
          tr("ch_pr_cal_title"),
          sample.voiced ? midiToNoteName(sample.rawMidi) : "—",
          tr("ch_pr_cal_listening"),
          sample.voiced ? "live" : "idle",
          0,
          sample.voiced ? midiToNoteName(sample.rawMidi) : ""
        );
        if (calRes.locked) {
          setTonicMidi(calRes.tonicMidi);
          modeState = "idle";
          setBanner(
            tr("ch_pr_cal_locked", { note: midiToNoteName(tonicMidi), hz: Math.round(midiToFreq(tonicMidi)) }),
            "",
            "live",
            1.4
          );
          emitState();
        }
      } else if (modeState === "running" && gameCore) {
        var hasRunningAudio = Boolean(engine && engine.ctx && engine.ctx.state === "running");
        var nowAudio = hasRunningAudio ? engine.ctx.currentTime : 0;
        var simDt = dtSec;
        var inDacPreroll = false;

        if (hasRunningAudio && gameCore.state.variant === "survival") {
          if (nowAudio < runStartAudioSec) {
            inDacPreroll = true;
            lastTickAudioSec = runStartAudioSec;
          } else {
            simDt = clamp(nowAudio - lastTickAudioSec, 0, 0.08);
            lastTickAudioSec = nowAudio;
          }
        }

        if (!inDacPreroll && simDt > 0) {
          var wasInHitStop = gameCore.state.hitStopRemaining > 0;
          var speakerSafe = (inputMode === "voice" && !headphoneMode);
          /* Anti-bleed guard: suppress scoring/lock while guide chime + acoustic tail is active */
          var guideMuted = speakerSafe && (
            rushChimeGateSec > 0 ||
            (hasRunningAudio && nowAudio <= lastGuideEndAudioSec + 0.120)
          );

          var events = gameCore.step(simDt, {
            voiced: sample.voiced,
            midi: sample.midi,
            cracked: sample.cracked,
            guideMuted: guideMuted
          });

          if (wasInHitStop) {
            runPausedAudioSec += simDt;
            nextStepAudioSec += simDt;
          }

          /* Trail buffer push */
          trailRing.push({
            beat: gameCore.state.runBeat,
            midi: sample.midi,
            zone: gameCore.state.currentZone,
            voiced: sample.voiced,
            coasting: sample.coasting
          });
          if (trailRing.length > maxTrailPts) trailRing.shift();

          /* Process discrete game events */
          for (var ei = 0; ei < events.length; ei += 1) {
            var ev = events[ei];
            if (ev.type === "wall-ready") {
              scheduleRushGuideChime(ev.targetMidi, 0.008);
              emitState();
            } else if (ev.type === "wall-break") {
              playWallBreakSfx(ev.targetMidi, ev.perfect);
              var burstX = Math.round(canvasCssW * 0.58) + 22;
              var burstPlotH = Math.max(100, canvasCssH - 50 - 28);
              var burstY = semiToY(ev.targetSemi, 50, burstPlotH);
              spawnBreakParticles(burstX, burstY, ev.color, ev.perfect);
              gatePulseFx.push({
                x: burstX,
                y: burstY,
                beat: gameCore.state.runBeat,
                semi: ev.targetSemi,
                age: 0,
                maxAge: 0.48,
                color: ev.color ? ev.color.hex : palette.live,
                tone: "live",
                isRush: true
              });
              breakLungeSec = reducedMotion ? 0 : 0.22;
              if (ev.combo === 10) setBanner(tr("ch_pr_streak_10"), "", "live", 1.1);
              else if (ev.combo === 5) setBanner(tr("ch_pr_streak_5"), "", "live", 1.0);
              else if (ev.combo === 3) setBanner(tr("ch_pr_streak_3"), "", "live", 0.9);
              else if (ev.perfect) setBanner(tr("ch_pr_rush_break"), pickPool("rushBreak"), "live", 0.65);
              emitState();
            } else if (ev.type === "endless-phrase") {
              if (gameCore.state.variant === "survival") {
                var allSched = computeGuideSchedule(
                  { bpm: gameCore.state.bpm, gates: gameCore.state.stage.gates, phrasePreview: false },
                  tonicMidi,
                  { speakerSafe: speakerSafe }
                );
                for (var si = 0; si < allSched.length; si += 1) {
                  if (allSched[si].gateIndex >= ev.fromIndex) {
                    guideSchedule.push(allSched[si]);
                  }
                }
              }
            } else if (ev.type === "gate-pass") {
              var gObj = gameCore.state.stage.gates[ev.gateIndex];
              var sPlotH = Math.max(100, canvasCssH - 46 - 28);
              var sCol = getSolfegeColor(gObj.endSemi, gameCore.state.stage.keyOffset);
              spawnBreakParticles(Math.round(canvasCssW * 0.28), semiToY(gObj.endSemi, 46, sPlotH), sCol, ev.perfect);
              gatePulseFx.push({
                gateIndex: ev.gateIndex,
                beat: gObj.beat + gObj.len,
                semi: gObj.endSemi,
                age: 0,
                tone: "live"
              });
              /* Play subtle pass chime only if next gate is >= 0.34s away or headphone/touch */
              var nextG = gameCore.state.stage.gates[ev.gateIndex + 1];
              var beatSecNow = 60 / gameCore.state.bpm;
              var safeForChime = !nextG || headphoneMode || inputMode === "touch" ||
                ((nextG.beat - (gObj.beat + gObj.len)) * beatSecNow >= 0.34);
              if (safeForChime) {
                playGatePassChime(tonicMidi + gObj.endSemi);
              }
              if (ev.combo === 10) setBanner(tr("ch_pr_streak_10"), "", "live", 1.2);
              else if (ev.combo === 5) setBanner(tr("ch_pr_streak_5"), "", "live", 1.1);
              else if (ev.combo === 3) setBanner(tr("ch_pr_streak_3"), "", "live", 1.0);
              else if (ev.perfect) setBanner(tr("ch_pr_locked_hit"), pickPool("perfect"), "live", 0.75);
              emitState();
            } else if (ev.type === "crash") {
              var cr = ev.crash;
              stopAllSynthNodes();
              playCrashBrakeSfx(midiToFreq(tonicMidi + cr.targetSemi));
              gatePulseFx.push({
                gateIndex: cr.gateIndex,
                beat: cr.beat,
                semi: cr.targetSemi,
                age: 0,
                tone: "rec"
              });
              var absC = Math.abs(cr.errCents);
              var cTitle = cr.reason === "sharp" ? tr("ch_pr_crash_sharp", { c: absC })
                : (cr.reason === "flat" ? tr("ch_pr_crash_flat", { c: absC })
                  : (cr.reason === "cracked" ? tr("ch_pr_crash_crack") : tr("ch_pr_crash_silent")));
              setBanner(cTitle, pickPool(cr.reason), "rec", 1.15);
              emitState();
            } else if (ev.type === "run-complete") {
              finishRun(ev.result);
              break;
            }
          }

          /* Live HUD telemetry update */
          if (modeState === "running" && gameCore) {
            var z = gameCore.state.currentZone;
            var absErr = Math.round(Math.abs(gameCore.state.currentErrCents));
            var hudMetric = sample.voiced
              ? (z === "perfect" ? tr("ch_pr_hud_in_tune", { c: absErr })
                : (z === "vibrato" ? tr("ch_pr_hud_vibrato", { c: absErr })
                  : (z === "sharp" ? tr("ch_pr_hud_sharp", { c: absErr })
                    : (z === "flat" ? tr("ch_pr_hud_flat", { c: absErr })
                      : midiToNoteName(sample.midi)))))
              : (guideMuted ? tr("ch_pr_rush_listen") : tr("ch_pr_hud_silent"));
            var hudTone = (z === "perfect" || z === "vibrato") ? "live"
              : ((z === "sharp" || z === "flat" || z === "cracked" || z === "silent") ? "rec" : "accent");
            emitHud(
              inputMode === "voice" && !gameCore.state.runUsedTouch ? tr("ch_pr_badge_voice") : tr("ch_pr_badge_touch"),
              hudMetric,
              gameCore.state.variant === "rush"
                ? formatSpeedrunMs(gameCore.state.timeMs)
                : tr("ch_pr_hud_combo", { n: gameCore.state.combo }),
              hudTone,
              gameCore.state.currentErrCents,
              sample.voiced ? midiToNoteName(sample.midi) : ""
            );
          }
        }
      } else {
        /* Idle live oscilloscope preview when mic or touch is active */
        if (sample.voiced) {
          trailRing.push({ beat: 0, midi: sample.midi, zone: "free", voiced: true, coasting: false });
          if (trailRing.length > 80) trailRing.shift();
        }
      }

      if (flashBanner && flashBanner.remainingSec > 0) {
        flashBanner.remainingSec = Math.max(0, flashBanner.remainingSec - dtSec);
      }

      renderFrame(dtSec);
      rafId = requestAnimationFrame(tickLoop);
    }

    function ensureLoopRunning() {
      if (rafId || destroyed || !active) return;
      if (typeof requestAnimationFrame !== "function") return;
      lastFramePerfMs = typeof performance !== "undefined" ? performance.now() : 0;
      rafId = requestAnimationFrame(tickLoop);
    }

    function stopTimersAndAudio() {
      if (schedTimerId) {
        clearInterval(schedTimerId);
        schedTimerId = 0;
      }
      rushChimeGateSec = 0;
      stopAllSynthNodes();
    }

    function finishRun(result) {
      stopTimersAndAudio();
      modeState = "finished";

      if (!runOutcomeTracked) {
        runOutcomeTracked = true;
        var safeId = sanitizeStageIdForTelemetry(result.stageId);
        var isSuccess = Boolean(result.allCleared || (currentStage.endless && result.cleared > 0 && !result.aborted && result.livesLeft > 0));
        emitTelemetry(isSuccess ? ("nd/pitch/complete/" + safeId) : ("nd/pitch/fail/" + safeId));
      }

      if (result.allCleared) {
        if (result.variant === "rush") {
          setBanner(
            tr("ch_pr_rush_cleared", { sec: (result.timeMs / 1000).toFixed(2) }),
            tr("ch_pr_rush_replay"),
            "live",
            2.2
          );
        } else {
          setBanner(tr("ch_pr_stage_cleared"), pickPool("cleared"), "live", 1.5);
        }
        /* Reward: replay the full cleared melody via Web Audio */
        if (Array.isArray(result.melody) && result.melody.length > 0) {
          playMelodyPlayback(result.melody, result.bpm || currentStage.bpm);
        }
      }

      emitState();
      if (typeof d.onRunComplete === "function") {
        try { d.onRunComplete(result); } catch (_) {}
      }
    }

    /* ----- Pointer & Keyboard Handlers (Touch Preview + Shortcuts) ----- */

    function onPointerDown(ev) {
      if (!active || inputMode !== "touch") return;
      if (ev.button && ev.button !== 0) return;
      touchActive = true;
      touchPointerId = ev.pointerId;
      touchMidi = yToTouchMidi(ev.clientY);
      try {
        if (canvas && canvas.setPointerCapture) canvas.setPointerCapture(ev.pointerId);
      } catch (_) {}
      ev.preventDefault();
      ensureLoopRunning();
    }

    function onPointerMove(ev) {
      if (!active || inputMode !== "touch" || !touchActive) return;
      if (touchPointerId !== null && ev.pointerId !== touchPointerId) return;
      touchMidi = yToTouchMidi(ev.clientY);
      ev.preventDefault();
    }

    function onPointerUp(ev) {
      if (touchPointerId !== null && ev.pointerId !== touchPointerId) return;
      touchActive = false;
      touchPointerId = null;
    }

    function onVisibilityChange() {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        onVisibilityHidden();
      }
    }

    function onContextStateChange() {
      if (!engine || !engine.ctx) return;
      if (engine.ctx.state === "interrupted" && modeState === "running") {
        stop({ releaseMic: true, aborted: true, reason: "interrupted" });
        emitMicAlert("interrupted", tr("ch_pr_interrupted"), false);
      }
    }

    /* ----- Public API Methods ----- */

    function activate() {
      if (destroyed) return;
      active = true;
      detectReducedMotion();
      refreshTheme();
      resize();
      if (canvas) {
        canvas.addEventListener("pointerdown", onPointerDown, { passive: false });
        canvas.addEventListener("pointermove", onPointerMove, { passive: false });
        canvas.addEventListener("pointerup", onPointerUp);
        canvas.addEventListener("pointercancel", onPointerUp);
        if (typeof ResizeObserver === "function" && !resizeObserver) {
          resizeObserver = new ResizeObserver(function () { resize(); });
          resizeObserver.observe(canvas.parentElement || canvas);
        }
      }
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.addEventListener("resize", resize);
      }
      renderFrame(0);
      emitState();
    }

    function stop(opts) {
      var o = opts || {};
      var wasRunning = (modeState === "running" || modeState === "calibrating");
      var wasActiveRun = (modeState === "running");
      stopTimersAndAudio();
      modeState = "idle";
      touchActive = false;
      flashBanner = null;
      if (o.releaseMic) {
        releaseMicImmediate();
      }
      if (o.releaseCamera) {
        releaseCameraImmediate();
      }
      if (engine && typeof engine.setOutputHighpass === "function") {
        engine.setOutputHighpass(30);
      }
      if (rafId && !camEnabled) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (wasActiveRun && o.aborted && !runOutcomeTracked) {
        runOutcomeTracked = true;
        emitTelemetry("nd/pitch/fail/" + sanitizeStageIdForTelemetry(stageId));
      }
      if (wasRunning && o.aborted && gameCore && typeof d.onRunComplete === "function") {
        try {
          d.onRunComplete(gameCore.buildResult(true, o.reason || "aborted"));
        } catch (_) {}
      }
      renderFrame(0);
      emitState();
    }

    function deactivate() {
      active = false;
      releaseCameraImmediate(); /* 0ms synchronous video track stop */
      stop({ releaseMic: true, releaseCamera: true, aborted: false }); /* P1-9: 0ms mic & cam stop + HPF/playback restore */
      if (canvas) {
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerUp);
      }
      if (resizeObserver) {
        try { resizeObserver.disconnect(); } catch (_) {}
        resizeObserver = null;
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", resize);
      }
    }

    function onVisibilityHidden() {
      /* P1-9: 0ms synchronous mic & camera track kill — never defer via setTimeout! */
      var wasRunning = (modeState === "running" || modeState === "calibrating");
      stopTimersAndAudio();
      releaseMicImmediate();
      releaseCameraImmediate();
      modeState = "idle";
      touchActive = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (engine && typeof engine.setOutputHighpass === "function") {
        engine.setOutputHighpass(30);
      }
      if (wasRunning) {
        emitMicAlert("interrupted", tr("ch_pr_interrupted"), false);
      }
      emitState();
    }

    function setVariant(nextVariant) {
      var v = (String(nextVariant || "").toLowerCase() === "survival") ? "survival" : "rush";
      if (variant !== v) {
        variant = v;
        if (modeState === "running") {
          stop({ releaseMic: false, aborted: false });
        } else {
          renderFrame(0);
          emitState();
        }
      }
      return variant;
    }

    function toggleVariant() {
      return setVariant(variant === "rush" ? "survival" : "rush");
    }

    function getVariant() {
      return variant;
    }

    function setStage(id, opts) {
      var o = opts || {};
      stageId = String(id || "doremi").toLowerCase();
      if (o.dateStr) stageDateStr = o.dateStr;
      if (o.rivalTarget !== undefined) rivalTarget = o.rivalTarget;
      currentStage = getStage(stageId, stageDateStr);
      stageId = currentStage.id;
      if (modeState === "running") {
        stop({ releaseMic: false, aborted: false });
      }
      trailRing.length = 0;
      clearParticles();
      renderFrame(0);
      emitState();
    }

    function setTonicMidi(midi) {
      tonicMidi = foldMidiToTonicRange(midi);
      yinState.tonicMidi = tonicMidi;
      touchMidi = tonicMidi;
      writeSavedTonic(tonicMidi);
      if (gameCore) gameCore.state.tonicMidi = tonicMidi;
      renderFrame(0);
      emitState();
    }

    function setTonicPreset(preset) {
      var m = TONIC_PRESETS[preset];
      if (typeof m === "number") setTonicMidi(m);
    }

    function shiftTonic(deltaSemi) {
      setTonicMidi(clamp(tonicMidi + deltaSemi, TONIC_MIN_MIDI, TONIC_MAX_MIDI));
    }

    function setInputMode(mode) {
      var next = mode === "touch" ? "touch" : "voice";
      if (next === "voice" && !canUseMic()) {
        emitTelemetry("nd/pitch/mic_deny");
        emitTelemetry("nd/pitch/touch_fallback");
        emitMicAlert(isInAppWebView() ? "webview" : "unavailable", tr("ch_pr_mic_fallback"), true);
        next = "touch";
      }
      var switchedToTouch = (next === "touch" && inputMode !== "touch");
      inputMode = next;
      if (inputMode === "touch") {
        releaseMicImmediate(); /* Gate P5-2: instant mic release on touch switch */
        if (switchedToTouch) emitTelemetry("nd/pitch/touch_fallback");
      }
      if (gameCore) {
        gameCore.setInputMode(inputMode); /* Gate P6-2: marks runUsedTouch permanently */
      }
      applyAccompanimentMixPolicy();
      renderFrame(0);
      emitState();
      return inputMode;
    }

    function toggleInputMode() {
      return setInputMode(inputMode === "voice" ? "touch" : "voice");
    }

    function setHeadphoneMode(enabled) {
      headphoneMode = Boolean(enabled);
      applyAccompanimentMixPolicy();
      emitState();
      return headphoneMode;
    }

    function toggleHeadphoneMode() {
      return setHeadphoneMode(!headphoneMode);
    }

    function setSuddenDeath(enabled) {
      suddenDeath = Boolean(enabled);
      emitState();
    }

    function startCalibration() {
      if (!active) activate();
      stop({ releaseMic: false, aborted: false });
      if (inputMode !== "voice") {
        setInputMode("voice");
      }
      return openMicrophone().then(function (ok) {
        if (!ok) return false;
        calibrator.reset();
        calibrator._lastProg = 0;
        PocketPitchYIN.resetState(yinState);
        modeState = "calibrating";
        emitState();
        ensureLoopRunning();
        return true;
      });
    }

    function beginStageRun() {
      if (destroyed || !active) return false;
      if (engine && typeof engine.ensureContext === "function") {
        engine.ensureContext();
        if (engine.ctx && engine.ctx.state !== "running" && typeof engine.ctx.resume === "function") {
          try { engine.ctx.resume(); } catch (_) {}
        }
        if (engine.ctx && boundCtx !== engine.ctx) {
          if (boundCtx) {
            try { boundCtx.removeEventListener("statechange", onContextStateChange); } catch (_) {}
          }
          engine.ctx.addEventListener("statechange", onContextStateChange);
          boundCtx = engine.ctx;
        }
      }

      if (inputMode === "touch") {
        setAudioSessionType("playback", { forcePlayback: true });
      }

      currentStage = getStage(stageId, stageDateStr);
      stageId = currentStage.id;
      applyAccompanimentMixPolicy();

      PocketPitchYIN.resetState(yinState);
      yinState.tonicMidi = tonicMidi;

      gameCore = createPitchGameCore(currentStage, {
        variant: variant,
        tonicMidi: tonicMidi,
        suddenDeath: suddenDeath,
        inputMode: inputMode,
        transitionDurSec: reducedMotion ? 0.08 : RUSH_WALL_TRANSITION_SEC
      });

      runOutcomeTracked = false;
      trailRing.length = 0;
      gatePulseFx.length = 0;
      clearParticles();
      breakLungeSec = 0;
      rushChimeGateSec = 0;
      touchMidi = tonicMidi;
      flashBanner = (variant === "survival" && currentStage.phrasePreview)
        ? { title: tr("ch_pr_preview"), sub: "", tone: "accent", remainingSec: 1.4, totalSec: 1.4 }
        : (rivalTarget ? { title: tr("ch_pr_rival", { c: rivalTarget }), sub: "", tone: "accent", remainingSec: 1.6, totalSec: 1.6 } : null);

      /* P0-4 strict guide tone schedule (survival) or Wall 0 chime (rush) */
      guideSchedule = variant === "survival"
        ? computeGuideSchedule(currentStage, tonicMidi, { speakerSafe: inputMode === "voice" && !headphoneMode })
        : [];
      guideSchedIdx = 0;
      lastGuideEndAudioSec = -10;
      lastDrumHitAudioSec = -10;

      var nowAudio = (engine && engine.ctx) ? engine.ctx.currentTime : 0;
      /* >=160ms DAC warm-up before first beat/guide */
      runStartAudioSec = nowAudio + 0.18;
      lastTickAudioSec = runStartAudioSec;
      runPausedAudioSec = 0;
      nextStepIndex = 0;
      nextStepAudioSec = runStartAudioSec;

      modeState = "running";

      if (variant === "rush" && currentStage.gates.length > 0) {
        scheduleRushGuideChime(tonicMidi + currentStage.gates[0].semi, 0.05);
      }

      if (schedTimerId) clearInterval(schedTimerId);
      schedTimerId = setInterval(runLookaheadScheduler, 25);
      runLookaheadScheduler();

      emitTelemetry("nd/pitch/start/" + sanitizeStageIdForTelemetry(currentStage.id));
      if (inputMode === "touch") {
        emitTelemetry("nd/pitch/touch_fallback");
      }

      emitState();
      ensureLoopRunning();
      return true;
    }

    function start(opts) {
      var o = opts || {};
      if (o.stageId) {
        stageId = String(o.stageId).toLowerCase();
      }
      if (o.dateStr) {
        stageDateStr = o.dateStr;
      }
      if (o.variant) {
        variant = (String(o.variant).toLowerCase() === "survival") ? "survival" : "rush";
      }
      if (!active) activate();
      stop({ releaseMic: false, aborted: false });

      if (inputMode === "voice") {
        return openMicrophone().then(function () {
          return beginStageRun();
        });
      }
      return Promise.resolve(beginStageRun());
    }

    function retry() {
      return start({ stageId: stageId, dateStr: stageDateStr, variant: variant });
    }

    function reconnectMic() {
      releaseMicImmediate();
      inputMode = "voice";
      return openMicrophone();
    }

    function handleKeyDown(ev) {
      if (!active || !ev) return false;
      var code = ev.code || "";
      if (inputMode === "touch" && (code === "ArrowUp" || code === "ArrowDown")) {
        ev.preventDefault();
        touchActive = true;
        touchMidi = clamp(touchMidi + (code === "ArrowUp" ? 0.5 : -0.5), tonicMidi - 4, tonicMidi + 14);
        ensureLoopRunning();
        return true;
      }
      if (code === "KeyR" && !ev.repeat) {
        ev.preventDefault();
        retry();
        return true;
      }
      if (code === "Space" && !ev.repeat && modeState !== "running") {
        ev.preventDefault();
        start();
        return true;
      }
      if (code === "Escape") {
        ev.preventDefault();
        stop({ releaseMic: false, aborted: false });
        return true;
      }
      return false;
    }

    function setRecorderDestination(destNode) {
      recorderDest = destNode || null;
      if (guideBus && recorderDest && guideBus.context === recorderDest.context) {
        try { guideBus.connect(recorderDest); } catch (_) {}
      }
      if (micSource && recorderDest && micSource.context === recorderDest.context) {
        if (!micRecGain) {
          micRecGain = micSource.context.createGain();
          micRecGain.gain.value = 0.9;
          micSource.connect(micRecGain);
        }
        try { micRecGain.connect(recorderDest); } catch (_) {}
      }
    }

    function getState() {
      var st = gameCore ? gameCore.state : null;
      return {
        state: modeState,
        active: active,
        variant: variant,
        camEnabled: camEnabled,
        inputMode: inputMode,
        headphoneMode: headphoneMode,
        stageId: stageId,
        songId: currentStage.songId || null,
        dateStr: currentStage.dateStr || stageDateStr,
        tonicMidi: tonicMidi,
        tonicPreset: tonicMidi <= 51 ? "low" : (tonicMidi >= 58 ? "high" : "mid"),
        tonicNote: midiToNoteName(tonicMidi),
        tonicHz: Math.round(midiToFreq(tonicMidi)),
        suddenDeath: suddenDeath,
        micActive: Boolean(micStream),
        running: modeState === "running",
        cleared: st ? st.cleared : 0,
        totalGates: st ? st.stage.gates.length : currentStage.gates.length,
        timeMs: st ? st.timeMs : 0,
        lockProgress: st ? st.lockProgress : 0,
        lives: st ? st.lives : (suddenDeath ? 1 : 3)
      };
    }

    function destroy() {
      destroyed = true;
      deactivate();
      if (boundCtx) {
        try { boundCtx.removeEventListener("statechange", onContextStateChange); } catch (_) {}
        boundCtx = null;
      }
      if (guideBus) {
        try { guideBus.disconnect(); } catch (_) {}
        guideBus = null;
      }
    }

    return {
      activate: activate,
      deactivate: deactivate,
      onVisibilityHidden: onVisibilityHidden,
      setStage: setStage,
      setVariant: setVariant,
      toggleVariant: toggleVariant,
      getVariant: getVariant,
      setCameraEnabled: setCameraEnabled,
      toggleCameraEnabled: toggleCameraEnabled,
      isCameraEnabled: isCameraEnabled,
      playMelody: playMelodyPlayback,
      start: start,
      stop: stop,
      retry: retry,
      setInputMode: setInputMode,
      toggleInputMode: toggleInputMode,
      setHeadphoneMode: setHeadphoneMode,
      toggleHeadphoneMode: toggleHeadphoneMode,
      setSuddenDeath: setSuddenDeath,
      setTonicPreset: setTonicPreset,
      setTonicMidi: setTonicMidi,
      shiftTonic: shiftTonic,
      startCalibration: startCalibration,
      reconnectMic: reconnectMic,
      handleKeyDown: handleKeyDown,
      refreshTheme: refreshTheme,
      resize: resize,
      getState: getState,
      setRecorderDestination: setRecorderDestination,
      destroy: destroy
    };
  }

  var PocketPitchRunner = {
    VERSION: "37.0",
    STAGES: STAGES_META,
    SOLFEGE_COLORS: SOLFEGE_COLORS,
    RUSH_LOCK_HOLD_SEC: RUSH_LOCK_HOLD_SEC,
    PARTICLE_POOL_CAP: PARTICLE_POOL_CAP,
    TONIC_MIN_MIDI: TONIC_MIN_MIDI,
    TONIC_MAX_MIDI: TONIC_MAX_MIDI,
    TONIC_PRESETS: TONIC_PRESETS,
    PRIMARY_MIC_CONSTRAINTS: PRIMARY_MIC_CONSTRAINTS,
    CAM_VIDEO_CONSTRAINTS: CAM_VIDEO_CONSTRAINTS,
    WEBVIEW_UA_RE: WEBVIEW_UA_RE,
    YIN: PocketPitchYIN,
    getStage: getStage,
    generateDailyPitchStage: generateDailyPitchStage,
    evaluateGateTargetSemi: evaluateGateTargetSemi,
    computeGuideSchedule: computeGuideSchedule,
    createPitchGameCore: createPitchGameCore,
    createRushGameCore: createRushGameCore,
    buildRunMelody: buildRunMelody,
    getSolfegeColor: getSolfegeColor,
    foldMidiNearTarget: foldMidiNearTarget,
    computePitchErrorCents: computePitchErrorCents,
    formatSpeedrunMs: formatSpeedrunMs,
    midiToFreq: midiToFreq,
    freqToMidi: freqToMidi,
    midiToNoteName: midiToNoteName,
    semiToSolfege: semiToSolfege,
    isInAppWebView: isInAppWebView,
    canUseMic: canUseMic,
    canUseCamera: canUseCamera,
    create: createRunner
  };

  global.PocketPitchYIN = PocketPitchYIN;
  global.PocketPitchRunner = PocketPitchRunner;

  if (typeof module === "object" && module.exports) {
    module.exports = {
      PocketPitchYIN: PocketPitchYIN,
      PocketPitchRunner: PocketPitchRunner
    };
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
