// Boot and the one loop. Input is read every frame; the world advances in fixed 1/60 s steps
// with an accumulator capped at four steps, so a slow frame never teleports a beast through a
// wall. The run's own state lives here: the screen, the tallies the end screen prints, the
// pending blueprint for placement, and the links between a beast's blow and the player's bars.

import { TUNING, BEASTS, ITEMS, BLUEPRINTS, FEATS } from './config.js';
import { createRng } from './rng.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createInput } from './input.js';
import { createInventory } from './inventory.js';
import { createBuilding } from './building.js';
import { createBeasts } from './beasts.js';
import { createDayNight } from './daynight.js';
import { createHud } from './hud.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { createFeats } from './feats.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const SEED = Number.isInteger(seedParam) ? seedParam : 7;
const SHOT = params.get('shot');

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const bootEl = document.getElementById('boot');

const rng = createRng(SEED);
const world = createWorld(rng);
world.seedValue = SEED;
const player = createPlayer(rng);
const inventory = createInventory();
const building = createBuilding(rng, world);
const beasts = createBeasts(rng, world);
const daynight = createDayNight();
const hud = createHud();
const renderer = createRenderer(canvas);
const audio = createAudio();
const feats = createFeats();
const input = createInput(canvas);

/** run: everything the end screen and the HUD's stat plate print, in one place. */
const run = {
  screen: 'title',
  kills: 0,
  gathered: {},
  built: 0,
  crafts: 0,
  nodesCleared: 0,
  hearthFeeds: 0,
  flawless: true,
  pending: null,
  codex: false,
  mapBig: false,
  best: { bestNights: 0, feats: 0, featTotal: FEATS.length },
  weatherTimer: 0,
  nightKills: 0,
};

function readBest() {
  try {
    const nights = Number.parseInt(window.localStorage.getItem('emberwick.bestNights') ?? '0', 10) || 0;
    const featCount = Number.parseInt(window.localStorage.getItem('emberwick.feats') ?? '0', 10) || 0;
    run.best = { bestNights: nights, feats: featCount, featTotal: FEATS.length };
  } catch {
    run.best = { bestNights: 0, feats: 0, featTotal: FEATS.length };
  }
}

function saveBest() {
  try {
    const nights = Math.max(run.best.bestNights, daynight.state.nightsSurvived);
    const earned = Math.max(run.best.feats, feats.count);
    window.localStorage.setItem('emberwick.bestNights', String(nights));
    window.localStorage.setItem('emberwick.feats', String(earned));
  } catch {
    // storage is off in some windows: the best then lasts this visit only
  }
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

/** startRun: a clean slate, the Wick-Keeper at the hearth with a hand and nothing else. */
function startRun() {
  rng.seed;
  player.reset(world.hearth.x, world.hearth.y + 90);
  inventory.clear();
  building.clear();
  beasts.clear();
  daynight.reset();
  feats.reset();
  hud.clearFloats();
  renderer.reset(world);
  renderer.snapCamera(player, world);
  run.kills = 0;
  run.gathered = {};
  run.built = 0;
  run.crafts = 0;
  run.nodesCleared = 0;
  run.hearthFeeds = 0;
  run.flawless = true;
  run.pending = null;
  run.codex = false;
  run.screen = 'play';
  hud.announceBanner('DAY 1', 'gather ember for the Hearthlight before dusk');
  announce('Emberwick. Day one. Gather by day, build by dusk, feed the hearth by night.');
}

/** killBeast: the one place a dead beast pays out, upgrades the tally and drops its loot. */
function killBeast(beast, by) {
  if (!beast.alive) return;
  beast.alive = false;
  run.kills += 1;
  if (daynight.isNight()) run.nightKills += 1;
  const gained = feats.noteKill(beast, by);
  const drops = [];
  if (beast.drop) {
    const amount = beast.boss ? 6 : 1 + (by === 'trap' ? 0 : 1);
    const left = inventory.add(beast.drop, amount);
    if (left < amount) drops.push(`+${amount - left} ${ITEMS[beast.drop].name}`);
    run.gathered[beast.drop] = (run.gathered[beast.drop] ?? 0) + (amount - left);
  }
  if (beast.boss) {
    inventory.add('ember', 5);
    drops.push('+5 ember');
    hud.announceBanner(`${beast.name.toUpperCase()} FALLS`, 'the dark pulls back a little');
  }
  hud.floatingText(`${beast.name} slain`, beast.x, beast.y - 20, '#ffd27a', 13);
  if (drops.length > 0) hud.floatingText(drops.join(' '), beast.x, beast.y - 4, '#efe6d2', 12);
  for (const name of gained) hud.floatingText(`feat: ${name}`, player.state.x, player.state.y - 34, '#7a5ea8', 12);
  audio.hit();
}

/** the beast AI's callbacks: every blow a beast lands comes through here. */
const beastCtx = () => ({
  player: player.state,
  building,
  light: {
    nearFuel: (x, y, range) => building.structures.some((s) => s.alive && s.light > 0 && Math.hypot(s.x - x, s.y - y) < range),
  },
  onAttack(beast, damage) {
    const dealt = player.damagePlayer(damage);
    if (dealt > 0) {
      run.flawless = false;
      renderer.addShake(0.5);
      audio.hurt();
      hud.floatingText(`-${Math.round(dealt)}`, player.state.x, player.state.y - 24, '#a3402f', 16);
    }
  },
  onDrainFuel(beast, amount) {
    player.state.fuel = Math.max(0, player.state.fuel - amount);
    hud.floatingText(`-${amount} fuel`, player.state.x, player.state.y - 20, '#ff8a3c', 12);
    renderer.addShake(0.2);
  },
  onDrainDread(beast, amount) {
    player.state.dread = Math.min(100, player.state.dread + amount);
    hud.floatingText(`+${amount} dread`, player.state.x, player.state.y - 20, '#7a5ea8', 12);
  },
  onSteal(beast, amount) {
    const stolen = inventory.take('ember', amount);
    if (stolen > 0) hud.floatingText(`wick-thief takes ${stolen} ember`, beast.x, beast.y - 16, '#ffd27a', 12);
  },
  onShriek(beast, damage, stun) {
    audio.shriek();
    const dealt = player.damagePlayer(damage, { stun });
    if (dealt > 0) {
      run.flawless = false;
      hud.floatingText('shrieked', player.state.x, player.state.y - 28, '#c9b98a', 13);
    }
  },
  onSlam(beast, damage) {
    renderer.addShake(1.1);
    audio.hit();
    const dealt = player.damagePlayer(damage);
    if (dealt > 0) run.flawless = false;
    hud.floatingText('GROUND SLAM', beast.x, beast.y - 40, '#a3402f', 15);
  },
  onSummon(beast, kind) {
    for (let i = 0; i < 2; i += 1) {
      const minion = beasts.spawnBeast(kind, beast.x + rng.float(-40, 40), beast.y + rng.float(-40, 40), 1);
      if (minion) hud.floatingText('summoned', minion.x, minion.y - 14, '#7a5ea8', 11);
    }
  },
  onBreakWall(beast, wall) {
    building.damageStructure(wall.id, 60);
    renderer.addShake(0.6);
    hud.floatingText('the boar breaks the wall', wall.x, wall.y - 20, '#a3402f', 12);
    void beast;
  },
});

/** nightfall: spawn the horde, name the threat, and turn the drone up. */
function nightfall() {
  const rowNight = daynight.state.night;
  const light = { total: building.totalLight() };
  const spawned = beasts.spawnNightHorde(rowNight, player.state, light);
  const schedule = [...new Set(spawned.map((b) => b.name))].slice(0, 3).join(', ');
  hud.announceNightfall(rowNight, schedule ? `${spawned.length} gloam-beasts: ${schedule}` : 'the dark comes in');
  audio.howl();
  audio.startDrone();
  announce(`Night ${rowNight}. ${spawned.length} beasts. Feed the Hearthlight with E.`);
}

/** dawn: the land grows back, the ward resets a little, and the night is written down. */
function dawn() {
  world.respawnAtDawn();
  daynight.state.hearth = Math.min(100, daynight.state.hearth + 26);
  feats.noteNight(run.flawless);
  if (daynight.state.nightsSurvived >= 14 && !daynight.state.victory) {
    hud.announceBanner('THE SPIRE WAITS', 'fourteen nights kept: take 8 ember to the Beacon Spire');
  } else {
    hud.announceBanner(`DAWN ${daynight.state.night}`, `${daynight.state.nightsSurvived} nights kept — the land grows back`);
  }
  run.flawless = true;
  if (daynight.state.night > 14) daynight.escalateNightDifficulty();
  audio.setDrone(0);
  announce(`Dawn. ${daynight.state.nightsSurvived} nights survived.`);
}

/** victory: the beacon is relit, the run is won, and the endless mode is offered. */
function lightBeacon() {
  daynight.state.victory = true;
  feats.tally.beaconLit = true;
  feats.unlockFeat();
  run.screen = 'end';
  saveBest();
  hud.announceBanner('THE BEACON BURNS', 'the Emberless King is ember, and the wick holds');
  announce('Victory. The beacon burns. Press R to keep the wick.');
}

/** endRun: health at zero. The summary the loss screen prints is built here. */
function endRun() {
  if (run.screen === 'end') return;
  feats.tally.deaths += 1;
  run.screen = 'end';
  saveBest();
  audio.setDrone(0);
  announce('The dark takes you.');
}

/** feedHearth: E at the hearth totem, the core verb of every night. */
function feedHearth() {
  const result = daynight.feedHearthlight(inventory, player);
  if (!result.ok) {
    hud.announceToast(result.why);
    return;
  }
  run.hearthFeeds += 1;
  feats.tally.hearthFeeds += 1;
  const fresh = feats.unlockFeat();
  hud.floatingText(`hearth +${result.gain}`, world.hearth.x, world.hearth.y - 60, '#ffd27a', 16);
  hud.announceToast('the Hearthlight takes the ember');
  if (fresh.length > 0) hud.floatingText(`feat: ${fresh[0]}`, world.hearth.x, world.hearth.y - 84, '#7a5ea8', 12);
  audio.craft();
}

/** craftBlueprintAt: the codex's click handler, with the smelter gate the tier needs. */
function craftBlueprintAt(id) {
  const hasSmelter = building.hasSmelterNear(player.state.x, player.state.y);
  const result = inventory.craftBlueprint(id, { hasSmelter, place: true });
  if (!result.ok) {
    hud.announceToast(result.why);
    return result;
  }
  const blueprint = BLUEPRINTS.find((b) => b.id === id);
  run.crafts += 1;
  feats.tally.crafts += 1;
  if (result.kind === 'tool') {
    player.setTool(result.tool);
    hud.announceToast(`${result.name} in hand`);
    hud.floatingText(result.name, player.state.x, player.state.y - 30, '#ffd27a', 13);
  } else if (result.kind === 'heal') {
    player.heal(result.amount);
    hud.announceToast(`+${result.amount} health`);
  } else if (result.kind === 'food') {
    player.feed(result.amount);
    hud.announceToast(`+${result.amount} hunger`);
  } else if (result.kind === 'armour') {
    player.state.armour = Math.max(player.state.armour, result.amount);
    hud.announceToast('armour plates strapped on');
  } else if (result.kind === 'place' || (blueprint && blueprint.place)) {
    // the codex click only arms the ghost: a structure is crafted where it lands, so the count
    // is made by placePending and not here
    run.crafts -= 1;
    run.pending = id;
    hud.announceToast(`${blueprint.name}: right-click the ground to raise it`);
  } else {
    hud.announceToast(`${result.name} crafted`);
  }
  feats.unlockFeat();
  audio.craft();
  return result;
}

/** placePending: right-click, snapped to the grid, paid for only if the ground accepts it. */
function placePending() {
  if (!run.pending) {
    hud.announceToast('open the codex (C) and pick a structure first');
    return;
  }
  const point = { x: input.mouse.x + renderer.camera.x, y: input.mouse.y + renderer.camera.y };
  const result = inventory.placeBuildable(run.pending, point.x, point.y, building);
  if (!result.ok) {
    hud.announceToast(result.why);
    return;
  }
  const kind = building.structures[building.structures.length - 1].kind;
  run.built += 1;
  run.crafts += 1;
  feats.tally.crafts += 1;
  feats.noteBuilt(kind);
  feats.unlockFeat();
  hud.floatingText(`${result.structure.name} raised`, result.structure.x, result.structure.y - 24, '#ffd27a', 13);
  audio.craft();
}

/** interact: E, which means feed the hearth, skip a night, or light the beacon, by where you stand. */
function interact() {
  const s = player.state;
  if (Math.hypot(s.x - world.hearth.x, s.y - world.hearth.y) < 96) {
    feedHearth();
    return;
  }
  if (Math.hypot(s.x - world.spire.x, s.y - world.spire.y) < 110) {
    if (daynight.state.nightsSurvived >= 14) {
      // the Spire takes eight ember, or a forged beacon core and five: either way, a climb
      if (building.countKind('beaconcore') > 0) {
        if (inventory.take('ember', Math.min(5, inventory.count('ember'))) === 5) lightBeacon();
      } else if (inventory.count('ember') >= 8) {
        inventory.take('ember', 8);
        lightBeacon();
      } else {
        hud.announceToast('the Spire wants 8 ember or a beacon core and 5');
      }
    } else {
      hud.announceToast(`the Spire stays dark until fourteen nights are kept (${daynight.state.nightsSurvived}/14)`);
    }
    return;
  }
  const bedroll = building.structures.find((st) => st.alive && st.kind === 'bedroll' && Math.hypot(st.x - s.x, st.y - s.y) < 50);
  if (bedroll) {
    if (inventory.count('ember') >= 2 && daynight.shortenNight()) {
      inventory.take('ember', 2);
      hud.announceToast('you sleep until near dawn (2 ember)');
      return;
    }
  }
  const pot = building.structures.find((st) => st.alive && st.kind === 'cookpot' && Math.hypot(st.x - s.x, st.y - s.y) < 56);
  if (pot && inventory.count('meat') > 0) {
    inventory.take('meat', 1);
    inventory.add('roast', 1);
    feats.tally.cooked += 1;
    hud.announceToast('meat turns to roast (+12 hunger when eaten)');
    audio.craft();
    return;
  }
  hud.announceToast('nothing here answers to E');
}

/** repairNearest: F, one wood for twenty hp on the closest damaged structure. */
function repairNearest() {
  const damaged = building.structures
    .filter((s) => s.alive && s.hp < s.maxHp)
    .sort((a, b) => Math.hypot(a.x - player.state.x, a.y - player.state.y) - Math.hypot(b.x - player.state.x, b.y - player.state.y))[0];
  if (!damaged) {
    hud.announceToast('nothing within reach needs mending');
    return;
  }
  if (Math.hypot(damaged.x - player.state.x, damaged.y - player.state.y) > 90) {
    hud.announceToast('walk to the structure to mend it');
    return;
  }
  const result = building.repairStructure(damaged.id, inventory);
  hud.announceToast(result.ok ? `mended to ${Math.round(result.hp)} hp` : result.why);
  if (result.ok) audio.craft();
}

/** handleActions: the edges and the holds, read once per frame. */
function handleActions(snap) {
  const keys = snap.keys;
  if (run.screen === 'title') {
    if (keys.has('Enter') || keys.has('NumpadEnter') || snap.attacking) startRun();
    return;
  }
  if (run.screen === 'end') {
    if (keys.has('KeyK') && daynight.state.victory) {
      // "keep the wick": the same run continues into the endless nights
      // the clock goes back to a day; the first endless night comes at its own dusk, as ever
      daynight.beginEndless();
      beasts.clear();
      daynight.escalateNightDifficulty();
      run.screen = 'play';
      hud.announceBanner(`NIGHT ${daynight.state.night}`, 'endless: the wick has to keep itself now');
      announce('Endless. The nights keep coming.');
      return;
    }
    if (keys.has('KeyR') || keys.has('Enter')) startRun();
    return;
  }
  if (keys.has('Escape')) {
    run.screen = run.screen === 'paused' ? 'play' : run.screen === 'play' ? 'paused' : run.screen;
    run.codex = false;
    return;
  }
  if (run.screen !== 'play') return;
  if (keys.has('KeyC') || keys.has('Tab')) {
    run.codex = !run.codex;
    if (run.codex) feats.tally.blueprintsRead = Math.max(feats.tally.blueprintsRead, BLUEPRINTS.length);
  }
  if (run.codex) {
    if (snap.attacking) {
      // a click in the codex picks the blueprint under the cursor
      const picked = codexHit(input.mouse.x, input.mouse.y);
      if (picked) craftBlueprintAt(picked.id);
    }
    return;
  }
  if (keys.has('KeyE')) interact();
  if (keys.has('KeyF')) repairNearest();
  if (keys.has('KeyQ')) {
    const eaten = player.eatFromPack(inventory);
    if (eaten) {
      hud.floatingText(`+${eaten.gain} hunger`, player.state.x, player.state.y - 30, '#ffd27a', 13);
      audio.pickup();
    } else {
      hud.announceToast('nothing to eat in the pack');
    }
  }
  if (keys.has('KeyR') && run.screen === 'play') startRun();
  for (let i = 0; i < 6; i += 1) {
    if (keys.has(`Digit${i + 1}`)) inventory.select(i);
  }
  if (snap.placing) placePending();
}

/** codexHit: which blueprint row a click lands on, mirroring hud.drawCodex's layout. */
function codexHit(mx, my) {
  const tiers = [0, 1, 2];
  for (const tier of tiers) {
    const x = 118 + tier * 356;
    if (mx < x || mx > x + 330) continue;
    const index = Math.floor((my - 180) / 60);
    if (index < 0) continue;
    const inTier = BLUEPRINTS.filter((b) => b.tier === tier + 1);
    if (index < inTier.length) return inTier[index];
  }
  return null;
}

/** stepWorld: one fixed tick of everything that moves. */
function stepWorld(dt) {
  const phase = daynight.tick(dt);
  if (phase) {
    if (phase.to === 'dusk') {
      hud.announceBanner('DUSK', 'night falls soon: build, cook, feed the hearth');
      announce('Dusk. Build while you still can.');
    } else if (phase.to === 'night') {
      nightfall();
    } else if (phase.to === 'dawn') {
      dawn();
    } else if (phase.to === 'day') {
      hud.announceBanner(`DAY ${daynight.state.night}`, 'the land grows back in the light');
    }
  }
  daynight.drainHearth(dt);
  if (daynight.isNight() && daynight.state.hearth <= 0) {
    // an unfed hearth is not a wall: the dark presses in and dread climbs fast
    player.state.dread = Math.min(100, player.state.dread + 2.4 * dt);
  }

  const snap = { move: { x: 0, y: 0 }, sprint: false, attacking: false };
  const live = run.screen === 'play' && !run.codex;
  if (live) {
    snap.move = input.direction();
    snap.sprint = input.isHeld('ShiftLeft') || input.isHeld('ShiftRight');
    snap.attacking = input.mouse.down;
  }
  const aimWorld = {
    x: input.mouse.x + renderer.camera.x - player.state.x,
    y: input.mouse.y + renderer.camera.y - player.state.y,
  };
  player.state.aim = Math.atan2(aimWorld.y, aimWorld.x);
  player.movePlayer(dt, snap.move, snap.sprint, world, building);

  if (live && snap.attacking && player.beginSwing()) {
    audio.swing();
  }
  if (player.state.swing > 0) {
    const hit = player.resolveSwing(dt, world, beasts.list, (beast, by) => killBeast(beast, by));
    if (hit.hitNode) {
      if (hit.hitNode.result.fell) {
        const drops = hit.hitNode.result.drops;
        let left = 0;
        for (const [item, amount] of Object.entries(drops)) left += inventory.add(item, amount);
        run.nodesCleared += 1;
        feats.tally.nodesCleared += 1;
        feats.noteGather(drops);
        for (const [item, amount] of Object.entries(drops)) {
          run.gathered[item] = (run.gathered[item] ?? 0) + amount;
          hud.floatingText(`+${amount} ${ITEMS[item].name}`, hit.hitNode.node.x, hit.hitNode.node.y - 18, '#ffd27a', 14);
        }
        if (left > 0) hud.announceToast('the pack is full');
        audio.pickup();
        feats.unlockFeat();
      } else {
        audio.hit();
      }
    }
    if (hit.hitBeast) {
      audio.hit();
      renderer.addShake(0.16);
    }
  }

  if (live && input.isHeld('Space') && player.startDodge()) {
    audio.swing();
  }

  // the dark, the ward and the beasts
  const dark = daynight.isDark();
  const lit = player.state.fuel > 0;
  player.updateVitals(dt, dark, lit, snap.sprint);
  player.drainLanternFuel(dt, dark);
  building.applyWardAura(beasts.list);
  beasts.stepBeasts(dt, beastCtx());
  building.tickStructures(dt, {
    onCampfire(structure, step) {
      if (Math.hypot(structure.x - player.state.x, structure.y - player.state.y) < 150) {
        player.heal(1 * step);
      }
    },
    onRainCatcher(structure, step) {
      structure.charged += step * 0.02;
      if (structure.charged > 1) {
        structure.charged = 0;
        if (player.state.hunger < 99) player.feed(2);
      }
    },
  });

  // traps: a beast standing on one takes the spike damage once a second
  for (const trap of building.structures) {
    if (!trap.alive || trap.kind !== 'spiketrap' || trap.cooldown > 0) continue;
    for (const beast of beasts.list) {
      if (!beast.alive || beast.boss) continue;
      if (Math.hypot(beast.x - trap.x, beast.y - trap.y) < trap.radius + beast.size) {
        beast.hp -= 18;
        beast.hitFlash = 0.2;
        trap.cooldown = 1;
        hud.floatingText('spiked', beast.x, beast.y - 18, '#b9b3c0', 11);
        if (beast.hp <= 0) killBeast(beast, 'trap');
        break;
      }
    }
  }

  // a walker bumping into a node nudges it awake, which is what the shot 3 gather lays out
  feats.noteVitals(player.state);
  if (player.state.fuel <= 0 && daynight.isNight()) {
    hud.announceToast('the lantern is dry: feed the hearth or eat ember');
  }
  if (!player.state.alive) endRun();
  feats.tally.distanceTravelled = Math.max(feats.tally.distanceTravelled, player.state.walked);
  hud.tick(dt);
  renderer.updateCamera(player, world, dt);
  audio.setDrone(daynight.isNight() ? 2.4 : 0);
}

/** drawHud: every plate, bar and dial, drawn over the world. */
function drawHud() {
  const s = player.state;
  s.carried = inventory.count('ember');
  hud.drawObjective(renderer.ctx, daynight.objectives(s));
  hud.drawDayDial(renderer.ctx, daynight);
  hud.drawHearth(renderer.ctx, daynight);
  hud.drawBars(renderer.ctx, player);
  hud.drawMinimap(renderer.ctx, world, player, beasts.list, building, daynight);
  hud.drawStats(renderer.ctx, {
    kills: run.kills,
    gathered: run.gathered,
    built: run.built,
    crafts: run.crafts,
    feats: [...feats.earned],
  });
  hud.drawHotbar(renderer.ctx, inventory);
  hud.drawBiomePlate(renderer.ctx, world.biomeAt(s.x, s.y), world.biomeAt(s.x, s.y).weather);
  hud.drawBossBar(renderer.ctx, beasts.boss());
  hud.drawFloats(renderer.ctx, renderer.camera);
  hud.drawBanner(renderer.ctx, 0);
  hud.drawToast(renderer.ctx);
  if (run.pending) drawPlacementGhost();
  if (run.codex) hud.drawCodex(renderer.ctx, inventory, building.hasSmelterNear(s.x, s.y));
}

function drawPlacementGhost() {
  const blueprint = BLUEPRINTS.find((b) => b.id === run.pending);
  if (!blueprint) return;
  const cell = building.snapToGrid(input.mouse.x + renderer.camera.x, input.mouse.y + renderer.camera.y);
  const x = cell.x - renderer.camera.x;
  const y = cell.y - renderer.camera.y;
  const ctx = renderer.ctx;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = '#ffd27a';
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(x - 18, y - 18, 36, 36);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255,210,122,0.2)';
  ctx.fillRect(x - 18, y - 18, 36, 36);
  ctx.globalAlpha = 1;
  ctx.font = '10px ui-monospace, monospace';
  ctx.fillStyle = '#ffd27a';
  ctx.fillText(blueprint.name, x - 16, y - 24);
  ctx.restore();
}

function draw() {
  const dt = TUNING.step;
  if (run.screen === 'title') {
    // the words first, then the live HUD: the cover has to show a game being played, not a
    // menu, so the bars, the map and the hotbar stay at full brightness over the veil
    renderer.drawWorld(world, player, building, beasts.list, daynight, dt);
    renderer.drawTitle(world, player, building, beasts.list, daynight, run.best);
    drawHud();
    return;
  }
  renderer.drawWorld(world, player, building, beasts.list, daynight, dt);
  drawHud();
  if (run.screen === 'paused') renderer.drawPaused();
  if (run.screen === 'end') {
    renderer.drawEnd(feats.summariseRun({ totalNights: daynight.state.totalNights, won: daynight.state.victory }), daynight.state.victory);
  }
}

/** frame: the accumulator loop, four steps at most so a stalled tab does not fast-forward. */
let last = 0;
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  const delta = Math.min((now - last) / 1000, TUNING.maxFrame);
  last = now;
  accumulator += delta;
  let steps = 0;
  handleActions(input.snapshot());
  while (accumulator >= TUNING.step && steps < 4) {
    if (run.screen === 'play') stepWorld(TUNING.step);
    accumulator -= TUNING.step;
    steps += 1;
  }
  if (steps === 0) accumulator = Math.min(accumulator, TUNING.step);
  draw();
}

/**
 * fitCanvas: the design space is 1280x800, so the canvas keeps that aspect and letterboxes in
 * any window instead of stretching. The CSS box is set to the scaled size and centred, and
 * input.js maps the mouse through getBoundingClientRect, which then stays exact.
 */
function fitCanvas() {
  const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
  const width = Math.floor(canvas.width * scale);
  const height = Math.floor(canvas.height * scale);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - width) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - height) / 2)}px`;
  canvas.style.right = 'auto';
  canvas.style.bottom = 'auto';
}

/** boot: bake the terrain, set up the title's backdrop, and hand off to the shot or the loop. */
function boot() {
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  readBest();
  renderer.bakeTerrain(world);
  player.reset(world.hearth.x, world.hearth.y + 90);
  renderer.snapCamera(player, world);
  if (bootEl) bootEl.remove();
  // the title's world: a couple of fires and a wandering beast, so the cover is a live game
  inventory.fill({ wood: 6, fiber: 4, stone: 3, ember: 2 });
  const camp = building.raise('campfire', world.hearth.x + 60, world.hearth.y + 70, null);
  if (camp.ok) camp.structure.born = 3;
  const ward = building.raise('wardtotem', world.hearth.x - 70, world.hearth.y + 40, null);
  if (ward.ok) ward.structure.born = 3;
  for (let i = 0; i < 3; i += 1) {
    beasts.spawnBeast('gloamwolf', world.hearth.x + 220 + i * 46, world.hearth.y - 150 + i * 30, 1);
  }
  if (SHOT) {
    stageShot(app, SHOT);
    return;
  }
  requestAnimationFrame(frame);
}

/** app: the facade the shot script drives; every field is the real system, not a copy. */
const app = {
  rng,
  world,
  player,
  inventory,
  building,
  beasts,
  daynight,
  hud,
  renderer,
  audio,
  feats,
  input,
  run,
  stepWorld,
  draw,
  startRun,
  killBeast,
  craftBlueprintAt,
  placePending,
  interact,
  feedHearth,
  nightfall,
  dawn,
  SEED,
  canvas,
  handleActions,
};

canvas.addEventListener('mousedown', () => {
  if (run.screen === 'title') startRun();
  audio.ensure();
});

window.emberwick = app;
boot();
