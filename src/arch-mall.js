// Level 2 — the mall. Two storeys: a ground floor and, 4 m up, a gallery level that crosses zone
// walls wherever a portal says so. Skylit voids, shop units behind shutters and glass, stopped
// escalators, bridges; a department store with an escalator well; and, somewhere, one escalator
// that goes down instead.
import { B, STEP, SOLID, NOWATER, SLAB, LAYER } from './genlib.js';

export const MALL = {};

const METAL = 13, SHUTTER = 16, SOIL = 17, CARPET = 6, CONCRETE = 7;
const RISE = 0.25, NSTEP = 16;   // an escalator: 16 risers of 0.25 m = one storey

// Lay a stopped escalator: `cell(n, j)` maps (distance along, lane) to a cell. Lanes 0 and 3 are
// the balustrades, 1 and 2 the steps. Rises from `lo` (before n = 0) to lo + 4 m, then `land`
// cells of landing, closed by a parapet at the far end.
function escalator(c, cell, lo, top, land) {
  for (let n = 0; n < NSTEP + land + 1; n++) for (let j = 0; j < 4; j++) {
    const [x, z] = cell(n, j), i = c.i(x, z), edge = j === 0 || j === 3;
    let f, m = METAL;
    if (n < NSTEP) { f = lo + (n + 1) * RISE + (edge ? 0.9 : 0); if (!edge) m = LAYER.SPECIAL; }
    else if (n < NSTEP + land) { f = lo + NSTEP * RISE + (j === 3 ? 1.0 : 0); if (j !== 3) m = c.pal.floor2; }
    else f = lo + NSTEP * RISE + 1.0;
    c.single(x, z, f, top);
    c.fm[i] = m; c.wm[i] = METAL; c.cm[i] = c.pal.ceil; c.wat[i] = NOWATER;
  }
}

// Galleries on two levels around a void, shops behind them, escalators along the edges.
MALL.atrium = {
  H: (r) => r.pick([7.6, 8.0, 8.4]),
  gen(c, r) {
    const { W, D, base, pal } = c, top = base + c.H;
    const U = base + c.cfg.upper, Cl = U - SLAB;
    const small = Math.min(W, D) <= B;
    const sd = small ? r.int(6, 7) : r.int(6, 9), gw = small ? r.int(4, 5) : r.int(4, 6);
    const V0 = sd + gw;   // depth (from the zone wall) at which the void starts
    const e = (x, z) => Math.min(x - 1, z - 1, W - 1 - x, D - 1 - z);
    const at = (s, t, k) => (s === 0 ? [1 + k, t] : s === 1 ? [W - 1 - k, t] : s === 2 ? [t, 1 + k] : [t, D - 1 - k]);   // t along side s, k deep
    const len = (s) => (s < 2 ? D : W);

    // 1. the three rings: shops (solid until carved), gallery over arcade, void
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const k = e(x, z), i = c.i(x, z);
      if (k < sd) c.setSolid(x, z);
      else if (k < V0) {
        c.C[i] = Cl; c.F2[i] = U + (k === V0 - 1 ? 1.0 : 0); c.C2[i] = top;
        c.fm2[i] = k === V0 - 1 ? METAL : k === V0 - 2 ? pal.floor2 : pal.floor;
      } else if (k === V0) c.fm[i] = pal.floor2;
    }

    // 2. a passage from every portal through the shops (on both storeys where the portal has two)
    const taken = [[], [], [], []];
    const open = (x, z, up) => {
      const i = c.i(x, z);
      c.F[i] = base; c.C[i] = up ? Cl : top; c.F2[i] = up ? U : SOLID; c.C2[i] = up ? top : SOLID;
      c.fm[i] = pal.floor; c.wm[i] = pal.wall; c.cm[i] = pal.ceil; c.fm2[i] = pal.floor; c.wm2[i] = pal.wall; c.cm2[i] = pal.ceil;
    };
    for (const p of c.ports) {
      const s = p.side, L = len(s), t0 = p.a - 2, t1 = p.a + p.w + 2;
      // rows that run straight into the gallery (not into a corner block)
      const q1 = Math.min(t1, L - 1 - sd), q0 = Math.max(1 + sd, Math.min(t0, q1 - 4));
      for (let t = q0; t < q1; t++) for (let k = 0; k < sd; k++) { const [x, z] = at(s, t, k); open(x, z, p.up); }
      // and a lobby along the wall joining them to the doorway itself
      for (let t = Math.min(t0, q0); t < Math.min(L, Math.max(t1, q1)); t++) for (let k = 0; k < 4; k++) { const [x, z] = at(s, t, k); open(x, z, p.up); }
      taken[s].push([Math.min(t0, q0), Math.max(t1, q1)]);
      const [lx, lz] = at(s, (q0 + q1) >> 1, sd >> 1);
      c.light(lx - 1, lz - 1, 2, 2, { well: 0 });
      if (p.up) c.light(lx - 1, lz - 1, 2, 2, { well: 0, up: true });
    }

    // 3. shop units in what is left of each side, one state per storey: open, glazed or shuttered
    const shop = (s, u0, u1) => {
      const st = [0, 1].map(() => r.weighted([['open', 38], ['glass', 27], ['shut', 35]]));
      const mats = [0, 1].map(() => [r.pick([CARPET, CARPET, pal.floor2, CONCRETE]), r.pick([pal.wall2, LAYER.PLASTER, LAYER.PLASTER, pal.wall]), pal.ceil]);
      const fl = [base, U], hh = [3.2, 3.0];
      const door = r() < 0.5 ? u0 + 1 : u1 - 3;
      const put = (x, z, lo, hi) => {
        const i = c.i(x, z);
        if (lo && hi) { c.F[i] = lo[0]; c.C[i] = lo[1]; c.F2[i] = hi[0]; c.C2[i] = hi[1]; }
        else if (lo || hi) c.single(x, z, (lo || hi)[0], (lo || hi)[1]);
        else return;
        const a = lo ? mats[0] : mats[1];
        c.fm[i] = a[0]; c.wm[i] = a[1]; c.cm[i] = a[2];
        if (lo && hi) { c.fm2[i] = mats[1][0]; c.wm2[i] = mats[1][1]; c.cm2[i] = mats[1][2]; }
      };
      for (let t = u0; t < u1; t++) {
        for (let k = 0; k < sd - 1; k++) {
          const [x, z] = at(s, t, k);
          put(x, z, st[0] !== 'shut' ? [fl[0], fl[0] + hh[0]] : null, st[1] !== 'shut' ? [fl[1], fl[1] + hh[1]] : null);
        }
        // the shop front
        const [x, z] = at(s, t, sd - 1), iv = [null, null];
        for (let f = 0; f < 2; f++) {
          if (st[f] === 'open') { if (t > u0 && t < u1 - 1) iv[f] = [fl[f], fl[f] + 2.8 - f * 0.2]; }
          else if (st[f] === 'glass') {
            if (t === door || t === door + 1) iv[f] = [fl[f], fl[f] + 2.2];
            else if (t > u0 && t < u1 - 1) iv[f] = [fl[f] + 0.5, fl[f] + 2.7 - f * 0.2];
          }
        }
        put(x, z, iv[0], iv[1]);
        // a shutter is painted by the walkway that faces it
        const [gx, gz] = at(s, t, sd), gi = c.i(gx, gz);
        if (st[0] === 'shut') c.wm[gi] = SHUTTER;
        if (st[1] === 'shut') c.wm2[gi] = SHUTTER;
      }
      const [mx, mz] = at(s, (u0 + u1) >> 1, (sd - 1) >> 1);
      const lamp = () => ({ well: 0, dead: r() < 0.5, col: r() < 0.16 ? 2 : undefined, E: 0.8 });
      if (st[0] !== 'shut') c.light(mx - 1, mz - 1, 2, 2, lamp());
      if (st[1] !== 'shut') c.light(mx - 1, mz - 1, 2, 2, { ...lamp(), up: st[0] !== 'shut' });
    };
    const units = (s, u0, u1) => {
      while (u1 - u0 >= 6) {
        let w = r.int(7, 13);
        if (u1 - u0 - w < 7) w = u1 - u0;
        shop(s, u0, u0 + w);
        u0 += w + 1;
      }
    };
    for (let s = 0; s < 4; s++) {
      const end = len(s) - 1 - sd;
      let t = 1 + sd;
      for (const [a0, a1] of taken[s].sort((a, b) => a[0] - b[0])) { units(s, t, Math.min(a0 - 1, end)); t = Math.max(t, a1 + 1); }
      units(s, t, end);
    }

    // 4. the void: escalators along its edges, bridges across, something in the middle
    const vx0 = 1 + V0, vx1 = W - 1 - V0, vz0 = 1 + V0, vz1 = D - 1 - V0;   // inclusive
    const used = new Uint8Array(W * D);
    const mark = (x0, z0, x1, z1) => { for (let z = Math.max(vz0, z0); z <= Math.min(vz1, z1); z++) for (let x = Math.max(vx0, x0); x <= Math.min(vx1, x1); x++) used[x + z * W] = 1; };
    const clear = (x0, z0, x1, z1) => { for (let z = Math.max(vz0, z0); z <= Math.min(vz1, z1); z++) for (let x = Math.max(vx0, x0); x <= Math.min(vx1, x1); x++) if (used[x + z * W]) return false; return true; };
    const FL = NSTEP + 4;   // cells an escalator takes along the edge
    let flights = 0;
    const want = small ? r.int(1, 2) : r.int(2, 4);
    for (let tries = 0; tries < 24 && flights < want; tries++) {
      const s = (tries + r.int(0, 3)) & 3, v0 = s < 2 ? vz0 : vx0, v1 = s < 2 ? vz1 : vx1;
      if (v1 - v0 + 1 < FL + 2) continue;
      const t0 = r.int(v0 + 1, v1 - FL), dir = r() < 0.5 ? 1 : -1;
      const cell = (n, j) => at(s, dir > 0 ? t0 + n : t0 + FL - 1 - n, V0 + j);
      const [ax, az] = cell(-2, 0), [bx, bz] = cell(FL - 1, 4);
      if (!clear(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))) continue;
      mark(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
      escalator(c, cell, base, top, 3);
      for (let n = NSTEP; n < NSTEP + 3; n++) {   // open the gallery parapet at the landing
        const [x, z] = at(s, dir > 0 ? t0 + n : t0 + FL - 1 - n, V0 - 1), i = c.i(x, z);
        c.F2[i] = U; c.fm2[i] = pal.floor2;
      }
      flights++;
    }
    if (!flights) for (let i = 0; i < W * D; i++) if (c.F2[i] < 5000 && c.F2[i] > U) c.F2[i] = U;   // no way up: at least a way down
    // bridges across long voids
    const bridge = (alongX) => {
      const a0 = alongX ? vx0 : vz0, a1 = alongX ? vx1 : vz1, b0 = alongX ? vz0 : vx0, b1 = alongX ? vz1 : vx1;
      if (a1 - a0 < 30) return;
      for (let k = r.int(1, Math.max(1, Math.floor((a1 - a0) / 30))); k > 0; k--) {
        const a = r.int(a0 + 6, a1 - 9);
        const box = alongX ? [a - 1, b0, a + 4, b1] : [b0, a - 1, b1, a + 4];
        if (!clear(...box)) continue;
        for (let b = b0 - 1; b <= b1 + 1; b++) for (let j = 0; j < 4; j++) {
          const x = alongX ? a + j : b, z = alongX ? b : a + j, i = c.i(x, z), rail = j === 0 || j === 3;
          if (b < b0 || b > b1) { if (!rail) { c.F2[i] = U; c.fm2[i] = pal.floor2; } continue; }   // gap in the gallery parapet
          c.C[i] = Cl; c.F2[i] = U + (rail ? 1.0 : 0); c.C2[i] = top; c.fm2[i] = rail ? METAL : pal.floor2;
        }
        // only the two ends are taken: the middle of the void stays free for whatever stands in it
        if (alongX) { mark(a - 1, b0, a + 4, b0 + 4); mark(a - 1, b1 - 4, a + 4, b1); } else { mark(b0, a - 1, b0 + 4, a + 4); mark(b1 - 4, a - 1, b1, a + 4); }
      }
    };
    bridge(true); bridge(false);
    // the middle
    const ix0 = vx0 + 6, ix1 = vx1 - 6, iz0 = vz0 + 6, iz1 = vz1 - 6;
    const piece = r.pick(['plain', 'court', 'court', 'fountain', 'fountain', 'planters']);
    if (ix1 - ix0 >= 7 && iz1 - iz0 >= 7) {
      if (piece === 'court') {
        const m = r.int(2, 5);
        for (let z = iz0; z <= iz1; z++) for (let x = ix0; x <= ix1; x++) {
          const L = Math.min(m, 1 + Math.min(x - ix0, ix1 - x, z - iz0, iz1 - z)), i = c.i(x, z);
          c.F[i] = base - L * STEP; c.fm[i] = L === m ? pal.floor2 : pal.floor;
        }
      } else if (piece === 'fountain') {
        // a pool behind a rim wide enough to sit on, lit from below
        const alongX = ix1 - ix0 >= iz1 - iz0, span = alongX ? ix1 - ix0 : iz1 - iz0, n = Math.max(1, Math.round(span / 26));
        const R = Math.min(6, ((alongX ? iz1 - iz0 : ix1 - ix0) + 1) / 2);
        for (let k = 0; k < n; k++) {
          const m = Math.round((alongX ? ix0 : iz0) + ((k + 0.5) * span) / n), o = ((alongX ? iz0 + iz1 : ix0 + ix1) + 1) >> 1;
          const cx = alongX ? m : o, cz = alongX ? o : m, round = r() < 0.5;
          for (let z = cz - 7; z < cz + 7; z++) for (let x = cx - 7; x < cx + 7; x++) {
            if (x < ix0 || x > ix1 || z < iz0 || z > iz1) continue;
            const dx = x + 0.5 - cx, dz = z + 0.5 - cz, d = round ? Math.hypot(dx, dz) : Math.max(Math.abs(dx), Math.abs(dz)), i = c.i(x, z);
            if (d >= R) continue;
            if (d >= R - 2) { c.F[i] = base + 0.4; c.fm[i] = pal.floor2; }
            else { c.F[i] = base - 0.2; c.fm[i] = pal.basin; c.wat[i] = base + 0.3; }
          }
          c.light(cx - 1, cz - 1, 2, 2, { floor: true, col: 1, E: 1.2, well: 0, dead: false });
        }
      } else if (piece === 'planters') {
        const alongX = ix1 - ix0 >= iz1 - iz0;
        for (let a = alongX ? ix0 : iz0; a + 5 <= (alongX ? ix1 : iz1); a += 9) {
          const o = ((alongX ? iz0 + iz1 : ix0 + ix1) >> 1) - 1;
          for (let q = 0; q < 6; q++) for (let w = 0; w < 3; w++) {
            const x = alongX ? a + q : o + w, z = alongX ? o + w : a + q, i = c.i(x, z);
            if (c.F2[i] < 5000) continue;
            c.F[i] = base + 0.6; c.fm[i] = SOIL;
          }
        }
      }
    }

    // 5. light: milky skylights over the void, panels under and over the gallery
    const P = r.pick([8, 10, 12]);
    for (let z = vz0 + 2; z <= vz1 - 5; z += P) for (let x = vx0 + 2; x <= vx1 - 5; x += P) c.light(x, z, 4, 4, { well: 1.6, col: 1, E: 1.1 });
    for (let s = 0; s < 4; s++) for (let t = 1 + sd + 2; t < len(s) - sd - 3; t += 6) {
      const [x, z] = at(s, t, sd + 1);
      if (r() < c.zd.lightP) c.light(x - (s < 2 ? 0 : 1), z - (s < 2 ? 1 : 0), s < 2 ? 1 : 2, s < 2 ? 2 : 1, { well: 0, E: 0.7 });
      if (r() < c.zd.lightP) c.light(x - (s < 2 ? 0 : 1), z - (s < 2 ? 1 : 0), s < 2 ? 1 : 2, s < 2 ? 2 : 1, { well: 0, E: 0.7, up: true });
    }
  },
};

// A department store: two open floors of columns and carpet, joined by one escalator well.
MALL.anchor = {
  H: () => 7.4,
  gen(c, r) {
    const { W, D, base, pal } = c, top = base + c.H;
    const U = base + c.cfg.upper, Cl = U - SLAB;
    const e = (x, z) => Math.min(x - 1, z - 1, W - 1 - x, D - 1 - z);
    const aisle = r.int(4, 7);
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const i = c.i(x, z), k = e(x, z), walk = k >= aisle && k < aisle + 3;   // a racetrack of hard floor through the carpet
      c.C[i] = Cl; c.F2[i] = U; c.C2[i] = top;
      c.fm[i] = walk ? pal.floor : CARPET; c.fm2[i] = walk ? pal.floor : CARPET;
      // the deck stops at a parapet where a single-storey doorway cuts into it
      if (!c.keep[i] && (c.keep[i - 1] === 1 || c.keep[i + 1] === 1 || c.keep[i - W] === 1 || (i + W < W * D && c.keep[i + W] === 1))) { c.F2[i] = U + 1.0; c.fm2[i] = METAL; }
    }
    // the well: void in the middle of each block's worth of floor, two flights side by side
    const alongX = W > D ? true : D > W ? false : r() < 0.5;
    const wl = NSTEP + 6, ww = 12;   // well length and width
    const cx = W >> 1, cz = D >> 1;
    const x0 = alongX ? cx - (wl >> 1) : cx - (ww >> 1), z0 = alongX ? cz - (ww >> 1) : cz - (wl >> 1);
    const x1 = x0 + (alongX ? wl : ww), z1 = z0 + (alongX ? ww : wl);
    for (let z = z0 - 1; z <= z1; z++) for (let x = x0 - 1; x <= x1; x++) {
      const i = c.i(x, z);
      if (x < x0 || x >= x1 || z < z0 || z >= z1) { c.F2[i] = U + 1.0; c.fm2[i] = METAL; continue; }   // parapet around the well
      c.single(x, z, base, top); c.fm[i] = pal.floor;
    }
    // flight A climbs towards +, flight B towards -; each ends flush with the deck at its end of the well
    for (let f = 0; f < 2; f++) {
      const lane0 = 1 + f * 6;   // lanes across the well: 1..4 and 7..10
      const cell = (n, j) => {
        const a = f === 0 ? wl - NSTEP + n : NSTEP - 1 - n, b = lane0 + j;   // along, across (inside the well)
        return alongX ? [x0 + a, z0 + b] : [x0 + b, z0 + a];
      };
      for (let n = 0; n < NSTEP; n++) for (let j = 0; j < 4; j++) {
        const [x, z] = cell(n, j), i = c.i(x, z), edge = j === 0 || j === 3;
        c.single(x, z, base + (n + 1) * RISE + (edge ? 0.9 : 0), top);
        c.fm[i] = edge ? METAL : LAYER.SPECIAL; c.wm[i] = METAL;
      }
      for (let j = 1; j < 3; j++) {   // open the parapet at the top of the flight
        const [x, z] = cell(NSTEP, j), i = c.i(x, z);
        c.F2[i] = U; c.fm2[i] = pal.floor;
      }
    }
    // columns on both floors
    const P = r.pick([8, 10, 12]), ox = r.int(4, 3 + P), oz = r.int(4, 3 + P);
    for (let z = oz; z < D - 3; z += P) for (let x = ox; x < W - 3; x += P) {
      if (c.anyKeep(x - 2, z - 2, x + 4, z + 4)) continue;
      if (x + 2 >= x0 - 3 && x <= x1 + 2 && z + 2 >= z0 - 3 && z <= z1 + 2) continue;
      c.fillSolid(x, z, x + 2, z + 2);
    }
    // one floor is usually darker than the other
    const dim = r() < 0.6 ? r.int(0, 1) : -1, h = P >> 1;
    for (let z = oz - h; z < D - 3; z += h) for (let x = ox - h; x < W - 3; x += h) {
      if (x < 3 || z < 3 || ((x - ox + h) / h + (z - oz + h) / h) % 2) continue;
      for (let f = 0; f < 2; f++) if (r() < c.zd.lightP) c.light(x, z, 2, 2, { well: 0, up: f === 1, dead: dim === f ? r() < 0.8 : undefined });
    }
    for (let z = z0 + 2; z < z1 - 4; z += 6) for (let x = x0 + 2; x < x1 - 4; x += 6) c.light(x, z, 4, 4, { well: 1.2, col: 1, E: 1.0 });
  },
};

// Level 2 exit: a court where nothing is lit, and one escalator that goes down.
MALL.descent = {
  H: () => 7.6,
  gen(c, r) {
    const { W, D, base } = c, top = base + c.H;
    const cells = c.world.ascentCells(c.zd.bx, c.zd.bz);
    const inTrench = new Uint8Array(W * D);
    for (const [x, z] of cells) inTrench[c.i(x, z)] = 1;
    // a parapet around the opening, except where you step on
    const [hx, hz] = cells[1], [h2x, h2z] = cells[5];
    const ux = h2x - hx, uz = h2z - hz;   // direction of travel
    for (const [x, z, k] of cells) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const i = c.i(x + dx, z + dz);
      if (inTrench[i] || (k === 1 && dx === -ux && dz === -uz)) continue;
      if (k === 1 && (dx * ux + dz * uz) < 0) continue;
      c.F[i] = base + 0.9; c.fm[i] = METAL;
    }
    for (const [x, z, k] of cells) {
      const i = c.i(x, z), kk = Math.min(k, 23);
      c.F[i] = base - kk * RISE; c.C[i] = top;
      c.fm[i] = kk > 15 ? LAYER.DARK : LAYER.SPECIAL; c.wm[i] = kk > 5 ? LAYER.DARK : METAL;
    }
    // the comb lights at the head are the only thing still on
    const side = (t) => { const [x, z] = cells[t]; return [x - (uz ? (t % 4 === 0 ? 1 : -1) : 0) * 1, z - (ux ? (t % 4 === 0 ? 1 : -1) : 0) * 1]; };
    for (const t of [0, 3, 8, 11, 16, 19, 24, 27]) {
      const [x, z] = side(t);
      c.light(x, z, 1, 1, { floor: true, col: 3, E: t < 4 ? 0.5 : 0.3, well: 0, dead: false, flick: false });
    }
    const P = 12, ox = r.int(5, 10), oz = r.int(5, 10);
    for (let z = oz; z < D - 3; z += P) for (let x = ox; x < W - 3; x += P) {
      let near = false;
      for (const [qx, qz] of cells) if (Math.abs(qx - x) < 5 && Math.abs(qz - z) < 5) { near = true; break; }
      if (!near && !c.anyKeep(x - 1, z - 1, x + 3, z + 3)) c.fillSolid(x, z, x + 2, z + 2);
    }
    for (let z = 6; z < D - 3; z += 8) for (let x = 6; x < W - 3; x += 8) c.panel(x, z, { dead: true, well: 0, size: [4, 4] });
    const ang = r() * 6.283;
    c.panel(hx + Math.round(Math.cos(ang) * 9), hz + Math.round(Math.sin(ang) * 9), { dead: false, flick: true, E: 0.7, well: 0, size: [2, 2] });
  },
};
