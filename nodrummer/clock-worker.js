/* ==========================================================================
   NoDrummer — Background-Safe Precision Scheduler Ticker Worker (v24.0)
   ==========================================================================
   Prevents browsers from throttling drum lookahead setInterval to 1000 ms
   when the user switches tabs to YouTube, Spotify, or sheet music.
   ========================================================================== */
(function () {
  "use strict";
  var timerId = 0;
  var intervalMs = 20;

  self.onmessage = function (ev) {
    var msg = ev && ev.data;
    if (!msg) return;
    if (msg.cmd === "start") {
      if (typeof msg.intervalMs === "number" && msg.intervalMs >= 10 && msg.intervalMs <= 50) {
        intervalMs = msg.intervalMs;
      }
      if (timerId) clearInterval(timerId);
      timerId = setInterval(function () {
        self.postMessage("tick");
      }, intervalMs);
    } else if (msg.cmd === "stop") {
      if (timerId) {
        clearInterval(timerId);
        timerId = 0;
      }
    }
  };
})();
