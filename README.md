# EMBERWICK: 14 nights, 3 biomes, 9 gloam-beasts

[![best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/rudiuciha50/emberwick-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/rudiuciha50/emberwick-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An entry in the [make.fun](https://make.fun) bounty **best-survival-game-20261130-2200**.

> The sun failed. You are the Wick-Keeper of Emberwick: gather by day, craft and build by
> dusk, keep the Hearthlight fed for fourteen nights, then relight the Beacon Spire before the
> Emberless King arrives.

## Run it

The game is plain static files: no build step, no library, no network request. Serve the
`game/` folder and open it in a desktop browser:

```sh
cd game && python3 -m http.server 8095
# then open http://127.0.0.1:8095/index.html
```

`?seed=N` fixes the world (default 7). `?shot=title|dawn|siege|boss|codex|end` stages one of
the scripted deterministic scenes the screenshots come from.

The repository also carries the hand-in program: `node main.ts` (Node 22+ with TypeScript
support) copies `game/` and `screenshots/` into `$MAKEFUN_OUTPUT_DIR` and writes
`dossier.json` there with the vendored `buildDossier`.

**Controls.** WASD walks, Shift sprints, Space rolls (dodge with i-frames), left mouse swings at
beasts and resource nodes, right mouse places the selected structure on the 40-px grid, `E`
feeds the Hearthlight (three ember) — or skips a night on a bedroll, or relights the Spire at
fourteen nights — `F` mends the nearest damaged structure for one wood, `Q` eats, `1`–`6`
pick the hotbar slot, `C`/`Tab` opens the 24-blueprint codex, `Esc` pauses, `R` starts a new run,
and `K` on the victory screen keeps the wick — the endless nights after the fourteenth.

## What is in it

A top-down survival game with a fourteen-night clock.

- **Days, dusk and a clock that does not stop**: 75 s of sun, 15 s of dusk, 70 s of dark, then a
  short dawn — each night longer and hungrier than the last, then endless "keep the wick" after
  the fourteenth.
- **Four vitals that all matter**: health, hunger (drains faster sprinting), ember-lantern fuel
  (4/s at night, nothing by day) and dread (climbs in unlit dark, and at 100 it eats 6 health a
  second while the screen edges crawl).
- **Three biomes under one seed**: Cinderwood (emberwood, resin, caps, ash drifting),
  Ashen Fen (ember vents, standing water that slows you, rain) and Glassreach (glass shard
  clusters, purple shimmer). Eight resource node kinds with their own hp, all regrowing at dawn.
- **24 blueprints in three tiers**: hand tools (axe, spear, sling, bows) through structures
  (campfire, palisade, spike trap, cook pot, drying rack, bedroll, rain catcher) to tier three
  (ember bomb, ward totem, smelter, beacon core, armour plates, hearth drum) which needs a
  smelter standing within 180 px. Structures snap to the grid, have hp, and can be repaired.
- **Nine gloam-beasts and two bosses**, each with its own mind: cinder-moths drink the lantern,
  mudlurks ambush out of the water, gloamwolves hunt in threes at 260 px, bog-wisps eat dread
  and flee light, shard-crawlers run at 150 px/s, rotboars charge and break palisades,
  nightgales shriek from range and stun, wick-thieves steal ember and run, the hollow-stag
  (night 7) summons wisps, and the Emberless King (night 14) slams the ground and drains the
  wick.
- **The Hearthlight**: the ward at the middle of the map burns down every night; three ember
  buys it back. Ward totems make ordinary beasts flee; nothing makes the King flee.
- **30 feats**, a codex, a minimap, a boss bar, an end screen with the whole run laid out, and
  synthesised sound (no audio files). Everything is seeded: one PRNG from `?seed=`, no
  `Math.random` and no clock in the game logic, so a seed and a scripted scene always paint the
  same frame.

## Layout

```
game/index.html        canvas, HUD styles, the module entry
game/src/rng.js        mulberry32 PRNG + seeded value noise (the only randomness)
game/src/config.js     palette, tuning, items, 24 blueprints, 11 beasts, 30 feats, night table
game/src/input.js      keyboard/mouse state, edge events, the scripted-input door
game/src/world.js      biome field, resource nodes, fen water, dawn respawn
game/src/player.js     movement, stamina, dodge, swing, gather, vitals
game/src/inventory.js  twelve slots, stacks of twenty, craft, place
game/src/building.js   structures, durability, auras, repair
game/src/beasts.js     spawn table, nine behaviours, two bosses
game/src/daynight.js   the fourteen-night clock, darkness, the Hearthlight
game/src/hud.js        bars, hotbar, day dial, minimap, banners, codex
game/src/render.js     terrain sheet, silhouettes, lighting, weather, title and end screens
game/src/audio.js      WebAudio synth (swing, hit, howl, shriek, drone)
game/src/feats.js      the thirty feats and the run summary
game/src/shots.js      the scripted deterministic scenes behind ?shot=
game/src/main.js       boot, fixed-step loop, run state
main.ts                the hand-in program (copies game/ + screenshots/, writes dossier.json)
shots.json             the four screenshot scenes
test/                  headless probes: 22 module checks, a fourteen-night bot run, 14 UI paths
take-shots.py          captures shots.json's scenes through headless Chrome and holds the gate
```

MIT. Not affiliated with any other game; every pixel and sound is drawn or synthesised here.
