(()=>{'use strict';
const $=id=>document.getElementById(id),STORE='flip-happens-v1',LEGACY_STORE='wedding-escape-v1';
const save={unlocked:0,stars:[],sound:true,music:false,current:null,economy:null,arcade:null,arcadeTheme:''};
try {
 const stored=JSON.parse(localStorage.getItem(STORE)||localStorage.getItem(LEGACY_STORE));
 if (stored&&typeof stored==='object') {
  save.unlocked=Math.max(0,Math.min(Engine.levels.length-1,Math.floor(Number(stored.unlocked)||0)));
  save.stars=Array.isArray(stored.stars)?stored.stars.slice(0,Engine.levels.length).map(star=>Math.max(0,Math.min(3,Math.trunc(Number(star)||0)))):[];
  save.sound=stored.sound!==false;
  save.music=stored.music===true;
  save.current=stored.current;
  save.economy=stored.economy;
  save.arcade=stored.arcade;
  save.arcadeTheme=stored.arcadeTheme;
 }
} catch {}
save.arcade={completed:Progression.getProgress(save.stars,save.arcade).completed};
const wallet=new Economy.Wallet(save.economy||{});
let game=new Engine.Game(),epoch=0,paused=true,selection=[],pointer=null,modalKind='',lastFocus=null,hintTimer,settingsReturn='menu',armedSkill=null;let audio,musicTimer,noteIndex=0;
let gameStarted=false,shopReturn='menu',adReturn='shop',receiptReturn='shop',receiptText='',adTimer=null;
let arcadeReturn='menu', winRating=null;
const svg=(name,body)=>`<svg class="piece" data-art="${name}" viewBox="0 0 50 50" aria-hidden="true">${body}</svg>`;
// Two tile families. Each transformation pair shares identical geometry.
const square=(base,shadow,shine)=>svg('square',`<rect x="6" y="9" width="38" height="37" rx="10" fill="${shadow}"/><rect x="6" y="4" width="38" height="37" rx="10" fill="${base}"/><rect x="11" y="9" width="28" height="27" rx="6" fill="none" stroke="${shine}" stroke-width="2" opacity=".65"/><path d="M14 12h13" stroke="${shine}" stroke-width="3" stroke-linecap="round"/>`);
const circle=(base,shadow,shine)=>svg('circle',`<ellipse cx="25" cy="29" rx="19" ry="18" fill="${shadow}"/><circle cx="25" cy="23" r="19" fill="${base}"/><ellipse cx="19" cy="15" rx="8" ry="4" transform="rotate(-35 19 15)" fill="${shine}" opacity=".8"/><circle cx="35" cy="30" r="3" fill="${shadow}" opacity=".3"/>`);
const icons=[
 square('#4298ff','#1b4f99','#c4e4ff'),
 square('#f064b6','#9c276a','#ffd5ed'),
 circle('#39d58a','#147448','#b8ffd8'),
 circle('#ffbc43','#a46513','#fff0b8')
];
const skillNames={pulse:'Pulse bomb',vertical:'Vertical bomb'};
const skillIcons={
 pulse:svg('pulse-bomb','<path d="M30 15c7-5 2-10 8-11" fill="none" stroke="#ffb4dd" stroke-width="3" stroke-linecap="round"/><path d="M38 1v6m-3-3h6" stroke="#ffef9f" stroke-width="2"/><circle cx="24" cy="29" r="17" fill="#a54883" stroke="#ffb6df" stroke-width="2"/><circle cx="24" cy="29" r="10" fill="none" stroke="#ff8fcb" stroke-width="2"/><path d="M24 21v16m-8-8h16" stroke="#ffdfef" stroke-width="3" stroke-linecap="round"/>'),
 vertical:svg('vertical-bomb','<path d="M25 3l-7 8h14zM25 47l-7-8h14z" fill="#a0f6ff"/><path d="M25 11v28" stroke="#4bd8e8" stroke-width="8"/><rect x="15" y="17" width="20" height="16" rx="5" fill="#20798e" stroke="#a0f6ff" stroke-width="2"/><path d="M28 19l-7 8h6l-5 6 9-9h-6z" fill="#dfff90"/>')
};
$('pairs').innerHTML=icons[0]+'<span>↔</span>'+icons[1]+'<span style="width:9px"></span>'+icons[2]+'<span>↔</span>'+icons[3];
function renderWallet() {$('walletBalance').textContent=wallet.coins.toLocaleString();$('shopTop').setAttribute('aria-label',`Shop, ${wallet.coins} demo coins`);}
function persist(){save.economy=wallet.snapshot();renderWallet();renderArcadeStatus();try{localStorage.setItem(STORE,JSON.stringify(save));}catch{}}
function snapshot(){if(['ready','lost'].includes(game.state)){save.current={level:game.level,board:game.board.slice(),moves:game.moves,collected:game.collected.slice(),score:game.score,skills:{...game.skills},moveAdUsed:game.moveAdUsed,state:game.state};persist();}}
function initAudio(){try{audio??=new(window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();}catch{}}
function tone(freq,duration=.12,vol=.07,type='sine'){if(!audio)return;const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(vol,audio.currentTime);g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}
function sfx(which){if(!save.sound)return;initAudio();if(which==='blast'){tone(95,.4,.09,'triangle');setTimeout(()=>tone(180,.3,.04),90);return;}if(which==='select')tone(460+selection.length*40,.08,.035);else if(which==='clear'){tone(660+Math.min(game.waves,5)*80,.23);setTimeout(()=>tone(990,.2,.035),65);}else if(which==='win'){[523,659,784,1046].forEach((n,i)=>setTimeout(()=>tone(n,.4),i*130));}else tone(330,.13,.04);}
function syncMusic(){clearInterval(musicTimer);if(save.music&&!paused&&!document.hidden){initAudio();const notes=[261.63,329.63,392,523.25,392,329.63,293.66,392];musicTimer=setInterval(()=>tone(notes[noteIndex++%notes.length],1.1,.018,'triangle'),650);}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&game.state==='ready'&&!paused)openModal('pause');syncMusic();});
function renderBoard(falling=[]) {
 const board = $('board'), focus = document.activeElement?.dataset?.index;
 board.setAttribute('aria-busy', String(game.state === 'resolving'));
 board.dataset.phase = game.state === 'resolving' ? 'settling' : game.state;
 board.style.setProperty('--cols', game.config.width);
 board.innerHTML = game.board.map((t,i)=>`<button type="button" class="tile${falling.includes(i)?' falling':''}" data-index="${i}" aria-label="${Engine.names[t]||'Empty'}, row ${Math.floor(i/game.config.width)+1}, column ${i%game.config.width+1}" tabindex="${i===Number(focus||0)?0:-1}">${t===null?'':icons[t]}</button>`).join('');
 if (focus !== undefined && !paused) board.children[focus]?.focus({preventScroll:true});
}
function animateTiles(indices, phase) {
 const board = $('board');
 // End flip/fall effects before assigning the next phase. Every matching tile
 // receives the same animation, including selected tiles and cascade refills.
 for (const tile of board.children) {
  tile.classList.remove('transforming','falling','matching','clearing','reverting','blasting');
 }
 for (const i of indices) board.children[i].classList.add(phase);
 board.dataset.phase = phase;
}
function renderHUD(){const l=game.config;$('levelLabel').textContent=`LEVEL ${String(game.level+1).padStart(2,'0')} · ${l.name.toUpperCase()}`;$('moves').textContent=game.moves;$('moves').style.color=game.moves<=4?'#ff9caa':'';$('goals').innerHTML='<div><h2>Level targets</h2><p class="caption">Collect matching tiles</p></div>'+Object.entries(l.goals).map(([t,n])=>`<div class="goal">${icons[t]}<div><div class="goal-name">${Engine.names[t]}${game.collected[t]>=n?' ✓':''}</div><div class="goal-numbers">${Math.min(n,game.collected[t])} <span>/ ${n}</span></div><div class="bar"><i style="width:${Math.min(100,game.collected[t]/n*100)}%"></i></div></div></div>`).join('');$('journeyText').textContent=l.subtitle;$('route').innerHTML=Engine.levels.map((_,i)=>`<span class="${save.stars[i]?'done':''}"></span>`).join('');renderSkills();}
function renderSkills() {
 $('skillButtons').innerHTML=['vertical','pulse'].map(kind=>`<button type="button" class="skill-button ${armedSkill===kind?'armed':''}" data-skill="${kind}" aria-pressed="${armedSkill===kind}" aria-label="${skillNames[kind]}, ${game.skills[kind]} ${game.skills[kind]===1?'charge':'charges'}" ${paused||game.state!=='ready'||!game.skills[kind]?'disabled':''}>${skillIcons[kind]}<span>${skillNames[kind]}<small>${kind==='vertical'?'Clear a column':'Clear a 3×3 area'}</small></span><b>${game.skills[kind]}</b></button>`).join('');
 $('cancelSkill').hidden=!armedSkill;
 $('skillButtons').querySelectorAll('[data-skill]').forEach(button=>button.onclick=()=>armSkill(button.dataset.skill));
}
function clearSkillPreview() {$('board').querySelectorAll('.skill-target').forEach(tile=>tile.classList.remove('skill-target'));}
function previewSkill(index) {
 clearSkillPreview();
 if (!armedSkill || paused || game.state!=='ready') return;
 for (const i of Engine.blastCells(armedSkill,index,game.config.width,game.config.height)) $('board').children[i].classList.add('skill-target');
}
function disarmSkill() {armedSkill=null;clearSkillPreview();renderSkills();}
function armSkill(kind) {
 if (paused || game.state!=='ready' || !game.skills[kind]) return;
 const wasArmed=armedSkill===kind;
 cancel();clearHints();disarmSkill();
 if (wasArmed) {status('Skill cancelled · No charge used');return;}
 armedSkill=kind;
 renderSkills();
 status(`<b>${skillNames[kind]} ready.</b> Tap a target · No move cost · Escape to cancel`);
 $('board').children[0].focus({preventScroll:true});
 previewSkill(0);
 const rect=$('board').getBoundingClientRect();
 if(rect.top<0||rect.bottom>innerHeight)$('board').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
function status(text){$('status').innerHTML=text;}
function arcadeProgress() {
 return Progression.getProgress(save.stars,save.arcade);
}
function renderArcadeStatus() {
 const progress=arcadeProgress();
 $('arcadeStars').textContent=progress.availableStars;
 $('arcadeTop').setAttribute('aria-label',`Arcade, ${progress.availableStars} ${progress.availableStars===1?'star':'stars'} available`);
 const featured=progress.rooms.find(room=>room.id===save.arcadeTheme&&room.status==='restored');
 document.body.dataset.arcadeTheme=featured?.id||'';
}
function showArcade() {
 if (modalKind!=='arcade') arcadeReturn=modalKind||'game';
 openModal('arcade');
}
function arcadeArtwork(room,compact=false) {
 const built=room.upgrades.filter(upgrade=>upgrade.status==='restored').length;
 return `<div class="arcade-art${compact?' compact':''}" data-room="${room.id}" data-built="${built}" aria-hidden="true">
  <div class="arcade-art-trim"></div><div class="arcade-art-glow"></div>
  <div class="arcade-cabinet side"></div>
  <div class="arcade-cabinet center"><i></i><b></b></div>
  <div class="arcade-cabinet side"></div><div class="arcade-art-floor"></div>
 </div>`;
}
function arcadeMarkup() {
 const progress=arcadeProgress();
 const next=progress.next;
 const current=next?progress.rooms[next.roomIndex]:progress.rooms.at(-1);
 const missing=next?next.cost-progress.availableStars:0;
 const instructions=next
  ? 'Spend stars earned from puzzles to restore the arcade. Improve your best rating on a level to earn more stars.'
  : 'Every room is restored. Choose any completed room to change your game board’s frame.';
 const roomCards=progress.rooms.map(room=>{
  const restored=room.status==='restored';
  const active=room.status==='current';
  const selected=save.arcadeTheme===room.id;
  const label=restored?'Restored':active?'In progress':'Locked';
  return `<article class="arcade-room ${room.status}" data-room="${room.id}">
   ${arcadeArtwork(room,true)}
   <div class="arcade-room-copy"><span class="arcade-room-status">${label}</span><h3>${room.title}</h3>
   <span>${restored?`${room.reward} demo coins earned`:`${room.reward} demo coins on completion`}</span>
   ${restored?`<button type="button" class="arcade-frame" data-arcade-frame="${room.id}" aria-label="Use ${room.title} frame" aria-pressed="${selected}">${selected?'Frame in use':'Use frame'}</button>`:''}
   </div></article>`;
 }).join('');
 const upgradeRows=next?current.upgrades.map(upgrade=>`<li class="arcade-upgrade ${upgrade.status}"><span class="upgrade-state" aria-hidden="true">${upgrade.status==='restored'?'✓':upgrade.status==='next'?'›':'·'}</span><span>${upgrade.title}${upgrade.status==='restored'?'<small>Restored</small>':''}</span><b>${upgrade.cost} ★</b></li>`).join(''):'';
 const action=next?`<button type="button" class="primary" data-restore="${progress.completed}" ${next.affordable?'':'disabled'}>${next.affordable?`Restore for ${next.cost} ★`:`Earn ${missing} more ${missing===1?'star':'stars'}`}</button>`:'';
 return `<button type="button" class="close" id="close" aria-label="Close arcade">×</button>
  <div class="arcade-heading"><h2>Restore the arcade</h2><div class="arcade-bank"><span aria-hidden="true">★</span><strong>${progress.availableStars}</strong><small>available stars</small></div></div>
  <p class="arcade-intro">${instructions}</p>
  <div class="arcade-progress"><span>${progress.completed} of ${progress.totalUpgrades} upgrades restored</span><progress max="${progress.totalUpgrades}" value="${progress.completed}" aria-label="Arcade restoration progress"></progress></div>
  <div class="arcade-feature" data-room="${current.id}">${arcadeArtwork(current)}<div class="arcade-feature-copy">
   <h3>${next?current.title:'Arcade restored'}</h3>
   ${next?`<span class="arcade-reward">Finish this room to earn ${current.reward} demo coins and unlock its frame.</span><ul class="arcade-upgrades">${upgradeRows}</ul>${action}`:'<span class="arcade-reward">All four rooms and board frames are unlocked.</span>'}
  </div></div>
  <p class="arcade-notice" id="arcadeNotice" role="status"></p>
  <div class="arcade-rooms" aria-label="Arcade rooms">${roomCards}</div>
  <div class="arcade-actions">${btn('Level select','arcadeLevels')}${btn('Back','arcadeBack')}</div>`;
}
function restoreArcade(expectedCompleted) {
 if (modalKind!=='arcade') return;
 const previous=arcadeProgress();
 const result=Progression.restoreNext(save.stars,save.arcade,expectedCompleted);
 if (!result) return;
 if (result.coins&&!wallet.credit(result.coins)) {
  $('arcadeNotice').textContent='The reward could not be added to your coin balance. No stars were spent.';
  return;
 }
 const room=previous.rooms[previous.next.roomIndex];
 save.arcade=result.snapshot;
 persist();
 const message=result.coins?`${room.title} restored. +${result.coins} demo coins and a new board frame.`:`${previous.next.title} restored.`;
 sfx('clear');
 openModal('arcade');
 $('arcadeNotice').textContent=message;
 const nextButton=$('modal').querySelector('[data-restore]:not(:disabled)');
 (nextButton||$('arcadeLevels')).focus({preventScroll:true});
}
function selectArcadeFrame(id) {
 if (modalKind!=='arcade'||!arcadeProgress().rooms.some(room=>room.id===id&&room.status==='restored')) return;
 save.arcadeTheme=save.arcadeTheme===id?'':id;
 persist();
 for (const button of $('modal').querySelectorAll('[data-arcade-frame]')) {
  const active=button.dataset.arcadeFrame===save.arcadeTheme;
  button.setAttribute('aria-pressed',String(active));
  button.textContent=active?'Frame in use':'Use frame';
 }
 $('arcadeNotice').textContent=save.arcadeTheme?'Board frame equipped.':'Default board frame restored.';
}
function canAddLevelMoves() {return gameStarted&&['ready','lost'].includes(game.state);}
function canWatchMoveAd() {return canAddLevelMoves()&&!game.moveAdUsed;}
function grantLevelMoves(amount,fromAd=false) {
 if (!canAddLevelMoves()||(fromAd&&game.moveAdUsed)||!game.addMoves(amount)) return false;
 if (fromAd) game.moveAdUsed=true;
 renderBoard();renderHUD();status(`<b>+${amount} moves.</b> Keep flipping.`);snapshot();
 return true;
}
function showShop() {
 if (!['shop','purchase','ad','receipt'].includes(modalKind)) shopReturn=modalKind||'game';
 openModal('shop');
}
function showReceipt(message,target='shop') {
 receiptText=message;receiptReturn=target;
 persist();sfx('clear');openModal('receipt');
}
function beginDemoPurchase(productId) {
 if (!wallet.beginPurchase(productId)) return;
 openModal('purchase');
}
function buyLevelItem(item) {
 const price=item==='moves'?75:100;
 const granted=wallet.spend(price,()=>{
  if (item==='moves') return grantLevelMoves(5);
  if (item!=='bombs'||!gameStarted||game.state!=='ready') return false;
  game.skills.vertical++;game.skills.pulse++;
  renderHUD();snapshot();return true;
 });
 if (!granted) {$('shopNotice').textContent='Not available yet. Check your coins and current level.';return;}
 showReceipt(item==='moves'?'+5 moves added to this level.':'One Vertical bomb and one Pulse bomb added to this level.');
}
function beginRewardAd(kind) {
 if (kind==='moves'&&!canWatchMoveAd()) return;
 const ticket=wallet.beginAd(kind);
 if (!ticket) return;
 adReturn=modalKind==='lose'?'lose':'shop';
 openModal('ad');
}
function stopAdTimer() {clearInterval(adTimer);adTimer=null;}
function runAdTimer(id) {
 stopAdTimer();
 let previous=performance.now();
 adTimer=setInterval(()=>{
  const now=performance.now(),delta=Math.min(500,Math.max(0,now-previous));
  previous=now;
  if (modalKind!=='ad'||wallet.pending?.id!==id) {stopAdTimer();return;}
  if (document.hidden) return;
  const ticket=wallet.advanceAd(id,delta);
  if (!ticket) return;
  $('adProgress').value=ticket.elapsedMs;
  const ready=ticket.status==='ready';
  $('adCountdown').textContent=ready?'Demo ad complete':`${Math.ceil((Economy.AD_DURATION_MS-ticket.elapsedMs)/1000)} seconds remaining`;
  $('claimAd').disabled=!ready;
  if (ready) stopAdTimer();
 },100);
}
function commerceMarkup(kind) {
 const exit='<button class="close" id="close" aria-label="Close">×</button>';
 if (kind==='shop') return exit+`<div class="demo-badge">DEMO SHOP · NO REAL PAYMENTS</div><h2>A little boost.</h2><p>Try pretend purchases and rewarded ads.<br>No real money is charged.</p><div class="shop-wallet">✦ <b>${wallet.coins.toLocaleString()}</b> <span>demo coins</span></div><div class="shop-products">${Economy.PRODUCTS.map(product=>`<article class="shop-product"><span class="pack-art" aria-hidden="true">✦</span><h3>${product.title}</h3><strong>${product.coins.toLocaleString()}</strong><small>demo coins</small><button class="secondary" data-product="${product.id}" aria-label="Simulate purchase: ${product.coins} coins for ${product.price}">Buy · ${product.price}<small>demo purchase</small></button></article>`).join('')}</div><div class="shop-section-title">Use your demo coins</div><div class="exchange-row"><div><b>5 extra moves</b><small>Keep this level going</small></div><button id="buyMoves" ${!canAddLevelMoves()||wallet.coins<75?'disabled':''}>75 coins</button></div><div class="exchange-row"><div><b>Bomb duo</b><small>1 Vertical + 1 Pulse · this level</small></div><button id="buyBombs" ${!gameStarted||game.state!=='ready'||wallet.coins<100?'disabled':''}>100 coins</button></div>${!gameStarted?'<p class="shop-note">Start or continue a level to spend coins on moves and bombs.</p>':''}<div class="shop-section-title">Watch a rewarded demo</div><div class="ad-options"><button id="watchCoins">▶ +50 coins<small>5-second simulated ad</small></button><button id="watchMoves" ${!canWatchMoveAd()?'disabled':''}>▶ +5 moves<small>${game.moveAdUsed?'Used this attempt':'Once per level attempt'}</small></button></div><p id="shopNotice" class="shop-note" aria-live="polite">Everything here is simulated. Your demo balance saves in this browser.</p>${btn('Done','shopDone',true)}`;
 if (kind==='purchase') {
  const product=wallet.pending?.product;
  if (!product) return '';
  return exit+`<div class="demo-badge">SIMULATED PURCHASE</div><span class="crest" style="margin-top:20px">✦</span><h2>Try this pack?</h2><p>${product.coins.toLocaleString()} demo coins for <b>${product.price}</b> (pretend price).<br>No payment details. No real charge.</p>${btn('Confirm demo purchase','confirmPurchase',true)}${btn('Cancel','cancelPurchase')}`;
 }
 if (kind==='ad') {
  const ticket=wallet.pending;
  return `<div class="demo-badge">SIMULATED REWARDED AD</div><div class="demo-ad-art" aria-hidden="true"><span>↻</span></div><h2>A tiny flip break.</h2><p>This is a pretend ad for Flip Happens.<br>Finish the 5-second demo to claim <b>${ticket?.kind==='moves'?'5 extra moves':'50 demo coins'}</b>.</p><progress id="adProgress" max="${Economy.AD_DURATION_MS}" value="0" aria-label="Demo ad progress"></progress><div id="adCountdown" class="ad-countdown" aria-live="polite">5 seconds remaining</div><button class="primary" id="claimAd" disabled>Claim ${ticket?.kind==='moves'?'+5 moves':'+50 coins'}</button>${btn('Close without reward','cancelAd')}`;
 }
 if (kind==='receipt') return exit+`<div class="demo-badge">DEMO REWARD RECEIVED</div><span class="crest" style="margin-top:20px">✦</span><h2>Boost received.</h2><p>${receiptText}</p><div class="shop-wallet">✦ <b>${wallet.coins.toLocaleString()}</b> <span>demo coins</span></div>${btn(receiptReturn==='game'?'Back to the game':'Back to shop','receiptDone',true)}`;
 return null;
}
function wireCommerce(kind) {
 const purchaseId=wallet.pending?.id;
 const modal=$('modal'),on=(id,fn)=>modal.querySelector('#'+id)?.addEventListener('click',fn);
 on('shopDone',closeModal);on('buyMoves',()=>buyLevelItem('moves'));on('buyBombs',()=>buyLevelItem('bombs'));
 on('watchCoins',()=>beginRewardAd('coins'));on('watchMoves',()=>beginRewardAd('moves'));on('watchContinue',()=>beginRewardAd('moves'));
 on('buyContinue',()=>{shopReturn='lose';buyContinueWithCoins();});
 modal.querySelectorAll('[data-product]').forEach(button=>button.onclick=()=>beginDemoPurchase(button.dataset.product));
 on('cancelPurchase',()=>openModal('shop'));on('cancelAd',()=>openModal(adReturn));
 on('confirmPurchase',()=>{
  const reward=wallet.confirmPurchase(purchaseId);
  if (reward) showReceipt(`${reward.coins.toLocaleString()} demo coins added. No real payment was made.`);
 });
 on('receiptDone',closeModal);
 if (kind==='ad') {
  const id=wallet.pending.id;
  on('claimAd',()=>{
   const reward=wallet.claimAd(id,amount=>grantLevelMoves(amount,true));
   if (!reward) return;
   showReceipt(reward.moves?'+5 moves added. Continue on the same board.':'+50 demo coins added.',reward.moves?'game':'shop');
  });
  runAdTimer(id);
 }
}
function buyContinueWithCoins() {
 if (!wallet.spend(75,()=>grantLevelMoves(5))) return;
 showReceipt('+5 moves added. Continue on the same board.','game');
}
function select(i){if(pointer===null||paused||game.state!=='ready')return;const path=[...selection,i];if(Engine.validPath(game.board,path,game.config.width)){selection.push(i);$('board').children[i].classList.add('selected');$('board').children[i].setAttribute('aria-pressed','true');status(`<b>${selection.length} selected</b> · Release to transform · 1 move`);sfx('select');}}
function cancel(){selection=[];pointer=null;for(const el of $('board').children){el.classList.remove('selected');el.setAttribute('aria-pressed','false');}}
function cellAt(x,y){const el=document.elementFromPoint(x,y)?.closest('.tile');return el&&$('board').contains(el)?Number(el.dataset.index):null;}
$('board').addEventListener('pointerdown',e=>{if(e.button!==0||paused||game.state!=='ready'||pointer!==null)return;const i=cellAt(e.clientX,e.clientY);if(i===null)return;if(armedSkill){e.preventDefault();useSkill(armedSkill,i);return;}initAudio();clearHints();pointer=e.pointerId;selection=[];$('board').setPointerCapture(e.pointerId);select(i);e.preventDefault();});
$('board').addEventListener('pointermove',e=>{if(armedSkill){const target=cellAt(e.clientX,e.clientY);if(target!==null)previewSkill(target);else clearSkillPreview();return;}if(pointer!==e.pointerId)return;const i=cellAt(e.clientX,e.clientY);if(i!==null&&!selection.includes(i))select(i);});
$('board').addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;const path=selection.slice(),inside=cellAt(e.clientX,e.clientY)!==null;cancel();if(inside&&path.length)act(path);else status('Selection cancelled · No move used');});
$('board').addEventListener('pointercancel',()=>{cancel();status('Selection cancelled · No move used');});
$('board').addEventListener('keydown',e=>{if(paused||game.state!=='ready')return;const el=e.target.closest('.tile');if(!el)return;const i=Number(el.dataset.index),w=game.config.width;if(armedSkill&&(e.key==='Enter'||e.key===' ')){e.preventDefault();useSkill(armedSkill,i);return;}const next={ArrowLeft:i%w?i-1:i,ArrowRight:i%w<w-1?i+1:i,ArrowUp:Math.max(0,i-w),ArrowDown:Math.min(game.board.length-1,i+w)}[e.key];if(next!==undefined){e.preventDefault();el.tabIndex=-1;const target=$('board').children[next];target.tabIndex=0;target.focus();}else if(e.key===' '){e.preventDefault();if(pointer===null){pointer='keyboard';selection=[];}select(i);}else if(e.key==='Enter'){e.preventDefault();const path=selection.length?selection.slice():[i];cancel();act(path);}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(armedSkill){disarmSkill();status('Skill cancelled - No charge used');return;}cancel();status('Selection cancelled · No move used');}});
function clearHints(){clearTimeout(hintTimer);document.querySelectorAll('.hint').forEach(e=>e.classList.remove('hint'));}
async function wait(ms,token){await new Promise(r=>setTimeout(r,ms));while(paused&&token===epoch)await new Promise(r=>setTimeout(r,60));return token===epoch;}
async function act(path) {
 if (paused || !game.begin(path)) return;
 const token = epoch;
 renderBoard();
 animateTiles(path, 'transforming');
 renderHUD();
 sfx('flip');
 status('Flip in progress...');
 if (!await wait(240, token)) return;

 let total = 0;
 const earned={pulse:0,vertical:0};
 if (!Engine.groups(game.board, game.config.width).length) {
  const reverted = game.revertUnmatchedFlip();
  renderBoard();
  animateTiles(reverted, 'reverting');
  status('No match · Flipping back');
  sfx('revert');
  if (!await wait(280, token)) return;
 } else {
  const cleared=await resolveMatches(token,earned);
  if (cleared===null) return;
  total=cleared;
 }
 finishTurn(total,earned);
}
async function resolveMatches(token,earned,skillChain=false) {
 let total=0;
 while (true) {
  const matches=Engine.groups(game.board,game.config.width).flat();
  if (!matches.length) return total;
  animateTiles(matches,'matching');
  const label=skillChain?'Cascade '+game.waves:game.waves?'Cascade '+(game.waves+1):'Match made';
  status(`<b>${label}!</b> · ${matches.length} tiles`);
  sfx('clear');
  if (!await wait(220,token)) return null;
  animateTiles(matches,'clearing');
  if (!await wait(220,token)) return null;
  total+=game.clear().length;
  for (const kind of ['pulse','vertical']) earned[kind]+=game.lastRewards[kind];
  const rewardText=rewardMessage(game.lastRewards);
  if (rewardText) {$('announcer').textContent=rewardText;status(`<b>${rewardText}</b>`);}
  const falling=game.refill();
  renderBoard(falling);renderHUD();
  if (!await wait(280,token)) return null;
 }
}
function rewardMessage(earned) {
 return ['vertical','pulse'].filter(kind=>earned[kind]).map(kind=>`+${earned[kind]} ${skillNames[kind]}`).join(' · ');
}
function finishTurn(total,earned,usedSkill=false) {
 const result = game.finish();
 renderBoard();
 renderHUD();
 if (result === 'won') {
  status('<b>Targets cleared!</b> - Level complete');
  const rating=game.moves>=game.config.moves*.45?3:game.moves>=game.config.moves*.2?2:1;
  const previousBest=save.stars[game.level]||0;
  const previousUnlock=save.unlocked;
  save.stars[game.level]=Math.max(previousBest,rating);
  save.unlocked=Math.min(Engine.levels.length-1,Math.max(previousUnlock,game.level+1));
  winRating={rating,gained:save.stars[game.level]-previousBest,unlocked:save.unlocked>previousUnlock};
  save.current = null;
  persist();
  renderHUD();
  sfx('win');
  openModal('win');
 } else if (result === 'lost') {
  status('Out of moves - Give it another flip.');
  snapshot();
  openModal('lose');
 } else {
  snapshot();
  status(total ? `<b>${total} tiles collected</b>${rewardMessage(earned)?' · '+rewardMessage(earned):usedSkill?' · No move used':' · Flips like a pro.'}` : '<b>No match.</b> Tiles returned · 1 move used');
 }
}
async function useSkill(kind,index) {
 if (paused) return;
 const cells=game.beginSkill(kind,index);
 if (!cells.length) return;
 const token=epoch, earned={pulse:0,vertical:0};
 disarmSkill();cancel();clearHints();
 renderBoard();renderHUD();
 animateTiles(cells,'blasting');
 const target=$('board').children[index].getBoundingClientRect(), shell=$('blastEffect').getBoundingClientRect();
 $('blastEffect').style.setProperty('--blast-x',`${target.left+target.width/2-shell.left}px`);
 $('blastEffect').style.setProperty('--blast-y',`${target.top+target.height/2-shell.top}px`);
 $('blastEffect').className=`blast-effect ${kind}`;
 status(`<b>${skillNames[kind]}!</b> · ${cells.length} tiles · No move used`);
 sfx('blast');
 if (!await wait(420,token)) return;
 $('blastEffect').className='blast-effect';
 let total=game.clearSkill().length;
 renderBoard(game.refill());renderHUD();
 if (!await wait(280,token)) return;
 const cascades=await resolveMatches(token,earned,true);
 if (cascades===null) return;
 total+=cascades;
 finishTurn(total,earned,true);
}
function start(level,resume=false) {
 epoch++;stopAdTimer();if(wallet.pending)wallet.cancel(wallet.pending.id);
 disarmSkill();$('blastEffect').className='blast-effect';cancel();clearHints();
 game=new Engine.Game(level);gameStarted=true;winRating=null;
 const s=save.current;
 if(resume&&s&&s.level===level&&s.board?.length===49&&s.board.every(t=>Number.isInteger(t)&&t>=0&&t<4)&&Number.isInteger(s.moves)&&s.moves>=0&&s.moves<=99999&&Array.isArray(s.collected)&&s.collected.length===4&&s.collected.every(n=>Number.isInteger(n)&&n>=0)&&!Engine.groups(s.board,7).length) {
  game.board=s.board.slice();game.moves=s.moves;game.collected=s.collected.slice();game.score=Number(s.score)||0;
  game.state=game.moves===0?'lost':'ready';game.moveAdUsed=s.moveAdUsed===true;
  for(const kind of ['pulse','vertical'])game.skills[kind]=Number.isSafeInteger(s.skills?.[kind])&&s.skills[kind]>=0?s.skills[kind]:0;
 }
 paused=false;$('overlay').hidden=true;modalKind='';renderBoard();renderHUD();
 status('Tap to flip. <b>Line up 3+ to make it happen.</b>');snapshot();syncMusic();
 if(game.state==='lost')openModal('lose');else $('pause').focus();
}
function resumeGame() {
 if(game.state==='won'){openModal('win');return;}
 if(game.state==='lost'){openModal('lose');return;}
 paused=false;$('overlay').hidden=true;modalKind='';syncMusic();renderSkills();lastFocus?.focus();
}
function closeModal() {
 if (modalKind==='arcade') {
  if (arcadeReturn==='game') resumeGame();
  else openModal(arcadeReturn);
  return;
 }
 if(modalKind==='purchase'){openModal('shop');return;}
 if(modalKind==='ad'){openModal(adReturn);return;}
 if(modalKind==='receipt'){if(receiptReturn==='game')resumeGame();else openModal('shop');return;}
 if(modalKind==='shop') {
  if(shopReturn==='lose'&&game.state==='ready')shopReturn='game';
  if(shopReturn==='game')resumeGame();else openModal(shopReturn);
  return;
 }
 if(['settings','help'].includes(modalKind)) {
  if(settingsReturn!=='game'){openModal(settingsReturn);return;}
 } else if(modalKind!=='pause')return;
 resumeGame();
}
function continueChoices() {
 return `<div class="continue-options"><button class="primary" id="watchContinue" ${!canWatchMoveAd()?'disabled':''}>${game.moveAdUsed?'Ad continue used':'▶ Watch demo ad · +5 moves'}</button><button class="secondary" id="buyContinue" ${wallet.coins<75?'disabled':''}>+5 moves · 75 demo coins</button><button class="text-btn" id="shop">Shop & rewards</button></div>`;
}
const btn=(label,id,primary=false)=>`<button class="${primary?'primary':'secondary'}" id="${id}">${label}</button>`;
function resultGoals() {
 return `<div class="result-goals">${Object.entries(game.config.goals).map(([type,target])=>`<span>${icons[type]}${Math.min(target,game.collected[type])}/${target}</span>`).join('')}</div>`;
}
function winMarkup() {
 const finalLevel=game.level===Engine.levels.length-1;
 const {rating,gained,unlocked}=winRating;
 const progress=arcadeProgress();
 const arcadeReady=progress.next?.affordable;
 const starMessage=gained
  ? `+${gained} ${gained===1?'arcade star':'arcade stars'} earned`
  : 'Best rating kept. Beat it to earn more arcade stars.';
 const arcadeLabel=arcadeReady?'Restore the next upgrade':'Open the arcade';
 return `<span class="crest">✦</span><div class="eyebrow">Level ${game.level+1} · ${game.config.name}</div>
  <h2>${finalLevel?'You made it happen!':'Flip, yeah!'}</h2>
  <p>${unlocked?'Next level unlocked.':'Level complete.'}</p>
  <div class="star-reward" aria-label="${rating} out of 3 stars">${'★'.repeat(rating)}<span style="opacity:.15">${'★'.repeat(3-rating)}</span></div>
  <p>${game.score} points · ${game.moves} moves to spare</p><p class="arcade-win-note">${starMessage}</p>${resultGoals()}
  ${btn(finalLevel?'Level select':'Next level','next',true)}${btn(arcadeLabel,'arcade')}${btn('Play again','retry')}${btn('Choose a level','choose')}${btn('Main menu','menu')}`;
}
function openModal(kind){if(kind!=='ad')stopAdTimer();if(!['ad','purchase'].includes(kind)&&wallet.pending)wallet.cancel(wallet.pending.id);disarmSkill();cancel();clearHints();if(['settings','help'].includes(kind)&&kind!==modalKind)settingsReturn=modalKind||'game';if($('overlay').hidden)lastFocus=document.activeElement;const changed=modalKind!==kind;paused=true;modalKind=kind;syncMusic();const m=$('modal');m.classList.toggle('shop-modal',kind==='shop');m.classList.toggle('arcade-modal',kind==='arcade');m.setAttribute('aria-label',({arcade:'Arcade restoration',shop:'Demo shop',purchase:'Simulated purchase',ad:'Simulated rewarded ad',receipt:'Demo reward'})[kind]||'Game menu');let html='';const close='<button class="close" id="close" aria-label="Close">×</button>';
if(kind==='menu'){html='<span class="crest">↻</span><div class="eyebrow" style="margin-top:20px">Flip. Match. Repeat.</div><h2>Flip<br><i>Happens.</i></h2><p>A little strategy. A little chaos.<br>One flip can change everything.</p>'+btn(save.current?'Continue playing':'Start flipping','play',true)+btn('Choose a level','choose')+btn('Restore the arcade','arcade')+btn('Shop & rewards','shop')+'<div class="menu-bottom"><button id="help">How to play</button><button id="settings">Settings</button></div>';}
if(kind==='levels'){html='<div class="eyebrow">Level select</div><h2>Pick your next flip.</h2><p>Replay levels to improve your best rating and earn arcade stars.</p><div class="level-grid">'+Engine.levels.map((l,i)=>`<button class="level-button ${i===save.unlocked?'current':''}" data-level="${i}" ${i>save.unlocked?'disabled':''} aria-label="Level ${i+1}, ${l.name}${i>save.unlocked?', locked':save.stars[i]?', '+save.stars[i]+' out of 3 stars':''}">${i>save.unlocked?'▣':i+1}<small>${save.stars[i]?'★'.repeat(save.stars[i]):i>save.unlocked?'Locked':'Play'}</small></button>`).join('')+'</div>'+btn('Restore the arcade','arcade')+btn('Main menu','menu');}
if(kind==='pause'){html='<span class="crest">II</span><div class="eyebrow" style="margin-top:20px">Time out</div><h2>Hold that flip.</h2><p>Your next big move can wait.</p>'+btn('Back to the game','resume',true)+btn('Restart level','retry')+btn('Choose a level','choose')+btn('Restore the arcade','arcade')+btn('Shop & rewards','shop')+'<div class="menu-bottom"><button id="settings">Settings</button><button id="menu">Main menu</button></div>';}
if(kind==='settings'){html=close+'<div class="eyebrow">Your setup</div><h2>Play it your way.</h2><p>Set the sound. Find your flow.</p><div class="setting">Sound effects<button class="switch" id="sound" aria-pressed="'+save.sound+'">'+(save.sound?'On':'Off')+'</button></div><div class="setting">Background music<button class="switch" id="music" aria-pressed="'+save.music+'">'+(save.music?'On':'Off')+'</button></div><p style="margin-top:20px;font-size:12px">Your levels and settings are saved on this browser.</p>'+btn('Done','done',true);}
if(kind==='help'){html=close+'<div class="eyebrow">How to play</div><h2>Learn the flip side.</h2><p>Tap one tile, or drag through identical tiles touching up, down, left or right. Release to transform the selection for <b>one move</b>.</p><div class="pairs" style="justify-content:center">'+icons[0]+'↔'+icons[1]+' &nbsp; '+icons[2]+'↔'+icons[3]+'</div><p>Straight rows or columns of <b>3 or more</b> identical tiles clear automatically. Bent clusters alone do not count. Overlapping valid lines clear together. If no match forms, the flipped tiles return to their original types; the flip still uses one move. Falling tiles can create free cascades. Match a straight line of 4 to earn a Vertical bomb. Match 5 or more, or crossing valid lines, to earn a Pulse bomb. Select an earned skill, then tap a tile: Vertical clears its column; Pulse clears a 3 by 3 area. Skills cost no moves. Cascades can earn more skills. Complete every collection goal before your moves run out.</p><p>Spend stars from your best level ratings to restore arcade rooms. Finished rooms earn demo coins and unlock new board frames.</p><p style="font-size:12px">Release outside the board to cancel. Keyboard: arrows to navigate, Space to select a path, Enter to transform, Escape to cancel.</p>'+btn('Got it','done',true);}
if(kind==='arcade') html=arcadeMarkup();
if(kind==='win') html=winMarkup();
if(kind==='lose') {
 html=`<span class="crest">↻</span><div class="eyebrow">Level ${game.level+1} · ${game.config.name}</div><h2>Flips happen.</h2><p>Out of moves. Try a new angle and give it another flip.</p>${resultGoals()}`+continueChoices()+btn('Try again','retry')+btn('Choose a level','choose')+btn('Main menu','menu');
}
const commerce=commerceMarkup(kind);if(commerce!==null)html=commerce;
$('overlay').hidden=false;m.innerHTML=html;if(changed)$('overlay').scrollTop=0;const on=(id,fn)=>m.querySelector('#'+id)?.addEventListener('click',fn);on('play',()=>{const s=save.current;start(s&&s.level<=save.unlocked?s.level:save.unlocked,!!s);});on('choose',()=>openModal('levels'));on('menu',()=>openModal('menu'));on('shop',showShop);on('arcade',showArcade);on('arcadeBack',closeModal);on('arcadeLevels',()=>openModal('levels'));on('settings',()=>openModal('settings'));on('help',()=>openModal('help'));on('retry',()=>start(game.level));on('resume',closeModal);on('close',closeModal);on('done',closeModal);on('next',()=>game.level===Engine.levels.length-1?openModal('levels'):start(game.level+1));on('sound',()=>{save.sound=!save.sound;persist();openModal('settings');sfx('select');});on('music',()=>{save.music=!save.music;initAudio();persist();openModal('settings');});m.querySelectorAll('[data-level]').forEach(b=>b.addEventListener('click',()=>start(Number(b.dataset.level))));wireCommerce(kind);
m.querySelector('[data-restore]')?.addEventListener('click',event=>restoreArcade(Number(event.currentTarget.dataset.restore)));
for(const button of m.querySelectorAll('[data-arcade-frame]'))button.onclick=()=>selectArcadeFrame(button.dataset.arcadeFrame);
const focus=m.querySelector('.primary:not(:disabled)')||m.querySelector('button:not(:disabled)');
focus?.focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(armedSkill){disarmSkill();status('Skill cancelled - No charge used');return;}if(!$('overlay').hidden)closeModal();else if(pointer===null)openModal('pause');}if(e.key==='Tab'&&!$('overlay').hidden){const els=[...$('modal').querySelectorAll('button:not(:disabled)')],first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
$('shopTop').onclick=showShop;
$('arcadeTop').onclick=showArcade;
$('pause').onclick=()=>openModal('pause');$('settingsTop').onclick=()=>openModal('settings');$('brand').onclick=()=>openModal('menu');$('levelsTop').onclick=()=>openModal('levels');$('restart').onclick=()=>{if(!paused&&game.state==='ready')openModal('pause');};$('hint').onclick=()=>{if(paused||game.state!=='ready')return;disarmSkill();clearHints();const path=Engine.hint(game.board,game.config.width);if(path){path.forEach(i=>$('board').children[i].classList.add('hint'));status('<b>Try flipping the glowing tile'+(path.length>1?'s':'')+'.</b> · Hints use no moves');hintTimer=setTimeout(clearHints,4000);}else status('Flip a tile to bring its paired type closer.');};
$('cancelSkill').onclick=()=>{disarmSkill();status('Skill cancelled - No charge used');};
$('board').addEventListener('pointerleave',clearSkillPreview);
$('board').addEventListener('focusin',e=>{const tile=e.target.closest('.tile');if(tile&&armedSkill)previewSkill(Number(tile.dataset.index));});
renderBoard();renderHUD();persist();openModal('menu');
})();
