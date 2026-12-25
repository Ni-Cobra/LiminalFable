// What there is over and round the airport (level 6) without being there: a roof, and the night outside. Both are GLSL for the world's own
// shader (materials.js), which asks for them on two layers: the ceiling of the halls (SKY), a flat lid 16 m up, and their glass (NIGHT).
// Neither draws the surface it is on. They follow the eye's ray on through it, to where things would be if they had been built: trusses
// under a roof 34 m up, aircraft on an apron 60 m and more away. So all of it shifts against the walls as somebody walks, each part by how far off it is,
// and has the right size. It costs some arithmetic a pixel, no geometry, no texture, no light. (It must be highp: it is all distances.)
export const AIRPORT = /* glsl */ `
float bar(float v, float every, float wide, float aa){   // 1 on a bar that wide in the middle of every so many metres
  float d = abs(fract(v / every) - .5) * every;
  return (1. - smoothstep(wide - aa, wide + aa, d)) * min(1., wide / max(aa, .001));
}
vec2 up(vec3 o, vec3 d, float h){ return o.xz + d.xz * ((h - o.y) / max(d.y, .012)); }
// the roof, looking from o along d (haze: what it goes to, far away)
vec3 roof(vec3 o, vec3 d, vec3 haze, vec4 panic){
  float far = (34. - o.y) / max(d.y, .012), clearness = exp(-far * far * .00002);
  vec2 p = up(o, d, 34.); float lit = power(vec3(p.x, uOutAir.x + .5, p.y));
  if (panic.x > 0.) lit *= mix(1., mix(.22, 1., smoothstep(panic.w - .06, panic.w + .06, vn(p * .05 + panic.yz))), panic.x);
  if (clearness < .01) return haze * mix(.25, 1., lit);
  // (how wide a pixel is up there: no derivatives, which jump where a pattern does)
  float aa = far * .0011 / max(.12, d.y);
  // the skin: long folded panels, strips of black glass between some of them, and the lamps, in rows without end
  float fold = abs(fract(p.y / 6.) - .5) * 2.;
  vec3 col = vec3(.40, .42, .435) * (.55 + .5 * fold) * (.95 + .1 * h21(floor(p / vec2(12., 6.)) * .31));
  col = mix(col, vec3(.016, .022, .034), bar(p.y + 12., 24., 1.5, aa) * (1. - bar(p.x, 3., .07, aa)));
  float row = abs(fract(p.y / 12.) - .5) * 12., along = abs(fract(p.x / 12.) - .5) * 12.;
  float lamp = (1. - smoothstep(.42 - aa, .42 + aa, row)) * (1. - smoothstep(4.3 - aa, 4.5 + aa, along)) * min(1., .42 / aa) * step(.06, h21(floor(p / 12.) * .37 + 2.));
  col += vec3(.5, .52, .53) * exp(-row * .75) * (1. - smoothstep(3.5, 6., along)) * .8;
  col = mix(col, vec3(2.7, 2.8, 2.8), lamp);
  // under it the steel: two layers of it, some metres apart, and the diagonals between them
  vec2 q = up(o, d, 30.5);
  float s = max(bar(q.x, 12., .16, aa), bar(q.y, 12., .16, aa)), web = abs(fract(q.y / 3.) - .5) * 3. - (fract(q.x / 12.) - .5) * 12. - .75;
  s = max(s, bar(q.x, 12., 1.1, aa) * (1. - smoothstep(.09, .09 + aa * 1.5, abs(web))) * min(1., .09 / aa));
  col = mix(col, vec3(.30, .315, .325) * (.7 + .3 * lit), s * .9);
  vec2 r = up(o, d, 27.);
  col = mix(col, vec3(.36, .375, .385) * (.7 + .3 * lit), max(max(bar(r.x + 1.1, 12., .2, aa), bar(r.x - 1.1, 12., .2, aa)), bar(r.y, 36., .34, aa)));
  return mix(haze * mix(.25, 1., lit), col * mix(.12, 1., lit), clearness);
}
uniform float uGone;   // how many of the aircraft have left, 0..1: some more every time somebody has been underground (main.js)
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }
// An aircraft seen from the side: q in metres from under the middle of it, on the ground. a: how much of the pixel is it
vec3 craft(vec2 q, float id, float aa, out float a){
  float x = q.x, y = q.y - 4.1, back = clamp((x - 6.) / 13., 0., 1.);
  float nose = clamp((-x - 13.5) / 4.8, 0., 1.), rad = 1.95 * (1. - .78 * back * sqrt(back)) * sqrt(max(0., 1. - nose * nose)), mid = .95 * back * sqrt(back);
  float body = max(abs(y - mid) - rad, abs(x) - 18.8);
  // (its fin, a wing coming at you, an engine under it, what it stands on)
  float fin = max(max(-(x - 12.2 - .62 * (y - 1.2)), x - 17.4 - .3 * (y - 1.2)), max(1. - y, y - 7.2));
  float wing = seg(vec2(x, y), vec2(-2.6, -1.), vec2(4.6, -.55)) - .27, eng = length(vec2((x + 2.2) * .55, y + 1.75)) - .88;
  float gear = min(min(max(abs(x + 14.) - .16, abs(y + 3.) - 1.2), max(abs(x - 1.8) - .3, abs(y + 3.) - 1.2)), min(length(vec2(x + 14., y + 3.65)), length(vec2(x - 1.8, y + 3.6))) - .48);
  a = 1. - smoothstep(-aa, aa, min(min(min(body, fin), min(wing, eng)), gear));
  if (a <= 0.) return vec3(0.);
  float h = h21(vec2(id, 7.)), w = step(abs(y - .45), .17) * step(-14.6, x) * step(x, 11.) * step(abs(fract(x) - .5), .27);
  vec3 c = vec3(.62, .64, .66) * (.34 + .66 * smoothstep(-2., 1.6, y - mid));
  c = mix(c, h < .4 ? vec3(.16, .24, .42) : h < .7 ? vec3(.42, .13, .1) : vec3(.12, .3, .27), step(fin, 0.) * step(.7, y));
  if (body > 0.) c = mix(c, vec3(.1, .105, .11), step(gear, 0.));
  c = mix(c, vec3(.3), step(wing, 0.) * .5);
  c = mix(c, vec3(.045), max(step(length(vec2((x + 3.4) * .8, y + 1.75)), .62), step(max(abs(x + 17.1) - .55, abs(y - .75) - .24), 0.)));
  return mix(c, h21(vec2(id, 3.)) < .55 ? vec3(1.5, 1.2, .75) : vec3(.05), w * (1. - smoothstep(.12, .5, aa)));
}
// what is outside the glass, from w on it along d; n: the way out, u: the way along the wall
vec3 night(vec3 w, vec3 d, vec3 n, vec3 u, float t){
  float go = max(dot(d, n), .02), h = d.y / length(d.xz);
  vec3 col = mix(vec3(.105, .075, .055), vec3(.012, .017, .032), smoothstep(-.01, .22, h));   // (a town somewhere behind it all)
  // what is on the horizon: sheds and trees
  if (h > .75) return col;   // (nothing out there is as high as that; and what is on the horizon ends far lower: most of the glass is only sky)
  if (h < .06) { vec3 q = w + d * (420. / go); float x = dot(q, u), shed = floor(x / 61.), roofs = -6. + 9. * step(.45, h21(vec2(shed, 1.))) * h21(vec2(shed, 2.)) + 5. * vn(vec2(x * .05, 3.));
  if (q.y < roofs) { col = vec3(.014, .017, .022); vec2 g = vec2(x, q.y) / vec2(3.4, 2.6); if (h21(floor(g) * .37 + 5.) > .93) col += vec3(.75, .55, .28) * step(.25, fract(g.x)) * step(.4, fract(g.y)); } }
  // the ground: concrete under floodlights, a painted line, blue lamps along the taxiway
  if (d.y < 0.) {
    float s = (w.y + 6.) / -d.y; vec3 g = w + d * s; float side = dot(g, u), out_ = dot(g - w, n), pools = .5 + .5 * cos(side * .0849 + 3.14) * cos(out_ * .05);
    vec3 c = vec3(.155, .16, .165) * (.24 + .9 * pools * pools) * (.85 + .3 * vn(g.xz * .3)) * (1. - .3 * bar(side, 7.5, .05, .002 * s + .01));
    c = mix(c, vec3(.42, .31, .06), .6 - .6 * smoothstep(.12, .12 + .006 * s, abs(out_ - 38. - 3. * sin(side * .02))));
    vec2 b = vec2((fract(side / 15.) - .5) * 15., (out_ - 86.) * .5); c += vec3(.1, .22, 1.3) * exp(-dot(b, b) / (.05 + .00004 * s * s)) * min(1., 60. / s);
    col = mix(col, c, exp(-s * s * .0000055));
  }
  // the aircraft, in three ranks, and masts of floodlights between those of the first two. Nothing moves
  for (int k = 2; k >= 0; k--) {
    float off = k == 0 ? 58. : k == 1 ? 118. : 235., every = k == 0 ? 74. : k == 1 ? 58. : 50.; vec3 p = w + d * (off / go);
    float v = dot(p, u) / every + float(k) * .37, id = floor(v) + 100. * float(k), y = p.y + 6., f = fract(v);
    if (y < 0. || y > 26.) continue;
    float aa = .0011 * off / go + .012, seed = h21(vec2(id, 11.));
    if (k < 2) {
      float mast = min(f, 1. - f) * every, g = length(vec2(mast, (y - 21.5) * 1.6));
      col = mix(col, vec3(.05), (1. - smoothstep(.13, .13 + aa, mast)) * step(y, 21.));
      col += vec3(1., .86, .62) * (1.6 * (1. - smoothstep(.9, 1. + aa, g)) + .22 * exp(-g * .55));
    }
    if (seed < .3 + .7 * uGone) continue;
    float a; vec2 e = vec2((f - .5) * every * (seed < .65 ? 1. : -1.), y);
    if (abs(e.x) > 21.) continue;
    vec3 c = craft(e, id, aa, a); col = mix(col, c * (k == 0 ? .62 : k == 1 ? .5 : .34), a);
    // (and on the back of one, now and then, a red lamp that still turns)
    if (seed > .8) { float r2 = length(e - vec2(1., 6.3)); col += vec3(1.5, .1, .05) * pow(max(0., sin(t * 2.6 + id)), 14.) * (exp(-r2 * r2 * 5.) + .12 * exp(-r2 * .7)); }
  }
  return col;
}
// the glass itself: what is outside, the frame it is in, and the roof behind you in it. light: that of the hall, where the frame stands
vec3 pane(vec3 w, vec3 V, vec3 N, vec3 light, vec3 haze, vec4 panic, float t){
  vec3 u = abs(N.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), R = reflect(-V, N); float x = dot(w, u), nv = max(.03, dot(N, V)), aa = .0011 * distance(w, cameraPosition) / nv + .001, f = pow(1. - nv, 4.);
  vec3 col = night(w, -V, -N, u, t);
  if (R.y > .01) col += roof(w, R, haze, panic) * (.03 + .5 * f); else col += light * vec3(.05, .052, .054) * (.35 + 2.2 * f);
  float frame = max(max(bar(x + 1., 2., .035, aa), bar(x + 4., 8., .13, aa)), max(bar(w.y + 1.45, 2.9, .04, aa), 1. - smoothstep(.2 - aa, .2 + aa, w.y)));
  return mix(col, light * vec3(.3, .315, .325) + .004, frame);
}
`;
