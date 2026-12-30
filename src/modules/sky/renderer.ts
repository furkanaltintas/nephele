import { bindTexture, compilePrograms, createContext, loadImage, textureFromImage, type GL, type Program } from "@/lib/gl";
import type { Bands } from "@/modules/audio/bands";
import { OlymposPass, type OlymposState } from "@/modules/olympos/pass";
import { CLOUD_FRAG, PRINT_FRAG, SKY_VERT } from "./shaders";

export type RGB = readonly [number, number, number];

export interface SkyState {
  /** saçak, küme, katman, nimbus, tül, yumak ağırlıkları */
  kind: readonly [number, number, number, number, number, number];
  top: RGB;
  horizon: RGB;
  light: RGB;
  shade: RGB;
  rain: number;
  portrait: number;
  flash: number;
  /** Portrenin gökteki yeri: merkez x, y, yarı en, yarı boy (yükseklik = 1) */
  portraitRect: readonly [number, number, number, number];
  olympos: OlymposState;
}

export class SkyRenderer {
  private gl: GL;
  private fbo: WebGLFramebuffer | null;
  private target: WebGLTexture | null;
  private queen: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null;
  private low = [1, 1];
  private olympos: OlymposPass;
  private dpr = 1;
  /** Bulut geçişinin çözünürlük oranı. Kare süresi uzarsa düşer. */
  quality = 0.5;

  static async create(canvas: HTMLCanvasElement): Promise<SkyRenderer | null> {
    const gl = createContext(canvas, false);
    if (!gl) return null;
    const { cloud, print } = await compilePrograms(gl, { cloud: [SKY_VERT, CLOUD_FRAG], print: [SKY_VERT, PRINT_FRAG] });
    return new SkyRenderer(canvas, gl, cloud, print);
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    gl: GL,
    private cloud: Program,
    private print: Program,
  ) {
    this.gl = gl;
    this.olympos = new OlymposPass(gl);
    this.vao = gl.createVertexArray();
    this.fbo = gl.createFramebuffer();
    this.target = gl.createTexture();
  }

  loadStatue(src: string) {
    return this.olympos.load(src);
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
    // Gerçekçi sahne buluttan daha ince ayrıntı ister
    this.olympos.resize(Math.round(width * this.quality * 2), Math.round(height * this.quality * 2));
  }

  render(time: number, state: SkyState, bands: Bands, pointer: readonly [number, number]) {
    const { gl, print } = this;
    if (gl.isContextLost()) return;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.low[0], this.low[1]);
    const { presence } = state.olympos;
    if (presence < 0.999) this.drawClouds(time, state, bands, pointer);
    if (presence > 0.001) this.olympos.render(time, state.olympos, bands, pointer);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(print.id);
    bindTexture(gl, 0, this.target, print.u.uCloud);
    bindTexture(gl, 1, this.olympos.texture, print.u.uReal);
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
    const { gl, cloud } = this;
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

  /** Olympos'u kareler arasında hazırlar ki sahneye girerken takılma olmasın. */
  warmStep() {
    return this.olympos.warmStep();
  }

  dispose() {
    const { gl } = this;
    gl.deleteProgram(this.cloud.id);
    gl.deleteProgram(this.print.id);
    this.olympos.dispose();
    gl.deleteTexture(this.target);
    gl.deleteTexture(this.queen);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteVertexArray(this.vao);
  }
}
