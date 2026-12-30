import { createEnding } from "../end/ending.ts";
import { createPlanner } from "../plan/planner.ts";
import { simulate } from "../rules/simulate.ts";
import { duration } from "../shared/moment.ts";
import type { Plan, Planner, Recording, Scenario } from "../shared/types.ts";
import { createField } from "../view/field.ts";
import { inksOf } from "../view/inks.ts";
import { bar, element, find, heading } from "./dom.ts";

export interface OpenBattle {
  /** Draws the next picture. */
  tick(seconds: number): void;
  sound(on: boolean): void;
  dispose(): void;
}

/** One battle from its plan to its ending and back, until it is disposed of. */
export async function openBattle(scenario: Scenario): Promise<OpenBattle> {
  const field = await createField(find("field"), scenario);
  const page = find("page");
  const flat = !(await navigator.gpu?.requestAdapter());
  for (const [i, ink] of inksOf(scenario).entries()) document.body.style.setProperty(["--ours", "--theirs"][i], ink);

  /** The player's plan outlives a battle, so that trying again starts from what was drawn. */
  let plan = kept() ?? scenario.armies[0].plan;
  /** What the commander's own plan leads to. */
  const own = fight(scenario.armies[0].plan);
  const isOwn = (by: Plan) => JSON.stringify(by) === JSON.stringify(scenario.armies[0].plan);
  let recording = isOwn(plan) ? own : fight(plan);
  /** The plan that the recording shows. It lags behind while a line is dragged. */
  let fought = plan;
  const foresight = new Worker(new URL("./foresight.worker.ts", import.meta.url), { type: "module" });
  foresight.postMessage({ scenario });
  /** The plan being worked out beside the page. */
  let asked: Plan | null = null;
  /** Takes the present screen's own marks away. */
  let clear: () => void = () => {};
  /** What runs on every picture until the next screen takes over. */
  let tick: (seconds: number) => void = () => {};

  /** The drawn plan survives a reload, until the battle's own armies change. */
  function keep() {
    try {
      localStorage.setItem(`plan-${scenario.id}`, JSON.stringify({ made: JSON.stringify(scenario), plan }));
    } catch {
      // A page without storage still plays.
    }
  }
  function kept(): Plan | null {
    try {
      const { made, plan } = JSON.parse(localStorage.getItem(`plan-${scenario.id}`) ?? "{}");
      return made === JSON.stringify(scenario) ? plan : null;
    } catch {
      return null;
    }
  }

  function fight(by: Plan) {
    return simulate(scenario, [by, scenario.armies[1].plan]);
  }

  function planning() {
    field.look("plan");
    const planner: Planner = createPlanner(find("plan"), field, scenario, plan, (drawn) => {
      plan = drawn;
      for (const p of page.querySelectorAll("header p")) p.classList.add("read");
      keep();
    });
    planner.preview(recording);
    foresight.onmessage = ({ data }: MessageEvent<Recording>) => {
      if (asked) fought = asked;
      asked = null;
      recording = data;
      planner.preview(recording);
    };
    clear = () => {
      foresight.onmessage = () => (asked = null);
      planner.dispose();
    };
    const start = () => {
      clear();
      if (isOwn(plan)) recording = own;
      else if (fought !== plan) recording = fight(plan);
      fought = plan;
      watching();
    };
    const go = element("button", { className: "main", textContent: "Fight", onclick: start });
    const top = heading(`${scenario.title}, ${scenario.date}`, scenario.story);
    if (isOwn(plan)) top.append(element("p", { textContent: `The arrows are ${scenario.armies[0].general}'s own plan. Fight it, or draw a better one.` }));
    if (flat) top.append(element("p", { className: "stays", textContent: "This browser cannot draw the soldiers, so each unit is a block. Current versions of Chrome, Edge and Safari can." }));
    page.replaceChildren(top, bar(go));
    tick = () => {
      if (fought !== plan && !asked) foresight.postMessage({ plan: (asked = plan) });
      field.show(recording, 0);
    };
  }

  function watching(from = 0) {
    clear = () => {};
    field.look("watch");
    const end = duration(recording);
    let time = from;
    let paused = false;
    const line = element("input", { type: "range", min: "0", max: String(end), step: "0.1", value: "0", oninput: () => (time = Number(line.value)) });
    line.setAttribute("aria-label", "Time");
    const marks = recording.happenings.filter((h) => h.kind === "break").map((h) => {
      const { name, side } = scenario.units[h.unit];
      const mark = element("button", { className: `mark side-${side}`, title: `${name} broke`, onclick: () => (time = Math.max(0, h.time - 4)) });
      mark.setAttribute("aria-label", `See ${name} break`);
      mark.style.left = `${(h.time / end) * 100}%`;
      return mark;
    });
    const pause = element("button", {
      className: "pause",
      onclick() {
        paused = !paused;
        pause.textContent = paused ? "Play" : "Pause";
      },
      textContent: "Pause",
    });
    const back = element("button", { textContent: "Change the plan", onclick: planning });
    page.replaceChildren(heading(scenario.title, ""), bar(pause, element("div", { className: "line" }, ...marks, line), back));
    tick = (seconds) => {
      if (!paused) time = Math.min(end, time + seconds * field.pace());
      line.value = String(time);
      field.show(recording, time);
      if (time >= end) ending();
    };
  }

  function ending() {
    page.replaceChildren();
    const shown = createEnding(page, field, scenario, recording, own, { plan: () => (clear(), planning()), watch: (time) => (clear(), watching(time)) });
    clear = () => shown.dispose();
    tick = shown.tick;
  }

  planning();
  return {
    tick: (seconds) => tick(seconds),
    sound: (on) => field.sound(on),
    dispose() {
      clear();
      foresight.terminate();
      page.replaceChildren();
      field.dispose();
    },
  };
}
