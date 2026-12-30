import type { WindMix } from "@/modules/audio/wind";
import { KINGDOMS, type KingdomId } from "@/modules/kingdoms";
import type { OlymposState } from "@/modules/olympos/pass";
import type { SheetPose } from "@/modules/paper/pose";
import type { RGB } from "@/modules/sky/renderer";
import type { StatueState } from "@/modules/statues/pass";
import type { StatueId } from "@/modules/statues/scenes";

/**
 * Hikâyenin tek doğruluk kaynağı. Yolculuktaki yer bir "vuruş" sayısıdır,
 * bu dosya o vuruştaki bütün sahneyi üretir. Durum tutmaz; bu yüzden geri
 * gidince her şey aynı yoldan geri döner.
 */
const GOD_BEATS = { kagit: 1.05, heykel: 1.35 };

export type SceneId = "acilis" | "kura" | KingdomId | "birlesme" | "yanis" | "nephele" | "kapi" | "avlu" | "olympos";

export interface Scene {
  id: SceneId;
  /** Ekran okuyucuya ve ilerleme çubuğuna söylenen ad */
  label: string;
  from: number;
  to: number;
}

const after = (parts: readonly [SceneId, string, number][], start: number) => {
  let at = start;
  return parts.map(([id, label, beats]): Scene => ({ id, label, from: at, to: (at = Math.round((at + beats) * 1000) / 1000) }));
};

export const SCENES: readonly Scene[] = after(
  [
    ["acilis", "Açılış", 1],
    ["kura", "Kura", 1.05],
    ...KINGDOMS.map((k) => [k.id, k.god, GOD_BEATS[k.form]] as [SceneId, string, number]),
    ["birlesme", "Ateş", 1.5],
    ["yanis", "Kâğıt yanıyor", 1.1],
    ["nephele", "Nephele", 1.1],
    ["kapi", "Olympos’un kapısı", 1.7],
    ["avlu", "Eirene’nin avlusu", 1.4],
    ["olympos", "Olympos", 1.2],
  ],
  0,
);
export const LAST_BEAT = SCENES[SCENES.length - 1].to;
export const scene = (id: SceneId) => SCENES.find((s) => s.id === id)!;
export const sceneAt = (beat: number) => SCENES.find((s) => beat < s.to) ?? SCENES[SCENES.length - 1];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);

type Key<T> = readonly [beat: number, value: T];

function locate<T>(keys: readonly Key<T>[], beat: number) {
  let i = 0;
  while (i < keys.length - 2 && beat > keys[i + 1][0]) i++;
  const [a, b] = [keys[i], keys[Math.min(i + 1, keys.length - 1)]];
  return { a: a[1], b: b[1], t: b[0] > a[0] ? ease(clamp((beat - a[0]) / (b[0] - a[0]))) : 0 };
}

export function track(keys: readonly Key<number>[], beat: number) {
  const { a, b, t } = locate(keys, beat);
  return a + (b - a) * t;
}

/** Duraksız geçen eğri: kamera ara noktalarda yavaşlamaz (Catmull-Rom). */
function glide(keys: readonly Key<readonly number[]>[], beat: number) {
  let i = 0;
  while (i < keys.length - 2 && beat > keys[i + 1][0]) i++;
  const p = (k: number) => keys[clamp(k, 0, keys.length - 1)];
  const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  const span = p2[0] - p1[0];
  const t = clamp((beat - p1[0]) / span);
  return p1[1].map((_, c) => {
    const m1 = p2 === p0 ? 0 : ((p2[1][c] - p0[1][c]) / (p2[0] - p0[0])) * span;
    const m2 = p3 === p1 ? 0 : ((p3[1][c] - p1[1][c]) / (p3[0] - p1[0])) * span;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1][c] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[1][c] + (t3 - t2) * m2;
  }) as [number, number, number];
}

const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** saçak, küme, katman, nimbus, tül, yumak */
export type Kinds = readonly [number, number, number, number, number, number];

interface Weather {
  kind: Kinds;
  top: RGB;
  horizon: RGB;
  light: RGB;
  shade: RGB;
}

const weather = (kind: Kinds, top: string, horizon: string, light: string, shade: string): Weather => ({
  kind,
  top: hex(top),
  horizon: hex(horizon),
  light: hex(light),
  shade: hex(shade),
});

const GOD_SKY: Record<KingdomId, readonly [string, string, string, string]> = {
  athena: ["#123a4a", "#8a8f7c", "#e8d8c0", "#2c5565"],
  eos: ["#a98f9c", "#f3cdb4", "#fbe9d6", "#b98a8e"],
  zeus: ["#1c2633", "#6b5049", "#cfae98", "#2b2f3d"],
  artemis: ["#25304a", "#6f83a0", "#dfe6ea", "#55698a"],
  afrodit: ["#35607c", "#b87f78", "#f0c8b4", "#7a5f78"],
};

const F = scene("birlesme").from;
const B = scene("yanis").from;
const N = scene("nephele").from;
const K = scene("kapi").from;
const A = scene("avlu").from;
const O = scene("olympos").from;

const SKY: Key<Weather>[] = [
  [0, weather([0, 1, 0, 0, 0, 0], "#7fae9f", "#dcd9c2", "#f7e4d9", "#b98893")],
  [1.7, weather([0.2, 0.8, 0, 0, 0, 0], "#7aa99f", "#d5dcc9", "#f8e8de", "#b48f98")],
  ...KINGDOMS.flatMap((k): Key<Weather>[] => {
    const s = scene(k.id);
    const w = weather(k.weather, ...GOD_SKY[k.id]);
    return [
      [s.from + 0.24, w],
      [s.to - 0.19, w],
    ];
  }),
  [F + 0.6, weather([0, 0.55, 0, 0.45, 0, 0], "#4d5b70", "#a9837f", "#d9b0a6", "#4d3a5c")],
  [B + 0.2, weather([0, 0.2, 0, 0.8, 0, 0], "#231a33", "#6d3f4b", "#b9837f", "#33213e")],
  [B + 0.9, weather([0, 0, 0, 1, 0, 0], "#141b2b", "#3c5560", "#c2d1ca", "#1d2438")],
  [LAST_BEAT, weather([0, 0, 0, 1, 0, 0], "#16202f", "#4c6b71", "#d5e2da", "#22304a")],
];

/** Kamera yolu, metre. Kapı z = 0'da, merdiven önünde, avlu arkasındadır. */
const CAMERA: Key<readonly [number, number, number]>[] = [
  [K - 0.4, [-3.6, -1.9, -21]],
  [K + 0.5, [-2.0, -1.2, -15.5]],
  [K + 1.2, [-0.4, 1.0, -9.2]],
  [A, [0, 1.75, -3.4]],
  [A + 0.5, [0, 1.75, 2.2]],
  [A + 1.1, [0.9, 1.9, 5.6]],
  [O + 0.4, [0.5, 5.4, 9.6]],
  [LAST_BEAT, [0, 8.6, 13.5]],
];
const AIM: Key<readonly [number, number, number]>[] = [
  [K - 0.4, [0, 5.4, 0]],
  [K + 0.5, [0, 4.9, 0]],
  [K + 1.2, [0, 3.6, 0]],
  [A, [0, 3.0, 10]],
  [A + 0.5, [0, 2.9, 20]],
  [A + 1.1, [0, 2.9, 25]],
  [O + 0.4, [0, 6.4, 34]],
  [LAST_BEAT, [0, 10.6, 44]],
];

export interface Frame {
  sky: Weather & { rain: number; portrait: number };
  hera: SheetPose;
  /** Parçalar birleşirken yarıklarda yanan ateş */
  forge: number;
  /** Kâğıdın bütünüyle yanması */
  burn: number;
  gods: { id: KingdomId; pose: SheetPose }[];
  olympos: OlymposState;
  statue: StatueState | null;
  wind: WindMix;
  /** Yazı koyu zeminde mi duruyor */
  night: boolean;
}

/** `view` = ekran eni / boyu */
export function sampleStory(beat: number, view: number): Frame {
  const narrow = view < 0.9;
  const w = locate(SKY, beat);
  const sky: Frame["sky"] = {
    kind: w.a.kind.map((k, i) => k + (w.b.kind[i] - k) * w.t) as unknown as Kinds,
    top: mix(w.a.top, w.b.top, w.t),
    horizon: mix(w.a.horizon, w.b.horizon, w.t),
    light: mix(w.a.light, w.b.light, w.t),
    shade: mix(w.a.shade, w.b.shade, w.t),
    rain: track([[B + 0.8, 0], [N + 0.35, 1], [K, 1]], beat),
    portrait: track([[B + 0.12, 0], [B + 0.95, 1]], beat),
  };

  const fit = Math.min(narrow ? 1.3 : 1.72, (view * 2 * 0.98) / 0.8);
  // Dar ekranda yazı resmin altında durur, resim ona yer açar
  const shrink = narrow ? track([[F - 0.2, 1], [F, 0.86], [B, 0.86], [B + 0.3, 1]], beat) : 1;
  const hera: SheetPose = {
    x: narrow ? 0 : view * track([[F, 0.3], [B - 0.25, 0.3], [B + 0.15, 0]], beat) * (beat < 4 ? 0 : 1),
    y: narrow
      ? track([[0, -0.1], [1, 0.1], [F, 0.36], [B - 0.2, 0.36], [B + 0.2, 0.16]], beat)
      : track([[0, -0.42], [1.2, -0.1], [F, 0], [B + 0.7, 0], [N + 0.35, 0.24]], beat),
    scale: fit * shrink * track([[0, 0.98], [1, 1.02], [F, 1], [B, 1.04], [N, 1.14]], beat),
    spread: track([[0, 0.17], [0.7, 0.24], [2.0, 2.6], [F - 0.05, 1.7], [F + 0.45, 0.36], [F + 1.2, 0]], beat),
    tilt: track([[0, 0], [2, 0.3], [F - 0.1, -0.5], [F + 0.7, 0]], beat),
    fade: beat < 4 ? track([[1.85, 1], [2.1, 0]], beat) : track([[F - 0.12, 0], [F + 0.08, 1]], beat),
  };

  const godScale = narrow ? Math.min(1.12, fit * 0.88) : Math.min(1.62, view * 1.05);
  const gods = KINGDOMS.flatMap((k, i) => {
    if (k.form !== "kagit") return [];
    const s = scene(k.id);
    const local = (beat - s.from) / (s.to - s.from);
    const side = i % 2 ? -1 : 1;
    const enter = track([[-0.16, 1], [0.24, 0]], local);
    const leave = track([[0.78, 0], [1.14, 1]], local);
    const pose: SheetPose = {
      x: narrow ? 0 : side * view * 0.4 + side * enter * 0.3,
      y: (narrow ? 0.85 - godScale / 2 : 0.02) - enter * 2.1 + leave * 2.2,
      scale: godScale,
      spread: 0.05 + enter * 0.5 + leave * 0.6,
      tilt: side * (enter * 0.7 - leave * 0.7),
      fade: enter > 0.995 || leave > 0.995 ? 0 : 1,
    };
    return [{ id: k.id, pose }];
  });

  // Gök iki sahne arasında kapanır, heykel bulutların arkasından çıkar
  const at = KINGDOMS.findIndex((k) => k.form === "heykel" && beat > scene(k.id).from && beat < scene(k.id).to);
  let statue: StatueState | null = null;
  if (at >= 0) {
    const s = scene(KINGDOMS[at].id);
    statue = {
      id: KINGDOMS[at].id as StatueId,
      presence: track([[s.from, 0], [s.from + 0.3, 1], [s.to - 0.2, 1], [s.to, 0]], beat),
      t: (beat - s.from) / (s.to - s.from),
      text: narrow ? 0 : at % 2 ? 1 : -1,
    };
  }

  const kind = sky.kind;
  const presence = track([[K - 0.3, 0], [K + 0.12, 1]], beat);
  const outdoors = 1 - presence;
  return {
    sky,
    hera,
    forge: track([[F, 0], [F + 0.4, 1], [B, 0.85]], beat),
    burn: track([[B, 0], [N + 0.1, 1]], beat),
    gods,
    olympos: {
      presence,
      eye: glide(CAMERA, beat),
      aim: glide(AIM, beat),
      door: track([[K + 0.75, 0], [A - 0.05, 1]], beat),
    },
    statue,
    wind: {
      sacak: (kind[0] + kind[4] * 0.6 + kind[5] * 0.4) * outdoors + track([[A, 0], [O, 0.5]], beat),
      kume: (kind[1] * 0.8 + kind[5] * 0.3 + kind[3] * 0.6) * outdoors + track([[K, 0], [K + 0.8, 0.35], [A + 0.3, 0.1]], beat),
      katman: (kind[2] + kind[4] * 0.5) * outdoors + track([[K, 0], [A, 0.6]], beat),
      fire: track([[F, 0], [F + 0.4, 0.8], [B + 0.3, 1], [N, 0]], beat) + track([[K, 0], [K + 0.6, 0.25], [A + 0.4, 0]], beat),
      rain: sky.rain * outdoors,
    },
    night: (statue !== null && statue.presence > 0.3) || beat > F + 0.25,
  };
}

/** Sahne yazısının görünürlüğü ve kendi içindeki ilerlemesi */
export function sceneText(id: SceneId, beat: number) {
  const index = SCENES.findIndex((x) => x.id === id);
  const s = SCENES[index];
  const t = (beat - s.from) / (s.to - s.from);
  const enter = index === 0 ? 1 : ease(clamp((t - 0.08) / 0.2));
  const leave = index === SCENES.length - 1 ? 0 : ease(clamp((t - 0.8) / 0.18));
  return { t: clamp(t), enter, leave, visible: enter * (1 - leave) > 0.01 };
}

/** Yazının tam okunduğu aralık. Yolculuk durunca en yakın durağa kayar. */
export function restZone(s: Scene): [number, number] {
  const len = s.to - s.from;
  const first = s === SCENES[0];
  const last = s === SCENES[SCENES.length - 1];
  return [first ? s.from : s.from + len * (last ? 0.75 : 0.32), last ? s.to : s.from + len * (first ? 0.6 : 0.76)];
}
