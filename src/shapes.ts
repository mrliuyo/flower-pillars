// Pure geometry helpers (no Pixi), shared by the drawing code and the tests.

/** Points of an ellipse centred on (cx, cy), rotated by rot. */
export function ellipsePts(cx: number, cy: number, rx: number, ry: number, rot: number, steps = 18): number[] {
  const out: number[] = [], c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push(cx + x * c - y * s, cy + x * s + y * c);
  }
  return out;
}

/** A pointed leaf from the origin along angle rot. */
export function leafPts(len: number, wid: number, rot: number): number[] {
  const out: number[] = [], c = Math.cos(rot), s = Math.sin(rot), steps = 10;
  const side = (sign: number) => {
    for (let i = 0; i <= steps; i++) {
      const t = sign > 0 ? i / steps : 1 - i / steps;
      const x = t * len, y = sign * Math.sin(t * Math.PI) * wid * (1 - t * 0.35);
      out.push(x * c - y * s, x * s + y * c);
    }
  };
  side(1); side(-1);
  return out;
}

/** easeOutBack: overshoots slightly, so blooms "pop" open. */
export function easeOutBack(t: number) {
  const c1 = 1.5, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
