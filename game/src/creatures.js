// creatures.js — the two living things in the hollow: Wren the fire-keeper
// (health, hunger, a small inventory, a swinging stick) and the ember-wolves
// that come with the dark and will not cross a lit fire's glow.

import { WORLD_W, WORLD_H, WOLF_SPEED, WOLF_HEALTH, FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS } from './config.js';
import { isLit } from './crafting.js';

export function makePlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    radius: 14,
    speed: 175,
    facing: 1,                 // 1 right, -1 left
    health: 100,
    hunger: 100,
    inventory: { wood: 0, stone: 0, berry: 0, stew: 0, haunch: 0 },
    gathered: 0,
    built: 0,
    swingTimer: 0,             // seconds left in the current stick swing
    swingCooldown: 0,
    hurtFlash: 0,
    stepPhase: 0,
  };
}

export function makeWolf(x, y, rng) {
  return {
    x, y, vx: 0, vy: 0,
    radius: 15,
    health: WOLF_HEALTH,
    state: 'stalk',            // stalk, lunge, chew, flee
    attackCooldown: 0,
    hitFlash: 0,
    wanderPhase: rng.range(0, Math.PI * 2),
    growled: false,
  };
}

// How bright the firelight is at a point: 1 inside a campfire's glow, less at
// a torch, 0 in open dark. Wolves stop at the edge of the light.
export function lightLevelAt(buildings, x, y) {
  let level = 0;
  for (const b of buildings) {
    if (!isLit(b)) continue;
    const radius = b.kind === 'campfire' ? FIRE_LIGHT_RADIUS : TORCH_LIGHT_RADIUS;
    const strength = b.kind === 'campfire' ? 1 : 0.7;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < radius) level = Math.max(level, strength * (1 - d / radius) + 0.25);
  }
  return Math.min(1, level);
}

// One wolf's step: stalk the player through the dark, skid back from
// firelight, chew any fence in the way, and bite when close. Returns events
// the game loop turns into sounds and damage: 'bite', 'chew', 'growl'.
export function updateWolf(wolf, dt, player, world, buildings, time) {
  const events = [];
  wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
  wolf.hitFlash = Math.max(0, wolf.hitFlash - dt * 6);
  wolf.wanderPhase += dt * 2.2;

  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;

  if (!wolf.growled && dist < 330) { wolf.growled = true; events.push('growl'); }

  // A fence between the wolf and its dinner gets chewed first.
  let chewTarget = null;
  for (const b of buildings) {
    if (b.kind !== 'fence') continue;
    if (Math.hypot(b.x - wolf.x, b.y - wolf.y) < b.radius + wolf.radius + 4) { chewTarget = b; break; }
  }

  const lightHere = lightLevelAt(buildings, wolf.x, wolf.y);
  const litHere = lightHere > 0.45;
  let moveX = 0;
  let moveY = 0;

  if (chewTarget) {
    wolf.state = 'chew';
    if (wolf.attackCooldown <= 0) {
      wolf.attackCooldown = 0.8;
      events.push({ type: 'chew', building: chewTarget });
    }
  } else if (litHere && dist > 60) {
    // Held at the edge of the light: circle sideways, and back off whenever
    // it strays deep into the glow, so it patrols the boundary forever
    // instead of slowly spiralling in.
    wolf.state = 'stalk';
    const backOff = lightHere > 0.7 ? 0.5 : 0.06;
    moveX = (-dy / dist) * 0.6 - (dx / dist) * backOff;
    moveY = (dx / dist) * 0.6 - (dy / dist) * backOff;
  } else if (dist > wolf.radius + player.radius + 2) {
    wolf.state = 'stalk';
    moveX = dx / dist;
    moveY = dy / dist;
  } else {
    wolf.state = 'lunge';
    if (wolf.attackCooldown <= 0) {
      wolf.attackCooldown = 0.9;
      events.push({ type: 'bite' });
    }
  }

  const speed = wolf.state === 'chew' ? 0 : WOLF_SPEED * (litHere ? 0.55 : 1);
  const nx = wolf.x + moveX * speed * dt;
  const ny = wolf.y + moveY * speed * dt;
  const clamped = world.clampInside(nx, ny, wolf.radius + 4);
  wolf.x = clamped.x;
  wolf.y = clamped.y;
  if (moveX !== 0) wolf.facing = moveX > 0 ? 1 : -1;
  return events;
}

// A spawn point just outside the camera's view, at the world's dark edge.
export function wolfSpawnPoint(rng, camera) {
  const side = rng.int(0, 3);
  const cx = camera.x + camera.w / 2;
  const cy = camera.y + camera.h / 2;
  const reach = Math.max(camera.w, camera.h) / 2 + 90;
  const spots = [
    { x: cx - reach, y: cy + rng.range(-300, 300) },
    { x: cx + reach, y: cy + rng.range(-300, 300) },
    { x: cx + rng.range(-400, 400), y: cy - reach },
    { x: cx + rng.range(-400, 400), y: cy + reach },
  ];
  const s = spots[side];
  return {
    x: Math.min(WORLD_W - 30, Math.max(30, s.x)),
    y: Math.min(WORLD_H - 30, Math.max(30, s.y)),
  };
}
