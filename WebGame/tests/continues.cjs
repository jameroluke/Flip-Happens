const assert=require('node:assert/strict');
const E=require('../src/engine.js');
let passed=0;
function test(name,fn){fn();passed++;console.log('PASS '+name);}
test('Added moves preserve board, objectives, score and bomb inventory',()=>{
 const game=new E.Game();const before={board:game.board.slice(),score:game.score,collected:game.collected.slice(),skills:{...game.skills}};
 assert(game.addMoves(5));assert.equal(game.moves,game.config.moves+5);
 assert.deepEqual(game.board,before.board);assert.deepEqual(game.collected,before.collected);assert.deepEqual(game.skills,before.skills);assert.equal(game.score,before.score);
});
test('Out-of-moves continue returns the same board to ready',()=>{
 const game=new E.Game();game.moves=0;assert.equal(game.finish(),'lost');const board=game.board.slice();
 assert(game.addMoves(5));assert.equal(game.state,'ready');assert.equal(game.moves,5);assert.deepEqual(game.board,board);assert(game.begin([0]));
});
test('Won and resolving games cannot receive purchased or ad moves',()=>{
 const game=new E.Game();game.state='won';assert(!game.addMoves(5));game.state='ready';assert(game.begin([0]));const moves=game.moves;assert(!game.addMoves(5));assert.equal(game.moves,moves);
});
test('Invalid move grants leave the level unchanged',()=>{
 const game=new E.Game();const moves=game.moves;for(const n of [0,-1,1.5,Infinity,NaN,'5',1001]){assert(!game.addMoves(n));assert.equal(game.moves,moves);}
 game.moves=99999;assert(!game.addMoves(5));assert.equal(game.moves,99999);
});
console.log(`\n${passed} extra-move checks passed.`);
