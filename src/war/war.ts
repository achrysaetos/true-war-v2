import { heads, type Recording, type Scenario, type Unit } from "../shared/types.ts";
import { led } from "../shared/led.ts";
import { deed } from "./deeds.ts";

/** One army led through several battles. */
export interface War {
  id: string;
  title: string;
  /** The name its side bears in every battle. */
  army: string;
  /** The bodies of men that last from battle to battle, by id. */
  bodies: Record<string, string>;
  chapters: Chapter[];
  /** Told once the last battle is won. */
  end: string;
}

export interface Chapter {
  battle: Scenario;
  /** What has happened since the battle before. */
  story: string;
  /** What each body has to do in the commander's own plan, in a few words. */
  next: Record<string, string>;
  /** Which units of the battle each body fights as, or its share of a unit in which bodies stand mixed. Units that no body fights as are there for this battle only. */
  units: Record<string, (string | [unit: string, share: number])[]>;
  /** How many men have joined since the battle before: too few for every empty place, or there is nothing to choose. */
  joined?: number;
}

/** All that a body keeps from one battle to the next. */
export interface Standing {
  /** Share of its places that are filled. */
  strength: number;
  /** One for every battle it did its part in without breaking. */
  marks: number;
  deeds: { battle: string; what: string }[];
}
export type Roll = Record<string, Standing>;

/** A mark makes a body this much stronger, in the harm it does and in the harm it bears. */
export const MARK = 0.1;
export const MOST_MARKS = 3;

const FRESH: Standing = { strength: 1, marks: 0, deeds: [] };

/** A body before a battle, in real men. */
export interface Row {
  id: string;
  name: string;
  /** Places, and how many of them are filled by those who were there before and by new men. */
  places: number;
  old: number;
  fresh: number;
  marks: number;
  deeds: Standing["deeds"];
}

/** Every unit a body fights as, with the share of its men that are the body's. */
const parts = (units: Chapter["units"], id: string) => units[id].map((u): [string, number] => (typeof u === "string" ? [u, 1] : u));

const side = (war: War, battle: Scenario) => {
  const at = battle.armies.findIndex((a) => a.name === war.army);
  if (at < 0) throw new Error(`${war.army} is not at ${battle.title}`);
  return at as 0 | 1;
};

/** The army before a battle, and the new men still without a place. The bodies in `filled` take new men, the first of them first. */
export function muster(war: War, chapter: Chapter, roll: Roll, filled: string[]): { rows: Row[]; left: number } {
  let left = chapter.joined ?? 0;
  const rows = Object.keys(chapter.units).map((id): Row => {
    const { strength, marks, deeds } = roll[id] ?? FRESH;
    const places = Math.round(parts(chapter.units, id).reduce((n, [u, share]) => n + share * heads(chapter.battle, unitOf(chapter.battle, u)), 0));
    return { id, name: war.bodies[id], places, old: Math.round(places * strength), fresh: 0, marks, deeds };
  });
  for (const id of filled) {
    const row = rows.find((r) => r.id === id);
    if (!row) continue;
    row.fresh = Math.min(left, row.places - row.old);
    left -= row.fresh;
  }
  return { rows, left };
}

/** The battle as this army comes to it. A worn unit stands as wide as ever and fewer ranks deep. */
export function field(war: War, { battle, units }: Chapter, rows: Row[]): Scenario {
  const scenario = led(battle, side(war, battle));
  const bodies = new Map(scenario.units.map((u) => [u.id, rows.flatMap((row) => parts(units, row.id).flatMap(([id, share]) => (id === u.id ? [{ row, share }] : [])))]));
  /** The only body in a unit, if there is just one. */
  const alone = (u: Unit) => (bodies.get(u.id)!.length === 1 ? bodies.get(u.id)![0].row : undefined);
  const groups = { ...scenario.groups };
  const own = scenario.units.map((u): Unit => {
    const mixed = bodies.get(u.id)!;
    if (!mixed.length) return u;
    const mean = (of: (row: Row) => number) => mixed.reduce((n, { row, share }) => n + share * of(row), 0);
    const share = mean((row) => (row.old + row.fresh) / row.places);
    const one = alone(u);
    const line = scenario.units.filter((o) => o.group === u.group);
    // A line in which bodies stand side by side becomes two, so that each is moved by itself.
    const parted = line.every(alone) && line.some((o) => alone(o) !== one);
    const group = u.group && (parted ? `${u.group} ${one!.id}` : u.group);
    if (group && one && (parted || line.length === units[one.id].length)) {
      const { leader } = scenario.groups?.[u.group!] ?? {};
      groups[group] = { name: one.name, ...(leader && units[one.id].includes(leader.with) && { leader }) };
    }
    return {
      ...u,
      name: one?.name ?? u.name,
      men: u.men * share,
      quality: (u.quality ?? 1) * (1 + mean((row) => row.marks) * MARK),
      ...(group && { group }),
      ...(u.companies && { companies: { ...u.companies, ranks: Math.max(1, Math.round(u.companies.ranks * share)) } }),
      worth: one ? (one.marks ? [spelled(one.marks)] : []) : mixed.filter(({ row }) => row.marks).map(({ row }) => `${row.name} with ${spelled(row.marks)}`),
    };
  });
  const [ours, theirs] = scenario.armies;
  const men = (list: Unit[]) => list.reduce((n, u) => n + (u.side === 0 ? u.men : 0), 0);
  const strength = Math.round((ours.strength * men(own)) / men(scenario.units));
  return { ...scenario, armies: [{ ...ours, strength }, theirs], units: own, groups };
}

export const count = (n: number) => n.toLocaleString("en-US");
export const spelled = (marks: number) => ["no mark", "one mark", "two marks", "three marks"][marks];

/** The army after a battle. Bodies that were not there stay as they were. */
export function after(roll: Roll, { battle, units }: Chapter, rows: Row[], scenario: Scenario, recording: Recording): Roll {
  const last = recording.frames.at(-1)!;
  const next = { ...roll };
  for (const { id, old, fresh, places, marks, deeds } of rows) {
    const own = parts(units, id).map(([unit, share]) => ({ i: scenario.units.findIndex((u) => u.id === unit), share }));
    const [came, stands] = [own.reduce((n, { i, share }) => n + scenario.units[i].men * share, 0), own.reduce((n, { i, share }) => n + last[i].men * share, 0)];
    const { what, earns } = deed(scenario, recording, own.map(({ i }) => i));
    next[id] = {
      strength: (((old + fresh) / places) * stands) / came,
      marks: Math.min(MOST_MARKS, marks + (earns ? 1 : 0)),
      deeds: [...deeds, { battle: battle.title, what }],
    };
  }
  return next;
}

const unitOf = (battle: Scenario, id: string) => {
  const unit = battle.units.find((u) => u.id === id);
  if (!unit) throw new Error(`No unit ${id} at ${battle.title}`);
  return unit;
};

/** How far a war has come: the roll after every battle won, and whom the player gave new men before each. */
export interface Progress {
  rolls: Roll[];
  filled: string[][];
}

export const rollBefore = ({ rolls }: Progress, chapter: number): Roll => (chapter ? rolls[chapter - 1] : {});

/** Every body once the war is over, each counted as it was at the last battle it came to. */
export const survivors = (war: War, progress: Progress): Row[] =>
  Object.keys(war.bodies).flatMap((id) => {
    const last = war.chapters.findLast((c) => id in c.units);
    return last ? muster(war, last, rollBefore(progress, war.chapters.length), []).rows.filter((r) => r.id === id) : [];
  });

/** Marches on from a battle won. Later battles were fought by an army that is no more, so they are forgotten. */
export const marchOn = ({ rolls, filled }: Progress, chapter: number, roll: Roll): Progress => ({ rolls: [...rolls.slice(0, chapter), roll], filled: filled.slice(0, chapter + 1) });
