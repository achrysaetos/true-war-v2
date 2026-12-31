import "./ending.css";
import { element, line, svg } from "../app/dom.ts";
import { capital } from "../shared/called.ts";
import { corners } from "../shared/formation.ts";
import { handheld } from "../shared/handheld.ts";
import type { FieldView, Part, Recording, Scenario, Side, Vec } from "../shared/types.ts";
import { astray, lessonOf, standing } from "./lesson.ts";
import { chased, lostBy } from "./measure.ts";
import { type Moment, moments, nameOf, tell } from "./moments.ts";
import { spoken } from "./spoken.ts";

export interface Ending {
  /** Draws the next picture. */
  tick(seconds: number): void;
  dispose(): void;
}
export interface Onward {
  label: string;
  go(): void;
  /** It is the way most players take from here, instead of back to the plan. */
  main?: boolean;
  /** Why to take it, in a few words. */
  why?: string;
}
interface Ways {
  /** Back to the plan. */
  plan(): void;
  /** Into the battle again, from this time. */
  watch(time: number): void;
  /** Moves the picture of the field down by so many pixels, so that the footer does not hide what is shown. */
  slide?(pixels: number): void;
  /** New orders from this time on. */
  branch?(time: number): void;
  /** Lays the try before this one beside it, when there is one. */
  compare?(): void;
  /** Further ways on. */
  onward?: Onward[];
  /** After a defeat: the battle that the plan the player started from would have won, and whose plan it is. */
  lesson?: { recording: Recording; whose: string; watch(time: number): void };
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
/** Pixels a name takes beside the ring. */
const NAMED = 44;
/** Pixels kept free round the deciding fight on a phone, for the names, and above it for the buttons in the corner. */
const ROUND = 44;
const CORNER = 30;
/** More arrows than this in one picture say nothing. */
const ARROWS = 4;
/** A way is drawn back from its end for as long as it is no longer than this many times the straight line. A half circle is 1.57. */
const WINDING = 1.6;
/** Points at the tail of a way among which a sharp turn is left out. */
const HOOK = 6;
/** How far the arc of a shot rises, as a share of its length, and how near its mark it comes down. */
const ARC = 0.18;
const SHORT = 0.88;

/** The rules' own word on the end, and why the fall of a general brought it about. */
const fellFirst = (why: string) => (why.endsWith("lost heart.") ? `${why} Without its general an army gives up once a quarter of its men have broken, not half.` : why);

const set = (e: Element, values: Record<string, string | number>) => Object.entries(values).forEach(([k, v]) => e.setAttribute(k, String(v)));

/** After the battle: who won, and the one or two moments that decided it, drawn on the field itself. */
export function createEnding(host: HTMLElement, field: FieldView, scenario: Scenario, recording: Recording, ways: Ways): Ending {
  const { armies } = scenario;
  const { winner, why } = recording.outcome;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  interface Told {
    moment: Moment;
    of: Recording;
    /** Whose battle it is, when it is not the player's. */
    whose?: string;
  }
  const mine = moments(scenario, recording).map((moment): Told => ({ moment, of: recording }));
  const { lesson } = ways, his = lesson && lessonOf(scenario, lesson.recording, recording);
  const told: Told[] = [...mine, ...(his ? [{ moment: his, of: lesson.recording, whose: lesson.whose }] : [])];

  const box = element("section", { className: "ending" });
  const count = (side: Side) => lostBy(scenario, recording, side).toLocaleString("en");
  box.innerHTML = `<svg class="marks" aria-hidden="true"></svg><div class="words"><header><h1></h1><p></p></header><footer><div class="told"><ol></ol><div class="here"><button class="again">Watch this moment</button><button class="branch">New orders from here</button></div></div><div class="ways"><button class="beside">Compare with the last try</button><button class="main">Change the plan</button></div></footer></div>`;
  const find = <E extends Element>(what: string) => box.querySelector<E>(what)!;
  find("h1").textContent = `${winner === null ? "No victor" : winner === 0 ? "Victory" : "Defeat"} at ${scenario.title.replace(/^The /, "the ")}`;
  const fled = chased(scenario, recording);
  find("p").textContent = `${fellFirst(why)} ${armies[0].name} lost about ${count(0)} men, ${armies[1].name} ${count(1)}.${fled ? ` ${armies[1 - winner!].name} lost ${fled.toLocaleString("en")} of these in flight.` : ""}`;
  if (ways.note) find("header").append(element("p", { className: "note", textContent: ways.note }));
  const plan = find<HTMLButtonElement>(".main");
  plan.onclick = ways.plan;
  // Of several, the first that is meant for most players is the main one, and the only one that gives its reason.
  const onward = ways.onward ?? [], foremost = onward.find((o) => o.main);
  for (const way of onward) {
    const button = element("button", { textContent: way.label, onclick: way.go });
    if (way === foremost) {
      plan.classList.remove("main");
      button.className = "main";
      plan.after(button);
      if (way.why) find(".ways").prepend(element("p", { className: "why", textContent: way.why }));
    } else plan.before(button);
  }
  find<HTMLElement>(".here").hidden = !told.length;
  find<HTMLButtonElement>(".again").onclick = () => (told[shown].whose ? lesson! : ways).watch(from(told[shown].moment));
  const branch = find<HTMLButtonElement>(".branch");
  branch.onclick = () => ways.branch?.(from(told[shown].moment));
  const beside = find<HTMLButtonElement>(".beside");
  beside.hidden = !ways.compare;
  beside.onclick = () => ways.compare?.();

  const choices = told.map(({ moment, of, whose }, i) => {
    const { what, then } = tell(scenario, moment);
    const [title, rest] = [element("strong"), element("span")], choice = element("button", { onclick: () => ((alone = true), show(i)) }, title, rest);
    title.append(...spoken(scenario, what));
    rest.append(...spoken(scenario, then));
    if (whose) {
      choice.prepend(element("em", { textContent: `With ${whose}` }));
      const [one, two] = astray(moment, of, recording).filter((u, k, all) => all.findIndex((o) => nameOf(scenario, o) === nameOf(scenario, u)) === k);
      rest.append(...(one === undefined ? [" Yours had broken by then."] : spoken(scenario, [" Dashed is where you had ", one, ...(two === undefined ? [] : [" and ", two]), "."])));
    }
    find("ol").append(element("li", {}, choice));
    return choice;
  });

  let shown = 0;
  let time = 0;
  let stood = 0;
  /** The player has chosen a moment, so the pictures no longer change by themselves. */
  let alone = still;
  let draw: ReturnType<typeof marks> = () => 0;
  /** How far the field and the ink stand below their places. */
  let slid = 0;

  /** The part of the page that no words cover. */
  const free = (): Part => {
    const [head, foot, { clientWidth: right, clientHeight: high }] = [find<HTMLElement>("header"), find<HTMLElement>("footer"), box];
    if (handheld({ x: right, y: high }) && right > high) return { left: find<HTMLElement>(".words").offsetWidth, top: CORNER, right, bottom: find<HTMLElement>(".ways").offsetTop - 12 };
    return { left: 0, top: head.offsetHeight, right, bottom: foot.offsetTop + 20 };
  };
  /** On a phone the map shows only the deciding fight, in what the words leave of the page. */
  const frame = () => {
    const part = free();
    if (!told.length || !handheld({ x: box.clientWidth, y: box.clientHeight })) return false;
    const { moment, of, whose } = told[shown], mine = standing(recording, moment.time);
    const stood = whose ? astray(moment, of, recording).flatMap((u) => corners(mine[u], mine[u].depth)) : [];
    field.frame([...scene(of, moment), ...stood], { left: part.left + ROUND, top: part.top + ROUND, right: part.right - ROUND, bottom: Math.max(part.top + ROUND + 40, part.bottom - ROUND) });
    return true;
  };

  const from = (m: Moment) => Math.max(0, m.time - LEAD);
  function show(i: number) {
    shown = i;
    stood = 0;
    const { moment, of, whose } = told[i];
    time = still ? moment.time : from(moment);
    choices.forEach((c, n) => c.setAttribute("aria-pressed", String(n === i)));
    // From the very start it would be the plan itself.
    branch.hidden = !ways.branch || !!whose || !from(moment);
    draw = marks(find<SVGSVGElement>("svg"), field, scenario, of, moment, free, whose ? recording : undefined);
  }

  field.look("plan");
  host.append(box);
  if (told.length) show(0);
  else time = recording.outcome.time;
  return {
    tick(seconds) {
      const { moment, of } = told[shown] ?? { of: recording };
      if (moment && time < moment.time) time = Math.min(moment.time, time + (seconds * (moment.time - from(moment))) / RUN);
      else if ((stood += seconds) > STAND && !alone && shown + 1 < told.length) show(shown + 1);
      field.show(of, time);
      const framed = frame();
      const slide = draw(time);
      slid += ((framed ? 0 : slide) - slid) * (still ? 1 : Math.min(1, seconds * 4));
      ways.slide?.(slid);
      find<SVGSVGElement>("svg").style.transform = `translateY(${slid}px)`;
    },
    dispose() {
      ways.slide?.(0);
      box.remove();
    },
  };
}

/** Ink over the field: the last stretch of the way the strikers came or the arc of their shots, a ring where the blow fell, their names, and paper over the rest. In dashes, where the player had the strikers in a battle of his own, `other`. */
function marks(sheet: SVGSVGElement, field: FieldView, scenario: Scenario, shown: Recording, moment: Moment, free: () => Part, other?: Recording) {
  const { units } = scenario, { frames, step } = shown;
  const last = Math.round(moment.time / step);
  const veil = svg("rect", { class: "veil" });
  const light = svg("radialGradient");
  set(light, { id: "ending-light", gradientUnits: "userSpaceOnUse" });
  for (const [offset, name] of [[0.35, "clear"], [1, "paper"]] as const) {
    const stop = svg("stop", { class: name });
    set(stop, { offset });
    light.append(stop);
  }
  set(veil, { y: "-50%", width: "100%", height: "200%", fill: "url(#ending-light)" });
  const ring = svg("circle", { class: "ring" });
  const outer = svg("circle", { class: "ring outer" });
  const outlines = moment.broken.map((unit) => ({ unit, shape: svg("polygon", { class: `outline side-${units[unit].side}` }) }));
  const name = (unit: number) => {
    const label = svg("text", { class: `name side-${units[unit].side}` });
    label.textContent = capital(nameOf(scenario, unit).replace(/^the /, ""));
    return label;
  };
  const ghosts = (other ? astray(moment, shown, other) : []).map((unit) => ({ unit, shape: svg("polygon", { class: `ghost side-${units[unit].side}` }) }));
  const shot = moment.blow === "volley";
  const routes = moment.strikers.slice(0, ARROWS).map((unit) => ({ unit, shape: svg("path", { class: `${shot ? "shot" : "route"} side-${units[unit].side}` }), track: stretch(track(frames.slice(0, last + 1).map((f) => f[unit].at))) }));
  const struck = name(moment.struck[0]);
  const wings = moment.strikers.filter((u, i, all) => all.findIndex((o) => nameOf(scenario, o) === nameOf(scenario, u)) === i);
  /** The arrow that bears each name: all when the strikers go by two names or one, else only the first. */
  const labels = new Map(wings.slice(0, wings.length === 2 ? 2 : 1).map((u) => [u, name(u)]));
  /** Whom a unit goes for among those struck. */
  const aimOf = (unit: number, frame: number) => (moment.struck.includes(frames[frame][unit].foe) ? frames[frame][unit].foe : moment.struck[0]);
  sheet.replaceChildren(light, veil, ...outlines.map((o) => o.shape), ...ghosts.map((g) => g.shape), ...routes.map((r) => r.shape), outer, ring, struck, ...routes.flatMap((r) => labels.get(r.unit) ?? []));

  /** Draws the ink for a time, and answers how far the picture should stand below its place for the blow to be seen whole. */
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
    for (const { unit, shape } of ghosts) {
      const stood = standing(other!, time)[unit];
      set(shape, { points: line(corners(stood, stood.depth).map(field.toScreen)) });
    }
    const spots = frames[last].filter((u) => u.doing !== "gone").map((u) => field.toScreen(u.at));
    const crowd = (y: number) => spots.filter((p) => Math.abs(p.x - at.x) < 80 && Math.abs(p.y - y) < 24).length;
    const [over, under] = [-radius - 14, radius + 26];
    const fuller = crowd(at.y + under) - crowd(at.y + over);
    const fromBelow = field.toScreen(frames[last][moment.strikers[0] ?? moment.struck[0]].at).y > at.y;
    const lift = fuller > 0 || (fuller === 0 && fromBelow) ? over : under;
    const { left: side, top: head, bottom: foot } = free();
    const [above, below] = [at.y - radius - NAMED - head, foot - at.y - radius - NAMED];
    const slide = below < 0 ? Math.max(below, -Math.max(0, above)) : above < 0 ? Math.min(-above, below) : 0;
    /** What names may not lie over: the arrows, and the ring and the names before. */
    const inked = routes.flatMap(({ unit, track }) => {
      const [here, aim] = [frames[last][unit].at, frames[last][aimOf(unit, last)].at].map(field.toScreen);
      const way = track.map((p) => field.toScreen(p.at));
      return dotted(shot ? arc(here, aim) : stays(way, here) ? stub(here, aim) : [...way, here]);
    });
    const taken: Box[] = [];
    /** Those in the fight, whom a name should leave to be seen. */
    const men = [...[...new Set([...moment.struck, ...moment.strikers])].map((u) => frames[last][u]), ...ghosts.map((g) => standing(other!, moment.time)[g.unit])].flatMap((s) => [s.at, ...corners(s, s.depth)].map(field.toScreen));
    /** Writes a name at the one of some places where it lies over no ink and hides the fewest, not far from the first of them. */
    const write = (label: SVGElement, places: Vec[]) => {
      const half = (label as SVGTextElement).getComputedTextLength() / 2;
      const kept = places.map(({ x, y }) => ({ x: Math.max(side + half + 12, Math.min(width - half - 12, x)), y: Math.max(head - slide, Math.min(foot - slide, y)) }));
      const box = ({ x, y }: Vec): Box => ({ left: x - half - 4, right: x + half + 4, top: y - 16, bottom: y + 6 });
      const under = (list: Vec[], b: Box) => list.filter((p) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom).length;
      const away = (b: Box) => Math.hypot((b.left + b.right) / 2 - kept[0].x, b.top + 16 - kept[0].y) / 40;
      const harm = (b: Box) => under(men, b) + away(b) + (under(inked, b) ? 1000 : 0) + (taken.some((o) => b.left < o.right && o.left < b.right && b.top < o.bottom && o.top < b.bottom) ? 2000 : 0);
      const best = kept.reduce((a, b) => (harm(box(b)) < harm(box(a)) ? b : a));
      set(label, best);
      taken.push(box(best));
    };
    const beside = (label: SVGElement, off: number) => (label as SVGTextElement).getComputedTextLength() / 2 + off;
    const aside = beside(struck, radius + 14);
    write(struck, [{ x: at.x, y: at.y + lift }, { x: at.x, y: at.y + over + under - lift }, { x: at.x + aside, y: at.y + 6 }, { x: at.x - aside, y: at.y + 6 }]);
    taken.push({ left: at.x - radius, right: at.x + radius, top: at.y - radius, bottom: at.y + radius });
    for (const { unit, shape, track } of routes) {
      const [here, aim] = [now[unit].at, now[aimOf(unit, frame)].at].map(field.toScreen);
      let way = [...track.filter((p) => p.frame < frame).map((p) => p.at), now[unit].at].map(field.toScreen);
      if (shot) way = now[unit].doing === "shoot" || frame === last ? arc(here, aim) : [here];
      else if (stays(track.map((p) => field.toScreen(p.at)), field.toScreen(frames[last][unit].at))) way = stub(here, aim);
      set(shape, { d: arrow(rounded(way)) });
      const label = labels.get(unit);
      if (!label) continue;
      const down = way[0].y > at.y ? 1 : -1;
      // where the way comes out from under the title or the footer, if it began there
      const start = way.find((p) => p.y > head - slide && p.y < foot - slide) ?? way[0];
      const [x, y] = [start.x, start.y + (down > 0 ? 24 : -14)];
      // the farther places clear the name of the struck, should both be written one below the other
      const to = beside(label, 14), far = beside(label, beside(struck, 14));
      write(label, [0, down, 2 * down, -2 * down, 3 * down].flatMap((n) => [0, to, -to, far, -far].map((dx) => ({ x: x + dx, y: y + n * 24 - (dx ? down * 18 : 0) }))));
    }
    return slide;
  };
}

const stays = (way: Vec[], end: Vec) => way.every((p) => Math.hypot(p.x - end.x, p.y - end.y) < STUB);
/** A short way straight at the enemy, for those who hardly had to move. */
const stub = (here: Vec, aim: Vec) => {
  const far = Math.hypot(aim.x - here.x, aim.y - here.y) || 1;
  return [{ x: here.x - ((aim.x - here.x) / far) * STUB, y: here.y - ((aim.y - here.y) / far) * STUB }, here];
};
/** The same line as points so close that no word fits between them. */
const dotted = (way: Vec[]) => way.slice(1).flatMap((to, i) => {
  const from = way[i], steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 8) || 1;
  return Array.from({ length: steps + 1 }, (_, k) => ({ x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps }));
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The ground that a moment is told on: those struck, and the strikers with the last of their way if they came close. */
function scene({ frames, step }: Recording, { time, struck, strikers, blow }: Moment): Vec[] {
  const last = Math.round(time / step), men = (units: number[], at: number) => units.flatMap((u) => corners(frames[at][u], frames[at][u].depth));
  return [...men([...struck, ...strikers.slice(0, ARROWS)], last), ...(blow === "volley" ? [] : strikers.slice(0, ARROWS)).flatMap((u) => stretch(track(frames.slice(0, last + 1).map((f) => f[u].at))).map((p) => p.at))];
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

/** The last part of a track, back to where the unit rode about or came from somewhere else. */
function stretch(way: ReturnType<typeof track>) {
  const end = way[way.length - 1].at;
  let long = 0;
  for (let i = way.length - 2; i >= 0; i--) {
    long += Math.hypot(way[i].at.x - way[i + 1].at.x, way[i].at.y - way[i + 1].at.y);
    if (long > WINDING * Math.hypot(way[i].at.x - end.x, way[i].at.y - end.y) + PACE * 3) return straight(way.slice(i + 1));
  }
  return straight(way);
}

/** The same without a turn on the spot before it set out, which would only be a hook at the tail. */
function straight(way: ReturnType<typeof track>) {
  const bend = (i: number) => {
    const [a, b, c] = [way[i].at, way[i + 1].at, way[Math.min(way.length - 1, i + HOOK)].at];
    return (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0.5 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y);
  };
  const start = Array.from({ length: Math.min(HOOK, way.length - 2) }, (_, i) => i).findLast(bend);
  return start === undefined ? way : way.slice(start + 1);
}

/** The way of an arrow through the air, which always rises towards the top of the page. */
function arc(from: Vec, to: Vec): Vec[] {
  const [x, y] = [(to.x - from.x) * SHORT, (to.y - from.y) * SHORT];
  const rise = Math.hypot(x, y) * ARC;
  return Array.from({ length: 17 }, (_, i) => i / 16).map((t) => ({ x: from.x + x * t, y: from.y + y * t - rise * 4 * t * (1 - t) }));
}

/** The same way without its corners. */
const rounded = (way: Vec[]) =>
  way.map((_, i) => {
    const reach = Math.min(4, i, way.length - 1 - i);
    const near = way.slice(i - reach, i + reach + 1);
    return { x: near.reduce((n, p) => n + p.x, 0) / near.length, y: near.reduce((n, p) => n + p.y, 0) / near.length };
  });

/** A stroke of ink along a way: thin where it began, broad at its head, and straight for its last few pixels. */
function arrow(whole: Vec[]) {
  const tip = whole[whole.length - 1];
  const off = (p: Vec) => Math.hypot(p.x - tip.x, p.y - tip.y);
  const last = Math.min(34, off(whole[0]) / 2);
  return stroke([...whole.filter((p) => off(p) > last), tip]);
}

function stroke(way: Vec[]) {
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
