// What there is on the walls of the terminal (level 6: arch-terminal.js, terminal-rooms.js), wherever once everything has been built there is still some
// wall between two openings. Ribs and a steel band where it goes all the way up; and between those what a wall like that has: a lit advertisement for nothing, one that has
// gone out, a door that is no more than its outline, a shutter, a row of dead screens.
import { HIGHEST } from './airport-kit.js';

// The rectangle q (u0, v0, u1, v1) of T, h high, along its sides `sides`, seen from inside it. busy: how much of what is at the height of somebody
export function dress(T, r, q, h, sides = ['v0', 'v1', 'u0', 'u1'], busy = 1) {
  for (const side of sides) {
    const P = T.part(q.u0, q.v0, q.u1, q.v1, side), n = P.W;   // (seen from that wall: v = 0 is at its foot)
    const wall = (u) => { if (u < 0 || u >= n || !P.inb(u, 0) || !P.sol(u, -1)) return false; const i = P.i(u, 0); return !P.c.own.has(i) && P.F[i] < P.base + 1.5 && P.C[i] > P.base + h - .1 && !P.dd[i]; };
    for (let u = 0; u < n;) { if (!wall(u)) { u++; continue; } let e = u; while (e < n && wall(e)) e++; if (e - u >= 5) stretch(P, r, h, u, e, busy); u = e; }
  }
}
// u0 to u1 of such a wall
function stretch(P, r, h, u0, u1, busy) {
  const { base } = P, bay = 8, off = ((u1 - u0) % bay) >> 1, high = h === HIGHEST;
  const put = (name, a, n, y, k) => P.piece(name, [a, 0], [a + n - 1, 0], [0, 1], base + y, k, null), free = (a, n) => { for (let k = a; k < a + n; k++) { const i = P.i(k, 0); if (P.F[i] !== base || P.keep[i]) return false; } return true; };
  if (high) for (let u = u0; u < u1; u += bay) put('wallband', u, Math.min(bay, u1 - u), 2.62, .34);
  for (let u = u0 + off; u + bay <= u1 + 1; u += bay) {
    if (high && u > u0) put('rib16', u, 1, 0, HIGHEST);
    const l = Math.min(bay, u1 - u) - 1, a = u + 1, q = r() / busy;
    if (l < 6) continue;
    if (high) { const t = r(); if (t < .34) put(r() < .68 ? 'advert' : 'adout', a, l, 3.5, 4.6); else if (t < .42) put('videowall', a, l, 3.6, 3.3); if (r() < .4) put('louvre', a, l, 10.6, 1.5); }
    if (!free(a, l)) continue;
    if (q < .2) put('flushdoor', a + r.int(0, l - 4), r.int(3, 4), 0, 2.2);
    else if (q < .34) put('shutter', a, l, 0, 2.5);
    else if (q < .56 && h > 3.1) put(r() < .75 ? 'lightbox' : 'boxout', a + (l > 6 ? 1 : 0), r.pick([3, 5]), .7, 1.75);
    else if (q < .6 && h > 3.4) put('flapboard', a, l, -.4, high ? 3.6 : Math.min(h, 3.6));
  }
}
