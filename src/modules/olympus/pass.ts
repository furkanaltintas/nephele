import { bindTexture, loadImage, textureFromImage, type GL, type Program } from "@/lib/gl";
import {
  compiled, FAR, IDENTITY, lightMatrix, lookAt, makeShadow, NEAR, rows, SHADOW, Warm, type SceneFrame, type Shadow, type Vec3, type View,
} from "@/lib/scene";
import type { Bands } from "@/modules/audio/bands";
import { SKY_VERT } from "@/modules/sky/shaders";
import type { StoneGrain } from "./grain";
import { uploadMesh, type Mesh } from "./mesh";
import {
  CARD_VERT, FINISH_FRAG, FIRE_FRAG, SHADOW_FRAG, SKY_FRAG, STATUE_FRAG, WATER_FRAG, WATER_VERT, WORLD_FRAG, WORLD_VERT,
} from "./shaders";
import { buildDoor, buildWorld, FIRES, HINGE_Z, LEAF, STATUE } from "./world";

export interface OlympusState {
  /** How much of the sky the scene covers */
  presence: number;
  eye: Vec3;
  aim: Vec3;
  /** How far the door leaves are open */
  door: number;
}

const FOCAL = 1.12;
const SWING = 1.32;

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
  shadowMap: Shadow;
}

/** Draws Olympus with real geometry into its own buffer; the print pass reveals it behind the storm. */
export class OlympusPass {
  readonly kit: Warm<Kit>;
  private statue: WebGLTexture | null = null;
  private empty: WebGLVertexArrayObject | null;
  private sun = lightMatrix([-0.6865, 0.4429, -0.5758], [-10.5, -3.4, -13], [10.5, 12, 34]);
  private shadowDoor = -1;

  constructor(
    private gl: GL,
    private frame: SceneFrame,
    private grain: StoneGrain,
  ) {
    this.empty = gl.createVertexArray();
    this.kit = new Warm(() => this.make());
  }

  private *make(): Generator<void, Kit> {
    const { gl } = this;
    const programs = compiled(gl, {
      world: [WORLD_VERT, WORLD_FRAG],
      shadow: [WORLD_VERT, SHADOW_FRAG],
      sky: [SKY_VERT, SKY_FRAG],
      statue: [CARD_VERT, STATUE_FRAG],
      fire: [CARD_VERT, FIRE_FRAG],
      water: [WATER_VERT, WATER_FRAG],
      finish: [SKY_VERT, FINISH_FRAG],
    });
    programs.next(); // Compiling starts, the stones are built meanwhile
    const stones = uploadMesh(gl, yield* buildWorld());
    yield;
    const leaf = uploadMesh(gl, buildDoor());
    return { ...(yield* programs), stones, leaf, shadowMap: makeShadow(gl) };
  }

  async load(src: string) {
    this.statue = textureFromImage(this.gl, await loadImage(src), { mipmap: true });
  }

  render(time: number, s: OlympusState, bands: Bands, pointer: readonly [number, number]) {
    const { gl, frame } = this;
    const kit = this.kit.finish();
    frame.prepare();
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    if (Math.abs(s.door - this.shadowDoor) > 1e-4) this.drawShadow(kit, s.door);

    const eye: Vec3 = [s.eye[0] + pointer[0] * 0.25, s.eye[1] + pointer[1] * 0.12, s.eye[2]];
    const view = this.look(eye, s.aim);
    const draw = (mirror: boolean, size: readonly [number, number]) => this.drawScene(kit, view, time, s.door, bands, mirror, size);

    // The pool only shows once the door opens
    const wet = s.door > 0.02 || eye[2] > 0;
    if (wet) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame.mirror.fbo);
      draw(true, frame.mirror.size);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame.multi);
    draw(false, frame.size);
    if (wet) this.drawWater(kit, view, time, bands);
    this.drawFires(kit, view, time, bands);

    frame.resolve();

    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame.output!.fbo);
    gl.viewport(0, 0, frame.size[0], frame.size[1]);
    const { id, u } = kit.finish;
    gl.useProgram(id);
    this.setRay(kit.finish, view, frame.size);
    bindTexture(gl, 0, frame.plain.color, u.uColor);
    bindTexture(gl, 1, frame.depth, u.uDepth);
    gl.uniform1f(u.uNear, NEAR);
    gl.uniform1f(u.uFar, FAR);
    gl.uniform1f(u.uDoor, s.door);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    const { gl } = this;
    const kit = this.kit.ready;
    if (kit) {
      [kit.world, kit.shadow, kit.sky, kit.statue, kit.fire, kit.water, kit.finish].forEach((p) => gl.deleteProgram(p.id));
      gl.deleteTexture(kit.shadowMap.map);
      gl.deleteFramebuffer(kit.shadowMap.fbo);
    }
    gl.deleteTexture(this.statue);
  }

  private look(eye: Vec3, aim: Vec3) {
    const aspect = this.frame.size[0] / this.frame.size[1];
    // The view widens on narrow screens so the gate is not cut off
    return lookAt(eye, aim, FOCAL / Math.max(1, 0.8 / aspect), aspect);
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
    gl.bindFramebuffer(gl.FRAMEBUFFER, kit.shadowMap.fbo);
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
    bindTexture(gl, 0, this.grain.finish(), w.u.uGrain);
    bindTexture(gl, 1, kit.shadowMap.map, w.u.uShadow);
    this.drawStones(kit, w, door);

    // The sky is furthest away: only the points left empty are painted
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
    gl.uniform2f(u.uRes, this.frame.size[0], this.frame.size[1]);
    gl.uniform3fv(u.uEye, view.eye);
    gl.uniform3f(u.uBands, bands.low, bands.mid, bands.high);
    gl.uniform1f(u.uTime, time);
    bindTexture(gl, 0, this.frame.mirror.color, u.uReflection);
    bindTexture(gl, 1, this.grain.finish(), u.uGrain);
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
}
