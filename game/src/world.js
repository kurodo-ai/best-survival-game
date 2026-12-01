// world.js — the hollow itself: a seeded scatter of pine trees, boulders and
// berry bushes to gather from, a pond nobody can cross, and the clearing in
// the middle where camp gets built. Nodes hold a stock that empties as you
// gather and slowly grows back, so the map never runs dry.

import { WORLD_W, WORLD_H } from './config.js';
import { makeRng } from './random.js';

export const NODE_KINDS = {
  tree: { item: 'wood', stock: 4, radius: 20, regrow: 26 },
  rock: { item: 'stone', stock: 3, radius: 18, regrow: 34 },
  bush: { item: 'berry', stock: 3, radius: 16, regrow: 16 },
};

export class World {
  constructor(seed) {
    const rng = makeRng(seed);
    this.nodes = [];
    this.pond = { x: WORLD_W * 0.78, y: WORLD_H * 0.24, r: 150 };
    this.clearing = { x: WORLD_W / 2, y: WORLD_H / 2, r: 190 };

    const scatter = (kind, count, minGap) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard++ < count * 60) {
        const x = rng.range(70, WORLD_W - 70);
        const y = rng.range(70, WORLD_H - 70);
        if (Math.hypot(x - this.clearing.x, y - this.clearing.y) < this.clearing.r + 30) continue;
        if (Math.hypot(x - this.pond.x, y - this.pond.y) < this.pond.r + 46) continue;
        if (this.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < minGap)) continue;
        const spec = NODE_KINDS[kind];
        this.nodes.push({
          kind, x, y,
          stock: spec.stock, maxStock: spec.stock,
          radius: spec.radius, regrowTimer: 0,
          sway: rng.range(0, Math.PI * 2),
          scale: rng.range(0.85, 1.2),
        });
        placed++;
      }
    };

    scatter('tree', 64, 74);
    scatter('rock', 30, 90);
    scatter('bush', 30, 96);
  }

  // Nodes tick their regrow timers; an emptied bush berries again, a felled
  // tree stays a stump until its stock returns (drawn shorter meanwhile).
  update(dt) {
    for (const n of this.nodes) {
      if (n.stock < n.maxStock) {
        n.regrowTimer += dt;
        const spec = NODE_KINDS[n.kind];
        if (n.regrowTimer >= spec.regrow) {
          n.regrowTimer = 0;
          n.stock++;
        }
      }
    }
  }

  // The nearest node with stock left, within reach of a point — the thing
  // the E key gathers from.
  nearestGatherable(x, y, reach) {
    let best = null;
    let bestDist = reach;
    for (const n of this.nodes) {
      if (n.stock <= 0) continue;
      const d = Math.hypot(n.x - x, n.y - y) - n.radius;
      if (d < bestDist) { best = n; bestDist = d; }
    }
    return best;
  }

  // Solid things a body cannot walk through: stocked trees and rocks, and
  // the pond. Berry bushes are soft — you wade into them to pick.
  blocksAt(x, y, pad = 0) {
    if (Math.hypot(x - this.pond.x, y - this.pond.y) < this.pond.r - 6 + pad) return true;
    for (const n of this.nodes) {
      if (n.kind === 'bush' || n.stock <= 0) continue;
      if (Math.hypot(n.x - x, n.y - y) < n.radius * 0.55 + pad) return true;
    }
    return false;
  }

  clampInside(x, y, pad) {
    return {
      x: Math.min(WORLD_W - pad, Math.max(pad, x)),
      y: Math.min(WORLD_H - pad, Math.max(pad, y)),
    };
  }
}
