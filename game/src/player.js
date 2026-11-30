// The Wick-Keeper: eight-way movement with stamina, the dodge roll with its i-frames, the
// swing that hits both beasts and nodes, the gather routine, and the four numbers the HUD
// reads: health, hunger, ember fuel and dread. Damage goes through armour and the dodge.

import { TUNING, ITEMS, BEASTS } from './config.js';
import { normaliseAngle } from './world.js';

export function createPlayer(rng) {
  const state = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 0,
    aim: 0,
    health: 100,
    maxHealth: 100,
    hunger: 100,
    stamina: 100,
    fuel: 100,
    dread: 0,
    swing: 0,
    swingCooldown: 0,
    dodge: 0,
    dodgeCooldown: 0,
    invuln: 0,
    stun: 0,
    hurt: 0,
    armour: 0,
    tool: 'hand',
    kills: 0,
    spearKills: 0,
    bowKills: 0,
    trapKills: 0,
    gathered: {},
    walked: 0,
    alive: true,
    hitNodes: new Set(),
    hitBeasts: new Set(),
  };

  /** TOOLS: what a swing does, how far, and how hard it is on the arm. */
  const TOOLS = {
    hand: { damage: 6, reach: 42, arc: 1.4, speed: 1 },
    axe: { damage: 11, reach: 46, arc: 1.3, speed: 1.25, woodBonus: 1.6 },
    spear: { damage: 15, reach: 62, arc: 1.1, speed: 1 },
    sling: { damage: 6, reach: 42, arc: 1.4, speed: 1 },
    bow: { damage: 12, reach: 240, arc: 0.5, speed: 1.2, ranged: true },
    longbow: { damage: 20, reach: 320, arc: 0.4, speed: 1.1, ranged: true },
  };

  function reset(x, y) {
    state.x = x;
    state.y = y;
    state.vx = 0;
    state.vy = 0;
    state.health = 100;
    state.hunger = 100;
    state.stamina = 100;
    state.fuel = 100;
    state.dread = 0;
    state.swing = 0;
    state.swingCooldown = 0;
    state.dodge = 0;
    state.invuln = 0;
    state.stun = 0;
    state.tool = 'hand';
    state.armour = 0;
    state.alive = true;
    state.gathered = {};
    state.kills = 0;
    state.walked = 0;
  }

  function currentTool() {
    return TOOLS[state.tool] ?? TOOLS.hand;
  }

  /** movePlayer: axis-separated steps so a wall stops one direction and sliding still works. */
  function movePlayer(dt, move, sprinting, world, building) {
    const tool = currentTool();
    const terrain = world.walkSpeedAt(state.x, state.y);
    let speed = TUNING.playerSpeed * terrain;
    if (sprinting && state.stamina > 1) {
      speed = TUNING.sprintSpeed * terrain;
      state.stamina = Math.max(0, state.stamina - TUNING.sprintCost * dt);
    } else {
      state.stamina = Math.min(100, state.stamina + 12 * dt);
    }
    if (state.dodge > 0) {
      speed *= 2.7;
      state.dodge = Math.max(0, state.dodge - dt);
    }
    const travelX = move.x * speed * dt;
    const travelY = move.y * speed * dt;
    if (!building.solidAt(state.x + travelX, state.y)) state.x += travelX;
    if (!building.solidAt(state.x, state.y + travelY)) state.y += travelY;
    state.x = Math.max(20, Math.min(world.width - 20, state.x));
    state.y = Math.max(20, Math.min(world.height - 20, state.y));
    if (move.x || move.y) {
      state.facing = Math.atan2(move.y, move.x);
      state.walked += Math.hypot(travelX, travelY);
    }
    void tool;
  }

  /** startDodge: a roll with i-frames, paid for out of stamina. */
  function startDodge() {
    if (state.dodgeCooldown > 0 || state.stamina < TUNING.dodgeCost) return false;
    state.stamina -= TUNING.dodgeCost;
    state.dodge = TUNING.dodgeTime;
    state.dodgeCooldown = TUNING.dodgeCooldown;
    state.invuln = Math.max(state.invuln, TUNING.dodgeTime + 0.06);
    return true;
  }

  /** beginSwing: the 0.45 s arc; what it hits is resolved by resolveSwing over its first frames. */
  function beginSwing() {
    if (state.swingCooldown > 0 || state.stun > 0) return false;
    state.swing = TUNING.swingTime;
    state.swingCooldown = TUNING.swingTime + 0.08 / currentTool().speed;
    state.hitNodes.clear();
    state.hitBeasts.clear();
    return true;
  }

  /**
   * resolveSwing: called each step while the swing runs. Every live node and beast inside the
   * cone takes the tool's damage once, which is why the hit sets live on the state.
   */
  function resolveSwing(dt, world, beasts, onKill) {
    const tool = currentTool();
    state.swing = Math.max(0, state.swing - dt);
    const reach = tool.ranged ? TUNING.swingReach : tool.reach;
    if (tool.ranged) {
      // a bow does not sweep: it picks the closest beast in a narrow lane and shoots it
      let target = null;
      let best = reach;
      for (const beast of beasts) {
        if (!beast.alive) continue;
        const dx = beast.x - state.x;
        const dy = beast.y - state.y;
        const dist = Math.hypot(dx, dy);
        if (dist > best) continue;
        if (Math.abs(normaliseAngle(Math.atan2(dy, dx) - state.aim)) > 0.28) continue;
        best = dist;
        target = beast;
      }
      if (target) {
        target.hp -= tool.damage;
        target.hitFlash = 0.22;
        state.bowKills += 0;
        if (target.hp <= 0) onKill(target, 'bow');
        return { hitBeast: target, hitNode: null };
      }
      return { hitBeast: null, hitNode: null };
    }
    let hitNode = null;
    let hitBeast = null;
    for (const node of world.nodesInArc(state.x, state.y, state.aim, tool.reach, tool.arc)) {
      if (state.hitNodes.has(node.id)) continue;
      state.hitNodes.add(node.id);
      const multiplier = node.kind === 'tree' && state.tool === 'axe' ? tool.woodBonus : 1;
      const result = world.damageNode(node.id, tool.damage, multiplier);
      hitNode = { node, result };
      if (result.fell) recordGather(result.drops);
    }
    for (const beast of beasts) {
      if (!beast.alive || state.hitBeasts.has(beast.id)) continue;
      const dist = Math.hypot(beast.x - state.x, beast.y - state.y);
      if (dist > reach + beast.size) continue;
      if (Math.abs(normaliseAngle(Math.atan2(beast.y - state.y, beast.x - state.x) - state.aim)) > tool.arc / 2) continue;
      state.hitBeasts.add(beast.id);
      beast.hp -= tool.damage;
      beast.hitFlash = 0.22;
      beast.knockX = Math.cos(state.aim) * 90;
      beast.knockY = Math.sin(state.aim) * 90;
      hitBeast = beast;
      if (beast.hp <= 0) {
        if (state.tool === 'spear') state.spearKills += 1;
        onKill(beast, 'swing');
      }
    }
    return { hitBeast, hitNode };
  }

  function recordGather(drops) {
    for (const [item, amount] of Object.entries(drops)) {
      state.gathered[item] = (state.gathered[item] ?? 0) + amount;
    }
  }

  function setTool(tool) {
    state.tool = tool;
  }

  /** damagePlayer: one blow in, after the dodge and the armour plates have had their say. */
  function damagePlayer(amount, opts) {
    if (state.invuln > 0 || !state.alive) return 0;
    const reduced = amount * (1 - state.armour);
    state.health -= reduced;
    state.hurt = 0.35;
    state.invuln = 0.25;
    if (opts && opts.stun) state.stun = Math.max(state.stun, opts.stun);
    if (opts && opts.dread) state.dread = Math.min(100, state.dread + opts.dread);
    if (state.health <= 0) {
      state.health = 0;
      state.alive = false;
    }
    return reduced;
  }

  function heal(amount) {
    state.health = Math.min(state.maxHealth, state.health + amount);
  }

  function feed(amount) {
    state.hunger = Math.min(100, state.hunger + amount);
  }

  /** drainLanternFuel: the night's real cost. The lantern burns only while it is dark. */
  function drainLanternFuel(dt, dark) {
    if (!dark) {
      state.fuel = Math.min(100, state.fuel + 2 * dt);
      return false;
    }
    state.fuel = Math.max(0, state.fuel - TUNING.lanternDrain * dt);
    return state.fuel > 0;
  }

  /** updateVitals: hunger drains faster sprinting, dread climbs in the dark, both end a run. */
  function updateVitals(dt, dark, lit, sprinting) {
    const hungerRate = sprinting ? TUNING.hungerSprintDrain : TUNING.hungerDrain;
    state.hunger = Math.max(0, state.hunger - hungerRate * dt);
    if (state.hunger <= 0) state.health = Math.max(0, state.health - 1.6 * dt);
    else state.health = Math.min(state.maxHealth, state.health + 0.25 * dt);
    if (dark && !lit) {
      state.dread = Math.min(100, state.dread + TUNING.dreadRate * dt);
    } else {
      state.dread = Math.max(0, state.dread - (dark ? 6 : 14) * dt);
    }
    if (state.dread >= 100) state.health = Math.max(0, state.health - TUNING.dreadDamage * dt);
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);
    if (state.stun > 0) state.stun = Math.max(0, state.stun - dt);
    if (state.hurt > 0) state.hurt = Math.max(0, state.hurt - dt);
    if (state.dodgeCooldown > 0) state.dodgeCooldown = Math.max(0, state.dodgeCooldown - dt);
    if (state.swingCooldown > 0) state.swingCooldown = Math.max(0, state.swingCooldown - dt);
    if (state.health <= 0) state.alive = false;
  }

  /** eatFromPack: the hotbar's food slot, the cheapest way to keep the hunger bar alive. */
  function eatFromPack(inventory) {
    for (const item of ['roast', 'berry', 'cap', 'meat']) {
      if (inventory.count(item) > 0) {
        inventory.take(item, 1);
        const gain = item === 'roast' ? 40 : item === 'berry' ? 12 : item === 'cap' ? 16 : 14;
        feed(gain);
        return { item, gain };
      }
    }
    return null;
  }

  /** nearestBeast: what the spear and the aim assist point at. */
  function nearestBeast(beasts, range) {
    let best = null;
    let bestD = range;
    for (const beast of beasts) {
      if (!beast.alive) continue;
      const d = Math.hypot(beast.x - state.x, beast.y - state.y);
      if (d < bestD) {
        bestD = d;
        best = beast;
      }
    }
    return best;
  }

  function beastName(id) {
    return BEASTS[id] ? BEASTS[id].name : id;
  }

  return {
    state,
    reset,
    currentTool,
    movePlayer,
    startDodge,
    beginSwing,
    resolveSwing,
    damagePlayer,
    heal,
    feed,
    drainLanternFuel,
    updateVitals,
    eatFromPack,
    nearestBeast,
    recordGather,
    setTool,
    beastName,
    get x() {
      return state.x;
    },
    get y() {
      return state.y;
    },
    inventoryLabels() {
      return Object.keys(ITEMS);
    },
  };
}
