// QFlou service worker. It never changes your garden: the New Tab page and the pause page run the session
// engine (js/engine.js). This worker only reacts to the saved state:
//  - keeps the declarativeNetRequest session rules in step with it (listed sites -> blocked.html while a focus
//    session runs, except a site opened with "Continue anyway" for its 5 minutes),
//  - wakes up when something changes by time (session end, a 5-minute window running out),
//  - when a 5-minute window runs out, sends tabs still open on that site back to the pause page,
//  - shows a countdown on the toolbar button (the open 5-minute window, otherwise the focus time left); the badge
//    turns orange in the last 30 seconds of a 5-minute window,
//  - if you turned notifications on (optional permission): one notification 30 seconds before a 5-minute window
//    ends, and one when a session's time is up.
// No network requests, no content scripts, no history. Only sites you allowed are ever touched.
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

  // 2) 5-minute windows that just ran out: tabs still on that site go back to the pause page.
  const seenObj = await chrome.storage.session.get(SEEN);
  const seen = new Set(seenObj[SEEN] || []);
  const open = active ? FT.openWindows(s, now) : [];
  const expired = active ? s.allowed.filter((a) => a.until <= now && seen.has(`${a.domain}@${a.until}`)) : [];
  if (open.length) await chrome.storage.session.set({ [SEEN]: open.map((a) => `${a.domain}@${a.until}`) });
  else if (seen.size) await chrome.storage.session.remove(SEEN); // nothing open: keep no note at all
  if (expired.length && chrome.notifications) chrome.notifications.clear(WARN_ID).catch(() => {});
  for (const a of expired) {
    if (!sites.includes(a.domain) || !(await hasAccess(a.domain))) continue;
    let tabs = [];
    // No "tabs" permission: tabs.query only matches (and shows the address of) sites you allowed.
    try { tabs = await chrome.tabs.query({ url: FT.originsFor(a.domain) }); } catch (e) { tabs = []; }
    for (const t of tabs) {
      if (!t.url || !/^https?:/i.test(t.url)) continue;
      chrome.tabs.update(t.id, { url: `${chrome.runtime.getURL('blocked.html')}?again=1#${t.url}` }).catch(() => {});
    }
  }

  // 3) "Focus complete" notification, once per session. The session may already have been settled by an open
  //    QFlou tab (then lastEvent says it was completed just now).
  let done = null;
  if (s && now >= s.endsAt) done = { id: s.id, minutes: s.minutes };
  else if (!s && last && lastEvent && lastEvent.type === 'completed' && !lastEvent.seen && now - lastEvent.at < 120000) {
    done = { id: last.id, minutes: last.minutes };
  }
  if (done) await notifyDone(done);

  // 4) toolbar badge (UX-09): the 5-minute window running out first, else the focus time left.
  const badgeNext = await updateBadge(s, open, now, active);
  // 4b) 0.3.2: a heads-up 30 seconds before a 5-minute window ends (only if notifications are on).
  const ending = open.filter((a) => a.until - now <= WARN_MS && a.until < s.endsAt);
  if (ending.length) await notifyEnding(ending.sort((a, b) => a.until - b.until)[0]);
  // 4c) 0.3.3 (Q32-002): once that window has ended (or the session did), the heads-up note is removed.
  await forgetWarned(open);

  // 5) next wake-up: the session end, the next window to run out, or the next badge change.
  clearTimeout(wakeTimer);
  const next = active ? Math.min(s.endsAt, badgeNext, ...open.map((a) => a.until)) : Infinity;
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
async function updateBadge(s, open, now, active) {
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
        title = `${FT.APP_NAME}: ${win.domain} pauses again in ${text} (at ${clockTime(win.until)})`;
      } else {
        color = '#F0D96A'; textColor = '#4A3B00';
        title = `${FT.APP_NAME}: ${win.domain} is open until ${clockTime(win.until)} (${text} left)`;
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
// The toolbar button opens your garden (no popup, no extra permission).
chrome.action.onClicked.addListener(() => { chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') }); });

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
    message: `Your ${done.minutes}-min focus is done. Open a new tab to collect your raindrops.`,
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
    title: `${win.domain} pauses in ${secs} s`,
    message: `Your 5 minutes end at ${clockTime(win.until)}. Then ${win.domain} is paused again until your focus ends.`,
    priority: 1,
  }).catch(() => {});
}
function listenToNotifications() {
  if (!chrome.notifications || listenToNotifications.done) return;
  listenToNotifications.done = true;
  chrome.notifications.onClicked.addListener((id) => {
    chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') });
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
  if (sender.id !== chrome.runtime.id || !msg || msg.type !== 'sync') return false;
  sync().then(() => sendResponse({ ok: true }));
  return true;
});
sync();
