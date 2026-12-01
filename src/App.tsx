import { useState } from "react";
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

  return (
    <main className="app">
      <Stage world={world} onQuit={() => void quitApp()} />
    </main>
  );
}
