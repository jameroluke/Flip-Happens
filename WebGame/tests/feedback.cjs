'use strict';

const assert = require('node:assert/strict');
const Engine = require('../src/engine.js');

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const latin = [
  0, 1, 2, 3,
  1, 2, 3, 0,
  2, 3, 0, 1,
  3, 0, 1, 2
];
const bentPath = [
  0, 0, 2, 3,
  2, 0, 0, 2,
  3, 2, 3, 1,
  1, 3, 2, 3
];

function fixture(board = latin, width = 4) {
  const game = new Engine.Game(0, seeded(7));
  game.config = {
    width, height: board.length / width, moves: 6,
    goals: { 0: 999, 1: 999, 2: 999, 3: 999 }
  };
  game.board = board.slice();
  game.moves = 6;
  game.score = 70;
  game.collected = [2, 3, 4, 5];
  assert.equal(Engine.groups(game.board, width).length, 0,
    'Feedback fixtures must start without matches');
  return game;
}

function snapshot(game) {
  return {
    board: game.board.slice(), moves: game.moves, score: game.score,
    collected: game.collected.slice(), state: game.state
  };
}

let passed = 0;
function test(name, run) {
  run();
  passed++;
  console.log(`PASS ${name}`);
}

test('Unmatched taps of all four types restore the original board', () => {
  for (let type = 0; type < 4; type++) {
    const game = fixture();
    const original = snapshot(game);
    const index = type;
    assert.equal(game.board[index], type);
    assert(game.begin([index]));
    assert.equal(game.board[index], type ^ 1);
    assert.equal(game.state, 'resolving');
    assert.equal(Engine.groups(game.board, 4).length, 0);
    assert.deepEqual(game.revertUnmatchedFlip(), [index]);
    assert.deepEqual(game.board, original.board);
    assert.equal(game.moves, original.moves - 1);
    assert.equal(game.score, original.score);
    assert.deepEqual(game.collected, original.collected);
    assert.equal(game.waves, 0);
    assert.equal(game.state, 'resolving', 'Rollback feedback must retain the input lock');
    assert.equal(game.finish(), 'ready');
    assert.deepEqual(game.board, original.board);
  }
});

test('An unmatched same-type drag restores every selected tile for one move', () => {
  const game = fixture(bentPath);
  const original = snapshot(game);
  const path = [0, 1, 5, 6];
  assert(game.begin(path));
  path.forEach(index => assert.equal(game.board[index], 1));
  assert.equal(Engine.groups(game.board, 4).length, 0);
  assert.deepEqual(game.revertUnmatchedFlip(), path);
  assert.deepEqual(game.board, original.board);
  assert.equal(game.moves, original.moves - 1);
  assert.equal(game.score, original.score);
  assert.deepEqual(game.collected, original.collected);
  assert.equal(game.finish(), 'ready');
});

test('Rejected flips use no refill RNG and repeated rollback has no effect', () => {
  const game = fixture();
  const original = snapshot(game);
  let randomCalls = 0;
  game.rng = () => {
    randomCalls++;
    throw new Error('An unmatched flip must not generate replacement tiles');
  };
  assert(game.begin([0]));
  assert.deepEqual(game.revertUnmatchedFlip(), [0]);
  assert.deepEqual(game.revertUnmatchedFlip(), []);
  assert.equal(game.finish(), 'ready');
  assert.equal(randomCalls, 0);
  assert.deepEqual(game.board, original.board);
  assert.equal(game.score, original.score);
  assert.deepEqual(game.collected, original.collected);
});

test('Resolving rejects duplicate actions before and after the rollback', () => {
  const game = fixture();
  assert(game.begin([0]));
  const transformed = snapshot(game);
  assert(!game.begin([1]));
  assert.deepEqual(snapshot(game), transformed);
  assert.deepEqual(game.revertUnmatchedFlip(), [0]);
  const reverting = snapshot(game);
  assert(!game.begin([1]));
  assert.deepEqual(snapshot(game), reverting);
  assert.equal(game.finish(), 'ready');
});

test('finish automatically restores an unmatched flip if explicit rollback was skipped', () => {
  const game = fixture();
  const original = snapshot(game);
  assert(game.begin([2]));
  assert.notDeepEqual(game.board, original.board);
  assert.equal(game.finish(), 'ready');
  assert.deepEqual(game.board, original.board);
  assert.equal(game.moves, original.moves - 1);
  assert.equal(game.score, original.score);
  assert.deepEqual(game.collected, original.collected);
  assert.deepEqual(game.revertUnmatchedFlip(), []);
});

test('An empty clear does not commit an unmatched pending flip', () => {
  const game = fixture();
  const original = snapshot(game);
  assert(game.begin([0]));
  assert.deepEqual(game.clear(), []);
  assert.equal(game.waves, 0);
  assert.deepEqual(game.revertUnmatchedFlip(), [0]);
  assert.deepEqual(game.board, original.board);
  assert.equal(game.score, original.score);
  assert.deepEqual(game.collected, original.collected);
});

test('A successful match cannot revert before or after its clearing wave', () => {
  const game = fixture([
    0, 1, 1,
    2, 3, 0,
    3, 2, 3
  ], 3);
  const original = snapshot(game);
  assert(game.begin([0]));
  const transformed = game.board.slice();
  assert.deepEqual(game.revertUnmatchedFlip(), []);
  assert.deepEqual(game.board, transformed);
  assert.deepEqual(game.clear().sort((a, b) => a - b), [0, 1, 2]);
  const cleared = game.board.slice();
  assert.deepEqual(game.revertUnmatchedFlip(), []);
  assert.deepEqual(game.board, cleared);
  assert.equal(game.waves, 1);
  assert.equal(game.collected[1], original.collected[1] + 3);
  assert.equal(game.score, original.score + 30);
  assert.equal(game.moves, original.moves - 1);
});

test('Successful cascades remain committed through refill and finish', () => {
  const game = fixture([
    0, 1, 2,
    0, 2, 1,
    1, 3, 2
  ], 3);
  const original = snapshot(game);
  let calls = 0;
  const random = seeded(9);
  const forced = [.3, .3, .3, .99];
  game.rng = () => calls < forced.length ? forced[calls++] : random();
  assert(game.begin([6]));
  let totalCleared = 0;
  let waves = 0;
  while (Engine.groups(game.board, 3).length) {
    totalCleared += game.clear().length;
    assert.deepEqual(game.revertUnmatchedFlip(), []);
    game.refill();
    assert.deepEqual(game.revertUnmatchedFlip(), []);
    assert(++waves < 100, 'Cascade fixture must terminate');
  }
  assert(waves >= 2, 'Fixture must exercise more than the initial match');
  const resolved = game.board.slice();
  assert.equal(game.finish(), 'ready');
  assert.deepEqual(game.board, resolved);
  assert.notDeepEqual(game.board, original.board);
  assert.equal(game.moves, original.moves - 1);
  assert.equal(game.score, original.score + totalCleared * 10);
  assert.equal(game.collected.reduce((sum, count) => sum + count, 0),
    original.collected.reduce((sum, count) => sum + count, 0) + totalCleared);
  assert.deepEqual(game.revertUnmatchedFlip(), []);
  assert.deepEqual(game.board, resolved);
});

test('An unmatched final move restores the board and then loses', () => {
  for (const explicitRollback of [false, true]) {
    const game = fixture();
    game.moves = 1;
    const original = snapshot(game);
    assert(game.begin([3]));
    assert.equal(game.moves, 0);
    if (explicitRollback) assert.deepEqual(game.revertUnmatchedFlip(), [3]);
    assert.equal(game.finish(), 'lost');
    assert.deepEqual(game.board, original.board);
    assert.equal(game.score, original.score);
    assert.deepEqual(game.collected, original.collected);
    const ended = snapshot(game);
    assert(!game.begin([0]));
    assert.deepEqual(snapshot(game), ended);
  }
});

test('Invalid paths neither flip tiles nor spend moves', () => {
  const game = fixture(bentPath);
  const original = snapshot(game);
  for (const path of [[], [-1], [16], [0, 2], [0, 5], [0, 6], [0, 1, 0]]) {
    assert(!game.begin(path), `Invalid path accepted: ${JSON.stringify(path)}`);
    assert.deepEqual(snapshot(game), original);
    assert.deepEqual(game.revertUnmatchedFlip(), []);
  }
});

console.log(`\n${passed} flip-feedback transaction checks passed.`);
