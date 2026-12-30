import type { CreatePlanner, Vec } from "../shared/types.ts";

/** A placeholder: drag a unit to move where it starts. */
export const createPlanner: CreatePlanner = (host, field, scenario, first, change) => {
  let plan = first;
  let held: { unit: string; from: Vec; at: Vec } | null = null;
  const stop = new AbortController();
  const { min, max } = scenario.armies[0].zone;
  const point = (e: PointerEvent) => {
    const box = host.getBoundingClientRect();
    return field.toGround({ x: e.clientX - box.left, y: e.clientY - box.top });
  };
  const on = (name: "pointerdown" | "pointermove" | "pointerup", act: (e: PointerEvent) => void) => host.addEventListener(name, act, { signal: stop.signal });
  on("pointerdown", (e) => {
    const p = point(e);
    const near = plan.map((o) => ({ o, far: Math.hypot(o.start.at.x - p.x, o.start.at.y - p.y) })).sort((a, b) => a.far - b.far)[0];
    if (near.far > 40) return;
    held = { unit: near.o.unit, from: p, at: near.o.start.at };
    host.setPointerCapture(e.pointerId);
  });
  on("pointermove", (e) => {
    if (!held) return;
    const { unit, from, at } = held;
    const p = point(e);
    const to = { x: Math.max(min.x, Math.min(max.x, at.x + p.x - from.x)), y: Math.max(min.y, Math.min(max.y, at.y + p.y - from.y)) };
    plan = plan.map((o) => (o.unit === unit ? { ...o, start: { ...o.start, at: to } } : o));
    change(plan);
  });
  on("pointerup", () => (held = null));
  return { preview() {}, dispose: () => stop.abort() };
};
