import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { simulate } from "../rules/simulate.ts";
import { moment } from "../shared/moment.ts";
import { Drill, musterRoll, STEP } from "./drill.ts";
import { WORDS } from "./recording.ts";

const recording = simulate(cannae, [cannae.armies[0].plan, cannae.armies[1].plan]);
const roll = musterRoll(cannae), drill = new Drill(cannae), words = new Uint32Array(drill.people * WORDS), places = new Float32Array(words.buffer);
drill.take(recording);

/** Men on their feet in each unit, in the last picture written. */
const standing = () => roll.map(({ first, count }) => Array.from({ length: count }, (_, k) => (words[(first + k) * WORDS + 2] >>> 24) & 15).filter((life) => life !== 2).length);
const byTheRules = (time: number) => moment(recording, time / cannae.scale).map((s, u) => (s.men / cannae.units[u].men) * roll[u].count);

test("both armies stand on the field in full", () => {
  for (const side of [0, 1] as const) {
    const men = roll.reduce((n, r, u) => n + (cannae.units[u].side === side ? r.count : 0), 0);
    assert.ok(Math.abs(men - cannae.armies[side].strength) < 20, `${men}`);
  }
});

test("a battle taken up anywhere has everyone in place and as many fallen as the rules say", () => {
  for (const time of [0, 90, 250, 380]) {
    drill.raise(time);
    for (let k = 0; k < 4; k++) drill.step(STEP);
    drill.write(words);
    for (let i = 0; i < drill.people; i++) assert.ok(Number.isFinite(places[i * WORDS]) && Number.isFinite(places[i * WORDS + 1]), `man ${i} at ${time} s`);
    const want = byTheRules(drill.tick / 10), have = standing();
    moment(recording, drill.tick / 10 / cannae.scale).forEach((s, u) => s.doing === "gone" || assert.ok(Math.abs(have[u] - want[u]) <= 2, `${cannae.units[u].id} at ${time} s: ${have[u]} for ${want[u]}`));
  }
});
