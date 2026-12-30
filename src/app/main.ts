import "./style.css";
import { cannae } from "../battles/cannae.ts";
import { createPlanner } from "../plan/planner.ts";
import { simulate } from "../rules/simulate.ts";
import { duration } from "../shared/moment.ts";
import type { Plan, Planner } from "../shared/types.ts";
import { createField } from "../view/field.ts";

const find = (id: string) => document.getElementById(id)!;
const scenario = cannae;
const field = await createField(find("field"), scenario);
const page = find("page");

/** The player's plan outlives a battle, so that trying again starts from what was drawn. */
let plan: Plan = scenario.armies[0].plan;
let recording = fight();
/** What runs on every picture until the next screen takes over. */
let tick: (seconds: number) => void = () => {};

function fight() {
  return simulate(scenario, [plan, scenario.armies[1].plan]);
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, props: object = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}
const heading = (title: string, text: string) => element("header", {}, element("h1", { textContent: title }), element("p", { textContent: text }));
const bar = (...children: Node[]) => element("div", { className: "bar" }, ...children);

function planning() {
  field.look("plan");
  const planner: Planner = createPlanner(find("plan"), field, scenario, plan, (drawn) => {
    plan = drawn;
    recording = fight();
    planner.preview(recording);
  });
  planner.preview(recording);
  const go = element("button", { className: "main", textContent: "Fight", onclick: () => (planner.dispose(), watching()) });
  page.replaceChildren(heading(`${scenario.title}, ${scenario.date}`, scenario.story), bar(go));
  tick = () => field.show(recording, 0);
}

function watching() {
  field.look("watch");
  field.sound(true);
  const end = duration(recording);
  let time = 0;
  let paused = false;
  const line = element("input", { type: "range", min: "0", max: String(end), step: "0.1", value: "0", oninput: () => (time = Number(line.value)) });
  line.setAttribute("aria-label", "Time");
  const pause = element("button", { textContent: "Pause", onclick: () => ((paused = !paused), (pause.textContent = paused ? "Play" : "Pause")) });
  const top = heading(scenario.title, "");
  page.replaceChildren(top, bar(pause, line, element("button", { textContent: "Change the plan", onclick: planning })));
  let over = false;
  tick = (seconds) => {
    if (!paused) time = Math.min(end, time + seconds);
    line.value = String(time);
    field.show(recording, time);
    if (over !== time >= end) {
      over = time >= end;
      const { winner, why, lost } = recording.outcome;
      const result = winner === null ? "Nobody won" : `${scenario.armies[winner].name} won`;
      const count = (n: number) => (n * scenario.stands).toLocaleString("en");
      top.replaceChildren(...(over ? heading(result, `${why} ${scenario.armies[0].name} lost ${count(lost[0])} men, ${scenario.armies[1].name} ${count(lost[1])}.`) : heading(scenario.title, "")).childNodes);
    }
  };
}

let last = performance.now();
function frame(now: number) {
  tick(Math.min(0.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(frame);
}
planning();
requestAnimationFrame(frame);
