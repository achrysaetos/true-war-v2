import assert from "node:assert/strict";
import { test } from "node:test";
import { simulate } from "../rules/simulate.ts";
import { cannae } from "./cannae.ts";
import { trials } from "./cannae.plans.ts";
import { check } from "./checks.ts";
import { redraw } from "./trials.ts";

check(cannae, trials, {});

test("most players who copy Hannibal's trap by hand win too", () => {
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
  const won = seeds.filter((seed) => simulate(cannae, [redraw(cannae.armies[0].plan, seed, seed % 2 ? 1 : 5), cannae.armies[1].plan]).outcome.winner === 0);
  assert.ok(won.length >= 17, `only ${won.length} of ${seeds.length} copies win`);
});
