import { Container, Graphics } from 'pixi.js';
import type { FlowerPalette, Kind } from './palette';
import { ellipsePts, leafPts } from './shapes';

export { ellipsePts, leafPts, easeOutBack } from './shapes';

/** 茶花: layered rounded petals, a gold stamen crown. */
function drawCamellia(g: Graphics, r: number, p: FlowerPalette) {
  const rings = [{ n: 6, d: 0.5, rx: 0.56, ry: 0.46, off: 0 }, { n: 5, d: 0.3, rx: 0.42, ry: 0.36, off: 0.5 }, { n: 5, d: 0.14, rx: 0.3, ry: 0.26, off: 0.2 }];
  rings.forEach((ring, k) => {
    for (let i = 0; i < ring.n; i++) {
      const a = ((i + ring.off) / ring.n) * Math.PI * 2;
      const cx = Math.cos(a) * r * ring.d, cy = Math.sin(a) * r * ring.d;
      g.poly(ellipsePts(cx, cy, r * ring.rx, r * ring.ry, a)).fill(p.petals[k]);
      // a lighter sliver toward the tip gives each petal some volume
      const hx = Math.cos(a) * r * (ring.d + ring.rx * 0.45), hy = Math.sin(a) * r * (ring.d + ring.rx * 0.45);
      g.poly(ellipsePts(hx, hy, r * ring.rx * 0.38, r * ring.ry * 0.3, a)).fill({ color: p.highlight, alpha: 0.28 });
    }
  });
  g.circle(0, 0, r * 0.17).fill(p.center);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, d = r * (0.13 + (i % 2) * 0.06);
    g.circle(Math.cos(a) * d, Math.sin(a) * d, Math.max(1.2, r * 0.035)).fill(p.vein);
  }
}

/** 油桐花: five white petals, coral veins running out of a yellow eye. */
function drawTung(g: Graphics, r: number, p: FlowerPalette) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const cx = Math.cos(a) * r * 0.48, cy = Math.sin(a) * r * 0.48;
    g.poly(ellipsePts(cx, cy, r * 0.52, r * 0.34, a)).fill(p.petals[i % p.petals.length]).stroke({ width: Math.max(1, r * 0.025), color: 0xd8d0c2, alpha: 0.9 });
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    for (const da of [-0.18, 0, 0.18]) {
      const len = r * (da === 0 ? 0.5 : 0.38);
      g.moveTo(0, 0).lineTo(Math.cos(a + da) * len, Math.sin(a + da) * len);
    }
  }
  g.stroke({ width: Math.max(1, r * 0.04), color: p.vein, alpha: 0.85 });
  g.circle(0, 0, r * 0.11).fill(p.center);
}

export class Flower extends Container {
  /** Seconds offset for the sway so flowers don't move in lockstep. */
  phase = Math.random() * Math.PI * 2;
  baseRot = 0;
  bloomAt = 0;   // ms timestamp when the bloom animation starts
  grown = 0;     // 0..1 bloom progress

  constructor(kind: Kind, r: number, p: FlowerPalette, withLeaf: boolean) {
    super();
    if (withLeaf) {
      const leaves = new Graphics();
      const a = Math.random() * Math.PI * 2;
      leaves.poly(leafPts(r * 1.35, r * 0.4, a)).fill(p.leaf);
      leaves.poly(leafPts(r * 1.1, r * 0.34, a + 2.3)).fill({ color: p.leaf, alpha: 0.85 });
      this.addChild(leaves);
    }
    const g = new Graphics();
    kind === 'camellia' ? drawCamellia(g, r, p) : drawTung(g, r, p);
    this.addChild(g);
    this.scale.set(0);
  }
}
