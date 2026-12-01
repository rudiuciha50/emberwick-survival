// Drives the real page (index.html, not a copy) through the handful of paths the fixed-step
// probe cannot reach: the title-to-run switch, crafting from the codex, placement by
// right-click, feeding the hearth, the Spire's victory, and both end screens drawing.
const frame = document.getElementById('frame');
const out = document.getElementById('out');
const results = [];
const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail: detail ?? null });

function waitFor(predicate, timeout) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const tick = () => {
      try {
        if (predicate()) return resolve(true);
      } catch (err) {
        return reject(err);
      }
      if (performance.now() - started > (timeout ?? 20000)) return reject(new Error('timeout'));
      setTimeout(tick, 16);
    };
    tick();
  });
}

async function main() {
  await waitFor(() => frame.contentWindow && frame.contentWindow.emberwick);
  const win = frame.contentWindow;
  const app = win.emberwick;
  check('page booted with the app exposed', Boolean(app && app.player));

  // title -> play, through the same keys a player presses
  app.input.press('Enter');
  app.handleActions(app.input.snapshot());
  check('Enter starts a run', app.run.screen === 'play', app.run.screen);

  // a few real frames run without throwing
  let frames = 0;
  await new Promise((resolve) => {
    const tick = () => {
      frames += 1;
      if (frames > 8) return resolve();
      setTimeout(tick, 40);
    };
    setTimeout(tick, 40);
  });
  check('the loop keeps running', frames > 8 && win.emberwick.run.screen === 'play', [frames, win.emberwick.run.screen]);

  // crafting: give parts, craft a palisade from the codex, then place it
  app.inventory.clear();
  app.inventory.add('wood', 20);
  app.inventory.add('fiber', 8);
  app.inventory.add('stone', 10);
  app.inventory.add('ember', 9);
  const craft = app.craftBlueprintAt('palisade');
  check('codex craft sets a placement', craft.ok === true && app.run.pending === 'palisade', app.run.pending);
  app.input.mouse.x = 640;
  app.input.mouse.y = 400;
  app.placePending();
  check('right-click raises the structure', app.building.structures.length > 0, app.building.structures.length);
  check('placement spends the parts once', app.inventory.count('wood') === 12, app.inventory.count('wood'));
  check('placement counts as one craft', app.run.crafts === 1, app.run.crafts);

  // feeding the hearth at night
  app.daynight.state.phase = 'night';
  app.daynight.state.phaseTime = 3;
  app.daynight.state.hearth = 40;
  app.player.state.x = app.world.hearth.x;
  app.player.state.y = app.world.hearth.y + 30;
  app.interact();
  check('E at the hearth feeds it', app.daynight.state.hearth > 40, Math.round(app.daynight.state.hearth));

  // victory at the Spire after fourteen nights
  app.daynight.state.nightsSurvived = 14;
  app.inventory.add('ember', 12);
  app.player.state.x = app.world.spire.x;
  app.player.state.y = app.world.spire.y + 20;
  app.interact();
  check('the Spire relights the beacon', app.daynight.state.victory === true, app.run.screen);
  check('victory lands on the end screen', app.run.screen === 'end', app.run.screen);

  // both end screens draw without throwing
  let drew = 0;
  try {
    app.draw();
    drew += 1;
    app.daynight.state.victory = false;
    app.draw();
    drew += 1;
  } catch (err) {
    check('the end screens draw', false, String(err));
  }
  check('the end screens draw', drew === 2, drew);

  // death ends the run
  app.run.screen = 'play';
  app.player.state.health = 1;
  app.player.damagePlayer(50);
  app.stepWorld(1 / 60);
  check('zero health ends the run', app.run.screen === 'end', app.run.screen);

  // restart
  app.input.press('KeyR');
  app.handleActions(app.input.snapshot());
  check('R starts a fresh run', app.run.screen === 'play' && app.daynight.state.night === 1, app.daynight.state.night);

  // keep the wick: victory's end screen hands the same run to night fifteen
  app.daynight.state.victory = true;
  app.daynight.state.nightsSurvived = 14;
  app.run.screen = 'end';
  app.input.press('KeyK');
  app.handleActions(app.input.snapshot());
  check('K keeps the wick into endless', app.run.screen === 'play' && app.daynight.state.endless === true && app.daynight.state.night === 15, [app.run.screen, app.daynight.state.endless, app.daynight.state.night]);
  app.run.screen = 'end';
  app.daynight.state.victory = false;

  const failed = results.filter((r) => !r.ok);
  out.textContent = JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 1);
  document.title = failed.length === 0 ? `UI PASS ${results.length}` : `UI FAIL ${failed.map((f) => f.name).join('; ')}`;
}

main().catch((err) => {
  out.textContent = JSON.stringify({ error: String(err && err.stack ? err.stack : err), results }, null, 1);
  document.title = 'UI ERROR';
});
// (kept in one file: the endless hand-off is asserted by the runner below)
