// The thirty feats: a tally of everything a run has done, a check after each notable event,
// the unlock that remembers what was earned this run, and the summary the end screen reads.
// Feats are the run's verdict, so they are checked on every event rather than once a second.

import { FEATS } from './config.js';

export function createFeats() {
  const earned = new Set();
  const order = [];
  const tally = {
    kills: 0,
    killKinds: {},
    gathered: {},
    built: 0,
    wallsBuilt: 0,
    crafts: 0,
    nightsSurvived: 0,
    flawlessNights: 0,
    lowestHunger: 100,
    hungerPeak: 0,
    hearthFeeds: 0,
    lanternLit: 0,
    nodesCleared: 0,
    cooked: 0,
    trapKills: 0,
    bowKills: 0,
    spearKills: 0,
    distanceTravelled: 0,
    blueprintsRead: 0,
    deaths: 0,
    beaconLit: false,
  };

  function reset() {
    earned.clear();
    order.length = 0;
    tally.kills = 0;
    tally.killKinds = {};
    tally.gathered = {};
    tally.built = 0;
    tally.wallsBuilt = 0;
    tally.crafts = 0;
    tally.nightsSurvived = 0;
    tally.flawlessNights = 0;
    tally.lowestHunger = 100;
    tally.hungerPeak = 0;
    tally.hearthFeeds = 0;
    tally.lanternLit = 0;
    tally.nodesCleared = 0;
    tally.cooked = 0;
    tally.trapKills = 0;
    tally.bowKills = 0;
    tally.spearKills = 0;
    tally.distanceTravelled = 0;
    tally.blueprintsRead = 0;
    tally.deaths = 0;
    tally.beaconLit = false;
  }

  /** unlockFeat: check every feat the tally now satisfies and return the names just earned. */
  function unlockFeat(onEarned) {
    const fresh = [];
    for (const feat of FEATS) {
      if (earned.has(feat.id)) continue;
      let ok = false;
      try {
        ok = Boolean(feat.when(tally));
      } catch {
        ok = false;
      }
      if (!ok) continue;
      earned.add(feat.id);
      order.push(feat.id);
      fresh.push(feat.name);
    }
    if (fresh.length > 0 && onEarned) onEarned(fresh);
    return fresh;
  }

  /** noteKill: one beast down, by whatever weapon, counted both ways. */
  function noteKill(beast, by) {
    tally.kills += 1;
    tally.killKinds[beast.kind] = (tally.killKinds[beast.kind] ?? 0) + 1;
    if (by === 'bow') tally.bowKills += 1;
    if (by === 'trap') tally.trapKills += 1;
    if (by === 'spear') tally.spearKills += 1;
    return unlockFeat();
  }

  function noteGather(drops) {
    for (const [item, amount] of Object.entries(drops)) {
      tally.gathered[item] = (tally.gathered[item] ?? 0) + amount;
      if (item === 'ember' && amount > 0) tally.lanternLit = Math.max(tally.lanternLit, 1);
    }
  }

  function noteBuilt(kind) {
    tally.built += 1;
    if (kind === 'palisade') tally.wallsBuilt += 1;
  }

  /** noteNight: the dawn check, where a flawless night is decided. */
  function noteNight(flawless) {
    tally.nightsSurvived += 1;
    if (flawless) tally.flawlessNights += 1;
  }

  function noteVitals(player) {
    if (player.hunger < tally.lowestHunger) tally.lowestHunger = player.hunger;
    if (player.hunger > tally.hungerPeak) tally.hungerPeak = player.hunger;
  }

  /**
   * summariseRun: the end screen's record, with all thirty feats named and marked earned or
   * not so the loss screen still shows a player the ladder they were climbing.
   */
  function summariseRun(extra) {
    unlockFeat();
    const featList = FEATS.map((feat) => ({ id: feat.id, name: feat.name, earned: earned.has(feat.id) }));
    return {
      nightsSurvived: tally.nightsSurvived,
      totalNights: extra && extra.totalNights ? extra.totalNights : 14,
      kills: tally.kills,
      killKinds: { ...tally.killKinds },
      gathered: { ...tally.gathered },
      built: tally.built,
      wallsBuilt: tally.wallsBuilt,
      crafts: tally.crafts,
      hearthFeeds: tally.hearthFeeds,
      flawlessNights: tally.flawlessNights,
      lowestHunger: Math.round(tally.lowestHunger),
      nodesCleared: tally.nodesCleared,
      cooked: tally.cooked,
      distanceTravelled: tally.distanceTravelled,
      blueprintsRead: tally.blueprintsRead,
      beaconLit: tally.beaconLit,
      feats: order.slice(),
      featList,
      featTotal: FEATS.length,
      won: Boolean(extra && extra.won),
    };
  }

  return {
    tally,
    earned,
    reset,
    unlockFeat,
    noteKill,
    noteGather,
    noteBuilt,
    noteNight,
    noteVitals,
    summariseRun,
    get count() {
      return earned.size;
    },
  };
}
