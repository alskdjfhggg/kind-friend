import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { bedSpec, blanketSpec, decorSize, tankSetup, tinyRng, towerSpec, treeSpec, type DecorKind } from "../core/decor";
import { festive, rigPerPx } from "../core/draw";
import { PixelSurface, PX, type Part } from "../core/pixel";
import { U } from "../core/world";
import { ell, mix, part, poly, type Ctx } from "./artkit";
import { drawXmasScene } from "./XmasArt";

const K = rigPerPx(U);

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
  // 4 octopus
  ["#e8584a", "#b66ae0", "#ff8a5a", "#5aa8d8", "#e89ac0"],
  // 5 mermaid: tail colours (hair colours are in MERMAID_HAIR)
  ["#38c8b8", "#a070e8", "#4aa8e8", "#ff7ab0", "#58d890"],
  // 6 blowfish
  ["#e8c860", "#8fb0c8", "#f09a50", "#8ac878", "#f0a8b8"],
  // 7 seahorse
  ["#ffd23c", "#ff9a3c", "#ff6a8a", "#b08af0", "#4ad8c0"],
  // 8 jellyfish
  ["#ff9ac8", "#7af0ff", "#b08af0", "#b8ff7a", "#f4f4ff"],
];
const MERMAID_HAIR = "#ffd24a";
const MERMAID_EYE = "#e8b020";
const SKIN = "#ffdcc4";

/** The rare ones: octopus, mermaid, blowfish, seahorse, jellyfish. Drawn facing right around (x, y). */
function drawRare(s: PixelSurface, x: number, y: number, dir: number, species: number, col: string, size: number, t: number, ph: number): void {
  const dark = "#2a2236";
  // the rare ones are drawn a bit bigger than the ordinary fish so they can be seen
  size *= [1.35, 1.8, 1.15, 1.3, 1.35][species - 4];
  const at = (fn: (c: Ctx) => void) => (c: Ctx) => {
    c.save();
    c.translate(x, y);
    c.scale(dir * size, size);
    fn(c);
    c.restore();
  };
  // a wavy stroke (colour comes from the fill call, the stroke is just a mask)
  const line = (w: number, pts: [number, number][]) =>
    at((c) => {
      c.lineWidth = w;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.strokeStyle = "#000";
      c.beginPath();
      pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
      c.stroke();
    });
  if (species === 4) {
    // octopus: a big soft head, eyes at the front, eight curling arms trailing behind
    const pulse = Math.sin(t * 2.2 + ph) * 1.2;
    for (let i = 0; i < 6; i++) {
      const sx = -9 + i * 3.6;
      const pts: [number, number][] = [];
      for (let j = 0; j <= 7; j++) {
        const u = j / 7;
        const curl = Math.max(0, u - 0.6) * 12;
        pts.push([sx + (i - 2.5) * u * 4.5 - u * 5 + Math.sin(t * 3 + i * 1.1 + u * 4) * 2.6 * u - curl * (i % 2 ? 1 : -0.6), 2 + u * 16 + pulse + Math.cos(t * 3 + i + u * 4) * 1.2 * u - curl * 0.5]);
      }
      s.fill(line(3.2 - (i % 2) * 0.4, pts), i % 2 ? col : mix2(col, dark, 0.15));
    }
    s.fill(at((c) => ell(c, -1, -7 - pulse * 0.3, 11 + pulse * 0.4, 11.5 + pulse * 0.5, 0.2)), col);
    s.fill(at((c) => ell(c, 0, 0, 11, 6.5)), col);
    s.fill(at((c) => ell(c, -5, -12, 3, 2, -0.3)), mix2(col, "#ffffff", 0.4));
    s.fill(at((c) => ell(c, 6, -2, 3.4, 3.8)), "#ffffff");
    s.fill(at((c) => ell(c, 7, -1.5, 1.6, 2.4)), dark);
    s.fill(at((c) => ell(c, -8, -2, 1.7, 1.7)), mix2(col, "#ffffff", 0.35));
    s.fill(at((c) => ell(c, -4, -6, 1.7, 1.7)), mix2(col, "#ffffff", 0.35));
    s.fill(at((c) => ell(c, 0, 1, 1.5, 1.5)), mix2(col, "#ffffff", 0.35));
  } else if (species === 5) {
    // mermaid: long flowing hair, shell top, a tail that swishes
    const wave = (px: number) => Math.sin(t * 4.5 + ph - px * 0.22) * (1 + -px * 0.12);
    const tail: [number, number][] = [];
    const tailLow: [number, number][] = [];
    for (let px = -2; px >= -20; px -= 3) {
      const hw = 6.4 - ((-px - 2) / 18) * 4;
      tail.push([px, wave(px) - hw + 1]);
      tailLow.unshift([px, wave(px) + hw + 1]);
    }
    const ex = wave(-20) + 1;
    s.fill(at((c) => poly(c, [...tail, [-26, ex - 12], [-22, ex], [-26, ex + 12], ...tailLow])), col);
    s.fill(at((c) => poly(c, [[-22, ex], [-26, ex - 12], [-25, ex - 6]])), mix2(col, "#ffffff", 0.4));
    s.fill(at((c) => poly(c, [[-4, wave(-4) - 1], [-14, wave(-14) - 2], [-14, wave(-14) + 1.5], [-4, wave(-4) + 3]])), mix2(col, "#ffffff", 0.35));
    // hair streaming back
    const hair: [number, number][] = [[16, -9], [11, -12]];
    for (let px = 8; px >= -10; px -= 3) hair.push([px, -9 + Math.sin(t * 3 + ph - px * 0.3) * 2 - (8 - px) * 0.12]);
    const hairLow: [number, number][] = [];
    for (let px = -10; px <= 14; px += 4) hairLow.push([px, -3 + Math.sin(t * 3 + ph - px * 0.3) * 2 - (8 - px) * 0.05]);
    s.fill(at((c) => poly(c, [...hair, ...hairLow])), MERMAID_HAIR);
    // body and arm, then the head
    s.fill(at((c) => ell(c, 5, 0, 8, 4.4, 0.05)), SKIN);
    s.fill(at((c) => poly(c, [[7, 2], [13, 7 + Math.sin(t * 4 + ph) * 1.2], [14, 5], [9, 0]])), SKIN);
    s.fill(at((c) => ell(c, 14, -5, 5, 5)), SKIN);
    s.fill(at((c) => ell(c, 11, -8, 5, 3.6, 0.2)), MERMAID_HAIR);
    s.fill(at((c) => ell(c, 5, -0.5, 3.4, 2.8)), "#ffb0d0");
    // gold eyes
    s.fill(at((c) => ell(c, 16.8, -5.4, 2.2, 2.2)), MERMAID_EYE);
    s.fill(at((c) => ell(c, 17.4, -5.4, 0.9, 0.9)), dark);
    s.fill(at((c) => c.fillRect(17, -2.5, 2, 1)), "#e8708a");
  } else if (species === 6) {
    // blowfish: now and then it puffs up into a spiky ball
    const k = Math.max(0, Math.min(1, Math.sin(t * 0.55 + ph) * 3 - 1.4));
    const r = 9 + k * 6;
    s.fill(at((c) => poly(c, [[-r + 2, 0], [-r - 6, -4 + Math.sin(t * 8 + ph) * 3], [-r - 6, 4 + Math.sin(t * 8 + ph) * 3]])), col);
    if (k > 0.25) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        s.fill(
          at((c) => poly(c, [[Math.cos(a - 0.12) * r, Math.sin(a - 0.12) * r], [Math.cos(a) * (r + 5 * k), Math.sin(a) * (r + 5 * k)], [Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r]])),
          "#8a7a40",
        );
      }
    }
    s.fill(at((c) => ell(c, 0, 0, r, r * (0.94 + k * 0.06))), col);
    s.fill(at((c) => ell(c, 0, r * 0.45, r * 0.75, r * 0.45)), "#fffbe0");
    s.fill(at((c) => ell(c, -1, -r * 0.6, 2, 1.4)), mix2(col, "#ffffff", 0.35));
    s.fill(at((c) => ell(c, -r * 0.35, -r * 0.15, 1.4, 1.4)), mix2(col, dark, 0.35));
    s.fill(at((c) => ell(c, r * 0.1, -r * 0.55, 1.4, 1.4)), mix2(col, dark, 0.35));
    s.fill(at((c) => ell(c, r * 0.45, -r * 0.3, 3.4, 3.4)), "#ffffff");
    s.fill(at((c) => ell(c, r * 0.52, -r * 0.3, 1.7, 1.7)), dark);
    s.fill(at((c) => ell(c, r * 0.95, r * 0.12, 2.4, 1.8)), "#ff9a8a");
    s.fill(at((c) => ell(c, -1, r * 0.1, 3.5, 1.8, 0.5 + Math.sin(t * 7 + ph) * 0.3)), mix2(col, "#ffffff", 0.2));
  } else if (species === 7) {
    // seahorse: upright, curled tail, a fluttering fin
    const sw = Math.sin(t * 2 + ph) * 1.2;
    s.fill(line(4, [[-1, 6], [-4 + sw, 11], [-1 + sw, 15], [2, 13], [1, 10]]), col);
    s.fill(line(5.5, [[2, -9], [0, -2], [1, 4]]), col);
    s.fill(at((c) => ell(c, 2, -5, 5.2, 7)), col);
    s.fill(at((c) => ell(c, 3.2, -4, 3.2, 5)), mix2(col, "#ffffff", 0.5));
    s.fill(at((c) => ell(c, 3, -13, 5, 4.4, 0.2)), col);
    s.fill(at((c) => poly(c, [[6, -14], [14, -12.5], [14, -10.5], [6, -10]])), col);
    s.fill(at((c) => poly(c, [[-2, -17], [1, -22], [3, -17]])), col);
    s.fill(at((c) => poly(c, [[-4, -9], [-8, -12], [-9, -7], [-6 - sw, -5]])), mix2(col, "#ffffff", 0.35));
    s.fill(at((c) => poly(c, [[-3 + sw * 0.4, -4], [-9, -5 + sw], [-9, 1 + sw], [-3, 2]])), mix2(col, "#ffffff", 0.45));
    s.fill(at((c) => c.fillRect(4, -15, 2, 2)), dark);
  } else {
    // jellyfish: a glowing bell that pulses, tentacles trailing
    const k = Math.sin(t * 2.6 + ph);
    const rx = 12 - k * 1.8;
    const ry = 9 + k * 1.6;
    for (let i = 0; i < 5; i++) {
      const bx = -8 + i * 4;
      const pts: [number, number][] = [];
      for (let j = 0; j <= 5; j++) pts.push([bx + Math.sin(t * 3 + i * 1.2 - j * 0.9) * 2.2 * (j / 5), -2 + j * 4.4 + k * j * 0.4]);
      s.fill(line(2.2, pts), mix2(col, "#ffffff", 0.25));
    }
    for (let i = 0; i < 2; i++) {
      const bx = -3 + i * 6;
      const pts: [number, number][] = [];
      for (let j = 0; j <= 4; j++) pts.push([bx + Math.sin(t * 2.4 + i * 2 - j) * 2 * (j / 4), -2 + j * 3.2]);
      s.fill(line(4, pts), mix2(col, "#ffffff", 0.55));
    }
    s.fill(
      at((c) => {
        c.beginPath();
        c.ellipse(0, -4, rx, ry, 0, Math.PI, 0);
        c.lineTo(rx, -3);
        for (let i = 0; i <= 5; i++) c.lineTo(rx - (i + 0.5) * ((2 * rx) / 6) , -3 + (i % 2 ? 0 : 2));
        c.lineTo(-rx, -3);
        c.closePath();
        c.fill();
      }),
      col,
    );
    s.fill(at((c) => ell(c, -3.5, -9 - k * 0.6, 4.5, 2.2, -0.4)), mix2(col, "#ffffff", 0.6));
    s.fill(at((c) => ell(c, 3, -5, 2, 1.5)), mix2(col, "#ffffff", 0.4));
    s.fill(at((c) => c.fillRect(-4, -6, 2, 2)), dark);
    s.fill(at((c) => c.fillRect(3, -6, 2, 2)), dark);
  }
}

/** Blend two #rrggbb colours (k = how much of b). */
function mix2(a: string, b: string, k: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const m = (i: number) => Math.round(p(a, i) * (1 - k) + p(b, i) * k);
  return `#${[0, 1, 2].map((i) => m(i).toString(16).padStart(2, "0")).join("")}`;
}

function drawFish(s: PixelSurface, x: number, y: number, dir: number, species: number, tone: number, size: number, t: number, ph = 0): void {
  const col = FISH_TONES[species][tone % 5];
  if (species >= 4) {
    drawRare(s, x, y, dir, species, col, size, t, ph);
    return;
  }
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
    drawFish(s, fx, fy, dir, f.species, f.tone, f.size, t, f.phase);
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

function bedPattern(c: Ctx, style: number, pattern: number, dark: string, rx: number, cy: number, ry: number, h: number): void {
  if (pattern === 0) return;
  c.fillStyle = dark;
  if (pattern === 1) {
    for (let y = cy + ry + 6; y < -4; y += 10) c.fillRect(-rx + 8, y, rx * 2 - 16, 3);
  } else if (pattern === 2) {
    for (let i = 0; i < 6; i++) {
      const px = -rx * 0.55 + (i % 3) * rx * 0.55;
      const py = cy + 10 + Math.floor(i / 3) * 16;
      ell(c, px, py, 4, 3);
      ell(c, px - 6, py + 4, 2.5, 2);
      ell(c, px + 6, py + 4, 2.5, 2);
      ell(c, px - 4, py + 9, 2, 1.6);
      ell(c, px + 4, py + 9, 2, 1.6);
    }
  } else {
    for (let yy = cy + 8; yy < -8; yy += 14) for (let xx = -rx + 16; xx < rx - 10; xx += 14) ell(c, xx, yy, 2.4, 2.4);
  }
  void style;
  void h;
}

function drawBed(s: PixelSurface, w: number, h: number, v: number, front: boolean): void {
  const sp = bedSpec(v);
  const [main, dark, cushion] = BED_TONES[sp.tone];
  const cy = -h * (sp.style === 1 || sp.style === 3 ? 0.48 : 0.62);
  const ry = h * (sp.style === 1 ? 0.14 : 0.2);
  const rx = w / 2;

  if (sp.style === 2) {
    // cardboard box
    if (!front) {
      s.sprite(
        [
          part("#c4a06a", (c) => c.fillRect(-rx, -h, w, h)),
          part("#3a2a42", (c) => c.fillRect(-rx + 6, -h + 6, w - 12, h * 0.55)),
          part(cushion, (c) => ell(c, 0, -h * 0.35, rx - 18, 10)),
        ],
        "#6a4a2a",
      );
      return;
    }
    s.sprite(
      [
        part("#d9b07a", (c) => {
          c.fillRect(-rx, -h * 0.4, w, h * 0.4);
          // open flaps
          poly(c, [[-rx, -h * 0.4], [-rx - 10, -h * 0.7], [-rx + 20, -h * 0.4]]);
          poly(c, [[rx, -h * 0.4], [rx + 10, -h * 0.7], [rx - 20, -h * 0.4]]);
        }),
      ],
      "#6a4a2a",
    );
    s.fill((c) => {
      c.fillRect(-rx + 4, -h * 0.22, w - 8, 3);
      c.fillRect(-4, -h * 0.4, 3, h * 0.4);
    }, "#a08050");
    return;
  }

  if (sp.style === 3) {
    // donut cushion
    if (!front) {
      s.sprite(
        [
          part(main, (c) => ell(c, 0, -h * 0.45, rx, h * 0.45)),
          part("#3a2a42", (c) => ell(c, 0, -h * 0.42, rx * 0.45, h * 0.22)),
          part(cushion, (c) => ell(c, 0, -h * 0.4, rx * 0.38, h * 0.16)),
        ],
        dark,
      );
      return;
    }
    s.sprite([part(main, (c) => {
      c.beginPath();
      c.ellipse(0, -h * 0.45, rx, h * 0.45, 0, 0.05 * Math.PI, 0.95 * Math.PI);
      c.ellipse(0, -h * 0.42, rx * 0.45, h * 0.22, 0, 0.95 * Math.PI, 0.05 * Math.PI, true);
      c.closePath();
      c.fill();
    })], dark);
    return;
  }

  if (sp.style === 4) {
    // mug / cup bed
    if (!front) {
      s.sprite(
        [
          part(main, (c) => {
            c.beginPath();
            c.moveTo(-rx + 8, -h);
            c.lineTo(rx - 8, -h);
            c.lineTo(rx, -4);
            c.lineTo(-rx, -4);
            c.closePath();
            c.fill();
          }),
          part("#3a2a42", (c) => ell(c, 0, -h + 10, rx - 14, 8)),
          part(cushion, (c) => ell(c, 0, -h + 14, rx - 22, 6)),
        ],
        dark,
      );
      return;
    }
    s.sprite(
      [
        part(main, (c) => {
          c.beginPath();
          c.moveTo(-rx, -h * 0.55);
          c.lineTo(rx, -h * 0.55);
          c.lineTo(rx - 6, -2);
          c.lineTo(-rx + 6, -2);
          c.closePath();
          c.fill();
          // handle
          c.lineWidth = 8;
          c.strokeStyle = "#000";
          c.beginPath();
          c.arc(rx + 2, -h * 0.35, 16, -0.7, 0.7);
          c.stroke();
        }),
      ],
      dark,
    );
    return;
  }

  if (sp.style === 5) {
    // cat-head shaped
    if (!front) {
      s.sprite(
        [
          part(main, (c) => {
            ell(c, 0, -h * 0.45, rx, h * 0.42);
            poly(c, [[-rx * 0.7, -h * 0.7], [-rx * 0.95, -h], [-rx * 0.35, -h * 0.75]]);
            poly(c, [[rx * 0.7, -h * 0.7], [rx * 0.95, -h], [rx * 0.35, -h * 0.75]]);
          }),
          part("#3a2a42", (c) => ell(c, 0, -h * 0.4, rx * 0.55, h * 0.22)),
          part(cushion, (c) => ell(c, 0, -h * 0.38, rx * 0.42, h * 0.14)),
        ],
        dark,
      );
      return;
    }
    s.sprite(
      [
        part(main, (c) => {
          c.beginPath();
          c.ellipse(0, -h * 0.45, rx, h * 0.42, 0, 0.1 * Math.PI, 0.9 * Math.PI);
          c.lineTo(rx - 10, -2);
          c.quadraticCurveTo(0, 6, -rx + 10, -2);
          c.closePath();
          c.fill();
        }),
      ],
      dark,
    );
    return;
  }

  if (sp.style === 6) {
    // little sofa
    if (!front) {
      s.sprite(
        [
          part(main, (c) => {
            c.fillRect(-rx, -h * 0.7, w, h * 0.7);
            c.fillRect(-rx, -h, 18, h * 0.35);
            c.fillRect(rx - 18, -h, 18, h * 0.35);
          }),
          part(dark, (c) => c.fillRect(-rx + 18, -h * 0.72, w - 36, 14)),
          part(cushion, (c) => {
            ell(c, -rx * 0.35, -h * 0.45, rx * 0.32, 12);
            ell(c, rx * 0.35, -h * 0.45, rx * 0.32, 12);
          }),
        ],
        dark,
      );
      return;
    }
    s.sprite(
      [
        part(main, (c) => {
          c.fillRect(-rx, -h * 0.38, w, h * 0.38);
          c.fillRect(-rx, -h * 0.38, 14, h * 0.38);
          c.fillRect(rx - 14, -h * 0.38, 14, h * 0.38);
        }),
      ],
      dark,
    );
    s.fill((c) => bedPattern(c, sp.style, sp.pattern, dark, rx, -h * 0.2, 4, h), dark);
    return;
  }

  // 0 woven basket, 1 wide bowl — round tub family
  if (!front) {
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
  if (sp.style === 0) {
    s.fill((c) => {
      for (let y = cy + ry + 8; y < -4; y += 8) c.fillRect(-rx + 6 + (y < -h * 0.2 ? 0 : 4), y, w - 12 - (y < -h * 0.2 ? 0 : 8), 2);
    }, dark);
  } else {
    s.fill((c) => bedPattern(c, sp.style, sp.pattern, dark, rx, cy, ry, h), dark);
  }
  s.fill((c) => {
    c.lineWidth = 5;
    c.strokeStyle = "#000";
    c.beginPath();
    c.ellipse(0, cy, rx - 2, ry - 1, 0, 0.04 * Math.PI, 0.96 * Math.PI);
    c.stroke();
  }, "#f4d8a8");
}

/* -------------------------------------------------------------- blanket */
const BLANKET_TONES: [string, string, string][] = [
  ["#e63946", "#ffffff", "#1f7a45"],
  ["#3d7bff", "#ffd23c", "#ffffff"],
  ["#c77dff", "#ff8fb8", "#ffffff"],
  ["#2f8f4e", "#fff3a0", "#e63946"],
  ["#ff8fb8", "#ffffff", "#c77dff"],
  ["#c45a28", "#f4e0c0", "#6a4a2a"],
];

function drawBlanket(s: PixelSurface, w: number, v: number): void {
  const sp = blanketSpec(v);
  const [a, b, ccol] = BLANKET_TONES[sp.tone];
  const hw = w / 2;
  // soft folded rectangle on the floor
  s.sprite(
    [
      part(a, (c) => {
        poly(c, [
          [-hw + 6, -6],
          [hw - 10, -10],
          [hw - 4, -2],
          [-hw + 2, 2],
        ]);
      }),
    ],
    mix(a, "#000000", 0.5),
  );
  s.fill((c) => {
    if (sp.pattern === 0) {
      for (let y = -18; y < 0; y += 7) c.fillRect(-hw + 10, y, w - 24, 3);
      for (let x = -hw + 14; x < hw - 14; x += 11) c.fillRect(x, -22, 3, 20);
    } else if (sp.pattern === 1) {
      for (let i = 0; i < 8; i++) c.fillRect(-hw + 12 + i * ((w - 24) / 8), -20, 6, 16);
    } else if (sp.pattern === 2) {
      for (let i = 0; i < 5; i++) {
        const x = -hw * 0.6 + i * hw * 0.3;
        ell(c, x, -12, 5, 5);
        ell(c, x - 5, -12, 5, 5);
        poly(c, [[x - 9, -10], [x + 9, -10], [x, -2]]);
      }
    } else if (sp.pattern === 3) {
      for (let i = 0; i < 6; i++) {
        const x = -hw * 0.55 + (i % 3) * hw * 0.55;
        const y = -16 + Math.floor(i / 3) * 8;
        for (let k = 0; k < 10; k++) {
          const th = (k / 10) * Math.PI * 2 - Math.PI / 2;
          c.fillRect(x + Math.cos(th) * (k % 2 ? 2 : 5) - 1, y + Math.sin(th) * (k % 2 ? 2 : 5) - 1, 2, 2);
        }
      }
    } else if (sp.pattern === 4) {
      c.fillRect(-hw + 12, -20, w - 28, 3);
      c.fillRect(-hw + 12, -6, w - 28, 3);
      c.fillRect(-hw + 12, -20, 3, 17);
      c.fillRect(hw - 18, -20, 3, 17);
    } else {
      for (let i = 0; i < 6; i++) {
        const x = -hw + 16 + (i % 3) * ((w - 40) / 3);
        const y = -18 + Math.floor(i / 3) * 8;
        c.fillRect(x, y, 18, 7);
      }
    }
  }, sp.pattern === 5 ? ccol : b);
  // a folded corner
  s.sprite([part(mix(a, "#ffffff", 0.15), (c) => poly(c, [[hw - 40, -18], [hw - 8, -22], [hw - 6, -8]]))], mix(a, "#000000", 0.45));
}

/* ----------------------------------------------------------------- tree */
const LEAF_PALS: [string, string, string][] = [
  ["#2f8f4e", "#4fb86a", "#1c5a34"], // dark green
  ["#7fd45a", "#a9ec7c", "#4a9a3a"], // light green
  ["#ff9cc4", "#ffcce0", "#e0709c"], // pink
  ["#d9482b", "#f2753a", "#9c2a1c"], // red: it drops autumn leaves
  ["#f0b73a", "#ffd96a", "#c98a1c"], // gold
];
const FRUITS = ["#e63946", "#ff9a1f", "#ffe14a", "#ff8fa3", "#7a4fc0", "#b0122e"];
const BLOSSOMS = ["#ffffff", "#ffd23c", "#ff7aa8", "#9ad0ff", "#c9a4ff", "#ff9a3c"];

function drawTree(s: PixelSurface, w: number, h: number, v: number, _t: number): void {
  const sp = treeSpec(v);
  const [main, light, dark] = LEAF_PALS[sp.pal];
  const r = tinyRng(v + 99);
  const conifer = sp.shape === "pine";
  const tw = 10 + w * 0.03;
  if (conifer) {
    // a short trunk under stacked boughs
    const trunkH = h * 0.13;
    s.sprite([part("#8a5a3a", (c) => c.fillRect(-tw, -trunkH - 4, tw * 2, trunkH + 4))], "#3e2a22");
    const tiers = 3 + Math.floor(r() * 3);
    const hc = h - trunkH;
    const step = hc / (tiers + 0.35);
    const tiersPts: { yb: number; yt: number; hw: number }[] = [];
    for (let i = 0; i < tiers; i++) {
      const yb = -trunkH - i * step * 0.8;
      const yt = yb - step * 1.45;
      const hw = (w / 2) * (1 - (i / tiers) * 0.72);
      tiersPts.push({ yb, yt, hw });
    }
    s.sprite(
      tiersPts.map((tp) =>
        part(main, (c) => {
          const pts: [number, number][] = [[0, tp.yt]];
          pts.push([tp.hw, tp.yb]);
          const n = 5;
          for (let k = 1; k < n; k++) pts.push([tp.hw - (tp.hw * 2 * k) / n, tp.yb + (k % 2 ? 7 : -1)]);
          pts.push([-tp.hw, tp.yb]);
          poly(c, pts);
        }),
      ),
      dark,
    );
    s.fill((c) => tiersPts.forEach((tp) => poly(c, [[0, tp.yt + 4], [-tp.hw * 0.58, tp.yb - 5], [-tp.hw * 0.2, tp.yb - 5]])), light);
    s.fill((c) => tiersPts.forEach((tp) => poly(c, [[tp.hw * 0.25, tp.yb - 8], [tp.hw * 0.7, tp.yb - 3], [tp.hw * 0.2, tp.yb - 3]])), dark);
    return;
  }
  // trunk with flared roots and a branch
  const base = sp.shape === "tall" ? 0.5 : sp.shape === "wide" ? 0.52 : sp.shape === "cloud" ? 0.56 : 0.64;
  s.sprite(
    [
      part("#8a5a3a", (c) => poly(c, [[-tw * 2, 0], [-tw, -40], [-tw * 0.9, -h * base], [tw * 0.9, -h * base], [tw, -40], [tw * 2, 0]])),
      part("#8a5a3a", (c) => poly(c, [[8, -h * (base - 0.3)], [44, -h * (base - 0.14)], [46, -h * (base - 0.14) - 8], [8, -h * (base - 0.3) - 18]])),
    ],
    "#3e2a22",
  );
  s.fill((c) => {
    c.lineWidth = 3;
    c.strokeStyle = "#000";
    for (const x of [-tw * 0.5, tw * 0.4]) {
      c.beginPath();
      c.moveTo(x, -4);
      c.lineTo(x * 0.6, -h * base * 0.95);
      c.stroke();
    }
  }, "#6a432c");
  // the crown: a cluster of blobs, lit from above
  const blobs: [number, number, number, number][] = [];
  const crown = (cx: number, cy: number, W: number, H: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.5;
      const d = 0.55 + r() * 0.3;
      blobs.push([cx + Math.cos(a) * W * 0.3 * d, cy + Math.sin(a) * H * 0.2 * d, W * (0.17 + r() * 0.06), H * (0.12 + r() * 0.04)]);
    }
    blobs.push([cx, cy, W * 0.3, H * 0.2]);
  };
  if (sp.shape === "cloud") {
    s.fill((c) => {
      c.lineWidth = 6;
      c.lineCap = "round";
      c.strokeStyle = "#000";
      for (const [x, y] of [[-0.22 * w, -0.58 * h], [0.22 * w, -0.62 * h], [0, -0.8 * h]]) {
        c.beginPath();
        c.moveTo(0, -h * base);
        c.lineTo(x * 0.6, y * 0.85);
        c.stroke();
      }
    }, "#8a5a3a");
    crown(-0.22 * w, -0.58 * h, w * 0.62, h * 0.55, 6);
    crown(0.22 * w, -0.62 * h, w * 0.62, h * 0.55, 6);
    crown(0, -0.8 * h, w * 0.6, h * 0.5, 6);
  } else if (sp.shape === "tall") crown(0, -h * 0.66, w * 1.05, h * 1.2, 9);
  else if (sp.shape === "wide") crown(0, -h * 0.6, w * 1.05, h * 0.85, 10);
  else crown(0, -h * 0.7, w, h, 8);
  s.sprite(blobs.map(([x, y, rx, ry]) => part(main, (c) => ell(c, x, y, rx, ry))), dark);
  s.fill((c) => blobs.forEach(([x, y, rx, ry]) => ell(c, x - rx * 0.25, y - ry * 0.35, rx * 0.5, ry * 0.4)), light);
  // a few dark leaf clumps
  s.fill((c) => {
    for (let i = 0; i < 14; i++) {
      const [bx, by, rx, ry] = blobs[Math.floor(r() * blobs.length)];
      ell(c, bx + (r() - 0.5) * rx * 1.2, by + (r() - 0.1) * ry * 0.9, 4, 3);
    }
  }, dark);
  // fruit hanging in the leaves, or blossom all over
  if (sp.deco === 1) {
    const col = FRUITS[sp.kind % 6];
    const n = 9 + Math.floor(r() * 12);
    const rad = 3.6 + r() * 2.4;
    for (let i = 0; i < n; i++) {
      const [bx, by, rx, ry] = blobs[Math.floor(r() * blobs.length)];
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.8;
      const fx = bx + Math.cos(a) * rx * d;
      const fy = by + Math.sin(a) * ry * d;
      s.sprite([part(col, (c) => ell(c, fx, fy, rad, rad))], mix(col, "#000000", 0.5));
      s.fill((c) => ell(c, fx - rad * 0.3, fy - rad * 0.35, rad * 0.28, rad * 0.28), mix(col, "#ffffff", 0.7));
    }
  } else if (sp.deco === 2) {
    const col = BLOSSOMS[sp.pal === 2 ? sp.kind % 2 : sp.kind % 6];
    const n = 14 + Math.floor(r() * 16);
    for (let i = 0; i < n; i++) {
      const [bx, by, rx, ry] = blobs[Math.floor(r() * blobs.length)];
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 0.85;
      const fx = bx + Math.cos(a) * rx * d;
      const fy = by + Math.sin(a) * ry * d;
      s.fill((c) => {
        for (let k = 0; k < 5; k++) ell(c, fx + Math.cos((k / 5) * 6.283) * 3, fy + Math.sin((k / 5) * 6.283) * 3, 2.2, 2.2);
      }, col);
      s.fill((c) => ell(c, fx, fy, 1.5, 1.5), "#ffd23c");
    }
  }
}

/* ---------------------------------------------------------------- tower */
const CARPETS: [string, string][] = [
  ["#c9a4e8", "#9a74c0"],
  ["#8fd0c0", "#5aa898"],
  ["#ffc08a", "#d98f55"],
  ["#f4a0b8", "#c97690"],
  ["#9bbcf0", "#6f8fc8"],
];

function drawTower(s: PixelSurface, v: number, t: number): void {
  const sp = towerSpec(v);
  const [carpet, dark] = CARPETS[sp.pal % 5];
  const rope = "#d8c08a";
  const OUT = "#4a3350";
  const deck = (cx: number, top: number, hw: number) =>
    s.sprite([part(carpet, (c) => c.fillRect(cx - hw, -(top + 8), hw * 2, 12)), part(dark, (c) => c.fillRect(cx - hw, -(top - 4), hw * 2, 6))], OUT);
  const post = (x0: number, x1: number, y1: number, y0 = -14) => {
    s.sprite([part(rope, (c) => c.fillRect(x0, y1, x1 - x0, y0 - y1))], "#6a5a3a");
    s.fill((c) => {
      for (let y = y1 + 6; y < y0 - 4; y += 9) c.fillRect(x0, y, x1 - x0, 2);
    }, "#a8905a");
  };
  const base = (hw: number) => s.sprite([part(carpet, (c) => c.fillRect(-hw, -16, hw * 2, 16))], OUT);
  const ball = (x: number, y0: number, len: number, col = "#ff6f91") => {
    const sw = Math.sin(t * 2.2) * 6;
    s.fill((c) => {
      c.lineWidth = 3;
      c.strokeStyle = "#000";
      c.beginPath();
      c.moveTo(x, y0);
      c.lineTo(x + sw, y0 + len);
      c.stroke();
    }, "#e8e8f0");
    s.sprite([part(col, (c) => ell(c, x + sw, y0 + len + 8, 9, 9))], mix(col, "#000000", 0.45));
  };
  const door = (x: number, y: number, rx: number, ry: number) => s.fill((c) => ell(c, x, y, rx, ry), "#2a1c34");
  switch (sp.style) {
    case 1: {
      // a tall post with two decks and a little bowl on the lower one
      base(66);
      post(-14, 14, -(sp.top - 2));
      deck(34, 120, 40);
      s.fill((c) => ell(c, 40, -128, 20, 6), "#2a1c34");
      s.fill((c) => ell(c, 40, -127, 15, 4), mix(carpet, "#ffffff", 0.35));
      deck(0, sp.top, sp.hw);
      ball(-34, -(sp.top - 4), 38);
      break;
    }
    case 2: {
      // a stacked condo: a roomy box under a smaller box under a wide roof
      s.sprite([part(carpet, (c) => c.fillRect(-112, -66, 224, 66)), part(dark, (c) => c.fillRect(-112, -8, 224, 8))], OUT);
      door(-50, -30, 22, 28);
      door(52, -34, 16, 16);
      s.sprite([part(carpet, (c) => c.fillRect(-84, -142, 168, 76)), part(dark, (c) => c.fillRect(-84, -70, 168, 4))], OUT);
      door(0, -104, 24, 24);
      post(100, 114, -(sp.top - 4), -2);
      deck(0, sp.top, sp.hw);
      ball(-70, -(sp.top - 4), 20, "#ffd23c");
      break;
    }
    case 3: {
      // two posts, a roof deck, and a hammock slung between them
      base(116);
      post(-92, -66, -(sp.top - 2));
      post(66, 92, -(sp.top - 2));
      s.fill((c) => {
        c.lineWidth = 11;
        c.lineCap = "round";
        c.strokeStyle = "#000";
        c.beginPath();
        c.moveTo(-70, -128);
        c.quadraticCurveTo(0, -48, 70, -128);
        c.stroke();
      }, dark);
      s.fill((c) => {
        c.lineWidth = 3;
        c.lineCap = "round";
        c.strokeStyle = "#000";
        c.beginPath();
        c.moveTo(-66, -131);
        c.quadraticCurveTo(0, -57, 66, -131);
        c.stroke();
      }, mix(carpet, "#ffffff", 0.3));
      deck(0, sp.top, sp.hw);
      break;
    }
    case 4: {
      // stairs of boxes up to a tall tower with the platform on top
      const step = (x0: number, x1: number, hgt: number) => s.sprite([part(carpet, (c) => c.fillRect(x0, -hgt, x1 - x0, hgt)), part(dark, (c) => c.fillRect(x0, -hgt, x1 - x0, 6))], OUT);
      step(-124, -80, 44);
      step(-80, -36, 88);
      step(-36, 14, 130);
      s.sprite([part(carpet, (c) => c.fillRect(26, -(sp.top - 4), 76, sp.top - 4))], OUT);
      door(64, -34, 20, 24);
      s.fill((c) => ell(c, 64, -100, 14, 14), "#2a1c34");
      deck(sp.cx, sp.top, sp.hw);
      ball(104, -(sp.top - 4), 34, "#5aa6ff");
      break;
    }
    default: {
      // the original: a house on the left, a post in the middle, a platform on top
      base(70);
      post(-12, 12, -(sp.top - 2));
      s.sprite([part(carpet, (c) => c.fillRect(-96, -112, 62, 60)), part(dark, (c) => c.fillRect(-96, -52, 62, 6))], OUT);
      door(-65, -80, 15, 17);
      s.fill((c) => c.fillRect(-34, -100, 22, 6), dark);
      deck(0, sp.top, sp.hw);
      ball(48, -(sp.top - 4), 44);
    }
  }
}

/* --------------------------------------------------------------- flowers */
export const BLOOMS = ["#ff6f91", "#ffd23c", "#ffffff", "#c77dff", "#ff9a3c", "#5aa6ff", "#ff4d5e", "#ff9cc4", "#ff7a5c", "#8fd8ff", "#b9a4ff", "#fff0b8"];
/** how many different kinds of flower there are */
export const FLOWER_KINDS = 14;

/**
 * One flower on a stem, rooted at (x, base). The variant number picks the kind (daisy, tulip, five-petal, sunflower, rose,
 * bluebell, lavender, dandelion clock, cherry blossom, poppy, cosmos, lily, pansy, hydrangea), its colour and a second colour.
 */
function drawFlower(s: PixelSurface, x: number, base: number, h: number, v: number, t: number, z = 1): void {
  const F = (fn: (c: Ctx) => void, color: string) =>
    s.fill((c) => {
      c.save();
      c.scale(z, z);
      fn(c);
      c.restore();
    }, color);
  const col = BLOOMS[v % 12];
  const acc = BLOOMS[(Math.floor(v / 168) + 5 + (v % 12)) % 12];
  const shape = Math.floor(v / 12) % FLOWER_KINDS;
  const sw = Math.sin(t * 1.7 + x * 0.09) * 3;
  const hx = x + sw;
  const hy = base - h;
  const stem = shape === 7 ? "#7fbf8a" : "#2c9b55";
  F((c) => {
    c.lineWidth = 3;
    c.lineCap = "round";
    c.strokeStyle = "#000";
    c.beginPath();
    c.moveTo(x, base);
    c.quadraticCurveTo(x + sw * 0.2, base - h * 0.5, hx, hy);
    c.stroke();
  }, stem);
  F((c) => {
    ell(c, x - 6, base - h * 0.35, 6, 3, -0.6);
    if (shape !== 6) ell(c, x + 6, base - h * 0.5, 6, 3, 0.6);
  }, "#3fbf6a");
  const ring = (n: number, dist: number, rx: number, ry: number, off = 0) => (c: Ctx) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + off;
      ell(c, hx + Math.cos(a) * dist, hy + Math.sin(a) * dist, rx, ry, a);
    }
  };
  switch (shape) {
    case 0: // a daisy: narrow petals round a bright eye
      F(ring(8, 6.5, 4.6, 2.4), col);
      F((c) => ell(c, hx, hy, 3.8, 3.8), col === "#ffd23c" ? "#ff9a3c" : "#ffd23c");
      break;
    case 1: // a tulip
      F((c) => {
        ell(c, hx, hy + 1, 7, 8);
        poly(c, [[hx - 7, hy - 2], [hx - 5, hy - 11], [hx - 1, hy - 4], [hx, hy - 12], [hx + 1, hy - 4], [hx + 5, hy - 11], [hx + 7, hy - 2]]);
      }, col);
      F((c) => ell(c, hx - 2, hy, 2.5, 4), mix(col, "#ffffff", 0.55));
      break;
    case 2: // a five-petal bloom
      F(ring(5, 6, 4.6, 3.6, -Math.PI / 2), col);
      F((c) => ell(c, hx, hy, 3, 3), "#ffe56a");
      break;
    case 3: // a sunflower
      F(ring(12, 8.5, 5.4, 2.3), "#ffb81f");
      F(ring(12, 7.5, 5, 2.2, 0.26), "#ffd23c");
      F((c) => ell(c, hx, hy, 6, 6), "#6b3a1e");
      F((c) => ell(c, hx, hy, 3.2, 3.2), "#3d2010");
      break;
    case 4: // a rose
      F((c) => ell(c, hx, hy, 8, 7.2), mix(col, "#000000", 0.28));
      F((c) => ell(c, hx, hy - 0.6, 6.2, 5.4), col);
      F((c) => ell(c, hx + 1, hy, 3.8, 3.4), mix(col, "#000000", 0.22));
      F((c) => {
        c.lineWidth = 1.2;
        c.strokeStyle = "#000";
        c.beginPath();
        c.arc(hx, hy, 2.4, 0.4, 5.6);
        c.arc(hx + 0.6, hy - 0.4, 5, 3.6, 8.4);
        c.stroke();
      }, mix(col, "#ffffff", 0.45));
      break;
    case 5: // a bluebell: three nodding bells
      F((c) => {
        for (const [bx, by] of [[-5, 3], [3, -4], [-1, 9]]) {
          ell(c, hx + bx, hy + by - 3, 3.4, 2.6);
          poly(c, [[hx + bx - 3.2, hy + by - 3], [hx + bx + 3.2, hy + by - 3], [hx + bx + 5.2, hy + by + 4], [hx + bx - 5.2, hy + by + 4]]);
        }
      }, col);
      F((c) => {
        for (const [bx, by] of [[-5, 3], [3, -4], [-1, 9]]) ell(c, hx + bx, hy + by + 4, 5.2, 1.4);
      }, mix(col, "#ffffff", 0.5));
      break;
    case 6: // lavender: little florets all the way up the stem
      F((c) => {
        for (let i = 0; i < 7; i++) {
          const yy = hy + i * 3.2;
          const side = i % 2 ? 1 : -1;
          ell(c, hx + side * 2.2 - sw * 0.2 * i * 0.15, yy, 2.8, 3.4);
          ell(c, hx - side * 1.2, yy + 1.6, 2.4, 3);
        }
        ell(c, hx, hy - 3, 2.4, 3.6);
      }, col);
      break;
    case 7: // a dandelion clock
      F((c) => ell(c, hx, hy, 8.5, 8.5), "#f6f6fa");
      F((c) => {
        c.lineWidth = 1;
        c.strokeStyle = "#000";
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          c.beginPath();
          c.moveTo(hx, hy);
          c.lineTo(hx + Math.cos(a) * 8.5, hy + Math.sin(a) * 8.5);
          c.stroke();
        }
      }, "#c3c8dd");
      F((c) => ell(c, hx, hy, 2.4, 2.4), "#a8aec8");
      break;
    case 8: // cherry blossom
      F(ring(5, 5, 4.6, 4, -Math.PI / 2), mix(col, "#ffffff", 0.55));
      F(ring(5, 2.6, 1.6, 1.2, -Math.PI / 2 + 0.6), "#e0457b");
      F((c) => ell(c, hx, hy, 1.6, 1.6), "#ffe56a");
      break;
    case 9: // a poppy: a big crumpled cup round a dark heart
      F((c) => {
        ell(c, hx - 4, hy - 1, 6, 6.4);
        ell(c, hx + 4, hy - 1, 6, 6.4);
        ell(c, hx, hy + 3, 6.6, 5.2);
        ell(c, hx, hy - 4, 5.6, 5);
      }, col);
      F((c) => ell(c, hx, hy, 2.6, 2.6), "#2a1a2a");
      F(ring(6, 4, 0.9, 0.9), "#2a1a2a");
      break;
    case 10: // a cosmos: eight long petals
      F(ring(8, 6.8, 6, 2.3), col);
      F(ring(8, 9.5, 2.4, 1.4), mix(col, "#ffffff", 0.45));
      F((c) => ell(c, hx, hy, 2.8, 2.8), "#ffcf2a");
      break;
    case 11: // a star lily
      F((c) => {
        const pts: [number, number][] = [];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          const r = i % 2 ? 5.4 : 10.5;
          pts.push([hx + Math.cos(a) * r, hy + Math.sin(a) * r]);
        }
        poly(c, pts);
      }, col);
      F(ring(6, 3.4, 2.2, 0.9, -Math.PI / 2), mix(col, "#000000", 0.35));
      F(ring(3, 3, 1, 1, 0.4), acc);
      break;
    case 12: // a pansy
      F((c) => {
        ell(c, hx - 4.5, hy - 4.6, 5, 5.6);
        ell(c, hx + 4.5, hy - 4.6, 5, 5.6);
      }, col);
      F((c) => {
        ell(c, hx - 6, hy + 1, 4.6, 4.6);
        ell(c, hx + 6, hy + 1, 4.6, 4.6);
        ell(c, hx, hy + 5.6, 5.6, 4.8);
      }, acc === col ? "#ffd23c" : acc);
      F((c) => ell(c, hx, hy + 1, 3.6, 3.6), "#3a1f5a");
      F((c) => ell(c, hx, hy + 1, 1.4, 1.4), "#ffd23c");
      break;
    default: // a hydrangea ball
      F((c) => {
        for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - (j === 1 ? 0 : 1); i++) ell(c, hx + (i - (3.5 - (j === 1 ? 0 : 1)) / 2 - 0.2) * 5.2, hy + (j - 1) * 4.6, 3.1, 3.1);
      }, col);
      F((c) => {
        for (let i = 0; i < 4; i++) ell(c, hx + (i - 1.5) * 4.6 + 1, hy + (i % 2 ? -3 : 3) - 1, 1.6, 1.6);
      }, mix(col, "#ffffff", 0.6));
  }
}

const GRASS: [string, string][] = [
  ["#3fbf6a", "#2c9b55"],
  ["#6fcf4a", "#4aa83a"],
  ["#2fa37a", "#1f7a58"],
  ["#9bd84a", "#6aab2e"],
];

function drawGarden(s: PixelSurface, w: number, h: number, v: number, t: number): void {
  const r = tinyRng(v + 7);
  const [g1, g2] = GRASS[Math.floor(r() * GRASS.length)];
  const lush = 6 + r() * 14;
  // grass
  s.fill((c) => {
    c.beginPath();
    c.moveTo(-w / 2, 0);
    for (let x = -w / 2; x <= w / 2; x += 6) c.lineTo(x, -6 - (Math.sin(x * 0.31 + v) * 0.5 + 0.5) * lush - ((x / 6) % 2 === 0 ? 4 : 0));
    c.lineTo(w / 2, 0);
    c.closePath();
    c.fill();
  }, g1);
  s.fill((c) => {
    for (let x = -w / 2 + 4; x < w / 2; x += 12) c.fillRect(x, -5, 3, 5);
  }, g2);
  // tall tufts of grass
  const tufts = Math.floor(r() * 7);
  s.fill((c) => {
    c.lineWidth = 3;
    c.lineCap = "round";
    c.strokeStyle = "#000";
    for (let i = 0; i < tufts; i++) {
      const x = (r() - 0.5) * (w - 30);
      const hh = 16 + r() * 22;
      for (const k of [-1, 0, 1]) {
        c.beginPath();
        c.moveTo(x, -4);
        c.quadraticCurveTo(x + k * 3, -hh * 0.6, x + k * 7 + Math.sin(t * 1.5 + x) * 2, -hh);
        c.stroke();
      }
    }
  }, g2);
  // stones
  const stones = Math.floor(r() * 4);
  for (let i = 0; i < stones; i++) {
    const x = (r() - 0.5) * (w - 40);
    s.sprite([part("#b9bcc8", (c) => ell(c, x, -6, 7 + r() * 6, 5 + r() * 3))], "#6a6e80");
  }
  // bushes
  const bushes = Math.floor(r() * 3);
  for (let i = 0; i < bushes; i++) {
    const bx = (r() - 0.5) * w * 0.7;
    const sc = 0.6 + r() * 0.6;
    s.sprite([part("#2f9a55", (c) => ell(c, bx, -18 * sc, 26 * sc, 16 * sc)), part("#3fbf6a", (c) => ell(c, bx - 8 * sc, -22 * sc, 14 * sc, 10 * sc)), part("#2f9a55", (c) => ell(c, bx + 14 * sc, -16 * sc, 14 * sc, 11 * sc))], "#1f6a3a");
  }
  // flowers: a few kinds and a few colours, or the lot
  const kinds = r() < 0.25 ? null : Array.from({ length: 1 + Math.floor(r() * 4) }, () => Math.floor(r() * FLOWER_KINDS));
  const cols = r() < 0.4 ? null : Array.from({ length: 1 + Math.floor(r() * 4) }, () => Math.floor(r() * 12));
  const spacing = 16 + r() * 34;
  const n = Math.max(4, Math.floor(w / spacing));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 14 + ((i + r() * 0.7) / n) * (w - 28);
    const shape = kinds && r() < 0.88 ? kinds[Math.floor(r() * kinds.length)] : Math.floor(r() * FLOWER_KINDS);
    const col = cols && r() < 0.88 ? cols[Math.floor(r() * cols.length)] : Math.floor(r() * 12);
    drawFlower(s, x, -6, 22 + r() * Math.max(10, h - 40), shape * 12 + col + 168 * Math.floor(r() * 6), t);
  }
  // toadstools
  const caps = Math.floor(r() * 4);
  for (let i = 0; i < caps; i++) {
    const mx = (r() - 0.5) * w * 0.85;
    const sc = 0.7 + r() * 0.6;
    s.fill((c) => c.fillRect(mx - 3 * sc, -14 * sc, 6 * sc, 10 * sc), "#f4ecd8");
    s.sprite([part("#ff5a5a", (c) => ell(c, mx, -16 * sc, 10 * sc, 7 * sc))], "#a02a3a");
    s.fill((c) => {
      ell(c, mx - 4 * sc, -18 * sc, 2 * sc, 1.6 * sc);
      ell(c, mx + 3 * sc, -16 * sc, 2 * sc, 1.6 * sc);
    }, "#ffffff");
  }
}

/* ----------------------------------------------------------- the one view */
const ANIMATED: DecorKind[] = ["tank", "tower", "garden", "flower", "xmas"];
const animated = (kind: DecorKind) => ANIMATED.includes(kind);

export const DecorArt = memo(function DecorArt({ kind, v, frame, layer }: { kind: DecorKind; v: number; frame: number; layer: "back" | "front" }) {
  const { w, h } = decorSize(kind, v);
  const t = frame / 8;
  const dep = `${kind}:${v}:${layer}:${animated(kind) ? frame : 0}`;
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
            drawTree(s, w, h, v, t);
            break;
          case "tower":
            drawTower(s, v, t);
            break;
          case "garden":
            drawGarden(s, w, h, v, t);
            break;
          case "flower":
            drawFlower(s, 0, -2, 34 + (Math.floor(v / 2016) % 7) * 4, v, t, 1.5);
            break;
          case "xmas":
            drawXmasScene(s, v, t);
            break;
          case "blanket":
            drawBlanket(s, w, v);
            break;
        }
      }}
    />
  );
});

/* --------------------------------------------------------------- lizard */
/** A white lizard with red eyes, head to the right, feet on the line y = 0. */
export const LizardArt = memo(function LizardArt({ frame, moving, eating = false }: { frame: number; moving: number; eating?: boolean }) {
  const t = frame / 14;
  const santa = festive.santa;
  return (
    <Art
      w={190}
      h={santa ? 100 : 60}
      dep={`${frame}:${moving.toFixed(1)}:${santa ? 1 : 0}:${eating ? 1 : 0}`}
      draw={(s) => {
        const run = moving;
        const ph = t * 16 * run;
        const waveAmp = 3 + 6 * run;
        const body = "#f6f6f8";
        const shade = "#d2d2e0";
        const edge = "#8a8aa6";
        const parts: Part[] = [];
        const tail: [number, number, number][] = [];
        for (let i = 0; i < 12; i++) {
          const k = i / 11;
          tail.push([-20 - i * 5.6, -13 + Math.sin(t * 9 * (0.4 + run) - i * 0.7) * waveAmp * k + k * 8, 7 * (1 - k * 0.88) + 0.8]);
        }
        tail.forEach(([x, y, r], i) => parts.push(part(i % 2 ? shade : body, (c) => ell(c, x, y, r + 1.5, r))));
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
        s.fill((c) => {
          ell(c, 2, -8, 20, 3);
          for (let i = 0; i < 5; i++) ell(c, -14 + i * 8, -21, 2.2, 1.6);
        }, shade);
        if (eating) {
          // jaws wide open for the candy gulp
          s.fill((c) => {
            ell(c, 42, -12, 9, 7);
            c.fillRect(38, -14, 12, 5);
          }, "#3a2030");
          s.fill((c) => ell(c, 46, -10, 4, 2.5), "#ff6a8a");
        } else {
          s.fill((c) => c.fillRect(40, -14, 4, 1.5), "#8a8aa6");
        }
        if (santa) {
          // sit on the crown; eye is stamped after so the brim never clips it
          const hx = 26;
          const hy = -21;
          s.sprite(
            [part("#d8262f", (c) => poly(c, [[hx - 10, hy], [hx + 12, hy - 2], [hx + 4, hy - 18], [hx - 6, hy - 24], [hx - 16, hy - 14]]))],
            "#8a1a22",
          );
          s.fill((c) => ell(c, hx + 1, hy - 1, 12, 3.2, -0.08), "#ffffff");
          s.sprite([part("#ffffff", (c) => ell(c, hx - 14, hy - 18, 4.2, 4.2))], "#c8c8d0");
        }
        // full 2×2 red block — no highlight cell (that looked like a missing corner)
        {
          const [ax, ay] = s.toArt(30, -18);
          s.stamp(["rr", "rr"], ax, ay, { r: "#ff1f3a" });
        }
      }}
    />
  );
});

/** Hard candy still sealed in a twisted wrapper — big and readable in the air. */
export const CandyArt = memo(function CandyArt() {
  return (
    <Art
      w={120}
      h={64}
      dep="candy2"
      draw={(s) => {
        const cy = -18;
        // left / right twisted wrapper frills
        s.sprite(
          [
            part("#fff6e8", (c) => {
              poly(c, [
                [-52, cy - 2],
                [-22, cy - 14],
                [-22, cy + 10],
                [-52, cy + 6],
                [-46, cy + 2],
                [-54, cy - 2],
                [-44, cy - 6],
              ]);
              poly(c, [
                [52, cy - 2],
                [22, cy - 14],
                [22, cy + 10],
                [52, cy + 6],
                [46, cy + 2],
                [54, cy - 2],
                [44, cy - 6],
              ]);
            }),
          ],
          "#c9b8a0",
        );
        // wrapper body (striped, clearly packaged)
        s.sprite([part("#ff3b5c", (c) => ell(c, 0, cy, 26, 16))], "#a01830");
        s.fill((c) => ell(c, 0, cy, 26, 16), "#ff3b5c");
        s.fill((c) => {
          c.fillRect(-18, cy - 12, 8, 24);
          c.fillRect(-4, cy - 12, 8, 24);
          c.fillRect(10, cy - 12, 8, 24);
        }, "#ffe14a");
        // seam / twist rings where frill meets body
        s.fill((c) => {
          ell(c, -22, cy, 4, 11);
          ell(c, 22, cy, 4, 11);
        }, "#fff0d4");
        s.fill((c) => {
          c.fillRect(-50, cy - 1, 28, 2);
          c.fillRect(22, cy - 1, 28, 2);
        }, "#e8dcc8");
        // candy shine
        s.fill((c) => ell(c, -8, cy - 8, 7, 3.5), "#ffffff");
        s.fill((c) => ell(c, 6, cy + 4, 4, 2), "#ff8aa0");
      }}
    />
  );
});
