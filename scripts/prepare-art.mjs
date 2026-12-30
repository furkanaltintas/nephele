/**
 * Kaynak tabloları keser, web boyutlarına indirir ve her tabaka için yırtık haritası üretir.
 *
 *   art-source/tanrilar/hera.jpg   -> public/art/hera.webp, hera-sm.webp, hera-tear.png, hera.json
 *   art-source/tanrilar/eirene.jpg -> public/art/eirene.webp (saydam fonlu heykel)
 *
 * Kullanım: npm run art            hepsi
 *           npm run art -- hera    yalnızca biri
 *
 * Yırtık haritası: her parça için işaretli uzaklık alanı (SDF) tek bir gri atlasa dizilir.
 * Son hücre, en yakın yırtığa olan uzaklıktır; yanma efekti oradan başlar.
 */
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE = path.join(ROOT, "art-source");
const OUT = path.join(ROOT, "public", "art");

const ASPECT = 0.8;
const CELL_W = 320;
const CELL_H = 400;
/** SDF değer aralığı, tabaka yüksekliği cinsinden. */
const RANGE = 0.06;
const SEAM_RANGE = 0.32;
const SEAM_STEP = 0.0135;

/* ---------- gürültü ---------- */

function hash(n, seed) {
  const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function noise1(x, seed) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return (hash(i, seed) * (1 - u) + hash(i + 1, seed) * u) * 2 - 1;
}

/** Kâğıt yırtığı: geniş salınım + kısa tırtık. */
function tearOffset(s, seed, wobble) {
  return (
    noise1(s * 4.2, seed) * 0.034 * wobble +
    noise1(s * 13, seed + 7) * 0.011 * wobble +
    noise1(s * 41, seed + 13) * 0.0042 +
    noise1(s * 120, seed + 29) * 0.0016
  );
}

/* ---------- kesikler ---------- */

/** Kesik: (x, y) noktasından geçen, `angle` derece yönlü, `of` parçasını ikiye bölen çizgi. */
function makeCut({ of, x, y, angle, wobble = 1 }, index) {
  const a = (angle * Math.PI) / 180;
  const dir = [Math.cos(a), Math.sin(a)];
  const nrm = [-dir[1], dir[0]];
  const origin = [x * ASPECT, y];
  const seed = index * 17 + 3;
  return {
    of,
    side(px, py) {
      const dx = px - origin[0];
      const dy = py - origin[1];
      const s = dx * dir[0] + dy * dir[1];
      return dx * nrm[0] + dy * nrm[1] - tearOffset(s, seed, wobble);
    },
    point(s) {
      const o = tearOffset(s, seed, wobble);
      return [origin[0] + dir[0] * s + nrm[0] * o, origin[1] + dir[1] * s + nrm[1] * o];
    },
    nrm,
  };
}

function insideSheet(px, py, seed) {
  const inset = 0.012;
  const l = inset + noise1(py * 9, seed) * 0.006 + noise1(py * 60, seed + 1) * 0.0022;
  const r = ASPECT - inset + noise1(py * 8, seed + 2) * 0.006 + noise1(py * 55, seed + 3) * 0.0022;
  const t = inset + noise1(px * 9, seed + 4) * 0.006 + noise1(px * 60, seed + 5) * 0.0022;
  const b = 1 - inset + noise1(px * 8, seed + 6) * 0.007 + noise1(px * 55, seed + 7) * 0.0022;
  return px > l && px < r && py > t && py < b;
}

/* ---------- uzaklık dönüşümü (Felzenszwalb) ---------- */

function edt1(f, n, d, v, z) {
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

function edt(mask, w, h) {
  const g = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = mask[i] ? 0 : 1e12;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1(f, w, d, v, z);
    for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]);
  }
  return g;
}

/* ---------- tabaka ---------- */

async function buildSheet({ name, source, crop, cuts, seed, sizes, tone }) {
  const file = path.join(SOURCE, source);
  for (const [suffix, height] of sizes) {
    let img = sharp(file, { limitInputPixels: false })
      .extract(crop)
      .resize({ height, width: Math.round(height * ASPECT), fit: "cover" });
    if (tone) img = img.modulate(tone);
    await img.webp({ quality: 80, effort: 6 }).toFile(path.join(OUT, `${name}${suffix}.webp`));
  }

  const SS = 2;
  const W = CELL_W * SS;
  const H = CELL_H * SS;
  const built = cuts.map(makeCut);
  const labelAt = (px, py) => {
    if (!insideSheet(px, py, seed)) return -1;
    let label = 0;
    built.forEach((c, i) => {
      if (label === c.of && c.side(px, py) > 0) label = i + 1;
    });
    return label;
  };

  const labels = new Int16Array(W * H);
  const count = cuts.length + 1;
  const stats = Array.from({ length: count }, () => ({ n: 0, x: 0, y: 0, box: [9, 9, -9, -9] }));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = ((x + 0.5) / W) * ASPECT;
      const py = (y + 0.5) / H;
      const l = labelAt(px, py);
      labels[y * W + x] = l;
      if (l < 0) continue;
      const s = stats[l];
      s.n++;
      s.x += px;
      s.y += py;
      s.box = [
        Math.min(s.box[0], px),
        Math.min(s.box[1], py),
        Math.max(s.box[2], px),
        Math.max(s.box[3], py),
      ];
    }
  }

  const cols = 4;
  const rows = Math.ceil((count + 1) / cols);
  const atlas = Buffer.alloc(cols * CELL_W * rows * CELL_H);
  const write = (cell, valueAt) => {
    const ox = (cell % cols) * CELL_W;
    const oy = Math.floor(cell / cols) * CELL_H;
    for (let y = 0; y < CELL_H; y++) {
      for (let x = 0; x < CELL_W; x++) {
        let sum = 0;
        for (let j = 0; j < SS; j++)
          for (let i = 0; i < SS; i++) sum += valueAt((y * SS + j) * W + x * SS + i);
        const v = Math.max(0, Math.min(1, sum / (SS * SS)));
        atlas[(oy + y) * cols * CELL_W + ox + x] = Math.round(v * 255);
      }
    }
  };

  const mask = new Uint8Array(W * H);
  for (let p = 0; p < count; p++) {
    for (let i = 0; i < mask.length; i++) mask[i] = labels[i] === p ? 1 : 0;
    const out = edt(mask, W, H);
    for (let i = 0; i < mask.length; i++) mask[i] = mask[i] ? 0 : 1;
    const inn = edt(mask, W, H);
    write(p, (i) => 0.5 + ((inn[i] - out[i]) / H / RANGE) * 0.5);
  }

  // En yakın yırtık
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const l = labels[i];
      const r = x + 1 < W ? labels[i + 1] : l;
      const d = y + 1 < H ? labels[i + W] : l;
      mask[i] = l >= 0 && ((r >= 0 && r !== l) || (d >= 0 && d !== l)) ? 1 : 0;
    }
  }
  const seam = edt(mask, W, H);
  write(count, (i) => seam[i] / H / SEAM_RANGE);

  await sharp(atlas, { raw: { width: cols * CELL_W, height: rows * CELL_H, channels: 1 } })
    .toColourspace("b-w")
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT, `${name}-tear.png`));

  // Yırtık boyunca örnek noktalar: kıvılcımlar buradan çıkar
  const r3 = (n) => Math.round(n * 1e4) / 1e4;
  const seams = built
    .map((c) => {
      const points = [];
      for (let s = -1.4; s < 1.4; s += SEAM_STEP) {
        const p = c.point(s);
        const reach = 0.016;
        const a = [p[0] - c.nrm[0] * reach, p[1] - c.nrm[1] * reach];
        const b = [p[0] + c.nrm[0] * reach, p[1] + c.nrm[1] * reach];
        const la = labelAt(...a);
        const lb = labelAt(...b);
        if (la < 0 || lb < 0 || la === lb) continue;
        points.push([r3(p[0]), r3(p[1]), r3(c.nrm[0]), r3(c.nrm[1]), la, lb]);
      }
      return points;
    })
    .filter((s) => s.length > 4);

  const meta = {
    aspect: ASPECT,
    cols,
    rows,
    range: RANGE,
    seamRange: SEAM_RANGE,
    pieces: stats.map((s) => ({
      center: [r3(s.x / s.n), r3(s.y / s.n)],
      box: s.box.map(r3),
      area: r3(s.n / (W * H)),
    })),
    seams,
  };
  await fs.writeFile(path.join(OUT, `${name}.json`), JSON.stringify(meta));
  console.log(name, count, "parça,", seams.length, "yırtık,", seams.flat().length, "nokta");
}

/* ---------- heykel ---------- */

/** Stüdyo fotoğrafındaki heykeli koyu fondan ayırır; en büyük aydınlık bölge heykeldir. */
async function cutStatue({ name, source, crop, height, threshold }) {
  const base = sharp(path.join(SOURCE, source)).extract(crop).resize({ height });
  const { data, info } = await base.clone().removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const lum = (i) => (data[i * 3] * 0.3 + data[i * 3 + 1] * 0.59 + data[i * 3 + 2] * 0.11) + (data[i * 3] - data[i * 3 + 2]) * 1.6;
  const on = Uint8Array.from({ length: w * h }, (_, i) => (lum(i) > threshold ? 1 : 0));
  const flood = (value, seeds) => {
    const seen = new Uint8Array(w * h);
    const stack = [...seeds];
    while (stack.length) {
      const i = stack.pop();
      if (seen[i] || on[i] !== value) continue;
      seen[i] = 1;
      const x = i % w;
      if (x > 0) stack.push(i - 1);
      if (x < w - 1) stack.push(i + 1);
      if (i >= w) stack.push(i - w);
      if (i < w * (h - 1)) stack.push(i + w);
    }
    return seen;
  };
  const rim = [];
  for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
  const outside = flood(0, rim);
  for (let i = 0; i < on.length; i++) on[i] = outside[i] ? 0 : 1;
  const body = flood(1, [Math.floor(h * 0.45) * w + Math.floor(w * 0.5)]);
  const alpha = await sharp(Buffer.from(body.map((v) => v * 255)), { raw: { width: w, height: h, channels: 1 } })
    .blur(2.2)
    .linear(2.4, -190)
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  await sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
    .webp({ quality: 82, alphaQuality: 90 })
    .toFile(path.join(OUT, `${name}.webp`));
  console.log(name, w, h);
}

const godSizes = [["", 1200]];
const only = process.argv.slice(2);
const wanted = (o) => only.length === 0 || only.includes(o.name);

const SHEETS = [
  {
    name: "hera",
    source: "tanrilar/hera.jpg",
    crop: { left: 270, top: 130, width: 1160, height: 1450 },
    seed: 5,
    tone: { brightness: 1.3, saturation: 1.05 },
    sizes: [
      ["", 1450],
      ["-sm", 1000],
    ],
    cuts: [
      { of: 0, x: 0.57, y: 0.47, angle: -9 },
      { of: 0, x: 0.3, y: 0.2, angle: 97 },
      { of: 0, x: 0.77, y: 0.2, angle: 72 },
      { of: 0, x: 0.52, y: 0.285, angle: 9, wobble: 0.7 },
      { of: 1, x: 0.64, y: 0.74, angle: 104 },
      { of: 1, x: 0.8, y: 0.68, angle: -24 },
      { of: 5, x: 0.3, y: 0.72, angle: 14 },
      { of: 2, x: 0.2, y: 0.24, angle: 32 },
      { of: 7, x: 0.34, y: 0.88, angle: 78 },
      { of: 5, x: 0.31, y: 0.58, angle: 118 },
    ],
  },
  {
    name: "athena",
    source: "tanrilar/athena.jpg",
    crop: { left: 400, top: 272, width: 2160, height: 2700 },
    seed: 41,
    sizes: godSizes,
    cuts: [
      { of: 0, x: 0.8, y: 0.3, angle: 74 },
      { of: 0, x: 0.35, y: 0.8, angle: 14 },
    ],
  },
  {
    name: "eos",
    source: "tanrilar/eos.jpg",
    crop: { left: 40, top: 16, width: 1040, height: 1300 },
    seed: 83,
    sizes: godSizes,
    cuts: [
      { of: 0, x: 0.5, y: 0.8, angle: -5 },
      { of: 0, x: 0.14, y: 0.3, angle: 82 },
    ],
  },
  {
    name: "zeus",
    source: "tanrilar/zeus.jpg",
    crop: { left: 930, top: 130, width: 1440, height: 1800 },
    seed: 61,
    sizes: godSizes,
    cuts: [
      { of: 0, x: 0.2, y: 0.22, angle: -58 },
      { of: 1, x: 0.6, y: 0.8, angle: -20 },
    ],
  },
  {
    name: "artemis",
    source: "tanrilar/artemis.jpg",
    crop: { left: 330, top: 420, width: 2000, height: 2500 },
    seed: 23,
    sizes: godSizes,
    tone: { brightness: 1.12 },
    cuts: [
      { of: 0, x: 0.86, y: 0.3, angle: 100 },
      { of: 0, x: 0.4, y: 0.86, angle: 10 },
    ],
  },
  {
    name: "afrodit",
    source: "tanrilar/afrodit.jpg",
    crop: { left: 4540, top: 170, width: 940, height: 1175 },
    seed: 37,
    sizes: godSizes,
    cuts: [
      { of: 0, x: 0.2, y: 0.3, angle: 70 },
      { of: 0, x: 0.7, y: 0.86, angle: -12 },
    ],
  },
];

const STATUE = {
  name: "eirene",
  source: "tanrilar/eirene.jpg",
  crop: { left: 640, top: 340, width: 1400, height: 3200 },
  height: 1200,
  threshold: 118,
};

await fs.mkdir(OUT, { recursive: true });
await Promise.all([...SHEETS.filter(wanted).map(buildSheet), ...(wanted(STATUE) ? [cutStatue(STATUE)] : [])]);
