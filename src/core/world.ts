/**
 * The desktop "stage": a black cat and a pink bunny plush living in a
 * rectangle that covers the screen.
 *
 * Everything here is plain TypeScript with an injectable RNG, so the
 * behaviours can be unit-tested without a browser. The React layer only reads
 * the world every frame and forwards user input (pet, grab, throw, feed...).
 */
import {
  BOOP_CYCLE,
  catTarget,
  initialCatPose,
  newPlushVel,
  newPoseVel,
  newTail,
  plushTarget,
  PLUSH_REST,
  stepPlushSpring,
  stepPoseSpring,
  stepTail,
  type CatAnim,
  type CatPose,
  type Eyes,
  type PlushAnim,
  type PlushEyes,
  type PlushPose,
  type TailState,
} from "./rig";
import { decorShapes, decorSize, RARE_SPECIES, tankSetup, towerSpec, treeSpec, xmasVariant, type Decor, type DecorKind } from "./decor";

/** Ledge ids at or above this belong to decor (a cat tower), not to desktop windows. */
const TOWER_LEDGE = 1_000_000;

/** Screen px per rig unit. With 3 px art pixels this is 3 rig units per art pixel. */
export const U = 1;

export type Surface = "floor" | "right" | "ceiling" | "left";
export type Mood = "idle" | "happy" | "tired" | "sleepy";
/** Things the menu / API can ask the cat to do. */
export type Command =
  | "play"
  | "nap"
  | "stretch"
  | "patrol"
  | "dance"
  | "roll"
  | "splat"
  | "tailchase"
  | "belly"
  | "peek"
  | "ride"
  | "hunt"
  | "loaf"
  | "scratch"
  | "knead"
  | "yawn"
  | "show"
  | "summon";

const ROT: Record<Surface, number> = { floor: 0, right: -90, ceiling: 180, left: 90 };
const TANGENT: Record<Surface, [number, number]> = { floor: [1, 0], right: [0, -1], ceiling: [-1, 0], left: [0, 1] };

const G_CAT = 2400;
const G_PLUSH = 2300;
const WALK = 78;
const RUN = 320;
const CARRY = 96;
/** how far ahead the bunny sits for a nose boop */
const BOOP_GAP = 118;
const PATROL = 150;
/** no mouse movement for this long (s): the cat settles down in the middle to wait */
const WAIT_AFTER = 150;
const EDGE = 14;
const FLOOR_PAD = 2;
/** Nape of the neck in rig units (where the user's pointer holds the cat). */
const NAPE = { x: 6, y: -158 };
/** What the cat has in mind when it goes for the bunny. */
type Plan = "random" | "hug" | "fetch" | "ride" | "greet" | "rescue";

/** Acts the cat does together with the bunny. */
const WITH_PLUSH: ActKind[] = ["nuzzle", "lick", "boop", "tailtease", "sitwith", "highfive", "pillow", "loafride", "bellyride", "stalk", "grab"];

export type ActKind =
  | "sit"
  | "lie"
  | "sleep"
  | "groom"
  | "stretch"
  | "alert"
  | "happy"
  | "swat"
  | "groundpaw"
  | "floornuzzle"
  | "backlick"
  | "grab"
  | "stalk"
  | "walk"
  | "patrol"
  | "jump"
  | "carrysit"
  | "hug"
  | "watch"
  | "sniff"
  | "held"
  | "yawn"
  | "loaf"
  | "splat"
  | "roll"
  | "chasetail"
  | "knead"
  | "belly"
  | "scratch"
  | "sneeze"
  | "startle"
  | "peek"
  | "dance"
  | "hunt"
  | "tilt"
  | "look"
  | "doze"
  | "nuzzle"
  | "lick"
  | "boop"
  | "tailtease"
  | "loafride"
  | "hiccup"
  | "butterfly"
  | "sitwith"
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
  | "typewatch"
  | "typehelp"
  | "skywatch"
  | "meh"
  | "purr"
  | "melt"
  | "glitch"
  | "hangpeek"
  | "bellyride"
  | "void";

export interface Act {
  k: ActKind;
  t: number;
  dur: number;
  tx: number;
  speed: number;
  then: string;
  stage: number;
  n: number;
  vx: number;
  vz: number;
  track: boolean;
  /** walking up to the bunny: stop this far from it (rig units, signed by side); 0: go for it from wherever */
  gap: number;
}

export interface Cat {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  airborne: boolean;
  surface: Surface;
  facing: 1 | -1;
  /** smoothed values used for drawing */
  dx: number;
  dy: number;
  rot: number;
  sx: number;
  anim: CatAnim;
  animT: number;
  ph: number;
  pose: CatPose;
  eyes: Eyes;
  /** tongue length below the mouth (rig units) */
  tongue: number;
  blink: number;
  nextBlink: number;
  jumpStage: "crouch" | "air" | "land";
  air: number;
  carrying: boolean;
  /** how a carried plush is held: hanging from the mouth, or riding on the back */
  carryStyle: "mouth" | "back" | "head";
  hugging: boolean;
  held: boolean;
  act: Act;
  /** current ground speed (px/s); walking accelerates and brakes instead of snapping */
  v: number;
  /** extra spin of the whole body in degrees (rolled up into a ball) */
  spin: number;
  poseVel: number[];
  tail: TailState;
  /** height of the ledge (a window's top edge) it is standing on above the floor; 0 on the floor */
  perch: number;
  /** drawing scale (1 normally; the surprises make it huge or tiny) with its spring towards `sizeTo` */
  size: number;
  sizeTo: number;
  sizeV: number;
  /** how melted it is: 0 normal, 1 a flat puddle (a little below 0 or above 1 while it wobbles) */
  melt: number;
  /** 0..1: the picture breaks up (flicker, jitter) */
  glitch: number;
}

/** One of the extra cats of a swarm (they only sit about and look cute). */
export interface Clone {
  id: number;
  x: number;
  y: number;
  rot: number;
  scale: number;
  facing: 1 | -1;
  anim: CatAnim;
  /** offsets the animation (s) so they are not all in step */
  phase: number;
  born: number;
  die: number;
  /** raining down: vertical speed (px/s) and spin (deg/s) */
  vy: number;
  spin: number;
  falling: boolean;
  /** landed after falling: turns itself upright */
  settle: boolean;
  /** floating ones turn slowly (deg/s) */
  drift: number;
  /** marching along the floor (px/s, signed) */
  vx: number;
  /** a bunny rather than a cat (then `panim` is what it does) */
  bunny: boolean;
  panim: PlushAnim;
  /** a muscle bunny */
  muscle?: boolean;
}

/** The hidden surprises. */
export type EggKind =
  | "swarm"
  | "rain"
  | "melt"
  | "giant"
  | "tiny"
  | "glitch"
  | "parade"
  | "bunnies"
  | "void"
  | "flexbunny"
  | "chase"
  | "fireworks"
  | "meteor"
  | "disco"
  | "aquarium"
  | "garden"
  | "gift"
  | "thunder"
  | "heartrain"
  | "choir"
  | "bubbles"
  | "butterflies"
  | "fireflies"
  | "snowfall"
  | "xmas"
  | "raretank"
  | "static"
  | "lizardcandy";

/** Background surprises: they run for a while on their own, the cat carries on as usual. */
export type AmbientKind = "thunder" | "heartrain" | "choir" | "bubbles" | "butterflies";

export interface Ambient {
  k: AmbientKind;
  /** seconds so far (in the world's own time, so slow motion stretches it) */
  t: number;
  dur: number;
  /** seconds until the next thing is spawned */
  next: number;
  /** moments (in `t`) for lightning strikes or ground shakes */
  marks: number[];
}

/** A timed screen effect that runs alongside the cat (fireworks, shooting stars, the disco lights). */

export interface Fx {
  k: "fireworks" | "meteor" | "disco" | "static";
  t: number;
  dur: number;
  /** next thing to spawn */
  next: number;
  /** which style of show (each egg picks one, so no two are alike) */
  theme: number;
  /** the one or two kinds of burst / shooting star this show sticks to */
  styles: number[];
  finale: boolean;
}

/** The calm white lizard that lives on the desk: you can pick it up and throw it; it bounces a lot. */
export interface Lizard {
  x: number;
  y: number;
  rot: number;
  flip: 1 | -1;
  /** leg / tail animation clock (s) */
  t: number;
  scale: number;
  vx: number;
  vy: number;
  vrot: number;
  /** sitting still on the floor */
  resting: boolean;
  /** being dragged by the pointer */
  held: boolean;
  /** hanging from the cat's mouth (like the bunny mouth-carry) */
  carried: boolean;
  /** napping on the cat's back */
  riding: boolean;
  /** jaws open (candy egg) */
  eating: boolean;
  /** 1 while moving / airborne, 0 while calm (drives the leg animation) */
  moving: number;
  /** seconds until the next calm "?" above its head */
  questT: number;
  /** seconds before another hit can startle the pets */
  hitCool: number;
  /** seconds until it wanders a little further along the floor */
  wanderT: number;
  walkTo: number | null;
}

/** The top edge of a window, in stage px. */
export interface Ledge {
  id: number;
  x0: number;
  x1: number;
  y: number;
  /** bottom edge of the window, if known */
  y1?: number;
}

export type PlushMode = "free" | "carried" | "hugged" | "held";

export interface Plush {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  mode: PlushMode;
  resting: boolean;
  anim: PlushAnim;
  animT: number;
  pose: PlushPose;
  eyes: PlushEyes;
  mouth: "none" | "o";
  stage: "crouch" | "air" | "land";
  over: { anim: PlushAnim; t: number; dur: number } | null;
  pendingHop: number;
  /** horizontal speed of the hop that is about to happen (null: a random little hop) */
  hopVx: number | null;
  dance: number;
  vel: number[];
  /** the bunny is not always around: it pops in and out of existence */
  present: boolean;
  /** which side the cat is on while they snuggle (+1 right, -1 left) */
  side: number;
  /** hopping quietly towards this x to surprise the cat (null: not sneaking) */
  sneakX: number | null;
  /** take-off speed of the pending hop (px/s, negative is up) */
  hopVy: number;
  /** seconds spent lying flopped over (it gets back up after a while) */
  flopT: number;
  /** waddling over to here (now and then it moves about a little on its own) */
  walkTo: number | null;
}

export type ParticleKind =
  | "heart"
  | "z"
  | "note"
  | "butterfly"
  | "excl"
  | "quest"
  | "drop"
  | "crumb"
  | "spark"
  | "anger"
  | "sweat"
  | "bubble"
  | "fish"
  | "puff"
  | "dot"
  | "snow"
  | "petal"
  | "leaf"
  | "firefly"
  | FwKind;

/** Colours of the firework / shooting-star glyphs (plus signs, hearts, stars and dots in each). */
export type FwC = "R" | "G" | "B" | "Y" | "P" | "C" | "O" | "W";
export type FwKind = `fw${FwC}` | `fh${FwC}` | `fs${FwC}` | `fd${FwC}`;

export interface Particle {
  id: number;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  size: number;
  /** sideways wobble amplitude (px) and growth (size per second) */
  sw: number;
  grow: number;
  ph: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function blankAct(k: ActKind = "sit", dur = 3): Act {
  return { k, t: 0, dur, tx: 0, speed: WALK, then: "", stage: 0, n: 0, vx: 0, vz: 0, track: false, gap: 0 };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class World {
  w = 1280;
  h = 720;
  time = 0;
  cat: Cat;
  plush: Plush;
  particles: Particle[] = [];
  mood: Mood = "idle";
  cursor = { x: -9999, y: -9999 };
  lastPointerX = 400;

  private rng: () => number;
  private nextId = 1;
  private lastPlay = -999;
  private lastLizardPlay = 0;
  /** real sessions: mouth-carry the lizard once within the first minute */
  private lizardBootCarryT = 1e12;
  private playPlan: Plan = "random";
  private fetchPending = false;
  /** the bunny was let go: see what to make of it once it has landed */
  private dropPending = false;
  /** it was picked up from right beside the cat (or in the middle of playing) */
  private grabbedNear = false;
  /** where the cat was when its bunny was taken away: it brings it back there */
  private rescueHome = 0;
  private nearCheck = 1;
  /** every visible window, front to back (kept up to date while the cat is carried about) */
  private windows: Ledge[] = [];
  /** the window top the carried cat is being held over, and for how long */
  private dropTarget: Ledge | null = null;
  private dropDwell = 0;
  private dropArmed = false;
  private grabTimes: number[] = [];
  private heldSince = 0;
  /** carried about once too often: a long-suffering look when put down */
  private meh = false;
  private huntCaught = false;
  /** how long the pointer has been somewhere it could be pounced on */
  private cursorZoneT = 0;
  private plushWanderT = 30;
  /** walking pace (a multiplier) drifting towards a new one now and then */
  private pace = 1;
  private paceTo = 1;
  private paceT = 0;
  /** a slowly changing layer of tail sway on top of each pose's own, so it never ticks like a metronome */
  private tailVar = {
    phase: 0,
    phase2: 0,
    w: 3,
    wTo: 3,
    amp: 4,
    ampTo: 4,
    k: 1,
    kTo: 1,
    off: 0,
    offTo: 0,
    next: 0,
    flick: 4,
    /** sitting about: ordinary sway, taps on the floor, or swinging up */
    mode: "wave" as "wave" | "tap" | "up",
  };
  /** whole-screen black with only the eyes: stays until the user clicks */
  voidMode = false;
  /** the running fireworks / shooting stars / disco, if any */
  fx: Fx | null = null;
  private fxBursts: { at: number; x: number; y: number; style: number; cols: FwC[] }[] = [];
  /** the white lizard that always lives on the desk */
  lizard: Lizard | null = null;
  private lizardSamples: { t: number; x: number; y: number }[] = [];
  /** wrapped candy for the lizard-candy surprise (null when none) */
  candy: { x: number; y: number } | null = null;
  private candyEgg: { t: number; stage: number; lx: number; ly: number; scale0: number } | null = null;
  /** live sessions: a lizard-candy egg is queued within the first two minutes */
  private lizardCandyT = 1e12;
  /** the blanket the bunny has curled up under (hides its lower half a little), and how far that has taken hold */
  private inBlanket = -1;
  blanketK = 0;
  blanketX0 = 0;
  blanketX1 = 0;
  /** background things (tank, cat bed, trees...), behind the pets */
  decor: Decor[] = [];
  /** the user changed the permanent decor (to save it) */
  onDecorChange: (() => void) | null = null;
  private decorVisitId = -1;
  /** the bed the cat is curled up in (what sticks out past its walls is hidden), and how far that has taken hold (0..1) */
  private inBed = -1;
  bedK = 0;
  bedX0 = 0;
  bedX1 = 0;
  /** seconds until the first surprise of the session (it always comes within the first five minutes) */
  private firstEggT = 1e12;
  private decorT = 0;
  /** the flower the cat is carrying to the bunny */
  private gift: Decor | null = null;
  private giftSince = 0;
  private curiousAt = -1;
  private zTimer = 0;
  private moodTimer = 4;
  private bubbleTimer = 6;
  private petTimes: number[] = [];
  private recentPets: string[] = [];
  private pokeTimes: number[] = [];
  private bunnyPokes: number[] = [];
  private frontChanges: number[] = [];
  private lastFrontId = -1;
  private lastDizzy = -999;
  private lastCheer = -999;
  private lastNightNap = -999;
  private cursorSpeed = 0;
  private cursorSeen = -999;
  private hoverT = 0;
  private lastStartle = -999;
  private lastHunt = -999;
  private lastVForTail = 0;
  private tailImpulse = 0;
  private plushSecret = 8;
  /** seconds until the bunny shows up / the bunny's remaining stay */
  private plushTimer = 8;
  private lastNear = -999;
  /** the bunny just dropped in somewhere: the cat should dash over and pick it up */
  private greetUntil = -1;
  private lastBlown = -999;
  private moodDrift = 60;
  private samples: { t: number; x: number; y: number }[] = [];
  private plushSamples: { t: number; x: number; y: number }[] = [];
  private restrictFlag = false;
  /** the window in front (somewhere to perch), and the one the cat is up on / jumping to */
  private ledge: Ledge | null = null;
  private perchLedge: Ledge | null = null;
  private perchLandX = 0;
  private perchSince = 0;
  private clock: { hour: number; month: number } | null = null;
  /** key presses per second, smoothed */
  private typeRate = 0;
  private typingSince = -1;
  private lastTyping = -999;
  private lastTypeSession = -999;
  private typeSessionEnd = 0;
  private lastMove = -999;
  private waiting = false;
  private waitSince = 0;
  private weather: { kind: ParticleKind; until: number } | null = null;
  private weatherTimer = 120;
  private weatherSpawn = 0;
  /** the weather started while it was busy: it looks up as soon as it is free */
  private skyPending = false;
  /** screen shake in px (a huge cat landing, a huge meow); it fades away by itself */
  shake = 0;
  /** the background surprise running right now (thunder, heartrain, ...) */
  ambient: Ambient | null = null;
  /** white flash from lightning, 0..1, fades by itself */
  flash = 0;
  /** the extra cats of a swarm */
  clones: Clone[] = [];
  /** surprises come at random: on average one every this many seconds (a chance each second, so gaps vary) */
  /** average seconds between random surprises (~5 minutes) */
  private eggMean = 300;
  /** a surprise that was asked for (nine pokes) but has to wait for a good moment: seconds left to wait */
  private eggPending = 0;
  /** how long a size change still has to last, and the bunny's next fidget */
  private sizeT = 0;
  private plushFidgetT = 10;

  constructor(rng: () => number = Math.random, w = 1280, h = 720) {
    this.rng = rng;
    this.w = w;
    this.h = h;
    this.firstEggT = rng === Math.random ? 40 + Math.random() * 250 : 1e12;
    // wrapped-candy lizard surprise: sometime in the first two minutes of a real session
    this.lizardCandyT = rng === Math.random ? 12 + Math.random() * 100 : 1e12;
    // first minute: guaranteed mouth-carry of the lizard
    this.lizardBootCarryT = rng === Math.random ? 8 + Math.random() * 45 : 1e12;
    // a real session always has the calm white lizard on the desk (seeded test worlds leave it off until asked)
    if (rng === Math.random) this.ensureLizard();
    const x = w * 0.35;
    this.cat = {
      x,
      y: h - FLOOR_PAD,
      z: 0,
      vx: 0,
      vz: 0,
      airborne: false,
      surface: "floor",
      facing: 1,
      dx: x,
      dy: h - FLOOR_PAD,
      rot: 0,
      sx: 1,
      anim: "sit",
      animT: 0,
      ph: 0,
      pose: initialCatPose(),
      eyes: "open",
      tongue: 0,
      blink: 0,
      nextBlink: 2,
      jumpStage: "crouch",
      air: 0,
      carrying: false,
      carryStyle: "mouth",
      hugging: false,
      held: false,
      act: blankAct("sit", 2),
      v: 0,
      spin: 0,
      poseVel: newPoseVel(),
      tail: newTail(),
      perch: 0,
      size: 1,
      sizeTo: 1,
      sizeV: 0,
      melt: 0,
      glitch: 0,
    };
    this.plush = {
      x: w * 0.6,
      y: h - FLOOR_PAD,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      mode: "free",
      resting: true,
      anim: "sit",
      animT: 0,
      pose: PLUSH_REST,
      eyes: "open",
      mouth: "none",
      stage: "air",
      over: null,
      pendingHop: -1,
      hopVx: null,
      dance: 0,
      vel: newPlushVel(),
      present: false,
      side: 1,
      sneakX: null,
      hopVy: -620,
      flopT: 0,
      walkTo: null,
    };
    // the bunny is always about, right from the start
    this.plush.present = true;
    this.plushWanderT = 25 + this.rng() * 30;
    this.moodDrift = 40 + this.rng() * 40;
    this.weatherTimer = 120 + this.rng() * 180;
    this.plushFidgetT = 6 + this.rng() * 10;
  }

  /* ------------------------------------------------------------ geometry */
  get floorY(): number {
    return this.h - FLOOR_PAD;
  }

  setBounds(w: number, h: number): void {
    this.w = w;
    this.h = h;
    const c = this.cat;
    if (c.surface === "floor") c.y = this.floorY;
    c.x = clamp(c.x, 0, w);
    this.plush.x = clamp(this.plush.x, 30, w - 30);
    if (this.plush.resting) this.plush.y = this.floorY;
  }

  /** Map a point in the cat's rig space to screen pixels. */
  catToWorld(lx: number, ly: number): { x: number; y: number } {
    const c = this.cat;
    const th = (ROT[c.surface] * Math.PI) / 180;
    const x = lx * c.facing * U * c.size;
    const y = ly * U * c.size;
    return {
      x: c.x + x * Math.cos(th) - y * Math.sin(th),
      y: c.y - c.z + x * Math.sin(th) + y * Math.cos(th),
    };
  }

  catBox(): Box {
    // a melted cat is a puddle: low and wide
    const m = Math.min(1, Math.max(0, this.cat.melt));
    const pts = [
      this.catToWorld(-85 - 70 * m, -170 + 150 * m),
      this.catToWorld(105 + 70 * m, -170 + 150 * m),
      this.catToWorld(105 + 70 * m, 8),
      this.catToWorld(-85 - 70 * m, 8),
    ];
    return {
      x0: Math.min(...pts.map((p) => p.x)),
      y0: Math.min(...pts.map((p) => p.y)),
      x1: Math.max(...pts.map((p) => p.x)),
      y1: Math.max(...pts.map((p) => p.y)),
    };
  }

  plushBox(): Box | null {
    const p = this.plush;
    if (!p.present || p.mode === "carried" || p.mode === "hugged") return null;
    const r = 46 * U;
    const cy = p.y - 38 * U;
    return { x0: p.x - r, y0: cy - r, x1: p.x + r, y1: cy + r };
  }

  /* ------------------------------------------------------------- inputs */
  setMood(m: Mood): void {
    this.mood = m;
  }

  /** Not to wander about: either asked to (restricted) or sitting up on a window. */
  get restricted(): boolean {
    return this.restrictFlag || this.cat.perch > 0;
  }

  setRestricted(v: boolean): void {
    if (this.restrictFlag === v) return;
    this.restrictFlag = v;
    const a = this.cat.act.k;
    if (v && !this.cat.held && (a === "walk" || a === "patrol")) {
      if (this.cat.surface !== "floor") this.dropFromWall();
      this.think();
    }
  }

  setCursor(x: number, y: number): void {
    const dx = x - this.cursor.x;
    const dy = y - this.cursor.y;
    const dt = Math.max(0.008, this.time - this.cursorSeen);
    if (this.cursorSeen > -900 && dt < 0.25 && this.cursor.x > -5000) {
      const inst = Math.hypot(dx, dy) / dt;
      this.cursorSpeed += (inst - this.cursorSpeed) * 0.35;
    }
    this.cursorSeen = this.time;
    if (Math.hypot(dx, dy) > 3) {
      this.lastMove = this.time;
      if (this.waiting) this.endWait();
    }
    this.cursor.x = x;
    this.cursor.y = y;
  }

  /** Local time (hour 0-23, month 1-12): sleepier at night, and the weather follows the season. */
  setClock(hour: number, month: number): void {
    const before = this.dayPart();
    const prevHour = this.clock?.hour;
    this.clock = { hour, month };
    if (prevHour !== undefined && prevHour !== hour) this.chime();
    const now = this.dayPart();
    if (now === before) return;
    if (now === "night") {
      this.mood = "sleepy";
      this.moodDrift = 120 + this.rng() * 60;
    } else if (now === "morning") {
      this.mood = "happy";
      this.moodDrift = 90;
    }
  }

  private dayPart(): "night" | "evening" | "morning" | "day" {
    if (!this.clock) return "day";
    const h = this.clock.hour;
    if (h >= 23 || h < 6) return "night";
    if (h >= 21) return "evening";
    if (h < 9) return "morning";
    return "day";
  }

  /** 
 more key presses (only how many, never which). */
  addKeys(n: number): void {
    if (n <= 0) return;
    this.typeRate += n / 2;
    this.lastMove = this.time;
    if (this.waiting) this.endWait();
  }

  /** The top edge of the window the user is working in (null: none). */
  setLedge(l: Ledge | null): void {
    this.ledge = l ? this.fitLedge(l) : null;
    const c = this.cat;
    this.noteWindowSwitch(l ? l.id : -1);
    const on = this.perchLedge;
    if (!l || !on || l.id === on.id || c.perch <= 0 || c.airborne || c.held) return;
    // another window came to the front right over the spot it is sitting on: time to get down
    const covers = l.x0 < c.x + 30 && l.x1 > c.x - 30 && l.y < on.y && (l.y1 ?? Infinity) > on.y;
    if (covers && c.act.then !== "jumpdown") this.jumpDown();
  }

  /** Flicking between windows again and again makes the cat dizzy (only the fact that the window changed is seen). */
  private noteWindowSwitch(id: number): void {
    if (id < 0 || id === this.lastFrontId) return;
    this.lastFrontId = id;
    this.frontChanges = this.frontChanges.filter((t) => this.time - t < 9);
    this.frontChanges.push(this.time);
    const c = this.cat;
    if (this.frontChanges.length < 5 || this.time - this.lastDizzy < 120 || this.restrictFlag) return;
    if (c.held || c.airborne || c.carrying || c.hugging || c.surface !== "floor" || c.perch > 0 || c.act.k === "sleep") return;
    if (!this.plain || this.clones.length > 0 || c.act.k === "melt" || c.act.k === "glitch") return;
    this.lastDizzy = this.time;
    this.frontChanges = [];
    this.cursorLook();
    this.setAct("shake", { dur: 2.4 });
    this.puffAboveHead("quest", 2, { life: 1.6, sw: 10 });
  }

  /** Turn towards the pointer, if it is anywhere. */
  private cursorLook(): void {
    if (this.cursor.x > -5000) this.face(this.cursor.x - this.cat.x);
  }

  /** Which window the cat is up on (or jumping onto), so its position can be followed. */
  get perchId(): number | null {
    const l = this.perchLedge;
    // a cat tower is ours: no desktop window to follow
    return l && l.id < TOWER_LEDGE ? l.id : null;
  }

  /** Where that window is now; null when it has closed / been minimised: down the cat comes. */
  setPerchLedge(l: Ledge | null): void {
    const old = this.perchLedge;
    if (!old) return;
    const fit = l ? this.fitLedge(l) : null;
    if (!fit || fit.id !== old.id) {
      this.leaveLedge();
      return;
    }
    const c = this.cat;
    this.perchLedge = fit;
    const h = this.floorY - fit.y;
    if (c.perch > 0 && !c.airborne && !c.held) {
      // dragged along with the window
      const dz = h - c.perch;
      c.x = clamp(c.x + (fit.x0 - old.x0), fit.x0 + 30, fit.x1 - 30);
      c.dx = c.x;
      c.z += dz;
    }
    if (c.perch > 0) c.perch = h;
  }

  /** Quiet mode: it stays put and keeps itself to itself (no roaming, chasing or visiting). */
  get quiet(): boolean {
    return this.restrictFlag;
  }

  setQuiet(v: boolean): void {
    this.setRestricted(v);
    if (!v) return;
    this.waiting = false;
    this.weather = null;
    const c = this.cat;
    if (c.perch > 0 && !c.airborne && !c.held) this.jumpDown();
  }

  /** All visible windows, front to back. */
  setWindows(ls: Ledge[]): void {
    this.windows = ls;
  }

  /** Whether the window list is wanted (only while the cat is being carried). */
  get wantsWindows(): boolean {
    return this.cat.held;
  }

  /** The window top under the carried cat, if any (armed: let go now and it lands there). */
  heldLedge(): { y: number; armed: boolean } | null {
    return this.cat.held && this.dropTarget ? { y: this.dropTarget.y, armed: this.dropArmed } : null;
  }

  /** The nearest window top showing just below the cat's feet. */
  private ledgeUnder(x: number, feet: number): Ledge | null {
    let best: Ledge | null = null;
    for (let i = 0; i < this.windows.length; i++) {
      const l = this.fitLedge(this.windows[i]);
      if (!l || x < l.x0 + 30 || x > l.x1 - 30 || l.y < feet - 60 || l.y > feet + 240) continue;
      // the edge has to be showing there, not tucked behind a window in front
      const ey = l.y + 2;
      const hidden = this.windows.slice(0, i).some((o) => x >= o.x0 && x <= o.x1 && ey >= o.y && ey <= (o.y1 ?? Infinity));
      if (!hidden && (!best || l.y < best.y)) best = l;
    }
    return best;
  }

  /** Held over a window for a moment: let go and it lands on top of it. */
  private updateHeldPerch(dt: number): void {
    const c = this.cat;
    if (!c.held) return;
    const l = this.ledgeUnder(c.x, c.y);
    if (!l || !this.dropTarget || l.id !== this.dropTarget.id) {
      this.dropDwell = 0;
      this.dropArmed = false;
    }
    this.dropTarget = l;
    if (!l) return;
    this.dropDwell += dt;
    if (!this.dropArmed && this.dropDwell > 1.2) {
      this.dropArmed = true;
      for (let i = 0; i < 4; i++) this.spawn("spark", { x: c.x + (i - 1.5) * 26, y: l.y - 4 }, { vy: -30, life: 0.6, size: 0.7 });
    }
  }

  /** A usable ledge: wide enough, with room above for the cat and well above the floor. */
  private fitLedge(l: Ledge): Ledge | null {
    const x0 = Math.max(0, l.x0);
    const x1 = Math.min(this.w, l.x1);
    if (x1 - x0 < 240 || l.y < 190 || this.floorY - l.y < 160) return null;
    return { id: l.id, x0, x1, y: l.y, y1: l.y1 };
  }

  /** A mood icon (no box around it) that drifts slowly up from the cat's head. */
  private emote(icon: ParticleKind, dur = 2.2): void {
    if (this.particles.some((q) => q.kind === icon && q.life > q.max * 0.4)) return;
    const hd = this.cat.pose.head;
    this.spawn(icon, this.catToWorld(hd[0] + 10, hd[1] - 66), { vx: 6 * this.cat.facing, vy: -16, life: dur, sw: 3 });
  }

  /** Icons floating up from the cat's head: hearts, notes, sweat drops... */
  private puffAboveHead(kind: ParticleKind, n = 1, o: Partial<Particle> = {}): void {
    const hd = this.cat.pose.head;
    for (let i = 0; i < n; i++) {
      const p = this.catToWorld(hd[0] + (this.rng() - 0.5) * 50, hd[1] - 62);
      this.spawn(kind, p, { vx: (this.rng() - 0.5) * 30, vy: -40 - this.rng() * 24, life: 1.3, ...o });
    }
  }

  petCat(): void {
    const c = this.cat;
    if (c.held) return;
    if (c.act.k === "melt") {
      // poked while a puddle: it springs back up
      if (c.act.stage < 2) {
        c.act.n = Math.max(0.2, Math.min(1, c.melt));
        c.act.stage = 2;
        c.act.t = 0;
      }
      return;
    }
    const wasAsleep = c.act.k === "sleep";
    if (c.carrying) this.dropPlush(0.4);
    if (this.lizard?.carried) this.dropLizardCarry(0.4);
    if (c.hugging) this.releaseHug();
    if (c.surface !== "floor") this.dropFromWall();
    if (c.airborne) return;
    this.waiting = false;
    const up = c.perch > 0;

    // how many times in a row has it been petted?
    this.petTimes = this.petTimes.filter((t) => this.time - t < 6);
    this.petTimes.push(this.time);
    const n = this.petTimes.length;

    if (wasAsleep) {
      this.setAct("alert", { dur: 0.9, then: "happy" });
      this.puffAboveHead("excl", 1, { life: 0.8 });
      return;
    }
    // dismiss the whole-screen eyes
    if (this.voidMode) {
      this.dismissVoid();
      return;
    }
    // every poke gets a different answer, never one of the last few; petted a lot, it gets more affectionate
    const more = n >= 3;
    const options: [string, number][] = [
      ["happy", 1],
      ["purr", more ? 1.6 : 0.9],
      ["belly", more ? 1.6 : 1],
      ["knead", more ? 1.2 : 0.7],
      ["tilt", 1],
      ["stretch", 0.8],
      ["dance", 1],
      ["roll", up ? 0 : 0.9],
      ["zoom", up ? 0 : 0.8],
      ["splat", 0.9],
      ["tailchase", 0.9],
      ["hop", 1],
      ["groom", 0.7],
      ["scratch", 0.7],
      ["sneeze", 0.6],
      ["startle", 0.6],
      ["swat", 0.8],
      ["yawn", 0.5],
      ["loaf", 0.6],
      ["peek", up ? 0 : 0.4],
      ["sniffwalk", up ? 0 : 0.5],
      ["lookdown", up ? 1.2 : 0],
      ["beg", 0.9],
      ["bow", 0.8],
      ["wave", 1],
      ["meow", 1],
      ["facewash", 0.7],
      ["hiccup", 0.7],
      ["butterfly", 0.8],
      // with the bunny around, a click often means "go play with your friend"
      ["friend", !up && this.plushAvailable() && Math.abs(this.plush.rot) < 25 ? 3.5 : 0],
    ];
    const choice = this.pick(options.map(([o, w]) => [o, this.recentPets.includes(o) ? 0 : w] as [string, number]));
    this.recentPets = [choice, ...this.recentPets].slice(0, 3);
    // clicked again and again: a question mark (?)
    if (n >= 5) {
      if (!this.particles.some((q) => q.kind === "quest")) this.puffAboveHead("quest", 1, { life: 1.2 });
    } else if (more) this.puffAboveHead("heart", 1, { life: 1, size: 0.7 });
    if (this.startTrick(choice)) return;
    if (choice === "friend") {
      this.puffAboveHead("heart", 1, { life: 1 });
      if (!this.socialise()) this.setAct("happy", { dur: 1.8 });
      return;
    }
    switch (choice) {
      case "splat":
        this.startSplat();
        break;
      case "tailchase":
        this.startTailChase();
        break;
      case "hop":
        // a springy little jump on the spot, sometimes with a turn
        if (this.rng() < 0.4) this.face(-c.facing);
        this.startJump(0, 440 + this.rng() * 400, "");
        break;
      case "groom":
        this.setAct("groom", { dur: 2.6 });
        break;
      case "scratch":
        this.setAct("scratch", { dur: 2.2 });
        break;
      case "sneeze":
        this.setAct("sneeze", { dur: 1.5, then: "alert" });
        break;
      case "startle":
        this.puffAboveHead("excl", 1, { life: 0.8 });
        this.setAct("startle", { dur: 0.75 });
        break;
      case "swat":
        this.setAct("swat", { dur: 1.6, then: "idle" });
        break;
      case "yawn":
        this.setAct("yawn", { dur: 2.2 });
        break;
      case "lookdown":
        this.setAct("lookdown", { dur: 2.6 });
        break;
      case "loaf":
        this.setAct("loaf", { dur: 5 });
        break;
      case "peek":
        this.startPeek();
        break;
      case "sniffwalk":
        this.startSniffWalk(2);
        break;
      case "happy":
        this.setAct("happy", { dur: 1.8 });
        this.hearts(2);
        break;
      case "purr":
        this.setAct("purr", { dur: 3.4 });
        this.hearts(3);
        break;
      case "belly":
        this.setAct("belly", { dur: 4.2 });
        this.hearts(3);
        break;
      case "knead":
        this.setAct("knead", { dur: 4.4, then: "loaf" });
        break;
      case "tilt":
        this.setAct("tilt", { dur: 2 });
        break;
      case "stretch":
        this.setAct("stretch", { dur: 3.4 });
        break;
      case "dance":
        this.startDance();
        break;
      case "roll":
        this.startRoll();
        break;
      case "zoom":
        this.startZoom();
        break;
    }
  }

  grabCat(px: number, py: number): void {
    const c = this.cat;
    // whatever it was turning into, it is itself again in the hand
    c.size = 1;
    c.sizeTo = 1;
    c.sizeV = 0;
    c.melt = 0;
    c.glitch = 0;
    this.sizeT = 0;
    if (this.voidMode) this.dismissVoid();
    if (c.carrying) this.dropPlush(0.5);
    if (this.lizard?.carried) this.dropLizardCarry(0.5);
    c.held = true;
    c.airborne = false;
    c.z = 0;
    c.perch = 0;
    this.perchLedge = null;
    this.heldSince = this.time;
    this.grabTimes = [...this.grabTimes.filter((t) => this.time - t < 40), this.time];
    this.dropTarget = null;
    this.dropArmed = false;
    this.dropDwell = 0;
    c.vx = 0;
    c.vz = 0;
    c.v = 0;
    c.surface = "floor";
    this.samples = [];
    this.setAct("held", { dur: 9999 });
    this.moveHeld(px, py);
    this.puffAboveHead("anger", 1, { life: 1.6 });
    this.puffAboveHead("sweat", 1, { life: 1.1 });
  }

  moveHeld(px: number, py: number): void {
    const c = this.cat;
    if (!c.held) return;
    c.x = px - NAPE.x * U * c.facing;
    c.y = py - NAPE.y * U;
    c.dx = c.x;
    c.dy = c.y;
    this.samples.push({ t: this.time, x: px, y: py });
    if (this.samples.length > 8) this.samples.shift();
  }

  releaseCat(): void {
    const c = this.cat;
    if (!c.held) return;
    const v = this.velocity(this.samples);
    c.held = false;
    c.surface = "floor";
    c.x = clamp(c.x, 40, this.w - 40);
    c.z = Math.max(0, this.floorY - c.y);
    c.y = this.floorY;
    c.vx = clamp(v.x * 0.7, -900, 900);
    c.vz = clamp(-v.y * 0.7, -400, 900);
    // carried about once too often (or for too long): it is not amused
    this.meh = this.time - this.heldSince > 3 || this.grabTimes.filter((t) => this.time - t < 40).length >= 2;
    const l = this.dropArmed ? this.dropTarget : null;
    this.dropTarget = null;
    this.dropArmed = false;
    this.dropDwell = 0;
    if (l) {
      // set down on top of the window it was held over
      this.perchLedge = { ...l };
      c.perch = this.floorY - l.y;
      c.z = Math.max(c.z, c.perch + 1);
      c.vx = clamp(c.vx, -120, 120);
      c.vz = Math.min(c.vz, 200);
      c.airborne = true;
      this.setAct("jump", { dur: 9999, stage: 1, then: "perched" });
      return;
    }
    c.airborne = c.z > 0.5 || c.vz > 0;
    this.setAct("jump", { dur: 9999, stage: 1, then: "fall" });
    if (!c.airborne) this.onLand();
  }

  pokePlush(): void {
    const p = this.plush;
    if (!p.present || p.mode !== "free" || !p.resting) return;
    // poked and poked: it is raining bunnies
    this.bunnyPokes = this.bunnyPokes.filter((t) => this.time - t < 14);
    this.bunnyPokes.push(this.time);
    if (this.bunnyPokes.length >= 9 && !this.restrictFlag && this.egg("bunnies")) {
      this.bunnyPokes = [];
      this.pokeTimes = [];
      p.over = { anim: "dance", t: 0, dur: 2.4 };
      return;
    }
    this.pokeTimes = this.pokeTimes.filter((t) => this.time - t < 3);
    this.pokeTimes.push(this.time);
    if (this.pokeTimes.length >= 4) {
      // lots of pokes: a happy little dance
      this.pokeTimes = [];
      p.over = { anim: "dance", t: 0, dur: 2.4 };
      for (let i = 0; i < 2; i++) this.spawn("heart", { x: p.x + (i - 0.5) * 30, y: p.y - 90 * U }, { vy: -50, vx: (i - 0.5) * 30, life: 1.2, size: 0.8 });
    } else {
      p.over = { anim: "hop", t: 0, dur: 0.14 };
      p.stage = "crouch";
      p.pendingHop = 0.14;
      this.spawn("note", { x: p.x + 14, y: p.y - 80 * U }, { vy: -50, vx: 10, life: 1.2 });
    }
    // the cat gets curious a moment later
    if (!this.cat.held && this.cat.act.k !== "sleep") this.curiousAt = this.time + 1.4;
  }

  grabPlush(px: number, py: number): void {
    const p = this.plush;
    const c = this.cat;
    if (!p.present || p.mode !== "free") return;
    // taken from right under its nose (or in the middle of playing): the cat keeps an anxious eye on it
    this.grabbedNear = this.catFree() && (WITH_PLUSH.includes(c.act.k) || (c.act.k === "walk" && c.act.track) || Math.abs(p.x - c.x) < 240);
    this.rescueHome = c.x;
    if (this.grabbedNear) {
      this.face(p.x - c.x);
      this.setAct("alert", { dur: 9999 });
    }
    p.mode = "held";
    p.resting = false;
    p.vx = p.vy = p.vrot = 0;
    p.rot = 0;
    p.over = null;
    this.plushSamples = [];
    this.movePlush(px, py);
  }

  movePlush(px: number, py: number): void {
    const p = this.plush;
    if (p.mode !== "held") return;
    p.x = px;
    p.y = py + 40 * U;
    this.plushSamples.push({ t: this.time, x: px, y: py });
    if (this.plushSamples.length > 8) this.plushSamples.shift();
  }

  releasePlush(): void {
    const p = this.plush;
    if (p.mode !== "held") return;
    const v = this.velocity(this.plushSamples);
    p.mode = "free";
    p.resting = false;
    p.vx = clamp(v.x, -2200, 2200);
    p.vy = clamp(v.y, -2200, 2200);
    p.vrot = clamp(v.x * 0.45, -700, 700);
    p.stage = "air";
    this.fetchPending = Math.hypot(v.x, v.y) > 350;
    this.dropPending = true;
  }

  /** Double-click on the cat: always something with the bunny (it is conjured up first if it is not around). */
  bunnyTime(): void {
    const c = this.cat;
    const p = this.plush;
    if (c.held) return;
    if (c.surface !== "floor") this.dropFromWall();
    if (c.airborne) return;
    this.waiting = false;
    // bunny comes first — drop a mouthed lizard if the cat has one
    if (this.lizard?.carried) this.dropLizardCarry(0.35);
    if (c.perch > 0) {
      // down from the window first, then off to the bunny
      if (!p.present) this.summonPlush(true);
      this.jumpDown("socialise");
      return;
    }
    if (!p.present) {
      this.summonPlush(true);
      this.face(p.x - c.x);
      // watches it fall; the greeting takes over as soon as it lands
      this.setAct("alert", { dur: 3 });
      this.puffAboveHead("excl", 1, { life: 0.8 });
      return;
    }
    if (c.carrying) {
      // already has it: shake it about, or pop it on its head
      if (c.carryStyle !== "mouth") {
        this.dropPlush(1);
        this.setAct("sit", { dur: 1, then: "socialise" });
      } else if (this.rng() < 0.5) this.setAct("shake", { dur: 1.2 + this.rng() * 0.5 });
      else this.startWear();
      return;
    }
    if (c.hugging) {
      this.releaseHug();
      this.setAct("sit", { dur: 0.6, then: "socialise" });
      return;
    }
    if (p.mode !== "free") return;
    if (!p.resting) {
      // still flying about: go and get it once it has landed
      this.greetUntil = this.time + 10;
      return;
    }
    const plan = this.pick<string>([
      ["carry", 2.4],
      ["social", 3],
      ["ride", 1],
      ["hug", 0.8],
    ]);
    const ok =
      plan === "social"
        ? this.socialise()
        : this.startPlay(plan === "carry" ? "greet" : plan === "ride" ? "ride" : "hug", true);
    if (!ok) this.startPlay("greet", true);
  }

  /** Menu commands */
  command(cmd: Command): void {
    const c = this.cat;
    if (c.held || c.airborne) return;
    if (c.carrying) this.dropPlush(0.3);
    if (this.lizard?.carried) this.dropLizardCarry(0.3);
    if (c.hugging) this.releaseHug();
    if (c.surface !== "floor") this.dropFromWall();
    switch (cmd) {
      case "play":
        this.startPlay("random", true);
        break;
      case "nap":
        if (!this.startPlay("hug", true)) this.setAct("yawn", { dur: 2.2, then: "sleepnow" });
        break;
      case "summon":
        this.summonPlush(true);
        break;
      case "show":
        this.startShow();
        break;
      case "stretch":
        this.setAct("stretch", { dur: 3.4, then: "groom" });
        break;
      case "patrol":
        this.startPatrol();
        break;
      case "dance":
        this.startDance();
        break;
      case "roll":
        this.startRoll();
        break;
      case "splat":
        this.startSplat();
        break;
      case "tailchase":
        this.startTailChase();
        break;
      case "belly":
        this.setAct("belly", { dur: 4.4 });
        this.hearts(3);
        break;
      case "peek":
        this.startPeek();
        break;
      case "ride":
        this.startPlay("ride", true);
        break;
      case "hunt":
        this.startHunt();
        break;
      case "loaf":
        this.setAct("loaf", { dur: 12 });
        break;
      case "scratch":
        this.setAct("scratch", { dur: 2.6 });
        break;
      case "knead":
        this.setAct("knead", { dur: 5.2, then: "loaf" });
        break;
      case "yawn":
        this.setAct("yawn", { dur: 2.2 });
        break;
    }
  }

  /* -------------------------------------------------------------- bunny */
  /**
   * The bunny pops into existence somewhere on the screen in a puff of smoke: a little way up, tumbling
   * down (or, `quiet`, already sitting on the floor). With `greet`, the cat dashes over and picks it up.
   */
  summonPlush(greet = false, quiet = false): boolean {
    const p = this.plush;
    const c = this.cat;
    if (p.present) return false;
    let x = 80 + this.rng() * Math.max(10, this.w - 160);
    for (let i = 0; i < 6 && Math.abs(x - c.x) < 260; i++) x = 80 + this.rng() * Math.max(10, this.w - 160);
    const y = this.floorY - 120 - this.rng() * 160;
    p.present = true;
    p.mode = "free";
    p.resting = false;
    p.x = x;
    p.y = y;
    p.vx = (this.rng() - 0.5) * 120;
    p.vy = -260;
    p.vrot = (this.rng() < 0.5 ? -1 : 1) * (200 + this.rng() * 260);
    p.rot = 0;
    p.over = null;
    p.pendingHop = -1;
    p.hopVx = null;
    p.stage = "air";
    p.sneakX = null;
    if (quiet) {
      // just there all of a sudden, sitting on the floor, with a little wave
      p.y = this.floorY;
      p.resting = true;
      p.vx = p.vy = p.vrot = 0;
      p.stage = "land";
    }
    this.poof(x, p.y - 38 * U);
    this.greetUntil = greet ? this.time + 15 : -1;
    return true;
  }

  /** Poof: the bunny disappears again (only while it is lying around on its own). */
  dismissPlush(): void {
    const p = this.plush;
    if (!p.present) return;
    if (this.cat.carrying) this.dropPlush(0.2);
    if (this.cat.hugging) this.releaseHug();
    if (p.mode === "held") return;
    this.poof(p.x, p.y - 38 * U);
    p.present = false;
    p.over = null;
    p.sneakX = null;
    this.greetUntil = -1;
    p.pendingHop = -1;
    p.resting = true;
    p.vx = p.vy = p.vrot = 0;
    p.rot = 0;
    // never gone for long
    this.plushTimer = 2 + this.rng() * 3;
  }

  private poof(x: number, y: number): void {
    for (let i = 0; i < 7; i++) {
      this.spawn("puff", { x: x + (this.rng() - 0.5) * 50, y: y + (this.rng() - 0.5) * 50 }, {
        vx: (this.rng() - 0.5) * 90,
        vy: -10 - this.rng() * 30,
        life: 0.5 + this.rng() * 0.3,
        size: 1.1 + this.rng() * 0.8,
        grow: 1.4,
      });
    }
  }

  /** Do one random trick. */
  private startShow(): void {
    const tricks: [() => void, number][] = [
      [() => this.startDance(), 2],
      [() => this.startRoll(), 2],
      [() => this.startSplat(), 1.2],
      [() => this.startTailChase(), 1.6],
      [() => this.setAct("belly", { dur: 4.4 }), 1.4],
      [() => this.startPeek(), 1],
      [() => this.startZoom(), 2],
      [() => this.startJump(this.rng() < 0.5 ? -140 : 140, 600, ""), 1],
      [() => this.setAct("knead", { dur: 5, then: "loaf" }), 0.8],
    ];
    this.pick(tricks.map(([fn, w]) => [fn, w] as [() => void, number]))();
  }

  /** Mad dash round the screen: a few quick sprints with a hop at the end. */
  private startZoom(): void {
    const c = this.cat;
    const tx = this.randomFloorX(260);
    this.face(tx - c.x);
    this.setAct("walk", { tx, speed: RUN, then: "zoom", n: 2 + Math.floor(this.rng() * 2) });
    this.puffAboveHead("excl", 1, { life: 0.7 });
  }

  /** Amble along with the nose down, stopping a few times to sniff at the floor. */
  private startSniffWalk(stops: number): void {
    const tx = this.randomFloorX(140);
    this.face(tx - this.cat.x);
    this.setAct("walk", { tx, speed: 42, then: "sniffstop", n: stops });
  }

  /* ------------------------------------------------------------ helpers */
  private velocity(s: { t: number; x: number; y: number }[]): { x: number; y: number } {
    if (s.length < 2) return { x: 0, y: 0 };
    const last = s[s.length - 1];
    let first = s[0];
    for (const p of s) {
      if (last.t - p.t <= 0.09) {
        first = p;
        break;
      }
    }
    const dt = Math.max(0.016, last.t - first.t);
    return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
  }

  private spawn(kind: ParticleKind, at: { x: number; y: number }, o: Partial<Particle> = {}): void {
    this.particles.push({
      id: this.nextId++,
      kind,
      x: at.x,
      y: at.y,
      vx: o.vx ?? 0,
      vy: o.vy ?? -30,
      g: o.g ?? 0,
      life: o.life ?? 1,
      max: o.life ?? 1,
      size: o.size ?? 1,
      sw: o.sw ?? 0,
      grow: o.grow ?? 0,
      ph: this.rng() * 6.28,
    });
    if (this.particles.length > 170) this.particles.shift();
  }

  private hearts(n: number): void {
    const hd = this.cat.pose.head;
    for (let i = 0; i < n; i++) {
      const p = this.catToWorld(hd[0] + (this.rng() - 0.5) * 60, hd[1] - 70);
      this.spawn("heart", p, { vx: (this.rng() - 0.5) * 50, vy: -50 - this.rng() * 40, life: 1.2 + this.rng() * 0.6, size: 0.8 + this.rng() * 0.6 });
    }
  }

  private setAct(k: ActKind, o: Partial<Act> = {}): void {
    const c = this.cat;
    const a = blankAct(k, o.dur ?? 3);
    Object.assign(a, o);
    c.act = a;
    c.animT = 0;
    this.updateAnimName();
  }

  private updateAnimName(): void {
    const c = this.cat;
    const a = c.act;
    // bunny in the mouth, or the lizard — same crouched carry gait
    const carry = (c.carrying && c.carryStyle === "mouth") || !!this.lizard?.carried;
    let anim: CatAnim = "sit";
    switch (a.k) {
      case "sit":
      case "watch":
        anim = carry ? "carry_sit" : "sit";
        break;
      case "carrysit":
        anim = "carry_sit";
        break;
      case "lie":
        anim = "lie";
        break;
      case "sleep":
        anim = c.hugging ? "hug_sleep" : "sleep";
        break;
      case "hug":
        anim = a.stage === 1 ? "hug_sleep" : "hug";
        break;
      case "groom":
        anim = "groom";
        break;
      case "stretch":
        anim = "stretch";
        break;
      case "alert":
        anim = "alert";
        break;
      case "happy":
        anim = "happy";
        break;
      case "swat":
        anim = "swat";
        break;
      case "groundpaw":
        anim = "groundpaw";
        break;
      case "floornuzzle":
        anim = "floornuzzle";
        break;
      case "backlick":
        anim = "backlick";
        break;
      case "grab":
      case "sniff":
        anim = "sniff";
        break;
      case "stalk":
        anim = "stalk";
        break;
      case "walk":
      case "patrol":
        anim = a.speed > 200 ? "run" : carry ? "carry_walk" : "walk";
        break;
      case "jump":
        anim = "jump";
        break;
      case "held":
        anim = "held";
        break;
      case "yawn":
        anim = "yawn";
        break;
      case "loaf":
        anim = "loaf";
        break;
      case "splat":
        anim = a.stage === 2 ? "sit" : "splat";
        break;
      case "roll":
        anim = "ball";
        break;
      case "chasetail":
        anim = "chase";
        break;
      case "knead":
        anim = "knead";
        break;
      case "belly":
        anim = "belly";
        break;
      case "scratch":
        anim = "scratch";
        break;
      case "sneeze":
        anim = "sneeze";
        break;
      case "startle":
        anim = "startle";
        break;
      case "peek":
        anim = a.stage === 1 ? "peek" : "walk";
        break;
      case "dance":
        anim = "dance";
        break;
      case "hunt":
        anim = a.stage === 0 ? "run" : a.stage === 1 ? "stalk" : "sit";
        break;
      case "purr":
        anim = "purr";
        break;
      case "tilt":
        anim = "tilt";
        break;
      case "doze":
        anim = "doze";
        break;
      case "look":
        anim = a.n % 2 === 1 ? "alert" : "sit";
        break;
      case "nuzzle":
        anim = "nuzzle";
        break;
      case "lick":
        anim = "lick";
        break;
      case "loafride":
        anim = "loaf";
        break;
      case "bellyride":
        anim = "belly";
        break;
      case "hangpeek":
        anim = "hangdown";
        break;
      case "void":
        anim = "sit";
        break;
      case "shake":
        anim = "shake";
        break;
      case "beg":
      case "bow":
      case "wave":
      case "meow":
      case "facewash":
      case "pillow":
      case "highfive":
      case "proud":
      case "boop":
      case "tailtease":
      case "hiccup":
      case "butterfly":
      case "lookdown":
      case "typewatch":
      case "typehelp":
      case "skywatch":
      case "meh":
        anim = a.k;
        break;
      case "melt":
        anim = "sit";
        break;
      case "glitch":
        anim = "alert";
        break;
      case "sitwith":
        anim = a.stage === 0 ? "loaf" : a.stage === 1 ? "purr" : "doze";
        break;
    }
    c.anim = anim;
  }

  private face(dir: number): void {
    if (dir !== 0) this.cat.facing = dir > 0 ? 1 : -1;
  }

  private dropFromWall(): void {
    const c = this.cat;
    if (c.surface === "floor") return;
    c.z = Math.max(0, this.floorY - c.y);
    c.y = this.floorY;
    c.x = clamp(c.x, 60, this.w - 60);
    c.surface = "floor";
    c.vz = 0;
    c.vx = 0;
    c.airborne = c.z > 0.5;
    this.setAct("jump", { dur: 9999, stage: 1, then: "fall" });
    if (!c.airborne) this.onLand();
  }

  /* ----------------------------------------------------------- the brain */
  private pick<T>(options: [T, number][]): T {
    const total = options.reduce((s, [, w]) => s + Math.max(0, w), 0);
    let r = this.rng() * total;
    for (const [v, w] of options) {
      r -= Math.max(0, w);
      if (r <= 0) return v;
    }
    return options[0][0];
  }

  private plushAvailable(): boolean {
    const p = this.plush;
    return p.present && p.mode === "free" && p.resting && !this.cat.carrying && !this.cat.hugging && this.plain;
  }

  /** The cat is its ordinary size (huge or tiny, it keeps away from the bunny). */
  private get plain(): boolean {
    const c = this.cat;
    return c.sizeTo === 1 && Math.abs(c.size - 1) < 0.08;
  }

  private think(): void {
    const c = this.cat;
    if (c.held || c.airborne) return;
    if (c.surface !== "floor") return;
    if (c.perch > 0) {
      this.perchThink();
      return;
    }
    if (this.waiting) {
      this.waitThink();
      return;
    }
    if (this.skyPending && this.weather) {
      this.skyPending = false;
      this.setAct("skywatch", { dur: 8 + this.rng() * 5, n: 0 });
      return;
    }
    const m = this.mood;
    // a huge cat stays where it is (it would not fit anywhere else)
    const r = this.restricted || c.sizeTo > 1.4;
    const playable = this.plushAvailable() && !r && this.time - this.lastPlay > 18;
    const social = this.plushAvailable() && !r && this.time - this.lastPlay > 5;
    // casual plays after a short cool-down; overdue if nothing for 5 minutes
    const lizardPlay = this.lizardAvailable() && !r && this.time - this.lastLizardPlay > 45;
    const lizardOverdue = this.lizardAvailable() && !r && this.time - this.lastLizardPlay > 300;
    // the cursor is moving around the bottom of the screen: tempting to chase
    const cursorLive = this.time - this.cursorSeen < 1.5 && this.cursor.x > 40 && this.cursor.x < this.w - 40 && this.cursor.y > this.h - 520;
    const opts: [string, number][] = [
      ["sit", 1.5],
      ["walk", r ? 0 : 3],
      ["lie", 0.9],
      ["loaf", 0.9],
      ["groom", 1.4],
      ["tilt", 1.3],
      ["look", 1.7],
      ["doze", 0.6],
      ["zoom", r ? 0 : 0.7],
      ["sniffwalk", r ? 0 : 1.3],
      ["pawplay", 0.8],
      ["stretch", 0.9],
      ["yawn", 0.5],
      ["scratch", 0.7],
      ["sneeze", 0.25],
      ["knead", 0.5],
      ["belly", 0.5],
      ["splat", r ? 0 : 0.35],
      ["roll", r ? 0 : 0.5],
      ["tailchase", r ? 0 : 0.45],
      ["dance", r ? 0 : 0.5],
      ["peek", r ? 0 : 0.4],
      ["hangpeek", r ? 0 : 0.55],
      ["hunt", r || !cursorLive || this.time - this.lastHunt < 40 ? 0 : 2.5],
      ["jump", r ? 0 : 1],
      ["alert", 0.7],
      ["sleep", 0.4],
      ["play", playable ? 4 : 0],
      ["hugnap", playable ? 0.5 : 0],
      ["ride", playable ? 0.8 : 0],
      ["lizardplay", lizardOverdue ? 18 : lizardPlay ? 2.8 : 0],
      ["social", social ? 4 : 0],
      ["patrol", r ? 0 : 0.45],
      ["beg", 0.35],
      ["bow", r ? 0 : 0.4],
      ["wave", cursorLive ? 0.8 : 0.2],
      ["meow", 0.45],
      ["facewash", 0.8],
      ["hiccup", 0.3],
      ["butterfly", r ? 0 : 0.5],
      ["perch", this.ledge && !r && this.time - this.perchSince > 40 ? 1.1 : 0],
      ["decor", !r && this.decor.some((d) => !d.carried && d.kind !== "flower") ? 2.6 : 0],
      ["skywatch", this.weather ? 3 : 0],
      ["chasefall", !r && (this.weather?.kind === "leaf" || this.weather?.kind === "petal") ? 2.5 : 0],
    ];
    const set = (k: string, v: number) => {
      const o = opts.find((x) => x[0] === k);
      if (o) o[1] = v;
    };
    // snow tickles the nose now and then
    if (this.weather?.kind === "snow") set("sneeze", 2.5);
    if (m === "sleepy") {
      set("sleep", 9);
      set("doze", 3);
      set("yawn", 3);
      set("hugnap", playable ? 4 : 0);
      set("lie", 3);
      set("loaf", 2);
      set("walk", r ? 0 : 0.6);
      for (const k of ["jump", "patrol", "roll", "tailchase", "dance", "hunt", "splat", "zoom"]) set(k, 0);
    } else if (m === "tired") {
      set("lie", 3);
      set("loaf", 3);
      set("splat", r ? 0 : 1.6);
      set("sleep", 1.4);
      set("yawn", 1.2);
      for (const k of ["jump", "patrol", "roll", "tailchase", "dance"]) set(k, 0);
      set("walk", r ? 0 : 1.2);
    } else if (m === "happy") {
      set("jump", r ? 0 : 3);
      set("zoom", r ? 0 : 2.4);
      set("pawplay", 1.8);
      set("dance", r ? 0 : 2.4);
      set("roll", r ? 0 : 1.4);
      set("tailchase", r ? 0 : 1.3);
      set("belly", 1.4);
      set("play", playable ? 5 : 0);
      set("ride", playable ? 1.6 : 0);
      set("sleep", 0.1);
    }
    const part = this.dayPart();
    if (part === "night") {
      // late at night: mostly asleep, ideally curled up with the bunny
      set("sleep", 12);
      set("doze", 3);
      set("hugnap", playable ? 7 : 0);
      set("walk", r ? 0 : 0.4);
      for (const k of ["jump", "patrol", "roll", "tailchase", "dance", "hunt", "splat", "zoom", "bow", "perch"]) set(k, 0);
    } else if (part === "evening") {
      set("sleep", 2.5);
      set("doze", 2);
      set("hugnap", playable ? 2 : 0);
      set("loaf", 2);
    } else if (part === "morning") {
      set("stretch", 3);
      set("yawn", 2);
      set("groom", 2.5);
      set("facewash", 2);
    }
    const choice = this.pick(opts);
    if (this.startTrick(choice)) return;
    if (choice === "perch" && this.startPerch()) return;
    if (choice === "decor") {
      if (!this.startDecorVisit()) this.setAct("sit", { dur: 2 });
      return;
    }
    if (choice === "skywatch") {
      this.setAct("skywatch", { dur: 8 + this.rng() * 5, n: 0 });
      return;
    }
    const rand = (a: number, b: number) => a + this.rng() * (b - a);
    switch (choice) {
      case "sit":
        this.setAct("sit", { dur: rand(1.5, 3.6) });
        break;
      case "lie":
        this.setAct("lie", { dur: rand(3, 7) });
        break;
      case "loaf":
        this.setAct("loaf", { dur: rand(4, 9) });
        break;
      case "groom":
        this.setAct("groom", { dur: rand(3, 6), then: "sparkle" });
        break;
      case "tilt":
        if (this.rng() < 0.5) this.face(-c.facing);
        this.setAct("tilt", { dur: rand(1.6, 3) });
        break;
      case "look":
        this.setAct("look", { dur: rand(3.4, 6) });
        break;
      case "doze":
        this.setAct("doze", { dur: rand(5, 9), then: this.rng() < 0.35 ? "sleepnow" : "" });
        break;
      case "zoom":
        this.startZoom();
        break;
      case "chasefall":
        this.startChaseFall();
        break;
      case "sniffwalk":
        this.startSniffWalk(2 + Math.floor(this.rng() * 2));
        break;
      case "pawplay":
        // bats at something only it can see
        if (this.rng() < 0.5) this.face(-c.facing);
        this.setAct("swat", { dur: rand(1.4, 2.4), then: "idle" });
        break;
      case "stretch":
        this.setAct("stretch", { dur: 3.4, then: this.rng() < 0.5 ? "groom" : "" });
        break;
      case "yawn":
        this.setAct("yawn", { dur: 2.2, then: this.rng() < 0.4 ? "sleepnow" : "" });
        break;
      case "scratch":
        this.setAct("scratch", { dur: rand(2.2, 3.4) });
        break;
      case "sneeze":
        this.setAct("sneeze", { dur: 1.5, then: "alert" });
        break;
      case "knead":
        this.setAct("knead", { dur: rand(4.5, 6.5), then: this.rng() < 0.6 ? "loaf" : "sleepnow" });
        break;
      case "belly":
        // sometimes the bunny climbs onto the warm tummy
        if (playable && this.rng() < 0.45) this.startWithPlush("bellyride");
        else this.setAct("belly", { dur: rand(3.5, 5) });
        break;
      case "hangpeek":
        this.startHangPeek();
        break;
      case "splat":
        this.startSplat();
        break;
      case "roll":
        this.startRoll();
        break;
      case "tailchase":
        this.startTailChase();
        break;
      case "dance":
        this.startDance();
        break;
      case "peek":
        this.startPeek();
        break;
      case "hunt":
        this.startHunt();
        break;
      case "ride":
        this.startPlay("ride", false);
        break;
      case "social":
        if (!this.socialise()) this.setAct("sit", { dur: rand(1.5, 3) });
        break;
      case "alert":
        if (this.rng() < 0.5) this.face(-c.facing);
        this.setAct("alert", { dur: rand(1.5, 3) });
        if (this.rng() < 0.4) this.puffAboveHead("quest", 1, { life: 1.4 });
        break;
      case "sleep":
        this.setAct("yawn", { dur: 2.2, then: "sleepnow" });
        break;
      case "walk": {
        // a stroll, an ordinary walk, a brisk walk or a trot
        const tx = this.randomFloorX(160);
        const gait = this.pick<number>([[0.65, 1], [1, 1.6], [1.4, 1], [2.1, 0.5]]);
        this.setAct("walk", { tx, speed: WALK * gait, then: this.rng() < 0.3 ? "alert" : "" });
        break;
      }
      case "jump": {
        // a little hop, an ordinary jump, a big leap, or two hops in a row
        const kind = this.pick<string>([["small", 1.2], ["mid", 1.4], ["big", 0.8], ["double", 0.6]]);
        const vz = kind === "small" ? rand(360, 460) : kind === "mid" ? rand(520, 680) : kind === "big" ? rand(760, 920) : rand(420, 520);
        this.startJump(rand(-160, 160) * (kind === "big" ? 1.3 : 1), vz, kind === "double" ? "again" : "");
        break;
      }
      case "play":
        this.startPlay("random", false);
        break;
      case "hugnap":
        this.startPlay("hug", false);
        break;
      case "lizardplay":
        if (!this.startLizardPlay(false)) this.setAct("sit", { dur: rand(1.2, 2.4) });
        break;
      case "patrol":
        this.startPatrol();
        break;
    }
  }

  private randomFloorX(minDist: number): number {
    const lo = 130;
    const hi = Math.max(lo + 10, this.w - 130);
    let x = lo + this.rng() * (hi - lo);
    for (let i = 0; i < 6 && Math.abs(x - this.cat.x) < minDist; i++) x = lo + this.rng() * (hi - lo);
    return x;
  }

  private startJump(vx: number, vz: number, then: string): void {
    if (vx !== 0) this.face(vx);
    this.setAct("jump", { dur: 9999, stage: 0, vx, vz, then });
  }

  private startPlay(plan: Plan, force: boolean): boolean {
    const p = this.plush;
    const c = this.cat;
    if (!p.present && force) {
      // it turns up out of nowhere; the cat goes for it once it has landed
      this.summonPlush(true);
      if (plan === "hug" || plan === "ride") this.playPlan = plan;
      return true;
    }
    if (!p.present || p.mode !== "free" || c.carrying || c.hugging || c.perch > 0 || this.lizard?.carried) return false;
    if (!force && !this.plushAvailable() && plan !== "fetch") return false;
    this.playPlan = plan;
    this.lastPlay = this.time;
    const dist = Math.abs(p.x - c.x);
    const dir = p.x > c.x ? 1 : -1;
    const fast = plan === "fetch" || plan === "greet" || plan === "rescue" || dist > 380;
    this.setAct("walk", { tx: p.x - dir * 74, speed: fast ? RUN : WALK * 1.3, then: fast ? "grabnow" : "stalk", track: true });
    return true;
  }

  /** Walk up to the bunny and stop `gap` rig units from it, then do `then`. */
  private approachPlush(then: string, gap: number): boolean {
    const p = this.plush;
    const c = this.cat;
    if (!this.plushAvailable() || Math.abs(p.rot) > 25 || c.perch > 0) return false;
    // stand on the side with room to spare
    let dir = p.x > c.x ? 1 : -1;
    if ((dir === 1 && p.x - gap * U < 60) || (dir === -1 && p.x + gap * U > this.w - 60)) dir = -dir;
    const tx = p.x - dir * gap * U;
    this.lastPlay = this.time;
    this.setAct("walk", { tx, speed: Math.abs(tx - c.x) > 360 ? RUN * 0.6 : WALK * 1.3, then, track: true, gap: gap * dir });
    return true;
  }

  /** Arrived next to the bunny: nuzzle it, groom it, pat it on the head, or sit snug beside it. */
  private startWithPlush(kind: string): void {
    const c = this.cat;
    const p = this.plush;
    if (!p.present || p.mode !== "free" || !p.resting || Math.abs(p.x - c.x) > 170) {
      this.think();
      return;
    }
    this.face(p.x - c.x);
    p.side = c.x > p.x ? 1 : -1;
    p.sneakX = null;
    this.zTimer = 0.6;
    switch (kind) {
      case "nuzzle": {
        const dur = 2.4 + this.rng() * 1.6;
        this.setAct("nuzzle", { dur });
        p.over = { anim: "snug", t: 0, dur };
        break;
      }
      case "lick": {
        const dur = 3 + this.rng() * 2;
        this.setAct("lick", { dur });
        p.over = { anim: "snug", t: 0, dur };
        break;
      }
      case "boop":
        this.setAct("boop", { dur: BOOP_CYCLE * 2, n: 0 });
        p.over = { anim: "boop", t: 0, dur: BOOP_CYCLE * 2 };
        break;
      case "tailtease": {
        // turn round and offer the tail
        const dur = 6 + this.rng() * 4;
        this.face(c.x - p.x);
        this.setAct("tailtease", { dur });
        p.over = { anim: "catch", t: 0, dur };
        break;
      }
      case "loafride": {
        // settle into a loaf; the bunny hops up onto the warm back
        this.setAct("loafride", { dur: 10 + this.rng() * 8, stage: 0 });
        const back = this.catToWorld(-8, 0).x;
        const vy = -560;
        const T = (2 * -vy) / G_PLUSH;
        this.plushHop((back - p.x) / T, 0.5, vy);
        break;
      }
      case "bellyride": {
        // roll onto the back; the bunny climbs onto the warm tummy
        this.setAct("bellyride", { dur: 9 + this.rng() * 6, stage: 0 });
        const tum = this.catToWorld(0, -40).x;
        const vy = -520;
        const T = (2 * -vy) / G_PLUSH;
        this.plushHop((tum - p.x) / T, 0.45, vy);
        break;
      }
      case "highfive":
        this.setAct("highfive", { dur: 1.9 });
        p.over = { anim: "highfive", t: 0, dur: 1.9 };
        break;
      case "pillow": {
        // the bunny lies down flat (head away from the cat) and becomes a pillow
        const dur = 9 + this.rng() * 9;
        p.rot = -90 * p.side;
        p.over = { anim: "sleep", t: 0, dur };
        this.setAct("pillow", { dur });
        break;
      }
      default: {
        const dur = 6 + this.rng() * 7;
        this.setAct("sitwith", { dur, stage: Math.floor(this.rng() * 3) });
        p.over = { anim: "lean", t: 0, dur };
      }
    }
  }

  /** Something nice to do together, picked at random (false when the bunny is not around / not reachable). */
  private socialise(): boolean {
    const sleepy = this.mood === "sleepy" || this.mood === "tired";
    const kind = this.pick<string>([
      ["nuzzle", 1.3],
      ["lick", 1],
      ["boop", 1.2],
      ["sitwith", 1.1],
      ["highfive", 1.2],
      ["pillow", sleepy ? 2.5 : 0.7],
      ["tailtease", sleepy ? 0.4 : 1.1],
      ["loafride", sleepy ? 1.8 : 0.9],
      ["bellyride", sleepy ? 0.6 : 1.1],
    ]);
    const gap = { nuzzle: 92, lick: 64, boop: BOOP_GAP, highfive: 110, pillow: 60, tailtease: 140, loafride: 100, bellyride: 90 }[kind] ?? 96;
    return this.approachPlush(kind, gap);
  }

  /** Small stand-alone tricks shared by idling and clicking. */
  private startTrick(kind: string): boolean {
    const rand = (a: number, b: number) => a + this.rng() * (b - a);
    switch (kind) {
      case "beg":
        this.setAct("beg", { dur: rand(2.4, 3.6) });
        return true;
      case "bow":
        this.setAct("bow", { dur: 1.7 });
        return true;
      case "wave":
        if (this.time - this.cursorSeen < 2) this.face(this.cursor.x - this.cat.x);
        this.setAct("wave", { dur: rand(2, 2.8) });
        return true;
      case "meow":
        this.zTimer = 0.3;
        this.setAct("meow", { dur: 2.24 * (1 + Math.floor(this.rng() * 2)) });
        return true;
      case "facewash":
        this.setAct("facewash", { dur: rand(3, 4.6), then: this.rng() < 0.3 ? "sparkle" : "" });
        return true;
      case "hiccup":
        this.setAct("hiccup", { dur: 1.3 * (3 + Math.floor(this.rng() * 3)), n: 0 });
        return true;
      case "butterfly": {
        const c = this.cat;
        const hd = c.pose.head;
        const id = this.nextId;
        this.spawn("butterfly", this.catToWorld(hd[0] + 260, hd[1] - 200), { vx: 0, vy: 0, life: 9, size: 0.7 });
        this.setAct("butterfly", { dur: 6.2, n: id, stage: 0 });
        return true;
      }
    }
    return false;
  }

  /* ------------------------------------------------- up on a window */
  /** Walk under the window in front and jump up onto its top edge. */
  private startPerch(): boolean {
    const l = this.ledge;
    const c = this.cat;
    if (!l || c.carrying || c.hugging || c.perch > 0 || this.restrictFlag) return false;
    const lo = l.x0 + 60;
    const hi = l.x1 - 60;
    const landX = clamp(clamp(c.x, lo, hi) + (this.rng() - 0.5) * Math.min(200, hi - lo), lo, hi);
    const dir = landX >= c.x ? 1 : -1;
    const take = clamp(landX - dir * 110, 40, this.w - 40);
    this.perchLedge = { ...l };
    this.perchLandX = landX;
    this.setAct("walk", { tx: take, speed: Math.abs(take - c.x) > 400 ? RUN * 0.6 : WALK * 1.5, then: "perchjump" });
    return true;
  }

  private perchJump(): void {
    const c = this.cat;
    const l = this.perchLedge;
    if (!l || c.carrying || c.hugging) {
      this.perchLedge = null;
      this.think();
      return;
    }
    const h = this.floorY - l.y;
    const landX = clamp(this.perchLandX, l.x0 + 60, l.x1 - 60);
    const over = 50;
    const vz = Math.sqrt(2 * G_CAT * (h + over));
    const T = vz / G_CAT + Math.sqrt((2 * over) / G_CAT);
    c.perch = h;
    this.startJump((landX - c.x) / T, vz, "perched");
  }

  /** What to do up on the window: lounge about, stroll along it, peer down, nap... and eventually hop down. */
  private perchThink(): void {
    const c = this.cat;
    const l = this.perchLedge;
    if (!l) {
      this.leaveLedge();
      return;
    }
    const up = this.time - this.perchSince;
    const sleepy = this.mood === "sleepy" || this.mood === "tired" || this.dayPart() === "night";
    const cursorLive = this.time - this.cursorSeen < 1.5 && Math.abs(this.cursor.x - c.x) < 400;
    const choice = this.pick<string>([
      ["sit", 1.5],
      ["loaf", 2],
      ["lie", 1.2],
      ["groom", 1],
      ["lookdown", 1.6],
      ["stroll", l.x1 - l.x0 > 320 ? 1.4 : 0],
      ["yawn", 0.5],
      ["sleep", sleepy ? 2.5 : 0.3],
      ["wave", cursorLive ? 0.8 : 0.1],
      ["skywatch", this.weather ? (this.skyPending ? 40 : 2) : 0],
      ["down", up > 30 ? 0.6 + (up - 30) / 20 : 0.05],
    ]);
    const rand = (a: number, b: number) => a + this.rng() * (b - a);
    switch (choice) {
      case "loaf":
        this.setAct("loaf", { dur: rand(5, 10) });
        break;
      case "lie":
        this.setAct("lie", { dur: rand(4, 8) });
        break;
      case "groom":
        this.setAct("groom", { dur: rand(3, 5) });
        break;
      case "lookdown":
        this.setAct("lookdown", { dur: rand(2.5, 4.5) });
        break;
      case "stroll": {
        const tx = rand(l.x0 + 50, l.x1 - 50);
        this.setAct("walk", { tx, speed: WALK * 0.8 });
        break;
      }
      case "yawn":
        this.setAct("yawn", { dur: 2.2 });
        break;
      case "sleep":
        this.setAct("yawn", { dur: 2.2, then: "sleepnow" });
        break;
      case "wave":
        this.startTrick("wave");
        break;
      case "skywatch":
        this.skyPending = false;
        this.setAct("skywatch", { dur: rand(8, 12), n: 0 });
        break;
      case "down":
        // a good look first, then down it goes
        this.setAct("lookdown", { dur: 1.2, then: "jumpdown" });
        break;
      default:
        this.setAct("sit", { dur: rand(2, 4) });
    }
  }

  private jumpDown(then = ""): void {
    const c = this.cat;
    const l = this.perchLedge;
    // off the nearer end of the window
    const dir: 1 | -1 = l ? (c.x - l.x0 < l.x1 - c.x ? -1 : 1) : c.facing;
    this.perchLedge = null;
    c.perch = 0;
    this.startJump(dir * 170, 420, then);
  }

  /** The window went away under it: a startled drop to the floor. */
  private leaveLedge(): void {
    const c = this.cat;
    this.perchLedge = null;
    if (c.perch <= 0) return;
    c.perch = 0;
    if (c.held) return;
    this.puffAboveHead("excl", 1, { life: 0.8 });
    c.airborne = true;
    c.vz = 0;
    c.vx = 0;
    this.setAct("jump", { dur: 9999, stage: 1, then: "fall" });
  }

  /* --------------------------------------------- waiting for the user */
  private canSettle(): boolean {
    const c = this.cat;
    if (c.held || c.airborne || c.surface !== "floor" || c.perch > 0 || c.carrying || c.hugging || this.restrictFlag) return false;
    return ["sit", "lie", "loaf", "groom", "look", "tilt", "doze", "alert", "sleep", "stretch", "yawn", "scratch", "sniff", "purr", "happy", "facewash"].includes(c.act.k) || (c.act.k === "walk" && !c.act.track && !c.act.then);
  }

  /** Nobody about: go and lie down in the middle of the screen and wait. */
  private startWait(): void {
    const c = this.cat;
    this.waiting = true;
    this.waitSince = this.time;
    if (c.act.k === "sleep") return;
    const tx = this.w / 2 + (this.rng() - 0.5) * 80;
    if (Math.abs(tx - c.x) < 40) this.setAct("loaf", { dur: 10 + this.rng() * 6 });
    else this.setAct("walk", { tx, speed: WALK, then: "waitspot" });
  }

  private waitThink(): void {
    const waited = this.time - this.waitSince;
    const rand = (a: number, b: number) => a + this.rng() * (b - a);
    const choice = this.pick<string>([
      ["loaf", 3],
      ["lie", 1.2],
      ["look", 1],
      ["yawn", 0.8],
      ["groom", 0.5],
      ["sleep", waited > 60 ? 4 : 0.3],
    ]);
    if (choice === "sleep") this.setAct("yawn", { dur: 2.2, then: "sleepnow" });
    else if (choice === "look") this.setAct("look", { dur: rand(3.4, 6) });
    else if (choice === "yawn") this.setAct("yawn", { dur: 2.2 });
    else if (choice === "groom") this.setAct("groom", { dur: rand(3, 5) });
    else if (choice === "lie") this.setAct("lie", { dur: rand(5, 9) });
    else this.setAct("loaf", { dur: rand(8, 14) });
  }

  /** You are back! */
  private endWait(): void {
    const c = this.cat;
    this.waiting = false;
    if (c.held || c.airborne || c.carrying || c.hugging) return;
    if (!["sit", "lie", "loaf", "look", "doze", "sleep", "yawn", "groom", "walk"].includes(c.act.k)) return;
    if (this.cursor.x > -5000) this.face(this.cursor.x - c.x);
    this.puffAboveHead("excl", 1, { life: 0.8 });
    this.setAct("alert", { dur: 0.8, then: "happy" });
  }

  /* ------------------------------------------------ you are typing */
  private updateTyping(dt: number): void {
    this.typeRate *= Math.exp(-dt / 2);
    if (this.restrictFlag) return;
    const fast = this.typeRate > 2.5;
    if (fast) {
      if (this.typingSince < 0) this.typingSince = this.time;
      this.lastTyping = this.time;
    } else if (this.time - this.lastTyping > 4) this.typingSince = -1;
    this.typingMoments(fast);
    if (!fast || this.typingSince < 0 || this.time - this.typingSince < 3 || this.time - this.lastTypeSession < 150) return;
    const c = this.cat;
    const k = c.act.k;
    if (k === "typewatch" || k === "typehelp" || k === "sleep") return;
    if (!this.canSettle() && !(c.perch > 0 && !c.airborne && ["sit", "loaf", "lie", "look", "groom"].includes(k))) return;
    this.lastTypeSession = this.time;
    this.typeSessionEnd = this.time + 40;
    // come and sit near where you are working (the pointer is usually close by)
    const near = this.cursor.x > -5000 ? clamp(this.cursor.x, 120, this.w - 120) : c.x;
    if (c.perch > 0 || Math.abs(near - c.x) < 220) {
      this.setAct("typewatch", { dur: 3 + this.rng() * 3 });
      return;
    }
    const tx = near + (c.x < near ? -150 : 150);
    this.setAct("walk", { tx, speed: WALK * 1.6, then: "typewatch" });
  }

  /** Long typing sessions get a reaction: a cheer after a long stretch, or at night a yawn and a nap beside you. */
  private typingMoments(fast: boolean): void {
    if (!fast || this.typingSince < 0 || this.restrictFlag) return;
    const c = this.cat;
    const k = c.act.k;
    if (c.held || c.airborne || c.carrying || c.hugging || c.surface !== "floor" || k === "sleep" || k === "melt" || k === "glitch") return;
    if (!this.plain || this.clones.length > 0) return;
    const dur = this.time - this.typingSince;
    if (dur > 45 && this.time - this.lastCheer > 400) {
      // a long run of typing: cheering you on
      this.lastCheer = this.time;
      this.cursorLook();
      if (c.perch > 0) this.setAct("happy", { dur: 2.4 });
      else this.setAct("dance", { dur: 3.2 });
      this.hearts(3);
      this.puffAboveHead("spark", 4, { life: 0.9, vy: -30 });
      const p = this.plush;
      if (p.present && p.mode === "free" && p.resting && !p.over) p.over = { anim: "wiggle", t: 0, dur: 3 };
    } else if (this.dayPart() === "night" && dur > 25 && this.time - this.lastNightNap > 600 && ["typewatch", "typehelp", "sit", "loaf", "lie", "look"].includes(k)) {
      // late at night: it yawns, and drops off beside you
      this.lastNightNap = this.time;
      this.setAct("yawn", { dur: 2.2, then: "sleepnow" });
    }
  }

  /** On the hour it announces the time: a meow and a few notes. */
  private chime(): void {
    const c = this.cat;
    if (this.restrictFlag || c.held || c.airborne || c.carrying || c.hugging || c.surface !== "floor") return;
    if (!this.plain || this.clones.length > 0 || ["sleep", "melt", "glitch"].includes(c.act.k)) return;
    this.setAct("meow", { dur: 2.24 });
    this.puffAboveHead("note", 3, { life: 1.6, sw: 12 });
  }

  /* ---------------------------------------------------------- surprises */
  /** The world clock (s), for things drawn straight from it. */
  get now(): number {
    return this.time;
  }

  /** Is this a good moment for a surprise that needs the cat on the floor with nothing else going on? */
  private eggReady(): boolean {
    const c = this.cat;
    return (
      !c.held &&
      !c.airborne &&
      c.surface === "floor" &&
      c.perch <= 0 &&
      !c.hugging &&
      this.plain &&
      this.sizeT <= 0 &&
      this.clones.length === 0 &&
      !this.fx &&
      !this.gift &&
      c.act.k !== "sleep" &&
      c.act.k !== "melt" &&
      c.act.k !== "glitch" &&
      c.act.k !== "void" &&
      c.act.k !== "hangpeek" &&
      !this.voidMode &&
      !this.ambient
    );
  }

  /** A surprise, right now (any of them, or the one asked for). False when the moment is wrong. */
  egg(kind?: EggKind): boolean {
    if (!this.eggReady()) return false;
    this.waiting = false;
    if (this.cat.carrying) this.dropPlush(0.4);
    const k =
      kind ??
      this.pick<EggKind>([
        ["swarm", 2],
        ["rain", 1.5],
        ["melt", 1.8],
        ["giant", 1.4],
        ["tiny", 1.4],
        ["glitch", 1.6],
        ["parade", 1.6],
        ["bunnies", this.plush.present ? 1.3 : 0],
        ["void", 1.5],
        ["flexbunny", this.plush.present ? 1.2 : 0],
        ["chase", this.plush.present ? 1.4 : 0],
        ["fireworks", 1.5],
        ["meteor", 1.4],
        ["disco", 1.4],
        ["aquarium", 1.5],
        ["garden", 1.5],
        ["gift", this.plushAvailable() ? 1.4 : 0],
        ["thunder", 1.2],
        ["heartrain", 1.2],
        ["choir", 1.1],
        ["bubbles", 1.2],
        ["butterflies", 1.2],
        ["fireflies", 1.2],
        ["snowfall", 1.2],
        // a Christmas tree comes back (with the Santa hats) when it has been put away
        ["xmas", this.hasXmas() ? 0 : 3],
        ["raretank", 2],
        ["static", 1.2],
      ]);
    switch (k) {
      case "swarm":
        this.startSwarm("edges");
        break;
      case "rain":
        this.startSwarm("rain");
        break;
      case "bunnies":
        this.startSwarm("bunnies");
        break;
      case "parade":
        this.startParade();
        break;
      case "void":
        this.startVoid();
        break;
      case "flexbunny":
        this.flexBunny();
        break;
      case "chase":
        this.startChase();
        break;
      case "fireworks":
      case "meteor":
      case "disco":
        this.startFx(k);
        break;
      case "aquarium":
        this.startAquarium();
        break;
      case "garden":
        this.startGarden();
        break;
      case "gift":
        if (!this.startGift()) this.startGarden();
        break;
      case "melt":
        this.setAct("melt", { dur: 4, stage: 0 });
        this.puffAboveHead("sweat", 1, { life: 1 });
        break;
      case "giant":
        this.startGiant();
        break;
      case "tiny":
        this.startTiny();
        break;
      case "glitch":
        this.setAct("glitch", { dur: 1.1 });
        break;
      case "thunder":
      case "heartrain":
      case "choir":
      case "bubbles":
      case "butterflies":
        this.startAmbient(k);
        break;
      case "fireflies":
        this.weather = { kind: "firefly", until: this.time + 22 };
        this.setAct("skywatch", { dur: 12, n: 0 });
        break;
      case "snowfall":
        this.weather = { kind: "snow", until: this.time + 26 };
        this.setAct("skywatch", { dur: 12, n: 0 });
        break;
      case "xmas":
        this.startXmas();
        break;
      case "raretank":
        this.startRareTank();
        break;
      case "static":
        this.startFx("static");
        break;
      case "lizardcandy":
        if (!this.startLizardCandy()) return false;
        break;
    }
    return true;
  }

  /** Wrapped candy appears; the lizard grows, gulps it (wrapper and all), then shrinks back. */
  startLizardCandy(): boolean {
    this.ensureLizard();
    const L = this.lizard;
    const c = this.cat;
    if (!L) return false;
    if (c.carrying) this.dropPlush(0.3);
    if (L.carried) this.dropLizardCarry(0.2);
    if (L.riding) this.dropLizardRide();
    if (c.hugging) this.releaseHug();
    L.held = false;
    L.resting = true;
    L.eating = false;
    L.vx = L.vy = L.vrot = 0;
    L.rot = 0;
    L.walkTo = null;
    L.y = this.floorY;
    L.x = clamp(L.x, 200, this.w - 200);
    // float a readable wrapped candy at giant-mouth height (mouth ≈ (42,-12) × Stage 1.7×scale)
    const big = 2.35;
    const S = 1.7 * big;
    const mouthX = L.x + L.flip * 42 * S;
    const mouthY = L.y - 12 * S;
    this.candy = {
      x: clamp(mouthX, 80, this.w - 80),
      // CandyArt draws its body ~18 above its origin
      y: mouthY + 18,
    };
    this.candyEgg = { t: 0, stage: 0, lx: L.x, ly: L.y, scale0: L.scale };
    this.face(this.candy.x - c.x);
    this.setAct("alert", { dur: 8 });
    this.puffAboveHead("excl", 1, { life: 0.9 });
    return true;
  }

  private updateCandyEgg(dt: number): void {
    const eg = this.candyEgg;
    const L = this.lizard;
    if (!eg || !L) {
      this.candyEgg = null;
      this.candy = null;
      return;
    }
    eg.t += dt;
    const c = this.cat;
    this.face((this.candy?.x ?? L.x) - c.x);
    if (eg.stage === 0) {
      // candy hangs in the air a beat — already at giant-mouth height
      if (eg.t > 1.0) {
        eg.stage = 1;
        eg.t = 0;
      }
      return;
    }
    if (eg.stage === 1) {
      // lizard swells in place until its mouth meets the candy
      const k = Math.min(1, eg.t / 0.9);
      L.scale = eg.scale0 + (2.35 - eg.scale0) * k;
      L.x = eg.lx;
      L.y = eg.ly;
      L.resting = true;
      L.moving = 0.2;
      if (this.candy) L.flip = (this.candy.x >= L.x ? 1 : -1) as 1 | -1;
      if (k >= 1) {
        eg.stage = 2;
        eg.t = 0;
        L.eating = true;
      }
      return;
    }
    if (eg.stage === 2) {
      // jaws open — candy (wrapper and all) disappears into the mouth
      L.eating = true;
      L.moving = 0.45;
      if (this.candy && eg.t > 0.4) {
        this.poof(this.candy.x, this.candy.y - 8);
        this.candy = null;
      }
      if (eg.t > 1.05) {
        eg.stage = 3;
        eg.t = 0;
        L.eating = false;
      }
      return;
    }
    // shrink back
    const k = Math.min(1, eg.t / 0.75);
    L.scale = 2.35 + (eg.scale0 - 2.35) * k;
    L.eating = false;
    if (k >= 1) {
      L.scale = eg.scale0;
      L.resting = true;
      L.moving = 0;
      L.y = this.floorY;
      this.candyEgg = null;
      this.candy = null;
      this.lizardQuest(1.4);
      this.setAct("tilt", { dur: 1.8 });
      this.hearts(1);
    }
  }

  /** Start a background surprise: the cat reacts, and the effect runs for its own length of time. */
  private startAmbient(k: AmbientKind): void {
    const dur: Record<AmbientKind, number> = { thunder: 9, heartrain: 8, choir: 9, bubbles: 10, butterflies: 12 };
    const marks: number[] = [];
    // lightning strikes at random moments
    if (k === "thunder") marks.push(0.8 + this.rng() * 1.2, 3.1 + this.rng() * 1.5, 5 + this.rng() * 0.6, 7 + this.rng() * 1.2);
    this.ambient = { k, t: 0, dur: dur[k], next: 0, marks };
    switch (k) {
      case "thunder":
        this.setAct("alert", { dur: dur[k] });
        break;
      case "heartrain":
        this.setAct("happy", { dur: dur[k] });
        break;
      case "choir":
        this.setAct("meow", { dur: dur[k] });
        break;
      case "bubbles":
        this.setAct("tilt", { dur: dur[k] });
        break;
      case "butterflies":
        this.setAct("skywatch", { dur: dur[k], n: 0 });
        break;
    }
  }

  /** Runs the background surprise: spawns its bits and flashes the lightning. */
  private updateAmbient(dt: number): void {
    this.flash = this.flash > 0.01 ? this.flash * Math.exp(-dt * 4) : 0;
    const a = this.ambient;
    if (!a) return;
    a.t += dt;
    const c = this.cat;
    while (a.marks.length && a.t >= a.marks[0]) {
      a.marks.shift();
      if (a.k === "thunder") {
        this.flash = 1;
        this.shake = Math.max(this.shake, 2.5);
        if (!c.held && c.surface === "floor") this.setAct("startle", { dur: 1.2 });
      }
    }
    if (a.t >= a.dur) {
      this.ambient = null;
      return;
    }
    a.next -= dt;
    if (a.next > 0) return;
    const every: Record<AmbientKind, number> = { thunder: 0.04, heartrain: 0.16, choir: 0.6, bubbles: 0.22, butterflies: 0.7 };
    a.next = every[a.k] * (0.6 + this.rng() * 0.8);
    switch (a.k) {
      case "thunder": {
        const vy = 520 + this.rng() * 160;
        for (let i = 0; i < 2; i++) this.spawn("drop", { x: this.rng() * this.w, y: -10 }, { vx: -80, vy, life: (this.floorY + 20) / vy, size: 0.8 });
        break;
      }
      case "heartrain": {
        const vy = 80 + this.rng() * 40;
        this.spawn("heart", { x: this.rng() * this.w, y: -20 }, { vx: (this.rng() - 0.5) * 30, vy, sw: 10, life: (this.floorY + 40) / vy, size: 0.9 + this.rng() * 0.4 });
        break;
      }
      case "choir": {
        const hd = c.pose.head;
        this.spawn("note", this.catToWorld(hd[0] + 20, hd[1] - 70), { vx: (this.rng() - 0.5) * 30, vy: -36, life: 1.8, size: 0.9 });
        if (this.plushAvailable()) this.spawn("note", { x: this.plush.x + 10, y: this.plush.y - 110 }, { vx: (this.rng() - 0.5) * 30, vy: -36, life: 1.8, size: 0.9 });
        break;
      }
      case "bubbles": {
        const x = clamp(c.x + (this.rng() - 0.5) * 700, 10, this.w - 10);
        this.spawn("bubble", { x, y: this.floorY - 6 }, { vx: (this.rng() - 0.5) * 16, vy: -60 - this.rng() * 50, sw: 10, life: 3.4, size: 0.7 + this.rng() * 0.6 });
        break;
      }
      case "butterflies": {
        const fromLeft = this.rng() < 0.5;
        this.spawn("butterfly", { x: fromLeft ? -10 : this.w + 10, y: this.floorY - 90 - this.rng() * 280 }, { vx: (fromLeft ? 1 : -1) * (40 + this.rng() * 40), vy: (this.rng() - 0.5) * 10, sw: 24, life: 16, size: 0.7 });
        break;
      }
      default:
        break;
    }
  }

  /**
   * Cats everywhere: on the floor, the ceiling and both walls (the right way up for wherever they are), floating
   * about in the middle, or ("rain") tumbling down from the top of the screen. They go as suddenly as they came.
   */
  private startSwarm(mode: "edges" | "rain" | "bunnies"): void {
    const anims: CatAnim[] = ["sit", "loaf", "lie", "groom", "alert", "tilt", "beg", "wave", "meow", "dance", "facewash", "purr", "yawn", "happy", "alert", "belly", "scratch", "hiccup", "bow", "knead", "stretch"];
    const panims: PlushAnim[] = ["sit", "hop", "dance", "wiggle", "stretch", "look", "wash"];
    const falls = mode !== "edges";
    const n = mode === "rain" ? 14 + Math.floor(this.rng() * 8) : mode === "bunnies" ? 11 + Math.floor(this.rng() * 6) : 20 + Math.floor(this.rng() * 10);
    for (let i = 0; i < n; i++) {
      const born = this.time + (falls ? this.rng() * 1.3 : i * 0.06 + this.rng() * 0.05);
      const cl: Clone = {
        id: this.nextId++,
        x: 0,
        y: 0,
        rot: 0,
        scale: 0.42 + this.rng() * 0.45,
        facing: this.rng() < 0.5 ? -1 : 1,
        anim: anims[Math.floor(this.rng() * anims.length)],
        phase: this.rng() * 5,
        born,
        die: born + (falls ? 8 + this.rng() * 3 : 6 + this.rng() * 3 + i * 0.05),
        vy: 0,
        spin: 0,
        falling: false,
        settle: false,
        drift: 0,
        vx: 0,
        bunny: mode === "bunnies",
        panim: panims[Math.floor(this.rng() * panims.length)],
      };
      if (falls) {
        cl.x = 30 + this.rng() * Math.max(10, this.w - 60);
        cl.y = -60 - this.rng() * 500;
        cl.rot = this.rng() * 360;
        cl.spin = (this.rng() - 0.5) * 520;
        cl.falling = true;
        cl.scale = 0.5 + this.rng() * 0.4;
      } else {
        const where = this.pick<string>([["floor", 0.9], ["ceiling", 0.8], ["left", 0.8], ["right", 0.8], ["float", 0.6]]);
        if (where === "floor") {
          cl.x = 40 + this.rng() * Math.max(10, this.w - 80);
          cl.y = this.floorY;
        } else if (where === "ceiling") {
          cl.x = 40 + this.rng() * Math.max(10, this.w - 80);
          cl.y = 4;
          cl.rot = 180;
        } else if (where === "left") {
          cl.x = 4;
          cl.y = 90 + this.rng() * Math.max(10, this.h - 180);
          cl.rot = 90;
        } else if (where === "right") {
          cl.x = this.w - 4;
          cl.y = 90 + this.rng() * Math.max(10, this.h - 180);
          cl.rot = -90;
        } else {
          cl.x = 80 + this.rng() * Math.max(10, this.w - 160);
          cl.y = 160 + this.rng() * Math.max(10, this.h - 360);
          cl.rot = this.rng() * 360;
          cl.drift = (this.rng() - 0.5) * 50;
        }
      }
      this.clones.push(cl);
    }
    if (falls) this.setAct("skywatch", { dur: 5, n: 0 });
    else {
      this.setAct("alert", { dur: 1.6 });
      this.puffAboveHead("excl", 1, { life: 0.9 });
    }
  }

  /** A mother cat marches across the bottom of the screen with her kittens behind her. */
  private startParade(): void {
    const dir = this.rng() < 0.5 ? 1 : -1;
    const speed = 150;
    const n = 6 + Math.floor(this.rng() * 4);
    const cross = (this.w + 240) / speed;
    for (let i = 0; i < n; i++) {
      const born = this.time + 0.6 + i * (i === 0 ? 0 : 0.5 + this.rng() * 0.2);
      this.clones.push({
        id: this.nextId++,
        x: dir > 0 ? -90 : this.w + 90,
        y: this.floorY,
        rot: 0,
        scale: i === 0 ? 0.95 : 0.4 + this.rng() * 0.12,
        facing: dir > 0 ? 1 : -1,
        anim: "walk",
        phase: this.rng() * 3,
        born,
        die: born + cross + 0.3,
        vy: 0,
        spin: 0,
        falling: false,
        settle: false,
        drift: 0,
        vx: dir * speed,
        bunny: false,
        panim: "sit",
      });
    }
    this.face(dir);
    this.setAct("alert", { dur: 2.4 });
    this.puffAboveHead("quest", 1, { life: 1.2 });
  }

  /** The whole screen goes black; only two red eyes look about until the user clicks. */
  private startVoid(): void {
    this.voidMode = true;
    this.setAct("void", { dur: 1e9 });
  }

  private mkClone(o: Partial<Clone>): Clone {
    return {
      id: this.nextId++,
      x: 0,
      y: this.floorY,
      rot: 0,
      scale: 1,
      facing: 1,
      anim: "sit",
      phase: this.rng() * 4,
      born: this.time,
      die: this.time + 6,
      vy: 0,
      spin: 0,
      falling: false,
      settle: false,
      drift: 0,
      vx: 0,
      bunny: false,
      panim: "sit",
      ...o,
    };
  }

  /** A bunch of cats (kittens, or cats the usual size) bolts across the floor with a huge bunny thundering after them. */
  private startChase(): void {
    const dir = this.rng() < 0.5 ? 1 : -1;
    const kittens = this.rng() < 0.5;
    const n = kittens ? 8 + Math.floor(this.rng() * 5) : 4 + Math.floor(this.rng() * 3);
    const sp = 340;
    const cross = (this.w + 360) / sp;
    for (let i = 0; i < n; i++) {
      const born = this.time + 0.5 + i * (kittens ? 0.15 : 0.32) + this.rng() * 0.08;
      this.clones.push(
        this.mkClone({
          x: dir > 0 ? -80 - this.rng() * 30 : this.w + 80 + this.rng() * 30,
          scale: kittens ? 0.42 + this.rng() * 0.14 : 0.95 + this.rng() * 0.1,
          facing: dir > 0 ? 1 : -1,
          anim: "run",
          born,
          die: born + cross + 0.5,
          vx: dir * (sp + (this.rng() - 0.5) * 60),
          phase: this.rng() * 3,
        }),
      );
    }
    // the chaser: a giant bunny, now and then a very muscular one
    const born = this.time + 0.5 + n * (kittens ? 0.15 : 0.32) + 0.8;
    this.clones.push(
      this.mkClone({
        x: dir > 0 ? -300 : this.w + 300,
        scale: 2.7,
        facing: dir > 0 ? 1 : -1,
        born,
        die: born + (this.w + 700) / 400 + 0.5,
        vx: dir * 400,
        bunny: true,
        panim: "hop",
        muscle: this.rng() < 0.5,
      }),
    );
    this.face(dir);
    this.setAct("alert", { dur: 2.6 });
    this.puffAboveHead("excl", 1, { life: 0.9 });
    this.shake = Math.max(this.shake, 3);
  }

  /** Fireworks, shooting stars or a disco, with the cat enjoying the show. Every one picks its own style. */
  private startFx(k: Fx["k"]): void {
    this.fxBursts = [];
    // each show sticks to one kind of burst, or two, picked at random
    const kinds = k === "fireworks" ? 7 : k === "meteor" ? 6 : 0;
    const styles: number[] = [];
    if (kinds) {
      styles.push(Math.floor(this.rng() * kinds));
      if (this.rng() < 0.45) {
        const b = (styles[0] + 1 + Math.floor(this.rng() * (kinds - 1))) % kinds;
        styles.push(b);
      }
    }
    this.fx = { k, t: 0, dur: k === "static" ? 5 : k === "disco" ? 9 : k === "fireworks" ? 9 : 8, next: 0.3, theme: Math.floor(this.rng() * 4), styles, finale: false };
    if (k === "static") {
      this.setAct("startle", { dur: 1.4 });
      this.shake = 16;
      this.puffAboveHead("excl", 1, { life: 0.7 });
    } else if (k === "disco") {
      const n = 9 + Math.floor(this.rng() * 4);
      const anims: CatAnim[] = ["dance", "dance", "happy", "wave", "bow"];
      for (let i = 0; i < n; i++) {
        const born = this.time + 0.3 + i * 0.12;
        const bunny = i % 3 === 2;
        this.clones.push(
          this.mkClone({
            x: 50 + ((i + 0.5) / n) * (this.w - 100) + (this.rng() - 0.5) * 30,
            scale: 0.5 + this.rng() * 0.3,
            facing: this.rng() < 0.5 ? -1 : 1,
            anim: anims[Math.floor(this.rng() * anims.length)],
            born,
            die: this.time + this.fx.dur - 0.3 + this.rng() * 0.5,
            bunny,
            panim: "dance",
          }),
        );
      }
      this.startDance();
      this.setAct("dance", { dur: this.fx.dur });
      if (this.plush.over?.anim === "dance") this.plush.over.dur = this.fx.dur;
    } else {
      this.face(this.rng() < 0.5 ? -1 : 1);
      this.setAct("skywatch", { dur: this.fx.dur + 1.2, n: 0 });
    }
  }

  /** One firework burst: ring, heart, star, willow, spiral, double ring or flower, in the given colours. */
  private burst(x: number, y: number, style: number, cols: FwC[]): void {
    const col = (i: number) => cols[i % cols.length];
    const dot = (c: FwC) => `fd${c}` as FwKind;
    const plus = (c: FwC) => `fw${c}` as FwKind;
    const sp = 130 + this.rng() * 50;
    const put = (kind: ParticleKind, vx: number, vy: number, g: number, life: number, size = 1.1) => this.spawn(kind, { x, y }, { vx, vy, g, life, size });
    switch (style) {
      case 0: {
        // ring (and a smaller ring of sparks inside)
        const n = 18 + Math.floor(this.rng() * 6);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          put(i % 2 ? plus(col(0)) : dot(col(1)), Math.cos(a) * sp, Math.sin(a) * sp, 120, 1.3 + this.rng() * 0.3);
          if (i % 2 === 0) put(dot(col(1)), Math.cos(a + 0.2) * sp * 0.5, Math.sin(a + 0.2) * sp * 0.5, 90, 1.1, 0.9);
        }
        break;
      }
      case 1: {
        // a heart drawn in the sky
        const n = 30;
        const s = (sp / 17) * 1.15;
        for (let i = 0; i < n; i++) {
          const t = (i / n) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          put(i % 3 === 0 ? (`fh${col(0)}` as FwKind) : dot(col(i)), hx * s, hy * s, 18, 1.6, i % 3 === 0 ? 1.1 : 1);
        }
        put("heart", 0, 0, 0, 1.4, 1.5);
        break;
      }
      case 2: {
        // a five-pointed star
        const pts: [number, number][] = [];
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 === 0 ? 1 : 0.42;
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        const per = 5;
        for (let i = 0; i < 10; i++) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[(i + 1) % 10];
          for (let j = 0; j < per; j++) {
            const f = j / per;
            put(j === 0 && i % 2 === 0 ? (`fs${col(0)}` as FwKind) : dot(col(1)), (ax + (bx - ax) * f) * sp * 1.1, (ay + (by - ay) * f) * sp * 1.1, 14, 1.6);
          }
        }
        break;
      }
      case 3: {
        // a willow: slow golden threads that droop
        const n = 36;
        for (let i = 0; i < n; i++) {
          const a = this.rng() * Math.PI * 2;
          const v = 50 + this.rng() * 110;
          put(dot(col(i)), Math.cos(a) * v, Math.sin(a) * v * 0.8 - 20, 190, 2 + this.rng() * 0.5, 0.9);
        }
        break;
      }
      case 4: {
        // a spiral of changing colours
        const n = 34;
        for (let i = 0; i < n; i++) {
          const a = i * 0.46;
          const v = 25 + i * 4.6;
          put(i % 4 === 0 ? plus(col(i)) : dot(col(i)), Math.cos(a) * v, Math.sin(a) * v, 20, 1.5, 1);
        }
        break;
      }
      case 5: {
        // two rings, one slow and one fast, in two colours, the outer one made of little hearts
        for (const [r, c, n, h] of [[0.5, col(0), 12, false], [1.1, col(1), 18, true]] as [number, FwC, number, boolean][]) {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + (h ? 0.15 : 0);
            put(h ? (`fh${c}` as FwKind) : dot(c), Math.cos(a) * sp * r, Math.sin(a) * sp * r, 70, 1.4);
          }
        }
        break;
      }
      default: {
        // a flower: six petals
        const n = 42;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const r = Math.abs(Math.cos(3 * (a / 2))) * 1.15 + 0.12;
          put(i % 7 === 0 ? ("petal" as ParticleKind) : dot(col(i % 2)), Math.cos(a) * sp * r, Math.sin(a) * sp * r, 26, 1.6);
        }
        put(plus(col(2)), 0, 0, 0, 1.2, 1.2);
      }
    }
    this.shake = Math.max(this.shake, 1.5);
  }

  /** One shooting star: the style decides the head, the tail and the colours. */
  private meteor(style: number, cols: FwC[]): void {
    const dir = this.rng() < 0.5 ? 1 : -1;
    const speed = 520 + this.rng() * 200;
    const slope = 0.35 + this.rng() * 0.35;
    const vx = dir * speed;
    const vy = speed * slope;
    const x = dir > 0 ? this.w * (0.02 + this.rng() * 0.5) : this.w * (0.48 + this.rng() * 0.5);
    const y = this.h * (0.02 + this.rng() * 0.26);
    const col = (i: number) => cols[i % cols.length];
    const tail = (n: number, kindOf: (i: number) => ParticleKind, size0: number, life0: number, gap = 0.032, ox = 0, oy = 0) => {
      for (let i = 0; i < n; i++) {
        const back = i * gap;
        this.spawn(kindOf(i), { x: x + ox - vx * back, y: y + oy - vy * back }, { vx, vy, life: Math.max(0.25, life0 - i * (life0 / (n + 2))), size: Math.max(0.5, size0 - i * (size0 / (n + 1))) });
      }
    };
    switch (style) {
      case 0:
        // plain white comet
        tail(9, () => "spark", 1.7, 1.3);
        break;
      case 1:
        // a heart with a pink tail
        tail(10, (i) => (i === 0 ? ("heart" as ParticleKind) : (`fd${col(i)}` as FwKind)), 1.5, 1.4, 0.04);
        break;
      case 2:
        // a rainbow streak
        tail(12, (i) => `fd${(["R", "O", "Y", "G", "C", "B", "P"] as FwC[])[i % 7]}` as FwKind, 1.3, 1.5, 0.034);
        break;
      case 3:
        // a golden star with twinkling dust
        tail(8, (i) => (i === 0 ? (`fs${col(0)}` as FwKind) : (`fd${col(i)}` as FwKind)), 1.5, 1.4, 0.04);
        break;
      case 4:
        // a fireball: a fat orange head and a long red tail
        tail(14, (i) => (i < 2 ? (`fw${col(0)}` as FwKind) : (`fd${i % 2 ? "R" : "O"}` as FwKind)), 2.2, 1.6, 0.03);
        break;
      default:
        // a shower: several thin ones side by side
        for (let j = 0; j < 5; j++) {
          const o = (j - 2) * 70;
          tail(6, () => (`fd${col(j)}` as FwKind), 1, 1.0, 0.03, o * (dir > 0 ? 1 : -1) * 0.4, -o * 0.9);
        }
    }
  }

  private updateFx(dt: number): void {
    const f = this.fx;
    if (!f) return;
    f.t += dt;
    f.next -= dt;
    if (f.k === "fireworks") {
      // each show has its own style and palette
      const styles = f.styles;
      const pals: FwC[][] = [["R", "P", "W"], ["Y", "O", "W"], ["R", "G", "B", "Y", "P", "C", "O"], ["B", "C", "W", "G"]];
      const launch = (x: number, delay: number) => {
        const y = this.h * (0.12 + this.rng() * 0.3);
        this.spawn("spark", { x, y: this.floorY }, { vx: 0, vy: -(this.floorY - y) / 0.55, life: 0.55, size: 0.8 });
        const pal = pals[f.theme].slice().sort(() => this.rng() - 0.5);
        this.fxBursts.push({ at: f.t + 0.55 + delay, x, y, style: styles[Math.floor(this.rng() * styles.length)], cols: pal });
      };
      if (f.next <= 0 && f.t < f.dur - 2.4) {
        f.next = 0.5 + this.rng() * 0.8;
        launch(this.w * (0.08 + this.rng() * 0.84), 0);
      }
      if (!f.finale && f.t >= f.dur - 2.4) {
        // the finale: a volley
        f.finale = true;
        for (let i = 0; i < 4; i++) launch(this.w * (0.12 + (i / 3) * 0.76 + (this.rng() - 0.5) * 0.06), i * 0.18);
      }
      this.fxBursts = this.fxBursts.filter((b) => {
        if (f.t < b.at) return true;
        this.burst(b.x, b.y, b.style, b.cols);
        return false;
      });
    } else if (f.k === "meteor") {
      const styles = f.styles;
      const pals: FwC[][] = [["W", "C", "B"], ["R", "P", "W"], ["Y", "O", "R"], ["Y", "O", "W"]];
      if (f.next <= 0 && f.t < f.dur - 1.4) {
        f.next = 0.35 + this.rng() * 0.8;
        this.meteor(styles[Math.floor(this.rng() * styles.length)], pals[f.theme]);
      }
    } else if (f.k === "static") {
      this.shake = Math.max(this.shake, 8);
    } else if (f.k === "disco") {
      // confetti
      if (f.next <= 0 && f.t < f.dur - 1) {
        f.next = 0.1 + this.rng() * 0.1;
        const kinds: ParticleKind[] = ["petal", "spark", "heart", "note", "firefly", "fdR", "fdY", "fdC", "fdP", "fdG"];
        this.spawn(kinds[Math.floor(this.rng() * kinds.length)], { x: this.rng() * this.w, y: -10 }, { vx: (this.rng() - 0.5) * 40, vy: 90 + this.rng() * 80, sw: 18, life: 4, size: 0.9 });
      }
    }
    if (f.t >= f.dur) {
      this.fx = null;
      this.fxBursts = [];
      const c = this.cat;
      if (!c.held && !c.airborne && c.surface === "floor" && c.perch <= 0 && f.k !== "disco" && f.k !== "static") this.hearts(2);
    }
  }

  /* -------------------------------------------------------------- decor */
  /** Is there a Merry Christmas scene up (everyone puts on a Santa hat)? */
  hasXmas(): boolean {
    return this.decor.some((d) => d.kind === "xmas" && !d.carried && this.time >= d.born);
  }

  /** Has the user put one of these in the background? */
  hasDecor(kind: DecorKind): boolean {
    return this.decor.some((d) => d.kind === kind && !d.temp);
  }

  /** Add something to the background; temporary ones (`temp`) go away after `life` seconds. */
  addDecor(kind: DecorKind, o: { x?: number; v?: number; temp?: boolean; life?: number; delay?: number } = {}): Decor {
    const v = o.v ?? Math.floor(this.rng() * 1000);
    const { w, h } = decorSize(kind, v);
    const lo = w / 2 + 10;
    const hi = Math.max(lo, this.w - w / 2 - 10);
    const born = this.time + (o.delay ?? 0);
    const d: Decor = {
      id: this.nextId++,
      kind,
      x: clamp(o.x ?? lo + this.rng() * (hi - lo), lo, hi),
      y: this.floorY,
      v,
      w,
      h,
      temp: !!o.temp,
      born,
      die: o.temp ? born + (o.life ?? 30) : Infinity,
      carried: false,
    };
    this.decor.push(d);
    if (!d.temp) this.onDecorChange?.();
    return d;
  }

  removeDecor(id: number): void {
    const d = this.decor.find((x) => x.id === id);
    if (!d) return;
    this.decor = this.decor.filter((x) => x.id !== id);
    if (this.gift === d) this.gift = null;
    if (!d.temp) this.onDecorChange?.();
  }

  /** The menu's switch: put one in, or take them all out again. Turning Merry Christmas back on always picks a fresh scene. */
  toggleDecor(kind: DecorKind): void {
    if (this.hasDecor(kind)) {
      for (const d of this.decor.filter((x) => x.kind === kind && !x.temp)) this.removeDecor(d.id);
      if (kind === "xmas" && this.weather?.kind === "snow") this.weather = null;
    } else {
      // somewhere away from the cat
      let x = this.rng() * this.w;
      for (let i = 0; i < 6 && Math.abs(x - this.cat.x) < 260; i++) x = this.rng() * this.w;
      const v = kind === "xmas" ? xmasVariant(this.rng) : undefined;
      this.addDecor(kind, { x, v });
      // Merry Christmas always brings a little snowfall with the hats
      if (kind === "xmas") this.weather = { kind: "snow", until: this.time + 45 + this.rng() * 40 };
    }
  }

  /** Pick a fresh Merry Christmas scene (hats stay on). Used when the user wants another look without turning it off. */
  rerollXmas(): void {
    const old = this.decor.find((d) => d.kind === "xmas" && !d.temp);
    const x = old?.x ?? this.w * (0.55 + this.rng() * 0.3);
    if (old) this.removeDecor(old.id);
    this.addDecor("xmas", { x, v: xmasVariant(this.rng) });
    this.weather = { kind: "snow", until: this.time + 40 + this.rng() * 35 };
  }

  /** Dragging a piece of decor along the floor. */
  moveDecor(id: number, x: number): void {
    const d = this.decor.find((q) => q.id === id);
    if (!d) return;
    d.x = clamp(x, d.w / 2 + 4, Math.max(d.w / 2 + 4, this.w - d.w / 2 - 4));
  }

  /** Let go of a dragged piece: remember where it is. */
  dropDecor(id: number): void {
    const d = this.decor.find((q) => q.id === id);
    if (d && !d.temp) this.onDecorChange?.();
    // the cat wanders over to have a look at what moved
    if (d && !this.restrictFlag && this.canSettle() && Math.abs(d.x - this.cat.x) > 120 && this.rng() < 0.7) this.startDecorVisit(d);
  }

  /** What to save: the permanent decor, its place as a fraction of the screen width. */
  exportDecor(): { kind: DecorKind; x: number; v: number }[] {
    return this.decor.filter((d) => !d.temp).map((d) => ({ kind: d.kind, x: d.x / Math.max(1, this.w), v: d.v }));
  }

  importDecor(list: { kind: DecorKind; x: number; v: number }[]): void {
    this.decor = this.decor.filter((d) => d.temp);
    for (const e of list) {
      // old saves kept Christmas as a tree with an "xmas" shape — turn those into the Merry Christmas scene
      let kind = e.kind;
      let v = e.v;
      if (kind === "tree" && (e as { shape?: string }).shape === "xmas") {
        kind = "xmas";
        v = xmasVariant(this.rng);
      }
      if (!["tank", "bed", "tree", "tower", "garden", "xmas", "blanket"].includes(kind)) continue;
      this.addDecor(kind, { x: e.x * this.w, v });
    }
  }

  /** Is this point on a piece of decor (for dragging, and for clicks to reach the desktop around it)? */
  decorAt(x: number, y: number): Decor | null {
    for (let i = this.decor.length - 1; i >= 0; i--) {
      const d = this.decor[i];
      if (d.carried || this.time < d.born) continue;
      for (const s of decorShapes(d)) {
        const sx = d.x + s.x;
        const sy = d.y + s.y;
        if (s.round) {
          const nx = (x - (sx + s.w / 2)) / (s.w / 2);
          const ny = (y - (sy + s.h / 2)) / (s.h / 2);
          if (nx * nx + ny * ny <= 1) return d;
        } else if (x >= sx && x <= sx + s.w && y >= sy && y <= sy + s.h) return d;
      }
    }
    return null;
  }

  /** The cat tower's top platform. */
  private towerLedge(d: Decor): Ledge {
    const sp = towerSpec(d.v);
    return { id: TOWER_LEDGE + d.id, x0: d.x + sp.cx - sp.hw, x1: d.x + sp.cx + sp.hw, y: this.floorY - sp.top };
  }

  private startTowerPerch(d: Decor): boolean {
    const c = this.cat;
    if (c.carrying || c.hugging || c.perch > 0 || this.restrictFlag) return false;
    this.perchLedge = this.towerLedge(d);
    this.perchLandX = d.x + towerSpec(d.v).cx + (this.rng() - 0.5) * 16;
    const dir = d.x >= c.x ? 1 : -1;
    const take = clamp(d.x - dir * 120, 40, this.w - 40);
    this.face(dir);
    this.setAct("walk", { tx: take, speed: Math.abs(take - c.x) > 400 ? RUN * 0.6 : WALK * 1.5, then: "perchjump" });
    return true;
  }

  /** Walk over to something in the background and do what a cat does there. */
  private startDecorVisit(target?: Decor): boolean {
    const c = this.cat;
    if (c.held || c.airborne || c.surface !== "floor" || c.perch > 0 || c.carrying || c.hugging || this.restrictFlag) return false;
    const list = this.decor.filter((d) => !d.carried && d.kind !== "flower" && this.time >= d.born);
    if (list.length === 0) return false;
    const sleepy = this.mood === "sleepy" || this.mood === "tired" || this.dayPart() === "night";
    const weight = (d: Decor): number => {
      switch (d.kind) {
        case "tank":
        case "garden":
          return 2;
        case "tower":
          return 2.2;
        case "bed":
          return sleepy ? 6 : 1.2;
        case "tree":
        case "xmas":
          return sleepy ? 5 : 1.2;
        case "blanket":
          return 0;
        default:
          return 0;
      }
    };
    const d = target ?? this.pick<Decor>(list.map((x) => [x, weight(x)] as [Decor, number]));
    this.decorVisitId = d.id;
    if (d.kind === "tower") return this.startTowerPerch(d);
    let tx = d.x;
    if (d.kind === "tank") tx = d.x + (c.x < d.x ? -1 : 1) * (d.w / 2 + 55);
    else if (d.kind === "tree" || d.kind === "xmas") tx = d.x + (this.rng() - 0.5) * 70;
    else if (d.kind === "garden") tx = d.x + (this.rng() - 0.5) * d.w * 0.6;
    tx = clamp(tx, 40, this.w - 40);
    this.face(tx - c.x);
    this.setAct("walk", { tx, speed: Math.abs(tx - c.x) > 500 ? RUN * 0.6 : WALK * 1.5, then: "decorarrive" });
    return true;
  }

  /** It got there: watch the fish, curl up in the bed, doze under the tree, sniff the flowers. */
  private decorArrive(): void {
    const c = this.cat;
    const d = this.decor.find((x) => x.id === this.decorVisitId);
    this.decorVisitId = -1;
    if (!d || c.surface !== "floor" || c.perch > 0 || this.restrictFlag || Math.abs(d.x - c.x) > d.w / 2 + 140) {
      this.think();
      return;
    }
    const rand = (a: number, b: number) => a + this.rng() * (b - a);
    switch (d.kind) {
      case "tank":
        this.face(d.x - c.x);
        this.setAct("sit", { dur: rand(5, 10), then: "tankswat" });
        break;
      case "bed":
        this.inBed = d.id;
        this.bedX0 = d.x - d.w / 2 + 12;
        this.bedX1 = d.x + d.w / 2 - 12;
        this.setAct("yawn", { dur: 2.2, then: "bednap" });
        break;
      case "tree":
      case "xmas":
        this.setAct("yawn", { dur: 2.2, then: this.rng() < 0.6 ? "sleepnow" : "loaf" });
        break;
      case "garden":
        this.setAct("sniff", { dur: 3.4, then: "gardendone" });
        break;
      default:
        this.think();
    }
  }

  /** Flowers or a tank appearing is a surprise: a field of flowers sprouts all along the floor and petals blow about. */
  private startGarden(): void {
    // a different field every time: how long it is, how thick, and which kinds and colours grow in it
    const span = (0.3 + this.rng() * 0.7) * (this.w - 80);
    const x0 = 40 + this.rng() * (this.w - 80 - span);
    const n = Math.max(6, Math.round((span / 70) * (0.6 + this.rng() * 1.2)));
    const kinds = Array.from({ length: 1 + Math.floor(this.rng() * 5) }, () => Math.floor(this.rng() * 14));
    const cols = this.rng() < 0.4 ? null : Array.from({ length: 1 + Math.floor(this.rng() * 4) }, () => Math.floor(this.rng() * 12));
    for (let i = 0; i < n; i++) {
      const shape = this.rng() < 0.25 ? Math.floor(this.rng() * 14) : kinds[Math.floor(this.rng() * kinds.length)];
      const col = cols && this.rng() < 0.85 ? cols[Math.floor(this.rng() * cols.length)] : Math.floor(this.rng() * 12);
      const v = shape * 12 + col + 168 * Math.floor(this.rng() * 6) + 2016 * Math.floor(this.rng() * 9);
      this.addDecor("flower", { x: x0 + ((i + this.rng() * 0.8) / n) * span, v, temp: true, life: 34 + this.rng() * 8, delay: i * 0.08 + this.rng() * 0.15 });
    }
    this.weather = { kind: "petal", until: this.time + 28 };
    this.face(this.rng() < 0.5 ? -1 : 1);
    this.setAct("sniff", { dur: 3.2, then: "happy" });
    this.puffAboveHead("heart", 2, { life: 1.4 });
  }

  /** A fish tank (any size, with its own fish) turns up, and the cat goes to watch the fish. */
  private startAquarium(): void {
    const c = this.cat;
    let x = this.rng() * this.w;
    for (let i = 0; i < 8 && Math.abs(x - c.x) < 320; i++) x = this.rng() * this.w;
    const d = this.addDecor("tank", { x, temp: true, life: 36 });
    this.poof(d.x, this.floorY - d.h / 2);
    if (!this.startDecorVisit(d)) this.setAct("alert", { dur: 1.6 });
  }

  /** A fish tank with something rare in it (octopus, mermaid, blowfish, seahorse or jellyfish) turns up for a while. */
  private startRareTank(): void {
    const c = this.cat;
    let x = this.rng() * this.w;
    for (let i = 0; i < 8 && Math.abs(x - c.x) < 320; i++) x = this.rng() * this.w;
    const species = RARE_SPECIES[Math.floor(this.rng() * RARE_SPECIES.length)];
    // the biggest tank size (v % 3 === 2) that happens to hold that creature
    const start = Math.floor(this.rng() * 2000);
    let v = 2;
    for (let i = 0; i < 4000; i++) {
      const cand = 2 + 3 * (start + i);
      if (tankSetup(cand).fish.some((f) => f.species === species)) {
        v = cand;
        break;
      }
    }
    const d = this.addDecor("tank", { x, v, temp: true, life: 60 });
    this.poof(d.x, this.floorY - d.h / 2);
    if (!this.startDecorVisit(d)) this.setAct("alert", { dur: 1.6 });
  }

  /** A Merry Christmas scene appears (if there is none yet): hats on, a little snow, and the cat goes to look. */
  private startXmas(): void {
    const c = this.cat;
    if (this.hasXmas()) {
      this.setAct("alert", { dur: 1.2 });
      return;
    }
    let x = this.rng() * this.w;
    for (let i = 0; i < 8 && Math.abs(x - c.x) < 320; i++) x = this.rng() * this.w;
    const d = this.addDecor("xmas", { x, v: xmasVariant(this.rng) });
    this.weather = { kind: "snow", until: this.time + 50 + this.rng() * 40 };
    this.poof(d.x, this.floorY - d.h / 2);
    if (!this.startDecorVisit(d)) this.setAct("alert", { dur: 1.6 });
  }

  /** The cat picks a flower and carries it over to the bunny. */
  private startGift(fromGarden = false): boolean {
    const c = this.cat;
    if (!this.plushAvailable() || c.held || c.airborne || c.surface !== "floor" || c.perch > 0 || this.restrictFlag) return false;
    if (fromGarden) {
      this.giftPick();
      return true;
    }
    const gardens = this.decor.filter((d) => d.kind === "garden" && !d.carried);
    const fx = gardens.length ? clamp(gardens[0].x + (this.rng() - 0.5) * gardens[0].w * 0.6, 40, this.w - 40) : this.randomFloorX(200);
    this.face(fx - c.x);
    this.setAct("walk", { tx: fx, speed: WALK * 1.8, then: "giftpick" });
    return true;
  }

  private giftPick(): void {
    const c = this.cat;
    const f = this.addDecor("flower", { x: c.x, v: Math.floor(this.rng() * 20000), temp: true, life: 70 });
    f.carried = true;
    this.gift = f;
    this.giftSince = this.time;
    this.setAct("sniff", { dur: 1.1, then: "giftgo" });
  }

  private giftGo(): void {
    const c = this.cat;
    const p = this.plush;
    if (!this.gift || !this.plushAvailable()) {
      this.dropGift();
      this.think();
      return;
    }
    const dir = p.x >= c.x ? 1 : -1;
    const tx = clamp(p.x - dir * 82, 40, this.w - 40);
    this.face(dir);
    this.setAct("walk", { tx, speed: WALK * 1.7, then: "giftgive" });
  }

  private dropGift(): void {
    const g = this.gift;
    if (!g) return;
    g.carried = false;
    g.x = clamp(this.cat.x + this.cat.facing * 30, 40, this.w - 40);
    g.y = this.floorY;
    g.die = this.time + 8;
    this.gift = null;
  }

  private giftGive(): void {
    const c = this.cat;
    const p = this.plush;
    const g = this.gift;
    if (!g || !p.present) {
      this.dropGift();
      this.think();
      return;
    }
    // laid down in front of the bunny
    const side = c.x < p.x ? -1 : 1;
    g.carried = false;
    g.x = p.x + side * 40;
    g.y = this.floorY;
    g.die = this.time + 40;
    this.gift = null;
    this.face(p.x - c.x);
    this.setAct("happy", { dur: 2.6 });
    this.hearts(4);
    for (let i = 0; i < 4; i++) this.spawn("heart", { x: p.x + (this.rng() - 0.5) * 40, y: p.y - 90 }, { vx: (this.rng() - 0.5) * 30, vy: -50 - this.rng() * 30, life: 1.4 + this.rng() * 0.5, size: 0.9 });
    if (p.mode === "free" && p.resting && !p.over) p.over = { anim: "wiggle", t: 0, dur: 2.6 };
  }

  private updateDecor(dt: number): void {
    const c = this.cat;
    if (this.decor.length) {
      this.decor = this.decor.filter((d) => this.time < d.die + 0.7);
      for (const d of this.decor) if (!d.carried) d.y = this.floorY;
    }
    // curled up in a bed: what sticks out past its walls is hidden, as if tucked in behind them
    if (this.inBed >= 0) {
      const bd = this.decor.find((x) => x.id === this.inBed);
      const away = !bd || c.held || c.airborne || c.surface !== "floor" || c.perch > 0 || ["walk", "run", "jump", "perchjump"].includes(c.act.k) || Math.abs(c.x - bd.x) > bd.w * 0.5;
      if (away) this.inBed = -1;
      else {
        this.bedX0 = bd.x - bd.w / 2 + 12;
        this.bedX1 = bd.x + bd.w / 2 - 12;
      }
    }
    this.bedK = clamp(this.bedK + (this.inBed >= 0 ? 3 : -4) * dt, 0, 1);
    // bunny tucked under a little blanket
    if (this.inBlanket >= 0) {
      const bl = this.decor.find((x) => x.id === this.inBlanket);
      const p = this.plush;
      const away = !bl || !p.present || p.mode !== "free" || (!p.resting && p.over?.anim !== "sleep") || Math.abs(p.x - bl.x) > bl.w * 0.45;
      if (away) this.inBlanket = -1;
      else {
        this.blanketX0 = bl.x - bl.w / 2 + 10;
        this.blanketX1 = bl.x + bl.w / 2 - 10;
      }
    }
    this.blanketK = clamp(this.blanketK + (this.inBlanket >= 0 ? 3 : -4) * dt, 0, 1);
    const g = this.gift;
    if (g) {
      if (c.held || c.airborne || c.surface !== "floor" || this.time - this.giftSince > 45 || !this.decor.includes(g)) this.dropGift();
      else {
        // held in the mouth, following the head as it bobs and tilts
        const [hx, hy, hr] = c.pose.head;
        const a = (hr * Math.PI) / 180;
        // the drawn mouth sits low and central in the head ellipse (head-space (0, 27))
        const mx = 8;
        const my = 28;
        const m = this.catToWorld(hx + mx * Math.cos(a) - my * Math.sin(a), hy + mx * Math.sin(a) + my * Math.cos(a));
        g.x = m.x;
        g.y = m.y;
        g.dir = c.facing;
        g.tilt = hr;
      }
    }
    // up on a tower: it moves when the tower is dragged, and the cat comes down if it is taken away
    const pl = this.perchLedge;
    if (pl && pl.id >= TOWER_LEDGE) {
      const d = this.decor.find((x) => x.kind === "tower" && TOWER_LEDGE + x.id === pl.id);
      if (!d) this.leaveLedge();
      else {
        const nl = this.towerLedge(d);
        if (nl.x0 !== pl.x0 || nl.y !== pl.y) {
          const dx = nl.x0 - pl.x0;
          const h = this.floorY - nl.y;
          this.perchLedge = nl;
          if (c.perch > 0 && !c.airborne && !c.held) {
            c.x += dx;
            c.dx = c.x;
            c.z += h - c.perch;
            c.perch = h;
          }
        }
      }
    }
    // blossom and leaves drift off the trees, butterflies visit the gardens
    this.decorT -= dt;
    if (this.decorT <= 0) {
      this.decorT = 1.4 + this.rng() * 2;
      for (const d of this.decor) {
        if (d.carried || this.time < d.born) continue;
        if (d.kind === "tree") {
          // pink trees shed petals, red ones drop autumn leaves, gold ones a few; green ones now and then
          const sp = treeSpec(d.v);
          const rate = sp.shape === "pine" ? 0 : sp.pal === 3 ? 1 : sp.pal === 2 ? 0.8 : sp.pal === 4 ? 0.6 : 0.2;
          if (this.rng() < rate) {
            const crownY = d.y - d.h * (sp.shape === "wide" ? 0.62 : 0.7);
            this.spawn(sp.pal === 2 ? "petal" : "leaf", { x: d.x + (this.rng() - 0.5) * d.w * 0.7, y: crownY + (this.rng() - 0.2) * d.h * 0.2 }, { vx: (this.rng() - 0.5) * 20, vy: 22 + this.rng() * 14, sw: 14, life: 5, size: 0.8 });
          }
        } else if (d.kind === "garden" && this.rng() < 0.3 && !this.particles.some((q) => q.kind === "butterfly")) {
          this.spawn("butterfly", { x: d.x + (this.rng() - 0.5) * d.w * 0.6, y: d.y - 50 - this.rng() * 50 }, { vx: (this.rng() - 0.5) * 30, vy: -8, life: 8, size: 0.7, sw: 24 });
        }
      }
    }
  }

  /* -------------------------------------------------------------- lizard */
  /** Put the calm white lizard on the desk (always there in a real session). */
  ensureLizard(): void {
    if (this.lizard) return;
    // sit out in the open near the pets; same small size whether free or mouthed
    const x = clamp(this.w * (0.38 + this.rng() * 0.24), 120, this.w - 120);
    this.lizard = {
      x,
      y: this.floorY,
      rot: 0,
      flip: this.rng() < 0.5 ? 1 : -1,
      t: 0,
      scale: 0.52,
      vx: 0,
      vy: 0,
      vrot: 0,
      resting: true,
      held: false,
      carried: false,
      riding: false,
      eating: false,
      moving: 0,
      questT: 6 + this.rng() * 14,
      hitCool: 0,
      wanderT: 5 + this.rng() * 12,
      walkTo: null,
    };
  }

  /** Hit-box of the lizard (for grabbing and the Tauri click-through mask). */
  lizardBox(): { x0: number; y0: number; x1: number; y1: number } | null {
    const L = this.lizard;
    if (!L || L.carried || L.riding) return null;
    const s = 1.7 * L.scale;
    const hw = 55 * s;
    const hh = 28 * s;
    return { x0: L.x - hw, y0: L.y - hh * 1.6, x1: L.x + hw, y1: L.y + 6 };
  }

  grabLizard(px: number, py: number): void {
    const L = this.lizard;
    if (!L || L.held || L.carried || L.riding || this.candyEgg) return;
    L.held = true;
    L.resting = false;
    L.vx = L.vy = L.vrot = 0;
    L.rot = 0;
    L.walkTo = null;
    this.lizardSamples = [];
    this.moveLizard(px, py);
  }

  moveLizard(px: number, py: number): void {
    const L = this.lizard;
    if (!L?.held) return;
    L.x = px;
    L.y = py + 18;
    this.lizardSamples.push({ t: this.time, x: px, y: py });
    if (this.lizardSamples.length > 8) this.lizardSamples.shift();
  }

  releaseLizard(): void {
    const L = this.lizard;
    if (!L?.held) return;
    const v = this.velocity(this.lizardSamples);
    L.held = false;
    L.resting = false;
    // springy throws: higher launch speed than the bunny
    L.vx = clamp(v.x * 1.15, -2600, 2600);
    L.vy = clamp(v.y * 1.15, -2600, 2600);
    L.vrot = clamp(v.x * 0.55, -900, 900);
  }

  /** A calm "?" above the lizard's head (glyphs only, never words). */
  private lizardQuest(life = 1.5): void {
    const L = this.lizard;
    if (!L) return;
    this.spawn("quest", { x: L.x + 10 * L.flip, y: L.y - 78 * L.scale }, { vx: 4 * L.flip, vy: -28, life, size: 1.05 });
    L.questT = 8 + this.rng() * 16;
  }

  /** Calm on the floor and free for the cat to play with. */
  private lizardAvailable(): boolean {
    const L = this.lizard;
    const c = this.cat;
    return !!L && L.resting && !L.held && !L.carried && !L.riding && !this.candyEgg && !c.carrying && !c.hugging && !this.gift && this.plain;
  }

  /** One concrete play with the lizard (for AI picks and the eggs preview buttons). */
  static readonly LIZARD_PLAYS = ["carry", "sniff", "paw", "sitby", "nudge", "nuzzle", "lick"] as const;

  /** Walk over and pick the lizard up in the mouth, stroll a bit, then put it down. */
  startLizardCarry(force = false): boolean {
    return this.startLizardApproach("lizardgrab", force);
  }

  /** Play with the lizard. Pass `kind` to force one move; omit to pick at random. */
  startLizardPlay(force = false, kind?: (typeof World.LIZARD_PLAYS)[number]): boolean {
    if (!force && !this.lizardAvailable()) return false;
    const pick =
      kind ??
      this.pick<(typeof World.LIZARD_PLAYS)[number]>([
        ["carry", 1.0],
        ["sniff", 1.4],
        ["paw", 1.4],
        ["sitby", 1.3],
        ["nudge", 1.2],
        ["nuzzle", 1.7],
        ["lick", 1.6],
      ]);
    if (pick === "carry") return this.startLizardCarry(force);
    if (pick === "sniff") return this.startLizardApproach("lizardsniff", force);
    if (pick === "paw") return this.startLizardApproach("lizardpaw", force);
    if (pick === "sitby") return this.startLizardApproach("lizardsitby", force);
    if (pick === "nudge") return this.startLizardApproach("lizardnudge", force);
    if (pick === "nuzzle") return this.startLizardApproach("lizardnuzzle", force);
    return this.startLizardApproach("lizardlick", force);
  }

  /** How close the cat must stand so paw / face meet the lizard's back (lie-down reach). */
  private lizardStandGap(then: string): number {
    if (then === "lizardpaw" || then === "lizardnudge") return 78;
    if (then === "lizardnuzzle" || then === "lizardlick") return 70;
    if (then === "lizardsniff" || then === "lizardgrab") return 36;
    if (then === "lizardsitby") return 64;
    return 48;
  }

  /** Hearts near the lizard (or mouthed lizard), like playing with the bunny. */
  private lizardHearts(n = 1): void {
    const L = this.lizard;
    if (!L) {
      this.hearts(n);
      return;
    }
    for (let i = 0; i < n; i++) {
      this.spawn(
        "heart",
        { x: L.x + (this.rng() - 0.5) * 36, y: L.y - 36 * L.scale - 20 - this.rng() * 18 },
        { vx: (this.rng() - 0.5) * 40, vy: -46 - this.rng() * 36, life: 1.15 + this.rng() * 0.5, size: 0.75 + this.rng() * 0.45 },
      );
    }
  }

  private startLizardApproach(then: string, force: boolean): boolean {
    const L = this.lizard;
    const c = this.cat;
    if (!L || c.held || c.airborne || c.surface !== "floor" || c.perch > 0) return false;
    if (!force && !this.lizardAvailable()) return false;
    if (c.carrying) this.dropPlush(0.3);
    if (c.hugging) this.releaseHug();
    if (this.gift) this.dropGift();
    if (L.held) {
      L.held = false;
      this.lizardSamples = [];
    }
    if (L.carried) this.dropLizardCarry(0.2);
    L.resting = true;
    L.vx = L.vy = L.vrot = 0;
    L.rot = 0;
    L.walkTo = null;
    L.y = this.floorY;
    this.lastLizardPlay = this.time;
    this.lastPlay = this.time;
    const gap = this.lizardStandGap(then);
    const dir = L.x > c.x ? 1 : -1;
    const tx = clamp(L.x - dir * gap, 80, this.w - 80);
    // no track: that flag is for following the bunny
    this.setAct("walk", { tx, speed: Math.abs(tx - c.x) > 360 ? RUN : WALK * 1.25, then });
    return true;
  }

  /** Soft contact: bat or nudge the lizard's back. */
  private hitLizardContact(mode: "paw" | "nudge"): void {
    const L = this.lizard;
    const c = this.cat;
    if (!L || L.carried || L.held || L.riding) return;
    this.face(L.x - c.x);
    // stand so the extended paw meets the spine
    c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardpaw"), 40, this.w - 40);
    c.dx = c.x;
    if (mode === "paw") {
      L.resting = false;
      L.vx = c.facing * (200 + this.rng() * 160);
      L.vy = -130 - this.rng() * 80;
      L.vrot = c.facing * 140;
      L.walkTo = null;
      this.lizardQuest(1.2);
    } else {
      // gentler prod: scoot along the floor, flip around
      L.flip = (-L.flip) as 1 | -1;
      L.resting = false;
      L.vx = c.facing * (90 + this.rng() * 60);
      L.vy = -55;
      L.vrot = c.facing * 50;
      L.walkTo = clamp(L.x + c.facing * (50 + this.rng() * 40), 50, this.w - 50);
      this.spawn("excl", { x: L.x, y: L.y - 50 * L.scale }, { vy: -28, life: 0.7, size: 0.85 });
    }
  }

  dropLizardRide(): void {
    const L = this.lizard;
    const c = this.cat;
    if (!L?.riding) return;
    const m = this.catToWorld(-10, -40);
    L.riding = false;
    L.resting = false;
    L.x = clamp(m.x, 40, this.w - 40);
    L.y = Math.min(this.floorY, m.y);
    L.vx = c.facing * 40;
    L.vy = -80;
    L.vrot = 0;
    L.rot = 0;
  }

  /**
   * After picking the lizard up: one short stroll, a brief sit, then put it down.
   * (Not endless mouth-carry — just a little while.)
   */
  private continueLizardCarry(n = 0): void {
    const L = this.lizard;
    if (!L?.carried) {
      this.think();
      return;
    }
    if (n <= 0) {
      this.setAct("walk", { tx: this.randomFloorX(220), speed: CARRY, then: "lizardcarrydone", n: 1 });
      return;
    }
    if (n === 1 && this.rng() < 0.45) {
      // sometimes sit with it a moment before letting go
      this.setAct("carrysit", { dur: 1.2 + this.rng() * 1.4, then: "lizarddrop", n: 2 });
      return;
    }
    this.dropLizardCarry(0.4);
    this.lizardQuest(1.2);
    this.lizardHearts(1);
    this.setAct("sit", { dur: 1.2 + this.rng() * 1 });
  }

  /** Snap the lizard into the mouth and hang it like the mouthed bunny. */
  private pickUpLizard(): void {
    const L = this.lizard;
    const c = this.cat;
    if (!L || c.carrying || c.hugging) return;
    if (this.gift) this.dropGift();
    L.held = false;
    L.carried = true;
    L.resting = false;
    L.vx = L.vy = L.vrot = 0;
    L.walkTo = null;
    this.attachLizardMouth();
    this.spawn("excl", this.catToWorld(c.pose.head[0], -150), { vy: -30, life: 0.7 });
    this.zTimer = 0.35;
    this.lizardHearts(2);
    this.updateAnimName();
  }

  /** World position of the drawn mouth (same head-local spot the flower uses). */
  private mouthWorld(): { x: number; y: number; hr: number } {
    const c = this.cat;
    const [hx, hy, hr] = c.pose.head;
    const a = (hr * Math.PI) / 180;
    const mx = 10;
    const my = 30;
    const m = this.catToWorld(hx + mx * Math.cos(a) - my * Math.sin(a), hy + mx * Math.sin(a) + my * Math.cos(a));
    return { x: m.x, y: m.y, hr };
  }

  /** Keep the lizard held sideways in the mouth while the cat walks. */
  private attachLizardMouth(): void {
    const L = this.lizard;
    const c = this.cat;
    if (!L?.carried) return;
    const m = this.mouthWorld();
    // stay horizontal: body sticks out ahead of the jaw, a tiny bob with the head
    L.x = m.x + c.facing * 18;
    L.y = m.y + 4 + Math.sin(c.animT * 5) * 1.5;
    L.flip = c.facing;
    L.rot = Math.sin(c.animT * 5) * 4;
    L.vx = L.vy = L.vrot = 0;
    L.moving = 0.08;
    L.resting = false;
  }

  /** Let the mouthed lizard go with a soft toss. */
  dropLizardCarry(speed = 0.45): void {
    const L = this.lizard;
    const c = this.cat;
    if (!L?.carried) return;
    const m = this.mouthWorld();
    L.carried = false;
    L.held = false;
    L.resting = false;
    L.x = clamp(m.x + c.facing * 20, 40, this.w - 40);
    L.y = Math.min(this.floorY, m.y + 10);
    L.rot = c.facing * 40;
    L.vx = c.facing * 90 * speed;
    L.vy = -160 * speed;
    L.vrot = c.facing * 80;
    L.flip = c.facing;
    L.walkTo = null;
    this.updateAnimName();
  }

  private updateLizard(dt: number): void {
    // always keep the white lizard on the desk — quiet mode does not hide it
    if (!this.lizard) {
      this.ensureLizard();
      return;
    }
    const L = this.lizard;
    const c = this.cat;
    const p = this.plush;
    L.t += dt;
    L.hitCool = Math.max(0, L.hitCool - dt);
    L.questT -= dt;

    if (L.carried) {
      // drop if the cat can't keep holding it
      if (c.held || c.airborne || c.surface !== "floor" || c.carrying || c.hugging) {
        this.dropLizardCarry(0.55);
        return;
      }
      this.attachLizardMouth();
      // affection while mouth-carrying — same heart cadence as bunny cuddles
      this.zTimer -= dt;
      if (this.zTimer <= 0) {
        this.zTimer = 0.85 + this.rng() * 0.55;
        this.lizardHearts(1);
      }
      return;
    }

    if (L.riding) {
      // ride play removed — clear any leftover state
      this.dropLizardRide();
      return;
    }

    if (this.candyEgg) {
      this.updateCandyEgg(dt);
      return;
    }

    if (L.held) {
      L.moving = 0.4;
      L.rot = 0;
      return;
    }

    if (!L.resting) {
      L.vy += G_PLUSH * 0.92 * dt;
      L.x += L.vx * dt;
      L.y += L.vy * dt;
      L.rot += L.vrot * dt;
      L.moving = Math.min(1, Math.hypot(L.vx, L.vy) / 400);
      const margin = 40;
      // very bouncy off the walls and the floor
      if (L.x < margin || L.x > this.w - margin) {
        const side = L.x < margin ? 1 : -1;
        L.x = side > 0 ? margin : this.w - margin;
        L.vx = -L.vx * 0.92;
        L.vrot += -side * Math.min(800, Math.abs(L.vx) * 0.35);
        L.flip = (L.vx >= 0 ? 1 : -1) as 1 | -1;
      }
      if (L.y < 80) {
        L.y = 80;
        L.vy = Math.abs(L.vy) * 0.7;
      }
      if (L.y >= this.floorY) {
        L.y = this.floorY;
        if (Math.abs(L.vy) > 180) {
          L.vy = -L.vy * 0.88;
          L.vx *= 0.92;
          L.vrot *= 0.75;
        } else {
          L.vy = 0;
          L.vx *= 1 - Math.min(1, 5 * dt);
          L.vrot *= 1 - Math.min(1, 7 * dt);
          if (Math.abs(L.vx) < 18 && Math.abs(L.vrot) < 40) {
            L.vx = 0;
            L.vrot = 0;
            L.resting = true;
            L.rot = 0;
            L.moving = 0;
            // after a throw (or a bounce) settles: a puzzled "?"
            this.lizardQuest(1.6);
          }
        }
      }
      // flung into a pet: glyphs only (no words) — cat arches its back, bunny shows an anger vein;
      // the lizard itself also puts up a "?"
      if (L.hitCool <= 0 && Math.hypot(L.vx, L.vy) > 280) {
        if (!c.held && c.surface === "floor" && Math.hypot(L.x - c.x, L.y - (c.y - c.z)) < 70 + 30 * L.scale) {
          L.hitCool = 1.4;
          L.vx *= -0.55;
          this.lizardQuest(1.3);
          this.puffAboveHead("excl", 1, { life: 0.9 });
          if (this.canSettle() || ["sit", "lie", "loaf", "look", "alert", "tilt", "sleep", "yawn", "purr"].includes(c.act.k)) {
            this.setAct("startle", { dur: 0.9 });
          }
        } else if (p.present && p.mode === "free" && Math.hypot(L.x - p.x, L.y - p.y) < 55 + 25 * L.scale) {
          L.hitCool = 1.4;
          L.vx *= -0.55;
          this.lizardQuest(1.3);
          this.spawn("anger", { x: p.x + 8, y: p.y - 95 * U }, { vx: 10, vy: -36, life: 1.5, size: 1.1 });
          if (p.resting && !p.over) p.over = { anim: "look", t: 0, dur: 1.6 };
        }
      }
      return;
    }

    // calm on the floor: now and then a "?" of its own, and a short wander
    L.moving = L.walkTo !== null ? 0.55 : Math.max(0, L.moving - dt * 3);
    if (L.questT <= 0) this.lizardQuest(1.5);
    if (L.walkTo !== null) {
      const d = L.walkTo - L.x;
      if (Math.abs(d) < 3) {
        L.walkTo = null;
        L.wanderT = 10 + this.rng() * 22;
        L.moving = 0;
      } else {
        const step = Math.sign(d) * Math.min(Math.abs(d), 28 * dt);
        L.x += step;
        L.flip = (step >= 0 ? 1 : -1) as 1 | -1;
        L.rot = 0;
      }
      return;
    }
    L.wanderT -= dt;
    if (L.wanderT > 0) return;
    L.wanderT = 8;
    if (this.rng() < 0.55) {
      const dir = this.rng() < 0.5 ? -1 : 1;
      L.walkTo = clamp(L.x + dir * (40 + this.rng() * 120), 50, this.w - 50);
    } else {
      L.wanderT = 6 + this.rng() * 16;
    }
  }

  /**
   * Demo page hook: show one behaviour on demand.
   * "belly": rolls onto its back. "bellybunny": the same, with the bunny climbing onto its tummy.
   */
  preview(
    kind:
      | "belly"
      | "bellybunny"
      | "hangpeek"
      | "lizardcarry"
      | "lizardsniff"
      | "lizardpaw"
      | "lizardsitby"
      | "lizardnudge"
      | "lizardnuzzle"
      | "lizardlick"
      | "lizardcandy",
  ): boolean {
    const c = this.cat;
    if (c.held || c.airborne || c.surface !== "floor" || c.perch > 0) return false;
    this.waiting = false;
    this.voidMode = false;
    if (kind === "hangpeek") {
      this.startHangPeek();
      return true;
    }
    if (kind === "lizardcandy") {
      this.ensureLizard();
      const L = this.lizard!;
      if (L.carried) this.dropLizardCarry(0.2);
      if (L.riding) this.dropLizardRide();
      if (c.carrying) this.dropPlush(0.3);
      // reset any in-flight gulp so the demo can restart cleanly
      this.candyEgg = null;
      this.candy = null;
      L.eating = false;
      L.scale = 0.52;
      L.x = clamp(c.x + c.facing * 90, 140, this.w - 140);
      L.y = this.floorY;
      L.flip = c.facing;
      return this.startLizardCandy();
    }
    if (
      kind === "lizardcarry" ||
      kind === "lizardsniff" ||
      kind === "lizardpaw" ||
      kind === "lizardsitby" ||
      kind === "lizardnudge" ||
      kind === "lizardnuzzle" ||
      kind === "lizardlick"
    ) {
      this.ensureLizard();
      const L = this.lizard!;
      if (L.carried) this.dropLizardCarry(0.2);
      if (L.riding) this.dropLizardRide();
      if (c.carrying) this.dropPlush(0.3);
      if (c.hugging) this.releaseHug();
      if (this.gift) this.dropGift();
      L.held = false;
      L.carried = false;
      L.riding = false;
      L.resting = true;
      L.vx = L.vy = L.vrot = 0;
      L.rot = 0;
      L.walkTo = null;
      // park at the contact gap and fire the arrive handler immediately (skip the walk for demos)
      const then = kind === "lizardcarry" ? "lizardgrab" : kind;
      const gap = kind === "lizardcarry" ? 70 : this.lizardStandGap(then);
      L.x = clamp(c.x + c.facing * gap, 80, this.w - 80);
      L.y = this.floorY;
      this.lastLizardPlay = this.time;
      this.lastPlay = this.time;
      this.face(L.x - c.x);
      c.x = clamp(L.x - c.facing * gap, 40, this.w - 40);
      c.dx = c.x;
      this.arrive({ ...blankAct("walk", 0), then });
      return true;
    }
    if (kind === "belly") {
      this.setAct("belly", { dur: 9 });
    } else {
      if (c.carrying) this.dropPlush(0.3);
      if (c.hugging) this.releaseHug();
      if (this.lizard?.carried) this.dropLizardCarry(0.3);
      const p = this.plush;
      p.present = true;
      p.mode = "free";
      p.resting = true;
      p.rot = 0;
      p.over = null;
      p.x = clamp(c.x + (c.facing > 0 ? -120 : 120), 60, this.w - 60);
      p.y = this.floorY;
      this.startWithPlush("bellyride");
    }
    return true;
  }

  /** Click to shrink the void eyes away. */
  dismissVoid(): void {
    if (!this.voidMode) return;
    this.voidMode = false;
    this.poof(this.w / 2, this.h / 2);
    this.setAct("tilt", { dur: 1.8 });
    this.hearts(2);
  }

  /** Double-click the bunny (or a surprise): it swells into a flexing muscle bunny. */
  flexBunny(): void {
    const p = this.plush;
    if (!p.present) return;
    if (p.mode === "carried" || p.mode === "hugged") this.dropPlush(0.3);
    p.mode = "free";
    p.resting = true;
    p.rot = 0;
    p.x = clamp(p.x, 120, this.w - 120);
    p.y = this.floorY;
    p.over = { anim: "flex", t: 0, dur: 6.5 };
    this.shake = Math.max(this.shake, 10);
    this.poof(p.x, p.y - 80);
    if (!this.cat.held && this.cat.surface === "floor" && !this.voidMode) {
      this.face(p.x - this.cat.x);
      this.setAct("alert", { dur: 2.2 });
      this.puffAboveHead("excl", 1, { life: 1 });
    }
  }

  /** Two right-clicks: force a surprise as soon as it can (or now). */
  forceEgg(): void {
    this.waiting = false;
    if (this.voidMode) return;
    if (this.egg()) return;
    this.eggPending = 30;
    this.puffAboveHead("quest", 1, { life: 1.2, size: 1.1 });
    if (this.canSettle()) this.setAct("tilt", { dur: 1.4 });
  }

  /** Hang from the top of the screen and peer down (upside-down). */
  private startHangPeek(): void {
    const c = this.cat;
    if (c.carrying) this.dropPlush(0.3);
    if (c.hugging) this.releaseHug();
    c.x = clamp(40 + this.rng() * Math.max(10, this.w - 80), 40, this.w - 40);
    c.dx = c.x;
    c.y = 6;
    c.dy = c.y;
    c.z = 0;
    c.perch = 0;
    c.airborne = false;
    c.surface = "ceiling";
    c.facing = this.rng() < 0.5 ? -1 : 1;
    this.setAct("hangpeek", { dur: 7 + this.rng() * 5 });
    this.puffAboveHead("quest", 1, { life: 1.2 });
  }

  /** Huge: walks to the middle of the screen first, so there is room for it. */
  private startGiant(): void {
    const c = this.cat;
    const tx = clamp(c.x, 460, Math.max(460, this.w - 460));
    if (Math.abs(tx - c.x) > 40) {
      this.face(tx - c.x);
      this.setAct("walk", { tx, speed: RUN * 0.5, then: "grow" });
    } else this.grow();
  }

  private grow(): void {
    const c = this.cat;
    c.sizeTo = 2.6 + this.rng() * 0.9;
    this.sizeT = 8 + this.rng() * 5;
    this.shake = 16;
    this.poof(c.x, c.y - 60);
    this.setAct("meow", { dur: 2.24 * 2 });
  }

  /** Tiny: zooms about like a toy. */
  private startTiny(): void {
    const c = this.cat;
    c.sizeTo = 0.34 + this.rng() * 0.12;
    this.sizeT = 9 + this.rng() * 5;
    this.poof(c.x, c.y - 60);
    this.startZoom();
  }

  /** Back to the ordinary size, with a pop. */
  private endSize(): void {
    const c = this.cat;
    const big = c.size > 1.5;
    c.sizeTo = 1;
    this.sizeT = 0;
    this.poof(c.x, c.y - 60 * c.size);
    if (big) this.shake = Math.max(this.shake, 9);
    if (!c.held && !c.airborne && c.surface === "floor" && c.perch <= 0) {
      this.setAct("tilt", { dur: 1.8 });
      this.hearts(2);
    }
  }

  private updateEggs(dt: number): void {
    const c = this.cat;
    // surprises turn up at random, never in quiet mode; a surprise that was asked for waits for a good moment
    if (!this.restrictFlag) {
      if (this.eggPending > 0) {
        this.eggPending -= dt;
        if (this.egg()) this.eggPending = 0;
      } else if (this.rng() < dt / this.eggMean) this.egg();
      // the first surprise is guaranteed within the first five minutes
      if (this.firstEggT < 1e11) {
        this.firstEggT -= dt;
        if (this.firstEggT <= 0) {
          this.firstEggT = 1e12;
          if (!this.egg()) this.eggPending = Math.max(this.eggPending, 60);
        }
      }
      // lizard + wrapped candy: once, within the first two minutes
      if (this.lizardCandyT < 1e11) {
        this.lizardCandyT -= dt;
        if (this.lizardCandyT <= 0) {
          this.lizardCandyT = 1e12;
          if (!this.egg("lizardcandy")) this.lizardCandyT = 8;
        }
      }
      // boot: mouth-carry the lizard within the first minute
      if (this.lizardBootCarryT < 1e11) {
        this.lizardBootCarryT -= dt;
        if (this.lizardBootCarryT <= 0) {
          this.lizardBootCarryT = 1e12;
          if (!this.startLizardCarry(true)) this.lizardBootCarryT = 4;
        }
      }
      // at least one lizard interaction every five minutes
      if (this.time - this.lastLizardPlay > 300 && this.eggReady() && !this.lizard?.carried) {
        if (!this.startLizardPlay(true)) {
          // keep trying next frames while overdue
        }
      }
    }

    // size: a springy change towards the wanted one
    if (c.size !== c.sizeTo || c.sizeV !== 0) {
      c.sizeV += ((c.sizeTo - c.size) * 90 - c.sizeV * 10) * dt;
      c.size += c.sizeV * dt;
      if (Math.abs(c.size - c.sizeTo) < 0.002 && Math.abs(c.sizeV) < 0.02) {
        c.size = c.sizeTo;
        c.sizeV = 0;
      }
    }
    if (this.sizeT > 0) {
      this.sizeT -= dt;
      // a huge meow rattles the screen
      if (c.act.k === "meow" && c.size > 1.5) this.shake = Math.max(this.shake, 7);
      if (this.sizeT <= 0) this.endSize();
    }
    this.shake = this.shake > 0.3 ? this.shake * Math.exp(-dt * 5) : 0;

    // melting and glitching only last as long as their act
    if (c.act.k !== "melt" && c.melt !== 0) c.melt = Math.abs(c.melt) < 0.01 ? 0 : c.melt * (1 - Math.min(1, dt * 12));
    if (c.act.k !== "glitch") c.glitch = 0;

    this.updateClones(dt);
    this.updateFx(dt);
    this.updateDecor(dt);
    this.updateLizard(dt);
  }

  private updateClones(dt: number): void {
    if (this.clones.length === 0) return;
    for (const cl of this.clones) {
      if (this.time < cl.born) continue;
      if (cl.vx) cl.x += cl.vx * dt;
      if (cl.falling) {
        cl.vy += 2200 * dt;
        cl.y += cl.vy * dt;
        cl.rot += cl.spin * dt;
        if (cl.y >= this.floorY) {
          cl.y = this.floorY;
          if (cl.vy > 300) {
            cl.vy = -cl.vy * 0.4;
            cl.spin *= 0.4;
          } else {
            cl.vy = 0;
            cl.falling = false;
            cl.spin = 0;
            cl.settle = true;
          }
        }
      } else if (cl.settle) {
        const target = Math.round(cl.rot / 360) * 360;
        cl.rot += (target - cl.rot) * Math.min(1, dt * 10);
      } else if (cl.drift) cl.rot += cl.drift * dt;
    }
    const before = this.clones.length;
    this.clones = this.clones.filter((cl) => this.time < cl.die + 0.1);
    if (before > 0 && this.clones.length === 0) {
      // where did they all go?
      const c = this.cat;
      if (!c.held && !c.airborne && c.surface === "floor" && c.perch <= 0 && ["sit", "lie", "loaf", "look", "alert", "skywatch", "tilt"].includes(c.act.k)) {
        this.puffAboveHead("quest", 1, { life: 1.4 });
        this.setAct("tilt", { dur: 2 });
      }
    }
  }

  /* ----------------------------------------------------- weather */
  private updateWeather(dt: number): void {
    const c = this.cat;
    if (!this.weather) {
      if (this.restrictFlag) return;
      this.weatherTimer -= dt;
      if (this.weatherTimer > 0) return;
      this.weatherTimer = 360 + this.rng() * 480;
      // any kind, whatever the season
      const kinds: ParticleKind[] = ["snow", "petal", "leaf", "firefly"];
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      this.weather = { kind, until: this.time + 35 + this.rng() * 15 };
      // something to look at
      if (this.canSettle() && c.act.k !== "sleep" && !this.waiting) this.setAct("skywatch", { dur: 9 + this.rng() * 5, n: 0 });
      else this.skyPending = true;
      return;
    }
    if (this.time > this.weather.until) {
      this.weather = null;
      this.skyPending = false;
      return;
    }
    this.weatherSpawn -= dt;
    if (this.weatherSpawn > 0) return;
    const kind = this.weather.kind;
    this.weatherSpawn = kind === "firefly" ? 0.9 : 0.35 + this.rng() * 0.2;
    const ground = this.floorY - c.perch;
    const x = clamp(c.x + (this.rng() - 0.5) * 760, 10, this.w - 10);
    if (kind === "firefly") {
      const y = ground - 60 - this.rng() * 220;
      this.spawn("firefly", { x, y }, { vx: (this.rng() - 0.5) * 24, vy: (this.rng() - 0.5) * 16, life: 3 + this.rng() * 2, sw: 12, size: 0.7 });
      return;
    }
    const y = Math.max(20, ground - 360 - this.rng() * 220);
    const vy = kind === "snow" ? 36 + this.rng() * 14 : kind === "petal" ? 48 + this.rng() * 14 : 58 + this.rng() * 16;
    const vx = kind === "petal" ? 20 + this.rng() * 22 : (this.rng() - 0.5) * 40;
    this.spawn(kind, { x, y }, { vx, vy, life: (this.floorY - y) / vy + 0.3, sw: kind === "snow" ? 10 : 16, size: 0.6 + this.rng() * 0.35 });
  }

  private startPatrol(): void {
    const c = this.cat;
    const dir: 1 | -1 = c.x > this.w / 2 ? 1 : -1;
    // walk to the nearest corner side, then follow the screen edge all the way round
    this.face(dir);
    this.setAct("patrol", { speed: PATROL, stage: 0, n: 0 });
  }

  /** Flop down into a flat puddle of cat, lie there, then spring back up. */
  private startSplat(): void {
    this.puffAboveHead("puff", 2, { life: 0.5, vx: 0, vy: -10 });
    this.setAct("splat", { dur: 5 + this.rng() * 4, stage: 0 });
  }

  /** Roll up into a ball and bounce across the floor. */
  /** A leaf or petal drifting low nearby: walk under it and bat at it. */
  private startChaseFall(): void {
    const c = this.cat;
    const near = this.particles.filter(
      (q) => (q.kind === "leaf" || q.kind === "petal") && Math.abs(q.x - c.x) < 420 && q.y > this.floorY - 300,
    );
    if (near.length === 0) {
      this.setAct("sit", { dur: 1.5 + this.rng() * 1.5 });
      return;
    }
    const q = near[Math.floor(this.rng() * near.length)];
    const tx = clamp(q.x, 20, this.w - 20);
    this.face(tx - c.x);
    this.setAct("walk", { tx, speed: WALK * 1.5, then: "batfall" });
  }

  private startRoll(): void {
    const c = this.cat;
    const tx = this.randomFloorX(320);
    this.face(tx - c.x);
    this.setAct("roll", { tx, speed: 240, dur: 9 });
  }

  /** Spin after its own tail for a while. */
  private startTailChase(): void {
    this.setAct("chasetail", { dur: 4 + this.rng() * 1.5, n: 0 });
  }

  private startDance(): void {
    const c = this.cat;
    const p = this.plush;
    this.setAct("dance", { dur: 6 + this.rng() * 3 });
    if (p.mode === "free" && p.resting && Math.abs(p.rot) < 20 && Math.abs(p.x - c.x) < 520) {
      p.over = { anim: "dance", t: 0, dur: 6 };
    }
  }

  /** Walk to a screen edge and peek out from behind it. */
  private startPeek(): void {
    const c = this.cat;
    const side = c.x > this.w / 2 ? 1 : -1;
    const tx = side === 1 ? this.w - 24 : 24;
    this.setAct("peek", { tx, stage: 0, speed: WALK * 1.6, dur: 9999, n: side });
  }

  /** Chase the mouse pointer, creep up on it, pounce. */
  private startHunt(): void {
    this.lastHunt = this.time;
    this.puffAboveHead("excl", 1, { life: 0.8 });
    this.setAct("hunt", { stage: 0, speed: RUN * 0.8, dur: 9, tx: this.cursor.x });
  }

  /* ------------------------------------------------------------- actions */
  private endAct(): void {
    const a = this.cat.act;
    const then = a.then;
    if (then === "groom") {
      this.setAct("groom", { dur: 2.8 });
      return;
    }
    if (then === "happy") {
      this.setAct("happy", { dur: 2.2 });
      this.hearts(3);
      return;
    }
    if (then === "alert") {
      this.setAct("alert", { dur: 1.6 });
      return;
    }
    if (then === "sniffwalk") {
      this.startSniffWalk(a.n);
      return;
    }
    if (then === "socialise") {
      if (!this.socialise()) this.think();
      return;
    }
    if (then === "lizardpickup") {
      const L = this.lizard;
      if (!L || L.held || Math.abs(L.x - this.cat.x) > 160) {
        this.think();
        return;
      }
      this.face(L.x - this.cat.x);
      this.pickUpLizard();
      if (!L.carried) {
        this.think();
        return;
      }
      this.continueLizardCarry(0);
      return;
    }
    if (then === "lizardmore") {
      this.continueLizardCarry(a.n || 0);
      return;
    }
    if (then === "lizarddrop") {
      this.dropLizardCarry(0.4);
      this.lizardQuest(1.2);
      this.lizardHearts(1);
      this.setAct("sit", { dur: 1.4 + this.rng() * 0.8 });
      return;
    }
    if (then === "greet") {
      const plan = this.playPlan === "hug" || this.playPlan === "ride" ? this.playPlan : "greet";
      if (!this.startPlay(plan, true)) this.think();
      return;
    }
    if (then === "rescue" || then === "pickup") {
      if (!this.startPlay(then === "rescue" ? "rescue" : "greet", true)) this.think();
      return;
    }
    if (then === "again") {
      // and one more little hop
      this.startJump(this.cat.facing * (60 + this.rng() * 80), 440 + this.rng() * 160, "");
      return;
    }
    if (then === "batfall") {
      this.setAct("swat", { dur: 1.3, then: "idle" });
      return;
    }
    if (then === "grow") {
      this.grow();
      return;
    }
    if (then === "egg") {
      // asked for by nine pokes: if this is not a good moment, it happens as soon as one comes along
      if (!this.egg()) {
        this.eggPending = 30;
        this.think();
      }
      return;
    }
    if (then === "jumpdown") {
      this.jumpDown();
      return;
    }
    if (then === "sleepnow") {
      this.setAct("sleep", { dur: 16 + this.rng() * 22 });
      this.emote("z", 1.6);
      return;
    }
    if (then === "loaf") {
      this.setAct("loaf", { dur: 8 + this.rng() * 6 });
      return;
    }
    if (then === "decorarrive") {
      this.decorArrive();
      return;
    }
    if (then === "tankswat") {
      // a tap on the glass at a fish
      this.setAct("swat", { dur: 1.3, then: "tankwatch" });
      return;
    }
    if (then === "tankwatch") {
      this.setAct("sit", { dur: 4 + this.rng() * 5 });
      return;
    }
    if (then === "bednap") {
      if (this.rng() < 0.65) {
        this.setAct("sleep", { dur: 20 + this.rng() * 30 });
        this.emote("z", 1.6);
      } else this.setAct("loaf", { dur: 12 + this.rng() * 10 });
      return;
    }
    if (then === "gardendone") {
      if (this.rng() < 0.55 && this.startGift(true)) return;
      this.setAct("happy", { dur: 2 });
      this.puffAboveHead("petal", 3, { life: 1.6, sw: 10 });
      return;
    }
    if (then === "giftpick") {
      this.giftPick();
      return;
    }
    if (then === "giftgo") {
      this.giftGo();
      return;
    }
    if (then === "giftgive") {
      this.giftGive();
      return;
    }
    if (then === "sparkle") {
      // fresh and clean
      this.puffAboveHead("spark", 3, { life: 0.8, vy: -20 });
    }
    this.think();
  }

  private moveFloor(d: number, minX = 20): void {
    const c = this.cat;
    const l = c.perch > 0 ? this.perchLedge : null;
    c.x = l ? clamp(c.x + d, l.x0 + 30, l.x1 - 30) : clamp(c.x + d, minX, this.w - minX);
    c.ph += Math.abs(d) * (c.act.speed > 200 ? 0.06 : 0.1);
  }

  /**
   * Accelerate towards `speed`, brake in time to stop at the target.
   * Returns the distance to move this frame.
   */
  private ramp(dt: number, speed: number, dist: number): number {
    const c = this.cat;
    const acc = Math.max(160, speed * 3.2);
    const brake = Math.sqrt(2 * acc * Math.max(0, dist)) + 14;
    const want = Math.min(speed, brake);
    c.v += clamp(want - c.v, -acc * 1.6 * dt, acc * dt);
    return Math.min(dist, Math.max(0, c.v) * dt);
  }

  private onLand(): void {
    const c = this.cat;
    const a = c.act;
    c.airborne = false;
    c.z = c.perch;
    c.vz = 0;
    c.vx = 0;
    if (c.perch > 0 && a.then === "perched") this.perchSince = this.time;
    if (a.k === "jump") {
      a.stage = 2;
      a.t = 0;
      c.jumpStage = "land";
      this.tailImpulse += 140;
      for (let i = 0; i < 3; i++) this.spawn("spark", { x: c.x + (this.rng() - 0.5) * 50, y: this.floorY - c.perch - 4 }, { vx: (this.rng() - 0.5) * 120, vy: -40, life: 0.35, size: 0.6 });
    }
  }

  private updateCat(dt: number): void {
    const c = this.cat;
    const a = c.act;
    c.animT += dt;
    a.t += dt;

    // blinking
    c.nextBlink -= dt;
    if (c.nextBlink <= 0 && c.blink <= 0) {
      c.blink = 0.13;
      c.nextBlink = 2 + this.rng() * 3.5;
    }
    if (c.blink > 0) c.blink -= dt;

    if (c.held) return;

    // airborne physics (floor only)
    if (c.airborne) {
      c.vz -= G_CAT * dt;
      c.z += c.vz * dt;
      c.x = clamp(c.x + c.vx * dt, 30, this.w - 30);
      c.air = clamp(c.vz / 700, -1, 1);
      c.jumpStage = "air";
      if (c.perch > 0 && c.vz <= 0) {
        const l = this.perchLedge;
        if (!l || c.x < l.x0 + 20 || c.x > l.x1 - 20) {
          // missed it (or the window went away): all the way down
          c.perch = 0;
          this.perchLedge = null;
        }
      }
      if (a.k === "jump" && a.then === "huntland" && !this.huntCaught) {
        const paw = this.catToWorld(60, -130);
        if (Math.hypot(paw.x - this.cursor.x, paw.y - this.cursor.y) < 100) {
          this.huntCaught = true;
          for (let i = 0; i < 4; i++) this.spawn("spark", { x: this.cursor.x, y: this.cursor.y }, { vx: (this.rng() - 0.5) * 160, vy: (this.rng() - 0.5) * 160, life: 0.5, size: 0.7 });
        }
      }
      if (c.z <= c.perch && c.vz <= 0) this.onLand();
      return;
    }

    // ground speed fades out whenever the current act does not walk
    if (a.k !== "walk" && a.k !== "roll" && a.k !== "hunt" && a.k !== "patrol" && a.k !== "peek") c.v *= Math.exp(-dt * 10);

    switch (a.k) {
      case "sit":
      case "lie":
      case "loaf":
      case "alert":
      case "sniff":
        this.watchCursor(a.k === "sit" || a.k === "lie" || a.k === "alert" || a.k === "loaf");
        this.idleFlavour(dt);
        if (a.t >= a.dur) this.endAct();
        break;
      case "tilt":
      case "doze":
        this.watchCursor(a.k === "tilt");
        if (a.t >= a.dur) this.endAct();
        break;
      case "look": {
        // glance one way, then the other
        const turn = Math.floor(a.t / 1.2);
        if (turn !== a.n) {
          a.n = turn;
          if (this.rng() < 0.7) this.face(-c.facing);
          this.updateAnimName();
          if (this.rng() < 0.2) this.puffAboveHead("quest", 1, { life: 1.2 });
        }
        if (a.t >= a.dur) this.endAct();
        break;
      }
      case "groom":
      case "stretch":
      case "yawn":
      case "scratch":
        if (a.t >= a.dur) this.endAct();
        break;
      case "happy":
      case "purr":
      case "knead":
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = a.k === "happy" ? 0.9 : 1.1;
          this.hearts(1);
        }
        if (a.t >= a.dur) this.endAct();
        break;
      case "belly":
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 0.7;
          this.hearts(1);
        }
        if (a.t >= a.dur) {
          // a chance the bunny hops onto the tummy for a ride
          if (this.plushAvailable() && Math.abs(this.plush.rot) < 25 && this.rng() < 0.4) this.startWithPlush("bellyride");
          else this.setAct("happy", { dur: 1.6 });
        }
        break;
      case "void":
        // the overlay does the drawing; a click ends it
        break;
      case "hangpeek": {
        // cling to the top edge, peer down, then drop
        c.y = 6;
        c.dy = 6;
        c.surface = "ceiling";
        c.z = 0;
        c.airborne = false;
        if (a.t >= a.dur) {
          c.surface = "floor";
          c.y = this.floorY;
          c.z = Math.max(80, this.h * 0.55);
          c.vz = 0;
          c.airborne = true;
          this.setAct("jump", { dur: 9999, stage: 1, then: "fall" });
        }
        break;
      }
      case "sneeze":
        if (a.stage === 0 && a.t > 0.56) {
          a.stage = 1;
          for (let i = 0; i < 4; i++) {
            const m = this.catToWorld(c.pose.head[0] + 50, c.pose.head[1] + 20);
            this.spawn("drop", m, { vx: c.facing * (60 + this.rng() * 90), vy: -30 - this.rng() * 50, g: 500, life: 0.5, size: 0.6 });
          }
        }
        if (a.t >= a.dur) this.endAct();
        break;
      case "sleep": {
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          // Z z Z drifting up and to the side, growing as they go
          this.zTimer = 1.05;
          const hd = c.pose.head;
          const step = Math.floor(a.t / 1.05) % 3;
          this.spawn("z", this.catToWorld(hd[0] + 14, hd[1] - 40), {
            vx: 14,
            vy: -22,
            life: 2.6,
            size: 0.8 + step * 0.35,
            sw: 5,
            grow: 0.12,
          });
        }
        this.bubbleTimer -= dt;
        if (this.bubbleTimer <= 0) {
          this.bubbleTimer = 6 + this.rng() * 4;
          const hd = c.pose.head;
          // snot bubble at the nose
          this.spawn("bubble", this.catToWorld(hd[0] + 46, hd[1] + 12), { vx: 0, vy: -2, life: 2.4, size: 0.7, grow: 0.45 });
        }
        if (a.t >= a.dur) {
          if (c.hugging) this.releaseHug();
          this.setAct("stretch", { dur: 3.4, then: "groom" });
        }
        break;
      }
      case "hug": {
        if (a.stage === 0 && a.t > a.n) {
          a.stage = 1;
          this.updateAnimName();
        }
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = a.stage === 1 ? 1.1 : 1.6;
          const hd = c.pose.head;
          if (a.stage === 1) {
            this.spawn("z", this.catToWorld(hd[0] + 14, hd[1] - 40), { vx: 14, vy: -22, life: 2.6, size: 0.8 + (Math.floor(a.t / 1.1) % 3) * 0.35, sw: 5, grow: 0.12 });
          } else this.hearts(1);
        }
        if (a.t >= a.dur) {
          this.releaseHug();
          this.setAct("stretch", { dur: 3.4, then: "groom" });
        }
        break;
      }
      case "splat": {
        // 0: plop and spread out, 1: lie there, 2: spring back up
        if (a.stage === 0 && a.t > 0.5) a.stage = 1;
        if (a.stage === 1 && a.t > a.dur) {
          a.stage = 2;
          a.t = 0;
          this.updateAnimName();
          this.startJump(0, 430, "");
        }
        break;
      }
      case "roll": {
        const dx = a.tx - c.x;
        this.face(dx);
        const step = this.ramp(dt, a.speed, Math.abs(dx));
        c.x = clamp(c.x + Math.sign(dx) * step, 40, this.w - 40);
        c.spin += (Math.sign(dx) * step / 40) * 57.3;
        c.ph += step * 0.08;
        c.z = Math.abs(Math.sin(c.ph * 1.7)) * 16;
        if (Math.abs(a.tx - c.x) < 3 || a.t > a.dur) {
          c.z = 0;
          // unrolls, shakes itself off, very pleased
          this.setAct("happy", { dur: 2 });
          this.hearts(2);
        }
        break;
      }
      case "chasetail": {
        // turn round and round: flip the facing every half-second or so
        c.ph += dt * 9;
        const turn = Math.floor(a.t / 0.55);
        if (turn !== a.n) {
          a.n = turn;
          this.face(-c.facing);
        }
        if (a.t >= a.dur) {
          // gives up on the tail and pretends that was the plan all along
          this.puffAboveHead("quest", 1, { life: 1.2 });
          this.setAct("tilt", { dur: 2.2, then: "groom" });
        }
        break;
      }
      case "startle": {
        // a straight little hop with an arched back
        const k = Math.min(1, a.t / 0.42);
        c.z = c.perch + Math.max(0, Math.sin(k * Math.PI)) * 46;
        if (a.t >= a.dur) {
          c.z = c.perch;
          if (a.then === "boo") {
            // it was only the bunny
            this.face(this.plush.x - c.x);
            const r = this.rng();
            if (r < 0.4 && this.socialise()) break;
            if (r < 0.75 && this.startPlay("random", false)) break;
            this.setAct("tilt", { dur: 1.6 });
          } else this.setAct("alert", { dur: 1.4 });
        }
        break;
      }
      case "dance": {
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 0.8;
          this.puffAboveHead("note", 1, { life: 1.5, sw: 6 });
        }
        if (a.t >= a.dur) {
          if (this.plush.over?.anim === "dance") this.plush.over = null;
          this.setAct("happy", { dur: 1.8 });
        }
        break;
      }
      case "peek": {
        const side = a.n; // 1 = right edge, -1 = left edge
        if (a.stage === 0) {
          // walk to the edge
          const dx = a.tx - c.x;
          this.face(dx);
          const step = this.ramp(dt, a.speed, Math.abs(dx));
          this.moveFloor(Math.sign(dx) * step);
          if (Math.abs(a.tx - c.x) < 3) {
            // turn round, tuck the body behind the edge
            this.face(-side);
            a.stage = 1;
            a.t = 0;
            this.updateAnimName();
          }
        } else if (a.stage === 1) {
          // slide out of sight until only the head shows, wait, nod
          c.v = 0;
          const goal = side === 1 ? this.w + 22 : -22;
          const k = 1 - Math.exp(-dt * 3);
          c.x += (goal - c.x) * k;
          if (a.t > 4.6) {
            a.stage = 2;
            a.t = 0;
            this.updateAnimName();
          }
        } else {
          // come back
          const home = side === 1 ? this.w - 130 : 130;
          const dx = home - c.x;
          this.face(dx);
          const step = this.ramp(dt, WALK * 1.6, Math.abs(dx));
          c.x += Math.sign(dx) * step;
          c.ph += step * 0.1;
          if (Math.abs(dx) < 4) this.endAct();
        }
        break;
      }
      case "hunt": {
        const live = this.time - this.cursorSeen < 2.5 && this.cursor.x > 0 && this.cursor.x < this.w;
        if (!live || a.t > a.dur) {
          this.setAct("alert", { dur: 1.2 });
          break;
        }
        if (a.stage === 0) {
          a.tx = this.cursor.x;
          const dx = a.tx - c.x;
          this.face(dx);
          const dist = Math.abs(dx);
          if (dist < 150) {
            a.stage = 1;
            a.t = 0;
            c.v *= 0.3;
            this.updateAnimName();
          } else {
            const step = this.ramp(dt, a.speed, dist - 120);
            this.moveFloor(Math.sign(dx) * step);
          }
        } else if (a.stage === 1) {
          // creep, wiggle, pounce
          this.face(this.cursor.x - c.x);
          if (a.t > 0.95) {
            a.stage = 2;
            // high enough to get a paw to it, and at the top of the leap right under it
            const dx = this.cursor.x - c.x;
            const reach = clamp(this.floorY - this.cursor.y - 110, 40, 200);
            const vz = Math.sqrt(2 * G_CAT * reach);
            const up = vz / G_CAT;
            this.huntCaught = false;
            this.startJump(clamp((dx - Math.sign(dx) * 40) / up, -760, 760), vz, "huntland");
          }
        }
        break;
      }
      case "stalk": {
        const p = this.plush;
        this.face(p.x - c.x);
        if (p.mode !== "free") {
          this.think();
          break;
        }
        if (a.t >= a.dur) {
          const dir = p.x > c.x ? 1 : -1;
          const vz = 520;
          const T = (2 * vz) / G_CAT;
          const vx = clamp((p.x - c.x - dir * 56) / T, -760, 760);
          this.startJump(vx, vz, "pounce");
        }
        break;
      }
      case "walk": {
        const p = this.plush;
        if (a.track) {
          if (p.mode !== "free" || c.carrying) {
            this.think();
            break;
          }
          const dir0 = p.x > c.x ? 1 : -1;
          a.tx = a.gap !== 0 ? clamp(p.x - a.gap * U, 30, this.w - 30) : p.x - dir0 * 74;
        }
        const dx = a.tx - c.x;
        // turn on the spot before setting off the other way
        if (a.t < 0.12 && Math.sign(dx) !== c.facing && Math.abs(dx) > 30) {
          this.face(dx);
          break;
        }
        this.face(dx);
        // an unhurried walk speeds up and slows down a little as it goes
        const leisurely = !a.track && a.speed <= WALK * 2.2;
        this.paceT -= dt;
        if (this.paceT <= 0) {
          this.paceT = 1.1 + this.rng() * 3.2;
          // sometimes a slow amble, sometimes a brisk trot
          this.paceTo = this.rng() < 0.2 ? 0.45 + this.rng() * 0.2 : 0.6 + this.rng() * 0.95;
        }
        this.pace += ((leisurely ? this.paceTo : 1) - this.pace) * (1 - Math.exp(-dt * 1.2));
        const step = this.ramp(dt, a.speed * this.pace, Math.abs(dx));
        this.moveFloor(Math.sign(dx) * step);
        if (Math.abs(a.tx - c.x) < 3 || (a.track && a.gap === 0 && Math.abs(p.x - c.x) < 82)) this.arrive(a);
        else if (c.x <= 20.5 || c.x >= this.w - 20.5) this.endAct();
        break;
      }
      case "patrol":
        this.updatePatrol(dt);
        break;
      case "jump": {
        if (a.stage === 0) {
          c.jumpStage = "crouch";
          // a deeper crouch before a bigger jump
          if (a.t >= clamp(0.1 + (a.vz - 350) * 0.00036, 0.1, 0.32)) {
            a.stage = 1;
            c.vz = a.vz;
            c.vx = a.vx;
            c.airborne = true;
            c.z += 0.01;
            this.tailImpulse -= 90;
          }
        } else if (a.stage === 2) {
          c.jumpStage = "land";
          if (a.t >= 0.2) {
            if (this.meh && (a.then === "fall" || a.then === "perched")) {
              this.meh = false;
              this.grabTimes = [];
              this.setAct("meh", { dur: 3, n: 0 });
            } else if (a.then === "pounce") this.afterPounce();
            else if (a.then === "fall") {
              this.setAct("alert", { dur: 0.7, then: "" });
            } else if (a.then === "huntland") {
              if (this.huntCaught) {
                this.hearts(3);
                this.setAct("happy", { dur: 2.4 });
              } else {
                // missed! where did it go?
                if (this.cursor.x > -5000) this.face(this.cursor.x - c.x);
                this.puffAboveHead("quest", 1, { life: 1.2 });
                this.setAct("tilt", { dur: 1.6 });
              }
            } else this.endAct();
          }
        }
        break;
      }
      case "swat": {
        if (a.t >= a.dur) {
          if (a.then === "idle") this.think();
          else if (a.then === "stomp") {
            // marches off in a huff
            this.setAct("walk", { tx: this.randomFloorX(380), speed: RUN * 0.5 });
          } else this.setAct("watch", { dur: 3.5, then: "chase" });
        }
        break;
      }
      case "groundpaw": {
        if (a.stage === 0 && a.t > 0.32) {
          a.stage = 1;
          this.hitLizardContact(a.then === "lizardnudgehit" ? "nudge" : "paw");
          this.lizardHearts(1);
        }
        if (a.t >= a.dur) this.setAct("sit", { dur: 0.7 + this.rng() * 0.5 });
        break;
      }
      case "floornuzzle":
      case "backlick": {
        const L = this.lizard;
        if (!L || L.held || L.carried || L.riding) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = a.k === "backlick" ? 0.55 : 0.7;
          this.lizardHearts(1);
        }
        if (a.t >= a.dur) {
          this.lizardHearts(a.k === "backlick" ? 1 : 2);
          this.setAct("purr", { dur: 1.6 });
        }
        break;
      }
      case "watch": {
        const p = this.plush;
        this.face(p.x - c.x);
        if (a.then === "chase" && p.mode === "free" && p.resting) {
          if (this.rng() < 0.7) this.startPlay("random", true);
          else this.think();
        } else if (a.t >= a.dur) this.think();
        break;
      }
      case "grab": {
        const p = this.plush;
        if (a.stage === 0 && a.t > 0.28) {
          a.stage = 1;
          if (p.mode === "free") {
            p.mode = "carried";
            p.resting = false;
            c.carrying = true;
            c.carryStyle = this.playPlan === "ride" ? "back" : "mouth";
            this.spawn("excl", this.catToWorld(c.pose.head[0], -150), { vy: -30, life: 0.7 });
          }
        }
        if (a.t >= a.dur) {
          if (c.carrying) this.startCarry();
          else this.think();
        }
        break;
      }
      case "carrysit":
        if (a.t >= a.dur) {
          if (a.then === "lizarddrop" || a.then === "lizardmore") this.endAct();
          else this.finishCarry();
        }
        break;
      case "shake":
        if (a.t >= a.dur) {
          if (this.lizard?.carried) {
            if (a.then === "lizardmore") this.endAct();
            else this.continueLizardCarry(a.n || 0);
          } else if (this.rng() < 0.5) this.startWear();
          else {
            this.dropPlush(0.5);
            this.setAct("sit", { dur: 1.2, then: "socialise" });
          }
        }
        break;
      case "nuzzle":
      case "lick":
      case "sitwith": {
        const p = this.plush;
        if (!p.present || p.mode !== "free") {
          this.think();
          break;
        }
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = a.k === "sitwith" ? 2.4 + this.rng() * 1.5 : 1;
          this.hearts(1);
        }
        if (a.t >= a.dur) {
          if (p.over && (p.over.anim === "snug" || p.over.anim === "lean")) p.over = null;
          if (a.k === "sitwith") this.setAct("stretch", { dur: 3.4, then: this.rng() < 0.5 ? "socialise" : "" });
          else this.setAct(this.rng() < 0.5 ? "purr" : "tilt", { dur: 1.8 });
        }
        break;
      }
      case "boop": {
        const p = this.plush;
        if (!p.present || p.mode !== "free") {
          this.think();
          break;
        }
        // a little heart pops up between them on the first touch of every round
        const round = Math.floor(a.t / BOOP_CYCLE);
        if (a.t % BOOP_CYCLE > 1 && a.n !== round + 1) {
          a.n = round + 1;
          const hd = c.pose.head;
          const m = this.catToWorld(hd[0] + 40, hd[1] - 20);
          this.spawn("heart", { x: (m.x + p.x) / 2, y: m.y - 20 }, { vy: -45, life: 1.2, size: 0.8 });
        }
        if (a.t >= a.dur) {
          if (p.over?.anim === "boop") p.over = null;
          this.setAct(this.rng() < 0.5 ? "purr" : "happy", { dur: 1.8 });
          this.hearts(1);
        }
        break;
      }
      case "tailtease": {
        const p = this.plush;
        if (!p.present || p.mode !== "free") {
          this.think();
          break;
        }
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 1.6 + this.rng();
          this.spawn("note", { x: p.x, y: p.y - 100 * U }, { vy: -40, vx: (this.rng() - 0.5) * 30, life: 1.3, sw: 5 });
        }
        if (a.t >= a.dur) {
          if (p.over?.anim === "catch") p.over = null;
          // turn back round to the bunny for a cuddle
          this.face(p.x - c.x);
          this.setAct("happy", { dur: 2 });
          this.hearts(2);
        }
        break;
      }
      case "loafride":
      case "bellyride": {
        const p = this.plush;
        if (a.stage === 0) {
          if (!p.present || (p.mode !== "free" && !c.carrying)) {
            this.think();
            break;
          }
          // catch it on the way down onto the back / tummy (or just help it up if the hop fell short)
          const landing = p.mode === "free" && !p.resting && p.pendingHop < 0 && p.vy > 0 && this.floorY - p.y < 70;
          if (landing || a.t > 2.6) {
            a.stage = 1;
            c.carrying = true;
            c.carryStyle = "back";
            p.mode = "carried";
            p.resting = false;
            p.over = null;
            p.rot = 0;
            p.vx = p.vy = p.vrot = 0;
            this.zTimer = 0.8;
            this.updateAnimName();
          }
          break;
        }
        if (!c.carrying) {
          this.think();
          break;
        }
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 2.2 + this.rng();
          this.hearts(1);
        }
        if (a.t >= a.dur) {
          this.dropPlush(1);
          this.setAct(a.k === "bellyride" ? "happy" : "stretch", { dur: a.k === "bellyride" ? 1.8 : 3.4, then: this.rng() < 0.4 ? "socialise" : "" });
        }
        break;
      }
      case "hiccup": {
        const u = a.t % 1.3;
        c.z = c.perch + (u < 0.22 ? Math.sin((u / 0.22) * Math.PI) * 9 : 0);
        const n = Math.floor(a.t / 1.3);
        if (n !== a.n - 1) {
          a.n = n + 1;
          const hd = c.pose.head;
          this.spawn("bubble", this.catToWorld(hd[0] + 36, hd[1] + 6), { vx: c.facing * 16, vy: -36, life: 1, size: 0.45 });
        }
        if (a.t >= a.dur) {
          c.z = c.perch;
          this.endAct();
        }
        break;
      }
      case "butterfly": {
        // the butterfly is a particle steered along a little script that matches the "butterfly" pose
        const b = this.particles.find((q) => q.id === a.n && q.kind === "butterfly");
        const hd = c.pose.head;
        if (b && a.t < 4.4) {
          let to: { x: number; y: number };
          if (a.t < 2.6) {
            const loop = this.catToWorld(hd[0] + 80 + Math.cos(a.t * 2.4) * 36, hd[1] - 40 + Math.sin(a.t * 4.8) * 20);
            const k = Math.min(1, a.t / 0.9);
            const from = this.catToWorld(hd[0] + 260, hd[1] - 200);
            to = { x: from.x + (loop.x - from.x) * k, y: from.y + (loop.y - from.y) * k };
          } else {
            const top = this.catToWorld(hd[0], hd[1] - 46);
            const k = Math.min(1, (a.t - 2.6) / 0.5);
            to = { x: b.x + (top.x - b.x) * k, y: b.y + (top.y - b.y) * k };
          }
          b.x = to.x;
          b.y = to.y;
        } else if (b && a.stage === 0) {
          // off it goes, up and away
          a.stage = 1;
          b.vx = c.facing * 120;
          b.vy = -80;
          b.sw = 8;
        }
        if (a.t >= a.dur) this.setAct("wave", { dur: 2 });
        break;
      }
      case "proud":
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 1.3;
          this.puffAboveHead("note", 1, { life: 1.4, sw: 5 });
        }
        if (a.t >= a.dur || !c.carrying) {
          this.dropPlush(1);
          this.setAct("happy", { dur: 1.6 });
          this.hearts(2);
        }
        break;
      case "beg":
      case "wave":
      case "facewash":
        if (a.t >= a.dur) this.endAct();
        break;
      case "meow":
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 2.24;
          this.puffAboveHead("note", 1, { life: 1.6, sw: 6, vx: 18 * c.facing });
        }
        if (a.t >= a.dur) this.endAct();
        break;
      case "lookdown":
        if (a.t >= a.dur) this.endAct();
        break;
      case "melt": {
        // shivers, then runs down into a puddle (the cat itself is gone), lies there with just its eyes showing,
        // then springs back up out of it
        if (a.stage === 0) {
          const k = Math.min(1, Math.max(0, (a.t - 0.55) / 2.3));
          c.melt = a.t < 0.55 ? Math.sin(a.t * 38) * 0.015 : k * k * (3 - 2 * k);
          if (a.t > 0.7 && a.t < 2.5 && this.rng() < dt * 7) {
            this.spawn("drop", this.catToWorld(c.pose.body[0] + (this.rng() - 0.5) * 70, -20 - this.rng() * 90 * (1 - k)), { vx: (this.rng() - 0.5) * 24, vy: 10, g: 700, life: 0.6, size: 0.8 });
          }
          if (a.t >= 2.9) {
            a.stage = 1;
            a.t = 0;
            a.dur = 4 + this.rng() * 3;
          }
        } else if (a.stage === 1) {
          c.melt = 1;
          if (this.rng() < dt * 1.1) this.spawn("bubble", { x: c.x + (this.rng() - 0.5) * 140, y: this.floorY - 10 }, { vx: 0, vy: -26, life: 1.3, size: 0.8 });
          if (a.t >= a.dur) {
            a.stage = 2;
            a.t = 0;
            a.n = 1;
            this.puffAboveHead("excl", 1, { life: 0.7 });
          }
        } else {
          // up again, wobbling like jelly
          const k = Math.min(1, a.t / 1.1);
          c.melt = k >= 1 ? 0 : (a.n || 1) * Math.pow(2, -9 * k) * Math.cos(k * 11);
          if (k >= 1) {
            this.puffAboveHead("spark", 4, { life: 0.8, vy: -20 });
            this.setAct("happy", { dur: 1.6 });
          }
        }
        break;
      }
      case "glitch": {
        // the picture breaks up for a moment; then it is somewhere else
        c.glitch = 1;
        if (this.rng() < dt * 22) {
          this.spawn("spark", this.catToWorld((this.rng() - 0.5) * 140, -this.rng() * 150), { vx: (this.rng() - 0.5) * 160, vy: (this.rng() - 0.5) * 160, life: 0.35, size: 0.7 });
        }
        if (a.t >= a.dur) {
          c.glitch = 0;
          this.poof(c.x, c.y - 70);
          const tx = this.randomFloorX(380);
          c.x = tx;
          c.dx = tx;
          this.face(this.rng() < 0.5 ? -1 : 1);
          this.poof(c.x, c.y - 70);
          this.setAct("alert", { dur: 1.1 });
        }
        break;
      }
      case "meh": {
        // ... one dot at a time
        const due = Math.min(3, Math.floor((a.t - 0.25) / 0.3) + 1);
        while (a.n < due) {
          const hd = this.catToWorld(c.pose.head[0], c.pose.head[1] - 78);
          this.spawn("dot", { x: hd.x + (a.n - 1) * 16, y: hd.y }, { vy: 0, life: 2.4 - a.n * 0.3, size: 0.8 });
          a.n++;
        }
        if (a.t >= a.dur) this.endAct();
        break;
      }
      case "typewatch":
      case "typehelp":
        if (a.t >= a.dur) {
          const still = this.time - this.lastTyping < 3.5 && this.time < this.typeSessionEnd;
          if (!still) {
            this.typeSessionEnd = this.time;
            const k = this.pick<ActKind>([["stretch", 1], ["yawn", 1], ["happy", 0.8]]);
            this.setAct(k, { dur: k === "stretch" ? 2.6 : 2.2 });
          } else if (a.k === "typewatch" && this.rng() < 0.4) this.setAct("typehelp", { dur: 1.6 + this.rng() * 1.2 });
          else this.setAct("typewatch", { dur: 2.5 + this.rng() * 3 });
        }
        break;
      case "skywatch": {
        // a swipe at what is drifting past every so often
        const round = Math.floor(a.t / 2.3);
        if (round > a.n) {
          a.n = round;
          if (this.weather && this.rng() < 0.5) {
            const paw = this.catToWorld(70, -230);
            this.spawn("spark", paw, { vx: (this.rng() - 0.5) * 60, vy: -30, life: 0.6, size: 0.6 });
          }
        }
        if (a.t >= a.dur) {
          if (this.rng() < 0.5) this.setAct("happy", { dur: 1.8 });
          else this.endAct();
        }
        break;
      }
      case "bow":
        if (a.t >= a.dur) {
          // ...and off it goes
          if (this.rng() < 0.5 && !this.restricted) this.startZoom();
          else this.startJump(c.perch > 0 ? 0 : c.facing * 90, 560, "");
        }
        break;
      case "pillow": {
        const p = this.plush;
        if (!p.present || p.mode !== "free") {
          this.think();
          break;
        }
        this.zTimer -= dt;
        if (this.zTimer <= 0) {
          this.zTimer = 1.2;
          const hd = c.pose.head;
          this.spawn("z", this.catToWorld(hd[0] + 14, hd[1] - 40), { vx: 14, vy: -22, life: 2.6, size: 0.8 + (Math.floor(a.t / 1.2) % 3) * 0.35, sw: 5, grow: 0.12 });
        }
        if (a.t >= a.dur) {
          // the pillow wakes up first and wriggles free
          if (p.resting) p.flopT = 3.2;
          this.setAct("stretch", { dur: 3.4, then: "groom" });
        }
        break;
      }
      case "highfive": {
        const p = this.plush;
        if (a.stage === 0 && a.t > 0.75) {
          a.stage = 1;
          const m = this.catToWorld(76, -70);
          this.spawn("heart", m, { vy: -60, vx: 20, life: 1, size: 0.8 });
          this.spawn("heart", m, { vy: -50, vx: -20, life: 1, size: 0.8 });
        }
        if (a.t >= a.dur) {
          if (p.over?.anim === "highfive") p.over = null;
          this.setAct("happy", { dur: 1.8 });
          this.hearts(2);
        }
        break;
      }
      case "held":
        break;
    }
  }

  /** Little mood signals while the cat is just hanging around. */
  private idleFlavour(dt: number): void {
    this.moodTimer -= dt;
    if (this.moodTimer > 0) return;
    const m = this.mood;
    const r = this.rng();
    if (m === "tired") {
      this.moodTimer = 5 + this.rng() * 3;
      this.puffAboveHead("sweat", 1, { life: 1.2 });
    } else if (m === "happy") {
      this.moodTimer = 4 + this.rng() * 3;
      this.puffAboveHead(r < 0.5 ? "note" : "heart", 1, { sw: 6 });
    } else if (m === "sleepy") {
      this.moodTimer = 6 + this.rng() * 4;
      this.emote("z", 1.8);
    } else {
      this.moodTimer = 9 + this.rng() * 8;
      if (r < 0.25) this.emote("fish", 2.2);
      else if (r < 0.5) this.emote("quest", 1.6);
    }
  }

  /** Reactions to the pointer: it notices you coming, purrs when hovered, gets a start when you whip past. */
  private reactToCursor(dt: number): void {
    const c = this.cat;
    if (c.held || c.airborne || c.surface !== "floor" || this.restricted) return;
    const live = this.time - this.cursorSeen < 0.6;
    if (!live) {
      this.hoverT = 0;
      return;
    }
    const k = c.act.k;
    const idle = k === "sit" || k === "lie" || k === "loaf" || k === "alert" || k === "look" || k === "tilt" || k === "doze";
    const calm = idle || k === "groom";
    const b = this.catBox();
    const over = this.cursor.x >= b.x0 && this.cursor.x <= b.x1 && this.cursor.y >= b.y0 && this.cursor.y <= b.y1;
    if (over && idle && this.cursorSpeed < 500) {
      this.hoverT += dt;
      if (this.hoverT > 1.1) {
        this.hoverT = -10;
        this.setAct("purr", { dur: 3.2 });
        this.hearts(2);
      }
    } else if (!over) {
      this.hoverT = this.hoverT > 0 ? 0 : Math.min(0, this.hoverT + dt);
    }

    const dx = this.cursor.x - c.x;
    const adx = Math.abs(dx);
    const lowArea = this.cursor.y > this.h - 420;
    // a quick sweep right past it: a fright
    if (this.cursorSpeed > 2600 && adx < 300 && (calm || k === "walk") && this.time - this.lastStartle > 25 && lowArea) {
      this.lastStartle = this.time;
      this.puffAboveHead("excl", 1, { life: 0.8 });
      this.face(-dx);
      this.setAct("startle", { dur: 0.75 });
      return;
    }
    // the pointer sitting low enough to reach: stalk it and pounce
    const reachable = this.cursor.y < this.floorY - 10 && this.floorY - this.cursor.y < 320 && this.cursor.x > 20 && this.cursor.x < this.w - 20;
    if (reachable && !over && adx > 60 && adx < 700 && this.cursorSpeed < 1500) this.cursorZoneT += dt;
    else this.cursorZoneT = 0;
    const roaming = k === "walk" && !c.act.track && !c.act.then;
    if (this.cursorZoneT > 0.9 && (calm || roaming) && !c.carrying && !c.hugging && this.time - this.lastHunt > 14) {
      this.cursorZoneT = 0;
      if (this.rng() < 0.6) {
        this.startHunt();
        return;
      }
      this.lastHunt = this.time - 8;
    }
    // a pointer darting about close by is prey
    if (this.cursorSpeed > 900 && adx < 650 && adx > 120 && calm && lowArea && this.time - this.lastHunt > 25) {
      this.startHunt();
      return;
    }
    // the pointer wanders up to it: look, tilt the head, bat at it, or wander over
    const nearY = Math.abs(this.cursor.y - (c.y - 70)) < 230;
    if (!over && adx < 280 && nearY && calm && this.time > this.lastNear) {
      this.lastNear = this.time + 6 + this.rng() * 6;
      this.face(dx);
      const pick = this.pick<string>([
        ["alert", 1.2],
        ["tilt", 1.5],
        ["swat", adx < 190 ? 1.2 : 0],
        ["approach", adx > 150 ? 1.6 : 0],
        ["sniff", 0.6],
      ]);
      switch (pick) {
        case "alert":
          this.setAct("alert", { dur: 1.6 });
          this.puffAboveHead("quest", 1, { life: 1.2 });
          break;
        case "tilt":
          this.setAct("tilt", { dur: 2.2 });
          break;
        case "swat":
          this.setAct("swat", { dur: 1.5, then: "idle" });
          break;
        case "approach":
          this.setAct("walk", { tx: this.cursor.x - Math.sign(dx) * 105, speed: WALK * 1.5, then: "tilt" });
          break;
        default:
          this.setAct("sniff", { dur: 1.4 });
      }
    }
  }
  private watchCursor(allowed: boolean): void {
    if (!allowed) return;
    const c = this.cat;
    const dx = this.cursor.x - c.x;
    const dy = this.cursor.y - c.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) < 420 && Math.abs(dy) < 360) this.face(dx);
  }

  private arrive(a: Act): void {
    const c = this.cat;
    switch (a.then) {
      case "stalk": {
        this.face(this.plush.x - c.x);
        this.setAct("stalk", { dur: 0.9 + this.rng() * 0.8 });
        break;
      }
      case "grabnow":
        this.face(this.plush.x - c.x);
        this.setAct("grab", { dur: 0.6 });
        break;
      case "lizardgrab": {
        const L = this.lizard;
        if (!L || L.held || L.carried) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardgrab"), 40, this.w - 40);
        c.dx = c.x;
        // same sniff-and-scoop beat as picking up the bunny
        this.setAct("sniff", { dur: 0.55, then: "lizardpickup" });
        break;
      }
      case "lizardsniff": {
        const L = this.lizard;
        if (!L || L.held || L.carried) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardsniff"), 40, this.w - 40);
        c.dx = c.x;
        this.setAct("sniff", { dur: 1.6 + this.rng() * 1.2 });
        this.lizardQuest(1.1);
        this.lizardHearts(1);
        break;
      }
      case "lizardpaw": {
        const L = this.lizard;
        if (!L || L.held || L.carried || L.riding) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardpaw"), 40, this.w - 40);
        c.dx = c.x;
        this.setAct("groundpaw", { dur: 1.25, then: "lizardpawhit", stage: 0 });
        break;
      }
      case "lizardsitby": {
        const L = this.lizard;
        if (!L || L.held || L.carried || L.riding) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardsitby"), 40, this.w - 40);
        c.dx = c.x;
        this.setAct(this.rng() < 0.5 ? "sit" : "loaf", { dur: 3.5 + this.rng() * 4 });
        this.lizardHearts(2);
        break;
      }
      case "lizardnudge": {
        const L = this.lizard;
        if (!L || L.held || L.carried || L.riding) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardnudge"), 40, this.w - 40);
        c.dx = c.x;
        this.setAct("groundpaw", { dur: 1.05, then: "lizardnudgehit", stage: 0 });
        break;
      }
      case "lizardnuzzle": {
        const L = this.lizard;
        if (!L || L.held || L.carried || L.riding) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardnuzzle"), 40, this.w - 40);
        c.dx = c.x;
        this.zTimer = 0.15;
        this.setAct("floornuzzle", { dur: 2.8 + this.rng() * 1.6, n: 0 });
        break;
      }
      case "lizardlick": {
        const L = this.lizard;
        if (!L || L.held || L.carried || L.riding) {
          this.think();
          break;
        }
        this.face(L.x - c.x);
        c.x = clamp(L.x - c.facing * this.lizardStandGap("lizardlick"), 40, this.w - 40);
        c.dx = c.x;
        this.zTimer = 0.2;
        this.setAct("backlick", { dur: 3.2 + this.rng() * 1.4, n: 0 });
        break;
      }
      case "lizardcarrydone":
        this.continueLizardCarry(a.n || 0);
        break;
      case "alert":
        this.setAct("alert", { dur: 1.8 });
        break;
      case "zoom":
        if (a.n > 0) {
          const tx = this.randomFloorX(300);
          this.face(tx - c.x);
          this.setAct("walk", { tx, speed: RUN, then: "zoom", n: a.n - 1 });
        } else {
          // a skid and a hop to finish
          this.startJump(c.facing * 110, 520, "");
        }
        break;
      case "sniffstop":
        this.setAct("sniff", { dur: 1.2 + this.rng() * 0.8, n: a.n - 1, then: a.n > 1 ? "sniffwalk" : "" });
        break;
      case "tilt":
        this.setAct("tilt", { dur: 2.2 });
        break;
      case "carrydone":
        this.setAct("carrysit", { dur: 1.1 });
        break;
      case "perchjump":
        this.perchJump();
        break;
      case "waitspot":
        this.face(this.rng() < 0.5 ? 1 : -1);
        this.setAct("loaf", { dur: 10 + this.rng() * 6 });
        break;
      case "typewatch":
        this.face(this.cursor.x > -5000 ? this.cursor.x - c.x : c.facing);
        this.setAct("typewatch", { dur: 3 + this.rng() * 3 });
        break;
      case "nuzzle":
      case "lick":
      case "boop":
      case "tailtease":
      case "loafride":
      case "bellyride":
      case "sitwith":
      case "highfive":
      case "pillow":
        this.startWithPlush(a.then);
        break;
      case "ridedone": {
        // a gentle shrug tips the passenger off
        const p = this.plush;
        const m = this.catToWorld(-10, -100);
        c.carrying = false;
        p.mode = "free";
        p.resting = false;
        p.x = clamp(m.x, 40, this.w - 40);
        p.y = Math.min(this.floorY, m.y);
        p.vx = -c.facing * 150;
        p.vy = -300;
        p.vrot = -c.facing * 380;
        p.rot = 0;
        p.over = null;
        this.hearts(2);
        this.playPlan = "random";
        this.setAct("happy", { dur: 2 });
        break;
      }
      default:
        this.endAct();
    }
  }

  private afterPounce(): void {
    const c = this.cat;
    const p = this.plush;
    if (p.mode !== "free") {
      this.think();
      return;
    }
    const d = Math.abs(p.x - c.x);
    if (d > 200) {
      this.startPlay("random", true);
      return;
    }
    this.face(p.x - c.x);
    // landed right by it: sometimes a nose boop instead of picking it up
    if (this.playPlan === "random" && this.rng() < 0.35 && this.approachPlush("boop", BOOP_GAP)) return;
    this.setAct("grab", { dur: 0.6 });
  }

  private startCarry(): void {
    let tx: number;
    if (this.playPlan === "fetch") {
      tx = clamp(this.lastPointerX, 160, this.w - 160);
    } else if (this.playPlan === "rescue") {
      // back to where they were
      tx = clamp(this.rescueHome, 120, this.w - 120);
      this.setAct("walk", { tx, speed: CARRY * 1.3, then: "carrydone" });
      return;
    } else {
      tx = this.randomFloorX(this.playPlan === "ride" ? 420 : 260);
    }
    if (this.playPlan === "ride") {
      // hop on: the plush rides on the cat's back
      this.setAct("walk", { tx, speed: 82, then: "ridedone" });
      return;
    }
    this.setAct("walk", { tx, speed: CARRY, then: "carrydone" });
  }

  /** Flick the bunny from the mouth up onto the head and show it off. */
  private startWear(): void {
    const c = this.cat;
    if (!c.carrying) return;
    c.carryStyle = "head";
    const hd = c.pose.head;
    this.spawn("note", this.catToWorld(hd[0], hd[1] - 90), { vy: -40, life: 1, size: 0.9 });
    this.setAct("proud", { dur: 4 + this.rng() * 3 });
  }

  private finishCarry(): void {
    const c = this.cat;
    if (!c.carrying) {
      this.think();
      return;
    }
    if (this.playPlan === "rescue") {
      // safe and sound: set it down and keep it company
      this.dropPlush(0.4);
      this.hearts(2);
      this.playPlan = "random";
      this.setAct("sit", { dur: 1.2, then: "socialise" });
      return;
    }
    if (this.playPlan === "fetch") {
      this.dropPlush(0.4);
      this.setAct("happy", { dur: 2.2 });
      this.hearts(3);
      this.playPlan = "random";
      return;
    }
    const choice = this.playPlan === "hug" ? "hug" : this.pick<string>([["drop", 1.2], ["wear", 1.6], ["hug", 1.2], ["shake", 1.2]]);
    if (choice === "drop") {
      // set it down neatly and keep it company
      this.dropPlush(0.4);
      this.setAct("sit", { dur: 1.6, then: this.rng() < 0.6 ? "socialise" : "" });
    } else if (choice === "shake") {
      this.setAct("shake", { dur: 1.1 + this.rng() * 0.6 });
    } else if (choice === "wear") {
      this.startWear();
    } else {
      c.carrying = false;
      c.hugging = true;
      this.plush.mode = "hugged";
      this.hearts(3);
      this.setAct("hug", { dur: 14 + this.rng() * 18, n: 4 + this.rng() * 4 });
    }
    this.playPlan = "random";
  }

  /** Let go of a carried plush: set down from the mouth, or it hops off the cat's head / back. */
  private dropPlush(speed: number): void {
    const c = this.cat;
    const p = this.plush;
    if (!c.carrying) return;
    const style = c.carryStyle;
    const hd = c.pose.head;
    const m = style === "head" ? this.catToWorld(hd[0], hd[1] - 40) : style === "back" ? this.catToWorld(-10, -100) : this.catToWorld(76, -22);
    c.carrying = false;
    c.carryStyle = "mouth";
    p.mode = "free";
    p.resting = false;
    p.x = clamp(m.x, 40, this.w - 40);
    p.y = Math.min(this.floorY, m.y);
    p.rot = 0;
    p.over = null;
    if (style === "mouth") {
      p.vx = c.facing * 70 * speed;
      p.vy = -140 * speed;
      p.vrot = c.facing * 60;
    } else {
      // a little jump down, landing on its feet
      p.vx = c.facing * 150;
      p.vy = -420;
      p.vrot = 0;
      p.over = { anim: "hop", t: 0, dur: 99 };
    }
    this.updateAnimName();
  }

  private releaseHug(): void {
    const c = this.cat;
    const p = this.plush;
    if (!c.hugging) return;
    c.hugging = false;
    p.mode = "free";
    p.resting = true;
    p.x = clamp(c.x + c.facing * 100 * U, 50, this.w - 50);
    p.y = this.floorY;
    p.vx = p.vy = p.vrot = 0;
    p.rot = 0;
    this.updateAnimName();
  }

  /* -------------------------------------------------------------- patrol */
  private updatePatrol(dt: number): void {
    const c = this.cat;
    const a = c.act;
    const d = a.speed * dt;
    const f = c.facing;
    const [tx, ty] = TANGENT[c.surface];
    c.x += tx * f * d;
    c.y += ty * f * d;
    c.ph += d * 0.09;
    const W = this.w;
    const FY = this.floorY;
    const to = (s: Surface, x: number, y: number) => {
      c.surface = s;
      c.x = x;
      c.y = y;
      if (s !== "floor") a.n += 1;
    };
    switch (c.surface) {
      case "floor":
        if (f === 1 && c.x > W - EDGE) to("right", W - 1, FY);
        else if (f === -1 && c.x < EDGE) to("left", 1, FY);
        break;
      case "right":
        if (f === 1 && c.y < EDGE) to("ceiling", W - 1, 1);
        else if (f === -1 && c.y > FY) to("floor", W - EDGE, FY);
        break;
      case "ceiling":
        if (f === 1 && c.x < EDGE) to("left", 1, 1);
        else if (f === -1 && c.x > W - EDGE) to("right", W - 1, 1);
        break;
      case "left":
        if (f === 1 && c.y > FY) to("floor", EDGE, FY);
        else if (f === -1 && c.y < EDGE) to("ceiling", 1, 1);
        break;
    }
    // done after coming back down onto the floor
    if (c.surface === "floor" && a.n >= 3) {
      c.x = clamp(c.x, 40, W - 40);
      this.setAct("alert", { dur: 1.4, then: "groom" });
    }
  }

  /* -------------------------------------------------------------- plush */
  private updatePlush(dt: number): void {
    const p = this.plush;
    const c = this.cat;
    if (!p.present) return;
    p.animT += dt;

    if (p.mode === "carried" || p.mode === "hugged") {
      p.anim = p.mode === "carried" ? (c.carryStyle !== "mouth" ? (c.act.k === "loafride" || c.act.k === "bellyride" ? "hug" : "ride") : c.act.k === "shake" ? "tumble" : "limp") : "hug";
      this.applyPlushTarget(dt, 0);
      return;
    }
    if (p.mode === "held") {
      p.anim = "tumble";
      p.rot = 0;
      this.applyPlushTarget(dt, 0);
      return;
    }

    // delayed hop after a poke
    if (p.pendingHop >= 0) {
      p.pendingHop -= dt;
      if (p.pendingHop < 0) {
        p.pendingHop = -1;
        p.vy = p.hopVy;
        p.hopVy = -620;
        p.vx = p.hopVx ?? (this.rng() - 0.5) * 120;
        p.hopVx = null;
        p.vrot = 0;
        p.rot = 0;
        p.resting = false;
        p.stage = "air";
        p.over = { anim: "hop", t: 0, dur: 99 };
      }
    }

    // snuggling only lasts while the cat is snuggling too
    if (p.over && (p.over.anim === "snug" || p.over.anim === "lean")) {
      const k = c.act.k;
      if (k !== "nuzzle" && k !== "lick" && k !== "sitwith") p.over = null;
    }
    if (p.over) {
      const k = c.act.k;
      const o = p.over.anim;
      if ((o === "sleep" && k !== "pillow") || (o === "highfive" && k !== "highfive") || (o === "boop" && k !== "boop") || (o === "catch" && k !== "tailtease")) p.over = null;
    }

    const upright = Math.abs(p.rot) < 20;

    // the cat dashing right past: the draught makes it sway
    if (p.resting && upright && !p.over && p.pendingHop < 0 && c.v > 220 && !c.airborne && c.surface === "floor" && Math.abs(c.x - p.x) < 60 && this.time - this.lastBlown > 3) {
      this.lastBlown = this.time;
      p.side = -c.facing;
      p.over = { anim: "lean", t: 0, dur: 0.7 };
    }

    // flopped over for a while: slowly rolls back up onto its bottom
    let rolling = false;
    if (p.resting && !upright && p.pendingHop < 0 && c.act.k !== "pillow") {
      p.flopT += dt;
      rolling = p.flopT > 3.2;
      if (rolling) p.rot -= Math.sign(p.rot) * Math.min(Math.abs(p.rot), 260 * dt);
    } else p.flopT = 0;

    if (!p.resting && p.pendingHop < 0) {
      p.vy += G_PLUSH * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      const margin = 34;
      if (p.x < margin || p.x > this.w - margin) {
        // thrown at a screen edge: it bounces back off, spinning and squashing on impact
        const side = p.x < margin ? 1 : -1;
        const speed = Math.abs(p.vx);
        p.x = side > 0 ? margin : this.w - margin;
        p.vx = side * speed * 0.85;
        p.vrot += -side * Math.min(700, speed * 0.3);
        p.vel[0] += Math.min(6, 1 + speed * 0.003);
        p.vel[2] += -side * Math.min(60, speed * 0.04);
      }
      if (p.y < 90) {
        p.y = 90;
        p.vy = Math.abs(p.vy) * 0.6;
      }
      if (p.y >= this.floorY) {
        p.y = this.floorY;
        if (Math.abs(p.vy) > 260) {
          p.vel[0] += Math.min(4, 0.5 + Math.abs(p.vy) * 0.002);
          p.vy = -p.vy * 0.55;
          p.vx *= 0.78;
          p.vrot *= 0.6;
          if (p.over?.anim === "hop") p.over = { anim: "hop", t: 0, dur: 0.16 };
          p.stage = "land";
        } else {
          p.vy = 0;
          p.vx *= 1 - Math.min(1, 7 * dt);
          p.vrot *= 1 - Math.min(1, 9 * dt);
          if (Math.abs(p.vx) < 14 && Math.abs(p.vrot) < 30) {
            p.vx = 0;
            p.vrot = 0;
            p.resting = true;
            const r = (((p.rot % 360) + 360) % 360);
            const upright = r < 60 || r > 300;
            p.rot = upright ? (r > 300 ? r - 360 : r) : r < 180 ? r : r - 360;
            if (p.over?.anim === "hop") p.over = null;
          }
        }
      } else {
        p.stage = "air";
      }
    } else if (p.resting && !rolling) {
      // settle towards lying (rot +-90) or upright (rot 0)
      const lying = Math.abs(p.rot) > 55;
      const target = lying ? (p.rot > 0 ? 90 : -90) : 0;
      p.rot += (target - p.rot) * Math.min(1, dt * 12);
    }

    if (p.over) {
      p.over.t += dt;
      if (p.over.t >= p.over.dur && p.pendingHop < 0) p.over = null;
    }

    // secret life while the cat is not looking
    this.plushSecret -= dt;
    if (this.plushSecret <= 0) {
      this.plushSecret = 14 + this.rng() * 22;
      const asleep = c.act.k === "sleep" || c.act.k === "hug";
      if (p.resting && Math.abs(p.rot) < 20 && !p.over && asleep && c.surface === "floor") {
        p.over = { anim: "dance", t: 0, dur: 3.2 };
        this.spawn("note", { x: p.x + 16, y: p.y - 80 * U }, { vy: -40, vx: 18, life: 1.6 });
        this.spawn("note", { x: p.x - 16, y: p.y - 70 * U }, { vy: -34, vx: -16, life: 1.8 });
      }
    }

    this.updatePlushWalk(dt);

    // little fidgets while it sits about: a stretch, a look round, washing its face, a shimmy
    this.plushFidgetT -= dt;
    if (this.plushFidgetT <= 0) {
      this.plushFidgetT = 7 + this.rng() * 12;
      const calm =
        p.mode === "free" && p.resting && Math.abs(p.rot) < 20 && !p.over && p.pendingHop < 0 && p.walkTo === null && !WITH_PLUSH.includes(c.act.k) && c.act.k !== "sleep" && c.act.k !== "hug";
      if (calm) {
        const k = this.pick<PlushAnim>([["stretch", 1.2], ["look", 1.6], ["wash", 1.2], ["wiggle", 1]]);
        p.over = { anim: k, t: 0, dur: k === "look" ? 3.4 : k === "stretch" ? 2.4 : 2.2 };
      }
    }

    // pick the pose
    let anim: PlushAnim;
    if (p.over) anim = p.over.anim;
    else if (!p.resting) anim = Math.abs(p.vrot) > 120 ? "tumble" : "hop";
    else if (Math.abs(p.rot) > 55) anim = "flop";
    else if (p.walkTo !== null) anim = "walk";
    else if (this.cat.act.k === "sleep" && Math.abs(c.x - p.x) < 340) anim = "sleep";
    else anim = "sit";
    if (anim !== p.anim) {
      p.anim = anim;
      p.animT = 0;
    }
    this.applyPlushTarget(dt, p.over?.t ?? 0);
  }

  /**
   * Layer some life onto the pose's tail: an extra sway whose speed, size and resting angle glide towards new
   * random values every few seconds, the pose's own sway scaled up or down, and now and then a flick.
   */
  private varyTail(tail: number[], anim: CatAnim, dt: number): void {
    const v = this.tailVar;
    const sitting = anim === "sit" || anim === "loaf" || anim === "lie" || anim === "alert" || anim === "tilt" || anim === "purr" || anim === "lookdown";
    v.next -= dt;
    if (v.next <= 0) {
      // new targets at uneven intervals: sometimes in quick succession, sometimes a long lazy spell
      v.next = this.rng() < 0.25 ? 0.6 + this.rng() * 0.9 : 1.5 + this.rng() * 4;
      // sitting about: now and then it taps the floor or lifts the tail up and down; otherwise a plain sway
      v.mode = sitting ? this.pick<"wave" | "tap" | "up">([["wave", 2], ["tap", 1], ["up", 1]]) : "wave";
      v.wTo = 0.9 + this.rng() * 5.1;
      v.ampTo = this.rng() < 0.3 ? 0 : 2 + this.rng() * 10;
      v.kTo = 0.5 + this.rng() * 1.1;
      v.offTo = (this.rng() - 0.5) * 18;
      if (v.mode === "up") {
        // lifted up and swung about, rather than hanging down
        v.offTo = 10 + this.rng() * 14;
        v.ampTo = 5 + this.rng() * 8;
      } else if (v.mode === "tap") {
        // quicker, smaller swings; the tip keeps knocking on the floor
        v.wTo = 2.2 + this.rng() * 2.4;
        v.ampTo = 2 + this.rng() * 4;
      }
    }
    const e = 1 - Math.exp(-dt * 0.9);
    v.w += (v.wTo - v.w) * e;
    v.amp += (v.ampTo - v.amp) * e;
    v.k += (v.kTo - v.k) * e;
    v.off += (v.offTo - v.off) * e;
    // two sways at incommensurate speeds, so the swing never repeats in a regular beat
    v.phase += v.w * dt;
    v.phase2 += v.w * 0.61 * dt;
    const wave = (Math.sin(v.phase) + 0.45 * Math.sin(v.phase2 * 2.7 + 1.3)) / 1.45;
    // calmer while asleep, and leave the tail-teasing game alone mostly
    const sleepy = anim === "sleep" || anim === "hug_sleep" || anim === "doze" || anim === "pillow";
    const m = sleepy ? 0.25 : anim === "tailtease" ? 0.4 : 1;
    tail[4] = tail[4] * (1 + (v.k - 1) * m) + v.amp * wave * m;
    tail[2] += v.off * m;
    if (v.mode === "tap" && sitting) {
      // knocks on the floor: the tip snaps down in short taps on top of the sway
      const tap = Math.pow(Math.max(0, Math.sin(v.phase * 1.7)), 3);
      tail[4] += -tap * 14 * m;
    }
    // the tip twitches at random moments: mostly small, now and then a bigger flick
    v.flick -= dt;
    if (v.flick <= 0) {
      v.flick = 1.8 + this.rng() * 6;
      if (m === 1 && this.rng() < 0.7) {
        const dir = this.rng() < 0.5 ? -1 : 1;
        const big = this.rng() < 0.3;
        this.tailImpulse += dir * (big ? 90 + this.rng() * 110 : 20 + this.rng() * 45);
      }
    }
  }

  /** Now and then the bunny waddles a little way along on its own (never while the cat has plans with it). */
  private updatePlushWalk(dt: number): void {
    const p = this.plush;
    const c = this.cat;
    const free = p.present && p.mode === "free" && p.resting && Math.abs(p.rot) < 20 && !p.over && p.pendingHop < 0;
    const busy = c.carrying || c.hugging || WITH_PLUSH.includes(c.act.k) || (c.act.k === "walk" && c.act.track) || c.act.k === "pillow";
    if (p.walkTo !== null) {
      const d = p.walkTo - p.x;
      if (!free || busy || Math.abs(d) < 2) {
        // arrived at a blanket: curl up underneath it
        const bl = this.decor.find((d) => d.kind === "blanket" && !d.carried && Math.abs(d.x - p.x) < d.w * 0.4);
        if (bl && free && !busy) {
          this.inBlanket = bl.id;
          this.blanketX0 = bl.x - bl.w / 2 + 10;
          this.blanketX1 = bl.x + bl.w / 2 - 10;
          p.over = { anim: "sleep", t: 0, dur: 12 + this.rng() * 10 };
          p.x = bl.x + (this.rng() - 0.5) * 20;
        }
        p.walkTo = null;
        this.plushWanderT = 30 + this.rng() * 50;
        return;
      }
      p.x += Math.sign(d) * Math.min(Math.abs(d), 34 * dt);
      return;
    }
    this.plushWanderT -= dt;
    if (this.plushWanderT > 0) return;
    this.plushWanderT = 8;
    if (!free || busy || this.restrictFlag) return;
    // sometimes pad over to a blanket and sleep under it
    const blankets = this.decor.filter((d) => d.kind === "blanket" && !d.carried && this.time >= d.born);
    if (blankets.length && this.rng() < 0.28) {
      const bl = blankets[Math.floor(this.rng() * blankets.length)];
      p.walkTo = clamp(bl.x, 60, this.w - 60);
      this.plushWanderT = 40;
      return;
    }
    if (this.dayPart() === "night" || c.act.k === "sleep") return;
    const dir = this.rng() < 0.5 ? -1 : 1;
    p.walkTo = clamp(p.x + dir * (60 + this.rng() * 180), 60, this.w - 60);
  }

  /** Crouch for `delay` seconds, then hop with horizontal speed `vx`. */
  private plushHop(vx: number, delay: number, vy = -620): void {
    const p = this.plush;
    p.over = { anim: "hop", t: 0, dur: delay };
    p.stage = "crouch";
    p.pendingHop = delay;
    p.hopVx = vx;
    p.hopVy = vy;
  }

  /** How fast the bunny is being waved about right now (px/s); zero once the grip has stopped moving. */
  private heldMotion(): { x: number; y: number } {
    const s = this.plushSamples;
    if (s.length < 2 || this.time - s[s.length - 1].t > 0.1) return { x: 0, y: 0 };
    return this.velocity(s);
  }

  private applyPlushTarget(dt: number, overT: number): void {
    const p = this.plush;
    void overT;
    const tgt = plushTarget(p.anim, { t: p.animT, stage: p.stage, side: p.side });
    let pose = tgt.pose;
    let zeta = 1;
    if (p.mode === "held") {
      // dangling from the grip: it swings back against the motion, its ears flap, and it stretches when moving fast
      const v = this.heldMotion();
      const vx = clamp(v.x, -1800, 1800);
      const vy = clamp(v.y, -1800, 1800);
      pose = {
        ...pose,
        sway: clamp(pose.sway - vx * 0.014, -28, 28),
        tilt: clamp(pose.tilt - vx * 0.008, -22, 22),
        squash: clamp(pose.squash - Math.abs(vy) * 0.00011, -0.22, 0.22),
        ears: [pose.ears[0] + vx * 0.007, pose.ears[1] + vx * 0.007],
      };
      // a looser spring: it overshoots and wobbles back
      zeta = 0.55;
    }
    p.pose = stepPlushSpring(p.pose, p.vel, pose, dt, zeta);
    p.eyes = tgt.eyes;
    p.mouth = tgt.mouth;
  }

  /* ------------------------------------------------------------ the tick */
  update(dtIn: number): void {
    const dt = Math.min(0.05, Math.max(0, dtIn));
    this.time += dt;
    const c = this.cat;

    this.updateCat(dt);
    this.updatePlush(dt);
    this.updatePresence(dt);
    this.updateHeldPerch(dt);
    this.updateTyping(dt);
    this.updateWeather(dt);
    this.updateEggs(dt);
    this.updateAmbient(dt);
    if (!this.waiting && this.cursorSeen > -900 && this.time - this.lastMove > WAIT_AFTER && this.time - this.typeSessionEnd > 20 && this.canSettle()) this.startWait();
    this.updateGreet();

    // the mood drifts now and then, which changes what it feels like doing
    this.moodDrift -= dt;
    if (this.moodDrift <= 0) {
      this.moodDrift = 50 + this.rng() * 70;
      const part = this.dayPart();
      this.mood =
        part === "night"
          ? this.pick<Mood>([["idle", 1], ["tired", 2], ["sleepy", 6]])
          : part === "evening"
            ? this.pick<Mood>([["idle", 4], ["happy", 1], ["tired", 2], ["sleepy", 2.5]])
            : part === "morning"
              ? this.pick<Mood>([["idle", 5], ["happy", 3], ["tired", 0.6], ["sleepy", 0.4]])
              : this.pick<Mood>([["idle", 6], ["happy", 2.4], ["tired", 0.8], ["sleepy", 0.6]]);
    }

    // curiosity after the plush was poked
    if (this.curiousAt > 0 && this.time >= this.curiousAt) {
      this.curiousAt = -1;
      if (this.plushAvailable() && !c.held && !c.airborne && c.surface === "floor" && !this.restricted) this.startPlay("random", true);
    }
    // the bunny was let go: fetch it, rescue it, or say hello, once it has landed
    if (this.dropPending && this.plush.mode === "free" && this.plush.resting) {
      this.dropPending = false;
      const thrown = this.fetchPending;
      this.fetchPending = false;
      this.onPlushDropped(thrown);
    }
    // while it is up in the air in the user's hand, the worried cat keeps watching it
    if (this.plush.mode === "held" && this.grabbedNear && c.act.k === "alert") {
      this.face(this.plush.x - c.x);
      if (Math.abs(this.plush.x - c.x) > 300 && !this.particles.some((q) => q.kind === "excl")) this.puffAboveHead("excl", 1, { life: 0.9 });
    }
    this.updateNearBunny(dt);

    this.reactToCursor(dt);

    // pose: damped springs chase the animation's target pose
    const tgt = catTarget(c.anim, { t: c.animT, ph: c.ph, air: c.air, jumpStage: c.jumpStage, v: c.v });
    this.varyTail(tgt.pose.tail, c.anim, dt);
    // lizard floor plays need a snappy settle so the paw / cheek land on the spine, not lag into a floor scrape
    const poseRate = c.anim === "groundpaw" || c.anim === "floornuzzle" || c.anim === "backlick" ? 2.4 : 1;
    c.pose = stepPoseSpring(c.pose, c.poseVel, tgt.pose, dt, poseRate);
    const noBlink = tgt.eyes === "closed" || tgt.eyes === "love";
    // the eyes follow the pointer when it is around
    if (this.time - this.cursorSeen < 0.6 && !c.held && (c.act.k === "sit" || c.act.k === "lie" || c.act.k === "loaf" || c.act.k === "alert" || c.act.k === "tilt" || c.act.k === "look")) {
      const rel = ((this.cursor.x - c.x) * c.facing) / 160;
      tgt.pose.look = 1 + clamp(rel, -1.5, 1.4);
    }
    c.eyes = c.blink > 0 && !noBlink ? "blink" : tgt.eyes;
    c.tongue = tgt.tongue;

    // the tail trails the body: braking / speeding up and landings flick it
    const dv = (c.v - this.lastVForTail) * c.facing;
    this.lastVForTail = c.v;
    stepTail(c.tail, c.pose.tail, dt, -dv * 2.2 + this.tailImpulse);
    this.tailImpulse = 0;

    // unroll after being a ball
    if (c.act.k !== "roll") {
      const n = Math.round(c.spin / 360);
      c.spin += (n * 360 - c.spin) * (1 - Math.exp(-dt * 9));
      if (Math.abs(c.spin - n * 360) < 0.4) c.spin = 0;
    }

    // display smoothing
    const kp = 1 - Math.exp(-dt * 16);
    if (c.held) {
      c.dx = c.x;
      c.dy = c.y;
    } else {
      c.dx += (c.x - c.dx) * kp;
      c.dy += (c.y - c.dy) * kp;
    }
    const wantRot = ROT[c.surface];
    let diff = ((wantRot - c.rot + 540) % 360) - 180;
    if (Math.abs(diff) < 0.2) diff = 0;
    c.rot += diff * (1 - Math.exp(-dt * 14));
    c.sx += (c.facing - c.sx) * (1 - Math.exp(-dt * 20));

    // particles + bubbles
    for (const q of this.particles) {
      q.life -= dt;
      q.vy += q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.size += q.grow * dt;
      if (q.kind === "bubble" && q.life <= 0) this.spawn("spark", { x: q.x, y: q.y }, { life: 0.3, size: 0.6, vy: 0 });
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }

  /** The bunny is always about: if it is ever gone, it is back (quietly sitting somewhere) a moment later. */
  private updatePresence(dt: number): void {
    if (this.plush.present) return;
    this.plushTimer -= dt;
    if (this.plushTimer <= 0) this.summonPlush(false, true);
  }

  /** The cat is free to go and see to the bunny. */
  private catFree(): boolean {
    const c = this.cat;
    return !c.held && !c.airborne && c.surface === "floor" && c.perch <= 0 && !c.carrying && !c.hugging && !this.restrictFlag && this.plain;
  }

  /** The bunny has landed after the user let go of it. */
  private onPlushDropped(thrown: boolean): void {
    const c = this.cat;
    const p = this.plush;
    const worried = this.grabbedNear;
    this.grabbedNear = false;
    // stop staring at the empty air
    if (c.act.k === "alert" && c.act.dur > 999) this.think();
    if (!this.catFree()) return;
    const d = Math.abs(p.x - c.x);
    if (worried && d > 260) {
      // its bunny has been taken away! after it, and bring it back
      this.waiting = false;
      this.face(p.x - c.x);
      this.puffAboveHead("excl", 1, { life: 0.9, size: 1.2 });
      this.puffAboveHead("sweat", 1, { life: 0.9 });
      this.setAct("alert", { dur: 0.35, then: "rescue" });
      return;
    }
    if (d < 260) {
      // put down right next to it: a friend!
      this.waiting = false;
      this.face(p.x - c.x);
      this.puffAboveHead("heart", 1, { life: 1, size: 0.8 });
      this.setAct("alert", { dur: 0.5, then: Math.abs(p.rot) < 25 ? "socialise" : "pickup" });
      return;
    }
    if (thrown) this.startPlay("fetch", true);
  }

  /** Walking past the bunny (or just sitting near it), now and then the cat stops for a bit of company. */
  private updateNearBunny(dt: number): void {
    this.nearCheck -= dt;
    if (this.nearCheck > 0) return;
    this.nearCheck = 1;
    const c = this.cat;
    const p = this.plush;
    const a = c.act;
    if (!this.catFree() || this.waiting || !this.plushAvailable() || Math.abs(p.rot) > 25 || p.over) return;
    if (this.time - this.lastPlay < 25 || Math.abs(p.x - c.x) > 170) return;
    const passing = (a.k === "walk" && !a.track && !a.then) || a.k === "patrol";
    const idle = ["sit", "look", "tilt", "stretch", "groom"].includes(a.k);
    if (!(passing ? this.rng() < 0.8 : idle && this.rng() < 0.35)) return;
    this.face(p.x - c.x);
    this.setAct("alert", { dur: 0.45, then: "socialise" });
  }

  /** The bunny has just landed out of nowhere: once the cat is free, it looks round and dashes over to pick it up. */
  private updateGreet(): void {
    if (this.greetUntil < 0) return;
    const p = this.plush;
    const c = this.cat;
    if (!p.present || this.time > this.greetUntil) {
      this.greetUntil = -1;
      return;
    }
    if (p.mode !== "free" || !p.resting || p.pendingHop >= 0) return;
    const busy = ["sleep", "hug", "jump", "patrol", "peek", "roll", "grab", "carrysit", "shake", "proud", "pillow", "highfive", "held", "startle", "splat", "hunt"];
    if (c.held || c.airborne || c.surface !== "floor" || c.carrying || c.hugging || this.restricted || busy.includes(c.act.k)) return;
    this.greetUntil = -1;
    p.sneakX = null;
    this.face(p.x - c.x);
    this.setAct("alert", { dur: 0.55, then: "greet" });
    this.puffAboveHead("excl", 1, { life: 0.8 });
  }

  /** The cat's origin in screen px, accounting for jumps. */
  catDrawPos(): { x: number; y: number } {
    const c = this.cat;
    return { x: c.dx, y: c.dy - (c.surface === "floor" ? c.z : 0) };
  }
}
