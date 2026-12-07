import { describe, it, expect } from 'vitest';
import { FLOW, makeBands, makeBlobs, makeFlowerSpots, mulberry32 } from '../src/layout';
import { lerpColor } from '../src/palette';
import { ellipsePts, leafPts, easeOutBack } from '../src/shapes';

const W = 270, H = 750, COLORS = [1, 2, 3, 4];

describe('layout', () => {
  it('the same seed gives the same layout', () => {
    expect(makeBands(mulberry32(5), W, H, COLORS)).toEqual(makeBands(mulberry32(5), W, H, COLORS));
    expect(makeFlowerSpots(mulberry32(5), W, H, 10, 10, 20)).toEqual(makeFlowerSpots(mulberry32(5), W, H, 10, 10, 20));
  });

  it('flow points up and to the right, and is a unit vector', () => {
    expect(FLOW.x).toBeGreaterThan(0);
    expect(FLOW.y).toBeLessThan(0);
    expect(Math.hypot(FLOW.x, FLOW.y)).toBeCloseTo(1);
  });

  it('bands use only palette colours and never repeat a colour twice in a row', () => {
    const bands = makeBands(mulberry32(1), W, H, COLORS).filter(b => b.pts.length === 8);
    expect(bands.length).toBeGreaterThan(5);
    for (const b of bands) expect(COLORS).toContain(b.color);
    for (let i = 1; i < bands.length; i++) expect(bands[i].color).not.toBe(bands[i - 1].color);
  });

  it('bands cover every point of the face', () => {
    const bands = makeBands(mulberry32(2), W, H, COLORS).filter(b => b.pts.length === 8);
    const inside = (pts: number[], x: number, y: number) => {
      let hit = false;
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
        const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
      }
      return hit;
    };
    for (let x = 0; x <= W; x += 27) for (let y = 0; y <= H; y += 50)
      expect(bands.some(b => inside(b.pts, x, y)), `uncovered at ${x},${y}`).toBe(true);
  });

  it('flower spots stay on the face, and lower flowers open first', () => {
    const spots = makeFlowerSpots(mulberry32(3), W, H, 40, 10, 30);
    for (const s of spots) {
      expect(s.x).toBeGreaterThanOrEqual(0); expect(s.x).toBeLessThanOrEqual(W);
      expect(s.y).toBeGreaterThanOrEqual(0); expect(s.y).toBeLessThanOrEqual(H);
    }
    const low = spots.filter(s => s.y > H * 0.8), high = spots.filter(s => s.y < H * 0.2);
    const avg = (a: typeof spots) => a.reduce((n, s) => n + s.delay, 0) / a.length;
    expect(avg(low)).toBeLessThan(avg(high));
  });

  it('blobs are inside the face', () => {
    for (const b of makeBlobs(mulberry32(4), W, H, 20)) {
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x).toBeLessThanOrEqual(W);
      expect(b.r).toBeGreaterThan(0);
    }
  });
});

describe('drawing helpers', () => {
  it('ellipsePts returns the requested number of points on the ellipse', () => {
    const pts = ellipsePts(10, 20, 5, 3, 0, 12);
    expect(pts.length).toBe(24);
    for (let i = 0; i < pts.length; i += 2)
      expect(((pts[i] - 10) / 5) ** 2 + ((pts[i + 1] - 20) / 3) ** 2).toBeCloseTo(1);
  });
  it('leafPts starts and ends at the stem', () => {
    const pts = leafPts(40, 10, 0.7);
    expect(pts[0]).toBeCloseTo(0); expect(pts[1]).toBeCloseTo(0);
    expect(pts[pts.length - 2]).toBeCloseTo(0); expect(pts[pts.length - 1]).toBeCloseTo(0);
  });
  it('easeOutBack starts at 0, ends at 1, and overshoots in between', () => {
    expect(easeOutBack(0)).toBeCloseTo(0);
    expect(easeOutBack(1)).toBeCloseTo(1);
    expect(Math.max(...[0.6, 0.7, 0.8].map(easeOutBack))).toBeGreaterThan(1);
  });
  it('lerpColor blends channel by channel', () => {
    expect(lerpColor(0x000000, 0xffffff, 0.5)).toBe(0x808080);
    expect(lerpColor(0xff0000, 0x0000ff, 1)).toBe(0x0000ff);
  });
});
