import { bindTexture, loadImage, startProgram, textureFromImage, type GL, type Program } from "@/lib/gl";
import type { Bands } from "@/modules/audio/bands";
import { SKY_VERT } from "@/modules/sky/shaders";
import { STRIDE, type MeshData } from "./mesh";
import {
  CARD_VERT, FINISH_FRAG, FIRE_FRAG, GRAIN_FRAG, SHADOW_FRAG, SKY_FRAG, STATUE_FRAG, WATER_FRAG, WATER_VERT, WORLD_FRAG, WORLD_VERT,
} from "./shaders";
import { buildDoor, buildWorld, FIRES, HINGE_Z, LEAF, STATUE } from "./world";

type Vec3 = readonly [number, number, number];

export interface OlymposState {
  /** Sahnenin göğü ne kadar kapladığı */
  presence: number;
  eye: Vec3;
  aim: Vec3;
  /** Kapı kanatlarının açıklığı */
  door: number;
}

const NEAR = 0.15;
const FAR = 160;
const SHADOW = 2048;
const FOCAL = 1.12;
const SWING = 1.32;
const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Satırları verilen matrisi sütun sıralı diziye çevirir */
const rows = (...r: [Vec3, number][]) => {
  const m = new Float32Array(16);
  r.forEach(([v, w], i) => [...v, w].forEach((x, c) => (m[c * 4 + i] = x)));
  return m;
};

/** Güneşten bakan dik izdüşüm; bütün yapıyı sıkıca sarar */
function sunMatrix() {
  const s = unit([-0.6865, 0.4429, -0.5758]);
  const r = unit(cross([0, 1, 0], s));
  const u = cross(s, r);
  const range = (axis: Vec3) => {
    let [lo, hi] = [Infinity, -Infinity];
    for (const x of [-10.5, 10.5]) for (const y of [-3.4, 12]) for (const z of [-13, 34]) {
      const d = dot(axis, [x, y, z]);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    return [2 / (hi - lo), -(hi + lo) / (hi - lo)] as const;
  };
  const row = (axis: Vec3): [Vec3, number] => {
    const [k, o] = range(axis);
    return [[axis[0] * k, axis[1] * k, axis[2] * k], o];
  };
  return rows(row(r), row(u), row([-s[0], -s[1], -s[2]]), [[0, 0, 0], 1]);
}

interface Mesh {
  vao: WebGLVertexArrayObject | null;
  count: number;
}

interface Target {
  fbo: WebGLFramebuffer | null;
  color: WebGLTexture | null;
  size: readonly [number, number];
}

interface Kit {
  world: Program;
  shadow: Program;
  sky: Program;
  statue: Program;
  fire: Program;
  water: Program;
  finish: Program;
  stones: Mesh;
  leaf: Mesh;
  grain: WebGLTexture | null;
  shadowMap: WebGLTexture | null;
  shadowFbo: WebGLFramebuffer | null;
}

interface View {
  matrix: Float32Array;
  axes: Float32Array;
  eye: Vec3;
  focal: number;
}

/** Olympos'u gerçek geometriyle kendi tamponuna çizer; baskı geçişi onu fırtınanın arkasından gösterir. */
export class OlymposPass {
  private kit: Kit | null = null;
  private making: Generator<void, Kit> | null = null;
  private statue: WebGLTexture | null = null;
  private size: [number, number] = [1, 1];
  private stale = true;
  private multi: WebGLFramebuffer | null = null;
  private multiBuffers: (WebGLRenderbuffer | null)[] = [];
  private plain: Target | null = null;
  private depth: WebGLTexture | null = null;
  private mirror: Target | null = null;
  private mirrorDepth: WebGLRenderbuffer | null = null;
  private output: Target | null = null;
  private empty: WebGLVertexArrayObject | null;
  private sun = sunMatrix();
  private shadowDoor = -1;

  constructor(private gl: GL) {
    this.empty = gl.createVertexArray();
  }

  get texture() {
    return this.output?.color ?? null;
  }

  /** Hazırlığın bir adımını atar. Bitince true döner; boş zamanda art arda çağrılır. */
  warmStep() {
    if (this.kit) return true;
    this.making ??= this.make();
    const step = this.making.next();
    if (step.done) this.kit = step.value;
    return !!step.done;
  }

  /** Sahneye erken gelindiyse kalan hazırlığı beklemeden tamamlar. */
  private prepare(): Kit {
    while (!this.warmStep());
    return this.kit!;
  }

  private *make(): Generator<void, Kit> {
    const { gl } = this;
    const p = (v: string, f: string) => startProgram(gl, v, f);
    const pending = {
      world: p(WORLD_VERT, WORLD_FRAG),
      shadow: p(WORLD_VERT, SHADOW_FRAG),
      sky: p(SKY_VERT, SKY_FRAG),
      statue: p(CARD_VERT, STATUE_FRAG),
      fire: p(CARD_VERT, FIRE_FRAG),
      water: p(WATER_VERT, WATER_FRAG),
      finish: p(SKY_VERT, FINISH_FRAG),
      grain: p(SKY_VERT, GRAIN_FRAG),
    };
    yield;
    const stones = this.upload(yield* buildWorld());
    yield;
    const leaf = this.upload(buildDoor());
    // Derleme sürerken en çok birkaç saniye kare vermeyi sürdür
    for (let i = 0; i < 400 && !Object.values(pending).every((x) => x.ready()); i++) yield;
    const grain = this.bakeGrain(pending.grain.finish());
    yield;
    const shadowMap = this.makeTexture(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, [SHADOW, SHADOW], gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const shadowFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return {
      world: pending.world.finish(),
      shadow: pending.shadow.finish(),
      sky: pending.sky.finish(),
      statue: pending.statue.finish(),
      fire: pending.fire.finish(),
      water: pending.water.finish(),
      finish: pending.finish.finish(),
      stones,
      leaf,
      grain,
      shadowMap,
      shadowFbo,
    };
  }

  async load(src: string) {
    this.statue = textureFromImage(this.gl, await loadImage(src), { mipmap: true });
  }

  resize(width: number, height: number) {
    this.size = [Math.max(2, width), Math.max(2, height)];
    this.stale = true;
  }

  render(time: number, s: OlymposState, bands: Bands, pointer: readonly [number, number]) {
    const { gl } = this;
    const kit = this.prepare();
    if (this.stale) this.allocate();
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    if (Math.abs(s.door - this.shadowDoor) > 1e-4) this.drawShadow(kit, s.door);

    const eye: Vec3 = [s.eye[0] + pointer[0] * 0.25, s.eye[1] + pointer[1] * 0.12, s.eye[2]];
    const view = this.look(eye, s.aim);
    const draw = (mirror: boolean, size: readonly [number, number]) => this.drawScene(kit, view, time, s.door, bands, mirror, size);

    // Havuz ancak kapı aralanınca görünür
    const wet = s.door > 0.02 || eye[2] > 0;
    if (wet) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror!.fbo);
      draw(true, this.mirror!.size);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.multi);
    draw(false, this.size);
    if (wet) this.drawWater(kit, view, time, bands);
    this.drawFires(kit, view, time, bands);

    // Kenar yumuşatmalı tampondan düz dokulara
    const [w, h] = this.size;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.multi);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.plain!.fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);

    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.output!.fbo);
    gl.viewport(0, 0, w, h);
    const { id, u } = kit.finish;
    gl.useProgram(id);
    this.setRay(kit.finish, view, this.size);
    bindTexture(gl, 0, this.plain!.color, u.uColor);
    bindTexture(gl, 1, this.depth, u.uDepth);
    gl.uniform1f(u.uNear, NEAR);
    gl.uniform1f(u.uFar, FAR);
    gl.uniform1f(u.uDoor, s.door);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl, kit } = this;
    this.release();
    if (kit) {
      [kit.world, kit.shadow, kit.sky, kit.statue, kit.fire, kit.water, kit.finish].forEach((p) => gl.deleteProgram(p.id));
      gl.deleteTexture(kit.grain);
      gl.deleteTexture(kit.shadowMap);
      gl.deleteFramebuffer(kit.shadowFbo);
    }
    gl.deleteTexture(this.statue);
  }

  private look(eye: Vec3, aim: Vec3): View {
    const f = unit([aim[0] - eye[0], aim[1] - eye[1], aim[2] - eye[2]]);
    const r = unit(cross([0, 1, 0], f));
    const u = cross(f, r);
    const aspect = this.size[0] / this.size[1];
    // Dar ekranda kapı kesilmesin diye görüş açılır
    const focal = FOCAL / Math.max(1, 0.8 / aspect);
    const row = (a: Vec3, k: number, o = 0): [Vec3, number] => [[a[0] * k, a[1] * k, a[2] * k], -dot(a, eye) * k + o];
    return {
      matrix: rows(row(r, (2 * focal) / aspect), row(u, 2 * focal), row(f, (FAR + NEAR) / (FAR - NEAR), (-2 * FAR * NEAR) / (FAR - NEAR)), row(f, 1)),
      axes: new Float32Array([...r, ...u, ...f]),
      eye,
      focal,
    };
  }

  private setRay({ u }: Program, view: View, size: readonly [number, number]) {
    const { gl } = this;
    gl.uniform2f(u.uRes, size[0], size[1]);
    gl.uniform3fv(u.uEye, view.eye);
    gl.uniformMatrix3fv(u.uAxes, false, view.axes);
    gl.uniform1f(u.uFocal, view.focal);
  }

  private drawStones(kit: Kit, { u }: Program, door: number) {
    const { gl } = this;
    gl.uniformMatrix4fv(u.uModel, false, IDENTITY);
    gl.bindVertexArray(kit.stones.vao);
    gl.drawElements(gl.TRIANGLES, kit.stones.count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(kit.leaf.vao);
    const [c, n] = [Math.cos(door * SWING), Math.sin(door * SWING)];
    for (const side of [1, -1]) {
      gl.uniformMatrix4fv(u.uModel, false, rows([[side * c, 0, side * n], side * LEAF], [[0, 1, 0], 0], [[-n, 0, c], HINGE_Z], [[0, 0, 0], 1]));
      gl.drawElements(gl.TRIANGLES, kit.leaf.count, gl.UNSIGNED_INT, 0);
    }
  }

  private drawShadow(kit: Kit, door: number) {
    const { gl } = this;
    this.shadowDoor = door;
    gl.bindFramebuffer(gl.FRAMEBUFFER, kit.shadowFbo);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.useProgram(kit.shadow.id);
    gl.uniformMatrix4fv(kit.shadow.u.uView, false, this.sun);
    gl.uniform1f(kit.shadow.u.uMirror, 0);
    this.drawStones(kit, kit.shadow, door);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  private drawScene(kit: Kit, view: View, time: number, door: number, bands: Bands, mirror: boolean, size: readonly [number, number]) {
    const { gl } = this;
    gl.viewport(0, 0, size[0], size[1]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const m = mirror ? 1 : 0;
    const w = kit.world;
    gl.useProgram(w.id);
    gl.uniformMatrix4fv(w.u.uView, false, view.matrix);
    gl.uniformMatrix4fv(w.u.uSun, false, this.sun);
    gl.uniform3fv(w.u.uEye, view.eye);
    gl.uniform1f(w.u.uTime, time);
    gl.uniform1f(w.u.uDoor, door);
    gl.uniform1f(w.u.uMirror, m);
    gl.uniform3f(w.u.uBands, bands.low, bands.mid, bands.high);
    bindTexture(gl, 0, kit.grain, w.u.uGrain);
    bindTexture(gl, 1, kit.shadowMap, w.u.uShadow);
    this.drawStones(kit, w, door);

    // Gökyüzü en uzakta: yalnızca boş kalan noktalar boyanır
    gl.bindVertexArray(this.empty);
    gl.useProgram(kit.sky.id);
    this.setRay(kit.sky, view, size);
    gl.uniform1f(kit.sky.u.uTime, time);
    gl.uniform1f(kit.sky.u.uMirror, m);
    gl.depthRange(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthRange(0, 1);

    if (this.statue) {
      const { id, u } = kit.statue;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(id);
      gl.uniformMatrix4fv(u.uView, false, view.matrix);
      gl.uniform3fv(u.uEye, view.eye);
      gl.uniform1f(u.uMirror, m);
      gl.uniform4f(u.uCard, 0, STATUE.y, STATUE.z, STATUE.width);
      gl.uniform1f(u.uTall, STATUE.height);
      bindTexture(gl, 0, this.statue, u.uStatue);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
    }
  }

  private drawWater(kit: Kit, view: View, time: number, bands: Bands) {
    const { gl } = this;
    const { id, u } = kit.water;
    gl.useProgram(id);
    gl.uniformMatrix4fv(u.uView, false, view.matrix);
    gl.uniform2f(u.uRes, this.size[0], this.size[1]);
    gl.uniform3fv(u.uEye, view.eye);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.uniform1f(u.uTime, time);
    bindTexture(gl, 0, this.mirror!.color, u.uReflection);
    bindTexture(gl, 1, kit.grain, u.uGrain);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private drawFires(kit: Kit, view: View, time: number, bands: Bands) {
    if (view.eye[2] > -2) return;
    const { gl } = this;
    const { id, u } = kit.fire;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(id);
    gl.uniformMatrix4fv(u.uView, false, view.matrix);
    gl.uniform1f(u.uMirror, 0);
    gl.uniform1f(u.uTime, time);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.uniform1f(u.uTall, 2.6);
    gl.bindVertexArray(this.empty);
    FIRES.forEach(([x, y, z], i) => {
      gl.uniform4f(u.uCard, x, y - 0.12, z, 2.6);
      gl.uniform1f(u.uSeed, i * 7.3);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  private upload({ vertices, indices }: MeshData): Mesh {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    [[3, 0], [3, 3], [2, 6]].forEach(([n, at], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, at * 4);
    });
    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  }

  private bakeGrain(program: Program) {
    const { gl } = this;
    const n = 1024;
    const tex = this.makeTexture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, [n, n], gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, n, n);
    gl.disable(gl.BLEND);
    gl.useProgram(program.id);
    gl.uniform2f(program.u.uRes, n, n);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteProgram(program.id);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return tex;
  }

  private makeTexture(internal: number, format: number, type: number, [w, h]: readonly [number, number], filter: number) {
    const { gl } = this;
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

  private makeTarget(size: readonly [number, number]): Target {
    const { gl } = this;
    const color = this.makeTexture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, size, gl.LINEAR);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    return { fbo, color, size };
  }

  private allocate() {
    const { gl } = this;
    this.release();
    this.stale = false;
    const [w, h] = this.size;
    this.output = this.makeTarget([w, h]);
    this.plain = this.makeTarget([w, h]);
    this.depth = this.makeTexture(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, [w, h], gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);

    this.mirror = this.makeTarget([Math.max(1, w >> 1), Math.max(1, h >> 1)]);
    this.mirrorDepth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.mirrorDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, ...(this.mirror.size as [number, number]));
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

  private release() {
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
