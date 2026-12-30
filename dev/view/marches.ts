import { groundOf } from "../../src/ground/land.ts";
import type { Order, Scenario, Unit } from "../../src/shared/types.ts";

/** A small fight for `shot.mjs --stage=marches`: a column that is struck from the side, men who lie in wait, and foot that climbs a rampart. */
const unit = (id: string, side: 0 | 1, people: string, count: number, files: number, ranks: number, more: Partial<Unit> = {}): Unit =>
  ({ id, side, name: id, kind: "heavy", people, men: 400, companies: { count, files, ranks, spacing: [1, 1.5], gap: 3, behind: 4 }, ...more });
const order = (unit: string, x: number, y: number, facing: number, width: number, path: Order["path"] = []): Order => ({ unit, start: { at: { x, y }, facing, width }, path });
const army = (name: string, strength: number, plan: Order[]) => ({ name, general: name, story: "", strength, zone: { min: { x: 0, y: 0 }, max: { x: 600, y: 400 } }, plan });
const UP = Math.PI / 2, field = groundOf("cannae", 1, 600, 400);

export const marches: Scenario = {
  id: "marches", title: "", date: "", scale: 1,
  ground: { ...field, areas: [...field.areas, { kind: "rampart", outline: [{ x: 380, y: 200 }, { x: 560, y: 200 }, { x: 560, y: 206 }, { x: 380, y: 206 }] }] },
  units: [
    unit("column", 0, "legionary", 4, 6, 27, { column: true }), unit("stormers", 0, "legionary", 2, 20, 16),
    unit("ambush", 1, "gaul", 3, 24, 9, { ambush: true }), unit("holders", 1, "gaul", 2, 20, 10),
  ],
  armies: [
    army("Column", 1288, [order("column", 90, 120, 0, 6, [{ x: 330, y: 120 }]), order("stormers", 470, 150, UP, 44, [{ x: 470, y: 260 }])]),
    army("Ambush", 1048, [order("ambush", 190, 230, -UP, 80, [{ x: 190, y: 100 }]), order("holders", 470, 250, -UP, 44)]),
  ],
};
