'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { PRODUCTS, AD_DURATION_MS, Wallet } = require('../src/economy.js');

let passed = 0;
function test(name, run) {
  run();
  passed++;
  console.log(`PASS ${name}`);
}

test('Mock catalog, timer and starting wallet have the expected local values', () => {
  assert.deepEqual(PRODUCTS, [
    { id: 'pocket', title: 'Pocket coins', coins: 500, price: '$0.99' },
    { id: 'bundle', title: 'Coin bundle', coins: 1500, price: '$2.99' },
    { id: 'vault', title: 'Coin vault', coins: 4000, price: '$4.99' }
  ]);
  assert.equal(AD_DURATION_MS, 5000);
  assert.deepEqual(new Wallet().snapshot(), { coins: 250, purchases: 0, adViews: 0 });
});

test('Purchase confirmation grants each catalog product exactly once', () => {
  for (const product of PRODUCTS) {
    const wallet = new Wallet();
    const ticket = wallet.beginPurchase(product.id);
    assert.equal(ticket.type, 'purchase');
    assert.equal(ticket.status, 'pending');
    assert.deepEqual(ticket.product, product);
    assert.equal(wallet.coins, 250, 'Opening checkout must not grant coins');
    assert.deepEqual(wallet.confirmPurchase(ticket.id), { coins: product.coins });
    assert.equal(wallet.coins, 250 + product.coins);
    assert.equal(wallet.purchases, 1);
    assert.equal(wallet.pending, null);
    assert.equal(wallet.confirmPurchase(ticket.id), null);
    assert.equal(wallet.coins, 250 + product.coins);
    assert.equal(wallet.purchases, 1);
  }
});

test('Invalid products, stale confirmations and cancellation grant nothing', () => {
  const wallet = new Wallet();
  for (const id of ['invalid', '', null, undefined, 0, {}]) {
    assert.equal(wallet.beginPurchase(id), null);
  }
  const ticket = wallet.beginPurchase('bundle');
  assert.equal(wallet.confirmPurchase('wrong-id'), null);
  assert.equal(wallet.cancel('wrong-id'), false);
  assert.equal(wallet.pending, ticket);
  assert(wallet.cancel(ticket.id));
  assert.equal(wallet.cancel(ticket.id), false);
  assert.equal(wallet.confirmPurchase(ticket.id), null);
  assert.deepEqual(wallet.snapshot(), { coins: 250, purchases: 0, adViews: 0 });
  const replacement = wallet.beginPurchase('pocket');
  assert.notEqual(replacement.id, ticket.id);
  assert.equal(wallet.confirmPurchase(ticket.id), null);
  assert.equal(wallet.pending, replacement);
});

test('Only one purchase or ad can be pending per wallet', () => {
  const wallet = new Wallet();
  const purchase = wallet.beginPurchase('pocket');
  assert.equal(wallet.beginPurchase('vault'), null);
  assert.equal(wallet.beginAd('coins'), null);
  assert(wallet.cancel(purchase.id));
  const ad = wallet.beginAd('moves');
  assert.equal(wallet.beginAd('coins'), null);
  assert.equal(wallet.beginPurchase('bundle'), null);
  assert.equal(wallet.confirmPurchase(ad.id), null);
  assert.equal(wallet.pending, ad);
});

test('Ad countdown needs positive finite deltas and cannot claim early', () => {
  const wallet = new Wallet();
  assert.equal(wallet.beginAd('other'), null);
  const ticket = wallet.beginAd('coins');
  assert.equal(ticket.status, 'watching');
  assert.equal(ticket.elapsedMs, 0);
  assert.equal(wallet.claimAd(ticket.id), null);
  for (const delta of [0, -1, NaN, Infinity, -Infinity, '5000', null, undefined]) {
    assert.equal(wallet.advanceAd(ticket.id, delta), null);
    assert.equal(ticket.elapsedMs, 0);
    assert.equal(ticket.status, 'watching');
  }
  assert.equal(wallet.advanceAd('stale-id', 5000), null);
  assert.equal(wallet.advanceAd(ticket.id, 1200).elapsedMs, 1200);
  assert.equal(wallet.advanceAd(ticket.id, 3799).elapsedMs, 4999);
  assert.equal(wallet.claimAd(ticket.id), null);
  assert.equal(wallet.advanceAd(ticket.id, 1).status, 'ready');
  assert.equal(wallet.advanceAd(ticket.id, Number.MAX_VALUE).elapsedMs, AD_DURATION_MS);
  assert.deepEqual(wallet.claimAd(ticket.id), { coins: 50 });
  assert.deepEqual(wallet.snapshot(), { coins: 300, purchases: 0, adViews: 1 });
  assert.equal(wallet.claimAd(ticket.id), null);
  assert.equal(wallet.advanceAd(ticket.id, 5000), null);
  assert.equal(wallet.pending, null);
});

test('Cancelled ads never pay, even after the countdown completed', () => {
  for (const elapsed of [0, AD_DURATION_MS]) {
    const wallet = new Wallet();
    const ticket = wallet.beginAd('coins');
    if (elapsed) wallet.advanceAd(ticket.id, elapsed);
    assert(wallet.cancel(ticket.id));
    assert.equal(wallet.claimAd(ticket.id), null);
    assert.deepEqual(wallet.snapshot(), { coins: 250, purchases: 0, adViews: 0 });
  }
});

test('A move ad commits only after the game accepts exactly five added moves', () => {
  const wallet = new Wallet();
  const ticket = wallet.beginAd('moves');
  let granted = 0;
  assert.equal(wallet.claimAd(ticket.id, () => { granted++; return true; }), null);
  assert.equal(granted, 0, 'An early claim must not call the game');
  wallet.advanceAd(ticket.id, AD_DURATION_MS);
  for (const callback of [undefined, () => false, () => undefined, () => 1,
    () => { throw new Error('Level is not eligible'); }]) {
    assert.equal(wallet.claimAd(ticket.id, callback), null);
    assert.equal(wallet.pending, ticket);
    assert.equal(ticket.status, 'ready');
    assert.equal(wallet.adViews, 0);
    assert.equal(wallet.coins, 250);
  }
  assert.deepEqual(wallet.claimAd(ticket.id, moves => {
    assert.equal(moves, 5);
    granted += moves;
    return true;
  }), { moves: 5 });
  assert.equal(granted, 5);
  assert.equal(wallet.adViews, 1);
  assert.equal(wallet.coins, 250);
  assert.equal(wallet.claimAd(ticket.id, () => { granted += 5; return true; }), null);
  assert.equal(granted, 5);
});

test('Spending validates cost and balance before invoking a game grant', () => {
  const wallet = new Wallet({ coins: 100 });
  let attempts = 0;
  const grant = () => { attempts++; return true; };
  for (const cost of [0, -1, .5, NaN, Infinity, '50', null, undefined,
    Number.MAX_SAFE_INTEGER + 1, 101]) {
    assert.equal(wallet.spend(cost, grant), false);
    assert.equal(wallet.coins, 100);
  }
  assert.equal(attempts, 0);
  assert(wallet.spend(100, grant));
  assert.equal(wallet.coins, 0);
  assert.equal(attempts, 1);
  assert.equal(wallet.spend(1, grant), false);
  assert.equal(attempts, 1);
});

test('Failed or throwing grants never deduct coins', () => {
  const wallet = new Wallet({ coins: 100 });
  for (const callback of [undefined, () => false, () => undefined, () => 'true',
    () => { throw new Error('No active game'); }]) {
    assert.equal(wallet.spend(50, callback), false);
    assert.equal(wallet.coins, 100);
  }
  assert(wallet.spend(50, () => true));
  assert.equal(wallet.coins, 50);
});

test('Nested duplicate clicks cannot spend or claim a reward twice', () => {
  const wallet = new Wallet({ coins: 100 });
  let granted = 0;
  assert(wallet.spend(75, () => {
    granted++;
    assert.equal(wallet.spend(75, () => { granted++; return true; }), false);
    assert.equal(wallet.beginPurchase('pocket'), null);
    return true;
  }));
  assert.equal(granted, 1);
  assert.equal(wallet.coins, 25);
  const ticket = wallet.beginAd('moves');
  wallet.advanceAd(ticket.id, AD_DURATION_MS);
  assert.deepEqual(wallet.claimAd(ticket.id, moves => {
    assert.equal(wallet.claimAd(ticket.id, () => { granted++; return true; }), null);
    assert.equal(wallet.cancel(ticket.id), false);
    granted += moves;
    return true;
  }), { moves: 5 });
  assert.equal(granted, 6);
  assert.equal(wallet.adViews, 1);
});

test('Profile loading sanitizes malformed values and preserves safe zero/maxima', () => {
  for (const data of [null, undefined, false, 'bad', [], {}]) {
    assert.deepEqual(new Wallet(data).snapshot(), { coins: 250, purchases: 0, adViews: 0 });
  }
  for (const invalid of [-1, .5, NaN, Infinity, '500', Number.MAX_SAFE_INTEGER + 1]) {
    assert.deepEqual(new Wallet({ coins: invalid, purchases: invalid, adViews: invalid }).snapshot(),
      { coins: 250, purchases: 0, adViews: 0 });
  }
  assert.deepEqual(new Wallet({ coins: 0, purchases: 0, adViews: 0 }).snapshot(),
    { coins: 0, purchases: 0, adViews: 0 });
  const maximum = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(new Wallet({ coins: maximum, purchases: maximum, adViews: maximum }).snapshot(),
    { coins: maximum, purchases: maximum, adViews: maximum });
});

test('Snapshots copy durable balances and exclude unfinished transactions on reload', () => {
  for (const kind of ['purchase', 'watching-ad', 'ready-ad']) {
    const wallet = new Wallet({ coins: 900, purchases: 2, adViews: 3 });
    if (kind === 'purchase') wallet.beginPurchase('vault');
    else {
      const ticket = wallet.beginAd('coins');
      if (kind === 'ready-ad') wallet.advanceAd(ticket.id, AD_DURATION_MS);
    }
    const saved = wallet.snapshot();
    assert.deepEqual(Object.keys(saved).sort(), ['adViews', 'coins', 'purchases']);
    const reloaded = new Wallet(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(reloaded.snapshot(), { coins: 900, purchases: 2, adViews: 3 });
    assert.equal(reloaded.pending, null);
    saved.coins = 0;
    assert.equal(wallet.coins, 900);
    assert.equal(reloaded.coins, 900);
  }
});

test('Safe-integer overflow rejects purchase and ad commits without partial rewards', () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  for (const data of [{ coins: maximum }, { coins: 250, purchases: maximum }]) {
    const wallet = new Wallet(data);
    const before = wallet.snapshot();
    const ticket = wallet.beginPurchase('pocket');
    assert.equal(wallet.confirmPurchase(ticket.id), null);
    assert.deepEqual(wallet.snapshot(), before);
    assert.equal(wallet.pending, ticket);
  }
  for (const data of [{ coins: maximum }, { coins: 250, adViews: maximum }]) {
    const wallet = new Wallet(data);
    const before = wallet.snapshot();
    const ticket = wallet.beginAd('coins');
    wallet.advanceAd(ticket.id, AD_DURATION_MS);
    assert.equal(wallet.claimAd(ticket.id), null);
    assert.deepEqual(wallet.snapshot(), before);
  }
  const wallet = new Wallet({ adViews: maximum });
  const ticket = wallet.beginAd('moves');
  wallet.advanceAd(ticket.id, AD_DURATION_MS);
  let grants = 0;
  assert.equal(wallet.claimAd(ticket.id, () => { grants++; return true; }), null);
  assert.equal(grants, 0, 'Overflow must be checked before granting game moves');
});

test('Exact safe-integer boundaries commit without rounding or overgranting', () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  const wallet = new Wallet({ coins: maximum - 500, purchases: maximum - 1 });
  const purchase = wallet.beginPurchase('pocket');
  assert.deepEqual(wallet.confirmPurchase(purchase.id), { coins: 500 });
  assert.equal(wallet.coins, maximum);
  assert.equal(wallet.purchases, maximum);
  assert(wallet.spend(maximum, () => true));
  assert.equal(wallet.coins, 0);
  const adWallet = new Wallet({ coins: maximum - 50, adViews: maximum - 1 });
  const ad = adWallet.beginAd('coins');
  adWallet.advanceAd(ad.id, AD_DURATION_MS);
  assert.deepEqual(adWallet.claimAd(ad.id), { coins: 50 });
  assert.equal(adWallet.coins, maximum);
  assert.equal(adWallet.adViews, maximum);
});

test('Economy runs in a browser-style scope without DOM, network or CommonJS', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/economy.js'), 'utf8');
  const browserEconomy = vm.runInNewContext(`${source}\nEconomy;`, {});
  const wallet = new browserEconomy.Wallet();
  assert.equal(wallet.coins, 250);
  const ticket = wallet.beginAd('coins');
  wallet.advanceAd(ticket.id, browserEconomy.AD_DURATION_MS);
  assert.equal(wallet.claimAd(ticket.id).coins, 50);
  assert.equal(wallet.coins, 300);
});

test('Arcade credits add coins without counting as a purchase or ad', () => {
  const wallet = new Wallet({coins: 250, purchases: 2, adViews: 3});
  assert.equal(wallet.credit(100), true);
  const expected = {coins: 350, purchases: 2, adViews: 3};
  assert.deepEqual(wallet.snapshot(), expected);
  for (const invalid of [0, -1, 0.5, Number.MAX_SAFE_INTEGER]) {
    assert.equal(wallet.credit(invalid), false);
    assert.deepEqual(wallet.snapshot(), expected);
  }
  assert.equal(wallet.spend(75, () => true), true);
  assert.equal(wallet.coins, 275);
});

console.log(`\n${passed} mock-economy checks passed.`);
