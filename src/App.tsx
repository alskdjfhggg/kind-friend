import { useEffect, useState } from "react";
import { Stage } from "./components/Stage";
import { quitApp, viewScale } from "./core/window";
import { World } from "./core/world";

export function App() {
  const [world] = useState(() => {
    const w = new World(Math.random, window.innerWidth / viewScale(), window.innerHeight / viewScale());
    // handy for poking at behaviours from the dev console
    if (import.meta.env.DEV) (window as unknown as { __world: World }).__world = w;
    return w;
  });

  // `?static` keeps replaying the dead-television scare so it can be looked at in a browser.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("static")) return;
    world["eggMean"] = 1e12;
    world["firstEggT"] = 1e12;
    world["lizardT"] = 1e12;
    let stop = false;
    const loop = () => {
      if (stop) return;
      if (!world.fx) world.egg("static");
      window.setTimeout(loop, world.fx ? 500 : 6000);
    };
    const kick = window.setTimeout(loop, 400);
    return () => {
      stop = true;
      window.clearTimeout(kick);
    };
  }, [world]);

  return (
    <main className="app">
      <Stage world={world} onQuit={() => void quitApp()} />
    </main>
  );
}
