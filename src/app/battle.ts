import { createEnding } from "../end/ending.ts";
import { createPlanner } from "../plan/planner.ts";
import { simulate } from "../rules/simulate.ts";
import { duration } from "../shared/moment.ts";
import type { Plan, Planner, Scenario } from "../shared/types.ts";
import { createField } from "../view/field.ts";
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

  /** The player's plan outlives a battle, so that trying again starts from what was drawn. */
  let plan = kept() ?? scenario.armies[0].plan;
  let recording = fight();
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

  function fight() {
    return simulate(scenario, [plan, scenario.armies[1].plan]);
  }

  function planning() {
    field.look("plan");
    const planner: Planner = createPlanner(find("plan"), field, scenario, plan, (drawn) => {
      plan = drawn;
      page.querySelector("header p")?.classList.add("read");
      keep();
      drawnAnew = true;
    });
    planner.preview(recording);
    clear = () => planner.dispose();
    const go = element("button", { className: "main", textContent: "Fight", onclick: () => (fightAnew(), clear(), watching()) });
    page.replaceChildren(heading(`${scenario.title}, ${scenario.date}`, scenario.story), bar(go));
    // A mouse reports a drag more often than pictures are drawn, so the battle runs again once per picture at most,
    // and never takes more than a third of the time from the drag itself.
    let drawnAnew = false;
    let rested = 0;
    const fightAnew = () => {
      if (!drawnAnew) return;
      drawnAnew = false;
      const start = performance.now();
      recording = fight();
      const end = performance.now();
      rested = end + (end - start) * 2;
      planner.preview(recording);
    };
    tick = () => {
      if (performance.now() >= rested) fightAnew();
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
    const shown = createEnding(page, field, scenario, recording, { plan: () => (clear(), planning()), watch: (time) => (clear(), watching(time)) });
    clear = () => shown.dispose();
    tick = shown.tick;
  }

  planning();
  return {
    tick: (seconds) => tick(seconds),
    sound: (on) => field.sound(on),
    dispose() {
      clear();
      page.replaceChildren();
      field.dispose();
    },
  };
}
