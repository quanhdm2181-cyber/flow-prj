// QFlou (web): storage + session engine. Replaces the extension's service worker.
// Data lives in localStorage only. If storage is unavailable (private mode, blocked storage, quota)
// the app keeps running in memory and tells the user. No network, no cookies.
(function () {
  'use strict';
  var FT = window.FT;
  var KEY = FT.STORAGE_KEY;            // your real garden
  var SAMPLE_KEY = FT.STORAGE_KEY + '-sample'; // 0.3.5 and older kept a sample garden here; 0.3.6 removes it on load (and in Delete all data)

  var status = { persistent: false, reason: '', corrupt: false };
  var memory = {}; // in-memory copies per key (the only copies when storage is unavailable)

  function storage() {
    try { return window.localStorage; } catch (e) { return null; }
  }
  (function probe() {
    var ls = storage();
    if (!ls) { status.reason = 'unavailable'; return; }
    try {
      var k = '__flowtab_probe__';
      ls.setItem(k, '1');
      ls.removeItem(k);
      status.persistent = true;
    } catch (e) {
      status.reason = 'unavailable';
    }
  })();

  function readRaw(key) {
    if (!status.persistent) return memory[key] === undefined ? null : memory[key];
    var text;
    try { text = storage().getItem(key); } catch (e) { status.persistent = false; status.reason = 'unavailable'; return memory[key] || null; }
    if (text === null) return null;
    try {
      return JSON.parse(text);
    } catch (e) {
      status.corrupt = true; // unreadable JSON: start fresh, never crash
      return null;
    }
  }
  function writeRaw(key, value) {
    memory[key] = JSON.parse(JSON.stringify(value));
    if (!status.persistent) return;
    try {
      storage().setItem(key, JSON.stringify(value));
    } catch (e) {
      status.persistent = false; // quota exceeded or storage revoked: keep going in memory
      status.reason = 'write-failed';
    }
  }
  function removeRaw(key) {
    delete memory[key];
    var ls = storage();
    if (ls) { try { ls.removeItem(key); } catch (e) { /* storage unavailable: memory is already cleared */ } }
  }
  function loadReal() { return FT.normalizeState(readRaw(KEY)); }

  /** 0.3.6: always your own garden. The sample garden is now a view-only picture built in memory by the page
      (FT.sampleGarden); it is never stored, so nothing here reads or writes a sample store any more. A sample
      store left by 0.3.5 or older (SAMPLE_KEY) is never read; it is removed on load. */
  function load() {
    var real = loadReal();
    real.sampleMode = false;
    return real;
  }

  function save(state) {
    var copy = Object.assign({}, state);
    delete copy.sampleMode;
    writeRaw(KEY, copy);
  }

  /** FTW2-004: the device clock went back to before the moment Pause was pressed. We can't tell how
      long the pause really lasted, so it is undone and given back: the session is exactly as if Pause had
      never been pressed (the FTW-004 rule then applies), and Pause can be used again. Nothing is gained. */
  function undoPauseIfClockWentBack(st) {
    var s = st.session;
    if (!s || !FT.clockBeforePause(s, Date.now())) return false;
    s.endsAt -= s.pausedMs;
    s.pausedMs = 0;
    s.pausedAt = null;
    s.pauseUntil = null;
    s.pauses = 0;
    s.allowed.forEach(function (a) { a.until = Math.min(a.until, s.endsAt); });
    return true;
  }

  function mutate(fn) {
    var st = load();
    undoPauseIfClockWentBack(st);
    fn(st);
    save(st);
    return load();
  }

  // ---------- rewards ----------
  function plantWhileAffordable(state, unlocked, rng) {
    while (state.drops >= FT.costFor(state.nextIndex)) {
      var species = FT.currentSpecies(state).id;
      var firstOfKind = !state.garden.some(function (t) { return t.species === species; });
      state.drops -= FT.costFor(state.nextIndex);
      state.garden.push({ species: species, plantedAt: Date.now() });
      state.nextIndex += 1;
      state.wilt = 0;
      state.nextSpecies = FT.pickNextSpecies(state.garden, species, rng).id; // 0.3.8: the next tree is random
      unlocked.push({ species: species, firstOfKind: firstOfKind });
    }
  }

  /**
   * Close the active session.
   * - completed: full reward (minus 1 drop per "continue anyway", never below 1), heals the wilted tree.
   * - ended after >= 2/3 of the time: "partial", half reward, no wilting.
   * - ended earlier: "incomplete", no drops from this session and the growing tree wilts one level.
   * Banked drops and planted trees are never taken away.
   */
  function finish(state, reason, rng) {
    var s = state.session;
    if (!s) return null;
    var now = Date.now();
    // FTW-004: if the clock went backwards, treat it as "just started" (never negative minutes).
    var endedAt = reason === 'completed' ? s.endsAt : Math.min(s.endsAt, Math.max(s.startedAt, now));
    // Round 2: only focused time counts; a pause (running or finished) is left out.
    var fraction = reason === 'completed' ? 1 : Math.min(1, Math.max(0, FT.focusFraction(s, endedAt)));
    var status_ = 'incomplete';
    var drops = 0;
    if (reason === 'completed') {
      status_ = 'completed';
      drops = Math.max(1, FT.rewardFor(s.minutes) - s.distractions);
    } else if (fraction >= FT.PARTIAL_THRESHOLD) {
      status_ = 'partial';
      drops = Math.max(0, FT.partialRewardFor(s.minutes) - s.distractions);
    }
    var wiltBefore = state.wilt;
    if (status_ === 'completed') state.wilt = 0;
    if (status_ === 'incomplete') state.wilt = Math.min(FT.MAX_WILT, state.wilt + 1);
    state.drops += drops;
    state.totalDrops += drops;
    var unlocked = [];
    plantWhileAffordable(state, unlocked, rng);
    var record = {
      id: s.id, minutes: s.minutes,
      focusedMinutes: Math.round(s.minutes * fraction * 10) / 10,
      startedAt: s.startedAt, endedAt: endedAt, status: status_, drops: drops,
      distractions: s.distractions, demo: s.demo, sample: !!s.sample, pauses: s.pauses || 0,
    };
    state.sessions = [record].concat(state.sessions).slice(0, FT.HISTORY_LIMIT);
    state.session = null;
    state.lastEvent = {
      type: status_, drops: drops, unlocked: unlocked, wiltBefore: wiltBefore, wiltAfter: state.wilt,
      minutes: s.minutes, distractions: s.distractions, at: now, seen: false,
    };
    return record;
  }

  // 0.3.6: 0.3.5 and older kept a sample garden in its own key. On load, remove that one old key (only if it
  // is there). Your real data (KEY) and anything else in this browser's storage are never touched.
  var LEGACY_KEYS = [SAMPLE_KEY];
  (function dropLegacy() {
    var ls = storage();
    if (!ls || !status.persistent) return;
    LEGACY_KEYS.forEach(function (k) {
      try { if (ls.getItem(k) !== null) ls.removeItem(k); } catch (e) { /* storage unavailable: nothing to clean */ }
    });
  })();

  var BUSY = 'Finish or end your focus session first.';

  var api = {
    status: status,
    load: load,
    loadReal: loadReal,
    KEYS: [KEY, SAMPLE_KEY],
    /** Settle a session whose end time has passed (also when the page was closed). Writes only if needed. */
    reconcile: function () {
      var st = load();
      if (st.session && FT.clockBeforePause(st.session, Date.now())) return mutate(function () {});
      if (st.session && Date.now() >= st.session.endsAt) {
        return mutate(function (x) { if (x.session && Date.now() >= x.session.endsAt) finish(x, 'completed'); });
      }
      return st;
    },
    start: function (minutes) {
      return mutate(function (st) {
        if (st.session) return;
        var rng = Math.random;
        // 0.3.8: a brand-new (or fully planted) garden gets its first random species when the first session starts.
        // An older save with raindrops already in the tree keeps the species it was growing (FT.currentSpecies).
        if (!st.nextSpecies && st.drops === 0) {
          st.nextSpecies = FT.pickNextSpecies(st.garden, st.garden.length ? st.garden[st.garden.length - 1].species : null, rng).id;
        }
        var m = FT.DURATIONS.indexOf(minutes) >= 0 ? minutes : st.settings.lastMinutes;
        var speed = st.settings.demo ? FT.DEMO_SPEED : 1;
        var startedAt = Date.now();
        st.settings.lastMinutes = m;
        st.session = {
          id: 's-' + startedAt, minutes: m, speed: speed, demo: st.settings.demo, sample: !!st.sampleMode,
          startedAt: startedAt, endsAt: startedAt + (m * 60000) / speed,
          distractions: 0, allowed: [], pausedMs: 0, pausedAt: null, pauseUntil: null, pauses: 0,
        };
        st.lastEvent = null;
      });
    },
    giveup: function () {
      return mutate(function (st) {
        if (!st.session) return;
        finish(st, Date.now() >= st.session.endsAt ? 'completed' : 'gaveup');
      });
    },
    /** Simulated "Continue anyway" (0.3.5, like the extension): starts ONE shared 5-minute break for all
        listed sites, then they are paused again. Fixed cost: 1 raindrop per press, never escalating.
        During a break every listed site is open and pressing again costs nothing (the site is just
        added to the list shown, with the same end time). Not during a pause: resume first. */
    distraction: function (site) {
      return mutate(function (st) {
        var s = st.session;
        var now = Date.now();
        if (!s || now >= s.endsAt) return;
        var d = FT.normalizeDomain(site);
        if (!d || st.settings.sites.indexOf(d) < 0) throw new Error('Not a site on your list.');
        if (FT.isPaused(s, now)) throw new Error('Your timer is on hold. Resume focus first.');
        // Q36-06: too close to the end, the break would expire before the site opens: no charge, no break.
        if (s.endsAt - now < FT.CONTINUE_MIN_LEFT_MS) throw new Error('Your focus ends in a moment. No raindrop taken.');
        var open = s.allowed.filter(function (a) { return a.until > now; });
        if (open.length) {
          if (!open.some(function (a) { return a.domain === d; })) open.push({ domain: d, until: open[0].until });
          s.allowed = open;
          return;
        }
        s.allowed = [{ domain: d, until: Math.min(s.endsAt, now + FT.continueLength(s)) }];
        s.distractions += FT.CONTINUE_COST;
      });
    },
    /** Pause 5 min: once per session; the end time moves back by the pause, so paused time doesn't count. */
    pause: function () {
      return mutate(function (st) {
        var s = st.session;
        var now = Date.now();
        if (!s || now >= s.endsAt || FT.isPaused(s, now)) return;
        if (s.pauses >= FT.MAX_PAUSES) throw new Error('This session’s pause is already used.');
        if (FT.openWindows(s, now).length) throw new Error('Your 5-minute break is running. You can pause once it ends.');
        // FTW2-005: with the clock behind the session start, the timer is already holding at the start,
        // and a pause stamped before the start couldn't be kept. Nothing is used up.
        if (now < s.startedAt) throw new Error('Your device clock moved back, so the timer is already holding. Pause is free to use once the clock catches up.');
        var len = FT.pauseLength(s);
        s.pausedAt = now;
        s.pauseUntil = now + len;
        s.pausedMs += len;
        s.endsAt += len;
        s.pauses += 1;
      });
    },
    /** Resume early: only the time actually paused is left out. */
    resume: function () {
      return mutate(function (st) {
        var s = st.session;
        var now = Date.now();
        if (!s || !FT.isPaused(s, now)) return;
        var rest = s.pauseUntil - now;
        s.pauseUntil = now;
        s.pausedMs -= rest;
        s.endsAt -= rest;
      });
    },
    ack: function () {
      return mutate(function (st) { if (st.lastEvent) st.lastEvent.seen = true; });
    },
    settings: function (patch) {
      return mutate(function (st) {
        var next = Object.assign({}, st.settings);
        if (typeof patch.demo === 'boolean' && !st.session) next.demo = patch.demo;
        if (FT.DURATIONS.indexOf(patch.lastMinutes) >= 0) next.lastMinutes = patch.lastMinutes;
        if (typeof patch.fullScreen === 'boolean') next.fullScreen = patch.fullScreen; // 0.3.8
        if (typeof patch.sound === 'boolean') next.sound = patch.sound;
        if (['low', 'medium', 'high'].indexOf(patch.soundLevel) >= 0) next.soundLevel = patch.soundLevel;
        if (Array.isArray(patch.sites)) {
          var seen = {};
          next.sites = patch.sites.map(FT.normalizeDomain).filter(function (d) {
            if (!d || seen[d]) return false; seen[d] = true; return true;
          }).slice(0, 100);
        }
        st.settings = next;
      });
    },
    /** FTW-001: open the sample garden in its own store. Your real garden is not touched. */
    /** Delete everything QFlou stored in this browser (real and sample). Nothing is written back afterwards. */
    deleteAll: function () {
      var st = load();
      if (st.session) throw new Error(BUSY);
      if (st.sampleMode && loadReal().session) throw new Error(BUSY);
      removeRaw(KEY);
      removeRaw(SAMPLE_KEY);
      memory = {};
      status.corrupt = false;
      var d = FT.defaultState();
      d.sampleMode = false;
      return d;
    },
    BUSY: BUSY,
  };

  FT.engine = api;
})();
