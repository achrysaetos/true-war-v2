import type { Pose } from "./camera.ts";
import type { Chronicle } from "./chronicle.ts";
import { path } from "./flight.ts";
import type { UnitMoment } from "./footage.ts";
import { HIGH, LOW, type Aim, type Take, type Takes } from "./takes.ts";
import type { Lookout } from "./lookout.ts";
import { clamp, hash, lerp } from "./math.ts";
import type { Tiding } from "./tidings.ts";

/** One place of a film, from a battle second to another. Between two of them the camera flies. */
export interface Scene {
  from: number;
  to: number;
  /** Battle seconds to one of the film while it lasts. */
  pace: number;
  /** About where the camera stands, to know how long the flights take. */
  spot: Spot;
  take(takes: Takes): Take;
  /** What is told here, once it has happened. */
  news: Tiding[];
}
type Spot = Pick<Pose, "x" | "y" | "distance">;

/** Seconds of film for each unit of the way between two views, and the shortest and the longest flight. */
const PACE = 1.4, HOP = 2.2, LONG = 5.5;
/** How long a watcher gladly sits, in seconds of film: SHORTEST for a battle that is over at once, SHOWN more for each battle second, and never above LONGEST. */
const SHORTEST = 60, SHOWN = 0.35, LONGEST = 285;
/** Battle seconds to one of the film beside the men. */
const NEAR = 1.1;
/** Seconds of film before a man falls or a line gives way at which the camera is down there, and for which it stays after. */
const EVE = 4.5, AFTER = 2.6;
/** Battle seconds before two lines meet from which the camera watches them come on, that it stays when they have, and how fast they pass. */
const CLOSING = 13, CLOSED = 4, TENSE = 1.3;
/** Metres between two units that meet beyond which their men are still too far apart for that. */
const NEARBY = 25;
/** Seconds of film that show what it did, that a blow is awaited and watched from the air, and for which a fight, two men in it or the whole field are looked at. */
const DEED = 6, AWAITED = 3, STRUCK = 6.5, FIGHT = 8, CLOSE = 8, WIDE = 5;
/** Seconds of film after which the whole field is seen again, and the shortest scene. */
const AGAIN = 45, LEAST = 4;
/** Seconds of film that the camera stays up between two visits to the men. */
const ALOFT = 14;
/** How much faster than usual a scene may run that has more to show than it has time for. */
const HASTENED = 1.7;
/** How thick the fighting must be, now and to the end of a visit, for the camera to go down there. */
const THICK = 45;
/** Seconds of film for each general brought in, for men on the march and for those who stand and wait. */
const BROUGHT = 5, MARCHED = 6, WAITS = 6;
/** Battle seconds by which news of something that lasts may be told later, so that it finds room between greater things. */
const LATER = [0, 12, 25, 40];
/** The weight of the two who lead: above the lesser blows, below what decides. */
const LED = 0.91;
/** Men who must fall near one place after the end for the chase to be worth a visit. */
const HUNTED = 80;
/** Battle seconds before the end that belong to those who won. */
const TRIUMPH = 18;

/** Seconds of film from one view to another. */
export const flight = (a: Spot, b: Spot): number => clamp(path(a as Pose, b as Pose).length * PACE, HOP, LONG);

/** Battle seconds that pass on the way from one scene to the next. */
export const passage = (a: Pick<Scene, "spot" | "pace">, b: Pick<Scene, "spot" | "pace">, from: Spot = a.spot): number => flight(from, b.spot) * clamp((Math.min(a.pace, 4) + Math.min(b.pace, 4)) / 2, 1, 4);

/** What a great blow weighs, for which lesser news makes room. */
const GREAT = 0.93;
/** Whether news tells of the end of the battle. */
const closes = (n: Tiding): boolean => n.matter === "end" || n.matter === "evening";
/** News of two bodies who meet. */
const STRUGGLES: ReadonlySet<Tiding["matter"]> = new Set(["strike", "meet", "lines", "beasts"]);
/** Along the front of a unit, in shares of its width. */
const GRID = [-0.5, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5];
/** Whether two pieces of news are one and the same moment: the same men, or those they fight. */
export const together = (a: Tiding, b: Tiding, ticks: number): boolean => Math.abs(a.tick - b.tick) < ticks && [a.unit, a.foe].some((u) => u !== undefined && (u === b.unit || u === b.foe));

/**
 * The film of a battle. Its whole course is known beforehand, so the moments it turns on get their scenes first, the greatest before the
 * others, and what is left between them goes to the fights that are best worth seeing. News that finds no room is told only if the camera happens to see it.
 */
export function film(rec: Chronicle, look: Lookout, news: readonly Tiding[], leaders: ReadonlyMap<number, { man: number; mounted: boolean }>): Scene[] {
  const tps = rec.roster.ticks_per_second, last = rec.end / tps, over = news.find(closes), ends = over ? over.tick / tps : last;
  // the slower the battle, the faster it is shown from the air, but never from among the men
  const mean = last / Math.min(SHORTEST + SHOWN * last, LONGEST), AIR = clamp(mean, 1.7, 4), HIGH_UP = clamp(mean * 1.8, 3, 9);
  const cards = rec.roster.units, unit = (t: number, i: number): UnitMoment => look.unit(clamp(t, 0, last), i)!;
  const began = rec.fights.findIndex((row) => row.reduce((n, c) => n + c.blows, 0) > 5), fought = began < 0 ? last : began;

  /** Where two bodies are nearest to each other, and how much of both is worth holding. */
  const between = (i: number, k: number) => (t: number): Aim & { gap: number } => {
    const places = (u: UnitMoment): { x: number; y: number }[] => {
      const c = Math.cos(u.facing), s = Math.sin(u.facing);
      return GRID.flatMap((a) => [-0.5, 0, 0.5].map((b) => ({ x: u.x + c * a * u.width + s * b * u.depth, y: u.y - s * a * u.width + c * b * u.depth })));
    };
    const a = unit(t, i), b = unit(t, k), theirs = places(b);
    let gap = Infinity, sum = 0, x = 0, y = 0;
    const pairs = places(a).flatMap((p) => theirs.map((q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, gap: Math.hypot(p.x - q.x, p.y - q.y) })));
    for (const p of pairs) gap = Math.min(gap, p.gap);
    // all places that are about as near count, or the picture would jump along the line
    for (const p of pairs) { const w = Math.exp((gap - p.gap) / 15); (sum += w), (x += p.x * w), (y += p.y * w); }
    return { ...look.heart(t, x / sum, y / sum, 30), across: Math.max(gap * 1.2, Math.min(a.width, b.width, 100)), gap };
  };
  /** A body of men, as it goes. */
  const body = (i: number) => (t: number): Aim => {
    const u = unit(t, i);
    return { x: u.x, y: u.y, across: clamp(Math.max(u.width, u.depth) * 1.1, 60, 190) };
  };
  const facing = (i: number) => (t: number): number => unit(t, i).facing;
  const scene = (from: number, to: number, pace: number, spot: Spot, take: Scene["take"], told: Tiding[] = []): Scene => ({ from, to, pace, spot, take, news: told });
  /** From the air over something, from one battle second to another. */
  const air = (why: string, aim: (t: number) => Aim, along: ((t: number) => number) | undefined, from: number, to: number, told: Tiding[] = [], pair?: readonly [number, number]): Scene => {
    const { x, y, across } = aim((from + to) / 2);
    return scene(from, to, AIR, { x, y, distance: clamp(across, LOW, HIGH) }, (takes) => takes.above(why, aim, along, pair), told);
  };
  const near = (from: number, to: number, x: number, y: number, take: Scene["take"], told: Tiding[] = [], distance = 9): Scene => scene(from, to, NEAR, { x, y, distance }, take, told);
  /** The ground on which men break: they run, and whoever drove them stands there. */
  const wake = (i: number, at: number) => (t: number): Aim => {
    const { mounted } = rec.roster.kinds[cards[i].kind], was = unit(at, i), u = unit(Math.min(t, at + (mounted ? 25 : 10)), i), front = was.depth / 2, k = mounted ? 0.8 : 0.25;
    return { x: lerp(was.x + Math.sin(was.facing) * front, u.x, k), y: lerp(was.y + Math.cos(was.facing) * front, u.y, k), across: clamp(was.width, 90, 140) };
  };

  /** Down there until something has happened, and then up to see what it did. */
  const rise = (first: Scene, why: string, aim: (t: number) => Aim, along: (t: number) => number, length = DEED, pair?: readonly [number, number]): Scene[] => {
    const after = (from: number): Scene => air(why, aim, along, from, Math.min(from + length * AIR, last), [], pair), from = first.to + passage(first, after(first.to));
    return last - from < 2 * AIR ? [first] : [first, after(from)];
  };

  /** The ways to show a piece of news, the best first. */
  const ways = (n: Tiding): Scene[][] => {
    const at = n.tick / tps, { unit: i, foe } = n, pair = foe === undefined || foe < 0 || !STRUGGLES.has(n.matter) ? undefined : ([i, foe] as const), u = unit(at, i), { drives } = rec.roster.kinds[cards[i].kind], down = at - EVE * NEAR;
    const seen = (why: string, aim: (t: number) => Aim, along?: (t: number) => number, before = AWAITED, after = STRUCK): Scene => air(why, aim, along, Math.max(0, at - before * AIR), at + after * AIR, [n], pair);
    switch (n.matter) {
      case "fall": {
        const he = leaders.get(i);
        return [...(he ? [rise(near(down, at + AFTER * NEAR, u.x, u.y, (takes) => takes.him(he.man, he.mounted), [n]), "what it did", wake(i, at), facing(i))] : []), [seen("a fall", wake(i, at), facing(i), 2, 5)]];
      }
      case "evening": return [[seen("the last fight", body(i), facing(i))], [seen("the last fight", body(i), facing(i), 1, 4)]];
      case "break": case "end": {
        // right after another great moment it comes down only as they run
        const [brink, late] = [down, at - NEAR].map((from) => rise(near(from, from + (EVE + AFTER) * NEAR, u.x, u.y, (takes) => takes.brink(i, at), [n], 22), "what it did", wake(i, at), facing(i)));
        return [brink, late, [seen("men who run", wake(i, at), facing(i), 2, 5)], [air("men who run", wake(i, at), facing(i), at + 1, at + 5 * AIR, [n])]];
      }
      case "beasts": {
        const there = foe === undefined ? undefined : unit(at, foe), way = foe === undefined ? body(i) : between(i, foe), meet = (t: number): Aim => { const o = way(t); return { ...o, across: Math.max(o.across, 90) }; };
        return [rise(near(at - 6 * NEAR, at + 1.5 * NEAR, u.x, u.y, (takes) => takes.beside(i, there), [n], drives ? 20 : 12), "beasts", meet, facing(i), STRUCK, pair), [seen("beasts", meet, facing(i))], [seen("beasts", meet, facing(i), 1, 3)]];
      }
      case "ambush": return [rise(near(at - 2 * NEAR, at + 5 * NEAR, u.x, u.y, (takes) => takes.beside(i), [n]), "the ambush", body(i), facing(i), STRUCK), [seen("the ambush", body(i), facing(i), 1)]];
      case "ring": {
        const mine = look.foot(at, n.side), x = mine.reduce((sum, o) => sum + o.x, 0) / mine.length, y = mine.reduce((sum, o) => sum + o.y, 0) / mine.length;
        const across = Math.max(...mine.map((o) => 2 * Math.hypot(o.x - x, o.y - y))), ring = (from: number): Scene => scene(from, from + 8 * AIR, AIR, { x, y, distance: across * 1.2 }, (takes) => takes.ring(n.side), [n]);
        return [-2, 4, 12, 20].map((off) => [ring(at + off)]);
      }
      case "strike": case "meet": case "lines": {
        // until they are there the camera waits where they will meet
        const place = foe === undefined || foe < 0 ? body(i) : between(i, foe), meeting = (t: number): Aim => place(Math.max(t, at));
        if (foe === undefined || foe < 0) return [[seen("the blow", body(i), facing(i))]];
        // the greatest meeting is awaited down there, unless they have been at it for a while
        const fresh = !rec.events.some((e) => e.what === "contact" && e.unit === i && e.tick / tps < at - CLOSED);
        const awaited = n.matter === "lines" && at > CLOSING && fresh && between(i, foe)(at).gap < NEARBY ? [rise({ ...near(at - CLOSING, at + CLOSED, meeting(at).x, meeting(at).y, (takes) => takes.clash([i, foe], place, facing(foe)), [n], 40), pace: TENSE }, "the blow", place, facing(foe), STRUCK, pair)] : [];
        return [...awaited, [seen("the blow", meeting, facing(foe))], [seen("the blow", meeting, facing(foe), 1, 5)], [air("the blow", meeting, facing(foe), at + 5, at + 5 + 5 * AIR, [n], pair)], ...(n.matter === "lines" ? [15, 25, 35, 45] : []).map((off) => [air("the blow", meeting, facing(foe), at + off, at + off + STRUCK * AIR, [n], pair)])];
      }
      case "general": {
        const he = leaders.get(i), from = clamp(at, 7, Math.max(7, fought - 12));
        return [0, 4, 8, 14, 22, 32, 45].filter((off) => from + off < fought + 5).map((off) => {
          const o = unit(from + off, i);
          return [{ ...near(from + off, from + off + BROUGHT * NEAR, o.x, o.y, he ? (takes) => takes.him(he.man, he.mounted, he.mounted ? 7 : 4) : (takes) => takes.beside(i), [n], 17) }];
        });
      }
      case "act": return [0, 10].map((off) => [air("the act", body(i), facing(i), Math.max(0, at + off - 1), at + off + STRUCK * AIR, [n])]);
      default: return LATER.map((off) => [air("on their way", body(i), facing(i), Math.max(0, at + off - 1), at + off + STRUCK * AIR, [n])]);
    }
  };

  const whole = (from: number, to: number): Scene => {
    const row = look.row(from).filter((u) => !u.broken && u.standing >= 12), x = row.reduce((n, u) => n + u.x, 0) / (row.length || 1), y = row.reduce((n, u) => n + u.y, 0) / (row.length || 1);
    return scene(from, to, HIGH_UP, { x, y, distance: Math.max(300, ...row.map((u) => 1.4 * Math.hypot(u.x - x, u.y - y))) }, (takes) => takes.wide(to < fought + 5));
  };
  /** What the camera shows as it all begins: both armies as they stand. */
  const opening = { ...whole(0, 1), to: 0, pace: NEAR };
  const kept: Scene[] = [];
  /** Whether there is time to get there and on to what comes after. */
  const fits = (block: Scene[]): boolean => {
    const before = kept.filter((s) => s.from <= block[0].from).at(-1) ?? opening, after = kept.find((s) => s.from > block[0].from), first = block[0], end = block.at(-1)!;
    return end.to <= last && before.to + flight(before.spot, first.spot) * NEAR <= first.from && (!after || end.to + flight(end.spot, after.spot) * NEAR <= after.from);
  };
  const keep = (block: Scene[]): void => void (kept.push(...block), kept.sort((a, b) => a.from - b.from));
  /** What a film is made around: a general's fall is a greater thing to see than the end that it brings, and beasts charge for the first time only once. */
  const rank = (n: Tiding): number => (n.matter === "general" ? LED : n.weight) + (n.matter === "fall" && over && ends - n.tick / tps < 25 ? 0.1 : 0) + (n.matter === "beasts" ? 0.02 : 0);
  const greatest = [...news].sort((a, b) => rank(b) - rank(a) || a.tick - b.tick);
  // the generals' falls, the end, the first charge of beasts and the meeting of the lines come before everything, then the great blows, and then the rest. Within each of these every moment gets its scene before any of them gets the view from above of what it did
  const tier = (n: Tiding): number => (n.matter === "fall" || n.matter === "lines" || (n.matter === "beasts" && rank(n) >= GREAT) || closes(n) ? 0 : rank(n) >= GREAT ? 1 : 2);
  for (const k of [0, 1, 2]) {
    const rises: Scene[][] = [];
    for (const n of greatest) {
      // the same men are not filmed for two pieces of news at once: the second is told over the first one's picture
      if (tier(n) !== k || ((k || n.matter === "lines" || n.matter === "beasts") && kept.some((s) => s.news.some((o) => together(o, n, 8 * tps))))) continue;
      const way = ways(n).find((w) => fits(w.slice(0, 1)));
      if (way) keep(way.slice(0, 1)), rises.push(way.slice(1));
    }
    for (const rise of rises) if (rise.length && fits(rise)) keep(rise);
    // a commander's fall ends his army a moment later, and both are one story
    if (!k && over && !kept.some((s) => s.news.includes(over))) (kept.find((s) => s.to >= ends) ?? kept.at(-1))?.news.push(over);
  }

  /** What has been filmed, for the camera to look elsewhere, and the seconds of film since the whole field was seen. */
  const seen: { x: number; y: number; at: number }[] = kept.map((s) => ({ ...s.spot, at: s.from }));
  const worn = (x: number, y: number, at: number): number => seen.reduce((least, f) => Math.min(least, lerp(0.3, 1, clamp(Math.max(Math.abs(at - f.at) / 300, (Math.hypot(f.x - x, f.y - y) - 60) / 260)))), 1);
  let since = 0, count = 0, up = 0;
  /** The largest body of foot that has not been seen for a while and marches or stands. */
  const waiting = (at: number, moves: boolean, side?: number): number | undefined => {
    let best: number | undefined, most = 0;
    for (const u of look.row(at)) {
      const card = cards[u.unit], then = unit(at + 10, u.unit), gone = Math.hypot(then.x - u.x, then.y - u.y) > 6, { loose, mounted } = rec.roster.kinds[card.kind];
      if (u.broken || u.standing < 60 || loose || mounted || u.contact > 0 || then.contact > 0 || gone !== moves || (side !== undefined && card.side !== side)) continue;
      const score = Math.min(u.standing, 1500) * worn(u.x, u.y, at) * (0.7 + 0.6 * hash(u.unit * 7 + 3));
      if (score > most) (most = score), (best = u.unit);
    }
    return best;
  };
  /** Fills the time between two scenes, or none if there is too little. */
  const fill = (a: Scene | undefined, b: Scene | undefined): Scene[] => {
    const found: Scene[] = [], until = b?.from ?? last;
    let prev: Pick<Scene, "spot" | "pace"> = a ?? opening, t = a?.to ?? 0;
    up = a && a.spot.distance < LOW ? 0 : up + DEED;
    const put = (s: Scene, length: number): void => {
      found.push(s);
      seen.push({ ...s.spot, at: s.from });
      since += length;
      up = s.spot.distance < LOW ? 0 : up + length;
      (prev = s), (t = s.to);
    };
    /** Battle seconds left for a scene there after the way to it and before the way on. */
    const room = (spot: Spot, pace: number): [number, number] => [t + passage(prev, { spot, pace }), until - (b ? passage({ spot, pace }, b) : 0)];
    for (let tries = 0; tries < 200 && until - t > LEAST * NEAR; tries++) {
      count++;
      const quiet = t < fought - 4;
      const options: (() => boolean)[] = [];
      const add = (length: number, pace: number, make: (from: number, to: number) => Scene | undefined): void => void options.push(() => {
        const trial = make(t, Math.min(last, t + length * pace));
        if (!trial) return false;
        const [from, end] = room(trial.spot, pace), to = Math.min(from + length * pace, end);
        if (to - from < LEAST * pace) return false;
        const s = make(from, to);
        if (!s) return false;
        // by then the men may be elsewhere, with a longer way on from there
        s.to = Math.min(s.to, room(s.spot, pace)[1]);
        if (s.to - s.from < LEAST * pace) return false;
        put(s, length);
        return true;
      });
      if (quiet) {
        // both armies, those who lead them, and their men on the way
        if (!a && !found.length && until > 45) add(WIDE + 1, clamp((until - t) / 25, 0.9, HIGH_UP), whole);
        if (since > AGAIN || count % 5 === 0) add(WIDE, HIGH_UP * 1.3, whole);
        const marching = (from: number, to: number): Scene | undefined => { const i = waiting(from, true, count % 2); return i === undefined ? undefined : count % 3 ? air("on their way", body(i), facing(i), from, to) : near(from, to, unit(from, i).x, unit(from, i).y, (takes) => takes.beside(i)); };
        add(MARCHED, count % 3 ? AIR * 1.4 : NEAR * 1.6, marching);
        add(WAITS, NEAR * 1.6, (from, to) => { const i = waiting(from, false); return i === undefined ? undefined : near(from, to, unit(from, i).x, unit(from, i).y, (takes) => takes.faces(i)); });
        add(WIDE, HIGH_UP * 1.3, whole);
      } else {
        const here = prev.spot;
        // down to those who fight below, if they still will when it is there
        // down to them, but not from one near scene to the next
        const spare = until - t - (CLOSE + HOP) * NEAR;
        if (up >= ALOFT && here.distance >= LOW && here.distance < 260 && (spare < 4 * AIR ? !b || b.spot.distance >= LOW : spare > 9 * AIR)) {
          const hot = look.thickest(t + 3, 10, { x: here.x, y: here.y, reach: 80 }), later = hot && look.thickest(t + 3 + CLOSE * NEAR, 6, { x: hot.x, y: hot.y, reach: 40 });
          if (hot && hot.heat > THICK && later && later.heat > THICK / 2) add(CLOSE, NEAR, (from, to) => near(from, to, hot.x, hot.y, (takes) => takes.among(from + 1, hot.x, hot.y)));
        }
        if (since > AGAIN) add(WIDE, HIGH_UP, whole);
        add(FIGHT, AIR, (from, to) => {
          const e = rec.events.filter((o) => o.what === "broke" && o.tick / tps > from + 2 && o.tick / tps < to - 3 && (look.row(o.tick / tps - 1)[o.unit]?.standing ?? 0) >= 60).sort((p, q) => worn(q.x, q.y, from) - worn(p.x, p.y, from))[0];
          if (e && worn(e.x, e.y, from) > 0.5) return air("men who run", wake(e.unit, e.tick / tps), facing(e.unit), from, to);
          const hot = look.scene(from, 10, (x, y) => worn(x, y, from) * look.part(from, x, y) * (1 - 0.15 * clamp(Math.hypot(x - here.x, y - here.y) / 1500)));
          if (!hot || hot.heat < 8) return undefined;
          // whoever fights there goes on fighting, and the line they form is seen from its side
          const aim = (s: number): Aim => ({ ...look.heart(s, hot.x, hot.y, 60), across: 62 + 45 * hash(count) }), line = look.across(from, hot.x, hot.y);
          const { x, y, across } = aim(from + 2);
          return scene(from, to, AIR, { x, y, distance: across }, (takes) => takes.volley(from + 2, x, y) ?? takes.above("the fight", aim, () => line));
        });
        add(MARCHED, AIR * 1.3, (from, to) => { const i = waiting(from, true); return i === undefined ? undefined : air("on their way", body(i), facing(i), from, to); });
        add(WIDE, HIGH_UP * 1.5, whole);
      }
      const was = found.length;
      if (!options.some((o) => o())) break;
      if (found.length > was && found.at(-1)!.pace >= HIGH_UP) since = 0;
    }
    // nobody stays among a few men for long: if nothing else is left to see the camera rises above them
    const below = found.at(-1) ?? a;
    if (below && b && below.spot.distance < LOW && until - t > 12 * NEAR) {
      const { x, y } = below.spot, spot = { x, y, distance: 90 }, [from, to] = room(spot, AIR);
      if (to - from > 2 * NEAR) put(scene(from, to, AIR, spot, (takes) => takes.above("the fight", (s) => ({ ...look.heart(s, x, y, 60), across: 85 }), (s) => look.across(s, x, y))), to - from);
    }
    // whatever is left goes to the last of them, which runs the faster for it
    const end = found.at(-1);
    if (end && b && end.spot.distance >= LOW) {
      const film = (end.to - end.from) / end.pace;
      end.to = Math.max(end.to, until - passage(end, b));
      end.pace = clamp((end.to - end.from) / film, end.pace, end.pace * HASTENED);
    }
    return found;
  };

  /** Where the beaten are ridden down after the end: from the air, and then beside those who do it. */
  const hunt = (from: number, until: number): Scene[] | undefined => {
    /** Men of a unit who fall in the seconds around one. */
    const falls = (t: number, u: UnitMoment, span: number): number => Math.max(0, unit(t + span, u.unit).fallen - unit(t - 1, u.unit).fallen);
    const spots = look.row(from).filter((u) => cards[u.unit].side === over!.side), toll = (u: UnitMoment): number => spots.reduce((n, o) => n + falls(from, o, until - from) * Math.max(0, 1 - Math.hypot(o.x - u.x, o.y - u.y) / 160), 0);
    const most = spots.reduce<UnitMoment | undefined>((a, b) => (a && toll(a) >= toll(b) ? a : b), undefined);
    if (!most || toll(most) < HUNTED || until - from < DEED * AIR) return undefined;
    const aim = (t: number): Aim => {
      const u = unit(t, most.unit), who = look.row(t).filter((o) => cards[o.unit].side === over!.side && Math.hypot(o.x - u.x, o.y - u.y) < 160), n = who.reduce((sum, o) => sum + falls(t, o, 4), 0);
      return n < 1 ? { x: u.x, y: u.y, across: 110 } : { x: who.reduce((sum, o) => sum + o.x * falls(t, o, 4), 0) / n, y: who.reduce((sum, o) => sum + o.y * falls(t, o, 4), 0) / n, across: 110 };
    };
    const { x, y } = aim(until - CLOSE * NEAR), start = until - CLOSE * NEAR, chaser = rec.events.filter((e) => e.what === "pursuit" && e.tick / tps >= ends - 1).map((e) => unit(start, e.unit)).filter((u) => Math.hypot(u.x - x, u.y - y) < 250 && !u.broken).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    // however long it lasts, it is over in the time a viewer has for it
    const long = (to: number): Scene => ({ ...air("the chase", aim, facing(most.unit), from, to), pace: clamp((to - from) / (STRUCK + 2), AIR * 0.8, AIR * 2.5) });
    return chaser && start - from > (LEAST + HOP) * AIR ? [long(start - HOP * 2), near(start, until, chaser.x, chaser.y, (takes) => takes.beside(chaser.unit), [], 12)] : [long(until)];
  };
  const after = kept.at(-1);
  const scenes: Scene[] = [];
  for (let k = 0; k <= kept.length; k++) {
    if (k < kept.length || !over) scenes.push(...fill(kept[k - 1], kept[k]));
    if (k < kept.length) scenes.push(kept[k]);
  }
  if (over && after) {
    // once an army is beaten the winners go after it, and then they cheer; where nobody can, the whole field is seen
    const joy = Math.max(after.to + 4, last - TRIUMPH);
    const chases = hunt(after.to + 3 * AIR, joy);
    if (chases) scenes.push(...chases);
    else if (joy - after.to > (WIDE + 6) * AIR) scenes.push(whole(after.to + 4 * AIR, joy - 5));
    const here = unit(joy, over.unit), left = last - Math.max(joy, (scenes.at(-1)?.to ?? 0) + 3);
    if (left > 7) scenes.push(scene(last - left, last, NEAR, { x: here.x, y: here.y, distance: 13 }, (takes) => takes.triumph(joy, over.side) ?? takes.wide(false)));
  }
  return scenes;
}
