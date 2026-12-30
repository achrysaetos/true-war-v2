import "./replay.css";
import { type Moment, moments, tell } from "../end/moments.ts";
import { spoken } from "../end/spoken.ts";
import { corners } from "../shared/formation.ts";
import { handheld } from "../shared/handheld.ts";
import { clock, duration, moment } from "../shared/moment.ts";
import type { FieldView, Recording, Scenario, UnitState, Vec } from "../shared/types.ts";
import { type Attempt, names, parting } from "./attempts.ts";
import { differences } from "./difference.ts";
import { element, line, svg } from "../app/dom.ts";
import { result } from "./tries.ts";

export interface Side { attempt: Attempt; recording: Recording; name: string }

/** Battle seconds shown in one of the player's, and how long before the parting the comparison begins. */
const FAST = 3, BEFORE = 3;
/** Metres between two points of a trail. */
const STEP = 6;

/**
 * Two attempts laid over each other on the map. The men are those of one, and wherever the other went differently its units
 * are drawn over them in outline. Below stands what decided each; pressing one gives it the men.
 */
export function compare(host: HTMLElement, field: FieldView, scenario: Scenario, pair: [Side, Side], done: (attempt: Attempt, time: number) => void) {
  const part = parting(pair[0].attempt, pair[1].attempt)!;
  const end = Math.max(...pair.map((p) => duration(p.recording)));
  const decided = pair.map(({ recording }) => moments(scenario, recording).reduce<Moment | null>((a, b) => (a && a.broken.length >= b.broken.length ? a : b), null));
  const start = Math.max(0, part.time - BEFORE);
  let full: 0 | 1 = 0;
  let time = start;
  let paused = false;
  let dragged = false;

  const marks = svg("svg", { class: "overlay", "aria-hidden": "true" });
  const results = pair.map((p) => result(p.recording));
  const later = Math.round(pair[0].recording.outcome.time - pair[1].recording.outcome.time);
  const title = results[0] === results[1] ? `${results[0]} both times${Math.abs(later) < 5 ? "" : `, ${Math.abs(later)} seconds ${later > 0 ? "later" : "sooner"} here`}` : `${results[0]} here, ${results[1].toLowerCase()} there`;
  const same = `${part.time ? `The same battle until ${clock(part.time)}. Then new orders for ` : "Different from the start: "}${names(scenario, part.units)}.`;
  const range = element("input", { type: "range", min: "0", max: String(end), step: "0.1", oninput: () => (time = Number(range.value)), onpointerdown: () => (dragged = true), onpointerup: () => (dragged = false), onpointercancel: () => (dragged = false) });
  range.setAttribute("aria-label", "Time");
  const forked = element("i", { className: "forked", title: "Here they part" });
  forked.style.left = `${(part.time / end) * 100}%`;
  const at = element("span", { className: "clock" });
  const pause = element("button", { className: "pause", onclick: () => play(paused) });
  function play(on: boolean) {
    if (on && time >= end) time = start;
    paused = !on;
    pause.textContent = on ? "Pause" : "Play";
  }
  const tabs = pair.map((p, i) => {
    const words = element("strong");
    const { what } = decided[i] ? tell(scenario, decided[i]!) : { what: [p.recording.outcome.why] };
    words.append(...spoken(scenario, what));
    return element("button", { className: "tab", onclick: () => turn(i as 0 | 1, true) }, element("span", { textContent: `${results[i]} at ${clock(p.recording.outcome.time)}. ${p.name}` }), words);
  });
  const legend = element("p", { className: "legend" });
  const box = element("section", { className: "compare" },
    element("header", {}, element("h1", { textContent: title }), element("p", { textContent: same }), legend),
    element("footer", {}, element("div", { className: "tabs" }, ...tabs), element("div", { className: "bar" }, pause, at, element("div", { className: "line" }, forked, range), element("button", { textContent: "Stop comparing", onclick: () => done(pair[full].attempt, time) }))));

  function turn(to: 0 | 1, jump: boolean) {
    full = to;
    tabs.forEach((t, i) => t.setAttribute("aria-pressed", String(i === to)));
    legend.textContent = `The men are those of the try on the ${to ? "right" : "left"}. Dashed is where the other one had them.`;
    if (jump && decided[to]) (time = decided[to]!.time), play(false);
  }

  const shape = (s: UnitState, name: string) => svg("polygon", { class: name, points: line(corners(s, s.depth).map(field.toScreen)) });
  /** The way of those whose orders differ since the two parted. */
  const followed = part.units.map((id) => scenario.units.findIndex((u) => u.id === id));
  const trail = ({ frames, step }: Recording, unit: number) => {
    const kept: Vec[] = [];
    for (let f = Math.round(part.time / step); f <= Math.min(frames.length - 1, time / step); f++) {
      const { at, doing } = frames[f][unit];
      if (doing === "rout" || doing === "gone") break;
      const last = kept.at(-1);
      if (!last || Math.hypot(at.x - last.x, at.y - last.y) >= STEP) kept.push(at);
    }
    return kept.map(field.toScreen);
  };
  const { width, height } = scenario.ground, whole = [{ x: 0, y: 0 }, { x: width, y: height }];
  /** On a phone the words above and below take so much of the page that the map goes between them. */
  function fit() {
    const [head, foot] = [box.querySelector("header")!, box.querySelector("footer")!], { clientWidth: x, clientHeight: y } = box;
    if (handheld({ x, y })) field.frame(whole, { left: x > y ? head.offsetWidth : 8, top: x > y ? 8 : head.offsetHeight - 12, right: x - 8, bottom: foot.offsetTop + 24 });
  }
  function draw() {
    const [one, two] = [pair[full].recording, pair[1 - full].recording];
    const [here, there] = [moment(one, time), moment(two, time)];
    const drawn: Element[] = [];
    for (const unit of followed) {
      const side = `side-${scenario.units[unit].side}`;
      drawn.push(svg("polyline", { class: `trail ${side}`, points: line(trail(one, unit)) }), svg("polyline", { class: `trail other ${side}`, points: line(trail(two, unit)) }));
    }
    for (const { unit, here: h, there: t, fate } of differences(here, there)) {
      const side = `side-${scenario.units[unit].side}`;
      if (fate !== "here") drawn.push(shape(t, `ghost ${side}`));
      if (fate !== "there") drawn.push(shape(h, `real ${side}`));
      // Where a trail leads to it, nobody has to be told which one it is.
      if (!fate && !followed.includes(unit)) {
        const [a, b] = [h.at, t.at].map(field.toScreen);
        drawn.push(svg("line", { class: `tie ${side}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
      }
    }
    marks.replaceChildren(...drawn);
  }

  field.look("plan");
  host.append(marks, box);
  play(true);
  turn(0, false);
  return {
    tick(seconds: number) {
      if (!paused && !dragged) time = Math.min(end, time + seconds * FAST);
      if (!paused && time >= end) play(false);
      range.value = String(time);
      at.textContent = clock(time);
      fit();
      field.show(pair[full].recording, time);
      draw();
    },
    dispose() {
      marks.remove();
      box.remove();
    },
  };
}
