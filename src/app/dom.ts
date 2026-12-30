import type { Vec } from "../shared/types.ts";

export const find = (id: string) => document.getElementById(id)!;

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}
export const heading = (title: string, text: string, date?: string) => element("header", {}, element("h1", { textContent: title }, ...(date ? [element("span", { textContent: `, ${date}` })] : [])), element("p", { textContent: text }));
export const bar = (...children: Node[]) => element("div", { className: "bar" }, ...children);

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, values: Record<string, unknown> = {}, ...children: (Node | string)[]): SVGElementTagNameMap[K] {
  const made = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(values)) if (value !== undefined && value !== false) made.setAttribute(name, String(value));
  made.append(...children);
  return made;
}
/** Places as the `points` of a line or an outline. */
export const line = (points: Vec[]) => points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
