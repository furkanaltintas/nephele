import { NOISE_GLSL } from "@/lib/gl";

export const SKY_VERT = /* glsl */ `#version 300 es
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Pass 1 (low resolution): the shape of the cloud types.
 * Output: r = tone (0 shadow, 1 light), g = density, b = rain and glow
 */
const cloudFrag = (all: boolean) => /* glsl */ `#version 300 es
#define ALL ${all ? 1 : 0}
precision highp float;
out vec4 outColor;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uKind;    // cirrus, cumulus, stratus, nimbus
uniform vec2 uHigh;    // cirrostratus, cirrocumulus
uniform vec3 uBands;   // low, mid, high
uniform float uLevel;
uniform float uRain;
uniform float uPortrait;
uniform vec4 uPortraitRect; // centre x, y, half width, half height
uniform sampler2D uQueen;
uniform vec2 uPointer;
${NOISE_GLSL}

float worley(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float d = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 r = g + hash2(i + g) - f;
    d = min(d, dot(r, r));
  }
  return 1.0 - sqrt(d);
}

// Cauliflower billows: round hills on top of each other
float puffs(vec2 p){
  return worley(p) * 0.58 + worley(p * 2.3 + 4.7) * 0.27 + worley(p * 5.1 + 9.1) * 0.15;
}

float crest(vec2 p, float seed, float base, float amp){
  float h = base + amp * (vnoise(vec2(p.x * 1.15 + seed, seed)) - 0.35) + amp * 0.35 * vnoise(vec2(p.x * 3.1, seed + 3.0));
  return (h - p.y) * 2.1;
}
float bank(vec2 p, float seed, float base, float amp, float scale){
  return crest(p, seed, base, amp) + (puffs(p * scale + seed) - 0.55) * 0.85;
}

vec2 cumulus(vec2 p){
  // Front to back: a covered pixel skips the layer behind
  float tone = 0.0, cover = 0.0;
  vec2 light = vec2(-0.035, 0.055);
  float swell = uBands.x * 0.13;
  for (int i = 2; i >= 0; i--) {
    float k = float(i);
    vec2 q = p + vec2(uTime * (0.006 + k * 0.006) + k * 3.7, 0.0);
    float base = mix(0.02, -0.52, k / 2.0) + swell * (1.0 - k * 0.2);
    float amp = mix(0.62, 0.34, k / 2.0) * (1.0 + swell);
    float scale = mix(3.4, 2.1, k / 2.0);
    float rise = crest(q, k * 7.3, base, amp);
    if (rise < -0.4) continue;
    float d = rise + (puffs(q * scale + k * 7.3) - 0.55) * 0.85;
    float a = smoothstep(0.0, 0.055, d);
    if (a < 0.004) continue;
    float lit = clamp(0.5 + (d - bank(q + light, k * 7.3, base, amp, scale)) * 1.75, 0.0, 1.0);
    lit *= mix(1.0, 0.72, smoothstep(0.1, 1.3, d));
    lit = mix(lit, 0.78, (1.0 - k / 2.0) * 0.4);
    tone += lit * a * (1.0 - cover);
    cover += a * (1.0 - cover);
    if (cover > 0.98) break;
  }
  return vec2(cover > 0.0 ? tone / cover : 0.6, cover);
}

vec2 cirrus(vec2 p){
  float c = cos(0.33), s = sin(0.33);
  vec2 q = mat2(c, -s, s, c) * p;
  q.x += uTime * 0.02;
  q.y += 0.13 * sin(q.x * 2.1 + fbm(q * 1.4) * 3.2) + 0.03 * uBands.z * sin(q.x * 16.0 + uTime * 3.0);
  float strands = fbm(vec2(q.x * 1.6, q.y * 17.0));
  float fine = vnoise(vec2(q.x * 5.0, q.y * 62.0));
  float field = smoothstep(0.32, 0.72, fbm(q * vec2(0.9, 2.4) + 7.0));
  float d = field * smoothstep(0.28, 0.72, strands + (fine - 0.5) * (0.35 + uBands.z * 0.5));
  return vec2(0.72 + 0.28 * strands, clamp(d * (0.9 + uBands.z * 0.4), 0.0, 1.0));
}

#if ALL
vec2 stratus(vec2 p){
  vec2 q = p + vec2(uTime * 0.012, 0.0);
  float wave = sin(q.y * 34.0 + fbm(q * vec2(1.3, 3.0)) * 9.0 + uTime * 0.25);
  float d = fbm(vec2(q.x * 0.75, q.y * 5.5 + uTime * 0.01));
  float a = smoothstep(0.22, 0.6, d + wave * (0.035 + uBands.y * 0.09));
  float veil = 0.55 + 0.35 * smoothstep(0.7, -0.6, p.y);
  return vec2(0.42 + 0.4 * d + wave * (0.05 + uBands.y * 0.13), max(a * 0.9, veil));
}

vec2 nimbus(vec2 p){
  vec2 q = vec2(p.x + uTime * 0.01, -p.y);
  float d = bank(q * 0.85, 21.0, 0.2, 0.55, 2.3);
  float l = bank(q * 0.85 + vec2(0.03, 0.05), 21.0, 0.2, 0.55, 2.3);
  float a = smoothstep(-0.25, 0.5, d);
  float lit = clamp(0.4 - (d - l) * 1.5, 0.0, 1.0);
  float f = fbm(p * 1.7 + vec2(uTime * 0.015, 0.0));
  return vec2(mix(lit * 0.7, f * 0.5, 0.45), max(a, 0.45 + 0.4 * f));
}

// Cirrostratus: the thin veil that draws a halo around the moon. z = moonlight
const vec2 MOON = vec2(0.13, 0.17);
vec3 veil(vec2 p){
  float f = fbm(vec2(p.x * 1.1 + uTime * 0.012, p.y * 3.4 + p.x * 0.5));
  float threads = vnoise(vec2(p.x * 3.0 + p.y * 2.0, p.y * 40.0 + sin(p.x * 3.0) * 4.0 + uTime * 0.1));
  float a = 0.20 + 0.55 * smoothstep(0.25, 0.7, f) + (threads - 0.5) * (0.12 + uBands.z * 0.35);
  float r = length(p - MOON);
  float disc = smoothstep(0.066, 0.062, r) * (0.82 + 0.18 * fbm(p * 26.0));
  float wide = 0.30 + uBands.y * 0.02;
  float halo = smoothstep(0.020, 0.0, abs(r - wide)) * (0.55 + uLevel * 0.45) + 0.20 * smoothstep(0.10, 0.0, max(0.0, r - wide)) * step(wide, r);
  return vec3(0.5 + 0.4 * f, clamp(a, 0.0, 0.9), disc * 1.6 + halo + exp(-r * 9.0) * 0.5);
}

// Cirrocumulus: small puffs lined up like the back of a fish
vec2 mackerel(vec2 p){
  vec2 q = vec2(p.x * 0.92 + p.y * 0.42, p.y) + vec2(uTime * 0.012, 0.0);
  float depth = 1.0 / (1.35 - p.y * 0.95);
  q *= mix(1.5, 1.0, depth);
  q.y += 0.03 * sin(q.x * 7.0 + uTime * 0.2) + 0.02 * uBands.x * sin(q.x * 18.0 + uTime * 4.0);
  vec2 g = q * vec2(9.0, 15.0);
  float c = worley(g), l = worley(g + vec2(-0.22, 0.42));
  float field = smoothstep(0.24, 0.62, fbm(q * vec2(1.5, 2.2) + 3.0) + uBands.z * 0.12);
  float a = smoothstep(0.30, 0.62, c + field * 0.35 - 0.12) * field;
  return vec2(clamp(0.62 + (c - l) * 0.95, 0.0, 1.0), a);
}

#endif

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 pp = p + uPointer * 0.02;

  vec2 acc = vec2(0.6, 0.0);
  float w = 0.0;
  // Weighted blend: passes softly between two neighbouring types
  if (uKind.x > 0.01) { vec2 c = cirrus(pp);  acc += vec2((c.x - 0.6) * c.y, c.y) * uKind.x; w += uKind.x; }
  if (uKind.y > 0.01) { vec2 c = cumulus(pp); acc += vec2((c.x - 0.6) * c.y, c.y) * uKind.y; w += uKind.y; }
  float shine = 0.0;
#if ALL
  if (uKind.z > 0.01) { vec2 c = stratus(pp); acc += vec2((c.x - 0.6) * c.y, c.y) * uKind.z; w += uKind.z; }
  if (uKind.w > 0.01) { vec2 c = nimbus(pp);  acc += vec2((c.x - 0.6) * c.y, c.y) * uKind.w; w += uKind.w; }
  if (uHigh.x > 0.01) { vec3 c = veil(pp);     acc += vec2((c.x - 0.6) * c.y, c.y) * uHigh.x; shine = c.z * uHigh.x; }
  if (uHigh.y > 0.01) { vec2 c = mackerel(pp); acc += vec2((c.x - 0.6) * c.y, c.y) * uHigh.y; }
#endif
  float tone = acc.x, dens = clamp(acc.y, 0.0, 1.0);

#if ALL
  // Hera turns into a cloud: the light of the portrait shapes the cloud
  float ghost = 0.0;
  if (uPortrait > 0.001) {
    vec2 warp = (vec2(fbm(p * 3.2 + uTime * 0.05), fbm(p * 3.2 + 9.0 - uTime * 0.04)) - 0.47) * mix(0.42, 0.045 + uLevel * 0.05, uPortrait);
    vec2 q = (p - uPortraitRect.xy + warp) / uPortraitRect.zw;
    vec2 uv = vec2(q.x, -q.y) * 0.5 + 0.5;
    vec3 c = textureLod(uQueen, clamp(uv, 0.0, 1.0), 2.2).rgb;
    float lum = dot(c, vec3(0.34, 0.5, 0.16));
    // Take only the figure, not the empty canvas
    float fig = 1.0 - smoothstep(0.42, 1.0, length(vec2((uv.x - 0.5) * 1.28, (uv.y - 0.31) * 1.15)) * 1.75);
    fig *= smoothstep(0.66, 0.40, uv.y + (fbm(p * 4.0) - 0.45) * 0.18);
    float curd = 0.82 + 0.36 * (puffs(p * 5.0 + warp * 4.0) - 0.4);
    ghost = fig * uPortrait;
    tone = mix(tone, smoothstep(0.04, 1.02, lum) * 1.06 * curd, ghost);
    dens = mix(dens, 1.0, ghost);
  }

#endif

  float rain = 0.0;
#if ALL
  if (uRain > 0.001) {
    for (int i = 0; i < 2; i++) {
      float k = float(i);
      vec2 r = vec2(p.x + p.y * 0.12, p.y) * vec2(58.0 + k * 41.0, 2.6 + k * 1.4);
      r.y += uTime * (3.4 + k * 1.6);
      vec2 id = floor(r);
      float on = step(0.72 - uBands.z * 0.2, hash(id + k * 13.0));
      vec2 f = fract(r);
      rain += on * smoothstep(0.5, 0.36, abs(f.x - 0.5)) * smoothstep(0.0, 0.35, f.y) * smoothstep(1.0, 0.75, f.y) * (0.75 - k * 0.3);
    }
    rain *= uRain * (0.55 + uLevel * 0.7);
  }
#endif
  outColor = vec4(clamp(tone, 0.0, 1.0), dens, clamp(rain + shine, 0.0, 1.0), 1.0);
}`;
/** Only cirrus and cumulus show at the opening; this version compiles much faster. */
export const FIRST_CLOUD_FRAG = cloudFrag(false);
export const CLOUD_FRAG = cloudFrag(true);

/** Pass 2 (full resolution): colour and engraved print lines. The lines sway with sound. */
export const PRINT_FRAG = /* glsl */ `#version 300 es
precision highp float;
out vec4 outColor;
uniform sampler2D uCloud;
uniform vec2 uRes;
uniform float uDpr;
uniform float uTime;
uniform vec3 uBands;
uniform float uLevel;
uniform vec3 uTop, uHorizon, uLight, uShade;
uniform float uFlash;
uniform sampler2D uReal;   // Olympus: in its own colours, realistic
uniform float uPresence;
${NOISE_GLSL}

float engrave(float c, float ink, float aa){
  float l = abs(fract(c) - 0.5) * 2.0;
  return smoothstep(1.0 - ink - aa, 1.0 - ink + aa, l);
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec4 c = texture(uCloud, uv);
  float tone = c.r, dens = c.g;

  float grain = hash(floor(gl_FragCoord.xy / uDpr) + floor(uTime * 8.0) * 0.37) - 0.5;
  float tooth = vnoise(gl_FragCoord.xy / uDpr * 0.55) - 0.5;

  vec3 sky = mix(uHorizon, uTop, smoothstep(-0.45, 0.5, p.y + tooth * 0.02));
  vec3 cloud = mix(uShade, uLight, smoothstep(0.12, 0.88, tone + tooth * 0.05));
  vec3 col = mix(sky, cloud, dens);

  // Line spacing is tied to CSS pixels, equally fine on every screen
  float px = uRes.y / uDpr;
  float wob = sin(p.x * 5.0 + uTime * 0.5) * 0.004
            + sin(p.x * 21.0 - uTime * 2.6) * 0.006 * uBands.y
            + sin(p.x * 7.0 + uTime * 3.4) * 0.016 * uBands.x
            + sin(p.x * 63.0 + uTime * 6.0) * 0.003 * uBands.z;
  float aa = 0.22;

  // Horizontal lines in the sky, thicker towards the top
  float skyInk = (0.10 + 0.30 * smoothstep(-0.3, 0.55, p.y)) * (1.0 - dens);
  float skyLine = engrave((p.y + wob) * px / 5.0, skyInk, aa) * step(0.01, skyInk);
  col = mix(col, uTop * 0.72, skyLine * 0.34 * (1.0 - dens));

  // Hatching that wraps the form in the shadow of the cloud
  float shadow = smoothstep(0.62, 0.12, tone) * dens;
  float a1 = engrave((p.y * 0.72 + p.x * 0.55 + tone * 0.10 + wob) * px / 4.6, shadow * 0.55, aa);
  float a2 = engrave((p.y * 0.72 - p.x * 0.62 - tone * 0.08) * px / 5.2, max(0.0, shadow - 0.45) * 0.75, aa);
  vec3 ink = uShade * 0.58;
  col = mix(col, ink, (a1 * step(0.02, shadow) * 0.42 + a2 * step(0.47, shadow) * 0.34));

  col = mix(col, uLight, c.b * 0.55);
  col += uFlash * (0.25 + 0.6 * dens * tone) * uLight;
  col += grain * 0.035 + tooth * 0.02;

  // The storm splits and the real Olympus shows behind it
  if (uPresence > 0.001) {
    vec2 px1 = 1.2 / vec2(textureSize(uReal, 0));
    vec3 r = texture(uReal, uv).rgb;
    vec3 soft = 0.25 * (texture(uReal, uv + vec2(px1.x, 0.0)).rgb + texture(uReal, uv - vec2(px1.x, 0.0)).rgb
                      + texture(uReal, uv + vec2(0.0, px1.y)).rgb + texture(uReal, uv - vec2(0.0, px1.y)).rgb);
    r = clamp(r + (r - soft) * 0.55, 0.0, 1.0);
    r *= 1.0 - 0.34 * smoothstep(0.45, 1.05, length(p * vec2(0.85, 1.0)));
    r += grain * 0.03;
    float part = smoothstep(0.0, 0.35, uPresence * 1.4 - 0.05 - fbm(p * 2.2 + 3.0) * 0.75 - abs(p.x) * 0.18);
    col = mix(col, r, max(part, smoothstep(0.92, 1.0, uPresence)));
  }
  outColor = vec4(col, 1.0);
}`;
