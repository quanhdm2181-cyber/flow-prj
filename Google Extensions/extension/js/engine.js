// QFlou (extension): storage + session engine, shared by the New Tab page and the pause page.
// Data lives in chrome.storage.local only. The engine keeps a synchronous in-memory copy of it (loaded once at
// start, kept current through chrome.storage.onChanged), so the session rules work exactly as on the website.
// Every write updates the copy at once and is then saved to chrome.storage.local. No network, no cookies.
(function () {
  'use strict';
  var FT = self.FT;
  var KEY = FT.STORAGE_KEY;            // your real garden
  var LEGACY_SAMPLE_KEY = FT.LEGACY_SAMPLE_KEY; // 0.3.2: only ever removed, never read (no sample garden any more)

  var status = { persistent: true, reason: '', corrupt: false };
  var memory = {}; // the in-memory copy of our chrome.storage.local keys
  var pending = Promise.resolve(); // the last write, so callers can wait for it (flush)
  var listeners = [];
  var area = (self.chrome && chrome.storage && chrome.storage.local) || null;
  if (!area) { status.persistent = false; status.reason = 'unavailable'; }

  var clone = function (v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); };
  function readRaw(key) { return memory[key] === undefined ? null : clone(memory[key]); }
  function failed(e) {
    status.persistent = false; // quota exceeded or storage revoked: keep going in memory
    status.reason = 'write-failed';
    try { console.warn('QFlou could not save', e); } catch (x) { /* ignore */ }
  }
  // FTX-002: writes from several pages (New Tab pages, pause pages) are serialised with a Web Lock shared by all
  // extension pages. Inside the lock the change is applied again to a fresh read of chrome.storage.local, so two
  // pages writing at the same moment can no longer overwrite each other (no lost update).
  var batch = null; // while a locked write runs: the keys save() produced
  function writeRaw(key, value) {
    memory[key] = clone(value);
    if (batch) batch[key] = clone(value);
  }
  function locked(task) {
    if (!area || !status.persistent) return Promise.resolve();
    var run = (self.navigator && navigator.locks)
      ? navigator.locks.request('flowtab-write', task)
      : Promise.resolve().then(task);
    var p = run.catch(failed);
    pending = Promise.all([pending, p]).then(function () {});
    return p;
  }
  function refresh(o) {
    if (o[KEY] !== undefined && o[KEY] !== null && typeof o[KEY] === 'object' && !Array.isArray(o[KEY])) memory[KEY] = o[KEY];
    else delete memory[KEY];
  }
  /** Save one key now (outside mutate), still in turn with the other writes. */
  function writeNow(key, value) {
    memory[key] = clone(value);
    var v = clone(value);
    locked(function () { var o = {}; o[key] = v; return area.set(o); });
  }
  function removeRaw(key) {
    delete memory[key];
    locked(function () { return area.remove(key); });
  }
  /** Resolves once the stored data has been read into memory. Pages wait for it before their first render. */
  var ready = !area ? Promise.resolve() : area.get([KEY, LEGACY_SAMPLE_KEY]).then(function (o) {
    var k = KEY;
    if (o[k] !== undefined && (typeof o[k] !== 'object' || o[k] === null || Array.isArray(o[k]))) status.corrupt = true;
    else if (o[k] !== undefined) memory[k] = o[k];
    // 0.3.2 (task 5): data from an older test build may still hold a sample garden or demo-mode sessions.
    // Remove the sample garden and save the real garden once without the demo traces (FT.normalizeState strips them).
    if (o[LEGACY_SAMPLE_KEY] !== undefined) locked(function () { return area.remove(LEGACY_SAMPLE_KEY); });
    if (!status.corrupt && FT.hasLegacyDemo(o[k])) {
      locked(function () {
        return area.get(KEY).then(function (f) {
          if (!FT.hasLegacyDemo(f[KEY])) return;
          var clean = FT.normalizeState(f[KEY]);
          memory[KEY] = clean;
          var out = {}; out[KEY] = clean;
          return area.set(out);
        });
      });
    }
  }).catch(function () { status.persistent = false; status.reason = 'unavailable'; });
  // Another tab (or the pause page) changed our data: refresh the copy, then tell the page.
  if (area) {
    chrome.storage.onChanged.addListener(function (changes, areaName) {
      if (areaName !== 'local') return;
      if (!changes[KEY]) return;
      if (changes[KEY].newValue === undefined) delete memory[KEY]; else memory[KEY] = changes[KEY].newValue;
      listeners.forEach(function (fn) { try { fn(); } catch (e) { /* a listener problem never blocks others */ } });
    });
  }

  /** Your garden, validated (old demo/sample traces are left out by FT.normalizeState). */
  function load() { return FT.normalizeState(readRaw(KEY)); }
  var loadReal = load; // kept for callers from 0.3.1

  function save(state) { writeRaw(KEY, Object.assign({}, state)); }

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

  /** Every write goes through here: load, undo a pause the clock went back past (FTW2-004), apply fn, save,
      and return the saved state. So an empty fn still repairs and saves that case (see reconcile). */
  function mutate(fn) {
    var st = load();
    undoPauseIfClockWentBack(st);
    fn(st); // a thrown error reaches the caller and nothing is written
    save(st); // updates the in-memory copy at once, so the page can render the result
    var result = load();
    // FTX-002: the stored copy is written under the lock, from a fresh read, with the same change applied again.
    locked(function () {
      return area.get([KEY]).then(function (o) {
        refresh(o);
        var fresh = load();
        undoPauseIfClockWentBack(fresh);
        try { fn(fresh); } catch (e) { return; } // another page got there first (e.g. the session ended)
        batch = {};
        try { save(fresh); } finally { var out = batch; batch = null; }
        if (Object.keys(out).length) return area.set(out);
      });
    });
    return result;
  }

  /** 0.3.8: like mutate, for changes that pick a random species. mutate runs the change twice (in memory, then again
      on the fresh stored copy), so the random numbers (128, far more than one change ever uses) are drawn once here and both runs read the same ones. */
  function mutateRand(fn) {
    var rolls = Array.from({ length: 128 }, Math.random);
    return mutate(function (st) {
      var ri = 0;
      var rng = function () { return ri < rolls.length ? rolls[ri++] : Math.random(); };
      return fn(st, rng);
    });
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
   * - ended earlier: "incomplete", no drops from this session and the growing tree wilts one level
   *   (0.3.3: not a seed at 0%, which has nothing to lose).
   * Banked drops and planted trees are never taken away.
   */
  function finish(state, reason, rng) {
    var s = state.session;
    if (!s) return null;
    var now = Date.now();
    // FTW-004 + round 2 (clock going backwards, paused time) are handled in FT.computeOutcome.
    var out = FT.computeOutcome(s, reason, now);
    var endedAt = out.endedAt;
    var fraction = out.fraction;
    var outcome = out.status;
    var drops = out.drops;
    var wiltBefore = state.wilt;
    if (outcome === 'completed') state.wilt = 0;
    // 0.3.3: a seed at 0% (no raindrops collected for it yet) never wilts; otherwise the wilting rule is unchanged.
    var seedSafe = outcome === 'incomplete' && !FT.canWilt(state);
    if (outcome === 'incomplete' && !seedSafe) state.wilt = Math.min(FT.MAX_WILT, state.wilt + 1);
    state.drops += drops;
    state.totalDrops += drops;
    var unlocked = [];
    plantWhileAffordable(state, unlocked, rng);
    var record = {
      id: s.id, minutes: s.minutes,
      focusedMinutes: FT.focusedMinutes(s.minutes, fraction), // 0.3.2: the one shared cut, see FT.focusedMinutes
      startedAt: s.startedAt, endedAt: endedAt, status: outcome, drops: drops,
      distractions: s.distractions, pauses: s.pauses,
    };
    state.sessions = [record].concat(state.sessions).slice(0, FT.HISTORY_LIMIT);
    state.session = null;
    state.lastEvent = {
      type: outcome, drops: drops, unlocked: unlocked, wiltBefore: wiltBefore, wiltAfter: state.wilt, seedSafe: seedSafe,
      minutes: s.minutes, distractions: s.distractions, at: now, seen: false,
    };
    return record;
  }

  var BUSY = 'Finish or end your focus session first.';

  var api = {
    status: status,
    ready: ready,
    /** Wait until the last write has reached chrome.storage.local. */
    flush: function () { return pending; },
    /** fn() runs after another context changed the stored data. */
    onChange: function (fn) { listeners.push(fn); },
    load: load,
    loadReal: loadReal,
    KEYS: [KEY],
    /** Settle a session whose end time has passed (also when the page was closed). Writes only if needed. */
    reconcile: function () {
      var st = load();
      // FTW2-004: the clock now reads earlier than the moment Pause was pressed. mutate() undoes that pause
      // before running the (empty) change and saves it; the UI's tick() relies on this.
      if (st.session && FT.clockBeforePause(st.session, Date.now())) return mutate(function () {});
      if (st.session && Date.now() >= st.session.endsAt) {
        return mutateRand(function (x, rng) { if (x.session && Date.now() >= x.session.endsAt) finish(x, 'completed', rng); });
      }
      return st;
    },
    start: function (minutes) {
      return mutateRand(function (st, rng) {
        if (st.session) return;
        // 0.3.8: a brand-new (or fully planted) garden gets its first random species when the first session starts.
        // An older save with raindrops already in the tree keeps the species it was growing (FT.currentSpecies).
        if (!st.nextSpecies && st.drops === 0) {
          st.nextSpecies = FT.pickNextSpecies(st.garden, st.garden.length ? st.garden[st.garden.length - 1].species : null, rng).id;
        }
        var m = FT.DURATIONS.indexOf(minutes) >= 0 ? minutes : st.settings.lastMinutes;
        var startedAt = Date.now();
        st.settings.lastMinutes = m;
        st.session = {
          id: 's-' + startedAt, minutes: m,
          startedAt: startedAt, endsAt: startedAt + FT.sessionLength({ minutes: m }),
          distractions: 0, allowed: [], pausedMs: 0, pausedAt: null, pauseUntil: null, pauses: 0,
        };
        st.lastEvent = null;
      });
    },
    giveup: function () {
      return mutateRand(function (st, rng) {
        if (!st.session) return;
        finish(st, Date.now() >= st.session.endsAt ? 'completed' : 'gaveup', rng);
      });
    },
    /** "Continue anyway" (0.3.5): ONE shared 5-minute break for every listed site, then they are
        all paused again. Fixed cost: 1 raindrop per press, never escalating (the 1-raindrop floor rule is unchanged).
        Pressing again while the break runs costs nothing. `site`, if given, must be on the list. Not during Pause. */
    distraction: function (site) {
      return mutate(function (st) {
        var s = st.session;
        var now = Date.now();
        if (!s || now >= s.endsAt) return;
        if (site !== undefined) {
          var d = FT.normalizeDomain(site);
          if (!d || st.settings.sites.indexOf(d) < 0) throw new Error('Not a site on your list.');
        }
        if (FT.isPaused(s, now)) throw new Error('Your timer is on hold. Resume focus first.');
        if (FT.breakFor(s, now)) return;
        if (!st.settings.sites.length) return; // Q36-05: no listed site, nothing to open, nothing to charge
        if (s.endsAt - now < FT.CONTINUE_MIN_LEFT_MS) return; // Q36-06: the session ends before a break could help
        s.allowed = [{ domain: FT.ALL_SITES, until: Math.min(s.endsAt, now + FT.continueLength(s)) }];
        s.distractions += FT.CONTINUE_COST;
      });
    },
    /** Pause 5 min: once per session; the end time moves back by the pause, so paused time doesn't count. */
    pause: function () {
      return mutate(function (st) {
        var s = st.session;
        var now = Date.now();
        if (!s || now >= s.endsAt || FT.isPaused(s, now)) return;
        if (s.pauses >= FT.MAX_PAUSES) throw new Error(FT.MSG.PAUSE_USED);
        // FTW2-005: with the clock behind the session start, the timer is already holding at the start,
        // and a pause stamped before the start couldn't be kept. Nothing is used up.
        if (now < s.startedAt) throw new Error(FT.MSG.CLOCK_HOLD);
        // 0.3.5: two 5-minute timers never overlap (a break keeps the clock running, a pause stops it).
        if (FT.breakFor(s, now)) throw new Error(FT.MSG.BREAK_FIRST);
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
    /** Mark the last result as seen. 0.3.2 (task 3): called as soon as the result is shown, so closing the tab
        (or another tab showing it first) can't bring the same result back. Writes only when needed. */
    ack: function () {
      var st = load();
      if (!st.lastEvent || st.lastEvent.seen) return st;
      return mutate(function (x) { if (x.lastEvent) x.lastEvent.seen = true; });
    },
    settings: function (patch) {
      return mutate(function (st) {
        var next = Object.assign({}, st.settings);
        if (FT.DURATIONS.indexOf(patch.lastMinutes) >= 0) next.lastMinutes = patch.lastMinutes;
        if (typeof patch.fullScreen === 'boolean') next.fullScreen = patch.fullScreen; // 0.3.8
        if (Array.isArray(patch.sites)) next.sites = FT.uniqueDomains(patch.sites);
        st.settings = next;
      });
    },
    /**
     * 0.3.3: replace your data with an imported file's data (already checked by FT.parseImport). Your current data is
     * saved first to FT.BACKUP_KEY in chrome.storage.local, in the same locked write. Not during a session.
     * Resolves once both are saved.
     */
    importState: function (next, appVersion) {
      var cur = load();
      if (cur.session) return Promise.reject(new Error(BUSY));
      var clean = FT.normalizeState(next);
      clean.session = null;
      if (!area || !status.persistent) { memory[KEY] = clone(clean); return Promise.resolve(load()); }
      var busy = false;
      return locked(function () {
        return area.get([KEY]).then(function (o) {
          if (FT.normalizeState(o[KEY]).session) { busy = true; return; } // a session started in another tab meanwhile
          var out = {};
          out[FT.BACKUP_KEY] = { savedAt: Date.now(), appVersion: String(appVersion || ''), data: {} };
          out[FT.BACKUP_KEY].data[KEY] = o[KEY] === undefined ? null : o[KEY];
          out[KEY] = clean;
          return area.set(out).then(function () { memory[KEY] = clone(clean); });
        });
      }).then(function () {
        if (busy) throw new Error(BUSY);
        if (!status.persistent) throw new Error('Saving failed, so nothing was imported.');
        return load();
      });
    },
    /**
     * 0.3.3 (Q33-004): swap your data with FT.BACKUP_KEY (the data saved before the last import or restore). The data
     * you have now becomes the backup, so a restore can be undone by restoring again. Not during a session.
     * Resolves with the restored state; rejects if there is no backup.
     */
    restoreBackup: function (appVersion) {
      var cur = load();
      if (cur.session) return Promise.reject(new Error(BUSY));
      if (!area || !status.persistent) return Promise.reject(new Error('Saving is off, so there is no backup to restore.'));
      var busy = false, none = false, restored = null;
      return locked(function () {
        return area.get([KEY, FT.BACKUP_KEY]).then(function (o) {
          var b = o[FT.BACKUP_KEY];
          if (!b || typeof b !== 'object' || !b.data || typeof b.data !== 'object') { none = true; return; }
          if (FT.normalizeState(o[KEY]).session) { busy = true; return; }
          restored = FT.normalizeState(b.data[KEY]);
          restored.session = null;
          if (restored.lastEvent) restored.lastEvent.seen = true;
          var out = {};
          out[FT.BACKUP_KEY] = { savedAt: Date.now(), appVersion: String(appVersion || ''), data: {} };
          out[FT.BACKUP_KEY].data[KEY] = o[KEY] === undefined ? null : o[KEY];
          out[KEY] = restored;
          return area.set(out).then(function () { memory[KEY] = clone(restored); });
        });
      }).then(function () {
        if (none) throw new Error('There is no previous data to restore.');
        if (busy) throw new Error(BUSY);
        if (!status.persistent) throw new Error('Saving failed, so nothing was restored.');
        return load();
      });
    },
    /** Delete everything QFlou stored in this browser. Nothing is written back afterwards. */
    deleteAll: function () {
      var st = load();
      if (st.session) throw new Error(BUSY);
      removeRaw(KEY);
      removeRaw(FT.BACKUP_KEY); // 0.3.3: the import backup is your data too
      removeRaw(LEGACY_SAMPLE_KEY);
      memory = {};
      status.corrupt = false;
      return FT.defaultState();
    },
    BUSY: BUSY,
  };

  FT.engine = api;
})();
