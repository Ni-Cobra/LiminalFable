// Turns a block of the heightfield into render + collision data:
//   1. baked lighting: every fixture is ray-tested through the heightfield (in 3D, so door
//      headers, sills, pool rims and light wells all cast shadows), then diffused for bounce
//   2. meshing: floor, ceiling and the wall strips between neighbouring cells of different
//      height, with the light stored per vertex
import { B, CELL, LAYER, DOOR_H } from './worldgen.js';

const PAD = 36;   // context cells around the block
const BM = 8;     // bounce margin (= diffusion iterations)
const LR = 27;    // light reach in cells
const AMBIENT = [[0.016, 0.014, 0.009], [0.022, 0.03, 0.034]];
const BOUNCE = [0.42, 0.6];
const GAIN = [0.5, 0.6];     // overall fixture output per level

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

  // ---------------- direct light
  const T0 = PAD - BM, TW = B + 2 * BM, TN = TW * TW;
  let L = [new Float32Array(TN), new Float32Array(TN), new Float32Array(TN), new Float32Array(TN)];
  const R2 = LR * LR;
  for (const l of lights) {
    const lx = l.x - x0, lz = l.z - z0;
    const col = cfg.lightCols[l.col];
    const ax0 = Math.max(T0, Math.floor(lx - LR)), ax1 = Math.min(T0 + TW - 1, Math.ceil(lx + LR));
    const az0 = Math.max(T0, Math.floor(lz - LR)), az1 = Math.min(T0 + TW - 1, Math.ceil(lz + LR));
    const sy = l.omni ? l.y : l.y - 0.12;
    for (let tz = az0; tz <= az1; tz++) for (let tx = ax0; tx <= ax1; tx++) {
      const i = tx + tz * RW, f = F[i];
      if (f > 5000) continue;
      const dx = tx + 0.5 - lx, dz = tz + 0.5 - lz, d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      const dm2 = d2 * CELL * CELL;
      let E;
      if (l.omni) E = l.pow / (dm2 + 2.5);
      else { const h = Math.max(0.8, l.y - f); E = (l.pow * h) / Math.pow(dm2 + h * h, 1.5); }
      const wnd = 1 - d2 / R2;
      E *= wnd * wnd;
      if (E < 0.004) continue;
      const steps = Math.ceil(Math.sqrt(d2) * 2);
      const ty = f + 0.3;
      let vis = true;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const j = Math.floor(lx + dx * t) + Math.floor(lz + dz * t) * RW;
        if (F[j] > 5000) { vis = false; break; }
        if (!l.omni) { const y = sy + (ty - sy) * t; if (y < F[j] - 0.02 || y > C[j]) { vis = false; break; } }
      }
      if (!vis) continue;
      E *= GAIN[lv];
      const k = tx - T0 + (tz - T0) * TW;
      if (l.flick) L[3][k] += E;
      else { L[0][k] += E * col[0]; L[1][k] += E * col[1]; L[2][k] += E * col[2]; }
    }
  }
  // ---------------- bounce: diffuse the direct light through open cells
  const open = new Uint8Array(TN);
  for (let z = 0; z < TW; z++) for (let x = 0; x < TW; x++) open[x + z * TW] = F[x + T0 + (z + T0) * RW] < 5000 ? 1 : 0;
  const amb = AMBIENT[lv], bk = BOUNCE[lv];
  const fin = [];
  for (let ch = 0; ch < 4; ch++) {
    let a = Float32Array.from(L[ch]), b = new Float32Array(TN);
    for (let it = 0; it < BM; it++) {
      for (let z = 0; z < TW; z++) for (let x = 0; x < TW; x++) {
        const k = x + z * TW;
        if (!open[k]) { b[k] = 0; continue; }
        let s = a[k] * 2, n = 2;
        if (x > 0 && open[k - 1]) { s += a[k - 1]; n++; }
        if (x < TW - 1 && open[k + 1]) { s += a[k + 1]; n++; }
        if (z > 0 && open[k - TW]) { s += a[k - TW]; n++; }
        if (z < TW - 1 && open[k + TW]) { s += a[k + TW]; n++; }
        b[k] = s / n;
      }
      const t = a; a = b; b = t;
    }
    const d = L[ch], o = new Float32Array(TN);
    for (let k = 0; k < TN; k++) o[k] = open[k] ? d[k] * 0.85 + a[k] * bk + (ch < 3 ? amb[ch] : 0) : 0;
    fin.push(o);
  }
  // ---------------- per-vertex light (average of the open cells around each grid vertex)
  const VW = B + 1, VN = VW * VW;
  const V = [new Float32Array(VN), new Float32Array(VN), new Float32Array(VN), new Float32Array(VN)];
  const VAO = new Float32Array(VN);
  const AOT = [1, 0.86, 0.7, 0.58, 0.5];
  for (let vz = 0; vz <= B; vz++) for (let vx = 0; vx <= B; vx++) {
    let n = 0, r = 0, g = 0, b = 0, fl = 0;
    for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) {
      const k = vx + dx + BM + (vz + dz + BM) * TW;
      if (!open[k]) continue;
      n++; r += fin[0][k]; g += fin[1][k]; b += fin[2][k]; fl += fin[3][k];
    }
    const vi = vx + vz * VW;
    if (n) { V[0][vi] = r / n; V[1][vi] = g / n; V[2][vi] = b / n; V[3][vi] = fl / n; }
    VAO[vi] = AOT[4 - n];
  }

  // ---------------- mesh
  const pos = new Buf(60000), lig = new Buf(80000), inf = new Buf(80000), idx = new Buf(40000, Uint32Array);
  const wpos = new Buf(3000), wlig = new Buf(3000), widx = new Buf(1500, Uint32Array);
  let nv = 0, fv = 0;
  const vert = (x, y, z, r, g, b, a, h, hc) => {
    pos.need(3); lig.need(4); inf.need(4);
    pos.a[pos.n++] = x; pos.a[pos.n++] = y; pos.a[pos.n++] = z;
    lig.a[lig.n++] = r; lig.a[lig.n++] = g; lig.a[lig.n++] = b; lig.a[lig.n++] = a;
    inf.a[inf.n++] = 0; inf.a[inf.n++] = h; inf.a[inf.n++] = hc; inf.a[inf.n++] = 0;
    nv++;
  };
  const vl = (x, y, z, vi, m, h, hc) => vert(x, y, z, V[0][vi] * m, V[1][vi] * m, V[2][vi] * m, V[3][vi] * m, h, hc);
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
    const v00 = x + z * VW, v10 = v00 + 1, v01 = v00 + VW, v11 = v01 + 1;
    if (d === 0) { vl(xa, yb, zb, v01, mb, hb, cb); vl(xa, yb, za, v00, mb, hb, cb); vl(xa, yt, za, v00, mt, ht, ct); vl(xa, yt, zb, v01, mt, ht, ct); }
    else if (d === 1) { vl(xb, yb, za, v10, mb, hb, cb); vl(xb, yb, zb, v11, mb, hb, cb); vl(xb, yt, zb, v11, mt, ht, ct); vl(xb, yt, za, v10, mt, ht, ct); }
    else if (d === 2) { vl(xa, yb, za, v00, mb, hb, cb); vl(xb, yb, za, v10, mb, hb, cb); vl(xb, yt, za, v10, mt, ht, ct); vl(xa, yt, za, v00, mt, ht, ct); }
    else { vl(xb, yb, zb, v11, mb, hb, cb); vl(xa, yb, zb, v01, mb, hb, cb); vl(xa, yt, zb, v01, mt, ht, ct); vl(xb, yt, zb, v11, mt, ht, ct); }
    face(layer * 4 + (d < 2 ? 1 : 2), wl);
  };
  const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const lcol = cfg.lightCols;
  let yMin = 1e9, yMax = -1e9;

  for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
    const ri = x + PAD + (z + PAD) * RW;
    const Fc = F[ri], Cc = C[ri];
    if (Fc > 5000) continue;
    if (Fc < yMin) yMin = Fc;
    if (Cc > yMax) yMax = Cc;
    const xa = wx0 + x * CELL, xb = xa + CELL, za = wz0 + z * CELL, zb = za + CELL;
    const v00 = x + z * VW, v10 = v00 + 1, v01 = v00 + VW, v11 = v01 + 1;
    const wl = wat[ri];
    const e = emi[ri], ec = emc[ri];
    let er = 0, eg = 0, eb = 0, ea = 0;
    if (e > 0) {
      const c3 = lcol[ec & 15];
      if (ec & 128) { ea = e; er = c3[0] * e * 0.04; eg = c3[1] * e * 0.04; eb = c3[2] * e * 0.04; }
      else { er = c3[0] * e; eg = c3[1] * e; eb = c3[2] * e; }
    }
    // floor
    if (e > 0 && (ec & 64)) {
      vert(xa, Fc, za, er, eg, eb, ea, 100, 100); vert(xa, Fc, zb, er, eg, eb, ea, 100, 100);
      vert(xb, Fc, zb, er, eg, eb, ea, 100, 100); vert(xb, Fc, za, er, eg, eb, ea, 100, 100);
      face(LAYER.LIGHT * 4, wl);
    } else {
      vl(xa, Fc, za, v00, VAO[v00], 100, 100); vl(xa, Fc, zb, v01, VAO[v01], 100, 100);
      vl(xb, Fc, zb, v11, VAO[v11], 100, 100); vl(xb, Fc, za, v10, VAO[v10], 100, 100);
      face(fm[ri] * 4, wl);
    }
    // ceiling
    if (e > 0 && !(ec & 64)) {
      vert(xa, Cc, za, er, eg, eb, ea, 100, 100); vert(xb, Cc, za, er, eg, eb, ea, 100, 100);
      vert(xb, Cc, zb, er, eg, eb, ea, 100, 100); vert(xa, Cc, zb, er, eg, eb, ea, 100, 100);
      face(LAYER.LIGHT * 4, wl);
    } else {
      const m = 0.82;
      vl(xa, Cc, za, v00, m * VAO[v00], 100, 100); vl(xb, Cc, za, v10, m * VAO[v10], 100, 100);
      vl(xb, Cc, zb, v11, m * VAO[v11], 100, 100); vl(xa, Cc, zb, v01, m * VAO[v01], 100, 100);
      face(cm[ri] * 4, wl);
    }
    // walls
    const wellGlow = e > 0.1 && !(ec & 64) ? 2.2 : 1;
    for (let d = 0; d < 4; d++) {
      const rj = ri + NB[d][0] + NB[d][1] * RW;
      const Fn = F[rj], Cn = C[rj];
      if (Fn > Fc + 1e-3) {
        const top = Math.min(Cc, Fn);
        if (top > Fc + 1e-3) {
          const solid = Fn > 5000, hgt = top - Fc;
          const cTop = top >= Cc - 1e-3 ? 0 : 100;
          if (!solid && hgt <= 0.45) strip(x, z, d, Fc, top, fm[rj], 100, 100, 100, 100, 0.9, 1, wl);
          else if (solid && (dd[ri] >> d) & 1 && hgt > DOOR_H + 0.05) {
            strip(x, z, d, Fc, Fc + DOOR_H, LAYER.DOOR, 0, DOOR_H, 100, 100, 1, 1, wl);
            strip(x, z, d, Fc + DOOR_H, top, wm[ri], DOOR_H, hgt, hgt - DOOR_H, 0, 1, 1, wl);
          } else if (hgt > 3.5 && !solid) {
            // deep shaft: light dies with depth
            strip(x, z, d, top - 3, top, wm[ri], 100, 100, 100, 100, 0.22, 1, wl);
            if (hgt > 9) { strip(x, z, d, top - 9, top - 3, wm[ri], 100, 100, 100, 100, 0.015, 0.22, wl); strip(x, z, d, Fc, top - 9, wm[ri], 100, 100, 100, 100, 0, 0.015, wl); }
            else strip(x, z, d, Fc, top - 3, wm[ri], 0, hgt - 3, 100, 100, 0.08, 0.22, wl);
          } else strip(x, z, d, Fc, top, wm[ri], 0, hgt, cTop ? 100 : hgt, cTop ? 100 : 0, 1, 1, wl);
        }
      }
      if (Fn < 5000 && Cn < Cc - 1e-3) {
        const bot = Math.max(Fc, Cn), hgt = Cc - bot;
        if (hgt > 1e-3) {
          if (hgt > 8) {
            strip(x, z, d, bot, bot + 3, wm[ri], 100, 100, 100, 100, 0.6, 0.12, wl);
            strip(x, z, d, bot + 3, bot + 9, wm[ri], 100, 100, 100, 100, 0.12, 0, wl);
            strip(x, z, d, bot + 9, Cc, wm[ri], 100, 100, 100, 100, 0, 0, wl);
          } else strip(x, z, d, bot, Cc, wm[ri], 100, 100, hgt, 0, wellGlow, wellGlow, wl);
        }
      }
    }
    // water surface
    if (wl > Fc + 0.02) {
      wpos.need(12); wlig.need(12); widx.need(6);
      const b0 = wpos.n / 3;
      for (const [px, pz, vi] of [[xa, za, v00], [xa, zb, v01], [xb, zb, v11], [xb, za, v10]]) {
        wpos.a[wpos.n++] = px; wpos.a[wpos.n++] = wl; wpos.a[wpos.n++] = pz;
        wlig.a[wlig.n++] = V[0][vi]; wlig.a[wlig.n++] = V[1][vi]; wlig.a[wlig.n++] = V[2][vi];
      }
      widx.a[widx.n++] = b0; widx.a[widx.n++] = b0 + 1; widx.a[widx.n++] = b0 + 2; widx.a[widx.n++] = b0; widx.a[widx.n++] = b0 + 2; widx.a[widx.n++] = b0 + 3;
    }
  }

  // ---------------- collision / gameplay data for the main thread
  const n = B * B;
  const cF = new Float32Array(n), cC = new Float32Array(n), cW = new Float32Array(n), cM = new Uint8Array(n);
  for (let z = 0; z < B; z++) {
    const s = PAD + (z + PAD) * RW;
    cF.set(F.subarray(s, s + B), z * B); cC.set(C.subarray(s, s + B), z * B);
    cW.set(wat.subarray(s, s + B), z * B); cM.set(fm.subarray(s, s + B), z * B);
  }
  const mine = lights.filter((l) => l.x >= bi * B && l.x < bi * B + B && l.z >= bj * B && l.z < bj * B + B);
  const cl = new Float32Array(mine.length * 4);
  mine.forEach((l, k) => { cl[k * 4] = l.x * CELL; cl[k * 4 + 1] = l.y; cl[k * 4 + 2] = l.z * CELL; cl[k * 4 + 3] = l.flick ? 1 : 0; });
  const zd = world.zoneAt(bi, bj);
  const out = {
    bi, bj,
    pos: pos.done(), light: lig.done(), info: inf.done(), index: idx.done(),
    wpos: wpos.done(), wlight: wlig.done(), windex: widx.done(),
    F: cF, C: cC, wat: cW, fm: cM, lights: cl,
    yMin: Math.max(yMin, -200), yMax,
    zone: { arch: zd.arch, H: world.getData(zd).H, base: zd.base, big: zd.bw * zd.bh, flood: zd.flood },
  };
  out.transfer = [out.pos.buffer, out.light.buffer, out.info.buffer, out.index.buffer, out.wpos.buffer, out.wlight.buffer, out.windex.buffer, cF.buffer, cC.buffer, cW.buffer, cM.buffer, cl.buffer];
  return out;
}
