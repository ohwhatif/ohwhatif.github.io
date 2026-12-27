/* Pocket Drummer v37 — 匿名漏斗遙測（GoatCounter Pixel 自訂事件）
 * 零 Cookie、零個資、零音訊、零第三方腳本；只送白名單 path（nd/...）。
 * 沿用現行 CSP img-src https://ohwhatif.goatcounter.com，不需改 CSP。
 * API：window.PocketTelemetry / module.exports
 *   track(path, { title, once, dedupeMs = 1500 }) → boolean（是否被接受）
 *   trackOnce(path)、startDwell(key, path, minMs)、stopDwell(key)
 *   getLog()、isDebug()、setEnabled(bool)、setMetric(key, value)
 * localhost / 127.0.0.1 / file: / navigator.webdriver → 只記本機 log 不送出。
 * ?debug=metrics → DOMContentLoaded 後動態建立 #pd-metrics-panel 診斷面板。
 */
(function (root, factory) {
  "use strict";
  var api = factory(root);
  api.create = factory; // 測試用：可注入 mock window
  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root && typeof root === "object") {
    try { root.PocketTelemetry = api; } catch (e) { /* 忽略 */ }
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this), function (win) {
  "use strict";

  var ENDPOINT = "https://ohwhatif.goatcounter.com/count";
  var PATH_RE = /^nd\/[a-z0-9_\-\/]+$/;
  var TITLE_RE = /^[A-Za-z0-9 _\-.:\/]{1,60}$/;
  var MAX_PATH = 80;
  var MAX_SENDS = 60;
  var MAX_LOG = 300;
  var MAX_ROWS = 120;
  var DEFAULT_TITLE = "PocketDrummer";
  var STATUS_LABEL = {
    sent: "已送出",
    local: "僅本機",
    dedupe: "去重略過",
    once: "本次已送過",
    cap: "已達上限",
    invalid: "路徑無效",
    disabled: "已停用",
    dwell_start: "計時開始",
    dwell_stop: "計時取消",
    metric: "指標"
  };

  var w = win || {};
  var enabled = true;
  var sends = 0;
  var accepted = 0;
  var log = [];
  var lastAt = Object.create(null);
  var onceSent = Object.create(null);
  var dwells = Object.create(null);
  var metrics = Object.create(null);
  var pending = [];
  var listeners = [];
  var panel = null;

  function now() {
    try { return Date.now(); } catch (e) { return 0; }
  }

  function normalizePath(path) {
    if (typeof path !== "string") return null;
    var p = path.replace(/^\/+/, "");
    if (!p || p.length > MAX_PATH || !PATH_RE.test(p)) return null;
    if (p.indexOf("//") !== -1 || p.charAt(p.length - 1) === "/") return null;
    return p;
  }

  function safeTitle(title, p) {
    if (typeof title === "string" && TITLE_RE.test(title)) return title;
    return DEFAULT_TITLE;
  }

  function isLocalOnly() {
    try {
      var loc = w.location || {};
      var host = String(loc.hostname || "").toLowerCase();
      if (String(loc.protocol || "") === "file:") return true;
      if (host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1" || host === "") return true;
      var nav = w.navigator;
      if (nav && nav.webdriver === true) return true;
      return false;
    } catch (e) {
      return true;
    }
  }

  function isDebug() {
    try {
      var search = String((w.location && w.location.search) || "");
      return /[?&]debug=metrics(?:&|$)/.test(search);
    } catch (e) {
      return false;
    }
  }

  function screenParam() {
    try {
      var s = w.screen || {};
      var dpr = Number(w.devicePixelRatio) || 1;
      return (Number(s.width) || 0) + "," + (Number(s.height) || 0) + "," + (Math.round(dpr * 100) / 100);
    } catch (e) {
      return "0,0,1";
    }
  }

  function rnd() {
    try { return Math.random().toString(36).slice(2, 10) || "0"; } catch (e) { return "0"; }
  }

  function buildUrl(p, title) {
    return ENDPOINT +
      "?p=" + encodeURIComponent(p) +
      "&e=1" +
      "&t=" + encodeURIComponent(title) +
      "&s=" + encodeURIComponent(screenParam()) +
      "&rnd=" + encodeURIComponent(rnd());
  }

  function record(status, path) {
    var entry = { t: now(), path: String(path == null ? "" : path).slice(0, 120), status: status };
    try {
      log.push(entry);
      if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](entry); } catch (e) { /* 忽略 */ }
      }
    } catch (e) { /* 忽略 */ }
    return entry;
  }

  function send(url) {
    try {
      var Img = w.Image;
      if (typeof Img !== "function") return false;
      var img = new Img(1, 1);
      try { img.referrerPolicy = "no-referrer"; } catch (e) { /* 忽略 */ }
      var done = function () {
        try {
          var idx = pending.indexOf(img);
          if (idx !== -1) pending.splice(idx, 1);
          img.onload = img.onerror = null;
        } catch (e) { /* 忽略 */ }
      };
      img.onload = done;
      img.onerror = done;
      pending.push(img); // 保留參照避免請求前被 GC
      if (pending.length > 20) pending.shift();
      img.src = url;
      return true;
    } catch (e) {
      return false;
    }
  }

  function track(path, opts) {
    try {
      var o = opts && typeof opts === "object" ? opts : {};
      var p = normalizePath(path);
      if (!p) { record("invalid", typeof path === "string" ? path : String(path)); return false; }
      if (!enabled) { record("disabled", p); return false; }
      if (onceSent[p]) { record("once", p); return false; }
      var t = now();
      var dedupeMs = typeof o.dedupeMs === "number" && o.dedupeMs >= 0 ? o.dedupeMs : 1500;
      if (dedupeMs > 0 && lastAt[p] != null && t - lastAt[p] < dedupeMs) { record("dedupe", p); return false; }
      if (accepted >= MAX_SENDS) { record("cap", p); return false; }
      lastAt[p] = t;
      accepted++;
      if (o.once) onceSent[p] = true;
      if (isLocalOnly()) { record("local", p); return true; }
      if (send(buildUrl(p, safeTitle(o.title, p)))) {
        sends++;
        record("sent", p);
      } else {
        record("local", p);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function trackOnce(path, opts) {
    try {
      var o = {};
      if (opts && typeof opts === "object") { o.title = opts.title; o.dedupeMs = opts.dedupeMs; }
      o.once = true;
      return track(path, o);
    } catch (e) {
      return false;
    }
  }

  function stopDwell(key) {
    try {
      var k = String(key);
      var d = dwells[k];
      if (!d) return false;
      try { (w.clearTimeout || clearTimeout)(d.timer); } catch (e) { /* 忽略 */ }
      delete dwells[k];
      record("dwell_stop", d.path);
      return true;
    } catch (e) {
      return false;
    }
  }

  function startDwell(key, path, minMs) {
    try {
      var k = String(key);
      var p = normalizePath(path);
      if (!p) { record("invalid", typeof path === "string" ? path : String(path)); return false; }
      if (dwells[k]) {
        if (dwells[k].path === p) return true; // 同 key 同 path 持續計時中
        stopDwell(k);
      }
      var ms = Math.max(0, Number(minMs) || 0);
      var st = w.setTimeout || setTimeout;
      var entry = { path: p, startedAt: now(), timer: null };
      entry.timer = st(function () {
        try {
          if (dwells[k] !== entry) return;
          delete dwells[k];
          track(p);
        } catch (e) { /* 忽略 */ }
      }, ms);
      dwells[k] = entry;
      record("dwell_start", p);
      return true;
    } catch (e) {
      return false;
    }
  }

  function stopAllDwell() {
    try { Object.keys(dwells).forEach(stopDwell); } catch (e) { /* 忽略 */ }
  }

  function setEnabled(on) {
    try {
      enabled = !!on;
      if (!enabled) stopAllDwell();
    } catch (e) { /* 忽略 */ }
    return enabled;
  }

  function setMetric(key, value) {
    try {
      var k = String(key || "").replace(/[^a-z0-9_]/gi, "").slice(0, 32);
      if (!k) return false;
      var v = typeof value === "number" && isFinite(value)
        ? Math.round(value * 100) / 100
        : String(value == null ? "" : value).slice(0, 40);
      metrics[k] = v;
      record("metric", k + "=" + v);
      return true;
    } catch (e) {
      return false;
    }
  }

  function getLog() {
    try {
      return log.map(function (e) { return { t: e.t, path: e.path, status: e.status }; });
    } catch (e) {
      return [];
    }
  }

  function getStats() {
    return { sends: sends, accepted: accepted, max: MAX_SENDS, enabled: enabled, localOnly: isLocalOnly() };
  }

  /* ---------- ?debug=metrics 本機診斷面板 ---------- */

  function pad(n, len) {
    var s = String(n);
    while (s.length < len) s = "0" + s;
    return s;
  }

  function fmtTime(t) {
    try {
      var d = new Date(t);
      return pad(d.getHours(), 2) + ":" + pad(d.getMinutes(), 2) + ":" + pad(d.getSeconds(), 2) + "." + pad(d.getMilliseconds(), 3);
    } catch (e) {
      return "--:--:--";
    }
  }

  function buildPanel() {
    try {
      var doc = w.document;
      if (!doc || panel || doc.getElementById("pd-metrics-panel")) return;
      var el = function (tag, cls, text) {
        var n = doc.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
      };
      var root = el("section", "pd-metrics-panel");
      root.id = "pd-metrics-panel";
      root.setAttribute("role", "region");
      root.setAttribute("aria-label", "數據診斷");

      var head = el("div", "pd-metrics-head");
      var title = el("strong", null, "數據診斷");
      var fps = el("span", "pd-metrics-fps", "FPS —");
      fps.setAttribute("aria-live", "off");
      var btnExport = el("button", "pd-metrics-btn", "匯出 JSON");
      btnExport.type = "button";
      var btnClose = el("button", "pd-metrics-btn", "關閉");
      btnClose.type = "button";
      head.appendChild(title);
      head.appendChild(fps);
      head.appendChild(btnExport);
      head.appendChild(btnClose);

      var list = el("ol", "pd-metrics-list");
      root.appendChild(head);
      root.appendChild(list);

      var fpsStat = { frames: 0, last: -1, cur: 0, sum: 0, samples: 0, min: 0, raf: 0 };

      var addRow = function (entry) {
        try {
          var li = el("li", "pd-metrics-item",
            fmtTime(entry.t) + "　" + (STATUS_LABEL[entry.status] || entry.status) + "　" + entry.path);
          li.setAttribute("data-status", entry.status);
          list.insertBefore(li, list.firstChild);
          while (list.childNodes.length > MAX_ROWS) list.removeChild(list.lastChild);
        } catch (e) { /* 忽略 */ }
      };
      log.forEach(addRow);
      listeners.push(addRow);

      var raf = w.requestAnimationFrame;
      var caf = w.cancelAnimationFrame;
      var tick = function (ts) {
        try {
          if (!panel) return;
          if (fpsStat.last < 0) fpsStat.last = ts;
          fpsStat.frames++;
          var dt = ts - fpsStat.last;
          if (dt >= 1000) {
            fpsStat.cur = Math.round((fpsStat.frames * 1000) / dt);
            fpsStat.sum += fpsStat.cur;
            fpsStat.samples++;
            fpsStat.min = fpsStat.samples === 1 ? fpsStat.cur : Math.min(fpsStat.min, fpsStat.cur);
            fpsStat.frames = 0;
            fpsStat.last = ts;
            fps.textContent = "FPS " + fpsStat.cur + "｜平均 " + Math.round(fpsStat.sum / fpsStat.samples) +
              "｜最低 " + fpsStat.min + "｜已送 " + sends + "/" + MAX_SENDS;
          }
          fpsStat.raf = raf.call(w, tick);
        } catch (e) { /* 忽略 */ }
      };
      if (typeof raf === "function") fpsStat.raf = raf.call(w, tick);

      btnExport.addEventListener("click", function () {
        try {
          var loc = w.location || {};
          var data = {
            app: "PocketDrummer",
            schema: "pd-metrics/1",
            exportedAt: new Date().toISOString(),
            page: String(loc.pathname || ""),
            screen: screenParam(),
            localOnly: isLocalOnly(),
            fps: {
              current: fpsStat.cur,
              avg: fpsStat.samples ? Math.round(fpsStat.sum / fpsStat.samples) : 0,
              min: fpsStat.min,
              samples: fpsStat.samples
            },
            stats: getStats(),
            metrics: JSON.parse(JSON.stringify(metrics)),
            log: getLog()
          };
          var blob = new w.Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
          var URLc = w.URL || w.webkitURL;
          var href = URLc.createObjectURL(blob);
          var a = doc.createElement("a");
          a.href = href;
          a.download = "pd-metrics-" + now() + ".json";
          a.hidden = true;
          doc.body.appendChild(a);
          a.click();
          doc.body.removeChild(a);
          (w.setTimeout || setTimeout)(function () {
            try { URLc.revokeObjectURL(href); } catch (e) { /* 忽略 */ }
          }, 4000);
        } catch (e) { /* 忽略 */ }
      });

      btnClose.addEventListener("click", function () {
        try {
          if (typeof caf === "function" && fpsStat.raf) caf.call(w, fpsStat.raf);
          var idx = listeners.indexOf(addRow);
          if (idx !== -1) listeners.splice(idx, 1);
          if (root.parentNode) root.parentNode.removeChild(root);
          panel = null;
        } catch (e) { /* 忽略 */ }
      });

      (doc.body || doc.documentElement).appendChild(root);
      panel = root;
    } catch (e) { /* 永不影響主程式 */ }
  }

  function initPanel() {
    try {
      if (!isDebug()) return;
      var doc = w.document;
      if (!doc) return;
      if (doc.readyState === "loading") {
        doc.addEventListener("DOMContentLoaded", buildPanel, { once: true });
      } else {
        buildPanel();
      }
    } catch (e) { /* 忽略 */ }
  }

  try {
    if (w && typeof w.addEventListener === "function") {
      w.addEventListener("pagehide", stopAllDwell);
    }
  } catch (e) { /* 忽略 */ }
  initPanel();

  return {
    track: track,
    trackOnce: trackOnce,
    startDwell: startDwell,
    stopDwell: stopDwell,
    stopAllDwell: stopAllDwell,
    getLog: getLog,
    getStats: getStats,
    isDebug: isDebug,
    setEnabled: setEnabled,
    setMetric: setMetric,
    normalizePath: normalizePath,
    MAX_SENDS: MAX_SENDS
  };
});
