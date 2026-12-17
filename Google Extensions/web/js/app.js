// QFlou (web): UI. Classic deferred script (works from file:// and http). No network, no inline code.
(function () {
  'use strict';
  var FT = window.FT;
  var E = FT.engine;

  // FTW-006 (backup layer): refuse to run inside a frame. The real protection is the
  // frame-ancestors / X-Frame-Options headers in _headers, which must be sent when deployed.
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

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var state = FT.defaultState();
  var shownDrops = null;
  var lastPlantedSeen = null; // in memory only; set after the first real store load so old trees don't replay
  var renderedGardenKey = '';
  var storeReady = false; // RF4-04: true after apply() has loaded a real store, not the default empty garden
  var plantAnimKey = null; // resultKey whose newly planted trees should keep is-new while CONGRATS is open
  var closingFromSync = false;
  var journeyMode = null; // 'real' | 'demo' (null = follow demo mode)
  // 0.3.6: My Journey shows your real sessions only; the Real | Demo switch is hidden for now. Set this to true to
  // bring the switch (and the demo / sample views behind it) back.
  var JOURNEY_MODE_SWITCH = false;
  var simIndex = 0;
  var pauseSite = '';
  var gated = false;
  var endedFromPause = false;
  var endedPauseSite = ''; // 0.3.8 return card is showing
  var keysLockedUntil = 0;
  var urlExpanded = false;
  var gateRawUrl = '';
  var resultShownKey = null;
  var siteOpen = ''; // the simulated site currently shown (after "Continue anyway")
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
      toast(err && err.message === E.BUSY ? err.message : (err && err.message) || 'Something went wrong. Please try again.');
      return false;
    }
  }

  var renderFailed = false;
  function apply(next) {
    var sampleMode = !!(next && next.sampleMode);
    var incoming = FT.normalizeState(next);
    // Stale storage events can still carry seen=false after this tab already showed and acked
    // the same result (U210-001). Treat that copy as seen so the redraw stays idempotent.
    if (storeReady && resultShownKey && incoming.lastEvent && !incoming.lastEvent.seen && resultKey(incoming) === resultShownKey) {
      incoming.lastEvent = Object.assign({}, incoming.lastEvent, { seen: true });
    }
    state = incoming;
    state.sampleMode = sampleMode;
    storeReady = true;
    var dlg = $('#resultDialog');
    // Close only when the result itself changed (a new session, or lastEvent gone). Do not close
    // just because this tab (or another) marked it seen — CONGRATS stays until the user dismisses it.
    if (dlg.open && resultKey(state) !== resultShownKey) {
      closingFromSync = true;
      dlg.close();
    }
    if ($('#pauseDialog').open && !state.session && !gated) {
      var rec = state.sessions && state.sessions[0];
      if (rec && Date.now() - rec.endedAt < 120000 && pauseSite) showGate(rec.status === 'completed' ? 'finished' : 'ended');
      else closePause();
    }
    if (!state.session) leaveFullscreen(); // 0.3.6
    if ($('#siteDialog').open && !state.session) closeSite();
    render();
    try { maybePlayDone(); } catch (e) { /* the sound never blocks the page */ }
  }

  // Another tab changed our data: stay in sync (the timer, the chosen duration, demo mode...).
  window.addEventListener('storage', function (e) {
    if (e.key === null || E.KEYS.indexOf(e.key) >= 0) apply(E.reconcile());
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) apply(E.reconcile());
  });
  window.addEventListener('pageshow', function () {
    if (!document.hidden) apply(E.reconcile());
  });

  // ---------- helpers ----------
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); };
  var timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
  var dateFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  var shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  var weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  function dayLabel(ts) {
    var k = FT.dayKey(ts);
    if (k === FT.dayKey(Date.now())) return 'Today';
    if (k === FT.dayKey(Date.now() - 86400000)) return 'Yesterday';
    return dateFmt.format(ts);
  }
  function fmtMinutes(min) {
    var m = Math.round(min);
    if (m < 60) return m + ' min';
    return (Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '')).trim();
  }
  function fmtLeft(ms) {
    var t = Math.max(1, Math.ceil(ms / 1000));
    var m = Math.floor(t / 60);
    var sec = t % 60;
    return [m ? m + ' min' : '', sec ? sec + ' s' : ''].filter(Boolean).join(' ');
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { t.classList.remove('is-on'); }, 3600);
  }

  // ---------- storage notice ----------
  function renderStorageNotice() {
    var st = E.status;
    var box = $('#storageNotice');
    if (!st.persistent) {
      box.hidden = false;
      $('#storageNoticeTitle').textContent = 'Not saving: browser storage is unavailable.';
      $('#storageNoticeText').textContent = st.reason === 'write-failed'
        ? 'Saving failed (storage full or blocked), so QFlou now keeps your garden in memory only. It will reset when you close or reload this page.'
        : 'This browser blocks local storage (for example a private window or strict privacy settings), so QFlou runs in memory only. Everything resets when you close or reload this page.';
    } else if (renderFailed) {
      box.hidden = false;
      $('#storageNoticeTitle').textContent = 'Some saved data looks damaged, so parts of QFlou couldn’t be shown.';
      $('#storageNoticeText').textContent = 'Settings → Delete all data starts fresh. Nothing was sent anywhere.';
    } else if (st.corrupt) {
      box.hidden = false;
      $('#storageNoticeTitle').textContent = 'Saved data couldn’t be read, so QFlou started fresh.';
      $('#storageNoticeText').textContent = 'Nothing was sent anywhere. Your next action saves a clean copy.';
    } else {
      box.hidden = true;
    }
    $('#sampleBanner').hidden = !sampleView; // 0.3.6: the view-only sample garden
    $('#storageMode').textContent = st.persistent
      ? 'Saving is on: data stays until you delete it here or clear this site’s data in your browser.'
      : 'Saving is off right now (storage unavailable): data lives in memory and disappears when the page closes.';
  }

  // ---------- garden ----------
  var SLOTS = [
    [29, 67, 1], [71, 67, 1], [36, 52, 0.86], [64, 52, 0.86], [14, 60, 0.85], [86, 60, 0.85],
    [20, 73, 0.92], [80, 73, 0.92], [6, 66, 0.72], [94, 66, 0.72], [50, 47, 0.72], [50, 56, 0.6],
  ];
  var pendingEvent = function () { return !!(state.lastEvent && !state.lastEvent.seen); };

  // 0.3.6: the view-only sample garden. Built in memory (FT.sampleGarden), never saved; null = your own garden.
  var sampleView = null;
  // 0.3.6: species art for the unlock list. Two pictures come from the Flow case study Figma file (see assets/ASSETS.md);
  // species without a matching picture there keep the existing drawn art.
  var UNLOCK_ART = { oak: 'assets/trees/oak.webp', pine: 'assets/trees/pine.webp' };
  function renderUnlocks(gs) {
    var list = FT.unlockList(gs);
    var key = (sampleView ? 'S:' : '') + list.map(function (u) { return u.id + ':' + u.count + (u.growing ? 'g' : ''); }).join(',');
    var ul = $('#unlockList');
    if (ul.dataset.key === key) return;
    ul.dataset.key = key;
    ul.innerHTML = list.map(function (u) {
      var st = u.growing ? 'growing' : u.unlocked ? 'unlocked' : 'locked';
      var label = u.growing ? (u.count ? 'Growing now · ' + u.count + ' planted' : 'Growing now')
        : u.count > 1 ? 'Unlocked · ' + u.count + ' planted' : u.count === 1 ? 'Unlocked' : 'Not yet planted';
      var art = UNLOCK_ART[u.id] ? '<img src="' + UNLOCK_ART[u.id] + '" alt="" width="30" height="30" decoding="async">' : FT.treeSVG(u.id);
      return '<li class="tree-unlock is-' + st + '" data-species="' + esc(u.id) + '" data-state="' + st + '">'
        + '<span class="tree-unlock__art" aria-hidden="true">' + art + '</span>'
        + '<span><span class="tree-unlock__name">' + esc(u.name) + '</span>'
        + '<span class="tree-unlock__meta"><span class="tree-unlock__state">' + label + '</span></span></span></li>';
    }).join('');
  }
  /** 0.3.6 (same as the extension): up to 12 trees use the hand-placed spots; a fuller garden is laid out in rows
      on the grass and every tree shrinks just enough that all fit. No tree is hidden or dropped. */
  function gardenLayout(n) {
    if (n <= SLOTS.length) return SLOTS.slice(0, n);
    var CX = 50, CY = 61.7, RX = 42.5, RY = 15.5;
    function cells(p) {
      var out = [];
      var dy = p * 0.62;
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
    // (4th value, Q36-07: the grid step p, used to give every tree its own click area.)
    return cs.slice(0, n).map(function (c) { return [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100, Math.round(scale * 1000) / 1000, p]; });
  }

  // lastPlantedBeforeEvent / plantTimesForEvent / plantAnimActive / treeIsNew: keep in sync with the extension app.js copies (RF4-07).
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
  function renderGarden() {
    var gs = sampleView || state;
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
      garden.forEach(function (tree, i) {
        var x = spots[i][0], y = spots[i][1], s = spots[i][2];
        var sp = FT.speciesById(tree.species);
        var li = document.createElement('li');
        li.className = 'tree' + (garden.length > SLOTS.length ? ' is-compact' : '');
        if (!sampleView && treeIsNew(tree)) li.classList.add('is-new');
        li.style.cssText = 'left:' + x + '%;top:' + y + '%;--s:' + s + ';z-index:' + Math.round(y) + ';--d:' + (-i * 0.9).toFixed(1) + 's';
        // FTW-008: trees are list items (name read by screen readers), not overlapping buttons.
        li.innerHTML = '<span class="tree__btn">' + FT.treeSVG(tree.species) + '</span>'
          + '<span class="sr-only">' + esc(sp.name) + ', planted ' + shortDate.format(tree.plantedAt) + '</span>'
          + '<span class="tree__tip" aria-hidden="true">' + esc(sp.name) + '<small>Planted ' + shortDate.format(tree.plantedAt) + '</small></span>'
          + '<span class="tree__hit" aria-hidden="true"></span>';
        // Q36-07: the click area is one grid cell wide (p % of the stage width) and one row tall (0.62 p % of the
        // stage height, which is 520/800 of its width), in % of this tree's own box (19 % x scale wide, 1.25 x as tall).
        if (spots[i][3]) {
          var cellP = spots[i][3], treeW = 19 * s;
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
    renderUnlocks(gs);

    // Q36-03: while the sample is open its own growing tree is shown, never yours.
    var sp = FT.currentSpecies(gs);
    var need = FT.costFor(gs.nextIndex);
    var have = Math.min(gs.drops, need);
    var progress = have / need;
    var stage = FT.stageFor(progress);
    var g = $('#growing');
    g.className = 'growing wilt-' + gs.wilt + (state.session && !sampleView ? ' is-watering' : '');
    document.body.classList.toggle('in-session', !!state.session); // Q36-09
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
    var st = $('#growState');
    var firstOfKind = !gs.garden.some(function (t) { return t.species === sp.id; });
    if (gs.wilt > 0) {
      st.textContent = 'A little thirsty (wilt ' + gs.wilt + '/3). Complete a session to revive it.';
      st.classList.add('is-wilted');
    } else {
      st.textContent = FT.STAGE_NAMES[stage] + ' · ' + (need - have) + ' more ' + (need - have === 1 ? 'raindrop' : 'raindrops') + ' to ' + (firstOfKind ? 'unlock a new species' : 'plant it');
      st.classList.remove('is-wilted');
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
    setHTML($('#blockHint'), sites
      ? 'Distractions are simulated here. <button class="link-btn" type="button" data-goto="settings">' + plural(sites, 'site') + ' on your list</button>'
      : 'Your distraction list is empty. <button class="link-btn" type="button" data-goto="settings">Add sites</button>');
    if (s) {
      $('#runLabel').textContent = 'Focusing · ' + s.minutes + ' min' + (s.demo ? ' · demo' : '');
      var reward = Math.max(1, FT.rewardFor(s.minutes) - s.distractions);
      $('#runReward').textContent = '+' + plural(reward, 'raindrop');
      $('#runReward').classList.add('is-reward');
      $('#runDistractions').textContent = s.distractions;
      var next = nextSimSite();
      $('#simBtn').disabled = !next;
      $('#simNote').textContent = next
        ? 'Shows the pause screen you’d see instead of a distracting site (' + next + ').'
        : (sites ? 'Your 5-minute break is on: every site on your list is open until it ends.' : 'Add a site in Settings to try the pause screen.');
      tick();
    }
  }

  function nextSimSite() {
    var s = state.session;
    if (!s) return '';
    var now = Date.now();
    // 0.3.5: during the shared break every listed site is open, so there is no pause screen to show.
    if (FT.openWindows(s, now).length) return '';
    var free = state.settings.sites.slice();
    if (!free.length) return '';
    return free[simIndex % free.length];
  }

  // Round 2: "Pause 5 min" and the 5-minute "Continue anyway" windows, redrawn every tick.
  function renderRunExtras(s, now) {
    var paused = FT.isPaused(s, now);
    var used = s.pauses >= FT.MAX_PAUSES;
    $('#ring').classList.toggle('is-paused', paused);
    $('#pausedChip').hidden = !paused;
    if (paused) $('#pausedLeft').textContent = FT.fmtClock(FT.pauseLeft(s, now) * s.speed);
    // FTW2-001: never leave keyboard focus on a control that is about to disappear.
    var resumeHadFocus = !paused && document.activeElement === $('#resumeBtn');
    $('#pauseBtn').hidden = paused;
    $('#resumeBtn').hidden = !paused;
    // "Pause used" stays focusable (aria-disabled, not disabled) so focus never drops to the page.
    if (used) $('#pauseBtn').setAttribute('aria-disabled', 'true'); else $('#pauseBtn').removeAttribute('aria-disabled');
    if (resumeHadFocus) $('#pauseBtn').focus({ preventScroll: true });
    $('#pauseBtn').textContent = used ? 'Pause used' : 'Pause ' + FT.PAUSE_MINUTES + ' min';
    var pn = paused
      ? 'Paused: this time doesn’t count. It resumes by itself, or press Resume now. Sites stay paused meanwhile.'
      : used ? 'You’ve used this session’s pause (one per session).'
        : 'One pause per session. Paused time doesn’t count, and it resumes by itself after ' + FT.PAUSE_MINUTES + ' minutes.';
    if ($('#pauseNote').textContent !== pn) $('#pauseNote').textContent = pn;
    var open = FT.openWindows(s, now);
    var list = $('#openSites');
    list.hidden = !open.length;
    open.forEach(function (a) {
      var li = list.querySelector('[data-site="' + a.domain + '"]');
      if (!li) {
        li = document.createElement('li');
        li.setAttribute('data-site', a.domain);
        li.innerHTML = '<span><span class="os-name"></span> is open · <b class="os-left"></b> left</span><button class="btn btn--secondary btn--sm" type="button" data-visit="' + esc(a.domain) + '">Visit<span class="sr-only"> ' + esc(a.domain) + '</span></button>';
        li.querySelector('.os-name').textContent = a.domain;
        list.appendChild(li);
      }
      li.querySelector('.os-left').textContent = FT.fmtClock((a.until - now) * s.speed);
    });
    Array.prototype.forEach.call(list.querySelectorAll('li'), function (li) {
      if (!open.some(function (a) { return a.domain === li.getAttribute('data-site'); })) li.remove();
    });
  }

  // A 5-minute window ran out: like the extension, the site is paused again. If you were "on" it,
  // the simulated site gives way to the pause screen; otherwise you just get a short notice.
  // 0.3.5: one shared break, so all its entries end together and you get one notice.
  function checkWindows(s, now) {
    var ended = false;
    s.allowed.forEach(function (a) {
      var k = a.domain + '@' + a.until;
      if (a.until > now) { seenWindows[k] = true; return; }
      if (!seenWindows[k]) return;
      delete seenWindows[k];
      ended = true;
    });
    if (!ended) return;
    if (siteOpen) {
      var was = siteOpen;
      closeSite();
      openPause(was, true);
    } else {
      $('#timerStatus').textContent = 'Your listed sites are paused again.';
      toast('Your ' + FT.CONTINUE_MINUTES + '-minute break is up. Your listed sites are paused again.');
    }
  }

  var announced = '';
  var settling = false;
  var wasPaused = null;
  function tick() {
    var s = state.session;
    if (!s) return;
    var now = Date.now();
    var total = FT.sessionLength(s);
    var done = FT.focusElapsed(s, now); // FTW-004 + round 2: clamped, and paused time is left out
    var left = Math.max(0, total - done);
    var virtualLeft = left * s.speed;
    $('#timer').textContent = FT.fmtClock(virtualLeft);
    var frac = done / total;
    $('#ringBar').style.strokeDashoffset = String(-1000 * frac);
    if (FT.clockBeforePause(s, now)) {
      // FTW2-004: the device clock went back past the moment Pause was pressed. The pause is undone and given back.
      apply(E.reconcile());
      toast('Your device clock moved back, so your pause was undone. You can pause again.');
      $('#timerStatus').textContent = 'Your device clock moved back, so your pause was undone.';
      return;
    }
    var paused = FT.isPaused(s, now);
    $('#timerSub').textContent = paused ? 'paused' : frac >= FT.PARTIAL_THRESHOLD ? 'partial reward secured' : 'remaining';
    if (frac >= FT.PARTIAL_THRESHOLD && announced !== s.id + '-23') {
      announced = s.id + '-23';
      $('#timerStatus').textContent = 'Two thirds done. A partial reward is now secured.';
    }
    if (wasPaused !== null && wasPaused !== paused) {
      $('#timerStatus').textContent = paused ? 'Session paused for ' + FT.PAUSE_MINUTES + ' minutes. It resumes by itself.' : 'Session resumed.';
    }
    wasPaused = paused;
    renderRunExtras(s, now);
    checkWindows(s, now);
    document.title = (paused ? 'Paused · ' : '') + FT.fmtClock(virtualLeft) + ' · QFlou';
    if ($('#pauseDialog').open) updatePause();
    if ($('#siteDialog').open) updateSite();
    if ($('#giveUpDialog').open) {
      var gt = giveUpText();
      if ($('#giveUpText').textContent !== gt) $('#giveUpText').textContent = gt;
    }
    if (now >= s.endsAt && !settling) {
      settling = true;
      apply(E.reconcile());
      if ($('#pauseDialog').open) showGate('finished');
      settling = false;
    }
  }

  function clock() {
    var now = new Date();
    $('#clock').textContent = timeFmt.format(now);
    var h = now.getHours();
    $('#greeting').textContent = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    if (!state.session) document.title = 'QFlou · Focus garden';
  }

  // ---------- top stats ----------
  function renderStats() {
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
      var steps = Math.min(12, Math.abs(target - from));
      var i = 0;
      pill.classList.remove('is-ticking');
      void pill.offsetWidth;
      pill.classList.add('is-ticking');
      clearInterval(renderStats.iv);
      renderStats.iv = setInterval(function () {
        i += 1;
        num.textContent = Math.round(from + ((target - from) * i) / steps);
        if (i >= steps) { clearInterval(renderStats.iv); num.textContent = target; setTimeout(function () { pill.classList.remove('is-ticking'); }, 500); }
      }, 70);
    }
    // P0-2: in demo mode the header shows a clearly labelled demo streak; the real streak is kept separately.
    // FTW-001: the real streak only ever uses your real store, never the sample garden.
    var demo = state.settings.demo;
    var realSessions = state.sampleMode ? E.loadReal().sessions : state.sessions;
    var real = FT.streaks(realSessions.filter(function (x) { return !x.demo && !x.sample; }));
    var dem = FT.streaks(realSessions.filter(function (x) { return x.demo && !x.sample; }));
    var smp = FT.streaks(state.sampleMode ? state.sessions : []);
    var kind = state.sampleMode ? 'sample' : demo ? 'demo' : 'real';
    var sp = $('#streakPill');
    sp.classList.toggle('is-demo', kind !== 'real');
    $('#streakCount').textContent = kind === 'sample' ? smp.current : kind === 'demo' ? dem.current : real.current;
    $('#streakLabel').textContent = kind === 'sample' ? 'sample streak' : kind === 'demo' ? 'demo streak' : 'day streak';
    $('#streakTip').textContent = kind === 'sample'
      ? 'Sample streak: from the sample garden’s made-up sessions. Your real streak (' + plural(real.current, 'day') + ') is kept separately and comes back when you exit the sample garden.'
      : kind === 'demo'
        ? 'Demo streak: days with a completed demo-mode session. Your real streak (' + plural(real.current, 'day') + ') is kept separately and comes back when demo mode is off.'
        : 'Day streak: days in a row with at least one completed session.';
    // P0-3: the chip only fades in and out; its space is always reserved so nothing shifts.
    $('#demoBadge').classList.toggle('is-on', demo);
  }

  // ---------- journey ----------
  var ICONS = {
    completed: DROP_ICON,
    partial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C9 7 5.5 10.6 5.5 14.6A6.5 6.5 0 0 0 18.5 14.6C18.5 10.6 15 7 12 2.5Z" fill="none" stroke="#C9A200" stroke-width="1.8"/><path d="M5.6 15h12.8A6.5 6.5 0 0 1 5.6 15Z" fill="#F2C94C"/></svg>',
    incomplete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19c0-7 4-12 13-13-1 8-5 12-11 12" fill="#B9BDF3" stroke="#6A4FD0" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 20c3-4 6-7 9-9" stroke="#6A4FD0" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  };
  var STATUS_LABEL = { completed: 'Completed', partial: 'Partial', incomplete: 'Not completed' };

  function currentJourneyMode() {
    if (!JOURNEY_MODE_SWITCH) return 'real';
    var m = journeyMode || (state.sampleMode ? 'sample' : state.settings.demo ? 'demo' : 'real');
    return m === 'sample' && !state.sampleMode ? 'real' : m;
  }

  function renderJourney() {
    // Real and Demo always come from your real store; Sample only from the sample store (FTW-001).
    var realState = state.sampleMode ? E.loadReal() : state;
    var mode = currentJourneyMode();
    $('#journeySeg').hidden = !JOURNEY_MODE_SWITCH;
    $('#segSample').hidden = !state.sampleMode;
    $$('input[name="jmode"]').forEach(function (r) { r.checked = r.value === mode; });
    var real = realState.sessions.filter(function (x) { return !x.sample; });
    // Q36-01: with the switch off (Journey shows real data only), the list leaves demo sessions out too.
    var all = mode === 'sample' ? state.sessions : !JOURNEY_MODE_SWITCH ? real.filter(function (x) { return !x.demo; }) : real;
    var sessions = mode === 'sample' ? state.sessions : real.filter(function (x) { return mode === 'demo' ? x.demo : !x.demo; });
    var gardenState = mode === 'sample' ? state : realState;
    var demoCount = real.filter(function (x) { return x.demo; }).length;
    var banner = $('#demoNote');
    banner.classList.toggle('is-demo', mode !== 'real');
    banner.textContent = mode === 'sample'
      ? 'Showing the sample garden: made-up sessions for trying QFlou. They never count in your real stats or streak.'
      : mode === 'demo'
        ? 'Showing demo stats: demo sessions run at 1 min = 1 s, so their minutes and streak are kept apart from your real ones.'
        : !JOURNEY_MODE_SWITCH
          ? 'Showing your real sessions.' + (demoCount ? ' ' + plural(demoCount, 'demo-mode session') + ' (1 min = 1 s) ' + (demoCount === 1 ? 'is' : 'are') + ' left out.' : '')
          : 'Showing real stats.' + (demoCount ? ' ' + plural(demoCount, 'demo session') + ' are left out (switch to Demo to see them).' : '') + (state.sampleMode ? ' The sample garden is not included.' : '');
    var st = FT.streaks(sessions);
    var completed = sessions.filter(function (x) { return x.status === 'completed'; }).length;
    var focused = sessions.reduce(function (a, x) { return a + (x.focusedMinutes || 0); }, 0);
    var flame = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.4 1.2-4 2.6-5.2.2 1.8 1 2.9 2.2 3.4C11 8.6 11 5.4 12 2Z" fill="#E8890C"/></svg>';
    var tag = mode !== 'real' ? ' <span class="stat__tag">' + mode + '</span>' : '';
    // Q36-01: with the switch off, "Trees planted · N raindrops earned" counts real sessions only, so it matches the
    // note. Raindrops: the total minus what demo sessions earned. Trees come from one shared pot of raindrops, so the
    // real count is how many of your trees those real raindrops alone would have paid for (never more than you have).
    var treesShown = gardenState.garden.length, dropsShown = gardenState.totalDrops;
    if (!JOURNEY_MODE_SWITCH && mode === 'real') {
      var demoDrops = real.reduce(function (a, x) { return a + (x.demo ? (x.drops || 0) : 0); }, 0);
      dropsShown = Math.max(0, gardenState.totalDrops - demoDrops);
      var paid = 0, n = 0;
      while (n < gardenState.garden.length && paid + FT.costFor(n) <= dropsShown) { paid += FT.costFor(n); n += 1; }
      treesShown = n;
    }
    $('#statGrid').innerHTML = [
      ['stat--streak', flame + ' Current streak' + tag, st.current + '<small>' + (st.current === 1 ? 'day' : 'days') + '</small>'],
      ['', 'Best streak' + tag, st.best + '<small>' + (st.best === 1 ? 'day' : 'days') + '</small>'],
      ['', 'Time focused' + tag, fmtMinutes(focused).replace(/ (min|h)/g, '<small>$1</small>')],
      ['', 'Completed' + tag, completed + '<small>of ' + sessions.length + '</small>'],
      ['', 'Trees planted' + (mode === 'sample' ? tag : ''), treesShown + '<small>· ' + dropsShown + ' raindrops earned</small>'],
    ].map(function (r) { return '<div class="stat ' + r[0] + '"><p class="stat__k">' + r[1] + '</p><p class="stat__v">' + r[2] + '</p></div>'; }).join('');

    var days = [];
    for (var i = 6; i >= 0; i -= 1) {
      var d = new Date();
      d.setDate(d.getDate() - i);
      days.push({ key: FT.dayKey(d.getTime()), label: weekdayFmt.format(d), min: 0, today: i === 0 });
    }
    sessions.forEach(function (x) {
      var dd = days.find(function (y) { return y.key === FT.dayKey(x.endedAt); });
      if (dd) dd.min += x.focusedMinutes || 0;
    });
    var max = Math.max(60, Math.max.apply(null, days.map(function (x) { return x.min; })));
    var chart = $('#weekChart');
    chart.setAttribute('aria-label', (mode === 'demo' ? 'Demo minutes' : 'Minutes') + ' focused in the last 7 days: ' + days.map(function (x) { return x.label + ' ' + Math.round(x.min); }).join(', '));
    setHTML(chart, days.map(function (x, j) {
      return '<div class="bar' + (x.today ? ' is-today' : '') + '" data-css="--i:' + j + '">'
        + '<span class="bar__val">' + Math.round(x.min) + '</span>'
        + '<span class="bar__col' + (x.min ? '' : ' is-empty') + '" data-css="height:' + Math.max(3, (x.min / max) * 78) + '%"></span>'
        + '<span class="bar__day">' + x.label + '</span></div>';
    }).join(''));

    $('#historyEmpty').hidden = all.length > 0;
    $('#historyList').innerHTML = all.slice(0, 60).map(function (x) {
      var dist = (x.distractions ? ' · ' + plural(x.distractions, 'distraction') : '') + (x.pauses ? ' · ' + plural(x.pauses, 'pause') : '');
      var focusedTxt = x.status === 'completed' ? x.minutes + ' min' : Math.floor(x.focusedMinutes) + ' of ' + x.minutes + ' min';
      return '<li class="history__item">'
        + '<span class="history__icon history__icon--' + x.status + '">' + ICONS[x.status] + '</span>'
        + '<span class="history__main"><span class="history__title">' + x.minutes + '-min focus' + (x.demo ? ' <span class="demo-tag">demo</span>' : '') + (x.sample ? ' <span class="demo-tag">sample</span>' : '') + '</span>'
        + '<span class="history__meta">' + dayLabel(x.startedAt) + ', ' + timeFmt.format(x.startedAt) + ' · ' + focusedTxt + dist + '</span></span>'
        + '<span class="badge badge--' + x.status + '">' + STATUS_LABEL[x.status] + '</span>'
        + '<span class="history__drops' + (x.drops ? '' : ' is-zero') + '" aria-label="' + plural(x.drops, 'raindrop') + '">+' + x.drops + '</span>'
        + '</li>';
    }).join('');
  }

  // ---------- settings ----------
  function renderSettings() {
    var sites = state.settings.sites;
    $('#demoToggle').checked = state.settings.demo;
    $('#demoToggle').disabled = !!state.session;
    // 0.3.8: Focus and sound
    $('#fullScreenToggle').checked = !!state.settings.fullScreen;
    $('#soundToggle').checked = !!state.settings.sound;
    var lvl = state.settings.soundLevel || 'low';
    document.querySelectorAll('input[name="soundLevel"]').forEach(function (r) { r.checked = r.value === lvl; });
    var x = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    $('#siteList').innerHTML = sites.map(function (d) {
      return '<li class="site"><span class="site__dot" aria-hidden="true"></span>' + esc(d)
        + '<button class="site__remove" type="button" data-remove="' + esc(d) + '" aria-label="Remove ' + esc(d) + '">' + x + '</button></li>';
    }).join('');
    var busy = !!state.session;
    $('#sampleText').textContent = 'Shows a view-only sample garden with 5 made-up trees. Nothing is saved for it: your real garden, raindrops and journey are not changed or mixed with it.';
    $('#resetBtn').disabled = busy;
    $('#dataLockNote').hidden = !busy;
    renderStorageNotice();
  }

  // ---------- simulated pause screen ----------
  function openPause(forSite, again, fromFullscreen) {
    var site = forSite || nextSimSite();
    if (!state.session || !site) return;
    pauseSite = site;
    if (!forSite) simIndex += 1;
    fs.asked = !!fromFullscreen; // 0.3.6: opened because you left full screen
    $('#fsLeft').hidden = !fromFullscreen;
    var dlg = $('#pauseDialog');
    document.body.classList.remove('is-evaporating');
    gated = false;
    if ($('#gate')) $('#gate').hidden = true;
    if ($('#pause')) $('#pause').hidden = false;
    dlg.setAttribute('aria-labelledby', 'pauseTitle');
    $('#pauseTitle').textContent = 'Your garden is waiting.';
    $('#again').hidden = !again;
    $('#again').textContent = again ? 'Your ' + FT.CONTINUE_MINUTES + '-minute break is up.' : '';
    $('#site').textContent = site;
    $('#back').hidden = false;
    $('#continue').hidden = false;
    $('#pauseEnd').hidden = false;
    $('#back').disabled = false;
    $('#continue').disabled = false;
    $('#status').textContent = again ? site + ' is paused again.' : '';
    updatePause();
    if (!dlg.open) dlg.showModal();
    $('#back').focus();
  }
  function updatePause() {
    var s = state.session;
    if (!s) return;
    var now = Date.now();
    if (now >= s.endsAt) {
      showGate('finished');
      return;
    }
    var left = Math.max(0, FT.sessionLength(s) - FT.focusElapsed(s, now)) * s.speed;
    var reward = Math.max(1, FT.rewardFor(s.minutes) - s.distractions);
    var paused = FT.isPaused(s, now);
    // 0.3.5 (like the extension): during Pause there is no "Continue anyway"; the main button resumes focus.
    // Q36-06: in the last 2 seconds there is no "Continue anyway" either (the break would end before the site opens).
    var late = s.endsAt - now < FT.CONTINUE_MIN_LEFT_MS;
    if (!$('#continue').disabled) { $('#continue').hidden = paused || late; $('#note').hidden = paused || late; }
    $('#back').textContent = paused ? 'Resume focus' : 'Back to focus';
    $('#pauseEyebrow').textContent = paused ? 'Simulated · Focus session paused' : 'Simulated · Focus session in progress';
    $('#left').textContent = paused
      ? 'Your ' + s.minutes + '-min focus is paused (it resumes by itself in ' + FT.fmtClock(FT.pauseLeft(s, now) * s.speed) + '), with ' + FT.fmtClock(left) + ' still to go and +' + plural(reward, 'raindrop') + ' waiting.'
      : FT.fmtClock(left) + ' left in your ' + s.minutes + '-min focus, with +' + plural(reward, 'raindrop') + ' waiting.';
  }
  function closePause() {
    var leaveGate = gated;
    var dlg = $('#pauseDialog');
    if (dlg.open) dlg.close();
    gated = false;
    pauseSite = '';
    if ($('#gate')) $('#gate').hidden = true;
    if ($('#pause')) $('#pause').hidden = false;
    document.body.classList.remove('is-evaporating');
    // Only after leaving The gate is open: the garden result card can appear.
    if (leaveGate) {
      try { showResult(); } catch (err) { try { console.warn('QFlou result problem', err); } catch (e) { /* ignore */ } }
      try { showSessionBanner(); } catch (err) { try { console.warn('QFlou banner problem', err); } catch (e) { /* ignore */ } }
    }
  }

  // showGate: keep reward copy and ack rules in sync with the extension blocked.js copy.
  // Only kind === 'ended' acks the event and flushes; a natural 'finished' gate does not.
  function showGate(kind) {
    var already = gated && $('#gate') && !$('#gate').hidden;
    gated = true;
    var rec = state.sessions && state.sessions[0];
    var ev = state.lastEvent;
    $('#pause').hidden = true;
    $('#gate').hidden = false;
    $('#gateEyebrow').textContent = kind === 'finished' ? 'Session finished' : 'Session ended';
    $('#gateTitle').textContent = 'The gate is open.';
    var focusedMs = rec ? rec.focusedMinutes * FT.MS_PER_MIN : 0;
    var totalMs = rec ? rec.minutes * FT.MS_PER_MIN : 0;
    var passed = rec && rec.status !== 'incomplete';
    var lead = '';
    if (kind === 'finished' && rec && rec.status === 'completed') {
      lead = 'You focused ' + FT.fmtClock(totalMs) + ' of ' + FT.fmtClock(totalMs) + '. Your focus time is over.';
    } else if (rec) {
      lead = 'You focused ' + FT.fmtClock(focusedMs) + ' of ' + FT.fmtClock(totalMs) + '. ' +
        (passed ? 'You were past your safe point.' : 'This session didn’t reach the safe point.');
    }
    $('#gateLead').textContent = lead;
    var drops = ev ? ev.drops : (rec ? rec.drops : 0);
    var wilted = ev && ev.wiltAfter > ev.wiltBefore && !ev.seedSafe;
    var completed = kind === 'finished' && rec && rec.status === 'completed';
    var fullReward = rec && FT.rewardFor ? FT.rewardFor(rec.minutes) : '';
    var rewardLabel = completed ? '+' + drops + ' raindrops' : (drops > 0 ? '+' + drops + ' kept' : '+0 this time');
    var rewardSub = completed
      ? 'Full reward for your ' + rec.minutes + '-min focus'
      : (rec ? 'of +' + fullReward + ' if you had finished' : '');
    var rows = [
      ['Raindrops and trees you already have', 'All safe', 'is-ok'],
      ['This session’s reward', rewardLabel, (completed || drops > 0) ? 'is-kept' : ''],
      ['Your growing tree', wilted ? 'Wilted a little' : 'No wilting', wilted ? '' : 'is-ok']
    ];
    var list = $('#gateRows');
    list.textContent = '';
    rows.forEach(function (x) {
      var li = document.createElement('li');
      var a = document.createElement('span'); a.textContent = x[0];
      if (x[0] === 'This session’s reward' && rewardSub) {
        var sub = document.createElement('small');
        sub.className = 'end-rows__sub';
        sub.textContent = rewardSub;
        a.appendChild(sub);
      }
      var b = document.createElement('b'); b.textContent = x[1]; if (x[2]) b.className = x[2];
      li.appendChild(a); li.appendChild(b); list.appendChild(li);
    });
    var site = pauseSite || '';
    var url = site && FT.isSafeOpenUrl('https://' + site) ? 'https://' + site + '/' : '';
    gateRawUrl = url;
    if (site && url) {
      $('#gateChip').hidden = false;
      $('#gateMissing').hidden = true;
      $('#gateLetter').textContent = FT.displayLetter(site);
      $('#gateHost').textContent = site;
      urlExpanded = false;
      if ($('#gateCopy')) { $('#gateCopy').hidden = false; $('#gateCopy').textContent = 'Copy'; $('#gateCopy').setAttribute('aria-label', 'Copy link'); }
      paintChipUrl();
      var btn = $('#openReturn');
      btn.hidden = false;
      btn.textContent = 'Open ' + site;
      $('#gateHint').hidden = false;
      $('#gateHint').textContent = 'It’s still on your list, and will pause again in your next session. Here the site is simulated.';
    } else {
      $('#gateChip').hidden = true;
      $('#gateHint').hidden = true;
      $('#openReturn').hidden = true;
      $('#gateMissing').hidden = false;
      if ($('#gateCopy')) $('#gateCopy').hidden = true;
      if ($('#gateUrlFull')) $('#gateUrlFull').hidden = true;
      gateRawUrl = '';
    }
    $('#gateStatus').textContent = 'Session ended. The gate is open.';
    if (kind === 'ended') {
      try { E.ack(); } catch (e) { /* already seen */ }
      if (E.flush) E.flush();
      state = E.load();
    }
    var dlg = $('#pauseDialog');
    dlg.setAttribute('aria-labelledby', 'gateTitle');
    if (!dlg.open) dlg.showModal();
    if (already) return;
    keysLockedUntil = Date.now() + FT.RETURN_KEY_LOCK_MS;
    if ($('#openReturn')) $('#openReturn').disabled = true;
    if ($('#openGarden')) $('#openGarden').disabled = true;
    $('#gateTitle').focus();
    setTimeout(function () {
      if ($('#gate').hidden) return;
      if ($('#openReturn')) $('#openReturn').disabled = false;
      if ($('#openGarden')) $('#openGarden').disabled = false;
      if ($('#openReturn') && !$('#openReturn').hidden) $('#openReturn').focus();
      else if ($('#openGarden')) $('#openGarden').focus();
    }, FT.RETURN_KEY_LOCK_MS);
  }
  $('#pauseDialog').addEventListener('close', function () {
    document.body.classList.remove('is-evaporating');
    fs.asked = false;
    if ($('#siteDialog').open) return;
    var b = state.session ? $('#simBtn') : $('#startBtn');
    if (b && !b.disabled && !$('#resultDialog').open) b.focus({ preventScroll: true });
  });
  $('#pauseDialog').addEventListener('cancel', function (e) { if ($('#continue').disabled || gated) e.preventDefault(); });
  $('#simBtn').addEventListener('click', function () { openPause(); });
  // 0.3.6: "End session" on the pause screen asks first, with the same dialog as the focus card.
  $('#pauseEnd').addEventListener('click', function () {
    if (!state.session) return;
    endedFromPause = true;
    endedPauseSite = pauseSite || '';
    closePause();
    $('#giveUpText').textContent = giveUpText();
    $('#giveUpDialog').showModal();
  });
  $('#back').addEventListener('click', function () {
    var s = state.session;
    var again = fs.asked; // 0.3.6: back to full screen, from this click
    if (s && FT.isPaused(s, Date.now())) { if (!run(E.resume)) return; closePause(); if (again) enterFullscreen(); toast('Focus resumed. Your garden thanks you.'); return; }
    closePause(); if (again) enterFullscreen(); toast('Back to focus. Your garden thanks you.');
  });
  $('#continue').addEventListener('click', function () {
    var site = pauseSite;
    $('#continue').disabled = true;
    $('#back').disabled = true;
    $('#status').textContent = 'One raindrop evaporated. Your ' + FT.CONTINUE_MINUTES + '-minute break starts now. Opening ' + site + '.';
    document.body.classList.add('is-evaporating');
    if (!run(function () { return E.distraction(site); })) {
      document.body.classList.remove('is-evaporating');
      $('#continue').disabled = false;
      $('#back').disabled = false;
      return;
    }
    setTimeout(function () {
      closePause();
      if (state.session) openSite(site);
    }, reduceMotion.matches ? 50 : 900);
  });

  // ---------- simulated site (open for 5 minutes) ----------
  function windowFor(site) {
    var s = state.session;
    var now = Date.now();
    return s ? s.allowed.filter(function (a) { return a.domain === site && a.until > now; })[0] : null;
  }
  function openSite(site) {
    if (!windowFor(site)) return;
    siteOpen = site;
    $('#siteUrl').textContent = 'https://' + site;
    $('#siteDialogTitle').textContent = site;
    updateSite();
    var dlg = $('#siteDialog');
    if (!dlg.open) dlg.showModal();
    $('#siteBack').focus();
  }
  function updateSite() {
    var s = state.session;
    var w = windowFor(siteOpen);
    if (s && w) $('#siteLeft').textContent = FT.fmtClock((w.until - Date.now()) * s.speed);
  }
  function closeSite() {
    siteOpen = '';
    var dlg = $('#siteDialog');
    if (dlg.open) dlg.close();
  }
  $('#siteDialog').addEventListener('close', function () {
    siteOpen = '';
    if ($('#pauseDialog').open || $('#resultDialog').open) return;
    var b = state.session ? $('#simBtn') : $('#startBtn');
    if (b && !b.disabled) b.focus({ preventScroll: true });
  });
  $('#siteBack').addEventListener('click', function () { closeSite(); });
  $('#openSites').addEventListener('click', function (e) {
    var b = e.target.closest('[data-visit]');
    if (b) openSite(b.getAttribute('data-visit'));
  });
  $('#pauseBtn').addEventListener('click', function () {
    if ($('#pauseBtn').getAttribute('aria-disabled') === 'true') { toast('This session’s pause is already used.'); return; }
    if (run(E.pause) && !$('#resumeBtn').hidden) $('#resumeBtn').focus();
  });
  $('#resumeBtn').addEventListener('click', function () { if (run(E.resume)) $('#pauseBtn').focus(); });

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

  function resultKey(st) { return st.lastEvent ? ((st.sessions[0] && st.sessions[0].id) || '') + ':' + st.lastEvent.type : null; }
  function showResult() {
    var ev = state.lastEvent;
    var dlg = $('#resultDialog');
    if (!ev || ev.seen || dlg.open || document.hidden) return;
    if (gated) return; // stay on The gate is open until they leave the return card
    // RF4-09: another visible page may have already acked this result; re-read and skip the modal (banner follows).
    // RF5-07: this only updates `state`; the garden and banner are drawn by the next render / showSessionBanner().
    // It narrows, but does not close, the gap where two visible pages both read seen=false before either acks (U210-004).
    try {
      var live = E.load();
      if (live && live.lastEvent && live.lastEvent.seen && resultKey(live) === resultKey(state)) {
        var sampleMode = state.sampleMode;
        state = FT.normalizeState(live);
        state.sampleMode = sampleMode;
        return;
      }
    } catch (e) { /* keep the in-memory copy */ }
    if ($('#pauseDialog').open) closePause();
    if ($('#siteDialog').open) closeSite();
    if ($('#giveUpDialog').open) $('#giveUpDialog').close();
    var rec = state.sessions[0] || { focusedMinutes: 0 };
    var art = $('#resultArt');
    var facts = [];
    var list = ev.unlocked || [];
    var unlocked = list.length ? (list.find(function (u) { return u.firstOfKind; }) || list[list.length - 1]) : null;
    var nextSp = FT.currentSpecies(state);
    var toGo = FT.costFor(state.nextIndex) - Math.min(state.drops, FT.costFor(state.nextIndex));
    var focusedMin = Math.floor(rec.focusedMinutes || 0);
    var eyebrow, title, text, html;
    if (ev.type === 'completed' && unlocked) {
      var sp = FT.speciesById(unlocked.species);
      var extra = list.length > 1 ? ' Together with it, ' + plural(list.length - 1, 'more tree') + ' took root.' : '';
      eyebrow = list.length > 1 ? list.length + ' new trees planted' : unlocked.firstOfKind ? 'New species unlocked' : 'New tree planted';
      title = sp.name;
      text = sp.blurb + ' Your +' + ev.drops + ' raindrops helped it bloom, and it’s now planted in your garden.' + extra;
      html = '<div class="unlock"><div class="halo"></div>'
        + FT.treeSVG(sp.id, { stage: 0, className: 'stage-svg s0' }) + FT.treeSVG(sp.id, { stage: 1, className: 'stage-svg s1' })
        + FT.treeSVG(sp.id, { stage: 2, className: 'stage-svg s2' }) + FT.treeSVG(sp.id, { stage: 4, className: 'stage-svg s4' }) + burst() + '</div>';
      facts.push('+' + plural(ev.drops, 'raindrop'), plural(state.garden.length, 'tree') + ' in your garden');
    } else if (ev.type === 'completed') {
      eyebrow = 'Congrats! Session complete';
      title = '+' + ev.drops + ' ' + (ev.drops === 1 ? 'raindrop' : 'raindrops');
      text = ev.wiltBefore > 0
        ? 'Your ' + nextSp.name + ' drank it all up and has fully recovered.'
        : 'Your ' + nextSp.name + ' drank it all up. ' + toGo + ' more to go.';
      html = dropsArt(ev.drops);
      facts.push(ev.minutes + ' min focused');
    } else if (ev.type === 'partial' && ev.drops === 0) {
      // FTW-003: distractions used up the whole partial reward; say so and don't draw a drop.
      eyebrow = 'Ended early · Partial';
      title = 'You almost made it';
      text = 'You focused ' + focusedMin + ' of ' + ev.minutes + ' minutes, past 2/3 of the session. The partial reward was +' + FT.partialRewardFor(ev.minutes) + ', but each “Continue anyway” took 1 raindrop, so this session earned 0 raindrops. Your tree didn’t wilt, and it’s logged as partial (not completed).';
      html = '';
    } else if (ev.type === 'partial') {
      eyebrow = 'Ended early · Partial';
      title = 'You almost made it: +' + ev.drops + ' ' + (ev.drops === 1 ? 'raindrop' : 'raindrops');
      text = 'You focused ' + focusedMin + ' of ' + ev.minutes + ' minutes, past 2/3 of the session, so you keep a partial reward (half the reward, minus 1 raindrop per “Continue anyway”). It’s logged as partial (not completed) and doesn’t count toward your streak.';
      html = dropsArt(ev.drops);
    } else {
      eyebrow = 'Not completed';
      title = 'Sometimes it’s okay to give up.';
      text = 'You ended after ' + focusedMin + ' of ' + ev.minutes + ' minutes, so this session earned no raindrops and your ' + nextSp.name + ' wilted a little. It will recover after your next completed session. Your ' + plural(state.drops, 'raindrop') + ' and ' + plural(state.garden.length, 'tree') + ' are safe.';
      var stage = FT.stageFor(Math.min(state.drops, FT.costFor(state.nextIndex)) / FT.costFor(state.nextIndex));
      html = '<div class="growing wilt-art wilt-' + state.wilt + '">' + FT.treeSVG(nextSp.id, { stage: Math.max(1, stage) }) + '</div>';
      facts.push('Logged as not completed', 'Banked raindrops kept');
    }
    if (ev.distractions) {
      var full = ev.type === 'completed' ? FT.rewardFor(ev.minutes) : ev.type === 'partial' ? FT.partialRewardFor(ev.minutes) : 0;
      var lost = Math.max(0, full - ev.drops);
      facts.push(lost > 0 ? plural(lost, 'raindrop') + ' evaporated (' + plural(ev.distractions, 'distraction') + ')' : plural(ev.distractions, 'distraction'));
    }
    setHTML(art, html);
    $('#resultEyebrow').textContent = eyebrow;
    $('#resultTitle').textContent = title;
    $('#resultText').textContent = text;
    $('#resultFacts').innerHTML = facts.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('');
    $('#resultOk').textContent = unlocked ? 'Plant it in my garden' : 'Back to my garden';
    $('#timerStatus').textContent = '';
    resultShownKey = resultKey(state);
    plantAnimKey = resultShownKey;
    dlg.showModal();
    try { state = E.ack() || state; } catch (e) { /* already seen */ }
    // is-new is tied to plantAnimKey so a later redraw keeps it while CONGRATS is open (RF4-01).
    renderedGardenKey = '';
    renderGarden();
  }

  $('#resultDialog').addEventListener('close', function () {
    // 0.3.8: closing the result yourself ("Back to my garden", Esc) means this tab has seen it: the completed
    // banner is not shown again here (same as pressing its ×). Closed by a sync from another tab: unchanged.
    if (!closingFromSync && resultShownKey && !$('#resultDialog').open) {
      bannerDismissedKey = resultShownKey;
      try { sessionStorage.setItem('flowtab-banner', bannerDismissedKey); } catch (e) {}
    }
    if (!$('#resultDialog').open) resultShownKey = null;
    if (!document.getElementById('resultDialog').open) plantAnimKey = null; // RF5-05
    if (closingFromSync) { closingFromSync = false; try { showSessionBanner(); } catch (e) {} return; }
    run(E.ack);
    try { showSessionBanner(); } catch (err) { try { console.warn('QFlou banner problem', err); } catch (e) { /* ignore */ } }
    // P0-1b: hand focus straight back to the chosen duration so the next click/keypress lands.
    var r = document.querySelector('input[name="duration"]:checked');
    if (r && !$('#view-garden').hidden && !state.session) r.focus({ preventScroll: true });
  });
  $('#resultOk').addEventListener('click', function () { $('#resultDialog').close(); });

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
  // showSessionBanner: keep the completed-banner branch in sync with the extension app.js copy (RF4-07).
  function showSessionBanner() {
    var el = $('#sessionBanner');
    if (!el) return;
    var ev = state.lastEvent;
    var rec = state.sessions && state.sessions[0];
    var key = resultKey(state);
    var dlg = $('#resultDialog');
    var same = !el.hidden && bannerArmedKey === key; // already showing this result: keep its countdown
    // While The gate is open the card covers the garden; closePause() draws the banner when they leave it.
    if ((dlg && dlg.open) || gated || !ev || !ev.seen || resultShownKey === key || bannerDismissedKey === key) {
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

  // paintChipUrl / copyRawUrl: keep in sync with the extension blocked.js copies. The URL line
  // always stays at most two lines (fitTwoLines); the dashed box holds the full display href.
  function paintChipUrl() {
    var el = $('#gateUrl');
    var box = $('#gateUrlFull');
    var raw = gateRawUrl;
    if (!el || !raw) return;
    var path = FT.displayPath ? FT.displayPath(raw) : raw;
    var href = FT.displayHref ? FT.displayHref(raw) : raw;
    var tip = href === raw ? href : (href + '\n' + raw);
    el.setAttribute('title', tip);
    el.setAttribute('aria-expanded', urlExpanded ? 'true' : 'false');
    if (box) {
      if (urlExpanded) { box.hidden = false; box.textContent = href; }
      else box.hidden = true;
    }
    if (FT.fitTwoLines) FT.fitTwoLines(el, path);
    else el.textContent = path;
  }
  function copyRawUrl() {
    var raw = gateRawUrl;
    if (!raw) return;
    var btn = $('#gateCopy');
    var done = function (ok) {
      if (!btn) return;
      btn.textContent = ok ? 'Copied' : 'Copy';
      btn.setAttribute('aria-label', ok ? 'Copied' : 'Copy link');
      if (ok) setTimeout(function () {
        if (btn.textContent === 'Copied') { btn.textContent = 'Copy'; btn.setAttribute('aria-label', 'Copy link'); }
      }, 1600);
    };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = raw;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        done(!!ok);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(raw).then(function () { done(true); }, fallback);
    } else fallback();
  }
  if ($('#gateUrl')) {
    $('#gateUrl').addEventListener('click', function (e) {
      e.preventDefault();
      urlExpanded = !urlExpanded;
      paintChipUrl();
    });
  }
  if ($('#gateCopy')) {
    $('#gateCopy').addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      copyRawUrl();
    });
  }
  window.addEventListener('resize', function () { if ($('#gate') && !$('#gate').hidden) paintChipUrl(); });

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
    if (g) go(g.dataset.goto, true);
    var link = e.target.closest('[data-view-link]');
    if (link) { e.preventDefault(); go('garden'); }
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
  $('#startBtn').addEventListener('click', function () {
    var btn = $('#startBtn');
    btn.disabled = true;
    var ok = run(function () { return E.start(selectedMinutes()); });
    btn.disabled = false;
    if (ok) {
      $('#giveUpBtn').focus();
      if (state.settings.fullScreen) enterFullscreen(); // 0.3.8: optional (Settings), off by default
      if (state.settings.sound) unlockAudio(); // a click: the browser lets this page play the end sound later
    }
  });

  // ---------- 0.3.6: full-screen focus (as in the extension) ----------
  // Start asks for full screen from the click itself (no permission). Leaving full screen during the session shows
  // the same pause screen as "Simulate a distraction"; leaving costs nothing by itself, only "Continue anyway" does.
  // When the session ends, the page leaves full screen on its own.
  var fs = { mine: false, leaving: false, asked: false };
  function enterFullscreen() {
    var el = document.documentElement;
    if (!document.fullscreenEnabled || !el.requestFullscreen || document.fullscreenElement) return;
    try {
      el.requestFullscreen({ navigationUI: 'hide' }).then(function () {
        fs.mine = true;
        if (!state.session) leaveFullscreen();
      }, function () {
        fs.mine = false;
        if (state.session) toast('Full screen isn’t available here. Your session runs as usual.');
      });
    } catch (e) { fs.mine = false; }
  }
  function leaveFullscreen() {
    if (!document.fullscreenElement || !fs.mine) return;
    fs.leaving = true;
    document.exitFullscreen().catch(function () { fs.leaving = false; });
  }
  document.addEventListener('fullscreenchange', function () {
    if (document.fullscreenElement) return;
    var wasMine = fs.mine, programmatic = fs.leaving;
    fs.mine = false; fs.leaving = false;
    if (!wasMine || programmatic || !state.session) return;
    if ($('#giveUpDialog').open || $('#resultDialog').open || $('#pauseDialog').open || $('#siteDialog').open) return;
    openPause(undefined, false, true);
  });
  $('#streakPill').addEventListener('click', function () { $('#streakPill').classList.toggle('show-tip'); });
  $('#streakPill').addEventListener('blur', function () { $('#streakPill').classList.remove('show-tip'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('#streakPill').classList.remove('show-tip'); });

  // FTW-012: the text is recomputed every tick while the dialog is open, so it always matches what "End session" will do.
  function giveUpText() {
    var s = state.session;
    if (!s) return '';
    var now = Math.max(s.startedAt, Date.now()); // FTW-004: a clock that went backwards counts as "just started"
    var total = FT.sessionLength(s);
    var doneMs = FT.focusElapsed(s, now); // round 2: paused time doesn't count
    var frac = doneMs / total;
    var done = Math.max(0, Math.floor(s.minutes * Math.min(1, frac)));
    var partial = Math.max(0, FT.partialRewardFor(s.minutes) - s.distractions);
    var toMark = (total * FT.PARTIAL_THRESHOLD - doneMs) * s.speed;
    var pausedNote = FT.isPaused(s, now) ? ' (your pause doesn’t count)' : '';
    if (now >= s.endsAt) return 'Your time is already up, so this session counts as completed with the full reward.';
    if (frac >= FT.PARTIAL_THRESHOLD) {
      return partial > 0
        ? 'You’re past 2/3 of this session, so ending now keeps a partial reward of +' + partial + ' ' + (partial === 1 ? 'raindrop' : 'raindrops') + '. It will be logged as partial, not completed, and won’t count toward your streak.'
        : 'You’re past 2/3 of this session, but your “Continue anyway” choices used up the partial reward, so ending now earns 0 raindrops. Your tree won’t wilt, and it will be logged as partial, not completed.';
    }
    return 'You’re ' + done + ' of ' + s.minutes + ' ' + (s.minutes === 1 ? 'minute' : 'minutes') + ' in' + pausedNote + '. Ending now counts as not completed: no raindrops from this session and your growing tree wilts a little (it recovers after your next completed session). Raindrops you already have and your garden stay safe. Focus ' + fmtLeft(toMark) + ' longer to keep a partial reward.';
  }
  $('#giveUpBtn').addEventListener('click', function () {
    if (!state.session) return;
    $('#giveUpText').textContent = giveUpText();
    $('#giveUpDialog').showModal();
  });
  $('#keepGoing').addEventListener('click', function () { endedFromPause = false; endedPauseSite = ''; $('#giveUpDialog').close(); });
  $('#confirmGiveUp').addEventListener('click', function () {
    $('#giveUpDialog').close();
    var fromPause = endedFromPause;
    var site = endedPauseSite;
    endedFromPause = false;
    endedPauseSite = '';
    if (fromPause) { gated = true; pauseSite = site; }
    run(E.giveup);
    if (fromPause) showGate('ended');
  });
  function withdrawOpenReturn() {
    pauseSite = '';
    if ($('#gateChip')) $('#gateChip').hidden = true;
    if ($('#gateCopy')) $('#gateCopy').hidden = true;
    if ($('#gateUrlFull')) $('#gateUrlFull').hidden = true;
    if ($('#gateHint')) $('#gateHint').hidden = true;
    if ($('#openReturn')) { $('#openReturn').hidden = true; $('#openReturn').disabled = true; }
    if ($('#gateMissing')) {
      $('#gateMissing').hidden = false;
      $('#gateMissing').textContent = 'This site is no longer on your list. You can go to your garden instead.';
    }
    if ($('#gateStatus')) $('#gateStatus').textContent = 'This site is no longer on your list.';
    if ($('#openGarden')) {
      $('#openGarden').disabled = Date.now() < keysLockedUntil;
      if (Date.now() >= keysLockedUntil) $('#openGarden').focus();
    }
  }
  function openFailedGate() {
    if ($('#gateStatus')) $('#gateStatus').textContent = "Couldn't open the site yet. Try again.";
    if ($('#openReturn')) $('#openReturn').disabled = false;
  }
  $('#openReturn').addEventListener('click', function () {
    if (Date.now() < keysLockedUntil) return;
    var sites, site, url;
    try {
      sites = ((FT.engine.load().settings) || {}).sites || [];
    } catch (e) {
      openFailedGate();
      return;
    }
    site = pauseSite;
    url = site ? ('https://' + site + '/') : '';
    if (!site || !FT.returnUrl(url, sites)) { withdrawOpenReturn(); return; }
    closePause();
    openSite(site);
  });
  $('#openGarden').addEventListener('click', function () {
    if (Date.now() < keysLockedUntil) return;
    closePause();
  });
  document.addEventListener('keydown', function (e) {
    if (!$('#gate') || $('#gate').hidden) return;
    if ((e.key === 'Enter' || e.key === ' ') && Date.now() < keysLockedUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  $$('input[name="jmode"]').forEach(function (r) {
    r.addEventListener('change', function () { if (r.checked) { journeyMode = r.value; renderJourney(); } });
  });
  $('#demoToggle').addEventListener('change', function (e) {
    var on = e.target.checked;
    journeyMode = null; // follow the mode again
    if (run(function () { return E.settings({ demo: on }); })) toast(on ? 'Demo mode on: 1 focus minute = 1 second' : 'Demo mode off');
  });
  $('#siteForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var input = $('#siteInput');
    var domain = FT.normalizeDomain(input.value);
    var err = $('#siteError');
    if (!domain) {
      var host = input.value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '');
      err.textContent = FT.isPublicSuffix(host)
        ? host + ' is shared by many sites. Add the specific site instead, e.g. bbc.' + host
        : 'Enter a site like youtube.com';
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    if (state.settings.sites.indexOf(domain) >= 0) { err.textContent = domain + ' is already on the list'; return; }
    err.textContent = '';
    input.removeAttribute('aria-invalid');
    if (run(function () { return E.settings({ sites: state.settings.sites.concat([domain]) }); })) {
      input.value = '';
      toast(domain + ' added');
    }
  });
  $('#siteList').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-remove]');
    if (!btn) return;
    var d = btn.dataset.remove;
    if (run(function () { return E.settings({ sites: state.settings.sites.filter(function (x) { return x !== d; }) }); })) {
      toast(d + ' removed');
      $('#siteInput').focus();
    }
  });
  // 0.3.6: the sample garden is view only. Opening or leaving it reads and writes nothing in storage.
  function showSample(on) {
    sampleView = on ? FT.sampleGarden(Date.now()) : null;
    document.body.classList.toggle('is-sample', !!on);
    $('#sampleBanner').hidden = !on;
    renderGarden();
    if (on) $('#sampleBack').focus(); else $('#sampleBtn').focus();
  }
  $('#sampleBtn').addEventListener('click', function () { showSample(true); });
  $('#seedBtn').addEventListener('click', function () { go('garden'); showSample(true); });
  $('#sampleBack').addEventListener('click', function () { showSample(false); });
  // 0.3.6: click (or tap) a tree to pin its name and planting date; click again, elsewhere, or press Esc to hide.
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
  $('#resetBtn').addEventListener('click', function () { $('#resetDialog').showModal(); });
  $('#cancelReset').addEventListener('click', function () { $('#resetDialog').close(); });
  $('#confirmReset').addEventListener('click', function () {
    $('#resetDialog').close();
    journeyMode = null;
    shownDrops = null;
    try { sessionStorage.removeItem('flowtab-banner'); } catch (e) {}
    if (run(E.deleteAll)) toast('All QFlou data deleted from this browser');
  });


  // ---------- 0.3.8: Settings · Focus and sound ----------
  $('#fullScreenToggle').addEventListener('change', function (e) {
    var on = e.target.checked;
    // Takes effect from the next Start; a session already running is not changed.
    if (run(function () { return E.settings({ fullScreen: on }); })) toast(on ? 'Full screen on Start: on. It applies from your next session.' : 'Full screen on Start: off');
  });
  $('#soundToggle').addEventListener('change', function (e) {
    var on = e.target.checked;
    if (on) unlockAudio();
    run(function () { return E.settings({ sound: on }); });
  });
  document.querySelectorAll('input[name="soundLevel"]').forEach(function (r) {
    r.addEventListener('change', function () { if (r.checked) run(function () { return E.settings({ soundLevel: r.value }); }); });
  });
  $('#soundPreview').addEventListener('click', function () { playDrop(state.settings.soundLevel || 'low'); });

  // ---------- 0.3.8: the water-drop sound (made here with Web Audio; no sound file) ----------
  // One sine tone gliding from about 900 Hz down to about 420 Hz, 0.35 s, 15 ms fade in and out. The loudest level
  // peaks at about -18 dBFS. It plays once, in this page, when a session is completed while the page is open.
  var SOUND_PEAK = { low: 0.063, medium: 0.089, high: 0.126 }; // -24 / -21 / -18 dBFS
  var SOUND_LATE_MS = 60000; // found more than a minute after the end (page closed, computer asleep): no sound
  var audioCtx = null;
  function getAudio() {
    var AC = window.AudioContext || window.webkitAudioContext;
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
  var PAGE_OPENED = Date.now();
  var soundTried = {};
  function maybePlayDone() {
    if (!state.settings.sound || state.sampleMode) return;
    var ev = state.lastEvent, rec = state.sessions && state.sessions[0];
    if (!ev || ev.type !== 'completed' || !rec || rec.status !== 'completed' || soundTried[rec.id]) return;
    var end = rec.endedAt || 0;
    if (end < PAGE_OPENED - 1000 || Date.now() - end > SOUND_LATE_MS) return; // page opened later, or found late
    soundTried[rec.id] = true;
    playDrop(state.settings.soundLevel || 'low');
  }

  // ---------- boot ----------
  setHTML($('#island'), FT.islandSVG());
  $('#dropIcon').innerHTML = DROP_ICON;
  buildRain();
  clock();
  setInterval(clock, 1000);
  setInterval(tick, 200);
  showView(location.hash.slice(1) || 'garden');
  apply(E.reconcile()); // a session that ended while the page was closed is settled (and celebrated) now
})();
