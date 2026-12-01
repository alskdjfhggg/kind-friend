/**
 * Pixel-art drawing of the black cat, the pink plush bunny, bowls and little
 * particle glyphs. Everything is flat colour: the cat is a pure black
 * silhouette with a few red pixels for eyes, the bunny is pink with a darker
 * pink outline (like the reference sprite).
 */
import { tailChain, tailPoints, type CatPose, type Eyes, type PlushEyes, type PlushPose, type TailState } from "./rig";
import { Mat, PX, type Part, type PixelSurface } from "./pixel";

/** Rig units per art pixel; the world's `U` is screen px per rig unit. */
export const rigPerPx = (u: number) => PX / u;

/* ------------------------------------------------------------------ colours */
const FUR = "#0b0a0f";
const EYE = "#ff2638";
const EYE_DIM = "#8f1c2b";
const MOUTH = "#7a1f38";
const TONGUE = "#ff8fae";

/** body-part scale factors that make the cat a touch rounder */
const FAT = { bodyX: 1.07, bodyY: 1.16, rear: 1.09, chest: 1.06 };

const PINK = "#ff94c8";
const PINK_EDGE = "#c4548a";
const INK = "#0b0a0f";

/** Holiday dress-up: set while a Christmas tree is up (everybody wears a Santa hat). */
export const festive = { santa: false };
const HAT_RED = "#d8262f";
const HAT_WHITE = "#ffffff";

/** A Santa hat in head space: the base sits on top of the head, the tip flops over to the back. */
function santaHat(s: PixelSurface, mh: Mat, bunny: boolean, redrawEars: () => void): void {
  const poly = (pts: [number, number][]) => (c: CanvasRenderingContext2D) => {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  };
  const cone: [number, number][] = bunny
    ? [[-19, -64], [19, -66], [11, -88], [-4, -104], [-24, -100], [-30, -88], [-18, -80]]
    : [[-25, -26], [25, -30], [12, -52], [-8, -68], [-34, -62], [-40, -48], [-28, -40]];
  const band = bunny ? { x: 0, y: -65, rx: 22, ry: 6, rot: -3 } : { x: 0, y: -28, rx: 28, ry: 7, rot: -4 };
  const pom = bunny ? { x: -30, y: -90, r: 6.5 } : { x: -40, y: -50, r: 7.5 };
  s.fill(inM(mh, poly(cone)), HAT_RED);
  // a little shading down the back of the cone
  s.fill(
    inM(mh, poly(bunny ? [[-18, -80], [-30, -88], [-24, -100], [-12, -90]] : [[-28, -40], [-40, -48], [-34, -62], [-20, -50]])),
    "#a81c26",
  );
  redrawEars();
  s.fill(inM(mh, (c) => fillEllipse(c, band.x, band.y, band.rx, band.ry, band.rot)), HAT_WHITE);
  s.fill(inM(mh, (c) => fillEllipse(c, pom.x, pom.y, pom.r, pom.r)), HAT_WHITE);
}

/* ---------------------------------------------------------------- cat eyes */
/** Tiny hand-made eye bitmaps. R bright red, r dim red. */
const CAT_EYES: Record<Eyes, { l: readonly string[]; r?: readonly string[] }> = {
  // the resting eye is two stacked pixels; a blink squeezes it to one
  open: { l: ["R", "R"] },
  wide: { l: ["R", "R", "R"] },
  half: { l: ["RR"] },
  blink: { l: ["R"] },
  closed: { l: ["rr"] },
  // slanted: the inner end sits lower, so the eyes read as a frown
  angry: { l: ["RR.", ".RR"], r: [".RR", "RR."] },
  // heart eyes
  love: { l: ["R.R", "RRR", ".R."] },
};
const EYE_PAL = { R: EYE, r: EYE_DIM };

function fillEllipse(c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rot = 0): void {
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, (rot * Math.PI) / 180, 0, Math.PI * 2);
  c.fill();
}

function inM(m: Mat, fn: (c: CanvasRenderingContext2D) => void): (c: CanvasRenderingContext2D) => void {
  return (c) => {
    c.save();
    m.to(c);
    fn(c);
    c.restore();
  };
}

function leg(c: CanvasRenderingContext2D, hx: number, hy: number, fx: number, fy: number): void {
  c.lineWidth = 18;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(hx, hy);
  c.lineTo(fx, fy - 4);
  c.stroke();
  fillEllipse(c, fx + 5, fy - 5.5, 12.5, 8);
}

function catHeadShape(c: CanvasRenderingContext2D, pose: CatPose, earsOnly = false): void {
  for (const s of [-1, 1]) {
    c.save();
    const rot = pose.ears[s === -1 ? 0 : 1] * s;
    c.translate(s * 24, -26);
    c.rotate((rot * Math.PI) / 180);
    c.translate(-s * 24, 26);
    c.beginPath();
    c.moveTo(s * 38, -8);
    c.lineTo(s * 33, -56);
    c.lineTo(s * 7, -30);
    c.closePath();
    c.fill();
    c.lineWidth = 9;
    c.lineJoin = "round";
    c.stroke();
    c.restore();
  }
  if (!earsOnly) fillEllipse(c, 0, 0, 43, 36);
}

/** Eyes, mouth and tongue, stamped as pixels. `mh` maps head-space to rig space. */
function catFace(s: PixelSurface, mh: Mat, pose: CatPose, eyes: Eyes, tongue: number): void {
  const lx = pose.look * 5;
  const spec = CAT_EYES[eyes];
  const place = (x: number, y: number, rows: readonly string[]) => {
    const [rx, ry] = mh.apply(x, y);
    const [ax, ay] = s.toArt(rx, ry);
    s.stamp(rows, ax, ay, EYE_PAL);
  };
  place(-18 + lx, 4, spec.l);
  place(18 + lx, 4, spec.r ?? spec.l);

  if (pose.mouth > 0.05) {
    const [rx, ry] = mh.apply(lx, 27);
    const [ax, ay] = s.toArt(rx, ry);
    s.stamp(pose.mouth > 0.45 ? ["MMM", "MMM"] : ["MMM"], ax, ay, { M: MOUTH });
  }
  if (tongue > 0) {
    // hangs straight down from the mouth (whatever the head angle), `tongue` rig units long
    const [rx, ry] = mh.apply(lx + 2, 31);
    const [ax, ay] = s.toArt(rx, ry);
    const n = Math.max(2, Math.round(tongue / rigPerPx(1)));
    s.stamp(Array.from({ length: n }, () => "TT"), ax, ay + n / 2 - 0.5, { T: TONGUE });
  }
}

export interface PlushPlacement {
  pose: PlushPose;
  eyes: PlushEyes;
  mouth: "none" | "o";
}

export interface CatDrawOpts {
  /** plush hanging from the mouth, with a little wobble (degrees) */
  carry?: PlushPlacement & { wobble: number };
  /** plush being hugged */
  hug?: PlushPlacement;
  /** plush riding on the back */
  ride?: PlushPlacement;
  /** plush sitting on top of the head, between the ears */
  hat?: PlushPlacement;
  /** simulated tail (otherwise the tail is read straight from the pose) */
  tail?: TailState;
  /** whole-body spin in degrees (rolled up into a ball) */
  spin?: number;
}

/** Draw the whole cat. Rig origin = feet centre. */
export function drawCat(s: PixelSurface, pose: CatPose, eyes: Eyes, tongue: number, opts: CatDrawOpts = {}): void {
  const sq = pose.squash;
  const root = new Mat().rotateAbout(opts.spin ?? 0, 0, -40).scale(1 + sq * 0.5, 1 - sq);
  const [bx, by, brx, bry, brot] = pose.body;
  const [rx0, ry0, rrx, rry] = pose.rear;
  const [cx0, cy0, crx, cry] = pose.chest;
  const [hx, hy, hrot] = pose.head;
  const L = pose.legs;
  const tail = opts.tail ? tailChain(opts.tail, pose.tail[0], pose.tail[1]) : tailPoints(pose.tail);

  // far legs, tail, body, near back leg: all one flat silhouette
  s.fill(
    inM(root, (c) => {
      leg(c, L[0], L[1], L[2], L[3]);
      leg(c, L[4], L[5], L[6], L[7]);
      c.lineWidth = 14;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      tail.forEach(([x, y], i) => (i === 0 ? c.moveTo(x, y) : c.lineTo(x, y)));
      c.stroke();
      // a little chubbier than the rig numbers: fuller hips and a rounder tummy
      // (but never sagging through the floor)
      fillEllipse(c, rx0, Math.min(ry0 + rry * 0.04, -1 - rry * FAT.rear), rrx * FAT.rear, rry * FAT.rear);
      fillEllipse(c, bx, Math.min(by + bry * 0.06, -1 - bry * FAT.bodyY), brx * FAT.bodyX, bry * FAT.bodyY, brot);
      fillEllipse(c, cx0, cy0, crx * FAT.chest, cry * FAT.chest);
      leg(c, L[8], L[9], L[10], L[11]);
    }),
    FUR,
  );

  const mh = root.translate(hx, hy).rotate(hrot);

  s.fill(inM(mh, (c) => catHeadShape(c, pose)), FUR);
  catFace(s, mh, pose, eyes, tongue);
  if (festive.santa) santaHat(s, mh, false, () => s.fill(inM(mh, (c) => catHeadShape(c, pose, true)), FUR));

  if (opts.carry) {
    // held sideways by the middle, like a stick: head forward, feet trailing under the chin
    const mp = mh.translate(30, 40).rotate(78 + opts.carry.wobble * 0.5).scale(0.8, 0.8).translate(0, 30);
    drawPlush(s, mp, opts.carry.pose, opts.carry.eyes, opts.carry.mouth);
  }

  if (opts.hat) {
    const mp = mh.translate(0, -22).scale(0.74, 0.74);
    drawPlush(s, mp, opts.hat.pose, opts.hat.eyes, opts.hat.mouth);
  }

  if (opts.hug) {
    const mp = root.translate(98, 0).rotate(-8).scale(0.8, 0.8);
    drawPlush(s, mp, opts.hug.pose, opts.hug.eyes, opts.hug.mouth);
  }
  if (opts.ride) {
    // sitting on the back, a little behind the shoulders
    const mp = root.translate(-8, by - bry + 6).scale(0.8, 0.8);
    drawPlush(s, mp, opts.ride.pose, opts.ride.eyes, opts.ride.mouth);
  }

  s.fill(inM(root, (c) => leg(c, L[12], L[13], L[14], L[15])), FUR);
}

/* ------------------------------------------------------------------- plush */
/** Same idea as the cat's eyes: a few plain black pixels, no highlights. */
const PLUSH_EYES: Record<PlushEyes, { big: readonly string[]; small: readonly string[] }> = {
  // like the cat: the resting eye is two stacked pixels, a blink squeezes it to one
  open: { big: ["K", "K"], small: ["K", "K"] },
  wide: { big: ["K", "K", "K"], small: ["K", "K", "K"] },
  closed: { big: ["KK"], small: ["KK"] },
  blink: { big: ["K"], small: ["K"] },
};
const PLUSH_PAL = { K: INK };

/** The plush around its own feet-centre origin (75 rig units tall), drawn with matrix `m0`. */
export function drawPlush(s: PixelSurface, m0: Mat, pose: PlushPose, eyes: PlushEyes, mouth: "none" | "o", muscle = false): void {
  const sq = pose.squash;
  const tilt = pose.tilt;
  const m = m0.translate(0, pose.lift).rotateAbout(pose.sway, 0, -4).scale(1 + sq * 0.45, 1 - sq);
  const mh = m.rotateAbout(tilt, 0, -42);
  const small = Math.hypot(m0.a, m0.b) < 0.9;

  const part = (mm: Mat, cx: number, cy: number, rx: number, ry: number, color: string): Part => ({
    draw: inM(mm, (c) => fillEllipse(c, cx, cy, rx, ry)),
    color,
  });

  // a plain pink silhouette: no belly patch, no inner ears, no cheeks
  // muscle mode: thicker chest, deltoids, and bigger arms for the flex pose
  const parts: Part[] = muscle
    ? [
        // a body-builder: big feet, a narrow waist under a huge V-shaped chest
        part(m, -13, -6, 13, 8, PINK),
        part(m, 13, -6, 13, 8, PINK),
        part(m, 0, -17, 17, 15, PINK),
        part(m, 0, -34, 31, 15, PINK),
        part(m, -15, -46, 12, 6, PINK),
        part(m, 15, -46, 12, 6, PINK),
        // pecs
        part(m, -14, -35, 14, 10, PINK),
        part(m, 14, -35, 14, 10, PINK),
      ]
    : [
        part(m, -11, -5.5, 10.5, 6.6, PINK),
        part(m, 11, -5.5, 10.5, 6.6, PINK),
        part(m, 0, -25, 19.5, 20.5, PINK),
      ];
  const MUSCLE_LINE = "#c9487f";
  const MUSCLE_LIGHT = "#ffc6e3";
  const bicepsLights: Mat[] = [];
  for (const sd of [-1, 1]) {
    const ang = pose.arms[sd === -1 ? 0 : 1];
    if (muscle) {
      // double-biceps: upper arm lifts out to the side, forearm curls up, fist beside the head
      const up = Math.min(1, Math.max(0, ang / 150));
      const sh = m.translate(sd * 29, -41);
      const upper = sh.rotate(-sd * (up * 100 - 8));
      const fore = upper.translate(0, 21).rotate(-sd * up * 85);
      parts.push(part(sh, 0, 0, 13, 13, PINK)); // deltoid ball
      parts.push(part(upper, 0, 10, 10.5, 17, PINK));
      parts.push(part(upper, sd * 2, 12, 12.5, 10, PINK)); // biceps peak
      parts.push(part(fore, 0, 11, 9, 16, PINK));
      parts.push(part(fore, 0, 24, 8.5, 8.5, PINK)); // fist
      bicepsLights.push(upper, sh);
    } else {
      parts.push(part(m.translate(sd * 17, -35).rotate(ang * sd), 0, 10, 6.2, 12.5, PINK));
    }
  }
  for (const sd of [-1, 1]) {
    const me = mh.translate(sd * 11, -66).rotate(pose.ears[sd === -1 ? 0 : 1] * sd);
    parts.push(part(me, 0, -19, 7.6, 21, PINK));
  }
  parts.push(part(mh, 0, -56, 24 + (muscle ? 2 : 0), 20.5 + (muscle ? 1 : 0), PINK));
  s.sprite(parts, PINK_EDGE);

  if (muscle) {
    // muscle definition: pec undersides, a six-pack, serratus and a bright highlight on each bulge
    s.fill(
      inM(m, (c) => {
        c.strokeStyle = MUSCLE_LINE;
        c.lineWidth = PX;
        c.lineCap = "butt";
        for (const sd of [-1, 1]) {
          c.beginPath();
          c.ellipse(sd * 14, -36, 13, 8.5, 0, 0.1 * Math.PI, 0.9 * Math.PI);
          c.stroke();
        }
        // sternum + abs grid
        c.beginPath();
        c.moveTo(0, -40);
        c.lineTo(0, -6);
        for (const y of [-27, -20, -13]) {
          c.moveTo(-10, y);
          c.lineTo(10, y);
        }
        c.stroke();
        // ribs / obliques
        for (const sd of [-1, 1]) {
          c.beginPath();
          for (const y of [-26, -19]) {
            c.moveTo(sd * 17, y - 1);
            c.lineTo(sd * 24, y + 3);
          }
          c.stroke();
        }
      }),
      MUSCLE_LINE,
    );
    s.fill(
      inM(m, (c) => {
        for (const sd of [-1, 1]) {
          fillEllipse(c, sd * 18, -40, 4, 2.2, sd * -20);
        }
        fillEllipse(c, 0, -49, 7, 2, 0);
      }),
      MUSCLE_LIGHT,
    );
    s.fill((c) => {
      for (let i = 0; i < bicepsLights.length; i += 2) {
        c.save();
        bicepsLights[i].to(c);
        fillEllipse(c, -3, 11, 3, 5.5);
        c.restore();
        c.save();
        bicepsLights[i + 1].to(c);
        fillEllipse(c, -3, -5, 4, 2.5);
        c.restore();
      }
    }, MUSCLE_LIGHT);
    // creases: where the biceps meets the forearm
    s.fill((c) => {
      for (let i = 0; i < bicepsLights.length; i += 2) {
        c.save();
        bicepsLights[i].to(c);
        c.fillStyle = MUSCLE_LINE;
        c.fillRect(-9, 22, 18, PX * 0.7);
        c.restore();
      }
    }, MUSCLE_LINE);
  }

  const at = (mm: Mat, x: number, y: number): [number, number] => {
    const [rx, ry] = mm.apply(x, y);
    return s.toArt(rx, ry);
  };

  // a small "o" only when surprised
  if (mouth === "o") {
    const [ax, ay] = at(mh, 0, -44);
    s.stamp(["m"], ax, ay, { m: PINK_EDGE });
  }

  // eyes
  const rows = small ? PLUSH_EYES[eyes].small : PLUSH_EYES[eyes].big;
  for (const sd of [-1, 1]) {
    const [ax, ay] = at(mh, sd * 9, -56);
    s.stamp(rows, ax, ay, PLUSH_PAL);
  }

  // tiny black bow tie
  const [bx, by] = at(m, tilt * 0.12, -37.5);
  s.stamp(small ? ["K.K", "KKK"] : ["KK.KK", "KKKKK", "KK.KK"], bx, by, PLUSH_PAL);

  if (festive.santa) {
    santaHat(s, mh, true, () => {
      const ears: Part[] = [];
      for (const sd of [-1, 1]) {
        const me = mh.translate(sd * 11, -66).rotate(pose.ears[sd === -1 ? 0 : 1] * sd);
        ears.push(part(me, 0, -19, 7.6, 21, PINK));
      }
      s.sprite(ears, PINK_EDGE);
    });
  }
}

/* ---------------------------------------------------------------- glyphs */
export interface Glyph {
  rows: readonly string[];
  pal: Record<string, string>;
}

/** Plus signs, hearts, stars and dots in every firework colour. */
const FW_COLORS: Record<string, string> = {
  R: "#ff4d5e",
  G: "#6dff9a",
  B: "#5aa6ff",
  Y: "#ffd23c",
  P: "#c77dff",
  C: "#5af0ff",
  O: "#ff9a3c",
  W: "#ffffff",
};
function fwGlyphs(): Record<string, Glyph> {
  const out: Record<string, Glyph> = {};
  for (const [k, col] of Object.entries(FW_COLORS)) {
    const pal = { W: col };
    out[`fw${k}`] = { rows: ["..W..", "..W..", "WWWWW", "..W..", "..W.."], pal };
    out[`fh${k}`] = { rows: [".W.W.", "WWWWW", "WWWWW", ".WWW.", "..W.."], pal };
    out[`fs${k}`] = { rows: ["..W..", ".WWW.", "WWWWW", ".WWW.", ".W.W."], pal };
    out[`fd${k}`] = { rows: [".W.", "WWW", ".W."], pal };
  }
  return out;
}

export const GLYPHS: Record<string, Glyph> = {
  ...fwGlyphs(),
  heart: {
    rows: [".RR.RR.", "RRRRRRR", "RRRRRRR", ".RRRRR.", "..RRR..", "...R..."],
    pal: { R: "#ff5c93" },
  },
  z: { rows: ["ZZZZZ", "...ZZ", "..ZZ.", ".ZZ..", "ZZZZZ"], pal: { Z: "#8fa0ff" } },
  note: { rows: ["...CC.", "...C.C", "...C..", "...C..", ".CCC..", ".CCC.."], pal: { C: "#ff7ab8" } },
  butterfly: {
    rows: ["BB...BB", "BbBKBbB", ".BBKBB.", "BbBKBbB", "BB...BB"],
    pal: { B: "#8fd0ff", b: "#d8f0ff", K: "#2a2236" },
  },
  butterfly2: {
    rows: ["..B.B..", "..BKB..", "..bKb..", "..BKB..", "..B.B.."],
    pal: { B: "#8fd0ff", b: "#d8f0ff", K: "#2a2236" },
  },
  dot: { rows: [".WW.", "WKKW", "WKKW", ".WW."], pal: { W: "#ffffff", K: "#3c3c4c" } },
  snow: { rows: ["..b..", ".bWb.", "bWWWb", ".bWb.", "..b.."], pal: { W: "#ffffff", b: "#a9c8ff" } },
  petal: { rows: ["..PP", ".PpP", "PpP.", "PP.."], pal: { P: "#ff9cc4", p: "#ffd6e8" } },
  petal2: { rows: ["PP..", "PpP.", ".PpP", "..PP"], pal: { P: "#ff9cc4", p: "#ffd6e8" } },
  leaf: { rows: ["...LL", "..LlL", ".LlL.", "LlL..", "S...."], pal: { L: "#e08a3c", l: "#f5b45a", S: "#8a5a2b" } },
  leaf2: { rows: ["LL...", "LlL..", ".LlL.", "..LlL", "....S"], pal: { L: "#d4722e", l: "#f0a24a", S: "#8a5a2b" } },
  firefly: { rows: [".y.", "yYy", ".y."], pal: { Y: "#fffbd0", y: "#d8f05a" } },
  firefly2: { rows: ["...", ".y.", "..."], pal: { y: "#b8d04a" } },
  excl: { rows: ["RR", "RR", "RR", "RR", "..", "RR"], pal: { R: "#ff4d5e" } },
  quest: { rows: [".YYY.", "Y...Y", "....Y", "..YY.", "..Y..", ".....", "..Y.."], pal: { Y: "#f2b822" } },
  drop: { rows: [".B.", "BBB", "BBB", ".B."], pal: { B: "#5aa6ff" } },
  crumb: { rows: ["CC", "CC"], pal: { C: "#a0602e" } },
  spark: { rows: ["..W..", "..W..", "WWWWW", "..W..", "..W.."], pal: { W: "#ffffff" } },
  anger: {
    rows: ["RR..RR.", "R.RR.R.", ".R..R..", "R.RR.R.", "RR..RR."],
    pal: { R: "#ff3347" },
  },
  sweat: { rows: ["..B..", ".BB..", ".BBB.", "BBBB.", ".BB.."], pal: { B: "#6fb4ff" } },
  bubble: {
    rows: ["..WWW..", ".W...W.", "W..w..W", "W.....W", "W.....W", ".W...W.", "..WWW.."],
    pal: { W: "#9fd3ff", w: "#ffffff" },
  },
  fish: {
    rows: ["...CCCC..C", ".CCCCCCCCC", "CCKCCCCCCC", ".CCCCCCCCC", "...CCCC..C"],
    pal: { C: "#7fb8f2", K: "#1b1422" },
  },
  puff: { rows: [".WW.", "WWWW", ".WW."], pal: { W: "#e8e8f0" } },
};
