(function () {
  'use strict';
  var FT = (self.FT = self.FT || {}); // self = window in pages, the global scope in the service worker
  // Shared constants and pure helpers for QFlou (extension). Classic script, also loaded by sw.js via importScripts().
  const STORAGE_KEY = 'flowtab'; // chrome.storage.local key
  // 0.3.2: the sample garden and demo mode are gone. Older test builds kept a sample garden under this key;
  // it is removed on load (engine.js) and never read.
  const LEGACY_SAMPLE_KEY = 'flowtab-sample';
  const MS_PER_MIN = 60000;
  const MS_PER_HOUR = 60 * MS_PER_MIN;
  const MS_PER_DAY = 24 * MS_PER_HOUR; // a fixed 24 h (as before; not calendar-aware)
  const DURATIONS = [10, 20, 30, 60]; // as in the Flow case study's "Focus duration" screen
  // QFlou's rule for "what is not completed": ending early after 2/3 of the time keeps a partial reward.
  const PARTIAL_THRESHOLD = 2 / 3;
  // 0.3.3: the one place the mark's name is written. Every text on the pages uses it (HTML via [data-partial-label]),
  // so it can be renamed here alone.
  const PARTIAL_LABEL = '2/3';
  // 0.3.3: the app's name for texts built in code (tab titles, toolbar tooltip, notifications, export file).
  // manifest.json and the static <title>/brand in the HTML still say it literally (see README).
  const APP_NAME = 'QFlou'; // 0.3.4: renamed from "Flow Tab" (storage keys and the export schema keep their old flowtab names)
  const KNOWN_APP_NAMES = Object.freeze(['Flow Tab', APP_NAME]); // RT34-002: names an export file may carry (the 0.3.3-and-older name, the current one)
  const MAX_WILT = 3;
  const HISTORY_LIMIT = 300;
  // Round 2: "Continue anyway" opens only that (simulated) site for 5 focus minutes, then it is paused again.
  const CONTINUE_MINUTES = 5;
  const CONTINUE_COST = 1; // fixed cost per press, never escalates
  // Q36-06: with less than this much real time left, "Continue anyway" is not offered and never charges (the break
  // would end with the session before the site even opens).
  const CONTINUE_MIN_LEFT_MS = 2000;
  // Round 2: one "Pause 5 min" per session; paused time doesn't count toward the session.
  const PAUSE_MINUTES = 5;
  const MAX_PAUSES = 1;
  // Messages shown by both the engine (as errors) and the UI (as toasts / live-region text).
  const MSG = Object.freeze({
    PAUSE_USED: 'This session’s pause is already used.',
    BREAK_FIRST: 'Your 5-minute break is running. You can pause once it ends.',
    CLOCK_UNDO: 'Your device clock moved back, so your pause was undone. You can pause again.',
    CLOCK_UNDO_STATUS: 'Your device clock moved back, so your pause was undone.',
    CLOCK_HOLD: 'Your device clock moved back, so the timer is already holding. Pause is free to use once the clock catches up.',
  });
  
  const SPECIES = [
    { id: 'oak', name: 'Meadow Oak', blurb: 'Round, steady and patient.' },
    { id: 'pine', name: 'Morning Pine', blurb: 'Tall tiers of quiet focus.' },
    { id: 'cherry', name: 'Cherry Blossom', blurb: 'Blooms after a calm streak.' },
    { id: 'birch', name: 'Silver Birch', blurb: 'Light, bright and resilient.' },
    { id: 'jacaranda', name: 'Lilac Jacaranda', blurb: 'A soft purple canopy.' },
    { id: 'lemon', name: 'Lemon Tree', blurb: 'Sunny fruit from deep work.' },
  ];
  
  const DEFAULT_SITES = [
    'youtube.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'reddit.com',
  ];
  
  /** Drops for a full session: 1 drop per 5 focus minutes (10 → 2, 20 → 4, 30 → 6, 60 → 12). */
  const rewardFor = (minutes) => Math.max(1, Math.round(minutes / 5));
  /** Partial reward when giving up after 2/3 of the session: half, rounded down, at least 1. */
  const partialRewardFor = (minutes) => Math.max(1, Math.floor(rewardFor(minutes) / 2));
  /** Drops needed for the n-th tree (0-based): 10, 15, 20, 25, 30, 30, ... */
  const costFor = (n) => Math.min(30, 10 + 5 * n);
  /** The reward before "Continue anyway" costs: full when completed, half when partial, none otherwise. */
  const baseRewardFor = (status, minutes) => (status === 'completed' ? rewardFor(minutes)
    : status === 'partial' ? partialRewardFor(minutes) : 0);
  /** Raindrops a session earns: each "Continue anyway" costs 1; a completed session always keeps at least 1,
      a partial one can reach 0, an incomplete one earns none. */
  const dropsFor = (status, minutes, distractions) => (status === 'completed' ? Math.max(1, rewardFor(minutes) - distractions)
    : status === 'partial' ? Math.max(0, partialRewardFor(minutes) - distractions) : 0);
  /** UX-11: the floor stays, but say so when a "Continue anyway" can no longer cost anything:
      the completed reward is already at its minimum of 1 and an early stop after 2/3 would already earn 0. */
  const continueIsFree = (s) => !!s && rewardFor(s.minutes) - s.distractions <= 1 && partialRewardFor(s.minutes) - s.distractions <= 0;
  const speciesFor = (n) => SPECIES[n % SPECIES.length];
  const speciesById = (id) => SPECIES.find((s) => s.id === id) || SPECIES[0];
  
  /** 0.3.8: which species is growing now. A saved nextSpecies wins; an older save without one (a tree already
      in progress) keeps the species the old fixed order gave it. */
  function currentSpecies(state) {
    const id = state && state.nextSpecies;
    if (typeof id === 'string' && SPECIES.some((s) => s.id === id)) return speciesById(id);
    const n = state && typeof state.nextIndex === 'number' && Number.isFinite(state.nextIndex) ? state.nextIndex : 0;
    return speciesFor(n);
  }
  /** 0.3.8: the species of the next tree. Every species you do not own yet comes first (random order); once you own
      them all, any species except the one just planted. rng() returns [0, 1) and is passed in so tests can fix it. */
  function pickNextSpecies(garden, lastSpecies, rng) {
    const roll = typeof rng === 'function' ? rng : Math.random;
    const list = Array.isArray(garden) ? garden : [];
    const owned = new Set(list.filter((t) => t && typeof t.species === 'string').map((t) => t.species));
    const missing = SPECIES.filter((s) => !owned.has(s.id));
    let pool = missing;
    if (!pool.length) pool = SPECIES.filter((s) => s.id !== lastSpecies);
    if (!pool.length) pool = SPECIES;
    const i = Math.min(pool.length - 1, Math.max(0, Math.floor(roll() * pool.length)));
    return pool[i];
  }

  /** 0.3.8 (My Garden, Garden collection): every species with how many trees of it you have planted, and which one
      is growing now. No fixed order and no raindrop price per species. */
  function unlockList(state) {
    const garden = Array.isArray(state && state.garden) ? state.garden : [];
    const growingId = currentSpecies(state).id;
    return SPECIES.map((sp) => {
      const count = garden.filter((t) => t && t.species === sp.id).length;
      return { id: sp.id, name: sp.name, count, unlocked: count > 0, growing: sp.id === growingId };
    });
  }
  /** 0.3.6: the view-only sample garden (5 trees). Built in memory each time it is shown; never saved anywhere.
      0.3.8: the growing tree is always the lemon, so the picture is the same every time. */
  function sampleGarden(now) {
    const t = isNum(now) ? now : Date.now();
    const ids = ['oak', 'pine', 'cherry', 'birch', 'jacaranda'];
    const garden = ids.map((species, i) => ({ species, plantedAt: t - (ids.length - i) * 2 * MS_PER_DAY }));
    return Object.assign(defaultState(), { garden, nextIndex: garden.length, nextSpecies: 'lemon', drops: 12, totalDrops: 112 });
  }

  function defaultState() {
    return {
      version: 1,
      drops: 0,
      totalDrops: 0,
      garden: [], // [{ species, plantedAt }]
      nextIndex: 0, // index of the tree currently growing
      nextSpecies: null, // 0.3.8: species id of the tree growing now (null: an older save, see currentSpecies)
      wilt: 0, // 0..3, wilt level of the growing tree
      sessions: [], // history, newest first
      session: null, // active focus session
      lastEvent: null, // last result to celebrate in the UI
      settings: { sites: [...DEFAULT_SITES], lastMinutes: 20, fullScreen: false }, // 0.3.8: full screen on Start is optional (off)
    };
  }
  
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const VALID_STATUS = ['completed', 'partial', 'incomplete'];
  const MAX_TIME = 8.64e15; // largest valid Date
  const MAX_SITES = 100; // distraction list
  // 0.3.3 (LOAD-50K R1, corrected in Q33-001): the longest site address Chrome takes in a pause rule. The rule's
  // regexFilter (sw.js ruleFor) must compile to under 2 KB. Measured with real updateSessionRules in Chromium 159:
  // 64 characters are accepted, 65 are refused, for every label shape tried (probe_dnr_len.py). isRegexSupported
  // wrongly reports up to 72, so it isn't used. Each label is still limited to 63 characters (DNS).
  const MAX_DOMAIN_LENGTH = 64;
  const MAX_LABEL_LENGTH = 63;
  const ALL_SITES = '*'; // 0.3.5: the shared break covers every listed site
  // Validation caps for stored data (anything larger is clamped or cut).
  const LIMITS = Object.freeze({ COUNT: 1000, ID_LEN: 40, UNLOCKED: 50, GARDEN: 2000, DROPS: 1e5, TOTAL_DROPS: 1e9, NEXT_INDEX: 1e6 });
  /** A usable timestamp: a finite number that makes a valid Date (FTW-002). */
  const isTime = (v) => isNum(v) && v >= 0 && v <= MAX_TIME;
  const toInt = (v, min, max) => (isNum(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min);
  const speciesIds = () => SPECIES.map((x) => x.id);
  /** A session saved by an older test build in demo mode (60x speed) or in the sample garden. */
  const isLegacyDemo = (x) => isObj(x) && (!!x.demo || !!x.sample || (x.speed !== undefined && x.speed !== 1));
  /** True when stored data still carries demo-mode or sample-garden traces that normalizeState() strips. */
  function hasLegacyDemo(raw) {
    if (!isObj(raw)) return false;
    if (isObj(raw.settings) && 'demo' in raw.settings) return true;
    if (isObj(raw.session) && (isLegacyDemo(raw.session) || 'speed' in raw.session || 'demo' in raw.session || 'sample' in raw.session)) return true;
    return Array.isArray(raw.sessions) && raw.sessions.some((x) => isObj(x) && ('demo' in x || 'sample' in x));
  }

  /** Keep the first item for each non-empty key, in order, at most `max` items. */
  function uniqueBy(list, keyOf, max) {
    const seen = new Set();
    return list.filter((x) => { const k = keyOf(x); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, max);
  }
  /** Normalized site list without invalid entries or duplicates. */
  const uniqueDomains = (list, max = MAX_SITES) => uniqueBy(list.map((d) => normalizeDomain(d)), (d) => d, max);

  /** 0.3.3 (Q33-007): session ids are letters, digits, '_' and '-' only (1-40); anything else gets the default id. */
  const cleanId = (v, fallback) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : String(fallback).slice(0, LIMITS.ID_LEN));
  function cleanSession(x) {
    if (!isObj(x) || !isTime(x.startedAt) || !DURATIONS.includes(x.minutes)) return null;
    if (isLegacyDemo(x)) return null; // 0.3.2: a demo-speed session from an old test build is dropped (no reward, no wilt)
    const minutes = x.minutes;
    const len = sessionLength({ minutes });
    const pauseLen = pauseLength();
    // FTW2-005: a pause only counts when its own start/end are valid. Otherwise the whole pause is
    // dropped (no lost turn, no extra minutes). The paused time is derived from those two stamps.
    const pauseOk = toInt(x.pauses, 0, MAX_PAUSES) > 0 && isTime(x.pausedAt) && isTime(x.pauseUntil)
      && x.pausedAt >= x.startedAt && x.pauseUntil >= x.pausedAt && x.pauseUntil - x.pausedAt <= pauseLen;
    const pauses = pauseOk ? 1 : 0;
    const pausedMs = pauseOk ? x.pauseUntil - x.pausedAt : 0;
    const endsAt = x.startedAt + len + pausedMs; // always derived, never trusted
    // 0.3.5 (Tab guard): ONE shared 5-minute break for every listed site, kept as a single
    // { domain: ALL_SITES, until } entry. Per-site windows saved by 0.3.4 (mid-session upgrade) fold into the latest one.
    const untils = Array.isArray(x.allowed)
      ? x.allowed.map((a) => (typeof a === 'string' ? endsAt : isObj(a) && isTime(a.until) ? a.until : null)).filter((u) => u !== null)
      : [];
    const allowed = untils.length ? [{ domain: ALL_SITES, until: Math.min(Math.max(...untils), endsAt) }] : [];
    return {
      id: cleanId(x.id, `s-${x.startedAt}`), // 0.3.3 (Q33-007): only [A-Za-z0-9_-], 1-40 characters
      minutes,
      startedAt: x.startedAt,
      endsAt,
      distractions: toInt(x.distractions, 0, LIMITS.COUNT),
      allowed, // round 2: [{ domain, until }] 5-minute "Continue anyway" windows
      pausedMs,
      pausedAt: pauseOk ? x.pausedAt : null,
      pauseUntil: pauseOk ? x.pauseUntil : null,
      pauses,
    };
  }

  // ---------- session time (round 2: pause-aware) ----------
  /** Real milliseconds of focus the session needs. */
  const sessionLength = (s) => s.minutes * MS_PER_MIN;
  const pauseLength = () => PAUSE_MINUTES * MS_PER_MIN;
  const continueLength = () => CONTINUE_MINUTES * MS_PER_MIN;
  const isPaused = (s, now = Date.now()) => !!(s && s.pauseUntil && s.pausedAt != null && now >= s.pausedAt
    && now < s.pauseUntil && now < s.endsAt);
  /** Real ms left in a running pause, never more than one pause (FTW2-004). */
  const pauseLeft = (s, now = Date.now()) => (isPaused(s, now) ? Math.min(s.pauseUntil - now, pauseLength(s)) : 0);
  /** FTW2-004: the device clock now reads earlier than the moment Pause was pressed. */
  const clockBeforePause = (s, now = Date.now()) => !!(s && s.pausedAt != null && now < s.pausedAt);
  /** Real ms of focus done so far: wall time since start minus paused time (a running pause is frozen). */
  function focusElapsed(s, now = Date.now()) {
    const t = Math.max(s.startedAt, Math.min(now, s.endsAt));
    let paused = s.pausedMs;
    // The part of the pause that hasn't happened yet at t (all of it if t is before the pause) isn't subtracted.
    if (s.pausedAt != null && s.pauseUntil != null) paused -= s.pauseUntil - Math.min(s.pauseUntil, Math.max(s.pausedAt, t));
    return Math.min(sessionLength(s), Math.max(0, t - s.startedAt - paused));
  }
  const focusFraction = (s, now = Date.now()) => focusElapsed(s, now) / sessionLength(s);
  /** Real ms of focus still to go (never negative). */
  const focusLeft = (s, now = Date.now()) => Math.max(0, sessionLength(s) - focusElapsed(s, now));
  /** How a session ends, as plain data (FTW-004: a clock that went backwards counts as "just started";
      round 2: only focused time counts, so a pause is left out). */
  function computeOutcome(s, reason, now = Date.now()) {
    const completed = reason === 'completed';
    const endedAt = completed ? s.endsAt : Math.min(s.endsAt, Math.max(s.startedAt, now));
    const fraction = completed ? 1 : Math.min(1, Math.max(0, focusFraction(s, endedAt)));
    const status = completed ? 'completed' : fraction >= PARTIAL_THRESHOLD ? 'partial' : 'incomplete';
    return { status, endedAt, fraction, drops: dropsFor(status, s.minutes, s.distractions) };
  }
  /** 0.3.3: a seed at 0% (no raindrops collected for it yet) has nothing to lose, so ending early never wilts it. */
  const canWilt = (st) => !!st && st.drops > 0;

  // ---------- 0.3.3: export / import (local file only) ----------
  const EXPORT_SCHEMA = 'flowtab-export';
  const EXPORT_SCHEMA_VERSION = 1;
  const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
  const BACKUP_KEY = 'flowtab-backup'; // chrome.storage.local: your data as it was right before the last import
  /** The export file: schema info + all of your garden data, already validated. */
  function buildExport(state, appVersion, now = Date.now(), prefs = null) {
    return {
      schema: EXPORT_SCHEMA,
      schemaVersion: EXPORT_SCHEMA_VERSION,
      app: APP_NAME,
      appVersion: String(appVersion || ''),
      exportedAt: new Date(now).toISOString(),
      // Your garden data, plus the small preferences (what was asked already, sites Chrome granted before). Import
      // brings back the garden data only: preferences describe this browser's permissions.
      data: { [STORAGE_KEY]: normalizeState(state), 'flowtab-prefs': isObj(prefs) ? prefs : {} },
    };
  }
  /**
   * Check an import file's text. Returns { ok: true, state, info } with the data cleaned by normalizeState (types,
   * ranges, known species, domain format; strings are never used as HTML), or { ok: false, error } in plain words.
   */
  function parseImport(text, byteSize) {
    const size = isNum(byteSize) ? byteSize : String(text || '').length;
    if (size > IMPORT_MAX_BYTES) return { ok: false, error: 'This file is larger than 5 MB, so it can’t be a ' + APP_NAME + ' export.' };
    let o;
    try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'This file isn’t valid JSON, so it can’t be imported.' }; }
    if (!isObj(o) || o.schema !== EXPORT_SCHEMA) return { ok: false, error: 'This isn’t a ' + APP_NAME + ' export file (wrong schema).' };
    if (!Number.isInteger(o.schemaVersion) || o.schemaVersion < 1) return { ok: false, error: 'This export file has no valid schema version.' };
    if (o.schemaVersion > EXPORT_SCHEMA_VERSION) return { ok: false, error: 'This file was made by a newer version of ' + APP_NAME + '. Update ' + APP_NAME + ', then try again.' };
    const raw = isObj(o.data) ? o.data[STORAGE_KEY] : null;
    if (!isObj(raw)) return { ok: false, error: 'This export file has no garden data in it.' };
    // 0.3.3 (LOAD-50K R2): the same 100-site cap as Settings. A file with more valid sites is refused (not cut).
    const rawSites = isObj(raw.settings) && Array.isArray(raw.settings.sites) ? raw.settings.sites : [];
    const validSites = uniqueBy(rawSites.map((d) => normalizeDomain(d)), (d) => d, Infinity);
    if (validSites.length > MAX_SITES) return { ok: false, error: `This file lists ${validSites.length} sites, but ${APP_NAME} allows up to ${MAX_SITES}.` };
    const state = normalizeState(raw);
    state.session = null; // a session that was running elsewhere isn't brought over
    if (state.lastEvent) state.lastEvent.seen = true; // and its old result isn't shown again
    const exportedAt = typeof o.exportedAt === 'string' && isTime(Date.parse(o.exportedAt)) ? Date.parse(o.exportedAt) : null;
    const appVersion = typeof o.appVersion === 'string' && /^[0-9.]{1,20}$/.test(o.appVersion) ? o.appVersion : '';
    // 0.3.4 (Q34-003, RT34-002): the app name recorded in the file is shown only if it is one of ours (KNOWN_APP_NAMES);
    // anything else is dropped and the preview names the version only.
    const appName = typeof o.app === 'string' && KNOWN_APP_NAMES.includes(o.app.trim()) ? o.app.trim() : '';
    return {
      ok: true,
      state,
      info: { skippedSites: Math.max(0, rawSites.length - validSites.length), sessions: state.sessions.length, drops: state.drops, totalDrops: state.totalDrops, trees: state.garden.length, sites: state.settings.sites.length, exportedAt, appVersion, appName },
    };
  }

  // ---------- 0.3.2 (task 2): one source for reward numbers and focused minutes ----------
  /** Focused minutes, cut (never rounded up) to 0.1 min. The result screen, Journey and the quit dialog all start
      from this number, so they can't disagree (the 0.3.1 dialog floored while the record rounded). */
  const focusedMinutes = (minutes, fraction) => Math.floor(minutes * Math.min(1, Math.max(0, fraction)) * 10 + 1e-9) / 10;
  /** Whole minutes for display: always rounded down. */
  const wholeMinutes = (min) => Math.max(0, Math.floor((isNum(min) ? min : 0) + 1e-9));
  /** The one minutes formatter: "0 min", "45 min", "1 h", "2 h 5 min" (rounded down). */
  function fmtMinutes(min) {
    const m = wholeMinutes(min);
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  }
  /**
   * Every reward number a screen shows for a running session, from one place:
   * - finish: raindrops if the session is completed (never below 1: the floor);
   * - early: raindrops for stopping after the 2/3 mark (can be 0 after "Continue anyway");
   * - passed: the 2/3 mark is behind us; stopNow: what ending right now earns; wiltIfStopNow: ending now wilts;
   * - markLeftMs: what the countdown clock reads at the 2/3 mark (20 min -> 06:40), toMarkMs: focus time until then;
   * - atFloor / free: the floor copy (Continue can't cost anything more); focusedMin: focused minutes so far.
   */
  function rewardsNow(s, now = Date.now(), seedEmpty = false) {
    const len = sessionLength(s);
    const done = Math.min(len, focusElapsed(s, now));
    const passed = done / len >= PARTIAL_THRESHOLD;
    const early = dropsFor('partial', s.minutes, s.distractions);
    return {
      finish: dropsFor('completed', s.minutes, s.distractions),
      early,
      passed,
      stopNow: passed ? early : 0,
      wiltIfStopNow: !passed && !seedEmpty, // 0.3.3: a seed at 0% doesn't wilt
      markLeftMs: len - Math.round(len * PARTIAL_THRESHOLD),
      toMarkMs: Math.max(0, Math.round(len * PARTIAL_THRESHOLD) - done),
      atFloor: rewardFor(s.minutes) - s.distractions <= 1,
      free: continueIsFree(s),
      focusedMin: focusedMinutes(s.minutes, done / len),
    };
  }
  /** 0.3.5: the shared 5-minute break, as a list of at most one { domain: ALL_SITES, until } while it runs. */
  const openWindows = (s, now = Date.now()) => (s ? s.allowed.filter((a) => a.until > now).slice(0, 1) : []);
  /** The open shared break (it covers every listed site, so `domain` no longer matters), or null. */
  const windowFor = (s, domain, now = Date.now()) => openWindows(s, now)[0] || null;
  const breakFor = (s, now = Date.now()) => openWindows(s, now)[0] || null;

  function cleanRecord(x) {
    if (!isObj(x) || !VALID_STATUS.includes(x.status) || !isTime(x.startedAt) || !isTime(x.endedAt) || !DURATIONS.includes(x.minutes)) return null;
    const endedAt = Math.max(x.startedAt, x.endedAt);
    return {
      id: cleanId(x.id, `s-${x.startedAt}`), // 0.3.3 (Q33-007): only [A-Za-z0-9_-], 1-40 characters
      minutes: x.minutes,
      focusedMinutes: isNum(x.focusedMinutes) ? Math.min(x.minutes, Math.max(0, x.focusedMinutes)) : 0,
      startedAt: x.startedAt,
      endedAt,
      status: x.status,
      drops: toInt(x.drops, 0, LIMITS.COUNT),
      distractions: toInt(x.distractions, 0, LIMITS.COUNT),
      pauses: toInt(x.pauses, 0, MAX_PAUSES),
    };
  }

  function cleanEvent(e) {
    if (!isObj(e) || !VALID_STATUS.includes(e.type)) return null;
    const ids = speciesIds();
    return {
      type: e.type,
      drops: toInt(e.drops, 0, LIMITS.COUNT),
      unlocked: Array.isArray(e.unlocked)
        ? e.unlocked.filter((u) => isObj(u) && ids.includes(u.species)).map((u) => ({ species: u.species, firstOfKind: !!u.firstOfKind })).slice(0, LIMITS.UNLOCKED)
        : [],
      wiltBefore: toInt(e.wiltBefore, 0, MAX_WILT),
      wiltAfter: toInt(e.wiltAfter, 0, MAX_WILT),
      seedSafe: !!e.seedSafe, // 0.3.3: ended early while the seed was at 0%, so nothing wilted
      minutes: DURATIONS.includes(e.minutes) ? e.minutes : DURATIONS[0],
      distractions: toInt(e.distractions, 0, LIMITS.COUNT),
      at: isTime(e.at) ? e.at : 0,
      seen: !!e.seen,
    };
  }

  /** Validate every field so a damaged, tampered or old storage object can never break the UI. */
  function normalizeState(s) {
    const d = defaultState();
    if (!isObj(s)) return d;
    const set = isObj(s.settings) ? s.settings : {};
    let sites = d.settings.sites;
    if (Array.isArray(set.sites)) sites = uniqueDomains(set.sites);
    const ids = speciesIds();
    // 0.3.2 (task 5): demo mode and the sample garden are removed. Data saved by an older test build may still hold
    // demo or sample sessions; they are left out here. Running this again on the result changes nothing.
    // 0.3.3 (Q32-001): only drops tagged as demo are taken off, and never real ones. Raindrops already spent on trees
    // are counted as demo raindrops first (the most generous reading), so only demo raindrops still in the bank are
    // removed: banked -= max(0, demo earned - spent on trees). Trees already planted stay. Clamped at 0.
    const rawSessions = Array.isArray(s.sessions) ? s.sessions : [];
    const legacy = rawSessions.filter((x) => isObj(x) && (x.demo || x.sample));
    const legacyDrops = legacy.reduce((a, x) => a + toInt(x.drops, 0, LIMITS.COUNT), 0);
    const lastWasLegacy = legacy.length > 0 && rawSessions[0] === legacy[0];
    const banked = toInt(s.drops, 0, LIMITS.DROPS);
    const total = toInt(s.totalDrops, 0, LIMITS.TOTAL_DROPS);
    const spent = Math.max(0, total - banked); // raindrops that went into trees
    const unspentDemo = Math.max(0, legacyDrops - spent);
    return {
      version: 1,
      drops: Math.max(0, banked - unspentDemo),
      totalDrops: Math.max(0, total - legacyDrops),
      garden: Array.isArray(s.garden)
        ? s.garden.filter((t) => isObj(t) && ids.includes(t.species)).map((t) => ({ species: t.species, plantedAt: isTime(t.plantedAt) ? t.plantedAt : 0 })).slice(0, LIMITS.GARDEN)
        : [],
      nextIndex: toInt(s.nextIndex, 0, LIMITS.NEXT_INDEX),
      nextSpecies: ids.includes(s.nextSpecies) ? s.nextSpecies : null,
      wilt: toInt(s.wilt, 0, MAX_WILT),
      sessions: rawSessions.filter((x) => !(isObj(x) && (x.demo || x.sample))).map(cleanRecord).filter(Boolean).slice(0, HISTORY_LIMIT),
      session: cleanSession(s.session),
      lastEvent: lastWasLegacy ? null : cleanEvent(s.lastEvent),
      settings: {
        sites,
        lastMinutes: DURATIONS.includes(set.lastMinutes) ? set.lastMinutes : d.settings.lastMinutes,
        fullScreen: set.fullScreen === true, // 0.3.8: off unless you turned it on
        // 0.3.7: an old growNotify field (0.3.6 data or export files) is left out here, so it is ignored and never mutes a note.
      },
    };
  }

  function dayKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  
  /** The day key `delta` local days away (noon is used so DST changes can't skip or repeat a day). */
  function shiftDay(key, delta) {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d + delta, 12).getTime());
  }
  const prevDay = (key) => shiftDay(key, -1);
  const nextDay = (key) => shiftDay(key, 1);
  
  /** Day streaks count consecutive local days with at least one completed session. */
  function streaks(sessions, now = Date.now()) {
    const days = new Set(sessions.filter((x) => x.status === 'completed').map((x) => dayKey(x.endedAt)));
    if (!days.size) return { current: 0, best: 0, today: false };
    const sorted = [...days].sort();
    let best = 0;
    for (const k of sorted) {
      if (days.has(prevDay(k))) continue; // not the start of a run
      let len = 0;
      let cur = k;
      while (days.has(cur)) {
        len += 1;
        cur = nextDay(cur);
      }
      best = Math.max(best, len);
    }
    const today = dayKey(now);
    let start = days.has(today) ? today : prevDay(today);
    let current = 0;
    while (days.has(start)) { current += 1; start = prevDay(start); }
    return { current, best, today: days.has(today) };
  }
  
  // Common multi-part public suffixes: listing one of these would pause every site under it.
  const PUBLIC_SUFFIXES = new Set([
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.vn', 'net.vn', 'org.vn', 'edu.vn', 'gov.vn', 'com.au', 'net.au', 'org.au',
    'co.jp', 'ne.jp', 'or.jp', 'co.kr', 'com.cn', 'com.sg', 'com.my', 'co.id', 'co.th', 'com.br', 'com.mx', 'co.in', 'co.nz',
    'com.tw', 'com.hk', 'github.io', 'blogspot.com', 'web.app', 'pages.dev', 'vercel.app', 'netlify.app',
  ]);
  const isPublicSuffix = (host) => PUBLIC_SUFFIXES.has(host);
  
  /** The host part of what was typed, without URL parsing (used to explain why an entry was refused). */
  const hostOf = (input) => String(input).trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '');

  /** Turn "https://www.YouTube.com/watch?v=1" or "youtube.com" into "youtube.com". */
  function normalizeDomain(input) {
    if (typeof input !== 'string') return '';
    let v = input.trim().toLowerCase();
    if (!v) return '';
    try {
      if (!/^[a-z]+:\/\//.test(v)) v = `https://${v}`;
      const host = new URL(v).hostname.replace(/^www\./, '').replace(/\.$/, '');
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return '';
      // DNS limits (FTW-005): each label 1-63 characters. 0.3.3: the whole name at most MAX_DOMAIN_LENGTH (64),
      // Chrome's limit for a pause rule (a longer one used to make Chrome reject every rule at once).
      if (host.length > MAX_DOMAIN_LENGTH || host.split('.').some((l) => l.length > MAX_LABEL_LENGTH)) return '';
      if (!/[a-z]/.test(host.split('.').pop())) return ''; // not an IP address
      if (isPublicSuffix(host)) return '';
      return host;
    } catch {
      return '';
    }
  }
  
  /**
   * 0.3.3: why an address can't be added, in plain words ('' if it can). Used for the Settings error line.
   */
  function domainProblem(input) {
    if (normalizeDomain(input)) return '';
    const host = hostOf(input);
    if (host && host.split('.').some((l) => l.length > MAX_LABEL_LENGTH)) return `Each part of a site address can be at most ${MAX_LABEL_LENGTH} characters (between the dots).`;
    if (host && host.replace(/^www\./, '').length > MAX_DOMAIN_LENGTH) {
      // RT33-002: suggest the main site only when that suggestion can itself be added (a one-label name such as
      // 61 letters + ".com" is already the main site, so there is nothing shorter to suggest).
      const main = host.split('.').slice(-2).join('.');
      const tip = normalizeDomain(main) === main ? ` Add the main site instead, e.g. ${main}: its subdomains pause too.` : '';
      return `That address is too long. ${APP_NAME} can pause addresses up to ${MAX_DOMAIN_LENGTH} characters (Chrome’s limit for a pause rule).${tip}`;
    }
    if (host && isPublicSuffix(host)) return `${host} is shared by many sites. Add the specific site instead, e.g. bbc.${host}`;
    return 'Enter a site like youtube.com';
  }
  const siteLimitMessage = () => `Your list is full: up to ${MAX_SITES} sites. Remove one to add another.`;

  /** Host permission patterns for one listed site (the site itself and its subdomains). */
  const originsFor = (domain) => [`*://${domain}/*`, `*://*.${domain}/*`];
  /** True if host is the listed domain or one of its subdomains. */
  const hostMatches = (host, domain) => host === domain || host.endsWith(`.${domain}`);

  function fmtClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }


  // 0.3.8: the pause page keeps the original address only in its own #fragment (never in storage).
  // RETURN_KEY_LOCK_MS: lock Enter and both Open buttons after the gate appears.
  // Parser block from RETURN_KEY_LOCK_MS through displayLetter: keep this ext/web copy in sync (do not fork).
  const RETURN_KEY_LOCK_MS = 700;

  /** Everything after the first '#' of a pause-page address, including a '#' that belongs to the original URL.
      Do not decodeURIComponent the whole string: a '%23' in a query must stay '%23'. */
  function rawTargetFromPage(href) {
    const src = String(href || '');
    const i = src.indexOf('#');
    return i < 0 ? '' : src.slice(i + 1);
  }
  const readHashTarget = rawTargetFromPage;

  /** True only for http: and https: addresses (javascript:, data:, chrome:, file:, and other schemes are refused). */
  function isSafeOpenUrl(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return false;
    try {
      const u = new URL(value);
      return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname;
    } catch (e) { return false; }
  }

  const hostMatchesFn = (typeof hostMatches === 'function')
    ? hostMatches
    : (host, domain) => host === domain || host.endsWith('.' + domain);

  /** A return address the pause page may open: http(s), host on the user's list, userinfo stripped,
      pathname / search / hash kept. */
  function returnUrl(raw, sites) {
    if (!isSafeOpenUrl(raw)) return '';
    try {
      const u = new URL(raw);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      const host = u.hostname.replace(/^www\./, '').replace(/\.$/, '');
      const list = Array.isArray(sites) ? sites : [];
      const listed = list.filter((d) => hostMatchesFn(host, d)).sort((a, b) => b.length - a.length)[0];
      if (!listed) return '';
      u.username = '';
      u.password = '';
      return u.protocol + '//' + u.host + u.pathname + u.search + u.hash;
    } catch (e) { return ''; }
  }

  function listedDomainOf(url, sites) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '').replace(/\.$/, '');
      const list = Array.isArray(sites) ? sites : [];
      return list.filter((d) => hostMatchesFn(host, d)).sort((a, b) => b.length - a.length)[0] || '';
    } catch (e) { return ''; }
  }

  /** Host shown on the return card (no leading www.). Prefer the listed domain when one matches. */
  function displayHost(url, sites) {
    const listed = listedDomainOf(url, sites);
    if (listed) return listed;
    try { return new URL(url).hostname.replace(/^www\./, '').replace(/\.$/, ''); } catch (e) { return ''; }
  }

  /** First letter of the domain for the letter-avatar (no favicon, no extra permission). */
  function displayLetter(host) {
    const ch = String(host || '').replace(/^www\./, '');
    const m = ch.match(/[A-Za-z0-9]/);
    return m ? m[0].toUpperCase() : '?';
  }

  // Display-URL helpers from decodeURIComponentSafe through fitTwoLines: keep this ext/web copy in sync (do not fork).
  // Display only — navigation and Copy still use the raw URL.
  function decodeURIComponentSafe(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  function decodeQueryPart(s) {
    return decodeURIComponentSafe(String(s).replace(/\+/g, ' '));
  }

  /** RFC 3492 punycode → Unicode for a single label (without the xn-- prefix). */
  function punyDecode(input) {
    var n = 128, i = 0, bias = 72, output = [];
    var base = 36, tmin = 1, tmax = 26, damp = 700, skew = 38;
    var lastDelim = input.lastIndexOf('-');
    var idx = 0;
    if (lastDelim >= 0) {
      for (var j = 0; j < lastDelim; j++) {
        if (input.charCodeAt(j) > 0x7f) throw new Error('bad punycode');
        output.push(input.charAt(j));
      }
      idx = lastDelim + 1;
    }
    function adapt(delta, numPoints, first) {
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / numPoints);
      var k = 0;
      while (delta > Math.floor(((base - tmin) * tmax) / 2)) {
        delta = Math.floor(delta / (base - tmin));
        k += base;
      }
      return k + Math.floor(((base - tmin + 1) * delta) / (delta + skew));
    }
    function digit(code) {
      if (code >= 48 && code <= 57) return code - 22;
      if (code >= 65 && code <= 90) return code - 65;
      if (code >= 97 && code <= 122) return code - 97;
      throw new Error('bad punycode');
    }
    while (idx < input.length) {
      var oldi = i, w = 1, k = base;
      for (;;) {
        if (idx >= input.length) throw new Error('bad punycode');
        var d = digit(input.charCodeAt(idx++));
        if (d > Math.floor((0x7fffffff - i) / w)) throw new Error('bad punycode');
        i += d * w;
        var t = k <= bias ? tmin : (k >= bias + tmax ? tmax : k - bias);
        if (d < t) break;
        w *= (base - t);
        k += base;
      }
      bias = adapt(i - oldi, output.length + 1, oldi === 0);
      n += Math.floor(i / (output.length + 1));
      i = i % (output.length + 1);
      output.splice(i, 0, String.fromCharCode(n));
      i++;
    }
    return output.join('');
  }

  /** Host IDN punycode → Unicode for display only. No new library. */
  function punycodeToUnicode(host) {
    if (!host) return host;
    try {
      return String(host).split('.').map(function (label) {
        if (!/^xn--/i.test(label)) return label;
        return punyDecode(label.slice(4));
      }).join('.');
    } catch (e) {
      return host;
    }
  }

  function decodePathname(path) {
    return String(path || '').split('/').map(decodeURIComponentSafe).join('/');
  }

  function decodeSearch(search) {
    if (!search) return '';
    var q = search.charAt(0) === '?' ? search.slice(1) : search;
    var parts = q.split('&').map(function (pair) {
      var i = pair.indexOf('=');
      if (i < 0) return decodeQueryPart(pair);
      return decodeQueryPart(pair.slice(0, i)) + '=' + decodeQueryPart(pair.slice(i + 1));
    });
    return '?' + parts.join('&');
  }

  function decodeHash(hash) {
    if (!hash) return '';
    var h = hash.charAt(0) === '#' ? hash.slice(1) : hash;
    return '#' + decodeURIComponentSafe(h);
  }

  function displayPathFromUrl(u) {
    return decodePathname(u.pathname) + decodeSearch(u.search) + decodeHash(u.hash);
  }

  /** Path + query + hash, decoded for the URL card. Navigation still uses the raw URL. */
  function displayPath(raw) {
    try { return displayPathFromUrl(new URL(raw)); } catch (e) { return String(raw || ''); }
  }

  /** Full URL decoded for tooltip / expanded view. Host punycode becomes Unicode. */
  function displayHref(raw) {
    try {
      var u = new URL(raw);
      var host = punycodeToUnicode(u.hostname);
      var hostPort = host + (u.port ? ':' + u.port : '');
      return u.protocol + '//' + hostPort + displayPathFromUrl(u);
    } catch (e) {
      return String(raw || '');
    }
  }

  function snapOutOfPercent(s, i, dir) {
    if (i <= 0) return 0;
    if (i >= s.length) return s.length;
    var p = s.lastIndexOf('%', i);
    if (p >= 0 && i - p > 0 && i - p <= 2 && /%[0-9A-Fa-f]{0,2}$/.test(s.slice(p, Math.min(s.length, p + 3))) && p + 3 > i) {
      return dir < 0 ? p : Math.min(s.length, p + 3);
    }
    return i;
  }

  /** Middle ellipsis, always keep a trailing #fragment. Do not split a leftover %XX sequence. */
  function truncateMiddleKeepHash(s, maxChars) {
    s = String(s || '');
    if (!(maxChars > 0)) return '…';
    var hash = '', h = s.indexOf('#');
    if (h >= 0) { hash = s.slice(h); s = s.slice(0, h); }
    if (s.length + hash.length <= maxChars) return s + hash;
    var budget = maxChars - hash.length;
    if (budget <= 1) return '…' + hash;
    var inner = budget - 1;
    var head = Math.max(1, Math.ceil(inner * 0.6));
    var tail = inner - head;
    head = snapOutOfPercent(s, head, -1);
    var tailStart = tail > 0 ? snapOutOfPercent(s, s.length - tail, 1) : s.length;
    if (head >= tailStart) return s.slice(0, Math.max(1, budget - 1)) + '…' + hash;
    return s.slice(0, head) + '…' + s.slice(tailStart) + hash;
  }

  /** Middle-ellipsis a #fragment, always keeping the leading # and a trailing tail when there is room. */
  function truncateHashKeepEnds(hash, maxChars) {
    hash = String(hash || '');
    if (!hash) return '';
    if (hash.charAt(0) !== '#') hash = '#' + hash;
    if (!(maxChars > 0)) return '#';
    if (hash.length <= maxChars) return hash;
    if (maxChars <= 1) return '#';
    if (maxChars <= 2) return '#…';
    var body = hash.slice(1);
    var room = maxChars - 2;
    var head = Math.max(1, Math.ceil(room * 0.6));
    var tail = room - head;
    if (tail < 1) return '#' + body.slice(0, room) + '…';
    return '#' + body.slice(0, head) + '…' + body.slice(body.length - tail);
  }

  /** Fit a display path into at most two lines on el. The expanded dashed box is separate. */
  function fitTwoLines(el, path) {
    path = String(path || '');
    var line = parseFloat(window.getComputedStyle(el).lineHeight) || 16;
    var fits = function (s) {
      el.textContent = s;
      return el.scrollHeight <= line * 2 + 2;
    };
    if (fits(path)) return;
    var lo = 8, hi = path.length, best = truncateMiddleKeepHash(path, 8);
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var cut = truncateMiddleKeepHash(path, mid);
      if (fits(cut)) { best = cut; lo = mid + 1; } else hi = mid - 1;
    }
    if (!fits(best)) {
      var h = path.indexOf('#');
      var base = h >= 0 ? path.slice(0, h) : path;
      var hash = h >= 0 ? path.slice(h) : '';
      var shortBase = truncateMiddleKeepHash(base, 8);
      if (!hash) {
        best = shortBase;
      } else {
        best = shortBase + truncateHashKeepEnds(hash, 4);
        var flo = 2, fhi = hash.length;
        while (flo <= fhi) {
          var midh = (flo + fhi) >> 1;
          var cand = shortBase + truncateHashKeepEnds(hash, midh);
          if (fits(cand)) { best = cand; flo = midh + 1; } else fhi = midh - 1;
        }
        if (!fits(best)) {
          best = '…' + truncateHashKeepEnds(hash, 4);
          if (!fits(best)) best = '…#…';
        }
      }
    }
    el.textContent = best;
  }

  Object.assign(FT, { RETURN_KEY_LOCK_MS, rawTargetFromPage, readHashTarget, isSafeOpenUrl, returnUrl, listedDomainOf, displayHost, displayLetter, punycodeToUnicode, displayPath, displayHref, truncateMiddleKeepHash, truncateHashKeepEnds, fitTwoLines,  CONTINUE_MIN_LEFT_MS, unlockList, currentSpecies, pickNextSpecies, sampleGarden, ALL_SITES, breakFor, KNOWN_APP_NAMES, MS_PER_MIN, MS_PER_HOUR, MS_PER_DAY, MSG, CONTINUE_MINUTES, CONTINUE_COST, PAUSE_MINUTES, MAX_PAUSES, sessionLength, pauseLength, continueLength, isPaused, pauseLeft, clockBeforePause, focusElapsed, focusFraction, focusLeft, openWindows, windowFor, STORAGE_KEY, DURATIONS, PARTIAL_THRESHOLD, PARTIAL_LABEL, MAX_WILT, HISTORY_LIMIT, APP_NAME, MAX_SITES, MAX_DOMAIN_LENGTH, MAX_LABEL_LENGTH, domainProblem, siteLimitMessage, canWilt, EXPORT_SCHEMA, EXPORT_SCHEMA_VERSION, IMPORT_MAX_BYTES, BACKUP_KEY, buildExport, parseImport, LEGACY_SAMPLE_KEY, hasLegacyDemo, rewardFor, partialRewardFor, baseRewardFor, dropsFor, computeOutcome, costFor, speciesFor, speciesById, defaultState, normalizeState, dayKey, prevDay, streaks, continueIsFree, isPublicSuffix, hostOf, normalizeDomain, uniqueDomains, fmtClock, fmtMinutes, wholeMinutes, focusedMinutes, rewardsNow, originsFor, hostMatches });
})();
