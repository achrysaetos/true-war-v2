import { moment, wentHome } from "../shared/moment.ts";
import type { Recording, Scenario, Unit, UnitState, Vec } from "../shared/types.ts";
import type { News } from "./arms.ts";
import { companyOf, musterRoll } from "./bodies.ts";
import { Drill } from "./drill.ts";
import { RACING, RATE, STEP } from "./men.ts";
import { serve, type Answer, type Ask } from "./drill.service.ts";
import { cornerOf } from "./corner.ts";
import { clamp, hash } from "./math.ts";
import { closing } from "./meeting.ts";
import { dressFor, mannerOf } from "./people.ts";
import { STUCK } from "./shots.ts";
import { Steady } from "./steady.ts";
import { marked } from "./witness.ts";
import { WORDS, type Blow, type Frame, type HorseLost, type SoldierKind, type Footage, type Roster, type UnitMoment } from "./footage.ts";

/** Frames kept ready ahead of the picture and behind it, and by how many the men may lag behind the picture before they are put in place anew. */
const AHEAD = 16, BEHIND = 2, LATE = 40;
/** Ticks for which shots are kept: they fly for a while and then stick in the ground. */
const SHOWN = STUCK * RATE;
/** Ticks before the asked moment at which the men are put in place, so that they have found their opponents by then. */
const SETTLES = 3 * RATE;
/** Milliseconds a worker may take to answer for the first time. */
const SILENT = 4000;
/** Pixels from a man in which he is still meant by a click, and how tall he is in metres. */
const NEAR = 24, TALL = 1.8;
const ROLES = ["man", "officer", "standard", "trumpet", "general"];

/**
 * The soldiers of a battle, ready to be drawn: a few seconds around the picture at a time, worked out beside the page by a
 * `Drill`. All of a great battle would fill gigabytes. While planning nobody moves, and the page places the men itself.
 */
export class Muster implements Footage {
  readonly roster: Roster;
  end = 0;
  finished = false;
  harm: number[] = [];
  horses: HorseLost[] = [];
  private readonly scenario: Scenario;
  private readonly drill: Drill;
  private worker?: Worker;
  private ask!: (ask: Ask, give?: Transferable[]) => void;
  /** When the worker was first asked for something it has not answered, or 0. */
  private waits = 0;
  private answered = false;
  private course?: Recording;
  private steady!: Steady;
  /** The course the worker has, the number of its present run, and the first tick of that run. */
  private sent?: Recording;
  private run = 0;
  private from = 0;
  private readonly trees: Float32Array;
  private stride = STEP;
  /** In order of time. */
  private frames: Frame[] = [];
  private struck = new Map<number, Blow[]>();
  private flown = new Map<number, Blow[]>();
  private passed: UnitMoment[][] = [];
  /** The men as they stand before the battle, and the units they were last placed for. */
  private readonly line: Frame;
  private lined?: UnitState[];
  private planning = true;

  constructor(scenario: Scenario, scenery: Roster["scenario"], ground: Roster["ground"]) {
    this.scenario = scenario;
    this.trees = scenery.trees;
    this.drill = new Drill(scenario, scenery.trees);
    try {
      const worker = (this.worker = new Worker(new URL("./drill.worker.ts", import.meta.url), { type: "module" }));
      worker.onmessage = ({ data }: MessageEvent<Answer>) => this.take(data);
      worker.onerror = (e) => (e.preventDefault(), this.alone(e.message ?? "it could not be loaded"));
      this.ask = (ask, give = []) => worker.postMessage(ask, give);
      this.ask({ scenario, trees: scenery.trees });
    } catch (e) {
      this.alone(String(e));
    }
    const { drill } = this, kinds: SoldierKind[] = [], roll = musterRoll(scenario), n = this.drill.people, men = new Uint32Array(n * 4);
    const kindOf = (u: Unit): number => {
      const id = dressFor(u), manner = mannerOf(u), known = kinds.findIndex((k) => k.id === id);
      return known >= 0 ? known : kinds.push({ id, people: u.people, mounted: manner.mounted, drives: manner.drives, missiles: manner.throws ? 3 : 0, walk: manner.walk, run: manner.run, loose: u.kind === "skirmisher" }) - 1;
    };
    const units = scenario.units.map((u, unit) => {
      const { first, count, each } = roll[unit], kind = kindOf(u);
      for (let c = 0; c * each < count; c++) {
        const own = kindOf(companyOf(u, c)), { mounted } = kinds[own];
        // the leader, the standard and the trumpet of each company, for whom `Drill` finds the middle of the front
        for (let k = 0, i = first + c * each; k < each; k++, i++) men.set([Math.floor(hash(i * 7 + 3) * 2 ** 31), unit | (own << 16), 0, u.side | ((mounted || k > 2 ? 0 : k + 1) << 8)], i * 4);
      }
      return { side: u.side, kind, first, count };
    });
    drill.staff.leaders.forEach(({ side, unit, dress, mounted }, k) => {
      let kind = kinds.findIndex((o) => o.id === dress && o.mounted === mounted), look = Math.floor(hash((roll.length + k) * 7 + 11) * 2 ** 31);
      if (kind < 0) kind = kinds.push({ id: dress, people: dress, mounted, missiles: 0, walk: 2, run: 13, loose: false }) - 1;
      while (marked(look)) look++;
      men.set([look, unit | (kind << 16), 0, side | (ROLES.indexOf("general") << 8)], (n - drill.staff.leaders.length + k) * 4);
    });
    this.roster = { people: n, ticks_per_second: RATE, scenario: scenery, kinds, men, names: { role: ROLES }, ground, units };
    this.line = { tick: 0, words: new Uint32Array(n * WORDS) };
  }

  /** Works the soldiers out on the page, less smoothly, when the worker does not start. */
  private alone(why: string): void {
    console.warn(`The soldiers are worked out on the page itself: ${why}`);
    this.worker?.terminate();
    this.worker = undefined;
    this.answered = true;
    this.sent = undefined;
    this.ask = serve((a) => this.take(a));
    this.ask({ scenario: this.scenario, trees: this.trees });
  }

  /** Lines the men up for the start of a battle. Says which units had to be placed again, or null when all of them were. */
  lineUp(course: Recording): number[] | null {
    const units = course.frames[0], was = this.planning ? this.lined : undefined;
    this.drill.take(course);
    this.lined = units;
    this.course = course;
    this.steady = new Steady(course);
    this.passed = [];
    if (!was) {
      this.drill.raise(0);
      this.drill.write(this.line.words);
      this.planning = true;
      this.end = 0;
      this.finished = true;
      this.stop();
      return null;
    }
    const moved = units.flatMap((u, i) => (u.at.x === was[i].at.x && u.at.y === was[i].at.y && u.facing === was[i].facing && u.width === was[i].width ? [] : [i])), only = new Set(moved);
    if (!moved.length) return moved;
    this.drill.raise(0, only);
    this.drill.write(this.line.words, only);
    return moved;
  }

  /** Follows a battle at a tick of it, or races through it with longer paces. True when the men were put in place anew, so nothing drawn before holds any more. */
  watch(course: Recording, at: number, races: boolean): boolean {
    if (!this.answered && performance.now() - (this.waits ||= performance.now()) > SILENT) this.alone("it does not answer");
    const tick = clamp(at, 0, this.last(course)), stride = races ? RACING : STEP;
    if (this.course !== course) (this.course = course), (this.steady = new Steady(course)), (this.passed = []);
    const lost = this.planning || this.sent !== course || this.stride !== stride || tick < this.from || tick > this.end + LATE * stride;
    if (lost) {
      this.stop();
      this.planning = false;
      this.stride = stride;
      this.finished = false;
      this.from = Math.max(0, Math.floor((tick - SETTLES) / STEP) * STEP);
      this.end = this.from;
      this.ask({ run: ++this.run, from: this.from, course: this.sent === course ? undefined : course });
      this.sent = course;
    }
    this.ask({ until: tick + AHEAD * stride, stride });
    // the last two frames stay: they are the picture after the end
    while (this.frames.length > 2 && this.frames[BEHIND]?.tick <= tick && (this.from = this.frames[1].tick)) {
      const { words } = this.frames.shift()!;
      this.ask({ spare: words }, [words.buffer as ArrayBuffer]);
    }
    for (const [heap, long] of [[this.struck, 3 * RATE], [this.flown, SHOWN]] as const) for (const k of heap.keys()) if (k < tick - long) heap.delete(k);
    return lost;
  }
  private last(course: Recording): number {
    return Math.ceil((((course.frames.length - 1) * course.step * this.scenario.scale + 6) * RATE) / STEP) * STEP;
  }
  private stop(): void {
    this.frames = [];
    this.struck.clear();
    this.flown.clear();
    this.harm = [];
    this.horses = [];
    this.ask({ until: -1, stride: STEP });
  }

  private take({ run, words, news }: Answer): void {
    this.answered = true;
    if (run !== this.run || this.planning) return this.ask({ spare: words }, [words.buffer as ArrayBuffer]);
    this.frames.push({ tick: news.tick, words });
    this.end = news.tick;
    this.finished = news.done;
    this.lay(this.struck, news.blows);
    this.lay(this.flown, news.shots);
    for (let k = 0; k < news.harm.length; k += 4) insert(this.harm, news.harm.slice(k, k + 4));
    for (const h of news.horses) this.horses.push(h);
    this.horses.sort((a, b) => a.tick - b.tick);
  }
  private lay(heap: Map<number, Blow[]>, blows: News["blows"]): void {
    for (const b of blows) {
      const at = heap.get(b.tick);
      if (at) at.push(b);
      else heap.set(b.tick, [b]);
    }
  }

  around(tick: number): { a: Frame; b: Frame; mix: number } | null {
    if (this.planning) return { a: this.line, b: this.line, mix: 0 };
    const next = this.frames.findIndex((f) => f.tick > tick), end = this.frames.at(-1);
    if (next > 0) {
      const a = this.frames[next - 1], b = this.frames[next];
      return { a, b, mix: (Math.max(0, tick) - a.tick) / (b.tick - a.tick) };
    }
    return end && next < 0 && this.finished ? { a: end, b: end, mix: 0 } : null;
  }

  /** The unit of the living man nearest to a place of the page, from his feet to his head, or -1 when nobody is near it. `sight` tells where a place on the ground, or so many metres above it, is on the page. */
  nearest(tick: number, sight: (x: number, y: number, up?: number) => [number, number] | null, p: Vec): number {
    const now = this.around(tick);
    if (!now) return -1;
    const { words } = now.mix < 0.5 ? now.a : now.b, places = new Float32Array(words.buffer, words.byteOffset, words.length);
    let unit = -1, least = NEAR;
    for (let i = 0; i < this.roster.people; i++) {
      const w = i * WORDS;
      if ((words[w + 2] >>> 24) & 15) continue;
      const feet = sight(places[w], places[w + 1]);
      if (!feet || Math.abs(feet[0] - p.x) > least + (feet[1] - p.y)) continue;
      const head = sight(places[w], places[w + 1], TALL), off = Math.hypot(feet[0] - p.x, p.y - clamp(p.y, head?.[1] ?? feet[1], feet[1]));
      if (off < least) (least = off), (unit = this.roster.men[i * 4 + 1] & 65535);
    }
    return unit;
  }

  blows(from: number, to: number): Blow[] {
    return [...between(this.struck, from, to), ...between(this.flown, from, to)];
  }
  shots(from: number, to: number): Blow[] {
    return between(this.flown, from, to);
  }

  bodies(second: number): UnitMoment[] | undefined {
    const { scenario } = this, corner = cornerOf(scenario);
    if (!this.course || second < 0 || second * RATE > this.last(this.course)) return undefined;
    return (this.passed[second] ??= this.states(second).map((s, unit, all) => {
      const { count } = this.roster.units[unit], up = Math.round((s.men / scenario.units[unit].men) * count), runs = s.doing === "rout", gone = s.doing === "gone", near = closing(unit, all);
      return { unit, x: s.at.x + near.x + corner.x, y: s.at.y + near.y + corner.y, facing: Math.PI / 2 - s.facing, width: s.width, depth: s.depth, standing: runs || gone ? 0 : up, running: runs ? up : 0, fallen: count - up, contact: s.doing === "fight" || s.doing === "charge" ? 0.35 : 0, broken: runs || (gone && !wentHome(s)) };
    }));
  }
  /** The units by the rules at a second, in real metres from the field's lower left corner. */
  states(second: number): UnitState[] {
    const K = this.scenario.scale;
    return moment(this.course!, second / K).map((s, unit) => ({ ...s, facing: this.steady.at(unit, second / K), at: { x: s.at.x * K, y: s.at.y * K }, width: s.width * K, depth: s.depth * K }));
  }

  /** The leaders who are struck down, and the real second of it. */
  falls(course: Recording): { name: string; unit: number; second: number }[] {
    const { leaders } = this.drill.staff;
    return this.drill.staff.fates(course, this.scenario).flatMap((second, k) => (second < Infinity ? [{ name: leaders[k].name, unit: leaders[k].unit, second }] : []));
  }

  dispose(): void {
    this.worker?.terminate();
  }
}

/** Puts an entry of four numbers among the others by its tick. What is already told lies before it. */
function insert(all: number[], entry: number[]): void {
  let at = all.length;
  while (at > 0 && all[at - 4] > entry[0]) at -= 4;
  if (at === all.length) all.push(...entry);
  else all.splice(at, 0, ...entry);
}

function between(heap: Map<number, Blow[]>, from: number, to: number): Blow[] {
  const all: Blow[] = [];
  for (let k = Math.ceil(from); k < to; k++) {
    const here = heap.get(k);
    if (here) for (const b of here) all.push(b);
  }
  return all;
}
