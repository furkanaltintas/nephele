import { bindTexture, compilePrograms, createContext, loadImage, textureFromImage, type GL, type Program } from "@/lib/gl";
import type { Bands } from "@/modules/audio/bands";
import { compiled, SceneFrame, Warm } from "@/lib/scene";
import { stoneGrain } from "@/modules/olympus/grain";
import { OlympusPass, type OlympusState } from "@/modules/olympus/pass";
import { StatuePass, type StatueState } from "@/modules/statues/pass";
import type { StatueId } from "@/modules/statues/scenes";
import { CLOUD_FRAG, FIRST_CLOUD_FRAG, PRINT_FRAG, SKY_VERT } from "./shaders";

export type RGB = readonly [number, number, number];

export interface SkyState {
  /** weights of cirrus, cumulus, stratus, nimbus, cirrostratus, cirrocumulus */
  kind: readonly [number, number, number, number, number, number];
  top: RGB;
  horizon: RGB;
  light: RGB;
  shade: RGB;
  rain: number;
  portrait: number;
  flash: number;
  /** Place of the portrait in the sky: centre x, y, half width, half height (height = 1) */
  portraitRect: readonly [number, number, number, number];
  olympus: OlympusState;
  statue: StatueState | null;
}

export class SkyRenderer {
  private gl: GL;
  private fbo: WebGLFramebuffer | null;
  private target: WebGLTexture | null;
  private queen: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null;
  private low = [1, 1];
  /** The realistic scenes share one buffer and one stone texture */
  private scene: SceneFrame;
  private grain;
  private allClouds: Warm<{ cloud: Program }>;
  private olympus: OlympusPass;
  private statues: StatuePass;
  /** Let the statue appear slowly once it has loaded */
  private shown = 0;
  private last = 0;
  private dpr = 1;
  /** Resolution ratio of the cloud pass. Drops when frames take longer. */
  quality = 0.5;

  static async create(canvas: HTMLCanvasElement): Promise<SkyRenderer | null> {
    const gl = createContext(canvas, false);
    if (!gl) return null;
    const { cloud, print } = await compilePrograms(gl, { cloud: [SKY_VERT, FIRST_CLOUD_FRAG], print: [SKY_VERT, PRINT_FRAG] });
    return new SkyRenderer(canvas, gl, cloud, print);
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    gl: GL,
    private firstCloud: Program,
    private print: Program,
  ) {
    this.gl = gl;
    this.scene = new SceneFrame(gl);
    this.grain = stoneGrain(gl);
    this.allClouds = new Warm(() => compiled(gl, { cloud: [SKY_VERT, CLOUD_FRAG] }));
    this.olympus = new OlympusPass(gl, this.scene, this.grain);
    this.statues = new StatuePass(gl, this.scene, this.grain);
    this.vao = gl.createVertexArray();
    this.fbo = gl.createFramebuffer();
    this.target = gl.createTexture();
  }

  loadEirene(src: string) {
    return this.olympus.load(src);
  }

  loadStatues(ids: readonly StatueId[]) {
    return this.statues.load(ids);
  }

  async load(queenSrc: string) {
    const img = await loadImage(queenSrc);
    this.queen = textureFromImage(this.gl, img, { mipmap: true });
  }

  resize(width: number, height: number, dpr: number) {
    const { gl } = this;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.low = [
      Math.max(1, Math.round(width * this.quality)),
      Math.max(1, Math.round(height * this.quality)),
    ];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.target);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.low[0], this.low[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // A realistic scene needs finer detail than the clouds
    this.scene.resize(Math.round(width * this.quality * 2), Math.round(height * this.quality * 2));
  }

  render(time: number, state: SkyState, bands: Bands, pointer: readonly [number, number]) {
    const { gl, print } = this;
    if (gl.isContextLost()) return;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.low[0], this.low[1]);
    const { statue, olympus } = state;
    const now = performance.now();
    const up = statue && this.statues.ready(statue.id) ? 1 : -9;
    this.shown = Math.min(1, Math.max(0, this.shown + (up * Math.min(100, now - this.last)) / 900));
    this.last = now;
    const presence = statue ? statue.presence * this.shown : olympus.presence;
    if (presence < 0.999) this.drawClouds(time, state, bands, pointer);
    if (presence > 0.001) {
      if (statue) this.statues.render(time, statue, bands, pointer, state.flash);
      else this.olympus.render(time, olympus, bands, pointer);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(print.id);
    bindTexture(gl, 0, this.target, print.u.uCloud);
    bindTexture(gl, 1, this.scene.output?.color ?? null, print.u.uReal);
    gl.uniform1f(print.u.uPresence, presence);
    gl.uniform2f(print.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(print.u.uDpr, this.dpr);
    gl.uniform1f(print.u.uTime, time);
    gl.uniform3f(print.u.uBands, bands.low, bands.mid, bands.high);
    gl.uniform1f(print.u.uLevel, bands.level);
    gl.uniform3fv(print.u.uTop, state.top);
    gl.uniform3fv(print.u.uHorizon, state.horizon);
    gl.uniform3fv(print.u.uLight, state.light);
    gl.uniform3fv(print.u.uShade, state.shade);
    gl.uniform1f(print.u.uFlash, state.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private drawClouds(time: number, state: SkyState, bands: Bands, pointer: readonly [number, number]) {
    const { gl } = this;
    const cloud = this.allClouds.ready?.cloud ?? this.firstCloud;
    gl.useProgram(cloud.id);
    gl.uniform2f(cloud.u.uRes, this.low[0], this.low[1]);
    gl.uniform1f(cloud.u.uTime, time);
    gl.uniform4fv(cloud.u.uKind, state.kind.slice(0, 4));
    gl.uniform2fv(cloud.u.uHigh, state.kind.slice(4));
    gl.uniform3f(cloud.u.uBands, bands.low, bands.mid, bands.high);
    gl.uniform1f(cloud.u.uLevel, bands.level);
    gl.uniform1f(cloud.u.uRain, state.rain);
    gl.uniform1f(cloud.u.uPortrait, this.queen ? state.portrait : 0);
    gl.uniform4fv(cloud.u.uPortraitRect, state.portraitRect);
    gl.uniform2f(cloud.u.uPointer, pointer[0], pointer[1]);
    bindTexture(gl, 1, this.queen, cloud.u.uQueen);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Prepares the realistic scenes between frames, in story order. */
  warmStep() {
    const steps = [this.allClouds, this.grain, this.statues.kit, this.olympus.kit];
    return steps.every((w) => w.step());
  }

  dispose() {
    const { gl } = this;
    gl.deleteProgram(this.firstCloud.id);
    if (this.allClouds.ready) gl.deleteProgram(this.allClouds.ready.cloud.id);
    gl.deleteProgram(this.print.id);
    this.olympus.dispose();
    this.statues.dispose();
    this.scene.release();
    gl.deleteTexture(this.grain.ready);
    gl.deleteTexture(this.target);
    gl.deleteTexture(this.queen);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteVertexArray(this.vao);
  }
}
