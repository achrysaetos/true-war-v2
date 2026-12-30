import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { simulate } from "../rules/simulate.ts";
import type { Recording, UnitState } from "../shared/types.ts";
import { Steady } from "./steady.ts";

const step = 0.4, state = simulate(cannae, [cannae.armies[0].plan, cannae.armies[1].plan], []).frames[0][0];
/** The way a body is drawn to face, frame by frame, when the rules turn it like this. */
const drawn = (facing: (second: number) => number, doing: (second: number) => UnitState["doing"] = () => "fight"): number[] => {
  const frames = Array.from({ length: 100 }, (_, f) => [{ ...state, facing: facing(f * step), doing: doing(f * step) }]), steady = new Steady({ step, frames, happenings: [] } as unknown as Recording);
  return frames.map((_, f) => steady.at(0, f * step));
};

test("a body that turns to and fro between two enemies keeps its front", () => {
  const ways = drawn((s) => (s > 12 && s < 28 ? 0.2 * Math.sin((s - 12) * 1.1) : 0));
  assert.ok(Math.max(...ways) - Math.min(...ways) < 0.15, `${Math.max(...ways)}`);
});

test("a body that turns to a new enemy is drawn turning when it turns, also past the back of the compass", () => {
  const ways = drawn((s) => (s < 20 ? 3 : -2.4));
  assert.ok(Math.abs(ways[47] - 3) < 0.01, `${ways[47]}`);
  assert.ok(Math.abs(Math.cos(ways[53]) - Math.cos(-2.4)) < 0.01, `${ways[53]}`);
});

test("men who run face the way they run at once", () => {
  const ways = drawn((s) => (s < 20 ? 0 : 2), (s) => (s < 20 ? "fight" : "rout"));
  assert.equal(ways[49], 0);
  assert.equal(ways[50], 2);
});
