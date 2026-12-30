import assert from "node:assert/strict";
import { test as record } from "node:test";
import { corners, layout, widths } from "../shared/formation.ts";
import { parting } from "../plan/geometry.ts";
import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario, Side } from "../shared/types.ts";
import { redraw, type Trial } from "./trials.ts";

/** What must hold of every battle: both armies can stand as drawn, each trial ends as expected, and copies of the best plans by hand win too. */
export function check(scenario: Scenario, trials: Trial[], steady: Record<string, Plan>) {
  const { name: own } = scenario.armies[0], test = (what: string, run: () => void) => record(`${own}: ${what}`, run);
  const unit = (id: string) => scenario.units.find((u) => u.id === id)!;

  function fits(plan: Plan, side: Side) {
    const { min, max } = scenario.armies[side].zone;
    const bodies = plan.map(({ unit: id, start }) => {
      const limit = widths(unit(id));
      assert.ok(start.width >= limit.min - 1e-6 && start.width <= limit.max + 1e-6, `${id} is ${start.width} m wide, allowed ${limit.min} to ${limit.max}`);
      const { depth } = layout(unit(id), start.width);
      for (const p of corners(start, depth)) assert.ok(p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y, `${id} stands outside its zone`);
      return { ...start, id, depth };
    });
    for (const a of bodies)
      for (const b of bodies)
        if (a.id < b.id) {
          const apart = parting(a, b);
          assert.ok(!apart || Math.hypot(apart.x, apart.y) <= 0.1, `${a.id} and ${b.id} stand on each other`);
        }
  }

  test("every unit has one order", () => {
    for (const side of [0, 1] as const)
      assert.deepEqual(scenario.armies[side].plan.map((o) => o.unit).sort(), scenario.units.filter((u) => u.side === side).map((u) => u.id).sort());
  });
  test("the enemy can stand where he starts", () => fits(scenario.armies[1].plan, 1));
  for (const { name, plan } of trials) test(`the player can draw: ${name}`, () => fits(plan, 0));
  for (const { name, wins, plan } of trials.filter((t) => t.wins !== null))
    test(`${name}: ${wins ? "wins" : "loses"}`, () => {
      const { outcome } = simulate(scenario, [plan, scenario.armies[1].plan]);
      assert.equal(outcome.winner, wins ? 0 : 1, outcome.why);
    });

  for (const [name, plan] of Object.entries(steady))
    test(`a player who copies ${name} by hand wins nine times in ten`, () => {
      const lost = [1, 5].flatMap((off) => Array.from({ length: 10 }, (_, seed) => ({ off, seed: seed + 1 }))).filter(({ off, seed }) => simulate(scenario, [redraw(plan, seed, off), scenario.armies[1].plan]).outcome.winner !== 0);
      assert.ok(lost.length <= 2, `lost with ${JSON.stringify(lost)}`);
    });
}
