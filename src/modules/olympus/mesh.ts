/** A small geometry builder: bevelled stone blocks and parametric surfaces. */
export type V3 = [number, number, number];

/** Per vertex: position 3, normal 3, material, tone */
export const STRIDE = 8;

export enum Mat {
  Marble,
  Wood,
  Bronze,
  Paving,
  Earth,
  Leaf,
}

export const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export class MeshBuilder {
  private v: number[] = [];
  private i: number[] = [];
  private rot: readonly number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  private pos: V3 = [0, 0, 0];
  mat: Mat = Mat.Marble;
  tone = 0.5;

  /** Moves and rotates the parts that follow (z axis first, then x, then y). */
  at(pos: V3, turn: { x?: number; y?: number; z?: number } = {}) {
    const [cx, sx, cy, sy, cz, sz] = [turn.x ?? 0, turn.y ?? 0, turn.z ?? 0].flatMap((a) => [Math.cos(a), Math.sin(a)]);
    this.pos = pos;
    this.rot = [
      cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
      cx * sz, cx * cz, -sx,
      -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
    ];
    return this;
  }

  home() {
    return this.at([0, 0, 0]);
  }

  private push(p: V3, n: V3) {
    const m = this.rot;
    const o = this.pos;
    this.v.push(
      m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + o[0],
      m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + o[1],
      m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + o[2],
      m[0] * n[0] + m[1] * n[1] + m[2] * n[2],
      m[3] * n[0] + m[4] * n[1] + m[5] * n[2],
      m[6] * n[0] + m[7] * n[1] + m[8] * n[2],
      this.mat,
      this.tone,
    );
    return this.v.length / STRIDE - 1;
  }

  /** Box with bevelled edges. c centre, h half size, b bevel */
  box(c: V3, h: V3, b = 0.018) {
    b = Math.min(b, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
    const id: number[][] = [];
    for (let k = 0; k < 8; k++) {
      const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
      id.push(
        [0, 1, 2].map((axis) => {
          const p = [0, 1, 2].map((a) => c[a] + s[a] * (h[a] - (a === axis ? 0 : b))) as V3;
          const n: V3 = [0, 0, 0];
          n[axis] = s[axis];
          return this.push(p, n);
        }),
      );
    }
    const quad = (a: number, d: number, e: number, f: number) => this.i.push(a, d, e, d, f, e);
    for (let axis = 0; axis < 3; axis++) {
      const [u, w] = [1 << ((axis + 1) % 3), 1 << ((axis + 2) % 3)];
      for (const side of [0, 1 << axis]) quad(id[side][axis], id[side | u][axis], id[side | w][axis], id[side | u | w][axis]);
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const k of [0, u, w, u | w]) quad(id[k][p], id[k][q], id[k | (1 << axis)][p], id[k | (1 << axis)][q]);
    }
    id.forEach((t) => this.i.push(t[0], t[1], t[2]));
    return this;
  }

  /** Surface f(u, v); normals come from finite differences. */
  surface(nu: number, nv: number, f: (u: number, v: number) => V3) {
    const start = this.v.length / STRIDE;
    const e = 1e-3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const p = f(u, v);
        const [a, b, c, d] = [f(u + e, v), f(u - e, v), f(u, v + e), f(u, v - e)];
        const s: V3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        const t: V3 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
        const n: V3 = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
        const l = Math.hypot(...n);
        this.push(p, l > 1e-12 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 1, 0]);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = start + j * (nu + 1) + i;
        this.i.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1);
      }
    return this;
  }

  /** A profile turned around the y axis: [radius, height] */
  lathe(profile: readonly (readonly [number, number])[], sides = 28) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [a, b] = [profile[k], profile[k + 1]];
      this.surface(sides, 1, (u, v) => {
        const r = a[0] + (b[0] - a[0]) * v;
        const t = u * Math.PI * 2;
        return [Math.cos(t) * r, a[1] + (b[1] - a[1]) * v, Math.sin(t) * r];
      });
    }
    return this;
  }

  blob(c: V3, r: V3, nu = 12, nv = 8) {
    return this.surface(nu, nv, (u, v) => {
      const [t, s] = [u * Math.PI * 2, (v * 0.998 + 0.001) * Math.PI];
      return [c[0] + Math.cos(t) * Math.sin(s) * r[0], c[1] + Math.cos(s) * r[1], c[2] + Math.sin(t) * Math.sin(s) * r[2]];
    });
  }

  tube(sides: number, n: number, path: (t: number) => V3, radius: (t: number) => number) {
    // The path lies in the xy plane; the section uses the z axis
    return this.surface(n, sides, (t, w) => {
      const p = path(t);
      const q = path(t + 1e-3);
      const d = [q[0] - p[0], q[1] - p[1]];
      const l = Math.hypot(d[0], d[1]) || 1;
      const [c, s, r] = [Math.cos(w * Math.PI * 2), Math.sin(w * Math.PI * 2), radius(t)];
      return [p[0] - (d[1] / l) * c * r, p[1] + (d[0] / l) * c * r, p[2] + s * r];
    });
  }

  done() {
    return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.i) };
  }
}

export type MeshData = ReturnType<MeshBuilder["done"]>;

export interface Mesh {
  vao: WebGLVertexArrayObject | null;
  count: number;
}

export function uploadMesh(gl: WebGL2RenderingContext, { vertices, indices }: MeshData): Mesh {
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
