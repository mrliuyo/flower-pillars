import { Application, BlurFilter, Container, type FederatedPointerEvent, Graphics, Rectangle, type Ticker } from 'pixi.js';
import { easeOutBack, ellipsePts, Flower } from './flowers';
import { FLOW, makeBands, makeBlobs, makeFlowerSpots, mulberry32, range, type Rng } from './layout';
import { CAPTION, INDIGO, lerpColor, PALETTE, type Kind, type Side } from './palette';

// Logical canvas size; CSS scales it to fit the page.
const W = 720, H = 960;
// The pillar, in stage coordinates.
const PX = 225, PW = 270, PY = 118, PH = 750;
const GROUND = PY + PH - 8;
const MAX_PARTICLES = 70;
const MAX_FLOWERS = 90;

interface Particle { g: Graphics; x: number; y: number; vx: number; vy: number; vr: number; life: number; max: number }

export class PillarArt {
  private app = new Application();
  private ac = new AbortController();
  private face = new Container();        // pivot for the flip; holds mask + content
  private content = new Container();     // masked to the pillar shape
  private art = new Container();         // rebuilt for every kind/side/seed
  private bloomLayer = new Container();
  private fx = new Container();          // particles, drawn above everything
  private particles: Particle[] = [];
  private kind: Kind = 'camellia';
  private side: Side = 'front';
  private seed = Math.floor(Math.random() * 1e9);
  private wind = 0.15;
  private flip: { t0: number; to: Side; swapped: boolean } | null = null;
  private ui!: { kind: Record<Kind, HTMLButtonElement>; side: Record<Side, HTMLButtonElement>; capTitle: HTMLElement; capText: HTMLElement };
  private ready = false;
  private destroyed = false;

  constructor(private root: HTMLElement) {}

  async mount() {
    await this.app.init({ width: W, height: H, background: 0x121212, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true });
    if (this.destroyed) { this.app.destroy(true, { children: true }); return; }
    this.ready = true;
    this.root.append(this.app.canvas);
    this.buildUI();

    const stage = this.app.stage;
    stage.addChild(this.drawBackdrop());

    const mask = new Graphics().roundRect(-PW / 2, 0, PW, PH, 16).fill(0xffffff);
    this.face.position.set(PX + PW / 2, PY);
    this.face.addChild(mask, this.content);
    this.content.mask = mask;
    this.content.position.set(-PW / 2, 0);
    this.content.addChild(this.art, this.drawShading());
    stage.addChild(this.face, this.drawDeck(), this.fx);

    stage.eventMode = 'static';
    stage.hitArea = new Rectangle(0, 0, W, H);
    stage.on('pointermove', this.onMove);
    stage.on('pointertap', this.onTap);
    this.app.ticker.add(this.tick);

    this.rebuild();
  }

  // ---------- UI ----------

  private buildUI() {
    const sig = { signal: this.ac.signal };
    const mk = (label: string, fn: () => void) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.addEventListener('click', fn, sig); return b;
    };
    const segKind = document.createElement('div'); segKind.className = 'seg';
    const kind = { camellia: mk('茶花', () => this.setKind('camellia')), tung: mk('油桐花', () => this.setKind('tung')) };
    segKind.append(kind.camellia, kind.tung);
    const segSide = document.createElement('div'); segSide.className = 'seg';
    const side = { front: mk('正面・動能', () => this.setSide('front')), back: mk('背面・承載', () => this.setSide('back')) };
    segSide.append(side.front, side.back);
    const bar1 = document.createElement('div'); bar1.className = 'bar'; bar1.append(segKind, segSide);
    const bar2 = document.createElement('div'); bar2.className = 'bar';
    bar2.append(mk('換一種排列', () => { this.seed = Math.floor(Math.random() * 1e9); this.rebuild(); }), mk('下載圖片', () => void this.download()));

    const cap = document.createElement('div'); cap.className = 'cap';
    const capTitle = document.createElement('b'), capText = document.createElement('p');
    cap.append(capTitle, capText);
    const help = document.createElement('p'); help.className = 'help';
    help.textContent = '移動滑鼠（手機用手指滑）改變風向；點橋柱會開出新的花。';
    const credit = document.createElement('p'); credit.className = 'credit';
    credit.innerHTML = '主題靈感：<a href="https://iwm-graffiti.com/" target="_blank" rel="noopener">新竹香山風火輪公園橋墩彩繪 07–08（IWM／愛綸藝術設計）</a>的「茶花 × 油桐花」。本頁所有圖像都是程式即時生成的原創作品，不是原作的重製。';
    this.root.append(bar1, bar2, cap, help, credit);
    this.ui = { kind, side, capTitle, capText };
  }

  private syncUI() {
    for (const k of ['camellia', 'tung'] as Kind[]) this.ui.kind[k].setAttribute('aria-pressed', String(k === this.kind));
    for (const s of ['front', 'back'] as Side[]) this.ui.side[s].setAttribute('aria-pressed', String(s === this.side));
    const c = CAPTION[this.kind][this.side];
    this.ui.capTitle.textContent = c.title;
    this.ui.capText.textContent = c.text;
  }

  private setKind(k: Kind) { if (k === this.kind || this.flip) return; this.kind = k; this.rebuild(); }
  private setSide(s: Side) {
    if (s === this.side || this.flip) return;
    this.flip = { t0: performance.now(), to: s, swapped: false };   // the tick handles the turn-around
  }

  private async download() {
    const url = await this.app.renderer.extract.base64({ target: this.app.stage, frame: new Rectangle(0, 0, W, H) });
    const a = document.createElement('a');
    a.href = url; a.download = `花開橋柱-${this.kind === 'camellia' ? '茶花' : '油桐花'}-${this.side === 'front' ? '正面' : '背面'}.png`;
    a.click();
  }

  // ---------- static scenery ----------

  private drawBackdrop() {
    const g = new Graphics();
    for (let y = 0; y < GROUND; y += 6) {
      const t = y / GROUND;
      g.rect(0, y, W, 6).fill(t < 0.7 ? lerpColor(0x8fbfe0, 0xd7e6ee, t / 0.7) : lerpColor(0xd7e6ee, 0xf2dfc4, (t - 0.7) / 0.3));
    }
    // distant hills and two far pillars give the bridge some depth
    g.poly([0, 760, 120, 700, 260, 740, 420, 690, 560, 735, 720, 700, 720, GROUND, 0, GROUND]).fill({ color: 0x7ea889, alpha: 0.55 });
    g.rect(40, PY, 44, GROUND - PY - 60).fill({ color: 0xa9b8c6, alpha: 0.3 });
    g.rect(636, PY, 44, GROUND - PY - 60).fill({ color: 0xa9b8c6, alpha: 0.3 });
    // ground, a path, and the pillar's shadow
    g.rect(0, GROUND, W, H - GROUND).fill(0x5b9650);
    g.poly([300, H, 420, H, 520, GROUND, 470, GROUND]).fill({ color: 0xcdb892, alpha: 0.8 });
    g.ellipse(PX + PW / 2 + 30, GROUND + 6, PW * 0.75, 22).fill({ color: 0x000000, alpha: 0.22 });
    return g;
  }

  private drawDeck() {
    const g = new Graphics();
    g.rect(0, 22, W, 6).fill(0xb9b9b9);                                  // handrail
    for (let x = 10; x < W; x += 34) g.rect(x, 22, 4, 22).fill(0xa8a8a8); // posts
    g.rect(0, 44, W, 60).fill(0x8d8d8d);                                 // deck slab
    g.rect(0, 44, W, 6).fill(0xa3a3a3);
    g.rect(0, 100, W, 12).fill(0x6c6c6c);                                // shadowed underside
    g.rect(PX - 14, 108, PW + 28, 14).fill(0x7b7b7b);                    // pillar cap
    return g;
  }

  /** Darkens the edges so the flat art reads as a round pillar. */
  private drawShading() {
    const g = new Graphics();
    for (let i = 0; i < PW; i += 3) {
      const u = (i / PW) * 2 - 1;
      g.rect(i, 0, 3, PH).fill({ color: 0x000000, alpha: 0.45 * Math.pow(Math.abs(u), 2.4) });
      const hl = Math.exp(-Math.pow((u + 0.38) / 0.18, 2));
      if (hl > 0.02) g.rect(i, 0, 3, PH).fill({ color: 0xffffff, alpha: 0.09 * hl });
    }
    g.rect(0, 0, PW, 26).fill({ color: 0x000000, alpha: 0.18 });       // shadow under the cap
    return g;
  }

  // ---------- the artwork ----------

  private rebuild() {
    this.art.removeChildren().forEach(c => c.destroy({ children: true }));
    this.bloomLayer = new Container();
    for (const p of this.particles) p.g.destroy();
    this.particles = [];
    const rng = mulberry32(this.seed ^ (this.kind === 'tung' ? 0x9e3779b9 : 0) ^ (this.side === 'back' ? 0x85ebca6b : 0));
    this.side === 'front' ? this.buildFront(rng) : this.buildBack(rng);
    this.syncUI();
  }

  private buildFront(rng: Rng) {
    const pal = PALETTE[this.kind];
    const g = new Graphics();
    for (const b of makeBands(rng, PW, PH, pal.bands)) g.poly(b.pts).fill({ color: b.color, alpha: b.alpha });
    // thin wind lines riding the flow
    for (let i = 0; i < 10; i++) {
      const x = range(rng, -40, PW), y = range(rng, 60, PH + 40), len = range(rng, 80, 220);
      g.moveTo(x, y).lineTo(x + FLOW.x * len, y + FLOW.y * len);
    }
    g.stroke({ width: 2, color: 0xffffff, alpha: 0.35 });
    this.art.addChild(g, this.bloomLayer);

    const tung = this.kind === 'tung';
    const now = performance.now();
    for (const s of makeFlowerSpots(rng, PW, PH, tung ? 24 : 16, tung ? 15 : 22, tung ? 32 : 46)) {
      this.addFlower(s.x, s.y, s.r, s.rot, now + s.delay, s.leaf);
      if (tung && rng() < 0.6) {   // tung flowers grow in clusters
        for (let k = 0; k < 2; k++)
          this.addFlower(s.x + range(rng, -1, 1) * s.r * 1.4, s.y + range(rng, -1, 1) * s.r * 1.4, s.r * range(rng, 0.55, 0.8), range(rng, 0, 6.3), now + s.delay + 120 + k * 90, false);
      }
    }
  }

  private buildBack(rng: Rng) {
    const pal = PALETTE[this.kind];
    const base = new Graphics();
    // 藍染: pale at the top, darkening where the cloth was dipped longest
    for (let y = 0; y < PH; y += 5) {
      const t = y / PH;
      base.rect(0, y, PW, 5).fill(t < 0.3 ? lerpColor(INDIGO[4], INDIGO[3], t / 0.3) : lerpColor(INDIGO[3], INDIGO[0], (t - 0.3) / 0.7));
    }
    this.art.addChild(base);

    // the dye line: a wavy band where the indigo bleeds upward
    const wave = new Graphics();
    const top: number[] = [];
    for (let x = -10; x <= PW + 10; x += 10) top.push(x, PH * 0.3 + Math.sin(x / 34 + rng() * 0.6) * 18 + range(rng, -6, 6));
    wave.poly([...top, PW + 10, PH * 0.52, -10, PH * 0.52]).fill({ color: INDIGO[2], alpha: 0.75 });
    wave.filters = [new BlurFilter({ strength: 7, quality: 3 })];
    this.art.addChild(wave);

    // 白化: bleached patches, soft-edged...
    const blobs = makeBlobs(rng, PW, PH, 6);
    const halo = new Graphics();
    for (const b of blobs) halo.poly(b.outline(1.22)).fill({ color: INDIGO[5], alpha: 0.6 });
    halo.filters = [new BlurFilter({ strength: 14, quality: 4 })];
    this.art.addChild(halo);

    // ...through which the Hakka floral cloth shows
    const cloth = new Container();
    const clothG = new Graphics();
    clothG.rect(0, 0, PW, PH).fill(0x2f7a4f);
    const step = 58;
    for (let y = 0, row = 0; y < PH + step; y += step * 0.8, row++)
      for (let x = (row % 2) * step / 2; x < PW + step; x += step) this.rosette(clothG, x, y, step * 0.36, row);
    cloth.addChild(clothG);
    const clothMask = new Graphics();
    for (const b of blobs) clothMask.poly(b.outline(1)).fill(0xffffff);
    cloth.addChild(clothMask);
    cloth.mask = clothMask;
    cloth.alpha = 0.92;
    this.art.addChild(cloth);

    // the flowers, some of them partly drunk by the dye
    this.art.addChild(this.bloomLayer);
    const now = performance.now();
    const spots = makeFlowerSpots(rng, PW, PH, this.kind === 'tung' ? 9 : 6, this.kind === 'tung' ? 26 : 34, this.kind === 'tung' ? 44 : 60);
    spots.forEach((s, i) => {
      const f = this.addFlower(s.x, s.y, s.r, s.rot, now + 200 + i * 160, s.leaf);
      if (i % 2) f.tint = INDIGO[4];
    });
    const veil = new Graphics();
    for (const s of spots.filter((_, i) => i % 3 === 0)) {
      veil.poly(ellipsePts(s.x + s.r * 0.5, s.y + s.r * 0.3, s.r * 0.9, s.r * 0.6, range(rng, 0, 3))).fill({ color: INDIGO[2], alpha: 0.5 });
    }
    veil.filters = [new BlurFilter({ strength: 10, quality: 3 })];
    this.art.addChild(veil);
    void pal;
  }

  /** One original floral-cloth motif: an eight-petal rosette with four leaves. */
  private rosette(g: Graphics, x: number, y: number, r: number, row: number) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.poly(ellipsePts(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05, r * 0.5, r * 0.2, a)).fill(0x5fae6e);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.poly(ellipsePts(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.48, r * 0.3, a)).fill(i % 2 ? 0xf08a9c : (row % 2 ? 0xd6455d : 0xe9677a));
    }
    g.circle(x, y, r * 0.22).fill(0xf4c430);
    g.circle(x, y, r * 0.09).fill(0xc8243c);
  }

  private addFlower(x: number, y: number, r: number, rot: number, bloomAt: number, leaf: boolean) {
    const f = new Flower(this.kind, r, PALETTE[this.kind], leaf);
    f.position.set(x, y);
    f.baseRot = rot;
    f.rotation = rot;
    f.bloomAt = bloomAt;
    this.bloomLayer.addChild(f);
    if (this.bloomLayer.children.length > MAX_FLOWERS) this.bloomLayer.children[0].destroy({ children: true });
    return f;
  }

  // ---------- input ----------

  private onMove = (e: FederatedPointerEvent) => {
    this.wind = Math.max(-1, Math.min(1, (e.global.x - W / 2) / (W / 2)));
  };

  private onTap = (e: FederatedPointerEvent) => {
    if (this.flip) return;
    const x = e.global.x - PX, y = e.global.y - PY;
    if (x < 0 || x > PW || y < 0 || y > PH) return;
    const now = performance.now();
    const big = this.kind === 'tung' ? 30 : 42;
    this.addFlower(x, y, big * (0.8 + Math.random() * 0.4), Math.random() * 6.3, now, Math.random() < 0.7);
    if (this.kind === 'tung')
      for (let k = 0; k < 2; k++) this.addFlower(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60, big * 0.6, Math.random() * 6.3, now + 90 + k * 90, false);
    for (let k = 0; k < 8; k++) this.spawn(e.global.x, e.global.y, true);
  };

  // ---------- animation ----------

  private spawn(x?: number, y?: number, burst = false) {
    if (this.particles.length >= MAX_PARTICLES) return;
    const pal = PALETTE[this.kind];
    const back = this.side === 'back';
    const g = new Graphics();
    if (this.kind === 'tung' && back) {
      // 五月雪: whole little white flowers drifting down
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.poly(ellipsePts(Math.cos(a) * 3.2, Math.sin(a) * 3.2, 3.4, 2.2, a, 10)).fill(0xffffff);
      }
      g.circle(0, 0, 1.2).fill(pal.vein);
    } else {
      g.poly(ellipsePts(0, 0, 5, 2.6, 0, 10)).fill(back ? pal.petals[0] : pal.petals[Math.floor(Math.random() * pal.petals.length)]);
    }
    const sx = x ?? PX + Math.random() * PW;
    const sy = y ?? (back ? PY + Math.random() * 60 : PY + PH * (0.3 + Math.random() * 0.7));
    const sp = burst ? 2.2 + Math.random() * 2 : 0.8 + Math.random() * 1.2;
    const p: Particle = {
      g, x: sx, y: sy,
      vx: back ? (Math.random() - 0.5) * 0.6 : FLOW.x * sp + (burst ? (Math.random() - 0.5) * 3 : 0),
      vy: back ? 0.6 + Math.random() * 0.8 : FLOW.y * sp * 0.7 + (burst ? (Math.random() - 0.5) * 3 : 0),
      vr: (Math.random() - 0.5) * 0.12, life: 0, max: 220 + Math.random() * 200,
    };
    g.position.set(sx, sy);
    g.rotation = Math.random() * 6.3;
    this.fx.addChild(g);
    this.particles.push(p);
  }

  private tick = (t: Ticker) => {
    const now = performance.now(), dt = Math.min(3, t.deltaTime);

    // the turn-around between front and back: squash to 0, swap, stretch back
    if (this.flip) {
      const k = Math.min(1, (now - this.flip.t0) / 520);
      if (k >= 0.5 && !this.flip.swapped) { this.flip.swapped = true; this.side = this.flip.to; this.rebuild(); }
      this.face.scale.x = Math.max(0.001, Math.abs(Math.cos(k * Math.PI)));
      if (k >= 1) { this.face.scale.x = 1; this.flip = null; }
    }

    const sway = 0.05 * (1 + Math.abs(this.wind));
    for (const c of this.bloomLayer.children) {
      const f = c as Flower;
      if (now >= f.bloomAt && f.grown < 1) { f.grown = Math.min(1, (now - f.bloomAt) / 750); f.scale.set(easeOutBack(f.grown)); }
      f.rotation = f.baseRot + Math.sin(now / 900 + f.phase) * sway + this.wind * 0.04;
    }

    if (Math.random() < (this.side === 'back' ? 0.25 : 0.35) * dt) this.spawn();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.vx += (this.wind * (this.side === 'back' ? 0.02 : 0.05) + Math.sin((p.life + i) / 30) * 0.01) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.g.position.set(p.x, p.y);
      p.g.rotation += p.vr * dt;
      p.g.alpha = Math.min(1, p.life / 20, (p.max - p.life) / 40);
      if (p.life >= p.max || p.y > GROUND + 10 || p.y < -20 || p.x < -30 || p.x > W + 30) {
        p.g.destroy(); this.particles.splice(i, 1);
      }
    }
  };

  destroy() {
    this.destroyed = true;
    this.ac.abort();
    if (!this.ready) return;
    this.app.ticker.remove(this.tick);
    this.app.stage.off('pointermove', this.onMove).off('pointertap', this.onTap);
    this.root.querySelectorAll('.bar,.cap,.help,.credit').forEach(n => n.remove());
    this.app.destroy(true, { children: true });
  }
}
