// The pack: twelve slots of twenty, the six-slot hotbar on the front of it, the checks a
// blueprint makes against it, and the craft and place routines that spend from it. Placing a
// structure asks building.js to raise it and only pays the blueprint once that succeeds.

import { BLUEPRINTS, ITEMS, TUNING } from './config.js';

export function createInventory() {
  const slots = Array.from({ length: TUNING.invSlots }, () => null);
  let selected = 0;

  /** add: fill matching stacks first, then empty slots; returns how much did not fit. */
  function add(item, amount) {
    if (!(item in ITEMS) || amount <= 0) return amount;
    let left = amount;
    for (const slot of slots) {
      if (left === 0) break;
      if (slot && slot.item === item && slot.count < TUNING.stackSize) {
        const room = TUNING.stackSize - slot.count;
        const moved = Math.min(room, left);
        slot.count += moved;
        left -= moved;
      }
    }
    for (let i = 0; i < slots.length; i += 1) {
      if (left === 0) break;
      if (slots[i] === null) {
        const moved = Math.min(TUNING.stackSize, left);
        slots[i] = { item, count: moved };
        left -= moved;
      }
    }
    return left;
  }

  function count(item) {
    return slots.reduce((sum, slot) => (slot && slot.item === item ? sum + slot.count : sum), 0);
  }

  /** take: remove up to `amount`, returning how much really left the pack. */
  function take(item, amount) {
    let left = amount;
    for (let i = 0; i < slots.length; i += 1) {
      if (left === 0) break;
      const slot = slots[i];
      if (!slot || slot.item !== item) continue;
      const moved = Math.min(slot.count, left);
      slot.count -= moved;
      left -= moved;
      if (slot.count === 0) slots[i] = null;
    }
    return amount - left;
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([item, amount]) => count(item) >= amount);
  }

  /** spend: pay a cost map, or pay nothing and say so. */
  function spend(cost) {
    if (!canAfford(cost)) return false;
    for (const [item, amount] of Object.entries(cost)) take(item, amount);
    return true;
  }

  function selectedItem() {
    const slot = slots[selected];
    return slot ? slot.item : null;
  }

  function cycle(delta) {
    selected = (selected + delta + TUNING.invSlots) % TUNING.invSlots;
    return slots[selected];
  }

  function select(index) {
    if (index >= 0 && index < TUNING.invSlots) selected = index;
  }

  /** craftBlueprint: the gates a blueprint passes to become real (parts, tier bench, station). */
  function craftBlueprint(id, opts) {
    const blueprint = BLUEPRINTS.find((b) => b.id === id);
    if (!blueprint) return { ok: false, why: 'no such blueprint' };
    if (blueprint.tier === 3 && !(opts && opts.hasSmelter)) {
      return { ok: false, why: 'a smelter must stand nearby' };
    }
    if (!canAfford(blueprint.cost)) {
      const missing = Object.entries(blueprint.cost)
        .filter(([item, amount]) => count(item) < amount)
        .map(([item, amount]) => `${amount - count(item)} ${ITEMS[item].name}`)
        .join(', ');
      return { ok: false, why: `short: ${missing}` };
    }
    if (blueprint.place) {
      // a structure is paid for where it lands, by placeBuildable: never charge it twice
      return { ok: true, kind: 'place', name: blueprint.name, blueprint: blueprint.id };
    }
    spend(blueprint.cost);
    if (blueprint.tool) {
      return { ok: true, kind: 'tool', tool: blueprint.tool, name: blueprint.name };
    }
    if (blueprint.gives) {
      for (const [item, amount] of Object.entries(blueprint.gives)) add(item, amount);
      return { ok: true, kind: 'item', name: blueprint.name };
    }
    if (blueprint.heal) return { ok: true, kind: 'heal', amount: blueprint.heal, name: blueprint.name };
    if (blueprint.food) return { ok: true, kind: 'food', amount: blueprint.food, name: blueprint.name };
    if (blueprint.water) return { ok: true, kind: 'water', name: blueprint.name };
    if (blueprint.ammo) return { ok: true, kind: 'ammo', amount: blueprint.ammo, name: blueprint.name };
    if (blueprint.armour) return { ok: true, kind: 'armour', amount: blueprint.armour, name: blueprint.name };
    return { ok: true, kind: 'none', name: blueprint.name };
  }

  /** placeBuildable: ask the builder to raise the blueprint's structure at a snapped cell. */
  function placeBuildable(id, x, y, building) {
    const blueprint = BLUEPRINTS.find((b) => b.id === id);
    if (!blueprint || !blueprint.place) return { ok: false, why: 'not a structure' };
    if (blueprint.tier === 3 && !building.hasSmelterNear(x, y)) {
      return { ok: false, why: 'a smelter must stand nearby' };
    }
    if (!canAfford(blueprint.cost)) return { ok: false, why: 'not enough parts' };
    const raised = building.raise(blueprint.place, x, y, blueprint);
    if (!raised.ok) return raised;
    spend(blueprint.cost);
    return { ok: true, structure: raised.structure };
  }

  return {
    slots,
    add,
    take,
    count,
    canAfford,
    spend,
    selectedItem,
    select,
    cycle,
    craftBlueprint,
    placeBuildable,
    get selected() {
      return selected;
    },
    /** fill: the starting kit the Wick-Keeper wakes up with. */
    fill(starter) {
      for (const [item, amount] of Object.entries(starter)) add(item, amount);
    },
    /** clear: a new run starts with nothing. */
    clear() {
      for (let i = 0; i < slots.length; i += 1) slots[i] = null;
      selected = 0;
    },
  };
}
