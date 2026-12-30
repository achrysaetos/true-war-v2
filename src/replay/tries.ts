import "./replay.css";
import { capital } from "../shared/called.ts";
import { clock, duration } from "../shared/moment.ts";
import type { Recording, Scenario } from "../shared/types.ts";
import { type Attempt, names, stem } from "./attempts.ts";
import { element, line, svg } from "../app/dom.ts";

const of = (name: string) => `${name}'s`;

export const result = ({ outcome: { winner } }: Recording) => (winner === null ? "No victor" : winner === 0 ? "Victory" : "Defeat");

/** What sets an attempt apart from the one it came from. */
export function called(scenario: Scenario, attempts: Attempt[], i: number, opening = `${of(scenario.armies[0].general)} plan`): string {
  const from = stem(attempts, i);
  if (!from) return JSON.stringify(attempts[i].plan) === JSON.stringify(scenario.armies[0].plan) ? capital(opening) : "Your first plan";
  const who = names(scenario, from.units);
  return from.time ? `New orders at ${clock(from.time)}: ${who}` : `New plan: ${who}`;
}

interface Doors {
  /** What the plan is called that the player starts from, when it is not the commander's own. */
  opening?: string;
  recording(attempt: Attempt): Recording;
  open(attempt: Attempt): void;
  compare(attempt: Attempt): void;
}

/** Where an attempt goes its own way. */
export const begun = ({ turns }: Attempt) => turns.at(-1)?.time ?? 0;

const HIGH = 40, WIDE = 240, EDGE = 8;

/** A button that unfolds every attempt as a tree of lines: each leaves the one it came from where they part, and ends in its colour. */
export function tries(scenario: Scenario, attempts: Attempt[], current: Attempt | null, doors: Doors): HTMLElement {
  const box = element("div", { className: "tries" });
  if (!attempts.some((a) => a !== current)) return box;
  const button = element("button", { textContent: attempts.length === 1 ? "1 try" : `${attempts.length} tries` });
  const sheet = element("div", { className: "sheet", hidden: true });
  const fold = (open: boolean) => {
    sheet.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open && !sheet.childElementCount) sheet.append(...tree());
    if (open) sheet.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  };
  button.onclick = () => fold(sheet.hidden !== false);
  box.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !sheet.hidden) (e.stopPropagation(), fold(false), button.focus());
  });
  box.addEventListener("focusout", (e) => e.relatedTarget && !box.contains(e.relatedTarget as Node) && fold(false));
  fold(false);
  box.append(sheet, button);
  return box;

  function tree() {
    // how a battle ends is told by watching it
    const fought = attempts.map((attempt) => (attempt.seen ? doors.recording(attempt) : null));
    const longest = Math.max(...fought.map((made) => (made ? duration(made) : 0)), ...attempts.map(begun)) || 1;
    const x = (time: number) => EDGE + (time / longest) * (WIDE - EDGE * 2);
    const y = (i: number) => (i + 0.5) * HIGH;
    const drawing = svg("svg", { class: "lines", width: WIDE, height: attempts.length * HIGH, "aria-hidden": "true" });
    const rows = attempts.map((attempt, i) => {
      const from = stem(attempts, i), own = attempt === current;
      const made = fought[i], winner = made?.outcome.winner ?? null, ends = made ? duration(made) : begun(attempt), side = winner === null ? "" : `side-${winner}`;
      const way = from?.time ? [[x(from.time), y(from.from)], [x(from.time), y(i) - 8], [x(from.time) + 8, y(i)]] : [[x(0), y(i)]];
      drawing.append(
        svg("polyline", { class: own ? "own" : "", points: line([...way, [x(ends), y(i)]].map(([x, y]) => ({ x, y }))) }),
        ...(made ? [svg("circle", { class: side, cx: x(ends), cy: y(i), r: own ? 6 : 4.5 })] : []),
      );
      const open = element("button", { className: "try", onclick: () => doors.open(attempt) }, element("span", { textContent: called(scenario, attempts, i, doors.opening) }), element("strong", { textContent: made ? result(made) : "Unfinished", className: side }));
      if (own) open.setAttribute("aria-current", "true");
      const beside = element("button", { className: "beside", textContent: "Compare", onclick: () => doors.compare(attempt) });
      beside.setAttribute("aria-label", `Compare with: ${called(scenario, attempts, i, doors.opening)}`);
      if (own || !current || !made) beside.style.visibility = "hidden";
      return element("li", {}, open, beside);
    });
    return [drawing, element("ol", {}, ...rows)];
  }
}
