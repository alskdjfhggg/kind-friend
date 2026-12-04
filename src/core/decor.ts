/**
 * Things that can sit in the background of the screen (behind the pets): chosen from the right-click menu,
 * dragged about, and visited by the cat. A few are temporary (a surprise garden, a flower brought as a gift).
 */
export type DecorKind = "tank" | "bed" | "tree" | "tower" | "garden" | "flower" | "xmas" | "blanket";

/** Kinds the menu can add and remove (a flower is only ever a surprise or a gift). */
export const MENU_DECOR: DecorKind[] = ["tank", "bed", "tree", "tower", "garden", "blanket", "xmas"];

export interface Decor {
  id: number;
  kind: DecorKind;
  /** centre, and the y of its bottom edge (the floor, unless it is being carried) */
  x: number;
  y: number;
  /** variant: size, colours and (for a tank) what lives in it */
  v: number;
  /** drawn size (px) */
  w: number;
  h: number;
  /** goes away by itself at `die` */
  temp: boolean;
  born: number;
  die: number;
  carried: boolean;
  /** which way the cat carrying it is facing (-1 / 1): a flower is held across the mouth */
  dir?: number;
  /** the head tilt (degrees) of the cat carrying it */
  tilt?: number;
}

/** A tiny deterministic generator so a tank's fish are always the same fish. */
export function tinyRng(seed: number): () => number {
  let a = (seed >>> 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickIndex(r: () => number, weights: number[]): number {
  const sum = weights.reduce((a, b) => a + b, 0);
  let x = r() * sum;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x <= 0) return i;
  }
  return weights.length - 1;
}

/* ----------------------------------------------------------------- trees */
export type TreeShape = "round" | "tall" | "wide" | "cloud" | "pine";
export const TREE_SHAPES: TreeShape[] = ["round", "tall", "wide", "cloud", "pine"];

export interface TreeSpec {
  shape: TreeShape;
  /** 0 dark green, 1 light green, 2 pink, 3 red (autumn: drops leaves), 4 gold */
  pal: number;
  /** 0 nothing, 1 fruit, 2 blossom */
  deco: number;
  /** which fruit / blossom colour set */
  kind: number;
  w: number;
  h: number;
}

/** What a tree looks like: its shape, size, leaf colour and whether it carries fruit or flowers (all from the variant number). */
export function treeSpec(v: number): TreeSpec {
  const r = tinyRng(v * 131 + 17);
  const shape = TREE_SHAPES[pickIndex(r, [3, 1.6, 1.8, 2, 1.5])];
  let pal = pickIndex(r, [3, 2.4, 2.2, 2, 0.8]);
  if (shape === "pine") pal = r() < 0.7 ? 0 : 1;
  const deco = shape === "pine" ? 0 : pickIndex(r, [5, 3, 2.2]);
  const kind = Math.floor(r() * 6);
  const h = Math.round(shape === "pine" ? 290 + r() * 190 : shape === "wide" ? 230 + r() * 140 : 240 + r() * 220);
  const ratio = shape === "tall" ? 0.5 + r() * 0.15 : shape === "wide" ? 0.95 + r() * 0.35 : shape === "pine" ? 0.5 + r() * 0.15 : 0.68 + r() * 0.25;
  return { shape, pal, deco, kind, w: Math.round(h * ratio), h };
}

/* ------------------------------------------------------------- christmas */
export type XmasExtra = "wreath" | "snowman" | "stockings" | "reindeer" | "house" | "candles" | "nutcracker" | "lantern" | "globe" | "canes";
export const XMAS_EXTRAS: XmasExtra[] = ["wreath", "snowman", "stockings", "reindeer", "house", "candles", "nutcracker", "lantern", "globe", "canes"];

export interface XmasGift {
  /** centre x, width, height */
  x: number;
  w: number;
  h: number;
  /** 0 box, 1 tall box, 2 round tin, 3 gift bag */
  shape: number;
  /** the wrapping: 0 plain, 1 stripes, 2 polka dots, 3 plaid, 4 stars, 5 snowflakes, 6 kraft paper and twine, 7 shiny foil */
  wrap: number;
  col: number;
  /** ribbon colour index, and the bow: 0 loops, 1 flat, 2 pom, 3 no bow (a tag on twine) */
  rib: number;
  bow: number;
  /** sits on top of the one before it */
  stack: boolean;
}

export interface XmasSpec {
  /** 0 fir, 1 slim spruce, 2 fluffy, 3 snowy white, 4 pink, 5 blue spruce, 6 gold, 7 violet */
  tree: number;
  /** 0 red pot, 1 wicker basket, 2 wooden crate, 3 white tree skirt */
  base: number;
  /** light colours: 0 multi, 1 warm white, 2 red and green, 3 icy blue, 4 pastel */
  lights: number;
  /** 0 twinkle, 1 chase, 2 all pulse, 3 steady */
  blink: number;
  /** ornament colours: 0 classic, 1 red and gold, 2 silver and blue, 3 pastel, 4 all red, 5 pink and purple */
  ball: number;
  /** what hangs besides baubles: 0 nothing, 1 little stars, 2 bells, 3 snowflakes, 4 bows, 5 candy canes */
  charm: number;
  /** 0 star, 1 angel, 2 big bow, 3 snowflake, 4 heart */
  topper: number;
  /** 0 gold tinsel, 1 red beads, 2 silver, 3 popcorn and cranberries, 4 red ribbon, 5 none */
  garland: number;
  drift: boolean;
  treeW: number;
  treeH: number;
  extras: { kind: XmasExtra; x: number }[];
  gifts: XmasGift[];
  w: number;
  h: number;
}

export const XMAS_TREE_NAMES = ["fir", "slim", "fluffy", "snowy", "pink", "blue", "gold", "violet"];

/** A Christmas scene from its variant number: which tree, how it is lit and hung, what is under it and what stands beside it. */
export function xmasSpec(v: number): XmasSpec {
  const r = tinyRng(v * 2654 + 91);
  const tree = pickIndex(r, [3, 1.6, 2, 2, 1.4, 1.6, 1.2, 1]);
  const base = pickIndex(r, [3, 2, 1.6, 2]);
  const lights = pickIndex(r, [3, 2.6, 1.6, 1.8, 1.2]);
  const blink = Math.floor(r() * 4);
  const ball = pickIndex(r, [3, 2, 2, 1.6, 1.2, 1.4]);
  const charm = pickIndex(r, [2, 2, 1.6, 1.6, 1.4, 1.6]);
  const topper = pickIndex(r, [3, 2, 1.6, 1.4, 1]);
  const garland = pickIndex(r, [3, 2, 1.6, 1.4, 1.6, 0.8]);
  const drift = r() < 0.55;
  const treeH = Math.round(300 + r() * 150);
  const ratio = [0.7, 0.5, 0.95, 0.72, 0.74, 0.68, 0.7, 0.62][tree] * (0.92 + r() * 0.16);
  const treeW = Math.round(treeH * ratio);
  const th = treeW / 2;
  // up to two things stand beside the tree, one each side (a third kind of surprise every time)
  const pool = XMAS_EXTRAS.slice();
  const nExtra = pickIndex(r, [0.4, 2.2, 3]);
  const extras: { kind: XmasExtra; x: number }[] = [];
  for (let i = 0; i < nExtra; i++) {
    const kind = pool.splice(Math.floor(r() * pool.length), 1)[0];
    extras.push({ kind, x: (i === 0 ? -1 : 1) * (th + 62) });
  }
  const ext = th + (nExtra > 0 ? 125 : 36);
  // presents about the foot of the tree
  const gifts: XmasGift[] = [];
  const n = 2 + Math.floor(r() * 5);
  let prev = 0;
  const step = (th * 1.8) / n;
  for (let i = 0; i < n; i++) {
    const shape = pickIndex(r, [4, 2.4, 1.2, 1.6]);
    const gw = Math.round(shape === 1 ? 20 + r() * 12 : shape === 2 ? 26 + r() * 14 : 26 + r() * 24);
    const gh = Math.round(shape === 1 ? 40 + r() * 20 : shape === 2 ? 22 + r() * 12 : shape === 3 ? 38 + r() * 14 : 22 + r() * 24);
    const stack = i > 0 && shape !== 2 && r() < 0.28;
    const gx = stack ? prev + (r() - 0.5) * 8 : -th * 0.9 + step * (i + 0.5) + (r() - 0.5) * step * 0.3;
    prev = gx;
    gifts.push({
      x: Math.round(gx),
      w: gw,
      h: gh,
      shape,
      wrap: Math.floor(r() * 8),
      col: Math.floor(r() * 9),
      rib: Math.floor(r() * 6),
      bow: pickIndex(r, [3, 1.6, 1.2, 1]),
      stack,
    });
  }
  return { tree, base, lights, blink, ball, charm, topper, garland, drift, treeW, treeH, extras, gifts, w: Math.round(ext * 2), h: treeH + 60 };
}

/** A variant number for a fresh Christmas scene. */
export function xmasVariant(rnd: () => number): number {
  return Math.floor(rnd() * 100000);
}

/* ------------------------------------------------------------------- bed */
export const BED_STYLES = 7;
export const BED_STYLE_NAMES = ["woven basket", "wide bowl", "cardboard box", "donut cushion", "mug", "cat head", "sofa"];
export interface BedSpec {
  /** 0 woven basket, 1 wide bowl, 2 cardboard box, 3 donut cushion, 4 mug, 5 cat head, 6 sofa */
  style: number;
  size: number;
  tone: number;
  /** 0 plain, 1 stripes, 2 paw prints, 3 dots */
  pattern: number;
  w: number;
  h: number;
}
const BED_SIZES: { w: number; h: number }[][] = [
  [{ w: 150, h: 80 }, { w: 190, h: 94 }, { w: 170, h: 110 }],
  [{ w: 190, h: 62 }, { w: 240, h: 72 }, { w: 210, h: 84 }],
  [{ w: 160, h: 78 }, { w: 205, h: 90 }, { w: 180, h: 106 }],
  [{ w: 170, h: 68 }, { w: 225, h: 80 }, { w: 200, h: 72 }],
  [{ w: 140, h: 100 }, { w: 175, h: 112 }, { w: 150, h: 128 }],
  [{ w: 160, h: 96 }, { w: 205, h: 110 }, { w: 180, h: 124 }],
  [{ w: 185, h: 104 }, { w: 240, h: 114 }, { w: 210, h: 130 }],
];
/** A cat bed's shape, size, colour and pattern from its variant number (numbers below 12 are the old round baskets). */
export function bedSpec(v: number): BedSpec {
  const size = v % 3;
  const tone = Math.floor(v / 3) % 4;
  const style = Math.floor(v / 12) % BED_STYLES;
  const pattern = Math.floor(v / 84) % 4;
  return { style, size, tone, pattern, ...BED_SIZES[style][size] };
}

/* --------------------------------------------------------------- blanket */
export interface BlanketSpec {
  /** 0 plaid, 1 stripes, 2 hearts, 3 stars, 4 solid with a border, 5 patchwork */
  pattern: number;
  /** colour set */
  tone: number;
  w: number;
}
export function blanketSpec(v: number): BlanketSpec {
  return { pattern: v % 6, tone: Math.floor(v / 6) % 6, w: [250, 300, 350][Math.floor(v / 36) % 3] };
}

/* ----------------------------------------------------------------- tower */
export interface TowerSpec {
  /** 0 house and post, 1 tall twin deck, 2 condo, 3 hammock, 4 stairs */
  style: number;
  /** carpet colour */
  pal: number;
  w: number;
  h: number;
  /** the top platform the cat sits on: centre offset, half width, height above the floor */
  cx: number;
  hw: number;
  top: number;
}

export function towerSpec(v: number): TowerSpec {
  const style = v % 5;
  const pal = Math.floor(v / 5) % 5;
  switch (style) {
    case 1:
      return { style, pal, w: 190, h: 290, cx: 0, hw: 50, top: 240 };
    case 2:
      return { style, pal, w: 250, h: 190, cx: 0, hw: 92, top: 150 };
    case 3:
      return { style, pal, w: 240, h: 240, cx: 0, hw: 92, top: 184 };
    case 4:
      return { style, pal, w: 250, h: 230, cx: 64, hw: 52, top: 172 };
    default:
      return { style: 0, pal, w: 210, h: 260, cx: 0, hw: 62, top: 196 };
  }
}

/* ---------------------------------------------------------------- garden */
export interface GardenSpec {
  w: number;
  h: number;
}

export function gardenSpec(v: number): GardenSpec {
  const r = tinyRng(v * 17 + 3);
  // anything from a small patch to a long flower bed
  return { w: Math.round(170 + Math.pow(r(), 1.3) * 420), h: Math.round(70 + r() * 70) };
}

/** Overall width / height in px of a decor of this kind and variant. */
export function decorSize(kind: DecorKind, v: number): { w: number; h: number } {
  const s = v % 3;
  switch (kind) {
    case "tank":
      return [
        { w: 180, h: 120 },
        { w: 270, h: 160 },
        { w: 400, h: 210 },
      ][s];
    case "bed": {
      const b = bedSpec(v);
      return { w: b.w, h: b.h };
    }
    case "xmas": {
      const x = xmasSpec(v);
      return { w: x.w, h: x.h };
    }
    case "blanket":
      return { w: blanketSpec(v).w, h: 40 };
    case "tree": {
      const t = treeSpec(v);
      return { w: t.w, h: t.h };
    }
    case "tower": {
      const t = towerSpec(v);
      return { w: t.w, h: t.h };
    }
    case "garden":
      return gardenSpec(v);
    case "flower":
      return { w: 70, h: 120 };
  }
}
/** Where a piece can be grabbed, as boxes / ellipses relative to its bottom centre (a tree is only its trunk and its crown). */
export function decorShapes(d: Pick<Decor, "kind" | "w" | "h"> & { v?: number }): { x: number; y: number; w: number; h: number; round: boolean }[] {
  if (d.kind === "xmas") {
    // the tree and the heap of presents are grabbable; the things standing beside it are too
    const sp = xmasSpec(d.v ?? 0);
    return [
      { x: -sp.treeW / 2, y: -sp.treeH - 20, w: sp.treeW, h: sp.treeH + 20, round: true },
      { x: -d.w / 2, y: -150, w: d.w, h: 150, round: false },
    ];
  }
  if (d.kind === "tree") {
    return [
      { x: -22, y: -d.h * 0.55, w: 44, h: d.h * 0.55, round: false },
      { x: -d.w / 2, y: -d.h, w: d.w, h: d.h * 0.62, round: true },
    ];
  }
  return [{ x: -d.w / 2, y: -d.h, w: d.w, h: d.h, round: false }];
}

export interface TankFish {
  /** 0-3 ordinary fish; 4 octopus, 5 mermaid, 6 blowfish, 7 seahorse, 8 jellyfish (rare) */
  species: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** palette index */
  tone: number;
  size: number;
  /** swim: centre (0..1 across the water), amplitude, speed, phase, lane (0..1 height) */
  cx: number;
  amp: number;
  speed: number;
  phase: number;
  lane: number;
  bob: number;
}

export interface TankSetup {
  fish: TankFish[];
  /** 0 sand, 1 pebbles, 2 pale pink sand */
  floor: number;
  plants: number;
  water: number;
  /** a castle / rock / shell on the bottom */
  prop: number;
}

/** What is in a tank, from its variant number: one to five fish of up to four kinds, in different colours. */
export function tankSetup(v: number): TankSetup {
  const r = tinyRng(v * 7919 + 13);
  const size = v % 3;
  const n = 1 + Math.floor(r() * (size === 0 ? 3 : size === 1 ? 4 : 5));
  const fish: TankFish[] = [];
  const kinds = [0, 1, 2, 3] as const;
  const mono = r() < 0.35 ? kinds[Math.floor(r() * 4)] : null;
  for (let i = 0; i < n; i++) {
    fish.push({
      species: mono ?? kinds[Math.floor(r() * 4)],
      tone: Math.floor(r() * 5),
      size: 0.8 + r() * 0.5,
      cx: 0.3 + r() * 0.4,
      amp: 0.18 + r() * 0.2,
      speed: 0.35 + r() * 0.55,
      phase: r() * 6.28,
      lane: 0.2 + r() * 0.6,
      bob: 0.5 + r() * 1.5,
    });
  }
  const out = { floor: Math.floor(r() * 3), plants: 1 + Math.floor(r() * 3), water: Math.floor(r() * 3), prop: Math.floor(r() * 3) };
  // now and then something rare is living in there too (its own generator, so the rest of the tank is unchanged)
  const q = tinyRng(v * 104729 + 7);
  if (q() < RARE_TANK_CHANCE) {
    const count = q() < 0.12 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      fish.push({
        species: RARE_SPECIES[pickIndex(q, RARE_WEIGHTS)],
        tone: Math.floor(q() * 5),
        size: 0.95 + q() * 0.25,
        // a narrower swim than the small fish: these are big and must stay behind the glass
        cx: 0.42 + q() * 0.16,
        amp: 0.1 + q() * 0.16,
        speed: 0.25 + q() * 0.3,
        phase: q() * 6.28,
        lane: 0.25 + q() * 0.5,
        bob: 0.5 + q() * 1,
      });
    }
  }
  return { fish, ...out };
}

/** A fish tank has something rare in it this often. */
export const RARE_TANK_CHANCE = 0.26;
/** 4 octopus, 5 mermaid, 6 blowfish, 7 seahorse, 8 jellyfish */
export const RARE_SPECIES = [4, 5, 6, 7, 8] as const;
const RARE_WEIGHTS = [3, 1.2, 3, 2.6, 2.6];
