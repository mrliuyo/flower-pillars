export type Kind = 'camellia' | 'tung';
export type Side = 'front' | 'back';

export interface FlowerPalette {
  /** Geometric colour blocks on the front. */
  bands: number[];
  /** Petal colours, outer ring first. */
  petals: number[];
  /** Highlight drawn on each petal. */
  highlight: number;
  /** Stamens / centre. */
  center: number;
  /** Lines radiating from the centre (tung flower). */
  vein: number;
  leaf: number;
}

export const PALETTE: Record<Kind, FlowerPalette> = {
  // 茶花: deep reds and pinks against leaf greens, a warm mustard accent
  camellia: {
    bands: [0xc8243c, 0xe8577a, 0xf2a2b5, 0x2f7d4f, 0x2ba39a, 0xf2b544, 0xf6ebdd, 0x7a1f3d],
    petals: [0xb81d36, 0xd93a58, 0xf07a95],
    highlight: 0xffc9d5,
    center: 0xf4c430,
    vein: 0xffe08a,
    leaf: 0x2f7d4f,
  },
  // 油桐花: white blossoms, fresh greens and sky blues, coral centres
  tung: {
    bands: [0x5dade2, 0x8cc63f, 0xf4d03f, 0x2e86ab, 0xa3d9a5, 0xffffff, 0xe85d75, 0x1f6f8b],
    petals: [0xffffff, 0xfbf7ef, 0xf3eee2],
    highlight: 0xffffff,
    center: 0xf4d03f,
    vein: 0xd9435e,
    leaf: 0x6aa84f,
  },
};

/** 藍染 indigo, from the deepest dip to the palest wash. */
export const INDIGO = [0x0f1b3d, 0x1b2f63, 0x2a4a8c, 0x4f7cc0, 0x9fbbe0, 0xdfe8f4];

export const NAMES: Record<Kind, { zh: string; hakka: string }> = {
  camellia: { zh: '茶花', hakka: 'ca faˋ' },
  tung: { zh: '油桐花', hakka: 'rhiu tung faˋ' },
};

export const CAPTION: Record<Kind, Record<Side, { title: string; text: string }>> = {
  camellia: {
    front: { title: '正面｜動能｜茶花', text: '茶花順著斜向的幾何色塊一路往上開，像被風推著不停生長。移動滑鼠改變風向，點橋柱讓新的花開出來。' },
    back: { title: '背面｜承載｜茶花 ca faˋ', text: '花瓣被靛藍暈染吃進去一部分，白化的地方露出底下的客家花布紋樣。茶花在這一面變得安靜，像被收進記憶裡。' },
  },
  tung: {
    front: { title: '正面｜動能｜油桐花', text: '成群的白色油桐花在斜向色塊之間上下錯落，跟著風的節奏流動。移動滑鼠改變風向，點橋柱讓新的花開出來。' },
    back: { title: '背面｜承載｜油桐花 rhiu tung faˋ', text: '五月雪落在藍染上：白色的花一朵朵飄下，靛藍暈開、局部白化，底下透出客家花布的紋樣。' },
  },
};

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * t), g = Math.round(ag + (bg - ag) * t), bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}
