import type { Part } from "../core/pixel";

/** Small drawing helpers shared by the pixel-art pieces (all coordinates in rig units, origin bottom centre). */
export type Ctx = CanvasRenderingContext2D;

export const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) => {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  c.fill();
};

export const poly = (c: Ctx, pts: [number, number][]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
};

export const rect = (c: Ctx, x: number, y: number, w: number, h: number) => c.fillRect(x, y, w, h);

export const part = (color: string, draw: (c: Ctx) => void): Part => ({ color, draw });

/** A stroked line / curve painted by the surface's mask colour (the stroke is black on the scratch canvas). */
export const stroke = (c: Ctx, width: number, draw: (c: Ctx) => void, cap: CanvasLineCap = "round") => {
  c.lineWidth = width;
  c.lineCap = cap;
  c.strokeStyle = "#000";
  c.beginPath();
  draw(c);
  c.stroke();
};

/** Blend two #rrggbb colours (k = 0 -> a, 1 -> b). */
export function mix(a: string, b: string, k: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k);
  return "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** A darker, outline-ready version of a colour. */
export const edgeOf = (col: string) => mix(col, "#000000", 0.55);
