import { groundOf } from "../../src/ground/land.ts";
import type { Order, Scenario, Unit } from "../../src/shared/types.ts";

/** A small fight for `shot.mjs --stage=approach`: a line with a second behind it comes on against men who wait, spears against swords. */
const unit = (id: string, side: 0 | 1, kind: Unit["kind"], people: string, count: number, files: number, ranks: number): Unit =>
  ({ id, side, name: id, kind, people, men: 400, companies: { count, files, ranks, spacing: [1, 1.5], gap: 3, behind: 4 } });
const order = (unit: string, x: number, y: number, facing: number, width: number, path: Order["path"] = []): Order => ({ unit, start: { at: { x, y }, facing, width }, path });
const army = (name: string, strength: number, plan: Order[]) => ({ name, general: name, story: "", strength, zone: { min: { x: 0, y: 0 }, max: { x: 600, y: 400 } }, plan });
const UP = Math.PI / 2;

export const approach: Scenario = {
  id: "approach", title: "", date: "", scale: 1,
  ground: groundOf("cannae", 1, 600, 400),
  units: [
    unit("left", 0, "heavy", "legionary", 3, 24, 8), unit("right", 0, "heavy", "libyan", 3, 24, 8), unit("second", 0, "heavy", "legionary", 3, 24, 8),
    unit("gauls", 1, "light", "gaul", 3, 24, 9), unit("others", 1, "light", "gaul", 3, 24, 9),
  ],
  armies: [
    army("Coming", 1728, [order("left", 250, 100, UP, 78, [{ x: 250, y: 300 }]), order("right", 335, 100, UP, 78, [{ x: 335, y: 300 }]), order("second", 250, 70, UP, 78, [{ x: 250, y: 280 }])]),
    army("Waiting", 1296, [order("gauls", 250, 230, -UP, 80), order("others", 335, 230, -UP, 80)]),
  ],
};
