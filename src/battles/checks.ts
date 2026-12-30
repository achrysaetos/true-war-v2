import assert from "node:assert/strict";
import { test } from "node:test";
import { corners, layout, widths } from "../shared/formation.ts";
import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario, Side } from "../shared/types.ts";
import { redraw, type Trial } from "./trials.ts";

/** What must hold of every battle: both armies can stand as drawn, each trial ends as expected, and copies of the best plans by hand win too. */
export function check(scenario: Scenario, trials: Trial[], steady: Record<string, Plan>) {
  const unit = (id: string) => scenario.units.find((u) => u.id === id)!;

  function fits(plan: Plan, side: Side) {
    const { min, max } = scenario.armies[side].zone;
    const bodies = plan.map(({ unit: id, start }) => {
      const limit = widths(unit(id));
      assert.ok(start.width >= limit.min - 1e-6 && start.width <= limit.max + 1e-6, `${id} is ${start.width} m wide, allowed ${limit.min} to ${limit.max}`);
      const body = corners(start, layout(unit(id), start.width).depth);
      for (const p of body) assert.ok(p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y, `${id} stands outside its zone`);
      const [xs, ys] = [body.map((p) => p.x), body.map((p) => p.y)];
      return { id, left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
    });
    // Every trial faces along the map's axes, so boxes are exact.
    for (const a of bodies)
      for (const b of bodies)
        if (a.id < b.id)
          assert.ok(a.right <= b.left + 0.1 || b.right <= a.left + 0.1 || a.high <= b.low + 0.1 || b.high <= a.low + 0.1, `${a.id} and ${b.id} stand on each other`);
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
    test(`a player who copies ${name} by hand wins too`, () => {
      for (const off of [1, 5])
        for (let seed = 1; seed <= 10; seed++)
          assert.equal(simulate(scenario, [redraw(plan, seed, off), scenario.armies[1].plan]).outcome.winner, 0, `copy ${seed}, up to ${off} m off`);
    });
}
