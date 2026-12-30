import "./ending.css";
import { corners } from "../shared/formation.ts";
import type { FieldView, Recording, Scenario, Side, Vec } from "../shared/types.ts";
import { lostBy } from "./measure.ts";
import { type Moment, moments, nameOf, tell, type Words } from "./moments.ts";

export interface Ending {
  /** Draws the next picture. */
  tick(seconds: number): void;
  dispose(): void;
}
export interface Onward {
  label: string;
  go(): void;
}
interface Ways {
  /** Back to the plan. */
  plan(): void;
  /** Into the battle again, from this time. */
  watch(time: number): void;
  /** New orders from this time on. */
  branch?(time: number): void;
  /** Lays the try before this one beside it, when there is one. */
  compare?(): void;
  /** Further ways on. */
  onward?: Onward[];
  /** One more thing to say about how it ended. */
  note?: string;
}

/** Each moment runs up to its blow over this many seconds of battle, shown in this many of the player's. */
const LEAD = 30;
const RUN = 4;
/** How long the first picture stands before the second one follows by itself. */
const STAND = 6;
/** Metres between two points of a drawn track. */
const PACE = 10;
/** Pixels of the arrow for a unit that struck from where it stood. */
const STUB = 46;

const svg = (tag: string, name: string) => {
  const made = document.createElementNS("http://www.w3.org/2000/svg", tag);
  made.setAttribute("class", name);
  return made;
};
const set = (e: Element, values: Record<string, string | number>) => Object.entries(values).forEach(([k, v]) => e.setAttribute(k, String(v)));
const line = (points: Vec[]) => points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

/** After the battle: who won, and the one or two moments that decided it, drawn on the field itself. */
export function createEnding(host: HTMLElement, field: FieldView, scenario: Scenario, recording: Recording, ways: Ways): Ending {
  const { units, armies } = scenario;
  const { winner, why } = recording.outcome;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const told = moments(scenario, recording);

  const box = document.createElement("section");
  box.className = "ending";
  const count = (side: Side) => lostBy(scenario, recording, side).toLocaleString("en");
  box.innerHTML = `<svg class="marks" aria-hidden="true"></svg><header><h1></h1><p></p></header><footer><ol></ol><div class="ways"><button class="again">Watch this moment</button><button class="branch">New orders from here</button><button class="beside">Compare with the last try</button><button class="main">Change the plan</button></div></footer>`;
  const find = <E extends Element>(what: string) => box.querySelector<E>(what)!;
  find("h1").textContent = `${winner === null ? "No victor" : winner === 0 ? "Victory" : "Defeat"} at ${scenario.title}`;
  find("p").textContent = `${why} ${armies[0].name} lost about ${count(0)} men, ${armies[1].name} ${count(1)}.`;
  if (ways.note) find("header").append(Object.assign(document.createElement("p"), { className: "note", textContent: ways.note }));
  find<HTMLButtonElement>(".main").onclick = ways.plan;
  for (const { label, go } of ways.onward ?? []) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = go;
    find(".main").before(button);
  }
  const again = find<HTMLButtonElement>(".again");
  again.hidden = !told.length;
  again.onclick = () => ways.watch(from(told[shown]));
  const branch = find<HTMLButtonElement>(".branch");
  branch.hidden = !told.length || !ways.branch;
  branch.onclick = () => ways.branch?.(from(told[shown]));
  const beside = find<HTMLButtonElement>(".beside");
  beside.hidden = !ways.compare;
  beside.onclick = () => ways.compare?.();

  const words = (parts: Words) =>
    parts.map((part, i) => {
      if (typeof part === "string") return part;
      const name = document.createElement("span");
      name.className = `side-${units[part].side}`;
      const called = nameOf(scenario, part);
      name.textContent = i ? called : called[0].toUpperCase() + called.slice(1);
      return name;
    });
  const choices = told.map((moment, i) => {
    const { what, then } = tell(scenario, moment);
    const choice = document.createElement("button");
    const [title, rest] = [document.createElement("strong"), document.createElement("span")];
    title.append(...words(what));
    rest.append(...words(then));
    choice.append(title, rest);
    choice.onclick = () => ((alone = true), show(i));
    const item = document.createElement("li");
    item.append(choice);
    find("ol").append(item);
    return choice;
  });

  let shown = 0;
  let time = 0;
  let stood = 0;
  /** The player has chosen a moment, so the pictures no longer change by themselves. */
  let alone = still;
  let draw: (time: number) => void = () => {};

  const from = (m: Moment) => Math.max(0, m.time - LEAD);
  function show(i: number) {
    shown = i;
    stood = 0;
    time = still ? told[i].time : from(told[i]);
    choices.forEach((c, n) => c.setAttribute("aria-pressed", String(n === i)));
    draw = marks(find<SVGSVGElement>("svg"), field, scenario, recording, told[i]);
  }

  field.look("plan");
  host.append(box);
  if (told.length) show(0);
  else time = recording.outcome.time;
  return {
    tick(seconds) {
      const moment = told[shown];
      if (moment && time < moment.time) time = Math.min(moment.time, time + (seconds * (moment.time - from(moment))) / RUN);
      else if ((stood += seconds) > STAND && !alone && shown + 1 < told.length) show(shown + 1);
      field.show(recording, time);
      draw(time);
    },
    dispose: () => box.remove(),
  };
}

/** Ink over the field: the way the strikers came, a ring where the blow fell, their names, and paper over the rest. */
function marks(sheet: SVGSVGElement, field: FieldView, scenario: Scenario, { frames, step }: Recording, moment: Moment) {
  const { units, groups } = scenario;
  const last = Math.round(moment.time / step);
  const veil = svg("rect", "veil");
  const light = svg("radialGradient", "");
  set(light, { id: "ending-light", gradientUnits: "userSpaceOnUse" });
  for (const [offset, name] of [[0.35, "clear"], [1, "paper"]] as const) {
    const stop = svg("stop", name);
    set(stop, { offset });
    light.append(stop);
  }
  set(veil, { width: "100%", height: "100%", fill: "url(#ending-light)" });
  const ring = svg("circle", "ring");
  const outer = svg("circle", "ring outer");
  const outlines = moment.broken.map((unit) => ({ unit, shape: svg("polygon", `outline side-${units[unit].side}`) }));
  const name = (unit: number) => {
    const label = svg("text", `name side-${units[unit].side}`);
    label.textContent = groups?.[units[unit].group ?? ""]?.name ?? units[unit].name;
    return label;
  };
  const routes = moment.strikers.map((unit) => ({ unit, shape: svg("path", `route side-${units[unit].side}`), label: name(unit), track: track(frames.map((f) => f[unit].at)) }));
  const struck = name(moment.struck[0]);
  sheet.replaceChildren(light, veil, ...outlines.map((o) => o.shape), ...routes.map((r) => r.shape), outer, ring, struck, ...routes.slice(0, routes.length === 2 ? 2 : 1).map((r) => r.label));

  return (time: number) => {
    const frame = Math.min(last, Math.round(time / step));
    const now = frames[frame];
    const target = frames[last][moment.struck[0]];
    const at = field.toScreen(target.at);
    const edge = field.toScreen({ x: target.at.x + Math.hypot(target.width, target.depth) / 2, y: target.at.y });
    const radius = Math.max(26, Math.hypot(edge.x - at.x, edge.y - at.y) + 8);
    const { width, height } = sheet.getBoundingClientRect();
    set(light, { cx: at.x, cy: at.y, r: Math.max(width, height) * 0.75 });
    for (const r of [ring, outer]) set(r, { cx: at.x, cy: at.y, r: r === ring ? radius : radius + 5 });
    sheet.classList.toggle("struck", frame === last);
    for (const { unit, shape } of outlines) set(shape, { points: line(corners(now[unit], now[unit].depth).map(field.toScreen)) });
    const spots = frames[last].filter((u) => u.doing !== "gone").map((u) => field.toScreen(u.at));
    const crowd = (y: number) => spots.filter((p) => Math.abs(p.x - at.x) < 80 && Math.abs(p.y - y) < 24).length;
    const [over, under] = [-radius - 14, radius + 26];
    const fuller = crowd(at.y + under) - crowd(at.y + over);
    const fromBelow = field.toScreen(frames[last][moment.strikers[0] ?? moment.struck[0]].at).y > at.y;
    const lift = fuller > 0 || (fuller === 0 && fromBelow) ? over : under;
    const [top, bottom] = [sheet.parentElement!.querySelector("header")!.offsetHeight, sheet.parentElement!.querySelector("footer")!.offsetTop + 20];
    const written: DOMRect[] = [];
    write(struck, at.x, at.y + lift, width);
    written.push(struck.getBoundingClientRect());
    for (const { unit, shape, label, track } of routes) {
      let way = [...track.filter((p) => p.frame < frame).map((p) => p.at), now[unit].at].map(field.toScreen);
      const here = way[way.length - 1];
      const shot = moment.blow === "volley";
      if (shot || way.every((p) => Math.hypot(p.x - here.x, p.y - here.y) < STUB)) {
        const aim = field.toScreen(now[moment.struck.includes(now[unit].foe) ? now[unit].foe : moment.struck[0]].at);
        const far = Math.hypot(aim.x - here.x, aim.y - here.y) || 1, [x, y] = [(aim.x - here.x) / far, (aim.y - here.y) / far];
        // riders who shoot go to and fro, so the arrow is that of their shafts and not of their way
        way = shot ? [here, { x: here.x + x * (far - radius * 0.6), y: here.y + y * (far - radius * 0.6) }] : [{ x: here.x - x * STUB, y: here.y - y * STUB }, here];
      }
      set(shape, { d: arrow(rounded(way)) });
      if (!label.isConnected) continue;
      const down = way[0].y > at.y ? 1 : -1;
      const y = Math.max(top, Math.min(bottom, way[0].y + (down > 0 ? 24 : -14)));
      write(label, way[0].x, y, width);
      let box = label.getBoundingClientRect();
      const free = down > 0 && y + box.height > bottom ? -1 : down;
      for (let n = 1; n < 4 && written.some((b) => box.left < b.right && b.left < box.right && box.top < b.bottom && b.top < box.bottom); n++) {
        write(label, way[0].x, y + free * n * box.height, width);
        box = label.getBoundingClientRect();
      }
      written.push(box);
    }
  };
}

/** Text around a point, kept inside the sheet. */
function write(label: SVGElement, x: number, y: number, width: number) {
  const half = (label as SVGTextElement).getComputedTextLength() / 2 + 12;
  set(label, { x: Math.max(half, Math.min(width - half, x)), y });
}

/** The places a unit passed, without the small steps of a fight. */
function track(places: Vec[]) {
  const kept = [{ frame: 0, at: places[0] }];
  places.forEach((at, frame) => {
    const before = kept[kept.length - 1].at;
    if (Math.hypot(at.x - before.x, at.y - before.y) >= PACE) kept.push({ frame, at });
  });
  return kept;
}

/** The same way without its corners. */
const rounded = (way: Vec[]) =>
  way.map((_, i) => {
    const reach = Math.min(4, i, way.length - 1 - i);
    const near = way.slice(i - reach, i + reach + 1);
    return { x: near.reduce((n, p) => n + p.x, 0) / near.length, y: near.reduce((n, p) => n + p.y, 0) / near.length };
  });

/** A stroke of ink along a way: thin where it began, broad at its head. */
function arrow(way: Vec[]) {
  const long = way.map((_, i) => (i ? Math.hypot(way[i].x - way[i - 1].x, way[i].y - way[i - 1].y) : 0));
  const whole = long.reduce((a, b) => a + b, 0);
  const head = 16;
  if (whole < head * 1.5) return "";
  const left: Vec[] = [];
  const right: Vec[] = [];
  let gone = 0;
  let tip = way[0];
  for (let i = 0; i < way.length; i++) {
    gone += long[i];
    const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]];
    const far = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const side = { x: -(b.y - a.y) / far, y: (b.x - a.x) / far };
    if (gone > whole - head) break;
    const half = 0.8 + (gone / whole) * 2.4;
    left.push({ x: way[i].x + side.x * half, y: way[i].y + side.y * half });
    right.unshift({ x: way[i].x - side.x * half, y: way[i].y - side.y * half });
    tip = way[i];
  }
  const end = way[way.length - 1];
  const far = Math.hypot(end.x - tip.x, end.y - tip.y) || 1;
  const along = { x: (end.x - tip.x) / far, y: (end.y - tip.y) / far };
  const neck = { x: end.x - along.x * head, y: end.y - along.y * head };
  const wing = (s: number, w: number) => ({ x: neck.x - along.y * s * w, y: neck.y + along.x * s * w });
  return `M${line([...left, wing(1, 3), wing(1, 8), end, wing(-1, 8), wing(-1, 3), ...right])}Z`;
}
