/** A thin helper layer over WebGL2. The engines are built on it. */

export type GL = WebGL2RenderingContext;

export function createContext(canvas: HTMLCanvasElement, alpha: boolean): GL | null {
  return canvas.getContext("webgl2", {
    alpha,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
}

export type Uniforms = Record<string, WebGLUniformLocation | null>;

export interface Program {
  id: WebGLProgram;
  u: Uniforms;
}

export interface PendingProgram {
  /** Has the driver finished compiling; asking does not block */
  ready(): boolean;
  /** Waits for it to finish and returns the program */
  finish(): Program;
}

/** Starts compiling without waiting for the result: the driver can work in the background. */
export function startProgram(gl: GL, vert: string, frag: string, attribs: string[] = []): PendingProgram {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const id = gl.createProgram();
  if (!id) throw new Error("Could not create the program");
  const shaders = ([[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Could not create the shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(id, shader);
    return shader;
  });
  attribs.forEach((name, i) => gl.bindAttribLocation(id, i, name));
  gl.linkProgram(id);
  return {
    ready: () => !parallel || gl.isContextLost() || !!gl.getProgramParameter(id, parallel.COMPLETION_STATUS_KHR),
    finish() {
      if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
        const log = shaders.map((s) => gl.getShaderInfoLog(s)).filter(Boolean).join("\n");
        throw new Error(log || gl.getProgramInfoLog(id) || "Could not link the program");
      }
      shaders.forEach((s) => gl.deleteShader(s));
      const u: Uniforms = {};
      const n = (gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) as number) ?? 0;
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(id, i);
        if (info) u[info.name.replace("[0]", "")] = gl.getUniformLocation(id, info.name);
      }
      return { id, u };
    },
  };
}

/** Compiles programs without stopping the frames. */
export async function compilePrograms<K extends string>(gl: GL, sources: Record<K, readonly [vert: string, frag: string]>) {
  const pending = (Object.entries(sources) as [K, readonly [string, string]][]).map(([name, [vert, frag]]) => [name, startProgram(gl, vert, frag)] as const);
  while (!pending.every(([, p]) => p.ready())) await new Promise((r) => setTimeout(r, 16));
  return Object.fromEntries(pending.map(([name, p]) => [name, p.finish()])) as Record<K, Program>;
}

export function bindTexture(gl: GL, unit: number, tex: WebGLTexture | null, loc: WebGLUniformLocation | null) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(loc, unit);
}

export function textureFromImage(gl: GL, image: TexImageSource, opts: { single?: boolean; mipmap?: boolean } = {}) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (opts.single) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (opts.mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return tex;
}

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}

export const NOISE_GLSL = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p){ float n = hash(p); return vec2(n, hash(p + n + 17.17)); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
`;
