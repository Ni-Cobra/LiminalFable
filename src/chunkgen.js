// Turns a block of the cell field into render + collision data:
//   1. baked lighting: every fixture is ray-tested through the cells (in 3D, so door headers,
//      sills, pool rims, light wells and decks all cast shadows), then diffused for bounce
//   2. meshing: floor, ceiling and the wall strips wherever a neighbour's open space does not
//      cover a cell's own, with the light stored per vertex
// A cell has one open interval [F, C] and, on some levels, a second one [F2, C2] above it.
import { B, CELL, LAYER, DOOR_H, NOWATER } from './genlib.js';

import { fitOut } from './details.js';

const PAD = 36;   // context cells around the block
const BM = 8;     // bounce margin (= diffusion iterations)
const LR = 27;    // light reach in cells
const AMBIENT = [[0.016, 0.014, 0.009], [0.022, 0.03, 0.034], [0.015, 0.014, 0.013], [0.011, 0.014, 0.026]];
const BOUNCE = [0.39, 0.5, 0.42, 0.34];
const GAIN = [0.38, 0.365, 0.305, 0.56];     // overall fixture output per level

class Buf {
  constructor(n, T = Float32Array) { this.a = new T(n); this.n = 0; this.T = T; }
  need(k) {
    if (this.n + k > this.a.length) { const b = new this.T(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; }
  }
  done() { return this.a.slice(0, this.n); }
}

export function buildChunk(world, bi, bj) {
  const lv = world.level, cfg = world.cfg;
  const RW = B + 2 * PAD, x0 = bi * B - PAD, z0 = bj * B - PAD;
  const reg = world.fillRegion(x0, z0, RW, RW);
  const { F, C, fm, wm, cm, wat, emi, emc, dd } = reg;
  const lights = world.lightsIn(x0, z0, x0 + RW, z0 + RW);
  // is there a second storey anywhere around here?
  let two = false;
  if (reg.F2) for (let i = 0; i < reg.F2.length; i++) if (reg.F2[i] < 5000) { two = true; break; }
  const F2 = two ? reg.F2 : null, C2 = two ? reg.C2 : null;
  const NL = two ? 2 : 1;
  const LF = [F, F2], LC = [C, C2], LFM = [fm, reg.fm2], LWM = [wm, reg.wm2], LCM = [cm, reg.cm2], LEM = [emi, reg.emi2], LEC = [emc, reg.emc2];

  // ---------------- direct light, per storey
  const T0 = PAD - BM, TW = B + 2 * BM, TN = TW * TW;
  const L = [];
  for (let k = 0; k < NL; k++) L.push([new Float32Array(TN), new Float32Array(TN), new Float32Array(TN), new Float32Array(TN)]);
  // First directional moment of incident light. Nearby fixtures pull the
  // vector toward themselves, many equal sources soften its length.
  const moment = L.map(() => new Float32Array(TN * 4));
  const R2 = LR * LR;
  for (const l of lights) {
    const lx = l.x - x0, lz = l.z - z0;
    const col = cfg.lightCols[l.col];
    const ax0 = Math.max(T0, Math.floor(lx - LR)), ax1 = Math.min(T0 + TW - 1, Math.ceil(lx + LR));
    const az0 = Math.max(T0, Math.floor(lz - LR)), az1 = Math.min(T0 + TW - 1, Math.ceil(lz + LR));
    const sy = l.omni ? l.y : l.y - 0.12;
    for (let tz = az0; tz <= az1; tz++) for (let tx = ax0; tx <= ax1; tx++) {
      const i = tx + tz * RW;
      if (F[i] > 5000) continue;
      const dx = tx + 0.5 - lx, dz = tz + 0.5 - lz, d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      const dm2 = d2 * CELL * CELL;
      const wnd = 1 - d2 / R2;
      const steps = Math.ceil(Math.sqrt(d2) * 2);
      for (let k = 0; k < NL; k++) {
        const f = k ? F2[i] : F[i];
        if (f > 5000) continue;
        if (!l.omni && l.y < f) continue;    // a ceiling panel lights nothing above itself
        // deep water is lit where the light from above still reaches (the shader takes it away with
        // depth below that); and on a level with water, a lamp down in it lights less of what is
        // far above it
        const ty = !k && cfg.water && wat[i] > f ? Math.max(f, wat[i] - 2.5) + 0.3 : f + 0.3;
        let E;
        if (l.omni) E = l.pow / (dm2 + (cfg.water ? (l.y - ty) * (l.y - ty) : 0) + 2.5);
        else { const h = Math.max(0.8, l.y - f); E = (l.pow * h) / Math.pow(dm2 + h * h, 1.5); }
        E *= wnd * wnd;
        if (E < 0.004) continue;
        let vis = true;
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          const j = Math.floor(lx + dx * t) + Math.floor(lz + dz * t) * RW;
          const fj = F[j];
          if (fj > 5000) { vis = false; break; }
          if (l.omni && !two) continue;
          const y = sy + (ty - sy) * t;
          if (y <= C[j] && (l.omni || y >= fj - 0.02)) continue;
          if (two && y >= F2[j] - 0.02 && y <= C2[j]) continue;
          vis = false; break;
        }
        if (!vis) continue;
        E *= GAIN[lv];
        const q = tx - T0 + (tz - T0) * TW, Lk = L[k];
        const m = moment[k], u = q * 4, dy = sy - ty;
        const weight = E * E, delta = weight / Math.sqrt(dm2 + dy * dy + .001);
        m[u] -= dx * CELL * delta; m[u + 1] += dy * delta; m[u + 2] -= dz * CELL * delta; m[u + 3] += weight;
        if (l.flick) Lk[3][q] += E;
        else { Lk[0][q] += E * col[0]; Lk[1][q] += E * col[1]; Lk[2][q] += E * col[2]; }
      }
    }
  }
  // ---------------- bounce: diffuse the direct light through open cells
  const open = [];
  for (let k = 0; k < NL; k++) {
    const o = new Uint8Array(TN), Fk = LF[k];
    for (let z = 0; z < TW; z++) for (let x = 0; x < TW; x++) o[x + z * TW] = Fk[x + T0 + (z + T0) * RW] < 5000 ? 1 : 0;
    open.push(o);
  }
  const amb = AMBIENT[lv], bk = BOUNCE[lv];
  const fin = [];
  for (let k = 0; k < NL; k++) fin.push([]);
  if (!two) {
    const op = open[0];
    for (let ch = 0; ch < 4; ch++) {
      let a = Float32Array.from(L[0][ch]), b = new Float32Array(TN);
      for (let it = 0; it < BM; it++) {
        for (let z = 0; z < TW; z++) for (let x = 0; x < TW; x++) {
          const k = x + z * TW;
          if (!op[k]) { b[k] = 0; continue; }
          let s = a[k] * 2, n = 2;
          if (x > 0 && op[k - 1]) { s += a[k - 1]; n++; }
          if (x < TW - 1 && op[k + 1]) { s += a[k + 1]; n++; }
          if (z > 0 && op[k - TW]) { s += a[k - TW]; n++; }
          if (z < TW - 1 && op[k + TW]) { s += a[k + TW]; n++; }
          b[k] = s / n;
        }
        const t = a; a = b; b = t;
      }
      const d = L[0][ch], o = new Float32Array(TN);
      for (let k = 0; k < TN; k++) o[k] = op[k] ? d[k] * 0.85 + a[k] * bk + (ch < 3 ? amb[ch] : 0) : 0;
      fin[0].push(o);
    }
  } else {
    // two storeys: light spreads between any two neighbouring spaces that overlap in height
    const OFF = [-1, 1, -TW, TW];
    const conn = new Uint8Array(TN * 2);
    for (let z = 0; z < TW; z++) for (let x = 0; x < TW; x++) {
      const k = x + z * TW, ri = x + T0 + (z + T0) * RW;
      for (let la = 0; la < 2; la++) {
        if (!open[la][k]) continue;
        const fa = LF[la][ri], ca = LC[la][ri];
        let m = 0;
        for (let d = 0; d < 4; d++) {
          if ((d === 0 && x === 0) || (d === 1 && x === TW - 1) || (d === 2 && z === 0) || (d === 3 && z === TW - 1)) continue;
          const nk = k + OFF[d], rj = ri + (d < 2 ? OFF[d] : d === 2 ? -RW : RW);
          for (let lb = 0; lb < 2; lb++) {
            if (!open[lb][nk]) continue;
            if (Math.min(ca, LC[lb][rj]) - Math.max(fa, LF[lb][rj]) >= 0.5) m |= 1 << (d * 2 + lb);
          }
        }
        conn[k * 2 + la] = m;
      }
    }
    for (let ch = 0; ch < 4; ch++) {
      let a = [Float32Array.from(L[0][ch]), Float32Array.from(L[1][ch])], b = [new Float32Array(TN), new Float32Array(TN)];
      for (let it = 0; it < BM; it++) {
        for (let k = 0; k < TN; k++) for (let la = 0; la < 2; la++) {
          if (!open[la][k]) { b[la][k] = 0; continue; }
          let s = a[la][k] * 2, n = 2;
          const m = conn[k * 2 + la];
          if (m) for (let d = 0; d < 4; d++) {
            const q = (m >> (d * 2)) & 3;
            if (!q) continue;
            const nk = k + OFF[d];
            if (q & 1) { s += a[0][nk]; n++; }
            if (q & 2) { s += a[1][nk]; n++; }
          }
          b[la][k] = s / n;
        }
        const t = a; a = b; b = t;
      }
      for (let la = 0; la < 2; la++) {
        const d = L[la][ch], o = new Float32Array(TN), op = open[la], al = a[la];
        for (let k = 0; k < TN; k++) o[k] = op[k] ? d[k] * 0.85 + al[k] * bk + (ch < 3 ? amb[ch] : 0) : 0;
        fin[la].push(o);
      }
    }
  }
  // Keep the original plinths for collisions. Render real furniture in their place.
  const collision = { F: F.slice(), fm: fm.slice(), F2: F2?.slice(), fm2: reg.fm2?.slice() };
  const lighting = (i, k, floor = LF[k][i]) => {
    const q = i % RW - T0 + (Math.floor(i / RW) - T0) * TW;
    const m = moment[k], u = q * 4, weight = m[u + 3] + .002;
    const l = fin[k];
    return [l[0][q], l[1][q], l[2][q], l[3][q], m[u] / weight, m[u + 1] / weight, m[u + 2] / weight, floor];
  };
  const { boxes, rods, glass, leaves, counts } = fitOut(world, reg, bi, bj, lighting);

  // ---------------- light at a grid vertex, seen from height y: the average of the spaces around
  // the vertex that contain y (so a floor is not lit by the room above or below it)
  const cl = new Float32Array(20);   // 4 corners x (r, g, b, flicker, occlusion)
  const angles = new Float32Array(12), underProp = new Float32Array(4);
  const AOT = [1, .83, .59, .42, .33];
  const corner = (ci, vx, vz, y) => {
    let covered = 0, n = 0, r = 0, g = 0, b = 0, fl = 0, dx = 0, dy = 0, dz = 0, sum = .002;
    for (let oz = -1; oz <= 0; oz++) for (let ox = -1; ox <= 0; ox++) {
      const tx = vx + ox + BM, tz = vz + oz + BM, ri = tx + T0 + (tz + T0) * RW;
      let la;
      if (F[ri] < 5000 && y >= F[ri] && y <= C[ri]) la = 0;
      else if (two && F2[ri] < 5000 && y >= F2[ri] && y <= C2[ri]) la = 1;
      else continue;
      const f = fin[la], k = tx + tz * TW;
      if (la ? collision.F2[ri] > F2[ri] + .1 : collision.F[ri] > F[ri] + .1) covered++;
      const m = moment[la], u = k * 4;
      dx += m[u]; dy += m[u + 1]; dz += m[u + 2]; sum += m[u + 3];
      n++; r += f[0][k]; g += f[1][k]; b += f[2][k]; fl += f[3][k];
    }
    const o = ci * 5;
    if (n) { cl[o] = r / n; cl[o + 1] = g / n; cl[o + 2] = b / n; cl[o + 3] = fl / n; }
    else cl[o] = cl[o + 1] = cl[o + 2] = cl[o + 3] = 0;
    cl[o + 4] = AOT[4 - n];
    underProp[ci] = 1 / (1 + covered * .75);
    angles[ci * 3] = dx / sum; angles[ci * 3 + 1] = dy / sum; angles[ci * 3 + 2] = dz / sum;
  };

  // ---------------- mesh
  const pos = new Buf(60000), lig = new Buf(80000), inf = new Buf(80000), idx = new Buf(40000, Uint32Array);
  const direction = new Buf(60000, Int8Array);
  const wpos = new Buf(3000), wlig = new Buf(3000), widx = new Buf(1500, Uint32Array);
  let nv = 0, fv = 0;
  const vert = (x, y, z, r, g, b, a, h, hc, ci = -1) => {
    direction.need(3);
    for (let j = 0; j < 3; j++) direction.a[direction.n++] = ci < 0 ? 0 : Math.round(127 * angles[ci * 3 + j]);
    pos.need(3); lig.need(4); inf.need(4);
    pos.a[pos.n++] = x; pos.a[pos.n++] = y; pos.a[pos.n++] = z;
    lig.a[lig.n++] = r; lig.a[lig.n++] = g; lig.a[lig.n++] = b; lig.a[lig.n++] = a;
    inf.a[inf.n++] = 0; inf.a[inf.n++] = h; inf.a[inf.n++] = hc; inf.a[inf.n++] = 0;
    nv++;
  };
  // corners: 0 = (xa, za), 1 = (xb, za), 2 = (xa, zb), 3 = (xb, zb)
  const vl = (x, y, z, ci, m, h, hc) => { const o = ci * 5; vert(x, y, z, cl[o] * m, cl[o + 1] * m, cl[o + 2] * m, cl[o + 3] * m, h, hc, ci); };
  const vo = (x, y, z, ci, m) => vl(x, y, z, ci, m * cl[ci * 5 + 4], 100, 100);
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
  const wx0 = bi * B * CELL, wz0 = bj * B * CELL;
  // wall strip for cell (x,z) facing direction d, from yb to yt
  const strip = (x, z, d, yb, yt, layer, hb, ht, cb, ct, mb, mt, wl) => {
    const xa = wx0 + x * CELL, xb = xa + CELL, za = wz0 + z * CELL, zb = za + CELL;
    if (d === 0) { vl(xa, yb, zb, 2, mb, hb, cb); vl(xa, yb, za, 0, mb, hb, cb); vl(xa, yt, za, 0, mt, ht, ct); vl(xa, yt, zb, 2, mt, ht, ct); }
    else if (d === 1) { vl(xb, yb, za, 1, mb, hb, cb); vl(xb, yb, zb, 3, mb, hb, cb); vl(xb, yt, zb, 3, mt, ht, ct); vl(xb, yt, za, 1, mt, ht, ct); }
    else if (d === 2) { vl(xa, yb, za, 0, mb, hb, cb); vl(xb, yb, za, 1, mb, hb, cb); vl(xb, yt, za, 1, mt, ht, ct); vl(xa, yt, za, 0, mt, ht, ct); }
    else { vl(xb, yb, zb, 3, mb, hb, cb); vl(xa, yb, zb, 2, mb, hb, cb); vl(xa, yt, zb, 2, mt, ht, ct); vl(xb, yt, zb, 3, mt, ht, ct); }
    face(layer * 4 + (d < 2 ? 1 : 2), wl);
  };
  const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const lcol = cfg.lightCols;
  const DEEP = cfg.layers ? 12 : 3.5;   // a wall this far down into a hole is a shaft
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
    } else if (atCeil && hgt > 9) {
      strip(cx, cz, cd, s, s + 3, cwm, 100, 100, 100, 100, 0.6, 0.12, cwl);
      strip(cx, cz, cd, s + 3, s + 9, cwm, 100, 100, 100, 100, 0.12, 0, cwl);
      strip(cx, cz, cd, s + 9, t, cwm, 100, 100, 100, 100, 0, 0, cwl);
    } else if (atCeil) strip(cx, cz, cd, s, t, cwm, 100, 100, hgt, 0, cglow, cglow, cwl);
    else strip(cx, cz, cd, s, t, cwm, 100, 100, 100, 100, 1, 1, cwl);   // the edge of a deck
  };

  let blockTwo = false;
  for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
    const ri = x + PAD + (z + PAD) * RW;
    if (F[ri] > 5000) continue;
    const xa = wx0 + x * CELL, xb = xa + CELL, za = wz0 + z * CELL, zb = za + CELL;
    for (let k = 0; k < NL; k++) {
      const a = k ? F2[ri] : F[ri];
      if (a > 5000) continue;
      const b = k ? C2[ri] : C[ri];
      if (k) blockTwo = true;
      if (a < yMin) yMin = a;
      if (b > yMax) yMax = b;
      const wl = k ? NOWATER : wat[ri];
      // Share a consistent sampling height across the pool rim and stair edges.
      const yr = Math.min(b - .01, Math.max(wl, a) + .75);
      corner(0, x, z, yr); corner(1, x + 1, z, yr); corner(2, x, z + 1, yr); corner(3, x + 1, z + 1, yr);
      const e = LEM[k][ri], ec = LEC[k][ri];
      let er = 0, eg = 0, eb = 0, ea = 0;
      if (e > 0) {
        const c3 = lcol[ec & 15];
        if (ec & 128) { ea = e; er = c3[0] * e * 0.04; eg = c3[1] * e * 0.04; eb = c3[2] * e * 0.04; }
        else { er = c3[0] * e; eg = c3[1] * e; eb = c3[2] * e; }
      }
      // floor
      if (e > 0 && (ec & 64)) {
        vert(xa, a, za, er, eg, eb, ea, 100, 100); vert(xa, a, zb, er, eg, eb, ea, 100, 100);
        vert(xb, a, zb, er, eg, eb, ea, 100, 100); vert(xb, a, za, er, eg, eb, ea, 100, 100);
        face(LAYER.LIGHT * 4, wl);
      } else {
        vo(xa, a, za, 0, underProp[0]); vo(xa, a, zb, 2, underProp[2]);
        vo(xb, a, zb, 3, underProp[3]); vo(xb, a, za, 1, underProp[1]);
        face(LFM[k][ri] * 4, wl);
      }
      // walls: whatever part of [a, b] the neighbour's open space does not cover
      cx = x; cz = z; ck = k; cri = ri; ca = a; cb = b; cwl = wl; cwm = LWM[k][ri];
      cglow = e > 0.1 && !(ec & 64) ? 2.2 : 1;
      for (let d = 0; d < 4; d++) {
        const rj = ri + NB[d][0] + NB[d][1] * RW;
        const Fn = F[rj];
        cd = d; crj = rj; csolid = Fn > 5000;
        let s = a;
        if (!csolid) {
          const Cn = C[rj];
          if (Fn < b && Cn > s) { if (Fn > s + 1e-3) wall(s, Fn, 0); if (Cn > s) s = Cn; }
          if (two && s < b - 1e-3) {
            const Gn = F2[rj], Hn = C2[rj];
            if (Gn < b && Hn > s) { if (Gn > s + 1e-3) wall(s, Gn, 1); if (Hn > s) s = Hn; }
          }
        }
        if (s < b - 1e-3) wall(s, b, -1);
      }
      // water surface
      if (wl > a + 0.02) {
        wpos.need(12); wlig.need(12); widx.need(6);
        const b0 = wpos.n / 3;
        for (const [px, pz, ci] of [[xa, za, 0], [xa, zb, 2], [xb, zb, 3], [xb, za, 1]]) {
          wpos.a[wpos.n++] = px; wpos.a[wpos.n++] = wl; wpos.a[wpos.n++] = pz;
          wlig.a[wlig.n++] = cl[ci * 5]; wlig.a[wlig.n++] = cl[ci * 5 + 1]; wlig.a[wlig.n++] = cl[ci * 5 + 2];
        }
        widx.a[widx.n++] = b0; widx.a[widx.n++] = b0 + 1; widx.a[widx.n++] = b0 + 2; widx.a[widx.n++] = b0; widx.a[widx.n++] = b0 + 2; widx.a[widx.n++] = b0 + 3;
      }
      // Sample ceilings from their own side of a header or deck, independent
      // of changes to the floor below.
      if (e > 0 && !(ec & 64)) {
        vert(xa, b, za, er, eg, eb, ea, 100, 100); vert(xb, b, za, er, eg, eb, ea, 100, 100);
        vert(xb, b, zb, er, eg, eb, ea, 100, 100); vert(xa, b, zb, er, eg, eb, ea, 100, 100);
        face(LAYER.LIGHT * 4, wl);
      } else {
        const ceilingY = b - .03;
        corner(0, x, z, ceilingY); corner(1, x + 1, z, ceilingY);
        corner(2, x, z + 1, ceilingY); corner(3, x + 1, z + 1, ceilingY);
        const m = .66;
        vo(xa, b, za, 0, m); vo(xb, b, za, 1, m); vo(xb, b, zb, 3, m); vo(xa, b, zb, 2, m);
        face(LCM[k][ri] * 4, wl);
      }
    }
  }

  // ---------------- collision / gameplay data for the main thread
  const n = B * B;
  const cF = new Float32Array(n), cC = new Float32Array(n), cW = new Float32Array(n), cM = new Uint8Array(n);
  const cF2 = blockTwo ? new Float32Array(n) : null, cC2 = blockTwo ? new Float32Array(n) : null, cM2 = blockTwo ? new Uint8Array(n) : null;
  for (let z = 0; z < B; z++) {
    const s = PAD + (z + PAD) * RW;
    cF.set(collision.F.subarray(s, s + B), z * B); cC.set(C.subarray(s, s + B), z * B);
    cW.set(wat.subarray(s, s + B), z * B); cM.set(collision.fm.subarray(s, s + B), z * B);
    if (blockTwo) { cF2.set(collision.F2.subarray(s, s + B), z * B); cC2.set(C2.subarray(s, s + B), z * B); cM2.set(collision.fm2.subarray(s, s + B), z * B); }
  }
  const mine = lights.filter((l) => l.x >= bi * B && l.x < bi * B + B && l.z >= bj * B && l.z < bj * B + B);
  const lg = new Float32Array(mine.length * 4);
  mine.forEach((l, k) => { lg[k * 4] = l.x * CELL; lg[k * 4 + 1] = l.y; lg[k * 4 + 2] = l.z * CELL; lg[k * 4 + 3] = l.flick ? 1 : 0; });
  const zd = world.zoneAt(bi, bj);
  const out = {
    bi, bj, boxes, rods, glass, leaves, counts, direction: direction.done(),
    pos: pos.done(), light: lig.done(), info: inf.done(), index: idx.done(),
    wpos: wpos.done(), wlight: wlig.done(), windex: widx.done(),
    F: cF, C: cC, wat: cW, fm: cM, F2: cF2, C2: cC2, fm2: cM2, lights: lg,
    yMin: Math.max(yMin, -200), yMax,
    zone: { arch: zd.arch, H: world.getData(zd).H, base: zd.base, big: zd.bw * zd.bh, flood: zd.flood },
  };
  out.transfer = [leaves.buffer, glass.buffer, out.direction.buffer, boxes.buffer, rods.buffer, out.pos.buffer, out.light.buffer, out.info.buffer, out.index.buffer, out.wpos.buffer, out.wlight.buffer, out.windex.buffer, cF.buffer, cC.buffer, cW.buffer, cM.buffer, lg.buffer];
  if (blockTwo) out.transfer.push(cF2.buffer, cC2.buffer, cM2.buffer);
  return out;
}
