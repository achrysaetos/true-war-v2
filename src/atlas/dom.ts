type Child = Node | string | null | undefined | false;

/** Makes an element. `on*` props are listeners, the rest are attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else if (k.startsWith("aria-") && v !== undefined) el.setAttribute(k, String(v));
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

export function svg(tag: string, props: Record<string, unknown> = {}, ...children: Child[]): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) if (v !== undefined && v !== false) el.setAttribute(k, String(v));
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}
