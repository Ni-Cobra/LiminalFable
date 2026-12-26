// The last thing done to a district of the airport: what stands about in it is put down one piece at a time, each clear of the last, but three or four of them
// may still shut in a square metre of floor between them that somebody could jump into and not walk out of. Here such pockets are looked for, with the
// same body as everywhere (genlib.js `stances`), and one piece round each is taken away again. Pure.
import { stances, newStances, sameSpaces, STOREYS, BODY, STEP_UP, JUMP_UP, LEDGE_UP } from './genlib.js';
import { GIVES } from './props.js';

// what may be taken away: furniture, and nothing the place is built of
const LOOSE = new Set([...Object.keys(GIVES), 'gateseats', 'podium', 'checkdesk', 'bench', 'vending', 'trolleys', 'planter', 'dolly', 'shelf', 'control', 'table', 'desk', 'files', 'lockers', 'chairs', 'counter', 'basin', 'cubicle', 'ticketmachine', 'ticketbooth', 'cabinet', 'pump', 'airwrap', 'airmats', 'airscale', 'airpost', 'airbench', 'airfount', 'rack', 'cartons', 'chair']);
const STRAIGHT = [1, 2].flatMap((n) => [[n, 0], [-n, 0], [0, n], [0, -n]]), ANY = [...STRAIGHT, [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function tidy(c) {
  let taken = 0;
  for (let go = 0; go < 6; go++) { const n = once(c); taken += n; if (!n) break; }
  return taken;
}
function once(c) {
  const { W, D } = c, cells = { ci: 0, cell(x, z) { this.ci = x + z * W; return c; } }, S = newStances(), N = W * D * STOREYS, count = new Uint8Array(W * D), y = new Float32Array(N), head = new Float32Array(N), at = new Uint16Array(N), back = new Uint8Array(N), q = [];
  let first = -1, best = 1e9;
  for (let z = 0; z < D - 1; z++) for (let x = 0; x < W - 1; x++) {
    const i = x + z * W, n = count[i] = stances(S, cells, x, z);
    for (let k = 0; k < n; k++) { const a = i * STOREYS + k; y[a] = S.stand[k]; head[a] = S.head[k]; at[a] = S.at[k]; }
  }
  // (from a doorway: the first there is)
  for (const p of c.ports) { const x = p.side === 0 ? 0 : p.side === 1 ? W - 2 : p.a, z = p.side === 2 ? 0 : p.side === 3 ? D - 2 : p.a; for (let t = 0; t < p.w - 1; t++) { const i = (p.side < 2 ? x + (z + t) * W : x + t + z * W), f = p.level ?? c.base; for (let k = 0; k < count[i]; k++) if (Math.abs(y[i * STOREYS + k] - f) < best) { best = Math.abs(y[i * STOREYS + k] - f); first = i * STOREYS + k; } } if (best < .01) break; }
  if (first < 0) return 0;
  // everywhere there is a way to it from: up what can be stepped on or jumped onto, over what is a cell wide, down anything (as test/gen.test.mjs has it)
  const each = (a, moves, f) => { const i = (a / STOREYS) | 0, x = i % W, z = (i / W) | 0; for (const [dx, dz] of moves) { const u = x + dx, v = z + dz; if (u < 0 || v < 0 || u >= W - 1 || v >= D - 1) continue; const j = u + v * W, far = Math.abs(dx) + Math.abs(dz) > 1; for (let k = 0; k < count[j]; k++) { const b = j * STOREYS + k; if (far ? head[b] > y[a] && head[a] > y[b] : sameSpaces(at[a], at[b], dx, dz)) f(b, far ? STEP_UP : JUMP_UP); } } };
  back[first] = 1; q.push(first);
  while (q.length) { const a = q.pop(); each(a, STRAIGHT, (b, up) => { if (!back[b] && y[a] <= y[b] + up + .001 && head[b] >= y[a] + BODY - .001) { back[b] = 1; q.push(b); } }); }
  // ... and the places there is none from, but one into
  const shut = [];
  for (let i = 0; i < W * D; i++) for (let k = 0; k < count[i]; k++) { const a = i * STOREYS + k; if (back[a] === 1) each(a, ANY, (b, up) => { if (!back[b] && y[b] <= y[a] + up) { back[b] = 2; shut.push(b); } }); }
  // ... and on top of a piece low enough to get up onto with their hands (getup.js), any place there is none from, however they got there: the way up
  // may be over something too thin to stand on, which is not followed here
  for (const p of c.props) {
    if (p.floor == null || !LOOSE.has(p.name) || p.h > LEDGE_UP + .02) continue;
    const u0 = p.x - c.gx0, v0 = p.z - c.gz0;
    for (let v = Math.max(0, v0 - 1); v < Math.min(D, v0 + p.d); v++) for (let u = Math.max(0, u0 - 1); u < Math.min(W, u0 + p.w); u++)
      for (let k = 0; k < count[u + v * W]; k++) { const b = (u + v * W) * STOREYS + k; if (!back[b] && Math.abs(y[b] - p.y - p.h) < .01) { back[b] = 2; shut.push(b); } }
  }
  if (!shut.length) return 0;
  const gone = new Set();
  for (const b of shut) {
    const i = (b / STOREYS) | 0, x = c.gx0 + i % W, z = c.gz0 + ((i / W) | 0); let pick = null;
    for (const p of c.props) if (p.floor != null && LOOSE.has(p.name) && p.x < x + 3 && p.x + p.w > x - 1 && p.z < z + 3 && p.z + p.d > z - 1 && Math.abs(p.y - y[b]) < 1.2 && (!pick || gone.has(p) || p.w * p.d < pick.w * pick.d)) { pick = p; if (gone.has(p)) break; }
    if (!pick || gone.has(pick)) continue;
    gone.add(pick);
    for (let v = pick.z - c.gz0; v < pick.z - c.gz0 + pick.d; v++) for (let u = pick.x - c.gx0; u < pick.x - c.gx0 + pick.w; u++) for (const s of [c, ...(c.decks || [])]) { const j = u + v * W; if (Math.abs(s.F[j] - pick.y - pick.h) < .01) { s.F[j] = pick.y; s.fm[j] = pick.floor; } }
  }
  c.props = c.props.filter((p) => !gone.has(p));
  return gone.size;
}
