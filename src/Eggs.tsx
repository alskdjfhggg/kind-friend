import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Stage } from "./components/Stage";
import { viewScale } from "./core/window";
import { World, type EggKind } from "./core/world";

const EGGS: { kind: EggKind; name: string; note: string }[] = [
  { kind: "swarm", name: "四面猫潮", note: "上下左右到处是猫" },
  { kind: "rain", name: "猫雨", note: "猫从天上掉下来" },
  { kind: "parade", name: "小猫游行", note: "大猫带着小猫走过屏幕" },
  { kind: "bunnies", name: "兔子雨", note: "一群兔子掉下来" },
  { kind: "melt", name: "融化", note: "融成一滩黑色液体" },
  { kind: "giant", name: "巨猫", note: "突然变得特别大" },
  { kind: "tiny", name: "小猫", note: "突然变得特别小" },
  { kind: "glitch", name: "故障瞬移", note: "画面闪一下，出现在别处" },
  { kind: "void", name: "全屏猫眼", note: "整屏变黑，两只眼睛左右看；点一下才会缩小" },
  { kind: "flexbunny", name: "肌肉兔子", note: "兔子突然变大，双臂弯举，露出腹肌" },
  { kind: "chase", name: "猫咪大逃亡", note: "一群猫（小猫或普通大小）狂奔，巨大的兔子在后面追" },
  { kind: "fireworks", name: "烟花", note: "每次风格和配色都不同：爱心、星星、柳树、螺旋、花朵……" },
  { kind: "meteor", name: "流星雨", note: "每次不同：爱心流星、彩虹、火球、流星群……" },
  { kind: "disco", name: "迪斯科", note: "彩灯旋转，满屏猫和兔子跳舞，彩纸飘落" },
  { kind: "aquarium", name: "鱼缸", note: "随机大小、随机鱼种和数量的鱼缸，猫来看鱼" },
  { kind: "garden", name: "花海", note: "满地长出各色花朵，花瓣飘落" },
  { kind: "lizard", name: "白蜥蜴", note: "白色红眼蜥蜴满屏幕乱窜（地面、墙、天花板），兔子在后面追" },
  { kind: "gift", name: "猫送花", note: "猫叼一朵花放到兔子面前" },
];

/** Behaviours to look at on their own (not surprises). */
const PREVIEWS: { kind: "belly" | "bellybunny" | "hangpeek"; name: string; note: string }[] = [
  { kind: "belly", name: "翻肚皮", note: "翻过来躺着，脖子和身体之间不再凹陷" },
  { kind: "bellybunny", name: "翻肚皮+兔子", note: "翻肚皮时兔子跳上肚子趴着" },
  { kind: "hangpeek", name: "倒挂偷看", note: "挂在屏幕顶边，倒着往下看" },
];

/** Background things, as the right-click menu adds them. */
const DECORS: { kind: "tank" | "bed" | "tree" | "tower" | "garden"; name: string }[] = [
  { kind: "tank", name: "＋鱼缸" },
  { kind: "bed", name: "＋猫窝" },
  { kind: "tree", name: "＋树" },
  { kind: "tower", name: "＋猫爬架" },
  { kind: "garden", name: "＋花园" },
];

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Wait until the world is ready for a surprise, or until the current one has finished. */
async function waitReady(w: World, ms = 20000): Promise<boolean> {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (w["eggReady"]()) return true;
    await sleep(40);
  }
  return false;
}

async function waitDone(w: World, kind: EggKind, ms = 45000): Promise<void> {
  const t0 = performance.now();
  // give it a moment to start
  await sleep(400);
  // the void eyes stay until clicked: show them a few seconds, then dismiss for the demo
  if (kind === "void") {
    await sleep(3200);
    w.dismissVoid();
    await sleep(600);
    return;
  }
  while (performance.now() - t0 < ms) {
    const c = w.cat;
    const flexing = w.plush.over?.anim === "flex";
    const busy =
      w.clones.length > 0 ||
      w.fx !== null ||
      w.lizard !== null ||
      w.decor.some((d) => d.temp) ||
      w["gift"] !== null ||
      c.act.k === "melt" ||
      c.act.k === "glitch" ||
      c.act.k === "void" ||
      w.voidMode ||
      flexing ||
      c.sizeTo !== 1 ||
      Math.abs(c.size - 1) > 0.05 ||
      w["sizeT"] > 0;
    // giant / tiny keep size for a while; wait until they are ordinary again
    if (!busy && (kind !== "giant" && kind !== "tiny" ? true : Math.abs(c.size - 1) < 0.05)) return;
    await sleep(80);
  }
}

export function Eggs() {
  const [world] = useState(() => {
    const w = new World(Math.random, window.innerWidth / viewScale(), window.innerHeight / viewScale());
    w["eggMean"] = 1e12;
    w["lizardT"] = 1e12;
    (window as unknown as { __world: World }).__world = w;
    return w;
  });
  const [idx, setIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("点「连播全部」或点下面某一个");
  const stop = useRef(false);

  useEffect(() => {
    const onResize = () => world.setBounds(window.innerWidth / viewScale(), window.innerHeight / viewScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [world]);

  const playOne = async (kind: EggKind, i: number) => {
    setIdx(i);
    setStatus(`准备：${EGGS[i].name}`);
    // wake it up if it drifted into sleep / a long act
    if (world.cat.act.k === "sleep" || world.cat.carrying) {
      world.petCat();
      await sleep(300);
    }
    if (!(await waitReady(world))) {
      setStatus(`等不到空闲，跳过：${EGGS[i].name}`);
      return false;
    }
    if (!world.egg(kind)) {
      setStatus(`触发失败：${EGGS[i].name}`);
      return false;
    }
    setStatus(`播放中：${EGGS[i].name} — ${EGGS[i].note}`);
    await waitDone(world, kind);
    setStatus(`播完：${EGGS[i].name}`);
    return true;
  };

  const playAll = async () => {
    if (playing) return;
    stop.current = false;
    setPlaying(true);
    for (let i = 0; i < EGGS.length; i++) {
      if (stop.current) break;
      await playOne(EGGS[i].kind, i);
      if (stop.current) break;
      await sleep(900);
    }
    setPlaying(false);
    setIdx(-1);
    setStatus(stop.current ? "已停止" : "全部播完了，再点一次可以重看");
  };

  return (
    <main
      className="app"
      style={{
        background:
          "radial-gradient(ellipse at 50% 80%, #3a4158 0%, #1a1d28 55%, #0e1016 100%)",
      }}
    >
      <Stage world={world} onQuit={() => {}} />

      <div
        style={{
          position: "fixed",
          left: 16,
          right: 16,
          top: 12,
          zIndex: 50,
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          alignItems: "center",
          pointerEvents: "auto",
        }}
      >
        <button
          type="button"
          onClick={() => void playAll()}
          disabled={playing}
          style={btn(true)}
        >
          {playing ? "连播中…" : "连播全部"}
        </button>
        {playing && (
          <button
            type="button"
            onClick={() => {
              stop.current = true;
            }}
            style={btn(false)}
          >
            停止
          </button>
        )}
        {PREVIEWS.map((p) => (
          <button
            key={p.kind}
            type="button"
            disabled={playing}
            onClick={() => {
              const ok = world.preview(p.kind);
              setIdx(-1);
              setStatus(ok ? `看看效果：${p.name} — ${p.note}` : `现在不行（猫不在地面上或正在做别的），再点一次：${p.name}`);
            }}
            style={btn(false)}
          >
            {p.name}
          </button>
        ))}
        {DECORS.map((d) => (
          <button key={d.kind} type="button" disabled={playing} onClick={() => world.toggleDecor(d.kind)} style={btn(false)}>
            {d.name}
          </button>
        ))}
        {EGGS.map((e, i) => (
          <button
            key={e.kind}
            type="button"
            disabled={playing}
            onClick={() => {
              void (async () => {
                setPlaying(true);
                await playOne(e.kind, i);
                setPlaying(false);
                setIdx(-1);
              })();
            }}
            style={{
              ...btn(false),
              outline: idx === i ? "2px solid #ffd27a" : undefined,
              opacity: playing && idx !== i ? 0.45 : 1,
            }}
          >
            {e.name}
          </button>
        ))}
      </div>

      <div
        style={{
          position: "fixed",
          left: 16,
          bottom: 14,
          zIndex: 50,
          color: "#f2f0e8",
          background: "rgba(0,0,0,0.45)",
          padding: "8px 12px",
          borderRadius: 8,
          maxWidth: "min(560px, 90vw)",
          lineHeight: 1.4,
        }}
      >
        {status}
      </div>
    </main>
  );
}

function btn(primary: boolean): CSSProperties {
  return {
    border: "none",
    borderRadius: 8,
    padding: "8px 12px",
    cursor: "pointer",
    background: primary ? "#ffd27a" : "rgba(255,255,255,0.14)",
    color: primary ? "#1b1422" : "#f2f0e8",
    fontWeight: primary ? 700 : 500,
  };
}
