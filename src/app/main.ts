import "./style.css";
import { cannae } from "../battles/cannae.ts";
import { createEnding } from "../end/ending.ts";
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
let plan = kept() ?? scenario.armies[0].plan;
let recording = fight();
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
    page.querySelector("header p")?.classList.add("read");
    keep();
    drawnAnew = true;
  });
  planner.preview(recording);
  const go = element("button", { className: "main", textContent: "Fight", onclick: () => (fightAnew(), planner.dispose(), watching()) });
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
  const leave = (next: () => void) => (shown.dispose(), next());
  const shown = createEnding(page, field, scenario, recording, { plan: () => leave(planning), watch: (time) => leave(() => watching(time)) });
  tick = shown.tick;
}

addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.target instanceof HTMLButtonElement) return;
  const pause = page.querySelector<HTMLButtonElement>(".pause");
  if (pause) (e.preventDefault(), pause.click());
});

/** Sound wakes at the first press by itself. The choice to go without it is kept. */
function soundButton() {
  const read = () => {
    try {
      return localStorage.getItem("silent") !== "yes";
    } catch {
      return true;
    }
  };
  let on = read();
  const button = element("button", { className: "sound", onclick: () => ((on = !on), tell()) });
  const tell = () => {
    button.textContent = on ? "Sound on" : "Sound off";
    button.setAttribute("aria-pressed", String(on));
    field.sound(on);
    try {
      localStorage.setItem("silent", on ? "no" : "yes");
    } catch {
      // A page without storage still plays.
    }
  };
  tell();
  document.body.append(button);
}

let last = performance.now();
function frame(now: number) {
  tick(Math.min(0.1, (now - last) / 1000));
  last = now;
  requestAnimationFrame(frame);
}
soundButton();
planning();
requestAnimationFrame(frame);
