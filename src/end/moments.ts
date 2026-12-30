import type { Happening, Recording, Scenario, Side, Vec } from "../shared/types.ts";

/** How a blow landed. "near" is a battle in which nobody broke: the unit that came closest to it. */
export type Blow = "rear" | "flank" | "charge" | "volley" | "contact" | "near";

/** A blow that decided the battle, with everyone who broke because of it. Numbers are indexes in `scenario.units`. */
export interface Moment {
  blow: Blow;
  /** When the picture says most. */
  time: number;
  /** When the blow began to be struck. */
  began: number;
  at: Vec;
  strikers: number[];
  struck: number[];
  /** All who broke, the struck among them, and when the last of them did. */
  broken: number[];
  ended: number;
}

/** The further down, the more a blow explains when several landed on the same unit. */
const TELLS: Blow[] = ["contact", "volley", "charge", "flank", "rear"];
/** Blows this close together are one attack. */
const TOGETHER = { seconds: 15, metres: 220 };
/** A unit beaten only from the front broke because of its neighbour when that one broke this shortly before. */
const PANIC = { seconds: 12, metres: 220 };
/** A second moment has to explain at least this share of what the first one does. */
const SECOND = 0.35;

const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const add = (list: number[], n: number) => void (list.includes(n) || list.push(n));

/** The one or two moments that decided a battle, in the order they happened. */
export function moments(scenario: Scenario, recording: Recording): Moment[] {
  const { units } = scenario;
  const { happenings, outcome } = recording;
  const beaten = (side: Side) => outcome.winner === null || side !== outcome.winner;
  const men = (list: number[]) => list.reduce((n, u) => n + units[u].men, 0);

  const found: Moment[] = [];
  const fallen = new Map<number, { fall: Happening; moment: Moment }>();
  for (const fall of happenings.filter((h) => h.kind === "break" || h.kind === "destroyed").sort((a, b) => a.time - b.time)) {
    const { unit, time, at } = fall;
    if (fallen.has(unit) || !beaten(units[unit].side)) continue;
    const blow = worst(happenings, fall, (h) => units[h.unit].side !== units[unit].side);
    const neighbour = [...fallen.values()]
      .filter(({ fall: f }) => units[f.unit].side === units[unit].side && time - f.time <= PANIC.seconds && apart(f.at, at) <= PANIC.metres)
      .sort((a, b) => apart(a.fall.at, at) - apart(b.fall.at, at))[0];
    const swept = neighbour && (!blow || blow.kind === "contact" || blow.kind === "volley");
    if (!blow && !swept) continue;

    let moment = swept ? neighbour.moment : found.find((m) => m.blow === blow!.kind && units[m.struck[0]].side === units[unit].side && Math.abs(m.began - blow!.time) <= TOGETHER.seconds && apart(m.at, at) <= TOGETHER.metres);
    if (!moment) {
      const kind = blow!.kind as Blow;
      const sudden = kind === "rear" || kind === "flank" || kind === "charge";
      moment = { blow: kind, time: sudden ? blow!.time : time, began: blow!.time, at, strikers: [], struck: [], broken: [], ended: time };
      found.push(moment);
    }
    if (!swept) {
      add(moment.strikers, blow!.unit);
      add(moment.struck, unit);
      moment.began = Math.min(moment.began, blow!.time);
    }
    add(moment.broken, unit);
    moment.ended = time;
    fallen.set(unit, { fall, moment });
  }
  if (!found.length) return nearest(scenario, recording);

  const [first, ...rest] = found.sort((a, b) => men(b.broken) - men(a.broken) || a.time - b.time);
  const freed = rest.find((m) => m.ended < first.time && m.strikers.some((s) => first.strikers.includes(s)));
  const second = freed ?? rest.find((m) => men(m.broken) >= men(first.broken) * SECOND);
  return second ? [first, second].sort((a, b) => a.time - b.time) : [first];
}

/** The blow that best explains a fall: from the worst side, and among equals by the enemy the rules blame, then the first. */
function worst(happenings: Happening[], fall: Happening, enemy: (h: Happening) => boolean) {
  const weight = (h: Happening) => TELLS.indexOf(h.kind as Blow) + (h.unit === fall.foe ? 0.5 : 0);
  return happenings
    .filter((h) => h.foe === fall.unit && h.time <= fall.time && TELLS.includes(h.kind as Blow) && enemy(h))
    .sort((a, b) => weight(b) - weight(a) || a.time - b.time)[0];
}

/** Nobody broke, so the enemy who came closest to it shows where to press next time. */
function nearest({ units }: Scenario, { frames, step }: Recording): Moment[] {
  let best: Moment | null = null;
  let low = 1;
  frames.forEach((frame, f) =>
    frame.forEach((s, unit) => {
      if (units[unit].side === 0 || s.morale >= low || s.foe < 0) return;
      low = s.morale;
      best = { blow: "near", time: f * step, began: f * step, at: s.at, strikers: [s.foe], struck: [unit], broken: [], ended: f * step };
    }),
  );
  return best ? [best] : [];
}

/** A sentence in which numbers stand for the names of units, so that a screen can colour them. */
export type Words = (string | number)[];

export function tell(scenario: Scenario, moment: Moment): { what: Words; then: Words } {
  const { blow, strikers, struck, broken, began, ended } = moment;
  const names = (list: number[]): Words =>
    list.length === 1 ? [list[0]] : list.length === 2 ? [list[0], " and ", list[1]] : [list[0], ` and ${list.length - 1} other units`];
  const done: Record<Blow, [string, string]> = {
    rear: [" struck ", " from behind."],
    flank: [" struck ", " in the flank."],
    charge: [" charged ", " head on."],
    volley: [" shot down ", "."],
    contact: [" beat ", " face to face."],
    near: [" came close to breaking ", "."],
  };
  const what = [...names(strikers), done[blow][0], ...names(struck), done[blow][1]];
  if (!broken.length) return { what, then: [] };

  const side = scenario.units[broken[0]].side;
  const army = scenario.units.filter((u) => u.side === side).length;
  const seconds = Math.round(ended - began);
  const span = seconds < 90 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`;
  if (broken.length === 1) return { what, then: [broken[0], seconds < 2 ? " broke at once." : ` broke after ${span}.`] };
  const count = broken.length === army ? `All ${army}` : `${broken.length} of the ${army}`;
  return { what, then: [`${count} units of ${scenario.armies[side].name} broke within ${seconds < 2 ? "moments" : span}.`] };
}
