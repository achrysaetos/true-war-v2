import { groundOf } from "../../src/ground/land.ts";
import type { Order, Scenario, Unit } from "../../src/shared/types.ts";

/** A small fight to look at beasts and chariots by, for `shot.mjs --stage=beasts`. */
const unit = (id: string, side: 0 | 1, kind: Unit["kind"], people: string, count: number, files: number, ranks: number, file: number, rank: number): Unit =>
  ({ id, side, name: id, kind, people, men: 400, companies: { count, files, ranks, spacing: [file, rank], gap: 4, behind: 8 } });
const order = (unit: string, x: number, y: number, facing: number, width: number, to?: number): Order => ({ unit, start: { at: { x, y }, facing, width }, path: to === undefined ? [] : [{ x, y: to }] });
const army = (name: string, strength: number, plan: Order[]) => ({ name, general: name, story: "", strength, zone: { min: { x: 0, y: 0 }, max: { x: 600, y: 400 } }, plan });
const UP = Math.PI / 2, x = [200, 300, 400];

export const beasts: Scenario = {
  id: "beasts", title: "", date: "", scale: 1, ground: groundOf("cannae", 1, 600, 400),
  units: [
    unit("elephants", 0, "cavalry", "war-elephant", 1, 6, 1, 12, 14), unit("chariots", 0, "cavalry", "scythed-chariot", 1, 6, 1, 12, 14), unit("pikes", 0, "heavy", "phalangite", 1, 32, 16, 1, 1),
    { ...unit("companions", 0, "cavalry", "companion", 2, 20, 14, 1.8, 3), wedge: true },
    ...x.map((_, k) => unit(`legion ${k}`, 1, "heavy", "legionary", 2, 20, 8, 1, 1.5)),
  ],
  armies: [
    army("Beasts", 1084, [...["elephants", "chariots", "pikes"].map((id, k) => order(id, x[k], 140, UP, k === 2 ? 32 : 72, 230)), order("companions", 500, 120, UP, 80, 230)]),
    army("Legions", 960, x.map((at, k) => order(`legion ${k}`, at, 230, -UP, 44))),
  ],
};
