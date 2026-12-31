import assert from "node:assert/strict";
import { test as record } from "node:test";
import { corners, layout, widths } from "../shared/formation.ts";
import { parting } from "../plan/geometry.ts";
import { simulate } from "../rules/simulate.ts";
import { type Plan, type Scenario, zoneOf } from "../shared/types.ts";
import { redraw, type Trial } from "./trials.ts";

/** Every unit of the plan fits its width and its zone, and none stands on another. */
export function standsClear(scenario: Scenario, plan: Plan) {
  const unit = (id: string) => scenario.units.find((u) => u.id === id)!;
  const bodies = plan.map(({ unit: id, start }) => {
    const limit = widths(unit(id));
    assert.ok(start.width >= limit.min - 1e-6 && start.width <= limit.max + 1e-6, `${id} is ${start.width} m wide, allowed ${limit.min} to ${limit.max}`);
    const { depth } = layout(unit(id), start.width), { min, max } = zoneOf(scenario, unit(id));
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

/** What must hold of every battle: both armies can stand as drawn, each trial ends as expected, and copies of the best plans by hand win too. */
export function check(scenario: Scenario, trials: Trial[], steady: Record<string, Plan>) {
  const { name: own } = scenario.armies[0], test = (what: string, run: () => void) => record(`${own}: ${what}`, run);
  test("every unit has one order", () => {
    for (const side of [0, 1] as const)
      assert.deepEqual(scenario.armies[side].plan.map((o) => o.unit).sort(), scenario.units.filter((u) => u.side === side).map((u) => u.id).sort());
  });
  test("nobody can be set down on an enemy", () => {
    for (const u of scenario.units) {
      const { min, max } = zoneOf(scenario, u);
      for (const { unit: foe, start: { at } } of scenario.armies[1 - u.side].plan)
        assert.ok(at.x < min.x || at.x > max.x || at.y < min.y || at.y > max.y, `${foe} stands on the ground of ${u.id}`);
    }
  });
  test("the enemy can stand where he starts", () => standsClear(scenario, scenario.armies[1].plan));
  for (const { name, plan } of trials) test(`the player can draw: ${name}`, () => standsClear(scenario, plan));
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
