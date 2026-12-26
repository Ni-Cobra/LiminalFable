// The cell lookup Chunks gives the game, straight from the generator (no meshing, no worker).
import { B } from '../../src/worldgen.js';
import { Air, spansOf } from '../../src/air.js';
import { crosses } from '../../src/belts.js';
import { buildChunk } from '../../src/chunkgen.js';
import { SIDE } from '../../src/rock.js';

export class Cells {
  // baked: with the light in it too (50 ms a block)
  constructor(world, baked = false) {
    this.baked = baked;
    this.world = world; this.map = new Map(); this.ci = 0; this.holdSeed = world.seed; this.rock = world.rock; this.y = 0;
    const cubes = new Map();
    this.air = this.rock ? new Air(this.rock, (bi, bj, L) => this.block(bi, bj, L), (I, J, K) => {
      const key = I + ',' + J + ',' + K;
      if (!cubes.has(key)) { if (cubes.size > 300) cubes.clear(); cubes.set(key, spansOf(this.rock, I, J, K)); }
      return cubes.get(key);
    }) : this;
  }
  // the player is at height y now (as chunks.update is told)
  follow(y) { this.y = y; if (this.rock) this.air.at(y + 0.9); }
  block(bi, bj, L = 0) {
    const key = bi + ',' + bj + ',' + L;
    let c = this.map.get(key);
    if (!c) {
      const w = L ? this.world.floor(L) : this.world, r = w.fillRegion(bi * B, bj * B, B, B);
      c = { F: r.F, C: r.C, wat: r.wat, fm: r.fm, soft: r.soft, G: r.G, hold: r.hold, decks: r.decks, bal: r.bal, zone: { base: w.zoneAt(bi, bj).base } };
      const side = B / 2, at = (s) => Math.floor(s.pts[0] / side) === bi && Math.floor(s.pts[2] / side) === bj;
      c.slides = w.getData(w.zoneAt(bi, bj)).slides.filter(at);
      if (r.shut) { const d = w.getData(w.zoneAt(bi, bj)); c.shut = r.shut; c.belts = d.belts.filter((b) => crosses(b, bi, bj)); c.flaps = d.flaps; }
      if (this.baked) { const b = buildChunk(w, bi, bj); c.lit = b.lit; c.decks = c.decks?.map((d, k) => ({ ...d, lit: b.decks?.[k]?.lit })); }
      this.map.set(key, c);
    }
    return c;
  }
  // (y: as in Chunks; without it, on the floor of `this.y`)
  cell(gx, gz, h) {
    const y = Math.abs(h) < 4900 ? h : this.y;
    const bi = Math.floor(gx / B), bj = Math.floor(gz / B), L = this.rock ? this.rock.floorAt(y) : 0;
    this.ci = gx - bi * B + (gz - bj * B) * B;
    return !this.rock || this.rock.box(bi, bj, L) ? this.block(bi, bj, L) : this.air.column(bi, bj, Math.floor(y / SIDE));
  }
}
