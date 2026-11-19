// QFlou pause page ("Your garden is waiting."). Chrome shows it instead of a listed site during a focus
// session (declarativeNetRequest redirect set up by sw.js). The address you tried to open arrives in this
// page's #fragment only; it is never stored or sent anywhere.
(function () {
  'use strict';
  var FT = self.FT;
  var E = FT.engine;
  var $ = function (sel) { return document.querySelector(sel); };
  var NEWTAB = chrome.runtime.getURL('newtab.html');
  var TIMING = { TICK_MS: 250, FINISHED_MS: 1500, EVAPORATE_MS: 900, EVAPORATE_REDUCED_MS: 50 };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Never act inside a frame: the pause page must be a real tab you are looking at.
  var framed;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (framed) { document.body.textContent = ''; return; }

  var raw = location.hash.slice(1);
  var target = /^https?:\/\//i.test(raw) ? raw : '';
  var host = '';
  try { host = target ? new URL(target).hostname.replace(/^www\./, '').replace(/\.$/, '') : ''; } catch (e) { target = ''; }
  var again = new URLSearchParams(location.search).has('again'); // a 5-minute window just ran out
  var domain = '';
  var leaving = false;
  var busy = false;
  var finishedAt = 0;

  var word = function (n, one) { return n === 1 ? one : one + 's'; };
  var plural = function (n, one) { return n + ' ' + word(n, one); };
  var clockFor = function (s, realMs) { return FT.fmtClock(realMs); };
  var timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  /** 0.3.2 (task 6): when a "Continue anyway" pressed now would end (never after the session itself). */
  var closesAt = function (s, now) { return Math.min(s.endsAt, now + FT.continueLength()); };

  function go(url) {
    if (leaving) return;
    leaving = true;
    location.replace(url || NEWTAB);
  }

  function update() {
    if (leaving) return;
    var st = E.load();
    var s = st.session;
    var now = Date.now();
    // FTW2-004: the clock moved back past Pause. The new tab page undoes the pause and tells the user;
    // this page only says so (reconciling here would swallow that message).
    var clockBack = !!(s && FT.clockBeforePause(s, now));
    if (clockBack && $('#status').textContent !== FT.MSG.CLOCK_UNDO_STATUS) $('#status').textContent = FT.MSG.CLOCK_UNDO_STATUS;
    if (!s) {
      // The new tab page may record the end first: a session that just completed still forwards to the site.
      var last = st.sessions && st.sessions[0];
      var justDone = last && last.status === 'completed' && now - last.endedAt < 60000 && now >= last.endedAt - 1000;
      if (!justDone) { if (!finishedAt) showNoSession(); return; } // ended early (e.g. "End early" in another tab)
    }
    if (!s || now >= s.endsAt) {
      if (finishedAt) return;
      finishedAt = now;
      $('#pauseTitle').textContent = 'Session finished. Enjoy!';
      $('#again').hidden = true;
      $('#left').textContent = 'Your focus time is over, taking you to the site.';
      $('#status').textContent = 'Session finished. Opening the site.';
      $('#continue').hidden = true;
      $('#back').hidden = true;
      setTimeout(function () { E.reconcile(); E.flush().then(function () { go(target); }); }, TIMING.FINISHED_MS);
      $('#pause').hidden = false;
      return;
    }
    // Already opened with "Continue anyway" (e.g. from another tab): go straight there, no extra cost.
    if (!busy && domain && FT.windowFor(s, domain, now)) { go(target); return; }
    var left = clockFor(s, FT.focusLeft(s, now));
    var r = FT.rewardsNow(s, now); // 0.3.2: the same numbers as the New Tab page
    if (domain && target) { renderCost(s); renderCloseAt(s, now); }
    var paused = FT.isPaused(s, now);
    // UX-04: a paused session says so; sites stay paused meanwhile.
    var eyebrow = paused ? 'Session paused' : 'Focus session in progress';
    if ($('#pauseEyebrow').textContent !== eyebrow) $('#pauseEyebrow').textContent = eyebrow;
    var txt = paused
      ? 'Your timer is on hold (' + clockFor(s, FT.pauseLeft(s, now)) + ' of pause left). It stays paused until your focus ends.'
      : left + ' left in your ' + s.minutes + '-min focus, with ' + (r.atFloor ? '+1 raindrop (the minimum)' : '+' + plural(r.finish, 'raindrop')) + ' waiting.';
    if ($('#left').textContent !== txt) $('#left').textContent = txt;
  }

  /** 0.3.2 (task 6): say before the press when the site will be paused again. */
  function renderCloseAt(s, now) {
    if (busy) return;
    var until = closesAt(s, now);
    var txt = until >= s.endsAt
      ? 'If you continue, ' + domain + ' stays open until your focus ends at ' + timeFmt.format(until) + '.'
      : 'If you continue, ' + domain + ' is paused again at ' + timeFmt.format(until) + '.';
    var el = $('#closeAt');
    el.hidden = false;
    if (el.textContent !== txt) el.textContent = txt;
  }

  /** Quân's decision (UX-11): the 1-raindrop floor stays, and the button says honestly when a press costs nothing. */
  var costShown = null;
  function renderCost(s) {
    var free = FT.continueIsFree(s);
    if (free === costShown) return;
    costShown = free;
    var label = free ? 'Continue anyway · 5 min · no raindrops left to lose' : 'Continue anyway · 5 min · −1';
    $('#continueText').textContent = label;
    $('#continueDrop').style.display = free ? 'none' : '';
    // The accessible name starts with the visible label (WCAG 2.5.3), then spells out the cost.
    $('#continue').setAttribute('aria-label', free
      ? label + ': opens ' + domain + ' for ' + FT.CONTINUE_MINUTES + ' minutes. This session already keeps only its minimum of 1 raindrop, so it costs nothing'
      : label + ' raindrop: opens ' + domain + ' for ' + FT.CONTINUE_MINUTES + ' minutes, costs ' + FT.CONTINUE_COST + ' raindrop');
    $('#note').textContent = free
      ? 'A gentle pause, not a wall. “Continue anyway” opens this site for 5 minutes. This session is already down to its minimum of 1 raindrop, so there are no raindrops left to lose.'
      : 'A gentle pause, not a wall. Each “Continue anyway” opens this site for 5 minutes and costs 1 raindrop.';
  }

  /** UX-04: outside a focus session (a stale rule) the page never blocks: it offers the site instead. */
  function showNoSession() {
    if (leaving) return;
    $('#pause').hidden = false;
    $('#pauseEyebrow').textContent = FT.APP_NAME;
    $('#pauseTitle').textContent = 'No focus session right now';
    $('#again').hidden = true;
    $('#site').parentNode.hidden = true;
    $('#note').hidden = true;
    $('#continue').hidden = true;
    $('#back').hidden = true;
    var b = $('#openSite');
    b.hidden = !target;
    b.textContent = 'Open ' + (host || 'this site');
    document.title = FT.APP_NAME;
    if (!b.hidden) b.focus();
  }

  function main() {
    var st = E.reconcile();
    var s = st.session;
    domain = st.settings.sites.filter(function (d) { return host && FT.hostMatches(host, d); })
      .sort(function (a, b) { return b.length - a.length; })[0] || '';
    if (!s) { showNoSession(); return; } // no session (stale rule): don't get in the way
    if (Date.now() >= s.endsAt) { go(target); return; } // time is up: the site opens
    $('#pause').hidden = false;
    var shown = domain || host || 'This site';
    $('#site').textContent = shown;
    document.title = 'Paused · ' + shown + ' · ' + FT.APP_NAME;
    if (again && domain) {
      $('#again').hidden = false;
      $('#again').textContent = 'Your ' + FT.CONTINUE_MINUTES + ' minutes on ' + domain + ' are up.';
      $('#status').textContent = domain + ' is paused again.';
    }
    if (!target || !domain) $('#continue').hidden = true; // nothing valid to continue to
    // The accessible name starts with the visible label (WCAG 2.5.3), then spells out the cost.
    else renderCost(s);
    update();
    setInterval(update, TIMING.TICK_MS);
    E.onChange(update);
    $('#back').focus();
  }

  // Back to focus: the page you came from (or your garden); after "5 minutes are up" always your garden.
  /** Resolves once the service worker has removed this site's redirect rule (or after `ms`). */
  function ruleLifted(d, ms) {
    var needle = ')?' + d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(:';
    var end = Date.now() + ms;
    return new Promise(function (resolve) {
      (function poll() {
        chrome.declarativeNetRequest.getSessionRules().then(function (rules) {
          var still = rules.some(function (r) { return r.condition.regexFilter && r.condition.regexFilter.indexOf(needle) >= 0; });
          if (!still || Date.now() > end) resolve(); else setTimeout(poll, 100);
        }, function () { resolve(); });
      })();
    });
  }

  $('#back').addEventListener('click', function () {
    if (!again && history.length > 1) { leaving = true; history.back(); setTimeout(function () { leaving = false; go(NEWTAB); }, 800); return; }
    go(NEWTAB);
  });
  $('#openSite').addEventListener('click', function () { go(target); });
  $('#continue').addEventListener('click', function () {
    if (busy) return;
    busy = true;
    $('#continue').disabled = true;
    $('#back').disabled = true;
    var wasFree = FT.continueIsFree(E.load().session);
    var after;
    try {
      after = E.distraction(domain); // opens only this site for 5 minutes, fixed cost of 1 raindrop
    } catch (err) {
      busy = false;
      $('#continue').disabled = false;
      $('#back').disabled = false;
      $('#status').textContent = (err && err.message) || 'Something went wrong. Please try again.';
      return;
    }
    // 0.3.2 (task 6): the exact closing time, on the page and in the tab title, before the site opens.
    var win = after && after.session && FT.windowFor(after.session, domain, Date.now());
    var at = win ? timeFmt.format(win.until) : '';
    var endsWithSession = win && after.session && win.until >= after.session.endsAt;
    var closing = !win ? '' : endsWithSession ? ' It stays open until your focus ends at ' + at + '.' : ' It pauses again at ' + at + '.';
    $('#status').textContent = (wasFree ? 'No raindrop lost (this session is at its minimum). Opening ' : 'One raindrop evaporated. Opening ')
      + domain + ' for ' + FT.CONTINUE_MINUTES + ' minutes.' + closing;
    if (win) { $('#closeAt').hidden = false; $('#closeAt').textContent = 'Opening ' + domain + '.' + closing; }
    document.title = win ? 'Opening ' + domain + ' until ' + at + '…' : 'Opening ' + domain + '…';
    document.body.classList.add('is-evaporating');
    var wait = new Promise(function (r) { setTimeout(r, reduceMotion.matches ? TIMING.EVAPORATE_REDUCED_MS : TIMING.EVAPORATE_MS); });
    // Save, let the service worker lift this site's rule, then open it.
    var synced = E.flush().then(function () {
      chrome.runtime.sendMessage({ type: 'sync' }).catch(function () { return null; });
      return ruleLifted(domain, 4000);
    }).catch(function () { return null; });
    Promise.all([wait, synced]).then(function () { go(target); });
  });

  E.ready.then(main);
})();
