import { svg } from "../app/dom.ts";
import { project, smooth, type Lens, type Spot, type View } from "./globe.ts";
import type { BattlePlace, March, Name, Stop } from "./place.ts";
import { NAMES } from "./places.ts";

interface Step extends Spot {
  /** Share of the whole march. */
  t: number;
  guess: boolean;
}
interface Road {
  march: March;
  steps: Step[];
  /** Share of the march at which each stop is reached. */
  reached: number[];
  halo: SVGElement;
  sure: SVGElement;
  guess: SVGElement;
  column: SVGElement;
  stops: { stop: Stop; t: number; mark: SVGElement; label: SVGElement }[];
}

/** A piece of the picture taken up by words: left, top, right and bottom. */
export type Box = [number, number, number, number];
export const crosses = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const INKS = { madder: "#b23a2e", woad: "#2c4f93" };
/** Whether one box lies in the other. */
export const inside = (a: Box, b: Box) => a[0] > b[0] && a[1] > b[1] && a[2] < b[2] && a[3] < b[3];
export const around = (x: number, y: number, by: number): Box => [x - by, y - by, x + by, y + by];
/** Guessed: the width of a letter in the small names. */
const LETTER = 7.4;
/** Guessed: the same for the note that goes with the army, and the places beside the army where it can stand, best first. */
const NOTE = 8;
const BESIDE: [number, number][] = [[18, 30], [18, -18], [-18, 30], [-18, -18], [18, 54], [18, -46], [-18, 54], [-18, -46]];

/** Everything written on the atlas: names, marches and the places armies stopped. Drawn over the relief. */
export class Ink {
  readonly el = svg("svg", { class: "atlas-ink", "aria-hidden": "true" });
  /** Where the stops of the march are named, whether the army has come there yet or not. */
  labels: Box[] = [];
  /** Where the letters of seas and countries stand. */
  letters: Box[] = [];
  private note: Box | null = null;
  private beside = BESIDE[0];
  private names: { name: Name; path?: SVGElement; text: SVGElement; dot?: SVGElement }[] = [];
  private roads: Road[] = [];
  private marching = svg("g", { class: "marches" });
  private when = svg("text", { class: "when" });

  constructor() {
    const writing = svg("g", { class: "names" });
    NAMES.forEach((name, i) => {
      if (name.kind === "town") {
        const dot = svg("circle", { r: 2.1, class: "town-dot" });
        const text = svg("text", { class: "town" }, name.text);
        writing.append(dot, text);
        this.names.push({ name, text, dot });
        return;
      }
      const path = svg("path", { id: `curve${i}`, fill: "none" });
      const text = svg("text", { class: name.kind }, svg("textPath", { href: `#curve${i}`, startOffset: "50%" }, name.text));
      writing.append(path, text);
      this.names.push({ name, path, text });
    });
    this.el.append(writing, this.marching, this.when);
  }

  /** A battle on the way that has a name of its own on the map, one of `known`, is not written twice. */
  show(place: BattlePlace, known: Spot[]) {
    const twice = (s: Stop) => s.fought && known.some((k) => Math.hypot(k.x - s.x, k.y - s.y) < 0.4);
    this.roads = place.marches.map((m) => road({ ...m, stops: m.stops.map((s) => (twice(s) ? { ...s, name: undefined, fought: false } : s)) }));
    this.marching.replaceChildren(...this.roads.flatMap((r) => [r.halo, r.guess, r.sure, r.column, ...r.stops.flatMap((s) => [s.mark, s.label])]));
  }

  /** `drawn` is how much of the marches has happened, `strength` fades them out on the way down, and towns give way to the `words` that stand on the map already. `room` is the part of the map that nothing covers. */
  draw(v: View, l: Lens, w: number, h: number, drawn: number, strength: number, words: Box[], room: Box) {
    this.el.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const at = (p: Spot): [number, number] => {
      const q = project(l, v, p) ?? [-9, -9];
      return [q[0] * w, q[1] * h];
    };
    this.letters = [];
    const taken = this.note ? [...words, this.note] : words;
    for (const n of this.names) this.write(n, v, at, w, taken);
    this.labels = [];
    this.marching.setAttribute("opacity", strength.toFixed(3));
    let latest: { text: string; at: [number, number] } | null = null;
    for (const r of this.roads) {
      const t = Math.max(0, Math.min(1, (drawn - r.march.from) / (r.march.until - r.march.from)));
      const head = this.walk(r, t, at);
      for (const s of r.stops) {
        const here = smooth(s.t - 0.002, s.t + 0.03, t) * (s.stop.name || s.stop.fought ? 1 : 0);
        s.mark.setAttribute("opacity", String(here));
        const [x, y] = at(s.stop);
        const side = s.stop.side ?? "right";
        // A name that the edge would cut or a battle's own name would cover is left out.
        let whole = true;
        if (s.stop.name && strength) {
          const long = s.stop.name.length * LETTER;
          const from = x + (side === "left" ? -11 - long : side === "right" ? 11 : -long / 2);
          const foot = y + (side === "above" ? -8 : side === "below" ? 27 : 9);
          const box: Box = [from, foot - 17, from + long, foot];
          whole = from > 0 && from + long < w && !words.some((b) => crosses(b, box));
          if (whole) this.labels.push(box);
        }
        s.label.setAttribute("opacity", String(whole ? here * (1 - smooth(30, 60, v.span)) : 0));
        if (!here) continue;
        s.mark.setAttribute("transform", `translate(${x} ${y})`);
        s.label.setAttribute("x", String(x + (side === "left" ? -11 : side === "right" ? 11 : 0)));
        s.label.setAttribute("y", String(y + (side === "above" ? -12 : side === "below" ? 23 : 5)));
        s.label.setAttribute("text-anchor", side === "left" ? "end" : side === "right" ? "start" : "middle");
      }
      const passed = r.march.stops.findLast((s, i) => s.when && r.reached[i] <= t + 0.012);
      if (passed && r.march.ink === this.roads[0].march.ink) latest = { text: passed.when!, at: head };
    }
    const saying = latest && drawn < 1 ? strength : 0;
    this.when.setAttribute("opacity", String(saying));
    if (latest && saying) {
      this.when.textContent = latest.text;
      const [x, y] = latest.at;
      const long = latest.text.length * NOTE;
      const box = ([dx, dy]: [number, number]): Box => [x + dx - (dx < 0 ? long : 0), y + dy - 15, x + dx + (dx < 0 ? 0 : long), y + dy + 5];
      // The map fades towards the text, and a note there could not be read.
      const clear: Box = [room[0] && room[0] + 90, ...(room.slice(1) as [number, number, number])];
      const free = (b: Box) => inside(b, clear) && ![...words, ...this.labels].some((o) => crosses(o, [b[0] - 6, b[1], b[2] + 6, b[3]]));
      // It stays on its side of the army for as long as it can.
      if (!free(box(this.beside))) {
        const places = BESIDE.filter((d) => free(box(d)));
        this.beside = places.find((d) => !this.letters.some((o) => crosses(o, box(d)))) ?? places[0] ?? this.beside;
      }
      this.note = box(this.beside);
      if (!free(this.note)) this.when.setAttribute("opacity", "0");
      this.when.setAttribute("x", String(this.note[0]));
      this.when.setAttribute("y", String(this.note[3] - 5));
    } else this.note = null;
  }

  private write(n: Ink["names"][number], v: View, at: (p: Spot) => [number, number], w: number, words: Box[]) {
    const [wide, narrow] = n.name.spans;
    const points = n.name.at.map(at);
    const away = points.every(([x]) => x < -300 || x > w + 300);
    const seen = away ? 0 : (1 - smooth(wide * 0.8, wide, v.span)) * smooth(narrow, narrow * 1.5, v.span);
    n.text.setAttribute("opacity", seen.toFixed(3));
    n.dot?.setAttribute("opacity", seen.toFixed(3));
    if (!seen) return;
    if (n.path) {
      n.path.setAttribute("d", curve(points));
      for (const [i, [x, y]] of points.slice(0, -1).entries()) for (let k = 0; k <= 8; k++) this.letters.push(around(x + ((points[i + 1][0] - x) * k) / 8, y + ((points[i + 1][1] - y) * k) / 8, 9));
      const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);
      // Letters open out to fill their curve, as engravers spaced them.
      const room = (length * 0.97) / n.name.text.length;
      const [wide, most] = n.name.kind === "sea" ? [0.5, 25] : [0.78, 18];
      const size = Math.min(most, room / (wide + 0.12));
      n.text.setAttribute("font-size", size.toFixed(1));
      n.text.setAttribute("letter-spacing", Math.min(size * 1.1, room - size * wide).toFixed(1));
    } else {
      const [x, y] = points[0];
      n.dot!.setAttribute("cx", String(x));
      n.dot!.setAttribute("cy", String(y));
      const long = n.name.text.length * LETTER;
      if (x + 7 + long > w || words.some((b) => crosses(b, [x - 3, y - 8, x + 7 + long, y + 8]))) {
        n.text.setAttribute("opacity", "0");
        n.dot!.setAttribute("opacity", "0");
      }
      n.text.setAttribute("x", String(x + 7));
      n.text.setAttribute("y", String(y + 5));
    }
  }

  /** Draws a march up to where the army is, and the army as a short column of strokes. */
  private walk(r: Road, t: number, at: (p: Spot) => [number, number]): [number, number] {
    const upto = r.steps.findIndex((s) => s.t > t);
    const last = upto < 0 ? r.steps.length - 1 : Math.max(0, upto - 1);
    const next = r.steps[Math.min(r.steps.length - 1, last + 1)];
    const from = r.steps[last];
    const k = next.t > from.t ? (t - from.t) / (next.t - from.t) : 0;
    const points = r.steps.slice(0, last + 1).map(at);
    const head = at({ x: from.x + (next.x - from.x) * k, y: from.y + (next.y - from.y) * k });
    points.push(head);
    const parts = { sure: "", guess: "" };
    for (let i = 1; i < points.length; i++) {
      const kind = r.steps[Math.min(i, r.steps.length - 1)].guess ? "guess" : "sure";
      const before = i > 1 && r.steps[i - 1].guess === r.steps[Math.min(i, r.steps.length - 1)].guess;
      parts[kind] += `${before ? "" : `M${pair(points[i - 1])}`}L${pair(points[i])}`;
    }
    r.sure.setAttribute("d", parts.sure);
    r.guess.setAttribute("d", parts.guess);
    r.halo.setAttribute("d", parts.sure);
    // The column: ranks four pixels apart along the road behind the head.
    let ranks = "";
    let [i, left] = [points.length - 1, 0];
    for (let n = 0; n < 9 && i > 0; ) {
      const [a, b] = [points[i], points[i - 1]];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (left > d) {
        left -= d;
        i--;
        continue;
      }
      const u = d ? left / d : 0;
      const [x, y] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      const [nx, ny] = d ? [(-(b[1] - a[1]) / d) * 4.2, ((b[0] - a[0]) / d) * 4.2] : [0, 0];
      ranks += `M${pair([x - nx, y - ny])}L${pair([x + nx, y + ny])}`;
      left += 3.6;
      n++;
    }
    r.column.setAttribute("d", t > 0 ? ranks : "");
    return head;
  }
}

const pair = ([x, y]: [number, number]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A smooth line through points, for lettering. */
function curve(p: [number, number][]): string {
  let d = `M${pair(p[0])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    d += `C${pair([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${pair([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${pair(c)}`;
  }
  return d;
}

function road(march: March): Road {
  const p = march.stops;
  const steps: Step[] = [];
  const PARTS = 10;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let k = i ? 1 : 0; k <= PARTS; k++) {
      const t = k / PARTS;
      const spline = (axis: "x" | "y") =>
        0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - e[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + e[axis]) * t ** 3);
      // Roads are never quite straight.
      const wander = Math.sin((i * PARTS + k) * 1.7) * 0.022 * Math.sin(Math.PI * t);
      steps.push({ x: spline("x") + wander, y: spline("y") - wander, t: 0, guess: !!c.guess });
    }
  }
  let sum = 0;
  for (let i = 1; i < steps.length; i++) steps[i].t = sum += Math.hypot(steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y);
  for (const s of steps) s.t /= sum;
  const reached = p.map((_, i) => steps[i * PARTS].t);
  const ink = INKS[march.ink];
  return {
    march,
    steps,
    reached,
    halo: svg("path", { class: "march-halo" }),
    sure: svg("path", { class: "march", stroke: ink }),
    guess: svg("path", { class: "march guess", stroke: ink }),
    column: svg("path", { class: "column", stroke: ink }),
    stops: p.map((stop, i) => ({
      stop,
      t: reached[i],
      mark: stop.fought ? svg("path", { d: "M-4.5 -4.5L4.5 4.5M-4.5 4.5L4.5 -4.5", stroke: "#8c2b22", "stroke-width": 1.8, "stroke-linecap": "round" }) : svg("circle", { r: stop.name ? 2.6 : 0, fill: ink }),
      label: svg("text", { class: `stop${stop.fought ? " fought" : ""}` }, stop.name ?? ""),
    })),
  };
}
