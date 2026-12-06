'use strict';

const assert = require('node:assert/strict');
const Engine = require('../src/engine.js');
let passed = 0;

function test(rule, check) {
  check();
  passed++;
  console.log(`PASS Rule ${rule}`);
}

function normalize(groups) {
  return groups.map(group => [...group].sort((a, b) => a - b).join(',')).sort();
}

function boardWith(width, height, placements) {
  const board = Array(width * height).fill(null);
  for (const [type, cells] of placements) {
    for (const cell of cells) board[cell] = type;
  }
  return board;
}

test('1: at least three identical tiles in a straight line', () => {
  for (let count = 0; count <= 4; count++) {
    const board = Array(4).fill(null).map((_, i) => i < count ? 0 : null);
    const original = board.slice();
    const result = Engine.groups(board, 4);
    assert.equal(result.length, count >= 3 ? 1 : 0);
    if (count >= 3) assert.equal(result[0].length, count);
    assert.deepEqual(board, original);
  }
  assert.deepEqual(Engine.groups([0, 1, 0], 3), []);
  // Three identical tiles touching in a bent L do not make a straight triple.
  assert.deepEqual(Engine.groups(boardWith(3, 3, [[0, [0, 3, 4]]]), 3), []);
  // A 2x2 block also has no straight triple.
  assert.deepEqual(Engine.groups([3, 3, 3, 3], 2), []);
  // Screenshot regression: four silver coins make a bent two-column cluster,
  // surrounded by a gold coin and a blue gem. Neither column has three silver.
  assert.deepEqual(Engine.groups([3, 2, 2, 2, 2, 0], 2), []);
});

test('2: horizontal and vertical connections only, without row wrapping', () => {
  assert.deepEqual(normalize(Engine.groups(
    boardWith(3, 3, [[0, [3, 4, 5]]]), 3)), ['3,4,5']);
  assert.deepEqual(normalize(Engine.groups(
    boardWith(3, 3, [[0, [0, 3, 6]]]), 3)), ['0,3,6']);
  assert.deepEqual(Engine.groups(boardWith(3, 3, [[0, [2, 3, 4]]]), 3), []);
});

test('3: diagonals neither form nor merge matches', () => {
  assert.deepEqual(Engine.groups(boardWith(3, 3, [[0, [0, 4, 8]]]), 3), []);
  const diagonallyTouching = boardWith(6, 2, [[0, [0, 1, 2, 9, 10, 11]]]);
  assert.deepEqual(normalize(Engine.groups(diagonallyTouching, 6)),
    ['0,1,2', '9,10,11']);
});

test('4: each of the four tile types can match', () => {
  for (let type = 0; type < 4; type++) {
    assert.deepEqual(normalize(Engine.groups([type, type, type], 3)), ['0,1,2']);
  }
});

test('5: detect every valid group, including separate groups of the same type', () => {
  const board = boardWith(7, 7, [
    [0, [0, 7, 14]],
    [0, [4, 5, 6]],
    [1, [21, 22, 23]],
    [2, [32, 39, 46]],
    [3, [34, 41, 48]],
    [3, [17, 18]], // Unmatched pair.
    [3, [28]]      // Unmatched singleton.
  ]);
  const result = Engine.groups(board, 7);
  assert.deepEqual(normalize(result),
    ['0,7,14', '4,5,6', '21,22,23', '32,39,46', '34,41,48'].sort());
  assert.equal(new Set(result.flat()).size, 15);
});

test('6: merge valid touching or overlapping lines, without unmatched neighbors', () => {
  const cross = [2, 7, 10, 11, 12, 13, 14, 17, 22];
  const board = boardWith(5, 5, [[2, cross]]);
  assert.deepEqual(normalize(Engine.groups(board, 5)), [cross.join(',')]);
  const touchingRows = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  assert.deepEqual(normalize(Engine.groups(
    boardWith(5, 5, [[1, touchingRows]]), 5)), [touchingRows.join(',')]);
  // A neighboring same-type spur is not part of any valid line and must stay.
  assert.deepEqual(normalize(Engine.groups(
    boardWith(5, 3, [[0, [5, 6, 7, 11]]]), 5)), ['5,6,7']);

  const game = new Engine.Game();
  game.config = { width: 5, height: 5, goals: { 2: 9 } };
  game.board = board;
  game.state = 'resolving';
  const cleared = game.clear();
  assert.equal(cleared.length, 9);
  assert.equal(new Set(cleared).size, 9);
  assert.deepEqual(game.collected, [0, 0, 9, 0]);
  assert.equal(game.score, 90);
  assert.deepEqual(game.clear(), []);
  assert.equal(game.collected[2], 9);
  assert.equal(game.score, 90);
});

console.log(`\nAll ${passed} requested match-detection rules passed.`);
