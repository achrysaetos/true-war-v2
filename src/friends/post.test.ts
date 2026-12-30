import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { simulate } from "../rules/simulate.ts";
import { better, between, resultOf, TODAY } from "./post.ts";

for (const battle of battles)
  test(`two people see the same battle of ${battle.title}, each from his own side`, () => {
    const fight = (side: 0 | 1) => {
      const scenario = between(TODAY, battle, side);
      return { scenario, recording: simulate(scenario, [battle.armies[side].plan, battle.armies[1 - side].plan]) };
    };
    const [one, two] = [fight(0), fight(1)];
    assert.deepEqual(two.recording.frames, one.recording.frames);
    const [mine, theirs] = [one, two].map((f) => resultOf(f.scenario, f.recording));
    assert.equal(theirs.won + mine.won, 0);
    assert.deepEqual(theirs.lost, mine.lost.toReversed());
  });

test("winning counts before saving men, and saving men before nothing", () => {
  const [cheap, dear, beaten] = [{ won: 1, lost: [100, 500] }, { won: 1, lost: [400, 500] }, { won: -1, lost: [0, 900] }] as Parameters<typeof better>[0][];
  assert.ok(better(cheap, dear) > 0);
  assert.ok(better(dear, beaten) > 0);
  assert.equal(better(dear, dear), 0);
});
