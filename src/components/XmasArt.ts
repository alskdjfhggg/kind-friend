import { tinyRng, xmasSpec, type XmasExtra, type XmasGift } from "../core/decor";
import { PixelSurface } from "../core/pixel";
import { edgeOf, ell, mix, part, poly, type Ctx } from "./artkit";

/** Tree body colours by style: [main, light, dark]. */
const TREE_COLS: [string, string, string][] = [
  ["#1f7a45", "#39a85f", "#0f4a2a"], // fir
  ["#1a6b3c", "#2f9a55", "#0c4024"], // slim
  ["#2a8f4e", "#5bc46f", "#145232"], // fluffy
  ["#e8f2ff", "#ffffff", "#a8c0d8"], // snowy white
  ["#ff8fb8", "#ffc0d8", "#d06090"], // pink
  ["#2a6a8a", "#4a9ab8", "#163848"], // blue spruce
  ["#d4a028", "#f0c84a", "#8a6810"], // gold
  ["#6a3a9a", "#9a6acc", "#3a1858"], // violet
];

const LIGHT_SETS: string[][] = [
  ["#ff4d5e", "#ffd23c", "#5aa6ff", "#5be07a", "#ff9cc4"],
  ["#fff3c0", "#ffe08a", "#ffd070", "#fff8e0", "#ffc878"],
  ["#e63946", "#2f8f4e", "#ffd23c", "#e63946", "#2f8f4e"],
  ["#a8e0ff", "#e0f4ff", "#7ec8f0", "#ffffff", "#b0d8ff"],
  ["#ffb0d0", "#c9a4ff", "#a8e8e0", "#ffe08a", "#ff9cc4"],
];

const BALL_SETS: string[][] = [
  ["#e63946", "#ffd23c", "#3d7bff", "#c77dff", "#ff8fb8", "#f4f4f8", "#ff9a1f"],
  ["#e63946", "#ffd23c", "#c98a1c", "#fff3a0", "#b0122e"],
  ["#c0d8f0", "#ffffff", "#5aa6ff", "#a8c8e8", "#e8f0ff"],
  ["#ffb0d0", "#c9a4ff", "#a8e8e0", "#ffe08a", "#ffd0e8"],
  ["#e63946", "#ff4d5e", "#b0122e", "#ff8a90", "#fff0f0"],
  ["#ff8fb8", "#c77dff", "#ffd0f0", "#9a6acc", "#ffffff"],
];

const WRAP_COLS = ["#e63946", "#3d7bff", "#ffd23c", "#2f8f4e", "#c77dff", "#ffffff", "#ff8fb8", "#c45a28", "#1a1a2e"];
const RIB_COLS = ["#ffd23c", "#ffffff", "#e63946", "#3d7bff", "#2f8f4e", "#ff8fb8"];

type Tier = { yb: number; yt: number; hw: number };

function tiersFor(style: number, w: number, h: number, potH: number): Tier[] {
  const fluffy = style === 2;
  const slim = style === 1;
  const n = fluffy ? 5 : slim ? 6 : h > 380 ? 5 : 4;
  const base = potH + 2;
  const hc = h - base - 26;
  const step = hc / (n + 0.45);
  const T: Tier[] = [];
  for (let i = 0; i < n; i++) {
    const yb = -base - i * step * (fluffy ? 0.72 : 0.8);
    const taper = slim ? 0.82 : fluffy ? 0.62 : 0.74;
    T.push({ yb, yt: yb - step * (fluffy ? 1.7 : 1.5), hw: (w / 2) * (1 - (i / n) * taper) });
  }
  return T;
}

function edgeAt(tp: Tier, y: number) {
  return tp.hw * Math.max(0, Math.min(1, (y - tp.yt) / (tp.yb - tp.yt)));
}

function drawBase(s: PixelSurface, kind: number, potH: number): void {
  if (kind === 0) {
    s.sprite([part("#6a432c", (c) => c.fillRect(-7, -potH - 10, 14, 14))], "#3e2a22");
    s.sprite([part("#c62f3a", (c) => poly(c, [[-30, -potH], [30, -potH], [24, 0], [-24, 0]])), part("#ffd23c", (c) => c.fillRect(-31, -potH, 62, 7))], "#6a1a22");
  } else if (kind === 1) {
    s.sprite([part("#c4a06a", (c) => poly(c, [[-36, -potH], [36, -potH], [28, 0], [-28, 0]]))], "#6a4a2a");
    s.fill((c) => {
      for (let y = -potH + 6; y < -4; y += 7) c.fillRect(-30, y, 60, 2);
    }, "#8a6840");
  } else if (kind === 2) {
    s.sprite([part("#8a5a3a", (c) => c.fillRect(-34, -potH, 68, potH))], "#3e2a22");
    s.fill((c) => {
      c.fillRect(-34, -potH, 68, 6);
      c.fillRect(-34, -potH / 2 - 2, 68, 4);
    }, "#6a432c");
  } else {
    s.sprite(
      [
        part("#f4f0e8", (c) => {
          c.beginPath();
          c.ellipse(0, -8, 48, 14, 0, 0, Math.PI * 2);
          c.fill();
        }),
        part("#e63946", (c) => {
          c.beginPath();
          c.ellipse(0, -8, 48, 14, 0, 0.15 * Math.PI, 0.85 * Math.PI);
          c.lineWidth = 5;
          c.strokeStyle = "#000";
          c.stroke();
        }),
      ],
      "#a8a090",
    );
  }
}

function drawGarland(s: PixelSurface, T: Tier[], kind: number): void {
  if (kind === 5) return;
  const cols = ["#ffd23c", "#e63946", "#c0d0e0", "#fff0e0", "#e63946"][kind];
  const bead = kind === 3 ? "#e63946" : kind === 1 ? "#ffd23c" : "#ffffff";
  T.forEach((tp) => {
    const y0 = tp.yb - (tp.yb - tp.yt) * 0.22;
    const y1 = tp.yb + 6;
    const hwA = edgeAt(tp, y0) * 0.92;
    const hwB = edgeAt(tp, tp.yb - 12) * 0.9;
    s.fill((c) => {
      c.lineWidth = kind === 4 ? 4.5 : 3.2;
      c.lineCap = "round";
      c.strokeStyle = "#000";
      c.beginPath();
      c.moveTo(-hwA, y0 - 6);
      c.quadraticCurveTo(0, y1 - 14, hwB, y0 - 2);
      c.stroke();
    }, cols);
    if (kind === 1 || kind === 3) {
      const n = Math.max(5, Math.round(tp.hw / 12));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        const x = -hwA + (hwB + hwA) * f;
        const y = (1 - f) * (1 - f) * (y0 - 6) + 2 * (1 - f) * f * (y1 - 14) + f * f * (y0 - 2);
        s.fill((c) => ell(c, x, y + 2, kind === 3 ? 3.2 : 2.4, kind === 3 ? 3.2 : 2.4), k % 2 ? bead : cols);
      }
    }
  });
}

function drawLights(s: PixelSurface, T: Tier[], set: string[], blinkMode: number, t: number): void {
  const blink = Math.floor(t * 2.5);
  T.forEach((tp, ti) => {
    const y0 = tp.yb - (tp.yb - tp.yt) * 0.35;
    const hw = edgeAt(tp, y0) * 0.88;
    const n = Math.max(4, Math.round(tp.hw / 14));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const x = -hw + hw * 2 * f;
      const y = y0 + Math.sin(f * Math.PI) * 10;
      const col = set[(k + ti) % set.length];
      let on = true;
      if (blinkMode === 0) on = (k + ti + blink) % 3 === 0;
      else if (blinkMode === 1) on = (k + blink) % n < n * 0.4;
      else if (blinkMode === 2) on = Math.sin(t * 4 + ti) > 0;
      if (on) {
        s.fill((c) => ell(c, x, y, 8, 8), mix(col, "#ffffff", 0.3));
        s.fill((c) => ell(c, x, y, 3.4, 3.4), "#ffffff");
      } else {
        s.sprite([part(mix(col, "#000000", 0.25), (c) => ell(c, x, y, 4.2, 4.2))], mix(col, "#000000", 0.6));
      }
    }
  });
}

function drawBaubles(s: PixelSurface, T: Tier[], set: string[], charm: number, r: () => number): void {
  const n = 9 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const tp = T[Math.floor(r() * T.length)];
    const y = tp.yt + (tp.yb - tp.yt) * (0.35 + r() * 0.55);
    const x = (r() * 2 - 1) * edgeAt(tp, y) * 0.72;
    const rad = 5 + r() * 3.5;
    const col = set[Math.floor(r() * set.length)];
    s.sprite([part(col, (c) => ell(c, x, y + rad, rad, rad))], edgeOf(col));
    s.fill((c) => ell(c, x - rad * 0.35, y + rad * 0.65, rad * 0.28, rad * 0.28), "#ffffff");
    s.fill((c) => c.fillRect(x - 2, y - 1, 4, 3), "#ffd23c");
  }
  if (charm === 0) return;
  for (let i = 0; i < 5; i++) {
    const tp = T[Math.floor(r() * T.length)];
    const y = tp.yt + (tp.yb - tp.yt) * (0.4 + r() * 0.45);
    const x = (r() * 2 - 1) * edgeAt(tp, y) * 0.65;
    if (charm === 1) {
      s.sprite(
        [
          part("#ffd23c", (c) => {
            const pts: [number, number][] = [];
            for (let k = 0; k < 10; k++) {
              const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
              pts.push([x + Math.cos(a) * (k % 2 ? 3 : 7), y + Math.sin(a) * (k % 2 ? 3 : 7)]);
            }
            poly(c, pts);
          }),
        ],
        "#c98a1c",
      );
    } else if (charm === 2) {
      s.sprite([part("#ffd23c", (c) => ell(c, x, y + 6, 6, 7))], "#c98a1c");
      s.fill((c) => c.fillRect(x - 1.5, y - 2, 3, 4), "#c98a1c");
    } else if (charm === 3) {
      s.fill((c) => {
        for (let a = 0; a < 6; a++) {
          const th = (a / 6) * Math.PI * 2;
          c.fillRect(x + Math.cos(th) * 5 - 1, y + Math.sin(th) * 5 - 1, 2, 2);
        }
        ell(c, x, y, 2.5, 2.5);
      }, "#e8f4ff");
    } else if (charm === 4) {
      s.sprite(
        [
          part("#e63946", (c) => {
            ell(c, x - 5, y, 5, 3.5, -0.5);
            ell(c, x + 5, y, 5, 3.5, 0.5);
          }),
        ],
        "#6a1a22",
      );
    } else {
      for (const [col, dash] of [["#ffffff", false], ["#e63946", true]] as [string, boolean][]) {
        s.fill((c) => {
          c.lineWidth = 3.5;
          c.lineCap = "butt";
          c.strokeStyle = "#000";
          if (dash) c.setLineDash([3, 4]);
          c.beginPath();
          c.moveTo(x, y + 14);
          c.lineTo(x, y);
          c.arc(x + 4, y, 4, Math.PI, Math.PI * 2.1);
          c.stroke();
          c.setLineDash([]);
        }, col);
      }
    }
  }
}

function drawTopper(s: PixelSurface, kind: number, top: number, t: number): void {
  if (kind === 0) {
    s.sprite(
      [
        part("#ffd23c", (c) => {
          const pts: [number, number][] = [];
          for (let i = 0; i < 10; i++) {
            const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
            pts.push([Math.cos(a) * (i % 2 ? 8 : 18), top - 4 + Math.sin(a) * (i % 2 ? 8 : 18)]);
          }
          poly(c, pts);
        }),
      ],
      "#c98a1c",
    );
    const pulse = 5 + Math.sin(t * 5) * 3;
    s.fill((c) => {
      c.lineWidth = 2.4;
      c.lineCap = "round";
      c.strokeStyle = "#000";
      for (const a of [-Math.PI / 4, (-3 * Math.PI) / 4, Math.PI / 4, (3 * Math.PI) / 4, 0, Math.PI]) {
        c.beginPath();
        c.moveTo(Math.cos(a) * 20, top - 4 + Math.sin(a) * 20);
        c.lineTo(Math.cos(a) * (20 + pulse), top - 4 + Math.sin(a) * (20 + pulse));
        c.stroke();
      }
    }, "#fff3a0");
  } else if (kind === 1) {
    s.sprite(
      [
        part("#fff6e8", (c) => {
          ell(c, 0, top - 10, 8, 8);
          poly(c, [[-10, top - 2], [10, top - 2], [14, top + 16], [-14, top + 16]]);
        }),
        part("#ffd23c", (c) => {
          ell(c, -10, top - 16, 7, 4, -0.6);
          ell(c, 10, top - 16, 7, 4, 0.6);
          ell(c, 0, top - 22, 9, 5);
        }),
      ],
      "#c8b090",
    );
  } else if (kind === 2) {
    s.sprite(
      [
        part("#e63946", (c) => {
          ell(c, -10, top - 4, 10, 6, -0.5);
          ell(c, 10, top - 4, 10, 6, 0.5);
          c.fillRect(-4, top - 2, 8, 14);
        }),
      ],
      "#6a1a22",
    );
  } else if (kind === 3) {
    s.fill((c) => {
      for (let a = 0; a < 6; a++) {
        const th = (a / 6) * Math.PI * 2;
        c.fillRect(Math.cos(th) * 12 - 2, top - 4 + Math.sin(th) * 12 - 2, 4, 4);
      }
      ell(c, 0, top - 4, 5, 5);
    }, "#e8f4ff");
  } else {
    s.sprite(
      [
        part("#e63946", (c) => {
          ell(c, -6, top - 6, 8, 8);
          ell(c, 6, top - 6, 8, 8);
          poly(c, [[-12, top - 2], [12, top - 2], [0, top + 12]]);
        }),
      ],
      "#6a1a22",
    );
  }
}

function paintWrap(c: Ctx, g: XmasGift, col: string): void {
  const { x: gx, w: gw, h: gh, shape, wrap } = g;
  if (shape === 2) {
    ell(c, gx + gw / 2, -gh / 2, gw / 2, gh / 2);
  } else if (shape === 3) {
    poly(c, [
      [gx + 4, -gh],
      [gx + gw - 4, -gh],
      [gx + gw, -gh + 10],
      [gx + gw - 2, 0],
      [gx + 2, 0],
      [gx, -gh + 10],
    ]);
  } else {
    c.fillRect(gx, -gh, gw, gh);
  }
  // pattern overlay uses the same fill colour on the mask; actual colour comes from paint — so patterns need separate fills
  void wrap;
  void col;
}

function drawGift(s: PixelSurface, g: XmasGift, lift: number): void {
  const col = WRAP_COLS[g.col % WRAP_COLS.length];
  const rib = RIB_COLS[g.rib % RIB_COLS.length];
  const { x: gx, w: gw, h: gh, shape, wrap, bow } = g;
  const y0 = -lift;
  s.sprite(
    [
      part(col, (c) => {
        c.save();
        c.translate(0, y0);
        paintWrap(c, g, col);
        c.restore();
      }),
    ],
    edgeOf(col),
  );
  // patterns
  s.fill((c) => {
    c.save();
    c.translate(0, y0);
    if (wrap === 1) {
      for (let i = 0; i < gw; i += 8) c.fillRect(gx + i, -gh, 3, gh);
    } else if (wrap === 2) {
      for (let yy = 6; yy < gh; yy += 10) for (let xx = 4; xx < gw; xx += 10) ell(c, gx + xx, -gh + yy, 2, 2);
    } else if (wrap === 3) {
      for (let yy = 0; yy < gh; yy += 7) c.fillRect(gx, -gh + yy, gw, 2);
      for (let xx = 0; xx < gw; xx += 9) c.fillRect(gx + xx, -gh, 2, gh);
    } else if (wrap === 4) {
      for (let i = 0; i < 6; i++) {
        const sx = gx + 6 + (i % 3) * (gw / 3);
        const sy = -gh + 8 + Math.floor(i / 3) * (gh / 2);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
          c.fillRect(sx + Math.cos(a) * (k % 2 ? 2 : 5) - 1, sy + Math.sin(a) * (k % 2 ? 2 : 5) - 1, 2, 2);
        }
      }
    } else if (wrap === 5) {
      for (let i = 0; i < 5; i++) {
        const sx = gx + 8 + (i % 3) * (gw / 3);
        const sy = -gh + 10 + Math.floor(i / 3) * (gh / 2);
        for (let a = 0; a < 6; a++) {
          const th = (a / 6) * Math.PI * 2;
          c.fillRect(sx + Math.cos(th) * 4 - 1, sy + Math.sin(th) * 4 - 1, 2, 2);
        }
      }
    } else if (wrap === 6) {
      c.fillRect(gx + 4, -gh / 2 - 1, gw - 8, 2);
    }
    c.restore();
  }, wrap === 6 ? "#6a4a2a" : mix(col, "#000000", wrap === 7 ? 0.15 : 0.35));
  // ribbon
  if (shape !== 2) {
    s.fill((c) => {
      c.fillRect(gx + gw / 2 - 2, y0 - gh, 4, gh);
      c.fillRect(gx, y0 - gh / 2 - 2, gw, 4);
    }, rib);
  }
  if (bow === 0) {
    s.sprite(
      [
        part(rib, (c) => {
          ell(c, gx + gw / 2 - 5, y0 - gh - 3, 5, 3.2, -0.5);
          ell(c, gx + gw / 2 + 5, y0 - gh - 3, 5, 3.2, 0.5);
        }),
      ],
      edgeOf(rib),
    );
  } else if (bow === 1) {
    s.fill((c) => c.fillRect(gx + gw / 2 - 8, y0 - gh - 4, 16, 5), rib);
  } else if (bow === 2) {
    s.sprite([part(rib, (c) => ell(c, gx + gw / 2, y0 - gh - 2, 6, 6))], edgeOf(rib));
  } else {
    s.fill((c) => {
      c.lineWidth = 1.5;
      c.strokeStyle = "#000";
      c.beginPath();
      c.moveTo(gx + gw / 2, y0 - gh);
      c.lineTo(gx + gw / 2 + 8, y0 - gh - 10);
      c.stroke();
    }, "#6a4a2a");
    s.fill((c) => c.fillRect(gx + gw / 2 + 4, y0 - gh - 14, 10, 7), "#fff8e0");
  }
  void shape;
}

function drawExtra(s: PixelSurface, kind: XmasExtra, x: number, t: number): void {
  const o = (fn: (c: Ctx) => void, col: string, edge = edgeOf(col)) => s.sprite([part(col, (c) => { c.save(); c.translate(x, 0); fn(c); c.restore(); })], edge);
  if (kind === "wreath") {
    o((c) => {
      c.lineWidth = 14;
      c.strokeStyle = "#000";
      c.beginPath();
      c.arc(0, -70, 28, 0, Math.PI * 2);
      c.stroke();
    }, "#1f7a45");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ell(c, Math.cos(a) * 28, -70 + Math.sin(a) * 28, 4, 4);
      }
      c.restore();
    }, "#e63946");
    o((c) => {
      ell(c, -8, -42, 8, 5, -0.4);
      ell(c, 8, -42, 8, 5, 0.4);
      c.fillRect(-3, -48, 6, 10);
    }, "#e63946");
  } else if (kind === "snowman") {
    o((c) => {
      ell(c, 0, -18, 22, 18);
      ell(c, 0, -48, 16, 14);
      ell(c, 0, -72, 11, 10);
    }, "#f4f8ff", "#a8b0c0");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      ell(c, -4, -74, 1.5, 1.5);
      ell(c, 4, -74, 1.5, 1.5);
      c.fillRect(-8, -68, 16, 3);
      for (const yy of [-40, -30, -20]) ell(c, 0, yy, 2, 2);
      c.restore();
    }, "#2a2a3a");
    o((c) => poly(c, [[8, -72], [22, -70], [8, -68]]), "#ff9a1f");
  } else if (kind === "stockings") {
    for (const [dx, col] of [[-18, "#e63946"], [10, "#3d7bff"]] as [number, string][]) {
      o((c) => {
        c.fillRect(dx, -90, 16, 50);
        poly(c, [[dx, -40], [dx + 22, -36], [dx + 22, -24], [dx, -28]]);
      }, col);
      s.fill((c) => c.fillRect(x + dx - 1, -94, 18, 8), "#f4f8ff");
    }
    o((c) => c.fillRect(-30, -98, 55, 5), "#8a5a3a");
  } else if (kind === "reindeer") {
    o((c) => {
      ell(c, 0, -28, 18, 14);
      ell(c, 22, -40, 10, 9);
      c.fillRect(-10, -16, 5, 16);
      c.fillRect(6, -16, 5, 16);
      c.fillRect(-18, -34, 10, 3);
    }, "#8a5a3a");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      c.lineWidth = 2;
      c.strokeStyle = "#000";
      c.beginPath();
      c.moveTo(18, -48);
      c.lineTo(12, -62);
      c.moveTo(18, -48);
      c.lineTo(26, -64);
      c.stroke();
      ell(c, 28, -38, 3, 3);
      c.restore();
    }, "#3e2a22");
    s.fill((c) => ell(c, x + 28, -38, 3, 3), "#e63946");
  } else if (kind === "house") {
    o((c) => {
      c.fillRect(-28, -40, 56, 40);
      poly(c, [[-34, -40], [0, -70], [34, -40]]);
    }, "#c45a28");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      c.fillRect(-8, -28, 12, 20);
      c.fillRect(10, -32, 10, 10);
      c.restore();
    }, "#ffd23c");
    o((c) => poly(c, [[-34, -40], [0, -70], [34, -40]]), "#e63946");
  } else if (kind === "candles") {
    for (const [dx, h] of [[-14, 36], [0, 48], [14, 30]] as [number, number][]) {
      o((c) => c.fillRect(dx - 4, -h, 8, h), "#fff6e0", "#c8b090");
      s.fill((c) => ell(c, x + dx, -h - 6 + Math.sin(t * 8 + dx) * 2, 4, 6), "#ff9a1f");
      s.fill((c) => ell(c, x + dx, -h - 8 + Math.sin(t * 8 + dx) * 2, 2, 3), "#ffe08a");
    }
  } else if (kind === "nutcracker") {
    o((c) => {
      c.fillRect(-12, -70, 24, 50);
      ell(c, 0, -80, 12, 12);
      c.fillRect(-16, -20, 10, 20);
      c.fillRect(6, -20, 10, 20);
    }, "#e63946");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      c.fillRect(-12, -55, 24, 8);
      ell(c, -4, -82, 2, 2);
      ell(c, 4, -82, 2, 2);
      c.restore();
    }, "#ffd23c");
    o((c) => c.fillRect(-14, -92, 28, 8), "#1a1a2e");
  } else if (kind === "lantern") {
    o((c) => {
      c.fillRect(-2, -90, 4, 20);
      poly(c, [[-14, -70], [14, -70], [12, -30], [-12, -30]]);
    }, "#8a5a3a");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      c.fillRect(-10, -66, 20, 30);
      c.restore();
    }, "#ffd23c");
    s.fill((c) => ell(c, x, -50, 6, 8), "#ffe08a");
  } else if (kind === "globe") {
    o((c) => {
      ell(c, 0, -50, 28, 28);
      c.fillRect(-18, -24, 36, 10);
    }, "#a8e0ff", "#5a7a90");
    s.fill((c) => {
      c.save();
      c.translate(x, 0);
      ell(c, -6, -42, 8, 6);
      ell(c, 8, -48, 5, 5);
      for (let i = 0; i < 6; i++) ell(c, -16 + i * 6, -60 + (i % 3) * 4, 1.5, 1.5);
      c.restore();
    }, "#f4f8ff");
  } else {
    for (const [dx, sc] of [[-16, 1], [12, 0.85]] as [number, number][]) {
      for (const [col, dash] of [["#ffffff", false], ["#e63946", true]] as [string, boolean][]) {
        s.fill((c) => {
          c.save();
          c.translate(x + dx, 0);
          c.scale(sc, sc);
          c.lineWidth = 4;
          c.lineCap = "butt";
          c.strokeStyle = "#000";
          if (dash) c.setLineDash([3, 4]);
          c.beginPath();
          c.moveTo(0, -10);
          c.lineTo(0, -50);
          c.arc(6, -50, 6, Math.PI, Math.PI * 2.1);
          c.stroke();
          c.setLineDash([]);
          c.restore();
        }, col);
      }
    }
  }
}

/** A full Christmas scene: tree, gifts, extras, optional soft snow drift. */
export function drawXmasScene(s: PixelSurface, v: number, t: number): void {
  const sp = xmasSpec(v);
  const r = tinyRng(v + 5);
  const [main, light, dark] = TREE_COLS[sp.tree];
  const potH = sp.base === 3 ? 18 : 30;
  const T = tiersFor(sp.tree, sp.treeW, sp.treeH, potH);

  drawBase(s, sp.base, potH);

  // boughs
  s.sprite(
    T.map((tp) =>
      part(main, (c) => {
        const n = Math.max(4, Math.round(tp.hw / (sp.tree === 2 ? 8 : 10)));
        const pts: [number, number][] = [[0, tp.yt], [tp.hw, tp.yb - 4]];
        for (let k = 1; k < n; k++) pts.push([tp.hw - (tp.hw * 2 * k) / n, tp.yb + (k % 2 ? 7 : -1)]);
        pts.push([-tp.hw, tp.yb - 4]);
        poly(c, pts);
      }),
    ),
    dark,
  );
  s.fill((c) => T.forEach((tp) => poly(c, [[0, tp.yt + 5], [-tp.hw * 0.6, tp.yb - 6], [-tp.hw * 0.16, tp.yb - 6]])), light);
  if (sp.tree === 3 || sp.drift) {
    s.fill((c) => {
      T.forEach((tp) => {
        const n = Math.max(4, Math.round(tp.hw / 10));
        for (let k = 1; k < n; k += 2) ell(c, tp.hw - (tp.hw * 2 * k) / n, tp.yb + 5, 6, 3);
      });
    }, "#f4f8ff");
  }

  drawGarland(s, T, sp.garland);
  drawLights(s, T, LIGHT_SETS[sp.lights], sp.blink, t);
  drawBaubles(s, T, BALL_SETS[sp.ball], sp.charm, r);
  drawTopper(s, sp.topper, T[T.length - 1].yt - 6, t);

  // gifts (stack-aware: later stacked ones sit on previous)
  let stackH = 0;
  let stackX = 0;
  for (const g of sp.gifts) {
    if (g.stack) {
      drawGift(s, g, stackH);
      stackH += g.h - 2;
    } else {
      stackH = g.h - 2;
      stackX = g.x;
      drawGift(s, g, 0);
    }
    void stackX;
  }

  for (const e of sp.extras) drawExtra(s, e.kind, e.x, t);

  // soft drifting snow around the tree
  if (sp.drift) {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const seed = tinyRng(v * 17 + i * 91);
      const px = (seed() - 0.5) * sp.treeW * 1.3;
      const fall = ((t * (20 + seed() * 30) + seed() * 200) % (sp.treeH + 40)) - 10;
      const py = -fall;
      const rad = 1.5 + seed() * 2;
      s.fill((c) => ell(c, px, py, rad, rad), "#ffffff");
    }
  }
}
