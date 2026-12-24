// The ground just inside a zone's doorways is cleared after its archetype has run, and comes out in the level's own
// finish: a strip of another floor and another wallpaper in the corner of a room. Here it gets back the finish it had, or
// that of the nearest cell that had one; and so does the doorway. (`noted` round an archetype's gen, `dress` as the level's `post`.
// `floor` false: only the walls and the ceiling, and what is on the floor at the door is a mat.)
export function noted(gen) {
  return function (c, r) { gen.call(this, c, r); c.was = { F: c.F.slice(), fm: c.fm.slice(), wm: c.wm.slice(), cm: c.cm.slice() }; };
}
export function dress(c, r, floor = true) {
  const { was, W, D, F, keep } = c;
  if (!was) return;
  const near = (x, z) => {
    for (let R = 0; R < 7; R++) for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      if (Math.max(Math.abs(u), Math.abs(v)) !== R) continue;
      const a = x + u, b = z + v;
      if (a > 0 && b > 0 && a < W && b < D && was.F[a + b * W] < 5000) return a + b * W;
    }
    return -1;
  };
  const put = (x, z) => {
    const i = x + z * W;
    if (F[i] > 5000 || (c.hold && c.hold[i])) return;
    const j = near(x, z);
    if (j >= 0) { if (floor) c.fm[i] = was.fm[j]; c.wm[i] = was.wm[j]; c.cm[i] = was.cm[j]; }
  };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (keep[x + z * W] || !x || !z) put(x, z);
}
