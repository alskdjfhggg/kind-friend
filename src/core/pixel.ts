/**
 * A tiny software "pixel art" renderer.
 *
 * The characters are still driven by smooth procedural poses (see rig.ts), but
 * they are *drawn* here: shapes are rasterised into a low resolution grid,
 * every pixel is snapped to fully on / fully off, and the result is blown up
 * with nearest-neighbour scaling. Faces, bow ties and so on are stamped in as
 * hand-made bitmaps so a blink or an angry slant is literally a change of
 * pixels.
 */

/** Screen pixels per art pixel. */
export const PX = 3;

type Rgba = [number, number, number, number];

const colorCache = new Map<string, Rgba>();

function rgba(c: string): Rgba {
  let v = colorCache.get(c);
  if (v) return v;
  const h = c.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (d) => d + d) : h, 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  colorCache.set(c, v);
  return v;
}

export interface Part {
  draw: (c: CanvasRenderingContext2D) => void;
  color: string;
  /** Soft parts (belly patch, inner ear) are painted flat, with no outline against what they sit on. */
  soft?: boolean;
}

export class PixelSurface {
  readonly buf: ImageData;
  private readonly scratch: HTMLCanvasElement;
  private readonly sctx: CanvasRenderingContext2D;

  /**
   * @param w,h  size in art pixels
   * @param ox,oy  art-pixel column / row where rig coordinate (0, 0) sits
   * @param k  rig units per art pixel
   */
  constructor(
    readonly w: number,
    readonly h: number,
    readonly ox: number,
    readonly oy: number,
    readonly k: number,
  ) {
    this.buf = new ImageData(w, h);
    this.scratch = document.createElement("canvas");
    this.scratch.width = w;
    this.scratch.height = h;
    this.sctx = this.scratch.getContext("2d", { willReadFrequently: true })!;
  }

  clear(): void {
    this.buf.data.fill(0);
  }

  flush(ctx: CanvasRenderingContext2D): void {
    ctx.putImageData(this.buf, 0, 0);
  }

  /** Rig coordinates -> (fractional) art-pixel coordinates. */
  toArt(x: number, y: number): [number, number] {
    return [x / this.k + this.ox, y / this.k + this.oy];
  }

  /** Rasterise a shape (drawn in rig units) into an on / off mask. */
  mask(draw: (c: CanvasRenderingContext2D) => void): Uint8Array {
    const c = this.sctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    c.setTransform(1 / this.k, 0, 0, 1 / this.k, this.ox, this.oy);
    c.fillStyle = "#000";
    c.strokeStyle = "#000";
    draw(c);
    const d = c.getImageData(0, 0, this.w, this.h).data;
    const m = new Uint8Array(this.w * this.h);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] >= 120 ? 1 : 0;
    return m;
  }

  paint(m: Uint8Array, color: string): void {
    const [r, g, b, a] = rgba(color);
    const d = this.buf.data;
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      d[i * 4] = r;
      d[i * 4 + 1] = g;
      d[i * 4 + 2] = b;
      d[i * 4 + 3] = a;
    }
  }

  /** Flat silhouette in a single colour. */
  fill(draw: (c: CanvasRenderingContext2D) => void, color: string): void {
    this.paint(this.mask(draw), color);
  }

  /** A translucent blob (ground shadows). */
  shade(draw: (c: CanvasRenderingContext2D) => void, color: string, alpha: number): void {
    const m = this.mask(draw);
    const [r, g, b] = rgba(color);
    const d = this.buf.data;
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      d[i * 4] = r;
      d[i * 4 + 1] = g;
      d[i * 4 + 2] = b;
      d[i * 4 + 3] = alpha;
    }
  }

  /**
   * Paint several overlapping parts, back to front, as one pixel sprite: the
   * outer silhouette and the lower side of every seam get an outline pixel.
   */
  sprite(parts: Part[], edge: string): void {
    const { w, h } = this;
    const ids = new Uint8Array(w * h);
    parts.forEach((p, i) => {
      const m = this.mask(p.draw);
      for (let j = 0; j < m.length; j++) if (m[j]) ids[j] = i + 1;
    });
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const j = y * w + x;
        const id = ids[j];
        if (!id) continue;
        let isEdge = false;
        const nb = [
          x > 0 ? ids[j - 1] : 0,
          x < w - 1 ? ids[j + 1] : 0,
          y > 0 ? ids[j - w] : 0,
          y < h - 1 ? ids[j + w] : 0,
        ];
        for (const n of nb) {
          if (n === 0 || (n > id && !parts[n - 1].soft)) {
            isEdge = true;
            break;
          }
        }
        out[j] = isEdge ? 255 : id;
      }
    }
    const e = rgba(edge);
    const d = this.buf.data;
    for (let j = 0; j < out.length; j++) {
      const v = out[j];
      if (!v) continue;
      const c = v === 255 ? e : rgba(parts[v - 1].color);
      d[j * 4] = c[0];
      d[j * 4 + 1] = c[1];
      d[j * 4 + 2] = c[2];
      d[j * 4 + 3] = 255;
    }
  }

  px(x: number, y: number, color: string): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const [r, g, b, a] = rgba(color);
    const i = (y * this.w + x) * 4;
    const d = this.buf.data;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
  }

  /**
   * Stamp a bitmap (rows of characters, '.' = transparent) so that it is
   * centred on the art-pixel position (ax, ay).
   */
  stamp(rows: readonly string[], ax: number, ay: number, palette: Record<string, string>): void {
    const bw = rows[0].length;
    const bh = rows.length;
    const x0 = Math.round(ax - bw / 2);
    const y0 = Math.round(ay - bh / 2);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const ch = rows[y][x];
        if (ch === "." || ch === " ") continue;
        const c = palette[ch];
        if (c) this.px(x0 + x, y0 + y, c);
      }
    }
  }
}

/** Minimal 2D affine matrix (a b c d e f), used to track where face features land. */
export class Mat {
  constructor(
    public a = 1,
    public b = 0,
    public c = 0,
    public d = 1,
    public e = 0,
    public f = 0,
  ) {}

  /** this * (translate) */
  translate(x: number, y: number): Mat {
    return new Mat(this.a, this.b, this.c, this.d, this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f);
  }

  scale(sx: number, sy: number): Mat {
    return new Mat(this.a * sx, this.b * sx, this.c * sy, this.d * sy, this.e, this.f);
  }

  rotate(deg: number): Mat {
    const r = (deg * Math.PI) / 180;
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    return new Mat(this.a * cs + this.c * sn, this.b * cs + this.d * sn, -this.a * sn + this.c * cs, -this.b * sn + this.d * cs, this.e, this.f);
  }

  /** rotate by `deg` around (x, y) */
  rotateAbout(deg: number, x: number, y: number): Mat {
    return this.translate(x, y).rotate(deg).translate(-x, -y);
  }

  apply(x: number, y: number): [number, number] {
    return [this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f];
  }

  /** Apply this matrix to a canvas context (post-multiplying the existing transform). */
  to(c: CanvasRenderingContext2D): void {
    c.transform(this.a, this.b, this.c, this.d, this.e, this.f);
  }
}
