import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import type { Recording, Side } from "../shared/types.ts";
import { measure } from "./measure.ts";

const result = (winner: Side, lost: number, time = 100) => ({ outcome: { winner, time, why: "", lost: [lost, 0] } }) as unknown as Recording;

test("a plan is measured against the commander's own", () => {
  const own = result(0, 800), say = (mine: Recording, his = own) => measure(cannae, mine, his, mine === his, "Hannibal's own plan");
  assert.match(say(own), /was Hannibal's own plan\. Can you win with fewer/);
  assert.match(say(result(0, 400)), /costs [\d,]+ more men/);
  assert.match(say(result(0, 1000)), /costs [\d,]+ fewer men/);
  assert.match(say(result(1, 1000)), /own plan wins here/);
  assert.match(say(result(0, 1000), result(1, 800)), /fails here\. Yours did not/);
  assert.equal(measure({ ...cannae, goal: { holds: 0, until: 300 } }, result(1, 900, 140), result(1, 800), false, "Hannibal's own plan"), "You held 40 seconds longer than Hannibal's own plan.");
});
