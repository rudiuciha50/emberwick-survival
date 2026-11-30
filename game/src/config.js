// Every table Emberwick's systems read: the palette, the tuning numbers, the twelve items,
// the twenty-four blueprints, the eleven beasts (nine gloam-beasts and two bosses), the
// thirty feats and the fourteen-night schedule. No logic lives here, only data the other
// modules ask for by id.

export const PALETTE = {
  bone: '#efe6d2',
  ash: '#2a2430',
  indigo: '#1a1730',
  ember: '#ff8a3c',
  emberHot: '#ffd27a',
  grey: '#6b6270',
  fen: '#3e6b63',
  violet: '#7a5ea8',
  rust: '#a3402f',
  ink: '#0d0b14',
};

export const TUNING = {
  step: 1 / 60,
  maxFrame: 0.25,
  worldW: 3360,
  worldH: 2560,
  grid: 40,
  dayLength: 75,
  duskLength: 15,
  nightLength: 70,
  dawnLength: 6,
  playerSpeed: 132,
  sprintSpeed: 208,
  sprintCost: 15,
  dodgeCost: 18,
  dodgeTime: 0.28,
  dodgeCooldown: 0.55,
  swingTime: 0.45,
  swingReach: 46,
  swingArc: 1.5,
  interactRange: 64,
  hungerDrain: 1.2,
  hungerSprintDrain: 2.1,
  lanternDrain: 4,
  maxDread: 100,
  dreadRate: 3.2,
  dreadDamage: 6,
  hearthCost: 3,
  hearthPerNight: 3,
  nights: 14,
  invSlots: 12,
  stackSize: 20,
};

/** ITEMS: what the world hands you and what the blueprints ask for. `stack` is per slot. */
export const ITEMS = {
  wood: { name: 'emberwood', tint: '#8a5a3b', kind: 'material' },
  fiber: { name: 'reed fiber', tint: '#c9b98a', kind: 'material' },
  stone: { name: 'flint stone', tint: '#8d8794', kind: 'material' },
  flint: { name: 'flint shard', tint: '#b9b3c0', kind: 'material' },
  ember: { name: 'ember', tint: '#ff8a3c', kind: 'fuel' },
  glass: { name: 'glass shard', tint: '#7a5ea8', kind: 'material' },
  berry: { name: 'gloam berry', tint: '#c0496b', kind: 'food' },
  cap: { name: 'cinder cap', tint: '#d98a5a', kind: 'food' },
  meat: { name: 'raw meat', tint: '#a3402f', kind: 'food' },
  hide: { name: 'beast hide', tint: '#6b4a3a', kind: 'material' },
  resin: { name: 'pitch resin', tint: '#c08b3e', kind: 'material' },
  roast: { name: 'roast meat', tint: '#e0913f', kind: 'food' },
};

/**
 * BLUEPRINTS: 24, tiered. A tier-3 blueprint needs a smelter standing within benchRange,
 * a tier-1/2 needs nothing but the parts. `place` names the structure it raises.
 */
export const BLUEPRINTS = [
  { id: 'torch', name: 'hand torch', tier: 1, cost: { wood: 1, fiber: 1 }, gives: { torch: 1 }, blurb: 'a low light that keeps the wisps off' },
  { id: 'axe', name: 'flint axe', tier: 1, cost: { wood: 3, stone: 2 }, tool: 'axe', blurb: 'wood comes in twice as fast' },
  { id: 'spear', name: 'ember spear', tier: 1, cost: { wood: 4, fiber: 2, stone: 1 }, tool: 'spear', blurb: '+9 damage on every swing' },
  { id: 'bandage', name: 'fiber bandage', tier: 1, cost: { fiber: 2, cap: 1 }, heal: 30, blurb: 'bind 30 health' },
  { id: 'campfire', name: 'campfire', tier: 1, cost: { wood: 5, stone: 3 }, place: 'campfire', blurb: 'light r150, mends 1 hp/s' },
  { id: 'berrystew', name: 'berry mash', tier: 1, cost: { berry: 3 }, food: 26, blurb: '+26 hunger' },
  { id: 'waterskin', name: 'waterskin', tier: 1, cost: { fiber: 4, hide: 1 }, water: 1, blurb: 'holds a night of water' },
  { id: 'sling', name: 'stone sling', tier: 1, cost: { fiber: 2, stone: 3 }, tool: 'sling', blurb: 'a thrown stone, 6 damage' },
  { id: 'lantern', name: 'ember lantern', tier: 2, cost: { stone: 4, glass: 2, ember: 3 }, tool: 'lantern', blurb: 'burns ember instead of wood' },
  { id: 'bow', name: 'hide bow', tier: 2, cost: { wood: 6, fiber: 3, hide: 2 }, tool: 'bow', blurb: 'ranged, 12 damage' },
  { id: 'arrows', name: 'arrows x8', tier: 2, cost: { wood: 2, flint: 1 }, ammo: 8, blurb: 'eight shafts for the bow' },
  { id: 'cookpot', name: 'cook pot', tier: 2, cost: { stone: 6, wood: 3 }, place: 'cookpot', blurb: 'meat becomes roast, +12 hunger' },
  { id: 'palisade', name: 'palisade wall', tier: 2, cost: { wood: 8, fiber: 2 }, place: 'palisade', blurb: 'hp 120, stops a charge' },
  { id: 'spiketrap', name: 'spike trap', tier: 2, cost: { wood: 6, flint: 4 }, place: 'spiketrap', blurb: '18 damage to whatever steps on it' },
  { id: 'dryingrack', name: 'drying rack', tier: 2, cost: { wood: 5, fiber: 3 }, place: 'dryingrack', blurb: 'meat becomes jerky that keeps' },
  { id: 'bedroll', name: 'bedroll', tier: 2, cost: { fiber: 6, hide: 4 }, place: 'bedroll', blurb: 'skip a night for 2 embers' },
  { id: 'raincatcher', name: 'rain catcher', tier: 2, cost: { wood: 5, fiber: 2 }, place: 'raincatcher', blurb: 'two waterskin fills a night' },
  { id: 'emberbomb', name: 'ember bomb', tier: 3, cost: { glass: 2, ember: 3, resin: 2 }, ammo: 1, blurb: '44 damage in a burst' },
  { id: 'wardtotem', name: 'ward totem', tier: 3, cost: { stone: 6, glass: 4, ember: 2 }, place: 'wardtotem', blurb: 'light r220, beasts flee it' },
  { id: 'smelter', name: 'smelter', tier: 3, cost: { stone: 10, wood: 6, glass: 3 }, place: 'smelter', blurb: 'unlocks tier three' },
  { id: 'beaconcore', name: 'beacon core', tier: 3, cost: { ember: 8, glass: 6, hide: 4 }, place: 'beaconcore', blurb: 'the thing the Spire wants' },
  { id: 'longbow', name: 'longbow', tier: 3, cost: { wood: 8, fiber: 4, hide: 3 }, tool: 'longbow', blurb: 'ranged, 20 damage' },
  { id: 'armour', name: 'armour plates', tier: 3, cost: { hide: 6, stone: 4, fiber: 2 }, armour: 0.34, blurb: 'a third off every blow' },
  { id: 'hearthdrum', name: 'hearth drum', tier: 3, cost: { wood: 6, hide: 3 }, place: 'hearthdrum', blurb: 'the ward lasts one night longer' },
];

/** BEASTS: hp, speed, damage, reach, behaviour and the tint the renderer rims them with. */
export const BEASTS = {
  cinderMoth: {
    id: 'cinderMoth', name: 'cinder-moth', hp: 8, speed: 74, damage: 0, reach: 22, size: 9,
    behaviour: 'flyer', tint: '#ff8a3c', fuelDrain: 6, drop: null, xp: 1,
  },
  mudlurk: {
    id: 'mudlurk', name: 'mudlurk', hp: 22, speed: 96, damage: 10, reach: 26, size: 15,
    behaviour: 'ambush', tint: '#3e6b63', drop: 'meat', xp: 2,
  },
  gloamwolf: {
    id: 'gloamwolf', name: 'gloamwolf', hp: 18, speed: 118, damage: 8, reach: 26, size: 13,
    behaviour: 'pack', tint: '#8d8794', pack: 3, huntRange: 260, drop: 'hide', xp: 2,
  },
  bogWisp: {
    id: 'bogWisp', name: 'bog-wisp', hp: 6, speed: 84, damage: 0, reach: 24, size: 8,
    behaviour: 'dread', tint: '#7a5ea8', dread: 9, drop: null, xp: 1,
  },
  shardCrawler: {
    id: 'shardCrawler', name: 'shard-crawler', hp: 14, speed: 150, damage: 7, reach: 22, size: 11,
    behaviour: 'skitter', tint: '#a58fd0', drop: 'glass', xp: 2,
  },
  rotboar: {
    id: 'rotboar', name: 'rotboar', hp: 46, speed: 62, damage: 20, reach: 30, size: 19,
    behaviour: 'charge', tint: '#a3402f', breaksWalls: true, drop: 'meat', xp: 4,
  },
  nightgale: {
    id: 'nightgale', name: 'nightgale', hp: 12, speed: 58, damage: 14, reach: 250, size: 12,
    behaviour: 'ranged', tint: '#c9b98a', stun: 0.6, drop: 'fiber', xp: 3,
  },
  ashenHound: {
    id: 'ashenHound', name: 'ashen hound', hp: 26, speed: 142, damage: 9, reach: 24, size: 12,
    behaviour: 'pack', tint: '#6b6270', pack: 2, huntRange: 320, drop: 'hide', xp: 3,
  },
  wickThief: {
    id: 'wickThief', name: 'wick-thief', hp: 20, speed: 168, damage: 4, reach: 20, size: 10,
    behaviour: 'thief', tint: '#ffd27a', steal: 2, drop: 'ember', xp: 3,
  },
  hollowStag: {
    id: 'hollowStag', name: 'hollow-stag', hp: 90, speed: 104, damage: 16, reach: 38, size: 24,
    behaviour: 'boss', tint: '#efe6d2', summon: 'bogWisp', boss: true, drop: 'hide', xp: 8,
  },
  emberlessKing: {
    id: 'emberlessKing', name: 'the Emberless King', hp: 320, speed: 66, damage: 21, reach: 54,
    size: 38, behaviour: 'king', tint: '#a3402f', boss: true, slam: true, drain: true, drop: 'ember', xp: 25,
  },
};

export const BOSS_IDS = ['hollowStag', 'emberlessKing'];

/**
 * NIGHT_SCHEDULE: fourteen nights. Each row says the horde by beast id and a multiplier the
 * spawner applies to hp and count. Night 7 is the stag, night 14 the King at the Spire.
 */
export const NIGHT_SCHEDULE = [
  { night: 1, horde: ['cinderMoth'], count: 3, hpScale: 1, note: 'moths only: they drink the lantern' },
  { night: 2, horde: ['gloamwolf'], count: 4, hpScale: 1, note: 'a pack circles the fire' },
  { night: 3, horde: ['gloamwolf', 'shardCrawler'], count: 6, hpScale: 1.05, note: 'crawlers come off the glass' },
  { night: 4, horde: ['gloamwolf', 'mudlurk'], count: 7, hpScale: 1.1, note: 'lurks rise out of the fen' },
  { night: 5, horde: ['gloamwolf', 'nightgale'], count: 8, hpScale: 1.15, note: 'the gale shrieks from range' },
  { night: 6, horde: ['rotboar', 'gloamwolf'], count: 9, hpScale: 1.2, note: 'boars break the palisade' },
  { night: 7, horde: ['hollowStag', 'mudlurk'], count: 7, hpScale: 1.25, note: 'the hollow-stag walks' },
  { night: 8, horde: ['gloamwolf', 'ashenHound'], count: 11, hpScale: 1.32, note: 'hounds run with the wolves' },
  { night: 9, horde: ['shardCrawler', 'wickThief'], count: 12, hpScale: 1.4, note: 'thieves go for your embers' },
  { night: 10, horde: ['rotboar', 'nightgale'], count: 13, hpScale: 1.5, note: 'boars and shrieks together' },
  { night: 11, horde: ['mudlurk', 'ashenHound'], count: 15, hpScale: 1.6, note: 'the fen empties out' },
  { night: 12, horde: ['nightgale', 'shardCrawler'], count: 17, hpScale: 1.7, note: 'the sky fills with glass' },
  { night: 13, horde: ['gloamwolf', 'rotboar', 'nightgale'], count: 19, hpScale: 1.85, note: 'the last ordinary night' },
  { night: 14, horde: ['emberlessKing', 'ashenHound'], count: 9, hpScale: 2, note: 'the Emberless King at the Spire' },
];

/** FEATS: thirty, each a predicate over the run's tally, listed on the end screen. */
export const FEATS = [
  { id: 'firstBlood', name: 'First blood', when: (s) => s.kills >= 1 },
  { id: 'woodcutter', name: 'Woodcutter', when: (s) => s.gathered.wood >= 50 },
  { id: 'stonemason', name: 'Stonemason', when: (s) => s.gathered.stone >= 40 },
  { id: 'emberkeeper', name: 'Emberkeeper', when: (s) => s.gathered.ember >= 20 },
  { id: 'glasswalker', name: 'Glasswalker', when: (s) => s.gathered.glass >= 12 },
  { id: 'builder', name: 'Wick-builder', when: (s) => s.built >= 10 },
  { id: 'wallwright', name: 'Wallwright', when: (s) => s.wallsBuilt >= 10 },
  { id: 'craftsman', name: 'Craftsman', when: (s) => s.crafts >= 12 },
  { id: 'nightThree', name: 'Three nights', when: (s) => s.nightsSurvived >= 3 },
  { id: 'nightSeven', name: 'A week of dark', when: (s) => s.nightsSurvived >= 7 },
  { id: 'nightFourteen', name: 'Fourteen nights', when: (s) => s.nightsSurvived >= 14 },
  { id: 'boarSlayer', name: 'Boar-spear', when: (s) => s.killKinds.rotboar >= 1 && s.spearKills >= 1 },
  { id: 'stagSlayer', name: 'Stagfall', when: (s) => s.killKinds.hollowStag >= 1 },
  { id: 'kingSlayer', name: 'The King is ember', when: (s) => s.killKinds.emberlessKing >= 1 },
  { id: 'noDamageNight', name: 'Unbroken night', when: (s) => s.flawlessNights >= 1 },
  { id: 'starving', name: 'Down to the rind', when: (s) => s.lowestHunger < 10 && s.nightsSurvived >= 1 },
  { id: 'wellFed', name: 'Well fed', when: (s) => s.hungerPeak > 99 },
  { id: 'feeder', name: 'The hearth is fed', when: (s) => s.hearthFeeds >= 1 },
  { id: 'hearthDevout', name: 'Twelve offerings', when: (s) => s.hearthFeeds >= 12 },
  { id: 'lampLighter', name: 'Lamp-lighter', when: (s) => s.lanternLit >= 1 },
  { id: 'harvester', name: 'Harvester', when: (s) => s.nodesCleared >= 25 },
  { id: 'hunter', name: 'Ten hides', when: (s) => s.gathered.hide >= 10 },
  { id: 'cook', name: 'Cook of the wick', when: (s) => s.cooked >= 3 },
  { id: 'trapper', name: 'Trapper', when: (s) => s.trapKills >= 1 },
  { id: 'bowman', name: 'Bowman', when: (s) => s.bowKills >= 3 },
  { id: 'survivor', name: 'Survivor', when: (s) => s.distanceTravelled > 6000 },
  { id: 'codex', name: 'Codex-reader', when: (s) => s.blueprintsRead >= 12 },
  { id: 'dawn', name: 'Into the dawn', when: (s) => s.nightsSurvived >= 1 && s.deaths === 0 },
  { id: 'beacon', name: 'The wick relit', when: (s) => s.beaconLit },
  { id: 'endless', name: 'Keep the wick', when: (s) => s.nightsSurvived >= 15 },
];

export const BIOMES = {
  cinderwood: { id: 'cinderwood', name: 'Cinderwood', ground: '#453b36', tint: '#6d4b34', weather: 'ash' },
  ashenfen: { id: 'ashenfen', name: 'Ashen Fen', ground: '#33403d', tint: '#3e6b63', weather: 'rain' },
  glassreach: { id: 'glassreach', name: 'Glassreach', ground: '#3d3450', tint: '#7a5ea8', weather: 'shimmer' },
};

export const FEAT_TOTAL = FEATS.length;
export const BLUEPRINT_TOTAL = BLUEPRINTS.length;
