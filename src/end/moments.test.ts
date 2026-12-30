import assert from "node:assert/strict";
import { test } from "node:test";
import type { Happening, Recording, Scenario, Side, UnitState } from "../shared/types.ts";
import { moments, tell, type Words } from "./moments.ts";

/** Two horse and two foot against three foot and a horse, 100 metres apart in a row. */
const names: [Side, string][] = [[0, "Horse"], [0, "Gauls"], [1, "Legion 1"], [1, "Legion 2"], [1, "Legion 3"], [1, "Roman horse"]];
const units = names.map(([side, name]) => ({ id: name, side, name, kind: "heavy" as const, people: "", men: name.endsWith("orse") ? 200 : 600 }));
const scenario = { units, armies: [{ name: "Carthage" }, { name: "Rome" }] } as unknown as Scenario;
const at = (unit: number) => ({ x: unit * 100, y: 0 });
const happen = (time: number, kind: Happening["kind"], unit: number, foe = -1): Happening => ({ time, kind, unit, foe, at: at(unit) });

function battle(winner: Side | null, happenings: Happening[], morale = [1, 1, 1, 1, 1, 1]): Recording {
  const frame = units.map((_, i): UnitState => ({ at: at(i), facing: 0, width: 40, depth: 10, men: 1, morale: morale[i], doing: "fight", foe: i < 2 ? 2 : 0, hit: null }));
  return { step: 1, frames: [frame], happenings, outcome: { winner, time: 200, why: "", lost: [0, 0] } };
}
const read = (words: Words) => words.map((w) => (typeof w === "number" ? units[w].name : w)).join("");
const story = (r: Recording) => moments(scenario, r).map((m) => { const { what, then } = tell(scenario, m); return [m.time, `${read(what)} ${read(then)}`.trim()]; });

test("a blow from behind is credited with those who ran after it", () => {
  const r = battle(0, [happen(20, "contact", 1, 2), happen(20, "contact", 1, 3), happen(100, "rear", 0, 2), happen(109, "break", 2, 0), happen(112, "break", 3, 1), happen(120, "break", 4)]);
  assert.deepEqual(story(r), [[100, "Horse struck Legion 1 from behind. 3 of the 4 units of Rome broke within 20 seconds."]]);
});

test("the fight that set the striker free is told first", () => {
  const r = battle(0, [happen(10, "contact", 0, 5), happen(40, "break", 5, 0), happen(100, "rear", 0, 2), happen(109, "break", 2, 0), happen(112, "break", 3)]);
  assert.deepEqual(story(r), [
    [40, "Horse beat Roman horse face to face. Roman horse broke after 30 seconds."],
    [100, "Horse struck Legion 1 from behind. 2 of the 4 units of Rome broke within 12 seconds."],
  ]);
});

test("the winner's own broken units decided nothing", () => {
  const r = battle(1, [happen(20, "flank", 0, 2), happen(30, "break", 2, 0), happen(50, "charge", 3, 1), happen(50, "break", 1, 3)]);
  assert.deepEqual(story(r), [[50, "Legion 2 charged Gauls head on. Gauls broke at once."]]);
});

test("a battle nobody won points at the enemy who nearly broke", () => {
  assert.deepEqual(story(battle(null, [], [0.1, 1, 0.6, 0.3, 1, 1])), [[0, "Horse came close to breaking Legion 2."]]);
  assert.deepEqual(story(battle(null, [])), []);
});
