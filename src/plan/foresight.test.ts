import assert from "node:assert/strict";
import test from "node:test";
import { battles } from "../battles/all.ts";
import { simulate } from "../rules/simulate.ts";
import { foresee } from "./foresight.ts";

test("the preview is the battle itself, and tells less than its end", () => {
  for (const battle of battles) {
    const recording = simulate(battle, [battle.armies[0].plan, battle.armies[1].plan]);
    const { moves, until } = foresee(recording, battle);
    assert.ok(until < recording.outcome.time, battle.id);
    for (const { unit, until, track, id } of moves) {
      const { at } = recording.frames[Math.floor(until / recording.step)][unit];
      assert.ok(Math.hypot(track.at(-1)!.x - at.x, track.at(-1)!.y - at.y) <= 2, `${id} is shown where it will be`);
    }
  }
});
