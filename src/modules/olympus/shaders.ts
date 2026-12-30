import { NOISE_GLSL } from "@/lib/gl";

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp sampler2DShadow;
`;

const LIGHT = /* glsl */ `
const vec3 SUN = vec3(-0.6865, 0.4429, -0.5758);
const vec3 HAZE = vec3(0.58, 0.38, 0.32);
vec3 film(vec3 c){
  c *= 0.86;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}
`;

/** Source of the stone texture: tileable noise, drawn once. */
export const GRAIN_FRAG = /* glsl */ `${HEAD}
out vec4 outColor;
uniform vec2 uRes;
float h(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float n(vec2 p, float per){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(h(a), h(vec2(b.x, a.y)), f.x), mix(h(vec2(a.x, b.y)), h(b), f.x), f.y);
}
float f(vec2 uv, float per, int oct){
  float a = 0.5, s = 0.0, w = 0.0;
  for (int i = 0; i < oct; i++) { s += a * n(uv * per + float(i) * 17.0, per); w += a; a *= 0.55; per *= 2.0; }
  return s / w;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 warp = vec2(f(uv + 0.31, 5.0, 4), f(uv + 0.77, 5.0, 4)) - 0.5;
  float crack = abs(f(uv + warp * 0.10, 6.0, 5) - 0.5);
  outColor = vec4(f(uv, 4.0, 7), f(uv + 0.5, 20.0, 5), f(uv + 0.2, 90.0, 3), smoothstep(0.0, 0.06, crack));
}`;

export const WORLD_VERT = /* glsl */ `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aMat;
uniform mat4 uView;
uniform mat4 uModel;
uniform mat4 uSun;
uniform float uMirror;
out vec3 vWorld; out vec3 vLocal; out vec3 vNor; out vec3 vSun;
flat out float vMat; out float vTone;
const float WATER = -0.12;
void main(){
  vec3 w = (uModel * vec4(aPos, 1.0)).xyz;
  vWorld = w; vLocal = aPos; vNor = mat3(uModel) * aNor; vMat = aMat.x; vTone = aMat.y;
  vSun = (uSun * vec4(w + normalize(vNor) * 0.035, 1.0)).xyz * 0.5 + 0.5;
  if (uMirror > 0.5) w.y = 2.0 * WATER - w.y;
  gl_Position = uView * vec4(w, 1.0);
}`;

export const SHADOW_FRAG = `${HEAD}void main(){}`;

export const WORLD_FRAG = /* glsl */ `${HEAD}
in vec3 vWorld; in vec3 vLocal; in vec3 vNor; in vec3 vSun;
flat in float vMat; in float vTone;
out vec4 outColor;
uniform vec3 uEye;
uniform float uTime, uDoor, uMirror;
uniform vec3 uBands;
uniform sampler2D uGrain;
uniform sampler2DShadow uShadow;
${LIGHT}
vec4 tri(vec3 p, vec3 w){ return texture(uGrain, p.zy) * w.x + texture(uGrain, p.xz) * w.y + texture(uGrain, p.xy) * w.z; }

float shade(vec3 c, vec3 n){
  float s = 0.0;
  float r = 1.3 / float(textureSize(uShadow, 0).x);
  float a = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
  for (int i = 0; i < 8; i++) {
    float t = a + float(i) * 2.4;
    vec2 o = vec2(cos(t), sin(t)) * r * sqrt(float(i) + 0.5);
    s += texture(uShadow, vec3(c.xy + o, c.z - 0.0009));
  }
  return s / 8.0;
}

void main(){
  if (uMirror > 0.5 && vWorld.y < -0.10) discard;
  vec3 eye = uEye;
  if (uMirror > 0.5) eye.y = -0.24 - eye.y;
  vec3 V = normalize(eye - vWorld);
  vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
  vec3 g = cross(dx, dy);
  if (dot(g, V) < 0.0) g = -g;
  vec3 n = normalize(vNor);
  if (dot(n, g) < 0.0) n = -n;

  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 at = vMat > 0.5 && vMat < 2.5 ? vLocal : vWorld;
  vec4 broad = tri(at * 0.115 + vTone * 0.37, w);
  vec4 fine = tri(at * 0.52 + vTone, w);
  float far = length(eye - vWorld);

  vec3 base; float bump; float gloss = 0.0; float power = 24.0;
  if (vMat < 0.5 || (vMat > 2.5 && vMat < 3.5)) {
    // Weathered marble: tone variation, rain streaks, rust, hairline cracks
    base = mix(vec3(0.62, 0.53, 0.42), vec3(0.88, 0.81, 0.70), smoothstep(0.30, 0.66, broad.r * 0.6 + fine.r * 0.4));
    base *= 0.82 + 0.30 * vTone;
    base *= 0.72 + 0.56 * fine.g;
    float side = 1.0 - abs(n.y);
    float run = texture(uGrain, vec2((vWorld.x + vWorld.z * 0.83) * 0.33, vWorld.y * 0.028)).r;
    base = mix(base, vec3(0.24, 0.20, 0.17), smoothstep(0.52, 0.72, run) * side * 0.66);
    base = mix(base, vec3(0.62, 0.40, 0.22), smoothstep(0.52, 0.70, tri(at * 0.17 + 0.4, w).r) * 0.42);
    base *= mix(0.50, 1.0, smoothstep(0.0, 0.7, broad.a + smoothstep(0.42, 0.60, fine.r)));
    base *= 1.0 - 0.30 * smoothstep(0.60, 0.76, fine.b);
    if (vMat > 2.5) {
      base *= 0.86;
      base = mix(base, vec3(0.17, 0.19, 0.09), smoothstep(0.52, 0.68, tri(at * 0.21, w).r) * 0.50);
    }
    bump = fine.r * 0.030 + fine.g * 0.016 + fine.b * 0.005 + broad.a * 0.010;
    gloss = 0.10; power = 14.0;
  } else if (vMat < 1.5) {
    float ring = texture(uGrain, vec2(at.x * 1.7 + vTone, at.y * 0.10)).g;
    float hair = texture(uGrain, vec2(at.x * 5.1, at.y * 0.23 + vTone)).b;
    base = mix(vec3(0.075, 0.036, 0.022), vec3(0.30, 0.150, 0.075), smoothstep(0.30, 0.72, ring * 0.65 + hair * 0.35));
    base = mix(base, vec3(0.30, 0.25, 0.20), smoothstep(0.55, 0.74, broad.r) * 0.35);
    bump = ring * 0.010 + hair * 0.006;
    gloss = 0.30; power = 30.0;
  } else if (vMat < 2.5) {
    float patina = smoothstep(0.42, 0.64, tri(at * 1.4, w).r);
    base = mix(vec3(0.46, 0.29, 0.12), vec3(0.22, 0.33, 0.27), patina * 0.75);
    bump = fine.g * 0.004;
    gloss = 1.5 * (1.0 - patina * 0.7); power = 40.0;
  } else if (vMat < 4.5) {
    float grass = smoothstep(0.40, 0.58, broad.r + fine.g * 0.25 - 0.08);
    base = mix(vec3(0.40, 0.32, 0.23), mix(vec3(0.13, 0.15, 0.06), vec3(0.33, 0.31, 0.13), fine.b), grass);
    base *= 0.6 + 0.8 * fine.g;
    bump = fine.r * 0.10 + fine.g * 0.05;
  } else {
    float tuft = tri(at * 0.9, w).g;
    base = mix(vec3(0.010, 0.020, 0.012), vec3(0.062, 0.090, 0.042), smoothstep(0.34, 0.68, tuft)) * (0.8 + 0.5 * vTone);
    bump = tuft * 0.10 + fine.b * 0.03;
  }

  // Bump from the screen derivatives of the height (Mikkelsen)
  float hx = dFdx(bump), hy = dFdy(bump);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  vec3 grad = sign(det) * (hx * r1 + hy * r2);
  n = normalize(abs(det) * n - grad * smoothstep(34.0, 6.0, far) * 1.15 + n * 1e-9);

  float sun = max(dot(n, SUN), 0.0);
  sun *= shade(vSun, n);
  float up = n.y * 0.5 + 0.5;
  vec3 light = vec3(1.0, 0.68, 0.40) * 3.0 * sun
    + mix(vec3(0.30, 0.20, 0.16), vec3(0.30, 0.38, 0.52), up) * 0.72
    + vec3(0.95, 0.45, 0.28) * 0.28 * max(n.z, 0.0) * smoothstep(0.0, 4.0, vWorld.z);

  // The two fires before the gate; they flare with low sounds
  float flick = 1.0 + 0.18 * sin(uTime * 11.0) * sin(uTime * 7.3) + uBands.x * 1.6;
  for (int i = 0; i < 2; i++) {
    vec3 l = vec3(i == 0 ? -5.35 : 5.35, 2.5, -2.95) - vWorld;
    float d2 = dot(l, l);
    light += vec3(1.0, 0.42, 0.13) * 1.9 * flick * max(dot(n, l) / sqrt(d2) * 0.8 + 0.2, 0.0) / (0.5 + d2);
  }
  // Light spilling onto the stairs from the opening door
  if (vWorld.z < 0.4 && uDoor > 0.01) {
    float gap = 1.72 * (1.0 - cos(uDoor * 1.32));
    float beam = smoothstep(gap + 0.4 - 0.10 * vWorld.z, gap * 0.5, abs(vWorld.x)) * exp(vWorld.z * 0.16);
    light += vec3(1.0, 0.66, 0.36) * beam * uDoor * (1.1 + uBands.x) * max(0.15, n.y);
  }

  vec3 col = base * light;
  vec3 H = normalize(SUN + V);
  col += vec3(1.0, 0.72, 0.45) * gloss * pow(max(dot(n, H), 0.0), power) * (0.25 + 2.0 * sun);
  col += base * vec3(1.0, 0.75, 0.55) * pow(1.0 - max(dot(n, V), 0.0), 4.0) * 0.35;

  float f = 1.0 - exp(-max(0.0, far - 5.0) * 0.0125);
  float low = exp(-max(0.0, vWorld.y + (vWorld.z < -2.3 ? 1.6 : 0.0)) * 1.3) * smoothstep(6.0, 26.0, far);
  low *= 0.25 + 0.9 * texture(uGrain, vWorld.xz * 0.03 + vec2(uTime * 0.004, 0.0)).r;
  col = mix(col, HAZE, clamp(f + low * 0.6, 0.0, 0.93));
  outColor = vec4(film(col), 1.0);
}`;

const SCREEN_RAY = /* glsl */ `
uniform vec2 uRes;
uniform vec3 uEye;
uniform mat3 uAxes;     // right, up, forward
uniform float uFocal;
vec3 ray(){
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  return normalize(uAxes * vec3(p, uFocal));
}
`;

export const SKY_FRAG = /* glsl */ `${HEAD}
out vec4 outColor;
uniform float uTime, uMirror;
${SCREEN_RAY}
${NOISE_GLSL}
${LIGHT}
float ridge(vec2 p){
  float a = 0.5, s = 0.0, w = 1.0;
  for (int i = 0; i < 6; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    n *= n; s += a * n * w; w = clamp(n * 1.7, 0.0, 1.0);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.52;
  }
  return s;
}
void main(){
  vec3 rd = ray();
  if (uMirror > 0.5) rd.y = -rd.y;
  float e = rd.y;
  vec3 c = mix(vec3(0.98, 0.56, 0.36), vec3(0.17, 0.29, 0.40), smoothstep(-0.02, 0.34, e));
  c = mix(c, vec3(0.045, 0.12, 0.23), smoothstep(0.20, 0.85, e));
  vec2 q = rd.xz / max(0.08, e + 0.16);
  float n = fbm(q * vec2(0.55, 1.25) + vec2(uTime * 0.008, 4.0));
  float l = fbm(q * vec2(0.55, 1.25) + vec2(uTime * 0.008 - 0.10, 4.12));
  float k = smoothstep(0.44, 0.76, n) * smoothstep(0.02, 0.16, e);
  c = mix(c, mix(vec3(0.24, 0.20, 0.30), vec3(0.98, 0.50, 0.33), clamp(0.5 + (n - l) * 5.0, 0.0, 1.0)), k * 0.8);

  if (rd.z > 0.05) {
    float u = rd.x / rd.z, v = rd.y / rd.z;
    for (int i = 0; i < 2; i++) {
      float near = float(i);
      float peak = near < 0.5
        ? 0.11 + 0.25 * exp(-pow((u - 0.10) * 2.1, 2.0)) + 0.14 * exp(-pow((u + 0.62) * 3.2, 2.0)) + 0.11 * exp(-pow((u - 0.85) * 3.0, 2.0))
        : 0.02 + 0.08 * exp(-pow((abs(u) - 0.75) * 2.0, 2.0));
      float h = peak + (ridge(vec2(u * 3.1 + near * 7.0, 1.5)) - 0.42) * (0.20 - near * 0.08);
      if (v > h) continue;
      vec2 g = vec2(u * 5.2 + near * 3.0, v * 6.8 - abs(u) * 1.2);
      float r = ridge(g), r2 = ridge(g + vec2(-0.05, 0.035));
      float lit = clamp(0.46 + (r - r2) * 4.2, 0.0, 1.0);
      float high = smoothstep(h * 0.28, h * 0.80, v);
      vec3 rock = mix(vec3(0.055, 0.060, 0.115), vec3(0.17, 0.125, 0.18), lit);
      vec3 glow = mix(vec3(0.15, 0.060, 0.085), vec3(0.86, 0.27, 0.11), lit);
      glow = mix(glow, vec3(1.10, 0.58, 0.34), smoothstep(0.55, 0.9, lit + (v - h * 0.78) * 3.5) * 0.7);
      vec3 m = mix(rock, glow, high * (1.0 - near * 0.8));
      c = mix(m, vec3(0.50, 0.31, 0.30), clamp(0.10 + 0.62 * smoothstep(0.10, -0.03, v + (fbm(vec2(u * 3.0 + uTime * 0.01, v * 9.0)) - 0.5) * 0.10), 0.0, 1.0));
    }
    // The sea of clouds at the foothills
    float top = 0.015 + 0.05 * (fbm(vec2(u * 2.4 + uTime * 0.006, 2.0)) - 0.4);
    if (v < top + 0.03) {
      vec2 g = vec2(u, -1.0) / max(0.05, 0.20 - v);
      float a = fbm(g * 1.5 + vec2(uTime * 0.02, 0.0)), b = fbm(g * 1.5 + vec2(uTime * 0.02 - 0.22, 0.12));
      vec3 s = mix(vec3(0.17, 0.14, 0.23), vec3(0.95, 0.55, 0.38), clamp(0.46 + (a - b) * 3.4 + (a - 0.45) * 0.7, 0.0, 1.0));
      c = mix(c, s, smoothstep(top + 0.03, top - 0.02, v + (a - 0.45) * 0.05));
    }
  } else c = mix(HAZE, c, smoothstep(-0.02, 0.25, e));
  outColor = vec4(film(c), 1.0);
}`;

/** Cards that face the camera: statue and fire */
export const CARD_VERT = /* glsl */ `${HEAD}
uniform mat4 uView;
uniform vec4 uCard;     // bottom centre point, width
uniform float uTall, uMirror;
out vec2 vUv; out vec3 vWorld;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vUv = c;
  vec3 w = uCard.xyz + vec3((c.x - 0.5) * uCard.w, c.y * uTall, 0.0);
  vWorld = w;
  if (uMirror > 0.5) w.y = -0.24 - w.y;
  gl_Position = uView * vec4(w, 1.0);
}`;

export const STATUE_FRAG = /* glsl */ `${HEAD}
in vec2 vUv; in vec3 vWorld;
out vec4 outColor;
uniform sampler2D uStatue;
uniform vec3 uEye;
${LIGHT}
void main(){
  vec4 t = texture(uStatue, vec2(vUv.x, 1.0 - vUv.y));
  if (t.a < 0.02) discard;
  vec3 c = pow(t.rgb, vec3(2.0)) * vec3(1.75, 1.30, 0.95) * 1.5;
  c *= 0.60 + 0.60 * smoothstep(1.0, 0.1, vUv.x);
  c *= 0.72 + 0.28 * smoothstep(0.0, 0.12, vUv.y);
  float f = 1.0 - exp(-max(0.0, distance(uEye, vWorld) - 5.0) * 0.0125);
  outColor = vec4(film(mix(c, HAZE, f)), 1.0) * t.a;
}`;

export const FIRE_FRAG = /* glsl */ `${HEAD}
in vec2 vUv;
out vec4 outColor;
uniform float uTime, uSeed;
uniform vec3 uBands;
${NOISE_GLSL}
void main(){
  vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
  float sway = (vnoise(vec2(p.y * 2.4 - uTime * 1.9, uSeed)) - 0.5) * p.y * 0.9;
  float n = fbm(vec2((p.x + sway) * 1.9 + uSeed, p.y * 2.3 - uTime * 1.7));
  float tall = 0.52 + 0.42 * uBands.x + 0.10 * vnoise(vec2(uTime * 2.6, uSeed));
  float width = 0.50 * pow(max(0.0, 1.0 - p.y / tall), 0.6) * smoothstep(-0.05, 0.16, p.y);
  float f = smoothstep(0.0, 0.30, width - abs(p.x + sway) + (n - 0.5) * 0.62) * step(0.001, width);
  vec3 c = mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.52, 0.10), smoothstep(0.1, 0.6, f));
  c = mix(c, vec3(1.0, 0.92, 0.62), smoothstep(0.62, 1.0, f) * (1.0 - p.y * 0.7));
  float halo = exp(-dot(p - vec2(0.0, 0.22), p - vec2(0.0, 0.22)) * 5.0) * 0.30 * (1.0 + uBands.x) * smoothstep(1.0, 0.6, length(p - vec2(0.0, 0.3)));
  outColor = vec4(c * f + vec3(1.0, 0.42, 0.12) * halo, f * 0.85);
}`;

export const WATER_VERT = /* glsl */ `${HEAD}
uniform mat4 uView;
out vec3 vWorld;
void main(){
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vWorld = vec3((c.x - 0.5) * 4.7, -0.12, 14.0 + (c.y - 0.5) * 15.8);
  gl_Position = uView * vec4(vWorld, 1.0);
}`;

export const WATER_FRAG = /* glsl */ `${HEAD}
in vec3 vWorld;
out vec4 outColor;
uniform sampler2D uReflection, uGrain;
uniform vec2 uRes;
uniform vec3 uEye;
uniform vec3 uBands;
uniform float uTime;
${LIGHT}
void main(){
  vec2 p = vWorld.xz;
  float far = distance(uEye, vWorld);
  vec2 a = texture(uGrain, p * 0.10 + vec2(uTime * 0.010, uTime * 0.006)).rg;
  vec2 b = texture(uGrain, p * 0.17 - vec2(uTime * 0.008, uTime * 0.012) + 0.4).rg;
  // Middle tones ripple the water
  vec2 w = (a + b - 1.0) * (0.045 + 0.16 * uBands.y + 0.05 * uBands.z);
  float rings = sin(length(p - vec2(0.0, 14.0)) * 9.0 - uTime * 7.0) * uBands.x * 0.012;
  vec2 uv = gl_FragCoord.xy / uRes + (w + rings) * vec2(0.55, 1.0) * smoothstep(0.5, 4.0, far);
  vec3 mir = texture(uReflection, clamp(uv, 0.002, 0.998)).rgb;
  vec3 V = normalize(uEye - vWorld);
  float fres = 0.22 + 0.78 * pow(1.0 - max(V.y, 0.0), 3.0);
  vec3 deep = film(vec3(0.050, 0.052, 0.040) + vec3(0.04, 0.045, 0.015) * a.x);
  outColor = vec4(mix(deep, mir * 0.94, fres), 1.0);
}`;

/** Shading in the corners and light in the gap of the door */
export const FINISH_FRAG = /* glsl */ `${HEAD}
out vec4 outColor;
uniform sampler2D uColor, uDepth;
uniform float uNear, uFar, uDoor;
uniform vec3 uBands;
${SCREEN_RAY}
float depthAt(vec2 uv){ float d = texture(uDepth, uv).r * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
vec3 place(vec2 uv){ float z = depthAt(uv); vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0); return vec3(p / uFocal, 1.0) * z; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 col = texture(uColor, uv).rgb;
  vec3 P = place(uv);
  if (P.z < uFar * 0.6) {
    vec2 t = 1.0 / uRes;
    vec3 px = place(uv + vec2(t.x, 0.0)) - P, qx = P - place(uv - vec2(t.x, 0.0));
    vec3 py = place(uv + vec2(0.0, t.y)) - P, qy = P - place(uv - vec2(0.0, t.y));
    vec3 N = normalize(cross(abs(px.z) < abs(qx.z) ? px : qx, abs(py.z) < abs(qy.z) ? py : qy));
    if (dot(N, P) > 0.0) N = -N;
    float R = 0.62, sr = min(0.16, R * uFocal / P.z), occ = 0.0;
    float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283;
    for (int i = 0; i < 14; i++) {
      float k = (float(i) + 0.5) / 14.0, a = spin + float(i) * 2.39996;
      vec3 v = place(uv + vec2(cos(a) * uRes.y / uRes.x, sin(a)) * sr * k) - P;
      float vv = dot(v, v);
      occ += max(0.0, dot(v, N) - 0.012 - 0.002 * P.z) / (vv + 0.02) * smoothstep(R * R * 1.6, 0.0, vv);
    }
    col *= mix(1.0, clamp(1.0 - occ * 0.105, 0.0, 1.0), smoothstep(46.0, 14.0, P.z));
  }
  vec3 rd = ray();
  if (uEye.z < 0.2 && rd.z > 0.0 && uDoor > 0.005) {
    float tg = (0.2 - uEye.z) / rd.z;
    vec3 p = uEye + rd * tg;
    if (P.z > dot(rd * tg, uAxes[2]) - 0.5) {
      float gap = 1.72 * (1.0 - cos(uDoor * 1.32)) + 0.02;
      float slit = smoothstep(gap + 0.7 * (1.0 - uDoor * 0.6), gap * 0.4, abs(p.x)) * smoothstep(5.9, 5.0, p.y) * smoothstep(-0.2, 0.3, p.y);
      col += vec3(1.0, 0.70, 0.42) * slit * (1.0 - uDoor * 0.92) * (0.55 + 0.4 * uBands.x) * smoothstep(0.0, 0.10, uDoor);
    }
  }
  outColor = vec4(col, 1.0);
}`;
