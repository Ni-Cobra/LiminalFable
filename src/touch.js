// Touch screens. The deck draws four arrows at the bottom left of the picture (osd.js PAD): hold
// one (or between two, for a diagonal) to walk. Drag anywhere else to look. A tap at the top
// left, where the deck's words go, pauses; a tap on the fast-forward mark at the top right goes on
// to the next level (a drag from there still looks); a tap starts the tape or carries on. You run unless
// you stop, you jump by yourself when the way ahead asks for it (jump.js autoJump), and in deep
// water you swim up while you move (let go and you sink). A wall with holds on it you take hold of by
// walking into it: up is up, down is down, and you hold on for as long as the finger stays on the arrows
// (in the middle of them you hang there); lift it and you let go. All of it ends up as the same wishes
// the keyboard and mouse give: keys for the walker, `look` for the hands.
import { PAD } from './osd.js';
import { wall } from './clock.js';
import { SENSITIVITY } from './aim.js';
import { autoJump } from './jump.js';

const W = 768, H = 576;     // the picture, in tape samples (osd.js)
const TURN = 2.6;           // radians a drag across the whole picture turns the camera
const DEAD = .35;           // the middle of the arrows, as a fraction of PAD.r, where nothing is held

const SLIP = 24;            // px a finger may slide and still be a tap

export class Touch {
  // hooks: { mode() (main.js state.mode), look(dx, dy) (in mouse counts), pause(), tap(),
  // next() (the next level), hasNext() (is there one) }
  constructor(canvas, hooks) {
    this.canvas = canvas; this.hooks = hooks;
    this.on = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
    this.pad = { up: false, down: false, left: false, right: false };
    this.touches = new Map();   // identifier -> { role, x, y, moved }
    this.last = -1e9;
    const opts = { passive: false };
    document.addEventListener('touchstart', (e) => this.start(e), opts);
    document.addEventListener('touchmove', (e) => this.move(e), opts);
    document.addEventListener('touchend', (e) => this.end(e), opts);
    document.addEventListener('touchcancel', (e) => this.end(e), opts);
    // a real mouse takes over again (a tap makes none of its own: its defaults are prevented,
    // except on the end card's button)
    document.addEventListener('mousedown', () => { if (wall() - this.last > 1) { this.on = false; this.release(); } });
  }
  // where a point on the screen falls on the picture, in tape samples (off it, in the black bars, too)
  local(t) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (t.clientX - r.left) / r.width * W, y: (t.clientY - r.top) / r.height * H };
  }
  start(e) {
    this.on = true; this.last = wall();
    if (e.target.closest && e.target.closest('button')) return;   // (the click, and the mouse that comes with it, are made out of this by the browser)
    e.preventDefault();
    const mode = this.hooks.mode();
    for (const t of e.changedTouches) {
      const p = this.local(t);
      let role = 'look';
      if (mode === 'menu' || mode === 'dead' || mode === 'ending') role = 'tap';   // (a tape that has ended takes a tap as the deck does)
      else if (mode !== 'play') role = 'none';
      else if (p.x < 230 && p.y < 120) { role = 'none'; this.hooks.pause(); }
      else if (p.x > W - 200 && p.y < 120 && this.hooks.hasNext()) role = 'next';
      else if (p.x < PAD.x + 2.6 * PAD.r && p.y > PAD.y - 2.6 * PAD.r) role = 'pad';
      if (role === 'pad') { for (const o of this.touches.values()) if (o.role === 'pad') o.role = 'none'; this.steer(p); }
      this.touches.set(t.identifier, { role, x: t.clientX, y: t.clientY, moved: 0 });
    }
  }
  move(e) {
    if (!this.touches.size) return;
    e.preventDefault();
    this.last = wall();
    for (const t of e.changedTouches) {
      const o = this.touches.get(t.identifier);
      if (!o) continue;
      const dx = t.clientX - o.x, dy = t.clientY - o.y;
      o.x = t.clientX; o.y = t.clientY; o.moved += Math.hypot(dx, dy);
      if (o.role === 'next' && o.moved >= SLIP) o.role = 'look';   // a look round that began on the mark
      if (o.role === 'pad') this.steer(this.local(t));
      else if (o.role === 'look' && this.hooks.mode() === 'play') {
        const k = TURN / (SENSITIVITY * Math.max(1, this.canvas.getBoundingClientRect().width));
        this.hooks.look(dx * k, dy * k);
      }
    }
  }
  end(e) {
    this.last = wall();
    // (not a finger on the button of the end card, though another may still lie on the arrows: that would be no click)
    if (![...e.changedTouches].some((t) => this.touches.has(t.identifier))) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const o = this.touches.get(t.identifier);
      if (!o) continue;
      this.touches.delete(t.identifier);
      if (o.role === 'pad') this.steer(null);
      // (on the touch's end: only that lets the page start sound or go full screen)
      if (o.role === 'tap' && o.moved < SLIP && e.type === 'touchend') this.hooks.tap();
      if (o.role === 'next' && e.type === 'touchend') this.hooks.next();
    }
  }
  // which arrows a finger at p (tape samples) holds; null: none
  steer(p) {
    const pad = this.pad;
    pad.up = pad.down = pad.left = pad.right = false;
    if (!p) return;
    const x = (p.x - PAD.x) / PAD.r, y = (p.y - PAD.y) / PAD.r;
    if (Math.hypot(x, y) < DEAD) return;
    // eight ways: a finger within 22.5 degrees of an arrow holds only that one, between two holds both
    const a = Math.atan2(y, x), near = (b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < Math.PI * .375;
    pad.right = near(0); pad.down = near(Math.PI / 2); pad.left = near(Math.PI); pad.up = near(-Math.PI / 2);
  }
  release() {
    this.touches.clear();
    this.steer(null);
  }
  // This frame's wishes: the keyboard's, plus the arrows held, always running, the swim stroke
  // held while you move in deep water, and a jump when the way ahead asks for one (none over a
  // gap where noGap: near a way out).
  input(p, keys, noGap) {
    const k = Object.assign({}, keys), pad = this.pad;
    k.KeyW = k.KeyW || pad.up; k.KeyS = k.KeyS || pad.down; k.KeyA = k.KeyA || pad.left; k.KeyD = k.KeyD || pad.right;
    k.ShiftLeft = true;
    const moving = k.KeyW || k.KeyS || k.KeyA || k.KeyD || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight;
    // (holding on to a wall: a finger anywhere on the arrows, so that sliding it across them is not letting go)
    k.climb = moving; for (const o of this.touches.values()) if (o.role === 'pad') k.climb = true;
    if (p.swimming || p.climb) k.Space = k.Space || moving;
    else if (!k.Space && moving && autoJump(p, true, noGap)) k.jumpPressed = true;
    return k;
  }
}
