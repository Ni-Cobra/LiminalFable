// The last thing done to what stands in a zone: the props that have been modelled anew (crafted.js) are fewer than were put there. Better, and rarer. Pure.
import { hash } from './rng.js';

// how many of each are taken away again (0..1). A prop that is rebuilt gets a line here (docs/models.md)
export const FEWER = { desk: .34, files: .34, chair: .34, watercooler: .34, bench: .34, treadmill: .34, lounger: .3, lifering: .34, trolley: .34, table: .34, mealtable: .3, counter: .2, retail: .3, bookcase: .3, shelf: .3, rack: .34, wardrobe: .34, shopbaskets: .34, casestack: .25, dressform: .34 };
// the offices' (and what of theirs stands elsewhere too)
Object.assign(FEWER, { cartons: .34, archive: .34, copier: .34, copieropen: .34, sofa: .34, partitions: .34, whiteboard: .34, posttrolley: .34, tilestack: .34, ladder: .34, paintpots: .34, bucket: .34, deadplant: .34, coatstand: .34, binders: .34, sheet: .34, socket: .34, picture: .34 });
// the sports centre's
Object.assign(FEWER, { press: .34, legpress: .34, squat: .34, cable: .34, pulldown: .34, bike: .34, dumbbells: .34, gymstack: .34, gymrack: .34, lockers: .2, shower: .25, gymbin: .34, gymext: .34, gymhose: .34, gymstretcher: .34, gymcouch: .2, vault: .34, gymhorse: .34, box: .34, mats: .34, beam: .34, hurdle: .2, cart: .34, gymscrub: .34 });

export function thinOut(c, seed) {
  c.props = c.props.filter((p) => {
    const k = Object.hasOwn(FEWER, p.name) ? FEWER[p.name] : 0;
    if (!k || hash(seed, p.x, p.z, Math.round(p.y * 10)) / 4294967296 >= k) return true;
    if (p.floor != null) takeOut(c, p);
    return false;
  });
}
// the cells a piece of furniture stood on are floor again
export function takeOut(c, p) {
  for (let v = p.z - c.gz0; v < p.z - c.gz0 + p.d; v++) for (let u = p.x - c.gx0; u < p.x - c.gx0 + p.w; u++) for (const s of [c, ...(c.decks || [])]) { const j = u + v * c.W; if (Math.abs(s.F[j] - p.y - p.h) < .01) { s.F[j] = p.y; s.fm[j] = p.floor; } }
}
