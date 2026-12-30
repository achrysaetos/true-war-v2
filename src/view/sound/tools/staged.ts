import type { Happening, Recording, Scenario, Side, Unit, UnitState } from "../../../shared/types.ts";
import type { Ear } from "../director.ts";

const unit = (id: string, side: Side, kind: Unit["kind"], people: string, men: number): Unit => ({ id, side, name: id, kind, people, men });
const army = (name: string) => ({ name, general: name, strength: 1000, zone: { min: { x: 0, y: 0 }, max: { x: 1000, y: 700 } }, plan: [] });

/** A small field with foot and horse on each side. Units 0 and 1 are the player's, 2 and 3 the enemy's. */
export const field: Scenario = {
  id: "staged", title: "", date: "", story: "", scale: 1,
  ground: { width: 1000, height: 700, areas: [{ kind: "river", outline: [{ x: 0, y: 0 }, { x: 80, y: 0 }, { x: 80, y: 700 }, { x: 0, y: 700 }] }] },
  armies: [army("Carthage"), army("Rome")],
  units: [unit("gauls", 0, "light", "gaul", 400), unit("numidians", 0, "lightCavalry", "numidian", 200), unit("legion", 1, "heavy", "roman", 400), unit("horse", 1, "cavalry", "italian", 200)],
};
const PLACES = [{ x: 500, y: 330, facing: Math.PI / 2 }, { x: 640, y: 330, facing: Math.PI / 2 }, { x: 500, y: 370, facing: -Math.PI / 2 }, { x: 640, y: 370, facing: -Math.PI / 2 }];

export type Change = Partial<UnitState> | ((time: number) => Partial<UnitState>);
/** A recording made by hand. `changes` says what each unit does apart from standing in its place. */
export function staged({ seconds = 8, happenings = [], winner = null, changes = [] }: { seconds?: number; happenings?: Happening[]; winner?: Side | null; changes?: (Change | undefined)[] }): Recording {
  const step = 0.2;
  const frames = Array.from({ length: Math.round(seconds / step) + 1 }, (_, f) => field.units.map((u, i): UnitState => {
    const { x, y, facing } = PLACES[i], change = changes[i];
    return { at: { x, y }, facing, width: 60, depth: 12, men: u.men, morale: 1, doing: "stand", because: "hold", foe: -1, hit: null, passed: 0, ...(typeof change === "function" ? change(f * step) : change) };
  }));
  return { step, frames, happenings, outcome: { winner, time: seconds, why: "", lost: [0, 0] } };
}

/** One happening at second 5, clear of the opening horns, told of the player's Gauls or of the enemy's legion. */
export function happening(kind: Happening["kind"], side: Side): Recording {
  const [unit, foe] = side === 0 ? [0, 2] : [2, 0];
  const lost = kind === "break" || kind === "destroyed", hit = kind === "flank" || kind === "rear" ? kind : null;
  const changes: Change[] = [];
  changes[unit] = (t) => ({ foe, doing: lost && t >= 5 ? "rout" : "stand" });
  changes[foe] = (t) => ({ foe: unit, hit: t >= 5 ? hit : null });
  return staged({ seconds: 10, happenings: [{ time: 5, kind, unit, foe, at: { x: 500, y: 350 } }], changes });
}

/** Both pairs fighting, with one side having the better of it. */
export function fight(better: Side, seconds = 12): Recording {
  const good = { doing: "fight", morale: 0.9, hit: "front" } as const, bad = { doing: "fight", morale: 0.35, hit: "flank" } as const;
  const of = (i: number) => ({ ...((i < 2 ? 0 : 1) === better ? good : bad), foe: (i + 2) % 4 });
  return staged({ seconds, changes: [0, 1, 2, 3].map(of) });
}

export const above = (height = 300): Ear => ({ x: 500, y: 350, height, right: 0 });
