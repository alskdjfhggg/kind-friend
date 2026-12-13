import { memo, useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { PixelCat, PixelGlyph, PixelPlush, PixelPuddle, PixelShadow } from "./Sprites";
import { CandyArt, DecorArt, LizardArt } from "./Decor";
import { decorShapes, MENU_DECOR, xmasVariant, type DecorKind } from "../core/decor";
import { festive } from "../core/draw";
import { PX } from "../core/pixel";
import { catTarget, plushTarget, type CatAnim, type PlushAnim } from "../core/rig";
import { isTauri, setupOverlay, startDesktopWatch, startHitTesting, viewScale } from "../core/window";
import { U, type Clone, type World } from "../core/world";

interface StageProps {
  world: World;
  onQuit: () => void;
}

interface Press {
  target: "cat" | "plush" | "lizard";
  id: number;
  x: number;
  y: number;
  dragging: boolean;
}

const DRAG_PX = 6;

const DOUBLE_CLICK_MS = 340;
/** the bunny's double click is a bit more forgiving (Windows' own double click is about 500 ms) */
const BUNNY_DOUBLE_CLICK_MS = 600;

const MENU_HEIGHT = 88 + 7 * 34 + 14;
const WEB_MENU_HEIGHT = 9 * 43 + 24;

const QUIET_KEY = "deskpet.quiet";
const DECOR_KEY = "deskpet.decor";
const DECOR_NAMES: Record<DecorKind, string> = {
  tank: "Fish tank",
  bed: "Cat bed",
  tree: "Tree",
  tower: "Cat tower",
  garden: "Garden",
  flower: "Flower",
  blanket: "Blanket",
  xmas: "Merry Christmas",
};

/** How far a decor pops in / shrinks out (a temporary one grows and then withers away). */
function decorPop(born: number, die: number, now: number): number {
  const a = Math.min(1, Math.max(0, (now - born) / 0.45));
  const grow = a <= 0 ? 0 : a >= 1 ? 1 : 1 + 2.70158 * (a - 1) ** 3 + 1.70158 * (a - 1) ** 2;
  const out = Math.min(1, Math.max(0, (die - now) / 0.6));
  return Math.max(0, grow) * out;
}

/** particles with a second frame (flapping, tumbling, glowing): frames per second */
const FLIP: Record<string, number> = { butterfly: 7, petal: 3, leaf: 2.5, firefly: 1.5 };

const SNOW_W = 480;
const SNOW_H = 270;

/** No-signal television: fine irregular snow, with the odd row torn sideways. Redrawn every frame. */
function TvSnow({ t }: { t: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useRef<ImageData | null>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !ctx) return;
    if (canvas.width !== SNOW_W) {
      canvas.width = SNOW_W;
      canvas.height = SNOW_H;
      frame.current = ctx.createImageData(SNOW_W, SNOW_H);
    }
    const img = frame.current;
    if (!img) return;
    const d = img.data;
    let s = (Math.imul(Math.floor(t * 1000), 1664525) + 1013904223) >>> 0;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    // the whole picture breathes in brightness, the way a detuned set does
    const gain = 0.45 + rnd() * 0.9;
    const roll = Math.floor(t * (12 + (Math.floor(t * 3) % 5) * 9)) % SNOW_H;
    for (let y = 0; y < SNOW_H; y++) {
      const yy = (y + roll) % SNOW_H;
      for (let x = 0; x < SNOW_W; x++) {
        const n = rnd();
        let r: number;
        let g: number;
        let b: number;
        if (rnd() < 0.82) {
          const v = n * 255 * gain;
          r = g = b = v;
        } else {
          // a colour speck, not a stripe: each channel wanders off on its own
          r = rnd() * 255 * gain;
          g = rnd() * 255 * gain;
          b = rnd() * 255 * gain;
        }
        const i = (yy * SNOW_W + x) * 4;
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = b;
        d[i + 3] = 255;
      }
      // yank this row sideways: it is still snow, just out of sync
      if (rnd() < 0.02) {
        const shift = 8 + Math.floor(rnd() * SNOW_W * 0.4);
        const tmp = new Uint8ClampedArray(SNOW_W * 4);
        const base = yy * SNOW_W * 4;
        tmp.set(d.subarray(base, base + SNOW_W * 4));
        for (let x = 0; x < SNOW_W; x++) {
          const from = ((x + shift) % SNOW_W) * 4;
          const i = base + x * 4;
          d[i] = tmp[from];
          d[i + 1] = tmp[from + 1];
          d[i + 2] = tmp[from + 2];
          d[i + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  // a real set drops to black or blows out to white for a frame, at no fixed rhythm
  const drop = Math.sin(t * 17.3) > 0.985 || Math.sin(t * 41.7) > 0.992;
  const blow = !drop && Math.sin(t * 29.1) > 0.993;
  return (
    <>
      <canvas
        ref={ref}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          zIndex: 90,
          pointerEvents: "none",
        }}
      />
      {drop && <div style={{ position: "absolute", inset: 0, background: "#000", zIndex: 91, pointerEvents: "none" }} />}
      {blow && <div style={{ position: "absolute", inset: 0, background: "#fff", zIndex: 91, pointerEvents: "none" }} />}
    </>
  );
}

/** One cat of a swarm; it only redraws when its animation frame changes. */
const CloneCat = memo(function CloneCat({ anim, frame, v }: { anim: CatAnim; frame: number; v: number }) {
  const t = frame / 8;
  // marching: the stride follows the distance covered
  const tg = catTarget(anim, { t, ph: t * Math.abs(v) * 0.1, air: 0, jumpStage: "air", v: Math.abs(v) });
  return <PixelCat pose={tg.pose} eyes={frame % 29 === 0 ? "blink" : tg.eyes} tongue={tg.tongue} />;
});

const CloneBunny = memo(function CloneBunny({ anim, frame, muscle }: { anim: PlushAnim; frame: number; muscle: boolean }) {
  const t = frame / 8;
  const tg = plushTarget(anim, { t });
  return <PixelPlush pose={tg.pose} eyes={tg.eyes} mouth={tg.mouth} rot={0} shadow={false} muscle={muscle} />;
});

/** The muscle bunny swells with an overshoot, holds its pose, then deflates. */
function flexScale(t: number, dur: number, h: number): number {
  const top = Math.max(1.6, Math.min(4, (h * 0.46) / 120));
  const a = Math.min(1, Math.max(0, t / 0.5)) - 1;
  const grow = t >= 0.5 ? 1 : 1 + 2.70158 * a * a * a + 1.70158 * a * a;
  const out = Math.min(1, Math.max(0, (dur - t) / 0.7));
  const ease = out * out * (3 - 2 * out);
  return 1 + (top - 1) * Math.max(0, grow) * ease;
}

/** Pops in with an overshoot, shrinks away at the end. */
function popScale(cl: Clone, now: number): number {
  const a = (now - cl.born) / 0.38;
  if (a <= 0) return 0;
  const x = Math.min(1, a) - 1;
  const grow = a >= 1 ? 1 : 1 + 2.70158 * x * x * x + 1.70158 * x * x;
  const out = Math.min(1, Math.max(0, (cl.die - now) / 0.3));
  return Math.max(0, grow) * out;
}

export function Stage({ world, onQuit }: StageProps) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const press = useRef<Press | null>(null);
  const lastClick = useRef({ t: -1e9, x: 0, y: 0 });
  const lastPlushClick = useRef({ t: -1e9, x: 0, y: 0 });
  const lastRight = useRef({ t: -1e9, x: 0, y: 0 });
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const menuTimer = useRef<number | undefined>(undefined);
  const menuOpen = useRef(false);
  menuOpen.current = menu !== null;
  const [quiet, setQuiet] = useState(() => localStorage.getItem(QUIET_KEY) === "1");

  useEffect(() => {
    world.setQuiet(quiet);
    localStorage.setItem(QUIET_KEY, quiet ? "1" : "0");
  }, [world, quiet]);

  // animation loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!document.hidden) {
        world.update(dt);
        redraw();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [world]);

  // keep the world as big as the window
  useEffect(() => {
    const fit = () => world.setBounds(window.innerWidth / viewScale(), window.innerHeight / viewScale());
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [world]);

  // the background things the user picked come back where they were left
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DECOR_KEY);
      const saved = JSON.parse(raw ?? "[]");
      if (Array.isArray(saved) && !world.decor.some((d) => !d.temp)) world.importDecor(saved);
      // every time it is opened there is a Christmas tree (and everyone is in a Santa hat), unless one is already standing.
      // Put away from the menu it stays away until the next start-up, or until it turns up again as a random surprise.
      if (!world.hasXmas()) {
        world.addDecor("xmas", { v: xmasVariant(Math.random), x: world.w * (0.62 + Math.random() * 0.25) });
        localStorage.setItem(DECOR_KEY, JSON.stringify(world.exportDecor()));
      }
      world.ensureLizard();
    } catch {
      /* nothing saved */
    }
    world.onDecorChange = () => localStorage.setItem(DECOR_KEY, JSON.stringify(world.exportDecor()));
    return () => {
      world.onDecorChange = null;
    };
  }, [world]);

  // dragging a piece of decor along the floor
  const decorDrag = useRef<{ id: number; dx: number; x0: number; moved: boolean } | null>(null);
  const decorDown = (id: number, x: number) => (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const d = world.decor.find((q) => q.id === id);
    decorDrag.current = { id, dx: d ? d.x - (e.clientX / viewScale()) : 0, x0: e.clientX / viewScale(), moved: false };
    void x;
    setMenu(null);
  };
  const decorMove = (e: RPointerEvent<HTMLDivElement>) => {
    const dr = decorDrag.current;
    if (!dr) return;
    if (!dr.moved && Math.abs((e.clientX / viewScale()) - dr.x0) > DRAG_PX) dr.moved = true;
    if (dr.moved) world.moveDecor(dr.id, (e.clientX / viewScale()) + dr.dx);
  };
  const decorUp = (e: RPointerEvent<HTMLDivElement>) => {
    const dr = decorDrag.current;
    decorDrag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!dr) return;
    if (dr.moved) world.dropDecor(dr.id);
  };

  // pointer tracking (browser / dev mode; in Tauri the cursor is polled globally)
  useEffect(() => {
    const move = (e: PointerEvent) => {
      world.setCursor((e.clientX / viewScale()), (e.clientY / viewScale()));
      world.lastPointerX = (e.clientX / viewScale());
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [world]);

  // Tauri: full-screen overlay that is click-through except over the pets
  useEffect(() => {
    if (!isTauri()) return;
    let stop: (() => void) | undefined;
    let stopWatch: (() => void) | undefined;
    let cancelled = false;
    void setupOverlay()
      .then((overlay) => {
        if (!overlay || cancelled) return;
        world.setBounds(window.innerWidth, window.innerHeight);
        stop = startHitTesting(
          overlay,
          (x, y) => isOverInteractive(world, x, y),
          (x, y) => {
            world.setCursor(x, y);
            world.lastPointerX = x;
          },
          () => press.current !== null || menuOpen.current,
        );
        stopWatch = startDesktopWatch(overlay, {
          onFront: (l) => world.setLedge(l),
          watched: () => world.perchId,
          onWatched: (l) => world.setPerchLedge(l),
          onKeys: (n) => world.addKeys(n),
          wantWindows: () => world.wantsWindows,
          onWindows: (ls) => world.setWindows(ls),
        });
      })
      .catch((err: unknown) => console.error("初始化桌面覆盖层失败", err));
    return () => {
      cancelled = true;
      stop?.();
      stopWatch?.();
    };
  }, [world]);

  // the time of day (sleepy at night) and the season (what the weather brings)
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      world.setClock(d.getHours(), d.getMonth() + 1);
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [world]);

  // browser / dev mode: typing in the page counts as typing (in Tauri, keys are counted globally)
  useEffect(() => {
    if (isTauri()) return;
    const key = () => world.addKeys(1);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [world]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const down = (target: "cat" | "plush" | "lizard") => (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { target, id: e.pointerId, x: (e.clientX / viewScale()), y: (e.clientY / viewScale()), dragging: false };
    world.lastPointerX = (e.clientX / viewScale());
    setMenu(null);
  };

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p) return;
    if (!p.dragging) {
      if (Math.hypot((e.clientX / viewScale()) - p.x, (e.clientY / viewScale()) - p.y) < DRAG_PX) return;
      p.dragging = true;
      if (p.target === "cat") world.grabCat((e.clientX / viewScale()), (e.clientY / viewScale()));
      else if (p.target === "plush") world.grabPlush((e.clientX / viewScale()), (e.clientY / viewScale()));
      else world.grabLizard((e.clientX / viewScale()), (e.clientY / viewScale()));
    }
    if (p.target === "cat") world.moveHeld((e.clientX / viewScale()), (e.clientY / viewScale()));
    else if (p.target === "plush") world.movePlush((e.clientX / viewScale()), (e.clientY / viewScale()));
    else world.moveLizard((e.clientX / viewScale()), (e.clientY / viewScale()));
  };

  const up = (e: RPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!p) return;
    world.lastPointerX = (e.clientX / viewScale());
    if (p.dragging) {
      if (p.target === "cat") world.releaseCat();
      else if (p.target === "plush") world.releasePlush();
      else world.releaseLizard();
    } else if (p.target === "lizard") {
      // a tap: nothing special (calm lizard)
    } else if (p.target === "cat") {
      // a second click right after the first one: bunny time
      const now = performance.now();
      const last = lastClick.current;
      if (now - last.t < DOUBLE_CLICK_MS && Math.hypot((e.clientX / viewScale()) - last.x, (e.clientY / viewScale()) - last.y) < 24) {
        lastClick.current = { t: -1e9, x: 0, y: 0 };
        world.bunnyTime();
      } else {
        lastClick.current = { t: now, x: (e.clientX / viewScale()), y: (e.clientY / viewScale()) };
        world.petCat();
      }
    } else {
      // double-click the bunny: muscle flex
      // two clicks on the bunny (a little apart is fine): it always flexes
      const now = performance.now();
      const last = lastPlushClick.current;
      if (now - last.t < BUNNY_DOUBLE_CLICK_MS && Math.hypot((e.clientX / viewScale()) - last.x, (e.clientY / viewScale()) - last.y) < 60) {
        lastPlushClick.current = { t: -1e9, x: 0, y: 0 };
        world.flexBunny();
      } else {
        lastPlushClick.current = { t: now, x: (e.clientX / viewScale()), y: (e.clientY / viewScale()) };
        world.pokePlush();
      }
    }
  };

  const context = (e: React.MouseEvent) => {
    e.preventDefault();
    // two right-clicks in a row force a surprise
    const now = performance.now();
    const last = lastRight.current;
    if (now - last.t < 480 && Math.hypot((e.clientX / viewScale()) - last.x, (e.clientY / viewScale()) - last.y) < 40) {
      lastRight.current = { t: -1e9, x: 0, y: 0 };
      setMenu(null);
      world.forceEgg();
      return;
    }
    lastRight.current = { t: now, x: (e.clientX / viewScale()), y: (e.clientY / viewScale()) };
    setMenu({ x: (e.clientX / viewScale()), y: (e.clientY / viewScale()) });
  };

  const cat = world.cat;
  // height above whatever it is over: the window top once it is up there, else the floor
  const lift = cat.z >= cat.perch ? cat.z - cat.perch : cat.z;
  const plush = world.plush;
  const pos = world.catDrawPos();
  // carried over the top of a window: where it would land
  const over = world.heldLedge();
  const lie = Math.abs(Math.sin((plush.rot * Math.PI) / 180));
  const plushVisible = plush.present && (plush.mode === "free" || plush.mode === "held");
  const carry = cat.carrying;
  const hug = cat.hugging;
  const t = cat.animT;
  const catBox = world.catBox();
  const plushBox = world.plushBox();
  const snap = (v: number) => Math.round(v / PX) * PX;

  // surprises: size changes, melting (squashed flat, plus a puddle), glitching, a shaking screen
  const now = world.now;
  const size = cat.size;
  const melt = cat.melt;
  const glitch = cat.glitch;
  // melting: the cat sags and runs down through the floor line (clipped there) into a puddle
  const catScaleX = cat.sx * size * (1 + 0.5 * melt);
  festive.santa = world.hasXmas();
  // curled up in a bed: whatever sticks out past the bed walls is hidden (in the cat's own flipped space)
  let bedClip: string | undefined;
  if (world.bedK > 0.001) {
    const k = world.bedK;
    const x0 = pos.x - 3000 + (world.bedX0 - (pos.x - 3000)) * k;
    const x1 = pos.x + 3000 + (world.bedX1 - (pos.x + 3000)) * k;
    const sxv = Math.abs(cat.sx * size) < 0.08 ? 0.08 : cat.sx * size;
    const a = (x0 - pos.x) / sxv;
    const b = (x1 - pos.x) / sxv;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    bedClip = `polygon(${lo}px -4000px, ${hi}px -4000px, ${hi}px 4000px, ${lo}px 4000px)`;
  }
  const catScaleY = Math.max(0.05, size * (1 - 0.35 * melt));
  const sink = Math.max(0, melt) * 215;
  const peeking = cat.act.k === "melt" && melt > 0.97;
  const eyeLook = Math.max(-1, Math.min(1, (world.cursor.x - pos.x) / 240));
  const jx = glitch ? Math.round(Math.sin(now * 83) * 12 * glitch) : 0;
  const jy = glitch ? Math.round(Math.cos(now * 61) * 5 * glitch) : 0;
  const shake = world.shake;

  const web = !isTauri();
  const view = viewScale();
  // the menu and its button keep their real size however far the scene is shrunk
  const menuW = (web ? 180 : 190) / view;
  const menuH = (web ? WEB_MENU_HEIGHT : MENU_HEIGHT) / view;
  const menuStyle = menu
    ? { left: Math.max(8 / view, Math.min(menu.x, world.w - menuW)), top: Math.max(8 / view, Math.min(menu.y, world.h - menuH)), ...(view === 1 ? {} : { transform: `scale(${1 / view})`, transformOrigin: "0 0" }) }
    : undefined;

  const act = (fn: () => void) => () => {
    fn();
    setMenu(null);
  };

  return (
    <div
      className="stage"
      style={
        view === 1
          ? shake > 0.3
            ? { transform: `translate(${Math.round(Math.sin(now * 71) * shake)}px, ${Math.round(Math.cos(now * 53) * shake * 0.7)}px)` }
            : undefined
          : {
              // a phone: the whole scene is drawn at desktop size and shrunk to fit
              width: `${100 / view}%`,
              height: `${100 / view}%`,
              transformOrigin: "0 0",
              transform: `scale(${view})${shake > 0.3 ? ` translate(${Math.round(Math.sin(now * 71) * shake)}px, ${Math.round(Math.cos(now * 53) * shake * 0.7)}px)` : ""}`,
            }
      }
    >
      {/* the background: tank, bed, trees... (the pets are in front of all of it) */}
      {world.decor.map((d) => {
        if (now < d.born) return null;
        const k = d.temp ? decorPop(d.born, d.die, now) : decorPop(d.born, Infinity, now);
        if (k <= 0.001) return null;
        const frame = Math.floor(now * 8);
        const base: React.CSSProperties = {
          position: "absolute",
          left: 0,
          top: 0,
          width: 0,
          height: 0,
          transformOrigin: "0 0",
          // a flower the cat is bringing lies across its mouth: stem in the mouth, bloom out in front
          transform: d.carried
            ? `translate(${snap(d.x)}px, ${snap(d.y)}px) scale(${(d.dir ?? 1) * k}, ${k}) translate(-12px, 0) rotate(${90 + (d.tilt ?? 0)}deg)`
            : `translate(${snap(d.x)}px, ${snap(d.y)}px) scale(${k})`,
        };
        return (
          <div key={d.id}>
            <div style={{ ...base, zIndex: d.carried ? 6 : 0 }}>
              <DecorArt kind={d.kind} v={d.v} frame={frame} layer="back" />
              {!d.carried &&
                !d.temp &&
                decorShapes(d).map((s, i) => (
                  <div
                    key={i}
                    data-hit
                    onPointerDown={decorDown(d.id, d.x)}
                    onPointerMove={decorMove}
                    onPointerUp={decorUp}
                    onPointerCancel={decorUp}
                    onContextMenu={(e) => {
                      e.stopPropagation();
                      context(e);
                    }}
                    style={{ position: "absolute", left: s.x, top: s.y, width: s.w, height: s.h, borderRadius: s.round ? "50%" : 0, pointerEvents: "auto", cursor: "grab" }}
                  />
                ))}
            </div>
            {d.kind === "bed" && (
              <div style={{ ...base, zIndex: 5 }}>
                <DecorArt kind="bed" v={d.v} frame={0} layer="front" />
              </div>
            )}
            {d.kind === "blanket" && world.blanketK > 0.02 && (
              <div style={{ ...base, zIndex: 5, opacity: world.blanketK }}>
                <DecorArt kind="blanket" v={d.v} frame={0} layer="front" />
              </div>
            )}
          </div>
        );
      })}

      {world.candy && (
        <div
          className="actor"
          style={{
            transform: `translate(${snap(world.candy.x)}px, ${snap(world.candy.y)}px) scale(1.35)`,
            zIndex: 12,
            pointerEvents: "none",
          }}
        >
          <CandyArt />
        </div>
      )}

      {world.lizard && (
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            transformOrigin: "0 0",
            // mouthed / riding lizard sits with the cat; free lizard above decor
            zIndex: world.lizard.held ? 24 : world.lizard.carried || world.lizard.riding ? 5 : 9,
            transform: `translate(${snap(world.lizard.x)}px, ${snap(world.lizard.y)}px) rotate(${world.lizard.rot}deg) scale(${world.lizard.flip * 1.7 * world.lizard.scale}, ${1.7 * world.lizard.scale})`,
            pointerEvents: "none",
          }}
        >
          <LizardArt frame={Math.floor(world.lizard.t * 14)} moving={Math.round(world.lizard.moving * 4) / 4} eating={world.lizard.eating} />
        </div>
      )}

      {world.clones.map((cl) => {
        const k = popScale(cl, now);
        if (k <= 0) return null;
        return (
          <div
            key={cl.id}
            className="actor"
            style={{
              transform: `translate(${snap(cl.x)}px, ${snap(cl.y)}px) rotate(${cl.rot}deg) scale(${cl.facing * cl.scale * k}, ${cl.scale * k})`,
              zIndex: 1,
            }}
          >
            {cl.bunny ? (
              <CloneBunny anim={cl.panim} frame={Math.floor((now + cl.phase) * 8)} muscle={!!cl.muscle} />
            ) : (
              <CloneCat anim={cl.anim} frame={Math.floor((now + cl.phase) * 8)} v={cl.vx} />
            )}
          </div>
        );
      })}

      {cat.surface === "floor" && melt > 0.03 && (
        <div className="actor" style={{ transform: `translate(${snap(pos.x)}px, ${snap(pos.y)}px)`, zIndex: 4 }}>
          <PixelPuddle m={melt} t={Math.floor(now * 12) / 12} eyes={peeking ? 1 : 0} look={eyeLook} blink={now % 3.7 < 0.16} />
        </div>
      )}

      {plushVisible && (
        <div
          className="actor"
          style={{
            transform: `translate(${snap(plush.x)}px, ${snap(plush.y + 17 * U * lie)}px) scale(${plush.over?.anim === "flex" ? flexScale(plush.over.t, plush.over.dur, world.h) : 1})`,
            // in front of the cat while being nuzzled, used as a pillow or grabbing at the tail
            zIndex: plush.mode === "held" ? 20 : plush.over?.anim === "flex" ? 25 : cat.act.k === "nuzzle" || cat.act.k === "pillow" || cat.act.k === "tailtease" ? 4 : 2,
          }}
        >
          <PixelPlush
            pose={plush.pose}
            eyes={plush.eyes}
            mouth={plush.mouth}
            rot={plush.rot}
            shadow={plush.mode === "free" && plush.rot === 0}
            muscle={plush.over?.anim === "flex" || plush.anim === "flex"}
          />
        </div>
      )}

      <div
        className="actor"
        style={{
          transform: `translate(${snap(pos.x) + jx}px, ${snap(pos.y) + jy}px) rotate(${cat.rot}deg) scale(${catScaleX}, ${catScaleY})`,
          zIndex: cat.held ? 21 : 3,
          opacity: glitch > 0 && Math.sin(now * 37) < -0.35 ? 0.3 : 1,
          filter: glitch > 0 && Math.sin(now * 47) > 0.25 ? "invert(1)" : undefined,
          clipPath: bedClip,
        }}
      >
        {/* contact shadow stays on the surface while the cat jumps (pos is already lifted by z) */}
        <div style={{ clipPath: melt > 0.001 ? "inset(-700px -700px 0px -700px)" : undefined }}>
        <div style={{ transform: sink > 0.5 ? `translateY(${sink}px)` : undefined }}>
        {!cat.held && melt < 0.1 && (
          <div style={{ position: "absolute", left: 0, top: snap(lift) }}>
            <PixelShadow cx={cat.pose.body[0] + 4} rx={Math.max(30, 74 - lift * 0.12)} />
          </div>
        )}
        {over && (
          <div style={{ position: "absolute", left: 0, top: snap(over.y - pos.y), opacity: over.armed ? 1 : 0.45 }}>
            <PixelShadow cx={cat.pose.body[0] + 4} rx={60} />
          </div>
        )}
        <PixelCat
          pose={cat.pose}
          eyes={cat.eyes}
          tongue={cat.tongue}
          opts={{
            carry: carry && cat.carryStyle === "mouth" ? { pose: plush.pose, eyes: plush.eyes, mouth: plush.mouth, wobble: Math.sin(t * 5) * 7 } : undefined,
            ride: carry && cat.carryStyle === "back" ? { pose: plush.pose, eyes: plush.eyes, mouth: plush.mouth } : undefined,
            hat: carry && cat.carryStyle === "head" ? { pose: plush.pose, eyes: plush.eyes, mouth: plush.mouth } : undefined,
            hug: hug ? { pose: plush.pose, eyes: plush.eyes, mouth: plush.mouth } : undefined,
            tail: cat.tail,
            spin: cat.spin,
          }}
        />
        </div>
        </div>
      </div>

      {/* invisible grab areas: the pets themselves are canvases with transparent corners */}
      {plushBox && (
        <div
          className="grab hitbox"
          style={{ left: plushBox.x0, top: plushBox.y0, width: plushBox.x1 - plushBox.x0, height: plushBox.y1 - plushBox.y0, zIndex: plush.mode === "held" ? 22 : 5 }}
          onPointerDown={down("plush")}
          onPointerMove={move}
          onPointerUp={up}
          onContextMenu={context}
        />
      )}
      {(() => {
        const lb = world.lizardBox();
        if (!lb) return null;
        return (
          <div
            className="grab hitbox"
            data-hit
            style={{ left: lb.x0, top: lb.y0, width: lb.x1 - lb.x0, height: lb.y1 - lb.y0, zIndex: world.lizard?.held ? 25 : 10 }}
            onPointerDown={down("lizard")}
            onPointerMove={move}
            onPointerUp={up}
            onContextMenu={context}
          />
        );
      })()}
      <div
        className="grab hitbox"
        style={{ left: catBox.x0, top: catBox.y0, width: catBox.x1 - catBox.x0, height: catBox.y1 - catBox.y0, zIndex: cat.held ? 23 : 6 }}
        onPointerDown={down("cat")}
        onPointerMove={move}
        onPointerUp={up}
        onContextMenu={context}
      />

      {world.particles.map((q) => {
        const k = q.life / q.max;
        const wob = q.sw ? Math.sin(q.ph + (q.max - q.life) * 4) * q.sw : 0;
        return (
          <div
            key={q.id}
            className="particle"
            style={{ transform: `translate(${snap(q.x + wob)}px, ${snap(q.y)}px) translate(-50%, -50%)`, opacity: Math.min(1, k * 2.2) }}
          >
            <PixelGlyph name={FLIP[q.kind] && Math.floor((q.max - q.life) * FLIP[q.kind]) % 2 ? q.kind + "2" : q.kind} scale={Math.max(2, Math.min(6, Math.round(q.size * PX)))} />
          </div>
        );
      })}

      {web && !menu && (
        <button
          className="web-btn"
          data-hit
          aria-label="menu"
          style={{ top: 10 / view, right: 10 / view, transform: `scale(${1 / view})`, transformOrigin: "100% 0" }}
          onClick={() => setMenu({ x: world.w, y: 56 / view })}
        >
          ☰
        </button>
      )}

      {web && menu && <div className="menu-backdrop" onPointerDown={() => setMenu(null)} />}

      {menu && (
        <div
          className="menu"
          data-hit
          style={menuStyle}
          onPointerEnter={() => window.clearTimeout(menuTimer.current)}
          onPointerLeave={() => {
            // on a phone there is no pointer to leave: the menu stays until you tap elsewhere
            if (!web) menuTimer.current = window.setTimeout(() => setMenu(null), 1400);
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <button onClick={act(() => setQuiet((q) => !q))}>
            Quiet mode<span className="check">{quiet ? "✓" : ""}</span>
          </button>
          <hr />
          {MENU_DECOR.map((k) => (
            <button key={k} onClick={act(() => world.toggleDecor(k))}>
              {DECOR_NAMES[k]}
              <span className="check">{world.hasDecor(k) ? "✓" : ""}</span>
            </button>
          ))}
          <hr />
          {web ? <button onClick={act(() => world.forceEgg())}>Surprise!</button> : <button onClick={act(onQuit)}>Quit</button>}
        </div>
      )}

      {world.flash > 0.02 && <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: Math.min(1, world.flash * 0.9), pointerEvents: "none", zIndex: 70 }} />}

      {world.fx?.k === "static" && <TvSnow t={world.fx.t} />}

      {world.fx?.k === "disco" && (() => {
        const f = world.fx!;
        const fade = Math.min(1, f.t / 0.6, (f.dur - f.t) / 0.8);
        const beat = 0.65 + 0.35 * Math.abs(Math.sin(now * 5.2));
        return (
          <>
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 0,
                opacity: Math.max(0, fade) * beat,
                mixBlendMode: "screen",
                background: `conic-gradient(from ${(now * 70) % 360}deg at 50% 100%, rgba(255,70,150,.42), transparent 10%, rgba(70,170,255,.42) 22%, transparent 34%, rgba(255,230,90,.38) 46%, transparent 58%, rgba(90,255,170,.4) 70%, transparent 82%, rgba(255,70,150,.42))`,
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 0,
                opacity: Math.max(0, fade) * 0.5,
                mixBlendMode: "screen",
                background: `conic-gradient(from ${(-now * 55) % 360}deg at 50% 0%, rgba(120,90,255,.4), transparent 12%, rgba(255,120,60,.36) 28%, transparent 40%, rgba(60,255,220,.34) 56%, transparent 68%, rgba(255,90,200,.38) 82%, transparent 94%, rgba(120,90,255,.4))`,
              }}
            />
          </>
        );
      })()}

      {world.voidMode && (
        <div
          data-hit
          onPointerDown={(e) => {
            e.preventDefault();
            world.dismissVoid();
          }}
          onContextMenu={(e) => e.preventDefault()}
          style={{ position: "absolute", inset: 0, zIndex: 80, background: "#000", cursor: "pointer" }}
        >
          {/* two red eyes looking left and right, blinking */}
          {(() => {
            const look = Math.sin(now * 0.7) * 22;
            const blink = now % 3.4 < 0.16;
            const h = blink ? 4 : 14;
            const cy = world.h * 0.42;
            const cx = world.w * 0.5;
            return (
              <>
                <div
                  style={{
                    position: "absolute",
                    left: cx - 38 + look,
                    top: cy - h / 2,
                    width: 10,
                    height: h,
                    background: "#ff2a35",
                    boxShadow: "0 0 0 2px #1a0508",
                  }}
                />
                <div
                  style={{
                    position: "absolute",
                    left: cx + 28 + look,
                    top: cy - h / 2,
                    width: 10,
                    height: h,
                    background: "#ff2a35",
                    boxShadow: "0 0 0 2px #1a0508",
                  }}
                />
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}

/** Is the (window-relative) point over a pet, a menu or the task panel? */
function isOverInteractive(world: World, x: number, y: number): boolean {
  if (world.voidMode) return true;
  const pad = 6;
  const boxes = [world.catBox(), world.plushBox()];
  for (const b of boxes) {
    if (b && x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad) return true;
  }
  for (const el of document.querySelectorAll("[data-hit]")) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
  }
  return false;
}
