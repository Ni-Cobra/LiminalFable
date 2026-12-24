// Floor-standing objects are part of the layout. Their rectangular plinths stay in the
// collision and lighting fields. The mesher replaces them with their detailed assemblies.
// a,b are the first and last covered cells, front is a unit vector pointing into the room.
export function piece(c, name, a, b, front, y, h, floor) {
  const x = Math.min(a[0], b[0]), z = Math.min(a[1], b[1]);
  const w = Math.abs(b[0] - a[0]) + 1, d = Math.abs(b[1] - a[1]) + 1;
  c.props.push({ name, x: x + c.gx0, z: z + c.gz0, w, d, yaw: Math.atan2(front[0], front[1]), y, h, floor });
}

// The records department. Banks of filing cabinets under a low ribbed ceiling, all
// facing the same end. Sometimes there is a gap and a solitary terminal in its place.
export const records = {
  H: r => r.pick([3.2, 3.6, 4.2]),
  gen(c, r) {
    const across = r() < .5, A = across ? c.D : c.W, D = across ? c.W : c.D;
    const at = (u, v) => across ? [v, u] : [u, v];
    const spacing = r.int(7, 10), length = r.int(3, 5) * 2;
    const front = across ? [1, 0] : [0, 1];
    for (let v = 5; v + 5 < D; v += spacing) {
      for (let u = 2; u < A; u++) c.C[c.i(...at(u, v))] -= .35;
      for (let u = 4; u + length < A - 3; u += length + 4) {
        const a = at(u, v), b = at(u + length - 1, v + 1);
        c.light(...at(u + 1, v + 3), across ? 1 : 4, across ? 4 : 1, { E: .78 });
        if (r() < .18 || c.anyKeep(a[0] - 1, a[1] - 1, b[0] + 2, b[1] + 2)) continue;
        const desk = r() < .14;
        const end = desk ? at(u + 3, v + 1) : b;
        const h = desk ? .8 : r.pick([1.36, 1.98, 1.98]);
        piece(c, desk ? 'desk' : 'files', a, end, front, c.base, h, c.pal.floor);
        for (let z = a[1]; z <= end[1]; z++) for (let x = a[0]; x <= end[0]; x++) c.F[c.i(x, z)] += h;
      }
    }
  },
};

// Keep a flat two-cell bypass around every piece. Only the back edge may abut a wall,
// and only if it continues past BOTH ends. Don't stand in a light or beside a door.
export function officeFurniture(c, r) {
  const { W, D, base, zd } = c;
  if (!['maze', 'offices', 'pillars', 'arcade', 'halfwalls'].includes(zd.arch)) return;
  // (a wall that stops at the chest will do to stand things against)
  const backs = (x, z) => c.sol(x, z) || (zd.arch === 'halfwalls' && c.inb(x, z) && Math.abs(c.F[c.i(x, z)] - base - 1.05) < .06);
  const avoid = new Uint8Array(W * D);
  for (const l of c.pending) for (let z = l.z; z < l.z + l.d; z++)
    for (let x = l.x; x < l.x + l.w; x++) if (c.inb(x, z)) avoid[c.i(x, z)] = 1;
  const limit = c.props.length + (zd.arch === 'offices' ? 16 : zd.arch === 'pillars' ? 4 : 9) * zd.bw * zd.bh;
  for (let tries = 0; tries < W * D && c.props.length < limit; tries++) {
    const [dx, dz] = r.pick([[0, 1], [1, 0], [0, -1], [-1, 0]]);
    const x0 = r.int(3, W - 4), z0 = r.int(3, D - 4);
    const at = (u, v) => [x0 + dz * u + dx * v, z0 - dx * u + dz * v];
    const wall = backs(...at(0, -1));
    if (!wall && (tries < W * D / 2 || r() < .88)) continue;
    const [name, w, d, h] = r.pick([['desk', 4, 2, .8], ['files', 2, 1, 1.36], ['chair', 2, 2, .91],
      ['cartons', 2, 1, .84], ['copier', 2, 2, 1.16], ['files', 4, 1, 1.98], ['sofa', 4, 2, .45]]);
    let ok = true;
    for (let u = -2; u < w + 2 && ok; u++) for (let v = wall ? -1 : -2; v < d + 2; v++) {
      const [x, z] = at(u, v), i = c.i(x, z);
      const inside = u >= 0 && u < w && v >= 0 && v < d;
      if (!c.inb(x, z) || (wall && v === -1 ? !backs(x, z) :
          Math.abs(c.F[i] - base) > .01 || c.C[i] < base + 2.19 || c.keep[i] || c.dd[i] ||
          (inside && (avoid[i] || (zd.isStart && Math.hypot(x - 24, z - 24) < 6))))) { ok = false; break; }
    }
    if (!ok) continue;
    piece(c, name, at(0, 0), at(w - 1, d - 1), [dx, dz], base, h, c.fm[c.i(x0, z0)]);
    for (let u = 0; u < w; u++) for (let v = 0; v < d; v++) c.F[c.i(...at(u, v))] = base + h;
  }
}
