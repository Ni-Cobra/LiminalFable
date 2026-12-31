// Level 2 — the mall after hours. A plan made of two things, hallways and shops, and here and there
// among the shops one of the big rooms of mall-rooms.js.
//
// Hallways. Every exit region (RG x RG blocks) holds exactly one: a straight, wide, tall, empty
// concourse two to five blocks long. It runs along x in regions where rx + rz is even and along z
// where it is odd, and never in the region's border row of blocks, so any two hallways are at
// least a whole block of shops apart: they never meet and never cross, and the way from one to
// the next is through the shops. The level decides those blocks itself (`mallForced`): each is a
// 1x1 zone (`hallway`) holding its stretch of the band down the middle and a row of shop units on
// each side with their fronts onto it, and the edge between two of them is the hallway itself
// (`mallPortal`). Lights, pillars and benches keep one rhythm along the whole length.
//
// Shops. Every other block belongs to a zone packed edge to edge with shops in an irregular grid
// (`units`: many small ones, `stores`: a few big ones), cut by recursive splits, sometimes with a
// service passage between the two halves; a random spanning tree of doors and openings joins
// every shop to the others, so every portal of the zone is reachable from every other. Each shop
// has a kind with its own fixtures (gondolas, racks, bookcases, benches, display islands, tables
// and counters, room sets, pallet racking: all raised cells, never closer than two cells to
// anything else and never touching the walls, so a clear aisle runs round every shop), its own
// finishes and light colour, and is lit, dim or dark.
//
// Big rooms. A few of those zones (`atrium`, `cinema`, `foodhall`, `docks`) are laid out round one room, with
// what is left of the zone cut into shops like any other, so the room is always behind somebody's shop.
//
// The way out is at one end of the hallway of each region (`escalator`): its last block is dark,
// and an escalator, still running, goes down through the floor into the dark.
import { piece } from './setpieces.js';
import { ROOMS } from './mall-rooms.js';
import { hash, makeRng } from './rng.js';
import { B, CELL, RG, SOLID, LAYER } from './genlib.js';
import * as ESC from './escalator.js';

export const MALL = {};

// texture layers (textures.js); 0 and 1 are only ever the hallways' floors (main.js plays the
// music where it sees them)
const TERRAZZO = 0, SLABS = 1, PANEL = 2, VINYL = 3, TILE = 4, CARPET = 6, CONCRETE = 7;
const GOODS = 12, METAL = 13, WOOD = 14, SHUTTER = 16, TEAL = 17, CORAL = 18, CHECKER = 19;
const PLASTER = LAYER.PLASTER, DARK = LAYER.DARK, TREAD = LAYER.SPECIAL, INSET = 11;
export const HALL_FLOORS = [TERRAZZO, SLABS];
// light colours (LEVELS[2].lightCols)
const WARM = 0, COOL = 1, PINK = 2, WHITE = 3, GREEN = 4, BLUE = 5, AMBER = 6;
const RISE = ESC.RISE;   // escalator step
const md = (v, m) => ((v % m) + m) % m;

// ------------------------------------------------------------------------------------------
// The plan: one hallway per region, a pure function of (seed, region)
// ------------------------------------------------------------------------------------------
const P = RG;
const PLANS = new WeakMap();

export function hallPlan(world, rx, rz) {
  let m = PLANS.get(world);
  if (!m) PLANS.set(world, (m = new Map()));
  const key = rx + ',' + rz;
  let h = m.get(key);
  if (h) return h;
  const r = makeRng(hash(world.seed, rx, rz, 611));
  const ax = (rx + rz) & 1;                                    // 0: runs along x, 1: along z
  const len = r.weighted([[4, 42], [3, 36], [2, 22]]);         // blocks (at most the region's P)
  const a0 = r.int(0, P - len), row = r.int(1, P - 2);         // never in the region's border row
  const w = r.int(16, 26);
  h = {
    key, ax,
    cross: (ax ? rx : rz) * P + row,                           // the block row (ax 0) or column (ax 1) it runs in
    b0: (ax ? rz : rx) * P + a0, b1: (ax ? rz : rx) * P + a0 + len - 1,   // its first and last block along
    w, off: r.int(10, 39 - w),                                 // the band: cross cells [off, off + w) of its blocks
    H: r.pick([6.4, 7.2, 8.0, 8.8, 9.6]),
    sd: r.pick([0, 2, 3, 3, 4]), sH: r.pick([3.4, 3.6, 3.8, 4.2]),   // a soffit along the shop fronts
    slot: r() < 0.5 ? r.int(1, 3) : 0,                         // half-width of a dark rooflight down the middle
    floor: r() < 0.6 ? TERRAZZO : SLABS, stripe: r() < 0.5, ceil: r() < 0.6 ? TILE : PLASTER,
    col: r.pick([WARM, WARM, COOL, WHITE]),
    lp: r.pick([8, 10, 12, 12, 16]), lrows: r() < 0.55 ? 1 : 2, llong: r() < 0.4,
    dead: r.range(0.35, 0.7), flick: r.range(0, 0.12),
    pill: r() < 0.35 ? r.pick([12, 16]) : 0,
    bench: r() < 0.55 ? r.pick([24, 28, 32]) : 0,
    ph: r.int(0, 31),                                          // phase of every rhythm along it
    exitEnd: r.int(0, 1),                                      // the way out is at b1 (1) or b0 (0)
  };
  m.set(key, h);
  return h;
}

// the hallway running through block (bi, bj), or null
export function hallAt(world, bi, bj) {
  const h = hallPlan(world, Math.floor(bi / P), Math.floor(bj / P));
  const a = h.ax ? bj : bi, c = h.ax ? bi : bj;
  return c === h.cross && a >= h.b0 && a <= h.b1 ? h : null;
}

// LEVELS[2] hooks (see World): which blocks the level lays out itself, where each region's exit
// and the start may be, and what every edge between two blocks is
export const mallForced = (world, bi, bj) => (hallAt(world, bi, bj) ? 'hallway' : null);
export const mallStartable = (world, bi, bj) => !!hallAt(world, bi, bj);
export function mallExit(world, rx, rz) {
  const h = hallPlan(world, rx, rz), a = h.exitEnd ? h.b1 : h.b0;
  return h.ax ? [h.cross, a] : [a, h.cross];
}
export function mallPortal(world, bi, bj, side, r) {
  const g = hallAt(world, side === 0 ? bi - 1 : bi, side === 0 ? bj : bj - 1), h = hallAt(world, bi, bj);
  // the hallway goes on through this edge (side 0 is crossed along x, side 1 along z)
  if (h && h === g && h.ax === side) return { kind: 'hall', pos: h.off, w: h.w, gh: 0, up: false };
  const end = h && h.ax === side ? h : g && g.ax === side ? g : null;
  if (end) {
    // a hallway ends here: a store across its end, a service door, or a blank wall (always behind
    // the way out) with the edge crossed from a unit beside it
    const atExit = (end === g) === !!end.exitEnd, x = r();
    if (!atExit && x < 0.45) { const w = 2 * r.int(4, 7); return { kind: 'wide', pos: end.off + ((end.w - w) >> 1), w, gh: 2.8, up: false }; }
    if (!atExit && x < 0.65) return { kind: 'door', pos: end.off + 2 * r.int(2, (end.w >> 1) - 3), w: 2, gh: 2.2, up: false };
    const w = r() < 0.6 ? 2 : 4;
    const pos = r() < 0.5 ? r.int(3, end.off - 3 - w) : r.int(end.off + end.w + 3, B - 2 - w);
    return { kind: w === 2 ? 'door' : 'opening', pos, w, gh: w === 2 ? 2.2 : 2.6, up: false };
  }
  // shop to shop
  const x = r();
  const kind = x < 0.36 ? 'door' : x < 0.76 ? 'opening' : 'wide';
  const w = kind === 'door' ? 2 : kind === 'opening' ? r.int(3, 6) : r.int(8, 14);
  // (beside one of the big rooms, in the middle of the edge, where none of their own walls end)
  const big = ROOMS[world.zoneAt(bi, bj).arch] || ROOMS[(side ? world.zoneAt(bi, bj - 1) : world.zoneAt(bi - 1, bj)).arch];
  return { kind, pos: big ? r.int(21, 33 - Math.min(w, 12)) : r.int(6, B - 6 - w), w: big ? Math.min(w, 12) : w, gh: kind === 'door' ? 2.2 : kind === 'opening' ? 2.6 : 2.8, up: false };
}

// The generic carve opens a doorway in a zone's own W / N wall with the zone palette and a header
// from the zones' heights; here every doorway takes the finish of the space it leads into, the
// hallway runs through at its own section, and shop doorways get the portal's own header (lower
// than any ceiling on either side).
export function mallPost(c) {
  for (const p of c.ports) {
    if (p.side !== 0 && p.side !== 2) continue;
    for (let t = 0; t < p.w; t++) {
      const i = p.side === 0 ? c.i(0, p.a + t) : c.i(p.a + t, 0), j = p.side === 0 ? c.i(1, p.a + t) : c.i(p.a + t, 1);
      if (c.F[j] > 5000 || (p.kind !== 'hall' && c.F[i] > 5000)) continue;   // mullions stay
      c.F[i] = c.F[j]; c.C[i] = p.kind === 'hall' ? c.C[j] : Math.min(c.C[j], c.base + p.gh);
      c.fm[i] = c.fm[j]; c.wm[i] = c.wm[j]; c.cm[i] = c.cm[j];
    }
  }
}

// Reserve the mouths of the zone's portals (as the generic keep does, but not for the hallway,
// which is open anyway). Every archetype here keeps its walls and fixtures out of them, and
// clears the mask when it is done, so nothing is reset to the zone's palette afterwards.
function mouths(c) {
  const { W, D } = c;
  c.keep.fill(0);
  for (const p of c.ports) {
    if (p.kind === 'hall') continue;
    if (p.side === 0) c.markKeep(1, p.a - 2, 4, p.a + p.w + 2);
    else if (p.side === 1) c.markKeep(W - 3, p.a - 2, W, p.a + p.w + 2);
    else if (p.side === 2) c.markKeep(p.a - 2, 1, p.a + p.w + 2, 4);
    else c.markKeep(p.a - 2, D - 3, p.a + p.w + 2, D);
  }
}

// ------------------------------------------------------------------------------------------
// Shops: kinds, finishes, fixtures
// ------------------------------------------------------------------------------------------
const KIND = {
  market:    { fl: [VINYL, VINYL, INSET], wl: [PLASTER, TEAL, PANEL], ce: [TILE], col: [COOL, COOL, WHITE], h: [3.6, 4.0, 4.4] },
  clothes:   { fl: [WOOD, CARPET, CHECKER], wl: [CORAL, PLASTER, TEAL], ce: [TILE, DARK], col: [WARM, PINK, WARM], h: [3.0, 3.2, 3.6] },
  books:     { fl: [CARPET, WOOD], wl: [PLASTER, PANEL, TEAL], ce: [TILE, PLASTER], col: [WARM], h: [3.0, 3.2, 3.6] },
  shoes:     { fl: [CARPET, WOOD], wl: [CORAL, TEAL, PLASTER], ce: [TILE], col: [WARM, WHITE, PINK], h: [3.0, 3.2] },
  tech:      { fl: [CARPET, VINYL], wl: [TEAL, PLASTER], ce: [DARK, TILE], col: [BLUE, COOL], h: [3.2, 3.6] },
  cafe:      { fl: [CHECKER, WOOD, VINYL, INSET], wl: [CORAL, TEAL, PANEL], ce: [TILE, PLASTER], col: [AMBER, WARM], h: [3.0, 3.4] },
  pharmacy:  { fl: [VINYL, INSET], wl: [PLASTER, TEAL], ce: [TILE], col: [GREEN, COOL], h: [3.0, 3.2] },
  furniture: { fl: [CARPET, WOOD], wl: [PLASTER, CORAL, PANEL], ce: [TILE, PLASTER], col: [WARM, AMBER], h: [3.2, 3.6] },
  court:     { fl: [CHECKER, VINYL], wl: [PANEL, CORAL, TEAL], ce: [TILE], col: [AMBER, WARM, WHITE], h: [4.0, 4.4] },
  stock:     { fl: [CONCRETE], wl: [CONCRETE, PLASTER], ce: [PLASTER], col: [COOL, WARM], h: [3.6, 4.0] },
  empty:     { fl: [CONCRETE], wl: [PLASTER], ce: [TILE, PLASTER], col: [COOL, WARM], h: [3.0, 3.4, 3.8] },
  luggage:   { fl: [CARPET, INSET, WOOD], wl: [PANEL, PLASTER, TEAL], ce: [TILE], col: [WARM, WHITE], h: [3.0, 3.2, 3.6] },
  closing:   { fl: [VINYL, CARPET, INSET], wl: [PLASTER, CORAL, TEAL], ce: [TILE], col: [COOL, WHITE, WARM], h: [3.0, 3.2, 3.6] },
  refit:     { fl: [CONCRETE], wl: [PLASTER], ce: [PLASTER, DARK], col: [COOL, WARM], h: [3.0, 3.2, 3.6] },
  service:   { fl: [CONCRETE], wl: [CONCRETE, PLASTER], ce: [PLASTER], col: [COOL, WARM], h: [3.0] },
};
const UNIT_KINDS = [['clothes', 14], ['shoes', 12], ['books', 10], ['tech', 10], ['pharmacy', 9], ['cafe', 10], ['empty', 14], ['luggage', 6], ['closing', 9], ['refit', 6]];

function leafKind(r, L) {
  const w = L.x1 - L.x0, d = L.z1 - L.z0, a = w * d, m = Math.min(w, d);
  if (L.cor || m < 7) return 'service';
  if (a >= 1100 && m >= 22) return r.weighted([['market', 30], ['furniture', 18], ['court', 16], ['stock', 12], ['clothes', 10], ['empty', 14]]);
  if (a >= 450) return r.weighted([['clothes', 16], ['books', 12], ['tech', 12], ['market', 10], ['cafe', 10], ['shoes', 8], ['pharmacy', 8], ['stock', 8], ['furniture', 6], ['empty', 10], ['luggage', 6], ['closing', 9], ['refit', 5]]);
  return r.weighted([['shoes', 14], ['cafe', 12], ['pharmacy', 12], ['tech', 10], ['books', 10], ['clothes', 12], ['empty', 16], ['luggage', 6], ['closing', 7], ['refit', 5], ['service', 6]]);
}

// finishes, light and mood of one shop: after hours, about a third are lit, a third dim, a third dark
function style(r, kind) {
  const k = KIND[kind];
  const mood = r.weighted(kind === 'empty' || kind === 'service' ? [['lit', 10], ['dim', 40], ['dark', 50]] : [['lit', 32], ['dim', 34], ['dark', 34]]);
  return {
    kind, fl: r.pick(k.fl), wl: r.pick(k.wl), ce: r.pick(k.ce), col: r.pick(k.col), h: r.pick(k.h),
    dead: mood === 'lit' ? 0.06 : mood === 'dim' ? 0.5 : 1, flick: mood === 'dark' ? 0 : r() < 0.3 ? 0.25 : 0.04,
  };
}

function paint(c, st, x0, z0, x1, z1) {
  const top = c.base + st.h;
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const i = c.i(x, z);
    c.F[i] = c.base; c.C[i] = top; c.fm[i] = st.fl; c.wm[i] = st.wl; c.cm[i] = st.ce;
  }
}

// Fit out one shop: the open rectangle [x0, x1) x [z0, z1) inside its walls, whose doorways and
// fronts are already cut. `back` is the side (0 W, 1 E, 2 N, 3 S) a counter goes along, if any.
// Everything stands either against a solid stretch of wall (ring 0, never within two cells of an
// opening or a portal's mouth) or at least three cells in from the walls with at least two cells
// between pieces, so a clear aisle runs round the shop past every way in.
function furnish(c, r, S) {
  const { base } = c, st = S.style, { x0, z0, x1, z1 } = S;
  const inS = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1;
  const floor = (x, z) => inS(x, z) && c.F[c.i(x, z)] === base;
  const wallish = (x, z) => !c.inb(x, z) || c.F[c.i(x, z)] > 5000;
  const kept = (x, z) => c.inb(x, z) && !!c.keep[c.i(x, z)];
  // The collision plinth also supplies the dimensions of the rendered model.
  const fix = (ax, az, bx, bz, h, top, side, as) => {
    ax = Math.max(ax, x0); az = Math.max(az, z0); bx = Math.min(bx, x1); bz = Math.min(bz, z1);
    if (bx <= ax || bz <= az || c.anyKeep(ax - 2, az - 2, bx + 2, bz + 2)) return false;
    for (let z = az; z < bz; z++) for (let x = ax; x < bx; x++) { const i = c.i(x, z); c.F[i] = base + h; c.fm[i] = top; }
    if (st.kind === 'tech' && !as) {
      // A lit table with sets on it (craft-home.js), all of it modelled: the cells under it are only what is solid.
      piece(c, 'display', [ax, az], [bx - 1, bz - 1], bz - az > bx - ax ? [1, 0] : [0, 1], base, h, st.fl);
    } else {
      const name = as ? as : st.kind === 'empty' ? 'ladder' : h === .45 ? 'bench' : h === .5 ? 'sofa' :
        h === .55 ? 'bed' : h === .75 || h === .8 ? 'table' : h === 2 && st.kind === 'furniture' ? 'wardrobe' :
        st.kind === 'clothes' ? 'rack' : side === GOODS ? 'shelf' : 'counter';
      const alongZ = name === 'bed' ? bz - az < bx - ax : bz - az > bx - ax;
      // Separate long gondolas into bays. Every lighting sample for a bay
      // must fit in the baked margin of the block that owns its centre.
      let length = alongZ ? bz - az : bx - ax;
      // Shelving is made in whole metres (craft-shelves.js): a half left over is floor again.
      if (name === 'shelf' && length & 1 && length > 1) {
        length--;
        for (let z = alongZ ? bz - 1 : az; z < bz; z++) for (let x = alongZ ? ax : bx - 1; x < bx; x++) { const i = c.i(x, z); c.F[i] = base; c.fm[i] = st.fl; }
      }
      const n = Math.ceil(length / 8);
      for (let k = 0; k < n; k++) {
        const cut = name === 'shelf' ? 2 : 1, a = cut * Math.floor(k * length / n / cut), b = k === n - 1 ? length - 1 : cut * Math.floor((k + 1) * length / n / cut) - 1;
        if (alongZ) piece(c, name, [ax, az + a], [bx - 1, az + b], [1, 0], base, h, st.fl);
        else piece(c, name, [ax + a, az], [ax + b, bz - 1], [0, 1], base, h, st.fl);
      }
    }
    return true;
  };
  // shelving against the walls, on the sides that get it
  const shelves = (h, top, face, p = 1) => {
    const on = [0, 1, 2, 3].map(() => r() < p);
    const ring = (x, z) => !inS(x, z) && x >= x0 - 1 && x <= x1 && z >= z0 - 1 && z <= z1;
    const ok = (x, z) => {
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        const qx = x + a, qz = z + b;
        if (ring(qx, qz) && !wallish(qx, qz)) return false;
        if (inS(qx, qz) && kept(qx, qz)) return false;
      }
      return true;
    };
    // Break the run at openings. Lay out the W and E walls first so the two
    // returns can never claim the same corner. Split long runs into bays.
    for (let s = 0; s < 4; s++) if (on[s]) {
      const vertical = s < 2;
      const at = v => vertical ? [s ? x1 - 1 : x0, v] : [v, s === 3 ? z1 - 1 : z0];
      const front = [[1, 0], [-1, 0], [0, 1], [0, -1]][s];
      const end = vertical ? z1 : x1;
      for (let v = vertical ? z0 : x0; v < end;) {
        const start = v;
        while (v < end && v - start < 6 && floor(...at(v)) && ok(...at(v))) {
          const i = c.i(...at(v++));
          c.F[i] = base + h;
          c.fm[i] = top;
        }
        if (start === v) { v++; continue; }
        const name = face !== GOODS ? 'counter' : top === WOOD ? 'bookcase' : 'retail';
        // in whole metres, as it is made: a half left over is floor again
        const long = name === 'counter' ? v - start : (v - start) & ~1;
        if (long < v - start) { const i = c.i(...at(v - 1)); c.F[i] = base; c.fm[i] = st.fl; }
        if (long) piece(c, name, at(start), at(start + long - 1), front, base, h, st.fl);
      }
    }
  };
  // the inner rectangle where free-standing pieces go
  let ix0 = x0 + 3, iz0 = z0 + 3, ix1 = x1 - 3, iz1 = z1 - 3;
  const alongX = () => ix1 - ix0 >= iz1 - iz0;
  // a counter along the inner edge on side s, `dp` deep, with room at both ends; the rest of the
  // inner rectangle keeps two more cells clear of it
  const counter = (s, dp, h, top, side) => {
    const vert = s < 2, len = vert ? iz1 - iz0 : ix1 - ix0;
    if (len < 6 || (vert ? ix1 - ix0 : iz1 - iz0) < dp + 3) return;
    const a0 = (vert ? iz0 : ix0) + 1, a1 = (vert ? iz1 : ix1) - 1;
    if (s === 0) { fix(ix0, a0, ix0 + dp, a1, h, top, side); ix0 += dp + 3; }
    else if (s === 1) { fix(ix1 - dp, a0, ix1, a1, h, top, side); ix1 -= dp + 3; }
    else if (s === 2) { fix(a0, iz0, a1, iz0 + dp, h, top, side); iz0 += dp + 3; }
    else { fix(a0, iz1 - dp, a1, iz1, h, top, side); iz1 -= dp + 3; }
  };
  // parallel runs `t` thick with `gap` between, along the longer side, broken by a cross aisle every `brk`
  const runs = (t, gap, h, top, side, brk = 0, ax = alongX()) => {
    const A0 = ax ? ix0 : iz0, A1 = ax ? ix1 : iz1, C0 = ax ? iz0 : ix0, C1 = ax ? iz1 : ix1;
    const n = Math.floor((C1 - C0 + gap) / (t + gap));
    if (n < 1 || A1 - A0 < 3) return;
    const o = C0 + ((C1 - C0 - (n * t + (n - 1) * gap)) >> 1);
    for (let k = 0; k < n; k++) {
      const q = o + k * (t + gap);
      for (let a = A0; a < A1;) {
        const e = brk ? Math.min(A1, a + brk) : A1;
        if (e - a >= 2) (ax ? fix(a, q, e, q + t, h, top, side) : fix(q, a, q + t, e, h, top, side));
        a = e + 3;
      }
    }
  };
  // a centred grid of bw x bd blocks with gx, gz between
  const grid = (bw, bd, gx, gz, h, top, side, each, as) => {
    const nx = Math.floor((ix1 - ix0 + gx) / (bw + gx)), nz = Math.floor((iz1 - iz0 + gz) / (bd + gz));
    if (nx < 1 || nz < 1) return;
    const ox = ix0 + ((ix1 - ix0 - (nx * bw + (nx - 1) * gx)) >> 1), oz = iz0 + ((iz1 - iz0 - (nz * bd + (nz - 1) * gz)) >> 1);
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
      const x = ox + a * (bw + gx), z = oz + b * (bd + gz);
      if (fix(x, z, x + bw, z + bd, h, top, side, typeof as === 'function' ? as() : as) && each) each(x, z, a, b);
    }
  };
  // ceiling lights over clear floor, about `sp` apart
  const lamps = (sp, lw = 2, ld = 2, E = 0.75) => {
    const nx = Math.max(1, Math.round((x1 - x0) / sp)), nz = Math.max(1, Math.round((z1 - z0) / sp));
    const clear = (x, z) => { for (let b = 0; b < ld; b++) for (let a = 0; a < lw; a++) if (!floor(x + a, z + b)) return false; return true; };
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
      const cx = x0 + Math.floor(((a + 0.5) * (x1 - x0)) / nx) - (lw >> 1), cz = z0 + Math.floor(((b + 0.5) * (z1 - z0)) / nz) - (ld >> 1);
      for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1]]) {
        if (!clear(cx + dx, cz + dz)) continue;
        c.light(cx + dx, cz + dz, lw, ld, { well: 0, col: st.col, dead: r() < st.dead, flick: r() < st.flick, E });
        break;
      }
    }
  };
  const back = S.back ?? r.int(0, 3);
  const ax = alongX();

  switch (st.kind) {
    case 'market': {   // gondolas down the long way, a row of checkouts across one end
      shelves(2.0, METAL, GOODS, 0.9);
      const ends = ax ? [0, 1] : [2, 3], e = r.pick(ends);
      if ((ax ? ix1 - ix0 : iz1 - iz0) >= 16) {
        // checkouts: short counters across the end, three cells apart, then an aisle
        const C0 = ax ? iz0 : ix0, C1 = ax ? iz1 : ix1, a = e === 0 ? ix0 : e === 1 ? ix1 - 1 : e === 2 ? iz0 : iz1 - 1;
        for (let q = C0 + 1; q + 3 <= C1 - 1; q += 6) (ax ? fix(a, q, a + 1, q + 3, 1.0, METAL, METAL) : fix(q, a, q + 3, a + 1, 1.0, METAL, METAL));
        if (e === 0) ix0 += 4; else if (e === 1) ix1 -= 4; else if (e === 2) iz0 += 4; else iz1 -= 4;
      }
      runs(2, 3, 1.7, METAL, GOODS, (ax ? ix1 - ix0 : iz1 - iz0) > 30 ? r.int(12, 18) : 0, ax);
      lamps(6, ax ? 4 : 1, ax ? 1 : 4, 0.8);
      break;
    }
    case 'clothes': {  // rails in a grid, cubbies on the walls
      shelves(2.2, WOOD, GOODS, 0.7);
      if (r() < 0.6) grid(ax ? 4 : 1, ax ? 1 : 4, 3, 3, 1.3, METAL, GOODS);
      else grid(2, 2, 3, 3, 1.3, METAL, GOODS);   // round rails
      lamps(6, 2, 2, 0.7);
      break;
    }
    case 'books': {    // shelves all round, bookcases in rows or tables
      shelves(2.2, WOOD, GOODS, 1);
      if (Math.min(ix1 - ix0, iz1 - iz0) >= 6 && r() < 0.65) runs(1, 3, 1.6, WOOD, GOODS, 10);
      else grid(ax ? 3 : 2, ax ? 2 : 3, 3, 3, 0.8, WOOD, WOOD);
      lamps(6, 2, 2, 0.65);
      break;
    }
    case 'shoes': {    // benches down the middle, low plinths, shelves on the walls
      shelves(2.0, METAL, GOODS, 0.9);
      if (r() < 0.5) runs(1, 4, 0.45, CARPET, METAL, 4);
      else grid(2, 2, 4, 4, 0.9, WOOD, WOOD);
      lamps(6, 2, 2, 0.7);
      break;
    }
    case 'tech': {     // islands with screens glowing on them, in the dark
      shelves(1.8, METAL, GOODS, 0.5);
      grid(ax ? 5 : 3, ax ? 3 : 5, 3, 3, 0.9, DARK, METAL, (x, z) => {
        if (r() < 0.8) c.light(x, z, ax ? 5 : 3, ax ? 3 : 5, { ghost: true, y: c.base + 1.3, col: BLUE, E: 0.22 });
      });
      lamps(7, 2, 2, 0.55);
      break;
    }
    case 'cafe': {     // a counter at the back, tables in rows
      counter(back, 2, 1.05, METAL, r() < 0.5 ? WOOD : st.wl);
      grid(2, 2, 3, 3, 0.75, WOOD, METAL);
      lamps(5, 2, 2, 0.6);
      break;
    }
    case 'pharmacy': { // a counter at the back, short gondolas in front of it
      shelves(2.0, METAL, GOODS, 1);
      counter(back, 2, 1.05, METAL, st.wl);
      grid(ax ? 4 : 2, ax ? 2 : 4, 3, 3, 1.5, METAL, GOODS);
      lamps(5, 2, 2, 0.85);
      break;
    }
    case 'furniture': { // little rooms with nobody in them: a sofa, a bed, a wardrobe, a table
      for (let z = iz0; z + 5 <= iz1; z += 9) for (let x = ix0; x + 5 <= ix1; x += 9) {
        const pick = r.int(0, 3);
        if (pick === 0) fix(x, z, x + 5, z + 2, 0.5, CARPET, r.pick([CORAL, TEAL]));
        else if (pick === 1) fix(x, z, x + 4, z + 5, 0.55, PLASTER, WOOD);
        else if (pick === 2) fix(x, z, x + 4, z + 2, 2.0, WOOD, WOOD);
        else fix(x + 1, z + 1, x + 4, z + 4, 0.75, WOOD, WOOD);
      }
      lamps(7, 2, 2, 0.7);
      break;
    }
    case 'court': {    // a food court: kiosk counters round the walls, tables everywhere
      shelves(1.05, METAL, METAL, 0.8);
      grid(2, 2, 3, 3, 0.75, r() < 0.5 ? WOOD : PLASTER, METAL);
      lamps(7, 2, 2, 0.8);
      break;
    }
    case 'stock': {    // pallet racking to the ceiling, almost
      shelves(st.h - 1.0, METAL, GOODS, 1);
      runs(2, 3, st.h - 1.0, METAL, GOODS, r.int(12, 16), ax);
      lamps(7, ax ? 4 : 1, ax ? 1 : 4, 0.6);
      break;
    }
    case 'luggage': {  // suitcases, on stands and on the shelves' feet
      shelves(1.8, WOOD, GOODS, 0.5);
      grid(ax ? 4 : 2, ax ? 2 : 4, 3, 3, 0.8, WOOD, WOOD, null, 'casestack');
      lamps(6, 2, 2, 0.7);
      break;
    }
    case 'closing': {  // half of it gone: what is left of the shelving, boxes packed and waiting
      shelves(2.0, METAL, GOODS, 0.35);
      grid(4, 1, 3, 3, 0.87, PLASTER, PLASTER, null, 'archive');
      lamps(7, 2, 2, 0.65);
      break;
    }
    case 'refit': {    // never finished: a ladder, tiles for a floor that was not laid, paint
      for (let k = Math.floor(((x1 - x0) * (z1 - z0)) / 50); k > 0; k--) {
        const x = r.int(x0, x1 - 1), z = r.int(z0, z1 - 1), i = c.i(x, z);
        if (floor(x, z)) { c.C[i] = c.base + st.h + 0.5; c.cm[i] = DARK; }
      }
      grid(2, 2, 4, 4, 0.4, CONCRETE, CONCRETE, null, () => (r() < .55 ? 'tilestack' : 'paintpots'));
      if (ix1 - ix0 >= 2 && iz1 - iz0 >= 2) for (let k = r.int(1, 2); k > 0; k--) { const x = r.int(ix0, ix1 - 1), z = r.int(iz0, iz1 - 1); if (floor(x, z)) fix(x, z, x + 1, z + 1, 1.5, METAL, METAL, 'ladder'); }
      lamps(7, 2, 2, 0.55);
      break;
    }
    case 'empty': {    // to let: bare, a ladder left behind, tiles missing from the ceiling
      if (ix1 - ix0 >= 2 && iz1 - iz0 >= 2 && r() < 0.6) { const x = r.int(ix0, ix1 - 1), z = r.int(iz0, iz1 - 1); fix(x, z, x + 1, z + 1, 1.5, METAL, METAL); }
      for (let k = Math.floor(((x1 - x0) * (z1 - z0)) / 40); k > 0; k--) {
        const x = r.int(x0, x1 - 1), z = r.int(z0, z1 - 1), i = c.i(x, z);
        if (floor(x, z)) { c.C[i] = c.base + st.h + 0.5; c.cm[i] = DARK; }
      }
      lamps(7, 2, 2, 0.6);
      break;
    }
    default:           // service passage: bare, a light now and then
      lamps(8, 2, 2, 0.5);
  }
}

// ------------------------------------------------------------------------------------------
// Shop zones: an irregular grid of shops
// ------------------------------------------------------------------------------------------
function shops(c, r, o) {
  const { W, D, base } = c;
  mouths(c);
  for (let z = 0; z < D; z++) c.setSolid(0, z);
  for (let x = 0; x < W; x++) c.setSolid(x, 0);
  const leaves = [];
  // would a wall at x = s (vert) or z = s, from b0 to b1, run into a portal's mouth?
  const hits = (vert, s, b0, b1) => c.ports.some((p) => {
    const at = vert ? (p.side === 2 && b0 <= 1) || (p.side === 3 && b1 >= D) : (p.side === 0 && b0 <= 1) || (p.side === 1 && b1 >= W);
    return at && s >= p.a - 3 && s <= p.a + p.w + 2;
  });
  const wall = (vert, s, b0, b1) => { for (let b = b0; b < b1; b++) (vert ? c.setSolid(s, b) : c.setSolid(b, s)); };
  const split = (x0, z0, x1, z1) => {
    const w = x1 - x0, d = z1 - z0, m = o.min;
    const canV = w >= 2 * m + 1, canH = d >= 2 * m + 1;
    if ((!canV && !canH) || (w * d <= o.area && r() < 0.7)) { leaves.push({ x0, z0, x1, z1 }); return; }
    const vert = canV && (!canH || (w > d ? r() < 0.8 : w === d ? r() < 0.5 : r() < 0.2));
    const a0 = vert ? x0 : z0, a1 = vert ? x1 : z1, b0 = vert ? z0 : x0, b1 = vert ? z1 : x1;
    const sub = (lo, hi) => (vert ? split(lo, z0, hi, z1) : split(x0, lo, x1, hi));
    // now and then a service passage between the two halves
    if (a1 - a0 >= 2 * m + 6 && r() < o.cor) {
      for (let k = 0; k < 6; k++) {
        const s = r.int(a0 + m, a1 - m - 6);
        if (hits(vert, s, b0, b1) || hits(vert, s + 5, b0, b1)) continue;
        wall(vert, s, b0, b1); wall(vert, s + 5, b0, b1);
        leaves.push(vert ? { x0: s + 1, z0, x1: s + 5, z1, cor: true } : { x0, z0: s + 1, x1, z1: s + 5, cor: true });
        sub(a0, s); sub(s + 6, a1);
        return;
      }
    }
    for (let k = 0; k < 8; k++) {
      const s = r.int(a0 + m, a1 - m - 1);
      if (hits(vert, s, b0, b1)) continue;
      wall(vert, s, b0, b1);
      sub(a0, s); sub(s + 1, a1);
      return;
    }
    leaves.push({ x0, z0, x1, z1 });
  };
  // A big room takes its own piece of the zone (a leaf with a `style` and a `build` of its own) and has the
  // rest split. `part`: which stretch of its walls a cell of it is behind, for doors (-1: none here)
  let room = false;   // (a doorway may be in the way of it: then it is tried another way round)
  for (let k = 0; k < 5 && o.room && !room; k++) room = o.room({ c, r, split, wall, hits, leaves, style });
  if (!room) split(1, 1, W, D);

  const id = new Int16Array(W * D).fill(-1);
  leaves.forEach((L, k) => {
    L.style = L.style || style(r, o.kinds && r() < 0.75 && !L.cor ? r.pick(o.kinds) : leafKind(r, L));
    paint(c, L.style, L.x0, L.z0, L.x1, L.z1);
    for (let z = L.z0; z < L.z1; z++) for (let x = L.x0; x < L.x1; x++) id[x + z * W] = k;
  });
  const part = (k, x, z) => (leaves[k].part ? leaves[k].part(x, z) : 0);
  // where two shops share a stretch of wall
  // (in one piece: between two shops beside a room's counters there can be two of those, and a door over the gap would be none)
  const shared = new Map(), stretches = [];
  for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
    const i = x + z * W;
    if (id[i] >= 0) continue;
    for (const [a, b, vert] of [[id[i - 1], id[i + 1], true], [id[i - W], id[i + W], false]]) {
      if (a < 0 || b < 0 || a === b) continue;
      const pa = part(a, vert ? x - 1 : x, vert ? z : z - 1), pb = part(b, vert ? x + 1 : x, vert ? z : z + 1);
      if (pa < 0 || pb < 0) continue;
      const key = Math.min(a, b) + ',' + Math.max(a, b) + (vert ? 'v' : 'h') + pa + ',' + pb;
      let s = shared.get(key);
      if (s) { const [lx, lz] = s.cells.at(-1); if (Math.abs(lx - x) + Math.abs(lz - z) > 1) s = null; }
      if (!s) { shared.set(key, (s = { a, b, cells: [] })); stretches.push(s); }
      s.cells.push([x, z]);
    }
  }
  // a random spanning tree of doorways, and a few more; windows in some of the walls left
  const uf = leaves.map((_, k) => k);
  const find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; };
  const list = r.shuffle(stretches).sort((p, q) => (q.cells.length >= 4) - (p.cells.length >= 4));
  const cut = (s, kind) => {
    const L = s.cells.length, A = leaves[s.a].style, Bs = leaves[s.b].style, lo = Math.min(A.h, Bs.h);
    let w, t0, hdr;
    if (kind === 'wide' && L >= 10) { const pier = r.int(1, 2); w = L - 2 * pier; t0 = pier; hdr = Math.max(2.8, lo - 0.2); }
    else if (kind === 'opening' && L >= 6) { w = Math.min(L - 2, r.int(3, 5)); t0 = r.int(1, L - 1 - w); hdr = 2.6; }
    else { w = 2; t0 = L >= 4 ? r.int(1, L - 3) : 0; hdr = 2.2; }
    for (let t = t0; t < t0 + w; t++) {
      const [x, z] = s.cells[t], i = c.i(x, z);
      c.F[i] = base; c.C[i] = base + hdr; c.fm[i] = A.fl; c.wm[i] = A.wl; c.cm[i] = A.ce;
    }
  };
  for (const s of list) {
    if (s.cells.length < 2) continue;
    const fa = find(s.a), fb = find(s.b), tree = fa !== fb;
    if (tree) uf[fa] = fb;
    if (tree || (s.cells.length >= 4 && r() < (leaves[s.a].build || leaves[s.b].build ? 0.35 : 0.22))) cut(s, r.weighted([['door', 40], ['opening', 35], ['wide', leaves[s.a].cor || leaves[s.b].cor ? 0 : 25]]));
    else if (s.cells.length >= 9 && !leaves[s.a].build && !leaves[s.b].build && r() < 0.12 && !leaves[s.a].cor && !leaves[s.b].cor) {
      const n = r.int(3, Math.min(6, s.cells.length - 4)), t0 = r.int(2, s.cells.length - 2 - n);
      for (let t = t0; t < t0 + n; t++) { const [x, z] = s.cells[t], i = c.i(x, z); c.F[i] = base + 1.0; c.C[i] = base + 2.2; c.fm[i] = METAL; c.wm[i] = leaves[s.a].style.wl; c.cm[i] = PLASTER; }
    }
  }
  for (const L of leaves) if (!L.build) furnish(c, r, { x0: L.x0, z0: L.z0, x1: L.x1, z1: L.z1, style: L.style });
  for (const L of leaves) if (L.build) L.build();
  c.keep.fill(0);
}

MALL.units = { H: () => 4.4, gen(c, r) { shops(c, r, { min: r.int(9, 11), area: r.int(260, 700), cor: 0.16 }); } };
MALL.stores = { H: () => 4.4, gen(c, r) { shops(c, r, { min: r.int(13, 18), area: r.int(1100, 2600), cor: 0.1 }); } };
// the big rooms (mall-rooms.js), each with a few shops round it
const round = { min: 9, area: 420, cor: 0 };
MALL.atrium = { H: () => 22, gen(c, r) { shops(c, r, { ...round, room: ROOMS.atrium }); } };
MALL.cinema = { H: () => 5, gen(c, r) { shops(c, r, { ...round, room: ROOMS.cinema }); } };
MALL.foodhall = { H: () => 6, gen(c, r) { shops(c, r, { ...round, room: ROOMS.foodhall }); } };
MALL.docks = { H: () => 7, gen(c, r) { shops(c, r, { ...round, room: ROOMS.docks, kinds: ['stock', 'stock', 'service', 'empty'] }); } };

// ------------------------------------------------------------------------------------------
// Hallway blocks
// ------------------------------------------------------------------------------------------
// The escalator of the way out, in the (u along, v across) frame of its hallway block: four lanes
// (two of steps between two balustrades), going down towards the end of the hallway in a well with a
// parapet round it, and in under the end wall, where it goes on by itself (escalator.js).
function escalator(h) {
  const dir = h.exitEnd ? 1 : -1, vc = h.off + (h.w >> 1) - 2;
  return { dir, vc, u: (k) => (dir > 0 ? 19 + k : 29 - k) };
}
// the run of it, in the world (escalator.js), and where one steps on to it (for World.exitInfo)
function runOf(world, h, bi, bj) {
  const e = escalator(h), [lx, lz] = h.ax ? [e.vc, e.u(0)] : [e.u(0), e.vc];
  return { gx: bi * B + lx, gz: bj * B + lz, ax: h.ax, dir: e.dir, base: world.zoneAt(bi, bj).base };
}
export function escalatorHead(world, bi, bj) {
  const run = runOf(world, hallAt(world, bi, bj), bi, bj), [x, z] = ESC.cellOf(run, 1, 0), across = run.ax ? 1 : 0;
  return { x: (x + (across ? 2 : .5)) * CELL, z: (z + (across ? .5 : 2)) * CELL, run };
}
// (LEVELS[2].drift) the escalators that pass under block (bi, bj) or go down in it
const RUNS = new WeakMap();
export function mallDrift(world, bi, bj) {
  let m = RUNS.get(world);
  if (!m) RUNS.set(world, (m = new Map()));
  const out = [], RX = Math.floor(bi / P), RZ = Math.floor(bj / P);
  for (let rz = RZ - 1; rz <= RZ + 1; rz++) for (let rx = RX - 1; rx <= RX + 1; rx++) {
    const key = rx + ',' + rz;
    if (!m.has(key)) { const at = world.exitBlock(rx, rz); m.set(key, at ? runOf(world, hallPlan(world, rx, rz), ...at) : null); }
    const run = m.get(key);
    if (run && ESC.over(run, bi, bj)) out.push(run);
  }
  return out;
}

function hallway(c, r, exit) {
  const { base } = c, zd = c.zd, h = hallAt(c.world, zd.bx, zd.bz);
  const { ax, off, w, sd } = h, a = ax ? zd.bz : zd.bx, g0 = ax ? c.gz0 : c.gx0, gv0 = ax ? c.gx0 : c.gz0;
  const I = (u, v) => (ax ? c.i(v, u) : c.i(u, v));
  const XZ = (u, v) => (ax ? [v, u] : [u, v]);
  const vbit = (s) => (ax ? (s < 0 ? 1 : 2) : (s < 0 ? 4 : 8));   // fake-door flag for the face toward -v (s < 0) or +v
  const ubit = (s) => (ax ? (s < 0 ? 4 : 8) : (s < 0 ? 1 : 2));
  const top = base + h.H, dead = exit ? 1 : zd.isStart ? 0.1 : h.dead;
  c.H = h.H;
  mouths(c);
  c.F.fill(SOLID); c.C.fill(SOLID);

  // ---- the band: soffits along both rows of fronts, the full height between them, and maybe a
  // dark rooflight down the middle; the same section all the way along
  const mid = (w - 1) / 2;
  const sect = (t) => (t < sd || t >= w - sd ? [base + h.sH, PLASTER] : h.slot && Math.abs(t - mid) < h.slot ? [top + 1.2, DARK] : [top, h.ceil]);
  const other = h.floor === TERRAZZO ? SLABS : TERRAZZO, se = Math.max(1, sd);
  for (let t = 0; t < w; t++) {
    const [C, cm] = sect(t), fm = h.stripe && (t === se || t === w - 1 - se) ? other : h.floor;
    for (let u = 0; u < B; u++) { const i = I(u, off + t); c.F[i] = base; c.C[i] = C; c.fm[i] = fm; c.wm[i] = PANEL; c.cm[i] = cm; }
  }

  // Suspension ribs carry the old light fittings high above the central aisle.
  // Hang them on the hallway's own rhythm, clear of the terminal escalator.
  if (!exit) for (let u = 2; u < B - 1; u++) {
    if (md(g0 + u - h.ph + 4, 12) !== 0) continue;
    piece(c, 'rib', XZ(u, off + sd), XZ(u, off + w - sd - 1), ax ? [0, 1] : [1, 0], base, h.H, null);
  }

  // ---- the units along both sides. `dir` points from a row's back to its front.
  const rows = [
    { lo: 1, hi: off - 1, front: off - 1, dir: 1, back: ax ? 0 : 2 },
    { lo: off + w + 1, hi: B, front: off + w, dir: -1, back: ax ? 1 : 3 },
  ];
  const mouthIn = (row, ua, ub) => {
    const v0 = Math.min(row.lo, row.front), v1 = Math.max(row.hi, row.front + 1);
    for (let v = v0; v < v1; v++) for (let u = ua; u < ub; u++) if (c.keep[I(u, v)]) return true;
    return false;
  };
  const shopsHere = [];
  for (const row of rows) {
    const bad = (s) => c.ports.some((p) => p.side === row.back && s >= p.a - 3 && s <= p.a + p.w + 2);
    const units = [];
    for (let u0 = 1; u0 < B;) {
      // now and then a door for staff only, which is only painted on
      if (r() < 0.1 && !((g0 + u0) & 1) && u0 + 2 <= B - 10 && !bad(u0 + 2) && !mouthIn(row, u0, u0 + 3)) { units.push({ ua: u0, ub: u0 + 2, staff: true }); u0 += 3; continue; }
      const lo = u0 + 8, hi = Math.min(u0 + 20, B - 9);
      let s = -1;
      for (let k = 0; k < 8 && s < 0 && lo <= hi; k++) { const q = r.int(lo, hi); if (!bad(q)) s = q; }
      if (s < 0) { units.push({ ua: u0, ub: B }); break; }
      units.push({ ua: u0, ub: s });
      u0 = s + 1;
    }
    for (const U of units) {
      const { ua, ub } = U, fv = row.front, inv = row.front + row.dir;   // the front line, and the hallway cells before it
      if (U.staff) { for (let k = 0; k < 2; k++) c.dd[I(ua + k, inv)] |= vbit(-row.dir); continue; }
      const st = style(r, r.weighted(UNIT_KINDS));
      if (exit) st.dead = 1;
      const mouth = mouthIn(row, ua, ub);
      const front = r.weighted(mouth ? [['open', 45], ['grille', 25], ['glass', 30]] : [['open', 30], ['grille', 18], ['glass', 24], ['shut', 28]]);
      // A fascia belongs to one shop. Keep it on the hall side of the front line.
      const [fx, fz] = XZ(ua, inv);
      piece(c, 'front', [fx, fz], XZ(ub - 1, inv), ax ? [row.dir, 0] : [0, row.dir],
        base, sd ? h.sH : h.H, null);
      if (front === 'shut') {
        // a shutter down, at the back of a shallow recess under the bulkhead; the unit behind is solid
        for (let u = ua; u < ub; u++) { const i = I(u, fv); c.F[i] = base; c.C[i] = base + 2.9; c.fm[i] = CONCRETE; c.wm[i] = SHUTTER; c.cm[i] = PLASTER; }
        if (r() < 0.3) {   // with a door in it that does not open
          const d0 = ua + 1 + r.int(0, Math.max(0, ub - ua - 4)), dd = d0 + ((g0 + d0) & 1);
          if (dd + 2 <= ub) for (let k = 0; k < 2; k++) c.dd[I(dd + k, fv)] |= vbit(-row.dir);
        }
        continue;
      }
      let v0 = row.lo, v1 = row.hi;
      if (front === 'grille') { if (row.dir > 0) v1--; else v0++; }   // a grille half down, just inside the front
      for (let v = v0; v < v1; v++) for (let u = ua; u < ub; u++) {
        const i = I(u, v);
        c.F[i] = base; c.C[i] = base + st.h; c.fm[i] = st.fl; c.wm[i] = st.wl; c.cm[i] = st.ce;
      }
      const gd = ua + 1 + r.int(0, Math.max(0, ub - ua - 4));
      for (let u = ua; u < ub; u++) {
        const i = I(u, fv);
        if (u === ua || u === ub - 1) continue;   // the piers
        c.fm[i] = st.fl; c.wm[i] = st.wl; c.cm[i] = st.ce;
        if (front === 'glass' && u !== gd && u !== gd + 1) { c.F[i] = base + 0.5; c.C[i] = base + 2.7; c.fm[i] = METAL; }
        else { c.F[i] = base; c.C[i] = base + (front === 'glass' ? 2.2 : 3.0); }
        if (front === 'grille') {
          c.wm[i] = SHUTTER;
          const j = I(u, row.dir > 0 ? row.hi - 1 : row.lo);
          c.F[j] = base; c.C[j] = base + 1.9; c.fm[j] = st.fl; c.wm[j] = st.wl; c.cm[j] = st.ce;
        }
      }
      if (front === 'grille') for (const u of [ua, ub - 1]) {   // beside the opening the shop goes on under its own ceiling
        const j = I(u, row.dir > 0 ? row.hi - 1 : row.lo);
        c.F[j] = base; c.C[j] = base + st.h; c.fm[j] = st.fl; c.wm[j] = st.wl; c.cm[j] = st.ce;
      }
      const [xa, za] = XZ(ua, v0), [xb, zb] = XZ(ub - 1, v1 - 1);
      // the counter, if any, goes along the back wall
      const backSide = ax ? (row.dir > 0 ? 0 : 1) : (row.dir > 0 ? 2 : 3);
      shopsHere.push({ x0: Math.min(xa, xb), z0: Math.min(za, zb), x1: Math.max(xa, xb) + 1, z1: Math.max(za, zb) + 1, style: st, back: backSide });
    }
  }

  // ---- the way out
  if (exit) {
    const e = escalator(h);
    for (let k = 1; k <= ESC.MOUTH; k++) {
      const u = e.u(k), step = base - k * RISE;
      for (let j = -1; j <= 4; j++) {
        if (u < 0 || u >= B) continue;
        const i = I(u, e.vc + j), edge = j === 0 || j === 3;
        if (k === ESC.MOUTH) { c.setSolid(...XZ(u, e.vc + j)); continue; }   // (the end wall, over the mouth)
        if (j < 0 || j > 3) {   // the parapet round the well, its sides painted by the floor beside it
          c.F[i] = base + 1.0; c.fm[i] = METAL; c.wm[i] = PANEL;
          const t = e.vc + (j < 0 ? -2 : 5) - off;   // (not if it is the edge of a soffit: it would paint that too)
          if (t > sd && t < w - 1 - sd) c.wm[I(u, off + t)] = METAL;
          continue;
        }
        c.F[i] = step + (edge ? 1.0 : 0); c.fm[i] = edge ? METAL : TREAD; c.wm[i] = METAL;
      }
    }
    // Drawn as an escalator: bare steps where the cells of its sides are, decks and handrails over them
    // (those are escalator.js `rails`). It all goes dark with depth, whatever it is made of (haze.js `pit`)
    const up = ax ? [0, -e.dir] : [-e.dir, 0], front = [-up[1], up[0]];
    for (const j of [0, 3]) {
      const q = XZ(e.u(0), e.vc + j), i = c.i(...q);
      piece(c, 'newel', q, q, [-front[0], -front[1]], base, 1, c.fm[i]); c.F[i] = base + 1;
      for (let k = 1; k < ESC.MOUTH; k++) { const p = XZ(e.u(k), e.vc + j); piece(c, 'cell', p, p, [0, 1], base - k * RISE, 1, METAL); }
    }
    // (and down in the well a weak light along the balustrades every few metres, so that its walls go on into it evenly)
    for (const k of [4, 8, 12, 16, 20, 24, 28]) for (const j of [0, 3]) if (e.u(k) >= 0 && e.u(k) < B) { const [x, z] = XZ(e.u(k), e.vc + j); c.light(x, z, 1, 1, { floor: true, col: WHITE, E: 0.55, well: 0, stay: true, flick: false, emi: 0 }); }
    // the only lights on: the comb at the head and the balustrade tops beside it
    for (const j of [1, 2]) { const [x, z] = XZ(e.u(0), e.vc + j); c.light(x, z, 1, 1, { floor: true, col: WHITE, E: 0.35, well: 0, stay: true, flick: false, emi: 2.4 }); }
    for (let k = 1; k <= 4; k++) for (const j of [-1, 4]) { const [x, z] = XZ(e.u(k), e.vc + j); c.light(x, z, 1, 1, { floor: true, col: WHITE, E: 0.22, well: 0, stay: true, flick: false, emi: 1.2 }); }
  }

  // ---- pillars in two long rows, benches and planters down the middle (sparingly)
  if (h.pill && w - 2 * sd >= 16 && !exit) for (let u = 5; u < B - 6; u++) if (md(g0 + u - h.ph, h.pill) === 0)
    for (const t of [sd + 2, w - sd - 4]) for (let b = 0; b < 2; b++) for (let q = 0; q < 2; q++) { const [x, z] = XZ(u + q, off + t + b); c.setSolid(x, z); }
  if ((h.bench || zd.isStart) && !exit) for (let u = 5; u < B - 10; u++) {
    const q = g0 + u - h.ph - 7;
    if (h.bench ? md(q, h.bench) !== 0 : u !== 7 && u !== 32) continue;
    const planter = h.bench ? Math.round(q / h.bench) & 1 : u === 7, t0 = (w >> 1) - (planter ? 2 : 1);
    piece(c, planter ? 'planter' : 'bench', XZ(u, off + t0), XZ(u + (planter ? 3 : 5), off + t0 + (planter ? 3 : 1)),
      ax ? [1, 0] : [0, 1], base, planter ? .7 : .45, h.floor);
    for (let b = 0; b < (planter ? 4 : 2); b++) for (let k = 0; k < (planter ? 4 : 6); k++) {
      const i = I(u + k, off + t0 + b);
      c.F[i] = base + (planter ? 0.7 : 0.45); c.fm[i] = planter ? DARK : WOOD;
    }
  }

  // ---- lights: one rhythm all along the hallway, many of them out
  const lrow = h.slot ? [Math.floor(mid - h.slot) - 2, Math.ceil(mid + h.slot) + 1]
    : h.lrows === 1 ? [(w >> 1) - 1] : [Math.round(w / 3) - 1, Math.round((2 * w) / 3) - 1];
  const lu = h.llong ? 4 : 2;
  for (let u = 1; u + lu <= B; u++) if (md(g0 + u - h.ph, h.lp) === 0) for (const t of lrow) {
    if (t < sd || t + 2 > w - sd) continue;
    const [x, z] = XZ(u, off + t);
    c.light(x, z, ax ? 2 : lu, ax ? lu : 2, { well: 0, col: h.col, dead: r() < dead, flick: r() < h.flick, E: 1.1 });
  }
  let spare = exit;   // in the last block, one of them is still on, just
  if (sd >= 2) for (let u = 2; u < B - 1; u++) if (md(g0 + u - h.ph - 3, 6) === 0) for (const t of [sd >> 1, w - 1 - (sd >> 1)]) {
    const [x, z] = XZ(u, off + t), on = spare && u > 12 && u < 36;
    if (on) spare = false;
    c.light(x, z, 1, 1, { well: 0, col: h.col, dead: exit ? !on : r() < dead, flick: on || r() < h.flick, E: 0.3 });
  }

  // ---- the end of the hallway, where nothing leads on: a pair of doors that do not open
  const endIn = (side) => c.ports.some((p) => p.side === side && p.kind !== 'hall' && p.a < off + w && p.a + p.w > off);
  if (!exit) for (const [isEnd, side, u, s] of [[a === h.b0, ax ? 2 : 0, 1, -1], [a === h.b1, ax ? 3 : 1, B - 1, 1]]) {
    if (!isEnd || endIn(side)) continue;
    let v0 = off + (w >> 1) - 2;
    if ((gv0 + v0) & 1) v0--;
    for (let v = v0; v < v0 + 4; v++) { const i = I(u, v); if (c.F[i] === base) c.dd[i] |= ubit(s); }
  }

  for (const S of shopsHere) furnish(c, r, S);
  c.keep.fill(0);
}

MALL.hallway = { H: () => 8, gen(c, r) { hallway(c, r, false); } };
MALL.escalator = { H: () => 8, gen(c, r) { hallway(c, r, true); } };

// Where you wake: in the middle of a hallway, facing the longer way down it.
export function hallStart(world, bi, bj, d) {
  const h = hallAt(world, bi, bj), a = h.ax ? bj : bi, fwd = h.b1 - a >= a - h.b0 ? 1 : -1;
  const free = (x, z) => x > 0 && z > 0 && x < d.W && z < d.D && Math.abs(d.F[x + z * d.W] - d.zd.base) < 0.01 && d.C[x + z * d.W] - d.zd.base >= 2.2;
  const yaw = h.ax ? (fwd > 0 ? Math.PI : 0) : (fwd > 0 ? -Math.PI / 2 : Math.PI / 2);
  const vm = h.off + (h.w >> 1);
  for (const dv of [0, -3, 3, -5, 5]) for (const du of [0, 4, -4, 8, -8, 12, -12]) {
    const u = 24 + du, v = vm + dv;
    let ok = true;
    for (let q = -2; q <= 2 && ok; q++) for (let p = -2; p <= 2; p++) { const [x, z] = h.ax ? [v + q, u + p] : [u + p, v + q]; if (!free(x, z)) { ok = false; break; } }
    if (!ok) continue;
    const [x, z] = h.ax ? [v, u] : [u, v];
    return { x: (d.gx0 + x + 0.5) * CELL, z: (d.gz0 + z + 0.5) * CELL, y: d.zd.base, yaw, falling: false };
  }
  const [x, z] = h.ax ? [vm, 24] : [24, vm];
  return { x: (d.gx0 + x + 0.5) * CELL, z: (d.gz0 + z + 0.5) * CELL, y: d.zd.base, yaw, falling: false };
}
