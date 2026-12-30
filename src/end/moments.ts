import { apart } from "../plan/geometry.ts";
import { KINDS, RULES } from "../rules/kinds.ts";
import { mounted as rides } from "../shared/formation.ts";
import { type Happening, heads, type Recording, type Scenario, type Side, type Unit, type UnitState, type Vec } from "../shared/types.ts";
import { called, whose } from "../shared/called.ts";
import { within } from "../ground/areas.ts";

/** How a blow landed. "trampled" is by beasts of either side that ran wild. "near" is a battle in which nobody broke: the unit that came closest to it. "unseen" is known only from the rules, which say who hurt the unit most. */
export type Cause = "rear" | "flank" | "charge" | "volley" | "contact" | "trampled" | "unseen" | "near";

/** Where the strikers came from, when that is half of what they did. */
type Out = "hiding" | "rampart";

/** A blow that decided the battle, with everyone who broke because of it. Numbers are indexes in `scenario.units`. */
export interface Moment {
  blow: Cause;
  out?: Out;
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
  /** Those of the struck side who had marched off the field as ordered. The rules don't count them, so they are not among the men who might have held. */
  absent: number[];
}

/** What a moment under each blow counts for when a unit's end is laid to one of its enemies. */
const WEIGHS: Record<Cause, number> = { rear: 5, flank: 3, charge: 1, contact: 1, volley: 0.4, trampled: 7, unseen: 0, near: 0 };
/** Beating those whose men don't count when an army gives up, or being beaten by them, decides less. Only elephants are more than their number. */
const LIGHT = 0.3;
const share = ({ kind }: Unit) => (KINDS[kind].counts || KINDS[kind].beast ? 1 : LIGHT);
/** Past this many seconds a blow counts for no more, so that a long fight in front does not hide a short one behind. */
const ENOUGH = 10;
/** Only its last seconds explain why a unit broke. What came before had not been enough. */
const LAST = 30;
/** An enemy who lets go for no longer than this is still in the same attack. */
const PAUSE = 5;
/** A unit that breaks this soon after a charge from the front was broken by the charge. */
const SHOCK = 12;
/** A charge still running this shortly before a unit broke is what broke it. */
const IMPACT = 2;
/** Blows this close together are one attack. Those from the side and from behind belong to the same one. */
const TOGETHER = { seconds: 45, metres: 220 };
/** The fight of the horse on a wing is told apart from what befalls the foot beside it. */
const mounted = (u: Unit) => rides(u.kind);
const around = (blow: Cause) => blow === "rear" || blow === "flank";
/** A unit beaten only from the front broke because of its neighbour when that one broke this shortly before. Skirmishers are too light to carry others with them. */
const PANIC = { seconds: 12, metres: 90 };
/** Nobody whose heart was above this came close to breaking. */
const SHAKEN = 0.5;
/** Whoever takes up arms this many metres from where he set out was not posted on that rampart. */
const CAME = 30;
/** A second moment has to explain at least this share of what the first one does. */
const SECOND = 0.35;
/** The share of an army's horse that foot must have broken for it to be told, and of what the first moment explains. */
const STOPPED = { horse: 0.4, first: 0.2 };

const add = (list: number[], n: number) => void (list.includes(n) || list.push(n));

/** The one or two moments that decided a battle, in the order they happened. */
export function moments(scenario: Scenario, recording: Recording): Moment[] {
  const { units } = scenario;
  const { happenings, outcome } = recording;
  const beaten = (side: Side) => outcome.winner === null || side !== outcome.winner;
  const men = (list: Unit[]) => list.reduce((n, u) => n + (KINDS[u.kind].counts ? u.men : 0), 0);
  const army = (side: Side) => men(units.filter((u) => u.side === side));
  /** Without its general an army gives up sooner, unless it has sworn to fight to the last. The unit he rode with counts for the men who then need not be broken. */
  const led = (u: number) => leads(scenario, u) && !(scenario.goal?.last && units[u].side === scenario.goal.holds);
  const weight = (list: number[]) => list.reduce((n, u) => n + units[u].men * share(units[u]) + (led(u) ? (RULES.armyBreaks - RULES.leaderless) * army(units[u].side) : 0), 0);

  const end = recording.frames[Math.round(outcome.time / recording.step)] ?? recording.frames.at(-1)!;
  const absent = (side: Side) => units.flatMap((u, i) => (u.side === side && end[i].doing === "gone" && end[i].because === "path" ? [i] : []));
  const found: Moment[] = [];
  /** When the newest blow of each moment began, so that a ring closing slowly is still one attack. */
  const latest = new Map<Moment, number>();
  /** How many of those struck in each moment were struck from behind. */
  const behind = new Map<Moment, number>();
  /** What each of the strikers in a moment broke, in units, skirmishers for less. */
  const credit = new Map<Moment, Map<number, number>>();
  const fallen = new Map<number, { fall: Happening; moment: Moment }>();
  for (const fall of happenings.filter((h) => (h.kind === "break" || h.kind === "destroyed") && h.time <= outcome.time).sort((a, b) => a.time - b.time)) {
    const { unit, time, at } = fall;
    if (fallen.has(unit) || !beaten(units[unit].side)) continue;
    const blow = cause(scenario, recording, fall);
    const neighbour = [...fallen.values()]
      .filter(({ fall: f }) => share(units[f.unit]) >= share(units[unit]) && units[f.unit].side === units[unit].side && time - f.time <= PANIC.seconds && apart(f.at, at) <= PANIC.metres)
      .sort((a, b) => apart(a.fall.at, at) - apart(b.fall.at, at))[0];
    // whoever fought the general's own men is named for his fall
    const swept = neighbour && (!blow || blow.blow === "unseen" || (!leads(scenario, unit) && (blow.blow === "contact" || blow.blow === "volley")));
    if (!blow && !swept) continue;

    let moment = swept ? neighbour.moment : found.find((m) => (m.blow === blow!.blow || (around(m.blow) && around(blow!.blow))) && units[m.struck[0]].side === units[unit].side && mounted(units[m.struck[0]]) === mounted(units[unit]) && Math.abs(latest.get(m)! - blow!.began) <= TOGETHER.seconds && apart(m.at, at) <= TOGETHER.metres);
    if (!moment) {
      const kind = blow!.blow;
      const sudden = kind === "rear" || kind === "flank" || kind === "charge" || kind === "trampled";
      moment = { blow: kind, time: sudden ? blow!.began : time, began: blow!.began, at, strikers: [], struck: [], broken: [], ended: time, absent: absent(units[unit].side) };
      found.push(moment);
    }
    if (!swept) {
      add(moment.strikers, blow!.striker);
      add(moment.struck, unit);
      const theirs = credit.get(moment) ?? new Map<number, number>();
      credit.set(moment, theirs.set(blow!.striker, (theirs.get(blow!.striker) ?? 0) + share(units[unit])));
      moment.began = Math.min(moment.began, blow!.began);
      latest.set(moment, Math.max(latest.get(moment) ?? 0, blow!.began));
      if (blow!.blow === "rear") behind.set(moment, (behind.get(moment) ?? 0) + 1);
      if (around(moment.blow)) moment.blow = (behind.get(moment) ?? 0) * 2 >= moment.struck.length ? "rear" : "flank";
    }
    add(moment.broken, unit);
    moment.ended = time;
    fallen.set(unit, { fall, moment });
  }
  if (!found.length) return happenings.some((h) => h.kind === "break" && h.time <= outcome.time && beaten(units[h.unit].side)) ? [] : nearest(scenario, recording);

  for (const m of found) {
    m.struck.sort((a, b) => share(units[b]) - share(units[a]));
    m.strikers.sort((a, b) => credit.get(m)!.get(b)! - credit.get(m)!.get(a)!);
    if (around(m.blow) || m.blow === "volley" || m.blow === "contact") pose(m, recording);
    m.out = outOf(scenario, recording, m);
  }
  const [first, ...rest] = found.sort((a, b) => weight(b.broken) - weight(a.broken) || a.time - b.time);
  const lead = (list: number[]) => nameOf(scenario, list[0]);
  const others = rest.filter((m) => lead(m.strikers) !== lead(first.strikers) || lead(m.struck) !== lead(first.struck));
  // the army gave up only because he fell, so whoever broke his unit is always told
  const lost = happenings.filter((h) => h.kind === "break" && h.time <= outcome.time).map((h) => units[h.unit]);
  const heart = others.find((m) => m.broken.some(led) && men(lost.filter((u) => u.side === units[m.struck[0]].side)) < RULES.armyBreaks * army(units[m.struck[0]].side));
  const freed = others.find((m) => m.ended < first.time && m.struck.some((u) => share(units[u]) === 1) && m.strikers.some((s) => first.strikers.includes(s)));
  // an ambush is the plan of whoever laid it, so its first blow is told although it fell on few
  const sprung = others.find((m) => m.out === "hiding" && m.ended < first.ended && m.struck.some((u) => share(units[u]) === 1));
  // horse seldom loses to foot, so when most of a strong body of horse does, that is what the foot was put there for
  const horse = (list: number[]) => men(list.map((u) => units[u]).filter(mounted));
  const stopped = others.find((m) => {
    const all = horse(units.flatMap((u, i) => (u.side === units[m.struck[0]].side ? [i] : [])));
    return weight(m.broken) >= weight(first.broken) * STOPPED.first && all > 0 && horse(m.broken) >= all * STOPPED.horse && m.strikers.every((s) => !mounted(units[s]) && !KINDS[units[s].kind].beast);
  });
  const second = heart ?? stopped ?? freed ?? (first.out === "hiding" ? undefined : sprung) ?? others.find((m) => weight(m.broken) >= weight(first.broken) * SECOND);
  return second ? [first, second].sort((a, b) => a.time - b.time) : [first];
}

/** Whether all who struck came straight out of hiding, or over a rampart that they had not been posted on. */
function outOf({ ground }: Scenario, { frames, step }: Recording, { strikers, struck, began, ended, blow }: Moment): Out | undefined {
  if (blow === "volley" || blow === "trampled" || blow === "unseen") return undefined;
  const [first, last] = [Math.round(began / step), Math.round(ended / step)];
  const hid = (s: number) => {
    const seen = frames.findLastIndex((f, i) => i <= first && !!f[s].hidden);
    return seen >= 0 && frames.slice(seen, first).every((f) => f[s].doing !== "fight" || struck.includes(f[s].foe));
  };
  if (strikers.every(hid)) return "hiding";
  const ramparts = ground.areas.filter((a) => a.kind === "rampart").map((a) => a.outline.map((p): [number, number] => [p.x, p.y]));
  const climbed = (s: number) => frames.slice(Math.max(0, first - Math.round(LAST / step)), last + 1).some((f) => apart(f[s].at, frames[0][s].at) > CAME && ramparts.some((edge) => within(edge, [f[s].at.x, f[s].at.y])));
  return ramparts.length && strikers.every(climbed) ? "rampart" : undefined;
}

/** Stops an attack where the most of its strikers are at work, and names first the one there who broke the most, and whom he is at. A blow from the side or behind is shown as it falls, and a fight or a shower of arrows as late as it lasts. */
function pose(m: Moment, { frames, step }: Recording) {
  const work = m.blow === "volley" ? "shoot" : "fight";
  const at = (f: number) => m.strikers.filter((s) => frames[f][s].doing === work && m.struck.includes(frames[f][s].foe));
  let best = Math.round(m.began / step);
  for (let f = best; f < frames.length && f * step <= m.ended; f++) if (at(f).length > at(best).length || (!around(m.blow) && at(f).length === at(best).length)) best = f;
  const working = at(best);
  const hits = (unit: number) => working.filter((s) => frames[best][s].foe === unit).length;
  m.time = best * step;
  m.strikers.sort((a, b) => Number(working.includes(b)) - Number(working.includes(a)));
  const lead = working.includes(m.strikers[0]) ? frames[best][m.strikers[0]].foe : -1;
  m.struck.sort((a, b) => Number(b === lead) - Number(a === lead) || hits(b) - hits(a));
}

/**
 * The enemy who did most to break a unit in its last seconds, from which side, and since when. Going for a unit is not yet
 * hurting it. Where nobody is seen to strike, the word of the rules on who hurt it most stands.
 */
function cause({ units }: Scenario, { frames, step, happenings }: Recording, { unit, time, foe }: Pick<Happening, "unit" | "time" | "foe">) {
  const end = Math.min(frames.length - 1, Math.round(time / step));
  const from = Math.max(0, end - Math.round(LAST / step));
  const blow = (striker: number, f: number): Cause | null => {
    const s = frames[f][striker];
    if (KINDS[units[striker].kind].beast && s.doing === "rout") return striker !== unit && upon(frames[f][unit], s) ? "trampled" : null;
    if (units[striker].side === units[unit].side) return null;
    // whoever a unit fights with hurts it, also when he has turned to someone else
    const body = frames[f][unit];
    if (s.foe !== unit) return body.foe === striker && body.doing !== "march" && body.hit && s.doing !== "rout" && touching(body, s) ? sideOf(body, s.at) : null;
    if (s.doing === "shoot") return "volley";
    if (s.doing === "fight") return sideOf(frames[f][unit], s.at);
    // riders who shoot over their shoulders, foot who give ground blow by blow, and a charge that broke its enemy as it struck
    if (s.doing === "fallBack") return striker !== foe ? null : touching(body, s) ? body.hit && sideOf(body, s.at) : KINDS[units[striker].kind].missile ? "volley" : "contact";
    if (s.doing !== "charge" || (end - f) * step > IMPACT) return null;
    const from = sideOf(frames[f][unit], s.at);
    return from === "contact" ? "charge" : from;
  };
  let best: { striker: number; blow: Cause; score: number; last: number } | null = null;
  units.forEach((u, striker) => {
    const sum = new Map<Cause, { seconds: number; last: number }>();
    for (let f = from; f <= end; f++) {
      const kind = blow(striker, f);
      if (kind) sum.set(kind, { seconds: Math.min(ENOUGH, (sum.get(kind)?.seconds ?? 0) + step), last: f });
    }
    for (const [kind, { seconds, last }] of sum) {
      const weighed = seconds * WEIGHS[kind] * share(u);
      if (!best || weighed > best.score) best = { striker, blow: kind, score: weighed, last };
    }
  });
  if (!best) {
    // an enemy who has himself run since is not who won the fight, though the rules remember him
    if (foe < 0 || ["rout", "gone"].includes(frames[end][foe].doing)) return null;
    // a charge can break a unit between two frames, and then only the news tells of it
    const news = happenings.filter((h) => h.unit === foe && h.foe === unit && h.time <= time && time - h.time <= PAUSE);
    const kind = (["rear", "flank", "charge", "contact", "volley"] as const).find((k) => news.some((h) => h.kind === k));
    return { striker: foe, blow: kind ?? (KINDS[units[foe].kind].missile && !touching(frames[end][unit], frames[end][foe]) ? ("volley" as const) : ("unseen" as const)), began: kind ? news.find((h) => h.kind === kind)!.time : time };
  }
  const { striker, blow: kind, last } = best as { striker: number; blow: Cause; last: number };
  let first = last;
  for (let f = last; f >= 0 && (first - f) * step <= PAUSE; f--) if (blow(striker, f) === kind) first = f;
  const began = first * step;
  const charged = kind === "contact" && time - began <= SHOCK && happenings.some((h) => h.kind === "charge" && h.unit === striker && h.foe === unit && Math.abs(h.time - began) <= PAUSE);
  return { striker, blow: charged ? ("charge" as const) : kind, began };
}

/** Whether the middle of one body, with half its breadth, lies on another. */
const upon = (body: UnitState, { at, width, depth }: UnitState) => {
  const [x, y, fx, fy, half] = [at.x - body.at.x, at.y - body.at.y, Math.cos(body.facing), Math.sin(body.facing), (width + depth) / 4];
  return Math.abs(x * fx + y * fy) < body.depth / 2 + half && Math.abs(y * fx - x * fy) < body.width / 2 + half;
};
const touching = (a: UnitState, b: UnitState) => apart(a.at, b.at) < (Math.max(a.width, a.depth) + Math.max(b.width, b.depth)) / 2;

/** Which side of a body a place lies on, but never a worse one than the rules say it is being hit on. The end of a long line in front of it lies beside it and strikes its front. */
function sideOf(body: UnitState, p: Vec): "contact" | "flank" | "rear" {
  if (body.hit === "front") return "contact";
  const [x, y] = [p.x - body.at.x, p.y - body.at.y];
  const [fx, fy] = [Math.cos(body.facing), Math.sin(body.facing)];
  const ahead = x * fx + y * fy;
  const beside = Math.abs(y * fx - x * fy);
  if (beside - body.width / 2 > Math.abs(ahead) - body.depth / 2) return "flank";
  return ahead > 0 ? "contact" : body.hit === "flank" ? "flank" : "rear";
}

/** Nobody broke, so the enemy who came closest to it shows where to press next time. */
function nearest(scenario: Scenario, recording: Recording): Moment[] {
  const { frames, step, happenings, outcome } = recording;
  let [unit, at, low] = [-1, 0, SHAKEN];
  frames.slice(0, Math.round(outcome.time / step) + 1).forEach((frame, f) =>
    frame.forEach((s, u) => {
      if (scenario.units[u].side === 1 && s.morale < low) [unit, at, low] = [u, f, s.morale];
    }),
  );
  if (unit < 0) return [];
  const time = at * step;
  const foe = happenings.findLast((h) => h.kind === "waver" && h.unit === unit && h.time <= time)?.foe ?? -1;
  const by = cause(scenario, recording, { unit, time, foe });
  return [{ blow: "near", time, began: time, at: frames[at][unit].at, strikers: by ? [by.striker] : [], struck: [unit], broken: [], ended: time, absent: [] }];
}

/** A sentence in which numbers stand for units, named by the wing or line they belong to, so that a screen can colour them. */
export type Words = (string | number)[];

/** What a unit goes by in a sentence. The plan and the battle speak of wings, so the ending does too. */
export const nameOf = ({ units, groups }: Scenario, unit: number) => called(groups?.[units[unit].group ?? ""]?.name ?? units[unit].name);

/** Whether the general of its army rides with a unit. */
const leads = ({ units, groups, armies }: Scenario, unit: number) => Object.values(groups ?? {}).some(({ leader }) => leader?.with === units[unit].id && leader.name === armies[units[unit].side].general);

export function tell(scenario: Scenario, moment: Moment): { what: Words; then: Words } {
  const { blow, out, strikers, struck, broken, began, ended, absent } = moment;
  const names = (list: number[]): Words => {
    const [first, ...more] = list.filter((u, i) => list.findIndex((o) => nameOf(scenario, o) === nameOf(scenario, u)) === i);
    if (!more.length) return [first];
    return more.length > 2 ? [first, ", ", more[0], " and others"] : [first, ...more.slice(0, -1).flatMap((u) => [", ", u]), " and ", more[more.length - 1]];
  };
  const done: Record<Cause, [string, string]> = {
    rear: [" struck ", " from behind."],
    flank: [" struck ", " in the flank."],
    charge: [" charged ", " head on."],
    volley: [" shot down ", "."],
    contact: [" beat ", " face to face."],
    trampled: [" ran wild and trampled ", "."],
    unseen: [" broke ", "."],
    near: [" came close to breaking ", "."],
  };
  if (!strikers.length) return { what: [...names(struck), " came close to breaking."], then: [] };
  const wings = new Set(struck.map((u) => nameOf(scenario, u))).size, beaten = scenario.armies[scenario.units[struck[0]].side].name;
  const them: Words = wings < 3 ? names(struck) : around(blow) ? [`${whose(beaten)} army`] : [struck[0], " and others"];
  const came = out ? { hiding: " came out of hiding and", rampart: " climbed the rampart and" }[out] : "";
  const what = [...names(strikers), came + done[blow][0], ...them, done[blow][1]];
  if (!broken.length || (blow === "unseen" && broken.length === 1 && !leads(scenario, broken[0]))) return { what, then: [] };

  const general = broken.some((u) => leads(scenario, u)) ? ` ${scenario.armies[scenario.units[broken[0]].side].general} fell with them.` : "";
  const seconds = Math.round(ended - began), span = seconds < 90 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`;
  // a unit worn down in a long fight breaks at its end, however late the one who beat it joined in
  const after = (word: string) => (blow === "contact" && seconds < 10 ? "" : seconds < 2 ? " at once" : ` ${word} ${span}`);
  const men = broken.reduce((n, u) => n + heads(scenario, scenario.units[u]), 0);
  if (names(broken).length === 1) {
    const { side, group } = scenario.units[broken[0]], whole = scenario.units.filter((u) => u.side === side && u.group === group).length;
    const many: Words = group && broken.length < whole ? [`About ${round(men).toLocaleString("en")} of `] : [];
    return { what, then: [...many, broken[0], ` broke${after("after")}.${general}`] };
  }

  const side = scenario.units[broken[0]].side, army = scenario.armies[side];
  const all = army.strength - absent.reduce((n, u) => n + heads(scenario, scenario.units[u]), 0);
  const count = broken.length === scenario.units.filter((u) => u.side === side).length - absent.length ? "All" : `About ${round(men).toLocaleString("en")}`;
  return { what, then: [`${count} of ${whose(army.name)} ${round(all).toLocaleString("en")} men broke${after("within")}.${general}`] };
}

/** Men in numbers a reader takes in at a glance. */
export const round = (men: number) => (men < 1000 ? Math.round(men / 10) * 10 : Math.round(men / 100) * 100);
