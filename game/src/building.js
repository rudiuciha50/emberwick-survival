// Structures: what stands on the ground, how much it can take, the auras that heal or ward,
// and the repair that costs wood. Every structure snaps to the forty-pixel grid the placement
// ghost draws, so a wall line you lay by hand comes out straight.

import { TUNING } from './config.js';

/** STRUCTURE_SPECS: hp, footprint, light and what the structure does each second. */
export const STRUCTURE_SPECS = {
  campfire: { hp: 40, radius: 18, light: 150, aura: 'heal', colour: '#ff8a3c' },
  palisade: { hp: 120, radius: 16, light: 0, solid: true, colour: '#8a5a3b' },
  spiketrap: { hp: 40, radius: 16, light: 0, aura: 'spike', colour: '#b9b3c0' },
  wardtotem: { hp: 90, radius: 20, light: 220, aura: 'ward', colour: '#7a5ea8' },
  dryingrack: { hp: 30, radius: 18, light: 0, aura: 'dry', colour: '#c9b98a' },
  cookpot: { hp: 30, radius: 16, light: 0, aura: 'cook', colour: '#6b6270' },
  bedroll: { hp: 12, radius: 20, light: 0, aura: 'sleep', colour: '#a3402f' },
  raincatcher: { hp: 24, radius: 16, light: 0, aura: 'water', colour: '#3e6b63' },
  smelter: { hp: 80, radius: 20, light: 90, aura: 'smelt', colour: '#a3402f' },
  hearthdrum: { hp: 50, radius: 16, light: 60, aura: 'drum', colour: '#5c4030' },
  beaconcore: { hp: 200, radius: 26, light: 260, aura: 'beacon', colour: '#ffd27a' },
};

export function createBuilding(rng, world) {
  const structures = [];
  let nextId = 1;
  const { grid } = TUNING;

  /** snapToGrid: the cell centre a structure lands on, so neighbours line up. */
  function snapToGrid(x, y) {
    return {
      x: Math.floor(x / grid) * grid + grid / 2,
      y: Math.floor(y / grid) * grid + grid / 2,
    };
  }

  function at(x, y) {
    return structures.find((s) => s.alive && Math.hypot(s.x - x, s.y - y) < s.radius * 0.8);
  }

  function hasSmelterNear(x, y) {
    return structures.some((s) => s.alive && s.kind === 'smelter' && Math.hypot(s.x - x, s.y - y) < 180);
  }

  /** raise: put one structure down, refusing the hearth floor, the map edge and an occupied cell. */
  function raise(kind, x, y, blueprint) {
    const spec = STRUCTURE_SPECS[kind];
    if (!spec) return { ok: false, why: 'unknown structure' };
    const snapped = snapToGrid(x, y);
    if (snapped.x < 30 || snapped.y < 30 || snapped.x > world.width - 30 || snapped.y > world.height - 30) {
      return { ok: false, why: 'off the edge of the wick' };
    }
    if (Math.hypot(snapped.x - world.hearth.x, snapped.y - world.hearth.y) < 46) {
      return { ok: false, why: 'the hearth wants that ground' };
    }
    if (at(snapped.x, snapped.y)) return { ok: false, why: 'something already stands there' };
    const structure = {
      id: nextId++,
      kind,
      name: blueprint ? blueprint.name : kind,
      x: snapped.x,
      y: snapped.y,
      hp: spec.hp,
      maxHp: spec.hp,
      radius: spec.radius,
      light: spec.light,
      solid: Boolean(spec.solid),
      alive: true,
      cooldown: 0,
      charged: 0,
      born: 0,
    };
    structures.push(structure);
    return { ok: true, structure };
  }

  /** damageStructure: a beast's blow, and the end of the wall when it runs out of hp. */
  function damageStructure(id, amount) {
    const structure = structures.find((s) => s.id === id && s.alive);
    if (!structure) return false;
    structure.hp -= amount;
    structure.hitFlash = 0.25;
    if (structure.hp <= 0) {
      structure.alive = false;
      return true;
    }
    return false;
  }

  /** repairStructure: spend one wood for twenty hp, capped at the structure's own maximum. */
  function repairStructure(id, inventory) {
    const structure = structures.find((s) => s.id === id && s.alive);
    if (!structure) return { ok: false, why: 'nothing to repair there' };
    if (structure.hp >= structure.maxHp) return { ok: false, why: 'it is sound already' };
    if (inventory.count('wood') < 1) return { ok: false, why: 'no emberwood to mend it with' };
    inventory.take('wood', 1);
    structure.hp = Math.min(structure.maxHp, structure.hp + 20);
    return { ok: true, hp: structure.hp };
  }

  /** structuresInRange: everything alive within `range` of a point. */
  function structuresInRange(x, y, range) {
    return structures.filter((s) => s.alive && Math.hypot(s.x - x, s.y - y) <= range);
  }

  /**
   * applyWardAura: the totem's ring. A beast inside it is marked warded and runs for the edge;
   * the boss ignores it, which is what makes the last night a fight instead of a chore.
   */
  function applyWardAura(beasts) {
    let warded = 0;
    for (const beast of beasts) {
      if (!beast.alive || beast.boss) continue;
      beast.warded = false;
      for (const totem of structures) {
        if (!totem.alive || totem.kind !== 'wardtotem') continue;
        if (Math.hypot(totem.x - beast.x, totem.y - beast.y) < totem.light) {
          beast.warded = true;
          warded += 1;
          break;
        }
      }
    }
    return warded;
  }

  /** totalLight: every lit structure, for the renderer's glow pass and the night grade. */
  function totalLight() {
    return structures.reduce((sum, s) => (s.alive ? sum + s.light : sum), 0);
  }

  /** solidAt: does a wall block this step? Used by the player and by charging beasts. */
  function solidAt(x, y) {
    return structures.find((s) => s.alive && s.solid && Math.hypot(s.x - x, s.y - y) < s.radius + 8) || null;
  }

  /** tickStructures: cool the traps down, run the timed auras, and let the fires gutter. */
  function tickStructures(dt, ctx) {
    for (const structure of structures) {
      if (!structure.alive) continue;
      structure.born = Math.min(3, structure.born + dt);
      if (structure.cooldown > 0) structure.cooldown = Math.max(0, structure.cooldown - dt);
      if (structure.hitFlash) structure.hitFlash = Math.max(0, structure.hitFlash - dt);
      if (structure.kind === 'campfire' && ctx.onCampfire) ctx.onCampfire(structure, dt);
      if (structure.kind === 'raincatcher' && ctx.onRainCatcher) ctx.onRainCatcher(structure, dt);
      if (structure.kind === 'hearthdrum' && ctx.onDrum) ctx.onDrum(structure, dt);
    }
    // the dead blow away after a while so the field does not fill with rubble
    for (let i = structures.length - 1; i >= 0; i -= 1) {
      if (!structures[i].alive) structures[i].gone = (structures[i].gone ?? 0) + dt;
      if (structures[i].alive === false && structures[i].gone > 4) structures.splice(i, 1);
    }
  }

  function clear() {
    structures.length = 0;
    nextId = 1;
  }

  function countKind(kind) {
    return structures.filter((s) => s.alive && s.kind === kind).length;
  }

  return {
    get structures() {
      return structures;
    },
    snapToGrid,
    at,
    hasSmelterNear,
    raise,
    damageStructure,
    repairStructure,
    structuresInRange,
    applyWardAura,
    totalLight,
    solidAt,
    tickStructures,
    countKind,
    clear,
  };
}
