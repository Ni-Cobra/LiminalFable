// Level 1 — the baths. Archetypes that only exist on the tile level: round pools under domes,
// canals with fords, halls with curved walls, a flooded cistern crossed by causeways.
import { vnoise } from './rng.js';
import { B, STEP, distField, fillTraps } from './genlib.js';

export const BATHS = {};

// where a portal's vestibule ends inside the zone (local cells), and the block it belongs to
function mouth(c, p) {
  const m = p.a + (p.w >> 1);
  if (p.side === 0) return { x: p.n + 3, z: m, bi: 0, bj: Math.floor(p.a / B) };
  if (p.side === 1) return { x: c.W - 3, z: m, bi: c.zd.bw - 1, bj: Math.floor(p.a / B) };
  if (p.side === 2) return { x: m, z: p.n + 3, bi: Math.floor(p.a / B), bj: 0 };
  return { x: m, z: c.D - 3, bi: Math.floor(p.a / B), bj: c.zd.bh - 1 };
}
// one meeting point per block, in an order where consecutive ones are neighbours
function hubs(c, r, spread) {
  const out = [];
  for (let bj = 0; bj < c.zd.bh; bj++) for (let k = 0; k < c.zd.bw; k++) {
    const bi = bj & 1 ? c.zd.bw - 1 - k : k;
    out.push({ x: bi * B + 24 + r.int(-spread, spread), z: bj * B + 24 + r.int(-spread, spread), bi, bj });
  }
  return out;
}

// Circular pools with concentric steps, each under a stepped dome with a light well in its crown.
BATHS.baths = {
  H: (r) => r.pick([4.4, 5.0, 5.6, 6.4]),
  gen(c, r) {
    const { W, D, base } = c;
    const occ = new Uint8Array(c.keep);
    const wl = base - 0.05;
    const want = r.int(1, 3) * c.zd.bw * c.zd.bh;
    const maxUp = Math.floor((c.H - 2.6) / STEP + 1e-6);
    let placed = 0;
    for (let tries = 0; tries < 90 && placed < want; tries++) {
      const R = r.int(6, 13);
      if (W < 2 * R + 12 || D < 2 * R + 12) continue;
      const cx = r.int(R + 5, W - R - 5), cz = r.int(R + 5, D - R - 5);
      let free = true;
      for (let z = cz - R - 5; z < cz + R + 5 && free; z++) for (let x = cx - R - 5; x < cx + R + 5; x++) if (occ[x + z * W]) { free = false; break; }
      if (!free) continue;
      for (let z = cz - R - 4; z < cz + R + 4; z++) for (let x = cx - R - 4; x < cx + R + 4; x++) occ[x + z * W] = 1;
      placed++;
      const dais = r() < 0.16;
      const mag = Math.min(r.int(3, 8), R - 2, dais ? maxUp : 99);
      const cap = Math.min(3, Math.floor((R - 1.2) / 2));   // dome steps; flat over the middle
      for (let z = cz - R - 1; z <= cz + R; z++) for (let x = cx - R - 1; x <= cx + R; x++) {
        const dist = Math.hypot(x + 0.5 - cx, z + 0.5 - cz), i = c.i(x, z);
        if (dist < R) {
          const L = Math.min(mag, Math.ceil(R - dist));   // one riser per ring: walkable by construction
          c.F[i] = base + (dais ? L : -L) * STEP;
          c.fm[i] = dais ? c.pal.floor2 : c.pal.basin;
          if (!dais && c.F[i] < wl - 0.04) c.wat[i] = wl;
        }
        if (!dais && dist < R + 1) c.C[i] = base + c.H + Math.min(cap, Math.floor((R + 1 - dist) / 2)) * 0.4;
        if (dais && R >= 7 && dist < 1.6) c.setSolid(x, z);   // a round pier in the middle
      }
      if (!dais) {
        if (r() < 0.62) c.light(cx - 2, cz - 2, 4, 4, { well: 1.2, E: 1.25, dead: false });
        else c.light(cx - 1, cz - 1, 2, 2, { floor: true, col: 1, E: 1.5, well: 0, dead: false });
      }
      // a ring of columns around it (spaced so that there is always room to walk between two)
      const rad = R + 2.5, np = Math.min(r.pick([0, 0, 6, 8, 10, 12]), Math.floor((2 * Math.PI * rad) / 6.5));
      const a0 = r() * 6.283;
      for (let k = 0; k < np; k++) {
        const x = Math.round(cx + Math.cos(a0 + (k / np) * 6.283) * rad - 1), z = Math.round(cz + Math.sin(a0 + (k / np) * 6.283) * rad - 1);
        c.fillSolid(x, z, x + 2, z + 2);
      }
    }
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP * 0.7);
  },
};

// A lattice of channels. Their walls are sheer; wherever a walkway crosses, the bed rises in
// steps to a ford, so there is always a way out of the water.
BATHS.canals = {
  H: (r) => r.pick([3.6, 4.0, 4.4]),
  gen(c, r) {
    const { W, D, base } = c;
    const cw = r.pick([3, 4, 4, 5, 6]), P = cw + r.int(5, 11);   // channel width, lattice period
    const mode = r.pick(['x', 'z', 'both', 'both']);
    const span = mode === 'both' ? P - cw : P;                  // length of a channel between two crossings
    const bw = Math.min(r.int(2, 4), Math.max(2, span - 6));    // width of the ford
    const depth = Math.max(2, Math.min(r.int(3, 5), (span - bw) >> 1));
    const ox = r.int(0, P - 1), oz = r.int(0, P - 1), wl = base - 0.05;
    const dk = distField(W, D, c.keep, true);
    const md = (v) => ((v % P) + P) % P;
    const b0 = (span - bw) >> 1;
    const ford = (t) => (t < b0 ? b0 - t : t >= b0 + bw ? t - (b0 + bw) + 1 : 0);   // risers down from the ford
    const off = mode === 'both' ? cw : 0;
    for (let z = 2; z < D - 1; z++) for (let x = 2; x < W - 1; x++) {
      const i = c.i(x, z);
      if (dk[i] >= 0 && dk[i] < 3) continue;
      const lx = md(x - ox), lz = md(z - oz);
      const inX = mode !== 'z' && lx < cw, inZ = mode !== 'x' && lz < cw;
      if (!inX && !inZ) continue;
      let L = depth;
      if (inX && !inZ) L = Math.min(L, ford(lz - off));
      else if (inZ && !inX) L = Math.min(L, ford(lx - off));
      c.C[i] += 0.6;                                             // the ceiling mirrors the water
      if (L === 0) { c.fm[i] = c.pal.floor2; continue; }
      c.F[i] = base - L * STEP; c.fm[i] = c.pal.basin; c.wat[i] = wl;
    }
    fillTraps(c, c.pal.floor);
    // long light wells over the water, lamps in the crossings
    const h = cw >> 1;
    for (let z = 3; z < D - 3; z++) for (let x = 3; x < W - 3; x++) {
      const lx = md(x - ox), lz = md(z - oz);
      const inX = mode !== 'z' && lx < cw, inZ = mode !== 'x' && lz < cw;
      if (inX && inZ) { if (lx === h && lz === h && r() < 0.4) c.light(x - 1, z - 1, 2, 2, { floor: true, col: 1, E: 1.3, well: 0, dead: false }); }
      else if (inX && lx === h && md(lz - off) % 8 === 4 && r() < c.zd.lightP) c.panel(x, z, { size: [2, 4] });
      else if (inZ && lz === h && md(lx - off) % 8 === 4 && r() < c.zd.lightP) c.panel(x, z, { size: [4, 2] });
      else if (!inX && !inZ && mode === 'both' && span >= 9 && lx === cw + (span >> 1) && lz === cw + (span >> 1)) {
        if (r() < 0.5 && !c.anyKeep(x - 2, z - 2, x + 3, z + 3)) c.fillSolid(x - 1, z - 1, x + 1, z + 1);   // a pier on the island
      }
    }
    c.lightGrid(r, P, P, c.zd.lightP * 0.4, { size: [2, 2] });
  },
};

// Halls with curved walls: noise carves the rooms, wide paths tie every doorway to the middle,
// and whatever a body could not reach is filled back in. The floor sinks and the ceiling domes
// with the distance to the nearest wall.
BATHS.meander = {
  H: (r) => r.pick([3.2, 3.6, 4.0]),
  gen(c, r) {
    const { W, D, base } = c, n = W * D;
    const sd = r.int(0, 1e6), fq = 1 / r.range(7, 11), th = r.range(0.46, 0.56);
    const open = new Uint8Array(n);
    for (let z = 2; z < D - 1; z++) for (let x = 2; x < W - 1; x++) {
      const gx = c.gx0 + x, gz = c.gz0 + z;
      const v = vnoise(sd, gx * fq, gz * fq) * 0.65 + vnoise(sd + 1, gx * fq * 2.2, gz * fq * 2.2) * 0.35;
      if (v < th) open[x + z * W] = 1;
    }
    const disc = (cx, cz, rad) => {
      const q = Math.ceil(rad);
      for (let dz = -q; dz <= q; dz++) for (let dx = -q; dx <= q; dx++) {
        const x = Math.round(cx) + dx, z = Math.round(cz) + dz;
        if (dx * dx + dz * dz <= rad * rad + 0.5 && x >= 2 && z >= 2 && x < W - 1 && z < D - 1) open[x + z * W] = 1;
      }
    };
    const path = (x0, z0, x1, z1, rad) => {
      const len = Math.hypot(x1 - x0, z1 - z0) || 1, bend = r.range(-0.3, 0.3) * len;
      const px = -(z1 - z0) / len, pz = (x1 - x0) / len, steps = Math.ceil(len * 2);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, o = Math.sin(t * Math.PI) * bend;
        disc(x0 + (x1 - x0) * t + px * o, z0 + (z1 - z0) * t + pz * o, rad);
      }
    };
    const hs = hubs(c, r, 7);
    for (const h of hs) disc(h.x, h.z, r.range(3, 6));
    for (let k = 1; k < hs.length; k++) path(hs[k - 1].x, hs[k - 1].z, hs[k].x, hs[k].z, r.pick([1.6, 2.2, 2.9]));
    for (const p of c.ports) {
      const m = mouth(c, p), h = hs.find((q) => q.bi === m.bi && q.bj === m.bj) || hs[0];
      disc(m.x, m.z, Math.min(8, p.w / 2 + 1));   // an apse behind every doorway
      path(m.x, m.z, h.x, h.z, r.pick([1.6, 2.2, 2.9]));
    }
    for (let i = 0; i < n; i++) if (c.keep[i]) open[i] = 1;
    // keep only what a 2x2 footprint can reach from the first hub
    const ok = new Uint8Array(n), seen = new Uint8Array(n);
    const fits = (i) => open[i] && open[i + 1] && open[i + W] && open[i + W + 1];
    const q = [Math.round(hs[0].x) + Math.round(hs[0].z) * W];
    seen[q[0]] = 1;
    while (q.length) {
      const i = q.pop();
      if (!fits(i)) continue;
      ok[i] = ok[i + 1] = ok[i + W] = ok[i + W + 1] = 1;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (j > W && j < n - W - 1 && !seen[j]) { seen[j] = 1; q.push(j); }
    }
    const solid = new Uint8Array(n);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = x + z * W;
      if (c.keep[i]) continue;
      if (!ok[i] || x < 1 || z < 1) { solid[i] = 1; if (x > 0 && z > 0) c.setSolid(x, z); }
    }
    const dw = distField(W, D, solid, true), dk = distField(W, D, c.keep, false);
    const maxD = r.pick([0, 1, 2, 2, 3, 4]), wl = base - 0.05;
    for (let i = 0; i < n; i++) {
      if (solid[i] || c.keep[i]) continue;
      const L = Math.max(0, Math.min(maxD, dw[i] - 2, dk[i] < 0 ? 99 : dk[i]));
      if (L > 0) { c.F[i] = base - L * STEP; c.fm[i] = c.pal.basin; c.wat[i] = wl; }
      c.C[i] = base + c.H + Math.min(3, Math.max(0, dw[i] - 2)) * 0.3;
    }
    // light: wells in the crowns of the domes, small panels in the passages, lamps under water
    const all = (x, z, f) => f(x + z * W) && f(x + 1 + z * W) && f(x + (z + 1) * W) && f(x + 1 + (z + 1) * W);
    for (let z = 3; z < D - 3; z += 5) for (let x = 3; x < W - 3; x += 5) {
      if (c.anyKeep(x, z, x + 2, z + 2) || !all(x, z, (i) => !solid[i])) continue;
      if (all(x, z, (i) => dw[i] >= 5)) {
        if (maxD >= 2 && r() < 0.22) c.light(x, z, 2, 2, { floor: true, col: 1, E: 1.4, well: 0, dead: false });
        else if (r() < c.zd.lightP) c.light(x, z, 2, 2, { well: 0.8 });
      } else if (all(x, z, (i) => dw[i] <= 2) && r() < c.zd.lightP * 0.6) c.light(x, z, 2, 2, { well: 0 });
    }
  },
};

// A dark hall of deep water and columns. Raised causeways tie the doorways together; their
// banks go down into the water one step at a time.
BATHS.cistern = {
  H: (r) => r.pick([5.6, 6.4, 7.2]),
  gen(c, r) {
    const { W, D, base } = c, n = W * D;
    const depth = r.int(3, 5), wl = base - 0.05;
    const walk = new Uint8Array(c.keep);
    const rect = (x0, z0, x1, z1) => {
      for (let z = Math.max(1, z0); z < Math.min(D, z1); z++) for (let x = Math.max(1, x0); x < Math.min(W, x1); x++) walk[x + z * W] = 1;
    };
    const way = (x0, z0, x1, z1) => {   // an L of walkway, three cells wide
      const xa = Math.min(x0, x1), xb = Math.max(x0, x1), za = Math.min(z0, z1), zb = Math.max(z0, z1);
      if (r() < 0.5) { rect(xa - 1, z0 - 1, xb + 2, z0 + 2); rect(x1 - 1, za - 1, x1 + 2, zb + 2); }
      else { rect(x0 - 1, za - 1, x0 + 2, zb + 2); rect(xa - 1, z1 - 1, xb + 2, z1 + 2); }
    };
    const hs = hubs(c, r, 8);
    for (const h of hs) { const s = r.int(3, 5); rect(h.x - s, h.z - s, h.x + s, h.z + s); }
    for (let k = 1; k < hs.length; k++) way(hs[k - 1].x, hs[k - 1].z, hs[k].x, hs[k].z);
    for (const p of c.ports) {
      const m = mouth(c, p), h = hs.find((q) => q.bi === m.bi && q.bj === m.bj) || hs[0];
      way(m.x, m.z, h.x, h.z);
    }
    const dk = distField(W, D, walk, false);
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const i = x + z * W;
      if (walk[i]) { c.fm[i] = c.pal.floor2; continue; }
      const L = Math.min(depth, dk[i]);
      c.F[i] = base - L * STEP; c.fm[i] = c.pal.basin;
      if (c.F[i] < wl - 0.04) c.wat[i] = wl;
    }
    // columns stand in the water, clear of the banks
    const P = r.pick([8, 10, 12]), fat = r() < 0.5, s = fat ? 4 : 2;
    const ox = r.int(3, 2 + P), oz = r.int(3, 2 + P);
    for (let z = oz; z < D - s - 2; z += P) for (let x = ox; x < W - s - 2; x += P) {
      let clear = true;
      for (let b = -1; b <= s && clear; b++) for (let a = -1; a <= s; a++) if (dk[x + a + (z + b) * W] < depth + 1) { clear = false; break; }
      if (!clear) continue;
      for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) if (!fat || !((a === 0 || a === 3) && (b === 0 || b === 3))) c.setSolid(x + a, z + b);
    }
    for (const h of hs) if (r() < 0.75) c.light(h.x - 2, h.z - 2, 4, 4, { well: 1.6, E: 1.5, dead: false, flick: false });
    const big = c.zd.bw * c.zd.bh;
    for (let k = r.int(2, 4) * big; k > 0; k--) {
      const x = r.int(5, W - 7), z = r.int(5, D - 7);
      if (dk[x + z * W] > depth && dk[x + 1 + (z + 1) * W] > depth) c.light(x, z, 2, 2, { floor: true, col: 1, E: 1.3, well: 0, dead: false });
    }
    for (let k = 0; k < 5 * big; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: r() < 0.75, flick: r() < 0.2, E: 1.2, well: 0, size: [2, 2] });
  },
};
