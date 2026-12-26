// What the deck makes of a tape that has ended (post.js `deck`, ending.js `picture`): it writes a signal as the camcorder's last stage does (luma and
// two of colour), which then goes through the same tape as everything (tape.js `RECORD`): the noise, the torn lines, the bottom of the picture
// where the heads change over.
export const DECK = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tLast, tKept;
  uniform vec4 uTile;   // (which of the pictures that were kept: its corner, its size)
  uniform float uT, uLast, uKept, uBlue, uRoll, uSnow, uGone, uBars;
  float hash(vec2 p) { vec3 p3 = fract(p.xyx * vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec3 signal(vec3 c) { float y = dot(c, vec3(.299,.587,.114)); return vec3(y, (c.br - y) * vec2(.564334,.713267)); }
  void main() {
    vec2 uv = vUv;
    float field = floor(uT * 50.), line = floor(gl_FragCoord.y);
    // the picture rolls: it goes by upwards, a black bar between one frame and the next
    float at = uv.y + uRoll, seam = step(.001, abs(uRoll)) * step(fract(at), .045);
    uv.y = fract(at);
    vec3 s = vec3(.02, 0., 0.);
    if (uLast > .5) s = texture2D(tLast, uv).xyz;
    if (uKept > .5) {
      // (backwards, at many times the speed: the lines of one picture lie between those of the next)
      vec2 q = clamp(uv + vec2((hash(vec2(floor(line / 9.), field)) - .5) * .02, 0.), .004, .996);
      s = signal(texture2D(tKept, uTile.xy + q * uTile.zw).rgb);
      s.x += .05 * step(.5, fract(line * .5 + field * .5));
    }
    if (uBlue > .5) {
      // the deck's blue: a shade lighter in a band that goes slowly up, and the whole of it not quite still
      float y = uv.y + .004 * sin(uT * 2.1) + .02 * sin(uT * .31);
      vec3 c = vec3(.055, .085, .56) * (.9 + .12 * y + .09 * smoothstep(.16, 0., abs(fract(y * .9 - uT * .085) - .5)) + .02 * sin(y * 900. + uT * 40.));
      // dirt on the heads and the tape: thin lines that come and go, a speck
      float tick = floor(uT * 11.), row = floor(line / 2.), r = hash(vec2(row, tick));
      if (r > .992) { float a = hash(vec2(tick, row)), len = .04 + .5 * hash(vec2(row + 3., tick)); c += (r > .996 ? .4 : -.07) * step(a, vUv.x) * step(vUv.x, a + len) * smoothstep(a + len, a, vUv.x); }
      c += .6 * step(.99965, hash(floor(gl_FragCoord.xy / vec2(5., 2.)) + field * vec2(3.1, 7.7)));
      s = signal(c);
    }
    // nothing on the tape: snow, coarser along the lines than across, and bars of it going through
    float grain = mix(hash(vec2(floor(gl_FragCoord.x * .5), line) + field * vec2(7.,13.)), hash(vec2(floor(gl_FragCoord.x * .17), line + field)), .42);
    float bar = smoothstep(.2, .02, abs(fract(vUv.y * 1.7 - uT * .9) - .5)) + .7 * smoothstep(.09, .01, abs(fract(vUv.y * 3.1 + uT * .37) - .5));
    float snow = clamp(uSnow + uBars * bar * .55, 0., 1.);
    float white = .06 + .78 * grain * grain + .16 * uBars * bar * grain;
    s = mix(s, vec3(white, 0., 0.), snow);
    s *= 1. - seam;
    s = mix(s, vec3(white, 0., 0.), uGone);
    gl_FragColor = vec4(s, 1.);
  }`;
