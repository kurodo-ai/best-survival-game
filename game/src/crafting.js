// crafting.js — the things Wren can build and what they do: a campfire that
// holds the night back and cooks berries into stew, fences the wolves must
// chew through, and torches that carry a little light anywhere. Recipes and
// costs live in config.js; this module owns the buildings themselves.

import { RECIPES, FIRE_MAX_FUEL, FIRE_BURN_PER_SECOND } from './config.js';

export const BUILD_KINDS = ['campfire', 'fence', 'torch'];

export const BUILD_NAMES = {
  campfire: 'Campfire',
  fence: 'Fence',
  torch: 'Torch',
};

export function canAfford(inventory, kind) {
  const cost = RECIPES[kind];
  return Object.entries(cost).every(([item, n]) => (inventory[item] ?? 0) >= n);
}

export function costText(kind) {
  return Object.entries(RECIPES[kind])
    .map(([item, n]) => `${n} ${item}`)
    .join(' + ');
}

export function payCost(inventory, kind) {
  for (const [item, n] of Object.entries(RECIPES[kind])) inventory[item] -= n;
}

// A building as it stands in the world. Campfires carry fuel; fences carry
// hit points; torches just burn (their own smaller fuel).
export function makeBuilding(kind, x, y) {
  const base = { kind, x, y, bornAt: 0 };
  if (kind === 'campfire') return { ...base, fuel: FIRE_MAX_FUEL * 0.7, radius: 30 };
  if (kind === 'fence') return { ...base, hp: 30, maxHp: 30, radius: 20 };
  return { ...base, fuel: FIRE_MAX_FUEL * 0.45, radius: 12 };
}

// Tick every building: fires burn down (twice as fast in the rain), fences
// stand until chewed through. Burned-out fires stay as cold ash rings that
// can be fed back to life with a log.
export function updateBuildings(buildings, dt, raining) {
  for (const b of buildings) {
    if (b.kind === 'campfire' || b.kind === 'torch') {
      if (b.fuel > 0) {
        const rate = FIRE_BURN_PER_SECOND * (b.kind === 'torch' ? 1.5 : 1) * (raining ? 2 : 1);
        b.fuel = Math.max(0, b.fuel - rate * dt);
      }
    }
  }
}

// Is a fire actually lit here? Wolves respect lit fires, not cold ash.
export function isLit(building) {
  return (building.kind === 'campfire' || building.kind === 'torch') && building.fuel > 0;
}

// Can a new building stand at this spot? Not in the pond, not inside a
// stocked tree or rock, not on top of another building.
export function placementClear(world, buildings, x, y) {
  if (world.blocksAt(x, y, 6)) return false;
  for (const b of buildings) {
    if (Math.hypot(b.x - x, b.y - y) < b.radius + 24) return false;
  }
  return true;
}
