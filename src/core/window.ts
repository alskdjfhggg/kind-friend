import { invoke } from "@tauri-apps/api/core";
import {
  currentMonitor,
  cursorPosition,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/**
 * How much the whole scene is shrunk to fit: a phone is a fraction of the width of the desktop the
 * pets were drawn for. 1 on the desktop (and on any browser window wide enough).
 */
export function viewScale(): number {
  if (isTauri() || typeof window === "undefined") return 1;
  return Math.max(0.45, Math.min(1, window.innerWidth / 800));
}

export interface Overlay {
  /** top-left of the window in physical screen pixels */
  x: number;
  y: number;
  /** physical pixels per CSS pixel */
  scale: number;
}

/**
 * Stretch the (transparent, always-on-top) window over the monitor's work area
 * so the pets can roam the whole desktop, and let mouse clicks fall through to
 * whatever is underneath until the pointer is over a pet.
 */
export async function setupOverlay(): Promise<Overlay | null> {
  if (!isTauri()) return null;
  const win = getCurrentWindow();
  await win.setIgnoreCursorEvents(true);
  const monitor = await currentMonitor();
  const area = monitor?.workArea;
  if (area) {
    await win.setPosition(new PhysicalPosition(area.position.x, area.position.y));
    await win.setSize(new PhysicalSize(area.size.width, area.size.height));
  }
  const pos = await win.outerPosition();
  const scale = await win.scaleFactor();
  return { x: pos.x, y: pos.y, scale };
}

/**
 * Poll the global cursor. While the pointer is over something interactive the
 * window captures the mouse; elsewhere it is click-through.
 */
export function startHitTesting(
  overlay: Overlay,
  isHit: (x: number, y: number) => boolean,
  onCursor: (x: number, y: number) => void,
  isBusy: () => boolean,
): () => void {
  const win = getCurrentWindow();
  let ignoring = true;
  let stopped = false;
  let inFlight = false;

  const tick = async () => {
    if (stopped || inFlight) return;
    inFlight = true;
    try {
      const p = await cursorPosition();
      const x = (p.x - overlay.x) / overlay.scale;
      const y = (p.y - overlay.y) / overlay.scale;
      onCursor(x, y);
      const wantIgnore = !(isBusy() || isHit(x, y));
      if (wantIgnore !== ignoring) {
        ignoring = wantIgnore;
        await win.setIgnoreCursorEvents(wantIgnore);
      }
    } catch {
      // the window may be closing
    } finally {
      inFlight = false;
    }
  };

  const id = window.setInterval(() => void tick(), 33);
  return () => {
    stopped = true;
    window.clearInterval(id);
  };
}

interface WinRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The top edge of a window, in CSS px of the overlay. */
export interface WindowTop {
  id: number;
  x0: number;
  x1: number;
  y: number;
  /** bottom edge */
  y1: number;
}

export interface DesktopWatch {
  /** the window in front changed (null: none worth perching on) */
  onFront: (l: WindowTop | null) => void;
  /** which window to keep an eye on (the one the cat is sitting on) */
  watched: () => number | null;
  onWatched: (l: WindowTop | null) => void;
  /** this many keys were pressed since last time (only the count is ever seen) */
  onKeys: (n: number) => void;
  /** whether to keep the list of all windows up to date (while the cat is being carried about) */
  wantWindows: () => boolean;
  /** all visible windows, front to back */
  onWindows: (ls: WindowTop[]) => void;
}

/** Keep an eye on the desktop: the window in front, the one the cat is on, and how busily you are typing. */
export function startDesktopWatch(overlay: Overlay, w: DesktopWatch): () => void {
  const toTop = (r: WinRect | null): WindowTop | null =>
    r
      ? {
          id: r.id,
          x0: (r.x - overlay.x) / overlay.scale,
          x1: (r.x + r.w - overlay.x) / overlay.scale,
          y: (r.y - overlay.y) / overlay.scale,
          y1: (r.y + r.h - overlay.y) / overlay.scale,
        }
      : null;
  let lastKeys: number | null = null;
  const busy = new Set<string>();
  const every = (name: string, ms: number, fn: () => Promise<void>) =>
    window.setInterval(() => {
      if (busy.has(name)) return;
      busy.add(name);
      fn()
        .catch(() => {})
        .finally(() => busy.delete(name));
    }, ms);
  const ids = [
    every("front", 700, async () => w.onFront(toTop(await invoke<WinRect | null>("foreground_window")))),
    every("perch", 120, async () => {
      const id = w.watched();
      if (id === null) return;
      const r = await invoke<WinRect | null>("window_rect", { id });
      if (w.watched() === id) w.onWatched(toTop(r));
    }),
    every("windows", 250, async () => {
      if (!w.wantWindows()) return;
      const rs = await invoke<WinRect[]>("windows_list");
      w.onWindows(rs.map((r) => toTop(r)!));
    }),
    every("keys", 250, async () => {
      const n = await invoke<number>("key_presses");
      if (lastKeys !== null && n > lastKeys) w.onKeys(n - lastKeys);
      lastKeys = n;
    }),
  ];
  return () => ids.forEach((id) => window.clearInterval(id));
}

export async function revealWindow(): Promise<void> {
  if (!isTauri()) return;
  const win = getCurrentWindow();
  await win.show();
  await win.setFocus();
}

export async function quitApp(): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().close();
}
