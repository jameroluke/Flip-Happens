const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');
const bundle=[...html.matchAll(/<script id="([^"]+)">([\s\S]*?)<\/script>/g)];
assert.deepEqual(bundle.map(match=>match[1]),['engine','economy','progression','app']);
const scripts=bundle.map(match=>match[2]);
scripts.forEach(s=>new vm.Script(s));
const sandbox={module:{exports:{}}};vm.runInNewContext(scripts[0],sandbox);const E=sandbox.module.exports;
let passed=0;const test=(name,fn)=>{fn();passed++;console.log('PASS '+name);};
const seeded=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const arr=x=>JSON.parse(JSON.stringify(x));
test('Four paired transformations preserve square/circle pairs',()=>{assert.deepEqual([0,1,2,3].map(E.pair),[1,0,3,2]);for(let i=0;i<4;i++)assert.equal(E.pair(E.pair(i)),i);});

test('Paired cascade challenge accepts both square or circle colors within one chain', () => {
  assert.equal(E.pairedCascadeShape([[0,0,0],[1,1,1]]), 'squares');
  assert.equal(E.pairedCascadeShape([[3,3,3],[2,2,2]]), 'circles');
  assert.equal(E.pairedCascadeShape([[0],[2],[1]]), 'squares');
  assert.equal(E.pairedCascadeShape([[2],[],[3]]), 'circles');
  // Both colors can occur in the same wave if that flip also has another match wave.
  assert.equal(E.pairedCascadeShape([[0,1],[2]]), 'squares');
  assert.equal(E.pairedCascadeShape([[2,3],[0]]), 'circles');
});

test('Paired cascade challenge rejects no-match, single-wave and same-color chains', () => {
  for (const waves of [[],[[]],[[],[]],[[0,1]],[[2,3]],[[0,1],[]],
    [[],[0,1],[]],[[0],[0]],[[3],[3]],[[0],[2]],[[1],[3]]]) {
    assert.equal(E.pairedCascadeShape(waves), null, JSON.stringify(waves));
  }
});

test('Paired cascade challenge prefers squares and cannot accumulate across flips', () => {
  assert.equal(E.pairedCascadeShape([[2,3],[0,1]]), 'squares');
  assert.equal(E.pairedCascadeShape([[3],[0],[2],[1]]), 'squares');
  assert.equal(E.pairedCascadeShape([[0],[0]]), null);
  assert.equal(E.pairedCascadeShape([[1],[1]]), null);
  assert.equal(E.pairedCascadeShape([[2],[2]]), null);
  assert.equal(E.pairedCascadeShape([[3],[3]]), null);
  assert.equal(E.pairedCascadeShape([]), null);
});

test('Paired cascade challenge is read-only and ignores malformed match data', () => {
  const waves = Object.freeze([Object.freeze([0,0,0]),Object.freeze([1,1,1])]);
  assert.equal(E.pairedCascadeShape(waves), 'squares');
  assert.deepEqual(waves, [[0,0,0],[1,1,1]]);
  for (const invalid of [undefined,null,{},'0,1',[[0,1],[null]],[[0],['1']],
    [[2],[3.5]],[[2],[4]],[[0,1],{}]]) {
    assert.equal(E.pairedCascadeShape(invalid), null);
  }
});
test('Only orthogonal adjacency, no diagonal or row wrapping',()=>{assert(E.adjacent(0,1,3));assert(E.adjacent(0,3,3));assert(!E.adjacent(0,4,3));assert(!E.adjacent(2,3,3));});
test('Valid same-type path transforms simultaneously',()=>{let b=[0,0,2,3,0,1,2,1,3];assert(E.transform(b,[0,1,4],3));assert.deepEqual(b,[1,1,2,3,1,1,2,1,3]);});
test('Mixed, diagonal, disconnected, repeated and empty paths rejected without mutation',()=>{const original=[0,0,2,3,0,1,2,1,3];for(const p of [[0,3],[0,4],[0,8],[0,1,0],[],[-1],[9],[.2]]){let b=original.slice();assert(!E.transform(b,p,3));assert.deepEqual(b,original);}});
test('Match detection includes multiple straight lines and groups larger than 3',()=>{const b=[0,0,0,0,1,2,3,1,1,2,3,1,1,2,3,1];assert.deepEqual(arr(E.groups(b,4)).map(g=>g.length).sort(),[3,3,3,3,4]);});
test('Diagonal-only triples and pairs do not match',()=>{assert.equal(E.groups([0,1,2,3,0,1,2,3,0],3).length,0);assert.equal(E.groups([0,0,1,2,3,2,1,2,3],3).length,0);});
test('Initial boards: 100 seeds, 49 cells, four types, no matches, productive move',()=>{for(let seed=0;seed<100;seed++){const b=E.generate(7,7,seeded(seed));assert.equal(b.length,49);assert(b.every(t=>t>=0&&t<4));assert.equal(E.groups(b,7).length,0);assert(E.hint(b,7));}});
test('Board dimensions are configurable',()=>{const b=E.generate(5,6,seeded(4));assert.equal(b.length,30);assert.equal(E.groups(b,5).length,0);assert(E.hint(b,5));});
test('One move per tap or drag; invalid and resolving inputs cost zero',()=>{let g=new E.Game(0,seeded(7));const m=g.moves;assert(!g.begin([]));assert.equal(g.moves,m);assert(g.begin([0]));assert.equal(g.moves,m-1);assert(!g.begin([1]));assert.equal(g.moves,m-1);g=new E.Game(0,seeded(8));g.board[0]=g.board[1]=0;assert(g.begin([0,1]));assert.equal(g.moves,g.config.moves-1);});
test('Objectives count transformed type at clearance, not original type',()=>{const g=new E.Game(0,seeded(1));g.config={width:3,height:3,goals:{1:3},moves:1};g.board=[0,1,1,2,3,0,3,2,3];g.moves=1;assert(g.begin([0]));assert.equal(g.clear().length,3);assert.equal(g.collected[1],3);assert.equal(g.collected[0],0);assert.equal(g.moves,0);});
test('Gravity preserves survivor order and fills from top using only four types',()=>{const b=[0,1,2,null,2,null,3,null,1];E.gravity(b,3,3,()=>.99);assert.deepEqual(b,[3,3,3,0,1,2,3,2,1]);});
test('Gravity reports movement even where a destination keeps the same tile type', () => {
  const board = [0, 1, 1, null];
  const fallDistances = [];
  assert.deepEqual(arr(E.gravity(board, 1, 4, () => 0.1, fallDistances)), [1, 3]);
  assert.deepEqual(board, [0, 0, 1, 1]);
  assert.deepEqual(fallDistances, [1, 1, 1, 1]);

  const twoHoles = [0, null, null, 1];
  E.gravity(twoHoles, 1, 4, () => 0.7, fallDistances);
  assert.deepEqual(twoHoles, [2, 2, 0, 1]);
  assert.deepEqual(fallDistances, [2, 2, 2, 0]);
});
test('Cascades repeat, count collections and use no extra moves; final-move win takes priority',()=>{const rng=seeded(9);let calls=0;const g=new E.Game(0,seeded(2));g.config={width:3,height:3,goals:{0:3,1:3},moves:1};g.board=[0,1,2,0,2,1,1,3,2];g.moves=1;g.rng=()=>{const forced=[.3,.3,.3,.99];return calls<forced.length?forced[calls++]:rng();};assert(g.begin([6]));let waves=0;while(E.groups(g.board,3).length){g.clear();g.refill();assert(++waves<100);}assert(waves>=2);assert(g.collected[0]>=3&&g.collected[1]>=3);assert.equal(g.moves,0);assert.equal(g.finish(),'won');assert(!g.begin([0]));});
test('Zero moves with unmet objectives loses; completed goals win',()=>{const g=new E.Game(0,seeded(3));g.moves=0;assert.equal(g.finish(),'lost');for(const [t,n]of Object.entries(g.config.goals))g.collected[t]=n;assert.equal(g.finish(),'won');});
test('All eight level configurations are playable and use collection objectives',()=>{assert.equal(E.levels.length,8);E.levels.forEach((l,i)=>{const g=new E.Game(i,seeded(i));assert.equal(g.board.length,l.width*l.height);assert(l.moves>0);assert(Object.entries(l.goals).every(([t,n])=>t>=0&&t<4&&n>0));});});
test('Complete 100 seeded actions without holes, invalid types or unresolved groups',()=>{for(let seed=1;seed<=10;seed++){const g=new E.Game(7,seeded(seed));for(let n=0;n<10;n++){const p=E.hint(g.board,7)||[0];assert(g.begin(p));let waves=0;while(E.groups(g.board,7).length){g.clear();g.refill();assert(++waves<300);}g.finish();assert(!g.board.includes(null));assert(g.board.every(t=>t>=0&&t<4));assert.equal(E.groups(g.board,7).length,0);if(g.state!=='ready')break;}}});
const sourceEngine=require('../src/engine.js');
assert.deepEqual(arr(E.levels),arr(sourceEngine.levels),'Built engine must match editable source');
assert(!/<(?:script[^>]+src=|link[^>]+href="(?!data:))/i.test(html),'Offline build must have no external code or links');
const iconUri='data:image/png;base64,'+fs.readFileSync(path.join(root,'assets/flip-happens-icon-128.png')).toString('base64');
assert(html.includes(`href="${iconUri}"`),'Offline build must embed the favicon');
assert(html.includes(`id="brandIcon" src="${iconUri}"`),'Offline build must embed the game icon');
console.log('\n'+passed+' rule checks passed; all browser scripts parse; build matches source and is self-contained.');
