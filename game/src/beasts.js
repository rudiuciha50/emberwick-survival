// The gloam-beasts: nine kinds plus two bosses, each with its own way of coming at you.
// SpawnNightHorde reads the schedule, spawns the row's horde on a ring outside the light and
// every beast then runs one of seven minds: flyer, ambush, pack, dread, skitter, charge,
// ranged, thief, boss, king. Damage dealt here is signed by the caller's ctx.

import { BEASTS, NIGHT_SCHEDULE } from './config.js';

export function createBeasts(rng, world) {
  let list = [];
  let nextId = 1;
  let bossRef = null;

  function makeBeast(id, x, y, hpScale, night) {
    const spec = BEASTS[id];
    if (!spec) return null;
    const scale = hpScale ?? 1;
    const beast = {
      id: nextId++,
      kind: id,
      name: spec.name,
      x,
      y,
      homeX: x,
      homeY: y,
      vx: 0,
      vy: 0,
      hp: spec.hp * scale,
      maxHp: spec.hp * scale,
      speed: spec.speed,
      damage: spec.damage,
      reach: spec.reach,
      size: spec.size,
      behaviour: spec.behaviour,
      tint: spec.tint,
      boss: Boolean(spec.boss),
      alive: true,
      hitFlash: 0,
      attackCooldown: rng.float(0.2, 1.4),
      state: 'wander',
      stateTimer: rng.float(1, 3),
      wanderAngle: rng.float(0, Math.PI * 2),
      knockX: 0,
      knockY: 0,
      warded: false,
      night: night ?? 1,
      specialTimer: 0,
      chargeTimer: 0,
      chargeAngle: 0,
      ambushTimer: 0,
      hidden: spec.behaviour === 'ambush',
      drop: spec.drop,
      xp: spec.xp,
    };
    return beast;
  }

  /** spawnNightHorde: the row for this night, plus the extra bodies the difficulty adds. */
  function spawnNightHorde(night, player, light) {
    const row = NIGHT_SCHEDULE.find((r) => r.night === night) ?? escalateNightRow(night);
    const spawned = [];
    const kinds = row.horde;
    const total = row.count;
    for (let i = 0; i < total; i += 1) {
      const kind = i < kinds.length ? kinds[i] : kinds[i % kinds.length];
      const spec = BEASTS[kind];
      if (!spec) continue;
      // bosses come in close and deliberate; the rest arrive beyond the firelight
      const ring = spec.boss ? { min: 300, max: 380 } : { min: 460, max: 720 };
      const point = world.spawnRing(player.x, player.y, ring.min, ring.max);
      const beast = makeBeast(kind, point.x, point.y, row.hpScale, night);
      if (!beast) continue;
      if (spec.pack) {
        for (let p = 0; p < spec.pack; p += 1) {
          const mate = makeBeast(kind, point.x + rng.float(-40, 40), point.y + rng.float(-40, 40), row.hpScale, night);
          if (mate) list.push(mate);
        }
      }
      list.push(beast);
      spawned.push(beast);
      if (beast.boss) bossRef = beast;
    }
    // a boss night is never empty: if the row named a beast that does not exist, the pack fills in
    if (spawned.length === 0) {
      for (let i = 0; i < 3; i += 1) {
        const point = world.spawnRing(player.x, player.y, 420, 560);
        const fallback = makeBeast('gloamwolf', point.x, point.y, row.hpScale, night);
        if (fallback) {
          list.push(fallback);
          spawned.push(fallback);
        }
      }
    }
    void light;
    return spawned;
  }

  /** escalateNightRow: after night fourteen the horde scales forever ("keep the wick"). */
  function escalateNightRow(night) {
    const extra = night - 14;
    return {
      night,
      horde: ['ashenHound', 'rotboar', 'nightgale', 'wickThief'],
      count: 10 + extra * 2,
      hpScale: 2 + extra * 0.22,
      note: 'endless',
    };
  }

  /** spawnHollowStag: the night-seven mini-boss, called out on its own for the script. */
  function spawnHollowStag(x, y, hpScale) {
    const beast = makeBeast('hollowStag', x, y, hpScale ?? 1, 7);
    if (beast) {
      list.push(beast);
      bossRef = beast;
    }
    return beast;
  }

  /** spawnEmberlessKing: the final boss at the Spire, with an escort of hounds. */
  function spawnEmberlessKing(x, y, escort) {
    const king = makeBeast('emberlessKing', x, y, 1, 14);
    if (!king) return null;
    list.push(king);
    bossRef = king;
    for (let i = 0; i < (escort ?? 4); i += 1) {
      const hound = makeBeast('ashenHound', x + rng.float(-90, 90), y + rng.float(-90, 90), 1.4, 14);
      if (hound) list.push(hound);
    }
    return king;
  }

  /** spawnBeast: one named beast at a point, for the codex and the scripted scenes. */
  function spawnBeast(kind, x, y, hpScale) {
    const beast = makeBeast(kind, x, y, hpScale ?? 1, 1);
    if (beast) list.push(beast);
    return beast;
  }

  /** chargeAtPlayer: the boar's straight run; a palisade in the way takes the hit instead. */
  function chargeAtPlayer(beast, target, building, dt) {
    beast.chargeTimer -= dt;
    if (beast.chargeTimer > 0) {
      const step = beast.speed * 2.4 * dt;
      const nx = beast.x + Math.cos(beast.chargeAngle) * step;
      const ny = beast.y + Math.sin(beast.chargeAngle) * step;
      const wall = building.solidAt(nx, ny);
      if (wall) {
        beast.chargeTimer = 0;
        beast.stunTimer = 1.1;
        return { hitWall: wall };
      }
      beast.x = nx;
      beast.y = ny;
      return { charging: true };
    }
    if (beast.attackCooldown <= 0) {
      const dist = Math.hypot(target.x - beast.x, target.y - beast.y);
      if (dist < 200 && dist > 40) {
        beast.chargeAngle = Math.atan2(target.y - beast.y, target.x - beast.x);
        beast.chargeTimer = 0.9;
        beast.attackCooldown = 2.6;
        return { started: true };
      }
    }
    return {};
  }

  /** hurtBeast: the only door damage comes in, so the kill side effects happen once. */
  function hurtBeast(beast, amount, by) {
    if (!beast.alive) return false;
    beast.hp -= amount;
    beast.hitFlash = 0.22;
    beast.state = 'hunt';
    if (beast.hp <= 0) {
      beast.alive = false;
      beast.killedBy = by;
      return true;
    }
    return false;
  }

  function remove(id) {
    const index = list.findIndex((b) => b.id === id);
    if (index >= 0) list.splice(index, 1);
  }

  /**
   * stepBeasts: one fixed step for every live beast. ctx carries the player, the structures,
   * the light sources, the ward aura and the callbacks the run listens to (onAttack,
   * onDrainFuel, onDrainDread, onSteal, onSlam, onSummon).
   */
  function stepBeasts(dt, ctx) {
    const { player, building, light } = ctx;
    for (const beast of list) {
      if (!beast.alive) continue;
      if (beast.hitFlash > 0) beast.hitFlash = Math.max(0, beast.hitFlash - dt);
      if (beast.attackCooldown > 0) beast.attackCooldown -= dt;
      if (beast.stunTimer && beast.stunTimer > 0) {
        beast.stunTimer -= dt;
        continue;
      }
      if (beast.warded) {
        // a warded beast runs for the dark and stops caring about you
        const away = Math.atan2(beast.y - player.y, beast.x - player.x);
        beast.x += Math.cos(away) * beast.speed * 1.1 * dt;
        beast.y += Math.sin(away) * beast.speed * 1.1 * dt;
        continue;
      }
      const dx = player.x - beast.x;
      const dy = player.y - beast.y;
      const dist = Math.hypot(dx, dy) || 1;
      const toward = Math.atan2(dy, dx);
      beast.stateTimer -= dt;

      switch (beast.behaviour) {
        case 'flyer':
          beast.x += Math.cos(toward) * beast.speed * dt;
          beast.y += Math.sin(toward) * beast.speed * dt;
          if (dist < beast.size + 18 && beast.attackCooldown <= 0) {
            ctx.onDrainFuel(beast, 6);
            beast.attackCooldown = 1.4;
          }
          break;
        case 'ambush': {
          if (beast.hidden) {
            beast.ambushTimer += dt;
            if (dist < 150) {
              beast.hidden = false;
              beast.state = 'hunt';
            }
            break;
          }
          if (dist > 30) {
            beast.x += Math.cos(toward) * beast.speed * dt;
            beast.y += Math.sin(toward) * beast.speed * dt;
          } else if (beast.attackCooldown <= 0) {
            ctx.onAttack(beast, beast.damage);
            beast.attackCooldown = 1.6;
          }
          break;
        }
        case 'pack': {
          const range = BEASTS[beast.kind].huntRange ?? 260;
          if (dist < range) {
            beast.x += Math.cos(toward) * beast.speed * dt;
            beast.y += Math.sin(toward) * beast.speed * dt;
            if (dist < beast.reach && beast.attackCooldown <= 0) {
              ctx.onAttack(beast, beast.damage);
              beast.attackCooldown = 1.15;
            }
          } else if (beast.stateTimer <= 0) {
            beast.wanderAngle = rng.float(0, Math.PI * 2);
            beast.stateTimer = rng.float(1.5, 3.5);
          } else {
            beast.x += Math.cos(beast.wanderAngle) * beast.speed * 0.34 * dt;
            beast.y += Math.sin(beast.wanderAngle) * beast.speed * 0.34 * dt;
          }
          break;
        }
        case 'dread':
          // drifts toward you, keeping just out of arm's reach, and eats your nerve
          if (dist > 90) {
            beast.x += Math.cos(toward) * beast.speed * dt;
            beast.y += Math.sin(toward) * beast.speed * dt;
          } else {
            beast.x += Math.cos(toward + Math.PI / 2) * beast.speed * 0.6 * dt;
            beast.y += Math.sin(toward + Math.PI / 2) * beast.speed * 0.6 * dt;
          }
          if (dist < 220 && light.nearFuel(player.x, player.y, 120)) {
            beast.x -= Math.cos(toward) * beast.speed * 0.8 * dt;
            beast.y -= Math.sin(toward) * beast.speed * 0.8 * dt;
          } else if (dist < 200 && beast.attackCooldown <= 0) {
            ctx.onDrainDread(beast, BEASTS.bogWisp.dread);
            beast.attackCooldown = 1.2;
          }
          break;
        case 'skitter':
          beast.x += Math.cos(toward) * beast.speed * dt;
          beast.y += Math.sin(toward) * beast.speed * dt;
          if (dist < beast.reach && beast.attackCooldown <= 0) {
            ctx.onAttack(beast, beast.damage);
            beast.attackCooldown = 0.9;
          }
          break;
        case 'charge': {
          const result = chargeAtPlayer(beast, player, building, dt);
          if (result.hitWall) {
            ctx.onBreakWall(beast, result.hitWall);
          } else if (!result.charging && !result.started) {
            if (dist > beast.reach) {
              beast.x += Math.cos(toward) * beast.speed * dt;
              beast.y += Math.sin(toward) * beast.speed * dt;
            }
          } else if (result.charging && dist < beast.reach + 12 && beast.attackCooldown <= 0) {
            ctx.onAttack(beast, beast.damage);
          }
          break;
        }
        case 'ranged':
          if (dist > 250) {
            beast.x += Math.cos(toward) * beast.speed * dt;
            beast.y += Math.sin(toward) * beast.speed * dt;
          } else if (dist < 150) {
            beast.x -= Math.cos(toward) * beast.speed * 0.7 * dt;
            beast.y -= Math.sin(toward) * beast.speed * 0.7 * dt;
          }
          if (dist < beast.reach && beast.attackCooldown <= 0) {
            ctx.onShriek(beast, beast.damage, BEASTS.nightgale.stun);
            beast.attackCooldown = 2.8;
          }
          break;
        case 'thief':
          beast.x += Math.cos(toward) * beast.speed * dt;
          beast.y += Math.sin(toward) * beast.speed * dt;
          if (dist < beast.reach && beast.attackCooldown <= 0) {
            ctx.onSteal(beast, BEASTS.wickThief.steal);
            beast.attackCooldown = 2.2;
            // and then it runs for the dark with what it took
            beast.state = 'flee';
            beast.stateTimer = 3;
          }
          if (beast.state === 'flee' && beast.stateTimer > 0) {
            beast.x -= Math.cos(toward) * beast.speed * 1.2 * dt;
            beast.y -= Math.sin(toward) * beast.speed * 1.2 * dt;
          }
          break;
        case 'boss':
          beast.specialTimer -= dt;
          if (dist > beast.reach) {
            beast.x += Math.cos(toward) * beast.speed * dt;
            beast.y += Math.sin(toward) * beast.speed * dt;
          } else if (beast.attackCooldown <= 0) {
            ctx.onAttack(beast, beast.damage);
            beast.attackCooldown = 1.5;
          }
          if (beast.specialTimer <= 0) {
            ctx.onSummon(beast, BEASTS.hollowStag.summon);
            beast.specialTimer = 7.5;
          }
          break;
        case 'king':
          beast.specialTimer -= dt;
          if (dist > beast.reach) {
            beast.x += Math.cos(toward) * beast.speed * dt;
            beast.y += Math.sin(toward) * beast.speed * dt;
          } else if (beast.attackCooldown <= 0) {
            ctx.onAttack(beast, beast.damage);
            beast.attackCooldown = 1.25;
          }
          if (beast.specialTimer <= 0) {
            ctx.onSlam(beast, 34);
            ctx.onDrainFuel(beast, 22);
            beast.specialTimer = 4.6;
          }
          break;
        default:
          break;
      }
      // knockback decays and drags the body a little, which makes a hit read
      if (beast.knockX) {
        beast.x += beast.knockX * dt;
        beast.knockY += (beast.knockY ?? 0) * dt * 0;
        beast.y += (beast.knockY ?? 0) * dt;
        beast.knockX *= 0.86;
        beast.knockY *= 0.86;
        if (Math.abs(beast.knockX) < 1) beast.knockX = 0;
        if (Math.abs(beast.knockY ?? 0) < 1) beast.knockY = 0;
      }
      beast.x = Math.max(16, Math.min(world.width - 16, beast.x));
      beast.y = Math.max(16, Math.min(world.height - 16, beast.y));
    }
    // the corpses go after a moment so the field stays readable
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (!list[i].alive) list[i].gone = (list[i].gone ?? 0) + dt;
      if (list[i].alive === false && list[i].gone > 2.5) list.splice(i, 1);
    }
  }

  function nearestTo(x, y, range, filter) {
    let best = null;
    let bestD = range;
    for (const beast of list) {
      if (!beast.alive || (filter && !filter(beast))) continue;
      const d = Math.hypot(beast.x - x, beast.y - y);
      if (d < bestD) {
        bestD = d;
        best = beast;
      }
    }
    return best;
  }

  function liveCount() {
    return list.filter((b) => b.alive).length;
  }

  function boss() {
    return list.find((b) => b.alive && b.boss) ?? null;
  }

  function clear() {
    list = [];
    bossRef = null;
    nextId = 1;
  }

  return {
    get list() {
      return list;
    },
    spawnNightHorde,
    spawnHollowStag,
    spawnEmberlessKing,
    spawnBeast,
    chargeAtPlayer,
    hurtBeast,
    remove,
    stepBeasts,
    nearestTo,
    liveCount,
    boss,
    clear,
    get bossRef() {
      return bossRef;
    },
  };
}
