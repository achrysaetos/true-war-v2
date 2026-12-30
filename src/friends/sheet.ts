import "./sheet.css";
import { element } from "../app/dom.ts";
import { signed } from "./letters.ts";
import { kept, keepName } from "./kept.ts";

/** A sheet of paper over everything, with words and ways to go on. */
export function sheet(title: string, words: string[], ...ways: Node[]): HTMLElement {
  return element("main", { className: "letter" }, element("article", {}, element("h1", { textContent: title }), ...words.map((textContent) => element("p", { textContent })), ...ways));
}
export const button = (textContent: string, onclick: () => void, className = "") => element("button", { textContent, onclick, className });
export const row = (...children: Node[]) => element("div", { className: "row" }, ...children);
export const small = (textContent: string) => element("p", { className: "small", textContent });

/** The wax on a sealed plan. It ran a little before it set. */
export function wax(ink: string): SVGSVGElement {
  const made = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  made.setAttribute("viewBox", "-50 -50 100 100");
  made.setAttribute("aria-hidden", "true");
  made.setAttribute("class", "wax");
  made.style.color = ink;
  made.innerHTML = `<path d="M0-41C12-44 21-36 30-31C41-25 39-12 42-1C45 11 37 20 31 29C24 38 12 38 1 42C-10 45-20 36-29 30C-39 23-38 11-42 0C-45-12-36-21-30-30C-23-39-11-38 0-41Z"/><circle r="27"/><path class="stamp" d="M-13 13V-3Q-13-15 0-15T13-3V13M-13 1H13M0-15V13"/>`;
  return made;
}

export function signature(): HTMLElement {
  const name = element("input", { id: "signature", value: kept().name, maxLength: 24, placeholder: "Your name", autocomplete: "nickname" });
  name.oninput = () => keepName(signed(name.value));
  return element("p", { className: "signature" }, element("label", { htmlFor: "signature", textContent: "Signed" }), name);
}

/** Copies a letter, says what to do with it, and shows it to copy by hand where the browser does not allow more. */
export function sending(label: string, make: () => { text: string; short: boolean }, done: string): HTMLElement {
  const said = element("p", { className: "said", role: "status" });
  const shown = element("textarea", { readOnly: true, hidden: true, rows: 3 });
  shown.setAttribute("aria-label", "The letter");
  const copy = button(label, () => {
    const { text, short } = make();
    const by = (copied: boolean) => {
      said.textContent = copied ? `Copied. ${done}${short ? "" : " It is a message and not only a link, because the plan is a long one. Send all of it."}` : `Copy this yourself. ${done}`;
      shown.value = text;
      shown.hidden = copied;
      if (!copied) shown.select();
    };
    navigator.clipboard ? navigator.clipboard.writeText(text).then(() => by(true), () => by(false)) : by(false);
  }, "main");
  return element("div", { className: "sending" }, copy, said, shown);
}
