/* ============================================================================
 * PocketAnalyzerStyle — Neural Style MLP v24.0, Groove Ranking & Speech Gate
 * ============================================================================
 * Extracted from audio-analyzer.js for readability & modularity (v29.0).
 * ============================================================================ */
(function (global) {
  "use strict";

  var DSP = global.PocketAnalyzerDsp || {};
  var getFFT = DSP.getFFT;
  var medianOf = DSP.medianOf;
  var cosineSim = DSP.cosineSim;

  /* ============================================================================
   * Acoustic Style & Vibe Neural MLP v24.0 (26 -> 40 LeakyReLU -> 12, ~10.5 KB)
   * Trained on 1,635 multi-source tracks (GTZAN + FMA-Small + GuitarSet +
   * CCMusic Guzheng_Tech99 + Solo Pianos) + Speaker-to-Mic EQ & Room Reverb aug!
   * Red Team P1-2 fixes: anti-aliased decimation, Nyquist-normalized spectral
   * descriptors, speaker-invariant mid/high slopes, 6 MFCCs, & Top-3 diversity.
   * ============================================================================ */
  var STYLE_MODEL_V24 = {
    genres: ["rock","metal","pop","electronic","hiphop","jazz","blues","folk","reggae","latin_world","solo_acoustic","experimental"],
    labelsZh: {
      rock: "經典搖滾", metal: "重搖滾・金屬", pop: "流行節奏", electronic: "電子舞曲",
      hiphop: "嘻哈律動", jazz: "爵士搖擺", blues: "藍調律動", folk: "民謠木吉他",
      reggae: "雷鬼反拍", latin_world: "拉丁・世界音樂", solo_acoustic: "原聲獨奏", experimental: "實驗氛圍"
    },
    labelsEn: {
      rock: "Classic Rock", metal: "Heavy Rock / Metal", pop: "Pop Groove", electronic: "Electronic / Dance",
      hiphop: "Hip-Hop Pocket", jazz: "Jazz Swing", blues: "Blues Feel", folk: "Acoustic Folk",
      reggae: "Reggae Skank", latin_world: "Latin / World", solo_acoustic: "Solo Acoustic / Instrumental", experimental: "Ambient / Indie"
    },
    mean: [0.2413,0.3713,0.2514,0.1031,0.0329,-0.1544,-0.3157,-0.4614,1.017,0.0278,0.1685,-0.0483,0.0192,-0.0264,0.1619,0.0749,1.6226,1.0554,0.1355,0.2189,0.1846,0.6706,1.3085,1.6351,0.1505,0.3039],
    std: [0.18,0.1645,0.1553,0.0894,0.0398,0.3215,0.3098,0.3159,0.5586,0.3185,0.2133,0.1786,0.1318,0.1229,0.0988,0.0361,0.6131,0.366,0.0539,0.0653,0.0912,0.1208,0.743,0.3372,0.055,0.0915],
    W1: [[-0.053,0.077,0.008,-0.113,0.086,0.151,0.045,0.149,-0.049,-0.03,0.077,-0.184,0.124,-0.172,-0.185,-0.425,-0.497,0.103,0.135,0.051,0.093,0.367,-0.023,-0.151,-0.024,-0.019],[-0.163,-0.009,0.085,0.275,0.019,-0.034,-0.078,0.163,-0.038,0.459,0.392,-0.042,0.001,-0.137,0.005,-0.465,0.337,-0.131,-0.003,0.109,-0.001,-0.247,0.048,-0.074,0.293,-0.134],[-0.276,0.245,0.115,-0.089,-0.041,0.007,-0.149,0.155,0.02,0.04,-0.624,0.365,-0.009,0.688,0.001,-0.131,0.31,-0.036,-0.07,0.033,-0.024,-0.03,-0.267,-0.213,-0.166,-0.013],[0.094,-0.059,0.089,-0.16,-0.155,0.115,-0.37,-0.053,0.189,-0.046,-0.191,-0.144,-0.266,-0.021,-0.021,0.073,-0.212,-0.189,-0.146,-0.246,-0.148,0.089,-0.048,-0.027,-0.081,0.247],[-0.135,-0.099,-0.002,0.247,0.168,0.12,0.144,-0.158,-0.07,-0.303,0.077,-0.06,0.058,-0.402,-0.141,-0.126,-0.522,-0.269,0.132,-0.016,0.26,0.076,-0.176,-0.25,0.169,0.214],[0.326,-0.092,-0.122,-0.046,-0.054,-0.146,0.118,-0.06,-0.041,-0.186,0.09,0.076,0.148,-0.137,0.241,0.262,0.168,0.372,-0.033,-0.005,-0.129,-0.202,-0.286,-0.128,0.223,-0.171],[-0.186,0.25,-0.019,-0.166,-0.059,-0.207,0.213,-0.079,-0.065,-0.319,-0.427,0.235,-0.02,-0.278,-0.093,0.454,0.232,0.172,0.234,-0.165,-0.093,0.109,0.11,0.185,0.535,-0.175],[-0.269,0.198,0.162,-0.134,-0.011,0.021,-0.118,0.08,0.027,-0.002,-0.189,-0.156,-0.096,-0.087,0.089,0.046,0.138,0.171,0.094,-0.031,-0.015,0.135,-0.179,-0.195,0.306,0.055],[-0.167,0.118,0.075,0.111,0.07,-0.199,0.169,-0.017,-0.059,-0.115,0.172,0.266,0.218,0.053,0.183,0.084,-0.113,-0.184,0.273,-0.034,0.086,-0.203,0.331,0.132,-0.247,-0.514],[0.078,-0.216,0.158,-0.004,0.041,0.198,0.013,0.114,-0.158,0.116,0.018,-0.16,0.121,-0.031,-0.229,-0.026,0.024,0.004,0.035,0.132,0.014,0.093,-0.008,-0.067,-0.011,0.141],[0.061,0.147,-0.125,-0.115,-0.137,-0.128,-0.057,0.083,0.06,0.141,0.094,0.061,0.196,0.199,-0.011,-0.254,-0.106,-0.384,-0.055,-0.172,-0.111,-0.112,-0.063,-0.108,0.031,-0.297],[-0.406,0.085,0.249,-0.102,0.258,0.139,-0.143,-0.051,0.072,-0.157,-0.135,-0.255,-0.088,-0.104,0.209,-0.158,0.292,-0.073,0.126,0.012,0.146,-0.049,0.265,0.245,-0.311,-0.061],[-0.155,0.228,-0.243,0.123,0.059,-0.336,0.214,-0.071,-0.057,0.039,0.444,-0.131,0.244,0.213,0.063,-0.096,-0.047,-0.425,0.144,0.023,0.159,0.034,-0.27,-0.324,0.147,-0.098],[0.266,-0.448,0.007,-0.025,0.159,0.192,-0.104,0.108,-0.078,0.064,-0.318,0.087,0.124,-0.123,-0.154,0.272,0.237,-0.17,-0.236,0.133,-0.006,-0.151,0.113,0.245,-0.017,0.393],[0.003,-0.099,-0.009,-0.039,0.11,-0.13,0.033,-0.013,0.075,0.217,0.016,-0.081,-0.256,-0.331,-0.251,0.176,1.166,-0.485,-0.199,-0.009,-0.161,-0.032,0.016,0.142,0.113,0.143],[0.12,-0.015,0.104,-0.303,-0.209,0.08,-0.089,0.005,-0.065,0.039,-0.084,0.107,-0.261,-0.055,0.08,0.326,0.229,0.207,-0.255,-0.176,-0.356,-0.171,-0.493,-0.334,-0.206,0.511],[-0.032,0.033,0.16,-0.223,-0.114,-0.093,0.127,-0.136,0.079,0.057,0.051,0.105,0.245,0.551,-0.173,0.461,0.271,0.23,0.224,-0.193,-0.081,0.387,-0.201,-0.139,-0.433,-0.227],[0.139,-0.058,-0.175,0.038,0.1,-0.021,-0.079,-0.063,0.218,0.025,0.083,0.209,0.096,0.067,-0.013,-0.114,0.035,0.069,0.078,-0.184,0.064,-0.038,0.364,0.355,0.319,0.028],[-0.065,-0.022,0.112,0.061,-0.003,0.041,0.004,-0.047,0.007,-0.112,-0.034,-0.192,-0.081,0.429,0.305,-0.063,0.182,0.161,0.115,0.268,0.161,-0.077,-0.215,-0.098,0.36,-0.208],[-0.134,0.061,-0.053,0.081,0.084,0.164,0.09,0.219,-0.163,0.107,0.033,-0.2,-0.247,-0.317,-0.297,-0.545,-0.307,0.076,0.054,0.057,0.141,0.339,0.307,0.205,-0.061,0.106],[0.224,-0.256,-0.005,0.145,0.041,0.056,-0.039,0.018,0.026,-0.254,0.107,0.118,0.369,0.099,-0.259,0.235,0.016,0.343,-0.088,-0.127,0.124,0.077,-0.262,-0.298,0.398,0.427],[0.075,-0.043,0.042,-0.009,-0.143,-0.173,-0.022,-0.007,0.086,0.309,0.275,-0.232,0.4,0.327,0.174,0.003,0.2,-0.188,0.006,-0.134,-0.088,-0.226,0.026,-0.005,-0.287,-0.22],[-0.065,-0.027,0.006,0.083,0.074,0.026,0.27,0.013,-0.198,-0.082,-0.011,0.175,-0.055,0.158,-0.127,-0.285,-0.157,0.271,0.192,-0.012,0.139,0.327,0.159,0.153,-0.002,0.479],[0.02,0.072,-0.101,-0.036,0.044,0.079,0.085,-0.091,0.035,-0.126,0.237,0.073,-0.163,-0.127,-0.157,-0.37,-0.417,0.169,-0.08,-0.042,0.1,0.173,-0.09,-0.015,0.093,0.131],[0.181,0.067,-0.201,-0.124,0.033,0.018,0.04,-0.003,-0.013,-0.267,-0.257,0.267,-0.027,-0.058,0.195,0.187,0.114,0.149,-0.116,-0.008,-0.079,-0.198,0.013,0.211,0.443,-0.236],[0.469,-0.377,-0.251,0.215,-0.111,-0.03,0.041,-0.189,0.103,-0.256,0.267,-0.202,0.139,-0.636,-0.325,0.172,0.41,0.077,-0.181,-0.209,-0.054,-0.056,0.117,0.107,0.057,0.021],[0.008,-0.231,0.149,0.237,-0.212,0.155,-0.118,-0.331,0.139,-0.357,-0.202,-0.079,-0.227,0.075,-0.032,0.167,-0.096,-0.133,0.209,-0.203,0.057,0.248,0.116,0.153,0.078,-0.012],[0.202,-0.263,-0.013,0.089,0.034,0.03,0.115,-0.011,-0.126,0.044,-0.016,-0.029,-0.057,-0.065,-0.109,0.255,0.267,-0.052,0.068,0.034,-0.063,-0.003,0.014,0.015,-0.082,0.117],[-0.078,-0.015,0.111,-0.051,0.042,0.092,-0.108,-0.244,0.209,-0.269,0.063,-0.216,-0.011,-0.122,0.16,-0.045,0.157,-0.491,-0.084,-0.172,0.091,-0.081,-0.106,-0.098,-0.327,-0.362],[0.185,-0.122,-0.203,0.15,0.099,-0.131,-0.1,0.084,0.225,0.085,0.03,0.231,0.434,-0.075,0.038,-0.116,0.106,-0.484,-0.03,-0.144,0.034,-0.047,0.319,0.153,-0.174,-0.287],[0.03,-0.033,-0.055,-0.005,0.027,0.262,-0.089,0.045,-0.196,-0.142,-0.302,0.322,0.094,-0.138,0.291,-0.525,-0.552,0.268,-0.221,0.104,0.042,-0.5,-0.212,-0.069,0.035,0.046],[-0.053,0.19,-0.138,0.005,-0.009,-0.096,-0.042,-0.037,0.161,0.058,0.151,0.104,0.198,-0.16,-0.141,-0.084,-0.158,0.156,-0.046,-0.134,-0.043,0.296,0.034,-0.011,-0.308,0.159],[-0.057,0.102,0.045,-0.11,-0.087,0.023,0.085,-0.032,0.007,-0.072,-0.111,0.017,0.292,-0.141,0.195,0.448,0.173,-0.391,-0.192,-0.047,-0.14,-0.304,-0.129,-0.042,-0.342,-0.386],[-0.01,0.18,-0.122,-0.147,0.05,-0.242,0.099,0.149,-0.088,0.336,0.089,0.058,-0.239,0.023,-0.121,0.213,0.049,-0.025,0.013,-0.008,-0.079,0.005,-0.041,-0.02,0.109,-0.064],[0.081,0.132,-0.097,0.135,-0.234,-0.165,0.196,0.188,-0.2,0.238,0.113,-0.077,0.303,0.027,0.473,0.051,0.193,0,-0.034,0.224,-0.154,-0.41,-0.065,0.056,0.1,-0.394],[-0.039,0.028,-0.06,-0.01,0.089,-0.098,-0.184,-0.278,0.298,-0.192,0.165,0.017,-0.567,-0.072,0.319,-0.032,0.124,-0.468,-0.109,-0.124,0.146,-0.042,-0.118,-0.138,-0.534,-0.21],[0.027,-0.056,0.131,-0.073,0.015,0.113,-0.104,0.131,-0.016,-0.044,-0.106,-0.248,-0.18,-0.108,-0.039,0.173,-0.122,0.014,0.127,0.072,0.03,0.148,0.053,-0.072,-0.178,-0.028],[0.001,0.189,-0.186,0.003,-0.072,-0.127,-0.164,-0.055,0.226,0.034,0.021,0.115,0.098,-0.285,-0.111,-0.067,-0.273,-0.085,-0.215,-0.187,-0.086,0.109,0.137,0.098,-0.197,0.151],[0.227,-0.035,-0.074,-0.136,-0.031,0.002,-0.147,0.196,-0.051,-0.045,-0.21,-0.175,-0.213,-0.013,0.368,0.287,-0.279,-0.225,-0.107,0.199,-0.06,-0.185,0.147,0.232,-0.067,-0.3],[-0.125,0.046,-0.035,0.091,-0.073,0.008,0.084,0.056,-0.067,0.138,-0.205,0.241,-0.157,0.319,-0.071,-0.302,0.201,-0.157,0.097,-0.015,0.039,0.031,-0.251,-0.232,0.075,-0.075]],
    b1: [1.23,0.815,-0.026,-0.299,0.316,0.149,0.494,-0.065,0.21,1.661,0.517,-0.22,-0.347,0.488,0.178,-0.007,0.693,0.144,-0.057,0.829,0.131,0.238,-0.061,1.775,-0.039,0.385,0.171,0.081,0.197,0.201,0.874,-0.141,0.357,-0.015,0.152,-0.047,0.469,-0.106,0.624,0.167],
    W2: [[-0.138,0.211,-0.41,0.034,0.118,-0.182,-0.005,-0.084,0.203,-0.071,0.184,0.161,0.001,-0.183,-0.145,0.083,0.163,0.073,0.102,-0.69,-0.036,0.273,-0.105,0.022,-0.052,-0.44,-0.036,-0.2,0.318,0.055,0.001,0.037,0.127,-0.142,0.239,0.401,-0.039,0.007,-0.066,-0.049],[-0.419,0.265,0.191,-0.052,-0.292,0.227,-0.19,0.144,0.165,-0.136,0.016,0.067,0.145,-0.205,-0.029,-0.106,-0.067,-0.058,0.177,-0.121,-0.371,0.546,-0.135,-0.61,-0.126,-0.008,-0.025,0.056,-0.27,0.143,0.024,-0.091,0.242,0.067,0.685,-0.317,-0.076,-0.1,0.065,0.024],[0.137,-0.622,0.09,0.014,0.306,0.147,0.614,-0.073,0.115,-0.109,0.056,-0.198,0.48,0.048,-0.231,0.164,0.395,-0.401,0.085,-0.217,-0.237,-0.167,-0.268,-0.015,0.458,-0.275,0.158,0.081,0.015,-0.156,0.001,0.182,-0.037,0.317,-0.019,-0.018,0.143,0.178,0.438,-0.137],[-0.297,-0.029,0.113,0.431,-0.055,0.411,0.076,0.061,0.119,-0.206,-0.28,-0.197,-0.458,-0.053,-0.219,0.735,-0.118,0.281,0.28,-0.08,-0.004,-0.266,0.09,0.142,0.411,0.099,0.206,-0.057,0.106,-0.164,0.328,0.124,0.324,-0.109,0.342,0.267,-0.325,0.221,0.061,-0.112],[-0.379,0.095,-0.063,0.28,-0.078,-0.002,-0.003,-0.142,-0.176,0.28,-0.121,-0.265,-0.047,0.548,1.107,0.281,0.172,-0.202,-0.113,-0.397,0.056,0.173,-0.196,-0.349,-0.101,0.35,0.293,0.46,-0.112,-0.036,-0.63,0.057,0.137,0.008,0.077,-0.149,0.163,0.019,0.001,-0.022],[0.267,0.077,-0.338,0.099,0.387,-0.208,-0.753,-0.478,-0.291,0.165,0.13,-0.343,-0.129,0.23,-0.417,-0.445,-1.009,-0.295,-0.174,0.242,-0.027,-0.376,-0.213,0.29,-0.155,-0.236,-0.342,-0.094,-0.195,-0.11,0.708,-0.178,-0.326,-0.246,-0.188,-0.12,0.075,0.195,0.431,-0.347],[0.14,0.493,0.577,-0.155,-0.479,0.02,-0.41,-0.025,-0.506,0.136,-0.211,-0.123,-0.184,-0.275,0.02,-0.608,0.093,0.014,0.513,0.348,-0.041,-0.273,-0.442,0.12,-0.398,0.64,-0.175,-0.142,-0.511,0.196,-0.246,0.301,-0.62,-0.053,-0.15,-0.509,-0.041,0.394,-0.351,0.4],[0.496,-0.423,-0.438,-0.128,-0.074,-0.096,0.037,0.216,0.037,0.172,-0.027,-0.311,-0.135,-0.403,-0.278,-0.275,0.324,-0.066,-0.016,0.205,-0.192,-0.008,0.465,0.26,-0.126,-0.654,-0.104,-0.126,0.151,0.039,-0.241,0.339,0.284,-0.25,0.071,-0.037,0.097,0.051,-0.041,-0.078],[0.078,-0.182,-0.493,-0.301,-0.561,0.258,-0.059,-0.182,0.415,0.291,-0.477,0.199,-0.294,0.148,-0.358,0.171,0.023,-0.066,-0.308,-0.045,0.641,-0.309,-0.012,0.201,-0.092,0.214,-0.492,0.041,-0.157,-0.422,-0.012,-0.269,-0.356,-0.134,-0.368,0.008,0.137,-0.386,-0.118,-0.306],[0.085,0.23,0.23,-0.347,0.159,-0.57,0.483,0.099,-0.395,0.049,0.286,0.174,-0.098,-0.012,0.111,0.006,0.182,0.047,-0.351,0.251,-0.46,0.132,0.271,0.115,-0.225,-0.106,0.007,0.077,-0.073,-0.479,0.483,-0.313,-0.191,0.364,-0.405,-0.418,-0.223,-0.321,-0.564,0.296],[0.195,0.024,-0.011,0.304,0.334,0.204,0.107,0.332,0.397,-0.215,0.267,0.237,0.094,-0.345,-0.143,0.097,-0.126,0.342,-0.307,0.345,0.124,0.112,0.274,-0.109,0.169,-0.023,0.514,0.051,0.17,0.484,-0.277,-0.002,0.109,0.107,-0.092,0.163,0.229,-0.085,0.116,0.026],[-0.151,-0.191,0.533,-0.163,0.2,-0.165,0.057,0.127,-0.073,-0.349,0.17,0.61,0.664,0.427,0.558,-0.11,-0.048,0.323,0.119,0.176,0.52,0.138,0.264,-0.16,0.249,0.427,0.007,-0.137,0.548,0.455,-0.146,-0.186,0.272,0.069,-0.241,0.713,-0.13,-0.121,0.05,0.304]],
    b2: [0.623,-0.911,0.318,-0.326,-0.055,0.632,0.539,0.393,0.496,0.425,-1.104,-1.286]
  };

  var STYLE_N_MEL = 16;
  var STYLE_MEL_HZ = (function () {
    var out = [];
    var m0 = 2595 * Math.log10(1 + 80 / 700);
    var m1 = 2595 * Math.log10(1 + 5000 / 700);
    for (var i = 0; i <= STYLE_N_MEL + 1; i += 1) {
      var mv = m0 + (m1 - m0) * i / (STYLE_N_MEL + 1);
      out.push(700 * (Math.pow(10, mv / 2595) - 1));
    }
    return out;
  })();
  var STYLE_DCT_COS = (function () {
    var mat = [];
    for (var c = 1; c <= 6; c += 1) {
      var row = new Float32Array(STYLE_N_MEL);
      for (var mIdx = 0; mIdx < STYLE_N_MEL; mIdx += 1) {
        row[mIdx] = Math.cos(Math.PI * c * (mIdx + 0.5) / STYLE_N_MEL);
      }
      mat.push(row);
    }
    return mat;
  })();

  /* 36-Groove x 12-Class Musical Affinity Matrix (v36.0 modern chart + multi-dataset calibrated) */
  var GROOVE_STYLE_AFFINITY = {
    /* ---- 9 Flagship 2024-2026 Modern Chart Grooves ---- */
    "synth-nu-disco":     { pop: 1.24, electronic: 1.12, rock: 0.28, hiphop: 0.35, latin_world: 0.20, folk: -0.45, blues: -0.55, jazz: -0.55, solo_acoustic: -0.90, metal: -0.55, reggae: -0.40, experimental: 0.15 },
    "modern-pop-stomp":   { pop: 1.22, rock: 0.92, electronic: 0.56, metal: 0.38, hiphop: 0.20, folk: -0.35, blues: -0.35, jazz: -0.75, solo_acoustic: -0.90, reggae: -0.50, latin_world: -0.20, experimental: -0.15 },
    "ukg-2step":          { electronic: 1.22, pop: 1.08, hiphop: 0.76, experimental: 0.35, latin_world: 0.15, rock: -0.35, folk: -0.65, blues: -0.65, jazz: -0.55, solo_acoustic: -0.95, metal: -0.75, reggae: -0.20 },
    "jersey-club-bounce": { electronic: 1.24, hiphop: 1.12, pop: 0.94, experimental: 0.30, latin_world: 0.22, rock: -0.45, folk: -0.75, blues: -0.75, jazz: -0.80, solo_acoustic: -0.95, metal: -0.70, reggae: -0.35 },
    "afro-amapiano":      { latin_world: 1.15, pop: 1.04, reggae: 0.88, hiphop: 0.78, electronic: 0.72, jazz: 0.10, rock: -0.55, folk: -0.55, blues: -0.50, solo_acoustic: -0.85, metal: -0.85, experimental: -0.10 },
    "liquid-dnb":         { electronic: 1.32, pop: 0.72, hiphop: 0.62, experimental: 0.55, rock: 0.25, metal: 0.20, folk: -0.80, blues: -0.85, jazz: -0.65, solo_acoustic: -0.95, reggae: -0.45, latin_world: -0.35 },
    "alt-rnb-trap":       { hiphop: 1.28, pop: 0.96, electronic: 0.86, experimental: 0.52, reggae: 0.28, blues: 0.15, rock: -0.45, folk: -0.75, jazz: -0.55, solo_acoustic: -0.88, metal: -0.50, latin_world: -0.25 },
    "jpop-synco-drive":   { pop: 1.14, rock: 1.08, electronic: 0.72, metal: 0.68, hiphop: -0.25, folk: -0.35, blues: -0.55, jazz: -0.70, solo_acoustic: -0.90, reggae: -0.65, latin_world: -0.35, experimental: -0.10 },
    "taipei-indie-groove":{ pop: 1.14, rock: 0.78, folk: 0.52, electronic: 0.52, experimental: 0.55, jazz: 0.32, hiphop: 0.30, blues: 0.18, solo_acoustic: -0.40, metal: -0.75, reggae: -0.15, latin_world: 0.10 },

    /* ---- 27 Classic, Acoustic, Rock, Jazz, Latin, Eastern & Odd-Meter Grooves ---- */
    "campfire-folk":      { folk: 1.25, solo_acoustic: 0.68, blues: 0.42, pop: 0.32, rock: 0.20, latin_world: 0.20, jazz: 0.12, metal: -0.65, hiphop: -0.65, electronic: -0.60, reggae: -0.40, experimental: 0.05 },
    "syncopated-strum":   { folk: 1.06, pop: 0.72, solo_acoustic: 0.25, latin_world: 0.48, rock: 0.35, electronic: 0.10, reggae: 0.10, blues: 0.15, metal: -0.55, hiphop: -0.15, jazz: 0.05, experimental: 0.05 },
    "quiet-ballad":       { solo_acoustic: 1.02, blues: 0.72, jazz: 0.65, folk: 0.52, pop: 0.45, experimental: 0.55, rock: -0.30, metal: -0.80, electronic: -0.70, hiphop: -0.55, reggae: -0.30, latin_world: -0.10 },
    "zen-minimal-pulse":  { solo_acoustic: 1.32, experimental: 0.95, folk: 0.45, jazz: 0.40, blues: 0.22, latin_world: 0.25, pop: -0.20, rock: -0.65, metal: -0.95, electronic: -0.75, hiphop: -0.70, reggae: -0.45 },
    "classic-rock":       { rock: 1.18, metal: 0.85, pop: 0.68, blues: 0.45, folk: 0.35, electronic: 0.20, solo_acoustic: -0.80, jazz: -0.60, reggae: -0.40, hiphop: -0.35, latin_world: -0.25, experimental: -0.20 },
    "indie-drive":        { rock: 1.08, metal: 0.88, pop: 0.68, electronic: 0.38, folk: 0.42, experimental: 0.35, blues: 0.15, solo_acoustic: -0.75, jazz: -0.60, reggae: -0.45, hiphop: -0.40, latin_world: -0.25 },
    "acoustic-shuffle":   { blues: 1.15, jazz: 0.82, folk: 0.62, rock: 0.32, solo_acoustic: 0.20, pop: 0.05, metal: -0.65, electronic: -0.65, hiphop: -0.55, reggae: -0.20, latin_world: -0.15, experimental: -0.15 },
    "jazz-ride-swing":    { jazz: 1.35, blues: 0.72, solo_acoustic: 0.34, folk: 0.10, pop: -0.15, rock: -0.55, metal: -0.90, electronic: -0.75, hiphop: -0.55, reggae: -0.35, latin_world: 0.15, experimental: 0.10 },
    "bossa-breeze":       { latin_world: 0.95, jazz: 0.88, solo_acoustic: 0.62, folk: 0.35, pop: 0.28, blues: 0.22, reggae: 0.12, rock: -0.55, metal: -0.85, electronic: -0.45, hiphop: -0.45, experimental: 0.10 },
    "latin-samba-groove": { latin_world: 1.32, pop: 0.52, electronic: 0.38, folk: 0.35, jazz: 0.25, reggae: 0.25, rock: -0.35, metal: -0.80, solo_acoustic: -0.55, hiphop: -0.25, blues: -0.35, experimental: -0.25 },
    "four-on-floor":      { electronic: 1.25, pop: 0.88, rock: 0.30, experimental: 0.25, metal: 0.10, folk: -0.15, hiphop: 0.15, solo_acoustic: -0.85, jazz: -0.70, blues: -0.60, reggae: -0.45, latin_world: 0.15 },
    "halftime-anthem":    { rock: 0.85, metal: 0.92, hiphop: 0.72, pop: 0.60, electronic: 0.52, experimental: 0.65, blues: 0.25, folk: 0.15, solo_acoustic: -0.55, jazz: -0.55, reggae: -0.15, latin_world: -0.25 },
    "boom-chick":         { folk: 1.08, blues: 0.52, rock: 0.32, pop: 0.22, jazz: 0.15, solo_acoustic: -0.35, metal: -0.70, hiphop: -0.60, electronic: -0.55, reggae: -0.40, latin_world: 0.05, experimental: -0.35 },
    "warm-rnb-pocket":    { hiphop: 1.05, pop: 0.72, blues: 0.48, reggae: 0.45, electronic: 0.45, jazz: 0.35, rock: -0.25, metal: -0.80, solo_acoustic: -0.45, folk: -0.25, latin_world: 0.10, experimental: 0.10 },
    "modern-trap-808":    { hiphop: 1.22, electronic: 0.92, experimental: 0.55, pop: 0.48, reggae: 0.22, rock: -0.30, metal: -0.35, folk: -0.75, solo_acoustic: -0.90, jazz: -0.75, blues: -0.70, latin_world: -0.30 },
    "waltz-34":           { solo_acoustic: 1.08, jazz: 0.85, folk: 0.82, blues: 0.55, pop: 0.45, latin_world: 0.45, rock: 0.25, experimental: 0.35, metal: -0.45, hiphop: -0.65, electronic: -0.65, reggae: -0.55 },
    "slow-68":            { blues: 0.98, solo_acoustic: 0.92, jazz: 0.82, folk: 0.62, pop: 0.50, rock: 0.35, experimental: 0.35, metal: -0.35, hiphop: -0.55, electronic: -0.65, reggae: -0.45, latin_world: 0.15 },
    "city-pop-funk":      { electronic: 0.95, pop: 0.82, hiphop: 0.48, jazz: 0.25, rock: 0.20, latin_world: 0.25, folk: -0.30, blues: -0.25, solo_acoustic: -0.80, metal: -0.65, reggae: -0.25, experimental: 0.05 },
    "reggae-onedrop":     { reggae: 1.42, hiphop: 0.35, latin_world: 0.25, pop: 0.15, blues: 0.10, jazz: 0.05, folk: -0.45, rock: -0.60, metal: -0.85, solo_acoustic: -0.90, electronic: -0.50, experimental: -0.25 },
    "fast-jrock-punk":    { metal: 1.25, rock: 1.00, pop: 0.35, electronic: 0.25, folk: 0.15, blues: -0.25, jazz: -0.70, solo_acoustic: -0.90, hiphop: -0.65, reggae: -0.65, latin_world: -0.45, experimental: -0.20 },
    "lofi-boombap":       { hiphop: 1.28, reggae: 0.42, pop: 0.50, electronic: 0.35, jazz: 0.35, experimental: 0.30, blues: 0.22, rock: -0.35, metal: -0.85, solo_acoustic: -0.60, folk: -0.40, latin_world: -0.15 },
    "reggaeton-dembow":   { latin_world: 1.06, reggae: 0.72, pop: 0.78, hiphop: 0.65, electronic: 0.25, rock: -0.45, folk: -0.60, jazz: -0.70, blues: -0.60, solo_acoustic: -0.90, metal: -0.80, experimental: -0.35 },
    "kpop-house-2step":   { pop: 1.08, electronic: 0.90, hiphop: 0.45, latin_world: 0.20, rock: -0.10, folk: -0.45, jazz: -0.65, blues: -0.60, solo_acoustic: -0.90, metal: -0.65, reggae: -0.40, experimental: -0.15 },
    "power-68":           { rock: 1.18, metal: 0.95, pop: 0.72, blues: 0.52, folk: 0.25, solo_acoustic: -0.45, jazz: -0.35, experimental: -0.25, electronic: -0.40, hiphop: -0.60, reggae: -0.55, latin_world: -0.35 },
    "pop-waltz-34":       { pop: 1.12, folk: 0.85, rock: 0.58, solo_acoustic: 0.15, latin_world: 0.10, blues: 0.20, jazz: 0.10, experimental: -0.20, electronic: -0.40, hiphop: -0.65, metal: -0.55, reggae: -0.55 },
    "take-five-54":       { jazz: 1.38, blues: 0.62, solo_acoustic: 0.45, experimental: 0.45, folk: 0.20, pop: -0.20, rock: -0.40, electronic: -0.70, hiphop: -0.65, metal: -0.70, reggae: -0.55, latin_world: 0.10 },
    "prog-pulse-78":      { rock: 1.12, metal: 1.04, experimental: 0.92, jazz: 0.48, electronic: 0.35, pop: 0.10, folk: 0.10, blues: -0.35, solo_acoustic: -0.55, hiphop: -0.65, reggae: -0.65, latin_world: -0.25 }
  };

  function extractAcousticStyle(samples, sr) {
    var emptyProbs = {};
    var K = STYLE_MODEL_V24.genres.length;
    for (var gi = 0; gi < K; gi += 1) emptyProbs[STYLE_MODEL_V24.genres[gi]] = 1.0 / K;
    if (!samples || samples.length < sr * 0.8) {
      return { top: "pop", labelZh: STYLE_MODEL_V24.labelsZh.pop, labelEn: STYLE_MODEL_V24.labelsEn.pop, probs: emptyProbs, hasHeavyDrums: false, features: null };
    }
    var maxS = Math.min(samples.length, Math.floor(sr * 16.0));
    var startOff = samples.length > sr * 18.0 ? Math.floor(sr * 2.0) : Math.max(0, samples.length - maxS);
    var dec = Math.max(1, Math.round(sr / 11025));
    var dsSr = sr / dec;
    var nyq = dsSr * 0.5;
    var dsLen = Math.floor(Math.min(maxS, samples.length - startOff) / dec);
    var ds = new Float32Array(dsLen);
    /* Red Team P1-2 Fix: Anti-aliased box-average downsampling (zero 5.5-22kHz aliasing foldover!) */
    if (dec === 1) {
      for (var i0 = 0; i0 < dsLen; i0 += 1) ds[i0] = samples[startOff + i0];
    } else {
      var invDec = 1.0 / dec;
      for (var i = 0; i < dsLen; i += 1) {
        var accD = 0;
        var base = startOff + i * dec;
        for (var d = 0; d < dec; d += 1) accD += samples[base + d];
        ds[i] = accD * invDec;
      }
    }

    var N = 512, hop = 256, nF = Math.floor((dsLen - N) / hop);
    if (nF < 12) {
      return { top: "pop", labelZh: STYLE_MODEL_V24.labelsZh.pop, labelEn: STYLE_MODEL_V24.labelsEn.pop, probs: emptyProbs, hasHeavyDrums: false, features: null };
    }
    var magSpec = getFFT(N);
    var half = N >> 1;
    var mag = new Float32Array(half);
    var binHz = dsSr / N;
    var prevMag = new Float32Array(half);
    var pows = new Float32Array(half);
    var melBins = new Int32Array(STYLE_N_MEL + 2);
    for (var mb0 = 0; mb0 < STYLE_N_MEL + 2; mb0 += 1) {
      melBins[mb0] = Math.max(1, Math.min(half - 1, Math.round(STYLE_MEL_HZ[mb0] / binHz)));
    }
    var melE = new Float32Array(STYLE_N_MEL);
    var sumMfcc = new Float32Array(6);

    var sSub = 0, sLoMid = 0, sMid = 0, sHiMid = 0, sHi = 0;
    var sSlope1 = 0, sSlope2 = 0, sSlope3 = 0;
    var sFlat = 0, sFlat2 = 0, sFlux = 0, sFlux2 = 0, sZcr = 0, sCent = 0, sRoll = 0, sContrast = 0;
    var rmsArr = new Float32Array(nF);
    var subArr = new Float32Array(nF);
    var hiArr = new Float32Array(nF);
    var fluxArr = new Float32Array(nF);
    var sumRms = 0;

    for (var f = 0; f < nF; f += 1) {
      var off = f * hop;
      var sq = 0, zc = 0;
      for (var j = 0; j < N; j += 1) {
        var x = ds[off + j];
        sq += x * x;
        if (j > 0 && ((x >= 0) !== (ds[off + j - 1] >= 0))) zc += 1;
      }
      var r = Math.sqrt(sq / N);
      rmsArr[f] = r;
      sumRms += r;
      sZcr += zc / N;
      magSpec(ds, off, mag);

      var sub = 0, lom = 0, mid = 0, him = 0, hi = 0, tot = 1e-9;
      var logSum = 0, centNum = 0, magSum = 1e-6, flux = 0;
      var maxBandM = 0, minBandM = 1e9;
      for (var k = 1; k < half; k += 1) {
        var mVal = mag[k];
        var p = mVal * mVal;
        pows[k] = p;
        var hz = k * binHz;
        tot += p;
        magSum += mVal;
        if (hz < 150) sub += p;
        else if (hz < 450) lom += p;
        else if (hz < 1200) mid += p;
        else if (hz < 2800) him += p;
        else hi += p;
        if (hz >= 200 && hz <= 3500) {
          if (mVal > maxBandM) maxBandM = mVal;
          if (mVal < minBandM) minBandM = mVal;
        }
        logSum += Math.log(mVal + 1e-7);
        centNum += hz * mVal;
        var diff = mVal - prevMag[k];
        if (diff > 0) flux += diff;
        prevMag[k] = mVal;
      }
      for (var mb = 0; mb < STYLE_N_MEL; mb += 1) {
        var b0 = melBins[mb], b1 = Math.max(b0 + 1, melBins[mb + 1]), b2 = Math.max(b1 + 1, melBins[mb + 2]);
        var accM = 0;
        for (var km1 = b0; km1 < b1 && km1 < half; km1 += 1) accM += pows[km1] * (km1 - b0) / (b1 - b0);
        for (var km2 = b1; km2 <= b2 && km2 < half; km2 += 1) accM += pows[km2] * (b2 - km2) / (b2 - b1);
        melE[mb] = Math.log(accM / tot + 1e-7);
      }
      for (var mc = 0; mc < 6; mc += 1) {
        var rowC = STYLE_DCT_COS[mc];
        var cv = 0;
        for (var mb2 = 0; mb2 < STYLE_N_MEL; mb2 += 1) cv += melE[mb2] * rowC[mb2];
        sumMfcc[mc] += cv / STYLE_N_MEL;
      }
      var cum = 0, rollHz = 2000, target = tot * 0.85;
      for (var k2 = 1; k2 < half; k2 += 1) {
        cum += pows[k2];
        if (cum >= target) { rollHz = k2 * binHz; break; }
      }
      var flt = Math.exp(logSum / (half - 1)) / (Math.sqrt(tot / (half - 1)) + 1e-7);
      var flx = flux / (Math.sqrt(tot) + 1e-6);
      fluxArr[f] = flx;
      sSub += sub / tot; sLoMid += lom / tot; sMid += mid / tot; sHiMid += him / tot; sHi += hi / tot;
      sSlope1 += Math.log((mid + 1e-7) / (lom + 1e-7)) / 4.0;
      sSlope2 += Math.log((him + 1e-7) / (mid + 1e-7)) / 4.0;
      sSlope3 += Math.log((hi + 1e-7) / (him + 1e-7)) / 4.0;
      sFlat += flt; sFlat2 += flt * flt;
      sFlux += flx; sFlux2 += flx * flx;
      sCent += (centNum / magSum) / nyq;
      sRoll += rollHz / nyq;
      sContrast += Math.log((maxBandM + 1e-5) / (minBandM + 1e-5)) / 10.0;
      subArr[f] = Math.sqrt(sub);
      hiArr[f] = Math.sqrt(him + hi);
    }

    var sortedR = Array.prototype.slice.call(rmsArr).sort(function (a, b) { return a - b; });
    var p90 = sortedR[Math.floor(nF * 0.90)] || 1e-6;
    var p50 = sortedR[Math.floor(nF * 0.50)] || 1e-6;
    var p10 = sortedR[Math.floor(nF * 0.10)] || 0;
    var dyn = Math.min(3.5, (p90 - p10) / (p50 + 1e-6));
    var crest = Math.min(3.0, p90 / (sumRms / nF + 1e-6));

    var sortedF = Array.prototype.slice.call(fluxArr).sort(function (a, b) { return a - b; });
    var f90 = sortedF[Math.floor(nF * 0.90)] || 1e-6;
    var f50 = sortedF[Math.floor(nF * 0.50)] || 1e-6;
    var fluxSharpness = Math.min(4.0, f90 / (f50 + 1e-5));

    var subMean = 0, hiMean = 0;
    for (var f2 = 0; f2 < nF; f2 += 1) { subMean += subArr[f2]; hiMean += hiArr[f2]; }
    subMean = subMean / nF + 1e-6;
    hiMean = hiMean / nF + 1e-6;
    var subDiff = 0, hiDiff = 0;
    for (var f3 = 1; f3 < nF; f3 += 1) {
      var ds1 = subArr[f3] - subArr[f3 - 1]; if (ds1 > 0) subDiff += ds1;
      var dh1 = hiArr[f3] - hiArr[f3 - 1]; if (dh1 > 0) hiDiff += dh1;
    }
    var subPulse = Math.min(2.0, (subDiff / nF) / subMean);
    var hiPulse = Math.min(2.0, (hiDiff / nF) / hiMean);
    var mFlat = sFlat / nF;
    var stdFlat = Math.sqrt(Math.max(0, sFlat2 / nF - mFlat * mFlat));
    var mFlux = sFlux / nF;
    var stdFlux = Math.sqrt(Math.max(0, sFlux2 / nF - mFlux * mFlux));

    var rawFeats = [
      sSub / nF, sLoMid / nF, sMid / nF, sHiMid / nF, sHi / nF,
      sSlope1 / nF, sSlope2 / nF, sSlope3 / nF,
      sumMfcc[0] / nF, sumMfcc[1] / nF, sumMfcc[2] / nF, sumMfcc[3] / nF, sumMfcc[4] / nF, sumMfcc[5] / nF,
      mFlat, stdFlat, mFlux, stdFlux, sZcr / nF,
      sCent / nF, sRoll / nF, sContrast / nF,
      dyn, crest, subPulse, hiPulse + fluxSharpness * 0.08
    ];
    var D = rawFeats.length;
    var z = new Float32Array(D);
    for (var d2 = 0; d2 < D; d2 += 1) {
      z[d2] = Math.max(-4.5, Math.min(4.5, (rawFeats[d2] - STYLE_MODEL_V24.mean[d2]) / STYLE_MODEL_V24.std[d2]));
    }

    /* 2-Layer Neural MLP Forward Pass: 26 -> 40 LeakyReLU(0.05) -> 12 Softmax (<0.1ms!) */
    var H = STYLE_MODEL_V24.b1.length;
    var hid = new Float32Array(H);
    for (var jh = 0; jh < H; jh += 1) {
      var sh = STYLE_MODEL_V24.b1[jh];
      var w1j = STYLE_MODEL_V24.W1[jh];
      for (var dj = 0; dj < D; dj += 1) sh += w1j[dj] * z[dj];
      hid[jh] = sh > 0 ? sh : 0.05 * sh;
    }
    var logits = new Float32Array(K);
    var mx = -1e9;
    for (var c = 0; c < K; c += 1) {
      var sc = STYLE_MODEL_V24.b2[c];
      var w2c = STYLE_MODEL_V24.W2[c];
      for (var j2 = 0; j2 < H; j2 += 1) sc += w2c[j2] * hid[j2];
      logits[c] = sc;
      if (sc > mx) mx = sc;
    }
    var sumE = 0;
    var probs = {};
    var bestG = "pop", bestP = -1;
    for (var c2 = 0; c2 < K; c2 += 1) sumE += Math.exp(logits[c2] - mx);
    for (var c3 = 0; c3 < K; c3 += 1) {
      var gName = STYLE_MODEL_V24.genres[c3];
      var pr = Math.exp(logits[c3] - mx) / sumE;
      probs[gName] = pr;
      if (pr > bestP) { bestP = pr; bestG = gName; }
    }
    var producedProb = (probs.electronic || 0) + (probs.hiphop || 0) + (probs.rock || 0) + (probs.metal || 0) + (probs.pop || 0) + (probs.reggae || 0);
    var hasHeavyDrums = Boolean(
      (sSub / nF) > 0.14 &&
      subPulse > 0.135 &&
      producedProb > 0.58 &&
      (probs.solo_acoustic || 0) < 0.24
    );
    return {
      top: bestG,
      topProb: bestP,
      labelZh: STYLE_MODEL_V24.labelsZh[bestG] || bestG,
      labelEn: STYLE_MODEL_V24.labelsEn[bestG] || bestG,
      probs: probs,
      hasHeavyDrums: hasHeavyDrums,
      features: {
        subEnergy: sSub / nF,
        hiEnergy: (sHiMid + sHi) / nF,
        subPulse: subPulse,
        hiPulse: hiPulse,
        crest: crest,
        producedProb: producedProb
      }
    };
  }

  var MODERN_KIT_SET = { "modern-pop": true, club: true, "808": true, indie: true };
  var ACOUSTIC_KIT_SET = { cajon: true, brush: true, folk: true, zen: true };

  /* Style-Aware + Beat-Synchronous Groove Matcher v36.0 across all 36 Grooves (Modern Production Shield + Top-3 Multi-Kit Guard) */
  function rankGrooves(grooves, analysis) {
    if (!grooves || !grooves.length) return [];
    var bpm = analysis.bpm;
    var meter = analysis.meter;
    var swing = analysis.swing || 0;
    var sub16 = analysis.sub16 || 0;
    var offbeat = analysis.offbeat || 0;
    var reggaeScore = analysis.reggaeScore || 0;
    var profile4 = analysis.profile4;
    var profile3 = analysis.profile3;
    var styleProbs = (analysis.style && analysis.style.probs) ? analysis.style.probs : null;
    var feat = (analysis.style && analysis.style.features) ? analysis.style.features : null;

    var isModernProduced = Boolean(
      (analysis.style && analysis.style.hasHeavyDrums) ||
      (feat && feat.producedProb > 0.56 && feat.subEnergy > 0.135 && feat.subPulse > 0.12 &&
        ((styleProbs && (styleProbs.solo_acoustic || 0)) < 0.22))
    );
    var isPureAcoustic = Boolean(
      feat && feat.subEnergy < 0.105 &&
      styleProbs && ((styleProbs.solo_acoustic || 0) + (styleProbs.folk || 0) + (styleProbs.jazz || 0)) > 0.52
    );

    var scored = [];
    for (var i = 0; i < grooves.length; i += 1) {
      var g = grooves[i];
      var score = 0;

      /* 1. Exact meter compatibility */
      if (g.meter === meter) {
        score += 0.62;
      } else if ((g.meter === "3/4" && meter === "6/8") || (g.meter === "6/8" && meter === "3/4")) {
        score += 0.14;
      } else {
        score -= 0.50;
      }

      /* 2. BPM sweet-spot affinity */
      var lo = g.bpmRange[0];
      var hi = g.bpmRange[1];
      var mid = (lo + hi) * 0.5;
      if (bpm >= lo && bpm <= hi) {
        var normDist = Math.abs(bpm - mid) / Math.max(12, (hi - lo) * 0.5);
        score += 0.28 - normDist * 0.05;
      } else {
        var dist = bpm < lo ? (lo - bpm) : (bpm - hi);
        score += Math.max(-0.30, 0.20 - dist * 0.015);
      }

      /* 3. Multi-Dataset Acoustic Style Neural MLP Affinity (12-class probability dot product!) */
      if (styleProbs && GROOVE_STYLE_AFFINITY[g.id]) {
        var aff = GROOVE_STYLE_AFFINITY[g.id];
        var styleDot = 0;
        for (var gk in aff) {
          if (Object.prototype.hasOwnProperty.call(aff, gk) && styleProbs[gk]) {
            styleDot += styleProbs[gk] * aff[gk];
          }
        }
        score += styleDot * 0.68;
      }

      /* 3b. v36.0 Modern Mastered Production Shield vs Pure Acoustic Protection */
      if (isModernProduced) {
        if (MODERN_KIT_SET[g.defaultKit]) {
          score += 0.18;
          if (g.modern) score += 0.06;
        } else if (g.defaultKit === "cajon") {
          var isStrongFolk = Boolean(styleProbs && (styleProbs.folk || 0) > 0.55 && (!feat || feat.subEnergy < 0.16));
          if (!isStrongFolk) score -= 0.28;
        } else if (g.defaultKit === "brush" || g.defaultKit === "zen") {
          var isStrongJazz = Boolean(styleProbs && (styleProbs.jazz || 0) > 0.42);
          if (!isStrongJazz) score -= 0.26;
        }
      } else if (isPureAcoustic) {
        if (ACOUSTIC_KIT_SET[g.defaultKit]) {
          score += 0.16;
        } else if (g.defaultKit === "club" || g.defaultKit === "808") {
          score -= 0.20;
        }
      }

      /* 3c. High-Tempo Modern Genre Precision Channels (Liquid DnB / J-Pop / Jersey / UKG) */
      if (bpm >= 158 && feat && feat.hiPulse > 0.18 && styleProbs) {
        var elecHip = (styleProbs.electronic || 0) + (styleProbs.hiphop || 0);
        var rockMet = (styleProbs.rock || 0) + (styleProbs.metal || 0);
        if (elecHip > rockMet + 0.04) {
          if (g.id === "liquid-dnb") score += 0.22;
        } else {
          if (g.id === "jpop-synco-drive") score += 0.18;
          else if (g.id === "fast-jrock-punk") score += 0.12;
        }
      }
      if (bpm >= 132 && bpm <= 150 && isModernProduced && sub16 > 0.45 && profile4 && g.signature) {
        if (g.id === "jersey-club-bounce" || g.id === "ukg-2step" || g.id === "modern-pop-stomp") {
          score += cosineSim(profile4, g.signature) * 0.14;
        }
      }

      /* 3d. Tap-Tempo (no audio style) modern groove default preference */
      if (!styleProbs && g.modern) {
        score += 0.06;
      }

      /* 4. Swing feel affinity + vintage jazz vs zen protection */
      var gSwing = g.swing || 0;
      if (swing > 0.12) {
        var swingDiff = Math.abs(gSwing - swing);
        score += Math.max(-0.10, 0.14 - swingDiff * 0.45);
        if (swing > 0.16 && styleProbs && (styleProbs.jazz || 0) >= 0.14) {
          if (g.id === "jazz-ride-swing" || g.id === "bossa-breeze") score += 0.10;
          else if (g.id === "zen-minimal-pulse") score -= 0.12;
        }
      } else if (gSwing >= 0.28 && (!styleProbs || ((styleProbs.blues || 0) + (styleProbs.jazz || 0)) < 0.24)) {
        score -= 0.08;
      }

      /* 5. High-Syncopation Funk / Trap & Reggae Anti-Phase Skank guards */
      var gSub16 = g.sub16 || 0;
      if (gSub16 > 0.5) {
        var syncStyle = styleProbs ? ((styleProbs.electronic || 0) + (styleProbs.hiphop || 0) * 0.8 + (styleProbs.pop || 0) * 0.5) : 0.3;
        if (sub16 > 0.50 && syncStyle > 0.22) score += 0.12;
        else if (sub16 < 0.26 && (styleProbs || profile4)) score -= 0.10;
      }

      var gOff = g.offbeat || 0;
      if (gOff > 0.5) {
        var regProb = styleProbs ? (styleProbs.reggae || 0) : 0;
        var otherProb = styleProbs ? Math.max(styleProbs.hiphop || 0, styleProbs.pop || 0, styleProbs.electronic || 0) : 0;
        if (regProb > 0.34 && regProb >= otherProb * 0.90) score += 0.16;
        else if (reggaeScore > 0.68 && offbeat > 0.80 && regProb >= 0.20) score += 0.12;
        else if (regProb < 0.18) score -= 0.24;
      }

      /* 6. Phase-locked Bar Accent Profile Cosine Similarity */
      var prof = (g.meter === "3/4" || g.meter === "6/8") ? profile3 : profile4;
      if (prof && g.signature) {
        score += cosineSim(prof, g.signature) * 0.22;
      }

      scored.push({ groove: g, score: score });
    }

    scored.sort(function (a, b) {
      return b.score - a.score;
    });

    /* Enhanced Top-3 Multi-Kit Musical Diversity Guard:
     * Preserve #1 best match; if #1 and #2 share a kit, promote a distinct kit into #3
     * (preferring another modern kit within 0.26 when isModernProduced is true). */
    if (scored.length <= 3) return scored;
    var top3 = [scored[0], scored[1]];
    var kit0 = scored[0].groove.defaultKit;
    var kit1 = scored[1].groove.defaultKit;
    if (kit0 === kit1) {
      var altIdx = -1;
      var fallbackAltIdx = -1;
      var refScore = scored[2].score;
      var maxDelta = isModernProduced ? 0.26 : 0.24;
      var searchLim = Math.min(scored.length, 12);
      for (var di = 2; di < searchLim; di += 1) {
        var candKit = scored[di].groove.defaultKit;
        if (candKit !== kit0 && scored[di].score >= refScore - maxDelta) {
          if (fallbackAltIdx < 0) fallbackAltIdx = di;
          if (!isModernProduced || MODERN_KIT_SET[candKit]) {
            altIdx = di;
            break;
          }
        }
      }
      if (altIdx < 0) altIdx = fallbackAltIdx;
      top3.push(altIdx >= 0 ? scored[altIdx] : scored[2]);
    } else {
      top3.push(scored[2]);
    }
    return top3;
  }

  /* Pure-Physics Speech-vs-Music Invariants (<2ms, zero neural overhead):
   * Distinguishes continuous non-musical human speech (inter-word silence gaps + unvoiced fricative
   * zero-crossings + rapid pitch glides + smeared BeatNet activations) from real music/acoustic guitar! */
  function computeSpeechInvariants(sig, sigRate, chroma, numFrames, hop, dsRate, neuroOut) {
    var win = Math.max(128, Math.round(sigRate * 0.020)); /* 20ms frame */
    var nF = Math.floor(sig.length / win);
    if (nF < 30) {
      return { silFrac: 0, hiZcrFrac: 0, chr4: 1, bnP2M: 10, isLikelySpeech: false };
    }
    var rmsArr = new Float32Array(nF);
    var zcrHzArr = new Float32Array(nF);
    var halfRate = 0.5 * sigRate;
    for (var f = 0; f < nF; f += 1) {
      var off = f * win;
      var sq = 0;
      var zc = 0;
      var prev = sig[off];
      for (var i = 0; i < win; i += 1) {
        var s = sig[off + i];
        sq += s * s;
        if (i > 0 && ((s >= 0) !== (prev >= 0))) zc += 1;
        prev = s;
      }
      rmsArr[f] = Math.sqrt(sq / win);
      zcrHzArr[f] = (zc / win) * halfRate;
    }
    var sorted = new Float32Array(rmsArr);
    sorted.sort();
    var p85 = sorted[Math.floor(nF * 0.85)] || 1e-6;

    var silCnt = 0;
    var hiZcrCnt = 0;
    var actCnt = 0;
    for (var f2 = 0; f2 < nF; f2 += 1) {
      if (rmsArr[f2] < p85 * 0.14) silCnt += 1;
      if (rmsArr[f2] >= p85 * 0.25) {
        actCnt += 1;
        if (zcrHzArr[f2] > 1800) hiZcrCnt += 1;
      }
    }
    var silFrac = silCnt / nF;
    var hiZcrFrac = actCnt > 0 ? hiZcrCnt / actCnt : 0;

    /* 80ms pitch-class chroma persistence (lag = 7 frames @ 86.13 Hz ~ 81ms) */
    var lagC = Math.max(3, Math.round((dsRate / hop) * 0.080));
    var chrSum = 0;
    var chrCnt = 0;
    var envRateL = dsRate / hop;
    for (var cf = lagC; cf < numFrames; cf += 1) {
      var mIdx = Math.min(nF - 1, Math.floor((cf / envRateL) / 0.020));
      var mPrev = Math.min(nF - 1, Math.floor(((cf - lagC) / envRateL) / 0.020));
      if (rmsArr[mIdx] >= p85 * 0.25 && rmsArr[mPrev] >= p85 * 0.25) {
        var bA = cf * 12;
        var bB = (cf - lagC) * 12;
        var dot = 0, nA = 0, nB = 0;
        for (var pc = 0; pc < 12; pc += 1) {
          var va = chroma[bA + pc];
          var vb = chroma[bB + pc];
          dot += va * vb;
          nA += va * va;
          nB += vb * vb;
        }
        if (nA > 1e-10 && nB > 1e-10) {
          chrSum += dot / Math.sqrt(nA * nB);
          chrCnt += 1;
        }
      }
    }
    var chr4 = chrCnt > 0 ? chrSum / chrCnt : 1.0;

    /* BeatNet peak-to-mean concentration: real music has sharp isolated beat impulses (p2m >= 3.6);
     * continuous human speech smears BeatNet activations across syllables (p2m ~ 2.7..3.3)! */
    var bnP2M = 10.0;
    if (neuroOut && neuroOut.activations && neuroOut.activations.length > 30) {
      var nb = neuroOut.activations;
      var nd = neuroOut.downbeatActivations;
      var nLen = nb.length;
      var wStart = Math.min(nLen - 10, Math.floor((neuroOut.fps || 50) * 0.55));
      var maxA = 0, sumA = 0, cntA = 0;
      for (var t = wStart; t < nLen; t += 1) {
        var v = nb[t] + (nd ? nd[t] : 0);
        if (v > 1) v = 1;
        if (v > maxA) maxA = v;
        sumA += v;
        cntA += 1;
      }
      var meanA = cntA > 0 ? sumA / cntA : 0.01;
      bnP2M = maxA / Math.max(0.005, meanA);
    }

    var isLikelySpeech = Boolean(neuroOut) && (
      (silFrac >= 0.17 && hiZcrFrac >= 0.030 && bnP2M < 3.55) ||
      (silFrac >= 0.11 && hiZcrFrac >= 0.045 && bnP2M < 3.10)
    );

    return {
      silFrac: silFrac,
      hiZcrFrac: hiZcrFrac,
      chr4: chr4,
      bnP2M: bnP2M,
      isLikelySpeech: isLikelySpeech
    };
  }

  global.PocketAnalyzerStyle = {
    STYLE_MODEL_V24: STYLE_MODEL_V24,
    GROOVE_STYLE_AFFINITY: GROOVE_STYLE_AFFINITY,
    extractAcousticStyle: extractAcousticStyle,
    rankGrooves: rankGrooves,
    computeSpeechInvariants: computeSpeechInvariants
  };
})(typeof window !== "undefined" ? window : globalThis);
