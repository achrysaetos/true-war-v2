import { battles } from "../battles/all.ts";
import { MEN, type Soldier } from "../battles/drawn-up.ts";
import type { Ground, Kind, Scenario, Vec } from "../shared/types.ts";
import { groundOf } from "../ground/land.ts";
import { FIELDS } from "./fields.ts";
import { SOLDIERS } from "./soldiers.ts";

/** What a battle of the player's own can be made of: every soldier, army and field of the battles in the game. */

/** Soldiers of one sort, in the companies they stood in that day. Lengths are real metres. */
export interface Troop {
  people: Soldier;
  kind: Kind;
  files: number;
  ranks: number;
  gap: number;
  /** From the last rank of a line of companies to the first of the next. */
  behind: number;
}

/** An army of history. */
export interface Levy {
  id: string;
  name: string;
  general: string;
  /** The year of its battle, as in "216 BC". */
  year: string;
  bodies: [people: Soldier, many: number][];
}

/** Where an army draws up: the middle of its front, the way it faces, and the room it has. */
export interface End {
  front: Vec;
  facing: number;
  zone: { min: Vec; max: Vec };
}
export interface Field {
  battle: Scenario;
  ground: Ground;
  ends: [End, End];
}

/** Men of the rules in one body, how wide it likes to stand, much as in the battles of history, and what it is worth beside a body of legionaries. */
const BODY: Record<Kind, { men: number; front: number; worth: number }> = {
  heavy: { men: 260, front: 44, worth: 1 },
  light: { men: 260, front: 48, worth: 0.7 },
  spears: { men: 230, front: 44, worth: 1.2 },
  skirmisher: { men: 150, front: 70, worth: 0.6 },
  cavalry: { men: 160, front: 52, worth: 1.45 },
  lightCavalry: { men: 130, front: 56, worth: 1.1 },
  horseArcher: { men: 140, front: 80, worth: 2.4 },
  lancer: { men: 100, front: 36, worth: 1.5 },
  camels: { men: 40, front: 44, worth: 0.5 },
  bowmen: { men: 230, front: 46, worth: 1 },
  pikes: { men: 280, front: 44, worth: 1 },
  chariots: { men: 20, front: 50, worth: 0.4 },
  elephants: { men: 42, front: 24, worth: 1.9 },
  engines: { men: 20, front: 40, worth: 1 },
  baggage: { men: 60, front: 50, worth: 0.1 },
};
/** The same for one sort of soldier. */
export function bodyFor(p: Soldier) {
  const { men, front, worth } = BODY[MEN[p].kind], { part = 1 } = SOLDIERS[p];
  return { men: men * part, front, worth: worth * part };
}
/** The most open ground between two companies of a body, in real metres. */
const LOOSE = 15;
/** The most sorts of soldier an army is first raised with: those it had most of. Otherwise Alexander would come with one body of pikes and nine of others. */
const SORTS = 8;
/** What every army is worth when it is first raised, so that any two make a battle. */
const USUAL = 12;

const peoples = (u: Scenario["units"][number]) => (u.companies?.peoples ?? [u.people]) as Soldier[];

export const TROOPS: ReadonlyMap<string, Troop> = new Map(battles.flatMap((b) => b.units.flatMap((u) => peoples(u).map((people): [string, Troop] => {
  const { files, ranks, gap, behind } = u.companies!;
  return [people, { people, kind: MEN[people].kind, files, ranks, gap: Math.min(LOOSE, gap * b.scale), behind: Math.min(LOOSE, Math.max(gap, behind) * b.scale) }];
}))));

/** What one body of these soldiers is worth beside a body of legionaries. Better men strike harder and stand longer. */
export const worth = (p: Soldier) => bodyFor(p).worth * (SOLDIERS[p].quality ?? 1) ** 1.7;

/** The armies of history, each with its own share of every sort of soldier, and all of about the same worth. */
export const ARMIES: ReadonlyMap<string, Levy> = new Map(battles.flatMap((b) => b.armies.map(({ name, general }, side): [string, Levy] => {
  const share = new Map<Soldier, number>();
  for (const u of b.units) if (u.side === side) for (const p of peoples(u)) share.set(p, (share.get(p) ?? 0) + u.men / peoples(u).length / bodyFor(p).men);
  // Everyone comes with a body at least, so that few sorts of soldier and many add up to the same.
  const main = [...share].sort((a, z) => z[1] - a[1]).slice(0, SORTS), raised = (size: number) => main.map(([p, n]): [Soldier, number] => [p, Math.max(1, Math.round(n * size))]);
  const off = (bodies: [Soldier, number][]) => Math.abs(bodies.reduce((sum, [p, n]) => sum + n * worth(p), 0) - USUAL);
  const bodies = Array.from({ length: 300 }, (_, i) => raised((i + 1) / 50)).reduce((best, next) => (off(next) < off(best) ? next : best)), id = `${b.id}/${name.toLowerCase()}`;
  return [id, { id, name, general, year: b.date.match(/AD \d+|\d+ BC/)![0], bodies }];
})));

export const GROUNDS: ReadonlyMap<string, Field> = new Map(battles.flatMap((battle): [string, Field][] => {
  if (!FIELDS[battle.id]) return [];
  const { ends, size } = FIELDS[battle.id], { ground, scale } = battle;
  return [[battle.id, { battle, ends, ground: size ? groundOf(ground.land!, scale, ...size) : ground }]];
}));
