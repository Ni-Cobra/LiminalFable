// The light of a block, baked: every fixture is ray-tested through the cells (in 3D, so door headers, sills, pool
// rims, light wells and decks all cast shadows), then diffused for bounce.
import { B, CELL } from './genlib.js';

export const PAD = 36;   // context cells around the block
export const BM = 8;     // bounce margin (= diffusion iterations)
const LR = 27;    // light reach in cells
export const RW = B + 2 * PAD, T0 = PAD - BM, TW = B + 2 * BM;   // how wide the context is; the square of it that is lit: where it begins, how wide
const TN = TW * TW;

// s / n for the samples along a ray of n steps
const FRACTIONS = [];
const fractions = (n) => FRACTIONS[n] || (FRACTIONS[n] = Float64Array.from({ length: n }, (_, s) => s / n));

// Coarse silhouettes for parts well above a plinth, and the empty air above
// a swivel seat. Only the intervening ray samples see these heights.
function blockers(reg) {
  const { F, w, x0, z0 } = reg;
  const cast = F.slice();
  for (const p of reg.props) {
    if (p.name !== 'desk' && p.name !== 'chair' && p.name !== 'planter') continue;
    const cx = p.x + p.w / 2 - x0, cz = p.z + p.d / 2 - z0;
    const set = (x, z, h) => {
      if (x < 0 || z < 0 || x >= w || z >= reg.h) return;
      const i = Math.floor(x) + Math.floor(z) * w;
      if (Math.abs(F[i] - p.y - p.h) < .01) cast[i] = p.y + h;
    };
    if (p.name === 'desk') {
      // The CRT is off centre, against the back of the desk.
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      set(cx - .56 * c - .42 * s, cz + .56 * s - .42 * c, 1.35);
    } else {
      for (const x of [cx - .5, cx + .5]) for (const z of [cz - .5, cz + .5])
        set(x, z, p.name === 'chair' ? .54 : 1.55);
    }
  }
  return cast;
}

// reg: the cells for PAD round the block (World.fillRegion); all: the storeys of it there is anything in. Per storey, over
// the lit square: fin (r, g, b, flicker), moment (where it comes from), spill (what a lamp close by adds to the top of a wall)
export function bake(world, reg, lights, all) {
  const { cfg } = world, { F, C, wat, x0, z0 } = reg, NL = all.length, two = NL > 1;
  const cast = cfg.fit.silhouettes ? blockers(reg) : F;
  const LF = all.map((d) => d.F), LC = all.map((d) => d.C);

  const L = [];
  for (let k = 0; k < NL; k++) L.push([new Float32Array(TN), new Float32Array(TN), new Float32Array(TN), new Float32Array(TN)]);
  // First directional moment of incident light. Nearby fixtures pull the
  // vector toward themselves, many equal sources soften its length.
  const moment = L.map(() => new Float32Array(TN * 4));
  // Extra direct light on the upper wall. Keep its colour and flicker out
  // of the bounce and reuse the visibility test for the main pool.
  const spill = L.map(() => new Float32Array(TN * 4));
  const R2 = LR * LR, { ambient, bounce, gain } = cfg.light;
  for (const l of lights) {
    const lx = l.x - x0, lz = l.z - z0;
    const col = cfg.lightCols[l.col];
    const ax0 = Math.max(T0, Math.floor(lx - LR)), ax1 = Math.min(T0 + TW - 1, Math.ceil(lx + LR));
    const az0 = Math.max(T0, Math.floor(lz - LR)), az1 = Math.min(T0 + TW - 1, Math.ceil(lz + LR));
    const sy = l.omni ? l.y : l.y - 0.12;
    let last = 0;   // where along the ray to the last cell something was in the way: probably still is
    for (let tz = az0; tz <= az1; tz++) for (let tx = ax0; tx <= ax1; tx++) {
      const i = tx + tz * RW;
      if (F[i] > 5000) continue;
      const dx = tx + 0.5 - lx, dz = tz + 0.5 - lz, d2 = dx * dx + dz * dz;
      if (d2 > R2) continue;
      const dm2 = d2 * CELL * CELL;
      const wnd = 1 - d2 / R2;
      const steps = Math.ceil(Math.sqrt(d2) * 2);
      for (let k = 0; k < NL; k++) {
        const f = LF[k][i];
        if (f > 5000) break;
        if (!l.omni && l.y < f) continue;    // a ceiling panel lights nothing above itself
        // deep water is lit where the light from above still reaches (the shader takes it away with
        // depth below that); and on a level with water, a lamp down in it lights less of what is
        // far above it
        const ty = !k && cfg.water && wat[i] > f ? Math.max(f, wat[i] - 2.5) + 0.3 : f + 0.3;
        let E;
        if (l.omni) E = l.pow / (dm2 + (cfg.water || l.high ? (l.y - ty) * (l.y - ty) : 0) + 2.5);
        else {
          const h = Math.max(.8, l.y - f), hh = h * h, r2 = dm2 + hh;
          // A soft central lobe inside the broad spill from the diffuser.
          const cone = hh / (hh + 3.5 * dm2);
          E = (l.pow * h) * (.76 + .68 * cone * cone) / (r2 * Math.sqrt(r2));
          // where floors are metres apart under one roof, the ones right under a lamp would burn out
          if (cfg.tall) E /= 1 + E * E * .16;
        }
        E *= wnd * wnd;
        if (E < 0.004) continue;
        let vis = true;
        // (any sample that is blocked will do, so begin with the likeliest and then take the rest in order)
        const T = fractions(steps), guess = Math.floor(last * steps);
        for (let n = guess ? 0 : 1; n < steps; n++) {
          const t = T[n || guess];
          const j = ((lx + dx * t) | 0) + ((lz + dz * t) | 0) * RW;
          const fj = j === i ? F[j] : cast[j];
          if (fj > 5000) { vis = false; last = t; break; }
          if (l.omni && !two) continue;
          const y = sy + (ty - sy) * t;
          if (y <= C[j] && (l.omni || y >= fj - 0.02)) continue;
          let q = 1;
          while (q < NL && !(y >= LF[q][j] - 0.02 && y <= LC[q][j])) q++;
          if (q < NL) continue;
          vis = false; last = t; break;
        }
        if (!vis) continue;
        E *= gain;
        const q = tx - T0 + (tz - T0) * TW, Lk = L[k];
        const m = moment[k], u = q * 4, dy = sy - ty;
        const weight = E * E, delta = weight / Math.sqrt(dm2 + dy * dy + .001);
        m[u] -= dx * CELL * delta; m[u + 1] += dy * delta; m[u + 2] -= dz * CELL * delta; m[u + 3] += weight;
        if (l.flick) Lk[3][q] += E;
        else { Lk[0][q] += E * col[0]; Lk[1][q] += E * col[1]; Lk[2][q] += E * col[2]; }
        if (!l.omni && dm2 < 9 && Math.abs(LC[k][i] - l.y) < .8) {
          const edge = 1 - dm2 / 9, add = Math.min(E, .65) * 1.85 * edge * edge;
          const p = spill[k];
          if (l.flick) p[u + 3] += add;
          else { p[u] += add * col[0]; p[u + 1] += add * col[1]; p[u + 2] += add * col[2]; }
        }
      }
    }
  }
  // ---------------- bounce: diffuse the direct light through open cells. All the open spaces in one
  // list, storey by storey (space k of cell c is number c + k * TN), each with the ones next door
  // that light spreads to: on a level with storeys those it overlaps in height
  const open = new Int32Array(TN * NL), from = new Int32Array(TN * NL + 1), next = new Int32Array(TN * NL * 4 * NL);
  let count = 0, links = 0;
  for (let k = 0; k < NL; k++) for (let z = 0; z < TW; z++) for (let x = 0; x < TW; x++) {
    const ri = x + T0 + (z + T0) * RW;
    if (LF[k][ri] >= 5000) continue;
    const c = x + z * TW;
    open[count] = c + k * TN; from[count++] = links;
    for (let d = 0; d < 4; d++) {
      if (d === 0 ? x === 0 : d === 1 ? x === TW - 1 : d === 2 ? z === 0 : z === TW - 1) continue;
      const nc = c + (d === 0 ? -1 : d === 1 ? 1 : d === 2 ? -TW : TW), rj = ri + (d === 0 ? -1 : d === 1 ? 1 : d === 2 ? -RW : RW);
      for (let q = 0; q < NL; q++) if (LF[q][rj] < 5000 && (!two || Math.min(LC[k][ri], LC[q][rj]) - Math.max(LF[k][ri], LF[q][rj]) >= 0.5)) next[links++] = nc + q * TN;
    }
  }
  from[count] = links;
  const fin = L.map(() => []);
  for (let ch = 0; ch < 4; ch++) {
    const direct = new Float32Array(TN * NL), o = new Float32Array(TN * NL);
    L.forEach((l, k) => direct.set(l[ch], k * TN));
    let a = direct, b = new Float32Array(TN * NL), spare = new Float32Array(TN * NL);
    if (direct.some((v) => v > 0)) for (let it = 0; it < BM; it++) {
      for (let e = 0; e < count; e++) {
        const i = open[e], q0 = from[e], q1 = from[e + 1];
        let v = a[i] * 2;
        for (let q = q0; q < q1; q++) v += a[next[q]];
        b[i] = v / (2 + q1 - q0);
      }
      const t = it ? a : spare; a = b; b = t;
    }
    for (let e = 0; e < count; e++) { const i = open[e]; o[i] = direct[i] * 0.85 + a[i] * bounce + (ch < 3 ? ambient[ch] : 0); }
    for (let k = 0; k < NL; k++) fin[k].push(o.subarray(k * TN, (k + 1) * TN));
  }
  return { fin, moment, spill };
}
