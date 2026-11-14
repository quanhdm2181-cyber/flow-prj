import { STORAGE_KEY, normalizeState, normalizeDomain, rewardFor, fmtClock } from './shared.js';

const $ = (s) => document.querySelector(s);
const raw = location.hash.slice(1);
const target = /^https?:\/\//i.test(raw) ? raw : '';
const domain = normalizeDomain(target);
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function go(url) { location.replace(url); }

async function main() {
  // Never act inside a frame: the pause page must be a real tab the user is looking at.
  if (window.top !== window) {
    document.body.textContent = '';
    return;
  }
  const o = await chrome.storage.local.get(STORAGE_KEY);
  const state = normalizeState(o[STORAGE_KEY]);
  const s = state.session;
  if (!s || Date.now() >= s.endsAt) {
    // No active session (stale rule): don't get in the way.
    if (target) go(target); else go(chrome.runtime.getURL('newtab.html'));
    return;
  }
  $('#pause').hidden = false;
  $('#site').textContent = domain || 'This site';
  if (!target || !domain) $('#continue').hidden = true; // nothing valid to continue to
  let finished = false;
  const update = () => {
    if (Date.now() >= s.endsAt) {
      if (finished) return;
      finished = true;
      $('#pauseTitle').textContent = 'Session finished. Enjoy!';
      $('#left').textContent = 'Your focus time is over, taking you to the site.';
      $('#status').textContent = 'Session finished. Opening the site.';
      $('#continue').hidden = true;
      $('#back').hidden = true;
      setTimeout(() => go(target || chrome.runtime.getURL('newtab.html')), 1500);
      return;
    }
    const left = Math.max(0, s.endsAt - Date.now()) * s.speed;
    const reward = Math.max(1, rewardFor(s.minutes) - s.distractions);
    $('#left').textContent = `${fmtClock(left)} left in your ${s.minutes}-min focus, with +${reward} drops waiting.`;
  };
  update();
  setInterval(update, 500);
  $('#back').focus();
  $('#back').addEventListener('click', () => go(chrome.runtime.getURL('newtab.html')));
  $('#continue').addEventListener('click', async () => {
    $('#continue').disabled = true;
    $('#back').disabled = true;
    $('#status').textContent = 'One drop evaporated. Opening the site.';
    document.body.classList.add('is-evaporating');
    const res = await chrome.runtime.sendMessage({ type: 'distraction', domain }).catch(() => null);
    if (!res || !res.ok) {
      document.body.classList.remove('is-evaporating');
      $('#continue').disabled = false;
      $('#back').disabled = false;
      $('#status').textContent = 'Something went wrong. Please try again.';
      return;
    }
    setTimeout(() => go(target || chrome.runtime.getURL('newtab.html')), reduce ? 50 : 900);
  });
}
main();
