/* ============================================================================
 * PocketSetlist — Personal Songbook / Setlist Manager (v29.0)
 * ============================================================================
 * Saves, loads, reorders, and steps through up to 100 custom song snapshots
 * (name, groove, BPM, kit, section, topper, swing, room, 4-lane mix, and
 * 4-level step overrides) in localStorage (`pd_setlist_v1`).
 * ============================================================================ */
(function (global) {
  "use strict";

  var STORAGE_KEY = "pd_setlist_v1";
  var MAX_SONGS = 100;

  function create(deps) {
    var getSnapshot = deps.getSnapshot;
    var applySnapshot = deps.applySnapshot;
    var getGrooves = deps.getGrooves;
    var getLang = deps.getLang;
    var i18n = deps.i18n;
    var t = deps.t;
    var setStatus = deps.setStatus;

    var songs = loadFromStorage();
    var activeId = null;

    function loadFromStorage() {
      try {
        var raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        var arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return [];
        var S = global.PocketStorage || {};
        var validKits = S.VALID_KITS || {
          "modern-pop": true, club: true, indie: true,
          cajon: true, brush: true, folk: true, tape: true, "808": true, arena: true, zen: true
        };
        var isNum = S.isNum || function (v) { return v !== null && v !== undefined && v !== "" && typeof v !== "boolean" && isFinite(Number(v)); };
        var groovesList = getGrooves ? getGrooves() : [];
        var out = [];
        for (var i = 0; i < arr.length && out.length < MAX_SONGS; i += 1) {
          var s = arr[i];
          if (!s || typeof s.id !== "string" || typeof s.name !== "string") continue;
          var gValid = !groovesList.length || groovesList.some(function (g) { return g.id === s.grooveId; });
          var bpmVal = isNum(s.bpm) ? Math.max(40, Math.min(220, Math.round(Number(s.bpm)))) : 116;
          out.push({
            id: s.id,
            name: s.name.slice(0, 60),
            grooveId: gValid ? s.grooveId : (groovesList[0] ? groovesList[0].id : s.grooveId),
            bpm: bpmVal,
            kit: validKits[s.kit] ? s.kit : "modern-pop",
            section: s.section === "chorus" ? "chorus" : "verse",
            topper: Boolean(s.topper),
            swing: isNum(s.swing) ? Math.max(0, Math.min(0.45, Number(s.swing))) : null,
            room: isNum(s.room) ? Math.max(0, Math.min(1.6, Number(s.room))) : 1.0,
            voiceMix: S.sanitizeVoiceMix ? S.sanitizeVoiceMix(s.voiceMix) : (s.voiceMix || null),
            stepOverrides: (S.sanitizeOverrides && groovesList.length)
              ? S.sanitizeOverrides(s.stepOverrides, groovesList)
              : (s.stepOverrides || {})
          });
        }
        return out;
      } catch (_) {
        return [];
      }
    }

    function persist() {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
      } catch (_) {}
      updateCountBadge();
    }

    function updateCountBadge() {
      var badges = document.querySelectorAll("#setlist-count, .js-setlist-count");
      for (var i = 0; i < badges.length; i += 1) {
        badges[i].textContent = String(songs.length);
        badges[i].hidden = songs.length === 0;
      }
    }

    function findGrooveName(gid) {
      var list = getGrooves();
      var lang = getLang();
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === gid) {
          return (list[i].name && list[i].name[lang]) || gid;
        }
      }
      return gid || "";
    }

    function saveCurrent(customName) {
      var snap = getSnapshot();
      if (!snap) return null;
      var trimmed = String(customName || "").trim();
      var name = trimmed || (findGrooveName(snap.grooveId) + " · " + snap.bpm);
      /* Keep only overrides for this song's groove */
      var prefix = (snap.grooveId || "") + ":";
      var trimmedOv = {};
      if (snap.stepOverrides) {
        for (var k in snap.stepOverrides) {
          if (Object.prototype.hasOwnProperty.call(snap.stepOverrides, k) && k.indexOf(prefix) === 0) {
            trimmedOv[k] = snap.stepOverrides[k];
          }
        }
      }
      var entry = {
        id: "s_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1000),
        name: name.slice(0, 60),
        grooveId: snap.grooveId,
        bpm: snap.bpm,
        kit: snap.kit,
        section: snap.section || "verse",
        topper: Boolean(snap.topper),
        swing: snap.swing,
        room: snap.room,
        voiceMix: snap.voiceMix || null,
        stepOverrides: trimmedOv
      };
      songs.unshift(entry);
      if (songs.length > MAX_SONGS) songs.length = MAX_SONGS;
      activeId = entry.id;
      persist();
      render();
      setStatus(t("statusSongSaved", { name: entry.name }));
      return entry;
    }

    function loadById(id) {
      for (var i = 0; i < songs.length; i += 1) {
        if (songs[i].id === id) {
          activeId = id;
          applySnapshot(songs[i]);
          render();
          setStatus(t("statusSongLoaded", { name: songs[i].name, bpm: songs[i].bpm }));
          return true;
        }
      }
      return false;
    }

    function deleteById(id) {
      var idx = -1;
      for (var i = 0; i < songs.length; i += 1) {
        if (songs[i].id === id) { idx = i; break; }
      }
      if (idx < 0) return;
      songs.splice(idx, 1);
      if (activeId === id) activeId = null;
      persist();
      render();
    }

    function moveById(id, delta) {
      var idx = -1;
      for (var i = 0; i < songs.length; i += 1) {
        if (songs[i].id === id) { idx = i; break; }
      }
      var next = idx + delta;
      if (idx < 0 || next < 0 || next >= songs.length) return;
      var item = songs.splice(idx, 1)[0];
      songs.splice(next, 0, item);
      persist();
      render();
    }

    function stepSong(delta) {
      if (!songs.length) return false;
      var idx = -1;
      for (var i = 0; i < songs.length; i += 1) {
        if (songs[i].id === activeId) { idx = i; break; }
      }
      var next = idx < 0
        ? (delta >= 0 ? 0 : songs.length - 1)
        : ((idx + delta + songs.length) % songs.length);
      return loadById(songs[next].id);
    }

    function render() {
      updateCountBadge();
      var listEl = document.getElementById("setlist-items");
      var emptyEl = document.getElementById("setlist-empty");
      var navEl = document.getElementById("setlist-nav");
      if (!listEl) return;
      while (listEl.firstChild) listEl.removeChild(listEl.firstChild);
      if (emptyEl) emptyEl.hidden = songs.length > 0;
      if (navEl) navEl.hidden = songs.length < 2;

      var lang = getLang();
      for (var i = 0; i < songs.length; i += 1) {
        (function (song, idx) {
          var row = document.createElement("div");
          row.className = "setlist-item" + (song.id === activeId ? " is-active" : "");
          row.setAttribute("data-song-id", song.id);

          var mainBtn = document.createElement("button");
          mainBtn.type = "button";
          mainBtn.className = "setlist-item-main";
          mainBtn.addEventListener("click", function () { loadById(song.id); });

          var num = document.createElement("span");
          num.className = "setlist-num";
          num.textContent = String(idx + 1).padStart(2, "0");

          var info = document.createElement("span");
          info.className = "setlist-info";
          var nm = document.createElement("span");
          nm.className = "setlist-name";
          nm.textContent = song.name;
          var meta = document.createElement("span");
          meta.className = "setlist-meta";
          var gName = findGrooveName(song.grooveId);
          var kName = i18n.getKitLabel(song.kit || "modern-pop", lang);
          meta.textContent = song.bpm + " BPM · " + gName + " · " + kName + (song.topper ? (lang === "en" ? " · Perc Only" : " · 純打擊") : "");
          info.appendChild(nm);
          info.appendChild(meta);
          mainBtn.appendChild(num);
          mainBtn.appendChild(info);

          var actions = document.createElement("div");
          actions.className = "setlist-actions";

          var upBtn = document.createElement("button");
          upBtn.type = "button";
          upBtn.className = "setlist-act-btn";
          upBtn.textContent = "↑";
          upBtn.disabled = idx === 0;
          upBtn.setAttribute("aria-label", lang === "en" ? "Move up" : "上移");
          upBtn.addEventListener("click", function () { moveById(song.id, -1); });

          var dnBtn = document.createElement("button");
          dnBtn.type = "button";
          dnBtn.className = "setlist-act-btn";
          dnBtn.textContent = "↓";
          dnBtn.disabled = idx === songs.length - 1;
          dnBtn.setAttribute("aria-label", lang === "en" ? "Move down" : "下移");
          dnBtn.addEventListener("click", function () { moveById(song.id, 1); });

          var delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "setlist-act-btn is-del";
          delBtn.textContent = "×";
          delBtn.setAttribute("aria-label", lang === "en" ? "Delete song" : "刪除");
          delBtn.addEventListener("click", function () { deleteById(song.id); });

          actions.appendChild(upBtn);
          actions.appendChild(dnBtn);
          actions.appendChild(delBtn);

          row.appendChild(mainBtn);
          row.appendChild(actions);
          listEl.appendChild(row);
        })(songs[i], i);
      }
    }

    function bindUI() {
      var toggleBtn = document.getElementById("btn-setlist");
      var drawer = document.getElementById("setlist-drawer");
      if (toggleBtn && drawer) {
        toggleBtn.addEventListener("click", function () {
          var opening = drawer.hidden;
          drawer.hidden = !opening;
          toggleBtn.setAttribute("aria-expanded", opening ? "true" : "false");
          toggleBtn.classList.toggle("is-active", opening);
          if (opening) render();
        });
      }
      var saveBtn = document.getElementById("btn-setlist-save");
      var nameInput = document.getElementById("setlist-name-input");
      if (saveBtn) {
        saveBtn.addEventListener("click", function () {
          saveCurrent(nameInput ? nameInput.value : "");
          if (nameInput) nameInput.value = "";
        });
      }
      if (nameInput) {
        nameInput.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") {
            ev.preventDefault();
            saveCurrent(nameInput.value);
            nameInput.value = "";
          }
        });
      }
      var prevBtn = document.getElementById("btn-setlist-prev");
      var nextBtn = document.getElementById("btn-setlist-next");
      if (prevBtn) prevBtn.addEventListener("click", function () { stepSong(-1); });
      if (nextBtn) nextBtn.addEventListener("click", function () { stepSong(1); });
      updateCountBadge();
    }

    return {
      bindUI: bindUI,
      render: render,
      saveCurrent: saveCurrent,
      loadById: loadById,
      deleteById: deleteById,
      stepSong: stepSong,
      getSongs: function () { return songs.slice(); }
    };
  }

  global.PocketSetlist = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
