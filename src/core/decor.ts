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
    case "tree":
      return [
        { w: 230, h: 330 },
        { w: 280, h: 400 },
        { w: 210, h: 300 },
      ][s];
    case "tower":
      return { w: 190, h: 250 };
    case "garden":
      return [
        { w: 300, h: 78 },
        { w: 400, h: 92 },
        { w: 340, h: 110 },
      ][s];
    case "flower":
      return { w: 40, h: 70 };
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

/** A tiny deterministic generator so a tank's fish are always the same fish. */
export function tinyRng(seed: number): () => number {
  let a = (seed >>> 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TankFish {
  species: 0 | 1 | 2 | 3;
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
  return { fish, floor: Math.floor(r() * 3), plants: 1 + Math.floor(r() * 3), water: Math.floor(r() * 3), prop: Math.floor(r() * 3) };
}
