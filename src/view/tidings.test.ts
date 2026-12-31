import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { hydaspes } from "../battles/hydaspes.ts";
import { pharsalus } from "../battles/pharsalus.ts";
import { trebia } from "../battles/trebia.ts";
import { zama } from "../battles/zama.ts";
import { simulate } from "../rules/simulate.ts";
import type { Scenario } from "../shared/types.ts";
import { Chronicle } from "./chronicle.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";
import { tidings } from "./tidings.ts";

// the news needs none of the soldiers that a worker would place, and this place has no worker
Object.assign(globalThis, { Worker: class { postMessage(): void {} terminate(): void {} } });

/** Everything there is to tell of a battle fought by the commanders' own plans. */
const newsOf = async (battle: Scenario): Promise<string[]> => {
  const { scenario, ground } = await scene(battle), muster = new Muster(battle, scenario, ground), course = simulate(battle, [battle.armies[0].plan, battle.armies[1].plan]);
  muster.watch(course, 0);
  const titles = tidings(battle, course, new Chronicle(battle, course, muster)).map((n) => n.title);
  muster.dispose();
  return titles;
};

test("beasts that strike nobody are told of as they run through the lanes left for them", async () => {
  assert.ok((await newsOf(zama)).includes("Carthage's elephants run through the lanes between Rome's legions"));
  assert.ok(!(await newsOf(hydaspes)).some((words) => words.includes("lanes")));
});

test("a body of which some still stand is not said to have broken", async () => {
  assert.ok((await newsOf(cannae)).includes("Most of Rome's right legions have broken"));
});

test("an army with the enemy all round it is said to be surrounded, and one struck only in the flank is not", async () => {
  assert.ok((await newsOf(trebia)).includes("Rome's army is surrounded"));
  assert.ok(!(await newsOf(pharsalus)).some((words) => words.includes("surrounded")));
});

test("an army that evening found still fighting is not told to have broken", async () => {
  const early = { ...cannae, goal: { holds: 1 as const, until: 30 } }, told = await newsOf(early);
  assert.ok(told.some((words) => words.startsWith("Evening came")));
  assert.ok(!told.some((words) => words.includes("army has broken")));
});
