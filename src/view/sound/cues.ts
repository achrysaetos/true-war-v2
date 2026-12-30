import type { Happening, Recording, Scenario, Side, Unit, UnitState, Vec } from "../../shared/types.ts";
import { bodyOf, hoofed, weaponOf } from "./bodies.ts";
import type { Country } from "./country.ts";
import { peopleOf } from "./peoples.ts";
import type { Armies, LoopName, SoundName, Wanted } from "./synth/bank.ts";
import type { Call } from "./synth/brass.ts";

/** Horns, cries and crashes carry over the surf from anywhere on the field, and few of them sound at once. A small sound stays where it is. */
export type Voice = "horn" | "cry" | "crash" | "beast" | "small";

export interface Cue {
  sound: SoundName;
  voice: Voice;
  /** Whose sound it is. */
  side: Side;
  at: Vec;
  /** 1 is the loudest thing on the field. */
  loud: number;
  /** When there is no room for all, the higher one is heard. */
  rank: number;
  /** Seconds after its happening. */
  delay?: number;
  rate?: number;
}

export interface Scene {
  units: readonly Unit[];
  states: readonly UnitState[];
}

const RANK = { small: 0, faint: 1, contact: 2, charge: 3, turned: 4, waver: 4, theirBreak: 5, myBreak: 6, general: 7, start: 8, end: 9 } as const;
/** Seconds between loosing a volley and its landing. */
const FLIGHT = 0.7;

const other = (side: Side): Side => (side === 0 ? 1 : 0);
const standing = (s: UnitState) => s.doing !== "rout" && s.doing !== "gone";

/** The player's men sound a little higher than the enemy's, whoever they are. */
const pitch = (side: Side) => (side === 0 ? 1.05 : 0.9);

function horn({ units, states }: Scene, unit: number, call: Call, loud: number, rank: number, delay = 0): Cue {
  const { people, side } = units[unit];
  return { sound: `horn.${peopleOf(people).horn(call)}.${call}`, voice: "horn", side, at: states[unit].at, loud, rank, delay };
}

const trumpeting = ({ units, states }: Scene, unit: number, loud: number, rank: number, delay = 0): Cue => ({ sound: "trumpeting", voice: "beast", side: units[unit].side, at: states[unit].at, loud, rank, delay });
const isBeast = ({ units }: Scene, unit: number) => unit >= 0 && bodyOf(units[unit]) === "elephant";

/** Men shout. Elephants do it for their drivers when they go in, but a victory is cheered by men. */
function shouting(what: "cry" | "cheer", scene: Scene, unit: number, loud: number, rank: number, delay = 0): Cue {
  const { units, states } = scene, { people, side } = units[unit];
  if (what === "cry" && isBeast(scene, unit)) return trumpeting(scene, unit, loud, rank, delay);
  return { sound: `${what}.${peopleOf(people).cry}`, voice: "cry", side, at: states[unit].at, loud, rank, delay, rate: pitch(side) };
}

const dismay = (side: Side, at: Vec, loud: number, rank: number, delay = 0): Cue => ({ sound: "dismay", voice: "cry", side, at, loud, rank, delay, rate: pitch(side) });

function crash({ units }: Scene, h: Happening, loud: number, rank: number, rate: number): Cue {
  const horses = [h.unit, h.foe].some((u) => u >= 0 && hoofed(bodyOf(units[u])));
  return { sound: horses ? "crash.horse" : "crash.foot", voice: "crash", side: units[h.unit].side, at: h.at, loud, rank, rate };
}

/** A side's units, those still standing first and then the nearest to a place. */
function nearest({ units, states }: Scene, side: Side, at: Vec): number[] {
  const far = (i: number) => (standing(states[i]) ? 0 : 1e6) + Math.hypot(states[i].at.x - at.x, states[i].at.y - at.y);
  return units.flatMap((u, i) => (u.side === side ? [i] : [])).sort((a, b) => far(a) - far(b));
}
/** Those who gain by it: the foe named in the happening, or else the nearest enemy. */
const gainer = (scene: Scene, h: Happening) => (h.foe >= 0 ? h.foe : nearest(scene, other(scene.units[h.unit].side), h.at)[0]);

/** A blow in the flank or rear. The rules name the striker first. */
function turned(scene: Scene, h: Happening, loud: number): Cue[] {
  const [striker, struck] = h.foe < 0 ? [gainer(scene, h), h.unit] : [h.unit, h.foe];
  const mine = scene.units[struck].side === 0;
  return [
    crash(scene, h, loud, RANK.turned, 0.84),
    shouting("cry", scene, striker, mine ? 0.6 : 0.8, mine ? RANK.contact : RANK.turned, 0.25),
    ...(mine ? [dismay(0, scene.states[struck].at, 0.75, RANK.turned, 0.35)] : []),
  ];
}

/** A unit is lost. The player hears his own groan, or his own men cheering. */
function lost(scene: Scene, h: Happening): Cue[] {
  const won = gainer(scene, h);
  return scene.units[h.unit].side === 0
    ? [dismay(0, h.at, 1, RANK.myBreak), shouting("cheer", scene, won, 0.5, RANK.theirBreak, 0.9)]
    : [shouting("cheer", scene, won, 1, RANK.theirBreak), dismay(1, h.at, 0.2, RANK.faint)];
}

/** The unit that blows for a whole army: the biggest of the people it has most of. */
function trumpeter(units: readonly Unit[], side: Side): number {
  const own = units.flatMap((u, i) => (u.side === side ? [i] : []));
  const men = (i: number) => own.reduce((n, k) => n + (units[k].people === units[i].people ? units[k].men : 0), 0);
  return own.reduce((a, b) => (men(b) - men(a) || units[b].men - units[a].men) > 0 ? b : a);
}

const settling = (unit: Unit) => {
  const body = bodyOf(unit);
  return body === "elephant" ? "settle.elephant" : hoofed(body) ? "settle.horse" : "settle.foot";
};
const shuffle = (scene: Scene, h: Happening, loud: number, delay = 0): Cue => ({ sound: settling(scene.units[h.unit]), voice: "small", side: scene.units[h.unit].side, at: h.at, loud, rank: RANK.small, delay });

export const CUES: Record<Happening["kind"], (h: Happening, scene: Scene) => Cue[]> = {
  charge: (h, scene) => [horn(scene, h.unit, "charge", 0.75, RANK.charge), shouting("cry", scene, h.unit, 0.75, RANK.charge, 0.7)],
  contact: (h, scene) => [crash(scene, h, 0.7, RANK.contact, 1), ...[h.unit, h.foe].filter((u) => isBeast(scene, u)).map((u) => trumpeting(scene, u, 0.7, RANK.contact, 0.3))],
  flank: (h, scene) => turned(scene, h, 0.9),
  rear: (h, scene) => turned(scene, h, 1),
  volley: (h, scene) => {
    const { side } = scene.units[h.unit], weapon = weaponOf(scene.units[h.unit]);
    const small = { voice: "small", side, rank: RANK.small } as const;
    if (weapon === "bolt") return [{ ...small, sound: "engineShot", at: h.at, loud: 1 }, { ...small, sound: "winding", at: h.at, loud: 0.35, delay: 0.9 }];
    return [
      { ...small, sound: `volley.${weapon}`, at: h.at, loud: 0.8 },
      ...(h.foe < 0 ? [] : [{ ...small, sound: `patter.${weapon}` as const, at: scene.states[h.foe].at, loud: 0.85, delay: FLIGHT }]),
    ];
  },
  reflex: (h, scene) => [{ sound: "shout", voice: "small", side: scene.units[h.unit].side, at: h.at, loud: 0.85, rank: RANK.small, rate: 0.95 }, shuffle(scene, h, 0.7, 0.35)],
  arrive: (h, scene) => [bodyOf(scene.units[h.unit]) !== "foot" ? shuffle(scene, h, 0.7) : { ...shuffle(scene, h, 0.8), sound: "grounded" }],
  waver: (h, scene) => {
    const { side } = scene.units[h.unit];
    return [side === 0 ? dismay(0, h.at, 0.7, RANK.waver) : dismay(1, h.at, 0.18, RANK.faint)];
  },
  break: (h, scene) => [...lost(scene, h), ...(isBeast(scene, h.unit) ? [trumpeting(scene, h.unit, 0.9, RANK.turned)] : []), ...(scene.units[h.unit].side === 0 ? [horn(scene, h.unit, "withdraw", 0.9, RANK.myBreak, 0.4)] : [])],
  destroyed: (h, scene) => lost(scene, h),
  general: (h, scene) => {
    const mine = scene.units[h.unit].side === 0, at = gainer(scene, h);
    return [
      mine ? horn(scene, h.unit, "withdraw", 1, RANK.general) : horn(scene, trumpeter(scene.units, 0), "rally", 1, RANK.general),
      mine ? dismay(0, h.at, 1, RANK.general, 0.3) : shouting("cheer", scene, at, 1, RANK.general, 0.3),
    ];
  },
};

export const startCues = (scene: Scene): Cue[] => [horn(scene, trumpeter(scene.units, 0), "advance", 0.9, RANK.start), horn(scene, trumpeter(scene.units, 1), "advance", 0.65, RANK.start, 1.5)];

export function endCues(scene: Scene, winner: Side | null): Cue[] {
  const call = (side: Side, what: Call, loud: number, delay = 0) => horn(scene, trumpeter(scene.units, side), what, loud, RANK.end, delay);
  if (winner === null) return [call(0, "halt", 0.9), call(1, "halt", 0.65, 1.2)];
  const glad = nearest(scene, winner, scene.states[trumpeter(scene.units, winner)].at).filter((i, n) => n === 0 || standing(scene.states[i])).slice(0, 3);
  const loud = winner === 0 ? 1 : 0.5;
  return [
    call(winner, "rally", loud),
    ...(winner === 0 ? [] : [call(0, "withdraw", 1, 0.8)]),
    ...glad.map((i, n) => shouting("cheer", scene, i, loud * 0.9 ** n, RANK.end, 0.3 + 1.4 * n)),
  ];
}

/** What is heard when this unit is set down on the plan. */
export const setDown = ({ units, states }: Scene, unit: number): Cue => ({ sound: settling(units[unit]), voice: "small", side: units[unit].side, at: states[unit].at, loud: 0.3, rank: RANK.small });
export const pencilTick = (at: Vec): Cue => ({ sound: "pencilTick", voice: "small", side: 0, at, loud: 0.12, rank: RANK.small });

/** Seconds within which the same thing told again is not news. */
const NEWS: Partial<Record<Happening["kind"], number>> = { contact: 2, charge: 8, flank: 3, rear: 3 };
/** A charge is told when it strikes home, but men shout as they start to run. This is the longest run they shout for. */
const RUN = 4;

/** What there is to hear, in order. Two units that meet both tell of it, and a charge may be told again while it presses on. */
export function heardOnce({ happenings, frames, step }: Recording): Happening[] {
  const told = new Map<string, number>();
  const fresh = [...happenings].sort((a, b) => a.time - b.time).filter((h) => {
    const again = NEWS[h.kind];
    if (again === undefined) return true;
    const who = h.kind === "charge" ? h.unit : h.kind === "contact" ? `${Math.min(h.unit, h.foe)} ${Math.max(h.unit, h.foe)}` : h.foe;
    const key = `${h.kind} ${who}`, last = told.get(key) ?? -Infinity;
    told.set(key, h.time);
    return h.time - last > again;
  });
  return fresh.map((h) => {
    if (h.kind !== "charge") return h;
    const struck = Math.min(frames.length - 1, Math.round(h.time / step));
    let start = struck;
    while (start > 0 && (struck - start) * step < RUN && frames[start - 1][h.unit].doing === "charge") start--;
    return { ...h, time: h.time - (struck - start) * step };
  }).sort((a, b) => a.time - b.time);
}

const LOOPS: readonly LoopName[] = ["march", "roarMine", "roarTheirs", "clashFar", "clashNear", "alarm", "rout", "murmur"];

/** Every sound this battle can call for, those needed first at the front. */
export function soundsFor({ units, ground }: Scenario, country: Country): Wanted {
  const people = (side?: Side) => [...new Set(units.filter((u) => side === undefined || u.side === side).map((u) => u.people))].map(peopleOf);
  const cries = [...new Set(people().map((p) => p.cry))];
  const horns = (call: Call, of = people()) => of.map((p) => `horn.${p.horn(call)}.${call}` as const);
  const chiefs = ([0, 1] as const).map((side) => peopleOf(units[trumpeter(units, side)].people));
  const armies: Armies = [[...new Set(people(0).map((p) => p.cry))], [...new Set(people(1).map((p) => p.cry))]];
  const bodies = new Set(units.map(bodyOf)), weapons = new Set(units.map(weaponOf)), lies = new Set(ground.areas.map((a) => a.kind));
  const only = (yes: boolean, ...names: SoundName[]) => (yes ? names : []);
  const hooves = [...bodies].some(hoofed), beasts = bodies.has("elephant");
  const names: SoundName[] = [
    "openAir", "wind", ...only(country.rain > 0, "rain"), ...only(lies.has("river") || lies.has("ford"), "river"), ...only(lies.has("sea"), "waves"), ...only(lies.has("woods") && country.leaf > 0, "leaves"),
    ...only(country.cicadas > 0.1, "cicadas"), "pencil", "pencilTick", "settle.foot", ...only(hooves, "settle.horse"), ...only(beasts, "settle.elephant"), ...only(people().some((p) => p.drums), "drums"), ...horns("advance", chiefs), "march", "tramp.tight", "tramp.loose", ...only(hooves, "hoovesFar"), ...only(beasts, "treads", "tread", "trumpeting", "rumble"), ...only(bodies.has("chariot") || bodies.has("cart"), "wheels"),
    ...horns("charge"), ...cries.map((c) => `cry.${c}` as const), "crash.foot", ...only(hooves, "crash.horse"), ...LOOPS, ...only(hooves, "hoovesNear"), "dismay", ...cries.map((c) => `cheer.${c}` as const),
    ...horns("withdraw"), ...horns("rally", chiefs), ...horns("halt", chiefs), "shout", "grounded", ...only(weapons.has("arrow"), "arrows", "volley.arrow", "patter.arrow"), ...only(weapons.has("bolt"), "engineShot", "winding"),
    ...only(weapons.has("javelin"), "volley.javelin", "patter.javelin"), ...only(weapons.has("sling"), "volley.sling", "patter.sling"),
    "shieldWood", "shieldBoss", "blades", "helmet", "mail", "flesh", ...only(hooves, "hoof"), "grunt", "hurt",
  ];
  return { names: [...new Set(names)], armies };
}
