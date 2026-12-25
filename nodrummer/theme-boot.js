/* Synchronous pre-paint theme & status-bar sync (strict CSP external script, zero inline JS) */
(function () {
  "use strict";
  var HEX = {
    calfskin: "#F3EEE5",
    field808: "#EAE8E3",
    bluenote: "#0D1524",
    console: "#0E1815",
    terracotta: "#17110E"
  };
  var LEGACY = { amber: "calfskin", "808": "field808", emerald: "console", burgundy: "terracotta" };
  var resolved = "calfskin";
  try {
    var rawMode = window.localStorage.getItem("pd_theme_mode_v1");
    var mode = rawMode ? (LEGACY[rawMode] || rawMode) : "";
    if (mode && HEX[mode]) {
      resolved = mode;
    } else if (mode === "auto") {
      var lastRes = window.localStorage.getItem("pd_theme_resolved_v1");
      if (lastRes && HEX[lastRes]) resolved = lastRes;
    } else if (!mode) {
      var h = new Date().getHours();
      var night = h >= 22 || h < 6;
      var dark = Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
      if (night && dark) resolved = "terracotta";
    }
  } catch (_) {}
  document.documentElement.setAttribute("data-visual-theme", resolved);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta && HEX[resolved]) meta.setAttribute("content", HEX[resolved]);
})();
