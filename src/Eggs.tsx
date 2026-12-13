import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Stage } from "./components/Stage";
import { viewScale } from "./core/window";
import { World, type EggKind } from "./core/world";
import { RARE_TANK_CHANCE, tankSetup } from "./core/decor";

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
  { kind: "gift", name: "猫送花", note: "猫叼一朵花放到兔子面前" },
  { kind: "thunder", name: "雷雨闪电", note: "暴雨下起来，闪电连闪，屏幕闪白光，猫吓一跳" },
  { kind: "heartrain", name: "爱心雨", note: "满屏爱心往下飘，猫开心地坐着" },
  { kind: "choir", name: "猫兔合唱", note: "猫和兔子一起唱歌，音符一个个飘起来" },
  { kind: "bubbles", name: "泡泡", note: "一串泡泡从地上冒出来，往上飘走" },
  { kind: "butterflies", name: "蝴蝶群", note: "蝴蝶从屏幕两边飞进来，猫盯着看" },
  { kind: "fireflies", name: "萤火虫夜", note: "一群萤火虫在屏幕上飞，猫跟着看" },
  { kind: "snowfall", name: "大雪", note: "雪下得很大，猫会打喷嚏" },
  { kind: "static", name: "坏电视", note: "整屏无规律雪花，大约五秒，然后恢复" },
  { kind: "lizardcandy", name: "蜥蜴吃糖", note: "包装糖果出现，蜥蜴变大张嘴连包装吃掉（开场两分钟内也会触发）" },
];

/** Behaviours to look at on their own (not surprises). */
const PREVIEWS: {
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
    | "lizardcandy";
  name: string;
  note: string;
}[] = [
  { kind: "belly", name: "翻肚皮", note: "翻过来躺着，脖子和身体之间不再凹陷" },
  { kind: "bellybunny", name: "翻肚皮+兔子", note: "翻肚皮时兔子跳上肚子趴着" },
  { kind: "hangpeek", name: "倒挂偷看", note: "挂在屏幕顶边，倒着往下看" },
  { kind: "lizardcarry", name: "叼蜥蜴", note: "叼着走一小段，一路冒爱心，过一会放下" },
  { kind: "lizardsniff", name: "闻蜥蜴", note: "凑近闻一闻，冒爱心" },
  { kind: "lizardpaw", name: "拍蜥蜴", note: "爪子拍到后背，冒爱心" },
  { kind: "lizardnudge", name: "拨弄蜥蜴", note: "爪子拨后背，冒爱心" },
  { kind: "lizardnuzzle", name: "蹭蜥蜴", note: "脸蹭后背，冒爱心" },
  { kind: "lizardlick", name: "舔蜥蜴", note: "低头舔后背，冒爱心" },
  { kind: "lizardsitby", name: "挨着坐", note: "坐到旁边陪着，冒爱心" },
  { kind: "lizardcandy", name: "蜥蜴吃糖", note: "包装糖出现在嘴齐平的空中，变大后连包装吃掉" },
];

/** Background things, as the right-click menu adds them. */
const DECORS: { kind: "tank" | "bed" | "tree" | "tower" | "garden" | "blanket" | "xmas"; name: string }[] = [
  { kind: "tank", name: "＋鱼缸" },
  { kind: "bed", name: "＋猫窝" },
  { kind: "tree", name: "＋树" },
  { kind: "tower", name: "＋猫爬架" },
  { kind: "garden", name: "＋花园" },
  { kind: "blanket", name: "＋小毯子" },
  { kind: "xmas", name: "＋Merry Christmas" },
];

function clearKind(w: World, kind: "tree" | "tower" | "bed" | "tank") {
  for (const d of w.decor.filter((x) => x.kind === kind && !x.temp)) w.removeDecor(d.id);
}

/** Cat walks to the bed (added if missing) and curls up in it. Wakes the cat first if needed. */
async function catToBed(w: World): Promise<boolean> {
  if (w.cat.act.k === "sleep" || w.cat.carrying || w.cat.held) {
    w.petCat();
    await sleep(300);
  }
  if (!(await waitReady(w, 12000))) return false;
  let bed = w.decor.find((d) => d.kind === "bed" && !d.carried);
  if (!bed) {
    let x = Math.random() * w.w;
    const clear = (px: number) => Math.abs(px - w.cat.x) >= 320 && w.decor.every((d) => Math.abs(px - d.x) > d.w / 2 + 130);
    for (let i = 0; i < 40 && !clear(x); i++) x = 100 + Math.random() * (w.w - 200);
    bed = w.addDecor("bed", { x });
  }
  return w["startDecorVisit"](bed) as boolean;
}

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
      w["ambient"] !== null ||
      w.decor.some((d) => d.temp) ||
      w["gift"] !== null ||
      w["candyEgg"] !== null ||
      w.candy !== null ||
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
    w["firstEggT"] = 1e12;
    w["lizardCandyT"] = 1e12;
    w["lizardBootCarryT"] = 1e12;
    w["lastLizardPlay"] = 1e12;
    (window as unknown as { __world: World }).__world = w;
    return w;
  });
  const [idx, setIdx] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("点「连播全部」或点下面某一个");
  const stop = useRef(false);
  const rareIdx = useRef(-1);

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
        <button
          type="button"
          disabled={playing}
          style={btn(true)}
          onClick={() => {
            if (world.hasXmas()) {
              world.toggleDecor("xmas");
              setStatus("Merry Christmas 已关掉（帽子也摘了）；再点一次会换一套新的");
            } else {
              world.toggleDecor("xmas");
              setStatus("Merry Christmas：不同的树、花环、礼物包装、飘雪；猫和兔子都戴上圣诞帽");
            }
          }}
        >
          Merry Christmas
        </button>
        <button
          type="button"
          disabled={playing}
          style={btn(true)}
          onClick={() => {
            setStatus("猫走向猫窝，进去后窝外的身体会被遮住……");
            void catToBed(world).then((ok) => {
              if (!ok) setStatus("现在猫忙着别的，过一会儿再点一次");
            });
          }}
        >
          猫进窝睡觉
        </button>
        <button
          type="button"
          disabled={playing}
          style={btn(true)}
          onClick={() => {
            // a big tank with the next rare creature in it: octopus, mermaid, blowfish, seahorse, jellyfish
            const names = ["章鱼", "美人鱼", "河豚", "海马", "水母"];
            rareIdx.current = (rareIdx.current + 1) % 5;
            const sp = 4 + rareIdx.current;
            let v = 2;
            for (let i = 0; i < 4000; i++) {
              const cand = 2 + 3 * i; // v % 3 === 2: the biggest tank
              if (tankSetup(cand).fish.some((f) => f.species === sp)) {
                v = cand;
                break;
              }
            }
            clearKind(world, "tank");
            world.addDecor("tank", { v, x: world.w * 0.5 });
            setStatus(`稀有鱼缸：${names[rareIdx.current]}（每个鱼缸约 ${Math.round(RARE_TANK_CHANCE * 100)}% 概率里面会有稀有的；再点换下一种）`);
          }}
        >
          稀有鱼缸
        </button>
        <button
          type="button"
          disabled={playing}
          style={btn(false)}
          onClick={() => {
            clearKind(world, "tree");
            const n = 2 + Math.floor(Math.random() * 3);
            for (let i = 0; i < n; i++) world.addDecor("tree", { x: ((i + 0.3 + Math.random() * 0.4) / n) * world.w });
            setStatus("换了一批树：形状、颜色、果子/花、大小都随机（红色会落叶，粉色会飘花瓣）");
          }}
        >
          换一批树
        </button>
        <button
          type="button"
          disabled={playing}
          style={btn(false)}
          onClick={() => {
            const old = world.decor.find((d) => d.kind === "tower" && !d.temp);
            const style = old ? (old.v + 1) % 5 : 0;
            clearKind(world, "tower");
            world.addDecor("tower", { v: style + 5 * Math.floor(Math.random() * 5) });
            setStatus(`猫爬架款式 ${style + 1}/5（再点换下一款）`);
          }}
        >
          换猫爬架款式
        </button>
        <button
          type="button"
          disabled={playing}
          style={btn(false)}
          onClick={() => {
            for (const d of world.decor.filter((x) => !x.temp)) world.removeDecor(d.id);
            setStatus("背景清空了");
          }}
        >
          清空背景
        </button>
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
