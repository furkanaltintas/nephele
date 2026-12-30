import { NOISE_GLSL } from "@/lib/gl";

export const PAPER_VERT = /* glsl */ `#version 300 es
layout(location = 0) in vec2 aGrid;
uniform mat4 uModel;
uniform vec4 uBox;      // on the sheet: left, top, right, bottom
uniform vec2 uCenter;
uniform vec2 uCurlDir;
uniform float uCurl;
uniform float uScale;
uniform float uFocal;
uniform float uView;    // screen width / height
uniform vec2 uShift;
out vec2 vSheet;
out vec3 vNormal;
void main(){
  vec2 s = mix(uBox.xy, uBox.zw, aGrid);
  vec2 l = vec2(s.x - uCenter.x, uCenter.y - s.y);
  float k = dot(l, uCurlDir);
  float z = uCurl * k * k;
  vec2 g = 2.0 * uCurl * k * uCurlDir;
  vec4 w = uModel * vec4(l * uScale, z * uScale, 1.0);
  vNormal = mat3(uModel) * normalize(vec3(-g, 1.0));
  vSheet = s;
  float d = max(0.2, 1.0 - w.z / uFocal);
  gl_Position = vec4((w.x + uShift.x) / uView, w.y + uShift.y, 0.0, d);
}`;

export const PAPER_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vSheet;
in vec3 vNormal;
out vec4 outColor;
uniform sampler2D uArt;
uniform sampler2D uTear;
uniform vec2 uAtlas;     // column, row
uniform float uAspect;
uniform float uCell;
uniform float uSeamCell;
uniform float uRange;
uniform float uSeamRange;
uniform float uPass;     // 0 shadow, 1 paper, 2 flame
uniform float uRim;      // width of the torn fibre
uniform float uBurn;
uniform float uTime;
uniform float uHeat;     // embers that grow with sound
uniform float uFade;
uniform float uSeed;
uniform float uForge;    // fire burning in the gaps while joining
uniform sampler2D uVoice; // one voice per row: height of the flame
uniform float uVoiceRow;
${NOISE_GLSL}

float cell(float index, vec2 uv){
  vec2 c = vec2(mod(index, uAtlas.x), floor(index / uAtlas.x));
  vec2 inset = vec2(0.004);
  return texture(uTear, (c + clamp(uv, inset, 1.0 - inset)) / uAtlas).r;
}

// Distance to the edge of the piece. The map does not know the outside of the sheet; we extend it there
float edge(vec2 s){
  vec2 uv = vec2(s.x / uAspect, s.y);
  vec2 over = max(abs(uv - 0.5) - 0.497, 0.0) * vec2(uAspect, 1.0);
  return (cell(uCell, uv) - 0.5) * 2.0 * uRange - length(over);
}
float seamAt(vec2 s){
  vec2 uv = vec2(s.x / uAspect, s.y);
  return cell(uSeamCell, uv) * uSeamRange + length(max(abs(uv - 0.5) - 0.497, 0.0));
}
float ashAt(vec2 s, float seam){
  float field = seam * 1.9 + (fbm(s * 7.0) - 0.45) * 0.42 + (vnoise(s * 46.0) - 0.5) * 0.05 + 0.06;
  return field - (uBurn * 1.12 - 0.02);
}
float voiceAt(vec2 s){ return texture(uVoice, vec2(fract(s.x * 1.3 + s.y * 0.9), uVoiceRow)).r; }

// Tongues rising from the burning edge
vec4 flames(vec2 s){
  float v = voiceAt(s);
  float tall = (0.030 + 0.050 * v + 0.050 * uHeat) * mix(uForge, 1.0, step(0.001, uBurn));
  float hot = 0.0;
  for (int i = 0; i < 7; i++) {
    float k = (float(i) + hash(s * 900.0)) / 7.0;
    vec2 q = s + vec2((vnoise(vec2(s.x * 26.0 + uSeed, s.y * 16.0 + uTime * 2.6)) - 0.5) * 0.055 * k, tall * k);
    float on;
    float e = edge(q);
    if (uBurn > 0.0) on = smoothstep(0.035, 0.0, abs(ashAt(q, seamAt(q)) - 0.008)) * step(0.0, e);
    else on = smoothstep(0.011, 0.001, abs(e - 0.002)) * smoothstep(0.05, 0.015, seamAt(q)) * uForge;
    hot = max(hot, on * (1.0 - k * k));
  }
  float lick = vnoise(vec2(s.x * 34.0 + uSeed * 3.0, s.y * 15.0 + uTime * 3.4)) * 0.65 + vnoise(vec2(s.x * 80.0, s.y * 34.0 + uTime * 6.0)) * 0.35;
  hot *= smoothstep(0.16, 0.62, lick + hot * 0.34);
  vec3 c = mix(vec3(0.62, 0.09, 0.02), vec3(1.0, 0.40, 0.06), smoothstep(0.08, 0.5, hot));
  c = mix(c, vec3(1.0, 0.86, 0.48), smoothstep(0.5, 0.95, hot));
  float a = smoothstep(0.03, 0.5, hot);
  return vec4(c * a, a * 0.8);
}

void main(){
  if (uPass > 1.5) { outColor = flames(vSheet) * uFade; return; }
  vec2 uv = vec2(vSheet.x / uAspect, vSheet.y);
  float d = edge(vSheet);
  float seam = seamAt(vSheet);
  if (d < -0.055) discard;
  float ash = 1.0;                // burnt when < 0
  if (uBurn > 0.0) ash = ashAt(vSheet, seam);

  if (uPass < 0.5) {
    float s = smoothstep(-0.05, 0.03, d) * smoothstep(-0.02, 0.04, ash);
    outColor = vec4(vec3(0.075, 0.045, 0.10), 1.0) * s * 0.34 * uFade;
    outColor.rgb = vec3(0.075, 0.045, 0.10) * outColor.a;
    return;
  }

  if (d < -0.008) discard;
  float fray = (fbm(vSheet * 95.0 + uSeed) - 0.47) * 0.0062;
  float e = d + fray;
  float aa = fwidth(d) * 0.75 + 0.0004;
  float alpha = smoothstep(-aa, aa, e);

  vec3 art = texture(uArt, uv).rgb;

  // White fibre of the tear: its width varies along the edge
  float rimW = uRim * (0.0022 + 0.0165 * smoothstep(0.28, 0.85, vnoise(vSheet * 11.0 + uSeed * 3.1)));
  float rim = 1.0 - smoothstep(rimW - 0.0012, rimW + 0.0012, e + (vnoise(vSheet * 160.0) - 0.5) * 0.003);
  vec3 fibre = vec3(0.955, 0.945, 0.925) - 0.10 * vnoise(vSheet * vec2(260.0, 190.0)) - 0.10 * smoothstep(0.004, 0.0, e);
  vec3 col = mix(art, fibre, rim);
  col *= 1.0 - 0.16 * smoothstep(0.006, 0.0, abs(e - rimW - 0.001)) * (1.0 - rim) * uRim;

  // Paper texture and light
  vec3 n = normalize(vNormal);
  float side = gl_FrontFacing ? 1.0 : 0.0;
  col = mix(vec3(0.86, 0.85, 0.82), col, side);
  float light = dot(n, normalize(vec3(-0.42, 0.55, 0.9)));
  col *= 1.0 + (light - 0.783) * 0.85;
  col += (vnoise(vSheet * 420.0) - 0.5) * 0.035;

  // Joining: soot and embers along the gap. Their width comes from the recorded voices
  if (uForge > 0.0) {
    float w = (0.010 + 0.024 * voiceAt(vSheet) + 0.016 * uHeat) * uForge;
    float s = seam + (fbm(vSheet * 32.0) - 0.47) * 0.018;
    float flick = 0.7 + 0.3 * vnoise(vSheet * 40.0 + vec2(uTime * 2.0, -uTime * 2.8));
    col = mix(col, col * vec3(0.70, 0.44, 0.27), smoothstep(w * 3.4, 0.0, s) * 0.85 * uForge);
    col = mix(col, vec3(0.06, 0.035, 0.04), smoothstep(w, w * 0.25, s) * uForge);
    float ember = smoothstep(w * 0.62, 0.0, s) * flick * uForge;
    col += vec3(1.0, 0.34, 0.07) * ember * 1.5 + vec3(1.0, 0.8, 0.42) * pow(ember, 3.0) * 0.9;
  }

  // Burning: scorch, soot, embers
  if (uBurn > 0.0) {
    float scorch = smoothstep(0.20, 0.0, ash);
    float soot = smoothstep(0.055, 0.004, ash);
    col = mix(col, col * vec3(0.72, 0.47, 0.30), scorch * 0.85);
    col = mix(col, vec3(0.055, 0.035, 0.045), soot);
    float flick = 0.65 + 0.35 * vnoise(vSheet * 38.0 + vec2(uTime * 2.2, -uTime * 3.1));
    float ember = smoothstep(0.021 + uHeat * 0.02, 0.0, ash) * flick;
    col += vec3(1.0, 0.36, 0.09) * ember * (1.1 + uHeat * 1.3) + vec3(1.0, 0.8, 0.45) * pow(ember, 4.0) * 0.9;
    alpha *= smoothstep(-0.0025, 0.0025, ash);
  }
  alpha *= uFade;
  outColor = vec4(col * alpha, alpha);
}`;

export const EMBER_VERT = /* glsl */ `#version 300 es
layout(location = 0) in vec4 aEmber; // x, y, seed, speed
uniform float uTime;
uniform float uView;
uniform float uPx;
uniform float uGust;
out float vLife;
void main(){
  float life = fract(uTime * aEmber.w + aEmber.z);
  float sway = sin(life * 9.0 + aEmber.z * 40.0) * 0.07 * life;
  vec2 p = aEmber.xy + vec2(sway + life * life * 0.25 * (aEmber.z - 0.3), life * (0.55 + uGust * 0.5));
  vLife = life;
  gl_Position = vec4(p.x / uView, p.y, 0.0, 1.0);
  gl_PointSize = uPx * (1.0 + 3.6 * fract(aEmber.z * 17.0)) * (1.0 - life * 0.7);
}`;

export const EMBER_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vLife;
out vec4 outColor;
uniform float uPower;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.1, d) * sin(vLife * 3.1416) * uPower;
  vec3 c = mix(vec3(1.0, 0.72, 0.34), vec3(0.95, 0.24, 0.07), vLife);
  outColor = vec4(c * a, a * 0.35);
}`;
