import { why } from "../rules/why.ts";
import type { FieldView, Plan, Scenario, UnitState, Vec } from "../shared/types.ts";
import { element, find } from "./dom.ts";

/** Pixels that a hand may tremble between down and up for it to be a click and no drag. */
const STILL = 6;

/** Set once the player has asked about a unit, and then no hint is needed any more. */
let known = false;

/** While a battle runs: a click on men tells who they are and why they do what they do, until the next click. `planOf` is the plan a side follows at a second. */
export function createAsking(page: HTMLElement, field: FieldView, scenario: Scenario, planOf: (side: 0 | 1, time: number) => Plan) {
  const name = element("strong"), reason = element("span"), words = element("p", { className: "asking", hidden: true }, name, reason), mark = element("i", { className: "asked", hidden: true });
  words.setAttribute("role", "status");
  page.before(mark);
  const host = find("field"), stop = new AbortController(), touch = matchMedia("(pointer: coarse)").matches;
  let unit = -1, down: (Vec & { id: number }) | null = null;
  const on = (kind: "pointerdown" | "pointerup" | "pointercancel", act: (e: PointerEvent) => void) => addEventListener(kind, act, { signal: stop.signal });
  // a second finger means the view and no unit
  on("pointerdown", (e) => (down = !down && e.button === 0 && !(e.target instanceof Element && e.target.closest("button, input, a")) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null));
  on("pointercancel", () => (down = null));
  on("pointerup", (e) => {
    const from = down;
    down = null;
    if (!from || from.id !== e.pointerId || Math.hypot(e.clientX - from.x, e.clientY - from.y) > STILL) return;
    const { left, top } = host.getBoundingClientRect(), found = field.unitAt({ x: e.clientX - left, y: e.clientY - top });
    unit = found === unit ? -1 : found;
    known ||= unit >= 0;
  });
  return {
    words,
    show(states: UnitState[], time: number, paused: boolean) {
      const state = states[unit];
      if (state?.doing === "gone") unit = -1;
      const asked = unit >= 0;
      words.hidden = !asked && (known || !paused);
      mark.hidden = !asked;
      if (!asked) return void ((name.textContent = ""), (reason.textContent = `${touch ? "Tap" : "Click"} on any men to see why they do what they do.`));
      const { side, name: called } = scenario.units[unit], at = field.toScreen(state.at);
      name.textContent = `${called}. `;
      name.className = mark.className = `asked side-${side}`;
      reason.textContent = why(scenario, planOf(side, time), unit, state);
      mark.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    },
    dispose() {
      stop.abort();
      words.remove();
      mark.remove();
    },
  };
}
