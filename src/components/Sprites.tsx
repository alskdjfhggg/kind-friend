import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { drawCat, drawPlush, GLYPHS, rigPerPx, type CatDrawOpts } from "../core/draw";
import { Mat, PixelSurface, PX } from "../core/pixel";
import type { CatPose, Eyes, PlushEyes, PlushPose } from "../core/rig";
import { U } from "../core/world";

interface CanvasProps {
  w: number;
  h: number;
  ox: number;
  oy: number;
  k: number;
  /** screen px per art pixel */
  px?: number;
  draw: (s: PixelSurface) => void;
  style?: CSSProperties;
}

/**
 * A pixel canvas whose rig origin (0, 0) sits on the element's origin, so it can be dropped
 * into an `.actor` and positioned / rotated / mirrored like any other sprite.
 */
export function PixelCanvas({ w, h, ox, oy, k, px = PX, draw, style }: CanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const surf = useMemo(() => new PixelSurface(w, h, ox, oy, k), [w, h, ox, oy, k]);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    surf.clear();
    draw(surf);
    surf.flush(ctx);
  });
  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      style={{
        position: "absolute",
        left: -ox * px,
        top: -oy * px,
        width: w * px,
        height: h * px,
        imageRendering: "pixelated",
        pointerEvents: "none",
        ...style,
      }}
    />
  );
}

const K = rigPerPx(U);

/* ---------------------------------------------------------------- cat */
const CAT_GRID = {
  w: Math.ceil(330 / K),
  // room below the paws for a dangling tail: when carried by the scruff the tip hangs about 70 px down
  h: Math.ceil(205 / K) + Math.ceil(90 / K),
  ox: Math.ceil(165 / K),
  oy: Math.ceil(205 / K),
  k: K,
};

export function PixelCat({ pose, eyes, tongue, opts }: { pose: CatPose; eyes: Eyes; tongue: number; opts?: CatDrawOpts }) {
  return <PixelCanvas {...CAT_GRID} draw={(s) => drawCat(s, pose, eyes, tongue, opts)} />;
}

/* -------------------------------------------------------------- shadow */
const SHADOW_GRID = { w: Math.ceil(190 / K), h: 6, ox: Math.ceil(95 / K), oy: 3, k: K };

export function PixelShadow({ cx, rx }: { cx: number; rx: number }) {
  return (
    <PixelCanvas
      {...SHADOW_GRID}
      draw={(s) =>
        s.shade(
          (c) => {
            c.beginPath();
            c.ellipse(cx, 0, rx, 6.5, 0, 0, Math.PI * 2);
            c.fill();
          },
          "#1e1228",
          64,
        )
      }
    />
  );
}

/* -------------------------------------------------------------- puddle */
const PUDDLE_GRID = { w: Math.ceil(600 / K), h: Math.ceil(130 / K), ox: Math.ceil(300 / K), oy: Math.ceil(120 / K), k: K };

/**
 * What is left of a melted cat: a liquid black puddle on the floor (origin: middle of its bottom edge).
 * `m` is how melted (0..1): the puddle spreads, and while the cat is still running down into it a column of
 * liquid stands in the middle. `t` makes the edge wobble; `eyes` (0..1) shows two red eyes looking about
 * (`look` -1..1) from the puddle, with `blink`.
 */
export function PixelPuddle({ m, t, eyes, look, blink }: { m: number; t: number; eyes: number; look: number; blink: boolean }) {
  const e = Math.min(1, Math.max(0, m));
  const rx = 14 + 150 * Math.pow(e, 0.7);
  const ry = 3 + 12 * e;
  const dome = 52 * Math.sin(Math.PI * e) * (1 - 0.3 * e);
  return (
    <PixelCanvas
      {...PUDDLE_GRID}
      draw={(s) => {
        s.fill((c) => {
          c.beginPath();
          c.ellipse(0, -ry * 0.85, rx, ry, 0, 0, Math.PI * 2);
          // a lumpy, wobbling edge
          for (let i = 0; i < 6; i++) {
            const lx = rx * (-0.84 + i * 0.336);
            c.moveTo(lx + rx * 0.2, -ry * 0.5);
            c.ellipse(lx, -ry * 0.5, rx * 0.2 * (1 + 0.2 * Math.sin(t * 2.1 + i * 1.7)), ry * (0.55 + 0.22 * Math.sin(t * 1.6 + i * 2.3)), 0, 0, Math.PI * 2);
          }
          if (dome > 1) {
            c.moveTo(-60 * (1 - 0.4 * e), 0);
            c.ellipse(0, 0, 60 * (1 - 0.4 * e), dome, 0, Math.PI, Math.PI * 2);
          }
          c.fill();
        }, "#0b0a0f");
        // a wet sheen
        if (e > 0.5) {
          s.fill((c) => {
            c.beginPath();
            c.ellipse(-rx * 0.35, -ry * 1.45, rx * 0.2, Math.max(1.2, ry * 0.16), 0, 0, Math.PI * 2);
            c.moveTo(rx * 0.3 + rx * 0.08, -ry * 1.3);
            c.ellipse(rx * 0.3, -ry * 1.3, rx * 0.08, Math.max(1.2, ry * 0.12), 0, 0, Math.PI * 2);
            c.fill();
          }, "#2c2b38");
        }
        if (eyes > 0.5) {
          const h = blink ? 3 : 6;
          s.fill((c) => {
            for (const sx of [-1, 1]) c.fillRect(Math.round((sx * 15 + look * 14) / 3) * 3 - 1, -ry * 1.15 - h, 3, h);
          }, "#ff2a35");
        }
      }}
    />
  );
}

/* -------------------------------------------------------------- plush */
const PLUSH_GRID = {
  w: Math.ceil(190 / K),
  h: Math.ceil(125 / K) + Math.ceil(36 / K),
  ox: Math.ceil(95 / K),
  oy: Math.ceil(125 / K),
  k: K,
};
/** screen px above the feet that the plush spins around when it tumbles; a multiple of PX keeps its grid aligned */
export const PLUSH_PIVOT = Math.round(38 / PX) * PX;

export function PixelPlush({
  pose,
  eyes,
  mouth,
  rot,
  shadow,
  muscle = false,
}: {
  pose: PlushPose;
  eyes: PlushEyes;
  mouth: "none" | "o";
  rot: number;
  shadow: boolean;
  /** thicker silhouette for the flexing muscle-bunny surprise */
  muscle?: boolean;
}) {
  return (
    <PixelCanvas
      {...PLUSH_GRID}
      draw={(s) => {
        if (shadow) {
          s.shade(
            (c) => {
              c.beginPath();
              c.ellipse(0, 0, 24 + (muscle ? 10 : 0), 4.5 + (muscle ? 1.5 : 0), 0, 0, Math.PI * 2);
              c.fill();
            },
            "#1e1228",
            64,
          );
        }
        const piv = PLUSH_PIVOT / U;
        const m = new Mat().translate(0, -piv).rotate(rot).translate(0, piv);
        drawPlush(s, m, pose, eyes, mouth, muscle);
      }}
    />
  );
}

/* ------------------------------------------------------------ glyphs */
export function PixelGlyph({ name, scale }: { name: string; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const g = GLYPHS[name] ?? GLYPHS.spark;
  const w = g.rows[0].length;
  const h = g.rows.length;
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    g.rows.forEach((row, y) => {
      for (let x = 0; x < w; x++) {
        const c = g.pal[row[x]];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    });
  }, [g, w, h]);
  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      style={{ display: "block", width: w * scale, height: h * scale, imageRendering: "pixelated" }}
    />
  );
}
