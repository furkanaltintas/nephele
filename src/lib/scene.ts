import { startProgram, type GL, type PendingProgram, type Program } from "./gl";

/** Drawing tools shared by the realistic scenes (Olympus and the statues). */
export type Vec3 = readonly [number, number, number];

export const NEAR = 0.15;
export const FAR = 160;
export const SHADOW = 2048;
export const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Turns a matrix given by rows into a column-major array */
export const rows = (...r: [Vec3, number][]) => {
  const m = new Float32Array(16);
  r.forEach(([v, w], i) => [...v, w].forEach((x, c) => (m[c * 4 + i] = x)));
  return m;
};

/** Orthographic projection seen from the light, tight around the given box */
export function lightMatrix(light: Vec3, lo: Vec3, hi: Vec3) {
  const s = unit(light);
  const r = unit(cross([0, 1, 0], s));
  const u = cross(s, r);
  const row = (axis: Vec3): [Vec3, number] => {
    let [a, b] = [Infinity, -Infinity];
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
      const d = dot(axis, [x, y, z]);
      a = Math.min(a, d);
      b = Math.max(b, d);
    }
    const k = 2 / (b - a);
    return [[axis[0] * k, axis[1] * k, axis[2] * k], -(b + a) / (b - a)];
  };
  return rows(row(r), row(u), row([-s[0], -s[1], -s[2]]), [[0, 0, 0], 1]);
}

export interface View {
  matrix: Float32Array;
  axes: Float32Array;
  eye: Vec3;
  focal: number;
  /** Shift of the image on screen, -1..1 */
  shift: readonly [number, number];
}

export function lookAt(eye: Vec3, aim: Vec3, focal: number, aspect: number, shift: readonly [number, number] = [0, 0]): View {
  const f = unit([aim[0] - eye[0], aim[1] - eye[1], aim[2] - eye[2]]);
  const r = unit(cross([0, 1, 0], f));
  const u = cross(f, r);
  const row = (a: Vec3, k: number, slide = 0, o = 0): [Vec3, number] => {
    const v: Vec3 = [a[0] * k + f[0] * slide, a[1] * k + f[1] * slide, a[2] * k + f[2] * slide];
    return [v, -dot(v, eye) + o];
  };
  return {
    matrix: rows(row(r, (2 * focal) / aspect, shift[0]), row(u, 2 * focal, shift[1]), row(f, (FAR + NEAR) / (FAR - NEAR), 0, (-2 * FAR * NEAR) / (FAR - NEAR)), row(f, 1)),
    axes: new Float32Array([...r, ...u, ...f]),
    eye,
    focal,
    shift,
  };
}

export function makeTexture(gl: GL, internal: number, format: number, type: number, [w, h]: readonly [number, number], filter: number) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export interface Shadow {
  map: WebGLTexture | null;
  fbo: WebGLFramebuffer | null;
}

export function makeShadow(gl: GL): Shadow {
  const map = makeTexture(gl, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, [SHADOW, SHADOW], gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { map, fbo };
}

export interface Target {
  fbo: WebGLFramebuffer | null;
  color: WebGLTexture | null;
  size: readonly [number, number];
}

/** Buffers shared by the scenes: only one scene is drawn at a time. */
export class SceneFrame {
  size: [number, number] = [1, 1];
  private stale = true;
  multi: WebGLFramebuffer | null = null;
  private multiBuffers: (WebGLRenderbuffer | null)[] = [];
  plain!: Target;
  depth: WebGLTexture | null = null;
  mirror!: Target;
  private mirrorDepth: WebGLRenderbuffer | null = null;
  output: Target | null = null;

  constructor(private gl: GL) {}

  resize(width: number, height: number) {
    this.size = [Math.max(2, width), Math.max(2, height)];
    this.stale = true;
  }

  /** Resolves the antialiased buffer into plain textures */
  resolve() {
    const { gl } = this;
    const [w, h] = this.size;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.multi);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.plain.fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  }

  private makeTarget(size: readonly [number, number]): Target {
    const { gl } = this;
    const color = makeTexture(gl, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, size, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    return { fbo, color, size };
  }

  prepare() {
    if (!this.stale) return;
    const { gl } = this;
    this.release();
    this.stale = false;
    const [w, h] = this.size;
    this.output = this.makeTarget([w, h]);
    this.plain = this.makeTarget([w, h]);
    this.depth = makeTexture(gl, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, [w, h], gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);

    this.mirror = this.makeTarget([Math.max(1, w >> 1), Math.max(1, h >> 1)]);
    this.mirrorDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirrorDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.mirror.size[0], this.mirror.size[1]);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.mirrorDepth);

    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    this.multi = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.multi);
    this.multiBuffers = ([[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([format, slot]) => {
      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, rb);
      return rb;
    });
  }

  release() {
    const { gl } = this;
    for (const t of [this.output, this.plain, this.mirror]) {
      if (!t) continue;
      gl.deleteTexture(t.color);
      gl.deleteFramebuffer(t.fbo);
    }
    gl.deleteTexture(this.depth);
    gl.deleteRenderbuffer(this.mirrorDepth);
    this.multiBuffers.forEach((b) => gl.deleteRenderbuffer(b));
    gl.deleteFramebuffer(this.multi);
  }
}

/** A part that compiles and computes in the background and is ready on demand */
export class Warm<T> {
  private value: T | null = null;
  private making: Generator<void, T> | null = null;
  constructor(private make: () => Generator<void, T>) {}

  /** Takes one step of the preparation; returns true when done. */
  step() {
    if (this.value) return true;
    this.making ??= this.make();
    const s = this.making.next();
    if (s.done) this.value = s.value;
    return !!s.done;
  }

  /** null until ready */
  get ready() {
    return this.value;
  }

  /** Finishes the remaining preparation without waiting */
  finish(): T {
    while (!this.step());
    return this.value!;
  }
}

export function* compiled<K extends string>(gl: GL, sources: Record<K, readonly [string, string]>): Generator<void, Record<K, Program>> {
  const pending = (Object.entries(sources) as [K, readonly [string, string]][]).map(([k, [v, f]]): [K, PendingProgram] => [k, startProgram(gl, v, f)]);
  yield;
  // Keep giving frames for a few seconds at most while compiling
  for (let i = 0; i < 400 && !pending.every(([, p]) => p.ready()); i++) yield;
  return Object.fromEntries(pending.map(([k, p]) => [k, p.finish()])) as Record<K, Program>;
}
