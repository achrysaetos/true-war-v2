import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { returns } from "../battles/returns.ts";
import { trialsOf } from "../battles/trials.ts";
import { simulate } from "../rules/simulate.ts";
import { addressOf } from "../shared/led.ts";
import type { Side } from "../shared/types.ts";
import { beaters } from "./beaters.ts";
import { answerTo, foesOf } from "./returns.ts";

for (const battle of battles) for (const side of [0, 1] as Side[]) if (returns[addressOf(battle, side)]) test(`${addressOf(battle, side)}: the beaten general comes back with each plan once, first with one that beats the player's`, async () => {
  const foes = foesOf(battle, side), { scenario, trials } = await trialsOf(battle.id, side === 1), won = new Set<string>();
  const winner = (foe: (typeof foes)[number], plan = scenario.armies[0].plan) => simulate(foe.scenario, [plan, foe.scenario.armies[1].plan]).outcome.winner;
  const { plan } = trials.find((t) => t.wins && winner(foes[0], t.plan) === 0)!;
  const beats = beaters(foes.map((foe) => foe.scenario), plan), beaten = beats.slice(1).some(Boolean);
  for (let left = foes.length - 1; left; left--) {
    const { foe, beats: sure } = answerTo(foes, beats, (name) => (won.has(name) ? "drawn" : undefined))!;
    assert.equal(sure, winner(foe, plan) === 1);
    if (left === foes.length - 1) assert.equal(sure, beaten);
    assert.ok(!won.has(foe.keep) && foe.again);
    won.add(foe.keep);
  }
  assert.equal(answerTo(foes, beats, (name) => (won.has(name) ? "drawn" : undefined)), undefined);
});
