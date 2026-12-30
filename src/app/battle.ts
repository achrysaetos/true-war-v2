import { createEnding, type Onward } from "../end/ending.ts";
import { createPlanner } from "../plan/planner.ts";
import { plain } from "../friends/plans.ts";
import { simulate } from "../rules/simulate.ts";
import { layout } from "../shared/formation.ts";
import { duration } from "../shared/moment.ts";
import type { Plan, Planner, Recording, Scenario, Simulate } from "../shared/types.ts";
import { createField } from "../view/field.ts";
import { inksOf } from "../view/inks.ts";
import { bar, element, find, heading } from "./dom.ts";

/** A battle about to be opened, whoever made it: the atlas, a challenge, the player's own hand or a war. */
export interface Match {
  /** As the player leads it, see `led`. The plans in it are the enemy's and the one the player starts from. */
  scenario: Scenario;
  /** The name its drawn plan is kept under. */
  keep: string;
  /** Further ways on from the ending, each a button beside "Change the plan". */
  onward?: (plan: Plan, recording: Recording) => Onward[];
  /** Said at the ending about this plan. */
  note?: (plan: Plan, recording: Recording) => string;
  /** Other rules than those of this page, and the file they come from. */
  rules?: { simulate: Simulate; plain: typeof plain; file?: string };
  /** Shows the battle of the starting plan at once. */
  begin?: "watch";
  /** What the plan is for, when it is not to be fought here. The battle is then only a trial. */
  seal?: { label: string; go(plan: Plan): void };
}

export interface Page {
  /** Draws the next picture. */
  tick(seconds: number): void;
  sound(on: boolean): void;
  dispose(): void;
}

/** One battle from its plan to its ending and back, until it is disposed of. */
export async function openBattle({ scenario, keep: name, onward, note, rules = { simulate, plain }, begin, seal }: Match): Promise<Page> {
  const field = await createField(find("field"), scenario);
  const page = find("page");
  for (const [i, ink] of inksOf(scenario).entries()) document.body.style.setProperty(["--ours", "--theirs"][i], ink);

  /** The player's plan outlives a battle, so that trying again starts from what was drawn. */
  let plan = rules.plain((!begin && kept()) || scenario.armies[0].plan, scenario);
  let recording = fight();
  /** The plan that the recording shows. It lags behind while a line is dragged. */
  let fought = plan;
  const foresight = new Worker(new URL("./foresight.worker.ts", import.meta.url), { type: "module" });
  foresight.postMessage({ scenario, file: rules.file });
  /** The plan being worked out beside the page. */
  let asked: Plan | null = null;
  /** Takes the present screen's own marks away. */
  let clear: () => void = () => {};
  /** What runs on every picture until the next screen takes over. */
  let tick: (seconds: number) => void = () => {};

  /** The drawn plan survives a reload, until the battle's own armies change. */
  function keep() {
    try {
      localStorage.setItem(`plan-${name}`, JSON.stringify({ made: JSON.stringify(scenario), plan }));
    } catch {
      // A page without storage still plays.
    }
  }
  function kept(): Plan | null {
    try {
      const { made, plan } = JSON.parse(localStorage.getItem(`plan-${name}`) ?? "{}");
      return made === JSON.stringify(scenario) ? plan : null;
    } catch {
      return null;
    }
  }

  function fight() {
    return rules.simulate(scenario, [plan, scenario.armies[1].plan]);
  }

  function planning() {
    field.look("plan");
    const planner: Planner = createPlanner(find("plan"), field, scenario, plan, (drawn) => {
      plan = rules.plain(drawn, scenario);
      page.querySelector("header p")?.classList.add("read");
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
      if (fought !== plan) recording = fight();
      fought = plan;
      watching();
    };
    const go = seal
      ? [element("button", { textContent: "Try it first", onclick: start }), element("button", { className: "main", textContent: seal.label, onclick: () => seal.go(plan) })]
      : [element("button", { className: "main", textContent: "Fight", onclick: start })];
    page.replaceChildren(heading(`${scenario.title}, ${scenario.date}`, scenario.armies[0].story), bar(...go));
    tick = () => {
      if (fought !== plan && !asked) foresight.postMessage({ plan: (asked = plan) });
      field.show(drawn(), 0);
    };
  }

  /** The recording with everyone where the plan puts him, so that the men go with the hand and do not wait for the battle to be worked out. */
  let standing = recording;
  let stands = plan;
  function drawn() {
    if (stands === plan && standing.frames[1] === recording.frames[1]) return standing;
    stands = plan;
    const starts = new Map(plan.map((order) => [order.unit, order.start]));
    const first = recording.frames[0].map((state, i) => {
      const start = starts.get(scenario.units[i].id);
      return start ? { ...state, ...start, depth: layout(scenario.units[i], start.width).depth } : state;
    });
    return (standing = { ...recording, frames: [first, ...recording.frames.slice(1)] });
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
    const shown = createEnding(page, field, scenario, recording, { plan: () => (clear(), planning()), watch: (time) => (clear(), watching(time)), slide: (y) => (find("field").style.transform = y ? `translateY(${y}px)` : ""), onward: onward?.(plan, recording), note: note?.(plan, recording) });
    clear = () => shown.dispose();
    tick = shown.tick;
  }

  begin ? watching() : planning();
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
