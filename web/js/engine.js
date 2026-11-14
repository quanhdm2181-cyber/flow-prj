// Flow Tab (web): storage + session engine. Replaces the extension's service worker.
// Data lives in localStorage only. If storage is unavailable (private mode, blocked storage, quota)
// the app keeps running in memory and tells the user. No network, no cookies.
(function () {
  'use strict';
  var FT = window.FT;
  var KEY = FT.STORAGE_KEY;            // your real garden
  var SAMPLE_KEY = FT.STORAGE_KEY + '-sample'; // FTW-001: the sample garden lives in its own key, never in KEY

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
  function sampleActive() {
    var raw = readRaw(SAMPLE_KEY);
    return !!(raw && typeof raw === 'object' && !Array.isArray(raw));
  }

  function loadReal() { return FT.normalizeState(readRaw(KEY)); }

  /** The garden you're looking at: the sample garden while it's open, otherwise your real one.
      Settings (sites, demo mode, chosen duration) always come from, and are saved to, the real store. */
  function load() {
    var real = loadReal();
    if (!sampleActive()) { real.sampleMode = false; return real; }
    var s = FT.normalizeState(readRaw(SAMPLE_KEY));
    s.settings = real.settings;
    s.sampleMode = true;
    return s;
  }

  function save(state) {
    var sample = !!state.sampleMode;
    var copy = Object.assign({}, state);
    delete copy.sampleMode;
    if (!sample) { writeRaw(KEY, copy); return; }
    var real = loadReal();
    if (JSON.stringify(real.settings) !== JSON.stringify(copy.settings)) {
      real.settings = copy.settings;
      writeRaw(KEY, real);
    }
    delete copy.settings;
    writeRaw(SAMPLE_KEY, copy);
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
  function plantWhileAffordable(state, unlocked) {
    while (state.drops >= FT.costFor(state.nextIndex)) {
      var species = FT.speciesFor(state.nextIndex).id;
      var firstOfKind = !state.garden.some(function (t) { return t.species === species; });
      state.drops -= FT.costFor(state.nextIndex);
      state.garden.push({ species: species, plantedAt: Date.now() });
      state.nextIndex += 1;
      state.wilt = 0;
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
  function finish(state, reason) {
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
    plantWhileAffordable(state, unlocked);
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
    /** Simulated "Continue anyway": opens only this site for 5 minutes, then it's paused again.
        Fixed cost: 1 raindrop per press, never escalating. Pressing again while it's open costs nothing. */
    distraction: function (site) {
      return mutate(function (st) {
        var s = st.session;
        var now = Date.now();
        if (!s || now >= s.endsAt) return;
        var d = FT.normalizeDomain(site);
        if (!d || st.settings.sites.indexOf(d) < 0) throw new Error('Not a site on your list.');
        if (s.allowed.some(function (a) { return a.domain === d && a.until > now; })) return;
        s.allowed = s.allowed.filter(function (a) { return a.domain !== d && a.until > now; });
        s.allowed.push({ domain: d, until: Math.min(s.endsAt, now + FT.continueLength(s)) });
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
    seed: function () {
      var cur = load();
      if (cur.session) throw new Error(BUSY);
      var real = loadReal();
      var sample = seedState(real);
      delete sample.settings;
      writeRaw(SAMPLE_KEY, sample);
      return load();
    },
    /** Leave the sample garden: deletes only the sample store, your real data is untouched. */
    exitSample: function () {
      var cur = load();
      if (cur.sampleMode && cur.session) throw new Error(BUSY);
      removeRaw(SAMPLE_KEY);
      return load();
    },
    /** Delete everything Flow Tab stored in this browser (real and sample). Nothing is written back afterwards. */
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

  // ---------- demo data ----------
  function seedState(current) {
    var st = FT.defaultState();
    st.settings = Object.assign({}, current.settings, { sites: current.settings.sites.slice() });
    var now = new Date();
    var at = function (daysAgo, hour, min) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, min).getTime(); };
    var plan = [
      // [daysAgo, hour, minute, minutes, status, distractions]; daysAgo 0 is placed relative to "now"
      [0, null, null, 20, 'completed', 0],
      [1, 20, 40, 60, 'completed', 1],
      [1, 14, 10, 10, 'incomplete', 2],
      [2, 10, 30, 30, 'completed', 0],
      [3, 16, 0, 20, 'partial', 1],
      [3, 9, 15, 20, 'completed', 0],
      [4, 21, 5, 10, 'completed', 0],
      [5, 11, 0, 60, 'incomplete', 3],
      [6, 8, 45, 30, 'completed', 0],
      [7, 19, 30, 60, 'completed', 0],
      [8, 10, 0, 20, 'completed', 1],
      [9, 15, 20, 30, 'completed', 0],
      [10, 9, 0, 10, 'completed', 0],
      [11, 13, 30, 60, 'completed', 0],
      [12, 10, 10, 20, 'completed', 0],
    ];
    var startOfToday = at(0, 0, 0);
    st.sessions = plan.map(function (p, i) {
      var d = p[0], h = p[1], m = p[2], minutes = p[3], stt = p[4], distractions = p[5];
      // Today's sample session always ends in the past (about 2 h ago, or right after midnight).
      var startedAt = h === null
        ? Math.min(now.getTime() - minutes * 60000, Math.max(startOfToday, now.getTime() - 2 * 3600000))
        : at(d, h, m);
      var fraction = stt === 'completed' ? 1 : stt === 'partial' ? 0.8 : 0.3;
      var drops = stt === 'completed' ? Math.max(1, FT.rewardFor(minutes) - distractions)
        : stt === 'partial' ? Math.max(0, FT.partialRewardFor(minutes) - distractions) : 0;
      return {
        id: 'seed-' + i, minutes: minutes, focusedMinutes: Math.round(minutes * fraction),
        startedAt: startedAt, endedAt: startedAt + minutes * fraction * 60000,
        status: stt, drops: drops, distractions: distractions, demo: false, sample: true,
      };
    });
    st.garden = ['oak', 'pine', 'cherry', 'birch'].map(function (species, i) { return { species: species, plantedAt: at(12 - i * 3, 12, 0) }; });
    st.nextIndex = 4;
    st.drops = 26;
    st.totalDrops = st.sessions.reduce(function (a, x) { return a + x.drops; }, 0);
    return st;
  }

  FT.engine = api;
})();
