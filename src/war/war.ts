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
  /** Which units of the battle each body fights as. One that is left out is not there. */
  units: Record<string, string[]>;
  /** The men who have joined since the battle before, and who they are. */
  joined?: { men: number; who: string };
}

/** All that a body keeps from one battle to the next. */
export interface Standing {
  /** Share of its places that are filled. */
  strength: number;
  /** One for every battle it fought in without breaking. */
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

const side = (war: War, battle: Scenario) => {
  const at = battle.armies.findIndex((a) => a.name === war.army);
  if (at < 0) throw new Error(`${war.army} is not at ${battle.title}`);
  return at as 0 | 1;
};

/** The army before a battle, and the new men still without a place. The bodies in `filled` take new men, the first of them first. */
export function muster(war: War, chapter: Chapter, roll: Roll, filled: string[]): { rows: Row[]; left: number } {
  let left = chapter.joined?.men ?? 0;
  const rows = Object.entries(chapter.units).map(([id, units]): Row => {
    const { strength, marks, deeds } = roll[id] ?? FRESH;
    const places = units.reduce((n, u) => n + heads(chapter.battle, unitOf(chapter.battle, u)), 0);
    return { id, name: war.bodies[id], places, old: Math.round(places * strength), fresh: 0, marks, deeds };
  });
  for (const id of filled) {
    const row = rows.find((r) => r.id === id);
    if (!row) continue;
    row.fresh = Math.min(left, row.places - row.old);
    left -= row.fresh;
    if (row.fresh) row.marks = Math.max(0, row.marks - 1);
  }
  return { rows, left };
}

/** The battle as this army comes to it. A worn unit stands as wide as ever and fewer ranks deep. */
export function field(war: War, { battle, units }: Chapter, rows: Row[]): Scenario {
  const scenario = led(battle, side(war, battle));
  const bodyOf = (unit: Unit) => (unit.side === 0 ? rows.find((r) => units[r.id].includes(unit.id)) : undefined);
  const groups = { ...scenario.groups };
  const own = scenario.units.map((u): Unit => {
    const row = bodyOf(u);
    if (!row) return u;
    const share = (row.old + row.fresh) / row.places;
    // A line in which two bodies stand becomes two, so that each is moved by itself.
    const line = scenario.units.filter((o) => o.group === u.group), alone = line.every((o) => bodyOf(o) === row);
    const group = u.group && (alone ? u.group : `${u.group} ${row.id}`);
    if (group && (!alone || line.length === units[row.id].length)) {
      const { leader } = scenario.groups?.[u.group!] ?? {};
      groups[group] = { name: row.name, ...(leader && units[row.id].includes(leader.with) && { leader }) };
    }
    return {
      ...u,
      name: row.name,
      men: u.men * share,
      quality: (u.quality ?? 1) * (1 + row.marks * MARK),
      ...(group && { group }),
      ...(u.companies && { companies: { ...u.companies, ranks: Math.max(1, Math.round(u.companies.ranks * share)) } }),
      worth: worth(row),
    };
  });
  const [ours, theirs] = scenario.armies;
  const men = (list: Unit[]) => list.reduce((n, u) => n + (u.side === 0 ? u.men : 0), 0);
  const strength = Math.round((ours.strength * men(own)) / men(scenario.units));
  return { ...scenario, armies: [{ ...ours, strength }, theirs], units: own, groups };
}

export const count = (n: number) => n.toLocaleString("en-US");
export const spelled = (marks: number) => ["no mark", "one mark", "two marks", "three marks"][marks];
const worth = ({ old, fresh, places, marks }: Row) => `${count(old + fresh)}${old + fresh < places ? ` of ${count(places)}` : ""} men, ${spelled(marks)}`;

/** The army after a battle. Bodies that were not there stay as they were. */
export function after(roll: Roll, { battle, units }: Chapter, rows: Row[], scenario: Scenario, recording: Recording): Roll {
  const last = recording.frames.at(-1)!;
  const next = { ...roll };
  for (const { id, old, fresh, places, marks, deeds } of rows) {
    const own = scenario.units.flatMap((u, i) => (units[id].includes(u.id) ? [i] : []));
    const [came, stands] = [own.reduce((n, i) => n + scenario.units[i].men, 0), own.reduce((n, i) => n + last[i].men, 0)];
    const { what, earns } = deed(scenario, recording, own);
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

/** Marches on from a battle won. Later battles were fought by an army that is no more, so they are forgotten. */
export const marchOn = ({ rolls, filled }: Progress, chapter: number, roll: Roll): Progress => ({ rolls: [...rolls.slice(0, chapter), roll], filled: filled.slice(0, chapter + 1) });
