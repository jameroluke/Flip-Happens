'use strict';

// Local-only mock transactions. No payment, advertising SDK or network requests.
const Economy = (() => {
  const PRODUCTS = Object.freeze([
    Object.freeze({ id: 'pocket', title: 'Pocket coins', coins: 500, price: '$0.99' }),
    Object.freeze({ id: 'bundle', title: 'Coin bundle', coins: 1500, price: '$2.99' }),
    Object.freeze({ id: 'vault', title: 'Coin vault', coins: 4000, price: '$4.99' })
  ]);
  const AD_DURATION_MS = 5000;

  const nonnegativeSafeInteger = value => Number.isSafeInteger(value) && value >= 0;
  const positiveSafeInteger = value => Number.isSafeInteger(value) && value > 0;
  const canAdd = (value, amount) => nonnegativeSafeInteger(value) &&
    nonnegativeSafeInteger(amount) && Number.isSafeInteger(value + amount);

  class Wallet {
    constructor(snapshot = {}) {
      const data = snapshot && typeof snapshot === 'object' ? snapshot : {};
      this.coins = nonnegativeSafeInteger(data.coins) ? data.coins : 250;
      this.purchases = nonnegativeSafeInteger(data.purchases) ? data.purchases : 0;
      this.adViews = nonnegativeSafeInteger(data.adViews) ? data.adViews : 0;
      this.pending = null;
      this._serial = 0;
      this._busy = false;
    }

    _nextId() {
      if (!canAdd(this._serial, 1)) return null;
      this._serial++;
      return `transaction-${this._serial}`;
    }

    beginPurchase(productId) {
      if (this._busy || this.pending) return null;
      const product = PRODUCTS.find(item => item.id === productId);
      if (!product) return null;
      const id = this._nextId();
      if (id === null) return null;
      this.pending = { id, type: 'purchase', product, status: 'pending' };
      return this.pending;
    }

    confirmPurchase(id) {
      const ticket = this.pending;
      if (this._busy || !ticket || ticket.id !== id || ticket.type !== 'purchase' ||
        ticket.status !== 'pending' || !canAdd(this.coins, ticket.product.coins) ||
        !canAdd(this.purchases, 1)) return null;
      this.coins += ticket.product.coins;
      this.purchases++;
      ticket.status = 'completed';
      this.pending = null;
      return { coins: ticket.product.coins };
    }

    beginAd(kind) {
      if (this._busy || this.pending || !['coins', 'moves'].includes(kind)) return null;
      const id = this._nextId();
      if (id === null) return null;
      this.pending = { id, type: 'ad', kind, elapsedMs: 0, status: 'watching' };
      return this.pending;
    }

    advanceAd(id, ms) {
      const ticket = this.pending;
      if (this._busy || !ticket || ticket.id !== id || ticket.type !== 'ad' ||
        !Number.isFinite(ms) || ms <= 0) return null;
      ticket.elapsedMs = Math.min(AD_DURATION_MS, ticket.elapsedMs + ms);
      ticket.status = ticket.elapsedMs >= AD_DURATION_MS ? 'ready' : 'watching';
      return ticket;
    }

    claimAd(id, grantMovesCallback) {
      const ticket = this.pending;
      if (this._busy || !ticket || ticket.id !== id || ticket.type !== 'ad' ||
        ticket.status !== 'ready' || !canAdd(this.adViews, 1)) return null;
      let reward;
      if (ticket.kind === 'coins') {
        if (!canAdd(this.coins, 50)) return null;
        reward = { coins: 50 };
      } else if (ticket.kind === 'moves') {
        if (!this._grant(grantMovesCallback, 5)) return null;
        reward = { moves: 5 };
      } else return null;
      if (reward.coins) this.coins += reward.coins;
      this.adViews++;
      ticket.status = 'completed';
      this.pending = null;
      return reward;
    }

    // Lock the wallet during game callbacks so nested clicks cannot claim or
    // spend the same funds while an outer grant is still being checked.
    _grant(callback, amount) {
      if (typeof callback !== 'function' || this._busy) return false;
      this._busy = true;
      try {
        return callback(amount) === true;
      } catch {
        return false;
      } finally {
        this._busy = false;
      }
    }

    spend(cost, grantCallback) {
      if (this._busy || !positiveSafeInteger(cost) || !nonnegativeSafeInteger(this.coins) ||
        cost > this.coins || !this._grant(grantCallback)) return false;
      this.coins -= cost;
      return true;
    }

    credit(amount) {
      if (this._busy || !positiveSafeInteger(amount) || !canAdd(this.coins, amount)) return false;
      this.coins += amount;
      return true;
    }

    cancel(id) {
      if (this._busy || !this.pending || this.pending.id !== id) return false;
      this.pending.status = 'cancelled';
      this.pending = null;
      return true;
    }

    snapshot() {
      return { coins: this.coins, purchases: this.purchases, adViews: this.adViews };
    }
  }

  return { PRODUCTS, AD_DURATION_MS, Wallet };
})();

if (typeof module !== 'undefined') module.exports = Economy;
