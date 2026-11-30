import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { decorSize, tankSetup, tinyRng, type DecorKind } from "../core/decor";
import { rigPerPx } from "../core/draw";
import { PixelSurface, PX, type Part } from "../core/pixel";
import { U } from "../core/world";

const K = rigPerPx(U);
type Ctx = CanvasRenderingContext2D;

const ell = (c: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) => {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  c.fill();
};
const poly = (c: Ctx, pts: [number, number][]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
};
const part = (color: string, draw: (c: Ctx) => void): Part => ({ color, draw });

/* ---------------------------------------------------------------- canvas */
/** A pixel canvas sitting on a bottom-centre origin that only redraws when `dep` changes. */
function Art({ w, h, dep, draw }: { w: number; h: number; dep: string; draw: (s: PixelSurface) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const gw = Math.ceil(w / K) + 6;
  const gh = Math.ceil(h / K) + 6;
  const ox = Math.ceil(gw / 2);
  const oy = gh - 3;
  const surf = useMemo(() => new PixelSurface(gw, gh, ox, oy, K), [gw, gh, ox, oy]);
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    surf.clear();
    draw(surf);
    surf.flush(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep, surf]);
  return (
    <canvas
      ref={ref}
      width={gw}
      height={gh}
      style={{ position: "absolute", left: -ox * PX, top: -oy * PX, width: gw * PX, height: gh * PX, imageRendering: "pixelated", pointerEvents: "none" }}
    />
  );
}

/* ----------------------------------------------------------------- fish */
const FISH_TONES: string[][] = [
  ["#ff8a2a", "#ff5a3a", "#ffd23c", "#f4f4f4", "#ff9ac8"],
  ["#4aa8ff", "#5af0ff", "#6dff9a", "#c77dff", "#ffd23c"],
  ["#f6e27a", "#9fe6a0", "#f2a6c8", "#a8c8ff", "#f4f4f4"],
  ["#e8e8f2", "#ffd23c", "#ff9a3c", "#c9d6ff", "#ffffff"],
];

function drawFish(s: PixelSurface, x: number, y: number, dir: number, species: number, tone: number, size: number, t: number): void {
  const col = FISH_TONES[species][tone % 5];
  const wag = Math.sin(t * 9 + x * 0.1) * 3;
  const at = (fn: (c: Ctx) => void) => (c: Ctx) => {
    c.save();
    c.translate(x, y);
    c.scale(dir * size, size);
    fn(c);
    c.restore();
  };
  const dark = "#2a2236";
  if (species === 0) {
    // goldfish: a plump body and a big fan of a tail
    s.fill(at((c) => poly(c, [[-9, 0], [-22, -10 + wag], [-18, 0], [-22, 10 + wag]])), col);
    s.fill(at((c) => ell(c, 0, 0, 13, 9)), col);
    s.fill(at((c) => poly(c, [[-4, -8], [2, -15], [8, -7]])), col);
    s.fill(at((c) => ell(c, 3, 3, 6, 3)), "#ffe0b8");
    s.fill(at((c) => ell(c, 7, -2, 2, 2)), dark);
  } else if (species === 1) {
    // a slim tetra with a bright stripe
    s.fill(at((c) => poly(c, [[-9, 0], [-17, -6 + wag], [-17, 6 + wag]])), col);
    s.fill(at((c) => ell(c, 0, 0, 11, 4.5)), col);
    s.fill(at((c) => c.fillRect(-9, 0.5, 18, 3)), "#ff4d5e");
    s.fill(at((c) => c.fillRect(-9, -1.5, 18, 2)), "#d8f4ff");
    s.fill(at((c) => ell(c, 7, -1, 1.8, 1.8)), dark);
  } else if (species === 2) {
    // a round puffer with little spikes
    s.fill(at((c) => poly(c, [[-8, 0], [-14, -5 + wag], [-14, 5 + wag]])), col);
    s.fill(at((c) => ell(c, 0, 0, 10, 10)), col);
    s.fill(at((c) => ell(c, 0, 5, 7, 4)), "#fffbe0");
    s.fill(at((c) => ell(c, 5, -3, 3.2, 3.2)), "#ffffff");
    s.fill(at((c) => ell(c, 6, -3, 1.6, 1.6)), dark);
    s.fill(at((c) => c.fillRect(-4, -12, 2, 3)), "#8a7a40");
    s.fill(at((c) => c.fillRect(2, -12, 2, 3)), "#8a7a40");
    s.fill(at((c) => c.fillRect(-1, 10, 2, 3)), "#8a7a40");
  } else {
    // an angelfish: tall, with stripes and trailing fins
    s.fill(at((c) => poly(c, [[-4, -8], [-12, -22], [-6, -4]])), col);
    s.fill(at((c) => poly(c, [[-4, 8], [-12, 22], [-6, 4]])), col);
    s.fill(at((c) => poly(c, [[-7, 0], [-16, -8 + wag], [-13, 0], [-16, 8 + wag]])), col);
    s.fill(at((c) => poly(c, [[-9, 0], [0, -12], [11, 0], [0, 12]])), col);
    s.fill(at((c) => c.fillRect(-1, -11, 2.5, 22)), dark);
    s.fill(at((c) => c.fillRect(-6, -5, 2, 10)), "#8a8aa8");
    s.fill(at((c) => ell(c, 6, -2, 1.7, 1.7)), dark);
  }
}

/* ----------------------------------------------------------------- tank */
const WATER = ["#7fc8f0", "#6fd6c4", "#6aa0ee"];
const SAND = ["#e8d49a", "#b8b0c0", "#f4c8d0"];

function drawTank(s: PixelSurface, w: number, h: number, v: number, t: number): void {
  const setup = tankSetup(v);
  const x0 = -w / 2 + 5;
  const x1 = w / 2 - 5;
  const yTop = -h + 9;
  const yBot = -13;
  const water = WATER[setup.water];
  // stand
  s.fill((c) => c.fillRect(-w / 2, -12, w, 12), "#3b2b42");
  s.fill((c) => c.fillRect(-w / 2 + 6, -12, w - 12, 3), "#5a4660");
  // water
  s.shade((c) => c.fillRect(x0, yTop, x1 - x0, yBot - yTop), water, 120);
  s.shade((c) => c.fillRect(x0, (yTop + yBot) / 2, x1 - x0, (yBot - yTop) / 2), "#1c3a6a", 60);
  // sand with a lumpy top
  s.fill((c) => {
    c.beginPath();
    c.moveTo(x0, yBot);
    for (let x = x0; x <= x1; x += 6) c.lineTo(x, yBot - 10 - Math.sin(x * 0.07) * 3);
    c.lineTo(x1, yBot);
    c.closePath();
    c.fill();
  }, SAND[setup.floor]);
  const r = tinyRng(v + 5);
  // a prop on the bottom
  const px = x0 + 30 + r() * (x1 - x0 - 90);
  const py = yBot - 8;
  if (setup.prop === 0) {
    s.fill((c) => ell(c, px, py, 16, 11), "#8a8aa0");
    s.fill((c) => ell(c, px - 4, py - 3, 8, 5), "#a8a8be");
  } else if (setup.prop === 1) {
    s.fill((c) => {
      c.fillRect(px - 16, py - 22, 32, 22);
      c.fillRect(px - 20, py - 32, 10, 12);
      c.fillRect(px + 10, py - 32, 10, 12);
    }, "#c9a4e8");
    s.fill((c) => ell(c, px, py - 4, 6, 7), "#3a2a50");
  } else {
    s.fill((c) => ell(c, px, py - 3, 13, 8), "#ffb4cc");
    s.fill((c) => ell(c, px, py - 4, 6, 4), "#ffe0ea");
  }
  // weed
  for (let i = 0; i < setup.plants; i++) {
    const bx = x0 + 14 + r() * (x1 - x0 - 28);
    const hh = 40 + r() * Math.min(80, (yBot - yTop) * 0.55);
    for (let b = -1; b <= 1; b++) {
      const sw = Math.sin(t * 1.6 + bx * 0.05 + b) * 7;
      s.fill((c) => {
        c.lineWidth = 5;
        c.lineCap = "round";
        c.strokeStyle = "#000";
        c.beginPath();
        c.moveTo(bx + b * 7, yBot - 8);
        c.quadraticCurveTo(bx + b * 7 + sw * 0.4, yBot - 8 - hh * 0.5, bx + b * 11 + sw, yBot - 8 - hh * (0.85 + b * 0.1));
        c.stroke();
      }, b === 0 ? "#2c9b55" : "#3fbf6a");
    }
  }
  // fish
  for (const f of setup.fish) {
    const ph = t * f.speed + f.phase;
    const fx = ((f.cx - 0.5) + f.amp * Math.sin(ph)) * (x1 - x0 - 30);
    const dir = Math.cos(ph) >= 0 ? 1 : -1;
    const fy = yTop + 20 + (yBot - 28 - yTop - 20) * f.lane + Math.sin(t * f.bob + f.phase) * 3;
    drawFish(s, fx, fy, dir, f.species, f.tone, f.size, t);
  }
  // bubbles from the weed
  for (let i = 0; i < 3; i++) {
    const bx = x0 + 20 + ((i * 53 + v) % Math.max(20, Math.floor(x1 - x0 - 40)));
    const k = (t * 0.45 + i * 0.37) % 1;
    s.fill((c) => ell(c, bx + Math.sin(k * 9 + i) * 3, yBot - 14 - k * (yBot - yTop - 22), 2.4, 2.4), "#e8f8ff");
  }
  // glass: frame, a bright edge and a glare
  s.fill((c) => {
    c.lineWidth = 3;
    c.strokeStyle = "#000";
    c.strokeRect(-w / 2 + 1.5, -h + 1.5, w - 3, h - 13.5);
  }, "#e2f2ff");
  s.fill((c) => c.fillRect(-w / 2, -h, w, 5), "#bcd8ee");
  s.shade((c) => poly(c, [[-w / 2 + 14, -h + 8], [-w / 2 + 34, -h + 8], [-w / 2 + 6, yBot - 4], [-w / 2 + 6, yBot - 24]]), "#ffffff", 70);
}

/* ------------------------------------------------------------------ bed */
const BED_TONES: [string, string, string][] = [
  ["#d9a066", "#b57a40", "#ff9cc4"],
  ["#8fb8e8", "#5f8cc0", "#ffd9a0"],
  ["#9bd09a", "#6aa56a", "#ffe08a"],
  ["#c9a4e8", "#9a74c0", "#a8e8e0"],
];

function drawBed(s: PixelSurface, w: number, h: number, v: number, front: boolean): void {
  const [main, dark, cushion] = BED_TONES[Math.floor(v / 3) % 4];
  // a round tub: the opening's rim is an ellipse at height cy
  const cy = -h * 0.62;
  const ry = h * 0.2;
  const rx = w / 2;
  if (!front) {
    // the far wall, the dark inside and the cushion
    s.sprite(
      [
        part(dark, (c) => {
          c.beginPath();
          c.moveTo(-rx, cy);
          c.lineTo(-rx + 8, -2);
          c.lineTo(rx - 8, -2);
          c.lineTo(rx, cy);
          c.ellipse(0, cy, rx, ry, 0, 0, Math.PI, true);
          c.closePath();
          c.fill();
        }),
        part("#3a2a42", (c) => ell(c, 0, cy, rx - 5, ry - 3)),
        part(cushion, (c) => ell(c, 0, cy + 3, rx - 14, ry - 5)),
      ],
      "#4a3350",
    );
    return;
  }
  // the near wall: it hides the cat's lower half so it looks tucked in
  const wall = (c: Ctx) => {
    c.beginPath();
    c.moveTo(-rx, cy);
    c.ellipse(0, cy, rx, ry, 0, Math.PI, 0, true);
    c.lineTo(rx - 8, -1);
    c.quadraticCurveTo(0, 5, -rx + 8, -1);
    c.closePath();
    c.fill();
  };
  s.sprite([part(main, wall)], "#4a3350");
  // woven bands
  s.fill((c) => {
    for (let y = cy + ry + 8; y < -4; y += 8) c.fillRect(-rx + 6 + (y < -h * 0.2 ? 0 : 4), y, w - 12 - (y < -h * 0.2 ? 0 : 8), 2);
  }, dark);
  // the rim catching the light
  s.fill((c) => {
    c.lineWidth = 5;
    c.strokeStyle = "#000";
    c.beginPath();
    c.ellipse(0, cy, rx - 2, ry - 1, 0, 0.04 * Math.PI, 0.96 * Math.PI);
    c.stroke();
  }, "#f4d8a8");
}

/* ----------------------------------------------------------------- tree */
const CROWNS: [string, string, string][] = [
  ["#3f9b4f", "#58bf63", "#2b7a3e"],
  ["#e0762e", "#f2a23c", "#b8501f"],
  ["#ff9cc4", "#ffcce0", "#e0709c"],
];

function drawTree(s: PixelSurface, w: number, h: number, v: number): void {
  const [main, light, dark] = CROWNS[Math.floor(v / 3) % 3];
  const r = tinyRng(v + 99);
  // trunk with flared roots and a branch
  s.sprite(
    [
      part("#8a5a3a", (c) => poly(c, [[-26, 0], [-14, -40], [-12, -h * 0.64], [12, -h * 0.64], [14, -40], [26, 0]])),
      part("#8a5a3a", (c) => poly(c, [[8, -h * 0.34], [44, -h * 0.5], [46, -h * 0.5 - 8], [8, -h * 0.34 - 18]])),
    ],
    "#3e2a22",
  );
  s.fill((c) => {
    c.lineWidth = 3;
    c.strokeStyle = "#000";
    for (const x of [-6, 4]) {
      c.beginPath();
      c.moveTo(x, -4);
      c.lineTo(x * 0.6, -h * 0.6);
      c.stroke();
    }
  }, "#6a432c");
  // the crown: a cluster of blobs, lit from above
  const blobs: [number, number, number, number][] = [];
  const cx = 0;
  const cy = -h * 0.7;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5;
    const d = 0.55 + r() * 0.3;
    blobs.push([cx + Math.cos(a) * w * 0.3 * d, cy + Math.sin(a) * h * 0.2 * d, w * (0.17 + r() * 0.06), h * (0.12 + r() * 0.04)]);
  }
  blobs.push([cx, cy, w * 0.3, h * 0.2]);
  s.sprite(blobs.map(([x, y, rx, ry]) => part(main, (c) => ell(c, x, y, rx, ry))), dark);
  s.fill((c) => blobs.forEach(([x, y, rx, ry]) => ell(c, x - rx * 0.25, y - ry * 0.35, rx * 0.5, ry * 0.4)), light);
  // a few dark leaf clumps / blossoms
  s.fill((c) => {
    for (let i = 0; i < 14; i++) ell(c, cx + (r() - 0.5) * w * 0.7, cy + (r() - 0.2) * h * 0.3, 4, 3);
  }, dark);
}

/* ---------------------------------------------------------------- tower */
const CARPET: [string, string][] = [
  ["#c9a4e8", "#9a74c0"],
  ["#8fd0c0", "#5aa898"],
  ["#ffc08a", "#d98f55"],
];

function drawTower(s: PixelSurface, w: number, h: number, v: number, t: number): void {
  void w;
  void h;
  const [carpet, carpetDark] = CARPET[Math.floor(v / 3) % 3];
  const rope = "#d8c08a";
  // base board
  s.sprite([part(carpet, (c) => c.fillRect(-70, -16, 140, 16))], "#4a3350");
  // the scratching post, wrapped in rope
  s.sprite([part(rope, (c) => c.fillRect(-12, -196, 24, 182))], "#6a5a3a");
  s.fill((c) => {
    for (let y = -190; y < -20; y += 9) c.fillRect(-12, y, 24, 2);
  }, "#a8905a");
  // a little house on the lower left
  s.sprite([part(carpet, (c) => c.fillRect(-96, -112, 62, 60)), part(carpetDark, (c) => c.fillRect(-96, -52, 62, 6))], "#4a3350");
  s.fill((c) => ell(c, -65, -80, 15, 17), "#2a1c34");
  s.fill((c) => c.fillRect(-34, -100, 22, 6), carpetDark);
  // the top platform
  s.sprite([part(carpet, (c) => c.fillRect(-64, -204, 128, 12)), part(carpetDark, (c) => c.fillRect(-64, -192, 128, 6))], "#4a3350");
  // a toy ball on a string, swinging
  const sw = Math.sin(t * 2.2) * 6;
  s.fill((c) => {
    c.lineWidth = 3;
    c.strokeStyle = "#000";
    c.beginPath();
    c.moveTo(48, -190);
    c.lineTo(48 + sw, -146);
    c.stroke();
  }, "#e8e8f0");
  s.sprite([part("#ff6f91", (c) => ell(c, 48 + sw, -138, 9, 9))], "#a03a5a");
}

/* --------------------------------------------------------------- flowers */
export const BLOOMS = ["#ff6f91", "#ffd23c", "#ffffff", "#c77dff", "#ff9a3c", "#5aa6ff", "#ff4d5e", "#ff9cc4"];

/** One flower on a stem, rooted at (x, base). */
function drawFlower(s: PixelSurface, x: number, base: number, h: number, v: number, t: number): void {
  const col = BLOOMS[v % 8];
  const shape = Math.floor(v / 8) % 3;
  const sw = Math.sin(t * 1.7 + x * 0.09) * 3;
  const hx = x + sw;
  const hy = base - h;
  s.fill((c) => {
    c.lineWidth = 3;
    c.lineCap = "round";
    c.strokeStyle = "#000";
    c.beginPath();
    c.moveTo(x, base);
    c.quadraticCurveTo(x + sw * 0.2, base - h * 0.5, hx, hy);
    c.stroke();
  }, "#2c9b55");
  s.fill((c) => {
    ell(c, x - 6, base - h * 0.35, 6, 3, -0.6);
    ell(c, x + 6, base - h * 0.5, 6, 3, 0.6);
  }, "#3fbf6a");
  if (shape === 0) {
    // a daisy: round petals round a bright eye
    s.fill((c) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ell(c, hx + Math.cos(a) * 6.5, hy + Math.sin(a) * 6.5, 4.2, 4.2);
      }
    }, col);
    s.fill((c) => ell(c, hx, hy, 4, 4), col === "#ffd23c" ? "#ff9a3c" : "#ffd23c");
  } else if (shape === 1) {
    // a tulip
    s.fill((c) => {
      ell(c, hx, hy + 1, 7, 8);
      poly(c, [[hx - 7, hy - 2], [hx - 5, hy - 11], [hx - 1, hy - 4], [hx, hy - 12], [hx + 1, hy - 4], [hx + 5, hy - 11], [hx + 7, hy - 2]]);
    }, col);
    s.fill((c) => ell(c, hx - 2, hy, 2.5, 4), "#ffffff");
  } else {
    // a five-petal bloom
    s.fill((c) => {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ell(c, hx + Math.cos(a) * 6, hy + Math.sin(a) * 6, 4.6, 3.6, a);
      }
    }, col);
    s.fill((c) => ell(c, hx, hy, 3, 3), "#ffe56a");
  }
}

function drawGarden(s: PixelSurface, w: number, h: number, v: number, t: number): void {
  const r = tinyRng(v + 7);
  // grass
  s.fill((c) => {
    c.beginPath();
    c.moveTo(-w / 2, 0);
    for (let x = -w / 2; x <= w / 2; x += 6) c.lineTo(x, -8 - (Math.sin(x * 0.31 + v) * 0.5 + 0.5) * 12 - ((x / 6) % 2 === 0 ? 4 : 0));
    c.lineTo(w / 2, 0);
    c.closePath();
    c.fill();
  }, "#3fbf6a");
  s.fill((c) => {
    for (let x = -w / 2 + 4; x < w / 2; x += 12) c.fillRect(x, -5, 3, 5);
  }, "#2c9b55");
  // a bush
  const bx = (r() - 0.5) * w * 0.6;
  s.sprite([part("#2f9a55", (c) => ell(c, bx, -18, 26, 16)), part("#3fbf6a", (c) => ell(c, bx - 8, -22, 14, 10)), part("#2f9a55", (c) => ell(c, bx + 14, -16, 14, 11))], "#1f6a3a");
  // flowers
  const n = Math.max(5, Math.floor(w / 34));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 18 + ((i + r() * 0.7) / n) * (w - 36);
    drawFlower(s, x, -6, 26 + r() * (h - 44), Math.floor(r() * 1000), t);
  }
  // a toadstool
  const mx = (r() - 0.5) * w * 0.8;
  s.fill((c) => c.fillRect(mx - 3, -14, 6, 10), "#f4ecd8");
  s.sprite([part("#ff5a5a", (c) => ell(c, mx, -16, 10, 7))], "#a02a3a");
  s.fill((c) => {
    ell(c, mx - 4, -18, 2, 1.6);
    ell(c, mx + 3, -16, 2, 1.6);
  }, "#ffffff");
}

/* ----------------------------------------------------------- the one view */
const ANIMATED: DecorKind[] = ["tank", "tower", "garden", "flower"];

export const DecorArt = memo(function DecorArt({ kind, v, frame, layer }: { kind: DecorKind; v: number; frame: number; layer: "back" | "front" }) {
  const { w, h } = decorSize(kind, v);
  const t = frame / 8;
  const dep = `${kind}:${v}:${layer}:${ANIMATED.includes(kind) ? frame : 0}`;
  return (
    <Art
      w={w + 20}
      h={h + 10}
      dep={dep}
      draw={(s) => {
        switch (kind) {
          case "tank":
            drawTank(s, w, h, v, t);
            break;
          case "bed":
            drawBed(s, w, h, v, layer === "front");
            break;
          case "tree":
            drawTree(s, w, h, v);
            break;
          case "tower":
            drawTower(s, w, h, v, t);
            break;
          case "garden":
            drawGarden(s, w, h, v, t);
            break;
          case "flower":
            drawFlower(s, 0, -2, 56, v, t);
            break;
        }
      }}
    />
  );
});

/* --------------------------------------------------------------- lizard */
/** A white lizard with red eyes, head to the right, feet on the line y = 0. */
export const LizardArt = memo(function LizardArt({ frame, moving }: { frame: number; moving: number }) {
  const t = frame / 14;
  return (
    <Art
      w={190}
      h={60}
      dep={`${frame}:${moving.toFixed(1)}`}
      draw={(s) => {
        const run = moving;
        const ph = t * 16 * run;
        const waveAmp = 3 + 6 * run;
        const body = "#f6f6f8";
        const shade = "#d2d2e0";
        const edge = "#8a8aa6";
        // tail: a long taper that snakes
        const parts: Part[] = [];
        const tail: [number, number, number][] = [];
        for (let i = 0; i < 12; i++) {
          const k = i / 11;
          tail.push([-20 - i * 5.6, -13 + Math.sin(t * 9 * (0.4 + run) - i * 0.7) * waveAmp * k + k * 8, 7 * (1 - k * 0.88) + 0.8]);
        }
        tail.forEach(([x, y, r], i) => parts.push(part(i % 2 ? shade : body, (c) => ell(c, x, y, r + 1.5, r))));
        // legs under the body, two pairs in opposite step: the far side first (darker)
        const leg = (hx: number, off: number, far: boolean) => {
          const a = Math.sin(ph + off) * 8 * (run > 0.3 ? 1 : 0.15);
          const lift = Math.max(0, Math.cos(ph + off)) * 5 * run;
          const fx = hx + a;
          const fy = -3 - lift;
          return part(far ? "#aeaec4" : shade, (c) => {
            ell(c, hx, -9, 6, 5.5);
            ell(c, (hx + fx) / 2, (-9 + fy) / 2, 3.6, 5.5, 0);
            ell(c, fx + 2, fy, 6, 3.2);
          });
        };
        parts.push(leg(-14, Math.PI * 0.5, true), leg(15, Math.PI * 1.5, true));
        parts.push(part(body, (c) => ell(c, 0, -14, 25, 10)));
        parts.push(part(body, (c) => ell(c, 27, -15, 13, 8)));
        parts.push(part(body, (c) => ell(c, 36, -14, 7, 5.5)));
        parts.push(leg(-14, 0, false), leg(15, Math.PI, false));
        s.sprite(parts, edge);
        // a pale belly shading and a row of spots down the back
        s.fill((c) => {
          ell(c, 2, -8, 20, 3);
          for (let i = 0; i < 5; i++) ell(c, -14 + i * 8, -21, 2.2, 1.6);
        }, shade);
        // a big red eye
        s.fill((c) => ell(c, 30, -18.5, 3.6, 3.6), "#ff1f3a");
        s.fill((c) => ell(c, 31, -19.6, 1.2, 1.2), "#ffd0d8");
        s.fill((c) => c.fillRect(40, -14, 4, 1.5), "#8a8aa6");
      }}
    />
  );
});
