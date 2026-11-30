// Headless verification of the real Emberwick modules: no shot script, no cheats, just the
// systems driven for simulated minutes. It proves the things a screenshot cannot: that the
// clock reaches night, that the horde spawns and dies, that hunger and fuel move, that the
// Hearthlight can be fed, and that both end screens summarise a run.
import { TUNING } from '/game/src/config.js';
import { createRng } from '/game/src/rng.js';
import { createWorld } from '/game/src/world.js';
import { createPlayer } from '/game/src/player.js';
import { createInventory } from '/game/src/inventory.js';
import { createBuilding } from '/game/src/building.js';
import { createBeasts } from '/game/src/beasts.js';
import { createDayNight } from '/game/src/daynight.js';
import { createFeats } from '/game/src/feats.js';

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail: detail === undefined ? null : detail });
}

const rng = createRng(7);
const world = createWorld(rng);
const player = createPlayer(rng);
const inventory = createInventory();
const building = createBuilding(rng, world);
const beasts = createBeasts(rng, world);
const daynight = createDayNight();
const feats = createFeats();
player.reset(world.hearth.x, world.hearth.y + 90);

check('world nodes generated', world.nodes.length > 250, world.nodes.length);
const biomeIds = new Set();
for (let i = 0; i < 400; i += 1) biomeIds.add(world.biomeAt(i * 8, (i * 13) % world.height).id);
check('all three biomes present', biomeIds.size === 3, [...biomeIds]);

// ---- gather: swing until a tree falls and wood lands in the pack
const tree = world.nodes.find((n) => n.kind === 'tree');
player.state.x = tree.x - 30;
player.state.y = tree.y;
player.state.aim = 0;
let fell = 0;
for (let i = 0; i < 40 && fell === 0; i += 1) {
  // a swing every 36 steps: the cooldown and the swing both run inside updateVitals, as in play
  if (i % 6 === 0) player.beginSwing();
  for (let s = 0; s < 6; s += 1) {
    player.updateVitals(TUNING.step, false, true, false);
    const hit = player.resolveSwing(TUNING.step, world, beasts.list, () => {});
    if (hit.hitNode && hit.hitNode.result.fell) {
      fell += 1;
      for (const [item, amount] of Object.entries(hit.hitNode.result.drops)) inventory.add(item, amount);
    }
  }
}
check('a tree can be felled for wood', fell > 0 && inventory.count('wood') > 0, [fell, inventory.count('wood')]);

// ---- craft: a campfire blueprint, paid from the pack
inventory.clear();
inventory.fill({ wood: 12, stone: 8, fiber: 6, ember: 6, glass: 2, hide: 2, cap: 2, berry: 4 });
const craft = inventory.craftBlueprint('campfire', { hasSmelter: true });
check('craftBlueprint consumes parts', craft.ok === true);
const placed = inventory.placeBuildable('campfire', world.hearth.x + 60, world.hearth.y + 100, building);
check('placeBuildable raises a structure', placed.ok === true, building.structures.length);
const tierGate = inventory.craftBlueprint('wardtotem', { hasSmelter: false });
check('tier three refuses without a smelter', tierGate.ok === false, tierGate.why);

// ---- the clock: run a whole day into the night, watching the phase and the horde
let phases = [];
let nightSpawns = 0;
let killed = 0;
let fuels = [];
let hungers = [];
for (let step = 0; step < 60 * 200; step += 1) {
  const phase = daynight.tick(TUNING.step);
  if (phase) {
    phases.push(phase.to);
    if (phase.to === 'night') {
      nightSpawns += beasts.spawnNightHorde(daynight.state.night, player.state, { total: building.totalLight() }).length;
    }
  }
  daynight.drainHearth(TUNING.step);
  player.state.aim = 0;
  player.updateVitals(TUNING.step, daynight.isDark(), player.state.fuel > 0, false);
  player.drainLanternFuel(TUNING.step, daynight.isDark());
  beasts.stepBeasts(TUNING.step, {
    player: player.state,
    building,
    light: { nearFuel: () => false },
    onAttack(beast, damage) { player.damagePlayer(damage); },
    onDrainFuel(beast, amount) { player.state.fuel = Math.max(0, player.state.fuel - amount); },
    onDrainDread(beast, amount) { player.state.dread = Math.min(100, player.state.dread + amount); },
    onSteal() {},
    onShriek(beast, damage, stun) { player.damagePlayer(damage, { stun }); },
    onSlam(beast, damage) { player.damagePlayer(damage); },
    onSummon() {},
    onBreakWall() {},
  });
  // fight back: swing at whatever is nearest, and heal when nearly dead
  if (step % 20 === 0) {
    const target = player.nearestBeast(beasts.list, 400);
    if (target) {
      player.state.x = target.x - 20;
      player.state.y = target.y;
      player.state.aim = 0;
      player.beginSwing();
      for (let s = 0; s < 12; s += 1) {
        player.resolveSwing(TUNING.step, world, beasts.list, (beast) => { killed += 1; });
      }
    }
  }
  if (player.state.health < 95) player.heal(0.4);
  if (step % 600 === 0) {
    fuels.push(Math.round(player.state.fuel));
    hungers.push(Math.round(player.state.hunger));
  }
}
check('clock reaches night', phases.includes('night'), phases.slice(0, 6));
check('clock reaches dawn', phases.includes('dawn'), phases.slice(0, 8));
check('nightfall spawns a horde', nightSpawns >= 3, nightSpawns);
check('beasts can be killed', killed > 0, killed);
check('lantern fuel drains at night', fuels[0] > fuels[fuels.length - 1], fuels);
check('hunger drains', hungers[0] > hungers[hungers.length - 1], hungers);
check('hearth drains through the night', daynight.state.hearth < 100, Math.round(daynight.state.hearth));

// ---- feed the Hearthlight: three ember for the ward, which only the dark asks for
daynight.state.phase = 'night';
daynight.state.phaseTime = 5;
inventory.clear();
inventory.add('ember', 9);
const before = daynight.state.hearth;
const fed = daynight.feedHearthlight(inventory, player);
check('feedHearthlight takes three ember', fed.ok && inventory.count('ember') === 6, inventory.count('ember'));
check('feedHearthlight raises the ward', daynight.state.hearth > before, [Math.round(before), Math.round(daynight.state.hearth)]);
const broke = daynight.feedHearthlight(inventory, player);
check('feeding twice is allowed with ember', broke.ok === true);

// ---- bosses: the stag summons, the king slams
const stag = beasts.spawnHollowStag(world.hearth.x + 200, world.hearth.y, 1);
check('spawnHollowStag places a boss', stag && stag.boss === true, stag && stag.hp);
const king = beasts.spawnEmberlessKing(world.hearth.x + 300, world.hearth.y - 100, 3);
check('spawnEmberlessKing places the king with an escort', king && king.boss && beasts.list.length > 3, beasts.list.length);
const bossNow = beasts.boss();
check('boss() reports the live boss', bossNow !== null, bossNow && bossNow.name);

// ---- the end screens: loss summary and the victory flag
feats.tally.kills = 12;
feats.tally.gathered = { wood: 40, ember: 12 };
feats.tally.nightsSurvived = 3;
feats.tally.built = 4;
const summary = feats.summariseRun({ totalNights: 14, won: false });
check('summariseRun lists 30 feats', summary.featList.length === 30, summary.featList.length);
check('summariseRun marks earned feats', summary.feats.length > 0, summary.feats);
daynight.state.victory = true;
const won = feats.summariseRun({ totalNights: 14, won: true });
check('victory summary is won', won.won === true);

const failed = results.filter((r) => !r.ok);
document.getElementById('out').textContent = JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 1);
document.title = failed.length === 0 ? `PROBE PASS ${results.length}` : `PROBE FAIL ${failed.map((f) => f.name).join('; ')}`;
