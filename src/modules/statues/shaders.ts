import { NOISE_GLSL } from "@/lib/gl";

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
vec3 film(vec3 c){
  c *= 0.9;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
// The exact inverse of film()
vec3 unfilm(vec3 c){
  c = min(pow(c, vec3(2.2)), 0.985);
  vec3 a = 2.51 - 2.43 * c, b = 0.03 - 0.59 * c;
  return (sqrt(b * b + 0.56 * a * c) - b) / (2.0 * a) / 0.9;
}
`;

/** The scan comes in a 0..1 box, the stones of the scene in metres */
export const STONE_VERT = /* glsl */ `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aMat;
uniform mat4 uView, uModel, uSun;
uniform mat3 uTurn;
uniform float uMirror;
out vec3 vWorld; out vec3 vNor; out vec3 vSun; out vec2 vMat;
void main(){
  vec3 w = (uModel * vec4(aPos, 1.0)).xyz;
  vWorld = w; vNor = uTurn * aNor; vMat = aMat;
  vSun = (uSun * vec4(w + normalize(vNor) * 0.018, 1.0)).xyz * 0.5 + 0.5;
  if (uMirror > 0.5) w.y = -w.y;
  gl_Position = uView * vec4(w, 1.0);
}`;

export const STONE_FRAG = /* glsl */ `${HEAD}
in vec3 vWorld; in vec3 vNor; in vec3 vSun; in vec2 vMat;
out vec4 outColor;
uniform vec3 uEye, uKey, uKeyColor, uRim, uRimColor, uFillUp, uFillDown, uMist;
uniform vec2 uFog;
uniform vec3 uBands;
uniform float uMirror, uFlash, uScan;
uniform sampler2D uGrain;
uniform sampler2DShadow uShadow;

float shade(vec3 c){
  float s = 0.0, r = 1.6 / float(textureSize(uShadow, 0).x);
  float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
  for (int i = 0; i < 10; i++) {
    float t = a + float(i) * 2.4;
    s += texture(uShadow, vec3(c.xy + vec2(cos(t), sin(t)) * r * sqrt(float(i) + 0.5), c.z - 0.0012));
  }
  return s / 10.0;
}
float gloss(vec3 n, vec3 l, vec3 v, float p){ return pow(max(dot(n, normalize(l + v)), 0.0), p); }

void main(){
  if (uMirror > 0.5 && vWorld.y < 0.0) discard;
  vec3 eye = uEye;
  if (uMirror > 0.5) eye.y = -eye.y;
  vec3 V = normalize(eye - vWorld);
  float far = distance(eye, vWorld);
  vec3 n = normalize(vNor);
  vec3 g = cross(dFdx(vWorld), dFdy(vWorld));
  if (dot(g, V) < 0.0) g = -g;
  if (uScan < 0.5 && dot(n, g) < 0.0) n = -n;

  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 at = vWorld * (uScan > 0.5 ? 0.42 : 0.2);
  vec4 broad = texture(uGrain, at.zy) * w.x + texture(uGrain, at.xz) * w.y + texture(uGrain, at.xy) * w.z;
  vec3 near = vWorld * 1.7;
  vec4 fine = texture(uGrain, near.zy) * w.x + texture(uGrain, near.xz) * w.y + texture(uGrain, near.xy) * w.z;

  // Marble with dirt in the hollows and a polish on the parts that hands touch
  float ao = uScan > 0.5 ? vMat.y : 0.8;
  vec3 base = mix(vec3(0.66, 0.58, 0.48), vec3(0.90, 0.85, 0.77), smoothstep(0.32, 0.64, broad.r));
  base = mix(base, base * vec3(0.72, 0.66, 0.60), smoothstep(0.50, 0.40, broad.a) * 0.5);
  base *= 0.88 + 0.22 * fine.g;
  float grime = smoothstep(0.75, 0.15, ao + (fine.r - 0.5) * 0.35);
  base = mix(base, base * vec3(0.40, 0.33, 0.27), grime * 0.8);
  float shine = 0.35 * (1.0 - grime) * (0.6 + 0.8 * broad.g);
  if (uScan < 0.5 && vMat.x > 4.5) { base = mix(vec3(0.008, 0.016, 0.012), vec3(0.045, 0.066, 0.040), smoothstep(0.34, 0.68, fine.g)); shine = 0.0; }

  float bump = fine.r * 0.0040 + fine.b * 0.0012;
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  float hx = dFdx(bump), hy = dFdy(bump);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  n = normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2) * smoothstep(9.0, 2.0, far) + n * 1e-9);

  float k = dot(n, uKey);
  float lit = shade(vSun);
  // Light seeps a little into marble: the edge of the shadow is warm and soft
  vec3 soak = vec3(smoothstep(-0.30, 1.0, k), smoothstep(-0.14, 1.0, k), smoothstep(-0.06, 1.0, k));
  vec3 light = uKeyColor * mix(soak * 0.16 * ao, soak, lit);
  light += mix(uFillDown, uFillUp, n.y * 0.5 + 0.5) * ao * ao * 1.5;
  float edge = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  float back = max(dot(n, uRim), 0.0);
  float open = mix(0.25, 1.0, ao);
  light += uRimColor * back * (0.35 + 1.5 * edge) * open * (0.75 + 0.7 * uBands.y);
  vec3 bolt = vec3(0.75, 0.85, 1.15) * uFlash;
  light += bolt * (max(dot(n, normalize(vec3(-0.5, 0.6, 0.5))), 0.0) * 3.2 + 0.22) * open;

  vec3 col = base * light;
  col += uKeyColor * shine * lit * (gloss(n, uKey, V, 46.0) * 0.55 + gloss(n, uKey, V, 9.0) * 0.07);
  col += uRimColor * shine * gloss(n, uRim, V, 22.0) * open * 0.6;

  float haze = 1.0 - exp(-max(0.0, far - 7.0) * uFog.y * 0.42);
  col = mix(col, uMist * (1.0 + uFlash * 1.5), haze);
  outColor = vec4(film(col), 1.0);
}`;

export const SHADOW_FRAG = `${HEAD}void main(){}`;

const SCREEN_RAY = /* glsl */ `
uniform vec2 uRes;
uniform vec3 uEye;
uniform mat3 uAxes;     // right, up, forward
uniform float uFocal;
uniform vec2 uShift;
vec3 ray(vec2 uv){
  vec2 p = ((uv * 2.0 - 1.0) - uShift) * 0.5 * vec2(uRes.x / uRes.y, 1.0);
  return normalize(uAxes * vec3(p, uFocal));
}
`;

export const STAGE_SKY_FRAG = /* glsl */ `${HEAD}
out vec4 outColor;
uniform float uTime, uMirror, uDisc, uFlash, uWater, uStorm;
uniform vec3 uStrike;   // from the camera to the hand the lightning strikes
uniform vec3 uTop, uMiddle, uLow, uLamp, uGlow, uCloudLit, uCloudDark, uBands;
uniform vec4 uClouds;   // cirrus, cumulus, cirrostratus, cirrocumulus
${SCREEN_RAY}
${NOISE_GLSL}
float billow(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 6; i++) { s += a * abs(vnoise(p) * 2.0 - 1.0); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 5.3; a *= 0.5; }
  return s;
}
void main(){
  vec3 rd = ray(gl_FragCoord.xy / uRes);
  if (uMirror > 0.5) rd.y = -rd.y;
  float e = rd.y;
  float az = atan(rd.x, rd.z);
  vec3 c = mix(uMiddle, uTop, smoothstep(0.05, 0.62, e));
  c = mix(uLow, c, smoothstep(-0.04, 0.26, e));
  float m = max(dot(rd, uLamp), 0.0);
  float ang = acos(min(m, 1.0));
  c += uGlow * (pow(m, 5.0) * 0.22 + pow(m, 40.0) * 0.40);

  // Stars and the moon
  if (uDisc > 0.75) {
    vec2 g = vec2(az, e) * 46.0, id = floor(g);
    float s = hash(id);
    float twinkle = 0.6 + 0.4 * sin(uTime * (1.0 + 3.0 * hash(id + 7.0)) + s * 40.0);
    c += vec3(0.8, 0.9, 1.0) * step(0.93, s) * smoothstep(0.10, 0.0, length(fract(g) - 0.25 - 0.5 * hash2(id))) * twinkle * smoothstep(0.08, 0.4, e);
    vec3 mr = normalize(cross(vec3(0.0, 1.0, 0.0), uLamp)), mu = cross(uLamp, mr);
    vec2 mp = vec2(dot(rd, mr), dot(rd, mu)) / 0.105;
    float disc = smoothstep(1.0, 0.965, length(mp));
    float seas = fbm(mp * 1.7 + 4.0) * 0.7 + fbm(mp * 5.0) * 0.3;
    c = mix(c, vec3(1.25, 1.28, 1.22) * (0.45 + 0.75 * smoothstep(0.28, 0.62, seas)) * (0.8 + 0.2 * sqrt(max(0.0, 1.0 - dot(mp, mp)))), disc);
  } else if (uDisc > 0.25) {
    c += vec3(3.2, 1.9, 1.0) * smoothstep(0.058, 0.050, ang);
  }

  vec2 q = rd.xz / max(0.06, e + 0.10);
  float up = smoothstep(0.02, 0.20, e);
  if (uClouds.x > 0.0) {
    // Cirrus: fine strands combed by the wind
    vec2 s = mat2(0.86, -0.5, 0.5, 0.86) * q + vec2(uTime * 0.012, 0.0);
    s.y += 0.5 * fbm(s * 0.55);
    float t = fbm(vec2(s.x * 0.45, s.y * 3.6));
    float hair = vnoise(vec2(s.x * 1.6, s.y * 26.0 + uBands.z * 2.0 * sin(s.x * 5.0 + uTime * 3.0)));
    float a = smoothstep(0.40, 0.74, t + (hair - 0.5) * 0.20) * smoothstep(0.28, 0.60, fbm(s * 0.42 + 9.0)) * up;
    c = mix(c, mix(uCloudDark, uCloudLit, 0.35 + 0.65 * pow(m, 2.0)), a * (0.75 + 0.25 * uBands.z));
  }
  if (uClouds.w > 0.0) {
    // Cirrocumulus: small puffs painted from below by the sun
    vec2 s = q * vec2(1.3, 1.9) + vec2(uTime * 0.01, 0.0);
    s += 0.35 * vec2(vnoise(s * 0.8), vnoise(s * 0.8 + 5.0));
    float a = billow(s * 0.9), b = billow(s * 0.9 + vec2(0.0, 0.16));
    float field = smoothstep(0.30, 0.58, fbm(s * 0.36 + 2.0));
    float cov = smoothstep(0.20, 0.42, a + field * 0.12) * field * up;
    c = mix(c, mix(uCloudDark, uCloudLit * (1.0 + 0.6 * pow(m, 3.0)), clamp(0.5 + (a - b) * 2.6, 0.0, 1.0)), cov * 0.9);
  }
  if (uClouds.y > 0.0) {
    // Cumulus: storm towers piled on each other
    float turn = uTime * 0.010;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      vec2 p = vec2(az * (1.5 + k * 0.6) + turn * (1.0 + k) + k * 7.1, e * (1.9 + k * 0.5));
      float h = 1.55 - k * 0.55 + 0.7 * (vnoise(vec2(p.x * 1.3, k * 3.0)) - 0.5) + uBands.x * 0.15;
      float b = billow(p * 0.95 + vec2(0.0, -uTime * 0.012)), b2 = billow(p * 0.95 + vec2(-0.10, -0.14 - uTime * 0.012));
      float a = smoothstep(0.0, 0.34, h - p.y - 0.75 + b * 1.4);
      float l = clamp(0.36 + (b - b2) * 2.0, 0.0, 1.0);
      vec3 body = mix(uCloudDark, uCloudLit, l * l * (0.16 + 1.1 * pow(m, 3.0)));
      body += vec3(0.24, 0.30, 0.46) * uFlash * (0.15 + l * l * 1.6) * (1.0 - k * 0.25);
      c = mix(c, body, a * 0.94);
    }
  }
  if (uClouds.z > 0.0) {
    // Cirrostratus: a halo around the moon
    float f = fbm(vec2(az * 2.2 + uTime * 0.01, e * 5.0 + az));
    float threads = fbm(vec2(az * 3.0 + e * 4.0, e * 17.0 - uTime * 0.02));
    float a = smoothstep(0.30, 0.68, f * 0.6 + threads * 0.4);
    c = mix(c, mix(uCloudDark, uCloudLit, 0.2 + 0.9 * pow(m, 7.0)), a * 0.45);
    c += uGlow * (smoothstep(0.016, 0.0, abs(ang - 0.36)) * 0.20 + smoothstep(0.16, 0.0, max(0.0, ang - 0.36)) * step(0.36, ang) * 0.07) * (0.55 + 0.7 * threads + uBands.y + uBands.z);
  }
  if (uStorm > 0.0 && uFlash > 0.02) {
    // The lightning strikes the raised hand of Zeus: a broken line and its glow
    float seed = floor(uTime * 0.7);
    vec3 hand = normalize(uStrike);
    #define BOLT(v) (0.26 * fbm(vec2((v) * 7.0, seed)) + 0.07 * vnoise(vec2((v) * 34.0, seed + 9.0)))
    float x = atan(hand.x, hand.z) + BOLT(e) - BOLT(hand.y);
    float d = abs(az - x);
    float on = smoothstep(hand.y - 0.015, hand.y + 0.01, e) * smoothstep(0.95, 0.60, e);
    c += vec3(0.8, 0.9, 1.25) * uFlash * on * (0.0032 / (d + 0.0010) + 0.05 / (d + 0.12));
  }

  if (e < 0.03 && uWater < 0.01) {
    // Sea of clouds
    vec2 g = rd.xz / max(0.03, 0.07 - e) * 0.42 + vec2(uTime * 0.02, uTime * 0.008);
    float a = fbm(g), b = fbm(g + 0.24 * normalize(uLamp.xz + 1e-4));
    vec3 s = mix(uCloudDark, uCloudLit, clamp(0.34 + (a - b) * 3.2 + (a - 0.45) * 0.8, 0.0, 1.0));
    s += vec3(0.16, 0.20, 0.30) * uFlash * a;
    c = mix(c, mix(s, uLow, 0.35 * smoothstep(-0.25, 0.0, e)), smoothstep(0.03, -0.03, e + (a - 0.45) * 0.05));
  }
  outColor = vec4(film(c), 1.0);
}`;

export const SEA_VERT = /* glsl */ `${HEAD}
uniform mat4 uView;
out vec3 vWorld;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vWorld = vec3((c.x - 0.5) * 260.0, 0.0, -20.0 + c.y * 150.0);
  gl_Position = uView * vec4(vWorld, 1.0);
}`;

export const SEA_FRAG = /* glsl */ `${HEAD}
in vec3 vWorld;
out vec4 outColor;
uniform sampler2D uReflection, uGrain;
uniform vec2 uRes, uFoot;
uniform vec3 uEye, uKey, uKeyColor, uLamp, uGlow, uMist, uBands, uMiddle;
uniform vec2 uFog;
uniform float uTime, uWater;
float swell(vec2 p){
  float a = texture(uGrain, p * 0.055 + vec2(uTime * 0.008, uTime * 0.004)).r;
  float b = texture(uGrain, p * vec2(0.13, 0.17) - vec2(uTime * 0.007, uTime * 0.014)).r;
  float c = texture(uGrain, p * 0.41 + vec2(uTime * 0.02, -uTime * 0.016)).g;
  return a * 0.55 + b * 0.32 + c * 0.13;
}
void main(){
  vec2 p = vWorld.xz;
  float far = distance(uEye, vWorld);
  float e = 0.06 + far * 0.006;
  float h = swell(p);
  vec2 slope = vec2(swell(p + vec2(e, 0.0)) - h, swell(p + vec2(0.0, e)) - h) / e;
  // Sound spreads in rings from the foot of the statue
  float r = length(p / max(uFoot, 0.2));
  slope += normalize(p + 1e-4) * cos(r * 7.0 - uTime * 5.0) * uBands.x * 0.10 * exp(-r * 0.5);
  float amp = (0.10 + 0.42 * uWater + 0.5 * uBands.y) * mix(1.0, 0.25, smoothstep(10.0, 60.0, far));
  vec3 n = normalize(vec3(-slope.x * amp, 1.0, -slope.y * amp));
  vec3 V = normalize(uEye - vWorld);
  vec2 uv = gl_FragCoord.xy / uRes + vec2(n.x * 0.28, n.z * 0.42) * smoothstep(0.5, 5.0, far);
  vec3 mir = unfilm(texture(uReflection, clamp(uv, 0.002, 0.998)).rgb);
  float fres = 0.05 + 0.95 * pow(1.0 - max(dot(n, V), 0.0), 4.0);
  vec3 deep = uMiddle * vec3(0.16, 0.24, 0.27) + 0.004;
  vec3 col = mix(deep, mir, clamp(fres + 0.10, 0.0, 1.0));
  vec3 H = normalize(uLamp + V);
  col += uGlow * pow(max(dot(n, H), 0.0), 260.0) * 5.0;
  // Foam at the shore
  float lace = texture(uGrain, p * 0.75 + slope * 0.03 + vec2(0.0, uTime * 0.01)).a * 0.5 + texture(uGrain, p * 1.9 - uTime * 0.01).r * 0.7;
  float ring = smoothstep(1.75, 0.95, r + (h - 0.5) * 2.2 - uBands.x * 0.35);
  float foam = smoothstep(0.62, 0.92, lace * 0.72 + ring * 0.48) * ring * uWater;
  foam += smoothstep(0.80, 0.98, lace) * smoothstep(0.52, 0.66, h) * 0.35 * uWater;
  col = mix(col, uKeyColor * 0.24 + 0.16, clamp(foam, 0.0, 0.9));
  col = mix(col, uMist, 1.0 - exp(-max(0.0, far - 7.0) * (0.012 + uFog.y * 0.10)));
  outColor = vec4(film(col), 1.0);
}`;

/** Light shafts, creeping mist, glow and the darkening that makes room for text */
export const STAGE_FINISH_FRAG = /* glsl */ `${HEAD}
out vec4 outColor;
uniform sampler2D uColor, uDepth, uGrain;
uniform float uNear, uFar, uTime, uRays, uFlash, uTextSide, uFloor;
uniform vec3 uLamp, uGlow, uMist, uBands;
uniform vec3 uLampAt;    // its place on screen, z: is it visible
uniform vec2 uFog;
${SCREEN_RAY}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 col = unfilm(texture(uColor, uv).rgb);
  float raw = texture(uDepth, uv).r;
  float z = 2.0 * uNear * uFar / (uFar + uNear - (raw * 2.0 - 1.0) * (uFar - uNear));
  vec3 rd = ray(uv);
  float dist = raw > 0.99999 ? 60.0 : z / max(0.05, dot(rd, uAxes[2]));
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

  // Low mist: a few samples along the ray
  float reach = min(dist, 26.0), fog = 0.0, crest = 0.0, fogSum = 0.0;
  for (int i = 0; i < 7; i++) {
    float t = reach * (float(i) + jitter) / 7.0;
    vec3 p = uEye + rd * t;
    float d = smoothstep(uFog.x, 0.0, p.y);
    if (d > 0.0) {
      float n = texture(uGrain, p.xz * 0.045 + vec2(uTime * 0.006, uTime * 0.003)).r * 0.65 + texture(uGrain, p.xz * 0.12 - uTime * 0.005 + p.y * 0.1).r * 0.35;
      crest += d * n; fogSum += d;
      fog += d * smoothstep(0.30, 0.68, n + uBands.x * 0.10) * smoothstep(0.3, 3.0, t);
    }
  }
  // The crests of the mist catch light, its hollows stay dark
  float tone = crest > 0.0 ? smoothstep(0.34, 0.66, crest / max(1e-3, fogSum)) : 0.5;
  fog = 1.0 - exp(-fog * reach / 7.0 * uFog.y * 1.5);
  if (uFloor < 0.5 && rd.y < -0.001) {
    // Surface of the cloud sea: whatever goes below it fades softly
    vec2 at = uEye.xz + rd.xz * (uEye.y / -rd.y);
    float wave = texture(uGrain, at * 0.11 + uTime * 0.004).r * 0.7 + texture(uGrain, at * 0.31 - uTime * 0.006).r * 0.3;
    // Depth is measured vertically, even for rays at a grazing angle
    float below = (wave - 0.10) * 0.8 - (uEye.y + rd.y * dist);
    fog = max(fog, 1.0 - exp(-max(0.0, below) * 6.0));
    tone = mix(tone, smoothstep(0.36, 0.62, wave), 0.7);
  }
  float toward = pow(max(dot(rd, uLamp), 0.0), 4.0);
  col = mix(col, uMist * (0.35 + 1.1 * tone + 0.9 * toward) + uGlow * toward * 0.12 + vec3(0.07, 0.09, 0.14) * uFlash * (0.4 + tone), fog * 0.92);

  // Shafts from the light source; the statue cuts them
  if (uLampAt.z > 0.5) {
    vec2 step1 = (uLampAt.xy - uv) / 26.0 * 0.92;
    vec2 at = uv + step1 * jitter;
    float sum = 0.0, w = 1.0, all = 0.0;
    for (int i = 0; i < 26; i++) {
      vec2 s = clamp(at, 0.001, 0.999);
      sum += w * step(0.99999, texture(uDepth, s).r);
      all += w; w *= 0.965; at += step1;
    }
    float d = distance(uv * vec2(uRes.x / uRes.y, 1.0), uLampAt.xy * vec2(uRes.x / uRes.y, 1.0));
    col += uGlow * uRays * (sum / all) * exp(-d * 1.9) * (0.32 + 0.35 * uBands.y);
  }

  // Bloom of the bright areas
  vec3 bloom = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = jitter * 6.283 + float(i) * 2.39996, r = 0.030 * sqrt((float(i) + 0.5) / 12.0);
    vec3 s = unfilm(texture(uColor, uv + vec2(cos(a) * uRes.y / uRes.x, sin(a)) * r).rgb);
    bloom += max(s - 0.75, 0.0);
  }
  col += min(bloom / 12.0, 1.2) * 0.22;

  // The side with the text gets darker
  float dark = uTextSide == 0.0 ? smoothstep(0.52, 0.30, uv.y) * 1.28 : smoothstep(0.62, 0.0, uTextSide < 0.0 ? uv.x : 1.0 - uv.x);
  if (uTextSide == 0.0) col = mix(col, col / (1.0 + col * 7.0), min(dark, 1.0)); // Keep the glitter on the water from swallowing the text
  col *= 1.0 - 0.66 * min(dark, 1.15);
  col = film(col);
  // Film curve: deep shadows, warm highlights
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.55);
  outColor = vec4(col, 1.0);
}`;
