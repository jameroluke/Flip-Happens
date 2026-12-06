'use strict';

const assert = require('node:assert/strict');
const Engine = require('../src/engine.js');

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function boardWith(width, height, placements) {
  const board = Array(width * height).fill(null);
  for (const [type, indices] of placements) {
    for (const index of indices) board[index] = type;
  }
  return board;
}

function fixture(width = 4, height = 4) {
  const game = new Engine.Game(0, seeded(7));
  game.config = { width, height, moves: 6, goals: { 0: 999, 1: 999, 2: 999, 3: 999 } };
  game.board = Array.from({ length: width * height }, (_, index) =>
    (Math.floor(index / width) + index % width) % 4);
  game.moves = 6;
  assert.equal(Engine.groups(game.board, width).length, 0);
  return game;
}

function snapshot(game) {
  return {
    board: game.board.slice(), moves: game.moves, score: game.score,
    collected: game.collected.slice(), skills: { ...game.skills },
    state: game.state, pendingBlast: game.pendingBlast,
    pendingFlip: game.pendingFlip, waves: game.waves
  };
}

const sorted = cells => [...cells].sort((a, b) => a - b);
let passed = 0;
function test(name, run) {
  run();
  passed++;
  console.log(`PASS ${name}`);
}

test('Run metadata records complete maximal rows and columns with their types', () => {
  const board = boardWith(6, 5, [
    [0, [7, 8, 9, 10]],
    [2, [11, 17, 23, 29]]
  ]);
  assert.deepEqual(Engine.runs(board, 6), [
    { indices: [7, 8, 9, 10], type: 0, orientation: 'horizontal' },
    { indices: [11, 17, 23, 29], type: 2, orientation: 'vertical' }
  ]);
});

test('Triples give no tools; exact fours give vertical; fives and longer give pulse', () => {
  for (const orientation of ['horizontal', 'vertical']) {
    for (const length of [3, 4, 5, 6]) {
      const width = orientation === 'horizontal' ? 7 : 3;
      const height = orientation === 'horizontal' ? 3 : 7;
      const indices = Array.from({ length }, (_, offset) =>
        orientation === 'horizontal' ? width + offset : offset * width + 1);
      const board = boardWith(width, height, [[1, indices]]);
      assert.deepEqual(Engine.matchRewards(board, width), {
        pulse: length >= 5 ? 1 : 0,
        vertical: length === 4 ? 1 : 0
      }, `${orientation} run of ${length}`);
    }
  }
});

test('Actual L/T intersections earn one pulse, including four-line intersections', () => {
  for (const [width, height, indices] of [
    [3, 3, [0, 3, 6, 7, 8]],
    [3, 3, [0, 1, 2, 4, 7]],
    [4, 4, [1, 5, 8, 9, 10, 11, 13]]
  ]) {
    const board = boardWith(width, height, [[0, indices]]);
    assert.equal(Engine.groups(board, width).length, 1);
    assert.deepEqual(Engine.matchRewards(board, width), { pulse: 1, vertical: 0 });
  }
});

test('Touching triples and unmatched spurs do not inflate match rewards', () => {
  const touchingTriples = boardWith(4, 2, [[0, [0, 1, 2, 4, 5, 6]]]);
  assert.equal(Engine.groups(touchingTriples, 4)[0].length, 6);
  assert.deepEqual(Engine.matchRewards(touchingTriples, 4), { pulse: 0, vertical: 0 });

  const bentThree = boardWith(3, 3, [[0, [0, 3, 4]]]);
  assert.deepEqual(Engine.matchRewards(bentThree, 3), { pulse: 0, vertical: 0 });

  const fourWithSpur = boardWith(4, 3, [[0, [0, 1, 2, 3, 5]]]);
  assert.deepEqual(Engine.matchRewards(fourWithSpur, 4), { pulse: 0, vertical: 1 });
});

test('Each merged group gives only its highest reward; separate groups each reward', () => {
  const adjacentFours = boardWith(5, 2, [[0, [0, 1, 2, 3, 5, 6, 7, 8]]]);
  assert.deepEqual(Engine.matchRewards(adjacentFours, 5), { pulse: 0, vertical: 1 });

  const adjacentFourAndFive = boardWith(6, 2, [[0, [0, 1, 2, 3, 6, 7, 8, 9, 10]]]);
  assert.deepEqual(Engine.matchRewards(adjacentFourAndFive, 6), { pulse: 1, vertical: 0 });

  const separateLines = boardWith(6, 3, [[0, [0, 1, 2, 3]], [2, [12, 13, 14, 15, 16]]]);
  assert.deepEqual(Engine.matchRewards(separateLines, 6), { pulse: 1, vertical: 1 });
});

test('Ordinary match clearing earns inventory exactly once and exposes last rewards', () => {
  const game = fixture(6, 3);
  assert.deepEqual(game.skills, { pulse: 0, vertical: 0 });
  game.skills = { pulse: 2, vertical: 3 };
  game.board = boardWith(6, 3, [[0, [0, 1, 2, 3]], [2, [12, 13, 14, 15, 16]]]);
  game.state = 'resolving';
  assert.equal(game.clear().length, 9);
  assert.deepEqual(game.lastRewards, { pulse: 1, vertical: 1 });
  assert.deepEqual(game.skills, { pulse: 3, vertical: 4 });
  assert.deepEqual(game.collected, [4, 0, 5, 0]);
  assert.equal(game.score, 90);
  assert.deepEqual(game.clear(), []);
  assert.deepEqual(game.skills, { pulse: 3, vertical: 4 });
  assert.deepEqual(game.collected, [4, 0, 5, 0]);
  assert.equal(game.score, 90);
});

test('Pulse footprints clamp at every corner and cover the central 3x3', () => {
  for (const [index, expected] of [
    [24, [16, 17, 18, 23, 24, 25, 30, 31, 32]],
    [0, [0, 1, 7, 8]],
    [6, [5, 6, 12, 13]],
    [42, [35, 36, 42, 43]],
    [48, [40, 41, 47, 48]]
  ]) {
    assert.deepEqual(sorted(Engine.blastCells('pulse', index, 7, 7)), expected);
  }
});

test('Vertical and pulse footprints respect configurable non-seven dimensions', () => {
  assert.deepEqual(Engine.blastCells('vertical', 24, 7, 7), [3, 10, 17, 24, 31, 38, 45]);
  assert.deepEqual(Engine.blastCells('vertical', 11, 4, 3), [3, 7, 11]);
  assert.deepEqual(Engine.blastCells('pulse', 5, 4, 3), [0, 1, 2, 4, 5, 6, 8, 9, 10]);
  assert.deepEqual(Engine.blastCells('pulse', 2, 1, 4), [1, 2, 3]);
  assert.deepEqual(Engine.blastCells('vertical', 0, 1, 1), [0]);
});

test('Invalid tool kinds, indices and dimensions have no blast footprint', () => {
  for (const args of [
    ['other', 0, 7, 7], ['pulse', -1, 7, 7], ['pulse', 49, 7, 7],
    ['pulse', .5, 7, 7], ['pulse', '0', 7, 7], ['pulse', null, 7, 7],
    ['vertical', NaN, 7, 7], ['pulse', 0, 0, 7], ['pulse', 0, 7, 0],
    ['pulse', 0, -1, 7], ['vertical', 0, 3.5, 4], ['pulse', 0, 7, Infinity]
  ]) assert.deepEqual(Engine.blastCells(...args), [], JSON.stringify(args));
});

test('Skill activation needs a charge, valid occupied target, ready state and moves left', () => {
  const game = fixture();
  let before = snapshot(game);
  assert.deepEqual(game.beginSkill('pulse', 0), []);
  assert.deepEqual(snapshot(game), before);
  game.skills = { pulse: 1, vertical: 0 };
  for (const [kind, index] of [['vertical', 0], ['other', 0], ['pulse', -1],
    ['pulse', 16], ['pulse', .5], ['pulse', '0']]) {
    before = snapshot(game);
    assert.deepEqual(game.beginSkill(kind, index), []);
    assert.deepEqual(snapshot(game), before);
  }
  game.board[0] = null;
  before = snapshot(game);
  assert.deepEqual(game.beginSkill('pulse', 0), []);
  assert.deepEqual(snapshot(game), before);
  game.board[0] = 0;
  for (const state of ['resolving', 'won', 'lost']) {
    game.state = state;
    before = snapshot(game);
    assert.deepEqual(game.beginSkill('pulse', 0), []);
    assert.deepEqual(snapshot(game), before);
  }
  game.state = 'ready';
  game.moves = 0;
  before = snapshot(game);
  assert.deepEqual(game.beginSkill('pulse', 0), []);
  assert.deepEqual(snapshot(game), before);
});

test('Arming spends one charge and no move, locks input and prevents premature finish', () => {
  const game = fixture();
  game.skills = { pulse: 2, vertical: 1 };
  const before = snapshot(game);
  game.rng = () => { throw new Error('Arming a skill must not refill tiles'); };
  assert.deepEqual(game.beginSkill('pulse', 5), [0, 1, 2, 4, 5, 6, 8, 9, 10]);
  assert.deepEqual(game.board, before.board);
  assert.deepEqual(game.skills, { pulse: 1, vertical: 1 });
  assert.equal(game.moves, before.moves);
  assert.equal(game.score, before.score);
  assert.equal(game.state, 'resolving');
  assert(game.pendingBlast);
  const pending = snapshot(game);
  assert.deepEqual(game.beginSkill('vertical', 0), []);
  assert(!game.begin([0]));
  assert.deepEqual(snapshot(game), pending);
  assert.throws(() => game.finish());
  assert.deepEqual(snapshot(game), pending);
});

test('Blast collection counts actual types once, scores ten per tile and grants no direct reward', () => {
  const game = fixture(3, 3);
  game.skills = { pulse: 1, vertical: 2 };
  const original = game.board.slice();
  const expected = [0, 0, 0, 0];
  original.forEach(type => expected[type]++);
  const movesBefore = game.moves;
  const affected = game.beginSkill('pulse', 4);
  assert.equal(affected.length, 9);
  assert.deepEqual(sorted(game.clearSkill()), sorted(affected));
  assert.deepEqual(game.collected, expected);
  assert.deepEqual(game.board, Array(9).fill(null));
  assert.equal(game.score, 90);
  assert.equal(game.moves, movesBefore);
  assert.equal(game.waves, 1);
  assert.equal(game.pendingBlast, null);
  assert.equal(game.state, 'resolving');
  assert.deepEqual(game.skills, { pulse: 0, vertical: 2 });
  assert.deepEqual(game.lastRewards, { pulse: 0, vertical: 0 });
  const cleared = snapshot(game);
  assert.deepEqual(game.clearSkill(), []);
  assert.deepEqual(snapshot(game), cleared);
});

test('A blast itself cannot earn tools even when its targets include long matching lines', () => {
  const game = fixture(5, 3);
  game.board.fill(0);
  game.skills = { pulse: 1, vertical: 0 };
  assert(game.beginSkill('pulse', 7).length);
  assert.equal(game.clearSkill().length, 9);
  assert.deepEqual(game.skills, { pulse: 0, vertical: 0 });
  assert.deepEqual(game.lastRewards, { pulse: 0, vertical: 0 });
});

test('Cleared blast tiles advance objectives and can complete a level without a move', () => {
  const game = fixture();
  game.config.goals = { 1: 2 };
  game.skills.pulse = 1;
  const movesBefore = game.moves;
  assert.deepEqual(game.beginSkill('pulse', 0), [0, 1, 4, 5]);
  assert.equal(game.clearSkill().length, 4);
  assert.deepEqual(game.collected, [1, 2, 1, 0]);
  assert.equal(game.score, 40);
  assert.equal(game.moves, movesBefore);
  game.rng = seeded(91);
  game.refill();
  let waves = 0;
  while (Engine.groups(game.board, 4).length) {
    game.clear();
    game.refill();
    assert(++waves < 100);
  }
  assert.equal(game.finish(), 'won');
  assert.equal(game.moves, movesBefore);
  assert.deepEqual(game.beginSkill('pulse', 0), []);
});

test('A bomb-triggered refill cascade can earn a fresh vertical or pulse tool', () => {
  for (const height of [4, 5]) {
    const game = fixture(4, height);
    game.skills.vertical = 1;
    const movesBefore = game.moves;
    const forced = [.1, .1];
    for (let row = 2; row < height; row++) forced.push(.1, .99);
    let calls = 0;
    game.rng = () => calls < forced.length ? forced[calls++] : .99;
    assert.equal(game.beginSkill('vertical', 0).length, height);
    assert.equal(game.clearSkill().length, height);
    assert.deepEqual(game.skills, { pulse: 0, vertical: 0 });
    game.refill();
    assert.equal(Engine.runs(game.board, 4)[0].indices.length, height);
    assert.equal(game.clear().length, height);
    assert.deepEqual(game.lastRewards, {
      pulse: height === 5 ? 1 : 0, vertical: height === 4 ? 1 : 0
    });
    assert.deepEqual(game.skills, game.lastRewards);
    assert.equal(game.score, height * 20);
    assert.equal(game.moves, movesBefore);
    assert.equal(game.waves, 2);
    assert.deepEqual(game.clear(), []);
    assert.deepEqual(game.skills, {
      pulse: height === 5 ? 1 : 0, vertical: height === 4 ? 1 : 0
    });
  }
});

test('Unmatched flip rollback preserves already earned skill inventory', () => {
  for (const explicitRollback of [false, true]) {
    const game = fixture();
    game.skills = { pulse: 2, vertical: 3 };
    const boardBefore = game.board.slice();
    assert(game.begin([0]));
    if (explicitRollback) assert.deepEqual(game.revertUnmatchedFlip(), [0]);
    assert.equal(game.finish(), 'ready');
    assert.deepEqual(game.board, boardBefore);
    assert.deepEqual(game.skills, { pulse: 2, vertical: 3 });
  }
});

console.log(`\n${passed} earned-skill checks passed.`);
