import type { Mesh } from "@/modules/olympus/mesh";

export interface Scan extends Mesh {
  /** Width, height and depth, scaled to a height of 1 */
  size: readonly [number, number, number];
}

const STRIDE = 12;

/** Opens the output of `scripts/prepare-statue.mjs` and uploads it to the graphics card. */
export async function loadScan(gl: WebGL2RenderingContext, url: string, signal: AbortSignal): Promise<Scan> {
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`Could not load ${url} (${res.status})`);
  const file = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const head = new DataView(file);
  const n = head.getUint32(0, true);
  const m = head.getUint32(4, true) * 3;
  const size = [8, 12, 16].map((at) => head.getFloat32(at, true)) as [number, number, number];
  const raw = new Uint8Array(file);

  let at = 20;
  const wide = (count: number, put: (i: number, v: number) => void) => {
    for (let i = 0, last = 0; i < count; i++) put(i, (last = (last + raw[at + i] + (raw[at + count + i] << 8)) & 65535));
    at += count * 2;
  };
  const narrow = (put: (i: number, v: number) => void) => {
    for (let i = 0, last = 0; i < n; i++) put(i, (last = (last + raw[at + i]) & 255));
    at += n;
  };
  const buffer = new ArrayBuffer(n * STRIDE);
  const u16 = new Uint16Array(buffer);
  const u8 = new Uint8Array(buffer);
  for (let k = 0; k < 3; k++) wide(n, (i, v) => (u16[i * (STRIDE / 2) + k] = v));
  for (let k = 0; k < 3; k++) narrow((i, v) => (u8[i * STRIDE + 6 + k] = v));
  // Material 0 (marble) and occlusion
  narrow((i, v) => (u8[i * STRIDE + 11] = v));
  const indices = new Uint16Array(m);
  wide(m, (i, v) => (indices[i] = v));

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, STRIDE, 0);
  gl.vertexAttribPointer(1, 3, gl.BYTE, true, STRIDE, 6);
  gl.vertexAttribPointer(2, 2, gl.UNSIGNED_BYTE, true, STRIDE, 10);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
  gl.bindVertexArray(null);
  return { vao, count: m, size };
}
