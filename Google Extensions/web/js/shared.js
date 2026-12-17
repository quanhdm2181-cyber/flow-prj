(function () {
  'use strict';
  var FT = (window.FT = window.FT || {});
  // Shared constants and pure helpers for QFlou (web). Classic script: no ES modules, so it also works from file://.
  const STORAGE_KEY = 'flowtab-web';
  const DURATIONS = [10, 20, 30, 60]; // as in the Flow case study's "Focus duration" screen
  // This demo's own proposal for "what is not completed": ending early after 2/3 of the time keeps a partial reward.
  const PARTIAL_THRESHOLD = 2 / 3;
  const MAX_WILT = 3;
  const HISTORY_LIMIT = 300;
  const MS_PER_MIN = 60000;
  const DEMO_SPEED = 60; // demo mode: 1 focus minute = 1 real second
  // Round 2: "Continue anyway" opens only that (simulated) site for 5 focus minutes, then it is paused again.
  const CONTINUE_MINUTES = 5;
  const CONTINUE_COST = 1; // fixed cost per press, never escalates
  // Q36-06: with less than this much real time left, "Continue anyway" is not offered and never charges (the break
  // would end with the session before the site even opens).
  const CONTINUE_MIN_LEFT_MS = 2000;
  // Round 2: one "Pause 5 min" per session; paused time doesn't count toward the session.
  const PAUSE_MINUTES = 5;
  const MAX_PAUSES = 1;
  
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
    const t = typeof now === 'number' ? now : Date.now();
    const ids = ['oak', 'pine', 'cherry', 'birch', 'jacaranda'];
    const garden = ids.map((species, i) => ({ species, plantedAt: t - (ids.length - i) * 2 * 86400000 }));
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
      settings: { demo: false, sites: [...DEFAULT_SITES], lastMinutes: 20, fullScreen: false, sound: false, soundLevel: 'low' }, // 0.3.8: full screen on Start and the end sound are optional (off)
    };
  }
  
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const VALID_STATUS = ['completed', 'partial', 'incomplete'];
  const MAX_TIME = 8.64e15; // largest valid Date
  /** A usable timestamp: a finite number that makes a valid Date (FTW-002). */
  const isTime = (v) => isNum(v) && v >= 0 && v <= MAX_TIME;
  const toInt = (v, min, max) => (isNum(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min);
  const SPEEDS = [1, DEMO_SPEED];
  const speciesIds = () => SPECIES.map((x) => x.id);

  function cleanSession(x) {
    if (!isObj(x) || !isTime(x.startedAt) || !DURATIONS.includes(x.minutes)) return null;
    const speed = SPEEDS.includes(x.speed) ? x.speed : 1;
    const minutes = x.minutes;
    const len = (minutes * 60000) / speed;
    const pauseLen = (PAUSE_MINUTES * 60000) / speed;
    // FTW2-005: a pause only counts when its own start/end are valid. Otherwise the whole pause is
    // dropped (no lost turn, no extra minutes). The paused time is derived from those two stamps.
    const pauseOk = toInt(x.pauses, 0, MAX_PAUSES) > 0 && isTime(x.pausedAt) && isTime(x.pauseUntil)
      && x.pausedAt >= x.startedAt && x.pauseUntil >= x.pausedAt && x.pauseUntil - x.pausedAt <= pauseLen;
    const pauses = pauseOk ? 1 : 0;
    const pausedMs = pauseOk ? x.pauseUntil - x.pausedAt : 0;
    const endsAt = x.startedAt + len + pausedMs; // always derived, never trusted
    const seen = {};
    const allowed = Array.isArray(x.allowed)
      ? x.allowed.map((a) => (typeof a === 'string' ? { domain: a, until: endsAt } : a))
        .filter((a) => isObj(a) && isTime(a.until))
        .map((a) => ({ domain: normalizeDomain(a.domain), until: Math.min(a.until, endsAt) }))
        .filter((a) => a.domain && !seen[a.domain] && (seen[a.domain] = true))
        .slice(0, 100)
      : [];
    return {
      id: String(x.id || `s-${x.startedAt}`).slice(0, 40),
      minutes,
      speed,
      demo: !!x.demo,
      sample: !!x.sample,
      startedAt: x.startedAt,
      endsAt,
      distractions: toInt(x.distractions, 0, 1000),
      allowed, // round 2: [{ domain, until }] 5-minute "Continue anyway" windows
      pausedMs,
      pausedAt: pauseOk ? x.pausedAt : null,
      pauseUntil: pauseOk ? x.pauseUntil : null,
      pauses,
    };
  }

  // ---------- session time (round 2: pause-aware) ----------
  /** Real milliseconds of focus the session needs (demo mode runs 60x faster). */
  const sessionLength = (s) => (s.minutes * 60000) / s.speed;
  const pauseLength = (s) => (PAUSE_MINUTES * 60000) / s.speed;
  const continueLength = (s) => (CONTINUE_MINUTES * 60000) / s.speed;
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
  /** Sites opened with "Continue anyway" whose 5 minutes are still running. */
  const openWindows = (s, now = Date.now()) => (s ? s.allowed.filter((a) => a.until > now) : []);

  function cleanRecord(x) {
    if (!isObj(x) || !VALID_STATUS.includes(x.status) || !isTime(x.startedAt) || !isTime(x.endedAt) || !DURATIONS.includes(x.minutes)) return null;
    const endedAt = Math.max(x.startedAt, x.endedAt);
    return {
      id: String(x.id || `s-${x.startedAt}`).slice(0, 40),
      minutes: x.minutes,
      focusedMinutes: isNum(x.focusedMinutes) ? Math.min(x.minutes, Math.max(0, x.focusedMinutes)) : 0,
      startedAt: x.startedAt,
      endedAt,
      status: x.status,
      drops: toInt(x.drops, 0, 1000),
      distractions: toInt(x.distractions, 0, 1000),
      demo: !!x.demo,
      sample: !!x.sample,
      pauses: toInt(x.pauses, 0, MAX_PAUSES),
    };
  }

  function cleanEvent(e) {
    if (!isObj(e) || !VALID_STATUS.includes(e.type)) return null;
    const ids = speciesIds();
    return {
      type: e.type,
      drops: toInt(e.drops, 0, 1000),
      unlocked: Array.isArray(e.unlocked)
        ? e.unlocked.filter((u) => isObj(u) && ids.includes(u.species)).map((u) => ({ species: u.species, firstOfKind: !!u.firstOfKind })).slice(0, 50)
        : [],
      wiltBefore: toInt(e.wiltBefore, 0, MAX_WILT),
      wiltAfter: toInt(e.wiltAfter, 0, MAX_WILT),
      minutes: DURATIONS.includes(e.minutes) ? e.minutes : DURATIONS[0],
      distractions: toInt(e.distractions, 0, 1000),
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
    if (Array.isArray(set.sites)) {
      const seen = {};
      sites = set.sites.map(normalizeDomain).filter((x) => x && !seen[x] && (seen[x] = true)).slice(0, 100);
    }
    const ids = speciesIds();
    return {
      version: 1,
      drops: toInt(s.drops, 0, 1e5),
      totalDrops: toInt(s.totalDrops, 0, 1e9),
      garden: Array.isArray(s.garden)
        ? s.garden.filter((t) => isObj(t) && ids.includes(t.species)).map((t) => ({ species: t.species, plantedAt: isTime(t.plantedAt) ? t.plantedAt : 0 })).slice(0, 2000)
        : [],
      nextIndex: toInt(s.nextIndex, 0, 1e6),
      nextSpecies: ids.includes(s.nextSpecies) ? s.nextSpecies : null,
      wilt: toInt(s.wilt, 0, MAX_WILT),
      sessions: Array.isArray(s.sessions) ? s.sessions.map(cleanRecord).filter(Boolean).slice(0, HISTORY_LIMIT) : [],
      session: cleanSession(s.session),
      lastEvent: cleanEvent(s.lastEvent),
      settings: {
        demo: typeof set.demo === 'boolean' ? set.demo : d.settings.demo,
        sites,
        lastMinutes: DURATIONS.includes(set.lastMinutes) ? set.lastMinutes : d.settings.lastMinutes,
        fullScreen: set.fullScreen === true, // 0.3.8: off unless you turned it on
        sound: set.sound === true, // 0.3.8: the end-of-focus sound, off unless you turned it on
        soundLevel: ['low', 'medium', 'high'].includes(set.soundLevel) ? set.soundLevel : 'low',
      },
    };
  }

  function dayKey(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  
  function prevDay(key) {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d - 1, 12).getTime());
  }
  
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
        const [y, m, d] = cur.split('-').map(Number);
        cur = dayKey(new Date(y, m - 1, d + 1, 12).getTime());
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
  
  /** Turn "https://www.YouTube.com/watch?v=1" or "youtube.com" into "youtube.com". */
  function normalizeDomain(input) {
    if (typeof input !== 'string') return '';
    let v = input.trim().toLowerCase();
    if (!v) return '';
    try {
      if (!/^[a-z]+:\/\//.test(v)) v = `https://${v}`;
      const host = new URL(v).hostname.replace(/^www\./, '').replace(/\.$/, '');
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return '';
      // DNS limits (FTW-005): each label 1-63 characters, whole name at most 253.
      if (host.length > 253 || host.split('.').some((l) => l.length > 63)) return '';
      if (!/[a-z]/.test(host.split('.').pop())) return ''; // not an IP address
      if (PUBLIC_SUFFIXES.has(host)) return '';
      return host;
    } catch {
      return '';
    }
  }
  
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

  Object.assign(FT, { RETURN_KEY_LOCK_MS, MS_PER_MIN, rawTargetFromPage, readHashTarget, isSafeOpenUrl, returnUrl, listedDomainOf, displayHost, displayLetter, punycodeToUnicode, displayPath, displayHref, truncateMiddleKeepHash, truncateHashKeepEnds, fitTwoLines,  CONTINUE_MIN_LEFT_MS, unlockList, currentSpecies, pickNextSpecies, sampleGarden, CONTINUE_MINUTES, CONTINUE_COST, PAUSE_MINUTES, MAX_PAUSES, sessionLength, pauseLength, continueLength, isPaused, pauseLeft, clockBeforePause, focusElapsed, focusFraction, openWindows, STORAGE_KEY, DURATIONS, PARTIAL_THRESHOLD, MAX_WILT, HISTORY_LIMIT, DEMO_SPEED, SPECIES, DEFAULT_SITES, rewardFor, partialRewardFor, costFor, speciesFor, speciesById, defaultState, normalizeState, dayKey, streaks, isPublicSuffix, normalizeDomain, fmtClock });
})();
