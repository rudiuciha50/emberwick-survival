// Deterministic randomness for everything in Emberwick: one mulberry32 stream seeded from
// ?seed= drives terrain, spawn tables, beast wander and particle drift, so a seed always
// rebuilds the same run. Nothing here reads the clock or Math.random.

/** mulberry32: 32-bit state, one multiply-xor round per call, stable across engines. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RandomSource: the game's one PRNG, with the helpers the systems keep reaching for. */
export function createRng(seed) {
  const next = mulberry32((seed >>> 0) || 0x9e3779b9);

  function float(min, max) {
    return min + next() * (max - min);
  }

  function int(min, max) {
    return Math.floor(float(min, max + 1));
  }

  function chance(p) {
    return next() < p;
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  /** A stable 0..1 hash of two integers: terrain noise without touching the stream. */
  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ (seed >>> 0);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /** Smoothed value noise on the hash grid: the base every biome field is built from. */
  function valueNoise(x, y, scale) {
    const sx = x / scale;
    const sy = y / scale;
    const x0 = Math.floor(sx);
    const y0 = Math.floor(sy);
    const fx = sx - x0;
    const fy = sy - y0;
    const ex = fx * fx * (3 - 2 * fx);
    const ey = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0);
    const b = hash2(x0 + 1, y0);
    const c = hash2(x0, y0 + 1);
    const d = hash2(x0 + 1, y0 + 1);
    const top = a + (b - a) * ex;
    const bottom = c + (d - c) * ex;
    return top + (bottom - top) * ey;
  }

  /** Fractal noise: three octaves, which gives the biome borders their ragged edge. */
  function fbm(x, y, scale) {
    return valueNoise(x, y, scale) * 0.58
      + valueNoise(x + 91.7, y - 43.1, scale * 0.47) * 0.28
      + valueNoise(x - 17.3, y + 88.9, scale * 0.19) * 0.14;
  }

  return { seed, float, int, chance, pick, shuffle, hash2, valueNoise, fbm };
}
