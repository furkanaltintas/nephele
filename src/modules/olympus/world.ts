import { Mat, MeshBuilder, rand, type V3 } from "./mesh";

/**
 * The stones of Olympus, in metres. The gate stands at z = 0; the stairs are in front
 * (z < 0), the court with the pool is behind.
 */
export const WATER = -0.12;
export const LEAF = 1.72;
export const HINGE_Z = 0.25;
export const STATUE = { z: 25.5, y: 1.08, width: 1.62, height: 3.7 };
export const FIRES: readonly V3[] = [
  [-5.35, 2.02, -2.75],
  [5.35, 2.02, -2.75],
];

const RUN = 0.52;
const RISE = 0.17;
const EDGE = -2.35;
const STEPS = 19;
const TAU = Math.PI * 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wave = (x: number, y: number, s = 0) =>
  Math.sin(x * 1.3 + s) * 0.5 + Math.sin(y * 1.7 + s * 2.1 + x * 0.6) * 0.3 + Math.sin(x * 3.1 - y * 2.3 + s) * 0.2;

/** Value noise that wraps in the a direction */
function noise(a: number, v: number, around: number, seed: number) {
  const x = ((a / TAU) * around + around) % around;
  const [i, j] = [Math.floor(x), Math.floor(v)];
  const [f, g] = [smooth(0, 1, x - i), smooth(0, 1, v - j)];
  const h = (p: number, q: number) => rand((p % around) * 1.37 + q * 57.31 + seed * 9.7);
  const low = h(i, j) + (h(i + 1, j) - h(i, j)) * f;
  const high = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * f;
  return low + (high - low) * g;
}

/** Fluted shaft on an Attic base. With `cut`, the shaft is broken there. */
export function shaft(b: MeshBuilder, h: number, r: number, cut?: number) {
  b.box([0, 0.11, 0], [r * 1.42, 0.11, r * 1.42]);
  const ring = (y: number, R: number, t: number) =>
    b.surface(36, 8, (u, v) => {
      const a = u * TAU;
      const w = (v - 0.5) * Math.PI;
      const q = R + Math.cos(w) * t;
      return [Math.cos(a) * q, y + Math.sin(w) * t, Math.sin(a) * q];
    });
  ring(0.31, r * 1.16, 0.09);
  ring(0.47, r * 1.06, 0.055);
  const top = cut ?? h;
  const radius = (a: number, y: number) => {
    const flute = Math.pow(0.5 + 0.5 * Math.cos(a * 20), 0.6) * smooth(0.5, 0.72, y) * smooth(h, h - 0.2, y);
    return r * (1 - 0.15 * Math.pow(y / h, 1.4)) * (1 - 0.085 * flute);
  };
  const end = (a: number) => (cut === undefined ? h : cut - 0.25 + 0.32 * wave(Math.cos(a) * 2, Math.sin(a) * 2, cut) + 0.28 * Math.cos(a));
  b.surface(120, cut === undefined ? 14 : 10, (u, v) => {
    const a = u * TAU;
    // Rows get denser at the ends of the flutes
    const y = 0.5 + (end(a) - 0.5) * (v < 0.15 ? v * 0.6 : v > 0.9 ? 1 - (1 - v) * 0.4 : 0.09 + ((v - 0.15) / 0.75) * 0.87);
    const R = radius(a, y);
    return [Math.cos(a) * R, y, Math.sin(a) * R];
  });
  if (cut !== undefined)
    b.surface(40, 6, (u, v) => {
      const a = u * TAU;
      const R = radius(a, top) * (1 - v);
      return [Math.cos(a) * R, end(a) + v * 0.1 + 0.06 * Math.min(1, v * 3) * wave(Math.cos(a) * R * 9, Math.sin(a) * R * 9), Math.sin(a) * R];
    });
}

function ionic(b: MeshBuilder, base: V3, r: number) {
  b.at(base);
  b.lathe([[r * 0.86, -0.05], [r * 1.12, 0.1], [r * 1.12, 0.16]], 36);
  b.box([0, 0.24, 0], [r * 1.2, 0.09, r * 1.02], 0.03);
  b.box([0, 0.41, 0], [r * 1.42, 0.06, r * 1.26], 0.025);
  for (const x of [-1, 1]) {
    b.at([base[0] + x * r * 1.2, base[1] + 0.1, base[2]], { x: Math.PI / 2 });
    b.lathe([[0.225, -r * 0.98], [0.15, -r * 0.4], [0.15, r * 0.4], [0.225, r * 0.98]], 24);
    b.lathe([[0.001, -r], [0.225, -r]], 24).lathe([[0.001, r], [0.225, r]], 24);
    b.at(base);
    for (const z of [-1, 1]) {
      b.tube(7, 64, (t) => {
        const a = t * TAU * 2.4;
        const q = 0.235 * Math.pow(1 - t, 0.85) + 0.02;
        return [x * r * 1.2 + x * Math.sin(a) * q, 0.1 + Math.cos(a) * q, z * r * 1.02];
      }, (t) => 0.034 - 0.018 * t);
      b.blob([x * r * 1.2, 0.1, z * r * 1.04], [0.04, 0.04, 0.03]);
    }
  }
  // Egg-and-dart row
  for (let i = -3; i <= 3; i++) for (const z of [-1, 1]) b.blob([i * 0.105, 0.2, z * r * 1.06], [0.04, 0.07, 0.04], 8, 6);
}

/** Capital with acanthus leaves */
export function corinthian(b: MeshBuilder, base: V3, r: number) {
  b.at(base);
  b.lathe([[r * 0.84, 0], [r * 0.86, 0.35], [r * 1.0, 0.66], [r * 1.24, 0.82]], 30);
  const leaf = (a: number, h: number, w: number, y0: number, out: number) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    b.surface(8, 9, (u, v) => {
      const x = (u - 0.5) * 2;
      const lobes = 0.86 + 0.14 * Math.cos(v * 21);
      const half = w * Math.sin(Math.PI * Math.min(1, 0.24 + v * 0.74)) * lobes;
      const curl = smooth(0.62, 1, v);
      const R = r * 0.9 + 0.03 + 0.05 * v + out * curl - Math.abs(x) * 0.045 + 0.018 * Math.cos(x * 9);
      const y = y0 + h * (Math.min(v, 0.86) - curl * 0.06);
      return [c * R - s * x * half, y, s * R + c * x * half];
    });
  };
  for (let k = 0; k < 8; k++) leaf((k / 8) * TAU, 0.4, 0.15, 0, 0.13);
  for (let k = 0; k < 8; k++) leaf(((k + 0.5) / 8) * TAU, 0.68, 0.14, 0.04, 0.17);
  for (let k = 0; k < 4; k++) {
    const a = ((k + 0.5) / 4) * TAU;
    b.at(base, { y: -a });
    b.tube(6, 26, (t) => {
      const w = t * TAU * 1.5;
      const q = 0.1 * (1 - t) + 0.015;
      return [r * 1.42 + Math.sin(w) * q, 0.72 + Math.cos(w) * q, 0];
    }, (t) => 0.038 - 0.018 * t);
  }
  b.at(base).box([0, 0.88, 0], [r * 1.3, 0.055, r * 1.3], 0.03);
}

/** A wall of individually hewn blocks */
function ashlar(b: MeshBuilder, x0: number, x1: number, y0: number, y1: number, z: number, depth: number, seed: number) {
  const rows = Math.round((y1 - y0) / 0.62);
  const h = (y1 - y0) / rows;
  for (let j = 0; j < rows; j++) {
    let x = x0;
    let i = 0;
    while (x < x1 - 0.01) {
      let w = i === 0 && j % 2 ? 0.55 : 0.95 + 0.35 * rand(seed + j * 7 + i);
      if (x1 - x - w < 0.35) w = x1 - x;
      const n = seed + j * 31 + i * 3;
      b.tone = 0.25 + 0.5 * rand(n);
      b.box([x + w / 2, y0 + (j + 0.5) * h, z], [w / 2 - 0.004, h / 2 - 0.004, depth + 0.014 * rand(n + 1)], 0.014);
      x += w;
      i++;
    }
  }
  b.tone = 0.5;
}

/** Voussoirs; `keep` tells which stones still stand */
function arch(b: MeshBuilder, c: V3, r: number, w: number, depth: number, stones: number, keep: (k: number) => boolean) {
  for (let k = 0; k < stones; k++) {
    if (!keep(k)) continue;
    const a = ((k + 0.5) / stones) * Math.PI;
    b.tone = 0.25 + 0.5 * rand(k + r * 13);
    b.at([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]], { z: a - Math.PI / 2 });
    const half = (Math.PI / stones / 2) * r;
    // Wedge shape: widens outwards
    b.surface(4, 1, (u, v) => {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]];
      const i = Math.min(3, Math.max(0, Math.floor(u * 4 - 1e-6)));
      const t = u * 4 - i;
      const s = [q[i][0] + (q[i + 1][0] - q[i][0]) * t, q[i][1] + (q[i + 1][1] - q[i][1]) * t];
      return [s[0] * (half * (1 + (s[1] * w) / r) - 0.006), s[1] * w, (v - 0.5) * 2 * depth];
    });
    for (const z of [-1, 1])
      b.surface(1, 1, (u, v) => {
        const y = (v - 0.5) * 2;
        return [(u - 0.5) * 2 * (half * (1 + (y * w) / r) - 0.006), y * w, z * (depth + 0.012 * rand(k * 3 + r))];
      });
    b.box([0, w * 0.86, 0], [half * (1 + w / r), 0.09, depth + 0.09], 0.03);
    b.box([0, w * 0.5, 0], [half * (1 + (w * 0.5) / r), 0.035, depth + 0.04], 0.012);
  }
  b.tone = 0.5;
  b.home();
}

function gate(b: MeshBuilder) {
  b.home();
  for (const s of [-1, 1]) ashlar(b, s < 0 ? -4.3 : LEAF, s < 0 ? -LEAF : 4.3, 0, 7.8, 0.15, 0.72, s * 40 + 90);
  ashlar(b, -LEAF, LEAF, 5.6, 7.8, 0.15, 0.72, 7);
  // Three-stepped architrave frame
  for (let i = 0; i < 3; i++) {
    const w = 0.09;
    const x = LEAF + 0.08 + i * 0.17;
    const z = -0.66 + 0.045 * (2 - i) - i * 0.02;
    for (const s of [-1, 1]) b.box([s * x, 2.8 + i * 0.085, z], [w, 2.8 + i * 0.085, 0.13], 0.02);
    b.box([0, 5.68 + i * 0.17, z], [x + w, w, 0.13], 0.02);
  }
  b.box([0, 6.52, -0.86], [2.66, 0.07, 0.4], 0.03).box([0, 6.39, -0.82], [2.52, 0.07, 0.32], 0.03).box([0, 6.27, -0.78], [2.4, 0.06, 0.24], 0.02);
  for (let i = -8; i <= 8; i++) b.box([i * 0.28, 6.27, -1.05], [0.07, 0.055, 0.06], 0.01);
  for (const s of [-1, 1]) {
    b.box([s * 2.3, 5.95, -0.8], [0.12, 0.26, 0.17], 0.03);
    b.at([s * 2.3, 6.08, -0.98], { z: Math.PI / 2 }).lathe([[0.001, -0.12], [0.1, -0.12], [0.1, 0.12], [0.001, 0.12]], 18).home();
    // Ionic columns on pedestals
    b.box([s * 3.35, 0.1, -1.25], [0.78, 0.1, 0.74], 0.03).box([s * 3.35, 0.66, -1.25], [0.66, 0.5, 0.62], 0.02);
    b.box([s * 3.35, 1.22, -1.25], [0.75, 0.07, 0.71], 0.03);
    b.box([s * 3.35, 0.68, -1.88], [0.46, 0.32, 0.03], 0.02);
    b.at([s * 3.35, 1.29, -1.25]);
    shaft(b, 5.98, 0.44);
    ionic(b, [s * 3.35, 7.27, -1.25], 0.44);
    b.home();
  }
  // Entablature
  b.box([0, 7.93, -0.6], [4.2, 0.13, 1.08]).box([0, 8.18, -0.6], [4.26, 0.13, 1.13]).box([0, 8.38, -0.6], [4.36, 0.07, 1.22], 0.03);
  b.box([0, 8.82, -0.6], [4.2, 0.37, 1.07]);
  for (let i = -4; i <= 4; i++) {
    b.at([i * 0.92, 8.82, -1.67], { x: -Math.PI / 2 });
    b.lathe([[0.24, 0], [0.24, 0.045], [0.19, 0.06], [0.17, 0.03], [0.07, 0.03], [0.05, 0.08], [0.001, 0.1]], 24);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      b.blob([Math.cos(a) * 0.115, 0.045, Math.sin(a) * 0.115], [0.045, 0.03, 0.045], 8, 5);
    }
    b.home();
  }
  b.box([0, 9.27, -0.58], [4.26, 0.09, 1.14]);
  for (let i = 0; i < 33; i++) b.box([-4.32 + i * 0.27, 9.27, -1.84], [0.085, 0.085, 0.1], 0.01);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) b.box([s * 4.36, 9.27, -1.7 + i * 0.27], [0.1, 0.085, 0.085], 0.01);
  b.box([0, 9.41, -0.6], [4.62, 0.06, 1.48], 0.03).box([0, 9.52, -0.6], [4.8, 0.06, 1.64], 0.03);

  // Pediment
  const slope = Math.atan2(0.341, 0.94);
  b.surface(1, 1, (u, v) => [(u - 0.5) * 9 * (1 - v), 9.56 + v * 1.62, -1.5]);
  b.surface(1, 1, (u, v) => [(u - 0.5) * 9 * (1 - v), 9.56 + v * 1.62, 0.9]);
  for (const s of [-1, 1]) {
    const lay = (along: number, up: number, half: V3, z = -0.6, bevel = 0.03) => {
      const [c, n] = [Math.cos(slope), Math.sin(slope)];
      b.at([s * (4.8 - along * c + up * n), 9.56 + along * n + up * c, z], { z: -s * slope }).box([0, 0, 0], half, bevel);
    };
    lay(2.56, 0.08, [2.58, 0.07, 1.5]);
    lay(2.55, 0.22, [2.62, 0.08, 1.66]);
    lay(2.55, 0.35, [2.66, 0.05, 1.74]);
    for (let i = 0; i < 18; i++) lay(0.45 + i * 0.27, -0.05, [0.085, 0.07, 0.1], -1.92, 0.01);
    // Ornaments on the peak and corners
    b.at([s * 4.55, 9.95, -1.9]);
    for (let k = -2; k <= 2; k++) petal(b, k * 0.42, 0.42 - Math.abs(k) * 0.07, 0.055);
  }
  b.at([0, 11.62, -1.9]);
  for (let k = -3; k <= 3; k++) petal(b, k * 0.4, 0.72 - Math.abs(k) * 0.1, 0.075);
  // The peacock, Hera's bird: its eye and open fan in the pediment
  b.at([0, 9.98, -1.5], { x: -Math.PI / 2 });
  b.lathe([[0.44, 0], [0.44, 0.12], [0.36, 0.15], [0.32, 0.08], [0.24, 0.08], [0.19, 0.17], [0.001, 0.22]], 36);
  b.at([0, 9.98, -1.52]);
  for (let k = -9; k <= 9; k++) {
    const a = (k / 9) * 1.42;
    const reach = Math.min(2.7, 1.02 / (Math.cos(a) + Math.abs(Math.sin(a)) * 0.363));
    for (let j = 0; j < 3; j++) {
      const q = 0.5 + ((reach - 0.58) * (j + 0.5)) / 3;
      feather(b, a, q, (reach - 0.5) / 5.4, 0.05 + q * 0.035);
    }
  }
  b.home();
}

function petal(b: MeshBuilder, a: number, len: number, w: number) {
  b.surface(8, 8, (u, v) => {
    const [t, s] = [u * TAU, (v * 0.998 + 0.001) * Math.PI];
    const [x, y] = [Math.cos(t) * Math.sin(s) * w, (1 - Math.cos(s)) * 0.5 * len];
    return [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a), Math.sin(t) * Math.sin(s) * 0.06];
  });
}

function feather(b: MeshBuilder, a: number, q: number, len: number, w: number) {
  b.surface(10, 6, (u, v) => {
    const [t, s] = [u * TAU, (v * 0.998 + 0.001) * Math.PI];
    const [x, y] = [Math.cos(t) * Math.sin(s) * w, q + Math.cos(s) * len];
    return [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a), -Math.max(0, Math.sin(t)) * Math.sin(s) * 0.09];
  });
}

function stairs(b: MeshBuilder) {
  b.home();
  for (let i = 0; i < STEPS; i++) {
    const z = EDGE - (i + 0.5) * RUN;
    let x = -4.93;
    for (let k = 0; x < 4.92; k++) {
      const n = i * 17 + k;
      let w = 1.3 + 0.9 * rand(n);
      if (4.93 - x - w < 0.7) w = 4.93 - x;
      b.tone = 0.25 + 0.5 * rand(n + 0.5);
      b.box([x + w / 2, -(i + 1) * RISE - 0.3 - 0.006 * rand(n + 3), z - 0.02], [w / 2 - 0.004, 0.3, RUN / 2 + 0.035], 0.02);
      x += w;
    }
  }
  b.tone = 0.5;
  const top = (i: number) => -i * RISE;
  for (const s of [-1, 1]) {
    // Stepped side wall, a capstone on every step
    for (let k = 0; k < 5; k++) {
      const [z0, z1] = [EDGE + 0.5 - k * 2.08, EDGE + 0.5 - (k + 1) * 2.08];
      const y = top(k * 4) + 0.86;
      ashlar2(b, s * 5.35, z1, z0, y - 2.6, y, k * 9 + s);
      b.box([s * 5.35, y + 0.07, (z0 + z1) / 2], [0.52, 0.07, 1.04], 0.03);
    }
    // Fire bowl
    const [fx, , fz] = FIRES[s < 0 ? 0 : 1];
    b.at([fx, 1.0, fz]);
    b.box([0, 0.12, 0], [0.34, 0.12, 0.34], 0.03);
    b.mat = Mat.Bronze;
    b.lathe([[0.2, 0.24], [0.08, 0.36], [0.07, 0.6], [0.12, 0.68], [0.42, 0.86], [0.5, 1.0], [0.52, 1.02], [0.44, 1.0], [0.3, 0.9], [0.001, 0.86]], 32);
    b.mat = Mat.Marble;
    b.home();
  }
}

function ashlar2(b: MeshBuilder, x: number, z0: number, z1: number, y0: number, y1: number, seed: number) {
  const rows = Math.round((y1 - y0) / 0.52);
  const h = (y1 - y0) / rows;
  for (let j = 0; j < rows; j++) {
    const n = j % 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const w = (z1 - z0) / n;
      b.tone = 0.25 + 0.5 * rand(seed + j * 5 + i);
      b.box([x, y0 + (j + 0.5) * h, z0 + (i + 0.5) * w], [0.42 + 0.012 * rand(seed + i + j), h / 2 - 0.004, w / 2 - 0.004], 0.016);
    }
  }
  b.tone = 0.5;
}

/** The slopes on both sides of the stairs */
function ground(b: MeshBuilder) {
  b.home();
  b.mat = Mat.Earth;
  const line = (z: number) => -Math.min(STEPS, Math.max(0, (EDGE - z) / RUN)) * RISE;
  b.surface(150, 60, (u, v) => {
    const s = (u - 0.5) * 2;
    const x = Math.sign(s) * (Math.abs(s) * 12 + Math.pow(Math.abs(s), 3) * 52);
    const z = -2.2 - v * v * 46 - v * 6;
    const out = Math.max(0, Math.abs(x) - 5.8);
    const rough = smooth(0, 2.5, out + Math.max(0, -13 - z));
    const y = line(z) - 0.12 - out * 0.2 + rough * (0.45 * wave(x * 0.5, z * 0.5) + 0.14 * wave(x * 1.9, z * 1.7, 3)) - (Math.abs(x) < 5.6 && z > -12.4 ? 0.7 : 0);
    return [x, y, z];
  });
  b.mat = Mat.Marble;
}

function paving(b: MeshBuilder) {
  b.home();
  b.mat = Mat.Paving;
  const [w, d] = [1.55, 1.05];
  for (let j = 0; j < 36; j++)
    for (let i = -8; i <= 8; i++) {
      const x = i * w + (j % 2 ? w / 2 : 0);
      const z = EDGE + d / 2 + j * d;
      if (Math.abs(x) > 11.6) continue;
      let [x0, x1] = [x - w / 2, x + w / 2];
      let [z0, z1] = [z - d / 2, z + d / 2];
      if (z1 > 5.9 && z0 < 22.1 && x1 > -2.62 && x0 < 2.62) {
        // Stones that meet the edge of the pool are trimmed
        if (x0 < -2.62) x1 = -2.62;
        else if (x1 > 2.62) x0 = 2.62;
        else if (z0 < 5.9) z1 = 5.9;
        else if (z1 > 22.1) z0 = 22.1;
        else continue;
      }
      const n = j * 40 + i;
      b.tone = 0.15 + 0.7 * rand(n);
      b.box([(x0 + x1) / 2, -0.3 - 0.022 * rand(n + 0.3), (z0 + z1) / 2], [(x1 - x0) / 2 - 0.006, 0.3, (z1 - z0) / 2 - 0.006], 0.022);
    }
  b.mat = Mat.Marble;
  b.tone = 0.45;
  b.box([0, -3.4, 17], [11.6, 3.05, 19.3]);
  // The rim and inner wall of the pool
  for (const s of [-1, 1]) {
    for (let k = 0; k < 9; k++) {
      b.tone = 0.3 + 0.5 * rand(k + s * 11);
      b.box([s * 2.46, -0.22, 6 + 0.9 + k * 1.778], [0.17, 0.33, 0.885], 0.035);
    }
    b.box([0, -0.22, 14 + s * 7.94], [2.62, 0.33, 0.17], 0.035);
  }
  b.tone = 0.5;
}

function* court(b: MeshBuilder) {
  const cuts: Record<string, number> = { "-1:0": 3.4, "1:1": 2.1, "1:2": 4.6, "-1:3": 1.5, "1:4": 3.0 };
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const at: V3 = [s * 5.1, 0, 5 + k * 4.3];
      const cut = cuts[`${s}:${k}`];
      b.tone = 0.35 + 0.3 * rand(k * 3 + s);
      b.at(at, { y: k * 0.7 });
      shaft(b, 5.7, 0.47, cut);
      if (cut === undefined) corinthian(b, [at[0], 5.66, at[2]], 0.45);
      yield;
    }
  b.tone = 0.5;
  b.home();
  // The beam still standing on the left row
  for (let k = 4; k < 6; k++) {
    const z = 5 + (k + 0.5) * 4.3;
    b.tone = 0.35 + 0.1 * k;
    b.box([-5.1, 6.88, z], [0.5, 0.2, 2.14], 0.03).box([-5.1, 7.24, z], [0.55, 0.16, 2.14], 0.03).box([-5.1, 7.5, z], [0.74, 0.1, 2.14], 0.04);
  }
  b.tone = 0.5;

  // The great arch with its top broken off
  const legs = (r: number, h: number, z: number, w: number, d: number) => {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        b.tone = 0.25 + 0.5 * rand(j * 3 + s + r);
        b.box([s * r, ((j + 0.5) * h) / 6, z], [w - 0.01 * rand(j + r), h / 12 - 0.005, d], 0.02);
      }
      b.tone = 0.5;
      b.box([s * r, h - 0.04, z], [w + 0.14, 0.11, d + 0.14], 0.04).box([s * r, 0.14, z], [w + 0.12, 0.14, d + 0.12], 0.04);
    }
  };
  legs(6.6, 4.2, 9.3, 0.58, 0.62);
  arch(b, [0, 4.25, 9.3], 6.6, 0.55, 0.62, 27, (k) => k < 8 || k > 16);
  legs(3.5, 4.3, 29, 0.5, 0.55);
  arch(b, [0, 4.35, 29], 3.5, 0.5, 0.55, 17, () => true);

  // Pedestal of the statue
  b.box([0, 0.12, STATUE.z], [1.16, 0.12, 1.02], 0.03).box([0, 0.56, STATUE.z], [0.95, 0.36, 0.8], 0.02);
  b.box([0, 0.96, STATUE.z], [1.0, 0.05, 0.85], 0.02).box([0, 1.04, STATUE.z], [1.08, 0.05, 0.92], 0.03);

  // A toppled column, fallen voussoirs
  b.at([4.2, 0.5, 6.4], { x: Math.PI / 2, y: 0.5 });
  shaft(b, 5.7, 0.47, 2.7);
  for (let k = 0; k < 11; k++) {
    const side = k % 3 ? -1 : 1;
    b.tone = 0.3 + 0.4 * rand(k);
    b.at([side * (3.2 + 1.3 * rand(k + 5)), 0.16 + 0.1 * rand(k + 9), 7.4 + 9 * rand(k + 2)], { x: rand(k) * 0.8, y: rand(k + 1) * 6, z: rand(k + 4) * 0.7 });
    b.box([0, 0, 0], [0.16 + 0.26 * rand(k + 3), 0.13 + 0.15 * rand(k + 6), 0.15 + 0.2 * rand(k + 7)], 0.05);
  }
  b.tone = 0.5;
  b.home();
}

export function cypress(b: MeshBuilder, [x, y, z]: V3, h: number, k: number, fine = 1) {
  b.mat = Mat.Leaf;
  b.tone = 0.3 + 0.5 * rand(k);
  b.at([x, y, z], { z: (rand(k) - 0.5) * 0.05 });
  b.surface(Math.round(84 * fine), Math.round(110 * fine), (u, v) => {
    const a = u * TAU;
    const body = Math.pow(Math.sin(Math.PI * Math.pow(v * 0.985 + 0.012, 0.62)), 0.8) * 0.86;
    const tuft = 0.66 + 0.26 * noise(a, v * 9, 6, k) + 0.24 * noise(a, v * 24, 15, k + 3) + 0.14 * noise(a, v * 50, 34, k + 5);
    const R = body * tuft;
    return [Math.cos(a) * R, 0.1 + v * h, Math.sin(a) * R];
  });
  b.mat = Mat.Marble;
  b.tone = 0.5;
  b.home();
}

function* cypresses(b: MeshBuilder) {
  const trees: [number, number, number, number][] = [
    [-7.4, -4.2, 7.6, -1.2], [7.6, -5.4, 8.6, -1.6], [-9.6, -8.4, 8.2, -3.1], [9.9, -9.2, 7.4, -3.3],
    [-8.6, 9, 9, 0], [8.4, 13.4, 8, 0], [-8.8, 19, 8.4, 0], [8.8, 22.5, 9.4, 0], [8.2, 3.6, 7.8, 0], [-8.2, 28, 8, 0],
  ];
  for (const [k, [x, z, h, y]] of trees.entries()) {
    cypress(b, [x, y, z], h, k);
    yield;
  }
}

/** The building goes up in parts so the browser can draw frames in between. */
export function* buildWorld() {
  const b = new MeshBuilder();
  for (const part of [gate, stairs, ground, paving]) {
    part(b);
    yield;
  }
  yield* court(b);
  yield* cypresses(b);
  return b.done();
}

/** Right leaf: the hinge is at x = 0, the leaf runs towards -x. The front faces -z. */
export function buildDoor() {
  const b = new MeshBuilder();
  b.mat = Mat.Wood;
  const [mid, half] = [-LEAF / 2, LEAF / 2 - 0.008];
  b.box([mid, 2.78, 0.02], [half, 2.77, 0.045]);
  const stud = (x: number, y: number, r = 0.034) => {
    b.at([x, y, -0.09], { x: -Math.PI / 2 });
    b.lathe([[r, 0], [r * 0.94, r * 0.35], [r * 0.6, r * 0.75], [0.001, r * 0.92]], 10).home();
  };
  const rows: [number, number][] = [[0.04, 0.94]];
  for (let k = 0; k < 4; k++) rows.push([0.98 + k * 1.145, 0.98 + (k + 1) * 1.145]);
  rows.forEach(([y0, y1], k) => {
    const [cy, hy] = [(y0 + y1) / 2, (y1 - y0) / 2];
    const S = 0.17;
    b.mat = Mat.Wood;
    // A frame and coffers stepping inwards
    for (const s of [-1, 1]) {
      b.tone = 0.3 + 0.4 * rand(k * 4 + s);
      b.box([mid + s * (half - S / 2), cy, -0.045], [S / 2, hy, 0.045], 0.012);
      b.box([mid, cy + s * (hy - S / 2), -0.045], [half - S, S / 2, 0.045], 0.012);
      b.box([mid + s * (half - S - 0.03), cy, -0.035], [0.03, hy - S, 0.055], 0.02);
      b.box([mid, cy + s * (hy - S - 0.03), -0.035], [half - S, 0.03, 0.055], 0.02);
      b.box([mid + s * (half - S - 0.12), cy, -0.03], [0.022, hy - S - 0.1, 0.028], 0.012);
      b.box([mid, cy + s * (hy - S - 0.12), -0.03], [half - S - 0.1, 0.022, 0.028], 0.012);
    }
    b.mat = Mat.Bronze;
    b.tone = 0.5;
    const nx = 10;
    const ny = Math.round((hy * 2) / 0.165);
    for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) stud(mid - half + S / 2 + ((half * 2 - S) * i) / nx, cy + s * (hy - S / 2));
    for (let j = 1; j < ny; j++) for (const s of [-1, 1]) stud(mid + s * (half - S / 2), y0 + S / 2 + ((hy * 2 - S) * j) / ny);
    if (k === 0) return;
    b.at([mid, cy, -0.03], { x: -Math.PI / 2 });
    b.lathe([[0.2, 0], [0.2, 0.035], [0.17, 0.05], [0.155, 0.025], [0.06, 0.025], [0.05, 0.06], [0.001, 0.085]], 30);
    for (let p = 0; p < 10; p++) {
      const a = (p / 10) * TAU;
      b.blob([Math.cos(a) * 0.107, 0.035, Math.sin(a) * 0.107], [0.033, 0.025, 0.033], 8, 5);
    }
    b.home();
  });
  // A plain ring knocker, no lion
  b.at([-LEAF + 0.26, 2.72, -0.13]);
  b.surface(32, 10, (u, v) => {
    const [a, w] = [u * TAU, v * TAU];
    const q = 0.125 + Math.cos(w) * 0.017;
    return [Math.sin(a) * q, Math.cos(a) * q - 0.12, Math.sin(w) * 0.017];
  });
  b.blob([0, 0, 0], [0.05, 0.05, 0.05]);
  b.home();
  return b.done();
}
