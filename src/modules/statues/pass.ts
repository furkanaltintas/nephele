import { bindTexture, type GL, type Program } from "@/lib/gl";
import {
  compiled, FAR, IDENTITY, lightMatrix, lookAt, makeShadow, NEAR, SHADOW, unit, Warm, type SceneFrame, type Vec3, type View,
} from "@/lib/scene";
import type { Bands } from "@/modules/audio/bands";
import type { StoneGrain } from "@/modules/olympus/grain";
import { MeshBuilder, uploadMesh, type Mesh } from "@/modules/olympus/mesh";
import { SKY_VERT } from "@/modules/sky/shaders";
import { loadScan, type Scan } from "./scan";
import { STATUES, type StatueId, type StatueScene } from "./scenes";
import { SEA_FRAG, SEA_VERT, SHADOW_FRAG, STAGE_FINISH_FRAG, STAGE_SKY_FRAG, STONE_FRAG, STONE_VERT } from "./shaders";

export interface StatueState {
  id: StatueId;
  /** How much of the sky the scene covers */
  presence: number;
  /** Place within the scene, 0..1 */
  t: number;
  /** Side the text is on: -1 left, 1 right, 0 bottom */
  text: -1 | 0 | 1;
}

const FOCAL = 1.12;
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A smooth path through three points */
const path = ([a, b, c]: readonly [Vec3, Vec3, Vec3], t: number) => {
  const s = t * t * (3 - 2 * t);
  return mix(mix(a, b, Math.min(1, s * 2)), mix(b, c, Math.max(0, s * 2 - 1)), s);
};

/** Draws the statues of the gods, each with its own light, air and camera. */
export class StatuePass {
  readonly kit;
  private scans = new Map<StatueId, Scan>();
  private props = new Map<StatueId, Mesh>();
  private empty: WebGLVertexArrayObject | null;
  private lit: StatueId | null = null;
  private abort = new AbortController();

  constructor(
    private gl: GL,
    private frame: SceneFrame,
    private grain: StoneGrain,
  ) {
    this.empty = gl.createVertexArray();
    this.kit = new Warm(() => this.make());
  }

  private *make() {
    const { gl } = this;
    const programs = yield* compiled(gl, {
      stone: [STONE_VERT, STONE_FRAG],
      shadow: [STONE_VERT, SHADOW_FRAG],
      sky: [SKY_VERT, STAGE_SKY_FRAG],
      sea: [SEA_VERT, SEA_FRAG],
      finish: [SKY_VERT, STAGE_FINISH_FRAG],
    });
    return { ...programs, shadowMap: makeShadow(gl) };
  }

  /** Downloads the statues in story order. */
  async load(ids: readonly StatueId[]) {
    for (const id of ids) {
      const scan = await loadScan(this.gl, `/statues/${id}.bin`, this.abort.signal);
      const { props } = STATUES[id];
      if (props) {
        const b = new MeshBuilder();
        props(b);
        this.props.set(id, uploadMesh(this.gl, b.done()));
      }
      this.scans.set(id, scan);
    }
  }

  ready(id: StatueId) {
    return !!this.kit.ready && this.scans.has(id);
  }

  render(time: number, s: StatueState, bands: Bands, pointer: readonly [number, number], flash: number) {
    const { gl, frame } = this;
    const kit = this.kit.ready;
    const scan = this.scans.get(s.id);
    if (!kit || !scan) return;
    const scene = STATUES[s.id];
    frame.prepare();
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    const sun = lightMatrix(scene.key, [-5, -0.5, -3], [5, 7.5, 5]);
    if (this.lit !== s.id) this.drawShadow(scene, s.id, scan, sun);

    const aspect = frame.size[0] / frame.size[1];
    const wide = s.text !== 0;
    const base = path(scene.eye, s.t);
    // The camera never quite stops; the pointer tugs at it too
    const eye: Vec3 = [base[0] + Math.sin(time * 0.17) * 0.16 + pointer[0] * 0.3, Math.max(0.25, base[1] + Math.sin(time * 0.13) * 0.06 + pointer[1] * 0.14), base[2]];
    const view = lookAt(eye, path(scene.aim, s.t), wide ? FOCAL : FOCAL * Math.min(0.68, aspect * 1.36), aspect, wide ? [-s.text * 0.36, 0] : [0, 0.42]);

    if (scene.water > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame.mirror.fbo);
      this.drawScene(scene, s.id, scan, view, sun, time, bands, flash, true, frame.mirror.size);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame.multi);
    this.drawScene(scene, s.id, scan, view, sun, time, bands, flash, false, frame.size);
    if (scene.water > 0) this.drawSea(scene, scan, view, time, bands);
    frame.resolve();
    this.finish(scene, view, time, bands, flash, s.text);
  }

  dispose() {
    this.abort.abort();
    const { gl } = this;
    const kit = this.kit.ready;
    if (!kit) return;
    [kit.stone, kit.shadow, kit.sky, kit.sea, kit.finish].forEach((p) => gl.deleteProgram(p.id));
    gl.deleteTexture(kit.shadowMap.map);
    gl.deleteFramebuffer(kit.shadowMap.fbo);
  }

  private drawStones({ u }: Program, scene: StatueScene, id: StatueId, scan: Scan) {
    const { gl } = this;
    const [c, s] = [Math.cos(scene.turn), Math.sin(scene.turn)];
    const [w, h, d] = scan.size.map((v) => v * scene.height);
    // Centres the 0..1 box, rotates it and scales it to height
    const model = new Float32Array([
      c * w, 0, -s * w, 0,
      0, h, 0, 0,
      s * d, 0, c * d, 0,
      -(c * w + s * d) / 2, scene.lift, -(-s * w + c * d) / 2, 1,
    ]);
    gl.uniformMatrix4fv(u.uModel, false, model);
    gl.uniformMatrix3fv(u.uTurn, false, [c, 0, -s, 0, 1, 0, s, 0, c]);
    gl.uniform1f(u.uScan, 1);
    gl.bindVertexArray(scan.vao);
    gl.drawElements(gl.TRIANGLES, scan.count, gl.UNSIGNED_SHORT, 0);
    const props = this.props.get(id);
    if (!props) return;
    gl.uniformMatrix4fv(u.uModel, false, IDENTITY);
    gl.uniformMatrix3fv(u.uTurn, false, [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    gl.uniform1f(u.uScan, 0);
    gl.bindVertexArray(props.vao);
    gl.drawElements(gl.TRIANGLES, props.count, gl.UNSIGNED_INT, 0);
  }

  private drawShadow(scene: StatueScene, id: StatueId, scan: Scan, sun: Float32Array) {
    const { gl } = this;
    const kit = this.kit.ready!;
    this.lit = id;
    gl.bindFramebuffer(gl.FRAMEBUFFER, kit.shadowMap.fbo);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    gl.useProgram(kit.shadow.id);
    gl.uniformMatrix4fv(kit.shadow.u.uView, false, sun);
    gl.uniform1f(kit.shadow.u.uMirror, 0);
    this.drawStones(kit.shadow, scene, id, scan);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  private setRay({ u }: Program, view: View, size: readonly [number, number]) {
    const { gl } = this;
    gl.uniform2f(u.uRes, size[0], size[1]);
    gl.uniform3fv(u.uEye, view.eye);
    gl.uniformMatrix3fv(u.uAxes, false, view.axes);
    gl.uniform1f(u.uFocal, view.focal);
    gl.uniform2fv(u.uShift, view.shift);
  }

  private drawScene(
    scene: StatueScene, id: StatueId, scan: Scan, view: View, sun: Float32Array, time: number, bands: Bands, flash: number, mirror: boolean, size: readonly [number, number],
  ) {
    const { gl } = this;
    const kit = this.kit.ready!;
    gl.viewport(0, 0, size[0], size[1]);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const m = mirror ? 1 : 0;
    {
      const { u, id: program } = kit.stone;
      gl.useProgram(program);
      gl.uniformMatrix4fv(u.uView, false, view.matrix);
      gl.uniformMatrix4fv(u.uSun, false, sun);
      gl.uniform3fv(u.uEye, view.eye);
      gl.uniform1f(u.uMirror, m);
      gl.uniform1f(u.uFlash, flash * scene.storm);
      gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
      gl.uniform3fv(u.uKey, unit(scene.key));
      gl.uniform3fv(u.uKeyColor, scene.keyColor);
      gl.uniform3fv(u.uRim, unit(scene.rim));
      gl.uniform3fv(u.uRimColor, scene.rimColor);
      gl.uniform3fv(u.uFillUp, scene.fillUp);
      gl.uniform3fv(u.uFillDown, scene.fillDown);
      gl.uniform3fv(u.uMist, scene.mist);
      gl.uniform2fv(u.uFog, scene.fog);
      bindTexture(gl, 0, this.grain.finish(), u.uGrain);
      bindTexture(gl, 1, kit.shadowMap.map, u.uShadow);
      this.drawStones(kit.stone, scene, id, scan);
    }
    // The sky is furthest away: only the points left empty are painted
    const { u, id: program } = kit.sky;
    gl.bindVertexArray(this.empty);
    gl.useProgram(program);
    this.setRay(kit.sky, view, size);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uMirror, m);
    gl.uniform1f(u.uDisc, scene.disc);
    gl.uniform1f(u.uFlash, flash * scene.storm);
    gl.uniform1f(u.uStorm, scene.storm);
    const { strike = [0, 0, 0] } = scene;
    gl.uniform3f(u.uStrike, strike[0] - view.eye[0], strike[1] - view.eye[1], strike[2] - view.eye[2]);
    gl.uniform1f(u.uWater, scene.water);
    gl.uniform3fv(u.uTop, scene.sky[0]);
    gl.uniform3fv(u.uMiddle, scene.sky[1]);
    gl.uniform3fv(u.uLow, scene.sky[2]);
    gl.uniform3fv(u.uLamp, unit(scene.lamp));
    gl.uniform3fv(u.uGlow, scene.glow);
    gl.uniform4fv(u.uClouds, scene.clouds);
    gl.uniform3fv(u.uCloudLit, scene.cloudLit);
    gl.uniform3fv(u.uCloudDark, scene.cloudDark);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.depthRange(1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthRange(0, 1);
  }

  private drawSea(scene: StatueScene, scan: Scan, view: View, time: number, bands: Bands) {
    const { gl, frame } = this;
    const { u, id } = this.kit.ready!.sea;
    gl.useProgram(id);
    gl.uniformMatrix4fv(u.uView, false, view.matrix);
    gl.uniform2f(u.uRes, frame.size[0], frame.size[1]);
    gl.uniform2f(u.uFoot, (scan.size[0] * scene.height) / 2, (scan.size[2] * scene.height) / 2);
    gl.uniform3fv(u.uEye, view.eye);
    gl.uniform3fv(u.uKeyColor, scene.keyColor);
    gl.uniform3fv(u.uLamp, unit(scene.lamp));
    gl.uniform3fv(u.uGlow, scene.glow);
    gl.uniform3fv(u.uMist, scene.mist);
    gl.uniform3fv(u.uMiddle, scene.sky[1]);
    gl.uniform2fv(u.uFog, scene.fog);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uWater, scene.water);
    bindTexture(gl, 0, frame.mirror.color, u.uReflection);
    bindTexture(gl, 1, this.grain.finish(), u.uGrain);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private finish(scene: StatueScene, view: View, time: number, bands: Bands, flash: number, text: number) {
    const { gl, frame } = this;
    const { u, id } = this.kit.ready!.finish;
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame.output!.fbo);
    gl.viewport(0, 0, frame.size[0], frame.size[1]);
    gl.useProgram(id);
    this.setRay(this.kit.ready!.finish, view, frame.size);
    const lamp = unit(scene.lamp);
    // Where the light at infinity falls on screen
    const m = view.matrix;
    const at = [0, 1, 3].map((r) => m[r] * lamp[0] + m[4 + r] * lamp[1] + m[8 + r] * lamp[2]);
    gl.uniform3f(u.uLampAt, (at[0] / at[2]) * 0.5 + 0.5, (at[1] / at[2]) * 0.5 + 0.5, at[2] > 0.05 ? 1 : 0);
    gl.uniform1f(u.uNear, NEAR);
    gl.uniform1f(u.uFar, FAR);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uRays, scene.rays);
    gl.uniform1f(u.uFlash, flash * scene.storm);
    gl.uniform1f(u.uTextSide, text);
    gl.uniform1f(u.uFloor, scene.water > 0 ? 1 : 0);
    gl.uniform3fv(u.uLamp, lamp);
    gl.uniform3fv(u.uGlow, scene.glow);
    gl.uniform3fv(u.uMist, scene.mist);
    gl.uniform2fv(u.uFog, scene.fog);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    bindTexture(gl, 0, frame.plain.color, u.uColor);
    bindTexture(gl, 1, frame.depth, u.uDepth);
    bindTexture(gl, 2, this.grain.finish(), u.uGrain);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
