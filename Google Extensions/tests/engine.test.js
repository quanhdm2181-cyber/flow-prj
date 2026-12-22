'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { createEngine, createWorker, MIN } = require('./helpers.js');

// Written out by hand on purpose (see "Focus sessions" and "2/3 rule" in the README), not read from the code under test.
const REWARDS = [
  { minutes: 10, full: 2, partial: 1 },
  { minutes: 20, full: 4, partial: 2 },
  { minutes: 30, full: 6, partial: 3 },
  { minutes: 60, full: 12, partial: 6 },
];
const BREAK = 5 * MIN;

/** Start a session and end it early after `ms`. */
async function endEarly(garden, minutes, ms) {
  const g = await createEngine(garden);
  g.engine.start(minutes);
  await g.advance(ms);
  g.engine.giveup();
  return g.saved();
}
/** Start a session and let it run to the end. */
async function complete(garden, minutes) {
  const g = await createEngine(garden);
  g.engine.start(minutes);
  await g.advance(minutes * MIN);
  g.engine.reconcile();
  return g.saved();
}

describe('rewards per session length', () => {
  for (const { minutes, full } of REWARDS) {
    test(`a completed ${minutes}-minute session earns ${full} raindrops`, async () => {
      // totalDrops, not drops: 60 minutes also pays for the first tree (10 raindrops).
      const st = await complete(null, minutes);
      assert.equal(st.totalDrops, full);
      assert.equal(st.session, null);
      assert.equal(st.sessions.length, 1);
      assert.equal(st.sessions[0].status, 'completed');
      assert.equal(st.sessions[0].drops, full);
      assert.equal(st.sessions[0].focusedMinutes, minutes);
    });
  }

  test('nothing is earned until the timer reaches the end', async () => {
    const g = await createEngine();
    g.engine.start(20);
    await g.advance(20 * MIN - 1);
    g.engine.reconcile();
    let st = await g.saved();
    assert.ok(st.session);
    assert.equal(st.totalDrops, 0);
    await g.advance(1);
    g.engine.reconcile();
    st = await g.saved();
    assert.equal(st.session, null);
    assert.equal(st.totalDrops, 4);
  });

  test('a session is rewarded once, even if it is settled again', async () => {
    const g = await createEngine();
    g.engine.start(20);
    await g.advance(60 * MIN);
    g.engine.reconcile();
    g.engine.reconcile();
    g.engine.giveup();
    const st = await g.saved();
    assert.equal(st.totalDrops, 4);
    assert.equal(st.sessions.length, 1);
  });

  test('a tree is planted when its price is reached and the rest stays banked', async () => {
    const st = await complete({ drops: 9, totalDrops: 9, nextSpecies: 'pine' }, 20); // 9 + 4, first tree costs 10
    assert.deepEqual(st.garden.map((t) => t.species), ['pine']);
    assert.equal(st.drops, 3);
    assert.equal(st.totalDrops, 13);
    assert.equal(st.nextIndex, 1);
  });
});

describe('two-thirds rule', () => {
  for (const { minutes, partial } of REWARDS) {
    const mark = (minutes * MIN * 2) / 3;
    test(`${minutes} minutes: stopping at 2/3 earns ${partial}, one millisecond earlier earns 0`, async () => {
      const at = await endEarly(null, minutes, mark);
      assert.equal(at.sessions[0].status, 'partial');
      assert.equal(at.totalDrops, partial);
      const before = await endEarly(null, minutes, mark - 1);
      assert.equal(before.sessions[0].status, 'incomplete');
      assert.equal(before.totalDrops, 0);
    });
  }

  test('paused time does not count toward the 2/3 mark', async () => {
    const g = await createEngine();
    g.engine.start(30); // the mark is at 20 focused minutes
    await g.advance(10 * MIN);
    g.engine.pause();
    await g.advance(5 * MIN);
    await g.advance(10 * MIN - 1); // 25 minutes on the clock, just under 20 focused
    assert.equal(g.FT.rewardsNow(g.engine.load().session).stopNow, 0);
    await g.advance(1);
    g.engine.giveup();
    const st = await g.saved();
    assert.equal(st.sessions[0].status, 'partial');
    assert.equal(st.sessions[0].focusedMinutes, 20);
    assert.equal(st.totalDrops, 3);
  });
});

describe('wilting', () => {
  test('stopping before 2/3 wilts the growing tree one level and keeps banked raindrops', async () => {
    const st = await endEarly({ drops: 5, totalDrops: 5 }, 20, 5 * MIN);
    assert.equal(st.wilt, 1);
    assert.equal(st.drops, 5);
    assert.equal(st.lastEvent.wiltBefore, 0);
    assert.equal(st.lastEvent.wiltAfter, 1);
  });

  test('wilting stops at level 3', async () => {
    const g = await createEngine({ drops: 5, totalDrops: 5 });
    const levels = [];
    for (let i = 0; i < 4; i += 1) {
      g.engine.start(20);
      await g.advance(MIN);
      g.engine.giveup();
      levels.push((await g.saved()).wilt);
    }
    assert.deepEqual(levels, [1, 2, 3, 3]);
  });

  test('a seed with no raindrops never wilts', async () => {
    const st = await endEarly(null, 20, 5 * MIN);
    assert.equal(st.wilt, 0);
    assert.equal(st.lastEvent.seedSafe, true);
  });

  test('a partial session neither wilts nor heals the tree', async () => {
    const st = await endEarly({ drops: 2, totalDrops: 2, wilt: 2 }, 20, 15 * MIN);
    assert.equal(st.sessions[0].status, 'partial');
    assert.equal(st.wilt, 2);
  });

  test('a completed session heals the tree fully', async () => {
    const st = await complete({ drops: 1, totalDrops: 1, wilt: 3 }, 10);
    assert.equal(st.wilt, 0);
    assert.equal(st.garden.length, 0); // healed by completing, not because a new tree started
  });
});

describe('"Continue anyway" cost', () => {
  /** Press "Continue anyway" `times` times, each after the previous break has run out. */
  async function press(g, times) {
    for (let i = 0; i < times; i += 1) {
      g.engine.distraction('youtube.com');
      await g.advance(BREAK);
    }
  }

  test('each press costs 1 raindrop of the full reward, never more', async () => {
    for (const [times, earned] of [[1, 5], [2, 4], [3, 3]]) {
      const g = await createEngine();
      g.engine.start(30);
      await press(g, times);
      await g.advance(30 * MIN);
      g.engine.reconcile();
      const st = await g.saved();
      assert.equal(st.sessions[0].distractions, times);
      assert.equal(st.totalDrops, earned);
    }
  });

  test('pressing again while the break runs costs nothing and does not extend it', async () => {
    const g = await createEngine();
    g.engine.start(30);
    g.engine.distraction('youtube.com');
    const until = g.engine.load().session.allowed[0].until;
    await g.advance(BREAK - 1);
    g.engine.distraction('reddit.com');
    let { session } = await g.saved();
    assert.equal(session.distractions, 1);
    assert.equal(session.allowed[0].until, until);
    await g.advance(1); // the break is over: the next press is charged again
    g.engine.distraction('reddit.com');
    ({ session } = await g.saved());
    assert.equal(session.distractions, 2);
  });

  test('a completed session always keeps at least 1 raindrop', async () => {
    const g = await createEngine();
    g.engine.start(20); // worth 4
    await press(g, 4);
    g.engine.reconcile();
    const st = await g.saved();
    assert.equal(st.sessions[0].distractions, 4);
    assert.equal(st.totalDrops, 1);
  });

  test('a partial session can drop to 0 raindrops, never below', async () => {
    const g = await createEngine({ drops: 5, totalDrops: 5 });
    g.engine.start(20); // partial is worth 2
    await press(g, 3);
    g.engine.giveup();
    const st = await g.saved();
    assert.equal(st.sessions[0].status, 'partial');
    assert.equal(st.sessions[0].drops, 0);
    assert.equal(st.drops, 5);
  });

  test('it is free when it could not help: no listed sites, or under 2 seconds left', async () => {
    const empty = await createEngine();
    empty.engine.settings({ sites: [] });
    empty.engine.start(20);
    empty.engine.distraction();
    assert.equal((await empty.saved()).session.distractions, 0);

    const late = await createEngine();
    late.engine.start(20);
    await late.advance(20 * MIN - 1999);
    late.engine.distraction('youtube.com');
    assert.equal((await late.saved()).session.distractions, 0);
  });

  test('it is refused for a site that is not listed and during Pause, at no cost', async () => {
    const g = await createEngine();
    g.engine.start(20);
    assert.throws(() => g.engine.distraction('example.com'), /Not a site on your list/);
    g.engine.pause();
    assert.throws(() => g.engine.distraction('youtube.com'), /on hold/);
    assert.equal((await g.saved()).session.distractions, 0);
  });
});

// The engine decides when the break runs; sw.js turns that into Chrome's blocking rules. Both run together here.
describe('site pause', () => {
  async function setup() {
    const page = await createEngine();
    page.engine.settings({ sites: ['youtube.com', 'reddit.com'] });
    const worker = await createWorker(page);
    await worker.sync();
    /** Which of the two listed sites are paused right now. */
    const paused = async () => {
      await worker.sync();
      return ['https://www.youtube.com/watch?v=1', 'https://reddit.com/'].map(worker.isBlocked);
    };
    return { page, worker, paused };
  }

  test('listed sites and their subdomains are paused only while a session runs', async () => {
    const { page, worker, paused } = await setup();
    assert.deepEqual(await paused(), [false, false]);
    page.engine.start(20);
    assert.deepEqual(await paused(), [true, true]);
    assert.equal(worker.isBlocked('https://m.youtube.com/'), true);
    assert.equal(worker.isBlocked('https://example.com/'), false);
    assert.equal(worker.isBlocked('https://notyoutube.com/'), false);
    assert.equal(worker.isBlocked('https://example.com/?next=https://youtube.com/'), false);
    await page.advance(20 * MIN);
    assert.deepEqual(await paused(), [false, false]);
  });

  test('ending a session early opens the sites again', async () => {
    const { page, paused } = await setup();
    page.engine.start(20);
    assert.deepEqual(await paused(), [true, true]);
    page.engine.giveup();
    assert.deepEqual(await paused(), [false, false]);
  });

  test('"Continue anyway" opens every listed site for 5 minutes, then they pause again', async () => {
    const { page, worker, paused } = await setup();
    worker.openTabs.push({ id: 7, url: 'https://www.youtube.com/watch?v=1' });
    page.engine.start(20);
    page.engine.distraction('youtube.com');
    assert.deepEqual(await paused(), [false, false]);
    await page.advance(BREAK - 1);
    assert.deepEqual(await paused(), [false, false]);
    assert.deepEqual(worker.updatedTabs, []);
    await page.advance(1);
    assert.deepEqual(await paused(), [true, true]);
    // A tab still open on a listed site goes back to the pause page.
    assert.deepEqual(worker.updatedTabs, [
      { id: 7, url: 'chrome-extension://qflou/blocked.html?again=1#https://www.youtube.com/watch?v=1' },
    ]);
  });

  test('sites stay paused while the session itself is on Pause', async () => {
    const { page, paused } = await setup();
    page.engine.start(20);
    page.engine.pause();
    await page.advance(MIN);
    assert.deepEqual(await paused(), [true, true]);
  });
});
