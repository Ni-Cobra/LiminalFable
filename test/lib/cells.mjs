// The cell lookup Chunks gives the game, straight from the generator (no meshing, no worker).
import { B } from '../../src/worldgen.js';

export class Cells {
  constructor(world) { this.world = world; this.map = new Map(); this.ci = 0; this.holdSeed = world.seed; }
  cell(gx, gz) {
    const bi = Math.floor(gx / B), bj = Math.floor(gz / B), key = bi + ',' + bj;
    let c = this.map.get(key);
    if (!c) {
      const r = this.world.fillRegion(bi * B, bj * B, B, B);
      c = { F: r.F, C: r.C, wat: r.wat, fm: r.fm, hold: r.hold, decks: r.decks, zone: { base: this.world.zoneAt(bi, bj).base } };
      this.map.set(key, c);
    }
    this.ci = gx - bi * B + (gz - bj * B) * B;
    return c;
  }
}
