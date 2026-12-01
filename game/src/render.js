// render.js — everything the player sees: the hollow under a moving sky,
// the things gathered and built, Wren and the wolves, firelight cut into the
// dark, rain, and a HUD drawn in the same hand as the world (chunky shapes,
// cream text, ember orange). Nothing here changes the game; it only draws
// the state main.js hands it.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, TILE,
  DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, CYCLE_SECONDS,
  FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS, COLORS,
} from './config.js';
import { gridHash } from './random.js';
import { isLit, BUILD_NAMES, costText } from './crafting.js';

// Where in the cycle are we, and how dark is it? t runs 0..CYCLE_SECONDS.
export function phaseAt(t) {
  if (t < DAY_SECONDS) return { name: 'day', dark: 0, label: 'Day' };
  if (t < DAY_SECONDS + DUSK_SECONDS) {
    const k = (t - DAY_SECONDS) / DUSK_SECONDS;
    return { name: 'dusk', dark: k * 0.85, label: 'Dusk' };
  }
  if (t < DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS) return { name: 'night', dark: 0.88, label: 'Night' };
  const k = (t - DAY_SECONDS - DUSK_SECONDS - NIGHT_SECONDS) / (CYCLE_SECONDS - DAY_SECONDS - DUSK_SECONDS - NIGHT_SECONDS);
  return { name: 'dawn', dark: 0.88 * (1 - k), label: 'Dawn' };
}

export function clampCamera(px, py) {
  return {
    x: Math.min(WORLD_W - VIEW_W, Math.max(0, px - VIEW_W / 2)),
    y: Math.min(WORLD_H - VIEW_H, Math.max(0, py - VIEW_H / 2)),
    w: VIEW_W, h: VIEW_H,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function bar(ctx, x, y, w, h, frac, fill, back = 'rgba(12,14,24,0.72)') {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  if (frac > 0) {
    roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

// The sky is a full-screen gradient behind everything, and the ground is the
// hollow floor: two greens chequered by tile, a dirt clearing, the pond.
function drawGround(ctx, cam, phase, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (phase.name === 'day') { sky.addColorStop(0, '#79a6d2'); sky.addColorStop(1, '#a8c6e0'); }
  else if (phase.name === 'night') { sky.addColorStop(0, '#141a38'); sky.addColorStop(1, '#232c52'); }
  else { sky.addColorStop(0, '#5a5f92'); sky.addColorStop(1, '#c97a4a'); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const x0 = Math.floor(cam.x / TILE) * TILE;
  const y0 = Math.floor(cam.y / TILE) * TILE;
  for (let wy = y0; wy < cam.y + VIEW_H + TILE; wy += TILE) {
    for (let wx = x0; wx < cam.x + VIEW_W + TILE; wx += TILE) {
      const gx = wx / TILE;
      const gy = wy / TILE;
      ctx.fillStyle = (gx + gy) % 2 === 0 ? COLORS.grassDay : COLORS.grassDark;
      ctx.fillRect(wx - cam.x, wy - cam.y, TILE, TILE);
      const h = gridHash(gx, gy);
      if (h > 0.72) {
        // a tuft of grass or a tiny flower, fixed to its tile
        ctx.strokeStyle = COLORS.pineLight;
        ctx.lineWidth = 2;
        const tx = wx - cam.x + 8 + h * 22;
        const ty = wy - cam.y + 30;
        ctx.beginPath();
        ctx.moveTo(tx, ty); ctx.lineTo(tx - 3, ty - 8);
        ctx.moveTo(tx + 4, ty); ctx.lineTo(tx + 5, ty - 9);
        ctx.stroke();
        if (h > 0.93) {
          ctx.fillStyle = '#e8e3f2';
          ctx.beginPath(); ctx.arc(tx + 2, ty - 10, 2.6, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  // the camp clearing: worn dirt where the fire-keeper works
  ctx.fillStyle = COLORS.dirt;
  ctx.beginPath();
  ctx.ellipse(world.clearing.x - cam.x, world.clearing.y - cam.y, world.clearing.r, world.clearing.r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath();
  ctx.ellipse(world.clearing.x - cam.x, world.clearing.y - cam.y, world.clearing.r * 0.7, world.clearing.r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // the pond
  ctx.fillStyle = '#2c5878';
  ctx.beginPath();
  ctx.ellipse(world.pond.x - cam.x, world.pond.y - cam.y, world.pond.r + 8, (world.pond.r + 8) * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(world.pond.x - cam.x, world.pond.y - cam.y, world.pond.r, world.pond.r * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
}

function shadow(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(10,16,8,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawNode(ctx, node, cam, time) {
  const x = node.x - cam.x;
  const y = node.y - cam.y;
  if (x < -90 || y < -110 || x > VIEW_W + 90 || y > VIEW_H + 60) return;
  const sway = Math.sin(time * 1.4 + node.sway) * 2.2;
  shadow(ctx, x, y + 6, node.radius);

  if (node.kind === 'tree') {
    if (node.stock <= 0) {
      ctx.fillStyle = COLORS.trunk;
      ctx.fillRect(x - 6, y - 8, 12, 14);
      ctx.fillStyle = '#c8a06a';
      ctx.beginPath(); ctx.ellipse(x, y - 8, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const s = node.scale;
    ctx.fillStyle = COLORS.trunk;
    ctx.fillRect(x - 4 * s, y - 16 * s, 8 * s, 22 * s);
    const tiers = [30, 23, 15];
    tiers.forEach((half, i) => {
      const ty = y - 14 * s - i * 17 * s;
      ctx.fillStyle = i % 2 ? COLORS.pineLight : COLORS.pineDark;
      ctx.beginPath();
      ctx.moveTo(x - half * s + sway * (i + 1) * 0.4, ty);
      ctx.lineTo(x + half * s + sway * (i + 1) * 0.4, ty);
      ctx.lineTo(x + sway * (i + 1) * 0.55, ty - 26 * s);
      ctx.closePath();
      ctx.fill();
    });
  } else if (node.kind === 'rock') {
    const s = node.scale * (node.stock <= 0 ? 0.45 : 1);
    ctx.fillStyle = COLORS.rockDark;
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y + 6);
    ctx.lineTo(x - 12 * s, y - 12 * s);
    ctx.lineTo(x + 4 * s, y - 18 * s);
    ctx.lineTo(x + 19 * s, y - 4 * s);
    ctx.lineTo(x + 16 * s, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 12 * s);
    ctx.lineTo(x + 4 * s, y - 18 * s);
    ctx.lineTo(x + 10 * s, y - 2 * s);
    ctx.lineTo(x - 4 * s, y + 2 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    // berry bush: soft green mounds, red dots while it carries fruit
    ctx.fillStyle = COLORS.berryLeaf;
    for (const [ox, oy, r] of [[-11, 0, 13], [10, 1, 12], [0, -8, 13]]) {
      ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#4c8157';
    ctx.beginPath(); ctx.arc(x - 4, y - 5, 9, 0, Math.PI * 2); ctx.fill();
    if (node.stock > 0) {
      ctx.fillStyle = COLORS.berry;
      const spots = [[-10, -6], [6, -11], [11, 3], [-2, 2], [3, -4]];
      for (let i = 0; i < node.stock + 1 && i < spots.length; i++) {
        ctx.beginPath(); ctx.arc(x + spots[i][0], y + spots[i][1], 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawFlame(ctx, x, y, size, time, seed) {
  const flick = 1 + Math.sin(time * 11 + seed) * 0.13 + Math.sin(time * 23 + seed * 2) * 0.07;
  const h = size * flick;
  ctx.fillStyle = COLORS.ember;
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.5, size * 0.42, h * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.emberHot;
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.32, size * 0.22, h * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBuilding(ctx, b, cam, time) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  if (x < -80 || y < -80 || x > VIEW_W + 80 || y > VIEW_H + 80) return;
  shadow(ctx, x, y + 8, b.radius);

  if (b.kind === 'campfire') {
    // a ring of stones and crossed logs; the flame lives and dies by fuel
    ctx.fillStyle = COLORS.rockDark;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 24, y + Math.sin(a) * 10, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = COLORS.trunk;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x - 13, y + 4); ctx.lineTo(x + 13, y - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 13, y - 4); ctx.lineTo(x + 13, y + 4); ctx.stroke();
    if (b.fuel > 0) drawFlame(ctx, x, y - 2, 26 * (0.45 + 0.55 * (b.fuel / 100)), time, b.x);
    else {
      ctx.fillStyle = 'rgba(200,200,210,0.5)';
      ctx.beginPath(); ctx.arc(x, y - 4, 4, 0, Math.PI * 2); ctx.fill();
    }
    // a thin fuel gauge so the player can plan the night
    bar(ctx, x - 22, y + 18, 44, 6, b.fuel / 100, COLORS.ember);
  } else if (b.kind === 'fence') {
    ctx.fillStyle = COLORS.wood;
    ctx.fillRect(x - 19, y - 16, 6, 30);
    ctx.fillRect(x + 13, y - 16, 6, 30);
    ctx.fillStyle = '#8f6a42';
    ctx.fillRect(x - 22, y - 12, 44, 7);
    ctx.fillRect(x - 22, y + 1, 44, 7);
    if (b.hp < b.maxHp * 0.55) {
      ctx.strokeStyle = 'rgba(40,26,16,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 12); ctx.lineTo(x - 2, y - 5); ctx.lineTo(x - 9, y + 1);
      ctx.moveTo(x + 10, y + 1); ctx.lineTo(x + 4, y + 8);
      ctx.stroke();
    }
  } else {
    // torch: a tilted pole with a wrapped, burning head
    ctx.strokeStyle = COLORS.trunk;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 4, y + 14); ctx.lineTo(x + 3, y - 12); ctx.stroke();
    ctx.fillStyle = '#7a4b28';
    ctx.beginPath(); ctx.ellipse(x + 4, y - 14, 6, 8, 0.3, 0, Math.PI * 2); ctx.fill();
    if (b.fuel > 0) drawFlame(ctx, x + 4, y - 16, 15, time, b.y);
  }
}

// Wren: a small keeper in a rust-red coat and cream scarf, stick in hand.
// The swing is a pale arc in front of her while swingTimer runs down.
function drawPlayer(ctx, p, cam, time) {
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  shadow(ctx, x, y + 12, 14);
  const bob = Math.sin(p.stepPhase) * (Math.hypot(p.vx, p.vy) > 10 ? 1.6 : 0.5);

  // the stick, swung or resting
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (p.swingTimer > 0) {
    const k = 1 - p.swingTimer / 0.22;
    const a = (-0.9 + k * 1.9) * p.facing;
    ctx.beginPath();
    ctx.moveTo(x + p.facing * 8, y - 4 + bob);
    ctx.lineTo(x + p.facing * 8 + Math.sin(a) * 26, y - 4 + bob - Math.cos(a) * 26 + 10);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,214,0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(x + p.facing * 10, y - 2 + bob, 30, p.facing > 0 ? -1.2 + k * 1.8 : Math.PI - 0.6 - k * 1.8, p.facing > 0 ? -0.4 + k * 1.8 : Math.PI + 0.4 - k * 1.8, p.facing < 0);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x + p.facing * 9, y - 2 + bob);
    ctx.lineTo(x + p.facing * 15, y + 10 + bob);
    ctx.stroke();
  }

  // coat, scarf, head, hood
  ctx.fillStyle = COLORS.coat;
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 13);
  ctx.quadraticCurveTo(x - 13, y - 12 + bob, x, y - 14 + bob);
  ctx.quadraticCurveTo(x + 13, y - 12 + bob, x + 11, y + 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.coatDark;
  ctx.fillRect(x - 11, y + 9, 22, 4);
  ctx.fillStyle = '#f0e3c8';
  ctx.fillRect(x - 8, y - 13 + bob, 16, 5);
  ctx.fillStyle = COLORS.skin;
  ctx.beginPath(); ctx.arc(x, y - 19 + bob, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d3a22';
  ctx.beginPath(); ctx.arc(x, y - 22 + bob, 8.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - 8.5, y - 22 + bob, 17, 3);

  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,70,50,${Math.min(0.5, p.hurtFlash)})`;
    ctx.beginPath(); ctx.arc(x, y - 6, 22, 0, Math.PI * 2); ctx.fill();
  }
}

// An ember-wolf: slate body, ember eyes, a tail that never wags.
function drawWolf(ctx, w, cam, time) {
  const x = w.x - cam.x;
  const y = w.y - cam.y;
  if (x < -70 || y < -70 || x > VIEW_W + 70 || y > VIEW_H + 70) return;
  shadow(ctx, x, y + 10, 17);
  const f = w.facing ?? 1;
  const pad = Math.sin(time * 9 + w.wanderPhase * 3) * 2;
  ctx.strokeStyle = COLORS.wolfBody;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - f * 20, y - 12);
  ctx.quadraticCurveTo(x - f * 30, y - 20 + pad, x - f * 26, y - 6);
  ctx.stroke();
  ctx.fillStyle = COLORS.wolfBody;
  ctx.beginPath(); ctx.ellipse(x, y - 8, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + f * 19, y - 13, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + f * 13, y - 20); ctx.lineTo(x + f * 15, y - 28); ctx.lineTo(x + f * 19, y - 21);
  ctx.moveTo(x + f * 20, y - 21); ctx.lineTo(x + f * 24, y - 28); ctx.lineTo(x + f * 26, y - 19);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c3040';
  ctx.beginPath(); ctx.ellipse(x + f * 27, y - 10, 5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = COLORS.wolfEye;
  ctx.beginPath(); ctx.arc(x + f * 21, y - 14, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,150,80,0.8)';
  ctx.fillRect(x - 14, y - 4, 8, 2);
  ctx.fillRect(x - 2, y - 3, 6, 2);
  if (w.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.75, w.hitFlash)})`;
    ctx.beginPath(); ctx.ellipse(x, y - 8, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// Sparks, leaves and splinters: short-lived dots the game loop spawns.
export class Particles {
  constructor() { this.list = []; }

  burst(x, y, color, count = 8, speed = 90) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.75);
      this.list.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
        life: 0.55, maxLife: 0.55, color, size: 2 + Math.random() * 2.5,
      });
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(ctx, cam) {
    for (const p of this.list) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - cam.x - p.size / 2, p.y - cam.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}

let lightCanvas = null;

// The dark, with holes punched where fire burns. Stars come first, then the
// night overlay with radial light cut out of it, then the rain on top.
function drawNightAndWeather(ctx, cam, phase, buildings, player, time, raining) {
  if (phase.dark <= 0.01) return;
  // stars, fixed to the sky
  ctx.fillStyle = '#e8ecff';
  for (let i = 0; i < 70; i++) {
    const sx = gridHash(i, 7) * VIEW_W;
    const sy = gridHash(3, i) * VIEW_H * 0.7;
    ctx.globalAlpha = phase.dark * (0.35 + 0.4 * gridHash(i, i));
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // a low moon
  ctx.fillStyle = '#e9e4cf';
  ctx.beginPath(); ctx.arc(VIEW_W - 150, 84, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(20,24,50,0.25)';
  ctx.beginPath(); ctx.arc(VIEW_W - 160, 76, 6, 0, Math.PI * 2); ctx.fill();

  if (!lightCanvas) lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_W;
  lightCanvas.height = VIEW_H;
  const lc = lightCanvas.getContext('2d');
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  lc.fillStyle = `rgba(13,16,44,${phase.dark})`;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const punch = (x, y, r, strength) => {
    const g = lc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = g;
    lc.beginPath(); lc.arc(x, y, r, 0, Math.PI * 2); lc.fill();
  };
  for (const b of buildings) {
    if (!isLit(b)) continue;
    const flick = 1 + Math.sin(time * 9 + b.x) * 0.05;
    punch(b.x - cam.x, b.y - cam.y, (b.kind === 'campfire' ? FIRE_LIGHT_RADIUS : TORCH_LIGHT_RADIUS) * flick, 0.92);
  }
  punch(player.x - cam.x, player.y - cam.y, 74, 0.5); // Wren's own small glow
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);

  // warm tint inside the firelight
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of buildings) {
    if (!isLit(b)) continue;
    const r = (b.kind === 'campfire' ? FIRE_LIGHT_RADIUS : TORCH_LIGHT_RADIUS) * 0.8;
    const g = ctx.createRadialGradient(b.x - cam.x, b.y - cam.y, 0, b.x - cam.x, b.y - cam.y, r);
    g.addColorStop(0, 'rgba(255,150,50,0.13)');
    g.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x - cam.x, b.y - cam.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  if (raining) {
    ctx.strokeStyle = 'rgba(190,210,240,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = ((gridHash(i, 21) * (VIEW_W + 200) + time * 620) % (VIEW_W + 200)) - 100;
      const ry = (gridHash(21, i) * VIEW_H + time * 880) % VIEW_H;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke();
  }
}

// The whole world in one call, in paint order: ground, sorted things (by
// their feet, so trees overlap properly), particles, then the dark.
export function drawWorld(ctx, state) {
  const { world, buildings, player, wolves, particles, cam, phase, time, raining } = state;
  drawGround(ctx, cam, phase, world);

  const drawables = [];
  for (const n of world.nodes) drawables.push({ y: n.y + 6, draw: () => drawNode(ctx, n, cam, time) });
  for (const b of buildings) drawables.push({ y: b.y + 8, draw: () => drawBuilding(ctx, b, cam, time) });
  for (const w of wolves) drawables.push({ y: w.y + 10, draw: () => drawWolf(ctx, w, cam, time) });
  drawables.push({ y: player.y + 12, draw: () => drawPlayer(ctx, player, cam, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  if (state.ghost) {
    const g = state.ghost;
    const gx = g.x - cam.x;
    const gy = g.y - cam.y;
    ctx.save();
    ctx.globalAlpha = 0.55;
    drawBuilding(ctx, { kind: g.kind, x: g.x, y: g.y, fuel: 60, hp: 30, maxHp: 30, radius: 24 }, cam, time);
    ctx.restore();
    ctx.strokeStyle = g.ok ? 'rgba(140,255,150,0.9)' : 'rgba(255,90,80,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(gx, gy, 26, 0, Math.PI * 2); ctx.stroke();
    if (g.kind === 'campfire') {
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(gx, gy, FIRE_LIGHT_RADIUS, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  particles.draw(ctx, cam);
  drawNightAndWeather(ctx, cam, phase, buildings, player, time, raining);
}

// Small drawn icons for the inventory and toolbar — no image files anywhere.
export function drawItemIcon(ctx, item, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  if (item === 'wood') {
    ctx.fillStyle = COLORS.wood;
    roundRect(ctx, -s * 0.55, -s * 0.2, s * 1.1, s * 0.4, s * 0.2); ctx.fill();
    ctx.fillStyle = '#c8a06a';
    ctx.beginPath(); ctx.ellipse(s * 0.55, 0, s * 0.18, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'stone') {
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, s * 0.3); ctx.lineTo(-s * 0.2, -s * 0.3); ctx.lineTo(s * 0.3, -s * 0.38);
    ctx.lineTo(s * 0.52, s * 0.1); ctx.lineTo(s * 0.3, s * 0.34);
    ctx.closePath(); ctx.fill();
  } else if (item === 'berry') {
    ctx.fillStyle = COLORS.berryLeaf;
    ctx.beginPath(); ctx.ellipse(0, -s * 0.28, s * 0.3, s * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.berry;
    for (const [ox, oy] of [[-0.22, 0.08], [0.2, 0.02], [0, 0.28]]) {
      ctx.beginPath(); ctx.arc(ox * s, oy * s, s * 0.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (item === 'stew') {
    ctx.fillStyle = '#7a4b28';
    ctx.beginPath(); ctx.arc(0, -s * 0.05, s * 0.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
    ctx.fillStyle = '#d97b3f';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.05, s * 0.5, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.berry;
    ctx.beginPath(); ctx.arc(-s * 0.15, -s * 0.08, s * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7fc46a';
    ctx.beginPath(); ctx.arc(s * 0.18, -s * 0.04, s * 0.09, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'haunch') {
    ctx.fillStyle = '#b0512f';
    ctx.beginPath(); ctx.ellipse(-s * 0.08, -s * 0.08, s * 0.42, s * 0.3, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f0e3c8';
    ctx.lineWidth = s * 0.14;
    ctx.beginPath(); ctx.moveTo(s * 0.12, s * 0.1); ctx.lineTo(s * 0.42, s * 0.38); ctx.stroke();
    ctx.fillStyle = '#f0e3c8';
    ctx.beginPath(); ctx.arc(s * 0.46, s * 0.42, s * 0.13, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

const INVENTORY_ORDER = ['wood', 'stone', 'berry', 'stew', 'haunch'];
const panel = 'rgba(16,18,32,0.78)';
const cream = '#f4ead2';

// The HUD: day and clock top-left over health and hunger, score top-right,
// the inventory along the bottom and the build toolbar above it, a context
// prompt, and a toast line for the day's news.
export function drawHUD(ctx, state) {
  const { player, day, phase, score, selectedBuild, prompt, toast, toastAlpha, affordable } = state;
  ctx.textBaseline = 'middle';

  roundRect(ctx, 18, 16, 300, 104, 12);
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`DAY ${day}`, 34, 38);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = phase.name === 'night' ? '#ff9a5c' : '#cfe0b8';
  ctx.fillText(phase.name === 'night' ? 'Night — wolves hunt' : phase.name === 'day' ? 'Day — gather & build' : phase.label, 118, 38);

  // a small drawn heart for health, a berry for hunger
  ctx.fillStyle = '#e34a3f';
  ctx.beginPath();
  ctx.moveTo(41, 71);
  ctx.bezierCurveTo(28, 58, 44, 50, 41, 60);
  ctx.bezierCurveTo(38, 50, 54, 58, 41, 71);
  ctx.fill();
  bar(ctx, 56, 58, 190, 15, player.health / 100, '#e34a3f');
  drawItemIcon(ctx, 'berry', 41, 93, 17);
  bar(ctx, 56, 86, 190, 15, player.hunger / 100, player.hunger < 25 ? '#e34a3f' : '#e8933a');
  ctx.fillStyle = cream;
  ctx.font = '12px Georgia, serif';
  ctx.fillText('HEALTH', 252, 66);
  ctx.fillText('HUNGER', 252, 94);

  roundRect(ctx, VIEW_W - 218, 16, 200, 52, 12);
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${score}`, VIEW_W - 36, 43);
  ctx.textAlign = 'left';

  if (toast && toastAlpha > 0) {
    ctx.globalAlpha = Math.min(1, toastAlpha);
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd9a0';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 8;
    ctx.fillText(toast, VIEW_W / 2, 52);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  // inventory: five slots along the bottom
  const slot = 62;
  const invW = INVENTORY_ORDER.length * (slot + 8) - 8;
  let ix = (VIEW_W - invW) / 2;
  const iy = VIEW_H - slot - 14;
  for (const item of INVENTORY_ORDER) {
    roundRect(ctx, ix, iy, slot, slot, 10);
    ctx.fillStyle = panel;
    ctx.fill();
    drawItemIcon(ctx, item, ix + slot / 2, iy + slot / 2 - 5, 30);
    ctx.fillStyle = cream;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(player.inventory[item] ?? 0), ix + slot / 2, iy + slot - 11);
    ix += slot + 8;
  }
  ctx.textAlign = 'left';

  // build toolbar: three slots above the inventory, keys 1-3
  const kinds = ['campfire', 'fence', 'torch'];
  const bw = 148;
  let bx = (VIEW_W - (kinds.length * (bw + 10) - 10)) / 2;
  const by = iy - 64;
  kinds.forEach((kind, i) => {
    roundRect(ctx, bx, by, bw, 54, 10);
    ctx.fillStyle = selectedBuild === kind ? 'rgba(94,58,24,0.9)' : panel;
    ctx.fill();
    if (selectedBuild === kind) {
      ctx.strokeStyle = COLORS.ember;
      ctx.lineWidth = 2;
      roundRect(ctx, bx, by, bw, 54, 10);
      ctx.stroke();
    }
    ctx.fillStyle = affordable[kind] ? cream : 'rgba(244,234,210,0.45)';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`${i + 1} ${BUILD_NAMES[kind]}`, bx + 10, by + 16);
    ctx.font = '12.5px Georgia, serif';
    ctx.fillText(costText(kind), bx + 10, by + 38);
    bx += bw + 10;
  });

  if (prompt) {
    ctx.font = 'bold 17px Georgia, serif';
    const w = ctx.measureText(prompt).width + 30;
    roundRect(ctx, (VIEW_W - w) / 2, by - 42, w, 32, 16);
    ctx.fillStyle = 'rgba(16,18,32,0.85)';
    ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.textAlign = 'center';
    ctx.fillText(prompt, VIEW_W / 2, by - 25);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = 'rgba(244,234,210,0.75)';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('WASD move · E gather / use · Space swing stick · Q eat berry · R eat stew · F cook at a fire', 18, VIEW_H - 20);
}

// The title screen: the game's name over its own world at dusk, the whole
// loop explained in five lines, and how to start.
export function drawTitleScreen(ctx, time) {
  ctx.fillStyle = 'rgba(10,10,24,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.shadowColor = 'rgba(255,140,40,0.55)';
  ctx.shadowBlur = 34;
  ctx.fillText('EMBERWAKE', VIEW_W / 2, 218);
  ctx.shadowBlur = 0;
  ctx.fillStyle = cream;
  ctx.font = 'italic 23px Georgia, serif';
  ctx.fillText('a fire-keeper’s survival in the hollow', VIEW_W / 2, 262);

  ctx.font = '19px Georgia, serif';
  const lines = [
    'By day: chop wood, chip stone, pick berries — and eat before you starve.',
    'Build a campfire, fences and torches while the light lasts.',
    'By night the ember-wolves come. Firelight is the only wall they fear.',
    'Feed the fire with logs, cook berries into stew, and see the dawn.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 330 + i * 32));

  const pulse = 0.75 + Math.sin(time * 3) * 0.25;
  ctx.globalAlpha = pulse;
  roundRect(ctx, VIEW_W / 2 - 170, 508, 340, 62, 14);
  ctx.fillStyle = '#8a4b1f';
  ctx.fill();
  ctx.fillStyle = '#ffe9c4';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('Click or press Enter to begin', VIEW_W / 2, 540);
  ctx.globalAlpha = 1;
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = 'rgba(244,234,210,0.8)';
  ctx.fillText('WASD / arrows move · E gather & use · Space swing · 1-3 choose a building, click to place it', VIEW_W / 2, 612);
  ctx.textAlign = 'left';
}

// The end screen: how long the fire was kept, and everything it bought.
export function drawGameOverScreen(ctx, stats) {
  ctx.fillStyle = 'rgba(8,8,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff9a5c';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('THE HOLLOW GOES DARK', VIEW_W / 2, 250);
  ctx.fillStyle = cream;
  ctx.font = '21px Georgia, serif';
  ctx.fillText(`Wren kept the fire for ${stats.days} ${stats.days === 1 ? 'day' : 'days'}`, VIEW_W / 2, 310);
  ctx.font = '19px Georgia, serif';
  ctx.fillText(`Gathered ${stats.gathered} · Built ${stats.built} · Wolves driven off ${stats.wolves}`, VIEW_W / 2, 352);
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillStyle = '#ffd9a0';
  ctx.fillText(`SCORE ${stats.score}`, VIEW_W / 2, 404);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = cream;
  ctx.fillText('Click or press Enter to wake again', VIEW_W / 2, 470);
  ctx.textAlign = 'left';
}
