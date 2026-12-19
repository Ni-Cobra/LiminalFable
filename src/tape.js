// A 625-line, 50-field camera, played back deinterlaced. Keep the viewport's
// shape and the game's refresh rate. Distances along the tape are in samples
// of the active picture, so a change of display resolution doesn't change it.

// The iris reacts to the scene before any of the player's fades. A small
// centre-weighted meter, ping-ponged on the GPU. Limit both the gain and the
// white correction: black rooms should stay dark and tube light should stain.
export const METER = /* glsl */ `
  uniform sampler2D tMap, tLast;
  uniform highp sampler2D tDepth;
  uniform vec4 uView;
  uniform float uDt;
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
    // Focus in inverse metres, biased to the middle of the finder.
    // It takes the motor longer to find its mark in poor light.
    float focus = 0.;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      float z = texture2D(tDepth, .5 + vec2(i,j)*.045).x;
      focus += clamp((uView.w-z)/uView.z, .08, 2.);
    }
    vec4 goal = vec4(balance.rb, stops, focus / 9.);
    vec4 last = texture2D(tLast, vec2(.5));
    vec4 rate = vec4(.74, .74, stops < last.b ? 5. : 1.65, 2.4 + 4.*smoothstep(-6.,-3.,level));
    gl_FragColor = uDt <= 0. ? goal : mix(last, goal, 1. - exp(-uDt * rate));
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

// Low-pass the brightness and colour separately, before playback. At 4:3
// the horizontal luma response is about 240 TV lines, the colour bandwidth
// a small fraction of that. Peaking in the deck leaves a rim on hard edges.
export const RECORD = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tSignal;
  uniform float uField;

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
    float line = pos.y;
    float seed = mod(uField, 4096.);
    // The drum changes heads near the bottom of the picture. Only a
    // few lines there should pull sideways. The rest has small timing
    // errors correlated over several lines, and an occasional top curl.
    float rnd = hash(vec2(line,seed)) - .5;
    float weave = noise(vec2(line*.077, seed*.51));
    float head = 3.8 + 1.6 * noise(vec2(31., seed*.1)) + mod(seed,2.);
    float seam = 1. - smoothstep(.2, 1.6, abs(line - head));
    float skew = exp(-.073 * (size.y - line)) * noise(vec2(17.,seed*.073));
    float shift = .32*rnd + .65*weave + 2.4*skew + .32*noise(vec2(11.,seed*.17));
    shift += (1. - smoothstep(head-1.,head+.5,line)) * (5. + 5.*rnd + 8.*weave);
    vec2 uv = vUv + dx * shift;

    vec4 centre = texture2D(tSignal, uv);
    float nearPair = texture2D(tSignal,uv-1.25*dx).x + texture2D(tSignal,uv+1.25*dx).x;
    float farPair = texture2D(tSignal,uv-3.1*dx).x + texture2D(tSignal,uv+3.1*dx).x;
    float y = .42*centre.x + .29*nearPair;
    float edge = y - .5*farPair;
    y += .22 * edge + .045 * (y - texture2D(tSignal, uv - 5.*dx).x);

    // Chroma lags the leading edge and bleeds along the line. Sample
    // between rows as well: PAL decoding averages neighbouring lines.
    vec2 c = vec2(0.);
    vec2 cp = uv - dx * (2.1 + 1.6 * weave) + vec2(0., .5*px.y);
    for (int i = -6; i <= 6; i++) {
      float x = float(i);
      c += (7. - abs(x)) * texture2D(tSignal, cp + dx * (2.45*x)).yz;
    }
    c *= .94 / 49.;
    // Phase error in the colour carrier rotates the recorded chroma.
    // Empty signal stays empty. Cross-colour needs actual fine detail.
    float error = .037 * weave + .012*rnd;
    c += error * vec2(-c.y,c.x);
    float phase = 1.89 * pos.x + 3.14159 * (line + seed);
    c += .034 * edge * vec2(sin(phase),cos(phase));

    // A speck of missing oxide takes out a short run of one line.
    // Split the odds: the float hash rarely resolves the last .00005.
    float fault = step(.99, hash(vec2(seed+937.,line+17.)))
                * step(.995, hash(vec2(line+41.,seed+65.)));
    float start = hash(vec2(line+291.,seed));
    float tail = (vUv.x-start) * size.x;
    float loss = fault * step(0.,tail) * exp(-max(0.,tail)*.055);
    float snow = hash(pos + vec2(seed, seed*3.)) - .5;
    y = mix(y, .49 + snow, .72 * loss + seam * .22);
    c *= 1. - max(loss, seam * .5);

    vec3 rgb = y + vec3(1.402*c.y, -.344136*c.x - .714136*c.y, 1.772*c.x);
    gl_FragColor = vec4(clamp(rgb,0.,1.),1.);
  }`;
