// Water on the front element. Distances are in half-resolution PAL
// picture samples, +y up. The post pass reads a single height texture.
import { clamp, unit } from './kinematics.js';
import { hash, makeRng } from './rng.js';

export const WIDTH = 384, HEIGHT = 288;
const STEP = 1/60, CAP = 420, TRAILS = 960;

// Smooth cap on the glass. The head of a moving drop bulges at the
// bottom and tapers into the thinner film it leaves behind.
function cap(map, x, y, radius, length, skew, depth, shape = 0, channel = 0) {
  for (let j = Math.max(0,Math.ceil(y-length)); j <= Math.min(HEIGHT-1,y+length); j++) {
    const v = (j-y)/length;
    // Uneven contact with the glass pins one side of the water higher
    // than the other. The contour follows the drop as it slides.
    const bulge = shape ? .19*Math.sin(shape+5*v)+.08*Math.sin(11*v-shape) : 0;
    const width = radius*(1-.32*v+bulge);
    const centre = x+skew*v+radius*bulge*v;
    const x0 = Math.max(0,Math.ceil(centre-width)), x1 = Math.min(WIDTH-1,centre+width);
    for (let i = x0; i <= x1; i++) {
      const u = (i-centre)/width, h = 1-u*u-v*v;
      if (h <= 0) continue;
      const k = 2*(j*WIDTH+i)+channel;
      map[k] = Math.max(map[k],depth*h*h);
    }
  }
}

export class LensWater {
  constructor(salt) {
    this.rand = makeRng(hash(619,salt));
    this.seed = 0;
    this.drops = [];
    this.trails = [];
    this.reset();
  }

  reset() {
    this.remaining = this.sheet = this.mist = this.runoff = this.drip = this.time = this.next = 0;
    this.jolt = 0;
    this.drops.length = this.trails.length = 0;
  }

  bead(x, y, r, lifetime = Infinity) {
    if (this.drops.length >= CAP) return;
    const random = this.rand;
    // Fine spray evaporates first. Some larger beads stay pinned for
    // a few more seconds even after the surrounding glass clears.
    const life = Math.min(lifetime, 2.4 + 3.2*random() + 2.4*unit(r/6));
    this.remaining = Math.max(this.remaining,life);
    this.drops.push({ x, y, r, life, vx: 0, vy: 0, bend: random()-.5, travel: 0,
      shape: random()*6.28, skew: random()-.5, aspect: .85+.85*random(),
      pin: 4.3+random()*3.4, delay: random()**2*(r > 9 ? .55 : 2.2) });
  }

  emerge(climb = false) {
    if (!climb) {
      this.reset();
      this.seed = this.rand()*80;
    }
    // A heave over the lip throws fresh water onto glass that may
    // still be wet. Preserve the paths already running down it.
    this.sheet = Math.max(this.sheet,climb ? .62 : 1);
    this.mist = 1;
    this.runoff = (climb ? 1.65 : 2.6) + .5*this.rand();
    this.drain = WIDTH*this.rand();
    const count = this.rand.int(climb ? 145 : 270,climb ? 175 : 310);
    const large = Math.round(count*(.085+.04*this.rand()));
    for (let i = 0; i < count; i++) {
      const r = i < large ? 7+6*this.rand() : 1.25+5.6*this.rand()**3;
      this.bead(WIDTH*this.rand(), HEIGHT*(i < large ? .35+.65*this.rand() : this.rand()), r);
    }
  }

  spray(power, side) {
    const r = this.rand, x = WIDTH*(.5+side*(.18+.23*r()));
    for (let i = 0; i < 14*power; i++) {
      const px = x + (r()-r())*WIDTH*.42;
      this.bead(clamp(px,0,WIDTH),HEIGHT*r()**1.55,1.3+6.6*r()**3);
    }
  }

  advance(dt, p, firstEvent) {
    if (p.under) {
      if (this.remaining) this.reset();
      return;
    }
    for (let i = firstEvent; i < p.events.length; i++) {
      const e = p.events[i];
      if (e.type === 'surface') this.emerge();
      // The glass stops against the tile before the water does. The
      // second tug depends on how securely the operator grips the case.
      if (e.type === 'setDown') this.jolt = 1.7;
      if (e.type === 'pickUp') this.jolt = .6+e.slip;
      if (e.type === 'splash' && e.v > 4) this.spray(unit(e.v/10),0);
      if (e.type === 'stroke' && this.rand() < e.v*.68) this.spray(.63*e.v,e.left ? -1 : 1);
      if (e.type === 'climb') {
        if (p.climb?.dry) this.emerge(true);
        else this.spray(1,0);
      }
    }
    if (!this.remaining) return;
    this.time += dt;
    while (this.time + 1e-10 >= STEP) {
      this.time -= STEP;
      const body = p.body, r = body.rotation;
      const pose = body.rest && body.caseAngles();
      const pitch = pose ? pose.x : r.x.x, roll = pose ? pose.z : r.z.x;
      // Project gravity onto the tilted glass. A quick swing can free
      // a stubborn drop. Turning the head can't shake a parked recorder.
      const tilt = Math.cos(pitch), moving = 1-(body.rest?.hold || 0);
      const gx = -Math.sin(roll)*tilt + moving*clamp(r.y.v*.045,-.45,.45);
      const gy = -Math.cos(roll)*tilt - moving*clamp(r.x.v*.05,-.45,.45) - this.jolt;
      this.jolt *= .65;
      this.step(gx,gy);
    }
  }

  step(gx,gy) {
    this.sheet = Math.max(0,this.sheet-STEP*.84);
    this.mist = Math.max(0,this.mist-STEP/6);
    this.remaining = Math.max(0,this.remaining-STEP);
    // The rim feeds the glass in uneven bursts after it clears the pool.
    if (this.runoff > 0) {
      this.runoff -= STEP;
      if ((this.drip -= STEP) <= 0) {
        // Water gathers at a few spots on the rim. Successive drops
        // often follow a wet path until that pocket runs dry.
        if (this.rand() < .47) this.drain = WIDTH*this.rand();
        this.bead(this.drain+12*(this.rand()-.5),HEIGHT+3,7+5*this.rand());
        this.drip = .09+.24*this.rand();
      }
    }
    const drops = this.drops, gravity = Math.hypot(gx,gy);
    for (const t of this.trails) t.life -= STEP;
    for (const d of drops) {
      if ((d.life -= STEP) <= 0 || (d.delay -= STEP) > 0) continue;
      // A bead stays pinned until its weight overcomes surface tension.
      // Once moving, it takes less force to keep it going.
      const speed = Math.hypot(d.vx,d.vy);
      const excess = d.r*d.r*gravity - d.pin*d.pin*(speed > 4 ? .63 : 1);
      if (excess <= 0 && speed < .1) continue;
      const flow = clamp(excess*1.47,0,230);
      d.bend += (this.rand()-.5)*.34 - d.bend*.085;
      d.vx += ((gx+d.bend*.76)*flow-d.vx)*.15;
      d.vy += (gy*flow-d.vy)*.15;
      d.x += d.vx*STEP; d.y += d.vy*STEP;
      if (d.y < -d.r || d.x < -d.r || d.x > WIDTH+d.r) { d.life = 0; continue; }

      // Collect smaller beads along the path. Combine volumes, then
      // lose water to a narrowing trail that stays on the glass.
      for (const b of drops) {
        if (b === d || b.life <= 0 || b.r > d.r) continue;
        const dx = b.x-d.x, dy = b.y-d.y;
        if (dx*dx+dy*dy > (.8*(b.r+d.r))**2) continue;
        const a = d.r**3, v = b.r**3;
        d.x += dx*v/(v+a); d.y += dy*v/(v+a);
        d.r = Math.min(16,Math.cbrt(v+a));
        b.life = 0;
      }
      d.travel += speed*STEP;
      if (speed > 9 && d.travel > d.r*.24) {
        const i = this.next++ % TRAILS;
        const t = this.trails[i] ??= {};
        t.x = d.x; t.y = d.y; t.r = d.r*(.29+this.rand()*.14);
        t.life = 1.25;
        // A thread can pinch off and leave a small bead behind.
        if (this.rand() < .045 && d.y > 0) {
          this.bead(d.x+d.r*d.skew,d.y+d.r*1.3,1.3+this.rand()*1.9,d.life);
        }
        d.r *= 1-.00075*d.travel;
        d.travel = 0;
      }
    }
    for (let i = drops.length-1; i >= 0; i--) {
      if (drops[i].life <= 0) drops.splice(i,1);
    }
    if (!this.remaining) this.reset();
  }

  // Draw only once per rendered frame, irrespective of operator substeps.
  paint(map) {
    map.fill(0);
    for (const t of this.trails) {
      if (t.life <= 0) continue;
      const r = t.r*Math.sqrt(t.life);
      cap(map,t.x,t.y,r,r*1.85,0,r*11);
      // The second channel marks clear tracks through the condensation.
      if (this.mist) cap(map,t.x,t.y,2*r,2.4*r,0,255,0,1);
    }
    for (const d of this.drops) {
      const r = d.r*unit(d.life/2.5), stretch = unit(-d.vy/180);
      cap(map,d.x,d.y+r*stretch*.75,r,r*(d.aspect+stretch*1.1),
        r*d.skew-d.vx*.038,r*15,d.shape);
    }
  }
}
