// Shared constants and pure helpers for Flow Tab (used by the service worker and pages).
export const STORAGE_KEY = 'flow';
export const DURATIONS = [10, 20, 30, 60]; // as in the Flow case study's "Focus duration" screen
// This demo's own proposal for "what is not completed": ending early after 2/3 of the time keeps a partial reward.
export const PARTIAL_THRESHOLD = 2 / 3;
export const MAX_WILT = 3;
export const HISTORY_LIMIT = 300;
export const DEMO_SPEED = 60; // demo mode: 1 focus minute = 1 real second

export const SPECIES = [
  { id: 'oak', name: 'Meadow Oak', blurb: 'Round, steady and patient.' },
  { id: 'pine', name: 'Morning Pine', blurb: 'Tall tiers of quiet focus.' },
  { id: 'cherry', name: 'Cherry Blossom', blurb: 'Blooms after a calm streak.' },
  { id: 'birch', name: 'Silver Birch', blurb: 'Light, bright and resilient.' },
  { id: 'jacaranda', name: 'Lilac Jacaranda', blurb: 'A soft purple canopy.' },
  { id: 'lemon', name: 'Lemon Tree', blurb: 'Sunny fruit from deep work.' },
];

export const DEFAULT_SITES = [
  'youtube.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'reddit.com',
];

/** Drops for a full session: 1 drop per 5 focus minutes (10 → 2, 20 → 4, 30 → 6, 60 → 12). */
export const rewardFor = (minutes) => Math.max(1, Math.round(minutes / 5));
/** Partial reward when giving up after 2/3 of the session: half, rounded down, at least 1. */
export const partialRewardFor = (minutes) => Math.max(1, Math.floor(rewardFor(minutes) / 2));
/** Drops needed for the n-th tree (0-based): 10, 15, 20, 25, 30, 30, ... */
export const costFor = (n) => Math.min(30, 10 + 5 * n);
export const speciesFor = (n) => SPECIES[n % SPECIES.length];
export const speciesById = (id) => SPECIES.find((s) => s.id === id) || SPECIES[0];

export function defaultState() {
  return {
    version: 1,
    drops: 0,
    totalDrops: 0,
    garden: [], // [{ species, plantedAt }]
    nextIndex: 0, // index of the tree currently growing
    wilt: 0, // 0..3, wilt level of the growing tree
    sessions: [], // history, newest first
    session: null, // active focus session
    lastEvent: null, // last result to celebrate in the UI
    settings: { demo: false, blocking: true, sites: [...DEFAULT_SITES] },
  };
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const VALID_STATUS = ['completed', 'partial', 'incomplete'];

function cleanSession(x) {
  if (!isObj(x) || !isNum(x.startedAt) || !isNum(x.endsAt) || !isNum(x.minutes) || !isNum(x.speed)) return null;
  if (x.endsAt <= x.startedAt || x.speed <= 0) return null;
  return {
    ...x,
    id: String(x.id || `s-${x.startedAt}`),
    demo: !!x.demo,
    distractions: isNum(x.distractions) ? Math.max(0, x.distractions) : 0,
    allowed: Array.isArray(x.allowed) ? x.allowed.filter((d) => typeof d === 'string' && d) : [],
  };
}

/** Validate every field so a damaged or old storage object can never break the UI. */
export function normalizeState(s) {
  const d = defaultState();
  if (!isObj(s)) return d;
  const set = isObj(s.settings) ? s.settings : {};
  const sites = Array.isArray(set.sites) ? set.sites.filter((x) => typeof x === 'string' && x) : d.settings.sites;
  const ids = SPECIES.map((x) => x.id);
  return {
    version: 1,
    drops: isNum(s.drops) ? Math.max(0, Math.floor(s.drops)) : 0,
    totalDrops: isNum(s.totalDrops) ? Math.max(0, Math.floor(s.totalDrops)) : 0,
    garden: Array.isArray(s.garden)
      ? s.garden.filter((t) => isObj(t) && ids.includes(t.species)).map((t) => ({ species: t.species, plantedAt: isNum(t.plantedAt) ? t.plantedAt : 0 }))
      : [],
    nextIndex: isNum(s.nextIndex) ? Math.max(0, Math.floor(s.nextIndex)) : 0,
    wilt: isNum(s.wilt) ? Math.min(MAX_WILT, Math.max(0, Math.floor(s.wilt))) : 0,
    sessions: Array.isArray(s.sessions)
      ? s.sessions.filter((x) => isObj(x) && VALID_STATUS.includes(x.status) && isNum(x.startedAt) && isNum(x.endedAt) && isNum(x.minutes))
        .map((x) => ({ ...x, drops: isNum(x.drops) ? x.drops : 0, distractions: isNum(x.distractions) ? x.distractions : 0, focusedMinutes: isNum(x.focusedMinutes) ? x.focusedMinutes : 0, demo: !!x.demo }))
      : [],
    session: cleanSession(s.session),
    lastEvent: isObj(s.lastEvent) && typeof s.lastEvent.type === 'string' ? { ...s.lastEvent, unlocked: Array.isArray(s.lastEvent.unlocked) ? s.lastEvent.unlocked : [] } : null,
    settings: {
      demo: typeof set.demo === 'boolean' ? set.demo : d.settings.demo,
      blocking: typeof set.blocking === 'boolean' ? set.blocking : d.settings.blocking,
      sites,
    },
  };
}

export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function prevDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1, 12).getTime());
}

/** Day streaks count consecutive local days with at least one completed session. */
export function streaks(sessions, now = Date.now()) {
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
export const isPublicSuffix = (host) => PUBLIC_SUFFIXES.has(host);

/** Turn "https://www.YouTube.com/watch?v=1" or "youtube.com" into "youtube.com". */
export function normalizeDomain(input) {
  let v = String(input || '').trim().toLowerCase();
  if (!v) return '';
  try {
    if (!/^[a-z]+:\/\//.test(v)) v = `https://${v}`;
    const host = new URL(v).hostname.replace(/^www\./, '').replace(/\.$/, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return '';
    if (PUBLIC_SUFFIXES.has(host)) return '';
    return host;
  } catch {
    return '';
  }
}

export const originsFor = (domain) => [`*://${domain}/*`, `*://*.${domain}/*`];

export function fmtClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
