import { useEffect, useState } from "react";
import { PixelCat, PixelGlyph, PixelPlush, PixelShadow } from "./components/Sprites";
import {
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
  type PlushAnim,
} from "./core/rig";

const CAT_ANIMS: CatAnim[] = [
  "meh", "lookdown", "typewatch", "typehelp", "skywatch", "nuzzle", "lick", "boop", "tailtease", "loaf", "hiccup", "butterfly", "highfive", "pillow", "proud", "beg", "bow", "wave", "meow", "facewash", "shake",
  "sit", "walk", "run", "lie", "loaf", "sleep", "yawn", "groom",
  "sniff", "jump", "stalk", "stretch", "swat", "alert", "happy", "purr", "dance", "knead",
  "belly", "splat", "ball", "chase", "scratch", "sneeze", "startle", "peek", "tilt", "doze",
  "carry_walk", "carry_sit", "hug", "hug_sleep", "held",
];
const PLUSH_ANIMS: PlushAnim[] = ["snug", "lean", "boop", "catch", "highfive", "sit", "hop", "dance", "walk", "ride", "peek", "flop", "sleep", "tumble", "limp", "hug", "stretch", "look", "wash", "wiggle", "flex"];

const cell = { display: "inline-block", margin: 4, background: "#dfe3ee", borderRadius: 6, position: "relative" } as const;
const label = { position: "absolute", left: 6, top: 4, color: "#4a4458", fontSize: 12 } as const;

function CatCell({ anim }: { anim: CatAnim }) {
  const [, setTick] = useState(0);
  const [state] = useState(() => ({
    pose: initialCatPose(),
    vel: newPoseVel(),
    tail: newTail(),
    t0: performance.now(),
    ph: 0,
    spin: 0,
    last: performance.now(),
  }));
  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - state.last) / 1000);
      state.last = now;
      const speed = anim === "run" ? 14 : anim === "chase" ? 10 : 8;
      state.ph += dt * speed;
      if (anim === "ball") state.spin += dt * 360;
      setTick((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [anim, state]);
  const t = (performance.now() - state.t0) / 1000;
  const air = Math.sin(t * 2);
  const stage = t % 3 < 0.6 ? "crouch" : t % 3 < 2.4 ? "air" : "land";
  const v = anim === "run" ? 320 : anim === "walk" || anim === "carry_walk" ? 80 : 0;
  // restart the (looping) one-shot animations every few seconds so the whole motion can be seen
  const loopLen = anim === "stretch" ? 3.6 : anim === "yawn" ? 2.4 : anim === "sneeze" ? 1.8 : anim === "highfive" ? 2.6 : anim === "bow" ? 2.4 : 1e9;
  const target = catTarget(anim, { t: t % loopLen, ph: state.ph, air, jumpStage: stage, v });
  state.pose = stepPoseSpring(state.pose, state.vel, target.pose, 1 / 60);
  stepTail(state.tail, state.pose.tail, 1 / 60);
  const carry = anim === "carry_walk" || anim === "carry_sit" || anim === "shake";
  const hug = anim === "hug" || anim === "hug_sleep";
  const limp = plushTarget(anim === "shake" ? "tumble" : "limp", { t });
  // the bunny next to the cat for the interactions (distances match world.ts)
  const buddyGap = ({ nuzzle: 92, lick: 64, boop: 118, tailtease: -140, highfive: 110, pillow: 60 } as Record<string, number>)[anim] ?? 0;
  const buddyAnim: PlushAnim =
    anim === "boop" ? "boop" : anim === "tailtease" ? "catch" : anim === "highfive" ? "highfive" : anim === "pillow" ? "sleep" : "snug";
  const buddy = plushTarget(buddyAnim, { t: anim === "highfive" ? t % 2.6 : t, side: -1 });
  const buddyBehind = anim === "lick" || anim === "boop";
  const hat = anim === "proud" ? plushTarget("ride", { t }) : null;
  // the loaf cell doubles as a preview of the bunny napping on its back
  const rider = anim === "loaf" ? plushTarget("hug", { t }) : null;
  const hugT = plushTarget("hug", { t });
  return (
    <div style={{ ...cell, width: 330, height: 230 }}>
      <div style={label}>{anim}</div>
      {buddyGap !== 0 && buddyBehind && (
        <div style={{ position: "absolute", left: 165 + buddyGap, top: 210 }}>
          <PixelPlush pose={buddy.pose} eyes={buddy.eyes} mouth={buddy.mouth} rot={0} shadow />
        </div>
      )}
      <div style={{ position: "absolute", left: 165, top: 210 }}>
        <div style={{ position: "absolute", left: 0, top: 0 }}>
          <PixelShadow cx={4} rx={74} />
        </div>
        <PixelCat
          pose={state.pose}
          eyes={target.eyes}
          tongue={target.tongue}
          opts={{
            carry: carry ? { pose: limp.pose, eyes: limp.eyes, mouth: limp.mouth, wobble: Math.sin(t * 5) * 7 } : undefined,
            hug: hug ? { pose: hugT.pose, eyes: hugT.eyes, mouth: hugT.mouth } : undefined,
            hat: hat ? { pose: hat.pose, eyes: hat.eyes, mouth: hat.mouth } : undefined,
            ride: rider ? { pose: rider.pose, eyes: rider.eyes, mouth: rider.mouth } : undefined,
            tail: state.tail,
            spin: state.spin,
          }}
        />
      </div>
      {buddyGap !== 0 && !buddyBehind && (
        <div style={{ position: "absolute", left: 165 + buddyGap, top: 210 }}>
          <PixelPlush pose={buddy.pose} eyes={buddy.eyes} mouth={buddy.mouth} rot={anim === "pillow" ? 90 : 0} shadow={anim !== "pillow"} />
        </div>
      )}
    </div>
  );
}

function PlushCell({ anim }: { anim: PlushAnim }) {
  const [, setTick] = useState(0);
  const [state] = useState(() => ({ pose: PLUSH_REST, vel: newPlushVel(), t0: performance.now() }));
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setTick((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const t = (performance.now() - state.t0) / 1000;
  const stage = t % 1.2 < 0.25 ? "crouch" : t % 1.2 < 0.9 ? "air" : "land";
  const target = plushTarget(anim, { t: anim === "highfive" ? t % 2.6 : t, stage, side: 1 });
  state.pose = stepPlushSpring(state.pose, state.vel, target.pose, 1 / 60);
  const rot = anim === "flop" ? 90 : anim === "tumble" ? (t * 180) % 360 : 0;
  return (
    <div style={{ ...cell, width: 190, height: 170 }}>
      <div style={label}>{anim}</div>
      <div style={{ position: "absolute", left: 95, top: 150 }}>
        <PixelPlush pose={state.pose} eyes={target.eyes} mouth={target.mouth} rot={rot} shadow={rot === 0} />
      </div>
    </div>
  );
}

export function Gallery() {
  return (
    <div style={{ padding: 8, overflow: "auto", height: "100vh", background: "#b9bfd0" }}>
      <div>
        {CAT_ANIMS.map((a) => (
          <CatCell key={a} anim={a} />
        ))}
      </div>
      <div style={{ marginTop: 8, display: "flex", gap: 18, alignItems: "center" }}>
        {["dot", "snow", "petal", "petal2", "leaf", "leaf2", "firefly", "firefly2", "butterfly"].map((g) => (
          <PixelGlyph key={g} name={g} scale={6} />
        ))}
      </div>
      <div style={{ marginTop: 8 }}>
        {PLUSH_ANIMS.map((a) => (
          <PlushCell key={a} anim={a} />
        ))}
      </div>
    </div>
  );
}
