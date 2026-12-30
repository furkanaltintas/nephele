import type { Vec3 } from "@/lib/scene";
import { MeshBuilder, rand } from "@/modules/olympus/mesh";
import { corinthian, cypress, shaft } from "@/modules/olympus/world";

/** The statue stands at (0, 0, 0) and the camera looks at it from -z. Units are metres. */
export interface StatueScene {
  height: number;
  /** Rotation around its own axis, radians */
  turn: number;
  /** Height of the base above the water or cloud surface */
  lift: number;
  /** Key light: direction it comes from and colour */
  key: Vec3;
  keyColor: Vec3;
  /** Light from behind that draws the edges */
  rim: Vec3;
  rimColor: Vec3;
  fillUp: Vec3;
  fillDown: Vec3;
  sky: readonly [top: Vec3, middle: Vec3, low: Vec3];
  /** Light source in the sky: direction, colour, disc (0 none, 1 moon) */
  lamp: Vec3;
  glow: Vec3;
  disc: number;
  /** cirrus, cumulus, cirrostratus, cirrocumulus */
  clouds: readonly [number, number, number, number];
  cloudLit: Vec3;
  cloudDark: Vec3;
  /** Waves on the water; at 0 the statue stands in a sea of clouds */
  water: number;
  mist: Vec3;
  /** Height and density of the mist */
  fog: readonly [height: number, density: number];
  rays: number;
  storm: number;
  /** Where the lightning strikes */
  strike?: Vec3;
  /** Path of the camera: start, middle and end of the scene */
  eye: readonly [Vec3, Vec3, Vec3];
  aim: readonly [Vec3, Vec3, Vec3];
  props?: (b: MeshBuilder) => void;
}

export type StatueId = "athena" | "zeus" | "artemis" | "aphrodite";

export const STATUES: Record<StatueId, StatueScene> = {
  // A temple corridor fading into the mist at dawn
  athena: {
    height: 4.4,
    turn: 0,
    lift: 0.05,
    key: [-0.72, 0.5, -0.42],
    keyColor: [2.5, 1.75, 1.15],
    rim: [0.55, 0.35, 0.8],
    rimColor: [0.9, 1.7, 2.3],
    fillUp: [0.2, 0.31, 0.42],
    fillDown: [0.2, 0.17, 0.15],
    sky: [[0.012, 0.055, 0.1], [0.06, 0.2, 0.28], [0.44, 0.31, 0.2]],
    lamp: [-0.2, 0.2, 1],
    glow: [1.0, 0.72, 0.42],
    disc: 0,
    clouds: [1, 0, 0, 0],
    cloudLit: [0.8, 0.6, 0.42],
    cloudDark: [0.13, 0.27, 0.35],
    water: 0.25,
    mist: [0.2, 0.23, 0.25],
    fog: [1.5, 0.16],
    rays: 0.9,
    storm: 0,
    eye: [[-1.0, 4.1, -2.3], [-1.0, 1.7, -5.6], [0.6, 1.1, -7.6]],
    aim: [[0, 3.95, 0], [0, 2.4, 0], [0, 2.5, 0]],
    props(b) {
      for (const side of [-1, 1])
        // The first column on the left would stand in front of the text
        for (let i = side < 0 ? 1 : 0; i < 6; i++) {
          const z = 1.5 + i * 3.6;
          const broken = rand(i * 3 + side) > 0.72 && i > 0;
          b.tone = 0.3 + 0.4 * rand(i + side * 5);
          b.at([side * 4.2, -0.2, z], { y: rand(i + side) * 3 });
          shaft(b, 7.2, 0.52, broken ? 3 + 2 * rand(i + 9) : undefined);
          if (!broken) corinthian(b, [side * 4.2, 7, z], 0.45);
        }
    },
  },
  // The middle of the storm; low sounds become lightning
  zeus: {
    height: 6.2,
    turn: 0,
    lift: -3.75,
    key: [0.95, 0.42, -0.28],
    keyColor: [1.5, 1.5, 1.7],
    rim: [-0.6, 0.45, 0.75],
    rimColor: [3.6, 1.7, 0.7],
    fillUp: [0.07, 0.1, 0.16],
    fillDown: [0.08, 0.075, 0.09],
    sky: [[0.012, 0.018, 0.035], [0.045, 0.07, 0.1], [0.24, 0.13, 0.085]],
    lamp: [-0.35, 0.14, 1],
    glow: [1.0, 0.44, 0.17],
    disc: 0,
    clouds: [0, 1, 0, 0],
    cloudLit: [0.62, 0.42, 0.33],
    cloudDark: [0.03, 0.04, 0.062],
    water: 0,
    mist: [0.085, 0.082, 0.1],
    fog: [1.0, 0.5],
    rays: 0.6,
    storm: 1,
    strike: [-3.08, 2.11, -0.44],
    eye: [[2.4, 2.0, -2.4], [1.3, 0.7, -5.0], [-0.8, 0.6, -6.4]],
    aim: [[0.4, 2.1, 0], [0, 1.5, 0], [0, 1.7, 0]],
  },
  // A still lake in the moonlight
  artemis: {
    height: 4.3,
    turn: 4.0,
    lift: 0.02,
    key: [-0.55, 0.62, -0.5],
    keyColor: [1.25, 1.5, 1.9],
    rim: [0.35, 0.55, 0.85],
    rimColor: [1.9, 2.2, 2.6],
    fillUp: [0.07, 0.1, 0.17],
    fillDown: [0.045, 0.055, 0.085],
    sky: [[0.004, 0.009, 0.025], [0.018, 0.038, 0.08], [0.1, 0.15, 0.2]],
    lamp: [-0.02, 0.43, 1],
    glow: [0.5, 0.62, 0.78],
    disc: 1,
    clouds: [0, 0, 1, 0],
    cloudLit: [0.4, 0.48, 0.58],
    cloudDark: [0.02, 0.035, 0.065],
    water: 0.12,
    mist: [0.05, 0.075, 0.12],
    fog: [0.9, 0.3],
    rays: 0.35,
    storm: 0,
    eye: [[-0.6, 3.4, -3.0], [0.4, 1.5, -6.2], [1.0, 1.1, -7.8]],
    aim: [[-0.4, 3.3, 0], [0, 2.2, 0], [0, 2.6, 0]],
    props(b) {
      for (let k = 0; k < 9; k++) {
        const side = k % 2 ? 1 : -1;
        cypress(b, [side * (4.4 + 3.4 * rand(k + 2)), -0.4, 4 + k * 1.7], 6 + 3.4 * rand(k), k, 0.6);
      }
    },
  },
  // Morning on the sea whose foam she was born from
  aphrodite: {
    height: 4.1,
    turn: 0,
    lift: -0.12,
    key: [0.7, 0.42, -0.5],
    keyColor: [1.75, 1.05, 0.8],
    rim: [-0.5, 0.3, 0.8],
    rimColor: [3.0, 1.45, 0.95],
    fillUp: [0.3, 0.33, 0.42],
    fillDown: [0.26, 0.19, 0.2],
    sky: [[0.07, 0.17, 0.27], [0.24, 0.22, 0.3], [0.62, 0.29, 0.2]],
    lamp: [-0.05, 0.075, 1],
    glow: [1.1, 0.62, 0.4],
    disc: 0.5,
    clouds: [0, 0, 0, 1],
    cloudLit: [0.95, 0.5, 0.36],
    cloudDark: [0.2, 0.16, 0.25],
    water: 1,
    mist: [0.42, 0.23, 0.2],
    fog: [0.6, 0.12],
    rays: 0.5,
    storm: 0,
    eye: [[1.4, 3.6, -2.4], [0.8, 1.3, -5.8], [-0.6, 0.8, -7.4]],
    aim: [[0, 3.6, 0], [0, 2.2, 0], [0, 2.3, 0]],
  },
};
