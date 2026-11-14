// Flow Tab service worker: owns the focus timer (chrome.alarms), rewards and soft-block rules.
// All data stays in chrome.storage.local. No network requests are made.
import {
  STORAGE_KEY, DURATIONS, PARTIAL_THRESHOLD, MAX_WILT, HISTORY_LIMIT, DEMO_SPEED,
  defaultState, normalizeState, rewardFor, partialRewardFor, costFor, speciesFor,
  normalizeDomain,
} from './js/shared.js';

const ALARM = 'flow-session-end';

async function load() {
  const o = await chrome.storage.local.get(STORAGE_KEY);
  return normalizeState(o[STORAGE_KEY]);
}
async function save(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

// Serialize every read-modify-write so messages and alarms never race each other.
let queue = Promise.resolve();
function mutate(fn) {
  const run = queue.then(async () => {
    const state = await load();
    const result = await fn(state);
    await save(state);
    return result === undefined ? state : result;
  });
  queue = run.catch(() => {});
  return run;
}

// ---------- soft-block rules (session-scoped declarativeNetRequest) ----------
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function syncRules(state) {
  const existing = await chrome.declarativeNetRequest.getSessionRules();
  const removeRuleIds = existing.map((r) => r.id);
  const addRules = [];
  const s = state.session;
  if (s && state.settings.blocking) {
    const target = chrome.runtime.getURL('blocked.html');
    state.settings.sites
      .filter((d) => !s.allowed.includes(d))
      .forEach((domain, i) => {
        addRules.push({
          id: i + 1,
          priority: 1,
          action: { type: 'redirect', redirect: { regexSubstitution: `${target}#\\0` } },
          condition: {
            regexFilter: `^https?://([^/?#]*\\.)?${escapeRe(domain)}(:[0-9]+)?([/?#].*)?$`,
            resourceTypes: ['main_frame'],
          },
        });
      });
  }
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules });
}

// ---------- rewards ----------
function plantWhileAffordable(state, unlocked) {
  while (state.drops >= costFor(state.nextIndex)) {
    const species = speciesFor(state.nextIndex).id;
    const firstOfKind = !state.garden.some((t) => t.species === species);
    state.drops -= costFor(state.nextIndex);
    state.garden.push({ species, plantedAt: Date.now() });
    state.nextIndex += 1;
    state.wilt = 0;
    unlocked.push({ species, firstOfKind });
  }
}

/**
 * Close the active session.
 * - completed: full reward (minus 1 drop per "continue anyway", never below 1), heals the wilted tree.
 * - gave up after >= 2/3 of the time: "partial", half reward, no wilting.
 * - gave up earlier: "incomplete", no drops from this session and the growing tree wilts one level.
 * Banked drops and planted trees are never taken away.
 */
function finish(state, reason) {
  const s = state.session;
  if (!s) return null;
  const now = Date.now();
  const endedAt = reason === 'completed' ? Math.min(now, s.endsAt) : now;
  const fraction = Math.min(1, (endedAt - s.startedAt) / (s.endsAt - s.startedAt));
  let status;
  let drops = 0;
  if (reason === 'completed') {
    status = 'completed';
    drops = Math.max(1, rewardFor(s.minutes) - s.distractions);
  } else if (fraction >= PARTIAL_THRESHOLD) {
    status = 'partial';
    drops = Math.max(0, partialRewardFor(s.minutes) - s.distractions);
  } else {
    status = 'incomplete';
  }
  const wiltBefore = state.wilt;
  if (status === 'completed') state.wilt = 0;
  if (status === 'incomplete') state.wilt = Math.min(MAX_WILT, state.wilt + 1);
  state.drops += drops;
  state.totalDrops += drops;
  const unlocked = [];
  plantWhileAffordable(state, unlocked);
  const record = {
    id: s.id,
    minutes: s.minutes,
    focusedMinutes: Math.round(s.minutes * fraction * 10) / 10,
    startedAt: s.startedAt,
    endedAt,
    status,
    drops,
    distractions: s.distractions,
    demo: s.demo,
  };
  state.sessions = [record, ...state.sessions].slice(0, HISTORY_LIMIT);
  state.session = null;
  state.lastEvent = {
    type: status, drops, unlocked, wiltBefore, wiltAfter: state.wilt,
    minutes: s.minutes, distractions: s.distractions, at: now, seen: false,
  };
  return record;
}

async function afterFinish(state, record) {
  await chrome.alarms.clear(ALARM);
  await syncRules(state);
  if (record && record.status === 'completed') {
    const tree = state.lastEvent.unlocked.length ? ' A new tree is ready in your garden!' : '';
    chrome.notifications.create(`flow-${record.id}`, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'Focus complete 🌱',
      message: `+${record.drops} water drops.${tree}`,
      priority: 0,
    });
  }
}

async function reconcile() {
  // Everything (alarm + rules) happens inside the queue so it never races a "distraction" message.
  return mutate(async (st) => {
    if (st.session && Date.now() >= st.session.endsAt) {
      const record = finish(st, 'completed');
      await afterFinish(st, record);
      return;
    }
    if (st.session) {
      const alarm = await chrome.alarms.get(ALARM);
      if (!alarm) await chrome.alarms.create(ALARM, { when: st.session.endsAt });
    }
    await syncRules(st);
  });
}

// ---------- demo data ----------
function seedState(current) {
  const st = defaultState();
  st.settings = { ...current.settings };
  const now = new Date();
  const at = (daysAgo, hour, min) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, hour, min).getTime();
  const plan = [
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
  const startOfToday = at(0, 0, 0);
  st.sessions = plan.map(([d, h, m, minutes, status, distractions], i) => {
    // Today's sample session always ends in the past (about 2 h ago, or right after midnight).
    const startedAt = h === null
      ? Math.min(now.getTime() - minutes * 60000, Math.max(startOfToday, now.getTime() - 2 * 3600000))
      : at(d, h, m);
    const fraction = status === 'completed' ? 1 : status === 'partial' ? 0.8 : 0.3;
    const drops = status === 'completed' ? Math.max(1, rewardFor(minutes) - distractions)
      : status === 'partial' ? Math.max(0, partialRewardFor(minutes) - distractions) : 0;
    return {
      id: `seed-${i}`, minutes, focusedMinutes: Math.round(minutes * fraction),
      startedAt, endedAt: startedAt + minutes * fraction * 60000,
      status, drops, distractions, demo: false,
    };
  });
  st.garden = ['oak', 'pine', 'cherry', 'birch'].map((species, i) => ({ species, plantedAt: at(12 - i * 3, 12, 0) }));
  st.nextIndex = 4;
  st.drops = 26;
  st.totalDrops = st.sessions.reduce((a, x) => a + x.drops, 0);
  return st;
}

// ---------- messages ----------
// Note: with use_dynamic_url, runtime.getURL('blocked.html') returns the per-session dynamic URL,
// while the page reports its static chrome-extension://<id>/ URL, so compare against the static origin.
const EXTENSION_ORIGIN = `chrome-extension://${chrome.runtime.id}/`;
const BLOCKED_PAGE = `${EXTENSION_ORIGIN}blocked.html`;

async function handle(msg, sender) {
  // Only our own pages may talk to the worker. "distraction" must come from the pause page
  // shown as a top-level tab (never from an iframe), so it can't be clickjacked.
  if (!sender || sender.id !== chrome.runtime.id || !String(sender.url || '').startsWith(EXTENSION_ORIGIN)) {
    throw new Error('Unauthorized sender');
  }
  if (msg && msg.type === 'distraction' && (!String(sender.url).startsWith(BLOCKED_PAGE) || sender.frameId !== 0 || !sender.tab)) {
    throw new Error('Unauthorized sender');
  }
  switch (msg && msg.type) {
    case 'state':
      return reconcile();
    case 'start':
      return mutate(async (st) => {
        if (st.session) return;
        const minutes = DURATIONS.includes(msg.minutes) ? msg.minutes : 20;
        const speed = st.settings.demo ? DEMO_SPEED : 1;
        const startedAt = Date.now();
        st.session = {
          id: `s-${startedAt}`, minutes, speed, demo: st.settings.demo,
          startedAt, endsAt: startedAt + (minutes * 60000) / speed,
          distractions: 0, allowed: [],
        };
        st.lastEvent = null;
        await chrome.alarms.create(ALARM, { when: st.session.endsAt });
        await syncRules(st);
      });
    case 'giveup':
      return mutate(async (st) => {
        if (!st.session) return;
        // If time is already up (dialog left open, late alarm), it is a completed session.
        const record = finish(st, Date.now() >= st.session.endsAt ? 'completed' : 'gaveup');
        await afterFinish(st, record);
      });
    case 'distraction':
      return mutate(async (st) => {
        if (!st.session || Date.now() >= st.session.endsAt) return;
        const domain = normalizeDomain(msg.domain);
        const site = domain && st.settings.sites.find((d) => domain === d || domain.endsWith(`.${d}`));
        if (!site) throw new Error('Not a site on your list.');
        if (!st.session.allowed.includes(site)) st.session.allowed.push(site);
        st.session.distractions += 1;
        await syncRules(st);
      });
    case 'ack':
      return mutate((st) => { if (st.lastEvent) st.lastEvent.seen = true; });
    case 'settings':
      return mutate(async (st) => {
        const next = { ...st.settings };
        if (typeof msg.demo === 'boolean' && !st.session) next.demo = msg.demo;
        if (typeof msg.blocking === 'boolean') next.blocking = msg.blocking;
        if (Array.isArray(msg.sites)) {
          next.sites = [...new Set(msg.sites.map(normalizeDomain).filter(Boolean))].slice(0, 100);
        }
        st.settings = next;
        await syncRules(st);
      });
    case 'seed':
      return mutate(async (st) => {
        if (st.session) throw new Error('Finish or end your focus session first.');
        const fresh = seedState(st);
        Object.keys(st).forEach((k) => delete st[k]);
        Object.assign(st, fresh);
        await chrome.alarms.clear(ALARM);
        await syncRules(st);
      });
    case 'reset':
      return mutate(async (st) => {
        if (st.session) throw new Error('Finish or end your focus session first.');
        const fresh = defaultState();
        fresh.settings = { ...st.settings, sites: [...st.settings.sites] }; // keep site list, pausing switch and demo mode
        Object.keys(st).forEach((k) => delete st[k]);
        Object.assign(st, fresh);
        await chrome.alarms.clear(ALARM);
        await syncRules(st);
      });
    default:
      throw new Error(`Unknown message ${msg && msg.type}`);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg, sender).then(
    (state) => sendResponse({ ok: true, state }),
    (err) => sendResponse({ ok: false, error: String(err && err.message ? err.message : err) }),
  );
  return true; // async response
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) reconcile();
});

chrome.notifications.onClicked.addListener((id) => {
  chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
  chrome.notifications.clear(id);
});

chrome.runtime.onStartup.addListener(reconcile);
chrome.runtime.onInstalled.addListener(async () => {
  const o = await chrome.storage.local.get(STORAGE_KEY);
  if (!o[STORAGE_KEY]) await save(defaultState());
  await reconcile();
});

