// The readouts a survival run lives or dies by: five bars, the twelve-slot hotbar, the day
// dial, the minimap, floating numbers over the world, the nightfall banner and the boss bar.
// Everything is drawn in the 1280x800 design space so a screenshot reads at a glance.

import { PALETTE, TUNING, ITEMS, BEASTS, BLUEPRINTS, FEATS } from './config.js';

const BAR_W = 208;
const BAR_H = 14;

export function createHud() {
  const floats = [];
  let banner = { text: '', sub: '', life: 0, max: 3.4 };
  let toast = { text: '', life: 0 };

  /** floatingText: a number that rises off the world where it happened. */
  function floatingText(text, x, y, colour, size) {
    floats.push({ text, x, y, colour: colour ?? PALETTE.emberHot, size: size ?? 15, life: 1.2, max: 1.2, vy: -26 });
  }

  /** announceNightfall: the big line that lands when dusk turns to dark. */
  function announceNightfall(night, note) {
    banner = { text: `NIGHT ${night}`, sub: note ?? '', life: 3.6, max: 3.6 };
  }

  function announceBanner(text, sub) {
    banner = { text, sub: sub ?? '', life: 3.2, max: 3.2 };
  }

  function announceToast(text) {
    toast = { text, life: 2.2 };
  }

  function tick(dt) {
    if (banner.life > 0) banner.life = Math.max(0, banner.life - dt);
    if (toast.life > 0) toast.life = Math.max(0, toast.life - dt);
    for (let i = floats.length - 1; i >= 0; i -= 1) {
      const f = floats[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.96;
      if (f.life <= 0) floats.splice(i, 1);
    }
  }

  function bar(ctx, x, y, value, max, colour, label, warn) {
    ctx.fillStyle = 'rgba(13,11,20,0.72)';
    ctx.fillRect(x - 2, y - 2, BAR_W + 4, BAR_H + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, BAR_W, BAR_H);
    const width = Math.max(0, Math.min(1, value / max)) * BAR_W;
    ctx.fillStyle = warn && value / max < 0.25 ? PALETTE.rust : colour;
    ctx.fillRect(x, y, width, BAR_H);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y, width, 2);
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText(label, x, y - 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillText(`${Math.round(value)}`, x + BAR_W, y - 6);
    ctx.textAlign = 'left';
  }

  /** drawBars: health, hunger, fuel, stamina, dread in one stack, top-left. */
  function drawBars(ctx, player) {
    const s = player.state;
    const x = 22;
    let y = 78;
    bar(ctx, x, y, s.health, 100, PALETTE.rust, 'HEALTH', true);
    y += 32;
    bar(ctx, x, y, s.hunger, 100, PALETTE.emberHot, 'HUNGER', true);
    y += 32;
    bar(ctx, x, y, s.fuel, 100, PALETTE.ember, 'EMBER-LANTERN FUEL', true);
    y += 32;
    bar(ctx, x, y, s.stamina, 100, PALETTE.fen, 'STAMINA', false);
    y += 32;
    bar(ctx, x, y, s.dread, 100, PALETTE.violet, 'DREAD', false);
  }

  /** drawDayDial: an arc with the sun or the moon riding it, and the phase countdown. */
  function drawDayDial(ctx, daynight) {
    const cx = 640;
    const cy = 54;
    const r = 30;
    const progress = daynight.progress();
    const night = daynight.isNight();
    ctx.save();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(13,11,20,0.65)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = night ? PALETTE.violet : PALETTE.emberHot;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI + Math.PI * progress);
    ctx.stroke();
    const angle = Math.PI + Math.PI * progress;
    const mx = cx + Math.cos(angle) * r;
    const my = cy + Math.sin(angle) * r;
    ctx.fillStyle = night ? PALETTE.bone : PALETTE.emberHot;
    ctx.beginPath();
    ctx.arc(mx, my, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText(`NIGHT ${daynight.state.night} / ${daynight.state.totalNights}`, cx, cy - 44);
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(239,230,210,0.7)';
    const label = daynight.state.phase.toUpperCase();
    ctx.fillText(`${label} · ${Math.ceil(daynight.secondsLeftInPhase())}s`, cx, cy + 16);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  /** drawObjective: the one line that tells a new player what to do next. */
  function drawObjective(ctx, text) {
    ctx.save();
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(13,11,20,0.72)';
    const width = ctx.measureText(text).width + 24;
    ctx.fillRect(18, 18, width, 28);
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillRect(18, 18, 4, 28);
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText(text, 32, 37);
    ctx.restore();
  }

  /** drawHotbar: twelve slots, the first six numbered, the selected one ringed in ember. */
  function drawHotbar(ctx, inventory) {
    const slot = 50;
    const gap = 7;
    const total = TUNING.invSlots * (slot + gap) - gap;
    const startX = 640 - total / 2;
    const y = 730;
    for (let i = 0; i < TUNING.invSlots; i += 1) {
      const x = startX + i * (slot + gap);
      const item = inventory.slots[i];
      ctx.fillStyle = i === inventory.selected ? 'rgba(255,138,60,0.24)' : 'rgba(13,11,20,0.72)';
      ctx.fillRect(x, y, slot, slot);
      ctx.strokeStyle = i === inventory.selected ? PALETTE.ember : 'rgba(239,230,210,0.16)';
      ctx.lineWidth = i === inventory.selected ? 2 : 1;
      ctx.strokeRect(x + 0.5, y + 0.5, slot - 1, slot - 1);
      if (item) {
        const spec = ITEMS[item.item];
        ctx.fillStyle = spec ? spec.tint : PALETTE.bone;
        ctx.beginPath();
        ctx.arc(x + slot / 2, y + slot / 2 - 2, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(x + slot / 2 + 3, y + slot / 2 + 1, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.bone;
        ctx.font = 'bold 12px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(item.count), x + slot - 11, y + slot - 5);
        ctx.font = '9px ui-monospace, monospace';
        ctx.fillStyle = 'rgba(239,230,210,0.92)';
        ctx.fillText((spec ? spec.name : item.item).slice(0, 9), x + slot / 2, y + 11);
      }
      if (i < 6) {
        ctx.fillStyle = 'rgba(239,230,210,0.7)';
        ctx.font = '10px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(String(i + 1), x + 3, y + 11);
      }
    }
    ctx.textAlign = 'left';
  }

  /** drawMinimap: the corner map, live: nodes as specks, fires as light, beasts as hot dots. */
  function drawMinimap(ctx, world, player, beasts, building, daynight) {
    const w = 212;
    const h = 162;
    const x = 1280 - w - 22;
    const y = 22;
    const sx = w / world.width;
    const sy = h / world.height;
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.8)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = daynight.isNight() ? PALETTE.violet : 'rgba(239,230,210,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    for (const node of world.nodes) {
      if (!node.alive) continue;
      ctx.fillStyle = node.kind === 'embervent' ? PALETTE.ember : node.kind === 'glassshard' ? PALETTE.violet : 'rgba(239,230,210,0.22)';
      ctx.fillRect(x + node.x * sx - 1, y + node.y * sy - 1, 2, 2);
    }
    for (const structure of building.structures) {
      if (!structure.alive) continue;
      ctx.fillStyle = structure.light > 0 ? PALETTE.emberHot : PALETTE.grey;
      ctx.fillRect(x + structure.x * sx - 2, y + structure.y * sy - 2, 4, 4);
    }
    for (const beast of beasts) {
      if (!beast.alive) continue;
      ctx.fillStyle = beast.boss ? PALETTE.rust : PALETTE.ember;
      ctx.fillRect(x + beast.x * sx - 1.5, y + beast.y * sy - 1.5, 3, 3);
    }
    ctx.fillStyle = PALETTE.bone;
    ctx.beginPath();
    ctx.arc(x + world.hearth.x * sx, y + world.hearth.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.emberHot;
    ctx.beginPath();
    ctx.arc(x + world.hearth.x * sx, y + world.hearth.y * sy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.bone;
    ctx.beginPath();
    ctx.arc(x + player.state.x * sx, y + player.state.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.fen;
    ctx.beginPath();
    ctx.arc(x + world.spire.x * sx, y + world.spire.y * sy, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(239,230,210,0.75)';
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillText('WICK-MAP', x + 6, y + h - 6);
    ctx.fillText('SPIRE', x + world.spire.x * sx - 14, y + world.spire.y * sy - 10);
    ctx.restore();
  }

  /** drawHearth: the ward gauge, the thing the night is really about. */
  function drawHearth(ctx, daynight) {
    const value = daynight.state.hearth;
    const x = 640 - 150;
    const y = 92;
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.72)';
    ctx.fillRect(x - 3, y - 3, 306, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, 300, 10);
    const width = (value / 100) * 300;
    const grad = ctx.createLinearGradient(x, y, x + 300, y);
    grad.addColorStop(0, PALETTE.rust);
    grad.addColorStop(0.55, PALETTE.ember);
    grad.addColorStop(1, PALETTE.emberHot);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, width, 10);
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.textAlign = 'center';
    ctx.fillText(`HEARTHLIGHT ${Math.round(value)}%`, 640, y + 27);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  /** drawBossBar: the boss's name and a rust gauge while it lives. */
  function drawBossBar(ctx, boss) {
    if (!boss) return;
    const x = 400;
    const y = 126;
    const w = 480;
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.78)';
    ctx.fillRect(x - 4, y - 20, w + 8, 46);
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.textAlign = 'center';
    ctx.fillText(boss.name.toUpperCase(), 640, y - 4);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y + 4, w, 12);
    ctx.fillStyle = PALETTE.rust;
    ctx.fillRect(x, y + 4, w * Math.max(0, boss.hp / boss.maxHp), 12);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  /** drawBanner: nightfall, dawn, and the words that land with them. */
  function drawBanner(ctx, time) {
    if (banner.life <= 0) return;
    const t = banner.life / banner.max;
    const alpha = Math.min(1, t * 3) * Math.min(1, (1 - t) * 8 + 0.25);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(13,11,20,0.7)';
    ctx.fillText(banner.text, 640 + 2, 268 + 2);
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillText(banner.text, 640, 268);
    if (banner.sub) {
      ctx.font = '13px ui-monospace, monospace';
      ctx.fillStyle = PALETTE.bone;
      ctx.fillText(banner.sub, 640, 296);
    }
    ctx.restore();
    void time;
  }

  function drawToast(ctx) {
    if (toast.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, toast.life);
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    const width = ctx.measureText(toast.text).width + 26;
    ctx.fillStyle = 'rgba(13,11,20,0.82)';
    ctx.fillRect(640 - width / 2, 600, width, 28);
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillText(toast.text, 640, 619);
    ctx.restore();
  }

  /** drawFloats: world-space text, so the camera offset is handed in. */
  function drawFloats(ctx, camera) {
    ctx.save();
    ctx.textAlign = 'center';
    for (const f of floats) {
      const alpha = Math.min(1, f.life / f.max * 1.6);
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${f.size}px ui-monospace, monospace`;
      const sx = f.x - camera.x;
      const sy = f.y - camera.y;
      ctx.fillStyle = 'rgba(13,11,20,0.8)';
      ctx.fillText(f.text, sx + 1, sy + 1);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, sx, sy);
    }
    ctx.restore();
  }

  /** drawStats: kills, gathered and feats on the right, small enough not to crowd the map. */
  function drawStats(ctx, run) {
    const x = 1280 - 218;
    let y = 196;
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.66)';
    ctx.fillRect(x - 8, y - 16, 210, 100);
    ctx.font = '11px ui-monospace, monospace';
    const lines = [
      `beasts slain   ${run.kills}`,
      `wood gathered  ${run.gathered.wood ?? 0}`,
      `ember          ${run.gathered.ember ?? 0}`,
      `structures     ${run.built}`,
      `feats          ${run.feats.length}/${FEATS.length}`,
      `crafted        ${run.crafts}/${BLUEPRINTS.length}`,
    ];
    for (const line of lines) {
      ctx.fillStyle = 'rgba(239,230,210,0.86)';
      ctx.fillText(line, x, y);
      y += 15;
    }
    ctx.restore();
  }

  /** drawBiomePlate: the ground you are standing on, bottom-left, with the weather named. */
  function drawBiomePlate(ctx, biome, weather) {
    ctx.save();
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(13,11,20,0.6)';
    ctx.fillRect(18, 720, 176, 58);
    ctx.fillStyle = PALETTE.bone;
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.fillText(biome.name.toUpperCase(), 26, 738);
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(239,230,210,0.7)';
    ctx.fillText(`weather: ${weather}`, 26, 754);
    ctx.fillText(`biome ${['cinderwood', 'ashenfen', 'glassreach'].indexOf(biome.id) + 1}/3`, 26, 768);
    ctx.restore();
  }

  /** drawCodex: the blueprint sheet over a paused frame, tier by tier. */
  function drawCodex(ctx, inventory, hasSmelter) {
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.9)';
    ctx.fillRect(90, 90, 1100, 620);
    ctx.strokeStyle = PALETTE.ember;
    ctx.lineWidth = 2;
    ctx.strokeRect(90, 90, 1100, 620);
    ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillText('THE WICK-CODEX — 24 BLUEPRINTS', 118, 128);
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(239,230,210,0.6)';
    ctx.fillText('Q to close · click a row to craft · tier three needs a smelter standing near you', 118, 148);
    let tier = 0;
    let col = 0;
    let row = 0;
    for (const bp of BLUEPRINTS) {
      if (bp.tier !== tier) {
        tier = bp.tier;
        col = 0;
        row = 0;
      }
      const x = 118 + tier * 356;
      const y = 180 + row * 60;
      const affordable = inventory.canAfford(bp.cost);
      ctx.fillStyle = affordable ? 'rgba(255,138,60,0.14)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(x, y, 330, 50);
      ctx.fillStyle = affordable ? PALETTE.emberHot : 'rgba(239,230,210,0.5)';
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillText(`${bp.name}`, x + 10, y + 20);
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(239,230,210,0.66)';
      const cost = Object.entries(bp.cost).map(([k, v]) => `${v} ${k}`).join('  ');
      ctx.fillText(cost, x + 10, y + 36);
      ctx.fillStyle = 'rgba(239,230,210,0.4)';
      ctx.textAlign = 'right';
      ctx.fillText(bp.blurb ?? '', x + 322, y + 20);
      ctx.textAlign = 'left';
      row += 1;
    }
    if (!hasSmelter) {
      ctx.fillStyle = PALETTE.rust;
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('no smelter nearby: tier three waits', 118 + 356 * 2, 700);
    }
    ctx.restore();
  }

  function clearFloats() {
    floats.length = 0;
  }

  return {
    floatingText,
    announceNightfall,
    announceBanner,
    announceToast,
    tick,
    drawBars,
    drawDayDial,
    drawObjective,
    drawHotbar,
    drawMinimap,
    drawHearth,
    drawBossBar,
    drawBanner,
    drawToast,
    drawFloats,
    drawStats,
    drawBiomePlate,
    drawCodex,
    clearFloats,
    get floats() {
      return floats;
    },
    get banner() {
      return banner;
    },
  };
}
