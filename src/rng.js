// Deterministic hashing / random helpers. Everything in the world derives from these,
// so any place can be regenerated at any time from (seed, coordinates) alone.

function mix(a) {
  a |= 0;
  a = Math.imul(a ^ (a >>> 16), 0x85ebca6b);
  a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35);
  return (a ^ (a >>> 16)) >>> 0;
}

export function hash(seed, a = 0, b = 0, c = 0) {
  let h = mix(seed ^ 0x9e3779b9);
  h = mix(h ^ Math.imul(a | 0, 0x27d4eb2d));
  h = mix((h + Math.imul(b | 0, 0x165667b1)) | 0);
  h = mix((h + Math.imul(c | 0, 0x9e3779b1)) | 0);
  return h;
}

export const frand = (seed, a, b, c) => hash(seed, a, b, c) / 4294967296;

export function makeRng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.range = (lo, hi) => lo + r() * (hi - lo);
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  r.weighted = (pairs) => {
    let tot = 0;
    for (const p of pairs) tot += p[1];
    let x = r() * tot;
    for (const p of pairs) { x -= p[1]; if (x <= 0) return p[0]; }
    return pairs[pairs.length - 1][0];
  };
  r.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  return r;
}

// Smooth value noise in [0,1].
export function vnoise(seed, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = frand(seed, xi, yi), b = frand(seed, xi + 1, yi);
  const c = frand(seed, xi, yi + 1), d = frand(seed, xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
