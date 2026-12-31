import { called, capital, whose } from "../shared/called.ts";
import { wentHome } from "../shared/moment.ts";
import { KINDS } from "../rules/kinds.ts";
import type { Cause, Outcome, Recording, Scenario } from "../shared/types.ts";
import type { Chronicle, Division } from "./chronicle.ts";
import type { UnitMoment } from "./footage.ts";

/**
 * What a piece of news is about, since that says how it is filmed: a general brought in, an army on its way, men on a long way round or off the
 * field, men doing something by themselves, two bodies that meet, one that strikes another from the side or from behind, the main lines, beasts
 * and chariots, men who rise from hiding, an army with the enemy all round it, a wing that breaks, a general's fall, and the end: an army that breaks, or evening, or men who got past.
 */
export type Matter = "general" | "march" | "ride" | "act" | "meet" | "strike" | "lines" | "beasts" | "ambush" | "ring" | "break" | "fall" | "end" | "evening";
/** A moment the battle turns on, and the line in which the viewer is told of it. */
export interface Tiding {
  tick: number;
  matter: Matter;
  /** The unit it is about, and whom that fights. */
  unit: number;
  foe?: number;
  side: number;
  /** How much it matters, 0 to 1. */
  weight: number;
  title: string;
  /** The general it is about. */
  who?: string;
}

/** Weights, on the camera's own scale: a leader struck down, whoever reaches a general, a general struck down, a wing that has run, a blow to a side or a back, the great lines, beasts that charge and hidden men who rise, an army surrounded, and the end. */
const FALL = 0.85, REACHES = 0.955, FELL = 0.97, RUN = 0.85, SIDE = 0.9, BACK = 0.93, LINES = 0.92, BEASTS = 0.94, TRAP = 0.95, END = 1;
/** Seconds after which each general is named. */
const PRESENTED = [6, 14];
/** The lines have met once each side fights with this share of the smaller army's foot. */
const MET = 0.2;
/** Why a unit fights when it has gone to strike whom it strikes. Men who only answer whoever came to them make no news of it. */
const SOUGHT: readonly Cause[] = ["path", "target", "strikes", "next"];
/** How far round a unit a blow must come from to come from behind: the cosine of the angle to where its army first faced. */
const ROUND = -0.6;
/** Metres and seconds within which one blow to a side or a back is told, and not the answer to it. */
const NEAR = 300, SOON = 40;
/** Seconds for which a line of news is read. */
const SAID = 10;
/** Guessed: the share of an army's foot without which a place is not the heart of the battle. */
const PART = 0.25;
/** Seconds after the first foot have met within which the lines must follow, to be told as one meeting. */
const TOGETHER = 45;
/** Seconds after two units of foot have met within which the meeting of the lines is told as theirs. */
const LATELY = 25;
/** Seconds before the first foot meet by which arrows must fly to have opened the battle. */
const OPENS = 60;
/** Seconds after they have met from which foot that strikes its first blow is news of its own. */
const LATE = 90;
/** Metres from where they drew up within which men have not come to anybody. */
const POSTED = 20;
/** Seconds after the first foot have met before which it is no news that a general fights. */
const REACHED = 30;
/** Seconds without news before and after which lesser things are told too. */
const QUIET = 30;
/** Seconds before the first foot meet from which it is told that an army is on its way. */
const APPROACH = 180;
/** Seconds before an army breaks in which its wings that run are not told one by one. */
const LAST = 15;
/** How long a march round an army is: as a share of the way between the armies, and of the straight way to where it ends. */
const ROUNDABOUT = [1.2, 1.25];
/** Share of an army's foot, by men, who have the enemy all round them, for it to be surrounded. */
const RINGED = 0.6;
/** The widest way out between two enemies, in radians, that still leaves men with the enemy all round them. */
const WAY_OUT = 1.75;
/** Metres of the rules within which an enemy who doesn't shoot leaves no way out. */
const CLOSE = 45;

/** What a viewer is told of a battle, in order. */
export function tidings({ armies, units, groups = {}, scale }: Scenario, course: Recording, rec: Chronicle): Tiding[] {
  const { divisions, ticks_per_second: tps } = rec.roster, cards = rec.roster.units, K = rec.end / tps / ((course.frames.length - 1) * course.step), told = new Set<string>(), engaged = new Set<number>(), found: Tiding[] = [], lesser: Tiding[] = [];
  const once = (key: string): boolean => !told.has(key) && !!told.add(key);
  const spot = (second: number, of: (u: UnitMoment) => boolean): { x: number; y: number } => {
    const row = rec.units[Math.min(rec.units.length - 1, Math.floor(second))].filter(of), n = row.reduce((sum, u) => sum + u.standing + u.running, 0) || 1;
    return { x: row.reduce((sum, u) => sum + u.x * (u.standing + u.running), 0) / n, y: row.reduce((sum, u) => sum + u.y * (u.standing + u.running), 0) / n };
  };
  /** Units of foot at grips with other foot, or with beasts. */
  const gripped = (second: number): number[] => course.frames[Math.min(course.frames.length - 1, Math.round(second / K / course.step))].flatMap((u, i) => (rec.units[second][i].contact > 0 && foot(i) && (u.foe < 0 || !rides(u.foe)) ? [i] : []));
  /** The greatest fight of the foot: between two that are far apart there is nobody. Of several with at least a share of its men it is the one nearest to the middle of all the foot, where the picture is. */
  const thickest = (second: number, share = 1): { x: number; y: number } => {
    const units = gripped(second).map((i) => rec.units[second][i]), near = (a: UnitMoment): UnitMoment[] => units.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 2 * NEAR), men = (a: UnitMoment): number => near(a).reduce((n, b) => n + b.standing, 0);
    const most = Math.max(...units.map(men)), here = spot(second, (u) => foot(u.unit)), away = (a: UnitMoment): number => Math.hypot(a.x - here.x, a.y - here.y);
    const among = near(units.filter((a) => men(a) >= share * most).reduce((a, b) => (away(b) < away(a) ? b : a)));
    return spot(second, (u) => among.some((o) => o.unit === u.unit));
  };
  /** Whether the first foot to meet are at the heart of the battle, with a good part of both armies' foot around them, and not at some ford apart from it. */
  const leads = (second: number): boolean => {
    const heart = thickest(second), here = spot(second, (u) => u.unit === first!.unit), row = rec.units[second].filter((u) => foot(u.unit));
    const men = (side: number, reach: number): number => row.reduce((n, u) => n + (cards[u.unit].side === side && Math.hypot(u.x - here.x, u.y - here.y) < reach ? u.standing : 0), 0);
    return Math.hypot(heart.x - here.x, heart.y - here.y) < 2 * NEAR && [0, 1].every((side) => men(side, 4 * NEAR) > men(side, Infinity) * PART);
  };
  /** A wing as a viewer is told of it: with its own people's name, or else with that of its army, so that nobody has to guess whose "left legions" they are. */
  const named = ({ name, side }: Division): string => {
    const it = called(name);
    return /[A-Z]/.test(it) || !/^the (?!king)/.test(it) ? it : `${whose(armies[side].name)} ${it.slice(4)}`;
  };
  const news = (second: number, matter: Matter, [unit, foe]: [number, number?], weight: number, title: string, who?: string): Tiding => ({ tick: Math.round(second * tps), matter, unit, foe, side: cards[unit].side, weight, title: capital(title), who });
  const add = (...of: Parameters<typeof news>): void => void found.push(news(...of));
  const foot = (unit: number): boolean => !rec.roster.kinds[cards[unit].kind].mounted && !rec.roster.kinds[cards[unit].kind].loose;
  /** Whether a unit went to strike whom it strikes at a second of the rules. */
  const sought = (unit: number, time: number): boolean => [0, 1].some((k) => SOUGHT.includes(course.frames[Math.min(course.frames.length - 1, Math.floor(time / course.step) + k)][unit].because));
  const [mine, theirs] = [0, 1].map((side) => spot(0, (u) => cards[u.unit].side === side)), apart = Math.hypot(theirs.x - mine.x, theirs.y - mine.y) || 1;
  /** Whether one unit comes at another from the side away from where the other's enemies drew up. */
  const behind = (second: number, one: number, him: number): boolean => {
    const [a, b] = [one, him].map((i) => spot(second, (u) => u.unit === i)), way = (cards[him].side === 0 ? 1 : -1) / apart;
    return ((a.x - b.x) * (theirs.x - mine.x) + (a.y - b.y) * (theirs.y - mine.y)) * way < ROUND * Math.hypot(a.x - b.x, a.y - b.y);
  };
  /** Whether the enemy stands all round most of an army's foot, near it, so that there is no way out. */
  const surrounded = (second: number, side: number): boolean => {
    const up = rec.units[second].filter((u) => !u.broken && u.standing > 0), mine = up.filter((u) => cards[u.unit].side === side && foot(u.unit));
    const near = up.filter((u) => cards[u.unit].side !== side && KINDS[units[u.unit].kind].counts && mine.some((m) => Math.hypot(m.x - u.x, m.y - u.y) < scale * Math.max(CLOSE, KINDS[units[u.unit].kind].missile?.range ?? 0) + (m.width + u.width) / 4));
    const ringed = mine.filter((m) => {
      const ways = near.flatMap((u) => [-0.5, -0.25, 0, 0.25, 0.5].map((k) => Math.atan2(u.x + Math.cos(u.facing) * u.width * k - m.x, u.y - Math.sin(u.facing) * u.width * k - m.y))).toSorted((a, b) => a - b);
      return ways.length > 0 && ways.every((way, i) => (ways[i + 1] ?? ways[0] + 2 * Math.PI) - way < WAY_OUT);
    });
    const men = (of: UnitMoment[]): number => of.reduce((n, u) => n + u.standing, 0);
    return men(ringed) > men(mine) * RINGED;
  };
  const least = Math.min(...[0, 1].map((side) => cards.reduce((n, u, i) => n + (u.side === side && foot(i) ? u.count : 0), 0)));

  const over = course.outcome.winner === null ? Infinity : course.outcome.time * K;
  /** The unit each general rides with, and his name. */
  const generals = new Map(armies.flatMap(({ general }) => Object.values(groups).flatMap(({ leader }) => (leader?.name === general ? [[units.findIndex((u) => u.id === leader.with), general] as const] : []))));
  armies.forEach(({ general, name }, side) => {
    const his = [...generals].find(([, who]) => who === general)?.[0] ?? cards.findIndex((u) => u.side === side);
    add(PRESENTED[side], "general", [his], 0.8, name === general ? `This is ${armyOf(name)}` : `${general} leads ${armyOf(name)}`, general);
  });
  let struck = { s: -Infinity, x: 0, y: 0 };
  const first = course.happenings.find((h) => h.kind === "contact" && h.foe >= 0 && foot(h.unit) && foot(h.foe)), began = first ? first.time * K : Infinity;
  const met = course.happenings.find((h) => h.kind === "contact")!;
  // men who lay hidden rise all at once, and that is what the battle was planned for: a whole army is told of as it rises, and a single body once it strikes
  for (const side of [0, 1]) {
    const hid = units.flatMap((u, i) => (u.side === side && u.ambush ? [i] : [])), row = course.frames.findIndex((f, k) => k > 0 && hid.some((i) => course.frames[k - 1][i].because === "lurks" && f[i].because !== "lurks"));
    if (row < 0) continue;
    const enemies = course.frames[row].filter((_, i) => cards[i].side !== side), gap = (i: number): number => Math.min(...enemies.map((e) => Math.hypot(e.at.x - course.frames[row][i].at.x, e.at.y - course.frames[row][i].at.y)));
    const s = row * course.step * K, unit = hid.reduce((a, b) => (gap(b) < gap(a) ? b : a)), about = cards[unit].division, d = divisions[about];
    if (hid.some((i) => cards[i].division !== about)) add(s, "ambush", [unit], BEASTS, `${armyOf(armies[side].name)} springs the ambush`);
    else {
      const blow = course.happenings.find((h) => h.kind === "contact" && h.foe >= 0 && h.time >= row * course.step && [h.unit, h.foe].some((u) => hid.includes(u))), one = blow && (hid.includes(blow.unit) ? blow.unit : blow.foe), foe = blow && (one === blow.unit ? blow.foe : blow.unit);
      if (blow && once(`meet ${[about, cards[foe!].division].sort().join()}`)) add(blow.time * K, "strike", [one!, foe!], TRAP, `${named(d)} ${verb(d.name, "strike")} ${named(divisions[cards[foe!].division])}`);
    }
  }
  for (const h of course.happenings) {
    const s = h.time * K, me = cards[h.unit], foe = cards[h.foe], own = divisions[me.division], other = foe && divisions[foe.division], at = spot(s, (u) => u.unit === h.unit);
    if (h.kind === "contact" && other && ((foot(h.unit) && foot(h.foe)) || (rides(h.unit) && rides(h.foe)))) {
      // told once for every two wings, by the one that has a leader with a name
      const [first, second] = !own.leader && other.leader ? [other, own] : [own, other];
      if (once(`meet ${[me.division, foe.division].sort().join()}`) && !foot(h.unit)) add(s, "meet", first === own ? [h.unit, h.foe] : [h.foe, h.unit], s < began ? SIDE : 0.82, `${named(first)} ${verb(first.name, "meet")} ${named(second)}`);
    }
    // foot that turns on the enemy's horse, with most of its body or only a part
    const stops = h.kind === "contact" && other && (foot(h.unit) && rides(h.foe) ? { i: h.unit, own, other } : foot(h.foe) && rides(h.unit) ? { i: h.foe, own: other, other: own } : undefined);
    if (stops) {
      const { i, own, other } = stops, { division } = cards[i], foe = i === h.unit ? h.foe : h.unit;
      // men who were kept for it while others fought are what the battle was planned for, even if they only stand and wait
      const lay = !loose(i) && s > met.time * K + SOON && !course.happenings.some((o) => o.kind === "contact" && o.time < h.time && [o.unit, o.foe].some((u) => cards[u]?.division === division));
      if ((lay || (i === h.unit && sought(i, h.time))) && once(`stop ${division} ${divisions.indexOf(other)}`)) {
        const soon = course.frames[Math.min(course.frames.length - 1, Math.round((s + SOON) / K / course.step))], turned = soon.slice(own.first, own.first + own.units).filter((u) => u.foe >= other.first && u.foe < other.first + other.units).length;
        const words = `${named(own)} ${verb(own.name, "meet")} ${named(other)}`;
        if (turned > own.units / 2) add(s, "meet", [i, foe], lay ? TRAP : SIDE, words);
        else lesser.push(news(s, "meet", [i, foe], 0.8, words));
      }
    }
    // long before the lines meet, those who throw and shoot have begun
    if (h.kind === "volley" && began > s + OPENS && !course.happenings.some((o) => o.kind === "contact" && o.time < h.time) && once("opened")) {
      const at = Math.max(s, PRESENTED[1] + 6);
      add(at, "act", [h.unit, h.foe], 0.8, `${named(own)} ${verb(own.name, "open")} the battle`);
    }
    // whoever has fought his way to the enemy's general has the battle in his hands
    if (h.kind === "contact" && other && s > began + REACHED) for (const [one, him, i, king] of [[me, foe, h.unit, h.foe], [foe, me, h.foe, h.unit]] as const) {
      const name = generals.get(king), wing = divisions[one.division], bold = generals.get(i);
      if (name && !loose(i) && sought(i, h.time) && once(`reach ${him.side}`)) add(s, "strike", [i, king], REACHES, `${bold ?? named(wing)} ${bold ? "reaches" : verb(wing.name, "reach")} ${name}`);
    }
    // beasts and chariots strike once, and that is what everyone waits for: not that the others run at them
    if ((h.kind === "contact" || h.kind === "charge") && other) for (const [one, him, i, k] of h.kind === "contact" ? ([[me, foe, h.unit, h.foe], [foe, me, h.foe, h.unit]] as const) : ([[me, foe, h.unit, h.foe]] as const)) {
      const mine = divisions[one.division];
      if (rec.roster.kinds[one.kind].drives && !rec.roster.kinds[him.kind].drives && once(`charge ${one.division}`)) {
        // two herds that go for the same men are one story
        const title = `${named({ ...mine, name: units[i].name })} ${verb(units[i].name, "charge")} ${named(divisions[him.division])}`;
        if (once(title)) add(s, "beasts", [i, k], rec.roster.kinds[one.kind].drives === "elephant" ? BEASTS : BACK, title);
      }
    }
    if (h.kind === "contact" && other && foot(h.unit) && foot(h.foe) && ![h.unit, h.foe].some((u) => units[u].kind === "engines")) {
      // foot that comes up long after the rest have met changes the battle
      const late = [me, foe].find((c) => !engaged.has(c.division));
      if (late && s > began + LATE && once("late")) {
        // men who stood where they were have reached nobody
        const [i, k] = late === me ? [h.unit, h.foe] : [h.foe, h.unit], came = (unit: number): number => Math.hypot(...(["x", "y"] as const).map((o) => course.frames[Math.round(h.time / course.step)][unit].at[o] - course.frames[0][unit].at[o])), stood = came(i) < POSTED && came(k) > POSTED;
        const [comes, stands] = (stood ? [cards[k], late] : [late, cards[k]]).map((c) => divisions[c.division]);
        add(s, "strike", stood ? [k, i] : [i, k], SIDE, `${named(comes)} ${verb(comes.name, "reach")} ${named(stands)}`);
      }
      engaged.add(me.division).add(foe.division);
    }
    if ((h.kind === "flank" || h.kind === "rear") && other && !((rec.breaks(foe.division) ?? Infinity) <= s + SOON / 2) && !loose(h.unit) && !loose(h.foe)) {
      const words = `${named(other)} ${verb(other.name, "strike")} ${named(own)} ${h.kind === "rear" ? "from behind" : "in the flank"}`;
      // the first such blow to an army changes the battle, and those after it are more of the same
      if (sought(h.foe, h.time) && !(s < struck.s + SOON && Math.hypot(at.x - struck.x, at.y - struck.y) < NEAR) && once(`${h.kind} of ${me.side}`)) {
        struck = { s, ...at };
        add(s, "strike", [h.foe, h.unit], h.kind === "rear" ? BACK : SIDE, words);
      }
    }
  }
  // beasts and chariots that find open lanes and strike nobody are what the other army made room for
  divisions.forEach((d) => {
    if (!rec.roster.kinds[cards[d.first].kind].drives || divisions.some((o, k) => o.side === d.side && o.name === d.name && told.has(`charge ${k}`))) return;
    /** How far a unit has come towards where the other army drew up. */
    const along = ({ x, y }: { x: number; y: number }): number => ((x * (theirs.x - mine.x) + y * (theirs.y - mine.y)) / apart) * (d.side === 0 ? 1 : -1);
    // told when they are closest between two bodies of foot
    let best: { s: number; unit: number; by: number } | undefined, least = Infinity;
    for (let s = 0; s < rec.units.length; s++) {
      const row = rec.units[s], lines = row.filter((u) => cards[u.unit].side !== d.side && foot(u.unit) && u.standing && !u.broken);
      for (const u of row.slice(d.first, d.first + d.units)) {
        const [one, other] = lines.map((o) => ({ o, far: Math.hypot(o.x - u.x, o.y - u.y) })).sort((a, b) => a.far - b.far);
        if (!other || !u.standing || u.broken || along(u) < along(one.o) || along(u) < along(other.o) || one.far + other.far >= least) continue;
        (least = one.far + other.far), (best = { s, unit: u.unit, by: one.o.unit });
      }
    }
    if (best) add(best.s, "beasts", [best.unit, best.by], BEASTS, `${named(d)} ${verb(d.name, "run")} through the lanes between ${named(divisions[cards[best.by].division])}`);
  });
  // the greatest blow of all: men who went round an army and fall on its foot from behind
  for (const side of [0, 1]) for (let k = Math.ceil(began / K / course.step); k < course.frames.length; k++) {
    const row = course.frames[k], s = k * course.step * K, one = row.findIndex((u, i) => cards[i].side !== side && !loose(i) && u.doing === "fight" && u.foe >= 0 && foot(u.foe) && SOUGHT.includes(u.because) && behind(s, i, u.foe));
    if (one < 0) continue;
    const wing = divisions[cards[one].division], him = divisions[cards[row[one].foe].division];
    if (!found.some((n) => n.matter === "strike" && n.side === wing.side && Math.abs(n.tick / tps - s) < SOON && n.title.endsWith("from behind"))) add(s, "strike", [one, row[one].foe], BACK, `${named(wing)} ${verb(wing.name, "strike")} ${named(him)} from behind`);
    break;
  }
  divisions.forEach((d, i) => {
    const theirs = course.frames.map((f) => f.slice(d.first, d.first + d.units)), at = (because: Cause, share: number): number => {
      const did = new Set<number>();
      return theirs.findIndex((f) => (f.forEach((u, k) => u.because === because && did.add(k)), did.size > share * d.units)) * course.step * K;
    };
    // men who have shot all they had, and a line that bends, explain what the armies do next
    const [empty, bent] = [at("refills", 0), foot(d.first) ? at("gives", 0.5) : -1];
    if (empty >= 0 && once(`empty ${d.side}`)) add(empty, "act", [d.first], 0.8, `${named(d)} ${verb(d.name, "ride")} back to the camels for more arrows`);
    if (bent >= 0 && once(`bent ${d.side}`)) add(bent, "act", [d.first + (d.units >> 1)], 0.8, `${named(d)} ${verb(d.name, "give")} ground, step by step`);
    const s = rec.breaks(i);
    // the few men of an engine who run change nothing
    if (s !== undefined && s < over - LAST && units[d.first].kind !== "engines") add(s, "break", [rec.breaking(i, s)], !loose(d.first) ? RUN : s < began ? 0.8 : 0.5, `${stands(d, s + SAID) ? "Most of " : ""}${named(d)} ${verb(d.name, "have")} broken`);
  });
  // a wing on a long march round an army, and one that is ordered off the field, are seen before they are felt
  divisions.forEach((d) => {
    const track = course.frames.map((f) => f[d.first]);
    if (loose(d.first) || wentHome(track.at(-1)!)) return;
    // riders whose arrow ends on an enemy may still have the longest part of their way before them when they turn to him. That part is ridden in haste, so they are told of sooner
    for (const [marching, share] of [[["path", "hold"], 1 / 3], ...(rides(d.first) ? [[["path", "hold", "target"], 1 / 4]] : [])] as [string[], number][]) {
      const end = track.findIndex((u) => !marching.includes(u.because) || u.doing === "fight"), going = (end < 0 ? track : track.slice(0, end)).map((u) => u.at), gone = going.map((p, k) => (k ? Math.hypot(p.x - going[k - 1].x, p.y - going[k - 1].y) : 0)), way = gone.reduce((a, b) => a + b, 0), last = going.at(-1);
      if (!last || way * K < ROUNDABOUT[0] * apart || way < ROUNDABOUT[1] * Math.hypot(last.x - going[0].x, last.y - going[0].y)) continue;
      let so = 0;
      const s = gone.findIndex((step) => (so += step) > way * share) * course.step * K;
      return add(s, "ride", [d.first + (d.units >> 1)], SIDE, `${named(d)} ${verb(d.name, rides(d.first) ? "ride" : "march")} the long way round, to come behind ${armyOf(armies[1 - d.side].name)}`);
    }
  });
  divisions.forEach((d) => {
    const units = Array.from({ length: d.units }, (_, k) => d.first + k), going = units.filter((u) => course.frames.at(-1)![u].because === "path" && wentHome(course.frames.at(-1)![u]));
    // an arrow that leads through the enemy and out behind him is no retreat
    if (going.length * 2 <= d.units || course.frames.some((f) => going.some((u) => f[u].doing === "charge" || f[u].doing === "fight"))) return;
    // they may set out at once, and then the generals are named first; nor does it cut into the meeting of the lines
    const sets = Math.max(PRESENTED[1] + SOON / 2, course.frames.findIndex((f) => going.some((u) => f[u].doing === "march")) * course.step * K), s = Math.abs(sets - began) < SOON ? began + SOON : sets;
    add(s, "ride", [going[going.length >> 1]], SIDE, `${named(d)} ${verb(d.name, "march")} off the field, as ordered`);
  });
  for (const { name, unit, second } of rec.falls) {
    add(second, "fall", [unit], armies[cards[unit].side].general === name ? FELL : FALL, `${name} is struck down`, name);
  }
  for (let s = 0; s < rec.units.length; s += 5) {
    const met = gripped(s), fighting = [0, 1].map((side) => met.reduce((n, i) => n + (cards[i].side === side ? cards[i].count : 0), 0));
    // a narrow place holds few, and there the meeting of the first is what a viewer sees
    if (s > began + TOGETHER && met.length && leads(s) && once("lines")) {
      const [one, other] = [first!.unit, first!.foe].map((u) => divisions[cards[u].division]);
      add(began, "lines", [first!.unit, first!.foe], LINES, `${named(one)} ${verb(one.name, "meet")} ${named(other)}, and the main battle begins`);
    }
    if (Math.min(...fighting) > least * MET && !found.some((n) => (n.matter === "fall" || (n.weight >= SIDE && n.tick > began * tps)) && n.tick < s * tps) && once("lines")) {
      const heart = thickest(s, 0.5), off = (i: number): number => Math.hypot(rec.units[s][i].x - heart.x, rec.units[s][i].y - heart.y), one = met.reduce((a, b) => (off(b) < off(a) ? b : a));
      // told from the moment at which they met, if that was not long ago
      const clash = course.happenings.find((h) => h.kind === "contact" && h.unit === one && h.foe >= 0 && foot(h.foe)), late = clash && clash.time * K > s - LATELY;
      add(late ? clash.time * K : s, "lines", [one, late ? clash.foe : course.frames[Math.round(s / K / course.step)][one].foe], LINES, "The infantry of the two armies meet, and the main battle begins");
    }
  }
  // a ring that opens again at once is none
  for (const side of [0, 1]) for (let s = 0, since = 0; s < Math.min(over, rec.units.length); s++) {
    if (!surrounded(s, side)) since = s + 1;
    else if (s - since >= SOON) {
      add(since, "ring", [rec.units[since].findIndex((u) => cards[u.unit].side === side && foot(u.unit) && !u.broken)], TRAP, `${armyOf(armies[side].name)} is surrounded`);
      break;
    }
  }
  for (const side of [0, 1]) {
    const row = began > APPROACH + PRESENTED[1] ? course.frames.findIndex((f) => f.reduce((n, u, i) => n + (cards[i].side === side && foot(i) && u.doing === "march" ? 1 : 0), 0) > cards.filter((u, i) => u.side === side && foot(i)).length / 2) : -1, s = Math.max(row * course.step * K, PRESENTED[1] + QUIET);
    if (row >= 0) lesser.unshift(news(s, "march", [cards.reduce((most, u, i) => (u.side === side && foot(i) && (most < 0 || u.count > cards[most].count) ? i : most), -1)], 0.8, `${armyOf(armies[side].name)} marches against ${armyOf(armies[1 - side].name)}`));
  }
  const { winner, time, why } = course.outcome, { name } = armies[1 - (winner ?? 0)];
  if (winner !== null && broke(course.outcome)) add(time * K, "end", [deciding(1 - winner)], END, `${armyOf(name)} ${/ and |s$/.test(name) && !/^The army/.test(name) ? "have" : "has"} broken`);
  else if (winner !== null) add(time * K, "evening", [holding(winner)], END, why.replace(/\.$/, ""));
  for (const n of lesser) if (n.tick < (over - LAST) * tps && found.every((o) => Math.abs(o.tick - n.tick) >= QUIET * tps)) found.push(n);
  // what is told once is not told again in the same words
  return found.filter((n) => n.tick <= Math.round(over * tps)).sort((a, b) => a.tick - b.tick).filter((n, i, all) => all.findIndex((o) => o.title === n.title) === i);

  /** The unit whose end is the end of its army: its general's, if he falls as it gives up, or else the last to break before that. */
  function deciding(side: number): number {
    const lost = course.happenings.filter((h) => h.kind === "break" && h.time <= course.outcome.time && cards[h.unit].side === side), his = rec.falls.find((f) => f.name === armies[side].general && Math.abs(f.second - over) < SOON);
    return his?.unit ?? lost.at(-1)?.unit ?? cards.findIndex((u) => u.side === side);
  }

  /** The unit in the thick of it when evening comes, or the largest that still stands if nobody fights any more. */
  function holding(side: number): number {
    const row = rec.units[Math.min(Math.round(over), rec.units.length - 1)].filter((u) => cards[u.unit].side === side && !u.broken && u.standing);
    return row.sort((a, b) => Number(b.contact > 0) - Number(a.contact > 0) || b.standing - a.standing)[0]?.unit ?? cards.findIndex((u) => u.side === side);
  }
  function rides(unit: number): boolean {
    const { mounted, drives } = rec.roster.kinds[cards[unit].kind];
    return mounted && !drives && units[unit].kind !== "camels";
  }
  /** Whether some of a division are still in good order. */
  function stands(d: Division, seconds: number): boolean {
    return rec.units[Math.min(Math.round(seconds), rec.units.length - 1)].some((u) => u.unit >= d.first && u.unit < d.first + d.units && !u.broken && u.standing > 0);
  }
  function loose(unit: number): boolean {
    // camels carry arrows and strike nobody
    return rec.roster.kinds[cards[unit].kind].loose || units[unit].kind === "camels";
  }
}

/** Whether a battle ended because an army broke, and not because evening came or someone got past. */
const broke = ({ why }: Outcome): boolean => !/evening|got past/i.test(why);
/** "Rome's army". */
const armyOf = (army: string): string => (/^The /.test(army) ? army.replace(/^The /, "the ") : / and |s$/.test(army) ? `the army of ${army}` : `${army}'s army`);
/** "strike" for the horse, and "strikes" for the left side of the square. */
export function verb(name: string, many: "have" | "strike" | "meet" | "reach" | "ride" | "give" | "charge" | "march" | "open" | "run"): string {
  const head = name.split(/, | of | on | in | by | at /)[0].split(" ").at(-1)!;
  return !/^(side|front|rear|cent(re|er)|camp|column|wing|phalanx|legion|square|guard|line|band|left|middle|right|army)$/i.test(head) ? many : { have: "has", strike: "strikes", meet: "meets", reach: "reaches", ride: "rides", give: "gives", charge: "charges", march: "marches", open: "opens", run: "runs" }[many];
}
