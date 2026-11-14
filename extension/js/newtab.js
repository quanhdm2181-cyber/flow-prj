import {
  STORAGE_KEY, PARTIAL_THRESHOLD, normalizeState, rewardFor, partialRewardFor,
  costFor, speciesFor, speciesById, streaks, dayKey, normalizeDomain, originsFor, fmtClock, isPublicSuffix,
} from './shared.js';
import { treeSVG, islandSVG, stageFor, STAGE_NAMES, DROP_ICON } from './trees.js';

const $ = (sel) => document.querySelector(sel);
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let state = normalizeState(null);
let access = {}; // domain -> boolean (host permission granted)
let shownDrops = null;
let lastPlantedSeen = Number(sessionStorage.getItem('flowLastPlanted') || 0);
let dueRequested = false;
let renderedGardenKey = '';

// ---------- messaging ----------
const FRIENDLY = ['Finish or end your focus session first.'];
async function send(type, payload = {}) {
  let res;
  try {
    res = await chrome.runtime.sendMessage({ type, ...payload });
  } catch (err) {
    console.warn('Flow Tab message failed', err);
  }
  if (!res || !res.ok) {
    if (res && res.error) console.warn('Flow Tab:', res.error);
    throw new Error(res && FRIENDLY.includes(res.error) ? res.error : 'Something went wrong. Please try again, or use Settings → Reset all data if it keeps happening.');
  }
  if (res.state) apply(res.state);
  return res.state;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) apply(changes[STORAGE_KEY].newValue);
});

function apply(next) {
  state = normalizeState(next);
  const dlg = $('#resultDialog');
  if (dlg.open && (!state.lastEvent || state.lastEvent.seen)) {
    closingFromSync = true; // another tab already acknowledged it
    dlg.close();
  }
  render();
}
let closingFromSync = false;

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dateFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function dayLabel(ts) {
  const k = dayKey(ts);
  if (k === dayKey(Date.now())) return 'Today';
  if (k === dayKey(Date.now() - 86400000)) return 'Yesterday';
  return dateFmt.format(ts);
}
function fmtMinutes(min) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
}
function fmtLeft(ms) {
  const t = Math.max(1, Math.ceil(ms / 1000));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  return [m ? `${m} min` : '', sec ? `${sec} s` : ''].filter(Boolean).join(' ');
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('is-on'), 3200);
}

// ---------- garden ----------
const SLOTS = [
  [29, 67, 1], [71, 67, 1], [36, 52, 0.86], [64, 52, 0.86], [14, 60, 0.85], [86, 60, 0.85],
  [20, 73, 0.92], [80, 73, 0.92], [6, 66, 0.72], [94, 66, 0.72], [50, 47, 0.72], [50, 56, 0.6],
];

function renderGarden() {
  const garden = state.garden;
  const key = garden.map((t) => t.plantedAt).join(',');
  const newest = garden.reduce((m, t) => Math.max(m, t.plantedAt), 0);
  if (key !== renderedGardenKey) {
    renderedGardenKey = key;
    const list = $('#trees');
    list.innerHTML = '';
    garden.slice(0, SLOTS.length).forEach((tree, i) => {
      const [x, y, s] = SLOTS[i];
      const sp = speciesById(tree.species);
      const li = document.createElement('li');
      li.className = 'tree';
      if (tree.plantedAt > lastPlantedSeen && !(state.lastEvent && !state.lastEvent.seen)) li.classList.add('is-new');
      li.style.cssText = `left:${x}%;top:${y}%;--s:${s};z-index:${Math.round(y)};--d:${(-i * 0.9).toFixed(1)}s`;
      li.innerHTML = `<button class="tree__btn" type="button" aria-label="${esc(sp.name)}, planted ${shortDate.format(tree.plantedAt)}">${treeSVG(tree.species)}</button>
        <span class="tree__tip" aria-hidden="true">${esc(sp.name)}<small>Planted ${shortDate.format(tree.plantedAt)}</small></span>`;
      list.appendChild(li);
    });
    if (!(state.lastEvent && !state.lastEvent.seen) && newest > lastPlantedSeen) {
      lastPlantedSeen = newest;
      sessionStorage.setItem('flowLastPlanted', String(newest));
    }
  }
  const more = garden.length - SLOTS.length;
  $('#gardenSub').textContent = `Home garden · ${plural(garden.length, 'tree')}${more > 0 ? ` (${more} resting beyond the island)` : ''}`;

  // growing tree
  const sp = speciesFor(state.nextIndex);
  const need = costFor(state.nextIndex);
  const have = Math.min(state.drops, need);
  const progress = have / need;
  const stage = stageFor(progress);
  const g = $('#growing');
  g.className = `growing wilt-${state.wilt}${state.session ? ' is-watering' : ''}`;
  const growKey = `${sp.id}-${stage}`;
  if (g.dataset.key !== growKey) {
    g.dataset.key = growKey;
    g.innerHTML = `${treeSVG(sp.id, { stage })}<span class="growing__ring" aria-hidden="true"></span><span class="growing__label">${STAGE_NAMES[stage]} · ${Math.round(progress * 100)}%</span>`;
  } else {
    g.querySelector('.growing__label').textContent = `${STAGE_NAMES[stage]} · ${Math.round(progress * 100)}%`;
  }
  $('#growName').textContent = sp.name;
  $('#growHave').textContent = have;
  $('#growNeed').textContent = need;
  $('#growFill').style.width = `${progress * 100}%`;
  const meter = $('#growMeter');
  meter.setAttribute('aria-valuemax', need);
  meter.setAttribute('aria-valuenow', have);
  meter.setAttribute('aria-valuetext', `${have} of ${need} drops`);
  const st = $('#growState');
  const firstOfKind = !state.garden.some((t) => t.species === sp.id);
  if (state.wilt > 0) {
    st.textContent = `A little thirsty (wilt ${state.wilt}/3). Complete a session to revive it.`;
    st.classList.add('is-wilted');
  } else {
    st.textContent = `${STAGE_NAMES[stage]} · ${need - have} more ${need - have === 1 ? 'drop' : 'drops'} to ${firstOfKind ? 'unlock a new species' : 'plant it'}`;
    st.classList.remove('is-wilted');
  }
}

// ---------- rain ----------
function buildRain() {
  const rain = $('#rain');
  const cloud = '<svg class="rain-cloud" viewBox="0 0 200 80" aria-hidden="true"><g fill="#FFFFFF"><circle cx="60" cy="48" r="28"/><circle cx="100" cy="36" r="34"/><circle cx="142" cy="50" r="26"/><rect x="40" y="46" width="124" height="30" rx="15"/></g><g fill="#E4EEF4"><rect x="44" y="62" width="116" height="14" rx="7"/></g></svg>';
  let drops = '';
  for (let i = 0; i < 9; i += 1) {
    drops += `<span class="raindrop" style="left:${22 + ((i * 37) % 56)}%;animation-delay:${(i * 0.17).toFixed(2)}s"></span>`;
  }
  rain.innerHTML = cloud + drops;
}

// ---------- focus card ----------
function selectedMinutes() {
  const el = document.querySelector('input[name="duration"]:checked');
  return el ? Number(el.value) : 25;
}

function renderFocus() {
  const s = state.session;
  $('#focusIdle').hidden = !!s;
  $('#focusRun').hidden = !s;
  $('#rain').classList.toggle('is-on', !!s);
  document.querySelectorAll('.duration__drops').forEach((el) => {
    el.innerHTML = `${DROP_ICON}+${rewardFor(Number(el.dataset.drops))}`;
    el.setAttribute('aria-label', `earns ${rewardFor(Number(el.dataset.drops))} drops`);
  });
  const sites = state.settings.sites.length;
  const missing = state.settings.sites.filter((d) => access[d] === false).length;
  const hint = $('#blockHint');
  // FT-001: a clear notice (not just a hint) when listed sites still need Chrome's OK.
  const notice = $('#accessNotice');
  notice.hidden = !(state.settings.blocking && missing > 0);
  if (missing > 0) {
    $('#accessNoticeTitle').textContent = missing === sites ? 'Site pausing isn’t set up yet' : `${plural(missing, 'site')} can’t be paused yet`;
    $('#accessNoticeText').textContent = `Chrome needs your one-time OK before Flow Tab can pause ${missing === sites ? 'your distracting sites' : 'these sites'}. Until then they open normally${s ? ', even during this session' : ' during focus'}.`;
  }
  if (!state.settings.blocking) {
    hint.innerHTML = 'Site pausing is off. <button class="link-btn" type="button" data-goto="settings">Turn on</button>';
  } else if (missing) {
    hint.textContent = sites - missing ? `${plural(sites - missing, 'site')} ready to be paused.` : '';
  } else {
    hint.innerHTML = `${plural(sites, 'distracting site')} will be gently paused. <button class="link-btn" type="button" data-goto="settings">Edit list</button>`;
  }
  if (s) {
    $('#runLabel').textContent = `Focusing · ${s.minutes} min${s.demo ? ' · demo' : ''}`;
    const reward = Math.max(1, rewardFor(s.minutes) - s.distractions);
    $('#runReward').textContent = `+${reward} drops`;
    $('#runReward').classList.add('is-reward');
    $('#runDistractions').textContent = s.distractions;
    tick();
  }
}

let announced = '';
function tick() {
  const s = state.session;
  if (!s) return;
  const now = Date.now();
  const total = s.endsAt - s.startedAt;
  const left = Math.max(0, s.endsAt - now);
  const virtualLeft = left * s.speed;
  $('#timer').textContent = fmtClock(virtualLeft);
  const frac = 1 - left / total;
  $('#ringBar').style.strokeDashoffset = String(-1000 * frac);
  $('#timerSub').textContent = frac >= PARTIAL_THRESHOLD ? 'partial reward secured' : 'remaining';
  if (frac >= PARTIAL_THRESHOLD && announced !== `${s.id}-23`) {
    announced = `${s.id}-23`;
    $('#timerStatus').textContent = 'Two thirds done. A partial reward is now secured.';
  }
  document.title = `${fmtClock(virtualLeft)} · Flow Tab`;
  if (left <= 0 && !dueRequested) {
    dueRequested = true;
    send('state').catch(() => {}).finally(() => { setTimeout(() => { dueRequested = false; }, 1500); });
  }
}

function clock() {
  const now = new Date();
  $('#clock').textContent = timeFmt.format(now);
  const h = now.getHours();
  $('#greeting').textContent = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  if (!state.session) document.title = 'New Tab · Flow Tab';
}

// ---------- top stats ----------
function renderStats() {
  const pill = $('#dropPill');
  const num = $('#dropCount');
  const target = state.drops;
  pill.setAttribute('aria-label', `${target} water drops`);
  if (shownDrops === null || reduceMotion.matches) {
    shownDrops = target;
    num.textContent = target;
  } else if (target !== shownDrops) {
    const from = shownDrops;
    shownDrops = target;
    const steps = Math.min(12, Math.abs(target - from));
    let i = 0;
    pill.classList.remove('is-ticking');
    void pill.offsetWidth;
    pill.classList.add('is-ticking');
    clearInterval(renderStats.iv);
    renderStats.iv = setInterval(() => {
      i += 1;
      num.textContent = Math.round(from + ((target - from) * i) / steps);
      if (i >= steps) { clearInterval(renderStats.iv); num.textContent = target; setTimeout(() => pill.classList.remove('is-ticking'), 500); }
    }, 70);
  }
  const st = streaks(state.sessions.filter((x) => !x.demo));
  $('#streakCount').textContent = st.current;
  $('#demoBadge').hidden = !state.settings.demo;
}

// ---------- journey ----------
const ICONS = {
  completed: DROP_ICON,
  partial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C9 7 5.5 10.6 5.5 14.6A6.5 6.5 0 0 0 18.5 14.6C18.5 10.6 15 7 12 2.5Z" fill="none" stroke="#C9A200" stroke-width="1.8"/><path d="M5.6 15h12.8A6.5 6.5 0 0 1 5.6 15Z" fill="#F2C94C"/></svg>',
  incomplete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19c0-7 4-12 13-13-1 8-5 12-11 12" fill="#B9BDF3" stroke="#6A4FD0" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 20c3-4 6-7 9-9" stroke="#6A4FD0" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
};
const STATUS_LABEL = { completed: 'Completed', partial: 'Partial', incomplete: 'Not completed' };

function renderJourney() {
  const all = state.sessions;
  const sessions = all.filter((x) => !x.demo); // demo minutes are not real minutes
  $('#demoNote').hidden = !all.some((x) => x.demo);
  const st = streaks(sessions);
  const completed = sessions.filter((x) => x.status === 'completed').length;
  const focused = sessions.reduce((a, x) => a + (x.focusedMinutes || 0), 0);
  const flame = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.4 1.2-4 2.6-5.2.2 1.8 1 2.9 2.2 3.4C11 8.6 11 5.4 12 2Z" fill="#E8890C"/></svg>';
  $('#statGrid').innerHTML = [
    ['stat--streak', `${flame} Current streak`, `${st.current}<small>${st.current === 1 ? 'day' : 'days'}</small>`],
    ['', 'Best streak', `${st.best}<small>${st.best === 1 ? 'day' : 'days'}</small>`],
    ['', 'Time focused', fmtMinutes(focused).replace(/ (min|h)/g, '<small>$1</small>')],
    ['', 'Completed', `${completed}<small>of ${sessions.length}</small>`],
    ['', 'Trees planted', `${state.garden.length}<small>· ${state.totalDrops} drops earned</small>`],
  ].map(([cls, k, v]) => `<div class="stat ${cls}"><p class="stat__k">${k}</p><p class="stat__v">${v}</p></div>`).join('');

  // week chart
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ key: dayKey(d.getTime()), label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(d), min: 0, today: i === 0 });
  }
  sessions.forEach((x) => {
    const d = days.find((y) => y.key === dayKey(x.endedAt));
    if (d) d.min += x.focusedMinutes || 0;
  });
  const max = Math.max(60, ...days.map((d) => d.min));
  const chart = $('#weekChart');
  chart.setAttribute('aria-label', `Minutes focused in the last 7 days: ${days.map((d) => `${d.label} ${Math.round(d.min)}`).join(', ')}`);
  chart.innerHTML = days.map((d, i) => `<div class="bar${d.today ? ' is-today' : ''}" style="--i:${i}">
      <span class="bar__val">${Math.round(d.min)}</span>
      <span class="bar__col${d.min ? '' : ' is-empty'}" style="height:${Math.max(3, (d.min / max) * 78)}%"></span>
      <span class="bar__day">${d.label}</span></div>`).join('');

  // history
  $('#historyEmpty').hidden = all.length > 0;
  $('#historyList').innerHTML = all.slice(0, 60).map((x) => {
    const dist = x.distractions ? ` · ${plural(x.distractions, 'distraction')}` : '';
    const focusedTxt = x.status === 'completed' ? `${x.minutes} min` : `${Math.floor(x.focusedMinutes)} of ${x.minutes} min`;
    return `<li class="history__item">
      <span class="history__icon history__icon--${x.status}">${ICONS[x.status]}</span>
      <span class="history__main"><span class="history__title">${x.minutes}-min focus${x.demo ? ' <span class="sr-only">(demo)</span>' : ''}</span>
        <span class="history__meta">${dayLabel(x.startedAt)}, ${timeFmt.format(x.startedAt)} · ${focusedTxt}${dist}${x.demo ? ' · demo' : ''}</span></span>
      <span class="badge badge--${x.status}">${STATUS_LABEL[x.status]}</span>
      <span class="history__drops${x.drops ? '' : ' is-zero'}" aria-label="${x.drops} drops">+${x.drops}</span>
    </li>`;
  }).join('');
}

// ---------- settings ----------
async function refreshAccess() {
  const sites = state.settings.sites;
  const results = await Promise.all(sites.map((d) => chrome.permissions.contains({ origins: originsFor(d) })));
  access = {};
  sites.forEach((d, i) => { access[d] = results[i]; });
  renderSettings();
  renderFocus();
}

function renderSettings() {
  const { sites, blocking, demo } = state.settings;
  $('#blockingToggle').checked = blocking;
  $('#demoToggle').checked = demo;
  $('#demoToggle').disabled = !!state.session;
  const x = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  $('#siteList').innerHTML = sites.map((d) => `<li class="site${access[d] === false ? ' is-noaccess' : ''}">
      <span class="site__dot" aria-hidden="true"></span>${esc(d)}${access[d] === false ? '<span class="sr-only"> (needs access)</span>' : ''}
      <button class="site__remove" type="button" data-remove="${esc(d)}" aria-label="Remove ${esc(d)}">${x}</button></li>`).join('');
  const missing = sites.filter((d) => access[d] === false);
  const box = $('#accessBox');
  box.hidden = sites.length === 0;
  box.classList.toggle('is-done', missing.length === 0);
  $('#grantBtn').hidden = missing.length === 0;
  $('#accessText').textContent = missing.length
    ? `${plural(missing.length, 'site')} can’t be paused yet. Click the button and accept Chrome’s prompt (once). It only lets Flow Tab redirect these exact sites to the pause page; Flow Tab never reads them.`
    : `All set: ${plural(sites.length, 'site')} will be paused during focus sessions.`;
  const busy = !!state.session;
  $('#seedBtn').disabled = busy;
  $('#resetBtn').disabled = busy;
  $('#dataLockNote').hidden = !busy;
}

function requestAccess(domains) {
  if (!domains.length) return Promise.resolve(true);
  // Must be called synchronously inside the click/submit handler (user gesture).
  return chrome.permissions.request({ origins: domains.flatMap(originsFor) })
    .catch(() => false)
    .then((granted) => { refreshAccess(); return granted; });
}

function highlightAccessStep() {
  const box = $('#accessBox');
  box.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  box.classList.remove('is-highlight');
  void box.offsetWidth;
  box.classList.add('is-highlight');
  const btn = $('#grantBtn');
  (btn.hidden ? box : btn).focus({ preventScroll: true });
}

// ---------- dialogs ----------
function burst() {
  const colors = ['#7EAE1C', '#FFF096', '#A2ABF0', '#F5A9CB', '#6FB7F0', '#DAE48D'];
  let html = '';
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    const r = 90 + (i % 3) * 22;
    html += `<i style="background:${colors[i % colors.length]};--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r)}px"></i>`;
  }
  return `<div class="burst" aria-hidden="true">${html}</div>`;
}

function dropsArt(n) {
  const count = Math.max(1, Math.min(10, n));
  let html = '';
  for (let i = 0; i < count; i += 1) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const x = (col - 2) * 30 + (row ? 15 : 0);
    const y = 40 + row * 34 - Math.abs(col - 2) * 6;
    html += DROP_ICON.replace('class="drop-icon"', `class="drop-icon" style="--i:${i};--x:${x}px;--y:${y}px"`);
  }
  return `<div class="drops-fall" aria-hidden="true">${html}</div>`;
}

function showResult() {
  const ev = state.lastEvent;
  const dlg = $('#resultDialog');
  if (!ev || ev.seen || dlg.open) return;
  const rec = state.sessions[0] || { focusedMinutes: 0 };
  const art = $('#resultArt');
  const facts = [];
  const list = ev.unlocked || [];
  // FT-007: if several trees were planted at once, feature the first new species (else the last tree).
  const unlocked = list.length ? (list.find((u) => u.firstOfKind) || list[list.length - 1]) : null;
  const nextSp = speciesFor(state.nextIndex);
  const toGo = costFor(state.nextIndex) - Math.min(state.drops, costFor(state.nextIndex));
  const focusedMin = Math.floor(rec.focusedMinutes || 0);
  let eyebrow;
  let title;
  let text;
  if (ev.type === 'completed' && unlocked) {
    const sp = speciesById(unlocked.species);
    const extra = list.length > 1 ? ` Together with it, ${plural(list.length - 1, 'more tree')} took root.` : '';
    eyebrow = list.length > 1 ? `${list.length} new trees planted` : unlocked.firstOfKind ? 'New species unlocked' : 'New tree planted';
    title = sp.name;
    text = `${sp.blurb} Your +${ev.drops} drops helped it bloom, and it’s now planted in your garden.${extra}`;
    art.innerHTML = `<div class="unlock"><div class="halo"></div>
      ${treeSVG(sp.id, { stage: 0, className: 'stage-svg s0' })}${treeSVG(sp.id, { stage: 1, className: 'stage-svg s1' })}
      ${treeSVG(sp.id, { stage: 2, className: 'stage-svg s2' })}${treeSVG(sp.id, { stage: 4, className: 'stage-svg s4' })}${burst()}</div>`;
    facts.push(`+${ev.drops} drops`, `${plural(state.garden.length, 'tree')} in your garden`);
  } else if (ev.type === 'completed') {
    eyebrow = 'Congrats! Session complete';
    title = `+${ev.drops} water ${ev.drops === 1 ? 'drop' : 'drops'}`;
    text = ev.wiltBefore > 0
      ? `Your ${nextSp.name} drank it all up and has fully recovered.`
      : `Your ${nextSp.name} drank it all up. ${toGo} more to go.`;
    art.innerHTML = dropsArt(ev.drops);
    facts.push(`${ev.minutes} min focused`);
  } else if (ev.type === 'partial') {
    eyebrow = 'Ended early · Partial';
    title = `You almost made it: +${ev.drops} ${ev.drops === 1 ? 'drop' : 'drops'}`;
    text = `You focused ${focusedMin} of ${ev.minutes} minutes, past 2/3 of the session, so you keep a partial reward. It’s logged as partial (not completed) and doesn’t count toward your streak.`;
    art.innerHTML = dropsArt(Math.max(1, ev.drops));
  } else {
    eyebrow = 'Not completed';
    title = 'Sometimes it’s okay to give up.';
    text = `You ended after ${focusedMin} of ${ev.minutes} minutes, so this session earned no drops and your ${nextSp.name} wilted a little. It will recover after your next completed session. Your ${plural(state.drops, 'drop')} and ${plural(state.garden.length, 'tree')} are safe.`;
    const stage = stageFor(Math.min(state.drops, costFor(state.nextIndex)) / costFor(state.nextIndex));
    art.innerHTML = `<div class="growing wilt-art wilt-${state.wilt}" style="position:static;translate:none;width:auto;animation:none">${treeSVG(nextSp.id, { stage: Math.max(1, stage) })}</div>`;
    facts.push('Logged as not completed', 'Banked drops kept');
  }
  // FT-008: report the drops actually lost, not the raw distraction count.
  if (ev.distractions) {
    const full = ev.type === 'completed' ? rewardFor(ev.minutes) : ev.type === 'partial' ? partialRewardFor(ev.minutes) : 0;
    const lost = Math.max(0, full - ev.drops);
    facts.push(lost > 0 ? `${plural(lost, 'drop')} evaporated (${plural(ev.distractions, 'distraction')})` : plural(ev.distractions, 'distraction'));
  }
  $('#resultEyebrow').textContent = eyebrow;
  $('#resultTitle').textContent = title;
  $('#resultText').textContent = text;
  $('#resultFacts').innerHTML = facts.map((f) => `<li>${esc(f)}</li>`).join('');
  $('#resultOk').textContent = unlocked ? 'Plant it in my garden' : 'Back to my garden';
  $('#timerStatus').textContent = '';
  dlg.showModal();
}

$('#resultDialog').addEventListener('close', () => {
  renderedGardenKey = ''; // re-render so the new tree plays its planting animation
  if (closingFromSync) { closingFromSync = false; renderGarden(); return; }
  send('ack').catch(() => {});
});
$('#resultOk').addEventListener('click', () => $('#resultDialog').close());

// ---------- render ----------
function render() {
  renderStats();
  renderGarden();
  renderFocus();
  renderJourney();
  renderSettings();
  showResult();
}

// ---------- navigation ----------
function showView(name, focus = false) {
  const views = ['garden', 'journey', 'settings'];
  const v = views.includes(name) ? name : 'garden';
  views.forEach((x) => {
    const el = $(`#view-${x}`);
    const active = x === v;
    if (active && el.hidden) { el.classList.remove('is-entering'); void el.offsetWidth; el.classList.add('is-entering'); }
    el.hidden = !active;
  });
  document.querySelectorAll('.tab').forEach((t) => {
    if (t.dataset.view === v) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  if (v === 'settings') refreshAccess();
  if (focus) $(`#view-${v} h1`).focus({ preventScroll: true });
}
document.querySelectorAll('h1').forEach((h) => h.setAttribute('tabindex', '-1'));
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { history.replaceState(null, '', `#${t.dataset.view}`); showView(t.dataset.view); }));
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-goto]');
  if (go) {
    history.replaceState(null, '', `#${go.dataset.goto}`);
    showView(go.dataset.goto, !go.dataset.focus);
    if (go.dataset.focus) highlightAccessStep();
  }
  const link = e.target.closest('[data-view-link]');
  if (link) { e.preventDefault(); history.replaceState(null, '', '#garden'); showView('garden'); }
});
window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

// ---------- actions ----------
$('#startBtn').addEventListener('click', async () => {
  const btn = $('#startBtn');
  btn.disabled = true;
  try {
    await send('start', { minutes: selectedMinutes() });
    $('#giveUpBtn').focus();
  } catch (err) {
    toast(`Couldn’t start: ${err.message}`);
  } finally {
    btn.disabled = false;
  }
});

$('#giveUpBtn').addEventListener('click', () => {
  const s = state.session;
  if (!s) return;
  const now = Date.now();
  const frac = (now - s.startedAt) / (s.endsAt - s.startedAt);
  const done = Math.floor(s.minutes * Math.min(1, frac));
  const partial = Math.max(0, partialRewardFor(s.minutes) - s.distractions);
  const toMark = (s.startedAt + (s.endsAt - s.startedAt) * PARTIAL_THRESHOLD - now) * s.speed; // focus-time ms to the 2/3 mark
  let text;
  if (frac >= 1) {
    text = 'Your time is already up, so this session counts as completed with the full reward.';
  } else if (frac >= PARTIAL_THRESHOLD) {
    text = `You’re past 2/3 of this session, so quitting now keeps a partial reward of +${partial} ${partial === 1 ? 'drop' : 'drops'}. It will be logged as partial, not completed, and won’t count toward your streak.`;
  } else {
    text = `You’re ${done} of ${s.minutes} ${s.minutes === 1 ? 'minute' : 'minutes'} in. Quitting now counts as not completed: no drops from this session and your growing tree wilts a little (it recovers after your next completed session). Drops you already have and your garden stay safe. Stay ${fmtLeft(toMark)} longer to keep a partial reward.`;
  }
  $('#giveUpText').textContent = text;
  $('#giveUpDialog').showModal();
});
$('#keepGoing').addEventListener('click', () => $('#giveUpDialog').close());
$('#confirmGiveUp').addEventListener('click', async () => {
  $('#giveUpDialog').close();
  try { await send('giveup'); } catch (err) { toast(err.message); }
});

$('#demoToggle').addEventListener('change', (e) => {
  send('settings', { demo: e.target.checked }).then(() => toast(e.target.checked ? 'Demo mode on: 1 focus minute = 1 second' : 'Demo mode off')).catch((err) => toast(err.message));
});
$('#blockingToggle').addEventListener('change', (e) => {
  send('settings', { blocking: e.target.checked }).catch((err) => toast(err.message));
});
$('#siteForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#siteInput');
  const domain = normalizeDomain(input.value);
  const err = $('#siteError');
  if (!domain) {
    const host = input.value.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '');
    err.textContent = isPublicSuffix(host)
      ? `${host} is shared by many sites. Add the specific site instead, e.g. bbc.${host}`
      : 'Enter a site like youtube.com';
    input.setAttribute('aria-invalid', 'true');
    return;
  }
  if (state.settings.sites.includes(domain)) { err.textContent = `${domain} is already on the list`; return; }
  err.textContent = '';
  input.removeAttribute('aria-invalid');
  const req = requestAccess([domain]); // ask while we still have the user gesture
  send('settings', { sites: [...state.settings.sites, domain] })
    .then(() => { input.value = ''; return req; })
    .then((ok) => toast(ok ? `${domain} added` : `${domain} added, but Chrome access wasn’t granted yet`))
    .catch((er) => toast(er.message));
});
$('#siteList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-remove]');
  if (!btn) return;
  const d = btn.dataset.remove;
  send('settings', { sites: state.settings.sites.filter((x) => x !== d) })
    .then(() => chrome.permissions.remove({ origins: originsFor(d) }).catch(() => {}))
    .then(() => { refreshAccess(); toast(`${d} removed`); $('#siteInput').focus(); });
});
$('#grantBtn').addEventListener('click', () => {
  const missing = state.settings.sites.filter((d) => access[d] === false);
  requestAccess(missing).then((ok) => toast(ok ? 'Access granted. Sites will be paused while you focus.' : 'Access not granted'));
});
$('#seedBtn').addEventListener('click', () => {
  lastPlantedSeen = Date.now();
  sessionStorage.setItem('flowLastPlanted', String(lastPlantedSeen));
  send('seed').then(() => toast('Sample garden loaded')).catch((err) => toast(err.message));
});
$('#resetBtn').addEventListener('click', () => $('#resetDialog').showModal());
$('#cancelReset').addEventListener('click', () => $('#resetDialog').close());
$('#confirmReset').addEventListener('click', () => {
  $('#resetDialog').close();
  send('reset').then(() => toast('All data reset')).catch((err) => toast(err.message));
});

// ---------- boot ----------
$('#island').innerHTML = islandSVG();
$('#dropIcon').innerHTML = DROP_ICON;
buildRain();
clock();
setInterval(clock, 1000);
setInterval(tick, 200);
showView(location.hash.slice(1) || 'garden');
send('state').then(refreshAccess).catch((err) => toast(err.message));
