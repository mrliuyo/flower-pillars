// Pure layout generation: no Pixi here, so it can be unit-tested.

export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;
export const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng() * a.length)];
export const range = (rng: Rng, lo: number, hi: number) => lo + rng() * (hi - lo);

export interface Band { pts: number[]; color: number; alpha: number }
export interface Spot { x: number; y: number; r: number; rot: number; delay: number; leaf: boolean }

/** Direction the front design "flows": up and to the right. */
export const FLOW = (() => { const x = 1, y = -1.7, l = Math.hypot(x, y); return { x: x / l, y: y / l }; })();

/**
 * Diagonal colour bands (parallelograms) that together cover the w×h face, plus a few
 * triangular shards on top. Each band runs along FLOW; bands are stacked across it.
 */
export function makeBands(rng: Rng, w: number, h: number, colors: readonly number[]): Band[] {
  const px = -FLOW.y, py = FLOW.x;                 // perpendicular to the flow
  const diag = Math.hypot(w, h);
  const cx = w / 2, cy = h / 2;
  const out: Band[] = [];
  let s = -diag / 2 - 20;
  let prev = -1;
  while (s < diag / 2 + 20) {
    const width = range(rng, 34, 120);
    let color = pick(rng, colors);
    if (color === prev) color = colors[(colors.indexOf(color) + 1) % colors.length];
    prev = color;
    // the band is the strip between s and s+width across the flow, long enough to cross the face
    const a0 = s, a1 = s + width + 1;              // +1 overlap hides hairline gaps
    const L = diag;
    const p = (a: number, l: number) => [cx + px * a + FLOW.x * l, cy + py * a + FLOW.y * l];
    out.push({ pts: [...p(a0, -L), ...p(a1, -L), ...p(a1, L), ...p(a0, L)], color, alpha: 1 });
    s += width;
  }
  // shards: sharp triangles pointing along the flow, for the "geometric" feel
  const shards = 9 + Math.floor(rng() * 6);
  for (let i = 0; i < shards; i++) {
    const x = range(rng, 0, w), y = range(rng, 0, h), len = range(rng, 60, 170), wid = range(rng, 18, 50);
    const tipX = x + FLOW.x * len, tipY = y + FLOW.y * len;
    out.push({
      pts: [x + px * wid, y + py * wid, x - px * wid, y - py * wid, tipX, tipY],
      color: pick(rng, colors), alpha: range(rng, 0.65, 0.95),
    });
  }
  return out;
}

/**
 * Flower positions along a few streams that climb the face following FLOW, so the blooms
 * read as growing upward. Delay grows with height: the bottom opens first.
 */
export function makeFlowerSpots(rng: Rng, w: number, h: number, count: number, rMin: number, rMax: number): Spot[] {
  const spots: Spot[] = [];
  const streams = 3;
  for (let k = 0; k < count; k++) {
    const stream = k % streams;
    const t = 0.04 + 0.93 * ((k + rng()) / count); // 0 bottom → 1 top, spread evenly by height
    const y = h * (1 - t);
    const slope = -FLOW.x / FLOW.y;                // x gained per unit of height
    const x0 = (stream + 0.5) * (w / streams) - (h * slope) / 2;
    let x = x0 + t * h * slope + range(rng, -w * 0.12, w * 0.12);
    x = ((x % w) + w) % w;                         // wrap around the pillar
    const r = range(rng, rMin, rMax) * (0.75 + 0.35 * t);
    spots.push({ x, y, r, rot: range(rng, 0, Math.PI * 2), delay: 120 + t * 1400 + range(rng, 0, 220), leaf: rng() < 0.6 });
  }
  return spots.sort((a, b) => a.r - b.r);         // small ones behind big ones
}

/**
 * Irregular blobs used for 白化 (bleached) patches on the back. The outline wobbles with a few
 * sine harmonics, so the patches read as dye resist rather than perfect circles.
 */
export function makeBlobs(rng: Rng, w: number, h: number, count: number) {
  return Array.from({ length: count }, () => {
    const x = range(rng, 0, w), y = range(rng, h * 0.12, h * 0.95), r = range(rng, 34, 92);
    const harm = [2, 3, 5].map(n => ({ n, amp: range(rng, 0.05, 0.16), ph: range(rng, 0, Math.PI * 2) }));
    const outline = (scale: number) => {
      const pts: number[] = [];
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const k = 1 + harm.reduce((s, hm) => s + hm.amp * Math.sin(a * hm.n + hm.ph), 0);
        pts.push(x + Math.cos(a) * r * k * scale, y + Math.sin(a) * r * k * scale * 1.25);
      }
      return pts;
    };
    return { x, y, r, outline };
  });
}
