import type { Recording, Scenario, UnitState } from "../shared/types.ts";
import type { Muster } from "./muster.ts";
import type { Blow, Frame, SoldierKind, UnitCard, UnitMoment } from "./footage.ts";

export type What = "contact" | "gives ground" | "wavers" | "broke" | "surrounded" | "charge" | "pursuit" | "turns to face" | "wing broke" | "army broke";
/** Something that happens to a unit. The tick is one of the soldiers' own. */
export interface BattleEvent { tick: number; what: What; unit: number; side: number; x: number; y: number }
/** What men near a place do to the enemy within one second. */
export interface Clash {
  x: number;
  y: number;
  /** Hand blows that fall here. */
  blows: number;
  /** Shots that strike a man or his shield here, and where those came from. The place itself when there are none. */
  struck: number;
  source: [number, number];
  /** Men wounded or killed here, by whatever means. */
  hurt: number;
}
/** A wing or line of an army, and its units, which follow each other. */
export interface Division { side: number; name: string; first: number; units: number; leader?: string }

/** Metres between two places where the fighting along a front is counted. */
const APART = 24;
/** Metres from an enemy's body within which a stretch of front fights. */
const REACH = 9;
/** Blows a second along such a stretch, shots that strike home there, and men wounded for each who falls. */
const BLOWS = 9, STRUCK = 1.5, WOUNDED = 3;
/** Metres a unit has to give in ten seconds of fighting for it to be news. */
const GIVEN = 6;
/** The share of a wing that has run when the wing itself counts as broken. */
export const BROKEN = 0.6;

/** What the camera and the words know of a battle, all of it from the first second on, since it has been fought to its end already. */
export class Chronicle {
  readonly roster: { people: number; ticks_per_second: number; men: Uint32Array; kinds: SoldierKind[]; units: (UnitCard & { division: number })[]; divisions: Division[] };
  /** Units once a battle second: `units[second][unit]`. */
  readonly units: UnitMoment[][];
  /** Where men strike and shoot at each other, once a battle second. */
  readonly fights: Clash[][];
  /** In order. */
  readonly events: BattleEvent[];
  /** The last tick. */
  readonly end: number;
  /** Leaders struck down, and the second of it. */
  readonly falls: { name: string; unit: number; second: number }[];
  private readonly muster: Muster;
  private readonly course: Recording;
  private readonly scale: number;

  constructor(scenario: Scenario, course: Recording, muster: Muster) {
    const { roster } = muster, tps = roster.ticks_per_second;
    this.muster = muster;
    this.course = course;
    this.falls = muster.falls(course);
    this.scale = scenario.scale;
    const divisions = divide(scenario);
    this.roster = { people: roster.people, ticks_per_second: tps, men: roster.men, kinds: roster.kinds, divisions, units: roster.units.map((u, i) => ({ ...u, division: divisions.findIndex((d) => i >= d.first && i < d.first + d.units) })) };
    this.units = [];
    for (let row = muster.bodies(0); row; row = muster.bodies(this.units.length)) this.units.push(row);
    this.end = (this.units.length - 1) * tps;
    const states = this.units.map((_, second) => muster.states(second));
    this.fights = states.map((_, second) => this.fought(second, scenario, states[second]));
    this.events = this.happened(scenario, states);
  }

  around(tick: number): { a: Frame; b: Frame; mix: number } | null {
    return this.muster.around(tick);
  }
  blows(from: number, to: number): Blow[] {
    return this.muster.blows(from, to);
  }
  /** Whether a division stands at a tick and will still have something to do. */
  waits(division: number, tick: number): boolean {
    const { first, units } = this.roster.divisions[division]!, { frames, step } = this.course, at = Math.min(frames.length - 1, Math.round(tick / this.roster.ticks_per_second / this.scale / step)), theirs = (f: number) => frames[f].slice(first, first + units);
    return theirs(at).every((u) => u.doing === "stand") && frames.some((_, f) => f > at && f % 4 === 0 && theirs(f).some((u) => u.doing === "march" || u.doing === "charge" || u.doing === "fight"));
  }

  private fought(second: number, { units }: Scenario, states: UnitState[]): Clash[] {
    const row = this.units[second], before = this.units[Math.max(0, second - 1)], found: Clash[] = [];
    states.forEach((s, i) => {
      const u = row[i], foe = row[s.foe];
      if (u.broken || !foe || !u.standing) return;
      const lost = Math.max(0, u.fallen - before[i].fallen), sin = Math.sin(u.facing), cos = Math.cos(u.facing);
      if (s.doing === "shoot") {
        // it strikes along the enemy's front
        const n = Math.max(1, Math.round(Math.min(u.width, foe.width) / APART)), a = Math.sin(foe.facing), b = Math.cos(foe.facing), hurt = Math.max(0, foe.fallen - before[s.foe].fallen);
        for (let k = 0; k < n; k++) {
          const along = ((k + 0.5) / n - 0.5) * Math.min(u.width, foe.width);
          found.push({ x: foe.x + a * (foe.depth / 2) + b * along, y: foe.y + b * (foe.depth / 2) - a * along, blows: 0, struck: STRUCK, source: [u.x + sin * (u.depth / 2) + cos * along, u.y + cos * (u.depth / 2) - sin * along], hurt: (hurt * WOUNDED) / n });
        }
        return;
      }
      if (s.doing !== "fight" && s.doing !== "charge" && s.doing !== "fallBack" && s.doing !== "pursue") return;
      // whoever stands too far off for any stretch of this front is left out once and for all
      const foes = row.filter((o, j) => units[j].side !== units[i].side && o.standing + o.running > 0 && Math.hypot(o.x - u.x, o.y - u.y) < Math.hypot(o.width, o.depth) + Math.hypot(u.width, u.depth) + REACH * 2);
      const places: [number, number][] = [], n = Math.max(1, Math.round(u.width / APART));
      for (let k = 0; k < n; k++) {
        const along = ((k + 0.5) / n - 0.5) * u.width, x = u.x + sin * (u.depth / 2) + cos * along, y = u.y + cos * (u.depth / 2) - sin * along;
        if (foes.some((o) => inside(o, x, y, REACH))) places.push([x, y]);
      }
      const riders = this.roster.kinds[this.roster.units[i].kind].mounted ? 0.5 : 1;
      for (const [x, y] of places) found.push({ x, y, blows: BLOWS * riders, struck: 0, source: [x, y], hurt: (lost * WOUNDED) / places.length });
    });
    return found;
  }

  private happened({ units }: Scenario, states: UnitState[][]): BattleEvent[] {
    const { ticks_per_second: tps, divisions } = this.roster, found: BattleEvent[] = [], K = this.scale, at = (second: number, unit: number, what: What, tick = second * tps): number => {
      const u = this.units[Math.min(this.units.length - 1, Math.floor(second))][unit];
      return found.push({ tick, what, unit, side: units[unit].side, x: u.x, y: u.y });
    };
    const named: Partial<Record<string, What>> = { contact: "contact", charge: "charge", waver: "wavers", break: "broke", rear: "surrounded", flank: "turns to face" };
    for (const h of this.course.happenings) {
      const what = named[h.kind];
      if (what) at(h.time * K, h.unit, what, h.time * K * tps);
    }
    units.forEach((_, unit) => {
      let told = -Infinity, chased = false;
      for (let s = 10; s < this.units.length; s += 5) {
        const u = this.units[s][unit], was = this.units[s - 10][unit], state = states[s][unit], back = (was.x - u.x) * Math.sin(u.facing) + (was.y - u.y) * Math.cos(u.facing);
        if (u.contact > 0 && was.contact > 0 && back > GIVEN && s > told + 120) at((told = s), unit, "gives ground");
        if (state.doing === "pursue" && !chased) at(s, unit, "pursuit");
        chased = state.doing === "pursue";
      }
    });
    divisions.forEach((d, division) => {
      const s = this.breaks(division);
      if (s !== undefined && d.units > 1) at(s, this.breaking(division, s), "wing broke");
    });
    const { winner, time } = this.course.outcome;
    if (winner !== null) at(time * K, units.findIndex((u) => u.side !== winner), "army broke", time * K * tps);
    return found.sort((a, b) => a.tick - b.tick);
  }

  /** The unit of a division whose flight breaks the whole at that second: others may have fled long before, and far from there. */
  breaking(division: number, second: number): number {
    const { first, units } = this.roster.divisions[division]!, was = this.units[Math.max(0, second - 1)];
    return this.units[second].findIndex((u, i) => i >= first && i < first + units && u.broken && !was[i].broken);
  }
  /** The second at which most of a division has run, if it does. */
  breaks(division: number): number | undefined {
    const { first, units } = this.roster.divisions[division]!, cards = this.roster.units.slice(first, first + units), all = cards.reduce((n, u) => n + u.count, 0);
    const s = this.units.findIndex((row) => cards.reduce((n, u, k) => n + (row[first + k].broken ? u.count : 0), 0) > all * BROKEN);
    return s < 0 ? undefined : s;
  }
}

/** The groups of a scenario, or its units one by one where it names none. */
function divide({ units, groups = {} }: Scenario): Division[] {
  const all: { side: 0 | 1; group?: string; first: number; units: number }[] = [];
  units.forEach(({ side, group }, i) => {
    const last = all.at(-1);
    if (last && group !== undefined && last.group === group && last.side === side) last.units++;
    else all.push({ side, group, first: i, units: 1 });
  });
  // A group whose units are listed in two places makes two divisions, and each goes by the name of its own men.
  const alone = (d: (typeof all)[number]) => all.every((o) => o === d || o.group !== d.group || o.side !== d.side);
  return all.map((d) => {
    const { name, leader } = (d.group !== undefined && groups[d.group]) || {}, his = units[d.first];
    return { side: d.side, name: (alone(d) && name) || his.name, first: d.first, units: d.units, leader: leader && units.slice(d.first, d.first + d.units).some((u) => u.id === leader.with) ? leader.name : undefined };
  });
}

function inside(o: UnitMoment, x: number, y: number, more: number): boolean {
  const s = Math.sin(o.facing), c = Math.cos(o.facing), dx = x - o.x, dy = y - o.y;
  return Math.abs(dx * s + dy * c) < o.depth / 2 + more && Math.abs(dx * c - dy * s) < o.width / 2 + more;
}
