// Turns a block of the cell field into render + collision data: its light (bake.js), what is fixed to it (details.js), and
// the mesh: floor, ceiling and the wall strips wherever a neighbour's open space does not cover a cell's own, with the
// light stored per vertex.
// A cell has one open interval [F, C] and, on some levels, more above it (`decks`, genlib.js).
import { B, CELL, LAYER, DOOR_H, NOWATER, SOLID } from './genlib.js';
import { bake, PAD, BM, RW, T0, TW } from './bake.js';
import { fitOut, INSTANCE_FLOATS } from './details.js';
import { placesOf } from './places.js';
import { PROP_FLOATS, boundsOf } from './crafted.js';
import { meshSlides } from './slidemesh.js';
import { meshGrown, shade } from './growth.js';
import { meshBuilt } from './softplay.js';
import { meshBelts } from './beltmesh.js';
import { crosses } from './belts.js';
import * as ESC from './escalator.js';
import { roofSkin, roofAt } from './stadium-roof.js';
import { hash } from './rng.js';

// A list of numbers that grows. The mesher's own are kept from one block to the next (`BUFS`), and only
// what is in them is copied out: they grow to the size of the biggest block and stay there
class Buf {
  constructor(n, T = Float32Array) { this.a = new T(n); this.n = 0; this.T = T; }
  empty() { this.n = 0; return this; }
  need(k) {
    if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; }
  }
  done() { return this.a.slice(0, this.n); }
}

const BUFS = {
  pos: new Buf(60000), lig: new Buf(80000), inf: new Buf(80000), idx: new Buf(40000, Uint32Array), direction: new Buf(60000, Int8Array),
  wpos: new Buf(3000), wlig: new Buf(3000), widx: new Buf(1500, Uint32Array),
  bpos: new Buf(3000), blig: new Buf(4000), bidx: new Buf(1500, Uint32Array),
};

export function buildChunk(world, bi, bj) {
  const { cfg } = world, { fit } = cfg, inset = fit.sunk || 0;
  const zd = world.zoneAt(bi, bj), home = world.getData(zd);
  const x0 = bi * B - PAD, z0 = bj * B - PAD;
  const reg = world.fillRegion(x0, z0, RW, RW);
  const { F, C, wat, dd, bal } = reg;
  const lights = world.lightsIn(x0, z0, x0 + RW, z0 + RW);
  // escalators that go on under other people's floors (escalator.js): what is open under the global cell (x, z)
  const drift = cfg.drift ? cfg.drift(world, bi, bj) : [];
  const deep = (x, z) => { for (const run of drift) { const q = ESC.under(run, x, z); if (q) return { F: ESC.floorAt(run, q.k) + (q.j === 0 || q.j === 3 ? 1 : 0), C: ESC.floorAt(run, q.k) + ESC.HIGH, run, ...q }; } return null; };
  for (const run of drift) reg.props.push(...ESC.rails(run, bi, bj));
  // what a body meets, as it is; and from here on what is seen, where that is another thing (`thin`, genlib.js)
  const met = reg.thin.length ? [reg, ...reg.decks].map((d) => ({ F: d.F.slice(), C: d.C.slice(), fm: d.fm.slice() })) : null, { mute } = reg;
  for (const [i, list] of reg.thin) [reg, ...reg.decks].forEach((d, k) => { const s = list[k]; d.F[i] = s ? s[0] : SOLID; d.C[i] = s ? s[1] : SOLID; if (s) { d.fm[i] = s[2].f; d.wm[i] = s[2].w; d.cm[i] = s[2].c; } });
  // how many spaces has the most crowded cell around here?
  let NL = 1;
  if (reg.decks) while (NL <= reg.decks.length && (reg.decks[NL - 1].F.some((f) => f < 5000) || (met && met[NL].F.some((f) => f < 5000)))) NL++;
  const all = [reg, ...(reg.decks || []).slice(0, NL - 1)];
  const LF = all.map((d) => d.F), LC = all.map((d) => d.C), LFM = all.map((d) => d.fm), LWM = all.map((d) => d.wm), LCM = all.map((d) => d.cm), LEM = all.map((d) => d.emi), LEC = all.map((d) => d.emc);

  const { fin, moment, spill } = bake(world, reg, lights, all);   // (the light, per storey: bake.js)
  // Keep the original plinths for collisions. Render real furniture in their place.
  const collision = all.map((d) => ({ F: d.F.slice(), fm: d.fm.slice() }));
  // (belts are drawn by themselves: the floor goes on under them)
  for (const b of reg.belts) for (let k = 0, q = b.plinth; k < q.length; k += 5) {
    const x = q[k] - x0, z = q[k + 1] - z0, i = x + z * RW;
    if (x >= 0 && z >= 0 && x < RW && z < RW && Math.abs(F[i] - q[k + 2]) < .001) { F[i] = q[k + 3]; reg.fm[i] = q[k + 4]; }
  }
  const lighting = (i, k, floor = LF[k][i]) => {
    const q = i % RW - T0 + (Math.floor(i / RW) - T0) * TW;
    const m = moment[k], u = q * 4, weight = m[u + 3] + .002;
    const l = fin[k];
    return [l[0][q], l[1][q], l[2][q], l[3][q], m[u] / weight, m[u + 1] / weight, m[u + 2] / weight, floor];
  };
  // A stadium's roof (stadium-roof.js) is in the light of the ground under it: of its middle, a few metres in from the walls, or whatever is
  // lit behind a doorway would go all the way up over it. (On a house there, of the space over its own roof)
  const plan = home.roof, near = (v, a, b) => Math.max(a + 2.6, Math.min(b - 2.6, v)), roof = plan && { plan, light: (x, z) => {
    const i = Math.floor(near(x, plan.walls[0], plan.walls[1]) / CELL) - x0 + (Math.floor(near(z, plan.walls[2], plan.walls[3]) / CELL) - z0) * RW;
    let k = 0;
    while (k + 1 < NL && LF[k + 1][i] < 5000) k++;
    return lighting(i, k);
  } };
  const { boxes, rods, glass, leaves, holds, balls, counts, props, crafts, gives, giving, given } = fitOut(world, reg, bi, bj, lighting, roof);

  // ---------------- light at a grid vertex, seen from height y: the average of the spaces around
  // the vertex that contain y (so a floor is not lit by the room above or below it). Which of them
  // do is all it depends on, so it is kept for each vertex: the four cells round it, their floors, walls
  // and ceilings mostly ask for the same
  const VW = B + 1, VN = VW * VW;
  const round = new Int32Array(VN).fill(-1);   // which spaces those were
  const cl = new Float32Array(VN * 5);         // r, g, b, flicker, occlusion
  const angles = new Float32Array(VN * 3), underProp = new Float32Array(VN), upper = new Float32Array(VN * 4);
  const at = [0, 0, 0, 0];                     // the vertices of the cell in hand
  const wx0 = bi * B * CELL, wz0 = bj * B * CELL;
  const AOT = [1, .83, .59, .42, .33];
  const corner = (ci, vx, vz, y) => {
    const v = at[ci] = vx + vz * VW, r0 = vx - 1 + PAD + (vz - 1 + PAD) * RW;
    let spaces = 0;
    for (let e = 0; e < 4; e++) {
      const ri = r0 + (e & 1) + (e >> 1) * RW;
      let la = 0;
      while (la < NL && !(LF[la][ri] < 5000 && y >= LF[la][ri] && y <= LC[la][ri])) la++;
      spaces |= la << (e * 4);
    }
    if (round[v] === spaces) return;
    round[v] = spaces;
    let covered = 0, n = 0, r = 0, g = 0, b = 0, fl = 0, dx = 0, dy = 0, dz = 0, sum = .002;
    let sr = 0, sg = 0, sb = 0, sf = 0;
    for (let e = 0; e < 4; e++) {
      const la = (spaces >> (e * 4)) & 15;
      if (la === NL) continue;
      const ox = (e & 1) - 1, oz = (e >> 1) - 1, ri = r0 + (e & 1) + (e >> 1) * RW;
      const f = fin[la], k = vx + ox + BM + (vz + oz + BM) * TW;
      const m = moment[la], u = k * 4;
      if (collision[la].F[ri] > LF[la][ri] + .1) {
        // Contact is strongest on the side facing away from the lamps.
        covered += 1 + ((ox + .5) * m[u] + (oz + .5) * m[u + 2]) / (m[u + 3] + .002);
      }
      const p = spill[la];
      sr += p[u]; sg += p[u + 1]; sb += p[u + 2]; sf += p[u + 3];
      dx += m[u]; dy += m[u + 1]; dz += m[u + 2]; sum += m[u + 3];
      n++; r += f[0][k]; g += f[1][k]; b += f[2][k]; fl += f[3][k];
    }
    const o = v * 5, j = v * 4, scale = n ? 1 / n : 0;
    if (n) { cl[o] = r / n; cl[o + 1] = g / n; cl[o + 2] = b / n; cl[o + 3] = fl / n; }
    else cl[o] = cl[o + 1] = cl[o + 2] = cl[o + 3] = 0;
    cl[o + 4] = AOT[4 - n];
    upper[j] = sr * scale; upper[j + 1] = sg * scale; upper[j + 2] = sb * scale; upper[j + 3] = sf * scale;
    underProp[v] = 1 / (1 + covered * .75) * (home.grown.length ? shade(home.grown, wx0 + vx * CELL, wz0 + vz * CELL) : 1);
    angles[v * 3] = dx / sum; angles[v * 3 + 1] = dy / sum; angles[v * 3 + 2] = dz / sum;
  };

  // ---------------- mesh
  const { pos, lig, inf, idx, direction, wpos, wlig, widx, bpos, blig, bidx } = BUFS;
  const bcell = bal ? new Uint16Array(B * B) : null;   // which square of the surface of balls is over a cell (from 1)
  for (const b of Object.values(BUFS)) b.empty();
  let nv = 0, fv = 0;
  // (v: the grid vertex whose light it has; its colour is r, g, b, a)
  const vert = (x, y, z, r, g, b, a, h, hc, v = -1) => {
    pos.need(3); lig.need(4); inf.need(4); direction.need(3);
    const P = pos.a, G = lig.a, I = inf.a, D = direction.a, p = nv * 3, q = nv * 4;
    P[p] = x; P[p + 1] = y; P[p + 2] = z;
    G[q] = r; G[q + 1] = g; G[q + 2] = b; G[q + 3] = a;
    I[q] = 0; I[q + 1] = h; I[q + 2] = hc; I[q + 3] = 0;
    if (v < 0) D[p] = D[p + 1] = D[p + 2] = 0;
    else { D[p] = Math.round(127 * angles[v * 3]); D[p + 1] = Math.round(127 * angles[v * 3 + 1]); D[p + 2] = Math.round(127 * angles[v * 3 + 2]); }
    nv++;
    pos.n = direction.n = nv * 3; lig.n = inf.n = nv * 4;
  };
  // corners: 0 = (xa, za), 1 = (xb, za), 2 = (xa, zb), 3 = (xb, zb)
  const vl = (x, y, z, ci, m, h, hc) => {
    const v = at[ci], o = v * 5;
    if (h === 0 && cl[o + 4] < .5) m *= .72;   // dirt in a closed inside corner
    vert(x, y, z, cl[o] * m, cl[o + 1] * m, cl[o + 2] * m, cl[o + 3] * m, h, hc, v);
    if (hc < 2) {
      const falloff = 1 - hc * .5;
      for (let j = 0; j < 4; j++) lig.a[lig.n - 4 + j] += upper[v * 4 + j] * falloff;
    }
  };
  const vo = (x, y, z, ci, m) => vl(x, y, z, ci, m * cl[at[ci] * 5 + 4], 100, 100);
  const face = (code, wl) => {
    const b0 = fv;
    for (let k = 0; k < 4; k++) { inf.a[(b0 + k) * 4] = code; inf.a[(b0 + k) * 4 + 3] = wl; }
    const lum = (k) => lig.a[(b0 + k) * 4] + lig.a[(b0 + k) * 4 + 1] + lig.a[(b0 + k) * 4 + 2] + lig.a[(b0 + k) * 4 + 3];
    idx.need(6);
    // split along the diagonal with the smoother light gradient
    if (Math.abs(lum(0) - lum(2)) <= Math.abs(lum(1) - lum(3))) {
      idx.a[idx.n++] = b0; idx.a[idx.n++] = b0 + 1; idx.a[idx.n++] = b0 + 2; idx.a[idx.n++] = b0; idx.a[idx.n++] = b0 + 2; idx.a[idx.n++] = b0 + 3;
    } else {
      idx.a[idx.n++] = b0 + 1; idx.a[idx.n++] = b0 + 2; idx.a[idx.n++] = b0 + 3; idx.a[idx.n++] = b0 + 1; idx.a[idx.n++] = b0 + 3; idx.a[idx.n++] = b0;
    }
    fv = nv;
  };
  // One old leak in a quarter of the 5 m squares. Leave room for the whole mark
  // inside its square. The same coordinates on the carpet pick out the damp below.
  // Horizontal faces have no use for the two wall heights in aInfo.
  const leak = (x, z) => {
    const sx = Math.floor(x / 10), sz = Math.floor(z / 10);
    const bits = hash(world.seed, sx, sz, 931 + world.level);
    if ((bits & 7) > 1) return;
    const u = (x - sx * 10) * CELL - 1.25 - ((bits >> 3) & 255) * (2.5 / 255);
    const v = (z - sz * 10) * CELL - 1.25 - ((bits >> 11) & 255) * (2.5 / 255);
    if (u > 1.25 || v > 1.25 || u < -1.75 || v < -1.75) return;
    const rx = .33 + ((bits >> 19) & 63) * .009, rz = .26 + ((bits >> 25) & 63) * .01;
    for (let i = 0; i < 4; i++) {
      inf.a[(fv + i) * 4 + 1] = (u + (pos.a[(fv + i) * 3] - x * CELL)) / rx;
      inf.a[(fv + i) * 4 + 2] = (v + (pos.a[(fv + i) * 3 + 2] - z * CELL)) / rz;
    }
  };
  // Ground that bends (relief.js): how high corner q of cell i is, and which of its corners is that of the cell on side d of it
  const { soft, G } = reg, ACROSS = [[1, , 3, ], [, 0, , 2], [2, 3, , ], [, , 0, 1]], own = [0, 0, 0, 0];
  const high = (i, q) => (soft && soft[i] ? G[i * 4 + q] : F[i]);
  // which way it leans at a vertex, and what that does to the light there: more on the side towards the lamps, less behind it
  const lean = (v, vx, vz) => {
    let w = 0, e = 0, n = 0, s = 0, any = 0, m = 0, o = 0;
    for (let k = 0; k < 4; k++) { const i = vx - 1 + PAD + (k & 1) + (vz - 1 + PAD + (k >> 1)) * RW; if (F[i] > 5000) { o++; continue; } if (soft[i]) any = 1; m = Math.max(m, F[i]); if (k & 1) e += F[i]; else w += F[i]; if (k > 1) s += F[i]; else n += F[i]; }
    if (!any || o) return 1;
    const gx = (e - w) / 2 / CELL, gz = (s - n) / 2 / CELL;
    if (Math.abs(gx) > 1 || Math.abs(gz) > 1) return 1;
    const x = angles[v * 3], y = Math.max(.3, angles[v * 3 + 1]), z = angles[v * 3 + 2];
    return Math.max(.5, Math.min(1.35, ((y - gx * x - gz * z) / y) / Math.hypot(1, gx, gz) - .12 * Math.hypot(gx, gz)));
  };
  const ends = [[2, 0], [1, 3], [0, 1], [3, 2]];
  const hot = ci => { const j = 4 * at[ci]; return upper[j] + upper[j + 1] + upper[j + 2] + upper[j + 3] > .01; };
  // wall strip for cell (x,z) facing direction d, from yb to yt
  const strip = (x, z, d, yb, yt, layer, hb, ht, cb, ct, mb, mt, wl) => {
    const a = ends[d][0], b = ends[d][1], code = layer * 4 + (d < 2 ? 1 : 2);
    const xa = wx0 + (x + (a & 1)) * CELL, za = wz0 + (z + (a >> 1)) * CELL;
    const xb = wx0 + (x + (b & 1)) * CELL, zb = wz0 + (z + (b >> 1)) * CELL;
    return lap(xa, za, xb, zb, a, b, code, yb, yt, hb, ht, cb, ct, mb, mt, wl);
  };
  // (each strip is a millimetre bigger than its part of the wall all round: beside stairs the next one begins at another
  // height, and where edges do not meet corner to corner, dots of whatever is behind the wall shine through)
  // (ta, tb: how much higher the ground is than its cell at either end of the foot of this wall)
  let ta = 0, tb = 0;
  const lap = (xa, za, xb, zb, a, b, code, yb, yt, hb, ht, cb, ct, mb, mt, wl) => {
    const ex = Math.sign(xb - xa) * .001, ez = Math.sign(zb - za) * .001;
    xa -= ex; za -= ez; xb += ex; zb += ez; yb -= .001; yt += .001;
    vl(xa, yb + ta, za, a, mb, hb, cb); vl(xb, yb + tb, zb, b, mb, hb, cb);
    // Only subdivide where a nearby panel can actually reach the wall.
    if (ct === 0 && cb > 2.01 && (hot(a) || hot(b))) {
      const y = yt - 2, h = ht === 100 ? 100 : ht - 2;
      vl(xb, y, zb, b, mt, over(h, tb), 2); vl(xa, y, za, a, mt, over(h, ta), 2);
      face(code, wl);
      vl(xa, y, za, a, mt, over(h, ta), 2); vl(xb, y, zb, b, mt, over(h, tb), 2);
    }
    vl(xb, yt, zb, b, mt, over(ht, tb), ct); vl(xa, yt, za, a, mt, over(ht, ta), ct);
    face(code, wl);
  };
  const over = (h, t) => (h === 100 ? h : h - t);
  const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const lcol = cfg.lightCols;
  // a wall this far down into a hole is a shaft, and this far up over a door is lost in the dark
  const DEEP = cfg.tall ? 1e9 : cfg.deep || (cfg.layers ? 12 : 3.5), HIGH = cfg.tall ? 1e9 : cfg.high || 9;
  let yMin = 1e9, yMax = -1e9;

  // state of the wall being emitted (set by the loop below)
  let cx = 0, cz = 0, cd = 0, ck = 0, cri = 0, crj = 0, ca = 0, cb = 0, cwl = 0, cwm = 0, csolid = false, cglow = 1;
  // the part [s, t] of the current space that the neighbour in direction cd closes off;
  // nk: the neighbour's storey whose floor ends the wall at t (-1 if none)
  const wall = (s, t, nk) => {
    const hgt = t - s;
    if (hgt <= 1e-3) return;
    const atCeil = t >= cb - 1e-3;
    if (s <= ca + 1e-3) {
      if (nk >= 0 && hgt <= 0.45) strip(cx, cz, cd, s, t, LFM[nk][crj], 100, 100, 100, 100, 0.9, 1, cwl);
      else if (ck === 0 && (dd[cri] >> cd) & 1 && hgt > DOOR_H + 0.05) {
        strip(cx, cz, cd, s, s + DOOR_H, LAYER.DOOR, 0, DOOR_H, 100, 100, 1, 1, cwl);
        // Texture the entire pair locally. A door can start on either half metre.
        const along = cd < 2 ? RW : 1;
        let n = 0;
        while (n < 12 && (dd[cri - (n + 1) * along] & (1 << cd))) n++;
        for (let k = nv - 4; k < nv; k++) {
          const u = pos.a[k * 3 + (cd < 2 ? 2 : 0)] - (cd < 2 ? wz0 + cz * CELL : wx0 + cx * CELL);
          inf.a[k * 4 + 2] = (n & 1) * CELL + u;
        }
        strip(cx, cz, cd, s + DOOR_H, t, cwm, DOOR_H, hgt, hgt - DOOR_H, 0, 1, 1, cwl);
      } else if (hgt > DEEP && !csolid && !(cwl > ca + 0.02)) {
        // deep shaft: light dies with depth (under water the shader does that)
        strip(cx, cz, cd, t - 3, t, cwm, 100, 100, 100, 100, 0.22, 1, cwl);
        if (hgt > 9) { strip(cx, cz, cd, t - 9, t - 3, cwm, 100, 100, 100, 100, 0.015, 0.22, cwl); strip(cx, cz, cd, s, t - 9, cwm, 100, 100, 100, 100, 0, 0.015, cwl); }
        else strip(cx, cz, cd, s, t - 3, cwm, 0, hgt - 3, 100, 100, 0.08, 0.22, cwl);
      } else strip(cx, cz, cd, s, t, cwm, 0, hgt, atCeil ? hgt : 100, atCeil ? 0 : 100, 1, 1, cwl);
    } else if (atCeil && hgt > HIGH) {
      strip(cx, cz, cd, s, s + 3, cwm, 100, 100, 100, 100, 0.6, 0.12, cwl);
      strip(cx, cz, cd, s + 3, s + 9, cwm, 100, 100, 100, 100, 0.12, 0, cwl);
      strip(cx, cz, cd, s + 9, t, cwm, 100, 100, 100, 100, 0, 0, cwl);
    // where a ceiling of the offices steps down by a little (a beam, a vault, over stairs) that is plaster, not a strip
    // of wallpaper; over a doorway it is the wall
    } else if (atCeil && !csolid && hgt <= beam && C[crj] - F[crj] > 2.35) {
      strip(cx, cz, cd, s, t, LAYER.PLASTER, 100, 100, 100, 100, .8, .8, cwl);
    // (over 100: a wall that does not go down to the floor, and how far over it: for the paintings that go on over a door)
    } else if (atCeil) strip(cx, cz, cd, s, t, cwm, 100 + s - ca, 100 + t - ca, hgt, 0, cglow, cglow, cwl);
    else strip(cx, cz, cd, s, t, cwm, 100 + s - ca, 100 + t - ca, 100, 100, 1, 1, cwl);   // the edge of a deck
  };

  const beam = fit.beams ? fit.beams[zd.arch] ?? .45 : 0;
  let top = 0;   // the highest space of the block
  // is it the same ceiling, with nothing in it, over the four cells from i on? (the space that ends at it need not be the same number in all of them)
  const four = (k, i, y) => [0, 1, RW, RW + 1].every((o) => { let q = NL - 1; while (q > 0 && LF[q][i + o] > 5000) q--; return LF[q][i + o] < 5000 && LC[q][i + o] === y && LCM[q][i + o] === fit.shed && !(LEM[q][i + o] > 0); });
  for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
    const ri = x + PAD + (z + PAD) * RW;
    if (F[ri] > 5000) continue;
    const xa = wx0 + x * CELL, xb = xa + CELL, za = wz0 + z * CELL, zb = za + CELL;
    for (let k = 0; k < NL; k++) {
      const a = LF[k][ri];
      if (a > 5000) break;
      const b = LC[k][ri];
      if (k > top) top = k;
      if (a < yMin) yMin = a;
      if (b > yMax) yMax = b;
      // (under a roof that is drawn by itself: no ceiling, and the walls go on up behind it)
      const under = plan && b > roofAt(plan, xa + CELL / 2, za + CELL / 2) - .02;
      const wl = k ? NOWATER : wat[ri];
      // Share a consistent sampling height across the pool rim and stair edges.
      const balls = bal && !k && bal[ri] > a + .02 ? bal[ri] : -1e4;
      const yr = Math.min(b - .01, Math.max(wl, a, balls) + .75);
      corner(0, x, z, yr); corner(1, x + 1, z, yr); corner(2, x, z + 1, yr); corner(3, x + 1, z + 1, yr);
      const e = LEM[k][ri], ec = LEC[k][ri];
      const ceiling = LCM[k][ri], hushed = mute && mute[ri] > -5000;   // (nothing of it but the ceiling of the hall)
      // Also under a panel, so the damp patch on the carpet is not cut short.
      const stains = fit.stained && (ceiling === 4 || ceiling === 5);
      let er = 0, eg = 0, eb = 0, ea = 0;
      if (e > 0) {
        const c3 = lcol[ec & 15];
        if (ec & 128) { ea = e; er = c3[0] * e * 0.04; eg = c3[1] * e * 0.04; eb = c3[2] * e * 0.04; }
        else { er = c3[0] * e; eg = c3[1] * e; eb = c3[2] * e; }
      }
      // floor
      if (hushed && (k || !reg.bed || !reg.bed[ri])) { /* (built) */ } else if (e > 0 && (ec & 64)) {
        vert(xa, a, za, er, eg, eb, ea, 100, 100); vert(xa, a, zb, er, eg, eb, ea, 100, 100);
        vert(xb, a, zb, er, eg, eb, ea, 100, 100); vert(xb, a, za, er, eg, eb, ea, 100, 100);
        face(LAYER.LIGHT * 4, wl);
      } else {
        if (soft && !k) for (let q = 0; q < 4; q++) { own[q] = high(ri, q); if (own[q] < yMin) yMin = own[q]; } else own.fill(a);
        const lit = (q) => underProp[at[q]] * (soft && !k ? lean(at[q], x + (q & 1), z + (q >> 1)) : 1);
        vo(xa, own[0], za, 0, lit(0)); vo(xa, own[2], zb, 2, lit(2));
        vo(xb, own[3], zb, 3, lit(3)); vo(xb, own[1], za, 1, lit(1));
        if (stains && fit.damp?.includes(LFM[k][ri])) leak(bi * B + x, bj * B + z);
        face(LFM[k][ri] * 4, wl);
      }
      // walls: whatever part of [a, b] the neighbour's open space does not cover
      cx = x; cz = z; ck = k; cri = ri; ca = a; cb = b; cwl = wl; cwm = LWM[k][ri];
      cglow = cfg.water && e > 0.1 && !(ec & 64) ? 2.2 : 1;   // (the sides of a light well)
      if (!hushed) for (let d = 0; d < 4; d++) {
        const rj = ri + NB[d][0] + NB[d][1] * RW;
        cd = d; crj = rj; csolid = F[rj] > 5000;
        let s = a;
        if (mute && mute[rj] > -5000) { csolid = true; if (!(reg.bed && reg.bed[rj] && F[rj] >= a - .01)) { wall(a, Math.min(b, mute[rj]), -1); } continue; }   // (dug beside what is built: down to there)
        // (the mouth of an escalator that goes on under there: no wall across it)
        const T = drift.length && deep(bi * B + x + NB[d][0], bj * B + z + NB[d][1]);
        if (T && T.F - (T.j === 0 || T.j === 3 ? 1 : 0) < b && T.C > s) { const floor = T.F - (T.j === 0 || T.j === 3 ? 1 : 0); if (floor > s + 1e-3) wall(s, floor, -1); s = Math.min(b, T.C); }
        // (between two floors of which one bends, there is a riser only as far as their edges do not meet)
        const bent = soft && !k && (soft[ri] || soft[rj]);
        if (bent && !csolid && F[rj] < b && C[rj] > a) {
          const [p, q] = ends[d], pa = high(ri, p), qa = high(ri, q), pb = Math.max(pa, high(rj, ACROSS[d][p])), qb = Math.max(qa, high(rj, ACROSS[d][q]));
          if (pb - pa > 2e-3 || qb - qa > 2e-3) {
            const X = (o) => wx0 + (x + (o & 1)) * CELL, Z = (o) => wz0 + (z + (o >> 1)) * CELL, code = LFM[0][rj] * 4 + (d < 2 ? 1 : 2);
            vl(X(p), pa - .001, Z(p), p, .9, 100, 100); vl(X(q), qa - .001, Z(q), q, .9, 100, 100); vl(X(q), qb + .001, Z(q), q, 1, 100, 100); vl(X(p), pb + .001, Z(p), p, 1, 100, 100);
            face(code, wl);
          }
          s = C[rj];
        }
        if (soft && !k && soft[ri]) { ta = high(ri, ends[d][0]) - a; tb = high(ri, ends[d][1]) - a; }
        if (!csolid) for (let q = 0; q < NL && s < b - 1e-3; q++) {
          const Fn = LF[q][rj], Cn = LC[q][rj];
          if (Fn < b && Cn > s) { if (Fn > s + 1e-3) wall(s, Fn, q); if (Cn > s) s = Cn; }
        }
        if (under && !csolid && F[rj] < b) s = Math.max(s, C[rj] > b - 1.5 ? b : s);
        if (s < b - 1e-3) { if (s > a + 1e-3) ta = tb = 0; wall(s, under ? b + .9 : b, -1); }
        ta = tb = 0;
      }
      // water surface
      if (wl > a + 0.02) {
        wpos.need(12); wlig.need(12); widx.need(6);
        const b0 = wpos.n / 3;
        for (const [px, pz, ci] of [[xa, za, 0], [xa, zb, 2], [xb, zb, 3], [xb, za, 1]]) {
          wpos.a[wpos.n++] = px; wpos.a[wpos.n++] = wl; wpos.a[wpos.n++] = pz;
          const o = at[ci] * 5;
          wlig.a[wlig.n++] = cl[o]; wlig.a[wlig.n++] = cl[o + 1]; wlig.a[wlig.n++] = cl[o + 2];
        }
        widx.a[widx.n++] = b0; widx.a[widx.n++] = b0 + 1; widx.a[widx.n++] = b0 + 2; widx.a[widx.n++] = b0; widx.a[widx.n++] = b0 + 2; widx.a[widx.n++] = b0 + 3;
      }
      // the balls: a sheet over them, for the shader to draw them on (balls.js)
      if (balls > -5000) {
        bpos.need(12); blig.need(16); bidx.need(6);
        const b0 = bpos.n / 3;
        bcell[x + z * B] = b0 / 4 + 1;
        for (const [px, pz, ci] of [[xa, za, 0], [xa, zb, 2], [xb, zb, 3], [xb, za, 1]]) {
          bpos.a[bpos.n++] = px; bpos.a[bpos.n++] = balls; bpos.a[bpos.n++] = pz;
          const o = at[ci] * 5, m = .6 + .4 * cl[o + 4];
          for (let j = 0; j < 4; j++) blig.a[blig.n++] = cl[o + j] * m;
        }
        for (const j of [0, 1, 2, 0, 2, 3]) bidx.a[bidx.n++] = b0 + j;
      }
      // Sample ceilings from their own side of a header or deck, independent
      // of changes to the floor below.
      if (under || (hushed && b < home.zd.base + home.H - .02)) continue;
      if (e > 0 && !(ec & 64)) {
        const y = b + inset;
        if (y > yMax) yMax = y;
        vert(xa, y, za, er, eg, eb, ea, 100, 100); vert(xb, y, za, er, eg, eb, ea, 100, 100);
        vert(xb, y, zb, er, eg, eb, ea, 100, 100); vert(xa, y, zb, er, eg, eb, ea, 100, 100);
        face(LAYER.LIGHT * 4, wl);
        // Close the recess wherever the panel does not carry on. Up close the
        // frame (details.js) covers this, but distance drops the frame.
        if (inset) for (let d = 0; d < 4; d++) {
          const rj = ri + NB[d][0] + NB[d][1] * RW;
          if (LEM[k][rj] > 0 && !(LEC[k][rj] & 64) && LC[k][rj] === b) continue;
          strip(x, z, d, b, y, ceiling, 100, 100, 100, 100, .5, .5, wl);
        }
      } else if (fit.shed === ceiling && !(z & 1) && !(x & 1) && four(k, ri, b)) {   // (a black roof a long way up: four cells of it at a time)
        const y = b - .03;
        corner(0, x, z, y); corner(1, x + 2, z, y); corner(2, x, z + 2, y); corner(3, x + 2, z + 2, y);
        vo(xa, b, za, 0, .66); vo(xb + CELL, b, za, 1, .66); vo(xb + CELL, b, zb + CELL, 3, .66); vo(xa, b, zb + CELL, 2, .66);
        face(ceiling * 4, wl);
      } else if (!(fit.shed === ceiling && four(k, ri - (x & 1) - (z & 1) * RW, b))) {
        const ceilingY = b - .03;
        corner(0, x, z, ceilingY); corner(1, x + 1, z, ceilingY);
        corner(2, x, z + 1, ceilingY); corner(3, x + 1, z + 1, ceilingY);
        // Replacement ceiling tiles are still pale among the older ones.
        let m = .66;
        if (stains && ceiling === 4) {
          const age = hash(world.seed, bi * B + x, bj * B + z, 939) & 255;
          m *= age < 12 ? 1.18 : age > 242 ? .76 : .94 + age * .00047;
        }
        vo(xa, b, za, 0, m); vo(xb, b, za, 1, m); vo(xb, b, zb, 3, m); vo(xa, b, zb, 2, m);
        if (stains) leak(bi * B + x, bj * B + z);
        face(ceiling * 4, wl);
      }
    }
  }

  // ---------------- water going over an edge (falls.js): the stretches of it with a pool under them
  const falls = [];
  for (const f of home.falls) {
    const cell = (k) => (f.x + (f.ax ? k : f.nx < 0 ? -1 : 0) - x0) + (f.z + (f.ax ? (f.nz < 0 ? -1 : 0) : k) - z0) * RW;
    const mine = (k) => { const c = cell(k), x = c % RW - PAD, z = Math.floor(c / RW) - PAD; return x >= 0 && z >= 0 && x < B && z < B && F[c] < f.to && Math.abs(wat[c] - f.to) < .01; };
    for (let k = 0; k < f.w; k++) {
      if (!mine(k)) continue;
      const from = k;
      while (k < f.w && mine(k)) k++;
      const l = lighting(cell((from + k) >> 1), 0);
      falls.push((f.x + (f.ax ? from : 0)) * CELL, (f.z + (f.ax ? 0 : from)) * CELL, f.ax, (k - from) * CELL, f.nx, f.nz, f.y, f.to, f.spout ? 1 : 0, l[0], l[1], l[2]);
    }
  }

  // ---------------- slides and belts
  const inBlock = (x, z) => x >= wx0 && x < wx0 + B * CELL && z >= wz0 && z < wz0 + B * CELL;
  const lamp = (x, y, z) => {
    const gx = Math.floor(x / CELL) - x0, gz = Math.floor(z / CELL) - z0, i = gx + gz * RW, q = gx - T0 + (gz - T0) * TW;
    let k = 0;
    while (k + 1 < NL && LF[k + 1][i] < 5000 && LF[k + 1][i] <= y) k++;
    return LF[k][i] > 5000 ? [0, 0, 0, 0] : fin[k].map((l) => l[q]);
  };
  // Which cells there is nothing to be seen in or through (seen.js): solid from top to bottom, and nothing of a slide or a belt goes through them
  const solid = new Uint8Array(B * B);
  for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) solid[x + z * B] = F[x + PAD + (z + PAD) * RW] > 5000 ? 1 : 0;
  const pierce = (p) => { for (const q of p) { const x = Math.floor(q[0] / CELL) - bi * B, z = Math.floor(q[2] / CELL) - bj * B; for (let b = Math.max(0, z - 1); b <= Math.min(B - 1, z + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(B - 1, x + 1); a++) solid[a + b * B] = 0; } };
  const belts = home.belts.filter((b) => crosses(b, bi, bj));
  if (belts.length) {
    const [lo, hi] = meshBelts(belts, bi, bj, lamp, (p, uv, l, layer, w) => {
      pierce(p);
      for (let k = 0; k < 4; k++) vert(p[k][0], p[k][1], p[k][2], l[k][0], l[k][1], l[k][2], l[k][3], uv[k][0], uv[k][1]);
      face(layer * 4 + 3, w);
    });
    yMin = Math.min(yMin, lo); yMax = Math.max(yMax, hi);
  }
  if (home.slides.length) {
    const [lo, hi] = meshSlides(home.slides, bi, bj, lamp, (p, uv, l, layer, facing) => {
      pierce(p);
      for (let k = 0; k < 4; k++) {
        vert(p[k][0], p[k][1], p[k][2], l[k][0], l[k][1], l[k][2], l[k][3], uv[k][0], uv[k][1]);
        for (let j = 0; j < 3; j++) direction.a[direction.n - 3 + j] = Math.round(127 * facing[k][j]);   // (which way it faces, in place of where the light is from)
      }
      face(layer * 4 + 3, -1e4);
    }, cfg.plastic);
    yMin = Math.min(yMin, lo); yMax = Math.max(yMax, hi);
  }
  for (const run of drift) {
    const span = ESC.mesh(run, bi, bj, { tread: LAYER.SPECIAL, wall: cfg.driftWall, ceil: LAYER.PLASTER, lamp: LAYER.LIGHT }, (p, n, layer, l) => {
      pierce(p);
      const [a, b, c] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
      for (let k = 0; k < 4; k++) { const q = flip ? (4 - k) % 4 : k; vert(p[q][0], p[q][1], p[q][2], l[q][0], l[q][1], l[q][2], l[q][3], 100, 100); }
      face(layer * 4 + (n[1] ? 0 : n[0] ? 1 : 2), -1e4);
    });
    if (span) { yMin = Math.min(yMin, span[0]); yMax = Math.max(yMax, span[1]); }
  }
  if (plan) {
    const g = [0, 0, 0, 0];
    roofSkin(plan, bi, bj, (p, uv, layer, paint, n) => {
      const [a, b, c] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], down = n[1] < 0;
      const flip = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0;
      for (let k = 0; k < 4; k++) {
        const q = flip ? 3 - k : k, [x, y, z] = p[q], v = down ? .62 : .8;
        g.fill(0);
        for (const [dx, dz] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) { const l = roof.light(x + dx, z + dz); for (let j = 0; j < 4; j++) g[j] += l[j] * v / 4; }
        vert(x, y, z, g[0], g[1], g[2], g[3], uv[q][0], uv[q][1]);
        if (y > yMax) yMax = y;
      }
      face(layer * 4 + 3, -1e4 - paint);
    });
  }
  const crowns = [0, 0, 0, 0], over1 = (v) => { const S = B * CELL; crowns[0] = Math.max(crowns[0], wx0 - v[0]); crowns[1] = Math.max(crowns[1], v[0] - wx0 - S); crowns[2] = Math.max(crowns[2], wz0 - v[2]); crowns[3] = Math.max(crowns[3], v[2] - wz0 - S); };   // (how far what grows here hangs over the edges of the block)
  if (home.grown.length) {
    const [lo, hi] = meshGrown(home.grown, bi, bj, lamp, (V, T, layer) => {
      const b0 = nv;
      for (const v of V) { over1(v); vert(v[0], v[1], v[2], v[5], v[6], v[7], v[8], v[3], v[4]); direction.a[direction.n - 3] = 26; direction.a[direction.n - 2] = 100; direction.a[direction.n - 1] = 14; }   // (its light comes from over it)
      for (let k = b0; k < nv; k++) { inf.a[k * 4] = layer * 4 + 3; inf.a[k * 4 + 3] = -1e4; }
      idx.need(T.length);
      for (const t of T) idx.a[idx.n++] = b0 + t;
      fv = nv;
    }, reg);
    yMin = Math.min(yMin, lo); yMax = Math.max(yMax, hi);
  }
  // What is built is there twice, in full and plain. In the index the full of it comes first, then all else, then the plain, so that either is drawn with the rest in one go
  // (`near`, `far`: from where, how many. chunks.js)
  const cuts = [];
  if (home.built.length) {   // (which way it faces goes in place of where the light is from, and aInfo.w says so, and what colour it is: materials.js)
    // (a cell gives its light only to what is in it, or on its floor, or up against its ceiling: not to what stands on something else)
    const here = (x, y, z) => { const i = Math.floor(x / CELL) - x0 + (Math.floor(z / CELL) - z0) * RW; for (let k = 0; k < NL && LF[k][i] < 5000; k++) if (y > LF[k][i] - .4 && y < LC[k][i] + .4) return lamp(x, Math.max(y, LF[k][i]), z); return [0, 0, 0, 0]; };
    const put = (V, T, layer, w) => {
      const b0 = nv;
      for (const v of V) { over1(v); vert(v[0], v[1], v[2], v[5], v[6], v[7], v[8], v[3], v[4]); for (let j = 0; j < 3; j++) direction.a[direction.n - 3 + j] = Math.round(127 * v[9 + j]); }
      for (let k = b0; k < nv; k++) { inf.a[k * 4] = layer * 4 + 3; inf.a[k * 4 + 3] = w; }
      idx.need(T.length);
      for (const t of T) idx.a[idx.n++] = b0 + t;
      fv = nv;
    };
    cuts.push(idx.n);
    const [lo, hi] = meshBuilt(home.built, bi, bj, here, put);
    cuts.push(idx.n);
    meshBuilt(home.built, bi, bj, here, put, true);
    yMin = Math.min(yMin, lo); yMax = Math.max(yMax, hi);
  }
  const toys = [];
  for (let k = 0; k < home.toys.length; k += 5) if (inBlock(home.toys[k], home.toys[k + 2])) toys.push(...home.toys.slice(k, k + 5));

  // ---------------- collision / gameplay data for the main thread
  const n = B * B, [i0 = idx.n, i1 = idx.n] = cuts, order = idx.a.slice(0, idx.n);
  if (i1 > i0) { order.set(idx.a.subarray(i0, i1), 0); order.set(idx.a.subarray(0, i0), i1 - i0); }
  const crop = (a) => {
    const o = new a.constructor(n);
    for (let z = 0; z < B; z++) { const q = PAD + (z + PAD) * RW; o.set(a.subarray(q, q + B), z * B); }
    return o;
  };
  const crop4 = (a) => { const o = new Float32Array(n * 4); for (let z = 0; z < B; z++) { const q = (PAD + (z + PAD) * RW) * 4; o.set(a.subarray(q, q + B * 4), z * B * 4); } return o; };
  // how bright each cell is (0..255 for 0..1; a flickering light counts for half): the camcorder's
  // lamp comes on by it (lamp.js)
  const glow = (k) => {
    const [r, g, b, a] = fin[k], out = new Uint8Array(n);
    for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
      const q = x + BM + (z + BM) * TW;
      out[x + z * B] = Math.min(255, Math.round(255 * (.3 * r[q] + .5 * g[q] + .2 * b[q] + .5 * a[q])));
    }
    return out;
  };
  // every space of the block's cells, from the bottom up (`hold`: the walls you can climb)
  const veil = [];
  if (met) {
    // (the cells are handed on as a body meets them, furniture and all; and what can be seen through though it is solid)
    const inside = (i) => { const x = i % RW - PAD, z = Math.floor(i / RW) - PAD; return x >= 0 && z >= 0 && x < B && z < B ? x + z * B : -1; };
    for (const [i, list] of reg.thin) {
      met.forEach((d, k) => { if (all[k]) { collision[k].F[i] = d.F[i]; collision[k].fm[i] = d.fm[i]; if (d.F[i] < 5000 && k > top) top = k; } });
      if (inside(i) >= 0) for (const s of list) veil.push(inside(i), s[0], s[1]);
    }
  }
  const spaces = all.slice(0, top + 1).map((d, k) => ({
    F: crop(collision[k].F), C: crop(met ? met[k].C : d.C), fm: crop(collision[k].fm), lit: glow(k), hold: d.hold ? crop(d.hold) : null,
  }));
  // ... and under them, where an escalator passes (a space more at the bottom of those cells)
  const sunk = [];
  if (drift.length) for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) { const q = deep(bi * B + x, bj * B + z); if (q) sunk.push([x + z * B, q]); }
  if (sunk.length) {
    const top = spaces[spaces.length - 1];
    spaces.push(Object.fromEntries(Object.entries(top).map(([k, a]) => [k, a && new a.constructor(n).fill(k === 'F' || k === 'C' ? SOLID : 0)])));
    for (const [i, q] of sunk) {
      for (let s = spaces.length - 1; s > 0; s--) for (const [k, a] of Object.entries(spaces[s])) if (a) a[i] = spaces[s - 1][k][i];
      const d = spaces[0];
      d.F[i] = q.F; d.C[i] = q.C; d.fm[i] = q.j === 0 || q.j === 3 ? cfg.driftWall : LAYER.SPECIAL; d.lit[i] = 0;
    }
  }
  const mine = lights.filter((l) => l.x >= bi * B && l.x < bi * B + B && l.z >= bj * B && l.z < bj * B + B);
  const lg = new Float32Array(mine.length * 4);
  mine.forEach((l, k) => { lg[k * 4] = l.x * CELL; lg[k * 4 + 1] = l.y; lg[k * 4 + 2] = l.z * CELL; lg[k * 4 + 3] = l.flick ? 1 : 0; });
  const out = {
    bi, bj, boxes, rods, glass, leaves, holds, balls, counts, props, crafts, gives, giving, given, direction: direction.done(),
    pos: pos.done(), light: lig.done(), info: inf.done(),
    // Even with the extra wall strips, most blocks fit in short indices.
    index: nv < 65536 ? new Uint16Array(order) : order, near: [0, i1], far: [i1 - i0, idx.n - i1 + i0],
    wpos: wpos.done(), wlight: wlig.done(), windex: widx.done(),
    ...spaces[0], soft: soft ? crop(soft) : null, G: soft ? crop4(G) : null, wat: crop(wat), decks: spaces.length > 1 ? spaces.slice(1) : null, lights: lg, drift: drift.length ? drift : null,
    belts: belts.map(({ plinth, ...b }) => b), flaps: home.flaps.filter((f) => inBlock(f.x, f.z)), shut: reg.shut ? crop(reg.shut) : null,
    bal: bal ? crop(bal) : null, bpos: bpos.done(), blight: blig.done(), bindex: bidx.done(), bcell,
    solid, reach: overhang([boxes, rods, glass, leaves, holds, balls], wx0, wz0, crowns, props, crafts),
    veil: Float32Array.from(veil), falls: Float32Array.from(falls), places: placesOf(reg, bi, bj, props, crafts), toys: Float32Array.from(toys), slides: home.slides.filter((s) => inBlock(s.pts[0], s.pts[2])),
    yMin: Math.max(yMin, -200), yMax,
    zone: { arch: zd.arch, H: home.H, base: zd.base, big: zd.bw * zd.bh, flood: zd.flood, mix: zd.mix || 0 },
  };
  out.transfer = [props.buffer, gives.buffer, giving.buffer, given.buffer, holds.buffer, balls.buffer, leaves.buffer, glass.buffer, out.direction.buffer, boxes.buffer, rods.buffer, out.pos.buffer, out.light.buffer, out.info.buffer, out.index.buffer, out.wpos.buffer, out.wlight.buffer, out.windex.buffer, out.wat.buffer, lg.buffer, solid.buffer];
  out.transfer.push(out.bpos.buffer, out.blight.buffer, out.bindex.buffer, out.toys.buffer, out.falls.buffer, out.veil.buffer, out.places.buffer);
  if (out.soft) out.transfer.push(out.soft.buffer, out.G.buffer);
  if (reg.shut) out.transfer.push(out.shut.buffer);
  if (bal) out.transfer.push(out.bal.buffer, bcell.buffer);
  for (const d of spaces) for (const a of Object.values(d)) if (a) out.transfer.push(a.buffer);
  return out;
}

// how far what stands in a block at (X, Z) reaches over its west, east, north and south edge (m); null: nowhere. R: how far something else does already
function overhang(batches, X, Z, R, props, crafts) {
  const S = B * CELL;
  for (let i = 0; i < props.length; i += PROP_FLOATS) {   // (as far as the sphere round its box)
    const b = boundsOf(crafts[props[i + 8]]), r = props[i + 7] * Math.hypot(Math.max(-b[0], b[3]), props[i + 3] || props[i + 5] ? Math.max(-b[1], b[4]) : 0, Math.max(-b[2], b[5])), x = props[i] - X, z = props[i + 2] - Z;
    R[0] = Math.max(R[0], r - x); R[1] = Math.max(R[1], x + r - S); R[2] = Math.max(R[2], r - z); R[3] = Math.max(R[3], z + r - S);
  }
  for (const a of batches) for (let i = 0; i < a.length; i += INSTANCE_FLOATS) {
    const x = a[i] - X, z = a[i + 2] - Z, w = a[i + 3] / 2, h = a[i + 4] / 2, d = a[i + 5] / 2, r = Math.hypot(w, h, d);
    if (x > r && z > r && x < S - r && z < S - r) continue;
    const [p, q, s, t] = a.subarray(i + 6, i + 10);
    const u = Math.abs(1 - 2 * (q * q + s * s)) * w + Math.abs(2 * (p * q - s * t)) * h + Math.abs(2 * (p * s + q * t)) * d, v = Math.abs(2 * (p * s - q * t)) * w + Math.abs(2 * (q * s + p * t)) * h + Math.abs(1 - 2 * (p * p + q * q)) * d;
    R[0] = Math.max(R[0], u - x); R[1] = Math.max(R[1], x + u - S); R[2] = Math.max(R[2], v - z); R[3] = Math.max(R[3], z + v - S);
  }
  return R.some((r) => r > .03) ? R : null;
}
