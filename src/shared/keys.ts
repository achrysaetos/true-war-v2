import type { Vec } from "./types.ts";

/** Pixels a second that the map moves while a key is held. */
const GLIDE = 900;
/** Which way the map moves on the page for each key. */
const KEYS: Record<string, Vec> = { KeyW: { x: 0, y: 1 }, KeyA: { x: 1, y: 0 }, KeyS: { x: 0, y: -1 }, KeyD: { x: -1, y: 0 }, ArrowUp: { x: 0, y: 1 }, ArrowLeft: { x: 1, y: 0 }, ArrowDown: { x: 0, y: -1 }, ArrowRight: { x: -1, y: 0 } };

/** Whether a key is meant for the words somebody is writing. */
export const writing = ({ target }: KeyboardEvent): boolean => target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && target.type !== "range");

/** Listens for the keys that move the map. Answers how many pixels it has moved in some seconds, by the keys held now. */
export function gliding(signal: AbortSignal, pressed: () => void = () => {}): (seconds: number) => Vec {
  const held = new Set<string>();
  addEventListener("keydown", (e) => {
    if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey || writing(e)) return;
    // the line of time that was last moved keeps the arrows to itself
    if (e.target instanceof HTMLInputElement && e.code.startsWith("Arrow")) return;
    held.add(e.code);
    pressed();
  }, { signal });
  addEventListener("keyup", (e) => held.delete(e.code), { signal });
  addEventListener("blur", () => held.clear(), { signal });
  return (seconds) => {
    const x = [...held].reduce((sum, k) => sum + KEYS[k].x, 0), y = [...held].reduce((sum, k) => sum + KEYS[k].y, 0), far = (GLIDE * Math.min(0.05, seconds)) / (Math.hypot(x, y) || 1);
    return { x: x * far, y: y * far };
  };
}
