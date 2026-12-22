'use strict';
// Runs the extension's real, unmodified scripts in Node with a fake clock and a small fake of the chrome.* APIs.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const EXT = path.join(__dirname, '..', 'extension');
const MIN = 60000;
const T0 = Date.UTC(2026, 0, 15, 9, 0, 0);
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function createClock() {
  let now = T0;
  return { now: () => now, advance: (ms) => { now += ms; } };
}

/** One chrome.storage area: values are copied in and out, and every change is announced, as in Chrome. */
function createArea(initial, onChange) {
  const data = copy(initial) || {};
  const change = (key, value) => {
    const c = { oldValue: copy(data[key]) };
    if (value === undefined) delete data[key]; else { data[key] = copy(value); c.newValue = copy(value); }
    return [key, c];
  };
  return {
    data,
    async get(keys) {
      const wanted = keys === undefined ? Object.keys(data) : [].concat(keys);
      return Object.fromEntries(wanted.filter((k) => k in data).map((k) => [k, copy(data[k])]));
    },
    async set(values) { onChange(Object.fromEntries(Object.entries(values).map(([k, v]) => change(k, v)))); },
    async remove(keys) { onChange(Object.fromEntries([].concat(keys).filter((k) => k in data).map((k) => change(k)))); },
    async clear() { await this.remove(Object.keys(data)); },
  };
}

/** navigator.locks with one exclusive lock: tasks run one after another, as the engine relies on in Chrome. */
function createLocks() {
  let tail = Promise.resolve();
  return {
    request: (name, task) => {
      const run = tail.then(task);
      tail = run.catch(() => {});
      return run;
    },
  };
}

function createContext(clock, globals) {
  const context = vm.createContext(Object.assign({ URL, console }, globals));
  vm.runInContext('self = globalThis', context);
  vm.runInContext('Date', context).now = clock.now;
  const run = (file) => vm.runInContext(fs.readFileSync(path.join(EXT, file), 'utf8'), context, { filename: path.join(EXT, file) });
  return { context, run };
}

/**
 * The engine as the New Tab page loads it.
 * `garden` overrides fields of a fresh garden, for example { drops: 5, wilt: 1 }.
 */
async function createEngine(garden) {
  const clock = createClock();
  const listeners = [];
  const local = createArea({}, (changes) => listeners.forEach((fn) => fn(copy(changes), 'local')));
  const chrome = { storage: { local, onChanged: { addListener: (fn) => listeners.push(fn) } } };
  const { context, run } = createContext(clock, { chrome, navigator: { locks: createLocks() } });
  run('js/shared.js');
  const FT = context.FT;
  if (garden) local.data[FT.STORAGE_KEY] = copy(Object.assign(FT.defaultState(), garden));
  run('js/engine.js');
  await FT.engine.ready;
  /** The garden as saved in chrome.storage.local, after checking that the page's own copy agrees with it. */
  async function saved() {
    await FT.engine.flush();
    if (!FT.engine.status.persistent) throw new Error('the engine stopped saving: ' + FT.engine.status.reason);
    const stored = copy(FT.normalizeState(local.data[FT.STORAGE_KEY]));
    assert.deepEqual(copy(FT.engine.load()), stored);
    return stored;
  }
  /** Move the clock. The engine applies each change a second time when it is written to storage, so pending writes
      must finish first: otherwise they would run at the new time. */
  async function advance(ms) {
    await FT.engine.flush();
    clock.advance(ms);
  }
  return { FT, engine: FT.engine, clock, advance, local, listeners, saved };
}

/** The service worker (sw.js), sharing the clock and the stored garden of an engine from createEngine(). */
async function createWorker(page) {
  const event = () => { const fns = []; return { fns, addListener: (fn) => fns.push(fn) }; };
  const ok = async () => {};
  let rules = [];
  const updatedTabs = [];
  const openTabs = [];
  const messages = event();
  const chrome = {
    storage: { local: page.local, session: createArea({}, () => {}), onChanged: { addListener: (fn) => page.listeners.push(fn) } },
    runtime: {
      id: 'qflou', getURL: (p) => 'chrome-extension://qflou/' + p, getContexts: async () => [], sendMessage: ok,
      onStartup: event(), onInstalled: event(), onMessage: messages,
    },
    // Access was granted for every site; the optional notifications permission was not.
    permissions: { contains: async (p) => !!p.origins, onAdded: event(), onRemoved: event() },
    declarativeNetRequest: {
      getSessionRules: async () => copy(rules),
      updateSessionRules: async ({ removeRuleIds = [], addRules = [] }) => {
        rules = rules.filter((r) => !removeRuleIds.includes(r.id)).concat(copy(addRules));
      },
    },
    action: { onClicked: event(), setBadgeText: ok, setBadgeBackgroundColor: ok, setBadgeTextColor: ok, setTitle: ok },
    alarms: { onAlarm: event(), create: ok, clear: ok, clearAll: ok },
    tabs: {
      onActivated: event(),
      query: async (q) => (q.url ? openTabs.filter((t) => q.url.some((p) => t.url.includes(p.replace(/^\*:\/\/|\/\*$/g, '')))) : []),
      update: async (id, change) => { updatedTabs.push({ id, url: change.url }); },
    },
    windows: { WINDOW_ID_NONE: -1, onFocusChanged: event() },
  };
  // Timers never fire by themselves: tests move the clock, then call sync().
  const { context, run } = createContext(page.clock, { chrome, setTimeout: () => 0, clearTimeout: () => {} });
  context.importScripts = (file) => run(file);
  run('sw.js');
  const sync = async () => {
    await page.engine.flush();
    await new Promise((resolve) => { messages.fns.forEach((fn) => fn({ type: 'sync' }, { id: 'qflou' }, resolve)); });
    if (context.lastSyncError) throw new Error(context.lastSyncError);
  };
  /** True when opening `url` would be redirected to the pause page. */
  const isBlocked = (url) => rules.some((r) => new RegExp(r.condition.regexFilter, 'i').test(url));
  return { sync, isBlocked, openTabs, updatedTabs };
}

module.exports = { createEngine, createWorker, MIN };
