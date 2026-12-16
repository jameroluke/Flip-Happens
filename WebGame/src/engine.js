'use strict';
const Engine=(()=>{
 const names=['Blue Square','Pink Square','Green Circle','Amber Circle'];
 const levels=[
  {name:'First Flip',subtitle:'Start a chain reaction',moves:18,goals:{1:15,3:15}},
  {name:'Double Take',subtitle:'See both sides',moves:18,goals:{0:24,2:24}},
  {name:'Chain Reaction',subtitle:'Keep the combo going',moves:20,goals:{1:35,3:35}},
  {name:'Side Quest',subtitle:'Find another angle',moves:20,goals:{0:35,1:35}},
  {name:'Plot Twist',subtitle:'Change the game',moves:22,goals:{2:40,3:40}},
  {name:'Momentum',subtitle:'Keep things moving',moves:22,goals:{0:35,1:35,3:35}},
  {name:'Controlled Chaos',subtitle:'Make every flip count',moves:24,goals:{0:40,1:40,2:40,3:40}},
  {name:'Flip Happens',subtitle:'Bring it all together',moves:24,goals:{0:50,1:50,2:50,3:50}}
 ].map(l=>({...l,width:7,height:7}));
 const pair=t=>t^1;
 // One flip's match history only: at least one cascade and both colors of a pair.
 function pairedCascadeShape(waves) {
  if (!Array.isArray(waves)) return null;
  const colors = new Set();
  let matchedWaves = 0;
  for (const wave of waves) {
   if (!Array.isArray(wave)) continue;
   let nonempty = false;
   for (const type of wave) {
    if (!Number.isInteger(type) || type < 0 || type > 3) continue;
    colors.add(type);
    nonempty = true;
   }
   if (nonempty) matchedWaves++;
  }
  if (matchedWaves < 2) return null;
  if (colors.has(0) && colors.has(1)) return 'squares';
  if (colors.has(2) && colors.has(3)) return 'circles';
  return null;
 }
 function adjacent(a,b,w){return Number.isInteger(a)&&Number.isInteger(b)&&Math.abs(a%w-b%w)+Math.abs(Math.floor(a/w)-Math.floor(b/w))===1;}
 function neighbors(i,w,n){return [i-w,i+w,i%w?i-1:-1,i%w<w-1?i+1:-1].filter(j=>j>=0&&j<n);}
 function runs(board, w) {
  const found = [];
  function scan(start, step, count, orientation) {
   let run = [];
   function mark() {
    if (run.length >= 3) found.push({indices:run.slice(),type:board[run[0]],orientation});
   }
   for (let k = 0; k < count; k++) {
    const index = start + k * step;
    if (board[index] === null || (run.length && board[index] !== board[run[0]])) {
     mark();
     run = [];
    }
    if (board[index] !== null) run.push(index);
   }
   mark();
  }
  for (let row = 0; row < board.length; row += w) {
   scan(row, 1, Math.min(w, board.length - row), 'horizontal');
  }
  for (let column = 0; column < w; column++) {
   scan(column, w, Math.max(0, Math.ceil((board.length - column) / w)), 'vertical');
  }
  return found;
 }
 // Only tiles belonging to straight runs qualify; merge qualifying lines afterwards.
 function groups(board, w) {
  const matched = new Set(runs(board,w).flatMap(run=>run.indices));
  const seen = new Set(), out = [];
  for (const index of matched) {
   if (seen.has(index)) continue;
   const group = [], pending = [index];
   seen.add(index);
   while (pending.length) {
    const current = pending.pop();
    group.push(current);
    for (const neighbor of neighbors(current, w, board.length)) {
     if (matched.has(neighbor) && !seen.has(neighbor) && board[neighbor] === board[index]) {
      seen.add(neighbor);
      pending.push(neighbor);
     }
    }
   }
   out.push(group);
  }
  return out;
 }
 function matchRewards(board, w) {
  const found = runs(board,w), reward = {pulse:0,vertical:0};
  for (const group of groups(board,w)) {
   const cells = new Set(group);
   const lines = found.filter(run=>cells.has(run.indices[0]));
   const crossing = lines.some(a=>lines.some(b=>a.orientation!==b.orientation &&
    a.indices.some(i=>b.indices.includes(i))));
   if (crossing || lines.some(run=>run.indices.length>=5)) reward.pulse++;
   else if (lines.some(run=>run.indices.length>=4)) reward.vertical++;
  }
  return reward;
 }
 function blastCells(kind,index,w,h) {
  if (!['pulse','vertical'].includes(kind) || !Number.isInteger(w) || w<1 ||
      !Number.isInteger(h) || h<1 || !Number.isInteger(index) || index<0 || index>=w*h) return [];
  const x=index%w, y=Math.floor(index/w), cells=[];
  for (let row=0;row<h;row++) for (let col=0;col<w;col++) {
   if (kind==='vertical' ? col===x : Math.abs(col-x)<=1 && Math.abs(row-y)<=1) cells.push(row*w+col);
  }
  return cells;
 }
 function validPath(board,path,w){return Array.isArray(path)&&path.length>0&&new Set(path).size===path.length&&path.every((i,k)=>Number.isInteger(i)&&i>=0&&i<board.length&&board[i]===board[path[0]]&&board[i]!==null&&(!k||adjacent(path[k-1],i,w)));}
 function transform(board,path,w){if(!validPath(board,path,w))return false;for(const i of path)board[i]=pair(board[i]);return true;}
 function hint(board,w){for(let i=0;i<board.length;i++){for(const path of [[i],...neighbors(i,w,board.length).filter(j=>board[i]===board[j]).map(j=>[i,j])]){const b=board.slice();transform(b,path,w);if(groups(b,w).length)return path;}}return null;}
 function generate(w=7,h=7,rng=Math.random){for(let attempt=0;attempt<1000;attempt++){const b=Array(w*h).fill(null);let ok=true;for(let i=0;i<b.length;i++){const choices=[0,1,2,3];for(let j=3;j>0;j--){const k=Math.floor(rng()*(j+1));[choices[j],choices[k]]=[choices[k],choices[j]];}let found=false;for(const t of choices){b[i]=t;if(!groups(b,w).length){found=true;break;}}if(!found){ok=false;break;}}if(ok&&hint(b,w))return b;}throw Error('Unable to create a playable board');}
 function gravity(board,w,h,rng=Math.random,fallDistances) {
  const before=board.slice(),changed=[],spawn=[];
  if (fallDistances) {
   fallDistances.length=board.length;
   fallDistances.fill(0);
  }
  for (let column=0;column<w;column++) {
   let destinationRow=h-1;
   for (let row=h-1;row>=0;row--) {
    const type=board[row*w+column];
    if (type===null) continue;
    const destination=destinationRow*w+column;
    board[destination]=type;
    if (fallDistances) fallDistances[destination]=destinationRow-row;
    destinationRow--;
   }
   // Spawn the replacement tiles in order just above the top of this column.
   const vacancies=destinationRow+1;
   for (;destinationRow>=0;destinationRow--) {
    const destination=destinationRow*w+column;
    board[destination]=null;
    spawn.push(destination);
    if (fallDistances) fallDistances[destination]=vacancies;
   }
  }
  for (const index of spawn) {
   const type=Math.floor(rng()*4);
   board[index]=type;
   // Favor calmer refills while allowing occasional spawn matches.
   if (groups(board,w).some(group=>group.includes(index))&&rng()<.85) {
    for (let offset=1;offset<4;offset++) {
     board[index]=(type+offset)%4;
     if (!groups(board,w).some(group=>group.includes(index))) break;
    }
   }
  }
  for (let index=0;index<board.length;index++) {
   if (board[index]!==before[index]) changed.push(index);
  }
  return changed;
 }
 class Game{
  constructor(level=0,rng=Math.random){this.level=level;this.config=levels[level];this.rng=rng;this.board=generate(this.config.width,this.config.height,rng);this.moves=this.config.moves;this.collected=[0,0,0,0];this.state='ready';this.score=0;this.waves=0;this.pendingFlip=null;this.pendingBlast=null;this.skills={pulse:0,vertical:0};this.lastRewards={pulse:0,vertical:0};this.moveAdUsed=false;}
  begin(path) {
   if (this.state !== 'ready' || this.moves <= 0) return false;
   const before = this.board.slice();
   if (!transform(this.board, path, this.config.width)) return false;
   this.pendingFlip = { before, path: path.slice() };
   this.moves--;
   this.state = 'resolving';
   this.waves = 0;
   this.lastRewards = {pulse:0,vertical:0};
   return true;
  }
  revertUnmatchedFlip() {
   if (this.state !== 'resolving' || !this.pendingFlip || this.waves > 0 ||
       groups(this.board, this.config.width).length) return [];
   const { before, path } = this.pendingFlip;
   this.board = before;
   this.pendingFlip = null;
   return path;
  }
  collect(cells) {
   const cleared=[];
   for (const i of new Set(cells)) if (this.board[i]!==null) {
    this.collected[this.board[i]]++;
    this.score+=10;
    this.board[i]=null;
    cleared.push(i);
   }
   return cleared;
  }
  clear() {
   const matches=groups(this.board,this.config.width);
   this.lastRewards=matchRewards(this.board,this.config.width);
   for (const kind of ['pulse','vertical']) this.skills[kind]+=this.lastRewards[kind];
   const cleared=this.collect(matches.flat());
   if (matches.length) {this.waves++;this.pendingFlip=null;}
   return cleared;
  }
  beginSkill(kind,index) {
   if (this.state!=='ready' || this.moves<=0 || !Number.isInteger(this.skills[kind]) || this.skills[kind]<=0) return [];
   const cells=blastCells(kind,index,this.config.width,this.config.height).filter(i=>this.board[i]!==null);
   if (!cells.length || this.board[index]===null) return [];
   this.skills[kind]--;
   this.pendingBlast={kind,cells};
   this.pendingFlip=null;
   this.lastRewards={pulse:0,vertical:0};
   this.waves=0;
   this.state='resolving';
   return cells.slice();
  }
  clearSkill() {
   if (this.state!=='resolving' || !this.pendingBlast) return [];
   const cleared=this.collect(this.pendingBlast.cells);
   this.pendingBlast=null;
   this.lastRewards={pulse:0,vertical:0};
   if (cleared.length) this.waves++;
   return cleared;
  }
  addMoves(amount) {
   if (!['ready','lost'].includes(this.state) || this.pendingFlip || this.pendingBlast ||
       !Number.isSafeInteger(amount) || amount<=0 || amount>1000 ||
       !Number.isSafeInteger(this.moves+amount) || this.moves+amount>99999) return false;
   this.moves+=amount;
   this.state='ready';
   return true;
  }
  refill(fallDistances){return gravity(this.board,this.config.width,this.config.height,this.rng,fallDistances);}
  finish(){if(this.pendingBlast||groups(this.board,this.config.width).length||this.board.includes(null))throw Error('Unresolved board');this.revertUnmatchedFlip();this.state=Object.entries(this.config.goals).every(([t,n])=>this.collected[t]>=n)?'won':this.moves<=0?'lost':'ready';return this.state;}
 }
 return {names,levels,pair,pairedCascadeShape,adjacent,neighbors,runs,groups,matchRewards,blastCells,validPath,transform,hint,generate,gravity,Game};
})();
if(typeof module!=='undefined')module.exports=Engine;
