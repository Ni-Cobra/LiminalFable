// What there is over the airport (level 6) without being there: its roof. It is GLSL for the world's own shader (materials.js), which asks for it on the
// layer SKY, the ceiling of everything that has no other: a flat lid 16 m up. It does not draw the surface it is on, but follows the eye's ray on
// through it, to where things would be if they had been built: trusses under a roof 34 m up. So all of it shifts against the walls as
// somebody walks, each part by how far off it is, has the right size, and goes on over every wall that stops short of it. It costs some arithmetic a pixel,
// no geometry, no texture, no light. How bright it is hangs on one number, `uRoof`. (It must be highp: it is all distances.)
export const AIRPORT = /* glsl */ `
float bar(float v, float every, float wide, float aa){   // 1 on a bar that wide in the middle of every so many metres
  float d = abs(fract(v / every) - .5) * every;
  return (1. - smoothstep(wide - aa, wide + aa, d)) * min(1., wide / max(aa, .001));
}
vec2 up(vec3 o, vec3 d, float h){ return o.xz + d.xz * ((h - o.y) / max(d.y, .012)); }
uniform float uRoof;   // how much light there is in it, all of it at once: 1, or less while the building is dark
// the roof, looking from o along d (haze: what it goes to, far away)
vec3 roof(vec3 o, vec3 d, vec3 haze, vec4 panic){
  float far = (34. - o.y) / max(d.y, .012), clearness = exp(-far * far * .00002);
  vec2 p = up(o, d, 34.); float lit = uRoof * power(vec3(p.x, uOutAir.x + .5, p.y));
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
`;
