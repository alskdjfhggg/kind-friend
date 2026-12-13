/**
 * Pose "rigs" for the black cat and the pink plush bunny.
 *
 * Both characters are described by a handful of numbers (body blobs, head
 * angle, ear angles, tail, leg endpoints, eye style) and drawn as pixel art
 * (see draw.ts). Animations are functions that return a *target* pose for a
 * given time; the renderer chases the target with damped springs, so every
 * transition (sit -> walk -> lie down) is smooth, has a little follow-through
 * and needs no keyframes. The tail is a separate chain of springs, so it
 * whips and trails behind the body.
 *
 * Local coordinates: feet-centre is (0, 0), up is negative y, the cat faces +x.
 */

export type Eyes = "open" | "wide" | "half" | "blink" | "closed" | "angry" | "love";

export type CatAnim =
  | "sit"
  | "walk"
  | "run"
  | "lie"
  | "sleep"
  | "groom"
  | "sniff"
  | "jump"
  | "stalk"
  | "stretch"
  | "swat"
  | "groundpaw"
  | "floornuzzle"
  | "backlick"
  | "alert"
  | "happy"
  | "carry_walk"
  | "carry_sit"
  | "hug"
  | "hug_sleep"
  | "held"
  | "yawn"
  | "loaf"
  | "splat"
  | "ball"
  | "knead"
  | "belly"
  | "scratch"
  | "sneeze"
  | "peek"
  | "dance"
  | "chase"
  | "startle"
  | "tilt"
  | "doze"
  | "nuzzle"
  | "lick"
  | "boop"
  | "tailtease"
  | "hiccup"
  | "butterfly"
  | "shake"
  | "beg"
  | "bow"
  | "wave"
  | "meow"
  | "facewash"
  | "pillow"
  | "highfive"
  | "proud"
  | "lookdown"
  | "hangdown"
  | "typewatch"
  | "typehelp"
  | "skywatch"
  | "meh"
  | "purr";

export type PlushAnim =
  | "sit"
  | "hop"
  | "dance"
  | "walk"
  | "flop"
  | "sleep"
  | "tumble"
  | "limp"
  | "hug"
  | "ride"
  | "peek"
  | "snug"
  | "lean"
  | "highfive"
  | "boop"
  | "catch"
  | "stretch"
  | "look"
  | "wash"
  | "wiggle"
  | "flex";

export interface CatPose {
  body: number[]; // cx, cy, rx, ry, rot
  rear: number[]; // x, y, rx, ry
  chest: number[]; // x, y, rx, ry
  head: number[]; // x, y, rot
  ears: number[]; // left, right extra rotation
  tail: number[]; // x, y, startAngle, curlPerSegment, sway
  legs: number[]; // backFar, frontFar, backNear, frontNear: hipX, hipY, footX, footY
  mouth: number; // 0 closed .. 1 open
  look: number; // face shift, -1..1
  blush: number; // 0..1
  squash: number; // vertical squash of the whole body (landing/crouch), 0..0.3
}

export interface CatTarget {
  pose: CatPose;
  eyes: Eyes;
  /** how far the tongue sticks out below the mouth, in rig units (0: not at all) */
  tongue: number;
}

const sin = Math.sin;
const cos = Math.cos;
const TAU = Math.PI * 2;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** smoothstep 0..1 */
const sm = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

function clone(p: CatPose): CatPose {
  return JSON.parse(JSON.stringify(p)) as CatPose;
}

function mk(p: Partial<CatPose> & Pick<CatPose, "body" | "rear" | "chest" | "head" | "tail" | "legs">): CatPose {
  return { ears: [0, 0], mouth: 0, look: 1, blush: 0, squash: 0, ...p };
}

const BASE: Record<string, CatPose> = {
  stand: mk({
    body: [-6, -58, 46, 28, 0],
    rear: [-36, -52, 28, 28],
    chest: [26, -54, 26, 28],
    head: [58, -94, 0],
    tail: [-60, -62, -22, 8, 0],
    legs: [-40, -38, -40, 0, 24, -38, 26, 0, -30, -38, -30, 0, 34, -38, 36, 0],
  }),
  sit: mk({
    body: [-4, -54, 34, 50, 16],
    rear: [-22, -24, 36, 24],
    chest: [20, -70, 22, 26],
    head: [42, -118, -3],
    tail: [-54, -14, 98, -13, 0],
    legs: [-14, -22, 6, -4, 22, -50, 26, -4, -8, -22, 14, -3, 30, -52, 36, -4],
  }),
  lie: mk({
    body: [-8, -30, 62, 30, 0],
    rear: [-44, -28, 26, 28],
    chest: [34, -30, 22, 24],
    head: [62, -40, 4],
    tail: [-70, -22, 100, -10, 0],
    legs: [-30, -12, -14, -3, 40, -14, 76, -4, -24, -12, -6, -2, 38, -14, 84, -3],
  }),
  curl: mk({
    body: [-2, -36, 66, 38, 0],
    rear: [-34, -32, 34, 34],
    chest: [34, -30, 30, 30],
    head: [54, -30, 24],
    ears: [18, 6],
    tail: [-68, -18, 100, -9, 0],
    legs: [-30, -12, -14, -3, 30, -12, 46, -3, -24, -12, -6, -2, 34, -12, 52, -3],
  }),
  crouch: mk({
    body: [-6, -36, 52, 26, 6],
    rear: [-40, -52, 28, 30],
    chest: [30, -28, 24, 22],
    head: [64, -34, 8],
    tail: [-62, -68, -10, 5, 0],
    legs: [-46, -30, -46, 0, 30, -12, 62, -3, -36, -30, -34, 0, 36, -12, 68, -3],
  }),
  held: mk({
    body: [-6, -78, 26, 44, -6],
    rear: [-8, -52, 24, 26],
    chest: [-2, -98, 22, 24],
    head: [14, -128, -4],
    tail: [-8, -40, 176, 8, 0],
    legs: [-14, -48, -16, -8, 8, -86, 12, -32, -6, -46, -8, -4, 14, -86, 18, -28],
  }),
  loaf: mk({
    body: [-6, -34, 64, 32, 0],
    rear: [-42, -30, 28, 30],
    chest: [34, -32, 26, 28],
    head: [56, -66, 2],
    tail: [-70, -20, 104, -9, 0],
    legs: [-30, -12, -10, -3, 36, -14, 44, -3, -24, -12, -2, -2, 40, -14, 50, -3],
  }),
  splat: mk({
    body: [-2, -15, 76, 15, 0],
    rear: [-46, -13, 32, 14],
    chest: [38, -13, 28, 13],
    head: [70, -17, 0],
    ears: [26, -26],
    tail: [-80, -12, -90, 0, 0],
    legs: [-48, -12, -96, -3, 52, -12, 106, -3, -44, -12, -88, -3, 56, -12, 96, -3],
  }),
  belly: mk({
    // on its back: head tucked closer to the chest so there is no hollow at the neck
    body: [-4, -22, 62, 24, 0],
    rear: [-40, -22, 28, 26],
    chest: [38, -22, 28, 24],
    head: [78, -26, 158],
    ears: [58, 58],
    tail: [-68, -18, -84, -2, 0],
    legs: [-34, -28, -46, -84, 32, -28, 50, -86, -26, -28, -30, -90, 38, -28, 64, -82],
  }),
  ball: mk({
    body: [0, -42, 38, 38, 0],
    rear: [-14, -38, 30, 30],
    chest: [14, -40, 28, 28],
    head: [22, -34, 18],
    ears: [10, 10],
    tail: [-36, -34, 196, -14, 0],
    legs: [-14, -30, -4, -10, 14, -30, 20, -10, -10, -30, -2, -8, 18, -30, 26, -8],
  }),
};

/** Walk / run leg cycle. Legs: backFar & frontNear share a phase, the others are opposite. */
function gait(ph: number, hipY: number, stride: number, lift: number, hips: [number, number, number, number]): number[] {
  const out: number[] = [];
  // order: backFar, frontFar, backNear, frontNear (diagonal pairs move together)
  const order = [ph, ph + Math.PI, ph + Math.PI, ph];
  for (let i = 0; i < 4; i++) {
    const a = order[i];
    const x = hips[i] + sin(a) * stride;
    const y = -Math.max(0, cos(a)) * lift;
    out.push(hips[i] + (i < 2 ? (i === 0 ? -6 : -4) : 0), hipY, x, y);
  }
  return out;
}

export interface CatCtx {
  t: number; // seconds since the animation started
  ph: number; // walk phase (radians), driven by distance travelled
  air: number; // jump: -1 falling .. 1 rising
  jumpStage: "crouch" | "air" | "land";
  /** current ground speed in px/s (walk / run scale their stride with it) */
  v?: number;
}

function ears(a: number, b: number): number[] {
  return [a, b];
}

/** A little ear / tail-tip twitch that fires every few seconds. */
/** Boop timing shared by the cat and the bunny: lean in, two nose touches, back off. */
export const BOOP_CYCLE = 2.6;
function boopBump(u: number): number {
  return Math.exp(-(((u - 1.0) / 0.09) ** 2)) + 0.7 * Math.exp(-(((u - 1.35) / 0.09) ** 2));
}

function twitch(t: number, period: number, phase = 0): number {
  const x = ((t + phase) % period) / period;
  return x < 0.06 ? sin((x / 0.06) * Math.PI * 4) : 0;
}

/** The only times the mouth shows: licking, washing, yawning, meowing, and the grumpy dangle by the scruff. */
const MOUTH_SHOWS = new Set<CatAnim>(["groom", "facewash", "lick", "yawn", "meow", "held"]);

export function catTarget(anim: CatAnim, c: CatCtx): CatTarget {
  const r = catPose(anim, c);
  // a fresh tail array: callers layer extra sway onto it
  const pose = { ...r.pose, tail: [...r.pose.tail] };
  if (MOUTH_SHOWS.has(anim)) return { ...r, pose };
  return { ...r, pose: { ...pose, mouth: 0 }, tongue: 0 };
}

function catPose(anim: CatAnim, c: CatCtx): CatTarget {
  const { t, ph } = c;
  switch (anim) {
    case "sit": {
      const p = clone(BASE.sit);
      const br = sin(t * 2.2) * 1.2;
      p.body[3] += br;
      p.head[1] += br * -0.6;
      p.tail[3] += sin(t * 0.7) * 2;
      p.tail[4] = sin(t * 1.4) * 8 + twitch(t, 5.3) * 10;
      p.ears = ears(sin(t * 0.9) * 2 + twitch(t, 4.1) * 7, cos(t * 1.1) * 2 + twitch(t, 6.7, 1.3) * 7);
      p.head[2] += sin(t * 0.55) * 4 + sin(t * 0.23) * 3;
      p.head[0] += sin(t * 0.31) * 1.5;
      p.look = 1 + sin(t * 0.4) * 0.5;
      return { pose: p, eyes: sin(t * 0.17) > 0.94 ? "half" : "open", tongue: 0 };
    }
    case "walk":
    case "carry_walk": {
      const p = clone(BASE.stand);
      const carry = anim === "carry_walk";
      const sf = clamp((c.v ?? 78) / (carry ? 96 : 78), 0, 1.2);
      const bob = Math.abs(sin(ph)) * 3 * (0.3 + 0.7 * Math.min(1, sf));
      p.body[1] -= bob;
      p.rear[1] -= bob * 0.8;
      p.chest[1] -= bob;
      p.head[1] -= bob * 1.2 + (carry ? 10 : 0);
      p.head[0] += carry ? -2 : 0;
      p.head[2] = carry ? -8 : sin(ph * 2) * 2.5;
      p.body[4] = sin(ph) * 1.5;
      p.legs = gait(ph, -38, 5 + 15 * Math.min(1, sf), 3 + 10 * Math.min(1, sf), [-40, 24, -30, 34]);
      p.tail = [-60, -62 - bob, -26, 7, sin(ph) * 10];
      p.ears = carry ? ears(-4, -4) : ears(sin(ph * 2) * 3, 0);
      p.look = 1;
      return { pose: p, eyes: sin(t * 0.7) > 0.96 ? "half" : "open", tongue: 0 };
    }
    case "run": {
      const p = clone(BASE.stand);
      const sf = clamp((c.v ?? 320) / 320, 0.3, 1.2);
      const bounce = Math.abs(sin(ph)) * 10 * sf;
      p.body[1] += 6 * sf - bounce;
      p.body[4] = sin(ph) * 3 + 2;
      p.rear[1] += 4 * sf - bounce;
      p.chest[1] += 4 * sf - bounce;
      p.head = [66, -86 + 4 * sf - bounce * 0.6, 4];
      p.legs = gait(ph, -34, 22 + 14 * sf, 14 + 10 * sf, [-40, 24, -30, 34]);
      p.tail = [-60, -56, -78, 3, sin(ph) * 8];
      p.ears = ears(-12, -12);
      p.mouth = 0.5;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "lie": {
      const p = clone(BASE.lie);
      const br = sin(t * 1.8);
      p.body[3] += br * 1.4;
      p.head[1] += br * -0.8;
      p.head[2] += sin(t * 0.4) * 3;
      p.tail[4] = sin(t * 1.3) * 10 + twitch(t, 6.1) * 12;
      p.ears = ears(sin(t * 0.8) * 2 + twitch(t, 5.2) * 6, cos(t) * 2);
      return { pose: p, eyes: sin(t * 0.3) > 0.85 ? "half" : "open", tongue: 0 };
    }
    case "loaf": {
      const p = clone(BASE.loaf);
      const br = sin(t * 1.5);
      p.body[3] += br * 1.5;
      p.chest[3] += br * 1.2;
      p.head[1] += br * -0.8;
      p.head[2] += sin(t * 0.35) * 4;
      p.tail[4] = sin(t * 0.9) * 5 + twitch(t, 7.3) * 8;
      p.ears = ears(sin(t * 0.7) * 2 + twitch(t, 5.7) * 7, cos(t * 0.9) * 2);
      const droop = sm(sin(t * 0.22) * 2);
      return { pose: p, eyes: droop > 0.7 ? "half" : sin(t * 0.6) > 0.95 ? "blink" : "open", tongue: 0 };
    }
    case "sleep": {
      const p = clone(BASE.curl);
      const br = sin(t * 1.15);
      p.body[3] += br * 2.4;
      p.chest[3] += br * 1.8;
      p.rear[3] += br * 1.2;
      p.head[1] += br * -1.2;
      p.tail[4] = sin(t * 0.7) * 3 + twitch(t, 9.1) * 8;
      p.ears = ears(18 + twitch(t, 8.3) * 8, 6);
      p.squash = -0.005 * br;
      return { pose: p, eyes: "closed", tongue: 0 };
    }
    case "groom": {
      const p = clone(BASE.sit);
      // lick bouts: a few quick licks, then a pause
      const gate = sm(sin(t * 1.1) * 3 + 0.8);
      const lick = (sin(t * 9) * 0.5 + 0.5) * gate;
      p.head = [38, -106 + (1 - gate) * 4, 22 * gate + 6];
      p.chest[1] += 4 * gate;
      // raise the near paw to the mouth
      p.legs[12] = 26;
      p.legs[13] = -52;
      p.legs[14] = 36 + 16 * gate + lick * 2;
      p.legs[15] = -58 - 24 * gate - lick * 5;
      p.tail[4] = sin(t * 2) * 6;
      p.ears = ears(-3, 3);
      return { pose: p, eyes: "closed", tongue: lick > 0.55 ? 6 : 0 };
    }
    case "sniff": {
      const p = clone(BASE.stand);
      const dip = 0.65 + sin(t * 4) * 0.12;
      p.chest[1] += 8 * dip;
      p.body[1] += 4 * dip;
      p.body[4] = 5 * dip;
      p.head = [74 + 8 * dip, -94 + 56 * dip, 26 * dip];
      p.legs[12] = 38;
      p.legs[14] = 40;
      p.legs[13] = -34;
      p.legs[15] = 0;
      p.tail = [-60, -60, -30, 7, sin(t * 2.5) * 10];
      p.ears = ears(-3, 3);
      return { pose: p, eyes: "open", tongue: 0 };
    }
    case "jump": {
      if (c.jumpStage === "crouch") {
        const p = clone(BASE.crouch);
        p.squash = 0.1;
        p.rear[1] = -34;
        p.body[4] = 0;
        p.tail = [-62, -48, -30, 4, 0];
        p.ears = ears(-8, -8);
        return { pose: p, eyes: "wide", tongue: 0 };
      }
      if (c.jumpStage === "land") {
        const p = clone(BASE.crouch);
        p.squash = 0.14;
        p.rear[1] = -34;
        p.tail = [-62, -48, -60, 2, 0];
        return { pose: p, eyes: "half", tongue: 0 };
      }
      const p = clone(BASE.stand);
      const up = c.air; // -1..1
      p.body[4] = -14 * up;
      p.head = [62, -94 - 8 * up, -6 * up];
      p.legs = [-40, -38, -66 + (up < 0 ? 18 : 0), -34 + (up < 0 ? 24 : 0), 24, -38, 54, -52 + (up < 0 ? 30 : 0), -30, -38, -62 + (up < 0 ? 18 : 0), -30 + (up < 0 ? 26 : 0), 34, -38, 62, -48 + (up < 0 ? 28 : 0)];
      p.tail = [-60, -62, -70 + (up < 0 ? 40 : 0), 3, 0];
      p.ears = ears(up < 0 ? -10 : -4, up < 0 ? -10 : -4);
      p.mouth = up > 0 ? 0.5 : 0;
      p.squash = -0.05;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "stalk": {
      const p = clone(BASE.crouch);
      // the butt wiggle builds up before the pounce
      const amp = 2 + sm(t / 0.9) * 5;
      const wig = sin(t * 18) * amp;
      p.rear[0] += wig;
      p.body[0] += wig * 0.4;
      p.legs[0] += wig;
      p.legs[2] += wig;
      p.legs[4] += wig;
      p.legs[6] += wig;
      p.tail = [-62 + wig, -68, -10 + wig * 3, 5, sin(t * 8) * 12];
      p.ears = ears(-4, 4);
      p.squash = 0.03 * sm(t / 0.9);
      // hunting face: slanted eyes
      return { pose: p, eyes: "angry", tongue: 0 };
    }
    case "stretch": {
      // lean forward, push the rear up and hold with a little quiver, then release
      const p = clone(BASE.crouch);
      const k = sm(t / 1.0) * (1 - sm((t - 2.4) / 1.0));
      const q = sin(t * 26) * 0.8 * k;
      p.rear[1] = -40 - 26 * k;
      p.body[4] = 6 + 14 * k;
      p.chest[1] = -28 + 8 * k;
      p.head = [70 + 4 * k, -34 + 12 * k, 8 + 6 * k];
      p.legs[2] = 54 + 22 * k + q;
      p.legs[6] = 62 + 22 * k - q;
      p.legs[7] = -3;
      p.legs[14] = 68 + 18 * k + q;
      p.legs[15] = -3;
      p.tail = [-62, -50 - 36 * k, -8 - 10 * k, 3, sin(t * 3) * 6];
      const yawn = sm((t - 0.8) / 0.5) * (1 - sm((t - 2.0) / 0.5));
      p.mouth = yawn;
      return { pose: p, eyes: "closed", tongue: 0 };
    }
    case "swat": {
      const p = clone(BASE.sit);
      const k = (t * 4.2) % 1;
      const out = k < 0.5 ? sm(k * 2) : 1 - sm((k - 0.5) * 2);
      p.head[0] += 4;
      p.legs[12] = 30;
      p.legs[13] = -56;
      p.legs[14] = 40 + out * 52;
      p.legs[15] = -70 + out * 28;
      p.mouth = out * 0.6;
      p.ears = ears(-4, 2);
      p.tail[4] = sin(t * 12) * 10;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "groundpaw": {
      // lie low; paw arcs DOWN onto the short lizard's back ridge (not a floor scrape)
      const p = clone(BASE.lie);
      const k = (t * 3.8) % 1;
      const out = k < 0.4 ? sm(k / 0.4) : 1 - sm((k - 0.4) / 0.6);
      p.head = [54 + out * 4, -48, 4 + out * 6];
      // raised hip → foot lands on the spine crest (~-24)
      p.legs[12] = 34;
      p.legs[13] = -38;
      p.legs[14] = 50 + out * 30;
      p.legs[15] = -24;
      p.ears = ears(-2, 4);
      p.tail[4] = sin(t * 10) * 8;
      p.mouth = out * 0.35;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "floornuzzle": {
      // cheek presses onto the lizard's back crest (above the floor)
      const p = clone(BASE.lie);
      const k = sm(Math.min(1, t / 0.4));
      const r = sin(t * 4.5) * k;
      p.chest[0] += 10 * k;
      // cheek height ≈ spine crest; rub along it
      p.head = [60 + 18 * k + r * 3, -36 + 10 * k - r * 1.5, 10 + 20 * k + r * 10];
      p.ears = ears(-8 * k, 10 * k);
      p.blush = 0.75 * k;
      p.tail = [-70, -22, 100, -10, sin(t * 1.5) * 10];
      return { pose: p, eyes: k > 0.55 ? "closed" : "half", tongue: 0 };
    }
    case "backlick": {
      // tongue strokes the lizard's back crest
      const p = clone(BASE.lie);
      const k = sm(Math.min(1, t / 0.45));
      const gate = sm(sin(t * 1.35) * 3 + 1.2);
      const u = (t * 3) % 1;
      const lick = gate * (u < 0.4 ? sm(u / 0.4) : 1 - sm((u - 0.4) / 0.4));
      p.chest[0] += 8 * k;
      p.head = [58 + 14 * k + lick * 4, -38 + 10 * k + lick * 2, 8 + 16 * k + lick * 12];
      p.ears = ears(-4, 6);
      p.tail = [-70, -22, 100, -10, sin(t * 1.8) * 8];
      return { pose: p, eyes: k > 0.5 ? "closed" : "half", tongue: k > 0.65 && lick > 0.15 ? 8 + lick * 10 : 0 };
    }
    case "alert": {
      const p = clone(BASE.sit);
      p.head[1] -= 5;
      p.head[2] = sin(t * 3) * 4;
      p.tail = [-54, -14, 98, -16, sin(t * 6) * 5];
      p.ears = ears(-3 + twitch(t, 1.3) * 6, 3);
      p.chest[3] += 3;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "happy": {
      const p = clone(BASE.sit);
      const hop = Math.abs(sin(t * 6)) * 5;
      p.body[1] -= hop;
      p.chest[1] -= hop;
      p.head[1] -= hop * 1.2;
      p.head[2] = sin(t * 6) * 6;
      p.tail = [-54, -14, 98, -18, sin(t * 9) * 16];
      p.ears = ears(-4, 4);
      p.mouth = 0.5;
      p.blush = 1;
      return { pose: p, eyes: sin(t * 0.5) > 0.8 ? "wide" : "open", tongue: 0 };
    }
    case "purr": {
      // content: eyes squeezed shut, gentle vibration
      const p = clone(BASE.sit);
      const v = sin(t * 34) * 0.7;
      p.body[1] += v;
      p.head[1] += v * 0.6 + 2;
      p.head[2] = 6 + sin(t * 1.2) * 3;
      p.tail[4] = sin(t * 1.6) * 10;
      p.tail[2] = 98 - 4;
      p.ears = ears(-6, 4);
      p.blush = 1;
      return { pose: p, eyes: sin(t * 0.8) > 0.4 ? "closed" : "half", tongue: 0 };
    }
    case "carry_sit": {
      const p = clone(BASE.sit);
      p.head[2] = -8;
      p.head[1] -= 2;
      p.tail[4] = sin(t * 1.8) * 9;
      return { pose: p, eyes: "open", tongue: 0 };
    }
    case "hug":
    case "hug_sleep": {
      const p = clone(BASE.lie);
      const br = sin(t * 1.6);
      p.body[3] += br * 1.2;
      p.head = [44, -36 + br * -0.6, 10];
      p.legs[14] = 82;
      p.legs[2] = 54;
      p.tail[4] = sin(t * 1.2) * 8;
      p.blush = anim === "hug_sleep" ? 0.8 : 0.5;
      p.ears = ears(0, 4);
      return { pose: p, eyes: anim === "hug_sleep" ? "closed" : sin(t * 0.35) > 0.9 ? "blink" : "half", tongue: 0 };
    }
    case "held": {
      const p = clone(BASE.held);
      const sw = sin(t * 5);
      const fl = sin(t * 9);
      p.body[4] = -6 + sw * 3;
      p.head[2] = -4 + sw * 3;
      p.legs[2] = -16 + sw * 4 + fl * 3;
      p.legs[6] = 12 + sw * 5 - fl * 4;
      p.legs[10] = -8 + sw * 4 - fl * 3;
      p.legs[14] = 18 + sw * 5 + fl * 4;
      p.tail[4] = sw * 10;
      p.mouth = 0.4;
      p.ears = ears(-6, 6);
      // dangling by the scruff: wide-eyed, then grumpy
      return { pose: p, eyes: sin(t * 2.2) > 0.4 ? "wide" : "angry", tongue: 0 };
    }
    case "yawn": {
      const p = clone(BASE.sit);
      const k = sm(t / 0.7) * (1 - sm((t - 1.7) / 0.5));
      p.head = [38, -118 - 4 * k, -3 - 22 * k];
      p.chest[1] -= 3 * k;
      p.body[4] = 16 - 6 * k;
      p.legs[14] = 36 + 4 * k;
      p.mouth = k;
      p.ears = ears(-12 * k, 12 * k);
      p.tail[4] = sin(t * 2) * 4;
      return { pose: p, eyes: k > 0.15 ? "closed" : "half", tongue: 0 };
    }
    case "splat": {
      const p = clone(BASE.splat);
      const br = sin(t * 1.6);
      p.body[3] += br * 0.8;
      p.head[1] += br * 0.4;
      p.tail[4] = sin(t * 0.8) * 4;
      return { pose: p, eyes: sin(t * 0.5) > 0.9 ? "closed" : "open", tongue: 0 };
    }
    case "belly": {
      // rolling around on the back, paws waving; head stays close to the chest
      const p = clone(BASE.belly);
      const w1 = sin(t * 5);
      const w2 = sin(t * 5 + 1.6);
      p.legs[2] = -46 + w1 * 10;
      p.legs[6] = 50 + w2 * 10;
      p.legs[10] = -30 + w2 * 10;
      p.legs[14] = 64 + w1 * 10;
      p.legs[3] = -86 + w2 * 5;
      p.legs[7] = -88 + w1 * 5;
      p.body[4] = sin(t * 2.5) * 4;
      p.head[2] = 158 + sin(t * 2.5) * 5;
      p.head[0] += sin(t * 2.5) * 1.2;
      p.head[1] += Math.abs(sin(t * 2.5)) * 1.5;
      p.ears = ears(58 + sin(t * 3.1) * 6, 58 - sin(t * 3.1) * 6);
      p.tail[4] = sin(t * 4) * 12;
      p.mouth = 0.4;
      return { pose: p, eyes: sin(t * 1.3) > 0.5 ? "closed" : "half", tongue: 0 };
    }
    case "ball": {
      // rolled up into a ball (the renderer spins it)
      const p = clone(BASE.ball);
      p.tail[4] = sin(t * 6) * 6;
      return { pose: p, eyes: sin(t * 3) > 0.7 ? "half" : "wide", tongue: 0 };
    }
    case "knead": {
      // kneading biscuits
      const p = clone(BASE.loaf);
      const a = sin(t * 4.2);
      const b = sin(t * 4.2 + Math.PI);
      p.head = [60, -50, 14];
      p.chest[1] = -36;
      p.legs[4] = 44;
      p.legs[6] = 62 + Math.max(0, a) * 6;
      p.legs[7] = -3 - Math.max(0, a) * 12;
      p.legs[12] = 46;
      p.legs[14] = 70 + Math.max(0, b) * 6;
      p.legs[15] = -3 - Math.max(0, b) * 12;
      p.tail[4] = sin(t * 1.6) * 8;
      p.ears = ears(-4, 4);
      p.blush = 1;
      return { pose: p, eyes: sin(t * 1.2) > 0.2 ? "closed" : "half", tongue: 0 };
    }
    case "scratch": {
      const p = clone(BASE.sit);
      const s = sin(t * 22);
      p.head = [40, -112, 12];
      p.body[4] = 10;
      // the near hind leg goes up to the ear and scrabbles
      p.legs[8] = -6;
      p.legs[9] = -34;
      p.legs[10] = 40 + s * 5;
      p.legs[11] = -92 + Math.abs(s) * 6;
      p.ears = ears(-6 + s * 4, 4);
      p.tail[4] = sin(t * 3) * 6;
      return { pose: p, eyes: "closed", tongue: 0 };
    }
    case "sneeze": {
      const p = clone(BASE.sit);
      const up = sm(t / 0.5);
      const snap = sm((t - 0.5) / 0.08) * (1 - sm((t - 0.75) / 0.35));
      p.head = [42 - 4 * up + 6 * snap, -118 - 8 * up + 24 * snap, -3 - 16 * up + 34 * snap];
      p.chest[1] += 3 * snap;
      p.mouth = snap > 0.2 ? 1 : 0;
      p.squash = 0.05 * snap;
      p.ears = ears(-10 * snap, 10 * snap);
      p.tail[4] = sin(t * 2) * 4 + snap * 10;
      return { pose: p, eyes: up > 0.2 && t < 0.9 ? "closed" : "wide", tongue: 0 };
    }
    case "startle": {
      // arched back, tail straight up
      const p = clone(BASE.stand);
      const sh = sin(t * 40) * 0.8;
      p.body = [-6, -78, 42, 36, -2];
      p.rear[1] = -66;
      p.chest[1] = -70;
      p.head = [60, -100, 8];
      p.legs = [-38, -48, -42, 0, 24, -48, 28, 0, -28, -48, -30, 0, 34, -48, 38, 0];
      p.tail = [-60, -72, -6, 0.4, sh * 8];
      p.ears = ears(-22, 22);
      p.squash = -0.04;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "peek": {
      // only the head is meant to show; it bobs and tilts curiously
      const p = clone(BASE.sit);
      p.head = [42 + sin(t * 1.1) * 3, -112 + sin(t * 1.7) * 3, sin(t * 0.9) * 10];
      p.ears = ears(twitch(t, 2.1) * 8, 0);
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "dance": {
      // sit-down shuffle: head and shoulders sway, front paws pump, tail wags
      const p = clone(BASE.sit);
      const s = sin(t * 5);
      const hop = Math.abs(s) * 5;
      p.body[1] -= hop;
      p.body[4] += s * 5;
      p.chest[1] -= hop;
      p.head[0] += s * 5;
      p.head[1] -= hop * 1.2;
      p.head[2] = s * 14;
      p.legs[6] = 26 + Math.max(0, s) * 8;
      p.legs[7] = -4 - Math.max(0, s) * 46;
      p.legs[14] = 36 + Math.max(0, -s) * 8;
      p.legs[15] = -4 - Math.max(0, -s) * 46;
      p.tail = [-54, -14, 98, -16, sin(t * 10) * 18];
      p.ears = ears(-4 + s * 5, 4 + s * 5);
      p.mouth = 0.4;
      p.blush = 1;
      return { pose: p, eyes: sin(t * 2.5) > 0.7 ? "half" : "open", tongue: 0 };
    }
    case "tilt": {
      // curious: head cocked to one side, ears swivelling
      const p = clone(BASE.sit);
      const k = sm(t / 0.35);
      p.head[2] = -3 + 17 * k + sin(t * 2) * 2;
      p.head[1] -= 4 * k;
      p.head[0] += 2 * k;
      p.chest[3] += 2 * k;
      p.tail = [-54, -14, 98, -14, sin(t * 3) * 8];
      p.ears = ears(-6 * k + twitch(t, 1.7) * 8, 8 * k);
      return { pose: p, eyes: sin(t * 0.9) > 0.9 ? "blink" : "wide", tongue: 0 };
    }
    case "doze": {
      // nodding off: the head sinks slowly, then jerks back up
      const p = clone(BASE.sit);
      const cyc = t % 4.6;
      const d = cyc < 3.4 ? sm(cyc / 3.2) : 0;
      p.head[1] += 11 * d;
      p.head[0] += 3 * d;
      p.head[2] = -3 + 16 * d;
      p.chest[1] += 3 * d;
      p.body[3] += sin(t * 1.4) * 1.2;
      p.tail[4] = sin(t * 0.8) * 4;
      p.ears = ears(-2 - 6 * d, 2 + 6 * d);
      const jolt = cyc >= 3.4 && cyc < 3.9;
      return { pose: p, eyes: d > 0.55 ? "closed" : jolt ? "wide" : "half", tongue: 0 };
    }
    case "nuzzle": {
      // the bunny sits ~92 units ahead: lean over and rub the cheek against the top of its head
      const p = clone(BASE.sit);
      const k = sm(t / 0.5);
      const r = sin(t * 4.2) * k;
      p.chest[0] += 8 * k;
      p.body[4] += 6 * k;
      p.head = [42 + 18 * k + r * 4, -118 + 22 * k - r * 2, -3 + 25 * k + r * 9];
      p.ears = ears(-8 * k, 10 * k);
      p.tail = [-54, -14, 98, -16, sin(t * 1.4) * 10];
      return { pose: p, eyes: k > 0.6 ? "closed" : "half", tongue: 0 };
    }
    case "lick": {
      // sitting right beside the bunny (~64 units ahead, behind the cat): the chin rests on its ears
      // and it gets a few quick licks on the ear, then a pause
      const p = clone(BASE.sit);
      const k = sm(t / 0.5);
      const gate = sm(sin(t * 1.3) * 3 + 1.2);
      const u = (t * 3) % 1;
      const lick = gate * (u < 0.4 ? sm(u / 0.4) : 1 - sm((u - 0.4) / 0.4));
      p.chest[0] += 3 * k;
      p.head = [42 + 6 * k + lick * 2, -118 + 4 * k + lick * 3, -3 + 11 * k + lick * 7];
      p.ears = ears(-4, 6);
      p.tail = [-54, -14, 98, -16, sin(t * 1.8) * 8];
      return { pose: p, eyes: k > 0.5 ? "closed" : "half", tongue: k > 0.8 && lick > 0.25 ? 4 + lick * 6 : 0 };
    }
    case "beg": {
      // sits up on its haunches, front paws curled in front of the chest, swaying a little
      const p = clone(BASE.sit);
      const k = sm(t / 0.45);
      const sw = sin(t * 2.6) * k;
      p.body = [-6, -54 - 8 * k, 34 - 4 * k, 50, 16 - 12 * k + sw * 2];
      p.chest = [20 - 10 * k, -70 - 20 * k, 22, 26 - 2 * k];
      p.head = [42 - 18 * k + sw * 2, -118 - 14 * k, -3 + sw * 4];
      p.legs[4] = 22 - 8 * k;
      p.legs[5] = -50 - 44 * k;
      p.legs[6] = 26 + 22 * k;
      p.legs[7] = -4 - 90 * k + sin(t * 5) * 3 * k;
      p.legs[12] = 30 - 4 * k;
      p.legs[13] = -52 - 40 * k;
      p.legs[14] = 36 + 18 * k;
      p.legs[15] = -4 - 94 * k - sin(t * 5) * 3 * k;
      p.ears = ears(-6 + twitch(t, 1.9) * 6, 6);
      p.tail = [-54, -14, 98, -16, sin(t * 3) * 10];
      return { pose: p, eyes: sin(t * 0.9) > 0.85 ? "blink" : "wide", tongue: 0 };
    }
    case "bow": {
      // play bow: chest down, rear up, tail whipping, bouncing on the spot
      const p = clone(BASE.crouch);
      const k = sm(t / 0.35);
      const b = Math.abs(sin(t * 6)) * k;
      p.rear[1] = -52 - 14 * k - b * 4;
      p.body[4] = 6 + 14 * k;
      p.chest[1] = -28 + 6 * k;
      p.head = [70, -36 + 2 * b, -6 + b * 4];
      p.legs[2] = 62 + 14 * k;
      p.legs[6] = 68 + 14 * k;
      p.legs[14] = 74 + 14 * k;
      p.legs[15] = -3;
      p.tail = [-62, -70 - 10 * k, -16, 4, sin(t * 12) * 26];
      p.ears = ears(-6, 6);
      p.mouth = 0.3;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
    case "wave": {
      // sitting, one front paw up and waving at you
      const p = clone(BASE.sit);
      const k = sm(t / 0.4);
      const wv = sin(t * 9) * k;
      p.head = [42 - 6 * k, -118, -3 + 8 * k];
      p.body[4] += 3 * k;
      p.legs[12] = 32;
      p.legs[13] = -62;
      p.legs[14] = 36 + (48 + wv * 8) * k;
      p.legs[15] = -4 - (98 - wv * 4) * k;
      p.ears = ears(-4 + wv * 3, 6);
      p.tail = [-54, -14, 98, -16, sin(t * 4) * 12];
      return { pose: p, eyes: sin(t * 1.1) > 0.8 ? "blink" : "open", tongue: 0 };
    }
    case "meow": {
      // chin up, a few long meows (no words, just the open mouth and some notes)
      const p = clone(BASE.sit);
      const m = Math.max(0, sin(t * 2.8));
      p.head = [40, -120 - 4 * m, -3 - 14 * m];
      p.chest[3] += 2 * m;
      p.ears = ears(-6 * m, 6 * m);
      p.tail = [-54, -14, 98, -16, sin(t * 2) * 8];
      p.mouth = m > 0.2 ? 0.3 + m * 0.7 : 0;
      return { pose: p, eyes: m > 0.5 ? "closed" : "open", tongue: 0 };
    }
    case "facewash": {
      // licks the paw, then rubs it over the face and behind the ear
      const p = clone(BASE.sit);
      const k = sm(t / 0.4);
      const c1 = cos(t * 6);
      const s1 = sin(t * 6);
      p.head = [40, -114 + s1 * 2, 14 + c1 * 6];
      p.legs[12] = 28;
      p.legs[13] = -56;
      p.legs[14] = 36 + (36 + c1 * 10) * k;
      p.legs[15] = -4 - (96 + s1 * 14) * k;
      p.ears = ears(-6 - Math.max(0, s1) * 10, 4);
      p.tail = [-54, -14, 98, -16, sin(t * 1.5) * 6];
      return { pose: p, eyes: "closed", tongue: 0 };
    }
    case "pillow": {
      // lying down with its head resting on the bunny lying flat ~60 units ahead
      const p = clone(BASE.lie);
      const br = sin(t * 1.2);
      p.body[3] += br * 1.6;
      p.head = [70, -62 + br * -0.8, 10];
      p.tail[4] = sin(t * 0.7) * 4 + twitch(t, 8.1) * 8;
      p.ears = ears(4 + twitch(t, 6.3) * 8, 8);
      return { pose: p, eyes: "closed", tongue: 0 };
    }
    case "highfive": {
      // paw out to meet the bunny's arm ~110 units ahead, a push on the "clap", then down again
      const p = clone(BASE.sit);
      const up = sm(t / 0.4) * (1 - sm((t - 1.4) / 0.4));
      const clap = sm((t - 0.7) / 0.08) * (1 - sm((t - 0.85) / 0.2));
      p.head = [36, -122, -10];
      p.body[4] += 4 * up;
      p.legs[12] = 32;
      p.legs[13] = -60;
      p.legs[14] = 36 + (50 + clap * 6) * up;
      p.legs[15] = -4 - 58 * up;
      p.ears = ears(-4 - clap * 6, 4 + clap * 6);
      p.tail = [-54, -14, 98, -18, sin(t * 6) * 14];
      return { pose: p, eyes: clap > 0.3 ? "closed" : "wide", tongue: 0 };
    }
    case "proud": {
      // wearing the bunny on its head: chest out, chin up, very pleased with itself
      const p = clone(BASE.sit);
      const sw = sin(t * 1.8);
      p.chest[3] += 3;
      p.chest[0] += 2;
      p.head = [42, -122, -6 + sw * 3];
      p.tail = [-54, -14, 98, -18, sin(t * 3) * 14];
      p.ears = ears(-2, 2);
      return { pose: p, eyes: sin(t * 0.8) > 0.6 ? "half" : "open", tongue: 0 };
    }
    case "boop": {
      // the bunny sits ~118 units ahead: stretch the neck down to it, touch noses twice, sit back up
      const p = clone(BASE.sit);
      const u = t % BOOP_CYCLE;
      const k = sm(u / 0.7) * (1 - sm((u - 1.8) / 0.6));
      const b = boopBump(u);
      p.chest[0] += 8 * k;
      p.chest[1] += 8 * k;
      p.body[4] += 7 * k;
      p.head = [42 + (12 + b * 5) * k, -118 + 42 * k, -3 + 9 * k];
      p.ears = ears(-6 * k - b * 8, 6 * k + b * 8);
      p.tail = [-54, -14, 98, -18, sin(t * 2.4) * 12];
      return { pose: p, eyes: b > 0.3 ? "closed" : k > 0.5 ? "half" : "open", tongue: 0 };
    }
    case "tailtease": {
      // sits with its back to the bunny and sweeps the tail about for it to catch
      const p = clone(BASE.sit);
      const s = sin(t * 2.6);
      p.head = [42, -118, -3 + sin(t * 0.9) * 4];
      // stretched out behind (angle -90 points backwards), the tip flicking up and down
      p.tail = [-54, -14, -84 + s * 10, 3 + cos(t * 2.6) * 3, s * 34];
      p.ears = ears(-4 + twitch(t, 1.6) * 8, 10);
      return { pose: p, eyes: sin(t * 0.7) > 0.4 ? "half" : "open", tongue: 0 };
    }
    case "hiccup": {
      // sitting quietly... *hic*: a jolt every 1.3 s
      const p = clone(BASE.sit);
      const u = t % 1.3;
      const j = u < 0.22 ? sin((u / 0.22) * Math.PI) : 0;
      p.head[1] -= 7 * j;
      p.head[2] = -3 - 6 * j;
      p.chest[1] -= 3 * j;
      p.ears = ears(-12 * j, 12 * j);
      p.mouth = j * 0.5;
      p.tail[4] = sin(t * 1.4) * 6 + j * 10;
      return { pose: p, eyes: j > 0.3 ? "wide" : u > 0.9 ? "half" : "open", tongue: 0 };
    }
    case "butterfly": {
      // a butterfly flutters about in front (0-2.6 s), lands on its head (2.6-4.4 s), flies off as a paw reaches after it
      const p = clone(BASE.sit);
      if (t < 2.6) {
        p.head = [44, -122 + sin(t * 4.4) * 3, -12 + sin(t * 2.2) * 9];
        p.ears = ears(-6 + sin(t * 2.2) * 4, 6);
        p.tail = [-54, -14, 98, -16, sin(t * 3) * 14];
        return { pose: p, eyes: "wide", tongue: 0 };
      }
      if (t < 4.4) {
        p.head = [40, -126, -16];
        p.ears = ears(14, -14);
        p.tail = [-54, -14, 98, -16, sin(t * 0.8) * 3];
        return { pose: p, eyes: "wide", tongue: 0 };
      }
      const r = sm((t - 4.4) / 0.5) * (1 - sm((t - 5.5) / 0.5));
      p.head = [44, -124, -18 + r * 4];
      p.legs[12] = 32;
      p.legs[13] = -62;
      p.legs[14] = 36 + 44 * r;
      p.legs[15] = -4 - 106 * r;
      p.ears = ears(-6, 6);
      p.tail = [-54, -14, 98, -18, sin(t * 5) * 14];
      return { pose: p, eyes: "open", tongue: 0 };
    }
    case "hangdown": {
      // clinging to the ceiling upside down on all four paws (drawn the other way up): chin lifted, so it peers down at the room
      const p = clone(BASE.stand);
      const k = sm(t / 0.5);
      const slow = sin(t * 0.8);
      p.head = [60 + 4 * k, -100 - 4 * k, (-32 + slow * 8) * k];
      p.body[3] += sin(t * 1.8) * 1.2;
      p.tail = [-60, -62, -26 + sin(t * 1.2) * 10, 7, sin(t * 1.5) * 14];
      p.ears = ears(-4 + twitch(t, 3.1) * 8, 4 + twitch(t, 4.3, 1) * 8);
      p.look = 1 + slow * 0.6;
      return { pose: p, eyes: sin(t * 0.9) > 0.93 ? "blink" : "open", tongue: 0 };
    }
    case "lookdown": {
      // lying on the top of a window, peering over the edge at what is going on below, tail dangling
      const p = clone(BASE.lie);
      const br = sin(t * 1.6);
      const k = sm(t / 0.6);
      p.body[3] += br * 1.2;
      p.head = [p.head[0] + 10 * k, p.head[1] + 10 * k, p.head[2] + (20 + sin(t * 0.7) * 6) * k];
      p.tail = [p.tail[0], p.tail[1], -150 + sin(t * 1.1) * 14, 2, sin(t * 1.7) * 12];
      p.ears = ears(-4 + twitch(t, 3.1) * 8, 4 + twitch(t, 4.3, 1) * 8);
      p.look = 1;
      return { pose: p, eyes: sin(t * 0.9) > 0.93 ? "blink" : "open", tongue: 0 };
    }
    case "typewatch": {
      // sitting beside you while you type, eyes following the lines: across... and back
      const p = clone(BASE.sit);
      const u = (t % 1.7) / 1.7;
      const scan = u < 0.85 ? -0.7 + 1.6 * (u / 0.85) : 0.9 - 1.6 * ((u - 0.85) / 0.15);
      p.head[2] += 10 + sin(t * 0.5) * 2;
      p.head[0] += scan * 2;
      p.ears = ears(-2 + twitch(t, 2.9) * 6, 2);
      p.tail[4] = sin(t * 1.1) * 6;
      p.look = scan;
      return { pose: p, eyes: sin(t * 0.8) > 0.95 ? "blink" : "open", tongue: 0 };
    }
    case "typehelp": {
      // helping: little alternate taps of the front paws on an imaginary keyboard
      const p = clone(BASE.sit);
      const s = sin(t * 10);
      const a = Math.max(0, s) * 12;
      const b = Math.max(0, -s) * 12;
      p.head[2] += 14;
      p.head[1] += 3;
      p.body[4] += 3;
      p.legs[6] += 8;
      p.legs[7] -= b;
      p.legs[14] += 10;
      p.legs[15] -= a;
      p.ears = ears(-6 + s * 3, 6 - s * 3);
      p.tail[4] = sin(t * 4) * 12;
      p.look = 0.6;
      return { pose: p, eyes: "half", tongue: 0 };
    }
    case "skywatch": {
      // something is drifting down: chin up, following it, and now and then a paw goes up after it
      const p = clone(BASE.sit);
      const u = t % 2.3;
      const r = sm((u - 1.4) / 0.25) * (1 - sm((u - 1.9) / 0.3));
      p.head = [42, -124, -20 + sin(t * 0.9) * 8 - r * 4];
      p.legs[12] = 32;
      p.legs[13] = -62;
      p.legs[14] = 36 + 40 * r;
      p.legs[15] = -4 - 104 * r;
      p.ears = ears(-4 + sin(t * 1.3) * 4, 4 - sin(t * 1.3) * 4);
      p.tail = [-54, -14, 98, -16, sin(t * 2.2) * 12];
      p.look = sin(t * 0.9) * 0.6;
      return { pose: p, eyes: r > 0.4 ? "wide" : sin(t * 0.6) > 0.95 ? "blink" : "open", tongue: 0 };
    }
    case "meh": {
      // unimpressed: flat, half-shut eyes, ears out sideways, the tail tip thumping slowly
      const p = clone(BASE.sit);
      p.head[2] += 5;
      p.head[1] += 2;
      p.ears = ears(16, -16);
      p.tail[4] = sin(t * 1.6) * 5;
      p.look = 0;
      return { pose: p, eyes: "half", tongue: 0 };
    }
    case "shake": {
      // playing rough with the bunny in its mouth: a quick head shake
      const p = clone(BASE.sit);
      const s = sin(t * 19);
      p.head[0] += s * 3;
      p.head[1] -= 4;
      p.head[2] = -8 + s * 16;
      p.body[4] += s * 3;
      p.ears = ears(-10 + s * 6, 10 + s * 6);
      p.tail = [-54, -14, 98, -18, sin(t * 9) * 18];
      return { pose: p, eyes: "angry", tongue: 0 };
    }
    case "chase": {
      // spinning after its own tail: crouched, head cranked round, paws scrabbling
      const p = clone(BASE.stand);
      const hop = Math.abs(sin(ph * 2)) * 4;
      p.body = [-6, -50 - hop, 44, 26, -6];
      p.rear[1] = -46 - hop;
      p.chest[1] = -46 - hop;
      p.head = [44, -78 - hop, -22];
      p.legs = gait(ph * 1.6, -34, 14, 10, [-40, 24, -30, 34]);
      p.tail = [-60, -60, -40 + sin(t * 13) * 24, 4, sin(t * 11) * 22];
      p.ears = ears(-10, -10);
      p.mouth = 0.4;
      return { pose: p, eyes: "wide", tongue: 0 };
    }
  }
}

export function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

export function stepPose(cur: CatPose, target: CatPose, k: number): CatPose {
  const out = {} as CatPose;
  for (const key of Object.keys(target) as (keyof CatPose)[]) {
    const a = cur[key];
    const b = target[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      (out[key] as number[]) = b.map((v, i) => lerp(a[i] ?? v, v, k));
    } else {
      (out[key] as number) = lerp(a as number, b as number, k);
    }
  }
  return out;
}

export function initialCatPose(): CatPose {
  return clone(BASE.sit);
}

/* ------------------------------------------------------- spring dynamics */

type Key = keyof CatPose;
const ORDER: Key[] = ["body", "rear", "chest", "head", "ears", "tail", "legs", "mouth", "look", "blush", "squash"];
const SIZES: Record<Key, number> = { body: 5, rear: 4, chest: 4, head: 3, ears: 2, tail: 5, legs: 16, mouth: 1, look: 1, blush: 1, squash: 1 };
/** [angular frequency, damping ratio] per group. <1 damping gives a little overshoot. */
const SPRING: Record<Key, [number, number]> = {
  body: [13, 0.85],
  rear: [13, 0.85],
  chest: [14, 0.8],
  head: [15, 0.7],
  ears: [24, 0.5],
  tail: [9, 0.9],
  legs: [30, 1],
  mouth: [24, 1],
  look: [10, 1],
  blush: [6, 1],
  squash: [26, 0.45],
};
const W: number[] = [];
const Z: number[] = [];
for (const k of ORDER) {
  for (let i = 0; i < SIZES[k]; i++) {
    W.push(SPRING[k][0]);
    Z.push(SPRING[k][1]);
  }
}
export const POSE_DIM = W.length;

function flat(p: CatPose): number[] {
  const out: number[] = [];
  for (const k of ORDER) {
    const v = p[k];
    if (Array.isArray(v)) out.push(...v);
    else out.push(v);
  }
  return out;
}

function unflat(a: number[]): CatPose {
  const p = {} as CatPose;
  let i = 0;
  for (const k of ORDER) {
    if (SIZES[k] > 1 || k === "tail" || k === "ears") {
      (p[k] as number[]) = a.slice(i, i + SIZES[k]);
    } else {
      (p[k] as number) = a[i];
    }
    i += SIZES[k];
  }
  return p;
}

export function newPoseVel(): number[] {
  return new Array(POSE_DIM).fill(0);
}

/** Chase `target` with damped springs. `vel` is updated in place. `rate` speeds everything up / down. */
export function stepPoseSpring(cur: CatPose, vel: number[], target: CatPose, dt: number, rate = 1): CatPose {
  const x = flat(cur);
  const g = flat(target);
  const n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    for (let i = 0; i < x.length; i++) {
      const w = W[i] * rate;
      const a = -w * w * (x[i] - g[i]) - 2 * Z[i] * w * vel[i];
      vel[i] += a * h;
      x[i] += vel[i] * h;
    }
  }
  return unflat(x);
}

/* ------------------------------------------------------------------ tail */

/** The tail is a chain of TAIL_N segments; angles are springs so the tip lags behind the root. */
export const TAIL_N = 10;
export const TAIL_SEG = 10.6;

export interface TailState {
  /** index 0: absolute angle of the root segment; 1..N: angle of each segment relative to its parent (degrees) */
  a: number[];
  v: number[];
  ready: boolean;
}

export function newTail(): TailState {
  return { a: new Array(TAIL_N + 1).fill(0), v: new Array(TAIL_N + 1).fill(0), ready: false };
}

function tailTargets(tail: number[]): number[] {
  const [, , a0, curl, sway] = tail;
  const out = [a0];
  for (let i = 0; i < TAIL_N; i++) out.push(curl * 0.7 + sway * 0.73 * ((i + 1) / TAIL_N));
  return out;
}

/** `kick` (deg/s) is an impulse from the body accelerating: the tail swings the other way. */
export function stepTail(st: TailState, tail: number[], dt: number, kick = 0): void {
  const g = tailTargets(tail);
  if (!st.ready) {
    st.a = g.slice();
    st.v.fill(0);
    st.ready = true;
    return;
  }
  st.v[0] += kick;
  for (let i = 1; i <= TAIL_N; i++) st.v[i] += kick * 0.12;
  const n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    for (let i = 0; i <= TAIL_N; i++) {
      // the root is stiff, the tip is floppy and slow
      const w = i === 0 ? 10 : 18 - 1.3 * (i - 1);
      const z = i === 0 ? 0.8 : 0.42;
      const a = -w * w * (st.a[i] - g[i]) - 2 * z * w * st.v[i];
      st.v[i] += a * h;
      st.a[i] += st.v[i] * h;
    }
  }
}

/** Polyline of the simulated tail starting at (x0, y0). */
export function tailChain(st: TailState, x0: number, y0: number): [number, number][] {
  const pts: [number, number][] = [[x0, y0]];
  let x = x0;
  let y = y0;
  let a = st.a[0];
  for (let i = 1; i <= TAIL_N; i++) {
    a += st.a[i];
    x += sin((a * Math.PI) / 180) * TAIL_SEG;
    y -= cos((a * Math.PI) / 180) * TAIL_SEG;
    pts.push([x, y]);
  }
  return pts;
}

/** Static tail straight from the pose numbers (gallery, face icon). */
export function tailPoints(tail: number[]): [number, number][] {
  const st = newTail();
  stepTail(st, tail, 0.016);
  return tailChain(st, tail[0], tail[1]);
}

/* ----------------------------------------------------------------- plush */

export type PlushEyes = "open" | "wide" | "closed" | "blink";

export interface PlushPose {
  squash: number; // 0 normal, + squashed, - stretched
  tilt: number; // head tilt degrees
  sway: number; // whole-body rotation degrees
  ears: number[]; // left, right (outward positive)
  arms: number[]; // left, right (0 down, 150 up; outward positive)
  lift: number; // y offset of body (px units), negative is up
}

export interface PlushTarget {
  pose: PlushPose;
  eyes: PlushEyes;
  mouth: "none" | "o";
}

export interface PlushCtx {
  t: number;
  stage?: "crouch" | "air" | "land";
  /** which side the cat is on (+1 right, -1 left), for leaning towards it */
  side?: number;
}

export function plushTarget(anim: PlushAnim, c: PlushCtx): PlushTarget {
  const t = c.t;
  const base: PlushPose = { squash: 0, tilt: 0, sway: 0, ears: [-8, 8], arms: [10, 10], lift: 0 };
  switch (anim) {
    case "sit":
      return {
        pose: { ...base, ears: [-8 + sin(t * 1.4) * 3, 8 + cos(t * 1.1) * 3], tilt: sin(t * 0.7) * 2, squash: sin(t * 1.9) * 0.012 },
        eyes: sin(t * 0.37) > 0.93 ? "blink" : "open",
        mouth: "none",
      };
    case "hop": {
      const s = c.stage ?? "air";
      if (s === "crouch") return { pose: { ...base, squash: 0.22, ears: [-24, 24], arms: [20, 20] }, eyes: "blink", mouth: "none" };
      if (s === "land") return { pose: { ...base, squash: 0.18, ears: [-20, 20] }, eyes: "blink", mouth: "none" };
      return { pose: { ...base, squash: -0.1, ears: [10, -10], arms: [150, 150] }, eyes: "wide", mouth: "o" };
    }
    case "dance":
      return {
        pose: {
          ...base,
          sway: sin(t * 7) * 9,
          tilt: sin(t * 7) * 8,
          lift: -Math.abs(sin(t * 7)) * 8,
          ears: [-8 - sin(t * 7) * 14, 8 - sin(t * 7) * 14],
          arms: [120 + sin(t * 7) * 35, 120 - sin(t * 7) * 35],
        },
        eyes: "open",
        mouth: "o",
      };
    case "walk": {
      // a little waddle on its bottom
      const s = sin(t * 8);
      return {
        pose: { ...base, sway: s * 7, tilt: -s * 4, lift: -Math.abs(s) * 4, ears: [-8 + s * 6, 8 + s * 6], arms: [20 + s * 18, 20 - s * 18] },
        eyes: sin(t * 0.9) > 0.9 ? "blink" : "open",
        mouth: "none",
      };
    }
    case "ride":
      // sitting on the cat's back, cheering
      return {
        pose: {
          ...base,
          sway: sin(t * 5) * 6,
          tilt: sin(t * 4) * 5,
          ears: [-30 + sin(t * 6) * 8, 30 - sin(t * 6) * 8],
          arms: [140 + sin(t * 7) * 18, 140 - sin(t * 7) * 18],
        },
        eyes: "open",
        mouth: "o",
      };
    case "peek":
      return { pose: { ...base, tilt: sin(t * 1.3) * 8, ears: [-10, 10 + twitch(t, 2.2) * 8] }, eyes: "wide", mouth: "none" };
    case "stretch": {
      // a big stretch: up on tiptoe with both arms in the air, then relaxing again
      const u = sm(t / 0.7) * (1 - sm((t - 1.5) / 0.6));
      return {
        pose: { ...base, arms: [10 + 140 * u, 10 + 140 * u], squash: -0.14 * u, ears: [-8 - 18 * u, 8 + 18 * u], tilt: -4 * u },
        eyes: u > 0.4 ? "closed" : "open",
        mouth: u > 0.7 ? "o" : "none",
      };
    }
    case "look": {
      // peering about: the head swings from side to side, the ears following
      const s = sin(t * 1.7);
      return { pose: { ...base, tilt: s * 15, sway: s * 2.5, ears: [-8 + s * 8, 8 + s * 8] }, eyes: "wide", mouth: "none" };
    }
    case "wash": {
      // paws to the face, rubbing round and round
      const r = sin(t * 9);
      return { pose: { ...base, arms: [88 + r * 14, 88 - r * 14], tilt: 6 + r * 3, ears: [-14, 14] }, eyes: "closed", mouth: "none" };
    }
    case "wiggle": {
      // a happy shimmy on the spot
      const s = sin(t * 15);
      return {
        pose: { ...base, sway: s * 7, squash: Math.abs(s) * 0.05, lift: -Math.abs(s) * 2, ears: [-8 + s * 14, 8 + s * 14], arms: [20 + s * 12, 20 - s * 12] },
        eyes: "open",
        mouth: "none",
      };
    }
    case "flex": {
      // a sudden muscle bunny: arms out, chest proud, a little bounce
      const u = sm(t / 0.35) * (1 - sm((t - 5.4) / 0.7));
      const pulse = 1 + Math.sin(t * 6) * 0.04 * u;
      return {
        pose: {
          ...base,
          squash: -0.18 * u * pulse,
          lift: -8 * u,
          tilt: Math.sin(t * 2.2) * 4 * u,
          sway: Math.sin(t * 1.7) * 3 * u,
          arms: [(142 + Math.max(0, Math.sin(t * 6)) * 12) * u, (142 + Math.max(0, Math.sin(t * 6 + 1.6)) * 12) * u],
          ears: [-18 - 10 * u, 18 + 10 * u],
        },
        eyes: u > 0.3 ? "wide" : "open",
        mouth: u > 0.5 ? "o" : "none",
      };
    }
    case "flop":
      return { pose: { ...base, ears: [-26, 26], arms: [40, 20] }, eyes: "open", mouth: "none" };
    case "sleep":
      return { pose: { ...base, tilt: 14, ears: [-30, 12 + sin(t * 1.2) * 2], squash: sin(t * 1.5) * 0.02 }, eyes: "closed", mouth: "none" };
    case "tumble":
      return { pose: { ...base, ears: [-40, 40], arms: [110, 110] }, eyes: "closed", mouth: "o" };
    case "limp":
      return { pose: { ...base, ears: [-14 + sin(t * 5) * 4, 14 + sin(t * 5 + 1) * 4], arms: [14, 14], tilt: sin(t * 4) * 3 }, eyes: "open", mouth: "o" };
    case "hug":
      return { pose: { ...base, ears: [-12, 12], arms: [20, 20] }, eyes: "closed", mouth: "none" };
    case "snug": {
      // being nuzzled / licked: leans into the cat, wobbling with each rub
      const sd = c.side ?? 1;
      const r = sin(t * 4.2);
      return {
        pose: { ...base, tilt: sd * (12 + r * 6), sway: sd * (3 + r * 2), squash: 0.05 + r * 0.03, ears: [-20 + r * 8, 20 + r * 8], arms: [20, 20] },
        eyes: "closed",
        mouth: "none",
      };
    }
    case "lean": {
      // sitting snug against the cat
      const sd = c.side ?? 1;
      return {
        pose: { ...base, tilt: sd * 10, sway: sd * 5, squash: sin(t * 1.4) * 0.015, ears: [-14 + sin(t * 0.9) * 3, 14 - sd * 6] },
        eyes: sin(t * 0.45) > 0.3 ? "closed" : "open",
        mouth: "none",
      };
    }
    case "highfive": {
      // the arm on the cat's side goes up to meet its paw (same timing as the cat's "highfive")
      const sd = c.side ?? 1;
      const up = sm(t / 0.4) * (1 - sm((t - 1.4) / 0.4));
      const clap = sm((t - 0.7) / 0.08) * (1 - sm((t - 0.85) / 0.2));
      const arm = 10 + (95 + clap * 10) * up;
      return {
        pose: { ...base, arms: sd > 0 ? [10, arm] : [arm, 10], tilt: sd * (4 + clap * 6), squash: clap * 0.12, ears: [-8 - clap * 14, 8 + clap * 14] },
        eyes: clap > 0.3 ? "closed" : "wide",
        mouth: clap > 0.3 ? "o" : "none",
      };
    }
    case "boop": {
      // nose to nose with the cat (same timing as the cat's "boop"): leans in, ears flick up on each touch
      const sd = c.side ?? 1;
      const u = t % BOOP_CYCLE;
      const k = sm(u / 0.7) * (1 - sm((u - 1.8) / 0.6));
      const b = boopBump(u);
      return {
        pose: { ...base, tilt: sd * (6 * k + b * 4), squash: b * 0.06, lift: -b * 3, ears: [-8 - b * 18, 8 + b * 18] },
        eyes: b > 0.3 ? "closed" : "open",
        mouth: b > 0.3 ? "o" : "none",
      };
    }
    case "catch": {
      // bouncing on the spot, arms up, trying to catch the swishing tail
      const s = sin(t * 5.2);
      return {
        pose: {
          ...base,
          lift: -Math.abs(s) * 9,
          squash: Math.abs(s) < 0.2 ? 0.08 : -0.03,
          tilt: sin(t * 2.6) * 8,
          ears: [-10 + s * 12, 10 + s * 12],
          arms: [120 + s * 30, 120 - s * 30],
        },
        eyes: sin(t * 1.3) > 0.5 ? "closed" : "open",
        mouth: "o",
      };
    }
  }
}

export function stepPlush(cur: PlushPose, target: PlushPose, k: number): PlushPose {
  return {
    squash: lerp(cur.squash, target.squash, k),
    tilt: lerp(cur.tilt, target.tilt, k),
    sway: lerp(cur.sway, target.sway, k),
    lift: lerp(cur.lift, target.lift, k),
    ears: target.ears.map((v, i) => lerp(cur.ears[i], v, k)),
    arms: target.arms.map((v, i) => lerp(cur.arms[i], v, k)),
  };
}

/** Spring version for the plush: floppy ears and arms overshoot a little. */
export function newPlushVel(): number[] {
  return new Array(8).fill(0);
}

const PW = [26, 16, 14, 20, 22, 22, 22, 22];
const PZ = [0.45, 0.6, 0.6, 0.7, 0.45, 0.45, 0.5, 0.5];

/** `zeta` scales the damping: below 1 the spring rings more (bouncier). */
export function stepPlushSpring(cur: PlushPose, vel: number[], target: PlushPose, dt: number, zeta = 1): PlushPose {
  const x = [cur.squash, cur.tilt, cur.sway, cur.lift, cur.ears[0], cur.ears[1], cur.arms[0], cur.arms[1]];
  const g = [target.squash, target.tilt, target.sway, target.lift, target.ears[0], target.ears[1], target.arms[0], target.arms[1]];
  const n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    for (let i = 0; i < 8; i++) {
      const a = -PW[i] * PW[i] * (x[i] - g[i]) - 2 * PZ[i] * zeta * PW[i] * vel[i];
      vel[i] += a * h;
      x[i] += vel[i] * h;
    }
  }
  return { squash: x[0], tilt: x[1], sway: x[2], lift: x[3], ears: [x[4], x[5]], arms: [x[6], x[7]] };
}

export const PLUSH_REST: PlushPose = { squash: 0, tilt: 0, sway: 0, ears: [-8, 8], arms: [10, 10], lift: 0 };

export { TAU };
