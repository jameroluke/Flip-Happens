'use strict';

// Cosmetic arcade restoration spends the player's existing best-rating stars.
// Only completed upgrade count is saved; all balances are derived from ratings.
const Progression = (() => {
  const ROOMS = Object.freeze([
    {
      id: 'lobby', title: 'Lobby', reward: 100,
      upgrades: [
        { title: 'Polish the floor', cost: 1 },
        { title: 'Repaint the walls', cost: 1 },
        { title: 'Light the welcome sign', cost: 2 }
      ]
    },
    {
      id: 'cabinet-row', title: 'Cabinet Row', reward: 150,
      upgrades: [
        { title: 'Refresh the cabinet art', cost: 1 },
        { title: 'Restore the marquee lights', cost: 2 },
        { title: 'Add a neon floor strip', cost: 2 }
      ]
    },
    {
      id: 'prize-counter', title: 'Prize Counter', reward: 200,
      upgrades: [
        { title: 'Refinish the counter', cost: 1 },
        { title: 'Dress the prize display', cost: 2 },
        { title: 'Light the prize wall', cost: 3 }
      ]
    },
    {
      id: 'main-stage', title: 'Main Stage', reward: 300,
      upgrades: [
        { title: 'Set the spotlights', cost: 2 },
        { title: 'Hang the arcade banner', cost: 2 },
        { title: 'Power the main screen', cost: 2 }
      ]
    }
  ].map(room => Object.freeze({
    ...room,
    upgrades: Object.freeze(room.upgrades.map(upgrade => Object.freeze(upgrade)))
  })));

  const UPGRADES = ROOMS.flatMap((room, roomIndex) =>
    room.upgrades.map((upgrade, upgradeIndex) => ({
      roomIndex, upgradeIndex, title: upgrade.title, cost: upgrade.cost
    })));

  function getProgress(stars, snapshot) {
    const earnedStars = Array.isArray(stars) ? stars.slice(0, 8).reduce((sum, rating) =>
      sum + (Number.isInteger(rating) && rating >= 0 && rating <= 3 ? rating : 0), 0) : 0;
    const savedCount = snapshot && typeof snapshot === 'object' ? snapshot.completed : 0;
    const requested = Number.isInteger(savedCount) && savedCount >= 0 ?
      Math.min(savedCount, UPGRADES.length) : 0;

    // A malformed save cannot claim cosmetic upgrades that its ratings never funded.
    let completed = 0, spentStars = 0;
    while (completed < requested && spentStars + UPGRADES[completed].cost <= earnedStars) {
      spentStars += UPGRADES[completed].cost;
      completed++;
    }
    const availableStars = earnedStars - spentStars;
    let offset = 0;
    const rooms = ROOMS.map(room => {
      const start = offset;
      offset += room.upgrades.length;
      return {
        id: room.id, title: room.title, reward: room.reward,
        status: completed >= offset ? 'restored' : completed >= start ? 'current' : 'locked',
        upgrades: room.upgrades.map((upgrade, index) => ({
          title: upgrade.title, cost: upgrade.cost,
          status: start + index < completed ? 'restored' : start + index === completed ? 'next' : 'locked'
        }))
      };
    });
    const nextUpgrade = UPGRADES[completed];
    return {
      earnedStars, spentStars, availableStars, completed,
      totalUpgrades: UPGRADES.length, rooms,
      next: nextUpgrade ? { ...nextUpgrade, affordable: nextUpgrade.cost <= availableStars } : null
    };
  }

  function restoreNext(stars, snapshot, expectedCompleted) {
    const progress = getProgress(stars, snapshot);
    if (!Number.isInteger(expectedCompleted) || expectedCompleted !== progress.completed ||
      !progress.next || !progress.next.affordable) return null;
    const next = progress.next;
    const room = ROOMS[next.roomIndex];
    return {
      snapshot: { completed: progress.completed + 1 },
      coins: next.upgradeIndex === room.upgrades.length - 1 ? room.reward : 0
    };
  }

  return { ROOMS, getProgress, restoreNext };
})();

if (typeof module !== 'undefined') module.exports = Progression;
