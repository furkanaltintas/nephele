import type { Bands } from "@/modules/audio/bands";
import type { TearMap } from "./sheet";

export type Mat4 = Float32Array;

/** Bir tabakanın sahnedeki durumu. Dünya ölçüsü: ekran yüksekliği = 2 birim. */
export interface SheetPose {
  x: number;
  y: number;
  /** Tabaka yüksekliği, dünya birimi */
  scale: number;
  /** 0 = parçalar birleşik */
  spread: number;
  tilt: number;
  fade: number;
}

export interface PoseContext {
  time: number;
  bands: Bands;
  pointer: readonly [number, number];
  /** 0 ise kendiliğinden hareket yok (azaltılmış hareket) */
  motion: number;
}

function rand(i: number, k: number) {
  const x = Math.sin(i * 91.7 + k * 47.3 + 1.3) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

export function compose(x: number, y: number, z: number, rx: number, ry: number, rz: number, out: Mat4): Mat4 {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  out[0] = cy * cz;
  out[1] = sx * sy * cz + cx * sz;
  out[2] = -cx * sy * cz + sx * sz;
  out[3] = 0;
  out[4] = -cy * sz;
  out[5] = -sx * sy * sz + cx * cz;
  out[6] = cx * sy * sz + sx * cz;
  out[7] = 0;
  out[8] = sy;
  out[9] = -sx * cy;
  out[10] = cx * cy;
  out[11] = 0;
  out[12] = x;
  out[13] = y;
  out[14] = z;
  out[15] = 1;
  return out;
}

export function transform(m: Mat4, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

export interface PieceState {
  model: Mat4;
  z: number;
  curl: number;
  curlDir: [number, number];
}

/** Parçanın evinden ne kadar ve nasıl uzaklaştığını hesaplar. spread = 0 iken tam yerindedir. */
export function posePiece(map: TearMap, i: number, pose: SheetPose, ctx: PoseContext, out: PieceState): PieceState {
  const { center } = map.pieces[i];
  const s = pose.spread;
  const hx = center[0] - map.aspect / 2;
  const hy = 0.5 - center[1];
  const len = Math.hypot(hx, hy) || 1;
  const near = Math.min(1, s * 4);
  const loose = s * (1 + 0.35 * rand(i, 1));

  const band = [ctx.bands.low, ctx.bands.mid, ctx.bands.high][i % 3];
  const t = ctx.time * ctx.motion;
  const drift = near * ctx.motion;
  const shake = band * (0.012 + near * 0.05);

  let x = pose.x + (hx + (hx / len) * loose * 0.62 + rand(i, 2) * loose * 0.16) * pose.scale;
  let y = pose.y + (hy + (hy / len) * loose * 0.5 + rand(i, 3) * loose * 0.18) * pose.scale;
  x += Math.sin(t * 0.5 + i * 2.1) * 0.011 * drift + (hx / len) * shake;
  y += Math.cos(t * 0.43 + i * 1.7) * 0.015 * drift + (hy / len) * shake;

  // İmleç yakındaki parçayı hafifçe iter
  const dx = x - ctx.pointer[0];
  const dy = y - ctx.pointer[1];
  const push = Math.exp(-(dx * dx + dy * dy) * 6) * 0.05 * near;
  x += dx * push * 2;
  y += dy * push * 2;

  const z = near * (0.05 + 0.12 * rand(i, 4)) + s * 0.24 * rand(i, 5) + push;
  const rx = rand(i, 6) * Math.min(s, 1.4) * 0.75 + Math.sin(t * 0.6 + i) * 0.035 * drift + shake * 0.9 - ctx.pointer[1] * 0.05 + pose.tilt * 0.3;
  const ry = rand(i, 7) * Math.min(s, 1.4) * 0.85 + Math.cos(t * 0.52 + i * 1.3) * 0.045 * drift + ctx.pointer[0] * 0.07 + pose.tilt;
  const rz = rand(i, 8) * s * 0.42 + Math.sin(t * 0.37 + i * 2.7) * 0.012 * drift;

  compose(x, y, z, rx, ry, rz, out.model);
  out.z = z;
  out.curl = near * (0.42 + 0.38 * rand(i, 9)) + shake * 5 * near;
  const a = rand(i, 10) * Math.PI;
  out.curlDir = [Math.cos(a), Math.sin(a)];
  return out;
}
