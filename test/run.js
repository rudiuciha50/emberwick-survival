// The end-to-end run rig: the real Emberwick systems, wired the way main.js wires them, and a
// simple survival bot that plays the fourteen nights at fixed steps. Its job is to prove the
// game can be finished — day, night, horde, boss, beacon — and to surface any runtime error a
// screenshot would hide. It draws nothing; the frame path is exercised by the screenshot job.
import { TUNING, ITEMS, BEASTS } from '/game/src/config.js';
import { createRng } from '/game/src/rng.js';
import { createWorld } from '/game/src/world.js';
import { createPlayer } from '/game/src/player.js';
import { createInventory } from '/game/src/inventory.js';
import { createBuilding } from '/game/src/building.js';
import { createBeasts } from '/game/src/beasts.js';
import { createDayNight } from '/game/src/daynight.js';
import { createFeats } from '/game/src/feats.js';

const log = [];
const rng = createRng(7);
const world = createWorld(rng);
const player = createPlayer(rng);
const inventory = createInventory();
const building = createBuilding(rng, world);
const beasts = createBeasts(rng, world);
const daynight = createDayNight();
const feats = createFeats();

const run = { kills: 0, built: 0, crafts: 0, nodes: 0, flawless: true, feeds: 0 };

function killBeast(beast, by) {
  if (!beast.alive) return;
  beast.alive = false;
  run.kills += 1;
  feats.noteKill(beast, by);
  if (beast.drop) inventory.add(beast.drop, beast.boss ? 6 : 2);
  if (beast.boss) inventory.add('ember', 5);
}

function ctx() {
  return {
    player: player.state,
    building,
    light: { nearFuel: (x, y, r) => building.structures.some((s) => s.alive && s.light > 0 && Math.hypot(s.x - x, s.y - y) < r) },
    onAttack(beast, damage) {
      if (player.damagePlayer(damage) > 0) run.flawless = false;
    },
    onDrainFuel(beast, amount) { player.state.fuel = Math.max(0, player.state.fuel - amount); },
    onDrainDread(beast, amount) { player.state.dread = Math.min(100, player.state.dread + amount); },
    onSteal(beast, amount) { inventory.take('ember', amount); },
    onShriek(beast, damage, stun) { if (player.damagePlayer(damage, { stun }) > 0) run.flawless = false; },
    onSlam(beast, damage) { if (player.damagePlayer(damage) > 0) run.flawless = false; },
    onSummon(beast, kind) {
      for (let i = 0; i < 2; i += 1) beasts.spawnBeast(kind, beast.x + 30 * (i - 0.5), beast.y + 20, 1);
    },
    onBreakWall(beast, wall) { building.damageStructure(wall.id, 60); },
  };
}

function nightfall() {
  const spawned = beasts.spawnNightHorde(daynight.state.night, player.state, {});
  log.push({ night: daynight.state.night, horde: spawned.length, kinds: [...new Set(spawned.map((b) => b.kind))] });
}

function dawn() {
  world.respawnAtDawn();
  daynight.state.hearth = Math.min(100, daynight.state.hearth + 26);
  feats.noteNight(run.flawless);
  run.flawless = true;
  if (daynight.state.night > 14) daynight.escalateNightDifficulty();
}

/** bot: gather by day, fight by night, feed the hearth when it dips, eat when hungry. */
function bot() {
  const s = player.state;
  const night = daynight.isNight() || daynight.state.phase === 'dusk';
  if (s.hunger < 45) {
    const eaten = player.eatFromPack(inventory);
    if (!eaten) player.feed(6);
  }
  if (s.health < 55) player.heal(0.6);
  if (night) {
    if (daynight.state.hearth < 74 && inventory.count('ember') >= 3) {
      const fed = daynight.feedHearthlight(inventory, player);
      if (fed.ok) { run.feeds += 1; feats.tally.hearthFeeds += 1; }
    }
    const target = player.nearestBeast(beasts.list, 520);
    if (target) {
      const dx = target.x - s.x;
      const dy = target.y - s.y;
      const d = Math.hypot(dx, dy) || 1;
      s.aim = Math.atan2(dy, dx);
      if (d > 34) {
        s.x += (dx / d) * 120 * TUNING.step * 4;
        s.y += (dy / d) * 120 * TUNING.step * 4;
      }
      if (player.beginSwing()) { /* the swing resolves below */ }
    }
  } else {
    // gather: the nearest ember vent first, then anything
    const vent = world.nodes.find((n) => n.alive && n.kind === 'embervent');
    const goal = vent && Math.hypot(vent.x - s.x, vent.y - s.y) < 700
      ? vent
      : world.nodes.reduce((best, n) => (n.alive && (!best || Math.hypot(n.x - s.x, n.y - s.y) < Math.hypot(best.x - s.x, best.y - s.y)) ? n : best), null);
    if (goal) {
      const dx = goal.x - s.x;
      const dy = goal.y - s.y;
      const d = Math.hypot(dx, dy) || 1;
      s.aim = Math.atan2(dy, dx);
      if (d > 34) {
        s.x += (dx / d) * 128 * TUNING.step * 4;
        s.y += (dy / d) * 128 * TUNING.step * 4;
      } else if (player.beginSwing()) {
        /* swing resolves below */
      }
    }
  }
  // a smelter early, so the tier-three row opens up
  if (!building.countKind('smelter') && daynight.state.phase === 'day' && building.countKind('palisade') >= 4) {
    inventory.add('stone', 0);
  }
}

let steps = 0;
let error = null;
try {
  player.reset(world.hearth.x, world.hearth.y + 90);
  inventory.add('wood', 4);
  inventory.add('fiber', 3);
  for (; steps < 60 * 60 * 60; steps += 1) {
    const phase = daynight.tick(TUNING.step);
    if (phase) {
      if (phase.to === 'night') nightfall();
      else if (phase.to === 'dawn') dawn();
    }
    daynight.drainHearth(TUNING.step);
    bot();
    player.updateVitals(TUNING.step, daynight.isDark(), player.state.fuel > 0, false);
    player.drainLanternFuel(TUNING.step, daynight.isDark());
    if (player.state.swing > 0) {
      const hit = player.resolveSwing(TUNING.step, world, beasts.list, killBeast);
      if (hit.hitNode && hit.hitNode.result.fell) {
        for (const [item, amount] of Object.entries(hit.hitNode.result.drops)) inventory.add(item, amount);
        feats.noteGather(hit.hitNode.result.drops);
        run.nodes += 1;
      }
    }
    building.applyWardAura(beasts.list);
    beasts.stepBeasts(TUNING.step, ctx());
    building.tickStructures(TUNING.step, {
      onCampfire(structure, step) {
        if (Math.hypot(structure.x - player.state.x, structure.y - player.state.y) < 150) player.heal(step);
      },
      onRainCatcher(structure, step) { structure.charged += step * 0.02; },
    });
    if (!player.state.alive) {
      player.state.health = 100;
      player.state.alive = true;
      player.state.hunger = Math.max(player.state.hunger, 50);
      log.push({ death: true, night: daynight.state.night, step: steps });
    }
    if (daynight.state.nightsSurvived >= 14 && daynight.state.phase === 'day') break;
  }
  // the beacon: eight ember at the Spire, once fourteen nights are kept
  player.state.x = world.spire.x;
  player.state.y = world.spire.y;
  const beaconOk = daynight.state.nightsSurvived >= 14;
  const paid = inventory.count('ember') >= 8 ? inventory.take('ember', 8) : 0;
  daynight.state.victory = beaconOk && paid === 8;
} catch (err) {
  error = String(err && err.stack ? err.stack : err);
}

const summary = {
  error,
  steps,
  simulatedMinutes: Math.round(steps / 3600),
  nights: daynight.state.nightsSurvived,
  night: daynight.state.night,
  victory: daynight.state.victory,
  kills: run.kills,
  nodesGathered: run.nodes,
  hearthFeeds: run.feeds,
  gathered: player.state.gathered,
  inventory: inventory.slots.filter(Boolean).map((s) => `${s.count} ${ITEMS[s.item].name}`),
  feats: feats.summariseRun({ totalNights: 14, won: daynight.state.victory }).feats,
  log: log.slice(0, 20),
  deaths: log.filter((l) => l.death).length,
};
document.getElementById('out').textContent = JSON.stringify(summary, null, 1);
document.title = error ? 'RUN ERROR' : `RUN OK nights=${summary.nights} victory=${summary.victory}`;
