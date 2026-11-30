// The land itself: a seeded biome field (Cinderwood, Ashen Fen, Glassreach), the resource
// nodes that grow on it with their own hp, the slow puddles of the fen, and the pattern
// textures the renderer blits instead of painting the ground pixel by pixel each frame.

import { TUNING, BIOMES } from './config.js';

/** NODE_KINDS: what each harvestable is, what it drops, and how tough it is. */
export const NODE_KINDS = {
  tree: { item: 'wood', hp: 30, radius: 16, respawn: true, min: 2, max: 4, biome: 'cinderwood', draw: 'tree' },
  fiberbush: { item: 'fiber', hp: 14, radius: 12, respawn: true, min: 2, max: 3, biome: 'any', draw: 'bush' },
  flintoutcrop: { item: 'stone', hp: 36, radius: 14, respawn: true, min: 2, max: 4, biome: 'any', draw: 'rock' },
  embervent: { item: 'ember', hp: 22, radius: 13, respawn: true, min: 1, max: 3, biome: 'ashenfen', draw: 'vent' },
  glassshard: { item: 'glass', hp: 20, radius: 12, respawn: true, min: 1, max: 3, biome: 'glassreach', draw: 'glass' },
  mushroom: { item: 'cap', hp: 8, radius: 9, respawn: true, min: 2, max: 3, biome: 'cinderwood', draw: 'cap' },
  berrybush: { item: 'berry', hp: 10, radius: 10, respawn: true, min: 2, max: 4, biome: 'any', draw: 'berry' },
  resinKnot: { item: 'resin', hp: 18, radius: 11, respawn: true, min: 1, max: 2, biome: 'cinderwood', draw: 'resin' },
};

const NODE_PLAN = [
  { kind: 'tree', count: 130 },
  { kind: 'fiberbush', count: 90 },
  { kind: 'flintoutcrop', count: 60 },
  { kind: 'embervent', count: 34 },
  { kind: 'glassshard', count: 26 },
  { kind: 'mushroom', count: 34 },
  { kind: 'berrybush', count: 40 },
  { kind: 'resinKnot', count: 22 },
];

/** biomeField: three soft regions in the fbm noise, with a fen belt low and a glass shelf high. */
export function biomeAt(rng, x, y) {
  const n = rng.fbm(x, y, 900);
  const shelf = rng.fbm(x + 4000, y - 1200, 1500);
  if (n < 0.44 && shelf < 0.62) return BIOMES.cinderwood;
  if (shelf >= 0.62) return BIOMES.glassreach;
  if (n < 0.6) return BIOMES.ashenfen;
  return BIOMES.cinderwood;
}

export function createWorld(rng) {
  const { worldW, worldH, grid } = TUNING;
  const hearth = { x: worldW * 0.5, y: worldH * 0.56 };
  const spire = { x: worldW * 0.5 - 260, y: worldH * 0.2 };
  let nodes = [];
  let puddles = [];
  let nextId = 1;

  /** scatterNodes: place every node on a jittered grid, refusing the wrong biome and the hearth. */
  function scatterNodes() {
    nodes = [];
    for (const plan of NODE_PLAN) {
      const spec = NODE_KINDS[plan.kind];
      let placed = 0;
      let guard = 0;
      while (placed < plan.count && guard < plan.count * 40) {
        guard += 1;
        const x = rng.float(80, worldW - 80);
        const y = rng.float(80, worldH - 80);
        const biome = biomeAt(rng, x, y);
        if (spec.biome !== 'any' && spec.biome !== biome.id) continue;
        if (Math.hypot(x - hearth.x, y - hearth.y) < 150) continue;
        if (Math.hypot(x - spire.x, y - spire.y) < 90) continue;
        if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 46)) continue;
        nodes.push({
          id: nextId++,
          kind: plan.kind,
          x: Math.round(x / 8) * 8,
          y: Math.round(y / 8) * 8,
          hp: spec.hp,
          maxHp: spec.hp,
          radius: spec.radius,
          alive: true,
          hitFlash: 0,
          sway: rng.float(0, Math.PI * 2),
        });
        placed += 1;
      }
    }
  }

  /** scatterPuddles: the standing water that slows a walker down in the fen. */
  function scatterPuddles() {
    puddles = [];
    for (let i = 0; i < 26; i += 1) {
      const x = rng.float(120, worldW - 120);
      const y = rng.float(120, worldH - 120);
      if (biomeAt(rng, x, y).id !== 'ashenfen') continue;
      puddles.push({ x, y, r: rng.float(46, 96) });
    }
  }

  scatterNodes();
  scatterPuddles();

  function reset() {
    nextId = 1;
    scatterNodes();
    scatterPuddles();
  }

  /** walkSpeedAt: 0.55 standing in fen water, 1 everywhere else. */
  function walkSpeedAt(x, y) {
    for (const p of puddles) {
      if (Math.hypot(p.x - x, p.y - y) < p.r) return 0.58;
    }
    return 1;
  }

  /** nearestNode: the closest live node within `range`, or null. */
  function nearestNode(x, y, range) {
    let best = null;
    let bestD = range;
    for (const node of nodes) {
      if (!node.alive) continue;
      const d = Math.hypot(node.x - x, node.y - y) - node.radius;
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  /** nodesInArc: every live node whose centre falls inside the swing cone. */
  function nodesInArc(x, y, angle, reach, arc) {
    const hits = [];
    for (const node of nodes) {
      if (!node.alive) continue;
      const dx = node.x - x;
      const dy = node.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > reach + node.radius) continue;
      const delta = Math.abs(normaliseAngle(Math.atan2(dy, dx) - angle));
      if (delta <= arc / 2) hits.push(node);
    }
    return hits;
  }

  /** damageNode: take hp off, return the drops and whether it fell. */
  function damageNode(id, amount, multiplier) {
    const node = nodes.find((n) => n.id === id && n.alive);
    if (!node) return { drops: {}, fell: false };
    const spec = NODE_KINDS[node.kind];
    node.hp -= amount;
    node.hitFlash = 0.2;
    if (node.hp > 0) return { drops: {}, fell: false };
    node.alive = false;
    const amountOut = Math.max(spec.min, Math.min(spec.max, Math.round(rng.float(spec.min, spec.max) * (multiplier ?? 1))));
    return { drops: { [spec.item]: amountOut }, fell: true, x: node.x, y: node.y };
  }

  /** respawnAtDawn: the land grows back while you sleep, so a long run is never starved. */
  function respawnAtDawn() {
    for (const node of nodes) {
      if (!node.alive && rng.chance(0.72)) {
        node.alive = true;
        node.hp = node.maxHp;
      } else if (!node.alive && rng.chance(0.3)) {
        node.alive = true;
        node.hp = node.maxHp * 0.5;
      }
    }
  }

  /** spawnRing: a point on a ring around the target, off the map edge, for the night horde. */
  function spawnRing(cx, cy, minR, maxR) {
    for (let tries = 0; tries < 24; tries += 1) {
      const angle = rng.float(0, Math.PI * 2);
      const dist = rng.float(minR, maxR);
      const x = cx + Math.cos(angle) * dist;
      const y = cy + Math.sin(angle) * dist;
      if (x < 40 || y < 40 || x > worldW - 40 || y > worldH - 40) continue;
      return { x, y };
    }
    return { x: cx + minR, y: cy };
  }

  return {
    width: worldW,
    height: worldH,
    grid,
    hearth,
    spire,
    get nodes() {
      return nodes;
    },
    get puddles() {
      return puddles;
    },
    reset,
    biomeAt: (x, y) => biomeAt(rng, x, y),
    walkSpeedAt,
    nearestNode,
    nodesInArc,
    damageNode,
    respawnAtDawn,
    spawnRing,
  };
}

/** normaliseAngle: fold an angle difference into -PI..PI so the cone test is symmetric. */
export function normaliseAngle(a) {
  let angle = a;
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}
