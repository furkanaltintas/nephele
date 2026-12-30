import { loadImage, textureFromImage, type GL } from "@/lib/gl";

/** scripts/prepare-art.mjs çıktısı. Koordinatlar tabaka yüksekliği = 1 ölçeğindedir. */
export interface TearMap {
  aspect: number;
  cols: number;
  rows: number;
  range: number;
  seamRange: number;
  pieces: { center: [number, number]; box: [number, number, number, number]; area: number }[];
  /** [x, y, normal x, normal y, parça a, parça b] */
  seams: [number, number, number, number, number, number][][];
}

export interface Sheet {
  name: string;
  map: TearMap;
  art: WebGLTexture | null;
  tear: WebGLTexture | null;
}

export async function loadSheet(gl: GL, name: string, artFile: string): Promise<Sheet> {
  const [map, art, tear] = await Promise.all([
    fetch(`/art/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`${name} haritası yüklenemedi (${r.status})`);
      return r.json() as Promise<TearMap>;
    }),
    loadImage(`/art/${artFile}`),
    loadImage(`/art/${name}-tear.png`),
  ]);
  return {
    name,
    map,
    art: textureFromImage(gl, art, { mipmap: true }),
    tear: textureFromImage(gl, tear, { single: true }),
  };
}
