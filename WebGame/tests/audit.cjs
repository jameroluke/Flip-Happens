'use strict';

const assert = require('node:assert/strict');
const Engine = require('../src/engine.js');

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canonical(groups) {
  return groups.map(group => [...group].sort((a, b) => a - b).join(','))
    .sort();
}

// Independent reference: enumerate every length-three straight window, then
// union only marked equal right/down neighbors. Overlapping windows cover long
// runs completely. Unmatched same-type spurs are never added to a match.
// This does not use the engine's run scanner or neighbor helper.
function referenceGroups(board, width) {
  const marked = new Set();
  for (let index = 0; index < board.length; index++) {
    if (board[index] === null) continue;
    const horizontal = [index, index + 1, index + 2];
    if (index % width + 2 < width && index + 2 < board.length &&
      horizontal.every(cell => board[cell] === board[index])) {
      horizontal.forEach(cell => marked.add(cell));
    }
    const vertical = [index, index + width, index + 2 * width];
    if (index + 2 * width < board.length &&
      vertical.every(cell => board[cell] === board[index])) {
      vertical.forEach(cell => marked.add(cell));
    }
  }

  const parents = board.map((_, index) => index);
  function root(index) {
    while (parents[index] !== index) {
      parents[index] = parents[parents[index]];
      index = parents[index];
    }
    return index;
  }

  for (let index = 0; index < board.length; index++) {
    if (!marked.has(index)) continue;
    const column = index % width;
    if (column + 1 < width && marked.has(index + 1) &&
      board[index + 1] === board[index]) {
      parents[root(index + 1)] = root(index);
    }
    const below = index + width;
    if (marked.has(below) && board[below] === board[index]) {
      parents[root(below)] = root(index);
    }
  }

  const components = new Map();
  for (let index = 0; index < board.length; index++) {
    if (!marked.has(index)) continue;
    const representative = root(index);
    if (!components.has(representative)) components.set(representative, []);
    components.get(representative).push(index);
  }
  return [...components.values()];
}

let passed = 0;
function test(name, run) {
  run();
  passed++;
  console.log(`PASS ${name}`);
}

test('All 512 binary 3x3 layouts agree with independent straight-window reference', () => {
  for (let mask = 0; mask < 512; mask++) {
    const board = Array.from({ length: 9 }, (_, index) => (mask >> index) & 1);
    assert.deepEqual(canonical(Engine.groups(board, 3)),
      canonical(referenceGroups(board, 3)), `Binary layout ${mask}`);
  }
});

test('5,000 seeded random boards agree with independent straight-window reference', () => {
  const random = seeded(0x464c4950);
  for (let trial = 0; trial < 5000; trial++) {
    const width = 1 + Math.floor(random() * 9);
    const height = 1 + Math.floor(random() * 9);
    const board = Array.from({ length: width * height },
      () => random() < 0.3 ? null : Math.floor(random() * 4));
    const original = board.slice();
    assert.deepEqual(canonical(Engine.groups(board, width)),
      canonical(referenceGroups(board, width)), `Random board ${trial}`);
    assert.deepEqual(board, original, 'Match detection must not mutate the board');
  }
});

test('5,000 gravity cases preserve survivors and report each tile’s drop in rows', () => {
  const random = seeded(0x47524156);
  for (let trial = 0; trial < 5000; trial++) {
    const width = 1 + Math.floor(random() * 9);
    const height = 1 + Math.floor(random() * 9);
    const board = Array.from({ length: width * height },
      () => random() < 0.4 ? null : Math.floor(random() * 4));
    const original = board.slice();
    const fallDistances = [];
    const changed = Engine.gravity(board, width, height, random, fallDistances);

    assert.equal(board.length, width * height, `Gravity dimensions ${trial}`);
    assert(board.every(type => Number.isInteger(type) && type >= 0 && type < 4),
      `Gravity produced an empty or invalid cell in case ${trial}`);
    for (let column = 0; column < width; column++) {
      const survivors = [];
      const result = [];
      const expectedDistances = [];
      let holesBelow = 0;
      for (let row = height - 1; row >= 0; row--) {
        const index = row * width + column;
        if (original[index] === null) {
          holesBelow++;
        } else {
          survivors.push(original[index]);
          expectedDistances.push(holesBelow);
        }
        result.push(board[index]);
      }
      assert.deepEqual(result.slice(0, survivors.length), survivors,
        `Survivor order changed in case ${trial}, column ${column}`);
      expectedDistances.push(...Array(holesBelow).fill(holesBelow));
      const actualDistances = result.map((_, index) => fallDistances[(height - 1 - index) * width + column]);
      assert.deepEqual(actualDistances, expectedDistances,
        `Drop distances differ in case ${trial}, column ${column}`);
    }
    assert.deepEqual(changed,
      board.map((type, index) => type !== original[index] ? index : -1)
        .filter(index => index >= 0),
      `Changed-cell reporting is inaccurate in case ${trial}`);
  }
});

test('A bent three-cell L does not match', () => {
  assert.deepEqual(canonical(Engine.groups([
    0, 1, 2,
    0, 0, 3,
    1, 2, 1
  ], 3)), []);
});

test('An unmatched spur beside a valid line does not clear', () => {
  assert.deepEqual(canonical(Engine.groups([
    0, 0, 0,
    1, 0, 2,
    2, 3, 1
  ], 3)), ['0,1,2']);
});

test('L and T shapes with full straight arms merge without duplicate cells', () => {
  assert.deepEqual(canonical(Engine.groups([
    0, 1, 2,
    0, 2, 3,
    0, 0, 0
  ], 3)), ['0,3,6,7,8']);
  assert.deepEqual(canonical(Engine.groups([
    0, 0, 0,
    1, 0, 2,
    2, 0, 1
  ], 3)), ['0,1,2,4,7']);
});

test('Overlapping length-three windows include an entire longer run', () => {
  assert.deepEqual(canonical(Engine.groups([
    0, 0, 0, 0,
    1, 2, 3, 1
  ], 4)), ['0,1,2,3']);
});

test('Simultaneous four-type clears count each tile exactly once', () => {
  const game = new Engine.Game(0, seeded(0x434c4541));
  game.config = { width: 4, height: 3, goals: { 0: 3, 1: 3, 2: 3, 3: 3 } };
  game.board = [
    0, 0, 0, 3,
    1, 1, 1, 3,
    2, 2, 2, 3
  ];
  game.state = 'resolving';
  const movesBefore = game.moves;
  const cleared = game.clear();
  assert.equal(cleared.length, 12);
  assert.equal(new Set(cleared).size, 12);
  assert.deepEqual(game.collected, [3, 3, 3, 3]);
  assert.deepEqual(game.board, Array(12).fill(null));
  assert.equal(game.score, 120);
  assert.equal(game.waves, 1);
  assert.equal(game.moves, movesBefore);

  assert.deepEqual(game.clear(), []);
  assert.deepEqual(game.collected, [3, 3, 3, 3]);
  assert.equal(game.score, 120);
  assert.equal(game.waves, 1);
  assert.equal(game.moves, movesBefore);
});

console.log(`\n${passed} independent audit checks passed (10,512 generated cases plus explicit shapes and clearing fixtures).`);
