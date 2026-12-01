// main.js — Emberwake's game loop and rules: the day-night clock, hunger and
// health, gathering, eating, cooking, building, the wolves' night hunt, and
// the score. Rendering lives in render.js, the world in world.js; this file
// only decides what happens, then hands the state over to be drawn.

import {
  VIEW_W, VIEW_H, CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS,
  HUNGER_PER_SECOND, STARVE_HEALTH_PER_SECOND, REGEN_HEALTH_PER_SECOND,
  FOOD, FIRE_FEED_WOOD, WOLF_DAMAGE, WOLF_SPAWN_EVERY, WOLF_NIGHT_CAP,
} from './config.js';
import { makeRng } from './random.js';
import { Input } from './input.js';
import { SoundKit } from './audio.js';
import { World } from './world.js';
import { makePlayer, makeWolf, updateWolf, wolfSpawnPoint, lightLevelAt } from './creatures.js';
import { canAfford, payCost, makeBuilding, updateBuildings, placementClear, isLit } from './crafting.js';
import { phaseAt, clampCamera, drawWorld, drawHUD, drawTitleScreen, drawGameOverScreen, drawItemIcon, Particles } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

class Game {
  constructor() {
    this.input = new Input(canvas);
    this.sound = new SoundKit();
    this.particles = new Particles();
    this.mode = 'title';           // title, playing, over
    this.time = 0;
    this.shotMode = false;
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.selectedBuild = null;
    });
    this.newRun(20261130);
  }

  newRun(seed) {
    this.rng = makeRng(seed);
    this.world = new World(seed);
    this.player = makePlayer(this.world.clearing.x, this.world.clearing.y + 40);
    this.buildings = [];
    this.wolves = [];
    this.pickups = [];
    this.day = 1;
    this.cycleT = DAY_SECONDS * 0.25;   // start mid-morning
    this.lastPhase = 'day';
    this.raining = false;
    this.score = 0;
    this.wolvesDown = 0;
    this.selectedBuild = null;
    this.gatherTimer = 0;
    this.spawnTimer = WOLF_SPAWN_EVERY * 0.6;
    this.toast = '';
    this.toastUntil = 0;
    this.cam = clampCamera(this.player.x, this.player.y);
  }

  say(text, seconds = 3.2) {
    this.toast = text;
    this.toastUntil = this.time + seconds;
  }

  // The clock's turning points: warnings at dusk, wolves at night, and the
  // dawn payout that makes surviving feel like winning.
  onPhaseChange(phase) {
    if (phase.name === 'dusk') {
      this.say('Dusk — get your fire lit before dark');
      this.sound.dusk();
    } else if (phase.name === 'night') {
      this.say('Night falls — the ember-wolves are coming');
      this.sound.growl();
    } else if (phase.name === 'dawn') {
      this.day++;
      this.score += 150;
      this.raining = this.rng.chance(0.35);
      this.wolves = [];
      this.say(this.raining ? `Dawn of day ${this.day} — rain today (+150)` : `Dawn of day ${this.day} — you survived (+150)`);
      this.sound.dawn();
    }
  }

  nearestFire(x, y, reach) {
    let best = null;
    let bestDist = reach;
    for (const b of this.buildings) {
      if (b.kind !== 'campfire') continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestDist) { best = b; bestDist = d; }
    }
    return best;
  }

  update(dt) {
    this.time += dt;
    if (this.mode !== 'playing') return;

    const phase = phaseAt(this.cycleT);
    this.cycleT += dt;
    if (this.cycleT >= CYCLE_SECONDS) this.cycleT -= CYCLE_SECONDS;
    if (phase.name !== this.lastPhase) {
      this.onPhaseChange(phase);
      this.lastPhase = phase.name;
    }

    this.world.update(dt);
    updateBuildings(this.buildings, dt, this.raining);
    this.updatePlayer(dt, phase);
    this.updateWolves(dt, phase);
    this.particles.update(dt);
    this.cam = clampCamera(this.player.x, this.player.y);

    if (this.player.health <= 0) {
      this.player.health = 0;
      this.mode = 'over';
      this.sound.gameOver();
    }
  }

  updatePlayer(dt, phase) {
    const p = this.player;
    const inp = this.input;
    p.swingTimer = Math.max(0, p.swingTimer - dt);
    p.swingCooldown = Math.max(0, p.swingCooldown - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.4);

    const ax = inp.axisX();
    const ay = inp.axisY();
    const len = Math.hypot(ax, ay) || 1;
    p.vx = (ax / len) * p.speed * (ax || ay ? 1 : 0);
    p.vy = (ay / len) * p.speed * (ax || ay ? 1 : 0);
    if (ax !== 0) p.facing = ax > 0 ? 1 : -1;
    p.stepPhase += dt * (ax || ay ? 11 : 2);

    // move one axis at a time so she slides along trees, rocks and fences
    const tryMove = (nx, ny) => {
      if (this.world.blocksAt(nx, ny, 10)) return false;
      for (const b of this.buildings) {
        if (b.kind === 'torch') continue;
        if (Math.hypot(b.x - nx, b.y - ny) < b.radius * 0.72 + 10) return false;
      }
      return true;
    };
    if (tryMove(p.x + p.vx * dt, p.y)) p.x += p.vx * dt;
    if (tryMove(p.x, p.y + p.vy * dt)) p.y += p.vy * dt;
    const clamped = this.world.clampInside(p.x, p.y, 18);
    p.x = clamped.x;
    p.y = clamped.y;

    // hunger always drains; an empty belly eats health instead, and a fed
    // keeper standing in firelight slowly mends
    p.hunger = Math.max(0, p.hunger - HUNGER_PER_SECOND * dt);
    if (p.hunger <= 0) p.health -= STARVE_HEALTH_PER_SECOND * dt;
    else if (p.hunger > 40 && lightLevelAt(this.buildings, p.x, p.y) > 0.3) {
      p.health = Math.min(100, p.health + REGEN_HEALTH_PER_SECOND * dt);
    }

    this.handleGather(dt);
    this.handleActions(phase);
    this.handlePickups();
  }

  // Hold E next to a tree, rock or bush to gather from it, a few ticks a
  // second, each with its own little burst of leaves or splinters.
  handleGather(dt) {
    const p = this.player;
    const held = this.input.held.has('KeyE');
    this.gatherTimer = Math.max(0, this.gatherTimer - dt);
    if (!held || this.gatherTimer > 0) return;
    const node = this.world.nearestGatherable(p.x, p.y, 52);
    if (!node) return;
    this.gatherTimer = 0.34;
    node.stock--;
    const item = node.kind === 'tree' ? 'wood' : node.kind === 'rock' ? 'stone' : 'berry';
    p.inventory[item]++;
    p.gathered++;
    this.score += 5;
    this.sound.pickup();
    if (node.kind === 'tree') this.sound.chop();
    const color = node.kind === 'tree' ? '#7fae56' : node.kind === 'rock' ? '#b9bec4' : '#c94f6d';
    this.particles.burst(node.x, node.y - 14, color, 7, 80);
  }

  handleActions(phase) {
    const p = this.player;
    const inp = this.input;

    // eat: Q berries (or a haunch when there are none), R stew
    if (inp.justPressed('KeyQ')) {
      if (p.inventory.berry > 0) { p.inventory.berry--; p.hunger = Math.min(100, p.hunger + FOOD.berry); this.sound.eat(); }
      else if (p.inventory.haunch > 0) { p.inventory.haunch--; p.hunger = Math.min(100, p.hunger + FOOD.haunch); this.sound.eat(); }
    }
    if (inp.justPressed('KeyR') && p.inventory.stew > 0) {
      p.inventory.stew--;
      p.hunger = Math.min(100, p.hunger + FOOD.stew);
      this.sound.eat();
    }

    // feed or relight the nearest campfire with E when no node is in reach
    if (inp.justPressed('KeyE') && !this.world.nearestGatherable(p.x, p.y, 52)) {
      const fire = this.nearestFire(p.x, p.y, 74);
      if (fire && p.inventory.wood > 0 && fire.fuel < 70) {
        p.inventory.wood--;
        fire.fuel = Math.min(100, fire.fuel + FIRE_FEED_WOOD);
        this.sound.build();
        this.particles.burst(fire.x, fire.y - 12, '#ff9a3c', 8, 70);
      }
    }

    // cook at a lit fire: F turns two berries into a stew
    if (inp.justPressed('KeyF')) {
      const fire = this.nearestFire(p.x, p.y, 84);
      if (fire && isLit(fire) && p.inventory.berry >= 2) {
        p.inventory.berry -= 2;
        p.inventory.stew++;
        this.sound.eat();
        this.say('Berries cooked into a stew (+food value)');
      }
    }

    // choose a building with 1-3, place it with a click
    const kinds = ['campfire', 'fence', 'torch'];
    kinds.forEach((kind, i) => {
      if (inp.justPressed(`Digit${i + 1}`)) {
        this.selectedBuild = this.selectedBuild === kind ? null : kind;
      }
    });
    if (inp.justPressed('Escape')) this.selectedBuild = null;

    if (inp.clicked && this.selectedBuild) {
      const wx = this.cam.x + inp.mouseX;
      const wy = this.cam.y + inp.mouseY;
      if (this.buildSpotOk(wx, wy)) {
        payCost(p.inventory, this.selectedBuild);
        this.buildings.push(makeBuilding(this.selectedBuild, wx, wy));
        p.built++;
        this.score += 25;
        this.sound.build();
        this.particles.burst(wx, wy - 8, '#d8b078', 10, 85);
      }
    } else if ((inp.justPressed('Space') || inp.clicked) && p.swingCooldown <= 0) {
      // swing the stick
      p.swingTimer = 0.22;
      p.swingCooldown = 0.38;
      this.sound.swing();
      this.strikeWolves();
    }
  }

  buildSpotOk(wx, wy) {
    const p = this.player;
    if (!this.selectedBuild || !canAfford(p.inventory, this.selectedBuild)) return false;
    if (Math.hypot(wx - p.x, wy - p.y) > 280) return false;
    return placementClear(this.world, this.buildings, wx, wy);
  }

  // The stick's arc: anything wolf-shaped in front of Wren takes a hit and
  // a shove; a dead wolf drops a haunch where it fell.
  strikeWolves() {
    const p = this.player;
    for (const w of this.wolves) {
      const dx = w.x - p.x;
      const dy = w.y - p.y;
      if (Math.hypot(dx, dy) > 62 || Math.sign(dx || p.facing) !== p.facing) continue;
      w.health--;
      w.hitFlash = 1;
      w.x += p.facing * 30;
      w.y += dy * 0.4;
      this.sound.wolfHit();
      this.particles.burst(w.x, w.y - 10, '#565e78', 7, 95);
    }
    const before = this.wolves.length;
    this.wolves = this.wolves.filter((w) => {
      if (w.health > 0) return true;
      this.pickups.push({ item: 'haunch', x: w.x, y: w.y, bob: Math.random() * 6 });
      this.score += 40;
      this.wolvesDown++;
      return false;
    });
    if (this.wolves.length < before) this.say('Wolf down — it dropped a haunch');
  }

  handlePickups() {
    const p = this.player;
    this.pickups = this.pickups.filter((pk) => {
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 30) {
        p.inventory[pk.item]++;
        this.sound.pickup();
        return false;
      }
      return true;
    });
  }

  // Wolves only exist at night: they slip in from beyond the firelight while
  // the night lasts, more of them each day, and they are gone by dawn.
  updateWolves(dt, phase) {
    const p = this.player;
    if (phase.name === 'night') {
      this.spawnTimer -= dt;
      const cap = WOLF_NIGHT_CAP + (this.day - 1);
      if (this.spawnTimer <= 0 && this.wolves.length < cap) {
        this.spawnTimer = WOLF_SPAWN_EVERY;
        const s = wolfSpawnPoint(this.rng, this.cam);
        this.wolves.push(makeWolf(s.x, s.y, this.rng));
      }
    }
    for (const w of this.wolves) {
      const events = updateWolf(w, dt, p, this.world, this.buildings, this.time);
      for (const ev of events) {
        if (ev === 'growl') this.sound.growl();
        else if (ev.type === 'bite') {
          p.health -= WOLF_DAMAGE;
          p.hurtFlash = 0.7;
          this.sound.playerHurt();
          this.particles.burst(p.x, p.y - 12, '#e34a3f', 8, 90);
        } else if (ev.type === 'chew') {
          ev.building.hp -= 7;
          this.particles.burst(ev.building.x, ev.building.y - 6, '#a97c50', 4, 60);
          if (ev.building.hp <= 0) {
            this.buildings = this.buildings.filter((b) => b !== ev.building);
            this.say('A fence was chewed through!');
          }
        }
      }
    }
  }

  // The one line of help that fits the moment: what E, F or a click will do.
  currentPrompt() {
    const p = this.player;
    if (this.selectedBuild) {
      return canAfford(p.inventory, this.selectedBuild)
        ? `Click to build the ${this.selectedBuild} · right-click to cancel`
        : `Not enough for a ${this.selectedBuild} — gather more`;
    }
    const node = this.world.nearestGatherable(p.x, p.y, 52);
    if (node) {
      const verb = node.kind === 'tree' ? 'Chop' : node.kind === 'rock' ? 'Chip' : 'Pick';
      const thing = node.kind === 'tree' ? 'wood' : node.kind === 'rock' ? 'stone' : 'berries';
      return `Hold E — ${verb} ${thing}`;
    }
    const fire = this.nearestFire(p.x, p.y, 84);
    if (fire) {
      if (isLit(fire) && p.inventory.berry >= 2) return 'F — Cook 2 berries into a stew';
      if (fire.fuel < 70 && p.inventory.wood > 0) return 'E — Feed the fire (1 wood)';
      if (fire.fuel <= 0 && p.inventory.wood > 0) return 'E — Relight the fire (1 wood)';
    }
    return null;
  }

  ghostState() {
    if (!this.selectedBuild || this.mode !== 'playing') return null;
    const wx = this.cam.x + this.input.mouseX;
    const wy = this.cam.y + this.input.mouseY;
    return { x: wx, y: wy, kind: this.selectedBuild, ok: this.buildSpotOk(wx, wy) };
  }

  draw() {
    const phase = phaseAt(this.cycleT);
    const state = {
      world: this.world, buildings: this.buildings, player: this.player,
      wolves: this.wolves, particles: this.particles, cam: this.cam,
      phase, time: this.time, raining: this.raining, ghost: this.ghostState(),
    };
    drawWorld(ctx, state);
    // dropped haunches lie where the wolf fell, gently bobbing
    for (const pk of this.pickups) {
      const bobY = Math.sin(this.time * 3 + pk.bob) * 3;
      drawItemIcon(ctx, pk.item, pk.x - this.cam.x, pk.y - this.cam.y + bobY, 30);
    }
    if (this.mode === 'title') {
      drawTitleScreen(ctx, this.time);
      return;
    }
    if (this.mode === 'playing' || this.mode === 'over') {
      drawHUD(ctx, {
        player: this.player, day: this.day, phase, score: this.score,
        selectedBuild: this.selectedBuild, prompt: this.mode === 'playing' ? this.currentPrompt() : null,
        toast: this.toast, toastAlpha: Math.min(1, Math.max(0, this.toastUntil - this.time)),
        affordable: {
          campfire: canAfford(this.player.inventory, 'campfire'),
          fence: canAfford(this.player.inventory, 'fence'),
          torch: canAfford(this.player.inventory, 'torch'),
        },
      });
    }
    if (this.mode === 'over') {
      drawGameOverScreen(ctx, {
        days: this.day, gathered: this.player.gathered, built: this.player.built,
        wolves: this.wolvesDown, score: this.score,
      });
    }
  }

  // Clicks and Enter move between the title, the game and the retry.
  handleFlowInput() {
    const startPressed = this.input.clicked || this.input.justPressed('Enter');
    if (this.mode === 'title' && startPressed) {
      this.sound.unlock();
      this.mode = 'playing';
      this.say('Gather by day — and have a campfire before dark');
    } else if (this.mode === 'over' && startPressed) {
      this.sound.unlock();
      this.newRun((Date.now() % 100000) + 7);
      this.mode = 'playing';
      this.say('A new morning in the hollow');
    } else if (this.mode === 'playing' && (this.input.clicked || this.input.pressed.size > 0)) {
      this.sound.unlock();
    }
  }
}

const game = new Game();

// Screenshot scenes (?shot=cover&seed=7 and friends, see shots.js): freeze a
// posed, deterministic frame instead of playing, so the maker's screenshots
// in screenshots/ are real renders of this exact code.
const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  game.shotMode = true;
  import('./shots.js').then(({ applyShot }) => {
    applyShot(game, params.get('shot'), Number(params.get('seed') ?? 7));
    game.draw();
  });
}

let lastStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  if (!game.shotMode) {
    game.handleFlowInput();
    game.update(dt);
    game.draw();
  }
  game.input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
