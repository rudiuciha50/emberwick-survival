// The four scripted scenes the screenshots are taken from. Each one starts a real run, then
// sets the world up by hand — the same calls the game makes — runs a number of fixed steps
// through the real stepWorld, paints, and only then flips window.__shotReady. Nothing here is
// a mock: a scene you can screenshot is a game you could play from that exact state.

import { TUNING, BLUEPRINTS } from './config.js';

/** fillScene: the common kit every scene hands the Wick-Keeper so the hotbar reads. */
function fillScene(app, kit) {
  app.inventory.clear();
  app.inventory.fill(kit);
}

/** placeRow: lay a palisade wall along one line, snapped, as a player with wood would. */
function placeRow(app, kind, x, y, count, stepX, stepY) {
  let placed = 0;
  for (let i = 0; i < count; i += 1) {
    const result = app.building.raise(kind, x + stepX * i, y + stepY * i, { name: kind });
    if (result.ok) {
      result.structure.born = 3;
      placed += 1;
    }
  }
  return placed;
}

/** advance: run real ticks with a scripted mouse, so the beasts and the ward behave for real. */
function advance(app, steps, aim) {
  if (aim) {
    app.input.mouse.x = aim[0];
    app.input.mouse.y = aim[1];
  }
  for (let i = 0; i < steps; i += 1) {
    app.input.mouse.x = app.player.state.x - app.renderer.camera.x + (aim ? aim[0] - 640 : 20);
    app.input.mouse.y = app.player.state.y - app.renderer.camera.y + (aim ? aim[1] - 400 : 0);
    app.stepWorld(TUNING.step);
  }
}

/**
 * paint: a few frames, then the flag the screenshot job waits for. The frame is also encoded
 * as a JPEG and left in a hidden element, because a 1280x800 PNG of this much texture is over
 * the 256 KiB gate and canvas.toDataURL lets the picture choose its own quality.
 */
function paint(app, frames, quality) {
  let left = frames ?? 3;
  const tick = () => {
    app.draw();
    left -= 1;
    if (left > 0) {
      requestAnimationFrame(tick);
      return;
    }
    const holder = document.getElementById('shotdata');
    if (holder && window.__shotError === undefined) {
      holder.textContent = app.canvas.toDataURL('image/jpeg', quality ?? 0.84);
      holder.dataset.bytes = String(Math.round(holder.textContent.length * 0.75));
    }
    window.__shotReady = true;
  };
  requestAnimationFrame(tick);
}

const SCENES = {
  /** title: the cover. The live world under the words, dusk-dark, fire lit, HUD up. */
  title(app) {
    fillScene(app, { wood: 14, fiber: 9, stone: 7, ember: 5, berry: 6, hide: 2, glass: 2, cap: 3 });
    app.player.reset(app.world.hearth.x + 30, app.world.hearth.y + 120);
    app.daynight.state.night = 4;
    app.daynight.state.phase = 'dusk';
    app.daynight.state.phaseTime = TUNING.duskLength - 2;
    app.player.state.health = 82;
    app.player.state.hunger = 64;
    app.player.state.fuel = 71;
    app.player.state.dread = 22;
    app.player.state.tool = 'spear';
    placeRow(app, 'palisade', app.world.hearth.x + 150, app.world.hearth.y + 60, 4, 40, 0);
    placeRow(app, 'palisade', app.world.hearth.x + 110, app.world.hearth.y - 20, 3, 0, -40);
    const fire = app.building.raise('campfire', app.world.hearth.x - 40, app.world.hearth.y + 96, null);
    if (fire.ok) fire.structure.born = 3;
    const ward = app.building.raise('wardtotem', app.world.hearth.x + 90, app.world.hearth.y + 130, null);
    if (ward.ok) ward.structure.born = 3;
    app.building.raise('cookpot', app.world.hearth.x - 110, app.world.hearth.y + 60, null);
    app.building.raise('dryingrack', app.world.hearth.x - 150, app.world.hearth.y + 110, null);
    app.beasts.spawnBeast('gloamwolf', app.world.hearth.x + 250, app.world.hearth.y - 60, 1);
    app.beasts.spawnBeast('gloamwolf', app.world.hearth.x + 300, app.world.hearth.y + 10, 1);
    app.beasts.spawnBeast('cinderMoth', app.world.hearth.x + 180, app.world.hearth.y - 120, 1);
    app.beasts.spawnBeast('bogWisp', app.world.hearth.x - 200, app.world.hearth.y - 40, 1);
    app.run.kills = 6;
    app.run.gathered = { wood: 34, fiber: 21, stone: 18, ember: 12, glass: 3, hide: 2 };
    app.run.built = 9;
    app.run.crafts = 7;
    app.renderer.snapCamera(app.player, app.world);
    advance(app, 40, [700, 380]);
    app.run.screen = 'title';
    app.hud.announceBanner('DUSK', 'night falls in 2s');
    paint(app, 4);
  },

  /** dawn: daylight, the player mid-gather at a tree with the +wood text in the air. */
  dawn(app) {
    fillScene(app, { wood: 18, fiber: 12, stone: 9, ember: 4, berry: 8, cap: 4, hide: 1 });
    app.daynight.state.night = 3;
    app.daynight.state.phase = 'day';
    app.daynight.state.phaseTime = 22;
    app.daynight.state.hearth = 88;
    app.daynight.state.nightsSurvived = 2;
    app.player.reset(app.world.hearth.x - 420, app.world.hearth.y - 120);
    app.player.state.health = 96;
    app.player.state.hunger = 78;
    app.player.state.fuel = 44;
    app.player.state.stamina = 71;
    app.player.state.tool = 'axe';
    // a tree right in front of the swing, and one more falling
    const tree = app.world.nodes.find((n) => n.kind === 'tree' && n.alive);
    if (tree) {
      tree.x = app.player.state.x + 46;
      tree.y = app.player.state.y - 6;
      tree.hp = 4;
    }
    placeRow(app, 'palisade', app.world.hearth.x - 520, app.world.hearth.y - 40, 5, 40, 0);
    const fire = app.building.raise('campfire', app.world.hearth.x - 540, app.world.hearth.y + 40, null);
    if (fire.ok) fire.structure.born = 3;
    app.building.raise('dryingrack', app.world.hearth.x - 470, app.world.hearth.y + 60, null);
    app.building.raise('spiketrap', app.world.hearth.x - 600, app.world.hearth.y + 20, null);
    app.run.kills = 4;
    app.run.gathered = { wood: 26, fiber: 17, stone: 11, ember: 6, berry: 5 };
    app.run.built = 8;
    app.run.crafts = 5;
    app.renderer.snapCamera(app.player, app.world);
    advance(app, 30, [700, 392]);
    // the swing, and the wood that comes off it
    app.player.beginSwing();
    advance(app, 3, [700, 392]);
    app.hud.floatingText('+3 emberwood', app.player.state.x + 46, app.player.state.y - 24, '#ffd27a', 17);
    app.hud.floatingText('+1 fiber', app.player.state.x - 60, app.player.state.y + 20, '#c9b98a', 13);
    app.hud.announceToast('gathered: axe bites twice as deep');
    app.run.screen = 'play';
    paint(app, 4);
  },

  /** siege: the night the pack hits the wall, fire and ward light, full HUD, bossless. */
  siege(app) {
    fillScene(app, { wood: 9, fiber: 6, stone: 5, ember: 8, hide: 3, glass: 2, meat: 2, roast: 1 });
    app.daynight.state.night = 6;
    app.daynight.state.phase = 'night';
    app.daynight.state.phaseTime = 26;
    app.daynight.state.hearth = 46;
    app.daynight.state.nightsSurvived = 5;
    app.player.reset(app.world.hearth.x + 40, app.world.hearth.y + 60);
    app.player.state.health = 63;
    app.player.state.hunger = 52;
    app.player.state.fuel = 58;
    app.player.state.dread = 41;
    app.player.state.stamina = 66;
    app.player.state.tool = 'spear';
    placeRow(app, 'palisade', app.world.hearth.x + 130, app.world.hearth.y - 60, 5, 0, 40);
    placeRow(app, 'palisade', app.world.hearth.x + 250, app.world.hearth.y - 60, 4, 0, 40);
    const fire = app.building.raise('campfire', app.world.hearth.x - 20, app.world.hearth.y + 90, null);
    if (fire.ok) fire.structure.born = 3;
    const fireB = app.building.raise('campfire', app.world.hearth.x + 180, app.world.hearth.y + 40, null);
    if (fireB.ok) fireB.structure.born = 3;
    const ward = app.building.raise('wardtotem', app.world.hearth.x + 110, app.world.hearth.y + 150, null);
    if (ward.ok) ward.structure.born = 3;
    app.building.raise('spiketrap', app.world.hearth.x + 170, app.world.hearth.y - 20, null);
    app.building.raise('cookpot', app.world.hearth.x - 90, app.world.hearth.y + 140, null);
    // the horde: wolves at the wall, a crawler, a boar, a moth on the lantern
    for (let i = 0; i < 3; i += 1) {
      const wolf = app.beasts.spawnBeast('gloamwolf', app.world.hearth.x + 200 + i * 34, app.world.hearth.y - 10 + i * 26, 1.1);
      if (wolf) wolf.attackCooldown = 0.4 + i * 0.2;
    }
    app.beasts.spawnBeast('shardCrawler', app.world.hearth.x + 300, app.world.hearth.y + 70, 1.1);
    app.beasts.spawnBeast('rotboar', app.world.hearth.x + 330, app.world.hearth.y - 90, 1.2);
    app.beasts.spawnBeast('cinderMoth', app.world.hearth.x + 60, app.world.hearth.y + 20, 1);
    app.beasts.spawnBeast('nightgale', app.world.hearth.x + 380, app.world.hearth.y + 160, 1.1);
    app.run.kills = 11;
    app.run.gathered = { wood: 41, fiber: 24, stone: 22, ember: 15, glass: 4, hide: 5 };
    app.run.built = 12;
    app.run.crafts = 9;
    app.run.hearthFeeds = 4;
    app.renderer.snapCamera(app.player, app.world);
    advance(app, 70, [820, 300]);
    app.player.beginSwing();
    advance(app, 2, [820, 300]);
    app.hud.floatingText('-8', app.player.state.x + 6, app.player.state.y - 30, '#a3402f', 15);
    app.hud.announceNightfall(6, '9 gloam-beasts: the boar breaks the palisade');
    app.run.screen = 'play';
    paint(app, 4);
  },

  /** boss: the Emberless King at the Spire, boss bar up, ward totems doing what they can. */
  boss(app) {
    fillScene(app, { ember: 12, wood: 7, fiber: 5, stone: 4, glass: 3, hide: 4, roast: 2 });
    app.daynight.state.night = 14;
    app.daynight.state.phase = 'night';
    app.daynight.state.phaseTime = 40;
    app.daynight.state.hearth = 31;
    app.daynight.state.nightsSurvived = 13;
    app.player.reset(app.world.spire.x + 30, app.world.spire.y + 150);
    app.player.state.health = 44;
    app.player.state.hunger = 38;
    app.player.state.fuel = 36;
    app.player.state.dread = 62;
    app.player.state.tool = 'longbow';
    const ward = app.building.raise('wardtotem', app.world.spire.x - 90, app.world.spire.y + 120, null);
    if (ward.ok) ward.structure.born = 3;
    const wardB = app.building.raise('wardtotem', app.world.spire.x + 120, app.world.spire.y + 90, null);
    if (wardB.ok) wardB.structure.born = 3;
    const fire = app.building.raise('campfire', app.world.spire.x + 10, app.world.spire.y + 90, null);
    if (fire.ok) fire.structure.born = 3;
    placeRow(app, 'palisade', app.world.spire.x - 60, app.world.spire.y + 40, 3, 40, 0);
    const king = app.beasts.spawnEmberlessKing(app.world.spire.x + 60, app.world.spire.y - 80, 3);
    if (king) {
      king.hp = king.maxHp * 0.62;
      king.attackCooldown = 0.5;
    }
    app.run.kills = 23;
    app.run.gathered = { wood: 52, fiber: 30, stone: 34, ember: 27, glass: 12, hide: 11 };
    app.run.built = 18;
    app.run.crafts = 16;
    app.run.hearthFeeds = 21;
    app.renderer.snapCamera(app.player, app.world);
    advance(app, 60, [640, 250]);
    app.hud.announceBanner('NIGHT 14', 'the Emberless King walks at the Spire');
    app.run.screen = 'play';
    paint(app, 4);
  },

  /** codex: the blueprint sheet open over a dusk frame, all 24 rows legible. */
  codex(app) {
    fillScene(app, { wood: 12, fiber: 8, stone: 6, ember: 3, glass: 2, hide: 1, berry: 4 });
    app.daynight.state.night = 5;
    app.daynight.state.phase = 'dusk';
    app.daynight.state.phaseTime = 8;
    app.player.reset(app.world.hearth.x, app.world.hearth.y + 40);
    app.run.screen = 'play';
    app.run.codex = true;
    app.renderer.snapCamera(app.player, app.world);
    advance(app, 20, [640, 400]);
    app.run.codex = true;
    paint(app, 3);
  },

  /** end: the loss screen with a full run's numbers and all thirty feats. */
  end(app) {
    fillScene(app, { wood: 3, fiber: 2, ember: 1 });
    app.daynight.state.night = 9;
    app.daynight.state.phase = 'night';
    app.daynight.state.nightsSurvived = 8;
    app.player.reset(app.world.hearth.x, app.world.hearth.y + 30);
    app.player.state.health = 0;
    app.player.state.alive = false;
    app.player.state.gathered = { wood: 96, fiber: 61, stone: 44, ember: 33, glass: 14, hide: 17 };
    app.player.state.walked = 7420;
    app.feats.tally.kills = 38;
    app.feats.tally.gathered = { wood: 96, fiber: 61, stone: 44, ember: 33, glass: 14, hide: 17, berry: 22 };
    app.feats.tally.built = 21;
    app.feats.tally.wallsBuilt = 12;
    app.feats.tally.crafts = 19;
    app.feats.tally.nightsSurvived = 8;
    app.feats.tally.flawlessNights = 2;
    app.feats.tally.lowestHunger = 7;
    app.feats.tally.hearthFeeds = 17;
    app.feats.tally.nodesCleared = 41;
    app.feats.tally.killKinds = { gloamwolf: 21, rotboar: 4, shardCrawler: 9, nightgale: 4 };
    app.feats.tally.spearKills = 6;
    app.feats.tally.bowKills = 5;
    app.feats.unlockFeat();
    app.run.kills = 38;
    app.run.screen = 'end';
    app.renderer.snapCamera(app.player, app.world);
    paint(app, 3);
  },
};

/** stageShot: the entry point main.js calls when ?shot= is on the URL. */
export function stageShot(app, name) {
  const scene = SCENES[name] ?? SCENES.title;
  try {
    app.startRun();
    scene(app);
  } catch (err) {
    window.__shotError = String(err && err.stack ? err.stack : err);
    window.__shotReady = true;
    document.title = `SHOT ERROR: ${err && err.message ? err.message : err}`;
    const boot = document.getElementById('status');
    if (boot) boot.textContent = window.__shotError;
  }
}

export const SHOT_NAMES = Object.keys(SCENES);
void BLUEPRINTS;
