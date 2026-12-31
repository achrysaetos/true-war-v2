import type { Chronicle } from "./chronicle.ts";

/** Something the viewer will be told at a moment, wherever the camera is by then. */
export interface Turning {
  tick: number;
  x: number;
  y: number;
  side: number;
  /** How much it matters, 0 to 1. */
  weight: number;
  /** Only sums up what has been going on, so there is nothing to go and see. */
  sums?: boolean;
  /** Only brings in a leader while the armies still face each other: the view of both is where he is seen best. */
  spare?: boolean;
  /** Brings in a leader by name, so the men in the picture are taken for his. */
  presents?: boolean;
  /** It is about both armies as a whole, and seen that way. */
  whole?: boolean;
  /** It tells of an army with the enemy all round it, so the picture holds them too. */
  ringed?: boolean;
  /** Nothing is said about it: the film found it in the fighting by itself. */
  untold?: boolean;
  /** The first blows of a clash larger than any before it, and how many men it brings together. */
  clash?: number;
  /** The leader it is about, and how much the story of the whole day needs it: more for the men whom the story turns on. */
  man?: number;
  tale?: number;
  /** It stays true, so that it is told in any case, with its picture or a little later without. */
  lasts?: boolean;
  /** It tells that men have broken, so only those who have are its picture. */
  breaks?: boolean;
  /** The division it tells of, when that comes up fresh to a fight it had stood back from. */
  fresh?: number;
  /** That the body it tells of is on a long way, and soon gone from the place where it was told of. */
  rides?: boolean;
  /** The body among which the commander of an army fights has broken. */
  guard?: boolean;
  /** The division that strikes its first blow, led by the commander himself or kept back until then: seen once from close by. */
  first?: number;
  /** The division it is about, and whether it tells of the fall of its leader. */
  about?: number;
  fell?: boolean;
  /** The division that has got behind the enemy, when that is the news. */
  behind?: number;
}

/** What the first blows of the largest clash so far weigh: with what they are worth beyond their weight they come before men on the march. Guessed: the share of a division that has to strike for it to have met the enemy. */
const CLASH = 0.94, CLASHED = 0.25;
/** How many battle seconds later than the rest of its army a body that stood back strikes. */
const HELD_BACK = 300;

/** Gives every piece of news a moment of its own, since camera and words know it by its tick. The greater of two keeps its time and the other comes a tenth of a second later. */
export function oneByOne<T extends Turning>(news: readonly T[], others: readonly Turning[] = []): T[] {
  const taken = new Set(others.map((o) => o.tick));
  return news
    .toSorted((a, b) => b.weight - a.weight)
    .map((n) => {
      let { tick } = n;
      while (taken.has(tick)) tick++;
      taken.add(tick);
      return { ...n, tick };
    })
    .sort((a, b) => a.tick - b.tick);
}

/** Battle seconds after a clash begins within which a blow must fall for the camera to look there. */
const SEEN = 15;
/** The first blows of the great clashes, found as the record grows. */
export class Clashes {
  private readonly rec: Chronicle;
  /** When each division first struck with a good part of its men, where, and how many it brought; and the second up to which that is known. */
  private readonly struck: { division: number; at: number; x: number; y: number; men: number; side: number }[] = [];
  private struckTo = 0;

  constructor(rec: Chronicle) {
    this.rec = rec;
  }

  /** The moments at which more men than ever before come to blows for the first time, in one place: what a day turns on, whether or not the words tell of it. */
  find(): Turning[] {
    const { divisions, units, ticks_per_second: tps } = this.rec.roster;
    for (; this.struckTo < this.rec.units.length; this.struckTo += 5) {
      const row = this.rec.units[this.struckTo]!;
      divisions.forEach((d, division) => {
        if (this.struck.some((o) => o.division === division)) return;
        const near = row.slice(d.first, d.first + d.units).filter((u) => u.contact > 0 && u.standing && !u.broken), men = near.reduce((n, u) => n + u.standing, 0);
        if (men < 60 || men < CLASHED * units.slice(d.first, d.first + d.units).reduce((n, u) => n + u.count, 0)) return;
        const mean = (of: "x" | "y"): number => near.reduce((n, u) => n + u[of] * u.standing, 0) / men;
        this.struck.push({ division, at: this.struckTo, x: mean("x"), y: mean("y"), men, side: d.side });
      });
    }
    const all = units.reduce((n, u) => n + u.count, 0), found: Turning[] = [];
    let most = all * 0.04;
    for (const one of this.struck) {
      const with_ = this.struck.filter((o) => o.at >= one.at && o.at <= one.at + 120 && Math.hypot(o.x - one.x, o.y - one.y) < 400), men = with_.reduce((n, o) => n + o.men, 0);
      if (men < most * 1.25 || with_.every((o) => o.side === one.side)) continue;
      most = men;
      const mean = (of: "x" | "y"): number => with_.reduce((n, o) => n + o[of] * o.men, 0) / men;
      const last = found.at(-1), same = last && one.at * tps - last.tick < 60 * tps, starts = same ? last.tick / tps : one.at;
      // the blow nearest to their middle, since between several fights the middle itself may be empty ground, and one that has fallen when the camera comes
      const middle = { x: mean("x"), y: mean("y") }, off = (o: { x: number; y: number }): number => Math.hypot(o.x - middle.x, o.y - middle.y), { x, y } = this.struck.filter((o) => with_.includes(o) || (same && o.at >= starts && o.at <= one.at)).filter((o, _, all) => o.at <= Math.max(starts, Math.min(...all.map((a) => a.at))) + SEEN).reduce((a, b) => (off(b) < off(a) ? b : a));
      // lines that meet company by company are one clash, which begins with the first of them
      if (same) found.pop();
      found.push({ tick: starts * tps, x, y, side: one.side, weight: CLASH, clash: men, untold: true });
    }
    return found;
  }
}

/** Large bodies of foot that stood back while their army fought and now strike with most of their men, whether or not the words tell of it: the last men an army has. */
export function entries(rec: Chronicle, told: readonly Turning[]): Turning[] {
  const { divisions, units, kinds, ticks_per_second: tps } = rec.roster, found: (Turning & { fresh: number })[] = [];
  divisions.forEach((d, division) => {
    const kind = kinds[units[d.first]!.kind]!, all = units.reduce((n, u) => n + (u.side === d.side ? u.count : 0), 0), men = units.slice(d.first, d.first + d.units).reduce((n, u) => n + u.count, 0);
    if (kind.mounted || kind.loose || men < all * 0.12) return;
    for (let s = 0; s < rec.units.length; s++) {
      const near = rec.units[s]!.slice(d.first, d.first + d.units).filter((u) => u.contact > 0 && u.standing && !u.broken);
      if (near.length < Math.max(3, d.units / 3)) continue;
      const mean = (of: "x" | "y"): number => near.reduce((n, u) => n + u[of], 0) / near.length;
      found.push({ tick: s * tps, x: mean("x"), y: mean("y"), side: d.side, weight: 0.93, fresh: division, untold: true });
      return;
    }
  });
  const over = told.find((m) => m.weight >= 1)?.tick ?? Infinity;
  const men = (m: { fresh: number }): number => units.slice(divisions[m.fresh]!.first, divisions[m.fresh]!.first + divisions[m.fresh]!.units).reduce((n, u) => n + u.count, 0);
  // the greatest such body of each army, and none where the words already tell of one
  return [0, 1].flatMap((side) => {
    const late = found.filter((m) => m.side === side && m.tick < over && found.some((o) => o.side === side && o.tick < m.tick - HELD_BACK * tps));
    return told.some((o) => o.side === side && o.fresh !== undefined) || !late.length ? [] : [late.reduce((a, b) => (men(b) > men(a) ? b : a))];
  });
}
