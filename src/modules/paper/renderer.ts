import { bindTexture, compilePrograms, createContext, type GL, type Program } from "@/lib/gl";
import { posePiece, type PieceState, type PoseContext, type SheetPose } from "./pose";
import { EMBER_FRAG, EMBER_VERT, PAPER_FRAG, PAPER_VERT } from "./shaders";
import { loadSheet, type Sheet } from "./sheet";

const GRID = 14;
const EMBERS = 260;
const FOCAL = 3.2;
/** Margin added to a piece's box for the paper and its flame */
const PAD = 0.045;
const FLAME_PAD = 0.12;

export interface SheetDraw {
  sheet: string;
  pose: SheetPose;
  /** 0..1 joining fire */
  forge?: number;
  burn?: number;
}

export class PaperRenderer {
  private gl: GL;
  private grid: WebGLVertexArrayObject | null;
  private gridCount = 0;
  private emberVao: WebGLVertexArrayObject | null;
  private emberBuffer: WebGLBuffer | null;
  private emberData = new Float32Array(EMBERS * 4);
  private sheets = new Map<string, Sheet>();
  private states = new Map<string, PieceState[]>();
  private view = 1;
  private dpr = 1;
  private clean = false;
  /** Loudness curves of the recorded voices; one row per voice */
  private voice: WebGLTexture | null;
  private voiceRows = 1;

  static async create(canvas: HTMLCanvasElement) {
    const gl = createContext(canvas, true);
    if (!gl) return null;
    const { paper, ember } = await compilePrograms(gl, { paper: [PAPER_VERT, PAPER_FRAG], ember: [EMBER_VERT, EMBER_FRAG] });
    return new PaperRenderer(canvas, gl, paper, ember);
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    gl: GL,
    private paper: Program,
    private ember: Program,
  ) {
    this.gl = gl;

    const pts: number[] = [];
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++)
        for (const [i, j] of [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ])
          pts.push((x + i) / GRID, (y + j) / GRID);
    this.gridCount = pts.length / 2;
    this.grid = this.makeVao(new Float32Array(pts), 2).vao;
    this.voice = gl.createTexture();
    this.setVoices([new Array(48).fill(25)]);
    const e = this.makeVao(null, 4);
    this.emberVao = e.vao;
    this.emberBuffer = e.buffer;
  }

  private makeVao(data: Float32Array | null, size: number) {
    const { gl } = this;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return { vao, buffer };
  }

  async load(name: string, artFile = `${name}.webp`) {
    const sheet = await loadSheet(this.gl, name, artFile);
    this.sheets.set(name, sheet);
    this.states.set(
      name,
      sheet.map.pieces.map(() => ({ model: new Float32Array(16), z: 0, curl: 0, curlDir: [1, 0] })),
    );
  }

  setVoices(envelopes: readonly (readonly number[])[]) {
    if (!envelopes.length) return;
    const { gl } = this;
    const width = envelopes[0].length;
    const data = Uint8Array.from(envelopes.flat(), (v) => v * 2.55);
    this.voiceRows = envelopes.length;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.voice);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, this.voiceRows, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  resize(width: number, height: number, dpr: number) {
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.view = width / height;
    this.dpr = dpr;
    this.clean = false;
  }

  render(draws: SheetDraw[], ctx: PoseContext) {
    const { gl } = this;
    if (gl.isContextLost()) return;
    const visible = draws.filter((d) => this.sheets.has(d.sheet) && d.pose.fade > 0.004 && (d.burn ?? 0) < 0.999);
    if (visible.length === 0 && this.clean) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const d of visible) this.drawSheet(d, ctx);
    this.clean = visible.length === 0;
  }

  private drawSheet(d: SheetDraw, ctx: PoseContext) {
    const { gl, paper: p } = this;
    const sheet = this.sheets.get(d.sheet)!;
    const states = this.states.get(d.sheet)!;
    const { map } = sheet;
    const burn = d.burn ?? 0;
    const forge = d.forge ?? 0;
    states.forEach((s, i) => posePiece(map, i, d.pose, ctx, s));
    const order = states.map((_, i) => i).sort((a, b) => states[a].z - states[b].z);

    gl.useProgram(p.id);
    gl.bindVertexArray(this.grid);
    bindTexture(gl, 0, sheet.art, p.u.uArt);
    bindTexture(gl, 1, sheet.tear, p.u.uTear);
    gl.uniform2f(p.u.uAtlas, map.cols, map.rows);
    gl.uniform1f(p.u.uAspect, map.aspect);
    gl.uniform1f(p.u.uSeamCell, map.pieces.length);
    gl.uniform1f(p.u.uRange, map.range);
    gl.uniform1f(p.u.uSeamRange, map.seamRange);
    gl.uniform1f(p.u.uScale, d.pose.scale);
    gl.uniform1f(p.u.uFocal, FOCAL);
    gl.uniform1f(p.u.uView, this.view);
    bindTexture(gl, 2, this.voice, p.u.uVoice);
    gl.uniform1f(p.u.uBurn, burn);
    gl.uniform1f(p.u.uForge, forge);
    gl.uniform1f(p.u.uTime, ctx.time);
    gl.uniform1f(p.u.uHeat, ctx.bands.level);
    gl.uniform1f(p.u.uFade, d.pose.fade);
    gl.uniform1f(p.u.uRim, 0.35 + 0.65 * Math.min(1, d.pose.spread * 6));

    const place = (i: number, m: number) => {
      const piece = map.pieces[i];
      const s = states[i];
      gl.uniformMatrix4fv(p.u.uModel, false, s.model);
      gl.uniform4f(p.u.uBox, piece.box[0] - m, piece.box[1] - m, piece.box[2] + m, piece.box[3] + m);
      gl.uniform2f(p.u.uCenter, piece.center[0], piece.center[1]);
      gl.uniform2f(p.u.uCurlDir, s.curlDir[0], s.curlDir[1]);
      gl.uniform1f(p.u.uCurl, s.curl);
      gl.uniform1f(p.u.uCell, i);
      gl.uniform1f(p.u.uSeed, i * 5.3);
      gl.uniform1f(p.u.uVoiceRow, ((i % this.voiceRows) + 0.5) / this.voiceRows);
    };
    for (const i of order) {
      place(i, PAD);
      const lift = Math.min(1, d.pose.spread * 5);
      if (lift > 0.02) {
        gl.uniform1f(p.u.uPass, 0);
        gl.uniform2f(p.u.uShift, 0.018 * lift, -0.03 * lift);
        gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
      }
      gl.uniform1f(p.u.uPass, 1);
      gl.uniform2f(p.u.uShift, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
    }

    // The flame sits in front of the paper: after all pieces are drawn
    if (forge > 0.01 || burn > 0.01) {
      gl.uniform1f(p.u.uPass, 2);
      gl.uniform2f(p.u.uShift, 0, 0);
      for (const i of order) {
        place(i, FLAME_PAD);
        gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
      }
      this.drawEmbers(sheet, d.pose, forge, burn, ctx);
    }
  }

  private drawEmbers(sheet: Sheet, pose: SheetPose, forge: number, burn: number, ctx: PoseContext) {
    const { gl, ember: p, emberData: data } = this;
    const all = sheet.map.seams.flat();
    for (let i = 0; i < EMBERS; i++) {
      const s = all[(i * 7919) % all.length];
      const r = ((i * 0.61803) % 1) * 2 - 1;
      const out = burn * 0.34 * r;
      data[i * 4] = pose.x + (s[0] + s[2] * out - sheet.map.aspect / 2) * pose.scale;
      data[i * 4 + 1] = pose.y + (0.5 - s[1] - s[3] * out) * pose.scale;
      data[i * 4 + 2] = (i * 0.7548) % 1;
      data[i * 4 + 3] = 0.12 + ((i * 0.569) % 1) * 0.22;
    }
    gl.useProgram(p.id);
    gl.bindVertexArray(this.emberVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.emberBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.uniform1f(p.u.uTime, ctx.time);
    gl.uniform1f(p.u.uView, this.view);
    gl.uniform1f(p.u.uPx, 1.5 * this.dpr);
    gl.uniform1f(p.u.uGust, ctx.bands.level);
    gl.uniform1f(p.u.uPower, Math.max(burn > 0 ? Math.min(1, Math.sin(Math.min(1, burn) * Math.PI) * 1.5) : 0, forge * 0.8 * (1 - burn)) * pose.fade * ctx.motion);
    gl.drawArrays(gl.POINTS, 0, EMBERS);
  }

  dispose() {
    const { gl } = this;
    for (const s of this.sheets.values()) {
      gl.deleteTexture(s.art);
      gl.deleteTexture(s.tear);
    }
    [this.paper, this.ember].forEach((p) => gl.deleteProgram(p.id));
    [this.grid, this.emberVao].forEach((v) => gl.deleteVertexArray(v));
    gl.deleteBuffer(this.emberBuffer);
    gl.deleteTexture(this.voice);
    this.sheets.clear();
  }
}
