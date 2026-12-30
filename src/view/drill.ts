import { layout, SPACING, type Layout } from "../shared/formation.ts";
import { duration, wentHome } from "../shared/moment.ts";
import { heads, type Recording, type Scenario, type Unit, type UnitState, type Vec } from "../shared/types.ts";
import { cornerOf } from "./corner.ts";
import { Dry } from "./dry.ts";
import { Trunks } from "./trunks.ts";
import { clamp, hash, turn } from "./math.ts";
import { fights, meeting } from "./meeting.ts";
import { FOOT, HORSE, mannerOf, RANGE, type Manner } from "./people.ts";
import { Action, isMissile, Means, NOBODY, Result, WORDS, type Blow, type HorseLost } from "./footage.ts";
import { Staff } from "./staff.ts";

/** Ticks a second, ticks between two frames, the same when a battle races past, and steps the men take from one frame to the next. */
export const RATE = 10, STEP = 5, RACING = 20;
const PACES = 2;
/** Metres along the side of a square in the map of who stands where, and how near an enemy's body a man must be to look for his own opponent. */
const CELL = 5, NEAR = 9;
/** Metres a second of men who leave the field unbeaten. */
const HOMEWARD = 1.6;
/** Seconds between two looks at who has fallen, when the men are put in the middle of a battle. */
const COARSE = 4;
/** Seconds a man staggers, his horse rears, he falls, lies stunned and gets up again. */
const REELS = 0.9, REARS = 1.6, FALLS = 1, STUNNED = 1.2, RISES = 1.2;
/** Most wounds a living man carries, and shafts that stay in one shield. */
const WOUNDS = 4, SHAFTS = 5;
/** Metres a second of a rider who has lost his horse. */
const AFOOT = 5;
/** Metres from the middle of an elephant or a chariot to its edge. */
const BULK = 1.6;
/** Seconds in which a body that has broken becomes a loose crowd. */
const SCATTER = 12;
/** Times as far as a round crowd that men who flee are strung out along their way, and to each side of it. */
const STREAMS = [2, 0.75];
/** Metres ahead that a fleeing man looks for water and walls, and how far he turns from his way to keep clear of them. */
const AHEAD = 9, ASIDE = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1];
/** Metres across which arrows that miss come down around their mark. */
const WIDE = 20;
/** Metres a second of each missile. */
const FLIES: Partial<Record<number, number>> = { [Means.Javelin]: 19, [Means.Stone]: 34, [Means.Arrow]: 42, [Means.Bolt]: 90 };
/** Metres between two bodies up to which their men close, and from which they no longer do. */
const CLOSE = [36, 50];
/** Most metres that front ranks run out before their unit to throw. */
const OUT = 60;
/** Metres between two fronts that fight, and how many metres a second a company's front moves to get there. */
const MEET = 1.4, HEAVE = 2.2;
/** Metres that a body stands back from the friends it has come up into, the share of a company's width in which friends must stand before it does so, and the most metres it goes. */
const SPACE = 2, SHARED = 0.25, YIELDS = 45;
/** The same before a front of pikes, the ranks that level theirs, metres within which these pick out an enemy, and the share of men who slip in between the points. */
const POINTS = 4.2, LEVEL = 5, PICK = 13, INSIDE = 0.15;
/** Metres that elephants and chariots press on into the ranks before them, and most metres from the front of a body to the middle of its first rank. */
const INTO = 5, FRONT = 2.5;
/** Ranks by which each file of a wedge stands behind the one nearer the middle: version 1's own. */
const SWEPT = 0.5;
/** How far men stand from their places, as shares of the room each has: version 1's own. */
const STRAY = [0.1, 0.12];
/** Battle seconds in which a marching column becomes a line: as long as the rules hold it for ragged. Its companies set off one after another, at so many times their walk. */
const FORMING = 6, AFTER = 0.5, BRISK = 1.6;
const LIFE = { Able: 0, Dead: 2, Gone: 3 };

/** One of the bodies of men a unit is drawn up in. Its men are numbered one after another. */
interface Company {
  first: number;
  manner: Manner;
  living: number;
  /** Fallen since its files were last made even. */
  lost: number;
  /** Its place in the unit: which from the left, and in which line. */
  column: number;
  line: number;
  /** Metres its front stands before where the unit's outline has it: it keeps level with its neighbours, or closes with the enemy. */
  ahead: number;
}
interface Body {
  side: number;
  first: number;
  count: number;
  unit: Unit;
  /** Men in a full company. */
  each: number;
  companies: Company[];
  /** Metres from man to man along the front, and from rank to rank. */
  file: number;
  rank: number;
  manner: Manner;
  /** The unit that shoots at it at this step, or -1. */
  fire: number;
  /** How it is drawn up at its present width, in real metres. */
  plan: Layout;
  wide: number;
  /** The living, in no order. */
  living: number[];
  /** Those within reach of an enemy at this step. */
  front: number[];
  /** Second it broke, and second it was last seen, or Infinity. */
  broke: number;
  left: number;
  /** Second until which it cheers. */
  cheers: number;
  slotted: number;
  /** Second at which it began to form a line out of its column. */
  formed: number;
  /** Everybody stands in his place, so there is nothing to work out until the body moves. */
  settled: boolean;
  /** Its men lie in wait. */
  low: boolean;
  /** The units that carried on its line at the start, on its left and its right, or -1. */
  beside: [number, number];
}
/** A body's outline, for asking how far a man is from it. */
interface Box { x: number; y: number; c: number; s: number; half: number; deep: number; side: number }

/** What a step brings besides the men's places. */
export interface News { tick: number; blows: Blow[]; shots: Blow[]; harm: number[]; horses: HorseLost[]; done: boolean }

/** Who stands in which unit, and how many men each of its companies has: the same count everywhere, or men would change places between the page and its worker. */
export function musterRoll(scenario: Scenario): { first: number; count: number; each: number }[] {
  let first = 0;
  return scenario.units.map((u) => {
    const count = heads(scenario, u), { files, ranks } = u.companies ?? { files: count, ranks: 1 };
    first += count;
    return { first: first - count, count, each: files * ranks };
  });
}
/** Who the men of a company are, as if they were a unit of their own. */
export const companyOf = (u: Unit, company: number): Unit => (u.companies?.peoples ? { ...u, people: u.companies.peoples[company % u.companies.peoples.length] } : u);

/**
 * Turns the tracks of units into soldiers, in real metres and seconds. Each man walks to his place in the ranks, closes with
 * the enemy before him, falls when the rules say his unit has lost more, and runs when it breaks. Nothing he does reaches the
 * rules, so a battle can be taken up at any second: `raise` puts everyone about where he would be by then.
 */
export class Drill {
  readonly people: number;
  tick = 0;
  /** Seconds of one pace. */
  private dt = 0;
  /** The share of a change of speed that a man on foot and a rider make in one pace. */
  private gathers = [0, 0];
  private readonly bodies: Body[];
  private readonly of: Uint16Array;
  /** Each man's place: his company, metres to the right of its middle, and his rank in it as he stands now. */
  private readonly in: Uint16Array;
  private readonly along: Float32Array;
  private readonly deep: Float32Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly yaw: Float32Array;
  private readonly alive: Uint8Array;
  /** What the battle has done to each: his wounds, the shafts in his shield, whether he lost his horse, and until when he is thrown off his feet or his stride. */
  private readonly wounds: Uint8Array;
  private readonly shafts: Uint8Array;
  private readonly afoot: Uint8Array;
  private readonly held: Float32Array;
  /** The enemy he fights, and how far off he is. */
  private readonly foe: Uint32Array;
  private readonly gap: Float32Array;
  private readonly next: Float32Array;
  private readonly action: Uint8Array;
  private readonly since: Uint32Array;
  private readonly hot: Uint8Array;
  /** What each man keeps for good: how he strays from his place, and how he holds himself. */
  private readonly strayX: Float32Array;
  private readonly strayY: Float32Array;
  private readonly slant: Float32Array;
  private readonly detail: Uint8Array;
  private readonly drops: Float32Array;
  /** First man in each square of ground, and the next one after each man, both one more than the man, 0 for none. */
  private readonly head: Int32Array;
  private readonly after: Int32Array;
  private readonly cols: number;
  private readonly rows: number;
  private readonly used: number[] = [];
  private readonly thrown = new Set<number>();
  private cheer: [number, number][] = [];
  private blows: Blow[] = [];
  private shots: Blow[] = [];
  private harm: number[] = [];
  private horses: HorseLost[] = [];
  private readonly scenario: Scenario;
  /** Leaders come after all the men of the ranks. */
  readonly staff: Staff;
  private fates: number[] = [];
  private readonly scale: number;
  /** The field in real metres. */
  private readonly width: number;
  private readonly height: number;
  private readonly corner: Vec;
  private readonly dry: Dry;
  private readonly trunks: Trunks;
  /** Which of two bodies of one army on the same ground stands back, for as long as they share it: the one that comes second in the battle's list, or not. */
  private readonly yields = new Map<number, boolean>();
  private course!: Recording;

  /** `trees` as in `Scenery`. */
  constructor(scenario: Scenario, trees: Float32Array = new Float32Array()) {
    this.trunks = new Trunks(trees);
    const k = (this.scale = scenario.scale), roll = musterRoll(scenario);
    this.width = scenario.ground.width * k;
    this.height = scenario.ground.height * k;
    this.corner = cornerOf(scenario);
    this.bodies = scenario.units.map((u, unit) => {
      const { first, count, each } = roll[unit], room = u.companies ? k : k / Math.sqrt(count / u.men), [file, rank] = u.companies?.spacing ?? [SPACING[u.kind].file, SPACING[u.kind].rank];
      const companies = Array.from({ length: Math.round(count / each) }, (_, c): Company => ({ first: first + c * each, manner: mannerOf(companyOf(u, c)), living: each, lost: 0, column: 0, line: 0, ahead: 0 }));
      return { side: u.side, first, count, unit: u, each, companies, file: file * room, rank: rank * room, manner: mannerOf(u), fire: -1, plan: layout(u, 1), wide: -1, living: [], front: [], broke: Infinity, left: Infinity, cheers: -1, slotted: 0, formed: -Infinity, settled: false, low: false, beside: [-1, -1] };
    });
    this.scenario = scenario;
    this.dry = new Dry(scenario);
    this.staff = new Staff(scenario);
    const n = this.bodies.reduce((sum, b) => sum + b.count, 0), noise = (a: number, b: number): Float32Array => Float32Array.from({ length: n }, (_, i) => hash(i * a + b));
    this.people = n + this.staff.leaders.length;
    this.of = new Uint16Array(n);
    this.in = new Uint16Array(n);
    this.bodies.forEach((b, u) => {
      this.of.fill(u, b.first, b.first + b.count);
      b.companies.forEach((c, k) => this.in.fill(k, c.first, c.first + b.each));
    });
    [this.along, this.deep, this.x, this.y, this.vx, this.vy, this.yaw, this.gap, this.next] = Array.from({ length: 9 }, () => new Float32Array(n)) as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
    [this.alive, this.wounds, this.shafts, this.afoot] = Array.from({ length: 4 }, () => new Uint8Array(n)) as [Uint8Array, Uint8Array, Uint8Array, Uint8Array];
    this.held = new Float32Array(n);
    this.action = new Uint8Array(n);
    this.hot = new Uint8Array(n);
    this.foe = new Uint32Array(n);
    this.since = new Uint32Array(n);
    // most stand close to their places and few far from them
    const bell = (a: number): Float32Array => Float32Array.from({ length: n }, (_, i) => (hash(i * 9 + a) + hash(i * 9 + a + 3) + hash(i * 9 + a + 6) - 1.5) * 2);
    this.strayX = bell(1);
    this.strayY = bell(2);
    this.slant = noise(47, 0).map((v) => v - 0.5);
    this.detail = Uint8Array.from(noise(43, 0), (v) => v * 255);
    this.drops = noise(41, 0);
    // half a field more on every side, for those who run
    this.cols = Math.ceil((this.width * 2) / CELL);
    this.rows = Math.ceil((this.height * 2) / CELL);
    this.head = new Int32Array(this.cols * this.rows);
    this.after = new Int32Array(n);
  }

  take(course: Recording): void {
    this.course = course;
    this.fates = this.staff.fates(course, this.scenario);
    const k = this.scale;
    // Two stand in one line only if each is the other's neighbour: whoever stands behind a line has none in it.
    const beside = this.bodies.map((_, u) => this.neighbours(u, course.frames[0]));
    this.bodies.forEach((b, u) => (b.beside = beside[u].map((v) => (v >= 0 && beside[v].includes(u) ? v : -1)) as [number, number]));
    this.cheer = course.happenings.filter((h) => h.kind === "break" && h.foe >= 0).map((h) => [h.time * k + 0.8, h.foe]);
  }
  /** Seconds the men have to act, a few after the end included. */
  get lasts(): number {
    return duration(this.course) * this.scale + 6;
  }

  /** Puts everyone where he would be at a second of the battle, and those who have fallen by then about where they fell. */
  raise(time: number, only?: Set<number>): News {
    this.tick = Math.round((time * RATE) / STEP) * STEP;
    const t = this.tick / RATE;
    this.blows = [];
    this.shots = [];
    this.harm = [];
    this.horses = [];
    this.thrown.clear();
    this.yields.clear();
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      b.living = Array.from({ length: b.count }, (_, k) => b.first + k);
      b.front = [];
      b.broke = b.left = Infinity;
      b.cheers = -1;
      b.slotted = t;
      b.formed = -Infinity;
      b.settled = false;
      b.companies.forEach((c) => ((c.living = b.each), (c.ahead = 0)));
      for (let i = b.first; i < b.first + b.count; i++) {
        this.alive[i] = 1;
        this.wounds[i] = this.shafts[i] = this.afoot[i] = this.held[i] = 0;
        this.vx[i] = this.vy[i] = 0;
        this.foe[i] = NOBODY;
        this.gap[i] = 1e9;
        this.next[i] = t + hash(i * 3 + 1) * 2;
        this.action[i] = Action.Stand;
        this.since[i] = this.tick;
      }
      for (let c = 0; c < t; c = Math.min(t, c + COARSE)) this.strew(b, this.at(u, Math.min(t, c + COARSE)), Math.min(t, c + COARSE));
      this.array(b, this.at(u, t));
    });
    const now = this.bodies.map((_, u) => this.at(u, t));
    // a company goes half the way to one that comes to meet it, so a few looks bring both to rest
    for (let k = 0; k < 4; k++) this.bodies.forEach((_, u) => this.dress(u, now, Infinity));
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      const s = now[u];
      const flies = b.broke < Infinity, since = flies ? t - b.broke : 0, spread = Math.max(s.width, s.depth) / 2 + 6 + since * 1.6;
      for (const i of b.living) {
        const [x, y] = this.post(b, s, i, 0), a = hash(i * 11 + 4) * 2 * Math.PI, r = spread * Math.sqrt(hash(i * 11 + 5)), loose = flies ? clamp(since / SCATTER) : 0;
        const on = Math.cos(a) * r * STREAMS[0], by = Math.sin(a) * r * STREAMS[1], c = Math.cos(s.facing), n = Math.sin(s.facing);
        this.x[i] = x + (s.at.x + c * on - n * by - x) * loose;
        this.y[i] = y + (s.at.y + n * on + c * by - y) * loose;
        if (flies) this.land(i, s.at.x, s.at.y);
        this.yaw[i] = Math.PI / 2 - s.facing;
      }
      this.scar(b, 1 - s.men / b.unit.men);
    });
    return this.news(false);
  }
  private news(done: boolean): News {
    return { tick: this.tick, blows: this.blows, shots: this.shots, harm: this.harm, horses: this.horses, done };
  }
  /** Gives the living of a unit the wounds, worn shields and lost horses that come with such a loss, the first ranks more than the last. */
  private scar(b: Body, lost: number): void {
    if (lost < 0.01) return;
    for (const i of b.living) {
      const share = lost * (this.deep[i] < 4 ? 2 : 1), roll = hash(i * 71);
      if (roll < share * 0.8) this.hurt(i, this.tick, Math.floor(hash(i * 71 + 1) * 4));
      if (hash(i * 71 + 2) < share) this.stick(i, this.tick, Means.Javelin);
      if (b.manner.mounted && !b.manner.drives && roll > 1 - share * 0.15) this.unhorse(i, this.tick);
    }
  }
  private hurt(i: number, tick: number, part: number): void {
    if (this.wounds[i] < WOUNDS) this.wounds[i]++, this.harm.push(tick, i, part, 0);
  }
  /** A shaft stays in his shield, unless he carries it on his back to shoot. */
  private stick(i: number, tick: number, means: number): void {
    if (means === Means.Stone || this.shafts[i] >= SHAFTS || this.bodies[this.of[i]].companies[this.in[i]].manner.throws === Means.Arrow) return;
    this.shafts[i]++;
    this.harm.push(tick, i, 1, means === Means.Arrow ? 2 : 1);
  }
  private unhorse(i: number, tick: number): void {
    this.afoot[i] = 1;
    this.horses.push({ tick, on: i, x: this.x[i], y: this.y[i], facing: Math.round((this.yaw[i] / (2 * Math.PI)) * 256) & 255, fell: 1 });
  }
  private manner(i: number): Manner {
    return this.bodies[this.of[i]].manner;
  }
  /** Metres at which a man stands from an enemy he fights. */
  private keeps(i: number, foe: number, m: Manner): number {
    const { drives, pike } = this.manner(foe);
    return drives ? m.reach + BULK : pike && !m.pike && hash(i * 83) > INSIDE ? POINTS : m.reach;
  }
  /** Throws a man off his feet or his stride from a tick on. */
  private jolt(i: number, action: number, tick: number, seconds: number): void {
    if (!this.alive[i]) return;
    this.action[i] = action;
    this.since[i] = tick;
    this.held[i] = tick / RATE + seconds;
  }

  /** Lets those fall whom a unit has lost by a second of the battle, along the side on which it is struck. */
  private strew(b: Body, s: UnitState, t: number): void {
    if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
    if (s.doing === "gone" && b.left === Infinity) {
      b.left = t;
      if (!wentHome(s)) b.broke = Math.min(b.broke, t);
    }
    const c = Math.cos(s.facing), n = Math.sin(s.facing);
    for (let lost = b.living.length - this.left(b, s); lost > 0; lost--) {
      const at = Math.floor(hash(b.first + b.living.length * 7) * b.living.length), chosen = b.living[at];
      // the leader, the standard and the trumpet last
      const who = this.leads(b, chosen) ? (b.living.find((o) => !this.leads(b, o)) ?? chosen) : chosen, p = (hash(who * 61) + hash(who * 61 + 4) - 1) * 0.7, q = hash(who * 61 + 1), thick = (q + hash(who * 61 + 5) - 1) * 0.7, wide = b.broke < t;
      b.living[b.living.indexOf(who)] = b.living[b.living.length - 1];
      b.living.pop();
      // thinner toward the edges, so that no outline of the unit is left on the ground
      const ahead = wide ? thick * s.depth * 2 : s.hit === null ? thick * s.depth : s.hit === "rear" ? -s.depth / 2 + q * 5 : s.hit === "flank" ? p * s.depth : s.depth / 2 + 2 - q * 6;
      const side = !wide && s.hit === "flank" ? (hash(who * 61 + 2) < 0.5 ? -1 : 1) * (s.width / 2 - q * 5) : p * s.width * (wide ? 1.4 : 1);
      this.x[who] = s.at.x + c * ahead + n * side;
      this.y[who] = s.at.y + n * ahead - c * side;
      this.yaw[who] = hash(who * 61 + 3) * 2 * Math.PI;
      this.alive[who] = 0;
      b.companies[this.in[who]].living--;
      this.action[who] = Action.Lie;
      this.since[who] = Math.max(0, Math.round((t - q * COARSE) * RATE));
    }
  }
  private left(b: Body, s: UnitState): number {
    return s.doing === "gone" ? Math.min(b.living.length, Math.round((s.men / b.unit.men) * b.count)) : Math.round((s.men / b.unit.men) * b.count);
  }

  /** The leader, the standard and the trumpet of a company are its first three. */
  private leads(b: Body, i: number): boolean {
    return (i - b.first) % b.each < 3;
  }

  /** The units level with this one on either side, whose line it carries on. */
  private neighbours(u: number, start: UnitState[]): [number, number] {
    const s = start[u], me = this.bodies[u], c = Math.cos(s.facing), n = Math.sin(s.facing), found: [number, number] = [-1, -1], least = [Infinity, Infinity];
    start.forEach((o, v) => {
      const you = this.bodies[v];
      if (v === u || you.side !== me.side || you.unit.kind !== me.unit.kind || Math.cos(o.facing - s.facing) < 0.95) return;
      const dx = o.at.x - s.at.x, dy = o.at.y - s.at.y, right = dx * n - dy * c, ahead = Math.abs(dx * c + dy * n), side = right < 0 ? 0 : 1;
      if (Math.abs(Math.abs(right) - (s.width + o.width) / 2) < s.width * 0.15 && ahead < Math.min(least[side], s.width * 0.5)) (found[side] = v), (least[side] = ahead);
    });
    return found;
  }

  /** Works out how the unit is drawn up at its present width. True when that is another order than before. */
  private draw(b: Body, s: UnitState): boolean {
    if (Math.abs(s.width - b.wide) < 0.01) return false;
    const k = this.scale, was = b.plan, l = layout(b.unit, s.width / k), files = b.unit.companies ? l.files : Math.max(1, Math.min(b.count, Math.round(s.width / b.file)));
    b.wide = s.width;
    b.plan = { ...l, files, ranks: Math.ceil(b.each / files), across: l.across * k, back: l.back * k, depth: l.depth * k };
    return was.abreast !== l.abreast || was.files !== files;
  }

  /** Gives everyone his place in the order of the roll, the leader in the middle of his company's front with the standard and the trumpet behind him. */
  private array(b: Body, s: UnitState): void {
    b.wide = -1;
    this.draw(b, s);
    const { abreast, files } = b.plan, middle = files >> 1, named = [middle, files + middle, files + middle - 1];
    b.companies.forEach((c, k) => {
      c.column = k % abreast;
      c.line = Math.floor(k / abreast);
      const men: number[] = [];
      for (let i = c.first; i < c.first + b.each; i++) if (this.alive[i]) men.push(i);
      if (!c.manner.mounted && men.length > files + middle && this.leads(b, men[2]))
        for (let l = 2; l >= 0; l--) [men[l], men[named[l]]] = [men[named[l]], men[l]];
      this.fill(b, c, men);
    });
    this.close(b);
  }
  /** Fills a company's files from the front with these men, rank by rank. */
  private fill(b: Body, c: Company, men: number[]): void {
    let i = 0;
    for (const row of this.places(b, men.length)) for (const [along, deep] of row) (this.along[men[i]] = along), (this.deep[men[i++]] = deep);
    c.lost = 0;
  }
  /** The places of so many men of one company, row by row from the front and each row from left to right: metres from the middle, and how many ranks deep. */
  private places(b: Body, men: number): [along: number, deep: number][][] {
    const { files } = b.plan;
    if (!b.unit.wedge) return Array.from({ length: Math.ceil(men / files) }, (_, deep) => Array.from({ length: Math.min(files, men - deep * files) }, (_, k, row = Math.min(files, men - deep * files)) => [(k - (row - 1) / 2) * b.file, deep]));
    // each file stands back from the one nearer the middle, and is as much shorter, so that the rear is level
    const back = Array.from({ length: files }, (_, f) => Math.abs(f - (files - 1) / 2) * SWEPT), rear = [...back], rows: [number, number][][] = [];
    for (let n = 0; n < men; n++) {
      const f = rear.indexOf(Math.min(...rear)), deep = rear[f]++;
      (rows[Math.floor(deep)] ??= []).push([(f - (files - 1) / 2) * b.file, deep]);
    }
    return rows.map((row) => row.sort((p, q) => p[0] - q[0]));
  }
  /** Where a company is gone, the ones behind it move up. */
  private close(b: Body): void {
    for (let column = 0; column < b.plan.abreast; column++) b.companies.filter((c) => c.column === column && c.living > 0).sort((p, q) => p.line - q.line).forEach((c, line) => (c.line = line));
  }
  /** Metres from the unit's middle to a company's, to the right. */
  private aside(b: Body, c: Company): number {
    return (c.column - (b.plan.abreast - 1) / 2) * b.plan.across;
  }

  /**
   * Moves the front of each company toward where it belongs, by at most so many metres. A line runs on smoothly from unit to
   * unit, bowed or hollow, and a company with an enemy before it goes up to him or gives way until the two just meet. One that
   * has come up into friends stands back behind them, as a second line does.
   */
  private dress(u: number, now: UnitState[], most: number): void {
    const b = this.bodies[u], s = now[u];
    if (b.broke < Infinity || b.left < Infinity) return;
    const c = Math.cos(s.facing), n = Math.sin(s.facing), half = s.width / 2;
    const [left, right] = b.beside.map((v) => {
      const o = now[v];
      if (!o || this.bodies[v].broke < Infinity || this.bodies[v].left < Infinity || Math.cos(o.facing - s.facing) < 0.9) return undefined;
      const dx = o.at.x - s.at.x, dy = o.at.y - s.at.y, ahead = dx * c + dy * n + (o.depth - s.depth) / 2;
      return Math.abs(dx * n - dy * c) > half + o.width * 0.8 || Math.abs(ahead) > s.width * 0.6 ? undefined : ahead / 2;
    });
    // at the end of a line it runs on the way it came
    const ends = [left ?? -(right ?? 0), right ?? -(left ?? 0)], level = (x: number): number => (ends[x < 0 ? 0 : 1] * Math.abs(x)) / half;
    const foes: number[] = [];
    if (fights(s.doing))
      now.forEach((o, v) => {
        const e = this.bodies[v];
        if (e.side !== b.side && e.left === Infinity && e.broke === Infinity && Math.hypot(o.at.x - s.at.x, o.at.y - s.at.y) < half + (o.width + o.depth + s.depth) / 2 + CLOSE[1] * 2) foes.push(v);
      });
    const friends = now.flatMap((_, v) => (this.standsBack(u, v, now) ? [v] : []));
    for (const m of b.companies) {
      if (m.line > 0 || !m.living) continue;
      const x = this.aside(b, m), own = (b.plan.files * b.file) / 2;
      let want = level(x), least = CLOSE[1];
      for (const v of foes) {
        const o = now[v], e = this.bodies[v], co = Math.cos(o.facing), so = Math.sin(o.facing), along = Math.abs(co * c + so * n), across = Math.abs(co * n - so * c), deep = e.plan.ranks * e.rank, wide = e.plan.files * e.file, thick = along * deep + across * wide;
        for (const f of e.companies) {
          if (!f.living) continue;
          const fx = this.aside(e, f), fy = o.depth / 2 - f.line * e.plan.back - deep / 2 + f.ahead, dx = o.at.x + co * fy + so * fx - s.at.x, dy = o.at.y + so * fy - co * fx - s.at.y;
          if (Math.abs(dx * n - dy * c - x) > own + (along * wide + across * deep) / 2) continue;
          const gap = dx * c + dy * n - thick / 2 - s.depth / 2 - m.ahead;
          // an enemy whose middle is behind this front is not before it
          if (gap < -thick * 0.6 || gap >= least) continue;
          least = gap;
          const both = fights(o.doing) && co * c + so * n < -0.5;
          want = m.ahead + (gap - (b.manner.drives || e.manner.drives ? -INTO : b.manner.pike || e.manner.pike ? POINTS : MEET)) * (both ? 0.5 : 1);
        }
      }
      const lines = b.companies.filter((o) => o.column === m.column && o.living).length;
      for (const v of friends) {
        const o = now[v], e = this.bodies[v], co = Math.cos(o.facing), so = Math.sin(o.facing), along = Math.abs(co * c + so * n), across = Math.abs(co * n - so * c), deep = e.plan.ranks * e.rank, wide = e.plan.files * e.file, thick = along * deep + across * wide, reach = (along * wide + across * deep) / 2;
        for (const f of e.companies) {
          if (!f.living) continue;
          const fx = this.aside(e, f), fy = o.depth / 2 - f.line * e.plan.back - deep / 2 + f.ahead, dx = o.at.x + co * fy + so * fx - s.at.x, dy = o.at.y + so * fy - co * fx - s.at.y;
          if (own + reach - Math.abs(dx * n - dy * c - x) < 2 * SHARED * Math.min(own, reach)) continue;
          const rear = dx * c + dy * n - thick / 2 - s.depth / 2;
          if (want > rear - SPACE && want - (lines - 1) * b.plan.back - b.plan.ranks * b.rank < rear + thick) want = rear - SPACE;
        }
      }
      const step = clamp((want < -YIELDS ? level(x) : want) - m.ahead, -most, most);
      if (Math.abs(step) > 0.02) b.settled = false;
      m.ahead += step;
    }
    for (const m of b.companies) if (m.line > 0) m.ahead = b.companies.find((o) => o.line === 0 && o.column === m.column && o.living)?.ahead ?? m.ahead;
  }

  /** Metres that a body stands back at the most, so that those behind it make room in turn. */
  private back(b: Body): number {
    return -Math.min(0, ...b.companies.map((c) => (c.living ? c.ahead : 0)));
  }
  /** Whether a body stands back from another of its own army that has the same ground. Once settled, that stays so until they part. */
  private standsBack(u: number, v: number, now: UnitState[]): boolean {
    const me = this.bodies[u], you = this.bodies[v], s = now[u], o = now[v];
    // skirmishers slip through the files, and nobody makes room for them
    if (u === v || me.side !== you.side || [me, you].some((b) => b.unit.kind === "skirmisher" || b.manner.drives)) return false;
    const key = Math.min(u, v) * this.bodies.length + Math.max(u, v), c = Math.cos(s.facing), n = Math.sin(s.facing), dx = o.at.x - s.at.x, dy = o.at.y - s.at.y, ahead = dx * c + dy * n;
    if (you.broke < Infinity || you.left < Infinity || Math.cos(o.facing - s.facing) < 0.6 || ahead - this.back(you) > (s.depth + o.depth) / 2 || ahead + this.back(me) < -(s.depth + o.depth) / 2 || Math.abs(dx * n - dy * c) > (s.width + o.width) / 2) return this.yields.delete(key), false;
    const front = ahead + (o.depth - s.depth) / 2;
    if (!this.yields.has(key)) this.yields.set(key, Math.abs(front) > SPACE ? front > 0 === u > v : fights(s.doing) === fights(o.doing) || fights(s.doing) === u < v);
    return this.yields.get(key) === u > v;
  }

  /** The unit at a real second, between the frames of the rules, in real metres from the middle of the field. */
  private at(unit: number, time: number): UnitState {
    const { frames, step } = this.course, K = this.scale, f = clamp(time / K / step, 0, frames.length - 1), i = Math.floor(f), a = frames[i][unit], b = frames[Math.min(i + 1, frames.length - 1)][unit], k = f - i, mix = (p: number, q: number): number => p + (q - p) * k;
    return { ...a, at: { x: mix(a.at.x, b.at.x) * K + this.corner.x, y: mix(a.at.y, b.at.y) * K + this.corner.y }, facing: a.facing + turn(a.facing, b.facing) * k, width: mix(a.width, b.width) * K, depth: mix(a.depth, b.depth) * K, men: mix(a.men, b.men), morale: mix(a.morale, b.morale) };
  }

  /** The unit where its men are drawn: its companies go out to meet the enemy. */
  private stood(unit: number, time: number): UnitState {
    const s = this.at(unit, time), { companies } = this.bodies[unit], ahead = companies.reduce((sum, c) => sum + c.ahead, 0) / companies.length;
    return { ...s, at: { x: s.at.x + Math.cos(s.facing) * ahead, y: s.at.y + Math.sin(s.facing) * ahead } };
  }

  /** A man's place in the ranks. `out` is how far those who throw go ahead of it to do so. */
  private post(b: Body, s: UnitState, i: number, out: number): [number, number] {
    // ranks waver and open as the heart goes out of them, from the back first
    const m = b.companies[this.in[i]], deep = this.deep[i], fray = 1 + 4 * clamp((0.45 - s.morale) / 0.45) * clamp(deep / 12, 0.15, 1);
    const goes = m.line === 0 && deep < 2 ? out * (0.9 + 0.1 * this.strayX[i]) : 0;
    const side = this.aside(b, m) + this.along[i] + this.strayX[i] * STRAY[0] * fray * b.file, ahead = m.ahead + goes + s.depth / 2 - m.line * b.plan.back - deep * b.rank - Math.min(b.rank / 2, FRONT) + this.strayY[i] * STRAY[1] * fray * b.rank;
    const c = Math.cos(s.facing), n = Math.sin(s.facing);
    return this.trunks.beside(s.at.x + c * ahead + n * side, s.at.y + n * ahead - c * side, roomOf(b.manner));
  }

  /** Goes on to the next frame and says what happened on the way. */
  step(ticks: number): News {
    this.blows = [];
    this.shots = [];
    this.harm = [];
    this.horses = [];
    this.dt = ticks / RATE / PACES;
    this.gathers = [FOOT, HORSE].map(({ quick }) => 1 - Math.exp(-this.dt * quick));
    for (let p = 0; p < PACES; p++) this.pace((this.tick + ((p + 1) * ticks) / PACES) / RATE);
    this.tick += ticks;
    return this.news(this.tick / RATE >= this.lasts);
  }

  private pace(t: number): void {
    const now = this.bodies.map((_, u) => this.at(u, t)), before = this.bodies.map((_, u) => this.at(u, t - this.dt));
    for (const [at, u] of this.cheer) if (at <= t && at > t - this.dt && now[u].morale > 0.2) (this.bodies[u].cheers = t + 3.5), (this.bodies[u].settled = false);
    const boxes = now.map((s, u): Box | null => (this.bodies[u].left < Infinity || !this.bodies[u].living.length ? null : { x: s.at.x, y: s.at.y, c: Math.cos(s.facing), s: Math.sin(s.facing), half: s.width / 2, deep: s.depth / 2, side: this.bodies[u].side }));
    this.chart(now, boxes);
    for (const b of this.bodies) b.fire = -1;
    now.forEach((s, u) => s.doing === "shoot" && s.foe >= 0 && (this.bodies[s.foe].fire = u));
    this.bodies.forEach((b, u) => {
      const s = now[u];
      if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
      if (s.doing === "gone" && b.left === Infinity) b.left = t;
      const home = wentHome(s);
      if (b.left < Infinity && b.broke === Infinity && !home) b.broke = b.left;
      if (b.left + 40 < t) return;
      this.bury(b, s, t);
      let vx = (s.at.x - before[u].at.x) / this.dt, vy = (s.at.y - before[u].at.y) / this.dt;
      if (b.left < Infinity && home) {
        // on their way home they march on past the place where the rules let them go
        [vx, vy] = [Math.cos(s.facing) * HOMEWARD, Math.sin(s.facing) * HOMEWARD];
        now[u] = { ...s, at: { x: s.at.x + vx * (t - b.left), y: s.at.y + vy * (t - b.left) } };
      }
      if (b.broke < Infinity) return this.run(b, s, vx, vy, t);
      const low = !!s.hidden && !b.manner.mounted, same = b.low === low && before[u].doing === s.doing && vx === 0 && vy === 0 && before[u].facing === s.facing && before[u].width === s.width;
      this.dress(u, now, HEAVE * this.dt);
      if (b.settled && same && !b.front.length && b.cheers < t && b.fire < 0 && s.doing !== "shoot") return;
      b.low = low;
      // the rules have the whole column in line at once, and the men need time to get there
      if (b.unit.column && s.width > before[u].width * 1.2 && t > b.formed + FORMING * this.scale) b.formed = t;
      if (this.draw(b, s)) this.reform(b, s, t);
      this.keep(b, u, now[u], vx, vy, t, this.out(u, now));
      if (!same) b.settled = false;
    });
  }

  /** Metres the front ranks of a unit that throws go out to reach the enemy. */
  private out(u: number, now: UnitState[]): number {
    const s = now[u], o = now[s.foe];
    if (!o || o.doing === "gone" || s.doing !== "shoot" || this.bodies[u].manner.throws === Means.Arrow || this.bodies[u].unit.kind === "engines") return 0;
    const [p, q] = meeting(s, o);
    return clamp(Math.hypot(q.x - p.x, q.y - p.y) - reachOf(this.bodies[u]) * 0.8, 0, OUT);
  }

  /** Finds those near an enemy's body, and lays out the ground on which they look for each other. */
  private chart(now: UnitState[], boxes: (Box | null)[]): void {
    for (const k of this.used) this.head[k] = 0;
    this.used.length = 0;
    this.bodies.forEach((b, u) => {
      for (const i of b.front) this.hot[i] = 0;
      b.front = [];
      const s = now[u], mine = boxes[u];
      if (!mine) return;
      // whoever flees has left his body's outline, so for him and from him the reach is wider
      const wide = (v: number): number => NEAR + (this.bodies[v].broke < Infinity ? 12 : 0);
      const foes = boxes.flatMap((o, v) => (o && o.side !== b.side && Math.hypot(o.x - s.at.x, o.y - s.at.y) < Math.hypot(o.half, o.deep) + Math.hypot(mine.half, mine.deep) + wide(v) + CLOSE[1] * 2 ? [{ ...o, half: o.half + wide(v), deep: o.deep + wide(v) + this.bodies[v].companies.reduce((far, m) => Math.max(far, Math.abs(m.ahead)), 0) }] : []));
      if (!foes.length) return;
      for (const i of b.living) {
        const x = this.x[i], y = this.y[i];
        for (const o of foes) {
          const dx = x - o.x, dy = y - o.y;
          if (Math.abs(dx * o.c + dy * o.s) > o.deep || Math.abs(dx * o.s - dy * o.c) > o.half) continue;
          const key = this.square(x, y);
          if (key < 0) break;
          if (this.head[key] === 0) this.used.push(key);
          this.after[i] = this.head[key];
          this.head[key] = i + 1;
          this.hot[i] = 1;
          b.front.push(i);
          break;
        }
      }
    });
  }
  private square(x: number, y: number): number {
    const c = Math.floor((x - this.corner.x + this.width / 2) / CELL), r = Math.floor((y - this.corner.y + this.height / 2) / CELL);
    return c < 1 || r < 1 || c >= this.cols - 1 || r >= this.rows - 1 ? -1 : r * this.cols + c;
  }

  private px = 0;
  private py = 0;
  /** The nearest living enemy within a square's reach of a man, and in `px` and `py` a push away from friends who stand too close. */
  private look(i: number, side: number, room: number): number {
    const x = this.x[i], y = this.y[i], key = this.square(x, y);
    let foe = NOBODY, least = CELL * CELL, px = 0, py = 0;
    if (key >= 0)
      for (let q = -this.cols; q <= this.cols; q += this.cols)
        for (let p = -1; p <= 1; p++)
          for (let o = this.head[key + q + p] - 1; o >= 0; o = this.after[o] - 1) {
            const dx = this.x[o] - x, dy = this.y[o] - y, d = dx * dx + dy * dy;
            if (this.bodies[this.of[o]].side !== side) {
              if (d < least && this.alive[o]) (least = d), (foe = o);
            } else if (o !== i && d < room * room && d > 1e-6) {
              const k = (room - Math.sqrt(d)) / Math.sqrt(d);
              px -= dx * k;
              py -= dy * k;
            }
          }
    this.px = px;
    this.py = py;
    this.foe[i] = foe;
    this.gap[i] = Math.sqrt(least);
    return foe;
  }

  /** Men in their ranks: each goes to his place, and those who can reach an enemy fight him. */
  private keep(b: Body, u: number, s: UnitState, ux: number, uy: number, t: number, out: number): void {
    const { manner: m } = b, fighting = fights(s.doing), pace = Math.hypot(ux, uy), foot = Math.PI / 2 - s.facing, run = Math.max(m.run, pace * (m.mounted ? 1.2 : 1.5)), forming = !fighting && t < b.formed + FORMING * this.scale, cheers = b.cheers > t;
    // a man taking long paces must not run past his place
    const pull = Math.min(1.7, 1 / this.dt);
    let astray = 0, worst = 0;
    for (const i of b.living) {
      const haste = forming && !this.hot[i] ? (t < b.formed + this.in[i] * AFTER ? 0 : m.walk * BRISK) : run;
      const [tx, ty] = this.post(b, s, i, out), dx = tx - this.x[i], dy = ty - this.y[i], off = Math.sqrt(dx * dx + dy * dy);
      astray += off;
      if (off > worst) worst = off;
      const watched = this.foe[i];
      let wx = ux + dx * pull, wy = uy + dy * pull, face = foot, act: number = Action.Stand, foe = NOBODY;
      if (this.hot[i]) {
        foe = this.look(i, b.side, m.room);
        const { px, py } = this;
        wx += px * 2.5;
        wy += py * 2.5;
        if (foe !== NOBODY && (fighting || this.gap[i] < this.keeps(i, foe, m) + 0.6) && off < 9) {
          // up to him and no farther, each at his own moment, so that the line heaves and never stands still
          const ex = this.x[foe] - this.x[i], ey = this.y[foe] - this.y[i], d = this.gap[i] || 1, want = this.keeps(i, foe, m) + 0.25 * Math.sin(t * 1.9 + this.slant[i] * 40), k = clamp((d - want) * 1.6, -1.4, m.mounted ? 4 : 2.4);
          wx = wx * 0.35 + (ex / d) * k + px * 2;
          wy = wy * 0.35 + (ey / d) * k + py * 2;
          face = Math.atan2(ex, ey);
          act = Action.Guard;
          if (d < this.keeps(i, foe, m) + 0.7) this.strike(b, i, foe, t);
        }
      } else if (this.foe[i] !== NOBODY) (this.foe[i] = NOBODY), (this.gap[i] = 1e9);
      if (m.pike && act === Action.Stand && s.foe >= 0 && (fighting || s.doing === "charge")) {
        act = Action.Guard;
        if (this.deep[i] < LEVEL && foe === NOBODY) this.foe[i] = watched !== NOBODY && this.alive[watched] && Math.hypot(this.x[watched] - this.x[i], this.y[watched] - this.y[i]) < PICK ? watched : this.target(i, s.foe, PICK);
      }
      if (act === Action.Stand && fighting && this.deep[i] < 3) act = Action.Guard;
      if (s.doing === "shoot" && s.foe >= 0 && m.throws === Means.Bolt) this.release(b, i, s, t);
      else if (s.doing === "shoot" && s.foe >= 0 && m.throws === Means.Arrow) {
        this.loose(i, s.foe, t);
        // the bow stays in his hand, whether he rides or stands
        if (act === Action.Stand) act = Action.Shoot;
      } else if (s.doing === "shoot" && this.deep[i] < 2 && s.foe >= 0) this.shoot(b, i, s, out, t);
      else if (m.volley && s.foe >= 0 && fighting && this.deep[i] < 2 && foe === NOBODY) this.volley(b, i, s, t);
      if (b.fire >= 0 && foe === NOBODY && act !== Action.Guard && this.deep[i] < 4 && !m.mounted && hash(i * 5 + Math.floor(t / 4)) < 0.6) act = Action.Pinned;
      // foot that lies in wait keeps low until it moves; a rider stays in the saddle
      if (b.low && act === Action.Stand && pace < 0.3 && off < 1) act = Action.Crouch;
      if (s.doing === "charge" && foe === NOBODY && hash(i * 3 + Math.floor(t / 2)) < 0.3) act = Action.Shout;
      if (cheers && foe === NOBODY && hash(i * 3 + Math.floor(t)) < 0.7) act = Action.Shout;
      this.go(i, wx, wy, haste, m, off > 2.5 && pace < 0.5 ? null : face, act, t);
    }
    b.settled = worst < 0.6 && atRest(this.action, b.living);
    // a body that has turned about or changed its front gives every man the place nearest to him, instead of marching them through each other
    if (astray / Math.max(1, b.living.length) > (m.mounted ? 7 : 4.5) + out && t - b.slotted > 2) this.reform(b, s, t);
  }

  private reform(b: Body, s: UnitState, t: number): void {
    b.slotted = t;
    b.settled = false;
    const c = Math.cos(s.facing), n = Math.sin(s.facing), ax = s.at.x, ay = s.at.y, { abreast } = b.plan;
    const ahead = (i: number): number => (this.x[i] - ax) * c + (this.y[i] - ay) * n, side = (i: number): number => (this.x[i] - ax) * n - (this.y[i] - ay) * c;
    const men = b.companies.map((): number[] => []), mean = (of: number[], where: (i: number) => number): number => of.reduce((sum, i) => sum + where(i), 0) / of.length;
    for (const i of b.living) men[this.in[i]].push(i);
    // whole companies take the nearest places first, and then the men in each
    const order = b.companies.flatMap((m, k) => (men[k].length ? [{ m, of: men[k], ahead: mean(men[k], ahead), side: mean(men[k], side) }] : [])).sort((p, q) => q.ahead - p.ahead);
    for (let line = 0; line * abreast < order.length; line++) order.slice(line * abreast, (line + 1) * abreast).sort((p, q) => p.side - q.side).forEach(({ m }, column) => ((m.line = line), (m.column = column)));
    for (const { m, of } of order) {
      of.sort((p, q) => ahead(q) - ahead(p));
      let from = 0;
      this.fill(b, m, this.places(b, of.length).flatMap((row) => of.slice(from, (from += row.length)).sort((p, q) => side(p) - side(q))));
    }
  }

  /** Brings a man who would stand in water or a wall back toward the middle of his unit, as far as he must come. */
  private land(i: number, x: number, y: number): void {
    const dx = this.x[i] - x, dy = this.y[i] - y;
    for (let k = 1; k >= 0 && !this.dry.at(this.x[i], this.y[i]); k -= 0.125) (this.x[i] = x + dx * k), (this.y[i] = y + dy * k);
    [this.x[i], this.y[i]] = this.dry.at(this.x[i], this.y[i]) ? [this.x[i], this.y[i]] : this.dry.shore(this.x[i], this.y[i]);
  }

  /** Men who have broken: every one for himself, thinning out as they go, away from whoever is behind them. */
  private run(b: Body, s: UnitState, ux: number, uy: number, t: number): void {
    const { manner: m } = b, gone = b.left < t, since = t - b.broke, c = Math.cos(s.facing), n = Math.sin(s.facing);
    const lead = Math.max(Math.hypot(ux, uy), gone ? m.run * 0.8 : m.run * 0.55), ax = s.at.x, ay = s.at.y, spread = Math.max(s.width, s.depth) / 2 + 6 + since * 1.6;
    for (const i of b.living) {
      const wake = clamp((since - hash(i * 11) * 5) / 0.7), own = lead * (0.72 + 0.6 * hash(i * 11 + 1)), way = (hash(i * 11 + 2) - 0.5) * 1.1 + 0.35 * Math.sin(t * 0.7 + this.slant[i] * 9), cw = Math.cos(way), sw = Math.sin(way);
      let wx = (c * cw - n * sw) * own, wy = (n * cw + c * sw) * own;
      const dx = ax - this.x[i], dy = ay - this.y[i], far = Math.sqrt(dx * dx + dy * dy);
      if (!gone) {
        // each drifts to a place of his own in the crowd, or they would all end up along its edge
        const a = hash(i * 11 + 4) * 2 * Math.PI, r = spread * Math.sqrt(hash(i * 11 + 5)), loose = clamp(since / SCATTER), pull = Math.min(0.25, (m.run * 0.4) / (far + r + 1));
        const on = Math.cos(a) * r * STREAMS[0], by = Math.sin(a) * r * STREAMS[1];
        wx += (ux + (dx + c * on - n * by) * pull - wx) * loose * 0.8;
        wy += (uy + (dy + n * on + c * by) * pull - wy) * loose * 0.8;
      }
      if (this.hot[i]) {
        const foe = this.look(i, b.side, m.room);
        wx += this.px * 2;
        wy += this.py * 2;
        if (foe !== NOBODY) {
          const d = this.gap[i] || 1;
          wx -= ((this.x[foe] - this.x[i]) / d) * 1.2;
          wy -= ((this.y[foe] - this.y[i]) / d) * 1.2;
        }
      } else this.foe[i] = NOBODY;
      const wasX = this.x[i], wasY = this.y[i], v = Math.hypot(wx, wy);
      if (!this.dry.at(wasX, wasY)) {
        const [x, y] = this.dry.shore(wasX, wasY), d = Math.hypot(x - wasX, y - wasY) || 1;
        (wx = ((x - wasX) / d) * m.run), (wy = ((y - wasY) / d) * m.run);
      } else if (v > 0.1) {
        const free = ASIDE.find((a) => [0.4, 1].every((k) => this.dry.at(wasX + ((wx * Math.cos(a) - wy * Math.sin(a)) / v) * AHEAD * k, wasY + ((wy * Math.cos(a) + wx * Math.sin(a)) / v) * AHEAD * k))) ?? Math.PI;
        if (free) [wx, wy] = [wx * Math.cos(free) - wy * Math.sin(free), wy * Math.cos(free) + wx * Math.sin(free)];
      }
      [wx, wy] = this.trunks.round(wasX, wasY, wx, wy, roomOf(m));
      this.go(i, wx * wake, wy * wake, m.run * 1.25, m, null, wake > 0 ? (m.drives ? Action.Rampage : Action.Flee) : Action.Backstep, t);
      // nobody is carried over the edge by his own speed
      if (this.dry.at(wasX, wasY) && !this.dry.at(this.x[i], this.y[i])) (this.x[i] = wasX), (this.y[i] = wasY), (this.vx[i] = this.vy[i] = 0);
    }
  }

  /** One step of one man toward the speed he wants. `face` is null when he looks where he goes. */
  private go(i: number, wx: number, wy: number, most: number, m: Manner, face: number | null, act: number, t: number): void {
    if (this.held[i] > 0) {
      if (this.held[i] > t) return void (this.vx[i] = this.vy[i] = 0);
      const down = this.action[i], at = Math.round(this.held[i] * RATE);
      this.held[i] = 0;
      if (down === Action.Fall || down === Action.HorseFall) return this.jolt(i, Action.Lie, at, STUNNED * (0.5 + hash(i + at)));
      if (down === Action.Lie) return this.jolt(i, Action.Rise, at, RISES);
    }
    const rides = m.mounted && !this.afoot[i];
    if (!rides && most > AFOOT * 1.4) most = AFOOT * 1.4;
    const want = Math.sqrt(wx * wx + wy * wy), cap = want > most ? most / want : 1, k = m.mounted ? this.gathers[1] : this.gathers[0];
    this.vx[i] += (wx * cap - this.vx[i]) * k;
    this.vy[i] += (wy * cap - this.vy[i]) * k;
    let v = Math.sqrt(this.vx[i] ** 2 + this.vy[i] ** 2);
    if (v < 0.12) this.vx[i] = this.vy[i] = v = 0;
    this.x[i] += this.vx[i] * this.dt;
    this.y[i] += this.vy[i] * this.dt;
    if (this.trunks.any) [this.x[i], this.y[i]] = this.trunks.out(this.x[i], this.y[i], roomOf(m));
    // a horse goes where it looks, a man may side-step
    const look = face === null || (rides && v > 2 && act !== Action.Guard) ? (v > 0.6 ? Math.atan2(this.vx[i], this.vy[i]) : this.yaw[i]) : face;
    let by = look - this.yaw[i];
    if (by > Math.PI || by < -Math.PI) by = turn(this.yaw[i], look);
    this.yaw[i] += clamp(by, -m.turns * this.dt, m.turns * this.dt);
    const seen = !rides && v > 0.1 && act !== Action.Guard && this.dry.climbs(this.x[i], this.y[i]) ? Action.Climb : (act === Action.Stand || act === Action.Pinned) && v > 0.3 ? (v > m.walk * 1.7 ? Action.Run : Action.Walk) : act;
    if (seen !== this.action[i]) (this.action[i] = seen), (this.since[i] = Math.round(t * RATE));
  }

  private strike(b: Body, i: number, foe: number, t: number): void {
    if (this.next[i] > t) return;
    const beat = Math.round(t * RATE), roll = hash(i * 131 + beat), means = b.companies[this.in[i]].manner.strikes[hash(i * 17 + beat) < 0.75 ? 0 : 1], lands = t + 0.45;
    this.next[i] = t + 1.3 + 1.8 * hash(i * 7 + beat);
    const o = this.bodies[this.of[foe]], tick = Math.round(lands * RATE), part = Math.floor(hash(i * 19 + beat) * 4), up = this.held[foe] === 0, rides = o.manner.mounted && !this.afoot[foe];
    // an elephant or a team throws down whoever it reaches
    if (b.manner.drives && !o.manner.drives && up && roll < 0.6) {
      this.blow({ tick, from: i, on: foe, x0: this.x[i], y0: this.y[i], x1: this.x[foe], y1: this.y[foe], flight: 6, means, result: Result.Knocked, part });
      return this.jolt(foe, rides ? Action.Rear : Action.Fall, tick, rides ? REARS : FALLS);
    }
    const result = roll < 0.56 ? Result.Shield : roll < 0.7 ? Result.Parried : roll < 0.8 ? Result.LeanedBack : roll < 0.89 ? Result.Armour : roll < 0.965 ? Result.Missed : roll < 0.98 ? Result.Wound : up && !rides ? Result.Knocked : Result.Shield;
    this.blow({ tick, from: i, on: foe, x0: this.x[i], y0: this.y[i], x1: this.x[foe], y1: this.y[foe], flight: 4, means, result, part });
    if (result === Result.Knocked) this.jolt(foe, Action.Fall, tick, FALLS);
    else if (result === Result.Wound) {
      this.hurt(foe, tick, part);
      if (rides && up && !o.manner.drives && hash(i * 23 + beat) < 0.3) this.unhorse(foe, tick), this.jolt(foe, Action.HorseFall, tick, FALLS);
      else if (up) this.jolt(foe, rides ? Action.Rear : Action.Stagger, tick, rides ? REARS : REELS);
    } else if (up && roll < 0.05) this.jolt(foe, rides ? (o.manner.mounted && !b.manner.mounted ? Action.Refuse : Action.Rear) : Action.Stagger, tick, rides ? REARS : REELS);
  }
  /** Skirmishers throw at the body before them, for as long as the rules let them. */
  private shoot(b: Body, i: number, s: UnitState, out: number, t: number): void {
    const { throws } = b.companies[this.in[i]].manner;
    // only from where a man's arm reaches: those still on their way out hold on to theirs
    if (!throws || this.next[i] > t || Math.hypot(this.vx[i], this.vy[i]) > 2.5) return;
    const beat = Math.round(t * RATE), far = RANGE[throws]! * (0.75 + 0.5 * hash(i * 29 + beat)), way = s.facing + (hash(i * 31 + beat) - 0.5) * 0.3, [px, py] = this.post(b, s, i, out);
    if (Math.hypot(px - this.x[i], py - this.y[i]) > 15) return;
    this.next[i] = t + 4 + 5 * hash(i * 7 + beat);
    const on = hash(i * 53 + beat) < 0.5 ? this.target(i, s.foe, 1.3 * reachOf(b)) : NOBODY;
    if (on === NOBODY) this.hurl(i, on, this.x[i] + Math.cos(way) * far, this.y[i] + Math.sin(way) * far, throws, t);
    else this.hurl(i, on, this.x[on], this.y[on], throws, t);
  }
  /** One of a crew shoots its scorpion, which stands before him, and the others wind it for him. */
  private release(b: Body, i: number, s: UnitState, t: number): void {
    const { first } = b.companies[this.in[i]], middle = first + (b.plan.files >> 1), { living } = this.bodies[s.foe];
    if (i !== middle || this.next[i] > t || !living.length) return;
    const beat = Math.round(t * RATE), on = living[Math.floor(hash(i * 59 + beat) * living.length)];
    this.next[i] = t + 8 + 4 * hash(i * 7 + beat);
    this.hurl(i, on, this.x[on], this.y[on], Means.Bolt, t);
  }
  /** Archers of every rank shoot over those before them, as far as the enemy stands, and at a gallop too. */
  private loose(i: number, unit: number, t: number): void {
    const { living } = this.bodies[unit];
    if (this.next[i] > t || !living.length) return;
    const beat = Math.round(t * RATE), on = living[Math.floor(hash(i * 59 + beat) * living.length)], hits = hash(i * 53 + beat) < 0.3, wide = (salt: number): number => (hits ? 0 : (hash(i * salt + beat) - 0.5) * WIDE);
    this.next[i] = t + 4 + 5 * hash(i * 7 + beat);
    this.hurl(i, hits ? on : NOBODY, this.x[on] + wide(29), this.y[on] + wide(31), Means.Arrow, t);
  }
  /** Someone in the first ranks of a unit whom a man can reach, if a few glances find him. */
  private target(i: number, unit: number, most: number): number {
    const { living } = this.bodies[unit];
    for (let k = 0; k < 6 && living.length; k++) {
      const o = living[Math.floor(hash(i * 59 + k + this.tick) * living.length)];
      if (this.deep[o] < 6 && Math.hypot(this.x[o] - this.x[i], this.y[o] - this.y[i]) < most) return o;
    }
    return NOBODY;
  }
  /** Heavy javelins, thrown once by the front ranks on the way in. */
  private volley(b: Body, i: number, s: UnitState, t: number): void {
    if (this.thrown.has(i) || t < this.next[i]) return;
    const { front } = this.bodies[s.foe];
    let on = NOBODY, least = 26;
    for (let k = 0; k < 6 && front.length; k++) {
      const o = front[Math.floor(hash(i * 29 + k) * front.length)], d = Math.hypot(this.x[o] - this.x[i], this.y[o] - this.y[i]);
      if (d < least) (least = d), (on = o);
    }
    if (on === NOBODY) return;
    this.next[i] = t + 1.2;
    this.thrown.add(i);
    const hits = hash(i * 37) < 0.55;
    this.hurl(i, hits ? on : NOBODY, this.x[on] + (hits ? 0 : (hash(i + 5) - 0.5) * 6), this.y[on] + (hits ? 0 : (hash(i + 6) - 0.5) * 6), b.companies[this.in[i]].manner.throws ?? Means.Javelin, t + 0.5 * hash(i * 31));
  }
  private hurl(i: number, on: number, x1: number, y1: number, means: number, t: number): void {
    const far = Math.hypot(x1 - this.x[i], y1 - this.y[i]), flight = flightOf(far, means), hits = on !== NOBODY || hash(i * 37 + Math.round(t * RATE)) < 0.55, tick = Math.round((t + 0.7) * RATE) + flight;
    if (on !== NOBODY) this.stick(on, tick, means);
    this.blow({ tick, from: i, on, x0: this.x[i], y0: this.y[i], x1, y1, flight, means, result: hits ? Result.Shield : Result.Missed, part: 1 });
  }
  private blow(b: Blow): void {
    (isMissile(b.means) ? this.shots : this.blows).push(b);
  }

  /** Lets as many men fall as the rules have taken from the unit, first of all those who have an enemy before them. */
  private bury(b: Body, s: UnitState, t: number): void {
    if (b.left < Infinity) return;
    let lost = b.living.length - this.left(b, s);
    if (lost > 0) b.settled = false;
    while (lost-- > 0 && b.living.length > 0) {
      // a sample is enough: those fighting are many, and nobody can tell that it was not the very nearest
      const beat = Math.round(t * RATE) * 31 + lost, pool = b.front.length ? b.front : b.living;
      let i = NOBODY, least = Infinity;
      for (let k = 0; k < 12; k++) {
        const o = pool[Math.floor(hash(beat * 24 + k + b.first) * pool.length)], cost = this.gap[o] + this.deep[o] * 0.1 + (this.leads(b, o) ? 9 : 0);
        if (this.alive[o] && cost < least) (least = cost), (i = o);
      }
      if (i === NOBODY) i = b.living[b.living.length - 1];
      const foe = this.foe[i], tick = Math.round(t * RATE) + Math.floor(hash(i + 9) * 2), at = b.living.indexOf(i);
      b.living[at] = b.living[b.living.length - 1];
      b.living.pop();
      this.alive[i] = 0;
      this.action[i] = Action.Fall;
      this.since[i] = tick;
      if (foe !== NOBODY && this.alive[foe] && this.gap[i] < 3) this.blow({ tick, from: foe, on: i, x0: this.x[foe], y0: this.y[foe], x1: this.x[i], y1: this.y[i], flight: 4, means: this.bodies[this.of[foe]].manner.strikes[0], result: Result.Kill, part: Math.floor(hash(i) * 3) });
      else if (b.fire >= 0) this.shot(b.fire, i, tick);
      // the file behind him steps up
      const m = b.companies[this.in[i]], own: number[] = [];
      for (let o = m.first; o < m.first + b.each; o++) {
        if (!this.alive[o]) continue;
        if (this.deep[o] > this.deep[i] && Math.abs(this.along[o] - this.along[i]) < b.file / 2) this.deep[o]--;
        own.push(o);
      }
      if (--m.living === 0) this.close(b);
      // files grown very unequal are made even again
      else if (++m.lost >= b.plan.files) this.fill(b, m, own.sort((p, q) => this.deep[p] - this.deep[q] || this.along[p] - this.along[q]));
    }
  }

  /** The missile that a man falls by at a tick, from somewhere among those who shoot at his unit. */
  private shot(by: number, on: number, tick: number): void {
    const { living, manner: { throws } } = this.bodies[by], from = living[Math.floor(hash(on * 67 + tick) * living.length)];
    if (from === undefined || throws === undefined) return;
    this.blow({ tick, from, on, x0: this.x[from], y0: this.y[from], x1: this.x[on], y1: this.y[on], flight: flightOf(Math.hypot(this.x[on] - this.x[from], this.y[on] - this.y[from]), throws), means: throws, result: Result.Kill, part: Math.floor(hash(on) * 2) });
  }

  /** Writes where everyone is now, as the graphics chip wants it. */
  write(words: Uint32Array, only?: Set<number>): void {
    const F = new Float32Array(words.buffer, words.byteOffset, words.length), t = this.tick / RATE;
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      const s = this.at(u, t), flees = b.broke < t, out = b.left + 40 < t, fear = clamp(flees ? 0.9 : 0.75 - s.morale), drop = flees ? clamp((t - b.broke) / 20) * 0.7 : 0;
      const breath = Math.round(255 * (0.95 - 0.4 * clamp(t / this.lasts))) | (Math.round(255 * fear) << 8) | (b.manner.throws === undefined ? 0 : 1 << 28);
      for (let i = b.first, w = i * WORDS; i < b.first + b.count; i++, w += WORDS) {
        const x = this.x[i], y = this.y[i];
        let act = this.action[i], life = LIFE.Able;
        if (!this.alive[i]) {
          life = LIFE.Dead;
          if (act === Action.Fall && this.tick > this.since[i] + 12) (this.action[i] = act = Action.Lie), (this.since[i] += 12);
        } else if (out || Math.abs(x - this.corner.x - this.width / 2) > this.width * 0.75 || Math.abs(y - this.corner.y - this.height / 2) > this.height * 0.75) life = LIFE.Gone;
        F[w] = x;
        F[w + 1] = y;
        words[w + 2] = (Math.round(((this.yaw[i] + (act < 2 ? 0.55 : 0.3) * this.slant[i]) / (2 * Math.PI)) * 256) & 255) | (act << 8) | (this.detail[i] << 16) | (life << 24);
        words[w + 3] = (breath | ((this.gap[i] < 3 ? 120 : 30) << 16) | (this.wounds[i] << 24) | (this.afoot[i] << 29) | (hands(this.drops[i] < drop, b.manner) << 30)) >>> 0;
        words[w + 4] = act === Action.Guard ? this.foe[i] : NOBODY;
        words[w + 5] = this.since[i];
      }
    });
    this.staff.write(words, this.of.length, t, RATE, (unit, second) => this.stood(unit, second), this.fates, this.trunks);
  }
}

/** Metres from which a unit lets its missiles go. */
const reachOf = (b: Body): number => RANGE[b.manner.throws ?? Means.Javelin]!;
/** Metres from the middle of a man, or of his horse, to a trunk he passes. */
const roomOf = ({ mounted }: Manner): number => (mounted ? 0.7 : 0.35);
/** Whether a man still has his shield, or whether an elephant has lost its driver, as the shaders read it. */
const hands = (dropped: boolean, { drives }: Manner): number => (drives ? (dropped ? 1 : 0) : dropped ? 0 : 3);
const flightOf = (far: number, means: number): number => Math.max(4, Math.round((far / FLIES[means]!) * RATE));
/** Whether everyone has come to rest. */
const atRest = (action: Uint8Array, men: number[]): boolean => men.every((i) => action[i] === Action.Stand || action[i] === Action.Crouch);
