import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { simulate } from "../rules/simulate.ts";
import { led } from "./led.ts";

for (const battle of battles)
  test(`${battle.title} runs the same whichever side the player leads`, () => {
    const fight = (s: typeof battle) => simulate(s, [s.armies[0].plan, s.armies[1].plan]);
    const [one, two] = [fight(battle), fight(led({ ...battle, other: undefined }, 1))];
    assert.deepEqual(two.frames, one.frames);
    assert.equal(two.outcome.why, one.outcome.why);
    assert.equal(two.outcome.winner, one.outcome.winner === null ? null : 1 - one.outcome.winner);
  });
