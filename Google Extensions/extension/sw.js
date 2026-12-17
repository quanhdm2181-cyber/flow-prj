// QFlou service worker. It never changes your garden: the New Tab page and the pause page run the session
// engine (js/engine.js). This worker only reacts to the saved state:
//  - keeps the declarativeNetRequest session rules in step with it (listed sites -> blocked.html while a focus
//    session runs, except during the shared 5-minute break that "Continue anyway" starts),
//  - 0.3.5 Tab guard: when you switch to a tab (or a window) that already shows a listed site, and no break is
//    running, that tab is sent to the pause page too (also during Pause). Without the "tabs" permission Chrome only
//    shows this worker the address of tabs on sites you allowed, so other tabs, New Tab and chrome:// pages are
//    never seen or touched,
//  - wakes up when something changes by time (session end, the break running out),
//  - when the break runs out, sends tabs still open on a listed site back to the pause page,
//  - shows a countdown on the toolbar button (the break, otherwise the focus time left); the badge turns orange in
//    the last 30 seconds of the break,
//  - if you turned notifications on (optional permission): one gentle note the first time in a session you go to a
//    listed site, one 30 seconds before the break ends, and one when a session's time is up,
//  - 0.3.8: shows ✓ on the toolbar button when a session is completed (until a garden tab is on screen, at most
//    10 minutes), tells open garden tabs that the time is up, brings an open garden tab to the front when you click
//    the toolbar button or the "Focus complete" note, and keeps the id of your last ordinary tab ('workTab') for the
//    garden's "Back to browser" button, only while a session runs.
// No network requests, no content scripts, no history. Only sites you allowed are ever touched. No address and no
// tab switch is ever stored; see the chrome.storage.session keys below.
importScripts('js/shared.js');

const KEY = FT.STORAGE_KEY;
const ALARM = 'flow-next';
const SKIPPED = 'skipped'; // chrome.storage.session: listed sites whose pause rule Chrome refused (0.3.3, Q33-001)
const SEEN = 'openWindows'; // chrome.storage.session (memory only): 5-minute windows seen open, "domain@until"
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The session that is running and your site list (old demo/sample data is left out by FT.normalizeState). */
async function readState() {
  const o = await chrome.storage.local.get(KEY);
  const st = FT.normalizeState(o[KEY]);
  return { session: st.session, lastEvent: st.lastEvent, last: st.sessions[0] || null, sites: st.settings.sites };
}

const hasAccess = (domain) => chrome.permissions.contains({ origins: FT.originsFor(domain) }).catch(() => false);

function ruleFor(domain, id) {
  return {
    id,
    _domain: domain, // checked by applyRules, removed before the rule goes to Chrome
    priority: 1,
    // \0 = the full address you tried to open; it only travels in the pause page's own #fragment and is never stored.
    action: { type: 'redirect', redirect: { regexSubstitution: `${chrome.runtime.getURL('blocked.html')}#\\0` } },
    condition: {
      // FTX-003: an optional user@ (userinfo) part before the host is matched too.
      regexFilter: `^https?://([^/?#@]*@)?([^/?#@]*\\.)?${escapeRe(domain)}(:[0-9]+)?([/?#].*)?$`,
      resourceTypes: ['main_frame'],
    },
  };
}

/**
 * 0.3.3 (LOAD-50K R1): Chrome rejects a whole updateSessionRules batch if one rule is invalid, which used to leave
 * no site paused at all. Each rule is checked first; if the batch still fails, the rules are added in halves until
 * every rule Chrome refuses is isolated, so every valid site is still paused. Skipped ones are noted in
 * self.lastRuleSkips (and the console), never thrown.
 */
function ruleLooksValid(r) {
  const d = r && r._domain;
  return typeof d === 'string' && FT.normalizeDomain(d) === d && d.length <= FT.MAX_DOMAIN_LENGTH;
}
async function applyRules(removeRuleIds, rules) {
  const skipped = rules.filter((r) => !ruleLooksValid(r)).map((r) => r._domain);
  const valid = rules.filter(ruleLooksValid);
  const domainOf = new Map(valid.map((r) => [r.id, r._domain]));
  const good = valid.map((r) => { const c = Object.assign({}, r); delete c._domain; return c; });
  const dnr = chrome.declarativeNetRequest;
  try {
    await dnr.updateSessionRules({ removeRuleIds, addRules: good });
  } catch (e) {
    await dnr.updateSessionRules({ removeRuleIds }).catch(() => {});
    const addSet = async (set) => {
      if (!set.length) return;
      try { await dnr.updateSessionRules({ addRules: set }); } catch (err) {
        if (set.length === 1) { skipped.push(domainOf.get(set[0].id)); return; }
        const h = set.length >> 1;
        await addSet(set.slice(0, h));
        await addSet(set.slice(h));
      }
    };
    await addSet(good);
  }
  self.lastRuleSkips = skipped;
  // Q33-001: Settings shows these sites as "can't be paused" (chrome.storage.session 'skipped', a list of domains).
  const list = skipped.filter((d) => typeof d === 'string').slice(0, FT.MAX_SITES);
  const cur = (await chrome.storage.session.get(SKIPPED))[SKIPPED] || [];
  if (list.length) {
    if (JSON.stringify(cur) !== JSON.stringify(list)) await chrome.storage.session.set({ [SKIPPED]: list });
    console.warn('QFlou skipped pause rules Chrome would not accept', list);
  } else if (cur.length) await chrome.storage.session.remove(SKIPPED);
  return skipped;
}
let wakeTimer = null;
async function doSync() {
  const { session: s, lastEvent, last, sites } = await readState();
  const now = Date.now();
  const active = !!s && now < s.endsAt;
  // 1) rules: every listed site you allowed, unless its 5-minute window is open. Sites stay paused during Pause.
  const paused = active ? sites.filter((d) => !FT.windowFor(s, d, now)) : [];
  const allowedAccess = await Promise.all(paused.map(hasAccess));
  const addRules = paused.filter((d, i) => allowedAccess[i]).map((d, i) => ruleFor(d, i + 1));
  const existing = await chrome.declarativeNetRequest.getSessionRules();
  await applyRules(existing.map((r) => r.id), addRules);

  // 2) the shared break just ran out: tabs still on a listed site go back to the pause page.
  const seenObj = await chrome.storage.session.get(SEEN);
  const seen = new Set(seenObj[SEEN] || []);
  const open = active ? FT.openWindows(s, now) : [];
  const expired = active ? s.allowed.filter((a) => a.until <= now && seen.has(`${a.domain}@${a.until}`)) : [];
  if (open.length) await chrome.storage.session.set({ [SEEN]: open.map((a) => `${a.domain}@${a.until}`) });
  else if (seen.size) await chrome.storage.session.remove(SEEN); // nothing open: keep no note at all
  if (expired.length && chrome.notifications) chrome.notifications.clear(WARN_ID).catch(() => {});
  if (expired.length && !FT.breakFor(s, now)) {
    for (const d of sites) {
      if (!(await hasAccess(d))) continue;
      let tabs = [];
      // No "tabs" permission: tabs.query only matches (and shows the address of) sites you allowed.
      try { tabs = await chrome.tabs.query({ url: FT.originsFor(d) }); } catch (e) { tabs = []; }
      for (const t of tabs) {
        if (!t.url || !/^https?:/i.test(t.url)) continue;
        chrome.tabs.update(t.id, { url: `${chrome.runtime.getURL('blocked.html')}?again=1#${t.url}` }).catch(() => {});
      }
    }
  }

  // 2b) 0.3.5: outside a running session the Tab guard keeps no note at all.
  if (!active) await chrome.storage.session.remove(['guardPrev', 'guardNotified']);
  else await seedGuardPrev(sites);
  // 0.3.8 (Q1-001): like the Tab guard notes, 'workTab' exists only while a session runs. Removed whenever no
  // session is running, on every sync, not only on the running -> ended change: the worker may have been asleep
  // or restarted when the session ended, so no in-memory "was running" flag is used.
  if (!active) await chrome.storage.session.remove(WORK_TAB);
  // 0.3.8: the time is up but no garden tab has settled the session yet: tell open garden tabs at once (a tab in the
  // background runs its timers slowly), so the result, and the sound if you turned it on, come on time.
  if (s && now >= s.endsAt) chrome.runtime.sendMessage({ type: 'focus-done', id: s.id }).catch(() => {});

  // 3) "Focus complete" notification, once per session. The session may already have been settled by an open
  //    QFlou tab (then lastEvent says it was completed just now).
  let done = null;
  if (s && now >= s.endsAt) done = { id: s.id, minutes: s.minutes };
  else if (!s && last && lastEvent && lastEvent.type === 'completed' && !lastEvent.seen && now - lastEvent.at < 120000) {
    done = { id: last.id, minutes: last.minutes };
  }
  if (done) await notifyDone(done);

  // 4) toolbar badge (UX-09): the 5-minute window running out first, else the focus time left; 0.3.8: ✓ after a
  //    completed session.
  const badgeNext = await updateBadge(s, open, now, active, await doneMark(s, lastEvent, last, now));
  // 4b) 0.3.2: a heads-up 30 seconds before a 5-minute window ends (only if notifications are on).
  const ending = open.filter((a) => a.until - now <= WARN_MS && a.until < s.endsAt);
  if (ending.length) await notifyEnding(ending.sort((a, b) => a.until - b.until)[0]);
  // 4c) 0.3.3 (Q32-002): once that window has ended (or the session did), the heads-up note is removed.
  await forgetWarned(open);

  // 5) next wake-up: the session end, the next window to run out, or the next badge change.
  clearTimeout(wakeTimer);
  const next = active ? Math.min(s.endsAt, badgeNext, ...open.map((a) => a.until)) : badgeNext; // 0.3.8: ✓ ends at +10 min
  if (next === Infinity) { await chrome.alarms.clear(ALARM); return; }
  await chrome.alarms.create(ALARM, { when: Math.max(now + 1000, next + 50) });
  // chrome.alarms can fire up to ~30 s late in a packed extension, so a short timer backs the alarm up while the
  // worker is awake (the 30-second heads-up and the last badge steps rely on it).
  if (next - now < 60000) wakeTimer = setTimeout(sync, Math.max(0, next - now) + 50);
}

/** Badge text: "4m" ... "1m", then "50s" ... "10s". */
function badgeLabel(clockMs) {
  if (clockMs >= 60000) return { text: `${Math.ceil(clockMs / 60000)}m`, step: clockMs - (Math.ceil(clockMs / 60000) - 1) * 60000 };
  const tens = Math.max(1, Math.ceil(clockMs / 10000));
  return { text: `${tens * 10}s`, step: clockMs - (tens - 1) * 10000 };
}
const WARN_MS = 30000; // 0.3.2: the last 30 seconds of a 5-minute "Continue anyway" window
const WARN_ID = 'flow-ending';
/** "10:15 PM" in the browser's own locale and time zone. */
const clockTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
let lastBadge = '';
const WORK_TAB = 'workTab'; // chrome.storage.session: one tab id, never an address or a title
const DONE_SEEN = 'doneSeen'; // chrome.storage.session: the completed session a garden tab has shown since (one id)
const DONE_MS = 10 * 60000; // ✓ stays at most 10 minutes after the session's end
/** 0.3.8: { id, until } when the toolbar button should show ✓: a completed session (settled or not yet settled by a
    garden tab) whose result hasn't been seen, no garden tab has been on screen since, ended less than 10 minutes ago. */
async function doneMark(s, lastEvent, last, now) {
  let id = null, end = 0;
  if (s && now >= s.endsAt) { id = s.id; end = s.endsAt; }
  else if (!s && last && last.status === 'completed' && lastEvent && lastEvent.type === 'completed' && !lastEvent.seen) {
    id = last.id; end = last.endedAt || lastEvent.at || 0;
  }
  if (!id || now - end >= DONE_MS) return null;
  const o = await chrome.storage.session.get(DONE_SEEN);
  if (o[DONE_SEEN] === id) return null;
  return { id, until: end + DONE_MS };
}
async function updateBadge(s, open, now, active, done) {
  let text = '';
  let color = '#7EAE1C';
  let textColor = '#FFFFFF';
  let title = FT.APP_NAME + ': open your garden';
  let next = Infinity;
  if (active) {
    const win = open.slice().sort((a, b) => a.until - b.until)[0];
    if (win) {
      const left = win.until - now;
      const l = badgeLabel(left);
      text = l.text;
      // A window that ends together with the session never pauses the site again, so it gets no warning.
      if (left <= WARN_MS && win.until < s.endsAt) {
        // 0.3.2: last 30 seconds: the badge turns orange (white text, 4.6:1) so the change is visible at a glance.
        color = '#C2410C'; textColor = '#FFFFFF';
        title = `${FT.APP_NAME}: your sites pause again in ${text} (at ${clockTime(win.until)})`;
      } else {
        color = '#F0D96A'; textColor = '#4A3B00';
        title = `${FT.APP_NAME}: break until ${clockTime(win.until)} (${text} left)`;
      }
      next = now + Math.max(200, l.step);
      if (left > WARN_MS) next = Math.min(next, win.until - WARN_MS);
    } else if (FT.isPaused(s, now)) {
      text = 'II'; color = '#8B8F80';
      title = FT.APP_NAME + ': session paused';
      next = s.pauseUntil;
    } else {
      const l = badgeLabel(FT.focusLeft(s, now));
      text = l.text;
      title = `${FT.APP_NAME}: ${text} of focus left`;
      next = now + Math.max(200, l.step);
    }
  } else if (done) {
    text = '✓'; // same green as the countdown
    title = `${FT.APP_NAME}: Focus complete · open your garden`;
    next = done.until;
  }
  const key = `${text}|${color}|${title}`;
  if (key !== lastBadge) {
    lastBadge = key;
    await chrome.action.setBadgeText({ text });
    if (text) {
      await chrome.action.setBadgeBackgroundColor({ color });
      if (chrome.action.setBadgeTextColor) await chrome.action.setBadgeTextColor({ color: textColor });
    }
    await chrome.action.setTitle({ title });
  }
  return next;
}
// The toolbar button opens your garden (no popup, no extra permission). 0.3.8: a garden tab that is already open is
// brought to the front instead of opening another one: chrome.runtime.getContexts lists this extension's own pages
// (Chrome 116+, the manifest's minimum), so no "tabs" permission is needed.
const GARDEN_URL = chrome.runtime.getURL('newtab.html');
async function gardenTabs() {
  let ctx = [];
  try { ctx = await chrome.runtime.getContexts({ contextTypes: ['TAB'] }); } catch (e) { ctx = []; }
  return ctx.filter((c) => typeof c.tabId === 'number' && c.tabId >= 0 && typeof c.documentUrl === 'string'
    && c.documentUrl.split(/[?#]/)[0] === GARDEN_URL);
}
async function openGarden() {
  const found = await gardenTabs();
  const tabs = [];
  for (const c of found) { try { tabs.push(await chrome.tabs.get(c.tabId)); } catch (e) { /* closed meanwhile */ } }
  if (!tabs.length) { await chrome.tabs.create({ url: GARDEN_URL }).catch(() => {}); return; }
  const w = await chrome.windows.getLastFocused().catch(() => null);
  const pick = tabs.find((t) => t.active && w && t.windowId === w.id) || tabs.find((t) => t.active) || tabs[0];
  await chrome.tabs.update(pick.id, { active: true }).catch(() => {});
  await chrome.windows.update(pick.windowId, { focused: true }).catch(() => {});
}
chrome.action.onClicked.addListener(() => { openGarden().catch(() => {}); });

const NOTIFIED = 'notified'; // chrome.storage.session: the last session we notified about
async function notifyDone(done) {
  // Optional permission: nothing happens unless you turned notifications on.
  const allowed = await chrome.permissions.contains({ permissions: ['notifications'] }).catch(() => false);
  if (!allowed || !chrome.notifications) return;
  const o = await chrome.storage.session.get(NOTIFIED);
  if (o[NOTIFIED] === done.id) return;
  await chrome.storage.session.set({ [NOTIFIED]: done.id });
  chrome.notifications.create('flow-done', {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'Focus complete 🌱',
    message: `Your ${done.minutes}-min focus is done. Open a new tab to see your garden.`,
    priority: 1,
  }).catch(() => {});
}
const WARNED = 'warned'; // chrome.storage.session: the last window we sent the 30-second heads-up for, "domain@until"
/** 0.3.3 (Q32-002): drop the 'warned' note when the window it was for is no longer open. */
async function forgetWarned(open) {
  const o = await chrome.storage.session.get('warned');
  const key = o.warned;
  if (key && !open.some((a) => `${a.domain}@${a.until}` === key)) await chrome.storage.session.remove('warned');
}
async function notifyEnding(win) {
  // Optional permission: nothing happens unless you turned notifications on. No new permission is asked for this.
  const allowed = await chrome.permissions.contains({ permissions: ['notifications'] }).catch(() => false);
  if (!allowed || !chrome.notifications) return;
  const key = `${win.domain}@${win.until}`;
  const o = await chrome.storage.session.get(WARNED);
  if (o[WARNED] === key) return;
  await chrome.storage.session.set({ [WARNED]: key });
  const secs = Math.max(1, Math.ceil((win.until - Date.now()) / 1000));
  chrome.notifications.create(WARN_ID, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: `Your break ends in ${secs} s`,
    message: `Your 5 minutes end at ${clockTime(win.until)}. Then your listed sites are paused again until your focus ends.`,
    priority: 1,
  }).catch(() => {});
}
function listenToNotifications() {
  if (!chrome.notifications || listenToNotifications.done) return;
  listenToNotifications.done = true;
  chrome.notifications.onClicked.addListener((id) => {
    // 0.3.5: the Tab guard note only informs; clicking it just closes it.
    if (id !== GUARD_NOTE_ID) openGarden().catch(() => {}); // 0.3.8: an open garden tab comes to the front
    chrome.notifications.clear(id);
  });
}
listenToNotifications();

// Every sync runs after the previous one, so rules are never written by two runs at once.
let chain = Promise.resolve();
function sync() {
  chain = chain.then(doSync).catch((e) => { self.lastSyncError = String(e && e.stack || e); console.warn('QFlou sync problem', e); });
  return chain;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[KEY]) return;
  // FTX-001: "Delete all data" removed the garden: drop the working notes too. sync() then removes every
  // pausing rule, the wake-up alarm and the badge, because there is no session any more.
  if (changes[KEY] && changes[KEY].newValue === undefined) {
    chain = chain.then(() => chrome.storage.session.clear()).then(() => chrome.alarms.clearAll()).catch(() => {});
  }
  sync();
});
chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) sync(); });
chrome.permissions.onAdded.addListener(() => { listenToNotifications(); sync(); });
chrome.permissions.onRemoved.addListener(() => sync());
chrome.runtime.onStartup.addListener(() => sync());
chrome.runtime.onInstalled.addListener(() => sync());
// Pages ask for a sync (and wait for it) before navigating, e.g. right after "Continue anyway".
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg) return false;
  // 0.3.5: the pause page reports that you arrived on a listed site (for the one gentle note per session).
  if (msg.type === 'guard-hit') { notifyGuard(msg.domain).then(() => sendResponse({ ok: true })); return true; }
  // 0.3.8: a garden tab is on screen: the ✓ of a completed session goes away.
  if (msg.type === 'garden-visible') { gardenSeen().then(() => sendResponse({ ok: true })); return true; }
  if (msg.type !== 'sync') return false;
  sync().then(() => sendResponse({ ok: true }));
  return true;
});

async function gardenSeen() {
  const { session: s, last } = await readState();
  const now = Date.now();
  const id = s && now >= s.endsAt ? s.id : (!s && last ? last.id : null);
  if (id) await chrome.storage.session.set({ [DONE_SEEN]: id });
  await sync();
}

// ---------- 0.3.8: the last ordinary tab ('workTab') for "Back to browser" ----------
// One tab id in chrome.storage.session (memory only, gone when the browser closes). Written when a tab you stay on
// for a moment is an ordinary page: not one of QFlou's own pages (garden, pause page) and not a page whose address
// Chrome shows as non-web (chrome://, file:, other extensions). Without the "tabs" permission most addresses are
// hidden; those tabs count as ordinary pages. The address itself is never stored. Separate from the Tab guard.
const WORK_GRACE_MS = 300;
async function ownTabIds() {
  let ctx = [];
  try { ctx = await chrome.runtime.getContexts({ contextTypes: ['TAB'] }); } catch (e) { ctx = []; }
  return new Set(ctx.map((c) => c.tabId).filter((id) => typeof id === 'number'));
}
async function rememberWork(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) return;
  if (!(await workSessionRunning())) return; // Q1-001: no session, no note about tabs
  await new Promise((r) => setTimeout(r, WORK_GRACE_MS));
  let tab;
  try { tab = await chrome.tabs.get(tabId); } catch (e) { return; }
  if (!tab.active) return;
  const url = tab.url || tab.pendingUrl || '';
  if (url && !/^https?:\/\//i.test(url)) return;
  if ((await ownTabIds()).has(tabId)) return;
  const w = await chrome.windows.get(tab.windowId).catch(() => null);
  if (!w || w.type !== 'normal') return;
  if (!(await workSessionRunning())) return; // Q1-001: the session may have ended during the short wait above
  await chrome.storage.session.set({ [WORK_TAB]: tabId });
}
/** Q1-001: a session is running right now (same rule as sync: a stored session whose end is still ahead). */
async function workSessionRunning() {
  const { session: s } = await readState();
  return !!s && Date.now() < s.endsAt;
}

// ---------- 0.3.5 Tab guard ----------
// chrome.storage.session keys (memory only, gone when the browser closes; never a URL, never a list of switches):
//   GUARD_PREV     one tab id: the last tab you were on that is not a listed site, so "Back to focus" can return to
//                  it. Overwritten on each switch, kept only while a session runs.
//   GUARD_NOTIFIED one session id: the session the gentle note was already shown for (at most once per session).
const GUARD_PREV = 'guardPrev';
const GUARD_NOTIFIED = 'guardNotified';
const GUARD_NOTE_ID = 'flow-guard';
const GUARD_GRACE_MS = 400; // don't react to a tab or a window you only pass through (Q35-001: windows too)
const GUARD_MAX_ROUNDS = 20; // at most 20 grace times (8 s) for one check while you keep switching
// Q35-001: the window Chrome last reported as focused (in memory only; -1 = no Chrome window focused). After a worker
// restart it is unknown (null) and chrome.windows.getLastFocused() alone answers.
let focusedWindow = null;
// counts the switches that change what is in front: a tab switch in the focused window and focus
// moving to a Chrome window (in memory only, nothing stored). A check that saw another switch looks again at what is
// really in front: only the place you stay on for a whole grace time is paused.
let switchSeq = 0;
let lastRealWindow = null; // Q36-08: the last Chrome window that had focus (in memory only)
const PAUSE_PAGE = chrome.runtime.getURL('blocked.html');

/** The listed site a tab shows, or ''. Chrome only reveals the address of tabs on sites you allowed. */
function listedSiteOf(url, sites) {
  if (!url || !/^https?:\/\//i.test(url)) return ''; // New Tab, chrome://, extension pages: never touched
  let host = '';
  try { host = new URL(url).hostname.replace(/\.$/, ''); } catch (e) { return ''; }
  return sites.filter((d) => FT.hostMatches(host, d)).sort((a, b) => b.length - a.length)[0] || '';
}

/** the tab that is really in front: the active tab of the Chrome window that really has focus, or null when no
    Chrome window has focus (another app, DevTools). */
async function focusedActiveTab() {
  const w = await chrome.windows.getLastFocused({ populate: true }).catch(() => null);
  if (!w || !w.focused || w.type !== 'normal') return null;
  if (focusedWindow !== null && focusedWindow !== chrome.windows.WINDOW_ID_NONE && focusedWindow !== w.id) return null;
  return (w.tabs || []).find((x) => x.active) || null;
}

/** a switch only counts when it changes what is in front: a tab activated in the focused window, or focus
    moving to a Chrome window. Tabs activated or closed in a background window and "no window focused" (-1) don't. */
async function inFocusedWindow(windowId) {
  if (focusedWindow !== null && focusedWindow !== chrome.windows.WINDOW_ID_NONE) return focusedWindow === windowId;
  const w = await chrome.windows.getLastFocused().catch(() => null);
  return !!w && w.id === windowId && w.focused !== false;
}

const guarding = new Map(); // tab id -> checks running for it (in memory only), so a re-check isn't doubled
async function guardTab(tabId, seq) {
  if (typeof tabId !== 'number' || tabId < 0) return;
  guarding.set(tabId, (guarding.get(tabId) || 0) + 1);
  try { await guardTabNow(tabId, seq); } finally {
    const n = (guarding.get(tabId) || 1) - 1;
    if (n > 0) guarding.set(tabId, n); else guarding.delete(tabId);
  }
}
function recheck(tabId) { if (!guarding.has(tabId)) guardTab(tabId, switchSeq).catch(() => {}); }

async function guardTabNow(tabId, seq) {
  if (seq === undefined) seq = switchSeq;
  const { session: s, sites } = await readState();
  const now = Date.now();
  if (!s || now >= s.endsAt) { await chrome.storage.session.remove(GUARD_PREV); return; }
  let tab;
  try { tab = await chrome.tabs.get(tabId); } catch (e) { return; } // closed meanwhile
  const url = tab.url || tab.pendingUrl || '';
  const site = listedSiteOf(url, sites);
  if (!site) {
    // a tab that is not a listed site (address hidden, New Tab, your garden...): remember only its id
    if (!url.startsWith(PAUSE_PAGE)) await chrome.storage.session.set({ [GUARD_PREV]: tabId });
    return;
  }
  if (FT.breakFor(s, now) || !(await hasAccess(site))) return; // the break covers every listed site
  let again;
  for (let round = 0; ; round += 1) {
    await new Promise((r) => setTimeout(r, GUARD_GRACE_MS));
    // if anything switched during the grace time, don't just drop the check: look again at the tab that is
    // really active in the window that is really focused now. Another tab: check that one (it may have come from an
    // event that started no check of its own). This tab again: you may only be passing it once more, so it gets a
    // full grace time of its own before it is paused.
    if (seq !== switchSeq) {
      const front = await focusedActiveTab();
      if (!front) return; // no Chrome window has focus (another app, DevTools): nothing is shown, nothing to pause
      if (front.id !== tabId) { recheck(front.id); return; }
      if (round >= GUARD_MAX_ROUNDS) return; // switching non-stop: the next switch you stay on starts a new check
      seq = switchSeq;
      continue;
    }
    try { again = await chrome.tabs.get(tabId); } catch (e) { return; }
    if (!again.active || listedSiteOf(again.url || again.pendingUrl || '', sites) !== site) return;
    // Q35-001 / Q36-02: still in the focused window? Alt-Tab passing over a window, or ending up in another app or in a
    // DevTools window (Chrome then reports "no Chrome window focused", -1), must not pause the tab. Once you come back
    // to that window, Chrome reports its focus again and the tab is checked afresh.
    // -1 alone is not proof (some systems report it spuriously), so then Chrome's own live "focused" flag settles it.
    const NONE = chrome.windows.WINDOW_ID_NONE;
    if (focusedWindow !== null && focusedWindow !== NONE && focusedWindow !== again.windowId) return;
    const last = await chrome.windows.getLastFocused().catch(() => null);
    if (last && last.id !== again.windowId) return;
    if (focusedWindow === NONE && (!last || !last.focused)) return;
    const fresh = await readState();
    if (!fresh.session || Date.now() >= fresh.session.endsAt || FT.breakFor(fresh.session, Date.now())) return;
    if (seq === switchSeq) break;
    // a switch landed in the last few milliseconds: go round again (same rule as above)
  }
  const prev = (await chrome.storage.session.get(GUARD_PREV))[GUARD_PREV];
  const from = typeof prev === 'number' && prev !== tabId ? `&from=${prev}` : '';
  // The address only travels in the pause page's own #fragment, as with the redirect rule; it is never stored.
  await chrome.tabs.update(tabId, { url: `${PAUSE_PAGE}?guard=1${from}#${again.url || again.pendingUrl}` }).catch(() => {});
}

/** A session usually starts from the garden tab, which is already active, so no switch has been seen yet: remember
    the tab you are on now (one id, only if it is not a listed site) so "Back to focus" can return to it. */
async function seedGuardPrev(sites) {
  if ((await chrome.storage.session.get('guardPrev')).guardPrev !== undefined) return;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
  if (!tab || typeof tab.id !== 'number') return;
  const url = tab.url || tab.pendingUrl || '';
  if (listedSiteOf(url, sites) || url.startsWith(chrome.runtime.getURL('blocked.html'))) return;
  await chrome.storage.session.set({ guardPrev: tab.id });
}

/** 0.3.5: one gentle note per session, the first time you go to a listed site, only if notifications
    are already allowed. It only informs and costs nothing. */
async function notifyGuard(domain) {
  const { session: s, sites } = await readState();
  const now = Date.now();
  if (!s || now >= s.endsAt || FT.breakFor(s, now)) return;
  const site = typeof domain === 'string' && sites.includes(domain) ? domain : '';
  if (!site) return;
  const allowed = await chrome.permissions.contains({ permissions: ['notifications'] }).catch(() => false);
  if (!allowed || !chrome.notifications) return;
  if ((await chrome.storage.session.get(GUARD_NOTIFIED))[GUARD_NOTIFIED] === s.id) return;
  // Q35-007: never on top of the 30-second break warning. Nothing is marked, so the note can still come on a later visit.
  const shown = await chrome.notifications.getAll().catch(() => ({}));
  if (shown && shown[WARN_ID]) return;
  await chrome.storage.session.set({ [GUARD_NOTIFIED]: s.id });
  chrome.notifications.create(GUARD_NOTE_ID, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'Your garden is waiting',
    message: `You’re heading to ${site}. ${FT.fmtClock(FT.focusLeft(s, now))} of focus left.`,
    priority: 0,
    silent: true,
  }).catch(() => {});
}

/** Q36-08: switching windows, remember the tab you are leaving (the active tab of the window you were in, one id,
    only if it is not a listed site), so "Back to focus" on the pause page can take you back to it. */
async function rememberLeaving(windowId) {
  if (typeof windowId !== 'number' || windowId < 0) return;
  const { session: s, sites } = await readState();
  if (!s || Date.now() >= s.endsAt) return;
  const [tab] = await chrome.tabs.query({ active: true, windowId }).catch(() => []);
  if (!tab || typeof tab.id !== 'number') return;
  const url = tab.url || tab.pendingUrl || '';
  rememberWork(tab.id).catch(() => {}); // 0.3.8: the tab you leave is also your last ordinary tab (same rules)
  if (listedSiteOf(url, sites) || url.startsWith(PAUSE_PAGE)) return;
  await chrome.storage.session.set({ [GUARD_PREV]: tab.id });
}

chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
  inFocusedWindow(windowId).then((front) => {
    if (!front) return; // a tab switched in a background window changes nothing on screen
    switchSeq += 1;
    guardTab(tabId, switchSeq).catch(() => {});
    rememberWork(tabId).catch(() => {}); // 0.3.8
  }).catch(() => {});
});
chrome.windows.onFocusChanged.addListener((windowId) => {
  const leaving = focusedWindow;
  focusedWindow = windowId; // WINDOW_ID_NONE (-1) when no Chrome window is focused
  // -1 is not a switch (Chrome also sends it right after windows.update and Tab Search); a check already
  // running settles it with Chrome's live focus flag, and the next real focus event starts a new one.
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  switchSeq += 1;
  const seq = switchSeq;
  // (-1 in between is common when Alt-Tabbing, so "leaving" is the last real Chrome window seen.)
  const from = leaving === chrome.windows.WINDOW_ID_NONE || leaving === null ? lastRealWindow : leaving;
  if (from !== null && from !== windowId) rememberLeaving(from).catch(() => {});
  lastRealWindow = windowId;
  chrome.tabs.query({ active: true, windowId }).then((t) => {
    if (!t[0]) return;
    guardTab(t[0].id, seq);
    setTimeout(() => rememberWork(t[0].id).catch(() => {}), WORK_GRACE_MS); // 0.3.8: after the leaving tab's note
  }).catch(() => {});
});
sync();
