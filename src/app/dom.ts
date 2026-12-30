export const find = (id: string) => document.getElementById(id)!;

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}
export const heading = (title: string, text: string, date?: string) => element("header", {}, element("h1", { textContent: title }, ...(date ? [element("span", { textContent: `, ${date}` })] : [])), element("p", { textContent: text }));
export const bar = (...children: Node[]) => element("div", { className: "bar" }, ...children);
