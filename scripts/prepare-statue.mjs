/**
 * Shrinks a museum scan (STL) for the web.
 *
 *   npm run statue -- <name> [vertex count]
 *
 * Reads art-source/statues/<name>.stl, writes public/statues/<name>.bin.
 * The file is gzipped: vertex count, triangle count, box size; then position (u16),
 * normal (i8), occlusion (u8) and delta-coded triangles. Axes: x right, y up, z forward.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const [name, wanted = "60000"] = process.argv.slice(2);
if (!name) throw new Error("Name a statue: npm run statue -- athena");

const { pos, tri } = weld(readFileSync(`art-source/statues/${name}.stl`));
console.log(name, "source:", pos.length / 3, "vertices");
const normal = normals(pos, tri);
const small = simplify(pos, tri, normal, Math.min(65000, Number(wanted)));
const shade = occlusion(small);
write(small, shade);

/** Welds vertices that share a point and turns z-up into y-up */
function weld(file) {
  const count = file.readUInt32LE(80);
  const seen = new Map();
  const pos = [];
  const tri = [];
  for (let t = 0; t < count; t++) {
    const ids = [0, 1, 2].map((k) => {
      const at = 84 + t * 50 + 12 + k * 12;
      const key = file.toString("latin1", at, at + 12);
      let id = seen.get(key);
      if (id === undefined) {
        id = pos.length / 3;
        seen.set(key, id);
        pos.push(file.readFloatLE(at), file.readFloatLE(at + 8), file.readFloatLE(at + 4));
      }
      return id;
    });
    if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) tri.push(ids[0], ids[2], ids[1]);
  }
  return { pos: Float64Array.from(pos), tri: Uint32Array.from(tri) };
}

function face(p, a, b, c) {
  const [ux, uy, uz] = [p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2]];
  const [vx, vy, vz] = [p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

function normals(p, t) {
  const n = new Float64Array(p.length);
  // Swapping axes flipped the winding; weld already flipped the triangles back
  for (let i = 0; i < t.length; i += 3) {
    const f = face(p, t[i], t[i + 1], t[i + 2]);
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) n[t[i + k] * 3 + c] += f[c];
  }
  return n;
}

/** Edge collapse with the quadric error metric (Garland and Heckbert) */
function simplify(pos, tri, normal, target) {
  const n = pos.length / 3;
  const Q = new Float64Array(n * 10);
  const add = (v, [a, b, c], d, w) =>
    [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d].forEach((x, k) => (Q[v * 10 + k] += x * w));
  for (let i = 0; i < tri.length; i += 3) {
    const f = face(pos, tri[i], tri[i + 1], tri[i + 2]);
    const l = Math.hypot(...f) || 1e-12;
    const u = f.map((x) => x / l);
    const d = -(u[0] * pos[tri[i] * 3] + u[1] * pos[tri[i] * 3 + 1] + u[2] * pos[tri[i] * 3 + 2]);
    for (let k = 0; k < 3; k++) add(tri[i + k], u, d, l);
  }
  const around = Array.from({ length: n }, () => []);
  for (let i = 0; i < tri.length; i++) around[tri[i]].push((i / 3) | 0);
  const dead = new Uint8Array(tri.length / 3);
  const stamp = new Uint32Array(n);
  const gone = new Uint8Array(n);

  const cost = (a, b, x, y, z) => {
    const q = (k) => Q[a * 10 + k] + Q[b * 10 + k];
    return x * x * q(0) + 2 * x * y * q(1) + 2 * x * z * q(2) + 2 * x * q(3) + y * y * q(4) + 2 * y * z * q(5) + 2 * y * q(6) + z * z * q(7) + 2 * z * q(8) + q(9);
  };
  const best = (a, b) => {
    const A = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]];
    const B = [pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]];
    let out = null;
    for (const p of [A, B, A.map((v, i) => (v + B[i]) / 2)]) {
      const e = cost(a, b, ...p);
      if (!out || e < out.e) out = { e, p };
    }
    // Short edges go first: triangles stay even on flat areas
    out.e += 1e-7 * ((A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2 + (A[2] - B[2]) ** 2);
    return out;
  };

  const heap = [];
  const push = (h) => {
    let i = heap.push(h) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up].e <= h.e) break;
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = h;
  };
  const pop = () => {
    const top = heap[0];
    const h = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1].e < heap[c].e) c++;
        if (heap[c].e >= h.e) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = h;
    }
    return top;
  };
  const offer = (a, b) => push({ a, b, s: stamp[a] + stamp[b], ...best(a, b) });
  for (let i = 0; i < tri.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [tri[i + k], tri[i + ((k + 1) % 3)]];
      if (a < b) offer(a, b);
    }

  let live = n;
  while (live > target && heap.length) {
    const { a, b, s, p } = pop();
    if (gone[a] || gone[b] || s !== stamp[a] + stamp[b]) continue;
    // Skip a collapse that would flip a triangle
    const flips = [a, b].some((v) =>
      around[v].some((t) => {
        if (dead[t]) return false;
        const id = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
        if (id.includes(a) && id.includes(b)) return false;
        const before = face(pos, ...id);
        const at = id.map((q) => (q === v ? p : [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]]));
        const after = face(at.flat(), 0, 1, 2);
        const m = Math.hypot(...before) * Math.hypot(...after);
        return before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < 0.2 * m;
      }),
    );
    if (flips) continue;
    pos.set(p, a * 3);
    for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
    for (let k = 0; k < 3; k++) normal[a * 3 + k] += normal[b * 3 + k];
    for (const t of around[b]) {
      if (dead[t]) continue;
      for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === b) tri[t * 3 + k] = a;
      const [x, y, z] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
      if (x === y || y === z || x === z) dead[t] = 1;
      else around[a].push(t);
    }
    around[b] = [];
    around[a] = around[a].filter((t) => !dead[t]);
    gone[b] = 1;
    live--;
    stamp[a]++;
    const near = new Set();
    for (const t of around[a]) for (let k = 0; k < 3; k++) near.add(tri[t * 3 + k]);
    near.delete(a);
    for (const v of near) offer(Math.min(a, v), Math.max(a, v));
  }

  // Number the triangles in the order they are laid out: small deltas, small file
  const id = new Int32Array(n).fill(-1);
  const out = { pos: [], normal: [], tri: [] };
  const left = [];
  for (let t = 0; t < dead.length; t++) if (!dead[t]) left.push(t);
  const done = new Uint8Array(dead.length);
  for (const seed of left) {
    if (done[seed]) continue;
    const queue = [seed];
    done[seed] = 1;
    for (let q = 0; q < queue.length; q++) {
      const t = queue[q];
      for (let k = 0; k < 3; k++) {
        const v = tri[t * 3 + k];
        if (id[v] < 0) {
          id[v] = out.pos.length / 3;
          out.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          const l = Math.hypot(normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]) || 1;
          out.normal.push(normal[v * 3] / l, normal[v * 3 + 1] / l, normal[v * 3 + 2] / l);
          for (const o of around[v]) {
            if (dead[o] || done[o]) continue;
            done[o] = 1;
            queue.push(o);
          }
        }
        out.tri.push(id[v]);
      }
    }
  }
  return out;
}

/** How much sky each vertex sees, measured with depth maps from many directions */
function occlusion({ pos, normal, tri }) {
  const n = pos.length / 3;
  const seen = new Float64Array(n);
  const total = new Float64Array(n);
  const [lo, hi] = [[], []];
  for (let k = 0; k < 3; k++) {
    let [a, b] = [Infinity, -Infinity];
    for (let i = k; i < pos.length; i += 3) {
      a = Math.min(a, pos[i]);
      b = Math.max(b, pos[i]);
    }
    lo.push(a);
    hi.push(b);
  }
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  const R = Math.hypot(...lo.map((v, k) => hi[k] - v)) / 2;
  const S = 640;
  const DIRS = 160;
  const map = new Float32Array(S * S);
  const [px, py, pz] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let d = 0; d < DIRS; d++) {
    const y = 1 - (2 * (d + 0.5)) / DIRS;
    const r = Math.sqrt(1 - y * y);
    const a = d * 2.399963;
    const f = [Math.cos(a) * r, y, Math.sin(a) * r];
    const u0 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [u0[1] * f[2] - u0[2] * f[1], u0[2] * f[0] - u0[0] * f[2], u0[0] * f[1] - u0[1] * f[0]];
    const l = Math.hypot(...u);
    u = u.map((x) => x / l);
    const v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    for (let i = 0; i < n; i++) {
      const q = [pos[i * 3] - mid[0], pos[i * 3 + 1] - mid[1], pos[i * 3 + 2] - mid[2]];
      px[i] = ((q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / R / 2 + 0.5) * S;
      py[i] = ((q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) / R / 2 + 0.5) * S;
      pz[i] = q[0] * f[0] + q[1] * f[1] + q[2] * f[2];
    }
    map.fill(-1e9);
    for (let t = 0; t < tri.length; t += 3) {
      const [A, B, C] = [tri[t], tri[t + 1], tri[t + 2]];
      const area = (px[B] - px[A]) * (py[C] - py[A]) - (px[C] - px[A]) * (py[B] - py[A]);
      if (Math.abs(area) < 1e-9) continue;
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(px[A], px[B], px[C]) - 0.5)), Math.min(S - 1, Math.floor(Math.max(px[A], px[B], px[C]) - 0.5))];
      const [y0, y1] = [Math.max(0, Math.ceil(Math.min(py[A], py[B], py[C]) - 0.5)), Math.min(S - 1, Math.floor(Math.max(py[A], py[B], py[C]) - 0.5))];
      for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
          const [X, Y] = [xx + 0.5, yy + 0.5];
          const b = ((X - px[A]) * (py[C] - py[A]) - (px[C] - px[A]) * (Y - py[A])) / area;
          const c = ((px[B] - px[A]) * (Y - py[A]) - (X - px[A]) * (py[B] - py[A])) / area;
          if (b < 0 || c < 0 || b + c > 1) continue;
          const z = pz[A] + (pz[B] - pz[A]) * b + (pz[C] - pz[A]) * c;
          if (z > map[yy * S + xx]) map[yy * S + xx] = z;
        }
    }
    for (let i = 0; i < n; i++) {
      const w = normal[i * 3] * f[0] + normal[i * 3 + 1] * f[1] + normal[i * 3 + 2] * f[2];
      if (w <= 0.05) continue;
      total[i] += w;
      const at = Math.min(S - 1, Math.max(0, Math.floor(py[i]))) * S + Math.min(S - 1, Math.max(0, Math.floor(px[i])));
      if (map[at] - pz[i] < R * (0.006 + (0.004 * Math.sqrt(1 - w * w)) / w)) seen[i] += w;
    }
  }
  return seen.map((s, i) => (total[i] ? s / total[i] : 0.5));
}

function write({ pos, normal, tri }, shade) {
  const n = pos.length / 3;
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < pos.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], pos[i]);
    hi[i % 3] = Math.max(hi[i % 3], pos[i]);
  }
  const size = lo.map((v, k) => hi[k] - v);
  // Deltas between neighbouring values compress far better than the values themselves
  const delta = (values, bytes) => {
    const m = 256 ** bytes;
    const out = Buffer.alloc(values.length * bytes);
    let last = 0;
    values.forEach((v, i) => {
      const d = (((v - last) % m) + m) % m;
      for (let b = 0; b < bytes; b++) out[i + b * values.length] = (d >> (8 * b)) & 255;
      last = v;
    });
    return out;
  };
  const axis = (from, k, f) => Array.from({ length: n }, (_, i) => f(from[i * 3 + k]));
  const head = Buffer.alloc(20);
  head.writeUInt32LE(n, 0);
  head.writeUInt32LE(tri.length / 3, 4);
  size.forEach((v, k) => head.writeFloatLE(v / size[1], 8 + k * 4));
  const body = Buffer.concat([
    head,
    ...[0, 1, 2].map((k) => delta(axis(pos, k, (v) => Math.round(((v - lo[k]) / size[k]) * 65535)), 2)),
    ...[0, 1, 2].map((k) => delta(axis(normal, k, (v) => Math.round(v * 127) & 255), 1)),
    delta(Array.from(shade, (v) => Math.round(v * 255)), 1),
    delta(tri, 2),
  ]);
  const packed = gzipSync(body, { level: 9 });
  mkdirSync("public/statues", { recursive: true });
  writeFileSync(`public/statues/${name}.bin`, packed);
  console.log(name, "result:", n, "vertices,", tri.length / 3, "triangles,", Math.round(packed.length / 1024), "KB");
}
