import { describe, expect, it } from "vitest";
import { bedSpec, gardenSpec, tankSetup, towerSpec, treeSpec, xmasSpec, xmasVariant } from "./decor";
import { World, type ActKind, type Surface } from "./world";
import {
  catTarget,
  initialCatPose,
  newPoseVel,
  newTail,
  plushTarget,
  stepPoseSpring,
  stepTail,
  tailChain,
  type CatAnim,
  type PlushAnim,
} from "./rig";

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DT = 1 / 30;

function run(world: World, seconds: number, each?: (w: World) => void): void {
  for (let i = 0; i < seconds / DT; i++) {
    world.update(DT);
    each?.(world);
  }
}

function finite(world: World): boolean {
  const c = world.cat;
  const p = world.plush;
  return [c.x, c.y, c.z, c.dx, c.dy, c.rot, p.x, p.y, p.rot, ...c.pose.body, ...c.pose.legs, ...c.pose.tail].every(Number.isFinite);
}

describe("world", () => {
  it("lives a long time without NaNs, leaving the screen, or getting stuck", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = new World(seeded(seed), 1280, 720);
      // surprises have their own tests; leave them out of the soak so it stays fast and fair
      w["eggMean"] = 1e12;
      const kinds = new Set<ActKind>();
      run(w, 600, (world) => {
        expect(finite(world)).toBe(true);
        // peeking deliberately slides ~22px past the screen edge so only the head shows
        const slack = world.cat.act.k === "peek" ? 30 : 1;
        expect(world.cat.x).toBeGreaterThanOrEqual(-slack);
        expect(world.cat.x).toBeLessThanOrEqual(world.w + slack);
        expect(world.plush.x).toBeGreaterThanOrEqual(0);
        expect(world.plush.x).toBeLessThanOrEqual(world.w);
        expect(world.plush.y).toBeLessThanOrEqual(world.floorY + 0.01);
        kinds.add(world.cat.act.k);
      });
      // a healthy variety of behaviours
      expect(kinds.size).toBeGreaterThanOrEqual(7);
    }
  }, 30000);

  it("plays with the plush: grabs it, carries it, then sets it down, wears it or hugs it", () => {
    const seen = { carried: false, hugged: false, worn: false, flung: false };
    for (const seed of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]) {
      const w = new World(seeded(seed), 1280, 720);
      w.command("play");
      let wasCarried = false;
      run(w, 90, (world) => {
        if (world.plush.mode === "carried") {
          seen.carried = true;
          wasCarried = true;
        }
        if (world.plush.mode === "hugged") seen.hugged = true;
        if (world.cat.carrying && world.cat.carryStyle === "head") seen.worn = true;
        if (wasCarried && world.plush.mode === "free" && Math.abs(world.plush.vx) > 300) seen.flung = true;
      });
      expect(finite(w)).toBe(true);
    }
    expect(seen.carried).toBe(true);
    expect(seen.hugged || seen.worn).toBe(true);
    // it is never thrown any more
    expect(seen.flung).toBe(false);
  });

  it("naps hugging the plush when asked", () => {
    const w = new World(seeded(21), 1280, 720);
    w.command("nap");
    let hugged = false;
    run(w, 60, (world) => {
      if (world.cat.hugging) hugged = true;
    });
    expect(hugged).toBe(true);
  });

  it("patrols the whole screen edge and comes back to the floor", () => {
    const w = new World(seeded(7), 1280, 720);
    w.command("patrol");
    const surfaces = new Set<Surface>();
    // run until the patrol act is over (the cat may well start another one afterwards)
    let done = false;
    for (let i = 0; i < 60 / DT && !done; i++) {
      w.update(DT);
      surfaces.add(w.cat.surface);
      done = w.cat.act.k !== "patrol";
    }
    expect(done).toBe(true);
    expect(surfaces.has("ceiling")).toBe(true);
    expect(surfaces.has("left") && surfaces.has("right")).toBe(true);
    expect(w.cat.surface).toBe("floor");
  });

  it("performs every new menu action without breaking", () => {
    const cmds = ["ride", "dance", "hunt", "roll", "splat", "tailchase", "belly", "peek", "knead", "scratch", "stretch", "play", "nap", "show", "summon"] as const;
    for (const cmd of cmds) {
      const w = new World(seeded(100), 1280, 720);
      w.setCursor(600, 400);
      w.command(cmd);
      const kinds = new Set<ActKind>();
      run(w, 40, (world) => {
        w.setCursor(600 + Math.sin(world.time) * 200, 600);
        expect(finite(world)).toBe(true);
        kinds.add(world.cat.act.k);
      });
      expect(w.cat.z).toBeGreaterThanOrEqual(0);
    }
  });

  it("shows ZZZ while asleep and hearts when petted a lot", () => {
    const w = new World(seeded(61), 1280, 720);
    w.command("nap");
    let z = false;
    run(w, 40, (world) => {
      if (world.particles.some((p) => p.kind === "z")) z = true;
    });
    expect(z).toBe(true);
    let hearts = false;
    for (let i = 0; i < 4; i++) {
      w.petCat();
      run(w, 0.3, (world) => {
        if (world.particles.some((p) => p.kind === "heart")) hearts = true;
      });
    }
    expect(hearts).toBe(true);
  });

  it("the bunny is always there, and does not hop about by itself", () => {
    let hops = 0;
    for (const seed of [71, 72, 73, 74]) {
      const w = new World(seeded(seed), 1280, 720);
      run(w, 0.5);
      expect(w.plush.present).toBe(true);
      let air = false;
      run(w, 1500, (world) => {
        const p = world.plush;
        expect(p.present).toBe(true);
        // count hops it takes while the cat is just idling around (nobody touching it)
        const k = world.cat.act.k;
        const idle = ["sit", "lie", "loaf", "groom", "look", "tilt", "doze", "sleep", "walk"].includes(k) && !world.cat.carrying;
        const flying = p.present && p.mode === "free" && !p.resting;
        if (flying && !air && idle) hops++;
        air = flying;
        expect(finite(world)).toBe(true);
      });
    }
    // 4 x 25 minutes of idling: now and then it hops, but not constantly
    expect(hops).toBeLessThan(22);
    // even if it is popped away, it is back a moment later
    const v = new World(seeded(72), 1280, 720);
    run(v, 1);
    v.dismissPlush();
    expect(v.plush.present).toBe(false);
    run(v, 60);
    expect(v.plush.present).toBe(true);
  }, 30000);

  const TOGETHER = ["nuzzle", "lick", "boop", "tailtease", "sitwith", "highfive", "pillow", "loafride", "grab", "stalk"];

  /** Pick the bunny up and put it down (gently) at x. */
  function dragPlush(w: World, x: number): void {
    w.grabPlush(w.plush.x, w.plush.y - 30);
    const x0 = w.plush.x;
    for (let i = 1; i <= 20; i++) {
      w.movePlush(x0 + ((x - x0) * i) / 20, w.floorY - 60);
      run(w, 0.05);
    }
    for (let i = 0; i < 6; i++) {
      w.movePlush(x, w.floorY - 60);
      run(w, 0.05);
    }
    w.releasePlush();
  }

  it("put the bunny down next to the cat and it comes to play", () => {
    let played = 0;
    for (const seed of [81, 82, 83, 84, 85]) {
      const w = new World(seeded(seed), 1280, 720);
      run(w, 4);
      w.cat.x = 900;
      w.cat.dx = 900;
      w.cat.act.dur = 0;
      run(w, 0.1);
      dragPlush(w, 760);
      let ok = false;
      run(w, 8, (world) => {
        if (TOGETHER.includes(world.cat.act.k) || world.cat.carrying) ok = true;
      });
      if (ok) played++;
    }
    expect(played).toBeGreaterThanOrEqual(4);
  }, 30000);

  it("take the bunny away from the cat and it runs after it and carries it back", () => {
    let rescued = 0;
    let worriedCount = 0;
    for (const seed of [91, 92, 93, 94, 95, 96, 97, 98]) {
      const w = new World(seeded(seed), 1280, 720);
      run(w, 4);
      w.cat.x = 400;
      w.cat.dx = 400;
      dragPlush(w, 520);
      run(w, 1.5);
      // now snatch it from beside the cat and drop it far away
      const home = w.cat.x;
      dragPlush(w, 1150);
      let worried = false;
      let carried = false;
      run(w, 25, (world) => {
        if (world.particles.some((q) => q.kind === "excl")) worried = true;
        if (world.cat.carrying) carried = true;
      });
      if (worried) worriedCount++;
      if (carried && Math.abs(w.plush.x - home) < 260) rescued++;
    }
    expect(worriedCount).toBeGreaterThanOrEqual(3);
    expect(rescued).toBeGreaterThanOrEqual(3);
  }, 30000);

  it("jumps to different heights", () => {
    const heights: number[] = [];
    for (const seed of [101, 102, 103, 104, 105, 106]) {
      const w = new World(seeded(seed), 1280, 720);
      let top = 0;
      run(w, 600, (world) => {
        const c = world.cat;
        if (c.airborne && c.perch === 0 && !c.held) top = Math.max(top, c.z);
        else if (top > 0) {
          heights.push(top);
          top = 0;
        }
      });
    }
    expect(heights.length).toBeGreaterThan(5);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(80);
  }, 60000);

  it("a summoned bunny drops in somewhere on screen and the cat runs over and picks it up", () => {
    for (const seed of [73, 74, 75]) {
      const w = new World(seeded(seed), 1280, 720);
      w.cat.x = 300;
      w.dismissPlush();
      w.command("summon");
      expect(w.plush.present).toBe(true);
      expect(w.plush.resting).toBe(false);
      expect(Math.abs(w.plush.x - w.cat.x)).toBeGreaterThan(200);
      let carried = false;
      run(w, 25, (world) => {
        if (world.cat.carrying && world.cat.carryStyle === "mouth") carried = true;
      });
      expect(carried).toBe(true);
    }
  });

  it("does things together with the bunny: nuzzles, licks, boops, sits beside it, teases it with the tail, carries it napping on its back, high-fives, naps on it, wears it", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const w = new World(seeded(400 + i), 1280, 720);
      w.summonPlush();
      run(w, 240, (world) => {
        seen.add(world.cat.act.k);
        expect(finite(world)).toBe(true);
      });
    }
    for (const k of ["nuzzle", "lick", "boop", "sitwith", "shake", "highfive", "pillow", "proud", "tailtease", "loafride"]) expect(seen.has(k), k).toBe(true);
  });

  it("is always gentle with the bunny, and the bunny naps on its back", () => {
    let onBack = false;
    for (let i = 0; i < 20; i++) {
      const w = new World(seeded(800 + i), 1280, 720);
      w.summonPlush();
      run(w, 200, (world) => {
        const p = world.plush;
        // nothing sends it flying (only the user can throw it)
        if (p.mode === "free" && !p.resting && world.cat.act.k !== "grab") expect(Math.abs(p.vx), world.cat.act.k).toBeLessThan(400);
        if (world.cat.act.k === "loafride" && world.cat.carrying && world.cat.carryStyle === "back") onBack = true;
      });
    }
    expect(onBack).toBe(true);
  });

  it("notices a pointer that wanders close and reacts in different ways", () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const w = new World(seeded(200 + i), 1280, 720);
      w.cat.act = { ...w.cat.act, k: "sit", dur: 99, t: 0 };
      run(w, 0.2);
      w.cat.x = 500;
      for (let s = 0; s < 120; s++) {
        w.setCursor(500 + 200 + Math.sin(s / 10) * 8, w.floorY - 60);
        w.update(DT);
      }
      kinds.add(w.cat.act.k);
    }
    expect(kinds.has("sit")).toBe(false);
    expect(kinds.size).toBeGreaterThanOrEqual(2);
  });

  it("a double-click always gets the bunny involved", () => {
    for (let i = 0; i < 10; i++) {
      const w = new World(seeded(600 + i), 1280, 720);
      run(w, 1);
      if (i % 2) {
        w.summonPlush();
        run(w, 3);
      }
      w.bunnyTime();
      expect(w.plush.present).toBe(true);
      let together = false;
      run(w, 20, (world) => {
        const k = world.cat.act.k;
        if (world.cat.carrying || world.cat.hugging || ["nuzzle", "lick", "boop", "sitwith", "highfive", "pillow", "proud", "tailtease", "loafride", "stalk", "grab"].includes(k)) together = true;
      });
      expect(together).toBe(true);
    }
  });

  it("clicking it gets lots of different reactions", () => {
    const w = new World(seeded(31), 1280, 720);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      run(w, 0.5);
      w.petCat();
      seen.add(w.cat.act.k);
      run(w, 3);
    }
    expect(seen.size).toBeGreaterThanOrEqual(12);
  });

  it("single clicks with the bunny around often switch to doing something together, and show off new tricks", () => {
    const seen = new Set<string>();
    let together = 0;
    for (let i = 0; i < 30; i++) {
      const w = new World(seeded(700 + i), 1280, 720);
      w.summonPlush();
      run(w, 4);
      for (let k = 0; k < 6; k++) {
        w.petCat();
        seen.add(w.cat.act.k);
        if (w.cat.act.k === "walk") together++;
        run(w, 2.5, (world) => seen.add(world.cat.act.k));
      }
    }
    expect(together).toBeGreaterThan(5);
    const tricks = ["beg", "wave", "meow", "facewash", "hiccup", "butterfly"].filter((k) => seen.has(k));
    expect(tricks.length).toBeGreaterThanOrEqual(5);
    expect(seen.has("highfive") || seen.has("pillow") || seen.has("nuzzle")).toBe(true);
  });

  it("reacts to being petted, woken, picked up and dropped", () => {
    const w = new World(seeded(41), 1280, 720);
    // every poke gets some reaction, and not always the same one
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const v = new World(seeded(1000 + i), 1280, 720);
      v.petCat();
      expect(v.cat.act.k).not.toBe("sit");
      seen.add(v.cat.act.k);
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
    w.petCat();

    w.grabCat(300, 200);
    expect(w.cat.held).toBe(true);
    w.moveHeld(500, 150);
    run(w, 0.2);
    w.releaseCat();
    expect(w.cat.held).toBe(false);
    run(w, 3);
    expect(w.cat.z).toBe(0);
    expect(w.cat.surface).toBe("floor");
    expect(w.cat.y).toBeCloseTo(w.floorY);
  });

  it("lets the user poke, throw and have the cat fetch the plush", () => {
    const w = new World(seeded(51), 1280, 720);
    run(w, 1);
    expect(w.plush.present).toBe(true);
    w.pokePlush();
    run(w, 3);
    expect(w.plush.resting).toBe(true);

    // pick the plush up and throw it
    w.cat.act.dur = 0; // let the cat decide something else first
    w.grabPlush(w.plush.x, w.plush.y - 30);
    expect(w.plush.mode).toBe("held");
    for (let i = 0; i < 6; i++) {
      w.movePlush(w.plush.x + 40 * i, 300 - 20 * i);
      run(w, 0.016);
    }
    w.lastPointerX = 200;
    w.releasePlush();
    let carried = false;
    run(w, 40, (world) => {
      if (world.plush.mode === "carried") carried = true;
    });
    expect(carried).toBe(true);
    // brought back near where the user is (or dropped there)
    expect(finite(w)).toBe(true);
  });
});

describe("desktop", () => {
  type Inside = { startPerch(): boolean };

  it("jumps up onto a window, rides along when it moves, and drops down when it closes", () => {
    const w = new World(seeded(5), 1280, 720);
    w.setCursor(5, 5);
    const ledge = { id: 7, x0: 300, x1: 900, y: 320 };
    w.setLedge(ledge);
    run(w, 2);
    expect((w as unknown as Inside).startPerch()).toBe(true);
    let up = false;
    run(w, 12, (world) => {
      if (world.cat.perch > 0 && !world.cat.airborne && world.cat.act.k !== "jump") up = true;
    });
    expect(up).toBe(true);
    const c = w.cat;
    if (c.perch > 0) {
      expect(c.y - c.z).toBeCloseTo(320, 0);
      expect(c.x).toBeGreaterThanOrEqual(300);
      expect(c.x).toBeLessThanOrEqual(900);
      // the window is dragged up and to the right: the cat goes with it
      w.setPerchLedge({ id: 7, x0: 400, x1: 1000, y: 260 });
      run(w, 0.2);
      if (!c.airborne) expect(c.y - c.z).toBeCloseTo(260, 0);
    }
    // the window closes
    w.setPerchLedge(null);
    run(w, 8);
    expect(c.perch).toBe(0);
    expect(c.z).toBeLessThan(1);
    expect(finite(w)).toBe(true);
  });

  it("goes up onto the window in front by itself now and then, and comes down again", () => {
    let wentUp = 0;
    let cameDown = 0;
    for (let s = 0; s < 3; s++) {
      const w = new World(seeded(40 + s), 1280, 720);
      w.setLedge({ id: 3, x0: 200, x1: 1000, y: 300 });
      let was = false;
      for (let i = 0; i < 900 / DT; i++) {
        if (i % 30 === 0) w.setCursor(600 + Math.sin(i) * 300, 100);
        if (w.perchId !== null) w.setPerchLedge({ id: 3, x0: 200, x1: 1000, y: 300 });
        w.update(DT);
        const up = w.cat.perch > 0 && !w.cat.airborne;
        if (up && !was) wentUp++;
        if (!up && was && !w.cat.airborne) cameDown++;
        was = up;
        expect(w.cat.y - w.cat.z).toBeLessThanOrEqual(w.floorY + 0.01);
      }
      expect(finite(w)).toBe(true);
    }
    expect(wentUp).toBeGreaterThanOrEqual(2);
    expect(cameDown).toBeGreaterThanOrEqual(1);
  }, 60000);

  it("waits in the middle of the screen when nobody is about, and perks up when the mouse moves", () => {
    let settledCount = 0;
    let perked = 0;
    for (const seed of [9, 10, 11, 12, 13, 14]) {
      const w = new World(seeded(seed), 1280, 720);
      w.setCursor(5, 5);
      let settled = false;
      run(w, 230, (world) => {
        const k = world.cat.act.k;
        if (Math.abs(world.cat.x - 640) < 90 && ["loaf", "lie", "look", "yawn", "sleep", "groom"].includes(k)) settled = true;
      });
      if (!settled) continue;
      settledCount++;
      w.setCursor(300, 300);
      // it notices within a moment (the random idle acts may still be finishing, so look over a short spell)
      let noticed = false;
      run(w, 1.5, (world) => {
        if (["alert", "happy"].includes(world.cat.act.k)) noticed = true;
      });
      if (noticed) perked++;
    }
    expect(settledCount).toBeGreaterThanOrEqual(2);
    expect(perked).toBeGreaterThanOrEqual(2);
  }, 60000);

  it("comes over to watch when you type a lot, and sometimes helps", () => {
    const seen = new Set<string>();
    for (let s = 0; s < 3; s++) {
      const w = new World(seeded(60 + s), 1280, 720);
      w.setCursor(1000, 300);
      run(w, 3);
      for (let i = 0; i < 40 / DT; i++) {
        if (i % 3 === 0) w.addKeys(1);
        w.update(DT);
        seen.add(w.cat.act.k);
      }
    }
    expect(seen.has("typewatch")).toBe(true);
    expect(seen.has("typehelp")).toBe(true);
  }, 30000);

  it("sleeps most of the time late at night", () => {
    const w = new World(seeded(77), 1280, 720);
    w.setClock(2, 6);
    let asleep = 0;
    let n = 0;
    run(w, 600, (world) => {
      n++;
      if (["sleep", "doze", "hug", "pillow", "sitwith"].includes(world.cat.act.k)) asleep++;
    });
    expect(asleep / n).toBeGreaterThan(0.35);
  }, 30000);

  it("snow falls while it lasts, and the cat looks up at it", () => {
    let snow = 0;
    let sky = false;
    for (const seed of [88, 89, 90]) {
      const w = new World(seeded(seed), 1280, 720);
      w.setClock(14, 1);
      run(w, 1);
      w["weather"] = { kind: "snow", until: 1e9 };
      run(w, 120, (world) => {
        snow += world.particles.filter((q) => q.kind === "snow").length > 0 ? 1 : 0;
        if (world.cat.act.k === "skywatch") sky = true;
      });
    }
    expect(snow).toBeGreaterThan(300);
    expect(sky).toBe(true);
  }, 30000);
});

describe("handling", () => {

  it("held over a window for a moment, it lands on top of it when let go", () => {
    const w = new World(seeded(201), 1280, 720);
    run(w, 1);
    w.setWindows([{ id: 9, x0: 300, x1: 1000, y: 380, y1: 700 }]);
    w.grabCat(600, 150);
    run(w, 0.5);
    expect(w.heldLedge()?.armed).toBe(false);
    run(w, 1);
    expect(w.heldLedge()).toEqual({ y: 380, armed: true });
    w.releaseCat();
    run(w, 2);
    expect(w.cat.perch).toBeGreaterThan(0);
    expect(w.cat.y - w.cat.z).toBeCloseTo(380, 0);
    // a quick drop without waiting goes all the way down
    const v = new World(seeded(202), 1280, 720);
    run(v, 1);
    v.setWindows([{ id: 9, x0: 300, x1: 1000, y: 380, y1: 700 }]);
    v.grabCat(600, 150);
    run(v, 0.3);
    v.releaseCat();
    run(v, 2);
    expect(v.cat.perch).toBe(0);
    // ...and so does one over a window edge hidden behind another window
    const u = new World(seeded(203), 1280, 720);
    run(u, 1);
    u.setWindows([
      { id: 1, x0: 500, x1: 800, y: 200, y1: 600 },
      { id: 2, x0: 300, x1: 1000, y: 380, y1: 700 },
    ]);
    u.grabCat(650, 150);
    run(u, 2);
    expect(u.heldLedge()).toBeNull();
  });

  it("carried about too often, it gives a long-suffering ... when put down", () => {
    const w = new World(seeded(204), 1280, 720);
    run(w, 1);
    let dots = 0;
    for (let i = 0; i < 3; i++) {
      w.grabCat(400 + i * 100, 400);
      run(w, 0.4);
      w.releaseCat();
      run(w, 2.5, (world) => {
        dots = Math.max(dots, world.particles.filter((q) => q.kind === "dot").length);
      });
    }
    expect(dots).toBe(3);
  });

  it("a long carry (over 3 s) or a second pick-up within 40 s is enough for the ...", () => {
    const dotsAfter = (seed: number, picks: number[]): number => {
      const w = new World(seeded(seed), 1280, 720);
      run(w, 1);
      let dots = 0;
      for (const hold of picks) {
        w.grabCat(500, 400);
        run(w, hold);
        w.releaseCat();
        run(w, 2.5, (world) => {
          dots = Math.max(dots, world.particles.filter((q) => q.kind === "dot").length);
        });
      }
      return dots;
    };
    // one short carry: fine with it
    expect(dotsAfter(301, [1])).toBe(0);
    // one carry of 3.5 s
    expect(dotsAfter(302, [3.5])).toBe(3);
    // two short carries in a row
    expect(dotsAfter(303, [1, 1])).toBe(3);
  });

  it("thrown at a screen edge, the bunny bounces back off it and spins", () => {
    const w = new World(seeded(420), 1280, 720);
    run(w, 1);
    const p = w.plush;
    p.mode = "free";
    p.resting = false;
    p.present = true;
    p.x = 60;
    p.y = 400;
    p.vx = -1400;
    p.vy = 0;
    p.vrot = 0;
    p.stage = "air";
    run(w, 0.12);
    expect(p.x).toBeGreaterThanOrEqual(34);
    expect(p.vx).toBeGreaterThan(500);
    expect(Math.abs(p.vrot)).toBeGreaterThan(100);
    expect(finite(w)).toBe(true);
  });

  it("the weather is any of the four kinds, whatever the month", () => {
    const w = new World(seeded(410), 1280, 720);
    w.setClock(12, 7);
    const kinds = new Set<string>();
    for (let i = 0; i < 40; i++) {
      w["weather"] = null;
      w["weatherTimer"] = 0;
      run(w, 0.2);
      const wx = w["weather"] as { kind: string } | null;
      if (wx) kinds.add(wx.kind);
    }
    expect(kinds.size).toBeGreaterThanOrEqual(3);
  });

  it("with leaves falling nearby, it walks under one and bats at it", () => {
    const w = new World(seeded(411), 1280, 720);
    run(w, 1);
    w["weather"] = { kind: "leaf", until: 1e9 };
    w["spawn"]("leaf", { x: w.cat.x + 120, y: w.floorY - 60 }, { vx: 0, vy: 0, life: 50 });
    w["startChaseFall"]();
    let swatted = false;
    run(w, 6, (world) => {
      if (world.cat.act.k === "swat") swatted = true;
    });
    expect(swatted).toBe(true);
  });

  it("clicked over and over, it puts up a question mark", () => {
    const w = new World(seeded(205), 1280, 720);
    run(w, 1);
    let quest = false;
    for (let i = 0; i < 7; i++) {
      w.petCat();
      run(w, 0.3, (world) => {
        if (world.particles.some((q) => q.kind === "quest")) quest = true;
      });
    }
    expect(quest).toBe(true);
  });

  it("goes after a pointer resting within reach near the bottom, and leaps up at it", () => {
    let hunts = 0;
    let high = 0;
    for (const seed of [206, 207, 208, 209]) {
      const w = new World(seeded(seed), 1280, 720);
      run(w, 1);
      const x = w.cat.x + (w.cat.x < 640 ? 400 : -400);
      let hunting = false;
      run(w, 40, (world) => {
        world.setCursor(x, world.floorY - 200);
        if (world.cat.act.k === "hunt") hunting = true;
        if (world.cat.airborne) high = Math.max(high, world.cat.z);
      });
      if (hunting) hunts++;
    }
    expect(hunts).toBeGreaterThanOrEqual(3);
    // high enough to get a paw to a pointer 200 px up
    expect(high).toBeGreaterThan(60);
  }, 30000);

  it("quiet mode keeps it put", () => {
    const w = new World(seeded(210), 1280, 720);
    run(w, 1);
    w.setQuiet(true);
    expect(w.quiet).toBe(true);
    const x0 = w.cat.x;
    let far = 0;
    run(w, 300, (world) => {
      world.setCursor(x0 + 300, world.floorY - 150);
      if (!world.cat.held) far = Math.max(far, Math.abs(world.cat.x - x0));
      expect(["hunt", "typewatch", "skywatch"]).not.toContain(world.cat.act.k);
    });
    expect(far).toBeLessThan(200);
  }, 30000);

  it("the bunny waddles about a little on its own now and then", () => {
    let moved = 0;
    for (const seed of [211, 212, 213]) {
      const w = new World(seeded(seed), 1280, 720);
      run(w, 300, (world) => {
        if (world.plush.anim === "walk") moved++;
      });
    }
    expect(moved).toBeGreaterThan(30);
  }, 30000);

  it("the tail sway and the walking pace vary", () => {
    const w = new World(seeded(214), 1280, 720);
    const sway: number[] = [];
    const speeds: number[] = [];
    run(w, 240, (world) => {
      sway.push(world.cat.pose.tail[4]);
      if (world.cat.act.k === "walk" && world.cat.v > 10) speeds.push(world.cat.v);
    });
    // the sway is not one fixed rhythm: its spread over 10 s windows changes
    const spread = (a: number[]) => Math.max(...a) - Math.min(...a);
    const windows = [0, 1, 2, 3, 4, 5].map((i) => spread(sway.slice(i * 300, i * 300 + 300)));
    expect(Math.max(...windows) - Math.min(...windows)).toBeGreaterThan(4);
    expect(spread(speeds)).toBeGreaterThan(40);
  }, 30000);
});

describe("surprises", () => {
  /** A world whose cat is free on the floor, ready for a surprise. */
  function ready(seed: number): World {
    const w = new World(seeded(seed), 1280, 720);
    w["eggMean"] = 1e12;
    for (let i = 0; i < 40 * 30 && !w["eggReady"](); i++) w.update(DT);
    expect(w["eggReady"]()).toBe(true);
    return w;
  }

  it("every surprise happens, stays sane, and cleans up after itself", () => {
    for (const kind of ["swarm", "rain", "melt", "giant", "tiny", "glitch", "parade", "bunnies", "void", "flexbunny", "chase", "fireworks", "meteor", "disco", "aquarium", "garden", "gift", "thunder", "heartrain", "choir", "bubbles", "butterflies", "fireflies", "snowfall", "static"] as const) {
      const w = ready(5);
      expect(w.egg(kind)).toBe(true);
      if (kind === "void") {
        expect(w.voidMode).toBe(true);
        run(w, 2);
        w.dismissVoid();
        expect(w.voidMode).toBe(false);
        continue;
      }
      if (kind === "flexbunny") {
        expect(w.plush.over?.anim).toBe("flex");
        run(w, 8);
        expect(w.plush.over?.anim === "flex").toBe(false);
        continue;
      }
      let maxSize = 1;
      let minSize = 1;
      let maxMelt = 0;
      let maxFlash = 0;
      let maxBits = 0;
      let maxClones = 0;
      run(w, 60, (world) => {
        expect(finite(world)).toBe(true);
        expect(Number.isFinite(world.cat.size) && Number.isFinite(world.cat.melt) && Number.isFinite(world.shake)).toBe(true);
        maxSize = Math.max(maxSize, world.cat.size);
        minSize = Math.min(minSize, world.cat.size);
        maxMelt = Math.max(maxMelt, world.cat.melt);
        maxFlash = Math.max(maxFlash, world.flash);
        maxBits = Math.max(maxBits, world.particles.length);
        if ((kind === "fireflies" || kind === "snowfall") && world["weather"]) expect(world["weather"].kind).toBe(kind === "fireflies" ? "firefly" : "snow");
        maxClones = Math.max(maxClones, world.clones.length);
        // a giant cat stays on the screen
        if (world.cat.size > 2) {
          expect(world.cat.x).toBeGreaterThan(200);
          expect(world.cat.x).toBeLessThan(world.w - 200);
        }
      });
      if (kind === "swarm") expect(maxClones).toBeGreaterThanOrEqual(15);
      if (kind === "rain") expect(maxClones).toBeGreaterThanOrEqual(12);
      if (kind === "bunnies") expect(maxClones).toBeGreaterThanOrEqual(10);
      if (kind === "parade") expect(maxClones).toBeGreaterThanOrEqual(5);
      if (kind === "chase") expect(maxClones).toBeGreaterThanOrEqual(5);
      if (kind === "garden" || kind === "aquarium") expect(w.decor.length).toBe(0);
      if (kind === "disco") expect(maxClones).toBeGreaterThanOrEqual(9);
      if (kind === "melt") expect(maxMelt).toBeGreaterThan(0.9);
      if (kind === "giant") expect(maxSize).toBeGreaterThan(2.3);
      if (kind === "tiny") expect(minSize).toBeLessThan(0.55);
      if (kind === "thunder") expect(maxFlash).toBeGreaterThan(0.5);
      if (["thunder", "heartrain", "bubbles", "butterflies", "choir"].includes(kind)) expect(maxBits).toBeGreaterThan(3);
      expect(w.ambient).toBeNull();
      // ...and afterwards everything is back to normal
      expect(w.clones.length).toBe(0);
      expect(w.fx).toBeNull();
      expect(w.cat.size).toBe(1);
      expect(w.cat.melt).toBe(0);
      expect(w.cat.glitch).toBe(0);
      expect(w.cat.act.k).not.toBe("melt");
    }
  }, 30000);

  it("a swarm covers every edge of the screen, the right way up for each", () => {
    const w = ready(9);
    w.egg("swarm");
    const rots = new Set<number>();
    for (const cl of w.clones) {
      expect(cl.x).toBeGreaterThanOrEqual(0);
      expect(cl.x).toBeLessThanOrEqual(w.w);
      expect(cl.y).toBeLessThanOrEqual(w.floorY + 0.01);
      if (cl.rot === 0 || cl.rot === 90 || cl.rot === -90 || cl.rot === 180) rots.add(cl.rot);
    }
    expect(rots.size).toBeGreaterThanOrEqual(3);
  });

  it("a parade marches right across the screen", () => {
    const w = ready(11);
    w.egg("parade");
    let minX = Infinity;
    let maxX = -Infinity;
    run(w, 40, (world) => {
      for (const cl of world.clones) {
        if (world.now < cl.born) continue;
        minX = Math.min(minX, cl.x);
        maxX = Math.max(maxX, cl.x);
      }
    });
    expect(minX).toBeLessThan(0);
    expect(maxX).toBeGreaterThan(w.w);
    expect(w.clones.length).toBe(0);
  });

  it("poking the bunny nine times makes it rain bunnies", () => {
    let rained = 0;
    for (const seed of [2, 3, 4, 5]) {
      const w = ready(seed);
      let yes = false;
      // a click whenever it has landed again
      run(w, 12, (world) => {
        if (world.plush.resting && world.plush.mode === "free") world.pokePlush();
        if (world.clones.some((c) => c.bunny)) yes = true;
      });
      run(w, 2, (world) => {
        if (world.clones.some((c) => c.bunny)) yes = true;
      });
      if (yes) rained++;
    }
    expect(rained).toBeGreaterThanOrEqual(3);
  }, 30000);

  it("flicking between windows makes it dizzy; long typing gets a cheer; the hour gets a chime", () => {
    const w = ready(6);
    for (let i = 0; i < 6; i++) {
      w.setLedge({ id: 100 + i, x0: 100, x1: 600, y: 300, y1: 700 });
      run(w, 0.5);
    }
    expect(w.cat.act.k).toBe("shake");

    const v = ready(8);
    v.setClock(10, 5);
    v.setClock(11, 5);
    expect(v.cat.act.k).toBe("meow");

    const t = ready(12);
    const seen = new Set<ActKind>();
    for (let i = 0; i < 60 * 4; i++) {
      t.addKeys(4);
      run(t, 0.25, (world) => seen.add(world.cat.act.k));
    }
    expect(seen.has("dance") || seen.has("happy")).toBe(true);
  }, 30000);

  it("a melting cat springs back up when poked", () => {
    const w = ready(3);
    w.egg("melt");
    run(w, 1.5);
    expect(w.cat.act.k).toBe("melt");
    expect(w.cat.melt).toBeGreaterThan(0.3);
    w.petCat();
    run(w, 3);
    expect(w.cat.melt).toBe(0);
    expect(w.cat.act.k).not.toBe("melt");
  });

  it("forceEgg (double right-click) sets off a surprise right away", () => {
    let seen = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = ready(seed);
      w.forceEgg();
      let happened = false;
      run(w, 8, (world) => {
        if (
          world.clones.length > 0 ||
          world.cat.sizeTo !== 1 ||
          world.cat.act.k === "melt" ||
          world.cat.act.k === "glitch" ||
          world.voidMode ||
          world.fx !== null ||
          world.ambient !== null ||
          world["weather"] !== null ||
          world.decor.length > 0 ||
          world.plush.over?.anim === "flex"
        )
          happened = true;
      });
      if (happened) seen++;
    }
    expect(seen).toBeGreaterThanOrEqual(3);
  }, 30000);

  it("surprises turn up by themselves at random, with no fixed gap, but not in quiet mode", () => {
    let total = 0;
    const gaps: number[] = [];
    for (const seed of [1, 2, 3]) {
      const w = new World(seeded(seed), 1280, 720);
      // much more often than in real life, so a short run shows the pattern
      w["eggMean"] = 25;
      let n = 0;
      let was = false;
      let last = 0;
      run(w, 600, (world) => {
        const on = world.clones.length > 0 || world.cat.sizeTo !== 1 || world.cat.act.k === "melt" || world.cat.act.k === "glitch";
        if (on && !was) {
          if (last > 0) gaps.push(world.now - last);
          last = world.now;
          n++;
        }
        was = on;
        expect(finite(world)).toBe(true);
      });
      total += n;
    }
    expect(total).toBeGreaterThanOrEqual(4);
    // the gaps differ from one another (not a fixed rhythm)
    expect(new Set(gaps.map((g) => Math.round(g / 10))).size).toBeGreaterThanOrEqual(2);

    const q = new World(seeded(4), 1280, 720);
    q.setRestricted(true);
    q["eggMean"] = 0.01;
    run(q, 120);
    expect(q.clones.length).toBe(0);
    expect(q.cat.size).toBe(1);
  }, 30000);
});

describe("rig", () => {
  const anims: CatAnim[] = [
    "sit", "walk", "run", "lie", "sleep", "groom", "sniff", "jump",
    "stalk", "stretch", "swat", "groundpaw", "floornuzzle", "backlick", "alert", "happy", "carry_walk", "carry_sit", "hug", "hug_sleep", "held",
    "yawn", "loaf", "splat", "ball", "knead", "belly", "scratch", "sneeze", "peek", "dance", "chase", "startle", "purr", "tilt", "doze", "nuzzle", "lick", "boop", "tailtease", "hiccup", "butterfly", "shake",
    "beg", "bow", "wave", "meow", "facewash", "pillow", "highfive", "proud", "lookdown", "typewatch", "typehelp", "skywatch", "meh",
  ];

  it("springs settle on the target and the tail chain stays finite", () => {
    const target = catTarget("happy", { t: 1, ph: 0, air: 0, jumpStage: "air" }).pose;
    let pose = initialCatPose();
    const vel = newPoseVel();
    const tail = newTail();
    for (let i = 0; i < 600; i++) {
      pose = stepPoseSpring(pose, vel, target, 1 / 60);
      stepTail(tail, pose.tail, 1 / 60, i % 50 === 0 ? 400 : 0);
      for (const p of tailChain(tail, 0, 0)) expect(Number.isFinite(p[0] + p[1])).toBe(true);
    }
    for (let i = 0; i < target.body.length; i++) expect(pose.body[i]).toBeCloseTo(target.body[i], 1);
  });

  it("produces finite, complete poses for every cat animation", () => {
    for (const a of anims) {
      for (const stage of ["crouch", "air", "land"] as const) {
        const t = catTarget(a, { t: 1.37, ph: 2.1, air: 0.4, jumpStage: stage });
        expect(t.pose.legs).toHaveLength(16);
        for (const v of [...t.pose.body, ...t.pose.head, ...t.pose.tail, ...t.pose.legs]) {
          expect(Number.isFinite(v), `${a} ${stage}`).toBe(true);
        }
      }
    }
  });

  it("produces poses for every plush animation", () => {
    const plush: PlushAnim[] = ["sit", "hop", "dance", "walk", "ride", "peek", "flop", "sleep", "tumble", "limp", "hug", "snug", "lean", "boop", "catch", "highfive", "stretch", "look", "wash", "wiggle", "flex"];
    for (const a of plush) {
      const t = plushTarget(a, { t: 0.8, stage: "air" });
      expect(t.pose.ears).toHaveLength(2);
      expect(t.pose.arms).toHaveLength(2);
    }
  });
});

describe("background decor, the lizard and gifts", () => {
  function calm(seed: number): World {
    const w = new World(seeded(seed), 1280, 720);
    w["eggMean"] = 1e12;
    return w;
  }

  it("the menu switches decor on and off, and it is remembered", () => {
    const w = calm(3);
    w.toggleDecor("tank");
    w.toggleDecor("tree");
    expect(w.hasDecor("tank") && w.hasDecor("tree")).toBe(true);
    const saved = w.exportDecor();
    expect(saved).toHaveLength(2);
    expect(saved.every((e) => e.x >= 0 && e.x <= 1)).toBe(true);
    const w2 = calm(4);
    w2.importDecor(saved);
    expect(w2.decor.map((d) => d.kind).sort()).toEqual(["tank", "tree"]);
    w.toggleDecor("tank");
    expect(w.hasDecor("tank")).toBe(false);
    // dragging keeps a piece on the screen
    const d = w.decor[0];
    w.moveDecor(d.id, -500);
    expect(d.x).toBeGreaterThanOrEqual(d.w / 2);
    w.moveDecor(d.id, 99999);
    expect(d.x).toBeLessThanOrEqual(w.w);
    expect(w.decorAt(d.x, d.y - 5)?.id).toBe(d.id);
  });

  it("the cat visits what is in the background: it climbs the tower, naps in the bed, watches the fish", () => {
    let climbed = 0;
    let napped = 0;
    let watched = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = calm(seed);
      w.addDecor("tower", { x: 300, v: 0 });
      w.addDecor("bed", { x: 700, v: 1 });
      w.addDecor("tank", { x: 1000, v: 4 });
      const tank = w.decor[2];
      let up = false;
      let nap = false;
      let look = false;
      run(w, 900, (world) => {
        expect(finite(world)).toBe(true);
        if (world.cat.perch > 0 && Math.abs(world.cat.x - 300) < 70) up = true;
        if (Math.abs(world.cat.x - 700) < 40 && ["sleep", "loaf"].includes(world.cat.act.k)) nap = true;
        if (Math.abs(Math.abs(world.cat.x - tank.x) - (tank.w / 2 + 55)) < 30 && ["sit", "swat"].includes(world.cat.act.k)) look = true;
      });
      if (up) climbed++;
      if (nap) napped++;
      if (look) watched++;
    }
    expect(climbed).toBeGreaterThanOrEqual(2);
    expect(napped).toBeGreaterThanOrEqual(2);
    expect(watched).toBeGreaterThanOrEqual(2);
  }, 60000);

  it("taking the tower away brings the cat down safely", () => {
    const w = calm(2);
    const t = w.addDecor("tower", { x: 400, v: 0 });
    let up = false;
    for (let i = 0; i < 30 * 900 && !up; i++) {
      w.update(DT);
      up = w.cat.perch > 0;
      if (!up && i % 600 === 0) w["startTowerPerch"](t);
    }
    if (!up) return;
    w.removeDecor(t.id);
    run(w, 6);
    expect(w.cat.perch).toBe(0);
    expect(finite(w)).toBe(true);
  }, 30000);

  it("a real session always has the calm white lizard, and throwing it startles the cat or angers the bunny", () => {
    const live = new World(Math.random, 1280, 720);
    expect(live.lizard).not.toBeNull();
    expect(new World(seeded(1), 1280, 720).lizard).toBeNull();

    const w = calm(5);
    w.ensureLizard();
    const L = w.lizard!;
    // fling it at the cat
    w.cat.x = 600;
    w.cat.y = w.floorY;
    L.x = 520;
    L.y = w.floorY - 80;
    L.resting = false;
    L.vx = 600;
    L.vy = 200;
    L.hitCool = 0;
    let startled = false;
    let lizardQuest = false;
    run(w, 2, (world) => {
      if (world.cat.act.k === "startle" || world.particles.some((q) => q.kind === "excl")) startled = true;
      if (world.particles.some((q) => q.kind === "quest")) lizardQuest = true;
      expect(finite(world)).toBe(true);
    });
    expect(startled).toBe(true);
    expect(lizardQuest).toBe(true);

    const q = calm(6);
    q.ensureLizard();
    q.plush.present = true;
    q.plush.mode = "free";
    q.plush.resting = true;
    q.plush.x = 700;
    q.plush.y = q.floorY;
    const Z = q.lizard!;
    Z.x = 620;
    Z.y = q.floorY - 60;
    Z.resting = false;
    Z.vx = 700;
    Z.vy = 150;
    Z.hitCool = 0;
    let angry = false;
    let bunnyQuest = false;
    run(q, 2, (world) => {
      if (world.particles.some((p) => p.kind === "anger")) angry = true;
      if (world.particles.some((p) => p.kind === "quest")) bunnyQuest = true;
    });
    expect(angry).toBe(true);
    expect(bunnyQuest).toBe(true);
  }, 30000);

  it("the calm lizard sometimes puts a question mark above its own head, and again after it lands from a throw", () => {
    const w = calm(7);
    w.ensureLizard();
    w.lizard!.questT = 0.01;
    let quest = false;
    run(w, 2, (world) => {
      if (world.particles.some((p) => p.kind === "quest")) quest = true;
    });
    expect(quest).toBe(true);

    const L = w.lizard!;
    w.particles = [];
    L.resting = false;
    L.x = 400;
    L.y = w.floorY - 120;
    L.vx = 40;
    L.vy = 50;
    L.vrot = 0;
    let landed = false;
    run(w, 4, (world) => {
      if (world.lizard?.resting && world.particles.some((p) => p.kind === "quest")) landed = true;
    });
    expect(landed).toBe(true);
  });

  it("the cat picks the lizard up in its mouth, walks with it, then sets it down", () => {
    const w = calm(11);
    w.ensureLizard();
    w.cat.x = 400;
    w.cat.y = w.floorY;
    const L = w.lizard!;
    L.x = 520;
    L.y = w.floorY;
    L.resting = true;
    L.held = false;
    L.carried = false;
    expect(w.startLizardCarry(true)).toBe(true);
    let carried = false;
    let dropped = false;
    run(w, 22, (world) => {
      if (world.lizard?.carried) carried = true;
      if (carried && world.lizard && !world.lizard.carried) dropped = true;
      expect(finite(world)).toBe(true);
    });
    expect(carried).toBe(true);
    expect(dropped).toBe(true);
    expect(w.lizard!.carried).toBe(false);
  }, 30000);

  it("the cat also plays with the lizard on the floor without always carrying it", () => {
    for (const kind of ["sniff", "paw", "sitby", "nudge", "nuzzle"] as const) {
      const w = calm(40);
      w.ensureLizard();
      w.cat.x = 400;
      w.cat.y = w.floorY;
      const L = w.lizard!;
      L.x = 460;
      L.y = w.floorY;
      L.resting = true;
      L.held = false;
      L.carried = false;
      expect(w.startLizardPlay(true, kind)).toBe(true);
      // lie-down paw / cheek stop farther out so contact meets the spine
      const near = kind === "sitby" || kind === "nuzzle" || kind === "paw" || kind === "nudge" ? 100 : 50;
      let close = false;
      let hit = kind !== "paw" && kind !== "nudge";
      run(w, 10, (world) => {
        const lz = world.lizard!;
        if (Math.abs(lz.x - world.cat.x) < near) close = true;
        if (!lz.resting || lz.walkTo !== null) hit = true;
        expect(finite(world)).toBe(true);
      });
      expect(close, kind).toBe(true);
      expect(hit, kind).toBe(true);
    }
  }, 30000);

  it("the cat picks a flower and lays it down in front of the bunny", () => {
    let given = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = calm(seed);
      let started = false;
      for (let i = 0; i < 100 && !started; i++) {
        run(w, 4);
        started = w["plushAvailable"]() && w.egg("gift");
      }
      if (!started) continue;
      let carried = false;
      run(w, 30, (world) => {
        expect(finite(world)).toBe(true);
        if (world.decor.some((d) => d.kind === "flower" && d.carried)) carried = true;
      });
      const flower = w.decor.find((d) => d.kind === "flower");
      if (carried && flower && !flower.carried && Math.abs(flower.x - w.plush.x) < 120) given++;
    }
    expect(given).toBeGreaterThanOrEqual(2);
  }, 30000);

  it("fireworks and shooting stars differ from one show to the next", () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const w = calm(seed);
      let started = false;
      for (let i = 0; i < 100 && !started; i++) {
        run(w, 4);
        started = w.egg(seed % 2 ? "fireworks" : "meteor");
      }
      expect(started).toBe(true);
      run(w, 10, (world) => {
        for (const p of world.particles) if (/^f[whsd][A-Z]$/.test(p.kind)) seen.add(`${seed % 2}:${p.kind}`);
      });
      expect(w.fx).toBeNull();
    }
    expect(seen.size).toBeGreaterThan(8);
  }, 30000);
});



describe("decor variety", () => {
  it("now and then a tank holds something rare: octopus, mermaid, blowfish, seahorse, jellyfish", () => {
    const seen = new Set<number>();
    let withRare = 0;
    const N = 1000;
    for (let v = 0; v < N; v++) {
      const rare = tankSetup(v).fish.filter((f) => f.species >= 4);
      if (rare.length) withRare++;
      for (const f of rare) {
        seen.add(f.species);
        // big creatures stay inside the glass
        expect(Math.abs(f.cx - 0.5) + f.amp).toBeLessThan(0.45);
      }
    }
    expect([...seen].sort()).toEqual([4, 5, 6, 7, 8]);
    expect(withRare / N).toBeGreaterThan(0.15);
    expect(withRare / N).toBeLessThan(0.4);
  });

  it("trees, towers and gardens come in many looks, all with sensible sizes", () => {
    const shapes = new Set<string>();
    const pals = new Set<number>();
    const decos = new Set<number>();
    const styles = new Set<number>();
    const widths: number[] = [];
    for (let v = 0; v < 400; v++) {
      const t = treeSpec(v);
      shapes.add(t.shape);
      pals.add(t.pal);
      decos.add(t.deco);
      expect(t.h).toBeGreaterThan(200);
      expect(t.w).toBeGreaterThan(100);
      const tw = towerSpec(v);
      styles.add(tw.style);
      expect(tw.top).toBeLessThan(tw.h);
      expect(Math.abs(tw.cx) + tw.hw).toBeLessThanOrEqual(tw.w / 2);
      widths.push(gardenSpec(v).w);
    }
    expect(shapes.size).toBe(5);
    expect(pals.size).toBe(5);
    expect(decos.size).toBe(3);
    expect(styles.size).toBe(5);
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(300);
  });

  it("the cat can still perch on every style of tower", () => {
    for (let style = 0; style < 5; style++) {
      const w = new World(seeded(style + 1), 1280, 720);
      w["eggMean"] = 1e12;
      const d = w.addDecor("tower", { x: 500, v: style });
      expect(towerSpec(d.v).style).toBe(style);
      let up = false;
      for (let i = 0; i < 30 * 200 && !up; i++) {
        w.update(DT);
        if (i % 90 === 0 && w.cat.perch <= 0) w["startTowerPerch"](d);
        up = w.cat.perch > 0 && !w.cat.airborne;
        expect(finite(w)).toBe(true);
      }
      expect(up).toBe(true);
    }
  }, 60000);

  it("Merry Christmas scenes and cat beds come in many looks", () => {
    const trees = new Set<number>();
    const extras = new Set<string>();
    const wraps = new Set<number>();
    const bedStyles = new Set<number>();
    for (let v = 0; v < 500; v++) {
      const x = xmasSpec(v);
      trees.add(x.tree);
      for (const e of x.extras) extras.add(e.kind);
      for (const g of x.gifts) wraps.add(g.wrap);
      expect(x.w).toBeGreaterThan(200);
      expect(x.h).toBeGreaterThan(280);
      const b = bedSpec(v);
      bedStyles.add(b.style);
      expect(b.w).toBeGreaterThan(120);
    }
    expect(trees.size).toBe(8);
    expect(extras.size).toBeGreaterThanOrEqual(8);
    expect(wraps.size).toBe(8);
    expect(bedStyles.size).toBe(7);
  });
});

describe("Christmas, the bed and the surprise timing", () => {
  it("a Merry Christmas scene puts the hats on, and ordinary trees never are Christmas trees", () => {
    for (let v = 0; v < 200; v++) expect(treeSpec(v).shape).not.toBe("xmas" as never);
    const v = xmasVariant(seeded(5));
    expect(xmasSpec(v).tree).toBeGreaterThanOrEqual(0);
    const w = new World(seeded(1), 1280, 720);
    expect(w.hasXmas()).toBe(false);
    w.addDecor("xmas", { v, x: 800 });
    run(w, 1);
    expect(w.hasXmas()).toBe(true);
  });

  it("a cat curled up in a bed is tucked in behind its walls, and let out again", () => {
    const w = new World(seeded(2), 1280, 720);
    w["eggMean"] = 1e12;
    const bed = w.addDecor("bed", { x: 500, v: 1 });
    expect(w["startDecorVisit"](bed)).toBe(true);
    let tucked = false;
    run(w, 40, (world) => {
      if (world.bedK > 0.99) tucked = true;
    });
    expect(tucked).toBe(true);
    expect(w.bedX0).toBeGreaterThan(bed.x - bed.w / 2);
    expect(w.bedX1).toBeLessThan(bed.x + bed.w / 2);
    // take the bed away: the tuck fades out
    w.removeDecor(bed.id);
    run(w, 3);
    expect(w.bedK).toBe(0);
  }, 60000);

  it("a real session always has a surprise within the first five minutes, then about one every five", () => {
    const w = new World(Math.random, 1280, 720);
    expect(w["firstEggT"]).toBeGreaterThanOrEqual(40);
    expect(w["firstEggT"]).toBeLessThanOrEqual(290);
    expect(w["eggMean"]).toBe(300);
  });

  it("a real session no longer opens on television snow", () => {
    expect(new World(Math.random, 1280, 720).fx).toBeNull();
    expect(new World(seeded(1), 1280, 720).fx).toBeNull();
  });

  it("a Merry Christmas scene comes back as a surprise only when there is none, and a rare tank holds something rare", () => {
    const w = new World(seeded(5), 1280, 720);
    w["eggMean"] = 1e12;
    for (let i = 0; i < 40 * 30 && !w["eggReady"](); i++) w.update(DT);
    expect(w.hasXmas()).toBe(false);
    expect(w.egg("xmas")).toBe(true);
    expect(w.hasXmas()).toBe(true);
    expect(w.decor.filter((d) => d.kind === "xmas").length).toBe(1);

    for (const seed of [6, 7, 8, 9]) {
      const q = new World(seeded(seed), 1280, 720);
      q["eggMean"] = 1e12;
      for (let i = 0; i < 40 * 30 && !q["eggReady"](); i++) q.update(DT);
      expect(q.egg("raretank")).toBe(true);
      const tank = q.decor.find((d) => d.kind === "tank");
      expect(tank).toBeDefined();
      expect(tank!.temp).toBe(true);
      expect(tank!.v % 3).toBe(2);
      expect(tankSetup(tank!.v).fish.some((f) => f.species >= 4)).toBe(true);
    }
  });
});
