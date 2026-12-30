import type { Vec } from "../shared/types.ts";
export { element as make } from "../app/dom.ts";

export function svg(tag: string, values: Record<string, string | number>) {
  const made = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(values)) made.setAttribute(name, String(value));
  return made;
}
export const line = (points: Vec[]) => points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
