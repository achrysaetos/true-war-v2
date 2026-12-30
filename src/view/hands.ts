import type { Camera } from "./camera.ts";
import { clamp } from "./math.ts";

/** Lets the player drag, turn and zoom the view while `may` says so. Answers with a way to stop. */
export function hands(camera: Camera, host: HTMLElement, may: () => boolean, moved: () => void): () => void {
  const stop = new AbortController(), down = new Map<number, [number, number]>();
  let gap = 0;
  // other layers lie over the picture, so the whole page is listened to, apart from what can be pressed
  const mine = (e: Event): boolean => may() && !(e.target instanceof Element && e.target.closest("button, input, a"));
  const on = <K extends "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "wheel" | "contextmenu">(name: K, act: (e: WindowEventMap[K]) => void): void => window.addEventListener(name, act, { signal: stop.signal, passive: false });
  const taken = (): void => {
    camera.ease = 0.12;
    moved();
  };
  on("contextmenu", (e) => mine(e) && e.preventDefault());
  on("pointerdown", (e) => {
    if (!mine(e)) return;
    down.set(e.pointerId, [e.clientX, e.clientY]);
    gap = 0;
  });
  const up = (e: PointerEvent): void => void down.delete(e.pointerId);
  on("pointerup", up);
  on("pointercancel", up);
  on("pointermove", (e) => {
    const was = down.get(e.pointerId);
    if (!was || !may()) return;
    const dx = e.clientX - was[0], dy = e.clientY - was[1], tall = host.clientHeight;
    if (dx === 0 && dy === 0) return;
    down.set(e.pointerId, [e.clientX, e.clientY]);
    taken();
    if (down.size > 1) {
      const [a, b] = [...down.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) camera.zoom(gap / g, 0, 0);
      gap = g;
      camera.drag(dx / 2, dy / 2, tall);
    } else if (e.buttons & 2 || e.shiftKey || e.ctrlKey) camera.orbit(dx, dy);
    else camera.drag(dx, dy, tall);
  });
  on("wheel", (e) => {
    if (!mine(e)) return;
    e.preventDefault();
    taken();
    const h = host.clientHeight, r = host.getBoundingClientRect();
    camera.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)), ((e.clientX - r.left - host.clientWidth / 2) / h) * 2, (-(e.clientY - r.top - h / 2) / h) * 2);
  });
  return () => stop.abort();
}
