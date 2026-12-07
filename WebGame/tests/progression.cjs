'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ROOMS, getProgress, restoreNext } = require('../src/progression.js');

const fullRatings = Array(8).fill(3);
let passed = 0;
function test(name, run) {
  run();
  passed++;
  console.log(`PASS ${name}`);
}

test('Four arcade areas expose the expected cosmetic costs and coin milestones', () => {
  assert.deepEqual(ROOMS.map(room => room.title), ['Lobby', 'Cabinet Row', 'Prize Counter', 'Main Stage']);
  assert.deepEqual(ROOMS.map(room => room.reward), [100, 150, 200, 300]);
  assert.deepEqual(ROOMS.map(room => room.upgrades.map(upgrade => upgrade.cost)),
    [[1, 1, 2], [1, 2, 2], [1, 2, 3], [2, 2, 2]]);
  assert.equal(new Set(ROOMS.map(room => room.id)).size, 4);
  const titles = ROOMS.flatMap(room => room.upgrades.map(upgrade => upgrade.title));
  assert.equal(titles.length, 12);
  assert(titles.every(title => typeof title === 'string' && title.length > 0));
});

test('Existing best-rating saves migrate with earned stars and no prior restoration', () => {
  const oldSave = { stars: [3, 2, 1, 0], unlocked: 3 };
  const progress = getProgress(oldSave.stars, oldSave.restoration);
  assert.equal(progress.earnedStars, 6);
  assert.equal(progress.spentStars, 0);
  assert.equal(progress.availableStars, 6);
  assert.equal(progress.completed, 0);
  assert.equal(progress.totalUpgrades, 12);
  assert.deepEqual(progress.next, {
    roomIndex: 0, upgradeIndex: 0, title: ROOMS[0].upgrades[0].title, cost: 1, affordable: true
  });
  assert.equal(oldSave.restoration, undefined, 'Reading migration state must not modify its caller');
});

test('Only the first eight valid integer best ratings contribute stars', () => {
  assert.equal(getProgress([3, 2, 1, 0, '3', 1.5, -1, 4, 3]).earnedStars, 6);
  assert.equal(getProgress([...fullRatings, 3, 3]).earnedStars, 24);
  assert.equal(getProgress([NaN, Infinity, null, undefined, true, {}, [], '2']).earnedStars, 0);
  for (const stars of [undefined, null, {}, 3, '3,2,1']) {
    assert.equal(getProgress(stars).earnedStars, 0);
  }
});

test('Malformed restoration counts normalize and excessive counts clamp safely', () => {
  for (const snapshot of [undefined, null, {}, [], '3', 3, { completed: -1 },
    { completed: 1.5 }, { completed: '3' }, { completed: NaN }, { completed: Infinity }]) {
    assert.equal(getProgress(fullRatings, snapshot).completed, 0);
  }
  for (const completed of [12, 13, 999, Number.MAX_SAFE_INTEGER, 1e20]) {
    const progress = getProgress(fullRatings, { completed });
    assert.equal(progress.completed, 12);
    assert.equal(progress.spentStars, 21);
    assert.equal(progress.availableStars, 3);
  }
});

test('Saved restoration never spends more stars than the best ratings provide', () => {
  const expectedCounts = [0, 1, 2, 2, 3, 4, 4, 5, 5, 6, 7, 7, 8, 8, 8, 9];
  for (let stars = 0; stars < expectedCounts.length; stars++) {
    const ratings = Array(8).fill(0);
    for (let index = 0, remaining = stars; index < 8 && remaining > 0; index++) {
      ratings[index] = Math.min(3, remaining);
      remaining -= ratings[index];
    }
    const progress = getProgress(ratings, { completed: 999 });
    assert.equal(progress.completed, expectedCounts[stars], `Affordable prefix for ${stars} stars`);
    assert(progress.spentStars <= progress.earnedStars);
    assert.equal(progress.availableStars, progress.earnedStars - progress.spentStars);
    if (progress.next) assert.equal(progress.next.affordable, false);
  }
});

test('Area and upgrade locks follow one sequential restoration path', () => {
  const initial = getProgress([], {});
  assert.deepEqual(initial.rooms.map(room => room.status), ['current', 'locked', 'locked', 'locked']);
  assert.deepEqual(initial.rooms[0].upgrades.map(upgrade => upgrade.status), ['next', 'locked', 'locked']);
  assert(initial.rooms.slice(1).every(room => room.upgrades.every(upgrade => upgrade.status === 'locked')));
  assert.equal(initial.next.affordable, false);

  const partial = getProgress(fullRatings, { completed: 1 });
  assert.deepEqual(partial.rooms[0].upgrades.map(upgrade => upgrade.status), ['restored', 'next', 'locked']);

  for (const completed of [3, 6, 9]) {
    const progress = getProgress(fullRatings, { completed });
    const currentRoom = completed / 3;
    assert(progress.rooms.slice(0, currentRoom).every(room => room.status === 'restored'));
    assert.equal(progress.rooms[currentRoom].status, 'current');
    assert(progress.rooms.slice(currentRoom + 1).every(room => room.status === 'locked'));
    assert.equal(progress.next.roomIndex, currentRoom);
    assert.equal(progress.next.upgradeIndex, 0);
  }
});

test('Restoration spends the next cost without changing best ratings', () => {
  const ratings = Object.freeze([3, 1]);
  const snapshot = Object.freeze({ completed: 0 });
  const result = restoreNext(ratings, snapshot, 0);
  assert.deepEqual(result, { snapshot: { completed: 1 }, coins: 0 });
  assert.deepEqual(snapshot, { completed: 0 });
  assert.deepEqual(ratings, [3, 1]);
  const progress = getProgress(ratings, result.snapshot);
  assert.equal(progress.earnedStars, 4);
  assert.equal(progress.spentStars, 1);
  assert.equal(progress.availableStars, 3);
});

test('Replay of the same rating adds nothing; a best-rating improvement adds only its delta', () => {
  const saved = { completed: 3 };
  const before = getProgress([3, 1], saved);
  assert.equal(before.spentStars, 4);
  assert.equal(before.availableStars, 0);
  assert.equal(restoreNext([3, 1], saved, 3), null);
  const replay = getProgress([3, 1], saved);
  assert.deepEqual(replay, before);
  const improved = getProgress([3, 3], saved);
  assert.equal(improved.completed, before.completed);
  assert.equal(improved.spentStars, before.spentStars);
  assert.equal(improved.availableStars - before.availableStars, 2);
  assert(improved.next.affordable);
});

test('Insufficient stars and stale or malformed expected counts grant no upgrade or coins', () => {
  assert.equal(restoreNext([], {}, 0), null);
  const first = restoreNext(fullRatings, { completed: 0 }, 0);
  assert.deepEqual(first, { snapshot: { completed: 1 }, coins: 0 });
  for (const expected of [0, 2, -1, undefined, null, '1', 1.5, NaN, Infinity]) {
    assert.equal(restoreNext(fullRatings, first.snapshot, expected), null);
  }
  assert.deepEqual(first.snapshot, { completed: 1 });
  assert.deepEqual(restoreNext(fullRatings, first.snapshot, 1),
    { snapshot: { completed: 2 }, coins: 0 });
});

test('Coin rewards occur only at room completion and stale milestone clicks cannot repeat them', () => {
  let snapshot = { completed: 0 }, grantedCoins = 0;
  const milestones = new Map([[3, 100], [6, 150], [9, 200], [12, 300]]);
  for (let expected = 0; expected < 12; expected++) {
    const result = restoreNext(fullRatings, snapshot, expected);
    assert(result);
    assert.equal(result.snapshot.completed, expected + 1);
    assert.equal(result.coins, milestones.get(expected + 1) || 0);
    grantedCoins += result.coins;
    snapshot = result.snapshot; // Main saves this before handling another click.
    assert.equal(restoreNext(fullRatings, snapshot, expected), null);
  }
  assert.equal(grantedCoins, 750);
});

test('Maximum restoration uses 21 of 24 stars and leaves no next upgrade', () => {
  const progress = getProgress(fullRatings, { completed: 12 });
  assert.equal(progress.earnedStars, 24);
  assert.equal(progress.spentStars, 21);
  assert.equal(progress.availableStars, 3);
  assert.equal(progress.completed, 12);
  assert.equal(progress.next, null);
  assert(progress.rooms.every(room => room.status === 'restored'));
  assert(progress.rooms.every(room => room.upgrades.every(upgrade => upgrade.status === 'restored')));
  assert.equal(restoreNext(fullRatings, { completed: 12 }, 12), null);
});

test('Saved restoration round-trips without auto-paying milestones or exposing catalog references', () => {
  const saved = JSON.parse(JSON.stringify({ completed: 6 }));
  const first = getProgress(fullRatings, saved);
  const reloaded = getProgress(fullRatings, saved);
  assert.deepEqual(reloaded, first);
  assert.equal(first.spentStars, 9);
  assert.equal(first.next.roomIndex, 2);
  assert.equal(restoreNext(fullRatings, saved, 6).coins, 0);
  first.rooms[0].upgrades[0].title = 'Changed view';
  first.next.cost = 999;
  assert.equal(ROOMS[0].upgrades[0].title, 'Polish the floor');
  assert.equal(getProgress(fullRatings, saved).next.cost, 1);
});

test('Progression works as a standalone browser global without DOM or CommonJS', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/progression.js'), 'utf8');
  const browserProgression = vm.runInNewContext(`${source}\nProgression;`, {});
  assert.equal(browserProgression.ROOMS.length, 4);
  const result = browserProgression.restoreNext([3], { completed: 0 }, 0);
  assert.equal(result.snapshot.completed, 1);
  assert.equal(result.coins, 0);
});

console.log(`\n${passed} arcade-restoration progression checks passed.`);
