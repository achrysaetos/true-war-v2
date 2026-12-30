import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { simulate } from "./simulate.ts";

const plans = () => structuredClone([cannae.armies[0].plan, cannae.armies[1].plan]) as [typeof cannae.armies[0]["plan"], typeof cannae.armies[1]["plan"]];

test("the same plans give the same battle and are left as they were", () => {
  const mine = plans();
  const first = simulate(cannae, mine);
  assert.deepEqual(mine, plans());
  assert.deepEqual(simulate(cannae, plans()), first);
});

test("a battle ends with a reason", () => {
  const { frames, outcome } = simulate(cannae, plans());
  assert.ok(frames.length > 10);
  assert.ok(outcome.why);
});
