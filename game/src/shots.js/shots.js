// shots.js — posed, deterministic scenes for the maker's screenshots, opened
// with ?shot=<name>&seed=<n>. Each scene rebuilds the run from the seed and
// arranges a real moment of play — the camp at midday, a berry bush at work,
// the wolves at the firelight's edge, and the morning it all went wrong —
// then main.js freezes on that frame. Nothing here runs in a normal game.

import { DAY_SECONDS, DUSK_SECONDS } from './config.js';
import { makeBuilding } from './crafting.js';
import { makeWolf } from './creatures.js';
import { clampCamera } from './render.js';

function stockCamp(game, fireFuel) {
  const c = game.world.clearing;
  game.buildings.push(makeBuilding('campfire', c.x - 30, c.y - 26));
  game.buildings[0].fuel = fireFuel;
  game.buildings.push(makeBuilding('fence', c.x - 118, c.y + 42));
  game.buildings.push(makeBuilding('fence', c.x - 118, c.y - 52));
  game.buildings.push(makeBuilding('torch', c.x + 96, c.y + 58));
  game.buildings[3].fuel = 40;
  game.player.built = 4;
}

function pose(game, name) {
  const p = game.player;
  const c = game.world.clearing;
  if (name === 'cover') {
    stockCamp(game, 82);
    p.x = c.x + 52; p.y = c.y + 18; p.facing = -1;
    p.inventory = { wood: 7, stone: 4, berry: 3, stew: 1, haunch: 1 };
    p.health = 92; p.hunger = 68; p.gathered = 23;
    game.day = 2;
    game.score = 385;
    game.cycleT = DAY_SECONDS * 0.45;
    game.say('Day 2 — the camp holds. Tonight, feed the fire', 9999);
  } else if (name === 'day') {
    // at work on the nearest berry bush, mid-morning of the first day
    let bush = null;
    let best = Infinity;
    for (const n of game.world.nodes) {
      if (n.kind !== 'bush') continue;
      const d = Math.hypot(n.x - c.x, n.y - c.y);
      if (d < best) { best = d; bush = n; }
    }
    p.x = bush.x - 30; p.y = bush.y + 16; p.facing = 1;
    p.inventory = { wood: 5, stone: 2, berry: 2, stew: 0, haunch: 0 };
    p.health = 100; p.hunger = 81; p.gathered = 9;
    game.score = 45;
    game.cycleT = DAY_SECONDS * 0.6;
  } else if (name === 'night') {
    stockCamp(game, 55);
    p.x = c.x + 30; p.y = c.y + 6; p.facing = 1;
    p.inventory = { wood: 3, stone: 1, berry: 1, stew: 1, haunch: 0 };
    p.health = 74; p.hunger = 45; p.gathered = 31;
    game.day = 2;
    game.score = 540;
    game.cycleT = DAY_SECONDS + DUSK_SECONDS + 16;   // well into the night
    // the wolves hold at the very edge of the firelight, where the glow
    // still catches their eyes — close enough to read as the threat they are
    const fire = game.buildings[0];
    const w1 = makeWolf(fire.x + 196, fire.y + 66, game.rng);
    w1.facing = -1;
    const w2 = makeWolf(fire.x - 178, fire.y + 128, game.rng);
    w2.facing = 1;
    game.wolves.push(w1, w2);
    game.say('Night — the ember-wolves are coming', 9999);
  } else if (name === 'end') {
    stockCamp(game, 0);   // the fire went out
    p.x = c.x + 20; p.y = c.y + 24;
    p.health = 0; p.hunger = 12; p.gathered = 46;
    game.day = 3;
    game.wolvesDown = 2;
    game.score = 815;
    game.cycleT = DAY_SECONDS + DUSK_SECONDS + 30;
    game.mode = 'over';
  }
}

export function applyShot(game, name, seed) {
  game.newRun(seed || 7);
  game.mode = 'playing';
  pose(game, name || 'cover');
  game.cam = clampCamera(game.player.x, game.player.y);
  game.lastPhase = 'day';
}
