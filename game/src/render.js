// Everything the eye gets: the layered ground baked once into an offscreen sheet, the camera,
// node and structure silhouettes with their rim light, the beasts, the player, the weather, and
// the lighting pass that turns a bright world into a dark one. Palette and silhouette first:
// every shape reads from its outline before its detail.

import { PALETTE, BEASTS, TUNING } from './config.js';

const W = 1280;
const H = 800;

export function createRenderer(canvas) {
  // the frame's own seeded stream: particles and camera shake never touch Math.random, so the
  // same seed and the same scripted steps paint the same pixels every time
  let frameSeed = 0x51ed270b;
  function frameRandom() {
    frameSeed = (frameSeed + 0x6d2b79f5) >>> 0;
    let t = frameSeed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = W;
  light.height = H;
  const lctx = light.getContext('2d');
  const sheet = document.createElement('canvas');
  const sctx = sheet.getContext('2d');
  const particles = [];
  let camera = { x: 0, y: 0 };
  let shake = 0;
  let time = 0;
  let baked = false;

  function rand(seed) {
    const x = Math.sin(seed * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * bakeTerrain: draw the whole map once at world scale: a 40-pixel cell grid tinted by biome
   * noise, then speckle, root, stone and grass detail, then the fen water. Redone per seed.
   */
  function bakeTerrain(world) {
    sheet.width = world.width;
    sheet.height = world.height;
    sctx.clearRect(0, 0, sheet.width, sheet.height);
    const cell = 32;
    for (let y = 0; y < world.height; y += cell) {
      for (let x = 0; x < world.width; x += cell) {
        const biome = world.biomeAt(x + cell / 2, y + cell / 2);
        const n = rand(x * 0.017 + y * 0.031);
        const shade = 0.86 + n * 0.24;
        sctx.fillStyle = mix(biome.ground, biome.tint, 0.12 + n * 0.16, shade);
        sctx.fillRect(x, y, cell + 1, cell + 1);
        if (n > 0.94) {
          sctx.fillStyle = 'rgba(0,0,0,0.18)';
          sctx.fillRect(x + 4, y + 6, cell - 8, 3);
        }
        if (n < 0.05) {
          sctx.fillStyle = 'rgba(255,255,255,0.05)';
          sctx.fillRect(x + 8, y + 8, 5, 5);
        }
      }
    }
    // detail pass: fine specks, a scatter of pebbles and the odd dead root
    for (let i = 0; i < 5200; i += 1) {
      const x = rand(i * 1.7) * world.width;
      const y = rand(i * 3.1 + 4) * world.height;
      const biome = world.biomeAt(x, y);
      const roll = rand(i * 0.77);
      if (biome.id === 'glassreach') {
        sctx.fillStyle = roll > 0.5 ? 'rgba(122,94,168,0.35)' : 'rgba(239,230,210,0.18)';
        sctx.fillRect(x, y, 2 + roll * 3, 1 + roll * 2);
      } else if (biome.id === 'ashenfen') {
        sctx.fillStyle = roll > 0.5 ? 'rgba(62,107,99,0.3)' : 'rgba(13,11,20,0.22)';
        sctx.fillRect(x, y, 3, 2);
      } else {
        sctx.fillStyle = roll > 0.5 ? 'rgba(138,90,59,0.3)' : 'rgba(42,36,48,0.24)';
        sctx.fillRect(x, y, 2, 3);
      }
    }
    for (const puddle of world.puddles) {
      const grad = sctx.createRadialGradient(puddle.x, puddle.y, puddle.r * 0.2, puddle.x, puddle.y, puddle.r);
      grad.addColorStop(0, 'rgba(46,96,92,0.55)');
      grad.addColorStop(0.7, 'rgba(31,66,66,0.4)');
      grad.addColorStop(1, 'rgba(26,23,48,0)');
      sctx.fillStyle = grad;
      sctx.beginPath();
      sctx.ellipse(puddle.x, puddle.y, puddle.r, puddle.r * 0.72, 0, 0, Math.PI * 2);
      sctx.fill();
      sctx.strokeStyle = 'rgba(62,107,99,0.25)';
      sctx.lineWidth = 1.5;
      sctx.beginPath();
      sctx.ellipse(puddle.x, puddle.y, puddle.r * 0.9, puddle.r * 0.64, 0, 0, Math.PI * 2);
      sctx.stroke();
    }
    // the trampled ring around the hearth, so home reads from a distance
    const hearthGrad = sctx.createRadialGradient(world.hearth.x, world.hearth.y, 20, world.hearth.x, world.hearth.y, 230);
    hearthGrad.addColorStop(0, 'rgba(255,138,60,0.14)');
    hearthGrad.addColorStop(0.6, 'rgba(255,210,122,0.06)');
    hearthGrad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = hearthGrad;
    sctx.beginPath();
    sctx.arc(world.hearth.x, world.hearth.y, 230, 0, Math.PI * 2);
    sctx.fill();
    baked = true;
  }

  /** mix: blend two hex colours with a bias and a brightness factor. */
  function mix(a, b, amount, brightness) {
    const pa = hexToRgb(a);
    const pb = hexToRgb(b);
    const f = brightness ?? 1;
    const r = Math.round((pa.r + (pb.r - pa.r) * amount) * f);
    const g = Math.round((pa.g + (pb.g - pa.g) * amount) * f);
    const bl = Math.round((pa.b + (pb.b - pa.b) * amount) * f);
    return `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, bl)})`;
  }

  function hexToRgb(hex) {
    const value = hex.replace('#', '');
    return {
      r: parseInt(value.slice(0, 2), 16),
      g: parseInt(value.slice(2, 4), 16),
      b: parseInt(value.slice(4, 6), 16),
    };
  }

  /** updateCamera: follow the player, clamp to the map, and let the shake decay. */
  function updateCamera(player, world, dt) {
    const targetX = player.state.x - W / 2;
    const targetY = player.state.y - H / 2;
    camera.x += (targetX - camera.x) * Math.min(1, dt * 8);
    camera.y += (targetY - camera.y) * Math.min(1, dt * 8);
    camera.x = Math.max(0, Math.min(world.width - W, camera.x));
    camera.y = Math.max(0, Math.min(world.height - H, camera.y));
    if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
  }

  function snapCamera(player, world) {
    camera.x = Math.max(0, Math.min(world.width - W, player.state.x - W / 2));
    camera.y = Math.max(0, Math.min(world.height - H, player.state.y - H / 2));
  }

  function addShake(amount) {
    shake = Math.min(1.4, shake + amount);
  }

  /** drawGround: the baked sheet, cut to the camera window, plus the biome weather tint. */
  function drawGround(world) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(0, 0, W, H);
    if (baked) {
      const sx = Math.floor(camera.x);
      const sy = Math.floor(camera.y);
      ctx.drawImage(sheet, sx, sy, W, H, -Math.round(camera.x - sx), -Math.round(camera.y - sy), W, H);
    }
    void world;
  }

  /** drawNodes: each resource in its own silhouette, rim-lit so it separates from the ground. */
  function drawNodes(world) {
    const ox = -camera.x;
    const oy = -camera.y;
    for (const node of world.nodes) {
      const x = node.x + ox;
      const y = node.y + oy;
      if (x < -60 || y < -60 || x > W + 60 || y > H + 60) continue;
      if (!node.alive) {
        ctx.fillStyle = 'rgba(13,11,20,0.3)';
        ctx.beginPath();
        ctx.ellipse(x, y + 4, node.radius * 0.8, node.radius * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const sway = Math.sin(time * 1.4 + node.sway) * 1.6;
      ctx.save();
      ctx.translate(x, y);
      switch (node.kind) {
        case 'tree':
          drawTree(node, sway);
          break;
        case 'fiberbush':
        case 'berrybush':
          drawBush(node, sway);
          break;
        case 'flintoutcrop':
          drawRock(node);
          break;
        case 'embervent':
          drawVent(node);
          break;
        case 'glassshard':
          drawGlassShard(node);
          break;
        case 'mushroom':
          drawCap(node);
          break;
        case 'resinKnot':
          drawResin(node);
          break;
        default:
          break;
      }
      if (node.hitFlash > 0) {
        ctx.globalAlpha = node.hitFlash * 3;
        ctx.fillStyle = PALETTE.bone;
        ctx.beginPath();
        ctx.arc(0, -6, node.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      node.hitFlash = Math.max(0, node.hitFlash - 0.016);
      if (node.hp < node.maxHp * 0.999) {
        drawHpPip(x, y - node.radius - 12, node.hp / node.maxHp);
      }
    }
  }

  function drawHpPip(x, y, fraction) {
    ctx.fillStyle = 'rgba(13,11,20,0.6)';
    ctx.fillRect(x - 14, y, 28, 3);
    ctx.fillStyle = fraction > 0.5 ? PALETTE.emberHot : PALETTE.rust;
    ctx.fillRect(x - 14, y, 28 * Math.max(0, fraction), 3);
  }

  function drawTree(node, sway) {
    const h = 42 + node.radius;
    ctx.fillStyle = 'rgba(13,11,20,0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 8, node.radius * 1.1, node.radius * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2c26';
    ctx.fillRect(-3, -h * 0.55, 6, h * 0.55);
    // the canopy is three overlapping masses with a bark-red rim
    ctx.fillStyle = '#2b2a2c';
    ctx.beginPath();
    ctx.ellipse(sway, -h * 0.75, node.radius * 1.25, node.radius * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#363134';
    ctx.beginPath();
    ctx.ellipse(-node.radius * 0.6 + sway, -h * 0.88, node.radius * 0.8, node.radius * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3b34';
    ctx.beginPath();
    ctx.ellipse(node.radius * 0.7 + sway, -h * 0.62, node.radius * 0.7, node.radius * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,138,60,0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(sway, -h * 0.75, node.radius * 1.25, node.radius * 1.05, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }

  function drawBush(node, sway) {
    const berry = node.kind === 'berrybush';
    ctx.fillStyle = 'rgba(13,11,20,0.3)';
    ctx.beginPath();
    ctx.ellipse(1, 5, node.radius, node.radius * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = berry ? '#3c4a3a' : '#7a7052';
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      ctx.arc(Math.cos(a) * node.radius * 0.42 + sway, -6 + Math.sin(a) * node.radius * 0.3, node.radius * 0.55, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = berry ? '#c0496b' : '#c9b98a';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(-5 + i * 5 + sway, -10 + (i % 2) * 5, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRock(node) {
    ctx.fillStyle = 'rgba(13,11,20,0.32)';
    ctx.beginPath();
    ctx.ellipse(2, 5, node.radius, node.radius * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c4952';
    ctx.beginPath();
    ctx.moveTo(-node.radius, 2);
    ctx.lineTo(-node.radius * 0.5, -node.radius * 0.9);
    ctx.lineTo(node.radius * 0.3, -node.radius * 1.1);
    ctx.lineTo(node.radius, -2);
    ctx.lineTo(node.radius * 0.5, node.radius * 0.5);
    ctx.lineTo(-node.radius * 0.6, node.radius * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(239,230,210,0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-node.radius * 0.5, -node.radius * 0.9);
    ctx.lineTo(node.radius * 0.3, -node.radius * 1.1);
    ctx.lineTo(node.radius, -2);
    ctx.stroke();
  }

  function drawVent(node) {
    ctx.fillStyle = 'rgba(13,11,20,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 4, node.radius, node.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    const pulse = 0.7 + Math.sin(time * 2.4 + node.sway) * 0.3;
    const grad = ctx.createRadialGradient(0, -4, 1, 0, -4, node.radius * 1.6);
    grad.addColorStop(0, `rgba(255,210,122,${0.9 * pulse})`);
    grad.addColorStop(0.45, `rgba(255,138,60,${0.55 * pulse})`);
    grad.addColorStop(1, 'rgba(255,138,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -4, node.radius * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2430';
    ctx.beginPath();
    ctx.ellipse(0, 0, node.radius * 0.7, node.radius * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGlassShard(node) {
    ctx.fillStyle = 'rgba(13,11,20,0.32)';
    ctx.beginPath();
    ctx.ellipse(1, 5, node.radius, node.radius * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      const lean = (i - 1.5) * 4;
      ctx.fillStyle = i % 2 === 0 ? '#7a5ea8' : '#9b83c4';
      ctx.beginPath();
      ctx.moveTo(lean, 2);
      ctx.lineTo(lean + 3, -node.radius * (0.8 + i * 0.14));
      ctx.lineTo(lean + 6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(239,230,210,0.5)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(lean + 3, 2);
      ctx.lineTo(lean + 3, -node.radius * (0.8 + i * 0.14));
      ctx.stroke();
    }
  }

  function drawCap(node) {
    ctx.fillStyle = '#efe6d2';
    ctx.fillRect(-2, -8, 4, 9);
    ctx.fillStyle = '#a3402f';
    ctx.beginPath();
    ctx.ellipse(0, -8, node.radius * 0.8, node.radius * 0.5, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(239,230,210,0.7)';
    ctx.beginPath();
    ctx.arc(-3, -10, 1.4, 0, Math.PI * 2);
    ctx.arc(3, -9, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawResin(node) {
    ctx.fillStyle = '#4a3428';
    ctx.beginPath();
    ctx.ellipse(0, 0, node.radius * 0.8, node.radius * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c08b3e';
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(-4 + i * 4, -2 + (i % 2) * 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** drawStructures: what you built, each with the glow its spec declares. */
  function drawStructures(building, daynight) {
    const ox = -camera.x;
    const oy = -camera.y;
    for (const structure of building.structures) {
      const x = structure.x + ox;
      const y = structure.y + oy;
      if (x < -80 || y < -80 || x > W + 80 || y > H + 80) continue;
      ctx.save();
      ctx.translate(x, y);
      if (!structure.alive) {
        ctx.globalAlpha = Math.max(0, 1 - (structure.gone ?? 0) / 4) * 0.5;
        ctx.fillStyle = '#2a2430';
        ctx.fillRect(-structure.radius, -6, structure.radius * 2, 10);
        ctx.restore();
        continue;
      }
      const pop = Math.min(1, 0.4 + structure.born * 0.6);
      ctx.scale(pop, pop);
      switch (structure.kind) {
        case 'campfire':
          drawCampfire(structure);
          break;
        case 'palisade':
          drawPalisade(structure);
          break;
        case 'spiketrap':
          drawSpikeTrap(structure);
          break;
        case 'wardtotem':
          drawWardTotem(structure);
          break;
        case 'dryingrack':
          drawRack(structure);
          break;
        case 'cookpot':
          drawCookPot(structure);
          break;
        case 'bedroll':
          drawBedroll(structure);
          break;
        case 'raincatcher':
          drawRainCatcher(structure);
          break;
        case 'smelter':
          drawSmelter(structure);
          break;
        case 'hearthdrum':
          drawDrum(structure);
          break;
        case 'beaconcore':
          drawBeaconCore(structure);
          break;
        default:
          break;
      }
      if (structure.hitFlash > 0) {
        ctx.globalAlpha = structure.hitFlash * 3;
        ctx.fillStyle = PALETTE.bone;
        ctx.beginPath();
        ctx.arc(0, -8, structure.radius + 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      if (structure.hp < structure.maxHp) drawHpPip(x, y - structure.radius - 16, structure.hp / structure.maxHp);
    }
    void daynight;
  }

  function flame(size, seed) {
    const flicker = 0.86 + Math.sin(time * 9 + seed) * 0.14;
    const grad = ctx.createRadialGradient(0, -size * 0.4, 1, 0, -size * 0.4, size * 1.5);
    grad.addColorStop(0, PALETTE.emberHot);
    grad.addColorStop(0.4, PALETTE.ember);
    grad.addColorStop(1, 'rgba(163,64,47,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.5 * flicker, size * 0.7, size * 1.1 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCampfire() {
    ctx.fillStyle = '#2a2430';
    ctx.beginPath();
    ctx.ellipse(0, 6, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3b34';
    ctx.fillRect(-14, 0, 28, 5);
    ctx.fillRect(-4, -3, 8, 10);
    flame(14, 1.7);
  }

  function drawPalisade(structure) {
    ctx.fillStyle = 'rgba(13,11,20,0.3)';
    ctx.fillRect(-17, 10, 34, 6);
    for (let i = 0; i < 3; i += 1) {
      const px = -13 + i * 12;
      ctx.fillStyle = i % 2 === 0 ? '#6b4a3a' : '#7c5744';
      ctx.beginPath();
      ctx.moveTo(px - 5, 12);
      ctx.lineTo(px - 5, -14);
      ctx.lineTo(px, -21);
      ctx.lineTo(px + 5, -14);
      ctx.lineTo(px + 5, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,138,60,0.16)';
      ctx.fillRect(px - 5, -14, 2, 26);
    }
    void structure;
  }

  function drawSpikeTrap() {
    ctx.fillStyle = '#3a3640';
    ctx.fillRect(-16, 2, 32, 8);
    for (let i = 0; i < 4; i += 1) {
      const px = -12 + i * 8;
      ctx.fillStyle = i % 2 === 0 ? '#b9b3c0' : '#8d8794';
      ctx.beginPath();
      ctx.moveTo(px - 3, 4);
      ctx.lineTo(px, -12);
      ctx.lineTo(px + 3, 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawWardTotem(structure) {
    const pulse = 0.7 + Math.sin(time * 2 + structure.id) * 0.3;
    ctx.fillStyle = 'rgba(122,94,168,0.16)';
    ctx.beginPath();
    ctx.arc(0, -10, structure.light * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c4952';
    ctx.beginPath();
    ctx.moveTo(-8, 12);
    ctx.lineTo(-5, -26);
    ctx.lineTo(0, -34);
    ctx.lineTo(5, -26);
    ctx.lineTo(8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(122,94,168,${pulse})`;
    ctx.beginPath();
    ctx.arc(0, -18, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(239,230,210,${0.4 + pulse * 0.3})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, -18, 9 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawRack() {
    ctx.strokeStyle = '#6b4a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, 12);
    ctx.lineTo(-12, -12);
    ctx.moveTo(12, 12);
    ctx.lineTo(12, -12);
    ctx.moveTo(-14, -10);
    ctx.lineTo(14, -10);
    ctx.stroke();
    ctx.fillStyle = '#a3402f';
    ctx.fillRect(-8, -10, 6, 10);
    ctx.fillRect(2, -10, 6, 9);
  }

  function drawCookPot() {
    ctx.fillStyle = '#2a2430';
    ctx.beginPath();
    ctx.ellipse(0, 2, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c4952';
    ctx.beginPath();
    ctx.ellipse(0, -4, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    flame(8, 3.1);
    ctx.strokeStyle = '#6b6270';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -4);
    ctx.lineTo(-18, -12);
    ctx.moveTo(12, -4);
    ctx.lineTo(18, -12);
    ctx.stroke();
  }

  function drawBedroll() {
    ctx.fillStyle = '#5a3a30';
    ctx.beginPath();
    ctx.ellipse(0, 4, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a3402f';
    ctx.beginPath();
    ctx.ellipse(-2, 2, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9b98a';
    ctx.beginPath();
    ctx.ellipse(-12, 0, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRainCatcher() {
    ctx.strokeStyle = '#6b4a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, 12);
    ctx.lineTo(-6, -10);
    ctx.moveTo(12, 12);
    ctx.lineTo(6, -10);
    ctx.stroke();
    ctx.fillStyle = '#3e6b63';
    ctx.beginPath();
    ctx.ellipse(0, -6, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,220,210,0.5)';
    ctx.beginPath();
    ctx.ellipse(-2, -8, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSmelter() {
    ctx.fillStyle = '#4c4952';
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.lineTo(-12, -18);
    ctx.lineTo(12, -18);
    ctx.lineTo(18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a2430';
    ctx.fillRect(-7, -4, 14, 10);
    const glow = 0.6 + Math.sin(time * 4) * 0.4;
    ctx.fillStyle = `rgba(255,138,60,${glow})`;
    ctx.fillRect(-6, 0, 12, 6);
    ctx.fillStyle = 'rgba(163,64,47,0.3)';
    ctx.beginPath();
    ctx.moveTo(-6, -18);
    ctx.lineTo(6, -18);
    ctx.lineTo(4, -26);
    ctx.lineTo(-4, -26);
    ctx.closePath();
    ctx.fill();
  }

  function drawDrum() {
    ctx.fillStyle = '#6b4a3a';
    ctx.beginPath();
    ctx.ellipse(0, 4, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c9b98a';
    ctx.beginPath();
    ctx.ellipse(0, -2, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a3402f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -2, 11, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawBeaconCore() {
    const pulse = 0.6 + Math.sin(time * 2.2) * 0.4;
    const grad = ctx.createRadialGradient(0, -20, 2, 0, -20, 60);
    grad.addColorStop(0, `rgba(255,210,122,${pulse})`);
    grad.addColorStop(1, 'rgba(255,138,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -20, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#efe6d2';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(9, -18);
    ctx.lineTo(0, -2);
    ctx.lineTo(-9, -18);
    ctx.closePath();
    ctx.fill();
  }

  /** drawHearth: the totem at the middle of the map, the ward's source. */
  function drawHearth(world, daynight) {
    const x = world.hearth.x - camera.x;
    const y = world.hearth.y - camera.y;
    if (x < -200 || y < -200 || x > W + 200 || y > H + 200) return;
    const strength = daynight.wardStrength();
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = `rgba(255,138,60,${0.14 + strength * 0.4})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,210,122,${0.08 + strength * 0.2})`;
    ctx.setLineDash([12, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 178, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#3a3640';
    ctx.beginPath();
    ctx.ellipse(0, 12, 34, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c4952';
    ctx.beginPath();
    ctx.moveTo(-12, 12);
    ctx.lineTo(-8, -34);
    ctx.lineTo(8, -34);
    ctx.lineTo(12, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = stoneGrad(strength);
    ctx.beginPath();
    ctx.moveTo(-26, -34);
    ctx.lineTo(26, -34);
    ctx.lineTo(18, -50);
    ctx.lineTo(-18, -50);
    ctx.closePath();
    ctx.fill();
    flame(18 + strength * 12, 5.3);
    ctx.restore();
  }

  function stoneGrad(strength) {
    const grad = ctx.createLinearGradient(0, -50, 0, -34);
    grad.addColorStop(0, `rgba(255,210,122,${0.5 + strength * 0.5})`);
    grad.addColorStop(1, '#4c4952');
    return grad;
  }

  /** drawSpire: the beacon at the north end, the thing fourteen nights buy you. */
  function drawSpire(world, lit) {
    const x = world.spire.x - camera.x;
    const y = world.spire.y - camera.y;
    if (x < -200 || y < -260 || x > W + 200 || y > H + 200) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(13,11,20,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 60, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#332e3c';
    ctx.beginPath();
    ctx.moveTo(-46, 10);
    ctx.lineTo(-16, -190);
    ctx.lineTo(16, -190);
    ctx.lineTo(46, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(239,230,210,0.15)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 5; i += 1) {
      const yy = 10 - i * 38;
      const half = 46 - i * 7;
      ctx.beginPath();
      ctx.moveTo(-half, yy);
      ctx.lineTo(half, yy);
      ctx.stroke();
    }
    if (lit) {
      const grad = ctx.createRadialGradient(0, -206, 4, 0, -206, 150);
      grad.addColorStop(0, 'rgba(255,210,122,0.95)');
      grad.addColorStop(0.4, 'rgba(255,138,60,0.5)');
      grad.addColorStop(1, 'rgba(255,138,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -206, 150, 0, Math.PI * 2);
      ctx.fill();
      flame(30, 9.1);
      ctx.translate(0, -206);
      flame(26, 2.2);
    } else {
      ctx.fillStyle = '#2a2430';
      ctx.beginPath();
      ctx.moveTo(-18, -190);
      ctx.lineTo(0, -222);
      ctx.lineTo(18, -190);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** drawBeasts: one silhouette per kind, each with the spec's rim tint, hp pips above. */
  function drawBeasts(beasts) {
    const ox = -camera.x;
    const oy = -camera.y;
    for (const beast of beasts) {
      const x = beast.x + ox;
      const y = beast.y + oy;
      if (x < -90 || y < -90 || x > W + 90 || y > H + 90) continue;
      if (!beast.alive) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - (beast.gone ?? 0) / 2.5) * 0.7;
        ctx.fillStyle = '#2a2430';
        ctx.beginPath();
        ctx.ellipse(x, y + 6, beast.size, beast.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      if (beast.hidden && beast.ambushTimer < 60) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#3e6b63';
        ctx.beginPath();
        ctx.ellipse(x, y + 4, beast.size, beast.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.translate(x, y);
      const facing = Math.atan2(beast.vy || (0), beast.vx || 1);
      drawBeastBody(beast, facing);
      ctx.restore();
      if (beast.hp < beast.maxHp) {
        drawHpPip(x, y - beast.size - 14, beast.hp / beast.maxHp);
      }
      if (beast.warded) {
        ctx.strokeStyle = 'rgba(122,94,168,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, beast.size + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawBeastBody(beast, facing) {
    const s = beast.size;
    const flash = beast.hitFlash > 0;
    const body = flash ? PALETTE.bone : '#23202a';
    const rim = flash ? PALETTE.bone : beast.tint;
    ctx.save();
    ctx.rotate(facing);
    switch (beast.kind) {
      case 'cinderMoth': {
        const flap = Math.sin(time * 18) * 5;
        ctx.fillStyle = flash ? PALETTE.bone : '#3a2a26';
        ctx.beginPath();
        ctx.ellipse(-2, -flap, s, s * 0.55, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-2, flap, s, s * 0.55, 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.ember;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'mudlurk':
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.15, s * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(62,107,99,0.8)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = PALETTE.emberHot;
        ctx.beginPath();
        ctx.arc(s * 0.5, -s * 0.25, 2.2, 0, Math.PI * 2);
        ctx.arc(s * 0.5, s * 0.25, 2.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'bogWisp': {
        const pulse = 0.7 + Math.sin(time * 3.4 + beast.id) * 0.3;
        const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, s * 2.2);
        grad.addColorStop(0, `rgba(220,200,255,${pulse})`);
        grad.addColorStop(0.4, `rgba(122,94,168,${0.7 * pulse})`);
        grad.addColorStop(1, 'rgba(122,94,168,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, s * 2.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'shardCrawler':
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2 + time * 2;
          ctx.fillStyle = i % 2 ? '#7a5ea8' : '#a58fd0';
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * s * 1.5, Math.sin(a) * s * 1.5);
          ctx.lineTo(Math.cos(a + 0.4) * s * 0.6, Math.sin(a + 0.4) * s * 0.6);
          ctx.lineTo(Math.cos(a - 0.4) * s * 0.6, Math.sin(a - 0.4) * s * 0.6);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.7, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'rotboar':
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.2, s * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.moveTo(s * 0.9, -s * 0.3);
        ctx.lineTo(s * 1.5, -s * 0.55);
        ctx.lineTo(s * 1.1, -s * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * 0.9, s * 0.3);
        ctx.lineTo(s * 1.5, s * 0.55);
        ctx.lineTo(s * 1.1, s * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.rust;
        ctx.beginPath();
        ctx.ellipse(-s * 0.3, 0, s * 0.4, s * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'nightgale':
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.1, s * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.moveTo(-s * 0.4, -s * 0.5);
        ctx.lineTo(-s * 1.5, -s * 1.1);
        ctx.lineTo(-s * 0.8, -s * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-s * 0.4, s * 0.5);
        ctx.lineTo(-s * 1.5, s * 1.1);
        ctx.lineTo(-s * 0.8, s * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.emberHot;
        ctx.beginPath();
        ctx.arc(s * 0.6, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'hollowStag': {
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.15, s * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rim;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (const side of [-1, 1]) {
          ctx.moveTo(s * 0.5, side * s * 0.35);
          ctx.lineTo(s * 0.78, side * s * 0.7);
          ctx.lineTo(s * 0.68, side * s * 1.05);
          ctx.moveTo(s * 0.72, side * s * 0.62);
          ctx.lineTo(s * 1.0, side * s * 0.55);
        }
        ctx.stroke();
        ctx.fillStyle = PALETTE.emberHot;
        ctx.beginPath();
        ctx.arc(s * 0.55, 0, 3.4, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'emberlessKing': {
        const pulse = 0.7 + Math.sin(time * 1.8) * 0.3;
        const grad = ctx.createRadialGradient(0, 0, s * 0.3, 0, 0, s * 2.6);
        grad.addColorStop(0, `rgba(210,90,60,${0.62 * pulse})`);
        grad.addColorStop(0.5, `rgba(163,64,47,${0.3 * pulse})`);
        grad.addColorStop(1, 'rgba(163,64,47,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, s * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.05, s * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1730';
        ctx.beginPath();
        ctx.moveTo(-s * 0.9, -s * 0.5);
        ctx.lineTo(-s * 0.9, -s * 1.05);
        ctx.lineTo(-s * 0.5, -s * 0.6);
        ctx.lineTo(-s * 0.2, -s * 1.15);
        ctx.lineTo(s * 0.1, -s * 0.6);
        ctx.lineTo(s * 0.4, -s * 1.05);
        ctx.lineTo(s * 0.7, -s * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,138,60,0.85)';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.fillStyle = PALETTE.emberHot;
        ctx.beginPath();
        ctx.arc(s * 0.55, -s * 0.18, 3.6, 0, Math.PI * 2);
        ctx.arc(s * 0.55, s * 0.18, 3.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        // the wolves, hounds and the thief: a lean body, a snout, two ears
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.25, s * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 1.25, s * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.moveTo(s * 0.55, -s * 0.5);
        ctx.lineTo(s * 0.15, -s * 0.95);
        ctx.lineTo(s * 0.85, -s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * 0.55, s * 0.5);
        ctx.lineTo(s * 0.15, s * 0.95);
        ctx.lineTo(s * 0.85, s * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.emberHot;
        ctx.beginPath();
        ctx.arc(s * 0.85, -s * 0.2, 2.1, 0, Math.PI * 2);
        ctx.arc(s * 0.85, s * 0.2, 2.1, 0, Math.PI * 2);
        ctx.fill();
        if (beast.kind === 'wickThief') {
          ctx.fillStyle = PALETTE.emberHot;
          ctx.beginPath();
          ctx.arc(-s * 0.8, 0, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
    }
    ctx.restore();
    void facing;
  }

  /** drawPlayer: the Wick-Keeper, hood and cloak, with the lantern's own little light. */
  function drawPlayer(player, daynight) {
    const x = player.state.x - camera.x;
    const y = player.state.y - camera.y;
    const s = player.state;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(13,11,20,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const bob = Math.sin(time * 8) * (Math.hypot(s.vx, s.vy) > 4 ? 1.2 : 0.4);
    ctx.translate(0, bob);
    if (s.dodge > 0) {
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = PALETTE.grey;
      ctx.beginPath();
      ctx.ellipse(-Math.cos(s.facing) * 10, -Math.sin(s.facing) * 10, 9, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // cloak
    ctx.fillStyle = s.hurt > 0 ? PALETTE.rust : '#2b2f3a';
    ctx.beginPath();
    ctx.moveTo(-9, 12);
    ctx.lineTo(-7, -10);
    ctx.quadraticCurveTo(0, -18, 7, -10);
    ctx.lineTo(9, 12);
    ctx.quadraticCurveTo(0, 16, -9, 12);
    ctx.fill();
    // hood
    ctx.fillStyle = '#363c4a';
    ctx.beginPath();
    ctx.arc(0, -13, 8, Math.PI, 0);
    ctx.fill();
    // face shadow and the lantern
    ctx.fillStyle = '#0d0b14';
    ctx.beginPath();
    ctx.arc(0, -12, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.emberHot;
    ctx.beginPath();
    ctx.arc(0, -12, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,138,60,0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.quadraticCurveTo(0, -20, 7, -10);
    ctx.stroke();
    // the held tool, aimed where the mouse is
    ctx.rotate(s.aim - s.facing + s.facing);
    ctx.strokeStyle = '#c9b98a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    const reach = s.tool === 'spear' ? 26 : s.tool === 'axe' ? 16 : 12;
    ctx.lineTo(7 + reach, 0);
    ctx.stroke();
    if (s.tool === 'axe') {
      ctx.fillStyle = '#8d8794';
      ctx.fillRect(7 + reach - 2, -6, 5, 12);
    }
    if (s.tool === 'spear') {
      ctx.fillStyle = '#b9b3c0';
      ctx.beginPath();
      ctx.moveTo(7 + reach, -3);
      ctx.lineTo(7 + reach + 9, 0);
      ctx.lineTo(7 + reach, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // the lantern hangs at the hip; its light is punched into the night in drawLighting
    const lantern = { x: x + Math.cos(s.aim + 2.2) * 8, y: y + Math.sin(s.aim + 2.2) * 8 };
    ctx.fillStyle = s.fuel > 0 ? PALETTE.emberHot : '#4c4952';
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // swing arc
    if (s.swing > 0) {
      const t = 1 - s.swing / TUNING.swingTime;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.aim);
      ctx.strokeStyle = `rgba(255,210,122,${0.8 * (1 - t)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 34 + t * 14, -0.7, 0.5);
      ctx.stroke();
      ctx.restore();
    }
    void daynight;
  }

  /** drawWeather: drifting ash, fen rain, glass shimmer, and the embers off a fire. */
  function drawWeather(world, daynight, dt) {
    const biome = world.biomeAt(camera.x + W / 2, camera.y + H / 2);
    const rate = biome.weather === 'rain' ? 32 : biome.weather === 'ash' ? 14 : 8;
    for (let i = 0; i < rate * dt * 60; i += 1) {
      if (particles.length > 240) break;
      particles.push({
        x: camera.x + frameRandom() * W,
        y: camera.y + frameRandom() * H,
        vx: biome.weather === 'rain' ? 40 : 10,
        vy: biome.weather === 'rain' ? 420 : 26,
        life: 1,
        kind: biome.weather,
        size: biome.weather === 'ash' ? 1.6 : 1.1,
      });
    }
    ctx.save();
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * (p.kind === 'rain' ? 1.6 : 0.4);
      if (p.kind === 'rain') p.y += 4;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      const sx = p.x - camera.x;
      const sy = p.y - camera.y;
      if (sx < -10 || sy < -10 || sx > W + 10 || sy > H + 10) continue;
      if (p.kind === 'rain') {
        ctx.strokeStyle = `rgba(160,220,210,${0.28 * p.life})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 1, sy + 7);
        ctx.stroke();
      } else if (p.kind === 'shimmer') {
        ctx.fillStyle = `rgba(180,150,220,${0.3 * p.life})`;
        ctx.fillRect(sx, sy, p.size, p.size * 0.6);
      } else {
        ctx.fillStyle = `rgba(239,230,210,${0.34 * p.life})`;
        ctx.fillRect(sx, sy, p.size, p.size);
      }
    }
    ctx.restore();
    void daynight;
  }

  /**
   * drawLighting: fill an overlay with the phase's colour, punch holes at every light, and
   * lay it over the frame. At day the fill is invisible; at night it is the whole mood.
   */
  function drawLighting(world, player, building, daynight) {
    const dark = daynight.darkness();
    if (dark <= 0.01) {
      drawGrade(dark);
      return;
    }
    lctx.clearRect(0, 0, W, H);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(58,66,104,${0.1 * dark})`;
    lctx.fillRect(0, 0, W, H);
    lctx.fillStyle = `rgba(20,17,38,${Math.min(0.5, 0.07 + dark * 0.4)})`;
    lctx.fillRect(0, 0, W, H);
    lctx.globalCompositeOperation = 'destination-out';
    // the player's lantern: a warm pocket that shrinks to nothing as the fuel runs out
    const px = player.state.x - camera.x;
    const py = player.state.y - camera.y;
    const fuel = player.state.fuel / 100;
    if (fuel > 0) {
      const radius = 210 + fuel * 190 + Math.sin(time * 3) * 5;
      radial(lctx, px, py, radius, 0.99);
    }
    for (const structure of building.structures) {
      if (!structure.alive || structure.light <= 0) continue;
      const sx = structure.x - camera.x;
      const sy = structure.y - camera.y;
      if (sx < -400 || sy < -400 || sx > W + 400 || sy > H + 400) continue;
      radial(lctx, sx, sy, structure.light * 1.25, 0.95);
    }
    for (const node of world.nodes) {
      if (!node.alive || node.kind !== 'embervent') continue;
      const sx = node.x - camera.x;
      const sy = node.y - camera.y;
      if (sx < -200 || sy < -200 || sx > W + 200 || sy > H + 200) continue;
      radial(lctx, sx, sy, node.radius * 5.5, 0.5);
    }
    const hx = world.hearth.x - camera.x;
    const hy = world.hearth.y - camera.y;
    radial(lctx, hx, hy, 210 + daynight.wardStrength() * 150, 0.95);
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
    drawGrade(dark);
    drawNightVignette(dark, player);
  }

  /**
   * drawEmberGlow: the light a fire throws ON things, not just the absence of dark. A warm
   * additive pass in world space: fires and the lantern bounce ember colour onto the ground,
   * the palisade and the beast in front of them, which is what makes a night frame read.
   */
  function drawEmberGlow(world, player, building, daynight) {
    const dark = daynight.darkness();
    if (dark < 0.15) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const strength = Math.min(1, dark * 0.9);
    const sources = [];
    const s = player.state;
    if (s.fuel > 0) sources.push({ x: s.x - camera.x, y: s.y - camera.y, r: 120 + (s.fuel / 100) * 90, a: 0.16 });
    for (const structure of building.structures) {
      if (!structure.alive || structure.light <= 0) continue;
      sources.push({ x: structure.x - camera.x, y: structure.y - camera.y, r: structure.light * 0.9, a: 0.2 });
    }
    sources.push({ x: world.hearth.x - camera.x, y: world.hearth.y - camera.y, r: 170 + daynight.wardStrength() * 120, a: 0.22 });
    for (const node of world.nodes) {
      if (!node.alive || node.kind !== 'embervent') continue;
      const x = node.x - camera.x;
      const y = node.y - camera.y;
      if (x < -120 || y < -120 || x > W + 120 || y > H + 120) continue;
      sources.push({ x, y, r: node.radius * 6, a: 0.1 });
    }
    for (const source of sources) {
      if (source.x < -320 || source.y < -320 || source.x > W + 320 || source.y > H + 320) continue;
      const grad = ctx.createRadialGradient(source.x, source.y, 2, source.x, source.y, source.r);
      grad.addColorStop(0, `rgba(255,196,120,${Math.min(0.42, source.a * strength * 1.35)})`);
      grad.addColorStop(0.45, `rgba(255,138,60,${Math.min(0.2, source.a * strength * 0.8)})`);
      grad.addColorStop(1, 'rgba(255,138,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(source.x, source.y, source.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function radial(target, x, y, radius, strength) {
    const grad = target.createRadialGradient(x, y, radius * 0.12, x, y, radius);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.55})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    target.fillStyle = grad;
    target.beginPath();
    target.arc(x, y, radius, 0, Math.PI * 2);
    target.fill();
  }

  /** drawGrade: the dusk indigo wash that sits over the whole frame as the sun goes. */
  function drawGrade(dark) {
    if (dark <= 0) return;
    ctx.save();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgba(26,23,48,${0.14 * dark})`);
    grad.addColorStop(0.5, `rgba(42,36,48,${0.07 * dark})`);
    grad.addColorStop(1, `rgba(13,11,20,${0.18 * dark})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  /** drawNightVignette: the edges crawl when dread is high, and close in when health is low. */
  function drawNightVignette(dark, player) {
    const dread = (player.state.dread / 100) * dark;
    const hurt = 1 - player.state.health / 100;
    const strength = Math.min(0.8, 0.14 + dread * 0.42 + hurt * 0.2);
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.85);
    grad.addColorStop(0, 'rgba(13,11,20,0)');
    grad.addColorStop(0.65, `rgba(13,11,20,${strength * 0.55})`);
    grad.addColorStop(1, `rgba(13,11,20,${strength})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    if (dread > 0.35) {
      ctx.save();
      ctx.globalAlpha = (dread - 0.35) * 0.9;
      ctx.strokeStyle = PALETTE.violet;
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i += 1) {
        const ang = time * 0.4 + i * 0.9;
        const x = W / 2 + Math.cos(ang) * (W * 0.48);
        const y = H / 2 + Math.sin(ang) * (H * 0.46);
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, H * 0.4 + Math.sin(time * 2 + i) * 12, ang, ang + 0.25);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * drawFrame: one complete frame, in order: ground, structures under the beasts, beasts,
   * the player, weather, lighting, then the HUD (which main.js draws so it stays crisp).
   */
  function drawWorld(world, player, building, beasts, daynight, dt) {
    time += dt;
    ctx.save();
    const sx = (frameRandom() - 0.5) * shake * 10;
    const sy = (frameRandom() - 0.5) * shake * 10;
    ctx.translate(sx, sy);
    drawGround(world);
    drawHearth(world, daynight);
    drawSpire(world, daynight.state.victory);
    drawNodes(world);
    drawStructures(building, daynight);
    drawBeasts(beasts);
    drawPlayer(player, daynight);
    drawWeather(world, daynight, dt);
    drawLighting(world, player, building, daynight);
    drawEmberGlow(world, player, building, daynight);
    ctx.restore();
  }

  /** drawTitle: the cover. The live world stays behind it, dimmed, HUD and all. */
  function drawTitle(world, player, building, beasts, daynight, best) {
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.16)';
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(W / 2, 300, 40, W / 2, 300, 620);
    grad.addColorStop(0, 'rgba(255,138,60,0.2)');
    grad.addColorStop(1, 'rgba(255,138,60,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 92px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText('EMBERWICK', W / 2 + 4, 214);
    const hot = ctx.createLinearGradient(W / 2 - 300, 150, W / 2 + 300, 230);
    hot.addColorStop(0, PALETTE.ember);
    hot.addColorStop(0.5, PALETTE.emberHot);
    hot.addColorStop(1, PALETTE.rust);
    ctx.fillStyle = hot;
    ctx.fillText('EMBERWICK', W / 2, 210);
    ctx.font = 'bold 21px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText('14 nights  ·  3 biomes  ·  9 gloam-beasts  ·  24 blueprints  ·  30 feats', W / 2, 252);
    ctx.font = '14px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(239,230,210,0.82)';
    ctx.fillText('The sun failed. Feed the Hearthlight, or the dark eats you.', W / 2, 282);
    ctx.fillStyle = 'rgba(239,230,210,0.6)';
    ctx.fillText('Gather by day · craft and build by dusk · fight and feed the ward all night', W / 2, 304);

    ctx.fillStyle = 'rgba(13,11,20,0.72)';
    ctx.fillRect(W / 2 - 300, 336, 600, 178);
    ctx.strokeStyle = 'rgba(255,138,60,0.4)';
    ctx.strokeRect(W / 2 - 300, 336, 600, 178);
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.textAlign = 'left';
    const rows = [
      ['WASD', 'walk the wick, Shift to sprint'],
      ['SPACE', 'dodge roll (stamina, brief i-frames)'],
      ['LMB', 'swing at beasts and nodes'],
      ['RMB', 'place the selected buildable'],
      ['E', 'feed the Hearthlight (3 ember)'],
      ['C / TAB', 'codex of 24 blueprints · big map'],
      ['1-6', 'hotbar slots · Q eat · F repair'],
    ];
    let ry = 362;
    for (const [key, what] of rows) {
      ctx.fillStyle = PALETTE.emberHot;
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillText(key, W / 2 - 276, ry);
      ctx.fillStyle = 'rgba(239,230,210,0.8)';
      ctx.font = '12px ui-monospace, monospace';
      ctx.fillText(what, W / 2 - 176, ry);
      ry += 21;
    }
    ctx.textAlign = 'center';
    const pulse = 0.6 + Math.sin(time * 3.4) * 0.4;
    ctx.font = 'bold 17px ui-monospace, monospace';
    ctx.fillStyle = `rgba(255,210,122,${pulse})`;
    ctx.fillText('PRESS ENTER OR CLICK TO KEEP THE WICK', W / 2, 552);
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(239,230,210,0.6)';
    ctx.fillText(`nights kept: ${best.bestNights}  ·  feats: ${best.feats}/${best.featTotal}  ·  seed ${world.seedValue}`, W / 2, 578);
    ctx.restore();
    void player;
    void building;
    void beasts;
    void daynight;
  }

  /** drawPaused: the pause veil and the line that says how to come back. */
  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(13,11,20,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillText('THE WICK WAITS', W / 2, H / 2 - 10);
    ctx.font = '14px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText('ESC to keep going · R to abandon the run', W / 2, H / 2 + 26);
    ctx.restore();
  }

  /** drawEnd: win or lose, the run's numbers and the feats it earned. */
  function drawEnd(summary, won) {
    ctx.save();
    ctx.fillStyle = won ? 'rgba(13,11,20,0.78)' : 'rgba(13,11,20,0.86)';
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(W / 2, 240, 20, W / 2, 240, 520);
    grad.addColorStop(0, won ? 'rgba(255,210,122,0.26)' : 'rgba(163,64,47,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px ui-monospace, monospace';
    ctx.fillStyle = won ? PALETTE.emberHot : PALETTE.rust;
    ctx.fillText(won ? 'THE BEACON BURNS' : 'THE DARK TAKES YOU', W / 2, 178);
    ctx.font = '15px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText(won ? 'fourteen nights kept, and the Spire relit' : `the Hearthlight went out on night ${summary.nightsSurvived + 1}`, W / 2, 208);

    ctx.fillStyle = 'rgba(13,11,20,0.7)';
    ctx.fillRect(W / 2 - 480, 236, 440, 300);
    ctx.fillRect(W / 2 + 40, 236, 440, 300);
    ctx.strokeStyle = 'rgba(255,138,60,0.35)';
    ctx.strokeRect(W / 2 - 480, 236, 440, 300);
    ctx.strokeRect(W / 2 + 40, 236, 440, 300);

    ctx.textAlign = 'left';
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.emberHot;
    ctx.fillText('THE RUN', W / 2 - 456, 264);
    const stats = [
      ['nights survived', `${summary.nightsSurvived} / ${summary.totalNights}`],
      ['beasts slain', summary.kills],
      ['hearth feedings', summary.hearthFeeds],
      ['structures raised', summary.built],
      ['blueprints crafted', summary.crafts],
      ['nodes stripped', summary.nodesCleared],
      ['wood', summary.gathered.wood ?? 0],
      ['fiber', summary.gathered.fiber ?? 0],
      ['stone', summary.gathered.stone ?? 0],
      ['ember', summary.gathered.ember ?? 0],
      ['glass', summary.gathered.glass ?? 0],
      ['hide', summary.gathered.hide ?? 0],
      ['ground covered', `${Math.round(summary.distanceTravelled)} m`],
      ['flawless nights', summary.flawlessNights],
    ];
    let y = 292;
    for (const [label, value] of stats) {
      ctx.font = '12px ui-monospace, monospace';
      ctx.fillStyle = 'rgba(239,230,210,0.62)';
      ctx.fillText(label, W / 2 - 456, y);
      ctx.fillStyle = PALETTE.bone;
      ctx.textAlign = 'right';
      ctx.fillText(String(value), W / 2 - 64, y);
      ctx.textAlign = 'left';
      y += 17;
    }

    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillStyle = PALETTE.emberHot;
    ctx.textAlign = 'left';
    ctx.fillText(`FEATS ${summary.feats.length} / ${summary.featTotal}`, W / 2 + 64, 264);
    ctx.font = '12px ui-monospace, monospace';
    let fy = 288;
    let col = 0;
    ctx.fillStyle = 'rgba(239,230,210,0.85)';
    for (const feat of summary.featList) {
      if (col === 18) {
        col = 0;
        fy = 288;
        ctx.fillStyle = PALETTE.bone;
      }
      ctx.fillStyle = feat.earned ? PALETTE.emberHot : 'rgba(239,230,210,0.22)';
      ctx.fillText(`${feat.earned ? '✦' : '·'} ${feat.name}`, W / 2 + 64 + Math.floor(col / 9) * 210, 288 + (col % 9) * 18);
      col += 1;
    }
    ctx.textAlign = 'center';
    const pulse = 0.6 + Math.sin(time * 3) * 0.4;
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillStyle = `rgba(255,210,122,${pulse})`;
    ctx.fillText(won ? 'PRESS K TO KEEP THE WICK (ENDLESS) · R FOR A NEW RUN' : 'PRESS R TO RUN AGAIN', W / 2, 590);
    ctx.restore();
  }

  function reset(world) {
    bakeTerrain(world);
    particles.length = 0;
  }

  return {
    ctx,
    drawWorld,
    drawTitle,
    drawPaused,
    drawEnd,
    updateCamera,
    snapCamera,
    addShake,
    reset,
    bakeTerrain,
    drawNightVignette,
    drawGrade,
    get camera() {
      return camera;
    },
    get shakeAmount() {
      return shake;
    },
    setTime(value) {
      time = value;
    },
  };
}
