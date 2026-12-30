import { gliding } from "../shared/keys.ts";
import type { Camera } from "./camera.ts";
import { clamp, turn } from "./math.ts";

/** Radians that two fingers must turn before they mean it: a plain pinch turns a little too. */
const MEANT = 0.15;

/** Lets the player drag, turn and zoom the view while `may` says so. Answers with a way to stop. */
export function hands(camera: Camera, host: HTMLElement, may: () => boolean, moved: () => void): () => void {
  const stop = new AbortController(), down = new Map<number, [number, number]>();
  /** How two fingers lay when one of them last moved, and how far they have turned in all. */
  let pair: { span: number; turned: number; sum: number } | null = null;
  // other layers lie over the picture, so the whole page is listened to, apart from what can be pressed
  const mine = (e: Event): boolean => may() && !(e.target instanceof Element && e.target.closest("button, input, a"));
  const on = <K extends "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "wheel" | "contextmenu">(name: K, act: (e: WindowEventMap[K]) => void): void => window.addEventListener(name, act, { signal: stop.signal, passive: false });
  /** A place on the page as the camera counts it: from the middle, in half heights. */
  const offset = (x: number, y: number): [number, number] => {
    const h = host.clientHeight, r = host.getBoundingClientRect();
    return [((x - r.left - host.clientWidth / 2) / h) * 2, (-(y - r.top - h / 2) / h) * 2];
  };
  const taken = (): void => {
    camera.ease = 0.12;
    moved();
  };
  on("contextmenu", (e) => mine(e) && e.preventDefault());
  on("pointerdown", (e) => {
    if (!mine(e)) return;
    down.set(e.pointerId, [e.clientX, e.clientY]);
    pair = null;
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
    if (down.size === 2) {
      const [a, b] = [...down.values()], span = Math.hypot(a[0] - b[0], a[1] - b[1]), turned = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const [ox, oy] = offset((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      if (pair) {
        camera.zoom(pair.span / Math.max(1, span), ox, oy);
        const by = turn(pair.turned, turned);
        if (Math.abs((pair.sum += by)) > MEANT) camera.want.heading -= by;
        Object.assign(pair, { span, turned });
      } else pair = { span, turned, sum: 0 };
      camera.drag(dx / 2, dy / 2, tall);
    } else if (e.buttons & 2 || e.shiftKey || e.ctrlKey) camera.orbit(dx, dy);
    else camera.drag(dx, dy, tall);
  });
  on("wheel", (e) => {
    if (!mine(e)) return;
    e.preventDefault();
    taken();
    camera.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0022)), ...offset(e.clientX, e.clientY));
  });
  let then = 0, frame = 0;
  const way = gliding(stop.signal, () => {
    if (!frame && may()) (then = performance.now()), (frame = requestAnimationFrame(glide));
  });
  function glide(now: number): void {
    const by = way(Math.max(0.001, (now - then) / 1000));
    then = now;
    frame = 0;
    if ((!by.x && !by.y) || !may() || stop.signal.aborted) return;
    taken();
    camera.drag(by.x, by.y, host.clientHeight);
    frame = requestAnimationFrame(glide);
  }
  return () => stop.abort();
}
