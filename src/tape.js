// A 625-line, 50-field camera, played back deinterlaced. Keep the viewport's
// shape and the game's refresh rate. Distances along the tape are in samples
// of the active picture, so a change of display resolution doesn't change it.

// The iris reacts to the scene before any of the player's fades. A small
// centre-weighted meter, ping-ponged on the GPU. Limit both the gain and the
// white correction: black rooms should stay dark and tube light should stain.
// Two texels: the first holds white balance, exposure and the focus the lens
// is at (in inverse metres); the second the focus motor's speed and the
// distance the autofocus last settled on.
export const METER = /* glsl */ `
  uniform sampler2D tMap, tLast;
  uniform highp sampler2D tDepth;
  uniform vec4 uView;
  uniform float uDt, uTime, uStir;
  void main() {
    vec3 sum = vec3(0.);
    float weight = 0.;
    for (int j = 0; j < 9; j++) for (int i = 0; i < 13; i++) {
      vec2 uv = (vec2(i,j)+.5) / vec2(13.,9.);
      vec2 d = uv - .5;
      float w = 1. - 1.9 * dot(d,d);
      sum += w * log2(clamp(texture2D(tMap,uv).rgb, .009, 1.5));
      weight += w;
    }
    vec3 avg = sum / weight;
    float level = dot(avg, vec3(.299, .587, .114));
    float stops = clamp((log2(.072) - level) * .43, -.72, .62);
    vec3 balance = clamp((level - avg) * .18, -.19, .21);
    // What the autofocus wants: the middle third of the finder, in inverse
    // metres, leaning toward whatever is nearest in it.
    float mean = 0., near = .08;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      float z = texture2D(tDepth, .5 + vec2(i,j)*vec2(.05,.065)).x;
      float f = clamp((uView.w-z)/uView.z, .08, 2.5);
      float w = 1.5 - .25*length(vec2(i,j));
      mean += f*w/22.6;
      if (abs(i) < 2 && abs(j) < 2) near = max(near, f);
    }
    float aim = mix(mean, near, .35);
    vec4 last = texture2D(tLast, vec2(.25,.5)), motor = texture2D(tLast, vec2(.75,.5));
    if (uDt <= 0.) {
      gl_FragColor = gl_FragCoord.x < 1. ? vec4(balance.rb, stops, aim) : vec4(0., aim, 0., 0.);
      return;
    }
    // Contrast-detect autofocus. It does nothing while the subject stays
    // sharp enough, then drives the lens past it and back. In poor light
    // it cannot tell sharp from soft: it is slow, overshoots more, and
    // hunts back and forth around the mark.
    // Moved about in somebody's hands (uStir) it does much the same.
    float dark = max(1. - smoothstep(-6.5, -3.5, level), .55*uStir);
    float lock = motor.y;
    if (abs(aim - lock) > .1 + .12*lock) lock = aim;
    float bout = pow(max(0., sin(uTime*.29 + 1.3*sin(uTime*.11))), 3.);
    float hunt = dark * (.05 + .25*bout) * sin(uTime*2.9 + 2.*sin(uTime*.83)) + .16*uStir*sin(uTime*8.3);
    float w = mix(10., 3.8, dark), zeta = mix(.42, .22, dark);
    float focus = last.a, speed = motor.x;
    for (int k = 0; k < 4; k++) {
      float h = uDt * .25;
      speed += h * (w*w*(lock + hunt - focus) - 2.*zeta*w*speed);
      focus += h * speed;
    }
    focus = clamp(focus, .04, 3.);
    vec3 meter = vec3(balance.rb, stops);
    vec3 rate = vec3(.74, .74, stops < last.b ? 5. : 1.65);
    meter = mix(last.rgb, meter, 1. - exp(-uDt * rate));
    gl_FragColor = gl_FragCoord.x < 1. ? vec4(meter, focus) : vec4(speed, lock, 0., 0.);
  }`;

// The pickup precedes electronic gain, white balance, black clipping
// and tape bandwidth limits. Approximate photon and readout variance
// in linear light. Alternate rows are read out one field apart.
export const PICKUP = /* glsl */ `
  vec3 random3(vec3 p) {
    p = fract(p * vec3(.1031,.1030,.0973));
    p += dot(p,p.yxz + 33.33);
    return fract((p.xxy+p.yxx)*p.zyx);
  }
  vec3 pickup(vec3 light) {
    vec2 sampleAt = floor(gl_FragCoord.xy);
    float field = mod(uField - mod(sampleAt.y + uField, 2.), 4096.);
    vec3 address = vec3(sampleAt,field);
    // Shared luminance response plus separate colour channel errors.
    vec3 n = (random3(address) + random3(address.zxy + 71.) - 1.) * 2.45;
    n = .64*n + .69*dot(n,vec3(.299,.587,.114));
    vec3 deviation = sqrt(max(light,0.) * .000089 + .0000014);
    float row = random3(vec3(11.,sampleAt.y,field)).r - .5;
    return light + (deviation*n + row*.00046) * (uNoise/.033);
  }`;

// Low-pass the brightness and colour separately, before playback. A worn
// tape in long play: about 200 lines of luma, a smear of colour, and a deck
// whose peaking leaves a rim and a faint echo on hard edges. On top of that
// the faults of an old tape: noise in streaks along the lines, colour
// blotches, oxide dropouts, head switching at the bottom, a field that
// jumps a line, the tracking slipping (a band of torn lines that drifts
// through the picture, uTrack: centre, strength, height) and, paused, the
// bar of noise a still frame stands under. In a chase the camcorder is run
// with and knocked about and loses lock (post.js `breaks`): uWear makes the
// whole tape worse (0 to 1), and uBreak is what has broken right now: x the
// lines tearing sideways (in samples), y the signal lost to snow, z the
// colour gone.
export const RECORD = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tSignal;
  uniform float uField, uJump, uWear;
  uniform vec3 uTrack;
  uniform vec3 uBreak;

  float hash(vec2 p) {
    vec3 p3 = fract(p.xyx * vec3(.1031,.1030,.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y) - .5;
  }
  void main() {
    vec2 size = vec2(textureSize(tSignal,0));
    vec2 px = 1. / size, dx = vec2(px.x, 0.);
    vec2 pos = floor(gl_FragCoord.xy);
    float line = pos.y + uJump;
    float seed = mod(uField, 4096.);
    // The drum changes heads near the bottom of the picture: a few lines
    // there pull hard sideways and fill with noise. The rest has small
    // timing errors correlated over several lines, and a curl at the top.
    float rnd = hash(vec2(line,seed)) - .5;
    float weave = noise(vec2(line*.077, seed*.51)) * (1. + 1.6*uWear);
    float head = 10. + 4. * noise(vec2(31., seed*.1)) + mod(seed,2.) + 9.*uWear*hash(vec2(seed, 2.));
    float seam = 1. - smoothstep(.2, 1.6, abs(line - head));
    float skew = exp(-.06 * (size.y - line)) * noise(vec2(17.,seed*.073)) * (1. + 2.*uWear);
    // (and the whole picture sways along its lines, slowly, as the tape stretches)
    float sway = 1.3*sin(line*.021 + seed*.23) * noise(vec2(5., seed*.05)) * (1. + 2.*uWear);
    float shift = .6*rnd + 2.2*weave + 3.4*skew + .6*noise(vec2(11.,seed*.17)) + sway;
    float bottom = 1. - smoothstep(head-1.,head+.5,line);
    shift += bottom * (10. + 9.*rnd + 14.*weave) * (1. + (head - line) / head);
    // Tracking: inside the band the lines tear, each its own way.
    float band = uTrack.y * exp(-pow((line - uTrack.x*size.y) / uTrack.z, 2.));
    float tear = noise(vec2(line*.21, seed*.9));
    shift += band * (26.*tear + 14.*rnd + 6.*sin(line*.13 + seed));
    // Horizontal lock lost: the whole picture tears sideways in slabs and
    // bends, every line a little its own way, a new pattern every field.
    if (uBreak.x != 0.) {
      float slab = hash(vec2(floor(line / (6. + 30.*hash(vec2(seed, 5.)))), seed)) - .5;
      shift += uBreak.x * (1.4*slab + .8*noise(vec2(line*.045, seed*.9)) + .35*rnd + .5*sin(line*.017 + seed));
    }
    vec2 uv = (vec2(pos.x, line) + .5) * px + dx * shift;

    vec4 centre = texture2D(tSignal, uv);
    float nearPair = texture2D(tSignal,uv-1.8*dx).x + texture2D(tSignal,uv+1.8*dx).x;
    float midPair = texture2D(tSignal,uv-3.5*dx).x + texture2D(tSignal,uv+3.5*dx).x;
    float farPair = texture2D(tSignal,uv-5.2*dx).x + texture2D(tSignal,uv+5.2*dx).x;
    float y = .3*centre.x + .2*nearPair + .15*midPair;
    float edge = y - .5*farPair;
    y += .42 * edge + .07 * (y - texture2D(tSignal, uv - 7.*dx).x);
    // a faint echo a few samples late
    y = mix(y, texture2D(tSignal, uv - 9.*dx).x, .06);

    // Chroma lags the leading edge and bleeds along the line. Sample
    // between rows as well: PAL decoding averages neighbouring lines.
    vec2 c = vec2(0.);
    vec2 cp = uv - dx * (6. + 2.6 * weave) + vec2(0., .5*px.y);
    for (int i = -6; i <= 6; i++) {
      float x = float(i);
      c += (7. - abs(x)) * texture2D(tSignal, cp + dx * (3.7*x)).yz;
    }
    c *= .84 / 49.;
    // Phase error in the colour carrier rotates the recorded chroma.
    // Empty signal stays empty. Cross-colour needs actual fine detail.
    float error = .05 * weave + .015*rnd;
    c += error * vec2(-c.y,c.x);
    float phase = 1.89 * pos.x + 3.14159 * (line + seed);
    c += .045 * edge * vec2(sin(phase),cos(phase));
    // Colour noise comes in blotches smeared along the line.
    c += .036 * (1. + uWear) * vec2(noise(vec2(pos.x*.045, line*.6 + seed*13.)), noise(vec2(pos.x*.045 + 71., line*.6 + seed*7.)));

    // Luma noise from the tape runs in short streaks along each line,
    // worst in the dark (the deck's noise is after the camera's gain).
    float streak = noise(vec2(pos.x*.11, line*1.7 + seed*31.)) + .6*(hash(pos + vec2(seed, seed*3.)) - .5);
    y += streak * mix(.095, .045, smoothstep(.05, .5, y)) * (1. + 1.2*uWear);
    // The level pumps a little, field to field; the worn tape is lighter
    // and darker in slow bands; and the deck's earth hums, a soft dark
    // bar rolling up the picture.
    y *= 1. + (.02 + .07*uWear) * noise(vec2(seed*.37, 3.)) + .05 * (1. + uWear) * noise(vec2(line*.012, seed*.015));
    y *= 1. - .045 * smoothstep(.55, 1., sin(6.283 * (line/size.y + seed*.0034)));

    // A speck of missing oxide takes out a run of one line.
    // Split the odds: the float hash rarely resolves the last .00005.
    float fault = step(.985 - .03*uWear, hash(vec2(seed+937.,line+17.)))
                * step(.99 - .05*band - .05*uWear, hash(vec2(line+41.,seed+65.)));
    float start = hash(vec2(line+291.,seed));
    float tail = (vUv.x-start) * size.x;
    float loss = fault * step(0.,tail) * exp(-max(0.,tail)*(.02 + .05*hash(vec2(line, seed+3.))));
    float snow = hash(pos + vec2(seed, seed*3.)) - .5;
    float torn = clamp(band * (.5 + .9*abs(tear)), 0., 1.);
    y = mix(y, .5 + snow + .25*streak, max(.75 * loss, max(seam * .4, torn * .65)));
    c *= 1. - max(loss, max(seam * .6, torn));
    // Nothing reaching the heads: snow, a few lines still holding a ghost
    // of the picture.
    float lost = clamp(uBreak.y * (1.2 - .7*hash(vec2(floor(line*.5), seed+19.))), 0., 1.);
    float grain = mix(hash(vec2(floor(pos.x*.5), line) + seed*vec2(7.,13.)), hash(vec2(floor(pos.x*.2), line+seed)), .4);
    y = mix(y, .08 + .85*grain*grain + .2*streak, lost);
    c *= 1. - lost;
    // The colour killer: the deck has lost the colour, and shows none.
    c *= 1. - uBreak.z;
    // The edges of the active line: blanking, ragged with the timing.
    float l = pos.x - 2.5 + .3*shift, r = size.x - 3. - pos.x - .3*shift;
    float blank = smoothstep(0., 2.5, l) * smoothstep(0., 2.5, r);
    y = mix(.02, y, blank); c *= blank;

    // Played back, black is never black: lifted, a little blue.
    y = .035 + .95*y;
    c += vec2(.008, -.003) * (1. - smoothstep(.04, .25, y));
    vec3 rgb = y + vec3(1.402*c.y, -.344136*c.x - .714136*c.y, 1.772*c.x);
    gl_FragColor = vec4(clamp(rgb,0.,1.),1.);
  }`;
