// config.js — every tunable of Emberwake in one place: the canvas, the world,
// the day-night clock, survival rates, building costs and the palette the
// renderer paints with. Other modules import from here and nowhere else keeps
// a magic number.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 2400;
export const WORLD_H = 1600;
export const TILE = 40;

// One full day: a long working day, a short dusk, a dangerous night, dawn.
export const DAY_SECONDS = 78;
export const DUSK_SECONDS = 10;
export const NIGHT_SECONDS = 52;
export const DAWN_SECONDS = 8;
export const CYCLE_SECONDS = DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS + DAWN_SECONDS;

// Survival rates, per second.
export const HUNGER_PER_SECOND = 100 / 150;   // an empty belly in ~2.5 minutes
export const STARVE_HEALTH_PER_SECOND = 3.2;  // health lost while starving
export const REGEN_HEALTH_PER_SECOND = 1.1;   // health regained while fed & warm

// Food values, in hunger points restored.
export const FOOD = {
  berry: 16,
  stew: 42,
  haunch: 30,
};

// What each building costs, in inventory items.
export const RECIPES = {
  campfire: { wood: 6, stone: 3 },
  fence: { wood: 4 },
  torch: { wood: 2, stone: 1 },
};

// Fire behaviour: a fresh campfire burns a whole night if fed once.
export const FIRE_MAX_FUEL = 100;
export const FIRE_BURN_PER_SECOND = 100 / 95;
export const FIRE_FEED_WOOD = 30;        // fuel one log buys
export const FIRE_LIGHT_RADIUS = 190;
export const TORCH_LIGHT_RADIUS = 110;

// Ember-wolves: how hard the night pushes back.
export const WOLF_SPEED = 96;
export const WOLF_HEALTH = 3;
export const WOLF_DAMAGE = 9;
export const WOLF_SPAWN_EVERY = 9;       // seconds between night spawns
export const WOLF_NIGHT_CAP = 2;         // plus one per day survived

// The palette: mossy day, indigo night, ember orange for every warm thing.
export const COLORS = {
  grassDay: '#5d7d43',
  grassDark: '#4c6a37',
  dirt: '#8a6b48',
  pineDark: '#274d33',
  pineLight: '#3a6b45',
  trunk: '#6b4a2f',
  rock: '#8d9299',
  rockDark: '#6d7278',
  berry: '#c94f6d',
  berryLeaf: '#3f7048',
  water: '#3d6e8f',
  ember: '#ff9a3c',
  emberHot: '#ffd23c',
  wolfBody: '#3a3f52',
  wolfEye: '#ff7847',
  coat: '#d95f43',
  coatDark: '#a03d2a',
  skin: '#f2c094',
  wood: '#a97c50',
  stone: '#9aa0a6',
};
