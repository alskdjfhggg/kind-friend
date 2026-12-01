/**
 * Things that can sit in the background of the screen (behind the pets): chosen from the right-click menu,
 * dragged about, and visited by the cat. A few are temporary (a surprise garden, a flower brought as a gift).
 */
export type DecorKind = "tank" | "bed" | "tree" | "tower" | "garden" | "flower";

/** Kinds the menu can add and remove (a flower is only ever a surprise or a gift). */
export const MENU_DECOR: DecorKind[] = ["tank", "bed", "tree", "tower", "garden"];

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
export type TreeShape = "round" | "tall" | "wide" | "cloud" | "pine" | "xmas";
export const TREE_SHAPES: TreeShape[] = ["round", "tall", "wide", "cloud", "pine", "xmas"];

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
  const shape = TREE_SHAPES[pickIndex(r, [3, 1.6, 1.8, 2, 1.5, 0.9])];
  let pal = pickIndex(r, [3, 2.4, 2.2, 2, 0.8]);
  const conifer = shape === "pine" || shape === "xmas";
  if (conifer) pal = r() < 0.7 ? 0 : 1;
  const deco = conifer ? 0 : pickIndex(r, [5, 3, 2.2]);
  const kind = Math.floor(r() * 6);
  const h = Math.round(shape === "xmas" ? 300 + r() * 160 : shape === "pine" ? 290 + r() * 190 : shape === "wide" ? 230 + r() * 140 : 240 + r() * 220);
  const ratio = shape === "tall" ? 0.5 + r() * 0.15 : shape === "wide" ? 0.95 + r() * 0.35 : shape === "pine" ? 0.5 + r() * 0.15 : shape === "xmas" ? 0.6 + r() * 0.12 : 0.68 + r() * 0.25;
  return { shape, pal, deco, kind, w: Math.round(h * ratio), h };
}

/** A variant number that is a Christmas tree. */
export function xmasVariant(rnd: () => number): number {
  for (let i = 0; i < 2000; i++) {
    const v = Math.floor(rnd() * 100000);
    if (treeSpec(v).shape === "xmas") return v;
  }
  return 0;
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
    case "bed":
      return [
        { w: 150, h: 80 },
        { w: 190, h: 94 },
        { w: 170, h: 110 },
      ][s];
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
export function decorShapes(d: Pick<Decor, "kind" | "w" | "h">): { x: number; y: number; w: number; h: number; round: boolean }[] {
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
