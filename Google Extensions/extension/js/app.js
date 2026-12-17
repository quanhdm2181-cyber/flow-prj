// QFlou (extension): New Tab UI. Classic deferred script. No network, no inline code.
// The session rules run here (js/engine.js); sw.js only turns the saved state into site-pausing rules.
(function () {
  'use strict';
  var FT = self.FT;
  var E = FT.engine;

  // FTW-006 (backup layer): refuse to run inside a frame. The extension CSP (frame-ancestors 'none') and
  // newtab.html not being web-accessible are the real protection.
  // Q33-003: the app name shown in static HTML comes from FT.APP_NAME (filled first, so the frame notice has it too).
  document.querySelectorAll('[data-app-name]').forEach(function (el) { el.textContent = FT.APP_NAME; });
  var framed;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (framed) {
    document.documentElement.classList.add('is-framed');
    var msg = document.getElementById('framedNotice');
    if (msg) msg.hidden = false;
    // Remove every interactive part so there is nothing to click-jack.
    Array.prototype.forEach.call(document.querySelectorAll('#main, .topbar, dialog, .skip-link'), function (el) { el.remove(); });
    return;
  }
  var DROP_ICON = FT.DROP_ICON;
  // 0.3.2 (task 5): no demo mode, no sample garden and no developer URL flag in this build.
  // Timings (ms) and display limits, named in one place. Values are unchanged.
  var TIMING = {
    TOAST_MS: 3600, CLOCK_MS: 1000, TICK_MS: 200,
    COUNT_MAX_STEPS: 12, COUNT_STEP_MS: 70, COUNT_SETTLE_MS: 500, // raindrop counter count-up
  };
  var CHART = { MIN_SCALE_MIN: 60, MAX_BAR_PCT: 78, MIN_BAR_PCT: 3 }; // 7-day chart: bar heights in % of the chart
  var HISTORY_SHOWN = 60; // history items drawn on My journey
  var RING_LEN = 1000; // pathLength of #ringBar / #ringMark in index.html

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  // Static elements used on every tick (they are never re-created), looked up once.
  var dom = {};
  ['timer', 'ringBar', 'timerSub', 'timerStatus', 'ring', 'pausedChip', 'pausedLeft', 'pauseBtn', 'resumeBtn', 'pauseNote', 'openSites', 'giveUpDialog', 'giveUpText', 'resultDialog', 'toast'].forEach(function (id) { dom[id] = document.getElementById(id); });
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var state = FT.defaultState();
  var shownDrops = null;
  var lastPlantedSeen = null; // in memory only; set after the first real store load so old trees don't replay
  var renderedGardenKey = '';
  // U210B-001 / RF5-01: pageshow / visibilitychange can call apply(E.reconcile()) before chrome.storage.local has
  // been read; the engine then returns the default empty garden. storeReady only turns on once E.ready is done.
  var engineReady = false;
  E.ready.then(function () { engineReady = true; });
  var storeReady = false; // RF4-04: true only after E.ready and an apply(), so old trees don't replay
  var plantAnimKey = null; // resultKey whose newly planted trees should keep is-new while CONGRATS is open
  var closingFromSync = false;
  var access = {}; // domain -> true/false: has Chrome given QFlou access to pause it (P0-4)
  var permOutcome = ''; // 'granted' | 'denied' after the last Chrome question
  var permAsked = []; // the sites the explainer is about
  var seenWindows = {}; // "domain@until" -> true for 5-minute windows this page has seen open

  // CSP blocks inline style attributes, so dynamic styles go through the CSSOM (data-css -> el.style).
  function applyCss(root) {
    root.querySelectorAll('[data-css]').forEach(function (el) {
      el.style.cssText = el.getAttribute('data-css');
      el.removeAttribute('data-css');
    });
  }
  function setHTML(el, html) { el.innerHTML = html; applyCss(el); }

  // ---------- state plumbing ----------
  function run(fn) {
    try {
      apply(fn());
      return true;
    } catch (err) {
      toast((err && err.message) || 'Something went wrong. Please try again.');
      return false;
    }
  }

  var renderFailed = false;
  function apply(next) {
    var incoming = FT.normalizeState(next);
    // Stale chrome.storage.onChanged can still carry seen=false after this tab already showed and acked
    // the same result (U210-001). Treat that copy as seen so the redraw stays idempotent.
    if (storeReady && resultShownKey && incoming.lastEvent && !incoming.lastEvent.seen && resultKey(incoming) === resultShownKey) {
      incoming.lastEvent = Object.assign({}, incoming.lastEvent, { seen: true });
    }
    state = incoming;
    if (engineReady) storeReady = true;
    var dlg = dom.resultDialog;
    // 0.3.2 (task 3): the result is marked as seen the moment it is shown, so "seen" alone no longer closes it.
    // It closes here only when the result it shows is gone (e.g. a new session started in another tab).
    if (dlg.open && resultKey(state) !== resultShownKey) {
      closingFromSync = true;
      dlg.close();
    }
    render();
    try { afterApply(); } catch (e) { /* sound / badge hints never block the page */ }
  }

  // Another tab or the pause page changed our data: stay in sync (the timer, the chosen duration, sites...).
  E.onChange(function () {
    var s = E.load().session;
    var clockBack = !!(s && FT.clockBeforePause(s, Date.now())); // FTW2-004: say so, whichever path repairs it
    apply(E.reconcile());
    if (clockBack) { toast(FT.MSG.CLOCK_UNDO); dom.timerStatus.textContent = FT.MSG.CLOCK_UNDO_STATUS; }
    refreshAccess();
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { apply(E.reconcile()); tellVisible(); }
    else setTitle(); // a background tab keeps a static title (Chrome slows its timers down)
  });
  // 0.3.8: a result waits for the tab you are really in (document.hasFocus()); coming back to a tab shows it then.
  window.addEventListener('focus', function () { if (!document.hidden && engineReady) apply(E.reconcile()); });
  window.addEventListener('pageshow', function () {
    if (!document.hidden) apply(E.reconcile());
  });

  // ---------- helpers ----------
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var word = function (n, one, many) { return n === 1 ? one : (many || one + 's'); };
  var plural = function (n, one, many) { return n + ' ' + word(n, one, many); };
  var timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
  var dateFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  var shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  var weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  function dayLabel(ts) {
    var k = FT.dayKey(ts);
    if (k === FT.dayKey(Date.now())) return 'Today';
    if (k === FT.prevDay(FT.dayKey(Date.now()))) return 'Yesterday'; // FTX-004: by calendar day, also across DST
    return dateFmt.format(ts);
  }
  /** FTX-008: a session counts on the day it ended (chart and streak do the same). One that ran past midnight
      shows that day with its start and end time, e.g. "Today, 11:50 PM–12:10 AM". */
  function whenLabel(x) {
    if (FT.dayKey(x.startedAt) === FT.dayKey(x.endedAt)) return dayLabel(x.startedAt) + ', ' + timeFmt.format(x.startedAt);
    return dayLabel(x.endedAt) + ', ' + timeFmt.format(x.startedAt) + '–' + timeFmt.format(x.endedAt);
  }
  var fmtMinutes = FT.fmtMinutes; // 0.3.2 (task 2): the one shared minutes formatter (shared.js)
  function fmtLeft(ms) {
    var t = Math.max(1, Math.ceil(ms / 1000));
    var m = Math.floor(t / 60);
    var sec = t % 60;
    return [m ? m + ' min' : '', sec ? sec + ' s' : ''].filter(Boolean).join(' ');
  }
  /** Milliseconds shown as the session's clock. */
  function clockFor(s, realMs) { return FT.fmtClock(realMs); }
  /** "10:15 PM": the exact time a "Continue anyway" window closes (task 6). */
  // 0.3.3: closing times read like the pause page and the toolbar tooltip ("1:32 AM", not "01:32 AM").
  var atFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  function atTime(ts) { return atFmt.format(ts); }
  var toastTimer = null;
  function toast(msg) {
    var t = dom.toast;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, TIMING.TOAST_MS);
  }

  // ---------- storage notice ----------
  function renderStorageNotice() {
    var storageStatus = E.status;
    var box = $('#storageNotice');
    if (!storageStatus.persistent) {
      box.hidden = false;
      $('#storageNoticeTitle').textContent = 'Not saving: browser storage is unavailable.';
      $('#storageNoticeText').textContent = storageStatus.reason === 'write-failed'
        ? 'Saving failed (storage full or blocked), so ' + FT.APP_NAME + ' now keeps your garden in memory only. It will reset when you close this tab.'
        : 'Chrome’s extension storage isn’t available, so ' + FT.APP_NAME + ' runs in memory only. Everything resets when you close this tab.';
    } else if (renderFailed) {
      box.hidden = false;
      $('#storageNoticeTitle').textContent = 'Some saved data looks damaged, so parts of ' + FT.APP_NAME + ' couldn’t be shown.';
      $('#storageNoticeText').textContent = 'Settings → Delete all data starts fresh. Nothing was sent anywhere.';
    } else if (storageStatus.corrupt) {
      box.hidden = false;
      $('#storageNoticeTitle').textContent = 'Saved data couldn’t be read, so ' + FT.APP_NAME + ' started fresh.';
      $('#storageNoticeText').textContent = 'Nothing was sent anywhere. Your next action saves a clean copy.';
    } else {
      box.hidden = true;
    }
    $('#storageMode').textContent = storageStatus.persistent
      ? 'Saving is on: data stays until you delete it here or remove the extension.'
      : 'Saving is off right now (storage unavailable): data lives in memory and disappears when the tab closes.';
  }

  // ---------- garden ----------
  var SLOTS = [
    [29, 67, 1], [71, 67, 1], [36, 52, 0.86], [64, 52, 0.86], [14, 60, 0.85], [86, 60, 0.85],
    [20, 73, 0.92], [80, 73, 0.92], [6, 66, 0.72], [94, 66, 0.72], [50, 47, 0.72], [50, 56, 0.6],
  ];
  var pendingEvent = function () { return !!(state.lastEvent && !state.lastEvent.seen); };

  /** The tree growing now: species, raindrops needed and collected, progress (0..1) and growth stage. */
  function growProgress(st) {
    var need = FT.costFor(st.nextIndex);
    var have = Math.min(st.drops, need);
    var progress = have / need;
    return { sp: FT.currentSpecies(st), need: need, have: have, progress: progress, stage: FT.stageFor(progress) };
  }

  // 0.3.6: the view-only sample garden. Built in memory (FT.sampleGarden), never saved; null = your own garden.
  var sampleView = null;
  function gardenState() { return sampleView || state; }
  function renderGarden() {
    renderTrees();
    renderUnlocks();
    renderGrowing(); // Q36-03: the sample shows its own growing tree, never yours
  }

  // 0.3.6: species art for the unlock list. Two pictures come from the Flow case study Figma file (see assets/ASSETS.md);
  // species without a matching picture there keep the existing drawn art.
  var UNLOCK_ART = { oak: 'assets/trees/oak.webp', pine: 'assets/trees/pine.webp' };
  function renderUnlocks() {
    var gs = gardenState();
    var list = FT.unlockList(gs);
    var key = (sampleView ? 'S:' : '') + list.map(function (u) { return u.id + ':' + u.count + (u.growing ? 'g' : ''); }).join(',');
    var ul = $('#unlockList');
    if (ul.dataset.key === key) return;
    ul.dataset.key = key;
    ul.innerHTML = list.map(function (u) {
      var st = u.growing ? 'growing' : u.unlocked ? 'unlocked' : 'locked';
      var label = u.growing ? (u.count ? 'Growing now · ' + u.count + ' planted' : 'Growing now')
        : u.count > 1 ? 'Unlocked · ' + u.count + ' planted' : u.count === 1 ? 'Unlocked' : 'Not yet planted';
      var art = UNLOCK_ART[u.id]
        ? '<img src="' + UNLOCK_ART[u.id] + '" alt="" width="30" height="30" decoding="async">'
        : FT.treeSVG(u.id);
      return '<li class="tree-unlock is-' + st + '" data-species="' + esc(u.id) + '" data-state="' + st + '">'
        + '<span class="tree-unlock__art" aria-hidden="true">' + art + '</span>'
        + '<span><span class="tree-unlock__name">' + esc(u.name) + '</span>'
        + '<span class="tree-unlock__meta"><span class="tree-unlock__state">' + label + '</span></span></span></li>';
    }).join('');
  }

  /**
   * 0.3.6: where each tree stands. Up to 12 trees use the hand-placed spots (as before). A fuller garden is laid
   * out in rows on the island's grass and every tree shrinks just enough that all of them fit: no tree is hidden,
   * none is dropped. The spot of the growing tree (front centre) stays free so it never covers a planted one.
   */
  function gardenLayout(n) {
    if (n <= SLOTS.length) return SLOTS.slice(0, n);
    var CX = 50, CY = 61.7, RX = 42.5, RY = 15.5; // the grass ellipse in % of the stage (island art: 800 x 345 at the bottom of 800 x 520)
    function cells(p) {
      var out = [];
      var dy = p * 0.62; // rows in % of the stage height; columns p in % of its width
      for (var y = CY - RY + dy / 2; y <= CY + RY; y += dy) {
        var hw = RX * Math.sqrt(Math.max(0, 1 - Math.pow((y - CY) / RY, 2)));
        var cols = Math.floor((2 * hw) / p);
        if (cols < 1) continue;
        var x0 = CX - ((cols - 1) * p) / 2;
        for (var c = 0; c < cols; c += 1) {
          var x = x0 + c * p;
          if (Math.abs(x - 50) < 9 && y > 66) continue; // the growing tree stands here
          out.push([x, y]);
        }
      }
      return out;
    }
    var p = 12, cs = cells(p);
    while (cs.length < n && p > 0.3) { p *= 0.96; cs = cells(p); }
    var scale = Math.max(0.05, Math.min(0.72, (p * 1.35) / 19));
    // Back rows first, so trees in front overlap the ones behind them (z-index follows the row too).
    // (4th value, Q36-07: the grid step p, used to give every tree its own click area.)
    return cs.slice(0, n).map(function (c) { return [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100, Math.round(scale * 1000) / 1000, p]; });
  }

  // lastPlantedBeforeEvent / plantTimesForEvent / plantAnimActive / treeIsNew: keep in sync with the web app.js copies (RF4-07).
  function lastPlantedBeforeEvent(st) {
    var garden = (st && st.garden) || [];
    var nNew = (st.lastEvent && st.lastEvent.unlocked && st.lastEvent.unlocked.length) || 0;
    var times = garden.map(function (t) { return t.plantedAt; }).sort(function (a, b) { return b - a; });
    if (!times.length || nNew <= 0) return times[0] || 0;
    if (times.length <= nNew) return 0;
    return times[nNew];
  }
  function plantTimesForEvent(st) {
    var garden = (st && st.garden) || [];
    var nNew = (st.lastEvent && st.lastEvent.unlocked && st.lastEvent.unlocked.length) || 0;
    if (nNew <= 0) return [];
    var times = garden.map(function (t) { return t.plantedAt; }).sort(function (a, b) { return b - a; });
    return times.slice(0, nNew);
  }
  function plantAnimActive() {
    if (!plantAnimKey) return false;
    var dlg = document.getElementById('resultDialog');
    // RF5-05: showResult() sets plantAnimKey = resultShownKey, so comparing the two is enough.
    return !!(dlg && dlg.open && resultShownKey === plantAnimKey);
  }
  function treeIsNew(tree) {
    // Mark the new tree from the event/modal key, not lastPlantedSeen + pendingEvent() (RF4-01 / U210-001).
    if (plantAnimActive()) return plantTimesForEvent(state).indexOf(tree.plantedAt) >= 0;
    return lastPlantedSeen !== null && tree.plantedAt > lastPlantedSeen && !pendingEvent();
  }
  function renderTrees() {
    var gs = gardenState();
    var garden = gs.garden;
    var key = (sampleView ? 'S:' : '') + garden.map(function (t) { return t.plantedAt; }).join(',');
    var newest = garden.reduce(function (m, t) { return Math.max(m, t.plantedAt); }, 0);
    if (lastPlantedSeen === null && storeReady) lastPlantedSeen = pendingEvent() ? lastPlantedBeforeEvent(state) : newest;
    if (key !== renderedGardenKey) {
      renderedGardenKey = key;
      var list = $('#trees');
      // a re-render keeps the keyboard where it was (same tree, same Tab stop), when that tree is still there.
      var had = document.activeElement && document.activeElement.closest ? document.activeElement.closest('#trees .tree') : null;
      var stop = list.querySelector('.tree[tabindex="0"]');
      var stopKey = stop ? stop.dataset.planted : null, focusKey = had ? had.dataset.planted : null;
      list.innerHTML = '';
      var spots = gardenLayout(garden.length);
      list.classList.toggle('is-compact', garden.length > SLOTS.length);
      garden.forEach(function (tree, i) {
        var x = spots[i][0], y = spots[i][1], scale = spots[i][2];
        var sp = FT.speciesById(tree.species);
        var li = document.createElement('li');
        li.className = 'tree' + (garden.length > SLOTS.length ? ' is-compact' : '');
        if (!sampleView && treeIsNew(tree)) li.classList.add('is-new');
        li.style.cssText = 'left:' + x + '%;top:' + y + '%;--s:' + scale + ';z-index:' + Math.round(y) + ';--d:' + (-i * 0.9).toFixed(1) + 's';
        // FTW-008: trees are list items (name read by screen readers), not overlapping buttons.
        li.innerHTML = '<span class="tree__btn">' + FT.treeSVG(tree.species) + '</span>'
          + '<span class="sr-only">' + esc(sp.name) + ', planted ' + shortDate.format(tree.plantedAt) + '</span>'
          + '<span class="tree__tip" aria-hidden="true">' + esc(sp.name) + '<small>Planted ' + shortDate.format(tree.plantedAt) + '</small></span>'
          + '<span class="tree__hit" aria-hidden="true"></span>';
        // Q36-07: the click area is one grid cell wide (p % of the stage width) and one row tall (0.62 p % of the
        // stage height, which is 520/800 of its width), in % of this tree's own box (19 % x scale wide, 1.25 x as tall).
        if (spots[i][3]) {
          var cellP = spots[i][3], treeW = 19 * scale;
          li.querySelector('.tree__hit').style.cssText = '--hw:' + (cellP / treeW * 100 * 0.98).toFixed(2) + '%;--hh:' + ((cellP * 0.62 * 0.65) / (treeW * 1.25) * 100 * 0.98).toFixed(2) + '%';
        }
        li.dataset.planted = String(tree.plantedAt);
        li.tabIndex = -1; // Q36-07: one Tab stop; arrow keys move between trees
        list.appendChild(li);
      });
      var lis = list.querySelectorAll('.tree');
      var keep = null;
      for (var k = 0; k < lis.length; k += 1) if (lis[k].dataset.planted === stopKey) keep = lis[k];
      if (!keep && lis.length) keep = lis[0];
      if (keep) keep.tabIndex = 0;
      if (had && keep) {
        var same = null;
        for (var m = 0; m < lis.length; m += 1) if (lis[m].dataset.planted === focusKey) same = lis[m];
        if (same) { keep.tabIndex = -1; same.tabIndex = 0; keep = same; }
        keep.focus();
      }
      if (!sampleView && !pendingEvent() && lastPlantedSeen !== null && newest > lastPlantedSeen) lastPlantedSeen = newest;
    }
    $('#trees').setAttribute('aria-label', (sampleView ? 'Sample garden: ' : 'Planted trees: ') + plural(garden.length, 'tree'));
  }
  // 0.3.6: click (or tap) a tree to pin its name and planting date; click it again, elsewhere, or press Esc to hide.
  function hideTreeTips(except) {
    $$('#trees .tree.show-tip').forEach(function (li) { if (li !== except) { li.classList.remove('show-tip'); li.style.zIndex = li.dataset.z; } });
  }
  $('#trees').addEventListener('click', function (e) {
    var li = e.target.closest('.tree');
    if (!li) return;
    hideTreeTips(li);
    if (!li.dataset.z) li.dataset.z = li.style.zIndex;
    var on = li.classList.toggle('show-tip');
    li.style.zIndex = on ? '999' : li.dataset.z;
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('#trees .tree')) hideTreeTips(null); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideTreeTips(null); });
  // Q36-07: keyboard. Tab reaches the garden once; arrow keys (and Home / End) move between trees, and the focused
  // tree shows its name and planting date; Enter or Space pins it, like a click.
  $('#trees').addEventListener('keydown', function (e) {
    var li = e.target.closest && e.target.closest('.tree');
    if (!li) return;
    var all = $$('#trees .tree');
    var i = all.indexOf(li), j = i;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = Math.min(all.length - 1, i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = Math.max(0, i - 1);
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = all.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); return; }
    else return;
    e.preventDefault();
    if (j === i) return;
    hideTreeTips(null);
    li.tabIndex = -1;
    all[j].tabIndex = 0;
    all[j].focus();
  });

  // 0.3.6: open / leave the sample garden. Nothing is read from or written to storage for it.
  function showSample(on) {
    sampleView = on ? FT.sampleGarden(Date.now()) : null;
    document.body.classList.toggle('is-sample', !!on);
    $('#sampleBanner').hidden = !on;
    renderGarden();
    if (on) $('#sampleBack').focus(); else $('#sampleBtn').focus();
  }
  $('#sampleBtn').addEventListener('click', function () { showSample(true); });
  $('#sampleBack').addEventListener('click', function () { showSample(false); });

  function renderGrowing() {
    var gs = gardenState(); // Q36-03: the sample garden's own sapling while the sample is open
    var gp = growProgress(gs);
    var sp = gp.sp, need = gp.need, have = gp.have, progress = gp.progress, stage = gp.stage;
    var g = $('#growing');
    g.className = 'growing wilt-' + gs.wilt + (state.session && !sampleView ? ' is-watering' : '');
    var growKey = sp.id + '-' + stage;
    var label = FT.STAGE_NAMES[stage] + ' · ' + Math.round(progress * 100) + '%';
    if (g.dataset.key !== growKey) {
      g.dataset.key = growKey;
      g.innerHTML = FT.treeSVG(sp.id, { stage: stage }) + '<span class="growing__ring" aria-hidden="true"></span><span class="growing__label">' + label + '</span>';
    } else {
      g.querySelector('.growing__label').textContent = label;
    }
    $('#growName').textContent = sp.name;
    $('#growHave').textContent = have;
    $('#growNeed').textContent = need;
    $('#growFill').style.width = (progress * 100) + '%';
    var meter = $('#growMeter');
    meter.setAttribute('aria-valuemax', need);
    meter.setAttribute('aria-valuenow', have);
    meter.setAttribute('aria-valuetext', have + ' of ' + need + ' raindrops');
    var growStateEl = $('#growState');
    var firstOfKind = !gs.garden.some(function (t) { return t.species === sp.id; });
    if (gs.wilt > 0) {
      growStateEl.textContent = 'A little thirsty (wilt ' + gs.wilt + '/' + FT.MAX_WILT + '). Complete a session to revive it.';
      growStateEl.classList.add('is-wilted');
    } else {
      growStateEl.textContent = FT.STAGE_NAMES[stage] + ' · ' + plural(need - have, 'more raindrop', 'more raindrops') + ' to ' + (firstOfKind ? 'unlock a new species' : 'plant it');
      growStateEl.classList.remove('is-wilted');
    }
  }

  function buildRain() {
    var cloud = '<svg class="rain-cloud" viewBox="0 0 200 80" aria-hidden="true"><g fill="#FFFFFF"><circle cx="60" cy="48" r="28"/><circle cx="100" cy="36" r="34"/><circle cx="142" cy="50" r="26"/><rect x="40" y="46" width="124" height="30" rx="15"/></g><g fill="#E4EEF4"><rect x="44" y="62" width="116" height="14" rx="7"/></g></svg>';
    var drops = '';
    for (var i = 0; i < 9; i += 1) {
      drops += '<span class="raindrop" data-css="left:' + (22 + ((i * 37) % 56)) + '%;animation-delay:' + (i * 0.17).toFixed(2) + 's"></span>';
    }
    setHTML($('#rain'), cloud + drops);
  }

  // ---------- focus card ----------
  // P0-1: the chosen duration is remembered (settings.lastMinutes) and is the single source of truth.
  function selectedMinutes() {
    var el = document.querySelector('input[name="duration"]:checked');
    return el ? Number(el.value) : state.settings.lastMinutes;
  }

  function renderFocus() {
    var s = state.session;
    document.body.classList.toggle('in-session', !!s); // Q36-09: the focus card stays visible over the sample garden
    $('#focusIdle').hidden = !!s;
    $('#focusRun').hidden = !s;
    $('#rain').classList.toggle('is-on', !!s);
    $$('.duration__drops').forEach(function (el) {
      var r = FT.rewardFor(Number(el.dataset.drops));
      el.innerHTML = DROP_ICON + '+' + r;
      el.setAttribute('aria-label', 'earns ' + r + ' raindrops');
    });
    var m = state.settings.lastMinutes;
    $$('input[name="duration"]').forEach(function (r) { r.checked = Number(r.value) === m; });
    $('#startLabel').textContent = 'Start ' + m + '-min focus';
    var sites = state.settings.sites.length;
    // UX-01: the line under Start follows the permission state (amber, never red, when pausing is off).
    var paused = state.settings.sites.filter(function (d) { return access[d]; }).length;
    var hint = $('#blockHint');
    hint.classList.toggle('is-off', sites > 0 && paused < sites);
    setHTML(hint, !sites
      ? 'Your distraction list is empty. <button class="link-btn" type="button" data-goto="settings">Add sites</button>'
      : paused === sites
        ? 'Pauses ' + plural(paused, 'site') + ' while you focus · <button class="link-btn" type="button" data-goto="settings">Edit list</button>'
        : paused
          ? 'Pauses ' + paused + ' of ' + plural(sites, 'site') + ' · <button class="link-btn" type="button" data-setup>Set up the rest</button>'
          : 'Site pausing is off · <button class="link-btn" type="button" data-setup>Set up</button>');
    if (s) {
      $('#runLabel').textContent = 'Focusing · ' + s.minutes + ' min';
      var rw = FT.rewardsNow(s);
      // UX-11: at the floor the reward says it is the minimum (it can't go lower). 0.3.2: from FT.rewardsNow.
      $('#runReward').textContent = rw.atFloor ? '+1 (minimum)' : '+' + plural(rw.finish, 'raindrop');
      $('#runReward').classList.add('is-reward');
      $('#runDistractions').textContent = s.distractions;
      tick();
    }
  }

  // Round 2: "Pause 5 min" and the 5-minute "Continue anyway" windows, redrawn every tick.
  function renderRunExtras(s, now) {
    var paused = FT.isPaused(s, now);
    var used = s.pauses >= FT.MAX_PAUSES;
    dom.ring.classList.toggle('is-paused', paused);
    dom.pausedChip.hidden = !paused;
    if (paused) dom.pausedLeft.textContent = clockFor(s, FT.pauseLeft(s, now));
    // FTW2-001: never leave keyboard focus on a control that is about to disappear.
    var resumeHadFocus = !paused && document.activeElement === dom.resumeBtn;
    dom.pauseBtn.hidden = paused;
    dom.resumeBtn.hidden = !paused;
    renderFsAgain(); // Q36-16
    if ($('#fsDialog').open) fillFsDialog(); // Q36-06: "Continue anyway" goes away in the last 2 seconds
    // "Pause used" stays focusable (aria-disabled, not disabled) so focus never drops to the page.
    if (used) dom.pauseBtn.setAttribute('aria-disabled', 'true'); else dom.pauseBtn.removeAttribute('aria-disabled');
    if (resumeHadFocus) dom.pauseBtn.focus({ preventScroll: true });
    var pl = used ? 'Pause used' : 'Pause timer · ' + FT.PAUSE_MINUTES + ' min';
    if (dom.pauseBtn.textContent !== pl) dom.pauseBtn.textContent = pl;
    // 0.3.2 (Pause label): say before the press that pausing stops the clock, not the site pausing.
    var pn = paused
      ? 'Timer paused. Your sites stay paused, so this is a breather, not a break from focus.'
      : FT.breakFor(s, now) ? FT.MSG.BREAK_FIRST + ' · Safe to close this tab. Your timer keeps going.'
      : (used ? 'Pause used' : '1 pause per session. Pausing stops the clock; your sites stay paused') + ' · Safe to close this tab. Your timer keeps going.';
    if (dom.pauseNote.textContent !== pn) dom.pauseNote.textContent = pn;
    var open = FT.openWindows(s, now);
    var list = dom.openSites;
    list.hidden = !open.length;
    open.forEach(function (a) {
      // 0.3.5: one shared break for every listed site
      var li = list.querySelector('[data-site="' + a.domain + '"]');
      if (!li) {
        li = document.createElement('li');
        li.setAttribute('data-site', a.domain);
        li.innerHTML = '<span><span class="os-name">On a break</span>: your listed sites are open until <span class="os-at"></span> · <b class="os-left"></b> left</span>';
        list.appendChild(li);
      }
      li.querySelector('.os-left').textContent = clockFor(s, a.until - now);
      var at = atTime(a.until); // 0.3.2 (task 6): the exact closing time
      if (li.querySelector('.os-at').textContent !== at) li.querySelector('.os-at').textContent = at;
    });
    Array.prototype.forEach.call(list.querySelectorAll('li'), function (li) {
      if (!open.some(function (a) { return a.domain === li.getAttribute('data-site'); })) li.remove();
    });
  }

  // A 5-minute window ran out: the site is paused again (sw.js sends tabs still on it back to the pause page).
  // This tab just gets a short notice.
  function checkWindows(s, now) {
    s.allowed.forEach(function (a) {
      var k = a.domain + '@' + a.until;
      if (a.until > now) { seenWindows[k] = true; return; }
      if (!seenWindows[k]) return;
      delete seenWindows[k];
      dom.timerStatus.textContent = 'Your break is over. Your listed sites are paused again.';
      toast('Your ' + FT.CONTINUE_MINUTES + '-minute break is up. Your listed sites are paused again.');
    });
  }

  var announced = '';
  var settling = false;
  var wasPaused = null;
  /** The big clock and the ring. Returns the focused fraction and the clock text for the rest of the tick. */
  function paintTimer(s, now) {
    var done = FT.focusElapsed(s, now); // FTW-004 + round 2: clamped, and paused time is left out
    var timeLeft = clockFor(s, FT.focusLeft(s, now));
    dom.timer.textContent = timeLeft;
    var frac = done / FT.sessionLength(s);
    dom.ringBar.style.strokeDashoffset = String(-RING_LEN * frac);
    return { frac: frac, timeLeft: timeLeft };
  }
  /** The label under the clock and the screen-reader announcements (2/3 reached, paused, resumed). */
  function announceProgress(s, frac, paused) {
    // 0.3.2 (task 2): the clock only says "left"; what passing 2/3 means is said once, by the chip.
    var sub = paused ? 'paused' : 'left';
    if (dom.timerSub.textContent !== sub) dom.timerSub.textContent = sub;
    if (frac >= FT.PARTIAL_THRESHOLD && announced !== s.id + '-partial') {
      announced = s.id + '-partial';
      var r = FT.rewardsNow(s);
      dom.timerStatus.textContent = r.early > 0
        ? 'Two thirds done. Stopping now keeps +' + plural(r.early, 'raindrop') + ' and your tree won’t wilt.'
        : 'Two thirds done. Stopping now won’t wilt your tree.';
    }
    if (wasPaused !== null && wasPaused !== paused) {
      dom.timerStatus.textContent = paused ? 'Session paused for ' + FT.PAUSE_MINUTES + ' minutes. It resumes by itself.' : 'Session resumed.';
    }
    wasPaused = paused;
  }
  /** UX-08 + 0.3.2 (task 2): the chip under the ring. The 2/3 mark is given as the countdown clock will read it
      ("at 06:40 left" in a 20-min session), from FT.rewardsNow, and never promises "+0". */
  var markSecured = null;
  function markChipText(r) {
    var label = FT.PARTIAL_LABEL;
    if (r.passed) return r.early > 0 ? '✓ ' + label + ' passed · stopping now keeps +' + r.early : '✓ ' + label + ' passed · stopping now won’t wilt your tree';
    var at = label + ' mark at ' + FT.fmtClock(r.markLeftMs) + ' left';
    return r.early > 0 ? at + ' · stop after it and keep +' + r.early : at + ' · stop after it and your tree won’t wilt';
  }
  function renderMarkChip(s, frac, now) {
    var chip = $('#markChip');
    var r = FT.rewardsNow(s, now);
    var secured = r.passed;
    var text = markChipText(r);
    if (chip.textContent !== text) {
      chip.textContent = text;
      chip.title = r.early > 0
        ? 'Stop any time after the ' + FT.PARTIAL_LABEL + ' mark and you keep +' + plural(r.early, 'raindrop') + ', and your tree doesn’t wilt. Finish for +' + plural(r.finish, 'raindrop') + '.'
        : 'Stop any time after the ' + FT.PARTIAL_LABEL + ' mark and your tree doesn’t wilt. Finish for +' + plural(r.finish, 'raindrop') + '.';
    }
    chip.classList.toggle('is-secured', secured);
    if (markSecured === false && secured) { chip.classList.remove('is-pulse'); void chip.offsetWidth; chip.classList.add('is-pulse'); }
    markSecured = secured;
  }
  /** Dialogs that show live numbers are refreshed while open. */
  function refreshOpenDialogs() {
    if (dom.giveUpDialog.open) {
      var gt = giveUpText();
      if (dom.giveUpText.textContent !== gt) dom.giveUpText.textContent = gt;
    }
  }
  /** Time is up: settle the session. */
  function settleWhenOver(s, now) {
    if (now >= s.endsAt && !settling) {
      settling = true;
      setTimeout(function () { settling = false; apply(E.reconcile()); }, 0);
    }
  }

  // Runs every TIMING.TICK_MS and from renderFocus(). Order matters: timer and ring, clock-back check, labels,
  // pause/open-site controls, ended windows, title, open dialogs, settle.
  function tick() {
    var s = state.session;
    if (!s) return;
    var now = Date.now();
    var t = paintTimer(s, now);
    if (FT.clockBeforePause(s, now)) {
      // FTW2-004: the device clock went back past the moment Pause was pressed. The pause is undone and given back.
      // apply() re-renders, and renderFocus() calls tick() again with the repaired session (no pause left, so it
      // doesn't come back here). Then the notice is shown.
      apply(E.reconcile());
      toast(FT.MSG.CLOCK_UNDO);
      dom.timerStatus.textContent = FT.MSG.CLOCK_UNDO_STATUS;
      return;
    }
    var paused = FT.isPaused(s, now);
    renderMarkChip(s, t.frac, now);
    announceProgress(s, t.frac, paused);
    renderRunExtras(s, now);
    checkWindows(s, now);
    setTitle(paused, t.timeLeft);
    refreshOpenDialogs();
    settleWhenOver(s, now);
  }

  var clockDay = null; // FTX-005: a New Tab left open past midnight moves "Today" and the chart to the new day
  function clock() {
    var now = new Date();
    var day = FT.dayKey(now.getTime());
    if (clockDay !== null && day !== clockDay && state) { clockDay = day; render(); }
    clockDay = day;
    $('#clock').textContent = timeFmt.format(now);
    var h = now.getHours();
    $('#greeting').textContent = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    if (!state.session) setTitle();
  }
  /** Tab title. 0.3.2: a background tab shows a static title instead of a countdown that Chrome would freeze. */
  function setTitle(paused, timeLeft) {
    var s = state.session;
    var t = !s ? FT.APP_NAME + ' · Focus garden'
      : document.hidden || !timeLeft ? (FT.isPaused(s, Date.now()) ? 'Paused · ' + FT.APP_NAME : 'Focusing · ' + FT.APP_NAME)
        : (paused ? 'Paused · ' : '') + timeLeft + ' · ' + FT.APP_NAME;
    if (document.title !== t) document.title = t;
  }

  // ---------- top stats ----------
  var countTimer = null; // raindrop counter count-up
  function renderStats() {
    renderDropCount();
    renderStreak();
  }

  function renderDropCount() {
    var pill = $('#dropPill');
    var num = $('#dropCount');
    var target = state.drops;
    pill.setAttribute('aria-label', plural(target, 'raindrop'));
    if (shownDrops === null || reduceMotion.matches) {
      shownDrops = target;
      num.textContent = target;
    } else if (target !== shownDrops) {
      var from = shownDrops;
      shownDrops = target;
      var steps = Math.min(TIMING.COUNT_MAX_STEPS, Math.abs(target - from));
      var i = 0;
      pill.classList.remove('is-ticking');
      void pill.offsetWidth;
      pill.classList.add('is-ticking');
      clearInterval(countTimer);
      countTimer = setInterval(function () {
        i += 1;
        num.textContent = Math.round(from + ((target - from) * i) / steps);
        if (i >= steps) { clearInterval(countTimer); num.textContent = target; setTimeout(function () { pill.classList.remove('is-ticking'); }, TIMING.COUNT_SETTLE_MS); }
      }, TIMING.COUNT_STEP_MS);
    }
  }

  function renderStreak() {
    var streak = FT.streaks(state.sessions);
    $('#streakCount').textContent = streak.current;
    $('#streakLabel').textContent = 'day streak';
    $('#streakTip').textContent = 'Day streak: days in a row with at least one completed session.';
  }

  // ---------- journey ----------
  var ICONS = {
    completed: DROP_ICON,
    partial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + FT.DROP_D + '" fill="none" stroke="#C9A200" stroke-width="1.8"/><path d="M5.6 15h12.8A6.5 6.5 0 0 1 5.6 15Z" fill="#F2C94C"/></svg>',
    incomplete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19c0-7 4-12 13-13-1 8-5 12-11 12" fill="#B9BDF3" stroke="#6A4FD0" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 20c3-4 6-7 9-9" stroke="#6A4FD0" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  };
  var FLAME_D = 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.4 1.2-4 2.6-5.2.2 1.8 1 2.9 2.2 3.4C11 8.6 11 5.4 12 2Z'; // streak flame (same as the header pill in index.html)
  var STATUS_LABEL = { completed: 'Completed', partial: 'Partial', incomplete: 'Not completed' };

  function renderJourney() {
    var sessions = state.sessions;
    renderStatGrid(sessions);
    renderWeekChart(sessions);
    renderHistory(sessions);
  }

  function renderStatGrid(sessions) {
    var streak = FT.streaks(sessions);
    var completed = sessions.filter(function (x) { return x.status === 'completed'; }).length;
    // 0.3.3 (Q32-005): the total is the sum of the whole minutes each row shows, so the numbers always add up.
    var focused = sessions.reduce(function (a, x) { return a + (x.status === 'completed' ? x.minutes : FT.wholeMinutes(x.focusedMinutes || 0)); }, 0);
    var flame = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="' + FLAME_D + '" fill="#E8890C"/></svg>';
    $('#statGrid').innerHTML = [
      ['stat--streak', flame + ' Current streak', streak.current + '<small>' + word(streak.current, 'day') + '</small>'],
      ['', 'Best streak', streak.best + '<small>' + word(streak.best, 'day') + '</small>'],
      ['', 'Time focused', fmtMinutes(focused).replace(/ (min|h)/g, '<small>$1</small>')],
      ['', 'Completed', completed + '<small>of ' + sessions.length + '</small>'],
      ['', 'Trees planted', state.garden.length + '<small>· ' + state.totalDrops + ' raindrops earned</small>'],
    ].map(function (r) { return '<div class="stat ' + r[0] + '"><p class="stat__k">' + r[1] + '</p><p class="stat__v">' + r[2] + '</p></div>'; }).join('');
  }

  function renderWeekChart(sessions) {
    var days = [];
    for (var i = 6; i >= 0; i -= 1) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ key: FT.dayKey(d.getTime()), label: weekdayFmt.format(d), min: 0, today: i === 0 });
    }
    sessions.forEach(function (x) {
      var dd = days.find(function (y) { return y.key === FT.dayKey(x.endedAt); });
      if (dd) dd.min += x.status === 'completed' ? x.minutes : FT.wholeMinutes(x.focusedMinutes || 0); // Q32-005: same as the rows
    });
    var max = Math.max(CHART.MIN_SCALE_MIN, Math.max.apply(null, days.map(function (x) { return x.min; })));
    var chart = $('#weekChart');
    chart.setAttribute('aria-label', 'Minutes focused in the last 7 days: ' + days.map(function (x) { return x.label + ' ' + FT.wholeMinutes(x.min); }).join(', '));
    setHTML(chart, days.map(function (x, j) {
      return '<div class="bar' + (x.today ? ' is-today' : '') + '" data-css="--i:' + j + '">'
        + '<span class="bar__val">' + FT.wholeMinutes(x.min) + '</span>'
        + '<span class="bar__col' + (x.min ? '' : ' is-empty') + '" data-css="height:' + Math.max(CHART.MIN_BAR_PCT, (x.min / max) * CHART.MAX_BAR_PCT) + '%"></span>'
        + '<span class="bar__day">' + x.label + '</span></div>';
    }).join(''));
  }

  function renderHistory(all) {
    $('#historyEmpty').hidden = all.length > 0;
    $('#historyList').innerHTML = all.slice(0, HISTORY_SHOWN).map(function (x) {
      var dist = (x.distractions ? ' · ' + plural(x.distractions, 'distraction') : '') + (x.pauses ? ' · ' + plural(x.pauses, 'pause') : '');
      var focusedTxt = x.status === 'completed' ? x.minutes + ' min' : FT.wholeMinutes(x.focusedMinutes) + ' of ' + x.minutes + ' min';
      return '<li class="history__item">'
        + '<span class="history__icon history__icon--' + x.status + '">' + ICONS[x.status] + '</span>'
        + '<span class="history__main"><span class="history__title">' + x.minutes + '-min focus</span>'
        + '<span class="history__meta">' + whenLabel(x) + ' · ' + focusedTxt + dist + '</span></span>'
        + '<span class="badge badge--' + x.status + '">' + STATUS_LABEL[x.status] + '</span>'
        + '<span class="history__drops' + (x.drops ? '' : ' is-zero') + '" aria-label="' + plural(x.drops, 'raindrop') + '">+' + x.drops + '</span>'
        + '</li>';
    }).join('');
  }

  // ---------- settings ----------
  function renderSettings() {
    var sites = state.settings.sites;
    var x = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    $('#siteList').innerHTML = sites.map(function (d) {
      var no = access[d] === false;
      return '<li class="site' + (no ? ' is-noaccess' : '') + '"><span class="site__dot" aria-hidden="true"></span>' + esc(d)
        + (access[d] === true ? '<span class="site__check" aria-hidden="true">✓</span><span class="sr-only"> (will pause)</span>' : '')
        + (no ? '<button class="site__tag" type="button" data-grant="' + esc(d) + '" aria-label="' + esc(d) + ' needs permission: set it up">needs permission</button>' : '')
        + '<button class="site__remove" type="button" data-remove="' + esc(d) + '" aria-label="Remove ' + esc(d) + '">' + x + '</button></li>';
    }).join('');
    renderAccessBox();
    var busy = !!state.session;
    $('#resetBtn').disabled = busy;
    $('#importBtn').disabled = busy; // 0.3.3: like Delete all, not during a session
    $('#restoreBtn').disabled = busy;
    $('#dataLockNote').hidden = !busy;
  }

  dom.pauseBtn.addEventListener('click', function () {
    if (dom.pauseBtn.getAttribute('aria-disabled') === 'true') { toast(FT.MSG.PAUSE_USED); return; }
    if (run(E.pause) && !dom.resumeBtn.hidden) dom.resumeBtn.focus();
  });
  dom.resumeBtn.addEventListener('click', function () { if (run(E.resume)) dom.pauseBtn.focus(); });

  // ---------- site access (P0-4): explain Chrome's question, then ask it ----------
  var pendingAdd = ''; // a site typed into Settings, added once Chrome's question was answered or skipped
  var pendingStart = false; // the first Start without permission asks first, then starts
  /** Which listed sites Chrome lets QFlou pause (per-site optional host permission). */
  function refreshAccess() {
    var sites = state.settings.sites.slice();
    return Promise.all(sites.map(function (d) {
      return chrome.permissions.contains({ origins: FT.originsFor(d) }).catch(function () { return false; });
    })).then(function (res) {
      access = {};
      sites.forEach(function (d, i) { access[d] = res[i]; });
      render();
    });
  }
  var missingSites = function () { return state.settings.sites.filter(function (d) { return access[d] === false; }); };
  function renderAccessBox() {
    var sites = state.settings.sites;
    var missing = missingSites();
    var box = $('#accessBox');
    // 0.3.2 (task 4): Settings shows one permission banner at a time. After "Not now" / "Deny" the denied banner
    // replaces the access box and says what is really true (how many sites will still pause).
    var denied = permOutcome === 'denied' && missing.length > 0;
    box.hidden = sites.length === 0 || denied;
    box.classList.toggle('is-done', missing.length === 0);
    $('#grantBtn').hidden = missing.length === 0;
    $('#accessText').textContent = missing.length
      ? (missing.length === sites.length ? 'Off. ' : plural(missing.length, 'site') + ' still need' + (missing.length === 1 ? 's' : '') + ' permission. ') + 'Chrome asks once per site before ' + FT.APP_NAME + ' may show its pause page there. We’ll explain the question first.'
      : 'All set: ' + plural(sites.length, 'site') + ' will be paused during focus sessions.';
    var granted = sites.filter(function (d) { return access[d] === true; });
    var sub = $('#accessSub');
    sub.hidden = !(permOutcome === 'granted' && granted.length);
    if (!sub.hidden) {
      sub.textContent = 'Remove a site and ' + FT.APP_NAME + ' gives its permission back to Chrome.';
    }
    $('#deniedBox').hidden = !denied;
    if (denied) {
      var ok = sites.length - missing.length;
      $('#deniedTitle').textContent = ok === 0
        ? 'Site pausing is off. Your garden still grows.'
        : ok + ' of ' + plural(sites.length, 'site') + ' will pause. ' + (missing.length === 1 ? missing[0] + ' opens' : plural(missing.length, 'site') + ' open') + ' normally until you allow ' + (missing.length === 1 ? 'it' : 'them') + '.';
      $('#deniedText').textContent = ok === 0
        ? 'Sites without permission open normally during focus. You can allow them anytime.'
        : 'Your garden still grows either way. You can allow ' + (missing.length === 1 ? 'it' : 'them') + ' anytime.';
    }
  }
  function permChosen() {
    if ($('#permSitesBox').hidden) return permAsked;
    return $$('#permSites input:checked').map(function (i) { return i.value; });
  }
  function updatePermCopy() {
    var chosen = permChosen();
    var list = chosen.length ? chosen : permAsked;
    $('#permTitle').textContent = 'Let ' + FT.APP_NAME + ' pause ' + (list.length === 1 ? list[0] : 'these ' + list.length + ' sites');
    // 0.3.2: one site reads "this site", several read "these sites".
    var where = list.length === 1 ? 'this site' : 'these sites';
    $('#permLead').textContent = 'Next, Chrome will ask to let ' + FT.APP_NAME + ' “read and change your data” on ' + where + '. That’s Chrome’s standard wording for any extension that can redirect a site. If you allowed a site before, Chrome may remember and skip the question.';
    $('#permFactPrivate').textContent = 'Never reads, records or sends what you do on ' + where;
    $('#permNames').textContent = list.length > 1 ? list.join(', ') : '';
    $('#permNames').hidden = list.length < 2;
    $('#permGo').disabled = chosen.length === 0;
  }
  /** Open the explainer. `pick` shows a checklist so you can ask for fewer sites. */
  function explainAccess(domains, pick) {
    if (!domains.length) return;
    // 0.3.3 (FTX-009): the explainer is shown whenever Chrome doesn't currently grant the
    // site (chrome.permissions.contains is false), even if Chrome may grant it again without asking. Only a site that
    // already has permission skips it (see the site form).
    permAsked = domains;
    var box = $('#permSitesBox');
    box.hidden = !(pick && domains.length > 1);
    $('#permSites').innerHTML = domains.map(function (d, i) {
      return '<label><input type="checkbox" value="' + esc(d) + '"' + (pick && i > 0 ? '' : ' checked') + '> ' + esc(d) + '</label>';
    }).join('');
    updatePermCopy();
    $('#permDialog').showModal();
    (box.hidden ? $('#permGo') : $('#permSites input')).focus();
  }
  function addPending() {
    var d = pendingAdd;
    pendingAdd = '';
    if (!d || state.settings.sites.indexOf(d) >= 0) return;
    if (state.settings.sites.length >= FT.MAX_SITES) return; // full meanwhile (another tab): askChrome says so
    if (run(function () { return E.settings({ sites: state.settings.sites.concat([d]) }); }) && state.settings.sites.indexOf(d) >= 0) {
      $('#siteInput').value = '';
      toast(d + ' added');
    }
  }
  $('#permSites').addEventListener('change', updatePermCopy);
  /** Ask Chrome for these sites. Must be called right inside a click (a user gesture), before anything async. */
  function askChrome(chosen) {
    var origins = [];
    chosen.forEach(function (d) { origins = origins.concat(FT.originsFor(d)); });
    var asking = chrome.permissions.request({ origins: origins });
    var who = chosen[0] + (chosen.length > 1 ? ' and ' + (chosen.length - 1) + ' more' : '');
    var adding = pendingAdd;
    asking.catch(function () { return false; }).then(function (granted) {
      permOutcome = granted ? 'granted' : 'denied';
      afterPermQuestion(); // may say "example.org added"; the line below then says the more useful thing
      if (adding && state.settings.sites.indexOf(adding) < 0) {
        // 0.3.3: it couldn't be added (the list filled up meanwhile): say so, and give its permission back
        if (granted) chrome.permissions.remove({ origins: FT.originsFor(adding) }).catch(function () { /* nothing to give back */ });
        $('#siteError').textContent = FT.siteLimitMessage();
        toast(FT.siteLimitMessage());
        return;
      }
      if (granted) toast('Done. ' + who + ' will pause during focus.');
    });
  }
  $('#permGo').addEventListener('click', function () {
    var chosen = permChosen();
    askChrome(chosen); // first, while the click still counts as a user gesture
    permAnswered = true;
    $('#permDialog').close();
  });
  $('#permSkip').addEventListener('click', function () {
    permAnswered = true;
    $('#permDialog').close();
    permOutcome = 'denied';
    afterPermQuestion();
  });
  var permAnswered = false;
  /** After Chrome's question (or "Not now"): add the typed site, start the session that was waiting, refresh. */
  function afterPermQuestion() {
    setPref('permAsked', true);
    addPending(); // the site joins your list either way; without permission it simply isn't paused
    var startNow = pendingStart;
    pendingStart = false;
    refreshAccess().then(function () { if (startNow && !state.session) startSession(); });
  }
  $('#permDialog').addEventListener('close', function () {
    if (permAnswered) { permAnswered = false; return; }
    pendingAdd = ''; // closed with Escape: nothing changes
    pendingStart = false;
  });
  document.addEventListener('click', function (e) {
    var setup = e.target.closest('[data-setup]');
    if (setup) { explainAccess(missingSites()); return; }
    var grant = e.target.closest('[data-grant]');
    if (grant) explainAccess([grant.getAttribute('data-grant')]);
  });

  // ---------- small preferences (not part of the garden): chrome.storage.local 'flowtab-prefs' ----------
  var PREFS_KEY = 'flowtab-prefs';
  var prefs = {};
  /** Preferences: permAsked / notifyAsked (true once asked); 0.3.8: sound (on/off, off by default) and soundLevel
      ('low' | 'medium' | 'high', low by default). They are only kept once you choose them (no key = off / Low).
      Anything else stored there is dropped. */
  var SOUND_LEVELS = ['low', 'medium', 'high'];
  function cleanPrefs(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    var o = { permAsked: v.permAsked === true, notifyAsked: v.notifyAsked === true };
    if (typeof v.sound === 'boolean') o.sound = v.sound;
    if (SOUND_LEVELS.indexOf(v.soundLevel) >= 0) o.soundLevel = v.soundLevel;
    return o;
  }
  function setPref(k, v) {
    prefs[k] = v;
    var o = {}; o[PREFS_KEY] = prefs;
    chrome.storage.local.set(o).catch(function () { /* in-memory only */ });
  }
  var prefsReady = chrome.storage.local.get(PREFS_KEY).then(function (o) {
    var v = o[PREFS_KEY];
    prefs = cleanPrefs(v);
  }).catch(function () { prefs = {}; });
  // 0.3.2 (task 3): other tabs see "asked" flags at once (they used to keep the copy read at start-up).
  chrome.storage.onChanged.addListener(function (changes, areaName) {
    if (areaName !== 'local' || !changes[PREFS_KEY]) return;
    prefs = cleanPrefs(changes[PREFS_KEY].newValue);
    renderFocusPrefs();
  });

  // ---------- optional notifications (UX-14): asked after the first completed session, or from Settings ----------
  var notifyOn = false;
  /** FTX-001: remove every optional permission QFlou holds: all site origins and notifications. */
  function revokeAll() {
    return chrome.permissions.getAll().then(function (p) {
      var origins = (p.origins || []).slice();
      var perms = (p.permissions || []).filter(function (x) { return x === 'notifications'; });
      if (!origins.length && !perms.length) return true;
      return chrome.permissions.remove({ origins: origins, permissions: perms });
    }).catch(function (e) {
      try { console.warn('QFlou could not give back a permission', e); } catch (x) { /* ignore */ }
    }).then(function () { refreshNotify(); return refreshAccess(); });
  }

  function refreshNotify() {
    return chrome.permissions.contains({ permissions: ['notifications'] }).catch(function () { return false; }).then(function (on) {
      notifyOn = on;
      $('#notifyToggle').textContent = on ? 'Turn off notifications' : 'Turn on notifications';
      $('#notifyText').textContent = on
        ? 'On. You’ll get a “Focus complete” note when a session ends while you’re in another tab, and a 30-second heads-up before a break ends.'
        : 'Optional. A “Focus complete” note when a session ends while you’re in another tab, and a 30-second heads-up before a break ends.';
    });
  }
  function askNotify() {
    return chrome.permissions.request({ permissions: ['notifications'] }).catch(function () { return false; })
      .then(function (ok) { setPref('notifyAsked', true); return refreshNotify().then(function () { return ok; }); });
  }
  $('#notifyToggle').addEventListener('click', function () {
    if (notifyOn) {
      chrome.permissions.remove({ permissions: ['notifications'] }).catch(function () { return false; }).then(refreshNotify);
    } else {
      askNotify().then(function (ok) { if (ok) toast('Notifications on'); });
    }
  });
  $('#notifyYes').addEventListener('click', function () {
    var asking = askNotify();
    $('#notifyAsk').hidden = true;
    asking.then(function (ok) { if (ok) toast('Notifications on'); });
  });
  $('#notifyNo').addEventListener('click', function () { setPref('notifyAsked', true); $('#notifyAsk').hidden = true; });
  $('#grantBtn').addEventListener('click', function () { explainAccess(missingSites()); });
  $('#retryBtn').addEventListener('click', function () { explainAccess(missingSites()); });
  $('#fewerBtn').addEventListener('click', function () { explainAccess(missingSites(), true); });
  chrome.permissions.onAdded.addListener(function () { refreshAccess(); refreshNotify(); });
  chrome.permissions.onRemoved.addListener(function () { refreshAccess(); refreshNotify(); });

  // ---------- dialogs ----------
  function burst() {
    var colors = ['#7EAE1C', '#FFF096', '#A2ABF0', '#F5A9CB', '#6FB7F0', '#DAE48D'];
    var html = '';
    for (var i = 0; i < 18; i += 1) {
      var a = (i / 18) * Math.PI * 2;
      var r = 90 + (i % 3) * 22;
      html += '<i data-css="background:' + colors[i % colors.length] + ';--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r) + 'px"></i>';
    }
    return '<div class="burst" aria-hidden="true">' + html + '</div>';
  }
  function dropsArt(n) {
    var count = Math.max(1, Math.min(10, n));
    var html = '';
    for (var i = 0; i < count; i += 1) {
      var col = i % 5;
      var row = Math.floor(i / 5);
      var x = (col - 2) * 30 + (row ? 15 : 0);
      var y = 40 + row * 34 - Math.abs(col - 2) * 6;
      html += DROP_ICON.replace('class="drop-icon"', 'class="drop-icon" data-css="--i:' + i + ';--x:' + x + 'px;--y:' + y + 'px"');
    }
    return '<div class="drops-fall" aria-hidden="true">' + html + '</div>';
  }

  // Each builder returns what the result dialog shows for one outcome; facts keep their order.
  function unlockResult(ev, list, unlocked) {
    var sp = FT.speciesById(unlocked.species);
    var extra = list.length > 1 ? ' Together with it, ' + plural(list.length - 1, 'more tree') + ' took root.' : '';
    return {
      eyebrow: list.length > 1 ? list.length + ' new trees planted' : unlocked.firstOfKind ? 'New species unlocked' : 'New tree planted',
      title: sp.name,
      text: sp.blurb + ' Your +' + ev.drops + ' raindrops helped it bloom, and it’s now planted in your garden.' + extra,
      html: '<div class="unlock"><div class="halo"></div>'
        + FT.treeSVG(sp.id, { stage: 0, className: 'stage-svg s0' }) + FT.treeSVG(sp.id, { stage: 1, className: 'stage-svg s1' })
        + FT.treeSVG(sp.id, { stage: 2, className: 'stage-svg s2' }) + FT.treeSVG(sp.id, { stage: 4, className: 'stage-svg s4' }) + burst() + '</div>',
      facts: ['+' + plural(ev.drops, 'raindrop'), plural(state.garden.length, 'tree') + ' in your garden'],
    };
  }
  function completedResult(ev, grow) {
    var toGo = grow.need - grow.have;
    return {
      eyebrow: 'Congrats! Session complete',
      title: '+' + plural(ev.drops, 'raindrop'),
      text: ev.wiltBefore > 0
        ? 'Your ' + grow.sp.name + ' drank it all up and has fully recovered.'
        : 'Your ' + grow.sp.name + ' drank it all up. ' + toGo + ' more to go.',
      html: dropsArt(ev.drops),
      facts: [ev.minutes + ' min focused'],
    };
  }
  // FTW-003: distractions used up the whole partial reward; say so and don't draw a drop.
  function partialZeroResult(ev, focusedMin) {
    return {
      eyebrow: 'Ended early · after ' + FT.PARTIAL_LABEL,
      title: 'You almost made it',
      text: 'You focused ' + focusedMin + ' of ' + ev.minutes + ' minutes, past ' + FT.PARTIAL_LABEL + ' of the session, so your tree didn’t wilt. Your “Continue anyway” choices (' + plural(FT.CONTINUE_COST, 'raindrop') + ' each) used up what an early stop earns, so this session earned no raindrops. It’s logged as ended after ' + FT.PARTIAL_LABEL + ' (not completed).',
      html: '',
      facts: [],
    };
  }
  function partialResult(ev, focusedMin) {
    return {
      eyebrow: 'Ended early · Partial',
      title: 'You almost made it: +' + plural(ev.drops, 'raindrop'),
      text: 'You focused ' + focusedMin + ' of ' + ev.minutes + ' minutes, past ' + FT.PARTIAL_LABEL + ' of the session, so you keep a partial reward (half the reward, minus ' + plural(FT.CONTINUE_COST, 'raindrop') + ' per “Continue anyway”). It’s logged as partial (not completed) and doesn’t count toward your streak.',
      html: dropsArt(ev.drops),
      facts: [],
    };
  }
  function incompleteResult(ev, grow, focusedMin) {
    return {
      eyebrow: 'Not completed',
      title: 'Sometimes it’s okay to give up.',
      text: ev.seedSafe
        // 0.3.3: a seed at 0% doesn't wilt
        ? 'You ended after ' + focusedMin + ' of ' + ev.minutes + ' minutes, so this session earned no raindrops. Your ' + grow.sp.name + ' seed hadn’t started growing yet, so nothing wilted. Your ' + plural(state.garden.length, 'tree') + ' ' + (state.garden.length === 1 ? 'is' : 'are') + ' safe.'
        : 'You ended after ' + focusedMin + ' of ' + ev.minutes + ' minutes, so this session earned no raindrops and your ' + grow.sp.name + ' wilted a little. It will recover after your next completed session. Your ' + plural(state.drops, 'raindrop') + ' and ' + plural(state.garden.length, 'tree') + ' are safe.',
      html: '<div class="growing wilt-art wilt-' + state.wilt + '">' + FT.treeSVG(grow.sp.id, { stage: Math.max(1, grow.stage) }) + '</div>',
      facts: ['Logged as not completed', 'Banked raindrops kept'],
    };
  }
  /** "N raindrops evaporated (M distractions)", or just the distraction count when nothing was lost. */
  function distractionFact(ev) {
    var full = FT.baseRewardFor(ev.type, ev.minutes);
    var lost = Math.max(0, full - ev.drops);
    return lost > 0 ? plural(lost, 'raindrop') + ' evaporated (' + plural(ev.distractions, 'distraction') + ')' : plural(ev.distractions, 'distraction');
  }

  // Which result this tab is showing: the session id + outcome. (lastEvent.at is not stable: the locked write
  // re-applies the change a few ms later, so the stored copy can differ from the first in-memory one.)
  var resultShownKey = null;
  function resultKey(st) { return st.lastEvent ? (st.sessions[0] ? st.sessions[0].id : '') + ':' + st.lastEvent.type : null; }
  // 0.3.8: with several garden tabs only one shows the result: the tab that is visible AND has focus. It claims the
  // result under a lock shared by all extension pages and re-reads the stored copy first, so two tabs can never
  // both show it. A visible tab without focus shows it when you come back to it (window 'focus').
  var resultClaiming = false;
  function showResult() {
    var ev = state.lastEvent;
    if (!ev || ev.seen || dom.resultDialog.open || document.hidden || resultClaiming) return;
    if (!document.hasFocus()) return;
    if (!(self.navigator && navigator.locks) || !E.status.persistent) { showResultNow(); return; }
    var key = resultKey(state);
    resultClaiming = true;
    // Only the tab you are looking at: the active tab of the last focused window (no "tabs" permission needed for ids).
    isFrontTab().then(function (front) {
      if (!front) return;
      return navigator.locks.request('flowtab-result', function () {
      return E.flush().then(function () { return chrome.storage.local.get(FT.STORAGE_KEY); }).then(function (o) {
        var st = FT.normalizeState(o[FT.STORAGE_KEY]);
        if (!st.lastEvent || st.lastEvent.seen || resultKey(st) !== key || resultKey(state) !== key) return;
        showResultNow();
        return E.flush(); // the "seen" mark is stored before the next tab may look
      });
      });
    }).catch(function () { /* nothing shown; the next render tries again */ }).then(function () { resultClaiming = false; });
  }
  /** true when this garden tab is the active tab of the last focused window. If Chrome can't say, true (as before). */
  function isFrontTab() {
    if (!chrome.tabs || !chrome.tabs.getCurrent || !chrome.tabs.query) return Promise.resolve(true);
    return Promise.all([chrome.tabs.getCurrent(), chrome.tabs.query({ active: true, lastFocusedWindow: true })]).then(function (r) {
      var me = r[0], act = r[1] || [];
      if (!me || !act.length) return true;
      return act.some(function (t) { return t.id === me.id; });
    }).catch(function () { return true; });
  }
  function showResultNow() {
    var ev = state.lastEvent;
    var dlg = dom.resultDialog;
    // 0.3.2 (task 3): only a tab you are looking at shows a result, and it is marked as seen right away, so closing
    // the tab, reloading or opening another New Tab can't show the same result again.
    if (!ev || ev.seen || dlg.open || document.hidden) return;
    if (dom.giveUpDialog.open) dom.giveUpDialog.close();
    var rec = state.sessions[0] || { focusedMinutes: 0 };
    var list = ev.unlocked || [];
    var unlocked = list.length ? (list.find(function (u) { return u.firstOfKind; }) || list[list.length - 1]) : null;
    var grow = growProgress(state);
    var focusedMin = FT.wholeMinutes(rec.focusedMinutes); // 0.3.2: the same cut as the quit dialog and Journey
    var r = ev.type === 'completed' && unlocked ? unlockResult(ev, list, unlocked)
      : ev.type === 'completed' ? completedResult(ev, grow)
        : ev.type === 'partial' && ev.drops === 0 ? partialZeroResult(ev, focusedMin)
          : ev.type === 'partial' ? partialResult(ev, focusedMin)
            : incompleteResult(ev, grow, focusedMin);
    var facts = r.facts.slice();
    if (ev.distractions) facts.push(distractionFact(ev));
    setHTML($('#resultArt'), r.html);
    $('#resultEyebrow').textContent = r.eyebrow;
    $('#resultTitle').textContent = r.title;
    $('#resultText').textContent = r.text;
    $('#resultFacts').innerHTML = facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    $('#resultOk').textContent = unlocked ? 'Plant it in my garden' : 'Back to my garden';
    var ask = ev.type === 'completed' && !prefs.notifyAsked && !notifyOn;
    $('#notifyAsk').hidden = !ask;
    dom.timerStatus.textContent = '';
    resultShownKey = resultKey(state);
    plantAnimKey = resultShownKey;
    dlg.showModal();
    // Asked once: showing the question counts, whether or not it is answered.
    if (ask) setPref('notifyAsked', true);
    state = E.ack();
    // URF2-10: play the existing planting animation on the island at the same time as CONGRATS.
    // is-new is tied to plantAnimKey so a later redraw (including a stale onChanged) keeps it.
    renderedGardenKey = '';
    renderGarden();
  }

  dom.resultDialog.addEventListener('close', function () {
    // 0.3.8: closing the result yourself ("Back to my garden", Esc) means this tab has seen it: the completed
    // banner is not shown again here (same as pressing its ×). Closed by a sync from another tab: unchanged.
    if (!closingFromSync && resultShownKey && !dom.resultDialog.open) {
      bannerDismissedKey = resultShownKey;
      try { sessionStorage.setItem('flowtab-banner', bannerDismissedKey); } catch (e) {}
    }
    if (!dom.resultDialog.open) resultShownKey = null; // (it may already be showing again)
    if (!document.getElementById('resultDialog').open) plantAnimKey = null; // RF5-05
    if (closingFromSync) { closingFromSync = false; try { showSessionBanner(); } catch (e) {} return; }
    run(E.ack); // already seen since it was shown; writes nothing then
    try { showSessionBanner(); } catch (err) { try { console.warn('QFlou banner problem', err); } catch (e) { /* ignore */ } }
    // P0-1b: hand focus straight back to the chosen duration so the next click/keypress lands.
    var r = document.querySelector('input[name="duration"]:checked');
    if (r && !$('#view-garden').hidden && !state.session) r.focus({ preventScroll: true });
  });
  $('#resultOk').addEventListener('click', function () { dom.resultDialog.close(); });

  // the 8 s auto-hide countdown belongs to ONE result key. Every path that hides the banner stops it,
  // and the timer only dismisses the key it was armed for, so an old banner's timer can never hide (and sessionStorage-lock)
  // the banner of a newer result.
  // the countdown only runs while the page is visible (visibilityState === 'visible'); it pauses when the
  // page is hidden and resumes with what is left, so a banner drawn in a background tab is still there when the tab is seen.
  var BANNER_MS = 8000;
  var bannerDismissedKey = null;
  var bannerHideTimer = null;
  var bannerArmedKey = null; // result key the countdown belongs to (null = nothing armed)
  var bannerLeftMs = 0;      // countdown left (only ticks while the page is visible)
  var bannerRunSince = 0;
  function bannerClearTimer() {
    if (bannerHideTimer) { clearTimeout(bannerHideTimer); bannerHideTimer = null; }
  }
  function bannerStop() { bannerClearTimer(); bannerArmedKey = null; bannerLeftMs = 0; }
  function bannerPause() {
    if (!bannerHideTimer) return;
    bannerLeftMs = Math.max(0, bannerLeftMs - (Date.now() - bannerRunSince));
    bannerClearTimer();
  }
  function bannerRun() {
    if (!bannerArmedKey || bannerHideTimer || document.visibilityState !== 'visible') return;
    var armed = bannerArmedKey;
    bannerRunSince = Date.now();
    bannerHideTimer = setTimeout(function () {
      bannerHideTimer = null;
      dismissSessionBanner(armed);
    }, bannerLeftMs);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') bannerRun(); else bannerPause();
  });
  // showSessionBanner: keep the completed-banner branch in sync with the web app.js copy (RF4-07).
  function showSessionBanner() {
    var el = $('#sessionBanner');
    if (!el) return;
    var ev = state.lastEvent;
    var rec = state.sessions && state.sessions[0];
    var key = resultKey(state);
    var same = !el.hidden && bannerArmedKey === key; // already showing this result: keep its countdown
    if (dom.resultDialog.open || !ev || !ev.seen || resultShownKey === key || bannerDismissedKey === key) {
      el.hidden = true; bannerStop();
      return;
    }
    var at = ev.at || (rec && rec.endedAt) || 0;
    if (!at || Date.now() - at > 120000) { el.hidden = true; bannerStop(); return; }
    try { if (key && sessionStorage.getItem('flowtab-banner') === key) { el.hidden = true; bannerStop(); return; } } catch (e) {}
    var focused = rec ? FT.fmtClock((rec.focusedMinutes || 0) * FT.MS_PER_MIN) : '00:00';
    var totalMin = ev.minutes || (rec && rec.minutes) || 0;
    var total = FT.fmtClock(totalMin * FT.MS_PER_MIN);
    if (ev.type === 'completed') {
      $('#sessionBannerEyebrow').textContent = 'Session complete';
      var body = '+' + ev.drops + (ev.drops === 1 ? ' raindrop.' : ' raindrops.');
      var planted = ev.unlocked || [];
      if (planted.length) {
        var u = planted.find(function (x) { return x.firstOfKind; }) || planted[0];
        var sp = u && FT.speciesById(u.species);
        if (sp && sp.name) body += ' A new ' + sp.name + ' took root.';
      }
      $('#sessionBannerBody').textContent = body;
    } else if (ev.type === 'partial' || (rec && rec.status === 'partial')) {
      $('#sessionBannerEyebrow').textContent = 'Session ended';
      $('#sessionBannerBody').textContent = 'You were past your safe point · +' + ev.drops + (ev.drops === 1 ? ' raindrop kept.' : ' raindrops kept.');
    } else {
      $('#sessionBannerEyebrow').textContent = 'Session ended';
      $('#sessionBannerBody').textContent = 'You focused ' + focused + ' of ' + total + ' · +0 this time. Your garden is safe.';
    }
    el.hidden = false;
    if (!same) { bannerStop(); bannerArmedKey = key; bannerLeftMs = BANNER_MS; }
    bannerRun(); // no-op while the page is hidden or when the countdown is already running
  }
  // key = the result the timer was armed for; the close button passes nothing and means the result on screen.
  function dismissSessionBanner(key) {
    var shown = resultKey(state);
    if (key !== undefined && key !== shown) { bannerStop(); return; } // stale timer: that banner is already gone
    var el = $('#sessionBanner');
    if (el) el.hidden = true;
    bannerDismissedKey = shown;
    try { if (bannerDismissedKey) sessionStorage.setItem('flowtab-banner', bannerDismissedKey); } catch (e) {}
    bannerStop();
  }
  if ($('#sessionBannerClose')) {
    $('#sessionBannerClose').addEventListener('click', function () { dismissSessionBanner(); });
  }

  // ---------- render ----------
  // FTW-002: a render error (e.g. hand-edited data) must never leave a half-drawn page without a word.
  function render() {
    try {
      renderStats();
      renderGarden();
      renderFocus();
      renderJourney();
      renderSettings();
      try { showResult(); } catch (err) { try { console.warn('QFlou result problem', err); } catch (e) { /* ignore */ } }
      try { showSessionBanner(); } catch (err) { try { console.warn('QFlou banner problem', err); } catch (e) { /* ignore */ } }
      setTitle(); // 0.3.2: every tab (also background ones) updates its title when the data changes
      if (!state.session) { leaveFullscreen(); if ($('#fsDialog').open) $('#fsDialog').close(); } // 0.3.6
      else if ($('#fsDialog').open) fillFsDialog(); // Q36-04: a break opened in another tab hides "Continue anyway" at once
      renderFsAgain();
      renderBackBrowser();
      renderFocusPrefs();
      renderFailed = false;
    } catch (err) {
      renderFailed = true;
      try { console.warn('QFlou render problem', err); } catch (e) { /* ignore */ }
    }
    renderStorageNotice();
  }

  // ---------- navigation ----------
  function showView(name, focus) {
    var views = ['garden', 'journey', 'settings'];
    var v = views.indexOf(name) >= 0 ? name : 'garden';
    if (v !== 'garden' && sampleView) { sampleView = null; document.body.classList.remove('is-sample'); $('#sampleBanner').hidden = true; renderGarden(); } // 0.3.6
    views.forEach(function (x) {
      var el = $('#view-' + x);
      var active = x === v;
      if (active && el.hidden) { el.classList.remove('is-entering'); void el.offsetWidth; el.classList.add('is-entering'); }
      el.hidden = !active;
    });
    $$('.tab').forEach(function (t) {
      if (t.dataset.view === v) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    if (focus) $('#view-' + v + ' h1').focus({ preventScroll: true });
  }
  function go(view, focus) {
    try { history.replaceState(null, '', '#' + view); } catch (e) { /* some file:// setups refuse; the view still changes */ }
    showView(view, focus);
  }
  $$('h1').forEach(function (h) { h.setAttribute('tabindex', '-1'); });
  $$('.tab').forEach(function (t) { t.addEventListener('click', function () { go(t.dataset.view); }); });
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-goto]');
    if (g) {
      go(g.dataset.goto, true);
      var f = g.dataset.focus && document.getElementById(g.dataset.focus);
      if (f && !f.hidden) f.focus();
      if (g.dataset.focus === 'grantBtn') {
        var ab = $('#accessBox');
        ab.classList.remove('is-highlight'); void ab.offsetWidth; ab.classList.add('is-highlight');
        ab.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      }
    }
    var link = e.target.closest('[data-view-link]');
    if (link) { e.preventDefault(); go('garden'); }
  });
  // "Cancel" / "Keep going" buttons: [data-close-dialog] closes the dialog the button is in.
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-close-dialog]');
    if (b && b.closest('dialog')) b.closest('dialog').close();
  });
  window.addEventListener('hashchange', function () { showView(location.hash.slice(1)); });

  // ---------- actions ----------
  // P0-1: save the duration the moment it changes (synchronously), so reloads and other tabs agree.
  $$('input[name="duration"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (!r.checked) return;
      var m = Number(r.value);
      $('#startLabel').textContent = 'Start ' + m + '-min focus';
      run(function () { return E.settings({ lastMinutes: m }); });
    });
  });
  function startSession() {
    var btn = $('#startBtn');
    btn.disabled = true;
    var ok = run(function () { return E.start(selectedMinutes()); });
    btn.disabled = false;
    if (ok) {
      $('#giveUpBtn').focus();
      if (state.settings.fullScreen) enterFullscreen(); // 0.3.8: optional (Settings), off by default
      if (prefs.sound) unlockAudio(); // a click: Chrome lets this tab play the end-of-focus sound later
    }
  }

  // ---------- 0.3.6: full-screen focus ----------
  // Start asks for full screen from the click itself (a user gesture; no permission involved). If you leave full
  // screen during the session (Esc, F11, switching tabs...), the same choices as the pause page appear. Leaving full
  // screen costs nothing by itself; only "Continue anyway" costs, exactly as on the pause page. When the session ends
  // (completed, ended, or ended in another tab) this tab leaves full screen on its own, without asking.
  var fs = { mine: false, leaving: false };
  var FS_REFUSED = 'Full screen isn’t available here. Your session runs as usual.';
  function canFullscreen() { return !!(document.fullscreenEnabled && document.documentElement.requestFullscreen); }
  function enterFullscreen() {
    if (document.fullscreenElement) return;
    // Q36-16: say so also when full screen is switched off for this page or the call fails straight away.
    if (!canFullscreen()) { if (state.session) toast(FS_REFUSED); return; }
    try {
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(function () {
        fs.mine = true;
        if (!state.session) leaveFullscreen(); // the session ended while Chrome was switching
        renderFsAgain();
      }, function () {
        fs.mine = false;
        if (state.session) toast(FS_REFUSED);
      });
    } catch (e) { fs.mine = false; if (state.session) toast(FS_REFUSED); }
  }
  // Q36-16: while a session runs outside full screen (after "Continue anyway", "Stay paused", a refused request...),
  // the focus card offers a way back in. It is a click, so Chrome allows it.
  function renderFsAgain() {
    var el = $('#fsAgain');
    var show = !!state.session && Date.now() < state.session.endsAt && !document.fullscreenElement;
    if (el.hidden === !show) return;
    el.hidden = !show;
  }
  $('#fsBtn').addEventListener('click', function () { enterFullscreen(); });
  function leaveFullscreen() {
    if (!document.fullscreenElement || !fs.mine) return;
    fs.leaving = true;
    document.exitFullscreen().catch(function () { fs.leaving = false; });
  }
  function fsText() {
    var s = state.session, now = Date.now();
    if (FT.isPaused(s, now)) return 'Your timer is on hold. Resume focus to go back to full screen, or stay paused.';
    var br = FT.breakFor(s, now);
    if (br) return 'Your 5-minute break is running until ' + atTime(br.until) + ', so leaving full screen costs nothing. Go back to full screen when you’re ready.';
    var free = FT.continueIsFree(s);
    return 'Leaving full screen costs nothing by itself. “Continue anyway” starts one ' + FT.CONTINUE_MINUTES + '-minute break for all your listed sites and '
      + (free ? 'costs nothing more (this session is at its minimum).' : 'costs 1 raindrop.') + ' Back to focus returns to full screen.';
  }
  // Q36-04/05/06: "Continue anyway" is offered only when it would really start a break: not while paused, not
  // during a break (also one opened in another tab meanwhile), not with an empty site list, not in the last 2 seconds.
  function fsCanContinue(s, now) {
    return !!s && now < s.endsAt - FT.CONTINUE_MIN_LEFT_MS && !FT.isPaused(s, now) && !FT.breakFor(s, now) && state.settings.sites.length > 0;
  }
  function fillFsDialog() {
    var s = state.session, now = Date.now();
    var paused = FT.isPaused(s, now);
    var txt = fsText();
    if (!paused && !FT.breakFor(s, now) && !fsCanContinue(s, now)) {
      txt = state.settings.sites.length ? 'Leaving full screen costs nothing. Your focus is about to end. Back to focus returns to full screen.'
        : 'Leaving full screen costs nothing. Your distraction list is empty, so there is nothing to open. Back to focus returns to full screen.';
    }
    if ($('#fsText').textContent !== txt) $('#fsText').textContent = txt;
    $('#fsBack').textContent = paused ? 'Resume focus' : 'Back to focus';
    var hideC = !fsCanContinue(s, now);
    if (hideC && document.activeElement === $('#fsContinue')) $('#fsBack').focus();
    $('#fsContinue').hidden = hideC;
    $('#fsStay').hidden = !paused;
  }
  function showFsDialog() {
    var s = state.session, now = Date.now();
    if (!s || now >= s.endsAt) return;
    fillFsDialog();
    var d = $('#fsDialog');
    if (!d.open) d.showModal();
    $('#fsBack').focus();
  }
  document.addEventListener('fullscreenchange', function () {
    renderFsAgain();
    if (document.fullscreenElement) return;
    var wasMine = fs.mine, programmatic = fs.leaving;
    fs.mine = false; fs.leaving = false;
    if (!wasMine || programmatic) return;
    if (state.session && !dom.giveUpDialog.open && !dom.resultDialog.open) showFsDialog();
  });
  $('#fsBack').addEventListener('click', function () {
    $('#fsDialog').close();
    var s = state.session;
    if (!s) return;
    if (FT.isPaused(s, Date.now()) && !run(E.resume)) return;
    enterFullscreen(); // still inside this click, so Chrome allows it
  });
  $('#fsContinue').addEventListener('click', function () {
    $('#fsDialog').close();
    var s0 = state.session;
    if (!s0) return;
    var wasFree = FT.continueIsFree(s0), before = s0.distractions, hadBreak = !!FT.breakFor(s0, Date.now());
    if (!run(function () { return E.distraction(); })) return;
    var s1 = state.session;
    var br = s1 && FT.breakFor(s1, Date.now());
    // Q36-04: the toast says what really happened (read back from the saved session), never a raindrop that wasn't taken.
    var charged = !!s1 && s1.distractions > before;
    if (!br) { toast('No break started and no raindrop taken.'); return; }
    var until = ' until ' + atTime(br.until) + '.';
    toast(hadBreak || (!charged && !wasFree) ? 'A ' + FT.CONTINUE_MINUTES + '-minute break is already running' + until + ' No raindrop taken.'
      : (charged && !wasFree ? 'One raindrop evaporated. ' : 'No raindrop lost (this session is at its minimum). ') + 'Your ' + FT.CONTINUE_MINUTES + '-minute break runs' + until + ' “Back to full screen” is on the focus card.');
  });
  $('#fsEnd').addEventListener('click', function () {
    $('#fsDialog').close();
    if (!state.session) return;
    dom.giveUpText.textContent = giveUpText();
    dom.giveUpDialog.showModal();
  });
  $('#startBtn').addEventListener('click', function () {
    // UX-03: the first Start with sites that can't be paused yet explains Chrome's question first (once).
    if (!prefs.permAsked && missingSites().length) {
      pendingStart = true;
      explainAccess(missingSites());
      return;
    }
    startSession();
  });
  $('#streakPill').addEventListener('click', function () { $('#streakPill').classList.toggle('show-tip'); });
  $('#streakPill').addEventListener('blur', function () { $('#streakPill').classList.remove('show-tip'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('#streakPill').classList.remove('show-tip'); });

  // FTW-012: the text is recomputed every tick while the dialog is open, so it always matches what "End session" will do.
  function giveUpText() {
    var s = state.session;
    if (!s) return '';
    var now = Math.max(s.startedAt, Date.now()); // FTW-004: a clock that went backwards counts as "just started"
    if (now >= s.endsAt) return 'Your time is already up, so this session counts as completed with the full reward.';
    // 0.3.2 (task 2): the same numbers and minutes as the chip, the result screen and Journey (FT.rewardsNow).
    var r = FT.rewardsNow(s, now, !FT.canWilt(state));
    var done = FT.wholeMinutes(r.focusedMin);
    var pausedNote = FT.isPaused(s, now) ? ' (your pause doesn’t count)' : '';
    if (r.passed) {
      return r.early > 0
        ? 'You’re past ' + FT.PARTIAL_LABEL + ' of this session, so ending now keeps +' + plural(r.early, 'raindrop') + ' and your tree won’t wilt. It will be logged as ended after ' + FT.PARTIAL_LABEL + ', not completed, and won’t count toward your streak.'
        : 'You’re past ' + FT.PARTIAL_LABEL + ' of this session, so your tree won’t wilt. Your “Continue anyway” choices used up what an early stop earns, so ending now earns no raindrops. It will be logged as ended after ' + FT.PARTIAL_LABEL + ', not completed.';
    }
    var mark = ' (until the clock shows ' + FT.fmtClock(r.markLeftMs) + ' left)';
    if (!r.wiltIfStopNow) { // 0.3.3: the seed is at 0%, so there's nothing to wilt
      return 'You’re ' + done + ' of ' + plural(s.minutes, 'minute') + ' in' + pausedNote + '. Ending now counts as not completed: no raindrops from this session. Your seed hasn’t started growing yet, so nothing wilts. '
        + (r.early > 0 ? 'Focus ' + fmtLeft(r.toMarkMs) + ' longer' + mark + ' to keep +' + plural(r.early, 'raindrop') + ' instead.' : '');
    }
    return 'You’re ' + done + ' of ' + plural(s.minutes, 'minute') + ' in' + pausedNote + '. Ending now counts as not completed: no raindrops from this session and your growing tree wilts a little (it recovers after your next completed session). Raindrops you already have and your garden stay safe. '
      + (r.early > 0
        ? 'Focus ' + fmtLeft(r.toMarkMs) + ' longer' + mark + ' to keep +' + plural(r.early, 'raindrop') + ' instead.'
        : 'Focus ' + fmtLeft(r.toMarkMs) + ' longer' + mark + ' and your tree won’t wilt.');
  }
  $('#giveUpBtn').addEventListener('click', function () {
    if (!state.session) return;
    dom.giveUpText.textContent = giveUpText();
    dom.giveUpDialog.showModal();
  });
  $('#confirmGiveUp').addEventListener('click', function () {
    dom.giveUpDialog.close();
    run(E.giveup);
  });

  $('#siteForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('#siteInput');
    var domain = FT.normalizeDomain(input.value);
    var err = $('#siteError');
    if (!domain) {
      err.textContent = FT.domainProblem(input.value); // 0.3.3: also too long (Chrome's rule limit) and too-long parts
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    if (state.settings.sites.indexOf(domain) >= 0) { err.textContent = domain + ' is already on the list'; return; }
    // 0.3.3 (LOAD-50K R2): a full list is said before Chrome is asked anything (it used to say "added" and save nothing)
    if (state.settings.sites.length >= FT.MAX_SITES) { err.textContent = FT.siteLimitMessage(); input.setAttribute('aria-invalid', 'true'); return; }
    err.textContent = '';
    input.removeAttribute('aria-invalid');
    // P0-4: explain Chrome's question first; the site is added once you've answered it (or skipped).
    pendingAdd = domain;
    // FTX-009: a site that already has permission (chrome.permissions.contains) is added without the explainer;
    // otherwise the explainer comes first, then Chrome's question (which Chrome may skip if it remembers the site).
    chrome.permissions.contains({ origins: FT.originsFor(domain) }).catch(function () { return false; }).then(function (has) {
      if (pendingAdd !== domain) return;
      if (!has) { explainAccess([domain]); return; }
      addPending();
      if (state.settings.sites.indexOf(domain) >= 0) toast(domain + ' added. It already has permission, so it will pause during focus.');
      refreshAccess();
    });
  });
  $('#siteList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-remove]');
    if (!btn) return;
    var d = btn.dataset.remove;
    if (run(function () { return E.settings({ sites: state.settings.sites.filter(function (x) { return x !== d; }) }); })) {
      // Give the access back to Chrome: QFlou keeps nothing it no longer needs.
      chrome.permissions.remove({ origins: FT.originsFor(d) }).catch(function () { return false; }).then(refreshAccess);
      toast(d + ' removed');
      $('#siteInput').focus();
    }
  });
  $('#resetBtn').addEventListener('click', function () { $('#resetDialog').showModal(); });
  $('#confirmReset').addEventListener('click', function () {
    $('#resetDialog').close();
    shownDrops = null;
    try { sessionStorage.removeItem('flowtab-banner'); } catch (e) {}
    if (run(E.deleteAll)) {
      prefs = {};
      chrome.storage.local.remove(PREFS_KEY).catch(function () { /* nothing to remove */ });
      // FTX-001: give back every site permission and the notifications permission too. The explainer asks again
      // the next time a session starts. (The background script clears its rules, alarm, badge and notes.)
      revokeAll().then(function () {
        toast('All ' + FT.APP_NAME + ' data deleted from this browser. Site access and notifications were given back.');
      });
    }
  });

  // ---------- 0.3.3: export / import, a local .json file (no network, no downloads permission) ----------
  function showImportError(msg) {
    var el = $('#importError');
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  $('#exportBtn').addEventListener('click', function () {
    showImportError('');
    var file = FT.buildExport(E.load(), chrome.runtime.getManifest().version, Date.now(), prefs);
    var blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'qflou-export-' + FT.dayKey(Date.now()) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    toast('Exported. The file is in your Downloads folder.');
  });
  var importPending = null; // the checked data from the chosen file, until you press Replace or Cancel
  $('#importBtn').addEventListener('click', function () {
    showImportError('');
    if (state.session) { showImportError('Finish or end your focus session first.'); return; }
    $('#importFile').value = '';
    $('#importFile').click();
  });
  $('#importFile').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    if (f.size > FT.IMPORT_MAX_BYTES) { showImportError(FT.parseImport('', f.size).error); return; }
    f.text().then(function (text) {
      var res = FT.parseImport(text, f.size);
      if (!res.ok) { showImportError(res.error); return; }
      importPending = res.state;
      var i = res.info;
      // Only textContent from here on: nothing in the file is ever used as HTML.
      $('#importSummary').textContent = 'This file' + (i.exportedAt ? ' was exported on ' + new Date(i.exportedAt).toLocaleString() : '')
        // Q34-003: name the app the file says it came from (its name + version), else just the version
        + (i.appVersion ? (i.appName ? ' from ' + i.appName + ' ' + i.appVersion : ' from version ' + i.appVersion) : (i.appName ? ' from ' + i.appName : '')) + '. Replacing swaps everything you have now for what’s in the file.'
        + (i.skippedSites ? ' ' + plural(i.skippedSites, 'site address', 'site addresses') + ' in the file can’t be paused (invalid or too long) and will be left out.' : '');
      var facts = $('#importFacts');
      facts.textContent = '';
      [plural(i.sessions, 'session'), plural(i.drops, 'raindrop'), plural(i.trees, 'tree'), plural(i.sites, 'site')].forEach(function (x) {
        var li = document.createElement('li');
        li.textContent = x;
        facts.appendChild(li);
      });
      $('#importDialog').showModal();
      $('#cancelImport').focus();
    }, function () { showImportError('This file couldn’t be read.'); });
  });
  $('#importDialog').addEventListener('close', function () { importPending = null; });
  // 0.3.3 (Q33-002): after Import or Restore, sites no longer on the list give their permission back (like Delete all).
  function revokeExcept(sites) {
    var keep = {};
    sites.forEach(function (d) { FT.originsFor(d).forEach(function (o) { keep[o] = true; }); });
    return chrome.permissions.getAll().then(function (p) {
      var drop = (p.origins || []).filter(function (o) { return !keep[o]; });
      return drop.length ? chrome.permissions.remove({ origins: drop }) : true;
    }).catch(function (e) {
      try { console.warn('QFlou could not give back a permission', e); } catch (x) { /* ignore */ }
    });
  }
  // 0.3.3 (Q33-004): "Restore previous data", shown only while flowtab-backup exists.
  var backupInfo = null;
  function readBackup(b) {
    backupInfo = null;
    if (b && typeof b === 'object' && b.data && typeof b.data === 'object') {
      var st = FT.normalizeState(b.data[FT.STORAGE_KEY]);
      backupInfo = { savedAt: typeof b.savedAt === 'number' && b.savedAt > 0 ? b.savedAt : null, sessions: st.sessions.length, drops: st.drops, trees: st.garden.length, sites: st.settings.sites.length };
    }
    $('#restoreRow').hidden = !backupInfo;
    $('#restoreNote').hidden = !backupInfo;
    $('#restoreNote').textContent = backupInfo ? 'A backup of your earlier data is kept in this browser' + (backupInfo.savedAt ? ' (saved ' + new Date(backupInfo.savedAt).toLocaleString() + ')' : '') + '.' : '';
  }
  chrome.storage.local.get(FT.BACKUP_KEY).then(function (o) { readBackup(o[FT.BACKUP_KEY]); }).catch(function () { readBackup(null); });
  chrome.storage.onChanged.addListener(function (changes, areaName) {
    if (areaName === 'local' && changes[FT.BACKUP_KEY]) readBackup(changes[FT.BACKUP_KEY].newValue);
    if (areaName === 'session' && changes.skipped) showSkipped(changes.skipped.newValue);
  });
  $('#restoreBtn').addEventListener('click', function () {
    showImportError('');
    if (state.session) { showImportError('Finish or end your focus session first.'); return; }
    if (!backupInfo) return;
    var i = backupInfo;
    $('#restoreSummary').textContent = 'This brings back the data saved' + (i.savedAt ? ' on ' + new Date(i.savedAt).toLocaleString() : '') + ', and replaces what you have now.';
    var facts = $('#restoreFacts');
    facts.textContent = '';
    [plural(i.sessions, 'session'), plural(i.drops, 'raindrop'), plural(i.trees, 'tree'), plural(i.sites, 'site')].forEach(function (x) {
      var li = document.createElement('li');
      li.textContent = x;
      facts.appendChild(li);
    });
    $('#restoreDialog').showModal();
    $('#cancelRestore').focus();
  });
  $('#confirmRestore').addEventListener('click', function () {
    $('#restoreDialog').close();
    shownDrops = null;
    E.restoreBackup(chrome.runtime.getManifest().version).then(function (st) {
      apply(st);
      toast('Restored. What you had before is now the backup, so you can switch back.');
      return revokeExcept(st.settings.sites).then(refreshAccess); // no new permission is asked for: the banner says what's missing
    }, function (e) { showImportError(e && e.message ? e.message : 'Restore failed.'); });
  });
  // Q33-001: sites whose pause rule Chrome refused at run time (noted by the background script)
  function showSkipped(list) {
    var el = $('#skippedNote');
    list = Array.isArray(list) ? list.filter(function (d) { return typeof d === 'string' && FT.normalizeDomain(d) === d; }) : [];
    var one = list.length === 1;
    el.textContent = list.length ? 'Chrome refused the pause rule for ' + list.join(', ') + ', so ' + (one ? 'it opens' : 'they open') + ' normally during focus. Remove ' + (one ? 'it' : 'them') + ' and add the main site instead (e.g. example.com): its subdomains pause too.' : '';
    el.hidden = !list.length;
  }
  if (chrome.storage.session) chrome.storage.session.get('skipped').then(function (o) { showSkipped(o.skipped); }).catch(function () { /* none */ });
  $('#confirmImport').addEventListener('click', function () {
    var next = importPending;
    importPending = null;
    $('#importDialog').close();
    if (!next) return;
    if (state.session) { showImportError('Finish or end your focus session first.'); return; }
    shownDrops = null;
    try { sessionStorage.removeItem('flowtab-banner'); } catch (e) {}
    E.importState(next, chrome.runtime.getManifest().version).then(function (st) {
      apply(st);
      toast('Imported. Your previous data was saved as a backup: Settings → Restore previous data brings it back.');
      return revokeExcept(st.settings.sites).then(refreshAccess); // Q33-002
    }, function (e) { showImportError(e && e.message ? e.message : 'Import failed.'); });
  });

  // 0.3.3: the name of the 2/3 mark comes from FT.PARTIAL_LABEL everywhere, the static HTML included.
  document.querySelectorAll('[data-partial-label]').forEach(function (el) { el.textContent = FT.PARTIAL_LABEL; });


  // ---------- 0.3.8: Settings · Focus and sound ----------
  function renderFocusPrefs() {
    var fsT = $('#fullScreenToggle');
    if (!fsT) return;
    fsT.checked = !!(state.settings && state.settings.fullScreen);
    $('#soundToggle').checked = !!prefs.sound;
    var lvl = prefs.soundLevel || 'low';
    document.querySelectorAll('input[name="soundLevel"]').forEach(function (r) { r.checked = r.value === lvl; });
  }
  $('#fullScreenToggle').addEventListener('change', function (e) {
    var on = e.target.checked;
    // Takes effect from the next Start; a session already running is not changed.
    if (run(function () { return E.settings({ fullScreen: on }); })) toast(on ? 'Full screen on Start: on. It applies from your next session.' : 'Full screen on Start: off');
  });
  $('#soundToggle').addEventListener('change', function (e) {
    var on = e.target.checked;
    if (on) unlockAudio();
    setPref('sound', on);
    renderFocusPrefs();
  });
  document.querySelectorAll('input[name="soundLevel"]').forEach(function (r) {
    r.addEventListener('change', function () { if (r.checked) { setPref('soundLevel', r.value); renderFocusPrefs(); } });
  });
  $('#soundPreview').addEventListener('click', function () { playDrop(prefs.soundLevel || 'low'); });

  // ---------- 0.3.8: the water-drop sound (made here with Web Audio; no sound file) ----------
  // One sine tone gliding from about 900 Hz down to about 420 Hz, 0.35 s, 15 ms fade in and out. The loudest level
  // peaks at about -18 dBFS. Only a garden tab can play it (the service worker can't, and there is no offscreen page).
  var SOUND_PEAK = { low: 0.063, medium: 0.089, high: 0.126 }; // -24 / -21 / -18 dBFS
  var SOUND_LATE_MS = 60000; // found more than a minute after the end (browser closed, computer asleep): no sound
  var audioCtx = null;
  function getAudio() {
    var AC = self.AudioContext || self.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) { try { audioCtx = new AC(); } catch (e) { audioCtx = null; } }
    return audioCtx;
  }
  function unlockAudio() {
    var ctx = getAudio();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () { /* blocked: ignored */ });
  }
  function playDrop(level) {
    var ctx = getAudio();
    if (!ctx) return Promise.resolve(false);
    var ready = ctx.state === 'running' ? Promise.resolve() : Promise.race([
      ctx.resume().catch(function () {}), new Promise(function (r) { setTimeout(r, 800); })]);
    return ready.then(function () {
      if (ctx.state !== 'running') return false; // autoplay blocked: skipped without a message
      var t = ctx.currentTime + 0.01, dur = 0.35, peak = SOUND_PEAK[level] || SOUND_PEAK.low;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(900, t);
      o.frequency.exponentialRampToValueAtTime(420, t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.02), t + dur - 0.015);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
      return true;
    }).catch(function () { return false; });
  }
  // Exactly one garden tab plays it, once per completed session: chrome.storage.session 'soundPlayed' (a session
  // id) is checked and written under one lock. A visible tab with focus goes first; others wait a moment.
  var PAGE_OPENED = Date.now();
  var soundTried = {};
  function maybePlayDone() {
    if (!storeReady || !prefs.sound || !chrome.storage.session) return;
    var ev = state.lastEvent, rec = state.sessions && state.sessions[0];
    if (!ev || ev.type !== 'completed' || !rec || rec.status !== 'completed' || soundTried[rec.id]) return;
    var end = rec.endedAt || 0;
    if (end < PAGE_OPENED - 1000 || Date.now() - end > SOUND_LATE_MS) return; // no tab was open then, or found late
    soundTried[rec.id] = true;
    var front = !document.hidden && document.hasFocus();
    setTimeout(function () {
      var claim = function () {
        return chrome.storage.session.get('soundPlayed').then(function (o) {
          if (o.soundPlayed === rec.id) return false;
          return chrome.storage.session.set({ soundPlayed: rec.id }).then(function () { return true; });
        });
      };
      var p = self.navigator && navigator.locks ? navigator.locks.request('flowtab-sound', claim) : claim();
      p.then(function (mine) { if (mine && prefs.sound) playDrop(prefs.soundLevel || 'low'); }).catch(function () {});
    }, front ? 0 : 400);
  }
  // The badge's ✓ goes away once a garden tab is on screen after a session is completed.
  var toldVisibleFor = null;
  function tellVisible() {
    if (document.visibilityState !== 'visible' || !engineReady) return;
    var k = resultKey(state) || '';
    toldVisibleFor = k;
    try { chrome.runtime.sendMessage({ type: 'garden-visible' }).catch(function () {}); } catch (e) { /* worker asleep */ }
  }
  function afterApply() {
    maybePlayDone();
    if (document.visibilityState === 'visible' && engineReady && (resultKey(state) || '') !== toldVisibleFor) tellVisible();
  }
  // The worker says a session's time is up (also while this tab is in the background, where timers run slowly).
  chrome.runtime.onMessage.addListener(function (msg, sender) {
    if (!msg || sender.id !== chrome.runtime.id || msg.type !== 'focus-done' || !engineReady) return false;
    apply(E.reconcile());
    return false;
  });

  // ---------- 0.3.8: "Back to browser" ----------
  // chrome.storage.session 'workTab' (kept by the service worker) holds one tab id: the last ordinary tab you were in.
  // No address, no title. The button shows while a session runs and that tab is still open; it never ends the session.
  var workTabId = null, myTabId = null;
  if (chrome.tabs && chrome.tabs.getCurrent) chrome.tabs.getCurrent().then(function (t) { myTabId = t ? t.id : null; refreshWorkTab(); }).catch(function () {});
  function refreshWorkTab() {
    if (!chrome.storage.session) return;
    chrome.storage.session.get('workTab').then(function (o) {
      var id = o.workTab;
      if (typeof id !== 'number' || id === myTabId) { workTabId = null; renderBackBrowser(); return; }
      return chrome.tabs.get(id).then(function () { workTabId = id; }, function () { workTabId = null; }).then(renderBackBrowser);
    }).catch(function () { workTabId = null; renderBackBrowser(); });
  }
  function renderBackBrowser() {
    var b = $('#backBrowser');
    if (!b) return;
    var s = state.session;
    var show = !!s && Date.now() < s.endsAt && workTabId !== null;
    if (b.hidden === !show) return;
    b.hidden = !show;
  }
  chrome.storage.onChanged.addListener(function (changes, areaName) { if (areaName === 'session' && changes.workTab) refreshWorkTab(); });
  if (chrome.tabs && chrome.tabs.onRemoved) chrome.tabs.onRemoved.addListener(function (id) { if (id === workTabId) { workTabId = null; renderBackBrowser(); } });
  $('#backBrowser').addEventListener('click', function () {
    var id = workTabId;
    if (id === null) return;
    if (document.fullscreenElement) { fs.leaving = true; document.exitFullscreen().catch(function () { fs.leaving = false; }); }
    chrome.tabs.get(id).then(function (t) {
      return chrome.tabs.update(id, { active: true }).then(function () { return chrome.windows.update(t.windowId, { focused: true }); });
    }).catch(function () { workTabId = null; renderBackBrowser(); }); // the tab is gone: the button just goes away
  });

  // ---------- boot ----------
  // The 2/3 tick on the ring follows FT.PARTIAL_THRESHOLD (app.css keeps -667 as the no-JS fallback).
  // The marker is 4 units wide (ext.css), so it is centred on the 2/3 point.
  $('#ringMark').style.strokeDashoffset = String(-(Math.round(RING_LEN * FT.PARTIAL_THRESHOLD) - 2));
  setHTML($('#island'), FT.islandSVG());
  $('#dropIcon').innerHTML = DROP_ICON;
  buildRain();
  clock();
  setInterval(clock, TIMING.CLOCK_MS);
  setInterval(tick, TIMING.TICK_MS);
  // 0.3.8: a result not shown yet (this tab was not the one in front) is offered again every 250 ms, so it opens
  // as soon as this tab is the one you look at, even if Chrome sent no focus or visibility event.
  setInterval(function () {
    if (storeReady && state && state.lastEvent && !state.lastEvent.seen && !resultClaiming && !document.hidden) {
      try { showResult(); } catch (e) { /* the next try comes soon */ }
    }
  }, 250);
  showView(location.hash.slice(1) || 'garden');
  // Wait for chrome.storage.local to be read, then settle a session that ended while no tab was open.
  Promise.all([E.ready, prefsReady]).then(function () { apply(E.reconcile()); tellVisible(); refreshNotify(); return refreshAccess(); });
})();
