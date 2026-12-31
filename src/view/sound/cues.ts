import type { Happening, Recording, Scenario, Side, Unit, UnitState, Vec } from "../../shared/types.ts";
import { bodyOf, hoofed, weaponOf } from "./bodies.ts";
import type { Country } from "./country.ts";
import { peopleOf } from "./peoples.ts";
import type { Armies, LoopName, SoundName, Wanted } from "./synth/bank.ts";
import type { Call } from "./synth/brass.ts";

/** Horns, cries and crashes carry over the surf from anywhere on the field, and few of them sound at once. A small sound stays where it is. */
export type Voice = "horn" | "cry" | "crash" | "blow" | "beast" | "small";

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
  /** Begins a moment the battle turns on. The rest steps far back for this many seconds. */
  turns?: number;
}

/** What is told of, once each. "run" is the start of the run that a charge ends. A charge that comes in from the side or behind says so. */
export type Told = Omit<Happening, "kind"> & { kind: Happening["kind"] | "run"; turned?: boolean };

export interface Scene {
  units: readonly Unit[];
  states: readonly UnitState[];
}

const RANK = { small: 0, faint: 1, contact: 2, run: 3, waver: 4, turned: 5, theirBreak: 6, myBreak: 7, general: 8, start: 9, end: 10 } as const;
/** From this rank up a sound belongs to a moment the battle turns on, and does not step back with the rest. */
export const KEY = RANK.turned;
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

function crash({ units }: Scene, h: Told, loud: number, rank: number, rate: number): Cue {
  const horses = [h.unit, h.foe].some((u) => u >= 0 && hoofed(bodyOf(units[u])));
  return { sound: horses ? "crash.horse" : "crash.foot", voice: "crash", side: units[h.unit].side, at: h.at, loud, rank, rate };
}

/** A side's units, those still standing first and then the nearest to a place. */
function nearest({ units, states }: Scene, side: Side, at: Vec): number[] {
  const far = (i: number) => (standing(states[i]) ? 0 : 1e6) + Math.hypot(states[i].at.x - at.x, states[i].at.y - at.y);
  return units.flatMap((u, i) => (u.side === side ? [i] : [])).sort((a, b) => far(a) - far(b));
}
/** Those who gain by it: the foe named in the happening, or else the nearest enemy. */
const gainer = (scene: Scene, h: Told) => (h.foe >= 0 ? h.foe : nearest(scene, other(scene.units[h.unit].side), h.at)[0]);

/** Men who walk into a flank or rear. The rules name the striker first. */
function turned(scene: Scene, h: Told, loud: number): Cue[] {
  const struck = h.foe < 0 ? h.unit : h.foe;
  return [crash(scene, h, loud, RANK.contact, 0.84), ...(scene.units[struck].side === 0 ? [dismay(0, scene.states[struck].at, 0.45, RANK.waver, 0.35)] : [])];
}

/** A charge strikes home. Horse, beasts and any blow from the side jolt the whole field. Foot that meets foot head on is heard as two lines that clash, and nothing steps back for it. */
function strike(scene: Scene, h: Told): Cue[] {
  const bodies = [h.unit, h.foe].map((u) => bodyOf(scene.units[u])), jolts = h.turned || bodies[0] !== "foot";
  if (!jolts) return [{ ...crash(scene, h, 0.6, RANK.run, 0.92), sound: "strike.foot" }];
  const blow: Cue = { sound: bodies.some(hoofed) ? "strike.horse" : "strike.foot", voice: "blow", side: scene.units[h.unit].side, at: h.at, loud: h.turned ? 1 : 0.8, rank: RANK.turned, turns: h.turned ? 1.1 : 0.8 };
  const mine = scene.units[h.foe].side === 0;
  return [
    blow,
    ...(h.turned ? [mine ? dismay(0, scene.states[h.foe].at, 0.75, RANK.turned, 0.35) : shouting("cry", scene, h.unit, 0.7, RANK.turned, 0.3)] : []),
    ...[h.unit, h.foe].filter((u) => isBeast(scene, u)).map((u) => trumpeting(scene, u, 0.8, RANK.turned, 0.3)),
  ];
}

/** A unit is lost. Whoever it is, it gives way with one and the same sound, and then the player hears his own groan and his horn, or his own men cheering. */
function lost(scene: Scene, h: Told): Cue[] {
  const won = gainer(scene, h), mine = scene.units[h.unit].side === 0;
  const rank = mine ? RANK.myBreak : RANK.theirBreak;
  return [
    { sound: "giveWay", voice: "blow", side: scene.units[h.unit].side, at: h.at, loud: 1, rank, turns: 2.4, rate: pitch(scene.units[h.unit].side) },
    ...(mine
      ? [dismay(0, h.at, 0.9, rank, 0.5), shouting("cheer", scene, won, 0.4, RANK.contact, 1.4)]
      : [shouting("cheer", scene, won, 0.8, rank, 0.6)]),
  ];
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
const shuffle = (scene: Scene, h: Told, loud: number, delay = 0): Cue => ({ sound: settling(scene.units[h.unit]), voice: "small", side: scene.units[h.unit].side, at: h.at, loud, rank: RANK.small, delay });

export const CUES: Record<Told["kind"], (h: Told, scene: Scene) => Cue[]> = {
  run: (h, scene) => [horn(scene, h.unit, "charge", 0.75, RANK.run), shouting("cry", scene, h.unit, 0.75, RANK.run, 0.7)],
  charge: (h, scene) => strike(scene, h),
  contact: (h, scene) => [crash(scene, h, 0.4, RANK.contact, 1), ...[h.unit, h.foe].filter((u) => isBeast(scene, u)).map((u) => trumpeting(scene, u, 0.7, RANK.contact, 0.3))],
  flank: (h, scene) => turned(scene, h, 0.4),
  rear: (h, scene) => turned(scene, h, 0.5),
  volley: (h, scene) => {
    const { side } = scene.units[h.unit], weapon = weaponOf(scene.units[h.unit]);
    const small = { voice: "small", side, rank: RANK.small } as const;
    if (weapon === "bolt") return [{ ...small, sound: "engineShot", at: h.at, loud: 1 }, { ...small, sound: "winding", at: h.at, loud: 0.35, delay: 0.9 }];
    return [
      { ...small, sound: `volley.${weapon}`, at: h.at, loud: 0.8 },
      ...(h.foe < 0 ? [] : [{ ...small, sound: `patter.${weapon}` as const, at: scene.states[h.foe].at, loud: 0.85, delay: FLIGHT }]),
    ];
  },
  reflex: (h, scene) => [{ sound: "shout", voice: "small", side: scene.units[h.unit].side, at: h.at, loud: 0.5, rank: RANK.small, rate: 0.95 }, shuffle(scene, h, 0.7, 0.35)],
  arrive: (h, scene) => [bodyOf(scene.units[h.unit]) !== "foot" ? shuffle(scene, h, 0.7) : { ...shuffle(scene, h, 0.8), sound: "grounded" }],
  waver: (h, scene) => {
    const { side } = scene.units[h.unit];
    return [side === 0 ? dismay(0, h.at, 0.5, RANK.waver) : dismay(1, h.at, 0.18, RANK.faint)];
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

export const startCues = (scene: Scene): Cue[] => [horn(scene, trumpeter(scene.units, 0), "advance", 0.6, RANK.start), horn(scene, trumpeter(scene.units, 1), "advance", 0.45, RANK.start, 1.5)];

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

/** Metres between the middles of two units, beyond their own depth, within which one catches men of the other. */
const CATCHES = 30;
/** Riders go after a unit they have broken. They gallop and yell until they turn back, and those they catch cry out. `first` is when they set off, under the noise of the break. */
export const chasing = (scene: Scene, unit: number, first: boolean): Cue[] => {
  const { at, depth, foe } = scene.states[unit], him = scene.states[foe], wait = first ? 0.8 : 0;
  const near = him && Math.hypot(him.at.x - at.x, him.at.y - at.y) < CATCHES + (depth + him.depth) / 2;
  return [
    ...(hoofed(bodyOf(scene.units[unit])) ? [{ sound: "gallop", voice: "beast", side: scene.units[unit].side, at, loud: 0.8, rank: RANK.turned, delay: wait } as const] : []),
    shouting("cry", scene, unit, 0.75, RANK.turned, wait + 0.6),
    ...(near ? [0.4, 0.9, 1.7].map((delay): Cue => ({ sound: "hurt", voice: "small", side: scene.units[foe].side, at: him.at, loud: 0.7, rank: RANK.small, delay: wait + delay })) : []),
  ];
};

/** What is heard when this unit is set down on the plan. */
export const setDown = ({ units, states }: Scene, unit: number): Cue => ({ sound: settling(units[unit]), voice: "small", side: units[unit].side, at: states[unit].at, loud: 0.3, rank: RANK.small });
export const pencilTick = (at: Vec): Cue => ({ sound: "pencilTick", voice: "small", side: 0, at, loud: 0.12, rank: RANK.small });

/** Seconds within which the same thing told again of a unit is not news. A unit in a long fight meets one enemy after another, and a crash for each would drown the moments that matter. */
const NEWS: Partial<Record<Happening["kind"], number>> = { contact: 20, charge: 8, flank: 10, rear: 10 };
/** Seconds within which a unit that runs again has not stopped shouting. */
const AGAIN = 8;
/** Seconds within which two units that meet do so in one blow. */
const AT_ONCE = 1;

/** What still is news once the battle is decided. Nobody is struck any more, though the winners run into the beaten. */
const AFTERWARDS: readonly Happening["kind"][] = ["break", "destroyed", "general"];

/** Where units start to run at the enemy. The rules tell of a charge when it strikes home, and of one that is met or turns away not at all, but men shout as they start to run. */
function runs({ frames, step }: Recording): Told[] {
  return frames[0].flatMap((_, unit) => {
    let last = -Infinity;
    return frames.flatMap((states, f): Told[] => {
      const { doing, foe, at } = states[unit];
      if (doing !== "charge") return [];
      const time = f * step, fresh = time - last > AGAIN;
      last = time;
      return fresh ? [{ kind: "run", time, unit, foe, at }] : [];
    });
  });
}

/** What there is to hear, in order. Two units that meet both tell of it, and a charge may be told again while it presses on. */
export function heardOnce(recording: Recording): Told[] {
  const { happenings, frames, step, outcome } = recording;
  const news = new Map<string, number>(), since = (h: Happening, unit: number) => h.time - (news.get(`${h.kind} ${unit}`) ?? -Infinity), pair = (h: Happening) => `${Math.min(h.unit, h.foe)} ${Math.max(h.unit, h.foe)}`;
  const fresh = [...happenings].sort((a, b) => a.time - b.time).filter((h) => {
    if (h.time > outcome.time && !AFTERWARDS.includes(h.kind)) return false;
    const again = NEWS[h.kind];
    if (again === undefined) return true;
    const of = h.kind === "charge" ? [h.unit] : h.kind === "contact" ? [h.unit, h.foe] : [h.foe], heard = of.some((unit) => since(h, unit) > again);
    for (const unit of of) news.set(`${h.kind} ${unit}`, h.time);
    return heard;
  });
  const charges = fresh.filter((h) => h.kind === "charge");
  /** The rules tell of one blow twice: that a charge struck, and where it did. */
  const part = (h: Happening, c: Happening) => (h.kind === "contact" || h.kind === "flank" || h.kind === "rear") && Math.abs(h.time - c.time) < AT_ONCE && pair(h) === pair(c);
  const started = runs(recording);
  const told = fresh.filter((h) => !charges.some((c) => part(h, c))).flatMap((h): Told[] => {
    if (h.kind !== "charge") return [h];
    const blow = { ...h, turned: happenings.some((o) => part(o, h) && o.kind !== "contact" && o.unit === h.unit) };
    // men who spring from hiding strike without a run
    const struck = Math.min(frames.length - 1, Math.round(h.time / step));
    return frames.slice(Math.max(0, struck - 2), struck + 1).some((f) => f[h.unit].doing === "charge") ? [blow] : [{ ...h, kind: "run" }, blow];
  });
  return [...started.filter((r) => r.time <= outcome.time), ...told].sort((a, b) => a.time - b.time);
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
    ...only(country.cicadas > 0.1, "cicadas"), "pencil", "pencilTick", "settle.foot", ...only(hooves, "settle.horse"), ...only(beasts, "settle.elephant"), ...only(people().some((p) => p.drums), "drums"), ...horns("advance", chiefs), "march", "closing", "tramp.tight", "tramp.loose", ...only(hooves, "hoovesFar"), ...only(beasts, "treads", "tread", "trumpeting", "rumble"), ...only(bodies.has("chariot") || bodies.has("cart"), "wheels"),
    ...horns("charge"), ...cries.map((c) => `cry.${c}` as const), "crash.foot", "strike.foot", ...only(hooves, "crash.horse", "strike.horse", "gallop"), "giveWay", ...LOOPS, ...only(hooves, "hoovesNear"), "dismay", ...cries.map((c) => `cheer.${c}` as const),
    ...horns("withdraw"), ...horns("rally", chiefs), ...horns("halt", chiefs), "shout", "grounded", ...only(weapons.has("arrow"), "arrows", "volley.arrow", "patter.arrow"), ...only(weapons.has("bolt"), "engineShot", "winding"),
    ...only(weapons.has("javelin"), "volley.javelin", "patter.javelin"), ...only(weapons.has("sling"), "volley.sling", "patter.sling"),
    "shieldWood", "shieldBoss", "blades", "helmet", "mail", "flesh", ...only(hooves, "hoof"), "grunt", "hurt",
  ];
  return { names: [...new Set(names)], armies };
}
